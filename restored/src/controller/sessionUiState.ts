/**
 * sessionUiState.ts —— 会话状态归并：sessionStates / remoteTeleports 两张映射的
 * 纯函数操作，以及会话分组（session groups）与「待清除未读」决策逻辑。
 *
 * 来源：bundle.pretty.js 45648-45960（会话状态助手）、45642-45647（常量）、
 * 139060-139098（分组助手 ire/ltt/ctt）、141038-141041（sre）。
 * 说明：任务注明的「角标 UXe 归并」（132505 附近）不在本区间，未还原；
 * 本文件的归属逻辑是 are 在 updateSessionState / onPanelHostSessionChanged /
 * setSessionUnread 等处使用的归并函数（原始符号见下表）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   plt   → GROUP_NAME_MAX_CHARS（组名截断 100）
 *   Que   → MAX_SESSION_GROUPS（100）
 *   Yue   → SESSION_KEY_MAX_CHARS（200）
 *   Fy    → REMOTE_SESSION_PREFIX（"remote:"，types.ts 已有）
 *   ZG    → MAX_GROUPED_SESSIONS（1000）
 *   flt   → TITLE_MAX_CHARS（200）
 *   ylt   → MAX_REMOTE_TELEPORTS（1000）
 *   blt   → MAX_TRACKED_SESSION_STATES（1000）
 *   cL    → MAX_UNREAD_SESSION_KEYS（500，unread 淘汰上限）
 *   eu    → truncateTitle（= _w(e, flt)）
 *   ede   → truncateGroupName
 *   JG    → isSimpleIdString
 *   of    → isValidSessionKeyInput（zod schema of() 的纯函数等价）
 *   iC    → isPlainSessionKey（sf 校验）
 *   Rd    → withRemotePrefix
 *   ide   → canStoreSessionState
 *   vO    → pruneTeleportsPointingAt
 *   lde   → activeSessionIdIfStillTracked
 *   e4    → rebindPanelSession
 *   cde   → forgetRestoreDeclinedSession
 *   ude   → decideSidebarReport
 *   dde   → forgetStatesAuthoredBy
 *   pde   → reassignStateAuthors
 *   fde   → sessionIsKeptForAutoArchive
 *   EO    → recordTeleportMapping
 *   mde   → applyPanelHostReportToMaps
 *   hde   → sidebarHoldsSessionCheck
 *   gde   → sidebarChatSessionIdsFrom
 *   _de   → sidebarTeleportChanged
 *   yde   → consumePendingUnreadClear
 *   sre   → reportableSessionKey
 *   Slt   → PanelHostSessionReport（判别联合，字段值原样）
 *   Elt   → SessionInfo（字段值原样）
 *   $y    → parseSessionGroups（glt/hlt 的纯函数等价）
 *   Fh    → removeSessionIdsFromGroups
 *   nde   → createSessionGroup
 *   SO    → addSessionsToGroup
 *   rde   → resolveGroupKeyForSession
 *   ire   → resolveGroupTarget
 *   ltt   → groupQuickPickItems
 *   ctt   → applyGroupPick
 *   ode   → dedupeInOrder
 *   fWt   → RememberedTabSession（tab 记忆表条目形状）
 */

import type * as vscode from "vscode";
import { REMOTE_SESSION_PREFIX, stripRemotePrefix } from "../types";
import type { ChannelLike } from "./panelController";

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

/** 组名截断长度（原始符号: plt；zod I().transform(ede).pipe(min 1)） */
export const GROUP_NAME_MAX_CHARS = 100; // 原始符号: plt
/** 会话分组数量上限（原始符号: Que） */
export const MAX_SESSION_GROUPS = 100; // 原始符号: Que
/** 会话键长度上限，UTF-16 code units（原始符号: Yue） */
export const SESSION_KEY_MAX_CHARS = 200; // 原始符号: Yue
/** 分组内会话总数上限（原始符号: ZG） */
export const MAX_GROUPED_SESSIONS = 1000; // 原始符号: ZG
/** 会话标题截断长度（原始符号: flt） */
export const TITLE_MAX_CHARS = 200; // 原始符号: flt
/** remoteTeleports 映射容量上限（原始符号: ylt） */
export const MAX_REMOTE_TELEPORTS = 1000; // 原始符号: ylt
/** sessionStates 映射容量上限（原始符号: blt） */
export const MAX_TRACKED_SESSION_STATES = 1000; // 原始符号: blt
/** 未读会话键上限，超出时按插入序淘汰（原始符号: cL） */
export const MAX_UNREAD_SESSION_KEYS = 500; // 原始符号: cL

