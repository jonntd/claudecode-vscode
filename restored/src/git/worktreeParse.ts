/**
 * worktreeParse.ts — git worktree porcelain 解析 + 路径归一 + symlink 安全判定 + 配置/项目目录。
 *
 * 来源：vendor/bundle.pretty.js @ 50315-50426（Ewe/Wd/J5 及路径归一辅助，按任务划入本区间）
 * 与 50427-50707（配置目录 Nn/bg/aD、worktree 解析、CLAUDE.md/设置文件路径辅助）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   wwe/hzt → gitExecFile / execGitFileAsync          child_process.execFile promisify
 *   no      → fsPromises                              require("fs/promises")
 *   _g      → fsSync                                  require("fs")
 *   Wb      → osModule                                require("os")
 *   Et      → pathModule                              require("path")
 *   dc/Vs   → fsPromises2 / pathModule2               （@50331-50332，同一组内建模块）
 *   Gd      → caseFoldAscii                           大小写折叠（ı→i、ſ→s）（@50333）
 *   bwe     → caseFoldFull                            逐字符 toLowerCase + Gd + ς→σ（@50337）
 *   fzt     → foldForPlatform                         win/mac 才折叠（@50341）
 *   Ewe     → parseWorktreePorcelain                  porcelain -z 输出解析（@50343）
 *   Ri      → trimTrailingSeparators                  去尾部斜杠（@50357）
 *   Ex      → canonicalWorktreePath                   规范化 worktree 路径（@50362）
 *   rD      → matchesWorktreePathAny                  与候选列表逐个比较（@50366）
 *   Swe     → nfcTrimPath                             macos NFC 归一（@50370）
 *   mzt     → CONTROL_CHAR_RE                         /\p{Cc}/u
 *   Pf      → isWellFormedAbsolutePath                绝对路径合法性（@50375）
 *   Wd      → symlinkVerdict                          J5 的 verdict 快捷（@50385）
 *   J5      → inspectSymlinkAncestry                  祖先链 symlink 判定（@50387）
 *   Q5      → hasWindowsShortcutTwin                  win 下 `<path>.lnk` 存在性（@50405）
 *   Nn      → getConfigDir                            缓存的配置目录（@50430）
 *   bg      → computeDefaultConfigDir                 CLAUDE_CONFIG_DIR 或 ~/.claude（@50433）
 *   aD      → getProjectsDir                          <config>/projects（@50438）
 *   xwe     → getProjectsDirNfc                       NFC 归一的 projects 目录（@50441）
 *   Vd      → getProjectsDirOverride                  projects 目录覆盖（等于缺省则 undefined）（@50444）
 *   t3      → configDirOverride                       模块级缓存
 *   Awe     → configDirOverrideSeen                   是否设置过覆盖
 *   Twe     → configDirSignals                        sn() 信号（@862）
 *   kwe     → setConfigDirOverride                    设置覆盖并广播（@50451）
 *   Rwe     → isPathInsideConfigDir                   路径是否在配置目录内（@50462）
 *   Kd      → resolveConfigDirInput                   绝对路径校验+resolve（@50474）
 *   oD      → isSameNfcPath                           e3(a)===e3(b)（@50480）
 *   e3      → resolveNfc                              resolve + NFC（@50483）
 *   Owe     → hasConfigDirOverride                    @50486
 *   lD      → onConfigDirChange                       订阅配置目录变化（@50487）
 *   cD      → legacyOAuthConfigPath                   ~/.claude[-suffix].json（@50489）
 *   Pwe     → legacyOAuthEnvSignature                 三个 env 的 JSON 签名（@50497）
 *   Kb      → ensureTrailingSeparator                 @50501
 *   iD      → normalizePathForCompare                 NFC+大小写折叠归一（@50504）
 *   vwe     → isNetworkishPath                        Yc||Io（@50507，注入）
 *   sD      → isSameNetworkVolume                     UNC/NFS 同卷判定（@50508）
 *   qd      → isPathAncestrySafe                      kw/xy 祖先校验（@50515，注入）
 *   yg      → isPathWithinAnchor                      !so(e,t)（@50517，so 注入）
 *   gzt     → isLinkedWorktreeGitdir                  .git 文件指向 <anchor>/.git/worktrees（@50518）
 *   uD      → resolveLinkedWorktree                   worktree 目标解析（@50535）
 *   Iwe     → resolvePathWithinAnchor                 realpath + 同卷校验（@50580）
 *   dD      → resolveUniqueFileWithin                 单链接文件（nlink>1 拒绝）（@50589）
 *   pD      → resolveFileWithin                       普通文件解析（@50601）
 *   fD      → resolveDirectoryWithin                  目录解析（kind: ok/missing）（@50609）
 *   Dwe     → resolveSiblingWithin                    同级路径解析（@50624）
 *   _zt     → listGitWorktreePaths                    git worktree list --porcelain（@50635）
 *   Lwe     → claudeMdPathFor                         user/project CLAUDE.md 路径（@50650）
 *   Sg      → isSameResolvedPath                      iD 比较（@50653）
 *   Aa      → isPathUnderDirectory                    前缀判定（fold 选项）（@50656）
 *   qb      → isPathExcludedOrUnresolvable            排除目录判定（@50663）
 *   Nwe     → abbreviateHomePath                      ~ 缩写（@50674）
 *   vx      → isPlansPath                             plans 目录判定（@50680）
 *   Mwe     → userSettingsJsonPath                    <config>/settings.json（@50683）
 *   mD      → settingsReadTargets                     设置文件读目标（含 realpath 分支）（@50686）
 *   yzt     → realpathFollowFinalSymlink              解析最后一级 symlink（@50700）
 *   ki      → GIT_SAFE_ARGS                           冻结的 git -c 参数（@24515，逐字）
 *   xt      → isTruthyEnvValue                        import src/core/envBooleans.ts
 *   we/ge/We → logDebug / errnoOf / isEnoent          （@8089/@115/@136）
 *
 * 注入点（均属其他区间，经 setWorktreePathSafetyDeps 注入；附保守默认实现）：
 *   - so（@413）→ isPathWithin 的默认按 resolve 前缀判定
 *   - kw+xy（@8291/@8477）→ checkPathAncestry 的默认返回 undefined（视为安全）
 *   - Yc（@594）/Io（@484）→ isNetworkishPath / isUncPath 的默认基于 UNC 前缀正则
 *   - Kp（@405）→ isUnsafePathPair 的默认调用本地 lw/vo 组合
 *   - yr（@24444）→ buildSubprocessEnv 的默认 {...process.env, ...overrides}
 */

