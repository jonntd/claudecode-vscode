/**
 * cliSystemInfo —— 内嵌 CLI 系统信息聚合（1:1 还原）：
 * which 检测（Bun.which）、WSL interop/dockerenv/hypervisor 探测、全局配置文件路径、
 * 包管理器/运行时检测、构建工具 PATH 扫描、Conductor/JetBrains/终端识别、
 * 环境快照（YFe）与部署环境识别（cnn）、全局 SystemInfo（MN）、
 * env-paths（KQr）与 <pasted_content> 块解析、遥测流量档位（Ptn/Itn）、
 * env 代理消费点（awn 合并表 + cwn/mN/D7 → MT/VQr/YQr）。
 *
 * 来源：vendor/bundle.pretty.js
 *   - [75573-75581]  $tn            → isDirentUnknownKind
 *   - [75582-75591]  Btn/VFe/Htn/jtn/ztn → Bun.which 封装（win32 别名树剔除）
 *   - [75592-75607]  i1/Gtn/Wtn/Ktn → linux 容器探测（WSLInterop/hypervisor/dockerenv）
 *   - [75608-75621]  qtn/ODe        → 全局配置文件路径（.config.json 覆盖）
 *   - [75622-75644]  Vtn/WS/Ytn/Ztn → 内网占位/hasProgram/包管理器/运行时检测
 *   - [75645-75723]  PDe/Xtn/Jtn/Qtn/enn/tnn → 构建工具 PATH 扫描（win32 PATHEXT + WindowsApps 跳过）
 *   - [75724-75761]  nnn/rnn/onn/inn → npmFromWindowsPath/Conductor/JetBrains 名单/devin 判定
 *   - [75762-75845]  snn            → 终端/IDE 识别
 *   - [75846-75996]  YFe/ann/FA/lnn/cnn/ZFe/MN → 环境快照 + 部署环境 + 全局 SystemInfo
 *   - [75238-75359]  em/R7/FS/Etn/vtn/wtn/Ctn/xtn/KQr/Atn/Ttn/ktn/Rtn/Otn/qQr
 *                    （env-paths 内联 + 字符串 hash + <pasted_content> 解析 + "<system-reminder>"）
 *   - [75360-75372]  Ptn/Itn        → 遥测流量档位
 *   - [77138-77191]  awn/lwn/cwn/mN/D7/MT/uwn/VQr/dwn/YQr → env 代理消费点
 *
 * 与外层 src/env/systemInfo.ts（同族外层副本，来源 17246-17389+）为两份独立实现：
 * 本文件不 import 外层同族，1:1 独立还原 CLI 内嵌副本。
 *
 * 原始压缩符号 → 新命名对照表（env-paths/消费点段符号原样保留的已注明）：
 *   $tn   → isDirentUnknownKind
 *   Btn   → filterPathsInsideCwd       Htn  → resolveWin32PathOutsideCwd
 *   hUe   → isInsideWindowsAliasDir（../core/pathSafety，路径安全批次）
 *   VFe   → bunWhich                   jtn  → whichProgramAsync
 *   ztn   → bunWhichSyncAlias          Bun  → declare（@types/bun 未安装，最小声明）
 *   i1    → skipLinuxContainerProbes   $u   → isCliDisklessSession（可注入 host，见下）
 *   E_    → getCliCurrentSession（可注入，见下）
 *   Gtn   → wslInteropExistsSync       Wtn  → readHypervisorUuidSync
 *   Ktn   → dockerenvExistsSync        yi   → hardenedFs（./cliHardenedFs）
 *   qtn   → getGlobalClaudeFile        ODe  → getDefaultClaudeFile
 *   fm    → claudeConfigDir（./cliSpanFilters）  Gen → getOAuthFileSuffix（./cliOAuthConfig）
 *   UFe   → node:os（homedir）          Du/I7 → node:path；Iu/tM → node:fs/promises；MFe → node:fs
 *   Vtn   → probeInternalNetworkAccess WS   → hasProgram
 *   Ytn   → detectPackageManagers      Ztn  → detectRuntimes
 *   PDe   → BUILD_TOOL_CANDIDATES      Xtn  → BUILD_TOOL_SCAN_TIMEOUT_MS
 *   Jtn   → isAppInstallerLink         Qtn  → isScannablePath
 *   u8    → isSpecialScanPath（[还原省略]，见函数注）  JM → containsParentSegment（core/pathSafety）
 *   tFe   → isSensitiveExamPathWith（./cliPathTools）
 *   DT    → dedupeStrings              enn  → scanPathForBuildTools
 *   tnn   → detectBuildTools           l_   → raceWithTimeoutReject（本地转录 @69413-69427）
 *   nnn   → isNpmFromWindowsPath       rnn  → isConductor
 *   onn   → JETBRAINS_IDE_SLUGS        inn  → isDevinRelatedPath
 *   snn   → detectTerminal             YFe  → CliSystemInfoState
 *   ann   → cliSystemInfoStatesMemo（PerKeyLazyContainer，./runtimeBasics 的 mo）
 *   FA    → systemInfoStateOf          lnn  → detectCliDeploymentEnvironment
 *   cnn   → detectDeploymentEnvironmentWith
 *   ZFe   → isSshSession               MN   → MN（全局 SystemInfo，保留原名；别名 cliSystemInfo 导出）
 *   f7    → isCliRunningWithBun（@72088-72090，process.versions.bun 判定）
 *   em    → cliOsHomedir               R7   → cliOsTmpdir
 *   FS    → cliProcessEnv（{ env } = process）
 *   Etn   → darwinEnvPaths             vtn  → win32EnvPaths          wtn  → xdgEnvPaths
 *   Ctn   → buildEnvPaths（envPaths）  xtn  → hashCliString          KQr  → CLI_ENV_PATHS
 *   Atn   → closingPastedContentTag    Ttn  → isHex4PastedId         ktn  → parsePastedContentBlocks
 *   Rtn   → stripPastedContentBlocks   Otn  → SYSTEM_REMINDER_OPEN_TAG  qQr → SYSTEM_REMINDER_PREFIX
 *   Ptn   → getCliTrafficTier          Itn  → isEssentialTrafficOnly
 *   awn   → CLI_MERGED_ENV_TABLE（8 张名称注册表合并，./envNameRegistries）
 *   lwn   → envProxyTableCache（WeakMap）
 *   cwn   → createCachedEnvGetter      mN   → hasOwnEnvSpec
 *   D7    → createCliEnvProxy          MT   → MT（主 env 代理，保留原名；别名 cliEnv 导出）
 *   uwn/VQr → CLI_EMPTY_ENV_TABLE_A / VQr（空表代理，保留原名）  dwn/YQr → CLI_EMPTY_ENV_TABLE_B / YQr
 */

