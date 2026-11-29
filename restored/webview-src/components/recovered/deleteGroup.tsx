/**
 * 删组(filter)—— 原 PHe @185860-185862
 * (restored/webview/index.pretty.js,行号即锚点)。
 *
 * 语义(逐字对齐原版):
 *   - e.filter((n) => n.id !== t):无条件 filter,保留 id !== groupId 的分组。
 *   - filter 恒返回新数组:即使没有任何命中,也返回新数组而非原数组引用
 *     (不检查长度、不短路);"是否真的删了组" 由调用点判定 —— 唯一调用点
 *     原 be 内 "Delete group" 菜单项 @307407-307411:
 *       let Zo = Ca.current; if (!Zo) return;
 *       let tc = PHe(Zo, Nt.id);
 *       if (tc.length !== Zo.length) Fn(tc);
 *     (Ca = G(sessionGroups) @307069,sessionGroups 见原 200023)。
 *   - 未命中的分组按原对象引用直通(filter 不拷贝元素)。
 *   - 元素形状:SessionGroup { id, name, collapsed, sessionIds }
 *     (原 n$t schema @185791-185802,类型复用 recovered/normalizeGroups.tsx;
 *     与同簇 rename MHe/toggle OHe @185853-185865 共用同一数组)。
 *
 * 备注:recovered/SessionsDialog.tsx 已导出同一符号(PHe)的转写版
 * deleteSessionGroup —— 本文件按丢失名单独立落盘,集成时去重。
 */

import type { SessionGroup } from "./normalizeGroups";

/** 原 PHe @185860-185862 —— deleteGroup:按 id 过滤掉分组 */
export function deleteGroup(groups: SessionGroup[], groupId: string): SessionGroup[] {
  return groups.filter((group) => group.id !== groupId);
}
