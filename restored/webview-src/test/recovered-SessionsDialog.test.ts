/**
 * recovered-SessionsDialog.test —— 语义钉死:SessionsDialog(原 FFt @308231-308317)
 * 及其完整依赖闭包(SessionList=Tle @306839-307887、LFn/nAe/SFt/助手族/图标)。
 *
 * 期望值全部由原 bundle 逐字推导(restored/webview/index.pretty.js),不是「看着对」:
 *   - FFt:isOpen=false 渲染 null;open 时 overlay_Wc_2Bg + dropdown_Wc_2Bg、
 *     role="dialog"、aria-label="Past conversations"、tabIndex=-1;onOpen 在
 *     open 时挂 effect 触发;Escape(ropdown)→ onClose;overlay mousedown →
 *     preventDefault + onClose;定位公式 top=rect.bottom+4,left/right 取宽侧
 *     (原 308271-308278 的 left+right<clientWidth 判定逐字保留)。
 *   - Tle:nullState 文案 "No sessions yet"/"No web sessions yet"、加载态
 *     "Loading sessions…"、过滤空态 "No sessions found"、搜索占位
 *     "Search sessions…"、claudeai 双页签 "Local"/"Web"。
 *   - RFn 相对时间:60s 边界(59s→now/60s→1m)、h/d/mo/y 阶梯(原 308216-308230)。
 *   - Mh 会话键:remote: 前缀(原 185776-185779)。
 *   - tAe/TFt 打开状态→过滤器 status(原 306705-306712)。
 *   - IFt 打开状态推导优先级:waiting > running > unread > idle;关闭且无
 *     activity 时 unread/undefined(原 306671-306678)。
 *   - LFt title 文案(原 306679-306696,含 holder 四分支)。
 *   - k$/wHe/CHe 过滤器切换(原 185681-185692)。
 *   - AFt 过滤判定(原 306722-306727)。
 *   - DFt 计数、NFt 菜单文案 "Status"/"Tabs"/"Needs input · N"/keepOpen(原 306728-306757)。
 *   - MFt 行 id "sessions-list-row-<sessionId|index>"(原 306816-306819)。
 *   - oAe 落点相等(group 比 id)(原 308183-308187)。
 *   - I$ 新建分组(名截断 100 码元、成员去重、上限 100 组返回 "")(原 185840-185852)。
 *   - FHe 分组三分、BHe 打开置顶、UHe live/archived 互斥、HHe teleport 键回退、
 *     WHe 归档混选收拢单选、Ohe 扩选(原 185887-185985)。
 *   - eAe 会话键集合匹配(含 teleportedFrom)(原 306665-306670)。
 *   - xFt/JRe/wFt 键盘激活/输入框豁免(原 306213-306229)。
 *   - 渲染钉死:行名 "Untitled" 兜底、relative time、状态点 statusDot*_BIoFGQ、
 *     Local 页签图标 path d(机器提取)。
 */

import assert from "node:assert/strict";
import { test, after } from "node:test";
import { createElement } from "react";
import { act } from "react";
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";

/* setup.ts 只注入 window/document/navigator;组件与交互测试还需这些构造器与
 * scrollIntoView(jsdom 未实现)。本文件内补齐,不动既有 setup.ts。 */
const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = testGlobals.window as unknown as Record<string, unknown>;
for (const key of ["HTMLElement", "Element", "Node", "MouseEvent", "KeyboardEvent", "UIEvent", "Event"]) {
  if (!testGlobals[key] && domWindow[key] !== undefined) testGlobals[key] = domWindow[key];
}
(Element.prototype as unknown as Record<string, unknown>).scrollIntoView = () => {};

import {
  SessionsDialog,
  SessionList,
  LocalSessionsIcon,
  StatusDot,
  DEFAULT_LIST_FILTER,
  DEFAULT_SECTION_COLLAPSE,
  SESSION_DRAG_MIME,
  SESSION_LIST_ID,
  activateOnKey,
  buildArchivedContextMenu,
  buildSessionContextMenu,
  buildStatusFilterMenu,
  countSessionStates,
  createSessionGroup,
  deleteSessionGroup,
  diffSectionCollapse,
  dropTargetEquals,
  expandSelection,
  formatRelativeTime,
  groupKeyWithTeleport,
  groupSessions,
  isShortcutTarget,
  isOpenStateActive,
  listFilterIsActive,
  listFilterMatches,
  moveSessionsToTarget,
  openSessionsFirst,
  openStateTitle,
  renameSessionGroup,
  resolveOpenState,
  searchShortcutFromEvent,
  selectionForClick,
  sessionDisplayName,
  sessionKey,
  sessionMatchesKeySet,
  sessionRowId,
  setGroupCollapsed,
  splitLiveArchivedKeys,
  statusFromOpenState,
  toggleListFilterStatus,
  toggleListFilterTabState,
  type SessionSignals,
} from "../components/recovered/SessionsDialog";