import * as nodeFs from "node:fs";
import * as fsPromises from "fs/promises";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { PerKeyLazyContainer, isTruthyCliEnv } from "./runtimeBasics";
import { hardenedFs } from "./cliHardenedFs";
import { isSensitiveExamPathWith } from "./cliPathTools";
import { claudeConfigDir } from "./cliSpanFilters";
import { getOAuthFileSuffix } from "./cliOAuthConfig";
import { getCliPlatformKind } from "./cliPlatformInfo";
import { serializeCliEnvValue, type CliEnvSpec } from "./cliEnvSpecs";
import {
  AUTH_ENV_NAME_REGISTRY,
  BEHAVIOR_ENV_NAME_REGISTRY,
  ENDPOINT_ENV_NAME_REGISTRY,
  ENVIRONMENT_DETECT_ENV_NAME_REGISTRY,
  FEATURE_FLAG_ENV_NAME_REGISTRY,
  MODEL_ENV_NAME_REGISTRY,
  NETWORK_ENV_NAME_REGISTRY,
  TELEMETRY_ENV_NAME_REGISTRY,
  type CliEnvNameRegistry,
} from "./envNameRegistries";
import { containsParentSegment, isInsideWindowsAliasDir, isUncOrDevicePrefixedPath, isWslPathOnWindows } from "../core/pathSafety";

/** Bun 运行时全局（bundle 以 Bun.which 解析程序路径；@types/bun 未安装，最小声明）。 */
declare const Bun: { which(name: string): string | null };

// ============================================================================
// 会话/宿主注入点（E_/$u 的 host 来源；runtimeContext 批次接线时替换）
// ============================================================================

/** 宿主最小面（vYt 默认 host 的 launchOptions.diskless()；wUe 默认 #diskless=false）。 */
export interface CliSystemInfoHost {
  launchOptions: { diskless(): boolean };
}

/** 会话最小面（wYt 产物的 .host 槽位）。 */
export interface CliSystemInfoSession {
  host: CliSystemInfoHost;
}

/** 默认会话/host（vYt()+wUe 默认值的等价物：diskless=false）。 */
const defaultCliSystemInfoSession: CliSystemInfoSession = {
  host: { launchOptions: { diskless: () => false } },
};

/** 注入点：MUe()/v_()/E_() 链的会话访问器（默认恒返回默认会话）。 */
let cliSessionAccessor: () => CliSystemInfoSession = () => defaultCliSystemInfoSession;

/** 注入：runtimeContext 批次接线时调用（等价 MUe() 提供 session）。 */
export function provideCliSystemInfoSession(accessor: () => CliSystemInfoSession): void {
  cliSessionAccessor = accessor;
}

/** E_（@71794-71796 的等价面）：当前会话（注入优先，缺省为默认会话）。 */
function getCliCurrentSession(): CliSystemInfoSession {
  return cliSessionAccessor();
}

/** $u（@71822-71827 的等价面）：当前会话 host.launchOptions.diskless()。 */
function isCliDisklessSession(): boolean {
  return getCliCurrentSession().host.launchOptions.diskless();
}

// ============================================================================
// Bun.which 封装与目录项判定（@75573-75591）
// ============================================================================

/** $tn（@75573-75581）：目录项是否为"未知类型"（六类都否）。 */
export function isDirentUnknownKind(entry: nodeFs.Dirent): boolean {
  return (
    !entry.isDirectory() &&
    !entry.isFile() &&
    !entry.isSymbolicLink() &&
    !entry.isFIFO() &&
    !entry.isSocket() &&
    !entry.isBlockDevice() &&
    !entry.isCharacterDevice()
  );
}

/** Btn（@75582-75585）：过滤掉落在 cwd 保护范围内的候选路径（hUe）。 */
function filterPathsInsideCwd(paths: string[]): string[] {
  const cwd = process.cwd();
  return paths.filter((candidate) => !isInsideWindowsAliasDir(candidate, cwd));
}

/** Htn（@75587-75590）：结果非空/非 win32/名称本身为绝对路径 → 原样；否则过滤后取首个。 */
function resolveWin32PathOutsideCwd(name: string, resolved: string | null): string | null {
  if (!resolved || process.platform !== "win32" || nodePath.isAbsolute(name)) return resolved;
  return filterPathsInsideCwd([resolved])[0] ?? null;
}

/** VFe（@75586）：Bun.which 封装（win32 下剔除 cwd 别名树命中）。 */
export function bunWhich(name: string): string | null {
  return resolveWin32PathOutsideCwd(name, Bun.which(name));
}

/** jtn（@75591）：whichProgramAsync（VFe 的异步直通）。 */
const whichProgramAsync = async (name: string): Promise<string | null> => bunWhich(name);

/** ztn（@75591）：VFe 的模块级别名（nnn 同步使用）。 */
const bunWhichSyncAlias = bunWhich;

// ============================================================================
// Linux 容器/WSL 探测（@75592-75607）
// ============================================================================

/** i1（@75592-75594）：非 linux 或 diskless 会话 → 跳过容器探测。 */
function skipLinuxContainerProbes(): boolean {
  return process.platform !== "linux" || isCliDisklessSession();
}

/** Gtn（@75595-75598）：WSLInterop binfmt 入口是否存在。 */
export function wslInteropExistsSync(): boolean {
  if (skipLinuxContainerProbes()) return false;
  return hardenedFs.existsSync("/proc/sys/fs/binfmt_misc/WSLInterop");
}

/** Wtn（@75599-75606）：hypervisor UUID（trim + 小写）；非 linux/diskless 或失败 → undefined。 */
export function readHypervisorUuidSync(): string | undefined {
  if (skipLinuxContainerProbes()) return;
  try {
    return (hardenedFs.readFileSync("/sys/hypervisor/uuid", { encoding: "utf8" }) as string).trim().toLowerCase();
  } catch {
    return;
  }
}

/** Ktn（@75607）：/.dockerenv 是否存在。 */
export function dockerenvExistsSync(): boolean {
  if (skipLinuxContainerProbes()) return false;
  return hardenedFs.existsSync("/.dockerenv");
}

// ============================================================================
// 全局配置文件路径（@75608-75621）
// ============================================================================

