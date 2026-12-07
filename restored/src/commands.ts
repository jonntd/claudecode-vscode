/**
 * commands.ts —— 轻量命令注册 + legacy diff/MCP 装配 + 终端命令注册。
 *
 * 来源：bundle.pretty.js
 *   - nyr@143394（insertAtMention/blur/focus/focusLastMessage）
 *   - Ctt@141363 / xtt@141379（claude-code.acceptProposedDiff / rejectProposedDiff / insertAtMentioned）
 *   - ROe@59710（claude-vscode.acceptProposedDiff / rejectProposedDiff）
 *   - wtt@141323（claude-vscode.terminal.open / terminal.open.keyboard）
 *   - X_r@143065（legacy viewingProposedDiff context）
 *   - tnt@143039 头部（legacy diff provider 注册 + IDE MCP server 启动调用；
 *     MCP server 本体在 ide/mcpServer.ts，经注入接口接入）
 *   - xre@143032（遥测事件中继类）
 *   - Fx@53327 / RAe@53321 / EAe@53212（@-mention 编码，nyr/xtt 使用）
 *
 * 原始压缩符号 → 新命名对照表：
 *   nyr  → registerPanelBridgeCommands    tnt  → registerLegacyDiffAndMcp
 *   Ctt  → registerLegacyAcceptRejectDiff xtt  → registerLegacyInsertAtMentioned
 *   ROe  → registerAcceptRejectDiff       wtt  → registerTerminalCommands
 *   X_r  → trackLegacyViewingProposedDiff xre  → TelemetryEventRelay
 *   Fx   → encodeEditorAtMention          RAe  → formatAtMention
 *   EAe  → unmentionablePathWarning       Jtt/Qtt/oy → 注入（见 LegacyDiffAndMcpOptions）
 *
 * 注入点（接线 TODO）：
 *   - registerLegacyDiffAndMcp 的 options.ideMcpServer（原 Jtt/Qtt，ide/mcpServer.ts 提供）
 *     与 options.createDiffTempFileProvider（原 oy，diff 临时文件 provider）。
 *   - registerTerminalCommands → launchClaudeTerminal 的 deps（原 Dd/Bt，见 terminalLauncher.ts）。
 */

import * as http from "http";
import * as vscode from "vscode";
import { COMMAND, SCHEME } from "./constants";
import {
  ClaudeTerminalDeps,
  focusActiveTerminal,
  isValidTerminalLocation,
  launchClaudeTerminal,
  TerminalLocationKind,
} from "./terminal/terminalLauncher";

/** diff 接受/拒绝事件载荷（原始 Ctt/ROe emitter 的 fire 形状） */
export interface DiffDecisionEvent {
  accepted: boolean;
  activeTab: vscode.Tab | undefined;
}

/** diff 临时文件 FileSystemProvider（原始 oy 实例：带 scheme 属性） */
export type DiffTempFileProvider = vscode.FileSystemProvider & { scheme: string };

/** @-mention 编码模式（原始 Fx 第二参："bare" 无行前缀，"L" 用 #L 前缀） */
type AtMentionMode = "bare" | "L";

/** legacy diff provider + IDE MCP server 装配依赖（全部注入，见文件头注入点说明） */
export interface IdeMcpServerDeps {
  /** 原始符号: oy —— 按指定 scheme 创建 diff 临时文件 provider */
  createDiffTempFileProvider(scheme: string): DiffTempFileProvider;
  /**
   * 原始符号: Jtt@142798 —— 构建 IDE MCP server（工具注册 + WebSocket 鉴权 + 锁文件）。
   * 由 ide/mcpServer.ts 提供；返回 httpServer/authToken/dispose。
   */
  startIdeMcpServer(
    context: vscode.ExtensionContext,
    legacyLeftProvider: DiffTempFileProvider,
    legacyRightProvider: DiffTempFileProvider,
    output: vscode.LogOutputChannel,
    legacyDiffEvents: vscode.Event<DiffDecisionEvent>,
    legacyAtMentionEvents: vscode.Event<unknown>,
    telemetry: TelemetryEventRelay,
  ): McpServerHandle;
  /**
   * 原始符号: Qtt@142994 —— 在 127.0.0.1 上监听、写 ~/.claude/ide/<port>.lock、
   * 把端口写入扩展全局环境（CLAUDE_CODE_SSE_PORT），resolve 出端口号。
   */
  activateMcpServer(
    httpServer: http.Server,
    authToken: string,
    context: vscode.ExtensionContext,
    output: vscode.LogOutputChannel,
  ): Promise<number>;
}

