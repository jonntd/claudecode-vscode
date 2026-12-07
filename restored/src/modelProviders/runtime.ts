// 有意添加(非原版):模型供应商宿主运行时——把领域层(ProviderConfigService/RegistryService/Facade)
// 与路由决策(routingEnv)装配成扩展宿主单例。
//
// 装配拓扑(对应 ZCodium packages/services/src/model-provider/providerRuntime.ts + providerConfigRuntime.ts):
//   StaticZCodeBuiltinProviderConfigSource(Built-in 静态预设)
//     + NodePersonalProviderConfigRepository(<configHome>/provider_config.json,Personal 落盘)
//     → ProviderConfigService → ProviderConfigResolver(内部) → ProviderRegistryService
//     → ProviderSettingsFacade(设置面) + ModelSelectionFacade(选择面)。
//
// 同步/异步边界:路由决策由异步链(registry 变更→重解析)维护缓存,spawn 侧
// applyActiveProviderRoutingEnv(env) 同步读缓存——channel 构造与 resolveClaudeBinary 都是同步上下文。
import { createHash } from "crypto";
import * as os from "os";
import * as path from "path";
import {
  ModelSelection,
  NodePersonalProviderConfigRepository,
  ProviderConfigService,
  ProviderRegistryService,
  ProviderSettingsFacade,
  ModelSelectionFacade,
  StaticZCodeBuiltinProviderConfigSource,
  applyProviderRoutingEnv,
  buildProviderRoutingSettingsJson,
  type ProviderRoutingResolution,
  type ProviderConfigLayerSnapshot,
  type ProviderSource,
} from "./index";
import type { ProviderSettingsView } from "./facades";
import { serializeRegistryProviderConfig } from "./resolver";
import type { RegistryProviderConfig } from "./resolver";
import { createTranslationProxy, type TranslationProxy, type TranslationUpstreamConfig } from "./translationProxy";
// 有意添加(非原版):completeNewModelSelection 移植自 ZCodium model-selection-config.ts——
// 用户主动选型时构造最高推理档位;不带档位的选择(药丸/对话框 pick)在此补齐后才校验。
import { completeNewModelSelection } from "./modelSelectionConfig";

/** 诊断出口:由宿主装配方(批次 2 接 cliBridgeManager logger)注入;默认 console.error。 */
let runtimeLogger: (message: string) => void = (message) => console.error(`[modelProviders] ${message}`);
export function setProviderRuntimeLogger(logger: (message: string) => void): void {
  runtimeLogger = logger;
}

/** Personal 配置文件路径:与 cliBridgeManager DEFAULT_CONFIG_HOME(原始 bg @50433)同语义。 */
export function providerConfigPath(configHome?: string): string {
  const home =
    configHome ??
    (process.env.CLAUDE_CONFIG_DIR ? process.env.CLAUDE_CONFIG_DIR : path.join(os.homedir(), ".claude"));
  return path.join(home, "provider_config.json");
}

/** 未被任何激活路由或会话覆盖引用的旧翻译代理在空闲超过此宽限后关闭，防端口与旧凭据泄漏。 */
const PROXY_EVICTION_GRACE_MS = 30_000;
/** 宽限期内最多保留的未引用空闲代理数；超出则按最久未用立即淘汰，避免连续编辑供应商时端口膨胀。 */
const MAX_RETAINED_IDLE_PROXIES = 2;

interface ProxyEntry {
  promise: Promise<TranslationProxy>;
  proxy?: TranslationProxy;
  unreferencedSince?: number;
}

function hashTranslationUpstreamKey(config: TranslationUpstreamConfig): string {
  const sortedHeaders = config.headers
    ? Object.entries(config.headers).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    : null;
  // 对配置（含 apiKey）做 SHA-256 摘要作为 Map 键，不在键表里保留明文密钥。
  return createHash("sha256")
    .update(JSON.stringify([config.apiType, config.baseUrl, config.apiKey ?? null, sortedHeaders]))
    .digest("hex");
}

