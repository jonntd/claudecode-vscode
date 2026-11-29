/**
 * sidecarRegistry —— 子代理 sidecar 会话注册表 + 会话期杂项状态类群（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [69007-69295]（只读还原）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   $7t  → ARM_GATE_EVENT_NAMES     （arm-gate 事件名，逐字：sdk_single_prompt_gate /
 *                                      subagent_estimate / subagent_final_turn / rows_unreadable）
 *   B7t  → SIDECAR_READ_AHEAD_CAP   （sidecar 预读上限，8）
 *   q1e  → SidecarSessionRegistry   （sidecar 会话注册表：attempts/cappedFailures/armGate/veto/
 *                                      串行 IO/rehydrate/预读 LRU）
 *   V1e  → CurrentValueSlot         （单值槽：get current / adopt）
 *   Y1e  → MainAgentIdState         （主 agent id + 项目目录）
 *   Z1e  → QuestionDialogState      （问题对话框开启/已答状态）
 *   X1e  → PermissionGrantLatch     （一次性授权闩）
 *   J1e  → TurnEndFetchState        （turn-end 在飞请求 + 本轮已启动标记）
 *   Q1e  → AccountSyncLaneState     （账户同步 lane 状态/计数/挂起桶）
 *   eUe  → PreloadAbortHandle       （预取 AbortController + 轮次计数）
 *   tUe  → CcrSessionState          （CCR 会话 ID/同步开关闩）
 *   nUe  → LoopDeliveryState        （自主循环前导/循环文件送达状态）
 *   rUe  → QaExchangeHistory        （问答历史 + 重开管理 + 在飞问题栈）
 *   Ma   → markTaggedValue          （恒等透传；第二参数被丢弃）
 *   r7   → brandValue               （恒等透传）
 *   bs   → brandGeneric             （恒等透传）
 *   LT   → brandMarker              （恒等透传）
 *   oUe  → brandErrorCode           （恒等透传）
 *   Ac   → TelemetrySafeError       （name="TelemetrySafeError" 的错误基类）
 *
 * 说明：Ma/r7/bs/LT/oUe 在产物中均为恒等函数（开发期标记钩子被编译为透传），
 * 按恒等 1:1 还原并保留独立符号，供 errorTelemetryHelpers.ts 等消费方区分语义。
 *
 * 可观察契约（逐字一致）：
 *   - gate 事件名 4 项；forgetSubagentTelemetry 以 `${agentId}:${eventName}` 组合键删除
 *   - 预读上限 8：keepSidecarReadAhead 先删同键，再裁剪至 size < 8，然后写入
 *   - enqueueSidecarIo：sidecarIo = sidecarIo.then(e, e).catch(t)（成功/失败都串行接 e）
 *   - latchArmGateEvent：首次返回 true 并登记，重复返回 false
 *   - QaExchangeHistory.append：`...(...(n && { fallbackNotice: n }), ...(r && { agentId: r }))`
 *     条件展开 + slice(-20) 截尾
 */

/* ------------------------------------------------------------------ */
/* $7t / B7t（@69007-69008）gate 事件名与预读上限                        */
/* ------------------------------------------------------------------ */

export const ARM_GATE_EVENT_NAMES = [
  "sdk_single_prompt_gate",
  "subagent_estimate",
  "subagent_final_turn",
  "rows_unreadable",
] as const;

export const SIDECAR_READ_AHEAD_CAP = 8;

/* ------------------------------------------------------------------ */
/* q1e（@69009-69085）子代理 sidecar 会话注册表                          */
/* ------------------------------------------------------------------ */

export type SidecarIoTask = () => unknown;
export type SidecarIoFallback = (reason: unknown) => unknown;

export class SidecarSessionRegistry {
  byAgent = new Map<string, unknown>();
  attemptsByAgent = new Map<string, number>();
  cappedFailuresByAgent = new Map<string, number>();
  armGateEventEmitted = new Set<string>();
  vetoedUnderPrompt = new Map<string, string>();
  sidecarIo: Promise<unknown> = Promise.resolve();
  rehydrateAttemptedSessions = new Set<string>();
  sidecarReadsAhead = new Map<string, unknown>();

  get(agentId: string): unknown {
    return this.byAgent.get(agentId);
  }

  has(agentId: string): boolean {
    return this.byAgent.has(agentId);
  }