/**
 * qtn（@75608-75618）：全局配置文件路径。
 * diskless → 默认路径；否则配置目录下的 .config.json 覆盖文件
 * （非空文件，或可写（mode & 146）且默认文件不存在）优先。
 */
export function getGlobalClaudeFile(): string {
  if (isCliDisklessSession()) return getDefaultClaudeFile();
  const overrideFile = nodePath.join(claudeConfigDir(), ".config.json");
  const defaultFile = getDefaultClaudeFile();
  try {
    const stats = hardenedFs.statSync(overrideFile);
    if (stats.isFile() && (stats.size > 0 || ((stats.mode & 146) !== 0 && !hardenedFs.existsSync(defaultFile)))) {
      return overrideFile;
    }
  } catch {}
  return defaultFile;
}

/** ODe（@75619-75621）：默认全局配置文件 `.claude<Gen()后缀>.json`（CLAUDE_CONFIG_DIR 或 homedir）。 */
export function getDefaultClaudeFile(): string {
  const fileName = `.claude${getOAuthFileSuffix()}.json`;
  return nodePath.join(process.env.CLAUDE_CONFIG_DIR || nodeOs.homedir(), fileName);
}

// ============================================================================
// 内网占位与程序/包管理器/运行时检测（@75622-75644）
// ============================================================================

/** Vtn（@75622-75624）：内网探测占位（恒 null；MN.probeInternalNetworkAccess 装配）。 */
export async function probeInternalNetworkAccess(): Promise<null> {
  return null;
}

/** WS（@75625-75631）：程序是否可解析（Bun.which 封装；异常按 false）。 */
async function hasProgram(name: string): Promise<boolean> {
  try {
    return !!(await whichProgramAsync(name));
  } catch {
    return false;
  }
}

/** Ytn（@75632-75639）：包管理器探测（npm → yarn → pnpm）。 */
export async function detectPackageManagers(): Promise<string[]> {
  const found: string[] = [];
  if (await hasProgram("npm")) found.push("npm");
  if (await hasProgram("yarn")) found.push("yarn");
  if (await hasProgram("pnpm")) found.push("pnpm");
  return found;
}

/** Ztn（@75640-75644）：运行时探测（bun → deno → node）。 */
export async function detectRuntimes(): Promise<string[]> {
  const found: string[] = [];
  if (await hasProgram("bun")) found.push("bun");
  if (await hasProgram("deno")) found.push("deno");
  if (await hasProgram("node")) found.push("node");
  return found;
}

// ============================================================================
// 构建工具 PATH 扫描（@75645-75723）
// ============================================================================

/** PDe（@75645-75685）：构建工具候选名单（40 项，逐字照录）。 */
const BUILD_TOOL_CANDIDATES = [
  "git",
  "node",
  "npm",
  "npx",
  "yarn",
  "pnpm",
  "bun",
  "deno",
  "tsc",
  "python",
  "python3",
  "py",
  "pip",
  "uv",
  "poetry",
  "ruby",
  "gem",
  "bundle",
  "rake",
  "dotnet",
  "msbuild",
  "nuget",
  "cl",
  "nmake",
  "cmake",
  "ninja",
  "make",
  "gcc",
  "g++",
  "clang",
  "cargo",
  "rustc",
  "go",
  "java",
  "javac",
  "mvn",
  "gradle",
  "docker",
];

/** Xtn（@75686）：PATH 扫描超时（毫秒）。 */
const BUILD_TOOL_SCAN_TIMEOUT_MS = 1000;

/** Jtn（@75687-75693）：WindowsApps 的 .appinstaller 重定向链接判定。 */
async function isAppInstallerLink(linkPath: string): Promise<boolean> {
  try {
    return /appinstaller/i.test(await fsPromises.readlink(linkPath));
  } catch {
    return false;
  }
}

/**
 * [还原省略] u8（@69686-69721 → isSpecialScanPath）：原实现组合 winpath 分类器
 * （rYt = l7/mE/zS/QM/e1/Z7t/fE 平行于 UNC/设备命名空间/WSL UNC/保留名等，属 winpath 批次）；
 * 本文件以可见的主要分支近似：UNC/设备前缀与 WSL 路径。
 */
function isSpecialScanPath(p: string): boolean {
  return isUncOrDevicePrefixedPath(p) || isWslPathOnWindows(p);
}

/** Qtn（@75694-75699）：目录是否可扫描（非空串/特殊路径/含 `..`，且非"敏感路径"）。 */
async function isScannablePath(directory: string): Promise<boolean> {
  if (directory === "" || isSpecialScanPath(directory) || containsParentSegment(directory)) return false;
  return !(await isSensitiveExamPathWith(nodePath.resolve(directory)));
}

/** l_（@69416-69427，本地转录）+ V7t（@69413-69415）：Promise 竞速——超时以 Error(message) 拒绝。 */
function raceWithTimeoutReject<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(reject, timeoutMs, Error(message));
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/** DT（@69004-69006）：去重（保序）。 */
function dedupeStrings(values: string[]): string[] {
  return [...new Set(values)];
}

/**
 * enn（@75700-75723）：PATH 扫描构建工具（win32 走 PATHEXT + WindowsApps 排除，
 * 非 win32 校验符号链接目标与 X_OK）。
 */