/** 会话运行状态枚举（原始符号: Aae = ["idle","running","waiting_input"]） */
export type SessionState = "idle" | "running" | "waiting_input";

/** 通道上报的单会话状态（原始符号: Elt zod schema 的数据形状） */
export interface SessionInfo {
  sessionId: string;
  state: SessionState;
  title?: string;
}

/**
 * sessionStates 条目：info 归属的「作者」既可能是通道（创建上报时），
 * 也可能是 panel（pde 在侧栏销毁时把作者改绑到 panel）。
 */
export type SessionStateAuthor = ChannelLike | vscode.WebviewPanel;

export interface TrackedSessionState {
  info: SessionInfo;
  author: SessionStateAuthor;
}

/** tab 标题记忆表条目（原始符号: fWt zod schema；fullEditor 无效值吞掉为 undefined） */
export interface RememberedTabSession {
  sessionId: string;
  title: string;
  inferred?: true;
  fullEditor?: boolean;
}

/** 会话列表里的一个已列出会话（noteListedSessions 用） */
export interface ListedSession {
  id: string;
  title: string;
  firstPrompt?: string;
}

/** 侧栏激活前挂起的「清除未读」记录 */
export interface PendingSidebarUnreadClear {
  sessionKey: string;
  clearOnCommit: boolean;
}

/** panel 绑定前挂起的「清除未读」记录（同一形状，独立语境） */
export type PendingRestoreUnreadClear = PendingSidebarUnreadClear;

/** panel 宿主会话变化上报（原始符号: Slt 判别联合，判别值原样） */
export type PanelHostSessionReport =
  | { kind: "teleport_resolved"; sessionId: string; teleportedFromSessionId: string }
  | { kind: "teleport_abandoned"; teleportedFromSessionId: string; openCopySessionId?: string }
  | { kind: "restore_declined"; sessionId: string };

// ---------------------------------------------------------------------------
// 键与标题的基础判定
// ---------------------------------------------------------------------------

/** 标题截断：按 code point 收集到上限（原始符号: eu = _w(e, flt)，_w@5808） */
export function truncateTitle(title: string): string {
  if (title.length <= TITLE_MAX_CHARS) return title;
  const chars: string[] = [];
  for (const char of title) {
    if (chars.length >= TITLE_MAX_CHARS) break;
    chars.push(char);
  }
  return chars.join("");
}

/** 组名截断（原始符号: ede） */
export function truncateGroupName(name: string): string {
  return [...name].slice(0, GROUP_NAME_MAX_CHARS).join("");
}

/** 纯 id 串：不含路径分隔符/.. /NUL（原始符号: JG） */
export function isSimpleIdString(value: string): boolean {
  return (
    typeof value === "string" &&
    !value.includes("/") &&
    !value.includes("\\") &&
    !value.includes("..") &&
    !value.includes("\x00")
  );
}

/** 会话键基础校验：非空且 ≤200 UTF-16 code units（原始符号: of zod schema 等价） */
export function isValidSessionKeyInput(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= SESSION_KEY_MAX_CHARS;
}

/** 纯会话键（非 remote: 前缀，且是简单 id 串）（原始符号: iC = sf.safeParse().success） */
export function isPlainSessionKey(value: unknown): value is string {
  return isValidSessionKeyInput(value) && isSimpleIdString(value) && stripRemotePrefix(value) === void 0;
}

