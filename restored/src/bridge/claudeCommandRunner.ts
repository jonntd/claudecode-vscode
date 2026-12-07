/**
 * claudeCommandRunner + configManagers —— CLI 子命令执行器与配置管理器族
 * （原始符号: bundle.pretty.js 114937-116215）。
 *
 * 这是 UI 设置操作的实际执行层：webview 点按钮 → mn/Dm.processRequest → 这些类 → spawn `claude` CLI 子命令。
 *
 * 架构：
 *   - `YE`  → execClaudeCommand：通用 execFile 封装（killGrace 12000ms、maxBuffer 16000、超时 SIGKILL）
 *   - `RX`  → ClaudeCommandSpawnError
 *   - `rs`  → runClaudeJsonSubcommand：spawn [subcommand, --json] + JSON stdin，返回 {code,stdout,stderr,stopped?}
 *   - `Bo`  → StoppedEditError（timeout/output/unexpected 停止原因）
 *   - `Ui`  → stripNestedSessionEnv（剥 CLAUDECODE/CLAUDE_CODE_CHILD_SESSION/TRACEPARENT/TRACESTATE）
 *   - `Tm`  → truncateForLog（智能截断 + 按分隔符回退）
 *   - `km`  → cleanErrorMessage（ANSI 剥离 + "Error: " 前缀去除）
 *   - `N_`  → parseLastJsonLine（末行 JSON + zod 校验）
 *   - `Dl`  → editFailureMessage / `L_` → stopReasonText
 *   - `NU/OX` → stringProp/objectProp 安全取值
 *
 * 配置管理器（每个管理一类设置，统一 edit(input, cwd) 接口）：
 *   - `PX` → HookConfigManager          spawn `claude edit-hook --json`
 *   - `UU` → HookEditRefusedError
 *   - `IX` → McpConfigManager           spawn `claude mcp add/remove --json`（args 构造 + env/header 脱敏）
 *   - `UX` → MemorySettingsConfigManager spawn `claude edit-memory-settings --json`
 *   - `FX` → SkillOverridesConfigManager spawn `claude edit-skill-overrides --json`
 *   - `$X` → ChromeSettingsConfigManager spawn `claude edit-chrome-settings --json`
 *   - `BX` → SandboxSettingsConfigManager spawn `claude edit-sandbox-settings --json`
 *   - `zX` → PermissionRulesConfigManager spawn `claude edit-permission-rules --json`（返回 warnings+stored）
 *   - `jX` → DesignLoginManager          spawn `claude design-login --json`（readline 流式 + pages/done 事件 + 360s 超时）
 *
 * 可观察字符串（子命令名、env 名、错误文案、MCP 参数构造）逐字一致。
 */

import { execFile, spawn } from "child_process";
import * as fsSync from "fs";
import * as os from "os";
import * as path from "path";
import * as readline from "readline";

// ---------------------------------------------------------------------------
// 通用执行器（原始 YE/RX/Tm/km/m3e 等）
// ---------------------------------------------------------------------------

const KILL_GRACE_MS = 12000; // Xer
const DEFAULT_MAX_BUFFER = 16000; // Ak
const MAXBUFFER_CODE = "ERR_CHILD_PROCESS_STDIO_MAXBUFFER"; // MU

export interface ClaudeBinaryInfo {
  command: string;
  args: string[];
  env: Record<string, string | undefined>;
  pathToClaudeCodeExecutable?: string;
}

export interface ExecResult {
  code: number | string | null;
  timedOut: boolean;
  signal: string | null;
  stdout: string;
  stderr: string;
}

/** `RX`：spawn 失败错误 */
export class ClaudeCommandSpawnError extends Error {
  code: string | undefined;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
    this.name = "ClaudeCommandSpawnError";
  }
}

/** `NU`：安全取 string 属性 */
function stringProp(error: unknown, key: string): string | undefined {
  const value = objectProp(error, key);
  return typeof value === "string" ? value : undefined;
}

/** `OX`：安全取属性 */
function objectProp(error: unknown, key: string): unknown {
  return typeof error === "object" && error !== null && key in error ? Reflect.get(error, key) : undefined;
}

