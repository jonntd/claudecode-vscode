/**
 * taskNotification —— 扩展侧会话条目卫生层（原始符号: bundle.pretty.js 53766-53940）。
 *
 * 职责（webview 对话 UI 的 transcript 条目入队/渲染前处理）：
 *   1. task-notification origin 清洗（`SWt/jx/l6/wTe` —— 与 CLI 侧 77206-77225 的
 *      `pwn/XFe/JFe/fwn` 为 bundle 内两份独立拷贝，逻辑逐字一致，此处复用已还原实现）
 *   2. queued_command 意图解析（`CWt/xWt/ATe/TTe` —— 对应 CLI 侧 `ce/O0n/P0n/I0n/D0n`）
 *   3. attachment 字段与队列定位（`kTe/zx/u6/d6/RTe`）
 *   4. compact 元数据 UUID 抽取/重映射（`p6/OTe`）
 *   5. 用户中断标记（`CTe/xTe` —— 10 条逐字中断文案）
 *   6. 流关闭原因与权限错误文案（`EWt/dS/c6/vWt/wWt/bqr`）
 *   7. 收件箱类型判定 + 消息前缀来源标记（`Gx/QD/AWt/TWt/kWt/PTe` —— 对应 CLI 侧
 *      `t2e/L0n/N0n/M0n/U0n/F0n`）
 *
 * 命名对照：
 *   SWt→RUN_ID_PATTERN      jx→sanitizeRunId          l6→normalizeTaskNotificationOrigin
 *   wTe→resolveEntryOrigin  CTe→INTERRUPTED_MARKERS   xTe→isUserInterruptedEntry
 *   EWt→STREAM_CLOSED_REASONS                          dS→streamClosedReason
 *   c6→PERMISSION_FAILED    vWt→PERMISSION_STREAM_CLOSED  wWt→STREAM_CLOSED
 *   bqr→PERMISSION_FAILURE_MESSAGES                    CWt→forwardedIntentSchema
 *   xWt→parseForwardedIntent ATe→isQueuedWithIntent    TTe→queuedCommandToEntry
 *   kTe→attachmentField      zx→queuedSourceUuid       u6→queuedDeliveryId
 *   d6→findQueuedEntryIndex  RTe→lookupEntryBySourceUuid
 *   p6→extractPreservedUuids OTe→remapCompactMetadataUuids
 *   Gx→isInboxEntryDefault   QD→inboxKindOrUndefined   AWt→isInboxKind
 *   TWt→inboxEntryCheck      kWt→MESSAGE_PREFIX_TAGS   PTe→detectMessagePrefixTag
 *
 * 可观察字符串（10 条中断文案、权限错误三连、前缀标签）逐字一致。
 */

import { z } from "zod";
import {
  parseQueuedForwardedIntent,
  isQueuedCommandWithIntent,
  queuedCommandToEntry as queuedCommandToEntryBase,
  queuedCommandSourceUuid,
  queuedCommandDeliveryId,
  isInboxEntry as isInboxEntryBase,
  inboxKindOrUndefined as inboxKindOrUndefinedBase,
  isInboxKind,
  inboxEntryCheck as inboxEntryCheckBase,
  detectEntryOriginTag,
  sanitizeRunId,
  normalizeTaskNotificationOrigin,
  resolveEntryOrigin,
} from "../cli-storage/queuedCommandIntent";

// ---------------------------------------------------------------------------
// 转发意图 / origin 清洗（原始 CWt/xWt/ATe/TTe/l6/wTe —— 与 CLI 侧同构，转发引用）
// ---------------------------------------------------------------------------

/** `xWt`：解析 forwardedIntent（lineage.min(1) + source 收敛，z.unknown 惰性 schema） */
export const parseForwardedIntent = parseQueuedForwardedIntent;
/** `ATe`：queued_command 且带合法 forwardedIntent */
export const isQueuedWithIntent = isQueuedCommandWithIntent;
/** `jx/SWt`：runId 形状（/^[A-Za-z0-9_.:-]{1,128}$/） */
export const sanitizeTaskRunId = sanitizeRunId;
/** `l6`：task-notification origin 清洗（白名单字段 + runId 形状闸） */
export const normalizeNotificationOrigin = normalizeTaskNotificationOrigin;
/** `wTe`：origin 缺失时按 commandMode 回填 task-notification，runId 兜底 */
export const resolveOrigin = resolveEntryOrigin;

/** `TTe`：queued_command 条目 → 队列条目（带意图的不在此处理；uuid 回退 fallbackUuid） */
export function queuedCommandToEntry(
  entry: {
    type?: string;
    source_uuid?: unknown;
    prompt?: unknown;
    isMeta?: unknown;
    origin?: unknown;
    commandMode?: unknown;
    runId?: unknown;
    forwardedIntent?: unknown;
  },
  fallbackUuid: string,
): { uuid: string; content: unknown; isMeta: boolean; origin: unknown } | undefined {
  return queuedCommandToEntryBase(entry, fallbackUuid);
}

// ---------------------------------------------------------------------------
// attachment 字段与队列定位（原始 kTe/zx/u6/d6/RTe）
// ---------------------------------------------------------------------------

