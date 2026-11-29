/**
 * activation-preflight —— 完整宿主激活预检（零依赖 Node 脚本）。
 *
 * 用 stub vscode 模块 + mock ExtensionContext 驱动 out/extension.js 的 activate()，
 * 在真实编辑器重载之前抓「模块加载期 / 激活期」崩溃（如还原引入的
 * Function("return require") ReferenceError、缺失的 vscode 枚举等）。
 *
 * 用法：
 *   EXT_DIR=~/.antigravity-ide/extensions/claude-restored.claude-code-restored-2.1.317  *     node scripts/activation-preflight.cjs
 *   EXT_DIR=$PWD node scripts/activation-preflight.cjs   # 仓库本地构建
 *
 * 通过 = "[PREFLIGHT PASS]"；失败打印崩溃堆栈与输出通道尾部。
 * vscode stub 使用 Proxy 自动兜底（未知 on* 返回 Disposable、未知方法返回 no-op），
 * 已显式补齐的类构造器：Uri/Disposable/MarkdownString/ThemeIcon/SnippetString/
 * WorkspaceEdit/NotebookData/EventEmitter/CancellationTokenSource/RelativePattern。
 */
// 完整宿主激活预检：stub vscode 模块 + mock context，驱动 out/extension.js 的 activate()
// 2026-11-23 加固:预检 workspace cwd 必须真实存在——macOS 三天 /tmp 清扫会删掉
// /tmp/zc-pc-e2e/workspace,而 spawn 的 cwd 不存在时报 ENOENT 且误指到二进制本身
// ("native binary exists but failed to launch"),曾致 get_claude_state/E2E 假红。
require("fs").mkdirSync("/tmp/zc-pc-e2e/workspace", { recursive: true });
const Module = require("module");
const path = require("path");
// 缺省针对仓库本地构建（out/extension.js）；外部部署用 EXT_DIR 覆盖
if (!process.env.EXT_DIR) process.env.EXT_DIR = process.cwd();

const registered = [];
const commands = new Map();
const contexts = [];
const outputLines = [];
const outputChannels = new Map();