export interface McpServerHandle {
  httpServer: http.Server;
  authToken: string;
  dispose(): Promise<void>;
}

/** registerLegacyDiffAndMcp 的完整选项 */
export interface LegacyDiffAndMcpOptions {
  /** webview 原生 at-mention 投递回调（eyr 传入 `c.deliverAtMention`） */
  nativeAtMentionCallback: (text: string) => boolean;
  /** 终端启动依赖（原 Dd/Bt），透传给 launchClaudeTerminal */
  terminalDeps: ClaudeTerminalDeps;
  /** IDE MCP server 装配依赖（原 Jtt/Qtt/oy） */
  ideMcpServer: IdeMcpServerDeps;
}

/**
 * 遥测事件中继（原始符号: xre@143032）。
 * 遥测关闭（env.isTelemetryEnabled === false）时不转发；logged 事件由
 * MCP server 侧订阅转发为 log_event JSON-RPC（原 ent@143025）。
 */
export class TelemetryEventRelay {
  readonly logged = new vscode.EventEmitter<{ eventName: string; eventData?: unknown }>();
  logEvent(eventName: string, eventData?: unknown): void {
    if (!vscode.env.isTelemetryEnabled) return;
    this.logged.fire({ eventName, eventData });
  }
}

/** 无法 @-mention 时的告警文案（原始符号: EAe@53212） */
function unmentionablePathWarning(relativePath: string): string {
  return `This path can't be @-mentioned, because Claude Code would read it as a different mention: ${relativePath}`;
}

/**
 * 拼出 @mention 文本（原始符号: RAe@53321）。
 * 路径含 "#" 或双引号时返回 null（会被误读为行定位）；无行区间时仅 @路径。
 */
function formatAtMention(relativePath: string, lines: { start: number; end: number } | undefined, mode: AtMentionMode): string | null {
  if (relativePath.includes("#") || relativePath.includes('"')) return null;
  if (lines === undefined) return `@${relativePath}`;
  const prefix = mode === "L" ? "#L" : "#";
  return lines.start !== lines.end ? `@${relativePath}${prefix}${lines.start}-${lines.end}` : `@${relativePath}${prefix}${lines.start}`;
}

/**
 * 从活动编辑器选区编码 @mention（原始符号: Fx@53327）。
 * 空选区不带行区间；无法编码时弹警告并返回 null。
 */
function encodeEditorAtMention(editor: vscode.TextEditor, mode: AtMentionMode): string | null {
  const relativePath = vscode.workspace.asRelativePath(editor.document.fileName);
  const selection = editor.selection;
  const lines = selection.isEmpty ? undefined : { start: selection.start.line + 1, end: selection.end.line + 1 };
  const mention = formatAtMention(relativePath, lines, mode);
  if (mention === null) vscode.window.showWarningMessage(unmentionablePathWarning(relativePath));
  return mention;
}

/** nyr 需要的面板控制器能力（extension.ts 传入完整 PanelControllerLike） */
interface AtMentionCapableController {
  deliverAtMention(text: string): boolean;
  revealAndDeliverAtMention(text: string): boolean;
  stashAtMentionForNextChatSurface(text: string): void;
  focusLastMessage(): boolean;
}

/**
 * 注册面板桥接轻命令（原始符号: nyr@143394）：
 *  - insertAtMention：bare 模式编码当前选区并投递；
 *  - blur：焦点还给第一个编辑器组；
 *  - focus：有选区时编码选区，否则投递空文本（聚焦面板）；
 *  - focusLastMessage：聚焦最后一条消息。
 * 投递顺序：deliverAtMention → revealAndDeliverAtMention → 暂存并打开最后面板。
 */