/** `kTe`：attachment.type==="queued_command" 上的字符串字段（Reflect.get） */
export function attachmentField(entry: unknown, field: string): string | undefined {
  const attachment = (entry as { type?: unknown; attachment?: unknown } | undefined)?.type === "attachment"
    ? (entry as { attachment: unknown }).attachment
    : undefined;
  if (typeof attachment !== "object" || attachment === null || !("type" in attachment) || (attachment as { type?: unknown }).type !== "queued_command") return undefined;
  const value = Reflect.get(attachment, field);
  return typeof value === "string" && value ? value : undefined;
}

/** `zx`：attachment 的 source_uuid */
export function queuedSourceUuid(entry: unknown): string | undefined {
  return queuedCommandSourceUuid(entry as { type?: unknown; attachment?: unknown });
}

/** `u6`：attachment 的 delivery_id */
export function queuedDeliveryId(entry: unknown): string | undefined {
  return queuedCommandDeliveryId(entry as { type?: unknown; attachment?: unknown });
}

/** `d6`：在队列条目中定位 —— 先按 uuid，再按 attachment source_uuid */
export function findQueuedEntryIndex(entries: { uuid?: unknown }[], target: string): number {
  const byUuid = entries.findIndex((entry) => entry.uuid === target);
  return byUuid !== -1 ? byUuid : entries.findIndex((entry) => queuedSourceUuid(entry) === target);
}

/** `RTe`：按条目 attachment source_uuid 查映射 */
export function lookupEntryBySourceUuid(entry: unknown, map: Map<string, unknown>): unknown | undefined {
  const sourceUuid = queuedSourceUuid(entry);
  return sourceUuid === undefined ? undefined : map.get(sourceUuid);
}

// ---------------------------------------------------------------------------
// compact 元数据 UUID（原始 p6/OTe）
// ---------------------------------------------------------------------------

/** `p6`：从 compactMetadata 抽取需保留的 uuid（preservedMessages.uuids + preservedSegment.head/tail） */
export function extractPreservedUuids(entry: { compactMetadata?: unknown }): unknown[] {
  const metadata = entry.compactMetadata;
  if (typeof metadata !== "object" || metadata === null) return [];
  const preservedMessages = "preservedMessages" in metadata ? (metadata as Record<string, unknown>).preservedMessages : undefined;
  const preservedSegment = "preservedSegment" in metadata ? (metadata as Record<string, unknown>).preservedSegment : undefined;
  return [
    ...(typeof preservedMessages === "object" && preservedMessages !== null && "uuids" in preservedMessages && Array.isArray((preservedMessages as { uuids?: unknown }).uuids)
      ? (preservedMessages as { uuids: unknown[] }).uuids
      : []),
    ...(typeof preservedSegment === "object" && preservedSegment !== null
      ? ["headUuid" in preservedSegment ? (preservedSegment as Record<string, unknown>).headUuid : undefined, "tailUuid" in preservedSegment ? (preservedSegment as Record<string, unknown>).tailUuid : undefined]
      : []),
  ];
}

/**
 * `OTe`：compact 边界 uuid 换代（old uuid → new uuid 映射）。
 * 仅作用于 type==="system" 的对象 compactMetadata；preservedMessages 换
 * anchorUuid/uuids/allUuids，preservedSegment 换 headUuid/anchorUuid/tailUuid；
 * runningTurnSends 及其余字段原样保留。
 */
export function remapCompactMetadataUuids(
  entry: { type?: unknown; compactMetadata?: unknown },
  remapping: Map<string, string>,
): { compactMetadata: Record<string, unknown> } | undefined {
  const metadata = entry.compactMetadata;
  if (entry.type !== "system" || typeof metadata !== "object" || metadata === null || Array.isArray(metadata)) return;
  const { preservedMessages, preservedSegment, runningTurnSends, ...rest } = metadata as Record<string, unknown>;
  if (preservedMessages === undefined && preservedSegment === undefined && runningTurnSends === undefined) return;
  const remapValue = (value: unknown) => (typeof value === "string" ? (remapping.get(value) ?? value) : value);
  const remapFields = (target: unknown, fields: string[]) => {
    if (typeof target !== "object" || target === null || Array.isArray(target)) return target;
    const copy = { ...(target as Record<string, unknown>) };
    for (const field of fields) {
      const value = copy[field];
      if (field in copy) copy[field] = Array.isArray(value) ? value.map(remapValue) : remapValue(value);
    }
    return copy;
  };
  return {
    compactMetadata: {
      ...rest,
      ...(preservedMessages !== undefined && { preservedMessages: remapFields(preservedMessages, ["anchorUuid", "uuids", "allUuids"]) }),
      ...(preservedSegment !== undefined && { preservedSegment: remapFields(preservedSegment, ["headUuid", "anchorUuid", "tailUuid"]) }),
    },
  };
}

// ---------------------------------------------------------------------------
// 用户中断标记（原始 CTe/xTe）—— 10 条文案逐字
// ---------------------------------------------------------------------------

