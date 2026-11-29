/**
 * cachedJsonParse —— SDK 胶水层：LRU 记忆化的 safeParseJSON（≤8192B 走 50 条缓存）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [94307-94327]  LRU 记忆化壳                     yje
 *   - [94328-94342]  非缓存解析入口（含错误上报）      eBn/bje
 *   - [94343-94358]  缓存解析器类 + q1 门面            Sje/RNe/q1
 *
 * vendor 区间跳过并注明：
 *   - [91781-93048] lodash（vendor，本批次不含其符号）
 *   - [93270-93451] jsonc-parser（vendor，跳过）。其中 `mje`（@93449，去 BOM）
 *     被本区间的 bje 引用 —— 行为仅为剥离前导 U+FEFF，本文件以同体一行函数
 *     stripLeadingBom 保留（控制流一致），并在此注明其源属 vendor 区间。
 *   - [93452-94306] lru-cache（vendor）：经 src/vendor/lruCache（LRUCache
 *     再导出）import 复用，对应原 `YY` 类。
 *
 * 原始压缩符号 → 新命名对照表：
 *   yje  → memoizeWithLruCache（默认 max=100）
 *   YY   → LRUCache（../vendor/lruCache）
 *   eBn  → CACHE_ELIGIBLE_MAX_BYTES（8192）
 *   bje  → parseJsonUncached
 *   mje  → stripLeadingBom（vendor jsonc-parser 区间 @93449，同体保留）
 *   O7   → logError（../env/errorQueue —— 六个自托管后端开关 /
 *          DISABLE_ERROR_REPORTING / essential-traffic 门控的错误上报入口，
 *          对应原 bundle 75431 的 O7 语义）
 *   H7t  → attachTelemetryMessage（../core/telemetrySafeError @69296 同体）
 *   Sje  → CachedJsonParser
 *   RNe  → sharedJsonParseCache
 *   q1   → safeParseJSON（挂 .cache 控制面）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 文本长度 > 8192 → 绕过缓存直接解析；≤8192 → 50 条 LRU（键为原文）。
 *   - 空文本（falsy）→ null；解析失败 → null。
 *   - 解析失败且 reportErrors：上报错误并附 telemetryMessage =
 *     `safeParseJSON: invalid JSON (<Error 子类名|typeof>, <N> bytes)`。
 *   - 缓存键不含 reportErrors —— 同一文本的失败/成功结果跨标志复用（原行为）。
 *   - .cache 控制面：clear/size/delete/get(=peek)/has/set。
 */

import { LRUCache } from "../vendor/lruCache";
import { attachTelemetryMessage } from "../core/telemetrySafeError";
import { logError } from "../env/errorQueue";

/** `eBn`（@94328）：超过该长度的文本绕过缓存。 */
export const CACHE_ELIGIBLE_MAX_BYTES = 8192;

/** 单次解析结果（bje 的返回值，也是 LRU 缓存值）。 */
export type JsonParseOutcome = { ok: true; value: unknown } | { ok: false };

/** `.cache` 控制面（yje 里挂在记忆化函数上的对象）。 */
export interface LruCacheControls<Value extends object> {
  clear(): void;
  size(): number;
  delete(key: string): boolean;
  get(key: string): Value | undefined;
  has(key: string): boolean;
  set(key: string, value: Value): void;
}

/** yje 的返回类型：原函数 + .cache 控制面。（Value extends object：lru-cache v11 的值约束；本区间仅缓存 bje 的结果对象。） */
export interface LruMemoized<Args extends unknown[], Value extends object> {
  (...args: Args): Value;
  cache: LruCacheControls<Value>;
}

/**
 * `mje`（vendor jsonc-parser 区间 @93449）同体保留 → stripLeadingBom：
 * 剥离前导 U+FEFF（BOM）。
 */
function stripLeadingBom(text: string): string {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

/**
 * `bje`（@94329-94342）→ parseJsonUncached：JSON.parse 的结果包装；失败且
 * reportErrors 时上报（错误附 telemetryMessage，文案逐字一致）。
 */
export function parseJsonUncached(text: string, reportErrors: boolean): JsonParseOutcome {
  try {
    return { ok: true, value: JSON.parse(stripLeadingBom(text)) };
  } catch (error) {
    if (reportErrors)
      logError(
        attachTelemetryMessage(
          error,
          `safeParseJSON: invalid JSON (${error instanceof Error ? error.constructor.name : typeof error}, ${text.length} bytes)`,
        ),
      );
    return { ok: false };
  }
}

/**
 * `yje`（@94307-94327）→ memoizeWithLruCache：先算键查 LRU（命中即返），
 * 未命中执行原函数并 set；`.cache` 控制面的 get 走 peek（不刷新新近度）。
 */
export function memoizeWithLruCache<Args extends unknown[], Value extends object>(
  fn: (...args: Args) => Value,
  keyOf: (...args: Args) => string,
  max = 100,
): LruMemoized<Args, Value> {
  const cache = new LRUCache<string, Value>({ max });
  const memoized = (...args: Args): Value => {
    const key = keyOf(...args);
    const cached = cache.get(key);
    if (cached !== void 0) return cached;
    const value = fn(...args);
    cache.set(key, value);
    return value;
  };
  const withCache = memoized as LruMemoized<Args, Value>;
  withCache.cache = {
    clear: () => cache.clear(),
    size: () => cache.size,
    delete: (key: string) => cache.delete(key),
    get: (key: string) => cache.peek(key),
    has: (key: string) => cache.has(key),
    set: (key: string, value: Value) => void cache.set(key, value),
  };
  return withCache;
}

/**
 * `Sje`（@94343-94349）→ CachedJsonParser：identity 键、max=50 的解析缓存。
 */
class CachedJsonParser {
  cached = memoizeWithLruCache(parseJsonUncached, (text) => text, 50);
  cache = this.cached.cache;

  parse(text: string, reportErrors: boolean): JsonParseOutcome {
    return this.cached(text, reportErrors);
  }
}

/** `RNe`（@94350）：共享解析缓存实例。 */
const sharedJsonParseCache = new CachedJsonParser();

/** `q1` 的函数类型（含 .cache 控制面）。 */
export interface SafeParseJson {
  (text: string | undefined, reportErrors?: boolean): unknown;
  cache: LruCacheControls<JsonParseOutcome>;
}

/**
 * `q1`（@94351-94358）→ safeParseJSON：falsy → null；>8192B 绕过缓存，
 * 否则走 50 条 LRU；结果 ok 取 value，否则 null。
 */
export const safeParseJSON: SafeParseJson = Object.assign(
  function safeParseJson(text: string | undefined, reportErrors = true): unknown {
    if (!text) return null;
    const outcome = text.length > CACHE_ELIGIBLE_MAX_BYTES ? parseJsonUncached(text, reportErrors) : sharedJsonParseCache.parse(text, reportErrors);
    return outcome.ok ? outcome.value : null;
  },
  { cache: sharedJsonParseCache.cache },
);
