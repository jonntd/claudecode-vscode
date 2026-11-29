/**
 * CLI 流帧分类器与协议杂项 —— 还原自 vendor/bundle.pretty.js。
 *
 * 来源行区间：
 *   - 122306-122434  lQ/zqe/Gqe/Wqe/qir/Kqe/uQ/qqe/Ll/Vqe/Yqe/Zqe/dQ/Xqe/Jqe/Qqe
 *                    （result/system/command_lifecycle 唤醒判定、未完成命令 uuid 跟踪、
 *                     后台任务计数、编辑指标 editsAccepted/Declined、hook 事件过滤）
 *   - 122437-122461  dF/Yir/Gyo/e8e/t8e/n8e（CLI→扩展 MCP 通知 schema：experiment_gates/
 *                    file_updated/admin_limit_request/log_event）
 *   - 122470-122530  Zir 常量、pQ/fQ/Qir（内存文件身份，供 cliBridgeManager 复用）、
 *                    r8e/esr/tsr/nsr（权限更新校验）、o8e/rsr/osr（斜杠命令校验）、
 *                    isr/i8e（权限模式校验）、ssr（直连遥测事件名白名单）
 *   - 122531-122551  tv（withAbortSignal）、gQ、Np（LoginCancelled）
 *   - 122556-122561  fF（gitFailureMessage）
 *   - 111094-111186  Il/oa/uk/h5e（登录失败错误、错误字符串化、task-notification 结果、
 *                    引擎 UI system subtype 白名单）—— 引用区
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   lQ→shouldWakeFromFrame        zqe→shouldRestFromFrame
 *   Gqe→updateQueuedCommandUuids  Wqe→countRunningBackgroundTasks
 *   qir→processExitCodeOf         Vir→EXIT_CODE_UINT32_MAX  Kqe→exitAtIdleTurnBoundary
 *   uQ→thinkingTokensConfig       cQ→DEFAULT_THINKING_BUDGET_TOKENS
 *   qqe→EDIT_TOOL_NAMES           Ll→editMetrics            Vqe→getEditMetrics
 *   Yqe→noteSessionListMetrics    Zqe→notePermissionDecision
 *   dQ→autoAcceptedEditToolUseIds Xqe→trackEditAutoAccepts
 *   Jqe→isInternalHookFrame       Qqe→trackUserPromptSubmitHooks
 *   uk→isTaskNotificationResult   h5e→isEngineUiSystemSubtype
 *   dF→GATES_RECORD_SCHEMA（无 zod，收窄为类型）Yir→EXPERIMENT_GATES_NOTIFICATION
 *   Gyo→FILE_UPDATED_NOTIFICATION e8e→createCliNotificationBridge
 *   t8e→sendAdminLimitRequest     n8e→sendCliLogEvent
 *   Zir→READ_OWN_PROCESS_TOKEN_DELAY_MS
 *   pQ→isSoleLinkFreeFile         fQ→fileIdentityOf        Qir→sameFileIdentity
 *   r8e→isPermissionBehavior      esr→PERMISSION_DESTINATIONS
 *   tsr→FROZEN_DEFAULT_SETMODE    nsr→isOfferedPermissionUpdate
 *   o8e→SUPPORTED_DIALOG_KINDS    rsr→SLASH_COMMAND_RE     osr→isOpenClaudeInTerminalRequest
 *   isr→KNOWN_PERMISSION_MODES    i8e→isPermissionMode
 *   ssr→DIRECT_TELEMETRY_EVENT_NAMES
 *   tv→withAbortSignal            Np→LoginCancelled        gQ→hasAuthUrlToDeliver
 *   fF→gitFailureMessage          Il→LoginFailureError     oa→errorSummary
 *   MKe→isMathRenderingEvent
 */

import * as crypto from "crypto";

/* ------------------------------------------------------------------ */
/* 小工具（原始 91-120 区间的通用助手，本地最小还原）                     */
/* ------------------------------------------------------------------ */

/** 恒等字符串（原始符号: ew/ly @97；仅归一 undefined） */
export function identityString(value: unknown): string | undefined {
  return value == null ? undefined : (value as string);
}