/** 拼 remote: 前缀键（原始符号: Rd(e, true)；e 为假值时返回 undefined） */
export function withRemotePrefix(key: string | undefined): string | undefined {
  if (!key) return;
  return `${REMOTE_SESSION_PREFIX}${key}`;
}

/**
 * 上报/点击路径里可用的会话键：remote: 前缀的键原样上抛为 undefined
 * （原始符号: sre —— usage 埋点只针对非 remote 会话）。
 */
export function reportableSessionKey(key: string | undefined): string | undefined {
  // 原始符号: sre
  return key !== void 0 && stripRemotePrefix(key) === void 0 ? key : void 0;
}

// ---------------------------------------------------------------------------
// sessionStates / remoteTeleports 归并
// ---------------------------------------------------------------------------

/** 容量未满或键已存在时允许写入（原始符号: ide） */
export function canStoreSessionState<T>(map: Map<string, T>, sessionId: string): boolean {
  // 原始符号: ide
  return map.has(sessionId) || map.size < MAX_TRACKED_SESSION_STATES;
}

/** 删除所有指向 sessionId 的 remoteTeleports 条目，返回是否有变化（原始符号: vO） */
export function pruneTeleportsPointingAt(teleports: Map<string, string>, sessionId: string): boolean {
  // 原始符号: vO
  let changed = false;
  for (const [from, copyId] of teleports)
    if (copyId === sessionId) {
      teleports.delete(from);
      changed = true;
    }
  return changed;
}

/** activeSessionId 若已不在 sessionPanels 中则清空（原始符号: lde） */
export function activeSessionIdIfStillTracked(
  activeSessionId: string | undefined,
  sessionPanels: Map<string, vscode.WebviewPanel>,
): string | undefined {
  // 原始符号: lde
  return activeSessionId !== void 0 && sessionPanels.has(activeSessionId) ? activeSessionId : void 0;
}

/**
 * panel 换绑会话：把 panel 原占用的其他 sessionId 全部让位给 newSessionId
 * （原始符号: e4）。原 activeSessionId 被释放时改指向新会话。
 */
export function rebindPanelSession(
  sessionPanels: Map<string, vscode.WebviewPanel>,
  panel: vscode.WebviewPanel,
  newSessionId: string,
  activeSessionId: string | undefined,
): { activeSessionId: string | undefined; changed: boolean } {
  // 原始符号: e4
  let changed = false;
  let nextActive = activeSessionId;
  for (const [sessionId, bound] of sessionPanels)
    if (bound === panel && sessionId !== newSessionId) {
      sessionPanels.delete(sessionId);
      changed = true;
      if (sessionId === activeSessionId) nextActive = newSessionId;
    }
  if (sessionPanels.get(newSessionId) !== panel) {
    sessionPanels.set(newSessionId, panel);
    changed = true;
  }
  return { activeSessionId: nextActive, changed };
}

/** restore_declined 后的清理：删状态（作者匹配）与指向该会话的 teleport（原始符号: cde） */
export function forgetRestoreDeclinedSession(
  maps: {
    sessionPanels: Map<string, vscode.WebviewPanel>;
    remoteTeleports: Map<string, string>;
    sessionStates: Map<string, TrackedSessionState>;
  },
  author: ChannelLike,
  sessionId: string,
): boolean {
  // 原始符号: cde
  let changed = false;
  if (maps.sessionStates.get(sessionId)?.author === author) {
    maps.sessionStates.delete(sessionId);
    changed = true;
  }
  if (!maps.sessionPanels.has(sessionId) && pruneTeleportsPointingAt(maps.remoteTeleports, sessionId)) changed = true;
  return changed;
}

/**
 * 侧栏通道收到会话状态上报时，决定是否立即清未读、以及锚点确认状态的推进
 * （原始符号: ude）。
 */
