/**
 * recovered-rMt.test —— 语义钉死:rMt @-mention 文件弹层
 * (原 rMt @ restored/webview/index.pretty.js 290709-290930)
 * 及其完整依赖闭包(Tc @290688-290701、tU @290702、iMt @290703-290705、
 * oMt @290706-290708、ZDn @290931-290934)。
 *
 * 期望值全部机器提取自原 bundle(与 recovered-BMt.test 同法):
 *   - 类名取自 Tc 样式块(290688-290701)→ 哈希 pZbgXw(styles.ts 已收录
 *     逐字副本 stylespZbgXw,这里对拍)
 *   - id 生成语义取自 tU/iMt/oMt 函数体模板字面量(290702-290708)
 *   - 空态文案取自 ZDn 函数体字面量(290931-290934)
 *   - SVG path 取自 rMt 锚点内 4 个 d 属性字面量(顺序:file/terminal/
 *     browser/directory)
 *   - 状态机经 jsdom + createRoot + act 驱动(SSR 只测首帧空态——
 *     renderToStaticMarkup 不跑 effect,拉不到列表)
 *
 * 运行方式(与 scripts/run-tests.mjs 的 webview 测试门一致):
 *   esbuild 打包(jsx automatic,platform=node)后 node --test。
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";

/* setup.ts 只注入 window/document/navigator;交互测试还需这些构造器。
 * 本文件内补齐,不动既有 setup.ts(与 recovered-BMt.test 同法)。 */
const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = testGlobals.window as unknown as Record<string, unknown>;
for (const key of ["HTMLElement", "Element", "Node", "MouseEvent", "KeyboardEvent", "UIEvent", "Event"]) {
  if (!testGlobals[key] && domWindow[key] !== undefined) testGlobals[key] = domWindow[key];
}

/* jsdom 无 scrollIntoView(rMt 滚动 effect @290762-290765 直接调用),打桩记录 */
const scrollCalls: Array<{ target: Element; options: unknown }> = [];
const elementProto = window.Element.prototype as unknown as Record<string, unknown>;
if (typeof elementProto.scrollIntoView !== "function") {
  elementProto.scrollIntoView = function (this: Element, options?: unknown) {
    scrollCalls.push({ target: this, options });
  };
}

/* react-dom/client 的并发调度器持有 MessageChannel port,node 下测试全部结束后
 * 事件循环不排空(环境级现象,与被测组件无关;unref 全部句柄让进程自然退出)。 */
after(() => {
  const handles = (process as unknown as { _getActiveHandles?: () => unknown[] })._getActiveHandles?.() ?? [];
  for (const handle of handles) {
    const h = handle as { unref?: () => void; close?: () => void; constructor?: { name?: string } };
    if (h?.constructor?.name === "MessagePort") {
      try { h.close?.(); } catch { /* 已关闭则忽略 */ }
    }
    try { h?.unref?.(); } catch { /* 不可 unref 的句柄忽略 */ }
  }
});

import {
  rMt,
  tU,
  iMt,
  oMt,
  ZDn,
  type AtMentionListItem,
} from "../components/recovered/rMt";
import { stylespZbgXw } from "../styles";

/* ════════════════════════════════════════════════════════════════════
 * 机器提取(锚点逐字,禁止手抄)
 * ════════════════════════════════════════════════════════════════════ */

/** 从 cwd 向上逐级找仓库文件 */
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

