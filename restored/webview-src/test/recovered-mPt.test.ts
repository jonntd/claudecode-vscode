/**
 * recovered-mPt.test —— 语义钉死:mPt(原 mPt @294805-294818,麦克风图标)。
 *
 * 期望值逐字对齐原版(restored/webview/index.pretty.js 294805-294818):
 *   - svg:width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns=…
 *     (顺序同原版 props,均字符串字面量)
 *   - path:d 属性逐字快照(968 字符,机器提取)+ fill="currentColor",仅一个 path
 *   - 唯一调用点 @297292 传 as.micIcon = "micIcon_cKsPxg" → className 透传
 *   - 纯静态图标:无 state/effect/signal,重复渲染输出稳定(无行为)
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { MPtPath, mPt } from "../components/recovered/mPt";

const render = (props?: { className?: string }) =>
  renderToStaticMarkup(mPt(props ?? {}) as React.ReactElement);

const EXPECTED_D =
  `M15.5 7.90039C15.8314 7.90039 16.0996 8.16863 16.0996 8.5V9C16.0996 12.1666 13.687 14.7681 10.5996 15.0693V16.9004H13.5C13.8314 16.9004 14.0996 17.1686 14.0996 17.5C14.0996 17.8314 13.8314 18.0996 13.5 18.0996H6.5C6.16863 18.0996 5.90039 17.8314 5.90039 17.5C5.90039 17.1686 6.16863 16.9004 6.5 16.9004H9.40039V15.0693C6.31298 14.7681 3.90039 12.1666 3.90039 9V8.5C3.90039 8.16863 4.16863 7.90039 4.5 7.90039C4.83137 7.90039 5.09961 8.16863 5.09961 8.5V9C5.09961 11.7062 7.2938 13.9004 10 13.9004C12.7062 13.9004 14.9004 11.7062 14.9004 9V8.5C14.9004 8.16863 15.1686 7.90039 15.5 7.90039ZM10 1.40039C11.7121 1.40039 13.0996 2.78792 13.0996 4.5V9C13.0996 10.7121 11.7121 12.0996 10 12.0996C8.28792 12.0996 6.90039 10.7121 6.90039 9V4.5C6.90039 2.78792 8.28792 1.40039 10 1.40039ZM10 2.59961C8.95066 2.59961 8.09961 3.45066 8.09961 4.5V9C8.09961 10.0493 8.95066 10.9004 10 10.9004C11.0493 10.9004 11.9004 10.0493 11.9004 9V4.5C11.9004 3.45066 11.0493 2.59961 10 2.59961Z`;

test("svg 外层属性逐字对齐原版", () => {
  const html = render();
  assert.ok(
    html.startsWith(
      `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">`,
    ),
    "外层 svg 开标签(顺序同原版 props)",
  );
});

test("path d 属性逐字快照(968 字符,与组件导出常量及原版一致)", () => {
  assert.equal(EXPECTED_D.length, 968, "快照长度");
  assert.equal(MPtPath, EXPECTED_D, "组件常量与测试快照一致");
  const html = render();
  assert.ok(html.includes(`d="${EXPECTED_D}"`), "d 属性逐字");
});

test("path fill=currentColor,且仅一个 path", () => {
  const html = render();
  assert.ok(html.includes(`fill="currentColor"`), "path fill");
  assert.equal((html.match(/<path/g) ?? []).length, 1, "仅一个 path");
});

test("无 props 时不渲染 class;className=as.micIcon 时透传", () => {
  assert.ok(!render().includes("class="), "无 class 属性");
  assert.ok(
    render({ className: "micIcon_cKsPxg" }).includes(`class="micIcon_cKsPxg"`),
    "className 透传(调用点 as.micIcon)",
  );
});

test("纯静态:无事件绑定,重复渲染输出稳定", () => {
  const html = render();
  assert.ok(!html.includes("onclick") && !html.includes("data-"), "无事件/无数据属性");
  assert.equal(render(), render(), "重复渲染逐字节稳定");
});
