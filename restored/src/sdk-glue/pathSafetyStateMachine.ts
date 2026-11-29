/**
 * pathSafetyStateMachine —— SDK 胶水层：写入路径安全判定状态机（向调用方
 * 逐级提问 isLink/networkJunction/realpath/writable）与符号链接 `..` 逃逸
 * 走查（最多 40 层）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [94359-94374]  状态机异步驱动器                    tBn
 *   - [94375-94387]  networkJunction 选项 + 提问应答     nBn/rBn
 *   - [94388-94413]  判定生成器（outside/unverified/inside/null）oBn
 *   - [94414-94418]  isLink 提问（带缓存）               Hq
 *   - [94419-94431]  单路径分类（network/gone/unverified/real） jq
 *   - [94432-94438]  平台门 + 可写探测生成器             wje/ONe
 *   - [94452-94482]  writable 提问链 + 同步 access 判定  PNe/Cje/xje/Aje（x7t 同体）
 *   - [94483-94519]  符号链接 `..` 逃逸走查（40 层）      iBn/sBn
 *
 * 原始压缩符号 → 新命名对照表：
 *   tBn  → drivePathSafetyStateMachine（异步驱动：应答异常 throw 回生成器）
 *   oBn  → classifyWritePathGenerator
 *   nBn  → NETWORK_JUNCTION_OPTIONS（unreadableAncestry/surfaceNetworkRaw/literalLinkText）
 *   rBn  → answerPathSafetyQuestion
 *   Hq   → askIsLinkCached
 *   jq   → classifyPathKind
 *   wje  → isPosixWriteProbePlatform（_E() 非 windows/wsl）
 *   _E   → getPlatformKind（../env/platformInfo）
 *   ONe  → probeTargetWritable
 *   PNe  → askWritable
 *   Cje  → writableVerdictFromError（EACCES/EPERM/EROFS → "no"）
 *   xje  → accessWritableSync
 *   Aje  → anyUidCanWrite（逐候选 euid 询问 x7t）
 *   x7t  → effectiveUidWritableCheck（原 bundle 67041；跨批私有 → 本文件同体副本）
 *   iBn  → MAX_SYMLINK_ESCAPE_ROUNDS（40）
 *   sBn  → hasUnprotectedDirectoryOrLinkEscape
 *   Sn   → getErrorCodeFromUnknown（../core/pathSafety `ioe` 同体）
 *   eYt  → isNetworkLikePath（Tu||gp||pUe||fE 组合，见下）
 *   Tu   → isUncOrDevicePrefixedPath（../core/pathSafety `xi` 同体）
 *   gp   → isNfsMountPath（../core/pathSafety `Io`：非 win32 且具 NFS 挂载根，
 *          即 a7/aUe @69601 语义）
 *   pUe  → darwin && isNetworkMountCached（S_ @69636 的 /network 首段判定，
 *          即 safeFs 的 Wre 语义）
 *   fE   → isMacOsHiddenMountPath（../core/pathSafety `dy` 同体）
 *   c_   → isWslUncPath（../core/pathSafety `fa` 同体）
 *   c7   → stripWin32ExtendedPrefix（../core/pathSafety `s2` 同体，@69699）
 *   eFe  → isProperAncestryPrefix（原 bundle 72154；同根 + 真前缀 → 本文件同体副本）
 *   g7   → walkSegments（../core/safeFs `kw` 同体：生成器 + lstat/opendirNofollow/
 *          readlink 探测驱动）
 *   nm   → UNVERIFIED_ANCESTRY（"\x00unverified-ancestry"，../core/safeFs）
 *   h8   → OPAQUE_LINK_TEXT（"\x00opaque-link-text"，../core/safeFs）
 *   Qi/pn → path（node:path）
 *   La   → fsSync（node:fs）
 *   Eje  → fsPromises（node:fs/promises）
 *   vje  → util（node:util，仅 promisify）
 *   yi   → getSafeFs（../core/safeFs 的 `_7` 门面，tBn 内作为应答 fs）
 *
 * 还原省略（按任务规则标注）：
 *   - `// [还原省略] g7 完整网络走查`：networkJunction 提问的应答直接复用
 *     ../core/safeFs 的 walkSegments（原 g7 @72264-72277 即该驱动器的 SDK
 *     侧同体），其底层的 segmentWalkGenerator 完整状态机在 safeFs 批次还原。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - oBn 结论：null（gone/首段判定失败）| {path, folder, kind: "inside"} |
 *     {kind: "unverified"} | {kind: "outside", targetWritable: "yes"|"no"|"unknown"}。
 *   - folder 本身是软链 → 直接 "outside"（targetWritable 经 ONe 探测）。
 *   - folder 分类含 network → "unverified"；full path 分类含 network →
 *     "outside" + targetWritable "unknown"。
 *   - folder.real 是 full.real 的真祖先 → "inside"，否则 "outside"。
 *   - writable 提问链：先探目标文件、命中 "yes" 即返；再探父目录；两处皆
 *     "no" 才 "no"，否则 "unknown"。
 *   - sBn：任一层目录非"确定目录"（全部候选 euid 不可写且 accessSync 不可写）
 *     → true；软链文本在首个非 `..` 段之后再出现 `..` → true（逃逸）；无软链
 *     走完全程 → false；软链重解析后重来，至多 41 轮（0..40）；任何异常 → true。
 */

