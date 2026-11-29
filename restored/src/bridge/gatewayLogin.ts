/**
 * 网关登录子进程（claude auth login --gateway-json）—— JSON 行协议轮询。
 *
 * 还原自 vendor/bundle.pretty.js：
 *   - 120578-120608  tir/YJ/Bc/mqe/nir/rir/oir/iir → 网关登录行协议解析
 *                    （version 信封 / question / code(polling) / error / saving / done）
 *   - 120609-120614  sir/air/lir → 20 分钟总超时、60 秒保存提醒、协议不匹配文案
 *   - 120615-120749  bqe → GatewayLoginProcess（子进程状态机）
 *   - 120750-120793  Sqe → runGatewayLogin（spawn + 取消接线）
 *   - 109601-109618  A_ → spawnFailureMessage（启动失败文案，含 ENOEXEC 头探测）
 *   - 115122-115127  km → summarizeStderr（截断 + 去 ANSI + 去 "Error: " 前缀）
 *   - 115017-115044  Tm → truncateForDisplay（16000 上限，词边界回退）
 *   - 5906           Yp → sanitizeMessage（\n→␤、\t→␉）
 *   - 109474         ws → buildCliCommand（复用 bridge/claudeBinary）
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   tir→GATEWAY_VERSION_SCHEMA  YJ→MAX_LINE_BYTES  Bc→boundedString
 *   mqe→httpUrlString  nir→QUESTION_SHAPE  rir→CODE_SHAPE  oir→ERROR_SHAPE
 *   iir→parseGatewayLine  sir→GATEWAY_LOGIN_TIMEOUT_MS  air→SAVE_STUCK_TIMER_MS
 *   lir→PROTOCOL_MISMATCH_MESSAGE  bqe→GatewayLoginProcess  Sqe→runGatewayLogin
 *   A_→spawnFailureMessage  km→summarizeStderr  Tm→truncateForDisplay
 *   Yp→sanitizeMessage  $a→sortedStableStringify（复用 cliFrames）
 *   iF→latestGatewayLogin（模块级"仅一个网关登录"信号）
 */

import { spawn } from "child_process";
import * as os from "os";
import * as path from "path";
import * as readline from "readline";
import * as fsSync from "fs";
import { sortedStableStringify, errorCodeOf, errorStringProperty } from "./cliFrames";
import {
  buildCliCommand,
  readBinaryHeaderSystem,
  hostSystemName,
  describePlatformBuild,
  type ClaudeBinaryResolution,
} from "./claudeBinary";

/* ------------------------------------------------------------------ */
/* 消息清洗（原始 Yp/Tm/km）                                           */
/* ------------------------------------------------------------------ */

/** 控制字符转可见（原始符号: Yp @5906） */
export function sanitizeMessage(message: string): string {
  return message.replace(/\n/g, "␤").replace(/\t/g, "␉");
}

/** 词边界回退（原始符号: Tw/h3e @115044） */
const WORD_BOUNDARY_RE = /[\s.,;:!?)\]}]/;
function fallbackCut(text: string, limit: number): number {
  let cut = limit;
  while (cut > 0 && !WORD_BOUNDARY_RE.test(text.charAt(cut))) cut--;
  return cut;
}

/** 截断显示（原始符号: Tm @115017；默认 16000） */
export function truncateForDisplay(text: string, limit: number = 16000, keepNearby: string[] = []): string {
  if (text.length <= limit) return text;
  const anchors = keepNearby.filter((anchor) => {
    const at = anchor === "" ? -1 : text.indexOf(anchor);
    return at !== -1 && at < limit;
  });
  let cut = fallbackCut(text, limit);
  for (let moved = true; moved && cut > 0; ) {
    moved = false;
    for (const anchor of anchors) {
      const at = text.lastIndexOf(anchor, cut - 1);
      if (at !== -1 && at + anchor.length > cut) {
        cut = fallbackCut(text, at);
        moved = true;
      }
    }
  }
  return cut === 0 ? "" : `${text.slice(0, cut)} …[+${text.length - cut} chars]`;
}

