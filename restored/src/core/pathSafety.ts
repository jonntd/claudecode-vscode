/**
 * 路径安全库（原始模块 `Ln`）：判定路径是否落入"不可信/不可读"的特殊位置。
 *
 * 来源：vendor/bundle.pretty.js 322-826。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Ur    → （模块 init：仅调用 sw()，即时钟模块；对应 src/core/clock.ts 的加载副作用，此处无需代码）
 *   cy    → isWindowsReservedDeviceName
 *   q0    → noopPathSafetyInit（空函数，模块占位）
 *   pr    → normalizeNfcOnDarwin
 *   xi    → isUncOrDevicePrefixedPath（以 `//`、`\\` 或 `\\??\` 开头）
 *   Ed    → containsParentSegment
 *   lw    → extractUncHost
 *   vo    → hasTrailingDotOrSpaceSegment（win32 语义：段为 `.`/`..` 后跟任意个 `[. ]`）
 *   Ant   → hasDotOrDotDotSegmentForPlatform
 *   n2    → hasDotOrDotDotSegment
 *   J0    → isWin32DeviceNamespacePath（`\\?\` / `//?/` 前缀）
 *   dy    → isMacOsHiddenMountPath（/.vol、/.file、/.nofollow、/.resolve）
 *   Tnt   → isWindowsGlobalDevicePath（GLOBAL??、GLOBALROOT、DosDevices、Device）
 *   uy    → isUncPathUnsafeAgainst（UNC 前缀词法安全判定）
 *   r2    → segmentsFormNfsMountPrefix（["net"] 或 ["network","servers"]）
 *   Sh    → findNfsMountPrefix（返回小写的 NFS 挂载前缀段）
 *   Z0    → lowercaseAscii
 *   YB    → normalizeSegmentForCompare（去双向/不可见字符 + 大小写折叠）
 *   Kp    → isUnsafePath（双路径相对安全性判定）
 *   so    → isUnsafePathResolved（相对 cwd 解析后的安全性判定）
 *   Jre   → isNfsPathUnsafeAgainstCwd（darwin NFS 前缀比对）
 *   Qre   → detectHomeAutofsMount（读 /etc/auto_master + statSync(/home)）
 *   e2    → extractNfsMountPrefixes（complete/partial 两级前缀）
 *   Io    → isNfsMountPath
 *   eoe   → isPossibleNfsMountPath（宽松版，允许部分前缀）
 *   py    → hasNfsMountRoot
 *   cw    → getNfsMountRootCached
 *   Gre   → computeNfsMountRoot
 *   qp    → isExactNetRootPath（整路径恰为 /net）
 *   pa    → isNetworkMountPathCached
 *   Wre   → computeIsNetworkMountPath
 *   o2    → isDarwinNfsMountPath
 *   Rnt   → getHomeMountPrefix（由 os.homedir() 推导 /home/<user>）
 *   uw    → isDeviceOrNetworkMountPath
 *   i2    → isSpecialDevicePath
 *   fa    → isWslUncPath
 *   Yc    → isNonWslUncPath
 *   s2    → stripWin32ExtendedPrefix（\\?\UNC\x → \\x；\\?\C:\x → C:\x）
 *   a2    → isWin32UnsafePath
 *   Kre   → isVolumePathOrHasForwardSlash
 *   Eh    → realpathOrNull
 *   fy    → isInsideWindowsAliasDir（exe 父目录是否落入 dir 的 WindowsApps 别名树）
 *   Vre   → isUnderAliasDirWithEnvSegment
 *   X0    → stripTrailingSeparator
 *   Yre   → isInsideWindowsAppsDir（lexical/canonical 两种模式）
 *   Zre   → computeWindowsAppsDirs
 *   l2    → isAbsoluteLocalPath
 *   JB    → matchesAliasDirPrefix
 *   c2    → stripMacOsDataVolumePrefix（/System/Volumes/Data/<允许前缀>/… → /<允许前缀>/…）
 *   aw    → caseFoldSegment（toUpperCase().toLowerCase()）
 *   u2    → isWslPathOnWindows
 *   Q0    → realpathWithCode
 *   ioe   → getErrorCodeFromUnknown
 *   Dnt   → tryRealpath
 *   soe   → realpathRetry（win32 EPERM/EBUSY/EACCES 重试入口）
 *   Lnt   → retryWithWin32Backoff
 *   Nnt   → hasTrailingDotSpaceOrColon
 *   Mnt   → stripDeviceNamespacePrefix
 *   eR    → isQuestionMarkDevicePath（`/\??\/` 或含 `??` 规范化后命中）
 *   Unt   → normalizeViaWin32Semantics
 *   Vc    → nodeFs（require("fs")，上方 `import fs`）
 *   t2    → nodeOs（require("os")，上方 `import os`）
 *   hr    → nodePath（require("path")，上方 `import path`）
 *   QB    → 与 hr 同为 path 模块（L(require("path"),1) 的 ESM 互操作命名空间；
 *             仅用到 .win32，干净实现中合并进同一个 `import path`）
 *   ZB    → homeAutofsMemo（Ds 包装的记忆化容器；Ds 在产物中为恒等函数）
 *   zre   → defaultPathSafetyFs（fs 适配器：readAutoMaster / homeIsOwnMount）
 *   V0    → nfsMountRootCache
 *   Y0    → networkMountCache
 *   Ont   → realpathRetryableCodes
 *   kyr   → realpathRetryTotalBudgetMs（产物中已计算但未使用，保留以对应声明）
 *   qre   → retryWaitBuffer（SharedArrayBuffer，Atomics.wait 睡眠用）
 *   Pnt   → dependencyDirNames（node_modules/.venv/…，别名目录内不许出现）
 *   XB    → windowsAppsDirsMemo（canonical 模式缓存 { key, aliasDirs }）
 *   Int   → macOsDataVolumePrefixes（16 条允许前缀）
 *   Xre   → questionMarkDevicePrefixRegex
 *   knt/toe/noe/roe/ooe → MAX_PREFIX_DEPTH/CACHE_MAX_SIZE/CACHE_BYPASS_LENGTH/
 *                         REALPATH_MAX_ATTEMPTS/REALPATH_RETRY_DELAY_MS
 *
 * 模块 init（770-826 `var Ln = M(() => { ow(); Wp(); Fe(); Ur(); q0(); … })`）接线：
 *   ow → cwd 模块（见 src/core/cwdResolution.ts 加载副作用）；Wp → 空操作；
 *   Fe → TelemetrySafeError 模块（src/core/telemetrySafeError.ts）；Ur → 时钟模块 init
 *   （src/core/clock.ts）；q0 → 本文件 noopPathSafetyInit。均为加载顺序声明，无需运行时代码。
 *
 * 注入点（跨批次符号，本文件本地最小实现 + TODO(接线)）：
 *   We  → isEnoentError（bundle 136 行，错误工具批次所有物）
 *   Ds  → 恒等函数（bundle 238 行；开发构建中为响应式 memo 容器）
 *   L   → __toESM 互操作助手（bundle 顶部工具带）
 */