export function registerPanelBridgeCommands(subscriptions: vscode.Disposable[], controller: AtMentionCapableController): void {
  async function deliverAtMention(mention: string): Promise<void> {
    if (controller.deliverAtMention(mention)) return;
    if (controller.revealAndDeliverAtMention(mention)) return;
    controller.stashAtMentionForNextChatSurface(mention);
    await vscode.commands.executeCommand(COMMAND.EDITOR_OPEN_LAST);
  }
  subscriptions.push(
    vscode.commands.registerCommand(COMMAND.INSERT_AT_MENTION, async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const mention = encodeEditorAtMention(editor, "bare");
      if (mention === null) return;
      await deliverAtMention(mention);
    }),
    vscode.commands.registerCommand(COMMAND.BLUR, async () => {
      vscode.commands.executeCommand("workbench.action.focusFirstEditorGroup");
    }),
    vscode.commands.registerCommand(COMMAND.FOCUS, async () => {
      const editor = vscode.window.activeTextEditor;
      let mention = "";
      if (editor && !editor.selection.isEmpty) mention = encodeEditorAtMention(editor, "bare") ?? "";
      await deliverAtMention(mention);
    }),
    vscode.commands.registerCommand(COMMAND.FOCUS_LAST_MESSAGE, () => {
      if (!controller.focusLastMessage()) vscode.window.showInformationMessage("No open Gode Code conversation to focus.");
    }),
  );
}

/**
 * 注册 legacy accept/reject diff 命令（原始符号: Ctt@141363）。
 * 与新版（ROe）的区别：fire 后会聚焦当前终端（原 yd）。
 * 事件由 MCP diff 工具链（kOe，ide/mcpServer 侧）消费。
 */
export function registerLegacyAcceptRejectDiff(subscriptions: vscode.Disposable[]): vscode.Event<DiffDecisionEvent> {
  const decisions = new vscode.EventEmitter<DiffDecisionEvent>();
  subscriptions.push(
    decisions,
    vscode.commands.registerCommand("claude-code.acceptProposedDiff", async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      decisions.fire({ accepted: true, activeTab });
      focusActiveTerminal();
    }),
    vscode.commands.registerCommand("claude-code.rejectProposedDiff", async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      decisions.fire({ accepted: false, activeTab });
      focusActiveTerminal();
    }),
  );
  return decisions.event;
}

/** registerLegacyInsertAtMentioned 的选项（原 tnt 调用形态；output/context 原 bundle 未使用仅透传） */
export interface LegacyAtMentionOptions {
  output?: vscode.LogOutputChannel;
  context?: vscode.ExtensionContext;
  nativeAtMentionCallback: (text: string) => boolean;
}

/**
 * 注册 legacy claude-code.insertAtMentioned（原始符号: xtt@141379）。
 * "L" 模式编码选区；优先走 webview 原生回调，未消费时 fire 空对象事件
 * （事件由 MCP 侧 pending at-mention 队列消费）。
 */
export function registerLegacyInsertAtMentioned(subscriptions: vscode.Disposable[], options: LegacyAtMentionOptions): vscode.Event<unknown> {
  const atMentionEvents = new vscode.EventEmitter<unknown>();
  subscriptions.push(
    atMentionEvents,
    vscode.commands.registerCommand("claude-code.insertAtMentioned", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const mention = encodeEditorAtMention(editor, "L");
      if (mention === null) return;
      if (!options.nativeAtMentionCallback(mention)) atMentionEvents.fire({});
    }),
  );
  return atMentionEvents.event;
}

/**
 * 注册新版 accept/reject proposed diff 命令（原始符号: ROe@59710）。
 * 事件传给 PanelController（are 构造参数 acceptOrRejectDiffs）驱动 proposed diff 决策。
 */
export function registerAcceptRejectDiff(subscriptions: vscode.Disposable[]): vscode.Event<DiffDecisionEvent> {
  const decisions = new vscode.EventEmitter<DiffDecisionEvent>();
  subscriptions.push(
    decisions,
    vscode.commands.registerCommand(COMMAND.ACCEPT_PROPOSED_DIFF, async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      decisions.fire({ accepted: true, activeTab });
    }),
    vscode.commands.registerCommand(COMMAND.REJECT_PROPOSED_DIFF, async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      decisions.fire({ accepted: false, activeTab });
    }),
  );
  return decisions.event;
}

/**
 * 注册终端命令（原始符号: wtt@141323）：
 *  - terminal.open(prompt?, args?, location?)：打点 run_claude_command 后启动终端；
 *  - terminal.open.keyboard：打点 run_claude_command_keyboard 后无参启动。
 * prompt/args/location 逐个做类型收敛后再传给 launchClaudeTerminal。
 */
