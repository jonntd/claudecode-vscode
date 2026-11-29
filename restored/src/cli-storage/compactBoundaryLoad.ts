/**
 * compactBoundaryLoad.ts —— 内嵌 CLI transcript compact_boundary 裁剪加载
 * （存储层前半 6/7）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [78090-78092]  b$e/Zwn/Xwn → LOAD_PAGE_BYTES / LOAD_PAGE_LIMIT / COMPACT_BOUNDARY_MARKER
 *   - [78093-78103]  S$e  → parseCompactBoundaryLine（system/compact_boundary 行解析）
 *   - [78104-78112]  o_   → appendToSnapshot（out 缓冲翻倍扩容，cap 封顶）
 *   - [78113-78115]  iM   → matchesBytesAt
 *   - [78116-78120]  sM/Jwn/lT/Qwn/eCn → ATTRIBUTION_SNAPSHOT_PREFIX / SYSTEM_TYPE_PREFIX /
 *                     LF_BYTE(10) / LF_BYTES / BOUNDARY_LOOKBACK(256)
 *   - [78121-78140]  UDe  → processCarryBoundary（跨块 carry 首行处理：attribution
 *                     快照 → straddle 记录；system 压缩边界 → 裁剪重启）
 *   - [78141-78168]  FDe  → processChunkBoundaries（逐行扫描 attribution 快照与压缩边界）
 *   - [78169-78184]  $De  → recordLastSnapshot（末尾 attribution 快照缓存，含跨块拼接）
 *   - [78185-78190]  BDe  → saveCarry（尾段不足一行 → carry）
 *   - [78191-78201]  HDe  → finalizeSnapshot（carry 冲销 + 末尾快照回填，补 LF）
 *   - [78202-78220]  tCn  → readAllTranscriptRecords（ByteView 不支持时按记录分页回退）
 *   - [78221-78305]  nCn  → readTranscriptForLoad（hoverRest 后端分块 / 文件流读取，
 *                     输出边界裁剪后的 postBoundaryBuf）
 *
 * 原始压缩符号 → 新命名对照：
 *   b$e  → LOAD_PAGE_BYTES（1048576）  Zwn → LOAD_PAGE_LIMIT（5242880，声明未用）
 *   Xwn  → COMPACT_BOUNDARY_MARKER    S$e → parseCompactBoundaryLine
 *   o_   → appendToSnapshot           iM  → matchesBytesAt
 *   sM   → ATTRIBUTION_SNAPSHOT_PREFIX（'{"type":"attribution-snapshot"'）
 *   Jwn  → SYSTEM_TYPE_PREFIX（'{"type":"system"'）
 *   lT   → LF_BYTE（10）              Qwn → LF_BYTES（Buffer [10]）
 *   eCn  → BOUNDARY_LOOKBACK（256）
 *   UDe  → processCarryBoundary       FDe → processChunkBoundaries
 *   $De  → recordLastSnapshot         BDe → saveCarry
 *   HDe  → finalizeSnapshot           tCn → readAllTranscriptRecords
 *   nCn  → readTranscriptForLoad
 *   RYt  → isByteViewUnsupportedError（@5392，区间外；transcriptRead.ts 同体未导出，本地还原）
 *   Ei   → fsPromises（node:fs/promises）
 *
 * [还原省略] 无（Zwn 为声明未用常量，按 1:1 保留并导出）。
 */

import * as fsPromises from "fs/promises";
import type { StorageResult, TranscriptStorageBackend } from "../storage/transcriptRead";

/** hoverRest 加载选项最小面（与 transcriptReadFast.ts 的 TranscriptHoverOptions 结构相容）。 */
interface TranscriptLoadRestOptions {
  hoverRestOn: boolean;
  source: { backend: TranscriptStorageBackend; key?: unknown; [field: string]: unknown };
  [field: string]: unknown;
}

/** b$e（@78090）：加载分页字节上限。 */
export const LOAD_PAGE_BYTES = 1048576;

/** Zwn（@78091）：加载分页条数上限（声明未用，1:1 保留）。 */
export const LOAD_PAGE_LIMIT = 5242880;

/** Xwn（@78092）：compact_boundary 子类型标记。 */
export const COMPACT_BOUNDARY_MARKER = Buffer.from('"compact_boundary"');

/** sM（@78116）：attribution 快照行前缀（无闭引号，前缀比较）。 */
export const ATTRIBUTION_SNAPSHOT_PREFIX = Buffer.from('{"type":"attribution-snapshot"');

