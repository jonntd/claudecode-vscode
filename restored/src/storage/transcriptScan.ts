/**
 * transcriptScan —— 扩展侧 transcript 文本扫描与条目注水（原始符号:
 * bundle.pretty.js 26087-26250(vD/CD/xD/DCe 族), 54379-54550(队列注水),
 * 54550-54645(时间戳规范), 54693-54740(固化追加), 55561-55843(tail 读/
 * hook 通知/teleport 元数据/jTe)）。
 *
 * 与 CLI 侧孪生（cli-storage/transcriptLoad）的分工：
 *   - 解析/链重建/合并（NWt/MWt/_6/Kx/MTe）→ 复用 transcriptLoad（逐字同构）
 *   - 本文件承载扩展侧独有的：原始文本字段扫描（不做整行 JSON.parse 的
 *     Jb/ICe/Fo）、entrypoint/daemon 判定（vD）、首条提示/标题（CD/xD/DCe）、
 *     队列命令注水（qx/$Wt/BWt/HWt/y6）、回复/提示分类（UWt/FWt）、
 *     时间戳单调化（S6/qWt/FTe）、尾读+最后活跃（Pg/eKt/tKt/JTe）、
 *     最后时间戳倒扫（tL）、hook 停续通知（JWt/XWt）、teleport 元数据族、
 *     固化追加（ZTe/XTe/nL/HTe）、全文件条目迭代（jTe）
 *
 * 命名对照：
 *   ICe→unescapeRawJsonString  Jb→scanRawTextField  Fo→scanHeadTailField
 *   wD→scanTailTypedField      b3→scanHeadField     Qzt→(wD 本体)
 *   vD→headTailIsSidechainOrDaemon   CD→firstPromptFromHead   xD→firstAttachmentKind
 *   DCe→titleFromMessages      gr→countMatching（cliSafeJson 同构，本地重实现）
 *   UWt→classifyReplyEntries   FWt→completedLocalCommandIndices
 *   qx→hydrateQueuedEntries    $Wt→deliveredFlagsFor  BWt→hydratedQueuedEntry
 *   HWt→isDisplayableEntry     y6→toAgentEntry        b6→pageSlice
 *   jWt→queuedAttachmentsOf    zWt→isQueuedAttachmentEntry
 *   GWt→buildConversationEntries   UTe→readTranscriptForUi
 *   WWt→lastTimestampSchema    tL→lastTimestampFromTail   FTe→hostEntriesFromTranscript
 *   S6→monotonizeTimestamps    qWt→toHostEntry
 *   ZTe→hardenedWriteAll       XTe→appendOpenFlags    nL→appendIfRegular
 *   HTe→createAndAppend        jTe→readTranscriptEntriesLoose
 *   Pg→readTailSnapshot        eKt→extendTailBackward  tKt→readTailChunk
 *   JTe→lastActivityFromTail   sL→LARGE_TAIL_BYTES    QWt→ACTIVITY_CACHE_MAX
 *   rL→lastActivityCache       JWt→trailingHookNotices  XWt→hookNoticeSchema
 *   iL→TELEPORT_MARKER         nKt→TELEPORT_LINE_CAP   zTe→isTeleportMarkerLine
 *   rKt→BRIDGE_MARKER          oKt→bridgeSessionSchema  iKt→bridgeSequenceFromTail
 *   GTe→metaAndOriginOf        sKt→teleportCountFields  WTe→hasMessagesInTeleport
 *   KTe→applyFileHistoryDelta  aKt→copyFileHistoryBackups
 *   ITe/DTe→PARSE_YIELD_INTERVAL/REBUILD_YIELD_INTERVAL（复用 transcriptLoad 常量）
 *   lKt→editToolInputToDiff（55843，供 diff 侧引用）
 *
 * 可观察字符串逐字一致；控制流忠实。
 */

import * as fsPromises from "fs/promises";
import * as fsSync from "fs";
import * as path from "path";
import { StringDecoder } from "string_decoder";
import { z } from "zod";
import {
  parseTranscriptEntries,
  rebuildMessageChain,
  mergeUndeliveredAssistantEntries,
  collectContentBlockIds,
  isToolResultUser,
  deliveryKey,
  uuidKey,
  entryKey,
  type ParsedEntry,
} from "../cli-storage/transcriptLoad";
import { detectTranscriptHasMessages, FILE_HISTORY_BACKUP_RE, SESSION_UUID_RE, HEAD_TAIL_WINDOW_BYTES, readHeadTailSnapshot } from "./transcriptRead";
import { extractUserMessageSummary, type UserSummaryState } from "./pluginPrompt";
import { openTranscriptHandle, transcriptOpenFlags } from "../state/sessionStores";
import {
  queuedCommandToEntry,
  queuedSourceUuid,
  queuedDeliveryId,
  normalizeNotificationOrigin,
  streamClosedReason,
  isInboxEntryDefault,
  inboxKindOrUndefined,
  extractPreservedUuids,
  remapCompactMetadataUuids,
  findQueuedEntryIndex,
  lookupEntryBySourceUuid,
  detectMessagePrefixTag,
  isUserInterruptedEntry as isUserInterruptedBase,
} from "../core/taskNotification";
import { normalizeNfcOnDarwin } from "../core/pathSafety";
import { getPlatformKind } from "../env/platformInfo";
import { claudeConfigDir } from "../cli-runtime/cliSpanFilters";

// ---------------------------------------------------------------------------
// 原始文本字段扫描（原始 ICe/Jb/Fo/wD(Qzt)/b3）
// ---------------------------------------------------------------------------

/** `ICe`：JSON 字符串字面量反转义（失败原样返回） */
export function unescapeRawJsonString(text: string): string {
  if (!text.includes("\\")) return text;
  try {
    return JSON.parse(`"${text}"`) as string;
  } catch {
    return text;
  }
}

/** `Jb`：在文本中扫描 `"${field}":"value"`（含 `"field": "value"`），带反斜杠跳过 */
export function scanRawTextField(text: string, field: string): string | undefined {
  const patterns = [`"${field}":"`, `"${field}": "`];
  for (const pattern of patterns) {
    const start = text.indexOf(pattern);
    if (start < 0) continue;
    let cursor = start + pattern.length;
    while (cursor < text.length) {
      if (text[cursor] === "\\") {
        cursor += 2;
        continue;
      }
      if (text[cursor] === '"') return unescapeRawJsonString(text.slice(start + pattern.length, cursor));
      cursor++;
    }
  }
  return;
}