/** `m3e`：spawn 错误 → ClaudeCommandSpawnError */
function spawnErrorToClaudeError(error: unknown, command: string, cwd: string): ClaudeCommandSpawnError {
  const code = stringProp(error, "code");
  if (code === "ENOENT" && !fsSync.existsSync(cwd)) {
    return new ClaudeCommandSpawnError(
      `Working directory not found: ${cwd}. If this session's folder was deleted, re-open the project and try again.`,
      code,
    );
  }
  return new ClaudeCommandSpawnError(`Couldn't start Claude Code at ${command} (${code ?? "unknown error"}).`, code);
}

/** `YE`：通用 execFile 封装（超时 SIGKILL、killGrace、stdin 写入） */
export function execClaudeCommand(options: {
  binaryInfo: ClaudeBinaryInfo;
  args: string[];
  cwd: string;
  timeoutMs: number;
  maxBuffer: number;
  stdin?: string;
  env?: Record<string, string | undefined>;
  killGraceMs?: number;
}): Promise<ExecResult> {
  const { binaryInfo, args, cwd, timeoutMs, maxBuffer, stdin, env } = options;
  const killGraceMs = options.killGraceMs ?? KILL_GRACE_MS;
  const { command, args: commandArgs } = resolveBinaryCommand(binaryInfo, args);
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (callback: () => void) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        callback();
      }
    };
    let child: ReturnType<typeof execFile> | undefined;
    const timer = setTimeout(() => {
      settle(() => resolve({ code: null, timedOut: true, signal: "SIGKILL", stdout: "", stderr: "" }));
      try {
        child?.kill("SIGKILL");
      } catch {
        // 进程已退出
      }
    }, timeoutMs + killGraceMs);
    try {
      child = execFile(
        command,
        commandArgs,
        {
          cwd,
          env: { ...process.env, ...binaryInfo.env, ...env },
          encoding: "utf-8",
          timeout: timeoutMs,
          windowsHide: true,
          maxBuffer,
        },
        (error, stdout, stderr) => {
          if (stringProp(error, "syscall")?.startsWith("spawn") === true) {
            settle(() => reject(spawnErrorToClaudeError(error, command, cwd)));
            return;
          }
          const killed = objectProp(error, "killed") === true || stringProp(error, "syscall") === "kill";
          const code = objectProp(error, "code");
          settle(() =>
            resolve({
              code: !error ? 0 : killed ? null : typeof code === "number" || typeof code === "string" ? code : null,
              timedOut: killed,
              signal: stringProp(error, "signal") ?? null,
              stdout: typeof stdout === "string" ? stdout : "",
              stderr: typeof stderr === "string" ? stderr : "",
            }),
          );
        },
      );
    } catch (error) {
      settle(() => reject(spawnErrorToClaudeError(error, command, cwd)));
      return;
    }
    if (stdin !== undefined && child.stdin) {
      child.stdin.on("error", () => {});
      child.stdin.end(stdin);
    }
  });
}

/** `ws`：binaryInfo → [command, ...args] */
function resolveBinaryCommand(binaryInfo: ClaudeBinaryInfo, extraArgs: string[]): { command: string; args: string[] } {
  return { command: binaryInfo.command, args: [...binaryInfo.args, ...extraArgs] };
}

/** `y3e`：执行结果 → 人类可读原因 */
function exitReasonText(result: ExecResult, timeoutMs: number): string {
  return result.timedOut
    ? `timed out after ${timeoutMs / 1000}s`
    : result.code !== null
      ? `exited with code ${result.code}`
      : `killed by ${result.signal ?? "signal"}`;
}

// ---------------------------------------------------------------------------
// 输出处理（原始 Tm/h3e/b3e/LU/km/N_）
// ---------------------------------------------------------------------------

const WORD_BOUNDARY_RE = /\S/; // Tw