/** Jwn（@78117）：system 行前缀（无闭引号，前缀比较）。 */
export const SYSTEM_TYPE_PREFIX = Buffer.from('{"type":"system"');

/** lT（@78118）：LF 字节值。 */
export const LF_BYTE = 10;

/** Qwn（@78119）：LF 字节缓冲（finalize 补行尾用）。 */
export const LF_BYTES = Buffer.from([LF_BYTE]);

/** eCn（@78120）：compact_boundary 允许的行前回看窗口。 */
export const BOUNDARY_LOOKBACK = 256;

/**
 * RYt（@5392，区间外同体）→ isByteViewUnsupportedError：后端对 ranged read 不支持
 * 字节视图时的失败识别（code "Failed" + telemetryCode "ByteViewUnsupported"）。
 */
const BYTE_VIEW_UNSUPPORTED = "ByteViewUnsupported";
function isByteViewUnsupportedError(error: { code?: unknown; telemetryCode?: unknown }): boolean {
  return error.code === "Failed" && "telemetryCode" in error && error.telemetryCode === BYTE_VIEW_UNSUPPORTED;
}

// ---------------------------------------------------------------------------
// 状态与行解析
// ---------------------------------------------------------------------------

/** 输出缓冲（buf 按需翻倍扩容，cap = totalBytes + 1 封顶）。 */
interface CompactBoundaryOut {
  buf: Buffer;
  len: number;
  cap: number;
}

/** nCn 初始化的装载状态（字段与原文逐一对应）。 */
interface CompactBoundaryState {
  out: CompactBoundaryOut;
  boundaryStartOffset: number;
  hasPreservedSegment: boolean;
  lastSnapSrc: Buffer | null;
  lastSnapLen: number;
  lastSnapBuf: Buffer | undefined;
  bufFileOff: number;
  carryLen: number;
  carryBuf: Buffer | undefined;
  straddleSnapCarryLen: number;
  straddleSnapTailEnd: number;
}

/** S$e（@78093-78103）→ parseCompactBoundaryLine：system/compact_boundary 行 → 保留段标志。 */
export function parseCompactBoundaryLine(line: string): { hasPreservedSegment: boolean } | null {
  try {
    const parsed = JSON.parse(line);
    if (parsed.type !== "system" || parsed.subtype !== "compact_boundary") return null;
    return {
      hasPreservedSegment: Boolean(parsed.compactMetadata?.preservedSegment || parsed.compactMetadata?.preservedMessages),
    };
  } catch {
    return null;
  }
}

/** o_（@78104-78112）→ appendToSnapshot：[start, end) 追加；超长按 min(max(2×, 需求), cap) 扩容。 */
function appendToSnapshot(out: CompactBoundaryOut, source: Buffer, start: number, end: number): void {
  const room = end - start;
  if (room <= 0) return;
  if (out.len + room > out.buf.length) {
    const grown = Buffer.allocUnsafe(Math.min(Math.max(out.buf.length * 2, out.len + room), out.cap));
    out.buf.copy(grown, 0, 0, out.len);
    out.buf = grown;
  }
  source.copy(out.buf, out.len, start, end);
  out.len += room;
}

/** iM（@78113-78115）→ matchesBytesAt：[start, start + marker.length) ⊆ 区间且逐字节相等。 */
function matchesBytesAt(chunk: Buffer, marker: Buffer, start: number, end: number): boolean {
  return end - start >= marker.length && chunk.compare(marker, 0, marker.length, start, start + marker.length) === 0;
}

// ---------------------------------------------------------------------------
// 块处理
// ---------------------------------------------------------------------------

/**
 * UDe（@78121-78140）→ processCarryBoundary：处理上一块遗留 carry 的首行。
 * 返回本块被并入首行消费的字节数（carry 闭合时 > 0）。重置 straddle 记录；
 * LF 缺失或越界 → 0；首行为 attribution 快照 → 记录 straddle（不落 out）；
 * 前缀短于 attribution 前缀 → 0；system 行 → 解析压缩边界（保留段置位或裁剪
 * 重启）后 carry + 首行照常落 out。
 */
