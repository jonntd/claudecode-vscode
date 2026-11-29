/**
 * transcriptReadFast.ts —— 内嵌 CLI transcript head/tail 64KB 快读、后端 scope
 * 解析、listEntries 缓存代理（存储层前半 3/7）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [77431]        Cu   → HEAD_TAIL_WINDOW（与 transcriptFields.ts 的 Lwn 同一条 var）
 *   - [77632-77635]  DDe  → SNAPSHOT_OPEN_FLAGS（非 win32 追加 O_NOFOLLOW|O_NONBLOCK）
 *   - [77636-77652]  zwn  → readHeadTailFromBackend（read 头/尾两段）
 *   - [77653-77655]  LDe  → bytesToUtf8
 *   - [77656-77657]  ZQr/XQr → USER_MARKER / ASSISTANT_MARKER（本区间未用，消费方在后续半区）
 *   - [77658-77668]  u$e  → transcriptScopeProjectKey（scope 须无 sessionId，即项目级 scope）
 *   - [77669-77671]  d$e  → listScanOptions（skipScopeStats/skipKeyStats + 可选 cursor）
 *   - [77672-77701]  p$e  → cacheBackendListEntriesProxy（listEntries 结果 Promise 缓存；
 *                     失败逐出；非 transcript 无 projectKey 查询直通）
 *   - [77702-77729]  l1   → readHeadTailSnapshot（文件路径；win32 先 lstat；头读 + 尾读）
 *   - [77730-77734]  f$e  → readHeadTailFromSource（后端快照 → HeadTailSnapshot）
 *
 * 原始压缩符号 → 新命名对照：
 *   Cu   → HEAD_TAIL_WINDOW（65536）  DDe → SNAPSHOT_OPEN_FLAGS
 *   zwn  → readHeadTailFromBackend    LDe → bytesToUtf8
 *   ZQr  → USER_MARKER                XQr → ASSISTANT_MARKER
 *   u$e  → transcriptScopeProjectKey  d$e → listScanOptions
 *   p$e  → cacheBackendListEntriesProxy
 *   l1   → readHeadTailSnapshot       f$e → readHeadTailFromSource
 *   rm   → fsSync（node:fs）          Ei  → fsPromises（node:fs/promises）
 *
 * 本文件同时承载 CLI 存储层共用结构类型（TranscriptSource / TranscriptHoverOptions /
 * TranscriptListEntry 等），供 projectDirs.ts / sessionEnumeration.ts 复用。
 *
 * [还原省略] 无。
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import type {
  HeadTailSnapshot,
  StorageListOptions,
  StorageListQuery,
  StorageResult,
  TranscriptStorageBackend,
} from "../storage/transcriptRead";

// ---------------------------------------------------------------------------
// 共用结构类型（鸭子类型，动态形参按 unknown / any 还原）
// ---------------------------------------------------------------------------

/** listEntries 中 transcript 命名空间的 scope 对象。 */
export interface TranscriptScope {
  namespace: string;
  projectKey?: string;
  sessionId?: string;
  [field: string]: unknown;
}

/**
 * listEntries 中 transcript 命名空间的 key 对象。
 * sessionId 类型面按"键必带会话 id"声明（scanBackendProjectForCwd 守卫链将
 * sessionId 原样透传给 isKeySegment；条目本身来自 unknown[] 断言，运行时形态不变）。
 */
export interface TranscriptKeyEntry {
  namespace: string;
  projectKey?: string;
  sessionId: string;
  agentId?: string;
  [field: string]: unknown;
}

/** listEntries 单条条目（kind: "key" | "scope" | ...；scope/key 随 kind 而在）。 */
export interface TranscriptListEntry {
  kind?: string;
  scope: TranscriptScope;
  key: TranscriptKeyEntry;
  mtimeMs?: number;
  [field: string]: unknown;
}

