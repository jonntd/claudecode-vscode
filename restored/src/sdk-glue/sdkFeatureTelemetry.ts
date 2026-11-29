/**
 * SDK 侧特性遥测（tengu_feature_ok/bad/sad）+ SDK 调试日志（DEBUG_CLAUDE_AGENT_SDK）。
 *
 * 来源：vendor/bundle.pretty.js 91854-91941（另借紧邻常量 PNn @91853）
 *   - [91853]        PNn（事件队列上限 1000）
 *   - [91854-91856]  INn（freshQueueState）
 *   - [91857-91860]  DNn（enqueueEvent：满 1000 丢最旧 + droppedEventCount++）
 *   - [91861-91863]  NHe（每 host 遥测队列容器）
 *   - [91864]        LNn（PerObjectMemo 记忆体）
 *   - [91865-91867]  NNn（解析到根会话 host）
 *   - [91868-91875]  KT（logSdkTelemetryEvent：sink 未挂接 → 入队 async:false；已挂接 → 直达）
 *   - [91876-91878]  MHe（tengu_feature_ok）
 *   - [91879-91881]  MNn（tengu_feature_bad）
 *   - [91882-91884]  Uq（tengu_feature_sad）
 *   - [91885-91892]  ys（runFeatureTelemetry：成功 ok / 抛错前 bad，错误码由回调归一）
 *   - [91893-91897]  FHe（SDK 调试日志状态）
 *   - [91898]        UNn（PerObjectMemo 记忆体）
 *   - [91899-91901]  $He（解析到当前会话 host —— 注意与 NNn 的根会话解析不同）
 *   - [91902-91917]  BHe（initSdkDebugLog：env 开关 → <configHome>/debug/sdk-<uuid>.txt）
 *   - [91918-91920]  FNn（debugLogLocator：{namespace:"log", sessionId:logStem, channel:"debug"}）
 *   - [91921-91924]  $Nn（getSdkDebugFilePath）
 *   - [91925-91941]  Qs（writeSdkDebugLog：sink 优先经 locator append，否则直写文件）
 *
 * 原始压缩符号 → 新命名对照表：
 *   PNn → TELEMETRY_EVENT_QUEUE_MAX（1000）
 *   INn → freshQueueState
 *   DNn → enqueueEvent
 *   NHe → SdkTelemetryEventQueue
 *   LNn → sdkTelemetryQueueMemo
 *   NNn → currentSdkTelemetryQueue
 *   KT  → logSdkTelemetryEvent
 *   MHe → reportFeatureOk
 *   MNn → reportFeatureBad
 *   Uq  → reportFeatureSad
 *   ys  → runFeatureTelemetry
 *   FHe → SdkDebugLogState
 *   UNn → sdkDebugLogMemo
 *   $He → currentSdkDebugLogState
 *   BHe → initSdkDebugLog
 *   FNn → debugLogLocator
 *   $Nn → getSdkDebugFilePath
 *   Qs  → writeSdkDebugLog
 *
 * 跨段借用的符号（未在本区间，等价注入/复用既有模块）：
 *   mo  → PerObjectMemo（../core/noWorkingDirError；bundle @66969）
 *   t1  → hostStateOf（../core/sessionContext；bundle @71800-71802，根会话解析）
 *   E_  → getSessionContext（../core/sessionContext；bundle @71794-71796，当前会话解析）
 *   VUe → isTruthyEnvValue（../core/envBooleans；bundle VUe@72053 + er@66894）
 *   LT  → brandFeatureName（../env/telemetryQueue；bundle LT@69282 → r7）
 *   iUe → normalizeErrorCode（../env/telemetryQueue；bundle iUe@69349）
 *   rV  → node:path（bundle @60073）
 *   UHe → node:crypto（bundle @60072）
 *   GUe → node:os（homedir）
 *   fm  → configHomeDir（bundle @72068：YUe 按 CLAUDE_CONFIG_DIR 值记忆化的
 *         `(sT() ?? join(homedir(), ".claude")).normalize("NFC")`；sT @72044-72046 ≡
 *         ../core/stringSanitize.claudeConfigDirRaw；本文件等价实现带键记忆化）
 *   N2e → 作用域 fs（bundle @85225-85227：AsyncLocalStorage getStore() ?? L2e 包装；
 *         本文件以 setSdkScopedFs 注入面 + fs/promises 缺省实现替代，见 [还原省略]）
 *
 * 注：与 ../env/telemetryQueue（CLI 区间 16241-16281 的 ol/tg/nu/si 镜像）为 bundle 内
 * 两份独立代码拷贝 —— LNn 与 Jmt 是两个互不共享状态的 PerObjectMemo 实例，故本文件
 * 按区间 1:1 重建队列而非复用其队列实现；品牌化/错误码帮手（LT/iUe）为共享帮手，直接复用。
 */

import * as crypto from "crypto";
import * as fsPromises from "fs/promises";
import * as os from "os";
import * as path from "path";

