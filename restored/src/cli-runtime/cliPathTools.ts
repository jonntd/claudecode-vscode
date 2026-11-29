/**
 * 内嵌 CLI bundle —— 路径工具：子路径判定、路径头提取、打开标志、带信任锚的
 * 符号链接祖先游走（ancestry walk）、symlink 状态解析与 EPERM realpath 兜底。
 * 依赖的网络路径/UNC 信任判定族（Tu/S_/a7/lUe/…，@69339-69860）属独立区间，
 * 按既有还原文件 src/cli-runtime/pathTrustBox.ts 引用；错误码提取复用
 * src/cli-runtime/errorTelemetryHelpers.ts。
 *
 * 来源：vendor/bundle.pretty.js 72146-72482。
 *
 * 原始压缩符号 → 新命名对照表：
 *   QYt（@72146）      → RENAME_ARROW（"→"）
 *   eZt（@72147-72149）→ getNoFollowOpenFlags（win32 → 0，否则 O_NOFOLLOW|O_NONBLOCK）
 *   QUe（@72150-72152）→ getReadOpenFlags（win32 → "r"，否则 O_RDONLY|O_NONBLOCK|O_NOCTTY）
 *   GS（@72153）       → PATH_SEGMENT_SPLIT_RE
 *   eFe（@72154-72161）→ isStrictPathPrefix（任务标注 isSubpath；实际为严格前缀/祖先判定）
 *   m8（@72162-72170） → extractPathHeadLexical
 *   tZt（@72171-72175）→ extractWin32PathHead
 *   nZt（@72176-72182）→ extractPosixPathHead
 *   rZt（@72183）      → extractPlatformPathHead
 *   DN（@72184-72191） → joinHeadAndTail
 *   nm（@72192）       → UNVERIFIED_ANCESTRY（"\x00unverified-ancestry"）
 *   h8（@72193）       → OPAQUE_LINK_TEXT（"\x00opaque-link-text"）
 *   oZt（@72194-72196）→ hasRelativeParentTraversal
 *   iZt（@72197-72206）→ isOpaqueLinkTarget
 *   nDe（@72207-72213）→ unreadableAncestryOutcome
 *   uN（@72214-72216） → isNetworkVolumePath（S_ 别名 → isNetworkVolumeCached）
 *   dN（@72217-72219） → isCoveredByNetworkAnchor
 *   rDe（@72220-72222）→ hasNetworkAnchorInside
 *   h7（@72223-72227） → isPathWithinDirectory
 *   LN（@72228-72230） → differsFromAllAnchors
 *   oDe（@72231-72233）→ differsFromAllAnchorsUnc
 *   iDe（@72234-72240）→ surfaceNetworkRawPath
 *   sZt（@72241-72244）→ anchorsOfOptions
 *   aZt（@72245-72247）→ isSensitiveExamPathDefault
 *   tFe（@72248-72256）→ isSensitiveExamPathWith
 *   nFe（@72257-72263）→ walkAncestrySync
 *   g7（@72264-72279） → walkAncestryAsync
 *   lZt（@72280-72291）→ driveAncestrySync
 *   cZt（@72292-72304）→ driveAncestryAsync
 *   rFe（@72305-72428）→ ancestryWalkGenerator
 *   uZt（@72429-72440）→ resolveSymlinkState
 *   dZt（@72441-72457）→ launchAncestryOf（M7t → cwdOutsideBackgroundSession）
 *   pZt（@72458-72482）→ realpathWithEpermFallback
 *
 * 依赖（既有还原文件）：
 *   Sn（@69339）→ errorCodeOf                  （./errorTelemetryHelpers）
 *   bi（@69436）→ normalizeDarwinNfc           （./pathTrustBox）
 *   Tu → isUncLikePath / JM → hasParentTraversal / jS → hasTrailingDotSpaceSegment /
 *   fE → isMacOsMagicVolumePath / X7t → uncTrustDiffers / qN → extractNetworkServerFromPosixPath /
 *   lUe → pathTrustDiffers / gp → isNetworkPathPosix / mE → hasNetworkPrefix /
 *   a7 → networkPrefixOfCached / zS → isNetRootPath / S_ → isNetworkVolumeCached /
 *   l7 → isPlainUncPath / c_ → isWslUncPath / pUe → isDarwinNetworkVolume （./pathTrustBox）
 *   M7t（@67484）→ cwdOutsideBackgroundSession（./usageSignals）
 *   pn（@60029）→ node:path
 *
 * 循环依赖说明：aZt/tFe（@72245-72256）默认适配器为 _7（@72483，见 ./cliHardenedFs），
 * 而 cliHardenedFs 又消费本文件的打开标志/判路工具；两侧引用均只发生在函数体内
 * （延迟求值），与产物单作用域行为一致。
 */

