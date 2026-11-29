/**
 * recovered-RepoMismatchDialog.test —— RepoMismatchDialog(原 sLt)语义钉死。
 *
 * 原版锚点:sLt @ restored/webview/index.pretty.js 行 273193-273301;
 *   原 Pb(选项按钮)@273166-273184;样式模块 U7 @273185-273192 / gA @273159-273165。
 *   原版引用点:309451 m(sLt, { repoOwner, repoName, onOpenFolder, onContinueHere, onCancel })。
 *
 * 钉死策略(期望值全部运行时机器提取,文件内无手抄字面量):
 *   1. 锚点块(pretty.js 273193-273301)内的文案/按键字面量 == 还原组件源码 == SSR 输出;
 *   2. U7/gA 样式哈希 == styles.ts 的 stylesW2z5EA/stylesD4SUA == SSR class 输出;
 *   3. jsdom + createRoot 真渲染:数字键/方向键/Enter/Escape 的回调分派、
 *      BUTTON 焦点内 Enter 守卫(不消费事件)、点击遮罩 vs 对话框内冒泡。
 *
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 * esbuild 打包(jsx automatic,cjs,external jsdom)后 node --test。
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import { stylesD4SUA, stylesW2z5EA } from "../styles";
import {
  OptionButton,
  RepoMismatchDialog,
  type RepoMismatchDialogProps,
} from "../components/recovered/RepoMismatchDialog";

/** 从 cwd 向上逐级找仓库文件(套门与独立运行均以 restored/ 或其子目录为 cwd) */
function repoPath(rel: string): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    const p = join(dir, rel);
    if (existsSync(p)) return p;
    dir = dirname(dir);
  }
  return rel; // 让 readFileSync 自己抛错并暴露 cwd
}

const prettyAll = readFileSync(repoPath("webview/index.pretty.js"), "utf8").split("\n");
/** 1 基行号闭区间切片 */
function prettySlice(start: number, end: number): string {
  return prettyAll.slice(start - 1, end).join("\n");
}
const componentSource = readFileSync(
  repoPath("webview-src/components/recovered/RepoMismatchDialog.tsx"),
  "utf8",
);

/** sLt 锚点块(273193-273301,含尾部 Ae() 样板) */
const ANCHOR_START = 273193;
const ANCHOR_END = 273301;
const anchor = prettySlice(ANCHOR_START, ANCHOR_END);

/** 回调记录器:按触发顺序记录动作名 */
function makeRecorder() {
  const calls: string[] = [];
  const noop = () => {};
  return {
    calls,
    noop,
    props: {
      onOpenFolder: () => void calls.push("openFolder"),
      onContinueHere: () => void calls.push("continueHere"),
      onCancel: () => void calls.push("cancel"),
    } satisfies Pick<RepoMismatchDialogProps, "onOpenFolder" | "onContinueHere" | "onCancel">,
  };
}

const SSR_PROPS: RepoMismatchDialogProps = {
  repoOwner: "acme",
  repoName: "widgets",
  ...makeRecorder().props,
};

// jsdom 全局(setup.ts 注入);事件构造器从 jsdom window 取,不用裸全局
const J = window as unknown as typeof globalThis;

// overlay.ts 卸载清理用裸 HTMLElement instanceof(setup.ts 未注入 DOM 构造器),
// 与 setup.ts 的 define 同款:从 jsdom window 补挂,不覆盖已有值
const gGlobals = globalThis as unknown as Record<string, unknown>;
for (const ctor of ["HTMLElement", "Element", "Node", "KeyboardEvent", "MouseEvent"]) {
  if (!(ctor in gGlobals)) {
    Object.defineProperty(gGlobals, ctor, {
      value: (J as unknown as Record<string, unknown>)[ctor],
      writable: true,
      configurable: true,
    });
  }
}
/** 在 window 上派发 keydown;返回是否被 preventDefault(dispatchEvent 为 false ⟺ 已阻止) */
function keydownPrevented(key: string): boolean {
  return !J.dispatchEvent(new J.KeyboardEvent("keydown", { key, cancelable: true }));
}
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 60));

