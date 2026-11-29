/**
 * sessionStores —— 会话级 JSON KV store 与书签 store（原始符号: bundle.pretty.js 55872-56340）。
 *
 * 内容：
 *   - `Vx` → JsonFileStore：globalStorage 下的每-ID JSON 文件 KV（写队列串行化、
 *     pending 计数、owed 补写账本、revision 单调递增、深度相等去重、
 *     onlyIfStored/orDelete/removesOnly/keepIfRefused 语义、standing 三态裁定
 *     owed/overtaken/unordered）
 *   - `aL/uKt/lL` → readStoreEntry/entryUpdatedAt/removeStoreFile
 *     （O_RDONLY|O_NOFOLLOW|O_NONBLOCK 打开、1MiB 上限、size+1 读溢出检测、
 *     "session store entry changed while it was read"/"session store entry is empty" 哨兵）
 *   - `nke/dKt/pKt/fKt/mKt/hKt` → 书签常量（session-bookmarks / 1MiB / 5s 未来容忍 /
 *     5min 首扫 / 1h 扫描 / 10min 失效宽限）
 *   - `R6` → SessionBookmarkStore：书签列表（上限 1000、uuid 去重、writtenAt??addedAt 排序）、
 *     transcript 归属校验（projects 字段 + fold 路径前缀）、response 文本回读（缓存于
 *     size+mtime 指纹）、失效文件清扫（两轮确认 + 10min mtime 宽限 + 30min 清理定时器）
 *   - `ETe/a6/T6/_Kt` → 书签记录 schema（uuid 1-128 / addedAt 必填 / writtenAt 可选，
 *     zod 默认剥离未知字段）与文件级 schema（bookmarks 数组不做 item 校验，由 a6 严检）
 *   - `pTe/dTe/x6/gTe/_Te/gKt/tke` → 行读取（\n 切分+\r 剥离）、transcript 打开
 *     （lstat bigint + dev/ino 双验）、内存标签剥离（cc-memory 族）、助手文本抽取、
 *     行内书签文本定位、transcript 兜底断言
 *   - `Sg/Aa/iD/Gd/Kb/JG/nc` → 路径同判/前缀判定/fold 规范化/darwin NFC+win32 小写/
 *     尾分隔符/无分隔符/安全文件名（Windows 保留设备名）
 *
 * 命名对照：
 *   Vx→JsonFileStore        aL→readStoreEntry          uKt→entryUpdatedAt
 *   lL→removeStoreFile      Bb→retry（unlink 重试）     We→isENOENT
 *   ge→errnoOf              Ag→NOFOLLOW_OPEN_FLAGS      px→atomicWriteFile
 *   nke→SESSION_BOOKMARKS_DIRNAME  dKt→1MiB  pKt→5s  fKt→5min  mKt→1h  hKt→10min
 *   R6→SessionBookmarkStore s6→BOOKMARK_ERRORS          yWt→BOOKMARK_UUID_MAX
 *   bTe→bookmarkUuidSchema  bWt→BOOKMARK_LIST_MAX       STe→isValidUuidList
 *   ETe→bookmarkRecordSchema vTe→isValidBookmarkRecord  yTe→bookmarkSortKey
 *   a6→normalizeBookmarks   T6→parseBookmarkFile        _Kt→bookmarkFileSchema
 *   pTe→transcriptLines     dTe→stripTrailingCr         x6→openTranscriptHandle
 *   C6→transcriptOpenFlags  YTe/w6→NONBLOCK/NOFOLLOW    gTe→stripMemoryTags
 *   _Te→extractAssistantText                            gKt→extractBookmarkTextFromLine
 *   tke→requireTranscript   Gx…TWt→收件箱判定（core/taskNotification 转发）
 *   Sg→isSamePath           Aa→isPathUnderWithFold      iD/Gd→foldPath
 *   Kb→ensureTrailingSep    JG→hasNoSeparators          nc→isSafeFilename
 *   bKt/SKt/rke → session-permission-modes store 常量
 *
 * 可观察字符串（错误文案、哨兵消息、目录名）逐字一致。
 */

import * as fs from "node:fs";
import * as fsp from "node:fs/promises";
import * as path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { atomicWriteFile } from "../git/atomicWrite";
import { isPathUnsafeAsyncDetailed, isPathWithinDirectory } from "../core/safeFs";
import { projectsDir } from "../cli-storage/projectDirs";
import type { BookmarkScope, SessionModeRecord, SessionModeStoreLike } from "./extensionState";

// ---------------------------------------------------------------------------
// 基础原语：错误码 / 安全文件名 / 打开标志（原始 We/ge/JG/mlt/nc/YTe/w6）
// ---------------------------------------------------------------------------

/** `We`：是否 ENOENT */
function isENOENT(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "ENOENT";
}

/** `ge`：错误对象 → errno 字符串 */
function errnoOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

/** `JG`：无路径分隔符/父引用/NUL */
function hasNoSeparators(name: string): boolean {
  return typeof name === "string" && !name.includes("/") && !name.includes("\\") && !name.includes("..") && !name.includes("\x00");
}

