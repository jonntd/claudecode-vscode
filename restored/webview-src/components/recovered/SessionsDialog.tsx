/**
 * components/recovered/SessionsDialog.tsx —— 会话管理对话框(1:1 转写)。
 *
 * 原始符号(pretty.js 行号,restored/webview/index.pretty.js):
 *   FFt @308231-308317  SessionsDialog —— "Past conversations" 下拉(锚点本体)。
 *                       挂载点 m(FFt, {…}) @309412(ask 所写 build@241674 经查为
 *                       无关的 IDE 菜单装饰器行,FFt 真实唯一挂载在 309412)。
 *   Tle @306839-307887  SessionList —— 会话列表主体(FFt 的唯一子组件;本文件
 *                       完整转写并 export,与并行转写的 recovered/SessionList.tsx
 *                       可能重复,集成时去重)。
 *   LFn @307888-308082  SessionRow(forwardRef,= Vt;Vt @146 = React.forwardRef)
 *   nAe @308083-308178  GroupHeader
 *   SFt @306286-306601  ContextMenu(通用菜单,heading/分组/子菜单/勾选)
 *   kFt @306602-306648  buildSessionContextMenu(会话右键菜单项)
 *   EFt @306649-306664  buildArchivedContextMenu(归档会话右键菜单项)
 *   NFt @306739-306757  buildStatusFilterMenu(状态过滤器菜单项)
 *   PFt @306822-306838  ReconnectSpinner(旋转 spinner)
 *   QRe @306196-306212  FocusIndexRemapper(行增删时高亮索引重映射)
 *   ff @278653-278659   StatusDot(K5/GLn @278637-278652;K5=styles.ts stylesBIoFGQ
 *                       逐字一致,直接导入;GLn 本地)
 *   助手族 @185655-185990(rv/Ok/k$/wHe/CHe/SHe/Mhe/Mh/Ahe/Dhe/Ohe/Fhe(r$t/s$t/hN)/
 *                       I$(VHe)/MHe/PHe/OHe/FHe/BHe/zHe/HHe/a$t/WHe/UHe)
 *   助手族 @306213-306838(xFt/wFt/JRe/CFt/l0/gFn/vf/bFn/vFn/eAe/IFt/LFt/_Fn/yFn/
 *                       tAe/TFt/xFn/wFn/RFt/AFt/DFt/Nn/Lle/MFt)
 *   助手族 @308179-308230(HA/iAe/oAe/TFn/_f/OFt/RFn)
 *   JLt/xW @274716-274723  环境聚焦调度(setTimeout(runIf, delay, fn, allowed))
 *   mm/fEt @266241-266245  上下文菜单外点标记(私有副本;读方在原 bundle 其他
 *                       符号内,与 Popover.tsx 等各自持有,集成时统一去重)
 *   样式映射:Nn=styles.ts sessionListPanel(OOQiHg 全族逐字一致)、l0=stylesozcbg、
 *            El=keybindingDialog(仅用 sectionHeader)、K5=stylesBIoFGQ —— 均直接导入;
 *            XRe @306192(Wc_2Bg 族)与 rle @292034(90gk3A 族)styles.ts 未收录,
 *            本地定义(逐字)。
 *   图标(全部逐字,路径 d 属性机器提取):CFt @306230(Local 20×20)、ale @292884
 *            (Web 20×20)、Use @272105(改名铅笔 20×20);16×16 heroicons 型
 *            forwardRef(Vt)组件:tMn/nMn→YTe @293533(新窗)、iMn/oMn→XTe @293560
 *            (Active 闪电)、rMn/sMn→QTe @293586(勾)、cMn/dMn→JTe @293638(caret)、
 *            uMn/hMn→eRe @293664(chevron)、mMn/gMn→nRe @293714(漏斗)、bMn/vMn→hle
 *            @293738(放大镜)、CMn/SMn→oRe @293814(加号)、kMn/EMn→rRe @293838(X)、
 *            twn/nwn→l7e @255033(归档 24×24 描边)、awn/lwn→Coe @255117(取消归档)。
 *
 * hooks 语义(原 142-182):G=useRef、B=useState、Z=useEffect、ut=useCallback、
 *   At=useMemo、nc=useId、ni=useLayoutEffect、na/me=Fragment、k/m=jsx 工厂、
 *   Vt=forwardRef、_0 @7534=react-dom flushSync、Dt=useSignals(../../store)。
 * JSX 为 react-jsx automatic runtime,渲染产物与原版两参 createElement 等价。
 *
 * 与 SessionListPanel.tsx 的关系:该文件当前自 ./placeholders 导入 SessionList 占位;
 * 真身在本文件 export,集成时把消费侧改指本文件即可(不改其他既有文件)。
 */

import {
  Fragment,
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type DragEventHandler,
  type KeyboardEvent as ReactKeyboardEvent,
  type KeyboardEventHandler,
  type MouseEvent as ReactMouseEvent,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
  type SVGProps,
} from "react";
import { flushSync } from "react-dom";
import {
  keybindingDialog as El,
  sessionListPanel as Nn,
  stylesBIoFGQ as K5,
  stylesozcbg as l0,
} from "../../styles";
import { useSignals } from "../../store";

/* ── 集成去重(2026-11-17)──────────────────────────────────────────
 * 会话列表子系统以 recovered/SessionList.tsx(Tle @306839-307887 的 1:1 主转写)
 * 为主:SessionList 组件与 SignalLike/SectionCollapseState/GroupHeaderAction/
 * DEFAULT_LIST_FILTER/sessionKey/StatusDot/resolveOpenState/sessionDisplayName/
 * dropTargetEquals/SessionListProps 在两文件逐字或同构一致(diff 核验),
 * 本文件改 import+re-export;SessionGroup 属 NHe/Mhe 簇 → normalizeGroups.tsx。
 * SessionSignals 视图对齐主文件 SessionListItem(运行时对象同为 store 会话实例;
 * 两侧唯一 teleportedMessageCount 读点 :1715/:1859 同构,取值宽化无行为影响)。 */
import {
  SessionList,
  sessionKey,
  StatusDot,
  resolveOpenState,
  sessionDisplayName,
  dropTargetEquals,
  DEFAULT_LIST_FILTER,
  SessionListItem,
  type SignalLike,
  type SectionCollapseState,
  type GroupHeaderAction,
  type SessionListProps,
} from "./SessionList";
import { type SessionGroup } from "./normalizeGroups";

export {
  SessionList,
  sessionKey,
  StatusDot,
  resolveOpenState,
  sessionDisplayName,
  dropTargetEquals,
  DEFAULT_LIST_FILTER,
};
export type {
  SignalLike,
  SectionCollapseState,
  GroupHeaderAction,
  SessionListProps,
  SessionGroup,
};

/* ══════════════════════════════════════════════════════════════════
 * 类型(原 bundle 为类实例 + 信号;.value 读取,Le/Bn 信号最小读取形态)
 * ══════════════════════════════════════════════════════════════════ */

/* SignalLike/SessionSignals —— 集成去重(2026-11-17):SignalLike 主定义在
 * SessionList.tsx(顶部 re-export);SessionSignals 对齐其 SessionListItem 视图
 * (见上方去重说明),导出名保留。 */
export type SessionSignals = SessionListItem;

/** 会话在别处打开的记录(原 Iue @178905 经连接同步;字段见 309514 `${s.holder}:${s.activity}`) */
export interface LiveElsewhereSession {
  sessionId: string;
  holder: string;
  activity: string;
}

/* SessionGroup(原 n$t schema @185791 的数据形态)—— 集成去重(2026-11-17):
 * 主定义在 normalizeGroups.tsx(含 zod schema),顶部 re-export。 */

/** 列表过滤器状态(原 Lhe/The @185658-185659 的取值) */
export type SessionStatusFilter = "needs_input" | "working" | "completed";
export type SessionTabStateFilter = "open" | "closed";

export interface ListSessionFilter {
  activeOnly: boolean;
  statuses: SessionStatusFilter[];
  tabStates: SessionTabStateFilter[];
}

/* SectionCollapseState(原 Ok @185741)—— 集成去重(2026-11-17):
 * 主定义在 SessionList.tsx,顶部 re-export。 */

/** 会话打开状态(原 IFt @306671 的返回值族) */
export type SessionOpenState = "unread" | "waiting" | "running" | "idle";

/** 通用菜单子项(SFt 子菜单;SFt 渲染子菜单项时读 separatorBefore @306580) */
export interface ContextMenuSubItem {
  label: string;
  separatorBefore?: boolean;
  onSelect?: () => void;
}

/** 通用菜单项(SFt items;heading 分组、selected 勾选、submenu 子菜单) */
export interface ContextMenuItem {
  label: string;
  heading?: string;
  separatorBefore?: boolean;
  selected?: boolean;
  keepOpen?: boolean;
  submenu?: ContextMenuSubItem[];
  onSelect?: () => void;
}

/* ══════════════════════════════════════════════════════════════════
 * 样式映射(styles.ts 未收录的两个族,逐字本地定义)
 * ══════════════════════════════════════════════════════════════════ */

/** XRe @306192 —— FFt 下拉样式(Wc_2Bg 族) */
const sessionDropdownStyles = {
  overlay: "overlay_Wc_2Bg",
  dropdown: "dropdown_Wc_2Bg",
} as const;

/** rle @292034 —— 过滤输入框样式(90gk3A 族,与命令菜单共用) */
const filterInputStyles = { filterInput: "filterInput_90gk3A" } as const;

/* ══════════════════════════════════════════════════════════════════
 * 会话分组/过滤器助手(@185655-185990)
 * ══════════════════════════════════════════════════════════════════ */