import * as nodeFs from "node:fs";
import type { BigIntStats, Stats } from "node:fs";
import * as nodePath from "node:path";

import { hardenedFs } from "./cliHardenedFs";
import { errorCodeOf } from "./errorTelemetryHelpers";
import {
  hasNetworkPrefix,
  hasParentTraversal,
  hasTrailingDotSpaceSegment,
  isDarwinNetworkVolume,
  isMacOsMagicVolumePath,
  isNetRootPath,
  isNetworkPathPosix,
  isNetworkVolumeCached,
  isPlainUncPath,
  isUncLikePath,
  isWslUncPath,
  networkPrefixOfCached,
  normalizeDarwinNfc,
  extractNetworkServerFromPosixPath,
  pathTrustDiffers,
  uncTrustDiffers,
} from "./pathTrustBox";
import { cwdOutsideBackgroundSession } from "./usageSignals";

/* ------------------------------------------------------------------ */
/* 打开标志与基础常量（QYt / eZt / QUe / GS，@72146-72153）              */
/* ------------------------------------------------------------------ */

/** QYt → RENAME_ARROW：renameSync 埋点标签中的箭头。 */
export const RENAME_ARROW = "→";

// Rt（@60027）= require("fs")：打开标志经 nodeFs.constants 引用（逐字等价）。

/** eZt → getNoFollowOpenFlags：readFileFdGated 的附加标志（win32 → 0）。 */
export function getNoFollowOpenFlags(): number {
  return process.platform === "win32" ? 0 : nodeFs.constants.O_NOFOLLOW | nodeFs.constants.O_NONBLOCK;
}

/** QUe → getReadOpenFlags：readFileBytes 的打开形态（win32 → "r" 字符串标志）。 */
export function getReadOpenFlags(): string | number {
  return process.platform === "win32"
    ? "r"
    : nodeFs.constants.O_RDONLY | nodeFs.constants.O_NONBLOCK | nodeFs.constants.O_NOCTTY;
}

/** GS → PATH_SEGMENT_SPLIT_RE：路径段切分（win32 混合分隔符）。 */
export const PATH_SEGMENT_SPLIT_RE = process.platform === "win32" ? /[\\/]+/ : /\/+/;

/* ------------------------------------------------------------------ */
/* 路径头提取与拼接（eFe / m8 / tZt / nZt / rZt / DN，@72154-72191）      */
/* ------------------------------------------------------------------ */

/**
 * eFe → isStrictPathPrefix：词法严格前缀判定（任务标注 "isSubpath"，但产物语义为
 * e 是 t 的严格前缀 —— e 为 t 的祖先且两者不相等；游走中用于判断尚未越过
 * launchAncestry）。双方 resolve 后同根（盘符/"/"），e 的段序列是 t 的
 * 真前缀且严格更短。
 */
export function isStrictPathPrefix(candidate: string, other: string): boolean {
  const splitSegments = (value: string): string[] => value.split(PATH_SEGMENT_SPLIT_RE).filter(Boolean);
  const resolvedCandidate = nodePath.resolve(candidate);
  const resolvedOther = nodePath.resolve(other);
  const candidateSegments = splitSegments(resolvedCandidate);
  const otherSegments = splitSegments(resolvedOther);
  return (
    nodePath.parse(resolvedCandidate).root === nodePath.parse(resolvedOther).root &&
    candidateSegments.length < otherSegments.length &&
    candidateSegments.every((segment, index) => segment === otherSegments[index])
  );
}

/**
 * m8 → extractPathHeadLexical：按段扫描取路径头。
 * 遇 "."/".." 段即止（保留已累积文本，含分隔符）；再剥尾部多余分隔符；
 * 结果为空时回退原串。
 */
export function extractPathHeadLexical(path: string): string {
  let head = "";
  for (const piece of path.split(/([\\/]+)/)) {
    if (piece === "." || piece === "..") break;
    head += piece;
  }
  const trimmed = head.replace(/(?<=[^\\/])[\\/]+$/, "");
  return trimmed === "" ? path : trimmed;
}

/**
 * tZt → extractWin32PathHead：join 归一化并剥尾部分隔符后，若为 UNC 且非 WSL
 * 则直接返回；否则回退词法提取。
 */
export function extractWin32PathHead(path: string): string {
  const normalized = nodePath.join(path).replace(/(?<=[^\\/])[\\/]+$/, "");
  if (isUncLikePath(normalized) && !isWslUncPath(normalized)) return normalized;
  return extractPathHeadLexical(path);
}

/**
 * nZt → extractPosixPathHead：UNC 形态原样走词法提取；否则折叠前导分隔符后
 * 优先返回 network/<server> 前缀，再回退词法提取。
 */
export function extractPosixPathHead(path: string): string {
  if (path.startsWith("\\\\")) return extractPathHeadLexical(path);
  const collapsed = path.replace(/^\/+/, "/");
  const networkPrefix = networkPrefixOfCached(collapsed);
  if (networkPrefix !== null) return networkPrefix;
  return extractPathHeadLexical(path);
}

