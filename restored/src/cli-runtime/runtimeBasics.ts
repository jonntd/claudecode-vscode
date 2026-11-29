/**
 * 内嵌 CLI bundle —— 基础工具（再导出外壳 / async_hooks 绑定 / env 布尔解析 /
 * 信号订阅器 / 恒等函数 / per-key 惰性容器）。
 *
 * 来源：vendor/bundle.pretty.js 66886-66934（_7t），66969-66981（mo 类，按任务归属
 * 归入本文件；两者之间 66936-66968 的嵌套会话 ID 段见 ./nestedSessionId.ts）。
 * 前置区间 60189-65619 为内嵌 CLI bundle 的 ajv vendor，跳过（由 src/vendor/ajv.ts 批次负责）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   LA / NA / MA（@66886-66891）→ 保持原名（lodash 家族 vendor 的单 default 再导出外壳，
 *       源形如 `Dc(LA, { default: () => uE })`；default 目标 uE/g_/JY 归 vendor 批次，经
 *       provideCliReexport 注入）
 *   AIe（@66892）→ asyncHooksModule（globalThis.process.getBuiltinModule("async_hooks")，可 undefined）
 *   e7（@66893）→ bindAsyncResource（AIe 存在时 AsyncResource.bind 包装，否则恒等）
 *   er（@66894-66899）→ isTruthyCliEnv（与 src/core/envBooleans 的 isTruthyEnvValue 同语义，
 *       CLI bundle 内为独立副本，按 1:1 原则单独还原）
 *   S1e（@66900-66905）→ isFalsyCliEnv（同上，对应 isFalsyEnvValue 的独立副本）
 *   fo（@66906-66932）→ createSignalHub（subscribe/emit/clear 信号订阅器）
 *   _7t（@66933-66935）→ identityValue（恒等函数）
 *   mo（@66969-66981）→ PerKeyLazyContainer（WeakMap 记忆化的 per-key 惰性容器）
 *
 * 注入点：
 *   - provideCliReexport("uE"|"g_"|"JY", value)：LA/NA/MA 的 default 目标（vendor lodash 批次）。
 */

// ============================================================================
// LA / NA / MA（@66886-66891）：单 default 再导出命名空间
// ============================================================================

/** 注入点：再导出目标（uE=lodash isBuffer 形态、g_=util.types 探测、JY=cloneBuffer）按原符号注册。 */
const providedCliReexports = new Map<string, unknown>();

/** 注入：等价于 bundle 中对应 vendor 区块对该符号的模块变量赋值。 */
export function provideCliReexport(targetSymbol: string, value: unknown): void {
  providedCliReexports.set(targetSymbol, value);
}

/** 惰性解析 default 目标（与 Dc 的 defineProperty getter 一致：访问时才求值）。 */
function mustCliReexport(targetSymbol: string): unknown {
  const value = providedCliReexports.get(targetSymbol);
  if (value === undefined) {
    throw new Error(`CLI 再导出目标未注入: ${targetSymbol}（应经 provideCliReexport 注册）`);
  }
  return value;
}

/** LA（@66886-66887）：`Dc(LA, { default: () => uE })`。 */
export const LA: { readonly default: unknown } = {
  get default() {
    return mustCliReexport("uE");
  },
};

/** NA（@66888-66889）：`Dc(NA, { default: () => g_ })`。 */
export const NA: { readonly default: unknown } = {
  get default() {
    return mustCliReexport("g_");
  },
};

/** MA（@66890-66891）：`Dc(MA, { default: () => JY })`。 */
export const MA: { readonly default: unknown } = {
  get default() {
    return mustCliReexport("JY");
  },
};

// ============================================================================
// AIe / e7（@66892-66893）：async_hooks 绑定
// ============================================================================

/** node:async_hooks 的最小结构面（仅用到静态 AsyncResource.bind）。 */
interface AsyncHooksModuleLike {
  AsyncResource: { bind<T extends (...args: any[]) => any>(fn: T): T };
}

/** globalThis.process 的最小结构面（仅用到 getBuiltinModule）。 */
type ProcessWithGetBuiltinModule = { getBuiltinModule?: (id: string) => unknown };

/** AIe：经 getBuiltinModule 取 async_hooks，取不到为 undefined。 */
const asyncHooksModule = (globalThis as { process?: ProcessWithGetBuiltinModule }).process?.getBuiltinModule?.(
  "async_hooks",
) as AsyncHooksModuleLike | undefined;

