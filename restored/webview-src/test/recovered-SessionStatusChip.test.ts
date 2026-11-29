/**
 * recovered-SessionStatusChip.test —— 语义钉死:SessionStatusChip(原 KIt @272050-272063)。
 *
 * 期望值全部由原 bundle 逐字推导(restored/webview/index.pretty.js),不是「看着对」:
 *   - 逗号表达式先 Dt()(useSignals)再 `e.bookmarkHost() === void 0` → 渲染 null
 *   - 面板隐藏态:IconButton aria-label="Bookmarks" aria-expanded=false + 描边书签(aH)
 *   - 点击(隐藏态)→ zse(e,"header"):!visible 时记
 *     logEvent("bookmarks_panel_opened",{source:$r("header")}),$r=JSON.stringify
 *     (ChatAreaParts.tsx:2278)→ source === '"header"';visible 置 true
 *   - 面板可见态:aria-expanded=true + 实心书签($5);点击 → mA 收起,mA 不记事件
 *   - iconSize=20 → className 含 iconButton20_YKLzCw(PEt @267192:仅 16/20 两档)
 *   - `t` 为渲染期快照:渲染后外部把面板置可见、不重渲时点击仍走展开分支(闭包捕获)
 *
 * 注:恢复版 t0(ChatAreaParts.tsx:2352)为 WeakMap+plain 对象(Le 最小等价,非信号),
 *   点击改 .value 不会自动触发重渲 —— 状态迁移与渲染映射分别断言(手动重渲),
 *   不依赖订阅行为,也不改变其实现。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import {
  SessionStatusChip,
  BookmarkSolidIcon,
  BookmarkOutlineIcon,
} from "../components/recovered/SessionStatusChip";
import type { SessionStatusChipSession, BookmarkChipHost } from "../components/recovered/SessionStatusChip";
import { bookmarkPanelState } from "../components/ChatAreaParts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** aH @255171 描边书签 path d(逐字快照,机器提取) */
const OUTLINE_D =
  "M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z";
/** $5 @271814 实心书签 path d(逐字快照,机器提取) */
const SOLID_D =
  "M6.32 2.577a49.255 49.255 0 0 1 11.36 0c1.497.174 2.57 1.46 2.57 2.93V21a.75.75 0 0 1-1.085.67L12 18.089l-7.165 3.583A.75.75 0 0 1 3.75 21V5.507c0-1.47 1.073-2.756 2.57-2.93Z";

/** 测试双:logEvent 捕获(原版会话类 logEvent(e,t) @198229,data 透传) */
interface LogCall {
  name: string;
  data?: unknown;
}

function makeHost(): BookmarkChipHost {
  return {
    getSessionBookmarks: () => Promise.resolve([] as unknown[]),
    getBookmarkedResponses: () => Promise.resolve({} as Record<string, unknown>),
    updateSessionBookmark: () => Promise.resolve([] as unknown[]),
  };
}

/** 不传 host → bookmarkHost() === undefined(判空路径);传 undefined 宿主对象以外的值走按钮路径 */
function makeSession(host?: BookmarkChipHost | undefined): SessionStatusChipSession & { logCalls: LogCall[] } {
  const logCalls: LogCall[] = [];
  return {
    bookmarkHost: () => host,
    logEvent: (name, data) => {
      logCalls.push({ name, data });
    },
    logCalls,
    sessionId: { value: "sess-1" },
  };
}

type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  button: () => HTMLButtonElement | null;
};

function renderChip(session: SessionStatusChipSession): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(SessionStatusChip, { session }));
  });
  return {
    root,
    container,
    button: () => container.querySelector("button"),
  };
}

// ── bookmarkHost 判空 ─────────────────────────────────────────────────────

test("bookmarkHost() === undefined → 渲染 null(原版早退分支)", () => {
  const session = makeSession(); // 无宿主:连接未就绪/书签不支持
  const mount = renderChip(session);
  assert.equal(mount.container.innerHTML, "", "整棵子树为 null");
  assert.equal(mount.button(), null);
});

// ── 隐藏态初始渲染 ────────────────────────────────────────────────────────

test("隐藏态:aria-label=Bookmarks、aria-expanded=false、描边书签、iconSize=20 档", () => {
  const session = makeSession(makeHost());
  const mount = renderChip(session);
  const btn = mount.button();
  assert.ok(btn, "渲染出按钮");
  assert.equal(btn.getAttribute("aria-label"), "Bookmarks");
  assert.equal(btn.getAttribute("aria-expanded"), "false");
  assert.ok(btn.innerHTML.includes(`d="${OUTLINE_D}"`), "隐藏态 → 描边书签(aH)");
  assert.ok(!btn.innerHTML.includes(`d="${SOLID_D}"`), "隐藏态不出现实心书签($5)");
  assert.ok(btn.className.includes("iconButton20_YKLzCw"), "iconSize=20 → iconButton20 档");
  assert.ok(!btn.className.includes("iconButton16"), "非 16 档(原版仅 16/20 两档)");
});