import * as childProcess from "node:child_process";
import * as fsSync from "node:fs";
import * as fsPromises from "node:fs/promises";
import * as osModule from "node:os";
import * as pathModule from "node:path";
import { promisify as promisifyFn } from "node:util";
import { isTruthyEnvValue } from "../core/envBooleans";

/** `ki`（@24515）：git 子命令统一附加的安全参数（逐字）。 */
export const GIT_SAFE_ARGS: readonly string[] = Object.freeze([
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "core.fsmonitor=",
]);

const execGitFileAsync = promisifyFn(childProcess.execFile);

/** `ge`（@115-119）：取错误 `code`。 */
function errnoOf(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return undefined;
}

/** `We`（@136-138）：是否 ENOENT。 */
function isEnoent(error: unknown): boolean {
  return errnoOf(error) === "ENOENT";
}

/** `Gd`（@50333-50335）：ASCII 大小写折叠。 */
function caseFoldAscii(text: string): string {
  return text.toLowerCase().replace(/ı/g, "i").replace(/ſ/g, "s");
}

/** `bwe`（@50337-50341）：逐字符小写 + Gd + ς→σ。 */
function caseFoldFull(text: string): string {
  let folded = "";
  for (const ch of text) folded += ch.toLowerCase();
  return caseFoldAscii(folded).replace(/ς/g, "σ");
}

/** `fzt`（@50341-50343）：仅 windows/macos 折叠。 */
function foldForPlatform(text: string): string {
  const platform = platformName();
  return platform === "windows" || platform === "macos" ? caseFoldAscii(text) : text;
}

/** `_t()`（@50341 等处使用）：平台名（windows/macos/linux）。 */
function platformName(): "windows" | "macos" | "linux" {
  if (process.platform === "win32") return "windows";
  if (process.platform === "darwin") return "macos";
  return "linux";
}

/** `mzt`（@50374）：控制字符。 */
const CONTROL_CHAR_RE = /\p{Cc}/u;

/** `Pf`（@50375-50379）：绝对路径合法性（禁控制字符、必须绝对、win 下盘符/UNC 开头）。 */
function isWellFormedAbsolutePath(path: string): boolean {
  if (CONTROL_CHAR_RE.test(path) || !pathModule.isAbsolute(path) || hasDotOrDotDotSegment(path)) return false;
  return platformName() !== "windows" || /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(path);
}

/** `n2`（@351-353）：平台相关的 `..` 段检测（Ewe 内以 n2 引用）。 */
function hasDotOrDotDotSegment(path: string): boolean {
  return platformName() === "windows"
    ? /(^|[\\/])\.{1,2}([\\/]|$)/.test(path)
    : /(^|\/)\.{1,2}(\/|$)/.test(path);
}

