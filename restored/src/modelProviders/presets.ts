// 有意添加(非原版):宿主侧常量。移植自 ZCodium packages/ui/src/settings/model-provider-section/constants.ts 的宿主可用子集
// (generateId;UI 导航/预设区类型与商业化常量随 UI 批次进 webview,不落宿主)。
import { randomUUID } from "node:crypto";

export function generateId(): string {
  return randomUUID();
}

/** Personal Provider 的固定 group 值(与领域 schema standard-personal 对齐)。 */
export const STANDARD_PERSONAL_GROUP = "standard-personal" as const;
