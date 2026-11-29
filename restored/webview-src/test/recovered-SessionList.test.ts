/**
 * recovered-SessionList.test —— 语义钉死:SessionList(原 Tle @306839-307887)
 * 及其内部簇/依赖(纯函数逐字对齐 + 渲染语义)。
 *
 * 期望值全部由原 bundle 逐字推导(restored/webview/index.pretty.js 行号见断言旁),
 * 不是「看着对」。分组/选择/过滤纯函数簇 @185660-185985;
 * 子系统 QRe/xFt/wFt/JRe @306196-306243;IFt/LFt/tAe/TFt/RFt/AFt/DFt/NFt
 * @306671-306757;kFt/EFt @306602-306664;MFt @306817;HA/_f/oAe/RFn @308179-308229。
 * 渲染断言针对 SessionList/SessionRow/GroupHeader 的原版文案与结构。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act } from "react";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";

import "./setup";

/* setup.ts 注入 window/document 但未把 DOM 构造器提到 globalThis;
 * 组件函数体内引用裸 HTMLElement/Node/事件构造器(与原 bundle 一致),
 * 这里从 jsdom window 补齐(仅测试环境)。 */
const __domWindow = (globalThis as unknown as { window: Window }).window as unknown as Record<string, unknown>;
for (const __key of [
  "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLSpanElement",
  "HTMLButtonElement", "HTMLDivElement", "HTMLMarkElement",
  "Node", "Element", "Event", "CustomEvent",
  "KeyboardEvent", "MouseEvent", "FocusEvent", "WheelEvent", "DragEvent",
  "DataTransfer", "DataTransferItem", "DataTransferItemList", "Range", "Selection",
]) {
  const existing = globalThis as unknown as Record<string, unknown>;
  if (existing[__key] === undefined && __domWindow[__key] !== undefined)
    existing[__key] = __domWindow[__key];
}
// jsdom 未实现 scrollIntoView;原版锚定/滚动 effect(Tle @307163/@307169)直接调用,
// 测试环境补 noop(浏览器端为原生实现)
{
  const htmlCtor = (globalThis as unknown as { HTMLElement?: { prototype: Record<string, unknown> } }).HTMLElement;
  if (htmlCtor && typeof htmlCtor.prototype.scrollIntoView === "undefined")
    htmlCtor.prototype.scrollIntoView = () => {};
}

import {
  SessionList,
  SessionRow,
  GroupHeader,
  ContextFloatingMenu,
  SessionFocusModel,
  sessionKey,
  truncateGroupName,
  dedupeInOrder,
  removeFromGroups,
  createGroup,
  renameGroup,
  deleteGroup,
  toggleGroupCollapse,
  insertIntoGroup,
  removeFromAllGroups,
  gatherSelectionKeys,
  applySessionDrop,
  groupSessions,
  partitionOpenFirst,
  pruneGroupedForFilter,
  resolveTeleportedKey,
  rangeSelection,
  selectionFromEvent,
  splitLiveArchived,
  DEFAULT_SECTION_STATE,
  mergeSectionState,
  mergedSectionStateOrSame,
  DEFAULT_LIST_FILTER,
  filterIsCustomized,
  toggleStatusInFilter,
  toggleTabStateInFilter,
  isPlainKeyTarget,
  printableQueryKey,
  activateOnSpaceEnter,
  resolveOpenState,
  openStateAriaTitle,
  resolveWorkingStatus,
  openStateActive,
  tabStateOf,
  matchesListFilter,
  countActiveStates,
  buildStatusFilterMenu,
  sessionRowDomId,
  buildSessionMenuItems,
  buildArchivedMenuItems,
  sessionDisplayName,
  dropTargetEquals,
  sessionIsArchived,
  relativeTime,
  STATUS_VALUES,
  TAB_STATE_VALUES,
} from "../components/recovered/SessionList";
import type {
  GroupedSessions,
  SessionGroup,
  SessionListItem,
  SessionMenuEntry,
} from "../components/recovered/SessionList";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* ── 测试脚手架 ────────────────────────────────────────────────────── */

/** 最小会话桩(信号形 { value };Tle 只读 .value) */
function makeSession(overrides: Partial<SessionListItem> & { id?: string } = {}): SessionListItem {
  const id = overrides.id;
  delete overrides.id;
  return {
    sessionId: { value: id },
    summary: { value: undefined },
    messages: { value: [] },
    busy: { value: false },
    pendingInput: { value: false },
    isRemote: { value: false },
    remoteStatus: { value: undefined },
    gitBranch: { value: undefined },
    teleportedFromSessionId: { value: undefined },
    teleportedMessageCount: { value: 0 },
    archived: { value: false },
    worktree: { value: undefined },
    lastModifiedTime: { value: Date.now() },
    ...overrides,
  } as SessionListItem;
}

function group(id: string, name: string, sessionIds: string[], collapsed = false): SessionGroup {
  return { id, name, collapsed, sessionIds };
}

function renderToString(element: ReactElement): string {
  const container = document.createElement("div");
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(element);
  });
  const html = container.innerHTML; // act 回调结束后 DOM 已提交
  act(() => {
    root!.unmount();
  });
  container.remove();
  return html;
}

/* ── 会话键 / 组名 / 去重(Mh/Mhe/VHe)──────────────────────────────── */

test("sessionKey(Mh @185776):无 id → undefined;远端加 remote: 前缀", () => {
  assert.equal(sessionKey(undefined, false), undefined);
  assert.equal(sessionKey("", true), undefined);
  assert.equal(sessionKey("abc", false), "abc");
  assert.equal(sessionKey("abc", true), "remote:abc");
});

test("truncateGroupName(Mhe @185773):按码点截到 100;空串原样", () => {
  assert.equal(truncateGroupName("x".repeat(100)), "x".repeat(100));
  assert.equal(truncateGroupName("x".repeat(101)), "x".repeat(100));
  // 码点级截断:emoji 是单个码点
  const emoji = "🤖".repeat(101);
  assert.equal([...truncateGroupName(emoji)].length, 100);
  assert.equal(truncateGroupName(""), "");
});

