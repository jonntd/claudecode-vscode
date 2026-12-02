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

export class ProviderHostRuntime {
  readonly configService: ProviderConfigService;
  readonly registryService: ProviderRegistryService;
  readonly settingsFacade: ProviderSettingsFacade;
  readonly selectionFacade: ModelSelectionFacade;
  readonly #personalRepository: NodePersonalProviderConfigRepository;
  #cachedRouting: ProviderRoutingResolution | undefined;
  // 有意添加(非原版):会话级路由覆盖(参考 incipit per-window API 隔离语义)——
  // 键=通道实例(ConversationChannel),覆盖仅存活于该窗口/通道生命周期,不落盘。
  // spawn 侧解析优先级:会话覆盖 > 全局激活供应商。Map 直持键(与 incipit sessionSettingsCache
  // 同款无界缓存;通道关闭时的残留条目在下次同键设置/Registry 重解析失败时清除)。
  #sessionRouting = new Map<object, { selection: ModelSelection; resolution: ProviderRoutingResolution | undefined }>();
  #translationProxies = new Map<string, Promise<TranslationProxy>>();
  #disposed = false;

  constructor(options: { readonly configPath?: string; readonly pollingIntervalMs?: number | false } = {}) {
    const builtinSource = new StaticZCodeBuiltinProviderConfigSource();
    this.#personalRepository = new NodePersonalProviderConfigRepository({
      filePath: options.configPath ?? providerConfigPath(),
      ...(options.pollingIntervalMs === undefined ? {} : { pollingIntervalMs: options.pollingIntervalMs }),
      onRecovery: (event) => runtimeLogger(`provider_config.json 无效,以空配置降级: ${String(event.error)}`),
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
    const key = JSON.stringify([config.apiType, config.baseUrl, config.apiKey ?? null, config.headers ?? null]);
    let proxyPromise = this.#translationProxies.get(key);
    if (!proxyPromise) {
      proxyPromise = createTranslationProxy((message) => runtimeLogger(message))
        .then((proxy) => {
          proxy.setUpstream(config);
          return proxy;
        })
        .catch((error) => {
          if (this.#translationProxies.get(key) === proxyPromise) {
            this.#translationProxies.delete(key);
          }
          throw error;
        });
      this.#translationProxies.set(key, proxyPromise);
    }
    return proxyPromise;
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
      if (entry !== undefined) return entry.resolution ?? undefined;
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
    entry.resolution = await this.resolveSelectionRouting(completed);
  }

  /** 读会话级覆盖(宿主侧通道实例持久,webview reload 后可经此重新同步 ✓ 状态)。 */
  getSessionRouting(sessionKey: object): ModelSelection | null {
    return this.#sessionRouting.get(sessionKey)?.selection ?? null;
  }

  /** 通道关闭时清理会话级路由覆盖,避免 Map 强引用已关闭通道导致内存泄漏。 */
  clearSessionRouting(sessionKey: object): void {
    this.#sessionRouting.delete(sessionKey);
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

  async #refreshRoutingCache(reason: string): Promise<void> {
    try {
      // 会话覆盖随 Registry 变化重解析(预设 JSON 更新/供应商编辑后保持一致)。
      for (const [key, entry] of [...this.#sessionRouting.entries()]) {
        try {
          entry.resolution = await this.resolveSelectionRouting(entry.selection);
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
    } catch (error) {
      this.#cachedRouting = undefined;
      runtimeLogger(`路由缓存刷新失败(${reason}): ${String(error)}`);
    }
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.registryService.dispose();
    this.configService.dispose();
    this.#personalRepository.dispose();
    for (const proxyPromise of this.#translationProxies.values()) {
      void proxyPromise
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