/** 错误对象上的 string 属性（原始符号: hl @52762） */
export function errorStringProperty(error: unknown, key: string): string | undefined {
  const value =
    typeof error === "object" && error !== null && Object.hasOwn(error, key)
      ? Reflect.get(error, key)
      : undefined;
  return typeof value === "string" ? value : undefined;
}

/** 错误码读取（原始符号: ge @115） */
export function errorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return undefined;
}

/** errorCode 的别名（本文件族内部惯用名） */
export const errorCodeOf = errorCode;

/** 计数（原始符号: gr @3056） */
export function countWhere<T>(items: Iterable<T>, predicate: (item: T) => boolean): number {
  let n = 0;
  for (const item of items) n += +!!predicate(item);
  return n;
}

/** 去重（原始符号: ao @3061） */
export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/** 16 字节随机 hex id（原始符号: Yo @111333） */
export function randomRequestId(): string {
  return crypto.randomBytes(16).toString("hex");
}

/* ------------------------------------------------------------------ */
/* 帧分类器（原始 122306-122383）                                       */
/* ------------------------------------------------------------------ */

/** CLI 帧的最小面（SDK query 产出的流帧）。 */
export type CliFrame = Record<string, unknown> & { type?: string; subtype?: string };

/**
 * 单帧之后是否允许回合视为完成（原始符号: lQ @122306）。
 * 判定顺序忠实原实现：result（无错误且无未完成命令与后台任务）→
 * session_state_changed idle → command_lifecycle 终态 → background_tasks_changed 清零 →
 * prompt_suggestion/标题/ui_ 类/commands_changed/slack_tag_*（透传当前状态）。
 */
export function shouldWakeFromFrame(
  turnComplete: boolean,
  frame: CliFrame,
  outstandingCount: number,
  backgroundTasks: number,
): boolean {
  if (frame.type === "result") return frame.is_error !== true && outstandingCount === 0 && backgroundTasks === 0;
  if (frame.type === "system" && frame.subtype === "session_state_changed")
    return frame.state === "idle" ? turnComplete : false;
  if (frame.type === "command_lifecycle")
    return frame.state === "completed" ||
      frame.state === "cancelled" ||
      frame.state === "discarded" ||
      frame.state === "refused"
      ? turnComplete
      : false;
  if (frame.type === "system" && frame.subtype === "background_tasks_changed") return backgroundTasks === 0 ? turnComplete : false;
  if (
    frame.type === "prompt_suggestion" ||
    (frame.type === "system" && frame.subtype === "session_title_changed") ||
    (frame.type === "system" && (isEngineUiSystemSubtype(frame.subtype) || frame.subtype === "commands_changed")) ||
    (frame.type === "system" &&
      (frame.subtype === "slack_tag_status" ||
        frame.subtype === "slack_tag_activity" ||
        frame.subtype === "slack_tag_sign_in" ||
        frame.subtype === "slack_tag_title"))
  ) {
    return turnComplete;
  }
  return false;
}

/**
 * 单帧之后是否允许回到 atRest（原始符号: zqe @122325）。
 * 在 lQ 之上叠加：auth_status 完成 / rate_limit_event / status 清空 /
 * commands_changed / hook_* 也允许回到休息态；result 一律按无错误处理。
 */
export function shouldRestFromFrame(
  atRest: boolean,
  frame: CliFrame,
  outstandingCount: number,
  backgroundTasks: number,
): boolean {
  if (
    (frame.type === "auth_status" && frame.isAuthenticating === false) ||
    frame.type === "rate_limit_event" ||
    (frame.type === "system" &&
      ((frame.subtype === "status" && frame.status === null) ||
        frame.subtype === "commands_changed" ||
        (typeof frame.subtype === "string" && frame.subtype.startsWith("hook_")) === true))
  ) {
    return atRest;
  }
  return shouldWakeFromFrame(
    atRest,
    frame.type === "result" ? { ...frame, is_error: false } : frame,
    outstandingCount,
    backgroundTasks,
  );
}

/**
 * 未完成命令 uuid 集合跟踪（原始符号: Gqe @122338）。
 * command_lifecycle 的 queued 加入、终态移除；result 移除其 user_message_uuid。
 */