/** `Tm`：智能截断（超限时按分隔符回退） */
export function truncateForLog(text: string, maxLength = DEFAULT_MAX_BUFFER, markers: string[] = []): string {
  if (text.length <= maxLength) return text;
  const earlyMarkers = markers
    .map((marker) => {
      const pos = marker === "" ? -1 : text.indexOf(marker);
      return { marker, pos };
    })
    .filter(({ pos }) => pos !== -1 && pos < maxLength);
  let cut = findWordBoundary(text, maxLength);
  for (let retry = true; retry && cut > 0; ) {
    retry = false;
    for (const { marker } of earlyMarkers) {
      const lastPos = text.lastIndexOf(marker, cut - 1);
      if (lastPos !== -1 && lastPos + marker.length > cut) {
        cut = findWordBoundary(text, lastPos);
        retry = true;
      }
    }
  }
  return cut === 0 ? "" : `${text.slice(0, cut)} …[+${text.length - cut} chars]`;
}

/** `h3e`：向前找词边界 */
function findWordBoundary(text: string, from: number): number {
  let pos = from;
  while (pos > 0 && !WORD_BOUNDARY_RE.test(text.charAt(pos))) pos--;
  return pos;
}

/** `km`：ANSI 剥离 + Error 前缀去除 */
export function cleanErrorMessage(stderr: string): string | undefined {
  return (
    truncateForLog(stderr)
      .replace(/\u001B\[[0-9;]*m/g, "")
      .trim()
      .replace(/^Error:\s*/, "") || undefined
  );
}

/** `LU`：字符计数文案 */
function characterCount(length: number): string {
  return `${length} ${length === 1 ? "character" : "characters"}`;
}

/** `b3e`：解析 stdout JSON（含前后杂文错误诊断） */
export function parseJsonOutput(stdout: string): unknown {
  try {
    return JSON.parse(stdout);
  } catch {
    const jsonStart = stdout.search(/[[{]/);
    const prefixLength = jsonStart > 0 ? stdout.slice(0, jsonStart).trim().length : 0;
    throw Error("Claude Code sent a reply that couldn't be read. Please try again.");
  }
}

/** `N_`：末行 JSON + zod safeParse */
export function parseLastJsonLine<T>(stdout: string, schema: { safeParse(value: unknown): { success: boolean; data?: T } }): T | undefined {
  const lines = stdout.trim().split("\n");
  for (let index = lines.length - 1; index >= 0; index--) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(lines[index] ?? "");
    } catch {
      continue;
    }
    const result = schema.safeParse(parsed);
    if (result.success) return result.data;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// 环境剥离与子命令执行（原始 Ui/rs/Dl/L_/Bo）
// ---------------------------------------------------------------------------

/** `Ui`：剥离嵌套会话 env（防递归） */
export function stripNestedSessionEnv(binaryInfo: ClaudeBinaryInfo): ClaudeBinaryInfo {
  return {
    ...binaryInfo,
    env: { ...binaryInfo.env, CLAUDECODE: undefined, CLAUDE_CODE_CHILD_SESSION: undefined, TRACEPARENT: undefined, TRACESTATE: undefined } as Record<string, string | undefined>,
  };
}

export type StopReason = "output" | "timeout" | "unexpected";

export interface SubcommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
  stopped?: StopReason;
}

/** `rs`：spawn `claude <subcommand> --json` + JSON stdin */
export async function runClaudeJsonSubcommand(options: {
  binaryInfo: ClaudeBinaryInfo;
  subcommand: string;
  extraArgs?: string[];
  input: object;
  cwd: string;
}): Promise<SubcommandResult> {
  if (!options.binaryInfo.pathToClaudeCodeExecutable) {
    throw Error("Claude Code is not installed with this extension.");
  }
  const result = await execClaudeCommand({
    binaryInfo: options.binaryInfo,
    args: [options.subcommand, "--json", ...(options.extraArgs ?? [])],
    cwd: options.cwd,
    timeoutMs: 30000,
    maxBuffer: 1048576,
    stdin: JSON.stringify(options.input),
  });
  const { stdout, stderr } = result;
  if (result.code === MAXBUFFER_CODE) return { code: null, stopped: "output", stdout, stderr };
  if (result.timedOut) return { code: null, stopped: "timeout", stdout, stderr };
  return typeof result.code === "number"
    ? { code: result.code, stdout, stderr }
    : { code: null, stopped: "unexpected", stdout, stderr };
}

/** `Bo`：编辑被停止（timeout/output/unexpected） */
export class StoppedEditError extends Error {
  reason: StopReason;
  constructor(message: string, reason: StopReason) {
    super(message);
    this.reason = reason;
  }
}

/** `Dl`：编辑失败 → 用户可读消息 */
export function editFailureMessage(result: SubcommandResult, what: string): string {
  return (
    (result.stopped === "output" ? undefined : cleanErrorMessage(result.stderr)) ??
    `Claude Code could not save ${what} (${stopReasonText(result) ?? `exit code ${result.code}`}).`
  );
}

/** `L_`：停止原因 → 文案 */
export function stopReasonText(result: SubcommandResult): string | undefined {
  switch (result.stopped) {
    case "output":
      return "more than 1 MB of output";
    case "timeout":
      return "timed out";
    case "unexpected":
      return "stopped unexpectedly";
    case undefined:
      return undefined;
  }
}

// ---------------------------------------------------------------------------
// Hook 配置管理器（原始 PX/UU/Jer）
// ---------------------------------------------------------------------------

export interface HookEditRefusal {
  code: string;
  file: string;
}

/** `UU`：hook 编辑被拒绝 */
export class HookEditRefusedError extends Error {
  refusal: HookEditRefusal;
  constructor(message: string, refusal: HookEditRefusal) {
    super(message);
    this.refusal = refusal;
    this.name = "HookEditRefusedError";
  }
}

/** `Jer`：从 stdout 末行提取 refusal */
function parseHookRefusal(stdout: string): HookEditRefusal | undefined {
  try {
    const parsed = JSON.parse(stdout.trim().split("\n").pop() ?? "");
    if (
      parsed !== null &&
      typeof parsed === "object" &&
      "refusal" in parsed &&
      parsed.refusal !== null &&
      typeof parsed.refusal === "object" &&
      "file" in parsed.refusal &&
      typeof parsed.refusal.file === "string" &&
      "code" in parsed.refusal
    ) {
      return { code: parsed.refusal.code, file: parsed.refusal.file };
    }
  } catch {
    // 非 JSON 末行
  }
  return undefined;
}

/** `PX`：`claude edit-hook --json` */
export class HookConfigManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async edit(input: object, cwd: string): Promise<void> {
    const result = await runClaudeJsonSubcommand({
      binaryInfo: stripNestedSessionEnv(this.getClaudeBinary()),
      subcommand: "edit-hook",
      input,
      cwd,
    });
    if (result.code !== 0) {
      this.logger.error(`claude edit-hook failed (${stopReasonText(result) ?? `exit code ${result.code}`})`);
      const message = editFailureMessage(result, "the hook");
      const refusal = parseHookRefusal(result.stdout);
      throw refusal !== undefined ? new HookEditRefusedError(message, refusal) : result.stopped !== undefined ? new StoppedEditError(message, result.stopped) : Error(message);
    }
  }
}

// ---------------------------------------------------------------------------
// MCP 配置管理器（原始 IX/Qer/etr/ttr/S3e/ntr/rtr/otr）
// ---------------------------------------------------------------------------

const MCP_TIMEOUT_MS = 30000; // E3e
const MCP_MAX_BUFFER = 10485760; // v3e

export interface McpAddRequest {
  type: "add_mcp_server";
  name: string;
  scope: string;
  config: { transport: "stdio" | "http" | "sse"; command?: string; args?: string[]; env?: string[]; url?: string; headers?: string[] };
}

/** `Qer`：add 请求 → CLI args */
function buildMcpAddArgs(request: McpAddRequest): string[] {
  const { name, scope, config } = request;
  const args = ["mcp", "add", "--scope", scope, "--transport", config.transport];
  if (config.transport === "stdio") {
    for (const env of config.env ?? []) args.push("--env", env);
    args.push("--", name, config.command!, ...(config.args ?? []));
  } else {
    for (const header of config.headers ?? []) args.push("--header", header);
    args.push("--", name, config.url!);
  }
  return args;
}

/** `etr`：remove 请求 → CLI args */
function buildMcpRemoveArgs(request: { name: string; scope: string }): string[] {
  return ["mcp", "remove", "--scope", request.scope, "--", request.name];
}

/** `ttr`：CLI args → 脱敏展示串（env/header 值替换为 <redacted>） */
function redactMcpArgsForLog(args: string[]): string {
  const display: string[] = [];
  let index = 0;
  while (index < args.length && args[index] !== "--") {
    const arg = args[index] ?? "";
    if (arg === "--env") {
      const value = args[index + 1] ?? "";
      const eq = value.indexOf("=");
      const key = eq > 0 ? value.slice(0, eq) : "";
      display.push(arg, `${key}=<redacted>`);
      index += 2;
      continue;
    }
    if (arg === "--header") {
      const value = args[index + 1] ?? "";
      const colon = value.indexOf(":");
      const key = colon > 0 ? value.slice(0, colon) : "";
      display.push(arg, `${key}: <redacted>`);
      index += 2;
      continue;
    }
    display.push(arg);
    index++;
  }
  if (args[index] === "--") {
    display.push("--", args[index + 1] ?? "");
    if (index + 2 < args.length) display.push("…");
  }
  return display.join(" ");
}

/** `S3e`：请求 → 敏感值列表（用于 stderr 脱敏） */
function extractSensitiveValues(request: McpAddRequest): string[] {
  if (request.type !== "add_mcp_server") return [];
  const values: string[] = [];
  const { config } = request;
  if (config.transport === "stdio") {
    for (const env of config.env ?? []) {
      const eq = env.indexOf("=");
      const value = eq >= 0 ? env.slice(eq + 1) : "";
      if (value.length >= 4) values.push(value);
    }
    if (config.command !== undefined && config.command.length >= 6) values.push(config.command);
    for (const arg of config.args ?? []) if (arg.length >= 6) values.push(arg);
  } else {
    for (const header of config.headers ?? []) {
      const colon = header.indexOf(":");
      const value = colon >= 0 ? header.slice(colon + 1).trim() : "";
      if (value.length >= 4) values.push(value);
    }
    if (config.url !== undefined && config.url.length >= 4) values.push(config.url);
  }
  return expandSensitiveCandidates(values); // ntr
}

/** `ntr`：展开脱敏候选（全文 + 按空白 + 按 URL 分隔符 + JSON 转义形态） */
function expandSensitiveCandidates(values: string[]): string[] {
  const expanded = new Set<string>();
  for (const value of values) {
    expanded.add(value);
    for (const part of value.split(/\s+/)) if (part.length >= 4) expanded.add(part);
    for (const part of value.split(/[/:@?&=#]+/)) if (part.length >= 6) expanded.add(part);
    const jsonEscaped = JSON.stringify(value).slice(1, -1);
    if (jsonEscaped !== value) expanded.add(jsonEscaped);
  }
  return [...expanded];
}

/** `rtr`：按敏感值列表替换 stderr */
function redactText(text: string, sensitiveValues: string[]): string {
  let result = text;
  for (const value of [...sensitiveValues].sort((a, b) => b.length - a.length)) {
    result = result.split(value).join("<redacted>");
  }
  return result;
}

/** `otr`：结果 → 失败摘要 */
function mcpFailureSummary(result: ExecResult): string {
  if (result.timedOut) return `Claude Code timed out after ${MCP_TIMEOUT_MS / 1000}s`;
  if (result.code === MCP_MAX_BUFFER) return `Claude Code's reply was too large (over ${MCP_MAX_BUFFER / 1024 / 1024} MB)`;
  return typeof result.code === "number"
    ? `Claude Code exited with code ${result.code}`
    : `Claude Code was stopped by ${result.signal ?? "a signal"}`;
}

/** `IX`：`claude mcp add/remove`（UI 添加/删除 MCP 服务器的实际执行层） */
export class McpConfigManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async addServer(request: McpAddRequest, cwd: string): Promise<void> {
    await this.runClaudeCommand(buildMcpAddArgs(request), cwd, extractSensitiveValues(request));
  }

  async removeServer(request: { name: string; scope: string; type?: string }, cwd: string): Promise<void> {
    const sensitive = request.type === "add_mcp_server" ? extractSensitiveValues(request as McpAddRequest) : [];
    await this.runClaudeCommand(buildMcpRemoveArgs(request), cwd, sensitive);
  }

  private async runClaudeCommand(args: string[], cwd: string, sensitiveValues: string[]): Promise<void> {
    const binaryInfo = this.getClaudeBinary();
    if (!binaryInfo.pathToClaudeCodeExecutable) throw Error("Claude binary not available");
    const result = await execClaudeCommand({ binaryInfo, args, cwd, timeoutMs: MCP_TIMEOUT_MS, maxBuffer: MCP_MAX_BUFFER });
    if (result.code === 0) return;
    const summary = mcpFailureSummary(result);
    this.logger.error(`claude ${redactMcpArgsForLog(args)} failed: ${summary}`);
    const cleaned = redactText(
      truncateForLog(result.stderr.trim().replace(/^Error:\s*/, ""), DEFAULT_MAX_BUFFER, sensitiveValues),
      sensitiveValues,
    );
    throw Error(cleaned !== "" ? cleaned : summary);
  }
}

// ---------------------------------------------------------------------------
// 记忆/技能/Chrome/沙箱/权限规则 配置管理器（原始 UX/FX/$X/BX/zX）
// ---------------------------------------------------------------------------

/** `UX`：`claude edit-memory-settings --json` */
export class MemorySettingsConfigManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async edit(input: object, cwd: string): Promise<void> {
    const result = await runClaudeJsonSubcommand({
      binaryInfo: stripNestedSessionEnv(this.getClaudeBinary()),
      subcommand: "edit-memory-settings",
      input,
      cwd,
    });
    if (result.code !== 0) {
      const message = editFailureMessage(result, "the memory setting");
      this.logger.error(`claude edit-memory-settings failed: ${message}`);
      throw result.stopped !== undefined ? new StoppedEditError(message, result.stopped) : Error(message);
    }
  }
}

/** `FX`：`claude edit-skill-overrides --json`（额外剥 CLAUDECODE env） */
export class SkillOverridesConfigManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async edit(input: object, cwd: string): Promise<void> {
    const binaryInfo = this.getClaudeBinary();
    const result = await runClaudeJsonSubcommand({
      binaryInfo: {
        ...binaryInfo,
        env: { ...binaryInfo.env, CLAUDECODE: undefined, CLAUDE_CODE_CHILD_SESSION: undefined, TRACEPARENT: undefined } as Record<string, string | undefined>,
      },
      subcommand: "edit-skill-overrides",
      input,
      cwd,
    });
    if (result.code !== 0) {
      const message = editFailureMessage(result, "the skill state");
      this.logger.error(`claude edit-skill-overrides failed: ${message}`);
      throw result.stopped !== undefined ? new StoppedEditError(message, result.stopped) : Error(message);
    }
  }
}

/** `$X`：`claude edit-chrome-settings --json`（ZE="claude-in-chrome"） */
export const CHROME_SETTINGS_KEY = "claude-in-chrome"; // ZE

export class ChromeSettingsConfigManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async edit(input: object, cwd: string): Promise<void> {
    const binaryInfo = this.getClaudeBinary();
    const result = await runClaudeJsonSubcommand({
      binaryInfo: {
        ...binaryInfo,
        env: {
          ...binaryInfo.env,
          CLAUDECODE: undefined,
          CLAUDE_CODE_CHILD_SESSION: undefined,
          TRACEPARENT: undefined,
          TRACESTATE: undefined,
        } as Record<string, string | undefined>,
      },
      subcommand: "edit-chrome-settings",
      input,
      cwd,
    });
    if (result.code !== 0) {
      const message = editFailureMessage(result, "the Claude in Chrome setting");
      this.logger.error(`claude edit-chrome-settings failed: ${message}`);
      throw result.stopped !== undefined ? new StoppedEditError(message, result.stopped) : Error(message);
    }
  }
}

