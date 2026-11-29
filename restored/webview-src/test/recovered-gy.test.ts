/**
 * recovered-gy.test —— 语义钉死:横幅条基组件(原 gy @290936-290956)。
 *
 * 原版逐条钉住(restored/webview/index.pretty.js):
 *   1. 根节点 div.banner_88YE4g(原 ATe.banner @290935/290943),data-color
 *      来自 color,缺省 "normal"(@290937)。
 *   2. 结构顺序:children 在前、关闭按钮在后(原 children: [t, m("button",…)]
 *      @290945-290954)。
 *   3. 关闭按钮 closeButton_88YE4g(@290948),aria-label 与 title 同为
 *      closeTooltip,缺省 "Close"(@290940/290950-290951);原版无 type 属性。
 *   4. 按钮唯一子元素是 12×12 关闭图标 eu(@290952;= Kxn 副本 CloseIcon,
 *      viewBox 0 0 20 20)。
 *   5. 点击按钮 → onClose 收到点击事件对象(原 onClick: n 直传 @290949)。
 *   6. 调用点取值钉死:sMt @290971-290974 color normal|error + "Disconnect
 *      browser";LPt @295281-295284 color "error" + "Dismiss";TPt
 *      @295342-295345 color "warning" + "Dismiss warning"。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { gy } from "../components/recovered/gy";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 挂载句柄 */
type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  /** 取根横幅 div(未渲染时为 null) */
  banner: () => HTMLDivElement | null;
  /** 取关闭按钮(不存在时为 null) */
  closeButton: () => HTMLButtonElement | null;
};

function mountGy(props: {
  color?: string;
  onClose?: (event: ReactMouseEventLike) => void;
  closeTooltip?: string;
}, children?: ReactNode): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(
        gy,
        {
          color: props.color,
          onClose: props.onClose,
          closeTooltip: props.closeTooltip,
        },
        children,
      ),
    );
  });
  return {
    root,
    container,
    banner: () => (container.firstElementChild as HTMLDivElement | null),
    closeButton: () => container.querySelector("button"),
  };
}

/** onClose 回调签名(测试侧宽松别名,真实签名见 GyProps) */
type ReactMouseEventLike = { type: string };

function fireClick(target: Element): void {
  target.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
}

function teardown(m: Mount): void {
  act(() => {
    m.root.unmount();
  });
  m.container.remove();
}

test("缺省渲染:banner_88YE4g + data-color=normal,children 在前按钮在后,aria-label/title=Close", () => {
  const m = mountGy({}, "内容A");
  try {
    const banner = m.banner();
    assert.ok(banner, "应渲染横幅根 div");
    assert.equal(banner!.className, "banner_88YE4g");
    assert.equal(banner!.getAttribute("data-color"), "normal", "缺省 color=normal");
    // 顺序:children 文本节点在前、button 在后(原 children 数组次序)
    const nodes = Array.from(banner!.childNodes);
    assert.equal(nodes.length, 2);
    assert.equal(nodes[0].nodeType, 3 /* TEXT_NODE */);
    assert.equal(nodes[0].textContent, "内容A");
    assert.equal(nodes[1].nodeType, 1 /* ELEMENT_NODE */);
    const btn = m.closeButton();
    assert.ok(btn);
    assert.equal(btn!.className, "closeButton_88YE4g");
    assert.equal(btn!.getAttribute("aria-label"), "Close", "缺省 closeTooltip=Close");
    assert.equal(btn!.getAttribute("title"), "Close");
    assert.equal(btn!.getAttribute("type"), null, "原版按钮无 type 属性");
  } finally {
    teardown(m);
  }
});

test("调用点取值:sMt error + Disconnect browser / LPt error + Dismiss / TPt warning + Dismiss warning", () => {
  for (const cs of [
    { color: "error", closeTooltip: "Disconnect browser", who: "sMt @290971-290974" },
    { color: "error", closeTooltip: "Dismiss", who: "LPt @295281-295284" },
    { color: "warning", closeTooltip: "Dismiss warning", who: "TPt @295342-295345" },
  ]) {
    const m = mountGy({ color: cs.color, closeTooltip: cs.closeTooltip }, "X");
    try {
      const banner = m.banner()!;
      assert.equal(banner.getAttribute("data-color"), cs.color, `${cs.who}: data-color`);
      const btn = m.closeButton()!;
      assert.equal(btn.getAttribute("aria-label"), cs.closeTooltip, `${cs.who}: aria-label`);
      assert.equal(btn.getAttribute("title"), cs.closeTooltip, `${cs.who}: title`);
    } finally {
      teardown(m);
    }
  }
});

test("点击按钮 → onClose 收到点击事件对象(原 onClick: n 直传)", () => {
  let seen: ReactMouseEventLike | null = null;
  const m = mountGy({ onClose: (ev) => { seen = ev; } });
  try {
    fireClick(m.closeButton()!);
    assert.ok(seen, "onClose 应被调用且收到事件对象");
    assert.equal((seen as ReactMouseEventLike).type, "click");
    fireClick(m.banner()!); // 点横幅本体不触发(原版 onClick 只挂在按钮上)
    assert.ok(m.closeButton()!.textContent === "", "点击后不自动卸载,仍挂载");
  } finally {
    teardown(m);
  }
});

test("按钮唯一子元素为 12×12 关闭 X 图标(eu=Kxn 副本 CloseIcon)", () => {
  const m = mountGy({}, "X");
  try {
    const btn = m.closeButton()!;
    const kids = Array.from(btn.children);
    assert.equal(kids.length, 1, "按钮只有图标一个元素子节点");
    const svg = kids[0] as SVGSVGElement;
    assert.equal(svg.tagName, "svg");
    assert.equal(svg.getAttribute("width"), "12", "原 eu 调用 width: 12");
    assert.equal(svg.getAttribute("height"), "12", "原 eu 调用 height: 12");
    assert.equal(svg.getAttribute("viewBox"), "0 0 20 20", "eu=Kxn @254930-254951 视图框");
  } finally {
    teardown(m);
  }
});

test("children 为元素(LPt 的 span 形态)原样渲染在按钮之前", () => {
  const span = createElement("span", {
    style: { minWidth: 0, overflowWrap: "anywhere" },
  }, "Remote Control error: boom");
  const m = mountGy({ color: "error", closeTooltip: "Dismiss" }, span as unknown as ReactNode);
  try {
    const banner = m.banner()!;
    const nodes = Array.from(banner.childNodes);
    assert.equal(nodes.length, 2);
    assert.equal((nodes[0] as Element).tagName, "SPAN", "span 在前");
    assert.equal((nodes[0] as Element).textContent, "Remote Control error: boom");
    assert.equal(nodes[1].nodeType, 1);
    assert.equal((nodes[1] as Element).tagName, "BUTTON");
    assert.equal(banner.getAttribute("data-color"), "error");
  } finally {
    teardown(m);
  }
});