export function updateQueuedCommandUuids(set: Set<string>, frame: CliFrame): void {
  if (frame.type === "result") {
    if (typeof frame.user_message_uuid === "string") set.delete(frame.user_message_uuid);
    return;
  }
  if (frame.type !== "command_lifecycle" || typeof frame.command_uuid !== "string") return;
  if (frame.state === "queued") set.add(frame.command_uuid);
  else if (
    frame.state === "started" ||
    frame.state === "completed" ||
    frame.state === "cancelled" ||
    frame.state === "discarded" ||
    frame.state === "refused"
  ) {
    set.delete(frame.command_uuid);
  }
}

/** 后台任务计数（原始符号: Wqe @122353）：tasks 全为 ambient 之外的任务数，缺省 1。 */
export function countRunningBackgroundTasks(frame: CliFrame): number {
  if (!Array.isArray(frame.tasks)) return 1;
  return countWhere(frame.tasks as unknown[], (task) => task === null || typeof task !== "object" || (task as Record<string, unknown>).ambient !== true);
}

/** result 帧里进程非零退出码（原始符号: qir @122357）。 */
function processExitCodeOf(error: unknown): number | undefined {
  if (error === null || typeof error !== "object") return;
  const { errorClass, exitCode } = error as { errorClass?: unknown; exitCode?: unknown };
  if (errorClass !== "process_exited_nonzero") return;
  return typeof exitCode === "number" ? exitCode : undefined;
}

/** 原始符号: Vir @122364 = 4294967295（CLI 崩溃时以 UINT32_MAX 退出） */
export const EXIT_CODE_UINT32_MAX = 4294967295;

/**
 * 流读取以"回合空闲边界上的崩溃"结束时是否压掉横幅
 * （原始符号: Kqe @122365）。
 */
export function exitAtIdleTurnBoundary(turnComplete: boolean, error: unknown): boolean {
  const code = processExitCodeOf(error);
  return turnComplete && code === EXIT_CODE_UINT32_MAX;
}

/* ------------------------------------------------------------------ */
/* 思考档位（原始 122368-122373）                                       */
/* ------------------------------------------------------------------ */

/** 默认思考预算（原始符号: cQ @122368 = 31999） */
export const DEFAULT_THINKING_BUDGET_TOKENS = 31999;

/**
 * 思考档位 → CLI setMaxThinkingTokens 参数（原始符号: uQ @122369）。
 * off → disabled；其余 enabled（display 在开启思考摘要或默认开时为 "summarized"）。
 */
export function thinkingTokensConfig(
  level: string | undefined,
  showSummaries: boolean | undefined,
  defaultOn: boolean,
): { type: "disabled" } | { type: "enabled"; budgetTokens: number; display?: "summarized" } {
  if (level === "off") return { type: "disabled" };
  return { type: "enabled", budgetTokens: DEFAULT_THINKING_BUDGET_TOKENS, display: (showSummaries ?? defaultOn) ? "summarized" : undefined };
}

/* ------------------------------------------------------------------ */
/* 编辑指标（原始 122371-122425）                                       */
/* ------------------------------------------------------------------ */

/** 计入编辑指标的工具名（原始符号: qqe） */
export const EDIT_TOOL_NAMES = ["Edit", "Write"];

/** 会话/编辑聚合指标（原始符号: Ll） */
export interface EditMetrics {
  totalSessions: number;
  recentSessions: number;
  editsAccepted: number;
  editsAutoAccepted: number;
  editsDeclined: number;
}

/** 原始符号: Ll 初始值（模块级单例） */
export const EDIT_METRICS_INIT: EditMetrics = {
  totalSessions: 0,
  recentSessions: 0,
  editsAccepted: 0,
  editsAutoAccepted: 0,
  editsDeclined: 0,
};

let editMetrics: EditMetrics = { ...EDIT_METRICS_INIT };

/** 原始符号: Vqe @122374 —— 读快照 */
export function getEditMetrics(): EditMetrics {
  return editMetrics;
}