/** rZt → extractPlatformPathHead：按平台选择 win32/posix 提取器。 */
export const extractPlatformPathHead: (path: string) => string = process.platform === "win32" ? extractWin32PathHead : extractPosixPathHead;

/**
 * DN → joinHeadAndTail：头 + 尾段拼接。
 * 尾为空、头含设备段形态或尾含 "."/".." 段时走折叠分支：
 * 有剩余尾段或头为设备段形态时回调 onCollapsedLanding（拼接串）；
 * 返回头（设备段形态走平台头提取），否则直接 join。
 */
export function joinHeadAndTail(
  head: string,
  tail: string[],
  onCollapsedLanding?: (path: string) => void,
): string {
  const headIsDeviceSegment = hasTrailingDotSpaceSegment(head);
  if (tail.length === 0 || headIsDeviceSegment || tail.some((segment) => segment === "." || segment === "..")) {
    if (onCollapsedLanding !== undefined && (tail.length > 0 || headIsDeviceSegment)) onCollapsedLanding(nodePath.join(head, ...tail));
    return headIsDeviceSegment ? extractPlatformPathHead(head) : head;
  }
  return nodePath.join(head, ...tail);
}

/* ------------------------------------------------------------------ */
/* 哨兵与透明度判定（nm / h8 / oZt / iZt / nDe，@72192-72213）            */
/* ------------------------------------------------------------------ */

/** nm → UNVERIFIED_ANCESTRY：祖先链不可验证的哨兵返回值。 */
export const UNVERIFIED_ANCESTRY = "\x00unverified-ancestry";
/** h8 → OPAQUE_LINK_TEXT：链接目标不可信（不透明）的哨兵返回值。 */
export const OPAQUE_LINK_TEXT = "\x00opaque-link-text";

/** oZt → hasRelativeParentTraversal：剥掉前导 ".." 串后仍含父目录段。 */
export function hasRelativeParentTraversal(path: string): boolean {
  return hasParentTraversal(nodePath.isAbsolute(path) ? path : path.replace(/^(?:\.\.(?:[\\/]+|$))+/, ""));
}

/**
 * iZt → isOpaqueLinkTarget：链接目标是否不可信（win32 默认按 win32 规则）。
 * 含 U+FFFD、剥离 ".." 后仍有父段、或（win32）盘符/单分隔符形态、
 * "\\\\?\\\\" 非标准子前缀、任一段以点/空格收尾。
 */
export function isOpaqueLinkTarget(target: string, isWin32: boolean = process.platform === "win32"): boolean {
  return (
    target.includes("�") ||
    hasRelativeParentTraversal(target) ||
    (isWin32 &&
      (/^(?:[A-Za-z]:(?![\\/])|[\\/](?![\\/]))/.test(target) ||
        (/^[\\/]{2}\?[\\/]/.test(target) && !/^[\\/]{2}\?[\\/](?:[A-Za-z]:[\\/]|UNC[\\/])/i.test(target)) ||
        target.split(/[\\/]/).some((segment) => segment !== "." && segment !== ".." && /[. ]$/.test(segment))))
  );
}

/**
 * nDe → unreadableAncestryOutcome：不可读祖先的返回值裁决。
 * 仅在 unreadableAncestry === "unverified" 时生效；ENOENT/ENOTDIR → undefined；
 * ENAMETOOLONG 且未发生跳转/无设备段/头不以点空格收尾 → undefined；否则哨兵。
 */
export function unreadableAncestryOutcome(
  probe: AncestryProbeResult,
  options: AncestryWalkOptions | undefined,
  hasHops = false,
  hasDeviceSegment = false,
  headEndsWithDotOrSpace = false,
): string | undefined {
  if (options?.unreadableAncestry !== "unverified") return;
  const errno = probe !== undefined && typeof probe === "object" && "errno" in probe ? probe.errno : undefined;
  if (errno === "ENOENT" || errno === "ENOTDIR") return;
  if (errno === "ENAMETOOLONG" && !hasHops && !hasDeviceSegment && !headEndsWithDotOrSpace) return;
  return UNVERIFIED_ANCESTRY;
}

/* ------------------------------------------------------------------ */
/* 信任锚辅助（uN / dN / rDe / h7 / LN / oDe / iDe / sZt，@72214-72244）  */
/* ------------------------------------------------------------------ */

/** uN → isNetworkVolumePath：网络卷判定（S_ → isNetworkVolumeCached 别名）。 */
export function isNetworkVolumePath(path: string): boolean {
  return isNetworkVolumeCached(path);
}

/**
 * dN → isCoveredByNetworkAnchor：anchors 中是否存在网络卷锚，
 * 与 e 同信任域且（e 在锚内或 e 为网络路径）。
 */
