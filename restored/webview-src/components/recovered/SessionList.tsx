/**
 * SessionList —— 会话列表主体（原版 webview 逆向还原，1:1 转写）。
 *
 * 主符号（restored/webview/index.pretty.js 行号）：
 *   Tle @306839-307887 —— SessionList 本体（本地/远端标签、搜索、状态过滤、
 *                        分组（Ungrouped/Archived 段）、拖移、右键菜单、
 *                        键盘导航、重命名、归档/取消归档、未读、live-elsewhere）
 *
 * 直接消费的内部簇 @185884-185985（本文件内完整转写）：
 *   s$t/Ohe/Fhe/FHe/BHe/zHe/HHe/a$t/WHe/UHe/VHe —— 分组迁移、选择键、
 *                        分组装配、开态前置、过滤剪枝、teleport 键、
 *                        范围选择、live/archived 键集合、去重。
 *   簇自身依赖（一并转写）：hN @185829（移出）、r$t @185866（移入）、
 *   Fk @185771（"remote:" 前缀）、Mh @185776（会话键）、Mhe @185773（组名截断）、
 *   常量 t$t=100/AHe=100/Nhe=1000 @185768-185772。
 *
 * 丢失依赖（任务指定，本文件转写并 export，与并行产物可能重复）：
 *   createGroup(I$) @185840 / renameGroup(MHe) @185853 /
 *   deleteGroup(PHe) @185860 / toggleGroupCollapse(OHe) @185863
 *
 * 随 Tle 同簇的会话列表子系统（一并转写）：
 *   QRe @306196 焦点模型；xFt @306213 / wFt @306217 / JRe @306223 键盘；
 *   CFt @306230 Local 图标；l0 @306246（stylesozcbg，styles.ts 已收录，导入）；
 *   gFn @306255 / vf @306267 / bFn @306268 / vFn @306277 弹层几何；
 *   SFt @306286-306601 浮层上下文菜单；kFt @306602 / EFt @306649 菜单项；
 *   eAe @306665 / IFt @306671 / LFt @306679 开态与 aria 标题；
 *   _Fn/yFn/tAe/TFt/xFn/wFn/RFt/CFn/SFn @306697-306721 状态文案；
 *   AFt @306722 过滤判定；DFt @306728 计数；NFt @306739 状态过滤菜单；
 *   Nn @306758（sessionListPanel/OOQiHg，styles.ts 已收录，导入）；
 *   Lle @306816 / MFt @306817 行 id；PFt @306822 重连 spinner；
 *   LFn @307888-308082 会话行；nAe @308083-308178 组头；
 *   HA @308179 显示名；iAe @308182 拖移 MIME；oAe @308183 目标相等；
 *   TFn @308188 拖影；_f @308196 归档判定；OFt @308199 搜索高亮；
 *   RFn @308216 相对时间。
 *   过滤族 @185660-185692：Lhe/The/rv/k$/wHe/CHe/SHe；折叠族 @185741-185766：Ok/Ahe/Dhe。
 *   JLt @274720 延迟聚焦；_0 @7534（RV @6433）= react-dom flushSync；
 *   mm @266243 事件标记（模块私有副本）。
 *
 * 图标（调用点全部只传 className，按 recovered 惯例以 { className } 形态还原；
 * 原版为 forwardRef + title/titleId 透传，本路径不触碰 title/ref）：
 *   CFt @306230 / ale @292884 标签页图标；
 *   YTe=Vt(tMn) @293557、XTe=Vt(iMn) @293583、QTe=Vt(rMn) @293609、
 *   JTe=Vt(cMn) @293661、eRe=Vt(hMn/uMn) @293687、nRe=Vt(mMn) @293735、
 *   hle=Vt(bMn) @293761、oRe=Vt(CMn) @293835、rRe=Vt(kMn) @293859（16×16 heroicon）；
 *   l7e=Vt(twn) @255058、Coe=Vt(awn) @255142（24×24 描边 heroicon）；
 *   Use @272105（20×20 铅笔）；ff @278653 状态点（K5/GLn @278637-278652，
 *   K5=styles.ts stylesBIoFGQ 已收录，GLn 内联）。
 *
 * hooks 语义（与全树约定一致）：
 *   G=useRef  B=useState  Z=useEffect  ni=useLayoutEffect  ut=useCallback
 *   At=useMemo  Dt=useSignals(../../store)  nc=useId  Vt=forwardRef
 *   na/me=Fragment  m/k/Ke=createElement  _0=flushSync
 * 原版图标之间的 Ae() 调用是 bundler 模块初始化副作用，非渲染行为，转写省略。
 * zod 持久化族（DHe/n$t/i$t/o$t/NHe/Rhe/xHe @185784-185679）Tle 不消费，未转写。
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
  type Dispatch,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  type SetStateAction,
} from "react";
import { createElement as m } from "react";
import { flushSync } from "react-dom";

import { useSignals } from "../../store";
const Dt = useSignals; // Dt @177858 —— 信号自动订阅（全树约定）
import {
  sessionListPanel,
  stylesozcbg,
  keybindingDialog,
  stylesBIoFGQ,
} from "../../styles";

/* ── 集成去重（2026-11-17）───────────────────────────────────────────
 * 分组助手簇以主名文件为准：createGroup/renameGroup/deleteGroup/
 * toggleGroupCollapse 各归其 recovered 主名文件；truncateGroupName/
 * SessionGroup 属 NHe/Mhe 簇 → normalizeGroups.tsx。本地副本（原
 * 「集成时去重」标记处）删除，统一 import+re-export；逻辑与原副本逐字
 * 一致（dedupeInOrder/dedupeKeys 同构、MHe/PHe/OHe/I$ 逐字比对）。 */
import { createGroup } from "./createGroup";
import { renameGroup } from "./renameGroup";
import { deleteGroup } from "./deleteGroup";
import { toggleGroupCollapse } from "./toggleGroupCollapse";
import { truncateGroupName, type SessionGroup } from "./normalizeGroups";

export { createGroup, renameGroup, deleteGroup, toggleGroupCollapse, truncateGroupName };
export type { SessionGroup };

const k = m; // 原版 k=createElement 双别名（@254980 kkt）
const na = Fragment; // na @232 = gBt(react.fragment)
const me = Fragment; // me @254979 = Yxn
const ni = useLayoutEffect; // ni @164
const nc = useId; // nc @163
const Vt = forwardRef; // Vt @146
const _0 = flushSync; // _0 @7534 → RV @6433 = react-dom flushSync

/* ── 样式模块 ──────────────────────────────────────────────────────── */

const Nn = sessionListPanel; // Nn @306758 —— OOQiHg 会话列表样式（styles.ts 逐字一致）
const l0 = stylesozcbg; // l0 @306246 —— ozcbg 上下文菜单样式
const El = keybindingDialog; // El @292015 —— G_S7FQ 弹层样式（仅用 sectionHeader）
const K5 = stylesBIoFGQ; // K5 @278637 —— BIoFGQ 状态点样式
const rle = { filterInput: "filterInput_90gk3A" } as const; // rle @292034 —— 单键样式

/* mm @266243 —— 事件对象为键的 bundle 级标记（写方见本文件，读方 mEt 在别处）。
 * 与 recovered/Popover.tsx / MessageRow.tsx 的 fEt 副本可能重复，集成时去重 */
const fEt = new WeakSet<object>();
function mm(event: MouseEvent): void {
  fEt.add(event);
}

/* ── 类型 ──────────────────────────────────────────────────────────── */

/** 信号形（原版 session store 成员均为 Le=@preact/signals Signal；本文件只读 .value） */
export interface SignalLike<T> {
  value: T;
}

/** 会话列表项（原 session store 与本转写相关的成员；行号见 194913-195028 一带） */
export interface SessionListItem {
  sessionId: SignalLike<string | undefined>;
  summary: SignalLike<string | undefined>;
  messages: SignalLike<unknown[]>;
  busy: SignalLike<boolean>;
  pendingInput: SignalLike<boolean>;
  isRemote: SignalLike<boolean>;
  remoteStatus: SignalLike<string | undefined>;
  gitBranch: SignalLike<string | undefined>;
  teleportedFromSessionId: SignalLike<string | null | undefined>;
  teleportedMessageCount: SignalLike<number | undefined>;
  archived: SignalLike<boolean>;
  worktree: SignalLike<{ path: string; name: string } | undefined>;
  lastModifiedTime: SignalLike<number>;
  [k: string]: unknown;
}

/** live-elsewhere 条目（消费点 307029/307557；宿主侧 309514/309704 另读 holder/activity/sameProject） */
export interface LiveElsewhereSession {
  sessionId: string;
  holder?: string;
  activity?: string;
  [k: string]: unknown;
}

/** 会话分组（n$t @185791 schema 的数据形状）—— 集成去重(2026-11-17)：
 * 主定义在 normalizeGroups.tsx（含 zod schema），本文件顶部 re-export。 */

/** 段折叠状态（Ok @185741） */
export interface SectionCollapseState {
  ungroupedCollapsed: boolean;
  archivedCollapsed: boolean;
}

/** 会话列表过滤状态（JVt @185660 schema 的数据形状） */
export interface SessionListFilter {
  activeOnly: boolean;
  statuses: SessionListStatus[];
  tabStates: SessionListTabState[];
}

export type SessionListStatus = "needs_input" | "working" | "completed"; // Lhe @185660
export type SessionListTabState = "open" | "closed"; // The @185660
/** 行开态（IFt @306671 返回值） */
export type SessionRowOpenState = "waiting" | "running" | "unread" | "idle";

/** 拖放目标（Fhe @185891 的 t 形状） */
export type SessionDropTarget =
  | { kind: "group"; groupId: string }
  | { kind: "ungrouped" };

/** FHe @185899 返回的分组装配结果 */
export interface GroupedSessions {
  grouped: Array<{ group: SessionGroup; items: SessionListItem[] }>;
  ungrouped: SessionListItem[];
  archived: SessionListItem[];
}

/** 范围/切换选择结果（a$t/WHe @185948/@185962） */
export interface SelectionResult {
  selected: Set<string>;
  anchorKey: string | null;
}

/** 浮层菜单条目（SFt @306286 消费；NFt/kFt/EFt 产出） */
export interface SessionMenuEntry {
  label: ReactNode;
  onSelect?: () => void;
  separatorBefore?: boolean;
  /** 选中态：非 undefined 时按钮按 menuitemcheckbox/radio 渲染（306493） */
  selected?: boolean;
  /** 选中后不关闭菜单（306513） */
  keepOpen?: boolean;
  submenu?: SessionMenuEntry[];
  /** 分组标题（gFn @306255 按此聚合） */
  heading?: string;
}

/** 组头右侧动作（nAe @308083 的 action 形状） */
export interface GroupHeaderAction {
  title: string;
  icon: ReactNode;
  onSelect: () => void;
}

/** kFt @306602 的动作包 */
export interface SessionMenuActions {
  resumeSession: () => void;
  createGroupFromSelection: () => void;
  moveSelectionToGroup: (groupId: string) => void;
  removeSelectionFromGroups: () => void;
  setSelectionUnread?: (unread: boolean) => void;
  archiveSelection?: () => void;
}

/** kFt/EFt 的第三参形状 */
export interface SessionMenuOptions {
  sessionIsOpen?: boolean;
  selectionIsUnread?: boolean;
}

/** DFt @306728 返回的计数 */
export interface ActiveStateCounts {
  active: number;
  byStatus: Record<SessionListStatus, number>;
  byTabState: Record<SessionListTabState, number>;
}

/* ── 分组操作族（@185741-185985）───────────────────────────────────── */

const GROUP_NAME_MAX_LENGTH = 100; // t$t @185768
const MAX_GROUPS = 100; // AHe @185769
const REMOTE_KEY_PREFIX = "remote:"; // Fk @185771
const MAX_GROUP_SESSIONS = 1000; // Nhe @185772

/** Mhe @185773 —— 组名按码点截断到 100 —— 集成去重(2026-11-17)：
 * 主定义在 normalizeGroups.tsx（同锚点、同 MAX_GROUP_NAME_LENGTH=100），本文件 re-export。 */

/** 点击意图 vs 拖拽意图的位移阈值（项目主动偏离 1:1，2026-11-29）。
 *  HTML5 draggable 按钮在 pointerdown 之后若有轻微位移（触控板/手指抖动，
 *  几像素即够），Chromium 会判定为拖拽、触发 dragstart 并吞掉 click ——
 *  用户看到"点一下没反应"。原版 bundle 也有此固有行为；此处为可用性主动偏离：
 *  按下到释放的直线位移 < 阈值视为"想点击"，在 dragend 补发一次点击；
 *  真实重排拖拽位移远大于此值，完全走原路径。 */
export const DRAG_CLICK_SLOP_PX = 8;

/** 判定是否为"点击意图被误当成拖拽"。start/end 任一缺失 → false（保守：不补发）。
 *  用直线距离（勾股）而非曼哈顿距离：斜向抖动不被放大。 */
export function isClickIntentDrag(
  start: { x: number; y: number } | null | undefined,
  end: { x: number; y: number } | null | undefined,
  slopPx: number = DRAG_CLICK_SLOP_PX,
): boolean {
  if (!start || !end) return false;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return dx * dx + dy * dy < slopPx * slopPx;
}

/** Mh @185776 —— 会话键：远端加 "remote:" 前缀；无 id 返回 undefined */
export function sessionKey(
  sessionId: string | undefined,
  isRemote: boolean,
): string | undefined {
  if (!sessionId) return;
  return isRemote ? `${REMOTE_KEY_PREFIX}${sessionId}` : sessionId;
}

/** VHe @185980 —— 按出现顺序去重 */
export function dedupeInOrder(keys: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const key of keys)
    if (!seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  return out;
}

/** hN @185829 —— 从所有组里移除给定键；无变化返回 null */
export function removeFromGroups(
  groups: SessionGroup[],
  keys: string[] | Set<string>,
): SessionGroup[] | null {
  const keySet = keys instanceof Set ? keys : new Set(keys);
  if (keySet.size === 0) return null;
  let changed = false;
  const next = groups.map((group) => {
    const remaining = group.sessionIds.filter((id) => !keySet.has(id));
    if (remaining.length === group.sessionIds.length) return group;
    changed = true;
    return { ...group, sessionIds: remaining };
  });
  return changed ? next : null;
}

