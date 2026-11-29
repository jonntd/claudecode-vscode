/**
 * git 同步尝试执行 + execGit 主执行器 + execFileNoThrow 全量实现。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 24799-24835   T5/k5 → tryExecGitSync + 常量（ojt=1000/ijt=60；k5 init [还原省略]）
 *   - 24843-24866   hg    → execGit（主执行器：默认超时/cwd 解析/选项透传）
 *   - 24868-24874   Uve   → runGitAttempt（异常兜底：logError + {code:1, error}）
 *   - 24875-24877   uc    → execFileNoThrowOptionalOptions（可选 options 透传）
 *   - 24878-24882   P5    → killProcessGroup（负 pid SIGTERM，pid<=1 跳过）
 *   - 24884-24900   ljt   → abortKillsProcessGroup（abort → 杀进程组，2s 后销毁 stdio 流）
 *   - 24902-24931   ujt   → tellBeforeKillAbortHandler（abort → 询问回调；拒绝 → abort 控制器；
 *                     确认 → 5s 宽限后 abort + 销毁流）
 *   - 24933-24935   djt   → waitForExitAfterKill（杀后等 exit，6s 竞速）
 *   - 24937-24938   Ove   → isMaxBufferError
 *   - 24940-24996   pjt/Pve/fjt/Fve/Dve → null byte 拒因分类（cwd/executable/argv/env 名/env 值）
 *   - 24983-25000   hjt/gjt → attachStdinErrorGuard（EPIPE 系吞错 + kill）/ summarizeChildExitFailure
 *   - 25007-25020   _jt   → buildSpawnErrorCodeMessage（"Command failed with <code>" 文案）
 *   - 25022-25026   Lve   → decodeChildOutput（utf8-keep-bom 解码）
 *   - 25028-25220   Nve   → execFileNoThrow（全量：diskless 拒绝、win32 解析、安全注入、
 *                     found-repo git 起始目录约束、进程组 SIGTERM、maxBuffer、latin1 透传解码）
 *   - 25222-25245   lu 模块 init（[还原省略]：依赖装载 + Mve=buffer/WI=path/ux/mjt 常量）
 *
 * 区间外跳过：24781 之前为 gitEnvHardening 模块（见 gitEnvHardening.ts）；25230 起为原子写（见 atomicWrite.ts）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   T5   → tryExecGitSync               ojt  → SYNC_UNIT_MS（1000）
 *   ijt  → SYNC_UNIT_MINUTES（60）      hg   → execGit
 *   Uve  → runGitAttempt                uc   → execFileNoThrowOptionalOptions
 *   P5   → killProcessGroup             ljt  → abortKillsProcessGroup
 *   ujt  → tellBeforeKillAbortHandler   djt  → waitForExitAfterKillImpl
 *   Ove  → isMaxBufferError             pjt  → classifyNullByteRejection
 *   Pve  → nullByteEnvSuffix            fjt  → describeCharacterCount
 *   Fve  → quoteAndEscapeControlChars   Dve  → describeEnvName
 *   hjt  → attachStdinErrorGuard        gjt  → summarizeChildExitFailure
 *   _jt  → buildSpawnErrorCodeMessage   Lve  → decodeChildOutput
 *   Nve  → execFileNoThrow              R5   → MS_PER_SECOND（1000）
 *   O5   → SECONDS_PER_MINUTE（60）     sjt  → EXIT_WAIT_MS（6000）
 *   ajt  → STREAM_DESTROY_DELAY_MS（2000） cjt → TELL_BEFORE_KILL_GRACE_MS（5000）
 *   ux   → SPAWN_REJECTION_MESSAGES     Ive  → ENV_NAME_MAX_DISPLAY_LENGTH（200）
 *   mjt  → IGNORED_STDIN_ERROR_CODES    yjt  → UTF8_BOM_MAXBUFFER_FACTOR（3）
 *   bjt  → UTF8_BOM_DEFAULT_MAX_BUFFER（1e8） Mve → bufferModule  WI → path
 *   rb   → execaMirrorRun（vendor/execa 镜像） rw → isErrnoError
 *   bP   → isDisklessBackendActive（src/core/launchOptions） yP → PROGRAMS_UNAVAILABLE_MESSAGE
 *   Dd   → safeResolveWindowsCommand（注入点） qP → getCwdForSpawn（注入点）
 *   zI   → buildSafeGitInvocation（./gitEnvHardening） YP/YK/JC/Ube/Fbe → src/env/errorRewrite
 *   wd   → registerProcessCleanup（src/core/batchedWriter） wie → isCleanupDrainStarted
 *   cP   → registerSignalExitListener（注入点，signal-exit onExit） Xn → raceWithDeadline
 *   ln   → envProxy（src/env/envProxy） RP → toolCgroupSpawnOptions（src/env/cgroup）
 *   tw   → toError（src/env/errorQueue） ge → getErrorCodeFromUnknown（src/core/pathSafety）
 *   to   → logError（src/env/errorQueue） we → logDebug（src/core/debugLogger）
 *   Ure  → attachTelemetryMessage（src/core/telemetrySafeError） Pbe → rewriteErrorWithTelemetryText（注入点）
 *   _t   → getPlatformKind（src/env/platformInfo） Nr/Mr/xo → debugLogger using 栈（T5 用）
 *   OP   → runProgramShell（src/env/runProgram，T5 用）
 */

import * as path from "path";
import type { ChildProcess } from "child_process";
import type { Readable as NodeReadable, Writable as NodeWritable } from "node:stream";
import { constants as bufferConstants } from "node:buffer";