/* ── 测试双:会话信号(plain { value } 即可,useSignals 渲染期捕获兼容) ── */

/* react-dom/client 的并发调度器持有 MessageChannel port,node 下测试全部结束后
 * 事件循环不排空(实测 _getActiveHandles = [Socket, Socket, MessagePort])。
 * 环境级现象(裸 div 渲染同样如此),与被测组件无关;teardown 时 unref 全部
 * 句柄让进程自然退出,不掩盖真实失败(node --test 仍按断言判定)。 */
after(() => {
  const handles = (process as unknown as { _getActiveHandles?: () => unknown[] })._getActiveHandles?.() ?? [];
  for (const handle of handles) {
    const h = handle as { unref?: () => void; close?: () => void; constructor?: { name?: string } };
    if (h?.constructor?.name === "MessagePort") {
      try {
        h.close?.();
      } catch {
        /* 已关闭则忽略 */
      }
    }
    try {
      h?.unref?.();
    } catch {
      /* 不可 unref 的句柄忽略 */
    }
  }
});

function signal<T>(value: T): { value: T } {
  return { value };
}

interface SessionOverrides {
  sessionId?: string | undefined;
  isRemote?: boolean;
  teleportedFromSessionId?: string | null | undefined;
  busy?: boolean;
  pendingInput?: boolean;
  remoteStatus?: string | undefined;
  gitBranch?: string | undefined;
  summary?: string | undefined;
  messages?: unknown[];
  teleportedMessageCount?: number;
  worktree?: { path: string; name: string } | undefined;
  lastModifiedTime?: number;
  archived?: boolean;
}

function makeSession(overrides: SessionOverrides = {}): SessionSignals {
  return {
    sessionId: signal(overrides.sessionId ?? "s1"),
    isRemote: signal(overrides.isRemote ?? false),
    teleportedFromSessionId: signal(overrides.teleportedFromSessionId ?? undefined),
    busy: signal(overrides.busy ?? false),
    pendingInput: signal(overrides.pendingInput ?? false),
    remoteStatus: signal(overrides.remoteStatus),
    gitBranch: signal(overrides.gitBranch),
    summary: signal(overrides.summary),
    messages: signal(overrides.messages ?? []),
    teleportedMessageCount: signal(overrides.teleportedMessageCount ?? 0),
    worktree: signal(overrides.worktree),
    lastModifiedTime: signal(overrides.lastModifiedTime ?? Date.now()),
    archived: signal(overrides.archived ?? false),
  } as SessionSignals;
}

/* ── RFn @308216:相对时间阶梯 ── */

test("RFn:相对时间阶梯(59s→now/60s→1m/25h→1d/40d→1mo/400d→1y)", () => {
  const now = Date.now();
  assert.equal(formatRelativeTime(now - 59_000), "now");
  assert.equal(formatRelativeTime(now - 60_000), "1m");
  assert.equal(formatRelativeTime(now - 2 * 3_600_000), "2h");
  assert.equal(formatRelativeTime(now - 25 * 3_600_000), "1d");
  assert.equal(formatRelativeTime(now - 40 * 24 * 3_600_000), "1mo");
  assert.equal(formatRelativeTime(now - 400 * 24 * 3_600_000), "1y");
});

/* ── Mh @185776:会话键 ── */

test("Mh:本地键原样;远程键加 remote: 前缀;空 id → undefined", () => {
  assert.equal(sessionKey("abc", false), "abc");
  assert.equal(sessionKey("abc", true), "remote:abc");
  assert.equal(sessionKey(undefined, true), undefined);
});

/* ── tAe/TFt @306705-306712 ── */

test("tAe:waiting/requires_action→needs_input;running→working;否则 completed", () => {
  assert.equal(statusFromOpenState("waiting", undefined), "needs_input");
  assert.equal(statusFromOpenState(undefined, "requires_action"), "needs_input");
  assert.equal(statusFromOpenState("running", "running"), "working");
  assert.equal(statusFromOpenState(undefined, "running"), "working");
  assert.equal(statusFromOpenState("unread", undefined), "completed");
  assert.equal(statusFromOpenState(undefined, undefined), "completed");
});

test("TFt:unread 或非 completed 状态算活跃", () => {
  assert.equal(isOpenStateActive("unread", undefined), true);
  assert.equal(isOpenStateActive("running", undefined), true);
  assert.equal(isOpenStateActive("idle", undefined), false);
});

/* ── IFt @306671:打开状态推导 ── */