/* I$ @185840 / MHe @185853 / PHe @185860 / OHe @185863 —— 新建/重命名/删除/
 * 折叠分组：集成去重(2026-11-17)，主定义各自在 recovered/createGroup.tsx、
 * recovered/renameGroup.tsx、recovered/deleteGroup.tsx、
 * recovered/toggleGroupCollapse.tsx（逐字比对一致），本文件顶部 re-export。
 * 本地的 dedupeInOrder/removeFromGroups/MAX_GROUPS/MAX_GROUP_SESSIONS
 * 仍被 hN/a$t 等其余簇函数消费，保留。 */

/** r$t @185866 —— 把键并入指定组（并从其它组移除）；目标组不存在返回原数组 */
export function insertIntoGroup(
  groups: SessionGroup[],
  groupId: string,
  keys: string[],
): SessionGroup[] {
  if (!groups.some((group) => group.id === groupId)) return groups;
  const keySet = new Set(keys);
  let changed = false;
  const next = groups.map((group) => {
    if (group.id === groupId) {
      const additions = dedupeInOrder(keys).filter(
        (id) => !group.sessionIds.includes(id),
      );
      if (additions.length === 0) return group;
      changed = true;
      return { ...group, sessionIds: [...group.sessionIds, ...additions] };
    }
    const remaining = group.sessionIds.filter((id) => !keySet.has(id));
    if (remaining.length === group.sessionIds.length) return group;
    changed = true;
    return { ...group, sessionIds: remaining };
  });
  return changed ? next : groups;
}

/** s$t @185884 —— 把键移出所有组（无变化保持原数组） */
export function removeFromAllGroups(
  groups: SessionGroup[],
  keys: string[],
): SessionGroup[] {
  return removeFromGroups(groups, keys) ?? groups;
}

/** Ohe @185887 —— 当前选择内的可见键；点击键不在选择内时返回 [key] */
export function gatherSelectionKeys(
  selection: Set<string>,
  visibleKeys: string[],
  clickedKey: string,
): string[] {
  if (!selection.has(clickedKey)) return [clickedKey];
  return visibleKeys.filter((key) => selection.has(key));
}

/** Fhe @185891 —— 应用拖放：组目标=移入该组，ungrouped 目标=移出所有组 */
export function applySessionDrop(
  groups: SessionGroup[],
  target: SessionDropTarget,
  keys: string[],
): SessionGroup[] {
  switch (target.kind) {
    case "group":
      return insertIntoGroup(groups, target.groupId, keys);
    case "ungrouped":
      return removeFromAllGroups(groups, keys);
  }
}

/** FHe @185899 —— 按分组装配会话（归档分流、未命中入 ungrouped） */
export function groupSessions(
  groups: SessionGroup[],
  sessions: SessionListItem[],
  keyOf: (session: SessionListItem) => string | undefined,
  isArchived: (session: SessionListItem) => boolean = () => false,
): GroupedSessions {
  const ownerBySession = new Map<string, string>();
  for (const group of groups)
    for (const sessionId of group.sessionIds)
      ownerBySession.set(sessionId, group.id);
  const itemsByGroup = new Map<string, SessionListItem[]>(
    groups.map((group) => [group.id, []]),
  );
  const ungrouped: SessionListItem[] = [];
  const archived: SessionListItem[] = [];
  for (const session of sessions) {
    if (isArchived(session)) {
      archived.push(session);
      continue;
    }
    const key = keyOf(session);
    const groupId = key === undefined ? undefined : ownerBySession.get(key);
    if (groupId !== undefined)
      // 组 id 来自 groups 本身，必有条目（原版 r.get(d).push(l)）
      itemsByGroup.get(groupId)!.push(session);
    else ungrouped.push(session);
  }
  return {
    grouped: groups.map((group) => ({
      group,
      items: itemsByGroup.get(group.id)!,
    })),
    ungrouped,
    archived,
  };
}

/** BHe @185921 —— 谓词命中的排到前面；任一侧为空时保持原数组（同引用） */
export function partitionOpenFirst<T>(
  items: T[],
  predicate: (item: T) => boolean,
): T[] {
  const matched: T[] = [];
  const rest: T[] = [];
  for (const item of items) (predicate(item) ? matched : rest).push(item);
  if (matched.length === 0) return items;
  if (rest.length === 0) return items;
  return [...matched, ...rest];
}

/** zHe @185929 —— 过滤态下隐藏空组（保留重命名目标组） */
export function pruneGroupedForFilter(
  grouped: GroupedSessions,
  sessions: SessionListItem[],
  keyOf: (session: SessionListItem) => string | undefined,
  renamingGroupId: string | null,
): GroupedSessions {
  const filteredKeys = new Set<string>();
  for (const session of sessions) {
    const key = keyOf(session);
    if (key !== undefined) filteredKeys.add(key);
  }
  const next = grouped.grouped.filter(
    ({ group, items }) =>
      items.length > 0 ||
      group.id === renamingGroupId ||
      !group.sessionIds.some((id) => filteredKeys.has(id)),
  );
  return next.length === grouped.grouped.length
    ? grouped
    : { ...grouped, grouped: next };
}

/** HHe @185941 —— 组内不含该键时，尝试 teleport 前缀键 remote:<from> */
export function resolveTeleportedKey(
  groups: SessionGroup[],
  key: string | undefined,
  teleportedFrom: string | null | undefined,
): string | undefined {
  if (!key || !teleportedFrom) return key;
  if (groups.some((group) => group.sessionIds.includes(key))) return key;
  const teleportedKey = `${REMOTE_KEY_PREFIX}${teleportedFrom}`;
  if (groups.some((group) => group.sessionIds.includes(teleportedKey)))
    return teleportedKey;
  return key;
}

/** a$t @185948 —— toggle 增删 / range 区间选择 */
export function rangeSelection(
  visibleKeys: string[],
  selection: Set<string>,
  anchorKey: string | null,
  clickedKey: string,
  mode: "toggle" | "range",
): SelectionResult {
  if (mode === "toggle") {
    const next = new Set(selection);
    if (next.has(clickedKey)) next.delete(clickedKey);
    else next.add(clickedKey);
    return { selected: next, anchorKey: clickedKey };
  }
  const clickedIndex = visibleKeys.indexOf(clickedKey);
  const anchorIndex = anchorKey === null ? -1 : visibleKeys.indexOf(anchorKey);
  if (clickedIndex === -1 || anchorIndex === -1)
    return { selected: new Set([clickedKey]), anchorKey: clickedKey };
  const start = Math.min(anchorIndex, clickedIndex);
  const end = Math.max(anchorIndex, clickedIndex);
  return { selected: new Set(visibleKeys.slice(start, end + 1)), anchorKey };
}

/** WHe @185962 —— toggle 且当前选择里含归档侧键时，收敛为仅点击键 */
export function selectionFromEvent(
  visibleKeys: string[],
  archivedOnlyKeys: Set<string>,
  selection: Set<string>,
  anchorKey: string | null,
  clickedKey: string,
  mode: "toggle" | "range",
): SelectionResult {
  if (mode === "toggle") {
    for (const key of selection)
      if (archivedOnlyKeys.has(key))
        return { selected: new Set([clickedKey]), anchorKey: clickedKey };
  }
  return rangeSelection(
    visibleKeys,
    selection,
    anchorKey,
    clickedKey,
    mode,
  );
}

/** UHe @185969 —— live/archived 键集合；同键双侧存在时移除 */
export function splitLiveArchived(
  sessions: SessionListItem[],
  keyOf: (session: SessionListItem) => string | undefined,
  isArchived: (session: SessionListItem) => boolean,
): { liveOnly: Set<string>; archivedOnly: Set<string> } {
  const liveOnly = new Set<string>();
  const archivedOnly = new Set<string>();
  for (const session of sessions) {
    const key = keyOf(session);
    if (key !== undefined) (isArchived(session) ? archivedOnly : liveOnly).add(key);
  }
  const both = [...liveOnly].filter((key) => archivedOnly.has(key));
  for (const key of both) {
    liveOnly.delete(key);
    archivedOnly.delete(key);
  }
  return { liveOnly, archivedOnly };
}

/** Ok @185741 —— 段折叠默认态 */
export const DEFAULT_SECTION_STATE: SectionCollapseState = {
  ungroupedCollapsed: false,
  archivedCollapsed: true,
};

/** Ahe @185758 —— 段折叠合并 */
export function mergeSectionState(
  base: SectionCollapseState,
  patch: Partial<SectionCollapseState>,
): SectionCollapseState {
  return { ...base, ...patch };
}

/** Dhe @185761 —— 合并后无变化返回 null，否则返回合并值 */
export function mergedSectionStateOrSame(
  base: SectionCollapseState,
  patch: Partial<SectionCollapseState>,
): SectionCollapseState | null {
  const merged = mergeSectionState(base, patch);
  return merged.ungroupedCollapsed === base.ungroupedCollapsed &&
    merged.archivedCollapsed === base.archivedCollapsed
    ? null
    : merged;
}

/* ── 过滤族（@185660-185692）──────────────────────────────────────── */

export const STATUS_VALUES: SessionListStatus[] = [
  "needs_input",
  "working",
  "completed",
]; // Lhe @185660
export const TAB_STATE_VALUES: SessionListTabState[] = ["open", "closed"]; // The @185660

/** rv @185661 —— 默认过滤状态 */
export const DEFAULT_LIST_FILTER: SessionListFilter = {
  activeOnly: false,
  statuses: [],
  tabStates: [],
};

/** k$ @185681 —— 过滤是否非默认 */
export function filterIsCustomized(filter: SessionListFilter): boolean {
  return (
    filter.activeOnly ||
    filter.statuses.length > 0 ||
    filter.tabStates.length > 0
  );
}

/** SHe @185690 —— 数组成员增删 */
function toggleArrayMember<T>(values: T[], value: T): T[] {
  return values.includes(value)
    ? values.filter((v) => v !== value)
    : [...values, value];
}

/** wHe @185684 —— 切换状态过滤项 */
export function toggleStatusInFilter(
  filter: SessionListFilter,
  status: SessionListStatus,
): SessionListFilter {
  return { ...filter, statuses: toggleArrayMember(filter.statuses, status) };
}

/** CHe @185687 —— 切换 tabState 过滤项 */
export function toggleTabStateInFilter(
  filter: SessionListFilter,
  tabState: SessionListTabState,
): SessionListFilter {
  return { ...filter, tabStates: toggleArrayMember(filter.tabStates, tabState) };
}

/* ── 会话列表子系统 ───────────────────────────────────────────────── */

/** QRe @306196 —— 键盘导航焦点模型（record/anchor 同步，remap 找回新下标） */
export class SessionFocusModel {
  focused: SessionListItem | undefined;
  record(list: SessionListItem[], index: number): void {
    this.focused = list[index];
  }
  reset(): void {
    this.focused = undefined;
  }
  anchor(session: SessionListItem): void {
    this.focused = session;
  }
  remap(list: SessionListItem[], index: number): number | undefined {
    if (!this.focused) return;
    const next = list.indexOf(this.focused);
    return next >= 0 && next !== index ? next : undefined;
  }
}

/** xFt @306213 —— Enter/Space 激活回调 */
export function activateOnSpaceEnter(
  event: { key: string; preventDefault(): void; stopPropagation(): void },
  onSelect?: () => void,
): void {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    event.stopPropagation();
    onSelect?.();
  }
}

/** JRe @306223 —— 焦点不在输入类元素时为真（可收字符） */
export function isPlainKeyTarget(event: {
  target: EventTarget | null;
}): boolean {
  const target = event.target;
  return !(
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable)
  );
}

/** wFt @306217 —— 无修饰键的单字符键转为搜索输入；否则 null */
export function printableQueryKey(event: {
  key: string;
  target: EventTarget | null;
  getModifierState(key: string): boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}): string | null {
  if (
    !event.getModifierState("AltGraph") &&
    (event.ctrlKey || event.altKey || event.metaKey)
  )
    return null;
  if ([...event.key].length !== 1 || event.key === " ") return null;
  return isPlainKeyTarget(event) ? event.key : null;
}

/** CFt @306230 —— Local 标签页图标（20×20） */
export function LocalTabIcon({ className }: { className?: string }) {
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

/** ale @292884 —— Web 标签页图标（20×20） */
export function WebTabIcon({ className }: { className?: string }) {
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

/** YTe=Vt(tMn) @293557 —— worktree 胶囊外链图标（16×16 heroicon） */
export function ExternalWindowGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path d="M6.22 8.72a.75.75 0 0 0 1.06 1.06l5.22-5.22v1.69a.75.75 0 0 0 1.5 0v-3.5a.75.75 0 0 0-.75-.75h-3.5a.75.75 0 0 0 0 1.5h1.69L6.22 8.72Z" />
      <path d="M3.5 6.75c0-.69.56-1.25 1.25-1.25H7A.75.75 0 0 0 7 4H4.75A2.75 2.75 0 0 0 2 6.75v4.5A2.75 2.75 0 0 0 4.75 14h4.5A2.75 2.75 0 0 0 12 11.25V9a.75.75 0 0 0-1.5 0v2.25c0 .69-.56 1.25-1.25 1.25h-4.5c-.69 0-1.25-.56-1.25-1.25v-4.5Z" />
    </svg>
  );
}

/** XTe=Vt(iMn) @293583 —— “Active”闪电图标（16×16 heroicon） */
export function ActiveBoltGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M9.58 1.077a.75.75 0 0 1 .405.82L9.165 6h4.085a.75.75 0 0 1 .567 1.241l-6.5 7.5a.75.75 0 0 1-1.302-.638L6.835 10H2.75a.75.75 0 0 1-.567-1.241l6.5-7.5a.75.75 0 0 1 .897-.182Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** QTe=Vt(rMn) @293609 —— 菜单勾选图标（16×16 heroicon check） */
export function CheckGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 0 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** JTe=Vt(cMn) @293661 —— 下箭头 caret 图标（16×16 heroicon） */
export function CaretDownGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M4.22 6.22a.75.75 0 0 1 1.06 0L8 8.94l2.72-2.72a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L4.22 7.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** eRe=Vt(hMn/uMn) @293687 —— 组头右向 chevron 图标（16×16 heroicon） */
export function GroupChevronGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M6.22 4.22a.75.75 0 0 1 1.06 0l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06-1.06L8.94 8 6.22 5.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** nRe=Vt(mMn) @293735 —— 漏斗过滤图标（16×16 heroicon） */
export function FilterGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path d="M14 2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2.172a2 2 0 0 0 .586 1.414l2.828 2.828A2 2 0 0 1 6 9.828v4.363a.5.5 0 0 0 .724.447l2.17-1.085A2 2 0 0 0 10 11.763V9.829a2 2 0 0 1 .586-1.414l2.828-2.828A2 2 0 0 0 14 4.172V2Z" />
    </svg>
  );
}

