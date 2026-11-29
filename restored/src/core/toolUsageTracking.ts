/**
 * toolUsageTracking —— 工具名白名单正则 + 工具使用追踪器 + sticky betas / ATIS latch。
 *
 * 来源：vendor/bundle.pretty.js 1467-1616
 *   - oR  1467-1487   sticky betas 状态工厂
 *   - Znt 1488-1492   采纳 wire-shape 种子
 *   - b2  1493-1513   sticky betas 状态拷贝（unlatch 语义）
 *   - Xnt 1514-1516   记录 inline tools 头拒绝
 *   - Jnt 1517-1519   记录 name-only 工具通告
 *   - Qnt 1520-1522   标记工具已发送（被拒工具不回 sent）
 *   - xoe 1523-1525   标记工具被拒
 *   - S2  1526-1531   （未还原：spawner/pairings/mainEnsureInFlight/mainSlotBlocked，
 *                      属子代理生成/配对层状态，不属于本层三个文件的职责描述）
 *   - trt 1532-1534   工具名规范化（不可读名回退）
 *   - E2  1535-1585   工具使用追踪器
 *   - ert 1586/1588   工具名白名单正则（Aoe 模块初始化内赋值）
 *   - Aoe 1587-1589   模块初始化（ert 赋值）
 *   - v2  1590-1613   会话级 sticky betas + ATIS latch + toolsUsed 容器
 *   - Toe 1614-1616   模块初始化（依赖 Aoe）
 *
 * 原始压缩符号 → 新命名对照表：
 *   oR   → createStickyBetasState（函数）；返回类型 StickyBetasState
 *   Znt  → adoptWireShapeSeed
 *   b2   → copyStickyBetasState
 *   Xnt  → rejectInlineToolsHeader
 *   Jnt  → announceNameOnlyTools
 *   Qnt  → markToolSent（模块内私有）
 *   xoe  → markToolRejected（模块内私有）
 *   trt  → normalizeToolNameForTracking
 *   E2   → ToolUsageTracker（类；私有字段 #e/#t/#n/#i/#s → #toolNames/#generation/#truncationReported/#builtMemo/#captures）
 *   ert  → TOOL_NAME_PATTERN
 *   v2   → SessionToolState（类；私有字段 #e/#t/#n → #stickyBetas/#atisLatch/#atisWatcher）
 *   Aoe/Toe → 模块初始化（ES 模块顶层常量等价）
 *
 * 可观察字符串（逐字保留）：
 *   - 不可读工具名回退："unreadable-tools-used-before-summary"
 *   - 白名单正则字面量：/^[A-Za-z0-9_.:-]{1,256}$/
 *
 * 注入点（TODO(接线)）：
 *   - StickyBetasState 的 declaredTools / noChannelTools / turnDeniedTools / advisorHeld /
 *     mediaItemCap / refusedToolSchemas 值 / nameOnlyEntries.reported 等载荷形状由调用层
 *     （wire-shape 计算层）定义，此处以 unknown 透传。
 *   - SessionToolState 的 ATIS latch 载荷（#atisLatch）类型由调用层定义。
 */

/* ------------------------------------------------------------------ */
/* oR → StickyBetasState（1467-1487）                                  */
/* ------------------------------------------------------------------ */

/** oR 返回的 sticky betas 状态。TODO(接线): 带 TODO 注释的 unknown 字段载荷由 wire-shape 层定义 */
export interface StickyBetasState {
  /** 已在 wire 上发送过的工具名（被拒工具从 sent 移除） */
  sent: Set<string>;
  /** 已被拒的工具名 */
  rejected: Set<string>;
  /** TODO(接线): 已声明的工具集载荷 */
  declaredTools: unknown;
  /** TODO(接线): 无 channel 工具标记载荷 */
  noChannelTools: unknown;
  /** TODO(接线): 本轮被拒工具集载荷 */
  turnDeniedTools: unknown;
  declaredToolsDecided: boolean;
  /** 仅以名字通告过的工具名 */
  nameOnlyAnnouncements: Set<string>;
  /** 已在 wire 上出现过（schema 级）的工具名 */
  surfacedOnWire: Set<string>;
  /** 以值（而非仅名）定义过的工具名 */
  definedByValue: Set<string>;
  inlineToolsRefusal: {
    /** 触发拒绝的头中的工具名 */
    rejectedHeader: string | undefined;
    announcementsByName: Set<string>;
  };
  /** TODO(接线): advisor 工具被扣留的载荷 */
  advisorHeld: unknown;
  /** wire-shape 种子（指向另一个 sticky betas 状态对象，共享引用而非拷贝） */
  wireShapeSeed: StickyBetasState | undefined;
  webSearchHistoryRejected: boolean;
  /** TODO(接线): 媒体项上限（数值载荷） */
  mediaItemCap: unknown;
  /** 工具名 → 被拒 schema 载荷 */
  refusedToolSchemas: Map<string, unknown>;
  /** 已接受的 system message 来源 */
  systemMessagesAcceptedBy: Set<string>;
  nameOnlyEntries: {
    held: Set<string>;
    refused: boolean;
    /** TODO(接线): 已上报记录载荷 */
    reported: unknown;
  };
}

