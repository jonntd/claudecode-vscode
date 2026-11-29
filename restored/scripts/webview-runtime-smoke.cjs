#!/usr/bin/env node
/**
 * webview-runtime-smoke.cjs —— 生产 webview bundle 的运行时烟雾测试（四阶段）。
 *
 * 在 jsdom（runScripts: dangerously）里以真实 webview 环境加载 webview/index.js：
 *   1. boot：bundle 求值 → React 渲染 AppShell；断言无未捕获异常、#root 有内容、
 *      init 出站、CLAUDE_PANEL_STARTED 启动契约。
 *   2. boot-decision：派发任何宿主事件之前断言 ChatArea 已挂载——原版 S=YFt 分支
 *      在 store 创建时自动建首会话（@310780-310785 isPanelInitial）；缺失 = 面板空白
 *      （真机空白事故一，2026-11-15）。
 *   3. interact：create_new_conversation 反向请求 → ChatArea 挂载 + launch_claude 出站 + ack。
 *   4. replay：真实宿主消息 fixture（scripts/smoke-activate.mjs 的 CAPTURE_FRAMES
 *      模式从真实宿主捕获：真实 init_response/update_state/session_states_update/
 *      font_configuration_changed/engine_surface_state/auth_status 流帧等）全序列
 *      重放进真实 bundle，断言 DOM 存活——真实形状载荷触发的整树崩溃类
 *      （真机空白事故二，2026-11-15"什么也不显示"）。无 fixture 时跳过本阶段。
 *
 * 用法：node scripts/webview-runtime-smoke.cjs [bundle 路径]（默认 webview/index.js）
 */

const fs = require("fs");
const path = require("path");

const bundlePath = process.argv[2] ?? path.join(process.cwd(), "webview", "index.js");
const bundle = fs.readFileSync(bundlePath, "utf8");
const capturePath = path.join(process.cwd(), "webview-src", "test", "fixtures", "real-host-capture.json");
const hasCapture = fs.existsSync(capturePath);
const capturedReal = hasCapture
  ? (JSON.parse(fs.readFileSync(capturePath, "utf8")).messages ?? [])
  : [];

let JSDOM;
let jsdomRequire;
try {
  const mod = require(path.join(process.cwd(), "node_modules", "jsdom"));
  JSDOM = mod.JSDOM;
  jsdomRequire = (name) => mod[name];
} catch {
  const req = require("module").createRequire(process.cwd() + "/package.json");
  const mod = req("jsdom");
  JSDOM = mod.JSDOM;
  jsdomRequire = (name) => mod[name];
}
const VirtualConsole = jsdomRequire("VirtualConsole");

// 静音虚拟控制台：jsdom 默认转发 window console——组件内已捕获的环境噪音会打进
// 输出；门禁信号只看 window.error + DOM 断言。同时收集 console.error 供诊断。
const consoleErrors = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on("error", (...args) => {
  consoleErrors.push(args.map((a) => String((a && a.stack) || a).slice(0, 400)).join(" "));
});
const dom = new JSDOM(
  `<!DOCTYPE html><html><body><div id="root"></div></body></html>`,
  { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole },
);

const captured = [];
const errors = [];
const w = dom.window;

// webview 环境桩（在 bundle 求值前就位）
// jsdom 环境缺口补齐（与 test/setup.ts 同族;非产品缺陷）
w.matchMedia = (q) => ({
  matches: false, media: q, onchange: null,
  addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
  dispatchEvent() { return false; },
});
if (typeof w.ResizeObserver === "undefined") {
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
}
if (typeof w.IntersectionObserver === "undefined") {
  w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
}
if (typeof w.scrollTo !== "function") w.scrollTo = () => {};
// jsdom 无 canvas 实现——真实浏览器有 2D 上下文(monaco DecorationsOverviewRuler
// 等),递归桩对齐环境:任意方法调用返回桩、任意赋值合法、数值上下文给 0
if (typeof w.HTMLCanvasElement !== "undefined") {
  const makeCtxStub = () => new Proxy(function () {}, {
    apply: () => makeCtxStub(),
    get: (t, p) => {
      if (p === Symbol.toPrimitive) return () => 0;
      if (p === "canvas") return null;
      if (!(p in t)) t[p] = makeCtxStub();
      return t[p];
    },
    set: (t, p, v) => { t[p] = v; return true; },
  });
  w.HTMLCanvasElement.prototype.getContext = function () { return makeCtxStub(); };
}
w.matchMedia.toString = () => "function matchMedia() { [native code] }";