async function scanPathForBuildTools(candidates: readonly string[], found: Set<string>): Promise<void> {
  const isWindows = getCliPlatformKind() === "windows";
  const candidateSet = new Set(candidates);
  const pathExt = isWindows
    ? (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").toLowerCase().split(";").filter(Boolean)
    : [];
  const searchDirs = dedupeStrings(
    (process.env.PATH ?? "")
      .split(nodePath.delimiter)
      .map((dir) => dir.replace(/^"|"$/g, ""))
      .filter(Boolean),
  );
  await Promise.all(
    searchDirs.map(async (dir) => {
      if (!(await isScannablePath(dir))) return;
      let entries: nodeFs.Dirent[];
      try {
        entries = await fsPromises.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      const isWindowsAppsDir = isWindows && /[\\/]microsoft[\\/]windowsapps[\\/]?$/i.test(dir);
      for (const entry of entries) {
        if (entry.isDirectory()) continue;
        let name = entry.name;
        if (isWindows) {
          const lowered = name.toLowerCase();
          const dotIndex = lowered.lastIndexOf(".");
          if (dotIndex <= 0 || !pathExt.includes(lowered.slice(dotIndex))) continue;
          name = lowered.slice(0, dotIndex);
        }
        if (!candidateSet.has(name) || found.has(name)) continue;
        if (isWindows) {
          if (isWindowsAppsDir && (await isAppInstallerLink(nodePath.join(dir, entry.name)))) continue;
        } else {
          const fullPath = nodePath.join(dir, entry.name);
          if ((entry.isSymbolicLink() || isDirentUnknownKind(entry)) && (await isSensitiveExamPathWith(nodePath.resolve(fullPath))))
            continue;
          try {
            await fsPromises.access(fullPath, nodeFs.constants.X_OK);
          } catch {
            continue;
          }
        }
        found.add(name);
      }
    }),
  );
}

/** tnn（@75724-75731）：构建工具检测（超时按已收集结果收尾）。 */
export async function detectBuildTools(): Promise<string[]> {
  const found = new Set<string>();
  try {
    await raceWithTimeoutReject(scanPathForBuildTools(BUILD_TOOL_CANDIDATES, found), BUILD_TOOL_SCAN_TIMEOUT_MS, "build tool PATH scan timed out");
  } catch {}
  return BUILD_TOOL_CANDIDATES.filter((candidate) => found.has(candidate));
}

// ============================================================================
// Conductor / JetBrains / 终端识别（@75732-75845）
// ============================================================================

/** nnn（@75732-75741）：WSL 下 npm 是否落在 /mnt/c/（Windows 侧挂载）。 */
function isNpmFromWindowsPath(state: { isWslEnvironment(): boolean }): boolean {
  try {
    if (!state.isWslEnvironment()) return false;
    const npmPath = bunWhichSyncAlias("npm");
    if (npmPath === null) return false;
    return npmPath.startsWith("/mnt/c/");
  } catch {
    return false;
  }
}

/** rnn（@75742-75744）：Conductor 检测（__CFBundleIdentifier）。 */
export function isConductor(): boolean {
  return process.env.__CFBundleIdentifier === "com.conductor.app";
}

/** onn（@75745-75762）：JetBrains IDE slug 名单（17 项，逐字照录）。 */
const JETBRAINS_IDE_SLUGS = [
  "pycharm",
  "intellij",
  "webstorm",
  "phpstorm",
  "rubymine",
  "clion",
  "goland",
  "rider",
  "datagrip",
  "appcode",
  "dataspell",
  "aqua",
  "gateway",
  "fleet",
  "jetbrains",
  "androidstudio",
];

/** inn（@75763-75769）：askpass 路径是否与 Windsurf/Devin 相关。 */
function isDevinRelatedPath(askpassPath: string): boolean {
  const lowered = askpassPath.toLowerCase();
  return (
    lowered.includes("windsurf") ||
    lowered.includes("devin.app") ||
    lowered.includes("devin desktop") ||
    lowered.includes("devin-desktop") ||
    /appdata[\\/]local[\\/](programs[\\/])?devin[\\/]/.test(lowered)
  );
}

/** snn（@75770-75845）：终端/IDE 识别（逐分支照录；返回 null 表示不可判定）。 */
export function detectTerminal(): string | null {
  if (process.env.CURSOR_TRACE_ID) return "cursor";
  const askpassMain = process.env.VSCODE_GIT_ASKPASS_MAIN?.toLowerCase() ?? "";
  if (askpassMain.includes("cursor")) return "cursor";
  if (isDevinRelatedPath(askpassMain)) return "windsurf";
  if (askpassMain.includes("antigravity")) return "antigravity";
  const bundleId = process.env.__CFBundleIdentifier?.toLowerCase();
  if (bundleId?.includes("vscodium")) return "codium";
  if (bundleId?.includes("windsurf") || bundleId?.includes("devin")) return "windsurf";
  if (bundleId?.includes("com.google.android.studio")) return "androidstudio";
  if (bundleId) {
    for (const slug of JETBRAINS_IDE_SLUGS) if (bundleId.includes(slug)) return slug;
  }
  if (process.env.VisualStudioVersion) return "visualstudio";
  if (process.env.TERMINAL_EMULATOR === "JetBrains-JediTerm") return "pycharm";
  if (process.env.TERM === "xterm-ghostty") return "ghostty";
  if (process.env.TERM?.includes("kitty")) return "kitty";
  if (process.env.TERM_PROGRAM) {
    if (/^devin([ -]desktop)?$/i.test(process.env.TERM_PROGRAM)) return "windsurf";
    return process.env.TERM_PROGRAM;
  }
  if (process.env.TMUX) return "tmux";
  if (process.env.STY) return "screen";
  if (process.env.KONSOLE_VERSION) return "konsole";
  if (process.env.GNOME_TERMINAL_SERVICE) return "gnome-terminal";
  if (process.env.XTERM_VERSION) return "xterm";
  if (process.env.VTE_VERSION) return "vte-based";
  if (process.env.TERMINATOR_UUID) return "terminator";
  if (process.env.KITTY_WINDOW_ID) return "kitty";
  if (process.env.ALACRITTY_LOG) return "alacritty";
  if (process.env.TILIX_ID) return "tilix";
  if (process.env.WT_SESSION) return "windows-terminal";
  if (process.env.SESSIONNAME && process.env.TERM === "cygwin") return "cygwin";
  if (process.env.MSYSTEM) return process.env.MSYSTEM.toLowerCase();
  if (process.env.ConEmuANSI || process.env.ConEmuPID || process.env.ConEmuTask) return "conemu";
  if (process.env.WSL_DISTRO_NAME) return `wsl-${process.env.WSL_DISTRO_NAME}`;
  if (isSshSession()) return "ssh-session";
  if (process.env.TERM) {
    const term = process.env.TERM;
    if (term.includes("alacritty")) return "alacritty";
    if (term.includes("rxvt")) return "rxvt";
    if (term.includes("termite")) return "termite";
    return term;
  }
  if (!process.stdout.isTTY) return "non-interactive";
  return null;
}

// ============================================================================
// 环境快照 YFe 与部署环境 cnn（@75846-75973）
// ============================================================================

/** YFe 构造注入源。 */
export interface CliSystemInfoSources {
  wslInteropExistsSync(): boolean;
  readHypervisorUuidSync(): string | undefined;
  dockerenvExistsSync(): boolean;
}

/** seedGlobalClaudeFile 的三态结果。 */
export type GlobalClaudeFileSeedResult = "seeded" | "unchanged" | "conflict";

/**
 * YFe（@75846-75923）：环境快照（带 primed/fallback 双层缓存）。
 * 字段对照：globalClaudeFile/packageManagers/runtimes/detectedBuildTools/wslEnvironment/
 * npmFromWindowsPath/deploymentEnvironment/primed* /fallback*。
 */
export class CliSystemInfoState {
  sources: CliSystemInfoSources;
  globalClaudeFile: string | undefined;
  packageManagers: Promise<string[]> | undefined;
  runtimes: Promise<string[]> | undefined;
  detectedBuildTools: Promise<string[]> | undefined;
  wslEnvironment: boolean | undefined;
  npmFromWindowsPath: boolean | undefined;
  deploymentEnvironment: string | undefined;
  primedWslInteropExists: boolean | undefined;
  primedHypervisorUuid: string | undefined;
  primedDockerenvExists: boolean | undefined;
  fallbackWslInteropExists: boolean | undefined;
  fallbackHypervisorUuid: string | undefined;
  fallbackDockerenvExists: boolean | undefined;

  constructor(sources: CliSystemInfoSources) {
    this.sources = sources;
  }

  /** getGlobalClaudeFile：??= qtn()。 */
  getGlobalClaudeFile(): string {
    return (this.globalClaudeFile ??= getGlobalClaudeFile());
  }

  /** seedGlobalClaudeFile：首写 seeded，同值 unchanged，异值 conflict。 */
  seedGlobalClaudeFile(value: string): GlobalClaudeFileSeedResult {
    if (this.globalClaudeFile === undefined) {
      this.globalClaudeFile = value;
      return "seeded";
    }
    return this.globalClaudeFile === value ? "unchanged" : "conflict";
  }

  /** getPackageManagers：??= Ytn()。 */
  getPackageManagers(): Promise<string[]> {
    return (this.packageManagers ??= detectPackageManagers());
  }

  /** getRuntimes：??= Ztn()。 */
  getRuntimes(): Promise<string[]> {
    return (this.runtimes ??= detectRuntimes());
  }

  /** getDetectedBuildTools：??= tnn()。 */
  getDetectedBuildTools(): Promise<string[]> {
    return (this.detectedBuildTools ??= detectBuildTools());
  }

  /** isWslEnvironment：primed 优先，linux 下一次性同步回退。 */
  isWslEnvironment(): boolean {
    return (this.wslEnvironment ??=
      this.primedWslInteropExists ??
      (process.platform === "linux" ? (this.fallbackWslInteropExists ??= this.sources.wslInteropExistsSync()) : false));
  }

  /** isNpmFromWindowsPath：??= nnn(this)。 */
  isNpmFromWindowsPath(): boolean {
    return (this.npmFromWindowsPath ??= isNpmFromWindowsPath(this));
  }

  /** hypervisorUuid：primed 优先，回退一次性读取（失败按空串）。 */
  hypervisorUuid(): string {
    return this.primedHypervisorUuid ?? (this.fallbackHypervisorUuid ??= this.sources.readHypervisorUuidSync() ?? "");
  }

  /** isDockerenvPresent：primed 优先，回退一次性同步。 */
  isDockerenvPresent(): boolean {
    return this.primedDockerenvExists ?? (this.fallbackDockerenvExists ??= this.sources.dockerenvExistsSync());
  }

  /** detectDeploymentEnvironment：??= cnn(this)。 */
  detectDeploymentEnvironment(): string {
    return (this.deploymentEnvironment ??= detectDeploymentEnvironmentWith(this));
  }

  /** prime：linux 下异步预热三项探测并重置相关缓存。 */
  async prime(): Promise<void> {
    if (this.primedWslInteropExists !== undefined || skipLinuxContainerProbes()) return;
    const [wslInterop, hypervisorUuid, dockerenv] = await Promise.all([
      fsPromises
        .access("/proc/sys/fs/binfmt_misc/WSLInterop")
        .then(
          () => true,
          () => false,
        ),
      fsPromises
        .readFile("/sys/hypervisor/uuid", { encoding: "utf8" })
        .then(
          (contents) => contents.trim().toLowerCase(),
          () => {
            return;
          },
        ),
      fsPromises
        .access("/.dockerenv")
        .then(
          () => true,
          () => false,
        ),
    ]);
    this.primedWslInteropExists = wslInterop;
    this.primedHypervisorUuid = hypervisorUuid ?? "";
    this.primedDockerenvExists = dockerenv;
    this.wslEnvironment = undefined;
    this.npmFromWindowsPath = undefined;
    this.deploymentEnvironment = undefined;
  }
}

/** ann（@75924）：per-host 记忆的环境快照容器（mo → PerKeyLazyContainer）。 */
const cliSystemInfoStatesMemo = new PerKeyLazyContainer<CliSystemInfoState>(
  () =>
    new CliSystemInfoState({
      wslInteropExistsSync: wslInteropExistsSync,
      readHypervisorUuidSync: readHypervisorUuidSync,
      dockerenvExistsSync: dockerenvExistsSync,
    }),
);

/** FA（@75925-75927）：当前会话 host 的环境快照。 */
function systemInfoStateOf(): CliSystemInfoState {
  return cliSystemInfoStatesMemo.of(getCliCurrentSession().host);
}

/** lnn（@75928-75930）：当前部署环境（MN.detectDeploymentEnvironment 装配）。 */
function detectCliDeploymentEnvironment(): string {
  return systemInfoStateOf().detectDeploymentEnvironment();
}

/** 部署环境识别全档（cnn 返回值字面量并集）。 */
export type CliDeploymentEnvironment =
  | "codespaces"
  | "gitpod"
  | "coder"
  | "devpod"
  | "daytona"
  | "gcp-cloud-workstations"
  | "aws-cloud9"
  | "replit"
  | "glitch"
  | "vercel"
  | "railway"
  | "render"
  | "netlify"
  | "heroku"
  | "fly.io"
  | "cloudflare-pages"
  | "deno-deploy"
  | "aws-lambda"
  | "aws-fargate"
  | "aws-ecs"
  | "aws-ec2"
  | "gcp-cloud-run"
  | "gcp"
  | "azure-app-service"
  | "azure-functions"
  | "digitalocean-app-platform"
  | "huggingface-spaces"
  | "github-actions"
  | "gitlab-ci"
  | "circleci"
  | "buildkite"
  | "ci"
  | "kubernetes"
  | "docker"
  | "unknown-darwin"
  | "unknown-linux"
  | "unknown-win32"
  | "unknown";

/** cnn（@75931-75970）：部署环境识别（env 优先级逐分支照录）。 */
export function detectDeploymentEnvironmentWith(state: { hypervisorUuid(): string; isDockerenvPresent(): boolean }): CliDeploymentEnvironment {
  if (isTruthyCliEnv(process.env.CODESPACES)) return "codespaces";
  if (process.env.GITPOD_WORKSPACE_ID) return "gitpod";
  if (isTruthyCliEnv(process.env.CODER) || process.env.CODER_WORKSPACE_NAME) return "coder";
  if (isTruthyCliEnv(process.env.DEVPOD) || process.env.DEVPOD_WORKSPACE_UID) return "devpod";
  if (process.env.DAYTONA_WS_ID) return "daytona";
  if (isTruthyCliEnv(process.env.GOOGLE_CLOUD_WORKSTATIONS)) return "gcp-cloud-workstations";
  if (process.env.C9_PID || process.env.C9_USER) return "aws-cloud9";
  if (process.env.REPL_ID || process.env.REPL_SLUG) return "replit";
  if (process.env.PROJECT_DOMAIN) return "glitch";
  if (isTruthyCliEnv(process.env.VERCEL)) return "vercel";
  if (process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_SERVICE_NAME) return "railway";
  if (isTruthyCliEnv(process.env.RENDER)) return "render";
  if (isTruthyCliEnv(process.env.NETLIFY)) return "netlify";
  if (process.env.DYNO) return "heroku";
  if (process.env.FLY_APP_NAME || process.env.FLY_MACHINE_ID) return "fly.io";
  if (isTruthyCliEnv(process.env.CF_PAGES)) return "cloudflare-pages";
  if (process.env.DENO_DEPLOYMENT_ID) return "deno-deploy";
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return "aws-lambda";
  if (process.env.AWS_EXECUTION_ENV === "AWS_ECS_FARGATE") return "aws-fargate";
  if (process.env.AWS_EXECUTION_ENV === "AWS_ECS_EC2") return "aws-ecs";
  if (state.hypervisorUuid().startsWith("ec2")) return "aws-ec2";
  if (process.env.K_SERVICE) return "gcp-cloud-run";
  if (process.env.GOOGLE_CLOUD_PROJECT) return "gcp";
  if (process.env.WEBSITE_SITE_NAME || process.env.WEBSITE_SKU) return "azure-app-service";
  if (process.env.AZURE_FUNCTIONS_ENVIRONMENT) return "azure-functions";
  if (process.env.APP_URL?.includes("ondigitalocean.app")) return "digitalocean-app-platform";
  if (process.env.SPACE_CREATOR_USER_ID) return "huggingface-spaces";
  if (isTruthyCliEnv(process.env.GITHUB_ACTIONS)) return "github-actions";
  if (isTruthyCliEnv(process.env.GITLAB_CI)) return "gitlab-ci";
  if (process.env.CIRCLECI) return "circleci";
  if (process.env.BUILDKITE) return "buildkite";
  if (isTruthyCliEnv(false)) return "ci";
  if (process.env.KUBERNETES_SERVICE_HOST) return "kubernetes";
  if (state.isDockerenvPresent()) return "docker";
  if (MN.platform === "darwin") return "unknown-darwin";
  if (MN.platform === "linux") return "unknown-linux";
  if (MN.platform === "win32") return "unknown-win32";
  return "unknown";
}

/** ZFe（@75971-75973）：SSH 会话判定。 */
export function isSshSession(): boolean {
  return !!(process.env.SSH_CONNECTION || process.env.SSH_CLIENT || process.env.SSH_TTY);
}

// ============================================================================
// 全局 SystemInfo（MN，@75974-75996）
// ============================================================================

/** f7（@72088-72090）：是否 Bun 运行时。 */
function isCliRunningWithBun(): boolean {
  return process.versions.bun !== undefined;
}

/** MN（@75974-75996）的形态面。 */
export interface CliSystemInfoGlobal {
  probeInternalNetworkAccess(): Promise<null>;
  isCI: boolean;
  platform: "win32" | "darwin" | "linux";
  arch: string;
  nodeVersion: string;
  terminal: string | null;
  isSSH(): boolean;
  getPackageManagers(): Promise<string[]>;
  getRuntimes(): Promise<string[]>;
  isRunningWithBun(): boolean;
  isWslEnvironment(): boolean;
  isNpmFromWindowsPath(): boolean;
  isConductor(): boolean;
  detectDeploymentEnvironment(): string;
}

/** MN（@75974-75996）：全局 SystemInfo（保留原符号名；D7 的 base 对象）。 */
export const MN: CliSystemInfoGlobal = {
  probeInternalNetworkAccess: probeInternalNetworkAccess,
  isCI: isTruthyCliEnv(false),
  platform: (["win32", "darwin"] as readonly string[]).includes(process.platform)
    ? (process.platform as "win32" | "darwin")
    : "linux",
  arch: process.arch,
  nodeVersion: process.version,
  terminal: detectTerminal(),
  isSSH: isSshSession,
  getPackageManagers() {
    return systemInfoStateOf().getPackageManagers();
  },
  getRuntimes() {
    return systemInfoStateOf().getRuntimes();
  },
  isRunningWithBun: isCliRunningWithBun,
  isWslEnvironment() {
    return systemInfoStateOf().isWslEnvironment();
  },
  isNpmFromWindowsPath() {
    return systemInfoStateOf().isNpmFromWindowsPath();
  },
  isConductor: isConductor,
  detectDeploymentEnvironment: detectCliDeploymentEnvironment,
};

/** 对外别名（MN → cliSystemInfo）。 */
export { MN as cliSystemInfo };

// ============================================================================
// env-paths 内联与 <pasted_content> 解析（@75238-75359）
// ============================================================================

/** em（@75238）：homedir（模块装载期求值）。 */
const cliOsHomedir = nodeOs.homedir();

/** R7（@75239）：tmpdir（模块装载期求值）。 */
const cliOsTmpdir = nodeOs.tmpdir();

/** FS（@75240）：{ env } = process。 */
const cliProcessEnv = process.env;

/** Etn（@75241-75250）：darwin 路径表。 */
const darwinEnvPaths = (name: string) => {
  const libraryDir = nodePath.join(cliOsHomedir, "Library");
  return {
    data: nodePath.join(libraryDir, "Application Support", name),
    config: nodePath.join(libraryDir, "Preferences", name),
    cache: nodePath.join(libraryDir, "Caches", name),
    log: nodePath.join(libraryDir, "Logs", name),
    temp: nodePath.join(cliOsTmpdir, name),
  };
};

/** vtn（@75251-75261）：win32 路径表（APPDATA/LOCALAPPDATA 覆盖）。 */
const win32EnvPaths = (name: string) => {
  const roaming = cliProcessEnv.APPDATA || nodePath.join(cliOsHomedir, "AppData", "Roaming");
  const local = cliProcessEnv.LOCALAPPDATA || nodePath.join(cliOsHomedir, "AppData", "Local");
  return {
    data: nodePath.join(local, name, "Data"),
    config: nodePath.join(roaming, name, "Config"),
    cache: nodePath.join(local, name, "Cache"),
    log: nodePath.join(local, name, "Log"),
    temp: nodePath.join(cliOsTmpdir, name),
  };
};

/** wtn（@75262-75272）：XDG 路径表。 */
const xdgEnvPaths = (name: string) => {
  const homeBase = nodePath.basename(cliOsHomedir);
  return {
    data: nodePath.join(cliProcessEnv.XDG_DATA_HOME || nodePath.join(cliOsHomedir, ".local", "share"), name),
    config: nodePath.join(cliProcessEnv.XDG_CONFIG_HOME || nodePath.join(cliOsHomedir, ".config"), name),
    cache: nodePath.join(cliProcessEnv.XDG_CACHE_HOME || nodePath.join(cliOsHomedir, ".cache"), name),
    log: nodePath.join(cliProcessEnv.XDG_STATE_HOME || nodePath.join(cliOsHomedir, ".local", "state"), name),
    temp: nodePath.join(cliOsTmpdir, homeBase, name),
  };
};

/**
 * Ctn（@75273-75282）：envPaths 工厂（后缀默认 "nodejs"；darwin/win32/其余三路分派）。
 * 注意：bundle 中 Ctn("claude-cli") 不带显式后缀参数时走默认 "nodejs"。
 */
export function buildEnvPaths(name: string, { suffix = "nodejs" }: { suffix?: string } = {}): {
  data: string;
  config: string;
  cache: string;
  log: string;
  temp: string;
} {
  if (typeof name !== "string") throw TypeError(`Expected a string, got ${typeof name}`);
  let suffixed = name;
  if (suffix) suffixed += `-${suffix}`;
  if (process.platform === "darwin") return darwinEnvPaths(suffixed);
  if (process.platform === "win32") return win32EnvPaths(suffixed);
  return xdgEnvPaths(suffixed);
}

/** xtn（@75283-75287）：字符串 hash（djb2 变体，32 位有符号）。 */
export function hashCliString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index++) hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  return hash;
}