  put(agentId: string, session: unknown): void {
    this.byAgent.set(agentId, session);
  }

  remove(agentId: string): void {
    this.byAgent.delete(agentId);
  }

  nextAttemptNumber(agentId: string): number {
    let next = (this.attemptsByAgent.get(agentId) ?? 0) + 1;
    return (this.attemptsByAgent.set(agentId, next), next);
  }

  consecutiveCountedFailures(agentId: string): number {
    return this.cappedFailuresByAgent.get(agentId) ?? 0;
  }

  recordCountedFailure(agentId: string): number {
    let count = (this.cappedFailuresByAgent.get(agentId) ?? 0) + 1;
    return (this.cappedFailuresByAgent.set(agentId, count), count);
  }

  clearCountedFailures(agentId: string): void {
    this.cappedFailuresByAgent.delete(agentId);
  }

  recordVeto(agentId: string, promptKey: string): void {
    this.vetoedUnderPrompt.set(agentId, promptKey);
  }

  isVetoedUnder(agentId: string, promptKey: string): boolean {
    return this.vetoedUnderPrompt.get(agentId) === promptKey;
  }

  latchArmGateEvent(agentId: string): boolean {
    if (this.armGateEventEmitted.has(agentId)) return false;
    return (this.armGateEventEmitted.add(agentId), true);
  }

  enqueueSidecarIo(task: SidecarIoTask, fallback: SidecarIoFallback): Promise<unknown> {
    return ((this.sidecarIo = this.sidecarIo.then(task, task).catch(fallback)), this.sidecarIo);
  }

  sidecarIoSettled(): Promise<unknown> {
    return this.sidecarIo;
  }

  hasAttemptedRehydrate(sessionId: string): boolean {
    return this.rehydrateAttemptedSessions.has(sessionId);
  }

  markRehydrateAttempted(sessionId: string): void {
    this.rehydrateAttemptedSessions.add(sessionId);
  }

  keepSidecarReadAhead(sessionId: string, readAhead: unknown): void {
    this.sidecarReadsAhead.delete(sessionId);
    while (this.sidecarReadsAhead.size >= SIDECAR_READ_AHEAD_CAP) {
      let oldest = this.sidecarReadsAhead.keys().next().value;
      if (oldest === void 0) break;
      this.sidecarReadsAhead.delete(oldest);
    }
    this.sidecarReadsAhead.set(sessionId, readAhead);
  }

  takeSidecarReadAhead(sessionId: string): unknown {
    let readAhead = this.sidecarReadsAhead.get(sessionId);
    return (this.sidecarReadsAhead.delete(sessionId), readAhead);
  }

  dropSidecarReadAhead(sessionId: string): void {
    this.sidecarReadsAhead.delete(sessionId);
  }

  forgetSubagentTelemetry(agentId: string): void {
    (this.attemptsByAgent.delete(agentId),
      this.cappedFailuresByAgent.delete(agentId),
      this.vetoedUnderPrompt.delete(agentId));
    for (let eventName of ARM_GATE_EVENT_NAMES) this.armGateEventEmitted.delete(`${agentId}:${eventName}`);
  }
}

/* ------------------------------------------------------------------ */
/* V1e（@69087-69094）单值槽                                            */
/* ------------------------------------------------------------------ */

export class CurrentValueSlot {
  #value: unknown = void 0;

  get current(): unknown {
    return this.#value;
  }

  adopt(value: unknown): void {
    this.#value = value;
  }
}

/* ------------------------------------------------------------------ */
/* Y1e（@69096-69107）主 agent id / 项目目录                             */
/* ------------------------------------------------------------------ */

export class MainAgentIdState {
  #mainAgentId: string | null = null;
  #projectDir: string | null = null;

