// 有意添加(非原版):供应商管理宿主服务——webview dispatch case 与领域 runtime 之间的门面,
// 对应 ZCodium IProviderSettingsService(renderer↔host 唯一交互面)的方法语义。
// 每个变更操作返回新鲜设置视图(facade 内部已串行化同 Provider 的并发写并自动 refresh)。
import {
  type ModelConfigObject,
  type ModelSelection,
  type ProviderConfigObject,
  type RemoteModelCatalogRequest,
} from "./index";
import { fetchModelhubModels, type ModelhubFetchModelsResult } from "./modelhubFetchModels";
import { completeNewModelSelection } from "./modelSelectionConfig";
import { ProviderHostRuntime } from "./runtime";
import type { ProviderSettingsView } from "./facades";

export interface ProviderSettingsListPayload {
  readonly view: ProviderSettingsView;
  readonly activeSelection: ModelSelection | null;
}

export class ProviderSettingsHostService {
  constructor(
    private readonly runtime: ProviderHostRuntime,
    private readonly log: (message: string) => void,
  ) {}

  async listProviders(): Promise<ProviderSettingsListPayload> {
    const [view, activeSelection] = await Promise.all([
      this.runtime.getSettingsView(),
      this.runtime.currentDefaultModelSelection(),
    ]);
    return { view, activeSelection: activeSelection ?? null };
  }

  async createPersonalProvider(input: {
    readonly templateId?: string;
    readonly providerName?: string;
  }): Promise<ProviderSettingsView> {
    this.log(`创建 Provider: template=${input.templateId ?? "-"} name=${input.providerName ?? "-"}`);
    const creation = await this.runtime.settingsFacade.createPersonalProvider({
      ...(input.templateId ? { templateId: input.templateId } : {}),
      ...(input.providerName ? { providerName: input.providerName } : {}),
    });
    return creation.view;
  }

  async savePersonalProviderOverlay(
    providerId: string,
    config: ProviderConfigObject,
    metadata?: { readonly providerName?: string | null; readonly enabled?: boolean },
  ): Promise<ProviderSettingsView> {
    return this.runtime.settingsFacade.savePersonalProviderOverlay(providerId, config, metadata);
  }

  async deletePersonalProvider(providerId: string): Promise<ProviderSettingsView> {
    this.log(`删除 Provider: ${providerId}`);
    const view = await this.runtime.settingsFacade.deletePersonalProvider(providerId);
    // 级联:删除的是激活供应商时清掉路由选择(下次 spawn 回原生)。
    const active = await this.runtime.currentDefaultModelSelection();
    if (active?.providerId === providerId) await this.runtime.setActiveModelSelection(null);
    return view;
  }

  async addPersonalModel(
    providerId: string,
    modelId: string,
    config: ModelConfigObject,
    useRecommendedConfig?: boolean,
  ): Promise<ProviderSettingsView> {
    return this.runtime.settingsFacade.addPersonalModel(providerId, modelId, config, useRecommendedConfig);
  }

  async savePersonalModelDraft(input: {
    readonly providerId: string;
    readonly originalModelId: string;
    readonly nextModelId: string;
    readonly personalConfig: ModelConfigObject;
    readonly useRecommendedConfig?: boolean;
  }): Promise<ProviderSettingsView> {
    const snapshot = this.runtime.registryService.getSnapshot();
    if (!snapshot) throw new Error("Provider Registry 尚未就绪");
    return this.runtime.settingsFacade.savePersonalModelDraft({
      providerId: input.providerId,
      originalModelId: input.originalModelId,
      nextModelId: input.nextModelId,
      personalConfig: input.personalConfig,
      useRecommendedConfig: input.useRecommendedConfig,
      basedOnRevision: snapshot.registry.revision,
    });
  }

  async setPersonalModelEnabled(providerId: string, modelId: string, enabled: boolean): Promise<ProviderSettingsView> {
    return this.runtime.settingsFacade.setPersonalModelEnabled(providerId, modelId, enabled);
  }

