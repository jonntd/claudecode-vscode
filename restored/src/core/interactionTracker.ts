/**
 * interactionTracker —— 交互追踪（M2）+ subagent sidecar 预计算状态（U2）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [2987-3052]  交互追踪               M2 → InteractionTracker
 *   - [3053]       滚动空闲窗口常量       Noe → SCROLL_IDLE_MS（150）
 *   - [3054-3056]  Moe 模块 init —— 仅 `Xa()` 装配调用（perHostContext 原语模块），无独立状态
 *   - [3057-3060]  计数帮手               gr → countWhere
 *   - [3062-3064]  去重帮手               ao → dedupe
 *   - [3065]       占位钩子               Uoe → noopModuleHook
 *   - [3066-3143]  subagent sidecar 状态  U2 → SubagentSidecarState
 *   - [3144-3145]  sidecar 常量           nrt/rrt → ARM_GATE_EVENT_NAMES / SIDECAR_READ_AHEAD_CAP
 *   - [3146-3149]  Foe 模块 init（nrt 赋值处，事件名数组见上）
 *
 * 同区间跳过/归他批次的部分：
 *   - [2982-2986]  Doe 常量 + Loe 模块 init —— SurfaceCaps 默认值，已由 src/core/surfaceCaps.ts 还原。
 *
 * 原始压缩符号 → 新命名对照表：
 *   M2   → InteractionTracker
 *   Noe  → SCROLL_IDLE_MS
 *   Moe  → （init 模块，仅 Xa() 装配调用）
 *   gr   → countWhere
 *   ao   → dedupe
 *   Uoe  → noopModuleHook
 *   U2   → SubagentSidecarState
 *   nrt  → ARM_GATE_EVENT_NAMES
 *   rrt  → SIDECAR_READ_AHEAD_CAP
 *
 * TODO(接线): Voe 装配（precompute@3501 / userPresence@3554）以 `new U2()/new M2()` 填充
 *   槽位（fork 会话复用 root）——见 sessionContext.ts 的 SessionSlotFactories；
 *   userPresence.waitForScrollIdle 的读取面为 pie。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - arm-gate 事件名逐字：sdk_single_prompt_gate / subagent_estimate / subagent_final_turn /
 *     rows_unreadable（forgetSubagentTelemetry 以 `${agentId}:${eventName}` 组合键删除）
 *   - 滚动空闲窗口 150ms：markScrollActivity 去抖计时器带 unref?.()；
 *     waitForScrollIdle 以 150ms 轮询等待排空
 *   - 连续计数失败上限即 read-ahead 上限 8（rrt）；keepSidecarReadAhead 先删同键再裁剪至 <8
 *   - enqueueSidecarIo：sidecarIo = sidecarIo.then(e, e).catch(t)（成功/失败都串行接 e）
 */

import { createSignal } from "./noWorkingDirError";

/* ------------------------------------------------------------------ */
/* M2（@2987-3052）交互追踪                                            */
/* ------------------------------------------------------------------ */

/** 终端焦点载荷（跨批次类型，按原样透传）。 */
export type TerminalFocusState = unknown;

/**
 * `M2`（@2987-3052）：交互追踪槽位（userPresence 的读取面）。
 * 最近交互/提交/用户落笔时刻、脏位惰性冲刷、终端焦点（带信号）、滚动去抖排空与等待。
 */
export class InteractionTracker {
  #lastInteractionTime = Date.now();
  #interactionDirty = false;
  #lastSubmitTime = 0;
  #personWroteAt = -Infinity;
  interactionFired = createSignal();
  #terminalFocus: TerminalFocusState = void 0;
  terminalFocusFired = createSignal();
  #scrollDraining = false;
  #scrollIdleTimer: NodeJS.Timeout | undefined;

  lastInteractionTime(): number {
    return this.#lastInteractionTime;
  }

  lastSubmitTime(): number {
    return this.#lastSubmitTime;
  }

  recordSubmit(): void {
    this.#lastSubmitTime = Date.now();
  }

  personWroteAt(): number {
    return this.#personWroteAt;
  }

  notePersonWrote(): void {
    this.#personWroteAt = performance.now();
  }

