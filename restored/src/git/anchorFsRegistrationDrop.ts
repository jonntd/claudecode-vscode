/**
 * anchorFsRegistrationDrop —— worktree git 注册的 anchorFs 删除链
 * （原始符号: bundle.pretty.js 57747-58350 的 `DRe` 大子链 + 50331-50426 的路径探测件）。
 *
 * 归属说明：本链是 worktreeService.defaultDropRegistrations（原 j6t@58467-58469）的
 * 依赖主体。它以 anchorFs 树锚（openTreeAnchor/anchorBeneath，src/git/anchorFs.ts）
 * 打开 .git 目录，在"不跟随链接"的前提下清理 git 注册残留
 * （.git/worktrees/<id> 的 gitdir 文件与 admin 文件），因此本质属 anchorFs 域，
 * 按指示独立成文件；j6t 薄壳留在 worktreeService.ts。
 *
 * 平台语义（QQe@135998 与 createWorktree@137108）：
 *   - win32：QQe(worktreeRegistrationDropperFor) 返回 CLI 子命令 dropper，
 *     defaultDropRegistrations 不参与；
 *   - POSIX（macos/linux/wsl）：QQe 返回 undefined → KRe 缺省落 j6t → 本链。
 *     其中 macos 在 anchor 模块不可用（no_ffi）时走 M6t 的普通 fs 回退
 *     （O_NOFOLLOW_ANY 打开 gitdir 文件后 truncate(0)），linux/wsl 走 procfd 后端。
 *     j6t 对每条路径以 Xn(raceWithTimeoutResolve, Su=10min) 竞速，超时静默放弃
 *     （kept 结果已由 fs→keptOutcome 以 warn 级日志收敛，不向调用方报错）。
 *
 * 命名对照（原始压缩符号 → 新命名；★=本文件本地还原，其余复用树内已还原实现）：
 *   DRe→dropWorktreeRegistration        A6t→dropViaAnchor
 *   C6t→openAnchorForGitDir             w6t→loadAnchorModules
 *   RRe→resolveGitdirsForTarget         S6t→collectWorktreeGitdirs
 *   vRe→resolveRootTops                 E6t→resolveThroughLinks
 *   CRe→longestTopAncestorOf            r9→readLinkChecked
 *   n9→gitdirTextRefusal                Wd→probePathVerdict
 *   J5→probePathVerdictDetailed         Q5→hasShortcutShadowing
 *   bwe→foldForRealpathCompare          Gd→caseFoldAscii（★@50333-50335；
 *       worktreeService/worktreeParse 各有同体未导出件，此处再落一份）
 *   x6t→findAnchorEntry                 kRe→readAdminFile
 *   S9→readBoundedText                  ARe→isPlainEntryName
 *   bc→noteUnchecked                    E9→openFailureText
 *   ORe→isBlankGitdirText               IRe→gitdirInGitdirs
 *   _Re→upperDriveLetter                wRe→recordedGitdirPath
 *   xRe→recordedWorktreeGone            PRe→unmatchedReasons
 *   TRe→guessEntryNames                 v6t→branchRefToEntryName
 *   w9→worktreePathsOf                  CL→holdsGitOwnFiles
 *   fs→keptOutcome（原 `fs`，重命名避让 node:fs）
 *   we→logDebug（core/debugLogger.ts:1179） Ft→errorToString（sdk-glue/queryControlChannel.ts:56）
 *   NRe→sameDirectoryIdentity           Vp→isSentinelIno（★@830-832）
 *   yRe→holdsOwnFilesUnderRel           LRe→ownFilesReason
 *   R6t→clearEntryThenRmdir             O6t→clearGitOwnFiles
 *   L6t→clearReftableTables             N6t→mayUnlockEntry
 *   T6t→GIT_OWN_ADMIN_FILES             k6t→GIT_OWN_ADMIN_DIRS
 *   P6t→REFTABLE_NAME_RE                I6t→REFTABLE_LIST_BOUND(1024)
 *   D6t→REFS_HEADS                      y9→REFTABLE
 *   bRe→GITDIR_READ_MAX(65536)          SRe→LOCKED_READ_MAX(65536)
 *   gRe→MAX_LINK_HOPS(16)               b9→registrationDropHooks（Ds 恒等测试钩子 @238-240）
 *   jg/Xs/Tt→fsSync/fsPromises/path     dc/Vs→fsPromises/path（50331 区段）
 *   Ys→CLOEXEC_FLAG（anchorFsTypes.ts:236）  gxe→DARWIN_NOFOLLOW_ANY（★@27166：
 *       darwin 才取 O_NOFOLLOW_ANY，与 anchorFsTypes.O_NOFOLLOW_ANY 无条件值不同）
 *   _t→getPlatformKind（env/platformInfo.ts:262） so→isUnsafePathResolved（core/pathSafety.ts:377）
 *   Ri→trimTrailingSeparators（★@50364-50366） n2→hasDotSegmentForPlatform（★@50343 族）
 *   Pf→isRootedPath（★@50381-50382）    Swe→nfcTrimPath（★@50376-50378） rD→matchesAnyFolded（★@50372-50375）
 *   lA→normalizeGitDirPath（★@57779-57781；worktreeService.normalizeRepoPathForCompare 同体未导出）
 *   v9→isWithin（★@57835-57837；worktreeService.isPathWithin 同体未导出）
 *   ge/We→★@115-119/@136-138（错误 code/ENOENT；anchorFs.ts 同款本地副本）
 *   fRe→anchorFs.ts 的导出面  mRe→anchorFsTypes.ts 模块 init  AL/i9→anchorFsTypes.defaultHostEnv
 *   Xn→raceWithTimeoutResolve（cli-runtime/pathTrustBox.ts:116，仅 j6t 侧使用）
 *
 * 可观察契约（文案逐字）：A6t/M6t/C6t/kRe/r9/n9/PRe/E6t/fs/LRe/R6t 的全部
 * 拒绝理由与 warn 文案、T6t/k6t 文件清单、P6t reftable 名单，均与 bundle 一致。
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as nodePath from "path";

import { errorToString } from "../sdk-glue/queryControlChannel";
import { logDebug } from "../core/debugLogger";
import { hasTrailingDotOrSpaceSegment, isUnsafePathResolved } from "../core/pathSafety";
import { getPlatformKind } from "../env/platformInfo";
import { CLOEXEC_FLAG, O_NOFOLLOW_ANY, type AnchorBigIntStats, type AnchorHostEnv, defaultHostEnv } from "./anchorFsTypes";
import {
  openTreeAnchor,
  openTreeAnchorAtName,
  type AnchorOpenResult,
  type AnchorTreeAnchor,
  type AnchorUnavailable,
  type OpenTreeAnchorOptions,
} from "./anchorFs";
import { darwinNoFollowAnyEnforced } from "./anchorFsDarwin";

/* ------------------------------------------------------------------ */
/* 常量（原始 bRe/SRe/T6t/k6t/P6t/I6t/D6t/y9/gRe/gxe）                  */
/* ------------------------------------------------------------------ */

