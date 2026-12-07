/**
 * queryControlChannel —— SDK Query 控制通道（原始符号: bundle.pretty.js
 * 106329-107895）。
 *
 * 职责：SDK 宿主与 CLI 子进程之间的 JSON-lines 双向协议。
 *   - 初始化握手（hooks 回调注册 / SDK MCP 清单捕获 / 失败阻塞确认）
 *   - 控制请求双向分发（can_use_tool / hook_callback / mcp_message /
 *     elicitation / request_user_dialog / oauth / host_auth / work_secret /
 *     ui_* 六族）+ 未匹配响应缓冲（1024 上限）
 *   - 消息泵（result/session_state_changed/startup_mark/transcript_mirror/
 *     keep_alive 分类；model-less turn 错误文本保持；run-end 天花板）
 *   - promptHold 门（onFailure:block hooks 确认前扣发 prompt）
 *   - 运行结束三通道（idle/result/abort 天花板 min(ceiling, 2^31-1)）
 *   - SDK MCP 服务器登记（连接/断开/清单 250ms 竞速/消息桥接/晚到回复丢弃）
 *
 * 命名对照：
 *   UZ→Query  r8→queryClosedError  ZMe→sessionIdsMatch  $6n→ERROR_CODE_RE
 *   B6n→sessionIdFromWorkSecret
 *   X4e→DEFAULT_RUN_END_CEILING_MS=600000  w6n→INIT_UNCOUNTED_MS=600000
 *   n8→INIT_TRACKED_HOOK_EVENTS  J4e→INIT_LIMIT_MS=60000  Q4e→(同 w6n)
 *   C6n→PROMPT_HOLD_TIMEOUT_MS=660000  x6n→STARTUP_HOOKS_OPEN_PROP
 *   A6n→MAX_FOLLOWED_HOOKS=64  eWe→InitDeadlineClock  i7→（时钟，core/clock）
 *   ZN→（复数工具，CLI 侧已还原） T6n→HOOK_CALLBACK_NOT_FOUND
 *   qMe→STARTUP_MARK_KEY  k6n/R6n→startupMark/startupMarkAgeMs  O6n→64
 *   P6n→isJsonRpcRequest  I6n→frozen capabilities  D6n→MCP_CLIENT_INFO
 *   fro→SWALLOW symbol  tWe→SdkMcpTransport
 *   L6n→MACHINE_SERVED_SUBTYPES  N6n→MCP_PROTOCOL_VERSION="2025-11-25"
 *   M6n→TOOLS_LIST_CHANGED  U6n→isToolsListChangedNotification
 *   VMe→MANIFEST_CAPTURE_DEADLINE_MS=250  F6n→PROMPT_HOLD_ALLOWED
 *   ON→MANIFEST_ID_PREFIX  LS→SUPPRESS_RESPONSE symbol
 *   YMe→warnIgnoredServerFields  dze→toolsPolicyProblem  Mzn→describeToolsProblem
 *   Uzn→toolsPoliciesOf  uze→toolPolicyOf  Lzn→isPolicyName  Dzn→POLICY_NAMES
 *   qNe→serverSettingsOf  yHe→parseTimeoutMs  Nzn→toolsPoliciesEqual
 *   Gt→safeJsonStringify  im→safeJsonParse  Tc→errorToString
 *   vt→debugLog  Ra→enrichError  Ac→TelemetrySafeError  CT→SdkAbortError
 *   XM→delayWithAbort  ys→featureSpan  sUe→raceWithTimeout
 *   KT→logTelemetryEvent  LT→featureName  MHe→featureOk  MNn→featureBad
 *   Uq→featureSad  gn→isPlainObjectLocal  vZ→MAX_TIMER_MS
 *   HHe→AsyncPullStream（复用 messageStream）  a_→crypto
 *   [还原省略] eWe 的 i7 时钟经 core/clock.SystemClock 注入；telemetry sink
 *   经 setQueryTelemetrySink 注入（UI 范围默认空转）。
 */

import * as crypto from "crypto";
import { AsyncPullStream } from "./messageStream";
import { TelemetrySafeError } from "../core/telemetrySafeError";
import { SystemClock } from "../core/clock";
import { safeJsonStringify } from "../cli-runtime/cliSafeJson";
import { pluralize } from "../core/stringSanitize";

// ---------------------------------------------------------------------------
// 基础工具（原始 Tc/Gt/im/Ra/vt/gn/YS/Tc）
// ---------------------------------------------------------------------------