/** KQr（@75288）：CLI 的 env-paths（"claude-cli" + 默认 "nodejs" 后缀）。 */
export const CLI_ENV_PATHS = buildEnvPaths("claude-cli");

/** Atn（@75289-75291）：<pasted_content> 闭合标签（带换行）。 */
function closingPastedContentTag(id: string): string {
  return `</pasted_content id="${id}">
`;
}

/** Ttn（@75292-75299）：4 字符小写十六进制 id 判定。 */
function isHex4PastedId(candidate: string): boolean {
  if (candidate.length !== 4) return false;
  for (let index = 0; index < candidate.length; index++) {
    const code = candidate.charCodeAt(index);
    if (!((code >= 48 && code <= 57) || (code >= 97 && code <= 102))) return false;
  }
  return true;
}

/** ktn 的产出段：文本段或 pasted-content 块。 */
export type PastedContentSegment = { kind: "text"; text: string } | { kind: "block"; id: string; body: string; raw: string };

/**
 * ktn（@75300-75352）：<pasted_content id="xxxx"> 块解析。
 * 逐字还原：开标签定位（20 = '<pasted_content id="'.length）、id 校验、`">\n` 校验、
 * 闭合标签查找（\n + 闭合标签，从 a-1 起）、开标签前至多 2 个换行回退、
 * 块尾至多 2 个换行跳过；未闭合即止。
 */
