/**
 * recovered-McpServerFilterInput.test —— 语义钉死：McpServerFilterInput（原 $ae @284289-284310）。
 *
 * 原版逐条钉住（restored/webview/index.pretty.js，与 shipped webview/index.js 压缩体逐字一致）：
 *   1. 结构：div.searchContainer 包 input[type=text].searchInput，类名逐字
 *      （原 m("div", { className: X7.searchContainer, children: m("input", {...}) })，
 *       X7 = { searchContainer: "searchContainer_-FIyPw", searchInput: "searchInput_-FIyPw" } @284285）。
 *   2. placeholder 同时写进 aria-label（原 "aria-label": n）；value 直传（原 value: e，无 ?? 收敛）；
 *      onChange 透传 input 新值（原 onChange: (r) => t(r.target.value)）。
 *   3. autoFocus 缺省 false → effect 直接 return，不安排定时器、不聚焦（原 if (!i) return）。
 *   4. autoFocus=true → 0ms setTimeout 聚焦；原版把 ref 作为 setTimeout 第三实参传给回调
 *      （原 setTimeout((s) => s.current?.focus(), 0, o)），到期后 input 获得焦点。
 *   5. 卸载/autoFocus 变化 → clearTimeout 以同一句柄清理（原 return () => clearTimeout(r)），
 *      effect 依赖 [i]：true→false 时清理旧定时器且不安排新的。
 *   6. props 缺省 placeholder → 无 placeholder/aria-label 属性（原 n 直传 undefined）。
 */

// "./setup" 必须最先导入:它注入 jsdom 的 window/document。若放在 react-dom
// 之后,react-dom 模块加载时 canUseDOM=false → isInputEventSupported=false,
// ChangeEventPlugin 永远走 IE polyfill 分支,受控 input 的 onChange 不触发。
import "./setup";
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { McpServerFilterInput } from "../components/recovered/McpServerFilterInput";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** setTimeout 拦截记录：延时、第三实参（原版传 ref）、句柄 */
type TimerRecord = {
  delay: number | undefined;
  thirdArg: unknown;
  handle: ReturnType<typeof setTimeout>;
};

/** 拦截 setTimeout/clearTimeout 记录调用并原样放行真实定时器（测试结束须 restore） */
function installTimerSpies() {
  const setTimeoutRecords: TimerRecord[] = [];
  const clearedHandles: unknown[] = [];
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  const patchedSetTimeout = ((callback: (...args: never[]) => void, delay?: number, ...extra: never[]) => {
    const handle = realSetTimeout(callback, delay, ...extra);
    setTimeoutRecords.push({ delay, thirdArg: extra[0], handle });
    return handle;
  }) as unknown as typeof globalThis.setTimeout;
  const patchedClearTimeout = ((handle: unknown) => {
    clearedHandles.push(handle);
    return realClearTimeout(handle as NodeJS.Timeout);
  }) as unknown as typeof globalThis.clearTimeout;
  globalThis.setTimeout = patchedSetTimeout;
  globalThis.clearTimeout = patchedClearTimeout;
  return {
    setTimeoutRecords,
    clearedHandles,
    /** 组件钉住用的记录：第三实参为带 .current 的对象（原版传 ref） */
    refTimers: () => setTimeoutRecords.filter((r) => typeof r.thirdArg === "object" && r.thirdArg !== null && "current" in (r.thirdArg as object)),
    restore() {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
    },
  };
}

/** 挂载句柄 */
type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  /** 外层 div.searchContainer（组件恒渲染 div > input） */
  box: () => HTMLDivElement;
  /** input.searchInput */
  input: () => HTMLInputElement;
};

function mount(
  props: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean },
): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(McpServerFilterInput, props as never));
  });
  return {
    root,
    container,
    box: () => container.querySelector("div") as HTMLDivElement,
    input: () => container.querySelector("input") as HTMLInputElement,
  };
}