/** oR → createStickyBetasState */
export function createStickyBetasState(): StickyBetasState {
  return {
    sent: new Set(),
    rejected: new Set(),
    declaredTools: undefined,
    noChannelTools: undefined,
    turnDeniedTools: undefined,
    declaredToolsDecided: false,
    nameOnlyAnnouncements: new Set(),
    surfacedOnWire: new Set(),
    definedByValue: new Set(),
    inlineToolsRefusal: { rejectedHeader: undefined, announcementsByName: new Set() },
    advisorHeld: undefined,
    wireShapeSeed: undefined,
    webSearchHistoryRejected: false,
    mediaItemCap: undefined,
    refusedToolSchemas: new Map(),
    systemMessagesAcceptedBy: new Set(),
    nameOnlyEntries: { held: new Set(), refused: false, reported: undefined },
  };
}

/* ------------------------------------------------------------------ */
/* Qnt/xoe → sent/rejected 标记（1520-1525）                           */
/* ------------------------------------------------------------------ */

/** Qnt → markToolSent：未被拒过才记入 sent */
function markToolSent(target: StickyBetasState, toolName: string): void {
  if (!target.rejected.has(toolName)) target.sent.add(toolName);
}

/** xoe → markToolRejected：从 sent 移除并记入 rejected */
function markToolRejected(target: StickyBetasState, toolName: string): void {
  target.sent.delete(toolName);
  target.rejected.add(toolName);
}

/* ------------------------------------------------------------------ */
/* Znt/Xnt/Jnt（1488-1492 / 1514-1519）                                */
/* ------------------------------------------------------------------ */

/** Znt → adoptWireShapeSeed：把种子的 sent/rejected 并入目标，且目标.wireShapeSeed 共享引用种子对象 */
export function adoptWireShapeSeed(target: StickyBetasState, seed: StickyBetasState): void {
  for (const toolName of seed.sent) markToolSent(target, toolName);
  for (const toolName of seed.rejected) markToolRejected(target, toolName);
  target.wireShapeSeed = seed;
}

/** Xnt → rejectInlineToolsHeader：先按工具名记拒，再记入 inlineToolsRefusal.rejectedHeader */
export function rejectInlineToolsHeader(target: StickyBetasState, headerToolName: string): void {
  markToolRejected(target, headerToolName);
  target.inlineToolsRefusal.rejectedHeader = headerToolName;
}

/** Jnt → announceNameOnlyTools：同时记入 inlineToolsRefusal.announcementsByName 与 nameOnlyAnnouncements */
export function announceNameOnlyTools(target: StickyBetasState, names: Iterable<string>): void {
  for (const name of names) {
    target.inlineToolsRefusal.announcementsByName.add(name);
    target.nameOnlyAnnouncements.add(name);
  }
}

/* ------------------------------------------------------------------ */
/* b2 → copyStickyBetasState（1493-1513）                              */
/* ------------------------------------------------------------------ */

/**
 * b2 → copyStickyBetasState：latch 解开时的状态拷贝。
 * 注意控制流细节（与原实现逐条对应）：
 *   - declaredTools/noChannelTools/turnDeniedTools/declaredToolsDecided/advisorHeld 直接引用复制；
 *   - wireShapeSeed 经 adoptWireShapeSeed 并入（种子对象本身共享引用）；
 *   - inlineToolsRefusal.rejectedHeader 经 rejectInlineToolsHeader（附带一次 markToolRejected）；
 *   - announcementsByName 经 announceNameOnlyTools（同时并入 nameOnlyAnnouncements）；
 *   - refusedToolSchemas 逐项浅拷贝（值共享引用）；
 *   - nameOnlyEntries 只拷贝 refused/reported，held 保持新空集合；
 *   - surfacedOnWire / definedByValue / systemMessagesAcceptedBy 不拷贝（保持新空集合）。
 */
