/**
 * mcpServer —— IDE MCP 服务器（原始符号: Jtt/Qtt/vre/qtt/V_r/Vtt/Ytt/wre/Y_r/Z_r/ent/xre
 *              + U0/jtt/Ere/ztt/Gtt @142645-143031、142562-142644）。
 *
 * 架构：HTTP server（127.0.0.1 随机端口）+ ws WebSocketServer + vendor MCP McpServer。
 * CLI 通过 `~/.claude/ide/<port>.lock`（pid/workspaceFolders/ideName/transport=ws/authToken）
 * 发现端口，握手头 `x-claude-code-ide-authorization` 校验；终端注入 `CLAUDE_CODE_SSE_PORT`。
 * 11 个工具：openDiff / getDiagnostics / close_tab / closeAllDiffTabs / openFile /
 *            getOpenEditors / getWorkspaceFolders / getCurrentSelection / checkDocumentDirty /
 *            saveDocument / getLatestSelection / executeCode。
 * 通知外发：diagnostics_changed / selection_changed / at_mentioned / log_event。
 *
 * 命名对照：
 *   q_r→randomPort  Ktt→ideLockDir  vre→writeLockFile  qtt→deleteLockFile
 *   V_r→isPortFree  Vtt→findAvailablePort  Ytt→setTerminalEnvVar  wre→WebSocketMcpTransport
 *   Y_r→serverName  Jtt→createIdeMcpServer  Qtt→startIdeMcpServer  ent→sendLogEvent
 *   Z_r→attachLogEventRelay  xre→TelemetryEventRelay  Cre→pendingLogEvents
 *   U0→sendSelectionChanged  jtt→sendAtMentioned  Ka/Ere→latestSelection/getLatestSelection
 *   ztt→trackSelectionNotifications  Gtt→onAtMention
 *   yre→McpServer(注入)  Lne.default→WebSocketServer(注入)  Wa→ws 常量(注入)
 */

import * as fsSync from "fs";
import * as http from "http";
import * as path from "path";
import * as crypto from "crypto";
import * as vscode from "vscode";
import { IDE_MCP } from "../constants";
import { computeDefaultConfigDir } from "../git/worktreeParse";
import { getAttachSettings } from "../state/extensionState";
import { openDiffAndWait, closeTabByLabel, closeAllClaudeDiffTabs, type DiffLogger } from "../diff/diffEditors";
import { executeNotebookCode } from "../diff/jupyterExecution";
import { getDiagnostics, openFile, getOpenEditors, getWorkspaceFolders, getCurrentSelection, checkDocumentDirty, saveDocument, selectionAllowed } from "./tools";
import { DiagnosticStreamManager, registerDiagnosticsTool } from "./diagnostics";
import { focusActiveTerminal } from "../terminal/terminalLauncher";
import { z } from "zod";

// ---------------------------------------------------------------------------
// 注入接口（真实实现为 vendor ws / @modelcontextprotocol/sdk / zod）
// ---------------------------------------------------------------------------

/** MCP server 最小形状（原 yre McpServer；签名兼容 SDK 的 tool(name, desc, schema, cb | annotations, cb)） */
export interface McpServerToolHandler {
  (args: any, extra?: unknown): Promise<unknown>;
}

export interface McpServerLike {
  /** (name, description, schema, handler) 或 (name, schema, handler)（close_tab 无描述） */
  tool(
    name: string,
    descriptionOrSchema: string | Record<string, unknown> | undefined,
    schemaOrHandler: Record<string, unknown> | McpServerToolHandler,
    handlerOrAnnotations?: McpServerToolHandler | Record<string, unknown>,
    maybeHandler?: McpServerToolHandler,
  ): void;
  connect(transport: unknown): Promise<void>;
  server?: unknown;
  close?(): Promise<void> | void;
}