import fs from "fs";
import os from "os";
import path from "path";

// ---------------------------------------------------------------------------
// 常量（bundle 752-769 行声明区 + 770-826 init 赋值）
// ---------------------------------------------------------------------------

/** knt：extractNfsMountPrefixes 段遍历的最大深度（超出即跳过）。 */
const MAX_PREFIX_DEPTH = 6;
/** toe：NFS/network 挂载根缓存的容量；超出后整表清空（非 LRU）。 */
const CACHE_MAX_SIZE = 1024;
/** noe：路径超过该长度时绕过缓存直接计算。 */
const CACHE_BYPASS_LENGTH = 4096;
/** roe：win32 realpath 最大尝试次数（含首次）。 */
const REALPATH_MAX_ATTEMPTS = 4;
/** ooe：win32 realpath 重试间隔（毫秒），经 Atomics.wait 睡眠。 */
const REALPATH_RETRY_DELAY_MS = 50;
/** kyr：重试总预算（毫秒）。产物中计算并保留，但未被引用。 */
const REALPATH_RETRY_TOTAL_BUDGET_MS = REALPATH_RETRY_DELAY_MS * (REALPATH_MAX_ATTEMPTS - 1);
void REALPATH_RETRY_TOTAL_BUDGET_MS;

/** Ont：win32 realpath 会瞬时失败、值得重试的 errno 集合。 */
const realpathRetryableCodes = new Set<string>(["EPERM", "EBUSY", "EACCES"]);