/** `CTe`：中断文案前缀（助手/工具结果被这些前缀标记即视为用户中断） */
export const INTERRUPTED_MARKERS = [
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

/** `xTe`：user 条目全部内容块均以中断文案开头（string content 或 block 数组） */
export function isUserInterruptedEntry(entry: { type?: unknown; message?: { content?: unknown } }): boolean {
  if (entry.type !== "user") return false;
  const content = entry.message?.content;
  if (typeof content === "string") return INTERRUPTED_MARKERS.some((marker) => content.startsWith(marker));
  if (!Array.isArray(content)) return false;
  return (
    content.length > 0 &&
    content.every((block) => {
      const text =
        (block as { type?: unknown; text?: unknown } | null)?.type === "text"
          ? (block as { text?: unknown }).text
          : (block as { type?: unknown; is_error?: unknown; content?: unknown } | null)?.type === "tool_result" && (block as { is_error?: unknown }).is_error === true
            ? (block as { content?: unknown }).content
            : undefined;
      return typeof text === "string" && INTERRUPTED_MARKERS.some((marker) => text.startsWith(marker));
    })
  );
}

// ---------------------------------------------------------------------------
// 流关闭与权限错误（原始 EWt/dS/c6/vWt/wWt/bqr）
// ---------------------------------------------------------------------------

/** `EWt`：流关闭原因枚举 */
const STREAM_CLOSED_REASONS = ["stream-closed"] as const;
export type StreamClosedReason = (typeof STREAM_CLOSED_REASONS)[number];

/** `dS`：校验并收敛流关闭原因 */
export function streamClosedReason(value: unknown): StreamClosedReason | undefined {
  return STREAM_CLOSED_REASONS.find((reason) => reason === value);
}

/** `c6/vWt/wWt`：权限错误文案常量 */
export const PERMISSION_FAILED = "Tool permission request failed";
export const PERMISSION_STREAM_CLOSED = "Tool permission stream closed before response received";
export const STREAM_CLOSED = "Stream closed";

/** `bqr`：权限失败匹配串（AbortError 组合 + 裸文案） */
export const PERMISSION_FAILURE_MESSAGES = [
  `${PERMISSION_FAILED}: AbortError: ${PERMISSION_STREAM_CLOSED}`,
  `${PERMISSION_FAILED}: AbortError: ${STREAM_CLOSED}`,
  PERMISSION_FAILED,
];

// ---------------------------------------------------------------------------
// 收件箱判定 + 消息前缀来源标记（原始 Gx/QD/AWt/TWt/kWt/PTe）
// ---------------------------------------------------------------------------

/** `Gx`：收件箱判定（UDS inbox 默认开启） */
export function isInboxEntryDefault(entry: unknown): boolean {
  return inboxEntryCheckBase(entry, { udsInboxEnabled: true });
}

/** `QD`：kind 为 string 的条目原样返回，否则 undefined */
export function inboxKindOrUndefined<T>(entry: T): T | undefined {
  return inboxKindOrUndefinedBase(entry);
}

/** `AWt`：是否为 { kind: string } 形态 */
export function isInboxKindEntry(entry: unknown): entry is { kind: string } {
  return isInboxKind(entry);
}

/** `TWt`：channel/observer/observer-activity/slack-ping 恒真；peer 需 senderTaskId 或 UDS inbox 开启 */
export function inboxEntryCheck(entry: unknown, options: { udsInboxEnabled: boolean }): boolean {
  return inboxEntryCheckBase(entry, options);
}

/** `kWt`：消息前缀 → 来源标签 */
export const MESSAGE_PREFIX_TAGS: [string, string][] = [
  [`<command-name>`, "record"],
  [`<local-command-stdout>`, "output"],
  [`<local-command-stderr>`, "output"],
  [`<local-command-caveat>`, "caveat"],
];

/** `PTe`：检测条目最后一段文本的前缀来源标签（数组取 findLast 的 text 块） */
export function detectMessagePrefixTag(entry: { message?: { content?: unknown } }): string | undefined {
  const content = entry.message?.content;
  const text = Array.isArray(content)
    ? (content as { type?: unknown; text?: unknown }[]).findLast((block) => (block as { type?: unknown } | null)?.type === "text")?.text
    : typeof content === "string"
      ? content
      : undefined;
  if (typeof text !== "string") return;
  return MESSAGE_PREFIX_TAGS.find(([prefix]) => text.startsWith(prefix))?.[1];
}

// 兼容导出：CLI 侧同名标记检测（extension 侧引用同实现）
export { detectEntryOriginTag as detectEntryOriginTag };

// ---------------------------------------------------------------------------
// 附：forwardedIntent schema 原样声明（原始 CWt —— z.lazy(() => z.object({
//   lineage: z.string().min(1), source: z.unknown().optional() }))，
// 实际解析转发至 queuedCommandIntent.parseQueuedForwardedIntent）
// ---------------------------------------------------------------------------

/** `CWt`：惰性 forwardedIntent schema（保留原形态供描述/诊断） */
export const forwardedIntentSchema = z.lazy(() =>
  z.object({
    lineage: z.string().min(1),
    source: z.unknown().optional(),
  }),
);
