/**
 * cliPlatformInfo —— 内嵌 CLI 平台信息（macos/windows/wsl/linux 判定、WSL 版本
 * （/proc/version）、macOS 大版本、发行版（/etc/os-release））（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [75449-75572]
 *   - [75449-75453]  Ntn/Mtn → proc/version 读取禁用开关（Ma 标记的复位状态袋）
 *   - [75454-75462]  KFe    → readProcVersionSync（/proc/version 小写读取）
 *   - [75463-75465]  P7     → kernelIndicatesWsl
 *   - [75466-75560]  qFe    → CliPlatformInfo 类（kernelString/getPlatform/getWslVersion/
 *                     getMacOSMajorVersion/getLinuxDistroInfo/readLinuxDistroInfo/prime）
 *   - [75561-75569]  Utn/Ftn → 单例 + sources 注入
 *   - [75570-75572]  _E     → getCliPlatformKind
 *
 * 与外层 src/env/platformInfo.ts（同族外层副本，来源 17087-17224）为两份独立实现：
 * 本文件不 import 外层同族，1:1 独立还原 CLI 内嵌副本。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Ntn  → procVersionReadState （Ma（markTaggedValue）标记的可复位状态袋 { value: !1 }）
 *   Mtn  → procVersionReadsDisabled
 *   KFe  → readProcVersionSync
 *   yi   → hardenedFs（./cliHardenedFs，跨批已完成模块）
 *   P7   → kernelIndicatesWsl
 *   qFe  → CliPlatformInfo
 *   Utn  → platformInfoSingleton（模块级单例槽）
 *   Ftn  → getCliPlatformInfo
 *   _E   → getCliPlatformKind
 *   Ma   → markTaggedValue（./sidecarRegistry）
 *   O7   → cliLogError（./cliErrorAggregator，@75431-75447，同批已还原）
 *   vt   → logCliMessage（本地最小出口：完整日志系统 zn 属其他批次，prime() 失败路径使用）
 *   tM   → fs/promises（readFile）；$Fe.release → os.release
 */

import { readFile } from "fs/promises";
import * as os from "os";
import { markTaggedValue } from "./sidecarRegistry";
import { hardenedFs } from "./cliHardenedFs";
import { cliLogError } from "./cliErrorAggregator";

/**
 * [还原省略] vt（@74794-74796）：完整日志系统（zn 模块）属其他批次。
 * 本地最小出口：有注入 sink 时走 sink；未注入且 level==="error" 时落到 console.error。
 * 仅 prime() 的 /proc/version 读取失败路径使用（level:"error"）。
 */
let cliLoggerSink: ((message: string, options: { level: string }) => void) | null = null;
export function setCliLoggerSink(sink: ((message: string, options: { level: string }) => void) | null): void {
  cliLoggerSink = sink;
}
function logCliMessage(message: string, options: { level?: string } = {}): void {
  const level = options.level ?? "debug";
  if (cliLoggerSink) {
    cliLoggerSink(message, { level });
    return;
  }
  if (level === "error") console.error(message);
}

/** 平台识别结果五档。 */
export type CliPlatformKind = "macos" | "windows" | "wsl" | "linux" | "unknown";

/** Linux 发行版信息（/etc/os-release 的 ID/VERSION_ID + 内核版本）。 */
export interface CliLinuxDistroInfo {
  linuxKernel: string;
  linuxDistroId?: string;
  linuxDistroVersion?: string;
}

/** Ntn（@75449-75453，Ma 标记的可复位状态袋）：proc/version 读取禁用开关（默认 false）。 */
const procVersionReadState = markTaggedValue({ value: false }, (state) => {
  state.value = false;
});

/** Mtn（@75454-75456）：是否禁用 /proc/version 读取。 */
function procVersionReadsDisabled(): boolean {
  return procVersionReadState.value;
}

/** KFe（@75457-75465）：同步读取 /proc/version（小写）；禁用或失败 → undefined。 */
export function readProcVersionSync(): string | undefined {
  if (procVersionReadsDisabled()) return;
  try {
    return (hardenedFs.readFileSync("/proc/version", { encoding: "utf8" }) as string).toLowerCase();
  } catch {
    return;
  }
}

/** P7（@75466-75468）：内核串是否指示 WSL。 */
function kernelIndicatesWsl(kernel: string): boolean {
  return kernel.includes("microsoft") || kernel.includes("wsl");
}

