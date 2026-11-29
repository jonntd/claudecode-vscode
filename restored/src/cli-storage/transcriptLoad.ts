/**
 * transcriptLoad —— transcript 装载管线：precompact 读取、投递去重计数、
 * 解析、parentUuid 链重建（compact boundary 重连）与 assistant 流合并
 * （原始符号: bundle.pretty.js 83725-84095；QRn 尾部到 84081，CA 到 84095）。
 *
 * 内容：
 *   - `ZRn`  → readTranscriptForPrecompactLoad：>LOAD_PAGE_LIMIT 且未禁用 → 走
 *     readTranscriptForLoad（>5MB 跳过 compact 前内容）；v5 门开着且反解出键 → 后端读；
 *     否则整文件读；任何异常 → null
 *   - `TLe/kLe` → PARSE_YIELD_INTERVAL/REBUILD_YIELD_INTERVAL（setImmediate 让出节拍）
 *   - `U8/nY/b2e` → deliveryKey/uuidKey/entryKey 计数键
 *   - `y2e/S2e/E2e` → DedupCounters 状态机：queue-operation(remove/absorbed_mid_turn)
 *     计数、attachment 复制 uuid 记账、混合附件剔除
 *   - `XRn` → parseTranscriptEntries：逐行（\n 分割、前导 ≤32 控制字符跳过）解析
 *     user/assistant/progress/system/attachment + uuid 的条目并累计去重计数；
 *     **解析异常被吞掉（catch 记录后不重抛），返回 undefined**
 *   - `JRn` → rebuildMessageChain：compact boundary 的 preservedMessages/preservedSegment
 *     重连 parentUuid，找最近一条 user/assistant 叶子，回溯主链，交给 QRn 合并
 *   - `EN/v2e/CA` → assistantMessageId/isToolResultUser/collectContentBlockIds
 *   - `QRn` → mergeUndeliveredAssistantEntries：按 assistant message.id 归并未投递的
 *     assistant/进度条目（配对 tool_use↔tool_result、sidechain/agentId 维度隔离、
 *     顺序/时间戳排序、detached 条目需 tool_result 锚定）
 */

import * as fsPromises from "fs/promises";
import { slowOperationSpan, beginUsing, endUsing, safeJsonStringify, bareJsonParse } from "../cli-runtime/cliSafeJson";
import { MT } from "../cli-runtime/cliSystemInfo";
import { LOAD_PAGE_LIMIT, readTranscriptForLoad } from "./compactBoundaryLoad";
import { pathToTranscriptKey, sourceWithHoverGate, type CliStorageBackend } from "./keyValidation";
import { keys, queuedCommandDeliveryId, queuedCommandSourceUuid } from "./queuedCommandIntent";

// ---------------------------------------------------------------------------
// precompact 读取（原始 ZRn）
// ---------------------------------------------------------------------------