/** transcript 后端源对象：backend + 键构造器 + 键段校验（+ 可选实路径解析器）。 */
export interface TranscriptSource {
  backend: TranscriptStorageBackend;
  key?: unknown;
  transcriptKey: (projectKey: string, sessionId: string) => unknown;
  isKeySegment: (value: string) => boolean;
  realWorkspacePath?: (pathText: string) => Promise<{ ok: boolean; value: { found: boolean; path: string } }>;
  [field: string]: unknown;
}

/** hoverRest（tengu_hover_rest）激活时的选项形态。 */
export interface TranscriptHoverOptions {
  hoverRestOn: boolean;
  source: TranscriptSource;
  [field: string]: unknown;
}

/** 后端 head/tail 元信息（zwn 返回；l1/f$e 据此合成 HeadTailSnapshot）。 */
export interface BackendHeadTail {
  head: string;
  tail: string;
  mtimeMs: number;
  totalBytes: number;
}

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

/** Cu（@77431）：head/tail 快照窗口（64 KiB）。 */
export const HEAD_TAIL_WINDOW = 65536;

/**
 * DDe（@77632-77635）：快照打开标志。win32 仅 O_RDONLY；
 * 其他平台追加 O_NOFOLLOW | O_NONBLOCK（l1 据此决定是否先 lstat 校验）。
 */
export const SNAPSHOT_OPEN_FLAGS =
  process.platform === "win32"
    ? fsSync.constants.O_RDONLY
    : fsSync.constants.O_RDONLY | fsSync.constants.O_NOFOLLOW | fsSync.constants.O_NONBLOCK;

/** ZQr（@77656）：user 行字节标记（后续半区消费）。 */
export const USER_MARKER = Buffer.from(`"type":"user"`);

/** XQr（@77657）：assistant 行字节标记（后续半区消费）。 */
export const ASSISTANT_MARKER = Buffer.from(`"type":"assistant"`);

// ---------------------------------------------------------------------------
// 后端 head/tail 快读
// ---------------------------------------------------------------------------

/**
 * zwn（@77636-77652）→ readHeadTailFromBackend：后端 read 头 64KB + 尾 64KB。
 * 头段缺失/为空 → null；尾段缺失时以头段代尾。
 */
export async function readHeadTailFromBackend(
  source: { backend: TranscriptStorageBackend; key?: unknown },
): Promise<BackendHeadTail | null> {
  const { backend, key } = source;
  try {
    const result = await backend.read([
      { key, offset: 0, length: HEAD_TAIL_WINDOW },
      { key, tail: HEAD_TAIL_WINDOW },
    ]);
    if (!result.ok) return null;
    const [headItem, tailItem] = result.value.items;
    if (!headItem.found || headItem.value.length === 0) return null;
    const head = bytesToUtf8(headItem.value);
    const tail = tailItem.found && tailItem.value.length > 0 ? bytesToUtf8(tailItem.value) : head;
    return { head, tail, mtimeMs: headItem.mtimeMs, totalBytes: headItem.totalBytes };
  } catch {
    return null;
  }
}

/** LDe（@77653-77655）→ bytesToUtf8：字节视图 → utf8（不经拷贝视角，Buffer.from 三参）。 */
export function bytesToUtf8(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("utf8");
}

// ---------------------------------------------------------------------------
// scope 解析与 listEntries 缓存代理
// ---------------------------------------------------------------------------

/**
 * u$e（@77658-77668）→ transcriptScopeProjectKey：仅接受项目级 transcript scope
 * （kind "scope"、namespace "transcript"、有 projectKey、无 sessionId、projectKey
 * 通过 isKeySegment 校验），返回 projectKey。
 */
export function transcriptScopeProjectKey(
  entry: TranscriptListEntry,
  isKeySegment: (value: string) => boolean,
): string | undefined {
  if (
    entry.kind !== "scope" ||
    entry.scope.namespace !== "transcript" ||
    entry.scope.projectKey === undefined ||
    entry.scope.sessionId !== undefined ||
    !isKeySegment(entry.scope.projectKey)
  )
    return;
  return entry.scope.projectKey;
}

/** d$e（@77669-77671）→ listScanOptions：跳过统计 + 可选游标。 */
export function listScanOptions(cursor?: string): StorageListOptions {
  return { skipScopeStats: true, skipKeyStats: true, ...(cursor !== undefined && { cursor }) };
}