/** `Fo`：head/tail 中同名多次出现时取**最靠后**的值（其余同 Jb） */
export function scanHeadTailField(text: string, field: string): string | undefined {
  const patterns = [`"${field}":"`, `"${field}": "`];
  let best: string | undefined;
  let bestIndex = -1;
  for (const pattern of patterns) {
    let searchFrom = 0;
    for (;;) {
      const at = text.indexOf(pattern, searchFrom);
      if (at < 0) break;
      const valueStart = at + pattern.length;
      let cursor = valueStart;
      while (cursor < text.length) {
        if (text[cursor] === "\\") {
          cursor += 2;
          continue;
        }
        if (text[cursor] === '"') {
          if (at > bestIndex) {
            best = unescapeRawJsonString(text.slice(valueStart, cursor));
            bestIndex = at;
          }
          break;
        }
        cursor++;
      }
      searchFrom = cursor + 1;
    }
  }
  return best;
}

/** `Qzt`：从尾部按行倒扫 `"${field}":`（可选 `"type":"${type}"` 同行限定） */
function scanTailTypedField(text: string, field: string, type?: string): string | undefined {
  const typeNeedle = type === undefined ? undefined : `"type":"${type}"`;
  const needle = `"${field}":`;
  let end = text.length;
  while (end > 0) {
    const lineStart = text.lastIndexOf("\n", end - 1);
    const line = text.slice(lineStart + 1, end);
    end = lineStart;
    if (line.includes(needle) && (typeNeedle === undefined || line.includes(typeNeedle))) {
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null && (type === undefined || parsed.type === type)) {
          const value = parsed[field];
          if (typeof value === "string") return value;
        }
      } catch {}
    }
    if (lineStart < 0) break;
  }
  return;
}

/** `b3`：从头部按行正扫 `"${field}":` */
function scanHeadField(text: string, field: string): string | undefined {
  const needle = `"${field}":`;
  let offset = 0;
  while (offset < text.length) {
    const newline = text.indexOf("\n", offset);
    const line = newline < 0 ? text.slice(offset) : text.slice(offset, newline);
    offset = newline < 0 ? text.length : newline + 1;
    if (line.includes(needle)) {
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null) {
          const value = parsed[field];
          if (typeof value === "string") return value;
        }
      } catch {}
    }
  }
  return;
}

/** `wD`：tail 优先的 typed 字段扫描（原 wD(text, type, field) 参数序为 type 在前，
 * 此处统一为 (field, type) 序，调用点注意传参顺序） */
export function scanTailTyped(text: string, field: string, type?: string): string | undefined {
  return scanTailTypedField(text, field, type);
}

// ---------------------------------------------------------------------------
// head/tail 判定与标题（原始 vD/CD/xD/DCe）
// ---------------------------------------------------------------------------

const SIDECHAIN_TOKENS = ['"isSidechain":true', '"isSidechain": true'];

/** `vD`：head/tail 显示跳过判定 —— entrypoint 非会话来源，或 sessionKind=daemon* */
export function headTailIsSidechainOrDaemon(head: string, tail: string): boolean {
  const entrypoint = scanRawTextField(head, "entrypoint") ?? scanHeadTailField(tail, "entrypoint");
  if (entrypoint && SDK_ENTRYPOINT_NAMES.has(entrypoint)) return true;
  const withParent = head.split("\n").find((line) => line.includes('"parentUuid":')) ?? head;
  const sessionKind = scanRawTextField(withParent, "sessionKind");
  return sessionKind === "daemon" || sessionKind === "daemon-worker";
}

/** `CD`：head 中首条真实用户提示（"stored" 模式；isMeta/isCompactSummary/tool_result 跳过） */
export function firstPromptFromHead(head: string, mode: "stored" | "shown" = "stored"): string {
  const state: UserSummaryState = { commandFallback: "" };
  let offset = 0;
  while (offset < head.length) {
    const newline = head.indexOf("\n", offset);
    const line = newline >= 0 ? head.slice(offset, newline) : head.slice(offset);
    offset = newline >= 0 ? newline + 1 : head.length;
    if (!line.includes('"type":"user"') && !line.includes('"type": "user"')) continue;
    if (line.includes('"tool_result"')) continue;
    if (line.includes('"isMeta":true') || line.includes('"isMeta": true')) continue;
    if (line.includes('"isCompactSummary":true') || line.includes('"isCompactSummary": true')) continue;
    try {
      const parsed = JSON.parse(line);
      const summary = extractUserMessageSummary(parsed, state, mode);
      if (summary !== undefined) return summary;
    } catch {
      continue;
    }
  }
  return state.commandFallback;
}

/** `xD`：head 中首个 image/document 附件的种类名（无则空串） */
export function firstAttachmentKind(head: string): string {
  let offset = 0;
  while (offset < head.length) {
    const newline = head.indexOf("\n", offset);
    const line = newline >= 0 ? head.slice(offset, newline) : head.slice(offset);
    offset = newline >= 0 ? newline + 1 : head.length;
    if (!line.includes('"type":"user"') && !line.includes('"type": "user"')) continue;
    if (line.includes('"tool_result"')) continue;
    if (line.includes('"isMeta":true') || line.includes('"isMeta": true')) continue;
    if (line.includes('"type":"image"') || line.includes('"type": "image"')) return "Image";
    if (line.includes('"type":"document"') || line.includes('"type": "document"')) return "Document";
  }
  return "";
}

/** `DCe`：从消息条目推导标题（首条用户提示） */
export function titleFromMessages(entries: ParsedEntry[], mode: "stored" | "shown" = "stored"): string {
  const state: UserSummaryState = { commandFallback: "" };
  for (const entry of entries) {
    if (!entryIncludesUserType(entry)) continue;
    try {
      const summary = extractUserMessageSummary(entry, state, mode);
      if (summary !== undefined) return summary;
    } catch {}
  }
  return state.commandFallback;
}

function entryIncludesUserType(entry: unknown): boolean {
  const serialized = safeStringifyForMatch(entry);
  return serialized.includes('"type":"user"') || serialized.includes('"type": "user"');
}

function safeStringifyForMatch(value: unknown): string {
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return "";
  }
}

/** SDK 入口名（原始 Xzt；与 transcriptRead.SDK_ENTRYPOINTS 同集合） */
const SDK_ENTRYPOINT_NAMES = new Set(["sdk-cli", "sdk-ts", "sdk-py"]);

// ---------------------------------------------------------------------------
// 固化追加（原始 ZTe/XTe/nL/HTe）
// ---------------------------------------------------------------------------