/** rMt 锚点(290709-290930)原文 */
function originalAnchorBlock(): string {
  const block = prettyLines().slice(290708, 290930).join("\n");
  assert.match(block, /^var rMt = \(\{/, "锚点行 290709 必须是 var rMt = ({");
  assert.ok(block.endsWith("\n};"), "锚点行 290930 必须以 }; 收尾");
  return block;
}

/** Tc 样式块(290688-290701)key→类名 表 */
function originalTc(): Record<string, string> {
  const block = prettyLines().slice(290687, 290701).join("\n");
  assert.match(block, /^var Tc = \{/, "锚点行 290688 必须是 var Tc = {");
  const map: Record<string, string> = {};
  for (const m of block.matchAll(/(\w+): "([^"]+)"/g)) map[m[1]] = m[2];
  assert.equal(Object.keys(map).length, 12, "Tc 必须恰有 12 个类名");
  return map;
}

/** tU/iMt/oMt 块(290702-290708)原文 */
function originalIdHelpersBlock(): string {
  const block = prettyLines().slice(290701, 290708).join("\n");
  assert.match(block, /^var tU = /, "锚点行 290702 必须是 var tU = ");
  return block;
}

/** ZDn 块(290931-290934)原文 */
function originalZDnBlock(): string {
  const block = prettyLines().slice(290930, 290934).join("\n");
  assert.match(block, /^function ZDn\(e\) \{/, "锚点行 290931 必须是 function ZDn(e) {");
  return block;
}

/** 锚点内 4 个 SVG path d(按出现顺序:file/terminal/browser/directory) */
function originalSvgPaths(): string[] {
  const ds = [...originalAnchorBlock().matchAll(/\bd: "((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  assert.equal(ds.length, 4, "锚点必须恰含 4 个 svg path d");
  return ds;
}

/* ════════════════════════════════════════════════════════════════════
 * 测试双:回调记录 + 挂载驱动(200ms 防抖用真定时器等 260ms)
 * ════════════════════════════════════════════════════════════════════ */

interface Recorder {
  selected: Array<{ file: AtMentionListItem; viaTab: boolean }>;
  closes: number;
  activeOptionIds: Array<string | undefined>;
  listQueries: string[];
}

function makeRecorder(): Recorder {
  return { selected: [], closes: 0, activeOptionIds: [], listQueries: [] };
}

function makeOnListFiles(
  recorder: Recorder,
  items: AtMentionListItem[],
): (query: string) => Promise<AtMentionListItem[]> {
  return (query: string) => {
    recorder.listQueries.push(query);
    return Promise.resolve(items);
  };
}

const noop = (): void => {};

interface Mount {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  recorder: Recorder;
}

function mountRMt(
  items: AtMentionListItem[],
  overrides: Partial<{
    searchQuery: string;
    onListFiles: (query: string) => Promise<AtMentionListItem[]>;
  }> = {},
): Mount {
  const recorder = makeRecorder();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(rMt, {
        searchQuery: overrides.searchQuery ?? "src",
        onClose: () => { recorder.closes += 1; },
        onFileSelect: (file: AtMentionListItem, viaTab: boolean) => {
          recorder.selected.push({ file, viaTab });
        },
        onListFiles: overrides.onListFiles ?? makeOnListFiles(recorder, items),
        onActiveOptionChange: (id: string | undefined) => {
          recorder.activeOptionIds.push(id);
        },
      }),
    );
  });
  return { root, container, recorder };
}

function teardown(m: Mount): void {
  act(() => { m.root.unmount(); });
  m.container.remove();
}

/** 等过 200ms 防抖 + promise 链(setState 在 act 内 flush) */
async function settle(m: Mount, ms = 260): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

/** 在 document 上派发 keydown(原版监听就挂 document @290766-290772) */
function pressKey(
  m: Mount,
  key: string,
  init: Partial<{ shiftKey: boolean; cancelable: boolean }> = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    shiftKey: init.shiftKey ?? false,
    cancelable: init.cancelable ?? true,
    bubbles: true,
  });
  act(() => { document.dispatchEvent(event); });
  return event;
}

const FILE_ITEM: AtMentionListItem = { path: "src/index.ts", name: "index.ts", type: "file" };
const TERMINAL_ITEM: AtMentionListItem = { path: "terminal:zsh", name: "terminal:zsh", type: "terminal" };
const BROWSER_ITEM: AtMentionListItem = { path: "browser:1:2:https://x", name: "browser:Docs", type: "browser" };
const DIRECTORY_ITEM: AtMentionListItem = { path: "src/lib/", name: "lib", type: "directory" };

/* ════════════════════════════════════════════════════════════════════
 * 1. 锚点与静态闭包(Tc/tU/iMt/oMt/ZDn/SVG path 逐字)
 * ════════════════════════════════════════════════════════════════════ */

test("锚点存在:290709 var rMt=({ 五个解构 props 逐字", () => {
  const block = originalAnchorBlock();
  assert.match(block, /searchQuery: e,/);
  assert.match(block, /onClose: t,/);
  assert.match(block, /onFileSelect: n,/);
  assert.match(block, /onListFiles: i,/);
  assert.match(block, /onActiveOptionChange: o,/);
});

test("Tc 类名逐字:stylespZbgXw 与 290688-290701 机器提取对拍(12 个 *_pZbgXw)", () => {
  const extracted = originalTc();
  assert.equal(Object.keys(extracted).length, 12);
  assert.deepEqual({ ...stylespZbgXw }, extracted);
  for (const value of Object.values(extracted)) {
    assert.match(value, /_pZbgXw$/, `类名 ${value} 必须是 pZbgXw 哈希`);
  }
});

test("tU/iMt/oMt id 生成器语义与原文模板字面量对拍", () => {
  assert.equal(tU, "at-mention-list");
  assert.equal(iMt(0, 0), "at-mention-list-option-0-0");
  assert.equal(iMt(3, 12), "at-mention-list-option-3-12");
  assert.equal(oMt(7), "at-mention-list-empty-7");
  const block = originalIdHelpersBlock();
  assert.match(block, /return `\$\{tU\}-option-\$\{e\}-\$\{t\}`;/, "iMt 原文模板");
  assert.match(block, /return `\$\{tU\}-empty-\$\{e\}`;/, "oMt 原文模板");
});

test("ZDn 空态文案:browser: 前缀单独文案,其余 No files found(原文对拍)", () => {
  assert.equal(ZDn("browser:"), "No browser tabs found");
  assert.equal(ZDn("browser:dev"), "No browser tabs found");
  assert.equal(ZDn(""), "No files found");
  assert.equal(ZDn("src/"), "No files found");
  const block = originalZDnBlock();
  assert.match(block, /"No browser tabs found"/);
  assert.match(block, /"No files found"/);
  assert.match(block, /startsWith\("browser:"\)/);
});

test("SVG path 机器提取:锚点恰 4 个 d 字面量(file/terminal/browser/directory)", () => {
  const ds = originalSvgPaths();
  for (const d of ds) {
    assert.ok(d.length > 100, "path 字面量必须完整");
    assert.ok(!d.includes("\n"), "path 字面量必须单行");
  }
});

/* ════════════════════════════════════════════════════════════════════
 * 2. 首帧 SSR(空列表 + 未 loading;renderToStaticMarkup 不跑 effect)
 * ════════════════════════════════════════════════════════════════════ */

test("SSR 首帧:menuPopup/listbox/emptyState(No files found)+ 空态 id -empty-0", () => {
  const html = renderToStaticMarkup(
    createElement(rMt, {
      searchQuery: "src",
      onClose: noop,
      onFileSelect: noop,
      onListFiles: async () => [],
      onActiveOptionChange: noop,
    }),
  );
  assert.match(html, /class="menuPopup_pZbgXw"/);
  assert.match(html, /class="fileList_pZbgXw"/);
  assert.match(html, /role="listbox"/);
  assert.match(html, /id="at-mention-list"/);
  assert.match(html, /aria-label="Suggestions"/);
  assert.match(html, /class="emptyState_pZbgXw"/);
  assert.match(html, /role="option"/);
  assert.match(html, /id="at-mention-list-empty-0"/);
  assert.match(html, /aria-disabled="true"/);
  assert.match(html, /aria-selected="false"/);
  assert.match(html, />No files found</);
  assert.ok(!html.includes("fileItem_pZbgXw"), "空列表不得渲染数据行");
});

test("SSR 首帧:browser: 查询 → No browser tabs found", () => {
  const html = renderToStaticMarkup(
    createElement(rMt, {
      searchQuery: "browser:dev",
      onClose: noop,
      onFileSelect: noop,
      onListFiles: async () => [],
      onActiveOptionChange: noop,
    }),
  );
  assert.match(html, />No browser tabs found</);
  assert.ok(!html.includes("No files found"));
});

/* ════════════════════════════════════════════════════════════════════
 * 3. 防抖拉取 + 四分支行渲染(id 代数/类名/aria/文案/目录前缀/SVG path)
 * ════════════════════════════════════════════════════════════════════ */

test("防抖拉取:onListFiles 收到 searchQuery,成功后置 loading 并自增代数", async () => {
  const m = mountRMt(
    [FILE_ITEM, TERMINAL_ITEM, BROWSER_ITEM, DIRECTORY_ITEM],
    { searchQuery: "index" },
  );
  try {
    await settle(m);
    assert.deepEqual(m.recorder.listQueries, ["index"]);
    const html = m.container.innerHTML;
    // 一次成功拉取 → generation=1,行 id 前缀 -option-1-
    assert.match(html, /id="at-mention-list-option-1-0"/);
    assert.match(html, /id="at-mention-list-option-1-3"/);
    assert.ok(!html.includes("at-mention-list-empty-"), "有列表不得渲染空态行");
    assert.match(html, /role="listbox"/);
  } finally {
    teardown(m);
  }
});

test("四分支行渲染:file/terminal/browser/directory 类名、aria、文案与目录前缀", async () => {
  const m = mountRMt([FILE_ITEM, TERMINAL_ITEM, BROWSER_ITEM, DIRECTORY_ITEM]);
  try {
    await settle(m);
    const html = m.container.innerHTML;
    // file 行:name + path.length > name.length → 目录前缀 "src/"
    assert.match(html, /class="fileName_pZbgXw"[^>]*>index\.ts</);
    assert.match(html, /class="fileDirectory_pZbgXw"/);
    assert.match(html, /class="fileDirectoryDirectionReset_pZbgXw"[^>]*>src\/</);
    // terminal 行:固定文案 "terminal"
    assert.match(html, />terminal</);
    // browser 行:固定文案 "browser tab"
    assert.match(html, />browser tab</);
    // directory 分支:directoryPath 展示整条 path
    assert.match(html, /class="directoryPath_pZbgXw"/);
    assert.match(html, /class="directoryPathDirectionReset_pZbgXw"[^>]*>src\/lib\/</);
    // 行骨架:role=option + 行类名(非高亮行尾随一个空格,原样保留)
    assert.match(html, /class="fileItem_pZbgXw "/);
    assert.match(html, /class="fileItem_pZbgXw activeFileItem_pZbgXw"/);
    assert.match(html, /class="fileContent_pZbgXw"/);
    assert.match(html, /class="fileIcon_pZbgXw"/);
    // 行 0 默认高亮,其余 aria-selected=false
    assert.match(html, /id="at-mention-list-option-1-0"[^>]*aria-selected="true"/);
    assert.match(html, /id="at-mention-list-option-1-1"[^>]*aria-selected="false"/);
    // svg 属性三件套
    assert.match(html, /width="20" height="20" viewBox="0 0 20 20"/);
  } finally {
    teardown(m);
  }
});

test("SVG path 逐字:四行渲染分别命中机器提取的 4 个 d 字面量", async () => {
  const ds = originalSvgPaths();
  const m = mountRMt([FILE_ITEM, TERMINAL_ITEM, BROWSER_ITEM, DIRECTORY_ITEM]);
  try {
    await settle(m);
    const html = m.container.innerHTML;
    for (const d of ds) {
      assert.ok(html.includes(`d="${d}"`), "渲染出的 path 必须与机器提取值逐字一致");
    }
  } finally {
    teardown(m);
  }
});

test("拉取失败静默:loading 仍 false、空态 id 代数不变、不崩溃", async () => {
  const recorder = makeRecorder();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(rMt, {
        searchQuery: "boom",
        onClose: noop,
        onFileSelect: noop,
        onListFiles: (query: string) => {
          recorder.listQueries.push(query);
          return Promise.reject(new Error("boom"));
        },
        onActiveOptionChange: (id: string | undefined) => {
          recorder.activeOptionIds.push(id);
        },
      }),
    );
  });
  try {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
    const html = container.innerHTML;
    assert.match(html, />No files found</);
    assert.match(html, /id="at-mention-list-empty-0"/, "失败不置 loading,空态 id 代数仍为 0");
    assert.deepEqual(recorder.listQueries, ["boom"]);
  } finally {
    act(() => { root.unmount(); });
    container.remove();
  }
});