import { raceWithDeadline } from "../core/abortUtils";
import { isDisklessBackendActive } from "../core/launchOptions";
import {
  logDebug,
  pushUsingDisposable,
  runDisposeStack,
  slowOperationSpan,
  type UsingDisposableEntry,
} from "../core/debugLogger";
import { getErrorCodeFromUnknown } from "../core/pathSafety";
import { attachTelemetryMessage } from "../core/telemetrySafeError";
import { registerProcessCleanup, isCleanupDrainStarted } from "../core/batchedWriter";
import { resolveCwd } from "../core/cwdResolution";
import { logError, toError } from "../env/errorQueue";
import {
  MAC_GIT_MISSING_XCODE_MESSAGE,
  isMacGitMissingXcodeTools,
  buildGitSpawnOptions,
  FOUND_REPOSITORY_GIT_ENV,
  RepositoryRoot,
} from "../env/errorRewrite";
import { envProxy } from "../env/envProxy";
import { getPlatformKind } from "../env/platformInfo";
import { spawnCgroupOptions } from "../env/cgroup";
import { runProgramShell, configureExecaMirror } from "../env/runProgram";
import execaModule from "../vendor/execa";
import { buildSafeGitInvocation } from "./gitEnvHardening";

/* ------------------------------------------------------------------ */
/* 常量（bundle 24801-24802 / 24837-24838 / 25218-25221）               */
/* ------------------------------------------------------------------ */

/** ojt → SYNC_UNIT_MS。 */
const SYNC_UNIT_MS = 1000;
/** ijt → SYNC_UNIT_MINUTES。 */
const SYNC_UNIT_MINUTES = 60;
/** R5 → MS_PER_SECOND。 */
const MS_PER_SECOND = 1000;
/** O5 → SECONDS_PER_MINUTE。 */
const SECONDS_PER_MINUTE = 60;
/** sjt → EXIT_WAIT_MS：waitForExitAfterKill 的最长等待。 */
const EXIT_WAIT_MS = 6000;
/** ajt → STREAM_DESTROY_DELAY_MS：abort 杀进程组后销毁 stdio 流的延迟。 */
const STREAM_DESTROY_DELAY_MS = 2000;
/** cjt → TELL_BEFORE_KILL_GRACE_MS：确认终止后的宽限时长。 */
const TELL_BEFORE_KILL_GRACE_MS = 5000;
/** Ive → ENV_NAME_MAX_DISPLAY_LENGTH。 */
const ENV_NAME_MAX_DISPLAY_LENGTH = 200;
/** yjt → UTF8_BOM_MAXBUFFER_FACTOR：utf8-keep-bom 下 execa latin1 中转的 buffer 膨胀系数。 */
const UTF8_BOM_MAXBUFFER_FACTOR = 3;
/** bjt → UTF8_BOM_DEFAULT_MAX_BUFFER：utf8-keep-bom 的默认 maxBuffer。 */
const UTF8_BOM_DEFAULT_MAX_BUFFER = 1e8;

/** ux → SPAWN_REJECTION_MESSAGES：null byte 拒绝的遥测分类文案（逐字一致）。 */
const SPAWN_REJECTION_MESSAGES = {
  cwd: "execFileNoThrow spawn rejected: null byte in cwd",
  file: "execFileNoThrow spawn rejected: null byte in executable path",
  argv: "execFileNoThrow spawn rejected: null byte in argv",
  envName: "execFileNoThrow spawn rejected: null byte in env name",
  envValue: "execFileNoThrow spawn rejected: null byte in env value",
} as const;

/** mjt → IGNORED_STDIN_ERROR_CODES：stdin 写入失败可忽略（不截断）的错误码。 */
const IGNORED_STDIN_ERROR_CODES = new Set(["EPIPE", "ECONNRESET", "ENOTCONN", "EOF"]);

/** yP → PROGRAMS_UNAVAILABLE_MESSAGE：磁盘会话拒绝文案（bundle 16021）。 */
const PROGRAMS_UNAVAILABLE_MESSAGE = "Programs are unavailable in this session; the command was not run.";

/* ------------------------------------------------------------------ */
/* execa 镜像接缝（rb → vendor/execa）                                  */
/* ------------------------------------------------------------------ */

/** execa 子进程/结果的最小观察面（原始 execa 类型经 unknown 收窄）。 */
interface ExecaChildLike {
  pid: number | undefined;
  exitCode: number | null | undefined;
  signalCode: NodeJS.Signals | null | undefined;
  stdin: NodeWritable | null;
  stdout: NodeReadable | null;
  stderr: NodeReadable | null;
  command: string;
  shortMessage?: string;
  originalMessage?: string;
  signal?: string | undefined;
  failed?: boolean;
  timedOut?: boolean;
  isCanceled?: boolean;
  isMaxBuffer?: boolean;
  name?: string;
  once(event: string, listener: (...args: unknown[]) => void): unknown;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  kill(signal?: string | number): boolean;
}

type ExecaResultLike = ExecaChildLike & { stdout: unknown; stderr: unknown };
type ExecaSubprocessLike = ExecaChildLike & Promise<ExecaResultLike>;

/**
 * rb → execaMirrorRun：execa 镜像的异步 spawn 封装。
 * 原 bundle 内联的 execa（≤8 世代）返回 ChildProcess（含 once/on 事件面）；
 * 本机安装的 execa v10 返回纯 promise 子类——经 adaptExecaSubprocess 桥接事件面。
 */
const execaV10Run = execaModule.execa as unknown as (
  file: string,
  args: string[],
  options: Record<string, unknown>,
) => ExecaV10Subprocess;

/** execa v10 子进程的最小观察面（nodeChildProcess 为底层 ChildProcess）。 */
interface ExecaV10Subprocess extends PromiseLike<ExecaResultLike> {
  nodeChildProcess?: ChildProcess;
  pid: number | undefined;
  stdin: NodeWritable | null;
  stdout: NodeReadable | null;
  stderr: NodeReadable | null;
  kill(signal?: string | number): boolean;
  catch<T = never>(onrejected?: ((reason: unknown) => T | PromiseLike<T>) | null): PromiseLike<ExecaResultLike | T>;
  finally(onfinally?: (() => void) | null): PromiseLike<ExecaResultLike>;
}

/**
 * adaptExecaSubprocess：把 execa v10 的 promise 子进程包装回原 bundle execa（≤8）的
 * ChildProcess 观察面——once/on/exitCode/signalCode 委托给底层 nodeChildProcess，
 * kill/stdio 透传，thenable 透传（保留 reject:false 的 resolve 语义）。
 */