export class ProviderHostRuntime {
  readonly configService: ProviderConfigService;
  readonly registryService: ProviderRegistryService;
  readonly settingsFacade: ProviderSettingsFacade;
  readonly selectionFacade: ModelSelectionFacade;
  readonly #personalRepository: NodePersonalProviderConfigRepository;
  #cachedRouting: ProviderRoutingResolution | undefined;
  #routingChain: Promise<unknown> = Promise.resolve();
  // 有意添加(非原版):会话级路由覆盖(参考 incipit per-window API 隔离语义)——
  // 键=通道实例(ConversationChannel),覆盖仅存活于该窗口/通道生命周期,不落盘。
  // spawn 侧解析优先级:会话覆盖 > 全局激活供应商。Map 直持键(与 incipit sessionSettingsCache
  // 同款无界缓存;通道关闭时的残留条目在下次同键设置/Registry 重解析失败时清除)。
  #sessionRouting = new Map<object, { selection: ModelSelection; resolution: ProviderRoutingResolution | undefined }>();
  #translationProxies = new Map<string, ProxyEntry>();
  #proxyPruneTimer: ReturnType<typeof setTimeout> | undefined;
  #disposed = false;

  constructor(options: { readonly configPath?: string; readonly pollingIntervalMs?: number | false } = {}) {
    const builtinSource = new StaticZCodeBuiltinProviderConfigSource();
    this.#personalRepository = new NodePersonalProviderConfigRepository({
      filePath: options.configPath ?? providerConfigPath(),
      ...(options.pollingIntervalMs === undefined ? {} : { pollingIntervalMs: options.pollingIntervalMs }),
      onRecovery: (event) =>
        event.stage === "rewrite"
          ? runtimeLogger(`provider_config.json 规范化回写失败(配置内容未变): ${String(event.error)}`)
          : runtimeLogger(`provider_config.json 无效,以空配置降级: ${String(event.error)}`),
      onPollingError: (error) => runtimeLogger(`provider_config.json 轮询读取失败: ${String(error)}`),
    });
    this.configService = new ProviderConfigService({
      zcodeBuiltinSource: builtinSource,
      personalRepository: this.#personalRepository,
    });
    this.registryService = new ProviderRegistryService({ configSource: this.configService });
    // mutations 目标:configService 事务方法 + refresh 指向 registryService(照 ZCodium createSettingsMutationTarget;
    // refreshSources 无远端事实源,不配置——Facade 回退用 refresh)。
    const mutations = {
      createPersonalProvider: (input?: Parameters<ProviderConfigService["createPersonalProvider"]>[0]) =>
        this.configService.createPersonalProvider(input ?? {}),
      savePersonalProviderOverlay: (
        providerId: string,
        config: Parameters<ProviderConfigService["savePersonalProviderOverlay"]>[1],
        membership?: Parameters<ProviderConfigService["savePersonalProviderOverlay"]>[2],
        metadata?: Parameters<ProviderConfigService["savePersonalProviderOverlay"]>[3],
      ) => this.configService.savePersonalProviderOverlay(providerId, config, membership, metadata),
      deletePersonalProvider: (providerId: string) => this.configService.deletePersonalProvider(providerId),
      reorderPersonalProviders: (providerIds: readonly string[]) =>
        this.configService.reorderPersonalProviders(providerIds),
      reorderPersonalModels: (providerId: string, modelIds: readonly string[], membership?: never) =>
        this.configService.reorderPersonalModels(providerId, modelIds, membership),
      addPersonalModel: this.configService.addPersonalModel.bind(this.configService),
      renamePersonalModel: (
        providerId: string,
        currentModelId: string,
        nextModelId: string,
        membership?: never,
      ) => this.configService.renamePersonalModel(providerId, currentModelId, nextModelId, membership),
      deletePersonalModel: (providerId: string, modelId: string, membership?: never) =>
        this.configService.deletePersonalModel(providerId, modelId, membership),
      setPersonalModelEnabled: (providerId: string, modelId: string, enabled: boolean, membership?: never) =>
        this.configService.setPersonalModelEnabled(providerId, modelId, enabled, membership),
      savePersonalModelDraft: (
        providerId: string,
        originalModelId: string,
        nextModelId: string,
        config: Parameters<ProviderConfigService["savePersonalModelDraft"]>[3],
        expectedPersonalRevision: string,
        useRecommendedConfig?: boolean,
        membership?: never,
      ) =>
        this.configService.savePersonalModelDraft(
          providerId,
          originalModelId,
          nextModelId,
          config,
          expectedPersonalRevision,
          useRecommendedConfig,
          membership,
        ),
      refresh: (reason: string) => this.registryService.refresh(reason),
    };
    this.settingsFacade = new ProviderSettingsFacade(this.registryService, mutations);
    this.selectionFacade = new ModelSelectionFacade(this.registryService);
  }

  async start(): Promise<void> {
    this.#assertNotDisposed();
    await this.registryService.start();
    this.registryService.onDidChange(() => void this.#refreshRoutingCache("registry-changed"));
    await this.#refreshRoutingCache("start");
  }

  /** 设置面视图(批次 2 的 providers_list 响应载荷)。 */
  async getSettingsView(): Promise<ProviderSettingsView> {
    this.#assertNotDisposed();
    await this.registryService.refresh("settings-read");
    return this.settingsFacade.getView();
  }

  /** 读当前默认选择(持久在 provider_config.json 信封的 defaultModelSelection 字段)。 */
  async currentDefaultModelSelection(): Promise<ModelSelection | undefined> {
    this.#assertNotDisposed();
    const snapshot = await this.#personalRepository.read();
    return snapshot.defaultModelSelection;
  }

  /** 持久化/清除激活选择(批次 2 的 set_active_provider 写入点)。 */
  async setActiveModelSelection(selection: ModelSelection | null): Promise<void> {
    this.#assertNotDisposed();
    await this.#personalRepository.update((current: ProviderConfigLayerSnapshot) => ({
      providers: current.providers,
      models: current.models,
      providerOrder: current.providerOrder,
      defaultModelSelection: selection ?? undefined,
    }));
    await this.#refreshRoutingCache("set-active");
  }

  /** 由当前 Registry 解析激活路由;选择缺失/失效(undefined)即无路由。 */
  async resolveActiveRouting(): Promise<ProviderRoutingResolution | undefined> {
    this.#assertNotDisposed();
    const selection = await this.currentDefaultModelSelection();
    if (!selection) return undefined;
    return this.resolveSelectionRouting(selection);
  }

  async #ensureTranslationProxy(config: TranslationUpstreamConfig): Promise<TranslationProxy> {
    this.#assertNotDisposed();
    const key = hashTranslationUpstreamKey(config);
    let entry = this.#translationProxies.get(key);
    if (!entry) {
      const created: ProxyEntry = { promise: undefined as unknown as Promise<TranslationProxy> };
      created.promise = createTranslationProxy((message) => runtimeLogger(message))
        .then((proxy) => {
          if (this.#disposed) {
            void proxy.close().catch(() => {});
            throw new Error("ProviderHostRuntime 已 dispose");
          }
          proxy.setUpstream(config);
          created.proxy = proxy;
          created.unreferencedSince = undefined;
          return proxy;
        })
        .catch((error) => {
          if (this.#translationProxies.get(key) === created) {
            this.#translationProxies.delete(key);
          }
          throw error;
        });
      entry = created;
      this.#translationProxies.set(key, entry);
    } else {
      entry.unreferencedSince = undefined;
    }
    return entry.promise;
  }

  /**
   * 淘汰不再被全局激活路由或任何会话级覆盖引用的空闲翻译代理。
   * 在途请求数 > 0 的代理绝不被提前关闭；宽限期内最多保留 MAX_RETAINED_IDLE_PROXIES 个
   * 以便刚切走尚未重启的忙通道完成当前轮次，超出或超期则立即关闭释放端口与旧 apiKey。
   */
  async pruneUnusedTranslationProxies(graceMs = PROXY_EVICTION_GRACE_MS): Promise<number> {
    if (this.#disposed) return 0;
    const referencedUrls = new Set<string>();
    if (this.#cachedRouting?.proxyBaseUrl) {
      referencedUrls.add(this.#cachedRouting.proxyBaseUrl);
    }
    for (const sessionEntry of this.#sessionRouting.values()) {
      if (sessionEntry.resolution?.proxyBaseUrl) {
        referencedUrls.add(sessionEntry.resolution.proxyBaseUrl);
      }
    }
    const now = Date.now();
    const candidates: Array<{ key: string; entry: ProxyEntry; lastActive: number }> = [];
    for (const [key, entry] of this.#translationProxies.entries()) {
      const proxy = entry.proxy;
      if (!proxy) continue;
      if (referencedUrls.has(proxy.url)) {
        entry.unreferencedSince = undefined;
        continue;
      }
      if (proxy.inFlightCount() > 0) {
        entry.unreferencedSince = undefined;
        continue;
      }
      if (entry.unreferencedSince === undefined) {
        entry.unreferencedSince = now;
      }
      candidates.push({ key, entry, lastActive: Math.max(proxy.lastActivityAt(), entry.unreferencedSince) });
    }
    candidates.sort((a, b) => a.lastActive - b.lastActive);
    const toClose: Array<{ key: string; entry: ProxyEntry }> = [];
    let remainingIdle = candidates.length;
    for (const item of candidates) {
      const expired = now - item.entry.unreferencedSince! >= graceMs;
      const overCap = remainingIdle > MAX_RETAINED_IDLE_PROXIES;
      if (expired || overCap) {
        toClose.push({ key: item.key, entry: item.entry });
        remainingIdle -= 1;
      }
    }
    let closedCount = 0;
    await Promise.all(
      toClose.map(async ({ key, entry }) => {
        if (this.#translationProxies.get(key) !== entry) return;
        const proxy = entry.proxy;
        if (!proxy || proxy.inFlightCount() > 0) return;
        this.#translationProxies.delete(key);
        try {
          await proxy.close();
          closedCount += 1;
        } catch (error) {
          runtimeLogger(`空闲翻译代理关闭失败: ${String(error)}`);
        }
      }),
    );
    if (remainingIdle > 0 && !this.#disposed) {
      this.#scheduleProxyPrune(graceMs);
    }
    return closedCount;
  }

  #scheduleProxyPrune(delayMs = PROXY_EVICTION_GRACE_MS): void {
    if (this.#disposed || this.#proxyPruneTimer) return;
    this.#proxyPruneTimer = setTimeout(() => {
      this.#proxyPruneTimer = undefined;
      void this.pruneUnusedTranslationProxies();
    }, delayMs);
    this.#proxyPruneTimer.unref?.();
  }

  /** spawn 侧同步入口:应用缓存路由(会话覆盖优先)。失败只记日志,不阻断启动(fail-open 回原生端点)。 */
  applyRoutingEnvSync(env: NodeJS.ProcessEnv, sessionKey?: object): void {
    const routing = this.getActiveRoutingSnapshot(sessionKey);
    if (!routing) return;
    try {
      applyProviderRoutingEnv(env, routing);
      runtimeLogger(
        `路由已注入: provider=${routing.providerId} model=${routing.modelId} api=${routing.apiType} base=${routing.baseUrl}`,
      );
    } catch (error) {
      runtimeLogger(`路由注入失败,回退原生端点: ${String(error)}`);
    }
  }

  /** 同步读缓存快照(spawn 侧覆盖 --model 用);会话覆盖优先。 */
  getActiveRoutingSnapshot(sessionKey?: object): ProviderRoutingResolution | undefined {
    if (sessionKey !== undefined) {
      const entry = this.#sessionRouting.get(sessionKey);
      // entry 存在但 resolution 未就绪(解析中/解析失败/供应商已被删)时**回落全局** ——
      // 返回 undefined 会让 spawn 完全不注入路由,CLI 带着用户真实凭据打官方端点,
      // 而不是打用户选的那个供应商。回落全局是严格更安全的兜底。
      if (entry !== undefined && entry.resolution !== undefined) return entry.resolution;
    }
    return this.#cachedRouting;
  }

  /**
   * 设置/清除会话级路由覆盖(参考 incipit models_set_request 的 per-window 快照更新)。
   * selection=null 清除该会话覆盖(回落全局);立即按当前 Registry 解析缓存。
   */
  async setSessionRouting(sessionKey: object, selection: ModelSelection | null): Promise<void> {
    this.#assertNotDisposed();
    if (selection === null) {
      this.#sessionRouting.delete(sessionKey);
      return;
    }
    // 照 ZCodium:用户主动选型补最高档(药丸/对话框 pick 不携带 options.reasoningLevel)。
    const completed = completeNewModelSelection(this.registryService.getView(), selection) ?? selection;
    const validation = this.registryService.validateSelection(completed);
    if (!validation.ok) {
      throw new Error(`会话路由选择无效: ${JSON.stringify(validation)}`);
    }
    const entry = { selection: completed, resolution: undefined as ProviderRoutingResolution | undefined };
    this.#sessionRouting.set(sessionKey, entry);
    try {
      entry.resolution = await this.resolveSelectionRouting(completed);
    } catch (error) {
      // 解析失败(翻译代理创建失败等)时清掉条目,别留一个 resolution 永远 undefined 的
      // 陈旧覆盖在表里 —— 否则该会话每次 spawn 都走兜底路径且无从自愈。
      // 与 #refreshRoutingCache 的会话重解析失败处理同款。
      if (this.#sessionRouting.get(sessionKey) === entry) this.#sessionRouting.delete(sessionKey);
      throw error;
    }
  }

  /** 读会话级覆盖(宿主侧通道实例持久,webview reload 后可经此重新同步 ✓ 状态)。 */
  getSessionRouting(sessionKey: object): ModelSelection | null {
    return this.#sessionRouting.get(sessionKey)?.selection ?? null;
  }

  /** 通道关闭时清理会话级路由覆盖,避免 Map 强引用已关闭通道导致内存泄漏。 */
  clearSessionRouting(sessionKey: object): void {
    const deleted = this.#sessionRouting.delete(sessionKey);
    if (deleted) {
      void this.pruneUnusedTranslationProxies();
    }
  }

  /** 按 selection 解析路由(会话覆盖与全局共用;openai-* 自动挂代理)。 */
  async resolveSelectionRouting(selection: ModelSelection): Promise<ProviderRoutingResolution | undefined> {
    const provider = this.registryService.getProvider(selection.providerId);
    if (!provider || provider.config.visibility === "hidden") return undefined;
    const model = provider.models.find((m) => m.modelId === selection.modelId);
    if (!model) return undefined;
    const contextWindow = model.config.properties.contextWindow;
    const config = provider.config as RegistryProviderConfig;
    const apiKey = config.access.type === "zhipu-coding-plan-api-key" || config.access.type === "api-key"
      ? config.access.apiKey
      : null;
    if (config.api.type === "anthropic-messages") {
      return {
        providerId: selection.providerId,
        modelId: selection.modelId,
        apiType: config.api.type,
        baseUrl: config.api.baseUrl,
        apiKey,
        headers: config.api.headers ?? null,
        ...(typeof contextWindow === "number" && contextWindow > 0 ? { contextWindow } : {}),
      };
    }
    const proxy = await this.#ensureTranslationProxy({
      apiType: config.api.type,
      baseUrl: config.api.baseUrl,
      apiKey,
      headers: config.api.headers ?? null,
    });
    return {
      providerId: selection.providerId,
      modelId: selection.modelId,
      apiType: config.api.type,
      baseUrl: config.api.baseUrl,
      apiKey,
      headers: config.api.headers ?? null,
      proxyBaseUrl: proxy.url,
      ...(typeof contextWindow === "number" && contextWindow > 0 ? { contextWindow } : {}),
    };
  }

  /**
   * 串行化(照 repository.ts 的 updateModuleChain 写法):切激活供应商必然触发两次并发刷新
   * ——repository.update 经 configService→registryService 的 onDidChange 跑一次 "registry-changed"
   * (void 不 await),setActiveModelSelection 自己再 await 一次 "set-active"。两次都 await 磁盘读
   * 与 #ensureTranslationProxy(首次含 server.listen),完成顺序无保证,先跑完的可能后写
   * #cachedRouting → 路由停在旧值,直到下次 Registry 变化才自愈。
   */
  #refreshRoutingCache(reason: string): Promise<void> {
    const run = this.#routingChain.then(() => this.#refreshRoutingCacheInner(reason));
    // 链上的失败不能阻断后续刷新;失败只向本次调用者传播。
    this.#routingChain = run.catch(() => undefined);
    return run;
  }

  async #refreshRoutingCacheInner(reason: string): Promise<void> {
    try {
      // 会话覆盖随 Registry 变化重解析(预设 JSON 更新/供应商编辑后保持一致)。
      for (const [key, entry] of [...this.#sessionRouting.entries()]) {
        try {
          entry.resolution = await this.resolveSelectionRouting(entry.selection);
          // 供应商被删/隐藏或模型不在名单里时 resolveSelectionRouting 是 return undefined 而非抛错,
          // 只清 catch 分支会留下 resolution 永远 undefined 的陈旧覆盖:UI 仍显示该供应商,
          // 实际 spawn 已静默回落全局。两种 undefined 来源都是稳定状态,不存在瞬时抖动误删。
          if (entry.resolution === undefined) this.#sessionRouting.delete(key);
        } catch (sessionError) {
          runtimeLogger(`会话路由重解析失败(${reason}): ${String(sessionError)}`);
          this.#sessionRouting.delete(key);
        }
      }
      this.#cachedRouting = await this.resolveActiveRouting();
      if (this.#cachedRouting) {
        runtimeLogger(
          `路由缓存已更新(${reason}): provider=${this.#cachedRouting.providerId} model=${this.#cachedRouting.modelId}`,
        );
      }
      await this.pruneUnusedTranslationProxies();
    } catch (error) {
      this.#cachedRouting = undefined;
      runtimeLogger(`路由缓存刷新失败(${reason}): ${String(error)}`);
    }
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    if (this.#proxyPruneTimer) {
      clearTimeout(this.#proxyPruneTimer);
      this.#proxyPruneTimer = undefined;
    }
    this.registryService.dispose();
    this.configService.dispose();
    this.#personalRepository.dispose();
    for (const entry of this.#translationProxies.values()) {
      void entry.promise
        .then((proxy) => proxy.close())
        .catch((error) => runtimeLogger(`翻译代理关闭失败: ${String(error)}`));
    }
    this.#translationProxies.clear();
    this.#sessionRouting.clear();
  }

  #assertNotDisposed(): void {
    if (this.#disposed) throw new Error("ProviderHostRuntime 已 dispose");
  }
}

