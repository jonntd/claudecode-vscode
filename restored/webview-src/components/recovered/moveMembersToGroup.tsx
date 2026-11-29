/**
 * 跨组移动成员(会话)—— 原 r$t @185866-185883
 * (restored/webview/index.pretty.js,行号即锚点)。
 *
 * 语义(逐字对齐原版):
 *   - moveMembersToGroup(原 r$t):把 memberSessionIds 移入 id === targetGroupId
 *     的分组,并从其余分组的 sessionIds 中移除这些成员。
 *       · 目标分组不存在(groups.some(g => g.id === targetGroupId) 为假)→
 *         幂等,直接返回原数组引用;
 *       · 逐组 map:目标组追加 dedupeSessionIds(memberSessionIds) 中尚不在该
 *         组 sessionIds 的成员(按首次出现顺序);其余组过滤掉所有待移动成员;
 *       · 只有某组 sessionIds 实际变化才置 changed,且只有实际变化的组才被
 *         替换为新对象,未变化的组保持原对象引用(map 原样返回该组);
 *       · 没有任何实际变化 → 返回原数组引用(不是新数组);
 *       · 移动后所有分组 sessionIds 总数 > MAX_GROUP_SESSION_IDS(原 Nhe=1000)
 *         → 放弃本次移动,返回原数组引用;
 *       · 否则返回新数组(变化过的组为 {...group, sessionIds} 浅拷贝)。
 *   - 调用点:拖拽落点分发(原 Fhe case "group" @185894);Fhe 在落点提交
 *     (原 _m @307197-307203)与落点可达性判断(原 xm @307231-307237)中使用,
 *     两者都靠「返回值 === 原数组引用」判定无变化——所以 no-op 必须返回原
 *     引用而非等值新数组。
 *   - groups 元素形状:recovered/normalizeGroups.tsx 的 SessionGroup
 *     (id/name/collapsed/sessionIds,见原建组 I$ @185855 与持久化入口
 *     updateSessionGroups @200522-200523,NHe=normalizeGroups 产出)。
 *
 * 依赖映射(压缩名 → 语义):
 *   Nhe @185772 = MAX_GROUP_SESSION_IDS(=1000),复用 recovered/normalizeGroups.tsx
 *   已导出常量,直接 import;
 *   VHe @185980-185987(按首次出现顺序去重)在丢失名单之外、但 r$t 内部调用
 *   (@185872),在本文件内顺带转写导出为 dedupeSessionIds —— 与 recovered/<名>.tsx
 *   可能重复,集成时去重。
 */

import { MAX_GROUP_SESSION_IDS, type SessionGroup } from "./normalizeGroups";

// 与 recovered/<名>.tsx 可能重复,集成时去重
/** 原 VHe @185980-185987 —— 按首次出现顺序去重(r$t @185872 与建组 I$ @185842 都用) */
export function dedupeSessionIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const id of ids) {
    if (!seen.has(id)) {
      seen.add(id);
      unique.push(id);
    }
  }
  return unique;
}

/** 原 r$t @185866-185883 —— 跨组移动成员;目标不存在幂等,总成员上限 1000 */
export function moveMembersToGroup(
  groups: SessionGroup[],
  targetGroupId: string,
  memberSessionIds: string[],
): SessionGroup[] {
  if (!groups.some((group) => group.id === targetGroupId)) return groups;
  const movedSet = new Set(memberSessionIds);
  let changed = false;
  const next = groups.map((group) => {
    if (group.id === targetGroupId) {
      const toAdd = dedupeSessionIds(memberSessionIds).filter(
        (id) => !group.sessionIds.includes(id),
      );
      if (toAdd.length === 0) return group;
      changed = true;
      return { ...group, sessionIds: [...group.sessionIds, ...toAdd] };
    }
    const remaining = group.sessionIds.filter((id) => !movedSet.has(id));
    if (remaining.length === group.sessionIds.length) return group;
    changed = true;
    return { ...group, sessionIds: remaining };
  });
  if (!changed) return groups;
  if (
    next.reduce((total, group) => total + group.sessionIds.length, 0) >
    MAX_GROUP_SESSION_IDS
  )
    return groups;
  return next;
}
