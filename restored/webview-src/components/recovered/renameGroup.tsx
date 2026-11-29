/**
 * components/recovered/renameGroup.tsx —— 分组重命名(1:1 转写)。
 *
 * 原始符号(restored/webview/index.pretty.js,行号即锚点):
 *   MHe @185853-185859 —— renameGroup。唯一调用点在 SessionList(原 Tle)
 *   的 xy @307470-307477:MHe(S, ue, Nt) @307475,随后 `tc !== S` 才
 *   E(tc) @307476 —— 即依赖本函数"无变化时返回原数组引用"的语义。
 *
 * 语义(逐字对齐原版):
 *   - 新名先 trim,再按 code point 截前 100 个(原 Mhe @185773-185775,
 *     复用 recovered/normalizeGroups.tsx 的 truncateGroupName,勿重复转写)。
 *   - 截断后为空(空名不改)→ 返回【原数组引用】,不做任何变更。
 *   - id 未命中分组,或新名(截断后)与旧名相同 → 同样返回
 *     【原数组引用】(调用点靠引用相等跳过 setState)。
 *   - 命中且名字有变才 map 出新数组:命中分组 spread 重建并替换 name,
 *     其余分组保持原对象引用。与 OHe(toggleGroupCollapse)不同:本函数
 *     的无变化分支不经 map,原样返回 e。
 */

import { truncateGroupName, type SessionGroup } from "./normalizeGroups";

/** 原 MHe @185853-185859 —— renameGroup:重命名分组(空名不改) */
export function renameGroup(
  groups: SessionGroup[],
  groupId: string,
  newName: string,
): SessionGroup[] {
  const name = truncateGroupName(newName.trim());
  if (!name) return groups;
  const target = groups.find((group) => group.id === groupId);
  if (!target || target.name === name) return groups;
  return groups.map((group) =>
    group.id === groupId ? { ...group, name } : group,
  );
}
