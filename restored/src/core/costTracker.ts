/**
 * costTracker —— 会话成本/用量追踪（原始符号 C2）。
 *
 * 来源：vendor/bundle.pretty.js 1617-1885
 *   - gy  1617-1620   null 原型对象赋值拷贝
 *   - koe 1621-1625   modelUsage 表逐条浅拷贝
 *   - C2  1626-1880   成本/用量追踪器本体
 *   - w2  1881        全零 token 快照常量（Roe 模块初始化内赋值）
 *   - Roe 1882-1885   模块初始化（依赖 Xa=wh/lt 原语模块；w2 赋值）
 *
 * 原始压缩符号 → 新命名对照表：
 *   gy   → nullProtoAssign（函数）
 *   koe  → copyModelUsage（函数）
 *   C2   → CostTracker（类）
 *          私有字段对照：
 *            #e→#totalCostUSD          #t→#totalApiDurationMs
 *            #n→#totalApiDurationWithoutRetriesMs
 *            #i→#totalToolDurationMs   #s→#startWallTimeMs
 *            #c→#logicalStartTimeMs    #o→#totalLinesAdded
 *            #d→#totalLinesRemoved     #u→#restoredCostUSD
 *            #l→#restoredTokens        #r→#sideQueryCostUSD
 *            #p→#spentTokens           #f→#hasUnknownModelCost
 *            #a→#safetyStops           #m→#modelUsage
 *            #b→#usageSinceLastResult  #h→#costSaver
 *            #y→#transcriptRecorder    #_→#ownerSessionId
 *          私有方法：#g→#totalTokensBy
 *   w2   → ZERO_TOKEN_SNAPSHOT（TokenCountSnapshot）
 *   sn   → SpendSignal / createSpendSignal（本地最小实现，见下方 TODO(接线)）
 *
 * 可观察字段名（逐字保留）：restore 入参与 snapshot/restoreSnapshot 的
 *   totalCostUSD / totalAPIDuration / totalAPIDurationWithoutRetries / totalToolDuration /
 *   totalLinesAdded / totalLinesRemoved / lastDuration / startTime / modelUsage /
 *   hasUnknownModelCost / ownerSessionId / sessionLogicalStartTime / restoredCostUSD /
 *   restoredTokens / safetyStops
 *
 * 注入点（TODO(接线)）：
 *   - createSpendSignal：接 sn() 信号原语（bundle.pretty.js:862-881；vh 包装 [还原省略]）。
 *   - CostSaverFn / TranscriptRecorderFn 的载荷形状由会话层定义（unknown 透传）。
 *   - 时钟：与原实现一致直接使用 Date.now()（如需可测时钟由接线层替换全局）。
 */

/* ------------------------------------------------------------------ */
/* sn → SpendSignal（本地最小实现）                                     */
/* ------------------------------------------------------------------ */

// TODO(接线): sn() 信号原语（bundle.pretty.js:862-881）；vh 包装 [还原省略]；本层 emit 均为无参
interface SpendSignal {
  subscribe(listener: () => void): () => void;
  emit(): void;
  clear(): void;
}
function createSpendSignal(): SpendSignal {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(): void {
      let collected: unknown[] | undefined;
      for (const listener of listeners) {
        try {
          listener();
        } catch (error) {
          (collected ??= []).push(error);
        }
      }
      if (collected) {
        throw collected.length === 1 ? collected[0] : new AggregateError(collected, "Signal listener(s) threw");
      }
    },
    clear(): void {
      listeners.clear();
    },
  };
}

/* ------------------------------------------------------------------ */
/* gy/koe → null 原型工具（1617-1625）                                  */
/* ------------------------------------------------------------------ */

/** gy → nullProtoAssign：Object.create(null) 后 Object.assign 的键拷贝（调用方省略 source 即空表） */
function nullProtoAssign<T extends object>(source?: T): T {
  const target = Object.create(null) as T;
  return Object.assign(target, source);
}

/** koe → copyModelUsage：modelUsage 表逐条 {...usage} 浅拷贝（表本身 null 原型，条目为普通对象） */
function copyModelUsage(source: Record<string, ModelUsage>): Record<string, ModelUsage> {
  const copy = nullProtoAssign<Record<string, ModelUsage>>();
  for (const [model, usage] of Object.entries(source)) {
    copy[model] = { ...usage };
  }
  return copy;
}

/* ------------------------------------------------------------------ */
/* 记录类型                                                            */
/* ------------------------------------------------------------------ */

/** 单模型用量条目。TODO(接线): 其余字段（costUSD 等）经索引签名透传 */
export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  [key: string]: unknown;
}

