/**
 * 内嵌 CLI bundle —— cwd 归一化 + 工具使用记录器 P1e（含哨兵名）+ 会话线状态持有器 I1e +
 * 用量/成本统计 D1e。
 *
 * 来源：vendor/bundle.pretty.js 67455-67838
 *   - 67455-67457  OIe   darwin NFC 归一化
 *   - 67458-67461  L7t   realpath（linux 或根路径直返）
 *   - 67462-67474  R1e   安全解析 cwd（NFC + realpath，双层 try）
 *   - 67475-67483  N7t / PIe   模块加载时捕获的归一化 cwd / 原始 cwd
 *   - 67484-67488  M7t   后台会话（CLAUDE_CODE_SESSION_KIND="bg"）下隐藏 cwd
 *   - 67489-67494  O1e   会话观察者/子代理配对状态
 *   - 67495-67498  U7t / F7t   可读工具名校验 + 哨兵名
 *   - 67499-67549  P1e   工具使用记录器（generation/截断一次性上报/捕获记录）
 *   - 67550-67573  I1e   会话线状态持有器（stickyBetas/atisLatch/toolsUsed）
 *   - 67574-67583  lq / NS / IIe   零 token 快照 / null 原型赋值拷贝 / modelUsage 浅拷贝
 *   - 67584-67838  D1e   用量/成本统计（totalCostUSD/totalAPIDuration/
 *                        totalLinesAdded/spendRecorded 信号；类尾部延伸至 67838）
 *
 * 注（任务边界说明）：任务给定 usage 段为 67574-67698，但 D1e 类体实际延伸至
 * 67838（67839 起为 L1e，属下一批次）。本文件按类边界完整还原 D1e 至 67838；
 * 其中 ~67690-67838 的尾部语义与 src/core/costTracker.ts（扩展侧孪生 C2，
 * 来源 1617-1885）同族覆盖，此处按 1:1 原则独立还原 CLI 内嵌副本并在此注明。
 * 同理 cwd 归一化（67455-67488）与 src/core/cwdResolution.ts（扩展侧孪生 KB/Ent/VB，
 * 来源 205-240）同族，亦独立还原。
 *
 * 原始压缩符号 → 新命名对照表：
 *   OIe（@67455-67457）→ normalizeNfcOnDarwin
 *   L7t（@67458-67461）→ realpathForCwd（n7 = require("node:fs")，@60017）
 *   R1e（@67462-67474）→ resolveCliCwd（k1e = require("node:process")，@60018）
 *   N7t（@67475）→ INITIAL_CLI_CWD（模块加载时求值一次）
 *   PIe（@67475-67483）→ INITIAL_RAW_CWD（IIFE，模块加载时求值一次）
 *   M7t（@67484-67488）→ cwdOutsideBackgroundSession
 *   O1e（@67489-67494）→ CliSubagentPairingState（消费点 @70025：fork 分叉时沿用
 *       root.observers，否则 new O1e()）
 *   U7t（@67495）→ UNREADABLE_TOOL_NAME_PATTERN
 *   F7t（@67496-67498）→ sanitizeToolNameForRecords（不可读名 → 哨兵名）
 *   "unreadable-tools-used-before-summary"（@67497）→ UNREADABLE_TOOLS_USED_BEFORE_SUMMARY
 *   P1e（@67499-67549）→ CliToolsUsedLedger（#names/#generation/#truncationReported/
 *       #builtMemo/#captures）
 *   I1e（@67550-67573）→ CliConversationLatches（消费点 @70060：fork 分叉时沿用
 *       root.conversationLatches，否则 new I1e()；#stickyBetas/#atisLatch/#atisWatcher）
 *   lq（@67574）→ ZERO_TOKEN_SNAPSHOT
 *   NS（@67575-67578）→ nullProtoAssign（Object.create(null) + Object.assign）
 *   IIe（@67579-67583）→ copyModelUsageTable
 *   D1e（@67584-67838）→ CliCostTracker（私有字段见下方类头对照）
 *
 * 区间外消费点（注入/接线参考）：
 *   - N7t @71793 `wYt(N7t)`、R1e @71790 `wYt(e = R1e())`、M7t @72442。
 *   - spendRecorded 为 fo → createSignalHub 信号（./runtimeBasics）。
 *
 * 依赖：createSignalHub（./runtimeBasics）、createToolWireState/unlatchToolWireState/
 *       ToolWireState（./toolWireProtocol）、node:fs、node:process。
 */

