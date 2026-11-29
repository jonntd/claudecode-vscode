/**
 * recovered-r7e.test —— 语义钉死:r7e(原 Txn @254698-254718,别名链 r7e = Rxn = Vt(Txn) @254719-254720)。
 *
 * 期望值逐字对齐原版(restored/webview/index.pretty.js):
 *   - svg:xmlns/viewBox="0 0 20 20"/fill="currentColor"/aria-hidden/data-slot(顺序同原版 props)
 *   - path:d 属性逐字快照(158 字符,机器提取)+ 无独立 fill(继承 svg 的 currentColor)
 *   - title/titleId:调用点 297116 为 m(r7e, { className: as.sparkIcon })(无 title)
 *     → 默认不渲染 <title>;Ke("title", { id: t }, e) → titleId 缺省时 <title> 无 id 属性
 *   - Object.assign(静态, n) → props 覆盖静态属性
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { r7e, type R7eProps } from "../components/recovered/r7e";

const render = (props?: Partial<R7eProps>) =>
  renderToStaticMarkup(createElement(r7e, props ?? {}));

const EXPECTED_D = `M11.983 1.907a.75.75 0 0 0-1.292-.657l-8.5 9.5A.75.75 0 0 0 2.75 12h6.572l-1.305 6.093a.75.75 0 0 0 1.292.657l8.5-9.5A.75.75 0 0 0 17.25 8h-6.572l1.305-6.093Z`;

test("svg 外层属性逐字对齐原版(无 props,同调用点 m(r7e, { className }))", () => {
  const html = render();
  assert.ok(
    html.startsWith(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon">`,
    ),
    "svg 开标签顺序与原版一致",
  );
  assert.ok(!html.includes("aria-labelledby"), "无 titleId 时不渲染 aria-labelledby");
});

test("path d 属性逐字快照(158 字符)", () => {
  const html = render();
  assert.equal(EXPECTED_D.length, 158);
  assert.ok(html.includes(`d="${EXPECTED_D}"`), "d 属性逐字");
});

test("仅一个 path,无独立 fill 属性(继承 svg 的 currentColor)", () => {
  const html = render();
  assert.equal((html.match(/<path/g) ?? []).length, 1, "仅一个 path");
  assert.ok(!html.includes("<path fill="), "path 无 fill 属性");
});

test("默认不渲染 title;title+titleId 渲染 <title id=…>,且 title 在 path 前", () => {
  assert.ok(!render().includes("<title"), "默认无 title(调用点 m(r7e, { className }))");
  const withTitle = render({ title: "Fast", titleId: "spark-id" });
  assert.ok(withTitle.includes(`<title id="spark-id">Fast</title>`), "title 逐字");
  assert.ok(withTitle.includes(`aria-labelledby="spark-id"`), "aria-labelledby 透传");
  assert.ok(withTitle.indexOf("<title") < withTitle.indexOf("<path"), "title 在 path 前");
});

test("titleId 缺省时 <title> 无 id 属性(Ke(\"title\", { id: t }) 语义)", () => {
  const html = render({ title: "Fast" });
  assert.ok(html.includes(`<title>Fast</title>`), "无 id 的 title");
});

test("props 透传且覆盖静态属性(Object.assign(静态, n) 语义)", () => {
  assert.ok(render({ className: "sparkIcon" }).includes(`class="sparkIcon"`), "className 透传");
  assert.ok(render({ fill: "#abc" }).includes(`fill="#abc"`), "props 覆盖静态 fill");
  assert.ok(!render({ fill: "#abc" }).includes(`fill="currentColor"`), "静态 fill 被覆盖");
});