/** `Ri`（@50357-50360）：去尾部斜杠（全空则原样返回）。 */
function trimTrailingSeparators(path: string): string {
  const trimmed = path.replace(platformName() === "windows" ? /[\\/]+$/ : /\/+$/, "");
  return trimmed === "" ? path : trimmed;
}

/** `Ex`（@50362-50364）：worktree 路径规范化（Ri + macos NFC + 平台折叠）。 */
function canonicalWorktreePath(path: string): string {
  const trimmed = trimTrailingSeparators(path);
  return foldForPlatform(platformName() === "macos" ? trimmed.normalize("NFC") : trimmed);
}

/** `Swe`（@50370-50373）：Ri + macos NFC。 */
function nfcTrimPath(path: string): string {
  const trimmed = trimTrailingSeparators(path);
  return platformName() === "macos" ? trimmed.normalize("NFC") : trimmed;
}

/** `Ewe`（@50343-50356）：`git worktree list --porcelain -z` 输出解析：找出恰好一个属于 `branchRef` 的 worktree。 */
export function parseWorktreePorcelain(output: string, branchRef: string): string | null {
  let matched: string | null = null;
  let matchCount = 0;
  const seen: string[] = [];
  for (const record of output.split("\x00\x00")) {
    const lines = record.split("\x00");
    const worktreeLine = lines.find((line) => line.startsWith("worktree "));
    if (worktreeLine === undefined) continue;
    const rawPath = worktreeLine.slice(9);
    if (!isWellFormedAbsolutePath(rawPath)) return null;
    const normalized = pathModule.normalize(rawPath);
    seen.push(canonicalWorktreePath(normalized));
    if (lines.includes(`branch refs/heads/${branchRef}`)) {
      matchCount++;
      matched ??= normalized;
    }
  }
  if (matched === null || matchCount !== 1) return null;
  const canonical = canonicalWorktreePath(matched);
  let canonicalCount = 0;
  for (const candidate of seen) if (candidate === canonical) canonicalCount++;
  return canonicalCount === 1 ? matched : null;
}

/** `rD`（@50366-50368）：规范化后是否与候选之一相等。 */
function matchesWorktreePathAny(path: string, candidates: string[]): boolean {
  const normalized = nfcTrimPath(path);
  return candidates.some((candidate) => nfcTrimPath(pathModule.normalize(candidate)) === normalized);
}

// ---------------------------------------------------------------------------
// 配置目录 / projects 目录（@50430-50514）
// ---------------------------------------------------------------------------

let configDirOverride: string | undefined;
let configDirOverrideSeen = false;

/** `sn`（@862-880）：订阅/广播信号（emit 时收集订阅者异常并抛 AggregateError）。 */
interface SignalHub {
  subscribe(listener: () => void): () => void;
  emit(): void;
}
function createSignalHub(): SignalHub {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(): void {
      let thrown: unknown[] | undefined;
      for (const listener of listeners) {
        try {
          listener();
        } catch (error) {
          thrown ??= [];
          thrown.push(error);
        }
      }
      if (thrown) throw thrown.length === 1 ? thrown[0] : AggregateError(thrown, "Signal listener(s) threw");
    },
  };
}
const configDirSignals: SignalHub = createSignalHub();

/** `bg`（@50433-50437）：缺省配置目录。 */
export function computeDefaultConfigDir(): string {
  if (process.env.CLAUDE_CONFIG_DIR) return process.env.CLAUDE_CONFIG_DIR;
  return pathModule.join(osModule.homedir(), ".claude");
}

/** `Nn`（@50430-50432）：当前配置目录（带缓存覆盖）。 */
export function getConfigDir(): string {
  return configDirOverride ?? computeDefaultConfigDir();
}

/** `aD`（@50438-50440）：projects 目录。 */
export function getProjectsDir(): string {
  return pathModule.join(getConfigDir(), "projects");
}

/** `e3`（@50483-50485）：resolve + NFC。 */
function resolveNfc(path: string): string {
  return pathModule.resolve(path).normalize("NFC");
}

/** `oD`（@50480-50482）：NFC 意义下的同一路径。 */
function isSameNfcPath(a: string, b: string): boolean {
  return resolveNfc(a) === resolveNfc(b);
}

/** `xwe`（@50441-50443）：NFC 归一的 projects 目录。 */
export function getProjectsDirNfc(): string {
  return resolveNfc(getProjectsDir());
}

/** `Vd`（@50444-50447）：projects 目录覆盖；等于缺省则 undefined。 */
export function getProjectsDirOverride(): string | undefined {
  const projects = getProjectsDir();
  return projects === pathModule.join(computeDefaultConfigDir(), "projects") ? undefined : projects;
}