function processCarryBoundary(state: CompactBoundaryState, chunk: Buffer, chunkLength: number): number {
  state.straddleSnapCarryLen = 0;
  state.straddleSnapTailEnd = 0;
  if (state.carryLen === 0) return 0;
  const carry = state.carryBuf!;
  const lfAt = chunk.indexOf(LF_BYTE);
  if (lfAt === -1 || lfAt >= chunkLength) return 0;
  const consumed = lfAt + 1;
  if (matchesBytesAt(carry, ATTRIBUTION_SNAPSHOT_PREFIX, 0, state.carryLen)) {
    state.straddleSnapCarryLen = state.carryLen;
    state.straddleSnapTailEnd = consumed;
    state.lastSnapSrc = null;
  } else if (state.carryLen < ATTRIBUTION_SNAPSHOT_PREFIX.length) return 0;
  else {
    if (matchesBytesAt(carry, SYSTEM_TYPE_PREFIX, 0, state.carryLen)) {
      const parsed = parseCompactBoundaryLine(
        carry.toString("utf-8", 0, state.carryLen) + chunk.toString("utf-8", 0, lfAt),
      );
      if (parsed?.hasPreservedSegment) state.hasPreservedSegment = true;
      else if (parsed) {
        state.out.len = 0;
        state.boundaryStartOffset = state.bufFileOff;
        state.hasPreservedSegment = false;
        state.lastSnapSrc = null;
      }
    }
    appendToSnapshot(state.out, carry, 0, state.carryLen);
    appendToSnapshot(state.out, chunk, 0, consumed);
  }
  state.bufFileOff += state.carryLen + consumed;
  state.carryLen = 0;
  return consumed;
}

/**
 * FDe（@78141-78168）→ processChunkBoundaries：扫描本块各行。attribution 快照行 →
 * 之前内容落 out 并缓存该行（lastSnap*）；边界回看窗内的 compact_boundary 行 →
 * 无保留段则清空 out、重置 boundaryStartOffset；返回末尾快照区间与尾段起点。
 */
function processChunkBoundaries(
  state: CompactBoundaryState,
  chunk: Buffer,
  marker: Buffer,
): { lastSnapStart: number; lastSnapEnd: number; trailStart: number } {
  let boundaryAt = chunk.indexOf(marker);
  let copyStart = 0;
  let lineStart = 0;
  let lastSnapStart = -1;
  let lastSnapEnd = -1;
  let lfAt = chunk.indexOf(LF_BYTE);
  while (lfAt !== -1) {
    const lineEnd = lfAt + 1;
    if (boundaryAt !== -1 && boundaryAt < lineStart) boundaryAt = chunk.indexOf(marker, lineStart);
    if (matchesBytesAt(chunk, ATTRIBUTION_SNAPSHOT_PREFIX, lineStart, lineEnd)) {
      appendToSnapshot(state.out, chunk, copyStart, lineStart);
      lastSnapStart = lineStart;
      lastSnapEnd = lineEnd;
      copyStart = lineEnd;
    } else if (boundaryAt >= lineStart && boundaryAt < Math.min(lineStart + BOUNDARY_LOOKBACK, lineEnd)) {
      const parsed = parseCompactBoundaryLine(chunk.toString("utf-8", lineStart, lfAt));
      if (parsed?.hasPreservedSegment) state.hasPreservedSegment = true;
      else if (parsed) {
        state.out.len = 0;
        state.boundaryStartOffset = state.bufFileOff + lineStart;
        state.hasPreservedSegment = false;
        state.lastSnapSrc = null;
        lastSnapStart = -1;
        state.straddleSnapCarryLen = 0;
        copyStart = lineStart;
      }
      boundaryAt = chunk.indexOf(marker, boundaryAt + marker.length);
    }
    lineStart = lineEnd;
    lfAt = chunk.indexOf(LF_BYTE, lineStart);
  }
  appendToSnapshot(state.out, chunk, copyStart, lineStart);
  return { lastSnapStart, lastSnapEnd, trailStart: lineStart };
}

/**
 * $De（@78169-78184）→ recordLastSnapshot：缓存末尾 attribution 快照（可能跨块：
 * carry 部分来自 carryBuf，尾段来自完整块 fullChunk）。
 */