/** `bRe`（@57747）：gitdir 文件读取上限。 */
const GITDIR_READ_MAX = 65536;
/** `SRe`（@57748）：locked 文件读取上限。 */
const LOCKED_READ_MAX = 65536;
/** `gRe`（@57816）：E6t 链接改写跳数上限。 */
const MAX_LINK_HOPS = 16;
/** `gxe`（@27166）：darwin 才启用的 O_NOFOLLOW_ANY（M6t 的普通 fs 打开用）。 */
const DARWIN_NOFOLLOW_ANY = process.platform === "darwin" ? O_NOFOLLOW_ANY : 0;

/** `T6t`（@58115-58147）：worktrees/<id> 内 git 自己的 admin 文件清单（逐字）。 */
const GIT_OWN_ADMIN_FILES = [
  "logs/HEAD",
  "HEAD",
  "ORIG_HEAD",
  "FETCH_HEAD",
  "AUTO_MERGE",
  "MERGE_HEAD",
  "MERGE_MSG",
  "MERGE_RR",
  "MERGE_AUTOSTASH",
  "MERGE_MODE",
  "SQUASH_MSG",
  "COMMIT_EDITMSG",
  "REBASE_HEAD",
  "CHERRY_PICK_HEAD",
  "REVERT_HEAD",
  "BISECT_LOG",
  "BISECT_START",
  "BISECT_TERMS",
  "BISECT_NAMES",
  "BISECT_EXPECTED_REV",
  "BISECT_ANCESTORS_OK",
  "BISECT_RUN",
  "BISECT_FIRST_PARENT",
  "BISECT_HEAD",
  "index",
  "index.lock",
  "commondir",
  "locked",
  "config.worktree",
  "info/sparse-checkout",
  "CLAUDE_BASE",
];

/** `k6t`（@58148）：worktrees/<id> 内 git 自己的 admin 目录清单（逐字）。 */
const GIT_OWN_ADMIN_DIRS = ["refs/bisect", "refs/worktree", "refs/rewritten", "refs", "logs", "info"];

/** `P6t`（@58177-58178）：reftable 事务残留名单。 */
const REFTABLE_NAME_RE =
  /^(?:tables\.list(?:\.lock)?|0x[0-9a-f]{12,16}-0x[0-9a-f]{12,16}-[0-9a-f]{8}\.(?:(?:ref|log)(?:\.lock)?|temp\.[A-Za-z0-9]{6}))$/;
/** `I6t`（@58179）：reftable 表名列表上限。 */
const REFTABLE_LIST_BOUND = 1024;
/** `D6t`（@58180）：worktree 私有 refs 根。 */
const REFS_HEADS = "refs/heads";
/** `y9`（@58181）：reftable 目录名。 */
const REFTABLE = "reftable";

/**
 * `b9`（@57749-57751）：注册删除的测试钩子槽（原始 Ds@238-240 为恒等测试钩子标记，
 * reset 回调把两个槽清回 null —— 恒等返回即无额外语义）。
 */
export const registrationDropHooks: {
  afterMatch: ((entryId: string) => void | Promise<void>) | null;
  beforeMutation: ((entryId: string) => void | Promise<void>) | null;
} = { afterMatch: null, beforeMutation: null };

/* ------------------------------------------------------------------ */
/* 类型（DRe 的入参/出参形状）                                          */
/* ------------------------------------------------------------------ */

/** DRe 第二参：目标 worktree（路径拼写或已知注册 id）。 */
export type WorktreeRegistrationTarget =
  | { repoSpelled: string; worktreePath: string | string[] }
  | { repoSpelled: string; entryId: string };

/** DRe 第三参：locked 处理策略（N6t/M6t 消费）。 */
export type LockedPolicy = "drop" | "keep" | { unlockIf(text: string): boolean };

/** DRe 的结果（A6t/M6t/PRe 收敛面；j6t 不读它，仅内部日志）。 */
export type WorktreeDropOutcome =
  | { outcome: "dropped"; entryId: string; adminRemoved: boolean }
  | { outcome: "kept"; reason: string }
  | { outcome: "none" };

/** S6t/vRe 的 gitdir 收集结果。 */
export interface WorktreeGitdirs {
  gitdirs: Set<string>;
  unresolved: string[];
  tops: string[];
}

/** 路径探测裁决（Wd/J5）。 */
type PathVerdict = "clear" | "link" | "missing" | "unknown";

/* ------------------------------------------------------------------ */
/* 本地小助手（★ ge/We/Gd/bwe/Vp/Ri/n2/Pf/Swe/rD/lA/v9）                */
/* ------------------------------------------------------------------ */

/** `ge`（@115-119）：错误对象上的 string code。 */
function errorCodeOf(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return undefined;
}

/** `We`（@136-138）：ENOENT 判定。 */
function isEnoentError(error: unknown): boolean {
  return errorCodeOf(error) === "ENOENT";
}

/** `Gd`（@50333-50335）：ASCII 大小写折叠（ı→i、ſ→s）。 */
function caseFoldAscii(text: string): string {
  return text.toLowerCase().replace(/ı/g, "i").replace(/ſ/g, "s");
}

/** `bwe`（@50336-50338）：realpath 对拍折叠（逐字小写 + Gd + ς→σ）。 */
function foldForRealpathCompare(text: string): string {
  let folded = "";
  for (const char of text) folded += char.toLowerCase();
  return caseFoldAscii(folded).replace(/ς/g, "σ");
}

/** `Fnt`+`Vp`（@830-832）：win32 侧报无效的 ino 哨兵（0/-1/2^64-1/2^64）。 */
const UINT64_MAX = 0xffffffffffffffffn;
function isSentinelIno(ino: bigint | number): boolean {
  const value = BigInt(ino);
  return value === 0n || value === -1n || value === UINT64_MAX || value === 1n << 64n;
}

/** `Ri`（@50364-50366）：去尾部斜杠（全空则原样）。 */
function trimTrailingSeparators(p: string): string {
  const trimmed = p.replace(getPlatformKind() === "windows" ? /[\\/]+$/ : /\/+$/, "");
  return trimmed === "" ? p : trimmed;
}

/** `mzt`+`n2`（@50379/@346-348/@50377）：路径中段 `.`/`..` 判定（win 走 vo）。 */
function hasDotSegmentForPlatform(p: string): boolean {
  return getPlatformKind() === "windows"
    ? hasTrailingDotOrSpaceSegment(p)
    : /(^|\/)\.{1,2}(\/|$)/.test(p);
}

