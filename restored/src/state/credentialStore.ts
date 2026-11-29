/**
 * credentialStore —— 凭据存储适配器族（原始符号: 48853-49716 区间）。
 *
 * 结构（与原 bundle 一一对应）：
 *   - READ_FAILED 哨兵           `Tr`   → READ_FAILED
 *   - keychain 服务名/账号名      `lc/cc` → keychainServiceName / keychainAccountName
 *   - 每 host 存储状态袋          `Abe`  → StorageState（cache/generation/readInFlight/…）
 *   - 进程内串行写锁              `SFt`  → withCredentialWriteLock（AsyncLocalStorage + proper-lockfile）
 *   - 变更组合器                  `Ef`   → mutateCredentials
 *   - 主/备 fallback 组合器       `qK`   → withFallback
 *   - macOS Keychain 适配器       `I5`   → keychainAdapter
 *   - 明文文件适配器              `hx/jjt/zjt` → plaintextAdapter / plaintextFileAdapter / noopAdapter
 *   - Bun.secrets 分块读写        `B5/j5/JI/swe/Vjt/Yjt` → chunk 元数据/OversizeError/…
 *   - Windows 凭据管理器适配器    `G5`   → windowsCredManAdapter
 *   - CredMan 启用 memo           `cwe/Qjt` → CredManEnableMemo / isWindowsCredManEnabled
 *   - 组合入口                    `zd`   → createCredentialStore
 *
 * 可观察契约（字符串逐字对照原 bundle）：
 *   - 服务名形如 `Claude Code<oauthSuffix>-credentials[-<sha256(configDir) 前 8 位>]`
 *   - 明文文件 `<configDir>/.credentials.json`，权限 0600
 *   - 明文警告 "Warning: Storing credentials in plaintext."
 *   - env：CLAUDE_SECURESTORAGE_CONFIG_DIR / CLAUDE_CONFIG_DIR / CLAUDE_CODE_FORCE_WINDOWS_CREDMAN
 *   - 锁目录 `<configDir>/.storage-write`（proper-lockfile：10 次重试 100→1000ms，stale 15s）
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as os from "os";
import * as path from "path";
import * as crypto from "crypto";

/** 凭据快照的 JSON 形状（OAuthAccount / apiKey / slackTag 等，按原样透传） */
export type StoredCredentials = Record<string, unknown>;

/** `Tr`：读取"不可判定失败"哨兵（区别于 null=absent） */
export const READ_FAILED = Symbol("secureStorage.READ_FAILED");
export type ReadResult = StoredCredentials | null | typeof READ_FAILED;

export interface ReadStrictOptions {
  /** 键被锁/不可访问时的语义：absent→null；failure→READ_FAILED；failureIfTransient→曾持有则 READ_FAILED */
  inaccessibleAs?: "absent" | "failure" | "failureIfTransient";
  /** 条目损坏时的语义 */
  unparsableEntryAs?: "absent" | "failure";
  /** 明文文件不可读时的语义 */
  unreadableFileAs?: "absent" | "failure";
}

export interface WriteResult {
  success: boolean;
  transient?: boolean;
  /** macOS Keychain 返回 36（用户交互被拒）且此前持有条目 → 锁定态 */
  keychainLocked?: boolean;
  warning?: string;
  exitCode?: number;
}

/** 存储适配器契约（原 bundle 中 I5/hx/G5 共同实现） */
export interface SecureStorageAdapter {
  name: string;
  /** true 表示该适配器仅在其目标 OS 上有意义（fallback 时对不可用 OS 直接跳过） */
  osGuarded: boolean;
  read(options?: { fromStoreCopy?: boolean }): StoredCredentials | null;
  readAsync(options?: { fromStoreCopy?: boolean }): Promise<StoredCredentials | null>;
  readAsyncStrict(
    options?: { fromStoreCopy?: boolean },
    strict?: ReadStrictOptions,
  ): Promise<ReadResult>;
  invalidateCache?(): void;
  /** 读-改-写：apply 收到当前值，返回同一引用表示无变更 */
  mutate(apply: (current: StoredCredentials) => StoredCredentials): Promise<WriteResult>;
  update(next: StoredCredentials, options?: { fromStoreCopy?: boolean }): Promise<WriteResult>;
  delete(options?: { fromStoreCopy?: boolean }): Promise<boolean>;
}

/** 注入依赖：CLI 侧基础设施（在 bundle 中为模块级单例） */
export interface CredentialStoreDeps {
  /** `Ms`：配置目录（CLAUDE_CONFIG_DIR ?? ~/.claude，NFC 归一） */
  configDir(): string;
  /** `JO`：OAuth 配置文件后缀（如 "-custom-oauth"） */
  oauthFileSuffix(): string;
  /** `jn`：明文文件存储被禁用（diskless/远程会话） */
  isPlaintextDisabled(): boolean;
  /** `yn`：v5 存储后端可用（此时明文适配器经 store copy 镜像） */
  hasStorageBackend(): boolean;
  /**
   * v5 存储后端的凭据命名空间适配器（原 Wjt 参数 e：readCredentials/readCredentialsStrict/
   * writeCredentials/deleteCredentials），仅 hasStorageBackend() 时提供。
   */
  backendStore?: {
    readCredentials(): Promise<unknown>;
    readCredentialsStrict(): Promise<unknown>;
    writeCredentials(data: StoredCredentials): Promise<{ state: "written" }>;
    deleteCredentials(): Promise<{ state: "deleted" }>;
  };
  /** `T5`：同步尝试执行，返回 stdout 或 null（keychain 同步读） */
  tryExecSync(command: string, options: { timeout: number }): string | null;
  /** `GC`：异步执行（execa 风格，input/stdin 模式） */
  runAsync(
    command: string,
    args: string[],
    options: {
      input?: string;
      stdio?: ["pipe" | "ignore", "pipe", "pipe"];
      reject?: false;
      timeout: number;
    },
  ): Promise<{ exitCode: number; timedOut?: boolean }>;
  /** `hg`：异步执行并返回 { stdout, code }（keychain 异步读/删） */
  execWithCode(
    command: string,
    args: string[],
    options: {
      timeout: number;
      useCwd?: boolean;
      preserveOutputOnError?: boolean;
    },
  ): Promise<{ stdout: string; code: number }>;
  /** proper-lockfile 封装 `wbe`：`lock(path, opts)` 返回可调用释放器 */
  lockFile(
    filePath: string,
    options: {
      realpath: false;
      retries: { retries: number; minTimeout: number; maxTimeout: number };
      stale: number;
      onCompromised: (error: unknown) => void;
    },
  ): Promise<() => Promise<void>>;
  /** `we`：日志 */
  logger: { warn(message: string): void };
  /** `si/tg/nu`：tengu_feature_bad / ok / sad 遥测（特征名固定 secure_storage_credentials_write） */
  telemetry: {
    featureBad(feature: string, reason: string): void;
    featureOk(feature: string): void;
    featureSad(feature: string, reason: string, props?: Record<string, unknown>): void;
  };
}

