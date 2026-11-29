/**
 * 内嵌 CLI bundle —— 工具线协议状态 a8（声明/拒绝/内联工具拒绝账本，含 wireShapeSeed）。
 *
 * 来源：vendor/bundle.pretty.js 67396-67454
 *   - 67396-67416  a8    工具线协议状态工厂（sent/rejected/declaredTools/…）
 *   - 67417-67421  R7t   应用 wireShapeSeed（先 sent 后 rejected 逐个回放，再挂 seed）
 *   - 67422-67442  O7t   解闩（复制"决策类"字段 + 回放 seed + 内联拒绝 + 拒绝 schema）
 *   - 67443-67445  P7t   记录内联工具拒绝头（先按名拒绝再落账）
 *   - 67446-67448  I7t   按名公告 → announcementsByName + nameOnlyAnnouncements 双写
 *   - 67449-67451  D7t   发送准入（已被拒绝的名字不得再入 sent）
 *   - 67452-67454  T1e   拒绝记账（从 sent 移除并加入 rejected）
 *
 * 原始压缩符号 → 新命名对照表：
 *   a8（@67396-67416）→ createToolWireState / ToolWireState（接口）
 *   R7t（@67417-67421）→ applyWireShapeSeed（模块内私有）
 *   O7t（@67422-67442）→ unlatchToolWireState
 *   P7t（@67443-67445）→ recordInlineToolsRefusalHeader（模块内私有）
 *   I7t（@67446-67448）→ recordAnnouncementsByName（模块内私有）
 *   D7t（@67449-67451）→ admitSentTool（模块内私有）
 *   T1e（@67452-67454）→ markToolRejected（模块内私有）
 *
 * 消费点：a8/O7t 由同类群 I1e（@67550-67573，./usageSignals.ts 的
 * CliConversationLatches）使用（stickyBetas()/unlatchStickyBetas()）。
 * 可观察字符串：字段名逐字保留（sent/rejected/declaredTools/noChannelTools/
 * turnDeniedTools/declaredToolsDecided/nameOnlyAnnouncements/surfacedOnWire/
 * definedByValue/inlineToolsRefusal{rejectedHeader,announcementsByName}/advisorHeld/
 * wireShapeSeed/webSearchHistoryRejected/mediaItemCap/refusedToolSchemas/
 * systemMessagesAcceptedBy/nameOnlyEntries{held,refused,reported}）。
 *
 * 依赖：无（纯数据状态机）。
 */

// ============================================================================
// a8（@67396-67416）：工具线协议状态
// ============================================================================

/** inlineToolsRefusal 子账本（内联工具拒绝）。 */
export interface InlineToolsRefusalState {
  /** 被拒绝的内联工具声明头（整段 header 文本；未拒绝为 undefined）。 */
  rejectedHeader: string | undefined;
  /** 按名拒绝的内联工具公告名集合。 */
  announcementsByName: Set<string>;
}

/** nameOnlyEntries 子账本（仅有名无体的工具条目）。 */
export interface NameOnlyEntriesState {
  held: Set<string>;
  refused: boolean;
  reported: unknown;
}

/**
 * a8 → ToolWireState：工具线协议状态（"sticky betas" 闩锁的载体）。
 * sent/rejected：已上线/已拒绝的工具名账本（拒绝优先：T1e 会把名字从 sent 撤下）；
 * wireShapeSeed：上一代完整状态快照（O7t 解闩时回放其 sent/rejected 账本并挂回）；
 * declaredTools/noChannelTools/turnDeniedTools/advisorHeld/mediaItemCap：由调用方
 * 决策后写入的透传值（本区间未观测其具体形状，按 unknown 透传）。
 */
export interface ToolWireState {
  sent: Set<string>;
  rejected: Set<string>;
  declaredTools: unknown;
  noChannelTools: unknown;
  turnDeniedTools: unknown;
  declaredToolsDecided: boolean;
  nameOnlyAnnouncements: Set<string>;
  surfacedOnWire: Set<string>;
  definedByValue: Set<string>;
  inlineToolsRefusal: InlineToolsRefusalState;
  advisorHeld: unknown;
  wireShapeSeed: ToolWireState | undefined;
  webSearchHistoryRejected: boolean;
  mediaItemCap: unknown;
  refusedToolSchemas: Map<string, unknown>;
  systemMessagesAcceptedBy: Set<string>;
  nameOnlyEntries: NameOnlyEntriesState;
}