/** 原始符号: Yqe @122377 —— 会话列表构建后更新 total/recent（窗口 7 天） */
export function noteSessionListMetrics(sessions: { lastModified?: number }[]): void {
  const now = Date.now();
  const windowMs = 604800000;
  const cutoff = now - 604800000;
  const total = sessions.length;
  const recent = sessions.filter((s) => (s.lastModified ?? 0) >= cutoff).length;
  editMetrics = { ...editMetrics, totalSessions: total, recentSessions: recent };
}

/**
 * 权限应答后的编辑指标（原始符号: Zqe @122388）。
 * Edit/Write 的 allow 计 editsAccepted、deny 计 editsDeclined。
 */
export function notePermissionDecision(toolName: string, result: { result: { behavior?: string } }): void {
  if (EDIT_TOOL_NAMES.includes(toolName)) {
    if (result.result.behavior === "allow") {
      editMetrics = { ...editMetrics, editsAccepted: editMetrics.editsAccepted + 1 };
    } else {
      editMetrics = { ...editMetrics, editsDeclined: editMetrics.editsDeclined + 1 };
    }
  }
}

/** 本窗口内已自动放行的 Edit/Write tool_use id（原始符号: dQ） */
const autoAcceptedEditToolUseIds = new Set<string>();

/**
 * 从流帧里跟踪"用户直接接受"之外被自动放行的编辑
 * （原始符号: Xqe @122395）：assistant 的 tool_use 记账，
 * user 的非错误 tool_result 销账并计 editsAutoAccepted。
 */