/** `Pf`（@50381-50382）：绝对且无控制字符/点段；win 需盘符或 UNC 开头。 */
function isRootedPath(p: string): boolean {
  if (/\p{Cc}/u.test(p) || !nodePath.isAbsolute(p) || hasDotSegmentForPlatform(p)) return false;
  return getPlatformKind() !== "windows" || /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(p);
}

/** `Swe`（@50376-50378）：Ri + macos NFC。 */
function nfcTrimPath(p: string): string {
  const trimmed = trimTrailingSeparators(p);
  return getPlatformKind() === "macos" ? trimmed.normalize("NFC") : trimmed;
}

/** `rD`（@50372-50375）：规范化后与候选之一相等。 */
function matchesAnyFolded(p: string, candidates: string[]): boolean {
  const normalized = nfcTrimPath(p);
  return candidates.some((candidate) => nfcTrimPath(nodePath.normalize(candidate)) === normalized);
}

/** `lA`（@57779-57781）：normalize + 去尾斜杠（根路径原样）。 */
function normalizeGitDirPath(p: string): string {
  const normalized = nodePath.normalize(p);
  return nodePath.parse(normalized).root === normalized ? normalized : trimTrailingSeparators(normalized);
}

/** `v9`（@57835-57837）：路径包含判定（词法）。 */
function isWithin(p: string, dir: string): boolean {
  return p === dir || p.startsWith(dir.endsWith(nodePath.sep) ? dir : dir + nodePath.sep);
}

/** `_Re`（@58007-58009）：win32 把盘符小写统一为大写。 */
function upperDriveLetter(p: string): string {
  return getPlatformKind() === "windows" ? p.replace(/^[a-z](?=:)/, (char) => char.toUpperCase()) : p;
}

/* ------------------------------------------------------------------ */
/* 路径探测（原始 Q5/J5/Wd @50385-50426）                               */
/* ------------------------------------------------------------------ */

/** `Q5`（@50420-50426）：missing 段的 win 快捷方式阴影（<name>.lnk 存在 → unknown）。 */
async function hasShortcutShadowing(p: string): Promise<boolean> {
  if (getPlatformKind() !== "windows") return true;
  return fsPromises.lstat(`${p}.lnk`).then(
    () => false,
    (error) => isEnoentError(error),
  );
}

/** `J5`（@50388-50419）：e→t 逐段祖先链 readlink 裁决（win 校验 realpath 对拍；top 可缺省）。 */
async function probePathVerdictDetailed(p: string, top: string | undefined): Promise<{ verdict: PathVerdict; at?: string }> {
  const ancestors: string[] = [];
  for (let current = trimTrailingSeparators(p); nodePath.dirname(current) !== current && current !== top; current = nodePath.dirname(current)) {
    ancestors.push(current);
  }
  if (ancestors.length === 0) return { verdict: "unknown" };
  const isWindows = getPlatformKind() === "windows";
  let parentReal: string | null = null;
  for (const ancestor of ancestors.reverse()) {
    const segment = trimTrailingSeparators(ancestor);
    const verdict = await fsPromises.readlink(segment).then(
      (): PathVerdict => "link",
      (error) => {
        const code = errorCodeOf(error);
        return code === "EINVAL" ? "clear" : code === "ENOENT" || code === "ENOTDIR" ? "missing" : "unknown";
      },
    );
    if (verdict === "clear") {
      if (isWindows) {
        const stat = await fsPromises.lstat(segment).catch(() => null);
        if (stat === null || !stat.isDirectory()) return { verdict: "unknown", at: segment };
        const expectedParent = parentReal ?? (await fsPromises.realpath(nodePath.dirname(segment)).catch(() => null));
        const segmentReal = await fsPromises.realpath(segment).catch(() => null);
        if (expectedParent === null || segmentReal === null || foldForRealpathCompare(trimTrailingSeparators(segmentReal)) !== foldForRealpathCompare(nodePath.join(trimTrailingSeparators(expectedParent), nodePath.basename(segment))))
          return { verdict: "unknown", at: segment };
        parentReal = segmentReal;
      }
      continue;
    }
    if (verdict === "missing" && !(await hasShortcutShadowing(segment))) return { verdict: "unknown", at: segment };
    return { verdict, at: segment };
  }
  return { verdict: "clear" };
}

/** `Wd`（@50385-50387）：只取裁决。 */
async function probePathVerdict(p: string, top: string | undefined): Promise<PathVerdict> {
  return (await probePathVerdictDetailed(p, top)).verdict;
}

/* ------------------------------------------------------------------ */
/* gitdir 文本校验与链接读取（原始 n9/r9 @57668-57711）                 */
/* ------------------------------------------------------------------ */

/** `n9`（@57668-57685）：gitdir 文本按 git 语义复核（可疑返回拒绝文案，逐字）。 */
function gitdirTextRefusal(text: string, repoRoot: string, windows: boolean): string | null {
  if (text.includes("�") || /\p{Cc}/u.test(text) || /^[A-Za-z]:(?![\\/])/.test(text))
    return "gitdir holds bytes git would read differently";
  const separators = windows ? /[\\/]+/ : /\/+/;
  if (windows && text.split(separators).some((segment) => segment !== "." && segment !== ".." && /[. ]$/.test(segment)))
    return "gitdir holds a component ending in a dot or space";
  if (!nodePath.isAbsolute(text)) {
    const segments = text.split(separators);
    const firstReal = segments.findIndex((segment) => segment !== "..");
    return (firstReal < 0 ? [] : segments.slice(firstReal)).some((segment) => segment === "" || segment === "." || segment === "..")
      ? "gitdir is a relative value git would not write"
      : null;
  }
  if (text.split(separators).some((segment) => segment === "." || segment === "..")) return "gitdir holds a dot segment git would not write";
  if (!isRootedPath(text)) return "gitdir is rooted without a drive or a host";
  if (isUnsafePathResolved(text, repoRoot)) return "gitdir names another host";
  return separators.test(text.slice(-1)) ? "gitdir ends in a separator git would not write" : null;
}

/** `r9`（@57686-57711）：读链接并复核编码/语义（refused 文案逐字）。 */
async function readLinkChecked(p: string, against: string): Promise<{ text: string } | { refused: string }> {
  const raw = await fsPromises.readlink(p, { encoding: "buffer" }).then(
    (buffer) => {
      const text = buffer.toString("utf-8");
      return text.includes("\x00") || !Buffer.from(text, "utf-8").equals(buffer) ? null : text;
    },
    () => null,
  );
  if (raw === null) return { refused: "cannot be read" };
  if (/[\p{Cc}\uFFFD]/u.test(raw)) return { refused: "holds a control character or U+FFFD" };
  if (isUnsafePathResolved(raw, against)) return { refused: "names another host" };
  const windows = getPlatformKind() === "windows";
  const separators = windows ? /[\\/]+/ : /\/+/;
  if (
    raw === "" ||
    separators.test(raw.slice(-1)) ||
    raw.split(separators).some((segment) => segment === "." || segment === "..") ||
    (nodePath.isAbsolute(raw) && !isRootedPath(raw)) ||
    (windows && /^[A-Za-z]:(?![\\/])/.test(raw))
  )
    return {
      refused: "is empty, ends in a separator, holds a dot segment, or is rooted or drive-relative in a way git would read differently",
    };
  return { text: raw };
}