/** a8 → createToolWireState：初始状态工厂。 */
export function createToolWireState(): ToolWireState {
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

// ============================================================================
// R7t / P7t / I7t / D7t / T1e（@67417-67454）：账本回放原语（模块内私有）
// ============================================================================

/** D7t（@67449-67451）：发送准入——已被拒绝的名字不得再入 sent。 */
function admitSentTool(state: ToolWireState, name: string): void {
  if (!state.rejected.has(name)) state.sent.add(name);
}

/** T1e（@67452-67454）：拒绝记账——从 sent 撤下并加入 rejected。 */
function markToolRejected(state: ToolWireState, name: string): void {
  state.sent.delete(name);
  state.rejected.add(name);
}

/**
 * R7t（@67417-67421）：把 wireShapeSeed（上一代状态）回放进新状态——
 * 先逐名回放 seed.sent（经 D7t 准入），再逐名回放 seed.rejected（经 T1e 拒绝），
 * 最后把 seed 对象整体挂为 wireShapeSeed。
 */
function applyWireShapeSeed(state: ToolWireState, seed: ToolWireState): void {
  for (const name of seed.sent) admitSentTool(state, name);
  for (const name of seed.rejected) markToolRejected(state, name);
  state.wireShapeSeed = seed;
}

/** P7t（@67443-67445）：记录内联工具拒绝头——先按名拒绝，再落 rejectedHeader 账。 */
function recordInlineToolsRefusalHeader(state: ToolWireState, header: string): void {
  markToolRejected(state, header);
  state.inlineToolsRefusal.rejectedHeader = header;
}

/** I7t（@67446-67448）：按名公告——同时写入 announcementsByName 与 nameOnlyAnnouncements。 */
function recordAnnouncementsByName(state: ToolWireState, names: Iterable<string>): void {
  for (const name of names) {
    state.inlineToolsRefusal.announcementsByName.add(name);
    state.nameOnlyAnnouncements.add(name);
  }
}

// ============================================================================
// O7t（@67422-67442）：解闩（复制决策字段 + 回放 seed + 拒绝账本延续）
// ============================================================================

/**
 * O7t → unlatchToolWireState：由当前状态派生"解闩"后的新状态。
 * 控制流（与源逐句对应）：
 * 1. 以 a8() 起新状态；
 * 2. 透传决策类字段：declaredTools / noChannelTools / turnDeniedTools /
 *    declaredToolsDecided / advisorHeld；
 * 3. wireShapeSeed 存在时经 R7t 回放其 sent/rejected 账本；
 * 4. 解构 inlineToolsRefusal：rejectedHeader 存在时经 P7t 落账（含按名拒绝），
 *    announcementsByName 经 I7t 双写公告名；
 * 5. 透传 webSearchHistoryRejected / mediaItemCap；
 * 6. 逐条复制 refusedToolSchemas；
 * 7. nameOnlyEntries 仅延续 refused / reported（held 不延续，保持新空集）。
 */
export function unlatchToolWireState(current: ToolWireState): ToolWireState {
  const next = createToolWireState();
  next.declaredTools = current.declaredTools;
  next.noChannelTools = current.noChannelTools;
  next.turnDeniedTools = current.turnDeniedTools;
  next.declaredToolsDecided = current.declaredToolsDecided;
  next.advisorHeld = current.advisorHeld;
  if (current.wireShapeSeed !== undefined) applyWireShapeSeed(next, current.wireShapeSeed);
  const { rejectedHeader, announcementsByName } = current.inlineToolsRefusal;
  if (rejectedHeader !== undefined) recordInlineToolsRefusalHeader(next, rejectedHeader);
  recordAnnouncementsByName(next, announcementsByName);
  next.webSearchHistoryRejected = current.webSearchHistoryRejected;
  next.mediaItemCap = current.mediaItemCap;
  for (const [name, schema] of current.refusedToolSchemas) next.refusedToolSchemas.set(name, schema);
  next.nameOnlyEntries.refused = current.nameOnlyEntries.refused;
  next.nameOnlyEntries.reported = current.nameOnlyEntries.reported;
  return next;
}
