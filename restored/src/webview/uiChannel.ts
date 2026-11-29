/**
 * uiChannel —— webview 控制通道脱敏 + UI 表面协议 + Abort 合并
 * （原始符号: bundle.pretty.js 110995-111384）。
 *
 * 内容：
 *   1. webview 消息**脱敏序列化**（`DQn` —— 日志里把控制消息压成形状摘要：
 *      白名单字段保留小写名，其余 `<string(n)>/<array(n)>/<type>`；
 *      request/response/io_message 三形态分别处理，content 只留长度）
 *   2. sandbox 配置**白名单收敛**（`a5e` —— mode∈{auto-allow,regular,disabled}、
 *      allowUnsandboxedCommands、excludeCommand ≤1000，多/错字段整体拒绝）
 *   3. `claude-collab-*` tmux 会话识别（`l5e`）+ 空 turn task-notification
 *      result 判定（`uk`）
 *   4. UI 能力门（`p5e/f5e` —— ui_surface_v1 / ui_hooked_v1）+ UI 表面枚举
 *      （`uX/m5e`）+ 通知子类型集（`MQn/h5e`）
 *   5. **UI 通知协议解析**（`pX/y5e` —— panes 花名册/toast/status/log/
 *      invalidate/scroll/focus 七形态，逐字段类型闸）
 *   6. 用量限流镜像（`b5e/fX/S5e` —— five_hour/seven_day/model_scoped，
 *      resets_at 过期剔除、utilization 百分比归一）
 *   7. AbortController 族（`x5e/Pao/BQn/Iao/Dao/Lao/jQn/Nao/mX` —— 监听器
 *      上限 50、FinalizationRegistry 摘除、双信号+超时合并）
 *
 * 命名对照：
 *   OQn/PQn→CONTROL_REQUEST_FIELDS/  IQn→CONTROL_FRAME_FIELDS
 *   lX→safeLowercaseName  T_→isPlainRecord  s5e→isPrimitiveValue
 *   Uc→summarizeString    Il→（空标记错误类） oa→describeError
 *   cX→safeErrorName      k_→describeValue   _U→projectKnownFields
 *   DQn→serializeWebviewMessageForLog   yU→webviewLogPrefix（111405 后由调用方拼接）
 *   a5e→sanitizeSandboxConfig  NQn→COLLAB_SESSION_RE  l5e→isCollabTmuxSession
 *   uk→isEmptyTurnTaskNotification
 *   d5e/c5e→UI_SURFACE_V1/UI_HOOKED_V1  p5e→screensPrompts  f5e→hookedComponentsOf
 *   uX→UI_HOST_ID  m5e→UI_SURFACES  MQn→UI_NOTIFICATION_SUBTYPES  h5e→isUiNotificationSubtype
 *   g5e/_5e/dX/UQn→2048/256/16384/4000  Yr/HE→asString/asFiniteNumber
 *   FQn→focusElementOf  u5e→isScrollableSurface
 *   pX→parsePanesRoster  y5e→parseUiNotification
 *   b5e→mergeRateLimitWindows  fX→parseRateLimitWindow  S5e→parseRateLimitStatus
 *   E5e→DEFAULT_SET_MODE  w5e→UNSUPPORTED_SUBTYPE_MESSAGE
 *   x5e→makeAbortController(50)  Pao→ABORT_CLEANUP_REGISTRY
 *   BQn/Iao→ASK_WITHDRAWN  Dao→ABORT_REASONS  HQn/Lao→FALLBACK_TOMBSTONE
 *   jQn/Nao→SUBAGENT_PARK  X5→MAX_TIMER_MS  mX→mergeAbortSignals
 */

import * as crypto from "crypto";
import * as events from "events";

// ---------------------------------------------------------------------------
// 控制消息脱敏序列化（原始 OQn/PQn/IQn/lX/T_/s5e/Uc/oa/cX/k_/_U/DQn）
// ---------------------------------------------------------------------------