/** `mlt`：Windows 保留设备名（CON/PRN/AUX/NUL/COM1-9/LPT1-9） */
const WINDOWS_RESERVED_DEVICE_RE = /^(?:CON|PRN|AUX|NUL|COM[0-9\u00b9\u00b2\u00b3]|LPT[0-9\u00b9\u00b2\u00b3]) *(?:\.|$)/i;

/** `nc`：安全文件名（无分隔符 + 无非法字符 + 非保留设备名 + 不以点/空格结尾） */
function isSafeFilename(name: string): boolean {
  return hasNoSeparators(name) && !/[:<>"|?*\u0000-\u001f]/.test(name) && !WINDOWS_RESERVED_DEVICE_RE.test(name) && !/[. ]$/.test(name);
}

/** `YTe`：POSIX 附加 O_NONBLOCK（win32 → 0） */
const NONBLOCK_FLAG = process.platform === "win32" ? 0 : (fs.constants.O_NONBLOCK ?? 0);
/** `Ag`：O_NOFOLLOW|O_NONBLOCK（win32 → 0） */
const NOFOLLOW_OPEN_FLAGS = process.platform === "win32" ? 0 : fs.constants.O_NOFOLLOW | NONBLOCK_FLAG;

// ---------------------------------------------------------------------------
// 路径 fold / 同判 / 前缀（原始 iD/Gd/Sg/Aa/Kb）
// ---------------------------------------------------------------------------

/** `Gd`：小写 + ı→i + ſ→s */
function caseFold(text: string): string {
  return text.toLowerCase().replace(/ı/g, "i").replace(/ſ/g, "s");
}

/** `iD`：darwin NFC 归一 → win32/darwin case-fold */
function foldPath(pathText: string): string {
  const normalized = process.platform === "darwin" ? pathText.normalize("NFC") : pathText;
  return process.platform === "win32" || process.platform === "darwin" ? caseFold(normalized) : normalized;
}

/** `Sg`：resolve 后 fold 同判 */
function isSamePath(left: string, right: string): boolean {
  return foldPath(path.resolve(left)) === foldPath(path.resolve(right));
}

/** `Kb`：补尾分隔符 */
function ensureTrailingSep(directory: string): string {
  return directory.endsWith(path.sep) ? directory : directory + path.sep;
}

/** `Aa`（fold 分支）：target 是否位于 root 之下（含相等） */
function isPathUnderWithFold(target: string, root: string): boolean {
  const resolved = path.resolve(target);
  const rootPrefix = ensureTrailingSep(path.resolve(root));
  return foldPath(resolved).startsWith(foldPath(rootPrefix));
}

// ---------------------------------------------------------------------------
// 读 / 删 / 更新时间戳（原始 aL/uKt/lL）
// ---------------------------------------------------------------------------

/** `aL`：读 store 条目 —— undefined=不存在，null=非法（非文件/超限/损坏），或解析值 */
async function readStoreEntry(file: string, maxEntryBytes: number): Promise<unknown> {
  if (NOFOLLOW_OPEN_FLAGS === 0) {
    try {
      if (!(await fsp.lstat(file)).isFile()) return null;
    } catch (error) {
      if (isENOENT(error)) return undefined;
      throw error;
    }
  }
  let handle: fsp.FileHandle;
  try {
    handle = await fsp.open(file, fs.constants.O_RDONLY | NOFOLLOW_OPEN_FLAGS);
  } catch (error) {
    if (isENOENT(error)) return undefined;
    const errno = errnoOf(error);
    if (errno === "ELOOP" || errno === "ENXIO") return null;
    throw error;
  }
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maxEntryBytes) return null;
    const length = stat.size + 1;
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(length), 0, length, 0);
    if (bytesRead > maxEntryBytes) return null;
    if (bytesRead !== stat.size) throw Error("session store entry changed while it was read");
    if (bytesRead === 0) throw Error("session store entry is empty");
    try {
      return JSON.parse(buffer.toString("utf8", 0, bytesRead));
    } catch {
      return null;
    }
  } finally {
    await handle.close().catch(() => {});
  }
}

/** `uKt`：条目 updatedAt（缺失 → -Infinity，永不过期裁定） */
function entryUpdatedAt(entry: unknown): number {
  const updatedAt = typeof entry === "object" && entry !== null ? (entry as { updatedAt?: unknown }).updatedAt : undefined;
  return typeof updatedAt === "number" ? updatedAt : Number.NEGATIVE_INFINITY;
}

const UNLINK_RETRY_DELAYS_MS = [10, 50, 100, 500];
const RETRYABLE_UNLINK_ERRNOS = new Set(["EBUSY", "EACCES", "EPERM", "EAGAIN"]);

/** `Bb/lL`：unlink 重试（退避表为原 Bb 调用形态的最小还原），ENOENT 视为成功 */
async function removeStoreFile(file: string): Promise<void> {
  const attempt = async (): Promise<void> => {
    for (let index = 0; ; index++) {
      try {
        await fsp.unlink(file);
        return;
      } catch (error) {
        if (index < UNLINK_RETRY_DELAYS_MS.length && RETRYABLE_UNLINK_ERRNOS.has(errnoOf(error) ?? "")) {
          await new Promise<void>((resolve) => setTimeout(resolve, UNLINK_RETRY_DELAYS_MS[index]));
          continue;
        }
        throw error;
      }
    }
  };
  try {
    await attempt();
  } catch (error) {
    if (!isENOENT(error)) throw error;
  }
}