export function parsePastedContentBlocks(input: string): PastedContentSegment[] {
  const segments: PastedContentSegment[] = [];
  let cursor = 0;
  let searchFrom = 0;
  for (;;) {
    const openIndex = input.indexOf('<pasted_content id="', searchFrom);
    if (openIndex === -1) break;
    const idStart = openIndex + 20;
    const id = input.slice(idStart, idStart + 4);
    if (!isHex4PastedId(id) || !input.startsWith(`">
`, idStart + 4)) {
      searchFrom = idStart;
      continue;
    }
    const bodyStart = idStart + 4 + 3;
    const closingTag = closingPastedContentTag(id).slice(0, -1);
    const closeNewlineIndex = input.indexOf(
      `
${closingTag}`,
      bodyStart - 1,
    );
    const closeIndex = closeNewlineIndex + 1;
    if (closeIndex === 0) break;
    let textEnd = openIndex;
    for (let trim = 0; trim < 2 && textEnd > cursor && input[textEnd - 1] === "\n"; trim++) textEnd--;
    if (textEnd > cursor) segments.push({ kind: "text", text: input.slice(cursor, textEnd) });
    cursor = closeIndex + closingTag.length;
    for (let trim = 0; trim < 2 && input[cursor] === "\n"; trim++) cursor++;
    segments.push({ kind: "block", id: id, body: input.slice(bodyStart, closeIndex - 1), raw: input.slice(textEnd, cursor) });
    searchFrom = cursor;
  }
  if (cursor < input.length) segments.push({ kind: "text", text: input.slice(cursor) });
  return segments;
}