test("file 行无目录前缀分支:path.length === name.length 时不渲染 fileDirectory", async () => {
  const m = mountRMt([{ path: "Makefile", name: "Makefile", type: "file" }]);
  try {
    await settle(m);
    const html = m.container.innerHTML;
    assert.match(html, /class="fileName_pZbgXw"[^>]*>Makefile</);
    assert.ok(!html.includes("fileDirectory_pZbgXw"), "path.length > name.length 才有目录前缀");
  } finally {
    teardown(m);
  }
});

/* ════════════════════════════════════════════════════════════════════
 * 4. 键盘(document 级)+ onActiveOptionChange 上报序列
 * ════════════════════════════════════════════════════════════════════ */

test("ArrowDown/ArrowUp 环形步进(仅 r.length>1),上报 aria id 序列", async () => {
  const m = mountRMt([FILE_ITEM, TERMINAL_ITEM, DIRECTORY_ITEM]);
  try {
    await settle(m);
    // 挂载期上报 undefined(空列表未 loading),成功拉取后上报 -option-1-0
    assert.deepEqual(m.recorder.activeOptionIds.slice(0, 2), [undefined, "at-mention-list-option-1-0"]);
    pressKey(m, "ArrowDown");
    assert.match(m.container.innerHTML, /id="at-mention-list-option-1-1"[^>]*aria-selected="true"/);
    pressKey(m, "ArrowDown");
    pressKey(m, "ArrowDown"); // 2 → 环形回 0
    assert.match(m.container.innerHTML, /id="at-mention-list-option-1-0"[^>]*aria-selected="true"/);
    pressKey(m, "ArrowUp"); // 0 → 环形到 2
    assert.match(m.container.innerHTML, /id="at-mention-list-option-1-2"[^>]*aria-selected="true"/);
    assert.deepEqual(
      m.recorder.activeOptionIds.slice(2),
      [
        "at-mention-list-option-1-1",
        "at-mention-list-option-1-2",
        "at-mention-list-option-1-0",
        "at-mention-list-option-1-2",
      ],
    );
  } finally {
    teardown(m);
  }
});