/* ------------------------------------------------------------------ */
/* 根解析与 gitdir 收集（原始 vRe/CRe/E6t/S6t/RRe/xRe/IRe）             */
/* ------------------------------------------------------------------ */

/** `vRe`（@57794-57798）：repoSpelled → { root, tops: [normalized, realpath] }。 */
async function resolveRootTops(repoSpelled: string): Promise<{ root: string; tops: string[] }> {
  const root = normalizeGitDirPath(repoSpelled);
  const real = await fsPromises.realpath(root).catch(() => null);
  return { root, tops: [root, real].filter((top): top is string => top !== null) };
}

/** `CRe`（@57844-57854）：tops 里覆盖 e 的最长祖先。 */
function longestTopAncestorOf(p: string, tops: string[]): string | undefined {
  let longest: string | undefined;
  for (const top of tops)
    for (let ancestor = top; ; ancestor = nodePath.dirname(ancestor)) {
      if (isWithin(p, ancestor)) {
        if (longest === undefined || ancestor.length > longest.length) longest = ancestor;
        break;
      }
      if (nodePath.dirname(ancestor) === ancestor) break;
    }
  return longest;
}

/** `E6t`（@57817-57834）：把 e 经至多 gRe 个链接改写解析到 top 的 realpath 下。 */
async function resolveThroughLinks(p: string, top: string | undefined): Promise<{ resolved: string } | { refused: string }> {
  let current = p;
  let anchor = top;
  for (let hops = 0; hops <= MAX_LINK_HOPS; hops++) {
    const verdict = current === anchor ? { verdict: "clear" as const, at: undefined } : await probePathVerdictDetailed(current, anchor);
    if (verdict.verdict === "clear" || verdict.verdict === "missing") {
      if (anchor === undefined) return { resolved: current };
      const real = await fsPromises.realpath(anchor).catch(() => null);
      return real === null ? { refused: `${anchor} could not be resolved` } : { resolved: nodePath.join(real, nodePath.relative(anchor, current)) };
    }
    if (verdict.verdict !== "link" || verdict.at === undefined) return { refused: `a component of ${current} cannot be probed` };
    const link = await readLinkChecked(verdict.at, nodePath.dirname(verdict.at));
    if ("refused" in link) return { refused: `the text of the link ${verdict.at} ${link.refused}` };
    const resolvedLink = nodePath.resolve(nodePath.dirname(verdict.at), link.text);
    current = nodePath.join(resolvedLink, nodePath.relative(verdict.at, current));
    if (anchor !== undefined && !isWithin(resolvedLink, anchor)) anchor = undefined;
  }
  return { refused: `more than ${MAX_LINK_HOPS} links lead to ${p}` };
}

/** `S6t`（@57799-57815）：worktree 路径族 → 全部可能的 gitdir 集合。 */
async function collectWorktreeGitdirs(worktreePaths: string[], repoSpelled: string): Promise<WorktreeGitdirs> {
  const gitdirs = new Set<string>();
  const unresolved: string[] = [];
  const { root, tops } = await resolveRootTops(repoSpelled);
  for (const worktreePath of worktreePaths) {
    const normalized = trimTrailingSeparators(nodePath.normalize(worktreePath));
    gitdirs.add(nodePath.join(normalized, ".git"));
    if (isUnsafePathResolved(normalized, root)) continue;
    const parent = nodePath.dirname(normalized);
    const verdict = await resolveThroughLinks(parent, longestTopAncestorOf(parent, tops));
    if ("refused" in verdict) {
      unresolved.push(`${normalized}: ${verdict.refused}`);
      continue;
    }
    gitdirs.add(nodePath.join(verdict.resolved, nodePath.basename(normalized), ".git"));
  }
  return { gitdirs, unresolved, tops };
}

/** `w9`（@57965-57967）：目标 → worktree 路径数组。 */
function worktreePathsOf(target: { worktreePath?: string | string[] }): string[] {
  return typeof target.worktreePath === "string" ? [target.worktreePath] : (target.worktreePath ?? []);
}

/** `RRe`（@57968-57970）：仅路径形目标才收集 gitdir（entryId 形返回 null）。 */
async function resolveGitdirsForTarget(target: WorktreeRegistrationTarget): Promise<WorktreeGitdirs | null> {
  return "worktreePath" in target ? collectWorktreeGitdirs(worktreePathsOf(target), target.repoSpelled) : null;
}

/** `xRe`（@57856-57859）：记录的 gitdir 路径是否已不存在（missing 即确认删除）。 */
async function recordedWorktreeGone(recordedGitdir: string, target: WorktreeRegistrationTarget, gitdirs: WorktreeGitdirs | null): Promise<boolean> {
  const tops = gitdirs?.tops ?? (await resolveRootTops(target.repoSpelled)).tops;
  return (await probePathVerdict(recordedGitdir, longestTopAncestorOf(nodePath.dirname(recordedGitdir), tops))) === "missing";
}

/** `IRe`（@58004-58006）：记录路径落在收集到的 gitdir 集合内（集合为 null 时放行）。 */
function gitdirInGitdirs(recorded: string, gitdirs: WorktreeGitdirs | null): boolean {
  return gitdirs === null || matchesAnyFolded(upperDriveLetter(recorded), [...gitdirs.gitdirs].map(upperDriveLetter));
}

/* ------------------------------------------------------------------ */
/* anchor 管理文件读取（原始 S9/kRe @57955-57964/@57928-57954）         */
/* ------------------------------------------------------------------ */

/** kRe 打开句柄的消费投影（原 JS 无类型；anchor.open/FileHandle 的公共面）。 */
interface AdminFileHandle {
  stat(options?: { bigint?: boolean }): Promise<{ isFile(): boolean; dev: number | bigint; ino: number | bigint; nlink: number | bigint }>;
  read(buffer: Buffer, offset: number, length: number, position: number): Promise<{ bytesRead: number }>;
  close(): Promise<void>;
}

/** `S9`（@57955-57964）：定长读满或超限返回 null，输出 utf-8 文本。 */
async function readBoundedText(handle: AdminFileHandle, limit: number): Promise<string | null> {
  const buffer = Buffer.alloc(limit + 1);
  let read = 0;
  for (;;) {
    const { bytesRead } = await handle.read(buffer, read, buffer.length - read, read);
    if (bytesRead === 0) break;
    read += bytesRead;
    if (read > limit) return null;
  }
  return buffer.subarray(0, read).toString("utf-8");
}

