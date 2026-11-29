// 有意添加(非原版):移植自 ZCodium packages/provider/src/sources.ts。
// 有意裁剪:Account Provider 第三层 Overlay(MutableAccountProviderConfigSource/fail-closed 快照)随智谱账号体系移除,
// 本文件只保留 ProviderSource 抽象与 ProviderConfigSnapshot 形状——双事实源(Built-in 静态预设 + Personal 落盘)模型不变。
import { ProviderConfigMap, ProviderTemplateMap, type ModelConfigRules } from "./config/index";

export interface ProviderSource<TSnapshot> {
  read(): Promise<TSnapshot>;
  onDidChange(listener: (reason: string) => void): () => void;
}

export interface ProviderConfigSnapshot {
  readonly revision: string;
  readonly zcodeBuiltinRevision: string;
  readonly personalRevision: string;
  readonly zcodeBuiltinProviders: ProviderConfigMap;
  readonly zcodeBuiltinProviderTemplates: ProviderTemplateMap;
  readonly personalProviders: ProviderConfigMap;
  readonly zcodeBuiltinModelRules: ModelConfigRules;
  readonly personalModels: ModelConfigRules;
  readonly personalProviderOrder?: readonly string[];
}