// ---------------------------------------------------------------------------
// JsonFileStore（原始 Vx）
// ---------------------------------------------------------------------------

/** `A6/cKt`：store 文件后缀与 ID 上限 */
const STORE_FILE_SUFFIX = ".json";
const MAX_STORE_ID_LENGTH = 128;

/** update 选项（原始 Vx.update 第三参） */
export interface StoreUpdateOptions<T> {
  onlyIfStored?: boolean;
  orDelete?: (value: T) => boolean;
  keepIfRefused?: boolean;
  removesOnly?: boolean;
}

/** owed 补写账本条目 */
interface OwedEntry<T> {
  file: string;
  value: T | undefined;
  owedAt: number;
  orDelete?: (value: T) => boolean;
  removesOnly: boolean;
  localOnly?: boolean;
}

/** `Vx`：每-ID JSON 文件 KV（cache + owed 账本 + 写队列） */
export class JsonFileStore<T = unknown> {
  private readonly dir: string;
  private readonly maxFutureMs: number;
  private readonly maxEntryBytes: number;
  private readonly cache = new Map<string, T>();
  private readonly pending = new Map<string, number>();
  private readonly owed = new Map<string, OwedEntry<T>>();
  private readonly revisions = new Map<string, number>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(dir: string, maxFutureMs: number, maxEntryBytes: number) {
    this.dir = dir;
    this.maxFutureMs = maxFutureMs;
    this.maxEntryBytes = maxEntryBytes;
  }

  get(id: string): T | undefined {
    return this.cache.get(id);
  }

  ids(): string[] {
    return [...this.cache.keys()];
  }

  revision(id: string): number {
    return this.revisions.get(id) ?? 0;
  }

  update(id: string, value: T | undefined, options: StoreUpdateOptions<T> = {}): Promise<void> {
    const file = this.fileFor(id);
    if (file === undefined) return Promise.reject(Error("session id cannot name a store file"));
    const now = Date.now();
    const alreadyCached = this.cache.has(id) || this.owed.has(id);
    if (value === undefined) this.cache.delete(id);
    else this.cache.set(id, value);
    this.revisions.set(id, this.revision(id) + 1);
    this.owed.delete(id);
    this.pending.set(id, (this.pending.get(id) ?? 0) + 1);
    return this.enqueue(async () => {
      try {
        // onlyIfStored：本地无底账时先确认磁盘确有该条目，否则回滚缓存
        if (value !== undefined && options.onlyIfStored === true && !alreadyCached) {
          let stored = true;
          try {
            stored = (await readStoreEntry(file, this.maxEntryBytes)) !== undefined;
          } catch {}
          if (!stored) {
            if (this.cacheHolds(id, value)) this.cache.delete(id);
            return;
          }
        }
        await this.apply(file, value);
      } catch (error) {
        let localOnly = false;
        if (value !== undefined && options.orDelete !== undefined) {
          try {
            const disk = await readStoreEntry(file, this.maxEntryBytes);
            const verdict = this.standing({ owedAt: now, removesOnly: options.removesOnly === true }, disk);
            if (verdict === "overtaken") return;
            localOnly = verdict === "unordered";
            if (disk !== undefined && options.orDelete(disk as T)) await removeStoreFile(file);
          } catch {}
        }
        if (options.keepIfRefused !== false && this.cacheHolds(id, value)) {
          this.owed.set(id, {
            file,
            value,
            owedAt: now,
            orDelete: options.orDelete,
            removesOnly: value === undefined || options.removesOnly === true,
            ...(localOnly && { localOnly }),
          });
        }
        throw error;
      } finally {
        const remaining = (this.pending.get(id) ?? 1) - 1;
        if (remaining <= 0) this.pending.delete(id);
        else this.pending.set(id, remaining);
      }
    });
  }

  /** 全量刷新：先结算 owed，再逐文件 load；返回解析失败的 ID */
  refresh(): Promise<string[]> {
    return this.enqueue(async () => {
      await this.settleOwed();
      let names: string[];
      try {
        names = await fsp.readdir(this.dir);
      } catch (error) {
        if (!isENOENT(error)) throw error;
        names = [];
      }
      const seen = new Set<string>();
      const broken: string[] = [];
      for (const name of names) {
        const id = this.idFor(name);
        if (id === undefined) continue;
        seen.add(id);
        try {
          await this.load(id);
        } catch {
          broken.push(id);
        }
      }
      for (const id of this.ids()) if (!seen.has(id) && !this.pending.has(id) && !this.owed.has(id)) this.cache.delete(id);
      return broken;
    });
  }

  refreshOne(id: string): Promise<void> {
    return this.enqueue(() => this.load(id));
  }

  /** 磁盘 → cache（owed 未被超越时以本地为准；深度相等跳过） */
  private async load(id: string): Promise<void> {
    const file = this.fileFor(id);
    if (file === undefined || this.pending.has(id)) return;
    const owedEntry = this.owed.get(id);
    const disk = await readStoreEntry(file, this.maxEntryBytes);
    if (this.pending.has(id)) return;
    if (owedEntry !== undefined && this.owed.get(id) === owedEntry) {
      if (this.standing(owedEntry, disk) !== "overtaken") return;
      this.owed.delete(id);
    }
    if (disk === undefined) {
      this.cache.delete(id);
      return;
    }
    if (this.cache.has(id) && isDeepStrictEqual(this.cache.get(id), disk)) return;
    this.cache.set(id, disk as T);
  }