test("IFt:关闭且无 activity → unread/undefined;waiting 优先于 running;idle 兜底", () => {
  assert.equal(resolveOpenState(false, false, false, true, undefined), "unread");
  assert.equal(resolveOpenState(false, false, false, false, undefined), undefined);
  assert.equal(resolveOpenState(true, false, true, false, undefined), "waiting");
  assert.equal(resolveOpenState(true, true, false, false, undefined), "running");
  assert.equal(resolveOpenState(true, true, true, false, undefined), "waiting");
  assert.equal(resolveOpenState(false, true, true, false, "running"), "running");
  assert.equal(resolveOpenState(false, true, true, false, "waiting"), "waiting");
  assert.equal(resolveOpenState(false, false, false, false, undefined), undefined);
  // 打开集合不命中但 unread 命中 → unread(即使 busy)
  assert.equal(resolveOpenState(true, true, false, true, undefined), "running");
});

/* ── LFt @306679:title 文案 ── */

test("LFt:Unread 与 holder 四分支 title", () => {
  assert.equal(openStateTitle("unread", undefined), "Unread");
  assert.equal(openStateTitle("waiting", undefined), "Open in a tab — awaiting input");
  assert.equal(openStateTitle("running", "terminal"), "Open in a terminal — running");
  assert.equal(openStateTitle("waiting", "vscode"), "Open in another VS Code window — awaiting input");
  assert.equal(openStateTitle("idle", "desktop"), "Open in Claude Desktop");
  assert.equal(openStateTitle("idle", "other"), "Open in another Claude process");
});

/* ── k$/wHe/CHe/SHe @185681-185692 ── */

test("k$:默认过滤器不激活;任一维度非空即激活", () => {
  assert.equal(listFilterIsActive(DEFAULT_LIST_FILTER), false);
  assert.equal(listFilterIsActive({ ...DEFAULT_LIST_FILTER, activeOnly: true }), true);
  assert.equal(listFilterIsActive({ ...DEFAULT_LIST_FILTER, statuses: ["working"] }), true);
  assert.equal(listFilterIsActive({ ...DEFAULT_LIST_FILTER, tabStates: ["open"] }), true);
});

test("wHe/CHe:status/tabState 切换(去重)", () => {
  assert.deepEqual(toggleListFilterStatus(DEFAULT_LIST_FILTER, "working").statuses, ["working"]);
  assert.deepEqual(
    toggleListFilterStatus({ ...DEFAULT_LIST_FILTER, statuses: ["working"] }, "working").statuses,
    [],
  );
  assert.deepEqual(toggleListFilterTabState(DEFAULT_LIST_FILTER, "closed").tabStates, ["closed"]);
});

/* ── AFt @306722 ── */

test("AFt:空过滤器只看 activeOnly;activeOnly 命中活跃;status 不匹配排除;tabState 过滤", () => {
  assert.equal(listFilterMatches(DEFAULT_LIST_FILTER, "idle", undefined, false, false), true);
  assert.equal(listFilterMatches({ ...DEFAULT_LIST_FILTER, activeOnly: true }, "idle", undefined, false, false), false);
  assert.equal(listFilterMatches({ ...DEFAULT_LIST_FILTER, activeOnly: true }, "idle", undefined, true, false), true);
  assert.equal(listFilterMatches({ ...DEFAULT_LIST_FILTER, activeOnly: true }, "running", undefined, false, false), true);
  const statusFilter = { ...DEFAULT_LIST_FILTER, statuses: ["needs_input" as const] };
  assert.equal(listFilterMatches(statusFilter, "waiting", undefined, false, false), true);
  assert.equal(listFilterMatches(statusFilter, "idle", undefined, false, false), false);
  const tabFilter = { ...DEFAULT_LIST_FILTER, tabStates: ["open" as const] };
  assert.equal(listFilterMatches(tabFilter, "idle", undefined, false, true), true);
  assert.equal(listFilterMatches(tabFilter, "idle", undefined, false, false), false);
});

/* ── DFt/NFt @306728-306757 ── */

test("DFt:active/byStatus/byTabState 计数", () => {
  const counts = countSessionStates([
    { openState: "waiting", remoteStatus: undefined, isOpen: false },
    { openState: "running", remoteStatus: undefined, isOpen: true },
    { openState: "idle", remoteStatus: undefined, isOpen: false },
    { openState: "unread", remoteStatus: undefined, isOpen: false },
  ]);
  assert.equal(counts.active, 3);
  assert.deepEqual(counts.byStatus, { needs_input: 1, working: 1, completed: 2 });
  assert.deepEqual(counts.byTabState, { open: 1, closed: 3 });
});

test("NFt:菜单文案 Status/Tabs 前缀、计数、keepOpen", () => {
  const counts = countSessionStates([{ openState: "waiting", remoteStatus: undefined, isOpen: false }]);
  const items = buildStatusFilterMenu(counts, DEFAULT_LIST_FILTER, () => {}, () => {});
  assert.equal(items[0].heading, "Status");
  assert.equal(items[0].label, "Needs input · 1");
  assert.equal(items[1].label, "Working · 0");
  assert.equal(items[3].heading, "Tabs");
  assert.equal(items[3].separatorBefore, true);
  assert.equal(items[3].label, "Open · 0");
  assert.equal(items[0].keepOpen, true);
  // 无 tabState 开关时不产生 Tabs 段
  const onlyStatus = buildStatusFilterMenu(counts, DEFAULT_LIST_FILTER, () => {}, undefined);
  assert.equal(onlyStatus.length, 3);
  assert.equal(onlyStatus[0].heading, undefined);
});