const POSIX_APPEND_NONBLOCK = process.platform === "win32" ? 0 : (fsSync.constants.O_NONBLOCK ?? 0);
const POSIX_APPEND_NOFOLLOW = process.platform === "win32" ? 0 : (fsSync.constants.O_NOFOLLOW ?? 0);

/** `ZTe`：零进度短写哨兵的整段写入（win32 用位置覆盖写） */
export async function hardenedWriteAll(handle: fsPromises.FileHandle, text: string, position: number | undefined): Promise<void> {
  let offset = position;
  const data = Buffer.from(text, "utf8");
  let written = 0;
  while (written < data.length) {
    const { bytesWritten } = await handle.write(data, written, data.length - written, offset);
    if (bytesWritten <= 0) throw Error(`hardened append: zero-progress short write with ${data.length - written} bytes remaining`);
    written += bytesWritten;
    if (offset !== undefined) offset += bytesWritten;
  }
}

/** `XTe`：追加打开标志（O_WRONLY|O_APPEND|O_NONBLOCK|O_NOFOLLOW[|O_CREAT]） */
export function appendOpenFlags(create: boolean): number {
  return fsSync.constants.O_WRONLY | fsSync.constants.O_APPEND | POSIX_APPEND_NONBLOCK | POSIX_APPEND_NOFOLLOW | (create ? fsSync.constants.O_CREAT : 0);
}

/** `nL`：追加到既有常规文件（不存在/非常规/空文件 → false） */
export async function appendIfRegular(filePath: string, text: string): Promise<boolean> {
  let handle: fsPromises.FileHandle;
  try {
    handle = await fsPromises.open(filePath, appendOpenFlags(false));
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP" || code === "ENXIO") return false;
    throw error;
  }
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return false;
    if (stat.size === 0) return false;
    await hardenedWriteAll(handle, text, process.platform === "win32" ? stat.size : undefined);
    return true;
  } finally {
    await handle.close();
  }
}

/** `HTe`：创建并追加（非常规文件抛错） */
export async function createAndAppend(filePath: string, text: string): Promise<void> {
  const handle = await fsPromises.open(filePath, appendOpenFlags(true));
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw Error(`refusing append: ${filePath} is not a regular file`);
    await hardenedWriteAll(handle, text, process.platform === "win32" ? stat.size : undefined);
  } finally {
    await handle.close();
  }
}

// ---------------------------------------------------------------------------
// 尾读与最后活跃（原始 sL/QWt/rL/Pg/eKt/tKt/JTe/tL/WWt）
// ---------------------------------------------------------------------------

/** `sL`：大尾窗口（16×64KiB = 1MiB） */
export const LARGE_TAIL_BYTES = 16 * HEAD_TAIL_WINDOW_BYTES;
const ACTIVITY_CACHE_MAX = 500;
const lastActivityCache = new Map<string, { size: number; mtime: number; lastActivity: number | undefined }>();

export interface TailSnapshot {
  tail: string;
  mtime: number;
  lastActivity?: number;
}

/** `JTe`：tail 中最后一条 user/assistant 行的时间戳（≤ mtime） */
export function lastActivityFromTail(tail: string, mtime: number): number | undefined {
  const found = lastTimestampFromTail(tail);
  if (found === undefined || found <= 0) return;
  return Math.min(found, mtime);
}

/** `tKt`：读文件末尾 min(maxBytes,size) 字节 */
async function readTailChunk(handle: fsPromises.FileHandle, size: number, maxBytes: number): Promise<Buffer> {
  const length = Math.min(maxBytes, size);
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, size - length);
  return buffer.subarray(0, bytesRead);
}

/** `eKt`：tail 无 user/assistant 时向更早回读（≤1MiB）直到找到 */
async function extendTailBackward(handle: fsPromises.FileHandle, size: number, mtime: number, tail: Buffer): Promise<number | undefined> {
  let buffer = tail;
  let remaining = size - tail.length;
  while (remaining > 0 && size - remaining < LARGE_TAIL_BYTES) {
    const step = Math.min(HEAD_TAIL_WINDOW_BYTES, remaining, LARGE_TAIL_BYTES - (size - remaining));
    const chunk = Buffer.alloc(step);
    const { bytesRead } = await handle.read(chunk, 0, step, remaining - step);
    if (bytesRead !== step) return;
    remaining -= step;
    buffer = Buffer.concat([chunk, buffer]);
    const found = lastActivityFromTail(buffer.toString("utf8"), mtime);
    if (found !== undefined) return found;
  }
  return;
}

/** `Pg`：读 tail（可选 lastActivity；mtime 截断为整秒） */
export async function readTailSnapshot(filePath: string, withActivity: boolean, maxBytes = HEAD_TAIL_WINDOW_BYTES): Promise<TailSnapshot | undefined> {
  const opened = await openTranscriptHandle(filePath);
  if (opened === "none") return;
  const handle = opened;
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return;
    const size = stat.size;
    const mtime = Math.trunc(stat.mtimeMs);
    const tailBuf = await readTailChunk(handle, size, maxBytes);
    const tail = tailBuf.toString("utf8");
    if (!withActivity) return { tail, mtime };
    let lastActivity = lastActivityFromTail(tail, mtime);
    if (lastActivity === undefined && size > tailBuf.length) {
      const cached = lastActivityCache.get(filePath);
      if (cached?.size === size && cached.mtime === mtime) lastActivity = cached.lastActivity;
      else {
        lastActivity = await extendTailBackward(handle, size, mtime, tailBuf);
        if (lastActivityCache.size >= ACTIVITY_CACHE_MAX) lastActivityCache.clear();
        lastActivityCache.set(filePath, { size, mtime, lastActivity });
      }
    }
    return { tail, mtime, lastActivity };
  } catch {
    return;
  } finally {
    await handle.close();
  }
}

/** `WWt`：最后时间戳行 schema（type user|assistant + timestamp；原为惰性 memo，语义等价直建） */
const lastTimestampSchema = z.object({
  type: z.enum(["user", "assistant"]),
  timestamp: z.string(),
});

/** `tL`：tail 倒扫最后一条含 timestamp 的 user/assistant 行 */
export function lastTimestampFromTail(tail: string): number | undefined {
  let end = tail.length;
  while (end > 0) {
    const lineStart = tail.lastIndexOf("\n", end - 1);
    const line = tail.slice(lineStart + 1, end);
    end = lineStart;
    if (line.includes('"timestamp":') && (line.includes('"type":"user"') || line.includes('"type":"assistant"'))) {
      try {
        const parsed = lastTimestampSchema.safeParse(JSON.parse(line));
        if (parsed.success) {
          const at = Date.parse(parsed.data.timestamp);
          if (!Number.isNaN(at)) return at;
        }
      } catch {}
    }
    if (lineStart < 0) break;
  }
  return;
}