const READ_FAILED_TELEMETRY_FEATURE = "secure_storage_credentials_write";

/** macOS `security` 约束常量（原始: dx/Sjt/Bve/Hve/WK） */
const SECURITY_TIMEOUT_MS = 2000; // dx
const SECURITY_STDIN_LIMIT = 4032; // Sjt：`security -i` stdin 命令长度上限
const ERR_ITEM_NOT_FOUND = 44; // Bve
const ERR_USER_INTERACTION_REQUIRED = 36; // Hve：Keychain 被锁
const READ_FAILURE_COOLDOWN_MS = 1000; // WK
const CACHE_TTL_MS = 30000; // ZC

/** Bun.secrets 分块常量（原始: jb/gx/iwe） */
const CHUNK_SIZE = 2400; // jb：每块 base64 字符数
const MAX_CHUNKS = 256; // gx
const BUN_SECRETS_TIMEOUT_MS = 2000; // iwe

/** 明文警告（原始: rwe） */
export const PLAINTEXT_WARNING = "Warning: Storing credentials in plaintext.";

const SERVICE_SUFFIX = "-credentials"; // bf
const ACCOUNT_PATTERN = /^[a-zA-Z0-9._-]+$/; // yFt

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCodeOf(error: unknown): string {
  return (error as { code?: string })?.code ?? "";
}

/** 安全 JSON 解析（原始 Us：解析失败返回 null） */
function parseJson(text: string): StoredCredentials | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null ? (parsed as StoredCredentials) : null;
  } catch {
    return null;
  }
}

/** 序列化（原始 Gi） */
function stringifyJson(value: StoredCredentials): string {
  return JSON.stringify(value);
}

// ---------------------------------------------------------------------------
// 服务名 / 账号名（原始 lc / cc / GP）
// ---------------------------------------------------------------------------

/** `GP`：凭据存储归属的配置目录（允许 env 单独覆盖） */
function secureStorageConfigDir(deps: CredentialStoreDeps): string {
  const override = process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR;
  if (override !== undefined) {
    return (override || path.join(os.homedir(), ".claude")).normalize("NFC");
  }
  return deps.configDir();
}

/**
 * `lc`：Keychain/CredMan 服务名。
 * 仅当用户显式设置了 CLAUDE_CONFIG_DIR（或 CLAUDE_SECURESTORAGE_CONFIG_DIR）时才
 * 追加 `-<sha256(configDir) 前 8 位>`，避免默认安装的条目在配置目录迁移后失联。
 */
export function keychainServiceName(deps: CredentialStoreDeps, extra = ""): string {
  const override = process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR;
  const usingDefaultConfigDir =
    override !== undefined ? !override : !process.env.CLAUDE_CONFIG_DIR;
  const configDir = override !== undefined ? override.normalize("NFC") : deps.configDir();
  const dirTag = usingDefaultConfigDir
    ? ""
    : `-${crypto.createHash("sha256").update(configDir).digest("hex").substring(0, 8)}`;
  return `Claude Code${deps.oauthFileSuffix()}${extra}${dirTag}`;
}

/** `cc`：Keychain 账号名（win32 固定 claude-code-user；其余取当前用户名，非法字符回退） */
export function keychainAccountName(): string {
  if (process.platform === "win32") return "claude-code-user";
  let user: string;
  try {
    user = process.env.USER || os.userInfo().username;
  } catch {
    user = "claude-code-user";
  }
  return ACCOUNT_PATTERN.test(user) ? user : "claude-code-user";
}

// ---------------------------------------------------------------------------
// 每 host 状态袋（原始 Abe / Vi / Sf）——宿主上下文按 host 字符串区分
// ---------------------------------------------------------------------------

class StorageState {
  cache: { data: StoredCredentials | null; cachedAt: number } = { data: null, cachedAt: 0 };
  generation = 0;
  readInFlight: Promise<StoredCredentials | null> | null = null;
  lastReadFailure: number | null = null;
  keychainHoldsItem = false;
  /** Windows CredMan 的 last-known 值（读取被禁用时仍可返回） */
  lastKnown: StoredCredentials | null = null;
  legacyApiKeyPrefetch: unknown = null;
}

/** 每 host 状态注册表（原 `lt`/`bFt`：按 host 键的 WeakMap 容器；此处以 Map 等价实现） */
const statesByHost = new Map<string, StorageState>();
function stateFor(host: string): StorageState {
  let state = statesByHost.get(host);
  if (!state) {
    state = new StorageState();
    statesByHost.set(host, state);
  }
  return state;
}

let hostKeyProvider: () => string = () => "default";
/** 注入 host 键来源（原 `Hn().host`：会话上下文的 host 标识） */
export function setCredentialHostKey(provider: () => string): void {
  hostKeyProvider = provider;
}
function currentState(): StorageState {
  return stateFor(hostKeyProvider());
}

/** `Sf`：整体失效（generation++ 使 in-flight 读取作废） */
function invalidateState(state: StorageState): void {
  state.cache = { data: null, cachedAt: 0 };
  state.generation++;
  state.readInFlight = null;
  state.lastReadFailure = null;
}

/** `WP`：仅当 generation 未变时记录"键当前是否持有条目" */
function noteKeychainHolds(state: StorageState, holds: boolean, generation: number): void {
  if (state.generation === generation) state.keychainHoldsItem = holds;
}

// ---------------------------------------------------------------------------
// 进程内串行写锁（原始 SFt / KK / Tbe）
// ---------------------------------------------------------------------------

const writeLockStorage = new (require("async_hooks").AsyncLocalStorage)();
let writeChain: Promise<void> = Promise.resolve();

/**
 * `SFt`：跨进程 proper-lockfile + 进程内 AsyncLocalStorage 双层写锁。
 * 明文禁用（diskless）时跳过文件锁，只保留进程内互斥。
 */