export interface SidebarReportInput {
  sessionId: string;
  idConfirmed: boolean;
  visible: boolean;
  anchor: { sessionId: string | undefined; confirmed: boolean };
  pendingClear: PendingSidebarUnreadClear | undefined;
}
export interface SidebarReportDecision {
  clear: boolean;
  anchorConfirmed: boolean;
  keepPendingClear: boolean;
}
export function decideSidebarReport(input: SidebarReportInput): SidebarReportDecision {
  // 原始符号: ude
  const pending =
    input.pendingClear !== void 0 && input.pendingClear.sessionKey === input.sessionId ? input.pendingClear : void 0;
  const anchored = input.idConfirmed || pending !== void 0;
  const switched = input.sessionId !== input.anchor.sessionId;
  return {
    clear:
      (switched || (anchored && !input.anchor.confirmed)) &&
      input.visible &&
      (input.idConfirmed || (pending !== void 0 && pending.clearOnCommit)),
    anchorConfirmed: switched ? anchored : input.anchor.confirmed || anchored,
    keepPendingClear: input.pendingClear !== void 0 && pending === void 0,
  };
}

/** 删除指定作者（panel 或通道）写入的全部会话状态（原始符号: dde） */
export function forgetStatesAuthoredBy(
  sessionStates: Map<string, TrackedSessionState>,
  author: SessionStateAuthor,
): boolean {
  // 原始符号: dde
  let changed = false;
  for (const [sessionId, state] of sessionStates)
    if (state.author === author) {
      sessionStates.delete(sessionId);
      changed = true;
    }
  return changed;
}

/**
 * 作者消失时改绑/删除状态：successor(sessionId) 返回接任作者则改绑，
 * 返回 undefined 则删除该状态（原始符号: pde）。
 */
export function reassignStateAuthors(
  sessionStates: Map<string, TrackedSessionState>,
  author: SessionStateAuthor,
  resolveSuccessor: (sessionId: string) => SessionStateAuthor | undefined,
): boolean {
  // 原始符号: pde
  let changed = false;
  for (const [sessionId, state] of sessionStates) {
    if (state.author !== author) continue;
    const successor = resolveSuccessor(sessionId);
    if (successor === void 0) {
      sessionStates.delete(sessionId);
      changed = true;
    } else {
      state.author = successor;
    }
  }
  return changed;
}

/** 自动归档扫荡时判定会话是否应保留（原始符号: fde） */
export interface AutoArchiveHoldContext {
  openSessionIds: Set<string>;
  sessionStates: Map<string, TrackedSessionState>;
  unreadSessionKeys: Set<string>;
  groupedSessionKeys: Set<string>;
  liveElsewhereSessionIds: Set<string>;
}
export function sessionIsKeptForAutoArchive(
  sessionId: string,
  context: AutoArchiveHoldContext,
  teleportedFromSessionId: string | undefined,
): boolean {
  // 原始符号: fde
  const remoteKey = withRemotePrefix(teleportedFromSessionId);
  return (
    (remoteKey === void 0 ? [sessionId] : [sessionId, remoteKey]).some(
      (key) =>
        context.openSessionIds.has(key) ||
        context.sessionStates.has(key) ||
        context.unreadSessionKeys.has(key) ||
        context.groupedSessionKeys.has(key),
    ) || context.liveElsewhereSessionIds.has(sessionId)
  );
}

/** 记录一条 teleport 映射（original → copy），容量 1000，幂等写入（原始符号: EO） */
function recordTeleportMapping(teleports: Map<string, string>, from: string, to: string): boolean {
  // 原始符号: EO
  if (teleports.get(from) === to) return false;
  if (!teleports.has(from) && teleports.size >= MAX_REMOTE_TELEPORTS) return false;
  teleports.set(from, to);
  return true;
}

/**
 * panel 宿主会话变化上报对三张映射的归并（原始符号: mde）。
 * 直接原地修改传入的 maps（含 activeSessionId），返回是否有变化；
 * 调用方负责读回 maps.activeSessionId。
 */
