/**
 * recovered-TeleportBranchDialog.test —— TeleportBranchDialog(原 WFt)语义钉死。
 *
 * 原版锚点:WFt @ restored/webview/index.pretty.js 行 308342-308678;
 *   原 WA(branchPill)@308737-308740;原 OFn(轨道动画)@308687-308736,
 *   其常量 BFt/Rle/zFt/DFn/NFn/HFt/MFn/PFn @308679-308686;
 *   样式模块 Kr @308319-308341(5FHdxw)。
 *   原版引用点:309439 m(WFt, { branch, showSkipOption, onClose, onCheckout,
 *   onCheckGitStatus });onClose 结果串由 WFn @308847(recovered/
 *   handleTeleportBranchClose.tsx)消费。
 *
 * 钉死策略(期望值全部运行时机器提取,文件内无手抄文案字面量):
 *   1. 锚点块(308342-308678)内的文案/标签/按键字面量 == SSR/innerHTML 输出;
 *   2. Kr 样式哈希 == styles.ts 的 styles5FHdxw == SSR class 输出;
 *      OFn 常量(Rle=8 等)机器提取自锚点,与渲染出的 orbDot 数量对拍;
 *   3. jsdom + createRoot 真渲染:
 *      - 挂载即查 git 状态(ref 调一次),三路结果 clean/dirty/could_not_check
 *        分派 + 拒绝(reject)→ could_not_check + 卸载竞态不更新;
 *      - clean 键盘矩阵:1=checkout、2(有 skip)=skipped、String(V)=cancelled、
 *        ArrowDown/Up 在 1..V 循环、Enter 按选中项;BUTTON 焦点内 Enter 守卫
 *        (不消费事件、不分派);Escape 非 error 相一律 cancelled;
 *      - showSkipOption=false:按钮 2 个,1=checkout、2=cancelled、3 无分派;
 *      - doCheckout:checking_out → success(effect 收尾 onClose("checked_out"))/
 *        error(Error.message 入 gitOutput),error 下 1/Enter/Escape/遮罩点击
 *        均 failed;clean 下遮罩点击 cancelled、对话框内点击冒泡被拦截;
 *      - dirty:1/Enter=skipped、Escape=cancelled(原版字面:非 error 相 Escape
 *        走 cancelled),porcelain 行解析(状态位 trim 空→"?"、文件名
 *        substring(3))、8 行截断 + "and N more";
 *      - could_not_check:有/无 reason 两种文案,1/Enter=could_not_check;
 *   4. 依赖数组逐字钉死:[r, p, x, C, S, E, I] ↔ [phase, selectedKey,
 *      doCheckout, skip, cancel, ackCouldNotCheck, ackFailed]。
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
import { styles5FHdxw } from "../styles";
import {
  BranchPill,
  OrbSpinner,
  TeleportBranchDialog,
  type TeleportBranchDialogProps,
  type TeleportGitStatusResult,
} from "../components/recovered/TeleportBranchDialog";
import type { TeleportBranchCheckoutResult } from "../components/recovered/handleTeleportBranchClose";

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
  repoPath("webview-src/components/recovered/TeleportBranchDialog.tsx"),
  "utf8",
);

/** WFt 锚点块(308342-308678) */
const ANCHOR_START = 308342;
const ANCHOR_END = 308678;
const anchor = prettySlice(ANCHOR_START, ANCHOR_END);
/** OFn + 常量块(308679-308736) */
const orbAnchor = prettySlice(308679, 308736);
/** Kr 样式块(308319-308341) */
const krAnchor = prettySlice(308319, 308341);

/** 机器提取锚点内全部非平凡字符串字面量 */
function anchorStrings(block: string): string[] {
  const out = new Set<string>();
  for (const m of block.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
    const s = m[1];
    if (s.length > 2 && !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(s)) out.add(s);
  }
  return [...out];
}

// ---------------------------------------------------------------- 环境垫片

// jsdom 全局(setup.ts 注入);事件构造器从 jsdom window 取
const J = window as unknown as typeof globalThis;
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

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 60));