test("单条列表:ArrowDown/ArrowUp 不 preventDefault 也不移动", async () => {
  const m = mountRMt([FILE_ITEM]);
  try {
    await settle(m);
    const down = pressKey(m, "ArrowDown");
    assert.equal(down.defaultPrevented, false);
    assert.match(m.container.innerHTML, /id="at-mention-list-option-1-0"[^>]*aria-selected="true"/);
    const up = pressKey(m, "ArrowUp");
    assert.equal(up.defaultPrevented, false);
  } finally {
    teardown(m);
  }
});

test("Enter/Tab 选中:preventDefault;Tab 触发 viaTab=true,Enter 为 false", async () => {
  const m = mountRMt([FILE_ITEM, TERMINAL_ITEM]);
  try {
    await settle(m);
    pressKey(m, "ArrowDown"); // → 行 1(terminal)
    const enter = pressKey(m, "Enter");
    assert.equal(enter.defaultPrevented, true);
    assert.deepEqual(m.recorder.selected, [{ file: TERMINAL_ITEM, viaTab: false }]);
    const tab = pressKey(m, "Tab");
    assert.equal(tab.defaultPrevented, true);
    assert.deepEqual(m.recorder.selected[1], { file: TERMINAL_ITEM, viaTab: true });
  } finally {
    teardown(m);
  }
});