import * as fs from "node:fs";
import * as processModule from "node:process";
import { createSignalHub, type CliSignalHub } from "./runtimeBasics";
import { createToolWireState, unlatchToolWireState, type ToolWireState } from "./toolWireProtocol";

// ============================================================================
// OIe / L7t / R1e（@67455-67474）：cwd 归一化原语
// ============================================================================

/** OIe → normalizeNfcOnDarwin：仅 darwin 平台做 Unicode NFC 归一化。 */
export function normalizeNfcOnDarwin(value: string): string {
  return process.platform === "darwin" ? value.normalize("NFC") : value;
}

/** L7t → realpathForCwd：linux 平台或根路径直接返回；其余做 realpathSync。 */
export function realpathForCwd(path: string): string {
  if (process.platform === "linux" || path === "/") return path;
  return fs.realpathSync(path);
}

/**
 * R1e → resolveCliCwd：安全解析当前工作目录。
 * 控制流（双层 try，与源逐句对应）：进程与 cwd/realpathSync 能力齐备时，
 * 内层以 process 模块读原始 cwd，先试 realpath + NFC，失败回退仅 NFC；
 * 外层吞掉一切异常，最终默认空串。
 */
export function resolveCliCwd(): string {
  let result = "";
  if (typeof process < "u" && typeof process.cwd === "function" && typeof fs.realpathSync === "function")
    try {
      const raw = processModule.cwd();
      try {
        result = normalizeNfcOnDarwin(realpathForCwd(raw));
      } catch {
        result = normalizeNfcOnDarwin(raw);
      }
    } catch {}
  return result;
}

// ============================================================================
// N7t / PIe / M7t（@67475-67488）：模块级 cwd 快照与后台会话遮蔽
// ============================================================================

/** N7t → INITIAL_CLI_CWD：模块加载时求值一次的归一化 cwd（消费点 @71793 wYt(N7t)）。 */
export const INITIAL_CLI_CWD: string = resolveCliCwd();

/** PIe → INITIAL_RAW_CWD：模块加载时捕获一次的原始 cwd（不可用时为 null）。 */
const INITIAL_RAW_CWD: string | null = (() => {
  if (typeof process > "u" || typeof process.cwd !== "function") return null;
  try {
    return process.cwd();
  } catch {
    return null;
  }
})();

/**
 * M7t → cwdOutsideBackgroundSession：后台会话遮蔽 cwd。
 * 原始 cwd 不可用 → null；CLAUDE_CODE_SESSION_KIND 存在且 trim 后 === "bg" → null
 * （后台会话不暴露宿主 cwd）；否则返回捕获的原始 cwd。
 */
export function cwdOutsideBackgroundSession(): string | null {
  if (INITIAL_RAW_CWD === null) return null;
  const sessionKind = process.env.CLAUDE_CODE_SESSION_KIND;
  return sessionKind !== undefined && String(sessionKind).trim() === "bg" ? null : INITIAL_RAW_CWD;
}

// ============================================================================
// O1e（@67489-67494）：会话观察者/子代理配对状态
// ============================================================================

/**
 * O1e → CliSubagentPairingState：会话观察者容器（消费点 @70025：
 * `e.kind === "fork" ? e.root.observers : new O1e()`）。
 * spawner：子代理 spawner 引用（区间外赋值，unknown 透传）；pairings：配对表；
 * mainEnsureInFlight / mainSlotBlocked：主槽位状态旗标。
 */
export class CliSubagentPairingState {
  spawner: unknown = undefined;
  pairings = new Map<unknown, unknown>();
  mainEnsureInFlight = false;
  mainSlotBlocked = false;
}

// ============================================================================
// U7t / F7t（@67495-67498）：可读工具名校验 + 哨兵名
// ============================================================================