/** stderr 摘要（原始符号: km @115122） */
export function summarizeStderr(stderr: string): string | undefined {
  return (
    truncateForDisplay(stderr)
      .replace(/\u001B\[[0-9;]*m/g, "")
      .trim()
      .replace(/^Error:\s*/, "") || undefined
  );
}

/* ------------------------------------------------------------------ */
/* 启动失败文案（原始 A_ @109601）                                      */
/* ------------------------------------------------------------------ */

/** ENOEXEC 平台不匹配提示常量（原始符号: MWe @109589，全文照抄） */
const PLATFORM_MISMATCH_HINT =
  "If you install from your organization's own marketplace, it may be serving the package for another platform.";

/**
 * CLI 启动失败原因（原始符号: A_ @109601）。
 * ENOEXEC/EFTYPE 时按文件头判断打包平台；ENOENT 且文件存在时提示缺解释器。
 */
export function spawnFailureMessage(command: string, error: unknown, hostsOwnProgram: boolean): string {
  const code = errorCodeOf(error);
  if (code === "ENOEXEC" || code === "EFTYPE") {
    const builtSystem = readBinaryHeaderSystem(command);
    if (builtSystem !== undefined && builtSystem !== hostSystemName()) {
      const hostBuild = describePlatformBuild();
      const suffix = hostsOwnProgram
        ? ` ${PLATFORM_MISMATCH_HINT} Install the Claude Code extension made for ${hostBuild}.`
        : "";
      return sanitizeMessage(
        `Claude Code could not be started from ${command}: it is the ${builtSystem} build, and this computer needs the ${hostBuild} build.${suffix}`,
      );
    }
  }
  if (process.platform !== "win32" && code === "ENOENT" && path.isAbsolute(command) && fsSync.existsSync(command)) {
    return sanitizeMessage(
      `Claude Code could not be started from ${command}: the file is there, but a program it needs is missing, such as the interpreter named on its first line.`,
    );
  }
  const reason =
    code === "ENOENT"
      ? "file not found"
      : code === "EACCES" || code === "EPERM"
        ? "permission denied"
        : code === "ENOEXEC" || code === "EFTYPE"
          ? "not a program this computer can run"
          : `error ${code ?? (typeof error === "object" && error !== null && "message" in error ? String((error as { message: unknown }).message) : String(error))}`;
  return sanitizeMessage(`Claude Code could not be started from ${command} (${reason}).`);
}

/* ------------------------------------------------------------------ */
/* 行协议解析（原始 tir/Bc/nir/rir/oir/iir）                            */
/* ------------------------------------------------------------------ */

/** 行大小上限（原始符号: YJ @120582 = 4096） */
export const MAX_LINE_BYTES = 4096;

/** 网关问题对话框（原始符号: nir @120585 的 zod 形状） */
export interface GatewayQuestion {
  state: string;
  shown: string;
  shownLabel: string;
  title: string;
  detail?: string;
  confirmLabel: string;
  cancelLabel: string;
}

/** 轮询中的设备码（原始符号: rir @120594） */
export interface GatewayCode {
  detail: string;
  userCode: string;
  verificationUriLabel?: string;
  verificationUri?: string;
  browserUrl?: string;
}

/** 解析结果（原始符号: iir 的返回 discriminated union） */
export type GatewayLine =
  | { kind: "mismatch" }
  | { kind: "question"; question: GatewayQuestion }
  | { kind: "code"; code: GatewayCode }
  | { kind: "error"; message: string }
  | { kind: "saving" }
  | { kind: "done" }
  | { kind: "step" };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || isString(value);
}

