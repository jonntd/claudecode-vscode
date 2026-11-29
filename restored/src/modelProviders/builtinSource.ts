// 有意添加(非原版):移植自 ZCodium packages/provider-node/src/zcode-builtin-provider-config-source.ts 的精简形态。
// 有意裁剪:Bundled/Active-LKG/Remote 三级发布与文件监听移除——本宿主的 Built-in 事实源是随包静态 JSON
// (移植自 ZCodium packages/desktop/bundled-agents/darwin-arm64/glm/provider/zcode-builtin.json,revision 32),
// 无远端下发通道;ProviderSource 抽象与快照形状保持一致,便于未来接回动态源。
import builtinReleaseJson from "./builtinProviders.json";
import {
  parseZCodeBuiltinModelConfigRules,
  parseZCodeBuiltinProviderConfigRules,
} from "./config/schema";
import { ModelConfigRules, ProviderConfigMap, ProviderTemplateMap } from "./config/index";
import type { ProviderSource } from "./sources";
import type { ProviderConfigLayerSnapshot } from "./configService";

/** 随包 Built-in Release 形状:{schemaVersion, revision, config:{providerConfigRules, modelConfigRules}}。 */
interface BuiltinReleaseFile {
  readonly schemaVersion: number;
  readonly revision: number;
  readonly config: {
    readonly providerConfigRules: unknown;
    readonly modelConfigRules: unknown;
  };
}

function parseBuiltinRelease(input: unknown): {
  readonly revision: string;
  readonly providers: ProviderConfigMap;
  readonly providerTemplates: ProviderTemplateMap;
  readonly models: ModelConfigRules;
} {
  const release = input as BuiltinReleaseFile;
  if (!release || typeof release !== "object") throw new Error("Built-in Provider Release 形状无效");
  const parsed = parseZCodeBuiltinProviderConfigRules(release.config.providerConfigRules);
  return {
    revision: `builtin:${release.revision}`,
    providers: parsed.providers,
    providerTemplates: parsed.providerTemplates,
    models: parseZCodeBuiltinModelConfigRules(release.config.modelConfigRules),
  };
}

const BUILTIN = parseBuiltinRelease(builtinReleaseJson);

const BUILTIN_SNAPSHOT: ProviderConfigLayerSnapshot = Object.freeze({
  revision: BUILTIN.revision,
  providers: BUILTIN.providers,
  providerTemplates: BUILTIN.providerTemplates,
  models: BUILTIN.models,
});

/** Built-in 层静态事实源:read 恒返回同一快照;onDidChange 是 no-op(内容随版本走)。 */
export class StaticZCodeBuiltinProviderConfigSource implements ProviderSource<ProviderConfigLayerSnapshot> {
  async read(): Promise<ProviderConfigLayerSnapshot> {
    return BUILTIN_SNAPSHOT;
  }

  onDidChange(_listener: (reason: string) => void): () => void {
    return () => undefined;
  }
}
