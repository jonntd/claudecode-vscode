/**
 * 内嵌 CLI bundle —— 安全 JSON 封装（stringify/parse/structuredClone，带慢操作埋点）
 * 与 using 声明的 TS 降级运行时。与 src/core/debugLogger.ts 所用的安全 JSON 封装同族，
 * 独立副本。
 *
 * 来源：vendor/bundle.pretty.js 72089-72145。using 降级运行时 mi/hi 位于产物
 * runtime 序言 60156-60190，随本区间消费点一并还原（供 cliHardenedFs 复用）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   dQr（@72091-72097）→ SLOW_OPERATION_THRESHOLD_MS
 *   ZYt（@72098-72099）→ NOOP_SPAN_DISPOSABLE（原样为 `{ [Symbol.dispose]() {} }`；
 *                        为在 ES2022 lib 下编译，经 DISPOSE_SYMBOL 计算键构造）
 *   XYt（@72100-72102）→ noopSlowOperationSpan
 *   Ii（@72103）       → slowOperationSpan（= XYt 的标签模板调用形态；产物为无操作
 *                        一次性资源，埋点标签仅供观测/未来接入）
 *   Gt（@72104-72115） → safeJsonStringify
 *   im（@72116-72127） → safeJsonParse
 *   JYt（@72128-72130）→ bareJsonParse（无埋点直通 JSON.parse）
 *   YN（@72131-72142） → safeStructuredClone
 *   m7（@72143-72145） → describeSpanValue
 *   mi（@60156-60172） → beginUsing
 *   hi（@60173-60190） → endUsing
 *   SVt（@60149）      → DISPOSE_SYMBOL（Symbol.dispose 缺失时回退 Symbol.for）
 *   SuppressedError 兜底 → makeSuppressedError
 *
 * 控制流说明：产物中 `using` 由 TS 降级为 try { mi(...) } catch { 记错 } finally { hi(...) }
 * 形态；hi 在捕获错误时于清理后原样重抛。本文件按该降级形态逐一还原；尾部的
 * `throw caughtError` 仅为满足 strict TS 的可达性分析（运行时不可达，endUsing 必抛）。
 *
 * 可观察字符串（逐字一致）：
 *   env 名 CLAUDE_CODE_SLOW_OPERATION_THRESHOLD_MS；默认阈值 1/0（Infinity）；
 *   'Object expected to be assigned to "using" declaration'、
 *   "Object not disposable"、"An error was suppressed during disposal"。
 */

import type { StructuredSerializeOptions } from "node:worker_threads";

/** dQr → SLOW_OPERATION_THRESHOLD_MS：慢操作阈值（env 可覆盖，缺省 Infinity）。 */
export const SLOW_OPERATION_THRESHOLD_MS: number = (() => {
  const raw = process.env.CLAUDE_CODE_SLOW_OPERATION_THRESHOLD_MS;
  if (raw !== undefined) {
    const parsed = Number(raw);
    if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
  }
  return 1 / 0;
})();

/** SVt → DISPOSE_SYMBOL：Symbol.dispose 缺失时的运行时回退（与产物 60149 一致）。 */
export const DISPOSE_SYMBOL: symbol = (Symbol as unknown as { dispose?: symbol }).dispose ?? Symbol.for("Symbol.dispose");

/** using 降级形态下的可处置资源面（symbol 索引签名，供 mi/hi 反射取用）。 */
export interface DisposableLike {
  [disposeSymbol: symbol]: (() => void) | undefined;
}

/** ZYt → NOOP_SPAN_DISPOSABLE：无操作一次性资源（span 埋点在产物中不计时）。 */
const NOOP_SPAN_DISPOSABLE: DisposableLike = {};
NOOP_SPAN_DISPOSABLE[DISPOSE_SYMBOL] = () => {};

/** XYt → noopSlowOperationSpan：返回共享的空 span。 */
function noopSlowOperationSpan(): DisposableLike {
  return NOOP_SPAN_DISPOSABLE;
}

/**
 * Ii → slowOperationSpan：标签模板形态的空 span 工厂。
 * 产物中仅求值标签串（含 m7 描述值）后丢弃；此处保留标签模板签名。
 */
export function slowOperationSpan(_strings: TemplateStringsArray, ..._values: unknown[]): DisposableLike {
  return noopSlowOperationSpan();
}

/* ------------------------------------------------------------------ */
/* mi / hi：using 声明的 TS 降级运行时（@60156-60190，同步子集）          */
/* ------------------------------------------------------------------ */

/** 单条 using 栈记录：[错误标志, dispose 函数, 资源]（资源/函数可为空位）。 */
export type UsingStackEntry = [hasErrorFlag: number | undefined, dispose: (() => void) | undefined, resource: unknown];

/**
 * mi → beginUsing：把资源压入 using 栈。
 * 资源非对象/函数 → TypeError；无 dispose 方法 → TypeError。
 * 资源为空且有错误标志时压入空位记录（与产物 `e.push([n])` 一致，此处补齐元组）。
 */
export function beginUsing<Resource extends DisposableLike>(
  stack: UsingStackEntry[],
  resource: Resource,
  hasErrorFlag?: number,
): Resource {
  if (resource != null) {
    if (typeof resource !== "object" && typeof resource !== "function")
      throw TypeError('Object expected to be assigned to "using" declaration');
    const dispose = resource[DISPOSE_SYMBOL];
    if (dispose === undefined) throw TypeError("Object not disposable");
    stack.push([hasErrorFlag, dispose, resource]);
  } else if (hasErrorFlag) {
    stack.push([hasErrorFlag, undefined, undefined]);
  }
  return resource;
}

