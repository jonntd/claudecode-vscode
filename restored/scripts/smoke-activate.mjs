/**
 * smoke-activate —— 还原扩展的运行时烟雾测试（无 GUI，mock vscode 模块）。
 *
 * 用法：node scripts/smoke-activate.mjs [--verbose]
 *
 * 阶段：
 *   1. activate 全链（configureActivationDeps → extension.activate）——验证装配层
 *      35+ 依赖工厂、ExtensionState/PanelController/通道工厂构造无崩溃。
 *   2. resolveWebviewView（sidebar provider）→ 发送 init 请求 → 期待 response 帧。
 *   3. launch_claude → 真实 claude CLI spawn（PATH 回退）→ 等待第一条 CLI 流帧
 *      （system/init 等 io_message）→ close_channel 清理。
 *
 * 断言失败即 process.exit(1)。临时目录（CLAUDE_CONFIG_DIR/globalStorage）用后即删。
 */
import { createRequire } from "node:module";
import Module from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const VERBOSE = process.argv.includes("--verbose");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outPath = path.join(root, "out", "extension.js");
if (!fs.existsSync(outPath)) {
  console.error(`[smoke] 缺少 ${outPath}，先运行 npm run compile`);
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* mock vscode 模块                                                      */
/* ------------------------------------------------------------------ */

const logs = [];
const contextKeys = new Set();
const registeredCommands = new Map();
const viewProviders = new Map();
const panelSerializers = [];

function disposable() {
  let disposed = false;
  return { dispose: () => { disposed = true; }, get isDisposed() { return disposed; } };
}

class MockEventEmitter {
  #listeners = new Set();
  event = (listener) => {
    this.#listeners.add(listener);
    return { dispose: () => this.#listeners.delete(listener) };
  };
  fire(data) {
    for (const listener of [...this.#listeners]) {
      try { listener(data); } catch (error) { logs.push(`[event-listener-error] ${error}`); }
    }
  }
  dispose() { this.#listeners.clear(); }
}

class MockDisposable {
  constructor(callOnDispose) { this.callOnDispose = callOnDispose; }
  dispose() { if (this.callOnDispose) this.callOnDispose(); }
  static from(...items) { return new MockDisposable(() => items.forEach((item) => item?.dispose?.())); }
}

function makeEmitterEvent() {
  const emitter = new MockEventEmitter();
  return emitter.event;
}

function makeLogChannel(name) {
  const write = (level, args) => {
    const line = `[${name}/${level}] ${args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ")}`;
    logs.push(line);
    if (VERBOSE) console.log(line);
  };
  return {
    name,
    info: (...args) => write("info", args),
    warn: (...args) => write("warn", args),
    error: (...args) => write("error", args),
    debug: (...args) => write("debug", args),
    trace: (...args) => write("trace", args),
    append: (value) => logs.push(String(value)),
    appendLine: (value) => logs.push(String(value)),
    replace: () => {},
    clear: () => {},
    show: () => {},
    hide: () => {},
    dispose: () => {},
    onDidChangeLogLevel: makeEmitterEvent(),
    logLevel: 4,
  };
}

function makeMemento(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get: (key, fallback) => (store.has(key) ? store.get(key) : fallback),
    update: async (key, value) => { store.set(key, value); },
    keys: () => [...store.keys()],
    setKeysForSync: () => {},
  };
}

const configValues = new Map([
  ["claudeCode.respectGitIgnore", true],
  ["claudeCode.autosave", true],
  ["claudeCode.preferredLocation", "panel"],
  ["claudeCode.useTerminal", false],
  ["claudeCode.usePythonEnvironment", false],
  ["claudeCode.attachOpenFile", false],
  ["claudeCode.attachSelection", false],
  ["claudeCode.continueAfterReload", false],
  ["claudeCode.enableReopenClosedSessionShortcut", false],
  ["claudeCode.lockEditorGroups", true],
  ["claudeCode.archiveInactiveSessions", 14],
]);
const otherConfigs = new Map();

const configurationChangeEmitter = new MockEventEmitter();
const workspaceFoldersChangeEmitter = new MockEventEmitter();

function makeConfiguration(section) {
  const keyOf = (key) => (section ? `${section}.${key}` : key);
  return {
    get: (key, fallback) => {
      if (keyOf(key) === "search.useIgnoreFiles") return false;
      const value = configValues.get(keyOf(key));
      if (value !== undefined) return value;
      const other = otherConfigs.get(keyOf(key));
      return other !== undefined ? other : fallback;
    },
    has: (key) => configValues.has(keyOf(key)) || otherConfigs.has(keyOf(key)),
    inspect: () => undefined,
    update: async () => {},
  };
}

class MockUri {
  constructor(fsPath, scheme = "file") {
    this.scheme = scheme;
    this.fsPath = fsPath;
    this.path = fsPath;
    this.authority = "";
    this.query = "";
    this.fragment = "";
  }
  with(change) { return new MockUri(change.fsPath ?? this.fsPath, change.scheme ?? this.scheme); }
  toString() { return this.fsPath; }
  toJSON() { return { scheme: this.scheme, fsPath: this.fsPath }; }
  static file(fsPath) { return new MockUri(fsPath); }
  static parse(value) { return new MockUri(value.replace(/^file:\/\//, "")); }
  static joinPath(base, ...parts) { return new MockUri(path.join(base.fsPath, ...parts)); }
}

function makeWebview(capture) {
  const receiveEmitter = new MockEventEmitter();
  return {
    onDidReceiveMessage: receiveEmitter.event,
    __emit: (message) => receiveEmitter.fire(message),
    postMessage: async (message) => { capture.push(message); if (VERBOSE) console.log(`[postMessage] ${JSON.stringify(message).slice(0, 400)}`); return true; },
    asWebviewUri: (uri) => `vscode-webview-resource://${uri.fsPath}`,
    cspSource: "vscode-webview-resource:",
    options: {},
    html: "",
  };
}

const mockVscode = {
  // 常量/枚举
  Disposable: MockDisposable,
  EventEmitter: MockEventEmitter,
  Uri: MockUri,
  ExtensionMode: { Production: 1, Development: 2, Test: 3 },
  ViewColumn: { Active: 1, Beside: 2, One: 1, Two: 2, Three: 3 },
  ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
  FileType: { Unknown: 0, File: 1, Directory: 2, SymbolicLink: 64 },
  ProgressLocation: { SourceControl: 1, Window: 10, Notification: 15 },
  UIKind: { Desktop: 1, Web: 2 },
  LogLevel: { Off: 1, Trace: 2, Debug: 3, Info: 4, Warning: 5, Error: 6, Critical: 7 },
  StatusBarAlignment: { Left: 1, Right: 2 },
  ThemeIcon: class { constructor(id) { this.id = id; } },
  ThemeColor: class { constructor(id) { this.id = id; } },
  MarkdownString: class { constructor(value) { this.value = value; } },
  CancellationError: class extends Error { constructor() { super("canceled"); this.name = "Canceled"; } },
  CancellationTokenSource: class {
    constructor() {
      const emitter = new MockEventEmitter();
      this.token = { isCancellationRequested: false, onCancellationRequested: emitter.event };
      this.cancel = () => { this.token.isCancellationRequested = true; emitter.fire(this.token); };
      this.dispose = () => emitter.dispose();
    }
  },
  RelativePattern: class { constructor(base, pattern) { this.base = base; this.pattern = pattern; } },
  NotebookCellOutputItem: class {
    static error(error) { return { mime: "application/vnd.code.notebook.error", data: new Uint8Array(), error }; }
    static text(value) { return { mime: "text/plain", data: new TextEncoder().encode(String(value)) }; }
    static json(value) { return { mime: "application/json", data: new TextEncoder().encode(JSON.stringify(value)) }; }
    static stdout(value) { return { mime: "application/vnd.code.notebook.stdout", data: new TextEncoder().encode(String(value)) }; }
    static stderr(value) { return { mime: "application/vnd.code.notebook.stderr", data: new TextEncoder().encode(String(value)) }; }
    constructor(mime, data) { this.mime = mime; this.data = data; }
  },
  NotebookCellKind: { Markup: 1, Code: 2 },
  NotebookData: class { constructor(cells) { this.cells = cells ?? []; this.metadata = {}; } },
  NotebookCellData: class { constructor(kind, value, languageId) { this.kind = kind; this.value = value; this.languageId = languageId; this.outputs = []; this.metadata = {}; } },
  NotebookCellExecutionState: { Idle: 1, Pending: 2, Executing: 3, Succeeded: 4, Failed: 5 },
  NotebookEdit: class {},
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
  Position: class { constructor(line, character) { this.line = line; this.character = character; } },
  Range: class { constructor(startLine, startCharacter, endLine, endCharacter) { this.start = new mockVscode.Position(startLine, startCharacter); this.end = new mockVscode.Position(endLine ?? startLine, endCharacter ?? startCharacter); } },
  Location: class { constructor(uri, range) { this.uri = uri; this.range = range; } },
  Selection: class { constructor(a, b, c, d) { this.anchor = new mockVscode.Position(a, b); this.active = new mockVscode.Position(c ?? a, d ?? b); } },
  TextEdit: class {},
  WorkspaceEdit: class { constructor() { this.edits = []; } },
  SnippetString: class { constructor(value) { this.value = value; } },
  GlobPattern: String,

  // 命名空间
  commands: {
    registerCommand: (id, fn) => { registeredCommands.set(id, fn); return disposable(); },
    registerTextEditorCommand: (id, fn) => { registeredCommands.set(id, fn); return disposable(); },
    executeCommand: async (id, ...args) => {
      if (id === "setContext") { contextKeys.add(args[0]); return; }
      const handler = registeredCommands.get(id);
      if (handler) return handler(...args);
      if (VERBOSE) logs.push(`[executeCommand] ${id} (no handler)`);
    },
    getCommands: async () => [...registeredCommands.keys()],
  },
  window: {
    createOutputChannel: (name) => makeLogChannel(name),
    createStatusBarItem: () => ({
      text: "", tooltip: undefined, command: undefined, name: undefined, alignment: 1, priority: undefined,
      show: () => {}, hide: () => {}, dispose: () => {},
    }),
    registerWebviewViewProvider: (viewId, provider) => { viewProviders.set(viewId, provider); return disposable(); },
    registerWebviewPanelSerializer: (viewId, serializer) => { panelSerializers.push([viewId, serializer]); return disposable(); },
    registerUriHandler: () => disposable(),
    registerTextDocumentContentProvider: () => disposable(),
    registerCustomEditorProvider: () => disposable(),
    registerTreeDataProvider: () => disposable(),
    createTextEditorDecorationType: (options) => ({ key: `deco-${Math.random()}`, options, dispose: () => {} }),
    createWebviewPanel: () => { throw new Error("smoke: createWebviewPanel not expected"); },
    createTerminal: () => { throw new Error("smoke: createTerminal not expected"); },
    showInformationMessage: async () => undefined,
    showWarningMessage: async () => undefined,
    showErrorMessage: async () => undefined,
    showQuickPick: async () => undefined,
    showInputBox: async () => undefined,
    withProgress: async (options, task) => task({ report: () => {} }, new mockVscode.CancellationTokenSource().token),
    openExternal: async () => true,
    activeTextEditor: undefined,
    visibleTextEditors: [],
    onDidChangeActiveTextEditor: makeEmitterEvent(),
    onDidChangeVisibleTextEditors: makeEmitterEvent(),
    onDidChangeTextEditorSelection: makeEmitterEvent(),
    onDidChangeTextEditorVisibleRanges: makeEmitterEvent(),
    onDidChangeWindowState: makeEmitterEvent(),
    onDidChangeActiveColorTheme: makeEmitterEvent(),
    tabGroups: { all: [], activeTab: undefined, onDidChangeTabs: makeEmitterEvent(), onDidChangeTabGroups: makeEmitterEvent(), close: async () => {} },
    state: { focused: true },
  },
  workspace: {
    name: "restored",
    workspaceFolders: [{ uri: MockUri.file(root), name: "restored", index: 0 }],
    isTrusted: true,
    textDocuments: [],
    rootPath: root,
    getConfiguration: (section) => makeConfiguration(section),
    getWorkspaceFolder: (uri) => (uri.fsPath.startsWith(root) ? mockVscode.workspace.workspaceFolders[0] : undefined),
    asRelativePath: (uri) => path.relative(root, uri.fsPath) || uri.fsPath,
    onDidChangeConfiguration: configurationChangeEmitter.event,
    onDidChangeWorkspaceFolders: workspaceFoldersChangeEmitter.event,
    onDidChangeTextDocument: makeEmitterEvent(),
    onDidSaveTextDocument: makeEmitterEvent(),
    onWillSaveTextDocument: makeEmitterEvent(),
    onDidOpenTextDocument: makeEmitterEvent(),
    onDidCloseTextDocument: makeEmitterEvent(),
    onDidGrantWorkspaceTrust: makeEmitterEvent(),
    onDidCreateFiles: makeEmitterEvent(),
    onDidRenameFiles: makeEmitterEvent(),
    onDidDeleteFiles: makeEmitterEvent(),
    registerFileSystemProvider: () => disposable(),
    registerTextDocumentContentProvider: () => disposable(),
    createFileSystemWatcher: () => ({
      onDidChange: () => disposable(),
      onDidCreate: () => disposable(),
      onDidDelete: () => disposable(),
      dispose: () => {},
    }),
    findFiles: async () => [],
    saveAll: async () => true,
    openTextDocument: async () => { throw new Error("smoke: openTextDocument not expected"); },
    fs: {
      readFile: async () => new Uint8Array(),
      writeFile: async () => {},
      stat: async () => ({ type: 1, ctime: 0, mtime: 0, size: 0 }),
      readDirectory: async () => [],
      createDirectory: async () => {},
      delete: async () => {},
      rename: async () => {},
      copy: async () => {},
    },
    applyEdit: async () => true,
  },
  env: {
    appName: "Visual Studio Code",
    appHost: "desktop",
    uriScheme: "vscode",
    language: "en",
    machineId: "smoke-machine-id",
    sessionId: "smoke-session-0001",
    remoteName: undefined,
    isNewAppInstall: false,
    isTelemetryEnabled: false,
    appRoot: "/Applications/Visual Studio Code.app",
    logLevel: 4,
    openExternal: async () => true,
    clipboard: { writeText: async () => {}, readText: async () => "" },
    UIKind: 1,
    onDidChangeTelemetryEnabled: makeEmitterEvent(),
    onDidChangeLogLevel: makeEmitterEvent(),
  },
  version: "1.94.0",
  extensions: {
    all: [{ id: "vscode.smoke-other", packageJSON: { activationEvents: [] } }],
    getExtension: () => undefined,
    onDidChange: makeEmitterEvent(),
  },
  languages: {
    createDiagnosticCollection: () => ({
      name: "smoke", set: () => {}, delete: () => {}, clear: () => {}, dispose: () => {}, forEach: () => {}, get: () => undefined,
    }),
    getDiagnostics: () => [],
    onDidChangeDiagnostics: makeEmitterEvent(),
    registerCodeActionsProvider: () => disposable(),
  },
  comments: {
    createCommentController: () => ({
      createCommentThread: () => ({ dispose: () => {}, comments: [], collapsibleState: 0, canReply: false, label: undefined, contextValue: undefined, options: {} }),
      commentingRangeProvider: undefined,
      dispose: () => {},
    }),
    createCommentControllerAlias: undefined,
  },
  tasks: {
    registerTaskProvider: () => disposable(),
    taskExecutions: [],
    onDidStartTask: makeEmitterEvent(),
    onDidEndTask: makeEmitterEvent(),
    onDidStartTaskProcess: makeEmitterEvent(),
    onDidEndTaskProcess: makeEmitterEvent(),
  },
  authentication: {
    getSession: async () => undefined,
    onDidChangeSessions: makeEmitterEvent(),
  },
  debug: { registerDebugConfigurationProvider: () => disposable(), onDidStartDebugSession: makeEmitterEvent() },
  l10n: { t: (value) => value, bundle: undefined },
};

/* ------------------------------------------------------------------ */
/* mock ExtensionContext                                                  */
/* ------------------------------------------------------------------ */

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "claude-smoke-"));
for (const dir of ["globalStorage", "workspaceStorage", "storage", "logs"]) fs.mkdirSync(path.join(tmpRoot, dir), { recursive: true });

const mockContext = {
  extensionMode: 1,
  extensionUri: MockUri.file(root),
  extensionPath: root,
  storageUri: MockUri.file(path.join(tmpRoot, "storage")),
  globalStorageUri: MockUri.file(path.join(tmpRoot, "globalStorage")),
  workspaceStorageUri: MockUri.file(path.join(tmpRoot, "workspaceStorage")),
  storagePath: path.join(tmpRoot, "storage"),
  globalStoragePath: path.join(tmpRoot, "globalStorage"),
  workspaceStoragePath: path.join(tmpRoot, "workspaceStorage"),
  logUri: MockUri.file(path.join(tmpRoot, "logs")),
  logPath: path.join(tmpRoot, "logs"),
  globalState: makeMemento(),
  workspaceState: makeMemento(),
  secrets: { get: async () => undefined, store: async () => {}, delete: async () => {} },
  subscriptions: [],
  extension: { id: "claude-restored.claude-code-restored", packageJSON: { activationEvents: ["onStartupFinished"] } },
  asAbsolutePath: (relative) => path.join(root, relative),
  environmentVariableCollection: {
    replace: () => {}, append: () => {}, prepend: () => {}, get: () => undefined, forEach: () => {}, clear: () => {}, delete: () => {},
  },
  extensionRuntime: undefined,
};

/* ------------------------------------------------------------------ */
/* 拦截 vscode 模块解析                                                     */
/* ------------------------------------------------------------------ */

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "vscode") return mockVscode;
  return originalLoad.apply(this, arguments);
};

/* ------------------------------------------------------------------ */
/* 断言与等待工具                                                          */
/* ------------------------------------------------------------------ */

function assert(condition, label) {
  if (!condition) {
    console.error(`\n❌ [smoke] ${label}`);
    if (!VERBOSE) for (const line of logs.slice(-40)) console.error(`  ${line}`);
    process.exitCode = 1;
    throw new Error(label);
  }
  console.log(`✅ [smoke] ${label}`);
}

async function waitFor(predicate, label, timeoutMs = 30000) {
  const started = Date.now();
  for (;;) {
    const value = predicate();
    if (value) return value;
    if (Date.now() - started > timeoutMs) {
      console.error(`\n❌ [smoke] 等待超时: ${label}`);
      if (!VERBOSE) for (const line of logs.slice(-40)) console.error(`  ${line}`);
      process.exitCode = 1;
      throw new Error(`timeout: ${label}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/* ------------------------------------------------------------------ */
/* 主流程                                                                 */
/* ------------------------------------------------------------------ */

const require2 = createRequire(import.meta.url);
const extension = require2(outPath);

// 阶段 1：activate 全链
console.log("=== 阶段 1：activate 全链 ===");
process.env.CLAUDE_CONFIG_DIR = tmpRoot;
try {
  extension.activate(mockContext);
} catch (error) {
  console.error("❌ [smoke] activate 抛出：", error);
  if (!VERBOSE) for (const line of logs.slice(-40)) console.error(`  ${line}`);
  process.exit(1);
}
assert(mockContext.subscriptions.length > 10, `activate 完成，注册 ${mockContext.subscriptions.length} 个 subscription`);
assert(contextKeys.has("claude-code:doesNotSupportSecondarySidebar") || contextKeys.has("claude-vscode.sessionsListEnabled"),
  `context 键已写入（${contextKeys.size} 个）`);
assert(registeredCommands.size >= 20, `命令注册 ${registeredCommands.size} 个（含 claude-vscode.editor.open=${registeredCommands.has("claude-vscode.editor.open")}）`);
assert(viewProviders.has("claudeVSCodeSidebar") && viewProviders.has("claudeVSCodeSidebarSecondary"),
  `webview view provider 已注册：${[...viewProviders.keys()].join(", ")}`);
assert(panelSerializers.length === 1, "面板 serializer 已注册");

// 阶段 2：resolveWebviewView + init 握手
console.log("=== 阶段 2：resolveWebviewView + init 握手 ===");
const frames = [];
const sidebarProvider = viewProviders.get("claudeVSCodeSidebar");
assert(typeof sidebarProvider?.resolveWebviewView === "function", "sidebar provider 暴露 resolveWebviewView");
const webview = makeWebview(frames);
const webviewView = {
  webview,
  show: () => {},
  visible: true,
  onDidDispose: makeEmitterEvent(),
  onDidChangeVisibility: makeEmitterEvent(),
};
const resolveContext = { state: undefined };
const token = new mockVscode.CancellationTokenSource().token;
Promise.resolve(sidebarProvider.resolveWebviewView(webviewView, resolveContext, token)).catch((error) => {
  console.error("❌ [smoke] resolveWebviewView 抛出：", error);
  if (!VERBOSE) for (const line of logs.slice(-40)) console.error(`  ${line}`);
  process.exit(1);
});
await waitFor(() => frames.some((frame) => frame?.type === "from-extension"), "webview HTML/首帧就绪", 15000);
webview.__emit({ type: "request", requestId: "smoke-init-1", request: { type: "init" } });
const initResponse = await waitFor(
  () => frames.find((frame) => frame?.type === "from-extension" && frame?.message?.type === "response" && frame?.message?.requestId === "smoke-init-1"),
  "init 请求的 response 帧",
  15000,
);
assert(initResponse !== undefined, "init 握手返回 response 帧");
assert(initResponse.message?.response !== undefined && initResponse.message?.response?.type !== "error",
  `init response 内容有效（type=${initResponse.message?.response?.type}）`);

// 阶段 3：launch_claude → 真实 CLI spawn
console.log("=== 阶段 3：launch_claude → 真实 CLI spawn ===");
const claudeOnPath = spawnSync("claude", ["--version"], { encoding: "utf8" });
if (claudeOnPath.status !== 0) {
  console.log("ℹ [smoke] PATH 上无 claude CLI，跳过阶段 3");
} else {
  console.log(`ℹ [smoke] 使用 PATH 上的 CLI：${String(claudeOnPath.stdout).trim()}`);
  webview.__emit({ type: "launch_claude", channelId: "smoke-channel-1", cwd: root });
  const streamFrame = await waitFor(
    () => frames.find((frame) => frame?.type === "from-extension" && frame?.message?.type === "io_message" && frame?.message?.channelId === "smoke-channel-1"),
    "CLI 第一条流帧（io_message）",
    45000,
  );
  const payload = streamFrame?.message?.message ?? {};
  assert(payload.type !== undefined, `CLI 流已建立（首帧 type=${payload.type}${payload.subtype ? `, subtype=${payload.subtype}` : ""}）`);
  const errorFrames = frames.filter((frame) => frame?.type === "from-extension" && frame?.message?.type === "io_message" && frame?.message?.message?.type === "result" && frame?.message?.message?.subtype === "error_during_execution");
  if (errorFrames.length > 0) console.log(`ℹ [smoke] CLI 返回了 ${errorFrames.length} 个 result/error 帧（无鉴权环境属预期）`);
  webview.__emit({ type: "close_channel", channelId: "smoke-channel-1" });
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

// 真实宿主消息捕获（webview 重放门禁的 fixture 来源；CAPTURE_FRAMES=<路径> 时导出）
const capturePath = process.env.CAPTURE_FRAMES;
if (capturePath) {
  const redact = (value) => {
    if (typeof value === "string") return value.replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-REDACTED");
    if (Array.isArray(value)) return value.map(redact);
    if (value && typeof value === "object") {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        out[k] = /token|apikey|api_key|authorization|secret/i.test(k) && typeof v === "string" ? "REDACTED" : redact(v);
      }
      return out;
    }
    return value;
  };
  const dump = frames
    .filter((frame) => frame?.type === "from-extension" && frame?.message)
    .map((frame) => frame.message);
  fs.writeFileSync(capturePath, JSON.stringify({ capturedAt: new Date().toISOString(), messages: redact(dump) }, null, 2));
  console.log(`ℹ [smoke] 真实宿主消息已捕获 → ${capturePath}（${dump.length} 条）`);
}
const htmlCapturePath = process.env.CAPTURE_HTML;
if (htmlCapturePath) {
  fs.writeFileSync(htmlCapturePath, String(webview.html ?? ""));
  console.log(`ℹ [smoke] webview HTML 已捕获 → ${htmlCapturePath}（${String(webview.html ?? "").length} 字节）`);
}

// 收尾：dispose 全部 subscription + deactivate
console.log("=== 收尾 ===");
for (const subscription of mockContext.subscriptions.splice(0)) {
  try { subscription?.dispose?.(); } catch (error) { console.error(`⚠ dispose 失败：${error}`); }
}
await extension.deactivate();
console.log(`✅ [smoke] deactivate 完成；输出通道共 ${logs.length} 条日志`);
fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log("\n✅ [smoke] 全部阶段通过");