test("dedupeInOrder(VHe @185980):保序去重", () => {
  assert.deepEqual(dedupeInOrder(["b", "a", "b", "c", "a"]), ["b", "a", "c"]);
  assert.deepEqual(dedupeInOrder([]), []);
});

/* ── 分组操作(I$/MHe/PHe/OHe/hN/r$t/s$t/Fhe)────────────────────── */

test("hN/removeFromGroups(@185829):空集/无交集 → null;有交集 → 新组数组", () => {
  const groups = [group("g1", "A", ["s1", "s2"]), group("g2", "B", ["s3"])];
  assert.equal(removeFromGroups(groups, []), null);
  assert.equal(removeFromGroups(groups, ["s9"]), null);
  const next = removeFromGroups(groups, ["s2", "s3"]);
  assert.notEqual(next, null);
  assert.deepEqual(next, [
    { id: "g1", name: "A", collapsed: false, sessionIds: ["s1"] },
    { id: "g2", name: "B", collapsed: false, sessionIds: [] },
  ]);
});

test("I$/createGroup(@185840):入选键移出旧组并进新组(去重保序);空名 → New group", () => {
  const groups = [group("g1", "A", ["s1", "s2"])];
  const { groups: next, groupId } = createGroup(groups, "  Team  ", ["s2", "s2", "s3"]);
  assert.ok(groupId);
  assert.deepEqual(next, [
    { id: "g1", name: "A", collapsed: false, sessionIds: ["s1"] },
    { id: groupId, name: "Team", collapsed: false, sessionIds: ["s2", "s3"] },
  ]);
});

test("I$/createGroup(@185840):100 组上限 → groupId 空串且数组同引用", () => {
  const many: SessionGroup[] = Array.from({ length: 100 }, (_, i) => group(`g${i}`, `G${i}`, []));
  const result = createGroup(many, "Team");
  assert.equal(result.groupId, "");
  assert.equal(result.groups, many);
});

test("I$/createGroup(@185840):1000 键上限 → groupId 空串", () => {
  const filled = Array.from({ length: 1000 }, (_, i) => `s${i}`);
  const result = createGroup([group("g1", "A", filled)], "Team", ["x"]);
  assert.equal(result.groupId, "");
});

test("I$/createGroup(@185840):组名按码点截断 100", () => {
  const { groups } = createGroup([], "y".repeat(101));
  assert.equal(groups[0].name, "y".repeat(100));
});

test("MHe/renameGroup(@185853):空名/同名保持原引用;否则换名", () => {
  const groups = [group("g1", "A", []), group("g2", "B", [])];
  assert.equal(renameGroup(groups, "g1", "   "), groups);
  assert.equal(renameGroup(groups, "g1", "A"), groups);
  assert.equal(renameGroup(groups, "g9", "Z"), groups);
  const renamed = renameGroup(groups, "g1", "Renamed");
  assert.deepEqual(renamed.map((g) => g.name), ["Renamed", "B"]);
});

test("PHe/deleteGroup(@185860):按 id 过滤", () => {
  const groups = [group("g1", "A", []), group("g2", "B", [])];
  const next = deleteGroup(groups, "g1");
  assert.deepEqual(next.map((g) => g.id), ["g2"]);
});

test("OHe/toggleGroupCollapse(@185863):仅目标组改 collapsed", () => {
  const groups = [group("g1", "A", [], false), group("g2", "B", [], false)];
  const next = toggleGroupCollapse(groups, "g1", true);
  assert.equal(next[0].collapsed, true);
  assert.equal(next[1].collapsed, false);
});

test("r$t/insertIntoGroup(@185866):并键+移出他组;目标不存在 → 原引用", () => {
  const groups = [group("g1", "A", ["s1"]), group("g2", "B", ["s2"])];
  const next = insertIntoGroup(groups, "g2", ["s1", "s1"]);
  assert.deepEqual(next, [
    { id: "g1", name: "A", collapsed: false, sessionIds: [] },
    { id: "g2", name: "B", collapsed: false, sessionIds: ["s2", "s1"] },
  ]);
  assert.equal(insertIntoGroup(groups, "g9", ["s1"]), groups);
  // 新键全是重复 → 原引用
  assert.equal(insertIntoGroup(groups, "g2", ["s2"]), groups);
});

test("s$t/removeFromAllGroups(@185884):无变化保持原引用", () => {
  const groups = [group("g1", "A", ["s1"])];
  assert.equal(removeFromAllGroups(groups, ["s9"]), groups);
  assert.deepEqual(removeFromAllGroups(groups, ["s1"]), [
    { id: "g1", name: "A", collapsed: false, sessionIds: [] },
  ]);
});

test("Fhe/applySessionDrop(@185891):group 目标移入,ungrouped 目标移出所有组", () => {
  const groups = [group("g1", "A", ["s1"]), group("g2", "B", [])];
  const toGroup = applySessionDrop(groups, { kind: "group", groupId: "g2" }, ["s1"]);
  assert.deepEqual(toGroup[1].sessionIds, ["s1"]);
  const toUngrouped = applySessionDrop(groups, { kind: "ungrouped" }, ["s1"]);
  assert.deepEqual(toUngrouped[0].sessionIds, []);
});

/* ── 选择簇(Ohe/a$t/WHe/UHe)────────────────────────────────────── */

test("Ohe/gatherSelectionKeys(@185887):未选中 → [key];选中 → 选择内可见键", () => {
  const selection = new Set(["k1", "k2"]);
  assert.deepEqual(gatherSelectionKeys(selection, ["k1", "k2", "k3"], "k3"), ["k3"]);
  assert.deepEqual(gatherSelectionKeys(selection, ["k1", "k3"], "k1"), ["k1"]);
});

test("a$t/rangeSelection(@185948):toggle 增删;range 区间;缺锚/缺键 → 单选", () => {
  const keys = ["a", "b", "c", "d"];
  const added = rangeSelection(keys, new Set(["a"]), "a", "c", "toggle");
  assert.deepEqual([...added.selected].sort(), ["a", "c"]);
  assert.equal(added.anchorKey, "c");
  const removed = rangeSelection(keys, new Set(["a", "c"]), "a", "c", "toggle");
  assert.deepEqual([...removed.selected].sort(), ["a"]);
  const ranged = rangeSelection(keys, new Set(), "b", "d", "range");
  assert.deepEqual([...ranged.selected], ["b", "c", "d"]);
  assert.equal(ranged.anchorKey, "b");
  const fallback = rangeSelection(keys, new Set(), null, "d", "range");
  assert.deepEqual([...fallback.selected], ["d"]);
  assert.equal(fallback.anchorKey, "d");
});