export function isCoveredByNetworkAnchor(path: string, anchors: string[] | undefined): boolean {
  return (
    anchors !== undefined &&
    anchors.some(
      (anchor) =>
        isNetworkVolumeCached(anchor) && !pathTrustDiffers(path, anchor) && (isPathWithinDirectory(path, anchor) || isNetworkPathPosix(path)),
    )
  );
}

/** rDe → hasNetworkAnchorInside：anchors 中是否存在位于 e 之内的网络卷锚。 */
export function hasNetworkAnchorInside(path: string, anchors: string[] | undefined): boolean {
  return anchors !== undefined && anchors.some((anchor) => isNetworkVolumeCached(anchor) && isPathWithinDirectory(anchor, path));
}

/** h7 → isPathWithinDirectory：容忍尾部分隔符的前缀包含判定（"/" 自含）。 */
export function isPathWithinDirectory(path: string, directory: string): boolean {
  const trimTrailing = (value: string): string => (value.length > 1 ? value.replace(/\/+$/, "") : value);
  const [trimmedPath, trimmedDirectory] = [trimTrailing(path), trimTrailing(directory)];
  return trimmedPath === trimmedDirectory || trimmedPath.startsWith(trimmedDirectory === "/" ? trimmedDirectory : trimmedDirectory + "/");
}

/** LN → differsFromAllAnchors：e 对全部锚的信任域判定均为「不同」。 */
export function differsFromAllAnchors(path: string, anchors: string[] | undefined): boolean {
  return anchors === undefined || anchors.every((anchor) => pathTrustDiffers(path, anchor));
}

/** oDe → differsFromAllAnchorsUnc：同上，按 UNC 信任域规则。 */
export function differsFromAllAnchorsUnc(path: string, anchors: string[] | undefined): boolean {
  return anchors === undefined || anchors.every((anchor) => uncTrustDiffers(path, anchor));
}

/**
 * iDe → surfaceNetworkRawPath：surfaceNetworkRaw 形态下由 network 前缀合成路径。
 * 前缀缺失或被任一锚覆盖 → undefined；join 后网络前缀的服务器段一致 → 直接返回；
 * 否则经 joinHeadAndTail 折叠（空尾）。
 */
export function surfaceNetworkRawPath(
  path: string,
  anchors: string[] | undefined,
  onCollapsedLanding?: (path: string) => void,
): string | undefined {
  const prefix = isNetworkPathPosix(path) ? networkPrefixOfCached(path) : null;
  if (prefix === null || !differsFromAllAnchors(prefix, anchors)) return;
  const joined = nodePath.join(path);
  if (isNetworkPathPosix(joined) && extractNetworkServerFromPosixPath(joined) === extractNetworkServerFromPosixPath(prefix)) return joined;
  return joinHeadAndTail(path, [], onCollapsedLanding);
}

/** sZt → anchorsOfOptions：取锚列表（anchors 数组优先，单个 anchor 兜底为数组）。 */
export function anchorsOfOptions(options: AncestryWalkOptions | undefined): string[] | undefined {
  if (options?.anchors !== undefined && options.anchors.length > 0) return options.anchors;
  return options?.anchor !== undefined ? [options.anchor] : undefined;
}

/* ------------------------------------------------------------------ */
/* 祖先游走类型面                                                        */
/* ------------------------------------------------------------------ */

/** fs 探针失败形态：仅观察 errno 字段（键恒在，值可为 undefined —— 与驱动层
 * `{ errno: Sn(error) }` 折叠形态一致；键必在是 `"errno" in` 窄化的前提）。 */
export interface ErrnoCarrier {
  errno: string | number | undefined;
}

/** lstat/readlink 探针结果（成功为 Stats/BigIntStats/字符串，失败带 errno）。 */
export type AncestryProbeResult = Stats | BigIntStats | ErrnoCarrier | string | undefined;

/** 游走器向驱动层请求的一步探测。 */
export type AncestryStep = { kind: "lstat"; path: string } | { kind: "opendirNofollow"; path: string } | { kind: "readlink"; path: string };

/** onOutcome 上报的终态。 */
export type AncestryOutcome =
  | { kind: "absent"; at: string; remaining: string[]; fromLinkTarget: boolean; notAFolder?: boolean }
  | { kind: "resolved"; path: string };

/** onHop 上报的单次符号链接跳转。 */
export interface AncestryHop {
  composed: string;
  leaf: boolean;
  text: string;
}

/** 游走选项（与产物字段一一对应；锚、透明度、网络裸面与回调）。 */
export interface AncestryWalkOptions {
  anchors?: string[];
  anchor?: string;
  surfaceNetworkRaw?: boolean;
  unreadableAncestry?: "unverified";
  literalLinkText?: "opaque";
  launchAncestry?: string | null;
  onCollapsedLanding?: (path: string) => void;
  onOutcome?: (outcome: AncestryOutcome) => void;
  onHop?: (hop: AncestryHop) => void;
}