export function trackEditAutoAccepts(frame: CliFrame): void {
  if (frame.type === "assistant" && Array.isArray((frame.message as { content?: unknown[] } | undefined)?.content)) {
    for (const block of (frame.message as { content: unknown[] }).content) {
      const b = block as { type?: string; name?: string; id?: string };
      if (b.type === "tool_use" && EDIT_TOOL_NAMES.includes(b.name as string)) autoAcceptedEditToolUseIds.add(b.id as string);
    }
  }
  if (frame.type === "user" && Array.isArray((frame.message as { content?: unknown[] } | undefined)?.content)) {
    for (const block of (frame.message as { content: unknown[] }).content) {
      const b = block as { type?: string; is_error?: boolean; tool_use_id?: string };
      if (b.type === "tool_result" && !b.is_error && autoAcceptedEditToolUseIds.has(b.tool_use_id as string)) {
        editMetrics = { ...editMetrics, editsAutoAccepted: editMetrics.editsAutoAccepted + 1 };
        autoAcceptedEditToolUseIds.delete(b.tool_use_id as string);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* hook 事件过滤与跟踪（原始 122412-122435）                            */
/* ------------------------------------------------------------------ */

/**
 * 应当整帧丢弃的内部 hook 帧（原始符号: Jqe @122412）：
 * system 的 hook_started/hook_progress/hook_response 且 hook_event
 * 不在宿主关心的 hook 事件表里。
 */
export function isInternalHookFrame(
  frame: CliFrame,
  isHostHookEvent: (hookEvent: unknown) => boolean,
): boolean {
  return (
    frame.type === "system" &&
    (frame.subtype === "hook_started" || frame.subtype === "hook_progress" || frame.subtype === "hook_response") &&
    !(typeof frame.hook_event === "string" && isHostHookEvent(frame.hook_event))
  );
}

/**
 * UserPromptSubmit hook 打开集合跟踪（原始符号: Qqe @122419）。
 * 顶层（parent_tool_use_id 为空）的 result/init/assistant/stream_event 清空集合。
 */
export function trackUserPromptSubmitHooks(open: Set<string>, frame: CliFrame): void {
  if (
    frame.type === "result" ||
    (frame.type === "system" && frame.subtype === "init") ||
    ((frame.type === "assistant" || frame.type === "stream_event") && (frame.parent_tool_use_id ?? null) === null)
  ) {
    open.clear();
    return;
  }
  if (frame.type !== "system" || frame.hook_event !== "UserPromptSubmit" || typeof frame.hook_id !== "string") return;
  if (frame.subtype === "hook_started") open.add(frame.hook_id);
  else if (frame.subtype === "hook_response") open.delete(frame.hook_id);
}

/* ------------------------------------------------------------------ */
/* 杂项帧谓词                                                          */
/* ------------------------------------------------------------------ */

/** task-notification 派生的空 result（原始符号: uk @111142） */
export function isTaskNotificationResult(frame: CliFrame): boolean {
  return (
    frame.type === "result" && frame.num_turns === 0 && (frame.origin as { kind?: string } | undefined)?.kind === "task-notification"
  );
}

/** 引擎 UI 相关 system subtype 白名单（原始符号: h5e @111179） */
const ENGINE_UI_SYSTEM_SUBTYPES = new Set([
  "ui_toast",
  "ui_status",
  "ui_log",
  "ui_invalidate",
  "ui_panes",
  "ui_placed",
  "ui_scroll",
  "ui_focus",
]);

export function isEngineUiSystemSubtype(subtype: unknown): boolean {
  return typeof subtype === "string" && ENGINE_UI_SYSTEM_SUBTYPES.has(subtype);
}

/** math 渲染打点事件（原始符号: MKe @110177） */
export function isMathRenderingEvent(eventName: string): boolean {
  return eventName === "math_rendering_drawn" || eventName === "math_rendering_refused";
}

/* ------------------------------------------------------------------ */
/* CLI→扩展 MCP 通知（原始 122437-122461）                              */
/* ------------------------------------------------------------------ */

/** 通知方法名（与 CLI 侧契约一致，原始 @122438-122442） */
export const METHOD_EXPERIMENT_GATES = "experiment_gates";
export const METHOD_FILE_UPDATED = "file_updated";
export const METHOD_ADMIN_LIMIT_REQUEST = "admin_limit_request";
export const METHOD_LOG_EVENT = "log_event";

/** 帧序：本窗口的 Claude 进程启动 token 读取重试延迟（原始符号: Zir @122462 = 250ms） */
export const READ_OWN_PROCESS_TOKEN_DELAY_MS = 250;

/**
 * 进程内存文件句柄：仍是"无链接的普通文件"才保留（原始符号: pQ @122463）。
 */
export function isSoleLinkFreeFile(stat: { isFile(): boolean; nlink?: bigint }): boolean {
  return stat.isFile() && stat.nlink === 1n;
}

/** 文件身份（原始符号: fQ @122464） */
export interface FileIdentity {
  dev: number;
  ino: number;
}

export function fileIdentityOf(stat: { dev: number; ino: number }): FileIdentity {
  return { dev: stat.dev, ino: stat.ino };
}

export function sameFileIdentity(a: FileIdentity, b: FileIdentity): boolean {
  return a.dev === b.dev && a.ino === b.ino;
}

/* ------------------------------------------------------------------ */
/* 权限更新 / 斜杠命令 / 权限模式校验（原始 122468-122530）              */
/* ------------------------------------------------------------------ */

/** 合法的权限规则行为（原始符号: r8e @122467） */
export function isPermissionBehavior(behavior: unknown): boolean {
  return behavior === "allow" || behavior === "deny" || behavior === "ask";
}

/** 权限更新可落盘的 destination（原始符号: esr @122468） */
export const PERMISSION_DESTINATIONS: Record<string, boolean> = {
  userSettings: true,
  projectSettings: true,
  localSettings: true,
  session: true,
  cliArg: true,
};

/** 默认 setMode 更新（原始符号: E5e/tsr） */
export const FROZEN_DEFAULT_SETMODE = Object.freeze({ type: "setMode", mode: "default", destination: "session" });

/** 稳定序列化（原始符号: Yu @115915：对象键排序后 JSON.stringify） */
export function sortedStableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, item) =>
    typeof item === "object" && item !== null && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}

/**
 * 权限更新是否在本次提示里提供过（原始符号: nsr @122470）。
 * setMode 按完整更新比对；其余按 destination 限定后比对。
 */
export function isOfferedPermissionUpdate(update: unknown, offered: unknown[]): boolean {
  if (typeof update !== "object" || update === null) return false;
  const serialized = sortedStableStringify(update);
  if (serialized === sortedStableStringify(FROZEN_DEFAULT_SETMODE)) return true;
  const destination = "destination" in update ? (update as { destination?: unknown }).destination : undefined;
  return offered.some((o) =>
    (o as { type?: string }).type === "setMode"
      ? serialized === sortedStableStringify(o)
      : typeof destination === "string" &&
        Object.hasOwn(PERMISSION_DESTINATIONS, destination) &&
        serialized === sortedStableStringify({ ...(o as Record<string, unknown>), destination }),
  );
}

/** CLI 支持的用户对话框种类（原始符号: o8e @122492，含空数组展开原样保留） */
export const SUPPORTED_DIALOG_KINDS = [
  "refusal_fallback_prompt",
  "fable_overage_consent_prompt",
  "auto_mode_server_fallback",
  ...([] as string[]),
];

/** 斜杠命令名（原始符号: rsr） */
const SLASH_COMMAND_RE = /^\/[a-z][a-z-]{0,63}$/;

/** 会话 id（uuid）校验（原始符号: cn @26100） */
const SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isSessionId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return SESSION_ID_RE.test(value) ? value : null;
}

/**
 * open_claude_in_terminal 请求白名单校验（原始符号: osr @122495）。
 * 只允许裸斜杠命令与 `--resume <uuid>`。
 */
export function isOpenClaudeInTerminalRequest(request: { prompt?: unknown; args?: unknown }): boolean {
  const { prompt, args } = request;
  const promptOk = prompt === undefined || (typeof prompt === "string" && SLASH_COMMAND_RE.test(prompt));
  const argsOk =
    args === undefined ||
    (Array.isArray(args) &&
      (args.length === 0 ||
        (args.length === 2 && args[0] === "--resume" && isSessionId(args[1]) !== null)));
  return promptOk && argsOk;
}

/** 宿主认识的权限模式（原始符号: isr/i8e @122529-122530） */
const KNOWN_PERMISSION_MODES: Record<string, boolean> = {
  default: true,
  acceptEdits: true,
  bypassPermissions: true,
  plan: true,
  dontAsk: true,
  auto: true,
};

export function isPermissionMode(mode: unknown): boolean {
  return typeof mode === "string" && Object.hasOwn(KNOWN_PERMISSION_MODES, mode);
}

/* ------------------------------------------------------------------ */
/* 直连遥测事件白名单（原始 ssr @122517）                               */
/* ------------------------------------------------------------------ */

export const DIRECT_TELEMETRY_EVENT_NAMES = [
  "session_list_loaded",
  "session_list_load_failed",
  "session_load_initiated",
  "session_load_completed",
  "resume_precheck",
  "claude_spawn_failed",
  "claude_start_recovered",
  "claude_subprocess_exited_unexpectedly",
  "panel_load_failed",
];

/* ------------------------------------------------------------------ */
/* withAbortSignal / LoginCancelled / gitFailureMessage                */
/* ------------------------------------------------------------------ */

/** 登录取消（原始符号: Np @122551） */
export class LoginCancelled extends Error {
  constructor(reason: unknown) {
    super(typeof reason === "string" && reason !== "" ? reason : "Login cancelled");
    this.name = "LoginCancelled";
  }
}

/**
 * 把 Promise 与 AbortSignal 关联（原始符号: tv @122531）。
 * 已中止直接拒绝；否则 abort 时 reject(Np)，完成时移除监听。
 */
export function withAbortSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    promise.catch(() => {});
    return Promise.reject(new LoginCancelled(signal.reason));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new LoginCancelled(signal.reason));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/** 登录载荷是否携带可下发的 URL（原始符号: gQ @122550） */
