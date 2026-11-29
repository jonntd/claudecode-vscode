/**
 * 系统信息聚合（$C/Sye/hye/fye/TP 模块）：Bun.which 封装、WSLInterop/dockerenv 探测、
 * 全局配置文件路径、包管理器/运行时/构建工具探测、终端识别、JetBrains IDE 名单、
 * 部署环境识别、Conductor/Windsurf 检测、jC 系统信息对象。
 *
 * 来源：vendor/bundle.pretty.js 17226-17692
 *   - [17226-17240]  fye/hye 模块 + mye → isDirentUnknownKind
 *   - [17246-17268]  ryt/gye/oyt + mK/FC + $C 模块装配（Bun.which 封装）
 *   - [17265-17287]  BC/_ye/yye/bye + Sye 模块装配（WSLInterop/dockerenv/hypervisor）
 *   - [17288-17412]  iyt/Eye/syt/lb/ayt/lyt/uyt/dyt/pyt/fyt/myt/hyt/gyt
 *   - [17413-17459]  _yt → detectTerminal（终端识别级联）
 *   - [17460-17536]  Aye → SystemInfoState（每 host 状态袋 + prime）
 *   - [17537-17585]  HC/byt/Syt/Tye（部署环境级联 + SSH 判定）
 *   - [17595-17692]  TP 模块装配（wye/ru/Cye/ou、vye 构建工具名单、cyt 超时、
 *                     xye JetBrains 名单、yyt 记忆体、jC 系统信息对象）
 *   - 注：17693 起 kye 模块为另一批次内容。
 *
 * 原始压缩符号 → 新命名对照表：
 *   mye  → isDirentUnknownKind
 *   ryt  → filterPathsInsideCwd
 *   gye  → bunWhich               （$C 模块）
 *   oyt  → resolveWin32PathOutsideCwd
 *   mK   → whichProgramAsync
 *   FC   → bunWhichAlias（gye 的模块级引用；$C 装配时赋值）
 *   BC   → skipLinuxContainerProbes
 *   _ye  → wslInteropExistsSync
 *   yye  → readHypervisorUuidSync
 *   bye  → dockerenvExistsSync
 *   iyt  → getGlobalClaudeFile
 *   Eye  → getDefaultClaudeFile
 *   syt  → probeInternalNetworkAccess
 *   lb   → hasProgram
 *   ayt  → detectPackageManagers
 *   lyt  → detectRuntimes
 *   uyt  → isAppInstallerLink
 *   dyt  → isScannablePath
 *   pyt  → scanPathForBuildTools
 *   fyt  → detectBuildTools
 *   myt  → isNpmFromWindowsPathImpl
 *   hyt  → isConductor
 *   gyt  → isWindsurfLikeText
 *   _yt  → detectTerminal
 *   Aye  → SystemInfoState
 *   HC   → systemState（yyt.of(Hn().host)）
 *   byt  → detectDeploymentEnvironment
 *   Syt  → deploymentEnvironmentFromHost
 *   Tye  → isSshSession
 *   jC   → systemInfo
 *   vye  → BUILD_TOOL_CANDIDATES
 *   cyt  → BUILD_TOOL_SCAN_TIMEOUT_MS（1000）
 *   xye  → JETBRAINS_IDE_NAMES
 *   yyt  → systemStateMemo
 *   jn   → isDisklessSession（src/core/sessionContext）
 *   $t   → syncFs（./platformInfo 本地近似）
 *   Ms   → cachedConfigDir（src/core/stringSanitize）
 *   JO   → oauthFileSuffix（./oauthConfig）
 *   fy   → isInsideWindowsAliasDir（src/core/pathSafety）
 *   Ed   → containsParentSegment（src/core/pathSafety）
 *   uw   → isSpecialScanPath（本地近似，见函数注释）
 *   JH   → isUnsafeToScan（本地近似，见函数注释）
 *   ao   → dedupe（src/core/interactionTracker）
 *   xt   → isTruthyEnvValue（src/core/envBooleans）
 *   aoe  → isBunRuntime（src/core/runtimeDetection）
 *   _t   → getPlatformKind（./platformInfo）
 *   lt   → PerHostContext（src/core/perHostContext）
 *   Hn   → getSessionContext（src/core/sessionContext）
 *   Sd   → promiseTimeoutRace（本地还原 @283-291）
 *   Cnt  → rejectWithError（本地还原 @279-281）
 */