/**
 * p$e（@77672-77701）→ cacheBackendListEntriesProxy：对 backend 做 Proxy，仅缓存
 * 「namespace === "transcript" 且不带 projectKey 且选项键 ⊆ {cursor, skipScopeStats,
 * skipKeyStats}」的 listEntries 调用；缓存键为 (cursor, skipScopeStats, skipKeyStats)
 * 以 "\x00" 连接；Promise 失败（!ok 或 reject）即逐出。其余成员/查询原样直通。
 */
export function cacheBackendListEntriesProxy<T extends { backend: TranscriptStorageBackend }>(source: T): T {
  const cache = new Map<string, Promise<StorageResult>>();
  const proxiedBackend = new Proxy(source.backend, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop !== "listEntries") return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
      return (query: StorageListQuery, options?: StorageListOptions) => {
        if (
          !(
            query.namespace === "transcript" &&
            !("projectKey" in query) &&
            Object.keys(options ?? {}).every((key) => key === "cursor" || key === "skipScopeStats" || key === "skipKeyStats")
          )
        )
          return target.listEntries(query, options);
        const cacheKey = [options?.cursor ?? "", options?.skipScopeStats, options?.skipKeyStats].map(String).join("\x00");
        let cached = cache.get(cacheKey);
        if (cached === undefined) {
          cached = target.listEntries(query, options);
          cache.set(cacheKey, cached);
          const evict = () => {
            cache.delete(cacheKey);
          };
          cached.then((result) => {
            if (!result.ok) evict();
          }, evict);
        }
        return cached;
      };
    },
  });
  return { ...source, backend: proxiedBackend };
}

// ---------------------------------------------------------------------------
// 文件/后端 head/tail 快照
// ---------------------------------------------------------------------------

/**
 * l1（@77702-77729）→ readHeadTailSnapshot：文件路径快读。
 * hoverRest 激活 → readHeadTailFromSource；win32（无 O_NOFOLLOW）先 lstat 校验
 * isFile；open 后 stat、头读 64KB（0 字节 → null）、size 超窗再尾读 64KB。
 * 任一步异常 → null。
 */
export async function readHeadTailSnapshot(filePath: string, hover?: TranscriptHoverOptions): Promise<HeadTailSnapshot | null> {
  if (hover !== undefined && hover.hoverRestOn) return readHeadTailFromSource(hover.source);
  try {
    if (SNAPSHOT_OPEN_FLAGS === fsSync.constants.O_RDONLY) {
      if (!(await fsPromises.lstat(filePath)).isFile()) return null;
    }
    const handle = await fsPromises.open(filePath, SNAPSHOT_OPEN_FLAGS);
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) return null;
      const window = Buffer.allocUnsafe(HEAD_TAIL_WINDOW);
      const headRead = await handle.read(window, 0, HEAD_TAIL_WINDOW, 0);
      if (headRead.bytesRead === 0) return null;
      const head = window.toString("utf8", 0, headRead.bytesRead);
      const tailOffset = Math.max(0, stat.size - HEAD_TAIL_WINDOW);
      let tail = head;
      if (tailOffset > 0) {
        const tailRead = await handle.read(window, 0, HEAD_TAIL_WINDOW, tailOffset);
        tail = window.toString("utf8", 0, tailRead.bytesRead);
      }
      return { mtime: stat.mtime.getTime(), size: stat.size, head, tail };
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

/**
 * f$e（@77730-77734）→ readHeadTailFromSource：后端快照（mtimeMs/totalBytes）
 * 截整/直传为 HeadTailSnapshot。
 */
export async function readHeadTailFromSource(source: {
  backend: TranscriptStorageBackend;
  key?: unknown;
}): Promise<HeadTailSnapshot | null> {
  const meta = await readHeadTailFromBackend(source);
  if (meta === null) return null;
  return { mtime: Math.trunc(meta.mtimeMs), size: meta.totalBytes, head: meta.head, tail: meta.tail };
}
