/**
 * safeFs —— 防 symlink 穿越/网络路径泄漏的文件系统门面（原始模块 `Fr`）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [8185-8466]  Fr 模块体：开门探测标志（mit/oae）、启动祖先比对（iae）、
 *                  松散路径折叠（ZH/hit/git/LR/yit/bit）、错误→verdict（eae）、
 *                  网络路径锚点判定（PR/IR/tae/XH/NR/nae/rae/Sit）、
 *                  分段遍历器（sae/JH/kw/Eit/vit）、门面取值（$t）、fd 读（aae）
 *   - [8468-8787]  Fr 模块 init：`xy` SafeFs 门面对象（全部方法）
 *
 * 依赖注入说明：
 *   - 路径谓词（xi/fa/Yc/vo/Ed/dy/uy/Sh/Kp/Io/py/cw/qp/pa/pr/ge）来自 bundle
 *     [322-826] 的 `Ln` 模块，已还原于 src/core/pathSafety.ts，此处 import 复用；
 *   - 慢操作插桩（Nr/xo/Mr，bundle [40-76]+[8127-8182] 的 `Wi` 模块）由同批次
 *     src/core/debugLogger.ts 提供（原 bundle 中 Fr 为 Wi 的下游，import 方向一致；
 *     二者仅函数体互相引用，无模块求值期环）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   mit  → noFollowOpenFlags        oae  → readOnlyNonBlockingFlags
 *   iae  → isUnderLaunchAncestry    ZH   → truncatePathAtDotSegment
 *   hit  → collapseWindowsLoosePath git  → collapsePosixLoosePath
 *   _it  → collapseLoosePath（平台分发：win32 → hit，否则 git）
 *   DR   → SEGMENT_SEPARATOR_RUN    LR   → joinRemainingSegments
 *   yit  → hasEscapedParentSegment  bit  → hasWindowsUnsafePathTraits
 *   eae  → verdictForProbeError     PR   → isNetworkMountCached（= pa 别名）
 *   IR   → isInsideNetworkAnchor    tae  → isAnchorAbovePath
 *   XH   → isPathWithinDirectory    NR   → isUnsafeAgainstAllAnchors
 *   nae  → isUncUnsafeAgainstAllAnchors
 *   rae  → collapseNetworkRawPath   Sit  → anchorsOf
 *   sae  → isPathUnsafeAsync        JH   → isPathUnsafeAsyncDetailed
 *   kw   → walkSegments             Eit  → driveSegmentWalker
 *   vit  → segmentWalkGenerator     $t   → getSafeFs
 *   aae  → readFileHandleBytes      fit  → RENAME_ARROW（"→"）
 *   Ph   → UNVERIFIED_ANCESTRY（"\x00unverified-ancestry"）
 *   Qse  → OPAQUE_LINK_TEXT（"\x00opaque-link-text"）
 *   xy   → SAFE_FS（门面对象）      At   → fsSync（node:fs）
 *   Vt   → fsp（node:fs/promises）  Rn   → path
 *
 * 还原省略（按任务规则标注）：
 *   - 各 fs 方法的 `using _ = slowOperationSpan\`...\`` try/finally 包装在产物中
 *     经 Nr/Mr 降级展开；此处统一收敛到 withSlowOperationSpan 助手（内部逐字
 *     执行 Nr/Mr 的 push/dispose 语义，异常在 dispose 后原样重抛），13 处描述
 *     字符串逐字保留。safe JSON（Gi/Us）保留完整内联 try/catch/finally 形态，
 *     见 debugLogger.ts。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 开门标志：win32 → 0；否则 O_NOFOLLOW|O_NONBLOCK（mit）/
 *     O_RDONLY|O_NONBLOCK|O_NOCTTY（oae）
 *   - openDirNoFollow(Sync)：win32 抛 Error("openDirNoFollow[Sync] is a
 *     POSIX-only examination probe")；POSIX 以 O_DIRECTORY|O_NOFOLLOW 打开后立即关闭
 *   - verdict 哨兵："\x00unverified-ancestry"、"\x00opaque-link-text"
 *   - mkdir/mkdirSync recursive:true 且吞 EEXIST；appendFile(Sync) 带 mode 时
 *     先以 "ax" 开门（EEXIST 放行为纯追加）
 *   - readFileFdGated：任何失败 → null；超长 → null；成功 → { content, stats }
 */

import * as fsSync from "fs";
import type { MakeDirectoryOptions, Mode, RmOptions } from "fs";
import * as fsp from "fs/promises";
import * as path from "path";

import {
  containsParentSegment, // Ed
  findNfsMountPrefix, // Sh
  getErrorCodeFromUnknown, // ge
  hasTrailingDotOrSpaceSegment, // vo
  isMacOsHiddenMountPath, // dy
  isNfsMountPath, // Io
  isNonWslUncPath, // Yc
  isUncOrDevicePrefixedPath, // xi
  isUncPathUnsafeAgainst, // uy
  isUnsafePath, // Kp
  isWslUncPath, // fa
  normalizeNfcOnDarwin, // pr
  segmentsFormNfsMountPrefix, // r2
} from "./pathSafety";
import { pushUsingDisposable, runDisposeStack, slowOperationSpan, UsingDisposableEntry } from "./debugLogger";

// ============================================================================
// NFS//network 挂载判定本地同体副本（cw/Gre/py/qp/pa/Wre @503-549）
// ----------------------------------------------------------------------------
// 这些符号在 pathSafety.ts（Ln 模块还原）中为模块内私有（未导出）；按 1:1
// 同体重建于此，仅服务本文件的遍历/门面逻辑。缓存常量 toe=1024、noe=4096。
// ============================================================================

/** `toe`（@345）：路径缓存条目上限（满即整体清空）。 */
const PATH_CACHE_MAX_ENTRIES = 1024;
/** `noe`（@346）：超过该长度的路径绕过缓存直接计算。 */
const LONG_PATH_CACHE_SKIP = 4096;