/** hle=Vt(bMn) @293761 —— 放大镜搜索图标（16×16 heroicon） */
export function SearchGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M9.965 11.026a5 5 0 1 1 1.06-1.06l2.755 2.754a.75.75 0 1 1-1.06 1.06l-2.755-2.754ZM10.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** oRe=Vt(CMn) @293835 —— 加号图标（16×16 heroicon） */
export function PlusGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path d="M8.75 3.75a.75.75 0 0 0-1.5 0v3.5h-3.5a.75.75 0 0 0 0 1.5h3.5v3.5a.75.75 0 0 0 1.5 0v-3.5h3.5a.75.75 0 0 0 0-1.5h-3.5v-3.5Z" />
    </svg>
  );
}

/** rRe=Vt(kMn) @293859 —— 关闭叉图标（16×16 heroicon） */
export function CloseGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path d="M5.28 4.22a.75.75 0 0 0-1.06 1.06L6.94 8l-2.72 2.72a.75.75 0 1 0 1.06 1.06L8 9.06l2.72 2.72a.75.75 0 1 0 1.06-1.06L9.06 8l2.72-2.72a.75.75 0 0 0-1.06-1.06L8 6.94 5.28 4.22Z" />
    </svg>
  );
}

/** l7e=Vt(twn) @255058 —— 归档盒图标（24×24 描边 heroicon） */
export function ArchiveGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
      />
    </svg>
  );
}

/** Coe=Vt(awn) @255142 —— 取消归档回转箭头图标（24×24 描边 heroicon） */
export function UnarchiveGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3"
      />
    </svg>
  );
}