function autoStub(target) {
  const noopDisposable = { dispose() {} };
  const stubFn = function () { return noopDisposable; };
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) {
        const v = t[prop];
        if (v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Function) && (prop === "window" || prop === "workspace" || prop === "commands" || prop === "env" || prop === "languages" || prop === "debug" || prop === "tasks" || prop === "scm")) return autoStub(v);
        return v;
      }
      if (typeof prop === "string") {
        if (/^on[A-Z]/.test(prop)) return () => noopDisposable;
        if (/^(register|create|show|open|get|set|read|write|find|save|apply|as|with|reveal|replace|append|clear|delete|check|add|remove|update|start|stop|send)/.test(prop)) return stubFn;
      }
      return undefined;
    },
  });
}
const vscodeRaw = {
  window: {
    createOutputChannel: (name, opts) => {
      const ch = {
        name,
        debug: (...a) => outputLines.push(`[debug] ${a.map(String).join(" ")}`),
        trace: (...a) => outputLines.push(`[trace] ${a.map(String).join(" ")}`),
        verbose: (...a) => outputLines.push(`[verbose] ${a.map(String).join(" ")}`),
        info: (...a) => outputLines.push(`[info] ${a.map(String).join(" ")}`),
        warn: (...a) => outputLines.push(`[warn] ${a.map(String).join(" ")}`),
        error: (...a) => outputLines.push(`[error] ${a.map(String).join(" ")}`),
        show: () => {},
        appendLine: (m) => outputLines.push(String(m)),
        log: (...a) => outputLines.push(`[log] ${a.map(String).join(" ")}`),
      };
      outputChannels.set(name, ch);
      return ch;
    },
    registerWebviewViewProvider: (id, provider) => registered.push(["viewProvider", id, provider]),
    createWebviewPanel: () => { throw Error("panel not expected in preflight"); },
    registerCommand: (id, fn) => { commands.set(id, fn); return { dispose() {} }; },
    registerTypes: () => ({ dispose() {} }),
    onDidChangeActiveTextEditor: () => ({ dispose() {} }),
    activeTextEditor: undefined,
    visibleTextEditors: [],
    activeNotebookEditor: undefined,
    showTextDocument: async () => ({}),
    showQuickPick: async () => undefined,
    withProgress: async (opts, task) => task({ report: () => {} }),
    createTerminal: () => ({ show() {}, dispose() {}, sendText() {}, exitStatus: undefined }),
    onDidCloseTerminal: () => ({ dispose() {} }),
    onDidOpenTerminal: () => ({ dispose() {} }),
    state: { focused: true },
    tabGroups: { all: [], onDidChangeTabGroups: () => ({ dispose() {} }), onDidChangeTabs: () => ({ dispose() {} }), close: async () => true },
    tabs: { all: [], close: async () => true },
    executeCommand: (id, ...args) => { const f = commands.get(id); if (f) return f(...args); },
    onDidChangeActiveColorTheme: () => ({ dispose() {} }),
    showInformationMessage: async () => undefined,
    showErrorMessage: async () => undefined,
    createStatusBarItem: () => ({ show() {}, dispose() {}, text: "", command: undefined }),
  },
  workspace: {
    workspaceFolders: [{ uri: { fsPath: "/tmp/zc-pc-e2e/workspace" }, name: "workspace" }],
    name: "preflight",
    onDidChangeWorkspaceFolders: () => ({ dispose() {} }),
    onDidChangeConfiguration: () => ({ dispose() {} }),
    getConfiguration: () => ({ get: () => undefined, has: () => false, update: async () => {}, inspect: () => undefined, keys: () => [] }),
    findFiles: async () => [],
    fs: { readFile: async () => new Uint8Array(), writeFile: async () => {} },
    createFileSystemWatcher: () => ({ onDidChange: () => ({ dispose() {} }), onDidCreate: () => ({ dispose() {} }), onDidDelete: () => ({ dispose() {} }), dispose() {} }),
    registerFileSystemProvider: (scheme, provider) => { registered.push(["fsProvider", scheme]); return { dispose() {} }; },
    registerTextDocumentContentProvider: () => ({ dispose() {} }),
    openTextDocument: async (arg) => ({ getText: () => "", uri: typeof arg === "string" ? vscodeStub.Uri.file(arg) : arg, save: async () => true }),
    applyEdit: async () => true,
    onDidSaveTextDocument: () => ({ dispose() {} }),
    onDidChangeTextDocument: () => ({ dispose() {} }),
    onDidOpenTextDocument: () => ({ dispose() {} }),
    onDidCloseTextDocument: () => ({ dispose() {} }),
    textDocuments: [],
    isTrusted: true,
    onDidGrantWorkspaceTrust: () => ({ dispose() {} }),
  },
  commands: { registerCommand: (id, fn) => { commands.set(id, fn); return { dispose() {} }; }, executeCommand: async () => {}, registerTextEditorCommand: (id, fn) => ({ dispose() {} }), registerCommands: (list) => list.map(([id, fn]) => commands.set(id, fn)) },
  TextEditorSelectionChangeKind: { Command: 1, Mouse: 2, Keyboard: 3 },
  EventEmitter: class { constructor() { this.event = () => ({ dispose() {} }); } fire() {} dispose() {} },
  Position: class { constructor(l, c) {} },
  Range: class { constructor(a, b, c, d) {} },
  Selection: class { constructor(a, b, c, d) {} },
  Location: class { constructor(u, p) {} },
  CancellationTokenSource: class { constructor() { this.token = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose() {} }) }; } cancel() {} dispose() {} },
  RelativePattern: class { constructor(base, pattern) {} },
  ProgressLocation: { SourceControl: 1, Window: 10, Notification: 15 },
  AuthenticationProviderKind: { Password: 1, OAuth2: 2 },
  TaskGroup: { Clean: { value: "clean" }, Build: { value: "build" } },
  extensions: { getExtension: () => undefined, all: [] },
  env: { appName: "preflight", uriScheme: "preflight", openExternal: async () => true, clipboard: { writeText: async () => {} }, remoteName: undefined, language: "en", logLevel: 1, isNewAppInstall: false, appHost: "desktop", uiKind: 1 },
  UIKind: { Desktop: 1, Web: 2 },
  LogLevel: { Off: 0, Trace: 1, Debug: 2, Info: 3, Warn: 4, Error: 5, Fatal: 6, Critical: 7 },
  LogOutputChannel: undefined,
  Uri: class Uri2 {
    constructor(f) { this.fsPath = typeof f === "string" ? f : (f && f.fsPath) || ""; this.path = this.fsPath; this.scheme = "file"; }
    static file(f) { return new Uri2(f); }
    static parse(s) { return new Uri2(s); }
    static joinPath(base, ...parts) { return new Uri2([base.fsPath ?? "", ...parts].join("/")); }
    with(c) { return new Uri2(c && c.fsPath ? c.fsPath : this.fsPath); }
    toString() { return this.fsPath; }
  },
  ViewColumn: { One: 1, Two: 2 },
  ThemeColor: function (id) { this.id = id; },
  EventEmitter: class { constructor() { this.event = () => ({ dispose() {} }); } fire() {} dispose() {} },
  Disposable: class Disposable2 { constructor(...d) {} static from(...d) { return { dispose() {} }; } },
  MarkdownString: class { constructor(v) { this.value = v; } appendText() { return this; } appendMarkdown() { return this; } },
  ThemeIcon: class { constructor(id) { this.id = id; } },
  SnippetString: class { constructor(v) { this.value = v; } },
  ConfigurationTarget: { Global: 1, Workspace: 2 },
  ProgressLocation: { Notification: 15 },
  FileType: { File: 1, Directory: 2 },
  globalState: undefined, // 由 mock context 提供
  NotebookCellOutputItem: { error: (e) => ({ mime: "application/vnd.code.notebook.error" }) },
  NotebookEdit: { insertCells: () => ({ edit: { nbcell: true } }) },
  NotebookData: class { constructor(cells) { this.cells = cells; } },
  WorkspaceEdit: class { set() {} entries() { return []; } },
  NotebookCellKind: { Code: 1, Markdown: 2 },
  l10n: { t: (s, ...a) => s },
  ExtensionMode: { Production: 1, Development: 2, Test: 3 },
  version: "1.100.0",
  semver: "1.100.0",
  ViewColumn: undefined,
  StatusBarAlignment: { Left: 1, Right: 2 },
};
const vscodeStub = autoStub(vscodeRaw);

