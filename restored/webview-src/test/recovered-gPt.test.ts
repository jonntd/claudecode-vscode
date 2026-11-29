/**
 * recovered-gPt.test —— 语义钉死:gPt Jupyter MCP 横幅
 * (原 gPt @ restored/webview/index.pretty.js 294825-294878,lU 类映射 @294819-294824)。
 *
 * 期望值逐字对齐原版(全部机器提取自 pretty.js 原文):
 *   1. 三道提前返回:otherPopupsVisible=true / status="inactive" /
 *      available 且 !isActiveEditorNotebook → 返回 null;
 *   2. 根 div class=banner_qR_Jng,data-state=status;
 *   3. 文案:notebookCount===1 → "Jupyter notebook detected",n>1 →
 *      `${n} Jupyter notebooks detected`;active → "Notebook connected";
 *      error → `Notebook error: ${error}`;
 *   4. 按钮:available → class=connectButton_qR_Jng type="button" 文案
 *      "Connect" onClick=onConnect;error → 同 class/type 文案 "Retry"
 *      onClick=onConnect;active → class=closeButton_qR_Jng type="button"
 *      aria-label/title="Disconnect notebook" onClick=onDisconnect,
 *      唯一子元素 12×12 eu(XMark,path d 逐字来自原 Kxn @254930-254951);
 *   5. 点击接线:available/error 分支点击只触发 onConnect,active 分支
 *      点击只触发 onDisconnect(原版 onClick 直传回调,事件对象原样给回)。
 * 运行方式与 scripts/run-tests.mjs 第 3 步同法(esbuild jsx automatic 打包后
 * node --test);本文件为单文件范围运行,非全量门禁。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import {
  gPt,
  type GptProps,
  type JupyterMcpBannerState,
} from "../components/recovered/gPt";

const AVAILABLE_1: JupyterMcpBannerState = {
  status: "available",
  notebookCount: 1,
  isActiveEditorNotebook: true,
};

const makeProps = (
  overrides: Partial<GptProps> & { state: JupyterMcpBannerState },
): GptProps => ({
  onConnect: () => {},
  onDisconnect: () => {},
  otherPopupsVisible: false,
  ...overrides,
});

const render = (props: GptProps) => renderToStaticMarkup(createElement(gPt, props));

// ---- 1. 三道提前返回 ----

test("otherPopupsVisible=true → 整体返回 null(避让弹窗)", () => {
  const html = render(makeProps({ otherPopupsVisible: true, state: AVAILABLE_1 }));
  assert.equal(html, "");
});

test('status="inactive" → 返回 null(不在 available/active/error 三态内)', () => {
  const html = render(makeProps({ state: { status: "inactive" } }));
  assert.equal(html, "");
});

test("available 且 isActiveEditorNotebook=false → 返回 null(当前编辑器非 notebook)", () => {
  const html = render(
    makeProps({ state: { status: "available", notebookCount: 2, isActiveEditorNotebook: false } }),
  );
  assert.equal(html, "");
});

// ---- 2+3+4. 静态结构快照(renderToStaticMarkup,onClick 不序列化) ----

test("available + notebookCount=1 → 根/文案/Connect 按钮逐字快照", () => {
  const html = render(makeProps({ state: AVAILABLE_1 }));
  assert.equal(
    html,
    `<div class="banner_qR_Jng" data-state="available">` +
      `<span class="text_qR_Jng">Jupyter notebook detected</span>` +
      `<button class="connectButton_qR_Jng" type="button">Connect</button>` +
      `</div>`,
  );
});

test("available + notebookCount=3 → 复数文案逐字对齐", () => {
  const html = render(
    makeProps({ state: { status: "available", notebookCount: 3, isActiveEditorNotebook: true } }),
  );
  assert.ok(html.includes(`<span class="text_qR_Jng">3 Jupyter notebooks detected</span>`));
});

test("active → data-state=active + Notebook connected + 断开按钮(aria/title/XMark 12×12)", () => {
  const html = render(makeProps({ state: { status: "active" } }));
  assert.ok(
    html.startsWith(`<div class="banner_qR_Jng" data-state="active">`),
    `根元素,实际: ${html.slice(0, 120)}`,
  );
  assert.ok(html.includes(`<span class="text_qR_Jng">Notebook connected</span>`));
  assert.ok(
    html.includes(
      `<button class="closeButton_qR_Jng" type="button" aria-label="Disconnect notebook" title="Disconnect notebook">`,
    ),
    `断开按钮开标签,实际: ${html}`,
  );
  assert.ok(
    html.includes(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon" width="12" height="12">`,
    ),
    `eu 图标开标签,实际: ${html}`,
  );
  assert.ok(
    html.includes(
      `<path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"></path>`,
    ),
    "XMark path d 逐字快照",
  );
});

test("error → Notebook error: <message> + Retry 按钮,data-state=error", () => {
  const html = render(makeProps({ state: { status: "error", error: "boom" } }));
  assert.equal(
    html,
    `<div class="banner_qR_Jng" data-state="error">` +
      `<span class="text_qR_Jng">Notebook error: boom</span>` +
      `<button class="connectButton_qR_Jng" type="button">Retry</button>` +
      `</div>`,
  );
});

// ---- 5. 点击接线(jsdom + createRoot,原版 onClick 直传) ----

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  cleanup: () => void;
};

function mount(props: GptProps): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(gPt, props));
  });
  return {
    root,
    container,
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

function click(m: Mount, selector: string): void {
  const el = m.container.querySelector(selector) as HTMLButtonElement;
  assert.ok(el, `找不到 ${selector}`);
  act(() => {
    el.dispatchEvent(new m.container.ownerDocument.defaultView!.MouseEvent("click", { bubbles: true }));
  });
}

test("available → 点击 Connect 只触发 onConnect", () => {
  let connected = 0;
  let disconnected = 0;
  const m = mount(
    makeProps({
      onConnect: () => {
        connected += 1;
      },
      onDisconnect: () => {
        disconnected += 1;
      },
      state: AVAILABLE_1,
    }),
  );
  click(m, "button.connectButton_qR_Jng");
  m.cleanup();
  assert.equal(connected, 1);
  assert.equal(disconnected, 0);
});

test("active → 点击断开按钮只触发 onDisconnect", () => {
  let connected = 0;
  let disconnected = 0;
  const m = mount(
    makeProps({
      onConnect: () => {
        connected += 1;
      },
      onDisconnect: () => {
        disconnected += 1;
      },
      state: { status: "active" },
    }),
  );
  click(m, "button.closeButton_qR_Jng");
  m.cleanup();
  assert.equal(connected, 0);
  assert.equal(disconnected, 1);
});

test("error → 点击 Retry 触发 onConnect(原版 error 分支与 available 同一 onClick 支路)", () => {
  let connected = 0;
  const m = mount(
    makeProps({
      onConnect: () => {
        connected += 1;
      },
      state: { status: "error", error: "boom" },
    }),
  );
  click(m, "button.connectButton_qR_Jng");
  m.cleanup();
  assert.equal(connected, 1);
});
