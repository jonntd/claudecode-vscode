#!/usr/bin/env node
/**
 * webview-chrome-crash-gate.cjs —— 真 Chromium 崩溃门禁（第三十二轮沉淀）。
 *
 * jsdom 不校验 WeakMap/WeakSet 键类型（第三十二轮：bookmarkStores 误用 WeakMap
 * 存 string key，jsdom 门禁全绿、真机 Chromium 必崩 "Invalid value used as
 * weak map key"）。本门禁用 headless Chrome 加载 harness + 真实 bundle：
 *   ?norun=1&seed=1        空态启动
 *   ?norun=1&seed=1&replay=1  真实形状对话回放
 * 断言：DOM 无 "panel crashed" + 控制台零 Uncaught。
 *
 * 用法：node scripts/webview-chrome-crash-gate.cjs [bundle 路径]
 *       （Chrome 需在标准位置；CHROME_BIN 环境变量可覆盖）
 */

const fs = require("fs");
const path = require("path");
const { spawnSync, spawn } = require("child_process");
const http = require("http");

const ROOT = process.cwd();
const bundlePath = process.argv[2] ?? path.join(ROOT, "webview", "index.js");
const CHROME =
  process.env.CHROME_BIN ??
  ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
    .find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error("[webview-chrome-crash-gate] SKIP: 未找到 Chrome/Chromium（设 CHROME_BIN 指定）");
  process.exit(0);
}

// ── 临时 http server（harness 用相对路径 fetch fixture）──
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  let filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end();
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404).end();
      return;
    }
    const ext = path.extname(filePath);
    const type =
      ext === ".html" ? "text/html" :
      ext === ".js" ? "application/javascript" :
      ext === ".css" ? "text/css" :
      ext === ".json" ? "application/json" : "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    res.end(data);
  });
});

function runChrome(url, timeoutMs = 20000) {
  const userDataDir = fs.mkdtempSync(path.join(require("os").tmpdir(), "cc-gate-"));
  const args = [
    "--headless=new", "--disable-gpu", "--no-sandbox",
    `--user-data-dir=${userDataDir}`,
    "--virtual-time-budget=10000",
    "--enable-logging=stderr",
    "--dump-dom", url,
  ];
  const r = spawnSync(CHROME, args, { timeout: timeoutMs, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  fs.rmSync(userDataDir, { recursive: true, force: true });
  return { dom: r.stdout ?? "", stderr: r.stderr ?? "", code: r.status };
}

(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  let fails = 0     ;
  for (const [name, qs] of [
    ["empty-state", "?norun=1&seed=1"],
    ["replay-conversation", "?norun=1&seed=1&replay=1"],
  ]) {
    const url = `http://127.0.0.1:${port}/webview/harness.html${qs}&bundle=ours`;
    const { dom, stderr } = runChrome(url);
    // 控制台 Uncaught（--enable-logging=stderr 输出 CONSOLE 行）
    const uncaught = (stderr.match(/CONSOLE:[0-9]+\] "([^"]*Uncaught[^"]*)"/g) ?? []).map((m) => m.replace(/^CONSOLE:[0-9]+\] "/, "").replace(/"$/, ""));
    const crashed = dom.includes("panel crashed");
    const ok = !crashed && uncaught.length === 0;
    if (ok) {
      console.log(`[chrome-gate] PASS ${name}（DOM ${dom.length} bytes，0 Uncaught）`);
    } else {
      fails++;
      console.error(`[chrome-gate] FAIL ${name}：crashed=${crashed} uncaught=${uncaught.length}`);
      for (const u of uncaught.slice(0, 3)) console.error("  console:", u);
    }
  }
  server.close();
  if (fails > 0) {
    console.error(`[chrome-gate] ${fails}/2 失败`);
    process.exit(1);
  }
  console.log("[chrome-gate] 真 Chromium 双模式零崩溃");
  process.exit(0);
})();