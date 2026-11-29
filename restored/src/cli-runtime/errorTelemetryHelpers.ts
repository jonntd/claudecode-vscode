/**
 * errorTelemetryHelpers —— 错误遥测辅助 + fs 可重试错误码 + 时钟抽象 + 竞速帮手（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [69296-69424]（只读还原）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   H7t  → attachTelemetryMessage    （给对象安全附加 telemetryMessage 字段）
 *   j7t  → ERROR_CLASS_NAMES         （错误类名数组，9 项，逐字见下）
 *   rQr  → ERROR_CLASS_NAME_SET      （new Set(j7t)）
 *   Ra   → mergeTelemetryFields      （合并遥测字段：跳过 undefined 与已存在键）
 *   oQr  → TELEMETRY_CHILD_EXIT_STATUS（Symbol("telemetryChildExitStatus")）
 *   z7t  → readTelemetryMessage      （读取 telemetryMessage 字符串）
 *   YS   → ensureError               （非 Error 包装为 Error(String(e))）
 *   Tc   → errorMessage              （message 或 String(e)）
 *   Sn   → errorCodeOf               （读取 string 类型的 code 属性）
 *   PN   → fsErrorCodeOf             （Sn + G7t 组合）
 *   G7t  → normalizeFsErrorCode      （^[A-Z][A-Z0-9_]{0,63}$ 校验后透传）
 *   iUe  → normalizeProcessErrorCode （^[A-Za-z][A-Za-z0-9_-]{0,63}$ 校验，否则 "nonconforming"）
 *   b_   → isEnoentError             （code === "ENOENT"）
 *   UIe  → isEisdirError             （code === "EISDIR"）
 *   W7t  → rebuildErrorStackHeader   （确保 stack 以 "name: message" 开头）
 *   K7t  → RETRYABLE_FS_ERROR_CODES  （fs 可重试错误码集合，7 项，逐字见下）
 *   FIe  → isRetryableFsError        （Sn + q7t 组合）
 *   q7t  → isRetryableFsErrorCode    （错误码 ∈ K7t）
 *   o7   → SystemClock               （时钟抽象：now/monotonicNow/setTimeout→cancel）
 *   i7   → systemClock               （new o7() 单例）
 *   XM   → delayWithAbort            （可中止延时：超时 resolve；abort 按 opts resolve/reject）
 *   V7t  → rejectWithTimeoutError    （l_ 的计时器回调：e(Error(t))）
 *   l_   → withTimeout               （Promise 竞速超时：超时 reject(Error(message))）
 *
 * 可观察字符串（逐字一致）：
 *   - 错误类名（9 项）：AggregateError / Error / EvalError / RangeError /
 *     ReferenceError / SuppressedError / SyntaxError / TypeError / URIError
 *   - fs 可重试错误码（7 项）：ENOENT / EACCES / EPERM / ENOTDIR / ELOOP /
 *     ENAMETOOLONG / EROFS
 *   - 错误码校验正则：/^[A-Z][A-Z0-9_]{0,63}$/（fs）、/^[A-Za-z][A-Za-z0-9_-]{0,63}$/
 *     （进程/标识符），不合规标记 "nonconforming"
 *   - XM 中止默认错误：Error("aborted")
 *
 * 关联：TelemetrySafeError（Ac，@69288-69295）已还原于 ./sidecarRegistry.ts；
 * H7t/Ra/z7t 对任意对象按 "telemetryMessage" 键操作，与该类共享字段名。
 * 注：恒等透传标记 oUe/bs（G7t/iUe 使用）来自 ./sidecarRegistry.ts。
 * 边界：Y7t/sUe（@69425-69435，空闲竞速）属下一批次，本文件不含。
 */

import { brandErrorCode, brandGeneric } from "./sidecarRegistry";

/* ------------------------------------------------------------------ */
/* H7t / j7t / rQr / Ra / oQr（@69296-69325）遥测字段附加                */
/* ------------------------------------------------------------------ */

/** H7t → attachTelemetryMessage：对象可扩展且尚无 telemetryMessage 时附加；任何异常吞掉。 */
export const attachTelemetryMessage = (target: unknown, telemetryMessage: string): unknown => {
  try {
    if (
      target !== null &&
      typeof target === "object" &&
      !("telemetryMessage" in target) &&
      Object.isExtensible(target)
    )
      Object.assign(target, { telemetryMessage });
  } catch {}
  return target;
};