type SuppressedErrorCtor = new (error: unknown, suppressed: unknown, message?: string) => Error;

/** 产物 hi 内联的 SuppressedError 兜底（全局缺失时以普通 Error 模拟）。 */
function makeSuppressedError(error: unknown, suppressed: unknown): Error {
  const candidate = (globalThis as { SuppressedError?: unknown }).SuppressedError;
  if (typeof candidate === "function") {
    const Ctor = candidate as SuppressedErrorCtor;
    return new Ctor(error, suppressed, "An error was suppressed during disposal");
  }
  const fallback = Error("An error was suppressed during disposal");
  (fallback as { name: string }).name = "SuppressedError";
  (fallback as { error?: unknown }).error = error;
  (fallback as { suppressed?: unknown }).suppressed = suppressed;
  return fallback;
}

/**
 * hi → endUsing：弹出栈逐项 dispose；首个 dispose 异常取代待重抛错误，
 * 后续异常以 SuppressedError 包裹；存在待重抛错误时最后原样抛出。
 * （产物中 s[0] 真值走异步 then 链；本区间全部为同步资源（标志 0），走同步子集。）
 */
export function endUsing(stack: UsingStackEntry[], error: unknown, hasError: number | undefined): void {
  let savedError = error;
  let hasSavedError = hasError !== undefined && hasError !== 0;
  const suppress = (thrown: unknown): void => {
    if (hasSavedError) {
      savedError = makeSuppressedError(thrown, savedError);
    } else {
      hasSavedError = true;
      savedError = thrown;
    }
  };
  let entry: UsingStackEntry | undefined;
  while ((entry = stack.pop())) {
    try {
      const dispose = entry[1];
      if (dispose !== undefined) dispose.call(entry[2]);
    } catch (thrown) {
      suppress(thrown);
    }
  }
  if (hasSavedError) throw savedError;
}

/* ------------------------------------------------------------------ */
/* 安全 JSON 封装（Gt / im / JYt / YN / m7，@72104-72145）               */
/* ------------------------------------------------------------------ */

/** m7 → describeSpanValue：埋点标签中的值描述（字符串取长度，其余原样内插）。 */
export function describeSpanValue(value: unknown): unknown {
  return typeof value === "string" ? value.length : value;
}

/** JSON.stringify 的 replacer 形态（与 lib 两条重载的并集一致；产物为无类型透传）。 */
type JsonStringifyReplacer = ((this: any, key: string, value: any) => any) | (number | string)[] | null | undefined;

/**
 * Gt → safeJsonStringify：JSON.stringify + 慢操作埋点。
 * 埋点标签形如 `JSON.stringify(<len 或值>)`；异常经 endUsing 清理后原样重抛。
 */
export function safeJsonStringify(value: unknown, replacer?: JsonStringifyReplacer, space?: string | number): string | undefined {
  const usingStack: UsingStackEntry[] = [];
  let caughtError: unknown;
  let caughtFlag: number | undefined;
  try {
    beginUsing(usingStack, slowOperationSpan`JSON.stringify(${describeSpanValue(value)})`, 0);
    // replacer 并集透传（lib 重载按形态分立，此处经 any 保真透传）。
    return JSON.stringify(value, replacer as any, space);
  } catch (error) {
    caughtError = error;
    caughtFlag = 1;
  } finally {
    endUsing(usingStack, caughtError, caughtFlag);
  }
}

/**
 * im → safeJsonParse：JSON.parse + 慢操作埋点（reviver 缺省时直通解析）。
 * 返回 any（与 JSON.parse 一致）；异常经清理后原样重抛。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const safeJsonParse = (text: string, reviver?: (this: unknown, key: string, value: unknown) => unknown): any => {
  const usingStack: UsingStackEntry[] = [];
  let caughtError: unknown;
  let caughtFlag: number | undefined;
  try {
    beginUsing(usingStack, slowOperationSpan`JSON.parse(${describeSpanValue(text)})`, 0);
    return typeof reviver > "u" ? JSON.parse(text) : JSON.parse(text, reviver);
  } catch (error) {
    caughtError = error;
    caughtFlag = 1;
  } finally {
    endUsing(usingStack, caughtError, caughtFlag);
  }
};

/** JYt → bareJsonParse：无埋点直通 JSON.parse（供已知可信输入使用）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function bareJsonParse(text: string): any {
  return JSON.parse(text);
}

/**
 * YN → safeStructuredClone：structuredClone + 慢操作埋点。
 * 埋点标签形如 `structuredClone(<len 或值>)`；异常经清理后原样重抛。
 */
export function safeStructuredClone<T>(value: T, options?: StructuredSerializeOptions): T {
  const usingStack: UsingStackEntry[] = [];
  let caughtError: unknown;
  let caughtFlag: number | undefined;
  try {
    beginUsing(usingStack, slowOperationSpan`structuredClone(${describeSpanValue(value)})`, 0);
    return structuredClone(value, options);
  } catch (error) {
    caughtError = error;
    caughtFlag = 1;
  } finally {
    endUsing(usingStack, caughtError, caughtFlag);
  }
  throw caughtError;
}
