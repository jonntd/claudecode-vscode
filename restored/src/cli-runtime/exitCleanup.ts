/**
 * exitCleanup —— 退出清理注册表 + per-host 清理记忆体 + debug argv 读取槽 + 模型字符串解析缓存（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [71920-71997]（只读还原；71915-71919 为 f8 直接消费的
 * IYt 邻接补录；71998 起 $Yt/BYt/HYt 归后续区间）。
 *
 * 邻接说明（与既有平行副本的关系）：
 *   - IYt/f8/HUe 与 src/core/batchedWriter.ts 的 art → toAsyncDisposer /
 *     hH → CleanupRegistry / Eie → ProcessExitCleanupManager 为同一平行副本
 *     （register/drain/[Symbol.asyncDispose]/drainStarted/sizeForTesting 与
 *     cleanup/preExitFlush/preExitFlushWaits 一一对应）；
 *   - zUe/FYt 与 src/core/stringSanitize.ts 的 Tie → ParsedFilterCache /
 *     urt → parseDebugFilterSpec 为同一平行副本（include/exclude/isExclusive 语义一致）；
 *   - NYt/MYt 与 core/stringSanitize 的 crt/Cie → debugArgvReaderContext/getDebugArgvReader
 *     为同一平行副本；后续区间消费者（如 cliDebugLogger 批次）已按
 *     "MYt → getDebugArgvReader、UYt → getDebugFilter、jUe → registerProcessCleanup" 映射复用。
 *   - 第二副本保留独立单例（DYt/tDe 与 core 的 processExitCleanupMemo/debugFilterCache
 *     在原 bundle 中即为各自独立的记忆体），按源逐字还原。
 *
 * 原始压缩符号 → 新命名对照表：
 *   IYt  → toAsyncDisposer       （清理句柄归一：函数原样；asyncDispose 优先于 dispose）
 *   f8   → CliCleanupRegistry    （register/drain/[Symbol.asyncDispose]/drainStarted/
 *                                  sizeForTesting）
 *   HUe  → CliProcessExitCleanupManager（cleanup + preExitFlush 双注册表 + preExitFlushWaits）
 *   DYt  → cliProcessExitCleanupMemo（mo 容器 per-host 记忆体 → 新 HUe）
 *   LYt  → currentProcessExitCleanup（t1(DYt)）
 *   jUe  → registerCliProcessCleanup（当前 host 的 cleanup.register）
 *   NYt  → cliDebugArgvReaderCell（Ma 标记的 { read } 持有槽）
 *   MYt  → readCliDebugArgvReader（未注入时 undefined）
 *   zUe  → ModelStringFilterCache（lookup/remember/reset 的解析缓存）
 *   tDe  → modelStringFilterCache（模块级单例）
 *   UYt  → cachedModelStringFilter（缓存优先，未命中经 FYt 解析并记忆）
 *   FYt  → parseModelStringFilter（逗号分隔 tag；"!" 前缀 = 排除；排他/包含混用 → null）
 *
 * 可观察契约（逐字一致）：
 *   - register 返回的反注册函数自身携带 Symbol.dispose 指向自身
 *   - drain：置位 drainStarted → 取走全部句柄 → allSettled 并行执行 →
 *     任一 rejected 则抛出其 reason（首个）
 *   - [Symbol.asyncDispose] 等价于 await drain()
 *   - Ma（markTaggedValue）第二参数为 reset 回调，产物中被丢弃（恒等展开）
 *   - FYt：空串/全空白 → null；无有效段 → null；"!" 与非 "!" 混用 → null；
 *     tag 一律去 "!" 前缀并转小写
 *   - [还原省略] @71998-72015 $Yt/BYt/HYt（错误文本来源 tag 提取与匹配）——
 *     与 src/core/stringSanitize.ts 的 drt → extractErrorSourceTags /
 *     prt → tagsMatchFilter / Rie → shouldIncludeErrorText 为同一平行副本，彼处已还原。
 */

import { markTaggedValue as Ma } from "./sidecarRegistry";
import { PerKeyLazyContainer as mo } from "./runtimeBasics";
import { rootHostStateOf } from "./runtimeContext";

/* ------------------------------------------------------------------ */
/* IYt（@71915-71919，邻接补录）清理句柄归一                               */
/* ------------------------------------------------------------------ */

/** 可注册的清理句柄：裸函数或带 dispose/asyncDispose 的对象。 */
export type CliCleanupHandlerInput =
  | (() => unknown)
  | {
      readonly [Symbol.dispose]?: () => unknown;
      readonly [Symbol.asyncDispose]?: () => unknown;
    };

/**
 * IYt（@71915-71919）：把清理句柄归一为异步清理函数。
 * 函数原样返回；带 asyncDispose 的对象返回其 asyncDispose 调用；否则返回其 dispose 调用。
 */
function toAsyncDisposer(handler: CliCleanupHandlerInput): () => unknown {
  if (typeof handler === "function") return handler;
  if (Symbol.asyncDispose in handler) return () => handler[Symbol.asyncDispose]!();
  return () => handler[Symbol.dispose]!();
}

/* ------------------------------------------------------------------ */
/* f8（@71920-71947）退出清理注册表                                       */
/* ------------------------------------------------------------------ */

/**
 * f8 → CliCleanupRegistry（@71920-71947）：进程退出清理注册表。
 * - register：登记句柄，返回反注册函数（其上附带 Symbol.dispose 指向自身）；
 * - drain：置位 drainStarted，取走全部句柄后 allSettled 并行执行，
 *   任一 rejected 则抛出其 reason；
 * - [Symbol.asyncDispose]：等价于 await drain()。
 */