export function registerTerminalCommands(
  output: vscode.LogOutputChannel,
  context: vscode.ExtensionContext,
  telemetry: TelemetryEventRelay,
  terminalDeps: ClaudeTerminalDeps,
): void {
  const run = async (promptArgument?: string, args?: unknown[], location?: TerminalLocationKind) => {
    try {
      await launchClaudeTerminal(output, context, true, promptArgument, args, location, terminalDeps);
    } catch (error) {
      output.error("Error running Gode Code:", error);
      vscode.window.showErrorMessage(`Failed to run Gode Code: ${error}`);
    }
  };
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.TERMINAL_OPEN, (prompt, args, location) => {
      telemetry.logEvent("run_claude_command");
      const promptArgument = typeof prompt === "string" ? prompt : undefined;
      const argsArgument = Array.isArray(args) ? args : undefined;
      const locationArgument = isValidTerminalLocation(location) ? location : undefined;
      run(promptArgument, argsArgument, locationArgument);
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.TERMINAL_OPEN_KEYBOARD, () => {
      telemetry.logEvent("run_claude_command_keyboard");
      run();
    }),
  );
}

/**
 * legacy viewingProposedDiff context 跟踪（原始符号: X_r@143065）。
 * 任一可见编辑器是该 legacy scheme（_claude_fs_right）时置 context 键。
 */
export function trackLegacyViewingProposedDiff(scheme: string): vscode.Disposable {
  return vscode.window.onDidChangeVisibleTextEditors((editors) => {
    const viewingDiff = editors.some((editor) => editor?.document.uri.scheme === scheme);
    vscode.commands.executeCommand("setContext", "claude-code.viewingProposedDiff", viewingDiff);
  });
}

/**
 * legacy diff provider 装配 + IDE MCP server 启动（原始符号: tnt@143039 头部）。
 *
 * 顺序（忠实原 bundle）：
 *  1. 输出通道入 subscriptions，创建遥测中继并打点 "Claude code extension is now active?"；
 *  2. 注册 legacy 左/右 diff FileSystemProvider（_claude_fs_left/_claude_fs_right）；
 *  3. legacy viewingProposedDiff context 跟踪（右 scheme）；
 *  4. Ctt/xtt legacy 命令，wtt 终端命令；
 *  5. Jtt 构建 MCP server，Qtt 异步启动（失败弹错但不中断激活）；
 *     Jtt 同步抛错（工具注册失败等）时弹 "Failed to activate Claude Code extension"。
 * MCP server 工具本体在 ide/mcpServer.ts（注入接口 IdeMcpServerDeps）。
 */
export function registerLegacyDiffAndMcp(context: vscode.ExtensionContext, output: vscode.LogOutputChannel, options: LegacyDiffAndMcpOptions): void {
  context.subscriptions.push(output);
  const telemetry = new TelemetryEventRelay();
  output.info("Claude code extension is now active?");
  const legacyLeftProvider = options.ideMcpServer.createDiffTempFileProvider(SCHEME.CLAUDE_FS_LEFT);
  context.subscriptions.push(vscode.workspace.registerFileSystemProvider(legacyLeftProvider.scheme, legacyLeftProvider));
  const legacyRightProvider = options.ideMcpServer.createDiffTempFileProvider(SCHEME.CLAUDE_FS_RIGHT);
  context.subscriptions.push(vscode.workspace.registerFileSystemProvider(legacyRightProvider.scheme, legacyRightProvider));
  context.subscriptions.push(trackLegacyViewingProposedDiff(legacyRightProvider.scheme));
  const legacyDiffEvents = registerLegacyAcceptRejectDiff(context.subscriptions);
  const legacyAtMentionEvents = registerLegacyInsertAtMentioned(context.subscriptions, {
    output,
    context,
    nativeAtMentionCallback: options.nativeAtMentionCallback,
  });
  registerTerminalCommands(output, context, telemetry, options.terminalDeps);
  try {
    const { httpServer, authToken, dispose } = options.ideMcpServer.startIdeMcpServer(
      context,
      legacyLeftProvider,
      legacyRightProvider,
      output,
      legacyDiffEvents,
      legacyAtMentionEvents,
      telemetry,
    );
    options.ideMcpServer.activateMcpServer(httpServer, authToken, context, output).catch((error) => {
      output.error("Failed to start MCP server:", error);
      vscode.window.showErrorMessage(`Failed to start MCP server: ${error}`);
    });
    context.subscriptions.push({
      dispose: () => {
        void dispose().catch((error) => {
          output.error("Error disposing MCP server:", error);
        });
      },
    });
  } catch (error) {
    output.error("Error during extension activation:", error);
    vscode.window.showErrorMessage(`Failed to activate Gode Code extension: ${error}`);
  }
}
