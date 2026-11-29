/**
 * setup —— 测试环境全局垫片（必须最先导入）。
 *
 * 组件文件里有两个模块顶层读取的全局：
 *   1. useSignals —— Preact Signals 的 use 信号钩子；原版由 bundle 内部
 *      提供，还原代码 declare function 引用全局。测试中为 no-op。
 *   2. gh —— Monaco 命名空间（原版由宿主页面注入，ModalDiffDialog 在
 *      模块顶层解构 gh.editor/gh.Uri，与原 bundle 行为一致）。
 *      测试中提供最小 stub：仅保证模块导入期求值不抛错。
 */

import { JSDOM } from "jsdom";

// jsdom 注入（Spinner 的 reduce-motion 初始化读 document.body）
const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>", { url: "http://localhost/" });
const globals = globalThis as unknown as Record<string, unknown>;
const define = (key: string, value: unknown) => {
  try {
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  } catch {
    globals[key] = value;
  }
};
define("window", dom.window);
define("document", dom.window.document);
define("navigator", dom.window.navigator);
define("localStorage", dom.window.localStorage);
define("requestAnimationFrame", (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 16));
define("cancelAnimationFrame", (id: unknown) => clearTimeout(id as NodeJS.Timeout));
define("CSS", { escape: (v: string) => v });
// xA/IRt 的未绘制观察器（effect 期读全局 MutationObserver；jsdom 实现可操作注入的 document）
define("MutationObserver", dom.window.MutationObserver);
const makeMatchMedia = (query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  onchange: null,
  dispatchEvent: () => false,
});
// 组件里既有 window.matchMedia 也有裸 matchMedia 调用，两侧都要有
(dom.window as unknown as Record<string, unknown>).matchMedia = makeMatchMedia;
define("matchMedia", (query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  onchange: null,
  dispatchEvent: () => false,
}));

(globalThis as Record<string, unknown>).useSignals = () => {};

// MessageChannel 测试替身——React 18 的 scheduler 与 react-dom act
// (enqueueTaskImpl) 以 MessageChannel 端口驱动任务循环：真实端口是常驻句柄，
// node --test 在全部用例通过后进程仍不退出 → 门禁 spawnSync 120s 超时杀进程
// （exit 1，2026-11-19 门禁 hang 根因；此前 createRoot+act 测试因此被排除在
// 门 entry 之外——store-outputStyle.test 头注，现随 panelUsage/dropHint/
// permAttrs 入门而消除根因）。替身语义：onmessage 先挂、对端 postMessage
// 触发（react-dom `port1.onmessage=cb; port2.postMessage(void 0)` 与
// scheduler `port1.onmessage=performWorkUntilDeadline; port2.postMessage(null)`
// 两种消费形都覆盖），投递经 setImmediate——句柄随宏任务消费即释放，事件循环
// 可自然排空。jsdom 与还原源码均不依赖真实 MessageChannel（全仓 0 命中）。
{
  class FakeMessagePort {
    onmessage: ((ev?: unknown) => void) | null = null;
    // 实例构造期按信道跨接覆写（p2.postMessage → p1.onmessage）
    postMessage(): void {}
    close(): void {}
    start(): void {}
    ref(): void {}
    unref(): void {}
  }
  class FakeMessageChannel {
    port1: FakeMessagePort;
    port2: FakeMessagePort;
    constructor() {
      const p1 = new FakeMessagePort();
      const p2 = new FakeMessagePort();
      // 跨投递（真实 MessageChannel 语义）：p2.postMessage → p1.onmessage、
      // p1.postMessage → p2.onmessage；投递经 setImmediate，句柄用后即释
      p1.postMessage = () => setImmediate(() => p2.onmessage?.());
      p2.postMessage = () => setImmediate(() => p1.onmessage?.());
      this.port1 = p1;
      this.port2 = p2;
    }
  }
  Object.defineProperty(globalThis, "MessageChannel", {
    value: FakeMessageChannel,
    configurable: true,
    writable: true,
  });
  const domWindow = (globalThis as unknown as { window?: Record<string, unknown> }).window;
  if (domWindow) {
    Object.defineProperty(domWindow, "MessageChannel", {
      value: FakeMessageChannel,
      configurable: true,
      writable: true,
    });
  }
}

