/**
 * runProgram 封装（rg）：在 execa 镜像之上包一层——磁盘会话（diskless）拒绝程序启动、
 * 合并工具 cgroup spawn 选项（kK）、win32 下经安全解析（Dd）后再 spawn。
 *
 * 来源：vendor/bundle.pretty.js 21481-21518
 *   - 21481-21483   Zye：是否 win32。
 *   - 21484-21494   GC：异步 runProgram（execa 镜像 rb）。
 *   - 21495-21505   hf：同步 runProgram（execa 镜像 DC）。
 *   - 21506-21510   OP：shell 模式 runProgram（execa 镜像 DC 双参形式，shell: true）。
 *   - 21511-21518   rg 模块 init：依赖 VW/Fe/YW/ob/TK（加载顺序声明，无需运行时代码）。
 * （21478-21480 的 kK → toolCgroupSpawnOptions 归入 src/env/cgroup.ts，本文件 import。）
 *
 * 原始压缩符号 → 新命名对照表：
 *   Zye → isWindows          GC → runProgram（异步）
 *   hf  → runProgramSync     OP → runProgramShell
 *   rb  → execaMirrorRunAsync（注入）   DC → execaMirrorRunSync（注入）
 *   SP  → assertProgramsAvailable（注入） Dd → safeResolveWindowsCommand（注入）
 *   rg  → 本模块（init 依赖见上）
 *
 * 注入点（跨批次符号，本地最小实现 + TODO(接线)）：
 *   SP  → assertProgramsAvailable（bundle 16023-16026；bP 磁盘会话检测 →
 *         src/core/launchOptions.isDisklessBackendActive；Jo → src/core/telemetrySafeError.TelemetrySafeError）
 *   Dd  → safeResolveWindowsCommand（bundle 16027-16116，ob 模块：win32 PATH 安全解析
 *         —— where.exe 定位、PATHEXT 可执行校验、当前目录/不存在目录拒绝；本文件注入接口）
 *   rb/DC → execa 镜像 spawn 封装（bundle 15814-16022，execa 镜像批次所有物）
 */

import { isDisklessBackendActive } from "../core/launchOptions";
import { TelemetrySafeError } from "../core/telemetrySafeError";
import { toolCgroupSpawnOptions } from "./cgroup";

/* ------------------------------------------------------------------ */
/* 注入点（跨批次符号，本地最小实现 + TODO(接线)）                      */
/* ------------------------------------------------------------------ */

/** yP → PROGRAMS_UNAVAILABLE_MESSAGE：磁盘会话拒绝文案（bundle 16021）。 */
const PROGRAMS_UNAVAILABLE_MESSAGE = "Programs are unavailable in this session; the command was not run.";

// [注入点] SP → assertProgramsAvailable（bundle 16023-16026）：
// 磁盘会话（diskless）中拒绝程序启动，抛 Jo(yP, "a program start was refused in a diskless session")。
// bP（磁盘会话检测）接线到 src/core/launchOptions.isDisklessBackendActive。
function assertProgramsAvailable(): void {
  if (isDisklessBackendActive()) {
    throw new TelemetrySafeError(PROGRAMS_UNAVAILABLE_MESSAGE, "a program start was refused in a diskless session");
  }
}

// [注入点] Dd → safeResolveWindowsCommand（bundle 16027-16116，ob 模块所有物）：
// win32 下把裸命令名解析为绝对路径（where.exe + PATHEXT 校验，拒绝当前目录/不存在文件），
// 含路径分隔符的命令原样返回；非 win32 原样返回。allowRelative 允许相对路径命中。
// TODO(接线): 接回 ob 模块还原件；占位实现仅保留非 win32 语义（原样返回），win32 下不拦截。
function safeResolveWindowsCommand(command: string, allowRelative = false): string | null {
  void allowRelative;
  return command;
}