/** `kRe`（@57928-57954）：经 anchor 无链接打开 admin 文件并读取（unread 文案逐字）。 */
async function readAdminFile(
  anchor: AnchorTreeAnchor,
  pathText: string,
  limit: number,
): Promise<{ text: string } | { unread: string } | "absent"> {
  const opened = (await anchor.open(pathText, fsSync.constants.O_RDONLY | fsSync.constants.O_NONBLOCK).catch(
    (error) => errorCodeOf(error) ?? "EIO",
  )) as unknown as string | AdminFileHandle;
  if (typeof opened === "string") {
    if (opened !== "ENOENT") return { unread: openFailureText(opened) };
    const present = await anchor.lstat(pathText).then(
      () => "present",
      (error) => errorCodeOf(error) ?? "EIO",
    );
    return present === "ENOENT"
      ? "absent"
      : { unread: present === "present" ? "could not be opened where the held folder has it" : openFailureText(present) };
  }
  const handle = opened;
  try {
    const stat = await handle.stat({ bigint: true });
    if (anchor.backend === "darwin_at") {
      const direct = await anchor.lstat(pathText);
      if (stat.dev !== direct.dev || stat.ino !== direct.ino) return { unread: "was replaced as it was opened" };
    }
    if (!stat.isFile()) return { unread: "is not a regular file" };
    const text = await readBoundedText(handle, limit);
    return text === null ? { unread: "is larger than git writes" } : { text };
  } catch {
    return { unread: "could not be read" };
  } finally {
    await handle.close().catch(() => {});
  }
}

/* ------------------------------------------------------------------ */
/* 条目扫描与未核理由（原始 ARe/bc/E9/ORe/x6t/PRe/TRe/v6t）             */
/* ------------------------------------------------------------------ */

/** `ARe`（@57860-57862）：条目名是否可逐字读出。 */
function isPlainEntryName(name: string): boolean {
  return name !== "" && name !== "." && name !== ".." && !/[\\/\p{Cc}\uFFFD]/u.test(name);
}

/** `bc`（@57971-57973）：登记一个未核条目理由。 */
function noteUnchecked(record: { unchecked: number; kinds: Set<string> }, reason: string): void {
  record.unchecked++;
  record.kinds.add(reason);
}

/** `E9`（@57974-57976）：打开失败码 → 理由片段。 */
function openFailureText(code: string): string {
  return code === "ELOOP" ? "is a link" : code === "EISDIR" ? "is not a regular file" : "could not be opened";
}

/** `ORe`（@57977-57979）：gitdir 文件是否为空（去行尾空白后）。 */
function isBlankGitdirText(text: string): boolean {
  return text.replace(/[\r\n]+$/, "") === "";
}

/** `v6t`（@57875-57887）：分支引用 → git 会写的 worktrees 条目名。 */
function branchRefToEntryName(branchRef: string): string {
  let entry = "";
  for (let index = 0; index < branchRef.length; index++) {
    const char = branchRef[index];
    const code = char.charCodeAt(0);
    if (char === "." && (index === 0 || branchRef[index - 1] === ".")) entry += index === 0 ? "-" : "";
    else if (char === "{" && branchRef[index - 1] === "@") entry += "-";
    else if (code < 32 || code === 127 || " :?[\\^~*".includes(char)) entry += "-";
    else entry += char;
  }
  while (entry.endsWith(".lock")) entry = entry.slice(0, -5);
  return entry;
}

/** `TRe`（@57863-57874）：worktree 路径族 → 可能的条目名（含 1-99 序号变体）。 */
function guessEntryNames(worktreePaths: string[]): string[] {
  const names = new Set<string>();
  for (const worktreePath of worktreePaths) {
    const base = nodePath.basename(trimTrailingSeparators(nodePath.normalize(worktreePath)));
    for (const candidate of [branchRefToEntryName(base), base]) {
      if (candidate === "") continue;
      names.add(candidate);
      for (let ordinal = 1; ordinal <= 99; ordinal++) names.add(`${candidate}${ordinal}`);
    }
  }
  return [...names];
}

/** x6t 的未核记录形态。 */
interface UncheckedEntries {
  guessed: boolean;
  unchecked: number;
  kinds: Set<string>;
}

/** x6t 的命中形态。 */
interface MatchedEntry {
  entryId: string;
  locked: boolean;
  recordedGitdir: string;
  rel: string;
  identity: { dev: bigint; ino: bigint };
}

/** `x6t`（@58010-58052）：在 anchor 内扫描 worktrees/ 找记录本 worktree 的注册
 *  （第二参为 gitDir —— wRe 解析相对 gitdir 值的基准是 gitDir/worktrees/<id>）。 */
async function findAnchorEntry(
  anchor: AnchorTreeAnchor,
  gitDir: string,
  target: WorktreeRegistrationTarget,
  gitdirs: WorktreeGitdirs | null,
): Promise<MatchedEntry | UncheckedEntries> {
  const record: UncheckedEntries = { guessed: false, unchecked: 0, kinds: new Set() };
  const entryIds =
    "entryId" in target
      ? [target.entryId]
      : await anchor.list("worktrees").catch((error) => {
          if (isEnoentError(error)) return [];
          if (errorCodeOf(error) === "WORKING_LIST_UNSUPPORTED") {
            record.guessed = true;
            return guessEntryNames(worktreePathsOf(target));
          }
          throw error;
        });
  for (const entryId of entryIds) {
    if (!isPlainEntryName(entryId)) {
      if (!record.guessed) noteUnchecked(record, "an entry name this check cannot read exactly");
      continue;
    }
    const rel = `worktrees/${entryId}`;
    const stat = await anchor.lstat(rel).catch((error) => (isEnoentError(error) ? null : undefined));
    if (stat === undefined) {
      noteUnchecked(record, "an entry that could not be inspected");
      continue;
    }
    if (stat === null || !stat.isDirectory()) {
      if (stat?.isSymbolicLink()) noteUnchecked(record, "an entry that is a link");
      else if (stat !== null && getPlatformKind() === "windows") noteUnchecked(record, "an entry that is not a folder");
      continue;
    }
    const gitdir = await readAdminFile(anchor, `${rel}/gitdir`, GITDIR_READ_MAX);
    if (gitdir === "absent") continue;
    if ("unread" in gitdir) {
      noteUnchecked(record, `a gitdir file that ${gitdir.unread}`);
      continue;
    }
    const recorded = recordedGitdirPath(gitdir.text, nodePath.join(gitDir, "worktrees", entryId));
    if (recorded === null && !isBlankGitdirText(gitdir.text)) noteUnchecked(record, "a gitdir file whose path could not be checked safely");
    if (recorded === null || !gitdirInGitdirs(recorded, gitdirs)) continue;
    const locked = await anchor.lstat(`${rel}/locked`).then(
      () => true,
      (error) => !isEnoentError(error),
    );
    return { entryId, locked, recordedGitdir: recorded, rel, identity: { dev: stat.dev, ino: stat.ino } };
  }
  return record;
}