test("Shift+Tab 不触发选中也不 preventDefault", async () => {
  const m = mountRMt([FILE_ITEM]);
  try {
    await settle(m);
    const shifted = pressKey(m, "Tab", { shiftKey: true });
    assert.equal(shifted.defaultPrevented, false);
    assert.deepEqual(m.recorder.selected, []);
  } finally {
    teardown(m);
  }
});

test("Escape 关闭并 preventDefault;普通键无分支", async () => {
  const m = mountRMt([FILE_ITEM]);
  try {
    await settle(m);
    const esc = pressKey(m, "Escape");
    assert.equal(esc.defaultPrevented, true);
    assert.equal(m.recorder.closes, 1);
    const plain = pressKey(m, "a", { cancelable: true });
    assert.equal(plain.defaultPrevented, false);
    assert.equal(m.recorder.closes, 1);
    assert.deepEqual(m.recorder.selected, []);
  } finally {
    teardown(m);
  }
});

test("空列表时 Enter/Tab 不选中(无 r[u])", async () => {
  const m = mountRMt([]);
  try {
    await settle(m);
    const enter = pressKey(m, "Enter");
    assert.equal(enter.defaultPrevented, true);
    assert.deepEqual(m.recorder.selected, []);
    const tab = pressKey(m, "Tab");
    assert.equal(tab.defaultPrevented, true);
    assert.deepEqual(m.recorder.selected, []);
    const esc = pressKey(m, "Escape");
    assert.equal(esc.defaultPrevented, true);
    assert.equal(m.recorder.closes, 1);
  } finally {
    teardown(m);
  }
});