  async deletePersonalModel(providerId: string, modelId: string): Promise<ProviderSettingsView> {
    const view = await this.runtime.settingsFacade.deletePersonalModel(providerId, modelId);
    // 级联:删除的是激活模型时清掉路由选择。
    const active = await this.runtime.currentDefaultModelSelection();
    if (active?.providerId === providerId && active.modelId === modelId) {
      await this.runtime.setActiveModelSelection(null);
    }
    return view;
  }

  async renamePersonalModel(providerId: string, currentModelId: string, nextModelId: string): Promise<ProviderSettingsView> {
    return this.runtime.settingsFacade.renamePersonalModel(providerId, currentModelId, nextModelId);
  }

  async reorderPersonalProviders(providerIds: readonly string[]): Promise<ProviderSettingsView> {
    return this.runtime.settingsFacade.reorderPersonalProviders(providerIds);
  }

  async reorderPersonalModels(providerId: string, modelIds: readonly string[]): Promise<ProviderSettingsView> {
    return this.runtime.settingsFacade.reorderPersonalModels(providerId, modelIds);
  }

  /**
   * 会话级路由覆盖(参考 incipit per-window 隔离):仅作用于该通道实例的后续 spawn,
   * 不落盘、随通道生死。channelKey=通道实例(entry.query),spawn 缝以 this 同键查询。
   */
  async setSessionRouting(
    channelKey: object,
    selection: ModelSelection | null,
  ): Promise<{ readonly sessionActiveSelection: ModelSelection | null }> {
    await this.runtime.setSessionRouting(channelKey, selection);
    this.log(selection ? `会话路由覆盖: ${selection.providerId}/${selection.modelId}` : "会话路由覆盖已清除(回落全局)");
    return { sessionActiveSelection: selection };
  }

  /** 读会话级路由覆盖(webview reload 后重新同步 ✓ 状态)。 */
  getSessionRouting(channelKey: object): Promise<{ readonly sessionActiveSelection: ModelSelection | null }> {
    return Promise.resolve({ sessionActiveSelection: this.runtime.getSessionRouting(channelKey) });
  }

  /** 激活/停用路由:写入 defaultModelSelection 并刷新路由缓存(下次 spawn 生效)。 */
  async setActiveProvider(selection: ModelSelection | null): Promise<ProviderSettingsListPayload> {
    if (selection) {
      // 照 ZCodium:用户主动选型补最高档(见 runtime.setSessionRouting 同款)。
      const completed = completeNewModelSelection(this.runtime.registryService.getView(), selection) ?? selection;
      const validation = this.runtime.registryService.validateSelection(completed);
      if (!validation.ok) {
        throw new Error(`激活选择无效: ${JSON.stringify(validation)}`);
      }
      await this.runtime.setActiveModelSelection(completed);
      this.log(`激活路由: ${completed.providerId}/${completed.modelId}`);
      return this.listProviders();
    }
    await this.runtime.setActiveModelSelection(null);
    this.log("已停用路由(回原生)");
    return this.listProviders();
  }

  /**
   * 拉取模型(照 ZCodium handleFetchModels→fetchModelhubModels):三方言候选 URL 逐个尝试,
   * 命中即返回 {ok, models:[{id, visionGuess}]};失败返回最后原因(设置页直接展示)。
   * dialect 照 resolveModelhubDialect:apiType 含 anthropic → anthropic,其余(含 responses)→ openai-compatible。
   */
  async fetchProviderModels(input: RemoteModelCatalogRequest): Promise<ModelhubFetchModelsResult> {
    return fetchModelhubModels({
      baseUrl: input.baseUrl,
      ...(input.apiKey ? { apiKey: input.apiKey } : {}),
      ...(input.headers ? { headers: input.headers } : {}),
      dialect: String(input.apiType ?? "").includes("anthropic") ? "anthropic" : "openai-compatible",
    });
  }

  /** 连通性测试:以模型列表可达为判据(端点/鉴权/网络三合一)。 */
  async testProviderConnectivity(input: RemoteModelCatalogRequest): Promise<{ readonly ok: boolean; readonly message: string }> {
    const result = await this.fetchProviderModels(input);
    if (result.ok) return { ok: true, message: `OK (${result.models.length} models)` };
    return { ok: false, message: result.error };
  }
}