test("渲染结构:div.searchContainer_-FIyPw 包 input[type=text].searchInput_-FIyPw", () => {
  const m = mount({ value: "", onChange: () => {}, placeholder: "Filter servers…" });
  const box = m.box();
  const input = m.input();
  assert.equal(box.tagName, "DIV");
  assert.equal(box.getAttribute("class"), "searchContainer_-FIyPw");
  assert.equal(input.tagName, "INPUT");
  assert.equal(input.getAttribute("type"), "text");
  assert.equal(input.getAttribute("class"), "searchInput_-FIyPw");
  assert.equal(box.contains(input), true);
});

test("placeholder 同时作 aria-label;value 受控;onChange 透传新值", () => {
  const changes: string[] = [];
  const m = mount({ value: "", onChange: (v) => changes.push(v), placeholder: "Filter servers…" });
  const input = m.input();
  assert.equal(input.getAttribute("placeholder"), "Filter servers…");
  assert.equal(input.getAttribute("aria-label"), "Filter servers…");
  assert.equal(input.getAttribute("value"), "");
  // 原版 value 直传:外层更新后 input 反映受控值
  act(() => {
    m.root.render(createElement(McpServerFilterInput, { value: "agent", onChange: (v: string) => changes.push(v), placeholder: "Filter servers…" } as never));
  });
  assert.equal(m.input().value, "agent");
  // 原版 onChange: (r) => t(r.target.value) —— 透传新值字符串
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    nativeSetter.call(m.input(), "hello");
    m.input().dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.deepEqual(changes.slice(-1), ["hello"]);
});

test("autoFocus 缺省 false:不安排聚焦定时器、不聚焦(原 if (!i) return)", () => {
  const timers = installTimerSpies();
  try {
    const m = mount({ value: "", onChange: () => {}, placeholder: "Filter servers…" });
    assert.equal(timers.refTimers().length, 0);
    assert.notEqual(document.activeElement, m.input());
  } finally {
    timers.restore();
  }
});

test("autoFocus=true:0ms setTimeout 且第三实参即挂载的 inputRef(原 setTimeout((s)=>s.current?.focus(),0,o));到期聚焦", async () => {
  const timers = installTimerSpies();
  try {
    const m = mount({ value: "", onChange: () => {}, placeholder: "Filter servers…", autoFocus: true });
    const records = timers.refTimers();
    assert.equal(records.length, 1);
    assert.equal(records[0]!.delay, 0);
    // 第三实参的 .current 就是挂载的 input(原版把 ref 走 setTimeout 第三参,非闭包捕获)
    assert.equal((records[0]!.thirdArg as { current: HTMLInputElement | null }).current, m.input());
    // 0ms 到期后聚焦
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(document.activeElement, m.input());
  } finally {
    timers.restore();
  }
});

test("卸载清理:clearTimeout 以同一句柄被调用(原 return () => clearTimeout(r))", () => {
  const timers = installTimerSpies();
  try {
    const m = mount({ value: "", onChange: () => {}, autoFocus: true });
    const records = timers.refTimers();
    assert.equal(records.length, 1);
    act(() => {
      m.root.unmount();
    });
    assert.equal(timers.clearedHandles.includes(records[0]!.handle), true);
  } finally {
    timers.restore();
  }
});

test("autoFocus true→false:重跑 effect 清理旧定时器且不安排新的(原依赖 [i])", () => {
  const timers = installTimerSpies();
  try {
    const m = mount({ value: "", onChange: () => {}, autoFocus: true });
    const first = timers.refTimers();
    assert.equal(first.length, 1);
    act(() => {
      m.root.render(createElement(McpServerFilterInput, { value: "", onChange: () => {}, autoFocus: false } as never));
    });
    assert.equal(timers.clearedHandles.includes(first[0]!.handle), true);
    assert.equal(timers.refTimers().length, 1); // 无新增
  } finally {
    timers.restore();
  }
});

test("props 缺省 placeholder:无 placeholder/aria-label 属性(原 n 直传 undefined)", () => {
  const m = mount({ value: "", onChange: () => {} });
  assert.equal(m.input().hasAttribute("placeholder"), false);
  assert.equal(m.input().hasAttribute("aria-label"), false);
});