/** `ZRn`：为 precompact 装载读取 transcript（失败返回 null） */
export async function readTranscriptForPrecompactLoad(
  filePath: string,
  size: number,
  backend: CliStorageBackend | undefined,
): Promise<Buffer | null> {
  try {
    const hover = sourceWithHoverGate(pathToTranscriptKey(filePath, backend));
    if (size > LOAD_PAGE_LIMIT && !MT.CLAUDE_CODE_DISABLE_PRECOMPACT_SKIP) {
      return (await readTranscriptForLoad(filePath, size, hover)).postBoundaryBuf;
    }
    if (hover !== undefined && hover.hoverRestOn) {
      const read = await hover.source.backend.read([hover.source.key]);
      if (!read.ok) return null;
      const item = read.value.items[0];
      if (!item.found) return null;
      return Buffer.from(item.value.buffer, item.value.byteOffset, item.value.byteLength);
    }
    return await fsPromises.readFile(filePath);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 让出节拍常量（原始 TLe/kLe）
// ---------------------------------------------------------------------------

const PARSE_YIELD_INTERVAL = 524288; // TLe
const REBUILD_YIELD_INTERVAL = 8192; // kLe

// ---------------------------------------------------------------------------
// 去重计数键（原始 U8/nY/b2e）
// ---------------------------------------------------------------------------

export function deliveryKey(deliveryId: string): string {
  return `delivery:${deliveryId}`;
}
export function uuidKey(uuid: string): string {
  return `uuid:${uuid}`;
}
export function entryKey(uuid: string): string {
  return `entry:${uuid}`;
}

// ---------------------------------------------------------------------------
// 去重计数状态机（原始 y2e/S2e/E2e）
// ---------------------------------------------------------------------------

interface DedupCounters {
  counts: Map<string, number>;
  copies: Map<string, string>;
  mixed: Set<string>;
  deliveryCopies: Map<string, string[]>;
  deliveryCopyUuids: Set<string>;
}

/** `y2e`：新建计数状态 */
export function createDedupCounters(): DedupCounters {
  return {
    counts: new Map(),
    copies: new Map(),
    mixed: new Set(),
    deliveryCopies: new Map(),
    deliveryCopyUuids: new Set(),
  };
}

interface CountableEntry {
  type?: unknown;
  operation?: unknown;
  reason?: unknown;
  deliveryId?: unknown;
  commandUuid?: unknown;
  uuid?: unknown;
  attachment?: unknown;
}

/** `S2e`：单条目入账（queue-operation 移除计数 / attachment 复制记账 / 混合剔除） */
export function countEntry(entry: CountableEntry, counters: DedupCounters): void {
  if (
    entry.type === "queue-operation" &&
    entry.operation === "remove" &&
    entry.reason === "absorbed_mid_turn" &&
    (typeof entry.deliveryId === "string" || typeof entry.commandUuid === "string")
  ) {
    const key =
      typeof entry.deliveryId === "string" && entry.deliveryId !== ""
        ? deliveryKey(entry.deliveryId)
        : typeof entry.commandUuid === "string"
          ? uuidKey(entry.commandUuid)
          : undefined;
    if (key !== undefined) counters.counts.set(key, (counters.counts.get(key) ?? 0) + 1);
    return;
  }
  const deliveryId =
    typeof entry.type === "string" && typeof entry.uuid === "string"
      ? queuedCommandDeliveryId({ type: entry.type, uuid: entry.uuid, attachment: entry.attachment })
      : undefined;
  if (deliveryId !== undefined) {
    if (typeof entry.uuid === "string" && !counters.deliveryCopyUuids.has(entry.uuid)) {
      counters.deliveryCopyUuids.add(entry.uuid);
      const key = deliveryKey(deliveryId);
      const existing = counters.deliveryCopies.get(key);
      if (existing) existing.push(entry.uuid);
      else counters.deliveryCopies.set(key, [entry.uuid]);
    }
    return;
  }
  const sourceUuid =
    typeof entry.type === "string" && typeof entry.uuid === "string"
      ? queuedCommandSourceUuid({ type: entry.type, uuid: entry.uuid, attachment: entry.attachment })
      : undefined;
  if (sourceUuid === undefined) return;
  let serialized: string | undefined;
  try {
    serialized = safeJsonStringify(entry.attachment);
  } catch {
    counters.mixed.add(sourceUuid);
    return;
  }
  const previous = counters.copies.get(sourceUuid);
  if (previous === undefined) counters.copies.set(sourceUuid, serialized as string);
  else if (previous !== serialized) counters.mixed.add(sourceUuid);
}

/** `E2e`：汇总计数（剔除混合附件；被吸收的复制条目以 entry 键入账） */
export function finalizeDedupCounts(counters: DedupCounters): Map<string, number> {
  for (const uuid of counters.mixed) counters.counts.delete(uuidKey(uuid));
  for (const [key, uuids] of counters.deliveryCopies) {
    const absorbedCount = counters.counts.get(key) ?? 0;
    for (const uuid of uuids.slice(Math.max(0, uuids.length - absorbedCount))) {
      counters.counts.set(entryKey(uuid), 1);
    }
  }
  return counters.counts;
}

// ---------------------------------------------------------------------------
// 解析（原始 XRn）
// ---------------------------------------------------------------------------

const LINE_SEPARATOR = 10;

export interface ParsedEntry {
  type: string;
  uuid?: string;
  parentUuid?: string;
  message?: unknown;
  attachment?: unknown;
  isSidechain?: boolean;
  isMeta?: boolean;
  isCompactSummary?: boolean;
  teamName?: unknown;
  timestamp?: string;
  sourceToolAssistantUUID?: unknown;
  subtype?: string;
  compactMetadata?: {
    preservedMessages?: { uuids: string[]; anchorUuid: string };
    preservedSegment?: { headUuid: string; anchorUuid: string; tailUuid: string };
  };
  [key: string]: unknown;
}

export interface ParsedTranscriptEntries {
  entries: ParsedEntry[];
  delivered: Map<string, number>;
}

/** `XRn`：解析 transcript 字节流；解析异常被吞掉（不重抛），返回 undefined */
export async function parseTranscriptEntries(data: Buffer): Promise<ParsedTranscriptEntries | undefined> {
  const usingStack: Parameters<typeof beginUsing>[0] = [];
  let caughtError: unknown;
  let hasError = 0;
  try {
    const span = slowOperationSpan`parseTranscriptEntries(${data.length} bytes)`;
    beginUsing(usingStack, span, 0);
    const entries: ParsedEntry[] = [];
    const counters = createDedupCounters();
    const total = data.length;
    let offset = 0;
    let nextYield = PARSE_YIELD_INTERVAL;
    while (offset < total) {
      if (offset >= nextYield) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        nextYield = offset + PARSE_YIELD_INTERVAL;
      }
      let lineEnd = data.indexOf(LINE_SEPARATOR, offset);
      if (lineEnd === -1) lineEnd = total;
      let start = offset;
      while (start < lineEnd && data[start] <= 32) start++;
      offset = lineEnd + 1;
      if (start >= lineEnd) continue;
      const line = data.toString("utf-8", start, lineEnd);
      try {
        const parsed = bareJsonParse(line) as ParsedEntry;
        const type = parsed.type;
        if (
          (type === "user" || type === "assistant" || type === "progress" || type === "system" || type === "attachment") &&
          typeof parsed.uuid === "string"
        ) {
          entries.push(parsed);
        }
        countEntry(parsed, counters);
      } catch {
        // 单行解析失败不影响其余
      }
    }
    return { entries, delivered: finalizeDedupCounts(counters) };
  } catch (error) {
    caughtError = error;
    hasError = 1;
    return undefined;
  } finally {
    endUsing(usingStack, caughtError, hasError);
  }
}

// ---------------------------------------------------------------------------
// 链重建（原始 JRn）
// ---------------------------------------------------------------------------

/** `JRn`：compact boundary 重连 parentUuid → 主链回溯 → assistant 合并 */
export async function rebuildMessageChain(
  entries: ParsedEntry[],
  found?: { found: { terminal?: ParsedEntry; leaf?: ParsedEntry } },
): Promise<ParsedEntry[]> {
  const byUuid = new Map<string, ParsedEntry>();
  for (const entry of entries) byUuid.set(entry.uuid as string, entry);
  let progress = 0;
  for (const entry of byUuid.values()) {
    if (entry.type !== "system" || entry.subtype !== "compact_boundary") continue;
    const preservedMessages = entry.compactMetadata?.preservedMessages;
    const preservedSegment = entry.compactMetadata?.preservedSegment;
    if (preservedMessages) {
      if (preservedMessages.uuids.length === 0 || preservedMessages.uuids.some((uuid) => !byUuid.has(uuid))) continue;
      let anchor: string | undefined = preservedMessages.anchorUuid;
      for (const uuid of preservedMessages.uuids) {
        const message = byUuid.get(uuid)!;
        byUuid.set(uuid, { ...message, parentUuid: anchor });
        anchor = uuid;
      }
      const firstUuid = preservedMessages.uuids[0];
      const lastUuid = preservedMessages.uuids.at(-1);
      for (const [uuid, message] of byUuid) {
        if (++progress % REBUILD_YIELD_INTERVAL === 0) await new Promise<void>((resolve) => setImmediate(resolve));
        if (message.parentUuid === preservedMessages.anchorUuid && uuid !== firstUuid) {
          byUuid.set(uuid, { ...message, parentUuid: lastUuid });
        }
      }
    } else if (preservedSegment) {
      const head = byUuid.get(preservedSegment.headUuid);
      if (head) byUuid.set(preservedSegment.headUuid, { ...head, parentUuid: preservedSegment.anchorUuid });
      for (const [uuid, message] of byUuid) {
        if (++progress % REBUILD_YIELD_INTERVAL === 0) await new Promise<void>((resolve) => setImmediate(resolve));
        if (message.parentUuid === preservedSegment.anchorUuid && uuid !== preservedSegment.headUuid) {
          byUuid.set(uuid, { ...message, parentUuid: preservedSegment.tailUuid });
        }
      }
    }
  }
  const originalIndex = new Map<string, number>();
  for (let index = 0; index < entries.length; index++) originalIndex.set(entries[index].uuid as string, index);
  const referencedParents = new Set<string>();
  for (const entry of byUuid.values()) if (entry.parentUuid) referencedParents.add(entry.parentUuid);
  const roots = [...byUuid.values()].filter((entry) => !referencedParents.has(entry.uuid as string));
  const isMainlineCandidate = (entry: ParsedEntry): boolean =>
    !entry.isSidechain &&
    !entry.teamName &&
    entry.type !== "progress" &&
    !(entry.type === "attachment" && (entry.attachment as { type?: string } | undefined)?.type === "fork_briefing");
  const mainlineParents = new Set<string>();
  for (const entry of byUuid.values()) {
    if (entry.parentUuid && isMainlineCandidate(entry)) mainlineParents.add(entry.parentUuid);
  }
  const candidates = [...byUuid.values()]
    .filter((entry) => isMainlineCandidate(entry) && !mainlineParents.has(entry.uuid as string))
    .sort((a, b) => (originalIndex.get(b.uuid as string) ?? -1) - (originalIndex.get(a.uuid as string) ?? -1));
  const exhausted = new Set<string>();
  let leaf: ParsedEntry | undefined;
  let leafCandidate: ParsedEntry | undefined;
  for (const candidate of candidates) {
    const visited: string[] = [];
    const seen = new Set<string>();
    let current: ParsedEntry | undefined = candidate;
    while (current && !exhausted.has(current.uuid as string) && !seen.has(current.uuid as string)) {
      if (current.type === "user" || current.type === "assistant") {
        leaf = current;
        leafCandidate = candidate;
        break;
      }
      seen.add(current.uuid as string);
      visited.push(current.uuid as string);
      current = current.parentUuid ? byUuid.get(current.parentUuid) : undefined;
    }
    if (leaf) break;
    for (const uuid of visited) exhausted.add(uuid);
  }
  let chainHead: ParsedEntry | undefined = leaf;
  if (!chainHead) {
    const firstUserAssistant: ParsedEntry[] = [];
    for (const root of roots) {
      let current: ParsedEntry | undefined = root;
      const seen = new Set<string>();
      while (current) {
        if (seen.has(current.uuid as string)) break;
        seen.add(current.uuid as string);
        if (current.type === "user" || current.type === "assistant") {
          firstUserAssistant.push(current);
          break;
        }
        current = current.parentUuid ? byUuid.get(current.parentUuid) : undefined;
      }
    }
    if (firstUserAssistant.length === 0) return [];
    const nonSidechain = firstUserAssistant.filter((entry) => !entry.isSidechain && !entry.teamName && !entry.isMeta);
    const latest = (pool: ParsedEntry[]) =>
      pool.reduce((best, entry) => ((originalIndex.get(entry.uuid as string) ?? -1) > (originalIndex.get(best.uuid as string) ?? -1) ? entry : best));
    chainHead = nonSidechain.length > 0 ? latest(nonSidechain) : latest(firstUserAssistant);
  }
  const chain: ParsedEntry[] = [];
  const chainSeen = new Set<string>();
  let cursor = byUuid.get(chainHead.uuid as string);
  while (cursor) {
    if (chainSeen.has(cursor.uuid as string)) break;
    chainSeen.add(cursor.uuid as string);
    chain.push(cursor);
    cursor = cursor.parentUuid ? byUuid.get(cursor.parentUuid) : undefined;
  }
  chain.reverse();
  await new Promise<void>((resolve) => setImmediate(resolve));
  if (found?.found) {
    found.found.terminal = chainHead === leaf ? leafCandidate : undefined;
    found.found.leaf = chainHead;
  }
  return mergeUndeliveredAssistantEntries(byUuid, chain, chainSeen);
}

// ---------------------------------------------------------------------------
// assistant 流合并（原始 EN/v2e/QRn/CA）
// ---------------------------------------------------------------------------

/** `EN`：assistant 条目的 message.id */
function assistantMessageId(entry: ParsedEntry): string | undefined {
  if (entry.type !== "assistant") return undefined;
  const message = entry.message;
  if (typeof message !== "object" || message === null) return undefined;
  const id = (message as { id?: unknown }).id;
  return typeof id === "string" ? id : undefined;
}

/** `v2e`：带 tool_result 的 user 条目 */
export function isToolResultUser(entry: ParsedEntry): boolean {
  if (entry.type !== "user" || !entry.parentUuid) return false;
  const message = entry.message;
  if (typeof message !== "object" || message === null) return false;
  const content = (message as { content?: unknown }).content;
  if (!Array.isArray(content)) return false;
  return content.some(
    (block: unknown) => typeof block === "object" && block !== null && (block as { type?: unknown }).type === "tool_result",
  );
}

/** `CA`：message.content 中指定 type 块的指定 id 字段列表 */
export function collectContentBlockIds(entry: ParsedEntry, blockType: string, idField: string): string[] {
  const message = entry.message;
  if (typeof message !== "object" || message === null) return [];
  const content = (message as { content?: unknown }).content;
  if (!Array.isArray(content)) return [];
  const ids: string[] = [];
  for (const block of content) {
    if (typeof block !== "object" || block === null) continue;
    if ((block as { type?: unknown }).type !== blockType) continue;
    const id = (block as Record<string, unknown>)[idField];
    if (typeof id === "string") ids.push(id);
  }
  return ids;
}

/** `QRn`：把未投递的 assistant/进度条目按 message.id 归并进主链 */
export function mergeUndeliveredAssistantEntries(
  byUuid: Map<string, ParsedEntry>,
  chain: ParsedEntry[],
  alreadyDelivered: Set<string>,
): ParsedEntry[] {
  const assistants = chain.filter((entry) => entry.type === "assistant");
  if (assistants.length === 0) return chain;
  // message.id → 主链上的锚条目
  const anchorByMessageId = new Map<string, ParsedEntry>();
  for (const entry of assistants) {
    const id = assistantMessageId(entry);
    if (id) anchorByMessageId.set(id, entry);
  }
  // message.id → 全部同 id 条目（含未上链的）
  const entriesByMessageId = new Map<string, ParsedEntry[]>();
  // tool_use id → 拥有者（唯一才有效；多主置 null）
  const toolUseOwners = new Map<string, ParsedEntry | null>();
  // 携带 tool_result 的 user 条目
  const toolResultUsers: ParsedEntry[] = [];
  for (const entry of byUuid.values()) {
    const id = assistantMessageId(entry);
    if (id) {
      const bucket = entriesByMessageId.get(id);
      if (bucket) bucket.push(entry);
      else entriesByMessageId.set(id, [entry]);
      for (const toolUseId of collectContentBlockIds(entry, "tool_use", "id")) {
        const owner = toolUseOwners.get(toolUseId);
        toolUseOwners.set(toolUseId, owner === undefined || (owner !== null && assistantMessageId(owner) === id) ? entry : null);
      }
    } else if (isToolResultUser(entry)) {
      toolResultUsers.push(entry);
    }
  }
  // tool_result user 条目按候选父级挂链（s 表）
  const resultLinks = new Map<string, ParsedEntry[]>();
  const seenLinks = new Set<string>();
  const linkToolResult = (parentUuid: string | undefined, entry: ParsedEntry): void => {
    const linkKey = `${parentUuid ?? ""}\n${entry.uuid}`;
    if (seenLinks.has(linkKey)) return;
    seenLinks.add(linkKey);
    const bucket = resultLinks.get(parentUuid ?? "");
    if (bucket) bucket.push(entry);
    else resultLinks.set(parentUuid ?? "", [entry]);
  };
  const sameSidechain = (a: ParsedEntry, b: ParsedEntry): boolean =>
    (a.isSidechain ?? false) === (b.isSidechain ?? false) && a.agentId === b.agentId;
  for (const toolResultUser of toolResultUsers) {
    linkToolResult(toolResultUser.parentUuid, toolResultUser);
    const sourceEntry =
      typeof toolResultUser.sourceToolAssistantUUID === "string" && toolResultUser.sourceToolAssistantUUID !== toolResultUser.parentUuid
        ? byUuid.get(toolResultUser.sourceToolAssistantUUID)
        : undefined;
    if (sourceEntry && sameSidechain(toolResultUser, sourceEntry)) linkToolResult(sourceEntry.uuid, toolResultUser);
    for (const toolUseId of collectContentBlockIds(toolResultUser, "tool_result", "tool_use_id")) {
      const owner = toolUseOwners.get(toolUseId);
      if (owner && sameSidechain(toolResultUser, owner)) linkToolResult(owner.uuid, toolResultUser);
    }
  }
  // 主链上已出现的 tool_result id（p 表）
  const chainToolResultIds = new Set<string>();
  for (const entry of chain) {
    for (const toolResultId of collectContentBlockIds(entry, "tool_result", "tool_use_id")) chainToolResultIds.add(toolResultId);
  }
  // bundle 插入顺序（懒建，m 表）
  let orderIndex: Map<string, number> | undefined;
  const orderOf = (entry: ParsedEntry): number => {
    if (orderIndex === undefined) {
      orderIndex = new Map();
      let index = 0;
      for (const uuid of byUuid.keys()) orderIndex.set(uuid, index++);
    }
    return orderIndex.get(entry.uuid as string) ?? Number.MAX_SAFE_INTEGER;
  };
  const mergedIds = new Set<string>();
  const insertions = new Map<string, ParsedEntry[]>();
  let insertedCount = 0;
  for (const assistant of assistants) {
    const messageId = assistantMessageId(assistant);
    if (!messageId || mergedIds.has(messageId)) continue;
    mergedIds.add(messageId);
    const group = entriesByMessageId.get(messageId) ?? [assistant];
    const groupUuids = new Set(group.map((entry) => entry.uuid as string));
    const undelivered = group.filter((entry) => !alreadyDelivered.has(entry.uuid as string)); // w
    const adjacent: ParsedEntry[] = []; // R
    const detached: ParsedEntry[] = []; // T
    const claimed = new Set<string>(); // x
    for (const entry of group) {
      for (const userEntry of resultLinks.get(entry.uuid as string) ?? []) {
        if (alreadyDelivered.has(userEntry.uuid as string) || claimed.has(userEntry.uuid as string)) continue;
        claimed.add(userEntry.uuid as string);
        if (groupUuids.has(userEntry.parentUuid as string)) adjacent.push(userEntry);
        else detached.push(userEntry);
      }
    }
    if (detached.length > 0) {
      const blocked = new Set(chainToolResultIds);
      for (const entry of adjacent) {
        for (const toolResultId of collectContentBlockIds(entry, "tool_result", "tool_use_id")) blocked.add(toolResultId);
      }
      detached.sort((a, b) => orderOf(a) - orderOf(b));
      for (const entry of detached) {
        const toolResultIds = collectContentBlockIds(entry, "tool_result", "tool_use_id");
        const anchored = toolResultIds.some((toolResultId) => {
          const owner = toolUseOwners.get(toolResultId);
          return !blocked.has(toolResultId) && !!owner && groupUuids.has(owner.uuid as string);
        });
        if (!anchored) continue;
        for (const toolResultId of toolResultIds) blocked.add(toolResultId);
        adjacent.push(entry);
      }
    }
    if (undelivered.length === 0 && adjacent.length === 0) continue;
    const byTimestamp = (a: ParsedEntry, b: ParsedEntry) => (a.timestamp ?? "").localeCompare(b.timestamp ?? "");
    undelivered.sort(byTimestamp);
    adjacent.sort(byTimestamp);
    const anchor = anchorByMessageId.get(messageId)!;
    const insertion = [...undelivered, ...adjacent];
    for (const entry of insertion) alreadyDelivered.add(entry.uuid as string);
    insertedCount += insertion.length;
    insertions.set(anchor.uuid as string, insertion);
  }
  if (insertedCount === 0) return chain;
  const merged: ParsedEntry[] = [];
  for (const entry of chain) {
    merged.push(entry);
    const insertion = insertions.get(entry.uuid as string);
    if (insertion) merged.push(...insertion);
  }
  return merged;
}