test("WHe/selectionFromEvent(@185962):toggle 且选择含守卫侧键 → 收敛为点击键", () => {
  const keys = ["a", "b"];
  const guard = new Set(["x"]); // 守卫集(对侧键)
  const collapsed = selectionFromEvent(keys, guard, new Set(["x"]), null, "b", "toggle");
  assert.deepEqual([...collapsed.selected], ["b"]);
  const normal = selectionFromEvent(keys, guard, new Set(["a"]), "a", "b", "range");
  assert.deepEqual([...normal.selected].sort(), ["a", "b"]);
});

test("UHe/splitLiveArchived(@185969):同键双侧存在时移除", () => {
  const live = makeSession({ id: "s1" });
  const archived = makeSession({ id: "s2", archived: { value: true } });
  const both = makeSession({ id: "s3", archived: { value: true } });
  const alsoLive = makeSession({ id: "s3" });
  const { liveOnly, archivedOnly } = splitLiveArchived(
    [live, archived, both, alsoLive],
    (s) => s.sessionId.value,
    (s) => s.archived.value,
  );
  assert.deepEqual([...liveOnly].sort(), ["s1"]);
  assert.deepEqual([...archivedOnly].sort(), ["s2"]);
});

/* ── 装配簇(FHe/BHe/zHe/HHe)────────────────────────────────────── */

test("FHe/groupSessions(@185899):按归属分组;归档分流;未命中 → ungrouped", () => {
  const groups = [group("g1", "A", ["s1"]), group("g2", "B", ["s2"])] as const;
  const s1 = makeSession({ id: "s1" });
  const s2 = makeSession({ id: "s2" });
  const s3 = makeSession({ id: "s3", archived: { value: true } });
  const result = groupSessions([...groups], [s1, s2, s3], (s) => s.sessionId.value, (s) => s.archived.value);
  assert.deepEqual(result.grouped, [
    { group: groups[0], items: [s1] },
    { group: groups[1], items: [s2] },
  ]);
  assert.deepEqual(result.ungrouped, []);
  assert.deepEqual(result.archived, [s3]);
});

test("BHe/partitionOpenFirst(@185921):两侧非空 → 命中在前;单侧空 → 原引用", () => {
  const items = [1, 2, 3, 4];
  assert.deepEqual(partitionOpenFirst(items, (n) => n % 2 === 0), [2, 4, 1, 3]);
  assert.equal(partitionOpenFirst(items, () => true), items);
  assert.equal(partitionOpenFirst(items, () => false), items);
});

test("zHe/pruneGroupedForFilter(@185929):成员全在过滤集且 0 条目的空组剪掉;重命名组保留", () => {
  // 直接构造装配结果:g2 的 sessionIds 落在过滤集内但 0 条目(teleport 换组场景)
  const g1 = group("g1", "A", ["s1"]);
  const g2 = group("g2", "B", ["s2"]);
  const s1 = makeSession({ id: "s1" });
  const s2 = makeSession({ id: "s2" });
  const base: GroupedSessions = {
    grouped: [
      { group: g1, items: [s1] },
      { group: g2, items: [] },
    ],
    ungrouped: [],
    archived: [],
  };
  const keyOf = (session: SessionListItem) => session.sessionId.value;
  // g2 成员(s2)在过滤集内且 0 条目 → 剪掉(@185935)
  const pruned = pruneGroupedForFilter(base, [s1, s2], keyOf, null);
  assert.deepEqual(pruned.grouped.map(({ group }) => group.id), ["g1"]);
  assert.notEqual(pruned, base);
  // 重命名组保留
  const kept = pruneGroupedForFilter(base, [s1, s2], keyOf, "g2");
  assert.deepEqual(kept.grouped.map(({ group }) => group.id), ["g1", "g2"]);
  // 成员不在过滤集内 → 保留
  const keptRemote = pruneGroupedForFilter(base, [s1], keyOf, null);
  assert.deepEqual(keptRemote.grouped.map(({ group }) => group.id), ["g1", "g2"]);
  // 无剪枝 → 原对象引用(@185939)
  const full = groupSessions([g1, group("g3", "C", [])], [s1, s2], keyOf);
  assert.equal(pruneGroupedForFilter(full, [s1, s2], keyOf, null), full);
});

test("HHe/resolveTeleportedKey(@185941):组内键直通;否则尝试 remote:<from>", () => {
  const groups = [group("g1", "A", ["s1", "remote:from1"])];
  assert.equal(resolveTeleportedKey(groups, "s1", "from9"), "s1");
  assert.equal(resolveTeleportedKey(groups, "s2", "from1"), "remote:from1");
  assert.equal(resolveTeleportedKey(groups, "s2", "from9"), "s2");
  assert.equal(resolveTeleportedKey(groups, "s2", null), "s2");
  assert.equal(resolveTeleportedKey(groups, undefined, "from1"), undefined);
});

/* ── 折叠/过滤族(Ok/Ahe/Dhe/rv/k$/wHe/CHe)────────────────────── */

test("Ok/DEFAULT_SECTION_STATE(@185741):ungrouped 展开归档折叠", () => {
  assert.deepEqual(DEFAULT_SECTION_STATE, { ungroupedCollapsed: false, archivedCollapsed: true });
});

test("Dhe/mergedSectionStateOrSame(@185761):无变化 → null;有变化 → 合并值", () => {
  assert.equal(mergedSectionStateOrSame(DEFAULT_SECTION_STATE, { ungroupedCollapsed: false }), null);
  assert.deepEqual(
    mergedSectionStateOrSame(DEFAULT_SECTION_STATE, { ungroupedCollapsed: true }),
    { ungroupedCollapsed: true, archivedCollapsed: true },
  );
  // Ahe @185758 合并语义
  assert.deepEqual(mergeSectionState(DEFAULT_SECTION_STATE, { archivedCollapsed: false }), {
    ungroupedCollapsed: false,
    archivedCollapsed: false,
  });
});