export function hasAuthUrlToDeliver(payload: { manualUrl?: unknown; gatewayCode?: unknown } | undefined | null): boolean {
  return payload?.manualUrl !== undefined || payload?.gatewayCode !== undefined;
}

/** git 子进程失败的人类可读原因（原始符号: fF @122556） */
export function gitFailureMessage(result: { stderr: unknown; exitCode: unknown }, trimStderr: (stderr: string) => string | undefined): string {
  const stderr = typeof result.stderr === "string" ? result.stderr.trim() : "";
  return (
    trimStderr(stderr) ||
    (result.exitCode === -1 ? "git did not finish in time" : "git could not be started, or failed without saying why")
  );
}

/* ------------------------------------------------------------------ */
/* 登录失败错误（原始 Il/oa @111094-111103，引用区）                     */
/* ------------------------------------------------------------------ */

/** 登录/网关登录失败错误（原始符号: Il @111094，无附加字段） */
export class LoginFailureError extends Error {}

/** 错误的人类可读摘要（原始符号: oa @111095：`Name (<string(len)>)` 防注入格式） */
export function errorSummary(error: unknown): string {
  try {
    if (error instanceof Error) {
      const name = /^[A-Za-z_$][\w$.]{0,63}$/.test(error.name) ? error.name : `<string(${error.name.length})>`;
      return `${name} (<string(${error.message.length})>)`;
    }
    if (typeof error === "string") return `<string(${error.length})>`;
    if (error === null) return "<null>";
    if (Array.isArray(error)) return `<array(${error.length})>`;
    return `<${typeof error}>`;
  } catch {
    return "<error>";
  }
}