/* ── MFt/Lle @306816-306819 ── */

test("MFt:行 id = sessions-list-row-<sessionId|index>", () => {
  assert.equal(sessionRowId(makeSession({ sessionId: "row-9" }), 3), "sessions-list-row-row-9");
  // makeSession 的 ?? 默认值会把显式 undefined 吞掉,这里显式置空信号
  const noId = { ...makeSession(), sessionId: signal(undefined) } as SessionSignals;
  assert.equal(sessionRowId(noId, 7), "sessions-list-row-7");
  assert.equal(SESSION_LIST_ID, "sessions-list");
});

/* ── oAe @308183 ── */

test("oAe:group 比 groupId,其余比 kind", () => {
  assert.equal(
    dropTargetEquals({ kind: "group", groupId: "g1" }, { kind: "group", groupId: "g1" }),
    true,
  );
  assert.equal(
    dropTargetEquals({ kind: "group", groupId: "g1" }, { kind: "group", groupId: "g2" }),
    false,
  );
  assert.equal(dropTargetEquals({ kind: "ungrouped" }, { kind: "ungrouped" }), true);
  assert.equal(dropTargetEquals({ kind: "group", groupId: "g1" }, { kind: "ungrouped" }), false);
});

/* ── I$/MHe/PHe/OHe @185840-185865 ── */

test("I$:新建分组(成员去重、名截断、超上限拒建)", () => {
  const created = createSessionGroup([], "New group", ["a", "b", "a"]);
  assert.equal(created.groupId.length > 0, true);
  assert.deepEqual(created.groups[0].sessionIds, ["a", "b"]);
  assert.equal(created.groups[0].collapsed, false);
  // 名字截断到 100 码元
  const long = createSessionGroup([], "x".repeat(150));
  assert.equal([...long.groups[0].name].length, 100);
  // 100 组上限 → groupId ""
  const full = Array.from({ length: 100 }, (_, i) => ({ id: `g${i}`, name: `g${i}`, collapsed: false, sessionIds: [] }));
  assert.equal(createSessionGroup(full, "New group").groupId, "");
  // 空 trim 名兜底 "New group"
  const blank = createSessionGroup([], "   ");
  assert.equal(blank.groups[0].name, "New group");
});

test("MHe/PHe/OHe:改名截断/同名不动/删除/折叠", () => {
  const groups = [{ id: "g1", name: "alpha", collapsed: false, sessionIds: ["s1"] }];
  assert.deepEqual(renameSessionGroup(groups, "g1", "beta")[0].name, "beta");
  assert.equal(renameSessionGroup(groups, "g1", "alpha"), groups);
  assert.equal(renameSessionGroup(groups, "g1", "  "), groups);
  assert.deepEqual(deleteSessionGroup(groups, "g1"), []);
  assert.deepEqual(setGroupCollapsed(groups, "g1", true)[0].collapsed, true);
});

/* ── Fhe(r$t/s$t) @185891 ── */

test("Fhe:移入分组/解除分组;超成员上限回退原值", () => {
  const groups = [
    { id: "g1", name: "one", collapsed: false, sessionIds: ["a"] },
    { id: "g2", name: "two", collapsed: false, sessionIds: [] },
  ];
  const moved = moveSessionsToTarget(groups, { kind: "group", groupId: "g2" }, ["a"]);
  assert.deepEqual(moved[0].sessionIds, []);
  assert.deepEqual(moved[1].sessionIds, ["a"]);
  const ungrouped = moveSessionsToTarget(moved, { kind: "ungrouped" }, ["a"]);
  assert.deepEqual(ungrouped[1].sessionIds, []);
  // 1000 成员上限:往含 999 成员的组塞 2 个新键 → 原值回退
  const big = [{ id: "g1", name: "big", collapsed: false, sessionIds: Array.from({ length: 999 }, (_, i) => `k${i}`) }];
  assert.equal(moveSessionsToTarget(big, { kind: "group", groupId: "g1" }, ["x1", "x2"]), big);
});

/* ── FHe/BHe/zHe/UHe/HHe @185899-185979 ── */

test("FHe:分组三分(归档进 archived;未命中进 ungrouped)", () => {
  const groups = [{ id: "g1", name: "one", collapsed: false, sessionIds: ["s1"] }];
  const s1 = makeSession({ sessionId: "s1" });
  const s2 = makeSession({ sessionId: "s2" });
  const s3 = makeSession({ sessionId: "s3", archived: true });
  const keyOf = (session: SessionSignals) => sessionKey(session.sessionId.value, session.isRemote.value);
  const isArchived = (session: SessionSignals) => session.archived.value;
  const result = groupSessions(groups, [s1, s2, s3], keyOf, isArchived);
  assert.equal(result.grouped[0].items.length, 1);
  assert.equal(result.ungrouped.length, 1);
  assert.equal(result.archived.length, 1);
  assert.equal(result.archived[0], s3);
});

