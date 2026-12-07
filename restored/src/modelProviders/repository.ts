// 有意添加(非原版):移植自 ZCodium packages/provider-node/src/personal-provider-config-repository.ts。
// 移植偏差(有意):
//   1. 跨进程文件锁(withFileLock)→ 进程内写串行链(updateModuleChain)。扩展宿主是唯一写入方,
//      与 cliBridgeManager settingsWriteChainModule 同款先例;外部编辑器改动由 1s 轮询观察,不需要排他锁。
//   2. atomicWritePrivateTextFile → restored/src/git/atomicWrite.ts 的 atomicWriteFile(0600 由调用方模式参数控制)。
//   3. legacy 导入钩子移除(无旧版配置可导入)。
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  ModelConfigRules,
  ProviderConfigMap,
  type PersonalProviderConfigRepository,
  type ProviderConfigLayerSnapshot,
  type ProviderConfigLayerUpdate,
} from "./index";
import { atomicWriteFile } from "../git/atomicWrite";
import { decodeProviderConfigFile, encodeProviderConfigFile } from "./codec";

export interface NodePersonalProviderConfigRepositoryOptions {
  readonly filePath: string;
  readonly onRecovery?: (event: PersonalProviderConfigRecoveryEvent) => void;
  readonly onPollingError?: (error: unknown) => void;
  readonly pollingIntervalMs?: number | false;
}

export interface PersonalProviderConfigRecoveryEvent {
  readonly error: unknown;
  /** invalid=文件无法解析、已降级为空配置;rewrite=规范化回写失败、配置内容未变。 */
  readonly stage?: "invalid" | "rewrite";
}

/** 进程内写串行链:并发 update 调用按提交顺序逐个执行,消除 读→读→写→写 交错丢失。 */
let updateModuleChain: Promise<unknown> = Promise.resolve();

export class NodePersonalProviderConfigRepository implements PersonalProviderConfigRepository {
  readonly #filePath: string;
  readonly #onRecovery?: (event: PersonalProviderConfigRecoveryEvent) => void;
  readonly #onPollingError?: (error: unknown) => void;
  readonly #pollingIntervalMs: number | false;
  readonly #listeners = new Set<(reason: string) => void>();
  #pollingTimer: ReturnType<typeof setTimeout> | null = null;
  #pollingInFlight = false;
  #writeGeneration = 0;
  #pollingErrorActive = false;
  #observedRevision: string | null = null;
  #disposed = false;

  constructor(options: NodePersonalProviderConfigRepositoryOptions) {
    if (!options.filePath.trim()) throw new Error("Personal Provider Config filePath 不能为空");
    this.#filePath = options.filePath;
    this.#onRecovery = options.onRecovery;
    this.#onPollingError = options.onPollingError;
    this.#pollingIntervalMs = options.pollingIntervalMs ?? 1_000;
    if (this.#pollingIntervalMs !== false && this.#pollingIntervalMs <= 0) {
      throw new Error("Personal Provider Config pollingIntervalMs 必须大于 0");
    }
  }

  async read(): Promise<ProviderConfigLayerSnapshot> {
    this.#assertNotDisposed();
    let snapshot: ProviderConfigLayerSnapshot;
    try {
      const read = await this.#readFile();
      snapshot = read.snapshot;
      // 规范化回写走写链(见 #enqueueCanonicalRewrite):链外回写会用陈旧内容盖掉并发 update。
      // 回写失败(磁盘满/只读)必须与读失败分开:文件内容没变、也没有降级,
      // 混进下面的 catch 会让 #recoverInvalidFile 把整份供应商配置在内存里清零。
      if (read.needsNormalization) {
        await this.#enqueueCanonicalRewrite().catch((error: unknown) => this.#reportRecovery({ error, stage: "rewrite" }));
      }
    } catch (error) {
      snapshot = this.#recoverInvalidFile(error);
    }
    this.#observedRevision ??= snapshot.revision;
    this.#ensurePolling();
    return snapshot;
  }