import * as path from "path";
import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as util from "util";

import {
  getSafeFs,
  isNetworkMountCached,
  OPAQUE_LINK_TEXT,
  SegmentWalkFs,
  SegmentWalkOptions,
  UNVERIFIED_ANCESTRY,
  walkSegments,
} from "../core/safeFs";
import {
  getErrorCodeFromUnknown,
  isMacOsHiddenMountPath,
  isNfsMountPath,
  isUncOrDevicePrefixedPath,
  isWslUncPath,
  stripWin32ExtendedPrefix,
} from "../core/pathSafety";
import { getPlatformKind } from "../env/platformInfo";

// ---------------------------------------------------------------------------
// 类型（oBn/jq/ONe 的取值域）
// ---------------------------------------------------------------------------

/** 单路径分类结果（jq 的返回值）。 */
export type PathKindVerdict = "gone" | "unverified" | { network: string } | { real: string };

/** 可写探测三值（ONe/PNe/Cje/xje 的取值域）。 */
export type WritableVerdict = "yes" | "no" | "unknown";

/** oBn 的整体结论（null 或三类对象）。 */
export type WritePathVerdict =
  | null
  | { path: string; folder: string; kind: "outside"; targetWritable: WritableVerdict }
  | { path: string; folder: string; kind: "unverified" }
  | { path: string; folder: string; kind: "inside" };

/** 状态机向调用方提出的问题（yield 的载荷）。 */
export type PathSafetyQuestion =
  | { ask: "isLink"; path: string }
  | { ask: "networkJunction"; path: string }
  | { ask: "realpath"; path: string }
  | { ask: "writable"; path: string };

/** sBn 的候选身份参数（d3n @104614 构造：euid 列表 + groups 取值函数）。 */
export interface UidCandidates {
  uids: number[];
  groups: () => number[];
}

// ---------------------------------------------------------------------------
// [94359-94374] tBn：状态机异步驱动器
// ---------------------------------------------------------------------------

/**
 * `tBn`（@94359-94374）→ drivePathSafetyStateMachine：驱动 oBn 生成器；
 * 每个提问交由 answerPathSafetyQuestion（应答 fs 为 yi() = SAFE_FS 门面），
 * 应答方抛错时以 generator.throw 注回生成器（由 classifyPathKind 的
 * try/catch 归类为 gone/unverified，或在首段判定处直接转 null）。
 */
export async function drivePathSafetyStateMachine(
  folder: string,
  segments: readonly string[],
  leafIsLink: boolean | undefined,
  state: Map<string, boolean> | undefined,
): Promise<WritePathVerdict> {
  const safeFs = getSafeFs();
  const walker = classifyWritePathGenerator(folder, segments, leafIsLink, state);
  let step = walker.next();
  while (!step.done) {
    let answer: boolean | string | undefined;
    try {
      answer = await answerPathSafetyQuestion(safeFs, step.value);
    } catch (error) {
      step = walker.throw(error);
      continue;
    }
    step = walker.next(answer);
  }
  return step.value;
}

// ---------------------------------------------------------------------------
// [94375-94387] nBn/rBn：networkJunction 选项 + 提问应答
// ---------------------------------------------------------------------------

/** `nBn`（@94375）：networkJunction 走查选项（逐字一致）。 */
export const NETWORK_JUNCTION_OPTIONS: SegmentWalkOptions = {
  unreadableAncestry: "unverified",
  surfaceNetworkRaw: true,
  literalLinkText: "opaque",
};

/**
 * `rBn`（@94376-94387）→ answerPathSafetyQuestion：四类提问的默认应答。
 * isLink → lstat.isSymbolicLink()；networkJunction → walkSegments（原 g7）；
 * realpath → realpath.native + win32 扩展前缀剥离；writable → access(W_OK)。
 */