function recordLastSnapshot(
  state: CompactBoundaryState,
  chunk: Buffer,
  fullChunk: Buffer,
  lastSnapStart: number,
  lastSnapEnd: number,
): void {
  if (lastSnapStart !== -1) {
    state.lastSnapLen = lastSnapEnd - lastSnapStart;
    if (state.lastSnapBuf === undefined || state.lastSnapLen > state.lastSnapBuf.length)
      state.lastSnapBuf = Buffer.allocUnsafe(state.lastSnapLen);
    chunk.copy(state.lastSnapBuf, 0, lastSnapStart, lastSnapEnd);
    state.lastSnapSrc = state.lastSnapBuf;
  } else if (state.straddleSnapCarryLen > 0) {
    state.lastSnapLen = state.straddleSnapCarryLen + state.straddleSnapTailEnd;
    if (state.lastSnapBuf === undefined || state.lastSnapLen > state.lastSnapBuf.length)
      state.lastSnapBuf = Buffer.allocUnsafe(state.lastSnapLen);
    state.carryBuf!.copy(state.lastSnapBuf, 0, 0, state.straddleSnapCarryLen);
    fullChunk.copy(state.lastSnapBuf, state.straddleSnapCarryLen, 0, state.straddleSnapTailEnd);
    state.lastSnapSrc = state.lastSnapBuf;
  }
}

/** BDe（@78185-78190）→ saveCarry：尾段 [trailStart, chunk.length) 留作下块 carry。 */
function saveCarry(state: CompactBoundaryState, chunk: Buffer, trailStart: number): void {
  state.carryLen = chunk.length - trailStart;
  if (state.carryLen > 0) {
    if (state.carryBuf === undefined || state.carryLen > state.carryBuf.length)
      state.carryBuf = Buffer.allocUnsafe(state.carryLen);
    chunk.copy(state.carryBuf, 0, trailStart, chunk.length);
  }
}

/**
 * HDe（@78191-78201）→ finalizeSnapshot：carry 为 attribution 快照 → 记为 lastSnap，
 * 否则落 out；存在 lastSnap → out 缺行尾补 LF 后回填快照。
 */
function finalizeSnapshot(state: CompactBoundaryState): void {
  if (state.carryLen > 0) {
    const carry = state.carryBuf!;
    if (matchesBytesAt(carry, ATTRIBUTION_SNAPSHOT_PREFIX, 0, state.carryLen)) {
      state.lastSnapSrc = carry;
      state.lastSnapLen = state.carryLen;
    } else appendToSnapshot(state.out, carry, 0, state.carryLen);
  }
  if (state.lastSnapSrc) {
    if (state.out.len > 0 && state.out.buf[state.out.len - 1] !== LF_BYTE) appendToSnapshot(state.out, LF_BYTES, 0, 1);
    appendToSnapshot(state.out, state.lastSnapSrc, 0, state.lastSnapLen);
  }
}

// ---------------------------------------------------------------------------
// 装载入口
// ---------------------------------------------------------------------------

/**
 * tCn（@78202-78220）→ readAllTranscriptRecords：按记录分页回读（order "forward"、
 * maxBytes LOAD_PAGE_BYTES、fromSeq 游标推进），逐批 concat 回调；页字节累计超过
 * totalBytes 的末条记录截断不入批；游标不前进或批次不满即止。
 */
export async function readAllTranscriptRecords(
  backend: TranscriptStorageBackend,
  key: unknown,
  totalBytes: number,
  onChunk: (chunk: Buffer) => void,
): Promise<void> {
  let loaded = 0;
  let fromSeq: number | undefined;
  while (loaded < totalBytes) {
    const page = await backend.readRecords(key, {
      order: "forward",
      maxBytes: LOAD_PAGE_BYTES,
      ...(fromSeq !== undefined && { fromSeq }),
    });
    if (!page.ok) throw Error("transcript record page failed during load", { cause: page.error });
    const chunks: Buffer[] = [];
    let bytes = 0;
    for (const record of page.value.items) {
      if (loaded + bytes + record.data.byteLength > totalBytes) break;
      chunks.push(record.data);
      bytes += record.data.byteLength;
    }
    if (bytes > 0) {
      onChunk(Buffer.concat(chunks, bytes));
      loaded += bytes;
    }
    const nextSeq = page.value.nextSeq;
    if (nextSeq === undefined || chunks.length < page.value.items.length) return;
    if (fromSeq !== undefined && nextSeq <= fromSeq) throw Error("transcript record cursor did not advance during load");
    fromSeq = nextSeq;
  }
}

/** nCn（@78221-78305）→ readTranscriptForLoad 的返回形态。 */
export interface TranscriptLoadSlice {
  boundaryStartOffset: number;
  postBoundaryBuf: Buffer;
  hasPreservedSegment: boolean;
}

/**
 * nCn（@78221-78305）→ readTranscriptForLoad：按 1 MiB 窗口流式扫描，裁剪掉最后一个
 * 无保留段的 compact_boundary 及其之前内容；末尾 attribution 快照回填（保留于
 * postBoundaryBuf 尾部）。hoverRest 激活走后端 ranged read（ByteViewUnsupported 时
 * 回退 readAllTranscriptRecords）；否则须有文件路径（否则抛逐字错误）。
 */
