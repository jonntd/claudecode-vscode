/**
 * 共享类型 —— 还原的会话/面板/协议领域类型。
 *
 * 命名约定：每个类型标注原始压缩符号与 bundle.pretty.js 行号区间；
 * 可观察的字符串字面量（判别字段值）与原 bundle 完全一致。
 */

import * as vscode from "vscode";

/** 会话标识（原始 Rd@45657：`remote:` 前缀表示远程会话） */
export type SessionKey = string;

export const REMOTE_SESSION_PREFIX = "remote:";

/** 会话键 → 去除 remote: 前缀的纯 ID（原始 Od@45672：**非 remote: 前缀返回
 *  undefined**、前缀后为空也返回 undefined——与原版 Phe@185782 同形）。
 *  ⚠️ 此前误转写为"非前缀返回原键"→ isPlainSessionKey 的 `=== void 0` 判定
 *  恒 false → isSessionId/sessionIdValidator 拒掉一切合法会话 id → 侧栏点
 *  会话行 open_in_editor 被 validator 静默吞（真机 2026-11-20 实锤，探针
 *  复现 executeCommand 零调用）。panelController.stripRemotePrefixOf 与
 *  memoryFsProvider.localSessionKeyOrUndefined 此前各自内联了正确语义。 */
export function stripRemotePrefix(key: SessionKey): string | undefined {
  return key.startsWith(REMOTE_SESSION_PREFIX) ? key.slice(REMOTE_SESSION_PREFIX.length) || undefined : undefined;
}

/** 权限模式（原始 XT/权限模式表@40885 与 96291；VSCode 侧使用子集） */
export type PermissionMode =
  | "default"
  | "acceptEdits"
  | "plan"
  | "bypassPermissions"
  | "dontAsk"
  | "auto";

/** 设置作用域（原始@40889：uj isSettingScope） */
export type SettingScope = "userSettings" | "projectSettings" | "localSettings";

/** 归档类别（原始 Tae@40893） */
export type ArchiveCategory = "unloadable" | "legacy" | "twins" | "not-a-list";

/** 面板启动打点阶段（原始 xae PANEL_BOOT_STAGES@40871-40882） */
export const PANEL_BOOT_STAGES = [
  "panel_boot",
  "sidebar_mount",
  "refresh_button",
  "sessions_dialog",
  "activate",
  "connection",
  "state_sync",
  "state_sync_retry",
  "archive_sync",
  "live_elsewhere_sync",
  "store_sync",
] as const;
export type PanelBootStage = (typeof PANEL_BOOT_STAGES)[number];

/** teleport 事件（原始 Slt discriminated union@45774-45777） */
export type TeleportEvent =
  | { kind: "teleport_resolved"; sessionId: string }
  | { kind: "teleport_abandoned"; sessionId: string }
  | { kind: "restore_declined"; sessionId: string };

/** 面板角标状态（原始 UXe/FXe/$Xe@132505 附近归并逻辑） */
export type TabBadgeState = "pending" | "done" | "plain";

/** 面板加载失败原因（原始 panel_load_failed 消息@132466 MXe 白名单） */
export type PanelLoadFailureReason =
  | "not_delivered"
  | "syntax_error"
  | "exception"
  | "never_started";

export interface PanelLoadFailedMessage {
  type: "panel_load_failed";
  reason: PanelLoadFailureReason;
  detail?: string;
  line?: number;
  column?: number;
  recovered?: boolean;
}

/** 面板加载失败后的用户动作 */
export interface PanelLoadFailureActionMessage {
  type: "panel_load_failure_action";
  action: "reload_window" | "show_logs";
}

/**
 * webview ↔ 宿主 RPC 信封（原始 mn.fromClient/receive@136168）。
 * 所有消息都携带 channelId；request/response 用 requestId 配对。
 */
export interface RpcRequest {
  type: "request";
  channelId: string;
  requestId: string;
  request: { method: string; params?: unknown };
}

export interface RpcResponse {
  type: "response";
  channelId: string;
  requestId: string;
  response: { result?: unknown; error?: unknown };
}

export interface RpcNotification {
  type: "notification";
  channelId: string;
  notification: { method: string; params?: unknown };
}

export type RpcEnvelope = RpcRequest | RpcResponse | RpcNotification;

/**
 * 宿主可处理的 webview 请求方法（原始 mn.processRequest@136367；
 * 其余方法透传给 Dm 基类 → CLI/SDK 通道）。
 */
export type HostRequestMethod =
  | "get_current_selection"
  | "new_conversation_tab"
  | "open_in_editor"
  | "rename_tab"
  | "update_session_state"
  | "set_session_unread"
  | "update_panel_host_session"
  | "archive_session"
  | "unarchive_session"
  | "unarchive_sessions"
  | "show_notification";

/** 宿主 → webview 通知方法（原始 136126-137483 区间 fire 的通知） */
export type HostNotificationMethod =
  | "selection_changed"
  | "document_closed"
  | "focus_last_message"
  | "focus_input"
  | "create_new_conversation"
  | "activate_session"
  | "toggle_dictation"
  | "open_plugins_dialog"
  | "open_account_usage_dialog"
  | "font_configuration_changed"
  | "visibility_changed"
  | "close_channel"
  | "speech_to_text_message"
  | "plan_comment"
  | "speech_audio_level";

/** 会话元数据（列表/恢复用；原始 O1 parseSessionMeta@84517） */
export interface SessionMeta {
  sessionId: string;
  summary?: string;
  customTitle?: string;
  aiTitle?: string;
  gitBranch?: string;
  cwd?: string;
  tag?: string;
  createdAt?: number;
  firstPrompt?: string;
}

/** 会话未读/归档等 UI 状态（原始 I6 ExtensionState@56368 内的会话列表状态） */
export interface SessionUiState {
  unread?: boolean;
  archived?: boolean;
  collapsed?: boolean;
  filter?: string;
}

/** 文档关闭事件载荷（原始 ryr@143432 documentClosed emitter） */
export interface DocumentClosedEvent {
  filePath: string;
  uri: string;
}

/** 临时文件提供者契约（mn 构造参数中的三个 tempFileProvider） */
export interface TempFileProvider {
  scheme: string;
  /** 写入内容并返回可打开的 URI */
  create(content: string, suffix?: string): vscode.Uri;
  /** 释放此前创建的资源 */
  dispose(uri: vscode.Uri): void;
}
