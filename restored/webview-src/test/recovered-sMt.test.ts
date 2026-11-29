/**
 * recovered-sMt.test —— 语义钉死:Chrome MCP 横幅
 * (原 sMt @ restored/webview/index.pretty.js 290957-290977,依赖 gy @290936-290956、
 *  cTe @285815-285821;文案/类名全部机器提取自 pretty.js 原文)。
 *
 * 期望值逐字对齐原版:
 *   1. otherPopupsVisible=true → 返回 null(@290958);
 *   2. 文案 switch(@290959-290970):connecting → "Connecting to browser…"
 *      (U+2026 省略号,hexdump e2 80 a6 核对);connected → noBrowsers 真则
 *      cTe([])(恒走 length===0 分支,钉死 "No browsers are connected…" 全句)
 *      否则 "Browser connected";error → `Browser error: ${error}`;
 *      default(disconnected)→ "";
 *   3. gy 底座(@290971-290976):data-color = error→"error" 否则 "normal";
 *      closeTooltip 固定 "Disconnect browser"(aria-label 与 title 同值);
 *      根 div class=banner_88YE4g,按钮 class=closeButton_88YE4g,无 type 属性;
 *      按钮唯一子元素为 12×12 关闭图标(width/height=12);
 *   4. 点击接线:点击关闭按钮只触发 onClose(原 onClose: t 直传,事件对象原样
 *      给回);横幅本体不接 onClick。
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
  sMt,
  cTe,
  type SMtProps,
  type ChromeMcpBannerState,
} from "../components/recovered/sMt";

const makeProps = (
  overrides: Partial<SMtProps> & { state: ChromeMcpBannerState },
): SMtProps => ({
  onClose: () => {},
  otherPopupsVisible: false,
  ...overrides,
});

const render = (props: SMtProps) => renderToStaticMarkup(createElement(sMt, props));

// ---- 1. otherPopupsVisible 避让 ----

test("otherPopupsVisible=true → 整体返回 null(避让弹窗,原 @290958)", () => {
  const html = render(
    makeProps({ otherPopupsVisible: true, state: { status: "connecting" } }),
  );
  assert.equal(html, "");
});

// ---- 2. 文案 switch ----

test('connecting → "Connecting to browser…"(省略号 U+2026,原 @290961-290962)', () => {
  const html = render(makeProps({ state: { status: "connecting" } }));
  assert.ok(html.includes(`>Connecting to browser…<`));
});

test('connected → "Browser connected"(noBrowsers 假,原 @290963-290964)', () => {
  const html = render(makeProps({ state: { status: "connected" } }));
  assert.ok(html.includes(`>Browser connected<`));
});

test("connected + noBrowsers=true → cTe([]) 全句(length===0 分支,原 @290964)", () => {
  const html = render(
    makeProps({ state: { status: "connected", noBrowsers: true } }),
  );
  // renderToStaticMarkup 会把文本节点中的撇号转义为 &#x27;(组件字面量本身
  // 逐字为 you're,由下方 cTe 直调测试钉死);此处钉转义后的序列化形态。
  assert.ok(
    html.includes(
      `>No browsers are connected. Open Chrome with the Claude extension and make sure you&#x27;re signed in to the same claude.ai account.<`,
    ),
  );
});

test('error → "Browser error: <message>"(模板字面量,原 @290965-290966)', () => {
  const html = render(makeProps({ state: { status: "error", error: "boom" } }));
  assert.ok(html.includes(`>Browser error: boom<`));
});

test("error + 空串消息 → \"Browser error: \"(模板字面量原样保留)", () => {
  const html = render(makeProps({ state: { status: "error", error: "" } }));
  assert.ok(html.includes(`>Browser error: <`));
});

test("disconnected(default 分支,调用点排除后不可达)→ 空文案横幅仍渲染(原 @290967-290968)", () => {
  const html = render(makeProps({ state: { status: "disconnected" } }));
  // 组件自身不过滤 disconnected:横幅本体在、正文为空、色为 normal
  assert.ok(html.startsWith(`<div class="banner_88YE4g" data-color="normal">`));
  assert.ok(html.includes(`>Connecting to browser…<`) === false);
  assert.ok(html.includes(`>Browser connected<`) === false);
  assert.ok(html.includes(`Browser error: `) === false);
  assert.ok(html.includes(`<button class="closeButton_88YE4g"`), "关闭按钮仍在");
});

// ---- 2b. cTe 逐字(cTe @285896;sMt 仅经 cTe([]) 触达 length===0 分支) ----

test("cTe([]) → No browsers 全句;其余分支逐字钉死(1 台/多台)", () => {
  assert.equal(
    cTe([]),
    "No browsers are connected. Open Chrome with the Claude extension and make sure you're signed in to the same claude.ai account.",
  );
  assert.equal(
    cTe([{ device_id: "d1", name: "Chrome" }]),
    "One browser is connected:",
  );
  assert.equal(
    cTe([
      { device_id: "d1", name: "Chrome" },
      { device_id: "d2", name: "Firefox" },
    ]),
    "Choose which browser to use (2 connected):",
  );
});

// ---- 3. gy 底座静态结构(data-color / closeTooltip / 按钮 / 12×12 图标) ----

test("connecting → data-color=normal + aria-label/title=Disconnect browser + 无 type 属性", () => {
  const html = render(makeProps({ state: { status: "connecting" } }));
  assert.ok(html.startsWith(`<div class="banner_88YE4g" data-color="normal">`));
  assert.ok(html.includes(`aria-label="Disconnect browser"`));
  assert.ok(html.includes(`title="Disconnect browser"`));
  assert.ok(!html.includes(`type="button"`), "原版 gy 关闭按钮无 type 属性");
  assert.ok(html.includes(`width="12" height="12"`), "关闭图标 12×12");
});

test("error → data-color=error(唯一 error 取色分支,原 @290972)", () => {
  const html = render(makeProps({ state: { status: "error", error: "x" } }));
  assert.ok(html.startsWith(`<div class="banner_88YE4g" data-color="error">`));
});

test("connected/connected+noBrowsers → data-color=normal", () => {
  for (const state of [
    { status: "connected" as const },
    { status: "connected" as const, noBrowsers: true },
  ]) {
    const html = render(makeProps({ state }));
    assert.ok(html.includes(`data-color="normal"`));
  }
});

// ---- 4. 点击接线(jsdom + createRoot,原 onClose: t 直传) ----

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  cleanup: () => void;
};

function mount(props: SMtProps): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(sMt, props));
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

test("connecting → 点击关闭按钮只触发 onClose(事件对象原样给回);横幅本体无 onClick", () => {
  let calls = 0;
  let seenType = "";
  const m = mount(
    makeProps({
      state: { status: "connecting" },
      onClose: (event) => {
        calls += 1;
        seenType = event.type;
      },
    }),
  );
  try {
    const banner = m.container.firstElementChild as HTMLDivElement | null;
    assert.ok(banner, "应渲染横幅根 div");
    // 横幅本体点击不触发 onClose
    act(() => {
      banner!.dispatchEvent(
        new m.container.ownerDocument.defaultView!.MouseEvent("click", { bubbles: true }),
      );
    });
    assert.equal(calls, 0, "横幅本体不接 onClick");
    click(m, "button");
    assert.equal(calls, 1, "点按钮恰触发一次 onClose");
    assert.equal(seenType, "click", "事件对象原样给回");
  } finally {
    m.cleanup();
  }
});