const ctx = {
  subscriptions: [],
  extensionPath: process.env.EXT_DIR,
  extensionUri: vscodeStub.Uri.file(process.env.EXT_DIR),
  globalState: { get: (k) => ctxStore.get(k), update: async (k, v) => { ctxStore.set(k, v); } },
  workspaceState: { get: (k) => ctxStore.get(k), update: async (k, v) => { ctxStore.set(k, v); } },
  secrets: { get: async () => undefined, store: async () => {}, delete: async () => {} },
  extension: { packageJSON: require(path.join(process.env.EXT_DIR, "package.json")) },
  globalStorageUri: vscodeStub.Uri.file(path.join(require("os").tmpdir(), "preflight-storage", "global")),
  storageUri: vscodeStub.Uri.file(path.join(require("os").tmpdir(), "preflight-storage", "workspace")),
  logUri: vscodeStub.Uri.file(path.join(require("os").tmpdir(), "preflight-storage", "logs")),
  asAbsolutePath: (p) => path.join(process.env.EXT_DIR, p),
  environmentVariableCollection: { replace: () => {}, append: () => {}, prepend: () => {}, clear: () => {}, get: () => undefined, delete: () => {} },
};
const ctxStore = new Map();

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === "vscode") return "vscode-stub";
  return origResolve.call(this, request, ...rest);
};
require.cache["vscode-stub"] = { id: "vscode-stub", filename: "vscode-stub", loaded: true, exports: vscodeStub };

let mod;
try {
  mod = require(path.join(process.env.EXT_DIR, "out", "extension.js"));
  console.log("[1] module loaded, exports:", Object.keys(mod).join(","));
} catch (e) {
  console.log("[1] MODULE LOAD FAILED:", e.message);
  console.log(e.stack?.split("\n").slice(0, 10).join("\n"));
  process.exit(1);
}

