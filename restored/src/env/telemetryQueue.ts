/**
 * 遥测事件队列（sink 未挂接时按 host 缓存至多 1000 条）+ tengu_feature_ok/bad/sad 上报（XW/pf 模块）。
 *
 * 来源：vendor/bundle.pretty.js 16241-16281
 *   - [16241-16245]  Zmt → freshQueueState
 *   - [16246-16252]  Xmt → enqueueEvent（超出上限 shift + droppedEventCount++）
 *   - [16253-16255]  M_e → TelemetryEventQueue
 *   - [16256-16258]  Qmt → currentEventQueue（Ns(Jmt)，解析到根会话 host）
 *   - [16259-16265]  ol → logTelemetryEvent
 *   - [16267]        Ymt = 1000（上限）
 *   - [16268-16276]  tg/nu/si（tengu_feature_ok/bad/sad）
 *   - [16277-16281]  pf 模块装配（Fe/XW）
 *   - [94-96, 128-131]  mr/GB（跨段借用的品牌化帮手，随本文件还原）
 *
 * 原始压缩符号 → 新命名对照表：
 *   Zmt  → freshQueueState
 *   Xmt  → enqueueEvent
 *   Ymt  → EVENT_QUEUE_MAX          （1000）
 *   M_e  → TelemetryEventQueue
 *   Jmt  → telemetryEventQueueMemo  （new lt(() => new M_e())）
 *   Qmt  → currentEventQueue        （Ns(Jmt)；Ns → src/core/sessionContext.hostStateOf）
 *   ol   → logTelemetryEvent
 *   lt   → PerObjectMemo（src/core/noWorkingDirError；hostStateOf 的参数形状）
 *   ly   → tagPassthrough（@93-94，恒等品牌化）
 *   mr   → brandFeatureName
 *   da   → errorCodePassthrough（@107，恒等）
 *   Nt   → tagNonconforming（@96-97，恒等）
 *   GB   → normalizeErrorCode
 *   tg   → reportFeatureOk
 *   nu   → reportFeatureBad
 *   si   → reportFeatureSad
 */

import { PerObjectMemo } from "../core/noWorkingDirError";
import { hostStateOf } from "../core/sessionContext";

/** Ymt（@16267）：sink 挂接前的事件队列上限。 */
const EVENT_QUEUE_MAX = 1000;

/** XW 队列事件（ol 入队形态）。 */
export interface TelemetryEventData {
  eventName: string;
  metadata: unknown;
  async: boolean;
}

/** 遥测事件 sink（由遥测子系统在启动时挂接）。 */
export interface TelemetryEventSink {
  logEvent(eventName: string, metadata: unknown): void;
}

/** M_e.state 的形态（Zmt）。 */
export interface TelemetryQueueState {
  eventQueue: TelemetryEventData[];
  sink: TelemetryEventSink | null;
  droppedEventCount: number;
}

/** Zmt（@16241-16243）：空白队列状态。 */
function freshQueueState(): TelemetryQueueState {
  return { eventQueue: [], sink: null, droppedEventCount: 0 };
}

/** Xmt（@16246-16252）：入队；满 1000 条时丢弃最旧一条并计数。 */
function enqueueEvent(state: TelemetryQueueState, event: TelemetryEventData): void {
  if (state.eventQueue.length >= EVENT_QUEUE_MAX) {
    state.eventQueue.shift();
    state.droppedEventCount++;
  }
  state.eventQueue.push(event);
}

/** M_e（@16253-16255）：每 host 遥测事件队列容器。 */
class TelemetryEventQueue {
  state = freshQueueState();
}

/** Jmt（@16267-16268）：每 host 记忆体（lt）。 */
const telemetryEventQueueMemo = new PerObjectMemo<TelemetryEventQueue>(() => new TelemetryEventQueue());

/** Qmt（@16256-16258）：当前 host 的事件队列（Ns(Jmt)）。 */
function currentEventQueue(): TelemetryEventQueue {
  return hostStateOf(telemetryEventQueueMemo);
}

/**
 * ol（@16259-16265）：上报遥测事件。
 * sink 未挂接 → 入队（async:false）；已挂接 → 直达 sink.logEvent。
 */
export function logTelemetryEvent(eventName: string, metadata: unknown): void {
  const state = currentEventQueue().state;
  if (state.sink === null) {
    enqueueEvent(state, { eventName, metadata, async: false });
    return;
  }
  state.sink.logEvent(eventName, metadata);
}

// ============================================================================
// 品牌化帮手（@93-131，ly/Nt/mr/da/GB）
// ============================================================================

/** ly（@93-94）：恒等品牌化（telemetry-safe 管道的最小形态）。 */
function tagPassthrough<T extends string>(value: T): T {
  return value;
}

/** mr（@94-96）：feature 名品牌化（恒等）。 */
export function brandFeatureName(feature: string): string {
  return tagPassthrough(feature);
}

/**
 * GB（@129-131）：错误码归一。仅接受 [A-Za-z][A-Za-z0-9_-]{0,63}；
 * 不合规时按原 bundle 返回品牌化的字面量 "nonconforming"。
 */
export function normalizeErrorCode(code: unknown): string | undefined {
  if (typeof code !== "string") return;
  return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(code) ? tagPassthrough(code) : tagPassthrough("nonconforming");
}

// ============================================================================
// pf 模块：tengu_feature_ok/bad/sad（@16268-16281）
// ============================================================================

/** tg（@16268-16270）：tengu_feature_ok。 */
export function reportFeatureOk(feature: string, metadata?: Record<string, unknown>): void {
  logTelemetryEvent("tengu_feature_ok", { ...metadata, feature_name: brandFeatureName(feature) });
}

/** nu（@16271-16273）：tengu_feature_bad（可恢复错误路径）。 */
export function reportFeatureBad(feature: string, errorCode: unknown, metadata?: Record<string, unknown>): void {
  logTelemetryEvent("tengu_feature_bad", { ...metadata, feature_name: brandFeatureName(feature), error_code: normalizeErrorCode(errorCode) });
}

/** si（@16274-16276）：tengu_feature_sad（降级路径）。 */
export function reportFeatureSad(feature: string, errorCode: unknown, metadata?: Record<string, unknown>): void {
  logTelemetryEvent("tengu_feature_sad", { ...metadata, feature_name: brandFeatureName(feature), error_code: normalizeErrorCode(errorCode) });
}
