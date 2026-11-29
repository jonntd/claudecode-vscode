/**
 * idleDetection —— 空闲/交互检测 + 计数/去重帮手（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [68932-69006]（只读还原）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   MIe  → SCROLL_IDLE_MS          （滚动空闲窗口/轮询间隔，150）
 *   W1e  → IdleInteractionTracker  （交互时间/提交时间/终端焦点/滚动排空）
 *   K1e  → countWhere              （按谓词计数）
 *   DT   → dedupe                  （保序去重）
 *
 * 私有字段对照（W1e）：
 *   #e→#lastInteractionTime  #t→#interactionDirty  #n→#lastSubmitTime
 *   #i→#personWroteAt        #s→#terminalFocus     #c→#scrollDraining
 *   #o→#scrollActivityTimer  #d→#flushInteraction（私有方法）
 *
 * 控制流要点（照录）：
 *   - recordInteraction(e)：e 为真 → 立即落盘（#d：写时间戳、清脏位、emit）；
 *     否则仅置脏位（延迟到 flushIfDirty/resetBaseline）。
 *   - notePersonWrote 记 performance.now()（单调时钟），其余时间为 Date.now()。
 *   - markScrollActivity：置排空位 → 清旧计时器 → 设 150ms 去抖计时器 → unref?.()。
 *   - waitForScrollIdle：以 150ms 轮询等待排空位复位。
 *   - reset() 复位交互/提交/personWrote/终端焦点并 clear 两个信号；
 *     不复位脏位与滚动排空位（与原实现一致）。
 *
 * 信号原语 fo() → createSignal（src/core/signals.ts）。
 */

import { createSignal } from "../core/signals";

/** MIe → SCROLL_IDLE_MS：滚动空闲窗口（去抖与轮询共用）。 */
export const SCROLL_IDLE_MS = 150;

/** 终端焦点载荷（跨批次类型，原样透传）。 */
export type TerminalFocusPayload = unknown;

export class IdleInteractionTracker {
  #lastInteractionTime = Date.now();
  #interactionDirty = false;
  #lastSubmitTime = 0;
  #personWroteAt = -Infinity;
  #terminalFocus: TerminalFocusPayload = void 0;
  #scrollDraining = false;
  #scrollActivityTimer: ReturnType<typeof setTimeout> | undefined;

  interactionFired = createSignal();
  terminalFocusFired = createSignal();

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

  recordInteraction(interaction: unknown): void {
    if (interaction) this.#flushInteraction();
    else this.#interactionDirty = true;
  }

  flushIfDirty(): void {
    if (this.#interactionDirty) this.#flushInteraction();
  }

  #flushInteraction(): void {
    ((this.#lastInteractionTime = Date.now()),
      (this.#interactionDirty = false),
      this.interactionFired.emit());
  }

  resetBaseline(): void {
    ((this.#lastInteractionTime = Date.now()), (this.#interactionDirty = false));
  }

  terminalFocus(): TerminalFocusPayload {
    return this.#terminalFocus;
  }

  updateTerminalFocus(focus: TerminalFocusPayload): void {
    ((this.#terminalFocus = focus), this.terminalFocusFired.emit());
  }

  scrollDraining(): boolean {
    return this.#scrollDraining;
  }

  markScrollActivity(): void {
    if (((this.#scrollDraining = true), this.#scrollActivityTimer)) clearTimeout(this.#scrollActivityTimer);
    ((this.#scrollActivityTimer = setTimeout(() => {
      ((this.#scrollDraining = false), (this.#scrollActivityTimer = void 0));
    }, SCROLL_IDLE_MS)),
      this.#scrollActivityTimer.unref?.());
  }

  async waitForScrollIdle(): Promise<void> {
    while (this.#scrollDraining) await new Promise((resolve) => setTimeout(resolve, SCROLL_IDLE_MS));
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

/* ------------------------------------------------------------------ */
/* K1e（@68999-69003）/ DT（@69004-69006）计数与去重帮手                 */
/* ------------------------------------------------------------------ */

/** K1e → countWhere：累加 `+!!predicate(item)`。 */
export function countWhere<T>(items: Iterable<T>, predicate: (item: T) => unknown): number {
  let count = 0;
  for (let item of items) count += +!!predicate(item);
  return count;
}

/** DT → dedupe：Set 保序去重。 */
export function dedupe<T>(items: Iterable<T>): T[] {
  return [...new Set(items)];
}