  /** 重试本地未落盘的 owed 写入（多写者竞态按 standing 裁定让位） */
  private async settleOwed(): Promise<void> {
    for (const [id, owedEntry] of [...this.owed]) {
      if (this.pending.has(id)) continue;
      try {
        const disk = await readStoreEntry(owedEntry.file, this.maxEntryBytes);
        if (this.owed.get(id) !== owedEntry || this.pending.has(id)) continue;
        const verdict = this.standing(owedEntry, disk);
        if (verdict === "overtaken") {
          this.owed.delete(id);
          continue;
        }
        if (verdict === "unordered" || owedEntry.localOnly === true) {
          owedEntry.localOnly = true;
          if (owedEntry.value !== undefined && disk !== undefined && owedEntry.orDelete?.(disk as T) === true) await removeStoreFile(owedEntry.file);
          continue;
        }
        try {
          await this.apply(owedEntry.file, owedEntry.value);
          this.owed.delete(id);
        } catch {
          if (owedEntry.value !== undefined && disk !== undefined && owedEntry.orDelete?.(disk as T) === true) await removeStoreFile(owedEntry.file);
        }
      } catch {}
    }
  }

  private async apply(file: string, value: T | undefined): Promise<void> {
    if (value === undefined) {
      await removeStoreFile(file);
      return;
    }
    await fsp.mkdir(this.dir, { recursive: true });
    await atomicWriteFile(file, JSON.stringify(value));
  }

  /** 三态裁定：磁盘未来时间戳→unordered（removesOnly 降级 owed）；disk 更新→overtaken */
  private standing(entry: Pick<OwedEntry<T>, "owedAt" | "removesOnly">, disk: unknown): "owed" | "overtaken" | "unordered" {
    if (disk === undefined) return "owed";
    const updatedAt = entryUpdatedAt(disk);
    if (updatedAt > Date.now() + this.maxFutureMs) return entry.removesOnly ? "owed" : "unordered";
    return updatedAt > entry.owedAt ? "overtaken" : "owed";
  }

  private cacheHolds(id: string, value: T | undefined): boolean {
    return value === undefined ? !this.cache.has(id) : this.cache.get(id) === value;
  }

  async idsOnDisk(): Promise<Set<string>> {
    const names = await fsp.readdir(this.dir).catch((error) => {
      if (isENOENT(error)) return [] as string[];
      throw error;
    });
    return new Set(names.map((name) => this.idFor(name)).filter((id): id is string => id !== undefined));
  }

  private fileFor(id: string): string | undefined {
    if (id.length === 0 || id.length > MAX_STORE_ID_LENGTH || !isSafeFilename(id)) return undefined;
    return path.join(this.dir, id + STORE_FILE_SUFFIX);
  }

  private idFor(name: string): string | undefined {
    if (!name.endsWith(STORE_FILE_SUFFIX)) return undefined;
    const base = name.slice(0, -STORE_FILE_SUFFIX.length);
    return this.fileFor(base) === undefined ? undefined : base;
  }

  /** 串行队列：失败也不阻断后续操作 */
  private enqueue<R>(operation: () => Promise<R>): Promise<R> {
    const result = this.queue.then(operation, operation);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}

// ---------------------------------------------------------------------------
// 书签 schema 与归一化（原始 s6/yWt/bTe/bWt/STe/ETe/vTe/yTe/a6/T6/_Kt）
// ---------------------------------------------------------------------------

/** `s6`：书签错误文案 */
const BOOKMARK_ERRORS = {
  historyOff: "this session has no saved transcript",
  writeFailed: "this session's bookmarks could not be written",
} as const;

const BOOKMARK_UUID_MAX = 128;
const bookmarkUuidSchema = z.string().min(1).max(BOOKMARK_UUID_MAX);
const BOOKMARK_LIST_MAX = 1000;

/** 书签记录（归一化后形态） */
export interface BookmarkRecord {
  uuid: string;
  addedAt: number;
  writtenAt?: number;
}

/** 书签输入（调用方携带字段，经 a6 校验后剥离未知键） */
export type BookmarkInput = Record<string, unknown>;

/** `STe`：uuid 列表形态（≤1000 项且全部过 bTe） */
export function isValidUuidList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= BOOKMARK_LIST_MAX && value.every((item) => bookmarkUuidSchema.safeParse(item).success);
}

/** `ETe`：书签记录 schema（writtenAt 可选、addedAt 必填） */
export const bookmarkRecordSchema = z.object({
  uuid: bookmarkUuidSchema,
  writtenAt: z.number().optional(),
  addedAt: z.number(),
});

/** `vTe`：是否合法书签记录 */
export function isValidBookmarkRecord(value: unknown): boolean {
  return bookmarkRecordSchema.safeParse(value).success;
}

/** `yTe`：排序键（writtenAt ?? addedAt） */
function bookmarkSortKey(record: Pick<BookmarkRecord, "writtenAt" | "addedAt">): number {
  return record.writtenAt ?? record.addedAt;
}