function isHttpUrl(value: unknown): boolean {
  return isOptionalString(value) && (value === undefined || /^https?:\/\//i.test(value));
}

function matchesQuestionShape(value: Record<string, unknown>): value is Record<string, unknown> & GatewayQuestion {
  return (
    isString(value.state) &&
    isString(value.shown) &&
    isString(value.shownLabel) &&
    isString(value.title) &&
    isOptionalString(value.detail) &&
    isString(value.confirmLabel) &&
    isString(value.cancelLabel)
  );
}

function matchesCodeShape(value: Record<string, unknown>): value is Record<string, unknown> & GatewayCode {
  return (
    isString(value.detail) &&
    isString(value.userCode) &&
    isOptionalString(value.verificationUriLabel) &&
    isHttpUrl(value.verificationUri) &&
    isHttpUrl(value.browserUrl)
  );
}

/**
 * 网关登录 stdout 行 → 协议消息（原始符号: iir @120599）。
 * 每一步都要求 JSON 键序无关的完全匹配（isDeepStrictEqual），多余/缺失字段
 * 一律按 "mismatch" 处理，交由上层触发降级停止。
 */
export function parseGatewayLine(line: string): GatewayLine | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return;
  }
  if (!isPlainObject(parsed)) return;
  const version = parsed.version;
  const state = parsed.state;
  if (typeof version !== "string" || typeof state !== "string") return;
  if (version !== "1") return { kind: "mismatch" };
  // 原始用 isDeepStrictEqual($a(t), t) 拒绝带额外键的载荷；$a 为键排序后的深拷贝。
  const noExtraKeys = (() => {
    const sorted = JSON.parse(sortedStableStringify(parsed)) as Record<string, unknown>;
    return sortedStableStringify(sorted) === sortedStableStringify(parsed);
  })();
  if ("shown" in parsed) {
    return matchesQuestionShape(parsed) && noExtraKeys ? { kind: "question", question: parsed } : { kind: "mismatch" };
  }
  switch (state) {
    case "polling": {
      return matchesCodeShape(parsed) && noExtraKeys ? { kind: "code", code: parsed } : { kind: "mismatch" };
    }
    case "error": {
      const ok = isString(parsed.message) && isOptionalString(parsed.detail) && noExtraKeys;
      if (!ok) return { kind: "mismatch" };
      const message = sanitizeMessage(
        truncateForDisplay([parsed.message as string, parsed.detail as string | undefined].filter(Boolean).join(" "), MAX_LINE_BYTES),
      );
      return { kind: "error", message };
    }
    case "saving":
      return { kind: "saving" };
    case "done":
      return { kind: "done" };
    default:
      return { kind: "step" };
  }
}

/* ------------------------------------------------------------------ */
/* 状态机（原始 bqe @120615）                                          */
/* ------------------------------------------------------------------ */

/** 总超时（原始符号: sir @120609 = 1200000ms = 20 分钟） */
export const GATEWAY_LOGIN_TIMEOUT_MS = 1200000;
/** 保存卡住的提醒时限（原始符号: air @120610 = 60000ms） */
export const SAVE_STUCK_TIMER_MS = 60000;
/** 协议不匹配文案（原始符号: lir @120611，全文照抄） */
export const PROTOCOL_MISMATCH_MESSAGE =
  "The sign-in stopped because this version of the extension can't show one of its steps. Updating the extension may help.";

/** 宿主对子进程事件的回调面（原 bqe 构造第二参 host） */
export interface GatewayLoginHost {
  logger: { log(message: string, ...rest: unknown[]): void; warn(message: string, ...rest: unknown[]): void; error(message: string, ...rest: unknown[]): void };
  ask(question: Record<string, unknown>, signal: AbortSignal): Promise<boolean>;
  onCode(code: GatewayCode): void;
}

/** 子进程运行状态（原 bqe.progress） */
type GatewayProgress =
  | { at: "silent" }
  | { at: "talking" }
  | { at: "saving" }
  | { at: "closed"; reason: string | undefined }
  | { at: "failed"; reason: string; saveBegan: boolean }
  | { at: "done" };

/** 登录结束结果（原 bqe.resolveEnd 的参数） */
export interface GatewayLoginEnd {
  saveBegan: boolean;
  failure?: string;
}

