/**
 * transcriptRead.ts —— JSONL transcript 读取层：head/tail 快照、用户消息定位、
 * cwd 搬迁检测、storage 后端扫描、projects 目录推导、compact_boundary 裁剪加载、
 * 以及网络路径（symlink/automount）安全游走。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [25945-25967]  分页遍历器（物理位置在 gCe 之后）du → paginateEntries（_Ce 默认页数）
 *   - [26266-26276]  后端 head/tail 读取        tGt → readHeadTailFromBackend / wCe → bytesToUtf8
 *   - [26277-26351]  内容探测                   S3 → detectTranscriptHasMessages、
 *                    sGt/LCe、lGt → scanBackendForMessages、CCe、NCe
 *   - [26352-26390]  后端 listEntries 缓存代理  E3 → cacheBackendListEntriesProxy
 *   - [26391-26424]  head/tail 快照             pu → readHeadTailSnapshot / MCe → readHeadTailFromSource
 *   - [26425-26513]  projects 目录推导          cGt/Qb/eS/Df/xCe/UCe/FCe/wg/po/Cg/v3/xx/$Ce/fu/w3
 *   - [26514-26571]  cwd 搬迁检测               AD → isCwdRelocatedInDir、BCe、uGt
 *   - [26572-26722]  目录/后端解析              pc/dGt/TD/C3/pGt/tS
 *   - [26774-26967]  compact_boundary 裁剪加载  zCe/vg/SD/ACe/TCe/kCe/RCe/OCe/_Gt/GCe
 *   - [26968-27007]  $o 装配（常量 + x3 依赖）
 *   - [27008-27147]  网络路径安全游走           T3 模块：SGt/RD/A3/qCe
 *
 * 原始压缩符号 → 新命名对照：
 *   du   → paginateEntries              _Ce  → DEFAULT_MAX_PAGES          tGt → readHeadTailFromBackend
 *   wCe  → bytesToUtf8                  S3   → detectTranscriptHasMessages
 *   sGt  → isUserOrAssistantBytes       LCe  → transcriptScopeProjectKey  lGt → scanBackendForMessages
 *   CCe  → isEnoentError                NCe  → listOptionsForScan         E3  → cacheBackendListEntriesProxy
 *   pu   → readHeadTailSnapshot         MCe  → readHeadTailFromSource     cGt → projectHash36
 *   cK   → stringHash32（@16891，本地还原）Qb  → sanitizeProjectKey         eS  → deriveProjectDirName
 *   Df   → normalizePathForCompare      xCe  → isCaseVariantOf            UCe → isRelocatedCwdRealpath
 *   FCe  → isPathExcludedByPrefixes     wg   → isCaseInsensitivePlatform  po  → projectsDir
 *   Cg   → primaryProjectDirName        v3   → legacyProjectDirName       xx  → projectDirFor
 *   $Ce  → projectKeyFromProjectsChild  fu   → realpathOrInput            w3  → driveRelativeCandidates
 *   AD   → isCwdRelocatedInDir          BCe  → snapshotMatchesCwd         uGt → scanBackendProjectForCwd
 *   pc   → findProjectDirs              dGt  → findProjectDirsViaBackend  TD  → listTranscriptProjectKeys
 *   C3   → matchProjectDirsFromKeys     pGt  → findWorktreeProjectDirs    tS  → resolveTranscriptFile
 *   zCe  → parseCompactBoundaryLine     vg   → appendToSnapshot           SD  → matchesBytesAt
 *   ACe  → processCarryBoundary         TCe  → processChunkBoundaries     kCe → recordLastSnapshot
 *   RCe  → saveCarry                    OCe  → finalizeSnapshot
 *   _Gt  → readAllTranscriptRecords     GCe  → readTranscriptForLoad
 *   gie  → isByteViewUnsupportedError   srt  → BYTE_VIEW_UNSUPPORTED（@5392）
 *   Eg   → fsSync  Uo → fsPromises  Oi → pathMod  PCe → readlineMod
 *   pl   → HEAD_TAIL_WINDOW_BYTES(65536)   Xzt → SDK_ENTRYPOINTS   Jzt → SESSION_UUID_RE
 *   vCe  → SNAPSHOT_OPEN_FLAGS          nGt → SCAN_FIRST_PAGE_BYTES(65536)  rGt → SCAN_PAGE_BYTES(4 MiB)
 *   oGt  → USER_MARKER  iGt → ASSISTANT_MARKER  aGt → SCAN_MAX_PAGES(1e4)  Yd → MAX_PROJECT_DIR_NAME(200)
 *   HCe  → LOAD_PAGE_BYTES(1 MiB)       jCe → LOAD_PAGE_LIMIT(5 MiB，声明未用)  fGt → COMPACT_BOUNDARY_MARKER
 *   ED   → ATTRIBUTION_SNAPSHOT_PREFIX  mGt → SYSTEM_TYPE_PREFIX  Cx → LF_BYTE(10)  hGt → LF_BYTES
 *   gGt → BOUNDARY_LOOKBACK(256)        kD  → FILE_HISTORY_BACKUP_RE
 *   Ms   → cachedConfigDir（../core/stringSanitize @5671 同体）
 *   Fie  → cachedProjectDirName（../core/stringSanitize @5673 同体）
 *   pr   → normalizePathDarwin          jn  → isDisklessSession（../core/sessionContext）
 *   ge   → getErrorCodeFromUnknown（../core/pathSafety）
 *   i2   → isSpecialDevicePath          o2  → isDarwinNfsMountPath   Ed → containsParentSegment
 *   uw   → isDeviceOrNetworkMountPath（均 ../core/pathSafety）
 *   SGt  → pathSplitRegex               RD  → isNetworkPathForPlatform
 *   A3   → describeNetworkPathRisk      qCe → walkPathForNetworkTargets
 *   WCe  → MAX_SYMLINK_HOPS(40)         EGt/vGt/KCe → 风险文案（逐字）  wGt → DRIVE_LETTER_NO_SEP_RE
 *   CGt  → DEVICE_PREFIXED_DRIVE_RE     Ax  → fsPromises  us → pathMod
 *   lt   → PerObjectMemo（本区间仅 x3 装配依赖，未直接使用）
 *
 * [还原省略] x3 模块装配（@27000-27007：Ln/Md/fw/Fr/Ar/gCe/$o 的 init 依赖声明）。
 */

import { constants as fsConstants } from "fs";
import * as fsPromises from "fs/promises";
import * as pathMod from "path";
import * as readlineMod from "readline";
import {
  containsParentSegment,
  getErrorCodeFromUnknown,
  isDarwinNfsMountPath,
  isDeviceOrNetworkMountPath,
  isSpecialDevicePath,
} from "../core/pathSafety";
import { isDisklessSession, normalizePathDarwin } from "../core/sessionContext";
import { cachedConfigDir, cachedProjectDirName } from "../core/stringSanitize";

// ---------------------------------------------------------------------------
// 存储后端的结构化鸭子类型（与 storage 后端批次对齐；动态形参按 any 还原）
// ---------------------------------------------------------------------------

/** 任意命名空间 key/scope 对象。 */
export type StorageKeyObject = { namespace: string; [field: string]: unknown };

/** listEntries 查询（命名空间 + 可选维度）。 */
export interface StorageListQuery {
  namespace: string;
  [field: string]: unknown;
}

/** listEntries 选项（游标 + 统计跳过开关）。 */
export interface StorageListOptions {
  cursor?: string;
  skipScopeStats?: boolean;
  skipKeyStats?: boolean;
  [field: string]: unknown;
}

/** read/readRecords/stat/statStream 统一结果形态（判别联合）。 */
export type StorageResult =
  | { ok: true; value: any }
  | { ok: false; error: { code: string; [field: string]: unknown } };

/** 后端门面：本区间用到的最小成员面。 */
export interface TranscriptStorageBackend {
  read(requests: unknown[]): Promise<StorageResult>;
  readRecords(key: unknown, options: unknown): Promise<StorageResult>;
  statStream(key: unknown): Promise<StorageResult>;
  stat(key: unknown): Promise<StorageResult>;
  listEntries(query: StorageListQuery, options?: StorageListOptions): Promise<StorageResult>;
  [member: string]: unknown;
}

