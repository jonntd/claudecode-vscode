/**
 * recovered-TeleportingView.test —— TeleportingView(原 UFt)语义钉死。
 *
 * 原版锚点:UFt @ restored/webview/index.pretty.js 行 308750-308785;
 *   样式模块 UA @308744-308750(哈希 AsP4Bg);常量 BFn/zFn @308748。
 *   原版引用点:309309 m(UFt, { session: e.teleportingSession.value })。
 *
 * 钉死策略(期望值全部运行时机器提取,文件内无手抄字面量):
 *   1. 锚点块(pretty.js 308744-308786)内的文案/间隔字面量 == 还原组件源码
 *      == SSR 输出;
 *   2. UA 样式哈希 == styles.ts 的 stylesAsP4Bg == SSR class 输出;
 *   3. jsdom + createRoot 真渲染:setInterval 间隔 16ms、进度角
 *      = (elapsed/1000)*360(500ms → 180deg)、卸载时以同一句柄 clearInterval。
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
import { stylesAsP4Bg } from "../styles";
import {
  TeleportingView,
  type TeleportingSessionLike,
} from "../components/recovered/TeleportingView";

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
  repoPath("webview-src/components/recovered/TeleportingView.tsx"),
  "utf8",
);

/** 原样式块 UA(308741-308749,含 BFn/zFn 声明行 308748-308749) */
const STYLE_START = 308741;
const STYLE_END = 308749;
const styleBlock = prettySlice(STYLE_START, STYLE_END);
/** 组件锚点块(308750-308785) */
const ANCHOR_START = 308750;
const ANCHOR_END = 308785;
const anchor = prettySlice(ANCHOR_START, ANCHOR_END);

/** 机器提取:UA 样式块 key→类名 表 */
function originalUA(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of styleBlock.split("\n")) {
    const m = /^  (\w+): "([^"]+)",?$/.exec(line);
    if (m) map[m[1]!] = m[2]!;
  }
  return map;
}
/** 机器提取:锚点块内 "Teleporting…" 头部文案字面量 */
function originalHeaderText(): string {
  const m = /"([^"\\]*Teleporting[^"\\]*)"/.exec(anchor);
  assert.ok(m, "锚点块应含 Teleporting 文案字面量");
  return m[1]!;
}
/** 机器提取:BFn/zFn 数值声明 */
function originalConstants(): { BFn: number; zFn: number } {
  const bfn = /BFn = (\d+)/.exec(styleBlock);
  const zfn = /zFn = (\d+)/.exec(styleBlock);
  assert.ok(bfn && zfn, "BFn/zFn 声明应在 308748 行");
  return { BFn: Number(bfn[1]), zFn: Number(zfn[1]) };
}
/** 机器提取:锚点块内进度角公式 */
function originalFormula(): string {
  const m = /\(c \/ (\w+)\) \* (\d+)/.exec(anchor);
  assert.ok(m, "锚点块应含 (c / zFn) * 360 公式");
  return m[0];
}

const UA = originalUA();
const HEADER_TEXT = originalHeaderText();
const CONSTS = originalConstants();
const FORMULA = originalFormula();

// jsdom 全局(setup.ts 注入 window/document,未注入 DOM 构造器);
// 与 recovered-RepoMismatchDialog.test.ts 同款:从 jsdom window 补挂,不覆盖已有值
const J = window as unknown as typeof globalThis;
const gGlobals = globalThis as unknown as Record<string, unknown>;
for (const ctor of ["HTMLElement", "Element", "Node"]) {
  if (!(ctor in gGlobals)) {
    Object.defineProperty(gGlobals, ctor, {
      value: (J as unknown as Record<string, unknown>)[ctor],
      writable: true,
      configurable: true,
    });
  }
}

const makeSession = (opts?: {
  summary?: string | undefined;
  repo?: { owner: string; name: string; branch: string } | undefined;
}): TeleportingSessionLike => ({
  summary: { value: opts?.summary },
  remoteRepo: { value: opts?.repo },
});

const render = (session: TeleportingSessionLike) =>
  renderToStaticMarkup(createElement(TeleportingView, { session }));

// ---------------------------------------------------------------- 锚点块自检