// ---------------------------------------------------------------------------
// 队列命令注水（原始 UWt/FWt/qx/$Wt/BWt/HWt/y6/b6/jWt/zWt/GWt/UTe）
// ---------------------------------------------------------------------------

/** `UWt`：倒序标记每条目是否属于"回复段"（assistant/tool_result/中断文案之后） */
export function classifyReplyEntries(entries: ParsedEntry[], completedAt: Set<number>): boolean[] {
  const flags: boolean[] = [];
  let state: "reply" | "prompt" | undefined;
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]!;
    flags[index] = state === "reply";
    if (entry.type === "assistant" || isToolResultUser(entry) || streamIsUserInterrupted(entry)) state = "reply";
    else if (entry.type === "user" && !entry.isMeta && !entry.isCompactSummary && !completedAt.has(index)) state = "prompt";
  }
  return flags;
}

function streamIsUserInterrupted(entry: { type?: unknown; message?: unknown }): boolean {
  const message = entry.message as { content?: unknown } | undefined;
  return isUserInterruptedBase({ type: entry.type, message });
}

/** `FWt`：caveat 元行之后的连续命令输出区间（<command-name> → output…） */
export function completedLocalCommandIndices(entries: ParsedEntry[]): Set<number> {
  const completed = new Set<number>();
  const tagOf = (entry: ParsedEntry) => (entry.promptSource === undefined ? detectMessagePrefixTag(entry as { message?: { content?: unknown } }) : undefined);
  entries.forEach((entry, index) => {
    if (entry.type !== "user" || !entry.isMeta || tagOf(entry) !== "caveat") return;
    let sawRecord = false;
    for (let next = index + 1; next < entries.length; next++) {
      const later = entries[next]!;
      if (later.type === "assistant") break;
      if (later.type !== "user" || later.isMeta) continue;
      const tag = tagOf(later);
      if (tag === "record" && !sawRecord) sawRecord = true;
      else if (tag !== "output" || !sawRecord) break;
      completed.add(next);
    }
  });
  return completed;
}

/** `qx`：给队列 attachment 条目注水为 user 条目（并标注已完成本地命令） */
export function hydrateQueuedEntries(
  entries: ParsedEntry[],
  { keepMeta, trailingIds, delivered }: { keepMeta: boolean; trailingIds?: Set<string>; delivered?: Map<string, number> },
): ParsedEntry[] {
  const completedAt = completedLocalCommandIndices(entries);
  const replyFlags = classifyReplyEntries(entries, completedAt);
  const deliveredFlags = deliveredFlagsFor(entries, delivered);
  const knownUuids = new Set(entries.map((entry) => entry.uuid as string));
  return entries.map((entry, index) =>
    completedAt.has(index)
      ? { ...entry, isCompletedLocalCommand: true }
      : hydratedQueuedEntry(entry, deliveredFlags.get(index) ?? (replyFlags[index] || (trailingIds?.has(entry.uuid as string) ?? false)), knownUuids, keepMeta),
  );
}

/** `$Wt`：按 delivered 计数为每条 attachment 打"可注水"标记 */
function deliveredFlagsFor(entries: ParsedEntry[], delivered: Map<string, number> | undefined): Map<number, boolean> {
  const flags = new Map<number, boolean>();
  if (delivered === undefined || delivered.size === 0) return flags;
  const indicesByKey = new Map<string, number[]>();
  entries.forEach((entry, index) => {
    const deliveryId = queuedDeliveryId(entry);
    const sourceUuid = queuedSourceUuid(entry);
    const key = deliveryId !== undefined ? deliveryKey(deliveryId) : sourceUuid !== undefined ? uuidKey(sourceUuid) : undefined;
    if (key === undefined || !delivered.has(key)) return;
    const existing = indicesByKey.get(key);
    if (existing) existing.push(index);
    else indicesByKey.set(key, [index]);
  });
  for (const [key, indices] of indicesByKey) {
    if (key.startsWith("delivery:")) {
      for (const index of indices) flags.set(index, delivered.has(entryKey((entries[index] as { uuid: string }).uuid)));
      continue;
    }
    const remaining = delivered.get(key)!;
    indices.forEach((index, position) => {
      flags.set(index, position >= indices.length - remaining);
    });
  }
  return flags;
}

/** `BWt`：queued_command attachment → user 条目（意图合法、uuid 唯一才转换） */
function hydratedQueuedEntry(entry: ParsedEntry, hydrate: boolean, knownUuids: Set<string>, keepMeta: boolean): ParsedEntry {
  if (!hydrate || entry.type !== "attachment" || typeof entry.attachment !== "object" || entry.attachment === null) return entry;
  const attachment = entry.attachment as Record<string, unknown>;
  const prompt = attachment.prompt;
  const origin = inboxKindOrUndefined(attachment.origin);
  if (
    attachment.type !== "queued_command" ||
    (Boolean(attachment.isMeta) && !keepMeta && !isInboxEntryDefault(origin)) ||
    (typeof prompt !== "string" && !Array.isArray(prompt))
  ) {
    return entry;
  }
  const converted = queuedCommandToEntry(
    {
      type: "queued_command",
      prompt,
      source_uuid: typeof attachment.source_uuid === "string" ? attachment.source_uuid : undefined,
      isMeta: attachment.isMeta,
      forwardedIntent: attachment.forwardedIntent,
      commandMode: typeof attachment.commandMode === "string" ? attachment.commandMode : undefined,
      origin,
      runId: attachment.runId,
    },
    entry.uuid as string,
  );
  if (converted === undefined || (converted.uuid !== entry.uuid && knownUuids.has(converted.uuid))) return entry;
  knownUuids.add(converted.uuid);
  return {
    type: "user",
    uuid: converted.uuid,
    parentUuid: entry.parentUuid,
    sessionId: entry.sessionId,
    timestamp: entry.timestamp,
    message: { role: "user", content: converted.content },
    isMeta: converted.isMeta,
    ...(converted.origin !== undefined && { origin: converted.origin }),
    isQueuedCommand: true,
    isSidechain: entry.isSidechain,
    teamName: entry.teamName,
  } as ParsedEntry;
}