/** j7t → ERROR_CLASS_NAMES：内置错误类名（9 项，顺序照录）。 */
export const ERROR_CLASS_NAMES = [
  "AggregateError",
  "Error",
  "EvalError",
  "RangeError",
  "ReferenceError",
  "SuppressedError",
  "SyntaxError",
  "TypeError",
  "URIError",
];

/** rQr → ERROR_CLASS_NAME_SET。 */
export const ERROR_CLASS_NAME_SET = new Set<string>(ERROR_CLASS_NAMES);

/** Ra → mergeTelemetryFields：合并未定义值以外且目标不存在的自有字段；任何异常吞掉。 */
export const mergeTelemetryFields = (target: unknown, fields: Record<string, unknown>): unknown => {
  try {
    if (target !== null && typeof target === "object" && Object.isExtensible(target)) {
      let record = target as Record<string, unknown>;
      let additions = Object.entries(fields).filter(
        ([key, value]) => value !== void 0 && !(key in record),
      );
      Object.assign(record, Object.fromEntries(additions));
    }
  } catch {}
  return target;
};

/** oQr → TELEMETRY_CHILD_EXIT_STATUS：子进程退出状态的挂载键。 */
export const TELEMETRY_CHILD_EXIT_STATUS = Symbol("telemetryChildExitStatus");

/* ------------------------------------------------------------------ */
/* z7t / YS / Tc / Sn / PN / G7t / iUe / b_ / UIe / W7t（@69326-69370）  */
/* ------------------------------------------------------------------ */

/** z7t → readTelemetryMessage：读取 string 类型的 telemetryMessage。 */
export function readTelemetryMessage(target: unknown): string | undefined {
  try {
    if (
      target !== null &&
      typeof target === "object" &&
      "telemetryMessage" in target &&
      typeof (target as Record<string, unknown>).telemetryMessage === "string"
    )
      return (target as Record<string, unknown>).telemetryMessage as string;
  } catch {}
  return;
}

/** YS → ensureError：Error 原样返回，其余包装为 Error(String(e))。 */
export function ensureError(value: unknown): Error {
  return value instanceof Error ? value : Error(String(value));
}

/** Tc → errorMessage：Error 取 message，其余 String(e)。 */
export function errorMessage(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

/** Sn → errorCodeOf：仅当对象带 string 类型 code 时返回。 */
export function errorCodeOf(value: unknown): string | undefined {
  if (value && typeof value === "object" && "code" in value && typeof (value as Record<string, unknown>).code === "string")
    return (value as Record<string, unknown>).code as string;
  return;
}

/** PN → fsErrorCodeOf：errorCodeOf + normalizeFsErrorCode。 */
export function fsErrorCodeOf(value: unknown): string | undefined {
  return normalizeFsErrorCode(errorCodeOf(value));
}

/** G7t → normalizeFsErrorCode：^[A-Z][A-Z0-9_]{0,63}$ 校验后透传，否则 undefined。 */
export function normalizeFsErrorCode(code: string | undefined): string | undefined {
  return code && /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? brandErrorCode(code) : void 0;
}

/** iUe → normalizeProcessErrorCode：标识符形错误码校验；不合规标记 "nonconforming"。 */
export function normalizeProcessErrorCode(code: unknown): string | undefined {
  if (typeof code !== "string") return;
  return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(code) ? brandErrorCode(code) : brandGeneric("nonconforming");
}

/** b_ → isEnoentError。 */
export function isEnoentError(value: unknown): boolean {
  return errorCodeOf(value) === "ENOENT";
}

/** UIe → isEisdirError。 */
export function isEisdirError(value: unknown): boolean {
  return errorCodeOf(value) === "EISDIR";
}

/**
 * W7t → rebuildErrorStackHeader：保证 stack 首行为 "name: message"；
 * stack 缺失时返回拼接的头部，stack 首行已是 name/name: 前缀时跳过首行重组。
 */
export function rebuildErrorStackHeader(error: Error): string {
  let header = error.message ? `${error.name}: ${error.message}` : error.name;
  let stack = error.stack;
  if (!stack) return header;
  if (stack.startsWith(header)) return stack;
  let lines = stack.split("\n");
  let firstLine = lines[0] ?? "";
  let rest = firstLine === error.name || firstLine.startsWith(`${error.name}:`) ? lines.slice(1) : lines;
  return [header, ...rest].join("\n");
}

/* ------------------------------------------------------------------ */
/* K7t / FIe / q7t（@69371-69377）fs 可重试错误码                        */
/* ------------------------------------------------------------------ */

/** K7t → RETRYABLE_FS_ERROR_CODES：fs 可重试错误码集合（7 项，逐字）。 */
export const RETRYABLE_FS_ERROR_CODES = new Set([
  "ENOENT",
  "EACCES",
  "EPERM",
  "ENOTDIR",
  "ELOOP",
  "ENAMETOOLONG",
  "EROFS",
]);

/** FIe → isRetryableFsError：取 code 后判可重试。 */
export function isRetryableFsError(value: unknown): boolean {
  return isRetryableFsErrorCode(errorCodeOf(value));
}

/** q7t → isRetryableFsErrorCode：code 非 undefined 且 ∈ RETRYABLE_FS_ERROR_CODES。 */
export function isRetryableFsErrorCode(code: string | undefined): boolean {
  return code !== void 0 && RETRYABLE_FS_ERROR_CODES.has(code);
}

/* ------------------------------------------------------------------ */
/* o7 / i7（@69378-69391）时钟抽象                                       */
/* ------------------------------------------------------------------ */

/** 时钟抽象接口（o7 的实例形状）。 */
export interface Clock {
  now(): number;
  monotonicNow(): number;
  /** 返回取消函数；options.unref 时对句柄 unref。 */
  setTimeout(fn: () => void, ms: number, options?: { unref?: boolean }): () => void;
}

/** o7 → SystemClock：基于 Date.now()/performance.now()/全局 setTimeout 的时钟。 */
export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }

  monotonicNow(): number {
    return performance.now();
  }

  setTimeout(fn: () => void, ms: number, options?: { unref?: boolean }): () => void {
    let handle = setTimeout(fn, ms);
    if (options?.unref) handle.unref();
    return () => clearTimeout(handle);
  }
}