function adaptExecaSubprocess(subprocess: ExecaV10Subprocess): ExecaSubprocessLike {
  const child = subprocess.nodeChildProcess;
  const adapted = {
    get pid(): number | undefined {
      return subprocess.pid;
    },
    get stdin(): NodeWritable | null {
      return subprocess.stdin;
    },
    get stdout(): NodeReadable | null {
      return subprocess.stdout;
    },
    get stderr(): NodeReadable | null {
      return subprocess.stderr;
    },
    get exitCode(): number | null | undefined {
      return child ? child.exitCode : undefined;
    },
    get signalCode(): NodeJS.Signals | null | undefined {
      return child ? child.signalCode : undefined;
    },
    once(event: string, listener: (...args: unknown[]) => void): unknown {
      return child ? child.once(event as never, listener as never) : undefined;
    },
    on(event: string, listener: (...args: unknown[]) => void): unknown {
      return child ? child.on(event as never, listener as never) : undefined;
    },
    kill(signal?: string | number): boolean {
      return subprocess.kill(signal);
    },
    then: subprocess.then.bind(subprocess) as ExecaV10Subprocess["then"],
    catch: subprocess.catch.bind(subprocess) as ExecaV10Subprocess["catch"],
    finally: subprocess.finally.bind(subprocess) as ExecaV10Subprocess["finally"],
  };
  return adapted as unknown as ExecaSubprocessLike;
}

function execaMirrorRun(file: string, args: string[], options: Record<string, unknown>): ExecaSubprocessLike {
  return adaptExecaSubprocess(execaV10Run(file, args, options));
}

/**
 * 模块 init 接线（对应 bundle `k5`/`lu` 模块 init 中的 `rg()` 装载）：把 execa 镜像的双参归一
 * spawn（rb/DC）装配进 runProgram 封装，tryExecGitSync 的 runProgramShell 因此可用。
 */
const execaV10RunRaw = execaModule.execa as unknown as (...callArguments: unknown[]) => ExecaV10Subprocess;
const execaV10RunSyncRaw = execaModule.execaSync as unknown as (...callArguments: unknown[]) => unknown;
configureExecaMirror({
  runAsync: (command, argsOrOptions, options) => execaV10RunRaw(command, argsOrOptions, options) as unknown as Promise<unknown>,
  runSync: (command, argsOrOptions, options) => execaV10RunSyncRaw(command, argsOrOptions, options),
});

/* ------------------------------------------------------------------ */
/* tryExecGitSync（bundle 24799-24835，模块 `k5`）                      */
/* ------------------------------------------------------------------ */

export interface TryExecGitOptions {
  abortSignal?: AbortSignal;
  /** 默认 10 * SYNC_UNIT_MINUTES * SYNC_UNIT_MS（10 分钟）。 */
  timeout?: number;
  input?: string;
  stdio?: unknown[];
  useToolMemoryCgroup?: boolean;
}

/**
 * T5 → tryExecGitSync：shell 模式同步尝试执行（用于 git 能力探测）。
 * 任何失败（含 abort）都返回 null，不抛出；stdout 去除首尾空白后为空也算失败。
 */
export async function tryExecGitSync(file: string, options: TryExecGitOptions = {}): Promise<string | null> {
  const { abortSignal, timeout = 10 * SYNC_UNIT_MINUTES * SYNC_UNIT_MS, input, stdio = ["ignore", "pipe", "pipe"], useToolMemoryCgroup } =
    options;
  const disposeStack: UsingDisposableEntry[] = [];
  let caughtError: unknown;
  let hasError: 0 | 1 | undefined;
  try {
    abortSignal?.throwIfAborted();
    const _span = pushUsingDisposable(disposeStack, slowOperationSpan`exec: ${file.slice(0, 200)}`, 0);
    try {
      const result = runProgramShell(file, {
        env: process.env,
        maxBuffer: 1e6,
        timeout,
        cwd: getCwdForSpawn(),
        stdio,
        reject: false,
        input,
        useToolMemoryCgroup,
      }) as { stdout?: string };
      if (!result.stdout) return null;
      return result.stdout.trim() || null;
    } catch {
      return null;
    }
  } catch (error) {
    caughtError = error;
    hasError = 1;
  } finally {
    runDisposeStack(disposeStack, caughtError, hasError);
  }
  // [还原注] 原实现此处不可达（runDisposeStack 有错时重新抛出）；TS 需要显式收尾，返回 null。
  return null;
}

// [还原省略] k5 → 模块 init（bundle 24838-24842）：依赖装载（Md/rg/Wi），无独立运行时代码。

/* ------------------------------------------------------------------ */
/* execGit 主执行器（bundle 24843-24877，模块 `lu`）                    */
/* ------------------------------------------------------------------ */

export interface ExecGitResult {
  stdout: string;
  stderr: string;
  code: number;
  error?: string;
  exitCode?: number | null;
  maxBufferExceeded?: boolean;
  timedOut?: boolean;
  noChildLeft?: boolean;
}

export interface ExecGitOptions {
  abortSignal?: AbortSignal;
  /** 默认 10 * SECONDS_PER_MINUTE * MS_PER_SECOND（10 分钟）。 */
  timeout?: number;
  preserveOutputOnError?: boolean;
  useCwd?: boolean;
  cwd?: string;
  env?: Record<string, string | undefined>;
  extendEnv?: boolean;
  stdin?: unknown;
  input?: string | Uint8Array;
  stdout?: unknown;
  stderr?: unknown;
  maxBuffer?: number;
  stripFinalNewline?: boolean;
  allowRepoGitHooks?: boolean;
  allowGitTerminalPrompt?: boolean;
  useToolMemoryCgroup?: boolean;
  toolCgroupClass?: string;
  waitForExitAfterKill?: boolean;
  inheritFd?: unknown;
  gitStartsIn?: RepositoryRoot;
}

