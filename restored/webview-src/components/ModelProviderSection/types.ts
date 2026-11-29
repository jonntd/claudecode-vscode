// 有意添加(非原版):供应商管理 wire/form 类型。
// 移植自 ZCodium packages/ui/src/lib/providerSettingsFormTypes.ts + provider 领域 view 类型;
// accountState 字段随账号体系裁剪。形状必须与宿主 providerSettingsService/cliBridgeManager case 一致。
export type ProviderApiType = "anthropic-messages" | "openai-chat-completions" | "openai-responses";

export interface ModelSelectionWire {
  readonly providerId: string;
  readonly modelId: string;
  readonly options?: { readonly reasoningLevel?: string };
}

export interface ConfigValidationIssueWire {
  readonly code: string;
  readonly path: readonly string[];
  readonly message: string;
}

/** ModelConfig 裸数据形状(领域 schema 的 JSON 面)。 */
export interface ModelConfigWire {
  enabled?: boolean;
  properties?: {
    requiresMfjsToolSchema?: boolean;
    contextWindow?: number;
    inputFormat?: {
      supportsText?: boolean;
      supportsImage?: boolean;
      supportsVideo?: boolean;
      supportsAudio?: boolean;
      supportsPdf?: boolean;
    } | null;
    outputFormat?: { supportsText?: boolean } | null;
    supportsToolCall?: boolean;
    supportsJsonSchemaOutput?: boolean;
    supportsNativeWebSearch?: boolean;
    supportsMidConversationSystem?: boolean;
  } | null;
  optionSpecs?: {
    reasoningLevel?: { values?: readonly string[]; map?: string } | null;
    maxOutputTokens?: { max?: number; map?: string } | null;
  } | null;
}

export interface ProviderConfigWire {
  group?: string | null;
  logo?: { type: "builtin"; key: string } | null;
  access?: { type: string; apiKey?: string | null; apiKeyManagementUrl?: string | null } | null;
  api?: { type?: ProviderApiType; baseUrl?: string | null; headers?: Record<string, string> | null } | null;
  builtinModelIds?: readonly string[] | null;
  personalModelIds?: readonly string[] | null;
  modelOrder?: readonly string[] | null;
  visibility?: string | null;
}

export interface ProviderModelViewWire {
  readonly kind: "candidate";
  readonly modelId: string;
  readonly builtin: boolean;
  readonly effectiveBuiltinConfig: ModelConfigWire;
  readonly personalExactConfig?: ModelConfigWire;
  readonly useRecommendedConfig?: boolean;
  readonly effectiveConfig: ModelConfigWire;
  readonly enabled: boolean;
  readonly executable: boolean;
  readonly selectable: boolean;
  readonly issues: readonly ConfigValidationIssueWire[];
}

export interface ProviderViewWire {
  readonly providerName?: string | null;
  readonly templateId?: string | null;
  readonly enabled: boolean;
  readonly providerId: string;
  readonly executable: boolean;
  readonly effectiveBuiltinConfig?: ProviderConfigWire;
  readonly personalConfig?: ProviderConfigWire;
  readonly effectiveConfig: ProviderConfigWire;
  readonly issues: readonly ConfigValidationIssueWire[];
  readonly models: readonly ProviderModelViewWire[];
}

export interface ProviderTemplateViewWire {
  readonly templateId: string;
  readonly templateNameMap: Readonly<Record<string, string | undefined>>;
  readonly config: ProviderConfigWire;
}

export interface ProviderSettingsViewWire {
  readonly revision: number;
  readonly providerTemplates: readonly ProviderTemplateViewWire[];
  readonly providerOrder: readonly string[];
  readonly providers: readonly ProviderViewWire[];
}

export interface RemoteModelCatalogInput {
  readonly apiType: ProviderApiType;
  readonly baseUrl: string;
  readonly apiKey?: string | null;
  readonly headers?: Record<string, string> | null;
}

/** 宿主 context 暴露的供应商管理面(store.ts 门面 14 方法)。 */
export interface ModelProviderApi {
  listProviders(): Promise<{ view: ProviderSettingsViewWire; activeSelection: ModelSelectionWire | null }>;
  createPersonalProvider(input?: { templateId?: string; providerName?: string }): Promise<ProviderSettingsViewWire>;
  savePersonalProviderOverlay(
    providerId: string,
    config: ProviderConfigWire,
    metadata?: { providerName?: string | null; enabled?: boolean },
  ): Promise<ProviderSettingsViewWire>;
  deletePersonalProvider(providerId: string): Promise<ProviderSettingsViewWire>;
  addPersonalModel(
    providerId: string,
    modelId: string,
    config: ModelConfigWire,
    useRecommendedConfig?: boolean,
  ): Promise<ProviderSettingsViewWire>;
  savePersonalModelDraft(input: {
    providerId: string;
    originalModelId: string;
    nextModelId: string;
    personalConfig: ModelConfigWire;
    useRecommendedConfig?: boolean;
  }): Promise<ProviderSettingsViewWire>;
  setPersonalModelEnabled(providerId: string, modelId: string, enabled: boolean): Promise<ProviderSettingsViewWire>;
  deletePersonalModel(providerId: string, modelId: string): Promise<ProviderSettingsViewWire>;
  renamePersonalModel(providerId: string, currentModelId: string, nextModelId: string): Promise<ProviderSettingsViewWire>;
  reorderPersonalProviders(providerIds: readonly string[]): Promise<ProviderSettingsViewWire>;
  reorderPersonalModels(providerId: string, modelIds: readonly string[]): Promise<ProviderSettingsViewWire>;
  setActiveProvider(selection: ModelSelectionWire | null): Promise<{ view: ProviderSettingsViewWire; activeSelection: ModelSelectionWire | null }>;
  /** 返回 ZCodium modelhub 形状:三方言候选 URL 拉取,命中返回视觉猜测列表;失败带原因。 */
  fetchProviderModels(
    input: RemoteModelCatalogInput,
  ): Promise<{ ok: true; models: readonly { id: string; visionGuess: boolean }[] } | { ok: false; error: string }>;
  testProviderConnectivity(input: RemoteModelCatalogInput): Promise<{ ok: boolean; message: string }>;
}