/** head/tail 快照（文件或后端来源共用）。 */
export interface HeadTailSnapshot {
  mtime: number;
  size: number;
  head: string;
  tail: string;
}

/** hoverRest（tengu_hover_rest）选项：内容经后端读取。 */
export interface HoverRestOptions {
  hoverRestOn: boolean;
  source: {
    backend: TranscriptStorageBackend;
    key?: unknown;
    transcriptKey?: (projectKey: string, sessionId: string) => unknown;
    isKeySegment?: (value: string) => boolean;
    [field: string]: unknown;
  };
  [field: string]: unknown;
}

/**
 * 实路径 rest 选项（eGt 的产物形态，fu/UCe 消费）：realPath 为源对象携带的
 * 实路径解析器。
 */
export interface RealPathRestOptions {
  hoverRestOn: boolean;
  realPath: (pathText: string) => Promise<{ ok: boolean; value: { found: boolean; path: string } }>;
}

// ---------------------------------------------------------------------------
// [25945-25967] du → paginateEntries（通用分页遍历器；物理位置在 gCe 之后，
// 主要消费方为本文件，故随本文件还原）
// ---------------------------------------------------------------------------

const DEFAULT_MAX_PAGES = 1e4;

export type PageFetchResult =
  | { ok: true; value: { items: unknown[]; cursor?: string } }
  | { ok: false; error: unknown };
// StorageResult 可逐成员赋给 PageFetchResult（value: any / error: {code}），
// 故后端 listEntries 的返回可直接传入 paginateEntries。

export type PaginationOutcome =
  | { status: "done" }
  | { status: "capped" }
  | { status: "error"; error: unknown };

/**
 * du → paginateEntries：逐页拉取直到 done/capped/maxPages/budget 耗尽/until 命中。
 */
export async function paginateEntries(
  fetchPage: (cursor: string | undefined) => Promise<PageFetchResult>,
  onPage: (items: unknown[]) => void | Promise<void>,
  options?: { maxPages?: number; budget?: { pagesLeft: number }; until?: () => boolean },
): Promise<PaginationOutcome> {
  const maxPages = Math.max(1, Math.floor(options?.maxPages ?? DEFAULT_MAX_PAGES));
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    if (options?.budget !== undefined) {
      if (options.budget.pagesLeft < 1) return { status: "capped" };
      options.budget.pagesLeft--;
    }
    const result = await fetchPage(cursor);
    if (!result.ok) return { status: "error", error: result.error };
    await onPage(result.value.items);
    if (options?.until?.()) return { status: "done" };
    cursor = result.value.cursor;
    if (!cursor) return { status: "done" };
  }
  return { status: "capped" };
}

// ---------------------------------------------------------------------------
// $o 模块常量（@26968-26999）
// ---------------------------------------------------------------------------

/** pl：head/tail 快照窗口（64 KiB）。 */
export const HEAD_TAIL_WINDOW_BYTES = 65536;

/** Xzt：SDK 类入口白名单（vD 使用）。 */
export const SDK_ENTRYPOINTS: Set<string> = new Set(["sdk-cli", "sdk-ts", "sdk-py"]);

/** Jzt：会话 UUID 正则。 */
export const SESSION_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * vCe → SNAPSHOT_OPEN_FLAGS：快照打开标志；非 win32 追加 O_NOFOLLOW | O_NONBLOCK。
 */
export const SNAPSHOT_OPEN_FLAGS =
  process.platform === "win32"
    ? fsConstants.O_RDONLY
    : fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW | fsConstants.O_NONBLOCK;

/** oGt / iGt：内容探测标记字节串。 */
const USER_MARKER = Buffer.from('"type":"user"');
const ASSISTANT_MARKER = Buffer.from('"type":"assistant"');

/** aGt：后端内容扫描的最大分页轮数。 */
const SCAN_MAX_PAGES = 1e4;

/** nGt：扫描首页字节上限（64 KiB）。 */
const SCAN_FIRST_PAGE_BYTES = 65536;

/** rGt：扫描后续页字节上限（4 MiB）。 */
const SCAN_PAGE_BYTES = 4194304;

/** Yd：项目目录名前缀上限（200）。 */
export const MAX_PROJECT_DIR_NAME = 200;

/** HCe：加载分页字节（1 MiB）。 */
const LOAD_PAGE_BYTES = 1048576;

// jCe（5242880）在原模块声明为 LOAD_PAGE_LIMIT，未在区间内使用 —— 保留声明。
const LOAD_PAGE_LIMIT = 5242880;
void LOAD_PAGE_LIMIT;

/** fGt：compact_boundary 标记字节串。 */
const COMPACT_BOUNDARY_MARKER = Buffer.from('"compact_boundary"');

/** ED / mGt：边界行首前缀。 */
const ATTRIBUTION_SNAPSHOT_PREFIX = Buffer.from('{"type":"attribution-snapshot"');
const SYSTEM_TYPE_PREFIX = Buffer.from('{"type":"system"');

/** Cx：LF 字节；hGt：单字节 LF 缓冲。 */
const LF_BYTE = 10;
const LF_BYTES = Buffer.from([LF_BYTE]);

/** gGt：boundary 前向回看窗口。 */
const BOUNDARY_LOOKBACK = 256;

/** kD：fileHistory 备份文件名正则（hex hash @v 版本）。 */
export const FILE_HISTORY_BACKUP_RE = /^[0-9a-f]{16}(?:[0-9a-f]{48})?@v\d+$/;

// ---------------------------------------------------------------------------
// [26266-26276] tGt/wCe：后端 head/tail 读取
// ---------------------------------------------------------------------------

/** wCe → bytesToUtf8。 */
export function bytesToUtf8(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("utf8");
}