/** Lhe @185658 */
const SESSION_STATUSES: SessionStatusFilter[] = ["needs_input", "working", "completed"];
/** The @185659 */
const TAB_STATES: SessionTabStateFilter[] = ["open", "closed"];

/* rv @185661 DEFAULT_LIST_FILTER —— 集成去重(2026-11-17):主定义在
 * SessionList.tsx,顶部 re-export。 */;

/** Ok @185741 —— 折叠状态默认值 */
export const DEFAULT_SECTION_COLLAPSE: SectionCollapseState = {
  ungroupedCollapsed: false,
  archivedCollapsed: true,
};

/** k$ @185681 —— 过滤器是否处于非默认(激活)状态 */
export function listFilterIsActive(filter: ListSessionFilter): boolean {
  return filter.activeOnly || filter.statuses.length > 0 || filter.tabStates.length > 0;
}

/** wHe @185684 —— 切换一个 status 选中态 */
export function toggleListFilterStatus(
  filter: ListSessionFilter,
  status: SessionStatusFilter,
): ListSessionFilter {
  return { ...filter, statuses: toggleInArray(filter.statuses, status) };
}

/** CHe @185687 —— 切换一个 tabState 选中态 */
export function toggleListFilterTabState(
  filter: ListSessionFilter,
  tabState: SessionTabStateFilter,
): ListSessionFilter {
  return { ...filter, tabStates: toggleInArray(filter.tabStates, tabState) };
}

/** SHe @185690 */
function toggleInArray<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((n) => n !== value) : [...values, value];
}

/** t$t/AHe/LHe/Fk/Nhe @185768-185772 —— 分组上限与远程键前缀 */
const GROUP_NAME_MAX = 100;
const GROUPS_MAX = 100;
const GROUP_NAME_PARSE_MAX = 200;
const REMOTE_KEY_PREFIX = "remote:";
const GROUP_MEMBERS_MAX = 1000;

/** Mhe @185773 —— 名称截断到 100 个码元 */
function clampGroupName(name: string): string {
  return [...name].slice(0, GROUP_NAME_MAX).join("");
}

/* Mh @185776 sessionKey —— 集成去重(2026-11-17):主定义在 SessionList.tsx,顶部 re-export。 */

/** Ahe @185758 */
function mergeSectionCollapse(
  base: SectionCollapseState,
  patch: Partial<SectionCollapseState>,
): SectionCollapseState {
  return { ...base, ...patch };
}

/** Dhe @185761 —— 合并后无变化返回 null(供调用方跳过提交) */
export function diffSectionCollapse(
  base: SectionCollapseState,
  patch: Partial<SectionCollapseState>,
): SectionCollapseState | null {
  const merged = mergeSectionCollapse(base, patch);
  return merged.ungroupedCollapsed === base.ungroupedCollapsed &&
    merged.archivedCollapsed === base.archivedCollapsed
    ? null
    : merged;
}

/** VHe @185980 —— 去重保序 */
function dedupeKeys(keys: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const key of keys) if (!seen.has(key)) (seen.add(key), out.push(key));
  return out;
}

