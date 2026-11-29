/**
 * fsSyncWalk —— 同步路径行走器（原始符号: bundle.pretty.js 29119-29220, 29665-29701, 29725-29728）。
 *
 * 异步孪生在 core/safeFs.ts（walkSegments/driveSegmentWalker）；本文件是
 * `.git` 布局探测（git/gitLayoutProbe.ts）所需的同步变体：
 *   - `H6` → lstatKindSync：absent/file/dir/symlink/special/other 分类
 *   - `hS` → readlinkSafeSync：buffer 读链接 + UTF-8 往返校验（含 NUL 拒绝）
 *   - `Jx` → walkSegmentsSync：逐段 lstat，遇符号链接拼接余段递归
 *     （默认 40 跳；每段过 Kp/pa 网络闸；支持 trace 与 kinds/linkTexts 缓存）
 *   - `j6/Mg` → walkPathSync：先词法走相对路径，再 realpath 走一遍
 *     （有 `..` 段时两者都查；返回 true = 不安全）
 *   - `g5t/_u` → isPathWithinDirLexical / isPathUnsafeWithinConfigDir
 *   - `eA` → isUnusableRegularPath：不可走/最终形态非常规文件
 *   - `tA` → readFileCapped：O_RDONLY|O_NONBLOCK + fstat 闸 + 循环读 + UTF-8
 *     （超限返回 undefined；不抛错）
 *
 * 命名对照：
 *   H6→lstatKindSync  hS→readlinkSafeSync  Jx→walkSegmentsSync  j6/Mg→walkPathSync
 *   g5t→isPathWithinDirLexical  _u→isPathUnsafeWithinConfigDir  _5t→（= so，用 pathSafety.isUnsafePathResolved）
 *   eA→isUnusableRegularPath  tA→readFileCapped
 *   y5t→SEGMENT_SPLIT_RE  b5t→TRAILING_SEP_RE  Bke→ABSOLUTE_START_RE  S5t→PATH_PREFIX_RE
 *   U3→NONBLOCK_FLAG（O_NONBLOCK，win32 → 0）
 *   Kp/pa → pathSafety.isPathNetworkUnsafeAgainst / isExactNetRootPath
 *   so → pathSafety.isUnsafePathResolved
 */

import * as fsSync from "fs";
import * as path from "path";
import {
  isPathNetworkUnsafeAgainst,
  isExactNetRootPath,
  isUnsafePathResolved,
} from "./pathSafety";

// ---------------------------------------------------------------------------
// 常量（原始 y5t/b5t/Bke/S5t/U3）
// ---------------------------------------------------------------------------

/** `y5t`：段切分（win32 含反斜杠） */
const SEGMENT_SPLIT_RE = process.platform === "win32" ? /[/\\]+/ : /\/+/;
/** `b5t`：尾分隔符 */
const TRAILING_SEP_RE = process.platform === "win32" ? /[\\/]$/ : /\/$/;
/** `Bke`：绝对路径起点 */
const ABSOLUTE_START_RE = process.platform === "win32" ? /^(?:[/\\]|[A-Za-z]:[/\\])/ : /^\//;
/** `S5t`：路径前缀（UNC 两段/盘符/根） */
const PATH_PREFIX_RE =
  process.platform === "win32" ? /^(?:[/\\]{2}[^/\\]+[/\\][^/\\]+[/\\]?|[A-Za-z]:[/\\]|[/\\])/ : /^\//;
/** `U3`：POSIX 附加 O_NONBLOCK（win32 → 0） */
const NONBLOCK_FLAG = process.platform === "win32" ? 0 : fsSync.constants.O_NONBLOCK;

// ---------------------------------------------------------------------------
// lstat 分类与读链接（原始 H6/hS）
// ---------------------------------------------------------------------------

export type LstatKind = "file" | "dir" | "symlink" | "special" | "absent" | "other";