/** `a6`：逐项校验 → uuid 去重 → 按排序键升序 */
export function normalizeBookmarks(value: unknown): BookmarkRecord[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: BookmarkRecord[] = [];
  for (const item of value) {
    const parsed = bookmarkRecordSchema.safeParse(item);
    if (!parsed.success || seen.has(parsed.data.uuid)) continue;
    seen.add(parsed.data.uuid);
    const { writtenAt, ...rest } = parsed.data;
    result.push({ ...rest, ...(writtenAt !== undefined && { writtenAt }) });
  }
  return result.sort((left, right) => bookmarkSortKey(left) - bookmarkSortKey(right));
}

/** `_Kt`：书签文件 schema（bookmarks 为 unknown 数组，item 校验由 a6 承担） */
const bookmarkFileSchema = z.object({
  updatedAt: z.number(),
  projects: z.string().optional(),
  bookmarks: z.array(z.unknown()),
});

export interface BookmarkFile {
  updatedAt: number;
  projects?: string;
  bookmarks: BookmarkRecord[];
}

/** `T6`：书签文件解析（schema 闸 + a6 归一） */
function parseBookmarkFile(entry: unknown): BookmarkFile | undefined {
  const parsed = bookmarkFileSchema.safeParse(entry);
  if (!parsed.success) return undefined;
  const { updatedAt, projects, bookmarks } = parsed.data;
  return { updatedAt, ...(projects !== undefined && { projects }), bookmarks: normalizeBookmarks(bookmarks) };
}

// ---------------------------------------------------------------------------
// transcript 读取原语（原始 pTe/dTe/x6/C6/gTe/_Te/gKt/tke）
// ---------------------------------------------------------------------------

/** `dTe`：剥离行尾 \r */
function stripTrailingCr(line: string): string {
  return line.endsWith("\r") ? line.slice(0, -1) : line;
}

/** `pTe`：文本流 → 行（\n 切分、跨 chunk 缓冲、非字符串 TypeError） */
export async function* transcriptLines(chunks: AsyncIterable<unknown>): AsyncGenerator<string> {
  const pending: string[] = [];
  for await (const chunk of chunks) {
    if (typeof chunk !== "string") throw TypeError("transcriptLines takes text: open the stream with an encoding");
    let start = 0;
    for (let newline = chunk.indexOf("\n"); newline !== -1; newline = chunk.indexOf("\n", start)) {
      pending.push(chunk.slice(start, newline));
      yield stripTrailingCr(pending.join(""));
      pending.length = 0;
      start = newline + 1;
    }
    if (start < chunk.length) pending.push(chunk.slice(start));
  }
  if (pending.length > 0) yield stripTrailingCr(pending.join(""));
}

/** `YTe/w6/C6`：transcript 打开标志（O_RDONLY|O_NONBLOCK|O_NOFOLLOW，win32 归零） */
const TRANSCRIPT_NONBLOCK_FLAG = process.platform === "win32" ? 0 : (fs.constants.O_NONBLOCK ?? 0);
const TRANSCRIPT_NOFOLLOW_FLAG = process.platform === "win32" ? 0 : (fs.constants.O_NOFOLLOW ?? 0);

export function transcriptOpenFlags(): number {
  return fs.constants.O_RDONLY | TRANSCRIPT_NONBLOCK_FLAG | TRANSCRIPT_NOFOLLOW_FLAG;
}

/** `x6`：打开 transcript 句柄（lstat bigint + 打开后 dev/ino 双验；非常规文件 → "none"） */
export async function openTranscriptHandle(transcriptPath: string): Promise<fsp.FileHandle | "none"> {
  let stat: fs.BigIntStats;
  try {
    stat = await fsp.lstat(transcriptPath, { bigint: true });
  } catch (error) {
    if (isENOENT(error)) return "none";
    throw error;
  }
  if (!stat.isFile()) return "none";
  let handle: fsp.FileHandle;
  try {
    handle = await fsp.open(transcriptPath, transcriptOpenFlags());
  } catch (error) {
    if (isENOENT(error) || errnoOf(error) === "ELOOP") return "none";
    throw error;
  }
  try {
    const opened = await handle.stat({ bigint: true });
    if (opened.isFile() && opened.dev === stat.dev && opened.ino === stat.ino) return handle;
  } catch (error) {
    await handle.close().catch(() => {});
    throw error;
  }
  await handle.close().catch(() => {});
  return "none";
}

/** 内存标签名族（cc-memory 变体，原始 fTe/mTe/gWt/hTe） */
const MEMORY_TAG_NAMES = ["cc-memory", "cc_memory", "ccmemory", "CC-MEMORY", "CC_MEMORY", "CCMEMORY"];
const MEMORY_TAG_MIDDLE = `(?:${MEMORY_TAG_NAMES.join("|")})`;
const MEMORY_TAG_PREFIXES = `(?:${MEMORY_TAG_NAMES.flatMap((name) => Array.from(name, (_, index) => name.slice(0, index + 1))).join("|")})`;
const MEMORY_TAG_BODY = "[^>]{0,1024}";
/** `_Wt`：完整闭合的内存标签 */
const MEMORY_TAG_FULL_RE = new RegExp(`</?${MEMORY_TAG_MIDDLE}(?=[\\s/>])${MEMORY_TAG_BODY}>`, "g");

