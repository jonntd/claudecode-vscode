/**
 * recovered-DMt.test —— 语义钉死:DMt Debugger MCP 横幅
 * (原 DMt @ restored/webview/index.pretty.js 292452-292478,sle 类映射 @292447-292451)。
 *
 * 期望值逐字对齐原版(全部机器提取自 pretty.js 原文):
 *   1. 两道提前返回:otherPopupsVisible=true(@292453)/ status 非
 *      active 且非 error(@292454)→ 返回 null;
 *   2. 根 div class=banner_Y2riFA,data-state=status(@292465-292467);
 *   3. 文案:active → "Debugger connected"(@292457-292458);error →
 *      `Debugger error: ${error}`(@292459-292460);default → ""(收窄后不可达,
 *      原样保留,以 error="" 空串钉住模板字面量行为);
 *   4. 按钮:class=helpButton_Y2riFA type="button" 文案 "Ask Claude for help"
 *      (@292470-292475),onClick 直传 onAskForHelp,无 aria-label/title,
 *      无子元素;
 *   5. 点击接线:点击按钮只触发 onAskForHelp(原版 onClick: t 直传,
 *      事件对象原样给回);横幅本体不接 onClick。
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
  DMt,
  type DMtProps,
  type DebuggerMcpBannerState,
} from "../components/recovered/DMt";

const makeProps = (
  overrides: Partial<DMtProps> & { state: DebuggerMcpBannerState },
): DMtProps => ({
  onAskForHelp: () => {},
  otherPopupsVisible: false,
  ...overrides,
});

const render = (props: DMtProps) => renderToStaticMarkup(createElement(DMt, props));

// ---- 1. 两道提前返回 ----

test("otherPopupsVisible=true → 整体返回 null(避让弹窗,原 @292453)", () => {
  const html = render(
    makeProps({ otherPopupsVisible: true, state: { status: "active" } }),
  );
  assert.equal(html, "");
});

test('status="inactive" → 返回 null(不在 active/error 两态内,原 @292454)', () => {
  const html = render(makeProps({ state: { status: "inactive" } }));
  assert.equal(html, "");
});

// ---- 2+3+4. 静态结构快照(renderToStaticMarkup,onClick 不序列化) ----

test("active → 根/文案/按钮逐字快照,data-state=active", () => {
  const html = render(makeProps({ state: { status: "active" } }));
  assert.equal(
    html,
    `<div class="banner_Y2riFA" data-state="active">` +
      `<span class="text_Y2riFA">Debugger connected</span>` +
      `<button class="helpButton_Y2riFA" type="button">Ask Claude for help</button>` +
      `</div>`,
  );
});

test("error → Debugger error: <message> 逐字快照,data-state=error", () => {
  const html = render(makeProps({ state: { status: "error", error: "boom" } }));
  assert.equal(
    html,
    `<div class="banner_Y2riFA" data-state="error">` +
      `<span class="text_Y2riFA">Debugger error: boom</span>` +
      `<button class="helpButton_Y2riFA" type="button">Ask Claude for help</button>` +
      `</div>`,
  );
});

test('error + 空串消息 → "Debugger error: "(default 分支收窄后不可达,模板字面量原样保留)', () => {
  const html = render(makeProps({ state: { status: "error", error: "" } }));
  assert.ok(html.includes(`<span class="text_Y2riFA">Debugger error: </span>`));
});

test("按钮无 aria-label/title、无子元素(原版只设 className/onClick/type/children)", () => {
  const html = render(makeProps({ state: { status: "active" } }));
  assert.ok(!html.includes("aria-label"));
  assert.ok(!html.includes("title="));
  assert.ok(html.includes(`<button class="helpButton_Y2riFA" type="button">`));
});

// ---- 5. 点击接线(jsdom + createRoot,原版 onClick: t 直传) ----

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  cleanup: () => void;
};

function mount(props: DMtProps): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(DMt, props));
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
  const el = m.container.querySelector(selector) as HTMLButtonElement | null;
  assert.ok(el, `找不到 ${selector}`);
  act(() => {
    el.dispatchEvent(
      new m.container.ownerDocument.defaultView!.MouseEvent("click", { bubbles: true }),
    );
  });
}

test("active → 点击按钮只触发 onAskForHelp(事件对象原样给回)", () => {
  let calls = 0;
  let seenType = "";
  const m = mount(
    makeProps({
      onAskForHelp: (event) => {
        calls += 1;
        seenType = event.type;
      },
      state: { status: "active" },
    }),
  );
  try {
    click(m, "button.helpButton_Y2riFA");
    assert.equal(calls, 1);
    assert.equal(seenType, "click");
  } finally {
    m.cleanup();
  }
});

test("error 态点击同样接线;横幅本体(div)无 onClick,点击不触发回调", () => {
  let calls = 0;
  const m = mount(
    makeProps({
      onAskForHelp: () => {
        calls += 1;
      },
      state: { status: "error", error: "boom" },
    }),
  );
  try {
    const banner = m.container.querySelector("div.banner_Y2riFA");
    assert.ok(banner);
    act(() => {
      banner!.dispatchEvent(
        new m.container.ownerDocument.defaultView!.MouseEvent("click", { bubbles: true }),
      );
    });
    assert.equal(calls, 0, "横幅本体不应接 onClick");
    click(m, "button.helpButton_Y2riFA");
    assert.equal(calls, 1, "按钮点击触发 onAskForHelp");
  } finally {
    m.cleanup();
  }
});