/**
 * e7：AIe 存在时用 AsyncResource.bind 包装（保持异步上下文），否则恒等。
 * 源：`e7 = AIe ? (e) => AIe.AsyncResource.bind(e) : (e) => e`。
 */
export const bindAsyncResource = <T extends (...args: any[]) => any>(fn: T): T =>
  asyncHooksModule ? asyncHooksModule.AsyncResource.bind(fn) : fn;

// ============================================================================
// er / S1e（@66894-66905）：env 值布尔解析（CLI bundle 内独立副本）
// ============================================================================

/**
 * er（@66894-66899）：env 值真值解析。
 * falsy/空 → false；boolean 原样；字符串小写去空白命中 "1"/"true"/"yes"/"on" → true。
 */
export function isTruthyCliEnv(value: unknown): boolean {
  if (!value) return false;
  if (typeof value === "boolean") return value;
  const normalized = String(value).toLowerCase().trim();
  return ["1", "true", "yes", "on"].includes(normalized);
}

/**
 * S1e（@66900-66905）：env 值假值解析（er 的反义解析，语义独立实现）。
 * undefined → false；boolean 取反；字符串小写去空白命中 "0"/"false"/"no"/"off" → true。
 */
export function isFalsyCliEnv(value: unknown): boolean {
  if (value === undefined) return false;
  if (typeof value === "boolean") return !value;
  const normalized = String(value).toLowerCase().trim();
  return ["0", "false", "no", "off"].includes(normalized);
}

// ============================================================================
// fo（@66906-66932）：信号订阅器
// ============================================================================

/** fo 返回的信号订阅器结构面。 */
export interface CliSignalHub {
  /** 订阅：注册监听器（经 e7 绑定异步上下文），返回退订函数。 */
  subscribe(listener: (...args: unknown[]) => void): () => void;
  /** 发射：依次同步调用全部监听器；聚合异常（单异常原样抛出，多异常 AggregateError）。 */
  emit(...args: unknown[]): void;
  /** 清空全部监听器。 */
  clear(): void;
}

/**
 * fo（@66906-66932）：创建信号订阅器。
 * 源控制流：Set 存监听器；subscribe 时先 e7 包装再 add，退订闭包捕获包装后的引用；
 * emit 遍历调用并收集异常，最后统一抛出（1 个原样、多个 AggregateError）。
 */
export function createSignalHub(): CliSignalHub {
  const listeners = new Set<(...args: unknown[]) => void>();
  return {
    subscribe(listener: (...args: unknown[]) => void): () => void {
      const bound = bindAsyncResource(listener);
      listeners.add(bound);
      return () => {
        listeners.delete(bound);
      };
    },
    emit(...args: unknown[]): void {
      let errors: unknown[] | undefined;
      for (const listener of listeners) {
        try {
          listener(...args);
        } catch (error) {
          (errors ??= []).push(error);
        }
      }
      if (errors) throw errors.length === 1 ? errors[0] : new AggregateError(errors, "Signal listener(s) threw");
    },
    clear(): void {
      listeners.clear();
    },
  };
}

// ============================================================================
// _7t（@66933-66935）：恒等函数
// ============================================================================

/**
 * _7t（@66933-66935）：恒等函数。
 * bundle 中唯一消费点（@69100）为 `this.#e ??= _7t(e)` 的惰性赋值占位。
 */
export function identityValue<T>(value: T): T {
  return value;
}

// ============================================================================
// mo（@66969-66981）：per-key 惰性容器
// ============================================================================

/**
 * mo（@66969-66981）：per-key 惰性容器。
 * 私有字段 #factory（惰性工厂）/ #cache（WeakMap）；of(key) 命中缓存即返回，
 * 否则调用工厂并记忆化。键为对象（WeakMap 语义）；bundle 消费形如
 * `new mo(() => fo())` 后 `.of(host)`（host 为宿主对象）。
 */
export class PerKeyLazyContainer<T> {
  #factory: () => T;
  #cache = new WeakMap<object, T>();

  constructor(factory: () => T) {
    this.#factory = factory;
  }

  of(key: object): T {
    const cached = this.#cache.get(key);
    if (cached !== undefined) return cached;
    const created = this.#factory();
    this.#cache.set(key, created);
    return created;
  }
}