export class CliCleanupRegistry {
  #handlers = new Set<() => unknown>();
  #drainStarted = false;

  get drainStarted(): boolean {
    return this.#drainStarted;
  }

  register(handler: CliCleanupHandlerInput): (() => void) & { [Symbol.dispose]: () => void } {
    const disposer = toAsyncDisposer(handler);
    this.#handlers.add(disposer);
    const unregister = (): void => {
      this.#handlers.delete(disposer);
    };
    return Object.assign(unregister, { [Symbol.dispose]: unregister });
  }

  async drain(): Promise<void> {
    this.#drainStarted = true;
    const handlers = Array.from(this.#handlers);
    this.#handlers.clear();
    const rejected = (await Promise.allSettled(handlers.map(async (handler) => handler()))).find(
      (result) => result.status === "rejected",
    ) as PromiseRejectedResult | undefined;
    if (rejected !== undefined) throw rejected.reason;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.drain();
  }

  get sizeForTesting(): number {
    return this.#handlers.size;
  }
}

/* ------------------------------------------------------------------ */
/* HUe / DYt / LYt / jUe（@71948-71959）per-host 清理管理器                */
/* ------------------------------------------------------------------ */

/** HUe → CliProcessExitCleanupManager（@71948-71952）：cleanup 常规清理 + preExitFlush 退出前刷写。 */
export class CliProcessExitCleanupManager {
  cleanup = new CliCleanupRegistry();
  preExitFlush = new CliCleanupRegistry();
  preExitFlushWaits = new Map<unknown, unknown>();
}

/** DYt（@71953）：per-host 清理管理器记忆体（mo 容器，工厂 → 新 HUe）。 */
export const cliProcessExitCleanupMemo: mo<CliProcessExitCleanupManager> = new mo(() => new CliProcessExitCleanupManager());

/** LYt（@71954-71956）：当前 host 的进程退出清理管理器（t1(DYt)）。 */
export function currentProcessExitCleanup(): CliProcessExitCleanupManager {
  return rootHostStateOf(cliProcessExitCleanupMemo);
}

/** jUe（@71957-71959）：注册进程退出清理句柄，返回反注册函数。 */
export function registerCliProcessCleanup(
  handler: CliCleanupHandlerInput,
): (() => void) & { [Symbol.dispose]: () => void } {
  return currentProcessExitCleanup().cleanup.register(handler);
}

/* ------------------------------------------------------------------ */
/* NYt / MYt（@71960-71965）debug argv 读取槽                             */
/* ------------------------------------------------------------------ */

/** argv 读取器形状（读进程 argv 并可裁剪 -- 之后的透传段；与 core/stringSanitize 同形）。 */
export type CliArgvReader = (argv: string[]) => string[];

/**
 * NYt（@71960-71962）：debug argv 读取器持有槽位（Ma → markTaggedValue 标记；
 * 第二参数为 reset 回调，恒等展开后丢弃）。
 */
const cliDebugArgvReaderCell: { read: CliArgvReader | undefined } = Ma(
  { read: undefined as CliArgvReader | undefined },
  (cell) => {
    cell.read = undefined;
  },
);

/** MYt（@71963-71965）：当前 debug argv 读取器（未注入时为 undefined）。 */
export function readCliDebugArgvReader(): CliArgvReader | undefined {
  return cliDebugArgvReaderCell.read;
}

/* ------------------------------------------------------------------ */
/* zUe / tDe / UYt / FYt（@71966-71997）模型字符串解析缓存                 */
/* ------------------------------------------------------------------ */

/** 过滤规格（FYt 解析产物；include/exclude 互斥，isExclusive 标记排除模式）。 */
export interface ModelStringFilterSpec {
  include: string[];
  exclude: string[];
  isExclusive: boolean;
}

/** zUe → ModelStringFilterCache（@71966-71977）：解析结果缓存（lookup/remember/reset）。 */
export class ModelStringFilterCache {
  parsed = new Map<string, ModelStringFilterSpec | null>();

  lookup(key: string): ModelStringFilterSpec | null | undefined {
    return this.parsed.get(key);
  }
  remember(key: string, value: ModelStringFilterSpec | null): void {
    this.parsed.set(key, value);
  }
  reset(): void {
    this.parsed.clear();
  }
}

/** tDe（@71978）：模型字符串过滤解析缓存单例。 */
const modelStringFilterCache = new ModelStringFilterCache();

/** UYt（@71979-71984）：取（并缓存）过滤串的解析结果（缓存优先，未命中经 FYt）。 */
export function cachedModelStringFilter(spec: string): ModelStringFilterSpec | null {
  const cached = modelStringFilterCache.lookup(spec);
  if (cached !== undefined) return cached;
  const parsed = parseModelStringFilter(spec);
  modelStringFilterCache.remember(spec, parsed);
  return parsed;
}

/**
 * FYt（@71985-71997）：解析过滤串 —— 逗号分隔 tag，"!" 前缀 = 排除；
 * 排他/包含混用 → null；空串/无有效段 → null；tag 去 "!" 前缀并转小写。
 */
export function parseModelStringFilter(spec: string): ModelStringFilterSpec | null {
  if (!spec || spec.trim() === "") return null;
  const parts = spec
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const hasExcludes = parts.some((part) => part.startsWith("!"));
  const hasIncludes = parts.some((part) => !part.startsWith("!"));
  if (hasExcludes && hasIncludes) return null;
  const tags = parts.map((part) => part.replace(/^!/, "").toLowerCase());
  return { include: hasExcludes ? [] : tags, exclude: hasExcludes ? tags : [], isExclusive: hasExcludes };
}