/** `OQn`：控制请求类型 → 允许按原名保留的字段 */
export const CONTROL_REQUEST_FIELDS: Record<string, string[]> = {
  add_mcp_server: ["name", "scope"],
  authenticate_mcp_server: ["serverName"],
  clear_mcp_server_auth: ["serverName"],
  get_plugin_options: ["pluginId"],
  install_plugin: ["pluginId"],
  reconnect_mcp_server: ["serverName"],
  refresh_marketplace: ["marketplaceId"],
  remove_marketplace: ["marketplaceId"],
  remove_mcp_server: ["name", "scope"],
  save_plugin_options: ["pluginId"],
  set_mcp_server_enabled: ["serverName"],
  set_plugin_enabled: ["pluginId"],
  submit_mcp_oauth_callback_url: ["serverName"],
  uninstall_plugin: ["pluginId"],
  update_plugin: ["pluginId"],
  // 崩溃诊断（2026-11-18）：log_event 的 eventName 需保留原名——
  // webview_uncaught_error 的崩溃消息与堆栈在 eventData，必须穿透脱敏落盘。
  // 宿主 log_event handler（cliBridgeManager dispatch）本就是 telemetry 出口。
  log_event: ["eventName"],
};

const CONTROL_REQUEST_FIELDS_MAP = new Map(Object.entries(CONTROL_REQUEST_FIELDS));

/** `IQn`：控制帧框架字段 */
export const CONTROL_FRAME_FIELDS = ["type", "channelId", "requestId", "targetRequestId", "done"];

/** `lX`：小写下划线短名（否则形状摘要） */
export function safeLowercaseName(value: unknown): string | ReturnType<typeof describeValue> {
  return typeof value === "string" && /^[a-z][a-z0-9_]{0,63}$/.test(value) ? value : describeValue(value);
}

/** `T_`：非数组普通对象 */
export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `s5e`：原始值（string/number/boolean） */
function isPrimitiveValue(value: unknown): value is string | number | boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

/** `Uc`：字符串 → `<string(n)>` */
export function summarizeString(value: unknown): string | ReturnType<typeof describeValue> {
  return typeof value === "string" ? `<string(${value.length})>` : describeValue(value);
}

/** `Il`：通道错误标记类（无附加字段） */
export class UiChannelError extends Error {}

/** `oa`：错误描述（安全名 + 消息摘要） */
export function describeError(error: unknown): string | ReturnType<typeof describeValue> {
  try {
    return error instanceof Error ? `${safeErrorName(error.name)} (${summarizeString(error.message)})` : summarizeString(error);
  } catch {
    return "<error>";
  }
}

/** `cX`：合法 JS 标识式名字 */
export function safeErrorName(value: unknown): string | ReturnType<typeof summarizeString> {
  return typeof value === "string" && /^[A-Za-z_$][\w$.]{0,63}$/.test(value) ? value : summarizeString(value);
}

/** `k_`：值形状摘要（`<null>/<array(n)>/<type>`） */
export function describeValue(value: unknown): string {
  if (value === null) return "<null>";
  if (Array.isArray(value)) return `<array(${value.length})>`;
  return `<${typeof value}>`;
}

/** `_U`：按白名单投影字段（known 名保留小写，布尔/白名单原始值原样，其余摘要） */
export function projectKnownFields(source: Record<string, unknown>, knownNames: string[], extraPrimitives: string[] = []): Record<string, unknown> {
  const projected: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    projected[key] = knownNames.includes(key)
      ? safeLowercaseName(value)
      : typeof value === "boolean" || (extraPrimitives.includes(key) && isPrimitiveValue(value))
        ? value
        : describeValue(value);
  }
  return projected;
}