  mainAgentId(fallbackId: string): string {
    return ((this.#mainAgentId ??= fallbackId), this.#mainAgentId);
  }

  projectDir(): string | null {
    return this.#projectDir;
  }

  replaceProjectDir(dir: string | null): void {
    this.#projectDir = dir;
  }
}

/* ------------------------------------------------------------------ */
/* Z1e（@69109-69126）问题对话框状态                                     */
/* ------------------------------------------------------------------ */

export class QuestionDialogState {
  openToolUseId: string | undefined;
  answeredThisSession = false;

  get answered(): boolean {
    return this.answeredThisSession;
  }

  markAnswered(): void {
    this.answeredThisSession = true;
  }

  isOpenElsewhere(toolUseId: string): boolean {
    return this.openToolUseId !== void 0 && this.openToolUseId !== toolUseId;
  }

  open(toolUseId: string): void {
    this.openToolUseId = toolUseId;
  }

  closeFor(toolUseId: string): void {
    if (toolUseId !== void 0 && this.openToolUseId === toolUseId) this.openToolUseId = void 0;
  }
}

/* ------------------------------------------------------------------ */
/* X1e（@69128-69135）授权闩                                            */
/* ------------------------------------------------------------------ */

export class PermissionGrantLatch {
  granted = false;

  isGranted(): boolean {
    return this.granted;
  }

  grant(): void {
    this.granted = true;
  }
}

/* ------------------------------------------------------------------ */
/* J1e（@69137-69142）turn-end 在飞请求                                 */
/* ------------------------------------------------------------------ */

export class TurnEndFetchState {
  inFlight: AbortController | null = null;
  startedForTurnEnd = false;

  reset(): void {
    (this.inFlight?.abort(), (this.inFlight = null), (this.startedForTurnEnd = false));
  }
}

/* ------------------------------------------------------------------ */
/* Q1e（@69144-69175）账户同步 lane 状态                                 */
/* ------------------------------------------------------------------ */

export class AccountSyncLaneState {
  firstSyncPromise: Promise<unknown> | null = null;
  accountListing = "pending";
  syncErrors: unknown[] = [];
  lastRoundListed = false;
  listedStamp: unknown = null;
  changesLanded = 0;
  changesReloaded = 0;
  reloadsCompleted = 0;
  holdsSet = 0;
  reloadHeld = false;
  lastCompleteList: unknown = null;
  lastSyncedLaneLoad: unknown = null;
  syncedLaneOpened = false;
  syncedDirsLoadedHere = new Set<string>();
  dirsNewHere = new Set<string>();
  awaitsFirstRun = false;
  removalsDeferredHere = new Set<string>();
  pendingTrashRemovals: unknown[] = [];
  ensureBucketRoot: unknown = null;
  deferredRelist: unknown = null;
  missingEntry = { resync: null, resyncAt: -Infinity, swept: false };
  settingsInstall = { current: null, next: null, loaded: null };

  holdReload(): void {
    ((this.reloadHeld = true), this.holdsSet++);
  }

  endHoldSetBefore(stamp: number): void {
    this.reloadHeld &&= this.holdsSet !== stamp;
  }

  reloaded(changes: number): void {
    ((this.changesReloaded = Math.max(this.changesReloaded, changes)), this.reloadsCompleted++);
  }
}

/* ------------------------------------------------------------------ */
/* eUe（@69177-69190）预取中止句柄                                       */
/* ------------------------------------------------------------------ */

export class PreloadAbortHandle {
  abortController: AbortController | null = null;
  eligibleTurns = 0;
  unusedInARow = 0;

  askOnNextTurn(): void {
    this.eligibleTurns = 0;
  }

  reset(): void {
    (this.abortController?.abort(), (this.abortController = null));
  }

  arm(): AbortController {
    let controller = new AbortController();
    return ((this.abortController = controller), controller);
  }
}

/* ------------------------------------------------------------------ */
/* tUe（@69192-69206）CCR 会话状态                                       */
/* ------------------------------------------------------------------ */

export class CcrSessionState {
  #ccrSessionId: string | undefined = void 0;
  #syncEnabled: boolean | undefined = void 0;

  ccrSessionID(): string | undefined {
    return this.#ccrSessionId;
  }

  latchCcrSessionID(sessionId: string): void {
    this.#ccrSessionId = sessionId;
  }

  syncEnabled(): boolean | undefined {
    return this.#syncEnabled;
  }

  latchSyncEnabled(enabled: boolean): boolean {
    return ((this.#syncEnabled = enabled), enabled);
  }
}

/* ------------------------------------------------------------------ */
/* nUe（@69208-69213）循环送达状态                                       */
/* ------------------------------------------------------------------ */

export class LoopDeliveryState {
  autonomousPreambleDelivered = false;
  lastLoopFileDelivered: unknown = null;

  reset(): void {
    ((this.autonomousPreambleDelivered = false), (this.lastLoopFileDelivered = null));
  }
}

/* ------------------------------------------------------------------ */
/* rUe（@69215-69271）问答历史 + 重开管理                                */
/* ------------------------------------------------------------------ */

export interface QaExchange {
  question: unknown;
  response: unknown;
  fallbackNotice?: unknown;
  agentId?: unknown;
}

export interface PendingReopen {
  owners: Set<unknown>;
  cancel: () => void;
}

export class QaExchangeHistory {
  exchanges: QaExchange[] = [];

  replace(exchanges: QaExchange[]): void {
    this.exchanges = exchanges;
  }

  append(question: unknown, response: unknown, fallbackNotice: unknown, agentId: unknown): void {
    this.exchanges = [
      ...this.exchanges,
      { question, response, ...(fallbackNotice ? { fallbackNotice } : {}), ...(agentId ? { agentId } : {}) },
    ].slice(-20);
  }

  pendingReopen: PendingReopen | null = null;
  reopenAway = false;

  get reopenPending(): boolean {
    return this.pendingReopen !== null;
  }

  armReopen(owner: unknown, cancelFactory: () => () => void): void {
    if (this.pendingReopen) {
      this.pendingReopen.owners.add(owner);
      return;
    }
    this.pendingReopen = { owners: new Set([owner]), cancel: cancelFactory() };
  }

  clearPendingReopen(owner: unknown): void {
    let pending = this.pendingReopen;
    if (!pending) {
      this.reopenAway = false;
      return;
    }
    if (owner !== void 0) {
      if ((pending.owners.delete(owner), pending.owners.size > 0)) return;
    }
    (pending.cancel(), (this.pendingReopen = null), (this.reopenAway = false));
  }

  reopener: (() => boolean) | null = null;

  setReopener(reopener: () => boolean): void {
    this.reopener = reopener;
  }

  get hasReopener(): boolean {
    return this.reopener !== null;
  }

  reopenNow(): boolean {
    return this.reopener?.() ?? false;
  }

  inFlightQuestions: unknown[] = [];

  get inFlight(): unknown {
    return this.inFlightQuestions.at(-1) ?? null;
  }

  pendingBesidesTop(): unknown[] {
    return this.inFlightQuestions.slice(0, -1);
  }

  setInFlight(question: unknown): void {
    if (!this.inFlightQuestions.includes(question)) this.inFlightQuestions = [...this.inFlightQuestions, question];
  }

  clearInFlight(question: unknown): void {
    if (this.inFlightQuestions.includes(question))
      this.inFlightQuestions = this.inFlightQuestions.filter((q) => q !== question);
  }
}

/* ------------------------------------------------------------------ */
/* Ma / r7 / bs / LT / oUe（@69273-69286）恒等透传标记                   */
/* ------------------------------------------------------------------ */

/** Ma → markTaggedValue：恒等透传，第二参数在产物中被丢弃。 */
export function markTaggedValue<T>(value: T, _tag: unknown): T {
  return value;
}

/** r7 → brandValue：恒等透传。 */
export function brandValue<T>(value: T): T {
  return value;
}

/** bs → brandGeneric：恒等透传（r7 别名调用）。 */
export function brandGeneric<T>(value: T): T {
  return brandValue(value);
}

/** LT → brandMarker：恒等透传（r7 别名调用）。 */
export function brandMarker<T>(value: T): T {
  return brandValue(value);
}

/** oUe → brandErrorCode：恒等透传（r7 别名调用）。 */
export function brandErrorCode<T>(value: T): T {
  return brandValue(value);
}

/* ------------------------------------------------------------------ */
/* Ac（@69288-69295）TelemetrySafeError                                 */
/* ------------------------------------------------------------------ */

/**
 * Ac → TelemetrySafeError：name 固定 "TelemetrySafeError"；
 * telemetryMessage 缺省回落到原始 message；errorClass 可选标注错误类。
 */
export class TelemetrySafeError extends Error {
  telemetryMessage: string;
  errorClass: unknown;

  constructor(message: string, telemetryMessage?: string, errorClass?: unknown) {
    super(message);
    ((this.name = "TelemetrySafeError"), (this.telemetryMessage = telemetryMessage ?? message), (this.errorClass = errorClass));
  }
}
