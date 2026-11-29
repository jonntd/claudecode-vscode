/**
 * recovered-Y7.test —— 语义钉死:Y7 终端图标(原 Y7 @281192-281213)。
 *
 * 期望值逐字对齐原版(restored/webview/index.pretty.js,机器提取 sha256 校验):
 *   - svg:className=HAt.icon("icon_4yNfQQ") width/height=size(默认 16)
 *     viewBox="0 0 20 20" xmlns=…;无 fill 属性(填充由 CSS 类提供)
 *   - 三条 path d 属性逐字快照(363/134/275 字符);第三条 fill-rule/clip-rule=evenodd
 *   - size 透传:24 → width="24" height="24"
 */

import { createHash } from "node:crypto";

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { Y7 } from "../components/recovered/Y7";

const render = (props?: { size?: number }) =>
  renderToStaticMarkup(Y7(props ?? {}) as React.ReactElement);

const EXPECTED_D1 =
  `M5.14648 7.14648C5.34175 6.95122 5.65825 6.95122 5.85352 7.14648L8.35352 9.64648C8.44728 9.74025 8.5 9.86739 8.5 10C8.5 10.0994 8.47037 10.1958 8.41602 10.2773L8.35352 10.3535L5.85352 12.8535C5.65825 13.0488 5.34175 13.0488 5.14648 12.8535C4.95122 12.6583 4.95122 12.3417 5.14648 12.1465L7.29297 10L5.14648 7.85352C4.95122 7.65825 4.95122 7.34175 5.14648 7.14648Z`;
const EXPECTED_D2 =
  `M14.5 12C14.7761 12 15 12.2239 15 12.5C15 12.7761 14.7761 13 14.5 13H9.5C9.22386 13 9 12.7761 9 12.5C9 12.2239 9.22386 12 9.5 12H14.5Z`;
const EXPECTED_D3 =
  `M16.5 4C17.3284 4 18 4.67157 18 5.5V14.5C18 15.3284 17.3284 16 16.5 16H3.5C2.67157 16 2 15.3284 2 14.5V5.5C2 4.67157 2.67157 4 3.5 4H16.5ZM3.5 5C3.22386 5 3 5.22386 3 5.5V14.5C3 14.7761 3.22386 15 3.5 15H16.5C16.7761 15 17 14.7761 17 14.5V5.5C17 5.22386 16.7761 5 16.5 5H3.5Z`;

test("svg 外层属性逐字对齐原版(class/尺寸/viewBox/xmlns)", () => {
  const html = render();
  assert.ok(
    html.startsWith(
      `<svg class="icon_4yNfQQ" width="16" height="16" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">`,
    ),
    `外层 svg 开标签,实际: ${html.slice(0, 120)}`,
  );
});

test("三条 path d 属性逐字快照(363/134/275 字符)", () => {
  const html = render();
  assert.equal(EXPECTED_D1.length, 363, "d1 长度");
  assert.equal(EXPECTED_D2.length, 134, "d2 长度");
  assert.equal(EXPECTED_D3.length, 275, "d3 长度");
  assert.ok(html.includes(`d="${EXPECTED_D1}"`), "d1 逐字");
  assert.ok(html.includes(`d="${EXPECTED_D2}"`), "d2 逐字");
  assert.ok(html.includes(`d="${EXPECTED_D3}"`), "d3 逐字");
  assert.equal((html.match(/<path/g) ?? []).length, 3, "恰三条 path");
});

test("第三条 path fill-rule/clip-rule=evenodd;全部 path 无 fill 属性", () => {
  const html = render();
  assert.ok(
    html.includes(`fill-rule="evenodd" clip-rule="evenodd" d="${EXPECTED_D3}"`),
    "evenodd 规则 + 属性顺序(fillRule→d 同原版对象序)",
  );
  assert.ok(!html.includes("fill="), "svg 与 path 均无 fill 属性");
});

test("size 透传(24)", () => {
  const html = render({ size: 24 });
  assert.ok(html.includes(`width="24" height="24"`), "size=24 → 属性 24");
});

test("d 常量 sha256 钉死(机器提取来源核对)", () => {
  assert.equal(createHash("sha256").update(EXPECTED_D1, "utf8").digest("hex"), "125d6c2d1840d5cf1427faf8bc9a469cb2daa5554eeeebbd68c0deb9377ca47a");
  assert.equal(createHash("sha256").update(EXPECTED_D2, "utf8").digest("hex"), "5948d3480673e98e59bdf5148614cbff9e959ec7e2c5a194f33d6a84c4512eb4");
  assert.equal(createHash("sha256").update(EXPECTED_D3, "utf8").digest("hex"), "f51a04e26400dc35dae125c8b68cb0163cbcc3df5f5948aa19f908e6f26a6c13");
});