/** `DQn`：webview 控制消息 → 日志安全序列化（content 只留形状与长度） */
export function serializeWebviewMessageForLog(message: unknown): string {
  try {
    if (!isPlainRecord(message)) return describeValue(message);
    const projected: Record<string, unknown> = {};
    for (const field of CONTROL_FRAME_FIELDS) {
      if (field === "type") projected.type = safeLowercaseName(message.type);
      else if (isPrimitiveValue(message[field])) projected[field] = message[field];
    }
    const { request, response } = message;
    if (message.type === "request" && isPlainRecord(request)) {
      const known = typeof request.type === "string" ? (CONTROL_REQUEST_FIELDS_MAP.get(request.type) ?? []) : [];
      projected.request = projectKnownFields(request, ["type"], known);
      // 崩溃诊断（2026-11-18）：log_event 的 eventData.message/stack 截断保留——
      // webview_uncaught_error 的崩溃消息与堆栈必须穿透脱敏落盘，否则真机崩溃
      // 只能看到 "Claude Code panel crashed" 横幅、拿不到根因。
      if (request.type === "log_event" && isPlainRecord(request.eventData)) {
        const eventData = request.eventData as Record<string, unknown>;
        const projectedRequest = projected.request as Record<string, unknown>;
        // 参数序纠正（2026-11-19 真机复盘）：projectKnownFields(source, knownNames,
        // extraPrimitives) —— knownNames 走 safeLowercaseName（会把长文本堆栈洗成
        // 小写短名）。message/stack 是自由长字符串,属 extraPrimitives（原样透传）;
        // kind 是枚举标签,属 knownNames。此前两参数写反 → 崩溃堆栈恒为 <string>,
        // 真机崩溃根因不可见。
        projectedRequest.eventData = projectKnownFields(eventData, ["kind"], ["message", "stack"]);
      }
    } else if (message.type === "response" && isPlainRecord(response)) {
      const { result } = response;
      projected.response = { ...projectKnownFields(response, ["type"]), ...(isPlainRecord(result) && { result: projectKnownFields(result, ["behavior"]) }) };
    } else if (message.type === "io_message" && isPlainRecord(message.message)) {
      const ioMessage = message.message;
      const inner = isPlainRecord(ioMessage.message) ? ioMessage.message : undefined;
      projected.message = {
        ...projectKnownFields(ioMessage, ["type", "subtype"]),
        ...(inner !== undefined && {
          content:
            typeof inner.content === "string"
              ? [`text(${inner.content.length})`]
              : Array.isArray(inner.content)
                ? inner.content.map((block) => {
                    if (!isPlainRecord(block)) return describeValue(block);
                    const kind = String(safeLowercaseName(block.type));
                    return typeof block.text === "string" ? `${kind}(${block.text.length})` : kind;
                  })
                : describeValue(inner.content),
        }),
      };
    }
    for (const key of Object.keys(message)) {
      if (!Object.hasOwn(projected, key)) {
        const value = message[key];
        projected[key] = typeof value === "boolean" ? value : describeValue(value);
      }
    }
    return JSON.stringify(projected);
  } catch {
    return "<unserializable message>";
  }
}

/** `yU` 的消息前缀（调用方拼 frame id）：Received message from webview: <serialized> */
export function webviewLogPrefix(message: unknown): string {
  return `Received message from webview: ${serializeWebviewMessageForLog(message)}`;
}

// ---------------------------------------------------------------------------
// sandbox 白名单（原始 LQn/a5e）
// ---------------------------------------------------------------------------

const SANDBOX_MODES = new Set(["auto-allow", "regular", "disabled"]);

export interface SandboxConfigCandidate {
  mode?: string;
  allowUnsandboxedCommands?: boolean;
  excludeCommand?: string;
}

/** `a5e`：sandbox 配置白名单收敛（多/错字段 → null） */
export function sanitizeSandboxConfig(value: unknown): SandboxConfigCandidate | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const result: SandboxConfigCandidate = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key === "mode" && typeof entry === "string" && SANDBOX_MODES.has(entry)) result.mode = entry;
    else if (key === "allowUnsandboxedCommands" && typeof entry === "boolean") result.allowUnsandboxedCommands = entry;
    else if (key === "excludeCommand" && typeof entry === "string" && entry.trim() !== "" && entry.length <= 1000) result.excludeCommand = entry.trim();
    else return null;
  }
  return Object.keys(result).length === 0 ? null : result;
}

// ---------------------------------------------------------------------------
// 协作会话与空 turn（原始 NQn/l5e/uk）
// ---------------------------------------------------------------------------

/** `NQn`：claude-collab 会话名（1-16 位小写字母数字） */
export const COLLAB_SESSION_RE = new RegExp("^claude-collab-[a-z0-9]{1,16}$");

export interface SpawnShape {
  executable?: unknown;
  args?: unknown;
  cwd?: unknown;
}