/** `PRe`（@57980-58003）：未核/猜测 → unmatched 理由拼接（逐字）。 */
function unmatchedReasons(gitDir: string, gitdirs: WorktreeGitdirs | null, record: UncheckedEntries): { outcome: "none" } | { unmatched: string } {
  const worktreesPath = nodePath.join(gitDir, "worktrees");
  const { unchecked, kinds } = record;
  const reasons = [
    ...(gitdirs === null || gitdirs.unresolved.length === 0
      ? []
      : [
          `a folder on the way to the worktree could not be resolved safely (${gitdirs.unresolved.join("; ")}), so a registration recorded under its resolved path could not be matched`,
        ]),
    ...(record.guessed
      ? [
          `${worktreesPath} cannot be listed here without following links, so only the names git would have given this worktree were checked, and a registration under another name may remain`,
        ]
      : []),
    ...(unchecked === 0
      ? []
      : [
          record.guessed
            ? `some of the names tried in ${worktreesPath} could not be checked (${[...kinds].join(", ")}), so one of them may still register this worktree`
            : `${unchecked === 1 ? "one entry" : `${unchecked} entries`} in ${worktreesPath} could not be checked (${[...kinds].join(", ")}), so ${unchecked === 1 ? "it" : "one of them"} may still register this worktree`,
        ]),
  ];
  return reasons.length === 0 ? { outcome: "none" } : { unmatched: reasons.join("; ") };
}

/* ------------------------------------------------------------------ */
/* anchor 内清理（原始 wRe/CL/NRe/yRe/LRe/O6t/L6t/R6t/N6t）             */
/* ------------------------------------------------------------------ */

/** `wRe`（@57838-57843）：gitdir 文件文本 → 记录的注册路径（可疑返回 null）。 */
function recordedGitdirPath(text: string, worktreePath: string): string | null {
  const trimmed = text.replace(/[\r\n]+$/, "");
  if (
    trimmed === "" ||
    gitdirTextRefusal(trimmed, worktreePath, getPlatformKind() === "windows") !== null ||
    isUnsafePathResolved(trimmed, worktreePath)
  )
    return null;
  const normalized = nodePath.normalize(nodePath.isAbsolute(trimmed) ? trimmed : nodePath.resolve(worktreePath, trimmed));
  return nodePath.basename(normalized) === ".git" && isRootedPath(normalized) ? normalized : null;
}

/** `CL`（@57565-57569）：任一 git 自有文件名命中（读不到按 unchecked 计入）。 */
async function holdsGitOwnFiles(probe: (name: string) => Promise<unknown>): Promise<boolean> {
  for (const name of ["objects", "config", "packed-refs", "hooks", "worktrees"])
    if ((await probe(name).catch(() => "unchecked")) !== null) return true;
  return false;
}

/** `NRe`（@58169-58171）：目录身份一致（dev≠0、ino 非哨兵、dev/ino 均同）。 */
function sameDirectoryIdentity(stat: AnchorBigIntStats, identity: { dev: bigint; ino: bigint }): boolean {
  return stat.isDirectory() && stat.dev !== 0n && !isSentinelIno(stat.ino) && stat.dev === identity.dev && stat.ino === identity.ino;
}

/** `LRe`（@58157-58159）：自有文件拒绝文案。 */
function ownFilesReason(entryId: string): string {
  return `worktrees/${entryId} has a git directory's own files (objects, config, packed-refs, hooks or worktrees) in it, or could not be checked for them`;
}

/** `yRe`（@58149-58156）：rel 目录下是否仍持有 git 自有文件（ENOENT → null）。 */
async function holdsOwnFilesUnderRel(anchor: AnchorTreeAnchor, rel: string): Promise<boolean> {
  return holdsGitOwnFiles((name) =>
    anchor.lstat(`${rel}/${name}`).catch((error) => {
      if (isEnoentError(error)) return null;
      throw error;
    }),
  );
}

/** `L6t`（@58182-58208）：清理 worktrees/<id>/reftable 的事务残留与私有 refs。 */
async function clearReftableTables(anchor: AnchorTreeAnchor, rel: string, identity: { dev: bigint; ino: bigint }): Promise<void> {
  const entry = await Promise.resolve()
    .then(() => anchor.anchorBeneath(rel))
    .catch(() => null);
  if (entry === null) return;
  try {
    const entryStat = await entry.lstat("").catch(() => null);
    if (entryStat === null || !sameDirectoryIdentity(entryStat, identity)) return;
    const reftable = await entry.anchorBeneath(REFTABLE).catch(() => null);
    if (reftable === null) return;
    try {
      const [innerStat, outerStat] = await Promise.all([
        reftable.lstat("").catch(() => null),
        anchor.lstat(REFTABLE).catch(() => null),
      ]);
      if (innerStat === null || outerStat === null || !innerStat.isDirectory() || !outerStat.isDirectory() || (innerStat.dev === outerStat.dev && innerStat.ino === outerStat.ino))
        return;
      const names = await reftable
        .list("", REFTABLE_LIST_BOUND)
        .catch((error) => (errorCodeOf(error) === "WORKING_LIST_UNSUPPORTED" ? reftable.list("").catch(() => null) : null));
      if (names === null) return;
      for (const name of names) if (REFTABLE_NAME_RE.test(name)) await reftable.unlink(name).catch(() => {});
    } finally {
      await reftable.close().catch(() => {});
    }
    await anchor.unlink(REFS_HEADS).catch(() => {});
    await anchor.rmdir(REFTABLE).catch(() => {});
  } finally {
    await entry.close().catch(() => {});
  }
}

/** `O6t`（@58172-58176）：删除 T6t admin 文件 → 清 reftable → rmdir k6t 目录。 */
async function clearGitOwnFiles(anchor: AnchorTreeAnchor, rel: string, identity: { dev: bigint; ino: bigint }): Promise<void> {
  for (const name of GIT_OWN_ADMIN_FILES) await anchor.unlink(`${rel}/${name}`).catch(() => {});
  await clearReftableTables(anchor, rel, identity);
  for (const name of GIT_OWN_ADMIN_DIRS) await anchor.rmdir(`${rel}/${name}`).catch(() => {});
}

/** `R6t`（@58160-58168）：清 admin 后 rmdir 整个条目（失败 warn 保留目录）。 */
async function clearEntryThenRmdir(anchor: AnchorTreeAnchor, rel: string, identity: { dev: bigint; ino: bigint }): Promise<boolean> {
  await clearGitOwnFiles(anchor, rel, identity);
  return anchor.rmdir(rel).then(
    () => true,
    (error) => (logDebug(`Dropped the registration ${rel} but left its folder: ${errorToString(error)}`, { level: "warn" }), false),
  );
}