import * as fsSync from "fs";
import { access, readdir, readFile, readlink } from "fs/promises";
import * as os from "os";
import * as path from "path";
import { PerHostContext } from "../core/perHostContext";
import { containsParentSegment, isInsideWindowsAliasDir, isUncOrDevicePrefixedPath, isWslPathOnWindows } from "../core/pathSafety";
import { isTruthyEnvValue } from "../core/envBooleans";
import { dedupe } from "../core/interactionTracker";
import { isBunRuntime } from "../core/runtimeDetection";
import { getSessionContext, isDisklessSession } from "../core/sessionContext";
import { cachedConfigDir } from "../core/stringSanitize";
import { oauthFileSuffix } from "./oauthConfig";
import { getPlatformKind, syncFs } from "./platformInfo";

/** Bun 运行时全局（bundle 以 Bun.which 解析程序路径；@types/bun 未安装，最小声明）。 */
declare const Bun: { which(name: string): string | null };

/**
 * mye（@17229-17239）：dirent 是否不属于任何已知类型
 * （非目录/文件/符号链接/FIFO/socket/块设备/字符设备）。
 */
export function isDirentUnknownKind(entry: fsSync.Dirent): boolean {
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

// ============================================================================
// $C 模块：Bun.which 封装（@17246-17268）
// ============================================================================

/** ryt（@17246-17249）：过滤掉落在 cwd 的 WindowsApps 别名树内的候选路径（fy）。 */
function filterPathsInsideCwd(paths: string[]): string[] {
  const cwd = process.cwd();
  return paths.filter((p) => !isInsideWindowsAliasDir(p, cwd));
}

/** gye（@17250-17252）：Bun.which 封装（win32 下剔除别名树命中）。 */
export function bunWhich(name: string): string | null {
  return resolveWin32PathOutsideCwd(name, Bun.which(name));
}

/** oyt（@17253-17258）：结果为空/非 win32/名称本身为绝对路径 → 原样；否则过滤后取首个。 */
function resolveWin32PathOutsideCwd(name: string, resolved: string | null): string | null {
  if (!resolved || process.platform !== "win32" || path.isAbsolute(name)) return resolved;
  return filterPathsInsideCwd([resolved])[0] ?? null;
}

/** mK（@17261）：whichProgramAsync（lb 的异步直通）。 */
const whichProgramAsync = async (name: string): Promise<string | null> => bunWhich(name);

/** FC（@17262/@17267，$C 装配）：gye 的模块级别名（myt 使用）。 */
const bunWhichAlias = bunWhich;

// ============================================================================
// Sye 模块：Linux 容器/WSL 探测（@17265-17287）
// ============================================================================

/** BC（@17265-17267）：非 linux 或 diskless 会话 → 跳过容器探测。 */
function skipLinuxContainerProbes(): boolean {
  return process.platform !== "linux" || isDisklessSession();
}

/** _ye（@17268-17271）：WSLInterop binfmt 入口是否存在。 */
export function wslInteropExistsSync(): boolean {
  if (skipLinuxContainerProbes()) return false;
  return syncFs().existsSync("/proc/sys/fs/binfmt_misc/WSLInterop");
}

/** yye（@17272-17282）：hypervisor UUID（trim + 小写）；非 linux/diskless 或失败 → undefined。 */
export function readHypervisorUuidSync(): string | undefined {
  if (skipLinuxContainerProbes()) return;
  try {
    return syncFs().readFileSync("/sys/hypervisor/uuid", { encoding: "utf8" }).trim().toLowerCase();
  } catch {
    return;
  }
}

/** bye（@17283-17285）：/.dockerenv 是否存在。 */
export function dockerenvExistsSync(): boolean {
  if (skipLinuxContainerProbes()) return false;
  return syncFs().existsSync("/.dockerenv");
}

// ============================================================================
// 全局配置文件与程序探测（@17288-17389）
// ============================================================================

/**
 * iyt（@17288-17297）：全局配置文件路径。
 * diskless → 默认路径；否则配置目录下的 .config.json 覆盖文件
 * （非空文件，或可写（mode & 146）且默认文件不存在）优先。
 */
export function getGlobalClaudeFile(): string {
  if (isDisklessSession()) return getDefaultClaudeFile();
  const overrideFile = path.join(cachedConfigDir(), ".config.json");
  const defaultFile = getDefaultClaudeFile();
  try {
    const stats = syncFs().statSync(overrideFile);
    if (stats.isFile() && (stats.size > 0 || (stats.mode & 146) !== 0 && !syncFs().existsSync(defaultFile))) {
      return overrideFile;
    }
  } catch {}
  return defaultFile;
}

/** Eye（@17298-17300）：默认全局配置文件 `.claude<JO()>.json`（CLAUDE_CONFIG_DIR 或 homedir）。 */
export function getDefaultClaudeFile(): string {
  const fileName = `.claude${oauthFileSuffix()}.json`;
  return path.join(process.env.CLAUDE_CONFIG_DIR || os.homedir(), fileName);
}

/** syt（@17302-17304）：内网探测占位（恒 null；TP 装配时接入 jC.probeInternalNetworkAccess）。 */
export async function probeInternalNetworkAccess(): Promise<null> {
  return null;
}

/** lb（@17305-17310）：程序是否可解析（Bun.which 封装；异常按 false）。 */
async function hasProgram(name: string): Promise<boolean> {
  try {
    return !!(await whichProgramAsync(name));
  } catch {
    return false;
  }
}

/** ayt（@17312-17318）：包管理器探测（npm → yarn → pnpm）。 */
async function detectPackageManagers(): Promise<string[]> {
  const found: string[] = [];
  if (await hasProgram("npm")) found.push("npm");
  if (await hasProgram("yarn")) found.push("yarn");
  if (await hasProgram("pnpm")) found.push("pnpm");
  return found;
}

/** lyt（@17319-17325）：运行时探测（bun → deno → node）。 */
async function detectRuntimes(): Promise<string[]> {
  const found: string[] = [];
  if (await hasProgram("bun")) found.push("bun");
  if (await hasProgram("deno")) found.push("deno");
  if (await hasProgram("node")) found.push("node");
  return found;
}

/** uyt（@17326-17332）：WindowsApps 的 .appinstaller 重定向链接判定。 */
async function isAppInstallerLink(p: string): Promise<boolean> {
  try {
    return /appinstaller/i.test(await readlink(p));
  } catch {
    return false;
  }
}

/**
 * [还原省略] uw（@584-586 → isSpecialScanPath）：原实现组合 winpath 分类器
 * py/qp/J0/Tnt/dy/pa（设备命名空间、UNC、WSL UNC、保留名等，属 winpath 批次）；
 * 本文件以可见的主要分支近似：UNC/设备前缀与 WSL 路径。
 */
function isSpecialScanPath(p: string): boolean {
  return isUncOrDevicePrefixedPath(p) || isWslPathOnWindows(p);
}

/**
 * [还原省略] JH（@8282-8286 → isUnsafeToScan）：原实现为 Ed/uw 前置检查 +
 * 完整 lstat 安全遍历（kw/Eit，检测 autofs/网络挂载等，属路径安全批次）；
 * 本文件仅保留词法前置检查（`..` 段与特殊路径），遍历部分以 false 放行。
 */
async function isUnsafeToScan(p: string): Promise<boolean> {
  return containsParentSegment(p) || isSpecialScanPath(p);
}

/** dyt（@17333-17336）：目录是否可扫描（非空串/特殊路径/含 `..`，且非"不安全"）。 */
async function isScannablePath(p: string): Promise<boolean> {
  if (p === "" || isSpecialScanPath(p) || containsParentSegment(p)) return false;
  return !(await isUnsafeToScan(path.resolve(p)));
}

/** pyt（@17337-17382）：PATH 扫描构建工具（win32 走 PATHEXT + WindowsApps 排除）。 */
async function scanPathForBuildTools(candidates: readonly string[], found: Set<string>): Promise<void> {
  const isWindows = getPlatformKind() === "windows";
  const candidateSet = new Set(candidates);
  const pathExt = isWindows
    ? (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").toLowerCase().split(";").filter(Boolean)
    : [];
  const pathDirs = dedupe(
    (process.env.PATH ?? "")
      .split(path.delimiter)
      .map((dir) => dir.replace(/^"|"$/g, ""))
      .filter(Boolean),
  );
  await Promise.all(
    pathDirs.map(async (dir) => {
      if (!(await isScannablePath(dir))) return;
      let entries: fsSync.Dirent[];
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      const isWindowsAppsDir = isWindows && /[\\/]microsoft[\\/]windowsapps[\\/]?$/i.test(dir);
      for (const entry of entries) {
        if (entry.isDirectory()) continue;
        let name = entry.name;
        if (isWindows) {
          const lowered = name.toLowerCase();
          const dot = lowered.lastIndexOf(".");
          if (dot <= 0 || !pathExt.includes(lowered.slice(dot))) continue;
          name = lowered.slice(0, dot);
        }
        if (!candidateSet.has(name) || found.has(name)) continue;
        if (isWindows) {
          if (isWindowsAppsDir && (await isAppInstallerLink(path.join(dir, entry.name)))) continue;
        } else {
          const entryPath = path.join(dir, entry.name);
          if ((entry.isSymbolicLink() || isDirentUnknownKind(entry)) && (await isUnsafeToScan(path.resolve(entryPath)))) continue;
          try {
            await access(entryPath, fsSync.constants.X_OK);
          } catch {
            continue;
          }
        }
        found.add(name);
      }
    }),
  );
}

/** Cnt（@279-281）：超时回调——以 Error(message) 拒绝。 */
function rejectWithError(reject: (reason: Error) => void, message: string): void {
  reject(Error(message));
}

/** Sd（@283-291）：Promise 超时竞速（超时以 Error(message) 拒绝，结束后清定时器）。 */
function promiseTimeoutRace<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(rejectWithError, timeoutMs, reject, timeoutMessage);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/** fyt（@17383-17389）：构建工具探测（1s 超时；超时/失败按已收集结果返回）。 */
async function detectBuildTools(): Promise<string[]> {
  const found = new Set<string>();
  try {
    await promiseTimeoutRace(scanPathForBuildTools(BUILD_TOOL_CANDIDATES, found), BUILD_TOOL_SCAN_TIMEOUT_MS, "build tool PATH scan timed out");
  } catch {}
  return BUILD_TOOL_CANDIDATES.filter((name) => found.has(name));
}

// ============================================================================
// 终端/宿主识别（@17390-17459）
// ============================================================================

/** myt（@17390-17399）：WSL 中 npm 是否来自 Windows 挂载（/mnt/c/ 前缀）。 */
function isNpmFromWindowsPathImpl(state: SystemInfoState): boolean {
  try {
    if (!state.isWslEnvironment()) return false;
    const npmPath = bunWhichAlias("npm");
    if (npmPath === null) return false;
    return npmPath.startsWith("/mnt/c/");
  } catch {
    return false;
  }
}

/** hyt（@17400-17402）：是否 Conductor 宿主（__CFBundleIdentifier === "com.conductor.app"）。 */
export function isConductor(): boolean {
  return process.env.__CFBundleIdentifier === "com.conductor.app";
}

/** gyt（@17403-17412）：文本是否指示 Windsurf/Devin 宿主。 */
function isWindsurfLikeText(text: string): boolean {
  const lowered = text.toLowerCase();
  return (
    lowered.includes("windsurf") ||
    lowered.includes("devin.app") ||
    lowered.includes("devin desktop") ||
    lowered.includes("devin-desktop") ||
    /appdata[\\/]local[\\/](programs[\\/])?devin[\\/]/.test(lowered)
  );
}

/** _yt（@17413-17459）：终端识别级联（顺序忠实）。 */
export function detectTerminal(): string | null {
  if (process.env.CURSOR_TRACE_ID) return "cursor";
  const askpassMain = process.env.VSCODE_GIT_ASKPASS_MAIN?.toLowerCase() ?? "";
  if (askpassMain.includes("cursor")) return "cursor";
  if (isWindsurfLikeText(askpassMain)) return "windsurf";
  if (askpassMain.includes("antigravity")) return "antigravity";
  const bundleId = process.env.__CFBundleIdentifier?.toLowerCase();
  if (bundleId?.includes("vscodium")) return "codium";
  if (bundleId?.includes("windsurf") || bundleId?.includes("devin")) return "windsurf";
  if (bundleId?.includes("com.google.android.studio")) return "androidstudio";
  if (bundleId) {
    for (const ide of JETBRAINS_IDE_NAMES) if (bundleId.includes(ide)) return ide;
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
    return process.env.TERM;
  }
  if (!process.stdout.isTTY) return "non-interactive";
  return null;
}

// ============================================================================
// Aye：每 host 系统信息状态袋（@17460-17536）
// ============================================================================

/** SystemInfoState 的可注入数据源（yyt 注入 Sye 的三个同步探测）。 */
export interface SystemInfoSources {
  wslInteropExistsSync(): boolean;
  readHypervisorUuidSync(): string | undefined;
  dockerenvExistsSync(): boolean;
}

/**
 * Aye（@17460-17536）：每 host 系统信息状态袋。
 * primed* 为 prime() 的异步预热结果；fallback* 为同步惰性结果。
 */
export class SystemInfoState {
  sources: SystemInfoSources;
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

  constructor(sources: SystemInfoSources) {
    this.sources = sources;
  }

  /** getGlobalClaudeFile（@17474-17476）：惰性解析全局配置文件路径。 */
  getGlobalClaudeFile(): string {
    return (this.globalClaudeFile ??= getGlobalClaudeFile());
  }

  /** seedGlobalClaudeFile（@17477-17480）：外部注入（seeded/unchanged/conflict）。 */
  seedGlobalClaudeFile(value: string): "seeded" | "unchanged" | "conflict" {
    if (this.globalClaudeFile === undefined) return ((this.globalClaudeFile = value), "seeded");
    return this.globalClaudeFile === value ? "unchanged" : "conflict";
  }

  /** getPackageManagers（@17481-17483）：惰性包管理器探测。 */
  getPackageManagers(): Promise<string[]> {
    return (this.packageManagers ??= detectPackageManagers());
  }

  /** getRuntimes（@17484-17486）：惰性运行时探测。 */
  getRuntimes(): Promise<string[]> {
    return (this.runtimes ??= detectRuntimes());
  }

  /** getDetectedBuildTools（@17487-17489）：惰性构建工具探测。 */
  getDetectedBuildTools(): Promise<string[]> {
    return (this.detectedBuildTools ??= detectBuildTools());
  }

  /** isWslEnvironment（@17490-17492）：primed → 同步 fallback（仅 linux）→ false。 */
  isWslEnvironment(): boolean {
    return (this.wslEnvironment ??=
      this.primedWslInteropExists ??
      (process.platform === "linux" ? (this.fallbackWslInteropExists ??= this.sources.wslInteropExistsSync()) : false));
  }

  /** isNpmFromWindowsPath（@17493-17495）。 */
  isNpmFromWindowsPath(): boolean {
    return (this.npmFromWindowsPath ??= isNpmFromWindowsPathImpl(this));
  }

  /** hypervisorUuid（@17496-17498）：primed 优先，fallback 缺省为 ""。 */
  hypervisorUuid(): string {
    return this.primedHypervisorUuid ?? (this.fallbackHypervisorUuid ??= this.sources.readHypervisorUuidSync() ?? "");
  }

  /** isDockerenvPresent（@17499-17501）。 */
  isDockerenvPresent(): boolean {
    return this.primedDockerenvExists ?? (this.fallbackDockerenvExists ??= this.sources.dockerenvExistsSync());
  }

  /** detectDeploymentEnvironment（@17502-17504）。 */
  detectDeploymentEnvironment(): string {
    return (this.deploymentEnvironment ??= deploymentEnvironmentFromHost(this));
  }

  /**
   * prime（@17505-17534）：并发预热 WSLInterop/hypervisor UUID/dockerenv（仅 linux 非 diskless），
   * 成功后重置 wslEnvironment/npmFromWindowsPath/deploymentEnvironment。
   */
  async prime(): Promise<void> {
    if (this.primedWslInteropExists !== undefined || skipLinuxContainerProbes()) return;
    const [wslInterop, hypervisorUuid, dockerenv] = await Promise.all([
      access("/proc/sys/fs/binfmt_misc/WSLInterop").then(
        () => true,
        () => false,
      ),
      readFile("/sys/hypervisor/uuid", { encoding: "utf8" }).then(
        (value) => value.trim().toLowerCase(),
        () => {
          return;
        },
      ),
      access("/.dockerenv").then(
        () => true,
        () => false,
      ),
    ]);
    ((this.primedWslInteropExists = wslInterop),
      (this.primedHypervisorUuid = hypervisorUuid ?? ""),
      (this.primedDockerenvExists = dockerenv),
      (this.wslEnvironment = undefined),
      (this.npmFromWindowsPath = undefined),
      (this.deploymentEnvironment = undefined));
  }
}

// ============================================================================
// 部署环境识别（@17537-17585）
// ============================================================================

/** yyt（@17686，TP 装配）：每 host 系统信息记忆体。 */
const systemStateMemo = new PerHostContext<SystemInfoState>(
  () =>
    new SystemInfoState({
      wslInteropExistsSync: wslInteropExistsSync,
      readHypervisorUuidSync: readHypervisorUuidSync,
      dockerenvExistsSync: dockerenvExistsSync,
    }),
);

/** HC（@17537-17539）：当前 host 的系统信息状态袋（yyt.of(Hn().host)）。 */
export function systemState(): SystemInfoState {
  return systemStateMemo.of(getSessionContext().host);
}

/** byt（@17540-17542）：部署环境识别入口。 */
export function detectDeploymentEnvironment(): string {
  return systemState().detectDeploymentEnvironment();
}

/** Syt（@17543-17582）：部署环境级联（顺序逐条忠实）。 */
function deploymentEnvironmentFromHost(state: SystemInfoState): string {
  if (isTruthyEnvValue(process.env.CODESPACES)) return "codespaces";
  if (process.env.GITPOD_WORKSPACE_ID) return "gitpod";
  if (isTruthyEnvValue(process.env.CODER) || process.env.CODER_WORKSPACE_NAME) return "coder";
  if (isTruthyEnvValue(process.env.DEVPOD) || process.env.DEVPOD_WORKSPACE_UID) return "devpod";
  if (process.env.DAYTONA_WS_ID) return "daytona";
  if (isTruthyEnvValue(process.env.GOOGLE_CLOUD_WORKSTATIONS)) return "gcp-cloud-workstations";
  if (process.env.C9_PID || process.env.C9_USER) return "aws-cloud9";
  if (process.env.REPL_ID || process.env.REPL_SLUG) return "replit";
  if (process.env.PROJECT_DOMAIN) return "glitch";
  if (isTruthyEnvValue(process.env.VERCEL)) return "vercel";
  if (process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_SERVICE_NAME) return "railway";
  if (isTruthyEnvValue(process.env.RENDER)) return "render";
  if (isTruthyEnvValue(process.env.NETLIFY)) return "netlify";
  if (process.env.DYNO) return "heroku";
  if (process.env.FLY_APP_NAME || process.env.FLY_MACHINE_ID) return "fly.io";
  if (isTruthyEnvValue(process.env.CF_PAGES)) return "cloudflare-pages";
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
  if (isTruthyEnvValue(process.env.GITHUB_ACTIONS)) return "github-actions";
  if (isTruthyEnvValue(process.env.GITLAB_CI)) return "gitlab-ci";
  if (process.env.CIRCLECI) return "circleci";
  if (process.env.BUILDKITE) return "buildkite";
  if (isTruthyEnvValue(process.env.CI)) return "ci";
  if (process.env.KUBERNETES_SERVICE_HOST) return "kubernetes";
  if (state.isDockerenvPresent()) return "docker";
  if (systemInfo.platform === "darwin") return "unknown-darwin";
  if (systemInfo.platform === "linux") return "unknown-linux";
  if (systemInfo.platform === "win32") return "unknown-win32";
  return "unknown";
}

/** Tye（@17583-17585）：是否 SSH 会话。 */
export function isSshSession(): boolean {
  return !!(process.env.SSH_CONNECTION || process.env.SSH_CLIENT || process.env.SSH_TTY);
}

// ============================================================================
// TP 模块装配（@17595-17692）
// ============================================================================

/** vye（@17609-17648）：构建工具探测候选（38 项，顺序忠实）。 */
const BUILD_TOOL_CANDIDATES: readonly string[] = [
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

/** cyt（@17650）：构建工具 PATH 扫描超时（毫秒）。 */
const BUILD_TOOL_SCAN_TIMEOUT_MS = 1000;

/** xye（@17652-17669）：JetBrains IDE 名单（16 项，顺序忠实）。 */
const JETBRAINS_IDE_NAMES: readonly string[] = [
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

/**
 * jC（@17671-17690）：进程级系统信息对象（跨批消费入口；字段顺序忠实）。
 * platform 的三目与 bundle 一致（win32/darwin 原样，其余归为 linux）。
 */
export const systemInfo = {
  probeInternalNetworkAccess: probeInternalNetworkAccess,
  isCI: isTruthyEnvValue(process.env.CI),
  platform: (["win32", "darwin"].includes(process.platform) ? process.platform : "linux") as NodeJS.Platform,
  arch: process.arch,
  nodeVersion: process.version,
  terminal: detectTerminal(),
  isSSH: isSshSession,
  getPackageManagers(): Promise<string[]> {
    return systemState().getPackageManagers();
  },
  getRuntimes(): Promise<string[]> {
    return systemState().getRuntimes();
  },
  isRunningWithBun: isBunRuntime,
  isWslEnvironment(): boolean {
    return systemState().isWslEnvironment();
  },
  isNpmFromWindowsPath(): boolean {
    return systemState().isNpmFromWindowsPath();
  },
  isConductor: isConductor,
  detectDeploymentEnvironment: detectDeploymentEnvironment,
};