/** `l5e`：是否 claude-collab tmux 会话（tmux new-session -s <name>，无 cwd） */
export function isCollabTmuxSession(spawn: SpawnShape): boolean {
  const { executable, args, cwd } = spawn;
  return (
    executable === "tmux" &&
    Array.isArray(args) &&
    args.length === 3 &&
    args[0] === "new-session" &&
    args[1] === "-s" &&
    typeof args[2] === "string" &&
    COLLAB_SESSION_RE.test(args[2]) &&
    cwd === undefined
  );
}

/** `uk`：result 且 0 turn 且来源为 task-notification（不作为真实回合结束） */
export function isEmptyTurnTaskNotification(result: { type?: unknown; num_turns?: unknown; origin?: { kind?: unknown } | undefined }): boolean {
  return result.type === "result" && result.num_turns === 0 && result.origin?.kind === "task-notification";
}

// ---------------------------------------------------------------------------
// UI 能力门与表面枚举（原始 d5e/c5e/p5e/f5e/uX/m5e/MQn/h5e）
// ---------------------------------------------------------------------------

/** `d5e`：UI 表面能力标记 */
export const UI_SURFACE_V1 = "ui_surface_v1";
/** `c5e`：UI hook 组件标记前缀 */
export const UI_HOOKED_V1 = "ui_hooked_v1";

/** `p5e`：是否开启 prompts_screened_v1 */
export function screensPrompts(capabilities: unknown): boolean {
  return Array.isArray(capabilities) && capabilities.includes("prompts_screened_v1");
}

/** `f5e`：ui_hooked 组件名列表（未开 surface → "off"；开了但无 hooked → undefined） */
export function hookedComponentsOf(capabilities: unknown): string[] | "off" | undefined {
  if (!Array.isArray(capabilities) || !capabilities.includes(UI_SURFACE_V1)) return "off";
  if (!capabilities.includes(UI_HOOKED_V1)) return;
  const prefix = `${UI_HOOKED_V1}:`;
  return capabilities.flatMap((entry) => (typeof entry === "string" && entry.startsWith(prefix) ? [entry.slice(prefix.length)] : []));
}

/** `uX`：本宿主 UI id */
export const UI_HOST_ID = "vscode";

/** `m5e`：UI 表面枚举 */
export const UI_SURFACES = [
  "AbovePrompt",
  "Pane",
  "AskUserQuestion",
  "UserMessage",
  "AssistantMessage",
  "ToolUse",
  "ToolResult",
  "ToolGroup",
  "CommandOutput",
  "Spinner",
];

/** `MQn`：UI 通知子类型 */
export const UI_NOTIFICATION_SUBTYPES = new Set(["ui_toast", "ui_status", "ui_log", "ui_invalidate", "ui_panes", "ui_placed", "ui_scroll", "ui_focus"]);

/** `h5e`：是否 UI 通知子类型 */
export function isUiNotificationSubtype(value: unknown): value is string {
  return typeof value === "string" && UI_NOTIFICATION_SUBTYPES.has(value);
}

// ---------------------------------------------------------------------------
// 形状原语与通知解析（原始 g5e/_5e/dX/UQn/Yr/HE/FQn/u5e/pX/y5e）
// ---------------------------------------------------------------------------

export const TOAST_TEXT_MAX = 2048;
export const STATUS_TEXT_MAX = 256;
export const PANE_TEXT_MAX = 16384;
export const DEFAULT_TOAST_TIMEOUT_MS = 4000;

/** `Yr`：字符串原语 */
export const asString = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
/** `HE`：有限数字原语 */
export const asFiniteNumber = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

/** `FQn`：focus 元素（plugin+key 双字符串） */
function focusElementOf(value: unknown): { plugin: string; key: string } | null {
  if (typeof value !== "object" || value === null) return null;
  const plugin = asString((value as Record<string, unknown>).plugin);
  const key = asString((value as Record<string, unknown>).key);
  return plugin === undefined || key === undefined ? null : { plugin, key };
}

/** `u5e`：可滚动表面 */
function isScrollableSurface(component: unknown): boolean {
  return component === "AbovePrompt" || component === "Pane";
}

export interface PaneRosterEntry {
  id: string;
  plugin: string;
  title: string;
  closeOnEscape?: boolean;
  holdToasts?: boolean;
  backgroundColor?: string;
  rows?: number;
  columns?: number;
}

export interface PaneRoster {
  panes: PaneRosterEntry[];
  shownId: string | null;
  focusedId: string | null;
  focusRequestedId: string | null;
}