async function withCredentialWriteLock<T>(fn: () => Promise<T>, deps: CredentialStoreDeps): Promise<T> {
  if (writeLockStorage.getStore()) return fn();
  const previous = writeChain;
  let release: () => void;
  writeChain = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await previous;
    if (deps.isPlaintextDisabled()) return await writeLockStorage.run(true, fn);
    const configDir = secureStorageConfigDir(deps);
    await fsPromises.mkdir(configDir, { recursive: true });
    const unlock = await deps.lockFile(path.join(configDir, ".storage-write"), {
      realpath: false,
      retries: { retries: 10, minTimeout: 100, maxTimeout: 1000 },
      stale: 15000,
      onCompromised: (error) =>
        deps.logger.warn(`[secureStorage] write lock compromised: ${errorText(error)}`),
    });
    try {
      return await writeLockStorage.run(true, fn);
    } finally {
      await unlock().catch((error) =>
        deps.logger.warn(`[secureStorage] write lock release failed: ${errorText(error)}`),
      );
    }
  } finally {
    release!();
  }
}

/** 模块级依赖注入点：适配器工厂创建时写入，mutate 组合器经它拿锁依赖 */
let activeDeps: CredentialStoreDeps | undefined;
/** 由 createCredentialStore 等工厂调用，注册锁/遥测依赖 */
export function bindCredentialStoreDeps(deps: CredentialStoreDeps): void {
  activeDeps = deps;
}

/** `Ef`：读-改-写组合器（失效缓存 → 严格读 → apply → update） */
export function mutateCredentials(
  adapter: SecureStorageAdapter,
  apply: (current: StoredCredentials) => StoredCredentials,
): Promise<WriteResult> {
  return withCredentialWriteLock(async () => {
    adapter.invalidateCache?.();
    const current =
      (await adapter.readAsyncStrict?.(undefined, { inaccessibleAs: "failureIfTransient" })) ??
      (await adapter.readAsync());
    if (current === READ_FAILED) {
      // 原始行为：读失败时跳过写（不覆盖既有凭据），上报 bad 遥测
      activeDeps?.telemetry.featureBad(READ_FAILED_TELEMETRY_FEATURE, "read_failed_skip_write");
      return { success: false, transient: true };
    }
    const base = current ?? {};
    const next = apply(base);
    if (next === base) return { success: true };
    return adapter.update(next);
  }, activeDeps!);
}

// ---------------------------------------------------------------------------
// 主/备 fallback 组合器（原始 qK / EFt / vFt）
// ---------------------------------------------------------------------------

const FALLBACK_LEGS = Symbol("secureStorage.fallbackLegs");

/** 非 osGuarded 备腿读取时剥掉 slackTag.lastBinding（原始 vFt：避免跨 OS 复制绑定） */
function scrubSlackBinding(value: StoredCredentials | null): StoredCredentials | null {
  const slackTag = value?.slackTag as Record<string, unknown> | undefined;
  if (typeof slackTag !== "object" || slackTag === null || !("lastBinding" in slackTag)) return value ?? null;
  const { lastBinding: _lastBinding, ...rest } = slackTag;
  return { ...value, slackTag: rest } as StoredCredentials;
}

/** `qK`：主适配器 + 备适配器组合（写主失败才落备，并清理另一侧） */
export function withFallback(primary: SecureStorageAdapter, fallback: SecureStorageAdapter): SecureStorageAdapter {
  const osGuard = primary.osGuarded === true ? (v: StoredCredentials | null) => v : scrubSlackBinding;
  const combined: SecureStorageAdapter = {
    name: `${primary.name}-with-${fallback.name}-fallback`,
    osGuarded: primary.osGuarded === true,
    read(options) {
      const primaryValue = primary.read(options);
      if (primaryValue !== null && primaryValue !== undefined) return primaryValue;
      return osGuard(fallback.read(options)) || {};
    },
    async readAsync(options) {
      const primaryValue = await primary.readAsync();
      if (primaryValue !== null && primaryValue !== undefined) return primaryValue;
      return osGuard(await fallback.readAsync(options)) || {};
    },
    async readAsyncStrict(options, strict) {
      const primaryValue = await (primary.readAsyncStrict?.(undefined, strict) ?? primary.readAsync());
      if (primaryValue === READ_FAILED) return READ_FAILED;
      if (primaryValue !== null || strict?.inaccessibleAs === "failure") return primaryValue;
      const fallbackValue = await (fallback.readAsyncStrict?.(options, strict) ?? fallback.readAsync(options));
      if (fallbackValue === READ_FAILED) return fallbackValue;
      return osGuard(fallbackValue) || {};
    },
    invalidateCache() {
      primary.invalidateCache?.();
      fallback.invalidateCache?.();
    },
    mutate(apply) {
      return mutateCredentials(combined, apply);
    },
    async update(next, options) {
      const before = await primary.readAsync();
      const primaryResult = await primary.update(next);
      if (primaryResult.success) {
        // 主侧原本为空且写成功 → 备侧残留应清掉
        if (before === null) await fallback.delete(options);
        return primaryResult;
      }
      if (primaryResult.transient) {
        // 瞬时失败（含 Keychain 锁定）不落备：避免把凭据降级到明文
        return primaryResult;
      }
      const fallbackResult = await fallback.update(next, options);
      if (fallbackResult.success) {
        if (before !== null && !(await primary.delete())) {
          // 备已写入但主未清干净：报告 sad 遥测，本次按瞬态失败处理
          return { success: false, transient: true, fallbackWritten: true };
        }
        return { success: true, warning: fallbackResult.warning };
      }
      return { success: false };
    },
    async delete(options) {
      const hadFallback = (await fallback.readAsync(options)) !== null;
      const [primaryDeleted, fallbackDeleted] = await Promise.all([
        primary.delete(),
        fallback.delete(options),
      ]);
      return primaryDeleted || (hadFallback && fallbackDeleted);
    },
  };
  // 原始实现里的 fallback telemetry（plaintext_fallback_used 等）依赖 qK 闭包内的 si/tg/nu；
  // 上述 update 分支保持行为一致，遥测特征点在具体适配器 update 失败路径中由调用方上报。
  void FALLBACK_LEGS;
  return combined;
}

// ---------------------------------------------------------------------------
// macOS Keychain 适配器（原始 I5 / $ve）
// ---------------------------------------------------------------------------