/** qFe 构造注入源（Ftn 装配）。 */
export interface CliPlatformInfoSources {
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  readProcVersionSync(): string | undefined;
  readProcVersion(): Promise<string>;
  osRelease(): string;
  readOsRelease(): Promise<string>;
}

/**
 * qFe（@75469-75553）：平台信息（带 primed/fallback 双层缓存）。
 * 私有字段对照：primedProcVersion（prime() 预热）/fallbackProcVersion+fallbackProcVersionRead
 * （kernelString 首用回退）/platform/wslVersion/macOSMajorVersion/linuxDistroInfo。
 */
export class CliPlatformInfo {
  sources: CliPlatformInfoSources;
  primedProcVersion: string | undefined;
  fallbackProcVersion: string | undefined;
  fallbackProcVersionRead = false;
  platform: CliPlatformKind | undefined;
  // null = 未计算（bundle 的 memo 哨兵）；undefined = 已判定"无值"。
  wslVersion: string | null | undefined = null;
  macOSMajorVersion: number | null | undefined = null;
  linuxDistroInfo: Promise<CliLinuxDistroInfo | undefined> | undefined;

  constructor(sources: CliPlatformInfoSources) {
    this.sources = sources;
  }

  /** kernelString：primed 优先，否则一次性同步回退读取。 */
  kernelString(): string | undefined {
    if (this.primedProcVersion !== undefined) return this.primedProcVersion;
    if (!this.fallbackProcVersionRead) {
      this.fallbackProcVersion = this.sources.readProcVersionSync();
      this.fallbackProcVersionRead = true;
    }
    return this.fallbackProcVersion;
  }

  /** getPlatform：darwin→macos、win32→windows；linux 按 WSL_DISTRO_NAME/WSL_INTEROP 或内核串分 wsl/linux；其余 unknown。 */
  getPlatform(): CliPlatformKind {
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
      cliLogError(error);
      this.platform = "unknown";
    }
    return this.platform;
  }

  /** getWslVersion：/wsl(\d+)/ 命中取版本号；仅含 "microsoft" 视为 WSL1；非 linux/无内核串 → undefined。 */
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

  /** getMacOSMajorVersion：os.release() 主版本号 - 9（Darwin→macOS 映射）；非 darwin → undefined。 */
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

  /** getLinuxDistroInfo：Promise 级 memo（??= readLinuxDistroInfo()）。 */
  getLinuxDistroInfo(): Promise<CliLinuxDistroInfo | undefined> {
    return (this.linuxDistroInfo ??= this.readLinuxDistroInfo());
  }

  /** readLinuxDistroInfo：/etc/os-release 逐行取 ID/VERSION_ID（去引号）；失败静默（仅 linuxKernel 保底）。 */
  async readLinuxDistroInfo(): Promise<CliLinuxDistroInfo | undefined> {
    if (this.sources.platform !== "linux") return;
    const info: CliLinuxDistroInfo = { linuxKernel: this.sources.osRelease() };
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

  /** prime：linux 下异步预热 /proc/version 并重置 platform/wslVersion 缓存。 */
  async prime(): Promise<void> {
    if (this.primedProcVersion !== undefined || this.sources.platform !== "linux") return;
    try {
      const kernel = await this.sources.readProcVersion();
      this.primedProcVersion = kernel.toLowerCase();
    } catch (error) {
      logCliMessage(`Failed to read /proc/version for WSL detection: ${error}`, { level: "error" });
      return;
    }
    this.platform = undefined;
    this.wslVersion = null;
  }
}

/** Utn（@75554）：单例槽。 */
let platformInfoSingleton: CliPlatformInfo | undefined;

/** Ftn（@75555-75563）：单例装配（sources 注入：process/platform+env、hardenedFs、fs/promises、os.release）。 */
export function getCliPlatformInfo(): CliPlatformInfo {
  return (platformInfoSingleton ??= new CliPlatformInfo({
    platform: process.platform,
    env: process.env,
    readProcVersionSync: readProcVersionSync,
    readProcVersion: () => readFile("/proc/version", { encoding: "utf8" }),
    osRelease: os.release,
    readOsRelease: () => readFile("/etc/os-release", "utf8"),
  }));
}

/** _E（@75570-75572）：当前平台类别（cliSystemInfo 的 PATH 扫描等使用）。 */
export function getCliPlatformKind(): CliPlatformKind {
  return getCliPlatformInfo().getPlatform();
}