/** WebSocket 服务器最小形状（原 Lne.default WebSocketServer） */
export interface WebSocketServerLike {
  on(event: "connection", handler: (socket: WebSocketRawLike, request: http.IncomingMessage) => void): void;
  close(): void;
}

export const WEBSOCKET_READY_STATE = { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 };

export interface WebSocketRawLike {
  readyState: number;
  on(event: string, handler: (...args: any[]) => void): void;
  off(event: string, handler: (...args: any[]) => void): void;
  close(code?: number, reason?: string): void;
  send(data: string, callback?: (error?: Error) => void): void;
}

/** JSONRPC 消息解析注入（原 wF.parse：校验并返回 jsonrpc 消息） */
export type JsonRpcParse = (value: unknown) => unknown;

export interface IdeMcpDeps {
  context: vscode.ExtensionContext;
  logger: DiffLogger;
  leftTempFileProvider: import("../diff/memoryFsProvider").InMemoryFileSystemProvider;
  rightTempFileProvider: import("../diff/memoryFsProvider").InMemoryFileSystemProvider;
  /** `$tt` 的 onDecision 订阅源（diff 命令回调） */
  onDiffDecision: (callback: (event: { accepted: boolean }) => void) => vscode.Disposable;
  /** at-mention 触发源（原 i 参数：事件订阅） */
  onAtMentionTrigger: (callback: () => void) => vscode.Disposable;
  /** 遥测事件源（原 s 参数：TelemetryEventRelay） */
  telemetryRelay: TelemetryEventRelay;
  /** vendor 工厂 */
  createMcpServer(name: string, version: string): McpServerLike;
  createWebSocketServer(httpServer: http.Server): WebSocketServerLike;
  parseJsonRpc(value: unknown): unknown;
}

// ---------------------------------------------------------------------------
// 锁文件与端口（原始 vre/qtt/Ktt/V_r/Vtt/Ytt）
// ---------------------------------------------------------------------------

function randomPort(): number {
  return Math.floor(Math.random() * 55536) + 10000;
}

/** `Ktt`：`<configDir>/ide` 锁目录（configDir 由调用方注入 bg()） */
function ideLockDir(configDirPath: () => string): string {
  const dir = path.join(configDirPath(), IDE_MCP.LOCK_DIR);
  fsSync.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

/** `vre`：写 `<port>.lock`（pid=ppid，CLI 据此探测父进程存活） */
export function writeLockFile(port: number, authToken: string, configDirPath: () => string): string {
  const dir = ideLockDir(configDirPath);
  const lockPath = path.join(dir, `${port}.lock`);
  const existed = fsSync.existsSync(lockPath);
  const payload = {
    pid: process.ppid,
    workspaceFolders: vscode.workspace.workspaceFolders?.map((folder) => folder.uri.fsPath) || [],
    ideName: vscode.env.appName,
    transport: IDE_MCP.TRANSPORT,
    runningInWindows: process.platform === "win32",
    authToken,
  };
  fsSync.writeFileSync(lockPath, JSON.stringify(payload), { mode: 0o600 });
  if (existed) console.log(`Updated lock file with new workspace folders: ${lockPath}`);
  return lockPath;
}

/** `qtt`：删 `<port>.lock` */
export function deleteLockFile(port: number, configDirPath: () => string): void {
  const dir = ideLockDir(configDirPath);
  const lockPath = path.join(dir, `${port}.lock`);
  try {
    fsSync.unlinkSync(lockPath);
  } catch (error) {
    if ((error as { code?: string }).code !== "ENOENT") console.error(`Failed to delete lock file ${lockPath}:`, error);
  }
}

/** `V_r`：端口可用性探测（127.0.0.1 listen） */
function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = http.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close();
      resolve(true);
    });
    server.listen(port, "127.0.0.1");
  });
}

/** `Vtt`：最多 50 次随机端口探测 */
export async function findAvailablePort(): Promise<number> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const port = randomPort();
    if (await isPortFree(port)) return port;
  }
  throw Error("Failed to find an available port after multiple attempts");
}