/** hN @185829 —— 从所有分组移除给定会话;无变化返回 null */
function removeSessionsFromGroups(groups: SessionGroup[], keys: Iterable<string>): SessionGroup[] | null {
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

/** I$ @185840 —— 新建分组;超限返回 { groups, groupId: "" } */
export function createSessionGroup(
  groups: SessionGroup[],
  name: string,
  memberKeys: string[] = [],
): { groups: SessionGroup[]; groupId: string } {
  if (groups.length >= GROUPS_MAX) return { groups, groupId: "" };
  const members = dedupeKeys(memberKeys);
  const withoutMembers = removeSessionsFromGroups(groups, members) ?? groups;
  if (
    withoutMembers.reduce((sum, group) => sum + group.sessionIds.length, 0) + members.length >
    GROUP_MEMBERS_MAX
  )
    return { groups, groupId: "" };
  const id = crypto.randomUUID();
  const groupName = clampGroupName(name.trim()) || "New group";
  return {
    groups: [...withoutMembers, { id, name: groupName, collapsed: false, sessionIds: members }],
    groupId: id,
  };
}

/** MHe @185853 —— 分组改名 */
export function renameSessionGroup(groups: SessionGroup[], id: string, name: string): SessionGroup[] {
  const trimmed = clampGroupName(name.trim());
  if (!trimmed) return groups;
  const existing = groups.find((group) => group.id === id);
  if (!existing || existing.name === trimmed) return groups;
  return groups.map((group) => (group.id === id ? { ...group, name: trimmed } : group));
}

/** PHe @185860 —— 删除分组 */
export function deleteSessionGroup(groups: SessionGroup[], id: string): SessionGroup[] {
  return groups.filter((group) => group.id !== id);
}

/** OHe @185863 —— 设置分组折叠 */
export function setGroupCollapsed(groups: SessionGroup[], id: string, collapsed: boolean): SessionGroup[] {
  return groups.map((group) => (group.id === id ? { ...group, collapsed } : group));
}

/** r$t @185866 —— 把会话键移入指定分组(同时从其他分组移除) */
function moveKeysIntoGroup(groups: SessionGroup[], groupId: string, keys: string[]): SessionGroup[] {
  if (!groups.some((group) => group.id === groupId)) return groups;
  const keySet = new Set(keys);
  let changed = false;
  const next = groups.map((group) => {
    if (group.id === groupId) {
      const additions = dedupeKeys(keys).filter((id) => !group.sessionIds.includes(id));
      if (additions.length === 0) return group;
      return ((changed = true), { ...group, sessionIds: [...group.sessionIds, ...additions] });
    }
    const rest = group.sessionIds.filter((id) => !keySet.has(id));
    if (rest.length === group.sessionIds.length) return group;
    return ((changed = true), { ...group, sessionIds: rest });
  });
  if (!changed) return groups;
  if (next.reduce((sum, group) => sum + group.sessionIds.length, 0) > GROUP_MEMBERS_MAX) return groups;
  return next;
}

/** s$t @185884 —— 从全部分组移除(无变化回退原值) */
function removeKeysFromAllGroups(groups: SessionGroup[], keys: string[]): SessionGroup[] {
  return removeSessionsFromGroups(groups, keys) ?? groups;
}

/** Ohe @185887 —— 已选中时扩展为当前列表中的全部选中项,否则单选 */
export function expandSelection(selected: Set<string>, order: string[], key: string): string[] {
  if (!selected.has(key)) return [key];
  return order.filter((item) => selected.has(item));
}

/** Fhe @185891 —— 拖放落点分发 */
export function moveSessionsToTarget(
  groups: SessionGroup[],
  target: { kind: "group"; groupId: string } | { kind: "ungrouped" },
  keys: string[],
): SessionGroup[] {
  switch (target.kind) {
    case "group":
      return moveKeysIntoGroup(groups, target.groupId, keys);
    case "ungrouped":
      return removeKeysFromAllGroups(groups, keys);
  }
}

/** FHe @185899 —— 按分组/未分组/归档三分(未命中分组的归档会话进 archived) */
export function groupSessions(
  groups: SessionGroup[],
  sessions: SessionSignals[],
  keyOf: (session: SessionSignals) => string | undefined,
  isArchived: (session: SessionSignals) => boolean = () => false,
): { grouped: { group: SessionGroup; items: SessionSignals[] }[]; ungrouped: SessionSignals[]; archived: SessionSignals[] } {
  const keyToGroup = new Map<string, string>();
  for (const group of groups) for (const id of group.sessionIds) keyToGroup.set(id, group.id);
  const byGroup = new Map(groups.map((group) => [group.id, [] as SessionSignals[]]));
  const ungrouped: SessionSignals[] = [];
  const archived: SessionSignals[] = [];
  for (const session of sessions) {
    if (isArchived(session)) {
      archived.push(session);
      continue;
    }
    const key = keyOf(session);
    const groupId = key === undefined ? undefined : keyToGroup.get(key);
    if (groupId !== undefined) byGroup.get(groupId)!.push(session);
    else ungrouped.push(session);
  }
  return {
    grouped: groups.map((group) => ({ group, items: byGroup.get(group.id)! })),
    ungrouped,
    archived,
  };
}

/** BHe @185921 —— 打开的会话排到前面(只在一侧非空时) */
export function openSessionsFirst<T>(sessions: T[], isOpen: (session: T) => boolean): T[] {
  const open: T[] = [];
  const closed: T[] = [];
  for (const session of sessions) (isOpen(session) ? open : closed).push(session);
  if (open.length === 0) return sessions;
  if (closed.length === 0) return sessions;
  return [...open, ...closed];
}

/** zHe @185929 —— 过滤视图下丢弃已空且无拖放锚定的分组 */
export function dropEmptyGroups(
  grouped: { grouped: { group: SessionGroup; items: SessionSignals[] }[]; ungrouped: SessionSignals[]; archived: SessionSignals[] },
  visibleSessions: SessionSignals[],
  keyOf: (session: SessionSignals) => string | undefined,
  renamingGroupId: string | null,
) {
  const visibleKeys = new Set<string>();
  for (const session of visibleSessions) {
    const key = keyOf(session);
    if (key !== undefined) visibleKeys.add(key);
  }
  const kept = grouped.grouped.filter(
    ({ group, items }) =>
      items.length > 0 || group.id === renamingGroupId || !group.sessionIds.some((id) => visibleKeys.has(id)),
  );
  return kept.length === grouped.grouped.length ? grouped : { ...grouped, grouped: kept };
}

/** HHe @185941 —— 分组键带 teleport 来源回退(remote:<teleportedFrom>) */
export function groupKeyWithTeleport(
  groups: SessionGroup[],
  key: string | undefined,
  teleportedFrom: string | null | undefined,
): string | undefined {
  if (!key || !teleportedFrom) return key;
  if (groups.some((group) => group.sessionIds.includes(key))) return key;
  const teleportedKey = `${REMOTE_KEY_PREFIX}${teleportedFrom}`;
  if (groups.some((group) => group.sessionIds.includes(teleportedKey))) return teleportedKey;
  return key;
}

/** a$t @185948 —— toggle/区间选择的核心计算 */
function computeSelection(
  order: string[],
  selected: Set<string>,
  anchorKey: string | null,
  key: string,
  mode: "toggle" | "range",
): { selected: Set<string>; anchorKey: string } {
  if (mode === "toggle") {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return { selected: next, anchorKey: key };
  }
  const keyIndex = order.indexOf(key);
  const anchorIndex = anchorKey === null ? -1 : order.indexOf(anchorKey);
  if (keyIndex === -1 || anchorIndex === -1) return { selected: new Set([key]), anchorKey: key };
  const start = Math.min(anchorIndex, keyIndex);
  const end = Math.max(anchorIndex, keyIndex);
  return { selected: new Set(order.slice(start, end + 1)), anchorKey: anchorKey! };
}

/** WHe @185962 —— 有归档项混选时 toggle 直接收拢为单选 */
export function selectionForClick(
  order: string[],
  archivedKeys: Set<string>,
  selected: Set<string>,
  anchorKey: string | null,
  key: string,
  mode: "toggle" | "range",
): { selected: Set<string>; anchorKey: string } {
  if (mode === "toggle") {
    for (const item of selected)
      if (archivedKeys.has(item)) return { selected: new Set([key]), anchorKey: key };
  }
  return computeSelection(order, selected, anchorKey, key, mode);
}

/** UHe @185969 —— 把列表键分成 live/archived 两组(同一会话只归 archived) */
export function splitLiveArchivedKeys(
  sessions: SessionSignals[],
  keyOf: (session: SessionSignals) => string | undefined,
  isArchived: (session: SessionSignals) => boolean,
): { liveOnly: Set<string>; archivedOnly: Set<string> } {
  const live = new Set<string>();
  const archived = new Set<string>();
  for (const session of sessions) {
    const key = keyOf(session);
    if (key !== undefined) (isArchived(session) ? archived : live).add(key);
  }
  const both = [...live].filter((key) => archived.has(key));
  for (const key of both) (live.delete(key), archived.delete(key));
  return { liveOnly: live, archivedOnly: archived };
}

/* ── 打开状态/过滤器谓词(@306665-306757) ── */

/** eAe @306665 —— 会话键(或 teleport 来源键)是否在集合中 */
export function sessionMatchesKeySet(
  sessionId: string | undefined,
  isRemote: boolean,
  teleportedFrom: string | null | undefined,
  keys: Set<string> | undefined,
): boolean {
  if (!keys) return false;
  const key = sessionKey(sessionId, isRemote);
  const teleportedKey = teleportedFrom !== undefined && teleportedFrom !== null ? sessionKey(teleportedFrom, true) : undefined;
  return (key !== undefined && keys.has(key)) || (teleportedKey !== undefined && keys.has(teleportedKey));
}

/* IFt @306671 resolveOpenState —— 集成去重(2026-11-17):主定义在 SessionList.tsx
 * (两侧函数体同构:!isOpen&&live===undefined → unread|undefined;waiting/running
 * 门控;兜底 unread|idle),顶部 re-export。 */

/** LFt @306679 —— 状态点的 title 文案 */
export function openStateTitle(state: SessionOpenState, holder: string | undefined): string {
  if (state === "unread") return "Unread";
  const open =
    holder === undefined
      ? "Open in a tab"
      : holder === "terminal"
        ? "Open in a terminal"
        : holder === "vscode"
          ? "Open in another VS Code window"
          : holder === "desktop"
            ? "Open in Claude Desktop"
            : "Open in another Claude process";
  return state === "waiting"
    ? `${open} — awaiting input`
    : state === "running"
      ? `${open} — running`
      : open;
}

/** _Fn @306697 */
const STATUS_LABELS: Record<SessionStatusFilter, string> = {
  needs_input: "Needs input",
  working: "Working",
  completed: "Completed",
};
/** yFn @306702 */
export function statusLabel(status: SessionStatusFilter): string {
  return STATUS_LABELS[status];
}

/** tAe @306705 —— 打开状态/远程状态 → 过滤器 status(本地无打开集合时 openState 为 undefined) */
export function statusFromOpenState(
  openState: SessionOpenState | undefined,
  remoteStatus: string | undefined,
): SessionStatusFilter {
  if (openState === "waiting" || remoteStatus === "requires_action") return "needs_input";
  if (openState === "running" || remoteStatus === "running") return "working";
  return "completed";
}

/** TFt @306710 —— 是否属于"活跃" */
export function isOpenStateActive(openState: SessionOpenState | undefined, remoteStatus: string | undefined): boolean {
  return openState === "unread" || statusFromOpenState(openState, remoteStatus) !== "completed";
}

/** xFn @306713 */
const TAB_STATE_LABELS: Record<SessionTabStateFilter, string> = { open: "Open", closed: "Closed" };
/** wFn @306714 */
export function tabStateLabel(tabState: SessionTabStateFilter): string {
  return TAB_STATE_LABELS[tabState];
}

/** RFt @306717 */
export function tabStateFromIsOpen(isOpen: boolean): SessionTabStateFilter {
  return isOpen ? "open" : "closed";
}

/** CFn/SFn @306720-306721 */
const STATUS_HEADING = "Status";
const TABS_HEADING = "Tabs";

/** AFt @306722 —— 单会话是否通过过滤器 */
export function listFilterMatches(
  filter: ListSessionFilter,
  openState: SessionOpenState | undefined,
  remoteStatus: string | undefined,
  isActive: boolean,
  isOpen: boolean,
): boolean {
  if (filter.activeOnly && (isActive || isOpenStateActive(openState, remoteStatus))) return true;
  if (filter.statuses.length === 0 && filter.tabStates.length === 0) return !filter.activeOnly;
  if (filter.statuses.length > 0 && !filter.statuses.includes(statusFromOpenState(openState, remoteStatus)))
    return false;
  return filter.tabStates.length === 0 || filter.tabStates.includes(tabStateFromIsOpen(isOpen));
}

/** DFt @306728 —— 计数(active/byStatus/byTabState) */
export function countSessionStates(
  entries: { openState: SessionOpenState | undefined; remoteStatus: string | undefined; isOpen: boolean }[],
): { active: number; byStatus: Record<SessionStatusFilter, number>; byTabState: Record<SessionTabStateFilter, number> } {
  const counts = {
    active: 0,
    byStatus: { needs_input: 0, working: 0, completed: 0 },
    byTabState: { open: 0, closed: 0 },
  };
  for (const { openState, remoteStatus, isOpen } of entries)
    if (
      (counts.byStatus[statusFromOpenState(openState, remoteStatus)]++,
      counts.byTabState[tabStateFromIsOpen(isOpen)]++,
      openState !== undefined && isOpenStateActive(openState, remoteStatus))
    )
      counts.active++;
  return counts;
}

/** NFt @306739 —— 状态过滤器菜单项(tabStates 段仅当 tabStateToggle 提供) */
export function buildStatusFilterMenu(
  counts: { active: number; byStatus: Record<SessionStatusFilter, number>; byTabState: Record<SessionTabStateFilter, number> },
  filter: ListSessionFilter,
  onToggleStatus: (status: SessionStatusFilter) => void,
  onToggleTabState: ((tabState: SessionTabStateFilter) => void) | undefined,
): ContextMenuItem[] {
  const hasTabs = onToggleTabState !== undefined;
  const statusItems = SESSION_STATUSES.map((status, index) => ({
    ...(hasTabs && index === 0 && { heading: STATUS_HEADING }),
    label: `${statusLabel(status)} · ${counts.byStatus[status]}`,
    selected: filter.statuses.includes(status),
    keepOpen: true,
    onSelect: () => onToggleStatus(status),
  }));
  if (!onToggleTabState) return statusItems;
  const tabItems = TAB_STATES.map((tabState, index) => ({
    ...(index === 0 && { separatorBefore: true, heading: TABS_HEADING }),
    label: `${tabStateLabel(tabState)} · ${counts.byTabState[tabState]}`,
    selected: filter.tabStates.includes(tabState),
    keepOpen: true,
    onSelect: () => onToggleTabState(tabState),
  }));
  return [...statusItems, ...tabItems];
}

/* ══════════════════════════════════════════════════════════════════
 * 行/标题助手(@306816-306838、@308179-308230)
 * ══════════════════════════════════════════════════════════════════ */

/** Lle @306816 —— 行容器 listbox id */
export const SESSION_LIST_ID = "sessions-list";

/** MFt @306817 —— 行 id(listbox option) */
export function sessionRowId(session: SessionSignals, index: number): string {
  return `${SESSION_LIST_ID}-row-${session.sessionId.value ?? index}`;
}

/** EFn/IFn @306820-306821 —— spinner 帧间隔与一圈毫秒 */
const SPINNER_TICK_MS = 16;
const SPINNER_TURN_MS = 1000;

/* HA @308179 sessionDisplayName —— 集成去重(2026-11-17):主定义在 SessionList.tsx,顶部 re-export。 */

/** iAe @308182 —— 会话行拖放 MIME */
export const SESSION_DRAG_MIME = "application/x-claude-code-session-rows";

/* oAe @308183 dropTargetEquals —— 集成去重(2026-11-17):主定义在 SessionList.tsx
 * (同构:group 比 groupId、其余比 kind),顶部 re-export。 */

/** TFn @308188 —— 设置拖拽预览图(临时注入 dragImage 文本节点;原首参为 dataTransfer @307224) */
function setDragImageText(dataTransfer: DataTransfer, text: string): void {
  const node = document.createElement("div");
  node.className = Nn.dragImage ?? "";
  node.textContent = text;
  document.body.appendChild(node);
  dataTransfer.setDragImage(node, -12, -12);
  setTimeout((el) => el.remove(), 0, node);
}

/** _f @308196 —— 是否已归档 */
export function isSessionArchived(session: SessionSignals): boolean {
  return session.archived.value;
}

/** OFt @308199 —— 递归高亮匹配片段 */
function highlightMatches(name: string, query: string): ReactNode {
  if (!query) return name;
  const lowerName = name.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const index = lowerName.indexOf(lowerQuery);
  if (index === -1) return name;
  const before = name.slice(0, index);
  const hit = name.slice(index, index + query.length);
  const after = name.slice(index + query.length);
  return (
    <Fragment>
      {before}
      <mark className={Nn.highlight}>{hit}</mark>
      {highlightMatches(after, query)}
    </Fragment>
  );
}

/** RFn @308216 —— 相对时间(now/m/h/d/mo/y) */
export function formatRelativeTime(lastModifiedTime: number): string {
  const deltaMs = Date.now() - lastModifiedTime;
  const seconds = Math.floor(deltaMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);
  if (years > 0) return `${years}y`;
  if (months > 0) return `${months}mo`;
  if (days > 0) return `${days}d`;
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return "now";
}

/* ══════════════════════════════════════════════════════════════════
 * 键盘/焦点助手(@306196-306229、@274716-274723)
 * ══════════════════════════════════════════════════════════════════ */

/** QRe @306196 —— 行增删时保持"视觉相邻"高亮的索引重映射器(focused 存的是行对象本身) */
class FocusIndexRemapper {
  focused: unknown;
  record(items: unknown[], index: number): void {
    this.focused = items[index];
  }
  reset(): void {
    this.focused = undefined;
  }
  anchor(item: unknown): void {
    this.focused = item;
  }
  remap(items: unknown[], index: number): number | undefined {
    if (!this.focused) return;
    const found = items.indexOf(this.focused);
    return found >= 0 && found !== index ? found : void 0;
  }
}

/** xFt @306213 —— Enter/Space 激活 */
export function activateOnKey(event: ReactKeyboardEvent, activate?: () => void): void {
  if (event.key === "Enter" || event.key === " ")
    (event.preventDefault(), event.stopPropagation(), activate?.());
}

/** JRe @306223 —— 快捷键目标是否不在输入控件内 */
export function isShortcutTarget(event: ReactKeyboardEvent): boolean {
  const target = event.target;
  return !(
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
  );
}

/** wFt @306217 —— 自由打字搜索字符(无修饰键、单码元、非空格、目标非输入框) */
export function searchShortcutFromEvent(event: ReactKeyboardEvent): string | null {
  if (!event.getModifierState("AltGraph") && (event.ctrlKey || event.altKey || event.metaKey))
    return null;
  if ([...event.key].length !== 1 || event.key === " ") return null;
  return isShortcutTarget(event) ? event.key : null;
}

/** xW @274716 —— 谓词通过才执行 */
function runIf(fn: () => void, allowed: () => boolean): boolean {
  if (!allowed()) return false;
  return (fn(), true);
}

/** JLt @274720 —— 延时调度环境聚焦;返回取消函数 */
function scheduleAmbientFocus(fn: () => void, delayMs: number, allowed: () => boolean): () => void {
  const timer = setTimeout(runIf, delayMs, fn, allowed);
  return () => clearTimeout(timer);
}

/* ══════════════════════════════════════════════════════════════════
 * 上下文菜单外点标记(私有副本;原 fEt/mm @266241-266245)
 * 与 Popover.tsx 等各自持有副本 —— 原 bundle 属共享单例,集成时统一去重。
 * ══════════════════════════════════════════════════════════════════ */

const contextMenuEventMarks = new WeakSet<object>();
function markContextMenuEvent(event: object): void {
  contextMenuEventMarks.add(event);
}

/* ══════════════════════════════════════════════════════════════════
 * 菜单几何(@306255-306285)
 * ══════════════════════════════════════════════════════════════════ */

/** gFn @306255 —— 按 heading 分组(无 heading 项并入上一组) */
function groupMenuEntries(items: ContextMenuItem[]): { heading: string | undefined; entries: { item: ContextMenuItem; index: number }[] }[] {
  const groups: { heading: string | undefined; entries: { item: ContextMenuItem; index: number }[] }[] = [];
  items.forEach((item, index) => {
    const last = groups.at(-1);
    if (item.heading !== undefined || last === undefined)
      groups.push({ heading: item.heading, entries: [{ item, index }] });
    else last.entries.push({ item, index });
  });
  return groups;
}

/** vf @306267 —— 菜单与视口边缘的最小间距 */
const MENU_VIEWPORT_MARGIN = 8;

/** bFn @306268 —— 子菜单水平位置 */
function submenuLeft(anchor: { left: number; right: number }, width: number, viewportWidth: number): number {
  const right = anchor.right - 2;
  if (right + width <= viewportWidth - MENU_VIEWPORT_MARGIN) return right;
  const left = anchor.left - width + 2;
  if (left >= MENU_VIEWPORT_MARGIN) return left;
  const maxLeft = Math.max(MENU_VIEWPORT_MARGIN, viewportWidth - width - MENU_VIEWPORT_MARGIN);
  const mirrored = anchor.right - maxLeft;
  return MENU_VIEWPORT_MARGIN + width - anchor.left < mirrored ? MENU_VIEWPORT_MARGIN : maxLeft;
}

/** vFn @306277 —— 主菜单水平位置(有子菜单时做镜像兜底) */
function menuLeft(x: number, width: number, viewportWidth: number, hasSubmenu: boolean): number {
  const clamped = Math.max(MENU_VIEWPORT_MARGIN, Math.min(x, viewportWidth - width - MENU_VIEWPORT_MARGIN));
  if (!hasSubmenu) return clamped;
  const anchorWidth = width;
  const fitsRight = clamped + width - 2 + anchorWidth <= viewportWidth - MENU_VIEWPORT_MARGIN;
  const fitsLeft = clamped - anchorWidth + 2 >= MENU_VIEWPORT_MARGIN;
  if (fitsRight || fitsLeft) return clamped;
  return Math.max(MENU_VIEWPORT_MARGIN, viewportWidth - MENU_VIEWPORT_MARGIN - anchorWidth + 2 - width);
}

/* ══════════════════════════════════════════════════════════════════
 * 图标(逐字;d 属性机器提取)
 * ══════════════════════════════════════════════════════════════════ */

/** heroicons 型 16×16 图标 props(title/titleId;Vt=forwardRef 包装) */
interface HeroiconProps extends SVGProps<SVGSVGElement> {
  title?: string;
  titleId?: string;
}

/** tMn/nMn→YTe @293533-293558 —— 新窗打开(16×16) */
const OpenInNewIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function OpenInNewIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path d="M6.22 8.72a.75.75 0 0 0 1.06 1.06l5.22-5.22v1.69a.75.75 0 0 0 1.5 0v-3.5a.75.75 0 0 0-.75-.75h-3.5a.75.75 0 0 0 0 1.5h1.69L6.22 8.72Z" />
      <path d="M3.5 6.75c0-.69.56-1.25 1.25-1.25H7A.75.75 0 0 0 7 4H4.75A2.75 2.75 0 0 0 2 6.75v4.5A2.75 2.75 0 0 0 4.75 14h4.5A2.75 2.75 0 0 0 12 11.25V9a.75.75 0 0 0-1.5 0v2.25c0 .69-.56 1.25-1.25 1.25h-4.5c-.69 0-1.25-.56-1.25-1.25v-4.5Z" />
    </svg>
  );
});