// ── 真实形状宿主桩：init→捕获的 init_response；get_claude_state→捕获的真实 CLI
// config；其余请求 {} ack；launch_claude→捕获的真实 io 流帧重放到该通道 ──
let launchedChannelId;
const pushToWebview = (message) => {
  w.dispatchEvent(new w.MessageEvent("message", { data: { type: "from-extension", message } }));
};
const respondTo = (msg) => {
  if (msg.type === "request") {
    const type = msg.request?.type;
    if (type === "init") {
      const initResp = capturedReal.find((m) => m.type === "response" && m.response?.type === "init_response");
      setTimeout(() => pushToWebview({ type: "response", requestId: msg.requestId, response: initResp?.response ?? { type: "init_response", state: {} } }), 5);
    } else if (type === "get_claude_state") {
      const realConfig = (() => {
        for (const m of capturedReal) {
          if (m.type === "request" && m.request?.type === "update_state" && m.request.config !== undefined) return m.request.config;
        }
        return undefined;
      })();
      setTimeout(() => pushToWebview({ type: "response", requestId: msg.requestId, response: { type: "get_claude_state_response", config: realConfig, cached: true, stored: true } }), 5);
    } else {
      setTimeout(() => pushToWebview({ type: "response", requestId: msg.requestId, response: {} }), 5);
    }
  } else if (msg.type === "launch_claude") {
    launchedChannelId = msg.channelId;
    const frames = capturedReal.filter((m) => m.type === "io_message" && m.message);
    frames.forEach((f, i) => {
      setTimeout(() => pushToWebview({ type: "io_message", channelId: launchedChannelId, message: f.message, done: false }), 40 + i * 20);
    });
  }
};

w.acquireVsCodeApi = () => ({
  postMessage: (msg) => {
    captured.push(msg);
    respondTo(msg);
  },
  getState: () => ({}),
  setState: () => {},
});
w.addEventListener("error", (e) => { const err = e.error; errors.push((e.message ?? String(err ?? "unknown")) + (err && err.stack ? " :: " + String(err.stack).split("\n").slice(1, 8).join(" | ") : "")); });
w.addEventListener("unhandledrejection", (e) => errors.push("rejection: " + String(e.reason ?? "")));

// 求值 bundle（同步；React 渲染在微任务前完成 mount 的部分会同步入 DOM）
try {
  w.eval(bundle);
} catch (e) {
  console.error("[webview-runtime-smoke] bundle eval threw:", e.message);
  console.error(errors.slice(0, 3));
  process.exit(1);
}

const chatIn = (html) => html.includes("sessionLayout_07S1Yg") || html.includes("chatContainer_07S1Yg");