/** #g 汇总的 token 字段名 */
export type TokenUsageField =
  | "inputTokens"
  | "outputTokens"
  | "cacheReadInputTokens"
  | "cacheCreationInputTokens"
  | "webSearchRequests";

/** w2 形状：四类 token 计数（无 webSearchRequests） */
export interface TokenCountSnapshot {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

/** w2 → ZERO_TOKEN_SNAPSHOT：全零 token 快照（Roe 模块初始化赋值的等价顶层常量；只读使用，从不原地修改） */
const ZERO_TOKEN_SNAPSHOT: TokenCountSnapshot = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
};

/** restore() 的入参（字段名与原实现逐字一致） */
export interface CostTrackerResume {
  totalCostUSD: number;
  totalAPIDuration: number;
  totalAPIDurationWithoutRetries: number;
  totalToolDuration: number;
  totalLinesAdded: number;
  totalLinesRemoved: number;
  lastDuration?: number;
  startTime?: number;
  modelUsage?: Record<string, ModelUsage>;
  hasUnknownModelCost?: boolean;
}

/** snapshot()/restoreSnapshot() 的载荷（字段名与原实现逐字一致） */
export interface CostTrackerSnapshot {
  ownerSessionId: string | null;
  totalCostUSD: number;
  totalAPIDuration: number;
  totalAPIDurationWithoutRetries: number;
  totalToolDuration: number;
  startTime: number;
  sessionLogicalStartTime: number | undefined;
  totalLinesAdded: number;
  totalLinesRemoved: number;
  restoredCostUSD: number;
  restoredTokens: TokenCountSnapshot;
  hasUnknownModelCost: boolean;
  safetyStops: number;
  modelUsage: Record<string, ModelUsage>;
}

/** runSaver 调用的保存回调。TODO(接线): 载荷形状由会话层定义 */
export type CostSaverFn = (payload: unknown) => void;

/** runTranscriptRecorder 调用的转录回调。TODO(接线): 两参载荷形状由会话层定义 */
export type TranscriptRecorderFn = (arg0: unknown, arg1: unknown) => void;

/* ------------------------------------------------------------------ */
/* C2 → CostTracker（1626-1880）                                       */
/* ------------------------------------------------------------------ */

/** C2 → CostTracker：总成本、各模型 usage、token 分类合计、API/工具耗时、增删行数、safety stop 与 resume */
export class CostTracker {
  #totalCostUSD = 0;
  #totalApiDurationMs = 0;
  #totalApiDurationWithoutRetriesMs = 0;
  #totalToolDurationMs = 0;
  #startWallTimeMs = Date.now();
  #logicalStartTimeMs: number | undefined = undefined;
  #totalLinesAdded = 0;
  #totalLinesRemoved = 0;
  #restoredCostUSD = 0;
  #restoredTokens: TokenCountSnapshot = ZERO_TOKEN_SNAPSHOT;
  #sideQueryCostUSD = 0;
  #spentTokens: TokenCountSnapshot = ZERO_TOKEN_SNAPSHOT;
  #hasUnknownModelCost = false;
  #safetyStops = 0;
  #modelUsage: Record<string, ModelUsage> = nullProtoAssign<Record<string, ModelUsage>>();
  #usageSinceLastResult: Record<string, ModelUsage> | undefined = undefined;
  #costSaver: CostSaverFn | null = null;
  #transcriptRecorder: TranscriptRecorderFn | null = null;
  #ownerSessionId: string | null = null;

  spendRecorded = createSpendSignal();

  totalCostUSD(): number {
    return this.#totalCostUSD;
  }

  restoredCostUSD(): number {
    return this.#restoredCostUSD;
  }

  restoredTokens(): TokenCountSnapshot {
    return this.#restoredTokens;
  }

  sideQueryCostUSD(): number {
    return this.#sideQueryCostUSD;
  }

  totalAPIDuration(): number {
    return this.#totalApiDurationMs;
  }

  totalAPIDurationWithoutRetries(): number {
    return this.#totalApiDurationWithoutRetriesMs;
  }

  totalToolDuration(): number {
    return this.#totalToolDurationMs;
  }

