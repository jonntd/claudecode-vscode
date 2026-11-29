/**
 * recovered-HistoryIcon.test —— 语义钉死:HistoryIcon(原 Hse @272064-272077)。
 *
 * 期望值逐字对齐原版(restored/webview/index.pretty.js):
 *   - svg:width=20 height=20 viewBox="0 0 20 20" fill="none" xmlns=…(顺序同原版 props)
 *   - path:d 属性逐字快照(537 字符,机器提取)+ fill="currentColor"
 *   - 无 props 调用(原版两个调用点均为 m(Hse, {}))→ 不出现 class 属性
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { HistoryIcon } from "../components/recovered/HistoryIcon";

const render = (props?: { className?: string }) =>
  renderToStaticMarkup(HistoryIcon(props ?? {}) as React.ReactElement);

const EXPECTED_D =
  `M10 2.5C14.1421 2.5 17.5 5.85786 17.5 10C17.5 14.1421 14.1421 17.5 10 17.5C5.85786 17.5 2.5 14.1421 2.5 10C2.5 5.85786 5.85786 2.5 10 2.5ZM10 3.5C6.41015 3.5 3.5 6.41015 3.5 10C3.5 13.5899 6.41015 16.5 10 16.5C13.5899 16.5 16.5 13.5899 16.5 10C16.5 6.41015 13.5899 3.5 10 3.5ZM10 5C10.2761 5 10.5 5.22386 10.5 5.5V9.66895L13.6973 11.04L13.7852 11.0898C13.9763 11.2224 14.0552 11.4751 13.96 11.6973C13.8647 11.9193 13.6272 12.0372 13.3994 11.9902L13.3027 11.96L9.80273 10.46C9.61896 10.3811 9.5 10.2 9.5 10V5.5C9.5 5.22386 9.72386 5 10 5Z`;

test("svg 外层属性逐字对齐原版", () => {
  const html = render();
  assert.ok(
    html.includes(`<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">`),
    "外层 svg 开标签",
  );
});

test("path d 属性逐字快照(537 字符)", () => {
  const html = render();
  assert.equal(EXPECTED_D.length, 537);
  assert.ok(html.includes(`d="${EXPECTED_D}"`), "d 属性逐字");
});

test("path fill=currentColor,且仅一个 path", () => {
  const html = render();
  assert.ok(html.includes(`fill="currentColor"`), "path fill");
  assert.equal((html.match(/<path/g) ?? []).length, 1, "仅一个 path");
});

test("无 props 时不渲染 class;传 className 时透传", () => {
  assert.ok(!render().includes("class="), "无 class 属性");
  assert.ok(render({ className: "x" }).includes(`class="x"`), "className 透传");
});
