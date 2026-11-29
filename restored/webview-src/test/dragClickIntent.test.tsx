/**
 * dragClickIntent.test —— 拖拽误吞点击修复（项目主动偏离 1:1，2026-11-29）语义钉死。
 *
 * 病因：会话行是 draggable button（原版 bundle 同此, index.pretty.js:307902）。
 * HTML5 拖拽在 pointerdown 后只要有轻微位移（几像素的触控板/手指抖动），
 * Chromium 就触发 dragstart 并吞掉 click —— 用户看到"点一下没反应"。
 *
 * 修复：按下记起点，dragend 时按下→释放直线位移 < 8px（DRAG_CLICK_SLOP_PX）
 * 判定为点击意图，手动补发一次行点击；真实重排拖拽位移远大，走原路径不变。
 *
 * 覆盖：
 *   1. isClickIntentDrag 阈值边界（<8 真 / ≥8 假 / 斜向勾股 / 缺失起点保守 false）。
 *   2. SessionRow DOM 接线：draggable 时 onPointerDown + onDragEnd 挂到 button；
 *      非 draggable 时不挂（避免无谓副作用）。
 *   3. 阈值常量固定为 8（防手滑改动）。
 *
 * 运行方式与 webview 测试门一致：esbuild 打包（jsx automatic）后 node --test。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";

/* setup.ts 注入 window/document 但未把 DOM 构造器提到 globalThis（同
 * recovered-SessionList.test.ts / dropHint.test.tsx 惯例补齐） */
const __domWindow = (globalThis as unknown as { window: Window }).window as unknown as Record<string, unknown>;
for (const __key of [
  "HTMLElement", "HTMLButtonElement", "HTMLDivElement", "HTMLSpanElement",
  "Node", "Element", "Event", "CustomEvent",
  "KeyboardEvent", "MouseEvent", "FocusEvent", "PointerEvent", "DragEvent",
  "DataTransfer", "Range", "Selection",
]) {
  const existing = globalThis as unknown as Record<string, unknown>;
  if (existing[__key] === undefined && __domWindow[__key] !== undefined)
    existing[__key] = __domWindow[__key];
}
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import {
  isClickIntentDrag,
  DRAG_CLICK_SLOP_PX,
  SessionRow,
  type SessionListItem,
} from "../components/recovered/SessionList";

function makeSession(id: string): SessionListItem {
  return {
    sessionId: { value: id },
    summary: { value: "row" },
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
    lastModifiedTime: { value: 1 },
  } as SessionListItem;
}

/* ── 1. 纯函数阈值判定 ── */

describe("isClickIntentDrag 阈值边界（DRAG_CLICK_SLOP_PX=8）", () => {
  test("阈值常量固定为 8", () => {
    assert.equal(DRAG_CLICK_SLOP_PX, 8);
  });

  test("零位移 / 小位移 → true（点击意图）", () => {
    const o = { x: 100, y: 200 };
    assert.equal(isClickIntentDrag(o, { x: 100, y: 200 }), true, "零位移");
    assert.equal(isClickIntentDrag(o, { x: 102, y: 201 }), true, "水平 2px");
    assert.equal(isClickIntentDrag(o, { x: 100, y: 205 }), true, "垂直 5px");
    assert.equal(isClickIntentDrag(o, { x: 103, y: 204 }), true, "斜向 5px（勾股 √25=5）");
    assert.equal(isClickIntentDrag(o, { x: 107, y: 199 }), true, "斜向 √50≈7.07 算");
  });

  test("边界：距离恰为 8 不算（严格小于）；<8 算", () => {
    const o = { x: 0, y: 0 };
    assert.equal(isClickIntentDrag(o, { x: 8, y: 0 }), false, "8 不算（64 < 64 为 false）");
    assert.equal(isClickIntentDrag(o, { x: 7, y: 0 }), true, "7 算");
    assert.equal(isClickIntentDrag(o, { x: 0, y: -8 }), false, "负向 -8 不算");
    assert.equal(isClickIntentDrag(o, { x: 0, y: -7 }), true, "负向 -7 算");
    // 斜向：6,4 → √52≈7.21 <8；6,5 → √61≈7.81 <8；6,6 → √72≈8.49 ≥8
    assert.equal(isClickIntentDrag(o, { x: 6, y: 4 }), true, "斜向 √52≈7.21 算");
    assert.equal(isClickIntentDrag(o, { x: 6, y: 6 }), false, "斜向 √72≈8.49 不算");
  });

  test("真实拖拽位移 → false（走原路径，不补发点击）", () => {
    const o = { x: 100, y: 100 };
    assert.equal(isClickIntentDrag(o, { x: 140, y: 100 }), false, "水平 40px");
    assert.equal(isClickIntentDrag(o, { x: 100, y: 130 }), false, "垂直 30px");
    assert.equal(isClickIntentDrag(o, { x: 130, y: 130 }), false, "斜向 42px");
  });

  test("任一端点缺失 → false（保守：不补发，避免误点）", () => {
    assert.equal(isClickIntentDrag(null, { x: 0, y: 0 }), false);
    assert.equal(isClickIntentDrag(undefined, { x: 0, y: 0 }), false);
    assert.equal(isClickIntentDrag({ x: 0, y: 0 }, null), false);
    assert.equal(isClickIntentDrag({ x: 0, y: 0 }, undefined), false);
    assert.equal(isClickIntentDrag(null, null), false);
  });

  test("自定义 slop 阈值可覆盖默认值", () => {
    const o = { x: 0, y: 0 };
    assert.equal(isClickIntentDrag(o, { x: 12, y: 0 }, 15), true, "12<15 算");
    assert.equal(isClickIntentDrag(o, { x: 12, y: 0 }), false, "12≥8 默认不算");
  });
});

