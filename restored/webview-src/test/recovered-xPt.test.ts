/**
 * recovered-xPt.test —— 语义钉死:xPt 占位(原 xPt @ restored/webview/
 * index.pretty.js 294916-294942;294943 为其后的 Ae(),打包基础设施不转写)。
 *
 * ⚠️ 麦克风组件,双层禁用纪律:组件本体是占位(仅 import/占位,不还原功能)。
 * 本测试钉死的是占位契约本身:
 *   1. 渲染 <div class=…>{children}</div> —— 原版 i(滚动条宽度)恒 0 分支;
 *   2. 不写 style 属性(原版功能 = 测宽回填 right,禁用纪律下不还原);
 *   3. scrollerRef 不被消费:current 指向"可测出非零宽度"的假元素,
 *      输出仍与 current=null 完全一致;
 *   4. 无 className 时无 class 属性;children 元素/数组逐个透传保序。
 *
 * 运行方式与 scripts/run-tests.mjs 第 3 步同法(esbuild jsx automatic 打包后
 * node --test);本文件为单文件范围运行,非全量门禁。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { xPt } from "../components/recovered/xPt";

const render = (props: Parameters<typeof xPt>[0]) =>
  renderToStaticMarkup(createElement(xPt, props));

test("占位渲染 div:className 透传,字符串 children 保序(精确快照)", () => {
  const html = render({
    scrollerRef: { current: null },
    className: "micButtonWrapper_cKsPxg",
    children: ["a", "b"],
  });
  assert.equal(html, `<div class="micButtonWrapper_cKsPxg">ab</div>`);
});

test("不渲染 style 属性(禁用纪律:原版测宽回填 right 未还原)", () => {
  const html = render({
    scrollerRef: { current: null },
    className: "x",
    children: null,
  });
  assert.ok(!html.includes("style"), `不应出现 style:${html}`);
});

test("scrollerRef 不被消费:current 指向可测出非零宽度的假元素,输出不变", () => {
  const fake = {
    scrollHeight: 100,
    clientHeight: 50,
    offsetWidth: 200,
    clientWidth: 150,
  } as unknown as HTMLDivElement;
  const html = render({
    scrollerRef: { current: fake },
    className: "x",
    children: "c",
  });
  assert.equal(html, `<div class="x">c</div>`);
});

test("无 className 时不渲染 class 属性", () => {
  const html = render({ scrollerRef: { current: null }, children: "c" });
  assert.equal(html, "<div>c</div>");
});

test("children 元素节点透传(嵌套结构逐字)", () => {
  const html = render({
    scrollerRef: { current: null },
    className: "w",
    children: [
      createElement("span", { key: "s" }, "hi"),
      createElement("em", { key: "e" }),
    ],
  });
  assert.equal(html, `<div class="w"><span>hi</span><em></em></div>`);
});