/** `N6t`（@58209-58215）：locked 处理 —— drop 直通 / keep 拒绝 / 按内容 unlockIf。 */
async function mayUnlockEntry(anchor: AnchorTreeAnchor, rel: string, locked: LockedPolicy): Promise<boolean> {
  if (locked === "drop") return true;
  if (locked === "keep") return false;
  const read = await readAdminFile(anchor, `${rel}/locked`, LOCKED_READ_MAX);
  if (read === "absent" || "unread" in read || !locked.unlockIf(read.text.replace(/[\r\n]+$/, ""))) return false;
  await anchor.unlink(`${rel}/locked`);
  return true;
}

/* ------------------------------------------------------------------ */
/* 主链：anchor 删除（原始 DRe/A6t/fs @58053-58114）                    */
/* ------------------------------------------------------------------ */

/** `fs`（@58109-58114）：kept 收敛 —— warn 日志 + 结果（文案逐字）。 */
function keptOutcome(gitDir: string, reason: string): WorktreeDropOutcome {
  logDebug(`Left a git worktree registration in ${gitDir} in place: ${reason}`, { level: "warn" });
  return { outcome: "kept", reason };
}

/** `A6t`（@58056-58108）：anchor 就绪后的注册删除主体（文案逐字）。 */
async function dropViaAnchor(gitDir: string, target: WorktreeRegistrationTarget, options: { locked: LockedPolicy }): Promise<WorktreeDropOutcome> {
  const anchor = await openAnchorForGitDir(gitDir, target.repoSpelled);
  if ("refused" in anchor) return keptOutcome(gitDir, anchor.refused);
  if ("unavailable" in anchor) {
    const { modules } = anchor;
    return modules !== null && anchor.unavailable === "no_ffi" && modules.host.platform() === "macos"
      ? dropViaGitdirFiles(gitDir, target, options, await modules.darwinNoFollowAnyEnforced(modules.host))
      : keptOutcome(gitDir, `this build cannot open files here without following links (${anchor.unavailable})`);
  }
  const opened = anchor;
  try {
    const gitdirs = await resolveGitdirsForTarget(target);
    const entry = await findAnchorEntry(opened, gitDir, target, gitdirs);
    if ("unchecked" in entry) {
      const reasons = unmatchedReasons(gitDir, gitdirs, entry);
      return "unmatched" in reasons ? keptOutcome(gitDir, reasons.unmatched) : reasons;
    }
    if (!(await recordedWorktreeGone(entry.recordedGitdir, target, gitdirs)))
      return keptOutcome(
        gitDir,
        `could not confirm the worktree is gone: ${entry.recordedGitdir} exists, or a link or unreadable folder is on the way to it`,
      );
    await registrationDropHooks.afterMatch?.(entry.entryId);
    const identityUnchanged = async () => {
      const stat = await opened.lstat(entry.rel).catch(() => null);
      return stat !== null && sameDirectoryIdentity(stat, entry.identity);
    };
    if (!(await identityUnchanged()))
      return keptOutcome(gitDir, `worktrees/${entry.entryId} changed since it was read, or this volume cannot show it is the same folder`);
    if (await holdsOwnFilesUnderRel(opened, entry.rel)) return keptOutcome(gitDir, `${ownFilesReason(entry.entryId)}, so nothing in it was removed`);
    if (entry.locked) {
      if (!(await mayUnlockEntry(opened, entry.rel, options.locked))) return keptOutcome(gitDir, `worktrees/${entry.entryId} is locked`);
    }
    await registrationDropHooks.beforeMutation?.(entry.entryId);
    await opened.unlink(`${entry.rel}/gitdir`);
    if (!(await identityUnchanged())) return { outcome: "dropped", entryId: entry.entryId, adminRemoved: false };
    if (await holdsOwnFilesUnderRel(opened, entry.rel)) {
      logDebug(
        `Dropped the registration worktrees/${entry.entryId} in ${gitDir} (git no longer lists it) but left its folder, which now has a git directory's own files (objects, config, packed-refs, hooks or worktrees) in it, or could not be checked for them. git's next \`git worktree prune\` or \`git gc\` deletes that folder whole; move out anything you need first.`,
        { level: "warn" },
      );
      return { outcome: "dropped", entryId: entry.entryId, adminRemoved: false };
    }
    const adminRemoved = await clearEntryThenRmdir(opened, entry.rel, entry.identity);
    await opened.rmdir("worktrees").catch(() => {});
    return { outcome: "dropped", entryId: entry.entryId, adminRemoved };
  } catch (error) {
    return keptOutcome(gitDir, errorToString(error));
  } finally {
    await opened.close().catch(() => {});
  }
}

/** `DRe`（@58053-58055）：入口 —— 任何失败都收敛为 kept（fs）。 */
export async function dropWorktreeRegistration(
  gitDir: string,
  target: WorktreeRegistrationTarget,
  options: { locked: LockedPolicy },
): Promise<WorktreeDropOutcome> {
  return dropViaAnchor(gitDir, target, options).catch((error) => keptOutcome(gitDir, errorToString(error)));
}

/* ------------------------------------------------------------------ */
/* darwin 无 FFI 回退（原始 M6t @58216-58294）                          */
/* ------------------------------------------------------------------ */

/** `M6t`（@58216-58294）：anchor 不可用（no_ffi + macos）时的普通 fs 回退 ——
 *  以 O_NOFOLLOW_ANY 打开 gitdir/locked 文件，确认后把 gitdir truncate(0)。 */