// 等待 React 提交（createRoot 渲染是同步的，但 hooks effect 异步；给一拍）
setTimeout(() => {
  const root = w.document.getElementById("root");
  const htmlLen = root ? root.innerHTML.length : 0;
  const fatal = errors.filter(
    (m) => /useSignals|gh is not defined|is not defined|Cannot read/.test(m),
  );
  const initPosted = captured.some((m) => m.type === "request" && m.request?.type === "init");

  const problems = [];
  if (fatal.length > 0) problems.push("fatal errors: " + fatal.slice(0, 2).join(" | "));
  if (htmlLen === 0) problems.push("root 未渲染出内容");
  if (!initPosted) problems.push("init 请求未出站");

  if (problems.length > 0) {
    console.error("[webview-runtime-smoke] FAIL:", problems.join("; "));
    for (const e of errors.slice(0, 5)) console.error("  window.error:", String(e).slice(0, 200));
    process.exit(1);
  }
  if (w.CLAUDE_PANEL_STARTED !== true) {
    console.error("[webview-runtime-smoke] FAIL: 启动契约——CLAUDE_PANEL_STARTED 未设置（宿主看门狗将判 never_started）");
    process.exit(1);
  }
  console.log(`[webview-runtime-smoke] boot PASS: root ${htmlLen} bytes, init posted, CLAUDE_PANEL_STARTED set, no fatal errors`);

  // ── 阶段 2：boot 会话决策门禁（真机空白事故一 2026-11-15）──
  const bootDeadline = Date.now() + 2000;
  const pollBoot = () => {
    const html0 = w.document.getElementById("root")?.innerHTML ?? "";
    if (!chatIn(html0) && Date.now() < bootDeadline) {
      setTimeout(pollBoot, 100);
      return;
    }
    if (!chatIn(html0)) {
      console.error("[webview-runtime-smoke] FAIL: boot 阶段——无宿主事件下 ChatArea 未挂载（boot 会话决策缺失，面板将空白）");
      process.exit(1);
    }
    console.log("[webview-runtime-smoke] boot-decision PASS: ChatArea mounted without any host event");
    startInteract();
  };
  pollBoot();

  function startInteract() {

  // ── 阶段 3：交互阶段——经宿主协议驱动建会话（create_new_conversation 反向请求）──
  captured.length = 0;
  const rid = "smoke-create-1";
  w.dispatchEvent(
    new w.MessageEvent("message", {
      data: { type: "from-extension", message: { type: "request", requestId: rid, request: { type: "create_new_conversation" } } },
    }),
  );
  const deadline = Date.now() + 8000;
  const poll = () => {
    const html = w.document.getElementById("root")?.innerHTML ?? "";
    const chatMounted = chatIn(html);
    const launched = captured.some((m) => m.type === "launch_claude");
    const responseSent = captured.some((m) => m.type === "response" && m.requestId === rid);
    if ((chatMounted && launched) || Date.now() > deadline) {
      const fatal2 = errors.filter((m) => /is not defined|Cannot read/.test(m));
      if (!chatMounted) {
        console.error("[webview-runtime-smoke] FAIL: 交互阶段——create_new_conversation 后 ChatArea 未挂载");
        if (fatal2.length > 0) console.error("  window.error:", String(fatal2[0]).slice(0, 200));
        process.exit(1);
      }
      if (!launched) {
        console.error("[webview-runtime-smoke] FAIL: 交互阶段——会话建立后未出站 launch_claude");
        process.exit(1);
      }
      console.log(`[webview-runtime-smoke] interact PASS: ChatArea mounted, launch_claude posted, ack=${responseSent}`);
      startReplay();
      return;
    }
    setTimeout(poll, 100);
  };
  poll();
  }

  // ── 阶段 4：真实宿主消息重放（真机空白事故二 2026-11-15"什么也不显示"）──
  function startReplay() {
    if (!hasCapture) {
      console.log("[webview-runtime-smoke] replay SKIP: 无 real-host-capture.json（生成：CAPTURE_FRAMES=<路径> node scripts/smoke-activate.mjs）");
      process.exit(0);
      return;
    }
    const beforeBytes = w.document.getElementById("root")?.innerHTML.length ?? 0;
    let n = 0;
    // 按捕获顺序重放全部 request 推送（换新 requestId；response 由宿主桩自动应答）
    const step = () => {
      if (n >= capturedReal.length) return settleAfterPushes();
      const m = capturedReal[n++];
      if (m.type === "request") {
        pushToWebview({ type: "request", channelId: m.channelId ?? "", requestId: `rp-${n}`, request: m.request });
      }
      setTimeout(step, 15);
    };
    step();

    function settleAfterPushes() {
      setTimeout(() => {
        const html = w.document.getElementById("root")?.innerHTML ?? "";
        const fatal3 = errors.filter((m) => /is not defined|Cannot read|is not a function|is not iterable/.test(m));
        if (!chatIn(html)) {
          console.error(`[webview-runtime-smoke] FAIL: replay 阶段——真实形状推送后 DOM 崩溃/ChatArea 卸载（before=${beforeBytes} after=${html.length}）`);
          for (const e of fatal3.slice(0, 3)) console.error("  error:", String(e).slice(0, 300));
          for (const e of consoleErrors.slice(-3)) console.error("  console.error:", String(e).slice(0, 300));
          process.exit(1);
        }
        console.log(`[webview-runtime-smoke] replay PASS: 真实形状 ${capturedReal.filter((m) => m.type === "request").length} 条推送后 DOM 存活（${beforeBytes}→${html.length} bytes）`);
        startSidebarPhase();
      }, 500);
    }
  }

  // ── 阶段 5：侧栏会话列表面板（真机样式事故三 2026-11-15）——原版 boot
  // @310593 对 IS_SESSION_LIST_ONLY 早退渲染 qFt 会话列表（root_OOQiHg）；此前
  // 还原缺失该分支 → 窄侧栏渲染完整聊天 UI → 布局全烂。独立 jsdom 以侧栏全局
  // 求值同一 bundle：断言会话列表挂载、无聊天 UI、无 launch_claude（不建会话）。──
  function startSidebarPhase() {
    const vc2 = jsdomRequire("VirtualConsole");
    const virtualConsole2 = new vc2();
    const dom2 = new JSDOM(
      `<!DOCTYPE html><html><body><div id="root"></div></body></html>`,
      { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: virtualConsole2 },
    );
    const w2 = dom2.window;
    w2.matchMedia = w.matchMedia;
    w2.ResizeObserver = w.ResizeObserver;
    w2.IntersectionObserver = w.IntersectionObserver;
    if (typeof w2.scrollTo !== "function") w2.scrollTo = () => {};
    const captured2 = [];
    const errors2 = [];
    w2.acquireVsCodeApi = () => ({
      postMessage: (msg) => captured2.push(msg),
      getState: () => ({}),
      setState: () => {},
    });
    w2.addEventListener("error", (e) => { const err = e.error; errors2.push(String(e.message ?? "")); });
    // 侧栏全局（宿主内联 script 在 bundle 前设置）
    w2.IS_SIDEBAR = true;
    w2.IS_SESSION_LIST_ONLY = true;
    w2.IS_FULL_EDITOR = false;
    try {
      w2.eval(bundle);
    } catch (e) {
      console.error("[webview-runtime-smoke] FAIL: 侧栏阶段 bundle eval 抛出:", e.message);
      process.exit(1);
    }
    setTimeout(() => {
      const html2 = w2.document.getElementById("root")?.innerHTML ?? "";
      const listMounted = html2.includes("root_OOQiHg") || html2.includes("sessionsBody_djirOA") || html2.includes("searchRow_OOQiHg");
      const chatLeaked = html2.includes("sessionLayout_07S1Yg") || html2.includes("chatContainer_07S1Yg");
      const launched2 = captured2.some((m) => m.type === "launch_claude");
      const fatal4 = errors2.filter((m) => /is not defined|Cannot read/.test(m));
      if (!listMounted) {
        console.error("[webview-runtime-smoke] FAIL: 侧栏阶段——IS_SESSION_LIST_ONLY 下会话列表未挂载");
        if (fatal4.length > 0) console.error("  error:", String(fatal4[0]).slice(0, 250));
        console.error("  root bytes:", html2.length);
        process.exit(1);
      }
      if (chatLeaked) {
        console.error("[webview-runtime-smoke] FAIL: 侧栏阶段——窄侧栏渲染了聊天 UI（sessionLayout 泄漏，布局全烂）");
        process.exit(1);
      }
      if (launched2) {
        console.error("[webview-runtime-smoke] FAIL: 侧栏阶段——侧栏模式发出了 launch_claude（不应建会话）");
        process.exit(1);
      }
      console.log(`[webview-runtime-smoke] sidebar PASS: 会话列表面板挂载（${html2.length} bytes），无聊天 UI 泄漏，无 boot 会话`);
      process.exit(0);
    }, 1500);
  }
}, 300);
