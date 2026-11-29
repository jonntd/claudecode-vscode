// 有意添加(非原版):移植自 ZCodium packages/provider/src/effective-model-selection.ts。
// 有意裁剪:账号型 Provider 分类(classifyProvider/account-plan/account-offpeak)与 accountStates 随智谱账号体系移除,
// 只保留普通 Provider 的意图解析语义:不改原选择、不持久记录、失效可丢弃。
import type { EffectiveModelSelectionResult } from "./shared/modelSelection";
export type { EffectiveModelSelectionResult } from "./shared/modelSelection";
import { validateModelSelectionOptions, type ModelSelection, type ProviderRegistryView } from "./registry";

/**
 * 只解析未来执行的意图，不改原选择、持久记录或已固定请求。
 * 原因：读取时清库会让临时失效永久丢失；失效默认应继续按 Registry 顺序推荐。
 */
export function resolveEffectiveModelSelection(input: {
  readonly selection: ModelSelection | null;
  readonly registry: ProviderRegistryView;
}): EffectiveModelSelectionResult {
  const original = input.selection;
  if (!original)
    return Object.freeze({ effectiveSelection: null, selectionIssue: "selection-missing" });
  const providerId = original.providerId;
  const provider = input.registry.providers.find(
    (candidate) => candidate.providerId === providerId,
  );
  if (!provider || provider.config.visibility === "hidden") {
    return Object.freeze({ effectiveSelection: null, selectionIssue: "provider-not-found" });
  }
  const model = provider.models.find((candidate) => candidate.modelId === original.modelId);
  if (!model) return Object.freeze({ effectiveSelection: null, selectionIssue: "model-not-found" });
  const validation = validateModelSelectionOptions(model, original);
  const selection = Object.freeze({
    providerId,
    modelId: original.modelId,
    ...(validation.ok && original.options ? { options: Object.freeze({ ...original.options }) } : {}),
  });
  return Object.freeze({
    effectiveSelection: selection,
    ...(!validation.ok &&
    (validation.code === "reasoning-level-missing" ||
      validation.code === "reasoning-level-not-supported")
      ? { selectionIssue: validation.code }
      : {}),
  });
}