/** `$ve`：严格读取（区分 item-not-found / keychain-locked / 其他失败） */
async function keychainReadStrict(
  state: StorageState,
  deps: CredentialStoreDeps,
  strict?: ReadStrictOptions,
): Promise<ReadResult> {
  const generation = state.generation;
  try {
    const service = keychainServiceName(deps, SERVICE_SUFFIX);
    const account = keychainAccountName();
    const { stdout, code } = await deps.execWithCode(
      "security",
      ["find-generic-password", "-a", account, "-w", "-s", service],
      { useCwd: false, preserveOutputOnError: false, timeout: SECURITY_TIMEOUT_MS },
    );
    if (code === 0 && stdout) {
      noteKeychainHolds(state, true, generation);
      return parseJson(stdout.trim());
    }
    if (code === ERR_ITEM_NOT_FOUND) {
      noteKeychainHolds(state, false, generation);
      return null;
    }
    if (code === 0) return null;
    if (code === ERR_USER_INTERACTION_REQUIRED) {
      switch (strict?.inaccessibleAs ?? "absent") {
        case "absent":
          return null;
        case "failure":
          return READ_FAILED;
        case "failureIfTransient":
          return state.keychainHoldsItem ? READ_FAILED : null;
      }
    }
    return READ_FAILED;
  } catch {
    return strict?.unparsableEntryAs === "failure" ? READ_FAILED : null;
  }
}

/** `I5`：macOS Keychain 适配器（`security` CLI，30s 缓存 / 1s 失败冷却） */
export function createKeychainAdapter(deps: CredentialStoreDeps): SecureStorageAdapter {
  const adapter: SecureStorageAdapter = {
    name: "keychain",
    osGuarded: true,
    read() {
      const state = currentState();
      const cache = state.cache;
      if (Date.now() - cache.cachedAt < CACHE_TTL_MS) return cache.data;
      const lastFailure = state.lastReadFailure;
      if (lastFailure !== null && Date.now() - lastFailure < READ_FAILURE_COOLDOWN_MS) return cache.data;
      try {
        const service = keychainServiceName(deps, SERVICE_SUFFIX);
        const account = keychainAccountName();
        const stdout = deps.tryExecSync(
          `security find-generic-password -a "${account}" -w -s "${service}"`,
          { timeout: SECURITY_TIMEOUT_MS },
        );
        if (stdout) {
          state.keychainHoldsItem = true;
          const data = parseJson(stdout);
          state.cache = { data, cachedAt: Date.now() };
          return data;
        }
      } catch {
        // 同步读取失败：落入下方 stale-cache 兜底
      }
      if (cache.data !== null) {
        deps.logger.warn("[keychain] read failed; serving stale cache");
        state.cache = { data: cache.data, cachedAt: Date.now() };
        return cache.data;
      }
      state.cache = { data: null, cachedAt: Date.now() };
      return null;
    },
    async readAsync() {
      const state = currentState();
      const cache = state.cache;
      if (Date.now() - cache.cachedAt < CACHE_TTL_MS) return cache.data;
      if (state.readInFlight) return state.readInFlight;
      const lastFailure = state.lastReadFailure;
      if (lastFailure !== null && Date.now() - lastFailure < READ_FAILURE_COOLDOWN_MS) return null;
      const generation = state.generation;
      const inFlight = keychainReadStrict(state, deps).then((result) => {
        if (generation !== state.generation) return result === READ_FAILED ? null : result;
        state.readInFlight = null;
        if (result === READ_FAILED) {
          // 读取失败不缓存 null（可能只是瞬时锁屏），保留 stale 值并进入冷却
          deps.logger.warn("[keychain] readAsync failed; not caching a null");
          state.lastReadFailure = Date.now();
          if (cache.data !== null) state.cache = { data: cache.data, cachedAt: Date.now() };
          return cache.data;
        }
        const data = result ?? cache.data;
        state.cache = { data, cachedAt: Date.now() };
        state.lastReadFailure = null;
        return data;
      });
      state.readInFlight = inFlight;
      return inFlight;
    },
    async readAsyncStrict(_options, strict) {
      const state = currentState();
      const generation = state.generation;
      const result = await keychainReadStrict(state, deps, strict);
      if (result !== READ_FAILED && generation === state.generation) {
        state.cache = { data: (result as StoredCredentials | null) ?? state.cache.data, cachedAt: Date.now() };
        state.lastReadFailure = null;
      }
      return result;
    },
    invalidateCache() {
      invalidateState(currentState());
    },
    mutate(apply) {
      return mutateCredentials(adapter, apply);
    },
    async update(next) {
      const state = currentState();
      invalidateState(state);
      try {
        const service = keychainServiceName(deps, SERVICE_SUFFIX);
        const account = keychainAccountName();
        const hex = Buffer.from(stringifyJson(next), "utf-8").toString("hex");
        // `security -i` 交互模式：一条 add-generic-password 命令走 stdin（-X hex 转义）
        const command = `add-generic-password -U -a "${account}" -s "${service}" -X "${hex}"\n`;
        const result =
          command.length <= SECURITY_STDIN_LIMIT
            ? await deps.runAsync("security", ["-i"], {
                input: command,
                stdio: ["pipe", "pipe", "pipe"],
                reject: false,
                timeout: SECURITY_TIMEOUT_MS,
              })
            : (
                deps.logger.warn(
                  `Keychain payload (${stringifyJson(next).length}B JSON) exceeds security -i stdin limit; using argv`,
                ),
                await deps.runAsync("security", ["add-generic-password", "-U", "-a", account, "-s", service, "-X", hex], {
                  stdio: ["ignore", "pipe", "pipe"],
                  reject: false,
                  timeout: SECURITY_TIMEOUT_MS,
                })
              );
        if (result.exitCode !== 0) {
          if (result.exitCode === ERR_USER_INTERACTION_REQUIRED && state.keychainHoldsItem) {
            return { success: false, transient: true, keychainLocked: true };
          }
          return { success: false, transient: result.timedOut, exitCode: result.exitCode };
        }
        state.keychainHoldsItem = true;
        state.cache = { data: next, cachedAt: Date.now() };
        state.generation++;
        state.readInFlight = null;
        return { success: true };
      } catch {
        return { success: false };
      }
    },
    async delete() {
      const state = currentState();
      invalidateState(state);
      try {
        const service = keychainServiceName(deps, SERVICE_SUFFIX);
        const account = keychainAccountName();
        const { code } = await deps.execWithCode(
          "security",
          ["delete-generic-password", "-a", account, "-s", service],
          { timeout: SECURITY_TIMEOUT_MS, useCwd: false },
        );
        const deleted = code === 0 || code === ERR_ITEM_NOT_FOUND;
        if (deleted) state.keychainHoldsItem = false;
        state.generation++;
        state.readInFlight = null;
        return deleted;
      } catch {
        return false;
      }
    },
  };
  return adapter;
}