  async update(
    transform: (current: ProviderConfigLayerSnapshot) => ProviderConfigLayerUpdate,
  ): Promise<ProviderConfigLayerSnapshot> {
    this.#assertNotDisposed();
    const run = updateModuleChain.then(async () => {
      // 纯读:随后的 #write 就是规范形态,读路径的规范化回写在这里多余且在链外。
      let current: ProviderConfigLayerSnapshot;
      try {
        ({ snapshot: current } = await this.#readFile());
      } catch (error) {
        // 读路径对坏文件是静默降级(内存空 Overlay + 只写日志),写路径却直接冒 zod 原文 ——
        // 用户看到"配置正常"但任何保存/激活都失败且无从判断原因。这里给出可行动的说明:
        // 扩展按设计保留原文件不覆盖,需用户手动修复。
        throw new Error(
          `供应商配置文件无法解析(${this.#filePath}),写入已拒绝。` +
            `扩展按设计保留原文件不覆盖,请手动修复或删除该文件后重试。原始错误: ${String(error)}`,
        );
      }
      const next = transform(current);
      const update = Object.freeze({
        providers: next.providers,
        models: next.models,
        providerOrder: next.providerOrder,
        defaultModelSelection: next.defaultModelSelection,
      });
      const committed = await this.#write(update);
      const snapshot = snapshotFromUpdate(committed);
      // 原子写可能产生多次文件系统事件。写入完成后先记录内容版本,
      // polling 随后读取到同一版本时不会再次发布失效通知。
      this.#observedRevision = snapshot.revision;
      return snapshot;
    });
    // 链上的失败不能阻断后续写入者;失败只向本次调用者传播。
    updateModuleChain = run.catch(() => undefined);
    try {
      const snapshot = await run;
      this.#emit("updated");
      return snapshot;
    } finally {
      this.#ensurePolling();
    }
  }

  onDidChange(listener: (reason: string) => void): () => void {
    this.#assertNotDisposed();
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    if (this.#pollingTimer) clearTimeout(this.#pollingTimer);
    this.#pollingTimer = null;
    this.#listeners.clear();
  }

  /**
   * 纯读:只读盘解码,不落盘。needsNormalization 表示文件内容不是规范形态。
   * update() 用这条——它紧接着就 #write 规范形态,读路径的规范化回写在那条路径上纯属多余,
   * 且发生在写链之外(见 #enqueueCanonicalRewrite 的丢更新说明)。
   */
  async #readFile(): Promise<{ snapshot: ProviderConfigLayerSnapshot; needsNormalization: boolean }> {
    const file = await readJsonFileIfExists(this.#filePath);
    if (file === null) return { snapshot: snapshotFromUpdate(emptyUpdate()), needsNormalization: false };
    const update = decodeProviderConfigFile(file.value);
    return {
      snapshot: snapshotFromUpdate(update),
      needsNormalization: JSON.stringify(file.value) !== JSON.stringify(encodeProviderConfigFile(update)),
    };
  }

  /**
   * 规范化回写排到写链尾。
   *
   * 此前 read() 直接在链外 #write:read 读到非规范 v1 → 并发 update 在链上写入 v2 →
   * read 的比较仍不成立 → 把 v1 的规范形态整份写回 → **v2 丢失**。本模块明确靠 1s 轮询
   * 观察外部编辑,这个交错真实可达。排进链尾 + 写前重读,保证只在自己确实是最新内容时才回写。
   */
  #enqueueCanonicalRewrite(): Promise<void> {
    const run = updateModuleChain.then(async () => {
      const file = await readJsonFileIfExists(this.#filePath);
      if (file === null) return;
      const update = decodeProviderConfigFile(file.value);
      if (JSON.stringify(file.value) === JSON.stringify(encodeProviderConfigFile(update))) return;
      await this.#write(update);
    });
    // 链上的失败不能阻断后续写入者;失败只向本次调用者传播。
    updateModuleChain = run.catch(() => undefined);
    return run;
  }

  async #write(update: ProviderConfigLayerUpdate): Promise<ProviderConfigLayerUpdate> {
    // 同一入口写入规则与默认选择;先严格验证整份结果,不能落盘后才发现来源越权/坏值。
    // 使用与读取相同的规范形态再计算版本,避免外层规则键顺序使"写成功"的版本读回就变化。
    const canonical = decodeProviderConfigFile(encodeProviderConfigFile(update));
    const encoded = encodeProviderConfigFile(canonical);
    await atomicWriteFile(this.#filePath, JSON.stringify(encoded, null, 2), { createMode: 0o600 });
    this.#writeGeneration += 1;
    return canonical;
  }

  async #readPollingSnapshot(): Promise<ProviderConfigLayerSnapshot> {
    const file = await readJsonFileIfExists(this.#filePath);
    if (file === null) return snapshotFromUpdate(emptyUpdate());
    return snapshotFromUpdate(decodeProviderConfigFile(file.value));
  }

  #recoverInvalidFile(error: unknown): ProviderConfigLayerSnapshot {
    // 正式文件无效时必须原样保留,不能备份后覆盖成空配置;本进程仅以内存空
    // Overlay 降级,等待用户修复原文件。
    this.#reportRecovery({ error, stage: "invalid" });
    return snapshotFromUpdate(emptyUpdate());
  }

  #reportRecovery(event: PersonalProviderConfigRecoveryEvent): void {
    try {
      this.#onRecovery?.(Object.freeze(event));
    } catch {
      // 观测回调不是配置事实,不能反向阻断恢复。
    }
  }