  totalDuration(): number {
    return Math.max(0, Date.now() - this.#startWallTimeMs);
  }

  sessionStartTime(): number {
    return this.#logicalStartTimeMs ?? this.#startWallTimeMs;
  }

  totalLinesAdded(): number {
    return this.#totalLinesAdded;
  }

  totalLinesRemoved(): number {
    return this.#totalLinesRemoved;
  }

  hasUnknownModelCost(): boolean {
    return this.#hasUnknownModelCost;
  }

  safetyStops(): number {
    return this.#safetyStops;
  }

  modelUsage(): Record<string, ModelUsage> {
    return this.#modelUsage;
  }

  usageForModel(model: string): ModelUsage | undefined {
    return this.#modelUsage[model];
  }

  trackUsageSinceLastResult(): void {
    this.#usageSinceLastResult ??= nullProtoAssign<Record<string, ModelUsage>>();
  }

  usageSinceLastResult(): Record<string, ModelUsage> | undefined {
    return this.#usageSinceLastResult;
  }

  takeUsageSinceLastResult(): Record<string, ModelUsage> | undefined {
    const usage = this.#usageSinceLastResult;
    if (usage !== undefined) this.#usageSinceLastResult = nullProtoAssign<Record<string, ModelUsage>>();
    return usage;
  }

  totalInputTokens(): number {
    return this.#totalTokensBy("inputTokens");
  }

  totalOutputTokens(): number {
    return this.#totalTokensBy("outputTokens");
  }

  totalCacheReadInputTokens(): number {
    return this.#totalTokensBy("cacheReadInputTokens");
  }

  totalCacheCreationInputTokens(): number {
    return this.#totalTokensBy("cacheCreationInputTokens");
  }

  totalWebSearchRequests(): number {
    return this.#totalTokensBy("webSearchRequests");
  }

  /** #g → #totalTokensBy：跨模型汇总单一 token 字段 */
  #totalTokensBy(field: TokenUsageField): number {
    let total = 0;
    for (const usage of Object.values(this.#modelUsage)) total += usage[field];
    return total;
  }

  recordApiDuration(durationMs: number, withoutRetriesMs: number): void {
    this.#totalApiDurationMs += durationMs;
    this.#totalApiDurationWithoutRetriesMs += withoutRetriesMs;
  }

  spentTokens(): TokenCountSnapshot {
    return this.#spentTokens;
  }

  recordSpentTokens(tokens: TokenCountSnapshot): void {
    const previous = this.#spentTokens;
    this.#spentTokens = {
      inputTokens: previous.inputTokens + tokens.inputTokens,
      outputTokens: previous.outputTokens + tokens.outputTokens,
      cacheReadInputTokens: previous.cacheReadInputTokens + tokens.cacheReadInputTokens,
      cacheCreationInputTokens: previous.cacheCreationInputTokens + tokens.cacheCreationInputTokens,
    };
    this.spendRecorded.emit();
  }

  recordCost(costUSD: number, usage: ModelUsage, model: string): void {
    this.#modelUsage[model] = usage;
    this.#totalCostUSD += costUSD;
    this.spendRecorded.emit();
  }

  recordSideQueryCost(costUSD: number): void {
    if (Number.isFinite(costUSD) && costUSD >= 0) {
      this.#sideQueryCostUSD += costUSD;
      this.spendRecorded.emit();
    }
  }

  recordToolDuration(durationMs: number): void {
    this.#totalToolDurationMs += durationMs;
  }

  recordLinesChanged(added: number, removed: number): void {
    this.#totalLinesAdded += added;
    this.#totalLinesRemoved += removed;
  }

  markUnknownModelCost(): void {
    this.#hasUnknownModelCost = true;
  }

  recordSafetyStop(): void {
    this.#safetyStops += 1;
  }

  zeroDurationsAndCostForTests(): void {
    this.#totalApiDurationMs = 0;
    this.#totalApiDurationWithoutRetriesMs = 0;
    this.#totalCostUSD = 0;
    this.#restoredCostUSD = 0;
  }

  restartClock(): void {
    this.#startWallTimeMs = Date.now();
    this.anchorLogicalStart(undefined);
  }

  anchorLogicalStart(startTime: number | undefined): void {
    this.#logicalStartTimeMs = startTime === undefined ? undefined : Math.min(startTime, this.#startWallTimeMs);
  }

  /**
   * restore(summary, ownerSessionId)：resume 时恢复累计值。
   * 控制流细节（与原实现逐条对应）：
   *   - 先整体赋值（含 restoredCostUSD = totalCostUSD、hasUnknownModelCost ?? false）；
   *   - modelUsage 真值时整体替换为 null 原型拷贝（否则保留现表）；
   *   - restoredTokens 由当前各 token 合计重算；
   *   - lastDuration 存在时把墙钟起点回拨 Date.now() - lastDuration；
   *   - 最后 anchorLogicalStart(startTime)。
   */
  restore(summary: CostTrackerResume, ownerSessionId: string): void {
    this.#ownerSessionId = ownerSessionId;
    this.#totalCostUSD = summary.totalCostUSD;
    this.#restoredCostUSD = summary.totalCostUSD;
    this.#totalApiDurationMs = summary.totalAPIDuration;
    this.#totalApiDurationWithoutRetriesMs = summary.totalAPIDurationWithoutRetries;
    this.#totalToolDurationMs = summary.totalToolDuration;
    this.#totalLinesAdded = summary.totalLinesAdded;
    this.#totalLinesRemoved = summary.totalLinesRemoved;
    this.#hasUnknownModelCost = summary.hasUnknownModelCost ?? false;
    if (summary.modelUsage) this.#modelUsage = nullProtoAssign(summary.modelUsage);
    this.#restoredTokens = {
      inputTokens: this.totalInputTokens(),
      outputTokens: this.totalOutputTokens(),
      cacheReadInputTokens: this.totalCacheReadInputTokens(),
      cacheCreationInputTokens: this.totalCacheCreationInputTokens(),
    };
    if (summary.lastDuration !== undefined) this.#startWallTimeMs = Date.now() - summary.lastDuration;
    this.anchorLogicalStart(summary.startTime);
  }

