/**
 * 常量表 —— 从压缩 bundle 中还原的可观察常量（字符串值逐一对照原 bundle 校对）。
 *
 * 还原说明：所有值都是从 bundle.pretty.js 中原样提取的可观察常量（命令名、
 * viewType、URI scheme、遥测事件名等），这些字符串是与 VSCode / CLI / webview
 * 的契约面，改动会破坏兼容性。每个常量后标注原始压缩符号与所在行号。
 */

/** 扩展版本号（package.json version，硬编码于 bundle 122433/130946） */
export const EXTENSION_VERSION = "2.1.317";

/** 请求 UA（原始符号见 136474 附近 spawnClaude） */
export const USER_AGENT = `claude-code-vscode/${EXTENSION_VERSION}`;

/** webview viewType（package.json contributes.views 与 registerWebviewPanelSerializer） */
export const VIEW = {
  /** 主编辑器面板（原始：claudeVSCodePanel，registerWebviewPanelSerializer@143169） */
  PANEL: "claudeVSCodePanel",
  /** 活动栏侧栏（旧版 VSCode，原始@143148） */
  SIDEBAR: "claudeVSCodeSidebar",
  /** 次级侧栏（VSCode ≥1.106，原始@143153） */
  SIDEBAR_SECONDARY: "claudeVSCodeSidebarSecondary",
  /** 会话列表侧栏（原始@143158） */
  SESSIONS_LIST: "claudeVSCodeSessionsList",
  /** Plan 预览面板（原始 V$@134845） */
  PLAN_PREVIEW: "claudePlanPreview",
} as const;

/**
 * 虚拟文档 URI scheme（原始常量定义于 40863-40915 区间外、消费于 141038-141198）。
 * left/right 用于 proposed diff 双栏，readonly 用于内容预览。
 */
export const SCHEME = {
  FS_LEFT: "_claude_vscode_fs_left",
  FS_RIGHT: "_claude_vscode_fs_right",
  FS_READONLY: "_claude_vscode_fs_readonly",
  /** 旧命名（原始 q3/kg/V3 推断，保留占位） */
  CLAUDE_FS_LEFT: "_claude_fs_left",
  CLAUDE_FS_RIGHT: "_claude_fs_right",
} as const;

/** 全部 VSCode 命令 ID（package.json contributes.commands；注册点见 bundle 尾部） */
export const COMMAND = {
  EDITOR_OPEN: "claude-vscode.editor.open",
  EDITOR_OPEN_LAST: "claude-vscode.editor.openLast",
  PRIMARY_EDITOR_OPEN: "claude-vscode.primaryEditor.open",
  WINDOW_OPEN: "claude-vscode.window.open",
  CREATE_WORKTREE: "claude-vscode.createWorktree",
  SIDEBAR_OPEN: "claude-vscode.sidebar.open",
  NEW_CONVERSATION: "claude-vscode.newConversation",
  REOPEN_CLOSED_SESSION: "claude-vscode.reopenClosedSession",
  UPDATE: "claude-vscode.update",
  FOCUS: "claude-vscode.focus",
  FOCUS_LAST_MESSAGE: "claude-vscode.focusLastMessage",
  BLUR: "claude-vscode.blur",
  LOGOUT: "claude-vscode.logout",
  TERMINAL_OPEN: "claude-vscode.terminal.open",
  TERMINAL_OPEN_KEYBOARD: "claude-vscode.terminal.open.keyboard",
  ACCEPT_PROPOSED_DIFF: "claude-vscode.acceptProposedDiff",
  REJECT_PROPOSED_DIFF: "claude-vscode.rejectProposedDiff",
  ACCEPT_PROPOSED_HUNK: "claude-vscode.acceptProposedHunk",
  REJECT_PROPOSED_HUNK: "claude-vscode.rejectProposedHunk",
  ACCEPT_PROPOSED_HUNK_FROM_BAR: "claude-vscode.acceptProposedHunkFromBar",
  REJECT_PROPOSED_HUNK_FROM_BAR: "claude-vscode.rejectProposedHunkFromBar",
  INSERT_AT_MENTION: "claude-vscode.insertAtMention",
  INSTALL_PLUGIN: "claude-vscode.installPlugin",
  LEGACY_ACCEPT_DIFF: "claude-code.acceptProposedDiff",
  LEGACY_REJECT_DIFF: "claude-code.rejectProposedDiff",
  LEGACY_INSERT_AT_MENTIONED: "claude-code.insertAtMentioned",
  SHOW_LOGS: "claude-vscode.showLogs",
  TOGGLE_FOCUS_VIEW: "claude-vscode.toggleFocusView",
  OPEN_WALKTHROUGH: "claude-vscode.openWalkthrough",
  MARK_SESSION_UNREAD: "claude-vscode.markSessionUnread",
  RENAME_SESSION_TAB: "claude-vscode.renameSessionTab",
  ADD_SESSION_TAB_TO_GROUP: "claude-vscode.addSessionTabToGroup",
  TOGGLE_DICTATION: "claude-vscode.toggleDictation",
} as const;