/** U7t → UNREADABLE_TOOL_NAME_PATTERN：可记录工具名的白名单形态。 */
const UNREADABLE_TOOL_NAME_PATTERN = /^[A-Za-z0-9_.:-]{1,256}$/;

/**
 * 哨兵名（源码逐字一致，@67497）：不合形态的工具名在账本/遥测中一律以该名出现，
 * 防止把不可读内容泄入摘要。
 */
export const UNREADABLE_TOOLS_USED_BEFORE_SUMMARY = "unreadable-tools-used-before-summary";

/** F7t → sanitizeToolNameForRecords：合形态原样返回，否则替换为哨兵名。 */
function sanitizeToolNameForRecords(name: string): string {
  return UNREADABLE_TOOL_NAME_PATTERN.test(name) ? name : UNREADABLE_TOOLS_USED_BEFORE_SUMMARY;
}

// ============================================================================
// P1e（@67499-67549）：工具使用记录器
// ============================================================================

/**
 * P1e → CliToolsUsedLedger：本会话"用过的工具"记录器。
 * 私有字段对照：#e→#names（已记录名集合）、#t→#generation（世代号，集合内容变化即 +1）、
 * #n→#truncationReported（截断一次性上报旗标）、#i→#builtMemo（按世代的派生值 memo）、
 * #s→#captures（活动捕获记录数组集合，record 时同步推送清洗后的名字）。
 *
 * record()：跳过非字符串/空串名；每个可记录名先清洗（F7t）再推送全部捕获数组；
 * 集合新增才记 changed，changed 时 generation++；返回是否有新增。
 * built()：派生值按世代 memo（世代不符时以 names() 重建）。
 * reportTruncationOnce()：仅首次返回 true。
 * captureRecords()/endCapture()：登记/撤销一个实时捕获数组。
 * replace()：clear（generation++ 且重置截断旗标）后整体重录。
 */
export class CliToolsUsedLedger {
  #names = new Set<string>();
  #generation = 0;
  #truncationReported = false;
  #builtMemo: { generation: number; value: unknown } | undefined;
  #captures = new Set<string[]>();

  record(names: Iterable<unknown>): boolean {
    let changed = false;
    for (const name of names) {
      if (typeof name !== "string" || name === "") continue;
      const sanitized = sanitizeToolNameForRecords(name);
      for (const capture of this.#captures) capture.push(sanitized);
      if (!this.#names.has(sanitized)) {
        this.#names.add(sanitized);
        changed = true;
      }
    }
    if (changed) this.#generation++;
    return changed;
  }

  has(name: string): boolean {
    return this.#names.has(name);
  }