const nfsMountRootCache = new Map<string, string | null>();
const networkMountCache = new Map<string, boolean>();

/** `Gre`（@525-537）：逐段折叠后命中 ["net"] / ["network","servers"] 时返回挂载根。 */
function computeNfsMountRoot(pathText: string): string | null {
  const segments: string[] = [];
  for (const segment of pathText.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    if ((segments.push(segment), segmentsFormNfsMountPrefix(segments))) return "/" + segments.join("/");
  }
  return null;
}

/** `cw`（@503-513）：NFS 挂载根（带 Map 缓存）。 */
function getNfsMountRootCached(pathText: string): string | null {
  if (!pathText.startsWith("/")) return null;
  if (pathText.length > LONG_PATH_CACHE_SKIP) return computeNfsMountRoot(pathText);
  let cached = nfsMountRootCache.get(pathText);
  if (cached === void 0) {
    cached = computeNfsMountRoot(pathText);
    if (nfsMountRootCache.size >= PATH_CACHE_MAX_ENTRIES) nfsMountRootCache.clear();
    nfsMountRootCache.set(pathText, cached);
  }
  return cached;
}

/** `py`（@500-502）：路径是否有 NFS 挂载根。 */
function hasNfsMountRoot(pathText: string): boolean {
  return getNfsMountRootCached(pathText) !== null;
}