/** hg → execGit：git 调用的主执行器（全部失败路径收敛为 {code, error}，不抛出）。 */
export function execGit(
  file: string,
  args: string[],
  options: ExecGitOptions = { timeout: 10 * SECONDS_PER_MINUTE * MS_PER_SECOND, preserveOutputOnError: true, useCwd: true },
): Promise<ExecGitResult> {
  return runGitAttempt(() =>
    execFileNoThrowOptionalOptions(file, args, {
      allowRepoGitHooks: options.allowRepoGitHooks,
      allowGitTerminalPrompt: options.allowGitTerminalPrompt,
      abortSignal: options.abortSignal,
      timeout: options.timeout,
      preserveOutputOnError: options.preserveOutputOnError,
      cwd: options.cwd ?? (options.useCwd && !isDisklessBackendActive() ? getCwdForSpawn() : undefined),
      env: options.env,
      extendEnv: options.extendEnv,
      stdin: options.stdin,
      input: options.input,
      stdout: options.stdout,
      stderr: options.stderr,
      maxBuffer: options.maxBuffer,
      stripFinalNewline: options.stripFinalNewline,
      useToolMemoryCgroup: options.useToolMemoryCgroup,
      toolCgroupClass: options.toolCgroupClass,
      waitForExitAfterKill: options.waitForExitAfterKill,
      inheritFd: options.inheritFd,
      gitStartsIn: options.gitStartsIn,
    }),
  );
}

/** Uve → runGitAttempt：执行并兜底——异常时 logError 并返回 code:1 结果。 */
async function runGitAttempt(run: () => Promise<ExecGitResult>): Promise<ExecGitResult> {
  try {
    return await run();
  } catch (error) {
    logError(error);
    return { stdout: "", stderr: "", code: 1, error: toError(error).message };
  }
}

/** uc → execFileNoThrowOptionalOptions：options 为 undefined 时不带第三参调用。 */
export function execFileNoThrowOptionalOptions(
  file: string,
  args: string[],
  options: ExecFileNoThrowOptions | undefined,
): Promise<ExecGitResult> {
  return runGitAttempt(() => (options === undefined ? execFileNoThrow(file, args) : execFileNoThrow(file, args, options)));
}

/* ------------------------------------------------------------------ */
/* 进程组与 abort 钩子（bundle 24878-24935）                            */
/* ------------------------------------------------------------------ */

/** P5 → killProcessGroup：向进程组（负 pid）发 SIGTERM；pid<=1 不动。 */
function killProcessGroup(pid: number): void {
  if (pid <= 1) return;
  try {
    process.kill(-pid, "SIGTERM");
  } catch {}
}

/** ljt → abortKillsProcessGroup：signal abort → 杀进程组，STREAM_DESTROY_DELAY_MS 后销毁 stdio 流；返回反注册。 */
function abortKillsProcessGroup(child: ExecaChildLike, pid: number, signal: AbortSignal): () => void {
  let streamDestroyTimer: ReturnType<typeof setTimeout> | undefined;
  const onAbort = () => {
    killProcessGroup(pid);
    streamDestroyTimer = setTimeout(
      (target: { stdout: NodeReadable | null; stderr: NodeReadable | null }) => {
        target.stdout?.destroy();
        target.stderr?.destroy();
      },
      STREAM_DESTROY_DELAY_MS,
      child,
    );
  };
  if (signal.aborted) onAbort();
  else signal.addEventListener("abort", onAbort, { once: true });
  return () => {
    signal.removeEventListener("abort", onAbort);
    if (streamDestroyTimer !== undefined) clearTimeout(streamDestroyTimer);
  };
}

/** ujt → tellBeforeKillAbortHandler：signal abort → 以子进程 pid 询问 tell 回调；拒绝 → abort 控制器；
 *  确认 → TELL_BEFORE_KILL_GRACE_MS 后 abort 控制器并销毁流；返回反注册。 */
function tellBeforeKillAbortHandler(
  child: ExecaChildLike,
  pid: number,
  signal: AbortSignal,
  tell: (pid: number) => Promise<boolean> | boolean,
  controller: AbortController,
): () => void {
  let graceTimer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const onAbort = () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    Promise.resolve()
      .then(() => tell(pid))
      .catch(() => false)
      .then((confirmed) => {
        if (disposed) return;
        if (!confirmed) {
          controller.abort(signal.reason);
          return;
        }
        graceTimer = setTimeout(
          (abortController: AbortController, reason: unknown, target: { stdout: NodeReadable | null; stderr: NodeReadable | null }) => {
            abortController.abort(reason);
            target.stdout?.destroy();
            target.stderr?.destroy();
          },
          TELL_BEFORE_KILL_GRACE_MS,
          controller,
          signal.reason,
          child,
        );
      });
  };
  if (signal.aborted) onAbort();
  else signal.addEventListener("abort", onAbort, { once: true });
  return () => {
    disposed = true;
    signal.removeEventListener("abort", onAbort);
    if (graceTimer !== undefined) clearTimeout(graceTimer);
  };
}

/** djt → waitForExitAfterKillImpl：进程仍在运行时等 "exit" 事件，至多 ms 毫秒（竞速返回 undefined）。 */
async function waitForExitAfterKillImpl(child: ExecaChildLike, ms: number): Promise<void> {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  await raceWithDeadline(new Promise<void>((resolve) => child.once("exit", () => resolve())), ms);
}

/* ------------------------------------------------------------------ */
/* 错误分类帮手（bundle 24937-25026）                                   */
/* ------------------------------------------------------------------ */

/** rw → isErrnoError：值为带 number 类型 errno 的对象（bundle 133-135，跨批次帮手的本地注入）。 */
function isErrnoError(value: unknown): value is { errno: number } {
  return value !== null && typeof value === "object" && "errno" in value && typeof (value as { errno: unknown }).errno === "number";
}

/** Ove → isMaxBufferError：maxBuffer 超限的三种可观察形态。 */
function isMaxBufferError(value: unknown): boolean {
  return (
    getErrorCodeFromUnknown(value) === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" ||
    (value as { isMaxBuffer?: boolean } | undefined)?.isMaxBuffer === true ||
    (value as { name?: string } | undefined)?.name === "MaxBufferError"
  );
}