const monacoEditorStub = {
  create: () => ({
    getModel: () => ({ getValue: () => "", setValue: () => {}, getFullModelRange: () => ({}) }),
    getValue: () => "",
    setValue: () => {},
    dispose: () => {},
    onDidChangeModelContent: () => ({ dispose: () => {} }),
    updateOptions: () => {},
    layout: () => {},
    setModel: () => {},
  }),
  colorize: (text: string) => Promise.resolve(text),
  setTheme: () => {},
  getModels: () => [],
  defineTheme: () => {},
  EditorOption: {},
  render: {},
};

const monacoUriStub = {
  parse: (value: string) => ({ value, toString: () => value }),
  file: (path: string) => ({ path, toString: () => path }),
  joinPath: (base: { value: string }, ...parts: string[]) => ({
    value: [base.value, ...parts].join("/"),
    toString: () => [base.value, ...parts].join("/"),
  }),
};

(globalThis as Record<string, unknown>).gh = {
  editor: monacoEditorStub,
  Uri: monacoUriStub,
};

/* ── patch1（store.createSession await connection.opened，原 @200352）测试适配 ──
 * boot 会话激活现在发生在 init 应答到达后的微任务级联内（createStores 返回后
 * 异步落位），不再同步可见。两件事：
 *   1. 默认 acquireVsCodeApi 桩（文件未自装 mock 时兜底）：对所有出站 request
 *      回通用 {} 信封（含 init——opened 决议依赖它）；文件自装的 mock 覆盖本桩。
 *   2. flushBootSession()：createStores() 后、首次 peek activeSession 前调用，
 *      消化「init 定时器应答 → requestInit 延续 → opened 决议 → boot IIFE/
 *      createSession 延续 → activeSession.set」整条链（两拍定时器足够）。 */
/* 模块级装置（挂到模块作用域供 installDefaultVsCodeHost 重装——entry 合包下
 * 前置测试文件自装的 acquireVsCodeApi 会残留覆盖本默认桩，无 mock 文件须在
 * createStores 前显式重装，否则 init 无应答 → boot 永不激活）。 */
const bootState: Record<string, unknown> = {};
const defineAcquire = (target: Record<string, unknown>, value: unknown): void => {
  try {
    Object.defineProperty(target, "acquireVsCodeApi", { value, writable: true, configurable: true });
  } catch {
    target["acquireVsCodeApi"] = value;
  }
};
const acquireVsCodeApiImpl = () => ({
  postMessage: (raw: unknown) => {
    const msg = raw as Record<string, unknown>;
    if ((msg as { type?: string }).type !== "request") return;
    setTimeout(() => {
      const response =
        ((msg as { request?: Record<string, unknown> }).request?.type as string) === "engine_ui_state"
          ? { available: false, word: "off" }
          : {};
      window.dispatchEvent(
        new ((window as unknown as {
          MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
        }).MessageEvent)("message", {
          data: { type: "from-extension", message: { type: "response", requestId: msg.requestId, response } },
        }),
      );
    }, 0);
  },
  getState: () => bootState,
  setState: (s: Record<string, unknown>) => Object.assign(bootState, s),
});
// 同时装到 globalThis 与 jsdom window——connection.acquireApi 读的是
// window.acquireVsCodeApi（dom.window），仅装 globalThis 会被静默兜底桩吃掉
defineAcquire(globalThis, acquireVsCodeApiImpl);
defineAcquire(dom.window as unknown as Record<string, unknown>, acquireVsCodeApiImpl);

/** （重）装默认宿主桩：无自装 mock 的文件在 createStores() 前调用——防前置文件
 *  残留的定向路由 mock 吞掉本文件连接的 init 应答（entry 合包跨文件污染防护）。 */
export function installDefaultVsCodeHost(): void {
  defineAcquire(globalThis, acquireVsCodeApiImpl);
  defineAcquire(dom.window as unknown as Record<string, unknown>, acquireVsCodeApiImpl);
}

/** 等待 boot 会话激活链走完（patch1 时序前提；见上注）。 */
export async function flushBootSession(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}
