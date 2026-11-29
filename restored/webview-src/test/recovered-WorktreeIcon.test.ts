/**
 * recovered-WorktreeIcon.test —— 语义钉死:WorktreeIcon(原 wIe @270188-270194)。
 *
 * 期望值逐字对齐原版(restored/webview/index.pretty.js):
 *   - path d 属性逐字快照(789 字符,机器提取自 270192 行,未手抄)
 *   - Fe 壳 @270153-270187:无 vectorSizeOverride 时 svg 包于 size×size 的
 *     flex 居中 div;vectorSize = H9n[size](12→16,14→16,16→20,20→20,…);
 *     fill="currentColor" / style=flex-shrink:0 / aria-hidden=!alt
 *   - 真机调用点 @309343:m(wIe, { size: 14, className: kl.worktreeBannerIcon })
 *     → div 14px + svg 16×16,class 同透传于 div 与 svg
 *   - vectorSizeOverride 直接返回裸 svg(原版 if (t) return a)
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { WorktreeIcon } from "../components/recovered/WorktreeIcon";

const render = (props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(WorktreeIcon(props) as React.ReactElement);

const EXPECTED_D =
  `M14 3C15.1046 3 16 3.89543 16 5C16 5.93162 15.3622 6.71129 14.5 6.93359V8C14.5 9.38071 13.3807 10.5 12 10.5H6.5V13.0654C7.36232 13.2877 8 14.0683 8 15C8 16.1046 7.10457 17 6 17C4.89543 17 4 16.1046 4 15C4 14.0683 4.63768 13.2877 5.5 13.0654V6.93359C4.6378 6.71129 4 5.93162 4 5C4 3.89543 4.89543 3 6 3C7.10457 3 8 3.89543 8 5C8 5.93162 7.3622 6.71129 6.5 6.93359V9.5H12C12.8284 9.5 13.5 8.82843 13.5 8V6.93359C12.6378 6.71129 12 5.93162 12 5C12 3.89543 12.8954 3 14 3ZM6 14C5.44772 14 5 14.4477 5 15C5 15.5523 5.44772 16 6 16C6.55228 16 7 15.5523 7 15C7 14.4477 6.55228 14 6 14ZM6 4C5.44772 4 5 4.44772 5 5C5 5.55228 5.44772 6 6 6C6.55228 6 7 5.55228 7 5C7 4.44772 6.55228 4 6 4ZM14 4C13.4477 4 13 4.44772 13 5C13 5.55228 13.4477 6 14 6C14.5523 6 15 5.55228 15 5C15 4.44772 14.5523 4 14 4Z`;

test("path d 属性逐字快照(789 字符,机器提取)", () => {
  const html = render();
  assert.equal(EXPECTED_D.length, 789);
  assert.ok(html.includes(`d="${EXPECTED_D}"`), "d 属性逐字");
});

test("默认渲染:Fe 壳 = size×size flex 居中 div + svg(20/20)", () => {
  const html = render();
  assert.ok(
    html.startsWith(
      `<div style="width:20px;height:20px;display:flex;align-items:center;justify-content:center">`,
    ),
    "外层 flex 居中 div(默认 size=20)",
  );
  assert.ok(
    html.includes(
      `<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0" aria-hidden="true">`,
    ),
    "svg 开标签逐字(含 fill/xmlns/flex-shrink/aria-hidden)",
  );
});

test("真机调用点形态 @309343:size=14 → div 14px + svg 16×16(H9n 映射),class 双层透传", () => {
  const html = render({ size: 14, className: "worktreeBannerIcon_aqhumA" });
  assert.ok(html.startsWith(`<div class="worktreeBannerIcon_aqhumA" style="width:14px;height:14px;`), "div 14px + class");
  assert.ok(html.includes(`<svg width="16" height="16"`), "H9n[14]=16 → svg 16×16");
  assert.equal((html.match(/worktreeBannerIcon_aqhumA/g) ?? []).length, 2, "class 同透传于 div 与 svg");
});

test("fill=currentColor 且仅一个 path;未传 alt 时不渲染 aria-label", () => {
  const html = render();
  assert.equal((html.match(/<path/g) ?? []).length, 1, "仅一个 path");
  assert.ok(html.includes(`fill="currentColor"`), "svg fill");
  assert.ok(!html.includes("aria-label"), "无 aria-label");
});

test("vectorSizeOverride → 原版 if (t) return a:裸 svg,无 div 包装", () => {
  const html = render({ size: 14, vectorSizeOverride: 12 });
  assert.ok(html.startsWith(`<svg width="12" height="12"`), "裸 svg 12×12");
  assert.ok(!html.includes("<div"), "无 div 包装");
});

test("alt → aria-label 渲染(原版 aria-label:i / aria-hidden:!i)", () => {
  const html = render({ alt: "worktree" });
  assert.ok(html.includes(`aria-label="worktree"`), "aria-label");
  assert.ok(html.includes(`aria-hidden="false"`), "aria-hidden 取反为 false");
});