async function answerPathSafetyQuestion(
  fs: SegmentWalkFs,
  question: PathSafetyQuestion,
): Promise<boolean | string | undefined> {
  switch (question.ask) {
    case "isLink":
      return ((await fs.lstat(question.path)) as fsSync.Stats).isSymbolicLink();
    case "networkJunction":
      // [还原省略] g7 完整网络走查：walkSegments 即原 g7 的 SDK 侧同体驱动器。
      return walkSegments(fs, question.path, NETWORK_JUNCTION_OPTIONS);
    case "realpath":
      return stripWin32ExtendedPrefix(await util.promisify(fsSync.realpath.native)(question.path));
    case "writable":
      return (await fsPromises.access(question.path, fsSync.constants.W_OK), true);
  }
}

// ---------------------------------------------------------------------------
// [94388-94418] oBn/Hq：判定生成器 + isLink 缓存提问
// ---------------------------------------------------------------------------

/**
 * `oBn`（@94388-94413）→ classifyWritePathGenerator：
 * 1. folder 自身经软链（isLink 提问）→ full path 分类 + 可写探测 → "outside"；
 * 2. 否则逐段 isLink（前缀段走 state 缓存；末段优先用调用方给定的 leafIsLink，
 *    未给定时无缓存直问），全程无软链 → 首段判定失败 → null；
 * 3. 对 full path 与 folder 各做一次 classifyPathKind：任一 "gone" → null；
 *    folder 为 unverified/network 或 full path 为 unverified → "unverified"；
 *    folder.real 是 full.real 的真祖先 → "inside"；否则 "outside" + 可写探测。
 */
export function* classifyWritePathGenerator(
  folder: string,
  segments: readonly string[],
  leafIsLink: boolean | undefined,
  state: Map<string, boolean> | undefined,
): Generator<PathSafetyQuestion, WritePathVerdict, boolean | string | undefined> {
  const fullPath = path.join(folder, ...segments);
  let folderIsLink: boolean;
  try {
    folderIsLink = yield* askIsLinkCached(path.resolve(folder), state);
    if (!folderIsLink) {
      let walked = folder;
      let escaped = false;
      for (const [index, segment] of segments.entries()) {
        walked = path.join(walked, segment);
        escaped =
          index === segments.length - 1 ? (leafIsLink ?? (yield* askIsLinkCached(walked))) : yield* askIsLinkCached(walked, state);
        if (escaped) break;
      }
      if (!escaped) return null;
    }
  } catch {
    return null;
  }
  if (folderIsLink) {
    const targetWritable = isPosixWriteProbePlatform() ? yield* probeTargetWritable(yield* classifyPathKind(fullPath)) : "unknown";
    return { path: fullPath, folder, kind: "outside", targetWritable };
  }
  const fullKind = yield* classifyPathKind(fullPath);
  const folderKind = yield* classifyPathKind(folder);
  if (fullKind === "gone" || folderKind === "gone") return null;
  if (folderKind === "unverified" || "network" in folderKind || fullKind === "unverified")
    return { path: fullPath, folder, kind: "unverified" };
  if ("real" in fullKind && isProperAncestryPrefix(folderKind.real, fullKind.real))
    return { path: fullPath, folder, kind: "inside" };
  const targetWritable = yield* probeTargetWritable(fullKind);
  return { path: fullPath, folder, kind: "outside", targetWritable };
}

/** `Hq`（@94414-94418）→ askIsLinkCached：isLink 提问，可选 Map 缓存。 */
function* askIsLinkCached(
  pathText: string,
  cache?: Map<string, boolean> | undefined,
): Generator<PathSafetyQuestion, boolean, boolean | string | undefined> {
  let cached = cache?.get(pathText);
  if (cached === void 0) {
    cached = (yield { ask: "isLink", path: pathText }) === true;
    cache?.set(pathText, cached);
  }
  return cached;
}

// ---------------------------------------------------------------------------
// [94419-94438] jq/wje：单路径分类 + 平台门
// ---------------------------------------------------------------------------

/**
 * `eYt`（@69591）→ isNetworkLikePath：词法网络类路径（UNC/设备前缀 ‖ NFS 挂载
 * 根 ‖ darwin /network ‖ macOS 隐藏挂载）。
 */
function isNetworkLikePath(pathText: string): boolean {
  return (
    isUncOrDevicePrefixedPath(pathText) ||
    isNfsMountPath(pathText) ||
    (process.platform === "darwin" && isNetworkMountCached(pathText)) ||
    isMacOsHiddenMountPath(pathText)
  );
}