export function copyStickyBetasState(source: StickyBetasState): StickyBetasState {
  const copy = createStickyBetasState();
  copy.declaredTools = source.declaredTools;
  copy.noChannelTools = source.noChannelTools;
  copy.turnDeniedTools = source.turnDeniedTools;
  copy.declaredToolsDecided = source.declaredToolsDecided;
  copy.advisorHeld = source.advisorHeld;
  if (source.wireShapeSeed !== undefined) adoptWireShapeSeed(copy, source.wireShapeSeed);
  const { rejectedHeader, announcementsByName } = source.inlineToolsRefusal;
  if (rejectedHeader !== undefined) rejectInlineToolsHeader(copy, rejectedHeader);
  announceNameOnlyTools(copy, announcementsByName);
  copy.webSearchHistoryRejected = source.webSearchHistoryRejected;
  copy.mediaItemCap = source.mediaItemCap;
  for (const [toolName, schema] of source.refusedToolSchemas) copy.refusedToolSchemas.set(toolName, schema);
  copy.nameOnlyEntries.refused = source.nameOnlyEntries.refused;
  copy.nameOnlyEntries.reported = source.nameOnlyEntries.reported;
  return copy;
}

/* ------------------------------------------------------------------ */
/* ert/trt → 工具名白名单与规范化（1532-1534 / 1586-1589）              */
/* ------------------------------------------------------------------ */

/** ert → TOOL_NAME_PATTERN：工具名白名单正则（Aoe 模块初始化赋值的等价顶层常量） */
export const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.:-]{1,256}$/;

/** trt → normalizeToolNameForTracking：白名单外/不可读名回退为固定占位名 */
export function normalizeToolNameForTracking(name: string): string {
  return TOOL_NAME_PATTERN.test(name) ? name : "unreadable-tools-used-before-summary";
}

/* ------------------------------------------------------------------ */
/* E2 → ToolUsageTracker（1535-1585）                                  */
/* ------------------------------------------------------------------ */

/** built() 的代际缓存条目 */
interface ToolUsageBuiltMemo {
  generation: number;
  value: unknown;
}

/** E2 → ToolUsageTracker：已用工具名集合 + 代际号 + 截断只报一次 + 捕获分流 */
export class ToolUsageTracker {
  #toolNames = new Set<string>();
  #generation = 0;
  #truncationReported = false;
  #builtMemo: ToolUsageBuiltMemo | undefined;
  #captures = new Set<string[]>();

  /** 记录一批（可能含非字符串/空串的）工具名；有新增返回 true，且代际号 +1 */
  record(names: Iterable<unknown>): boolean {
    let added = false;
    for (const entry of names) {
      if (typeof entry !== "string" || entry === "") continue;
      const normalized = normalizeToolNameForTracking(entry);
      for (const capture of this.#captures) capture.push(normalized);
      if (!this.#toolNames.has(normalized)) {
        this.#toolNames.add(normalized);
        added = true;
      }
    }
    if (added) this.#generation++;
    return added;
  }

  has(name: string): boolean {
    return this.#toolNames.has(name);
  }

  names(): string[] {
    return [...this.#toolNames];
  }

  size(): number {
    return this.#toolNames.size;
  }

  generation(): number {
    return this.#generation;
  }

  /** 代际号未变时复用缓存，否则用 build(names) 重建 */
  built<T>(build: (names: string[]) => T): T {
    if (this.#builtMemo?.generation !== this.#generation) {
      this.#builtMemo = { generation: this.#generation, value: build(this.names()) };
    }
    return this.#builtMemo.value as T;
  }

  /** 截断只报一次：首次返回 true，其后返回 false */
  reportTruncationOnce(): boolean {
    if (this.#truncationReported) return false;
    this.#truncationReported = true;
    return true;
  }

  /** 注册一个新的捕获数组，后续每次 record 都会向其追加规范化后的名字 */
  captureRecords(): string[] {
    const records: string[] = [];
    this.#captures.add(records);
    return records;
  }

  endCapture(records: string[]): void {
    this.#captures.delete(records);
  }

  /** 清空后按给定名单重录 */
  replace(names: Iterable<unknown>): void {
    this.clear();
    this.record(names);
  }

  clear(): void {
    this.#toolNames.clear();
    this.#generation++;
    this.#truncationReported = false;
  }
}

/* ------------------------------------------------------------------ */
/* v2 → SessionToolState（1590-1613）                                  */
/* ------------------------------------------------------------------ */

/** v2 → SessionToolState：会话级 sticky betas 状态 + ATIS latch + 工具使用追踪器 */
export class SessionToolState {
  #stickyBetas = createStickyBetasState();
  // TODO(接线): ATIS latch 载荷类型由调用层定义
  #atisLatch: unknown = undefined;
  #atisWatcher: ((latch: unknown) => void) | undefined;

  readonly toolsUsed = new ToolUsageTracker();

  stickyBetas(): StickyBetasState {
    return this.#stickyBetas;
  }

  /** 解 latch：对当前状态做一次拷贝（copyStickyBetasState 语义），后续变更不再污染已发送快照 */
  unlatchStickyBetas(): void {
    this.#stickyBetas = copyStickyBetasState(this.#stickyBetas);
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
    this.#stickyBetas = createStickyBetasState();
    this.#atisLatch = undefined;
    this.toolsUsed.clear();
  }
}
