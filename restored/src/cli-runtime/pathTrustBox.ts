/**
 * pathTrustBox —— 路径信任工具箱 + 空闲竞速 + 权限提示队列/stash（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [69425-69990]（只读还原）。
 *   其中 [69425-69437] 为空闲竞速计时器（Y7t/sUe），[69438-69862] 为路径信任工具箱，
 *   [69863-69990] 为权限提示队列（yUe）与权限 stash（bUe）。
 *
 * 范围归属说明：
 *   - hYt/yUe/bUe（@69866/69867-69896/69897-69989）按任务归入本文件（pendingHint /
 *     writePermissionStash 槽位的直接供给方，消费方为 projectSessionState.ts 的 EUe）。
 *   - gYt/_Yt/SUe/yYt（@69991-69995）起为下一文件（projectSessionState.ts），本文件不含。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Y7t  → createTimeoutCancel        （setTimeout 包装，返回取消函数）
 *   sUe  → raceWithTimeoutResolve     （Promise 竞速：超时以 void resolve，finally 取消计时器）
 *   bi   → normalizeDarwinNfc         （darwin NFC 归一化；KB@205 / pr 同构平行副本）
 *   Tu   → isUncLikePath              （^[/\\]{2} 或设备路径 e1）
 *   JM   → hasParentTraversal         （含 ".." 路径段）
 *   $Ie  → extractUncHost             （UNC 主机名提取，统一小写；\\?\\ 非 unc 前缀 → null）
 *   jS   → hasTrailingDotSpaceSegment （含以点/空格收尾的 "."/".." 段）
 *   QM   → isDevicePathPrefix         （^[/\\]{2}[?.][\\/] 设备路径前缀）
 *   fE   → isMacOsMagicVolumePath     （/.vol /.file /.nofollow /.resolve 首段）
 *   Z7t  → isNtObjectManagerPath      （\\GLOBAL?? / \\GLOBALROOT / \\DosDevices / \\Device）
 *   X7t  → uncTrustDiffers            （e 与 t 的 UNC 信任域不一致）
 *   aUe  → isNetworkPathStack         （段栈是否命中 net / network/servers 形态）
 *   qN   → extractNetworkServerFromPosixPath（POSIX 路径中的网络服务器段，小写）
 *   IN   → lowercaseAscii             （A-Z → a-z）
 *   cq   → casefoldForCompare         （剔除不可见字符后 toUpperCase().toLowerCase()）
 *   lUe  → pathTrustDiffers           （路径信任域对比：magic volume / 网络段 / firmlink）
 *   J7t  → firmlinkTrustDiffers       （darwin firmlink 前缀信任对比）
 *   uq   → autofsProbeMemo            （Ma 记忆体：默认探测的 /home autofs 结果缓存）
 *   cUe  → homeAutofsDetected         （/etc/auto_master 的 /home 表项 + /home 挂载点探测）
 *   BIe  → defaultAutofsProbe         （默认探测实现：readAutoMaster / homeIsOwnMount）
 *   Q7t  → FIRMLINK_SCAN_DEPTH        （c8 段扫描深度上限，6）
 *   c8   → firmlinkPrefixesOf         （{ complete, partial } 前缀集提取）
 *   gp   → isNetworkPathPosix         （非 win32 且含 network 前缀）
 *   eYt  → isSensitivePath            （UNC/网络/darwin 卷/magic volume 任一命中）
 *   mE   → hasNetworkPrefix           （a7(e) !== null）
 *   uUe  → PATH_CACHE_MAX             （归一化缓存条目上限，1024）
 *   dUe  → PATH_CACHE_LENGTH_BYPASS   （超过此长度绕过缓存直接计算，4096）
 *   lN   → networkPrefixCache         （a7 的 Map 缓存）
 *   cN   → networkVolumeCache         （S_ 的 Map 缓存）
 *   a7   → networkPrefixOfCached      （带缓存的 network/<server> 前缀提取）
 *   HIe  → networkPrefixOf            （无缓存实现）
 *   zS   → isNetRootPath              （唯一段为 net 的路径）
 *   S_   → isNetworkVolumeCached      （带缓存的首段 network 判定）
 *   jIe  → isNetworkVolume            （无缓存实现）
 *   pUe  → isDarwinNetworkVolume      （darwin 限定 S_）
 *   tYt  → requiresDarwinFirmlinkTrust（darwin：partial 前缀/网络卷/非本机 /home/<user>）
 *   nYt  → homeAutofsUserDir          （homedir 经 gUe 后的 /home/<user> 归属）
 *   u8   → isSensitiveOsPath          （rYt || S_）
 *   rYt  → isSensitiveOsPathKind      （l7/mE/zS/QM/e1/Z7t/fE 任一）
 *   c_   → isWslUncPath               （\\\\wsl$ / wsl.localhost 且目标非全点）
 *   l7   → isPlainUncPath             （UNC 且非 WSL）
 *   c7   → normalizeWinDevicePath     （\\\\?\\UNC\\ → \\\\；\\\\?\\X: → X:）
 *   oYt  → isWindowsVolumePathSensitive（volume{GUID} / 设备路径 / 非 WSL UNC）
 *   zIe  → hasForwardSlashOrDotTail   （含 "/" 或收尾点空格段）
 *   iYt  → WIN_RETRY_ERROR_CODES      （EPERM/EBUSY/EACCES）
 *   fUe  → WIN_RETRY_ATTEMPTS         （4）
 *   mUe  → WIN_RETRY_DELAY_MS         （50）
 *   iQr  → WIN_RETRY_TOTAL_BUDGET_MS  （mUe * (fUe - 1) = 150）
 *   GIe  → winRetryWaitBuffer         （Atomics.wait 用的 SharedArrayBuffer，惰性创建）
 *   d8   → realpathNativeOrNull       （realpathSync.native + c7 归一化，失败 → null）
 *   hUe  → isInsideVettedWindowsDir   （e 的父目录相对 t 的 venv/windowsapps 别名信任判定）
 *   sYt  → VENV_DIR_NAMES             （venv 类目录名集合，10 项逐字）
 *   WIe  → isInsideVenvDir            （e 位于 t 之下且路径段命中 venv 目录名）
 *   VN   → stripTrailingSep           （去掉结尾路径分隔符）
 *   dq   → windowsAppsAliasCache      （KIe canonical 模式的别名目录缓存）
 *   KIe  → isInsideWindowsAppsAlias   （windowsapps 别名目录命中判定，lexical/canonical）
 *   qIe  → windowsAppsAliasDirs       （候选 windowsapps 目录列表）
 *   aYt  → isAbsoluteLikePath         （win32 盘符绝对 / POSIX 根绝对）
 *   pq   → underAnyDir                （t 位于候选目录之一之下）
 *   lYt  → FIRMLINK_DATA_DIRS         （/System/Volumes/Data 下的 firmlink 目标目录表，16 项）
 *   gUe  → stripDataFirmlinkPrefix    （/System/Volumes/Data/<firmlink 目标> → /<目标>）
 *   EA   → caseSegment                （toUpperCase().toLowerCase()）
 *   cYt  → realpathNativeAttempt      （uYt 包装的 realpath 结果 { real, code }）
 *   _Ue  → errCodeOfUnknown           （unknown 错误的 string code 提取）
 *   uYt  → attemptWithWinRetry        （捕获式执行，返回 { value } 或 { code }）
 *   dYt  → tryDirect                  （pYt(e, () => true)）
 *   pYt  → retryWinFs                 （win32 可重试 fs 错误的 Atomics.wait 重试循环）
 *   e1   → isWinDevicePath            （VIe 正则或 win32 归一化后命中）
 *   VIe  → WIN_DEVICE_PATH_RE         （/^[\\/]\?\?[\\/]/）
 *   fYt  → win32Normalize             （path.win32.normalize，模块缺失时原样返回）
 *   mYt  → PERMISSION_PROMPT_QUEUE_CAP（提示队列上限，16）
 *   yUe  → PermissionPromptQueue      （权限提示队列：pending/submit 缓冲/一次性展示闩）
 *   hYt  → PERMISSION_STASH_EVICTED   （Symbol("permission-stash-evicted") 哨兵）
 *   bUe  → PermissionStash            （权限 stash：read/write 双 lane + 驱逐毒化 + 身份表）
 *   fq   → stashKey                   （`${e}\x00${t}` 组合键）
 *
 * 依赖（已还原批次）：b_ → isEnoentError（errorTelemetryHelpers）；
 *   fo → createSignalHub（runtimeBasics，@66906）；Ma → markTaggedValue（sidecarRegistry，@69273）。
 */