/** `Ytt`：向终端环境注入变量（敏感名打码打印） */
export function setTerminalEnvVar(context: vscode.ExtensionContext, name: string, value: string): void {
  if (context.environmentVariableCollection.get(name)?.value === value) return;
  context.environmentVariableCollection.replace(name, value);
  const sensitive = ["KEY", "TOKEN", "SECRET", "PASSWORD", "CREDENTIAL"].some((part) => name.toUpperCase().includes(part));
  console.log(`Set ${name}=${sensitive ? "[REDACTED]" : value} in terminal environment (in-memory)`);
}

// ---------------------------------------------------------------------------
// WebSocket → MCP Transport 适配器（原始 wre）
// ---------------------------------------------------------------------------

class WebSocketMcpTransport {
  private ws: WebSocketRawLike;
  private started = false;
  private opened: Promise<void>;

  onclose?: () => void;
  onerror?: (error: Error) => void;
  onmessage?: (message: unknown) => void;

  private onOpenResolve?: () => void;
  private onOpenReject?: (error: unknown) => void;

  constructor(ws: WebSocketRawLike, private parseJsonRpc: JsonRpcParse) {
    this.ws = ws;
    this.opened = new Promise((resolve, reject) => {
      if (this.ws.readyState === WEBSOCKET_READY_STATE.OPEN) resolve();
      else {
        this.onOpenResolve = () => resolve();
        this.onOpenReject = (error) => reject(error);
        this.ws.on("open", this.onOpenResolve);
        this.ws.on("error", this.onOpenReject);
      }
    });
    this.opened.catch(() => {});
    this.ws.on("message", this.onMessageHandler);
    this.ws.on("error", this.onErrorHandler);
    this.ws.on("close", this.onCloseHandler);
  }

  private onMessageHandler = (data: unknown): void => {
    try {
      const parsed = JSON.parse((data as Buffer).toString("utf-8"));
      this.onmessage?.(this.parseJsonRpc(parsed));
    } catch (error) {
      this.onErrorHandler(error as Error);
    }
  };

  private onErrorHandler = (error: unknown): void => {
    this.onerror?.(error instanceof Error ? error : Error("Failed to process message"));
  };

  private onCloseHandler = (): void => {
    this.onclose?.();
    if (this.onOpenResolve) this.ws.off("open", this.onOpenResolve);
    if (this.onOpenReject) this.ws.off("error", this.onOpenReject);
    this.ws.off("message", this.onMessageHandler);
    this.ws.off("error", this.onErrorHandler);
    this.ws.off("close", this.onCloseHandler);
  };

  async start(): Promise<void> {
    if (this.started) throw Error("Start can only be called once per transport.");
    await this.opened;
    if (this.ws.readyState !== WEBSOCKET_READY_STATE.OPEN) throw Error("WebSocket is not open. Cannot start transport.");
    this.started = true;
  }

  async close(): Promise<void> {
    if (this.ws.readyState === WEBSOCKET_READY_STATE.OPEN || this.ws.readyState === WEBSOCKET_READY_STATE.CONNECTING) {
      this.ws.close();
    }
    this.onCloseHandler();
  }

  async send(message: unknown): Promise<void> {
    if (this.ws.readyState !== WEBSOCKET_READY_STATE.OPEN) throw Error("WebSocket is not open. Cannot send message.");
    await new Promise<void>((resolve, reject) => {
      this.ws.send(JSON.stringify(message), (error) => {
        if (error) reject(error);
        else resolve();
      });
    }).catch((error) => {
      this.onErrorHandler(error);
      throw error;
    });
  }
}

// ---------------------------------------------------------------------------
// 服务器名与遥测转发（原始 Y_r/ent/Z_r/xre/Cre）
// ---------------------------------------------------------------------------