/** iMn/oMn→XTe @293560-293584 —— Active 过滤闪电(16×16) */
const ActiveBoltIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function ActiveBoltIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M9.58 1.077a.75.75 0 0 1 .405.82L9.165 6h4.085a.75.75 0 0 1 .567 1.241l-6.5 7.5a.75.75 0 0 1-1.302-.638L6.835 10H2.75a.75.75 0 0 1-.567-1.241l6.5-7.5a.75.75 0 0 1 .897-.182Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

/** rMn/sMn→QTe @293586-293610 —— 菜单勾选(16×16) */
const CheckIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function CheckIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 0 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

/** cMn/dMn→JTe @293638-293662 —— 状态过滤 caret(16×16) */
const CaretDownIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function CaretDownIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M4.22 6.22a.75.75 0 0 1 1.06 0L8 8.94l2.72-2.72a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L4.22 7.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

/** uMn/hMn→eRe @293664-293688 —— 分组 chevron(16×16) */
const ChevronRightIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function ChevronRightIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M6.22 4.22a.75.75 0 0 1 1.06 0l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06-1.06L8.94 8 6.22 5.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

/** mMn/gMn→nRe @293714-293736 —— 状态过滤漏斗(16×16) */
const FunnelIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function FunnelIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path d="M14 2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2.172a2 2 0 0 0 .586 1.414l2.828 2.828A2 2 0 0 1 6 9.828v4.363a.5.5 0 0 0 .724.447l2.17-1.085A2 2 0 0 0 10 11.763V9.829a2 2 0 0 1 .586-1.414l2.828-2.828A2 2 0 0 0 14 4.172V2Z" />
    </svg>
  );
});