import * as fs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";

import { isEnoentError } from "./errorTelemetryHelpers";
import { createSignalHub, type CliSignalHub } from "./runtimeBasics";
import { markTaggedValue } from "./sidecarRegistry";

/* ------------------------------------------------------------------ */
/* Y7t / sUe（@69425-69437）空闲竞速                                     */
/* ------------------------------------------------------------------ */

/** Y7t（@69425-69427）：setTimeout 包装，返回取消函数。 */
export function createTimeoutCancel(fn: () => void, ms: number): () => void {
  const handle = setTimeout(fn, ms);
  return () => clearTimeout(handle);
}

/**
 * sUe（@69428-69437）：Promise 竞速 —— e 与"t 毫秒后以 void resolve 的定时 Promise"
 * 先到先得；finally 取消计时器。计时器工厂可注入（默认 Y7t）。
 */
export function raceWithTimeoutResolve<T>(
  promise: Promise<T>,
  timeoutMs: number,
  scheduleTimeout: (fn: () => void, ms: number) => () => void = createTimeoutCancel,
): Promise<T | undefined> {
  let cancel: () => void = () => {};
  const timeoutPromise = new Promise<undefined>((resolve) => {
    cancel = scheduleTimeout(() => resolve(undefined), timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => cancel());
}

/* ------------------------------------------------------------------ */
/* bi / Tu / JM / $Ie / jS / QM / fE / Z7t（@69438-69487）基础形态判定     */
/* ------------------------------------------------------------------ */

/** bi（@69438-69440）：仅 darwin 平台做 Unicode NFC 归一化。 */
export function normalizeDarwinNfc(path: string): string {
  return process.platform === "darwin" ? path.normalize("NFC") : path;
}

/** Tu（@69441-69443）：以 `//`/`\\\\` 开头，或为 win32 设备路径。 */
export function isUncLikePath(path: string): boolean {
  return /^[\\/]{2}/.test(path) || isWinDevicePath(path);
}

/** JM（@69444-69446）：路径中含 ".." 目录段。 */
export function hasParentTraversal(path: string): boolean {
  return /(^|[\\/])\.\.([\\/]|$)/.test(path);
}

/**
 * $Ie（@69447-69451）：提取 UNC 主机名（统一转小写）。
 * `//?/`、`\\\\?\\`（且非 unc 子前缀）→ null；`//?/unc/<host>`、`\\\\?\\UNC\\<host>`、
 * `//<host>`、`\\\\<host>` 均可提取。
 */
export function extractUncHost(path: string): string | null {
  if (/^[\\/]{2}[?.][\\/](?!unc[\\/])/i.test(path)) return null;
  return path.match(/^[\\/]{2}(?:[?.][\\/]unc[\\/])?([^\\/]+)/i)?.[1]?.replace(/[A-Z]/g, (c) => c.toLowerCase()) ?? null;
}

/** jS（@69452-69454）：含以 1-2 个点加任意点/空格收尾的目录段（win32 保留名尾随形态）。 */
export function hasTrailingDotSpaceSegment(path: string): boolean {
  return /(^|[\\/])\.{1,2}[. ]*([\\/]|$)/.test(path);
}

/** QM（@69455-69457）：`//?/` 或 `\\\\?\\` 设备路径前缀。 */
export function isDevicePathPrefix(path: string): boolean {
  return /^[\\/]{2}[?.][\\/]/.test(path);
}

/**
 * fE（@69458-69476）：macOS 魔法卷路径（/.vol、/.file、/.nofollow、/.resolve 作首段）。
 * 需以 "/" 开头；段栈消解 ".." 后首段命中魔法卷名即 true。
 */
export function isMacOsMagicVolumePath(path: string): boolean {
  if (!/\/\.(?:vol|file|nofollow|resolve)(?:\/|$)/i.test(path)) return false;
  if (!path.startsWith("/")) return false;
  const stack: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      stack.pop();
      continue;
    }
    stack.push(segment);
    if (stack.length === 1 && /^\.(?:vol|file|nofollow|resolve)$/i.test(segment)) return true;
  }
  return false;
}