/** Rtn（@75353-75358）：剥离 pasted-content 标记，保留文本与块体拼接。 */
export function stripPastedContentBlocks(input: string): string {
  const segments = parsePastedContentBlocks(input);
  if (segments.length === 1 && segments[0].kind === "text") return input;
  return segments.map((segment) => (segment.kind === "text" ? segment.text : segment.body)).join("");
}

/** Otn（@75358）："&lt;system-reminder&gt;"（原样 "<system-reminder>"）。 */
export const SYSTEM_REMINDER_OPEN_TAG = "<system-reminder>";

/** qQr（@75359）：去掉结尾 ">" 的前缀（"<system-reminder"）。 */
export const SYSTEM_REMINDER_PREFIX = SYSTEM_REMINDER_OPEN_TAG.slice(0, -1);

// ============================================================================
// 遥测流量档位（@75360-75372）
// ============================================================================

/** 流量档位三档。 */
export type CliTrafficTier = "essential-traffic" | "no-telemetry" | "default";

/** Ptn（@75360-75369）：流量档位（CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC / DISABLE_TELEMETRY / DO_NOT_TRACK）。 */
export function getCliTrafficTier(): CliTrafficTier {
  if (process.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC) return "essential-traffic";
  if (process.env.DISABLE_TELEMETRY) return "no-telemetry";
  if (isTruthyCliEnv(process.env.DO_NOT_TRACK)) return "no-telemetry";
  return "default";
}