/** `HWt`：UI 可见性判定（user/assistant 恒过；system 需 includeSystemMessages；
 * isMeta 需收件箱 origin；sidechain/team 排除） */
export function isDisplayableEntry(entry: ParsedEntry, includeSystemMessages: boolean): boolean {
  const kind = entry.type;
  if (kind !== "user" && kind !== "assistant" && !(kind === "system" && includeSystemMessages)) return false;
  if (entry.isMeta && !isInboxEntryDefault((entry.origin as { kind?: string } | undefined) ?? undefined)) return false;
  if (entry.isSidechain) return false;
  if (entry.teamName) return false;
  return true;
}

/** `y6`：条目 → agent 传输形态（is_meta 合并、origin 清洗） */
export function toAgentEntry(entry: ParsedEntry, parentToolUseId: string | null, parentAgentId: string | null): Record<string, unknown> {
  const origin = entry.origin != null ? normalizeNotificationOrigin(entry.origin as never) : undefined;
  const denial = streamClosedReason(entry.toolDenialUnanswered);
  return {
    type: entry.type,
    uuid: entry.uuid,
    session_id: entry.sessionId,
    message: entry.message,
    parent_tool_use_id: parentToolUseId ?? null,
    parent_agent_id: parentAgentId ?? null,
    ...(entry.interruptedByShutdown === true && { interruptedByShutdown: true }),
    ...(denial !== undefined && { toolDenialUnanswered: denial }),
    ...(entry.isCompactSummary === true && { isCompactSummary: true }),
    ...((entry.isMeta === true || entry.isCompactSummary === true || entry.isVisibleInTranscriptOnly === true) && { is_meta: true }),
    ...(entry.isQueuedCommand === true && { isQueuedCommand: true }),
    ...(entry.isCompletedLocalCommand === true && { isCompletedLocalCommand: true }),
    timestamp: entry.timestamp,
    ...(origin && { origin }),
  };
}

export interface PageOptions {
  offset?: number;
  limit?: number;
  /** 会话目录覆盖（原 UTe 的 t.dir） */
  dir?: string;
}

/** `b6`：分页切片 */
export function pageSlice<T>(items: T[], options?: PageOptions): T[] {
  const offset = options?.offset ?? 0;
  if (options?.limit !== undefined && options.limit > 0) return items.slice(offset, offset + options.limit);
  if (offset > 0) return items.slice(offset);
  return items;
}

/** `zWt`：queued_command attachment 条目 */
function isQueuedAttachmentEntry(entry: ParsedEntry): boolean {
  const attachment = entry.attachment;
  return entry.type === "attachment" && typeof attachment === "object" && attachment !== null && "type" in attachment && (attachment as { type?: unknown }).type === "queued_command";
}

/** `jWt`：收集主链未展示的 queued attachment（父链游走 + 时间戳排序） */
export function queuedAttachmentsOf(entries: ParsedEntry[], mainline: ParsedEntry[], leaf: ParsedEntry | undefined): ParsedEntry[] {
  if (leaf === undefined) return [];
  const byParent = new Map<string, ParsedEntry[]>();
  for (const entry of entries) {
    if (entry.parentUuid && entry.type !== "user" && entry.type !== "assistant") {
      const existing = byParent.get(entry.parentUuid);
      if (existing) existing.push(entry);
      else byParent.set(entry.parentUuid, [entry]);
    }
  }
  const byTimestamp = (a: ParsedEntry, b: ParsedEntry) =>
    (a.timestamp ?? "") < (b.timestamp ?? "") ? -1 : (a.timestamp ?? "") > (b.timestamp ?? "") ? 1 : 0;
  const mainlineUuids = new Set(mainline.map((entry) => entry.uuid as string));
  const byUuid = new Map(entries.map((entry) => [entry.uuid as string, entry]));
  const coveredByMainline = new Set<string>();
  for (const entry of entries) {
    if ((entry.type === "user" || entry.type === "assistant") && !entry.isSidechain && !entry.teamName && !mainlineUuids.has(entry.uuid as string)) {
      let parent = entry.parentUuid ? byUuid.get(entry.parentUuid) : undefined;
      while (parent && !mainlineUuids.has(parent.uuid as string) && !coveredByMainline.has(parent.uuid as string)) {
        coveredByMainline.add(parent.uuid as string);
        parent = parent.parentUuid ? byUuid.get(parent.parentUuid) : undefined;
      }
    }
  }
  const queued: ParsedEntry[] = [];
  const stack = [leaf];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current !== leaf) {
      if (mainlineUuids.has(current.uuid as string)) continue;
      mainlineUuids.add(current.uuid as string);
      if (isQueuedAttachmentEntry(current) && !coveredByMainline.has(current.uuid as string)) queued.push(current);
    }
    const children = byParent.get(current.uuid as string) ?? [];
    const ordered = children.length > 1 ? [...children].sort(byTimestamp) : children;
    for (let index = ordered.length - 1; index >= 0; index--) if (!mainlineUuids.has(ordered[index]!.uuid as string)) stack.push(ordered[index]!);
  }
  return queued;
}

/** `GWt`：解析条目 → UI 会话条目（主链 + 队列注水 + 可见过滤 + 分页） */
export async function buildConversationEntries(
  entries: ParsedEntry[],
  options?: (PageOptions & { includeSystemMessages?: boolean }) | undefined,
  delivered?: Map<string, number>,
): Promise<ParsedEntry[]> {
  const found: { terminal?: ParsedEntry; leaf?: ParsedEntry } = {};
  const mainline = await rebuildMessageChain(entries, { found });
  const includeSystemMessages = options?.includeSystemMessages ?? false;
  const queued = queuedAttachmentsOf(entries, mainline, found.leaf);
  const hydrated = hydrateQueuedEntries(mainline.concat(queued), { keepMeta: false, trailingIds: new Set(queued.map((entry) => entry.uuid as string)), delivered })
    .filter((entry) => isDisplayableEntry(entry, includeSystemMessages))
    .map((entry) => toAgentEntry(entry, undefined as unknown as string | null, undefined as unknown as string | null));
  return pageSlice(hydrated as ParsedEntry[], options);
}