import { PerObjectMemo } from "../core/noWorkingDirError";
import { getSessionContext, hostStateOf } from "../core/sessionContext";
import { isTruthyEnvValue } from "../core/envBooleans";
import { claudeConfigDirRaw } from "../core/stringSanitize";
import { brandFeatureName, normalizeErrorCode } from "../env/telemetryQueue";

// ============================================================================
// PNn（@91853，紧邻区间头部借用）：sink 挂接前的事件队列上限
// ============================================================================

const TELEMETRY_EVENT_QUEUE_MAX = 1000;

/** KT 入队事件形态（async 恒为 false）。 */
export interface SdkTelemetryEventData {
  eventName: string;
  metadata: unknown;
  async: boolean;
}

/** 遥测事件 sink（由遥测子系统在启动时挂接）。 */
export interface SdkTelemetryEventSink {
  logEvent(eventName: string, metadata: unknown): void;
}

/** INn 返回的队列状态形态。 */
export interface SdkTelemetryQueueState {
  eventQueue: SdkTelemetryEventData[];
  sink: SdkTelemetryEventSink | null;
  droppedEventCount: number;
}

// ============================================================================
// 队列（@91853-91875）
// ============================================================================

/** INn（@91854-91856）：空白队列状态。 */
function freshQueueState(): SdkTelemetryQueueState {
  return { eventQueue: [], sink: null, droppedEventCount: 0 };
}

/** DNn（@91857-91860）：入队；满 1000 条时丢弃最旧一条并计数。 */
function enqueueEvent(state: SdkTelemetryQueueState, event: SdkTelemetryEventData): void {
  if (state.eventQueue.length >= TELEMETRY_EVENT_QUEUE_MAX) {
    state.eventQueue.shift();
    state.droppedEventCount++;
  }
  state.eventQueue.push(event);
}

/** NHe（@91861-91863）：每 host 遥测事件队列容器。 */
class SdkTelemetryEventQueue {
  state = freshQueueState();
}

/** LNn（@91864）：每 host 记忆体（mo）。 */
const sdkTelemetryQueueMemo = new PerObjectMemo<SdkTelemetryEventQueue>(() => new SdkTelemetryEventQueue());

/** NNn（@91865-91867）：解析到根会话 host（t1(LNn)）。 */
function currentSdkTelemetryQueue(): SdkTelemetryEventQueue {
  return hostStateOf(sdkTelemetryQueueMemo);
}

/**
 * KT（@91868-91875）：上报遥测事件。
 * sink 未挂接 → 入队（async:false）；已挂接 → 直达 sink.logEvent。
 */
export function logSdkTelemetryEvent(eventName: string, metadata: unknown): void {
  const state = currentSdkTelemetryQueue().state;
  if (state.sink === null) {
    enqueueEvent(state, { eventName, metadata, async: false });
    return;
  }
  state.sink.logEvent(eventName, metadata);
}

// ============================================================================
// tengu_feature_ok/bad/sad（@91876-91892）
// ============================================================================

/** MHe（@91876-91878）：tengu_feature_ok。 */
export function reportFeatureOk(feature: string, metadata?: Record<string, unknown>): void {
  logSdkTelemetryEvent("tengu_feature_ok", { ...metadata, feature_name: brandFeatureName(feature) });
}

/** MNn（@91879-91881）：tengu_feature_bad（可恢复错误路径）。 */
export function reportFeatureBad(feature: string, errorCode: unknown, metadata?: Record<string, unknown>): void {
  logSdkTelemetryEvent("tengu_feature_bad", {
    ...metadata,
    feature_name: brandFeatureName(feature),
    error_code: normalizeErrorCode(errorCode),
  });
}

/** Uq（@91882-91884）：tengu_feature_sad（降级路径）。 */
export function reportFeatureSad(feature: string, errorCode: unknown, metadata?: Record<string, unknown>): void {
  logSdkTelemetryEvent("tengu_feature_sad", {
    ...metadata,
    feature_name: brandFeatureName(feature),
    error_code: normalizeErrorCode(errorCode),
  });
}

/** ys（@91885-91892）：特性执行 + ok/bad 上报；错误原样重抛，错误码由 errorCodeOf 归一（缺省 "error"）。 */
export async function runFeatureTelemetry<R>(
  feature: string,
  run: () => Promise<R>,
  errorCodeOf?: (error: unknown) => string | undefined,
): Promise<R> {
  try {
    const result = await run();
    reportFeatureOk(feature);
    return result;
  } catch (error) {
    reportFeatureBad(feature, errorCodeOf?.(error) ?? "error");
    throw error;
  }
}

// ============================================================================
// SDK 调试日志（@91893-91941）
// ============================================================================

/** FNn 返回的日志定位器（与 src/core/debugLogger.V5StorageLocator 结构一致）。 */
export interface SdkDebugLogLocator {
  namespace: string;
  sessionId: string;
  channel: string;
}