test("onMouseMove 悬停即置高亮;onClick 传 viaTab=type===\"directory\"", async () => {
  const m = mountRMt([FILE_ITEM, DIRECTORY_ITEM]);
  try {
    await settle(m);
    const row1 = m.container.querySelector("#at-mention-list-option-1-1");
    assert.ok(row1, "缺目录行");
    act(() => {
      row1.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    });
    assert.match(m.container.innerHTML, /id="at-mention-list-option-1-1"[^>]*aria-selected="true"/);
    act(() => {
      row1.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    assert.deepEqual(m.recorder.selected, [{ file: DIRECTORY_ITEM, viaTab: true }]);
    const row0 = m.container.querySelector("#at-mention-list-option-1-0");
    assert.ok(row0, "缺文件行");
    act(() => {
      row0.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    assert.deepEqual(m.recorder.selected[1], { file: FILE_ITEM, viaTab: false });
  } finally {
    teardown(m);
  }
});

/* ════════════════════════════════════════════════════════════════════
 * 5. 滚动 effect + 卸载清理
 * ════════════════════════════════════════════════════════════════════ */

test("scrollIntoView({behavior:'instant', block:'nearest'}) 仅在 activeIndex 变化时触发", async () => {
  scrollCalls.length = 0; // 本文件前面的悬停测试会先写入,这里清零隔离
  const m = mountRMt([FILE_ITEM, TERMINAL_ITEM, DIRECTORY_ITEM]);
  try {
    await settle(m);
    // 拉取后 activeIndex 0→0(不变):依赖 [u] 的 effect 不重跑,零次滚动
    assert.equal(scrollCalls.length, 0);
    pressKey(m, "ArrowDown");
    assert.equal(scrollCalls.length, 1);
    assert.equal(scrollCalls[0].target.getAttribute("id"), "at-mention-list-option-1-1");
    assert.deepEqual(scrollCalls[0].options, { behavior: "instant", block: "nearest" });
    pressKey(m, "ArrowUp");
    assert.equal(scrollCalls.length, 2);
    assert.equal(scrollCalls[1].target.getAttribute("id"), "at-mention-list-option-1-0");
  } finally {
    teardown(m);
  }
});

test("卸载清理:上报 undefined 并移除 document keydown 监听", async () => {
  const m = mountRMt([FILE_ITEM]);
  try {
    await settle(m);
    assert.match(m.recorder.activeOptionIds.at(-1) ?? "", /option-1-0/);
    const closesBefore = m.recorder.closes;
    teardown(m);
    assert.equal(m.recorder.activeOptionIds.at(-1), undefined, "卸载时上报 undefined");
    const afterUnmount = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    document.dispatchEvent(afterUnmount);
    assert.equal(m.recorder.closes, closesBefore, "卸载后监听已移除,Escape 不再关闭");
  } finally {
    m.container.remove();
  }
});