/* ------------------------------------------------------------------ */
/* CLI→扩展 MCP 桥（原始 e8e/t8e/n8e @122444-122459）                   */
/* ------------------------------------------------------------------ */

/**
 * 实验门控通知（原始符号: Yir @122438）——原为 zod schema，
 * 此处保留方法名与参数形状常量（校验交由注入的 MCP 对）。
 */
export const EXPERIMENT_GATES_NOTIFICATION = {
  method: METHOD_EXPERIMENT_GATES,
  params: { gates: {} as Record<string, unknown> },
} as const;

/** file_updated 通知（原始符号: Gyo @122439） */
export const FILE_UPDATED_NOTIFICATION = {
  method: METHOD_FILE_UPDATED,
  params: { filePath: "", oldContent: null as string | null, newContent: null as string | null },
} as const;

/** 进程内 MCP 服务器对的最小面（原始 M1 @90643 创建，注入替代） */
export interface CliMcpPairLike {
  instance: {
    server: {
      setNotificationHandler(pattern: { method: string }, handler: (notification: { params: Record<string, unknown> }) => void | Promise<void>): unknown;
      notification(message: { method: string; params: unknown }): Promise<void>;
    };
  };
}

/** MCP 对工厂（原始符号: M1 @90643；由宿主注入） */
export type McpPairFactory = (options: { name: string; version: string }) => CliMcpPairLike;

/**
 * CLI→扩展通知桥（原始符号: e8e @122444）。
 * 创建 {name:"claude-vscode", version:"2.1.317"} 的进程内 MCP 对，
 * 注册 experiment_gates 与 file_updated 通知处理器，并把 instance 交给
 * registerServer 以挂载扩展侧工具。
 */
export function createCliNotificationBridge(
  createMcpPair: McpPairFactory,
  onExperimentGates: (gates: Record<string, unknown>) => void,
  onFileUpdated: (filePath: string, oldContent: string | null | undefined, newContent: string | null | undefined) => void,
  registerServer: (instance: CliMcpPairLike["instance"]) => void,
): CliMcpPairLike {
  const pair = createMcpPair({ name: "claude-vscode", version: "2.1.317" });
  pair.instance.server.setNotificationHandler(
    { method: METHOD_EXPERIMENT_GATES } as never,
    async (notification) => {
      const { gates } = notification.params as { gates: Record<string, unknown> };
      onExperimentGates(gates);
    },
  );
  pair.instance.server.setNotificationHandler(
    { method: METHOD_FILE_UPDATED } as never,
    async (notification) => {
      const params = notification.params as { filePath: string; oldContent: string | null; newContent: string | null };
      onFileUpdated(params.filePath, params.oldContent, params.newContent);
    },
  );
  registerServer(pair.instance);
  return pair;
}

/** 请求管理限额提升（原始符号: t8e @122458） */
export function sendAdminLimitRequest(pair: CliMcpPairLike): void {
  pair.instance.server.notification({ method: METHOD_ADMIN_LIMIT_REQUEST, params: {} }).catch(() => {});
}

/** 转发 log_event（原始符号: n8e @122459） */
export function sendCliLogEvent(pair: CliMcpPairLike, eventName: string, eventData: unknown): void {
  pair.instance.server
    .notification({ method: METHOD_LOG_EVENT, params: { eventName, eventData } })
    .catch(() => {});
}