/** Z7t（@69477-69479）：NT 对象管理器路径（\\GLOBAL??、\\GLOBALROOT、\\DosDevices、\\Device）。 */
export function isNtObjectManagerPath(path: string): boolean {
  return /^[\\/](GLOBAL\?\?|GLOBALROOT|DosDevices|Device)[\\/]/i.test(path);
}

/**
 * X7t（@69480-69488）：UNC 信任域对比 —— e 相对 t 是否不可信（主机名不同/设备路径/
 * 保留尾随段/无法提取主机）。
 */
export function uncTrustDiffers(path: string, other: string): boolean {
  if (!isUncLikePath(path)) return false;
  if (isDevicePathPrefix(path) || isWinDevicePath(path)) return true;
  if (hasTrailingDotSpaceSegment(path)) return true;
  const host = extractUncHost(path);
  return host === null || host !== extractUncHost(other);
}

/* ------------------------------------------------------------------ */
/* aUe / qN / IN / cq / lUe / J7t（@69489-69519）网络段与 firmlink 信任    */
/* ------------------------------------------------------------------ */

/** aUe（@69489-69491）：段栈命中 `net`（2 段）或 `network/servers`（3 段）形态。 */
function isNetworkPathStack(stack: string[]): boolean {
  return (
    (stack.length === 2 && casefoldForCompare(stack[0]!) === "net") ||
    (stack.length === 3 && casefoldForCompare(stack[0]!) === "network" && casefoldForCompare(stack[1]!) === "servers")
  );
}

/** qN（@69492-69504）：POSIX 路径中的网络服务器段（小写）；win32 或非 "/" 开头 → null。 */
export function extractNetworkServerFromPosixPath(path: string): string | null {
  if (process.platform === "win32" || !path.startsWith("/")) return null;
  const stack: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      stack.pop();
      continue;
    }
    stack.push(segment);
    if (isNetworkPathStack(stack)) return lowercaseAscii(segment);
  }
  return null;
}