// ---------------------------------------------------------------------------
// 明文文件适配器（原始 fx/mx/rwe/Bjt/Hjt/jjt/zjt/Wjt/YI/owe/Hb/XI/ewe/gg/$5/ZI/hx）
// ---------------------------------------------------------------------------

function plaintextPaths(deps: CredentialStoreDeps): { storageDir: string; storagePath: string } {
  const storageDir = secureStorageConfigDir(deps);
  return { storageDir, storagePath: path.join(storageDir, ".credentials.json") };
}

/** `mx`：明文路径（明文禁用时为 null） */
function plaintextPathOrNull(deps: CredentialStoreDeps): string | null {
  return deps.isPlaintextDisabled() ? null : plaintextPaths(deps).storagePath;
}

/** `Bjt`：明文读失败分类（无文件/权限类 → absent；其余 → READ_FAILED） */
function classifyPlaintextReadError(code: string, platform: string): ReadResult {
  if (code === "ENOENT" || code === "EISDIR" || code === "ENOTDIR") return null;
  if ((code === "EACCES" || code === "EPERM") && platform !== "win32") return null;
  return READ_FAILED;
}

/** `Hjt`：严格模式只把 ENOENT 视为 absent */
function classifyPlaintextStrictError(code: string): ReadResult {
  return code === "ENOENT" ? null : READ_FAILED;
}

/** store-copy 状态（原始 owe/Hb/XI/ewe/gg/$5：v5 后端模式下的明文镜像） */
class PlaintextCopyState {
  copy: { storagePath: string | null; text: string | null } | undefined;
  generation = 0;
}
const plaintextCopyByHost = new Map<string, PlaintextCopyState>();
function plaintextCopyState(): PlaintextCopyState {
  const host = hostKeyProvider();
  let state = plaintextCopyByHost.get(host);
  if (!state) {
    state = new PlaintextCopyState();
    plaintextCopyByHost.set(host, state);
  }
  return state;
}
function setCopy(state: PlaintextCopyState, storagePath: string | null, text: string | null): void {
  state.copy = { storagePath, text };
  state.generation++;
}
function clearCopy(state: PlaintextCopyState): void {
  state.copy = undefined;
  state.generation++;
}

/** 后端结果 → 镜像更新（原始 ewe） */
function syncBackendOutcome(
  state: PlaintextCopyState,
  outcome: { state: string; data?: StoredCredentials },
  storagePath: string | null,
  generation: number,
): void {
  if (generation !== state.generation) {
    clearCopy(state);
    return;
  }
  switch (outcome.state) {
    case "present":
      setCopy(state, storagePath, stringifyJson(outcome.data!));
      return;
    case "absent":
    case "corrupt":
    case "refused-symlink":
      setCopy(state, storagePath, null);
      return;
    case "read-failed":
    default:
      clearCopy(state);
      return;
  }
}

/** `ZI`：按运行模式选择明文底层实现 */
function plaintextBackend(
  deps: CredentialStoreDeps,
  options?: { fromStoreCopy?: boolean },
): Pick<SecureStorageAdapter, "readAsync" | "readAsyncStrict" | "update" | "delete"> {
  if (deps.hasStorageBackend() && options?.fromStoreCopy !== undefined) {
    // 原 `Wjt`：经 v5 后端读写并把结果镜像到 store copy
    const store = deps.backendStore!;
    const state = plaintextCopyState();
    const wrap = async <T>(promise: Promise<T>): Promise<T> => {
      try {
        return await promise;
      } catch (error) {
        clearCopy(state);
        throw error;
      }
    };
    return {
      async readAsync() {
        const storagePath = plaintextPathOrNull(deps);
        const generation = state.generation;
        const outcome = (await wrap(store.readCredentials())) as { state: string; data?: StoredCredentials };
        syncBackendOutcome(state, outcome, storagePath, generation);
        return outcome.state === "present" ? outcome.data! : null;
      },
      async readAsyncStrict(_o, strict) {
        const storagePath = plaintextPathOrNull(deps);
        const generation = state.generation;
        const outcome = (await wrap(store.readCredentialsStrict())) as { state: string; data?: StoredCredentials };
        syncBackendOutcome(state, outcome, storagePath, generation);
        if (strict) {
          return outcome.state === "present" ? outcome.data! : outcome.state === "absent" ? null : READ_FAILED;
        }
        switch (outcome.state) {
          case "present":
            return outcome.data!;
          case "absent":
          case "corrupt":
            return null;
          case "refused-symlink":
          case "read-failed":
            return READ_FAILED;
          default:
            return READ_FAILED;
        }
      },
      async update(next) {
        const storagePath = plaintextPathOrNull(deps);
        const generation = state.generation;
        const outcome = await wrap(store.writeCredentials(next));
        if (outcome.state === "written" && generation === state.generation) {
          setCopy(state, storagePath, stringifyJson(next));
        } else {
          clearCopy(state);
        }
        return outcome.state === "written" ? { success: true, warning: PLAINTEXT_WARNING } : { success: false };
      },
      async delete() {
        const storagePath = plaintextPathOrNull(deps);
        const generation = state.generation;
        const outcome = await wrap(store.deleteCredentials());
        if (outcome.state === "deleted" && generation === state.generation) {
          setCopy(state, storagePath, null);
        } else {
          clearCopy(state);
        }
        return outcome.state === "deleted";
      },
    };
  }
  if (deps.isPlaintextDisabled()) {
    // 原 `zjt`：明文禁用 → noop
    return {
      readAsync: async () => null,
      readAsyncStrict: async () => null,
      update: async () => ({ success: false }),
      delete: async () => true,
    };
  }
  // 原 `jjt`：直接读写 `<configDir>/.credentials.json`（0600）
  return {
    async readAsync() {
      const { storagePath } = plaintextPaths(deps);
      try {
        const text = await fsPromises.readFile(storagePath, { encoding: "utf8" });
        return parseJson(text);
      } catch {
        return null;
      }
    },
    async readAsyncStrict(_o, strict) {
      const { storagePath } = plaintextPaths(deps);
      let text: string;
      try {
        text = await fsPromises.readFile(storagePath, { encoding: "utf8" });
      } catch (error) {
        return (strict ? classifyPlaintextStrictError : classifyPlaintextReadError)(
          errorCodeOf(error),
          process.platform,
        ) as ReadResult;
      }
      try {
        return parseJson(text) as StoredCredentials | null;
      } catch {
        return strict ? READ_FAILED : null;
      }
    },
    async update(next) {
      try {
        const { storageDir, storagePath } = plaintextPaths(deps);
        await fsPromises.mkdir(storageDir, { recursive: true });
        await fsPromises.writeFile(storagePath, stringifyJson(next), { mode: 0o600 });
        await fsPromises.chmod(storagePath, 0o600);
        return { success: true, warning: PLAINTEXT_WARNING };
      } catch {
        return { success: false };
      } finally {
        if (deps.hasStorageBackend()) clearCopy(plaintextCopyState());
      }
    },
    async delete() {
      const { storagePath } = plaintextPaths(deps);
      try {
        await fsPromises.unlink(storagePath);
        return true;
      } catch (error) {
        if (errorCodeOf(error) === "ENOENT") return true;
        return false;
      } finally {
        if (deps.hasStorageBackend()) clearCopy(plaintextCopyState());
      }
    },
  };
}