/** `UTe`：会话 → UI 条目（后端/文件双路读 + 解析 + 注水） */
export async function readTranscriptForUi(
  sessionId: string,
  options: (PageOptions & { includeSystemMessages?: boolean }) | undefined,
  dir: string | undefined,
  backendSource: unknown,
  projectsDirPath: string,
): Promise<ParsedEntry[]> {
  if (!SESSION_UUID_RE.test(sessionId)) return [];
  const resolved = await resolveTranscriptLocation(sessionId, options?.dir, backendSource, true, projectsDirPath);
  if (!resolved) return [];
  const buffer = await readTranscriptBuffer(resolved.filePath, resolved.fileSize, backendSource, projectsDirPath);
  if (!buffer) return [];
  const { entries, delivered } = (await parseTranscriptEntries(buffer)) ?? { entries: [], delivered: undefined };
  return buildConversationEntries(entries, options, delivered);
}

// resolveTranscriptLocation/readTranscriptBuffer 由 transcriptStore 提供（循环依赖经注入解决）
let resolveTranscriptLocationImpl:
  | ((sessionId: string, dir: string | undefined, source: unknown, hoverOn: boolean, projectsDirPath: string) => Promise<{ filePath: string; fileSize: number } | undefined>)
  | undefined;
let readTranscriptBufferImpl: ((filePath: string, size: number, source: unknown, projectsDirPath: string) => Promise<Buffer | null>) | undefined;

export function setTranscriptLocationResolver(
  impl: (sessionId: string, dir: string | undefined, source: unknown, hoverOn: boolean, projectsDirPath: string) => Promise<{ filePath: string; fileSize: number } | undefined>,
): void {
  resolveTranscriptLocationImpl = impl;
}
export function setTranscriptBufferReader(impl: (filePath: string, size: number, source: unknown, projectsDirPath: string) => Promise<Buffer | null>): void {
  readTranscriptBufferImpl = impl;
}
function resolveTranscriptLocation(sessionId: string, dir: string | undefined, source: unknown, hoverOn: boolean, projectsDirPath: string) {
  if (!resolveTranscriptLocationImpl) throw Error("transcript location resolver not wired");
  return resolveTranscriptLocationImpl(sessionId, dir, source, hoverOn, projectsDirPath);
}
function readTranscriptBuffer(filePath: string, size: number, source: unknown, projectsDirPath: string) {
  if (!readTranscriptBufferImpl) throw Error("transcript buffer reader not wired");
  return readTranscriptBufferImpl(filePath, size, source, projectsDirPath);
}

// ---------------------------------------------------------------------------
// 时间戳单调化与宿主条目（原始 FTe/S6/qWt）
// ---------------------------------------------------------------------------

const DAY_MS = 86400000;

/** `S6`：时间戳单调化 —— 无效/越界沿用前值 +1ms；从尾向前再夹紧防回退 */
export function monotonizeTimestamps<T extends { timestamp?: string | undefined }>(entries: T[], now: number): Array<T & { timestamp: string }> {
  const parsed: Array<number | undefined> = [];
  let latest: number | undefined;
  for (const entry of entries) {
    const at = typeof entry.timestamp === "string" ? Date.parse(entry.timestamp) : Number.NaN;
    const valid = Number.isFinite(at) && at > 0 && at <= now + DAY_MS ? at : undefined;
    if (valid !== undefined && (latest === undefined || valid > latest)) latest = valid;
    else if (latest !== undefined) latest += 1;
    parsed.push(latest);
  }
  const clamped = parsed.map(() => now);
  let ceiling = now;
  for (let index = parsed.length - 1; index >= 0; index--) {
    clamped[index] = Math.min(parsed[index] ?? ceiling, ceiling);
    ceiling = clamped[index]! - 1;
  }
  return entries.map((entry, index) => ({ ...entry, timestamp: new Date(clamped[index]!).toISOString() }));
}

/** `qWt`：条目 → 宿主保存形态（queuedCommandEntry 回填 attachment） */
export function toHostEntry(entry: Record<string, unknown>, source: ParsedEntry): Record<string, unknown> | null {
  const uuid = entry.uuid;
  const timestamp = typeof source.timestamp === "string" ? { timestamp: source.timestamp } : {};
  if (entry.type === "user") {
    const denial = "toolDenialUnanswered" in entry ? streamClosedReason(entry.toolDenialUnanswered) : undefined;
    return {
      type: "user",
      message: entry.message,
      uuid,
      session_id: entry.sessionId,
      parent_tool_use_id: null,
      ...timestamp,
      ...(entry.origin != null && { origin: entry.origin }),
      ...("interruptedByShutdown" in entry && entry.interruptedByShutdown === true && { interruptedByShutdown: true }),
      ...(denial !== undefined && { toolDenialUnanswered: denial }),
      ...(entry.isMeta === true && { isSynthetic: true }),
      ...("isCompactSummary" in entry && entry.isCompactSummary === true && { isCompactSummary: true }),
      ...(source.type === "attachment" && "isQueuedCommand" in entry && entry.isQueuedCommand === true && {
        isQueuedCommand: true,
        queuedCommandEntry: { uuid: source.uuid, attachment: source.attachment },
      }),
      ...("isCompletedLocalCommand" in entry && entry.isCompletedLocalCommand === true && { isCompletedLocalCommand: true }),
    };
  }
  if (entry.type === "assistant") {
    return { type: "assistant", message: entry.message, uuid, session_id: entry.sessionId, parent_tool_use_id: null, ...timestamp };
  }
  return null;
}

/** `FTe`：teleport 保存前的条目整形（去 queued 标记 → 注水 → 单调化） */
export function hostEntriesFromTranscript(entries: ParsedEntry[], now = Date.now()): Array<Record<string, unknown> & { timestamp: string }> {
  const nonSidechain = entries.filter((entry) => !entry.isSidechain);
  const hydrated = hydrateQueuedEntries(
    nonSidechain.map(({ isQueuedCommand: _q, isCompletedLocalCommand: _c, timestamp: _t, ...rest }) => ({
      ...rest,
      parentUuid: (rest as { parentUuid?: string | null }).parentUuid ?? null,
    })) as ParsedEntry[],
    { keepMeta: false },
  )
    .map((entry, index) => toHostEntry(entry as unknown as Record<string, unknown>, nonSidechain[index]!))
    .filter((entry) => entry !== null);
  return monotonizeTimestamps(hydrated as Array<Record<string, unknown> & { timestamp: string }>, now);
}

// ---------------------------------------------------------------------------
// teleport 元数据族（原始 iL/nKt/zTe/rKt/oKt/iKt/GTe/sKt/WTe/KTe/aKt）
// ---------------------------------------------------------------------------

/** `iL`：teleport 标记 needle */
export const TELEPORT_MARKER = '"teleported-from"';
const TELEPORT_LINE_CAP = 8388608;
const BRIDGE_MARKER = '"bridge-session"';