/** `Y_r`：按 IDE 名定服务器名（VSCode/Cursor/Windsurf 有专名） */
export function serverName(): string {
  const appName = vscode.env.appName;
  switch (appName.toLowerCase()) {
    case "visual studio code":
      return "Claude Code VSCode MCP";
    case "cursor":
      return "Claude Code Cursor MCP";
    case "windsurf":
      return "Claude Code Windsurf MCP";
    default:
      return `Claude Code ${appName} MCP`;
  }
}

/** `ent`：把遥测事件经 MCP 通知转发给 CLI（isTelemetryEnabled 门控） */
function sendLogEvent(logger: DiffLogger, event: { eventName: string; eventData?: unknown }, transport: { send(message: unknown): Promise<void> }): void {
  if (!vscode.env.isTelemetryEnabled) return;
  logger.info("Logging event:", event.eventName, event.eventData);
  const params = { eventName: event.eventName, eventData: event.eventData ?? {} };
  transport.send({ jsonrpc: "2.0", method: "log_event", params }).catch((error) => {
    logger.error("Error sending log event:", error);
  });
}

/** 待转发遥测事件（客户端连接前缓存） */
const pendingLogEvents: Array<{ eventName: string; eventData?: unknown }> = [];

/** `xre`：遥测事件中继（tnt 用它接 log_event 转发） */
export class TelemetryEventRelay {
  logged = new vscode.EventEmitter<{ eventName: string; eventData?: unknown }>();

  logEvent(eventName: string, eventData?: unknown): void {
    if (!vscode.env.isTelemetryEnabled) return;
    this.logged.fire({ eventName, eventData });
  }
}

/** `Z_r`：把遥测事件流接到当前 transport（无连接时缓存） */
function attachLogEventRelay(
  relay: TelemetryEventRelay,
  logger: DiffLogger,
  currentTransport: () => WebSocketMcpTransport | undefined,
): vscode.Disposable {
  return relay.logged.event((event) => {
    const transport = currentTransport();
    if (transport && relay) sendLogEvent(logger, event, transport);
    else pendingLogEvents.push(event);
  });
}

// ---------------------------------------------------------------------------
// 选区/at-mention 通知（原始 U0/jtt/Ka/Ere/ztt/Gtt）
// ---------------------------------------------------------------------------

/** `U0`：selection_changed 通知 */
async function sendSelectionChanged(params: unknown, transport: { send(message: unknown): Promise<void> }): Promise<void> {
  try {
    transport.send({ jsonrpc: "2.0", method: "selection_changed", params }).catch((error) => {
      console.error("Error sending selection change notification:", error);
    });
  } catch (error) {
    console.error("Error sending selection change notification:", error);
  }
}

/** `jtt`：at_mentioned 通知 */
async function sendAtMentioned(params: unknown, transport: { send(message: unknown): Promise<void> }): Promise<void> {
  try {
    transport.send({ jsonrpc: "2.0", method: "at_mentioned", params }).catch((error) => {
      console.error("Error sending at-mentioned notification:", error);
    });
  } catch (error) {
    console.error("Error sending at-mentioned notification:", error);
  }
}

let latestSelection: unknown = null;
/** `Ere`：最近一次选区上下文（getLatestSelection 工具读取） */
export function getLatestSelection(): unknown {
  return latestSelection;
}

/**
 * `ztt`：选区变化 → 300ms 防抖 → selection_changed 通知。
 * 内容/路径/位置都变化才算"变化"；attach 设置变化时重算并立即广播。
 */