/** `Kd`（@50474-50479）：配置目录入参校验：绝对路径（win 下要求盘符/UNC）+ resolve。 */
function resolveConfigDirInput(path: unknown): string | undefined {
  if (typeof path !== "string" || !pathModule.isAbsolute(path)) return undefined;
  if (process.platform === "win32" && !/^([A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/]+[^\\/])/.test(path)) return undefined;
  return pathModule.resolve(path);
}

/** `kwe`（@50451-50461）：设置配置目录覆盖；实际变化时广播并逐个上报错误。 */
export function setConfigDirOverride(rawPath: string, onError: (error: unknown) => void): void {
  configDirOverrideSeen = true;
  const previous = getConfigDir();
  const resolved = resolveConfigDirInput(rawPath);
  configDirOverride = resolved !== undefined && !isSameNfcPath(resolved, computeDefaultConfigDir()) ? resolved : undefined;
  if (isSameNfcPath(getConfigDir(), previous)) return;
  try {
    configDirSignals.emit();
  } catch (error) {
    for (const single of error instanceof AggregateError ? error.errors : [error]) onError(single);
  }
}

/** `Rwe`（@50462-50473）：路径是否在配置目录内（path 为 null 时按记录的祖先路径串判定）。 */
export function isPathInsideConfigDir(path: string | null, ancestorPaths: unknown[] = []): boolean {
  if (path !== null) {
    const resolved = resolveConfigDirInput(path);
    return resolved !== undefined && isSameNfcPath(resolved, getConfigDir());
  }
  const override = configDirOverride;
  if (override === undefined) return true;
  const strings = ancestorPaths.filter((entry): entry is string => typeof entry === "string");
  return (
    strings.length > 0 &&
    strings.every((entry) => {
      const resolved = resolveConfigDirInput(entry);
      return resolved !== undefined && isSameNfcPath(resolved, override);
    })
  );
}

/** `Owe`（@50486）：是否设置过配置目录覆盖。 */
export function hasConfigDirOverride(): boolean {
  return configDirOverrideSeen;
}

/** `lD`（@50487）：订阅配置目录变化。 */
export function onConfigDirChange(listener: () => void): () => void {
  return configDirSignals.subscribe(listener);
}

/** `cD`（@50489-50496）：旧版 OAuth 配置路径 `~/.claude[-suffix].json`。 */
export function legacyOAuthConfigPath(env: NodeJS.ProcessEnv = process.env): string {
  const suffix = env.CLAUDE_CODE_CUSTOM_OAUTH_URL
    ? "-custom-oauth"
    : isTruthyEnvValue(env.USE_LOCAL_OAUTH)
      ? "-local-oauth"
      : isTruthyEnvValue(env.USE_STAGING_OAUTH)
        ? "-staging-oauth"
        : "";
  return pathModule.join(env.CLAUDE_CONFIG_DIR || osModule.homedir(), `.claude${suffix}.json`);
}

/** `Pwe`（@50497-50499）：旧版 OAuth 相关 env 签名。 */
export function legacyOAuthEnvSignature(env: NodeJS.ProcessEnv = process.env): string {
  return JSON.stringify([env.CLAUDE_CODE_CUSTOM_OAUTH_URL, env.USE_LOCAL_OAUTH, env.USE_STAGING_OAUTH]);
}

// ---------------------------------------------------------------------------
// 注入点（跨区间依赖）
// ---------------------------------------------------------------------------

