/**
 * reviewUpsellStats —— 评审追加销售（review upsell）门槛统计
 * （原始符号: bundle.pretty.js 122377-122407 的 `qqe/Ll/Vqe/Yqe/Zqe/dQ/Xqe`）。
 *
 * 来源：vendor/bundle.pretty.js
 *   - [122377-122378]  `qqe` = ["Edit","Write"]；`Ll` = 模块级快照
 *                      {totalSessions, recentSessions, editsAccepted, editsAutoAccepted, editsDeclined}
 *   - [122379-122381]  `Vqe`：读快照（评审追加销售门槛 DJe/IJe 的数据源，
 *                      消费点 controller/channel.ts reviewUpsellStatsQualify）
 *   - [122382-122389]  `Yqe`：会话列表构建后更新 total/recent（7 天窗口 604800000）
 *   - [122390-122394]  `Zqe`：权限应答后 —— Edit/Write 的 allow 计 editsAccepted，
 *                      其余（deny/ask 等非 "allow"）计 editsDeclined
 *   - [122395]         `dQ`：本窗口内已发出、尚待确认的 Edit/Write tool_use id 集合
 *   - [122396-122407]  `Xqe`：assistant 帧 tool_use 记账 / user 帧非错误 tool_result
 *                      销账并计 editsAutoAccepted（"用户直接接受"之外的自动放行）
 *
 * 原始压缩符号 → 新命名对照表：
 *   qqe → REVIEW_UPSELL_EDIT_TOOLS          Ll → reviewUpsellStats（模块级快照）
 *   Vqe → getReviewUpsellStats              Yqe → noteSessionListStats
 *   Zqe → notePermissionDecision            dQ → pendingAutoAcceptedToolUses
 *   Xqe → noteFrameForAutoAccepted
 *
 * [还原注] 同源函数曾以"编辑指标"名义落在 src/bridge/cliFrames.ts
 * （EDIT_TOOL_NAMES/editMetrics/trackEditAutoAccepts，Vqe/Yqe/Zqe/Xqe 语义同体）。
 * 本模块为 collaborator `getReviewUpsellStats`（channelDeps.ts）的权威状态源；
 * cliBridgeManager 的三个消费点已改指本模块，避免双份可变快照。
 *
 * 消费点（bundle 原行号 → 还原后位置）：
 *   - Xqe(se) @124123 → src/bridge/cliBridgeManager.ts 帧泵（io_message 转发后）
 *   - Zqe(t, s) @124398 → src/bridge/cliBridgeManager.ts requestToolPermission
 *   - Yqe(n) @126591 → src/bridge/cliBridgeManager.ts listSessions 会话枚举收尾
 */

/** `qqe`（@122377）：计入编辑指标的两种工具名。 */
export const REVIEW_UPSELL_EDIT_TOOLS = ["Edit", "Write"];

/** `Ll` 的形状（collaborator `getReviewUpsellStats` 的返回契约，channelDeps.ts）。 */
export interface ReviewUpsellStats {
  totalSessions: number;
  recentSessions: number;
  editsAccepted: number;
  editsAutoAccepted: number;
  editsDeclined: number;
}

/** `Ll`（@122378）：模块级快照（每次更新以整体替换模拟原不可变展开）。 */
let reviewUpsellStats: ReviewUpsellStats = {
  totalSessions: 0,
  recentSessions: 0,
  editsAccepted: 0,
  editsAutoAccepted: 0,
  editsDeclined: 0,
};

/** `Vqe`（@122379-122381）：读快照。 */
export function getReviewUpsellStats(): ReviewUpsellStats {
  return reviewUpsellStats;
}

/** `Yqe`（@122382-122389）：会话列表构建后更新 total/recent（窗口 604800000ms = 7 天）。 */
export function noteSessionListStats(sessions: ReadonlyArray<{ lastModified: number }>): void {
  const now = Date.now();
  const windowMs = 604800000;
  const cutoff = now - 604800000;
  const total = sessions.length;
  const recent = sessions.filter((session) => session.lastModified >= cutoff).length;
  reviewUpsellStats = { ...reviewUpsellStats, totalSessions: total, recentSessions: recent };
}

/** `Zqe`（@122390-122394）：权限应答后的编辑指标（allow 计接受，否则计拒绝）。 */
export function notePermissionDecision(toolName: string, decision: { result: { behavior?: string } }): void {
  if (REVIEW_UPSELL_EDIT_TOOLS.includes(toolName)) {
    if (decision.result.behavior === "allow") {
      reviewUpsellStats = { ...reviewUpsellStats, editsAccepted: reviewUpsellStats.editsAccepted + 1 };
    } else {
      reviewUpsellStats = { ...reviewUpsellStats, editsDeclined: reviewUpsellStats.editsDeclined + 1 };
    }
  }
}

/** `dQ`（@122395）：本窗口内已发出、尚待 tool_result 确认的 Edit/Write tool_use id。 */
const pendingAutoAcceptedToolUses = new Set<string>();

/**
 * `Xqe`（@122396-122407）：从流帧里跟踪"用户直接接受"之外被自动放行的编辑。
 * assistant 帧的 Edit/Write tool_use 记账；user 帧的非错误 tool_result
 * 销账并计 editsAutoAccepted（原实现 `e.message.content` 为直接访问，
 * message 缺失时同样抛 TypeError —— 此处保持一致）。
 */
export function noteFrameForAutoAccepted(frame: { type?: string; message?: unknown }): void {
  // 原实现为 `e.message.content` 直接访问（message 缺失时抛 TypeError）——保持一致。
  if (frame.type === "assistant" && Array.isArray((frame.message as { content?: unknown }).content)) {
    for (const block of (frame.message as { content: unknown[] }).content) {
      const item = block as { type?: string; name?: string; id?: string };
      if (item.type === "tool_use" && REVIEW_UPSELL_EDIT_TOOLS.includes(item.name as string)) {
        pendingAutoAcceptedToolUses.add(item.id as string);
      }
    }
  }
  if (frame.type === "user" && Array.isArray((frame.message as { content?: unknown }).content)) {
    for (const block of (frame.message as { content: unknown[] }).content) {
      const item = block as { type?: string; is_error?: unknown; tool_use_id?: string };
      if (item.type === "tool_result" && !item.is_error && pendingAutoAcceptedToolUses.has(item.tool_use_id as string)) {
        reviewUpsellStats = { ...reviewUpsellStats, editsAutoAccepted: reviewUpsellStats.editsAutoAccepted + 1 };
        pendingAutoAcceptedToolUses.delete(item.tool_use_id as string);
      }
    }
  }
}
