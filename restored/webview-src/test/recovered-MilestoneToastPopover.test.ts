/**
 * recovered-MilestoneToastPopover.test —— 语义钉死:MilestoneToastPopover
 * (原 rLt @ restored/webview/index.pretty.js 273116-273157)。
 *
 * 期望值全部机器提取自原版(与 recovered-EditPencilHintIcon.test 同法):
 *   - 类名取自 Gw 样式块(273106-273115)→ 哈希 WnmNMg
 *   - 文案 / aria-label / asset key 取自 rLt 函数体(273116-273157)字面量
 *   - 关闭图标 path d 取自 eu=Vt(Kxn) XMark(254946),并与 CloseIcon
 *     所在源文件(SmallComponents,原注释钉死 Kxn→eu)交叉核对
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 * esbuild 打包(jsx automatic)后 node --test。
 * 全部期望值运行时机器提取,文件内无手抄的类名/文案/path 字面量。
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { MILESTONES } from "../components/Onboarding";
import {
  MilestoneToastPopover,
  type MilestoneToastPopoverProps,
} from "../components/recovered/MilestoneToastPopover";

const render = (props: MilestoneToastPopoverProps) =>
  renderToStaticMarkup(createElement(MilestoneToastPopover, props));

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

function prettyLines(): string[] {
  return readFileSync(repoPath("webview/index.pretty.js"), "utf8").split("\n");
}

/** 机器提取:Gw 样式块(原 273106-273115)key→类名 表 */
function originalGw(): Record<string, string> {
  const block = prettyLines().slice(273105, 273115).join("\n");
  assert.match(block, /^var Gw = \{/, "锚点行 273106 必须是 var Gw = {");
  const map: Record<string, string> = {};
  for (const m of block.matchAll(/(\w+): "([^"]+)"/g)) map[m[1]] = m[2];
  assert.equal(Object.keys(map).length, 8, "Gw 必须恰有 8 个类名");
  return map;
}

/** 机器提取:rLt 函数体(原 273116-273157)原文 */
function originalAnchorBlock(): string {
  const block = prettyLines().slice(273115, 273157).join("\n");
  assert.match(block, /^function rLt\(\{/, "锚点行 273116 必须是 function rLt({");
  return block;
}

/** 机器提取:关闭图标 XMark path d(原 Kxn,行 254946) */
function originalXMarkD(): string {
  const match = prettyLines()[254945].match(/d: "(.*)",/);
  assert.ok(match, "原版 254946 行未找到 XMark d 属性");
  return match[1];
}

const Gw = originalGw();
const anchor = originalAnchorBlock();
const xmarkD = originalXMarkD();

// 以下字面量全部取自锚点块原文(不手抄)
function literalOnce(pattern: RegExp): string {
  const hits = [...anchor.matchAll(pattern)];
  assert.equal(hits.length, 1, `锚点块内字面量匹配数应为 1:${pattern}`);
  return hits[0][1];
}
const LINK_TEXT = literalOnce(/children: "([^"]+)",/g); // "Learn your next skill →"
const ARIA_LABEL = literalOnce(/"aria-label": "([^"]+)"/g); // "Dismiss"
const ASSET_KEY = literalOnce(/\?\.\["([^"]+)"\]/g); // "clawd-with-grad-cap"
const titleParts = anchor.match(/\["([^"]+)", e\.successTitle, "([^"]+)"\]/);
assert.ok(titleParts, "锚点块内未找到 title children 数组");
const TITLE_HEAD = titleParts[1]; // "You've "
const TITLE_TAIL = titleParts[2]; // "!"

const milestone = MILESTONES[0];
const nextMilestone = MILESTONES[1];
const GRAD_SRC = "data:image/png;base64,GRADCAP";

const fullProps: MilestoneToastPopoverProps = {
  milestone,
  nextMilestone,
  onLearnNext: () => {},
  onClose: () => {},
  assetUris: { [ASSET_KEY]: { dark: GRAD_SRC } },
};

test("完整渲染:8 个 Gw 类名逐字对齐原版(273106-273115)", () => {
  const html = render(fullProps);
  for (const key of [
    "container",
    "icon",
    "iconImage",
    "content",
    "title",
    "link",
    "closeButton",
    "closeIcon",
  ] as const) {
    assert.ok(
      html.includes(`class="${Gw[key]}"`),
      `缺类名 ${key}=${Gw[key]}`,
    );
  }
});

test("文案逐字:You've <successTitle>! / Learn your next skill → / Dismiss", () => {
  const html = render(fullProps);
  // react-dom 对文本内 ' 转义为 &#x27;
  assert.ok(
    html.includes(
      `${TITLE_HEAD.replace("'", "&#x27;")}${milestone.successTitle}${TITLE_TAIL}`,
    ),
    html,
  );
  assert.ok(html.includes(LINK_TEXT), html);
  assert.ok(html.includes(`aria-label="${ARIA_LABEL}"`), html);
  // 原版 button 均为 type="button"
  assert.equal((html.match(/type="button"/g) ?? []).length, 2, html);
});

test("配图:dark 变体进 img(src/alt/class 逐字)", () => {
  const html = render(fullProps);
  assert.ok(
    html.includes(`<img src="${GRAD_SRC}" alt="" class="${Gw.iconImage}"`),
    html,
  );
});

test("assetUris 三种缺失形态均不渲染配图(o?.[key]?.dark 原样短路)", () => {
  const variants: Array<MilestoneToastPopoverProps["assetUris"]> = [
    undefined,
    {},
    { [ASSET_KEY]: {} },
    { [ASSET_KEY]: { dark: undefined } },
  ];
  for (const assetUris of variants) {
    const html = render({ ...fullProps, assetUris });
    assert.ok(!html.includes("<img"), `assetUris=${JSON.stringify(assetUris)} 不应有 img`);
    assert.ok(!html.includes(`class="${Gw.icon}"`), html);
  }
});

test("nextMilestone 为 null → 不渲染 Learn 链接(t && 原样短路)", () => {
  const html = render({ ...fullProps, nextMilestone: null });
  assert.ok(!html.includes(`class="${Gw.link}"`), html);
  assert.ok(!html.includes(LINK_TEXT), html);
  // 关闭按钮仍在
  assert.ok(html.includes(`class="${Gw.closeButton}"`), html);
});

test("关闭按钮内嵌 eu=XMark:path d 与原 254946 逐字一致", () => {
  const html = render(fullProps);
  const closeArea = html.slice(html.indexOf(`class="${Gw.closeButton}"`));
  assert.ok(closeArea.includes(`d="${xmarkD}"`), closeArea);
});

test("children 结构顺序:icon → content → closeButton(原 273126-273155)", () => {
  const html = render(fullProps);
  const iIcon = html.indexOf(`class="${Gw.icon}"`);
  const iContent = html.indexOf(`class="${Gw.content}"`);
  const iClose = html.indexOf(`class="${Gw.closeButton}"`);
  assert.ok(iIcon < iContent && iContent < iClose, html);
});

test("事件接线逐字:onClick={onLearnNext} / onClick={onClose}(原 onClick:n / onClick:i)", () => {
  const src = readFileSync(
    repoPath("webview-src/components/recovered/MilestoneToastPopover.tsx"),
    "utf8",
  );
  // 原版:链接按钮 onClick:n(n=onLearnNext),关闭按钮 onClick:i(i=onClose)
  assert.match(src, /className=\{Gw\.link\} onClick=\{onLearnNext\} type="button"/);
  assert.match(src, /onClick=\{onClose\}\s+type="button"\s+aria-label="Dismiss"/);
  // eu 身份钉死:经 ../SmallComponents 的 CloseIcon(其源含同一 XMark path)
  assert.match(src, /import \{ CloseIcon \} from "\.\.\/SmallComponents";/);
  const closeSrc = readFileSync(
    repoPath("webview-src/components/SmallComponents.tsx"),
    "utf8",
  );
  assert.ok(closeSrc.includes(xmarkD), "SmallComponents 的 CloseIcon 应为同一 XMark path");
});
