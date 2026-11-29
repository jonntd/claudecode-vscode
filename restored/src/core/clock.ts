/**
 * 时钟抽象：now / monotonicNow / 可 unref 的 setTimeout。
 *
 * 来源：vendor/bundle.pretty.js 242-258（时钟模块 `sw`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   W0   → SystemClock（类）
 *   iw   → defaultClock（模块加载时创建的默认实例）
 */

/** setTimeout 取消句柄类型（Node 环境下为 clearTimeout 的入参）。 */
export type ClockCancelHandle = () => void;

/**
 * W0 → SystemClock：时钟抽象，供 delay/timeout 工具注入，便于测试替换。
 */
export class SystemClock {
  /** now() → Date.now()：墙钟时间（毫秒）。 */
  now(): number {
    return Date.now();
  }

  /** monotonicNow() → performance.now()：单调时间（毫秒）。 */
  monotonicNow(): number {
    return performance.now();
  }

  /**
   * setTimeout(cb, ms, { unref })：包装全局 setTimeout；
   * opts.unref 为真时对定时器调用 unref()，避免阻塞进程退出。
   * 返回取消句柄。
   */
  setTimeout(
    callback: () => void,
    ms: number,
    opts?: { unref?: boolean },
  ): ClockCancelHandle {
    const timer = setTimeout(callback, ms);
    if (opts?.unref) timer.unref();
    return () => clearTimeout(timer);
  }
}

/** iw → defaultClock：模块级默认时钟实例。 */
export const defaultClock = new SystemClock();