/** `BX`：`claude edit-sandbox-settings --json` */
export class SandboxSettingsConfigManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async edit(input: object, cwd: string): Promise<void> {
    const result = await runClaudeJsonSubcommand({
      binaryInfo: stripNestedSessionEnv(this.getClaudeBinary()),
      subcommand: "edit-sandbox-settings",
      input,
      cwd,
    });
    if (result.code !== 0) {
      const message = editFailureMessage(result, "the sandbox setting");
      this.logger.error(`claude edit-sandbox-settings failed: ${message}`);
      throw result.stopped !== undefined ? new StoppedEditError(message, result.stopped) : Error(message);
    }
  }
}

/** `zX`：`claude edit-permission-rules --json`（返回 warnings + stored） */
export interface PermissionRuleEditResult {
  warnings: string[];
  stored: string[];
}

export class PermissionRulesConfigManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async edit(input: object, cwd: string): Promise<PermissionRuleEditResult> {
    const result = await runClaudeJsonSubcommand({
      binaryInfo: stripNestedSessionEnv(this.getClaudeBinary()),
      subcommand: "edit-permission-rules",
      input,
      cwd,
    });
    if (result.code !== 0) {
      this.logger.error(`claude edit-permission-rules failed (${stopReasonText(result) ?? `exit code ${result.code}`})`);
      const message = editFailureMessage(result, "the permission rule");
      throw result.stopped !== undefined ? new StoppedEditError(message, result.stopped) : Error(message);
    }
    return parsePermissionRuleResult(result.stdout);
  }
}