/** 跨区间路径安全依赖（见文件头"注入点"）。 */
export interface WorktreePathSafetyDeps {
  /** `so`（@413）：路径是否"脱离" anchor（ unsafe 返回 true）。 */
  isPathOutside(path: string, anchor: string): boolean;
  /** `kw(xy,…)`（@8291/@8477）：祖先链逐级 symlink 校验；resolve 为 undefined 表示安全。 */
  checkPathAncestry(path: string, anchor: string): Promise<unknown>;
  /** `Yc || Io`（@594/@484/@50507）：UNC/网络路径形态。 */
  isNetworkishPath(path: string): boolean;
  /** `Io`（@484）：UNC 路径形态。 */
  isUncPath(path: string): boolean;
  /** `Kp`（@405）：两个 UNC/NFS 路径是否构成不安全配对。 */
  isUnsafePathPair(path: string, against: string): boolean;
  /** `yr`（@24444）：构造 git 子进程 env。 */
  buildSubprocessEnv(overrides: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
}

let pathSafetyDeps: WorktreePathSafetyDeps = {
  // `so` 默认：resolve 后既不是 anchor 也不在 anchor/ 下（保守前缀判定）。
  isPathOutside(path: string, anchor: string): boolean {
    const resolved = pathModule.resolve(anchor, path);
    const prefix = ensureTrailingSeparator(pathModule.resolve(anchor));
    return resolved !== pathModule.resolve(anchor) && !resolved.startsWith(prefix);
  },
  // `kw` 默认：视为通过（完整引擎位于另一区间）。
  async checkPathAncestry(_path: string, _anchor: string): Promise<unknown> {
    return undefined;
  },
  // `Yc||Io` 默认：以 UNC 形态近似（Yc 的完整实现在另一区间）。
  isNetworkishPath(path: string): boolean {
    return process.platform !== "win32" && /^\/\/[^/]/.test(path);
  },
  // `Io` 默认：非 win 的 `//` 开头 UNC。
  isUncPath(path: string): boolean {
    if (process.platform === "win32") return false;
    return /^\/\/[^/]/.test(path);
  },
  // `Kp` 默认：UNC 主机不同即不安全。
  isUnsafePathPair(path: string, against: string): boolean {
    const host = extractUncHost(path);
    if (host === null) return false;
    return extractUncHost(against) !== host;
  },
  // `yr` 默认：直接合并 process.env。
  buildSubprocessEnv(overrides: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    return { ...process.env, ...overrides };
  },
};

/** 注入点：替换跨区间路径安全依赖。 */
export function setWorktreePathSafetyDeps(next: Partial<WorktreePathSafetyDeps>): void {
  pathSafetyDeps = { ...pathSafetyDeps, ...next };
}

/** `lw`（@340-343）：提取 UNC 主机（小写）；`\\?\` 设备前缀（非 unc）返回 null。 */
function extractUncHost(path: string): string | null {
  if (/^[\\/]{2}[?.][\\/](?!unc[\\/])/i.test(path)) return null;
  return path.match(/^[\\/]{2}(?:[?.][\\/]unc[\\/])?([^\\/]+)/i)?.[1]?.replace(/[A-Z]/g, (ch) => ch.toLowerCase()) ?? null;
}

/** `vo`（@344-346）：含 `.` / `..`（含尾点尾空格变体）段。 */
function containsDotSegment(path: string): boolean {
  return /(^|[\\/])\.{1,2}[. ]*([\\/]|$)/.test(path);
}

// ---------------------------------------------------------------------------
// symlink 安全判定（@50385-50411 与 @50501-50649）
// ---------------------------------------------------------------------------

/** `Kb`（@50501-50503）：确保尾部路径分隔符。 */
export function ensureTrailingSeparator(path: string): string {
  return path.endsWith(pathModule.sep) ? path : path + pathModule.sep;
}

/** `iD`（@50504-50506）：路径比较归一（darwin NFC；win/darwin 折叠大小写）。 */
export function normalizePathForCompare(path: string): string {
  const nfc = process.platform === "darwin" ? path.normalize("NFC") : path;
  return process.platform === "win32" || process.platform === "darwin" ? caseFoldAscii(nfc) : nfc;
}

/** `vwe`（@50507）：UNC/网络路径形态（Yc||Io，注入）。 */
function isNetworkishPath(path: string): boolean {
  return pathSafetyDeps.isNetworkishPath(path);
}

/** `sD`（@50508-50514）：两个 realpath 是否属于同一网络卷（UNC/NFS 同主机）。控制流忠实。 */
export function isSameNetworkVolume(path: string, anchor: string): boolean {
  if (!isNetworkishPath(path)) return true;
  if (containsDotSegment(path)) return false;
  if (!isNetworkishPath(anchor)) return false;
  if (pathSafetyDeps.isUncPath(path)) return pathSafetyDeps.isUncPath(anchor) && !pathSafetyDeps.isUnsafePathPair(path, anchor);
  const anchorHost = extractUncHost(anchor);
  return anchorHost !== null && extractUncHost(path) === anchorHost;
}

/** `qd`（@50515）：祖先链 symlink 校验通过（kw 返回 undefined）。 */
export async function isPathAncestrySafe(path: string, anchor: string): Promise<boolean> {
  return (await pathSafetyDeps.checkPathAncestry(path, anchor)) === undefined;
}

/** `yg`（@50517）：未脱离 anchor。 */
export function isPathWithinAnchor(path: string, anchor: string): boolean {
  return !pathSafetyDeps.isPathOutside(path, anchor);
}

/** `Q5`（@50405-50410）：windows 下 `<path>.lnk` 快捷方式存在性（非 ENOENT 视为存在）。 */
async function hasWindowsShortcutTwin(path: string): Promise<boolean> {
  if (platformName() !== "windows") return true;
  return fsPromises.lstat(`${path}.lnk`).then(
    () => false,
    (error) => isEnoent(error),
  );
}

/** symlink 判定结果（`J5` 返回结构）。 */
export interface SymlinkVerdict {
  verdict: "clear" | "link" | "missing" | "unknown";
  at?: string;
}

/** `J5`（@50387-50404）：自 path 向上走到 anchor 为止，逐级 readlink 判定祖先是否含 symlink。控制流忠实。 */
export async function inspectSymlinkAncestry(path: string, anchor: string | undefined): Promise<SymlinkVerdict> {
  const ancestors: string[] = [];
  for (let current = trimTrailingSeparators(path); pathModule.dirname(current) !== current && current !== anchor; current = pathModule.dirname(current)) {
    ancestors.push(current);
  }
  if (ancestors.length === 0) return { verdict: "unknown" };
  const isWindows = platformName() === "windows";
  let realParent: string | null = null;
  for (const original of ancestors.reverse()) {
    const probe = trimTrailingSeparators(original);
    const kind = await fsPromises.readlink(probe).then(
      () => "link" as const,
      (error) => {
        const code = errnoOf(error);
        return code === "EINVAL" ? ("clear" as const) : code === "ENOENT" || code === "ENOTDIR" ? ("missing" as const) : ("unknown" as const);
      },
    );
    if (kind === "clear") {
      if (isWindows) {
        const stat = await fsPromises.lstat(probe).catch(() => null);
        if (stat === null || !stat.isDirectory()) return { verdict: "unknown", at: probe };
        const parent = realParent ?? (await fsPromises.realpath(pathModule.dirname(probe)).catch(() => null));
        const self = await fsPromises.realpath(probe).catch(() => null);
        if (parent === null || self === null || caseFoldFull(trimTrailingSeparators(self)) !== caseFoldFull(pathModule.join(trimTrailingSeparators(parent), pathModule.basename(probe)))) {
          return { verdict: "unknown", at: probe };
        }
        realParent = self;
      }
      continue;
    }
    if (kind === "missing" && !(await hasWindowsShortcutTwin(probe))) return { verdict: "unknown", at: probe };
    return { verdict: kind, at: probe };
  }
  return { verdict: "clear" };
}

/** `Wd`（@50385-50386）：J5 的 verdict 快捷。 */
export async function symlinkVerdict(path: string, anchor: string | undefined): Promise<SymlinkVerdict["verdict"]> {
  return (await inspectSymlinkAncestry(path, anchor)).verdict;
}

// ---------------------------------------------------------------------------
// worktree 内目标解析（@50518-50649）
// ---------------------------------------------------------------------------

/** `gzt`（@50518-50534）：`e` 是否为链接 worktree（.git 文件指向 `<anchor>/.git/worktrees`）。 */
export async function isLinkedWorktreeGitdir(path: string, anchor: string): Promise<boolean> {
  const gitPath = pathModule.join(path, ".git");
  try {
    const stat = await fsPromises.lstat(gitPath);
    if (!stat.isFile() || stat.size > 4096) return false;
  } catch {
    return false;
  }
  let contents: string;
  try {
    contents = await fsPromises.readFile(gitPath, "utf8");
  } catch {
    return false;
  }
  const match = /^gitdir:[ \t]*(.+?)[ \t]*$/m.exec(contents);
  if (!match || !match[1]) return false;
  const gitdir = pathModule.resolve(path, match[1].trim());
  if (!isPathWithinAnchor(gitdir, anchor)) return false;
  if (!(await isPathAncestrySafe(gitdir, anchor))) return false;
  const real = await fsPromises.realpath(gitdir).catch(() => null);
  if (!real) return false;
  return real.startsWith(ensureTrailingSeparator(pathModule.join(anchor, ".git", "worktrees")));
}

/** `uD`（@50535-50579）：解析 anchor 内的链接 worktree 目标。控制流忠实。 */
export async function resolveLinkedWorktree(relative: string, anchor: string): Promise<string | null> {
  const realAnchor = await fsPromises.realpath(anchor).catch(() => anchor);
  if (!relative || relative === anchor) return realAnchor;
  if (!isPathWithinAnchor(relative, realAnchor)) return null;
  const joined = pathModule.resolve(anchor, relative);
  if (!isPathWithinAnchor(joined, realAnchor)) return null;
  if (!(await isPathAncestrySafe(joined, realAnchor))) return null;
  let real: string;
  try {
    real = await fsPromises.realpath(joined);
  } catch {
    return null;
  }
  if (!isSameNetworkVolume(real, realAnchor)) return null;
  if (real === realAnchor) return real;
  const anchorParent = pathModule.dirname(realAnchor);
  const anchorPrefix = ensureTrailingSeparator(realAnchor);
  for (const candidate of await listGitWorktreePaths(anchor)) {
    if (!isPathWithinAnchor(candidate, realAnchor)) continue;
    if (!(await isPathAncestrySafe(candidate, realAnchor))) continue;
    const candidateReal = await fsPromises.realpath(candidate).catch(() => null);
    if (!candidateReal || !isSameNetworkVolume(candidateReal, realAnchor)) continue;
    if (pathModule.dirname(candidateReal) === anchorParent) {
      if (!(await isLinkedWorktreeGitdir(candidateReal, realAnchor))) continue;
    } else if (!candidateReal.startsWith(anchorPrefix)) {
      continue;
    }
    if (candidateReal === real) return real;
  }
  return null;
}

/** `Iwe`（@50580-50586）：祖先安全 + realpath + 同卷校验。 */
export async function resolvePathWithinAnchor(path: string, anchor: string): Promise<string | null> {
  if (!(await isPathAncestrySafe(path, anchor))) return null;
  const real = await fsPromises.realpath(path).catch(() => null);
  if (!real || !isSameNetworkVolume(real, anchor)) return null;
  return real;
}

/** `dD`（@50589-50600）：单链接普通文件（nlink > 1 拒绝）。 */
export async function resolveUniqueFileWithin(path: string, anchor: string): Promise<string | null> {
  const realAnchor = await fsPromises.realpath(anchor).catch(() => null);
  if (!realAnchor) return null;
  if (!pathModule.isAbsolute(path) || containsDotSegment(path) || !isPathWithinAnchor(path, realAnchor)) return null;
  const real = await resolvePathWithinAnchor(path, realAnchor);
  if (!real) return null;
  if (!real.startsWith(ensureTrailingSeparator(realAnchor))) return null;
  const stat = await fsPromises.stat(real).catch(() => null);
  if (!stat || !stat.isFile() || stat.nlink > 1) return null;
  return real;
}

/** `pD`（@50601-50608）：普通文件解析。 */
export async function resolveFileWithin(path: string, anchor: string): Promise<string | null> {
  if (!pathModule.isAbsolute(path) || containsDotSegment(path)) return null;
  const realAnchor = await fsPromises.realpath(anchor).catch(() => anchor);
  if (!isPathWithinAnchor(path, realAnchor)) return null;
  const real = await resolvePathWithinAnchor(path, realAnchor);
  if (!real) return null;
  return (await fsPromises.stat(real).catch(() => null))?.isFile() ? real : null;
}

/** worktree 目录解析结果（`fD` 返回结构）。 */
export type ResolvedDirectory =
  | { kind: "missing" }
  | { kind: "ok"; path: string };

/** `fD`（@50609-50623）：worktree 目录解析；`symlinkSource` 命中 `path` 前缀且未被排除时按其 realpath 为 anchor。 */
export async function resolveDirectoryWithin(path: string, anchor: string, symlinkSource: string, excludeDirs: string[]): Promise<ResolvedDirectory | null> {
  if (!pathModule.isAbsolute(path) || containsDotSegment(path)) return null;
  const realAnchor = await fsPromises.realpath(anchor).catch(() => anchor);
  const anchorIsSymlink =
    isPathUnderDirectory(path, symlinkSource) && !(await isPathExcludedOrUnresolvable(symlinkSource, excludeDirs))
      ? await fsPromises.realpath(symlinkSource).catch(() => symlinkSource)
      : realAnchor;
  if (!isPathWithinAnchor(path, anchorIsSymlink)) return null;
  if (!(await isPathAncestrySafe(path, anchorIsSymlink))) return null;
  const real = await fsPromises.realpath(path).catch((error) => (errnoOf(error) === "ENOENT" ? "missing" : null));
  if (real === "missing") return { kind: "missing" };
  if (!real || !isSameNetworkVolume(real, anchorIsSymlink)) return null;
  return (await fsPromises.stat(real).catch(() => null))?.isDirectory() ? { kind: "ok", path: real } : null;
}

/** `Dwe`（@50624-50634）：解析与 `path` 同名、位于 anchor（或其子目录）内的路径。 */
export async function resolveSiblingWithin(path: string, anchor: string): Promise<string | null> {
  const realAnchor = await fsPromises.realpath(anchor).catch(() => null);
  if (!realAnchor) return null;
  const parent = pathModule.dirname(path);
  if (!(await isPathAncestrySafe(parent, realAnchor))) return null;
  const realParent = await fsPromises.realpath(parent).catch(() => null);
  if (!realParent) return null;
  if (realParent !== realAnchor && !realParent.startsWith(ensureTrailingSeparator(realAnchor))) return null;
  return pathModule.join(realParent, pathModule.basename(path));
}

/** `_zt`（@50635-50649）：`git worktree list --porcelain` 提取全部 worktree 路径。 */
export async function listGitWorktreePaths(repoRoot: string): Promise<string[]> {
  try {
    const { stdout } = await execGitFileAsync(
      "git",
      ["-C", repoRoot, ...GIT_SAFE_ARGS, "worktree", "list", "--porcelain"],
      {
        timeout: 5000,
        cwd: osModule.tmpdir(),
        env: pathSafetyDeps.buildSubprocessEnv({ GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "" }),
        windowsHide: true,
      },
    );
    return stdout
      .split("\n")
      .filter((line) => line.startsWith("worktree "))
      .map((line) => line.slice(9).trim());
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// CLAUDE.md / 设置文件路径辅助（@50650-50707）
// ---------------------------------------------------------------------------

/** `Lwe`（@50650-50652）：user 或 project 级 CLAUDE.md 路径。 */
export function claudeMdPathFor(scope: "user" | "project", projectRoot: string, configDir: string): string {
  return scope === "user" ? pathModule.join(configDir, "CLAUDE.md") : pathModule.join(projectRoot, "CLAUDE.md");
}

/** `Sg`（@50653-50655）：resolve + 归一后相同。 */
export function isSameResolvedPath(a: string, b: string): boolean {
  return normalizePathForCompare(pathModule.resolve(a)) === normalizePathForCompare(pathModule.resolve(b));
}

/** `Aa`（@50656-50662）：路径是否位于目录下（`fold` 时做归一比较）。 */
export function isPathUnderDirectory(path: string, directory: string, options: { fold?: boolean } = {}): boolean {
  const resolved = pathModule.resolve(path);
  const prefix = ensureTrailingSeparator(pathModule.resolve(directory));
  return options.fold ? normalizePathForCompare(resolved).startsWith(normalizePathForCompare(prefix)) : resolved.startsWith(prefix);
}

/** `qb`（@50663-50673）：路径本身或其 realpath 命中排除目录（或无法校验）→ 排除。 */
export async function isPathExcludedOrUnresolvable(path: string, excludeDirs: string[]): Promise<boolean> {
  const isExcluded = (candidate: string) => excludeDirs.some((dir) => isPathUnderDirectory(candidate, dir, { fold: true }));
  if (isExcluded(path) || !(await isPathAncestrySafe(path, path))) return true;
  const real = await fsPromises.realpath(path).catch((error) =>
    errnoOf(error) === "ENOENT"
      ? fsPromises.realpath(pathModule.dirname(path)).then(
          (parent) => pathModule.join(parent, pathModule.basename(path)),
          () => null,
        )
      : null,
  );
  return real === null || isExcluded(real);
}

/** `Nwe`（@50674-50679）：家目录缩写为 `~`。 */
export function abbreviateHomePath(path: string): string {
  const home = osModule.homedir();
  if (path === home) return "~";
  return path.startsWith(home + pathModule.sep) ? "~" + path.slice(home.length) : path;
}

/** `vx`（@50680-50682）：是否 plans 目录内路径。 */
export function isPlansPath(path: string): boolean {
  const plansDir = pathModule.join(getConfigDir(), "plans");
  return path.startsWith(ensureTrailingSeparator(plansDir));
}

/** `Mwe`（@50683-50685）：用户设置文件的全部读取目标。 */
export function userSettingsJsonPath(): Array<{ folder: string; fileName: string }> {
  return settingsReadTargets(pathModule.join(getConfigDir(), "settings.json"));
}

/** `mD`（@50686-50699）：设置文件读取目标（含最终 symlink 实际指向的目录）。 */
export function settingsReadTargets(settingsPath: string): Array<{ folder: string; fileName: string }> {
  const dir = pathModule.dirname(settingsPath);
  const fileName = pathModule.basename(settingsPath);
  const targets = [{ folder: dir, fileName }];
  try {
    const real = realpathFollowFinalSymlink(settingsPath);
    if (real !== pathModule.join(fsSync.realpathSync(dir), fileName)) {
      targets.push({ folder: pathModule.dirname(real), fileName: pathModule.basename(real) });
    }
  } catch {
    // [还原省略] 原 try/catch 空体：realpath 失败时不追加第二个读取目标。
  }
  return targets;
}

/** `yzt`（@50700-50706）：解析路径最后一级 symlink（失败时保留 readlink 原值）。 */
export function realpathFollowFinalSymlink(path: string): string {
  try {
    return fsSync.realpathSync(path);
  } catch (error) {
    if (!isEnoent(error)) throw error;
    const redirected = pathModule.resolve(fsSync.realpathSync(pathModule.dirname(path)), fsSync.readlinkSync(path));
    try {
      return pathModule.join(fsSync.realpathSync(pathModule.dirname(redirected)), pathModule.basename(redirected));
    } catch {
      return redirected;
    }
  }
}

// 保留 parseWorktreePorcelain 的分支匹配辅助导出（rD 在 bundle 中亦被外部调用方复用）。
export { matchesWorktreePathAny };