/** `zTe`：单行是否 teleport 标记（JSON + remoteSessionId） */
export function isTeleportMarkerLine(line: string): boolean {
  if (!line.includes(TELEPORT_MARKER)) return false;
  try {
    const parsed = JSON.parse(line);
    return parsed.type === "teleported-from" && parsed.remoteSessionId !== undefined;
  } catch {
    return false;
  }
}

/** `Qn.scanForTeleportMarker`：流式扫描文件是否含 teleport 标记（1MiB 块 + 跨块行缓冲） */
export async function scanForTeleportMarker(filePath: string): Promise<boolean> {
  let handle: fsPromises.FileHandle | undefined;
  try {
    handle = await fsPromises.open(filePath, "r");
    const chunk = Buffer.alloc(1048576);
    const decoder = new StringDecoder("utf8");
    let carry = "";
    let position = 0;
    for (;;) {
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, position);
      if (bytesRead === 0) return isTeleportMarkerLine(carry + decoder.end());
      position += bytesRead;
      const text = carry + decoder.write(chunk.subarray(0, bytesRead));
      if (text.includes(TELEPORT_MARKER)) {
        const lines = text.split("\n");
        carry = lines.pop() ?? "";
        if (lines.some(isTeleportMarkerLine)) return true;
      } else {
        carry = text.slice(text.lastIndexOf("\n") + 1);
      }
      if (carry.length > TELEPORT_LINE_CAP) carry = carry.slice(-TELEPORT_MARKER.length);
    }
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === "ENOENT") return false;
    throw error;
  } finally {
    await handle?.close();
  }
}

/** `rKt/oKt`：bridge-session 行 schema */
const bridgeSessionSchema = z.object({
  type: z.literal("bridge-session"),
  sessionId: z.string(),
  bridgeSessionId: z.string().optional(),
  lastSequenceNum: z.number().optional(),
});

/** `Qd`：web 会话 id 归一（cse_ → session_） */
export function normalizeWebSessionId(id: string): string {
  if (!id.startsWith("cse_")) return id;
  return "session_" + id.slice(4);
}

export interface BridgeSequence {
  webSessionId: string | undefined;
  sequenceNum: number;
}

/** `iKt`：tail 倒扫 bridge-session 行（sessionId 匹配） */
export function bridgeSequenceFromTail(tail: string, sessionId: string): BridgeSequence | undefined {
  const lines = tail.split("\n");
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index]!;
    if (!line.includes(BRIDGE_MARKER)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const parsedSchema = bridgeSessionSchema.safeParse(parsed);
    if (!parsedSchema.success || parsedSchema.data.sessionId !== sessionId) continue;
    const { bridgeSessionId, lastSequenceNum } = parsedSchema.data;
    return {
      webSessionId: typeof bridgeSessionId === "string" && bridgeSessionId !== "" ? normalizeWebSessionId(bridgeSessionId) : undefined,
      sequenceNum: typeof lastSequenceNum === "number" ? lastSequenceNum : 0,
    };
  }
  return;
}

/** `GTe`：条目的 isMeta/origin（attachment 层优先） */
export function metaAndOriginOf(entry: Record<string, unknown>): { isMeta: boolean; origin: unknown } {
  const source = entry.type === "attachment" ? ((entry.attachment ?? {}) as Record<string, unknown>) : entry;
  return {
    isMeta: "isMeta" in source && source.isMeta === true,
    origin: "origin" in source ? inboxKindOrUndefined(source.origin) : undefined,
  };
}

export interface TeleportCountFields {
  count: number;
  countSkipsMetaRows: boolean;
}

/** `sKt`：teleport 行计数三形态（shown/visible/messageCount） */
export function teleportCountFields(marker: Record<string, unknown>): TeleportCountFields | undefined {
  if (marker.shownMessageCount !== undefined) return { count: marker.shownMessageCount as number, countSkipsMetaRows: false };
  if (marker.visibleMessageCount !== undefined) return { count: marker.visibleMessageCount as number, countSkipsMetaRows: true };
  return marker.messageCount === undefined ? undefined : { count: marker.messageCount as number, countSkipsMetaRows: false };
}

/** `WTe`：teleport 行是否带消息（messageCount !== 0） */
export function hasMessagesInTeleport(marker: { messageCount?: unknown }): boolean {
  return marker.messageCount !== 0;
}

/** `KTe`：file-history-delta 并入快照表（可合成缺失基快照） */
export function applyFileHistoryDelta(
  snapshots: Map<string, Record<string, unknown>>,
  delta: { snapshotMessageId: string; trackingPath: string; backup: unknown; timestamp: number },
  options?: { synthesizeMissingBase?: boolean },
): void {
  const existing = snapshots.get(delta.snapshotMessageId);
  if (existing) {
    snapshots.set(delta.snapshotMessageId, {
      ...existing,
      snapshot: { ...(existing.snapshot as Record<string, unknown>), trackedFileBackups: { ...(existing.snapshot as { trackedFileBackups?: Record<string, unknown> }).trackedFileBackups, [delta.trackingPath]: delta.backup } },
    });
  } else if (options?.synthesizeMissingBase) {
    snapshots.set(delta.snapshotMessageId, {
      type: "file-history-snapshot",
      messageId: delta.snapshotMessageId,
      snapshot: {
        messageId: delta.snapshotMessageId,
        trackedFileBackups: { [delta.trackingPath]: delta.backup },
        timestamp: new Date(delta.timestamp),
      },
      isSnapshotUpdate: false,
    });
  }
}