/** 异步探测适配器面（_7 满足）。 */
export interface AncestryFsAsync {
  lstat(path: string): Promise<Stats>;
  lstatBigint(path: string): Promise<BigIntStats>;
  openDirNoFollow(path: string): Promise<void>;
  readlink(path: string): Promise<string>;
}

/** 同步探测适配器面（_7 满足）。 */
export interface AncestryFsSync {
  lstatSync(path: string): Stats;
  openDirNoFollowSync(path: string): unknown;
  readlinkSync(path: string): string;
}

/* ------------------------------------------------------------------ */
/* 敏感性探针入口（aZt / tFe，@72245-72256）                             */
/* ------------------------------------------------------------------ */

/** aZt → isSensitiveExamPathDefault：词法/信任域判定 + 默认适配器（_7）游走。 */
export async function isSensitiveExamPathDefault(path: string): Promise<boolean> {
  return (
    hasParentTraversal(path) ||
    isPlainUncPath(path) ||
    hasNetworkPrefix(path) ||
    isNetRootPath(path) ||
    (await walkAncestryAsync(hardenedFs, path)) !== undefined
  );
}

/** tFe → isSensitiveExamPathWith：同上，指定适配器并以 surfaceNetworkRaw + unverified 模式游走。 */
export async function isSensitiveExamPathWith(path: string, fsAdapter: AncestryFsAsync = hardenedFs): Promise<boolean> {
  return (
    hasParentTraversal(path) ||
    isPlainUncPath(path) ||
    hasNetworkPrefix(path) ||
    isNetRootPath(path) ||
    (await walkAncestryAsync(fsAdapter, path, { surfaceNetworkRaw: true, unreadableAncestry: "unverified" })) !== undefined
  );
}

/* ------------------------------------------------------------------ */
/* 游走驱动（nFe / g7 / lZt / cZt，@72257-72304）                        */
/* ------------------------------------------------------------------ */

/** nFe → walkAncestrySync：同步驱动游走器。 */
export function walkAncestrySync(fsAdapter: AncestryFsSync, path: string, options?: AncestryWalkOptions): string | undefined {
  return driveAncestrySync(ancestryWalkGenerator(path, options), (step) => {
    if (step.kind === "lstat") return fsAdapter.lstatSync(step.path);
    if (step.kind === "opendirNofollow") return (fsAdapter.openDirNoFollowSync(step.path), "ok");
    return fsAdapter.readlinkSync(step.path);
  });
}

/** g7 → walkAncestryAsync：异步驱动游走器（signal 中止 → 哨兵；onLstat 记录 lstat 结果）。 */
export function walkAncestryAsync(
  fsAdapter: AncestryFsAsync,
  path: string,
  options?: AncestryWalkOptions,
  signal?: { aborted?: boolean },
  onLstat?: (path: string, stats: Stats | BigIntStats | undefined) => void,
): Promise<string | undefined> {
  return driveAncestryAsync(
    ancestryWalkGenerator(path, options),
    signal,
    async (step): Promise<AncestryProbeResult> => {
      if (step.kind === "lstat") {
        if (onLstat === undefined) return fsAdapter.lstat(step.path);
        let stats: BigIntStats | undefined;
        try {
          stats = await fsAdapter.lstatBigint(step.path);
        } catch (error) {
          throw (onLstat(step.path, undefined), error);
        }
        return (onLstat(step.path, stats), stats);
      }
      if (step.kind === "opendirNofollow") return ((await fsAdapter.openDirNoFollow(step.path)), "ok");
      return fsAdapter.readlink(step.path);
    },
  );
}

/** lZt → driveAncestrySync：同步循环驱动；探测异常折叠为 { errno: code }。 */
function driveAncestrySync(
  generator: Generator<AncestryStep, string | undefined, AncestryProbeResult>,
  step: (value: AncestryStep) => AncestryProbeResult,
): string | undefined {
  let last: AncestryProbeResult;
  for (;;) {
    const result = generator.next(last);
    if (result.done) return result.value;
    try {
      last = step(result.value);
    } catch (error) {
      last = { errno: errorCodeOf(error) };
    }
  }
}

/** cZt → driveAncestryAsync：异步循环驱动；中止 → 哨兵；探测异常折叠为 { errno: code }。 */
async function driveAncestryAsync(
  generator: Generator<AncestryStep, string | undefined, AncestryProbeResult>,
  signal: { aborted?: boolean } | undefined,
  step: (value: AncestryStep) => Promise<AncestryProbeResult>,
): Promise<string | undefined> {
  let last: AncestryProbeResult;
  for (;;) {
    const result = generator.next(last);
    if (result.done) return result.value;
    if (signal?.aborted === true) return UNVERIFIED_ANCESTRY;
    try {
      last = await step(result.value);
    } catch (error) {
      last = { errno: errorCodeOf(error) };
    }
  }
}

