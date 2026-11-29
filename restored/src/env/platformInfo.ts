/**
 * 平台识别（cye/Ar 模块）：macos/windows/wsl/linux 判定、WSL 版本、macOS 大版本、/etc/os-release。
 *
 * 来源：vendor/bundle.pretty.js 17087-17224
 *   - [17087-17089]  sye → procVersionReadsDisabled（测试开关读取）
 *   - [17090-17095]  aye 模块装配（eyt = Ds({value:!1}, reset)；Wp 为空占位 init）
 *   - [17096-17104]  lye → readProcVersionSync（/proc/version 小写读取）
 *   - [17105-17107]  cye 模块装配（Fr/aye）
 *   - [17109-17111]  uye → kernelIndicatesWsl
 *   - [17112-17197]  pye → PlatformInfo（kernelString/getPlatform/getWslVersion/
 *                     getMacOSMajorVersion/getLinuxDistroInfo/readLinuxDistroInfo/prime）
 *   - [17205-17214]  nyt → getPlatformInfo（单例 + sources 注入）
 *   - [17215-17217]  _t → getPlatformKind
 *   - [17219-17224]  Ar 模块装配（AP=fs/promises、dye=os；init 依赖 zn/Fr/sl/cye）
 *
 * 原始压缩符号 → 新命名对照表：
 *   sye  → procVersionReadsDisabled
 *   eyt  → procVersionState         （Ds 恒等展开的可复位状态袋）
 *   Ds   → resettableState（本地还原：bundle 内为恒等返回）
 *   Wp   → （空占位模块 init）
 *   lye  → readProcVersionSync
 *   $t   → syncFs（本地近似；原为 Fr 模块带调试探针的 fs 包装，跨批依赖）
 *   cye  → （模块 init）
 *   uye  → kernelIndicatesWsl
 *   pye  → PlatformInfo
 *   nyt  → getPlatformInfo
 *   _t   → getPlatformKind
 *   tyt  → platformInfoSingleton
 *   AP   → fsPromises、dye → os
 *   we   → logMessage（本地近似：完整日志系统 zn@8089 属其他批次，prime() 失败路径使用）
 *   to   → logError（./errorQueue）
 */

import { readFile } from "fs/promises";
import * as os from "os";
import { logError } from "./errorQueue";

/**
 * [还原省略] $t（@8444-8446）：原为 Fr 模块的同步 fs 访问器（每次调用带调试探针包装），
 * 完整实现属其他批次；本文件以 node:fs 直通近似（同 5 个调用点：existsSync/readFileSync/statSync）。
 */
import * as nodeFs from "fs";
export function syncFs(): typeof nodeFs {
  return nodeFs;
}

/** Ds（@238-240）：可复位状态袋——bundle 内为恒等返回（复位回调无接线点），按原样还原。 */
function resettableState<T>(state: T, reset: (state: T) => void): T {
  void reset;
  return state;
}

/**
 * [还原省略] we（@8089-8091）：完整日志系统（zn 模块）属其他批次。
 * 本地最小出口：有注入 sink 时走 sink；未注入且 level==="error" 时落到 console.error。
 * 仅 prime() 的 /proc/version 读取失败路径使用（level:"error"）。
 */
let loggerSink: ((message: string, options: { level: string }) => void) | null = null;
export function setLoggerSink(sink: ((message: string, options: { level: string }) => void) | null): void {
  loggerSink = sink;
}
function logMessage(message: string, options: { level?: string } = {}): void {
  const level = options.level ?? "debug";
  if (loggerSink) {
    loggerSink(message, { level });
    return;
  }
  if (level === "error") console.error(message);
}

// ============================================================================
// aye/cye 模块：/proc/version 同步读取（@17087-17107）
// ============================================================================

/** eyt（@17092-17094，aye 装配）：proc/version 读取禁用开关（默认 false；reset 置回 false）。 */
const procVersionState = resettableState({ value: false }, (state) => {
  state.value = false;
});

/** sye（@17087-17089）：是否禁用 /proc/version 读取。 */
function procVersionReadsDisabled(): boolean {
  return procVersionState.value;
}

/** lye（@17096-17104）：同步读取 /proc/version（小写）；禁用或失败 → undefined。 */
export function readProcVersionSync(): string | undefined {
  if (procVersionReadsDisabled()) return;
  try {
    return syncFs().readFileSync("/proc/version", { encoding: "utf8" }).toLowerCase();
  } catch {
    return;
  }
}

// ============================================================================
// Ar 模块：平台识别（@17109-17224）
// ============================================================================

/** 平台识别结果五档。 */
export type PlatformKind = "macos" | "windows" | "wsl" | "linux" | "unknown";

/** Linux 发行版信息（readLinuxDistroInfo 产物）。 */
export interface LinuxDistroInfo {
  linuxKernel: string;
  linuxDistroId?: string;
  linuxDistroVersion?: string;
}

/** PlatformInfo 的可注入数据源（nyt 注入 process/os/fs 实现）。 */
export interface PlatformInfoSources {
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  readProcVersionSync(): string | undefined;
  readProcVersion(): Promise<string>;
  osRelease(): string;
  readOsRelease(): Promise<string>;
}

/** uye（@17109-17111）：内核串是否指示 WSL（microsoft/wsl 子串）。 */
function kernelIndicatesWsl(kernel: string): boolean {
  return kernel.includes("microsoft") || kernel.includes("wsl");
}

/**
 * pye（@17112-17197）：平台识别器。
 * primed* 为 prime() 的异步预热结果；fallback* 为首次同步读取的惰性结果。
 */