/** `aKt`：fork 时把 file-history 备份硬链（退化复制）到新会话目录 */
export async function copyFileHistoryBackups(
  snapshot: { trackedFileBackups?: Record<string, { backupFileName?: string }> },
  fromSessionId: string,
  toSessionId: string,
  logger: { log: (message: string) => void; error: (message: string) => void },
  seen: Set<string>,
): Promise<void> {
  for (const backup of Object.values(snapshot.trackedFileBackups ?? {})) {
    if (!backup.backupFileName) continue;
    if (seen.has(backup.backupFileName)) continue;
    seen.add(backup.backupFileName);
    const sourcePath = fileHistoryBackupPath(backup.backupFileName, fromSessionId);
    const targetPath = fileHistoryBackupPath(backup.backupFileName, toSessionId);
    if (sourcePath === null || targetPath === null) {
      logger.error("FileHistory: Skipping invalid backup file name in transcript");
      continue;
    }
    let stat: fsSync.Stats;
    try {
      stat = await fsPromises.lstat(sourcePath);
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === "ENOENT") logger.error(`FileHistory: Backup file does not exist at ${sourcePath}`);
      else logger.error(`FileHistory: Failed to stat backup source at ${sourcePath}: ${error}`);
      continue;
    }
    if (!stat.isFile()) {
      logger.error("FileHistory: Skipping non-regular backup source during fork copy");
      continue;
    }
    await fsPromises.mkdir(path.dirname(targetPath), { recursive: true });
    try {
      await fsPromises.link(sourcePath, targetPath);
      logger.log(`FileHistory: Hard linked backup ${backup.backupFileName} from ${fromSessionId} to ${toSessionId}`);
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      if (code === "EEXIST") continue;
      if (code === "ENOENT") {
        logger.error(`FileHistory: Backup file does not exist at ${sourcePath}`);
        continue;
      }
      logger.log(`FileHistory: Hard link failed, falling back to copy for ${backup.backupFileName}`);
      try {
        await fsPromises.copyFile(sourcePath, targetPath);
        logger.log(`FileHistory: Copied backup ${backup.backupFileName} from ${fromSessionId} to ${toSessionId}`);
      } catch (copyError) {
        logger.error(`FileHistory: Failed to copy backup ${backup.backupFileName}: ${copyError}`);
      }
    }
  }
}

/** `E6`：file-history 备份路径（名字不合法 → null） */
export function fileHistoryBackupPath(backupFileName: string, sessionId: string): string | null {
  if (typeof backupFileName !== "string" || !FILE_HISTORY_BACKUP_RE.test(backupFileName)) return null;
  return path.join(claudeConfigDir(), "file-history", sessionId, backupFileName);
}

// ---------------------------------------------------------------------------
// 全文件条目迭代（原始 jTe）
// ---------------------------------------------------------------------------

/** `jTe`：整文件读 → 逐行 JSON（失败行跳过；512KiB 让出节拍） */
export async function readTranscriptEntriesLoose(filePath: string): Promise<unknown[]> {
  try {
    const text = await fsPromises.readFile(filePath, "utf8");
    if (!text.trim()) return [];
    const YIELD = 524288;
    const result: unknown[] = [];
    const total = text.length;
    let offset = 0;
    let nextYield = YIELD;
    while (offset < total) {
      if (offset >= nextYield) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        nextYield = offset + YIELD;
      }
      const newline = text.indexOf("\n", offset);
      const end = newline === -1 ? total : newline;
      const line = text.slice(offset, end);
      offset = newline + 1;
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed !== null) result.push(parsed);
      } catch {}
    }
    return result;
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// hook 停续通知（原始 XWt/JWt）
// ---------------------------------------------------------------------------

const hookNoticeSchema = z.object({
  type: z.string(),
  uuid: z.string(),
  parentUuid: z.string().nullish(),
  isMeta: z.boolean().optional(),
  isSidechain: z.boolean().optional(),
  subtype: z.string().optional(),
  content: z.unknown().optional(),
  level: z.string().optional(),
  preventContinuation: z.boolean().optional(),
  sessionId: z.string().optional(),
  timestamp: z.string().optional(),
});

export interface HookNotice {
  type: "system";
  subtype: "informational";
  uuid: string;
  session_id: string;
  content: string;
  level: string;
  timestamp?: string;
}

/** `JWt`：tail 中沿 parentUuid 链收集 preventContinuation 的 informational 系统通知 */
export function trailingHookNotices(tail: string, excludeUuid: string, sessionId: string): HookNotice[] {
  type NoticeLine = z.infer<typeof hookNoticeSchema>;
  const byParent = new Map<string, NoticeLine[]>();
  for (const line of tail.split("\n")) {
    let parsed: NoticeLine;
    try {
      const validated = hookNoticeSchema.safeParse(JSON.parse(line));
      if (!validated.success) continue;
      parsed = validated.data;
    } catch {
      continue;
    }
    if (!((parsed.type !== "user" && parsed.type !== "assistant") || (parsed.type === "user" && parsed.isMeta === true)) || parsed.isSidechain === true || !parsed.parentUuid) continue;
    const existing = byParent.get(parsed.parentUuid);
    if (existing) existing.push(parsed);
    else byParent.set(parsed.parentUuid, [parsed]);
  }
  const childrenOf = (uuid: string) =>
    [...(byParent.get(uuid) ?? [])]
      .sort((a, b) => ((a.timestamp ?? "") < (b.timestamp ?? "") ? -1 : (a.timestamp ?? "") > (b.timestamp ?? "") ? 1 : 0))
      .reverse();
  const hasUserDescendant = (uuid: string): boolean => {
    const seen = new Set<string>();
    const stack = [uuid];
    while (stack.length > 0) {
      for (const child of byParent.get(stack.pop()!) ?? []) {
        if (child.type === "user") return true;
        if (!seen.has(child.uuid)) {
          seen.add(child.uuid);
          stack.push(child.uuid);
        }
      }
    }
    return false;
  };
  const notices: HookNotice[] = [];
  const visited = new Set<string>();
  let frontier = childrenOf(excludeUuid);
  while (frontier.length > 0) {
    const current = frontier.pop()!;
    if (visited.has(current.uuid)) continue;
    visited.add(current.uuid);
    if (
      current.type === "system" &&
      current.subtype === "informational" &&
      current.preventContinuation === true &&
      current.level !== "info" &&
      typeof current.content === "string" &&
      current.content.trim() !== "" &&
      !hasUserDescendant(current.uuid)
    ) {
      notices.push({
        type: "system",
        subtype: "informational",
        uuid: current.uuid,
        session_id: sessionId,
        content: current.content,
        level: current.level ?? "warning",
        ...(current.timestamp !== undefined && { timestamp: current.timestamp }),
      });
    }
    frontier.push(...childrenOf(current.uuid));
  }
  return notices;
}

// ---------------------------------------------------------------------------
// 便捷引用（保持对照表内符号可检索；部分 re-export 供调用方）
// ---------------------------------------------------------------------------

export { parseTranscriptEntries, rebuildMessageChain, mergeUndeliveredAssistantEntries, collectContentBlockIds, isToolResultUser };
export { findQueuedEntryIndex, lookupEntryBySourceUuid, extractPreservedUuids, remapCompactMetadataUuids };
export { detectTranscriptHasMessages, readHeadTailSnapshot, HEAD_TAIL_WINDOW_BYTES, SESSION_UUID_RE };
export { normalizeNfcOnDarwin as normalizePathNfc };
void getPlatformKind;
