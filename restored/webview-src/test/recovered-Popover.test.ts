/**
 * recovered-Popover.test —— 语义钉死:Popover(原 rAe @308791-308846)。
 *
 * 原版逐条钉住(restored/webview/index.pretty.js):
 *   1. 定位公式逐字:top = rect.bottom + 8;right = window.innerWidth -
 *      rect.right - rect.width / 2(原版右式几何写法照抄);挂载即定位一次,
 *      无需 resize;className=tooltip_nZQ2Vw,maxWidth=85vw,默认 width=360
 *      (调用点 @309286 传 320)。
 *   2. 渲染结构:arrow / arrowInner 两个装饰 div 在 children 之前。
 *   3. 外点 mousedown(弹层外且锚点外)→ onClose;弹层内/锚点内 mousedown 不关。
 *   4. Escape → onClose;其他键不关(原版 Esc 分支不 preventDefault)。
 *   5. window resize → 按新锚点矩形重算位置。
 *   6. 锚点缺失(anchorRef.current=null):渲染 null;定位 effect 直接 return
 *      (无 resize 监听);关闭 effect 仍无条件挂监听 —— 外点 mousedown 因
 *      锚点门短路不关,Escape 无锚点门仍关(原版字面行为)。
 *   7. 卸载:mousedown/keydown/resize 监听随 cleanup 移除。
 *
 * (mm 的 fEt WeakSet 标记为模块私有,不可外部观测,行为经由 onClose 命中体现。)
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import type { ReactNode, RefObject } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { Popover } from "../components/recovered/Popover";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 挂载句柄 */
type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  anchorEl: HTMLDivElement;
  /** 取当前 tooltip 根 div(未定位时为 null) */
  tip: () => HTMLDivElement | null;
};

/** 造锚点元素(jsdom 无布局,getBoundingClientRect 打桩) */
function makeAnchorEl(rect?: DOMRect): HTMLDivElement {
  const el = document.createElement("div");
  el.getBoundingClientRect = () =>
    rect ?? ({ top: 0, bottom: 100, left: 400, right: 500, width: 200, height: 100 } as DOMRect);
  document.body.appendChild(el);
  return el;
}

function mountPopover(
  props: { anchorRef?: RefObject<HTMLDivElement>; onClose?: () => void; width?: number },
  children?: ReactNode,
): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const ref = props.anchorRef ?? { current: makeAnchorEl() };
  const anchorEl = ref.current ?? makeAnchorEl();
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(
        Popover,
        { anchorRef: ref, onClose: props.onClose ?? (() => {}), width: props.width },
        children,
      ),
    );
  });
  return {
    root,
    container,
    anchorEl,
    tip: () => (container.firstElementChild as HTMLDivElement | null),
  };
}

function fireMouse(target: Element): void {
  target.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
}

function fireKey(key: string): void {
  document.body.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
}

function teardown(m: Mount, alreadyUnmounted = false): void {
  if (!alreadyUnmounted) {
    act(() => {
      m.root.unmount();
    });
  }
  m.container.remove();
  m.anchorEl.remove();
}

test("挂载即定位:top/right 公式、tooltip_nZQ2Vw、width=360、maxWidth=85vw 逐字", () => {
  const m = mountPopover({});
  try {
    const tip = m.tip();
    assert.ok(tip, "定位后应渲染 tooltip 根 div");
    assert.equal(tip!.className, "tooltip_nZQ2Vw");
    // top = rect.bottom + 8 = 100 + 8;right = 1024 - 500 - 200/2
    assert.equal(tip!.style.top, "108px");
    assert.equal(tip!.style.right, "424px");
    assert.equal(tip!.style.width, "360px");
    assert.equal(tip!.style.maxWidth, "85vw");
  } finally {
    teardown(m);
  }
});