/** `Etr`：stdout 末行 JSON → { warnings, stored } */
function parsePermissionRuleResult(stdout: string): PermissionRuleEditResult {
  const lastLine = stdout.trim().split("\n").at(-1) ?? "";
  const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  try {
    const parsed = JSON.parse(lastLine);
    if (typeof parsed === "object" && parsed !== null) {
      const { warnings, stored } = parsed as { warnings?: unknown; stored?: unknown };
      return { warnings: strings(warnings), stored: strings(stored) };
    }
  } catch {
    // 非 JSON 末行
  }
  return { warnings: [], stored: [] };
}

// ---------------------------------------------------------------------------
// Design 登录管理器（原始 jX/btr/HX/K3e/W3e/Str）
// ---------------------------------------------------------------------------

const DESIGN_LOGIN_TIMEOUT_MS = 360000; // btr
const DESIGN_LOGIN_START_ERROR = "The sign-in could not start. Check that Claude Code is installed with this extension, then try again."; // HX

export interface DesignLoginPages {
  url: string;
  manualUrl: string;
  manualFirst: boolean;
}

export interface DesignLoginOutcome {
  ok: boolean;
  message?: string;
}

export interface DesignLoginSession {
  pages: Promise<DesignLoginPages>;
  outcome: Promise<DesignLoginOutcome>;
  submitCode(code: string): void;
  cancel(): void;
}