/** Use @272105 —— 重命名铅笔图标（20×20） */
export function RenameGlyph({ className }: { className?: string }) {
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

/** K5 @278637 状态点类名映射（GLn @278646；原版以 ?? "" 兜底） */
const STATUS_DOT_CLASSES: Record<string, string> = {
  running: K5.statusDotRunning ?? "",
  waiting: K5.statusDotWaiting ?? "",
  idle: K5.statusDotIdle ?? "",
  unread: K5.statusDotUnread ?? "",
  failed: K5.statusDotFailed ?? "",
};

/** ff @278653 —— 会话状态点 */
export function StatusDot({
  state,
  ring = false,
  title,
  className,
}: {
  state: string;
  ring?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <span
      className={`${K5.statusDot} ${STATUS_DOT_CLASSES[state] ?? ""}${ring ? ` ${K5.statusDotElsewhere}` : ""}${className ? ` ${className}` : ""}`}
      data-status-dot={state}
      title={title}
    />
  );
}

/* ── 浮层上下文菜单（SFt @306286-306601）──────────────────────────── */

const MENU_MARGIN = 8; // vf @306267

interface MenuHeadingGroup {
  heading?: string;
  entries: Array<{ item: SessionMenuEntry; index: number }>;
}

/** gFn @306255 —— 按 heading 聚合菜单条目 */
function groupByHeading(items: SessionMenuEntry[]): MenuHeadingGroup[] {
  const groups: MenuHeadingGroup[] = [];
  items.forEach((item, index) => {
    const last = groups.at(-1);
    if (item.heading !== undefined || last === undefined)
      groups.push({ heading: item.heading, entries: [{ item, index }] });
    else last.entries.push({ item, index });
  });
  return groups;
}

/** bFn @306268 —— 子菜单水平定位（右溢出回折） */
function clampSubmenuLeft(
  anchorRect: { left: number; right: number },
  submenuWidth: number,
  viewportWidth: number,
): number {
  const rightAligned = anchorRect.right - 2;
  if (rightAligned + submenuWidth <= viewportWidth - MENU_MARGIN)
    return rightAligned;
  const leftAligned = anchorRect.left - submenuWidth + 2;
  if (leftAligned >= MENU_MARGIN) return leftAligned;
  const maxWidth = Math.max(MENU_MARGIN, viewportWidth - submenuWidth - MENU_MARGIN);
  const leftShifted = anchorRect.right - maxWidth;
  return MENU_MARGIN + submenuWidth - anchorRect.left < leftShifted
    ? MENU_MARGIN
    : maxWidth;
}

/** vFn @306277 —— 主菜单水平定位（右溢出且带子菜单时预留给 chevron） */
function clampMenuLeft(
  x: number,
  menuWidth: number,
  viewportWidth: number,
  hasSubmenu: boolean,
): number {
  const clamped = Math.max(
    MENU_MARGIN,
    Math.min(x, viewportWidth - menuWidth - MENU_MARGIN),
  );
  if (!hasSubmenu) return clamped;
  const chevronWidth = menuWidth;
  const fitsRight = clamped + menuWidth - 2 + chevronWidth <= viewportWidth - MENU_MARGIN;
  const fitsLeft = clamped - chevronWidth + 2 >= MENU_MARGIN;
  if (fitsRight || fitsLeft) return clamped;
  return Math.max(MENU_MARGIN, viewportWidth - MENU_MARGIN - chevronWidth + 2 - menuWidth);
}

/** SFt @306286 —— 浮层上下文菜单（含子菜单、键盘导航、焦点还原） */
export function ContextFloatingMenu({
  items,
  x,
  y,
  onClose,
}: {
  items: SessionMenuEntry[];
  x: number;
  y: number;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement | null>(null); // 原 o = G(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]); // 原 r = G([])
  const reactId = nc(); // 原 s = nc()
  const previousFocusRef = useRef<HTMLElement | null>(null); // 原 a = G(null)
  const closedByWheelRef = useRef(false); // 原 l = G(!1)

  // 原 Z(…, []) —— 记录打开前焦点；卸载时若焦点落在 body 上则还原
  useEffect(
    () => (
      (previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null),
      () => {
        const active = document.activeElement;
        if (
          (active === null || active === document.body) &&
          document.hasFocus()
        )
          previousFocusRef.current?.focus({ preventScroll: closedByWheelRef.current });
      }
    ),
    [],
  );

  function moveFocus(delta: number): void {
    // 原 c @306306 —— 在（子菜单优先的）条目集合间循环移动焦点；
    // 焦点已离开菜单时先收起子菜单
    const active = document.activeElement;
    const submenuItems = submenuItemRefs.current.filter((ref) => ref !== null);
    const inSubmenu = submenuItems.some((ref) => ref === active);
    if (!inSubmenu) closeSubmenuRef.current(false);
    const targets = inSubmenu
      ? submenuItems
      : itemRefs.current.filter((ref) => ref !== null);
    if (targets.length === 0) return;
    const current = targets.findIndex((ref) => ref === active);
    const next =
      current === -1
        ? delta > 0
          ? 0
          : targets.length - 1
        : (current + delta + targets.length) % targets.length;
    targets[next]?.focus();
  }

  const [position, setPosition] = useState<{ left: number; top: number } | null>(
    null,
  ); // 原 [d, u] = B(null)

  // 原 ni(…, [t, n, e]) —— 主菜单定位（offsetWidth/Height 实测后重算）
  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!element) return;
    const { offsetWidth: width, offsetHeight: height } = element;
    const margin = MENU_MARGIN;
    setPosition({
      left: clampMenuLeft(
        x,
        width,
        window.innerWidth,
        items.some((item) => item.submenu !== undefined),
      ),
      top: Math.max(margin, Math.min(y, window.innerHeight - height - margin)),
    });
  }, [x, y, items]);

  const [openSubmenuIndex, setOpenSubmenuIndex] = useState<number | null>(null); // 原 [h, p] = B(null)
  const [submenuAnchor, setSubmenuAnchor] = useState<{
    left: number;
    right: number;
    top: number;
  } | null>(null); // 原 [f, g] = B(null)
  const [submenuPosition, setSubmenuPosition] = useState<{
    left: number;
    top: number;
  } | null>(null); // 原 [y, b] = B(null)
  const submenuItemRefs = useRef<Array<HTMLButtonElement | null>>([]); // 原 _ = G([])
  const submenuTriggerRef = useRef<HTMLButtonElement | null>(null); // 原 x = G(null)
  const submenuRef = useRef<HTMLDivElement | null>(null); // 原 w = G(null)
  const itemsRef = useRef(items); // 原 C = G(e)
  itemsRef.current = items;
  const openSubmenuRef = useRef<(index: number) => void>(() => {}); // 原 S = G(() => {})
  const closeSubmenuRef = useRef<(refocus: boolean) => void>(() => {}); // 原 E = G(() => {})
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null); // 原 I = G(null)

  function clearSubmenuCloseTimer(): void {
    // 原 L @306344
    if (closeTimeoutRef.current !== null) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  }

  function scheduleSubmenuClose(): void {
    // 原 R @306347 —— 150ms 后收起子菜单（setTimeout 第三/四参携带两个 ref）
    clearSubmenuCloseTimer();
    closeTimeoutRef.current = setTimeout(
      (timeoutRef, closeRef) => {
        timeoutRef.current = null;
        closeRef.current(false);
      },
      150,
      closeTimeoutRef,
      closeSubmenuRef,
    );
  }

  useEffect(clearSubmenuCloseTimer, []); // 原 Z(() => L, [])

  function openSubmenuAt(index: number): void {
    // 原 D @306359 —— 首行 L() 清掉挂起的收起计时器
    clearSubmenuCloseTimer();
    if (openSubmenuIndex !== index) {
      submenuItemRefs.current = [];
      const rect = itemRefs.current[index]?.getBoundingClientRect();
      if (rect)
        setSubmenuAnchor({ left: rect.left, right: rect.right, top: rect.top });
      else setSubmenuAnchor(null);
      setOpenSubmenuIndex(index);
    }
  }

  function closeSubmenu(refocus: boolean): void {
    // 原 V @306368
    if (openSubmenuIndex === null) return;
    setOpenSubmenuIndex(null);
    setSubmenuPosition(null);
    if (refocus) submenuTriggerRef.current?.focus();
  }
  openSubmenuRef.current = openSubmenuAt; // 原 S.current = D
  closeSubmenuRef.current = closeSubmenu; // 原 E.current = V

  const focusPendingRef = useRef(false); // 原 q = G(!1)
  useEffect(() => {
    // 原 Z @306374 —— 首次定位后把焦点交给第一个条目
    if (position !== null && !focusPendingRef.current) {
      focusPendingRef.current = true;
      itemRefs.current[0]?.focus();
    }
  }, [position]);

  useEffect(() => {
    // 原 Z @306377 —— 全局监听：外点关闭（左键吞点击）、键盘、失焦、滚轮
    function handleMouseDown(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        !submenuRef.current?.contains(event.target as Node)
      ) {
        if (event.button === 0) {
          const swallow = (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
          };
          document.addEventListener("click", swallow, { capture: true, once: true });
          document.addEventListener(
            "mouseup",
            () => {
              setTimeout(() => {
                document.removeEventListener("click", swallow, true);
              }, 0);
            },
            { capture: true, once: true },
          );
        }
        mm(event);
        onClose();
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        moveFocus(event.key === "ArrowDown" ? 1 : -1);
      } else if (event.key === "ArrowRight") {
        const index = itemRefs.current.findIndex(
          (ref) => ref === document.activeElement,
        );
        if (index !== -1 && itemsRef.current[index]?.submenu) {
          event.preventDefault();
          event.stopPropagation();
          openSubmenuRef.current(index);
          requestAnimationFrame(() => {
            submenuItemRefs.current[0]?.focus();
          });
        }
      } else if (event.key === "ArrowLeft") {
        const active = document.activeElement;
        if (
          submenuItemRefs.current.some((ref) => ref !== null && ref === active)
        ) {
          event.preventDefault();
          event.stopPropagation();
          closeSubmenuRef.current(true);
        }
      }
    }
    function handleBlur() {
      onClose();
    }
    function handleWheel(event: WheelEvent) {
      if (
        (event.deltaX === 0 && event.deltaY === 0) ||
        menuRef.current?.contains(event.target as Node) ||
        submenuRef.current?.contains(event.target as Node)
      )
        return;
      closedByWheelRef.current = true;
      onClose();
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("wheel", handleWheel, { capture: true, passive: true });
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("wheel", handleWheel, true);
    };
  }, [onClose]);

  const submenu =
    openSubmenuIndex !== null ? items[openSubmenuIndex]?.submenu : undefined; // 原 F @306449

  // 原 ni @306451 —— 子菜单定位（依赖 [h, f]）
  useLayoutEffect(() => {
    if (openSubmenuIndex === null || submenuAnchor === null) return;
    const element = submenuRef.current;
    if (!element) return;
    const margin = MENU_MARGIN;
    setSubmenuPosition({
      left: clampSubmenuLeft(submenuAnchor, element.offsetWidth, window.innerWidth),
      top: Math.max(
        margin,
        Math.min(
          submenuAnchor.top - 3,
          window.innerHeight - element.offsetHeight - margin,
        ),
      ),
    });
  }, [openSubmenuIndex, submenuAnchor]);

  return (
    <>
      <div
        ref={menuRef}
        className={l0.contextMenu}
        role="menu"
        onScroll={() => closeSubmenu(false)}
        style={{
          left: position?.left ?? x,
          top: position?.top ?? y,
          visibility: position ? "visible" : "hidden",
        }}
      >
        {groupByHeading(items).map((group) => {
          const first = group.entries[0];
          const buttons = group.entries.map(({ item, index }) => (
            <Fragment key={index}>
              {item.separatorBefore &&
                !(
                  group.heading !== undefined && index === first.index
                ) && <div className={l0.separator} />}
              <button
                ref={(ref) => {
                  itemRefs.current[index] = ref;
                  if (item.submenu && openSubmenuIndex === index)
                    submenuTriggerRef.current = ref;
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
                  if (item.submenu) openSubmenuAt(index);
                  else if (openSubmenuIndex !== null) scheduleSubmenuClose();
                }}
                onClick={() => {
                  if (item.submenu) {
                    openSubmenuAt(index);
                    requestAnimationFrame(() => {
                      submenuItemRefs.current[0]?.focus();
                    });
                    return;
                  }
                  item.onSelect?.();
                  if (!item.keepOpen) onClose();
                }}
              >
                {item.selected !== undefined && (
                  <span className={l0.menuItemCheck} aria-hidden="true">
                    {item.selected && <CheckGlyph className={l0.checkIcon} />}
                  </span>
                )}
                {item.label}
                {item.submenu && (
                  <span className={l0.submenuChevron}>›</span>
                )}
              </button>
            </Fragment>
          ));
          if (group.heading === undefined)
            return <Fragment key={first.index}>{buttons}</Fragment>;
          const headingId = `${reactId}-section-${first.index}`;
          return (
            <Fragment key={first.index}>
              {first.item.separatorBefore && <div className={l0.separator} />}
              <div role="group" aria-labelledby={headingId}>
                <div id={headingId} className={El.sectionHeader}>
                  {group.heading}
                </div>
                {buttons}
              </div>
            </Fragment>
          );
        })}
      </div>
      {submenu && submenuAnchor && (
        <div
          ref={submenuRef}
          className={l0.contextMenu}
          style={{
            left: submenuPosition?.left ?? MENU_MARGIN,
            top: submenuPosition?.top ?? submenuAnchor.top,
            visibility: submenuPosition ? "visible" : "hidden",
          }}
          role="menu"
          onMouseEnter={clearSubmenuCloseTimer}
        >
          {submenu.map((entry, index) => (
            <Fragment key={index}>
              {entry.separatorBefore && <div className={l0.separator} />}
              <button
                ref={(ref) => {
                  submenuItemRefs.current[index] = ref;
                }}
                className={l0.menuItem}
                role="menuitem"
                onClick={() => {
                  entry.onSelect?.();
                  onClose();
                }}
              >
                {entry.label}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </>
  );
}

/** kFt @306602 —— 会话右键菜单项（按选择大小/分组成员关系/未读/归档能力） */
export function buildSessionMenuItems(
  selectionKeys: string[],
  groups: SessionGroup[],
  actions: SessionMenuActions,
  options?: SessionMenuOptions,
): SessionMenuEntry[] {
  const items: SessionMenuEntry[] = [];
  if (selectionKeys.length === 1)
    items.push({
      label: options?.sessionIsOpen ? "Switch to session" : "Resume session",
      onSelect: actions.resumeSession,
    });
  items.push({
    label:
      selectionKeys.length > 1
        ? `New group from ${selectionKeys.length} sessions`
        : "New group from session",
    separatorBefore: items.length > 0,
    onSelect: actions.createGroupFromSelection,
  });
  const nonSupersetGroups = groups.filter(
    (group) =>
      !selectionKeys.every((key) => group.sessionIds.includes(key)),
  );
  if (nonSupersetGroups.length > 0)
    items.push({
      label: "Add to group",
      submenu: nonSupersetGroups.map((group) => ({
        label: group.name,
        onSelect: () => actions.moveSelectionToGroup(group.id),
      })),
    });
  if (
    selectionKeys.some((key) =>
      groups.some((group) => group.sessionIds.includes(key)),
    )
  )
    items.push({
      label: "Remove from group",
      separatorBefore: true,
      onSelect: actions.removeSelectionFromGroups,
    });
  if (actions.setSelectionUnread && options?.selectionIsUnread !== undefined) {
    const unread = !options.selectionIsUnread;
    const setUnread = actions.setSelectionUnread;
    items.push({
      label: unread ? "Mark as unread" : "Mark as read",
      separatorBefore: true,
      onSelect: () => setUnread(unread),
    });
  }
  if (actions.archiveSelection)
    items.push({
      label:
        selectionKeys.length > 1
          ? `Archive ${selectionKeys.length} sessions`
          : "Archive session",
      separatorBefore: true,
      onSelect: actions.archiveSelection,
    });
  return items;
}

/** EFt @306649 —— 归档会话右键菜单项 */
export function buildArchivedMenuItems(
  selectionKeys: string[],
  actions: {
    resumeSession: () => void;
    unarchiveSelection?: () => void;
  },
  options?: SessionMenuOptions,
): SessionMenuEntry[] {
  const items: SessionMenuEntry[] = [];
  if (selectionKeys.length === 1)
    items.push({
      label: options?.sessionIsOpen ? "Switch to session" : "Resume session",
      onSelect: actions.resumeSession,
    });
  if (actions.unarchiveSelection)
    items.push({
      label:
        selectionKeys.length > 1
          ? `Unarchive ${selectionKeys.length} sessions`
          : "Unarchive session",
      separatorBefore: items.length > 0,
      onSelect: actions.unarchiveSelection,
    });
  return items;
}

/** eAe @306665 —— 会话键（或 teleport 键）是否在集合内 */
export function sessionKeyOpen(
  sessionId: string | undefined,
  isRemote: boolean,
  teleportedFrom: string | null | undefined,
  keys: Set<string> | undefined,
): boolean {
  if (!keys) return false;
  const key = sessionKey(sessionId, isRemote);
  const teleportedKey =
    teleportedFrom !== undefined && teleportedFrom !== null
      ? sessionKey(teleportedFrom, true)
      : undefined;
  return (
    (key !== undefined && keys.has(key)) ||
    (teleportedKey !== undefined && keys.has(teleportedKey))
  );
}

/** IFt @306671 —— 行开态：waiting/running/unread/idle */
export function resolveOpenState(
  isOpen: boolean,
  busy: boolean,
  pendingInput: boolean,
  isUnread: boolean,
  elsewhereActivity: string | undefined,
): SessionRowOpenState | undefined {
  if (!isOpen && elsewhereActivity === undefined)
    return isUnread ? "unread" : undefined;
  const waiting = isOpen ? pendingInput : elsewhereActivity === "waiting";
  const running = isOpen ? busy : elsewhereActivity === "running";
  if (waiting) return "waiting";
  if (running) return "running";
  return isUnread ? "unread" : "idle";
}

/** LFt @306679 —— 行开态 aria 标题 */
export function openStateAriaTitle(
  openState: SessionRowOpenState,
  holder: string | undefined,
): string {
  if (openState === "unread") return "Unread";
  const base =
    holder === undefined
      ? "Open in a tab"
      : holder === "terminal"
        ? "Open in a terminal"
        : holder === "vscode"
          ? "Open in another VS Code window"
          : holder === "desktop"
            ? "Open in Claude Desktop"
            : "Open in another Claude process";
  return openState === "waiting"
    ? `${base} — awaiting input`
    : openState === "running"
      ? `${base} — running`
      : base;
}

const STATUS_LABELS: Record<SessionListStatus, string> = {
  // _Fn @306697
  needs_input: "Needs input",
  working: "Working",
  completed: "Completed",
};
/** yFn @306702 */
function statusLabel(status: SessionListStatus): string {
  return STATUS_LABELS[status];
}

/** tAe @306705 —— 开态+远端状态 → 过滤状态 */
export function resolveWorkingStatus(
  openState: SessionRowOpenState | undefined,
  remoteStatus: string | undefined,
): SessionListStatus {
  if (openState === "waiting" || remoteStatus === "requires_action")
    return "needs_input";
  if (openState === "running" || remoteStatus === "running") return "working";
  return "completed";
}

/** TFt @306710 —— 是否属于 “Active” */
export function openStateActive(
  openState: SessionRowOpenState | undefined,
  remoteStatus: string | undefined,
): boolean {
  return (
    openState === "unread" || resolveWorkingStatus(openState, remoteStatus) !== "completed"
  );
}

const TAB_STATE_LABELS: Record<SessionListTabState, string> = {
  // xFn @306713
  open: "Open",
  closed: "Closed",
};
/** wFn @306714 */
function tabStateLabel(tabState: SessionListTabState): string {
  return TAB_STATE_LABELS[tabState];
}

/** RFt @306717 —— isOpen → tabState */
export function tabStateOf(isOpen: boolean): SessionListTabState {
  return isOpen ? "open" : "closed";
}

const STATUS_HEADING = "Status"; // CFn @306720
const TABS_HEADING = "Tabs"; // SFn @306721

/** AFt @306722 —— 过滤判定 */
export function matchesListFilter(
  filter: SessionListFilter,
  openState: SessionRowOpenState | undefined,
  remoteStatus: string | undefined,
  isActiveSession: boolean,
  isOpen: boolean,
): boolean {
  if (
    filter.activeOnly &&
    (isActiveSession || openStateActive(openState, remoteStatus))
  )
    return true;
  if (filter.statuses.length === 0 && filter.tabStates.length === 0)
    return !filter.activeOnly;
  if (
    filter.statuses.length > 0 &&
    !filter.statuses.includes(resolveWorkingStatus(openState, remoteStatus))
  )
    return false;
  return (
    filter.tabStates.length === 0 ||
    filter.tabStates.includes(tabStateOf(isOpen))
  );
}

/** DFt @306728 —— 状态/tabState 计数 */
export function countActiveStates(
  infos: Array<{
    openState: SessionRowOpenState | undefined;
    remoteStatus: string | undefined;
    isOpen: boolean;
  }>,
): ActiveStateCounts {
  const counts: ActiveStateCounts = {
    active: 0,
    byStatus: { needs_input: 0, working: 0, completed: 0 },
    byTabState: { open: 0, closed: 0 },
  };
  for (const { openState, remoteStatus, isOpen } of infos) {
    counts.byStatus[resolveWorkingStatus(openState, remoteStatus)]++;
    counts.byTabState[tabStateOf(isOpen)]++;
    if (openStateActive(openState, remoteStatus)) counts.active++;
  }
  return counts;
}

/** NFt @306739 —— 状态过滤菜单（Status 段恒有；Tabs 段仅在提供 openSessionIds 时） */
export function buildStatusFilterMenu(
  counts: ActiveStateCounts,
  filter: SessionListFilter,
  onToggleStatus: (status: SessionListStatus) => void,
  onToggleTabState?: (tabState: SessionListTabState) => void,
): SessionMenuEntry[] {
  const hasTabSection = onToggleTabState !== undefined;
  const statusEntries = STATUS_VALUES.map((status, index) => ({
    ...(hasTabSection && index === 0 && { heading: STATUS_HEADING }),
    label: `${statusLabel(status)} · ${counts.byStatus[status]}`,
    selected: filter.statuses.includes(status),
    keepOpen: true,
    onSelect: () => onToggleStatus(status),
  }));
  if (!onToggleTabState) return statusEntries;
  const tabEntries = TAB_STATE_VALUES.map((tabState, index) => ({
    ...(index === 0 && { separatorBefore: true, heading: TABS_HEADING }),
    label: `${tabStateLabel(tabState)} · ${counts.byTabState[tabState]}`,
    selected: filter.tabStates.includes(tabState),
    keepOpen: true,
    onSelect: () => onToggleTabState(tabState),
  }));
  return [...statusEntries, ...tabEntries];
}

const SESSIONS_LIST_ID = "sessions-list"; // Lle @306816

/** MFt @306817 —— 行 DOM id：sessions-list-row-<sessionId|下标> */
export function sessionRowDomId(session: SessionListItem, index: number): string {
  return `${SESSIONS_LIST_ID}-row-${session.sessionId.value ?? index}`;
}

const SPINNER_INTERVAL_MS = 16; // EFn @306820
const SPINNER_TURN_MS = 1000; // IFn @306821

/** PFt @306822 —— 重连/加载 spinner（每 16ms 按耗时转 1s/圈） */
export function ReconnectSpinner() {
  const [rotation, setRotation] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => {
      const elapsed = performance.now() - start;
      setRotation((elapsed / SPINNER_TURN_MS) * 360);
    }, SPINNER_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <div
      className={Nn.reconnectSpinner}
      style={{ transform: `rotate(${rotation}deg)` }}
    />
  );
}

/** HA @308179 —— 会话显示名 */
export function sessionDisplayName(session: SessionListItem): string {
  return session.summary.value || "Untitled";
}

const SESSION_ROWS_MIME = "application/x-claude-code-session-rows"; // iAe @308182

/** oAe @308183 —— 拖放目标相等（组按 groupId，其余按 kind） */
export function dropTargetEquals(
  a: SessionDropTarget,
  b: SessionDropTarget,
): boolean {
  return a.kind === "group" && b.kind === "group"
    ? a.groupId === b.groupId
    : a.kind === b.kind;
}

/** TFn @308188 —— 拖影（临时 div 文本，setDragImage(-12,-12) 后卸载） */
function setDragImageText(
  dataTransfer: DataTransfer,
  text: string,
): void {
  const element = document.createElement("div");
  element.className = Nn.dragImage ?? "";
  element.textContent = text;
  document.body.appendChild(element);
  dataTransfer.setDragImage(element, -12, -12);
  setTimeout((el) => el.remove(), 0, element);
}

/** _f @308196 —— 是否归档 */
export function sessionIsArchived(session: SessionListItem): boolean {
  return session.archived.value;
}

/** OFt @308199 —— 搜索命中高亮（递归分段 <mark>） */
function highlightQuery(
  text: string,
  query: string,
): ReactNode {
  if (!query) return text;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const index = lowerText.indexOf(lowerQuery);
  if (index === -1) return text;
  const before = text.slice(0, index);
  const hit = text.slice(index, index + query.length);
  const after = text.slice(index + query.length);
  return (
    <>
      {before}
      <mark className={Nn.highlight}>{hit}</mark>
      {highlightQuery(after, query)}
    </>
  );
}

/** RFn @308216 —— 相对时间（now/m/h/d/mo/y） */
export function relativeTime(timestamp: number): string {
  const delta = Date.now() - timestamp;
  const seconds = Math.floor(delta / 1000);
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

/** LFn @307888-308082 —— 会话行（forwardRef button + 重命名内联编辑） */
export const SessionRow = Vt(function SessionRow(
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
    onPressStart,
    onStartRename,
    onFinishRename,
    onCancelRename,
    onArchive,
    onUnarchive,
    onOpenInNewWindow,
    currentCwd,
    openState,
    liveElsewhere,
  }: {
    session: SessionListItem;
    id: string;
    isActive: boolean;
    isHighlighted: boolean;
    isSelected: boolean;
    isRenaming: boolean;
    searchQuery: string;
    onClick?: (event: ReactMouseEvent<HTMLElement>) => void;
    onContextMenu?: (event: ReactMouseEvent<HTMLElement>) => void;
    onFocus?: () => void;
    onKeyDown?: (event: ReactKeyboardEvent<HTMLElement>) => void;
    onMouseMove?: () => void;
    draggable?: boolean;
    onDragStart?: (event: ReactDragEvent<HTMLElement>) => void;
    onDragEnd?: (event: ReactDragEvent<HTMLElement>) => void;
    onPressStart?: (event: ReactPointerEvent<HTMLElement>) => void;
    onStartRename?: (session: SessionListItem) => void;
    onFinishRename?: (session: SessionListItem, name: string) => void;
    onCancelRename?: () => void;
    onArchive?: (session: SessionListItem) => void;
    onUnarchive?: (session: SessionListItem) => void;
    onOpenInNewWindow?: (session: SessionListItem) => void;
    currentCwd?: string;
    openState: SessionRowOpenState | undefined;
    liveElsewhere: string | undefined;
  },
  ref: Ref<HTMLButtonElement>,
) {
  Dt();
  const nameRef = useRef<HTMLSpanElement | null>(null); // 原 R = G(null)
  const mountedRef = useRef(true); // 原 D = G(!0)

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  useEffect(() => {
    // 原 Z @307926 —— 进入重命名时聚焦并全选文本
    if (isRenaming && nameRef.current) {
      const element = nameRef.current;
      element.focus();
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }, [isRenaming]);

  function handleNameKeyDown(event: ReactKeyboardEvent<HTMLSpanElement>) {
    // 原 V @307936
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      nameRef.current?.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (nameRef.current) nameRef.current.textContent = sessionDisplayName(session);
      onCancelRename?.();
    }
  }

  function handleNameBlur() {
    // 原 q @307946
    if (isRenaming && mountedRef.current && nameRef.current)
      onFinishRename?.(session, nameRef.current.textContent || "");
  }

  const isEmptyConversation =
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
      onPointerDown={draggable ? onPressStart : undefined}
    >
      {openState && (
        <StatusDot
          state={openState}
          ring={liveElsewhere !== undefined && openState !== "unread"}
          title={openStateAriaTitle(openState, liveElsewhere)}
        />
      )}
      {isRenaming ? (
        <span
          key="edit"
          ref={nameRef}
          className={`${Nn.sessionName} ${Nn.sessionNameEditing}`}
          contentEditable
          suppressContentEditableWarning
          onKeyDown={handleNameKeyDown}
          onBlur={handleNameBlur}
          onClick={(event) => event.stopPropagation()}
        >
          {sessionDisplayName(session)}
        </span>
      ) : (
        <span key="view" className={Nn.sessionName}>
          {highlightQuery(sessionDisplayName(session), searchQuery)}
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
              event.stopPropagation();
              onOpenInNewWindow(session);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                onOpenInNewWindow(session);
              }
            }}
            title={`Open ${session.worktree.value.name} in new window`}
          >
            <span className={Nn.worktreePillName}>
              {session.worktree.value.name}
            </span>
            <ExternalWindowGlyph className={Nn.worktreePillIcon} />
          </span>
        )}
      <span className={Nn.sessionMeta}>
        <span className={Nn.sessionTime}>
          {relativeTime(session.lastModifiedTime.value)}
        </span>
        {!isRenaming &&
          !isEmptyConversation &&
          (onStartRename || onArchive || onUnarchive) && (
            <span className={Nn.sessionActions}>
              {onStartRename && session.sessionId.value && (
                <span
                  role="button"
                  tabIndex={0}
                  className={Nn.actionButton}
                  onClick={(event) => {
                    event.stopPropagation();
                    onStartRename(session);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      onStartRename(session);
                    }
                  }}
                  title="Rename session"
                >
                  <RenameGlyph className={Nn.actionIcon} />
                </span>
              )}
              {onArchive && (
                <span
                  role="button"
                  tabIndex={0}
                  className={Nn.actionButton}
                  onClick={(event) => {
                    event.stopPropagation();
                    onArchive(session);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      onArchive(session);
                    }
                  }}
                  title="Archive session"
                >
                  <ArchiveGlyph className={Nn.actionIcon} />
                </span>
              )}
              {onUnarchive && (
                <span
                  role="button"
                  tabIndex={0}
                  className={Nn.actionButton}
                  onClick={(event) => {
                    event.stopPropagation();
                    onUnarchive(session);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      onUnarchive(session);
                    }
                  }}
                  title="Unarchive session"
                >
                  <UnarchiveGlyph className={Nn.actionIcon} />
                </span>
              )}
            </span>
          )}
      </span>
    </button>
  );
});