  names(): string[] {
    return [...this.#names];
  }

  size(): number {
    return this.#names.size;
  }

  generation(): number {
    return this.#generation;
  }

  built<T>(build: (names: string[]) => T): T {
    if (this.#builtMemo?.generation !== this.#generation) {
      this.#builtMemo = { generation: this.#generation, value: build(this.names()) };
    }
    return this.#builtMemo!.value as T; // memo 已在上一行保证非空（世代不符则重建）
  }

  reportTruncationOnce(): boolean {
    if (this.#truncationReported) return false;
    this.#truncationReported = true;
    return true;
  }

  captureRecords(): string[] {
    const records: string[] = [];
    this.#captures.add(records);
    return records;
  }

  endCapture(records: string[]): void {
    this.#captures.delete(records);
  }

  replace(names: Iterable<unknown>): void {
    this.clear();
    this.record(names);
  }

  clear(): void {
    this.#names.clear();
    this.#generation++;
    this.#truncationReported = false;
  }
}

// ============================================================================
// I1e（@67550-67573）：会话线状态持有器（sticky betas / atis latch / toolsUsed）
// ============================================================================

/**
 * I1e → CliConversationLatches：会话级"线协议闩锁"持有器（消费点 @70060：
 * `e.kind === "fork" ? e.root.conversationLatches : new I1e()`）。
 * 私有字段对照：#e→#stickyBetas（ToolWireState，a8 初始）、#t→#atisLatch（透传值）、
 * #n→#atisWatcher（latch 变更回调，区间外注入）。
 * stickyBetas()：返回当前线状态（调用方就地记账）；unlatchStickyBetas()：经 O7t
 * 派生解闩状态整体替换；reset()：重建线状态、清 atis latch、清 toolsUsed。
 */
export class CliConversationLatches {
  #stickyBetas: ToolWireState = createToolWireState();
  #atisLatch: unknown = undefined;
  #atisWatcher?: (latch: unknown) => void;
  toolsUsed = new CliToolsUsedLedger();

  stickyBetas(): ToolWireState {
    return this.#stickyBetas;
  }

  unlatchStickyBetas(): void {
    this.#stickyBetas = unlatchToolWireState(this.#stickyBetas);
  }

  atisLatch(): unknown {
    return this.#atisLatch;
  }

  replaceAtisLatch(latch: unknown): void {
    this.#atisLatch = latch;
    this.#atisWatcher?.(latch);
  }

  watchAtisLatch(watcher: (latch: unknown) => void): void {
    this.#atisWatcher = watcher;
  }

  reset(): void {
    this.#stickyBetas = createToolWireState();
    this.#atisLatch = undefined;
    this.toolsUsed.clear();
  }
}

// ============================================================================
// lq / NS / IIe（@67574-67583）：token 快照与 modelUsage 拷贝原语
// ============================================================================

/** 单模型用量条目（与 src/core/costTracker.ts 的 ModelUsage 同族；CLI 侧独立副本）。 */
export interface ModelUsageEntry {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  [key: string]: unknown;
}

/** modelUsage 表：模型名 → 用量条目（null 原型对象承载）。 */
export type ModelUsageTable = Record<string, ModelUsageEntry>;

/** #g 汇总的 token 字段名（含 webSearchRequests，取自 modelUsage 条目）。 */
export type TokenUsageField =
  | "inputTokens"
  | "outputTokens"
  | "cacheReadInputTokens"
  | "cacheCreationInputTokens"
  | "webSearchRequests";

/** lq 形状：四类 token 计数（无 webSearchRequests）。 */
export interface TokenCountSnapshot {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

/**
 * lq → ZERO_TOKEN_SNAPSHOT：全零 token 快照常量。
 * 注意：#restoredTokens/#spentTokens 初始即共享此对象（源码 `= lq`，不冻结）；
 * 两者均只做整体替换、从不原地修改，共享安全。
 */
const ZERO_TOKEN_SNAPSHOT: TokenCountSnapshot = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
};

/** NS → nullProtoAssign：Object.create(null) + Object.assign（无参即空表）。 */
function nullProtoAssign<T extends object>(source?: object): T {
  const target = Object.create(null) as T;
  return Object.assign(target, source);
}

/** IIe → copyModelUsageTable：modelUsage 表逐条浅拷贝到新 null 原型表。 */
function copyModelUsageTable(source: ModelUsageTable): ModelUsageTable {
  const copy = nullProtoAssign<ModelUsageTable>();
  for (const [model, usage] of Object.entries(source)) copy[model] = { ...usage };
  return copy;
}

// ============================================================================
// D1e（@67584-67838）：用量/成本统计
// ============================================================================

/** restore() 入参形状（字段名逐字保留；lastDuration/startTime/modelUsage/hasUnknownModelCost 可缺）。 */
export interface CostRestoreTotals {
  totalCostUSD: number;
  totalAPIDuration: number;
  totalAPIDurationWithoutRetries: number;
  totalToolDuration: number;
  totalLinesAdded: number;
  totalLinesRemoved: number;
  lastDuration?: number;
  startTime?: number;
  modelUsage?: ModelUsageTable;
  hasUnknownModelCost?: boolean;
}

/** snapshot() 返回形状（字段名逐字保留）。 */
export interface CliCostSnapshot {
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
  modelUsage: ModelUsageTable;
}

/** 成本保存回调（载荷形状由会话层定义，unknown 透传）。 */
export type CostSaverFn = (payload: unknown) => void;

/** 转写记录回调（参数形状由会话层定义，unknown 透传）。 */
export type TranscriptRecorderFn = (arg0: unknown, arg1: unknown) => void;

/**
 * D1e → CliCostTracker：用量/成本统计（扩展侧孪生为 src/core/costTracker.ts 的 C2，
 * 来源 1617-1885；CLI 侧独立副本，类尾 67838 为类边界，尾部 ~67690-67838 与之同族语义）。
 *
 * 私有字段对照：
 *   #e→#totalCostUSD        #t→#totalAPIDuration        #n→#totalAPIDurationWithoutRetries
 *   #i→#totalToolDuration   #s→#startWallTime           #c→#logicalStartTime
 *   #o→#totalLinesAdded     #d→#totalLinesRemoved       #u→#restoredCostUSD
 *   #l→#restoredTokens      #r→#sideQueryCostUSD        #p→#spentTokens
 *   #f→#hasUnknownModelCost #a→#safetyStops             #m→#modelUsage
 *   #b→#usageSinceLastResult #h→#costSaver              #y→#transcriptRecorder
 *   #_→#ownerSessionId      #g→#totalTokensBy（私有方法）
 *
 * 可观察字段名（逐字保留）：totalCostUSD/restoredCostUSD/restoredTokens/sideQueryCostUSD/
 * totalAPIDuration/totalAPIDurationWithoutRetries/totalToolDuration/totalDuration/
 * sessionStartTime/totalLinesAdded/totalLinesRemoved/hasUnknownModelCost/safetyStops/
 * modelUsage/usageForModel/trackUsageSinceLastResult/usageSinceLastResult/
 * takeUsageSinceLastResult/totalInputTokens/totalOutputTokens/totalCacheReadInputTokens/
 * totalCacheCreationInputTokens/totalWebSearchRequests/recordApiDuration/spentTokens/
 * recordSpentTokens/recordCost/recordSideQueryCost/recordToolDuration/recordLinesChanged/
 * markUnknownModelCost/recordSafetyStop/zeroDurationsAndCostForTests/restartClock/
 * anchorLogicalStart/restore/registerSaver/runSaver/registerTranscriptRecorder/
 * runTranscriptRecorder/snapshot/restoreSnapshot/claim/scopeTo/ownerSessionId/
 * belongsTo/reset + spendRecorded 信号。
 */
export class CliCostTracker {
  #totalCostUSD = 0;
  #totalAPIDuration = 0;
  #totalAPIDurationWithoutRetries = 0;
  #totalToolDuration = 0;
  #startWallTime = Date.now();
  #logicalStartTime: number | undefined = undefined;
  #totalLinesAdded = 0;
  #totalLinesRemoved = 0;
  #restoredCostUSD = 0;
  #restoredTokens: TokenCountSnapshot = ZERO_TOKEN_SNAPSHOT;
  #sideQueryCostUSD = 0;
  #spentTokens: TokenCountSnapshot = ZERO_TOKEN_SNAPSHOT;
  #hasUnknownModelCost = false;
  #safetyStops = 0;
  #modelUsage: ModelUsageTable = nullProtoAssign<ModelUsageTable>();
  #usageSinceLastResult: ModelUsageTable | undefined = undefined;
  #costSaver: CostSaverFn | null = null;
  #transcriptRecorder: TranscriptRecorderFn | null = null;
  #ownerSessionId: string | null = null;

  /** spendRecorded（fo → createSignalHub）：每次花费入账后发射的信号。 */
  spendRecorded: CliSignalHub = createSignalHub();

  // ---- 只读统计（@67614-67667） -------------------------------------------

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
    return this.#totalAPIDuration;
  }

  totalAPIDurationWithoutRetries(): number {
    return this.#totalAPIDurationWithoutRetries;
  }

  totalToolDuration(): number {
    return this.#totalToolDuration;
  }

  totalDuration(): number {
    return Math.max(0, Date.now() - this.#startWallTime);
  }

  sessionStartTime(): number {
    return this.#logicalStartTime ?? this.#startWallTime;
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

  modelUsage(): ModelUsageTable {
    return this.#modelUsage;
  }

  usageForModel(model: string): ModelUsageEntry | undefined {
    return this.#modelUsage[model];
  }

  // ---- 自上次结果以来的用量（@67668-67679） --------------------------------

  trackUsageSinceLastResult(): void {
    this.#usageSinceLastResult ??= nullProtoAssign<ModelUsageTable>();
  }

  usageSinceLastResult(): ModelUsageTable | undefined {
    return this.#usageSinceLastResult;
  }

  takeUsageSinceLastResult(): ModelUsageTable | undefined {
    const snapshot = this.#usageSinceLastResult;
    if (snapshot !== undefined) this.#usageSinceLastResult = nullProtoAssign<ModelUsageTable>();
    return snapshot;
  }

  // ---- 汇总 token（@67680-67700） ------------------------------------------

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

  /** #g → #totalTokensBy：对 modelUsage 全部条目按字段求和。 */
  #totalTokensBy(field: TokenUsageField): number {
    let total = 0;
    for (const entry of Object.values(this.#modelUsage)) total += entry[field];
    return total;
  }

  // ---- 记账（@67701-67741） -------------------------------------------------

  recordApiDuration(duration: number, durationWithoutRetries: number): void {
    this.#totalAPIDuration += duration;
    this.#totalAPIDurationWithoutRetries += durationWithoutRetries;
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

  recordCost(costUSD: number, usage: ModelUsageEntry, model: string): void {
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

  recordToolDuration(duration: number): void {
    this.#totalToolDuration += duration;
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
    this.#totalAPIDuration = 0;
    this.#totalAPIDurationWithoutRetries = 0;
    this.#totalCostUSD = 0;
    this.#restoredCostUSD = 0;
  }

  // ---- 时钟（@67742-67749） -------------------------------------------------

  restartClock(): void {
    this.#startWallTime = Date.now();
    this.anchorLogicalStart(undefined);
  }

  anchorLogicalStart(startTime: number | undefined): void {
    this.#logicalStartTime = startTime === undefined ? undefined : Math.min(startTime, this.#startWallTime);
  }

  // ---- 恢复（@67750-67789） -------------------------------------------------

  /**
   * restore（@67750-67789）：从会话恢复总量。
   * 控制流：先落 ownerSessionId；cost 双写（当前值 + restored 值）；恢复各时长/行数/
   * 未知模型旗标（?? false）；modelUsage 存在则整表替换（null 原型拷贝）；
   * 据全表重算 restoredTokens；lastDuration 存在则把墙钟起点回拨；最后锚定逻辑起始时间。
   */
  restore(totals: CostRestoreTotals, ownerSessionId: string): void {
    const {
      totalCostUSD,
      totalAPIDuration,
      totalAPIDurationWithoutRetries,
      totalToolDuration,
      totalLinesAdded,
      totalLinesRemoved,
      lastDuration,
      startTime,
      modelUsage,
      hasUnknownModelCost,
    } = totals;
    this.#ownerSessionId = ownerSessionId;
    this.#totalCostUSD = totalCostUSD;
    this.#restoredCostUSD = totalCostUSD;
    this.#totalAPIDuration = totalAPIDuration;
    this.#totalAPIDurationWithoutRetries = totalAPIDurationWithoutRetries;
    this.#totalToolDuration = totalToolDuration;
    this.#totalLinesAdded = totalLinesAdded;
    this.#totalLinesRemoved = totalLinesRemoved;
    this.#hasUnknownModelCost = hasUnknownModelCost ?? false;
    if (modelUsage) this.#modelUsage = nullProtoAssign<ModelUsageTable>(modelUsage);
    this.#restoredTokens = {
      inputTokens: this.totalInputTokens(),
      outputTokens: this.totalOutputTokens(),
      cacheReadInputTokens: this.totalCacheReadInputTokens(),
      cacheCreationInputTokens: this.totalCacheCreationInputTokens(),
    };
    if (lastDuration !== undefined) this.#startWallTime = Date.now() - lastDuration;
    this.anchorLogicalStart(startTime);
  }

  // ---- 保存器 / 转写记录器（@67790-67801） ----------------------------------

  registerSaver(saver: CostSaverFn): void {
    this.#costSaver = saver;
  }

  /** runSaver：优先自身 saver，否则取 fallback（另一实例）的 saver（跨实例私有访问，与源一致）。 */
  runSaver(payload: unknown, fallback: CliCostTracker | undefined): void {
    (this.#costSaver ?? (fallback ? fallback.#costSaver : null))?.(payload);
  }

  registerTranscriptRecorder(recorder: TranscriptRecorderFn): void {
    this.#transcriptRecorder = recorder;
  }

  /** runTranscriptRecorder：优先自身 recorder，否则取 fallback（另一实例）的 recorder。 */
  runTranscriptRecorder(arg0: unknown, arg1: unknown, fallback: CliCostTracker | undefined): void {
    (this.#transcriptRecorder ?? (fallback ? fallback.#transcriptRecorder : null))?.(arg0, arg1);
  }

  // ---- 快照（@67802-67823） -------------------------------------------------

  snapshot(): CliCostSnapshot {
    return {
      ownerSessionId: this.#ownerSessionId,
      totalCostUSD: this.#totalCostUSD,
      totalAPIDuration: this.#totalAPIDuration,
      totalAPIDurationWithoutRetries: this.#totalAPIDurationWithoutRetries,
      totalToolDuration: this.#totalToolDuration,
      startTime: this.#startWallTime,
      sessionLogicalStartTime: this.#logicalStartTime,
      totalLinesAdded: this.#totalLinesAdded,
      totalLinesRemoved: this.#totalLinesRemoved,
      restoredCostUSD: this.#restoredCostUSD,
      restoredTokens: this.#restoredTokens,
      hasUnknownModelCost: this.#hasUnknownModelCost,
      safetyStops: this.#safetyStops,
      modelUsage: copyModelUsageTable(this.#modelUsage),
    };
  }

  restoreSnapshot(snapshot: CliCostSnapshot): void {
    this.#ownerSessionId = snapshot.ownerSessionId;
    this.#totalCostUSD = snapshot.totalCostUSD;
    this.#totalAPIDuration = snapshot.totalAPIDuration;
    this.#totalAPIDurationWithoutRetries = snapshot.totalAPIDurationWithoutRetries;
    this.#totalToolDuration = snapshot.totalToolDuration;
    this.#startWallTime = snapshot.startTime;
    this.#logicalStartTime = snapshot.sessionLogicalStartTime;
    this.#totalLinesAdded = snapshot.totalLinesAdded;
    this.#totalLinesRemoved = snapshot.totalLinesRemoved;
    this.#restoredCostUSD = snapshot.restoredCostUSD;
    this.#restoredTokens = snapshot.restoredTokens;
    this.#hasUnknownModelCost = snapshot.hasUnknownModelCost;
    this.#safetyStops = snapshot.safetyStops;
    this.#modelUsage = copyModelUsageTable(snapshot.modelUsage);
  }

  // ---- 归属与重置（@67824-67838，类边界） ------------------------------------

  /** claim：首次归属（已归属则不动）。 */
  claim(ownerSessionId: string): void {
    this.#ownerSessionId ??= ownerSessionId;
  }

  scopeTo(ownerSessionId: string): void {
    this.#ownerSessionId = ownerSessionId;
  }

  ownerSessionId(): string | null {
    return this.#ownerSessionId;
  }

  belongsTo(ownerSessionId: string): boolean {
    return this.#ownerSessionId === ownerSessionId;
  }

  /** reset（@67834-67838）：全量归零并重新归属（restoredTokens/spentTokens 复位为共享零快照）。 */
  reset(ownerSessionId: string): void {
    this.#ownerSessionId = ownerSessionId;
    this.#totalCostUSD = 0;
    this.#restoredCostUSD = 0;
    this.#restoredTokens = ZERO_TOKEN_SNAPSHOT;
    this.#totalAPIDuration = 0;
    this.#totalAPIDurationWithoutRetries = 0;
    this.#totalToolDuration = 0;
    this.#startWallTime = Date.now();
    this.anchorLogicalStart(undefined);
    this.#totalLinesAdded = 0;
    this.#totalLinesRemoved = 0;
    this.#hasUnknownModelCost = false;
    this.#safetyStops = 0;
    this.#modelUsage = nullProtoAssign<ModelUsageTable>();
  }
}