/** `H6`：lstatSync 形态分类（ENOENT/ENOTDIR → absent，其余错误 → other） */
export function lstatKindSync(pathText: string): LstatKind {
  try {
    const stat = fsSync.lstatSync(pathText);
    if (stat.isSymbolicLink()) return "symlink";
    return stat.isFile() ? "file" : stat.isDirectory() ? "dir" : "special";
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return code === "ENOENT" || code === "ENOTDIR" ? "absent" : "other";
  }
}

/** `hS`：readlinkSync（buffer 编码）→ UTF-8 文本；含 NUL 或往返不一致 → null */
export function readlinkSafeSync(pathText: string): string | null {
  try {
    const raw = fsSync.readlinkSync(pathText, { encoding: "buffer" });
    const text = raw.toString("utf-8");
    if (text.includes("\x00") || !Buffer.from(text, "utf-8").equals(raw)) return null;
    return text;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 同步行走器（原始 Jx）
// ---------------------------------------------------------------------------

/** 行走轨迹（原始 i 参） */
export interface WalkTrace {
  stoppedAt?: { path: string; kind: LstatKind } | undefined;
  missingTail?: number | null | undefined;
  throughLink?: boolean | undefined;
}

/** kinds/linkTexts 探测缓存（原始 a 参） */
export interface WalkProbeCache {
  kinds: Map<string, LstatKind>;
  linkTexts: Map<string, string | null>;
}

function cachedKind(cache: WalkProbeCache | undefined, pathText: string): LstatKind {
  if (cache === undefined) return lstatKindSync(pathText);
  if (!cache.kinds.has(pathText)) cache.kinds.set(pathText, lstatKindSync(pathText));
  return cache.kinds.get(pathText)!;
}

function cachedLinkText(cache: WalkProbeCache | undefined, pathText: string): string | null {
  if (cache === undefined) return readlinkSafeSync(pathText);
  if (!cache.linkTexts.has(pathText)) cache.linkTexts.set(pathText, readlinkSafeSync(pathText));
  return cache.linkTexts.get(pathText)!;
}

/**
 * `Jx`：逐段走 pathText（以 realAnchor 为网络/NFS 锚）。
 * 返回 true = 全程可走（无网络路径、无 special、链接可解析）。
 * maxLinks 限符号链接跳数；maxTrailingSegs 限 missingTail 记账窗口。
 */
export function walkSegmentsSync(
  pathText: string,
  anchor: string,
  maxLinks = 40,
  realAnchor: string = anchor,
  allowSpecial = false,
  trace?: WalkTrace | undefined,
  maxTrailingSegs = Number.POSITIVE_INFINITY,
  cache?: WalkProbeCache | undefined,
): boolean {
  if (maxLinks <= 0) return false;
  let walked = PATH_PREFIX_RE.exec(pathText)?.[0] ?? "";
  const segments = pathText.slice(walked.length).split(SEGMENT_SPLIT_RE);
  const segLimit = Math.min(maxTrailingSegs, segments.length);
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index]!;
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      walked = path.dirname(walked);
      if (trace && index >= segments.length - segLimit) trace.missingTail = null;
      continue;
    }
    walked = path.join(walked, segment);
    if (isPathNetworkUnsafeAgainst(walked, realAnchor) || isExactNetRootPath(walked)) return false;
    const kind = cachedKind(cache, walked);
    if (trace && trace.stoppedAt === undefined && (kind === "absent" || kind === "other" || (kind === "special" && !allowSpecial))) {
      trace.stoppedAt = { path: walked, kind };
    }
    if (kind === "other" || (kind === "special" && !allowSpecial)) return false;
    if (kind === "absent" && trace && trace.missingTail === undefined) {
      trace.missingTail = index >= segments.length - segLimit ? segments.length - index : null;
    }
    if (kind === "symlink") {
      if (trace) trace.throughLink = true;
      const link = cachedLinkText(cache, walked);
      if (link === null) return false;
      if (isUnsafePathResolved(link, path.dirname(walked))) return false;
      const base = ABSOLUTE_START_RE.test(link) ? link : path.dirname(walked) + path.sep + link;
      const rest = segments.slice(index + 1).join(path.sep);
      const next = rest ? (TRAILING_SEP_RE.test(base) ? base + rest : base + path.sep + rest) : base;
      return walkSegmentsSync(next, anchor, maxLinks - 1, realAnchor, allowSpecial, trace, Math.min(segLimit, segments.length - index - 1), cache);
    }
  }
  if (trace && trace.missingTail === undefined) trace.missingTail = 0;
  return true;
}