/** IN（@69505-69507）：ASCII 大写转小写。 */
export function lowercaseAscii(value: string): string {
  return value.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** cq（@69508-69512）：剔除不可见字符后 `toUpperCase().toLowerCase()`（比较用折叠）。 */
function casefoldForCompare(value: string): string {
  return value
    .replace(/[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g, "")
    .toUpperCase()
    .toLowerCase();
}

/**
 * lUe（@69513-69519）：路径信任域对比 —— e 为魔法卷路径 → true；e 为网络路径且
 * 服务器段与 t 不一致（或无法提取）→ true；否则按 firmlink 规则对比。
 */
export function pathTrustDiffers(path: string, other: string): boolean {
  if (isMacOsMagicVolumePath(path)) return true;
  if (isNetworkPathPosix(path)) {
    const server = extractNetworkServerFromPosixPath(path);
    if (server === null || server !== extractNetworkServerFromPosixPath(other)) return true;
  }
  return firmlinkTrustDiffers(path, other);
}

/**
 * J7t（@69516-69519）：darwin firmlink 前缀信任对比。
 * 默认参数：platform = process.platform；homeAutofs = darwin 且（真实平台非 darwin 或
 * 检测到 /home autofs）。仅在 darwin 且 tYt(e) 命中时比较 c8 前缀集。
 */
function firmlinkTrustDiffers(
  path: string,
  other: string,
  platform: NodeJS.Platform = process.platform,
  homeAutofs: boolean = platform === "darwin" && (process.platform !== "darwin" || homeAutofsDetected()),
): boolean {
  if (platform !== "darwin" || !requiresDarwinFirmlinkTrust(path, platform, homeAutofs)) return false;
  const otherFirst = firmlinkPrefixesOf(other, platform, homeAutofs).complete[0] ?? null;
  const { complete, partial } = firmlinkPrefixesOf(path, platform, homeAutofs);
  if (complete.length === 0 && partial.length === 0) return true;
  if (otherFirst === null) return true;
  return complete.some((entry) => entry !== otherFirst) || partial.some((entry) => !otherFirst.startsWith(entry));
}

/* ------------------------------------------------------------------ */
/* uq / cUe / BIe / Q7t / c8（@69520-69577）/home autofs 与 firmlink 前缀  */
/* ------------------------------------------------------------------ */

/** uq（@69521-69523）：默认探测（BIe）的 /home autofs 结果缓存（Ma 记忆体）。 */
const autofsProbeMemo = markTaggedValue<{ value: boolean | undefined }>({ value: undefined }, (memo) => {
  memo.value = undefined;
});

/**
 * cUe（@69524-69544）：/home autofs 检测。
 * 读 /etc/auto_master：逐行去注释、按空白切分，字段 >= 2 且首字段小写为 "/home" 即命中
 * （读文件失败仅吞 ENOENT，其余上抛）；或 /home 与 /Users 不同设备（/home 缺失视为命中）。
 * 任一异常 → true。仅默认探测（probe === BIe）走 uq 缓存。
 */
export function homeAutofsDetected(probe: AutofsProbe = defaultAutofsProbe): boolean {
  const isDefaultProbe = probe === defaultAutofsProbe;
  if (isDefaultProbe && autofsProbeMemo.value !== undefined) return autofsProbeMemo.value;
  let result: boolean;
  try {
    let hasHomeEntry = false;
    try {
      hasHomeEntry = probe
        .readAutoMaster()
        .split(
          `
`,
        )
        .some((line) => {
          const fields = line.replace(/#.*$/, "").trim().split(/\s+/);
          return fields.length >= 2 && fields[0]!.toLowerCase() === "/home";
        });
    } catch (error) {
      if (!isEnoentError(error)) throw error;
    }
    result = hasHomeEntry || probe.homeIsOwnMount();
  } catch {
    return true;
  }
  if (isDefaultProbe) autofsProbeMemo.value = result;
  return result;
}

/** BIe（@69545-69551）：默认 autofs 探测实现。 */
export const defaultAutofsProbe: AutofsProbe = {
  readAutoMaster: () => fs.readFileSync("/etc/auto_master", "utf8"),
  homeIsOwnMount: () => {
    let homeStat: fs.Stats;
    try {
      homeStat = fs.statSync("/home");
    } catch (error) {
      if (isEnoentError(error)) return true;
      throw error;
    }
    return homeStat.dev !== fs.statSync("/Users").dev;
  },
};

export interface AutofsProbe {
  readAutoMaster(): string;
  homeIsOwnMount(): boolean;
}

/** Q7t（@69552）：c8 段扫描深度上限。 */
const FIRMLINK_SCAN_DEPTH = 6;

/**
 * c8（@69553-69577）：按段栈提取 firmlink 信任前缀。
 * complete：`/network/<server>/<share>`（3 段）与 darwin autofs 下的 `/home/<user>`；
 * partial：`/network/`、`/network/<server>/`。darwin 平台先经 gUe 剥离
 * /System/Volumes/Data firmlink 前缀再分段。
 */
function firmlinkPrefixesOf(
  path: string,
  platform: NodeJS.Platform,
  homeAutofs: boolean,
): { complete: string[]; partial: string[] } {
  const complete: string[] = [];
  const partial: string[] = [];
  if (!path.startsWith("/")) return { complete, partial };
  const stack: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      stack.pop();
      continue;
    }
    stack.push(segment);
    if (stack.length > FIRMLINK_SCAN_DEPTH) continue;
    const joined = "/" + stack.join("/");
    const parts = (platform === "darwin" ? stripDataFirmlinkPrefix(joined) : joined)
      .split("/")
      .filter((part) => part !== "");
    const first = parts[0]?.toLowerCase();
    if (first === "network") {
      if (parts.length === 1) partial.push("/network/");
      else if (parts.length === 2) partial.push(`/network/${lowercaseAscii(parts[1]!)}/`);
      else if (parts.length === 3) complete.push(`/network/${lowercaseAscii(parts[1]!)}/${lowercaseAscii(parts[2]!)}`);
    } else if (homeAutofs && first === "home" && parts.length === 2) {
      complete.push(`/home/${parts[1]}`);
    }
  }
  return { complete, partial };
}

/* ------------------------------------------------------------------ */
/* gp / eYt / mE / 缓存 / a7 / zS / S_ / pUe（@69578-69660）网络路径判定    */
/* ------------------------------------------------------------------ */

/** gp（@69578-69581）：非 win32 平台且路径含 network 前缀。 */
export function isNetworkPathPosix(path: string): boolean {
  if (process.platform === "win32") return false;
  return hasNetworkPrefix(path);
}

/** eYt（@69582-69584）：敏感路径（UNC / 网络 / darwin 网络卷 / 魔法卷）任一命中。 */
export function isSensitivePath(path: string): boolean {
  return isUncLikePath(path) || isNetworkPathPosix(path) || isDarwinNetworkVolume(path) || isMacOsMagicVolumePath(path);
}

/** mE（@69585-69587）：路径含 network/<server> 前缀。 */
export function hasNetworkPrefix(path: string): boolean {
  return networkPrefixOfCached(path) !== null;
}

/** uUe / dUe（@69588-69589）：缓存上限 1024；超过 4096 字符的路径绕过缓存。 */
const PATH_CACHE_MAX = 1024;
const PATH_CACHE_LENGTH_BYPASS = 4096;
const networkPrefixCache = new Map<string, string | null>();
const networkVolumeCache = new Map<string, boolean>();

/** a7（@69592-69601）：带缓存（1024 条、4096 长度旁路）的 network/<server> 前缀提取。 */
export function networkPrefixOfCached(path: string): string | null {
  if (!path.startsWith("/")) return null;
  if (path.length > PATH_CACHE_LENGTH_BYPASS) return networkPrefixOf(path);
  let cached = networkPrefixCache.get(path);
  if (cached === undefined) {
    cached = networkPrefixOf(path);
    if (networkPrefixCache.size >= PATH_CACHE_MAX) networkPrefixCache.clear();
    networkPrefixCache.set(path, cached);
  }
  return cached;
}

/** HIe（@69602-69614）：段栈消解后命中 `net`/`network/servers` 形态时返回 "/" + 栈连接。 */
function networkPrefixOf(path: string): string | null {
  const stack: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      stack.pop();
      continue;
    }
    stack.push(segment);
    if (isNetworkPathStack(stack)) return "/" + stack.join("/");
  }
  return null;
}

/** zS（@69615-69627）：路径消解后恰为单一 `net` 段。 */
export function isNetRootPath(path: string): boolean {
  if (!path.startsWith("/")) return false;
  const stack: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      stack.pop();
      continue;
    }
    stack.push(segment);
  }
  return stack.length === 1 && stack[0]!.toLowerCase() === "net";
}

/** S_（@69628-69640）：带缓存的首段 network 判定。 */
export function isNetworkVolumeCached(path: string): boolean {
  if (!path.startsWith("/")) return false;
  if (path.length > PATH_CACHE_LENGTH_BYPASS) return isNetworkVolume(path);
  let cached = networkVolumeCache.get(path);
  if (cached === undefined) {
    cached = isNetworkVolume(path);
    if (networkVolumeCache.size >= PATH_CACHE_MAX) networkVolumeCache.clear();
    networkVolumeCache.set(path, cached);
  }
  return cached;
}

/** jIe（@69641-69652）：段栈消解后首段（不分大小写）为 network。 */
function isNetworkVolume(path: string): boolean {
  const stack: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      stack.pop();
      continue;
    }
    stack.push(segment);
    if (stack.length === 1 && stack[0]!.toLowerCase() === "network") return true;
  }
  return false;
}

