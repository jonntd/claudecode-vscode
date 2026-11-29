/**
 * 折叠切换(collapsed 布尔直通)—— 原 OHe @185863-185865
 * (restored/webview/index.pretty.js,行号即锚点)。
 *
 * 语义(逐字对齐原版):
 *   - e.map((i) => (i.id === t ? { ...i, collapsed: n } : i)):按 id 命中的
 *     分组展开旧值并把 collapsed 设为传入布尔 n,其余分组原样返回
 *     (同一对象引用,不做拷贝)。
 *   - 取反逻辑(!collapsed)在唯一调用点完成(原 ok @307449-307452:
 *     E(OHe(S, ue.id, !ue.collapsed))),本函数不取反 —— n 直通。
 *   - 无论是否命中都经 map 返回新数组(即使 id 不存在也不复用原数组引用)。
 *   - 元素形状为 SessionGroup { id, name, collapsed, sessionIds }
 *     (原 n$t schema @185791-185802,类型复用 recovered/normalizeGroups.tsx)。
 */

import type { SessionGroup } from "./normalizeGroups";

/** 原 OHe @185863-185865 —— toggleGroupCollapse:collapsed 布尔直通 */
export function toggleGroupCollapse(
  groups: SessionGroup[],
  groupId: string,
  collapsed: boolean,
): SessionGroup[] {
  return groups.map((group) =>
    group.id === groupId ? { ...group, collapsed } : group,
  );
}