/** `pX`：ui_panes 花名册解析（逐字段类型闸） */
export function parsePanesRoster(message: unknown): PaneRoster | undefined {
  if (typeof message !== "object" || message === null) return;
  const source = message as Record<string, unknown>;
  if (!Array.isArray(source.panes)) return;
  const panes: PaneRosterEntry[] = [];
  for (const entry of source.panes) {
    if (typeof entry !== "object" || entry === null) continue;
    const pane = entry as Record<string, unknown>;
    const id = asString(pane.id);
    const plugin = asString(pane.plugin);
    if (id === undefined || plugin === undefined) continue;
    panes.push({
      id,
      plugin,
      title: asString(pane.title) ?? id,
      ...(pane.close_on_escape === true && { closeOnEscape: true }),
      ...(pane.hold_toasts === true && { holdToasts: true }),
      ...(asString(pane.background_color) !== undefined && { backgroundColor: asString(pane.background_color) }),
      ...(asFiniteNumber(pane.rows) !== undefined && { rows: asFiniteNumber(pane.rows) }),
      ...(asFiniteNumber(pane.columns) !== undefined && { columns: asFiniteNumber(pane.columns) }),
    });
  }
  return {
    panes,
    shownId: asString(source.shown_id) ?? null,
    focusedId: asString(source.focused_id) ?? null,
    focusRequestedId: asString(source.focus_requested_id) ?? null,
  };
}

export type UiNotification =
  | { kind: "toast"; uuid: string; plugin: string; text: string; timeoutMs: number }
  | { kind: "status"; uuid: string; plugin: string; text: string | null }
  | { kind: "log"; uuid: string; plugin: string; text: string }
  | { kind: "invalidate"; uuid: string; instances?: Array<{ surface: string; component: string; instanceId: string }> }
  | { kind: "panes"; uuid: string; roster: PaneRoster }
  | { kind: "scroll"; uuid: string; clientId: string; component: unknown; instanceId: string; offset: number; followEnd?: boolean }
  | { kind: "focus"; uuid: string; clientId: string; component: unknown; instanceId: string; element: { plugin: string; key: string } };

/** `y5e`：system/ui_* 通知 → 强类型形态（七子类型分派） */
export function parseUiNotification(message: unknown): UiNotification | undefined {
  if (typeof message !== "object" || message === null) return;
  const source = message as Record<string, unknown>;
  if (source.type !== "system" || typeof source.subtype !== "string") return;
  const uuid = asString(source.uuid) ?? "";
  switch (source.subtype) {
    case "ui_toast": {
      const plugin = asString(source.plugin);
      const text = asString(source.text);
      if (plugin === undefined || text === undefined) return;
      return { kind: "toast", uuid, plugin, text, timeoutMs: asFiniteNumber(source.timeout_ms) ?? DEFAULT_TOAST_TIMEOUT_MS };
    }
    case "ui_status": {
      const plugin = asString(source.plugin);
      if (plugin === undefined) return;
      return { kind: "status", uuid, plugin, text: asString(source.text) ?? null };
    }
    case "ui_log": {
      const plugin = asString(source.plugin);
      const text = asString(source.text);
      if (plugin === undefined || text === undefined) return;
      return { kind: "log", uuid, plugin, text };
    }
    case "ui_invalidate": {
      const instances = Array.isArray(source.instances)
        ? source.instances.flatMap((entry) => {
            if (typeof entry !== "object" || entry === null) return [];
            const record = entry as Record<string, unknown>;
            const surface = asString(record.surface);
            const component = asString(record.component);
            const instanceId = asString(record.instance_id);
            return surface === undefined || component === undefined || instanceId === undefined ? [] : [{ surface, component, instanceId }];
          })
        : undefined;
      return { kind: "invalidate", uuid, ...(instances !== undefined && { instances }) };
    }
    case "ui_panes": {
      const roster = parsePanesRoster(source);
      return roster === undefined ? undefined : { kind: "panes", uuid, roster };
    }
    case "ui_scroll": {
      const clientId = asString(source.client_id);
      const instanceId = asString(source.instance_id);
      const offset = asFiniteNumber(source.offset);
      if (clientId === undefined || !isScrollableSurface(source.component) || instanceId === undefined || offset === undefined) return;
      return {
        kind: "scroll",
        uuid,
        clientId,
        component: source.component,
        instanceId,
        offset,
        ...(typeof source.follow_end === "boolean" && { followEnd: source.follow_end }),
      };
    }
    case "ui_focus": {
      const clientId = asString(source.client_id);
      const instanceId = asString(source.instance_id);
      const element = focusElementOf(source);
      if (clientId === undefined || !isScrollableSurface(source.component) || instanceId === undefined || element === null) return;
      return { kind: "focus", uuid, clientId, component: source.component, instanceId, element };
    }
    default:
      return;
  }
}