/** pUe（@69653-69656）：darwin 限定的网络卷判定。 */
export function isDarwinNetworkVolume(path: string): boolean {
  if (process.platform !== "darwin") return false;
  return isNetworkVolumeCached(path);
}

/* ------------------------------------------------------------------ */
/* tYt / nYt / u8 / rYt / c_ / l7 / c7 / oYt / zIe（@69657-69710）        */
/* ------------------------------------------------------------------ */

/**
 * tYt（@69657-69670）：darwin 路径是否需要 firmlink 信任审查。
 * 网络卷 / 魔法卷 → true；非绝对路径 → false；partial 前缀非空 → true；
 * complete 含 /network/ 前缀 → true；/home/<user> 与本机归属不同 → true。
 */
function requiresDarwinFirmlinkTrust(
  path: string,
  platform: NodeJS.Platform = process.platform,
  homeAutofs: boolean = platform === "darwin" && (process.platform !== "darwin" || homeAutofsDetected()),
): boolean {
  if (platform !== "darwin") return false;
  if (isNetworkVolumeCached(path) || isMacOsMagicVolumePath(path)) return true;
  if (!path.startsWith("/")) return false;
  const { complete, partial } = firmlinkPrefixesOf(path, platform, homeAutofs);
  if (partial.length > 0) return true;
  if (complete.some((entry) => entry.startsWith("/network/"))) return true;
  const homeEntries = complete.filter((entry) => entry.startsWith("/home/"));
  if (homeEntries.length > 0) {
    const ownHome = homeAutofsUserDir();
    if (homeEntries.some((entry) => entry !== ownHome)) return true;
  }
  return false;
}

/** nYt（@69671-69680）：homedir 经 gUe 剥离后匹配 /home/<user>；失败 → null。 */
function homeAutofsUserDir(): string | null {
  let home: string;
  try {
    home = nodeOs.homedir();
  } catch {
    return null;
  }
  const match = /^\/home\/([^/]+)/.exec(stripDataFirmlinkPrefix(home));
  return match ? `/home/${match[1]}` : null;
}

/** u8（@69681-69683）：敏感 OS 路径（rYt 任一形态或网络卷）。 */
export function isSensitiveOsPath(path: string): boolean {
  return isSensitiveOsPathKind(path) || isNetworkVolumeCached(path);
}

/** rYt（@69684-69686）：敏感路径形态判定（非 WSL UNC/网络前缀/net 根/设备路径/设备/NT 对象/魔法卷）。 */
function isSensitiveOsPathKind(path: string): boolean {
  return isPlainUncPath(path) || hasNetworkPrefix(path) || isNetRootPath(path) || isDevicePathPrefix(path) ||
    isWinDevicePath(path) || isNtObjectManagerPath(path) || isMacOsMagicVolumePath(path);
}

/** c_（@69687-69690）：WSL UNC 路径（\\\\wsl$\\ / \\\\wsl.localhost\\，目标非全点/空格）。 */
export function isWslUncPath(path: string): boolean {
  const match = /^[\\/]{2}wsl(?:\$|\.localhost)[\\/]([^\\/]*)/i.exec(path);
  return match !== null && !/^\.{0,2}[. ]*$/.test(match[1] ?? "");
}

/** l7（@69691-69693）：UNC 且非 WSL。 */
export function isPlainUncPath(path: string): boolean {
  return isUncLikePath(path) && !isWslUncPath(path);
}

/** c7（@69694-69699）：win32 设备路径归一化（\\\\?\\UNC\\share → \\\\share；\\\\?\\X: → X:）。 */
export function normalizeWinDevicePath(path: string): string {
  if (path.startsWith("\\\\?\\UNC\\")) return "\\\\" + path.slice(8);
  if (path.startsWith("\\\\?\\") && path.length >= 7 && path[5] === ":") return path.slice(4);
  return path;
}