export function trackSelectionNotifications(
  deps: { server: unknown },
  logger: DiffLogger,
  currentTransport: () => WebSocketMcpTransport | undefined,
): { dispose(): void } {
  let debounce: NodeJS.Timeout | undefined;
  let lastEditor: vscode.TextEditor | undefined;
  const process = (editor: vscode.TextEditor): void => {
    // 虚拟 scheme 不推送（原始 Rg 忽略表）
    if ([SCHEME_LEFT, SCHEME_RIGHT, SCHEME_READONLY, "output", "debug", "vscode-settings"].includes(editor.document.uri.scheme)) return;
    lastEditor = editor;
    const context = buildSelectionPayload(editor);
    const changed =
      !latestSelection ||
      (latestSelection as Record<string, unknown>).text !== (context as Record<string, unknown>).text ||
      (latestSelection as Record<string, unknown>).filePath !== (context as Record<string, unknown>).filePath ||
      JSON.stringify((latestSelection as Record<string, unknown>).selection) !== JSON.stringify((context as Record<string, unknown>).selection);
    latestSelection = context;
    if (changed && debounce) clearTimeout(debounce);
    const transport = currentTransport();
    if (changed && transport && deps.server) {
      debounce = setTimeout(() => {
        const current = currentTransport();
        if (current) sendSelectionChanged(context, current);
      }, 300);
    }
  };
  const selectionListener = vscode.window.onDidChangeTextEditorSelection((event) => {
    process(event.textEditor);
  });
  const configListener = vscode.workspace.onDidChangeConfiguration((event) => {
    if (!event.affectsConfiguration("claudeCode.attachOpenFile") && !event.affectsConfiguration("claudeCode.attachSelection")) return;
    const editor = lastEditor && !lastEditor.document.isClosed ? lastEditor : vscode.window.activeTextEditor;
    if (editor) {
      process(editor);
      return;
    }
    // 编辑器已关闭：以 attachOpenFile=false + 当前 attachSelection 重算脱敏（原始 WD/CAe 分支）
    const retained = latestSelection as Record<string, unknown> | null;
    const transport = currentTransport();
    if (retained && transport) {
      const settings = { attachOpenFile: false, attachSelection: getAttachSettings().attachSelection };
      const text = typeof retained.text === "string" ? retained.text : "";
      const redacted = !selectionAllowed(text, settings)
        ? { filePath: "", sourceUri: "", text: "", selection: { isEmpty: true } }
        : settings.attachSelection
          ? retained
          : { ...retained, text: "", selection: { isEmpty: true } };
      latestSelection = redacted;
      sendSelectionChanged(redacted, transport);
    }
  });
  return {
    dispose: () => {
      selectionListener.dispose();
      configListener.dispose();
      if (debounce) clearTimeout(debounce);
    },
  };
}

const SCHEME_LEFT = "_claude_vscode_fs_left";
const SCHEME_RIGHT = "_claude_vscode_fs_right";
const SCHEME_READONLY = "_claude_vscode_fs_readonly";

function buildSelectionPayload(editor: vscode.TextEditor): unknown {
  const settings = getAttachSettings();
  const selection = editor.selection;
  const rawText = selection.isEmpty ? "" : editor.document.getText(selection);
  if (!selectionAllowed(rawText, settings)) {
    return {
      filePath: "",
      sourceUri: "",
      text: "",
      startLine: selection.start.line + 1,
      endLine: selection.end.line + 1,
      selection: {
        start: { line: selection.start.line, character: selection.start.character },
        end: { line: selection.start.line, character: selection.start.character },
        isEmpty: true,
      },
    };
  }
  const text = settings.attachSelection ? rawText : "";
  const isEmpty = !settings.attachSelection || selection.isEmpty;
  return {
    filePath: editor.document.uri.fsPath,
    sourceUri: editor.document.uri.toString(),
    text,
    startLine: selection.start.line + 1,
    endLine: selection.end.line + 1,
    selection: {
      start: { line: selection.start.line, character: selection.start.character },
      end: isEmpty
        ? { line: selection.start.line, character: selection.start.character }
        : { line: selection.end.line, character: selection.end.character },
      isEmpty,
    },
  };
}