/** bMn/vMn→hle @293738-293762 —— 搜索放大镜(16×16) */
const MagnifyingGlassIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function MagnifyingGlassIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M9.965 11.026a5 5 0 1 1 1.06-1.06l2.755 2.754a.75.75 0 1 1-1.06 1.06l-2.755-2.754ZM10.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

/** CMn/SMn→oRe @293814-293836 —— 新分组加号(16×16) */
const PlusIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function PlusIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path d="M8.75 3.75a.75.75 0 0 0-1.5 0v3.5h-3.5a.75.75 0 0 0 0 1.5h3.5v3.5a.75.75 0 0 0 1.5 0v-3.5h3.5a.75.75 0 0 0 0-1.5h-3.5v-3.5Z" />
    </svg>
  );
});

/** kMn/EMn→rRe @293838-293860 —— 清除搜索 X(16×16) */
const XMarkIcon16 = forwardRef<SVGSVGElement, HeroiconProps>(function XMarkIcon16(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path d="M5.28 4.22a.75.75 0 0 0-1.06 1.06L6.94 8l-2.72 2.72a.75.75 0 1 0 1.06 1.06L8 9.06l2.72 2.72a.75.75 0 1 0 1.06-1.06L9.06 8l2.72-2.72a.75.75 0 0 0-1.06-1.06L8 6.94 5.28 4.22Z" />
    </svg>
  );
});

/** twn/nwn→l7e @255033-255059 —— 归档(24×24 描边) */
const ArchiveIcon24 = forwardRef<SVGSVGElement, HeroiconProps>(function ArchiveIcon24(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
      />
    </svg>
  );
});

/** awn/lwn→Coe @255117-255143 —— 取消归档(24×24 描边) */
const UnarchiveIcon24 = forwardRef<SVGSVGElement, HeroiconProps>(function UnarchiveIcon24(
  { title, titleId, ...rest },
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
    </svg>
  );
});