/** `gTe`：剥离内存标签 */
function stripMemoryTags(text: string): string {
  return text.replace(MEMORY_TAG_FULL_RE, "");
}

/** `_Te`：助手文本抽取（text 块拼接 + 内存标签剥离） */
function extractAssistantText(blocks: unknown[]): string {
  return stripMemoryTags(
    blocks.flatMap((block) => {
      if (typeof block !== "object" || block === null) return [];
      const candidate = block as { type?: unknown; text?: unknown };
      return candidate.type === "text" && typeof candidate.text === "string" ? [candidate.text] : [];
    }).join("\n\n"),
  );
}

/** `gKt`：行内书签文本定位（uuid 预筛 → JSON 解析 → assistant content 文本） */
function extractBookmarkTextFromLine(line: string, wanted: Set<string>): { uuid: string; text: string } | undefined {
  const uuidMatches = [...line.matchAll(/"uuid":"([^"]+)"/g)];
  if (!uuidMatches.some((match) => wanted.has(match[1]))) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return;
  }
  const { type, uuid, message } = (parsed ?? {}) as { type?: unknown; uuid?: unknown; message?: { content?: unknown } };
  if (type !== "assistant" || typeof uuid !== "string" || !wanted.has(uuid) || !Array.isArray(message?.content)) return;
  return {
    uuid,
    text: extractAssistantText(
      (message as { content: unknown[] }).content.filter((block) => typeof block === "object" && block !== null && typeof (block as { type?: unknown }).type === "string"),
    ),
  };
}

/** `tke`：transcript 断言（null=无法确认 → 抛错；undefined=无历史 → 原样返回） */
async function requireTranscript(transcript: () => Promise<string | null | undefined>): Promise<string | undefined> {
  const transcriptPath = await transcript();
  if (transcriptPath === null) throw Error("this session's transcript could not be checked");
  return transcriptPath;
}

// ---------------------------------------------------------------------------
// SessionBookmarkStore（原始 nke/dKt/pKt/fKt/mKt/hKt/R6）
// ---------------------------------------------------------------------------

/** `nke`：globalStorage 下书签目录名 */
export const SESSION_BOOKMARKS_DIRNAME = "session-bookmarks";
const BOOKMARK_MAX_ENTRY_BYTES = 1048576;
const BOOKMARK_MAX_FUTURE_MS = 5000;
const BOOKMARK_FIRST_SWEEP_MS = 300000;
const BOOKMARK_SWEEP_INTERVAL_MS = 3600000;
const BOOKMARK_INVALID_AGE_MS = 600000;

interface TranscriptCache {
  file: string;
  size: number;
  mtimeMs: number;
  texts: Map<string, string | null>;
}

/** `R6`：会话书签 store（每会话一个 JSON 文件，跨窗口共享） */
export class SessionBookmarkStore {
  private readonly dir: string;
  private readonly projectsDir: () => string;
  private readonly files: JsonFileStore<unknown>;
  private lastRead: TranscriptCache | undefined;
  private goneLastSweep = new Set<string>();
  private updates: Promise<unknown> = Promise.resolve();

  constructor(dir: string, projectsDir: () => string) {
    this.dir = dir;
    this.projectsDir = projectsDir;
    this.files = new JsonFileStore(dir, BOOKMARK_MAX_FUTURE_MS, BOOKMARK_MAX_ENTRY_BYTES);
  }

  sessionIds(): Promise<Set<string>> {
    return this.files.idsOnDisk();
  }

  async list(sessionId: string, scope: BookmarkScope): Promise<BookmarkRecord[]> {
    const entry = await this.read(sessionId);
    return (await this.mayUse(entry, scope)) ? entry.bookmarks : [];
  }

  /** 串行化更新（前次失败也继续尝试） */
  update(sessionId: string, uuid: string, bookmark: BookmarkInput | undefined, scope: BookmarkScope): Promise<BookmarkRecord[]> {
    const result = this.updates.then(
      () => this.change(sessionId, uuid, bookmark, scope),
      () => this.change(sessionId, uuid, bookmark, scope),
    );
    this.updates = result.catch(() => undefined);
    return result;
  }

  private async change(sessionId: string, uuid: string, bookmark: BookmarkInput | undefined, scope: BookmarkScope): Promise<BookmarkRecord[]> {
    let transcriptPath: string | undefined;
    if (bookmark !== undefined) {
      transcriptPath = await requireTranscript(scope.transcript);
      if (transcriptPath === undefined) throw Error(BOOKMARK_ERRORS.historyOff);
    }
    const entry = await this.read(sessionId);
    if (bookmark === undefined && !(await this.mayUse(entry, scope))) throw Error("bookmarks are not kept for this session");
    const projectsDirPath = this.projectsDir();
    // 归属记录：仅当 transcript 确在当前 projects 目录下才记账（跨项目迁移后不再清扫它）
    const projects =
      transcriptPath === undefined ? entry.projects : isPathUnderWithFold(transcriptPath, projectsDirPath) ? projectsDirPath : undefined;
    const remaining = entry.bookmarks.filter((existing) => existing.uuid !== uuid);
    if (bookmark === undefined && remaining.length === entry.bookmarks.length) return remaining;
    const next = bookmark === undefined ? remaining : normalizeBookmarks([...remaining, { ...bookmark, uuid }]);
    await this.files
      .update(
        sessionId,
        next.length === 0 ? undefined : { updatedAt: Date.now(), ...(projects !== undefined && { projects }), bookmarks: next },
        { keepIfRefused: false },
      )
      .catch((error) => {
        throw Error(BOOKMARK_ERRORS.writeFailed, { cause: error });
      });
    if (bookmark !== undefined) await scope.claim().catch(() => {});
    else if (next.length === 0) await scope.release().catch(() => {});
    return next;
  }