/* ------------------------------------------------------------------ */
/* 游走器本体（rFe，@72305-72428）                                       */
/* ------------------------------------------------------------------ */

/**
 * rFe → ancestryWalkGenerator：逐段 lstat/readlink 游走，返回最终路径、哨兵或
 * undefined（不确定）。控制流与产物逐分支一致：
 * - 起点即网络卷且无锚覆盖 → 原样返回；UNC/网络对全部锚不可信 → undefined；
 * - 头为 macOS 魔法卷：surfaceNetworkRaw/unverified → 哨兵，否则折叠拼接；
 * - darwin /dev/fd 合成段折叠；lstat 失败走 opendirNofollow 探测、launchAncestry
 *   EPERM/EACCES 折叠、ENOENT/ENOTDIR 上报 absent，最终由 nDe 裁决；
 * - 非符号链接 → 前进；符号链接 → 访问环检测 + 相对/绝对目标分别展开；
 *   surfaceNetworkRaw 命中 → 由 iDe/前缀直接合成；信任域命中 → 折叠拼接；
 * - 跨根（T）展开时游走上限 64 次；溢出 → 不透明/哨兵；
 * - 终点为 net 根或网络卷且无锚覆盖 → 原样返回，否则上报 resolved 或 undefined。
 */
function* ancestryWalkGenerator(
  path: string,
  options: AncestryWalkOptions | undefined,
): Generator<AncestryStep, string | undefined, AncestryProbeResult> {
  const anchors = anchorsOfOptions(options);
  if (isNetworkVolumePath(path) && !isCoveredByNetworkAnchor(path, anchors)) return path;
  if ((isUncLikePath(path) && !isWslUncPath(path) && differsFromAllAnchorsUnc(path, anchors)) || (isNetworkPathPosix(path) && differsFromAllAnchors(path, anchors)))
    return;
  const resolved = nodePath.resolve(path);
  const root = nodePath.parse(resolved).root;
  let cursor = root;
  let segments = resolved.slice(root.length).split(PATH_SEGMENT_SPLIT_RE).filter(Boolean);
  let hopCount = 0;
  let minSegmentsAfterHops = segments.length;
  let launchAncestryCollapsed = false;
  let openedDirectory = false;
  let visited: Set<string> | undefined;
  const maxHops = 64;
  const hasDeviceSegmentRemaining = (): boolean => segments.some((segment) => hasTrailingDotSpaceSegment(segment));
  const headEndsWithDotOrSpace = (): boolean => /[. ]$/.test(segments[0]);
  while (segments.length > 0 && hopCount < maxHops) {
    if (launchAncestryCollapsed && hasTrailingDotSpaceSegment(segments[0])) return UNVERIFIED_ANCESTRY;
    const joined = nodePath.join(cursor, segments[0]);
    if (
      (isNetworkPathPosix(joined) && differsFromAllAnchors(joined, anchors)) ||
      (isNetworkVolumePath(joined) && !(isCoveredByNetworkAnchor(joined, anchors) || hasNetworkAnchorInside(joined, anchors)))
    )
      return joinHeadAndTail(joined, segments.slice(1), options?.onCollapsedLanding);
    if (isMacOsMagicVolumePath(joined)) {
      if (options?.surfaceNetworkRaw === true || options?.unreadableAncestry === "unverified") return UNVERIFIED_ANCESTRY;
      return joinHeadAndTail(joined, segments.slice(1), options?.onCollapsedLanding);
    }
    const isDevFdSynthetic = process.platform === "darwin" && joined !== "/dev/fd" && isPathWithinDirectory(joined, "/dev/fd");
    if (isDevFdSynthetic && nodePath.dirname(joined) === "/dev/fd" && segments.some((segment, index) => index > 0 && (segment === ".." || segment === "."))) {
      segments.shift();
      while (segments[0] === "." && segments.length > 1) segments.shift();
      cursor = joined;
      continue;
    }
    const probe: AncestryProbeResult = isDevFdSynthetic ? { errno: "ENOENT" } : yield { kind: "lstat", path: joined };
    if (probe === undefined || typeof probe === "string" || "errno" in probe) {
      if (
        process.platform !== "win32" &&
        typeof probe === "object" &&
        "errno" in probe &&
        probe.errno !== undefined &&
        probe.errno !== "ENOENT" &&
        probe.errno !== "ENOTDIR" &&
        probe.errno !== "ENAMETOOLONG"
      ) {
        if (typeof (yield { kind: "opendirNofollow", path: joined }) === "string") {
          openedDirectory = true;
          segments.shift();
          cursor = joined;
          continue;
        }
      }
      if (
        options?.launchAncestry &&
        !openedDirectory &&
        typeof probe === "object" &&
        "errno" in probe &&
        (probe.errno === "EPERM" || probe.errno === "EACCES") &&
        isStrictPathPrefix(joined, options.launchAncestry)
      ) {
        launchAncestryCollapsed = true;
        segments.shift();
        cursor = joined;
        continue;
      }
      if (typeof probe === "object" && "errno" in probe && (probe.errno === "ENOENT" || probe.errno === "ENOTDIR"))
        options?.onOutcome?.({
          kind: "absent",
          at: cursor,
          remaining: [...segments],
          fromLinkTarget: segments.length > minSegmentsAfterHops,
          ...(probe.errno === "ENOTDIR" && { notAFolder: true }),
        });
      return unreadableAncestryOutcome(probe, options, hopCount > 0, hasDeviceSegmentRemaining(), headEndsWithDotOrSpace());
    }
    const stats = probe;
    openedDirectory = true;
    if (!stats.isSymbolicLink()) {
      segments.shift();
      cursor = joined;
      continue;
    }
    hopCount++;
    const visitKey = joined + "\x00" + segments.join("\x00");
    if ((visited ??= new Set<string>()).has(visitKey)) return;
    visited.add(visitKey);
    const linkResult = yield { kind: "readlink", path: joined };
    if (typeof linkResult !== "string") return unreadableAncestryOutcome(linkResult, options, hopCount > 0, hasDeviceSegmentRemaining(), headEndsWithDotOrSpace());
    const linkTarget = linkResult;
    if (options?.literalLinkText === "opaque" && isOpaqueLinkTarget(linkTarget)) return OPAQUE_LINK_TEXT;
    if (!nodePath.isAbsolute(linkTarget)) {
      const relativeSegments = linkTarget.split(PATH_SEGMENT_SPLIT_RE).filter(Boolean);
      if (options?.surfaceNetworkRaw === true) {
        const composed = surfaceNetworkRawPath(
          (cursor.endsWith(nodePath.sep) ? cursor : cursor + nodePath.sep) + [...relativeSegments, ...segments.slice(1)].join(nodePath.sep),
          anchors,
          options?.onCollapsedLanding,
        );
        if (composed !== undefined) return composed;
      }
      segments.shift();
      options?.onHop?.({ composed: nodePath.resolve(cursor, linkTarget, ...segments), leaf: segments.length === 0, text: linkTarget });
      minSegmentsAfterHops = Math.min(minSegmentsAfterHops, segments.length);
      segments = [...relativeSegments, ...segments];
      continue;
    }
    const absoluteTarget = linkTarget;
    if (options?.surfaceNetworkRaw === true && segments.length > 1 && isNetRootPath(absoluteTarget)) {
      const composed = surfaceNetworkRawPath([absoluteTarget, ...segments.slice(1)].join(nodePath.sep), anchors, options?.onCollapsedLanding);
      if (composed !== undefined) return composed;
    }
    if (
      (isUncLikePath(absoluteTarget) && !isWslUncPath(absoluteTarget) && differsFromAllAnchorsUnc(absoluteTarget, anchors)) ||
      (isNetworkPathPosix(absoluteTarget) && differsFromAllAnchors(absoluteTarget, anchors)) ||
      (isNetworkVolumePath(absoluteTarget) && !(isCoveredByNetworkAnchor(absoluteTarget, anchors) || (segments.length > 1 && hasNetworkAnchorInside(absoluteTarget, anchors))))
    )
      return (segments.shift(), joinHeadAndTail(absoluteTarget, segments, options?.onCollapsedLanding));
    if (
      options?.surfaceNetworkRaw === true &&
      hasTrailingDotSpaceSegment(absoluteTarget) &&
      (isUncLikePath(absoluteTarget) || hasNetworkPrefix(absoluteTarget) || isNetworkVolumeCached(absoluteTarget) || isNetRootPath(absoluteTarget))
    )
      return (segments.shift(), segments.length === 0 ? absoluteTarget : absoluteTarget + nodePath.sep + segments.join(nodePath.sep));
    segments.shift();
    const targetRoot = nodePath.parse(absoluteTarget).root || nodePath.sep;
    const joinedRoot = nodePath.parse(joined).root;
    const crossRootToDrive = /^[\\/]$/.test(targetRoot) && joinedRoot !== "" && !/^[\\/]$/.test(joinedRoot);
    if (crossRootToDrive && (options?.surfaceNetworkRaw === true || options?.unreadableAncestry === "unverified")) return UNVERIFIED_ANCESTRY;
    options?.onHop?.({ composed: segments.length === 0 ? absoluteTarget : nodePath.resolve(absoluteTarget, ...segments), leaf: segments.length === 0, text: linkTarget });
    cursor = crossRootToDrive ? joinedRoot : targetRoot;
    openedDirectory = false;
    minSegmentsAfterHops = Math.min(minSegmentsAfterHops, segments.length);
    segments = [...absoluteTarget.slice(targetRoot.length).split(PATH_SEGMENT_SPLIT_RE).filter(Boolean), ...segments];
  }
  if (segments.length > 0 && options?.literalLinkText === "opaque") return OPAQUE_LINK_TEXT;
  if (segments.length > 0) return UNVERIFIED_ANCESTRY;
  if (hopCount > 0 && isNetRootPath(cursor)) return cursor;
  if (isNetworkVolumePath(cursor) && !isCoveredByNetworkAnchor(cursor, anchors)) return cursor;
  if (segments.length === 0) options?.onOutcome?.({ kind: "resolved", path: cursor });
  return;
}