/** CFt @306230-306243 —— Local 页签图标(20×20) */
export function LocalSessionsIcon({ className }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M13.5 16C13.7761 16 14 16.2239 14 16.5C14 16.7761 13.7761 17 13.5 17H6.5C6.22386 17 6 16.7761 6 16.5C6 16.2239 6.22386 16 6.5 16H13.5ZM16.5 4C17.3284 4 18 4.67157 18 5.5V13.5C18 14.3284 17.3284 15 16.5 15H3.5C2.67157 15 2 14.3284 2 13.5V5.5C2 4.67157 2.67157 4 3.5 4H16.5ZM3.5 5C3.22386 5 3 5.22386 3 5.5V13.5C3 13.7761 3.22386 14 3.5 14H16.5C16.7761 14 17 13.7761 17 13.5V5.5C17 5.22386 16.7761 5 16.5 5H3.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** ale @292884 —— Web 页签图标(20×20) */
export function WebSessionsIcon({ className }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M7.27056 3.0498C11.1055 1.5437 15.4369 3.42942 16.9473 7.26367C18.4585 11.1003 16.573 15.4359 12.7364 16.9473C8.89988 18.4583 4.56422 16.5736 3.05278 12.7373C1.54295 8.90435 3.42288 4.57201 7.252 3.05663C7.25553 3.05522 7.2592 3.05413 7.26275 3.05273C7.26529 3.05172 7.26801 3.05079 7.27056 3.0498ZM8.64165 14.5283C8.0577 14.958 7.56424 15.4198 7.17779 15.8896C8.21362 16.3858 9.37639 16.6096 10.5508 16.5098C10.2225 16.2862 9.8976 16.0029 9.58208 15.6748C9.26318 15.3432 8.9475 14.9583 8.64165 14.5283ZM13.1573 12.5351C12.5306 12.6659 11.8819 12.8585 11.2276 13.1162C10.573 13.3741 9.96673 13.6758 9.419 14.0078C9.69466 14.3937 9.97392 14.7371 10.254 15.0283C10.7036 15.4959 11.1333 15.8156 11.5118 15.9863C11.8879 16.1559 12.1766 16.1643 12.3936 16.0791C12.6107 15.9936 12.8179 15.7903 12.9776 15.4092C13.138 15.0262 13.2342 14.4991 13.2442 13.8506C13.2504 13.4466 13.2188 13.0053 13.1573 12.5351ZM3.63775 8.51855C3.346 9.76629 3.41676 11.1121 3.92193 12.3945C4.42681 13.6762 5.29209 14.7083 6.35552 15.4219C6.82015 14.8304 7.42016 14.2628 8.127 13.748C7.66916 12.9972 7.24587 12.1466 6.88384 11.2275C6.52169 10.3082 6.25061 9.397 6.07329 8.53515C5.20572 8.64053 4.38061 8.63422 3.63775 8.51855ZM16.0811 12.3828C15.4778 12.3027 14.8016 12.3016 14.0811 12.3857C14.1507 12.9087 14.1839 13.4053 14.1768 13.8652C14.1698 14.3208 14.124 14.75 14.0362 15.1377C14.9636 14.4096 15.6617 13.4524 16.0811 12.3828ZM11.0948 6.7705C10.4885 7.14026 9.824 7.47239 9.11431 7.75195C8.40443 8.03157 7.69183 8.2418 6.99614 8.38476C7.16153 9.17591 7.41295 10.0225 7.75298 10.8857C8.09278 11.7483 8.48607 12.5376 8.90435 13.2285C9.51063 12.8587 10.1761 12.5276 10.8858 12.248C11.5954 11.9685 12.3075 11.7572 13.003 11.6143C12.8377 10.8236 12.5869 9.97794 12.2471 9.11523C11.9071 8.25206 11.5134 7.46188 11.0948 6.7705ZM13.6426 4.57714C13.178 5.16855 12.5789 5.73625 11.8721 6.25097C12.3302 7.00222 12.7541 7.85307 13.1163 8.77245C13.4783 9.69152 13.7486 10.6024 13.9258 11.4639C14.7933 11.3584 15.6186 11.3649 16.3614 11.4805C16.6528 10.233 16.5841 8.88752 16.0792 7.60546C15.5739 6.32297 14.7071 5.29067 13.6426 4.57714ZM5.96196 4.86327C5.03553 5.59096 4.33718 6.54756 3.91802 7.6162C4.52112 7.69641 5.19683 7.69821 5.91704 7.61425C5.84742 7.09104 5.81623 6.59385 5.82329 6.13378C5.83032 5.679 5.87424 5.25038 5.96196 4.86327ZM8.48833 4.01367C8.1118 3.8439 7.82262 3.83644 7.60552 3.92187C7.38855 4.0075 7.18206 4.20998 7.02251 4.59081C6.86218 4.97369 6.76591 5.50006 6.75591 6.14843C6.74971 6.55226 6.78033 6.99382 6.84185 7.46386C7.46869 7.33317 8.11809 7.14252 8.77251 6.88476C9.42681 6.62702 10.0316 6.32305 10.5792 5.9912C10.3037 5.6057 10.026 5.26167 9.74615 4.9707C9.29657 4.50322 8.86676 4.18435 8.48833 4.01367ZM12.8223 4.10937C11.7866 3.61351 10.6235 3.3904 9.44927 3.49023C9.7775 3.71355 10.1027 3.99633 10.418 4.32421C10.7369 4.65579 11.0526 5.04068 11.3585 5.4707C11.9424 5.04095 12.4359 4.57931 12.8223 4.10937Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Use @272105-272121 —— 改名铅笔(20×20) */
export function RenamePencilIcon({ className }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M9.72818 2.87943C10.0317 2.10878 10.9028 1.72942 11.6735 2.03275L14.4655 3.13236C15.236 3.43602 15.6145 4.30706 15.3112 5.07767L11.3903 15.0308C11.2953 15.2718 11.1394 15.4836 10.9391 15.646L10.8512 15.7124L7.70767 17.898C7.29578 18.1844 6.7346 17.9918 6.57291 17.5357L6.54654 17.4409L5.73697 13.6988C5.67444 13.4093 5.69974 13.1071 5.80826 12.8316L9.72818 2.87943ZM6.73794 13.1988C6.70198 13.2903 6.69382 13.3907 6.71451 13.4868L7.44498 16.8628L10.2799 14.8921L10.3376 14.8452C10.3909 14.795 10.4325 14.7333 10.4596 14.6646L13.0973 7.96732L9.37564 6.5015L6.73794 13.1988ZM11.3073 2.96341C11.0504 2.86226 10.76 2.98873 10.6588 3.24564L9.74185 5.57083L13.4635 7.03763L14.3805 4.71146C14.4817 4.45454 14.3552 4.16422 14.0983 4.06302L11.3073 2.96341Z"
        fill="currentColor"
      />
    </svg>
  );
}

/* ── 状态点(ff @278637-278659;K5 自 styles.ts 导入) ── */

/** GLn @278646 —— 打开状态 → 点色类(failed 仅原 GLn 兜底键,本子系统的 openState 不产生) */
const STATUS_DOT_CLASSES: Record<"running" | "waiting" | "idle" | "unread" | "failed", string> = {
  running: K5.statusDotRunning ?? "",
  waiting: K5.statusDotWaiting ?? "",
  idle: K5.statusDotIdle ?? "",
  unread: K5.statusDotUnread ?? "",
  failed: K5.statusDotFailed ?? "",
};

/* ff @278653 StatusDot —— 集成去重(2026-11-17):主定义在 SessionList.tsx
 * (逐字一致),顶部 re-export。 */

/* ══════════════════════════════════════════════════════════════════
 * PFt @306822 —— ReconnectSpinner
 * ══════════════════════════════════════════════════════════════════ */

function ReconnectSpinner() {
  const [rotation, setRotation] = useState(0);
  useEffect(() => {
    const startedAt = performance.now();
    const timer = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      setRotation((elapsed / SPINNER_TURN_MS) * 360);
    }, SPINNER_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return <div className={Nn.reconnectSpinner} style={{ transform: `rotate(${rotation}deg)` }} />;
}

/* ══════════════════════════════════════════════════════════════════
 * SFt @306286-306601 —— ContextMenu(通用菜单)
 * ══════════════════════════════════════════════════════════════════ */

interface ContextMenuPosition {
  left: number;
  top: number;
}

function ContextMenu({ items, x, y, onClose }: { items: ContextMenuItem[]; x: number; y: number; onClose: () => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sectionIdPrefix = useId();
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const closedByScrollRef = useRef(false);
  useEffect(
    () => (
      (restoreFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null),
      () => {
        const active = document.activeElement;
        if ((active === null || active === document.body) && document.hasFocus())
          restoreFocusRef.current?.focus({ preventScroll: closedByScrollRef.current });
      }
    ),
    [],
  );
  function focusNeighbor(direction: number) {
    const active = document.activeElement;
    const submenuButtons = submenuButtonRefs.current.filter((button) => button !== null);
    const inSubmenu = submenuButtons.some((button) => button === active);
    if (!inSubmenu) closeSubmenuRef.current(false);
    const buttons = inSubmenu ? submenuButtons : itemRefs.current.filter((button) => button !== null);
    if (buttons.length === 0) return;
    const current = buttons.findIndex((button) => button === active);
    const next = current === -1 ? (direction > 0 ? 0 : buttons.length - 1) : (current + direction + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }
  const [position, setPosition] = useState<ContextMenuPosition | null>(null);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const { offsetWidth, offsetHeight } = container;
    const margin = MENU_VIEWPORT_MARGIN;
    setPosition({
      left: menuLeft(
        x,
        offsetWidth,
        window.innerWidth,
        items.some((item) => item.submenu !== undefined),
      ),
      top: Math.max(margin, Math.min(y, window.innerHeight - offsetHeight - margin)),
    });
  }, [x, y, items]);
  const [openSubmenuIndex, setOpenSubmenuIndex] = useState<number | null>(null);
  const [submenuAnchor, setSubmenuAnchor] = useState<{ left: number; right: number; top: number } | null>(null);
  const [submenuPosition, setSubmenuPosition] = useState<ContextMenuPosition | null>(null);
  const submenuButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const submenuOpenButtonRef = useRef<HTMLButtonElement | null>(null);
  const submenuContainerRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const openSubmenuRef = useRef<(index: number) => void>(() => {});
  const closeSubmenuRef = useRef<(restoreFocus: boolean) => void>(() => {});
  const submenuCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function clearSubmenuCloseTimer() {
    if (submenuCloseTimerRef.current !== null) (clearTimeout(submenuCloseTimerRef.current), (submenuCloseTimerRef.current = null));
  }
  function scheduleSubmenuClose() {
    (clearSubmenuCloseTimer(),
      (submenuCloseTimerRef.current = setTimeout(
        (timerRef, closeRef) => {
          (timerRef.current = null), closeRef.current(false);
        },
        150,
        submenuCloseTimerRef,
        closeSubmenuRef,
      )));
  }
  useEffect(clearSubmenuCloseTimer, []);
  function openSubmenu(index: number) {
    if ((clearSubmenuCloseTimer(), openSubmenuIndex !== index)) {
      submenuButtonRefs.current = [];
      const anchorRect = itemRefs.current[index]?.getBoundingClientRect();
      if (anchorRect) setSubmenuAnchor({ left: anchorRect.left, right: anchorRect.right, top: anchorRect.top });
      else setSubmenuAnchor(null);
      setOpenSubmenuIndex(index);
    }
  }
  function closeSubmenu(restoreFocus: boolean) {
    if (openSubmenuIndex === null) return;
    if ((setOpenSubmenuIndex(null), setSubmenuPosition(null), restoreFocus)) submenuOpenButtonRef.current?.focus();
  }
  ((openSubmenuRef.current = openSubmenu), (closeSubmenuRef.current = closeSubmenu));
  const didInitialFocusRef = useRef(false);
  useEffect(() => {
    if (position !== null && !didInitialFocusRef.current)
      ((didInitialFocusRef.current = true), itemRefs.current[0]?.focus());
  }, [position]);
  useEffect(() => {
    function onMousedown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        !submenuContainerRef.current?.contains(event.target as Node)
      ) {
        if (event.button === 0) {
          const swallow = (clickEvent: Event) => {
            (clickEvent.preventDefault(), clickEvent.stopPropagation());
          };
          (document.addEventListener("click", swallow, { capture: true, once: true }),
            document.addEventListener(
              "mouseup",
              () => {
                setTimeout(() => {
                  document.removeEventListener("click", swallow, true);
                }, 0);
              },
              { capture: true, once: true },
            ));
        }
        (markContextMenuEvent(event), onClose());
      }
    }
    function onKeydown(event: KeyboardEvent) {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") (event.preventDefault(), event.stopPropagation(), onClose());
      else if (event.key === "ArrowDown" || event.key === "ArrowUp")
        (event.preventDefault(),
          event.stopPropagation(),
          focusNeighbor(event.key === "ArrowDown" ? 1 : -1));
      else if (event.key === "ArrowRight") {
        const currentIndex = itemRefs.current.findIndex((button) => button === document.activeElement);
        if (currentIndex !== -1 && itemsRef.current[currentIndex]?.submenu)
          (event.preventDefault(),
            event.stopPropagation(),
            openSubmenuRef.current(currentIndex),
            requestAnimationFrame(() => {
              submenuButtonRefs.current[0]?.focus();
            }));
      } else if (event.key === "ArrowLeft") {
        const active = document.activeElement;
        if (submenuButtonRefs.current.some((button) => button !== null && button === active))
          (event.preventDefault(), event.stopPropagation(), closeSubmenuRef.current(true));
      }
    }
    function onBlur() {
      onClose();
    }
    function onWheel(event: WheelEvent) {
      if (
        (event.deltaX === 0 && event.deltaY === 0) ||
        containerRef.current?.contains(event.target as Node) ||
        submenuContainerRef.current?.contains(event.target as Node)
      )
        return;
      ((closedByScrollRef.current = true), onClose());
    }
    return (
      document.addEventListener("mousedown", onMousedown),
      document.addEventListener("keydown", onKeydown, true),
      window.addEventListener("blur", onBlur),
      document.addEventListener("wheel", onWheel, { capture: true, passive: true }),
      () => {
        (document.removeEventListener("mousedown", onMousedown),
          document.removeEventListener("keydown", onKeydown, true),
          window.removeEventListener("blur", onBlur),
          document.removeEventListener("wheel", onWheel, true));
      }
    );
  }, [onClose]);
  const activeSubmenu = openSubmenuIndex !== null ? items[openSubmenuIndex]?.submenu : undefined;
  return (
    useLayoutEffect(() => {
      if (openSubmenuIndex === null || submenuAnchor === null) return;
      const submenuContainer = submenuContainerRef.current;
      if (!submenuContainer) return;
      const margin = MENU_VIEWPORT_MARGIN;
      setSubmenuPosition({
        left: submenuLeft(submenuAnchor, submenuContainer.offsetWidth, window.innerWidth),
        top: Math.max(
          margin,
          Math.min(submenuAnchor.top - 3, window.innerHeight - submenuContainer.offsetHeight - margin),
        ),
      });
    }, [openSubmenuIndex, submenuAnchor]),
    <Fragment>
      <div
        ref={containerRef}
        className={l0.contextMenu}
        role="menu"
        onScroll={() => closeSubmenu(false)}
        style={{
          left: position?.left ?? x,
          top: position?.top ?? y,
          visibility: position ? "visible" : "hidden",
        }}
      >
        {groupMenuEntries(items).map((group) => {
          const first = group.entries[0];
          const buttons = group.entries.map(({ item, index }) => (
            <Fragment key={index}>
              {item.separatorBefore &&
                !(group.heading !== undefined && index === first.index) && (
                  <div className={l0.separator} />
                )}
              <button
                ref={(button) => {
                  if (((itemRefs.current[index] = button), item.submenu && openSubmenuIndex === index))
                    submenuOpenButtonRef.current = button;
                }}
                className={`${l0.menuItem} ${item.submenu && openSubmenuIndex === index ? l0.menuItemSubmenuOpen : ""}`}
                role={
                  item.selected === undefined
                    ? "menuitem"
                    : item.keepOpen
                      ? "menuitemcheckbox"
                      : "menuitemradio"
                }
                aria-checked={item.selected}
                aria-haspopup={item.submenu ? "menu" : undefined}
                aria-expanded={item.submenu ? openSubmenuIndex === index : undefined}
                onMouseEnter={() => {
                  if (item.submenu) openSubmenu(index);
                  else if (openSubmenuIndex !== null) scheduleSubmenuClose();
                }}
                onClick={() => {
                  if (item.submenu) {
                    (openSubmenu(index),
                      requestAnimationFrame(() => {
                        submenuButtonRefs.current[0]?.focus();
                      }));
                    return;
                  }
                  if ((item.onSelect?.(), !item.keepOpen)) onClose();
                }}
              >
                {item.selected !== undefined && (
                  <span className={l0.menuItemCheck} aria-hidden="true">
                    {item.selected && <CheckIcon16 className={l0.checkIcon} />}
                  </span>
                )}
                {item.label}
                {item.submenu && (
                  <span className={l0.submenuChevron}>›</span>
                )}
              </button>
            </Fragment>
          ));
          if (group.heading === undefined) return <Fragment key={first.index}>{buttons}</Fragment>;
          const sectionId = `${sectionIdPrefix}-section-${first.index}`;
          return (
            <Fragment key={first.index}>
              {first.item.separatorBefore && <div className={l0.separator} />}
              <div role="group" aria-labelledby={sectionId}>
                <div id={sectionId} className={El.sectionHeader}>
                  {group.heading}
                </div>
                {buttons}
              </div>
            </Fragment>
          );
        })}
      </div>
      {activeSubmenu &&
        submenuAnchor && (
          <div
            ref={submenuContainerRef}
            className={l0.contextMenu}
            style={{
              left: submenuPosition?.left ?? MENU_VIEWPORT_MARGIN,
              top: submenuPosition?.top ?? submenuAnchor.top,
              visibility: submenuPosition ? "visible" : "hidden",
            }}
            role="menu"
            onMouseEnter={clearSubmenuCloseTimer}
          >
            {activeSubmenu.map((entry, index) => (
              <Fragment key={index}>
                {entry.separatorBefore && <div className={l0.separator} />}
                <button
                  ref={(button) => {
                    submenuButtonRefs.current[index] = button;
                  }}
                  className={l0.menuItem}
                  role="menuitem"
                  onClick={() => {
                    (entry.onSelect?.(), onClose());
                  }}
                >
                  {entry.label}
                </button>
              </Fragment>
            ))}
          </div>
        )}
    </Fragment>
  );
}