export class PlatformInfo {
  sources: PlatformInfoSources;
  primedProcVersion: string | undefined;
  fallbackProcVersion: string | undefined;
  fallbackProcVersionRead = false;
  platform: PlatformKind | undefined;
  wslVersion: string | undefined | null = null;
  macOSMajorVersion: number | undefined | null = null;
  linuxDistroInfo: Promise<LinuxDistroInfo | undefined> | undefined;

  constructor(sources: PlatformInfoSources) {
    this.sources = sources;
  }

  /** kernelString（@17118-17124）：primed 优先，否则惰性同步读取一次。 */
  kernelString(): string | undefined {
    if (this.primedProcVersion !== undefined) return this.primedProcVersion;
    if (!this.fallbackProcVersionRead) {
      this.fallbackProcVersion = this.sources.readProcVersionSync();
      this.fallbackProcVersionRead = true;
    }
    return this.fallbackProcVersion;
  }

  /** getPlatform（@17125-17140）：darwin→macos、win32→windows、
   *  linux→（WSL_DISTRO_NAME/WSL_INTEROP 或内核串）→wsl/linux、其余→unknown；异常回退 unknown。 */
  getPlatform(): PlatformKind {
    if (this.platform !== undefined) return this.platform;
    try {
      if (this.sources.platform === "darwin") this.platform = "macos";
      else if (this.sources.platform === "win32") this.platform = "windows";
      else if (this.sources.platform === "linux") {
        if (this.sources.env.WSL_DISTRO_NAME || this.sources.env.WSL_INTEROP) this.platform = "wsl";
        else {
          const kernel = this.kernelString();
          this.platform = kernel !== undefined && kernelIndicatesWsl(kernel) ? "wsl" : "linux";
        }
      } else this.platform = "unknown";
    } catch (error) {
      logError(error);
      this.platform = "unknown";
    }
    return this.platform;
  }

  /** getWslVersion（@17141-17159）：wsl(\d+) 匹配 → 版本；仅 microsoft → "1"；否则 undefined。 */
  getWslVersion(): string | undefined {
    if (this.wslVersion !== null) return this.wslVersion;
    if (this.sources.platform !== "linux") {
      this.wslVersion = undefined;
      return;
    }
    const kernel = this.kernelString();
    if (kernel === undefined) {
      this.wslVersion = undefined;
      return;
    }
    const match = kernel.match(/wsl(\d+)/);
    if (match && match[1]) this.wslVersion = match[1];
    else if (kernel.includes("microsoft")) this.wslVersion = "1";
    else this.wslVersion = undefined;
    return this.wslVersion;
  }

  /** getMacOSMajorVersion（@17160-17168）：os.release() 主版本 - 9（Darwin → macOS 版本差）。 */
  getMacOSMajorVersion(): number | undefined {
    if (this.macOSMajorVersion !== null) return this.macOSMajorVersion;
    if (this.sources.platform !== "darwin") {
      this.macOSMajorVersion = undefined;
      return;
    }
    const match = this.sources.osRelease().match(/^(\d+)\./);
    this.macOSMajorVersion = match && match[1] ? parseInt(match[1], 10) - 9 : undefined;
    return this.macOSMajorVersion;
  }

  /** getLinuxDistroInfo（@17169-17171）：惰性并发读取 /etc/os-release（Promise 记忆化）。 */
  getLinuxDistroInfo(): Promise<LinuxDistroInfo | undefined> {
    return (this.linuxDistroInfo ??= this.readLinuxDistroInfo());
  }

  /** readLinuxDistroInfo（@17172-17189）：解析 ID=/VERSION_ID=（去首尾引号）。 */
  async readLinuxDistroInfo(): Promise<LinuxDistroInfo | undefined> {
    if (this.sources.platform !== "linux") return;
    const info: LinuxDistroInfo = { linuxKernel: this.sources.osRelease() };
    try {
      const contents = await this.sources.readOsRelease();
      for (const line of contents.split("\n")) {
        const match = line.match(/^(ID|VERSION_ID)=(.*)$/);
        if (match && match[1] && match[2]) {
          const value = match[2].replace(/^"|"$/g, "");
          if (match[1] === "ID") info.linuxDistroId = value;
          else info.linuxDistroVersion = value;
        }
      }
    } catch {}
    return info;
  }

  /**
   * prime（@17190-17197）：异步预热 /proc/version（仅 linux）。
   * 成功后重置 platform/wslVersion，令下次查询走 primed 值；失败记 error 日志。
   */
  async prime(): Promise<void> {
    if (this.primedProcVersion !== undefined || this.sources.platform !== "linux") return;
    try {
      const procVersion = await this.sources.readProcVersion();
      this.primedProcVersion = procVersion.toLowerCase();
    } catch (error) {
      logMessage(`Failed to read /proc/version for WSL detection: ${error}`, { level: "error" });
      return;
    }
    ((this.platform = undefined), (this.wslVersion = null));
  }
}

/** tyt（@17217）：进程级单例。 */
let platformInfoSingleton: PlatformInfo | undefined;

/**
 * nyt（@17205-17214）：平台识别单例（sources 注入 process/os/fs/promises 实现）。
 */
export function getPlatformInfo(): PlatformInfo {
  return (platformInfoSingleton ??= new PlatformInfo({
    platform: process.platform,
    env: process.env,
    readProcVersionSync: readProcVersionSync,
    readProcVersion: () => readFile("/proc/version", { encoding: "utf8" }),
    osRelease: os.release,
    readOsRelease: () => readFile("/etc/os-release", "utf8"),
  }));
}

/** _t（@17215-17217）：当前平台识别结果（跨批入口）。 */
export function getPlatformKind(): PlatformKind {
  return getPlatformInfo().getPlatform();
}