  #ensurePolling(): void {
    // 轮询在飞时 timer 已清空;显式 read/update 的 finally 不能再排入第二轮。
    if (
      this.#pollingIntervalMs === false ||
      this.#pollingTimer ||
      this.#pollingInFlight ||
      this.#disposed
    )
      return;
    this.#pollingTimer = setTimeout(() => {
      this.#pollingTimer = null;
      void this.#pollOnce();
    }, this.#pollingIntervalMs);
    this.#pollingTimer.unref?.();
  }

  async #pollOnce(): Promise<void> {
    this.#pollingInFlight = true;
    const writeGeneration = this.#writeGeneration;
    try {
      const snapshot = await this.#readPollingSnapshot();
      // 旧轮询可能晚于本进程保存返回;丢弃它,避免版本倒退及重复通知。
      if (writeGeneration !== this.#writeGeneration) return;
      this.#pollingErrorActive = false;
      if (this.#disposed || snapshot.revision === this.#observedRevision) return;
      this.#observedRevision = snapshot.revision;
      this.#emit("poll-changed");
    } catch (error) {
      // 成功保存也使旧轮询的失败失效,不能在新版本之后再发布旧读操作的故障。
      if (this.#disposed || writeGeneration !== this.#writeGeneration) return;
      if (!this.#pollingErrorActive) {
        this.#pollingErrorActive = true;
        try {
          this.#onPollingError?.(error);
        } catch {
          // 观测回调不能反向阻断下一轮自愈。
        }
        this.#emit("poll-error");
      }
    } finally {
      this.#pollingInFlight = false;
      this.#ensurePolling();
    }
  }

  #emit(reason: string): void {
    if (this.#disposed) return;
    for (const listener of this.#listeners) listener(reason);
  }

  #assertNotDisposed(): void {
    if (this.#disposed) throw new Error("NodePersonalProviderConfigRepository 已 dispose");
  }
}

export function createNodePersonalProviderConfigRepository(
  options: NodePersonalProviderConfigRepositoryOptions,
): NodePersonalProviderConfigRepository {
  return new NodePersonalProviderConfigRepository(options);
}

async function readJsonFileIfExists(filePath: string): Promise<{ readonly value: unknown } | null> {
  try {
    const text = await readFile(filePath, "utf8");
    return { value: JSON.parse(text) as unknown };
  } catch (error) {
    if (isFileNotFound(error)) return null;
    throw error;
  }
}

function isFileNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

function emptyUpdate(): ProviderConfigLayerUpdate {
  return Object.freeze({
    providers: ProviderConfigMap.empty(),
    models: ModelConfigRules.empty(),
    providerOrder: [],
  });
}

function snapshotFromUpdate(update: ProviderConfigLayerUpdate): ProviderConfigLayerSnapshot {
  const content = JSON.stringify(encodeProviderConfigFile(update));
  return Object.freeze({
    revision: createHash("sha256").update(content).digest("hex"),
    providers: update.providers,
    models: update.models,
    // 快照必须与 revision 对应的磁盘内容一致;补空数组会让未声明排序的文件在 CAS 时误报变化。
    providerOrder: update.providerOrder,
    defaultModelSelection: update.defaultModelSelection,
  });
}