export interface PanelSessionMaps {
  sessionPanels: Map<string, vscode.WebviewPanel>;
  remoteTeleports: Map<string, string>;
  sessionStates: Map<string, TrackedSessionState>;
  activeSessionId: string | undefined;
}
export function applyPanelHostReportToMaps(
  maps: PanelSessionMaps,
  panel: vscode.WebviewPanel,
  report: PanelHostSessionReport,
): boolean {
  // 原始符号: mde
  switch (report.kind) {
    case "teleport_resolved": {
      const rebind = rebindPanelSession(maps.sessionPanels, panel, report.sessionId, maps.activeSessionId);
      maps.activeSessionId = rebind.activeSessionId;
      return (
        recordTeleportMapping(maps.remoteTeleports, report.teleportedFromSessionId, report.sessionId) || rebind.changed
      );
    }
    case "teleport_abandoned": {
      let changed = false;
      const originalKey = withRemotePrefix(report.teleportedFromSessionId);
      if (originalKey !== void 0 && maps.sessionPanels.get(originalKey) === panel) {
        maps.sessionPanels.delete(originalKey);
        if (maps.activeSessionId === originalKey) maps.activeSessionId = void 0;
        changed = true;
      }
      const openCopy =
        report.openCopySessionId !== void 0 ? maps.sessionPanels.get(report.openCopySessionId) : void 0;
      if (
        report.openCopySessionId !== void 0 &&
        openCopy !== void 0 &&
        openCopy !== panel &&
        recordTeleportMapping(maps.remoteTeleports, report.teleportedFromSessionId, report.openCopySessionId)
      )
        changed = true;
      return changed;
    }
    case "restore_declined": {
      let changed = false;
      const bound = maps.sessionPanels.get(report.sessionId);
      if (bound === panel) {
        maps.sessionPanels.delete(report.sessionId);
        if (maps.activeSessionId === report.sessionId) maps.activeSessionId = void 0;
        if (maps.sessionStates.get(report.sessionId)?.author === panel) maps.sessionStates.delete(report.sessionId);
        changed = true;
      } else if (bound !== void 0) {
        // 该会话已被别的 panel 接管 → 忽略本上报。
        return false;
      }
      if (pruneTeleportsPointingAt(maps.remoteTeleports, report.sessionId)) changed = true;
      return changed;
    }
  }
}

/** 侧栏是否正持有该会话（通道或展示中）（原始符号: hde） */
export function sidebarHoldsSessionCheck(
  sessionId: string,
  sidebar:
    | {
        hasChannelOnSession: (candidate: string) => boolean;
        shownSessionId: string | undefined;
      }
    | undefined,
  resolveTeleportedCopy: (key: string) => string | undefined,
): boolean {
  // 原始符号: hde
  const resolved = resolveTeleportedCopy(sessionId);
  if (sidebar === void 0 || resolved === void 0) return false;
  return sidebar.hasChannelOnSession(resolved) || sidebar.shownSessionId === resolved;
}

/** 侧栏当前展示的会话 id 集合（通道占用 ∪ 正在展示的）（原始符号: gde） */
export function sidebarChatSessionIdsFrom(
  sidebar: { sessionIdsWithChannels: string[]; shownSessionId?: string } | undefined,
): string[] {
  // 原始符号: gde
  if (sidebar === void 0) return [];
  const ids = new Set(sidebar.sessionIdsWithChannels);
  if (sidebar.shownSessionId !== void 0) ids.add(sidebar.shownSessionId);
  return [...ids];
}

/** 侧栏视角下，本次上报是否改变了 remoteTeleports（原始符号: _de） */
export function sidebarTeleportChanged(
  teleports: Map<string, string>,
  sessionPanels: Map<string, vscode.WebviewPanel>,
  report: PanelHostSessionReport,
): boolean {
  // 原始符号: _de
  switch (report.kind) {
    case "teleport_resolved":
      return recordTeleportMapping(teleports, report.teleportedFromSessionId, report.sessionId);
    case "teleport_abandoned":
      return (
        report.openCopySessionId !== void 0 &&
        sessionPanels.has(report.openCopySessionId) &&
        recordTeleportMapping(teleports, report.teleportedFromSessionId, report.openCopySessionId)
      );
    case "restore_declined":
      return false;
  }
}