/** `K3e`：行 → JSON 对象 */
function parseJsonLine(line: string): Record<string, unknown> | undefined {
  try {
    const parsed = JSON.parse(line);
    return parsed !== null && typeof parsed === "object" ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** `W3e`：立即失败的登录会话 */
function failedLoginSession(message: string): DesignLoginSession {
  const pages = Promise.reject(Error(message));
  pages.catch(() => {});
  return {
    pages,
    outcome: Promise.resolve({ ok: false, message }),
    submitCode: () => {},
    cancel: () => {},
  };
}

/** `Str`：design-login 子进程 env */
function designLoginEnv(binaryInfo: ClaudeBinaryInfo): NodeJS.ProcessEnv {
  return { ...process.env, ...stripNestedSessionEnv(binaryInfo).env };
}

/** `jX`：`claude design-login --json`（readline 流式 + pages/done 事件 + 360s 超时） */
export class DesignLoginManager {
  constructor(
    private logger: { error(message: string): void },
    private getClaudeBinary: () => ClaudeBinaryInfo,
  ) {}

  async status(cwd: string): Promise<{ available: boolean; signed_in: boolean; can_sign_in_here: boolean; reason?: string }> {
    const result = await runClaudeJsonSubcommand({
      binaryInfo: stripNestedSessionEnv(this.getClaudeBinary()),
      subcommand: "design-login",
      extraArgs: ["--status"],
      input: {},
      cwd,
    });
    if (result.code !== 0) {
      throw Error(
        cleanErrorMessage(result.stderr) ??
          `The Claude Design sign-in state could not be read (${stopReasonText(result) ?? `exit code ${result.code}`}).`,
      );
    }
    const parsed = parseJsonLine(result.stdout.trim().split("\n").pop() ?? "");
    if (
      parsed === undefined ||
      typeof parsed.available !== "boolean" ||
      typeof parsed.signed_in !== "boolean" ||
      typeof parsed.can_sign_in_here !== "boolean"
    ) {
      throw Error("The Claude Design sign-in state could not be read.");
    }
    return {
      available: parsed.available,
      signed_in: parsed.signed_in,
      can_sign_in_here: parsed.can_sign_in_here,
      ...(typeof parsed.reason === "string" && { reason: parsed.reason }),
    };
  }

  signIn(cwd: string): DesignLoginSession {
    const binaryInfo = this.getClaudeBinary();
    if (!binaryInfo.pathToClaudeCodeExecutable) return failedLoginSession("Claude Code is not installed with this extension.");
    const { command, args } = resolveBinaryCommand(binaryInfo, ["design-login", "--json"]);
    let resolvePages: (value: DesignLoginPages) => void;
    let rejectPages: (error: Error) => void;
    const pages = new Promise<DesignLoginPages>((resolve, reject) => {
      resolvePages = resolve;
      rejectPages = reject;
    });
    pages.catch(() => {});
    let resolveOutcome: (value: DesignLoginOutcome) => void;
    const outcome = new Promise<DesignLoginOutcome>((resolve) => {
      resolveOutcome = resolve;
    });
    let finished = false;
    let stderrBuffer = "";

    const killProcess = () => {
      child.stdin?.end();
      const sigterm = setTimeout((proc) => proc.kill("SIGTERM"), 2000, child);
      const sigkill = setTimeout((proc) => proc.kill("SIGKILL"), 5000, child);
      child.once("close", () => {
        clearTimeout(sigterm);
        clearTimeout(sigkill);
      });
    };

    const fail = (error: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      rejectPages!(error);
      resolveOutcome({ ok: false, message: error.message ?? DESIGN_LOGIN_START_ERROR });
    };

    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, { cwd, env: designLoginEnv(binaryInfo), stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    } catch (error) {
      this.logger.error(`claude design-login could not be spawned: ${error}`);
      return failedLoginSession(DESIGN_LOGIN_START_ERROR);
    }

    const timeout = setTimeout(
      (kill, failFn) => {
        kill();
        failFn(new Error("The sign-in timed out."));
      },
      DESIGN_LOGIN_TIMEOUT_MS,
      killProcess,
      fail,
    );

    child.stderr?.setEncoding("utf-8");
    child.stderr?.on("data", (data: string) => {
      stderrBuffer = (stderrBuffer + data).slice(-4096);
    });
    child.stdin?.on("error", () => {});

    readline.createInterface({ input: child.stdout! }).on("line", (line) => {
      const parsed = parseJsonLine(line);
      if (parsed === undefined) return;
      if (parsed.event === "pages" && typeof parsed.url === "string" && typeof parsed.manual_url === "string") {
        resolvePages!({ url: parsed.url, manualUrl: parsed.manual_url, manualFirst: parsed.manual_first === true });
      } else if (parsed.event === "done" && typeof parsed.ok === "boolean") {
        // fail 必须只在失败分支调用:它无守卫地 resolveOutcome({ok:false}),而
        // new Error("").message 是 ""(`??` 只挡 null/undefined)——成功时先 fail 会把
        // outcome 敲定成 {ok:false,message:""},随后的 resolveOutcome({ok:true}) 落在
        // 已 settled 的 promise 上被丢弃,登录成功恒报空文案失败。
        if (parsed.ok) {
          finished = true;
          clearTimeout(timeout);
          resolveOutcome({ ok: true, ...(typeof parsed.message === "string" && { message: parsed.message }) });
        } else {
          fail(new Error(typeof parsed.message === "string" ? parsed.message : "sign-in failed"));
        }
      }
    });

    child.on("error", (error) => {
      this.logger.error(`claude design-login could not run: ${error}`);
      fail(new Error(DESIGN_LOGIN_START_ERROR));
    });

    child.on("close", (code) => {
      fail(
        new Error(
          cleanErrorMessage(stderrBuffer) ??
            `The sign-in ended before it finished (${code === null ? "stopped" : `exit code ${code}`}). Try again.`,
        ),
      );
    });

    return {
      pages,
      outcome,
      submitCode: (code: string) => {
        child.stdin?.write(JSON.stringify({ code }) + "\n");
      },
      cancel: () => {
        if (!finished) killProcess();
      },
    };
  }
}