test("锚点行号定位:308750 为 function UFt({ session: e })", () => {
  const lines = anchor.split("\n");
  assert.match(lines[0], /^function UFt\(\{ session: e \}\) \{$/, `行 308750 应为 UFt 函数头,实际:${lines[0]}`);
  assert.ok(lines.length === ANCHOR_END - ANCHOR_START + 1);
});

// ---------------------------------------------------------------- 常量与样式钉死

test("BFn=16 / zFn=1000 与进度角公式 == 组件源码内声明", () => {
  assert.equal(CONSTS.BFn, 16);
  assert.equal(CONSTS.zFn, 1000);
  assert.equal(FORMULA, "(c / zFn) * 360");
  assert.match(componentSource, /const BFn = 16;/, "组件应保留原 BFn=16");
  assert.match(componentSource, /const zFn = 1000;/, "组件应保留原 zFn=1000");
  assert.match(
    componentSource,
    /\(elapsed \/ zFn\) \* 360/,
    "组件应保留原进度角公式",
  );
});

test("UA 样式块 5 键哈希 AsP4Bg == styles.ts stylesAsP4Bg == 组件源码引用", () => {
  assert.deepEqual(UA, {
    container: "container_AsP4Bg",
    header: "header_AsP4Bg",
    spinner: "spinner_AsP4Bg",
    sessionName: "sessionName_AsP4Bg",
    meta: "meta_AsP4Bg",
  });
  assert.equal(stylesAsP4Bg.container, UA.container!);
  assert.equal(stylesAsP4Bg.header, UA.header!);
  assert.equal(stylesAsP4Bg.spinner, UA.spinner!);
  assert.equal(stylesAsP4Bg.sessionName, UA.sessionName!);
  assert.equal(stylesAsP4Bg.meta, UA.meta!);
  assert.match(
    componentSource,
    /import \{ stylesAsP4Bg \} from "\.\.\/\.\.\/styles";/,
    "组件应从 styles.ts 引入 stylesAsP4Bg",
  );
});

// ---------------------------------------------------------------- SSR 结构钉死

test("SSR:头部文案逐字钉死(机器提取自锚点块)+ spinner/container/header 类名", () => {
  const html = render(makeSession());
  assert.ok(html.includes(`>${HEADER_TEXT}</div>`), `头部文案应逐字出现:${HEADER_TEXT}`);
  assert.ok(html.includes(`class="${UA.container}"`));
  assert.ok(html.includes(`class="${UA.header}"`));
  assert.ok(html.includes(`class="${UA.spinner}"`));
});

test("SSR:summary 有值 → sessionName 节点逐字渲染;缺省或空串 → 无该节点", () => {
  const withSummary = render(makeSession({ summary: "Refactor the parser" }));
  assert.ok(withSummary.includes(`class="${UA.sessionName}">Refactor the parser</div>`));

  const noSummary = render(makeSession());
  assert.ok(!noSummary.includes(UA.sessionName!), "summary 缺省不得渲染 sessionName");

  const emptySummary = render(makeSession({ summary: "" }));
  assert.ok(!emptySummary.includes(`>${UA.sessionName}`), 'summary=""(falsy)不得渲染 sessionName 内容');
});

test("SSR:remoteRepo → meta 为 owner/name · branch;缺 repo → 无 meta 节点", () => {
  const withRepo = render(
    makeSession({ repo: { owner: "acme", name: "widgets", branch: "feat/x" } }),
  );
  assert.ok(withRepo.includes(`class="${UA.meta}"`), "有 repo 应渲染 meta");
  assert.ok(
    withRepo.includes("acme/widgets"),
    "meta 应含 `${owner}/${name}` 拼接",
  );
  assert.ok(withRepo.includes(" · feat/x"), "meta 应含 ` · ${branch}` 拼接(U+2026 前导空格同原版)");

  const noRepo = render(makeSession());
  assert.ok(!noRepo.includes(UA.meta!), "repo 缺省不得渲染 meta");
});

test("SSR:spinner 初始角度为 0deg(transform rotate(0deg))", () => {
  const html = render(makeSession());
  assert.ok(
    html.includes("transform:rotate(0deg)"),
    `SSR 首帧 spinner 应为 rotate(0deg),实际:${html}`,
  );
});

// ---------------------------------------------------------------- 真渲染(定时器语义钉死)

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 60));

test("真渲染:setInterval 间隔 16ms;500ms 后 spinner=180deg;卸载清同一句柄", async () => {
  const realNow = performance.now.bind(performance);
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;

  let fakeNow = 1000;
  const performanceStub = { now: () => fakeNow };
  const intervals: Array<{ fn: () => void; delay: number; handle: unknown }> = [];
  const cleared: unknown[] = [];
  let nextHandle = 7001;

  const globals = globalThis as unknown as Record<string, unknown>;
  const define = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  };
  define("performance", performanceStub);
  define(
    "setInterval",
    (fn: () => void, delay?: number) => {
      const handle = nextHandle++;
      intervals.push({ fn, delay: delay ?? 0, handle });
      return handle;
    },
  );
  define("clearInterval", (handle: unknown) => {
    cleared.push(handle);
  });

  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    root.render(createElement(TeleportingView, { session: makeSession() }));
    await flush();

    assert.equal(intervals.length, 1, "effect 应只注册一个 interval");
    assert.equal(intervals[0]!.delay, CONSTS.BFn, "interval 间隔应等于原 BFn(16ms)");
    assert.equal(cleared.length, 0, "挂载后不得提前 clearInterval");

    // 推进假时钟 500ms 并手动触发一次 tick:进度角应 = (500/1000)*360 = 180deg
    fakeNow = 1500;
    intervals[0]!.fn();
    await flush();
    const spinner = container.querySelector(`.${CSS.escape(UA.spinner!)}`);
    assert.ok(spinner instanceof HTMLElement, "应能查到 spinner 节点");
    assert.equal(
      spinner.getAttribute("style"),
      "transform: rotate(180deg);",
      "500ms 处 spinner 应为 rotate(180deg)((elapsed/zFn)*360)",
    );

    // 卸载 → 原版清理 () => clearInterval(l) 以同一句柄调用
    const handle = intervals[0]!.handle;
    root.unmount();
    await flush();
    assert.deepEqual(cleared, [handle], "卸载应以注册句柄 clearInterval");
  } finally {
    define("performance", { now: realNow });
    define("setInterval", realSetInterval);
    define("clearInterval", realClearInterval);
    container.remove();
  }
});

test("真渲染:effect 依赖数组为空(重渲染不重置计时器)", async () => {
  // SSR 不跑 effect,这里仅钉住组件源码里 useEffect 的依赖字面量为 []
  const effectBody = componentSource.slice(
    componentSource.indexOf("useEffect(() => {"),
    componentSource.indexOf("}, []);"),
  );
  assert.ok(effectBody.length > 0, "应存在 useEffect 块");
  assert.match(
    componentSource,
    /return \(\) => clearInterval\(handle\);\s*\}, \[\]\);/,
    "useEffect 应以空依赖数组收尾并返回 clearInterval 清理",
  );
});