/** 消费挂起的侧栏未读清除计划（原始符号: yde） */
export type ConsumePendingUnreadClearResult =
  | { consume: false }
  | { consume: true; clearKey: string | undefined; shownCopy: string | undefined };
export function consumePendingUnreadClear(
  pending: PendingSidebarUnreadClear | undefined,
  report: PanelHostSessionReport,
  viewVisible: boolean,
): ConsumePendingUnreadClearResult {
  // 原始符号: yde
  if (pending === void 0) return { consume: false };
  switch (report.kind) {
    case "restore_declined":
      return { consume: false };
    case "teleport_abandoned":
      return pending.sessionKey === withRemotePrefix(report.teleportedFromSessionId)
        ? { consume: true, clearKey: void 0, shownCopy: void 0 }
        : { consume: false };
    case "teleport_resolved":
      return pending.sessionKey === withRemotePrefix(report.teleportedFromSessionId)
        ? {
            consume: true,
            clearKey: pending.clearOnCommit && viewVisible ? pending.sessionKey : void 0,
            shownCopy: report.sessionId,
          }
        : { consume: false };
  }
}

// ---------------------------------------------------------------------------
// 会话分组（session groups）
// ---------------------------------------------------------------------------

export interface SessionGroup {
  id: string;
  name: string;
  collapsed: boolean;
  sessionIds: string[];
}

/** 保序去重（原始符号: ode） */
export function dedupeInOrder(values: string[]): string[] {
  // 原始符号: ode
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values)
    if (!seen.has(value)) {
      seen.add(value);
      result.push(value);
    }
  return result;
}

/**
 * 解析并消毒分组数据（原始符号: $y + glt/hlt 的纯函数等价）：
 * 组 id/会话键按 of() 长度校验，组名 trim 后截 100 且非空，
 * collapsed 非布尔按 false 处理，sessionIds 整体非法时按空数组处理
 * 再逐项按 of() 过滤；组数 ≤100，全局会话键 ≤1000，全部去重。
 */
export function parseSessionGroups(value: unknown): SessionGroup[] {
  // 原始符号: $y
  if (!Array.isArray(value)) return [];
  const groups: SessionGroup[] = [];
  const seenGroupIds = new Set<string>();
  const seenSessionIds = new Set<string>();
  for (const entry of value) {
    if (groups.length >= MAX_SESSION_GROUPS) break;
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as { id?: unknown; name?: unknown; collapsed?: unknown; sessionIds?: unknown };
    if (!isValidSessionKeyInput(record.id) || seenGroupIds.has(record.id)) continue;
    const name = truncateGroupName(String(record.name).trim());
    if (name === "" || seenGroupIds.has(record.id)) continue;
    const collapsed = typeof record.collapsed === "boolean" ? record.collapsed : false;
    const memberSource = Array.isArray(record.sessionIds) ? (record.sessionIds as unknown[]) : [];
    const memberIds: string[] = [];
    for (const member of memberSource) {
      if (seenSessionIds.size >= MAX_GROUPED_SESSIONS) break;
      if (isValidSessionKeyInput(member) && !seenSessionIds.has(member)) {
        seenSessionIds.add(member);
        memberIds.push(member);
      }
    }
    seenGroupIds.add(record.id);
    groups.push({ id: record.id, name, collapsed, sessionIds: memberIds });
  }
  return groups;
}

/** 从各组剔除会话 id；无变化返回 null（原始符号: Fh） */
export function removeSessionIdsFromGroups(groups: SessionGroup[], sessionIds: string[] | Set<string>): SessionGroup[] | null {
  // 原始符号: Fh
  const removal = sessionIds instanceof Set ? sessionIds : new Set(sessionIds);
  if (removal.size === 0) return null;
  let changed = false;
  const next = groups.map((group) => {
    const kept = group.sessionIds.filter((id) => !removal.has(id));
    if (kept.length === group.sessionIds.length) return group;
    changed = true;
    return { ...group, sessionIds: kept };
  });
  return changed ? next : null;
}