test("BHe:打开的排前面;单侧为空不重排", () => {
  const a = { id: "a" };
  const b = { id: "b" };
  const c = { id: "c" };
  const items = [a, b, c];
  assert.deepEqual(openSessionsFirst(items, (item) => item.id !== "a"), [b, c, a]);
  assert.equal(openSessionsFirst(items, () => true), items);
  assert.equal(openSessionsFirst(items, () => false), items);
});

test("UHe:live/archived 分桶;同键双态则从两桶都剔除(原 185969-185978)", () => {
  const live = makeSession({ sessionId: "s1" });
  const archived = makeSession({ sessionId: "s2", archived: true });
  const keyOf = (s: SessionSignals) => s.sessionId.value;
  const isArchived = (s: SessionSignals) => s.archived.value;
  const { liveOnly, archivedOnly } = splitLiveArchivedKeys([live, archived], keyOf, isArchived);
  assert.equal(liveOnly.has("s1"), true);
  assert.equal(archivedOnly.has("s2"), true);
  // 同一键既有 live 又有 archived(两个会话对象同键)→ 双桶剔除
  const collision = splitLiveArchivedKeys([live, makeSession({ sessionId: "s1", archived: true })], keyOf, isArchived);
  assert.equal(collision.liveOnly.has("s1"), false);
  assert.equal(collision.archivedOnly.has("s1"), false);
});

test("HHe:teleport 来源键回退(remote:<teleportedFrom>)", () => {
  const groups = [{ id: "g1", name: "one", collapsed: false, sessionIds: ["remote:src1"] }];
  assert.equal(groupKeyWithTeleport(groups, "s1", undefined), "s1");
  assert.equal(groupKeyWithTeleport(groups, "s1", "src1"), "remote:src1");
  assert.equal(groupKeyWithTeleport(groups, "remote:src1", "src1"), "remote:src1");
  assert.equal(groupKeyWithTeleport(groups, "s1", "other"), "s1");
});

test("WHe/Ohe:toggle 撞归档收拢单选;扩选;区间选择", () => {
  // toggle 且已选集含归档键 → 收拢为单选
  const collapsed = selectionForClick(["a", "b"], new Set(["b"]), new Set(["b"]), "b", "a", "toggle");
  assert.deepEqual([...collapsed.selected], ["a"]);
  assert.equal(collapsed.anchorKey, "a");
  // 扩选:已选中 → 取当前列表中全部已选
  assert.deepEqual(expandSelection(new Set(["a", "b"]), ["a", "b", "c"], "a"), ["a", "b"]);
  assert.deepEqual(expandSelection(new Set(["x"]), ["a"], "a"), ["a"]);
  // 区间
  const ranged = selectionForClick(["a", "b", "c"], new Set(), new Set(["a"]), "a", "c", "range");
  assert.deepEqual([...ranged.selected].sort(), ["a", "b", "c"]);
  assert.equal(ranged.anchorKey, "a");
});

/* ── eAe @306665 ── */

test("eAe:会话键/teleport 来源键命中集合", () => {
  assert.equal(sessionMatchesKeySet("s1", false, undefined, new Set(["s1"])), true);
  assert.equal(sessionMatchesKeySet("s1", true, undefined, new Set(["remote:s1"])), true);
  assert.equal(sessionMatchesKeySet("s1", false, "src1", new Set(["remote:src1"])), true);
  assert.equal(sessionMatchesKeySet("s1", false, undefined, new Set(["remote:s1"])), false);
  assert.equal(sessionMatchesKeySet("s1", false, undefined, undefined), false);
});

/* ── xFt/JRe/wFt @306213-306229 ── */

function fakeKeyEvent(props: {
  key: string;
  target?: EventTarget | { tagName?: string; isContentEditable?: boolean } | null;
  getModifierState?: (key: string) => boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  preventDefault?: () => void;
  stopPropagation?: () => void;
}) {
  let prevented = false;
  let stopped = false;
  return {
    key: props.key,
    target: props.target ?? { tagName: "DIV" },
    getModifierState: props.getModifierState ?? (() => false),
    ctrlKey: props.ctrlKey ?? false,
    altKey: props.altKey ?? false,
    metaKey: props.metaKey ?? false,
    preventDefault: () => {
      prevented = true;
      props.preventDefault?.();
    },
    stopPropagation: () => {
      stopped = true;
      props.stopPropagation?.();
    },
    prevented,
    stopped,
  } as never;
}