test("width=320 调用点(@309286)→ style.width 320px;结构 arrow/arrowInner 先于 children", () => {
  const m = mountPopover({ width: 320 }, "内容A");
  try {
    const tip = m.tip()!;
    assert.equal(tip.style.width, "320px");
    const kids = Array.from(tip.children);
    assert.equal(kids.length, 2, "两个元素子节点:arrow + arrowInner(children 为文本节点)");
    assert.equal(kids[0].className, "arrow_nZQ2Vw");
    assert.equal(kids[1].className, "arrowInner_nZQ2Vw");
    assert.ok(!kids[0].hasChildNodes(), "arrow 为空装饰 div");
    const nodes = Array.from(tip.childNodes);
    assert.equal(nodes.length, 3, "arrow + arrowInner + children 文本节点,顺序同原版");
    assert.equal(nodes[2].nodeType, 3 /* TEXT_NODE */);
    assert.equal(nodes[2].textContent, "内容A");
  } finally {
    teardown(m);
  }
});

test("外点 mousedown → onClose;弹层内/锚点内 mousedown 不关", () => {
  let closes = 0;
  const m = mountPopover({ onClose: () => closes++ });
  try {
    const tip = m.tip()!;
    fireMouse(tip); // 弹层内
    assert.equal(closes, 0, "弹层内 mousedown 不关");
    fireMouse(m.anchorEl); // 锚点内
    assert.equal(closes, 0, "锚点内 mousedown 不关");
    fireMouse(document.body); // 弹层外且锚点外
    assert.equal(closes, 1, "外点 mousedown 关一次");
    fireMouse(document.body);
    assert.equal(closes, 2, "每次外点均触发");
  } finally {
    teardown(m);
  }
});

test("Escape → onClose;其他键不关", () => {
  let closes = 0;
  const m = mountPopover({ onClose: () => closes++ });
  try {
    fireKey("Enter");
    assert.equal(closes, 0);
    fireKey("Escape");
    assert.equal(closes, 1);
    fireKey("Escape");
    assert.equal(closes, 2);
  } finally {
    teardown(m);
  }
});

test("window resize → 按新锚点矩形重算位置", () => {
  const m = mountPopover({});
  try {
    m.anchorEl.getBoundingClientRect = () =>
      ({ top: 0, bottom: 200, left: 0, right: 300, width: 300, height: 200 } as DOMRect);
    act(() => {
      window.dispatchEvent(new window.Event("resize"));
    });
    const tip = m.tip()!;
    assert.equal(tip.style.top, "208px"); // 200 + 8
    assert.equal(tip.style.right, "574px"); // 1024 - 300 - 300/2
  } finally {
    teardown(m);
  }
});

test("锚点缺失:渲染 null;定位 effect 短路;外点 mousedown 不关,Escape 仍关(原版字面)", () => {
  let closes = 0;
  const m = mountPopover({
    anchorRef: { current: null } as RefObject<HTMLDivElement>,
    onClose: () => closes++,
  });
  try {
    assert.equal(m.tip(), null, "未定位 → 渲染 null");
    fireMouse(document.body);
    assert.equal(closes, 0, "锚点门短路:外点不关");
    fireKey("Escape");
    assert.equal(closes, 1, "Escape 无锚点门:仍关");
    act(() => {
      window.dispatchEvent(new window.Event("resize"));
    });
    assert.equal(m.tip(), null, "无 resize 监听:定位 effect 早已 return");
  } finally {
    teardown(m);
  }
});

test("卸载:mousedown/keydown/resize 监听随 cleanup 移除", () => {
  let closes = 0;
  const m = mountPopover({ onClose: () => closes++ });
  act(() => {
    m.root.unmount();
  });
  fireMouse(document.body);
  fireKey("Escape");
  act(() => {
    window.dispatchEvent(new window.Event("resize"));
  });
  assert.equal(closes, 0, "卸载后监听不再触发");
  assert.equal(m.container.firstElementChild, null, "卸载后容器为空");
  teardown(m, true);
});
