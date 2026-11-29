/**
 * recovered-LearnClaudeCodeIcon.test —— 语义钉死:LearnClaudeCodeIcon(原 Cxn @254620-254642,
 * Sxn=i7e 为其 forwardRef 别名,restored/webview/index.pretty.js)。
 *
 * 期望值逐字对齐原版:
 *   - svg:xmlns/viewBox="0 0 20 20"/fill="currentColor"/aria-hidden/data-slot(顺序同原版 props)
 *   - path:fill-rule/clip-rule="evenodd",d 属性逐字快照(887 字符,机器提取)
 *   - title/titleId:调用点 309242 为 m(i7e, {})(无 title)→ 默认不渲染 <title>;
 *     Ke("title", { id: t }, e) → titleId 缺省时 <title> 无 id 属性
 *   - Object.assign(静态, n) → props 覆盖静态属性
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  LearnClaudeCodeIcon,
  type LearnClaudeCodeIconProps,
} from "../components/recovered/LearnClaudeCodeIcon";

const render = (props?: Partial<LearnClaudeCodeIconProps>) =>
  renderToStaticMarkup(createElement(LearnClaudeCodeIcon, props ?? {}));

const EXPECTED_D = `M9.664 1.319a.75.75 0 0 1 .672 0 41.059 41.059 0 0 1 8.198 5.424.75.75 0 0 1-.254 1.285 31.372 31.372 0 0 0-7.86 3.83.75.75 0 0 1-.84 0 31.508 31.508 0 0 0-2.08-1.287V9.394c0-.244.116-.463.302-.592a35.504 35.504 0 0 1 3.305-2.033.75.75 0 0 0-.714-1.319 37 37 0 0 0-3.446 2.12A2.216 2.216 0 0 0 6 9.393v.38a31.293 31.293 0 0 0-4.28-1.746.75.75 0 0 1-.254-1.285 41.059 41.059 0 0 1 8.198-5.424ZM6 11.459a29.848 29.848 0 0 0-2.455-1.158 41.029 41.029 0 0 0-.39 3.114.75.75 0 0 0 .419.74c.528.256 1.046.53 1.554.82-.21.324-.455.63-.739.914a.75.75 0 1 0 1.06 1.06c.37-.369.69-.77.96-1.193a26.61 26.61 0 0 1 3.095 2.348.75.75 0 0 0 .992 0 26.547 26.547 0 0 1 5.93-3.95.75.75 0 0 0 .42-.739 41.053 41.053 0 0 0-.39-3.114 29.925 29.925 0 0 0-5.199 2.801 2.25 2.25 0 0 1-2.514 0c-.41-.275-.826-.541-1.25-.797a6.985 6.985 0 0 1-1.084 3.45 26.503 26.503 0 0 0-1.281-.78A5.487 5.487 0 0 0 6 12v-.54Z`;

test("svg 外层属性逐字对齐原版(无 props,同调用点 m(i7e, {}))", () => {
  const html = render();
  assert.ok(
    html.startsWith(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon">`,
    ),
    "svg 开标签顺序与原版一致",
  );
  assert.ok(!html.includes("aria-labelledby"), "无 titleId 时不渲染 aria-labelledby");
});

test("path d 属性逐字快照(887 字符)", () => {
  const html = render();
  assert.equal(EXPECTED_D.length, 887);
  assert.ok(html.includes(`d="${EXPECTED_D}"`), "d 属性逐字");
});

test("path fill-rule/clip-rule=evenodd,且仅一个 path", () => {
  const html = render();
  assert.ok(html.includes(`fill-rule="evenodd"`), "fillRule → fill-rule");
  assert.ok(html.includes(`clip-rule="evenodd"`), "clipRule → clip-rule");
  assert.equal((html.match(/<path/g) ?? []).length, 1, "仅一个 path");
});

test("默认不渲染 title;title+titleId 渲染 <title id=…>", () => {
  assert.ok(!render().includes("<title"), "默认无 title(调用点 m(i7e, {}))");
  const withTitle = render({ title: "Learn Claude Code", titleId: "learn-icon-title" });
  assert.ok(withTitle.includes(`<title id="learn-icon-title">Learn Claude Code</title>`), "title 逐字");
  assert.ok(withTitle.includes(`aria-labelledby="learn-icon-title"`), "aria-labelledby 透传");
  assert.ok(withTitle.indexOf("<title") < withTitle.indexOf("<path"), "title 在 path 前");
});

test("titleId 缺省时 <title> 无 id 属性(Ke(\"title\", { id: t }) 语义)", () => {
  const html = render({ title: "Learn Claude Code" });
  assert.ok(html.includes(`<title>Learn Claude Code</title>`), "无 id 的 title");
});

test("props 透传且覆盖静态属性(Object.assign(静态, n) 语义)", () => {
  assert.ok(render({ className: "x" }).includes(`class="x"`), "className 透传");
  assert.ok(render({ fill: "#abc" }).includes(`fill="#abc"`), "props 覆盖静态 fill");
  assert.ok(!render({ fill: "#abc" }).includes(`fill="currentColor"`), "静态 fill 被覆盖");
});