/**
 * `jq`（@94419-94431）→ classifyPathKind：词法网络类（非 WSL）→ {network}；
 * 否则先问 networkJunction（哨兵 → "unverified"；字符串 → {network}；undefined
 * → 继续问 realpath）；realpath 字符串 → {real}，否则 "unverified"；异常按
 * errno 归类：ENOENT/ENOTDIR → "gone"，其余 → "unverified"。
 */
function* classifyPathKind(pathText: string): Generator<PathSafetyQuestion, PathKindVerdict, boolean | string | undefined> {
  if (isNetworkLikePath(pathText) && !isWslUncPath(pathText)) return { network: pathText };
  try {
    const junction = yield { ask: "networkJunction", path: pathText };
    if (junction === UNVERIFIED_ANCESTRY || junction === OPAQUE_LINK_TEXT) return "unverified";
    if (typeof junction === "string") return { network: junction };
    const real = yield { ask: "realpath", path: pathText };
    return typeof real === "string" ? { real } : "unverified";
  } catch (error) {
    const code = getErrorCodeFromUnknown(error);
    return code === "ENOENT" || code === "ENOTDIR" ? "gone" : "unverified";
  }
}

/** `wje`（@94432-94438）→ isPosixWriteProbePlatform：平台识别非 windows/wsl。 */
function isPosixWriteProbePlatform(): boolean {
  try {
    const platform = getPlatformKind();
    return platform !== "windows" && platform !== "wsl";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// [94440-94519] ONe/PNe/Cje/xje/Aje/x7t：可写探测链
// ---------------------------------------------------------------------------

/**
 * `ONe`（@94440-94451）→ probeTargetWritable：仅对 {real} 分类且 POSIX 平台
 * 生效；先探 real 本身、命中 "yes" 即返；再探父目录；两处皆 "no" 才 "no"；
 * 其余/异常 → "unknown"。
 */
function* probeTargetWritable(
  kind: PathKindVerdict,
): Generator<PathSafetyQuestion, WritableVerdict, boolean | string | undefined> {
  try {
    if (typeof kind === "string" || !("real" in kind) || !isPosixWriteProbePlatform()) return "unknown";
    const fileVerdict = yield* askWritable(kind.real);
    if (fileVerdict === "yes") return "yes";
    const folderVerdict = yield* askWritable(path.dirname(kind.real));
    if (folderVerdict === "yes") return "yes";
    return fileVerdict === "no" && folderVerdict === "no" ? "no" : "unknown";
  } catch {
    return "unknown";
  }
}

/** `PNe`（@94452-94458）→ askWritable：writable 提问；应答方不抛即 "yes"。 */
function* askWritable(pathText: string): Generator<PathSafetyQuestion, WritableVerdict, boolean | string | undefined> {
  try {
    yield { ask: "writable", path: pathText };
    return "yes";
  } catch (error) {
    return writableVerdictFromError(error);
  }
}

/** `Cje`（@94459-94468）→ writableVerdictFromError：EACCES/EPERM/EROFS → "no"。 */
function writableVerdictFromError(error: unknown): WritableVerdict {
  switch (getErrorCodeFromUnknown(error)) {
    case "EACCES":
    case "EPERM":
    case "EROFS":
      return "no";
    default:
      return "unknown";
  }
}

/** `xje`（@94469-94475）→ accessWritableSync：accessSync(W_OK) 的三值判定。 */
function accessWritableSync(pathText: string): WritableVerdict {
  try {
    fsSync.accessSync(pathText, fsSync.constants.W_OK);
    return "yes";
  } catch (error) {
    return writableVerdictFromError(error);
  }
}

/** x7t 的入参身份（sBn 从 lstatSync 取 uid/gid/mode）。 */
interface StatIdentity {
  uid: number | undefined;
  gid: number | undefined;
  mode: number;
}

/**
 * `x7t`（原 bundle 67041-67053）同体副本 → effectiveUidWritableCheck：
 * POSIX 生效；euid=0 恒可写；候选 [file, folder] 逐个判 —— 属主或全员可写位 →
 * true；无组可写位 → false；属组匹配 → true；全部不确定 → undefined。
 */
function effectiveUidWritableCheck(options: {
  file: StatIdentity;
  folder: StatIdentity;
  posix: boolean;
  euid: number | undefined;
  groups: () => number[];
}): boolean | undefined {
  if (!options.posix || options.euid === void 0) return;
  if (options.euid === 0) return true;
  const targets = [options.file, options.folder].filter((stats) => stats !== void 0);
  const verdicts = targets.map((stats) => {
    if (stats.uid === options.euid || (stats.mode & 2) !== 0) return true;
    if ((stats.mode & 16) === 0) return false;
    return stats.gid === void 0 ? void 0 : options.groups().includes(stats.gid);
  });
  if (verdicts.includes(true)) return true;
  return targets.length < 2 || verdicts.includes(void 0) ? void 0 : false;
}

/** `Aje`（@94476-94482）→ anyUidCanWrite：任一候选 euid 可写即 true（不确定透传）。 */
function anyUidCanWrite(candidates: UidCandidates, file: StatIdentity, folder: StatIdentity): boolean | undefined {
  for (const euid of candidates.uids) {
    const verdict = effectiveUidWritableCheck({ file, folder, posix: true, euid, groups: candidates.groups });
    if (verdict !== false) return verdict;
  }
  return false;
}

// ---------------------------------------------------------------------------
// [94359 附属] eFe 同体副本：真祖先前缀判定
// ---------------------------------------------------------------------------

/** `GS`（原 bundle 72153）：段分隔连跑正则（win32 计入反斜杠）。 */
const ANCESTRY_SEPARATOR: RegExp = process.platform === "win32" ? /[\\/]+/ : /\/+/;

/**
 * `eFe`（原 bundle 72154-72161）同体副本 → isProperAncestryPrefix：
 * 同根、更短、逐段前缀 → ancestor 是 descendant 的真祖先。
 */
function isProperAncestryPrefix(ancestor: string, descendant: string): boolean {
  const splitSegments = (value: string) => value.split(ANCESTRY_SEPARATOR).filter(Boolean);
  const resolvedAncestor = path.resolve(ancestor);
  const resolvedDescendant = path.resolve(descendant);
  const ancestorSegments = splitSegments(resolvedAncestor);
  const descendantSegments = splitSegments(resolvedDescendant);
  return (
    path.parse(resolvedAncestor).root === path.parse(resolvedDescendant).root &&
    ancestorSegments.length < descendantSegments.length &&
    ancestorSegments.every((segment, index) => segment === descendantSegments[index])
  );
}

// ---------------------------------------------------------------------------
// [94483-94519] iBn/sBn：符号链接 `..` 逃逸走查（40 层）
// ---------------------------------------------------------------------------

/** `iBn`（@94483）：软链重解析轮数上限（0..40 共 41 轮）。 */
export const MAX_SYMLINK_ESCAPE_ROUNDS = 40;

/**
 * `sBn`（@94484-94519）→ hasUnprotectedDirectoryOrLinkEscape：
 * 逐层目录判定 —— 任一层非"确定目录"（全部候选 euid 判定不可写且
 * accessSync 不可写）→ true；目录层软链文本在首个非 `..` 段之后再出现 `..`
 * → true（逃逸出受管树）；普通软链则以 resolve(dir, link, 余段) 重来一轮
 * （至多 41 轮，超出 → true）；全程无软链 → false（处于受管树内）；
 * 任何异常 → true。已判目录缓存于 certainDirectories。
 */
export function hasUnprotectedDirectoryOrLinkEscape(
  pathText: string,
  candidates: UidCandidates,
  certainDirectories: Map<string, boolean>,
): boolean {
  let current = path.resolve(pathText);
  try {
    for (let round = 0; round <= MAX_SYMLINK_ESCAPE_ROUNDS; round++) {
      let dir = path.parse(current).root;
      let dirStats: fsSync.Stats | undefined;
      const segments = current.slice(dir.length).split(path.sep).filter(Boolean);
      let resolvedThroughLink: string | undefined;
      for (const [index, segment] of segments.entries()) {
        let certain = certainDirectories.get(dir);
        if (certain === void 0) {
          dirStats ??= fsSync.lstatSync(dir);
          const identity: StatIdentity = { uid: dirStats.uid, gid: dirStats.gid, mode: dirStats.mode };
          certain = anyUidCanWrite(candidates, identity, identity) === false && accessWritableSync(dir) === "no";
          certainDirectories.set(dir, certain);
        }
        if (!certain) return true;
        const child = path.join(dir, segment);
        if (certainDirectories.has(child)) {
          dir = child;
          dirStats = void 0;
          continue;
        }
        const childStats = fsSync.lstatSync(child);
        if (childStats.isSymbolicLink()) {
          const linkText = fsSync.readlinkSync(child);
          const linkSegments = linkText.split(path.sep).filter((piece) => piece && piece !== ".");
          if (linkSegments.lastIndexOf("..") > linkSegments.findIndex((piece) => piece !== "..")) return true;
          resolvedThroughLink = path.resolve(dir, linkText, ...segments.slice(index + 1));
          break;
        }
        dir = child;
        dirStats = childStats;
      }
      if (resolvedThroughLink === void 0) return false;
      current = resolvedThroughLink;
    }
  } catch {}
  return true;
}