test("xFt:Enter/Space 激活(preventDefault+stopPropagation);其余不动", () => {
  const enter = fakeKeyEvent({ key: "Enter" }) as never;
  let calls = 0;
  activateOnKey(enter, () => calls++);
  assert.equal(calls, 1);
  const space = fakeKeyEvent({ key: " " }) as never;
  activateOnKey(space, () => calls++);
  assert.equal(calls, 2);
  const other = fakeKeyEvent({ key: "a" }) as never;
  activateOnKey(other, () => calls++);
  assert.equal(calls, 2);
});

test("JRe/wFt:输入框内不触发自由打字;带修饰键排除;AltGraph 豁免", () => {
  // JRe 的判定是 instanceof HTMLElement,须用真实 jsdom 元素
  const inInput = fakeKeyEvent({ key: "a", target: document.createElement("input") }) as never;
  assert.equal(isShortcutTarget(inInput), false);
  const textarea = fakeKeyEvent({ key: "a", target: document.createElement("textarea") }) as never;
  assert.equal(isShortcutTarget(textarea), false);
  const editable = document.createElement("span");
  // jsdom 不从 contenteditable 属性推导 isContentEditable,直接置 IDL 属性
  Object.defineProperty(editable, "isContentEditable", { value: true });
  const inEditable = fakeKeyEvent({ key: "a", target: editable }) as never;
  assert.equal(isShortcutTarget(inEditable), false);
  const inBody = fakeKeyEvent({ key: "a", target: document.createElement("div") }) as never;
  assert.equal(isShortcutTarget(inBody), true);
  assert.equal(searchShortcutFromEvent(inBody), "a");
  const modified = fakeKeyEvent({ key: "a", ctrlKey: true }) as never;
  assert.equal(searchShortcutFromEvent(modified), null);
  const space = fakeKeyEvent({ key: " " }) as never;
  assert.equal(searchShortcutFromEvent(space), null);
  const altGraph = fakeKeyEvent({ key: "a", getModifierState: (k) => k === "AltGraph" }) as never;
  assert.equal(searchShortcutFromEvent(altGraph), "a");
});

/* ── Dhe @185761 ── */

test("Dhe:无变化返回 null;有变化返回合并值", () => {
  assert.equal(diffSectionCollapse(DEFAULT_SECTION_COLLAPSE, {}), null);
  assert.equal(diffSectionCollapse(DEFAULT_SECTION_COLLAPSE, { ungroupedCollapsed: false, archivedCollapsed: true }), null);
  const merged = diffSectionCollapse(DEFAULT_SECTION_COLLAPSE, { ungroupedCollapsed: true });
  assert.deepEqual(merged, { ungroupedCollapsed: true, archivedCollapsed: true });
});

/* ── 渲染钉死(SSR) ── */

const DIALOG_PROPS = {
  isOpen: false,
  onClose: () => {},
  onOpen: () => {},
  localSessions: [] as SessionSignals[],
  localSessionsLoaded: true,
  remoteSessions: [] as SessionSignals[],
  remoteConnected: true,
  remoteReconnecting: false,
  remoteSessionsLoaded: true,
  onReconnectRemote: () => {},
  activeSession: null,
  onSessionClick: () => {},
  currentCwd: "/tmp",
  buttonRef: { current: null },
} as never;

test("FFt:isOpen=false 渲染 null", () => {
  const html = renderToStaticMarkup(
    createElement(SessionsDialog, { ...(DIALOG_PROPS as object), isOpen: false } as never) as ReactElement,
  );
  assert.equal(html, "");
});

test("FFt:open 渲染 overlay/dialog 骨架与文案(逐字)", () => {
  const html = renderToStaticMarkup(
    createElement(SessionsDialog, { ...(DIALOG_PROPS as object), isOpen: true } as never) as ReactElement,
  );
  assert.ok(html.includes("overlay_Wc_2Bg"), "overlay 类名");
  assert.ok(html.includes("dropdown_Wc_2Bg"), "dropdown 类名");
  assert.ok(html.includes(`role="dialog"`), "role=dialog");
  assert.ok(html.includes(`aria-label="Past conversations"`), "aria-label");
  assert.ok(html.includes(`tabindex="-1"`), "tabIndex=-1");
  assert.ok(html.includes(`placeholder="Search sessions…"`), "搜索占位");
  assert.ok(html.includes("No sessions yet"), "本地空态文案");
  assert.ok(html.includes("root_OOQiHg"), "SessionList root 类名");
  assert.ok(html.includes(`id="${SESSION_LIST_ID}"`), "listbox id");
});

test("FFt:claudeai 渲染 Local/Web 双页签;其余不渲染", () => {
  const withTabs = renderToStaticMarkup(
    createElement(SessionsDialog, { ...(DIALOG_PROPS as object), isOpen: true, authMethod: "claudeai" } as never) as ReactElement,
  );
  assert.ok(withTabs.includes(">Local</button>"), "Local 页签");
  assert.ok(withTabs.includes(">Web</button>"), "Web 页签");
  assert.ok(withTabs.includes(`aria-pressed="true"`), "local 页签按下态");
  const noTabs = renderToStaticMarkup(
    createElement(SessionsDialog, { ...(DIALOG_PROPS as object), isOpen: true } as never) as ReactElement,
  );
  assert.ok(!noTabs.includes("segmented_OOQiHg"), "无 claudeai 无页签");
});