// ── 点击(隐藏态)→ zse 展开 ───────────────────────────────────────────────

test("点击(隐藏态):面板置可见 + 记 bookmarks_panel_opened(source 序列化为 '\"header\"')", () => {
  const session = makeSession(makeHost());
  const mount = renderChip(session);
  act(() => {
    mount.button()!.click();
  });
  // zse:t0(e).value.visible → true(ChatAreaParts.openBookmarksPanel 状态迁移)
  assert.equal(bookmarkPanelState(session).value.visible, true);
  // 原版 zse:!visible 时 e.logEvent("bookmarks_panel_opened",{source:$r("header")});
  // $r = JSON.stringify(ChatAreaParts.tsx:2278)→ JSON.stringify("header") === '"header"'
  assert.equal(session.logCalls.length, 1);
  assert.equal(session.logCalls[0].name, "bookmarks_panel_opened");
  assert.deepEqual(session.logCalls[0].data, { source: '"header"' });
});

test("重渲后可见态:aria-expanded=true + 实心书签", () => {
  const session = makeSession(makeHost());
  const mount = renderChip(session);
  act(() => {
    mount.button()!.click();
  });
  act(() => {
    mount.root.render(createElement(SessionStatusChip, { session }));
  });
  const btn = mount.button();
  assert.equal(btn!.getAttribute("aria-expanded"), "true");
  assert.ok(btn!.innerHTML.includes(`d="${SOLID_D}"`), "可见态 → 实心书签($5)");
  assert.ok(!btn!.innerHTML.includes(`d="${OUTLINE_D}"`), "可见态不出现描边书签(aH)");
});

// ── 点击(可见态)→ mA 收起 ────────────────────────────────────────────────

test("点击(可见态):面板收起 + 不再记事件(原版 mA 无 logEvent)", () => {
  const session = makeSession(makeHost());
  const mount = renderChip(session);
  act(() => {
    mount.button()!.click();
  });
  assert.equal(session.logCalls.length, 1, "首次点击记一次打开事件");
  // 重渲(真实信号驱动下 t0 变更即重渲)→ 本次渲染闭包捕获 t=true,aria-expanded=true
  act(() => {
    mount.root.render(createElement(SessionStatusChip, { session }));
  });
  assert.equal(mount.button()!.getAttribute("aria-expanded"), "true");
  act(() => {
    mount.button()!.click();
  });
  assert.equal(bookmarkPanelState(session).value.visible, false, "mA:visible → false");
  assert.equal(session.logCalls.length, 1, "mA 不记事件");
  act(() => {
    mount.root.render(createElement(SessionStatusChip, { session }));
  });
  const btn = mount.button();
  assert.equal(btn!.getAttribute("aria-expanded"), "false", "重渲后回到隐藏态渲染");
  assert.ok(btn!.innerHTML.includes(`d="${OUTLINE_D}"`));
});

// ── 渲染期快照语义(t 为 render 期 const)─────────────────────────────────

test("onClick 按渲染期快照分流:渲染后外部把面板置可见、未重渲时点击仍走展开分支", () => {
  const session = makeSession(makeHost());
  const mount = renderChip(session); // 渲染时 visible=false,闭包捕获 t=false
  // 外部把面板置可见(等价于其他调用点先 zse 打开面板;mA/zse 同款整体赋值)
  bookmarkPanelState(session).value = { ...bookmarkPanelState(session).value, visible: true };
  act(() => {
    mount.button()!.click();
  });
  assert.equal(
    bookmarkPanelState(session).value.visible,
    true,
    "走 zse 分支(置可见);若走 mA 会翻回 false",
  );
  assert.equal(
    session.logCalls.length,
    0,
    "zse 仅在 !visible 时记事件;此刻已可见 → 不记",
  );
});

// ── 顺带导出的图标(集成去重锚点)──────────────────────────────────────────

test("BookmarkSolidIcon($5)/BookmarkOutlineIcon(aH)各自渲染对应 path d", () => {
  const solid = renderToStaticMarkup(BookmarkSolidIcon({}) as ReactElement);
  const outline = renderToStaticMarkup(BookmarkOutlineIcon({}) as ReactElement);
  assert.ok(solid.includes(`d="${SOLID_D}"`));
  assert.ok(solid.includes(`fill-rule="evenodd"`), "原版 fillRule evenodd");
  assert.ok(outline.includes(`d="${OUTLINE_D}"`));
  assert.ok(outline.includes(`stroke-width="1.5"`), "原版 strokeWidth 1.5");
  assert.ok(outline.includes(`fill="none"`));
});