/* ══════════════════════════════════════════════════════════════════
 * kFt/EFt @306602-306664 —— 右键菜单项构建
 * ══════════════════════════════════════════════════════════════════ */

interface SessionContextMenuActions {
  resumeSession: () => void;
  createGroupFromSelection: () => void;
  moveSelectionToGroup: (groupId: string) => void;
  removeSelectionFromGroups: () => void;
  setSelectionUnread?: (unread: boolean) => void;
  archiveSelection?: () => void;
}

/** kFt @306602 */
export function buildSessionContextMenu(
  selectedKeys: string[],
  groups: SessionGroup[],
  actions: SessionContextMenuActions,
  options: { sessionIsOpen?: boolean; selectionIsUnread?: boolean } = {},
): ContextMenuItem[] {
  const items: ContextMenuItem[] = [];
  if (selectedKeys.length === 1)
    items.push({
      label: options.sessionIsOpen ? "Switch to session" : "Resume session",
      onSelect: actions.resumeSession,
    });
  items.push({
    label:
      selectedKeys.length > 1
        ? `New group from ${selectedKeys.length} sessions`
        : "New group from session",
    separatorBefore: items.length > 0,
    onSelect: actions.createGroupFromSelection,
  });
  const otherGroups = groups.filter((group) => !selectedKeys.every((key) => group.sessionIds.includes(key)));
  if (otherGroups.length > 0)
    items.push({
      label: "Add to group",
      submenu: otherGroups.map((group) => ({
        label: group.name,
        onSelect: () => actions.moveSelectionToGroup(group.id),
      })),
    });
  if (selectedKeys.some((key) => groups.some((group) => group.sessionIds.includes(key))))
    items.push({
      label: "Remove from group",
      separatorBefore: true,
      onSelect: actions.removeSelectionFromGroups,
    });
  if (actions.setSelectionUnread && options.selectionIsUnread !== undefined) {
    const markUnread = !options.selectionIsUnread;
    const setUnread = actions.setSelectionUnread;
    items.push({
      label: markUnread ? "Mark as unread" : "Mark as read",
      separatorBefore: true,
      onSelect: () => setUnread(markUnread),
    });
  }
  if (actions.archiveSelection)
    items.push({
      label: selectedKeys.length > 1 ? `Archive ${selectedKeys.length} sessions` : "Archive session",
      separatorBefore: true,
      onSelect: actions.archiveSelection,
    });
  return items;
}

interface ArchivedContextMenuActions {
  resumeSession: () => void;
  unarchiveSelection?: () => void;
}

/** EFt @306649 */
export function buildArchivedContextMenu(
  selectedKeys: string[],
  actions: ArchivedContextMenuActions,
  options: { sessionIsOpen?: boolean } = {},
): ContextMenuItem[] {
  const items: ContextMenuItem[] = [];
  if (selectedKeys.length === 1)
    items.push({
      label: options.sessionIsOpen ? "Switch to session" : "Resume session",
      onSelect: actions.resumeSession,
    });
  if (actions.unarchiveSelection)
    items.push({
      label:
        selectedKeys.length > 1 ? `Unarchive ${selectedKeys.length} sessions` : "Unarchive session",
      separatorBefore: items.length > 0,
      onSelect: actions.unarchiveSelection,
    });
  return items;
}

/* ══════════════════════════════════════════════════════════════════
 * LFn @307888-308082 —— SessionRow(forwardRef)
 * ══════════════════════════════════════════════════════════════════ */

export interface SessionRowProps {
  session: SessionSignals;
  id: string;
  isActive: boolean;
  isHighlighted: boolean;
  isSelected: boolean;
  isRenaming: boolean;
  searchQuery: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  onContextMenu?: MouseEventHandler<HTMLButtonElement>;
  onFocus?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
  onMouseMove?: () => void;
  draggable?: boolean;
  onDragStart?: DragEventHandler<HTMLButtonElement>;
  onDragEnd?: () => void;
  onStartRename?: (session: SessionSignals) => void;
  onFinishRename: (session: SessionSignals, name: string) => void;
  onCancelRename: () => void;
  onArchive?: (session: SessionSignals) => void;
  onUnarchive?: (session: SessionSignals) => void;
  onOpenInNewWindow?: (session: SessionSignals) => void;
  currentCwd: string;
  openState?: SessionOpenState;
  liveElsewhere?: string;
}

const SessionRow = forwardRef<HTMLButtonElement, SessionRowProps>(function SessionRow(
  {
    session,
    id,
    isActive,
    isHighlighted,
    isSelected,
    isRenaming,
    searchQuery,
    onClick,
    onContextMenu,
    onFocus,
    onKeyDown,
    onMouseMove,
    draggable,
    onDragStart,
    onDragEnd,
    onStartRename,
    onFinishRename,
    onCancelRename,
    onArchive,
    onUnarchive,
    onOpenInNewWindow,
    currentCwd,
    openState,
    liveElsewhere,
  },
  ref,
) {
  useSignals();
  const nameRef = useRef<HTMLSpanElement | null>(null);
  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );
  useEffect(() => {
    if (isRenaming && nameRef.current) {
      const node = nameRef.current;
      node.focus();
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      (selection?.removeAllRanges(), selection?.addRange(range));
    }
  }, [isRenaming]);
  function onNameKeyDown(event: ReactKeyboardEvent<HTMLSpanElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter")
      (event.preventDefault(), event.stopPropagation(), nameRef.current?.blur());
    else if (event.key === "Escape") {
      if ((event.preventDefault(), event.stopPropagation(), nameRef.current))
        nameRef.current.textContent = sessionDisplayName(session);
      onCancelRename();
    }
  }
  function onNameBlur() {
    if (isRenaming && mountedRef.current && nameRef.current)
      onFinishRename(session, nameRef.current.textContent || "");
  }
  const emptySession =
    isActive &&
    !session.summary.value &&
    !session.messages.value.length &&
    !session.teleportedMessageCount.value;
  return (
    <button
      ref={ref}
      id={id}
      className={`${Nn.sessionItem} ${isActive ? Nn.active : ""} ${isSelected ? Nn.selected : ""}`}
      data-highlighted={isHighlighted || undefined}
      onClick={isRenaming ? undefined : onClick}
      onContextMenu={isRenaming ? undefined : onContextMenu}
      onFocus={onFocus}
      onKeyDown={isRenaming ? undefined : onKeyDown}
      onMouseMove={onMouseMove}
      draggable={draggable}
      onDragStart={draggable ? onDragStart : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
    >
      {openState && (
        <StatusDot
          state={openState}
          ring={liveElsewhere !== undefined && openState !== "unread"}
          title={openStateTitle(openState, liveElsewhere)}
        />
      )}
      {isRenaming ? (
        <span
          key="edit"
          ref={nameRef}
          className={`${Nn.sessionName} ${Nn.sessionNameEditing}`}
          contentEditable
          suppressContentEditableWarning
          onKeyDown={onNameKeyDown}
          onBlur={onNameBlur}
          onClick={(event) => event.stopPropagation()}
        >
          {sessionDisplayName(session)}
        </span>
      ) : (
        <span key="view" className={Nn.sessionName}>
          {highlightMatches(sessionDisplayName(session), searchQuery)}
        </span>
      )}
      {onOpenInNewWindow &&
        session.worktree.value &&
        session.worktree.value.path !== currentCwd && (
          <span
            role="button"
            tabIndex={0}
            className={Nn.worktreePill}
            onClick={(event) => {
              (event.stopPropagation(), onOpenInNewWindow(session));
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ")
                (event.preventDefault(), event.stopPropagation(), onOpenInNewWindow(session));
            }}
            title={`Open ${session.worktree.value.name} in new window`}
          >
            <span className={Nn.worktreePillName}>{session.worktree.value.name}</span>
            <OpenInNewIcon16 className={Nn.worktreePillIcon} />
          </span>
        )}
      <span className={Nn.sessionMeta}>
        <span className={Nn.sessionTime}>{formatRelativeTime(session.lastModifiedTime.value)}</span>
        {!isRenaming &&
          !emptySession &&
          (onStartRename || onArchive || onUnarchive) && (
            <span className={Nn.sessionActions}>
              {onStartRename &&
                session.sessionId.value && (
                  <span
                    role="button"
                    tabIndex={0}
                    className={Nn.actionButton}
                    onClick={(event) => {
                      (event.stopPropagation(), onStartRename(session));
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ")
                        (event.preventDefault(), event.stopPropagation(), onStartRename(session));
                    }}
                    title="Rename session"
                  >
                    <RenamePencilIcon className={Nn.actionIcon} />
                  </span>
                )}
              {onArchive && (
                <span
                  role="button"
                  tabIndex={0}
                  className={Nn.actionButton}
                  onClick={(event) => {
                    (event.stopPropagation(), onArchive(session));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ")
                      (event.preventDefault(), event.stopPropagation(), onArchive(session));
                  }}
                  title="Archive session"
                >
                  <ArchiveIcon24 className={Nn.actionIcon} />
                </span>
              )}
              {onUnarchive && (
                <span
                  role="button"
                  tabIndex={0}
                  className={Nn.actionButton}
                  onClick={(event) => {
                    (event.stopPropagation(), onUnarchive(session));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ")
                      (event.preventDefault(), event.stopPropagation(), onUnarchive(session));
                  }}
                  title="Unarchive session"
                >
                  <UnarchiveIcon24 className={Nn.actionIcon} />
                </span>
              )}
            </span>
          )}
      </span>
    </button>
  );
});