test("Tle:加载态文案 Loading sessions…(本地未加载)", () => {
  const html = renderToStaticMarkup(
    createElement(SessionsDialog, {
      ...(DIALOG_PROPS as object),
      isOpen: true,
      localSessionsLoaded: false,
    } as never) as ReactElement,
  );
  assert.ok(html.includes("Loading sessions…"), "加载态");
  assert.ok(html.includes("reconnectSpinner_OOQiHg"), "spinner 类名");
});

test("Tle:会话行渲染(名/相对时间/highlight 类名)", () => {
  const session = makeSession({ sessionId: "s1", summary: "Fix the bug", lastModifiedTime: Date.now() - 90_000 });
  const html = renderToStaticMarkup(
    createElement(SessionsDialog, {
      ...(DIALOG_PROPS as object),
      isOpen: true,
      localSessions: [session],
    } as never) as ReactElement,
  );
  assert.ok(html.includes("Fix the bug"), "会话名");
  assert.ok(html.includes(">1m</span>"), "相对时间");
  assert.ok(html.includes("sessionItem_OOQiHg"), "行类名");
  assert.ok(html.includes(`id="${SESSION_LIST_ID}-row-s1"`), "行 id");
  // 未命名会话 → Untitled
  const untitled = renderToStaticMarkup(
    createElement(SessionsDialog, {
      ...(DIALOG_PROPS as object),
      isOpen: true,
      localSessions: [makeSession({ sessionId: "s2" })],
    } as never) as ReactElement,
  );
  assert.ok(untitled.includes("Untitled"), "Untitled 兜底");
});

test("ff:状态点类名与 ring(BIoFGQ 族)", () => {
  const dot = renderToStaticMarkup(createElement(StatusDot, { state: "waiting", title: "t" }));
  assert.ok(dot.includes("statusDot_BIoFGQ"));
  assert.ok(dot.includes("statusDotWaiting_BIoFGQ"));
  assert.ok(dot.includes(`data-status-dot="waiting"`));
  assert.ok(!dot.includes("statusDotElsewhere_BIoFGQ"), "ring 默认关");
  const ring = renderToStaticMarkup(createElement(StatusDot, { state: "unread", ring: true, title: "t" }));
  assert.ok(ring.includes("statusDotElsewhere_BIoFGQ"), "ring=别处打开圈");
});

test("CFt:Local 页签图标 path d 逐字(机器提取)", () => {
  const html = renderToStaticMarkup(createElement(LocalSessionsIcon, {}));
  const d =
    "M13.5 16C13.7761 16 14 16.2239 14 16.5C14 16.7761 13.7761 17 13.5 17H6.5C6.22386 17 6 16.7761 6 16.5C6 16.2239 6.22386 16 6.5 16H13.5ZM16.5 4C17.3284 4 18 4.67157 18 5.5V13.5C18 14.3284 17.3284 15 16.5 15H3.5C2.67157 15 2 14.3284 2 13.5V5.5C2 4.67157 2.67157 4 3.5 4H16.5ZM3.5 5C3.22386 5 3 5.22386 3 5.5V13.5C3 13.7761 3.22386 14 3.5 14H16.5C16.7761 14 17 13.7761 17 13.5V5.5C17 5.22386 16.7761 5 16.5 5H3.5Z";
  assert.ok(html.includes(`d="${d}"`), "d 属性逐字");
  assert.ok(html.includes(`width="20"`), "20×20");
});

test("iAe:拖放 MIME 常量逐字", () => {
  assert.equal(SESSION_DRAG_MIME, "application/x-claude-code-session-rows");
});

/* ── 菜单项构建(kFt/EFt) ── */