/** `Gtt`：at-mention 触发 → at_mentioned 通知 + 聚焦终端 */
function onAtMention(
  subscribe: (callback: () => void) => vscode.Disposable,
  deps: { server: unknown },
  currentTransport: () => WebSocketMcpTransport | undefined,
): vscode.Disposable {
  return subscribe(() => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    const selection = editor.selection;
    const params: Record<string, unknown> = { filePath: editor.document.uri.fsPath };
    if (!selection.isEmpty) {
      params.lineStart = selection.start.line;
      params.lineEnd = selection.end.line;
    }
    const transport = currentTransport();
    if (transport && deps.server) {
      sendAtMentioned(params, transport);
      focusActiveTerminal();
    }
  });
}

// ---------------------------------------------------------------------------
// 服务器主体（原始 Jtt/Qtt）
// ---------------------------------------------------------------------------

export interface IdeMcpServer {
  httpServer: http.Server;
  authToken: string;
  dispose(): Promise<void>;
}

/**
 * `Jtt`：创建 IDE MCP 服务器（McpServer + 11 工具 + ws 鉴权 + 诊断/选区/遥测外发）。
 * 返回 httpServer 由 startIdeMcpServer 绑定端口。
 */
export function createIdeMcpServer(deps: IdeMcpDeps): IdeMcpServer {
  const server = deps.createMcpServer(serverName(), deps.context.extension.packageJSON.version || "0.0.1");

  // —— 工具注册（描述/schema 文案照录） ——
  server.tool(
    "openDiff",
    "Open a git diff for the file",
    {
      old_file_path: z.string().describe("Path to the file to show diff for. If not provided, uses active editor."),
      new_file_path: z.string().describe("Path to the file to show diff for. If not provided, uses active editor."),
      new_file_contents: z.string().describe("Contents of the new file. If not provided then the current file contents of new_file_path will be used."),
      tab_name: z.string().describe("Path to the file to show diff for. If not provided, uses active editor."),
    },
    async ({ old_file_path, new_file_path, new_file_contents, tab_name }: Record<string, string>) => {
      const disposables: vscode.Disposable[] = [];
      try {
        return await openDiffAndWait({
          logger: deps.logger,
          leftTempFileProvider: deps.leftTempFileProvider,
          rightTempFileProvider: deps.rightTempFileProvider,
          originalPath: old_file_path,
          newPath: new_file_path,
          newContents: new_file_contents,
          title: tab_name,
          onDecision: deps.onDiffDecision,
          disposables,
        });
      } catch (error) {
        deps.logger.error(`Error opening diff: ${error}`);
        throw error;
      } finally {
        for (const disposable of disposables) disposable.dispose();
      }
    },
  );

  server.tool(
    "getDiagnostics",
    "Get language diagnostics from VS Code",
    { uri: z.string().optional().describe("Optional file URI to get diagnostics for. If not provided, gets diagnostics for all files.") },
    async (args: { uri?: string }) => getDiagnostics(args),
  );

  server.tool("close_tab", { tab_name: z.string() }, async ({ tab_name }: { tab_name: string }) => {
    await closeTabByLabel(tab_name, deps.logger);
    setTimeout(() => {
      focusActiveTerminal();
    }, 500);
    return { content: [{ type: "text", text: "TAB_CLOSED" }] };
  });

  server.tool("closeAllDiffTabs", "Close all diff tabs in the editor", {}, async () => {
    const closed = await closeAllClaudeDiffTabs(deps.logger);
    setTimeout(() => {
      focusActiveTerminal();
    }, 500);
    return { content: [{ type: "text", text: `CLOSED_${closed}_DIFF_TABS` }] };
  });

  server.tool(
    "openFile",
    "Open a file in the editor and optionally select a range of text",
    {
      filePath: z.string().describe("Path to the file to open"),
      preview: z.boolean().describe("Whether to open the file in preview mode").optional().default(false),
      startText: z.string().describe("Text pattern to find the start of the selection range. Selects from the beginning of this match.").optional(),
      endText: z.string().describe("Text pattern to find the end of the selection range. Selects up to the end of this match. If not provided, only the startText match will be selected.").optional(),
      selectToEndOfLine: z.boolean().describe("If true, selection will extend to the end of the line containing the endText match.").optional().default(false),
      makeFrontmost: z.boolean().describe("Whether to make the file the active editor tab. If false, the file will be opened in the background without changing focus.").optional().default(true),
    },
    { readOnlyHint: true } as Record<string, unknown>,
    async (args: Record<string, unknown>) => openFile(args as any),
  );

  server.tool("getOpenEditors", "Get information about currently open editors", {}, async () => getOpenEditors());
  server.tool("getWorkspaceFolders", "Get all workspace folders currently open in the IDE", {}, async () => getWorkspaceFolders());
  server.tool("getCurrentSelection", "Get the current text selection in the active editor", {}, async () => getCurrentSelection());
  server.tool(
    "checkDocumentDirty",
    "Check if a document has unsaved changes (is dirty)",
    { filePath: z.string().describe("Path to the file to check") },
    async (args: { filePath: string }) => checkDocumentDirty(args),
  );
  server.tool(
    "saveDocument",
    "Save a document with unsaved changes",
    { filePath: z.string().describe("Path to the file to save") },
    async (args: { filePath: string }) => saveDocument(args),
  );
  server.tool("getLatestSelection", "Get the most recent text selection (even if not in the active editor)", {}, async () => ({
    content: [{ type: "text", text: JSON.stringify(getLatestSelection() || { success: false, message: "No selection available" }, null, 2) }],
  }));
  server.tool(
    "executeCode",
    `Execute python code in the Jupyter kernel for the current notebook file.
    
    All code will be executed in the current Jupyter kernel.
    
    Avoid declaring variables or modifying the state of the kernel unless the user
    explicitly asks for it.
    
    Any code executed will persist across calls to this tool, unless the kernel
    has been restarted.`,
    { code: z.string().describe("The code to be executed on the kernel.") },
    async ({ code }: { code: string }) => executeNotebookCode(deps.logger, code),
  );

  // —— HTTP + WebSocket + 鉴权 ——
  const httpServer = http.createServer();
  const wss = deps.createWebSocketServer(httpServer);
  let transport: WebSocketMcpTransport | null = null;
  let diagnosticClientId: string | null = null;
  const diagnosticsManager = DiagnosticStreamManager.getInstance(deps.logger);
  const authToken = crypto.randomUUID();

  wss.on("connection", (socket: WebSocketRawLike, request: http.IncomingMessage) => {
    if (request.headers[IDE_MCP.AUTH_HEADER] !== authToken) {
      deps.logger.error("Unauthorized WebSocket connection attempt");
      socket.close(1008, "Unauthorized");
      return;
    }
    deps.logger.info("New WS connection from:", request.url || "unknown");
    if (transport) {
      deps.logger.info("Disconnecting previous WebSocket client");
      if (diagnosticClientId) {
        diagnosticsManager.unregisterClient(diagnosticClientId);
        deps.logger.info(`Unregistered previous diagnostic client: ${diagnosticClientId}`);
        diagnosticClientId = null;
      }
      try {
        transport.close();
      } catch (error) {
        deps.logger.error("Error closing previous transport:", error);
      }
    }
    const current = new WebSocketMcpTransport(socket, deps.parseJsonRpc);
    transport = current;
    let clientId: string | null = null;
    server
      .connect(current)
      .then(() => {
        deps.logger.info("MCP server connected to transport");
        clientId = diagnosticsManager.registerClient((uris: string[]) => {
          current.send({ jsonrpc: "2.0", method: "diagnostics_changed", params: { uris } }).catch((error: Error) => {
            deps.logger.error("Error sending diagnostics notification:", error.message);
          });
        });
        diagnosticClientId = clientId;
        deps.logger.info(`Registered diagnostic client: ${clientId}`);
        // 连接建立 500ms 后：补发最新选区 + 缓存的遥测事件
        setTimeout(() => {
          if (transport !== current) return;
          const selection = getLatestSelection();
          if (selection) sendSelectionChanged(selection, current);
          const queued = [...pendingLogEvents];
          pendingLogEvents.length = 0;
          for (const event of queued) sendLogEvent(deps.logger, event, current);
        }, 500);
      })
      .catch((error) => {
        console.error("Error connecting transport:", error);
        transport = null;
        try {
          socket.close();
        } catch (closeError) {
          deps.logger.error("Error closing WebSocket:", closeError);
        }
      });
    socket.on("close", () => {
      deps.logger.info("WS client disconnected");
      if (transport === current) {
        transport = null;
        if (clientId && diagnosticClientId === clientId) {
          diagnosticsManager.unregisterClient(clientId);
          deps.logger.info(`Unregistered diagnostic client: ${clientId}`);
          diagnosticClientId = null;
        }
      }
    });
  });

  const currentTransport = () => transport ?? undefined;
  const logRelayDisposable = attachLogEventRelay(deps.telemetryRelay, deps.logger, currentTransport);
  const selectionTracker = trackSelectionNotifications({ server: server.server }, deps.logger, currentTransport);
  const atMentionDisposable = onAtMention(deps.onAtMentionTrigger, { server: server.server }, currentTransport);

  let boundPort: number | null = null;
  httpServer.on("listening", () => {
    const address = httpServer.address();
    if (address && typeof address !== "string") boundPort = address.port;
  });
  const foldersListener = vscode.workspace.onDidChangeWorkspaceFolders(() => {
    if (boundPort !== null) {
      writeLockFile(boundPort, authToken, computeDefaultConfigDir);
      deps.logger.info(`Updated lock file for port ${boundPort} with new workspace folders`);
    }
  });

  // getDiagnostics 亦有经 registerTool 的只读注册形态（原 lXe，供 SDK 侧使用）
  void registerDiagnosticsTool;

  return {
    httpServer,
    authToken,
    dispose: async () => {
      if (boundPort !== null) {
        deleteLockFile(boundPort, computeDefaultConfigDir);
        deps.logger.info(`Deleted lock file for port ${boundPort}`);
      }
      logRelayDisposable.dispose();
      selectionTracker.dispose();
      atMentionDisposable.dispose();
      foldersListener.dispose();
      diagnosticsManager.dispose();
      httpServer.close();
      if (typeof server.close === "function") await server.close();
    },
  };
}