export async function readTranscriptForLoad(
  filePath: string | undefined,
  totalBytes: number,
  hover?: TranscriptLoadRestOptions,
): Promise<TranscriptLoadSlice> {
  const marker = COMPACT_BOUNDARY_MARKER;
  const pageSize = LOAD_PAGE_BYTES;
  const state: CompactBoundaryState = {
    out: { buf: Buffer.allocUnsafe(Math.min(totalBytes, 8388608)), len: 0, cap: totalBytes + 1 },
    boundaryStartOffset: 0,
    hasPreservedSegment: false,
    lastSnapSrc: null,
    lastSnapLen: 0,
    lastSnapBuf: undefined,
    bufFileOff: 0,
    carryLen: 0,
    carryBuf: undefined,
    straddleSnapCarryLen: 0,
    straddleSnapTailEnd: 0,
  };
  if (hover !== undefined && hover.hoverRestOn) {
    const { backend, key } = hover.source;
    let offset = 0;
    const onSlice = (slice: Buffer) => {
      const sliceLength = slice.length;
      offset += sliceLength;
      const consumed = processCarryBoundary(state, slice, sliceLength);
      let merged: Buffer;
      if (state.carryLen > 0) {
        const mergedLength = state.carryLen + (sliceLength - consumed);
        merged = Buffer.allocUnsafe(mergedLength);
        state.carryBuf!.copy(merged, 0, 0, state.carryLen);
        slice.copy(merged, state.carryLen, consumed, sliceLength);
      } else merged = slice.subarray(consumed, sliceLength);
      const boundaries = processChunkBoundaries(state, merged, marker);
      recordLastSnapshot(state, merged, slice, boundaries.lastSnapStart, boundaries.lastSnapEnd);
      saveCarry(state, merged, boundaries.trailStart);
      state.bufFileOff += boundaries.trailStart;
    };
    while (offset < totalBytes) {
      const page = await backend.read([{ key, offset, length: Math.min(pageSize, totalBytes - offset) }]);
      if (!page.ok) {
        if (offset === 0 && isByteViewUnsupportedError(page.error)) {
          await readAllTranscriptRecords(backend, key, totalBytes, onSlice);
          break;
        }
        throw Error("transcript ranged read failed", { cause: page.error });
      }
      const [item] = page.value.items;
      if (!item.found) throw Error("transcript stream absent during load");
      if (item.value.length === 0) break;
      onSlice(Buffer.from(item.value.buffer, item.value.byteOffset, item.value.length));
    }
    finalizeSnapshot(state);
    return {
      boundaryStartOffset: state.boundaryStartOffset,
      postBoundaryBuf: state.out.buf.subarray(0, state.out.len),
      hasPreservedSegment: state.hasPreservedSegment,
    };
  }
  if (typeof filePath !== "string")
    throw Error(
      "readTranscriptForLoad: this transcript has a storage key and no file, so it can be read only through a storage backend. The caller passed none, or tengu_hover_rest is off.",
    );
  const window = Buffer.allocUnsafe(pageSize);
  const handle = await fsPromises.open(filePath, "r");
  try {
    let offset = 0;
    while (offset < totalBytes) {
      const { bytesRead } = await handle.read(window, 0, Math.min(pageSize, totalBytes - offset), offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
      const consumed = processCarryBoundary(state, window, bytesRead);
      let merged: Buffer;
      if (state.carryLen > 0) {
        const mergedLength = state.carryLen + (bytesRead - consumed);
        merged = Buffer.allocUnsafe(mergedLength);
        state.carryBuf!.copy(merged, 0, 0, state.carryLen);
        window.copy(merged, state.carryLen, consumed, bytesRead);
      } else merged = window.subarray(consumed, bytesRead);
      const boundaries = processChunkBoundaries(state, merged, marker);
      recordLastSnapshot(state, merged, window, boundaries.lastSnapStart, boundaries.lastSnapEnd);
      saveCarry(state, merged, boundaries.trailStart);
      state.bufFileOff += boundaries.trailStart;
    }
    finalizeSnapshot(state);
  } finally {
    await handle.close();
  }
  return {
    boundaryStartOffset: state.boundaryStartOffset,
    postBoundaryBuf: state.out.buf.subarray(0, state.out.len),
    hasPreservedSegment: state.hasPreservedSegment,
  };
}