/** `hx`：明文适配器（作为 fallback 腿，osGuarded=false） */
export function createPlaintextAdapter(deps: CredentialStoreDeps): SecureStorageAdapter {
  const adapter: SecureStorageAdapter = {
    name: "plaintext",
    osGuarded: false,
    read(options) {
      const storagePath = plaintextPathOrNull(deps);
      try {
        const copy = deps.hasStorageBackend() && options?.fromStoreCopy === true ? plaintextCopyState().copy : undefined;
        if (copy !== undefined && copy.storagePath === storagePath) {
          if (copy.text === null) return null;
          return JSON.parse(copy.text) as StoredCredentials;
        }
        if (storagePath === null) return null;
        const text = fsSync.readFileSync(storagePath, { encoding: "utf8" });
        return parseJson(text);
      } catch {
        return null;
      }
    },
    invalidateCache() {
      clearCopy(plaintextCopyState());
    },
    readAsync(options) {
      return plaintextBackend(deps, options).readAsync() as Promise<StoredCredentials | null>;
    },
    readAsyncStrict(options, strict) {
      return plaintextBackend(deps, options).readAsyncStrict(options, {
        unreadableFileAs: "failure",
        ...strict,
      }) as Promise<ReadResult>;
    },
    mutate(apply) {
      return mutateCredentials(adapter, apply);
    },
    update(next, options) {
      return plaintextBackend(deps, options).update(next) as Promise<WriteResult>;
    },
    delete(options) {
      return plaintextBackend(deps, options).delete() as Promise<boolean>;
    },
  };
  return adapter;
}

// ---------------------------------------------------------------------------
// Bun.secrets 分块存取（原始 jb/gx/B5/Mo/JI/QI/uo/j5/z5/swe/Vjt/Yjt）
// ---------------------------------------------------------------------------

/** `B5`：校验分块元数据 {n,l}（n∈[1,256]，l≤n*2400） */
export function validateChunkMeta(value: unknown): { n: number; l: number } | null {
  if (!value || typeof value !== "object") return null;
  const { n, l } = value as { n: unknown; l: unknown };
  if (
    typeof n === "number" &&
    typeof l === "number" &&
    Number.isInteger(n) &&
    Number.isInteger(l) &&
    n > 0 &&
    n <= MAX_CHUNKS &&
    l > 0 &&
    l <= n * CHUNK_SIZE
  ) {
    return { n, l };
  }
  return null;
}

/** `Mo`：第 i 块的条目名 `<name>#<i>`（元数据块用 "m"，旧块数哨兵用 "p"） */
function chunkName(name: { service: string; name: string }, index: number | string) {
  return { service: name.service, name: `${name.name}#${index}` };
}

/** Bun.secrets API 的最小形状（原始 JI） */
export interface BunSecretsApi {
  get(query: { service: string; name: string }): Promise<string | null>;
  set(item: { service: string; name: string; value: string }): Promise<void>;
  delete(query: { service: string; name: string }): Promise<void>;
}

/** `JI`：探测 globalThis.Bun.secrets */
export function getBunSecrets(): BunSecretsApi | null {
  const secrets = (globalThis as { Bun?: { secrets?: unknown } }).Bun?.secrets as BunSecretsApi | undefined;
  if (secrets && typeof secrets.get === "function" && typeof secrets.set === "function" && typeof secrets.delete === "function") {
    return secrets;
  }
  return null;
}

/** `j5`：超出 Credential Manager 容量 */
export class OversizeError extends Error {}

/** `uo`：每个 Bun.secrets 调用 2s 超时竞速 */
async function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    promise.finally(() => timer !== undefined && clearTimeout(timer)),
    new Promise<never>((_resolve, reject) => {
      timer = setTimeout((r, l) => r(Error(`${l} timed out after ${BUN_SECRETS_TIMEOUT_MS}ms`)), BUN_SECRETS_TIMEOUT_MS, reject, label).unref();
    }) as Promise<never>,
  ]);
}

