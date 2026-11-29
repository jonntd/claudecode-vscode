/**
 * Signal 原语：极简订阅/发射信号（模块 `coe`）+ async_hooks 上下文绑定（模块 `d2`）。
 *
 * 来源：vendor/bundle.pretty.js 840-843（模块 `d2`：loe/vh）+ 862-891（`sn` 函数
 * 与模块 init `coe`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   loe  → asyncHooksModule（process.getBuiltinModule("async_hooks")，可能为 undefined）
 *   vh   → bindToAsyncContext（AsyncResource.bind 包装；不可用时恒等）
 *   d2   → （模块 init：解析 async_hooks 并绑定 vh，本文件以模块级常量承载）
 *   sn   → createSignal
 *   coe  → （模块 init：仅声明依赖 d2，无独立代码）
 *
 * 接线关系：src/core/noWorkingDirError.ts（前一批次）内含同源的本地 createSignal/
 * bindSignalListener（原 bundle 符号同为 `sn`/`vh`）。按还原约束本文件不 import 它，
 * 两处为同一原始模块的并列还原；后续整合时以本文件为准，将 noWorkingDirError.ts
 * 的本地实现改为从本文件导入即可。
 */

/**
 * loe/d2 → asyncHooksModule：经 process.getBuiltinModule 获取 async_hooks
 * （Node 22.3+ 提供 getBuiltinModule；缺失/异常时为 undefined）。
 */
const asyncHooksModule = (() => {
  const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
  return proc?.getBuiltinModule?.("async_hooks") as
    | { AsyncResource?: { bind<F extends (...args: never[]) => unknown>(fn: F): F } }
    | undefined;
})();

/**
 * vh → bindToAsyncContext：用 AsyncResource.bind 包装回调，使信号监听器持有
 * 正确的异步上下文；async_hooks 不可用时退化为恒等函数。
 */
export const bindToAsyncContext = <F extends (...args: never[]) => unknown>(fn: F): F => {
  const bind = asyncHooksModule?.AsyncResource?.bind;
  return bind ? (bind(fn) as F) : fn;
};

/** sn → createSignal 的返回结构。 */
export interface Signal<Args extends unknown[] = []> {
  /** 订阅；返回取消订阅句柄。 */
  subscribe(listener: (...args: Args) => void): () => void;
  /** 同步发射：逐个调用监听器，异常收集后统一抛出。 */
  emit(...args: Args): void;
  /** 清空全部监听器。 */
  clear(): void;
}

/**
 * sn → createSignal：监听器以 Set 保存（按包装后的引用去重）；emit 时任一监听器
 * 抛错不影响其余监听器，全部执行完后：单个异常原样抛出，多个异常以
 * AggregateError(errors, "Signal listener(s) threw") 抛出。
 */
export function createSignal<Args extends unknown[] = []>(): Signal<Args> {
  const listeners = new Set<(...args: Args) => void>();
  return {
    subscribe(listener: (...args: Args) => void): () => void {
      const bound = bindToAsyncContext(listener);
      listeners.add(bound);
      return () => {
        listeners.delete(bound);
      };
    },
    emit(...args: Args): void {
      let errors: unknown[] | undefined;
      for (const listener of listeners) {
        try {
          listener(...args);
        } catch (error) {
          (errors ??= []).push(error);
        }
      }
      if (errors) {
        throw errors.length === 1 ? errors[0] : new AggregateError(errors, "Signal listener(s) threw");
      }
    },
    clear(): void {
      listeners.clear();
    },
  };
}