/** tGt → readHeadTailFromBackend：一次 read 取 head(64KiB) + tail(64KiB)。 */
export async function readHeadTailFromBackend(
  source: { backend: TranscriptStorageBackend; key?: unknown },
): Promise<{ head: string; tail: string; mtimeMs: any; totalBytes: any } | null> {
  const { backend, key } = source;
  try {
    const result = await backend.read([
      { key, offset: 0, length: HEAD_TAIL_WINDOW_BYTES },
      { key, tail: HEAD_TAIL_WINDOW_BYTES },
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

// ---------------------------------------------------------------------------
// [26277-26351] 内容探测（S3/sGt/LCe/lGt/CCe/NCe）
// ---------------------------------------------------------------------------

/** sGt → isUserOrAssistantBytes：字节块是否含 user/assistant 标记。 */
export function isUserOrAssistantBytes(chunk: Buffer): boolean {
  return chunk.includes(USER_MARKER) || chunk.includes(ASSISTANT_MARKER);
}

/** CCe → isEnoentError。 */
export function isEnoentError(error: unknown): boolean {
  return error !== null && typeof error === "object" && "code" in error && (error as { code: unknown }).code === "ENOENT";
}

/** NCe → listOptionsForScan：扫描用 listEntries 选项。 */
export function listOptionsForScan(cursor: string | undefined): StorageListOptions {
  return { skipScopeStats: true, skipKeyStats: true, ...(cursor !== undefined && { cursor }) };
}

/** LCe → transcriptScopeProjectKey：仅接受无 sessionId 的 transcript scope 且通过 segment 校验。 */
export function transcriptScopeProjectKey(entry: any, isKeySegment: (value: string) => boolean): string | undefined {
  if (
    entry.kind !== "scope" ||
    entry.scope.namespace !== "transcript" ||
    entry.scope.projectKey === undefined ||
    entry.scope.sessionId !== undefined ||
    !isKeySegment(entry.scope.projectKey)
  ) {
    return;
  }
  return entry.scope.projectKey;
}

/**
 * lGt → scanBackendForMessages：按前向分页扫描记录流，判断是否含 user/assistant。
 * 返回 "has" / "none" / "unknown"。
 */
export async function scanBackendForMessages(
  source: { backend: TranscriptStorageBackend; key?: unknown },
  matcher: (chunk: Buffer) => boolean = isUserOrAssistantBytes,
): Promise<"has" | "none" | "unknown"> {
  const { backend, key } = source;
  let fromSeq: number | undefined;
  let sawTruncated = false;
  let recordCount = 0;
  let pages = 0;
  try {
    for (;;) {
      if (++pages > SCAN_MAX_PAGES) return "unknown";
      const page = await backend.readRecords(key, {
        order: "forward",
        maxBytes: fromSeq === undefined ? SCAN_FIRST_PAGE_BYTES : SCAN_PAGE_BYTES,
        ...(fromSeq !== undefined && { fromSeq }),
      });
      if (!page.ok) return page.error.code === "NotFound" ? "none" : "unknown";
      recordCount += page.value.items.length;
      for (const item of page.value.items) {
        const chunk = Buffer.from(item.data.buffer, item.data.byteOffset, item.data.byteLength);
        if (matcher(chunk)) return "has";
        if (item.truncated === true) sawTruncated = true;
      }
      const nextSeq = page.value.nextSeq;
      if (nextSeq === undefined) {
        if (sawTruncated) return "unknown";
        if (page.value.items.length === 0 && fromSeq !== undefined) return "unknown";
        const stats = await backend.statStream(key);
        if (!stats.ok) return stats.error.code === "NotFound" ? "none" : "unknown";
        return stats.value.recordCount > recordCount ? "unknown" : "none";
      }
      if (fromSeq !== undefined && nextSeq <= fromSeq) return "unknown";
      fromSeq = nextSeq;
    }
  } catch {
    return "unknown";
  }
}

/**
 * S3 → detectTranscriptHasMessages：文件路径版本 —— lstat → readline 逐行，
 * 首个 user/assistant 行即 "has"。
 */
export async function detectTranscriptHasMessages(
  filePath: string,
  hover?: HoverRestOptions,
): Promise<"has" | "none" | "unknown"> {
  if (hover !== undefined && hover.hoverRestOn) return scanBackendForMessages(hover.source);
  try {
    if (!(await fsPromises.lstat(filePath)).isFile()) return "none";
  } catch (error) {
    return isEnoentError(error) ? "none" : "unknown";
  }
  let handle: fsPromises.FileHandle;
  try {
    handle = await fsPromises.open(filePath, "r");
  } catch (error) {
    return isEnoentError(error) ? "none" : "unknown";
  }
  try {
    const lines = readlineMod.createInterface({ input: handle.createReadStream() });
    for await (const line of lines) {
      if (line.includes('"type":"user"') || line.includes('"type":"assistant"')) {
        lines.close();
        return "has";
      }
    }
    return "none";
  } catch {
    return "unknown";
  } finally {
    await handle.close().catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// [26352-26390] E3 → cacheBackendListEntriesProxy
// ---------------------------------------------------------------------------

/**
 * E3 → cacheBackendListEntriesProxy：包一层 Proxy，仅对
 * `listEntries({namespace:"transcript", 无 projectKey}, 仅 cursor/统计开关)` 的
 * 调用按 (cursor, skipScopeStats, skipKeyStates) 键做共享 Promise 缓存；失败即失效。
 */
export function cacheBackendListEntriesProxy<T extends { backend: TranscriptStorageBackend }>(
  source: T,
): T {
  const cache = new Map<string, Promise<StorageResult>>();
  const proxiedBackend = new Proxy(source.backend, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop !== "listEntries") return typeof value === "function" ? (value as () => unknown).bind(target) : value;
      return (query: StorageListQuery, options?: StorageListOptions) => {
        if (
          !(
            query.namespace === "transcript" &&
            !("projectKey" in query) &&
            Object.keys(options ?? {}).every(
              (key) => key === "cursor" || key === "skipScopeStats" || key === "skipKeyStats",
            )
          )
        ) {
          return target.listEntries(query, options);
        }
        const cacheKey = [options?.cursor ?? "", options?.skipScopeStats, options?.skipKeyStats]
          .map(String)
          .join("\x00");
        let shared = cache.get(cacheKey);
        if (shared === undefined) {
          shared = target.listEntries(query, options);
          cache.set(cacheKey, shared);
          const invalidate = () => {
            cache.delete(cacheKey);
          };
          shared.then(
            (result) => {
              if (!result.ok) invalidate();
            },
            invalidate,
          );
        }
        return shared;
      };
    },
  });
  return { ...source, backend: proxiedBackend };
}

// ---------------------------------------------------------------------------
// [26391-26424] pu/MCe：head/tail 快照
// ---------------------------------------------------------------------------

/** MCe → readHeadTailFromSource：后端来源 → HeadTailSnapshot。 */
export async function readHeadTailFromSource(source: {
  backend: TranscriptStorageBackend;
  key?: unknown;
}): Promise<HeadTailSnapshot | null> {
  const read = await readHeadTailFromBackend(source);
  if (read === null) return null;
  return { mtime: Math.trunc(read.mtimeMs), size: read.totalBytes, head: read.head, tail: read.tail };
}

/**
 * pu → readHeadTailSnapshot：文件版本。win32（vCe 退化为 O_RDONLY）时先 lstat 校验。
 * 头 64KiB + 尾 64KiB。
 */
export async function readHeadTailSnapshot(filePath: string, hover?: HoverRestOptions): Promise<HeadTailSnapshot | null> {
  if (hover !== undefined && hover.hoverRestOn) return readHeadTailFromSource(hover.source);
  try {
    if (SNAPSHOT_OPEN_FLAGS === fsConstants.O_RDONLY) {
      if (!(await fsPromises.lstat(filePath)).isFile()) return null;
    }
    const handle = await fsPromises.open(filePath, SNAPSHOT_OPEN_FLAGS);
    try {
      const stats = await handle.stat();
      if (!stats.isFile()) return null;
      const headBuf = Buffer.allocUnsafe(HEAD_TAIL_WINDOW_BYTES);
      const headRead = await handle.read(headBuf, 0, HEAD_TAIL_WINDOW_BYTES, 0);
      if (headRead.bytesRead === 0) return null;
      const head = headBuf.toString("utf8", 0, headRead.bytesRead);
      const tailOffset = Math.max(0, stats.size - HEAD_TAIL_WINDOW_BYTES);
      let tail = head;
      if (tailOffset > 0) {
        const tailRead = await handle.read(headBuf, 0, HEAD_TAIL_WINDOW_BYTES, tailOffset);
        tail = headBuf.toString("utf8", 0, tailRead.bytesRead);
      }
      return { mtime: stats.mtime.getTime(), size: stats.size, head, tail };
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// [26425-26513] projects 目录推导
// ---------------------------------------------------------------------------

/** cK（@16891）→ stringHash32：`(h << 5) - h + char` 的 32 位滚动哈希（本地还原）。 */
function stringHash32(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index++) hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
  return hash;
}

/** cGt → projectHash36：|hash| 的 36 进制串。 */
export function projectHash36(projectPath: string): string {
  return Math.abs(stringHash32(projectPath)).toString(36);
}

/** Qb → sanitizeProjectKey：非字母数字 → "-"。 */
export function sanitizeProjectKey(projectPath: string): string {
  return projectPath.replace(/[^a-zA-Z0-9]/g, "-");
}

/** eS → deriveProjectDirName：净化名 ≤200 直接用；否则截断 + "-" + hash36。 */
export function deriveProjectDirName(projectPath: string): string {
  const sanitized = sanitizeProjectKey(projectPath);
  if (sanitized.length <= MAX_PROJECT_DIR_NAME) return sanitized;
  return `${sanitized.slice(0, MAX_PROJECT_DIR_NAME)}-${projectHash36(projectPath)}`;
}


/** Df → normalizePathForCompare：反斜杠归一，win 下再小写。 */
export function normalizePathForCompare(pathText: string, caseFold: boolean): string {
  const slashed = pathText.replaceAll("\\", "/");
  return caseFold ? slashed.toLowerCase() : slashed;
}

/** xCe → isCaseVariantOf：净化名等值（按大小写不敏感）但原始路径不等值。 */
export function isCaseVariantOf(pathA: string, pathB: string, caseFold: boolean): boolean {
  const nfcA = normalizePathDarwin(pathA);
  const nfcB = normalizePathDarwin(pathB);
  const fold = (value: string) => (caseFold ? value.toLowerCase() : value);
  if (fold(sanitizeProjectKey(nfcA)) !== fold(sanitizeProjectKey(nfcB))) return false;
  return normalizePathForCompare(nfcA, caseFold) !== normalizePathForCompare(nfcB, caseFold);
}

/**
 * UCe → isRelocatedCwdRealpath：实路径维度确认 cwd 搬迁（网络路径、排除路径、
 * 实路径不可达均判否）。
 */
export async function isRelocatedCwdRealpath(
  cwdPath: string,
  candidatePath: string,
  caseFold: boolean,
  isExcluded: (pathText: string) => Promise<boolean> | boolean,
  realPathOptions?: RealPathRestOptions,
): Promise<boolean> {
  if (!isCaseVariantOf(cwdPath, candidatePath, caseFold)) return false;
  if (isDeviceOrNetworkMountPath(cwdPath) || isDeviceOrNetworkMountPath(candidatePath)) return false;
  if ((await isExcluded(cwdPath)) || (await isExcluded(candidatePath))) return false;
  let realCwd: string;
  try {
    if (realPathOptions !== undefined && realPathOptions.hoverRestOn) {
      const real = await realPathOptions.realPath(cwdPath);
      if (!real.ok || !real.value.found) return false;
      realCwd = normalizePathDarwin(real.value.path);
    } else {
      realCwd = normalizePathDarwin(await fsPromises.realpath(cwdPath));
    }
  } catch {
    return false;
  }
  const realCandidate = await realpathOrInput(candidatePath, realPathOptions);
  return isCaseVariantOf(realCwd, realCandidate, caseFold);
}

/** FCe → isPathExcludedByPrefixes：路径等于或位于任一前缀之下。 */
export function isPathExcludedByPrefixes(pathText: string, prefixes: string[] | undefined, caseFold: boolean): boolean {
  if (prefixes === undefined) return false;
  const folded = normalizePathForCompare(normalizePathDarwin(pathText), caseFold);
  return prefixes.some((prefix) => {
    const foldedPrefix = normalizePathForCompare(normalizePathDarwin(prefix), caseFold);
    return folded === foldedPrefix || folded.startsWith(foldedPrefix.endsWith("/") ? foldedPrefix : foldedPrefix + "/");
  });
}

/** wg → isCaseInsensitivePlatform：win32 或 darwin。 */
export function isCaseInsensitivePlatform(): boolean {
  return process.platform === "win32" || process.platform === "darwin";
}

/** po → projectsDir：<config>/projects（Ms → cachedConfigDir）。 */
export function projectsDir(): string {
  return pathMod.join(cachedConfigDir(), "projects");
}

/** Cg → primaryProjectDirName：显式覆盖名优先，否则 deriveProjectDirName（Fie → cachedProjectDirName）。 */
export function primaryProjectDirName(projectPath: string): string {
  return cachedProjectDirName() ?? deriveProjectDirName(projectPath);
}

/** v3 → legacyProjectDirName：主名派生式与主名不同时返回派生式（legacy 目录名）。 */
export function legacyProjectDirName(projectPath: string): string | undefined {
  const derived = deriveProjectDirName(projectPath);
  return derived === primaryProjectDirName(projectPath) ? undefined : derived;
}

/** xx → projectDirFor：<projectsDir>/<primaryName>。 */
export function projectDirFor(projectPath: string, baseDir: string = projectsDir()): string {
  return pathMod.join(baseDir, primaryProjectDirName(projectPath));
}

/** $Ce → projectKeyFromProjectsChild：目录直接位于 projectsDir 下且段名校验通过时返回段名。 */
export function projectKeyFromProjectsChild(
  dirPath: string,
  isKeySegment: (value: string) => boolean,
): string | undefined {
  const segment = pathMod.basename(dirPath);
  return pathMod.dirname(dirPath) === projectsDir() && isKeySegment(segment) ? segment : undefined;
}

/** fu → realpathOrInput：realpath 失败/hover 关闭时回退输入路径（恒 NFC）。 */
export async function realpathOrInput(pathText: string, realPathOptions?: RealPathRestOptions): Promise<string> {
  try {
    if (realPathOptions !== undefined && realPathOptions.hoverRestOn) {
      const real = await realPathOptions.realPath(pathText);
      return normalizePathDarwin(real.ok && real.value.found ? real.value.path : pathText);
    }
    return normalizePathDarwin(await fsPromises.realpath(pathText));
  } catch {
    return normalizePathDarwin(pathText);
  }
}

/**
 * w3 → driveRelativeCandidates：win32 下为盘符相对路径补全绝对盘符候选
 * （[原样, "X:\\<segments>"]）；非 win32 或形态不符时仅原样。
 */
export function driveRelativeCandidates(cwdPath: string, resolvedPath: string): string[] {
  if (process.platform !== "win32") return [resolvedPath];
  const driveMatch = /^([A-Za-z]):[\\/]+(.*)$/s.exec(cwdPath);
  if (driveMatch === null) return [resolvedPath];
  const [, drive = "", rest = ""] = driveMatch;
  const trimmedRest = rest.replace(/[\\/]+$/, "");
  const restSegments = trimmedRest === "" ? [] : trimmedRest.split(/[\\/]+/);
  const resolvedSegments = resolvedPath.replace(/[\\/]+$/, "").split(/[\\/]+/);
  const baseIndex = resolvedSegments.length - restSegments.length;
  const segmentEquals = (a: unknown, b: unknown) =>
    a !== undefined && b !== undefined && (a as string).length === (b as string).length && (a as string).toLowerCase() === (b as string).toLowerCase();
  if (
    baseIndex < 1 ||
    !restSegments.every((segment, index) => segmentEquals(segment, resolvedSegments[baseIndex + index])) ||
    (baseIndex === 1 && segmentEquals(resolvedSegments[0], `${drive}:`))
  ) {
    return [resolvedPath];
  }
  return [resolvedPath, `${drive}:\\${restSegments.join("\\")}`];
}

// ---------------------------------------------------------------------------
// [26514-26571] cwd 搬迁检测（AD/BCe/uGt）
// ---------------------------------------------------------------------------

/** BCe → snapshotMatchesCwd：tail 的 relocatedCwd 或 head 的 cwd 是否净化等值于目标 cwd。 */
export function snapshotMatchesCwd(snapshot: HeadTailSnapshot, sanitizedCwd: string, caseFold: boolean): boolean {
  const relocated =
    extractLastLineJsonStringField(snapshot.tail, "relocated", "relocatedCwd") ??
    extractForwardLineJsonStringField(snapshot.head, "cwd");
  if (relocated === undefined) return false;
  const sanitized = sanitizeProjectKey(normalizePathDarwin(relocated));
  return caseFold ? sanitized.toLowerCase() === sanitizedCwd.toLowerCase() : sanitized === sanitizedCwd;
}

// 与 pluginPrompt 同体的行内字段提取（wD/b3 @26157/26183）与 worktree 列举（If @26061）、
// eGt（@26204）经导入复用。
import {
  extractForwardLineJsonStringField,
  extractLastLineJsonStringField,
  hoverRestOptionsFromSource,
  listWorktreePaths,
} from "./pluginPrompt";

/** uGt → scanBackendProjectForCwd：后端维度扫描单个 projectKey 下的会话是否命中 cwd。 */
export async function scanBackendProjectForCwd(
  projectKey: string,
  cwdPath: string,
  caseFold: boolean,
  source: HoverRestOptions["source"],
): Promise<boolean | undefined> {
  const { backend, transcriptKey, isKeySegment } = source;
  const sanitizedCwd = sanitizeProjectKey(cwdPath);
  let matched = false;
  const seen = new Set<string>();
  try {
    const outcome = await paginateEntries(
      (cursor) =>
        backend.listEntries({ namespace: "transcript", projectKey }, listOptionsForScan(cursor)),
      async (entries) => {
        for (const entry of entries as any[]) {
          if (
            entry.kind !== "key" ||
            entry.key.namespace !== "transcript" ||
            entry.key.projectKey !== projectKey ||
            entry.key.agentId !== undefined ||
            !isKeySegment!(entry.key.sessionId) ||
            seen.has(entry.key.sessionId)
          ) {
            continue;
          }
          const sessionId = entry.key.sessionId;
          const snapshot = await readHeadTailFromSource({ backend, key: transcriptKey!(projectKey, sessionId) });
          if (snapshot === null) continue;
          seen.add(sessionId);
          if (snapshotMatchesCwd(snapshot, sanitizedCwd, caseFold)) {
            matched = true;
            return;
          }
        }
      },
      { until: () => matched },
    );
    if (matched) return true;
    if (outcome.status !== "done") return;
  } catch {
    return;
  }
  return false;
}

/**
 * AD → isCwdRelocatedInDir：目录内扫描 .jsonl 快照判断 cwd 是否搬迁至此。
 * hoverRest 开启时优先走后端扫描（uGt）；diskless 会话直接判否。
 */
export async function isCwdRelocatedInDir(
  dirPath: string,
  cwdPath: string,
  caseFold: boolean,
  hover?: HoverRestOptions,
): Promise<boolean> {
  const source = hover !== undefined && hover.hoverRestOn ? hover.source : undefined;
  const backendProjectKey = source === undefined ? undefined : projectKeyFromProjectsChild(dirPath, source.isKeySegment!);
  if (source !== undefined && backendProjectKey !== undefined) {
    const backendMatch = await scanBackendProjectForCwd(backendProjectKey, cwdPath, caseFold, source);
    if (backendMatch !== undefined) return backendMatch;
  }
  if (isDisklessSession()) return false;
  const sanitizedCwd = sanitizeProjectKey(cwdPath);
  let entries;
  try {
    entries = await fsPromises.readdir(dirPath, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".jsonl")) continue;
    const snapshot = await readHeadTailSnapshot(pathMod.join(dirPath, entry.name));
    if (snapshot === null) continue;
    if (snapshotMatchesCwd(snapshot, sanitizedCwd, caseFold)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// [26572-26722] 目录/后端解析（pc/dGt/TD/C3/pGt/tS）
// ---------------------------------------------------------------------------

/** pc → findProjectDirs：主目录 + legacy 目录 + 前缀同名的搬迁目录。 */
export async function findProjectDirs(
  projectPath: string,
  hover?: HoverRestOptions,
  baseDir: string = projectsDir(),
): Promise<string[]> {
  if (hover !== undefined && hover.hoverRestOn) return findProjectDirsViaBackend(projectPath, hover);
  if (isDisklessSession()) return [];
  const primaryDir = projectDirFor(projectPath, baseDir);
  const found: string[] = [];
  try {
    await fsPromises.readdir(primaryDir);
    found.push(primaryDir);
  } catch {}
  const legacyName = legacyProjectDirName(projectPath);
  if (legacyName !== undefined) {
    const legacyDir = pathMod.join(baseDir, legacyName);
    try {
      await fsPromises.readdir(legacyDir);
      found.push(legacyDir);
    } catch {}
    return found;
  }
  const derivedName = deriveProjectDirName(projectPath);
  if (derivedName.length <= MAX_PROJECT_DIR_NAME) return found;
  const isWin32 = process.platform === "win32";
  const fold = (value: string) => (isWin32 ? value.toLowerCase() : value);
  const prefix = fold(derivedName.slice(0, MAX_PROJECT_DIR_NAME) + "-");
  const foldedPrimary = fold(primaryDir);
  try {
    for (const entry of await fsPromises.readdir(baseDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !fold(entry.name).startsWith(prefix)) continue;
      const candidate = pathMod.join(baseDir, entry.name);
      if (fold(candidate) !== foldedPrimary && (await isCwdRelocatedInDir(candidate, projectPath, isWin32))) {
        found.push(candidate);
      }
    }
  } catch {}
  return found;
}

/** dGt → findProjectDirsViaBackend：hoverRest 路径；后端不可用回退本地推导。 */
export async function findProjectDirsViaBackend(projectPath: string, hover: HoverRestOptions): Promise<string[]> {
  const projectKeys = await listTranscriptProjectKeys(hover.source);
  if (projectKeys === null) {
    const legacyName = legacyProjectDirName(projectPath);
    return [projectDirFor(projectPath), ...(legacyName !== undefined ? [pathMod.join(projectsDir(), legacyName)] : [])];
  }
  return matchProjectDirsFromKeys(projectPath, projectKeys, process.platform === "win32", hover);
}

/** TD → listTranscriptProjectKeys：列出全部 transcript scope 的 projectKey（错误时 null/部分）。 */
export async function listTranscriptProjectKeys(
  source: HoverRestOptions["source"],
): Promise<string[] | null> {
  const { backend, isKeySegment } = source;
  const keys: string[] = [];
  const seen = new Set<string>();
  let pages = 0;
  try {
    if (
      (
        await paginateEntries(
          (cursor) => backend.listEntries({ namespace: "transcript" }, listOptionsForScan(cursor)),
          (entries) => {
            for (const entry of entries as any[]) {
              const projectKey = transcriptScopeProjectKey(entry, isKeySegment!);
              if (projectKey !== undefined && !seen.has(projectKey)) {
                seen.add(projectKey);
                keys.push(projectKey);
              }
            }
            pages++;
          },
        )
      ).status === "error"
    ) {
      return pages === 0 ? null : keys;
    }
  } catch {
    return pages === 0 ? null : keys;
  }
  return keys;
}

/** C3 → matchProjectDirsFromKeys：由后端 projectKey 集合匹配本地 projects 目录。 */
export async function matchProjectDirsFromKeys(
  projectPath: string,
  projectKeys: string[],
  caseFold: boolean,
  hover?: HoverRestOptions,
): Promise<string[]> {
  const primaryName = primaryProjectDirName(projectPath);
  const primaryDir = projectDirFor(projectPath);
  const legacyName = legacyProjectDirName(projectPath);
  const legacyPrefix = legacyName === undefined && primaryName.length > MAX_PROJECT_DIR_NAME ? primaryName.slice(0, MAX_PROJECT_DIR_NAME) + "-" : undefined;
  const baseDir = projectsDir();
  const fold = (value: string) => (caseFold ? value.toLowerCase() : value);
  const foldedLegacyPrefix = legacyPrefix !== undefined ? fold(legacyPrefix) : undefined;
  const foldedPrimaryName = fold(primaryName);
  let primarySeen = false;
  let legacyDir: string | undefined;
  const prefixMatches: string[] = [];
  const seenPrefixes = new Set<string>();
  for (const key of projectKeys) {
    if (key === primaryName) {
      primarySeen = true;
    } else if (legacyName !== undefined) {
      if (legacyDir === undefined && fold(key) === fold(legacyName)) legacyDir = pathMod.join(baseDir, key);
    } else if (
      foldedLegacyPrefix !== undefined &&
      fold(key).startsWith(foldedLegacyPrefix) &&
      fold(key) !== foldedPrimaryName &&
      !seenPrefixes.has(fold(key))
    ) {
      seenPrefixes.add(fold(key));
      prefixMatches.push(key);
    }
  }
  const relocated: string[] = [];
  for (const key of prefixMatches) {
    const candidate = pathMod.join(baseDir, key);
    if (await isCwdRelocatedInDir(candidate, projectPath, caseFold, hover)) relocated.push(candidate);
  }
  return [...(primarySeen ? [primaryDir] : []), ...(legacyDir !== undefined ? [legacyDir] : []), ...relocated];
}

/** pGt → findWorktreeProjectDirs：对每个 worktree 找 projects 目录（hover 时补主目录）。 */
export async function findWorktreeProjectDirs(
  cwdPath: string,
  hover?: HoverRestOptions,
  baseDir: string = projectsDir(),
): Promise<{ worktreePath: string; projectDir: string }[]> {
  const results: { worktreePath: string; projectDir: string }[] = [];
  for (const worktreePath of await listWorktreePaths(cwdPath)) {
    if (worktreePath === cwdPath) continue;
    const dirs = await findProjectDirs(worktreePath, hover, baseDir);
    if (hover !== undefined && hover.hoverRestOn) {
      const primaryDir = projectDirFor(worktreePath);
      if (!dirs.includes(primaryDir)) dirs.push(primaryDir);
    }
    for (const dir of dirs) results.push({ worktreePath, projectDir: dir });
  }
  return results;
}

/**
 * tS → resolveTranscriptFile：为会话定位 transcript 文件。
 * 优先级：cwd 维度（含 worktree）→ 后端全量（按 mtime 排序）→ projects 目录逐个扫描。
 */
export async function resolveTranscriptFile(
  sessionId: string,
  cwdPath: string | undefined,
  source: HoverRestOptions["source"] | undefined,
  hoverRestOn: boolean | undefined,
  baseDir: string = projectsDir(),
): Promise<{ filePath: string; projectPath: string | undefined; fileSize: number } | undefined> {
  const fileName = `${sessionId}.jsonl`;
  const proxiedSource =
    hoverRestOn && source !== undefined && source.isKeySegment!(sessionId) ? cacheBackendListEntriesProxy({ backend: source.backend, transcriptKey: source.transcriptKey, isKeySegment: source.isKeySegment }) : undefined;
  const hoverOptions = proxiedSource === undefined ? undefined : ({ source: proxiedSource, hoverRestOn } as HoverRestOptions);

  async function probeDir(
    dirPath: string,
    projectPath: string | undefined,
  ): Promise<{ filePath: string; projectPath: string | undefined; fileSize: number } | undefined> {
    const filePath = pathMod.join(dirPath, fileName);
    if (proxiedSource) {
      const projectKey = projectKeyFromProjectsChild(dirPath, proxiedSource.isKeySegment!);
      if (projectKey !== undefined) {
        try {
          const stats = await proxiedSource.backend.stat(proxiedSource.transcriptKey!(projectKey, sessionId));
          if (stats.ok) {
            const storedBytes = stats.value.storedBytes ?? stats.value.size;
            if (storedBytes > 0) return { filePath, projectPath, fileSize: storedBytes };
          }
        } catch {}
        return;
      }
    }
    try {
      const stats = await fsPromises.stat(filePath);
      if (stats.size > 0) return { filePath, projectPath, fileSize: stats.size };
    } catch {}
    return;
  }

  if (cwdPath) {
    const realCwd = await realpathOrInput(cwdPath, hoverRestOptionsFromSource(source as any, hoverRestOn === true));
    const seen = new Set<string>();
    for (const candidate of driveRelativeCandidates(cwdPath, realCwd)) {
      for (const dir of await findProjectDirs(candidate, hoverOptions, baseDir)) {
        const foldKey = process.platform === "win32" ? dir.toLowerCase() : dir;
        if (seen.has(foldKey)) continue;
        seen.add(foldKey);
        const hit = await probeDir(dir, candidate);
        if (hit) return hit;
      }
    }
    for (const { worktreePath, projectDir } of await findWorktreeProjectDirs(realCwd, hoverOptions, baseDir)) {
      const hit = await probeDir(projectDir, worktreePath);
      if (hit) return hit;
    }
    return;
  }

  if (proxiedSource) {
    const mtimeByKey = new Map<string, { projectKey: string; mtimeMs: number }>();
    try {
      if (
        (
          await paginateEntries(
            (cursor) => proxiedSource.backend.listEntries({ namespace: "transcript" }, cursor !== undefined ? { cursor } : undefined),
            (entries) => {
              for (const entry of entries as any[]) {
                const projectKey = transcriptScopeProjectKey(entry, proxiedSource.isKeySegment!);
                if (projectKey === undefined) continue;
                const mtimeMs = entry.kind === "scope" && entry.mtimeMs !== undefined ? entry.mtimeMs : Number.NEGATIVE_INFINITY;
                const existing = mtimeByKey.get(projectKey);
                if (existing === undefined) mtimeByKey.set(projectKey, { projectKey, mtimeMs });
                else if (mtimeMs > existing.mtimeMs) existing.mtimeMs = mtimeMs;
              }
            },
          )
        ).status === "error"
      ) {
        return;
      }
    } catch {
      return;
    }
    const ordered = [...mtimeByKey.values()];
    ordered.sort((a, b) =>
      a.mtimeMs !== b.mtimeMs
        ? b.mtimeMs - a.mtimeMs
        : a.projectKey < b.projectKey
          ? -1
          : a.projectKey > b.projectKey
            ? 1
            : 0,
    );
    for (const { projectKey } of ordered) {
      const hit = await probeDir(pathMod.join(baseDir, projectKey), undefined);
      if (hit) return hit;
    }
    return;
  }

  let names: string[];
  try {
    names = await fsPromises.readdir(baseDir);
  } catch {
    return;
  }
  for (const name of names) {
    const hit = await probeDir(pathMod.join(baseDir, name), undefined);
    if (hit) return hit;
  }
  return;
}

// eGt（@26204）→ hoverRestOptionsFromSource（pluginPrompt 同体导出，见上方统一导入）。

/** tS 内对 eGt 的调用形态由 hoverRestOptionsFromSource(source, hoverRestOn === true) 直接承担。 */

// ---------------------------------------------------------------------------
// [26774-26967] compact_boundary 裁剪加载
// ---------------------------------------------------------------------------

/** zCe → parseCompactBoundaryLine：解析一行 system/compact_boundary，取 preserved 段标记。 */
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

/** vg → appendToSnapshot：把 src[n..r) 追加进 out（必要时按 cap 限幅扩容）。 */
export function appendToSnapshot(out: { buf: Buffer; len: number; cap: number }, src: Buffer, start: number, end: number): void {
  const amount = end - start;
  if (amount <= 0) return;
  if (out.len + amount > out.buf.length) {
    const next = Buffer.allocUnsafe(Math.min(Math.max(out.buf.length * 2, out.len + amount), out.cap));
    out.buf.copy(next, 0, 0, out.len);
    out.buf = next;
  }
  src.copy(out.buf, out.len, start, end);
  out.len += amount;
}

/** SD → matchesBytesAt：haystack 自 start 起是否等于 needle。 */
export function matchesBytesAt(haystack: Buffer, needle: Buffer, start: number, end: number): boolean {
  return end - start >= needle.length && haystack.compare(needle, 0, needle.length, start, start + needle.length) === 0;
}

/** 快照装载的可变状态（GCe 的 i）。 */
interface LoadState {
  out: { buf: Buffer; len: number; cap: number };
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

/**
 * ACe → processCarryBoundary：处理跨块 carry（attribution-snapshot 尾 / system+compact_boundary），
 * 返回本块起始消费偏移。
 */
export function processCarryBoundary(state: LoadState, chunk: Buffer, chunkEnd: number): number {
  state.straddleSnapCarryLen = 0;
  state.straddleSnapTailEnd = 0;
  if (state.carryLen === 0) return 0;
  const carry = state.carryBuf!;
  const firstLf = chunk.indexOf(LF_BYTE);
  if (firstLf === -1 || firstLf >= chunkEnd) return 0;
  const afterLf = firstLf + 1;
  if (matchesBytesAt(carry, ATTRIBUTION_SNAPSHOT_PREFIX, 0, state.carryLen)) {
    state.straddleSnapCarryLen = state.carryLen;
    state.straddleSnapTailEnd = afterLf;
    state.lastSnapSrc = null;
  } else if (state.carryLen < ATTRIBUTION_SNAPSHOT_PREFIX.length) {
    return 0;
  } else {
    if (matchesBytesAt(carry, SYSTEM_TYPE_PREFIX, 0, state.carryLen)) {
      const boundary = parseCompactBoundaryLine(
        carry.toString("utf-8", 0, state.carryLen) + chunk.toString("utf-8", 0, firstLf),
      );
      if (boundary?.hasPreservedSegment) state.hasPreservedSegment = true;
      else if (boundary) {
        state.out.len = 0;
        state.boundaryStartOffset = state.bufFileOff;
        state.hasPreservedSegment = false;
        state.lastSnapSrc = null;
      }
    }
    appendToSnapshot(state.out, carry, 0, state.carryLen);
    appendToSnapshot(state.out, chunk, 0, afterLf);
  }
  state.bufFileOff += state.carryLen + afterLf;
  state.carryLen = 0;
  return afterLf;
}

/**
 * TCe → processChunkBoundaries：在块内按行处理边界/快照标记，返回
 * { lastSnapStart, lastSnapEnd, trailStart }。
 */
export function processChunkBoundaries(
  state: LoadState,
  chunk: Buffer,
  marker: Buffer,
): { lastSnapStart: number; lastSnapEnd: number; trailStart: number } {
  let markerAt = chunk.indexOf(marker);
  let outStart = 0;
  let index = 0;
  let lastSnapStart = -1;
  let lastSnapEnd = -1;
  let lineBreak = chunk.indexOf(LF_BYTE);
  while (lineBreak !== -1) {
    const afterBreak = lineBreak + 1;
    if (markerAt !== -1 && markerAt < index) markerAt = chunk.indexOf(marker, index);
    if (matchesBytesAt(chunk, ATTRIBUTION_SNAPSHOT_PREFIX, index, afterBreak)) {
      appendToSnapshot(state.out, chunk, outStart, index);
      lastSnapStart = index;
      lastSnapEnd = afterBreak;
      outStart = afterBreak;
    } else if (markerAt >= index && markerAt < Math.min(index + BOUNDARY_LOOKBACK, lineBreak)) {
      const boundary = parseCompactBoundaryLine(chunk.toString("utf-8", index, lineBreak));
      if (boundary?.hasPreservedSegment) state.hasPreservedSegment = true;
      else if (boundary) {
        state.out.len = 0;
        state.boundaryStartOffset = state.bufFileOff + index;
        state.hasPreservedSegment = false;
        state.lastSnapSrc = null;
        lastSnapStart = -1;
        state.straddleSnapCarryLen = 0;
        outStart = index;
      }
      markerAt = chunk.indexOf(marker, markerAt + marker.length);
    }
    index = afterBreak;
    lineBreak = chunk.indexOf(LF_BYTE, index);
  }
  appendToSnapshot(state.out, chunk, outStart, index);
  return { lastSnapStart, lastSnapEnd, trailStart: index };
}

/** kCe → recordLastSnapshot：把最近一个 attribution-snapshot 段记入 lastSnap。 */
export function recordLastSnapshot(
  state: LoadState,
  chunk: Buffer,
  fullBuf: Buffer,
  snapStart: number,
  snapEnd: number,
): void {
  if (snapStart !== -1) {
    state.lastSnapLen = snapEnd - snapStart;
    if (state.lastSnapBuf === undefined || state.lastSnapLen > state.lastSnapBuf.length) {
      state.lastSnapBuf = Buffer.allocUnsafe(state.lastSnapLen);
    }
    chunk.copy(state.lastSnapBuf, 0, snapStart, snapEnd);
    state.lastSnapSrc = state.lastSnapBuf;
  } else if (state.straddleSnapCarryLen > 0) {
    state.lastSnapLen = state.straddleSnapCarryLen + state.straddleSnapTailEnd;
    if (state.lastSnapBuf === undefined || state.lastSnapLen > state.lastSnapBuf.length) {
      state.lastSnapBuf = Buffer.allocUnsafe(state.lastSnapLen);
    }
    state.carryBuf!.copy(state.lastSnapBuf, 0, 0, state.straddleSnapCarryLen);
    chunk.copy(state.lastSnapBuf, state.straddleSnapCarryLen, 0, state.straddleSnapTailEnd);
    state.lastSnapSrc = state.lastSnapBuf;
  }
}

/** RCe → saveCarry：把尾部不足一行的残段存入 carry。 */
export function saveCarry(state: LoadState, chunk: Buffer, trailStart: number): void {
  state.carryLen = chunk.length - trailStart;
  if (state.carryLen > 0) {
    if (state.carryBuf === undefined || state.carryLen > state.carryBuf.length) {
      state.carryBuf = Buffer.allocUnsafe(state.carryLen);
    }
    chunk.copy(state.carryBuf, 0, trailStart, chunk.length);
  }
}

/** OCe → finalizeSnapshot：收尾 carry + 追加最后快照段。 */
export function finalizeSnapshot(state: LoadState): void {
  if (state.carryLen > 0) {
    const carry = state.carryBuf!;
    if (matchesBytesAt(carry, ATTRIBUTION_SNAPSHOT_PREFIX, 0, state.carryLen)) {
      state.lastSnapSrc = carry;
      state.lastSnapLen = state.carryLen;
    } else {
      appendToSnapshot(state.out, carry, 0, state.carryLen);
    }
  }
  if (state.lastSnapSrc) {
    if (state.out.len > 0 && state.out.buf[state.out.len - 1] !== LF_BYTE) appendToSnapshot(state.out, LF_BYTES, 0, 1);
    appendToSnapshot(state.out, state.lastSnapSrc, 0, state.lastSnapLen);
  }
}

/** _Gt → readAllTranscriptRecords：分页读全量记录流直至 n 字节（游标不前进即抛错）。 */
export async function readAllTranscriptRecords(
  backend: TranscriptStorageBackend,
  key: unknown,
  totalBytes: number,
  onData: (buffer: Buffer) => void,
): Promise<void> {
  let loaded = 0;
  let fromSeq: number | undefined;
  while (loaded < totalBytes) {
    const page = await backend.readRecords(key, { order: "forward", maxBytes: LOAD_PAGE_BYTES, ...(fromSeq !== undefined && { fromSeq }) });
    if (!page.ok) throw Error("transcript record page failed during load", { cause: page.error });
    const chunks: Buffer[] = [];
    let pageBytes = 0;
    for (const item of page.value.items) {
      if (loaded + pageBytes + item.data.byteLength > totalBytes) break;
      chunks.push(item.data);
      pageBytes += item.data.byteLength;
    }
    if (pageBytes > 0) {
      onData(Buffer.concat(chunks, pageBytes));
      loaded += pageBytes;
    }
    const nextSeq = page.value.nextSeq;
    if (nextSeq === undefined || chunks.length < page.value.items.length) return;
    if (fromSeq !== undefined && nextSeq <= fromSeq) throw Error("transcript record cursor did not advance during load");
    fromSeq = nextSeq;
  }
}

/** gie/srt（@5392）→ isByteViewUnsupportedError。 */
const BYTE_VIEW_UNSUPPORTED = "ByteViewUnsupported";
function isByteViewUnsupportedError(error: { code?: unknown; telemetryCode?: unknown }): boolean {
  return error.code === "Failed" && "telemetryCode" in error && error.telemetryCode === BYTE_VIEW_UNSUPPORTED;
}

/**
 * GCe → readTranscriptForLoad：读取 transcript 的 compact_boundary 之后内容。
 * n.hoverRestOn 时经后端读（read 失败且为 ByteViewUnsupported 时回退 readRecords 全量流）；
 * 否则按文件路径读；e 非 string 且无后端时抛出（文案逐字）。
 */
export async function readTranscriptForLoad(
  filePath: string | undefined,
  byteLength: number,
  options?: { hoverRestOn?: boolean; source: HoverRestOptions["source"] },
): Promise<{ boundaryStartOffset: number; postBoundaryBuf: Buffer; hasPreservedSegment: boolean }> {
  const marker = COMPACT_BOUNDARY_MARKER;
  const pageSize = LOAD_PAGE_BYTES;
  const state: LoadState = {
    out: { buf: Buffer.allocUnsafe(Math.min(byteLength, 8388608)), len: 0, cap: byteLength + 1 },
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

  const ingest = (data: Buffer) => {
    const dataLen = data.length;
    consumed += dataLen;
    const carryConsumed = processCarryBoundary(state, data, dataLen);
    let contiguous: Buffer;
    if (state.carryLen > 0) {
      const mergedLen = state.carryLen + (dataLen - carryConsumed);
      contiguous = Buffer.allocUnsafe(mergedLen);
      state.carryBuf!.copy(contiguous, 0, 0, state.carryLen);
      data.copy(contiguous, state.carryLen, carryConsumed, dataLen);
    } else {
      contiguous = data.subarray(carryConsumed, dataLen);
    }
    const boundaries = processChunkBoundaries(state, contiguous, marker);
    recordLastSnapshot(state, contiguous, data, boundaries.lastSnapStart, boundaries.lastSnapEnd);
    saveCarry(state, contiguous, boundaries.trailStart);
    state.bufFileOff += boundaries.trailStart;
  };
  let consumed = 0;

  if (options !== undefined && options.hoverRestOn) {
    const { backend, key } = options.source;
    while (consumed < byteLength) {
      const read = await backend.read([{ key, offset: consumed, length: Math.min(pageSize, byteLength - consumed) }]);
      if (!read.ok) {
        if (consumed === 0 && isByteViewUnsupportedError(read.error)) {
          await readAllTranscriptRecords(backend, key, byteLength, ingest);
          break;
        }
        throw Error("transcript ranged read failed", { cause: read.error });
      }
      const [item] = read.value.items;
      if (!item.found) throw Error("transcript stream absent during load");
      if (item.value.length === 0) break;
      ingest(Buffer.from(item.value.buffer, item.value.byteOffset, item.value.length));
    }
    finalizeSnapshot(state);
    return {
      boundaryStartOffset: state.boundaryStartOffset,
      postBoundaryBuf: state.out.buf.subarray(0, state.out.len),
      hasPreservedSegment: state.hasPreservedSegment,
    };
  }

  if (typeof filePath !== "string") {
    throw Error(
      "readTranscriptForLoad: this transcript has a storage key and no file, so it can be read only through a storage backend. The caller passed none, or tengu_hover_rest is off.",
    );
  }
  const buf = Buffer.allocUnsafe(pageSize);
  const handle = await fsPromises.open(filePath, "r");
  try {
    let offset = 0;
    while (offset < byteLength) {
      const { bytesRead } = await handle.read(buf, 0, Math.min(pageSize, byteLength - offset), offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
      ingest(Buffer.from(buf.subarray(0, bytesRead)));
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

// ---------------------------------------------------------------------------
// [27008-27147] T3：网络路径安全游走（SGt/RD/A3/qCe）
// ---------------------------------------------------------------------------

/** SGt → pathSplitRegex：平台路径分隔符切分。 */
export function pathSplitRegex(platform: NodeJS.Platform): RegExp {
  return platform === "win32" ? /[\\/]+/ : /\/+/;
}

/** RD → isNetworkPathForPlatform：i2（特殊设备）或 o2（darwin NFS/automount）。 */
export function isNetworkPathForPlatform(pathText: string, platform: NodeJS.Platform = process.platform): boolean {
  return isSpecialDevicePath(pathText) || isDarwinNfsMountPath(pathText, platform);
}

/** WCe：symlink 最大跳数。 */
const MAX_SYMLINK_HOPS = 40;

const NETWORK_LOCATION_MESSAGE =
  "names a network location (a UNC path or automounter node); copy it to a local file first";
const REACHES_NETWORK_MESSAGE =
  "reaches a network location (a UNC or automount target) through a link; copy it to a local file first";
const UNVETTABLE_LINK_CHAIN_MESSAGE =
  "has a link chain that could not be fully checked for network targets; pass the real path of a local file";

/** wGt：盘符后无分隔符（win32 unvettable）。 */
const DRIVE_LETTER_NO_SEP_RE = /^[a-zA-Z]:(?![\\/])/;
/** CGt：`\\?\C:\…` / `\\??\C:\…` 设备前缀（提取真实盘路径）。 */
const DEVICE_PREFIXED_DRIVE_RE = /^(?:[\\/]{2}[?.]|[\\/]\?\?)[\\/]([A-Za-z]:[\\/].*)$/;

/**
 * A3 → describeNetworkPathRisk：路径是否命名/到达网络位置或无法完全核验。
 * 返回风险文案（逐字）或 undefined。
 */
export async function describeNetworkPathRisk(
  pathText: string,
  platform: NodeJS.Platform = process.platform,
): Promise<string | undefined> {
  if (!pathMod.isAbsolute(pathText)) return UNVETTABLE_LINK_CHAIN_MESSAGE;
  if (isNetworkPathForPlatform(pathText, platform)) return NETWORK_LOCATION_MESSAGE;
  const budget = { hops: MAX_SYMLINK_HOPS, steps: MAX_SYMLINK_HOPS * 64 };
  switch ((await walkPathForNetworkTargets(pathMod.parse(pathText).root, pathText, budget, platform)).kind) {
    case "network":
      return REACHES_NETWORK_MESSAGE;
    case "unvettable":
      return UNVETTABLE_LINK_CHAIN_MESSAGE;
    case "local":
    case "dead-end":
      return;
  }
}

/**
 * qCe → walkPathForNetworkTargets：逐段下行，检测网络挂载/automounter 命中；
 * symlink 展开（relative 目标基于当前物理父目录递归），失败按可 vettable 程度分级。
 */
export async function walkPathForNetworkTargets(
  parentDir: string,
  target: string,
  budget: { hops: number; steps: number },
  platform: NodeJS.Platform,
  isLinkTarget = false,
): Promise<{ kind: "network" | "unvettable" | "dead-end" | "local"; physical?: string }> {
  if (platform === "win32" && isLinkTarget) {
    const device = DEVICE_PREFIXED_DRIVE_RE.exec(target);
    if (device) target = device[1];
  }
  if (isNetworkPathForPlatform(target, platform)) return { kind: "network" };
  let pathText = target;
  if (platform === "win32") {
    if (DRIVE_LETTER_NO_SEP_RE.test(target)) return { kind: "unvettable" };
    if (isLinkTarget) {
      if (containsParentSegment(target)) return { kind: "unvettable" };
    } else {
      pathText = pathMod.normalize(target);
      if (isNetworkPathForPlatform(pathText, platform)) return { kind: "network" };
    }
  }
  const joined =
    platform === "win32" && /^[\\/](?![\\/])/.test(pathText)
      ? `${pathMod.parse(parentDir).root.replace(/[\\/]+$/, "")}${pathText}`
      : pathText;
  const { root } = pathMod.parse(joined);
  let physical = pathMod.isAbsolute(joined) ? root : parentDir;
  let vettable = !isLinkTarget;
  const segments = joined.slice(pathMod.isAbsolute(joined) ? root.length : 0).split(pathSplitRegex(platform));
  for (const segment of segments) {
    if (segment === "" || segment === ".") continue;
    if (--budget.steps < 0) return { kind: "unvettable" };
    if (segment === "..") {
      physical = pathMod.dirname(physical);
      continue;
    }
    const next = physical.endsWith(pathMod.sep) ? `${physical}${segment}` : `${physical}${pathMod.sep}${segment}`;
    if (isNetworkPathForPlatform(next, platform)) return { kind: "network" };
    let isSymlink: boolean;
    try {
      isSymlink = (await fsPromises.lstat(next)).isSymbolicLink();
    } catch (error) {
      const code = getErrorCodeFromUnknown(error);
      if (code === "ENOENT" || code === "ENOTDIR") return { kind: "dead-end" };
      if (vettable) {
        let acceptable =
          platform !== "win32"
            ? code === "EACCES" || code === "EPERM" || code === "ENAMETOOLONG" || code === "ELOOP"
            : code === "ENAMETOOLONG";
        if (!acceptable) {
          try {
            await fsPromises.lstat(physical);
          } catch (parentError) {
            const parentCode = getErrorCodeFromUnknown(parentError);
            acceptable = parentCode === "ENOENT" || parentCode === "ENOTDIR" || parentCode === "ENODEV" || parentCode === "ENXIO";
          }
        }
        if (acceptable) return { kind: "local", physical };
      }
      return { kind: "unvettable" };
    }
    if (!isSymlink) {
      physical = next;
      continue;
    }
    if (--budget.hops < 0) return { kind: "unvettable" };
    let linkTarget: string;
    try {
      linkTarget = await fsPromises.readlink(next);
    } catch {
      return { kind: "unvettable" };
    }
    const resolved = await walkPathForNetworkTargets(physical, linkTarget, budget, platform, true);
    if (resolved.kind !== "local") return resolved;
    vettable = false;
    physical = resolved.physical!;
  }
  return { kind: "local", physical };
}