/** 真渲染挂载(createRoot + jsdom);返回卸载函数与容器 */
async function mountDialog(rec: ReturnType<typeof makeRecorder>) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(
    createElement(RepoMismatchDialog, { repoOwner: "acme", repoName: "widgets", ...rec.props }),
  );
  await flush();
  return {
    container,
    unmount: () => {
      root.unmount();
      container.remove();
    },
  };
}

// ---------------------------------------------------------------- 锚点块自检

test("锚点行号定位:273193 为 function sLt({,块含尾部 Ae() 样板", () => {
  const lines = anchor.split("\n");
  assert.match(lines[0], /^function sLt\(\{/, `行 273193 应为 sLt 函数头,实际:${lines[0]}`);
  assert.match(lines[lines.length - 1].trim(), /^Ae\(\);$/, "块尾(273301)应为 Ae() 样板");
  assert.ok(lines.length === ANCHOR_END - ANCHOR_START + 1);
});

// ---------------------------------------------------------------- SSR 结构钉死

test("SSR:文案/结构逐字钉死(文案字面量机器提取自锚点块)", () => {
  const grab = (pattern: RegExp, what: string): string => {
    const m = anchor.match(pattern);
    assert.ok(m, `锚点块内未找到${what}`);
    return m[1];
  };
  const title = grab(/children: "([^"]+)"/, "标题文案");
  const descLead = grab(/"((?:This session)[^"]*)"/, "描述前半");
  // 描述后半以 "." 开头(位于 repoPill code 元素之后);机器提取,再断言期望值
  const tailMatch = anchor.match(/"(?=\.)\. Open that folder first[^"]*"/);
  assert.ok(tailMatch, "锚点块内未找到描述后半");
  const descTailText = tailMatch[0].slice(1, -1);
  const labels = [...anchor.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);

  assert.equal(title, "Different repository");
  assert.equal(descLead, "This session was created in");
  assert.equal(descTailText, ". Open that folder first, or continue in the current workspace.");
  assert.deepEqual(labels, ["Open folder…", "Continue here", "Cancel"]);

  const html = renderToStaticMarkup(createElement(RepoMismatchDialog, SSR_PROPS));
  for (const text of [title, descLead, descTailText, ...labels]) {
    assert.ok(html.includes(text), `SSR 输出缺文案:${text}`);
  }
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-labelledby="[^"]+"/);
  assert.match(html, /tabindex="-1"/);
  assert.match(html, /<code[^>]*>acme\/widgets<\/code>/, "repoPill 应为 owner/name");
  for (const key of ["1", "2", "3"]) {
    assert.match(html, new RegExp(`data-option-key="${key}"`), `缺选项按钮 ${key}`);
  }
  assert.equal((html.match(/<button/g) ?? []).length, 3, "应恰好 3 个选项按钮");
});