  registerSaver(saver: CostSaverFn): void {
    this.#costSaver = saver;
  }

  /** 未注册 saver 时回退使用另一实例的 saver（?? 语义保持原实现） */
  runSaver(payload: unknown, fallback?: CostTracker): void {
    (this.#costSaver ?? (fallback ? fallback.#costSaver : null))?.(payload);
  }

  registerTranscriptRecorder(recorder: TranscriptRecorderFn): void {
    this.#transcriptRecorder = recorder;
  }

  /** 未注册 recorder 时回退使用另一实例的 recorder（?? 语义保持原实现） */
  runTranscriptRecorder(arg0: unknown, arg1: unknown, fallback?: CostTracker): void {
    (this.#transcriptRecorder ?? (fallback ? fallback.#transcriptRecorder : null))?.(arg0, arg1);
  }

  snapshot(): CostTrackerSnapshot {
    return {
      ownerSessionId: this.#ownerSessionId,
      totalCostUSD: this.#totalCostUSD,
      totalAPIDuration: this.#totalApiDurationMs,
      totalAPIDurationWithoutRetries: this.#totalApiDurationWithoutRetriesMs,
      totalToolDuration: this.#totalToolDurationMs,
      startTime: this.#startWallTimeMs,
      sessionLogicalStartTime: this.#logicalStartTimeMs,
      totalLinesAdded: this.#totalLinesAdded,
      totalLinesRemoved: this.#totalLinesRemoved,
      restoredCostUSD: this.#restoredCostUSD,
      restoredTokens: this.#restoredTokens,
      hasUnknownModelCost: this.#hasUnknownModelCost,
      safetyStops: this.#safetyStops,
      modelUsage: copyModelUsage(this.#modelUsage),
    };
  }

  restoreSnapshot(snapshot: CostTrackerSnapshot): void {
    this.#ownerSessionId = snapshot.ownerSessionId;
    this.#totalCostUSD = snapshot.totalCostUSD;
    this.#totalApiDurationMs = snapshot.totalAPIDuration;
    this.#totalApiDurationWithoutRetriesMs = snapshot.totalAPIDurationWithoutRetries;
    this.#totalToolDurationMs = snapshot.totalToolDuration;
    this.#startWallTimeMs = snapshot.startTime;
    this.#logicalStartTimeMs = snapshot.sessionLogicalStartTime;
    this.#totalLinesAdded = snapshot.totalLinesAdded;
    this.#totalLinesRemoved = snapshot.totalLinesRemoved;
    this.#restoredCostUSD = snapshot.restoredCostUSD;
    this.#restoredTokens = snapshot.restoredTokens;
    this.#hasUnknownModelCost = snapshot.hasUnknownModelCost;
    this.#safetyStops = snapshot.safetyStops;
    this.#modelUsage = copyModelUsage(snapshot.modelUsage);
  }

  claim(sessionId: string): void {
    this.#ownerSessionId ??= sessionId;
  }

  scopeTo(sessionId: string): void {
    this.#ownerSessionId = sessionId;
  }

  ownerSessionId(): string | null {
    return this.#ownerSessionId;
  }

  belongsTo(sessionId: string): boolean {
    return this.#ownerSessionId === sessionId;
  }

  reset(ownerSessionId: string): void {
    this.#ownerSessionId = ownerSessionId;
    this.#totalCostUSD = 0;
    this.#restoredCostUSD = 0;
    this.#restoredTokens = ZERO_TOKEN_SNAPSHOT;
    this.#totalApiDurationMs = 0;
    this.#totalApiDurationWithoutRetriesMs = 0;
    this.#totalToolDurationMs = 0;
    this.#startWallTimeMs = Date.now();
    this.anchorLogicalStart(undefined);
    this.#totalLinesAdded = 0;
    this.#totalLinesRemoved = 0;
    this.#hasUnknownModelCost = false;
    this.#safetyStops = 0;
    this.#modelUsage = nullProtoAssign<Record<string, ModelUsage>>();
  }
}