test("rv/DEFAULT_LIST_FILTER(@185661)与 k$/filterIsCustomized(@185681)", () => {
  assert.deepEqual(DEFAULT_LIST_FILTER, { activeOnly: false, statuses: [], tabStates: [] });
  assert.equal(filterIsCustomized(DEFAULT_LIST_FILTER), false);
  assert.equal(filterIsCustomized({ ...DEFAULT_LIST_FILTER, activeOnly: true }), true);
  assert.equal(
    filterIsCustomized({ ...DEFAULT_LIST_FILTER, statuses: ["working"] }),
    true,
  );
  assert.equal(
    filterIsCustomized({ ...DEFAULT_LIST_FILTER, tabStates: ["open"] }),
    true,
  );
});

test("wHe/CHe(@185684/@185687):状态与 tabState 增删", () => {
  let filter = toggleStatusInFilter(DEFAULT_LIST_FILTER, "working");
  assert.deepEqual(filter.statuses, ["working"]);
  filter = toggleStatusInFilter(filter, "working");
  assert.deepEqual(filter.statuses, []);
  let f2 = toggleTabStateInFilter(DEFAULT_LIST_FILTER, "closed");
  assert.deepEqual(f2.tabStates, ["closed"]);
  f2 = toggleTabStateInFilter(f2, "closed");
  assert.deepEqual(f2.tabStates, []);
});

test("Lhe/The(@185660):状态与 tabState 枚举顺序", () => {
  assert.deepEqual(STATUS_VALUES, ["needs_input", "working", "completed"]);
  assert.deepEqual(TAB_STATE_VALUES, ["open", "closed"]);
});

/* ── 子系统(QRe/xFt/JRe/wFt)────────────────────────────────────── */

test("QRe/SessionFocusModel(@306196):record/anchor/reset/remap", () => {
  const a = makeSession({ id: "a" });
  const b = makeSession({ id: "b" });
  const model = new SessionFocusModel();
  // remap @306207:命中且新下标 !== 当前下标才返回新下标,否则 undefined
  assert.equal(model.remap([a, b], 0), undefined); // 未锚定
  model.anchor(a);
  assert.equal(model.remap([a, b], 0), undefined); // 命中但下标相同
  assert.equal(model.remap([b, a], 0), 1); // a 移到 1
  model.record([a, b], 1); // record = focus 列表[下标] → b
  assert.equal(model.remap([a, b], 0), 1); // b 新下标 1 ≠ 0 → 返回 1(@306210)
  model.reset();
  assert.equal(model.remap([a, b], 5), undefined); // reset 后无焦点
});