/** 新建分组：先把要加入的会话从别的组挪走；超限返回原组与空 id（原始符号: nde） */
export function createSessionGroup(
  groups: SessionGroup[],
  name: string,
  sessionIds: string[],
): { groups: SessionGroup[]; groupId: string } {
  // 原始符号: nde
  if (groups.length >= MAX_SESSION_GROUPS) return { groups, groupId: "" };
  const additions = dedupeInOrder(sessionIds);
  const withoutAdded = removeSessionIdsFromGroups(groups, additions) ?? groups;
  if (withoutAdded.reduce((total, group) => total + group.sessionIds.length, 0) + additions.length > MAX_GROUPED_SESSIONS)
    return { groups, groupId: "" };
  const id = crypto.randomUUID();
  const finalName = truncateGroupName(name.trim()) || "New group";
  return {
    groups: [...withoutAdded, { id, name: finalName, collapsed: false, sessionIds: additions }],
    groupId: id,
  };
}

/** 把会话加入指定分组（其余组剔除同 id）；容量超限回退（原始符号: SO） */
export function addSessionsToGroup(groups: SessionGroup[], groupId: string, sessionIds: string[]): SessionGroup[] {
  // 原始符号: SO
  if (!groups.some((group) => group.id === groupId)) return groups;
  const toAdd = new Set(sessionIds);
  let changed = false;
  const next = groups.map((group) => {
    if (group.id === groupId) {
      const additions = dedupeInOrder(sessionIds).filter((id) => !group.sessionIds.includes(id));
      if (additions.length === 0) return group;
      changed = true;
      return { ...group, sessionIds: [...group.sessionIds, ...additions] };
    }
    const kept = group.sessionIds.filter((id) => !toAdd.has(id));
    if (kept.length === group.sessionIds.length) return group;
    changed = true;
    return { ...group, sessionIds: kept };
  });
  if (!changed) return groups;
  if (next.reduce((total, group) => total + group.sessionIds.length, 0) > MAX_GROUPED_SESSIONS) return groups;
  return next;
}

/**
 * 归组键解析（原始符号: rde）：会话已在某组 → 原键；
 * 其 teleport 源会话已在某组 → remote: 源键；否则原键。
 */
export function resolveGroupKeyForSession(
  groups: SessionGroup[],
  sessionId: string,
  teleportOrigin: string | undefined,
): string {
  // 原始符号: rde
  if (!sessionId || !teleportOrigin) return sessionId;
  if (groups.some((group) => group.sessionIds.includes(sessionId))) return sessionId;
  const remoteKey = withRemotePrefix(teleportOrigin);
  if (remoteKey !== void 0 && groups.some((group) => group.sessionIds.includes(remoteKey))) return remoteKey;
  return sessionId;
}

/** 归组目标键：rde 回退为会话键本身（原始符号: ire） */
export function resolveGroupTarget(groups: SessionGroup[], sessionId: string, teleportOrigin: string | undefined): string {
  // 原始符号: ire
  return resolveGroupKeyForSession(groups, sessionId, teleportOrigin) ?? sessionId;
}

/** 分组 QuickPick 项（原始符号: ltt 输出形状；create 项由调用方补充） */
export interface GroupPickItem {
  label: string;
  description?: string;
  groupId?: string;
  create?: boolean;
}
export function groupQuickPickItems(groups: SessionGroup[], sessionId: string): GroupPickItem[] {
  // 原始符号: ltt
  return groups.map((group) => ({
    label: group.name,
    description: group.sessionIds.includes(sessionId) ? "Current group" : void 0,
    groupId: group.id,
  }));
}

/** 应用用户在 QuickPick 中的选择（原始符号: ctt） */
export function applyGroupPick(
  groups: SessionGroup[],
  targetKey: string,
  pick: GroupPickItem,
  newGroupName: string | undefined,
): SessionGroup[] {
  // 原始符号: ctt
  if (pick.create === true && newGroupName !== void 0) return createSessionGroup(groups, newGroupName, [targetKey]).groups;
  if (pick.groupId !== void 0) return addSessionsToGroup(groups, pick.groupId, [targetKey]);
  return groups;
}