/* ------------------------------------------------------------------ */
/* symlink 状态与 realpath 兜底（uZt / dZt / pZt，@72429-72482）          */
/* ------------------------------------------------------------------ */

/** uZt → resolveSymlinkState 的结果面。 */
export interface SymlinkState {
  resolvedPath: string;
  isSymlink: boolean;
  isCanonical: boolean;
}

/**
 * uZt → resolveSymlinkState：先按信任域短路；再同步游走：
 * 哨兵 → 原样；有返回 → 视为 symlink（非 canonical）；游走为空 → realpathSync，
 * 成功为 canonical，失败原样。
 */
export function resolveSymlinkState(fsAdapter: AncestryFsSync & { realpathSync(path: string): string; cwd(): string }, path: string): SymlinkState {
  if ((isUncLikePath(path) && !isWslUncPath(path)) || isNetworkPathPosix(path) || isDarwinNetworkVolume(path))
    return { resolvedPath: path, isSymlink: false, isCanonical: false };
  const walked = walkAncestrySync(fsAdapter, path);
  if (walked === UNVERIFIED_ANCESTRY) return { resolvedPath: path, isSymlink: false, isCanonical: false };
  if (walked !== undefined) return { resolvedPath: walked, isSymlink: true, isCanonical: false };
  try {
    const real = realpathWithEpermFallback(fsAdapter, path);
    return { resolvedPath: real, isSymlink: real !== path, isCanonical: true };
  } catch {
    return { resolvedPath: path, isSymlink: false, isCanonical: false };
  }
}