/** Pnt：WindowsApps 别名目录内视为"依赖安装目录"的段名（含 Python 虚拟环境惯例）。 */
const dependencyDirNames = new Set<string>([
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

/**
 * Int：macOS 数据卷前缀白名单。/System/Volumes/Data/<prefix>/… 仅当 <prefix>
 * 命中此表时才被 stripMacOsDataVolumePrefix 折叠为 /<prefix>/…。
 */
const macOsDataVolumePrefixes: string[] = [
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

/** Xre：`/\??\/`（或 `\\??\\`）设备命名空间前缀。 */
const questionMarkDevicePrefixRegex = /^[\\/]\?\?[\\/]/;

/** qre：Atomics.wait 睡眠用的共享 4 字节缓冲（首次重试时惰性创建）。 */
let retryWaitBuffer: Int32Array | undefined;

// ---------------------------------------------------------------------------
// fs 适配器（zre，bundle 777-789 行）：可注入以便测试
// ---------------------------------------------------------------------------

/** zre 的接口形态（Qre 的可选参数类型）。 */
export interface PathSafetyFsAdapter {
  /** 读取 /etc/auto_master 全文。 */
  readAutoMaster(): string;
  /** /home 是否为本机独立挂载（dev 号与 /Users 不同）。 */
  homeIsOwnMount(): boolean;
}

/** zre → defaultPathSafetyFs：默认 fs 适配器。字符串字面量与产物逐字一致。 */
export const defaultPathSafetyFs: PathSafetyFsAdapter = {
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

// ---------------------------------------------------------------------------
// 注入点
// ---------------------------------------------------------------------------

// TODO(接线): isEnoentError 由错误工具批次产出（原 bundle 符号 `We` @136：
// `ge(e) === "ENOENT"`，即从 error 提取 code 并与 "ENOENT" 比较）。
function isEnoentError(error: unknown): boolean {
  return getErrorCodeFromUnknown(error) === "ENOENT";
}

// TODO(接线): Ds 为 bundle 238 行的 memo 容器工厂（产物中为恒等函数，仅开发
// 构建含响应式逻辑）。此处直接使用普通可变容器替代 `Ds({ value: void 0 }, …)`。
/** ZB → homeAutofsMemo：/home autofs 探测结果缓存（undefined = 未探测）。 */
const homeAutofsMemo: { value: boolean | undefined } = { value: undefined };

// ---------------------------------------------------------------------------
// 基础判定（bundle 325-353 行）
// ---------------------------------------------------------------------------

/**
 * cy → isWindowsReservedDeviceName：Windows 保留设备名（CON/PRN/AUX/NUL/
 * COM1-9/​LPT1-9，含上标数字变体）。截取首个 `.` 之前、去尾部空格后匹配。
 */
export function isWindowsReservedDeviceName(name: string): boolean {
  const dotIndex = name.indexOf(".");
  const stem = (dotIndex === -1 ? name : name.slice(0, dotIndex)).replace(/ +$/, "");
  return /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i.test(stem);
}

/** q0 → noopPathSafetyInit：产物中的空函数模块占位。 */
export function noopPathSafetyInit(): void {}

/**
 * pr → normalizeNfcOnDarwin：darwin 上做 NFC 归一化（与 bundle 195 行 cwd 模块的
 * KB 同语义，两处独立定义，本文件保留本地副本以忠实原结构）。
 */
export function normalizeNfcOnDarwin(p: string): string {
  return process.platform === "darwin" ? p.normalize("NFC") : p;
}

/** xi → isUncOrDevicePrefixedPath：以两个分隔符（UNC）或 `/\??\/` 设备前缀开头。 */
export function isUncOrDevicePrefixedPath(p: string): boolean {
  return /^[\\/]{2}/.test(p) || isQuestionMarkDevicePath(p);
}

/** Ed → containsParentSegment：路径中含有 `..` 段。 */
export function containsParentSegment(p: string): boolean {
  return /(^|[\\/])\.\.([\\/]|$)/.test(p);
}

/**
 * lw → extractUncHost：提取 UNC 主机名（大小写折叠）。
 * `\\?\` 后不跟 `unc\` 的设备命名空间路径直接返回 null。
 */
export function extractUncHost(p: string): string | null {
  if (/^[\\/]{2}[?.][\\/](?!unc[\\/])/i.test(p)) return null;
  return p.match(/^[\\/]{2}(?:[?.][\\/]unc[\\/])?([^\\/]+)/i)?.[1]?.replace(/[A-Z]/g, (ch) => ch.toLowerCase()) ?? null;
}

/** vo → hasTrailingDotOrSpaceSegment（win32 语义）：`.`/`..` 段后可拖尾任意个 `[. ]`。 */
export function hasTrailingDotOrSpaceSegment(p: string): boolean {
  return /(^|[\\/])\.{1,2}[. ]*([\\/]|$)/.test(p);
}

/** Ant → hasDotOrDotDotSegmentForPlatform：按平台判定 `.`/`..` 段（win32 计入拖尾 `[. ]`）。 */
export function hasDotOrDotDotSegmentForPlatform(p: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === "win32"
    ? /(^|[\\/])\.{1,2}([\\/]|$)/.test(p)
    : /(^|\/)\.{1,2}(\/|$)/.test(p);
}

/** n2 → hasDotOrDotDotSegment：win32 用拖尾变体，其余用严格变体。 */
export function hasDotOrDotDotSegment(p: string): boolean {
  return process.platform === "win32" ? hasTrailingDotOrSpaceSegment(p) : hasDotOrDotDotSegmentForPlatform(p);
}

/** J0 → isWin32DeviceNamespacePath：`\\?\` 或 `//?/` 前缀。 */
export function isWin32DeviceNamespacePath(p: string): boolean {
  return /^[\\/]{2}[?.][\\/]/.test(p);
}

/**
 * dy → isMacOsHiddenMountPath：/.vol、/.file、/.nofollow、/.resolve 一类的
 * macOS 内核隐藏挂载。仅绝对 POSIX 路径；首个段命中即真（处理 `..` 折叠）。
 */
export function isMacOsHiddenMountPath(p: string): boolean {
  if (!/\/\.(?:vol|file|nofollow|resolve)(?:\/|$)/i.test(p)) return false;
  if (!p.startsWith("/")) return false;
  const segments: string[] = [];
  for (const segment of p.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    if ((segments.push(segment), segments.length === 1 && /^\.(?:vol|file|nofollow|resolve)$/i.test(segment))) return true;
  }
  return false;
}

/** Tnt → isWindowsGlobalDevicePath：GLOBAL??、GLOBALROOT、DosDevices、Device 开头。 */
export function isWindowsGlobalDevicePath(p: string): boolean {
  return /^[\\/](GLOBAL\?\?|GLOBALROOT|DosDevices|Device)[\\/]/i.test(p);
}

/**
 * uy → isUncPathUnsafeAgainst：UNC 路径相对另一路径的词法安全判定。
 * 非 UNC 前缀 → 安全；设备命名空间或 `/\??\/` → 不安全；`.`/`..` 拖尾段 → 不安全；
 * 主机名缺失或与对照路径主机名不同 → 不安全。
 */
export function isUncPathUnsafeAgainst(p: string, against: string): boolean {
  if (!isUncOrDevicePrefixedPath(p)) return false;
  if (isWin32DeviceNamespacePath(p) || isQuestionMarkDevicePath(p)) return true;
  if (hasTrailingDotOrSpaceSegment(p)) return true;
  const host = extractUncHost(p);
  return host === null || host !== extractUncHost(against);
}

// ---------------------------------------------------------------------------
// NFS 挂载判定（bundle 388-676 行）
// ---------------------------------------------------------------------------

/** r2 → segmentsFormNfsMountPrefix：段序列恰为 ["net"] 或 ["network","servers"]。 */
export function segmentsFormNfsMountPrefix(segments: string[]): boolean {
  return (
    (segments.length === 2 && normalizeSegmentForCompare(segments[0]!) === "net") ||
    (segments.length === 3 &&
      normalizeSegmentForCompare(segments[0]!) === "network" &&
      normalizeSegmentForCompare(segments[1]!) === "servers")
  );
}

/**
 * Sh → findNfsMountPrefix：找到 NFS 挂载前缀时返回小写后的挂载段
 * （/net 或 /network/<host>/servers）。原 bundle 中被其他模块直接引用。
 * @internal 原为模块内符号
 */
export function findNfsMountPrefix(p: string): string | null {
  if (process.platform === "win32" || !p.startsWith("/")) return null;
  const segments: string[] = [];
  for (const segment of p.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    if ((segments.push(segment), segmentsFormNfsMountPrefix(segments))) return lowercaseAscii(segment);
  }
  return null;
}

/** Z0 → lowercaseAscii：仅折叠 A-Z。@internal 原为模块内符号 */
export function lowercaseAscii(p: string): string {
  return p.replace(/[A-Z]/g, (ch) => ch.toLowerCase());
}

/**
 * YB → normalizeSegmentForCompare：剔除双向/格式控制字符（U+200C-U+200F、
 * U+202A-U+202E、U+206A-U+206F、U+FEFF）后做大小写折叠。
 */
export function normalizeSegmentForCompare(segment: string): string {
  return segment
    .replace(/[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g, "")
    .toUpperCase()
    .toLowerCase();
}

/**
 * Kp → isUnsafePath：`p` 相对对照路径 `against` 是否不安全。
 * 隐藏挂载 → 不安全；NFS 挂载且挂载前缀与对照不同 → 不安全；否则交给
 * darwin NFS 前缀比对。
 */
export function isUnsafePath(p: string, against: string): boolean {
  if (isMacOsHiddenMountPath(p)) return true;
  if (isNfsMountPath(p)) {
    const prefix = findNfsMountPrefix(p);
    if (prefix === null || prefix !== findNfsMountPrefix(against)) return true;
  }
  return isNfsPathUnsafeAgainstCwd(p, against);
}

/**
 * so → isUnsafePathResolved：把相对路径 `p` 以 `cwd` 解析后做完整安全判定
 * （UNC 前缀、NFS 挂载、/net 根、/network 根、隐藏挂载、darwin 前缀比对）。
 */
export function isUnsafePathResolved(p: string, cwd: string): boolean {
  const resolved = path.resolve(cwd, p);
  if (isUncPathUnsafeAgainst(p, cwd) || isUncPathUnsafeAgainst(resolved, cwd)) return true;
  const cwdPrefix = findNfsMountPrefix(cwd);
  for (const candidate of [p, resolved]) {
    if (isNfsMountPath(candidate)) {
      const prefix = findNfsMountPrefix(candidate);
      if (prefix === null || prefix !== cwdPrefix) return true;
    }
    if (
      isNetworkMountPathCached(candidate) ||
      isExactNetRootPath(candidate) ||
      isMacOsHiddenMountPath(candidate) ||
      isNfsPathUnsafeAgainstCwd(candidate, cwd)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Jre → isNfsPathUnsafeAgainstCwd：darwin 上把 `p` 的 NFS 前缀与 `against`
 * （通常为 cwd）的 NFS 前缀比对，不一致则不安全。
 * 默认参数逐调用求值，与产物一致。
 */
export function isNfsPathUnsafeAgainstCwd(
  p: string,
  against: string,
  platform: NodeJS.Platform = process.platform,
  homeAutofs: boolean = platform === "darwin" && (process.platform !== "darwin" || detectHomeAutofsMount()),
): boolean {
  if (platform !== "darwin" || !isDarwinNfsMountPath(p, platform, homeAutofs)) return false;
  const againstComplete = extractNfsMountPrefixes(against, platform, homeAutofs).complete[0] ?? null;
  const { complete, partial } = extractNfsMountPrefixes(p, platform, homeAutofs);
  if (complete.length === 0 && partial.length === 0) return true;
  if (againstComplete === null) return true;
  return complete.some((entry) => entry !== againstComplete) || partial.some((entry) => !againstComplete.startsWith(entry));
}

/**
 * Qre → detectHomeAutofsMount：/home 是否为 autofs 挂载。
 * 读取 /etc/auto_master，任一行（去注释、按空白拆分）首列为 "/home" 即是；
 * 否则回退到 fs 适配器的 homeIsOwnMount()。仅默认适配器结果被缓存。
 * 任何探测失败一律按"是 autofs"处理（返回 true，宁可误报）。
 */
export function detectHomeAutofsMount(adapter: PathSafetyFsAdapter = defaultPathSafetyFs): boolean {
  const usingDefault = adapter === defaultPathSafetyFs;
  if (usingDefault && homeAutofsMemo.value !== undefined) return homeAutofsMemo.value;
  let result: boolean;
  try {
    let autoMasterHasHome = false;
    try {
      autoMasterHasHome = adapter
        .readAutoMaster()
        .split(
          `
`,
        )
        .some((line) => {
          const columns = line.replace(/#.*$/, "").trim().split(/\s+/);
          return columns.length >= 2 && columns[0]!.toLowerCase() === "/home";
        });
    } catch (error) {
      if (!isEnoentError(error)) throw error;
    }
    result = autoMasterHasHome || adapter.homeIsOwnMount();
  } catch {
    return true;
  }
  if (usingDefault) homeAutofsMemo.value = result;
  return result;
}

/** e2 → extractNfsMountPrefixes 返回结构。 */
export interface NfsMountPrefixes {
  /** 已确认的挂载前缀（/network/<host>/<server> 或 /home/<user>）。 */
  complete: string[];
  /** 部分前缀（/network/、/network/<host>/），尚不能确认挂载。 */
  partial: string[];
}

/**
 * e2 → extractNfsMountPrefixes：逐段枚举路径前缀，抽出 NFS 挂载的
 * complete/partial 前缀。darwin 上先折叠 /System/Volumes/Data 前缀。
 */
export function extractNfsMountPrefixes(p: string, platform: NodeJS.Platform, homeAutofs: boolean): NfsMountPrefixes {
  const complete: string[] = [];
  const partial: string[] = [];
  if (!p.startsWith("/")) return { complete, partial };
  const segments: string[] = [];
  for (const segment of p.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    if ((segments.push(segment), segments.length > MAX_PREFIX_DEPTH)) continue;
    const prefixPath = "/" + segments.join("/");
    const parts = (platform === "darwin" ? stripMacOsDataVolumePrefix(prefixPath) : prefixPath)
      .split("/")
      .filter((part) => part !== "");
    const head = parts[0]?.toLowerCase();
    if (head === "network") {
      if (parts.length === 1) partial.push("/network/");
      else if (parts.length === 2) partial.push(`/network/${lowercaseAscii(parts[1]!)}/`);
      else if (parts.length === 3) complete.push(`/network/${lowercaseAscii(parts[1]!)}/${lowercaseAscii(parts[2]!)}`);
    } else if (homeAutofs && head === "home" && parts.length === 2) {
      complete.push(`/home/${parts[1]!}`);
    }
  }
  return { complete, partial };
}

/** Io → isNfsMountPath：POSIX 上路径是否具有 NFS 挂载根（/net、/network/<host>/servers）。 */
export function isNfsMountPath(p: string): boolean {
  if (process.platform === "win32") return false;
  return hasNfsMountRoot(p);
}

/**
 * eoe → isPossibleNfsMountPath：宽松判定（允许前缀不完整）。
 * darwin 上先折叠数据卷前缀。
 */
export function isPossibleNfsMountPath(p: string): boolean {
  if (process.platform === "win32" || !p.startsWith("/")) return false;
  if (process.platform === "darwin") p = stripMacOsDataVolumePrefix(p);
  const segments = p.split("/").filter((segment) => segment !== "" && segment !== ".");
  if (segments.length < 1 || segments.length > 3 || segments.includes("..")) return false;
  if (segmentsFormNfsMountPrefix(segments) && (segments.length === 2 || process.platform === "darwin")) return true;
  const head = segments[0]!.toLowerCase();
  return (
    segments.length <= 2 &&
    (head === "net" ||
      (process.platform === "darwin" &&
        (head === "network" || (head === "home" && segments.length === 1))))
  );
}

/** py → hasNfsMountRoot：是否有 NFS 挂载根（带缓存）。 */
function hasNfsMountRoot(p: string): boolean {
  return getNfsMountRootCached(p) !== null;
}

/** cw → getNfsMountRootCached：NFS 挂载根查询（超长绕过缓存；缓存满则整表清空）。 */
function getNfsMountRootCached(p: string): string | null {
  if (!p.startsWith("/")) return null;
  if (p.length > CACHE_BYPASS_LENGTH) return computeNfsMountRoot(p);
  let cached = nfsMountRootCache.get(p);
  if (cached === undefined) {
    cached = computeNfsMountRoot(p);
    if (nfsMountRootCache.size >= CACHE_MAX_SIZE) nfsMountRootCache.clear();
    nfsMountRootCache.set(p, cached);
  }
  return cached;
}

/** Gre → computeNfsMountRoot：段遍历找 ["net"] / ["network","servers"] 前缀，命中返回对应路径。 */
function computeNfsMountRoot(p: string): string | null {
  const segments: string[] = [];
  for (const segment of p.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    if ((segments.push(segment), segmentsFormNfsMountPrefix(segments))) return "/" + segments.join("/");
  }
  return null;
}

/** qp → isExactNetRootPath：折叠 `..` 后恰为单段 /net。 */
export function isExactNetRootPath(p: string): boolean {
  if (!p.startsWith("/")) return false;
  const segments: string[] = [];
  for (const segment of p.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments.length === 1 && segments[0]!.toLowerCase() === "net";
}

/** pa → isNetworkMountPathCached：首段为 network 的路径判定（带缓存）。（worktreeService T9 消费） */
export function isNetworkMountPathCached(p: string): boolean {
  if (!p.startsWith("/")) return false;
  if (p.length > CACHE_BYPASS_LENGTH) return computeIsNetworkMountPath(p);
  let cached = networkMountCache.get(p);
  if (cached === undefined) {
    cached = computeIsNetworkMountPath(p);
    if (networkMountCache.size >= CACHE_MAX_SIZE) networkMountCache.clear();
    networkMountCache.set(p, cached);
  }
  return cached;
}

/** Wre → computeIsNetworkMountPath：首个非空段为 "network"（忽略大小写）即真。 */
function computeIsNetworkMountPath(p: string): boolean {
  const segments: string[] = [];
  for (const segment of p.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    if ((segments.push(segment), segments.length === 1 && segments[0]!.toLowerCase() === "network")) return true;
  }
  return false;
}

/**
 * o2 → isDarwinNfsMountPath：darwin 专属 NFS 判定：/network 根、隐藏挂载、
 * complete/partial 前缀，或 /home/<user> 与本机 home 挂载前缀不一致。
 */
export function isDarwinNfsMountPath(
  p: string,
  platform: NodeJS.Platform = process.platform,
  homeAutofs: boolean = platform === "darwin" && (process.platform !== "darwin" || detectHomeAutofsMount()),
): boolean {
  if (platform !== "darwin") return false;
  if (isNetworkMountPathCached(p) || isMacOsHiddenMountPath(p)) return true;
  if (!p.startsWith("/")) return false;
  const { complete, partial } = extractNfsMountPrefixes(p, platform, homeAutofs);
  if (partial.length > 0) return true;
  if (complete.some((entry) => entry.startsWith("/network/"))) return true;
  const homePrefixes = complete.filter((entry) => entry.startsWith("/home/"));
  if (homePrefixes.length > 0) {
    const ownPrefix = getHomeMountPrefix();
    if (homePrefixes.some((entry) => entry !== ownPrefix)) return true;
  }
  return false;
}

/** Rnt → getHomeMountPrefix：由 os.homedir() 推导本机 /home/<user> 前缀（无则 null）。 */
export function getHomeMountPrefix(): string | null {
  let home: string;
  try {
    home = os.homedir();
  } catch {
    return null;
  }
  const match = /^\/home\/([^/]+)/.exec(stripMacOsDataVolumePrefix(home));
  return match ? `/home/${match[1]!}` : null;
}

// ---------------------------------------------------------------------------
// 特殊设备 / WSL / UNC（bundle 677-707 行）
// ---------------------------------------------------------------------------

/** uw → isDeviceOrNetworkMountPath：特殊设备路径或 /network 挂载路径。 */
/**
 * Kp → isPathNetworkUnsafeAgainst（@405-411）：设备/网络挂载、NFS 前缀不一致、
 * darwin NFS 相对 cwd 比对的三重复合 —— 同步行走器 Jx 的逐段闸。
 */
export function isPathNetworkUnsafeAgainst(p: string, against: string): boolean {
  if (isDeviceOrNetworkMountPath(p)) return true;
  if (isNfsMountPath(p)) {
    const prefix = findNfsMountPrefix(p);
    if (prefix === null || prefix !== findNfsMountPrefix(against)) return true;
  }
  return isNfsPathUnsafeAgainstCwd(p, against);
}

export function isDeviceOrNetworkMountPath(p: string): boolean {
  return isSpecialDevicePath(p) || isNetworkMountPathCached(p);
}

/** i2 → isSpecialDevicePath：UNC（非 WSL）、NFS 根、/net、设备命名空间等任一命中。 */
export function isSpecialDevicePath(p: string): boolean {
  return (
    isNonWslUncPath(p) ||
    hasNfsMountRoot(p) ||
    isExactNetRootPath(p) ||
    isWin32DeviceNamespacePath(p) ||
    isQuestionMarkDevicePath(p) ||
    isWindowsGlobalDevicePath(p) ||
    isMacOsHiddenMountPath(p)
  );
}

/** fa → isWslUncPath：\\wsl$\ 或 \\wsl.localhost\ 且共享名不是 `.`/`..`/纯点空格。 */
export function isWslUncPath(p: string): boolean {
  const match = /^[\\/]{2}wsl(?:\$|\.localhost)[\\/]([^\\/]*)/i.exec(p);
  return match !== null && !/^\.{0,2}[. ]*$/.test(match[1] ?? "");
}

/** Yc → isNonWslUncPath：UNC/设备前缀且非 WSL。 */
export function isNonWslUncPath(p: string): boolean {
  return isUncOrDevicePrefixedPath(p) && !isWslUncPath(p);
}

/**
 * s2 → stripWin32ExtendedPrefix：`\\?\UNC\server\share` → `\\server\share`；
 * `\\?\C:\…` → `C:\…`；其余原样返回。
 */
export function stripWin32ExtendedPrefix(p: string): string {
  if (p.startsWith("\\\\?\\UNC\\")) return "\\\\" + p.slice(8);
  if (p.startsWith("\\\\?\\") && p.length >= 7 && p[5] === ":") return p.slice(4);
  return p;
}

/**
 * a2 → isWin32UnsafePath：win32 专属不安全判定。
 * `\\?\Volume{…}` 走卷路径判定；`/\??\/` 设备前缀直接不安全；
 * 去掉 `\\?\` 前缀后仍不安全（卷路径/混合分隔符/非 WSL UNC）同样不安全。
 */
export function isWin32UnsafePath(p: string): boolean {
  if (/^\\\\\?\\volume\{/i.test(p)) return isVolumePathOrHasForwardSlash(p);
  if (isQuestionMarkDevicePath(p)) return true;
  const stripped = stripWin32ExtendedPrefix(p);
  if (stripped !== p && isVolumePathOrHasForwardSlash(stripped)) return true;
  return isUncOrDevicePrefixedPath(stripped) && !isWslUncPath(stripped);
}

/** Kre → isVolumePathOrHasForwardSlash：`.`/`..` 拖尾段或含 `/`。 */
function isVolumePathOrHasForwardSlash(p: string): boolean {
  return hasTrailingDotOrSpaceSegment(p) || p.includes("/");
}

// ---------------------------------------------------------------------------
// WindowsApps 别名目录（bundle 708-785 行中的 fy/X0/Yre/Zre/l2/JB 等）
// ---------------------------------------------------------------------------

/** Eh → realpathOrNull：realpath 失败返回 null。 */
export function realpathOrNull(p: string): string | null {
  return realpathWithCode(p).real ?? null;
}

/**
 * fy → isInsideWindowsAliasDir：exe 的父目录是否落入 `dir`（或其真实路径）的
 * WindowsApps 别名树内。先做词法判定，再做 canonical（realpath）判定；
 * exe 父目录 realpath 失败时保守返回 true。
 */
export function isInsideWindowsAliasDir(exePath: string, dir: string): boolean {
  const dirLexical = path.resolve(dir).toLowerCase();
  const exeParentLexical = path.dirname(path.resolve(exePath)).toLowerCase();
  if (exeParentLexical === dirLexical || isUnderAliasDirWithEnvSegment(exeParentLexical, dirLexical) || isInsideWindowsAppsDir(exeParentLexical, dirLexical, "lexical")) {
    return true;
  }
  const dirCanonical = realpathOrNull(dir)?.toLowerCase();
  if (dirCanonical == null) return false;
  const exeParentCanonical = realpathOrNull(path.dirname(path.resolve(exePath)))?.toLowerCase();
  if (exeParentCanonical == null) return true;
  return exeParentCanonical === dirCanonical || isUnderAliasDirWithEnvSegment(exeParentCanonical, dirCanonical) || isInsideWindowsAppsDir(exeParentCanonical, dirCanonical, "canonical");
}

/** Vre → isUnderAliasDirWithEnvSegment：e 是 t 的直接/深层后代，且路径中出现依赖目录段。 */
function isUnderAliasDirWithEnvSegment(child: string, ancestor: string): boolean {
  if (!child.startsWith(stripTrailingSeparator(ancestor) + path.sep)) return false;
  return child.split(path.sep).some((segment) => dependencyDirNames.has(segment));
}

/** X0 → stripTrailingSeparator：去掉末尾路径分隔符。 */
function stripTrailingSeparator(p: string): string {
  return p.endsWith(path.sep) ? p.slice(0, -1) : p;
}

/**
 * Yre → isInsideWindowsAppsDir：e 是否落入 WindowsApps 目录（t 或其下）。
 * lexical 模式用词法解析；canonical 模式对候选目录做 realpath（失败时回退
 * 词法解析且不写缓存）。缓存键为 homedir + LOCALAPPDATA。
 */
export function isInsideWindowsAppsDir(child: string, base: string, mode: "lexical" | "canonical"): boolean {
  const home = os.homedir();
  const localAppData = (process.env.LOCALAPPDATA ?? "").trim();
  if (mode === "lexical") {
    return matchesAliasDirPrefix(
      computeWindowsAppsDirs(home, localAppData, (candidate) => path.resolve(candidate).toLowerCase()),
      child,
      base,
    );
  }
  const cacheKey = home + "\x00" + localAppData;
  if (windowsAppsDirsMemo?.key === cacheKey) return matchesAliasDirPrefix(windowsAppsDirsMemo.aliasDirs, child, base);
  let allResolved = true;
  const aliasDirs = computeWindowsAppsDirs(home, localAppData, (candidate) => {
    if (!isAbsoluteLocalPath(candidate)) return path.resolve(candidate).toLowerCase();
    const real = realpathOrNull(candidate)?.toLowerCase();
    if (real == null) {
      allResolved = false;
      return path.resolve(candidate).toLowerCase();
    }
    return real;
  });
  if (allResolved) windowsAppsDirsMemo = { key: cacheKey, aliasDirs };
  return matchesAliasDirPrefix(aliasDirs, child, base);
}

/** XB → windowsAppsDirsMemo：canonical 模式的 WindowsApps 目录缓存。 */
let windowsAppsDirsMemo: { key: string; aliasDirs: string[] } | undefined;

/** Zre → computeWindowsAppsDirs：%LOCALAPPDATA%\Microsoft\WindowsApps 与 ~/AppData/Local/Microsoft/WindowsApps。 */
function computeWindowsAppsDirs(home: string, localAppData: string, normalize: (candidate: string) => string): string[] {
  const dirs: string[] = [];
  if (home) {
    dirs.push(
      stripTrailingSeparator(normalize(home)) +
        path.sep +
        ["appdata", "local", "microsoft", "windowsapps"].join(path.sep),
    );
  }
  if (localAppData) {
    const fromEnv = stripTrailingSeparator(normalize(localAppData)) + path.sep + ["microsoft", "windowsapps"].join(path.sep);
    if (!dirs.includes(fromEnv)) dirs.push(fromEnv);
  }
  return dirs;
}

/** l2 → isAbsoluteLocalPath：win32 盘符绝对路径（不允许紧跟双分隔符）；POSIX 以 / 开头且非 UNC。 */
export function isAbsoluteLocalPath(p: string): boolean {
  return process.platform === "win32" ? /^[A-Za-z]:[\\/](?![\\/])/.test(p) : p.startsWith("/") && !isUncOrDevicePrefixedPath(p);
}

/** JB → matchesAliasDirPrefix：child 落在任一候选目录自身或其后代内。 */
function matchesAliasDirPrefix(aliasDirs: string[], child: string, base: string): boolean {
  const baseStripped = stripTrailingSeparator(base);
  for (const dir of aliasDirs) {
    if (!(dir === baseStripped || dir.startsWith(baseStripped + path.sep))) continue;
    if (child === dir || child.startsWith(dir + path.sep)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// macOS 数据卷折叠（bundle 768-782 行的 c2/aw）
// ---------------------------------------------------------------------------

/**
 * c2 → stripMacOsDataVolumePrefix：/System/Volumes/Data/<白名单前缀>/…
 * 折叠为 /<白名单前缀>/…；不匹配原样返回。
 */
export function stripMacOsDataVolumePrefix(p: string): string {
  const parts = p.split("/");
  if (
    parts.length < 5 ||
    parts[0] !== "" ||
    caseFoldSegment(parts[1] ?? "") !== "system" ||
    caseFoldSegment(parts[2] ?? "") !== "volumes" ||
    caseFoldSegment(parts[3] ?? "") !== "data"
  ) {
    return p;
  }
  const rest = parts.slice(4);
  for (const allowed of macOsDataVolumePrefixes) {
    const allowedParts = allowed.split("/");
    if (rest.length < allowedParts.length) continue;
    if (allowedParts.every((part, index) => caseFoldSegment(rest[index] ?? "") === caseFoldSegment(part))) {
      return "/" + rest.join("/");
    }
  }
  return p;
}

/** aw → caseFoldSegment：toUpperCase().toLowerCase()（对应产物原样实现）。 */
function caseFoldSegment(segment: string): string {
  return segment.toUpperCase().toLowerCase();
}

// ---------------------------------------------------------------------------
// WSL on win32 与 realpath（bundle 783-825 行）
// ---------------------------------------------------------------------------

/** u2 → isWslPathOnWindows：win32 下剥掉设备命名空间前缀后是 WSL UNC 且非拖尾点段。 */
export function isWslPathOnWindows(p: string): boolean {
  if (process.platform !== "win32") return false;
  const stripped = stripDeviceNamespacePrefix(p);
  return isWslUncPath(stripped) && !hasTrailingDotOrSpaceSegment(stripped);
}

/** Q0 → realpathWithCode：realpath 结果或错误码。 */
export interface RealpathResult {
  real?: string;
  code?: string;
}

/** Q0 → realpathWithCode：realpathSync.native + 剥 `\\?\` 前缀，失败返回错误码。 */
export function realpathWithCode(p: string): RealpathResult {
  const result = tryRealpath(() => stripWin32ExtendedPrefix(fs.realpathSync.native(p)));
  return { real: result.value, code: result.code };
}

/** ioe → getErrorCodeFromUnknown：从 unknown 提取 string 类型的 `code` 属性。 */
export function getErrorCodeFromUnknown(error: unknown): string | undefined {
  return error != null && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string"
    ? (error as { code: string }).code
    : undefined;
}

/** Dnt → tryRealpath 返回结构。 */
interface TryRealpathResult {
  value?: string;
  code?: string;
}

/** Dnt → tryRealpath：执行 fn，成功返回 value，失败返回错误码。 */
function tryRealpath(fn: () => string): TryRealpathResult {
  try {
    return { value: realpathRetry(fn) };
  } catch (error) {
    return { code: getErrorCodeFromUnknown(error) };
  }
}

/** soe → realpathRetry：默认始终允许重试。 */
export function realpathRetry(fn: () => string): string {
  return retryWithWin32Backoff(fn, () => true);
}

/**
 * Lnt → retryWithWin32Backoff：win32 上 EPERM/EBUSY/EACCES 时以
 * Atomics.wait 睡眠 REALPATH_RETRY_DELAY_MS 后重试，至多
 * REALPATH_MAX_ATTEMPTS 次；其余平台/错误立即抛出。
 */
function retryWithWin32Backoff(fn: () => string, shouldRetry: () => boolean): string {
  for (let attempt = 0; ; attempt++) {
    try {
      return fn();
    } catch (error) {
      const code = getErrorCodeFromUnknown(error);
      if (code === undefined || process.platform !== "win32" || !realpathRetryableCodes.has(code) || attempt >= REALPATH_MAX_ATTEMPTS - 1 || !shouldRetry()) {
        throw error;
      }
      (retryWaitBuffer ??= new Int32Array(new SharedArrayBuffer(4))), Atomics.wait(retryWaitBuffer, 0, 0, REALPATH_RETRY_DELAY_MS);
    }
  }
}

/** Nnt → hasTrailingDotSpaceOrColon：拖尾 `.`/` `（分隔符或结尾前）或保留设备名段（含盘符前缀截断）。 */
function hasTrailingDotSpaceOrColon(p: string): boolean {
  return (
    hasTrailingDotOrSpaceSegment(p) ||
    /[. :](?=[\\/]|$)/.test(p) ||
    p
      .split(/[\\/]/)
      .some((segment) => isWindowsReservedDeviceName(segment) || isWindowsReservedDeviceName(segment.slice(0, Math.max(0, segment.indexOf(":")))))
  );
}

/**
 * Mnt → stripDeviceNamespacePrefix：剥掉 `\\?\C:\` / `//?/C:/` 一类设备命名空间
 * 前缀；win32 上按平台语义匹配，其余平台匹配字面反斜杠形式。
 * 结果含 `/` 且前缀含 `\`、或结果含拖尾点/空格/冒号/保留名时视为不可剥离。
 */
function stripDeviceNamespacePrefix(p: string): string {
  const match = (
    process.platform === "win32"
      ? /^(?:[\\/][\\/][?.][\\/]|[\\/]\?\?[\\/])(?=[A-Za-z]:[\\/])/
      : /^(?:\\\\[?.]\\|\\\?\?\\)(?=[A-Za-z]:[\\/])/
  ).exec(p);
  if (!match) return p;
  const stripped = p.slice(match[0].length);
  const afterDrive = stripped.slice(2);
  return (match[0].includes("\\") && afterDrive.includes("/")) || hasTrailingDotSpaceOrColon(afterDrive) ? p : stripped;
}

/** eR → isQuestionMarkDevicePath：`/\??\/` 前缀，或含 `??` 且 win32 规范化后命中前缀。 */
export function isQuestionMarkDevicePath(p: string): boolean {
  return questionMarkDevicePrefixRegex.test(p) || (p.includes("??") && questionMarkDevicePrefixRegex.test(normalizeViaWin32Semantics(p)));
}

/** Unt → normalizeViaWin32Semantics：用 path.win32.normalize 做规范化（不可用时原样返回）。 */
function normalizeViaWin32Semantics(p: string): string {
  return path.win32 ? path.win32.normalize(p) : p;
}

// ---------------------------------------------------------------------------
// 模块级缓存（bundle 791 行：V0 = new Map(), Y0 = new Map()）
// ---------------------------------------------------------------------------

/** V0 → nfsMountRootCache。 */
const nfsMountRootCache = new Map<string, string | null>();
/** Y0 → networkMountCache。 */
const networkMountCache = new Map<string, boolean>();