// ---------------------------------------------------------------------------
// 用量限流镜像（原始 b5e/fX/S5e）
// ---------------------------------------------------------------------------

export interface RawRateLimitWindow {
  utilization?: number | null;
  resets_at?: string | null;
}

export interface ParsedRateLimitWindow {
  utilization: number;
  resetsAt?: number;
}

/** `b5e`：CLI 侧限流窗口合并（null → 删除；无 resetsAt 时不覆盖已有） */
export function mergeRateLimitWindows(
  current: Record<string, { resetsAt?: number } | undefined> | null,
  incoming: Record<string, { resetsAt?: number } | null | undefined> | undefined,
): Record<string, { resetsAt?: number }> | null | typeof current {
  if (!incoming) return current;
  const merged = { ...current };
  let changed = false;
  for (const key of ["five_hour", "seven_day", "seven_day_overage_included"]) {
    const value = incoming[key];
    if (value === null) {
      if (merged[key] !== undefined) {
        delete merged[key];
        changed = true;
      }
      continue;
    }
    if (!value || (value.resetsAt === undefined && merged[key]?.resetsAt !== undefined)) continue;
    merged[key] = value;
    changed = true;
  }
  if (!changed) return current;
  return Object.keys(merged).length === 0 ? null : merged;
}

/** `fX`：单窗口解析（utilization 百分比 → 小数；resets_at 过期/非法 → undefined） */
export function parseRateLimitWindow(window: RawRateLimitWindow | undefined | null, now: number): ParsedRateLimitWindow | undefined {
  if (!window || window.utilization === null || window.utilization === undefined || !Number.isFinite(window.utilization)) return;
  if (window.resets_at === null || window.resets_at === undefined) return { utilization: window.utilization / 100 };
  const resetsAt = Date.parse(window.resets_at);
  if (!Number.isFinite(resetsAt)) return;
  if (resetsAt <= now) return;
  return { utilization: window.utilization / 100, resetsAt: Math.round(resetsAt / 1000) };
}

export interface ParsedRateLimitStatus {
  five_hour?: ParsedRateLimitWindow | null;
  seven_day?: ParsedRateLimitWindow;
  seven_day_overage_included?: ParsedRateLimitWindow | null;
}

/** `S5e`：限流状态解析（five_hour 为 null 且 seven_day 有值 → 保持 null 语义） */
export function parseRateLimitStatus(
  status: { five_hour?: RawRateLimitWindow | null; seven_day?: RawRateLimitWindow | null; model_scoped?: Array<RawRateLimitWindow> | undefined } | undefined | null,
  now = Date.now(),
): ParsedRateLimitStatus | null {
  if (!status) return null;
  const sevenDay = parseRateLimitWindow(status.seven_day, now);
  const fiveHour = status.five_hour === null && sevenDay ? null : parseRateLimitWindow(status.five_hour, now);
  const modelScoped = status.model_scoped;
  let overageIncluded: ParsedRateLimitWindow | undefined | null;
  if (Array.isArray(modelScoped)) {
    if (modelScoped.length === 0) overageIncluded = null;
    else if (modelScoped.length === 1) overageIncluded = parseRateLimitWindow(modelScoped[0], now);
  }
  if (fiveHour === undefined && !sevenDay && overageIncluded === undefined) return null;
  return {
    ...(fiveHour !== undefined && { five_hour: fiveHour }),
    ...(sevenDay && { seven_day: sevenDay }),
    ...(overageIncluded !== undefined && { seven_day_overage_included: overageIncluded }),
  };
}

