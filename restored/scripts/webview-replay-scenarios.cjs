#!/usr/bin/env node
/**
 * webview-replay-scenarios.cjs —— 全形状对话回放扫描门禁。
 *
 * 对 replay-scenarios.json 的每个场景:jsdom + 真实 bundle 逐帧回放,断言——
 *   1. 零崩溃(webview_uncaught_error 出站为 0,root 不含 "panel crashed")
 *   2. DOM 存活(root 有内容)
 *   3. permission-card 场景额外派发 tool_permission_request 反向请求(权限卡)
 *
 * 动机:第二十四轮抓到 useSignals 清理崩溃("off is not a function")——空态
 * 对照永远照不到对话期崩溃,逐场景回放才能清完同类隐患。场景库数据驱动,
 * 新形状直接加进 replay-scenarios.json。
 *
 * 用法:node scripts/webview-replay-scenarios.cjs [bundle 路径]
 */

const fs = require("fs");
const path = require("path");

const bundlePath = process.argv[2] ?? path.join(process.cwd(), "webview", "index.js");
const bundle = fs.readFileSync(bundlePath, "utf8");
const scenariosFile = path.join(process.cwd(), "webview", "replay-scenarios.json");
const { scenarios } = JSON.parse(fs.readFileSync(scenariosFile, "utf8"));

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

function runScenario(scenario) {
  return new Promise((resolve) => {
    const vc = new VirtualConsole();
    const dom = new JSDOM("<!DOCTYPE html><html><body><div id=\"root\"></div></body></html>", {
      url: "https://localhost/",
      runScripts: "dangerously",
      pretendToBeVisual: true,
      virtualConsole: vc,
    });
    const w = dom.window;
    w.matchMedia = (q) => ({
      matches: false, media: q, onchange: null,
      addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
      dispatchEvent() { return false; },
    });
    if (typeof w.ResizeObserver === "undefined") w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    if (typeof w.IntersectionObserver === "undefined") w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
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
    const push = (m) => w.dispatchEvent(new w.MessageEvent("message", { data: { type: "from-extension", message: m } }));
    const outbound = [];
    w.acquireVsCodeApi = () => ({
      postMessage: (msg) => {
        outbound.push(msg);
        if (msg.type === "request") {
          // 除诊断探针外全部 ack(探针由烟雾验证)
          setTimeout(() => push({ type: "response", requestId: msg.requestId, response: {} }), 5);
        } else if (msg.type === "launch_claude") {
          scenario.frames.forEach((f, i) =>
            setTimeout(() => push({ type: "io_message", channelId: msg.channelId, message: f, done: false }), 30 + i * 30));
          // 权限卡场景:帧派发完再推 tool_permission_request 反向请求
          if (scenario.name === "permission-card") {
            setTimeout(() => push({
              type: "request",
              channelId: msg.channelId,
              requestId: "perm-1",
              // wire 字段是 inputs（原版 handleToolPermissionRequest 读 t.inputs）；
              // 早前这里写的 input 让权限卡渲染器拿到 undefined（真实宿主不会这么发）
              request: { type: "tool_permission_request", toolUseId: "tu_p1", toolName: "Bash", inputs: { command: "rm /tmp/x", description: "Delete temp" } },
            }), 30 + scenario.frames.length * 30 + 100);
          }
        }
      },
      getState: () => ({}),
      setState: () => {},
    });
    w.addEventListener("error", (e) => outbound.push({ __windowError: String(e.message ?? ""), stack: String(e.error?.stack ?? "") }));
    w.addEventListener("unhandledrejection", (e) => outbound.push({ __rejection: String((e.reason && e.reason.message) ?? e.reason ?? "") }));
    try {
      w.eval(bundle);
    } catch (e) {
      resolve({ name: scenario.name, ok: false, why: "eval threw: " + e.message });
      return;
    }
    setTimeout(() => {
      const html = w.document.getElementById("root")?.innerHTML ?? "";
      const crashReports = outbound.filter((m) => m.request?.eventName === "webview_uncaught_error");
      const windowErrors = outbound.filter((m) => m.__windowError !== undefined || m.__rejection !== undefined);
      const crashed = html.includes("panel crashed") || crashReports.length > 0 || windowErrors.length > 0;
      resolve({
        name: scenario.name,
        ok: !crashed && html.length > 200,
        why: crashed
          ? (crashReports[0] ? String(crashReports[0].request?.eventData?.message) : windowErrors[0] ? String(windowErrors[0].__windowError ?? windowErrors[0].__rejection) : "panel crashed screen") +
            (crashReports[0]?.request?.eventData?.stack ? " :: " + String(crashReports[0].request.eventData.stack).split("\n").slice(1, 4).join(" | ").slice(0, 300) : "")
          : html.length <= 200
            ? "DOM 近空"
            : "",
        bytes: html.length,
        permissionCardShown: scenario.name === "permission-card" ? html.includes("permission") || html.includes("Allow") || html.includes("Bash") : undefined,
      });
    }, scenario.name === "permission-card" ? 1800 : 1500);
  });
}

(async () => {
  let fails = 0;
  for (const scenario of scenarios) {
    const r = await runScenario(scenario);
    if (r.ok) {
      console.log(`[replay-scenario] PASS ${r.name} (${r.bytes}b)`);
    } else {
      fails++;
      console.error(`[replay-scenario] FAIL ${r.name}: ${r.why} (${r.bytes}b)`);
    }
  }
  if (fails > 0) {
    console.error(`[replay-scenario] ${fails}/${scenarios.length} 场景失败`);
    process.exit(1);
  }
  console.log(`[replay-scenario] 全部 ${scenarios.length} 场景零崩溃`);
  process.exit(0);
})();