/**
 * `j6/Mg`：词法 + realpath 双走。有 `..` 段（或绝对形式不同）时两遍都查；
 * 返回 true = 不安全。
 */
export function walkPathSync(
  pathText: string,
  anchor: string,
  realAnchor: string = anchor,
  allowSpecial = false,
  trace?: WalkTrace | undefined,
  cache?: WalkProbeCache | undefined,
): boolean {
  const lexical = ABSOLUTE_START_RE.test(pathText) ? pathText : anchor + path.sep + pathText;
  const resolved = path.resolve(anchor, pathText);
  const lexicalTrace = resolved === lexical ? trace : undefined;
  if (trace && !lexicalTrace) trace.throughLink = true;
  if (!walkSegmentsSync(lexical, anchor, undefined, realAnchor, allowSpecial, lexicalTrace, undefined, cache)) {
    if (trace) trace.missingTail = null;
    return true;
  }
  if (resolved === lexical) return false;
  if (trace) trace.missingTail = null;
  return !walkSegmentsSync(resolved, anchor, undefined, realAnchor, allowSpecial, undefined, undefined, cache);
}

// ---------------------------------------------------------------------------
// 组合判定（原始 g5t/_u/eA）
// ---------------------------------------------------------------------------

/** `g5t`：词法上位于 directory 之内（含相等） */
export function isPathWithinDirLexical(pathText: string, directory: string): boolean {
  const relative = path.relative(directory, pathText);
  return !(relative === "" || relative.startsWith("..") || path.isAbsolute(relative));
}

/** `_u`：config 目录内安全走查（目录外 → 不安全；目录内 → 行走检查） */
export function isPathUnsafeWithinConfigDir(pathText: string, directory: string): boolean {
  if (!isPathWithinDirLexical(pathText, directory)) return true;
  return !walkSegmentsSync(pathText, directory);
}

/** `eA`：不能当常规文件读（走不过去 / 最终是 symlink/special/other） */
export function isUnusableRegularPath(pathText: string, anchor: string): boolean {
  if (!walkSegmentsSync(pathText, anchor)) return true;
  const kind = lstatKindSync(pathText);
  return kind === "symlink" || kind === "special" || kind === "other";
}

// ---------------------------------------------------------------------------
// 容量受限读取（原始 tA/gS/zke）
// ---------------------------------------------------------------------------

/** `gS`：小文件读取上限（64KiB） */
export const READ_CAP_SMALL = 65536;
/** `zke`：大文件读取上限（1MiB） */
export const READ_CAP_LARGE = 1000000;

/** `tA`：O_RDONLY|O_NONBLOCK 打开 + fstat 闸（常规文件且 ≤cap）+ 循环读 + UTF-8；
 * 任何失败/超限返回 undefined（不抛错） */
export function readFileCapped(pathText: string, cap: number): string | undefined {
  let fd: number | undefined;
  try {
    fd = fsSync.openSync(pathText, fsSync.constants.O_RDONLY | NONBLOCK_FLAG);
    const stat = fsSync.fstatSync(fd);
    if (!stat.isFile() || stat.size > cap) return undefined;
    const buffer = Buffer.allocUnsafe(cap + 1);
    let read = 0;
    while (read < buffer.length) {
      const bytes = fsSync.readSync(fd, buffer, read, buffer.length - read, read);
      if (bytes === 0) break;
      read += bytes;
    }
    return read > cap ? undefined : buffer.toString("utf-8", 0, read);
  } catch {
    return;
  } finally {
    if (fd !== undefined) fsSync.closeSync(fd);
  }
}