/** nAe @308083-308178 —— 组头（折叠、重命名、拖放目标、右侧动作） */
export function GroupHeader({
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
}: {
  name: string;
  collapsed: boolean;
  count: number;
  isRenaming?: boolean;
  isDropTarget?: boolean;
  onToggleCollapsed?: () => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLElement>) => void;
  onFinishRename?: (name: string) => void;
  onCancelRename?: () => void;
  onDragOver?: (event: ReactDragEvent<HTMLElement>) => void;
  onDragLeave?: (event: ReactDragEvent<HTMLElement>) => void;
  onDrop?: (event: ReactDragEvent<HTMLElement>) => void;
  action?: GroupHeaderAction;
}) {
  const nameRef = useRef<HTMLSpanElement | null>(null); // 原 p = G(null)
  const mountedRef = useRef(true); // 原 f = G(!0)

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  useEffect(() => {
    // 原 Z @308106 —— 进入重命名时聚焦并全选文本
    if (isRenaming && nameRef.current) {
      const element = nameRef.current;
      element.focus();
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }, [isRenaming]);

  function handleNameKeyDown(event: ReactKeyboardEvent<HTMLSpanElement>) {
    // 原 g @308116
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      nameRef.current?.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (nameRef.current) nameRef.current.textContent = name;
      onCancelRename?.();
    }
  }

  function handleNameBlur() {
    // 原 y @308126
    if (isRenaming && mountedRef.current && nameRef.current)
      onFinishRename?.(nameRef.current.textContent || "");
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
        isRenaming ? undefined : (event) => activateOnSpaceEnter(event, onToggleCollapsed)
      }
      title={!onToggleCollapsed ? name : collapsed ? `Expand ${name}` : `Collapse ${name}`}
    >
      <GroupChevronGlyph
        className={`${Nn.groupChevron} ${collapsed ? "" : Nn.groupChevronExpanded}`}
      />
      {isRenaming ? (
        <span
          key="edit"
          ref={nameRef}
          className={`${Nn.groupName} ${Nn.groupNameEditing}`}
          contentEditable
          suppressContentEditableWarning
          onKeyDown={handleNameKeyDown}
          onBlur={handleNameBlur}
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
              event.stopPropagation();
              action.onSelect();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                action.onSelect();
              }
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

/* ── SessionList 本体（Tle @306839-307887）────────────────────────── */

/** 菜单弹层状态（Mt）：状态过滤菜单 或 条目菜单 */
interface StatusFilterMenuState {
  source: "statusFilter";
  x: number;
  y: number;
}
interface ItemsMenuState {
  source?: undefined;
  x: number;
  y: number;
  items: SessionMenuEntry[];
}
type SessionListMenuState = StatusFilterMenuState | ItemsMenuState;

/** 拖移载荷（c0.current） */
interface DragPayload {
  nonce: string;
  keys: string[];
  sourceKey: string;
}

export interface SessionListProps {
  localSessions: SessionListItem[];
  localSessionsLoaded: boolean;
  remoteSessions: SessionListItem[];
  remoteConnected: boolean;
  remoteReconnecting: boolean;
  remoteSessionsLoaded: boolean;
  onReconnectRemote: () => void;
  activeSession?: SessionListItem | null;
  onSessionClick: (
    session: SessionListItem,
    openState: SessionRowOpenState | undefined,
  ) => void;
  onRenameSession?: (sessionId: string, name: string) => void;
  onArchiveSession?: (session: SessionListItem) => void;
  onUnarchiveSession?: (session: SessionListItem) => void;
  onUnarchiveSessions?: (sessions: SessionListItem[]) => void;
  onOpenInNewWindow?: (session: SessionListItem) => void;
  currentCwd?: string;
  authMethod?: string;
  onRemoteTabShown?: (shown: boolean) => void;
  onRefresh?: () => void;
  autoFocusSearch?: boolean;
  ambientFocusAllowed?: () => boolean;
  isSessionListOnly?: boolean;
  onOpenURL?: (url: string) => void;
  sessionGroups?: SessionGroup[];
  onUpdateSessionGroups?: (groups: SessionGroup[]) => void;
  sectionCollapseState?: SectionCollapseState;
  onUpdateSectionCollapseState?: (state: Partial<SectionCollapseState>) => void;
  listFilter?: SessionListFilter;
  onUpdateListFilter?: (filter: SessionListFilter) => void;
  openSessionIds?: string[];
  unreadSessionKeys?: string[];
  liveElsewhereSessions?: LiveElsewhereSession[];
  onSetSessionUnread?: (keys: string[], unread: boolean) => void;
  onNewSessionInGroup?: (groupId: string) => void;
}

/** JLt @274720 —— 延迟执行（带许可判定），返回取消函数 */
function deferWithPermission(
  run: () => void,
  delayMs: number,
  allowed: () => boolean,
): () => void {
  // 原 xW @274715：t() 为假时取消
  const timer = setTimeout(
    (run2, allowed2) => {
      if (!allowed2()) return false;
      run2();
      return true;
    },
    delayMs,
    run,
    allowed,
  );
  return () => clearTimeout(timer);
}

export function SessionList({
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
  onUnarchiveSessions,
  onOpenInNewWindow,
  currentCwd,
  authMethod,
  onRemoteTabShown,
  onRefresh,
  autoFocusSearch,
  ambientFocusAllowed,
  isSessionListOnly,
  onOpenURL,
  sessionGroups,
  onUpdateSessionGroups,
  sectionCollapseState,
  onUpdateSectionCollapseState,
  listFilter,
  onUpdateListFilter,
  openSessionIds,
  unreadSessionKeys,
  liveElsewhereSessions,
  onSetSessionUnread,
  onNewSessionInGroup,
}: SessionListProps) {
  Dt();
  const isClaudeAi = authMethod === "claudeai"; // 原 te
  const [tabState, setTabState] = useState<"local" | "remote">("local"); // 原 [pe, X] = B("local")
  const activeTab = isClaudeAi ? tabState : "local"; // 原 O
  const [highlightIndex, setHighlightIndex] = useState(0); // 原 [Q, de] = B(0)
  const [focusModel] = useState(() => new SessionFocusModel()); // 原 [U] = B(() => new QRe())
  const [scrollTargetIndex, setScrollTargetIndex] = useState<number | null>(null); // 原 [We, Ue] = B(null)
  const [searchQuery, setSearchQuery] = useState(""); // 原 [Be, De] = B("")
  const [localFilter, setLocalFilter] = useState<SessionListFilter>(DEFAULT_LIST_FILTER); // 原 [tt, at] = B(rv)
  const filter = listFilter ?? localFilter; // 原 je
  const setFilter: (filter: SessionListFilter) => void =
    onUpdateListFilter ?? setLocalFilter; // 原 mt
  const filterCustomized = filterIsCustomized(filter); // 原 wt
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null); // 原 [Ot, Cn] = B(null)
  const rowRefs = useRef(new Map<number, HTMLButtonElement>()); // 原 si = G(new Map())
  const rootRef = useRef<HTMLDivElement | null>(null); // 原 yi = G(null)
  const inputRef = useRef<HTMLInputElement | null>(null); // 原 $n = G(null)
  const searchBoxRef = useRef<HTMLDivElement | null>(null); // 原 ji = G(null)
  const sessionListOnly = isSessionListOnly === true; // 原 io
  const [searchExpanded, setSearchExpanded] = useState(false); // 原 [Re, Tn] = B(!1)
  const searchVisible = !sessionListOnly || searchExpanded || searchQuery !== ""; // 原 ei
  const [focusSearchCounter, setFocusSearchCounter] = useState(0); // 原 [pi, Pn] = B(0)

  useEffect(() => {
    // 原 Z @306895 —— 计数器变化时聚焦输入框并把光标移到末尾
    if (focusSearchCounter === 0) return;
    const input = inputRef.current;
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }, [focusSearchCounter]);

  const [keyboardNav, setKeyboardNav] = useState(false); // 原 [yt, we] = B(!1)
  const openSearch = useCallback(
    (queryChar?: string) => {
      // 原 pt @306902 —— 可带一个字符打开搜索
      if (queryChar) {
        setSearchQuery((query) => query + queryChar);
        setKeyboardNav(true);
      }
      setSearchExpanded(true);
      setFocusSearchCounter((count) => count + 1);
    },
    [],
  );
  const pointerDownRef = useRef(false); // 原 Xt = G(!1)
  const pointerUpPendingRef = useRef(false); // 原 Rn = G(!1)
  const maybeCollapseSearch = useCallback(() => {
    // 原 zn @306908 —— 空查询且焦点不在搜索框时收起
    const input = inputRef.current;
    if (
      input !== null &&
      input.value === "" &&
      searchBoxRef.current?.contains(document.activeElement) !== true
    )
      setSearchExpanded(false);
  }, []);

  useEffect(() => {
    // 原 Z @306917 —— session-list-only 模式下跟踪指针按下/抬起
    if (!sessionListOnly) return;
    const onPointerDown = () => {
      pointerDownRef.current = true;
    };
    const onPointerUp = () => {
      pointerDownRef.current = false;
      if (pointerUpPendingRef.current) {
        pointerUpPendingRef.current = false;
        setTimeout(maybeCollapseSearch, 0);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointercancel", onPointerUp, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("pointercancel", onPointerUp, true);
    };
  }, [sessionListOnly, maybeCollapseSearch]);

  const closeSearch = useCallback(() => {
    // 原 Ei @306937 —— 清空并收起搜索，焦点若在搜索框则回到列表根
    const focusInside =
      searchBoxRef.current?.contains(document.activeElement) === true;
    setSearchQuery("");
    setSearchExpanded(false);
    if (focusInside) rootRef.current?.focus({ preventScroll: true });
  }, []);

  const statusFilterButtonRef = useRef<HTMLButtonElement | null>(null); // 原 Gr = G(null)

  const startRename = useCallback((session: SessionListItem) => {
    // 原 gs @306942
    const sessionId = session.sessionId.value;
    if (sessionId) setRenamingSessionId(sessionId);
  }, []);

  const finishRename = useCallback(
    (session: SessionListItem, name: string) => {
      // 原 jo @306946
      setRenamingSessionId(null);
      const trimmed = name.trim();
      if (!trimmed || trimmed === sessionDisplayName(session)) return;
      const sessionId = session.sessionId.value;
      if (sessionId && onRenameSession) onRenameSession(sessionId, trimmed);
    },
    [onRenameSession],
  );

  const cancelRename = useCallback(() => {
    // 原 Wr @306956
    setRenamingSessionId(null);
  }, []);

  const sessions =
    activeTab === "local" ? localSessions : remoteSessions; // 原 wo
  const groupingEnabled =
    sessionGroups !== undefined && onUpdateSessionGroups !== undefined; // 原 oo
  const [localSectionState, setLocalSectionState] =
    useState<SectionCollapseState>(DEFAULT_SECTION_STATE); // 原 [Yn, ls] = B(Ok)
  const [sectionPatch, setSectionPatch] = useState<Partial<SectionCollapseState>>({}); // 原 [$s, Uu] = B({})
  const sectionState =
    sectionCollapseState
      ? mergedSectionStateOrSame(sectionCollapseState, sectionPatch) ??
        sectionCollapseState
      : localSectionState; // 原 Gn

  function updateSectionState(patch: Partial<SectionCollapseState>): void {
    // 原 qo @306964 —— 受控直传；否则写本地补丁+全量
    if (sectionCollapseState && onUpdateSectionCollapseState) {
      onUpdateSectionCollapseState(patch);
    } else {
      if (onUpdateSectionCollapseState)
        setSectionPatch((existing) => ({ ...existing, ...patch }));
      setLocalSectionState((state) => ({ ...state, ...patch }));
    }
  }

  useEffect(() => {
    // 原 Z @306971 —— 本地补丁有实际变化时上抛并清空
    if (!sectionCollapseState || !onUpdateSectionCollapseState) return;
    if (mergedSectionStateOrSame(sectionCollapseState, sectionPatch))
      onUpdateSectionCollapseState(sectionPatch);
    if (Object.keys(sectionPatch).length > 0) setSectionPatch({});
  }, [sectionCollapseState, onUpdateSectionCollapseState, sectionPatch]);

  const sessionKeyOf = useCallback(
    (session: SessionListItem): string | undefined => {
      // 原 _r @306976 —— 会话键 + 分组 teleport 键解析
      const key = sessionKey(session.sessionId.value, session.isRemote.value);
      if (!sessionGroups) return key;
      return resolveTeleportedKey(
        sessionGroups,
        key,
        session.teleportedFromSessionId.value,
      );
    },
    [sessionGroups],
  );

  const openSessionKeySet = useMemo(
    () => (openSessionIds ? new Set(openSessionIds) : undefined),
    [openSessionIds],
  ); // 原 Ko
  const unreadSessionKeySet = useMemo(
    () => (unreadSessionKeys ? new Set(unreadSessionKeys) : undefined),
    [unreadSessionKeys],
  ); // 原 Ur
  const liveElsewhereMap = useMemo(
    () =>
      liveElsewhereSessions
        ? new Map(liveElsewhereSessions.map((entry) => [entry.sessionId, entry]))
        : undefined,
    [liveElsewhereSessions],
  ); // 原 ee

  const isOpenInSet = useCallback(
    (session: SessionListItem, keys: Set<string> | undefined) =>
      sessionKeyOpen(
        session.sessionId.value,
        session.isRemote.value,
        session.teleportedFromSessionId.value,
        keys,
      ),
    [],
  ); // 原 ne

  const liveElsewhereOf = useCallback(
    (session: SessionListItem) => {
      // 原 ce @307000 —— 非 remote 且未在别处打开时返回条目
      if (!liveElsewhereMap || session.isRemote.value) return;
      const sessionId = session.sessionId.value;
      if (!sessionId) return;
      if (isOpenInSet(session, openSessionKeySet)) return;
      return liveElsewhereMap.get(sessionId);
    },
    [liveElsewhereMap, openSessionKeySet, isOpenInSet],
  );

  const isOpenElsewhere = useCallback(
    (session: SessionListItem) => {
      // 原 fe @307010
      if (!openSessionKeySet) return;
      return isOpenInSet(session, openSessionKeySet) || liveElsewhereOf(session) !== undefined;
    },
    [openSessionKeySet, isOpenInSet, liveElsewhereOf],
  );

  const isOpenLocal = useCallback(
    (session: SessionListItem) =>
      // 原 xe @307017
      sessionKeyOpen(
        session.sessionId.value,
        session.isRemote.value,
        undefined,
        openSessionKeySet,
      ),
    [openSessionKeySet],
  );

  const openStateOf = useCallback(
    (session: SessionListItem) => {
      // 原 Je @307021
      if (!openSessionKeySet && !unreadSessionKeySet && !liveElsewhereMap) return;
      return resolveOpenState(
        isOpenInSet(session, openSessionKeySet),
        session.busy.value,
        session.pendingInput.value,
        isOpenInSet(session, unreadSessionKeySet),
        liveElsewhereOf(session)?.activity,
      );
    },
    [openSessionKeySet, unreadSessionKeySet, liveElsewhereMap, isOpenInSet, liveElsewhereOf],
  );

  const rowInfoOf = useCallback(
    (session: SessionListItem) => ({
      // 原 qe @307034
      openState: openStateOf(session),
      remoteStatus: session.isRemote.value ? session.remoteStatus.value : undefined,
      isOpen: isOpenElsewhere(session) === true,
    }),
    [openStateOf, isOpenElsewhere],
  );

  const lowerQuery = searchQuery.toLowerCase(); // 原 Ut
  const searchedSessions = searchQuery
    ? sessions.filter(
        (session) =>
          sessionDisplayName(session).toLowerCase().includes(lowerQuery) ||
          (session.gitBranch.value?.toLowerCase().includes(lowerQuery) ?? false),
      )
    : sessions; // 原 sn
  const unarchivedSessions = sessions.filter(
    (session) => !sessionIsArchived(session),
  ); // 原 On
  const filteredSessions = !filterCustomized
    ? searchedSessions
    : searchedSessions.filter((session) => {
        // 原 xi @307051 —— 重命名目标始终保留
        if (session.sessionId.value === renamingSessionId) return true;
        if (sessionIsArchived(session)) return false;
        const { openState, remoteStatus, isOpen } = rowInfoOf(session);
        return matchesListFilter(filter, openState, remoteStatus, session === activeSession, isOpen);
      });

  const openFirstSessions = useMemo(() => {
    // 原 bo @307059 —— 有 openSessionIds 时把打开的排到前面
    if (!openSessionKeySet) return filteredSessions;
    return partitionOpenFirst(filteredSessions, (session) => isOpenElsewhere(session) === true);
  }, [filteredSessions, openSessionKeySet, isOpenElsewhere]);

  const [selection, setSelection] = useState<Set<string>>(() => new Set()); // 原 [Xi, fi]
  const [selectionAnchor, setSelectionAnchor] = useState<string | null>(null); // 原 [bs, Ds]

  useEffect(() => {
    // 原 Z @307065 —— 标签/搜索/过滤变化：清选择；未在重命名时重置焦点锚
    setSelection(new Set());
    setSelectionAnchor(null);
    if (renamingGroupRef.current === null) {
      focusModel.reset();
      setHighlightIndex(0);
      setScrollTargetIndex(0);
    }
  }, [activeTab, searchQuery, filter, focusModel]);

  const sessionGroupsRef = useRef(sessionGroups); // 原 Ca = G(S)
  sessionGroupsRef.current = sessionGroups;
  const renamingGroupRef = useRef<string | null>(null); // 原 js = G(null)
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null); // 原 [_n, Ce] = B(null)
  renamingGroupRef.current = renamingGroupId;
  const [menuState, setMenuState] = useState<SessionListMenuState | null>(null); // 原 [Mt, yn] = B(null)
  const groupingActive = groupingEnabled && searchQuery === ""; // 原 Qi
  const grouped = groupSessions(
    groupingActive ? sessionGroups ?? [] : [],
    openFirstSessions,
    sessionKeyOf,
    sessionIsArchived,
  ); // 原 fr
  const displayGroups =
    groupingActive && filterCustomized
      ? pruneGroupedForFilter(grouped, unarchivedSessions, sessionKeyOf, renamingGroupId)
      : grouped; // 原 Go
  const noMatches =
    filteredSessions.length === 0 && (searchQuery !== "" || filterCustomized); // 原 qs
  const staleGroupRename =
    renamingGroupId !== null &&
    (noMatches ||
      (groupingActive &&
        !displayGroups.grouped.some(({ group }) => group.id === renamingGroupId))); // 原 Ks

  useEffect(() => {
    // 原 Z @307082 —— 重命名目标组失效时退出重命名
    if (renamingGroupId === null) return;
    if (
      !((activeTab === "remote" ? remoteConnected : localSessionsLoaded) && sessions.length > 0) ||
      staleGroupRename ||
      !sessionGroups?.some((group) => group.id === renamingGroupId)
    )
      setRenamingGroupId(null);
  }, [renamingGroupId, staleGroupRename, sessionGroups, activeTab, remoteConnected, localSessionsLoaded, sessions.length]);

  const showUngroupedSection =
    groupingActive &&
    (grouped.grouped.length > 0 || sessions.some(sessionIsArchived)); // 原 Sa
  const ungroupedCollapsed = showUngroupedSection && sectionState.ungroupedCollapsed; // 原 Lr
  const archivedCollapsed = searchQuery === "" && sectionState.archivedCollapsed; // 原 Ac
  const visibleList: SessionListItem[] = [
    // 原 Gs @307094
    ...displayGroups.grouped.flatMap(({ group, items }) =>
      group.collapsed ? [] : items,
    ),
    ...(ungroupedCollapsed ? [] : displayGroups.ungrouped),
    ...(archivedCollapsed ? [] : displayGroups.archived),
  ];

  function keysOf(list: SessionListItem[]): string[] {
    // 原 lu @307101
    return list.map(sessionKeyOf).filter((key) => key !== undefined);
  }

  const visibleLiveKeys = keysOf(
    visibleList.filter((session) => !sessionIsArchived(session)),
  ); // 原 Od
  const visibleArchivedKeys = keysOf(visibleList.filter(sessionIsArchived)); // 原 od
  const { liveOnly, archivedOnly } = splitLiveArchived(
    sessions,
    sessionKeyOf,
    sessionIsArchived,
  ); // 原 UHe
  const renamingSessionVisible =
    renamingSessionId !== null &&
    (activeTab === "remote" ? remoteConnected : localSessionsLoaded) &&
    sessions.length > 0 &&
    visibleList.some((session) => session.sessionId.value === renamingSessionId); // 原 ec

  useEffect(() => {
    // 原 Z @307112 —— 重命名目标行失效时退出重命名
    if (renamingSessionId !== null && !renamingSessionVisible)
      setRenamingSessionId(null);
  }, [renamingSessionId, renamingSessionVisible]);

  const refreshRef = useRef(onRefresh); // 原 vm = G(b)
  refreshRef.current = onRefresh;
  useEffect(() => {
    refreshRef.current?.();
  }, []); // 原 Z @307117

  const remoteTabShownRef = useRef(onRemoteTabShown); // 原 _p = G(y)
  remoteTabShownRef.current = onRemoteTabShown;
  const onRemoteTab = activeTab === "remote"; // 原 yp
  useEffect(
    () => (
      remoteTabShownRef.current?.(onRemoteTab), () => remoteTabShownRef.current?.(false)
    ),
    [onRemoteTab],
  ); // 原 Z @307123

  useEffect(() => {
    // 原 Z @307124 —— 活动会话切换时同步标签
    if (activeSession) {
      const isRemote = activeSession.isRemote.value;
      setTabState(isRemote ? "remote" : "local");
    }
  }, [activeSession]);

  const focusList = useCallback(() => {
    // 原 xp @307130
    (inputRef.current ?? rootRef.current)?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    // 原 Z @307133 —— autoFocusSearch 延迟聚焦（ambientFocusAllowed 许可）
    if (autoFocusSearch)
      return deferWithPermission(focusList, 0, ambientFocusAllowed ?? (() => true));
  }, [autoFocusSearch, ambientFocusAllowed, focusList]);

  useEffect(() => {
    // 原 Z @307136 —— ambient 模式下窗口重新聚焦且无活动焦点时回到列表
    if (!autoFocusSearch || !isSessionListOnly) return;
    const refocusIfIdle = () => {
      if (!document.activeElement || document.activeElement === document.body)
        focusList();
    };
    const onWindowFocus = () => {
      setTimeout(refocusIfIdle, 0);
    };
    window.addEventListener("focus", onWindowFocus);
    return () => window.removeEventListener("focus", onWindowFocus);
  }, [autoFocusSearch, isSessionListOnly, focusList]);

  useEffect(() => {
    // 原 Z @307153 —— 首次把键盘锚放到活动会话上并滚入视野
    if (renamingGroupRef.current !== null) return;
    const index = visibleList.findIndex((session) => session === activeSession);
    if (index < 0 || activeSession === null) return;
    focusModel.anchor(activeSession!); // index>=0 即 activeSession 在列表内（原版运行时保证）
    setHighlightIndex(index);
    setScrollTargetIndex(index);
    setTimeout(() => {
      rowRefs.current.get(index)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }, 0);
  }, [activeTab, searchedSessions.length, filter, activeSession, focusModel]);

  useEffect(() => {
    // 原 Z @307166 —— 键盘滚动目标变化时滚入视野
    if (scrollTargetIndex !== null)
      rowRefs.current
        .get(scrollTargetIndex)
        ?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [scrollTargetIndex]);

  const listSignature = visibleList
    .map((session) => session.sessionId.value ?? "")
    .join("\n"); // 原 qb @307172

  useEffect(() => {
    // 原 Z @307174 —— 列表重排时找回键盘焦点下标
    const remapped = focusModel.remap(visibleList, highlightIndex);
    if (remapped !== undefined) setHighlightIndex(remapped);
  }, [listSignature, focusModel]);

  useEffect(() => {
    focusModel.record(visibleList, highlightIndex);
  }); // 原 Z @307178 —— 每次渲染记录

  const moveHighlight = (delta: number) => {
    // 原 wp @307181
    const nextIndex = Math.min(
      Math.max(highlightIndex + delta, 0),
      visibleList.length - 1,
    );
    setKeyboardNav(true);
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.closest(`button[id^="${SESSIONS_LIST_ID}-row-"]`) !== null
    )
      rowRefs.current.get(nextIndex)?.focus({ preventScroll: true });
    setHighlightIndex(nextIndex);
    setScrollTargetIndex(nextIndex);
  };

  const focusedSession =
    (activeTab === "remote" ? remoteConnected : localSessionsLoaded)
      ? visibleList[highlightIndex]
      : undefined; // 原 rd
  const ariaActiveDescendant =
    focusedSession === undefined ? undefined : sessionRowDomId(focusedSession, highlightIndex); // 原 yf

  function clearSelection(): void {
    // 原 Vu @307194
    setSelection(new Set());
    setSelectionAnchor(null);
  }

  function applyDrop(target: SessionDropTarget, keys: string[]): void {
    // 原 _m @307197
    const groups = sessionGroupsRef.current;
    if (!groups || !onUpdateSessionGroups) return;
    const next = applySessionDrop(groups, target, keys);
    if (next !== groups) onUpdateSessionGroups(next);
    clearSelection();
  }

  const dragPayloadRef = useRef<DragPayload | null>(null); // 原 c0 = G(null)
  const [dropTargetHighlight, setDropTargetHighlight] =
    useState<SessionDropTarget | null>(null); // 原 [Dg, d0] = B(null)

  /* 点击意图救援（项目主动偏离 1:1，2026-11-29）：pointerdown 记起点，
     dragend 时若按下→释放位移 < 8px，说明用户其实想点击却被 HTML5 拖拽
     吞掉 click（原版固有行为），此时手动补发一次行点击。真实重排拖拽位移
     远大于阈值，完全不受影响。 */
  const dragPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  function onSessionRowPressStart(event: ReactPointerEvent<HTMLElement>): void {
    if (event.button !== 0) return; // 只认主键，右键交 contextMenu
    dragPressOriginRef.current = { x: event.clientX, y: event.clientY };
  }

  function onSessionRowDragEnd(
    event: ReactDragEvent<HTMLElement>,
    session: SessionListItem,
  ): void {
    const origin = dragPressOriginRef.current;
    dragPressOriginRef.current = null;
    clearDrag(); // 原 onDragEnd 的唯一动作，先照做
    // 能走到这里说明该行本就 draggable（有 key、未归档、未在重命名），
    // 无需重复守卫；只需判定位移是否为点击意图。
    if (isClickIntentDrag(origin, { x: event.clientX, y: event.clientY }))
      handleRowActivate(event, session); // 补发被吞的那次点击
  }

  function clearDrag(): void {
    // 原 $u @307206
    dragPayloadRef.current = null;
    setDropTargetHighlight(null);
  }

  useEffect(() => {
    // 原 Z @307209 —— 源行不在可见列表时结束拖移（每次渲染检查）
    const payload = dragPayloadRef.current;
    if (payload && !visibleLiveKeys.includes(payload.sourceKey)) clearDrag();
  });

  function handleDragStart(
    event: ReactDragEvent<HTMLElement>,
    session: SessionListItem,
  ): void {
    // 原 ym @307213
    const key = sessionKeyOf(session);
    if (!groupingActive || !key || sessionIsArchived(session)) {
      event.preventDefault();
      return;
    }
    const keys = gatherSelectionKeys(selection, visibleLiveKeys, key);
    if (!selection.has(key)) {
      setSelection(new Set([key]));
      setSelectionAnchor(key);
    }
    const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    event.dataTransfer.setData(SESSION_ROWS_MIME, nonce);
    event.dataTransfer.effectAllowed = "move";
    setDragImageText(
      event.dataTransfer,
      keys.length === 1 ? sessionDisplayName(session) : `${keys.length} sessions`,
    );
    dragPayloadRef.current = { nonce, keys, sourceKey: key };
  }

  function draggingKeys(event: { dataTransfer: DataTransfer }): string[] | null {
    // 原 ik @307227
    const payload = dragPayloadRef.current;
    if (!payload || !event.dataTransfer.types.includes(SESSION_ROWS_MIME))
      return null;
    return payload.keys;
  }

  function validDropKeys(
    event: { dataTransfer: DataTransfer },
    target: SessionDropTarget,
  ): string[] | null {
    // 原 xm @307232
    const keys = draggingKeys(event);
    const groups = sessionGroupsRef.current;
    if (!keys || !groups || applySessionDrop(groups, target, keys) === groups)
      return null;
    return keys;
  }

  function handleDragOver(event: ReactDragEvent<HTMLElement>, target: SessionDropTarget): void {
    // 原 He @307238
    if (!validDropKeys(event, target)) {
      setDropTargetHighlight((current) =>
        current && dropTargetEquals(current, target) ? null : current,
      );
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTargetHighlight((current) =>
      current && dropTargetEquals(current, target) ? current : target,
    );
  }

  function handleDragLeave(event: ReactDragEvent<HTMLElement>, target: SessionDropTarget): void {
    // 原 $t @307247 —— 离开元素矩形才算离开
    const rect = event.currentTarget.getBoundingClientRect();
    if (
      event.clientX >= rect.left &&
      event.clientX < rect.right &&
      event.clientY >= rect.top &&
      event.clientY < rect.bottom
    )
      return;
    setDropTargetHighlight((current) =>
      current && dropTargetEquals(current, target) ? null : current,
    );
  }

  function handleDrop(event: ReactDragEvent<HTMLElement>, target: SessionDropTarget): void {
    // 原 ie @307258
    const payload = dragPayloadRef.current;
    const keys = validDropKeys(event, target);
    if (
      !payload ||
      !keys ||
      event.dataTransfer.getData(SESSION_ROWS_MIME) !== payload.nonce
    ) {
      clearDrag();
      return;
    }
    event.preventDefault();
    clearDrag();
    applyDrop(target, keys);
  }

  function handleRowActivate(
    event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>,
    session: SessionListItem,
  ): void {
    // 原 Ne @307267 —— 修饰键多选/范围选择，否则单击
    const key = sessionKeyOf(session);
    if (
      groupingEnabled &&
      key &&
      (event.metaKey || event.ctrlKey || event.shiftKey)
    ) {
      event.preventDefault();
      const archived = sessionIsArchived(session);
      const result = selectionFromEvent(
        archived ? visibleArchivedKeys : visibleLiveKeys,
        archived ? liveOnly : archivedOnly,
        selection,
        selectionAnchor,
        key,
        event.metaKey || event.ctrlKey ? "toggle" : "range",
      );
      setSelection(result.selected);
      setSelectionAnchor(result.anchorKey);
      return;
    }
    if (selection.size > 0) setSelection(new Set());
    setSelectionAnchor(key ?? null);
    onSessionClick(session, openStateOf(session));
  }

  function collapseMeasure(element: HTMLElement): number {
    // 原 ft @307286 —— session-list-only 下收起搜索框并测量行位移
    if (!sessionListOnly || !searchExpanded || searchQuery !== "") return 0;
    const before = element.getBoundingClientRect().top;
    return (
      (_0(() => setSearchExpanded(false)),
      element.getBoundingClientRect().top - before)
    );
  }

  function menuPosition(
    event: ReactMouseEvent<HTMLElement>,
  ): { x: number; y: number } {
    // 原 vt @307291 —— 原生位置或（空坐标时）行底展开点
    const shift = collapseMeasure(event.currentTarget);
    if (event.clientX <= 1 && event.clientY <= 1) {
      const rect = event.currentTarget.getBoundingClientRect();
      return { x: rect.left + 8, y: rect.bottom };
    }
    return { x: event.clientX, y: event.clientY + shift };
  }

  function openSessionContextMenu(
    event: ReactMouseEvent<HTMLElement>,
    session: SessionListItem,
  ): void {
    // 原 le @307299
    if (!sessionGroups || !onUpdateSessionGroups) return;
    const key = sessionKeyOf(session);
    if (!key) return;
    event.preventDefault();
    event.stopPropagation();
    if (sessionIsArchived(session)) {
      const archivedVisibleKeys = new Set(visibleArchivedKeys);
      const selectedArchivedKeys = selection.has(key)
        ? [...selection].filter((selected) => archivedVisibleKeys.has(selected))
        : [key];
      if (!selection.has(key)) {
        setSelection(new Set([key]));
        setSelectionAnchor(key);
      }
      const selectedArchivedSet = new Set(selectedArchivedKeys);
      const selectedArchivedSessions = visibleList.filter((item) => {
        const itemKey = sessionKeyOf(item);
        return (
          itemKey !== undefined &&
          selectedArchivedSet.has(itemKey) &&
          sessionIsArchived(item)
        );
      });
      const sessionIsOpen = isOpenLocal(session);
      const items = buildArchivedMenuItems(
        selectedArchivedKeys,
        {
          resumeSession: () => {
            setSelection(new Set());
            setSelectionAnchor(key);
            onSessionClick(session, openStateOf(session));
          },
          unarchiveSelection:
            onUnarchiveSessions && activeTab === "local"
              ? () => unarchiveMany(selectedArchivedSessions)
              : undefined,
        },
        { sessionIsOpen },
      );
      if (items.length > 0)
        setMenuState({ ...menuPosition(event), items });
      return;
    }
    const selectionKeys = gatherSelectionKeys(selection, visibleLiveKeys, key);
    if (!selection.has(key)) {
      setSelection(new Set([key]));
      setSelectionAnchor(key);
    }
    const updateGroups = onUpdateSessionGroups;
    const sessionIsOpen = isOpenLocal(session);
    const selectedSessions = visibleList.filter((item) => {
      const itemKey = sessionKeyOf(item);
      return itemKey !== undefined && selectionKeys.includes(itemKey);
    });
    const selectedKeys = selectedSessions
      .map((item) => sessionKey(item.sessionId.value, item.isRemote.value))
      .filter((itemKey) => itemKey !== undefined);
    const selectedTeleportedKeys = selectedSessions
      .map((item) => {
        const teleportedFrom = item.teleportedFromSessionId.value;
        return teleportedFrom !== undefined && teleportedFrom !== null
          ? sessionKey(teleportedFrom, true)
          : undefined;
      })
      .filter((itemKey) => itemKey !== undefined);
    const allSelectedKeys = [...selectedKeys, ...selectedTeleportedKeys];
    const selectionIsUnread =
      unreadSessionKeySet && selectedSessions.length > 0
        ? selectedSessions.every((item) => isOpenInSet(item, unreadSessionKeySet))
        : undefined;
    const items = buildSessionMenuItems(
      selectionKeys,
      sessionGroups,
      {
        resumeSession: () => {
          setSelection(new Set());
          setSelectionAnchor(key);
          onSessionClick(session, openStateOf(session));
        },
        createGroupFromSelection: () => {
          const groups = sessionGroupsRef.current;
          if (!groups) return;
          const created = createGroup(groups, "New group", selectionKeys);
          if (!created.groupId) return;
          updateGroups(created.groups);
          setSearchQuery("");
          setSearchExpanded(false);
          setFilter(DEFAULT_LIST_FILTER);
          setRenamingGroupId(created.groupId);
          clearSelection();
        },
        moveSelectionToGroup: (groupId) =>
          applyDrop({ kind: "group", groupId }, selectionKeys),
        removeSelectionFromGroups: () =>
          applyDrop({ kind: "ungrouped" }, selectionKeys),
        setSelectionUnread: onSetSessionUnread
          ? (unread) => {
              onSetSessionUnread(unread ? selectedKeys : allSelectedKeys, unread);
              clearSelection();
            }
          : undefined,
        archiveSelection:
          activeTab === "local" && onArchiveSession
            ? () => {
                for (const item of selectedSessions)
                  if (!sessionIsArchived(item)) archiveSession(item);
              }
            : undefined,
      },
      { sessionIsOpen, selectionIsUnread },
    );
    setMenuState({ ...menuPosition(event), items });
  }

  function openGroupContextMenu(
    event: ReactMouseEvent<HTMLElement>,
    group: SessionGroup,
  ): void {
    // 原 be @307377
    if (!sessionGroups || !onUpdateSessionGroups) return;
    event.preventDefault();
    event.stopPropagation();
    const updateGroups = onUpdateSessionGroups;
    setMenuState({
      ...menuPosition(event),
      items: [
        ...(onNewSessionInGroup
          ? [
              {
                label: "Start new session in this group",
                onSelect: () => onNewSessionInGroup(group.id),
              },
            ]
          : []),
        {
          label: "New group",
          separatorBefore: onNewSessionInGroup !== undefined,
          onSelect: () => {
            const groups = sessionGroupsRef.current;
            if (!groups) return;
            const created = createGroup(groups, "New group");
            if (!created.groupId) return;
            updateGroups(created.groups);
            setFilter(DEFAULT_LIST_FILTER);
            setRenamingGroupId(created.groupId);
          },
        },
        { label: "Rename group", onSelect: () => setRenamingGroupId(group.id) },
        {
          label: "Delete group",
          separatorBefore: true,
          onSelect: () => {
            const groups = sessionGroupsRef.current;
            if (!groups) return;
            const next = deleteGroup(groups, group.id);
            if (next.length !== groups.length) updateGroups(next);
          },
        },
      ],
    });
  }

  const dataLoaded = (activeTab === "remote" ? remoteConnected : localSessionsLoaded) && sessions.length > 0; // 原 Ve
  const groupingUiVisible = groupingEnabled && dataLoaded; // 原 $e
  const listOnlyLoaded = isSessionListOnly === true && dataLoaded; // 原 hn
  const activeCounts = countActiveStates(unarchivedSessions.map(rowInfoOf)); // 原 kn
  const activeFilterCount = filter.statuses.length + filter.tabStates.length; // 原 ai

  function toggleActiveOnly(): void {
    // 原 Fo @307422
    setFilter({ ...filter, activeOnly: !filter.activeOnly });
  }

  function toggleStatusFilter(status: SessionListStatus): void {
    // 原 Vr @307425
    setFilter(toggleStatusInFilter(filter, status));
  }

  function toggleTabStateFilter(tabState: SessionListTabState): void {
    // 原 ka @307428
    setFilter(toggleTabStateInFilter(filter, tabState));
  }

  function openStatusFilterMenu(): void {
    // 原 xf @307431
    const button = statusFilterButtonRef.current;
    if (!button) return;
    collapseMeasure(button);
    const rect = button.getBoundingClientRect();
    setMenuState({ source: "statusFilter", x: rect.left, y: rect.bottom + 2 });
  }

  const menuItems: SessionMenuEntry[] | null =
    menuState === null
      ? null
      : menuState.source === "statusFilter"
        ? buildStatusFilterMenu(
            activeCounts,
            filter,
            toggleStatusFilter,
            openSessionKeySet ? toggleTabStateFilter : undefined,
          )
        : menuState.items; // 原 Fd @307438

  function createNewGroup(): void {
    // 原 Ng @307444
    if (!sessionGroups || !onUpdateSessionGroups) return;
    const created = createGroup(sessionGroups, "New group");
    if (!created.groupId) return;
    onUpdateSessionGroups(created.groups);
    setSearchQuery("");
    setSearchExpanded(false);
    setFilter(DEFAULT_LIST_FILTER);
    setRenamingGroupId(created.groupId);
  }

  function toggleGroupCollapsed(group: SessionGroup): void {
    // 原 ok @307450
    if (!sessionGroups || !onUpdateSessionGroups) return;
    onUpdateSessionGroups(
      toggleGroupCollapse(sessionGroups, group.id, !group.collapsed),
    );
  }

  function refocusList(): void {
    // 原 Mg @307454
    if (rootRef.current?.contains(document.activeElement))
      (sessionListOnly ? rootRef : inputRef).current?.focus({
        preventScroll: true,
      });
  }

  function archiveSession(session: SessionListItem): void {
    // 原 Pg @307458
    if (!onArchiveSession) return;
    clearSelection();
    refocusList();
    onArchiveSession(session);
  }

  function unarchiveSession(session: SessionListItem): void {
    // 原 sC @307462
    if (!onUnarchiveSession) return;
    clearSelection();
    refocusList();
    onUnarchiveSession(session);
  }

  function unarchiveMany(list: SessionListItem[]): void {
    // 原 Cp @307466
    if (!onUnarchiveSessions || list.length === 0) return;
    clearSelection();
    refocusList();
    onUnarchiveSessions(list);
  }

  function finishGroupRename(groupId: string, name: string): void {
    // 原 xy @307470
    setRenamingGroupId(null);
    if (!sessionGroups || !onUpdateSessionGroups) return;
    const trimmed = name.trim();
    const existing = sessionGroups.find((group) => group.id === groupId);
    if (!trimmed || trimmed === existing?.name) return;
    const next = renameGroup(sessionGroups, groupId, name);
    if (next !== sessionGroups) onUpdateSessionGroups(next);
  }

  function handleRootKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    // 原 Dle @307478
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      if (sessionListOnly && isPlainKeyTarget(event)) openSearch();
      return;
    }
    if (renamingSessionId || renamingGroupId) return;
    if (menuState) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveHighlight(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveHighlight(-1);
        break;
      case "Enter": {
        if (
          event.target !== event.currentTarget &&
          event.target !== inputRef.current
        )
          break;
        event.preventDefault();
        const session = visibleList[highlightIndex];
        if (session && !event.repeat) handleRowActivate(event, session);
        break;
      }
      case "Escape":
        if (sessionListOnly && searchVisible) {
          event.preventDefault();
          event.stopPropagation();
          closeSearch();
        } else if (searchQuery) {
          event.preventDefault();
          event.stopPropagation();
          setSearchQuery("");
        } else if (selection.size > 0) {
          event.preventDefault();
          event.stopPropagation();
          clearSelection();
        }
        break;
      default: {
        const queryChar = sessionListOnly ? printableQueryKey(event) : null;
        if (queryChar !== null) {
          event.preventDefault();
          openSearch(queryChar);
        }
      }
    }
  }

  const rowIndexBySession = new Map(
    visibleList.map((session, index) => [session, index] as const),
  ); // 原 aC @307510

  const renderRow = (session: SessionListItem) => {
    // 原 VA @307511
    const index = rowIndexBySession.get(session)!; // renderRow 只处理 visibleList 成员，必在映射内
    const isHighlighted = keyboardNav && index === highlightIndex;
    const isRenaming = renamingSessionId === session.sessionId.value;
    const key = sessionKeyOf(session);
    return (
      <SessionRow
        key={session.sessionId.value ?? index}
        id={sessionRowDomId(session, index)}
        ref={(ref) => {
          if (ref) rowRefs.current.set(index, ref);
        }}
        session={session}
        isActive={session === activeSession}
        isHighlighted={isHighlighted}
        isSelected={key !== undefined && selection.has(key)}
        isRenaming={isRenaming}
        searchQuery={searchQuery}
        onClick={(event) => handleRowActivate(event, session)}
        onContextMenu={
          groupingEnabled && key
            ? (event) => openSessionContextMenu(event, session)
            : undefined
        }
        onFocus={() => {
          setHighlightIndex(index);
          setScrollTargetIndex(null);
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.metaKey || event.ctrlKey || event.shiftKey)
          ) {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) handleRowActivate(event, session);
          }
        }}
        draggable={groupingActive && key !== undefined && !isRenaming && !sessionIsArchived(session)}
        onDragStart={(event) => handleDragStart(event, session)}
        onDragEnd={(event) => onSessionRowDragEnd(event, session)}
        onPressStart={onSessionRowPressStart}
        onMouseMove={() => {
          setHighlightIndex(index);
          setScrollTargetIndex(null);
          setKeyboardNav(false);
        }}
        onStartRename={activeTab === "local" && onRenameSession ? startRename : undefined}
        onFinishRename={finishRename}
        onCancelRename={cancelRename}
        onArchive={
          activeTab === "local" && onArchiveSession && !sessionIsArchived(session)
            ? archiveSession
            : undefined
        }
        onUnarchive={
          activeTab === "local" && onUnarchiveSession && sessionIsArchived(session)
            ? unarchiveSession
            : undefined
        }
        onOpenInNewWindow={activeTab === "local" && onOpenInNewWindow ? onOpenInNewWindow : undefined}
        currentCwd={currentCwd}
        openState={openStateOf(session)}
        liveElsewhere={liveElsewhereOf(session)?.holder}
      />
    );
  };

  return (
    <div
      ref={rootRef}
      className={Nn.root}
      onKeyDown={handleRootKeyDown}
      onPointerDown={() => setKeyboardNav(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardNav(false);
      }}
      tabIndex={sessionListOnly ? -1 : undefined}
      role={sessionListOnly ? "group" : undefined}
      aria-label={sessionListOnly ? "Sessions" : undefined}
      aria-activedescendant={sessionListOnly ? ariaActiveDescendant : undefined}
    >
      {isClaudeAi && (
        <div className={Nn.segmented}>
          <button
            className={`${Nn.tab} ${activeTab === "local" ? Nn.tabActive : ""}`}
            aria-pressed={activeTab === "local"}
            onClick={() => setTabState("local")}
          >
            <LocalTabIcon className={Nn.tabIcon} />
            {"Local"}
          </button>
          <button
            className={`${Nn.tab} ${activeTab === "remote" ? Nn.tabActive : ""}`}
            aria-pressed={activeTab === "remote"}
            onClick={() => {
              if (onRemoteTab) onRemoteTabShown?.(true);
              setTabState("remote");
            }}
          >
            <WebTabIcon className={Nn.tabIcon} />
            {"Web"}
          </button>
        </div>
      )}
      <div className={Nn.searchRow}>
        {searchVisible && (
          <div
            ref={searchBoxRef}
            className={`${Nn.searchBox} ${sessionListOnly ? Nn.searchBoxCollapsible : ""}`}
            onBlur={(event) => {
              if (
                sessionListOnly &&
                searchQuery === "" &&
                !(
                  event.relatedTarget instanceof Node &&
                  event.currentTarget.contains(event.relatedTarget)
                )
              )
                if (pointerDownRef.current) pointerUpPendingRef.current = true;
                else setSearchExpanded(false);
            }}
          >
            <SearchGlyph className={Nn.searchIcon} />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setKeyboardNav(true);
              }}
              placeholder="Search sessions…"
              className={`${rle.filterInput} ${Nn.searchInput} ${sessionListOnly ? Nn.searchInputClearable : ""}`}
              aria-controls={SESSIONS_LIST_ID}
              aria-activedescendant={ariaActiveDescendant}
            />
            {sessionListOnly && (
              <button
                type="button"
                className={Nn.searchClearButton}
                title="Clear search"
                aria-label="Clear search"
                onMouseDown={(event) => event.preventDefault()}
                onClick={closeSearch}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    closeSearch();
                  }
                }}
              >
                <CloseGlyph className={Nn.searchClearIcon} />
              </button>
            )}
          </div>
        )}
        <div className={Nn.searchRowActions}>
          {listOnlyLoaded && (
            <>
              <button
                ref={statusFilterButtonRef}
                className={`${Nn.newGroupButton} ${Nn.statusFilterMenuButton} ${activeFilterCount > 0 ? Nn.filterToggleOn : ""}`}
                title="Filter by status"
                aria-label={
                  activeFilterCount > 0
                    ? `Filter by status, ${activeFilterCount} selected`
                    : "Filter by status"
                }
                aria-haspopup="menu"
                aria-expanded={menuState?.source === "statusFilter"}
                onClick={openStatusFilterMenu}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    openStatusFilterMenu();
                  }
                }}
              >
                <FilterGlyph className={Nn.newGroupIcon} />
                <CaretDownGlyph className={Nn.statusFilterCaret} />
              </button>
              <button
                className={`${Nn.newGroupButton} ${Nn.activeFilterToggle} ${filter.activeOnly ? Nn.filterToggleOn : ""}`}
                title="Show sessions that need input, are working, or are unread"
                aria-pressed={filter.activeOnly}
                onClick={toggleActiveOnly}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    toggleActiveOnly();
                  }
                }}
              >
                <ActiveBoltGlyph className={Nn.newGroupIcon} />
                {"Active · "}
                {activeCounts.active}
              </button>
            </>
          )}
          <span className={Nn.searchRowTail}>
            {sessionListOnly &&
              !searchVisible && (
                <button
                  type="button"
                  className={`${Nn.newGroupButton} ${Nn.searchToggleButton}`}
                  title="Search sessions"
                  aria-label="Search sessions"
                  onClick={() => openSearch()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      openSearch();
                    }
                  }}
                >
                  <SearchGlyph className={Nn.newGroupIcon} />
                </button>
              )}
            {groupingUiVisible && (
              <button
                className={Nn.newGroupButton}
                onClick={createNewGroup}
                title="New group"
                aria-label="New group"
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    createNewGroup();
                  }
                }}
              >
                <PlusGlyph className={Nn.newGroupIcon} />
                {"New group"}
              </button>
            )}
          </span>
        </div>
      </div>
      <div
        id={SESSIONS_LIST_ID}
        className={`${Nn.content} ${isSessionListOnly ? Nn.sessionListOnly : ""}`}
      >
        {activeTab === "remote" && !remoteConnected ? (
          <div className={Nn.disconnectedState}>
            {!remoteReconnecting && remoteSessionsLoaded ? (
              <>
                <div className={Nn.disconnectedText}>
                  Remote server is not connected
                </div>
                <button className={Nn.reconnectLink} onClick={onReconnectRemote}>
                  {"Reconnect"}
                </button>
              </>
            ) : (
              <>
                <ReconnectSpinner />
                <div className={Nn.disconnectedText}>{"Connecting…"}</div>
              </>
            )}
          </div>
        ) : activeTab === "local" && !localSessionsLoaded ? (
          <div className={Nn.disconnectedState}>
            <ReconnectSpinner />
            <div className={Nn.disconnectedText}>{"Loading sessions…"}</div>
          </div>
        ) : sessions.length === 0 ? (
          <div className={Nn.nullState}>
            {activeTab === "remote" ? (
              <>
                <div className={Nn.nullStateText}>{"No web sessions yet"}</div>
                {onOpenURL && (
                  <button
                    className={Nn.nullStateLink}
                    onClick={() => onOpenURL("https://claude.ai/code")}
                  >
                    {"Start one at claude.ai/code"}
                  </button>
                )}
              </>
            ) : (
              <div className={Nn.nullStateText}>{"No sessions yet"}</div>
            )}
          </div>
        ) : noMatches ? (
          <div className={Nn.emptyState}>{"No sessions found"}</div>
        ) : (
          <div className={Nn.sessionsList}>
            {displayGroups.grouped.map(({ group, items }) => (
              <Fragment key={group.id}>
                <GroupHeader
                  name={group.name}
                  collapsed={group.collapsed}
                  count={items.length}
                  isRenaming={renamingGroupId === group.id}
                  isDropTarget={
                    dropTargetHighlight?.kind === "group" &&
                    dropTargetHighlight.groupId === group.id
                  }
                  onToggleCollapsed={() => toggleGroupCollapsed(group)}
                  onContextMenu={(event) => openGroupContextMenu(event, group)}
                  onFinishRename={(name) => finishGroupRename(group.id, name)}
                  onCancelRename={() => setRenamingGroupId(null)}
                  onDragOver={(event) =>
                    handleDragOver(event, { kind: "group", groupId: group.id })
                  }
                  onDragLeave={(event) =>
                    handleDragLeave(event, { kind: "group", groupId: group.id })
                  }
                  onDrop={(event) =>
                    handleDrop(event, { kind: "group", groupId: group.id })
                  }
                />
                {!group.collapsed && items.map(renderRow)}
              </Fragment>
            ))}
            {showUngroupedSection &&
              displayGroups.ungrouped.length > 0 && (
                <GroupHeader
                  name="Ungrouped"
                  collapsed={sectionState.ungroupedCollapsed}
                  count={displayGroups.ungrouped.length}
                  isDropTarget={dropTargetHighlight?.kind === "ungrouped"}
                  onToggleCollapsed={() =>
                    updateSectionState({
                      ungroupedCollapsed: !sectionState.ungroupedCollapsed,
                    })
                  }
                  onDragOver={(event) => handleDragOver(event, { kind: "ungrouped" })}
                  onDragLeave={(event) => handleDragLeave(event, { kind: "ungrouped" })}
                  onDrop={(event) => handleDrop(event, { kind: "ungrouped" })}
                />
              )}
            {!ungroupedCollapsed && displayGroups.ungrouped.map(renderRow)}
            {displayGroups.archived.length > 0 && (
              <>
                <GroupHeader
                  name="Archived sessions"
                  collapsed={archivedCollapsed}
                  count={displayGroups.archived.length}
                  onToggleCollapsed={
                    searchQuery
                      ? undefined
                      : () =>
                          updateSectionState({
                            archivedCollapsed: !sectionState.archivedCollapsed,
                          })
                  }
                  action={
                    onUnarchiveSessions && activeTab === "local" && !searchQuery
                      ? {
                          title:
                            displayGroups.archived.length === 1
                              ? "Unarchive session"
                              : `Unarchive all ${displayGroups.archived.length} sessions`,
                          icon: <UnarchiveGlyph className={Nn.actionIcon} />,
                          onSelect: () => unarchiveMany(displayGroups.archived),
                        }
                      : undefined
                  }
                />
                {!archivedCollapsed && displayGroups.archived.map(renderRow)}
              </>
            )}
          </div>
        )}
      </div>
      {menuState && menuItems && (
        <ContextFloatingMenu
          items={menuItems}
          x={menuState.x}
          y={menuState.y}
          onClose={() => setMenuState(null)}
        />
      )}
    </div>
  );
}

/* ── 内部类型 ─────────────────────────────────────────────────────── */

export type { SessionListMenuState };