  /** e 为真立即冲刷；否则标记脏位，等 flushIfDirty 统一冲刷。 */
  recordInteraction(interacted: boolean): void {
    if (interacted) this.#flush();
    else this.#interactionDirty = true;
  }

  flushIfDirty(): void {
    if (this.#interactionDirty) this.#flush();
  }

  #flush(): void {
    ((this.#lastInteractionTime = Date.now()), (this.#interactionDirty = false), this.interactionFired.emit());
  }

  resetBaseline(): void {
    ((this.#lastInteractionTime = Date.now()), (this.#interactionDirty = false));
  }

  terminalFocus(): TerminalFocusState {
    return this.#terminalFocus;
  }

  updateTerminalFocus(focus: TerminalFocusState): void {
    ((this.#terminalFocus = focus), this.terminalFocusFired.emit());
  }

  scrollDraining(): boolean {
    return this.#scrollDraining;
  }

  /** 标记滚动进行中并重启 150ms 去抖计时器（计时器不阻塞进程退出）。 */
  markScrollActivity(): void {
    if (((this.#scrollDraining = true), this.#scrollIdleTimer)) clearTimeout(this.#scrollIdleTimer);
    this.#scrollIdleTimer = setTimeout(() => {
      ((this.#scrollDraining = false), (this.#scrollIdleTimer = void 0));
    }, SCROLL_IDLE_MS);
    this.#scrollIdleTimer.unref?.();
  }

  /** 轮询等待滚动排空（每 150ms 一次）。 */
  async waitForScrollIdle(): Promise<void> {
    while (this.#scrollDraining) await new Promise<void>((resolve) => setTimeout(resolve, SCROLL_IDLE_MS));
  }

  reset(): void {
    ((this.#lastInteractionTime = Date.now()),
      (this.#lastSubmitTime = 0),
      (this.#personWroteAt = -Infinity),
      (this.#terminalFocus = void 0),
      this.interactionFired.clear(),
      this.terminalFocusFired.clear());
  }
}

/** `Noe` → SCROLL_IDLE_MS（@3053）：滚动空闲窗口（毫秒）。 */
export const SCROLL_IDLE_MS = 150;

/* ------------------------------------------------------------------ */
/* gr / ao / Uoe（@3057-3065）帮手                                     */
/* ------------------------------------------------------------------ */

/** `gr` → countWhere（@3057-3060）：统计可迭代项中谓词为真的个数（+!!t(r) 累加）。 */
export function countWhere<T>(items: Iterable<T>, predicate: (item: T) => unknown): number {
  let count = 0;
  for (const item of items) count += +!!predicate(item);
  return count;
}

/** `ao` → dedupe（@3062-3064）：Set 去重后保持首现顺序。 */
export function dedupe<T>(items: Iterable<T>): T[] {
  return [...new Set(items)];
}

/** `Uoe` → noopModuleHook（@3065）：模块级空占位（Foe init 原调用点）。 */
export const noopModuleHook = () => {};

/* ------------------------------------------------------------------ */
/* U2（@3066-3143）subagent sidecar 状态                               */
/* ------------------------------------------------------------------ */

/** subagent/agent id（跨批次类型，按原样透传）。 */
export type SubagentId = string;

/** sidecar IO 任务：作为 then 的成功/失败双处理器串行接入链尾。 */
export type SidecarIoTask = () => unknown;

/** sidecar IO 失败兜底处理器。 */
export type SidecarIoFallback = (reason: unknown) => unknown;

/**
 * `U2`（@3066-3143）：subagent sidecar 预计算状态槽位。
 * 按 agent 的预估表、尝试号、连续计数失败（无上限计数）、prompt 否决、
 * arm-gate 事件一次性闩、sidecar IO 串行队列、rehydrate 尝试记录、read-ahead 上限 8。
 */
export class SubagentSidecarState {
  byAgent = new Map<SubagentId, unknown>();
  attemptsByAgent = new Map<SubagentId, number>();
  cappedFailuresByAgent = new Map<SubagentId, number>();
  armGateEventEmitted = new Set<string>();
  vetoedUnderPrompt = new Map<SubagentId, string>();
  sidecarIo: Promise<unknown> = Promise.resolve();
  rehydrateAttemptedSessions = new Set<string>();
  sidecarReadsAhead = new Map<SubagentId, unknown>();

  get(agent: SubagentId): unknown {
    return this.byAgent.get(agent);
  }

  has(agent: SubagentId): boolean {
    return this.byAgent.has(agent);
  }

  put(agent: SubagentId, estimate: unknown): void {
    this.byAgent.set(agent, estimate);
  }

  remove(agent: SubagentId): void {
    this.byAgent.delete(agent);
  }

  /** 递增并返回该 agent 的下一次尝试号（从 1 开始）。 */
  nextAttemptNumber(agent: SubagentId): number {
    const attempt = (this.attemptsByAgent.get(agent) ?? 0) + 1;
    return (this.attemptsByAgent.set(agent, attempt), attempt);
  }

  consecutiveCountedFailures(agent: SubagentId): number {
    return this.cappedFailuresByAgent.get(agent) ?? 0;
  }

  /** 记一次计数失败并返回新计数。 */
  recordCountedFailure(agent: SubagentId): number {
    const count = (this.cappedFailuresByAgent.get(agent) ?? 0) + 1;
    return (this.cappedFailuresByAgent.set(agent, count), count);
  }

  clearCountedFailures(agent: SubagentId): void {
    this.cappedFailuresByAgent.delete(agent);
  }

  /** 记录该 agent 在某 prompt 下被否决。 */
  recordVeto(agent: SubagentId, prompt: string): void {
    this.vetoedUnderPrompt.set(agent, prompt);
  }

  /** 该 agent 是否仍处于该 prompt 的否决之下。 */
  isVetoedUnder(agent: SubagentId, prompt: string): boolean {
    return this.vetoedUnderPrompt.get(agent) === prompt;
  }

  /** 一次性闩：该 arm-gate 事件未发射过则记下并返回 true。 */
  latchArmGateEvent(eventKey: string): boolean {
    if (this.armGateEventEmitted.has(eventKey)) return false;
    return (this.armGateEventEmitted.add(eventKey), true);
  }

  /** 把 sidecar IO 任务串行接入链尾（成功/失败都接同一任务，catch 走兜底）。 */
  enqueueSidecarIo(task: SidecarIoTask, fallback?: SidecarIoFallback): Promise<unknown> {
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

  /** 记录 read-ahead：先删同键，再按插入序淘汰至 <8，最后放入新项。 */
  keepSidecarReadAhead(agent: SubagentId, read: unknown): void {
    this.sidecarReadsAhead.delete(agent);
    while (this.sidecarReadsAhead.size >= SIDECAR_READ_AHEAD_CAP) {
      const oldest = this.sidecarReadsAhead.keys().next().value;
      if (oldest === void 0) break;
      this.sidecarReadsAhead.delete(oldest);
    }
    this.sidecarReadsAhead.set(agent, read);
  }

  /** 取走该 agent 的 read-ahead（取出即删）。 */
  takeSidecarReadAhead(agent: SubagentId): unknown {
    const read = this.sidecarReadsAhead.get(agent);
    return (this.sidecarReadsAhead.delete(agent), read);
  }

  dropSidecarReadAhead(agent: SubagentId): void {
    this.sidecarReadsAhead.delete(agent);
  }

  /** 清 agent 的尝试/失败/否决遥测，并删除其全部 arm-gate 组合键 `${agentId}:${eventName}`。 */
  forgetSubagentTelemetry(agent: SubagentId): void {
    (this.attemptsByAgent.delete(agent),
      this.cappedFailuresByAgent.delete(agent),
      this.vetoedUnderPrompt.delete(agent));
    for (const eventName of ARM_GATE_EVENT_NAMES) this.armGateEventEmitted.delete(`${agent}:${eventName}`);
  }
}

/** `nrt` → ARM_GATE_EVENT_NAMES（@3148，Foe 模块 init 赋值；事件名逐字一致）。 */
export const ARM_GATE_EVENT_NAMES: string[] = [
  "sdk_single_prompt_gate",
  "subagent_estimate",
  "subagent_final_turn",
  "rows_unreadable",
];

/** `rrt`（@3145）：sidecar read-ahead 上限。 */
export const SIDECAR_READ_AHEAD_CAP = 8;