  /** 书签 uuid → 助手回复文本（null=已不在 transcript 中；仅用 scope.transcript） */
  async responses(sessionId: string, ids: string[], scope: Pick<BookmarkScope, "transcript">): Promise<Record<string, string | null>> {
    const bookmarked = new Set((await this.read(sessionId)).bookmarks.map((bookmark) => bookmark.uuid));
    const wanted = ids.filter((id) => bookmarked.has(id));
    const transcriptPath = wanted.length === 0 ? undefined : await scope.transcript();
    if (transcriptPath === null) throw Error("this session's transcript could not be checked");
    const texts = transcriptPath === undefined ? new Map<string, string | null>() : await this.readTexts(transcriptPath, wanted);
    return Object.fromEntries(ids.map((id) => [id, bookmarked.has(id) ? (texts.get(id) ?? null) : null]));
  }

  /** 空书签 / 本窗口持有 / transcript 可达 → 可用 */
  private async mayUse(entry: BookmarkFile, scope: BookmarkScope): Promise<boolean> {
    return entry.bookmarks.length === 0 || scope.owns || (await requireTranscript(scope.transcript)) !== undefined;
  }

  private async read(sessionId: string): Promise<BookmarkFile> {
    await this.files.refreshOne(sessionId);
    const entry = this.files.get(sessionId);
    if (entry === undefined) return { updatedAt: 0, bookmarks: [] };
    const parsed = parseBookmarkFile(entry);
    if (parsed === undefined) throw Error("this session's bookmark file cannot be read");
    return parsed;
  }

  /** 清扫：损坏文件（两轮确认）+ 项目已消失的归属文件 */
  async sweep(): Promise<void> {
    const broken = await this.files.refresh().catch(() => undefined);
    if (broken === undefined) return;
    const invalid = new Set<string>();
    const projectsDirPath = this.projectsDir();
    const transcriptSessionIds = await this.transcriptIds(projectsDirPath);
    for (const id of new Set([...this.files.ids(), ...broken])) {
      if (broken.includes(id)) {
        await this.removeIfStillInvalid(id, { emptyOnly: true });
        continue;
      }
      const entry = this.files.get(id);
      const parsed = parseBookmarkFile(entry);
      if (parsed === undefined) {
        if (entry !== undefined) await this.removeIfStillInvalid(id);
        continue;
      }
      if (transcriptSessionIds === undefined || parsed.projects === undefined || !isSamePath(parsed.projects, projectsDirPath) || transcriptSessionIds.has(id.toLowerCase())) continue;
      invalid.add(id);
      if (!this.goneLastSweep.has(id)) continue;
      await this.files.refreshOne(id).catch(() => undefined);
      if (parseBookmarkFile(this.files.get(id))?.updatedAt === parsed.updatedAt) {
        await this.files.update(id, undefined).catch(() => undefined);
      }
    }
    this.goneLastSweep = invalid;
  }

  /** projects 目录下各项目的 transcript 会话 id 集（探测失败 → undefined，保守跳过） */
  private async transcriptIds(projectsDirPath: string): Promise<Set<string> | undefined> {
    const ids = new Set<string>();
    try {
      for (const dirent of await fsp.readdir(projectsDirPath, { withFileTypes: true })) {
        if (!dirent.isDirectory() && !dirent.isSymbolicLink()) continue;
        const projectDir = path.join(projectsDirPath, dirent.name);
        // `qd` 等价探测：safeFs 检查器 + 字符串锚定，防符号链接逃逸
        if (await isPathUnsafeAsyncDetailed(projectDir)) return undefined;
        if (!isPathWithinDirectory(projectDir, projectsDirPath)) return undefined;
        let names: string[];
        try {
          names = await fsp.readdir(projectDir);
        } catch (error) {
          if (errnoOf(error) === "ENOTDIR" && (await fsp.stat(projectDir).then((stat) => !stat.isDirectory(), () => false))) continue;
          return undefined;
        }
        for (const name of names) if (name.endsWith(".jsonl")) ids.add(name.slice(0, -6).toLowerCase());
      }
    } catch {
      return undefined;
    }
    return ids.size === 0 ? undefined : ids;
  }

  /** 损坏/空文件清理（emptyOnly 时仅限 0 字节；10min mtime 宽限） */
  private async removeIfStillInvalid(sessionId: string, { emptyOnly = false }: { emptyOnly?: boolean } = {}): Promise<void> {
    const file = path.join(this.dir, `${sessionId}.json`);
    const stat = await fsp.lstat(file).catch(() => undefined);
    if (emptyOnly && stat?.size !== 0) return;
    if (stat !== undefined && Date.now() - stat.mtimeMs >= BOOKMARK_INVALID_AGE_MS) {
      await this.files.update(sessionId, undefined).catch(() => undefined);
    }
  }