/**
 * dZt → launchAncestryOf：从后台会话遮蔽后的 cwd 出发，取与当前 cwd 的公共
 * 前缀（同根），作为启动祖先；无公共段 → null。
 */
export function launchAncestryOf(fsAdapter: { cwd(): string }): string | null {
  const initialCwd = cwdOutsideBackgroundSession();
  if (initialCwd === null) return null;
  try {
    const resolvedInitial = nodePath.resolve(initialCwd);
    const resolvedCurrent = nodePath.resolve(fsAdapter.cwd());
    const root = nodePath.parse(resolvedInitial).root;
    if (root !== nodePath.parse(resolvedCurrent).root) return null;
    const initialSegments = resolvedInitial.slice(root.length).split(PATH_SEGMENT_SPLIT_RE).filter(Boolean);
    const currentSegments = resolvedCurrent.slice(root.length).split(PATH_SEGMENT_SPLIT_RE).filter(Boolean);
    let shared = 0;
    while (shared < initialSegments.length && shared < currentSegments.length && initialSegments[shared] === currentSegments[shared]) shared++;
    return shared > 0 ? nodePath.join(root, ...initialSegments.slice(0, shared)) : null;
  } catch {
    return null;
  }
}

/**
 * pZt → realpathWithEpermFallback：realpathSync 失败且为 EPERM/EACCES 时，
 * 以 launchAncestry + surfaceNetworkRaw + unverified 模式游走复核：
 * 游走有返回或无终态 → 原错误重抛；absent → 合成 ENOENT 错误；否则 NFC 归一化返回。
 */
export function realpathWithEpermFallback(
  fsAdapter: AncestryFsSync & { realpathSync(path: string): string; cwd(): string },
  path: string,
): string {
  try {
    return fsAdapter.realpathSync(path);
  } catch (error) {
    const code = errorCodeOf(error);
    if (code !== "EPERM" && code !== "EACCES") throw error;
    let outcome: AncestryOutcome | undefined;
    const launchAncestry = launchAncestryOf(fsAdapter);
    const walked = walkAncestrySync(fsAdapter, path, {
      unreadableAncestry: "unverified",
      surfaceNetworkRaw: true,
      launchAncestry,
      onOutcome: (reported) => {
        outcome = reported;
      },
    });
    if (walked !== undefined || outcome === undefined) throw error;
    if (outcome.kind === "absent")
      throw Object.assign(Error("ENOENT: no such file or directory"), { code: "ENOENT", syscall: "realpath", path });
    return normalizeDarwinNfc(outcome.path);
  }
}