// ---------------------------------------------------------------------------
// 默认值与 Abort 合并（原始 E5e/w5e/x5e/Pao/BQn/Dao/HQn/jQn/mX）
// ---------------------------------------------------------------------------

/** `E5e`：默认 setMode 消息 */
export const DEFAULT_SET_MODE = Object.freeze({ type: "setMode", mode: "default", destination: "session" });

/** `Yo`：16 字节 hex 通道 id */
export function newChannelId(): string {
  return crypto.randomBytes(16).toString("hex");
}

/** `w5e`：不支持子类型错误文案 */
export const UNSUPPORTED_SUBTYPE_MESSAGE = "Unsupported control request subtype";

/** `x5e`：AbortController（监听器上限 50，events.setMaxListeners） */
export function makeAbortController(maxListeners = 50): AbortController {
  const controller = new AbortController();
  (events as unknown as { setMaxListeners: (n: number, signal: AbortSignal) => void }).setMaxListeners(maxListeners, controller.signal);
  return controller;
}

/** `Pao`：abort 监听器注册表（弱引用父信号，GC 时摘除） */
export const ABORT_CLEANUP_REGISTRY = new FinalizationRegistry(({ parentSignalRef, handler }: { parentSignalRef: WeakRef<AbortSignal>; handler: () => void }) => {
  parentSignalRef.deref()?.removeEventListener("abort", handler);
});

/** `BQn/Iao`：询问方撤回 */
export const ASK_WITHDRAWN_REASON = "ask-withdrawn-by-asker";
export const ASK_WITHDRAWN = new DOMException(ASK_WITHDRAWN_REASON, "AbortError");

/** `Dao`：中止原因集 */
export const ABORT_REASONS: Record<string, DOMException> = {
  "user-cancel": new DOMException("user-cancel", "AbortError"),
  "remote-cancel": new DOMException("remote-cancel", "AbortError"),
  shutdown: new DOMException("shutdown", "AbortError"),
  interrupt: new DOMException("interrupt", "AbortError"),
  "turn-abort": new DOMException("turn-abort", "AbortError"),
  background: new DOMException("background", "AbortError"),
  "refusal-fallback-edit": new DOMException("refusal-fallback-edit", "AbortError"),
  "recovery-timeout": new DOMException("recovery-timeout", "AbortError"),
  "permission-stop": new DOMException("permission-stop", "AbortError"),
};

/** `HQn/Lao`：服务端回退墓碑 */
export const FALLBACK_TOMBSTONE_REASON = "server-fallback-tombstone";
export const FALLBACK_TOMBSTONE = new DOMException(FALLBACK_TOMBSTONE_REASON, "AbortError");

/** `jQn/Nao`：子代理停靠 */
export const SUBAGENT_PARK_REASON = "subagent-park";
export const SUBAGENT_PARK = new DOMException(SUBAGENT_PARK_REASON, "AbortError");

/** `X5`：定时器上限 */
const MAX_TIMER_MS = 2147483647;

export interface MergeAbortOptions {
  signalB?: AbortSignal;
  timeoutMs?: number;
  refTimer?: unknown;
}

export interface MergedAbort {
  signal: AbortSignal;
  cleanup: () => void;
}

/** `mX`：双信号 + 超时合并（任一触发即中止；cleanup 摘除监听） */
export function mergeAbortSignals(signalA?: AbortSignal, options?: MergeAbortOptions): MergedAbort {
  const { signalB, timeoutMs } = options ?? {};
  const controller = makeAbortController();
  if (signalA?.aborted || signalB?.aborted) {
    controller.abort();
    return { signal: controller.signal, cleanup: () => {} };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const abortAll = () => {
    if (timer !== undefined) clearTimeout(timer);
    controller.abort();
  };
  if (timeoutMs !== undefined) {
    timer = setTimeout(abortAll, Math.min(timeoutMs, MAX_TIMER_MS));
    if (!options?.refTimer) timer.unref?.();
  }
  signalA?.addEventListener("abort", abortAll);
  signalB?.addEventListener("abort", abortAll);
  const cleanup = () => {
    if (timer !== undefined) clearTimeout(timer);
    signalA?.removeEventListener("abort", abortAll);
    signalB?.removeEventListener("abort", abortAll);
  };
  return { signal: controller.signal, cleanup };
}