/**
 * execa 镜像 spawn 的注入面（rb/DC 的原始形状：h_e(command, args|options, options) 双参归一）。
 * argsOrOptions 传字符串数组 = 位置参数形式；传对象 = 纯选项形式（OP 的 DC 双参调用）。
 */
export interface ExecaMirrorSpawn {
  runAsync(
    command: string,
    argsOrOptions: string[] | Record<string, unknown>,
    options?: Record<string, unknown>,
  ): Promise<unknown>;
  runSync(
    command: string,
    argsOrOptions: string[] | Record<string, unknown>,
    options?: Record<string, unknown>,
  ): unknown;
}

// [注入点] rb/DC → execaMirror（bundle 15814-16022，execa 镜像批次所有物）。
// TODO(接线): configureExecaMirror(...) 装配 execa 镜像的异步/同步 spawn 封装；
// 占位实现直接抛错以免静默错跑。
let execaMirror: ExecaMirrorSpawn = {
  runAsync() {
    return Promise.reject(new Error("execa mirror (rb) not wired: runProgram injection point"));
  },
  runSync() {
    throw new Error("execa mirror (DC) not wired: runProgram injection point");
  },
};

/** 装配 execa 镜像 spawn 实现（接线入口）。 */
export function configureExecaMirror(mirror: ExecaMirrorSpawn): void {
  execaMirror = mirror;
}

/* ------------------------------------------------------------------ */
/* runProgram 封装（bundle 21481-21518）                               */
/* ------------------------------------------------------------------ */

/** runProgram 透传选项：cgroup 两个键被摘除，其余原样透传 execa 镜像。 */
export type RunProgramOptions = Record<string, unknown> & {
  useToolMemoryCgroup?: boolean;
  toolCgroupClass?: string;
};

/** Zye → isWindows。 */
function isWindows(): boolean {
  return process.platform === "win32";
}

/** GC → runProgram：异步执行（execa 镜像 rb）；win32 先经 Dd 安全解析。 */
export async function runProgram(
  command: string,
  args: string[] = [],
  options: RunProgramOptions = {},
): Promise<unknown> {
  assertProgramsAvailable();
  const { useToolMemoryCgroup, toolCgroupClass, ...rest } = options;
  const merged: Record<string, unknown> = {
    ...toolCgroupSpawnOptions({ useToolMemoryCgroup, toolCgroupClass }),
    ...rest,
  };
  if (isWindows()) {
    const resolved = safeResolveWindowsCommand(command);
    if (resolved === null) {
      throw Error(`Command '${command}' not found or is in an unsafe location (current directory)`);
    }
    return execaMirror.runAsync(resolved, args, merged);
  }
  return execaMirror.runAsync(command, args, merged);
}

/** hf → runProgramSync：同步执行（execa 镜像 DC）；win32 先经 Dd 安全解析。 */
export function runProgramSync(
  command: string,
  args: string[] = [],
  options: RunProgramOptions = {},
): unknown {
  assertProgramsAvailable();
  const { useToolMemoryCgroup, toolCgroupClass, ...rest } = options;
  const merged: Record<string, unknown> = {
    ...toolCgroupSpawnOptions({ useToolMemoryCgroup, toolCgroupClass }),
    ...rest,
  };
  if (isWindows()) {
    const resolved = safeResolveWindowsCommand(command);
    if (resolved === null) {
      throw Error(`Command '${command}' not found or is in an unsafe location (current directory)`);
    }
    return execaMirror.runSync(resolved, args, merged);
  }
  return execaMirror.runSync(command, args, merged);
}

/** OP → runProgramShell：shell 模式执行（execa 镜像 DC 双参形式 + shell: true；不走 Dd 解析）。 */
export function runProgramShell(command: string, options: RunProgramOptions = {}): unknown {
  assertProgramsAvailable();
  const { useToolMemoryCgroup, toolCgroupClass, ...rest } = options;
  return execaMirror.runSync(command, {
    ...toolCgroupSpawnOptions({ useToolMemoryCgroup, toolCgroupClass }),
    ...rest,
    shell: true,
  });
}