/** fjt → describeCharacterCount。 */
function describeCharacterCount(count: number): string {
  return count === 1 ? "1 character" : `${count} characters`;
}

/** Fve → quoteAndEscapeControlChars：JSON 引号化后转义非可见 ASCII。 */
function quoteAndEscapeControlChars(text: string): string {
  return JSON.stringify(text)
    .slice(1, -1)
    .replace(/[^\x20-\x7e]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/** Dve → describeEnvName：env 名展示形态（截断 + 可能的 "(then '=' …)" 尾注）。 */
function describeEnvName(name: string): string {
  const equalsIndex = name.indexOf("=");
  const base = equalsIndex === -1 ? name : name.slice(0, equalsIndex);
  const truncated = base.length > ENV_NAME_MAX_DISPLAY_LENGTH;
  const quoted = `"${quoteAndEscapeControlChars(truncated ? base.slice(0, ENV_NAME_MAX_DISPLAY_LENGTH) : base)}"${truncated ? "…" : ""}`;
  return equalsIndex === -1 ? quoted : `${quoted} (then '=' and ${describeCharacterCount(name.length - equalsIndex - 1)}, not shown)`;
}

/** Pve → nullByteEnvSuffix：null byte 出现在继承 env 时追加的修复提示。 */
function nullByteEnvSuffix(
  [key, value]: readonly [string, string | undefined],
  processEnv: Record<string, string | undefined>,
): string {
  return processEnv[key] === value
    ? "; every program this process starts will fail the same way until that variable is removed from its environment"
    : " (in the env passed for this command)";
}

/** pjt → classifyNullByteRejection：ERR_INVALID_ARG_VALUE 时定位 null byte 来源（cwd/可执行/argv/env 名/env 值）。 */
function classifyNullByteRejection(
  file: string,
  args: readonly string[],
  cwd: string | undefined,
  spawnEnv: Record<string, string | undefined> | undefined,
  baseEnv: Record<string, string | undefined> | undefined,
  processEnv: Record<string, string | undefined>,
): { telemetry: string; local: string } | undefined {
  const prefix = `the runtime rejected ${quoteAndEscapeControlChars(path.basename(file))} because`;
  if (typeof cwd === "string" && cwd.includes("\x00"))
    return { telemetry: SPAWN_REJECTION_MESSAGES.cwd, local: `${prefix} the working directory contains a null byte (\\0)` };
  if (file.includes("\x00"))
    return { telemetry: SPAWN_REJECTION_MESSAGES.file, local: `${prefix} the executable path contains a null byte (\\0)` };
  const argvIndex = args.findIndex((arg) => typeof arg === "string" && arg.includes("\x00"));
  if (argvIndex !== -1)
    return {
      telemetry: SPAWN_REJECTION_MESSAGES.argv,
      local: `${prefix} the argument at index ${argvIndex} (zero-based) contains a null byte (\\0)`,
    };
  const envEntries = Object.entries({ ...(baseEnv ?? {}), ...(spawnEnv ?? {}) }).filter(([, value]) => value !== undefined);
  const nameEntry = envEntries.find(([key]) => key.includes("\x00"));
  if (nameEntry !== undefined)
    return {
      telemetry: SPAWN_REJECTION_MESSAGES.envName,
      local: `${prefix} the name of environment variable ${describeEnvName(nameEntry[0])} contains a null byte (\\0)${nullByteEnvSuffix(nameEntry, processEnv)}`,
    };
  const valueEntry = envEntries.find(([, value]) => typeof value === "string" && value.includes("\x00"));
  return valueEntry
    ? {
        telemetry: SPAWN_REJECTION_MESSAGES.envValue,
        local: `${prefix} the value of environment variable ${describeEnvName(valueEntry[0])} contains a null byte (\\0)${nullByteEnvSuffix(valueEntry, processEnv)}`,
      }
    : undefined;
}

/** hjt → attachStdinErrorGuard：stdin 上重挂 error 监听，可忽略错误码吞掉，其余记录并 kill；返回状态容器。 */
function attachStdinErrorGuard(child: ExecaChildLike): { truncatedBy?: string } {
  const status: { truncatedBy?: string } = {};
  let stdin: NodeWritable | null | undefined;
  try {
    stdin = child.stdin;
  } catch {
    return status;
  }
  if (!stdin) return status;
  stdin.removeAllListeners("error");
  stdin.on("error", (error) => {
    const code = getErrorCodeFromUnknown(error) ?? "unknown";
    if (IGNORED_STDIN_ERROR_CODES.has(code)) return;
    status.truncatedBy ??= code;
    child.kill();
  });
  return status;
}

/** gjt → summarizeChildExitFailure：shortMessage → signal → 退出码字符串。 */
function summarizeChildExitFailure(child: ExecaChildLike, exitCode: number): string {
  if (child.shortMessage) return child.shortMessage;
  if (typeof child.signal === "string") return child.signal;
  return String(exitCode);
}

/** _jt → buildSpawnErrorCodeMessage：spawn 系 syscall 失败且子进程未启动时给出 "Command failed with <code>" 文案。 */
function buildSpawnErrorCodeMessage(child: ExecaChildLike, spawnError: unknown): string | undefined {
  const info = spawnError as { errno?: unknown; code?: unknown; syscall?: unknown; message?: unknown } | undefined;
  if (
    !isErrnoError(spawnError) ||
    info!.code === undefined ||
    typeof info!.syscall !== "string" ||
    !info!.syscall.startsWith("spawn") ||
    child.exitCode !== undefined ||
    child.timedOut ||
    child.isCanceled ||
    getErrorCodeFromUnknown(child) === info!.code
  )
    return;
  return `Command failed with ${info!.code as string}: ${child.command}\n${info!.message as string}`;
}

/** Lve → decodeChildOutput：utf8-keep-bom 经 latin1 中转保留 BOM；其余原样（或 latin1→utf8）。 */
function decodeChildOutput(output: unknown, encoding: "utf8" | "utf8-keep-bom" | undefined): string {
  if (output instanceof Uint8Array && encoding === "utf8-keep-bom")
    return Buffer.from(output.buffer, output.byteOffset, output.byteLength).toString("utf8");
  const text = output instanceof Uint8Array ? Buffer.from(output).toString("latin1") : typeof output === "string" ? output : "";
  return encoding === "utf8-keep-bom" ? Buffer.from(text, "latin1").toString("utf8") : text;
}

/* ------------------------------------------------------------------ */
/* 注入点（跨批次符号，本地最小实现 + TODO(接线)）                       */
/* ------------------------------------------------------------------ */

// [注入点] Dd → safeResolveWindowsCommand（bundle 16027-16116，ob 模块所有物）：
// win32 下把裸命令名解析为绝对路径（where.exe + PATHEXT 校验，拒绝当前目录/不存在文件），
// 含路径分隔符的命令原样返回；非 win32 不参与。TODO(接线): 接回 ob 模块还原件；
// 占位实现原样返回（非 null），win32 下不拦截。
function safeResolveWindowsCommand(command: string): string | null {
  return command;
}

// [注入点] qP → getCwdForSpawn（bundle 22761-22763，Md 模块所有物）：
// 原实现为 `!Nbe() && fb() ? void 0 : cg()`（活动调用上下文缺失且远端会话时返回 undefined，
// 否则取 AsyncLocalStorage 上下文 cwd）。TODO(接线): 接回 Md 模块还原件；
// 占位实现经 src/core/cwdResolution.resolveCwd()（失败时空串 → undefined）。
function getCwdForSpawn(): string | undefined {
  return resolveCwd() || undefined;
}

// [注入点] cP → registerSignalExitListener（signal-exit 包的 onExit，bundle 15373 解构自 Fft(...)）：
// 进程退出（含信号路径）时以 alwaysLast 顺序执行句柄。TODO(接线): 接回 signal-exit 镜像；
// 占位实现挂 process "exit"（仅同步路径），返回反注册。
function registerSignalExitListener(handler: () => void, options: { alwaysLast?: boolean } = {}): () => void {
  void options;
  process.once("exit", handler);
  return () => {
    process.removeListener("exit", handler);
  };
}

// [注入点] Pbe → rewriteErrorWithTelemetryText（bundle 22713-22727，Ibe 模块所有物，含 wFt/CFt）：
// 把错误 message/stack 首行改写为遥测文案，保留 "at " 栈帧。TODO(接线): 接回 Ibe 还原件；
// 本地实现与原 bundle 控制流一致。
function rewriteErrorWithTelemetryText(error: Error, telemetryText: string): Error {
  try {
    const stack = typeof error.stack === "string" ? error.stack : "";
    const stackTail = errorStackTail(error);
    let frames: string[] = [];
    if (stackTail.length < stack.length && stack.endsWith(stackTail)) {
      frames = stackTail.replace(/\n$/, "").split("\n");
    }
    if (frames.every((frame) => frame.trimStart().startsWith("at "))) {
      error.stack = [`${error.name}: ${telemetryText}`, ...frames].join("\n");
    } else {
      error.stack = [`${error.name}: ${telemetryText}`].join("\n");
    }
    error.message = telemetryText;
  } catch {}
  return error;
}

/** wFt → errorStackTail：stack 中去掉首行（`name: message` 形态）后的尾部。 */
function errorStackTail(error: Error): string {
  const stack = typeof error.stack === "string" ? error.stack : "";
  const index = stackHeadlineLength(stack, error.name, typeof error.message === "string" ? error.message : "");
  return index === -1 ? stack : stack.slice(index + 1);
}

/** CFt → stackHeadlineLength：定位 stack 首行（headline）的长度，找不到返回 -1。 */
function stackHeadlineLength(stack: string, name: unknown, message: string): number {
  const startsWithLine = (headline: string) => headline !== "" && stack.startsWith(`${headline}\n`);
  if (message !== "") {
    const headline = typeof name === "string" && name !== "" ? `${name}: ${message}` : "";
    if (headline !== "" && startsWithLine(headline)) return headline.length;
    const marker = `: ${message}`;
    const markerIndex = stack.indexOf(`${marker}\n`);
    if (markerIndex > 0 && !stack.slice(0, markerIndex).includes("\n")) return markerIndex + marker.length;
    return name === "" && startsWithLine(message) ? message.length : -1;
  }
  const headline =
    name === undefined
      ? "Error"
      : typeof name === "string"
        ? name
        : typeof name === "number" || typeof name === "boolean" || typeof name === "bigint" || name === null
          ? String(name)
          : "";
  return startsWithLine(headline) ? headline.length : -1;
}

/* ------------------------------------------------------------------ */
/* execFileNoThrow 全量实现（bundle 25028-25220）                       */
/* ------------------------------------------------------------------ */

export interface ExecFileNoThrowOptions {
  abortSignal?: AbortSignal;
  timeout?: number;
  preserveOutputOnError?: boolean;
  cwd?: string;
  env?: Record<string, string | undefined>;
  extendEnv?: boolean;
  maxBuffer?: number;
  shell?: boolean | string;
  stdin?: unknown;
  input?: string | Uint8Array;
  stdout?: unknown;
  stderr?: unknown;
  stripFinalNewline?: boolean;
  /** 仅支持 "utf8"（默认）与 "utf8-keep-bom"。 */
  encoding?: "utf8" | "utf8-keep-bom";
  allowRepoGitHooks?: boolean;
  allowGitTerminalPrompt?: boolean;
  gitStartsIn?: RepositoryRoot;
  useToolMemoryCgroup?: boolean;
  toolCgroupClass?: string;
  waitForExitAfterKill?: boolean;
  onStdoutData?: (chunk: string) => void;
  inheritFd?: unknown;
  withoutControllingTerminal?: boolean;
  /** abort 且子进程仍在运行时以 pid 询问；返回 false 立即终止，true 给宽限。 */
  tellBeforeKill?: (pid: number) => Promise<boolean> | boolean;
  abortEndsProcessGroup?: boolean;
}

/**
 * Nve → execFileNoThrow：子进程执行的全量入口。
 * - 磁盘会话直接拒绝（code 126）；
 * - win32 先经 Dd 安全解析；
 * - git 调用注入安全 -c/env（zI），found-repo git 强制在仓库外启动（Fbe 标记）；
 * - withoutControllingTerminal（非 win32）→ detached 进程组 + 退出钩子 SIGTERM；
 * - utf8-keep-bom 经 latin1 中转并按字节长度截断；
 * - 所有失败收敛为 { stdout:"", stderr:"", code, error? }，不抛出。
 */
export async function execFileNoThrow(
  file: string,
  args: string[],
  {
    abortSignal,
    timeout = 10 * SECONDS_PER_MINUTE * MS_PER_SECOND,
    preserveOutputOnError = true,
    cwd,
    env,
    extendEnv,
    maxBuffer,
    shell,
    stdin,
    input,
    stdout,
    stderr,
    stripFinalNewline,
    encoding,
    allowRepoGitHooks,
    allowGitTerminalPrompt,
    gitStartsIn,
    useToolMemoryCgroup = true,
    toolCgroupClass = "helper",
    waitForExitAfterKill = false,
    onStdoutData,
    inheritFd,
    withoutControllingTerminal = false,
    tellBeforeKill,
    abortEndsProcessGroup = false,
  }: ExecFileNoThrowOptions = { timeout: 10 * SECONDS_PER_MINUTE * MS_PER_SECOND, preserveOutputOnError: true, maxBuffer: 1e6 },
): Promise<ExecGitResult> {
  if (isDisklessBackendActive())
    return { stdout: "", stderr: PROGRAMS_UNAVAILABLE_MESSAGE, code: 126, error: PROGRAMS_UNAVAILABLE_MESSAGE };
  let executable = file;
  if (process.platform === "win32" && !shell) {
    const resolved = safeResolveWindowsCommand(file);
    if (resolved === null)
      return {
        stdout: "",
        stderr: `Command '${file}' not found or is in an unsafe location (current directory)`,
        code: 127,
        error: `Command '${file}' not found or is in an unsafe location (current directory)`,
      };
    executable = resolved;
  }
  const invocationEnv =
    env === undefined ? process.env : extendEnv === false ? env : { ...process.env, ...env };
  const safeInvocation = buildSafeGitInvocation(
    executable,
    args,
    invocationEnv,
    env && "GIT_CONFIG_COUNT" in env ? env.GIT_CONFIG_COUNT : (envProxy.GIT_CONFIG_COUNT as string | undefined),
    { allowRepoGitHooks, allowGitTerminalPrompt },
  );
  if (safeInvocation !== null && isMacGitMissingXcodeTools(executable, safeInvocation.env as Record<string, string | undefined>))
    return { stdout: "", stderr: MAC_GIT_MISSING_XCODE_MESSAGE, code: 127, error: MAC_GIT_MISSING_XCODE_MESSAGE };
  const foundRepoSpawn =
    safeInvocation !== null && gitStartsIn instanceof RepositoryRoot && cwd !== undefined
      ? buildGitSpawnOptions(gitStartsIn, cwd, safeInvocation.args, safeInvocation.env as Record<string, string>)
      : null;
  if (safeInvocation !== null && env?.[FOUND_REPOSITORY_GIT_ENV] !== undefined && foundRepoSpawn === null) {
    const message = `${path.basename(file)} was not started: a found repository's git must start outside the repository's folder`;
    logDebug(message, { level: "error" });
    return { stdout: "", stderr: message, code: 1, error: message };
  }
  const spawnArgs = foundRepoSpawn?.args ?? safeInvocation?.args ?? args;
  const spawnCwd = foundRepoSpawn?.cwd ?? cwd;
  const spawnEnv = foundRepoSpawn?.env ?? safeInvocation?.env ?? env;
  const detachedNoTty = withoutControllingTerminal && getPlatformKind() !== "windows";
  if (detachedNoTty && isCleanupDrainStarted()) {
    const message = `${path.basename(file)} was not started because Claude Code was exiting; try again after it restarts`;
    return { stdout: "", stderr: message, code: 1, error: message };
  }
  let result: ExecaResultLike | undefined;
  let detachedPid: number | undefined;
  let unregisterKillHooks: (() => void) | undefined;
  let unregisterAbortGroupHook: (() => void) | undefined;
  let unregisterTellHook: (() => void) | undefined;
  const tellController = tellBeforeKill !== undefined && abortSignal !== undefined ? new AbortController() : undefined;
  let stdinGuard: { truncatedBy?: string } | undefined;
  let spawnError: unknown;
  const spawnFailureEnv = getPlatformKind() === "linux" ? { noChildLeft: true as const } : {};
  let spawnFailureEnvActive: { noChildLeft?: boolean } = spawnFailureEnv;
  const utf8BomMaxBuffer = encoding === "utf8-keep-bom" ? (maxBuffer ?? UTF8_BOM_DEFAULT_MAX_BUFFER) : undefined;
  try {
    const subprocess = execaMirrorRun(executable, spawnArgs, {
      signal: tellController?.signal ?? abortSignal,
      timeout,
      cwd: spawnCwd,
      env: spawnEnv,
      shell,
      ...(inheritFd === undefined
        ? { stdin, ...(stdout === undefined ? {} : { stdout }), ...(stderr === undefined ? {} : { stderr }) }
        : { stdio: [stdin, stdout, stderr, inheritFd] }),
      ...(utf8BomMaxBuffer !== undefined
        ? { maxBuffer: Math.min(utf8BomMaxBuffer * UTF8_BOM_MAXBUFFER_FACTOR, bufferConstants.MAX_STRING_LENGTH) }
        : maxBuffer === undefined
          ? {}
          : { maxBuffer }),
      ...(stripFinalNewline === undefined ? {} : { stripFinalNewline }),
      ...(encoding !== undefined && encoding !== "utf8" && { encoding: "latin1" }),
      ...(foundRepoSpawn !== null ? { extendEnv: false } : extendEnv === undefined ? {} : { extendEnv }),
      ...(useToolMemoryCgroup ? spawnCgroupOptions(toolCgroupClass) : {}),
      ...(detachedNoTty && { detached: true }),
      reject: false,
    });
    spawnFailureEnvActive = subprocess.pid === undefined ? spawnFailureEnv : {};
    if (tellBeforeKill !== undefined && abortSignal !== undefined && tellController !== undefined && subprocess.pid !== undefined)
      unregisterTellHook = tellBeforeKillAbortHandler(subprocess, subprocess.pid, abortSignal, tellBeforeKill, tellController);
    detachedPid = detachedNoTty ? subprocess.pid : undefined;
    if (detachedPid !== undefined) {
      const pid = detachedPid;
      if (abortEndsProcessGroup && abortSignal !== undefined)
        unregisterAbortGroupHook = abortKillsProcessGroup(subprocess, pid, abortSignal);
      const killGroup = () => killProcessGroup(pid);
      const unregisterProcessHook = registerProcessCleanup(killGroup);
      const unregisterSignalExitHook = registerSignalExitListener(killGroup, { alwaysLast: true });
      unregisterKillHooks = () => {
        unregisterProcessHook();
        unregisterSignalExitHook();
      };
    }
    subprocess.once("error", (error) => {
      spawnError = error;
    });
    stdinGuard = input === undefined ? undefined : attachStdinErrorGuard(subprocess);
    if (input !== undefined && subprocess.pid !== undefined) subprocess.stdin?.end(input);
    if (onStdoutData && subprocess.pid !== undefined)
      subprocess.stdout?.on("data", (chunk) => {
        try {
          onStdoutData(String(chunk));
        } catch (error) {
          logError(error);
        }
      });
    result = await subprocess;
    if (waitForExitAfterKill && result.exitCode === undefined && (abortSignal?.aborted === true || result.timedOut))
      await waitForExitAfterKillImpl(subprocess, EXIT_WAIT_MS);
  } catch (error) {
    const { message, shortMessage, originalMessage } = error as {
      message?: string;
      shortMessage?: string;
      originalMessage?: string;
    };
    const display = shortMessage === undefined ? message : (originalMessage ?? "the spawn threw a value that is not an Error");
    if (isErrnoError(error)) {
      logDebug(`execFileNoThrow spawn failed: ${getErrorCodeFromUnknown(error)} ${display}`, { level: "error" });
      return { stdout: "", stderr: "", code: 1, ...spawnFailureEnvActive };
    } else if (isMaxBufferError(error)) {
      logDebug(`execFileNoThrow maxBuffer exceeded: ${display}`, { level: "error" });
      return { stdout: "", stderr: "", code: 1, maxBufferExceeded: true };
    } else {
      const currentProcessEnv = process.env;
      const rejection =
        getErrorCodeFromUnknown(error) === "ERR_INVALID_ARG_VALUE"
          ? classifyNullByteRejection(
              executable,
              args,
              cwd,
              spawnEnv,
              extendEnv === false && spawnEnv !== undefined ? undefined : currentProcessEnv,
              currentProcessEnv,
            )
          : undefined;
      if (rejection) logDebug(`execFileNoThrow spawn refused: ${rejection.local}`, { level: "error" });
      const safeError = toError(error);
      logError(
        attachTelemetryMessage(
          rejection === undefined && shortMessage === undefined
            ? safeError
            : rewriteErrorWithTelemetryText(safeError, rejection?.telemetry ?? display!),
          rejection?.telemetry ?? "execFileNoThrow unexpected rejection",
        ),
      );
    }
    return { stdout: "", stderr: "", code: 1 };
  } finally {
    unregisterTellHook?.();
    unregisterAbortGroupHook?.();
    unregisterKillHooks?.();
    if (detachedPid !== undefined && (result === undefined || result.exitCode === undefined)) killProcessGroup(detachedPid);
  }
  if (stdinGuard?.truncatedBy !== undefined) {
    const message = `stdin write failed: ${stdinGuard.truncatedBy}`;
    logDebug(`execFileNoThrow ${message}`, { level: "error" });
    return { stdout: "", stderr: "", code: 1, error: message };
  }
  const childResult = result!;
  const stdoutText = decodeChildOutput(childResult.stdout, encoding);
  const stderrText = decodeChildOutput(childResult.stderr, encoding);
  if (utf8BomMaxBuffer !== undefined && (stdoutText.length > utf8BomMaxBuffer || stderrText.length > utf8BomMaxBuffer))
    return preserveOutputOnError
      ? {
          stdout: stdoutText.slice(0, utf8BomMaxBuffer),
          stderr: stderrText.slice(0, utf8BomMaxBuffer),
          code: 1,
          error: `Command failed: ${childResult.command}\nmaxBuffer exceeded`,
          maxBufferExceeded: true,
        }
      : { stdout: "", stderr: "", code: 1, maxBufferExceeded: true };
  if (!childResult.failed) return { stdout: stdoutText, stderr: stderrText, code: 0, exitCode: 0 };
  const maxBufferFlag = isMaxBufferError(childResult) ? { maxBufferExceeded: true as const } : {};
  const timedOutFlag = childResult.timedOut ? { timedOut: true as const } : {};
  if (!preserveOutputOnError)
    return {
      stdout: "",
      stderr: "",
      code: childResult.exitCode ?? 1,
      exitCode: childResult.exitCode,
      ...maxBufferFlag,
      ...timedOutFlag,
      ...spawnFailureEnvActive,
    };
  const exitCode = childResult.exitCode ?? 1;
  return {
    stdout: stdoutText,
    stderr: stderrText,
    code: exitCode,
    error: buildSpawnErrorCodeMessage(childResult, spawnError) ?? summarizeChildExitFailure(childResult, exitCode),
    exitCode: childResult.exitCode,
    ...maxBufferFlag,
    ...timedOutFlag,
    ...spawnFailureEnvActive,
  };
}

// [还原省略] lu → 模块 init（bundle 25222-25245）：依赖装载（VW/PW/Ibe/Md/zn/al/Fe/yy/sl/Ar/YW/ZK/$be/$b/
// ob/Ur/Wi/TK/k5），buffer/path require 与 ux/mjt 常量已并入上文。
