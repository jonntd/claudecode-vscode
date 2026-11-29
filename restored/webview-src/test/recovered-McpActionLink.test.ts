/**
 * recovered-McpActionLink.test —— 语义钉死:McpActionLink(原 aa @266002-266012)。
 *
 * 原版逐条钉住(restored/webview/index.pretty.js):
 *   1. 渲染结构:<a href="#">,className/style/children 三者透传
 *      (原 m("a", { href: "#", className: t, style: n, children: i })。
 *      调用点:Ee.retryLink Retry、Ee.link 重开认证页、style=Vae 动作链接)。
 *   2. 点击:先 Mb(@265999 —— preventDefault + stopPropagation),再 onAction(),
 *      onAction 不收事件对象(原 (o) => { (Mb(o), e()); })。
 *      —— preventDefault:事件 defaultPrevented=true(href="#" 不跳转);
 *      —— stopPropagation:冒泡被阻断,body 级监听不触发;
 *      —— onAction 无参调用。
 *   3. props 可省略:className/style 缺省 → 无 class/style 属性;
 *      children 缺省 → 空锚点(原版 children: undefined 直传)。
 *   4. 连续点击每次都触发(无 once/去重逻辑)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { McpActionLink } from "../components/recovered/McpActionLink";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 挂载句柄 */
type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  /** 取当前 <a> 根元素(组件恒渲染 a) */
  anchor: () => HTMLAnchorElement;
};

function mount(
  props: { onAction: (...args: unknown[]) => void; className?: string; style?: Record<string, string> },
  children?: string,
): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(McpActionLink, props as never, children),
    );
  });
  return {
    root,
    container,
    anchor: () => container.querySelector("a") as HTMLAnchorElement,
  };
}

test("渲染结构:a[href=#] 且 className/style/children 透传", () => {
  const m = mount(
    { onAction: () => {}, className: "retryLink_LINK", style: { color: "red", cursor: "pointer" } },
    "Retry",
  );
  const a = m.anchor();
  assert.equal(a.tagName, "A");
  assert.equal(a.getAttribute("href"), "#");
  assert.equal(a.getAttribute("class"), "retryLink_LINK");
  assert.equal(a.getAttribute("style"), "color: red; cursor: pointer;");
  assert.equal(a.textContent, "Retry");
});

test("点击:preventDefault 生效(defaultPrevented=true,# 不跳转)", () => {
  let calls = 0;
  const m = mount({ onAction: () => { calls++; } });
  const a = m.anchor();
  const ev = new window.MouseEvent("click", { bubbles: true, cancelable: true });
  act(() => { a.dispatchEvent(ev); });
  assert.equal(ev.defaultPrevented, true);
  assert.equal(calls, 1);
});

test("点击:stopPropagation 阻断冒泡,body 级监听不触发", () => {
  let bodyClicks = 0;
  const onBody = () => { bodyClicks++; };
  document.body.addEventListener("click", onBody);
  try {
    const m = mount({ onAction: () => {} });
    const a = m.anchor();
    act(() => {
      a.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    assert.equal(bodyClicks, 0);
  } finally {
    document.body.removeEventListener("click", onBody);
  }
});

test("点击:onAction 无参调用(原 (o) => { (Mb(o), e()); })", () => {
  const argLists: unknown[][] = [];
  const m = mount({ onAction: (...args: unknown[]) => { argLists.push(args); } });
  act(() => {
    m.anchor().dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  assert.equal(argLists.length, 1);
  assert.equal(argLists[0]!.length, 0);
});

test("连续点击:每次都触发 onAction(无 once/去重)", () => {
  let calls = 0;
  const m = mount({ onAction: () => { calls++; } });
  const a = m.anchor();
  act(() => {
    a.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    a.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  assert.equal(calls, 2);
});

test("props 缺省:无 class/style 属性;children 缺省 → 空锚点", () => {
  const m = mount({ onAction: () => {} });
  const a = m.anchor();
  assert.equal(a.getAttribute("class"), null);
  assert.equal(a.getAttribute("style"), null);
  assert.equal(a.textContent, "");
  assert.equal(a.getAttribute("href"), "#");
});