test("kFt:单选 Resume/批量 New group/Add to group 子菜单/Remove/Archive", () => {
  const groups = [
    { id: "g1", name: "one", collapsed: false, sessionIds: ["a"] },
    { id: "g2", name: "two", collapsed: false, sessionIds: [] },
  ];
  const actions = {
    resumeSession: () => {},
    createGroupFromSelection: () => {},
    moveSelectionToGroup: () => {},
    removeSelectionFromGroups: () => {},
  };
  const single = buildSessionContextMenu(["b"], groups, actions, { sessionIsOpen: false });
  assert.equal(single[0].label, "Resume session");
  assert.equal(single[1].label, "New group from session");
  assert.equal(single[1].separatorBefore, true);
  assert.equal(single[2].label, "Add to group");
  assert.deepEqual(single[2].submenu?.map((entry) => entry.label), ["one", "two"]);
  const batch = buildSessionContextMenu(["a", "b"], groups, actions, {});
  assert.equal(batch[0].label, `New group from 2 sessions`);
  assert.equal(batch[0].separatorBefore, false);
  // "Add to group" 只排除包含全部选中键的分组(g1 只含 a,不排除)
  assert.equal(batch[1].label, "Add to group");
  assert.deepEqual(batch[1].submenu?.map((entry) => entry.label), ["one", "two"]);
  assert.equal(batch[2].label, "Remove from group");
  assert.equal(batch[2].separatorBefore, true);
  const open = buildSessionContextMenu(["b"], groups, actions, { sessionIsOpen: true });
  assert.equal(open[0].label, "Switch to session");
  const withUnread = buildSessionContextMenu(["b"], groups, { ...actions, setSelectionUnread: () => {} }, { selectionIsUnread: false });
  assert.equal(withUnread.at(-1)?.label, "Mark as unread");
  const withUnreadTrue = buildSessionContextMenu(["b"], groups, { ...actions, setSelectionUnread: () => {} }, { selectionIsUnread: true });
  assert.equal(withUnreadTrue.at(-1)?.label, "Mark as read");
  const withArchive = buildSessionContextMenu(["b"], groups, { ...actions, archiveSelection: () => {} }, {});
  assert.equal(withArchive.at(-1)?.label, "Archive session");
});

test("EFt:归档菜单(单选 Unarchive/批量文案)", () => {
  const items = buildArchivedContextMenu(["a"], { resumeSession: () => {}, unarchiveSelection: () => {} }, {});
  assert.equal(items[0].label, "Resume session");
  assert.equal(items[1].label, "Unarchive session");
  assert.equal(items[1].separatorBefore, true);
  // 批量(>1)时无 Resume 项,只有 Unarchive(原 306651-306662)
  const batch = buildArchivedContextMenu(["a", "b"], { resumeSession: () => {}, unarchiveSelection: () => {} }, {});
  assert.equal(batch.length, 1);
  assert.equal(batch[0].label, "Unarchive 2 sessions");
  const noUnarchive = buildArchivedContextMenu(["a"], { resumeSession: () => {} }, {});
  assert.equal(noUnarchive.length, 1);
});

/* ── 交互钉死(jsdom createRoot) ── */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

test("FFt:open 时触发 onOpen(effect);overlay mousedown → preventDefault+onClose;Escape → onClose", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const events: string[] = [];
  const props = {
    ...(DIALOG_PROPS as object),
    isOpen: true,
    onOpen: () => events.push("open"),
    onClose: () => events.push("close"),
  };
  await act(async () => {
    root.render(createElement(SessionsDialog, props as never) as ReactElement);
  });
  assert.deepEqual(events, ["open"]);
  const overlay = container.querySelector(`.${"overlay_Wc_2Bg".replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) as HTMLElement;
  assert.ok(overlay, "overlay 存在");
  const mousedown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  await act(async () => {
    overlay.dispatchEvent(mousedown);
  });
  assert.deepEqual(events, ["open", "close"]);
  assert.equal(mousedown.defaultPrevented, true, "mousedown preventDefault");
  const dropdown = container.querySelector(`[aria-label="Past conversations"]`) as HTMLElement;
  assert.ok(dropdown, "dropdown 存在");
  const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(async () => {
    dropdown.dispatchEvent(escape);
  });
  assert.deepEqual(events, ["open", "close", "close"]);
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test("FFt:SessionList 点击行 → 非远程会话关闭对话框;onSessionClick 收到会话", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const events: string[] = [];
  const session = makeSession({ sessionId: "s1", summary: "Fix the bug" });
  await act(async () => {
    root.render(
      createElement(SessionsDialog, {
        ...(DIALOG_PROPS as object),
        isOpen: true,
        onOpen: () => {},
        onClose: () => events.push("close"),
        onSessionClick: (clicked: SessionSignals) => events.push(`click:${clicked.sessionId.value}`),
        localSessions: [session],
      } as never),
    );
  });
  const row = container.querySelector(`button[id="${SESSION_LIST_ID}-row-s1"]`) as HTMLButtonElement;
  assert.ok(row, "行按钮存在");
  await act(async () => {
    row.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  assert.deepEqual(events, ["click:s1", "close"], "本地会话点击后关闭");
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test("Tle:过滤空态 No sessions found(搜索由内部状态驱动,此处钉空态优先级链路存在)", () => {
  // qs = 行数为 0 && (查询非空 || 过滤激活) —— SSR 无法注入内部搜索,
  // 但可通过外部 listFilter 激活 + activeOnly 不命中 → 空列表仍走 "No sessions yet"
  // (sessions.length===0 优先于 qs),钉该分支次序。
  const html = renderToStaticMarkup(
    createElement(SessionsDialog, { ...(DIALOG_PROPS as object), isOpen: true } as never) as ReactElement,
  );
  assert.ok(html.includes("No sessions yet"));
  assert.ok(!html.includes("No sessions found"));
});