  /** 启动清扫：5min 后首扫，此后每小时；返回取消函数 */
  startSweeps(): () => void {
    let interval: NodeJS.Timeout | undefined;
    const timer = setTimeout(() => {
      void this.sweep();
      interval = setInterval(() => void this.sweep(), BOOKMARK_SWEEP_INTERVAL_MS);
      interval.unref?.();
    }, BOOKMARK_FIRST_SWEEP_MS);
    timer.unref?.();
    return () => {
      clearTimeout(timer);
      if (interval !== undefined) clearInterval(interval);
    };
  }

  /** 书签 uuid → 回复文本（size+mtime 指纹缓存；未命中行记 null） */
  async readTexts(transcriptPath: string, ids: string[]): Promise<Map<string, string | null>> {
    const handle = await openTranscriptHandle(transcriptPath);
    if (handle === "none") throw Error("the transcript is not a regular file");
    try {
      const stat = await handle.stat();
      const cached = this.lastRead;
      const texts =
        cached !== undefined && cached.file === transcriptPath && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs
          ? cached.texts
          : new Map<string, string | null>();
      const missing = new Set(ids.filter((id) => !texts.has(id)));
      if (missing.size > 0) {
        const stream = handle.createReadStream({ encoding: "utf8", autoClose: false });
        try {
          for await (const line of transcriptLines(stream)) {
            const found = extractBookmarkTextFromLine(line, missing);
            if (found !== undefined) {
              texts.set(found.uuid, found.text);
              missing.delete(found.uuid);
              if (missing.size === 0) break;
            }
          }
        } finally {
          stream.destroy();
        }
        for (const id of missing) texts.set(id, null);
      }
      this.lastRead = { file: transcriptPath, size: stat.size, mtimeMs: stat.mtimeMs, texts };
      return texts;
    } finally {
      await handle.close().catch(() => {});
    }
  }
}

// ---------------------------------------------------------------------------
// 会话权限模式 store 常量与工厂（原始 bKt/SKt/rke/I6 构造）
// ---------------------------------------------------------------------------

/** `bKt`：globalStorage 下权限模式目录名 */
export const SESSION_PERMISSION_MODES_DIRNAME = "session-permission-modes";
/** `SKt`：模式条目字节上限 */
export const SESSION_MODE_MAX_ENTRY_BYTES = 4096;
/** `EKt`：模式条目未来时间容忍（原 I6 构造 new Vx(…, EKt, SKt)） */
export const SESSION_MODE_MAX_FUTURE_MS = 5000;

/** `Vx` 模式 store 工厂（原 I6 构造：new Vx(globalStorage/<bKt>, rke, SKt)） */
export function createSessionModeStore(dir: string): SessionModeStoreLike {
  const store = new JsonFileStore<unknown>(dir, SESSION_MODE_MAX_FUTURE_MS, SESSION_MODE_MAX_ENTRY_BYTES);
  return {
    refresh: () => store.refresh(),
    refreshOne: (id) => store.refreshOne(id),
    ids: () => store.ids(),
    get: (id) => store.get(id) as SessionModeRecord | undefined,
    revision: (id) => store.revision(id),
    update: (id, value, options) => store.update(id, value, options as StoreUpdateOptions<unknown>),
  };
}

/** `R6` 书签 store 工厂（原 I6 构造：new R6(globalStorage/<nke>, aD=projectsDir)；
 * responses 为原 I6 的三参直通（sessionId, uuids, scope——仅用 scope.transcript） */
export function createBookmarkStore(dir: string, projectsDir: () => string): {
  startSweeps(): { dispose(): void };
  list(projectKey: string, scope: BookmarkScope): Promise<unknown>;
  update(projectKey: string, sessionId: string, value: unknown, scope: BookmarkScope): Promise<unknown>;
  responses(projectKey: string, uuids: unknown, scope: Pick<BookmarkScope, "transcript">): Promise<unknown>;
  sessionIds(): Promise<Set<string>>;
} {
  const store = new SessionBookmarkStore(dir, projectsDir);
  return {
    startSweeps: () => {
      const stop = store.startSweeps();
      return { dispose: () => stop() };
    },
    list: (projectKey, scope) => store.list(projectKey, scope),
    update: (projectKey, sessionId, value, scope) => store.update(projectKey, sessionId, value as BookmarkInput | undefined, scope),
    responses: (projectKey, uuids, scope) => store.responses(projectKey, uuids as string[], scope),
    sessionIds: () => store.sessionIds(),
  };
}

/**
 * ExtensionStateDeps 工厂接线器：globalStorage → 模式 store + 书签 store。
 * projectsDir 取 CLI 侧 transcript 目录（~/.claude/projects），供书签清扫核对会话存续。
 */
export function wireExtensionStateStores(globalStoragePath: string): {
  createSessionModeStore(): SessionModeStoreLike;
  createBookmarkStore(): ReturnType<typeof createBookmarkStore>;
} {
  return {
    createSessionModeStore: () => createSessionModeStore(path.join(globalStoragePath, SESSION_PERMISSION_MODES_DIRNAME)),
    createBookmarkStore: () => createBookmarkStore(path.join(globalStoragePath, SESSION_BOOKMARKS_DIRNAME), projectsDir),
  };
}