test("xFt/activateOnSpaceEnter(@306213):Enter/Space 阻默认+冒泡+回调", () => {
  let calls = 0;
  const make = (key: string) => ({
    key,
    prevented: false,
    stopped: false,
    preventDefault() {
      this.prevented = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
  });
  const enter = make("Enter");
  activateOnSpaceEnter(enter, () => calls++);
  assert.ok(enter.prevented && enter.stopped);
  assert.equal(calls, 1);
  const space = make(" ");
  activateOnSpaceEnter(space, () => calls++);
  assert.ok(space.prevented);
  assert.equal(calls, 2);
  const other = make("a");
  activateOnSpaceEnter(other, () => calls++);
  assert.ok(!other.prevented);
  assert.equal(calls, 2);
  activateOnSpaceEnter(make("Enter")); // 无回调不抛
});

test("JRe/isPlainKeyTarget(@306223):输入类元素为假", () => {
  const input = document.createElement("input");
  assert.equal(isPlainKeyTarget({ target: input }), false);
  const textarea = document.createElement("textarea");
  assert.equal(isPlainKeyTarget({ target: textarea }), false);
  const editable = document.createElement("div");
  (editable as HTMLElement & { isContentEditable: boolean }).isContentEditable = true;
  assert.equal(isPlainKeyTarget({ target: editable }), false);
  const button = document.createElement("button");
  assert.equal(isPlainKeyTarget({ target: button }), true);
  assert.equal(isPlainKeyTarget({ target: null }), true);
});

test("wFt/printableQueryKey(@306217):修饰键/空格/多字符 → null;普通字符放行", () => {
  const base = {
    key: "a",
    target: document.createElement("button"),
    getModifierState: (_m: string) => false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
  };
  assert.equal(printableQueryKey(base), "a");
  assert.equal(printableQueryKey({ ...base, key: " ", ctrlKey: false }), null);
  assert.equal(printableQueryKey({ ...base, key: "ArrowDown" }), null);
  assert.equal(printableQueryKey({ ...base, ctrlKey: true }), null);
  assert.equal(printableQueryKey({ ...base, altKey: true }), null);
  assert.equal(printableQueryKey({ ...base, metaKey: true }), null);
  // AltGraph 按下时(即使 ctrl)不拦截 —— @306218 逐字
  assert.equal(
    printableQueryKey({
      ...base,
      ctrlKey: true,
      getModifierState: (m: string) => m === "AltGraph",
    }),
    "a",
  );
  // 焦点在 input 时 → null(JRe)
  assert.equal(
    printableQueryKey({ ...base, target: document.createElement("input") }),
    null,
  );
});

/* ── 开态/过滤判定(IFt/LFt/tAe/TFt/RFt/AFt/DFt/NFt)──────────────── */

test("IFt/resolveOpenState(@306671)", () => {
  assert.equal(resolveOpenState(false, false, false, false, undefined), undefined);
  assert.equal(resolveOpenState(false, false, false, true, undefined), "unread");
  assert.equal(resolveOpenState(true, false, true, false, undefined), "waiting");
  assert.equal(resolveOpenState(true, true, false, false, undefined), "running");
  assert.equal(resolveOpenState(true, false, false, false, undefined), "idle");
  assert.equal(resolveOpenState(true, false, false, true, undefined), "unread");
  // 关闭但 elsewhere 活动
  assert.equal(resolveOpenState(false, false, false, false, "waiting"), "waiting");
  assert.equal(resolveOpenState(false, true, false, false, "running"), "running");
  assert.equal(resolveOpenState(false, false, false, false, "other"), "idle");
});

test("LFt/openStateAriaTitle(@306679):holder 文案与 em-dash 后缀", () => {
  assert.equal(openStateAriaTitle("unread", undefined), "Unread");
  assert.equal(openStateAriaTitle("idle", undefined), "Open in a tab");
  assert.equal(openStateAriaTitle("idle", "terminal"), "Open in a terminal");
  assert.equal(openStateAriaTitle("idle", "vscode"), "Open in another VS Code window");
  assert.equal(openStateAriaTitle("idle", "desktop"), "Open in Claude Desktop");
  assert.equal(openStateAriaTitle("idle", "else"), "Open in another Claude process");
  assert.equal(openStateAriaTitle("waiting", "terminal"), "Open in a terminal — awaiting input");
  assert.equal(openStateAriaTitle("running", undefined), "Open in a tab — running");
});

test("tAe/TFt/RFt(@306705/@306710/@306717)", () => {
  assert.equal(resolveWorkingStatus("waiting", undefined), "needs_input");
  assert.equal(resolveWorkingStatus(undefined, "requires_action"), "needs_input");
  assert.equal(resolveWorkingStatus("running", undefined), "working");
  assert.equal(resolveWorkingStatus(undefined, "running"), "working");
  assert.equal(resolveWorkingStatus("idle", undefined), "completed");
  assert.equal(openStateActive("unread", undefined), true);
  assert.equal(openStateActive("idle", undefined), false);
  assert.equal(openStateActive("idle", "running"), true);
  assert.equal(tabStateOf(true), "open");
  assert.equal(tabStateOf(false), "closed");
});

test("AFt/matchesListFilter(@306722)", () => {
  // 默认过滤(无 statuses/tabStates):非 activeOnly → 恒真
  assert.equal(matchesListFilter(DEFAULT_LIST_FILTER, "idle", undefined, false, false), true);
  // activeOnly:活动会话/当前会话保留
  const activeOnly = { ...DEFAULT_LIST_FILTER, activeOnly: true };
  assert.equal(matchesListFilter(activeOnly, "idle", undefined, false, false), false);
  assert.equal(matchesListFilter(activeOnly, "running", undefined, false, false), true);
  assert.equal(matchesListFilter(activeOnly, "idle", undefined, true, false), true);
  assert.equal(matchesListFilter(activeOnly, undefined, undefined, true, false), true);
  // statuses 过滤
  const statusFilter = { ...DEFAULT_LIST_FILTER, statuses: ["working" as const] };
  assert.equal(matchesListFilter(statusFilter, "running", undefined, false, false), true);
  assert.equal(matchesListFilter(statusFilter, "idle", undefined, false, false), false);
  // tabStates 过滤
  const tabFilter = { ...DEFAULT_LIST_FILTER, tabStates: ["open" as const] };
  assert.equal(matchesListFilter(tabFilter, "idle", undefined, false, true), true);
  assert.equal(matchesListFilter(tabFilter, "idle", undefined, false, false), false);
});

test("DFt/countActiveStates(@306728)", () => {
  const counts = countActiveStates([
    { openState: "running", remoteStatus: undefined, isOpen: true },
    { openState: "waiting", remoteStatus: undefined, isOpen: false },
    { openState: "unread", remoteStatus: undefined, isOpen: false },
    { openState: "idle", remoteStatus: undefined, isOpen: true },
    { openState: "idle", remoteStatus: undefined, isOpen: false },
  ]);
  assert.deepEqual(counts.byStatus, { needs_input: 1, working: 1, completed: 3 });
  assert.deepEqual(counts.byTabState, { open: 2, closed: 3 });
  assert.equal(counts.active, 3);
});

test("NFt/buildStatusFilterMenu(@306739):Status 段恒有;Tabs 段需 openSessionIds", () => {
  const counts = countActiveStates([
    { openState: "running", remoteStatus: undefined, isOpen: false },
    { openState: "idle", remoteStatus: undefined, isOpen: true },
    { openState: "idle", remoteStatus: undefined, isOpen: true },
  ]);
  const withoutTabs = buildStatusFilterMenu(counts, DEFAULT_LIST_FILTER, () => {});
  assert.equal(withoutTabs.length, 3);
  assert.equal(withoutTabs[0].heading, undefined);
  assert.deepEqual(withoutTabs.map((item) => item.label), [
    "Needs input · 0",
    "Working · 1",
    "Completed · 2",
  ]);
  assert.equal(withoutTabs[0].keepOpen, true);
  assert.equal(withoutTabs[0].selected, false);

  const withTabs = buildStatusFilterMenu(counts, DEFAULT_LIST_FILTER, () => {}, () => {});
  assert.equal(withTabs.length, 5);
  assert.equal(withTabs[0].heading, "Status"); // CFn @306720
  assert.equal(withTabs[3].heading, "Tabs"); // SFn @306721
  assert.equal(withTabs[3].separatorBefore, true);
  assert.deepEqual(withTabs.slice(3).map((item) => item.label), ["Open · 2", "Closed · 1"]);
});

test("MFt/sessionRowDomId(@306817):sessions-list-row-<id|下标>", () => {
  assert.equal(sessionRowDomId(makeSession({ id: "s1" }), 3), "sessions-list-row-s1");
  assert.equal(sessionRowDomId(makeSession({ id: undefined }), 3), "sessions-list-row-3");
});

/* ── 菜单项(kFt/EFt)────────────────────────────────────────────── */

test("kFt/buildSessionMenuItems(@306602)", () => {
  const groups = [group("g1", "Alpha", ["s1"]), group("g2", "Beta", ["s2"])];
  const noops = {
    resumeSession: () => {},
    createGroupFromSelection: () => {},
    moveSelectionToGroup: () => {},
    removeSelectionFromGroups: () => {},
  };
  // 单选 + 未打开 → "Resume session" 打头;后续项 separatorBefore=true(原 o.length > 0)
  const single = buildSessionMenuItems(["s2"], groups, noops, { sessionIsOpen: false });
  assert.deepEqual(single.slice(0, 2).map((item) => item.label), [
    "Resume session",
    "New group from session",
  ]);
  assert.equal(single[1].separatorBefore, true);
  // 单选 + 已打开 → "Switch to session"
  const openSingle = buildSessionMenuItems(["s2"], groups, noops, { sessionIsOpen: true });
  assert.equal(openSingle[0].label, "Switch to session");
  // 多选 → 无 resume;首项 "New group from N sessions"
  const multi = buildSessionMenuItems(["s1", "s2"], groups, noops);
  assert.equal(multi[0].label, "New group from 2 sessions");
  assert.equal(multi[0].separatorBefore, false);
  // Add to group:排除选择是其 sessionIds 超集的组(s1+s2 对两组都非超集 → 都在)
  const addMenu = multi.find((item) => item.label === "Add to group");
  assert.ok(addMenu);
  assert.deepEqual((addMenu.submenu ?? []).map((item) => item.label), ["Alpha", "Beta"]);
  // 单选 s2:g2 的 sessionIds 含 s2(超集)→ 排除,只剩 Alpha
  const singleAdd = single.find((item) => item.label === "Add to group");
  assert.ok(singleAdd);
  assert.deepEqual((singleAdd.submenu ?? []).map((item) => item.label), ["Alpha"]);
  // Remove from group:选择含组内成员(s2 ∈ g2)
  const removeMenu = multi.find((item) => item.label === "Remove from group");
  assert.ok(removeMenu);
  assert.equal(removeMenu.separatorBefore, true);
  // 选择不含任何组成员 → 无 Remove 项
  const noneGrouped = buildSessionMenuItems(["s9"], groups, noops);
  assert.equal(noneGrouped.find((item) => item.label === "Remove from group"), undefined);
  // 未读切换:selectionIsUnread=false → Mark as unread;true → Mark as read
  const unreadMenu = buildSessionMenuItems(["s2"], groups, { ...noops, setSelectionUnread: () => {} }, {
    selectionIsUnread: false,
  });
  const unreadItem = unreadMenu.find((item) => item.label === "Mark as unread");
  assert.ok(unreadItem);
  assert.equal(unreadItem.separatorBefore, true);
  const readMenu = buildSessionMenuItems(["s2"], groups, { ...noops, setSelectionUnread: () => {} }, {
    selectionIsUnread: true,
  });
  assert.ok(readMenu.find((item) => item.label === "Mark as read"));
  // 归档
  const archiveOne = buildSessionMenuItems(["s2"], groups, { ...noops, archiveSelection: () => {} });
  const archiveItem = archiveOne.find((item) => item.label === "Archive session");
  assert.ok(archiveItem);
  assert.equal(archiveItem.separatorBefore, true);
  const archiveMany = buildSessionMenuItems(["s1", "s2"], groups, {
    ...noops,
    archiveSelection: () => {},
  });
  assert.ok(archiveMany.find((item) => item.label === "Archive 2 sessions"));
});

test("EFt/buildArchivedMenuItems(@306649)", () => {
  // 单选:resume 打头,unarchive 跟随(separatorBefore=true,原 i.length > 0)
  const single = buildArchivedMenuItems(["s1"], {
    resumeSession: () => {},
    unarchiveSelection: () => {},
  }, { sessionIsOpen: false });
  assert.deepEqual(single.map((item) => item.label), ["Resume session", "Unarchive session"]);
  assert.equal(single[1].separatorBefore, true);
  // 多选:无 resume;unarchive 是首项 → separatorBefore=false
  const withUnarchive = buildArchivedMenuItems(["s1", "s2"], {
    resumeSession: () => {},
    unarchiveSelection: () => {},
  });
  assert.deepEqual(withUnarchive.map((item) => item.label), ["Unarchive 2 sessions"]);
  assert.equal(withUnarchive[0].separatorBefore, false);
  // 单选 + 已打开 → "Switch to session"
  const openSingle = buildArchivedMenuItems(["s1"], { resumeSession: () => {} }, { sessionIsOpen: true });
  assert.equal(openSingle[0].label, "Switch to session");
});

/* ── 行/组头辅助(HA/oAe/_f/RFn)────────────────────────────────── */

test("HA/sessionDisplayName(@308179):summary || Untitled", () => {
  assert.equal(sessionDisplayName(makeSession({ summary: { value: "Hello" } })), "Hello");
  assert.equal(sessionDisplayName(makeSession({ summary: { value: "" } })), "Untitled");
  assert.equal(sessionDisplayName(makeSession()), "Untitled");
});

test("oAe/dropTargetEquals(@308183)", () => {
  assert.equal(dropTargetEquals({ kind: "group", groupId: "g1" }, { kind: "group", groupId: "g1" }), true);
  assert.equal(dropTargetEquals({ kind: "group", groupId: "g1" }, { kind: "group", groupId: "g2" }), false);
  assert.equal(dropTargetEquals({ kind: "ungrouped" }, { kind: "ungrouped" }), true);
  assert.equal(dropTargetEquals({ kind: "ungrouped" }, { kind: "group", groupId: "g1" }), false);
});

test("_f/sessionIsArchived(@308196)", () => {
  assert.equal(sessionIsArchived(makeSession({ archived: { value: true } })), true);
  assert.equal(sessionIsArchived(makeSession()), false);
});

test("RFn/relativeTime(@308216):now/m/h/d/mo/y", () => {
  const now = Date.now();
  assert.equal(relativeTime(now), "now");
  assert.equal(relativeTime(now - 90 * 1000), "1m");
  assert.equal(relativeTime(now - 2 * 3600 * 1000), "2h");
  assert.equal(relativeTime(now - 3 * 24 * 3600 * 1000), "3d");
  assert.equal(relativeTime(now - 45 * 24 * 3600 * 1000), "1mo");
  assert.equal(relativeTime(now - 400 * 24 * 3600 * 1000), "1y");
});

/* ── 渲染语义(jsdom + createRoot)────────────────────────────────── */

const OOQiHg = {
  root: "root_OOQiHg",
  nullStateText: "nullStateText_OOQiHg",
  disconnectedText: "disconnectedText_OOQiHg",
  reconnectSpinner: "reconnectSpinner_OOQiHg",
  sessionItem: "sessionItem_OOQiHg",
  sessionName: "sessionName_OOQiHg",
  highlight: "highlight_OOQiHg",
  groupHeader: "groupHeader_OOQiHg",
  groupCount: "groupCount_OOQiHg",
  groupName: "groupName_OOQiHg",
  segmented: "segmented_OOQiHg",
  actionButton: "actionButton_OOQiHg",
} as const;

test("SessionList:空列表 → “No sessions yet”(原 @307791)", () => {
  const html = renderToString(
    createElement(SessionList, {
      localSessions: [],
      localSessionsLoaded: true,
      remoteSessions: [],
      remoteConnected: false,
      remoteReconnecting: false,
      remoteSessionsLoaded: false,
      onReconnectRemote: () => {},
      onSessionClick: () => {},
    }),
  );
  assert.ok(html.includes("No sessions yet"));
  assert.ok(html.includes(OOQiHg.nullStateText));
});

test("SessionList:加载中 → spinner + “Loading sessions…”(原 @307760-307768)", () => {
  const html = renderToString(
    createElement(SessionList, {
      localSessions: [],
      localSessionsLoaded: false,
      remoteSessions: [],
      remoteConnected: false,
      remoteReconnecting: false,
      remoteSessionsLoaded: false,
      onReconnectRemote: () => {},
      onSessionClick: () => {},
    }),
  );
  assert.ok(html.includes("Loading sessions…"));
  assert.ok(html.includes(OOQiHg.reconnectSpinner));
});

test("SessionList:authMethod=claudeai 才出现 Local/Web 分段(原 te @306875)", () => {
  const base = {
    localSessions: [] as SessionListItem[],
    localSessionsLoaded: true,
    remoteSessions: [] as SessionListItem[],
    remoteConnected: false,
    remoteReconnecting: false,
    remoteSessionsLoaded: false,
    onReconnectRemote: () => {},
    onSessionClick: () => {},
  };
  const withAi = renderToString(createElement(SessionList, { ...base, authMethod: "claudeai" }));
  assert.ok(withAi.includes("Local"));
  assert.ok(withAi.includes("Web"));
  const withoutAi = renderToString(createElement(SessionList, base));
  assert.ok(!withoutAi.includes(OOQiHg.segmented));
});

test("SessionList:行 id/名称/搜索框占位/aria-controls(原 @307617-307628)", () => {
  const html = renderToString(
    createElement(SessionList, {
      localSessions: [makeSession({ id: "s1", summary: { value: "Fix bug" } })],
      localSessionsLoaded: true,
      remoteSessions: [],
      remoteConnected: false,
      remoteReconnecting: false,
      remoteSessionsLoaded: false,
      onReconnectRemote: () => {},
      onSessionClick: () => {},
    }),
  );
  assert.ok(html.includes("sessions-list-row-s1"));
  assert.ok(html.includes("Fix bug"));
  assert.ok(html.includes("Search sessions…"));
  assert.ok(html.includes('aria-controls="sessions-list"'));
});

test("SessionList:点击行 → onSessionClick(session, openState);openState 无集合时 undefined", () => {
  let clicked: Array<[string, string | undefined]> = [];
  const container = document.createElement("div");
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(
      createElement(SessionList, {
        localSessions: [makeSession({ id: "s1", summary: { value: "Fix bug" } })],
        localSessionsLoaded: true,
        remoteSessions: [],
        remoteConnected: false,
        remoteReconnecting: false,
        remoteSessionsLoaded: false,
        onReconnectRemote: () => {},
        onSessionClick: (session, openState) =>
          clicked.push([session.sessionId.value ?? "", openState]),
      }),
    );
  });
  const row = container.querySelector<HTMLButtonElement>("#sessions-list-row-s1");
  assert.ok(row);
  act(() => {
    row!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  assert.deepEqual(clicked, [["s1", undefined]]);
  act(() => {
    root!.unmount();
  });
  container.remove();
});

test("SessionList:分组装配 + 组头计数;Ungrouped 段(原 @307802-307847)", () => {
  const html = renderToString(
    createElement(SessionList, {
      localSessions: [makeSession({ id: "s1" }), makeSession({ id: "s2" })],
      localSessionsLoaded: true,
      remoteSessions: [],
      remoteConnected: false,
      remoteReconnecting: false,
      remoteSessionsLoaded: false,
      onReconnectRemote: () => {},
      onSessionClick: () => {},
      sessionGroups: [group("g1", "Team", ["s1"])],
      onUpdateSessionGroups: () => {},
    }),
  );
  assert.ok(html.includes("Team"));
  assert.ok(html.includes("Ungrouped"));
  // 组头计数:Team 1 条 + Ungrouped 1 条
  assert.ok(html.includes(">1<"));
});

test("SessionList:归档段头 + “Archived sessions”(原 @307851-307875)", () => {
  const html = renderToString(
    createElement(SessionList, {
      localSessions: [makeSession({ id: "s1", archived: { value: true } })],
      localSessionsLoaded: true,
      remoteSessions: [],
      remoteConnected: false,
      remoteReconnecting: false,
      remoteSessionsLoaded: false,
      onReconnectRemote: () => {},
      onSessionClick: () => {},
      onUnarchiveSessions: () => {},
    }),
  );
  assert.ok(html.includes("Archived sessions"));
});

test("SessionRow:重命名 Enter 失焦提交;Escape 还原文本并取消(原 V/q @307936-307948)", () => {
  let finished: string | null = null;
  let cancelled = 0;
  const container = document.createElement("div");
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(
      createElement(SessionRow, {
        session: makeSession({ id: "s1", summary: { value: "Original" } }),
        id: "sessions-list-row-s1",
        isActive: false,
        isHighlighted: false,
        isSelected: false,
        isRenaming: true,
        searchQuery: "",
        openState: undefined,
        liveElsewhere: undefined,
        onFinishRename: (_session, name) => {
          finished = name;
        },
        onCancelRename: () => {
          cancelled++;
        },
      }),
    );
  });
  const editable = container.querySelector<HTMLSpanElement>(`.${OOQiHg.sessionName}`);
  assert.ok(editable);
  assert.equal(editable!.textContent, "Original");
  act(() => {
    editable!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.equal(cancelled, 1);
  assert.equal(editable!.textContent, "Original");
  act(() => {
    editable!.textContent = "Renamed!";
    editable!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    editable!.dispatchEvent(new FocusEvent("blur"));
  });
  assert.equal(finished, "Renamed!");
  act(() => {
    root!.unmount();
  });
  container.remove();
});

test("SessionRow:搜索命中 → <mark.highlight>(原 OFt @308199)", () => {
  const html = renderToString(
    createElement(SessionRow, {
      session: makeSession({ id: "s1", summary: { value: "Fix login bug" } }),
      id: "sessions-list-row-s1",
      isActive: false,
      isHighlighted: false,
      isSelected: false,
      isRenaming: false,
      searchQuery: "login",
      openState: undefined,
      liveElsewhere: undefined,
    }),
  );
  assert.ok(html.includes(`<mark class="${OOQiHg.highlight}">login</mark>`));
});

test("SessionRow:归档动作按钮文案(原 @308043-308075)", () => {
  const base = {
    session: makeSession({ id: "s1", summary: { value: "T" } }),
    id: "sessions-list-row-s1",
    isActive: false,
    isHighlighted: false,
    isSelected: false,
    isRenaming: false,
    searchQuery: "",
    openState: undefined,
    liveElsewhere: undefined,
  };
  const archive = renderToString(
    createElement(SessionRow, { ...base, onArchive: () => {} }),
  );
  assert.ok(archive.includes("Archive session"));
  const unarchive = renderToString(
    createElement(SessionRow, {
      ...base,
      session: makeSession({ id: "s1", summary: { value: "T" }, archived: { value: true } }),
      onUnarchive: () => {},
    }),
  );
  assert.ok(unarchive.includes("Unarchive session"));
  const rename = renderToString(
    createElement(SessionRow, { ...base, onStartRename: () => {} }),
  );
  assert.ok(rename.includes("Rename session"));
});

test("SessionRow:worktree 胶囊仅在路径不同且给了回调时出现(原 @307994-308015)", () => {
  const session = makeSession({
    id: "s1",
    summary: { value: "T" },
    worktree: { value: { path: "/repo", name: "feature" } },
  });
  const withCallback = renderToString(
    createElement(SessionRow, {
      session,
      id: "sessions-list-row-s1",
      isActive: false,
      isHighlighted: false,
      isSelected: false,
      isRenaming: false,
      searchQuery: "",
      openState: undefined,
      liveElsewhere: undefined,
      onOpenInNewWindow: () => {},
      currentCwd: "/other",
    }),
  );
  assert.ok(withCallback.includes("Open feature in new window"));
  const samePath = renderToString(
    createElement(SessionRow, {
      session,
      id: "sessions-list-row-s1",
      isActive: false,
      isHighlighted: false,
      isSelected: false,
      isRenaming: false,
      searchQuery: "",
      openState: undefined,
      liveElsewhere: undefined,
      onOpenInNewWindow: () => {},
      currentCwd: "/repo",
    }),
  );
  assert.ok(!samePath.includes("Open feature in new window"));
});

test("GroupHeader:title 随折叠切换;Enter/Space 触发折叠回调(原 @308138/@308137)", () => {
  let toggles = 0;
  const html = renderToString(
    createElement(GroupHeader, {
      name: "Team",
      collapsed: false,
      count: 3,
      onToggleCollapsed: () => {
        toggles++;
      },
    }),
  );
  assert.ok(html.includes('title="Collapse Team"'));
  assert.ok(html.includes(OOQiHg.groupCount));
  const collapsedHtml = renderToString(
    createElement(GroupHeader, {
      name: "Team",
      collapsed: true,
      count: 3,
      onToggleCollapsed: () => {},
    }),
  );
  assert.ok(collapsedHtml.includes('title="Expand Team"'));
  // 无回调时 title 回退为组名(原 !r ? e @308138)
  const noToggleHtml = renderToString(
    createElement(GroupHeader, { name: "Team", collapsed: true, count: 3 }),
  );
  assert.ok(noToggleHtml.includes('title="Team"'));
  // xFt 键盘激活
  const container = document.createElement("div");
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(
      createElement(GroupHeader, {
        name: "Team",
        collapsed: false,
        count: 0,
        onToggleCollapsed: () => {
          toggles++;
        },
      }),
    );
  });
  const header = container.querySelector<HTMLButtonElement>(`.${OOQiHg.groupHeader}`);
  assert.ok(header);
  act(() => {
    header!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.equal(toggles, 1);
  act(() => {
    root!.unmount();
  });
  container.remove();
});

test("ContextFloatingMenu:role=menu、条目渲染、点击回调并关闭(原 @306464-306531)", () => {
  const items: SessionMenuEntry[] = [
    { label: "First", onSelect: () => {} },
    { label: "Second", separatorBefore: true, onSelect: () => {} },
  ];
  let closed = 0;
  let selected: string[] = [];
  const html = renderToString(
    createElement(ContextFloatingMenu, {
      items,
      x: 10,
      y: 10,
      onClose: () => {
        closed++;
      },
    }),
  );
  assert.ok(html.includes('role="menu"'));
  assert.ok(html.includes("First"));
  assert.ok(html.includes("Second"));
  // separatorBefore → 分隔 div
  assert.ok(html.includes("menuItem__ozcbg"));

  const container = document.createElement("div");
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(
      createElement(ContextFloatingMenu, {
        items: [
          {
            label: "Pick me",
            selected: true,
            keepOpen: true,
            onSelect: () => {
              selected.push("pick");
            },
          },
        ],
        x: 0,
        y: 0,
        onClose: () => {
          closed++;
        },
      }),
    );
  });
  const button = container.querySelector<HTMLButtonElement>(`button[class*="menuItem"]`);
  assert.ok(button);
  assert.equal(button!.getAttribute("role"), "menuitemcheckbox"); // selected 且 keepOpen → checkbox(@306493-306497)
  act(() => {
    button!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  assert.deepEqual(selected, ["pick"]);
  assert.equal(closed, 0); // keepOpen 不关闭(原 @306513)
  act(() => {
    root!.unmount();
  });
  container.remove();
});