async function dropViaGitdirFiles(
  gitDir: string,
  target: WorktreeRegistrationTarget,
  options: { locked: LockedPolicy },
  noFollowAnyEnforced: boolean,
): Promise<WorktreeDropOutcome> {
  if (!noFollowAnyEnforced) return keptOutcome(gitDir, "this macOS version does not enforce O_NOFOLLOW_ANY, so links cannot be refused");
  const gitdirs = await resolveGitdirsForTarget(target);
  const entryIds = "entryId" in target ? [target.entryId] : guessEntryNames(worktreePathsOf(target));
  const record: UncheckedEntries = { guessed: !("entryId" in target), unchecked: 0, kinds: new Set() };
  const openFlags = fsSync.constants.O_NONBLOCK | DARWIN_NOFOLLOW_ANY | CLOEXEC_FLAG;
  for (const entryId of entryIds) {
    if (!isPlainEntryName(entryId)) {
      if (!record.guessed) noteUnchecked(record, "an entry name this check cannot read exactly");
      continue;
    }
    const entryPath = nodePath.join(gitDir, "worktrees", entryId);
    const gitdirHandle = await fsPromises
      .open(nodePath.join(entryPath, "gitdir"), fsSync.constants.O_RDWR | openFlags)
      .catch((error) => errorCodeOf(error) ?? "EIO");
    if (typeof gitdirHandle === "string") {
      if (gitdirHandle !== "ENOENT" && gitdirHandle !== "ENOTDIR")
        noteUnchecked(
          record,
          gitdirHandle === "ELOOP"
            ? "a gitdir file that is a link, or a link on the way to it"
            : `a gitdir file that ${openFailureText(gitdirHandle)}`,
        );
      continue;
    }
    try {
      const gitdirStat = await gitdirHandle.stat();
      if (!gitdirStat.isFile() || gitdirStat.nlink !== 1) {
        noteUnchecked(
          record,
          !gitdirStat.isFile()
            ? "a gitdir file that is not a regular file"
            : gitdirStat.nlink > 1
              ? "a gitdir file with more than one name"
              : "a gitdir file that was removed after it was opened",
        );
        continue;
      }
      const text = await readBoundedText(gitdirHandle as unknown as AdminFileHandle, GITDIR_READ_MAX);
      const recorded = text === null ? null : recordedGitdirPath(text, entryPath);
      if (text === null) noteUnchecked(record, "a gitdir file that is larger than git writes");
      else if (recorded === null && !isBlankGitdirText(text)) noteUnchecked(record, "a gitdir file whose path could not be checked safely");
      if (recorded === null || !gitdirInGitdirs(recorded, gitdirs)) continue;
      const lockedHandle = await fsPromises.open(nodePath.join(entryPath, "locked"), fsSync.constants.O_RDONLY | openFlags).catch((error) => (isEnoentError(error) ? null : undefined));
      if (lockedHandle !== null) {
        const lockedStat = await lockedHandle?.stat().catch(() => null);
        const lockedText = lockedHandle !== undefined && lockedStat?.isFile() === true ? await readBoundedText(lockedHandle as unknown as AdminFileHandle, LOCKED_READ_MAX).catch(() => null) : null;
        if (
          (await lockedHandle?.close().catch(() => {}),
          lockedText === null || options.locked === "keep" || (options.locked !== "drop" && !options.locked.unlockIf(lockedText.replace(/[\r\n]+$/, ""))))
        )
          return keptOutcome(gitDir, `worktrees/${entryId} is locked`);
      }
      if (!(await recordedWorktreeGone(recorded, target, gitdirs)))
        return keptOutcome(gitDir, `could not confirm the worktree is gone: ${recorded} exists, or a link or unreadable folder is on the way to it`);
      if (
        await holdsGitOwnFiles(async (name) => {
          const probeHandle = await fsPromises.open(nodePath.join(entryPath, name), fsSync.constants.O_RDONLY | openFlags).catch((error) => {
            if (isEnoentError(error)) return null;
            throw error;
          });
          if (probeHandle === null) return null;
          try {
            return await probeHandle.stat();
          } finally {
            await probeHandle.close().catch(() => {});
          }
        })
      )
        return keptOutcome(gitDir, `${ownFilesReason(entryId)}, so nothing in it was changed`);
      await registrationDropHooks.beforeMutation?.(entryId);
      await gitdirHandle.truncate(0);
      return { outcome: "dropped", entryId, adminRemoved: false };
    } catch (error) {
      return keptOutcome(gitDir, errorToString(error));
    } finally {
      await gitdirHandle.close().catch(() => {});
    }
  }
  const reasons = unmatchedReasons(gitDir, gitdirs, record);
  return "unmatched" in reasons ? keptOutcome(gitDir, reasons.unmatched) : reasons;
}

/* ------------------------------------------------------------------ */
/* anchor 打开（原始 w6t/C6t @57888-57927）                             */
/* ------------------------------------------------------------------ */

/** `fRe` 的消费面（= src/git/anchorFs.ts + anchorFsDarwin.ts 的导出）。 */
interface AnchorModules {
  host: AnchorHostEnv;
  openTreeAnchor(env: AnchorHostEnv, options: OpenTreeAnchorOptions): Promise<AnchorOpenResult>;
  openTreeAnchorAtName(env: AnchorHostEnv, gitRoot: string): Promise<AnchorTreeAnchor | AnchorUnavailable>;
  darwinNoFollowAnyEnforced(env: AnchorHostEnv): Promise<boolean>;
}

/** `w6t`（@57888-57894）：懒加载 anchor 模块面并装配默认 host（i9）。 */
async function loadAnchorModules(): Promise<AnchorModules> {
  const [face] = await Promise.all([
    Promise.resolve().then(() => import("./anchorFs.js")),
    Promise.resolve().then(() => import("./anchorFsTypes.js")),
  ]);
  return {
    host: defaultHostEnv(),
    openTreeAnchor: face.openTreeAnchor,
    openTreeAnchorAtName: face.openTreeAnchorAtName,
    darwinNoFollowAnyEnforced: darwinNoFollowAnyEnforced,
  };
}

/** `C6t`（@57895-57927）：为 gitDir 打开树锚（.git 在 realpath 根内时走子锚）。 */
async function openAnchorForGitDir(
  gitDir: string,
  repoSpelled: string,
): Promise<AnchorTreeAnchor | { refused: string } | { unavailable: string; modules: AnchorModules | null }> {
  const modules = await loadAnchorModules().catch((error) => ({ failed: errorToString(error) }));
  if ("failed" in modules) return { unavailable: `its module did not load: ${modules.failed}`, modules: null };
  const realRoot = await fsPromises.realpath(normalizeGitDirPath(repoSpelled)).catch(() => null);
  const gitDirInsideRealRoot = realRoot !== null && nodePath.parse(realRoot).root !== realRoot && gitDir === nodePath.join(realRoot, ".git");
  const anchorRoot = gitDirInsideRealRoot ? realRoot : gitDir;
  const opened = await (
    gitDirInsideRealRoot || nodePath.parse(gitDir).root === gitDir
      ? modules.openTreeAnchor(modules.host, { gitRoot: anchorRoot, realRoot: anchorRoot })
      : modules.openTreeAnchorAtName(modules.host, gitDir)
  ).catch((error) => ({ unavailable: errorToString(error) }) as AnchorUnavailable);
  if ("unavailable" in opened) return { unavailable: opened.unavailable, modules };
  if (!gitDirInsideRealRoot) return opened;
  try {
    const beneath = await opened.anchorBeneath(".git");
    const stat = await beneath.lstat("").catch(() => null);
    if (stat === null || stat.ino === 0n) {
      await beneath.close().catch(() => {});
      return {
        refused:
          stat === null
            ? `${gitDir}: its file id could not be read once it was opened`
            : `${gitDir} is on a volume that reports no file ids`,
      };
    }
    return beneath;
  } catch (error) {
    return { refused: `could not open ${gitDir} from ${anchorRoot} without following a link: ${errorToString(error)}` };
  } finally {
    await opened.close().catch(() => {});
  }
}