/** Qs 的 sink 参数面（append(locator, entries)）。 */
export interface SdkDebugLogSink {
  append(locator: SdkDebugLogLocator, entries: Array<{ data: string }>): Promise<unknown>;
}

/**
 * [还原省略] N2e 作用域 fs（bundle @85225-85227 + L2e/fPn）：
 * 原为 AsyncLocalStorage 包装（getStore() ?? new L2e()），本区间只用到 mkdir/append 两个方法；
 * 以注入面替代，缺省直连 fs/promises。
 */
export interface SdkScopedFs {
  mkdir(path: string): Promise<unknown>;
  append(path: string, data: string): Promise<unknown>;
}

let scopedFsOverride: SdkScopedFs | undefined;

/** 注入点：替换 SDK 调试日志使用的作用域 fs 实现（缺省 fs/promises）。 */
export function setSdkScopedFs(fs: SdkScopedFs | undefined): void {
  scopedFsOverride = fs;
}

function scopedFs(): SdkScopedFs {
  return scopedFsOverride ?? (fsPromises as unknown as SdkScopedFs);
}

/** fm（@72068，等价实现）：configHomeDir —— YUe 按 CLAUDE_CONFIG_DIR 原始值记忆化。 */
let configHomeDirCacheKey: string | undefined;
let configHomeDirCacheValue: string | undefined;
function configHomeDir(): string {
  const key = claudeConfigDirRaw();
  if (configHomeDirCacheKey !== key || configHomeDirCacheValue === undefined) {
    configHomeDirCacheKey = key;
    configHomeDirCacheValue = (key ?? path.join(os.homedir(), ".claude")).normalize("NFC");
  }
  return configHomeDirCacheValue;
}

/** FHe（@91893-91897）：SDK 调试日志状态（debugFilePath 三态：undefined=未初始化 / null=禁用 / string=启用）。 */
class SdkDebugLogState {
  debugFilePath: string | null | undefined = void 0;
  initPromise: Promise<void> | null = null;
  logStem: string | null = null;
}

/** UNn（@91898）：每 host 记忆体（mo）。 */
const sdkDebugLogMemo = new PerObjectMemo<SdkDebugLogState>(() => new SdkDebugLogState());

/** $He（@91899-91901）：解析到当前会话 host（UNn.of(E_().host)，非根会话解析）。 */
function currentSdkDebugLogState(): SdkDebugLogState {
  return sdkDebugLogMemo.of(getSessionContext().host);
}

/**
 * BHe（@91902-91917）：初始化 SDK 调试日志。
 * - 未开 DEBUG_CLAUDE_AGENT_SDK → debugFilePath=null，initPromise=resolved；
 * - 开启 → <configHome>/debug 下生成 sdk-<uuid>.txt，stderr 打印路径，并 mkdir 兜底（失败吞掉）。
 */
function initSdkDebugLog(state: SdkDebugLogState): Promise<void> {
  if (state.initPromise) return state.initPromise;
  if (!isTruthyEnvValue(process.env["DEBUG_CLAUDE_AGENT_SDK"])) {
    state.debugFilePath = null;
    state.initPromise = Promise.resolve();
    return state.initPromise;
  }
  const debugDir = path.join(configHomeDir(), "debug");
  state.logStem = `sdk-${crypto.randomUUID()}`;
  state.debugFilePath = path.join(debugDir, `${state.logStem}.txt`);
  process.stderr.write(`SDK debug logs: ${state.debugFilePath}\n`);
  state.initPromise = scopedFs()
    .mkdir(debugDir)
    .catch(() => {}) as Promise<void>;
  return state.initPromise;
}

/** FNn（@91918-91920）：logStem → 日志定位器（未启用时 null）。 */
function debugLogLocator(state: SdkDebugLogState): SdkDebugLogLocator | null {
  return state.logStem === null ? null : { namespace: "log", sessionId: state.logStem, channel: "debug" };
}

/** $Nn（@91921-91924）：调试日志文件路径（未启用 → null）。 */
export function getSdkDebugFilePath(): string | null {
  const state = currentSdkDebugLogState();
  initSdkDebugLog(state);
  return state.debugFilePath ?? null;
}

/**
 * Qs（@91925-91941）：写一条 SDK 调试日志（ISO 时间戳前缀）。
 * debugFilePath===null（禁用）→ 忽略；带 sink → 经 locator append；否则直写文件。
 */
export function writeSdkDebugLog(message: string, sink?: SdkDebugLogSink): void {
  const state = currentSdkDebugLogState();
  if (state.debugFilePath === null) return;
  const line = `${new Date().toISOString()} ${message}\n`;
  initSdkDebugLog(state).then(() => {
    if (sink !== void 0) {
      const locator = debugLogLocator(state);
      if (locator !== null) sink.append(locator, [{ data: line }]).catch(() => {});
      return;
    }
    if (state.debugFilePath) {
      scopedFs()
        .append(state.debugFilePath, line)
        .catch(() => {});
    }
  });
}