/* ══════════════════════════════════════════════════════════════════
 * nAe @308083-308178 —— GroupHeader
 * ══════════════════════════════════════════════════════════════════ */

/* GroupHeaderAction —— 集成去重(2026-11-17):主定义在 SessionList.tsx,顶部 re-export。 */

export interface GroupHeaderProps {
  name: string;
  collapsed: boolean;
  count: number;
  isRenaming?: boolean;
  isDropTarget?: boolean;
  onToggleCollapsed?: () => void;
  onContextMenu?: MouseEventHandler<HTMLButtonElement>;
  onFinishRename?: (name: string) => void;
  onCancelRename?: () => void;
  onDragOver?: DragEventHandler<HTMLButtonElement>;
  onDragLeave?: DragEventHandler<HTMLButtonElement>;
  onDrop?: DragEventHandler<HTMLButtonElement>;
  action?: GroupHeaderAction;
}

function GroupHeader({
  name,
  collapsed,
  count,
  isRenaming = false,
  isDropTarget = false,
  onToggleCollapsed,
  onContextMenu,
  onFinishRename,
  onCancelRename,
  onDragOver,
  onDragLeave,
  onDrop,
  action,
}: GroupHeaderProps) {
  const nameRef = useRef<HTMLSpanElement | null>(null);
  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );
  useEffect(() => {
    if (isRenaming && nameRef.current) {
      const node = nameRef.current;
      node.focus();
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      (selection?.removeAllRanges(), selection?.addRange(range));
    }
  }, [isRenaming]);
  function onNameKeyDown(event: ReactKeyboardEvent<HTMLSpanElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter")
      (event.preventDefault(), event.stopPropagation(), nameRef.current?.blur());
    else if (event.key === "Escape") {
      if ((event.preventDefault(), event.stopPropagation(), nameRef.current))
        nameRef.current.textContent = name;
      onCancelRename?.();
    }
  }
  function onNameBlur() {
    if (isRenaming && mountedRef.current && nameRef.current) onFinishRename?.(nameRef.current.textContent || "");
  }
  return (
    <button
      className={`${Nn.groupHeader} ${isDropTarget ? Nn.dropTarget : ""}`}
      onClick={isRenaming ? undefined : onToggleCollapsed}
      onContextMenu={isRenaming ? undefined : onContextMenu}
      onDragEnter={isRenaming ? undefined : onDragOver}
      onDragOver={isRenaming ? undefined : onDragOver}
      onDragLeave={isRenaming ? undefined : onDragLeave}
      onDrop={isRenaming ? undefined : onDrop}
      onKeyDown={
        isRenaming ? undefined : (event) => activateOnKey(event, onToggleCollapsed)
      }
      title={!onToggleCollapsed ? name : collapsed ? `Expand ${name}` : `Collapse ${name}`}
    >
      <ChevronRightIcon16 className={`${Nn.groupChevron} ${collapsed ? "" : Nn.groupChevronExpanded}`} />
      {isRenaming ? (
        <span
          key="edit"
          ref={nameRef}
          className={`${Nn.groupName} ${Nn.groupNameEditing}`}
          contentEditable
          suppressContentEditableWarning
          onKeyDown={onNameKeyDown}
          onBlur={onNameBlur}
          onClick={(event) => event.stopPropagation()}
        >
          {name}
        </span>
      ) : (
        <span key="view" className={Nn.groupName}>
          {name}
        </span>
      )}
      {action &&
        !isRenaming && (
          <span
            role="button"
            tabIndex={0}
            className={`${Nn.actionButton} ${Nn.groupHeaderAction}`}
            onClick={(event) => {
              (event.stopPropagation(), action.onSelect());
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ")
                (event.preventDefault(), event.stopPropagation(), action.onSelect());
            }}
            title={action.title}
          >
            {action.icon}
          </span>
        )}
      <span className={Nn.groupCount}>{count}</span>
    </button>
  );
}

/* ══════════════════════════════════════════════════════════════════
 * Tle @306839-307887 —— SessionList
 * // 与 recovered/SessionList.tsx 可能重复,集成时去重
 * ══════════════════════════════════════════════════════════════════ */

/* SessionList/SessionListProps —— 集成去重(2026-11-17):Tle @306839-307887 的
 * 1:1 主转写在 recovered/SessionList.tsx(本文件的改写变量名副本已删),
 * 顶部 re-export;调用侧 FFt 的 props 面与主文件的 SessionListProps 全兼容
 * (SessionSignals 已对齐 SessionListItem,见文件头去重说明)。 */

/* ══════════════════════════════════════════════════════════════════
 * FFt @308231-308317 —— SessionsDialog(锚点本体)
 * ══════════════════════════════════════════════════════════════════ */

export interface SessionsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onOpen: () => void;
  localSessions: SessionSignals[];
  localSessionsLoaded: boolean;
  remoteSessions: SessionSignals[];
  remoteConnected: boolean;
  remoteReconnecting: boolean;
  remoteSessionsLoaded: boolean;
  onReconnectRemote: () => void;
  activeSession: SessionSignals | null;
  onSessionClick: (session: SessionSignals) => void;
  onRenameSession?: (sessionId: string, name: string) => void;
  onArchiveSession?: (session: SessionSignals) => void;
  onUnarchiveSession?: (session: SessionSignals) => void;
  onOpenInNewWindow?: (session: SessionSignals) => void;
  currentCwd: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  authMethod?: string;
  onOpenURL?: (url: string) => void;
}

export function SessionsDialog({
  isOpen,
  onClose,
  onOpen,
  localSessions,
  localSessionsLoaded,
  remoteSessions,
  remoteConnected,
  remoteReconnecting,
  remoteSessionsLoaded,
  onReconnectRemote,
  activeSession,
  onSessionClick,
  onRenameSession,
  onArchiveSession,
  onUnarchiveSession,
  onOpenInNewWindow,
  currentCwd,
  buttonRef,
  authMethod,
  onOpenURL,
}: SessionsDialogProps) {
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const onOpenRef = useRef(onOpen);
  if (
    ((onOpenRef.current = onOpen),
    useEffect(() => {
      if (isOpen) onOpenRef.current();
    }, [isOpen]),
    !isOpen)
  )
    return null;
  function onSessionRowClick(session: SessionSignals) {
    if ((onSessionClick(session), !session.isRemote.value)) onClose();
  }
  function onDropdownKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") (event.preventDefault(), onClose());
  }
  const buttonRect = buttonRef.current?.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth;
  const dropdownStyle: CSSProperties = buttonRect
    ? {
        top: `${buttonRect.bottom + 4}px`,
        ...(buttonRect.left + buttonRect.right < viewportWidth
          ? { left: `${Math.max(16, buttonRect.left)}px` }
          : { right: `${Math.max(16, viewportWidth - buttonRect.right)}px` }),
      }
    : {};
  return (
    <>
      <div
        className={sessionDropdownStyles.overlay}
        onMouseDown={(event) => {
          (event.preventDefault(), onClose());
        }}
      />
      <div
        ref={dropdownRef}
        className={sessionDropdownStyles.dropdown}
        style={dropdownStyle}
        role="dialog"
        aria-label="Past conversations"
        onKeyDown={onDropdownKeyDown}
        tabIndex={-1}
      >
        <SessionList
          localSessions={localSessions}
          localSessionsLoaded={localSessionsLoaded}
          remoteSessions={remoteSessions}
          remoteConnected={remoteConnected}
          remoteReconnecting={remoteReconnecting}
          remoteSessionsLoaded={remoteSessionsLoaded}
          onReconnectRemote={onReconnectRemote}
          activeSession={activeSession}
          onSessionClick={onSessionRowClick}
          onRenameSession={onRenameSession}
          onArchiveSession={onArchiveSession}
          onUnarchiveSession={onUnarchiveSession}
          onOpenInNewWindow={onOpenInNewWindow}
          currentCwd={currentCwd}
          authMethod={authMethod}
          autoFocusSearch={true}
          onOpenURL={onOpenURL}
        />
      </div>
    </>
  );
}