/** `z5`：读元数据块 */
async function readChunkMeta(secrets: BunSecretsApi, name: { service: string; name: string }) {
  const raw = await withTimeout(secrets.get(chunkName(name, "m")), "Bun.secrets.get");
  if (!raw) return null;
  try {
    return validateChunkMeta(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** `swe`：读（未分块直读；分块则并行读所有块并校验总长） */
async function readChunked(secrets: BunSecretsApi, name: { service: string; name: string }): Promise<string | null> {
  const meta = await readChunkMeta(secrets, name);
  if (!meta) return withTimeout(secrets.get(name), "Bun.secrets.get");
  const chunks = await Promise.all(
    Array.from({ length: meta.n }, (_v, i) => withTimeout(secrets.get(chunkName(name, i)), "Bun.secrets.get")),
  );
  const joined = chunks.join("");
  if (joined.length !== meta.l || chunks.some((chunk) => chunk == null)) {
    throw Error(`chunked read inconsistent: got ${joined.length}B of ${meta.l}B across ${meta.n} chunks`);
  }
  return Buffer.from(joined, "base64").toString("utf8");
}

/** `Vjt`：写（≤2400B 直写；否则 base64 分块 + 元数据 "m" + 旧块数哨兵 "p"） */
async function writeChunked(
  secrets: BunSecretsApi,
  name: { service: string; name: string },
  value: string,
): Promise<void> {
  const previous = await readChunkMeta(secrets, name);
  const byteLength = Buffer.byteLength(value, "utf8");
  if (byteLength <= CHUNK_SIZE) {
    await withTimeout(secrets.set({ ...name, value }), "Bun.secrets.set");
    if (previous) {
      // 清理旧分块布局
      await withTimeout(secrets.set({ ...chunkName(name, "p"), value: String(previous.n) }), "Bun.secrets.set");
      await withTimeout(secrets.delete(chunkName(name, "m")), "Bun.secrets.delete");
      await Promise.allSettled(
        Array.from({ length: previous.n }, (_v, i) => withTimeout(secrets.delete(chunkName(name, i)), "Bun.secrets.delete")),
      );
      await withTimeout(secrets.delete(chunkName(name, "p")), "Bun.secrets.delete").catch(() => {});
    }
    return;
  }
  const base64 = Buffer.from(value, "utf8").toString("base64");
  const chunks = Math.ceil(base64.length / CHUNK_SIZE);
  if (chunks > MAX_CHUNKS) {
    throw new OversizeError(
      `SecureStorageData too large for Credential Manager (${byteLength}B; max ~${Math.floor((MAX_CHUNKS * CHUNK_SIZE * 3) / 4)}B)`,
    );
  }
  await withTimeout(
    secrets.set({ ...chunkName(name, "p"), value: String(Math.max(previous?.n ?? 0, chunks)) }),
    "Bun.secrets.set",
  );
  await Promise.all(
    Array.from({ length: chunks }, (_v, i) =>
      withTimeout(secrets.set({ ...chunkName(name, i), value: base64.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE) }), "Bun.secrets.set"),
    ),
  );
  await withTimeout(secrets.set({ ...chunkName(name, "m"), value: JSON.stringify({ n: chunks, l: base64.length }) }), "Bun.secrets.set");
  // 删除旧的单条目与超出的旧块
  const deletions: Promise<unknown>[] = [withTimeout(secrets.delete(name), "Bun.secrets.delete")];
  for (let i = chunks; i < (previous?.n ?? 0); i++) {
    deletions.push(withTimeout(secrets.delete(chunkName(name, i)), "Bun.secrets.delete"));
  }
  await Promise.allSettled(deletions);
  await withTimeout(secrets.delete(chunkName(name, "p")), "Bun.secrets.delete").catch(() => {});
}

/** `Yjt`：删除（单条 + 全部块 + 元数据；再按 "p" 哨兵兜底清扫残留块） */
async function deleteChunked(secrets: BunSecretsApi, name: { service: string; name: string }): Promise<void> {
  const meta = await readChunkMeta(secrets, name);
  const deletions = [withTimeout(secrets.delete(name), "Bun.secrets.delete")];
  if (meta) {
    for (let i = 0; i < meta.n; i++) deletions.push(withTimeout(secrets.delete(chunkName(name, i)), "Bun.secrets.delete"));
    deletions.push(withTimeout(secrets.delete(chunkName(name, "m")), "Bun.secrets.delete"));
  }
  await Promise.all(deletions);
  const sentinel = await withTimeout(secrets.get(chunkName(name, "p")), "Bun.secrets.get").catch(() => null);
  const sentinelCount = sentinel ? Math.min(Math.max(parseInt(sentinel, 10) || 0, 0), MAX_CHUNKS) : 0;
  const knownCount = meta?.n ?? 0;
  let sweep = Math.max(knownCount, sentinelCount);
  if (sweep === 0) {
    // 未知旧布局：逐块探测直到第一个空块
    try {
      while (sweep < MAX_CHUNKS && (await withTimeout(secrets.get(chunkName(name, sweep)), "Bun.secrets.get")) !== null) sweep++;
    } catch {
      // 探测失败即止
    }
  }
  await Promise.allSettled([
    withTimeout(secrets.delete(chunkName(name, "m")), "Bun.secrets.delete"),
    withTimeout(secrets.delete(chunkName(name, "p")), "Bun.secrets.delete"),
    ...Array.from({ length: sweep - knownCount }, (_v, i) => withTimeout(secrets.delete(chunkName(name, knownCount + i)), "Bun.secrets.delete")),
  ]);
}

// ---------------------------------------------------------------------------
// Windows 凭据管理器适配器（原始 G5 / cwe / Qjt / ezt / zd）
// ---------------------------------------------------------------------------

export interface CredManEnableProbe {
  /** `Jjt`：新旧配置文件路径 */
  legacyPath: string;
  configPath: string;
}

/** `cwe`：启用判定 memo（启动时递入快照，之后按路径一致性复用） */
class CredManEnableMemo {
  private memo: boolean | undefined;
  private handedIn: { enabled: boolean } & CredManEnableProbe | undefined;
  prime(enabled: boolean, probe: () => CredManEnableProbe): void {
    if (this.memo !== undefined) return;
    this.handedIn = { enabled, ...probe() };
  }
  resolve(probe: () => CredManEnableProbe, evaluate: (paths: CredManEnableProbe) => boolean): boolean {
    if (this.memo !== undefined) return this.memo;
    try {
      const paths = probe();
      const handed = this.handedIn;
      if (handed !== undefined && handed.legacyPath === paths.legacyPath && handed.configPath === paths.configPath) {
        this.memo = handed.enabled;
      } else {
        this.memo = evaluate(paths);
      }
    } catch {
      this.memo = false;
    }
    return this.memo;
  }
  reset(): void {
    this.memo = undefined;
    this.handedIn = undefined;
  }
}

const credManMemoByHost = new Map<string, CredManEnableMemo>();
function credManMemo(): CredManEnableMemo {
  const host = hostKeyProvider();
  let memo = credManMemoByHost.get(host);
  if (!memo) {
    memo = new CredManEnableMemo();
    credManMemoByHost.set(host, memo);
  }
  return memo;
}

/** `Jjt`：探测路径（legacy `.config.json` + 当前 `.claude<suffix>.json`） */
export function credManProbePaths(deps: CredentialStoreDeps): CredManEnableProbe {
  return {
    legacyPath: path.join(deps.configDir(), ".config.json"),
    configPath: path.join(
      process.env.CLAUDE_CONFIG_DIR || os.homedir(),
      `.claude${deps.oauthFileSuffix()}.json`,
    ),
  };
}

/** `ezt`：从配置文件读 cachedGrowthBookFeatures.tengu_windows_credman */
function evaluateCredManEnabled(paths: CredManEnableProbe): boolean {
  let text = "";
  try {
    text = fsSync.readFileSync(paths.legacyPath, "utf8");
  } catch (error) {
    const code = errorCodeOf(error);
    if (code !== "ENOENT" && code !== "ENOTDIR" && code !== "EISDIR" && code !== "ELOOP") throw error;
  }
  if (text === "") text = fsSync.readFileSync(paths.configPath, "utf8");
  return (JSON.parse(text) as { cachedGrowthBookFeatures?: { tengu_windows_credman?: boolean } })
    .cachedGrowthBookFeatures?.tengu_windows_credman === true;
}

/** `Qjt`：Windows CredMan 是否启用（env 强制开关优先） */
export function isWindowsCredManEnabled(deps: CredentialStoreDeps): boolean {
  if (process.env.CLAUDE_CODE_FORCE_WINDOWS_CREDMAN === "1") return true;
  return credManMemo().resolve(() => credManProbePaths(deps), evaluateCredManEnabled);
}

/** `G5`：Windows 凭据管理器适配器（经 Bun.secrets API） */
export function createWindowsCredManAdapter(deps: CredentialStoreDeps): SecureStorageAdapter {
  const adapter: SecureStorageAdapter = {
    name: "windows-credman",
    osGuarded: true,
    read() {
      const state = currentState();
      if (!isWindowsCredManEnabled(deps)) return null;
      return state.cache.cachedAt !== 0 ? state.cache.data : state.lastKnown;
    },
    async readAsync() {
      const state = currentState();
      if (!isWindowsCredManEnabled(deps)) return null;
      const cache = state.cache;
      if (Date.now() - cache.cachedAt < CACHE_TTL_MS) return cache.data;
      if (state.readInFlight) return state.readInFlight;
      const secrets = getBunSecrets();
      if (!secrets) return null;
      const generation = state.generation;
      const inFlight = readChunked(secrets, {
        service: keychainServiceName(deps, SERVICE_SUFFIX),
        name: keychainAccountName(),
      })
        .then((raw) => {
          const data = raw ? parseJson(raw) : null;
          if (generation === state.generation) {
            state.cache = { data, cachedAt: Date.now() };
            state.lastKnown = data;
            state.readInFlight = null;
          }
          return data;
        })
        .catch((error) => {
          deps.logger.warn(`[windows-credman] load failed: ${errorText(error)}`);
          if (generation === state.generation) {
            if (cache.cachedAt !== 0) state.cache = { data: cache.data, cachedAt: Date.now() };
            state.readInFlight = null;
          }
          return cache.cachedAt !== 0 ? cache.data : state.lastKnown;
        });
      state.readInFlight = inFlight;
      return inFlight;
    },
    async readAsyncStrict(_options, strict) {
      const state = currentState();
      const secrets = isWindowsCredManEnabled(deps) ? getBunSecrets() : null;
      if (!secrets) return strict?.inaccessibleAs === "failure" ? READ_FAILED : null;
      const generation = state.generation;
      let raw: string | null;
      try {
        raw = await readChunked(secrets, {
          service: keychainServiceName(deps, SERVICE_SUFFIX),
          name: keychainAccountName(),
        });
      } catch (error) {
        deps.logger.warn(`[windows-credman] strict load failed: ${errorText(error)}`);
        return READ_FAILED;
      }
      let data: StoredCredentials | null;
      try {
        data = raw ? parseJson(raw) : null;
      } catch {
        if (strict?.unparsableEntryAs === "failure") return READ_FAILED;
        data = null;
      }
      if (generation === state.generation) {
        const merged = data ?? state.cache.data;
        state.cache = { data: merged, cachedAt: Date.now() };
        if (merged !== null) state.lastKnown = merged;
      }
      return data;
    },
    invalidateCache() {
      invalidateState(currentState());
    },
    mutate(apply) {
      return mutateCredentials(adapter, apply);
    },
    async update(next) {
      const state = currentState();
      if (!isWindowsCredManEnabled(deps)) return { success: false };
      const secrets = getBunSecrets();
      if (!secrets) return { success: false };
      invalidateState(state);
      try {
        await writeChunked(
          secrets,
          { service: keychainServiceName(deps, SERVICE_SUFFIX), name: keychainAccountName() },
          stringifyJson(next),
        );
        state.cache = { data: next, cachedAt: Date.now() };
        state.lastKnown = next;
        state.generation++;
        state.readInFlight = null;
        return { success: true };
      } catch (error) {
        deps.logger.warn(`[windows-credman] store failed: ${errorText(error)}`);
        if (error instanceof OversizeError) {
          // 注入遥测在 deps 中不可达时保持行为（原 si("secure_storage_credentials_write","credman_oversize")）
          deps.telemetry.featureBad(READ_FAILED_TELEMETRY_FEATURE, "credman_oversize");
        }
        return { success: false };
      }
    },
    async delete() {
      const state = currentState();
      invalidateState(state);
      state.lastKnown = null;
      const secrets = getBunSecrets();
      if (!secrets) return false;
      try {
        await deleteChunked(
          secrets,
          { service: keychainServiceName(deps, SERVICE_SUFFIX), name: keychainAccountName() },
        );
        state.cache = { data: null, cachedAt: Date.now() };
        state.lastKnown = null;
        state.generation++;
        state.readInFlight = null;
        return true;
      } catch (error) {
        deps.logger.warn(`[windows-credman] remove failed: ${errorText(error)}`);
        return false;
      }
    },
  };
  return adapter;
}

// ---------------------------------------------------------------------------
// 组合入口（原始 zd）
// ---------------------------------------------------------------------------

/** `zd`：按平台组合凭据存储（darwin: keychain→plaintext；win32: credman→plaintext；其余: plaintext） */
export function createCredentialStore(deps: CredentialStoreDeps): SecureStorageAdapter {
  if (process.platform === "darwin") {
    return withFallback(createKeychainAdapter(deps), createPlaintextAdapter(deps));
  }
  if (process.platform === "win32" && isWindowsCredManEnabled(deps)) {
    return withFallback(createWindowsCredManAdapter(deps), createPlaintextAdapter(deps));
  }
  return createPlaintextAdapter(deps);
}

/** 计划类型映射（原始 uwe：plan tier → 遥测桶；随本区间一并还原） */
export function planTierBucket(plan: string, tier?: string): "pro" | "max_5x" | "max_20x" | "max_other" | "other" {
  switch (plan) {
    case "pro":
      return "pro";
    case "max":
      switch (tier) {
        case "default_claude_max_5x":
          return "max_5x";
        case "default_claude_max_20x":
          return "max_20x";
        default:
          return "max_other";
      }
    default:
      return "other";
  }
}