/** Itn（@75370-75372）：是否仅必要流量。 */
export function isEssentialTrafficOnly(): boolean {
  return getCliTrafficTier() === "essential-traffic";
}

// ============================================================================
// env 代理消费点（@77138-77191）
// ============================================================================

/** esbuild __export 展开语义：{...表} 触发各名称的 getter，得到 名称 → spec 实例。 */
function materializeEnvTable(registry: CliEnvNameRegistry): Record<string, CliEnvSpec<unknown>> {
  const materialized: Record<string, CliEnvSpec<unknown>> = {};
  for (const [name, getter] of Object.entries(registry)) materialized[name] = getter() as CliEnvSpec<unknown>;
  return materialized;
}

/** awn（@77138）：8 张名称注册表合并（顺序照录 p1e/b1e/_1e/m1e/y1e/h1e/f1e/g1e）。 */
export const CLI_MERGED_ENV_TABLE: Record<string, CliEnvSpec<unknown>> = {
  ...materializeEnvTable(AUTH_ENV_NAME_REGISTRY),
  ...materializeEnvTable(ENDPOINT_ENV_NAME_REGISTRY),
  ...materializeEnvTable(MODEL_ENV_NAME_REGISTRY),
  ...materializeEnvTable(FEATURE_FLAG_ENV_NAME_REGISTRY),
  ...materializeEnvTable(NETWORK_ENV_NAME_REGISTRY),
  ...materializeEnvTable(ENVIRONMENT_DETECT_ENV_NAME_REGISTRY),
  ...materializeEnvTable(TELEMETRY_ENV_NAME_REGISTRY),
  ...materializeEnvTable(BEHAVIOR_ENV_NAME_REGISTRY),
};

/** lwn（@77139）：代理实例 → 环境表 的 WeakMap。 */
const envProxyTableCache = new WeakMap<object, Record<string, CliEnvSpec<unknown>>>();

/** 对外别名（lwn → envProxyTableCache）。 */
export { envProxyTableCache };

/**
 * cwn（@77142-77151）：单 env 变量的缓存 getter——初值用代理实例对象作哨兵，
 * process.env 值变化才重解析。
 */
function createCachedEnvGetter(envName: string, spec: CliEnvSpec<unknown>, sentinel: object): () => unknown {
  let lastRaw: object | string | undefined = sentinel;
  let cached: unknown;
  return () => {
    const raw = process.env[envName];
    if (raw !== lastRaw) {
      cached = spec.parse(raw);
      lastRaw = raw;
    }
    return cached;
  };
}

/** mN（@77153-77155）：键是否为本表的 env spec 键。 */
function hasOwnEnvSpec(table: Record<string, CliEnvSpec<unknown>>, key: string | symbol): boolean {
  return typeof key === "string" && Object.hasOwn(table, key);
}

/** D7 产物形态面（env spec 键经 Proxy 动态提供，set/unset 为定义属性）。 */
export interface CliEnvProxy {
  set(name: string, value: string | boolean | number): void;
  unset(name: string): void;
  [key: string]: unknown;
}

/**
 * D7（@77157-77191）：env 代理工厂。
 * - handler.get：spec 键 → cwn 缓存 getter（receiver === instance 时在实例上落 own getter）；
 *   非 spec 键 → Reflect.get 透传。
 * - handler.set：spec 键拒绝写入（ Reflect.set 仅对非 spec 键）。
 * - handler.has：spec 键恒真。
 * - base 方法经一层包装保持 this 指向代理实例；spec 键的 base 描述符被跳过。
 * - 实例挂 set（hJt 序列化写回 process.env）与 unset（delete process.env[name]）。
 */
function createCliEnvProxy(table: Record<string, CliEnvSpec<unknown>>, base: object | null): CliEnvProxy {
  let instance: object;
  const proxy = new Proxy(Object.create(base && Object.getPrototypeOf(base)) as object, {
    get: (target, key, receiver) => {
      if (!hasOwnEnvSpec(table, key)) return Reflect.get(target, key, receiver);
      const getter = createCachedEnvGetter(key as string, table[key as string], instance);
      if (receiver === instance) Object.defineProperty(instance, key, { get: getter, configurable: true });
      return getter();
    },
    set: (target, key, value, receiver) => !hasOwnEnvSpec(table, key) && Reflect.set(target, key, value, receiver),
    has: (target, key) => hasOwnEnvSpec(table, key) || Reflect.has(target, key),
  });
  const shadow = Object.create(proxy);
  const baseDescriptors: Record<string, PropertyDescriptor> =
    base === null ? {} : (Object.getOwnPropertyDescriptors(base) as Record<string, PropertyDescriptor>);
  for (const [key, descriptor] of Object.entries(baseDescriptors)) {
    if (hasOwnEnvSpec(table, key)) continue;
    Object.defineProperty(
      shadow,
      key,
      typeof descriptor.value === "function"
        ? {
            ...descriptor,
            value: {
              [key](...args: unknown[]) {
                return Reflect.apply(Reflect.get(base as object, key), this, args);
              },
            }[key],
          }
        : descriptor,
    );
  }
  instance = Object.create(shadow) as object;
  envProxyTableCache.set(instance, table);
  Object.defineProperties(instance, {
    set: {
      value: (name: string, value: string | boolean | number) => {
        process.env[name] = serializeCliEnvValue(value);
      },
    },
    unset: {
      value: (name: string) => {
        delete process.env[name];
      },
    },
  });
  return instance as CliEnvProxy;
}

/** MT（@77192）：主 env 代理（合并表 + MN base）。 */
export const MT = createCliEnvProxy(CLI_MERGED_ENV_TABLE, MN);

/** 对外别名（MT → cliEnv）。 */
export { MT as cliEnv };

/** uwn（@77193）/ VQr（@77194）：空表、无 base 的 env 代理。 */
const CLI_EMPTY_ENV_TABLE_A: Record<string, CliEnvSpec<unknown>> = {};
export const VQr = createCliEnvProxy(CLI_EMPTY_ENV_TABLE_A, null);

/** dwn（@77195）/ YQr（@77196）：第二个空表代理。 */
const CLI_EMPTY_ENV_TABLE_B: Record<string, CliEnvSpec<unknown>> = {};
export const YQr = createCliEnvProxy(CLI_EMPTY_ENV_TABLE_B, null);