let runtimeSingleton: ProviderHostRuntime | undefined;
let runtimeStartPromise: Promise<void> | undefined;

/** 惰性单例(测试可注入 configPath/polling 关闭)。 */
export function getProviderRuntime(options?: {
  readonly configPath?: string;
  readonly pollingIntervalMs?: number | false;
}): ProviderHostRuntime {
  if (!runtimeSingleton) {
    runtimeSingleton = new ProviderHostRuntime(options);
    runtimeStartPromise = runtimeSingleton
      .start()
      .catch((error) => runtimeLogger(`ProviderHostRuntime 启动失败: ${String(error)}`));
  }
  return runtimeSingleton;
}

export function disposeProviderRuntime(): void {
  runtimeSingleton?.dispose();
  runtimeSingleton = undefined;
  runtimeStartPromise = undefined;
}

/** 供装配方等待首份路由缓存就绪(批次 2 接线)。 */
export function whenProviderRuntimeReady(): Promise<void> {
  getProviderRuntime();
  return runtimeStartPromise ?? Promise.resolve();
}

/**
 * spawn 注入缝的同步入口(controller/channel.ts 两处调用)。
 * 单例未就绪/未配置供应商时不改动 env。
 */
export function applyActiveProviderRoutingEnv(env: NodeJS.ProcessEnv, sessionKey?: object): void {
  if (!runtimeSingleton) return;
  runtimeSingleton.applyRoutingEnvSync(env, sessionKey);
}