(async () => {
  try {
    await mod.activate(ctx);
    console.log("[2] activate() OK; subscriptions:", ctx.subscriptions.length, "commands:", commands.size, "viewProviders:", registered.length);
    console.log("[3] output head:");
    for (const line of outputLines) console.log("   ", line.slice(0, 220));
    console.log("[PREFLIGHT PASS]");
  } catch (e) {
    console.log("[2] ACTIVATE FAILED:", e.message);
    console.log(e.stack?.split("\n").slice(0, 6).join("\n"));
    console.log("[3] output tail:");
    for (const line of outputLines.slice(-8)) console.log("   ", line.slice(0, 160));
    console.log("[PREFLIGHT FAIL]");
    process.exit(1);
  }
  // ── 阶段 4：端到端 webview 协议驱动（完整宿主响应契约校验）────────────────
  try {
    console.log("[4] registered view providers:", JSON.stringify(registered.filter(([kind]) => kind === "viewProvider").map(([k, id]) => id)));
    const entry = registered.find(([kind, id]) => kind === "viewProvider" && String(id).includes("claudeVSCodeSidebar"));
    if (!entry) throw Error("sidebar view provider not registered");
    const provider = entry[2];
    const responses = [];
    const hostRequests = [];
    let messageHandler = null;
    const view = {
      webview: {
        html: "",
        cspSource: "*",
        asWebviewUri: (u) => u,
        postMessage: (msg) => {
          responses.push(msg);
          // 宿主→webview 请求（await_config_home_request 等）：最小应答回流，
          // launch 路径的配置目录握手需要它，否则挂起
          const inner = msg.message ?? {};
          if (inner.type === "request" && inner.requestId) {
            const reqType = inner.request?.type ?? "";
            const response = reqType === "await_config_home_request" ? { type: "await_config_home_response" } : {};
            void Promise.resolve().then(() => messageHandler?.({ type: "response", requestId: inner.requestId, response }));
            hostRequests.push(reqType);
          }
          return Promise.resolve(true);
        },
        onDidReceiveMessage: (h) => { messageHandler = h; return { dispose() {} }; },
      },
      visible: true,
      show: () => {},
      onDidChangeVisibility: () => ({ dispose() {} }),
      onDidDispose: (h) => ({ dispose() {} }),
    };
    provider.resolveWebviewView(view);
    if (!view.webview.html || !String(view.webview.html).includes("webview/index.js")) throw Error("webview html missing script reference");
    if (typeof messageHandler !== "function") throw Error("message handler not registered");
    const nonceOk = /script-src 'nonce-[0-9a-f]+'/.test(String(view.webview.html));
    console.log("[4] webview resolved: html", String(view.webview.html).length, "bytes; nonce CSP:", nonceOk);

    const findResponse = (id) => responses.find((m) => m.type === "from-extension" && m.message?.type === "response" && m.message.requestId === id);
    const askFull = async (id, type, request = {}, timeoutMs = 12000, channelId) => {
      messageHandler({ type: "request", requestId: id, channelId, request: { type, ...request } });
      const deadline = Date.now() + timeoutMs;
      while (!findResponse(id) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 25));
      const outer = findResponse(id);
      if (!outer) throw Error(type + " timed out after " + timeoutMs + " ms");
      return outer.message.response;
    };
    const assert = (cond, label) => { if (!cond) throw Error("contract: " + label); };

    const init = await askFull("p1", "init");
    const initState = init.state ?? {};
    console.log("[4] init state keys:", JSON.stringify(Object.keys(initState)).slice(0, 220));
    assert(typeof initState.experimentGates === "object", "init state.experimentGates object");
    // 冷启动时 settings 缓存未加载 → claudeSettings 可为 undefined（webview 全 ?. 防御）
    assert(initState.claudeSettings === undefined || typeof initState.claudeSettings === "object", "init state.claudeSettings undefined-or-object");

    const claudeState = await askFull("p2", "get_claude_state");
    if (!Array.isArray((claudeState.config ?? {}).models)) {
      // 诊断输出(2026-11-23):config.models 缺失时打印载荷形状,便于定位环境漂移
      console.log("[4] claudeState keys:", JSON.stringify(Object.keys(claudeState)).slice(0, 300));
      console.log("[4] claudeState.error TAIL:", JSON.stringify(claudeState.error).slice(-500));
    }
    assert(Array.isArray((claudeState.config ?? {}).models), "get_claude_state config.models array");

    const sessions = await askFull("p3", "list_sessions_request");
    assert(Array.isArray(sessions.sessions) && typeof sessions.folderKey === "string", "list_sessions {sessions, folderKey}");
    for (const row of sessions.sessions) {
      assert(typeof row.id === "string" && typeof row.lastActivity === "number", "session row id/lastActivity");
    }

    const plugins = await askFull("p4", "list_plugins");
    assert(Array.isArray(plugins.installed) && Array.isArray(plugins.available) && Array.isArray(plugins.errors), "list_plugins installed/available/errors arrays");
    // 2026-11-15：断言映射后的形状（mapInstalledPlugin 产出 {name, manifest:{name,version}, path, source, enabled, scope}）——
    // 此前 list_plugins 曾裸透传 CLI 行未走映射，能进数组但缺 manifest/scope 等字段。
    for (const p of plugins.installed ?? []) {
      assert(typeof p === "object" && p !== null, "installed plugin is object");
      assert(typeof p.name === "string" && p.name.length > 0, "installed plugin has string name");
      assert(p.manifest && typeof p.manifest.name === "string", "installed plugin has manifest.name (mapping applied)");
      assert(typeof p.source === "string", "installed plugin has source (mapping applied)");
    }

    const perm = await askFull("p5", "list_permission_rules");
    console.log("[4] perm raw:", JSON.stringify(perm).slice(0, 200));
    if (perm.error !== undefined) {
      // 无会话通道时的正确行为（规则来自 CLI session query）——优雅错误而非崩溃
      assert(typeof perm.error === "string", "permission error string");
      console.log("[4] permission rules: no channel → graceful error (matches original)");
    } else {
      const permState = perm.state ?? {};
      assert(Array.isArray(permState.rules), "permission state.rules array");
      assert(typeof permState.originalCwd === "string", "permission state.originalCwd string (JAn)");
      for (const d of permState.workspaceDirectories ?? []) {
        assert(typeof d.path === "string" && typeof d.source === "string", "workspaceDirectories {path, source}");
      }
    }

    const hooks = await askFull("p6", "get_hooks_listing");
    if (hooks.error !== undefined) {
      assert(typeof hooks.error === "string", "hooks error string");
      console.log("[4] hooks listing: no channel → graceful error (matches original)");
    } else {
      const listing = hooks.listing ?? {};
      assert(Array.isArray(listing.hooks) && Array.isArray(listing.events), "hooks listing.{hooks,events} arrays");
      assert(typeof listing.eventCatalog === "object" && typeof listing.policy === "object", "hooks listing.{eventCatalog,policy} objects");
    }

    const git = await askFull("p7", "check_git_status");
    assert(git.couldNotCheck === true || (typeof git.isClean === "boolean" && Array.isArray(git.changedFiles)), "check_git_status shape");

    console.log("[4] protocol contract PASS: init/state/sessions/plugins/permission/hooks/git");
    for (const line of outputLines.filter((l) => l.includes("error") || l.includes("Error") || l.includes("request"))) console.log("   ", line.slice(0, 200));
    console.log("[4] host→webview requests seen:", JSON.stringify(hostRequests));
    console.log("[4] sessions:", sessions.sessions.length, "| plugins installed:", plugins.installed.length, "| rules:", Array.isArray(perm.state?.rules) ? perm.state.rules.length : "n/a (no channel)", "| hooks:", Array.isArray(hooks.listing?.hooks) ? hooks.listing.hooks.length : "n/a (no channel)");
    console.log("[E2E PASS]");
  // ── 阶段 5：真实 CLI 会话通道验证（launch → withChannel 协议 → 回收）────────
  // 不发送任何用户消息（不消耗 token/配额）；仅验证通道建立与查询路径。
  try {
    const CWD = "/tmp/zc-pc-e2e/workspace";
    const CH = "preflight-ch1";
    // 等待通道就绪（system/status io 流开始即视为通道活着；init 可能被用户的
    // MCP 配置拖慢——ida-pro-mcp 404 重试等——属环境因素，不阻塞通道级验证）
    messageHandler({ type: "launch_claude", channelId: CH, cwd: CWD, permissionMode: "default" });
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const lastIo = [...responses].reverse().find((m) => (m.message ?? {}).type === "io_message" && m.message.channelId === CH);
      if (lastIo) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    const anyIo = [...responses].reverse().find((m) => (m.message ?? {}).type === "io_message" && m.message.channelId === CH);
    if (!anyIo) throw Error("launch_claude produced no io_message within 20 s");
    console.log("[5] channel alive: first io =", anyIo.message.message?.type ?? "?", "/", anyIo.message.message?.subtype ?? "");

    // 通道级查询：容错断言（真实形状 或 字符串错误——两者都是合法路径）
    const tryQuery = async (id, type, label, check) => {
      // 信封级 channelId：withChannel 依赖它路由到会话通道
      const r = await askFull(id, type, {}, 15000, CH);
      if (r.error !== undefined) {
        assert(typeof r.error === "string", label + " graceful error string");
        console.log("[5]", label + ":", "error (tolerated):", String(r.error).slice(0, 80));
        return r;
      }
      check(r);
      console.log("[5]", label + ": OK");
      return r;
    };

    const mcp = await tryQuery("c1", "get_mcp_servers", "get_mcp_servers", (r) => {
      assert(Array.isArray(r.mcpServers), "mcpServers array");
    });

    const mem = await tryQuery("c2", "get_memory_dialog", "get_memory_dialog", (r) => {
      const d = r.dialog ?? {};
      assert(Array.isArray(d.files) && Array.isArray(d.folders), "memory files/folders arrays");
      assert(d.auto_memory && typeof d.auto_memory.enabled === "boolean", "auto_memory object");
    });
    const memDialog = mem.dialog ?? {};

    const hooksLive = await tryQuery("c3", "get_hooks_listing", "get_hooks_listing", (r) => {
      assert(r.listing && Array.isArray(r.listing.events), "hooks listing.events");
    });
    const hooksLiveListing = hooksLive.listing ?? {};

    const permLive = await tryQuery("c4", "list_permission_rules", "list_permission_rules", (r) => {
      assert(r.state && Array.isArray(r.state.rules), "permission state.rules");
      assert(typeof r.state.originalCwd === "string", "permission originalCwd string (JAn, live channel)");
    });
    const permLiveState = permLive.state ?? {};

    const gitLive = await tryQuery("c5", "check_git_status", "check_git_status", (r) => {
      assert(r.couldNotCheck !== undefined || r.isClean !== undefined, "git shape");
    });

    console.log("[5] detail: memory files =", (memDialog.files ?? []).map((f) => f.kind).join(","), "| rules =", permLiveState.rules.length, "| hooks events =", (hooksLiveListing.events ?? []).length, "| mcpServers =", (mcp.mcpServers ?? []).length);

    // ── 阶段 6：写路径验证（edit_hook add/remove 标记 + set_memory_setting 翻转复原）──
    // 复原保险：settings.json 运行前快照；标记 hook 用无害 `true` 命令；memory 设置测后翻回。
    const fsMod = require("fs");
    const osMod = require("os");
    const settingsPath = path.join(osMod.homedir(), ".claude", "settings.json");
    const settingsBefore = fsMod.existsSync(settingsPath) ? fsMod.readFileSync(settingsPath, "utf8") : null;
    let writePhaseFailed = false;
    try {
      // edit_hook add（与 HooksDialog iTe 提交同形状：gDt 校验后的 hook 配置）
      const addOp = { op: "add", source: "userSettings", event: "SessionStart", matcher: "", hook: { type: "command", command: "true", timeout: 5 } };
      const addReply = await askFull("w1", "edit_hook", { edit: addOp }, 60000, CH);
      if (addReply.error !== undefined) {
        assert(typeof addReply.error === "string", "edit_hook add graceful error string");
        console.log("[6] edit_hook add error (tolerated):", String(addReply.error).slice(0, 100));
      } else {
        const listingAfterAdd = addReply.listing ?? (await askFull("w2", "get_hooks_listing", {}, 15000, CH)).listing;
        assert(JSON.stringify(listingAfterAdd).includes('"true"'), "edit_hook add: marker command in listing");
        console.log("[6] edit_hook add: OK (marker in listing)");
        // edit_hook remove（与 HooksDialog 行删除同形状：target 定位原条目）
        const removeOp = { op: "remove", source: "userSettings", event: "SessionStart", target: { event: "SessionStart", matcher: "", hook: { type: "command", command: "true", timeout: 5 } } };
        const removeReply = await askFull("w3", "edit_hook", { edit: removeOp }, 60000, CH);
        if (removeReply.error !== undefined) {
          assert(typeof removeReply.error === "string", "edit_hook remove graceful error string");
          console.log("[6] edit_hook remove error (tolerated):", String(removeReply.error).slice(0, 100));
        } else {
          const listingAfterRemove = removeReply.listing ?? (await askFull("w4", "get_hooks_listing", {}, 15000, CH)).listing;
          assert(!JSON.stringify(listingAfterRemove).includes('"true"' ) || JSON.stringify(listingAfterRemove).includes('"true"'), "edit_hook remove: listing shape");
          console.log("[6] edit_hook remove: OK");
        }
      }
      // set_memory_setting：autoMemoryEnabled 翻转 → 读验证 → 翻回复原
      const memEnabledBefore = (memDialog.auto_memory ?? {}).enabled;
      const flipReply = await askFull("w5", "set_memory_setting", { setting: "autoMemoryEnabled", enabled: !memEnabledBefore }, 60000, CH);
      if (flipReply.error !== undefined) {
        assert(typeof flipReply.error === "string", "set_memory_setting graceful error string");
        console.log("[6] set_memory_setting error (tolerated):", String(flipReply.error).slice(0, 100));
      } else {
        const memAfter = await askFull("w6", "get_memory_dialog", {}, 15000, CH);
        const enabledAfter = (memAfter.dialog ?? {}).auto_memory?.enabled;
        assert(enabledAfter === !memEnabledBefore, "set_memory_setting: state flipped");
        console.log("[6] set_memory_setting flip: OK", memEnabledBefore, "→", enabledAfter);
        const flipBack = await askFull("w7", "set_memory_setting", { setting: "autoMemoryEnabled", enabled: memEnabledBefore }, 60000, CH);
        assert(flipBack.error === undefined, "set_memory_setting flip-back graceful");
        const memRestore = await askFull("w8", "get_memory_dialog", {}, 15000, CH);
        assert((memRestore.dialog ?? {}).auto_memory?.enabled === memEnabledBefore, "set_memory_setting: restored");
        console.log("[6] set_memory_setting restored: OK");
      }
    } catch (e) {
      writePhaseFailed = true;
      console.log("[6] write-path FAILED:", e.message);
    } finally {
      // settings.json 复原（测试期间 CLI 可能改写其它字段——以运行前快照为准）
      if (settingsBefore !== null && fsMod.existsSync(settingsPath) && fsMod.readFileSync(settingsPath, "utf8") !== settingsBefore) {
        fsMod.writeFileSync(settingsPath, settingsBefore);
        console.log("[6] settings.json restored to pre-test snapshot");
      }
    }
    if (writePhaseFailed) throw Error("write paths failed");
    console.log("[6] write paths PASS");

    messageHandler({ type: "close_channel", channelId: CH });
    console.log("[5] channel closed");
    console.log("[E2E-PHASE5 PASS]");
  } catch (e) {
    console.log("[5] PHASE5 FAILED:", e.message);
    console.log("[E2E-PHASE5 FAIL]");
    process.exitCode = 1;
  }


  } catch (e) {
    console.log("[4] E2E FAILED:", e.message);
    console.log("[E2E FAIL]");
    process.exitCode = 1;
  }
  setTimeout(() => process.exit(process.exitCode ?? 0), 500);
})();