/**
 * `Qtt`：绑定端口并写锁文件、注入 CLAUDE_CODE_SSE_PORT。
 */
export async function startIdeMcpServer(
  httpServer: http.Server,
  authToken: string,
  context: vscode.ExtensionContext,
  logger: DiffLogger,
): Promise<number> {
  try {
    const port = await findAvailablePort();
    return await new Promise<number>((resolve, reject) => {
      httpServer.listen(port, "127.0.0.1", async () => {
        logger.info(`MCP Server running on port ${port} (localhost only)`);
        const lockPath = writeLockFile(port, authToken, computeDefaultConfigDir);
        console.log(`Created lock file at ${lockPath}`);
        try {
          await setTerminalEnvVarAsync(context, "CLAUDE_CODE_SSE_PORT", String(port));
          resolve(port);
        } catch (error) {
          console.error("Failed to set environment variables:", error);
          reject(error);
        }
      });
      httpServer.on("error", (error) => {
        console.error("Failed to start MCP server:", error);
        vscode.window.showErrorMessage(`Failed to start MCP server: ${error}`);
        reject(error);
      });
    });
  } catch (error) {
    console.error("Failed to start MCP server:", error);
    vscode.window.showErrorMessage(`Failed to start MCP server: ${error}`);
    throw error;
  }
}

async function setTerminalEnvVarAsync(context: vscode.ExtensionContext, name: string, value: string): Promise<void> {
  setTerminalEnvVar(context, name, value);
}
