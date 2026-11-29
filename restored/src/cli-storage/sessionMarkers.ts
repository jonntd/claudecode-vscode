/**
 * sessionMarkers.ts —— 内嵌 CLI 会话中断标记、流关闭原因与权限流失败文案
 * （存储层前半 7/7）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [78306]        rCn → FILE_HISTORY_BACKUP_RE（文件历史备份键形态）
 *   - [78307-78318]  jDe → INTERRUPTED_MARKERS（10 条中断文案，逐字）
 *   - [78319-78331]  oCn → isUserInterruptedEntry（user 消息整体/逐块前缀匹配）
 *   - [78332-78335]  iCn/sCn → STREAM_CLOSED_REASONS / streamClosedReason
 *   - [78336-78343]  Sq/aCn/lCn/JQr → 权限请求失败文案族（模板串逐字）
 *
 * 原始压缩符号 → 新命名对照：
 *   rCn  → FILE_HISTORY_BACKUP_RE
 *   jDe  → INTERRUPTED_MARKERS
 *   oCn  → isUserInterruptedEntry
 *   iCn  → STREAM_CLOSED_REASONS（["stream-closed"]）
 *   sCn  → streamClosedReason
 *   Sq   → PERMISSION_REQUEST_FAILED（"Tool permission request failed"）
 *   aCn  → PERMISSION_STREAM_CLOSED（"Tool permission stream closed before response received"）
 *   lCn  → STREAM_CLOSED（"Stream closed"）
 *   JQr  → PERMISSION_FAILURE_MESSAGES
 *          （["<Sq>: AbortError: <aCn>", "<Sq>: AbortError: <lCn>", "<Sq>"]，顺序逐字）
 *
 * 本区间符号的消费方均在存储层后半区（未完成批次），此处仅声明导出。
 * 与 transcriptRead.ts 的 kD → FILE_HISTORY_BACKUP_RE（@26963 同体）正则逐字一致。
 *
 * [还原省略] 无。
 */

/** rCn（@78306）：文件历史备份键（16/64 位 hex + @v<数字>）。 */
export const FILE_HISTORY_BACKUP_RE = /^[0-9a-f]{16}(?:[0-9a-f]{48})?@v\d+$/;

/** jDe（@78307-78318）：中断/未完成请求的前缀文案（逐字，顺序保持）。 */
export const INTERRUPTED_MARKERS: string[] = [
  "[Request interrupted by user]",
  "[Request interrupted: the session ended before this agent finished. Nobody asked it to stop.]",
  "[Agent call interrupted: the process running this conversation stopped before this agent finished, so it returned no result. Nobody asked it to stop.]",
  "[Request interrupted by user for tool use]",
  "[Tool call did not complete: the turn was ended to deliver the message that follows. Nothing refused it; re-run it if still needed.]",
  "[Tool call interrupted: the session ended before this call's result was recorded, so its outcome is unknown. Check whether it took effect before relying on it or running it again.]",
  "[Tool call result not in this copy: this session was copied from another session before that session recorded this call's result. The call may have finished there, may still be running there, or may never have run. Check whether it took effect before relying on it or running it again.]",
  "The user doesn't want to take this action right now. STOP what you are doing and wait for the user to tell you how to proceed.",
  "[Tool call skipped: the turn was stopped before this call ran, by the check whose denial is on another call in this batch. Nothing refused this call and it had no effects; re-run it if still needed.]",
  "[Tool call skipped: the turn ended to deliver the message that follows before this call ran. Nothing refused it; re-run it if still needed.]",
];

/**
 * oCn（@78319-78331）→ isUserInterruptedEntry：user 消息 content 为字符串时按前缀
 * 匹配；为数组时要求非空且每块（text 块取 text，is_error 的 tool_result 块取
 * content）均为字符串且前缀命中。
 */
export function isUserInterruptedEntry(entry: any): boolean {
  if (entry.type !== "user") return false;
  const content = entry.message?.content;
  if (typeof content === "string") return INTERRUPTED_MARKERS.some((marker) => content.startsWith(marker));
  if (!Array.isArray(content)) return false;
  return (
    content.length > 0 &&
    content.every((block: any) => {
      const text =
        block?.type === "text" ? block.text : block?.type === "tool_result" && block.is_error === true ? block.content : undefined;
      return typeof text === "string" && INTERRUPTED_MARKERS.some((marker) => text.startsWith(marker));
    })
  );
}

/** iCn（@78332）：流关闭原因白名单。 */
export const STREAM_CLOSED_REASONS: "stream-closed"[] = ["stream-closed"];

/** sCn（@78333-78335）→ streamClosedReason：精确相等匹配（字面量窄化）。 */
export function streamClosedReason(reason: string): "stream-closed" | undefined {
  return STREAM_CLOSED_REASONS.find((value) => value === reason);
}

/** Sq（@78336）：权限请求失败基准文案。 */
export const PERMISSION_REQUEST_FAILED = "Tool permission request failed";

/** aCn（@78337）：权限流在响应前关闭文案。 */
export const PERMISSION_STREAM_CLOSED = "Tool permission stream closed before response received";

/** lCn（@78338）：流关闭短文案。 */
export const STREAM_CLOSED = "Stream closed";

/** JQr（@78339-78343）：权限失败可恢复判定文案族（含基准文案本身，顺序逐字）。 */
export const PERMISSION_FAILURE_MESSAGES = [
  `${PERMISSION_REQUEST_FAILED}: AbortError: ${PERMISSION_STREAM_CLOSED}`,
  `${PERMISSION_REQUEST_FAILED}: AbortError: ${STREAM_CLOSED}`,
  PERMISSION_REQUEST_FAILED,
];