/** 供 spawn 使用的最小子进程面（原生 ChildProcess 的子集，便于测试注入） */
export interface GatewayChildProcessLike {
  stdin: { write(chunk: string): unknown; end(): unknown; on(event: "error", listener: () => void): unknown };
  stdout: { on(event: "data", listener: (chunk: unknown) => void): unknown };
  stderr: { setEncoding(encoding: string): unknown; on(event: "data", listener: (chunk: unknown) => void): unknown; destroy(): unknown };
  on(event: "error", listener: (error: Error) => void): unknown;
  on(event: "exit", listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown;
  on(event: "close", listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown;
  kill(signal?: NodeJS.Signals): unknown;
  killed: boolean;
}

/**
 * 网关登录子进程状态机（原始符号: bqe @120615）。
 * silent → talking（首条协议行）→ saving/done/failed/closed；
 * stop() 只在 silent/talking 态生效；done/error 后主动 expectExit（stdin.end + SIGTERM/SIGKILL）。
 */
export class GatewayLoginProcess {
  private child: GatewayChildProcessLike;
  private host: GatewayLoginHost;
  private command: string;
  private hostsOwnProgram: boolean;
  private progress: GatewayProgress = { at: "silent" };
  private withdrawn = new AbortController();
  private stderr = "";
  private killTimers: ReturnType<typeof setTimeout>[] = [];
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private pipesTimer: ReturnType<typeof setTimeout> | undefined;
  private resolveEnd!: (result: GatewayLoginEnd) => void;
  readonly end: Promise<GatewayLoginEnd> = new Promise((resolve) => {
    this.resolveEnd = resolve;
  });

  constructor(child: GatewayChildProcessLike, host: GatewayLoginHost, command: string, hostsOwnProgram: boolean) {
    this.child = child;
    this.host = host;
    this.command = command;
    this.hostsOwnProgram = hostsOwnProgram;
    child.stderr.setEncoding("utf-8");
    child.stderr.on("data", (chunk) => {
      this.stderr = (this.stderr + String(chunk)).slice(-MAX_LINE_BYTES);
    });
    child.stdin.on("error", () => {});
    readline.createInterface({ input: child.stdout as unknown as NodeJS.ReadableStream }).on("line", (line) => this.read(line));
    child.on("error", (error) => this.couldNotRun(error));
    child.on("exit", () => {
      // 原始实现把 (stdout, stderr) 作为定时器参数传入后销毁，防止句柄悬挂。
      this.pipesTimer = setTimeout(
        ({ stdout, stderr }: { stdout: { destroy(): unknown }; stderr: { destroy(): unknown } }) => {
          stdout.destroy();
          stderr.destroy();
        },
        1000,
        child as unknown as { stdout: { destroy(): unknown }; stderr: { destroy(): unknown } },
      );
    });
    child.on("close", (code) => this.closed(code));
  }

  private moveTo(progress: GatewayProgress): void {
    clearTimeout(this.saveTimer);
    this.progress = progress;
    if (progress.at !== "talking") this.withdrawn.abort();
  }

  /** 请求停止（仅 silent/talking 态有效，原始符号: stop @120638） */
  stop(reason?: string): void {
    if (this.progress.at !== "silent" && this.progress.at !== "talking") return;
    this.moveTo({ at: "closed", reason });
    this.expectExit();
  }

  private expectExit(): void {
    this.child.stdin.end();
    this.killTimers.push(
      setTimeout((child) => (child as GatewayChildProcessLike).kill("SIGTERM"), 5000, this.child),
      setTimeout((child) => (child as GatewayChildProcessLike).kill("SIGKILL"), 7000, this.child),
    );
  }

  private read(line: string): void {
    const message = parseGatewayLine(line);
    const { at } = this.progress;
    if (message === undefined || at === "done" || at === "failed") return;
    const wasQuiet = at === "silent" || at === "talking";
    if (wasQuiet) this.moveTo({ at: "talking" });
    switch (message.kind) {
      case "step":
        return;
      case "saving": {
        this.killTimers.forEach(clearTimeout);
        this.moveTo({ at: "saving" });
        this.saveTimer = setTimeout(
          (resolve) =>
            (resolve as (result: GatewayLoginEnd) => void)({
              saveBegan: true,
              failure:
                "Saving your sign-in is taking a while. If your computer is asking for a password or permission, answer it.",
            }),
          SAVE_STUCK_TIMER_MS,
          this.resolveEnd,
        );
        return;
      }
      case "done":
        if (at !== "closed") {
          this.moveTo({ at: "done" });
          this.expectExit();
        }
        return;
      case "error":
        if (at !== "closed") {
          this.moveTo({ at: "failed", reason: message.message, saveBegan: at === "saving" });
          this.expectExit();
        }
        return;
      case "mismatch":
        return this.stop(PROTOCOL_MISMATCH_MESSAGE);
      case "code":
        if (wasQuiet) this.host.onCode(message.code);
        return;
      case "question":
        if (wasQuiet) this.put(message.question as unknown as Record<string, unknown>);
    }
  }

  private async put(question: Record<string, unknown>): Promise<void> {
    let accepted = false;
    try {
      accepted = await this.host.ask(question, this.withdrawn.signal);
    } catch (error) {
      this.host.logger.error(`A sign-in question could not be asked: ${error}`);
    }
    if (!accepted) this.stop();
    else if (this.progress.at === "talking") {
      const { state, shown } = question;
      this.child.stdin.write(JSON.stringify({ state, shown, accept: true }) + "\n");
    }
  }

  private couldNotRun(error: Error): void {
    this.host.logger.error(`claude auth login could not run: ${error}`);
    if (this.progress.at === "silent") {
      this.moveTo({ at: "failed", reason: spawnFailureMessage(this.command, error, this.hostsOwnProgram), saveBegan: false });
    }
  }

  private closed(code: number | null): void {
    this.killTimers.forEach(clearTimeout);
    clearTimeout(this.saveTimer);
    clearTimeout(this.pipesTimer);
    this.withdrawn.abort();
    const endedEarly = `The sign-in ended before it finished (${code === null ? "stopped" : `exit code ${code}`}). Try again.`;
    switch (this.progress.at) {
      case "done":
        return this.resolveEnd(code === 0 || this.child.killed ? { saveBegan: true } : { saveBegan: true, failure: endedEarly });
      case "saving":
        return this.resolveEnd({ saveBegan: true, failure: endedEarly });
      case "failed":
        return this.resolveEnd({ saveBegan: this.progress.saveBegan, failure: this.progress.reason });
      case "closed":
        return this.resolveEnd({ saveBegan: false, failure: this.progress.reason });
      case "talking":
        return this.resolveEnd({ saveBegan: false, failure: endedEarly });
      case "silent":
        return this.resolveEnd({ saveBegan: false, failure: summarizeStderr(this.stderr) ?? endedEarly });
    }
  }
}

/* ------------------------------------------------------------------ */
/* 入口（原始 Sqe @120750）                                            */
/* ------------------------------------------------------------------ */

/** 仅允许一个网关登录在飞（原始符号: iF 模块级变量） */
let latestGatewayLogin: AbortController | undefined;

/** runGatewayLogin 的参数（原 Sqe 解构：binaryInfo/signal + host 字段） */
export interface RunGatewayLoginOptions extends GatewayLoginHost {
  binaryInfo: ClaudeBinaryResolution;
  signal: AbortSignal;
}

/**
 * 运行 `claude auth login --gateway-json`（原始符号: Sqe @120750）。
 * 之前的网关登录会被 abort；20 分钟总超时；任何 abort 都转成子进程 stop()。
 */
export async function runGatewayLogin(options: RunGatewayLoginOptions): Promise<GatewayLoginEnd> {
  const { binaryInfo, signal, ...host } = options;
  if (signal.aborted) return { saveBegan: false };
  latestGatewayLogin?.abort();
  const superseded = new AbortController();
  latestGatewayLogin = superseded;
  const { command, args } = buildCliCommand(binaryInfo, ["auth", "login", "--gateway-json"]);
  const hostsOwnProgram = binaryInfo.viaProcessWrapper === false;
  let child: GatewayChildProcessLike;
  try {
    child = spawn(command, args, {
      cwd: os.homedir(),
      env: { ...process.env, ...gatewayChildEnv(binaryInfo).env },
      windowsHide: true,
    }) as unknown as GatewayChildProcessLike;
  } catch (error) {
    host.logger.error(`claude auth login could not be spawned: ${error}`);
    return { saveBegan: false, failure: spawnFailureMessage(command, error, hostsOwnProgram) };
  }
  const gatewayProcess = new GatewayLoginProcess(child, { ...host }, command, hostsOwnProgram);
  const abortWiring = new AbortController();
  for (const abortSignal of [signal, superseded.signal]) {
    abortSignal.addEventListener("abort", () => gatewayProcess.stop(), { signal: abortWiring.signal });
  }
  AbortSignal.timeout(GATEWAY_LOGIN_TIMEOUT_MS).addEventListener(
    "abort",
    () => gatewayProcess.stop("The sign-in timed out. Try again."),
    { signal: abortWiring.signal },
  );
  try {
    return await gatewayProcess.end;
  } finally {
    abortWiring.abort();
    if (latestGatewayLogin === superseded) latestGatewayLogin = undefined;
  }
}

/** 剥掉宿主会话标记的子进程环境（原始符号: Ui @115066） */
export function gatewayChildEnv(binaryInfo: ClaudeBinaryResolution): ClaudeBinaryResolution {
  return {
    ...binaryInfo,
    env: {
      ...binaryInfo.env,
      CLAUDECODE: undefined,
      CLAUDE_CODE_CHILD_SESSION: undefined,
      TRACEPARENT: undefined,
      TRACESTATE: undefined,
    },
  };
}

/** 错误上的 string 字段（供宿主读取失败原因；原始 hl 的子集） */
export function failureReasonOf(error: unknown): string | undefined {
  return errorStringProperty(error, "reason");
}
