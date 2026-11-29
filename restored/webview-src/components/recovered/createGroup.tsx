/**
 * components/recovered/createGroup.tsx —— 建组(1:1 转写)。
 *
 * 原始符号(restored/webview/index.pretty.js,行号即锚点):
 *   I$ @185840-185852  createGroup —— 新建会话分组;超限/失败返回原数组引用
 *                      且 groupId 为 ""。唯一调用点全在 SessionList(原 Tle):
 *                        I$(Ua, "New group", Zo) @307355
 *                        I$(Zo, "New group")    @307398
 *                        I$(S,  "New group")    @307446
 *                      —— name 实参恒为字面量 "New group",第三参为当前选中
 *                      键数组(缺省时走默认 [])。
 *
 * 语义(逐字对齐原版):
 *   - 组数上限:groups.length >= AHe(100)→ { groups, groupId: "" }。
 *   - VHe(n)成员去重保序;hN(e, n)把【原始 n(未去重)】从所有既有分组移出
 *     (hN 内部 Set 化,去重与否对移出语义等价 —— 逐字保留传原始 n),
 *     无变化返回 null,?? 回退原数组。
 *   - 成员上限:移出后各组 sessionIds 求和 + 去重后新成员数 > Nhe(1000)
 *     → { groups, groupId: "" }。注意两处守卫失败返回的都是【原始 e】,
 *     不是移出后的 o(原版逐字如此)。
 *   - id = crypto.randomUUID();name = Mhe(t.trim()) || "New group"
 *     (trim → 按 code point 截前 100 个,空则默认 "New group");
 *     collapsed 恒为 false。
 *
 * 依赖:
 *   AHe(=MAX_SESSION_GROUPS)/Nhe(=MAX_GROUP_SESSION_IDS)/Mhe(=truncateGroupName)
 *   与 SessionGroup 已由 recovered/normalizeGroups.tsx 导出(其文件头注明
 *   为建组复用)—— 直接 import,不重复转写。
 *   VHe/hN 在本簇 recovered/SessionsDialog.tsx 中是私有函数(dedupeKeys/
 *   removeSessionsFromGroups @257-276),未导出且不允许改既有文件,故在
 *   本文件完整转写并 export(见各函数上方去重注释)。
 */

import {
  MAX_GROUP_SESSION_IDS,
  MAX_SESSION_GROUPS,
  truncateGroupName,
  type SessionGroup,
} from "./normalizeGroups";

/**
 * VHe @185980-185985 —— 成员键去重保序。
 * // 与 recovered/SessionsDialog.tsx 的私有 dedupeKeys(VHe)重复,集成时去重
 */
export function dedupeKeys(keys: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const key of keys) if (!seen.has(key)) (seen.add(key), out.push(key));
  return out;
}

/**
 * hN @185829-185839 —— 把给定会话键从所有分组移出;无任何变化返回 null。
 * // 与 recovered/SessionsDialog.tsx 的私有 removeSessionsFromGroups(hN)重复,集成时去重
 */
export function removeSessionsFromGroups(
  groups: SessionGroup[],
  keys: Iterable<string>,
): SessionGroup[] | null {
  const keySet = keys instanceof Set ? keys : new Set(keys);
  if (keySet.size === 0) return null;
  let changed = false;
  const next = groups.map((group) => {
    const rest = group.sessionIds.filter((id) => !keySet.has(id));
    if (rest.length === group.sessionIds.length) return group;
    return ((changed = true), { ...group, sessionIds: rest });
  });
  return changed ? next : null;
}

/**
 * I$ @185840-185852 —— 建组。超限(100 组 / 1000 成员)返回原 groups 引用
 * 且 groupId 为 "";成功则新组收尾追加,选中成员从既有分组移出后并入新组。
 */
export function createGroup(
  groups: SessionGroup[],
  name: string,
  memberKeys: string[] = [],
): { groups: SessionGroup[]; groupId: string } {
  if (groups.length >= MAX_SESSION_GROUPS) return { groups, groupId: "" };
  const members = dedupeKeys(memberKeys);
  const withoutMembers = removeSessionsFromGroups(groups, memberKeys) ?? groups;
  if (
    withoutMembers.reduce((sum, group) => sum + group.sessionIds.length, 0) + members.length >
    MAX_GROUP_SESSION_IDS
  )
    return { groups, groupId: "" };
  const id = crypto.randomUUID();
  const groupName = truncateGroupName(name.trim()) || "New group";
  return {
    groups: [...withoutMembers, { id, name: groupName, collapsed: false, sessionIds: members }],
    groupId: id,
  };
}