/** `Tc`：error → message 字符串 */
export function errorToString(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** `Gt`：JSON.stringify（失败返回 undefined 并记慢操作） */
export function safeStringify(value: unknown, replacer?: (key: string, value: unknown) => unknown, space?: number): string | undefined {
  try {
    return JSON.stringify(value, replacer as never, space);
  } catch {
    return undefined;
  }
}

/** `im`：JSON.parse（失败返回 undefined） */
export function safeParse<T = unknown>(text: string): T | undefined {
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}

/** `Ra`：把描述对象中未占用的字段附加到 error（不动已有字段） */
export function enrichError<E extends object>(error: E, fields: Record<string, unknown>): E {
  try {
    if (error !== null && typeof error === "object" && Object.isExtensible(error)) {
      const entries = Object.entries(fields).filter(([key, value]) => value !== undefined && !(key in error));
      Object.assign(error, Object.fromEntries(entries));
    }
  } catch {}
  return error;
}

export type DebugLevel = "debug" | "warn" | "error";

export type DebugLogger = (message: string, options?: { level?: DebugLevel }) => void;

let debugLogImpl: DebugLogger = () => {};

/** `vt`：调试日志（默认空转；接线 diagnosticJsonl / console 由宿主决定） */
export function setQueryDebugLogger(impl: DebugLogger): void {
  debugLogImpl = impl ?? (() => {});
}

export function debugLog(message: string, options?: { level?: DebugLevel }): void {
  try {
    debugLogImpl(message, options ?? { level: "debug" });
  } catch {}
}

/** `gn`：非数组普通对象 */
function isPlainObjectLocal(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// 遥测（原始 KT/LT/MHe/MNn/Uq/ys —— sink 可注入，UI 范围默认空转）
// ---------------------------------------------------------------------------

export type TelemetrySink = (eventName: string, metadata: Record<string, unknown>) => void;

let telemetrySink: TelemetrySink = () => {};

export function setQueryTelemetrySink(sink: TelemetrySink): void {
  telemetrySink = sink ?? (() => {});
}

/** `LT`：feature 名（原 r7 直通） */
function featureName(feature: string): string {
  return feature;
}

/** `KT`：事件上报 */
function logTelemetryEvent(eventName: string, metadata: Record<string, unknown>): void {
  try {
    telemetrySink(eventName, metadata);
  } catch {}
}

/** `MHe`：feature ok */
function featureOk(feature: string, metadata: Record<string, unknown>): void {
  logTelemetryEvent("tengu_feature_ok", { ...metadata, feature_name: featureName(feature) });
}

/** `MNn`：feature bad */
function featureBad(feature: string, errorCode: unknown, metadata: Record<string, unknown> = {}): void {
  logTelemetryEvent("tengu_feature_bad", { ...metadata, feature_name: featureName(feature), error_code: errorToString(errorCode) });
}

/** `Uq`：feature sad */
function featureSad(feature: string, errorCode: unknown, metadata: Record<string, unknown> = {}): void {
  logTelemetryEvent("tengu_feature_sad", { ...metadata, feature_name: featureName(feature), error_code: errorToString(errorCode) });
}

/** `ys`：feature 包裹（成功 ok / 失败 bad） */
async function featureSpan<T>(feature: string, run: () => Promise<T>, errorCodeOf?: (error: unknown) => unknown): Promise<T> {
  try {
    const result = await run();
    featureOk(feature, {});
    return result;
  } catch (error) {
    featureBad(feature, errorCodeOf?.(error) ?? "error");
    throw error;
  }
}

// ---------------------------------------------------------------------------
// 常量（原始 X4e/n8/J4e/C6n/x6n/A6n/T6n/qMe/k6n/R6n/O6n/N6n/M6n/VMe/ON/vZ）
// ---------------------------------------------------------------------------

/** `X4e`：run-end 天花板默认 10min */
export const DEFAULT_RUN_END_CEILING_MS = 600000;
/** `w6n`：初始化未计时预算 10min */
export const INIT_UNCOUNTED_MS = 600000;
/** `n8`：初始化期跟踪的 hook 事件 */
export const INIT_TRACKED_HOOK_EVENTS = ["SessionStart", "Setup"];
/** `J4e`：初始化时限 60s */
export const INIT_LIMIT_MS = 60000;
/** `C6n`：promptHold 超时（60s + 10min） */
export const PROMPT_HOLD_TIMEOUT_MS = INIT_LIMIT_MS + INIT_UNCOUNTED_MS;
/** `x6n`：超时错误上的 open-hook 计数属性 */
export const STARTUP_HOOKS_OPEN_PROP = "startupHooksOpen";
/** `A6n`：跟踪 hook 上限 */
export const MAX_FOLLOWED_HOOKS = 64;
/** `T6n`：hook 回调缺失错误前缀 */
export const HOOK_CALLBACK_NOT_FOUND = "No hook callback found for ID";
/** `qMe`：keep_alive 上的启动标记键 */
export const STARTUP_MARK_KEY = "startup_mark";
export const STARTUP_MARK_PROP = "startupMark";
export const STARTUP_MARK_AGE_PROP = "startupMarkAgeMs";
/** `O6n`：启动标记长度上限 */
export const MAX_STARTUP_MARK_LENGTH = 64;
/** `N6n`：MCP 协议版本 */
export const MCP_PROTOCOL_VERSION = "2025-11-25";
/** `M6n`：tools 变更通知 */
export const TOOLS_LIST_CHANGED = "notifications/tools/list_changed";
/** `VMe`：清单捕获竞速时限 */
export const MANIFEST_CAPTURE_DEADLINE_MS = 250;
/** `ON`：清单捕获请求 id 前缀 */
export const MANIFEST_ID_PREFIX = "sdk-manifest-capture:";
/** `vZ`：定时器上限（2^31-1） */
export const MAX_TIMER_MS = 2147483647;
/** `D6n`：MCP 客户端信息 */
export const MCP_CLIENT_INFO = Object.freeze({
  name: "claude-code",
  title: "Claude Code",
  description: "Anthropic's agentic coding tool",
  websiteUrl: "https://claude.com/claude-code",
});
/** `I6n`：空 capabilities */
export const MCP_CLIENT_CAPABILITIES = Object.freeze({});
/** `fro`：吞响应哨兵（内部占位） */
export const SWALLOW = Symbol("swallow");
/** `L6n`：由工具宿主侧应答、Query 不回答的子类型 */
export const MACHINE_SERVED_SUBTYPES = ["remote_tool_call", "remote_plumbing_call", "remote_tools_probe", "remote_tools_reannounce"];
/** `F6n`：允许在 promptHold 之后写出的子类型 */
export const PROMPT_HOLD_ALLOWED = new Set(["interrupt", "cancel_async_message"]);
/** `LS`：抑制 control_response 的哨兵 */
export const SUPPRESS_RESPONSE = Symbol("suppressControlResponse");

// ---------------------------------------------------------------------------
// 小判定器（原始 P6n/U6n/ZMe/$6n/r8/B6n）
// ---------------------------------------------------------------------------

/** `P6n`：JSON-RPC 请求（有 method 且 id 非 null） */
export function isJsonRpcRequest(message: unknown): boolean {
  return "method" in (message as object) && "id" in (message as object) && (message as { id: unknown }).id !== null;
}

/** `U6n`：tools/list_changed 通知（无 id） */
export function isToolsListChangedNotification(message: unknown): boolean {
  return isPlainObjectLocal(message) && !("id" in message) && (message as { method?: unknown }).method === TOOLS_LIST_CHANGED;
}

/** `ZMe`：会话 id 等价（全等，或尾段 ≥4 字符相同） */
export function sessionIdsMatch(expected: string, actual: string): boolean {
  if (expected === actual) return true;
  const tailExpected = expected.slice(expected.lastIndexOf("_") + 1);
  const tailActual = actual.slice(actual.lastIndexOf("_") + 1);
  return tailExpected.length >= 4 && tailExpected === tailActual;
}

/** `$6n`：错误码形状（^小写字母开头 ≤64 位 [a-z0-9_]） */
export const ERROR_CODE_RE = /^[a-z][a-z0-9_]{0,63}$/;

/** `r8`：Query 关闭后等待响应的错误 */
export function queryClosedError(): Error {
  return Error("Query closed before response received");
}

/** `B6n`：从 work_secret（base64url JWT 式）解出 session_id */
export function sessionIdFromWorkSecret(workSecret: string): string | undefined {
  try {
    const parsed = safeParse<Record<string, unknown>>(Buffer.from(workSecret, "base64url").toString("utf8"));
    if (typeof parsed !== "object" || parsed === null || !("session_ingress_token" in parsed) || typeof parsed.session_ingress_token !== "string") return;
    const token = parsed.session_ingress_token;
    const parts = (token.startsWith("sk-ant-si-") ? token.slice(10) : token).split(".");
    if (parts.length !== 3 || !parts[1]) return;
    const claims = safeParse<Record<string, unknown>>(Buffer.from(parts[1]!, "base64url").toString("utf8"));
    return typeof claims === "object" && claims !== null && "session_id" in claims && typeof claims.session_id === "string" && claims.session_id
      ? claims.session_id
      : undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// SDK MCP 服务器设置（原始 qNe/yHe/uze/Lzn/Dzn/Uzn/dze/Mzn/Nzn）
// ---------------------------------------------------------------------------

/** `Dzn`：合法 per-tool 策略名 */
const POLICY_NAMES = { always_allow: true, always_ask: true, always_deny: true };

/** `Lzn`：策略名合法性 */
function isPolicyName(value: unknown): value is keyof typeof POLICY_NAMES {
  return typeof value === "string" && Object.hasOwn(POLICY_NAMES, value);
}

export interface SdkMcpToolPolicy {
  name: string;
  permission_policy?: string;
}

interface ToolPolicyParse {
  policy: SdkMcpToolPolicy;
  rewritten: boolean;
}

/** `uze`：单条 per-tool 配置解析（非法策略 → always_ask 改写） */
function toolPolicyOf(entry: unknown): ToolPolicyParse | undefined {
  if (!isPlainObjectLocal(entry) || typeof entry.name !== "string") return;
  const { name, permission_policy } = entry;
  if (permission_policy === undefined) return { policy: { name }, rewritten: false };
  return isPolicyName(permission_policy)
    ? { policy: { name, permission_policy }, rewritten: false }
    : { policy: { name, permission_policy: "always_ask" }, rewritten: true };
}

/** `yHe`：timeout 解析（正整数） */
function parseTimeoutMs(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

/** `Uzn`：tools[] → 策略列表（全部非法 → undefined） */
function toolsPoliciesOf(tools: unknown): SdkMcpToolPolicy[] | undefined {
  if (!Array.isArray(tools)) return;
  const policies: SdkMcpToolPolicy[] = [];
  for (const entry of tools) {
    const parsed = toolPolicyOf(entry);
    if (parsed !== undefined) policies.push(parsed.policy);
  }
  return policies;
}

export interface ToolsPolicyProblem {
  kind: "not_a_list" | "entries";
  dropped?: number;
  rewritten?: number;
  kept?: number;
}

/** `dze`：tools[] 形态问题汇总（undefined = 无问题） */
function toolsPolicyProblem(server: unknown): ToolsPolicyProblem | undefined {
  const tools = isPlainObjectLocal(server) ? server.tools : undefined;
  if (tools === undefined) return;
  if (!Array.isArray(tools)) return { kind: "not_a_list" };
  let dropped = 0;
  let rewritten = 0;
  for (const entry of tools) {
    const parsed = toolPolicyOf(entry);
    if (parsed === undefined) dropped++;
    else if (parsed.rewritten) rewritten++;
  }
  return dropped + rewritten > 0 ? { kind: "entries", dropped, rewritten, kept: tools.length - dropped } : undefined;
}

/** `Mzn`：tools 问题描述 */
function describeToolsProblem(problem: ToolsPolicyProblem): string {
  if (problem.kind === "not_a_list") return "tools[] is not a list; no per-tool policy taken";
  const parts: string[] = [];
  if (problem.dropped! > 0) parts.push(`dropped ${problem.dropped} malformed tools[] ${problem.dropped === 1 ? "entry" : "entries"}`);
  if (problem.rewritten! > 0)
    parts.push(`read ${problem.rewritten} tools[] ${problem.rewritten === 1 ? "entry" : "entries"} with an invalid permission_policy as always_ask`);
  return `${parts.join(", ")}; kept ${problem.kept}`;
}

export interface SdkMcpServerInput {
  type: string;
  instance: { connect: (transport: SdkMcpTransport) => Promise<void> };
  timeout?: unknown;
  disableAutoBackground?: unknown;
  tools?: unknown;
  connectorId?: unknown;
  [key: string]: unknown;
}

export interface SdkMcpServerSettings {
  timeout?: number;
  disableAutoBackground?: boolean;
  tools?: SdkMcpToolPolicy[];
  connectorId?: string;
}

/** `qNe`：从 SDK MCP 服务器输入提取设置 + 忽略字段清单 */
export function serverSettingsOf(server: unknown): { settings: SdkMcpServerSettings; ignored: string[] } {
  if (!isPlainObjectLocal(server)) return { settings: {} as SdkMcpServerSettings, ignored: [] };
  const { timeout, disableAutoBackground, tools, connectorId } = server;
  const parsedTimeout = parseTimeoutMs(timeout);
  const ignored: string[] = [];
  if (timeout !== undefined && parsedTimeout === undefined) ignored.push("timeout");
  if (disableAutoBackground !== undefined && typeof disableAutoBackground !== "boolean") ignored.push("disableAutoBackground");
  const policies = toolsPoliciesOf(tools);
  if (toolsPolicyProblem(server) !== undefined) ignored.push("tools");
  const hasConnectorId = typeof connectorId === "string" && connectorId !== "";
  if (connectorId !== undefined && !hasConnectorId) ignored.push("connectorId");
  return {
    settings: {
      ...(parsedTimeout !== undefined && { timeout: parsedTimeout }),
      ...(disableAutoBackground === true && { disableAutoBackground }),
      ...(policies !== undefined && { tools: policies }),
      ...(hasConnectorId && { connectorId }),
    },
    ignored,
  };
}

/** `Nzn`：tools 策略列表等价 */
export function toolsPoliciesEqual(left: SdkMcpToolPolicy[] | undefined, right: SdkMcpToolPolicy[] | undefined): boolean {
  if (left === undefined || right === undefined) return left === right;
  return left.length === right.length && left.every((entry, index) => entry.name === right[index]?.name && entry.permission_policy === right[index]?.permission_policy);
}

// ---------------------------------------------------------------------------
// 传输与控制请求/响应形态
// ---------------------------------------------------------------------------

/** 传输接口（stdin/stdout JSON-lines 双向） */
export interface QueryTransport {
  write: (frame: string) => unknown | Promise<unknown>;
  readMessages: () => AsyncIterable<Record<string, unknown>>;
  close: () => unknown | Promise<unknown>;
  endInput?: () => void;
  markDelivered?: (message: unknown) => void;
  expectControlResponse?: (requestId: string) => void;
  waitForExit?: () => Promise<void>;
}

/** `tWe`：SDK MCP 传输（宿主→CLI 桥接） */
export class SdkMcpTransport {
  private readonly sendMcpMessage: (message: Record<string, unknown>) => void;
  private isClosed = false;
  onclose?: () => void;
  onerror?: (error: unknown) => void;
  onmessage?: (message: unknown) => void;

  constructor(sendMcpMessage: (message: Record<string, unknown>) => void) {
    this.sendMcpMessage = sendMcpMessage;
  }

  async start(): Promise<void> {}

  async send(message: Record<string, unknown>): Promise<void> {
    if (this.isClosed) throw Error("Transport is closed");
    this.sendMcpMessage(message);
  }

  async close(): Promise<void> {
    if (this.isClosed) return;
    this.isClosed = true;
    this.onclose?.();
  }
}

/** `CT`：SDK 中止错误（streamInput 退出通道） */
export class SdkAbortError extends Error {}

/** `XM`：可中止延时（超时 resolve；throwOnAbort 时 reject） */
export function delayWithAbortLocal(ms: number, signal?: AbortSignal, options?: { throwOnAbort?: boolean }): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      if (options?.throwOnAbort) reject(Error("aborted"));
      else resolve();
      return;
    }
    const clock = new SystemClock();
    let cancelTimer: (() => void) | undefined;
    cancelTimer = clock.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, Math.min(ms, MAX_TIMER_MS));
    const onAbort = () => {
      cancelTimer?.();
      if (options?.throwOnAbort) reject(Error("aborted"));
      else resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** `sUe`：与超时竞速（超时返回 undefined） */
function raceWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let cancel = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    cancel = () => resolve(undefined);
    timer = setTimeout(() => cancel(), ms);
    timer.unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
    cancel();
  }) as Promise<T | undefined>;
}

// ---------------------------------------------------------------------------
// 初始化时钟（原始 eWe —— hooks 未计时段落统计）
// ---------------------------------------------------------------------------

export class InitDeadlineClock {
  private readonly clock: SystemClock;
  private readonly onRunning?: (openCount: number) => void;
  private readonly limitMs: number;
  private countedLeftMs: number;
  private uncountedLeftMs: number;
  private uncountedMs = 0;
  private counting = true;
  private armedAtMs = 0;
  private cancelTimer: ReturnType<typeof SystemClock.prototype.setTimeout> | undefined;
  private rejectExpired: ((error: Error) => void) | undefined;
  private readonly followed = new Set<string>();
  private unfollowedOpen = 0;
  private readonly reportedEvents = new Set<string>();
  private reported = 0;

  constructor(limitMs: number | undefined, onRunning?: (openCount: number) => void) {
    this.clock = new SystemClock();
    this.onRunning = onRunning;
    this.limitMs = limitMs ?? INIT_LIMIT_MS;
    this.countedLeftMs = this.limitMs;
    this.uncountedLeftMs = limitMs == null ? INIT_UNCOUNTED_MS : 0;
  }

  race<T>(work: Promise<T>): Promise<T> {
    const expired = new Promise<T>((_resolve, reject) => {
      this.rejectExpired = reject as never;
    });
    this.arm();
    return Promise.race([work, expired]).finally(() => this.end());
  }

  note(event: { type?: unknown; subtype?: unknown; hook_event?: unknown; hook_id?: unknown }): void {
    if (this.rejectExpired === undefined || event.type !== "system") return;
    switch (event.subtype) {
      case "hook_started": {
        if (!INIT_TRACKED_HOOK_EVENTS.includes(event.hook_event as string) || this.followed.has(event.hook_id as string)) return;
        if (this.followed.size < MAX_FOLLOWED_HOOKS) this.followed.add(event.hook_id as string);
        else this.unfollowedOpen++;
        this.reportedEvents.add(event.hook_event as string);
        this.reported++;
        if (this.counting && this.uncountedLeftMs > 0) {
          this.countedLeftMs = Math.max(0, this.countedLeftMs - this.armedForMs());
          this.counting = false;
          this.arm();
        }
        this.onRunning?.(this.open());
        return;
      }
      case "hook_response": {
        if (!this.followed.delete(event.hook_id as string)) {
          if (this.unfollowedOpen === 0 || !INIT_TRACKED_HOOK_EVENTS.includes(event.hook_event as string)) return;
          this.unfollowedOpen--;
        }
        if (!this.counting) this.countAgain();
        this.onRunning?.(this.open());
        return;
      }
      default:
        return;
    }
  }

  open(): number {
    return this.followed.size + this.unfollowedOpen;
  }

  private armedForMs(): number {
    return this.clock.monotonicNow() - this.armedAtMs;
  }

  private arm(): void {
    this.cancelTimer?.();
    this.armedAtMs = this.clock.monotonicNow();
    if (!this.counting) {
      this.cancelTimer = this.clock.setTimeout(() => this.countAgain(), this.uncountedLeftMs);
      return;
    }
    const slice = Math.min(this.countedLeftMs, MAX_TIMER_MS);
    this.cancelTimer = this.clock.setTimeout(() => {
      this.countedLeftMs -= slice;
      if (this.countedLeftMs > 0) this.arm();
      else this.expire();
    }, slice);
  }

  private countAgain(): void {
    const elapsed = Math.min(Math.max(0, this.armedForMs()), this.uncountedLeftMs);
    this.uncountedLeftMs -= elapsed;
    this.uncountedMs += elapsed;
    this.counting = this.open() === 0 || this.uncountedLeftMs <= 0;
    this.arm();
  }

  private expire(): void {
    const reject = this.rejectExpired;
    const summary = `Subprocess initialization did not complete within ${this.limitMs}ms`;
    const events = INIT_TRACKED_HOOK_EVENTS.join(" or ");
    const uncountedSeconds = Math.round(this.uncountedMs / 1000);
    const openCount = this.open();
    const hooksSummary = `${this.reported} ${[...this.reportedEvents].join(" and ")} ${pluralize(this.reported, "hook")}`;
    const lines = [
      `${summary}.`,
      ...(uncountedSeconds > 0 ? [`Not counted: ${uncountedSeconds} ${pluralize(uncountedSeconds, "second")} in which Claude Code reported a ${events} hook running.`] : []),
      this.reported === 0
        ? `Claude Code did not answer the initialize request and reported no ${events} hook running. Slow plugins, MCP servers, hooks that Claude Code does not report, disks or network can each cause this.`
        : openCount === 0
          ? `Claude Code reported ${hooksSummary}, which ${this.reported === 1 ? "" : "all "}finished, and then did not answer the initialize request. Slow plugins, MCP servers, hooks that Claude Code does not report, disks or network can each cause this.`
          : `Claude Code reported ${hooksSummary}, ${this.reported === 1 ? "which had not finished" : openCount === this.reported ? "none of which had finished" : `${openCount} of which had not finished`}, and did not answer the initialize request. A hook that runs in the background counts as not finished until it ends. Check ${this.reported === 1 ? "this hook" : "these hooks"} first, then authentication and network connectivity.`,
    ];
    const error = Object.assign(
      enrichError(Error(lines.join(" ")), { telemetryMessage: summary, errorClass: "initialize_timeout" }),
      { [STARTUP_HOOKS_OPEN_PROP]: openCount },
    );
    this.end();
    reject?.(error as never);
  }

  end(): void {
    this.cancelTimer?.();
    this.cancelTimer = undefined;
    this.rejectExpired = undefined;
  }
}

// ---------------------------------------------------------------------------
// Query 类（原始 UZ）
// ---------------------------------------------------------------------------

export interface CanUseToolContext {
  signal: AbortSignal;
  suggestions?: unknown;
  blockedPath?: unknown;
  mcpServer?: { name: string; source: string };
  decisionReason?: unknown;
  decisionReasonType?: string;
  decisionReasonCode?: string;
  serverPolicyAskOnly?: boolean;
  title?: unknown;
  displayName?: unknown;
  description?: unknown;
  defaultToNo?: unknown;
  suppressAlwaysAllowRule?: unknown;
  toolUseID?: unknown;
  agentID?: unknown;
  plugin?: string;
  requestId: string;
  requiresUserInteraction?: boolean;
  serverPrompt?: string;
  computerFolder?: { path: string; computer_name: string };
  matchedAskRule?: { source: string; toolName: string; ruleContent?: unknown };
}

export interface ControlRequestMessage {
  type: "control_request";
  request_id: string;
  request: Record<string, unknown> & { subtype: string };
}

export interface SdkHookMatcher {
  matcher?: string;
  hooks: Array<(input: unknown, toolUseId: unknown, options: { signal: AbortSignal }) => Promise<unknown>>;
  timeout?: number;
  onFailure?: string;
}

export interface SdkInitConfig {
  systemPrompt?: string | string[];
  appendSystemPrompt?: string;
  planModeInstructions?: string;
  systemPromptSnapshot?: string;
  appendSubagentSystemPrompt?: string;
  toolAliases?: Record<string, string>;
  codeRunningMcpTools?: unknown;
  excludeDynamicSections?: unknown;
  agents?: unknown;
  title?: string;
  skills?: unknown[] | Record<string, unknown>;
  webSearchIsolationExemptMcpServers?: string[];
  promptSuggestions?: unknown;
  agentProgressSummaries?: unknown;
  forwardSubagentText?: unknown;
  supportedDialogKinds?: string[];
  perTaskStopAffix?: unknown;
  perTaskStopAffordance?: unknown;
  rapidFollowupPreempt?: unknown;
  forwardNestedSubagentToolCalls?: unknown;
  workspaceTrust?: unknown;
  plugins?: unknown[];
  captureSdkMcpManifests?: boolean;
}

export interface UiHost {
  copy?: (payload: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
  promptRead?: (payload: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
  promptFill?: (payload: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
  promptPaint?: (payload: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
  promptSuggest?: (payload: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
  readSelection?: (payload: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
}

interface SdkMcpServerEntry {
  transport: SdkMcpTransport;
  settings: SdkMcpServerSettings;
  connection?: Promise<void>;
}

interface PendingControlResponse {
  handler: (response: Record<string, unknown>) => void;
  reject: (error: unknown) => void;
}

interface PendingMcpResponse {
  resolve: (message: Record<string, unknown>) => void;
  reject: (error: unknown) => void;
}

export interface TranscriptMirrorBatcher {
  enqueue: (filePath: string, entries: unknown) => void;
  flush: () => Promise<void>;
}

export interface WorkSecretAnswerer {
  sessionId: string;
  refresh: (sessionId: string, options: { signal: AbortSignal }) => Promise<string | null | undefined>;
}

/** `UZ`：SDK Query 控制通道 */
export class Query {
  private readonly transport: QueryTransport;
  private isSingleUserTurn: boolean;
  private readonly canUseTool?: (toolName: string, input: unknown, context: CanUseToolContext) => Promise<Record<string, unknown> | null>;
  private readonly hooks?: Record<string, SdkHookMatcher[]>;
  private readonly abortController?: AbortController;
  private readonly jsonSchema?: unknown;
  private readonly initConfig?: SdkInitConfig;
  private readonly onElicitation?: (request: Record<string, unknown>, options: { signal: AbortSignal; requestId: string }) => Promise<unknown>;
  private readonly getOAuthToken?: (options: { signal: AbortSignal; onDecline: (reason: unknown) => void; kind?: unknown }) => Promise<string | null | undefined>;
  private readonly getHostAuthToken?: (options: { signal: AbortSignal }) => Promise<string | null | Record<string, unknown>>;
  private readonly onUserDialog?: (request: Record<string, unknown>, options: { signal: AbortSignal; requestId: string }) => Promise<unknown>;
  private readonly verbatimPrompts: boolean;
  private readonly runEndCeilingMs: number;
  private readonly pendingControlResponses = new Map<string, PendingControlResponse>();
  private readonly unmatchedControlResponses = new Map<string, Record<string, unknown>>();
  static readonly UNMATCHED_CONTROL_RESPONSES_MAX = 1024;
  private cleanupPerformed = false;
  private cleanupCause: unknown;
  private readonly sdkMessages: AsyncGenerator<Record<string, unknown>>;
  private readonly inputStream = new AsyncPullStream<Record<string, unknown>>();
  private initialization!: Promise<Record<string, unknown>>;
  private readonly cancelControllers = new Map<string, AbortController>();
  private readonly hookCallbacks = new Map<string, SdkHookMatcher["hooks"][number]>();
  private nextCallbackId = 0;
  private initHooksPayload: Record<string, unknown> | undefined;
  private readonly sdkMcpServers = new Map<string, SdkMcpServerEntry>();
  private readonly initializeWritten: Promise<void>;
  private initializeHasBeenWritten = false;
  private markInitializeWritten!: () => void;
  private writingFirstInitialize = false;
  private promptHold: Promise<boolean> | undefined;
  private stopSdkMcpManifestCapture: (() => void) | undefined;
  private readonly sdkMcpToolsChangedDuringCapture = new Set<string>();
  private readonly pendingMcpResponses = new Map<string, PendingMcpResponse>();
  private runEndedResolve: (() => void) | undefined;
  private runEnded = false;
  private resultReceived = false;
  private startupMark: { mark: string; atMs: number } | undefined;
  private runEndCeilingTimer: ReturnType<typeof setTimeout> | undefined;
  private sessionState: string | undefined;
  private lastErrorResultText: string | undefined;
  private lastStartupFailureReason: string | undefined;
  private errorTextBeforeModelLessTurns: string | undefined;
  private modelLessTurnEnded = false;
  private latestCommands: unknown;
  private frameObserver: ((message: Record<string, unknown>) => void) | undefined;
  private transcriptMirrorBatcher: TranscriptMirrorBatcher | undefined;
  private cleanupCallbacks: Array<() => void> = [];
  private cleanupPromise: Promise<void> | undefined;
  private remoteControlCallGeneration = 0;
  private uiHost: UiHost | undefined;
  private workSecretAnswerer: WorkSecretAnswerer | undefined;

  constructor(
    transport: QueryTransport,
    isSingleUserTurn: boolean,
    canUseTool?: Query["canUseTool"],
    hooks?: Record<string, SdkHookMatcher[]>,
    abortController?: AbortController,
    sdkMcpServers: Map<string, SdkMcpServerInput> = new Map(),
    jsonSchema?: unknown,
    initConfig?: SdkInitConfig,
    onElicitation?: Query["onElicitation"],
    getOAuthToken?: Query["getOAuthToken"],
    getHostAuthToken?: Query["getHostAuthToken"],
    onUserDialog?: Query["onUserDialog"],
    verbatimPrompts = false,
    runEndCeilingMs: number = DEFAULT_RUN_END_CEILING_MS,
  ) {
    this.transport = transport;
    this.isSingleUserTurn = isSingleUserTurn;
    this.canUseTool = canUseTool;
    this.hooks = hooks;
    this.abortController = abortController;
    this.jsonSchema = jsonSchema;
    this.initConfig = initConfig;
    this.onElicitation = onElicitation;
    this.getOAuthToken = getOAuthToken;
    this.getHostAuthToken = getHostAuthToken;
    this.onUserDialog = onUserDialog;
    this.verbatimPrompts = verbatimPrompts;
    this.runEndCeilingMs = runEndCeilingMs;
    for (const [name, server] of sdkMcpServers) this.connectSdkMcpServer(name, server);
    this.sdkMessages = this.readSdkMessages();
    void this.readMessages();
    this.initializeWritten = new Promise<void>((resolve) => {
      this.markInitializeWritten = () => {
        this.initializeHasBeenWritten = true;
        resolve();
      };
    });
    this.initialization = this.initialize({ first: true });
    this.initialization.catch(() => {});
    if (this.hasHookSetToBlock()) {
      const holdTimer = setTimeout(() => {
        this.cleanup(
          Error(
            'Claude Code did not answer initialize, so a hook set to onFailure: "block" could not be confirmed and the prompt was not sent. Check the connection and start a new session.',
          ),
        );
      }, PROMPT_HOLD_TIMEOUT_MS);
      holdTimer.unref?.();
      this.promptHold = this.initialization.then(
        () => {
          clearTimeout(holdTimer);
          return true;
        },
        (error) => {
          clearTimeout(holdTimer);
          this.cleanup(error);
          return false;
        },
      );
      this.writeBehindPromptHold(this.promptHold, () => {});
    }
  }

  setIsSingleUserTurn(value: boolean): void {
    this.isSingleUserTurn = value;
  }

  setTranscriptMirrorBatcher(batcher: TranscriptMirrorBatcher): void {
    this.transcriptMirrorBatcher = batcher;
  }

  reportMirrorError(key: { sessionId: string }, error: unknown): void {
    const message = {
      type: "system",
      subtype: "mirror_error",
      error,
      key,
      uuid: crypto.randomUUID(),
      session_id: key.sessionId,
    };
    this.inputStream.enqueue(message);
  }

  addCleanupCallback(callback: () => void): void {
    if (this.cleanupPerformed) callback();
    else this.cleanupCallbacks.push(callback);
  }

  isClosed(): boolean {
    return this.cleanupPerformed;
  }

  hasBidirectionalNeeds(): boolean {
    return (
      this.sdkMcpServers.size > 0 ||
      (this.hooks !== undefined && Object.keys(this.hooks).length > 0) ||
      this.canUseTool !== undefined ||
      this.onElicitation !== undefined ||
      this.onUserDialog !== undefined ||
      this.getOAuthToken !== undefined ||
      this.getHostAuthToken !== undefined ||
      this.workSecretAnswerer !== undefined
    );
  }

  /** `writeBehindPromptHold`：等 promptHold 放行后执行写入（链式保持） */
  writeBehindPromptHold(hold: Promise<boolean>, write: () => unknown): Promise<boolean> {
    const result = hold.then(async (ok) => {
      if (!ok || this.abortController?.signal.aborted) return false;
      await write();
      return true;
    });
    const chained = result
      .catch(() => true)
      .then((ok) => {
        if (ok && this.promptHold === chained) this.promptHold = undefined;
        return ok;
      });
    this.promptHold = chained;
    return result;
  }

  hasHookSetToBlock(): boolean {
    return Object.values(this.hooks ?? {}).some((matchers) => Array.isArray(matchers) && matchers.some((matcher) => matcher?.onFailure != null && matcher.onFailure !== "continue"));
  }

  setError(error: unknown): void {
    this.inputStream.error(error);
  }

  setFrameObserver(observer: ((message: Record<string, unknown>) => void) | undefined): void {
    this.frameObserver = observer;
  }

  dropUnreadHookProgress(hookId: string): void {
    this.inputStream.dropNewestQueued((message) => message.type === "system" && message.subtype === "hook_progress" && message.hook_id === hookId);
  }

  async stopTask(taskId: string): Promise<void> {
    await this.request({ subtype: "stop_task", task_id: taskId });
  }

  async backgroundTasks(toolUseId: unknown): Promise<boolean> {
    return ((await this.request({ subtype: "background_tasks", tool_use_id: toolUseId })).response.backgrounded as boolean | undefined) ?? true;
  }

  close(): void {
    this.cleanup();
  }

  cleanup(error?: unknown): Promise<void> {
    this.clearRunEndCeiling();
    if (this.cleanupPromise) return this.cleanupPromise;
    this.cleanupPerformed = true;
    this.cleanupCause = error;
    this.stopSdkMcpManifestCapture?.();
    this.cleanupPromise = this.performCleanup(error);
    return this.cleanupPromise;
  }

  private async performCleanup(error?: unknown): Promise<void> {
    for (const callback of this.cleanupCallbacks) {
      try {
        callback();
      } catch {}
    }
    this.cleanupCallbacks = [];
    if (this.transcriptMirrorBatcher) {
      try {
        await this.transcriptMirrorBatcher.flush();
      } catch {}
    }
    try {
      for (const controller of this.cancelControllers.values()) controller.abort();
      this.cancelControllers.clear();
      this.transport.close();
    } catch (closeError) {
      debugLog(`[Query.cleanup] transport.close() failed: ${errorToString(closeError)}`, { level: "error" });
    }
    try {
      const rejection = error ?? queryClosedError();
      for (const { reject } of this.pendingControlResponses.values()) reject(rejection);
      this.pendingControlResponses.clear();
      this.unmatchedControlResponses.clear();
      for (const { reject } of this.pendingMcpResponses.values()) reject(rejection);
      this.pendingMcpResponses.clear();
      this.hookCallbacks.clear();
      for (const { transport } of this.sdkMcpServers.values()) void Promise.resolve(transport.close()).catch(() => {});
      this.sdkMcpServers.clear();
      if (error) this.inputStream.error(error);
      else this.inputStream.done();
    } catch {}
    if (this.transport.waitForExit) {
      const controller = new AbortController();
      try {
        await Promise.race([this.transport.waitForExit(), delayWithAbortLocal(2000, controller.signal)]);
      } catch {
      } finally {
        controller.abort();
      }
    }
  }

  next(...args: []): Promise<IteratorResult<Record<string, unknown>>> {
    return this.sdkMessages.next(...(args as never));
  }

  async return(value?: unknown): Promise<IteratorResult<Record<string, unknown>>> {
    await this.cleanup();
    return this.sdkMessages.return(value as never);
  }

  async throw(error?: unknown): Promise<IteratorResult<Record<string, unknown>>> {
    await this.cleanup();
    return this.sdkMessages.throw(error as never);
  }

  [Symbol.asyncIterator](): AsyncGenerator<Record<string, unknown>> {
    return this.sdkMessages;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.cleanup();
  }

  /** `readMessages`：CLI 输出泵 —— 分类/错误文本保持/run-end 调度/帧观察 */
  private async readMessages(): Promise<void> {
    try {
      for await (const message of this.transport.readMessages()) {
        if (message.type === "control_response") {
          const response = message.response as { request_id?: string } | undefined;
          // 字段级畸形零容忍会把单帧坏数据放大成整条会话拆毁(外层 catch 走 inputStream.error
          // + cleanup,所有 pending 请求被 reject)。传输层对非 JSON 行是主动跳过的,
          // 这里对缺字段/缺 request_id 的帧同样跳过并留痕,不拆会话。
          const requestId = response?.request_id;
          if (typeof requestId !== "string" || requestId.length === 0) {
            console.warn("Skipping malformed control_response: missing request_id");
            continue;
          }
          const pending = this.pendingControlResponses.get(requestId);
          if (pending) pending.handler(response as Record<string, unknown>);
          else {
            if (this.unmatchedControlResponses.size >= Query.UNMATCHED_CONTROL_RESPONSES_MAX) {
              const oldest = this.unmatchedControlResponses.keys().next().value;
              if (oldest !== undefined) this.unmatchedControlResponses.delete(oldest);
            }
            this.unmatchedControlResponses.set(requestId, response as Record<string, unknown>);
          }
          continue;
        } else if (message.type === "control_request") {
          void this.handleControlRequest(message as never).catch((err) => {
            debugLog(`[Query.handleControlRequest] Unhandled error: ${err instanceof Error ? err.message : String(err)}`);
          });
          continue;
        } else if (message.type === "control_cancel_request") {
          this.handleControlCancelRequest(message as never);
          continue;
        } else if (message.type === "keep_alive") {
          if (STARTUP_MARK_KEY in message) {
            const mark = (message as Record<string, unknown>)[STARTUP_MARK_KEY];
            if (typeof mark === "string" && mark.length <= MAX_STARTUP_MARK_LENGTH) this.startupMark = { mark, atMs: Date.now() };
          }
          continue;
        } else if (message.type === "transcript_mirror") {
          this.transcriptMirrorBatcher?.enqueue(message.filePath as string, message.entries);
          continue;
        }
        if (message.type === "system" && message.subtype === "commands_changed" && Array.isArray(message.commands)) this.latestCommands = message.commands;
        if (message.type === "system" && (message.subtype === "post_turn_summary" || message.subtype === "task_summary" || message.subtype === "session_metadata")) {
          this.inputStream.enqueue(message);
          continue;
        }
        if (message.type === "active_goal") {
          this.inputStream.enqueue(message);
          continue;
        }
        if (message.type === "autocompact_state") {
          this.inputStream.enqueue(message);
          continue;
        }
        if (message.type === "result") {
          if (this.transcriptMirrorBatcher) await this.transcriptMirrorBatcher.flush();
          const errorText = message.is_error
            ? message.subtype === "success"
              ? (message.result as string | undefined)
              : Array.isArray(message.errors)
                ? message.errors
                    .map((line) => (typeof line === "string" ? line.trim() : String(line ?? "")))
                    .filter(Boolean)
                    .join("; ")
                : undefined
            : undefined;
          this.lastErrorResultText = errorText || undefined;
          this.lastStartupFailureReason =
            message.is_error && "startup_failure_reason" in message && typeof message.startup_failure_reason === "string" ? message.startup_failure_reason : undefined;
          this.modelLessTurnEnded = message.subtype === "success" && !message.is_error && message.num_turns === 0 && message.result === "";
          if (!this.modelLessTurnEnded) this.errorTextBeforeModelLessTurns = this.lastErrorResultText;
          this.resultReceived = true;
          if (this.sessionState === undefined || this.sessionState === "idle" || !this.hasBidirectionalNeeds()) this.endRun();
          else this.armRunEndCeiling();
        } else if (message.type === "system" && message.subtype === "session_state_changed") {
          this.sessionState = message.state as string;
          if (message.state === "idle") {
            if (this.resultReceived) this.endRun();
          } else if (!(this.isSingleUserTurn && this.runEnded)) {
            this.runEnded = false;
            if (message.state === "requires_action") this.clearRunEndCeiling();
            else if (this.resultReceived) this.armRunEndCeiling();
          }
          if ("sdk_host_only" in message && message.sdk_host_only === true) continue;
        } else if (!(message.type === "system" && message.subtype === "session_writes_lost")) {
          this.lastErrorResultText = undefined;
          this.lastStartupFailureReason = undefined;
          if (message.type === "system" && message.subtype === "init") this.modelLessTurnEnded = false;
          else if (message.type !== "system" || message.subtype === "compact_boundary") {
            this.errorTextBeforeModelLessTurns = undefined;
            this.modelLessTurnEnded = false;
          }
          if ((message.type === "assistant" || message.type === "stream_event") && message.parent_tool_use_id === null && !(this.isSingleUserTurn && this.runEnded)) {
            this.runEnded = false;
            this.clearRunEndCeiling();
          }
        }
        try {
          this.frameObserver?.(message);
        } catch (observerError) {
          debugLog(`[Query.readMessages] The frame observer threw: ${errorToString(observerError)}`, { level: "error" });
        }
        this.inputStream.enqueue(message);
      }
      if (this.transcriptMirrorBatcher) await this.transcriptMirrorBatcher.flush();
      this.inputStream.done();
      this.cleanup();
    } catch (error) {
      if (this.transcriptMirrorBatcher) await this.transcriptMirrorBatcher.flush().catch(() => {});
      const errorText = this.lastErrorResultText ?? (this.modelLessTurnEnded ? this.errorTextBeforeModelLessTurns : undefined);
      if (errorText !== undefined && !(error instanceof SdkAbortError) && (error as { name?: unknown })?.name !== "SSEHttpError") {
        const wrapped = enrichError(Error(`Claude Code returned an error result: ${errorText}`), {
          telemetryMessage: "Claude Code returned an error result",
          errorClass: "error_result",
          startupFailureReason: this.lastStartupFailureReason,
        }) as TelemetrySafeError;
        debugLog(`[Query.readMessages] Replacing exit error with result text. Original: ${errorToString(error)}`);
        this.inputStream.error(wrapped);
        this.cleanup(wrapped);
        return;
      }
      this.inputStream.error(error);
      this.cleanup(error);
    }
  }

  /** `handleControlRequest`：CLI → 宿主请求（去重/中止/响应回写） */
  async handleControlRequest(message: { request_id: string; request?: Record<string, unknown> & { subtype?: string } }): Promise<void> {
    if (!message.request || typeof message.request.subtype !== "string") {
      debugLog(`[Query.handleControlRequest] Malformed control_request ${message.request_id} — missing request.subtype`);
      return;
    }
    if (this.cleanupPerformed) {
      debugLog(`[Query.handleControlRequest] Request ${message.request_id} (${message.request.subtype}) arrived after close — skipping`);
      return;
    }
    if (this.cancelControllers.has(message.request_id)) {
      debugLog(`[Query.handleControlRequest] Duplicate delivery of in-flight request ${message.request_id} (${message.request.subtype}) — skipping`);
      return;
    }
    const controller = new AbortController();
    this.cancelControllers.set(message.request_id, controller);
    try {
      let frame: string | undefined;
      try {
        const result = await this.processControlRequest(
          { request_id: message.request_id, request: message.request as Record<string, unknown> & { subtype: string } },
          controller.signal,
        );
        if (this.cleanupPerformed) return;
        if (result === SUPPRESS_RESPONSE) return;
        frame = safeStringify({ type: "control_response", response: { subtype: "success", request_id: message.request_id, response: result } }) + "\n";
      } catch (error) {
        if (this.cleanupPerformed) return;
        frame = safeStringify({ type: "control_response", response: { subtype: "error", request_id: message.request_id, error: errorToString(error) } }) + "\n";
      }
      try {
        await Promise.resolve(this.transport.write(frame!));
      } catch (writeError) {
        debugLog(`[Query.handleControlRequest] Response write failed: ${errorToString(writeError)}`, { level: "error" });
      }
    } finally {
      if (this.cancelControllers.get(message.request_id) === controller) this.cancelControllers.delete(message.request_id);
    }
  }

  handleControlCancelRequest(message: { request_id: string }): void {
    const controller = this.cancelControllers.get(message.request_id);
    if (controller) {
      controller.abort();
      this.cancelControllers.delete(message.request_id);
    }
  }

  /** `processControlRequest`：按子类型分派（can_use_tool/hook/mcp/elicitation/dialog/oauth/ui_*） */
  async processControlRequest(message: { request_id: string; request: Record<string, unknown> & { subtype: string } }, signal: AbortSignal): Promise<unknown> {
    if (MACHINE_SERVED_SUBTYPES.some((subtype) => subtype === message.request.subtype)) {
      debugLog(`[Query.processControlRequest] ${message.request.subtype} ${message.request_id} is for the machine serving this session's tools — leaving it unanswered`);
      return SUPPRESS_RESPONSE;
    }
    const request = message.request;
    if (request.subtype === "can_use_tool") {
      if (!this.canUseTool) throw Error("canUseTool callback is not provided.");
      const computerFolder = request.computer_folder;
      const result = await this.canUseTool(request.tool_name as string, request.input, {
        signal,
        suggestions: request.permission_suggestions,
        blockedPath: request.blocked_path,
        ...(request.mcp_server ? { mcpServer: { name: (request.mcp_server as { name: string }).name, source: (request.mcp_server as { source: string }).source } } : {}),
        decisionReason: request.decision_reason,
        ...(typeof request.decision_reason_type === "string" && { decisionReasonType: request.decision_reason_type }),
        ...(typeof request.decision_reason_code === "string" && { decisionReasonCode: request.decision_reason_code }),
        ...(typeof request.server_policy_ask_only === "boolean" && { serverPolicyAskOnly: request.server_policy_ask_only }),
        title: request.title,
        displayName: request.display_name,
        description: request.description,
        defaultToNo: request.default_to_no,
        suppressAlwaysAllowRule: request.suppress_always_allow_rule,
        toolUseID: request.tool_use_id,
        agentID: request.agent_id,
        ...(typeof request.plugin === "string" && { plugin: request.plugin }),
        requestId: message.request_id,
        ...(typeof request.requires_user_interaction === "boolean" && { requiresUserInteraction: request.requires_user_interaction }),
        ...(typeof request.server_prompt === "string" && { serverPrompt: request.server_prompt }),
        ...(typeof computerFolder === "object" &&
          computerFolder !== null &&
          "path" in computerFolder &&
          typeof (computerFolder as { path: unknown }).path === "string" &&
          "computer_name" in computerFolder &&
          typeof (computerFolder as { computer_name: unknown }).computer_name === "string" ? {
            computerFolder: { path: (computerFolder as { path: string }).path, computer_name: (computerFolder as { computer_name: string }).computer_name },
          } : {}),
        ...(request.matched_ask_rule ? {
          matchedAskRule: {
            source: (request.matched_ask_rule as { source: string }).source,
            toolName: (request.matched_ask_rule as { tool_name: string }).tool_name,
            ...((request.matched_ask_rule as { rule_content?: unknown }).rule_content !== undefined && {
              ruleContent: (request.matched_ask_rule as { rule_content: unknown }).rule_content,
            }),
          },
        } : {}),
      });
      if (result === null) return SUPPRESS_RESPONSE;
      return { ...result, toolUseID: request.tool_use_id };
    } else if (request.subtype === "hook_callback") {
      return this.handleHookCallbacks(request.callback_id as string, request.input, request.tool_use_id, signal);
    } else if (request.subtype === "mcp_message") {
      const serverName = request.server_name as string;
      const server = this.sdkMcpServers.get(serverName)?.transport;
      if (!server) throw Error(`SDK MCP server not found: ${serverName}`);
      if (isJsonRpcRequest(request.message)) {
        return { mcp_response: await this.handleMcpControlRequest(serverName, request as never, server, signal) };
      } else {
        if (server.onmessage) server.onmessage(request.message);
        return { mcp_response: { jsonrpc: "2.0", result: {}, id: 0 } };
      }
    } else if (request.subtype === "elicitation") {
      if (this.onElicitation) {
        const result = await this.onElicitation(
          {
            serverName: request.mcp_server_name,
            message: request.message,
            mode: request.mode,
            url: request.url,
            elicitationId: request.elicitation_id,
            requestedSchema: request.requested_schema,
            title: request.title,
            displayName: request.display_name,
            description: request.description,
          },
          { signal, requestId: message.request_id },
        );
        if (result === null) return SUPPRESS_RESPONSE;
        return result;
      }
      return { action: "decline" };
    } else if (request.subtype === "request_user_dialog") {
      if (this.onUserDialog) {
        const result = await this.onUserDialog({ dialogKind: request.dialog_kind, payload: request.payload, toolUseID: request.tool_use_id }, { signal, requestId: message.request_id });
        if (result === null) return SUPPRESS_RESPONSE;
        return result;
      }
      debugLog(`[Query] No onUserDialog handler for request_user_dialog (kind=${request.dialog_kind}) — staying silent so a capable client (or the worker's park deadline) settles it`);
      logTelemetryEvent("tengu_request_user_dialog_response_ignored", { shape: "auto_cancel" });
      return SUPPRESS_RESPONSE;
    } else if (request.subtype === "oauth_token_refresh") {
      if (!this.getOAuthToken) throw Error("getOAuthToken callback is not provided.");
      let declineReason: unknown;
      const token =
        (await this.getOAuthToken({
          signal,
          onDecline: (reason) => {
            if (isPlainObjectLocal(reason)) declineReason = reason;
          },
          ...(request.kind !== undefined ? { kind: request.kind } : {}),
        })) ?? null;
      return token === null && declineReason !== undefined ? { accessToken: token, reason: declineReason } : { accessToken: token };
    } else if (request.subtype === "host_auth_token_refresh") {
      if (!this.getHostAuthToken) throw Error("getHostAuthToken callback is not provided.");
      const token = (await this.getHostAuthToken({ signal })) ?? null;
      return typeof token === "string" || token === null ? { authToken: token } : token;
    } else if (request.subtype === "remote_control_work_secret") {
      const answerer = this.workSecretAnswerer;
      if (!answerer) throw Error("refreshWorkSecret callback is not provided.");
      if (!sessionIdsMatch(answerer.sessionId, request.session_id as string)) throw Error("remote_control_work_secret names a session this host did not attach.");
      return { work_secret: (await answerer.refresh(answerer.sessionId, { signal })) || null };
    }
    const uiHandlers: Array<[string, keyof UiHost]> = [
      ["ui_copy", "copy"],
      ["ui_prompt_read", "promptRead"],
      ["ui_prompt_fill", "promptFill"],
      ["ui_prompt_paint", "promptPaint"],
      ["ui_prompt_suggest", "promptSuggest"],
      ["ui_read_selection", "readSelection"],
    ];
    for (const [subtype, handler] of uiHandlers) {
      if (request.subtype === subtype && this.uiHost?.[handler]) {
        const { subtype: _s, ...payload } = request;
        return (this.uiHost[handler] as (payload: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>)(payload, { signal });
      }
    }
    throw Error("Unsupported control request subtype: " + request.subtype);
  }

  private async *readSdkMessages(): AsyncGenerator<Record<string, unknown>> {
    try {
      for await (const message of this.inputStream) {
        this.transport.markDelivered?.(message);
        yield message;
      }
    } finally {
      await this.cleanup();
    }
  }

  /** `initialize`：初始化握手（清单捕获 → buildInitializeRequest → 校验阻塞 hook 支持） */
  async initialize({ first = false }: { first?: boolean } = { first: false }): Promise<Record<string, unknown>> {
    if (!first && !this.initializeHasBeenWritten) await this.initializeWritten;
    let manifests: Record<string, unknown> | undefined;
    let pending: Promise<{ response: Record<string, unknown> }>;
    try {
      if (first && this.initConfig?.captureSdkMcpManifests === true && this.sdkMcpServers.size > 0) {
        manifests = await this.captureSdkMcpServerManifests();
        for (const name of this.sdkMcpToolsChangedDuringCapture) {
          const captured = manifests !== undefined && Object.hasOwn(manifests, name) ? (manifests[name] as Record<string, unknown> | undefined) : undefined;
          if (captured?.toolsListResult !== undefined) manifests![name] = { initializeResult: captured.initializeResult };
        }
      }
      this.sdkMcpToolsChangedDuringCapture.clear();
      const initRequest = this.buildInitializeRequest(manifests);
      if (this.cleanupPerformed) throw this.cleanupCause ?? Error("Query closed before initialize was sent");
      this.writingFirstInitialize = first;
      try {
        pending = this.request(initRequest as never);
      } finally {
        this.writingFirstInitialize = false;
      }
    } finally {
      if (first) this.markInitializeWritten();
    }
    const response = (await pending).response;
    if (this.hasHookSetToBlock()) {
      const blockError =
        response.hook_on_failure_supported !== true
          ? Error('The process answering initialize does not honor onFailure on hook matchers, so a hook that fails would not block. Update Claude Code if it is old, or remove onFailure: "block" from your hooks.')
          : first && response.hooks_applied === false
            ? Error('This session was already running and did not register your hooks, so a hook set to onFailure: "block" would never run. Start a new session, or remove onFailure: "block" from your hooks.')
            : undefined;
      if (blockError !== undefined) {
        this.cleanup(blockError);
        throw blockError;
      }
    }
    if (this.initConfig?.plugins !== undefined && this.initConfig.plugins.length > 0 && response.plugins_applied !== true) {
      debugLog(`[Query.initialize] Claude Code reported plugins_applied=${String(response.plugins_applied)} for ${this.initConfig.plugins.length} plugins sent with pluginDelivery 'initialize'; the process is running with the plugins it was launched with.`, { level: "warn" });
    }
    return response;
  }

  /** `buildInitializeRequest`：初始化请求（hooks → 回调 id 登记） */
  buildInitializeRequest(manifests?: Record<string, unknown>): Record<string, unknown> {
    if (this.hooks && !this.initHooksPayload) {
      this.initHooksPayload = {};
      for (const [event, matchers] of Object.entries(this.hooks)) {
        if (matchers.length <= 0) continue;
        (this.initHooksPayload as Record<string, unknown>)[event] = matchers.map((matcher) => {
          const callbackIds: string[] = [];
          for (const hook of matcher.hooks) {
            const id = `hook_${this.nextCallbackId++}`;
            this.hookCallbacks.set(id, hook);
            callbackIds.push(id);
          }
          return { matcher: matcher.matcher, hookCallbackIds: callbackIds, timeout: matcher.timeout, onFailure: matcher.onFailure };
        });
      }
    }
    const serverNames = this.sdkMcpServers.size > 0 ? Array.from(this.sdkMcpServers.keys()) : undefined;
    const configuredServers = Array.from(this.sdkMcpServers).flatMap(([name, { settings }]) => (Object.keys(settings).length > 0 ? [[name, settings]] : []));
    const serverConfigs = configuredServers.length > 0 ? Object.fromEntries(configuredServers) : undefined;
    return {
      subtype: "initialize",
      hooks: this.initHooksPayload,
      sdkMcpServers: serverNames,
      sdkMcpServerConfigs: serverConfigs,
      sdkMcpServerManifests: manifests,
      jsonSchema: this.jsonSchema,
      systemPrompt: typeof this.initConfig?.systemPrompt === "string" ? [this.initConfig.systemPrompt] : this.initConfig?.systemPrompt,
      appendSystemPrompt: this.initConfig?.appendSystemPrompt,
      planModeInstructions: this.initConfig?.planModeInstructions,
      systemPromptSnapshot: this.initConfig?.systemPromptSnapshot,
      appendSubagentSystemPrompt: this.initConfig?.appendSubagentSystemPrompt,
      toolAliases: this.initConfig?.toolAliases,
      codeRunningMcpTools: this.initConfig?.codeRunningMcpTools,
      excludeDynamicSections: this.initConfig?.excludeDynamicSections,
      agents: this.initConfig?.agents,
      title: this.initConfig?.title,
      skills: Array.isArray(this.initConfig?.skills) ? this.initConfig.skills : undefined,
      webSearchIsolationExemptMcpServers: this.initConfig?.webSearchIsolationExemptMcpServers,
      promptSuggestions: this.initConfig?.promptSuggestions,
      agentProgressSummaries: this.initConfig?.agentProgressSummaries,
      forwardSubagentText: this.initConfig?.forwardSubagentText,
      supportedDialogKinds: this.initConfig?.supportedDialogKinds,
      perTaskStopAffordance: this.initConfig?.perTaskStopAffordance,
      rapidFollowupPreempt: this.initConfig?.rapidFollowupPreempt,
      forwardNestedSubagentToolCalls: this.initConfig?.forwardNestedSubagentToolCalls,
      workspaceTrust: this.initConfig?.workspaceTrust,
      plugins: this.initConfig?.plugins,
    };
  }

  /** `captureSdkMcpServerManifests`：250ms 内并发握手清单（closed/deadline/partial/ok） */
  async captureSdkMcpServerManifests(): Promise<Record<string, unknown> | undefined> {
    const startedAt = performance.now();
    const manifests = new Map<string, { transport: SdkMcpTransport; manifest: Record<string, unknown> }>();
    let closed = false;
    const capture = async (name: string, transport: SdkMcpTransport): Promise<void> => {
      try {
        await this.sdkMcpServers.get(name)?.connection;
        if (closed) return;
        const initResult = await this.handleMcpControlRequest(name, {
          server_name: name,
          message: {
            jsonrpc: "2.0",
            id: MANIFEST_ID_PREFIX + "initialize",
            method: "initialize",
            params: { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: MCP_CLIENT_CAPABILITIES, clientInfo: { ...MCP_CLIENT_INFO, version: "0.3.317" } },
          },
        } as never, transport);
        if (closed) return;
        if (!("result" in initResult)) {
          debugLog(`[Query.captureSdkMcpServerManifests] '${name}' answered initialize with an error; leaving it to the CLI: ${safeStringify(initResult)}`, { level: "warn" });
          return;
        }
        const initializeResult = initResult.result as Record<string, unknown>;
        transport.onmessage?.({ jsonrpc: "2.0", method: "notifications/initialized" });
        const capabilities = initializeResult.capabilities;
        const hasTools = typeof capabilities === "object" && capabilities !== null && "tools" in capabilities && capabilities.tools !== undefined && capabilities.tools !== null;
        let toolsListResult: Record<string, unknown> | undefined;
        if (hasTools) {
          const listResult = await this.handleMcpControlRequest(name, { server_name: name, message: { jsonrpc: "2.0", id: MANIFEST_ID_PREFIX + "tools-list", method: "tools/list" } } as never, transport);
          if (closed) return;
          if (!("result" in listResult)) {
            debugLog(`[Query.captureSdkMcpServerManifests] '${name}' answered tools/list with an error; leaving it to the CLI: ${safeStringify(listResult)}`, { level: "warn" });
            return;
          }
          if ((listResult.result as { nextCursor?: unknown }).nextCursor === undefined) toolsListResult = listResult.result as Record<string, unknown>;
        }
        const manifest = safeParse<Record<string, unknown>>(safeStringify(toolsListResult === undefined ? { initializeResult } : { initializeResult, toolsListResult })!)!;
        manifests.set(name, { transport, manifest });
      } catch (error) {
        if (!closed) {
          debugLog(`[Query.captureSdkMcpServerManifests] '${name}': ${error}; the CLI will handshake it over the control channel`, { level: "warn" });
        }
      }
    };
    const captures = Array.from(this.sdkMcpServers, ([name, { transport }]) => capture(name, transport));
    const settled = Promise.all(captures).then(() => "settled" as const);
    const stopPromise = new Promise<"closed">((resolve) => {
      this.stopSdkMcpManifestCapture = () => resolve("closed");
    });
    const outcome = await raceWithTimeout(Promise.race([settled, stopPromise]), MANIFEST_CAPTURE_DEADLINE_MS);
    closed = true;
    this.stopSdkMcpManifestCapture = undefined;
    const elapsedMs = Math.round(performance.now() - startedAt);
    const stats = { servers: captures.length, captured: manifests.size, elapsed_ms: elapsedMs };
    if (outcome === "closed") {
      featureSad("sdk_mcp_manifest_capture", "closed", stats);
      return;
    }
    if (outcome === undefined) {
      debugLog(`[Query.captureSdkMcpServerManifests] ${manifests.size}/${captures.length} in-process MCP servers captured within ${MANIFEST_CAPTURE_DEADLINE_MS} ms; the rest will handshake over the control channel`, { level: "warn" });
      featureSad("sdk_mcp_manifest_capture", "deadline", stats);
    } else if (manifests.size < captures.length) featureSad("sdk_mcp_manifest_capture", "partial", stats);
    else featureOk("sdk_mcp_manifest_capture", stats);
    if (manifests.size === 0) return;
    const result = Object.fromEntries(
      Array.from(this.sdkMcpServers).flatMap(([name, entry]) => {
        const captured = manifests.get(name);
        return captured !== undefined && captured.transport === entry.transport ? [[name, captured.manifest]] : [];
      }),
    );
    if (Object.keys(result).length === 0) return;
    debugLog(`[Query.captureSdkMcpServerManifests] manifests for [${Object.keys(result).join(", ")}] captured in ${elapsedMs} ms`);
    return result;
  }

  async interrupt(options?: { cancelQueued?: boolean }): Promise<{ still_queued: string[]; cancelled?: string[] } | undefined> {
    return featureSpan("sdk_interrupt", async () => {
      const response = await this.request({ subtype: "interrupt", ...(options?.cancelQueued === true && { cancel_queued: true }) });
      const stillQueued = response.response?.still_queued;
      if (!Array.isArray(stillQueued)) return;
      const cancelled = response.response?.cancelled;
      return {
        still_queued: stillQueued.filter((id) => typeof id === "string"),
        ...(Array.isArray(cancelled) ? { cancelled: cancelled.filter((id) => typeof id === "string") } : {}),
      };
    });
  }

  async setPermissionMode(mode: string): Promise<void> {
    await this.request({ subtype: "set_permission_mode", mode });
  }

  startupMarkReached(): { mark: string; ageMs: number } | undefined {
    const mark = this.startupMark;
    return mark && { mark: mark.mark, ageMs: Math.max(0, Math.round(Date.now() - mark.atMs)) };
  }

  setUiHost(host: UiHost): void {
    this.uiHost = host;
  }

  async setMcpPermissionModeOverride(serverName: string, mode: string): Promise<Record<string, unknown>> {
    return ((await this.request({ subtype: "set_mcp_permission_mode_override", serverName, mode })).response as Record<string, unknown>) ?? {};
  }

  async setChromeBrowserHints(hints: Record<string, unknown>): Promise<void> {
    await this.request({ subtype: "set_chrome_browser_hints", ...hints });
  }

  async setPromptSuggestionsPaused(paused: boolean): Promise<void> {
    await this.request({ subtype: "set_prompt_suggestions_paused", paused });
  }

  awaitControlResponse(requestId: string): Promise<Record<string, unknown>> {
    this.transport.expectControlResponse?.(requestId);
    return new Promise((resolve, reject) => {
      const handle = (response: Record<string, unknown>) => {
        if (response.subtype === "success") {
          const { pending_permission_requests: _p, pending_user_dialog_requests: _u, pending_elicitation_requests: _e, ...rest } = response;
          resolve(rest);
        } else {
          reject(new TelemetrySafeError(response.error as string, "awaitControlResponse: CLI error verdict"));
        }
        if (response.pending_permission_requests || response.pending_user_dialog_requests || response.pending_elicitation_requests) {
          debugLog("[Query] Ignoring prompt-redelivery fields on awaitControlResponse response");
        }
      };
      if (this.cleanupPerformed) {
        reject(queryClosedError());
        return;
      }
      const unmatched = this.unmatchedControlResponses.get(requestId);
      if (unmatched) {
        this.unmatchedControlResponses.delete(requestId);
        handle(unmatched);
        return;
      }
      this.pendingControlResponses.set(requestId, {
        handler: (response) => {
          this.pendingControlResponses.delete(requestId);
          handle(response);
        },
        reject,
      });
    });
  }

  async setModel(model: string): Promise<void> {
    await this.request({ subtype: "set_model", model });
  }

  async setMaxThinkingTokens(maxThinkingTokens: number, display?: unknown): Promise<void> {
    await this.request({ subtype: "set_max_thinking_tokens", max_thinking_tokens: maxThinkingTokens, thinking_display: display });
  }

  async applyFlagSettings(settings: Record<string, unknown>): Promise<void> {
    await featureSpan("sdk_apply_flag_settings", async () => {
      await this.request({ subtype: "apply_flag_settings", settings });
    });
  }

  async getSettings(): Promise<unknown> {
    return (await this.request({ subtype: "get_settings" })).response;
  }

  async getHooksListing(): Promise<unknown> {
    return (await this.request({ subtype: "get_hooks_listing" })).response;
  }

  async getTaskOutput(taskId: string): Promise<unknown> {
    return (await this.request({ subtype: "get_task_output", task_id: taskId })).response;
  }

  async listPermissionRules(): Promise<unknown> {
    return (await this.request({ subtype: "list_permission_rules" })).response;
  }

  async updateSettings(source: string, settings: unknown): Promise<void> {
    await featureSpan("sdk_update_settings", async () => {
      await this.request({ subtype: "update_settings", source, settings });
    });
  }

  async rewindFiles(userMessageId: string, options?: { dryRun?: boolean }): Promise<unknown> {
    return featureSpan("sdk_rewind_files", async () => (await this.request({ subtype: "rewind_files", user_message_id: userMessageId, dry_run: options?.dryRun })).response);
  }

  async cancelAsyncMessage(messageUuid: string): Promise<unknown> {
    return (await this.request({ subtype: "cancel_async_message", message_uuid: messageUuid })).response.cancelled;
  }

  async seedReadState(path: string, mtime: unknown): Promise<void> {
    await this.request({ subtype: "seed_read_state", path, mtime });
  }

  async setCwd(path: string, options?: { trustAccepted?: boolean; trustedDirectory?: boolean }): Promise<unknown> {
    return featureSpan(
      "sdk_set_cwd",
      async () =>
        (
          await this.request({
            subtype: "set_cwd",
            path,
            ...(options?.trustAccepted !== undefined ? { trust_accepted: options.trustAccepted } : {}),
            ...(options?.trustedDirectory !== undefined ? { trusted_directory: options.trustedDirectory } : {}),
          })
        ).response,
    );
  }

  async claimSession(claim: Record<string, unknown> & { include_initialize?: boolean }): Promise<Record<string, unknown>> {
    const claimRequest = featureSpan("sdk_claim_session", async () =>
      (await this.request({ subtype: "claim_session", ...claim, include_initialize: claim.include_initialize ?? true })).response as Record<string, unknown>,
    );
    const previous = this.initialization;
    this.initialization = claimRequest.then(
      async (response) => {
        if ((response as { initialize?: Record<string, unknown> }).initialize === undefined) return previous;
        const claimed = (response as { initialize: Record<string, unknown> }).initialize;
        const fallback = await previous.then(
          (init) => ({
            hooks_applied: init.hooks_applied,
            plugins_applied: init.plugins_applied,
            code_running_mcp_tools_applied: init.code_running_mcp_tools_applied,
          }),
          () => ({ hooks_applied: undefined, plugins_applied: undefined, code_running_mcp_tools_applied: undefined }),
        );
        const hooksApplied = claimed.hooks_applied ?? fallback.hooks_applied;
        const pluginsApplied = claimed.plugins_applied ?? fallback.plugins_applied;
        const codeRunningApplied = claimed.code_running_mcp_tools_applied ?? fallback.code_running_mcp_tools_applied;
        return {
          ...claimed,
          ...(hooksApplied !== undefined ? { hooks_applied: hooksApplied } : {}),
          ...(pluginsApplied !== undefined ? { plugins_applied: pluginsApplied } : {}),
          ...(codeRunningApplied !== undefined ? { code_running_mcp_tools_applied: codeRunningApplied } : {}),
        };
      },
      () => previous,
    );
    this.initialization.catch(() => {});
    return claimRequest;
  }

  async enableRemoteControl(enabled: boolean, name?: string, options?: { reattachSessionId?: string; keepSessionOnExit?: boolean; workSecret?: string; refreshWorkSecret?: (sessionId: string, options: { signal: AbortSignal }) => Promise<string | null | undefined> }): Promise<Record<string, unknown>> {
    const generation = ++this.remoteControlCallGeneration;
    const previousAnswerer = this.workSecretAnswerer;
    const secretSessionId = options?.reattachSessionId || (options?.workSecret === undefined ? undefined : sessionIdFromWorkSecret(options.workSecret));
    const answerer =
      enabled && options?.workSecret !== undefined && options.refreshWorkSecret && secretSessionId !== undefined
        ? { sessionId: secretSessionId, refresh: options.refreshWorkSecret }
        : undefined;
    this.workSecretAnswerer = answerer;
    let response: Record<string, unknown>;
    try {
      response = (
        await this.request({
          subtype: "remote_control",
          enabled,
          ...(name !== undefined ? { name } : {}),
          reattach_session_id: options?.reattachSessionId,
          keep_session_on_exit: options?.keepSessionOnExit,
          work_secret: options?.workSecret,
        })
      ).response as Record<string, unknown>;
    } catch (error) {
      if (generation === this.remoteControlCallGeneration) this.workSecretAnswerer = undefined;
      throw error;
    }
    if (enabled && generation === this.remoteControlCallGeneration) {
      const bridgeSessionId = response.bridge_session_id;
      const candidates = [answerer, previousAnswerer];
      this.workSecretAnswerer = typeof bridgeSessionId === "string" ? candidates.find((candidate) => candidate !== undefined && sessionIdsMatch(candidate.sessionId, bridgeSessionId)) : undefined;
    }
    return response;
  }

  async submitFeedback(description: string, options?: { surface?: string; draft_id?: string; type?: string; title?: string; area?: string; attach_transcript?: boolean; save_locally?: boolean }): Promise<unknown> {
    return (
      await this.request({
        subtype: "submit_feedback",
        description,
        surface: options?.surface,
        draft_id: options?.draft_id,
        type: options?.type,
        title: options?.title,
        area: options?.area,
        attach_transcript: options?.attach_transcript,
        save_locally: options?.save_locally,
      })
    ).response;
  }

  async submitSurveyFeedback(survey: Record<string, unknown>): Promise<unknown> {
    return (await this.request({ subtype: "submit_survey_feedback", ...survey })).response;
  }

  async renameSession(title: string, sessionId?: string): Promise<void> {
    await this.request({ subtype: "rename_session", title, source: "host", session_id: sessionId });
  }

  async generateSessionTitle(description: string, options?: { persist?: boolean }): Promise<unknown> {
    return featureSpan("sdk_session_title_generate", async () => (await this.request({ subtype: "generate_session_title", description, persist: options?.persist })).response.title);
  }

  async askSideQuestion(question: string, options?: { history?: unknown[]; signal?: AbortSignal }): Promise<Record<string, unknown> | null> {
    return featureSpan(
      "sdk_side_question",
      async () => {
        const response = (
          await this.request({ subtype: "side_question", question, ...(options?.history?.length ? { history: [...options.history] } : {}) }, { signal: options?.signal })
        ).response as Record<string, unknown>;
        return response.response === null
          ? null
          : {
              response: response.response,
              synthetic: (response.synthetic as boolean | undefined) ?? false,
              ...(response.refusal_fallback ? {
                refusalFallback: {
                  originalModel: (response.refusal_fallback as { original_model: string }).original_model,
                  fallbackModel: (response.refusal_fallback as { fallback_model: string }).fallback_model,
                  content: (response.refusal_fallback as { content: unknown }).content,
                },
              } : {}),
            };
      },
      () => (options?.signal?.aborted ? "cancelled" : "error"),
    );
  }

  async launchUltrareview(args: unknown, options?: { confirm?: boolean }): Promise<unknown> {
    return (await this.request({ subtype: "ultrareview_launch", args, confirm: options?.confirm ?? false })).response;
  }

  async messageRated(rating: { messageUuid: string; sentiment: string; surface: string; cleared?: boolean }): Promise<void> {
    await this.request({
      subtype: "message_rated",
      messageUuid: rating.messageUuid,
      sentiment: rating.sentiment,
      surface: rating.surface,
      cleared: rating.cleared ?? false,
    });
  }

  processPendingPermissionRequests(requests: Array<{ request_id: string; request: Record<string, unknown> & { subtype: string } }>): void {
    for (const message of requests) {
      if (message.request.subtype === "can_use_tool") {
        this.handleControlRequest({ ...message, request: { ...message.request, server_policy_ask_only: undefined } }).catch(() => {});
      }
    }
  }

  processPendingUserDialogRequests(requests: Array<{ request_id: string; request: Record<string, unknown> & { subtype: string } }>): void {
    for (const message of requests) {
      if (message.request.subtype === "request_user_dialog") this.handleControlRequest(message as never).catch(() => {});
    }
  }

  /** `request`：宿主 → CLI 控制请求（promptHold 门 + abort 回传 cancel_request） */
  request(request: Record<string, unknown> & { subtype: string }, options?: { signal?: AbortSignal }): Promise<{ response: Record<string, unknown>; [key: string]: unknown }> {
    const signal = options?.signal;
    if (signal?.aborted) return Promise.reject(signal.reason ?? Error("Control request aborted"));
    if (this.cleanupPerformed) return Promise.reject(queryClosedError());
    const requestId = Math.random().toString(36).substring(2, 15);
    this.transport.expectControlResponse?.(requestId);
    const frame = safeStringify({ request_id: requestId, type: "control_request", request }) + "\n";
    const isInitialize = request.subtype === "initialize";
    return new Promise((resolve, reject) => {
      let removeAbortListener: (() => void) | undefined;
      let wrote = false;
      const settle = (response: Record<string, unknown>) => {
        this.pendingControlResponses.delete(requestId);
        removeAbortListener?.();
        resolve(response as never);
      };
      const fail = (error: unknown) => {
        this.pendingControlResponses.delete(requestId);
        removeAbortListener?.();
        reject(error);
      };
      if (signal) {
        const onAbort = () => {
          fail(signal.reason ?? Error("Control request aborted"));
          if (!wrote) return;
          try {
            Promise.resolve(this.transport.write(safeStringify({ type: "control_cancel_request", request_id: requestId }) + "\n")).catch(() => {});
          } catch {}
        };
        signal.addEventListener("abort", onAbort, { once: true });
        removeAbortListener = () => {
          signal.removeEventListener("abort", onAbort);
        };
      }
      this.pendingControlResponses.set(requestId, {
        handler: (response) => {
          if (response.subtype === "success") settle(response);
          else {
            fail(
              enrichError(Error(response.error as string), {
                telemetryMessage: `Claude Code control request failed (${request.subtype})`,
                errorClass: "control_request_failed",
                errorCode: typeof response.error_code === "string" && ERROR_CODE_RE.test(response.error_code) ? response.error_code : undefined,
              }) as unknown as Record<string, unknown>,
            );
          }
          if (!isInitialize && (response.pending_permission_requests || response.pending_user_dialog_requests || response.pending_elicitation_requests)) {
            debugLog(`[Query] Ignoring prompt-redelivery fields on non-initialize response (subtype=${request.subtype})`);
          } else {
            if (response.pending_permission_requests) this.processPendingPermissionRequests(response.pending_permission_requests as never);
            if (response.pending_user_dialog_requests) this.processPendingUserDialogRequests(response.pending_user_dialog_requests as never);
          }
        },
        reject: fail,
      });
      const write = () => {
        if (signal?.aborted) return;
        wrote = true;
        return this.transport.write(frame);
      };
      try {
        const hold = this.promptHold;
        (hold !== undefined && PROMPT_HOLD_ALLOWED.has(request.subtype)
          ? this.writeBehindPromptHold(hold, write)
          : this.initializeHasBeenWritten || this.writingFirstInitialize
            ? Promise.resolve(write())
            : this.initializeWritten.then(write)
        ).catch(fail);
      } catch (error) {
        fail(error);
      }
    });
  }

  initializationResult(): Promise<Record<string, unknown>> {
    return this.initialization;
  }

  writeAfterInitialize(frame: string): Promise<unknown> {
    if (this.initializeHasBeenWritten) return Promise.resolve(this.transport.write(frame));
    return this.initializeWritten.then(() => this.transport.write(frame));
  }

  writePrompt(frame: string): Promise<void> {
    if (this.promptHold === undefined) return this.writeAfterInitialize(frame).then(() => {});
    return this.writeBehindPromptHold(this.promptHold, () => this.transport.write(frame)).then(() => {});
  }

  reinitialize(): Promise<Record<string, unknown>> {
    return featureSpan("sdk_reinitialize", () => this.initialize({ first: false }));
  }

  async supportedCommands(): Promise<unknown> {
    const { commands } = await this.initialization;
    return this.latestCommands ?? commands;
  }

  async supportedModels(): Promise<unknown> {
    return (await this.initialization).models;
  }

  async supportedAgents(): Promise<unknown> {
    return (await this.initialization).agents;
  }

  async reconnectMcpServer(serverName: string): Promise<void> {
    await this.request({ subtype: "mcp_reconnect", serverName });
  }

  async toggleMcpServer(serverName: string, enabled: boolean): Promise<void> {
    await featureSpan("sdk_mcp_toggle_server", async () => {
      await this.request({ subtype: "mcp_toggle", serverName, enabled });
    });
  }

  async readMcpResource(serverName: string, uri: string): Promise<unknown> {
    return (await this.request({ subtype: "mcp_read_resource", serverName, uri })).response;
  }

  async enableChannel(serverName: string): Promise<void> {
    await featureSpan("sdk_mcp_enable_channel", async () => {
      await this.request({ subtype: "channel_enable", serverName });
    });
  }

  async mcpAuthenticate(serverName: string, redirectUri: string, options?: { redirectUriOnly?: boolean }): Promise<unknown> {
    return (
      await this.request({
        subtype: "mcp_authenticate",
        serverName,
        redirectUri,
        redirectUriOnly: options?.redirectUriOnly,
      })
    ).response;
  }

  async mcpClearAuth(serverName: string): Promise<unknown> {
    return (await this.request({ subtype: "mcp_clear_auth", serverName })).response;
  }

  async mcpSubmitOAuthCallbackUrl(serverName: string, callbackUrl: string): Promise<unknown> {
    return (await this.request({ subtype: "mcp_oauth_callback_url", serverName, callbackUrl })).response;
  }

  async claudeAuthenticate(loginWithClaudeAi: boolean): Promise<unknown> {
    return (await this.request({ subtype: "claude_authenticate", loginWithClaudeAi })).response;
  }

  async claudeOAuthCallback(authorizationCode: string, state: string): Promise<unknown> {
    return (await this.request({ subtype: "claude_oauth_callback", authorizationCode, state })).response;
  }

  async claudeOAuthWaitForCompletion(): Promise<unknown> {
    return (await this.request({ subtype: "claude_oauth_wait_for_completion" })).response;
  }

  async mcpServerStatus(): Promise<unknown> {
    return (await this.request({ subtype: "mcp_status" })).response.mcpServers;
  }

  async getContextUsage(options: Record<string, unknown>): Promise<unknown> {
    return (await this.request({ subtype: "get_context_usage", ...options })).response;
  }

  async usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET(options?: { skipBehaviors?: boolean }): Promise<unknown> {
    return (await this.request({ subtype: "get_usage", ...(options?.skipBehaviors && { skip_behaviors: true }) })).response;
  }

  async getMemoryDialog(): Promise<unknown> {
    return (await this.request({ subtype: "get_memory_dialog" })).response;
  }

  async getSkillsDialog(): Promise<unknown> {
    return (await this.request({ subtype: "get_skills_dialog" })).response;
  }

  async getStatus(): Promise<unknown> {
    return (await this.request({ subtype: "get_status" })).response;
  }

  async exportConversation(): Promise<unknown> {
    return (await this.request({ subtype: "export_conversation" })).response;
  }

  async readCloudSessions(request: Record<string, unknown> & { subtype: string }, options?: { signal?: AbortSignal }): Promise<unknown> {
    return (await this.request(request, options)).response;
  }

  async getChromeDialog(): Promise<unknown> {
    return (await this.request({ subtype: "get_chrome_dialog" })).response;
  }

  async getChromeBrowsers(): Promise<unknown> {
    return (await this.request({ subtype: "get_chrome_browsers" })).response;
  }

  async selectChromeBrowser(deviceId: string): Promise<unknown> {
    return (await this.request({ subtype: "select_chrome_browser", device_id: deviceId })).response;
  }

  async getSandboxDialog(): Promise<unknown> {
    return (await this.request({ subtype: "get_sandbox_dialog" })).response;
  }

  async readFile(path: string, options?: { maxBytes?: number; encoding?: string }): Promise<unknown | null> {
    try {
      return (await this.request({ subtype: "read_file", path, max_bytes: options?.maxBytes, encoding: options?.encoding })).response;
    } catch {
      return null;
    }
  }

  async getPlan(): Promise<unknown> {
    return (await this.request({ subtype: "get_plan" })).response;
  }

  async reloadPlugins(options?: { holdOnCacheImpact?: boolean; addPlugins?: string[] }): Promise<unknown> {
    return featureSpan(
      "sdk_reload_plugins",
      async () =>
        (
          await this.request({
            subtype: "reload_plugins",
            ...(options?.holdOnCacheImpact ? { hold_on_cache_impact: true } : {}),
            ...(options?.addPlugins && options.addPlugins.length > 0 ? { add_plugins: options.addPlugins } : {}),
          })
        ).response,
    );
  }

  async reloadSkills(): Promise<unknown> {
    return featureSpan("sdk_reload_skills", async () => (await this.request({ subtype: "reload_skills" })).response);
  }

  async reloadOutputStyles(): Promise<unknown> {
    return featureSpan("sdk_reload_output_styles", async () => (await this.request({ subtype: "reload_output_styles" })).response);
  }

  /** `setMcpServers`：SDK/普通服务器分流（移除/复用告警/策略替换） */
  async setMcpServers(servers: Record<string, Record<string, unknown>>): Promise<unknown> {
    return featureSpan("sdk_mcp_set_servers", async () => {
      const sdkServers: Record<string, SdkMcpServerInput> = {};
      const regularServers: Record<string, Record<string, unknown>> = {};
      for (const [name, server] of Object.entries(servers)) {
        if ((server as { type?: string }).type === "sdk" && "instance" in server) sdkServers[name] = server as unknown as SdkMcpServerInput;
        else regularServers[name] = server;
      }
      const registered = new Set(this.sdkMcpServers.keys());
      const desired = new Set(Object.keys(sdkServers));
      for (const name of registered) if (!desired.has(name)) await this.disconnectSdkMcpServer(name);
      for (const [name, server] of Object.entries(sdkServers)) {
        const existing = this.sdkMcpServers.get(name);
        if (!existing) {
          this.connectSdkMcpServer(name, server);
          continue;
        }
        const { settings, ignored } = serverSettingsOf(server);
        this.warnIgnoredServerFields(name, server, ignored);
        if (
          settings.timeout !== existing.settings.timeout ||
          settings.disableAutoBackground !== existing.settings.disableAutoBackground ||
          settings.connectorId !== existing.settings.connectorId
        ) {
          debugLog(`[Query.setMcpServers] MCP server '${name}' is already registered, so the different timeout, disableAutoBackground or connectorId passed to setMcpServers is ignored; remove and re-add the server to change it`);
        }
        if (settings.tools !== undefined && !toolsPoliciesEqual(settings.tools, existing.settings.tools)) {
          debugLog(
            settings.tools.length === 0
              ? `[Query.setMcpServers] MCP server '${name}': per-tool policy cleared`
              : `[Query.setMcpServers] MCP server '${name}': per-tool policy replaced (${settings.tools.length} ${settings.tools.length === 1 ? "entry" : "entries"})`,
          );
          existing.settings = { ...existing.settings, tools: settings.tools };
        }
      }
      const described: Record<string, unknown> = {};
      for (const name of Object.keys(sdkServers)) {
        described[name] = { type: "sdk", name, ...this.sdkMcpServers.get(name)?.settings };
      }
      return (await this.request({ subtype: "mcp_set_servers", servers: { ...regularServers, ...described } })).response;
    });
  }

  async accountInfo(): Promise<unknown> {
    return (await this.initialization).account;
  }

  /** `streamInput`：宿主输入泵（promptHold 批量后写；双向需求时等 run 结束再关 stdin） */
  async streamInput(messages: AsyncIterable<Record<string, unknown>>): Promise<void> {
    debugLog("[Query.streamInput] Starting to process input stream");
    try {
      if (!this.initializeHasBeenWritten) await this.initializeWritten;
      let count = 0;
      const heldWrites: Array<Promise<boolean>> = [];
      for await (const message of messages) {
        count++;
        debugLog(`[Query.streamInput] Processing message ${count}: ${message.type}`);
        if (this.abortController?.signal.aborted || (this.promptHold !== undefined && this.cleanupPerformed)) break;
        const frame = safeStringify(this.verbatimPrompts ? { ...message, client_composed: true } : message) + "\n";
        if (this.promptHold === undefined) await Promise.resolve(this.writeStreamMessage(frame!));
        else heldWrites.push(this.writeBehindPromptHold(this.promptHold, () => this.writeStreamMessage(frame!)));
      }
      debugLog(`[Query.streamInput] Finished processing ${count} messages from input stream`);
      if (this.promptHold !== undefined) heldWrites.push(this.promptHold);
      if ((await Promise.all(heldWrites)).includes(false)) return;
      if (count > 0 && this.hasBidirectionalNeeds()) {
        debugLog("[Query.streamInput] Has bidirectional needs, waiting for the run to end");
        await this.waitForRunEnd();
      }
      debugLog("[Query] Calling transport.endInput() to close stdin to CLI process");
      this.transport.endInput?.();
    } catch (error) {
      if (!(error instanceof SdkAbortError)) throw error;
    }
  }

  private writeStreamMessage(frame: string): unknown {
    this.runEnded = false;
    this.resultReceived = false;
    this.clearRunEndCeiling();
    return this.transport.write(frame);
  }

  endRun(): void {
    if (this.runEnded) return;
    this.runEnded = true;
    this.clearRunEndCeiling();
    this.runEndedResolve?.();
    if (this.isSingleUserTurn) {
      debugLog("[Query.readMessages] Run ended for single-turn query, closing stdin");
      this.transport.endInput?.();
    }
  }

  armRunEndCeiling(): void {
    this.clearRunEndCeiling();
    if (this.runEnded || this.cleanupPerformed || this.runEndCeilingMs <= 0) return;
    this.runEndCeilingTimer = setTimeout(
      () => {
        debugLog(`[Query.readMessages] No 'idle' ${this.runEndCeilingMs}ms after the last result, ending the run`);
        this.endRun();
      },
      Math.min(this.runEndCeilingMs, MAX_TIMER_MS),
    );
    this.runEndCeilingTimer.unref?.();
  }

  clearRunEndCeiling(): void {
    clearTimeout(this.runEndCeilingTimer);
    this.runEndCeilingTimer = undefined;
  }

  waitForRunEnd(): Promise<void> {
    if (this.runEnded) {
      debugLog("[Query.waitForRunEnd] Run already ended, returning immediately");
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const signal = this.abortController?.signal;
      if (this.cleanupPerformed || signal?.aborted) {
        resolve();
        return;
      }
      const onAbort = () => resolve();
      signal?.addEventListener("abort", onAbort, { once: true });
      this.addCleanupCallback(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      });
      this.runEndedResolve = () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      };
    });
  }

  handleHookCallbacks(callbackId: string, input: unknown, toolUseId: unknown, signal: AbortSignal): Promise<unknown> {
    const callback = this.hookCallbacks.get(callbackId);
    if (!callback) throw Error(`${HOOK_CALLBACK_NOT_FOUND}: ${callbackId}`);
    return callback(input, toolUseId, { signal });
  }

  connectSdkMcpServer(name: string, server: SdkMcpServerInput): void {
    const transport = new SdkMcpTransport((message) => this.sendMcpServerMessageToCli(name, message));
    const connection = server.instance.connect(transport).catch((error) => {
      if (this.sdkMcpServers.get(name)?.transport === transport) this.sdkMcpServers.delete(name);
      debugLog(`[Query.connectSdkMcpServer] Failed to connect MCP server '${name}': ${error}`, { level: "error" });
    });
    const { settings, ignored } = serverSettingsOf(server);
    this.warnIgnoredServerFields(name, server, ignored);
    this.sdkMcpServers.set(name, { transport, settings, connection });
  }

  private warnIgnoredServerFields(name: string, server: unknown, ignored: string[]): void {
    for (const field of ignored) {
      const problem = field === "tools" ? toolsPolicyProblem(server) : undefined;
      debugLog(problem ? `[Query] MCP server '${name}': ${describeToolsProblem(problem)}` : `[Query] MCP server '${name}': ignoring malformed ${field} in its config`);
    }
  }

  async disconnectSdkMcpServer(name: string): Promise<void> {
    const entry = this.sdkMcpServers.get(name);
    if (entry) {
      // 该服务器名下**所有**在途请求都要 reject,不只是 manifest 捕获前缀:
      // CLI 已发出的 mcp_message 键为 `${name}:<cli-id>`,只清 manifest 前缀会让它们
      // 幸存 → CLI 的控制请求永远等不到响应(工具调用挂起至会话结束),且 cancelControllers
      // 条目滞留、同 id 重试被去重跳过 —— 两条恢复路径全堵死。
      const serverPrefix = `${name}:`;
      for (const [key, pending] of this.pendingMcpResponses) {
        if (!key.startsWith(serverPrefix)) continue;
        this.pendingMcpResponses.delete(key);
        const capturing = key.startsWith(`${serverPrefix}${MANIFEST_ID_PREFIX}`);
        pending.reject(
          Error(
            capturing
              ? "MCP server was removed during the manifest capture"
              : `MCP server '${name}' was removed while a tool call was in flight`,
          ),
        );
      }
      await entry.transport.close();
      if (this.sdkMcpServers.get(name) === entry) this.sdkMcpServers.delete(name);
    }
  }

  sendMcpServerMessageToCli(name: string, message: Record<string, unknown>): void {
    if ("id" in message && message.id !== null && message.id !== undefined) {
      const key = `${name}:${String(message.id)}`;
      const pending = this.pendingMcpResponses.get(key);
      if (pending) {
        pending.resolve(message);
        this.pendingMcpResponses.delete(key);
        return;
      }
      if (typeof message.id === "string" && message.id.startsWith(MANIFEST_ID_PREFIX)) {
        debugLog(`[Query.sendMcpServerMessageToCli] Dropping late manifest-capture reply from '${name}' (${message.id})`);
        return;
      }
    }
    const frame = safeStringify({
      type: "control_request",
      request_id: crypto.randomUUID(),
      request: { subtype: "mcp_message", server_name: name, message },
    }) + "\n";
    if (!this.initializeHasBeenWritten && isToolsListChangedNotification(message)) this.sdkMcpToolsChangedDuringCapture.add(name);
    this.writeAfterInitialize(frame!).catch((error) => {
      debugLog(`[Query.sendMcpServerMessageToCli] Transport write failed: ${error}`, { level: "error" });
    });
  }

  handleMcpControlRequest(
    name: string,
    message: { server_name: string; message: Record<string, unknown> },
    transport: SdkMcpTransport,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const id = "id" in message.message ? (message.message as { id: unknown }).id : null;
    const key = `${name}:${String(id)}`;
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const drop = () => {
        this.pendingMcpResponses.delete(key);
      };
      const settle = (value: Record<string, unknown>) => {
        drop();
        resolve(value);
      };
      const fail = (error: unknown) => {
        drop();
        reject(error);
      };
      // 同 (server_name, id) 重复投递:直接覆盖会让前一个 promise 从表里消失 ——
      // 连 cleanup 的批量 reject 都够不着,成为永久孤儿。显式让旧的失败。
      const previous = this.pendingMcpResponses.get(key);
      if (previous) previous.reject(Error(`Duplicate in-flight MCP request for '${name}'; superseded`));
      this.pendingMcpResponses.set(key, { resolve: settle, reject: fail });
      // signal 必须消费:control_cancel_request 只 abort controller(handleControlCancelRequest),
      // mcp 分支不接 signal 的话取消无法解锁 —— 工具 handler 挂起时 CLI 的控制请求
      // 会一直等到会话结束。与 canUseTool/hook/elicitation 分支的同款处理。
      if (signal) {
        if (signal.aborted) {
          drop();
          fail(Error(signal.reason || "aborted"));
          return;
        }
        signal.addEventListener(
          "abort",
          () => {
            drop();
            fail(Error(signal.reason || "aborted"));
          },
          { once: true },
        );
      }
      if (transport.onmessage) transport.onmessage(message.message);
      else {
        drop();
        fail(Error("No message handler registered"));
        return;
      }
    });
  }
}