/** `qp`（@525-536）：整路径恰为 /net。 */
function isExactNetRootPath(pathText: string): boolean {
  if (!pathText.startsWith("/")) return false;
  const segments: string[] = [];
  for (const segment of pathText.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments.length === 1 && segments[0]!.toLowerCase() === "net";
}

/** `Wre`（@550-562）：首个段折叠后是否恰为 "network"。 */
function computeIsNetworkMountPath(pathText: string): boolean {
  const segments: string[] = [];
  for (const segment of pathText.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    if ((segments.push(segment), segments.length === 1 && segments[0]!.toLowerCase() === "network")) return true;
  }
  return false;
}

/** `pa`（@538-549）：/network 挂载判定（带 Map 缓存）。 */
function isNetworkMountPathCached(pathText: string): boolean {
  if (!pathText.startsWith("/")) return false;
  if (pathText.length > LONG_PATH_CACHE_SKIP) return computeIsNetworkMountPath(pathText);
  let cached = networkMountCache.get(pathText);
  if (cached === void 0) {
    cached = computeIsNetworkMountPath(pathText);
    if (networkMountCache.size >= PATH_CACHE_MAX_ENTRIES) networkMountCache.clear();
    networkMountCache.set(pathText, cached);
  }
  return cached;
}

// normalizeSegmentForCompare（YB）经 pathSafety 复用（r2 的段比较依赖），此处不重复。

// ============================================================================
// 慢操作包装助手（等价于产物中各方法的 Nr/xo/Mr try/finally 降级形态）
// ============================================================================

/**
 * 产物中每个 fs 方法的包体都是：
 *   try { Nr(stack, slowOperationSpan`...`, 0); return <fs 调用>; }
 *   catch (e) { captured = e; flag = 1; }
 *   finally { Mr(stack, captured, flag); }
 * span 为 no-op 一次性对象，净效果 = 原样执行 fs 调用并传播异常。
 * 本助手保持该控制流与异常语义，描述串由调用点逐字传入。
 */
function withSlowOperationSpan<T>(description: string, operation: () => T): T {
  const stack: UsingDisposableEntry[] = [];
  let capturedError: unknown = void 0;
  let hasError: 0 | 1 | undefined = void 0;
  try {
    pushUsingDisposable(stack, slowOperationSpan`${description}`, 0);
    return operation();
  } catch (error) {
    capturedError = error;
    hasError = 1;
  } finally {
    runDisposeStack(stack, capturedError, hasError);
  }
  throw new Error("unreachable"); // withSlowOperationSpan 的 try 必 return 或 catch 内重抛
}

// ============================================================================
// 开门标志与常量（mit/oae @8185-8190；fit/DR/_it/Ph/Qse @8456-8466）
// ============================================================================

/** `mit`（@8185-8187）：防 symlink 跟随的开门标志（win32 无对应位 → 0）。 */
export function noFollowOpenFlags(): number {
  return process.platform === "win32" ? 0 : fsSync.constants.O_NOFOLLOW | fsSync.constants.O_NONBLOCK;
}

/** `oae`（@8188-8190）：只读非阻塞开门标志（win32 无这些位 → 文本模式 "r"）。 */
export function readOnlyNonBlockingFlags(): number | string {
  return process.platform === "win32"
    ? "r"
    : fsSync.constants.O_RDONLY | fsSync.constants.O_NONBLOCK | fsSync.constants.O_NOCTTY;
}

/** `fit`（@8459）：renameSync 描述串中的箭头字面量。 */
const RENAME_ARROW = "→";

/** `DR`（@8460）：段分隔符连跑正则（win32 计入反斜杠）。 */
const SEGMENT_SEPARATOR_RUN: RegExp = process.platform === "win32" ? /[\\/]+/ : /\/+/;

/** `Ph`（@8461）：无法验证祖先链时的 verdict 哨兵。 */
export const UNVERIFIED_ANCESTRY = "\x00unverified-ancestry";

/** `Qse`（@8462）：link 文本含 Windows 歧义形态时的 verdict 哨兵。 */
export const OPAQUE_LINK_TEXT = "\x00opaque-link-text";

// ============================================================================
// 松散路径折叠（iae/ZH/hit/git/LR/yit/bit @8191-8240）
// ============================================================================

/** `iae`（@8191-8198）：path 是否严格位于 launchAncestry 之下（同根、更短、逐段前缀）。 */
export function isUnderLaunchAncestry(pathText: string, ancestry: string): boolean {
  const splitSegments = (value: string) => value.split(SEGMENT_SEPARATOR_RUN).filter(Boolean);
  const resolvedPath = path.resolve(pathText);
  const resolvedAncestry = path.resolve(ancestry);
  const pathSegments = splitSegments(resolvedPath);
  const ancestrySegments = splitSegments(resolvedAncestry);
  return (
    path.parse(resolvedPath).root === path.parse(resolvedAncestry).root &&
    pathSegments.length < ancestrySegments.length &&
    pathSegments.every((segment, index) => segment === ancestrySegments[index])
  );
}

/** `ZH`（@8199-8207）：在首个 "."/".." 段处截断并去尾部分隔符；全空则原样返回。 */
export function truncatePathAtDotSegment(pathText: string): string {
  let accumulated = "";
  for (const piece of pathText.split(/([\\/]+)/)) {
    if (piece === "." || piece === "..") break;
    accumulated += piece;
  }
  const trimmed = accumulated.replace(/(?<=[^\\/])[\\/]+$/, "");
  return trimmed === "" ? pathText : trimmed;
}

/** `hit`（@8208-8212）：win32 松散路径折叠 —— path.join 后若为非 WSL UNC 前缀则用之，否则回退 ZH。 */
export function collapseWindowsLoosePath(pathText: string): string {
  const joined = path.join(pathText).replace(/(?<=[^\\/])[\\/]+$/, "");
  if (isUncOrDevicePrefixedPath(joined) && !isWslUncPath(joined)) return joined;
  return truncatePathAtDotSegment(pathText);
}

/** `git`（@8213-8219）：POSIX 松散路径折叠 —— 反斜杠开头走 ZH；前导分隔符压成单个 "/"；NFS 挂载根命中则用之。 */
export function collapsePosixLoosePath(pathText: string): string {
  if (pathText.startsWith("\\\\")) return truncatePathAtDotSegment(pathText);
  const collapsed = pathText.replace(/^\/+/, "/");
  const mountRoot = getNfsMountRootCached(collapsed);
  if (mountRoot !== null) return mountRoot;
  return truncatePathAtDotSegment(pathText);
}

/** `_it`（@8463）：按平台分发松散路径折叠。 */
export const collapseLoosePath: (pathText: string) => string =
  process.platform === "win32" ? collapseWindowsLoosePath : collapsePosixLoosePath;

/**
 * `LR`（@8220-8230）：把剩余段拼到已折叠落地路径上。
 * - 落地路径含 win32 歧义段（vo）、无剩余段、或剩余段含 "."/".." → 触发
 *   onCollapsedLanding（仅当有剩余段或 vo 命中），并返回折叠结果（vo 命中时）；
 * - 否则普通 join。
 */
export function joinRemainingSegments(
  landingPath: string,
  remaining: string[],
  onCollapsedLanding?: ((joined: string) => void) | undefined,
): string {
  const ambiguous = hasTrailingDotOrSpaceSegment(landingPath);
  if (remaining.length === 0 || ambiguous || remaining.some((segment) => segment === "." || segment === "..")) {
    if (onCollapsedLanding !== void 0 && (remaining.length > 0 || ambiguous)) onCollapsedLanding(path.join(landingPath, ...remaining));
    return ambiguous ? collapseLoosePath(landingPath) : landingPath;
  }
  return path.join(landingPath, ...remaining);
}

/** `yit`（@8228-8230）：剥掉前导 `..` 段后是否仍含 `..`（逃逸出根的父引用）。 */
export function hasEscapedParentSegment(pathText: string): boolean {
  return containsParentSegment(
    path.isAbsolute(pathText) ? pathText : pathText.replace(/^(?:\.\.(?:[\\/]+|$))+/, ""),
  );
}

/**
 * `bit`（@8231-8240）：Windows 歧义路径形态（U+FFFD 替换符、逃逸父引用、
 * 盘符/根单分隔、`\\?\` 设备命名空间、`. `/` ` 结尾段）。默认按当前平台判定。
 */
export function hasWindowsUnsafePathTraits(pathText: string, isWin32: boolean = process.platform === "win32"): boolean {
  return (
    pathText.includes("\uFFFD") ||
    hasEscapedParentSegment(pathText) ||
    (isWin32 &&
      (/^(?:[A-Za-z]:(?![\\/])|[\\/](?![\\/]))/.test(pathText) ||
        (/^[\\/]{2}\?[\\/]/.test(pathText) && !/^[\\/]{2}\?[\\/](?:[A-Za-z]:[\\/]|UNC[\\/])/i.test(pathText)) ||
        pathText.split(/[\\/]/).some((segment) => segment !== "." && segment !== ".." && /[. ]$/.test(segment))))
  );
}

// ============================================================================
// 网络路径锚点判定（PR/IR/tae/XH/NR/nae/rae/Sit @8248-8280）
// ============================================================================

/** `PR`（@8248-8250）：pa 别名 —— 路径是否为 /network 挂载（带缓存）。 */
export function isNetworkMountCached(pathText: string): boolean {
  return isNetworkMountPathCached(pathText);
}

/** `IR`（@8251-8253）：path 是否被某个"安全网络锚点"覆盖（锚点为 network 挂载、path 对其安全、且 path 在其下或自身为 NFS）。 */
export function isInsideNetworkAnchor(pathText: string, anchors: string[] | undefined): boolean {
  return (
    anchors !== void 0 &&
    anchors.some((anchor) => isNetworkMountPathCached(anchor) && !isUnsafePath(pathText, anchor) && (isPathWithinDirectory(pathText, anchor) || isNfsMountPath(pathText)))
  );
}

/** `tae`（@8254-8256）：是否存在位于 path 之上的 network 锚点。 */
export function isAnchorAbovePath(pathText: string, anchors: string[] | undefined): boolean {
  return anchors !== void 0 && anchors.some((anchor) => isNetworkMountPathCached(anchor) && isPathWithinDirectory(anchor, pathText));
}

/** `XH`（@8257-8261）：path 是否位于 directory 之内（或相等）；单字符根不去尾分隔符。 */
export function isPathWithinDirectory(pathText: string, directory: string): boolean {
  const trimTrailing = (value: string) => (value.length > 1 ? value.replace(/\/+$/, "") : value);
  const [trimmedPath, trimmedDir] = [trimTrailing(pathText), trimTrailing(directory)];
  return trimmedPath === trimmedDir || trimmedPath.startsWith(trimmedDir === "/" ? trimmedDir : trimmedDir + "/");
}

/** `NR`（@8262-8264）：path 相对每个锚点都不安全（或无锚点）。 */
export function isUnsafeAgainstAllAnchors(pathText: string, anchors: string[] | undefined): boolean {
  return anchors === void 0 || anchors.every((anchor) => isUnsafePath(pathText, anchor));
}

/** `nae`（@8265-8267）：path 相对每个锚点都是 UNC 不安全（或无锚点）。 */
export function isUncUnsafeAgainstAllAnchors(pathText: string, anchors: string[] | undefined): boolean {
  return anchors === void 0 || anchors.every((anchor) => isUncPathUnsafeAgainst(pathText, anchor));
}

/** `rae`（@8268-8274）：surfaceNetworkRaw 模式下的折叠落地 —— path 为 NFS 挂载、锚点放行、且 join 后与折叠前的 NFS 前缀一致时，返回 join 结果。 */
export function collapseNetworkRawPath(
  pathText: string,
  anchors: string[] | undefined,
  onCollapsedLanding?: ((joined: string) => void) | undefined,
): string | undefined {
  const mountRoot = isNfsMountPath(pathText) ? getNfsMountRootCached(pathText) : null;
  if (mountRoot === null || !isUnsafeAgainstAllAnchors(mountRoot, anchors)) return void 0;
  const joined = path.join(pathText);
  if (isNfsMountPath(joined) && findNfsMountPrefix(joined) === findNfsMountPrefix(mountRoot)) return joined;
  return joinRemainingSegments(pathText, [], onCollapsedLanding);
}

/** `Sit`（@8275-8280）：从选项取锚点列表（anchors 优先，回退单 anchor）。 */
export function anchorsOf(options?: SegmentWalkOptions | undefined): string[] | undefined {
  if (options?.anchors !== void 0 && options.anchors.length > 0) return options.anchors;
  return options?.anchor !== void 0 ? [options.anchor] : void 0;
}

// ============================================================================
// 分段遍历器（sae/JH/kw/Eit/vit @8282-8446）
// ============================================================================

/** 分段遍历选项（vit 的第二参数）。 */
export interface SegmentWalkOptions {
  /** 信任锚点列表（优先于 anchor）。 */
  anchors?: string[] | undefined;
  /** 单一信任锚点。 */
  anchor?: string | undefined;
  /** 折叠落地回调。 */
  onCollapsedLanding?: ((joined: string) => void) | undefined;
  /** 以"网络原始路径"语义折叠（NFS/UNC 特判）。 */
  surfaceNetworkRaw?: boolean | undefined;
  /** 祖先链不可验证时不吞错，直接判 UNVERIFIED_ANCESTRY。 */
  unreadableAncestry?: "unverified" | undefined;
  /** 启动时的可信祖先路径（EACCES/EPERM 时的放行依据）。 */
  launchAncestry?: string | undefined;
  /** "opaque"：link 文本含 Windows 歧义形态 → OPAQUE_LINK_TEXT。 */
  literalLinkText?: "opaque" | undefined;
  /** 每次 link 跳转回调。 */
  onHop?: ((hop: { composed: string; leaf: boolean; text: string }) => void) | undefined;
  /** 落地结果回调（absent/resolved）。 */
  onOutcome?:
    | ((outcome: { kind: "absent"; at: string; remaining: string[]; fromLinkTarget: boolean; notAFolder?: boolean } | { kind: "resolved"; path: string }) => void)
    | undefined;
}

/** 遍历中单步探测结果（Stats / BigIntStats / readlink 文本 / errno 载体 / undefined）。 */
export type SegmentProbeResult = fsSync.Stats | fsSync.BigIntStats | string | { errno?: string | number | undefined } | undefined;

/** 遍历器所需的 fs 能力子集（SAFE_FS 满足）。 */
export interface SegmentWalkFs {
  lstat(path: string): Promise<SegmentProbeResult>;
  lstatBigint(path: string): Promise<SegmentProbeResult>;
  openDirNoFollow(path: string): Promise<unknown>;
  readlink(path: string): Promise<SegmentProbeResult>;
}

/** 遍历器向 fs 层请求的一步探测。 */
export type SegmentWalkRequest =
  | { kind: "lstat"; path: string }
  | { kind: "opendirNofollow"; path: string }
  | { kind: "readlink"; path: string };

/** `eae`（@8241-8247）：探测错误 → verdict（仅 unreadableAncestry 模式产生哨兵）。 */
export function verdictForProbeError(
  error: SegmentProbeResult,
  options: SegmentWalkOptions | undefined,
  sawSymlinkHops: boolean = false,
  hasAmbiguousSegment: boolean = false,
  trailingDotSegment: boolean = false,
): string | undefined {
  if (options?.unreadableAncestry !== "unverified") return void 0;
  const errno = error !== void 0 && typeof error === "object" && "errno" in error ? (error as { errno?: string | number }).errno : void 0;
  if (errno === "ENOENT" || errno === "ENOTDIR") return void 0;
  if (errno === "ENAMETOOLONG" && !sawSymlinkHops && !hasAmbiguousSegment && !trailingDotSegment) return void 0;
  return UNVERIFIED_ANCESTRY;
}

/** `sae`（@8282-8284）：异步路径安全总检（词法快筛 + SAFE_FS 分段遍历）。 */
export async function isPathUnsafeAsync(pathText: string): Promise<boolean> {
  return (
    containsParentSegment(pathText) ||
    isNonWslUncPath(pathText) ||
    hasNfsMountRoot(pathText) ||
    isExactNetRootPath(pathText) ||
    (await walkSegments(SAFE_FS, pathText)) !== void 0
  );
}

/** `JH`（@8285-8290）：同 sae，但以 surfaceNetworkRaw + unreadableAncestry 模式走指定 fs。 */
export async function isPathUnsafeAsyncDetailed(pathText: string, fsAdapter: SegmentWalkFs = SAFE_FS): Promise<boolean> {
  return (
    containsParentSegment(pathText) ||
    isNonWslUncPath(pathText) ||
    hasNfsMountRoot(pathText) ||
    isExactNetRootPath(pathText) ||
    (await walkSegments(fsAdapter, pathText, { surfaceNetworkRaw: true, unreadableAncestry: "unverified" })) !== void 0
  );
}

/** `kw`（@8291-8306）：驱动 vit 生成器 —— 每步按 kind 调 fs（lstat 可切 lstatBigint + onLstat 回调）。 */
export function walkSegments(
  fsAdapter: SegmentWalkFs,
  pathText: string,
  options?: SegmentWalkOptions | undefined,
  signal?: { aborted?: boolean } | undefined,
  onLstat?: ((path: string, result: SegmentProbeResult) => void) | undefined,
): Promise<string | undefined> {
  return driveSegmentWalker(segmentWalkGenerator(pathText, options), signal, async (step) => {
    if (step.kind === "lstat") {
      if (onLstat === void 0) return fsAdapter.lstat(step.path);
      let result: SegmentProbeResult;
      try {
        result = await fsAdapter.lstatBigint(step.path);
      } catch (error) {
        onLstat(step.path, void 0);
        throw error;
      }
      onLstat(step.path, result);
      return result;
    }
    if (step.kind === "opendirNofollow") {
      await fsAdapter.openDirNoFollow(step.path);
      return "ok";
    }
    return fsAdapter.readlink(step.path);
  });
}

/** `Eit`（@8307-8319）：同步生成器 + 异步探测的驱动循环；signal.aborted → UNVERIFIED_ANCESTRY；探测异常折叠为 { errno }。 */
export async function driveSegmentWalker(
  walker: Generator<SegmentWalkRequest, string | undefined, SegmentProbeResult>,
  signal: { aborted?: boolean } | undefined,
  probe: (step: SegmentWalkRequest) => Promise<SegmentProbeResult>,
): Promise<string | undefined> {
  let previous: SegmentProbeResult;
  for (;;) {
    const step = walker.next(previous);
    if (step.done) return step.value;
    if (signal?.aborted === true) return UNVERIFIED_ANCESTRY;
    try {
      previous = await probe(step.value);
    } catch (error) {
      previous = { errno: getErrorCodeFromUnknown(error) };
    }
  }
}

/** `p`（@8332）：生成器最大跳数（symlink 深度上限 64）。 */
const MAX_SYMLINK_HOPS = 64;

/**
 * `vit`（@8320-8446）：逐段解析路径的核心生成器。
 * 每步 yield 一个探测请求；返回值语义：
 *   - 返回字符串（含 Ph/Qse 哨兵或折叠落地路径）→ 遍历判"不安全/有结论"；
 *   - 返回 undefined → 顺利解析或由锚点体系另行裁决。
 * [还原省略] 本函数为逐字转录的 120 行状态机：UNC/NFS 锚点短路、darwin
 * /dev/fd 特判、ENOENT/ENOTDIR/ENAMETOOLONG 之外的 errno 走 opendirNofollow
 * 探测、EPERM/EACCES 走 launchAncestry 放行、symlink 循环检测（\x00 连接键）、
 * 相对/绝对 link 目标的段替换与 onHop 通知 —— 全部分支与顺序与产物一致。
 */
export function* segmentWalkGenerator(
  pathText: string,
  options?: SegmentWalkOptions | undefined,
): Generator<SegmentWalkRequest, string | undefined, SegmentProbeResult> {
  const anchors = anchorsOf(options);
  if (isNetworkMountCached(pathText) && !isInsideNetworkAnchor(pathText, anchors)) return pathText;
  if ((isUncOrDevicePrefixedPath(pathText) && !isWslUncPath(pathText) && isUncUnsafeAgainstAllAnchors(pathText, anchors)) || (isNfsMountPath(pathText) && isUnsafeAgainstAllAnchors(pathText, anchors))) return;
  const resolved = path.resolve(pathText);
  const root = path.parse(resolved).root;
  let currentBase = root;
  let segments = resolved.slice(root.length).split(SEGMENT_SEPARATOR_RUN).filter(Boolean);
  let symlinkHops = 0;
  let minSegmentCount = segments.length;
  let ancestrySuspended = false;
  let walkedNonLink = false;
  let seenLinks: Set<string> | undefined;
  const hasAmbiguousSegment = () => segments.some((segment) => hasTrailingDotOrSpaceSegment(segment));
  const trailingDotSegment = () => /[. ]$/.test(segments[0]);
  while (segments.length > 0 && symlinkHops < MAX_SYMLINK_HOPS) {
    if (ancestrySuspended && hasTrailingDotOrSpaceSegment(segments[0])) return UNVERIFIED_ANCESTRY;
    const joined = path.join(currentBase, segments[0]);
    if ((isNfsMountPath(joined) && isUnsafeAgainstAllAnchors(joined, anchors)) || (isNetworkMountCached(joined) && !(isInsideNetworkAnchor(joined, anchors) || isAnchorAbovePath(joined, anchors))))
      return joinRemainingSegments(joined, segments.slice(1), options?.onCollapsedLanding);
    if (isMacOsHiddenMountPath(joined)) {
      if (options?.surfaceNetworkRaw === true || options?.unreadableAncestry === "unverified") return UNVERIFIED_ANCESTRY;
      return joinRemainingSegments(joined, segments.slice(1), options?.onCollapsedLanding);
    }
    const devFdProbe = process.platform === "darwin" && joined !== "/dev/fd" && isPathWithinDirectory(joined, "/dev/fd");
    if (devFdProbe && path.dirname(joined) === "/dev/fd" && segments.some((segment, index) => index > 0 && (segment === ".." || segment === "."))) {
      segments.shift();
      while (segments[0] === "." && segments.length > 1) segments.shift();
      currentBase = joined;
      continue;
    }
    const probed: SegmentProbeResult = devFdProbe ? { errno: "ENOENT" } : yield { kind: "lstat", path: joined };
    if (probed === void 0 || typeof probed === "string" || "errno" in probed) {
      if (
        process.platform !== "win32" &&
        typeof probed === "object" &&
        "errno" in probed &&
        (probed as { errno?: string | number }).errno !== void 0 &&
        (probed as { errno?: string | number }).errno !== "ENOENT" &&
        (probed as { errno?: string | number }).errno !== "ENOTDIR" &&
        (probed as { errno?: string | number }).errno !== "ENAMETOOLONG"
      ) {
        if (typeof (yield { kind: "opendirNofollow", path: joined }) === "string") {
          walkedNonLink = true;
          segments.shift();
          currentBase = joined;
          continue;
        }
      }
      if (
        options?.launchAncestry &&
        !walkedNonLink &&
        typeof probed === "object" &&
        "errno" in probed &&
        ((probed as { errno?: string | number }).errno === "EPERM" || (probed as { errno?: string | number }).errno === "EACCES") &&
        isUnderLaunchAncestry(joined, options.launchAncestry)
      ) {
        ancestrySuspended = true;
        segments.shift();
        currentBase = joined;
        continue;
      }
      if (
        typeof probed === "object" &&
        "errno" in probed &&
        ((probed as { errno?: string | number }).errno === "ENOENT" || (probed as { errno?: string | number }).errno === "ENOTDIR")
      )
        options?.onOutcome?.({
          kind: "absent",
          at: currentBase,
          remaining: [...segments],
          fromLinkTarget: segments.length > minSegmentCount,
          ...((probed as { errno?: string | number }).errno === "ENOTDIR" && { notAFolder: true }),
        });
      return verdictForProbeError(probed, options, symlinkHops > 0, hasAmbiguousSegment(), trailingDotSegment());
    }
    // 至此 probed 必为 Stats/BigIntStats（errno/字符串/undefined 分支均已在上方退出）。
    const stats = probed as fsSync.Stats | fsSync.BigIntStats;
    walkedNonLink = true;
    if (!stats.isSymbolicLink()) {
      segments.shift();
      currentBase = joined;
      continue;
    }
    symlinkHops++;
    const linkKey = joined + "\x00" + segments.join("\x00");
    if ((seenLinks ??= new Set<string>()).has(linkKey)) return;
    seenLinks.add(linkKey);
    const linkTextProbe = yield { kind: "readlink", path: joined };
    if (typeof linkTextProbe !== "string") return verdictForProbeError(linkTextProbe, options, symlinkHops > 0, hasAmbiguousSegment(), trailingDotSegment());
    const linkText = linkTextProbe;
    if (options?.literalLinkText === "opaque" && hasWindowsUnsafePathTraits(linkText)) return OPAQUE_LINK_TEXT;
    if (!path.isAbsolute(linkText)) {
      const linkSegments = linkText.split(SEGMENT_SEPARATOR_RUN).filter(Boolean);
      if (options?.surfaceNetworkRaw === true) {
        const collapsed = collapseNetworkRawPath(
          (currentBase.endsWith(path.sep) ? currentBase : currentBase + path.sep) + [...linkSegments, ...segments.slice(1)].join(path.sep),
          anchors,
          options?.onCollapsedLanding,
        );
        if (collapsed !== void 0) return collapsed;
      }
      segments.shift();
      options?.onHop?.({ composed: path.resolve(currentBase, linkText, ...segments), leaf: segments.length === 0, text: linkText });
      minSegmentCount = Math.min(minSegmentCount, segments.length);
      segments = [...linkSegments, ...segments];
      continue;
    }
    const linkTarget = linkText;
    if (options?.surfaceNetworkRaw === true && segments.length > 1 && isExactNetRootPath(linkTarget)) {
      const collapsed = collapseNetworkRawPath([linkTarget, ...segments.slice(1)].join(path.sep), anchors, options?.onCollapsedLanding);
      if (collapsed !== void 0) return collapsed;
    }
    if (
      (isUncOrDevicePrefixedPath(linkTarget) && !isWslUncPath(linkTarget) && isUncUnsafeAgainstAllAnchors(linkTarget, anchors)) ||
      (isNfsMountPath(linkTarget) && isUnsafeAgainstAllAnchors(linkTarget, anchors)) ||
      (isNetworkMountCached(linkTarget) && !(isInsideNetworkAnchor(linkTarget, anchors) || (segments.length > 1 && isAnchorAbovePath(linkTarget, anchors))))
    ) {
      segments.shift();
      return joinRemainingSegments(linkTarget, segments, options?.onCollapsedLanding);
    }
    if (options?.surfaceNetworkRaw === true && hasTrailingDotOrSpaceSegment(linkTarget) && (isUncOrDevicePrefixedPath(linkTarget) || hasNfsMountRoot(linkTarget) || isNetworkMountPathCached(linkTarget) || isExactNetRootPath(linkTarget))) {
      segments.shift();
      return segments.length === 0 ? linkTarget : linkTarget + path.sep + segments.join(path.sep);
    }
    segments.shift();
    const linkRoot = path.parse(linkTarget).root || path.sep;
    const joinedRoot = path.parse(joined).root;
    const crossToDeviceRoot = /^[\\/]$/.test(linkRoot) && joinedRoot !== "" && !/^[\\/]$/.test(joinedRoot);
    if (crossToDeviceRoot && (options?.surfaceNetworkRaw === true || options?.unreadableAncestry === "unverified")) return UNVERIFIED_ANCESTRY;
    options?.onHop?.({ composed: segments.length === 0 ? linkTarget : path.resolve(linkTarget, ...segments), leaf: segments.length === 0, text: linkText });
    currentBase = crossToDeviceRoot ? joinedRoot : linkRoot;
    walkedNonLink = false;
    minSegmentCount = Math.min(minSegmentCount, segments.length);
    segments = [...linkTarget.slice(linkRoot.length).split(SEGMENT_SEPARATOR_RUN).filter(Boolean), ...segments];
  }
  if (segments.length > 0 && options?.literalLinkText === "opaque") return OPAQUE_LINK_TEXT;
  if (segments.length > 0) return UNVERIFIED_ANCESTRY;
  if (symlinkHops > 0 && isExactNetRootPath(currentBase)) return currentBase;
  if (isNetworkMountCached(currentBase) && !isInsideNetworkAnchor(currentBase, anchors)) return currentBase;
  if (segments.length === 0) options?.onOutcome?.({ kind: "resolved", path: currentBase });
  return;
}

/** `$t`（@8447-8449）：取全局 SafeFs 门面。 */
export function getSafeFs(): SafeFsFacade {
  return SAFE_FS;
}

/** `aae`（@8450-8462）：从已打开句柄读满 length 字节（可选 isFile 预检；kind==="file" 时以位置读，否则顺序读）。 */
async function readFileHandleBytes(handle: fsp.FileHandle, length: number, kind?: "file" | undefined): Promise<Buffer> {
  const positioned = kind !== void 0 ? kind === "file" : (await handle.stat()).isFile();
  const chunks: Buffer[] = [];
  let total = 0;
  while (total < length) {
    const chunk = Buffer.allocUnsafe(Math.min(65536, length - total));
    const { bytesRead } = await handle.read(chunk, 0, chunk.length, positioned ? total : null);
    if (bytesRead === 0) break;
    chunks.push(chunk.subarray(0, bytesRead));
    total += bytesRead;
  }
  return Buffer.concat(chunks, total);
}

// ============================================================================
// `xy` SafeFs 门面（Fr 模块 init @8468-8787）
// ============================================================================

/**
 * `xy`（@8470-8787）：SafeFs 门面 —— 全部异步方法走 fs/promises，全部同步方法
 * 走 node:fs 并带慢操作插桩；mkdir recursive + EEXIST 吞掉；appendFile 带 mode
 * 时走 "ax" 开门；realpath 走 NFC 归一（pr）。
 */
export const SAFE_FS = {
  cwd(): string {
    return process.cwd();
  },

  existsSync(pathText: string): boolean {
    return withSlowOperationSpan(`fs.existsSync(${pathText})`, () => fsSync.existsSync(pathText));
  },

  async stat(pathText: string): Promise<fsSync.Stats> {
    return fsp.stat(pathText);
  },

  async lstat(pathText: string): Promise<fsSync.Stats> {
    return fsp.lstat(pathText);
  },

  async openDirNoFollow(pathText: string): Promise<void> {
    if (process.platform === "win32") throw Error("openDirNoFollow is a POSIX-only examination probe");
    await (await fsp.open(pathText, fsSync.constants.O_DIRECTORY | fsSync.constants.O_NOFOLLOW)).close();
  },

  openDirNoFollowSync(pathText: string): void {
    if (process.platform === "win32") throw Error("openDirNoFollowSync is a POSIX-only examination probe");
    const fd = fsSync.openSync(pathText, fsSync.constants.O_DIRECTORY | fsSync.constants.O_NOFOLLOW);
    fsSync.closeSync(fd);
  },

  async lstatBigint(pathText: string): Promise<fsSync.BigIntStats> {
    return fsp.lstat(pathText, { bigint: true });
  },

  async statBigint(pathText: string): Promise<fsSync.BigIntStats> {
    return fsp.stat(pathText, { bigint: true });
  },

  async readdir(pathText: string): Promise<fsSync.Dirent[]> {
    return fsp.readdir(pathText, { withFileTypes: true });
  },

  async unlink(pathText: string): Promise<void> {
    return fsp.unlink(pathText);
  },

  async rmdir(pathText: string): Promise<void> {
    return fsp.rmdir(pathText);
  },

  async rm(pathText: string, options?: RmOptions): Promise<void> {
    return fsp.rm(pathText, options);
  },

  async mkdir(pathText: string, options?: MakeDirectoryOptions): Promise<void> {
    try {
      await fsp.mkdir(pathText, { recursive: true, ...options });
    } catch (error) {
      if (getErrorCodeFromUnknown(error) !== "EEXIST") throw error;
    }
  },

  async readFile(pathText: string, encoding: { encoding: BufferEncoding }): Promise<string> {
    return fsp.readFile(pathText, { encoding: encoding.encoding });
  },

  async rename(oldPath: string, newPath: string): Promise<void> {
    return fsp.rename(oldPath, newPath);
  },

  async realpath(pathText: string): Promise<string> {
    return normalizeNfcOnDarwin(await fsp.realpath(pathText));
  },

  async readlink(pathText: string): Promise<string> {
    return fsp.readlink(pathText);
  },

  async copyFile(srcPath: string, destPath: string): Promise<void> {
    return fsp.copyFile(srcPath, destPath);
  },

  async appendFile(pathText: string, data: string | Uint8Array, options?: { mode?: Mode }): Promise<void> {
    if (options?.mode !== void 0)
      try {
        const handle = await fsp.open(pathText, "ax", options.mode);
        try {
          await handle.appendFile(data);
        } finally {
          await handle.close();
        }
        return;
      } catch (error) {
        if (getErrorCodeFromUnknown(error) !== "EEXIST") throw error;
      }
    return fsp.appendFile(pathText, data);
  },

  async symlink(targetPath: string, pathText: string, type?: Parameters<typeof fsp.symlink>[2]): Promise<void> {
    return fsp.symlink(targetPath, pathText, type);
  },

  async link(existingPath: string, newPath: string): Promise<void> {
    return fsp.link(existingPath, newPath);
  },

  async chmod(pathText: string, mode: Mode): Promise<void> {
    return fsp.chmod(pathText, mode);
  },

  statSync(pathText: string): fsSync.Stats {
    return withSlowOperationSpan(`fs.statSync(${pathText})`, () => fsSync.statSync(pathText));
  },

  lstatSync(pathText: string): fsSync.Stats {
    return withSlowOperationSpan(`fs.lstatSync(${pathText})`, () => fsSync.lstatSync(pathText));
  },

  readFileSync(pathText: string, encoding: { encoding: BufferEncoding }): string {
    return withSlowOperationSpan(`fs.readFileSync(${pathText})`, () => fsSync.readFileSync(pathText, { encoding: encoding.encoding }));
  },

  readSync(pathText: string, spec: { length: number }): { buffer: Buffer; bytesRead: number } {
    return withSlowOperationSpan(`fs.readSync(${pathText}, ${spec.length} bytes)`, () => {
      let fd: number | undefined = void 0;
      try {
        fd = fsSync.openSync(pathText, "r");
        const chunks: Buffer[] = [];
        let offset = 0;
        while (offset < spec.length) {
          const chunk = Buffer.allocUnsafe(Math.min(65536, spec.length - offset));
          const bytesRead = fsSync.readSync(fd, chunk, 0, chunk.length, offset);
          if (bytesRead === 0) break;
          chunks.push(chunk.subarray(0, bytesRead));
          offset += bytesRead;
        }
        return { buffer: Buffer.concat(chunks, offset), bytesRead: offset };
      } finally {
        if (fd !== void 0) fsSync.closeSync(fd);
      }
    });
  },

  appendFileSync(pathText: string, data: string | Uint8Array, options?: { mode?: Mode }): void {
    withSlowOperationSpan(`fs.appendFileSync(${pathText}, ${data.length} chars)`, () => {
      if (options?.mode !== void 0)
        try {
          const fd = fsSync.openSync(pathText, "ax", options.mode);
          try {
            fsSync.appendFileSync(fd, data);
          } finally {
            fsSync.closeSync(fd);
          }
          return;
        } catch (error) {
          if (getErrorCodeFromUnknown(error) !== "EEXIST") throw error;
        }
      fsSync.appendFileSync(pathText, data);
    });
  },

  unlinkSync(pathText: string): void {
    withSlowOperationSpan(`fs.unlinkSync(${pathText})`, () => {
      fsSync.unlinkSync(pathText);
    });
  },

  renameSync(oldPath: string, newPath: string): void {
    withSlowOperationSpan(`fs.renameSync(${oldPath} ${RENAME_ARROW} ${newPath})`, () => {
      fsSync.renameSync(oldPath, newPath);
    });
  },

  readlinkSync(pathText: string): string {
    return withSlowOperationSpan(`fs.readlinkSync(${pathText})`, () => fsSync.readlinkSync(pathText));
  },

  realpathSync(pathText: string): string {
    return withSlowOperationSpan(`fs.realpathSync(${pathText})`, () => normalizeNfcOnDarwin(fsSync.realpathSync(pathText)));
  },

  mkdirSync(pathText: string, options?: { mode?: Mode }): void {
    withSlowOperationSpan(`fs.mkdirSync(${pathText})`, () => {
      const mkdirOptions: { recursive: true; mode?: Mode } = { recursive: true };
      if (options?.mode !== void 0) mkdirOptions.mode = options.mode;
      try {
        fsSync.mkdirSync(pathText, mkdirOptions);
      } catch (error) {
        if (getErrorCodeFromUnknown(error) !== "EEXIST") throw error;
      }
    });
  },

  readdirSync(pathText: string): fsSync.Dirent[] {
    return withSlowOperationSpan(`fs.readdirSync(${pathText})`, () => fsSync.readdirSync(pathText, { withFileTypes: true }));
  },

  rmSync(pathText: string, options?: RmOptions): void {
    withSlowOperationSpan(`fs.rmSync(${pathText})`, () => {
      fsSync.rmSync(pathText, options);
    });
  },

  createWriteStream(pathText: string): fsSync.WriteStream {
    return fsSync.createWriteStream(pathText);
  },

  async readFileBytes(pathText: string, length?: number | undefined): Promise<Buffer> {
    if (length === void 0) return fsp.readFile(pathText);
    const handle = await fsp.open(pathText, readOnlyNonBlockingFlags());
    try {
      if (!(await handle.stat()).isFile()) return Buffer.alloc(0);
      return await readFileHandleBytes(handle, length, "file");
    } finally {
      await handle.close();
    }
  },

  async readFileFdGated(pathText: string, maxLength: number): Promise<{ content: string; stats: fsSync.Stats } | null> {
    try {
      const extraFlags = noFollowOpenFlags();
      if (extraFlags === 0) {
        if (!(await fsp.lstat(pathText)).isFile()) return null;
      }
      const handle = await fsp.open(pathText, fsSync.constants.O_RDONLY | extraFlags);
      try {
        const stats = await handle.stat();
        if (!stats.isFile() || stats.size > maxLength) return null;
        const size = Number(stats.size);
        const buffer = Buffer.allocUnsafe(size);
        let read = 0;
        while (read < size) {
          const { bytesRead } = await handle.read(buffer, read, size - read, read);
          if (bytesRead === 0) break;
          read += bytesRead;
        }
        return { content: (read < size ? buffer.subarray(0, read) : buffer).toString("utf8"), stats };
      } finally {
        await handle.close();
      }
    } catch {
      return null;
    }
  },
};

/** SAFE_FS 门面的推断类型（供宿主模块与测试使用）。 */
export type SafeFsFacade = typeof SAFE_FS;