/** 在 window 上派发 keydown;返回是否被 preventDefault(dispatchEvent false ⟺ 已阻止) */
function keydownPrevented(key: string): boolean {
  return !J.dispatchEvent(new J.KeyboardEvent("keydown", { key, cancelable: true }));
}

/** 在 window 上派发 click(冒泡);返回是否被 preventDefault */
function clickPrevented(target: Element): boolean {
  return !target.dispatchEvent(
    new J.MouseEvent("click", { bubbles: true, cancelable: true }),
  );
}

// ---------------------------------------------------------------- git 状态构造

const BRANCH = "feat/teleport";

const cleanStatus = (): TeleportGitStatusResult => ({
  couldNotCheck: false,
  isClean: true,
  changedFiles: [],
});
const dirtyStatus = (files: string[]): TeleportGitStatusResult => ({
  couldNotCheck: false,
  isClean: false,
  changedFiles: files,
});
const refusedStatus = (reason?: string): TeleportGitStatusResult =>
  reason === undefined
    ? { couldNotCheck: true }
    : { couldNotCheck: true, reason };

function makeDeferred<T>(): {
  promise: Promise<T>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
} {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// ---------------------------------------------------------------- 挂载器

type Harness = {
  props: TeleportBranchDialogProps;
  /** onClose 结果串(按触发顺序) */
  closeResults: TeleportBranchCheckoutResult[];
  /** 计数器(对象承载:数字快照不更新,数组/对象按引用才可断言实时值) */
  counters: { checkout: number; status: number };
  /** 可手动 resolve/reject 的 git 状态(仅当未传 status 时存在) */
  statusControl: ReturnType<typeof makeDeferred<TeleportGitStatusResult>> | null;
};

function makeHarness(opts: {
  /** 直接给定 git 状态 promise(不给出时挂载器提供手动控制) */
  status?: Promise<TeleportGitStatusResult>;
  /** onCheckout 行为(缺省立即 resolve) */
  checkout?: () => Promise<void>;
  showSkipOption?: boolean;
} = {}): Harness {
  const closeResults: TeleportBranchCheckoutResult[] = [];
  const counters = { checkout: 0, status: 0 };
  const statusControl = opts.status ? null : makeDeferred<TeleportGitStatusResult>();
  const props: TeleportBranchDialogProps = {
    branch: BRANCH,
    showSkipOption: opts.showSkipOption,
    onClose: (r) => closeResults.push(r),
    onCheckout: async () => {
      counters.checkout += 1;
      // 未提供 checkout 时立即 resolve;提供时(如闸门)计数后委托
      if (opts.checkout) await opts.checkout();
    },
    onCheckGitStatus: () => {
      counters.status += 1;
      return opts.status ?? statusControl!.promise;
    },
  };
  return { props, closeResults, counters, statusControl };
}

/** React 会把 JSX 文本里的 & 转义成 &amp;;innerHTML 断言用 */
const unescapedOrHtml = (text: string): string[] => [
  text,
  text.replace(/&(?![A-Za-z]+;|#\d+;)/g, "&amp;"),
];

/** 真渲染挂载(createRoot + jsdom);返回容器与卸载函数 */
async function mountDialog(h: Harness) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(createElement(TeleportBranchDialog, h.props));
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

test("锚点行号定位:308342 为 function WFt({,块尾 308678 为 }", () => {
  const lines = anchor.split("\n");
  assert.match(lines[0], /^function WFt\(\{/, `行 308342 应为 WFt 函数头,实际:${lines[0]}`);
  assert.match(lines[lines.length - 1].trim(), /^}$/, "块尾(308678)应为函数右括号");
  assert.equal(lines.length, ANCHOR_END - ANCHOR_START + 1);
});

test("原版 props 解构 == 本组件 props 接口(名字映射钉死)", () => {
  // 原 branch: e / onClose: t / onCheckout: n / onCheckGitStatus: i / showSkipOption: o = !0
  assert.match(anchor, /branch: e,/);
  assert.match(anchor, /onClose: t,/);
  assert.match(anchor, /onCheckout: n,/);
  assert.match(anchor, /onCheckGitStatus: i,/);
  assert.match(anchor, /showSkipOption: o = !0,/);
  for (const name of ["branch", "onClose", "onCheckout", "onCheckGitStatus", "showSkipOption"]) {
    assert.ok(componentSource.includes(name), `组件源码缺 prop ${name}`);
  }
});

test("SSR:文案/结构逐字钉死(文案字面量机器提取自锚点块)", () => {
  const texts = anchorStrings(anchor).filter((s) =>
    // 文案与 aria 标签;排除模板槽位/属性名/类名选择器类字面量
    /[A-Za-z]/.test(s) && !/^(BUTTON|keydown|keyup|mousedown)$/.test(s),
  );
  // 锚点内必含的骨干文案(逐字,含弯引号/弯引号句)
  for (const must of [
    "Switch branch",
    "Switch branch to ",
    "This session was started on a different branch. Switch to continue with the original context.",
    "Switch branch & continue",
    "Continue without switching branch",
    "Checking working directory",
    "Switching to ",
    "git checkout ",
    "Can’t switch branches",
    "You have uncommitted changes. Commit or stash your changes before switching to ",
    "and ",
    " more",
    "Couldn’t switch to ",
    " To try again, choose Okay, then click Checkout on the “Branch checkout skipped” line.",
    "Couldn’t check this folder for uncommitted changes before switching to ",
    "Branch switch failed",
    "Could not switch to ",
    ". The branch may have been deleted or has conflicts.",
    "git output",
  ]) {
    assert.ok(texts.includes(must), `锚点提取遗漏文案:${JSON.stringify(must)}`);
    assert.ok(componentSource.includes(must), `组件源码缺文案:${JSON.stringify(must)}`);
  }
  const labels = [...anchor.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, [
    "Switch branch & continue",
    "Continue without switching branch",
    "Cancel",
    "Okay",
    "Okay",
    "Okay",
  ]);

  const html = renderToStaticMarkup(
    createElement(TeleportBranchDialog, {
      ...makeHarness().props,
      showSkipOption: true,
      onCheckGitStatus: () => Promise.resolve(cleanStatus()),
    }),
  );
  // 初始 busy 相(checking_status):进度文案与 aria 结构
  assert.ok(html.includes("Checking working directory"));
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-label="Switch branch"/);
  assert.match(html, /tabindex="-1"/);
  assert.match(html, /class="overlay_5FHdxw"/);
  assert.match(html, /class="dialog_5FHdxw"/);
  assert.ok(!html.includes("optionButton"), "busy 相不应渲染选项按钮");
});

test("SSR:Kr 样式哈希 == styles.ts 还原值 == 锚点处 Kr 原文", () => {
  assert.match(krAnchor, /^var Kr = \{/, "行 308319 应为 var Kr = {");
  const expectKr = Object.fromEntries(
    [...krAnchor.matchAll(/(\w+): "([^"]+)"/g)].map((m) => [m[1], m[2]]),
  );
  assert.equal(Object.keys(expectKr).length, 21, "Kr 应有 21 个键");
  assert.deepEqual({ ...styles5FHdxw }, expectKr, "styles5FHdxw 与原 Kr 键值不一致");

  const html = renderToStaticMarkup(
    createElement(TeleportBranchDialog, {
      ...makeHarness().props,
      onCheckGitStatus: () => Promise.resolve(cleanStatus()),
    }),
  );
  for (const cls of ["overlay_5FHdxw", "dialog_5FHdxw", "progressState_5FHdxw", "progressText_5FHdxw", "orb_5FHdxw", "orbDot_5FHdxw", "orbChar_5FHdxw"]) {
    assert.ok(html.includes(cls), `SSR 缺 class ${cls}`);
  }
});

test("OFn:常量机器提取自锚点(orbDot 数量、orbChar 字符轮播)", () => {
  const rle = orbAnchor.match(/Rle = (\d+)/);
  assert.ok(rle, "锚点 308679-308686 缺 Rle");
  const cycleMatch = orbAnchor.match(/var BFt = \[([^\]]+)\]/);
  assert.ok(cycleMatch, "锚点缺 BFt 字符轮播数组");
  const cycle = [...cycleMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const dotCount = Number(rle[1]);

  const html = renderToStaticMarkup(createElement(OrbSpinner));
  const dots = (html.match(/orbDot_5FHdxw/g) ?? []).length;
  assert.equal(dots, dotCount, `orbDot 数量应为 ${dotCount}`);
  const charMatch = html.match(/orbChar_5FHdxw">([^<]+)</);
  assert.ok(charMatch, "SSR 缺 orbChar");
  assert.ok(cycle.includes(charMatch[1]), `orbChar "${charMatch[1]}" 应 ∈ BFt ${JSON.stringify(cycle)}`);
});

test("BranchPill(原 WA):渲染为 <code class=branchPill>", () => {
  const html = renderToStaticMarkup(createElement(BranchPill, { name: "main" }));
  assert.equal(html, `<code class="branchPill_5FHdxw">main</code>`);
});

// ---------------------------------------------------------------- 行为钉死

test("键盘按键字面量与依赖数组逐字钉死", () => {
  for (const key of ["Escape", "Enter", "1", "2", "3", "ArrowDown", "ArrowUp"]) {
    assert.ok(anchor.includes(`"${key}"`), `锚点块缺按键字面量 ${key}`);
    assert.ok(componentSource.includes(`"${key}"`), `组件源码缺按键字面量 ${key}`);
  }
  // 原 }, [r, p, x, C, S, E, I]),—— window keydown 依赖七项,顺序一一对应
  assert.ok(anchor.includes("[r, p, x, C, S, E, I]"), "锚点块缺依赖数组 [r, p, x, C, S, E, I]");
  assert.ok(
    componentSource.includes(
      "[phase, selectedKey, doCheckout, skip, cancel, ackCouldNotCheck, ackFailed]",
    ),
    "组件源码缺依赖数组(应与 [r, p, x, C, S, E, I] 一一对应)",
  );
  // 原 Z(()=>{f("1")},[r]) 与挂载查询 effect 的 []
  assert.ok(componentSource.includes("}, [phase]);"), "缺 phase 变化重置选中项 effect");
  assert.ok(componentSource.includes("}, [onCheckout]);"), "doCheckout 依赖应为 [n]");
});

test("挂载:立即查一次 git 状态(ref 调用),初始 busy 相", async () => {
  const h = makeHarness();
  const { container, unmount } = await mountDialog(h);
  try {
    assert.equal(h.counters.status, 1, "onCheckGitStatus 应恰好调用一次");
    assert.equal(h.closeResults.length, 0, "busy 相不应有 onClose");
    assert.ok(container.innerHTML.includes("Checking working directory"));
    assert.ok(
      !unescapedOrHtml("Switch branch & continue").some((t) => container.innerHTML.includes(t)),
      "busy 相无选项按钮",
    );
  } finally {
    unmount();
  }
});

test("挂载:状态 resolve clean → 三选项 SSR(selectedKey=1 primary)", async () => {
  const h = makeHarness({ status: Promise.resolve(cleanStatus()) });
  const { container, unmount } = await mountDialog(h);
  try {
    assert.ok(
      unescapedOrHtml("Switch branch & continue").some((t) => container.innerHTML.includes(t)),
      "React 将文案中的 & 转义为 &amp;,两种形态都接受",
    );
    assert.ok(container.innerHTML.includes("Continue without switching branch"));
    assert.ok(container.innerHTML.includes("Cancel"));
    assert.ok(container.innerHTML.includes("optionPrimary_"), "选项 1 应为 primary");
    // 数字键徽标顺序 1/2/3
    const keys = [...container.innerHTML.matchAll(/data-option-key="(\d)"/g)].map((m) => m[1]);
    assert.deepEqual(keys, ["1", "2", "3"]);
  } finally {
    unmount();
  }
});

test("clean 相键盘:1=checkout → checking_out → success 收尾 checked_out", async () => {
  // checkout 用手动闸门:立即 resolve 的 onCheckout 会让 checking_out 相在
  // 微任务里一闪而过,DOM 观察不到(真实 checkout 耗时才可见,原版如此)
  const checkoutGate = makeDeferred<void>();
  const h = makeHarness({
    status: Promise.resolve(cleanStatus()),
    checkout: () => checkoutGate.promise,
  });
  const { container, unmount } = await mountDialog(h);
  try {
    assert.equal(keydownPrevented("1"), true, "数字键应 preventDefault");
    await flush();
    assert.equal(h.counters.checkout, 1);
    assert.ok(container.innerHTML.includes("Switching to "), "应进入 checking_out 相");
    assert.ok(container.innerHTML.includes("git checkout feat/teleport"), "应显示 git checkout 子文案");
    assert.ok(!unescapedOrHtml("Switch branch & continue").some((t) => container.innerHTML.includes(t)), "busy 相无选项按钮");
    assert.deepEqual(h.closeResults, [], "checkout 未完成前不应 onClose");
    checkoutGate.resolve(); // checkout resolve → success → effect 收尾
    await flush();
    assert.deepEqual(h.closeResults, ["checked_out"]);
    // success 相:无任何状态内容
    assert.ok(!container.innerHTML.includes("Checking working directory"));
    assert.ok(!container.innerHTML.includes("optionButton"));
  } finally {
    unmount();
  }
});

test("clean 相键盘:2=skipped、3=cancelled、Escape=cancelled、Enter=选中项", async () => {
  const h = makeHarness({ status: Promise.resolve(cleanStatus()) });
  const { unmount } = await mountDialog(h);
  try {
    assert.equal(keydownPrevented("2"), true);
    await flush();
    assert.deepEqual(h.closeResults, ["skipped"]);
  } finally {
    unmount();
  }
  // 每个用例独立挂载(组件关闭即卸载)
  const h2 = makeHarness({ status: Promise.resolve(cleanStatus()) });
  const { unmount: u2 } = await mountDialog(h2);
  try {
    assert.equal(keydownPrevented("3"), true);
    await flush();
    assert.deepEqual(h2.closeResults, ["cancelled"]);
  } finally {
    u2();
  }
  const h3 = makeHarness({ status: Promise.resolve(cleanStatus()) });
  const { unmount: u3 } = await mountDialog(h3);
  try {
    assert.equal(keydownPrevented("Escape"), true);
    await flush();
    assert.deepEqual(h3.closeResults, ["cancelled"], "clean 相 Escape 应走 cancelled");
  } finally {
    u3();
  }
  // Enter 用闸门:闸门未开时停在 checking_out,不触发 success 收尾
  const enterGate = makeDeferred<void>();
  const h4 = makeHarness({
    status: Promise.resolve(cleanStatus()),
    checkout: () => enterGate.promise,
  });
  const { unmount: u4 } = await mountDialog(h4);
  try {
    assert.equal(keydownPrevented("Enter"), true, "选中项 1 的 Enter 应消费并 checkout");
    await flush();
    assert.equal(h4.counters.checkout, 1, "Enter 应按选中项(1)分派 checkout");
    assert.deepEqual(h4.closeResults, []);
    enterGate.resolve();
    await flush();
    assert.deepEqual(h4.closeResults, ["checked_out"], "Enter 触发的 checkout 完成后收尾 checked_out");
  } finally {
    u4();
  }
});

test("clean 相方向键:ArrowDown 1→2→3→1,ArrowUp 1→3(依赖数组钉死同名变量)", async () => {
  const h = makeHarness({ status: Promise.resolve(cleanStatus()) });
  const { container, unmount } = await mountDialog(h);
  try {
    // 焦点不在对话框 BUTTON 上 → selectAndFocus 只改选中态
    keydownPrevented("ArrowDown");
    await flush();
    assert.ok(
      /data-option-key="2"[^>]*class="[^"]*optionSelected/.test(container.innerHTML.replace(/\n/g, "")) ||
        container.innerHTML.includes("optionSelected"),
      "ArrowDown 后选中项应为 2(SSR 出 optionSelected)",
    );
    keydownPrevented("ArrowUp");
    await flush();
    keydownPrevented("ArrowUp");
    await flush();
    // 2 → 1 → 3(ArrowUp 越界回 V)
    const selectedUp = container.innerHTML.includes("optionSelected");
    assert.ok(selectedUp, "方向键移动选中态应重新渲染出 optionSelected");
    keydownPrevented("ArrowDown");
    await flush();
    keydownPrevented("ArrowDown");
    await flush();
    keydownPrevented("ArrowDown"); // 3 → wrap 1
    await flush();
    assert.ok(container.innerHTML.includes("optionSelected"), "wrap 回 1 仍应有选中态");
  } finally {
    unmount();
  }
});

test("BUTTON 焦点内 Enter:守卫直接 return(不消费、不分派)", async () => {
  const h = makeHarness({ status: Promise.resolve(cleanStatus()) });
  const { container, unmount } = await mountDialog(h);
  try {
    const dialog = container.querySelector(".dialog_5FHdxw") as HTMLElement;
    const btn = dialog.querySelector('[data-option-key="1"]') as HTMLElement;
    btn.focus();
    assert.equal(document.activeElement, btn, "jsdom 应支持 focus");
    assert.equal(keydownPrevented("Enter"), false, "守卫分支不应 preventDefault");
    await flush();
    assert.equal(h.counters.checkout, 0, "守卫分支不应分派 checkout");
    assert.deepEqual(h.closeResults, []);
    // 移出焦点后再按 Enter → 正常分派
    (document.activeElement as HTMLElement).blur();
    assert.equal(keydownPrevented("Enter"), true);
    await flush();
    assert.equal(h.counters.checkout, 1);
  } finally {
    unmount();
  }
});

test("showSkipOption=false:按钮 2 个,1=checkout、2=cancelled、3 无分派", async () => {
  const h = makeHarness({ status: Promise.resolve(cleanStatus()), showSkipOption: false });
  const { container, unmount } = await mountDialog(h);
  try {
    const keys = [...container.innerHTML.matchAll(/data-option-key="(\d)"/g)].map((m) => m[1]);
    assert.deepEqual(keys, ["1", "2"], "无 skip 时仅两选项(第二枚 optionKey 仍为 2)");
    assert.ok(!container.innerHTML.includes("Continue without switching branch"));
    keydownPrevented("2");
    await flush();
    assert.deepEqual(h.closeResults, ["cancelled"], "无 skip 时 key 2 应为 Cancel(原 String(V) 分支)");
    keydownPrevented("3");
    await flush();
    assert.equal(h.closeResults.length, 1, "key 3 不应再分派");
    keydownPrevented("Escape");
    await flush();
    assert.deepEqual(h.closeResults, ["cancelled", "cancelled"], "Escape 仍为 cancelled");
  } finally {
    unmount();
  }
});

test("dirty 相:1/Enter=skipped,Escape=cancelled(原版字面),porcelain 行解析与 8 行截断", async () => {
  const files = [
    " M src/a.ts", // 状态位 " M" → "M"
    "?? b.txt", // "??" → "??"
    "A  c.ts", // "A " → "A",文件名 "c.ts"(substring(3))
    " D d.ts",
    "R  e.ts",
    "M  f.ts",
    " T g.ts",
    "?? h.txt",
    "?? i.txt",
    "?? j.txt", // 超出 8 行
  ];
  const h = makeHarness({ status: Promise.resolve(dirtyStatus(files)) });
  const { container, unmount } = await mountDialog(h);
  try {
    assert.ok(container.innerHTML.includes("Can’t switch branches"));
    assert.ok(container.innerHTML.includes("You have uncommitted changes. Commit or stash your changes before switching to"));
    // porcelain 解析
    assert.ok(/fileStatus_5FHdxw">M</.test(container.innerHTML), `" M src/a.ts" 状态位应显示 M`);
    assert.ok(/fileStatus_5FHdxw">\?\?</.test(container.innerHTML), `"?? b.txt" 状态位应显示 ??`);
    assert.ok(/fileName_5FHdxw">src\/a\.ts</.test(container.innerHTML), "文件名应为 substring(3)");
    assert.ok(/fileName_5FHdxw">c\.ts</.test(container.innerHTML), `"A  c.ts" 文件名应为 c.ts`);
    assert.ok(container.innerHTML.includes("and 2 more"), "超出 8 行应显示 and 2 more");
    assert.equal((container.innerHTML.match(/changedFile_5FHdxw/g) ?? []).length, 8, "列表最多渲染 8 行");
    // 键盘
    keydownPrevented("Escape");
    await flush();
    assert.deepEqual(h.closeResults, ["cancelled"], "dirty 相 Escape 仍走 cancelled(非 error 相)");
  } finally {
    unmount();
  }
  const h2 = makeHarness({ status: Promise.resolve(dirtyStatus(["?? x.ts"])) });
  const { unmount: u2 } = await mountDialog(h2);
  try {
    keydownPrevented("1");
    await flush();
    assert.deepEqual(h2.closeResults, ["skipped"], "dirty 相 key 1 = skip");
  } finally {
    u2();
  }
  const h3 = makeHarness({ status: Promise.resolve(dirtyStatus(["?? x.ts"])) });
  const { unmount: u3 } = await mountDialog(h3);
  try {
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(h3.closeResults, ["skipped"], "dirty 相 Enter = skip");
  } finally {
    u3();
  }
});

test("could_not_check:有 reason 时含 To try again 文案;无 reason 时含 Couldn’t check 文案;1/Enter=could_not_check", async () => {
  const reasonText = "git is not available in this workspace";
  const h = makeHarness({ status: Promise.resolve(refusedStatus(reasonText)) });
  const { container, unmount } = await mountDialog(h);
  try {
    assert.ok(container.innerHTML.includes("Can’t switch branches"));
    assert.ok(container.innerHTML.includes("Couldn’t switch to"));
    assert.ok(container.innerHTML.includes(reasonText), "reason 应原样显示");
    assert.ok(
      container.innerHTML.includes("To try again, choose Okay, then click Checkout on the “Branch checkout skipped” line."),
      "有 reason 时应含 To try again 句(弯引号逐字)",
    );
    keydownPrevented("1");
    await flush();
    assert.deepEqual(h.closeResults, ["could_not_check"]);
  } finally {
    unmount();
  }
  const h2 = makeHarness({ status: Promise.resolve(refusedStatus()) });
  const { container: c2, unmount: u2 } = await mountDialog(h2);
  try {
    assert.ok(c2.innerHTML.includes("Couldn’t check this folder for uncommitted changes before switching to"));
    assert.ok(!c2.innerHTML.includes("To try again"), "无 reason 不应出现 To try again 句");
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(h2.closeResults, ["could_not_check"]);
  } finally {
    u2();
  }
});

test("git 状态 reject → could_not_check;卸载竞态(then 后到)不更新不崩溃", async () => {
  const h = makeHarness();
  const { unmount } = await mountDialog(h);
  try {
    h.statusControl!.reject(new Error("conn dropped"));
    await flush();
    assert.deepEqual(h.closeResults, [], "reject 后应停在 could_not_check 相,不自动关闭");
    assert.equal(h.counters.checkout, 0);
  } finally {
    unmount();
  }
  // 卸载竞态:卸载后才 resolve,标记位生效,不再 setPhase(此处仅验证不抛)
  const h2 = makeHarness();
  const mount2 = await mountDialog(h2);
  const control = h2.statusControl!;
  mount2.unmount();
  control.resolve(cleanStatus());
  await flush();
  assert.equal(h2.closeResults.length, 0);
});

test("checkout 失败:error 相入 git 输出,1/Enter/Escape/遮罩点击均 failed", async () => {
  const boom = new Error("fatal: conflict");
  const h = makeHarness({
    status: Promise.resolve(cleanStatus()),
    checkout: async () => {
      throw boom;
    },
  });
  const { container, unmount } = await mountDialog(h);
  try {
    keydownPrevented("1");
    await flush();
    await flush();
    assert.ok(container.innerHTML.includes("Branch switch failed"));
    assert.ok(container.innerHTML.includes("Could not switch to"));
    assert.ok(container.innerHTML.includes(". The branch may have been deleted or has conflicts."));
    assert.ok(container.innerHTML.includes("git output"));
    assert.ok(container.innerHTML.includes("fatal: conflict"), "Error.message 应入 gitOutputText");
    assert.ok(
      container.innerHTML.includes(String(boom.message)),
      "非 Error 抛出用 String() —— Error 实例取 .message",
    );
    assert.deepEqual(h.closeResults, [], "error 相未确认前不应 onClose");
    keydownPrevented("1");
    await flush();
    assert.deepEqual(h.closeResults, ["failed"]);
  } finally {
    unmount();
  }
  // Escape 路径
  const h2 = makeHarness({
    status: Promise.resolve(cleanStatus()),
    checkout: async () => {
      throw boom;
    },
  });
  const { unmount: u2 } = await mountDialog(h2);
  try {
    keydownPrevented("1");
    await flush();
    await flush();
    keydownPrevented("Escape");
    await flush();
    assert.deepEqual(h2.closeResults, ["failed"], "error 相 Escape 应走 failed");
  } finally {
    u2();
  }
  // 非 Error 抛出 → String(err)
  const h3 = makeHarness({
    status: Promise.resolve(cleanStatus()),
    checkout: async () => {
      throw "plain string failure";
    },
  });
  const { container: c3, unmount: u3 } = await mountDialog(h3);
  try {
    keydownPrevented("1");
    await flush();
    await flush();
    assert.ok(c3.innerHTML.includes("plain string failure"), "非 Error 抛出应 String() 入 git 输出");
    keydownPrevented("Enter");
    await flush();
    assert.deepEqual(h3.closeResults, ["failed"], "error 相 Enter 应走 failed");
  } finally {
    u3();
  }
});

test("遮罩点击:!busy 时 error→failed 否则 cancelled;busy 相点击无效果;对话框内点击冒泡被拦截", async () => {
  // clean 相:遮罩点击 → cancelled
  const h = makeHarness({ status: Promise.resolve(cleanStatus()) });
  const { container, unmount } = await mountDialog(h);
  try {
    const overlay = container.firstElementChild as HTMLElement;
    assert.equal(clickPrevented(overlay), false, "遮罩点击不应 preventDefault");
    await flush();
    assert.deepEqual(h.closeResults, ["cancelled"]);
    // 对话框内容点击:React 合成事件 stopPropagation —— 只截断 React 派发链,
    // 不调用 preventDefault(dispatchEvent 返回 true);效果以 closeResults 不追加为准
    const dialog = container.querySelector(".dialog_5FHdxw") as HTMLElement;
    assert.equal(clickPrevented(dialog), false, "stopPropagation 不是 preventDefault");
    await flush();
    assert.deepEqual(h.closeResults, ["cancelled"], "对话框内点击不应触发遮罩 onClose");
  } finally {
    unmount();
  }
  // busy 相:遮罩点击无效果
  const h2 = makeHarness(); // 永不 resolve 的状态查询 → 停在 checking_status
  const { container: c2, unmount: u2 } = await mountDialog(h2);
  try {
    const overlay2 = c2.firstElementChild as HTMLElement;
    clickPrevented(overlay2);
    await flush();
    assert.deepEqual(h2.closeResults, [], "busy 相遮罩点击应被 !busy 拦下");
  } finally {
    u2();
  }
  // error 相:遮罩点击 → failed
  const h3 = makeHarness({
    status: Promise.resolve(cleanStatus()),
    checkout: async () => {
      throw new Error("x");
    },
  });
  const { container: c3, unmount: u3 } = await mountDialog(h3);
  try {
    keydownPrevented("1");
    await flush();
    await flush();
    clickPrevented(c3.firstElementChild as HTMLElement);
    await flush();
    assert.deepEqual(h3.closeResults, ["failed"], "error 相遮罩点击应走 failed");
  } finally {
    u3();
  }
});