/** 同步读取激活路由的模型 ID(channel.spawnClaude 以之覆盖 --model);会话覆盖优先;无路由返回 undefined。 */
export function getActiveProviderModelIdSync(sessionKey?: object): string | undefined {
  return runtimeSingleton?.getActiveRoutingSnapshot(sessionKey)?.modelId;
}

/**
 * 同步读某会话是否设了会话级路由覆盖(runtime 未启动时返回 false,不创建单例)。
 * 供 cliBridgeManager 在同步的重连判定里跳过"用户显式钉了模型"的会话。
 */
export function hasSessionRoutingOverrideSync(sessionKey: object): boolean {
  return runtimeSingleton?.getSessionRouting(sessionKey) != null;
}

/** 同步生成激活路由的 CLI `--settings` JSON(压过 ~/.claude/settings.json 的 env 覆盖);无路由返回 undefined。 */
export function getActiveProviderSettingsJsonSync(sessionKey?: object): string | undefined {
  const routing = runtimeSingleton?.getActiveRoutingSnapshot(sessionKey);
  if (!routing) return undefined;
  try {
    return buildProviderRoutingSettingsJson(routing);
  } catch (error) {
    runtimeLogger(`构造路由 --settings 失败,回退默认配置: ${String(error)}`);
    return undefined;
  }
}

/** 通道关闭时清理会话级路由覆盖(供 cliBridgeManager.closeChannel 调用)。 */
export function clearActiveSessionRouting(sessionKey: object): void {
  runtimeSingleton?.clearSessionRouting(sessionKey);
}

export type { ProviderSource };