/** setContext 上下文键（原始@143093/143144/143145/143068） */
export const CONTEXT_KEY = {
  UPDATE_SUPPORTED: "claude-vscode.updateSupported",
  SESSIONS_LIST_ENABLED: "claude-vscode.sessionsListEnabled",
  PRIMARY_EDITOR_ENABLED: "claude-vscode.primaryEditorEnabled",
  DOES_NOT_SUPPORT_SECONDARY_SIDEBAR: "claude-code:doesNotSupportSecondarySidebar",
  VIEWING_PROPOSED_DIFF: "claude-vscode.viewingProposedDiff",
} as const;

/** 输出通道名（Q_r@143081 createOutputChannel("Claude VSCode", {log:true})） */
export const OUTPUT_CHANNEL_NAME = "Gode Code";

/** 状态栏（原始@143285） */
export const STATUS_BAR_TEXT = "✻ Gode Code";
export const STATUS_BAR_TOOLTIP = "打开 Gode Code";

/** comment 控制器 ID（hunk 评审，原始@59520） */
export const HUNK_COMMENT_CONTROLLER_ID = "claude-code-hunks";

/** IDE MCP 服务器（原始 Y_r@142798 附近；锁文件与鉴权见 ide/mcpServer.ts） */
export const IDE_MCP = {
  SERVER_NAME: "Claude Code VSCode MCP",
  AUTH_HEADER: "x-claude-code-ide-authorization",
  /** ~/.claude/ide/<port>.lock（原始 vre/qtt@142645） */
  LOCK_DIR: "ide",
  TRANSPORT: "ws",
} as const;

/** 语音转写端点（原始 xgr@135744） */
export const SPEECH_TO_TEXT_WS_URL =
  "wss://api.anthropic.com/api/ws/speech_to_text/voice_stream";

/** Chrome 扩展集成（原始 K9n/Y9n@109304-109440） */
export const CHROME_EXTENSION_ID = "fcoeoabgfenejglbffodgkkbkcdhcgfn";
export const CHROME_ENTRY_URL = "https://claude.ai/chrome";

/** 遥测事件名（原始 tengu_* / extension_*；对应 52639/59948/60008） */
export const TELEMETRY_EVENT = {
  EXTENSION_UPDATE_ACTIVATED: "extension_update_activated",
  EXTENSION_ACTIVATION_FAILED: "extension_activation_failed",
  PANEL_LOAD_FAILED: "panel_load_failed",
} as const;

/** 默认插件 marketplace（原始 lae@40787） */
export const DEFAULT_MARKETPLACE = {
  source: "github",
  repo: "anthropics/claude-plugins-official",
} as const;

/** 诊断日志版本字段（cc_version，诊断 JSONL） */
export const DIAGNOSTIC_CC_VERSION = "0.3.317";
