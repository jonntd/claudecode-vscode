/**
 * recovered-EditPencilHintIcon.test —— EditPencilHintIcon 语义钉死。
 *
 * 原版锚点:Use @ webview/index.pretty.js 行 272105-272118
 * (20×20 编辑铅笔提示 SVG,原版引用点 308044/309224)。
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 * esbuild 打包(jsx automatic)后 node --test。
 * 全部期望值运行时机器提取,文件内无手抄的 SVG path 字面量。
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EditPencilHintIcon } from "../components/recovered/EditPencilHintIcon";

type IconProps = { className?: string };

const render = (props: IconProps) => renderToStaticMarkup(createElement(EditPencilHintIcon, props));

/** 从 cwd 向上逐级找仓库文件(套门与独立运行均以仓库根或子目录为 cwd) */
function repoPath(rel: string): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    const p = join(dir, rel);
    if (existsSync(p)) return p;
    dir = dirname(dir);
  }
  return rel; // 让 readFileSync 自己抛错并暴露 cwd
}

/** 机器提取:原版锚点块(pretty.js 行 272105-272118)内的 d 属性 */
function originalPathD(): string {
  const lines = readFileSync(repoPath("webview/index.pretty.js"), "utf8").split("\n");
  const block = lines.slice(272104, 272118).join("\n");
  assert.match(block, /^function Use\(\{ className/, "锚点行 272105 必须是 function Use({ className");
  const match = block.match(/d: "(.*)",/);
  assert.ok(match, "原版锚点块内未找到 d 属性");
  return match[1];
}

/** 机器提取:还原组件源码内的 d 属性字面量 */
function componentSourceD(): string {
  const src = readFileSync(
    repoPath("webview-src/components/recovered/EditPencilHintIcon.tsx"),
    "utf8",
  );
  const match = src.match(/d="([^"]+)"/);
  assert.ok(match, "组件源码中未找到 d 属性");
  return match[1];
}

test("svg 结构与属性逐字钉死(原 Use@272105-272118)", () => {
  const html = render({ className: "titleEditHint" });
  assert.match(html, /^<svg /, html);
  for (const attr of [
    'width="20"',
    'height="20"',
    'viewBox="0 0 20 20"',
    'fill="none"',
    'xmlns="http://www.w3.org/2000/svg"',
    'class="titleEditHint"',
  ]) {
    assert.ok(html.includes(attr), `缺少属性 ${attr}\n${html}`);
  }
  assert.ok(html.includes('fill="currentColor"'), html);
  // 原版 Use 无 style/aria-hidden(邻位图标 eLt@272119 才有 style+aria-hidden)——防邻位污染
  assert.ok(!html.includes("style="), html);
  assert.ok(!html.includes("aria-hidden"), html);
});

test("path 唯一,且 d 三方字节一致(组件源码 ↔ 渲染产物 ↔ 原版锚点)", () => {
  const html = render({});
  assert.equal((html.match(/<path/g) ?? []).length, 1, "应只有一个 path\n" + html);
  const rendered = html.match(/ d="([^"]+)"/)?.[1];
  assert.ok(rendered, "渲染产物缺 d 属性");
  assert.equal(componentSourceD(), rendered, "组件源码 d 与渲染产物不一致");
  assert.equal(originalPathD(), rendered, "渲染产物 d 与原版锚点不一致");
  assert.equal(rendered.length, 747, "d 长度钉死(机器提取时实测 747)");
});

test("className 缺省时不产出 class 属性(原版 e 缺省 → className undefined)", () => {
  const html = render({});
  assert.ok(!html.includes("class="), html);
});