/** oYt（@69700-69708）：windows 卷路径敏感性（volume{GUID} / 设备路径 / 非 WSL UNC）。 */
export function isWindowsVolumePathSensitive(path: string): boolean {
  if (/^\\\\\?\\volume\{/i.test(path)) return hasForwardSlashOrDotTail(path);
  if (isWinDevicePath(path)) return true;
  const normalized = normalizeWinDevicePath(path);
  if (normalized !== path && hasForwardSlashOrDotTail(normalized)) return true;
  return isUncLikePath(normalized) && !isWslUncPath(normalized);
}

/** zIe（@69709-69711）：含 "/" 或收尾点空格段。 */
function hasForwardSlashOrDotTail(path: string): boolean {
  return hasTrailingDotSpaceSegment(path) || path.includes("/");
}

/* ------------------------------------------------------------------ */
/* 重试 / realpath / windowsapps 别名（@69712-69794）                     */
/* ------------------------------------------------------------------ */

/** iYt（@69712）：win32 可重试 fs 错误码。 */
const WIN_RETRY_ERROR_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
/** fUe / mUe / iQr（@69713-69715）：重试 4 次、间隔 50ms、总预算 150ms。 */
const WIN_RETRY_ATTEMPTS = 4;
const WIN_RETRY_DELAY_MS = 50;
const WIN_RETRY_TOTAL_BUDGET_MS = WIN_RETRY_DELAY_MS * (WIN_RETRY_ATTEMPTS - 1);
let winRetryWaitBuffer: Int32Array | undefined;

/** d8（@69720-69722）：realpathSync.native + 设备路径归一化；失败 → null。 */
export function realpathNativeOrNull(path: string): string | null {
  return realpathNativeAttempt(path).real ?? null;
}

/**
 * hUe（@69723-69733）：e 的所在目录相对 t 的信任判定 —— 词法包含/venv/windowsapps
 * 别名命中即 true；t realpath 失败 → false；e 父目录 realpath 失败 → true；
 * 否则按 canonical realpath 对比。
 */
export function isInsideVettedWindowsDir(path: string, trustedDir: string): boolean {
  const trusted = nodePath.resolve(trustedDir).toLowerCase();
  const parent = nodePath.dirname(nodePath.resolve(path)).toLowerCase();
  if (parent === trusted || isInsideVenvDir(parent, trusted) || isInsideWindowsAppsAlias(parent, trusted, "lexical"))
    return true;
  const trustedReal = realpathNativeOrNull(trustedDir)?.toLowerCase();
  if (trustedReal == null) return false;
  const parentReal = realpathNativeOrNull(nodePath.dirname(nodePath.resolve(path)))?.toLowerCase();
  if (parentReal == null) return true;
  return parentReal === trustedReal || isInsideVenvDir(parentReal, trustedReal) ||
    isInsideWindowsAppsAlias(parentReal, trustedReal, "canonical");
}

/** sYt（@69734-69745）：venv 类目录名集合（逐字 10 项）。 */
const VENV_DIR_NAMES = new Set([
  "node_modules",
  ".venv",
  "venv",
  "env",
  ".env",
  "virtualenv",
  ".tox",
  ".nox",
  ".direnv",
  "__pypackages__",
]);

/** WIe（@69746-69749）：e 在 t 之下且路径段命中 venv 目录名。 */
function isInsideVenvDir(path: string, root: string): boolean {
  if (!path.startsWith(stripTrailingSep(root) + nodePath.sep)) return false;
  return path.split(nodePath.sep).some((segment) => VENV_DIR_NAMES.has(segment));
}

/** VN（@69750-69752）：去掉结尾路径分隔符。 */
function stripTrailingSep(path: string): string {
  return path.endsWith(nodePath.sep) ? path.slice(0, -1) : path;
}

/** dq（@69753-69754）：canonical 模式的 windowsapps 别名目录缓存（按 homedir\0LOCALAPPDATA 键）。 */
let windowsAppsAliasCache: { key: string; aliasDirs: string[] } | undefined;

/**
 * KIe（@69755-69764）：windowsapps 别名目录命中判定。
 * lexical：直接对 resolve 的小写候选判定；canonical：候选目录先做 realpath（失败保持
 * resolve 小写，且本次不写缓存），成功则缓存。
 */
function isInsideWindowsAppsAlias(path: string, root: string, mode: "lexical" | "canonical"): boolean {
  const home = nodeOs.homedir();
  const localAppData = (process.env.LOCALAPPDATA ?? "").trim();
  if (mode === "lexical")
    return underAnyDir(
      windowsAppsAliasDirs(home, localAppData, (dir) => nodePath.resolve(dir).toLowerCase()),
      path,
      root,
    );
  const cacheKey = home + "\x00" + localAppData;
  if (windowsAppsAliasCache?.key === cacheKey) return underAnyDir(windowsAppsAliasCache.aliasDirs, path, root);
  let allResolved = true;
  const aliasDirs = windowsAppsAliasDirs(home, localAppData, (dir) => {
    if (!isAbsoluteLikePath(dir)) return nodePath.resolve(dir).toLowerCase();
    const real = realpathNativeOrNull(dir)?.toLowerCase();
    if (real == null) {
      allResolved = false;
      return nodePath.resolve(dir).toLowerCase();
    }
    return real;
  });
  if (allResolved) windowsAppsAliasCache = { key: cacheKey, aliasDirs };
  return underAnyDir(aliasDirs, path, root);
}

/**
 * qIe（@69765-69772）：候选 windowsapps 目录列表。
 * homedir → <home>/AppData/Local/Microsoft/WindowsApps；LOCALAPPDATA → <lad>/Microsoft/WindowsApps
 * （去重）。
 */
function windowsAppsAliasDirs(home: string, localAppData: string, normalize: (dir: string) => string): string[] {
  const dirs: string[] = [];
  if (home) dirs.push(stripTrailingSep(normalize(home)) + nodePath.sep + ["appdata", "local", "microsoft", "windowsapps"].join(nodePath.sep));
  if (localAppData) {
    const candidate = stripTrailingSep(normalize(localAppData)) + nodePath.sep + ["microsoft", "windowsapps"].join(nodePath.sep);
    if (!dirs.includes(candidate)) dirs.push(candidate);
  }
  return dirs;
}

/** aYt（@69773-69775）：绝对路径形态（win32 盘符 / POSIX 根，且排除 UNC 形态）。 */
function isAbsoluteLikePath(path: string): boolean {
  return process.platform === "win32" ? /^[A-Za-z]:[\\/](?![\\/])/.test(path) : path.startsWith("/") && !isUncLikePath(path);
}

/** pq（@69776-69784）：root 之下存在候选目录且 path 位于该候选目录之下。 */
function underAnyDir(candidates: string[], path: string, root: string): boolean {
  const rootNormalized = stripTrailingSep(root);
  for (const candidate of candidates) {
    if (!(candidate === rootNormalized || candidate.startsWith(rootNormalized + nodePath.sep))) continue;
    if (path === candidate || path.startsWith(candidate + nodePath.sep)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* lYt / gUe / EA（@69785-69810）/System/Volumes/Data firmlink            */
/* ------------------------------------------------------------------ */

/** lYt（@69785-69801）：/System/Volumes/Data 下的 firmlink 目标目录表（逐字 16 项）。 */
const FIRMLINK_DATA_DIRS = [
  "usr/local",
  "usr/libexec/cups",
  "usr/share/snmp",
  "AppleInternal",
  "Applications",
  "Library",
  "Users",
  "Volumes",
  "cores",
  "home",
  "media",
  "mnt",
  "opt",
  "pkg",
  "private",
  "sw",
];

/**
 * gUe（@69802-69813）：剥离 /System/Volumes/Data firmlink 前缀。
 * 路径至少 5 段且 [1]=system、[2]=volumes、[3]=data（大小写折叠）时，若剩余段以
 * FIRMLINK_DATA_DIRS 中某表项开头，返回 "/" + 剩余段连接；否则原样返回。
 */
function stripDataFirmlinkPrefix(path: string): string {
  const parts = path.split("/");
  if (
    parts.length < 5 ||
    parts[0] !== "" ||
    caseSegment(parts[1] ?? "") !== "system" ||
    caseSegment(parts[2] ?? "") !== "volumes" ||
    caseSegment(parts[3] ?? "") !== "data"
  )
    return path;
  const rest = parts.slice(4);
  for (const dir of FIRMLINK_DATA_DIRS) {
    const dirParts = dir.split("/");
    if (rest.length < dirParts.length) continue;
    if (dirParts.every((part, index) => caseSegment(rest[index] ?? "") === caseSegment(part))) return "/" + rest.join("/");
  }
  return path;
}

/** EA（@69814-69816）：段大小写折叠（toUpperCase().toLowerCase()）。 */
function caseSegment(segment: string): string {
  return segment.toUpperCase().toLowerCase();
}

/* ------------------------------------------------------------------ */
/* cYt / _Ue / uYt / dYt / pYt / e1 / VIe / fYt（@69817-69861）           */
/* ------------------------------------------------------------------ */

/** cYt（@69817-69819）：realpathSync.native 尝试结果 { real, code }。 */
function realpathNativeAttempt(path: string): { real?: string; code?: string } {
  const attempt = attemptWithWinRetry(() => normalizeWinDevicePath(fs.realpathSync.native(path)));
  return { real: attempt.value, code: attempt.code };
}

/** _Ue（@69820-69822）：unknown 错误的 string code 提取。 */
function errCodeOfUnknown(error: unknown): string | undefined {
  return error != null && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string"
    ? (error as { code: string }).code
    : undefined;
}

/** uYt（@69823-69829）：捕获式执行 —— 成功 { value }，失败 { code }。 */
function attemptWithWinRetry<T>(fn: () => T): { value?: T; code?: string } {
  try {
    return { value: tryDirect(fn) };
  } catch (error) {
    return { code: errCodeOfUnknown(error) };
  }
}

/** dYt（@69830-69832）：单次直接尝试。 */
function tryDirect<T>(fn: () => T): T {
  return retryWinFs(fn, () => true);
}

/**
 * pYt（@69833-69845）：win32 可重试 fs 操作循环 —— EPERM/EBUSY/EACCES 时经
 * Atomics.wait(SharedArrayBuffer) 睡 50ms 后重试，至多 WIN_RETRY_ATTEMPTS-1 次；
 * shouldRetry() 为假时立即上抛。非 win32 / 无码错误直接上抛。
 */
function retryWinFs<T>(fn: () => T, shouldRetry: () => boolean): T {
  for (let attempt = 0; ; attempt++)
    try {
      return fn();
    } catch (error) {
      const code = errCodeOfUnknown(error);
      if (
        code === undefined ||
        process.platform !== "win32" ||
        !WIN_RETRY_ERROR_CODES.has(code) ||
        attempt >= WIN_RETRY_ATTEMPTS - 1 ||
        !shouldRetry()
      )
        throw error;
      winRetryWaitBuffer ??= new Int32Array(new SharedArrayBuffer(4));
      Atomics.wait(winRetryWaitBuffer, 0, 0, WIN_RETRY_DELAY_MS);
    }
}

/** VIe（@69852）：win32 设备路径正则（前缀 \\??\\ 或 //??/）。 */
const WIN_DEVICE_PATH_RE = /^[\\/]\?\?[\\/]/;

/** e1（@69850-69852）：win32 设备路径判定（含 "??"/ 时按 win32 归一化再匹配）。 */
export function isWinDevicePath(path: string): boolean {
  return WIN_DEVICE_PATH_RE.test(path) || (path.includes("??") && WIN_DEVICE_PATH_RE.test(win32Normalize(path)));
}

/** fYt（@69853-69855）：path.win32.normalize（模块缺失时原样返回）。 */
function win32Normalize(path: string): string {
  return nodePath.win32 ? nodePath.win32.normalize(path) : path;
}

/* ------------------------------------------------------------------ */
/* yUe / hYt / bUe / fq（@69863-69989）权限提示队列与权限 stash            */
/* ------------------------------------------------------------------ */

/** mYt（@69862）：submit 缓冲上限。 */
const PERMISSION_PROMPT_QUEUE_CAP = 16;

/** 权限提示载荷（bundle 中类型已擦除，unknown 透传）。 */
export type PermissionPromptPayload = unknown;

/**
 * yUe（@69863-69896）：权限提示队列。
 * - pending：当前展示中的提示（offer/dismiss）；
 * - submitted：submit 缓冲（上限 16，FIFO 淘汰），takeSubmitted 一次性取走；
 * - shownThisSession：展示过一次后本会话内不再接收 offer/submit；
 * - subscribe/getSnapshot/subscribeSubmitted：外部订阅面。
 */
export class PermissionPromptQueue {
  pending: PermissionPromptPayload | null = null;
  shownThisSession = false;
  changed: CliSignalHub = createSignalHub();
  submitted: PermissionPromptPayload[] = [];
  submittedChanged: CliSignalHub = createSignalHub();

  readonly subscribe: ((listener: (...args: unknown[]) => void) => () => void) = this.changed.subscribe;
  readonly getSnapshot: () => PermissionPromptPayload | null = () => this.pending;
  readonly subscribeSubmitted: ((listener: (...args: unknown[]) => void) => () => void) = this.submittedChanged.subscribe;

  submit(payload: PermissionPromptPayload): void {
    if (this.shownThisSession) return;
    if (this.submitted.length >= PERMISSION_PROMPT_QUEUE_CAP) this.submitted.shift();
    this.submitted.push(payload);
    this.submittedChanged.emit();
  }

  takeSubmitted(): PermissionPromptPayload[] {
    const taken = this.submitted;
    this.submitted = [];
    return taken;
  }

  offer(payload: PermissionPromptPayload): void {
    if (this.shownThisSession) return;
    this.pending = payload;
    this.changed.emit();
  }

  dismiss(): void {
    if (this.pending !== null) {
      this.pending = null;
      this.changed.emit();
    }
  }

  markShown(): void {
    this.shownThisSession = true;
  }
}

/** hYt（@69897）：consume 命中"已驱逐/毒化"记录时的哨兵返回值。 */
export const PERMISSION_STASH_EVICTED = Symbol("permission-stash-evicted");

export type PermissionStashLane = "read" | "write";

/** 文件身份（stashIdentity 的 dev/ino 对拍载荷）。 */
export interface StashedFileIdentity {
  dev: number;
  ino: number;
}

/** bUe（@69897-69989）：权限 stash —— read/write 双 lane 规则表 + 驱逐毒化 + 文件身份表。 */
export class PermissionStash {
  readonly entriesCap: number;
  readonly evictedKeysCap: number;
  lanes: { write: Map<string, string[]>; read: Map<string, string[]> } = { write: new Map(), read: new Map() };
  evicted: { write: Set<string>; read: Set<string> } = { write: new Set(), read: new Set() };
  poisoned: { write: boolean; read: boolean } = { write: false, read: false };
  identities = new Map<string, Map<string, StashedFileIdentity | null>>();
  identitiesEvicted = new Set<string>();
  identitiesPoisoned = false;

  constructor(entriesCap = 256, evictedKeysCap = 1048576) {
    this.entriesCap = entriesCap;
    this.evictedKeysCap = evictedKeysCap;
  }

  /**
   * stash：写入 (file, key) → 规则列表。
   * - 已驱逐键直接忽略；已存在条目与新列表求交集（保序过滤）；
   * - 满容量时 FIFO 驱逐最旧键入 evicted 集（evicted 超 evictedKeysCap → lane 毒化并
   *   丢弃 evicted 中最旧键）。
   */
  stash(file: string | undefined, key: string, rules: string[], lane: PermissionStashLane = "write"): void {
    if (file === undefined) return;
    const laneMap = this.lanes[lane];
    const evictedKeys = this.evicted[lane];
    const compositeKey = stashKey(file, key);
    if (evictedKeys.has(compositeKey)) return;
    const existing = laneMap.get(compositeKey);
    if (existing !== undefined) {
      const allowed = new Set(rules);
      laneMap.set(
        compositeKey,
        existing.filter((rule) => allowed.has(rule)),
      );
      return;
    }
    if (laneMap.size >= this.entriesCap) {
      const oldest = laneMap.keys().next().value;
      if (oldest !== undefined) {
        laneMap.delete(oldest);
        evictedKeys.add(oldest);
        if (evictedKeys.size > this.evictedKeysCap) {
          this.poisoned[lane] = true;
          const evictedOldest = evictedKeys.values().next().value;
          if (evictedOldest !== undefined) evictedKeys.delete(evictedOldest);
        }
      }
    }
    laneMap.set(compositeKey, rules);
  }

  /** holds：键是否仍在 lane 表中（file 为 undefined 时恒 false）。 */
  holds(file: string | undefined, key: string, lane: PermissionStashLane = "write"): boolean {
    return file !== undefined && this.lanes[lane].has(stashKey(file, key));
  }

  /**
   * stashIdentity：记录 (file, identityKey) → { dev, ino } | null。
   * 已有非空记录与新身份 dev/ino 不一致 → 置 null（毒化该键）；file 已被驱逐/表已毒化
   * 时新记录直接置 null；identities 满容量时 FIFO 驱逐最旧 file（超上限 → identitiesPoisoned）。
   */
  stashIdentity(file: string | undefined, identityKey: string, identity: StashedFileIdentity | null): void {
    if (file === undefined) return;
    const perFile = this.identities.get(file);
    const existing = perFile?.get(identityKey);
    if (perFile !== undefined && existing !== undefined) {
      if (existing === null || identity === null || existing.dev !== identity.dev || existing.ino !== identity.ino)
        perFile.set(identityKey, null);
      return;
    }
    const evictedBefore = this.identitiesEvicted.has(file) || this.identitiesPoisoned;
    if (perFile === undefined) {
      if (!evictedBefore && this.identities.size >= this.entriesCap) {
        const oldest = this.identities.keys().next().value;
        if (oldest !== undefined) {
          this.identities.delete(oldest);
          this.identitiesEvicted.add(oldest);
          if (this.identitiesEvicted.size > this.evictedKeysCap) {
            this.identitiesPoisoned = true;
            const evictedOldest = this.identitiesEvicted.values().next().value;
            if (evictedOldest !== undefined) this.identitiesEvicted.delete(evictedOldest);
          }
        }
      }
      this.identities.set(file, new Map());
    }
    this.identities.get(file)!.set(identityKey, evictedBefore ? null : identity);
  }

  /** takeIdentity：取走并删除 (file, identityKey) 的身份记录；file 表空时整表删除。 */
  takeIdentity(file: string | undefined, identityKey: string): StashedFileIdentity | null | undefined {
    if (file === undefined) return;
    const perFile = this.identities.get(file);
    const identity = perFile?.get(identityKey);
    if (perFile?.delete(identityKey) && perFile.size === 0) this.identities.delete(file);
    return identity;
  }

  /**
   * consume：取走 (file, key) 的规则并前缀清扫该 file 的全部键（`${file}\x00` 前缀）。
   * read lane 同时清空该 file 的身份记录。键缺失但命中"已驱逐或毒化"时返回
   * PERMISSION_STASH_EVICTED 哨兵。
   */
  consume(file: string | undefined, key: string, lane: PermissionStashLane = "write"): string[] | typeof PERMISSION_STASH_EVICTED | undefined {
    if (file === undefined) return;
    const laneMap = this.lanes[lane];
    const compositeKey = stashKey(file, key);
    const rules = laneMap.get(compositeKey);
    const evictedHit = rules === undefined && (this.evicted[lane].delete(compositeKey) || this.poisoned[lane]);
    const filePrefix = `${file}\x00`;
    for (const existingKey of laneMap.keys()) if (existingKey.startsWith(filePrefix)) laneMap.delete(existingKey);
    if (lane === "read") {
      this.identities.delete(file);
      this.identitiesEvicted.delete(file);
    }
    if (evictedHit) return PERMISSION_STASH_EVICTED;
    return rules;
  }
}

/** fq（@69987-69989）：stash 组合键。 */
function stashKey(file: string, key: string): string {
  return `${file}\x00${key}`;
}