/** i7 → systemClock：系统时钟单例。 */
export const systemClock: Clock = new SystemClock();

/* ------------------------------------------------------------------ */
/* XM（@69392-69412）可中止延时竞速                                      */
/* ------------------------------------------------------------------ */

export interface DelayWithAbortOptions {
  /** abort 时改为 reject（否则 resolve）。 */
  throwOnAbort?: boolean;
  /** 自定义 abort 错误工厂（缺省 Error("aborted")）。 */
  abortError?: () => Error;
  /** 时钟（缺省 systemClock）。 */
  clock?: Clock;
  /** 对计时器句柄 unref。 */
  unref?: boolean;
}

/**
 * XM → delayWithAbort：等待 ms 毫秒；
 *   - signal 已中止：throwOnAbort/abortError 存在则 reject(abortError() ?? Error("aborted"))，
 *     否则立即 resolve；
 *   - 正常路径：时钟计时到点 → 移除 abort 监听并 resolve；
 *   - signal 中止：取消计时器，按 throwOnAbort/abortError reject 或 resolve。
 */
export function delayWithAbort(ms: number, signal?: AbortSignal | null, options?: DelayWithAbortOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      if (options?.throwOnAbort || options?.abortError) reject(options.abortError?.() ?? Error("aborted"));
      else resolve();
      return;
    }
    let cancelTimer = (options?.clock ?? systemClock).setTimeout(
      () => {
        (signal?.removeEventListener("abort", onAbort), resolve());
      },
      ms,
      { unref: options?.unref },
    );
    function onAbort(): void {
      if ((cancelTimer(), options?.throwOnAbort || options?.abortError)) reject(options?.abortError?.() ?? Error("aborted"));
      else resolve();
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/* ------------------------------------------------------------------ */
/* V7t / l_（@69413-69424）超时竞速                                      */
/* ------------------------------------------------------------------ */

/** V7t → rejectWithTimeoutError：l_ 的计时器回调形态（setTimeout 传参复用）。 */
export function rejectWithTimeoutError(reject: (reason: Error) => void, message: string): void {
  reject(Error(message));
}

/**
 * l_ → withTimeout：promise 与超时 reject 竞速；
 * settle 后清理计时器（r !== void 0 时 clearTimeout）。
 */
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let cancelTimer: ReturnType<typeof setTimeout> | undefined;
  let timeoutPromise = new Promise<never>((_, reject) => {
    cancelTimer = setTimeout(rejectWithTimeoutError, timeoutMs, reject, message);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (cancelTimer !== void 0) clearTimeout(cancelTimer);
  });
}
