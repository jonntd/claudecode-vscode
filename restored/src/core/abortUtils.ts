/**
 * abort 感知的 delay / timeout 工具。
 *
 * 来源：vendor/bundle.pretty.js 259-322（abort 工具模块 `Ur`；任务标注区间 322-770
 * 实际为路径安全模块 `Ln`，abort 工具真实位置为 259-322，以源文件为准）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   wr   → delayWithAbort
 *   Cnt  → rejectWithTimeoutMessage
 *   Sd   → withTimeout
 *   Xn   → raceWithDeadline
 *   K0   → withAbortSignal
 *   xnt  → defaultDeadlineScheduler
 *   iw   → defaultClock（依赖时钟模块 `sw`，即 src/core/clock.ts）
 */

import { SystemClock, defaultClock } from "./clock.js";

/** wr 的选项：abort 行为（reject 或静默 resolve）、注入时钟、是否 unref 定时器。 */
export interface DelayWithAbortOptions {
  /** 为真（或提供了 abortError）时，abort 导致 reject；否则静默 resolve。 */
  throwOnAbort?: boolean;
  /** 提供 reject 用的错误工厂；缺省为 Error("aborted")。 */
  abortError?: () => unknown;
  /** 注入时钟；缺省 defaultClock。 */
  clock?: SystemClock;
  /** 为真时定时器 unref，不阻塞进程退出。 */
  unref?: boolean;
}

/**
 * wr → delayWithAbort：延迟 ms 毫秒后 resolve；signal 先行 abort 时立即结算。
 * - 已 aborted：throwOnAbort/abortError 存在 → reject(abortError() ?? Error("aborted"))；否则 resolve。
 * - 正常到时：移除 abort 监听后 resolve。
 * - abort 触发：取消定时器后按同一分支 reject/resolve。
 */
export function delayWithAbort(
  ms: number,
  signal?: AbortSignal,
  options?: DelayWithAbortOptions,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      if (options?.throwOnAbort || options?.abortError)
        reject(options.abortError?.() ?? Error("aborted"));
      else resolve();
      return;
    }
    const cancelTimer = (options?.clock ?? defaultClock).setTimeout(
      () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      },
      ms,
      { unref: options?.unref },
    );
    function onAbort(): void {
      cancelTimer();
      if (options?.throwOnAbort || options?.abortError)
        reject(options.abortError?.() ?? Error("aborted"));
      else resolve();
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Cnt → rejectWithTimeoutMessage：以 Error(message) 调用 reject（原为 setTimeout 的回调）。 */
function rejectWithTimeoutMessage(reject: (reason: unknown) => void, message: string | undefined): void {
  reject(Error(message));
}

/**
 * Sd → withTimeout：promise 与超时 promise 竞速；超时以 Error(timeoutError) reject。
 * 竞速结束后若定时器已登记则 clearTimeout。
 */
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutError?: string,
): Promise<T> {
  let cancelTimer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    cancelTimer = setTimeout(rejectWithTimeoutMessage, ms, reject, timeoutError);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (cancelTimer !== void 0) clearTimeout(cancelTimer);
  });
}

/** 端点调度器签名：注册到时回调，返回取消句柄（对应原 xnt 的形状）。 */
export type DeadlineScheduler = (callback: () => void, ms: number) => () => void;

/** xnt → defaultDeadlineScheduler：默认的 setTimeout + clearTimeout 调度器。 */
const defaultDeadlineScheduler: DeadlineScheduler = (callback, ms) => {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
};

/**
 * Xn → raceWithDeadline：promise 与“ms 后 resolve(undefined) 的端点”竞速；
 * 竞速结束后执行取消句柄。超时端点可注入调度器（默认 setTimeout）。
 */
export function raceWithDeadline<T>(
  promise: Promise<T>,
  ms: number,
  schedule: DeadlineScheduler = defaultDeadlineScheduler,
): Promise<T | undefined> {
  let cancelTimer: () => void = () => {};
  const deadlinePromise = new Promise<undefined>((resolve) => {
    cancelTimer = schedule(() => resolve(void 0), ms);
  });
  return Promise.race([promise, deadlinePromise]).finally(cancelTimer);
}

/**
 * K0 → withAbortSignal：promise 与“signal abort 时以 createError() reject 的 promise”竞速。
 * - 调用时已 aborted：吞掉 promise 的拒绝（promise.catch），直接 throw createError()。
 * - 任何结算路径（含竞速失败）后移除 abort 监听。
 */
export async function withAbortSignal<T>(
  promise: Promise<T>,
  signal: AbortSignal,
  createError: () => unknown,
): Promise<T> {
  const ignoreRejection = () => {
    promise.catch(() => {});
  };
  if (signal.aborted) {
    ignoreRejection();
    throw createError();
  }
  let onAbort: () => void = () => {};
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        onAbort = () => reject(createError());
        signal.addEventListener("abort", onAbort, { once: true });
      }),
    ]);
  } catch (error) {
    ignoreRejection();
    throw error;
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