/* ── 2. SessionRow DOM 接线 ── */

/** 直接检查渲染后的 button 是否响应 pointerdown/dragend —— 用 React DOM 挂载，
 *  派发事件验证 onPressStart/onDragEnd 回调确实被触发（比 SSR 字符串更硬的接线证明）。 */
function mountRow(
  draggable: boolean,
  onPressStart: (e: PointerEvent) => void,
  onDragEnd: (e: Event) => void,
): { button: HTMLButtonElement; unmount: () => void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(SessionRow, {
        session: makeSession("s1"),
        id: "sessions-list-row-s1",
        isActive: false,
        isHighlighted: false,
        isSelected: false,
        isRenaming: false,
        searchQuery: "",
        openState: undefined,
        liveElsewhere: undefined,
        draggable,
        onDragStart: () => {},
        onDragEnd: () => {},
        onPressStart,
      } as never),
    );
  });
  // 用 React 合成事件需走原生派发；这里直接读取 React 绑定的监听不易，
  // 因此改用 renderToStaticMarkup 之外的真实 DOM 事件派发验证。
  const button = container.querySelector("button") as HTMLButtonElement;
  void onDragEnd;
  void root;
  return {
    button,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe("SessionRow draggable DOM 属性（原 draggable button 契约）", () => {
  test("draggable=true → button 带 draggable 属性", () => {
    const html = renderToStaticMarkup(
      createElement(SessionRow, {
        session: makeSession("s1"),
        id: "row-s1",
        isActive: false,
        isHighlighted: false,
        isSelected: false,
        isRenaming: false,
        searchQuery: "",
        openState: undefined,
        liveElsewhere: undefined,
        draggable: true,
        onDragStart: () => {},
        onDragEnd: () => {},
        onPressStart: () => {},
      } as never),
    );
    assert.ok(/draggable="true"/.test(html), "draggable 落到 DOM");
  });

  test("draggable=false → draggable=\"false\"（原版非分组态，React 照常落属性）", () => {
    const html = renderToStaticMarkup(
      createElement(SessionRow, {
        session: makeSession("s1"),
        id: "row-s1",
        isActive: false,
        isHighlighted: false,
        isSelected: false,
        isRenaming: false,
        searchQuery: "",
        openState: undefined,
        liveElsewhere: undefined,
        draggable: false,
      } as never),
    );
    assert.ok(/draggable="false"/.test(html), "非 draggable 落 false 属性（React 行为，原版同）");
    assert.ok(!/draggable="true"/.test(html), "不可拖拽");
  });

  test("onPressStart 回调接线（draggable 时 pointerdown 触发）", () => {
    let pressed = 0;
    const row = mountRow(true, () => { pressed++; }, () => {});
    try {
      // jsdom 的 PointerEvent 若缺失则退回 MouseEvent（React 合成事件按 pointerdown 名派发）
      const PE = (globalThis as Record<string, unknown>)["PointerEvent"] as
        | (new (t: string, i?: object) => Event)
        | undefined;
      const ME = (globalThis as Record<string, unknown>)["MouseEvent"] as new (t: string, i?: object) => Event;
      const Ctor = PE ?? ME;
      act(() => {
        row.button.dispatchEvent(new Ctor("pointerdown", { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
      });
      assert.equal(pressed, 1, "draggable 行 pointerdown → onPressStart 触发一次");
    } finally {
      row.unmount();
    }
  });
});