test("SSR:样式哈希 == styles.ts 还原值 == 锚点处 U7/gA 原文", () => {
  const u7Block = prettySlice(273185, 273192);
  const gAblock = prettySlice(273159, 273165);
  assert.match(u7Block, /^var U7 = \{/, "行 273185 应为 var U7 = {");
  assert.match(gAblock, /^var gA = \{/, "行 273159 应为 var gA = {");

  const parseMap = (block: string): Record<string, string> =>
    Object.fromEntries([...block.matchAll(/(\w+): "([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const expectU7 = parseMap(u7Block);
  const expectGA = parseMap(gAblock);
  assert.deepEqual(
    { ...stylesW2z5EA },
    expectU7,
    "stylesW2z5EA 与原 U7 键值不一致",
  );
  assert.deepEqual({ ...stylesD4SUA }, expectGA, "stylesD4SUA 与原 gA 键值不一致");

  const html = renderToStaticMarkup(createElement(RepoMismatchDialog, SSR_PROPS));
  for (const cls of Object.values(expectU7)) assert.ok(html.includes(cls), `SSR 缺 class ${cls}`);
  // 初始 selectedKey="1":选项 1 为 optionPrimary,选项 2/3 未选中(三元取空串),
  // 故 SSR 首屏含 optionButton/optionPrimary/optionKey/optionLabel 而不含 optionSelected
  assert.ok(html.includes(expectGA.optionButton), "SSR 缺 optionButton");
  assert.ok(html.includes(expectGA.optionPrimary), "SSR 缺 optionPrimary");
  assert.ok(html.includes(expectGA.optionKey), "SSR 缺 optionKey");
  assert.ok(html.includes(expectGA.optionLabel), "SSR 缺 optionLabel");
  assert.ok(!html.includes(expectGA.optionSelected), "初始 SSR 不应含 optionSelected");
});

// ---------------------------------------------------------------- 行为钉死

test("键盘:数字键 1/2/3 直接分派且回车守卫不影响(原 u@273212 顺序)", () => {
  // 源码与锚点块按键字面量集合一致
  for (const key of ["Escape", "Enter", "1", "2", "3", "ArrowDown", "ArrowUp"]) {
    assert.ok(anchor.includes(`"${key}"`), `锚点块缺按键字面量 ${key}`);
    assert.ok(componentSource.includes(`"${key}"`), `组件源码缺按键字面量 ${key}`);
  }
  // 依赖数组逐字钉死:原 }, [r, n, i, o]),
  assert.ok(anchor.includes("[r, n, i, o]"), "锚点块缺依赖数组 [r, n, i, o]");
  assert.ok(
    componentSource.includes("[selectedKey, onOpenFolder, onContinueHere, onCancel]"),
    "组件源码缺依赖数组(应与 [r, n, i, o] 顺序一一对应)",
  );
});

test("keydown:Escape → onCancel 且消费事件(不落到数字分支)", async () => {
  const rec = makeRecorder();
  const { unmount } = await mountDialog(rec);
  try {
    const prevented = keydownPrevented("Escape");
    await flush();
    assert.equal(prevented, true, "Escape 必须 preventDefault");
    assert.deepEqual(rec.calls, ["cancel"]);
  } finally {
    unmount();
  }
});

test("keydown:数字 1/2/3 各自分派,互不串扰", async () => {
  for (const [key, expected] of [
    ["1", "openFolder"],
    ["2", "continueHere"],
    ["3", "cancel"],
  ] as const) {
    const rec = makeRecorder();
    const { unmount } = await mountDialog(rec);
    try {
      const prevented = keydownPrevented(key);
      await flush();
      assert.equal(prevented, true, `数字键 ${key} 必须 preventDefault`);
      assert.deepEqual(rec.calls, [expected], `数字键 ${key} 应分派 ${expected}`);
    } finally {
      unmount();
    }
  }
});

test("keydown:Enter 按 selectedKey 分派;ArrowDown 环循环 1→2→3→1", async () => {
  const rec = makeRecorder();
  const { unmount, container } = await mountDialog(rec);
  try {
    // 初始 selectedKey="1",Enter → openFolder
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(rec.calls, ["openFolder"]);

    // ArrowDown 一次 → "2",Enter → continueHere
    keydownPrevented("ArrowDown");
    await flush();
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(rec.calls, ["openFolder", "continueHere"]);

    // ArrowDown 两次 → "2"→"3"→"1"(环回到 1),Enter → openFolder
    keydownPrevented("ArrowDown");
    await flush();
    keydownPrevented("ArrowDown");
    await flush();
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(rec.calls, ["openFolder", "continueHere", "openFolder"]);

    // ArrowUp 从 "1" → "3"(反向环),Enter → cancel
    keydownPrevented("ArrowUp");
    await flush();
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(rec.calls, ["openFolder", "continueHere", "openFolder", "cancel"]);
    assert.ok(container.querySelector('[data-option-key="1"]'));
  } finally {
    unmount();
  }
});

test("keydown:ArrowUp 环循环 1→3→2(反向)", async () => {
  const rec = makeRecorder();
  const { unmount } = await mountDialog(rec);
  try {
    keydownPrevented("ArrowUp"); // 1→3
    await flush();
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(rec.calls, ["cancel"]);

    keydownPrevented("ArrowUp"); // 3→2
    await flush();
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(rec.calls, ["cancel", "continueHere"]);
  } finally {
    unmount();
  }
});

test("keydown:焦点在对话框内 BUTTON 时 Enter 直接放行(守卫分支,不消费事件)", async () => {
  const rec = makeRecorder();
  const { unmount, container } = await mountDialog(rec);
  try {
    const option2 = container.querySelector('[data-option-key="2"]') as HTMLElement;
    option2.focus();
    await flush();
    assert.equal(document.activeElement, option2, "焦点应落在选项按钮上");

    const prevented = keydownPrevented("Enter");
    await flush();
    assert.equal(prevented, false, "守卫分支不得 preventDefault(原版字面行为)");
    assert.deepEqual(rec.calls, [], "BUTTON 焦点内 Enter 不得触发任何回调");

    // 数字键不受守卫影响(守卫只针对 Enter)
    const prevented2 = keydownPrevented("2");
    await flush();
    assert.equal(prevented2, true);
    assert.deepEqual(rec.calls, ["continueHere"]);
  } finally {
    unmount();
  }
});

test("点击:遮罩点击 → onCancel;对话框内点击被 stopPropagation 拦截", async () => {
  const rec = makeRecorder();
  const { unmount, container } = await mountDialog(rec);
  try {
    const overlay = container.firstElementChild as HTMLElement;
    const dialog = overlay.firstElementChild as HTMLElement;

    // 对话框内部点击(标题)冒泡到 dialog 的 stopPropagation,遮罩不触发
    const title = dialog.querySelector("h3") as HTMLElement;
    title.dispatchEvent(new J.MouseEvent("click", { bubbles: true, cancelable: true }));
    await flush();
    assert.deepEqual(rec.calls, [], "对话框内点击不得触发 onCancel");

    // 遮罩本体点击 → onCancel
    overlay.dispatchEvent(new J.MouseEvent("click", { bubbles: true, cancelable: true }));
    await flush();
    assert.deepEqual(rec.calls, ["cancel"]);
  } finally {
    unmount();
  }
});

test("点击:选项按钮 onClick 分派;onFocus 更新 selectedKey", async () => {
  const rec = makeRecorder();
  const { unmount, container } = await mountDialog(rec);
  try {
    const btn1 = container.querySelector('[data-option-key="1"]') as HTMLElement;
    btn1.dispatchEvent(new J.MouseEvent("click", { bubbles: true, cancelable: true }));
    await flush();
    assert.deepEqual(rec.calls, ["openFolder"], "选项 1 点击应触发 onOpenFolder");

    // 聚焦选项 3 → onFocus 置 selectedKey="3";随后 Enter 被 BUTTON 守卫放行,
    // 用点击验证选项 3 的回调
    const btn3 = container.querySelector('[data-option-key="3"]') as HTMLElement;
    btn3.focus();
    btn3.dispatchEvent(new J.MouseEvent("click", { bubbles: true, cancelable: true }));
    await flush();
    assert.deepEqual(rec.calls, ["openFolder", "cancel"]);
  } finally {
    unmount();
  }
});

test("OptionButton:isPrimary 决定未选中态之外的类(optionPrimary/optionSelected)", () => {
  const primary = renderToStaticMarkup(
    createElement(OptionButton, { optionKey: "9", label: "L", isSelected: true, isPrimary: true }),
  );
  const plain = renderToStaticMarkup(
    createElement(OptionButton, { optionKey: "9", label: "L", isSelected: true }),
  );
  const off = renderToStaticMarkup(
    createElement(OptionButton, { optionKey: "9", label: "L", isSelected: false }),
  );
  assert.ok(primary.includes(stylesD4SUA.optionPrimary));
  assert.ok(plain.includes(stylesD4SUA.optionSelected));
  // 未选中:三元取空串,模板串保留一个尾随空格(原版字面行为)
  assert.ok(off.includes(`${stylesD4SUA.optionButton} "`), `未选中态应保留尾随空格:${off}`);
  assert.ok(off.includes(stylesD4SUA.optionKey) && off.includes(stylesD4SUA.optionLabel));
});
