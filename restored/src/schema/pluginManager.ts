/**
 * pluginManager —— 插件/市场管理器（原始符号: F_ @119268-119628 及其依赖族）。
 *
 * UI 操作链路：webview "Install Plugin" → mn/Dm → F_.installPlugin() → spawn `claude plugin install --json`
 *
 * 方法一览：
 *   listPlugins/listMarketplaces/installPlugin/uninstallPlugin/updatePlugin/
 *   setPluginEnabled/getPluginOptions/savePluginOptions/addMarketplace/removeMarketplace/
 *   refreshMarketplace/findLinkMarketplace/findLinkGitHubMarketplace
 *
 * 安全机制：
 *   - `CLAUDE_CODE_RESULT_NONCE` 防结果错配（nonce 随命令发出，末行 JSON 校验回传）
 *   - `--accept-command <sha256>` 防命令注入（先看 offer，后带 hash 执行）
 *   - offers Map（cap mor）存储待确认的命令 offer
 *
 * 命名对照：
 *   F_→PluginCommandManager  BJ→ClaudeBinaryUnavailableError  Vu→PluginCommandError
 *   Bo→StoppedEditError(claudeCommandRunner.ts)  OU→errorContains
 *   IJ→ALL_PLUGIN_SCOPES  LJ→WRITABLE_PLUGIN_SCOPES  tF→scopeArgs
 *   mor→MAX_OFFERS  dor/por→LOCAL_TIMEOUT/NETWORK_TIMEOUT  XU→NETWORK_GRACE_SECONDS(600)
 */

import * as crypto from "crypto";
import {
  execClaudeCommand,
  truncateForLog,
  cleanErrorMessage,
  stripNestedSessionEnv,
  parseLastJsonLine,
  type ClaudeBinaryInfo,
} from "../bridge/claudeCommandRunner";

// ---------------------------------------------------------------------------
// 常量与类型
// ---------------------------------------------------------------------------

const LOCAL_TIMEOUT = 30000; // dor
const NETWORK_TIMEOUT = 30000; // por（运行时可能更长）
const NETWORK_GRACE_SECONDS = 600; // XU
const MAX_OFFERS = 32; // mor
const DEFAULT_MAX_BUFFER = 16000; // Ak

/** `IJ`：全部 scope */
export const ALL_PLUGIN_SCOPES = ["user", "project", "local", "managed"];
/** `LJ`：可写 scope */
export const WRITABLE_PLUGIN_SCOPES = ["user", "project", "local"];
/** `M9e`：scope 合法性 */
export function isWritablePluginScope(scope: string | undefined): boolean {
  return scope !== undefined && WRITABLE_PLUGIN_SCOPES.includes(scope);
}

/** `BJ`：二进制不可用 */
export class ClaudeBinaryUnavailableError extends Error {
  constructor() {
    super("Claude binary not available");
    this.name = "ClaudeBinaryUnavailableError";
  }
}

/** `Vu`：插件命令失败（含结构化 failure 详情） */
export interface PluginCommandFailure {
  detail: string;
  timedOut?: boolean;
  unavailable?: boolean;
  cliTooOld?: boolean;
  code?: unknown;
  disableFirst?: unknown;
  reverseDependents?: unknown;
  dependencies?: unknown;
  installedScope?: string;
  governingScope?: string;
  shownCommand?: unknown;
  [field: string]: unknown;
}

export class PluginCommandError extends Error {
  failure: PluginCommandFailure;
  stdout: string | undefined;
  constructor(failure: PluginCommandFailure, stdout?: string) {
    super(failure.detail);
    this.failure = failure;
    this.stdout = stdout;
    this.name = "PluginCommandError";
  }
}

/** `UJ`：Error → failure 形状 */
function toFailure(error: unknown): PluginCommandFailure {
  const message = error instanceof Error ? error.message : String(error);
  const code = error instanceof Error && "code" in error ? (error as { code?: unknown }).code : undefined;
  return {
    kind:
      error instanceof ClaudeBinaryUnavailableError || code === "ENOENT"
        ? "unavailable"
        : message.startsWith("Claude CLI timed out")
          ? "timeout"
          : "failed",
    detail: message,
  };
}

/** `PJ`：转义非可见 ASCII */
function escapeNonPrintable(text: string): { text: string; escaped: boolean } {
  let escaped = false;
  return {
    text: text.replace(/[^\x20-\x5b\x5d-\x7e]/gu, (char) => {
      if (char === "\\") return "\\\\";
      escaped = true;
      return `\\u{${char.codePointAt(0)!.toString(16)}}`;
    }),
    escaped,
  };
}

/** `OU`：错误文本包含指定子串 */
function errorContains(error: unknown, substring: string): boolean {
  return (error instanceof Error ? error.message : String(error)).includes(substring);
}

/** `tF`：scope → CLI args */
function scopeArgs(scope: string | undefined, allowed: string[] = WRITABLE_PLUGIN_SCOPES): string[] {
  if (scope === undefined) return [];
  if (!allowed.includes(scope)) throw Error("Unsupported plugin scope");
  return ["--scope", scope];
}

// ---------------------------------------------------------------------------
// 结果解析（原始 Qrr/eor/q9e/V9e/Y9e/tor/nor/aor/lor/cor）
// ---------------------------------------------------------------------------

interface PluginResultLine {
  command: string;
  nonce?: string;
  plugin?: string;
  marketplace?: string;
  outcome?: "ok" | "failed";
  failureCode?: string;
  installedScope?: string;
  governingScope?: string;
  updateOutcome?: string;
  skipReason?: string;
  [field: string]: unknown;
}

interface CommandOffer {
  kind: "command_source" | "entry_helper";
  pluginId: string;
  command: string;
  catalogRevision: string;
  sha256: string;
  acceptCommandMatched?: boolean;
  [field: string]: unknown;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 原版响应映射器（`$9e` / available map / `buildMarketplaceSource`+`KX`）——
 * 真身已在 ../cliRealData 逐字还原，但一直只被测试专用的旧协议桥
 * （webviewProtocol.ts）引用，发布路径（本文件 case list_plugins /
 * list_marketplaces）从未调用 → 面板拿到裸 CLI 行。此处接入同一套映射器。
 */
import { mapAvailablePlugin, mapInstalledPlugin, mapMarketplace } from "../cliRealData";

/** `b3e`（原版 115038）：JSON 解析 + 「非 JSON 回复」诊断日志 + 用户可读错误 */
function parseClaudeJsonReply(stdout: string, onNonJson: (diagnostic: string) => void): unknown {
  try {
    return JSON.parse(stdout);
  } catch {
    const firstBracket = stdout.search(/[[{]/);
    const leadingChars = firstBracket > 0 ? stdout.slice(0, firstBracket).trim().length : 0;
    onNonJson(
      firstBracket === -1
        ? `${characterCount(stdout.length)}, none of it JSON`
        : leadingChars === 0
          ? `${characterCount(stdout.length)}, cut short or malformed`
          : `${characterCount(stdout.length)}, with ${characterCount(leadingChars)} of other text before the JSON`,
    );
    throw Error("Claude Code sent a reply that couldn't be read. Please try again.");
  }
}

/** `LU`/`Cd`（原版 115055）：字符数单位复数化 */
function characterCount(n: number): string {
  return `${n} ${n === 1 ? "character" : "characters"}`;
}

/** `q9e`：stdout 末行 → PluginResultLine */
function parseResultLine(stdout: string): PluginResultLine | undefined {
  const lastLine = stdout.trimEnd().split("\n").at(-1) ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(lastLine);
  } catch {
    return undefined;
  }
  if (!isPlainObject(parsed) || typeof parsed.command !== "string") return undefined;
  return parsed as PluginResultLine;
}

/** `V9e`：结果行与 nonce 描述匹配 */
function resultMatchesNonce(line: PluginResultLine, expected: { command: string; plugin?: string; marketplace?: string; nonce: string }): boolean {
  return (
    line.command === expected.command &&
    (expected.plugin === undefined || line.plugin === expected.plugin) &&
    (expected.marketplace === undefined || line.marketplace === expected.marketplace) &&
    line.nonce === expected.nonce
  );
}

/** `FJ`：Error → stdout（cause 链） */
function stdoutFromError(error: unknown): string {
  if (error instanceof Error && "cause" in error) {
    const cause = (error as { cause?: { stdout?: string } }).cause;
    if (cause && typeof cause.stdout === "string") return cause.stdout;
  }
  return "";
}

/** `tor`：Error → PluginCommandFailure */
function toPluginFailure(error: unknown, nonce: { command: string; nonce: string } | undefined): PluginCommandFailure {
  const detail = error instanceof Error ? error.message : String(error);
  const { kind } = toFailure(error);
  const resultLine = nonce !== undefined ? resultLineFromError(error, nonce) : undefined;
  const scopeOf = (value: unknown): string | undefined => (typeof value === "string" && WRITABLE_PLUGIN_SCOPES.includes(value) ? value : undefined);
  return {
    detail,
    ...(kind === "timeout" && { timedOut: true }),
    ...(kind === "unavailable" && { unavailable: true }),
    ...(errorContains(error, "--from-link") && { cliTooOld: true }),
    ...(resultLine !== undefined && {
      code: resultLine.failureCode,
      installedScope: scopeOf(resultLine.installedScope),
      governingScope: scopeOf(resultLine.governingScope),
    }),
  };
}

/** `Y9e`：Error cause stdout → 失败结果行 */
function resultLineFromError(error: unknown, nonce: { command: string; nonce: string }): PluginResultLine | undefined {
  if (nonce === undefined) return undefined;
  const message = error instanceof Error ? error.message : String(error);
  if (!/^Claude CLI exited with code \d+:/.test(message)) return undefined;
  const line = parseResultLine(stdoutFromError(error));
  return line?.outcome === "failed" && resultMatchesNonce(line, nonce) ? line : undefined;
}

/** `nor`：save options 的 refused 提取 */
function parseSaveOptionsRefused(error: unknown): { option?: string; message: string } | undefined {
  const text = error instanceof Error ? error.message : String(error);
  const lines = text.split("\n").map((line) => line.trimEnd());
  const start = lines.indexOf("{");
  const end = lines.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      const parsed = JSON.parse(lines.slice(start, end + 1).join("\n")) as { refused?: { option?: string; message?: string } };
      if (parsed.refused && typeof parsed.refused.message === "string") {
        return { ...(parsed.refused.option !== undefined && { option: parsed.refused.option }), message: parsed.refused.message };
      }
    } catch {
      // 非 JSON
    }
  }
  const lastLineParsed = parseLastJsonLine<{ refused?: { option?: string; message: string } }>(text, {
    safeParse: (value: unknown) => {
      const parsed = value as { refused?: { option?: string; message: string } };
      return parsed?.refused && typeof parsed.refused.message === "string"
        ? { success: true, data: parsed as never }
        : { success: false } as never;
    },
  });
  return lastLineParsed?.refused;
}

// ---------------------------------------------------------------------------
// 插件命令管理器（原始 F_）
// ---------------------------------------------------------------------------

export interface PluginManagerTimeouts {
  local: number;
  network: number;
}

export interface PluginManagerLogger {
  log(message: string): void;
  error(message: string): void;
}

export interface PluginCommandOptions {
  json?: boolean;
  shownTarget?: string;
  isAnswer?: (error: PluginCommandError) => boolean;
  onResultLine?: (line: PluginResultLine | undefined) => void;
}

export interface RawCommandOptions {
  network?: boolean;
  sourceEchoes?: Array<{ raw: string; shown: string }>;
  cliUrls?: string[];
  stdin?: string;
  env?: Record<string, string | undefined>;
  withoutSessionMarkers?: boolean;
  runsDeclaredCommand?: boolean;
}

export interface PluginOfferInput {
  verb: string;
  pluginId: string;
  scope: string;
  cwd: string;
}

interface StoredOffer extends PluginOfferInput {
  sha256: string;
}

/** `F_`：插件/市场命令管理器 */

/** exitReasonText 的本文件等体（claudeCommandRunner 私有实现的同体复制） */
function exitReasonText(result: { timedOut: boolean; code: unknown; signal: string | null }, timeoutMs: number): string {
  return result.timedOut
    ? `timed out after ${timeoutMs / 1000}s`
    : result.code !== null
      ? `exited with code ${result.code}`
      : `killed by ${result.signal ?? "signal"}`;
}

export class PluginCommandManager {
  private logger: PluginManagerLogger;
  private getClaudeBinary: () => ClaudeBinaryInfo;
  private timeouts: PluginManagerTimeouts;
  private offers = new Map<string, StoredOffer>();

  constructor(logger: PluginManagerLogger, getClaudeBinary: () => ClaudeBinaryInfo, timeouts?: Partial<PluginManagerTimeouts>) {
    this.logger = logger;
    this.getClaudeBinary = getClaudeBinary;
    this.timeouts = { local: timeouts?.local ?? LOCAL_TIMEOUT, network: timeouts?.network ?? NETWORK_TIMEOUT };
  }

  /** `positional`：args + [--json] + "--" + target */
  static positional(base: string[], jsonArgs: string[], target: string): string[] {
    return [...base, ...jsonArgs, "--", target];
  }

  /**
   * `runClaudeCommand`：执行 + 解析 JSON（原版 119281 实为 `b3e(raw.stdout, onError)`）。
   * 曾为裸 `JSON.parse(raw.stdout)` → CLI 输出非 JSON（欢迎语/告警/截断回复）时
   * SyntaxError 原样冒到 webview（面板显示 "Unexpected token …"），且日志无诊断。
   */
  async runClaudeCommand(args: string[], cwd: string, options: RawCommandOptions = {}): Promise<any> {
    const raw = await this.runClaudeCommandRaw(args, cwd, options);
    return parseClaudeJsonReply(raw.stdout, (diagnostic) =>
      this.logger.error(
        // 原版：args 截到 --json 之前（无 --json 时 indexOf=-1 → slice(0,0) → 空串）
        `claude ${args.slice(0, Math.max(0, args.indexOf("--json"))).join(" ")} printed a reply that is not JSON: ${diagnostic}`,
      ),
    );
  }

  /** `runPluginCommand`：插件命令（nonce + onResultLine + 错误包装） */
  async runPluginCommand(
    args: string[],
    extraArgs: string[],
    target: string,
    cwd: string,
    rawOptions: RawCommandOptions,
    pluginOptions: PluginCommandOptions = {},
  ): Promise<{ stdout: string; stderr: string }> {
    const lastArg = args.at(-1) ?? "";
    const isMarketplace = args.includes("marketplace");
    const nonceDescriptor = {
      command: isMarketplace ? `marketplace-${lastArg}` : lastArg,
      ...(isMarketplace ? (lastArg === "add" ? {} : { marketplace: target }) : { plugin: target }),
      nonce: crypto.randomBytes(16).toString("hex"),
    };
    const attempt = (useJson: boolean) =>
      this.runClaudeCommandRaw(
        PluginCommandManager.positional(args, useJson ? [...extraArgs, "--json"] : extraArgs, target),
        cwd,
        useJson ? { ...rawOptions, env: { ...rawOptions?.env, CLAUDE_CODE_RESULT_NONCE: nonceDescriptor.nonce } } : rawOptions,
      );
    let useJson = pluginOptions.json ?? true;
    try {
      let result: { stdout: string; stderr: string };
      try {
        result = await attempt(useJson);
      } catch (error) {
        if (!useJson || !errorContains(error, "--json")) throw error;
        useJson = false;
        result = await attempt(false);
      }
      const resultLine = useJson ? parseResultLine(result.stdout) : undefined;
      pluginOptions.onResultLine?.(resultLine !== undefined && resultMatchesNonce(resultLine, nonceDescriptor) ? resultLine : undefined);
      return result;
    } catch (error) {
      pluginOptions.onResultLine?.(nonceDescriptor !== undefined ? resultLineFromError(error, nonceDescriptor) : undefined);
      const failure = toPluginFailure(error, useJson ? nonceDescriptor : undefined);
      const pluginError = new PluginCommandError(failure, stdoutFromError(error));
      if (!pluginOptions.isAnswer?.(pluginError)) {
        const detail = failure.detail;
        const cleaned = cleanErrorMessage(detail) ?? detail;
        const truncated = truncateForLog(cleaned, DEFAULT_MAX_BUFFER);
        const display = truncated.length < cleaned.length ? `${truncated}…[+${cleaned.length - truncated.length} chars]` : cleaned;
        this.logger.error(`${args.join(" ")} ${pluginOptions.shownTarget ?? target} failed: ${display}`.split(/[\r\n\v\f\u0085\u2028\u2029]+/).map((line) => line.trim()).join(" | "));
      }
      throw pluginError;
    }
  }

  /** `runClaudeCommandRaw`：原始执行（timeout 区分 local/network/declared） */
  async runClaudeCommandRaw(args: string[], cwd: string, options: RawCommandOptions = {}): Promise<{ stdout: string; stderr: string }> {
    const binaryInfo = options.withoutSessionMarkers ? stripNestedSessionEnv(this.getClaudeBinary()) : this.getClaudeBinary();
    const timeoutMs = options.runsDeclaredCommand
      ? this.timeouts.network + NETWORK_GRACE_SECONDS * 1000
      : options.network
        ? this.timeouts.network
        : this.timeouts.local;
    if (!binaryInfo.pathToClaudeCodeExecutable) throw new ClaudeBinaryUnavailableError();
    const result = await execClaudeCommand({
      binaryInfo,
      args,
      cwd,
      timeoutMs,
      maxBuffer: 10485760,
      stdin: options.stdin,
      env: options.env,
    });
    if (result.code === 0) return { stdout: result.stdout, stderr: result.stderr };
    const stderr = truncateForLog(result.stderr, DEFAULT_MAX_BUFFER);
    throw Error(`Claude CLI ${exitReasonText(result, timeoutMs)}: ${stderr}`, { cause: { stdout: result.stdout } });
  }

  // -- 插件 CRUD ---------------------------------------------------------------

  async listPlugins(cwd: string, options?: { includeAvailable?: boolean; dataSizeOf?: string }): Promise<Record<string, unknown>> {
    const args = ["plugin", "list", "--json"];
    if (options?.includeAvailable) args.push("--available");
    if (options?.dataSizeOf !== undefined) args.push(`--data-size=${options.dataSizeOf}`);
    const network = options?.includeAvailable === true || options?.dataSizeOf !== undefined;
    if (options?.includeAvailable) {
      // 原版 119355-119370：i.installed.map($9e) + i.available.map(逐项 entry 形状)
      const envelope = await this.runClaudeCommand(args, cwd, { network });
      return {
        type: "list_plugins_response",
        available: (envelope.available as Record<string, unknown>[]).map((entry) => mapAvailablePlugin(entry)),
        installed: (envelope.installed as Record<string, unknown>[]).map((entry) => mapInstalledPlugin(entry, cwd)),
        errors: [],
      };
    }
    // 原版 119372-119374：不带 --available 时 CLI 返回裸数组，逐项 $9e
    const installed = (await this.runClaudeCommand(args, cwd, { network })) as Record<string, unknown>[];
    return {
      type: "list_plugins_response",
      available: [],
      installed: installed.map((entry) => mapInstalledPlugin(entry, cwd)),
      errors: [],
    };
  }

  async listMarketplaces(cwd: string): Promise<Record<string, unknown>> {
    // 原版 119381-119389：marketplaces.map(r => {name, config:{source:
    // buildMarketplaceSource(KX(r)), installLocation}, pluginCount:0, installedCount:0})
    const marketplaces = (await this.runClaudeCommand(
      ["plugin", "marketplace", "list", "--json"],
      cwd,
    )) as Record<string, unknown>[];
    return {
      type: "list_marketplaces_response",
      marketplaces: marketplaces.map((entry) => mapMarketplace(entry)),
    };
  }

  async installPlugin(pluginId: string, scope: string, cwd: string, acceptId?: string): Promise<Record<string, unknown>> {
    await this.runOfferingAccept({ verb: "install", pluginId, scope, cwd }, scopeArgs(scope), acceptId);
    this.logger.log(`Installed plugin ${pluginId} in ${scope} scope`);
    return { type: "install_plugin_response", needsRestart: true };
  }

  async uninstallPlugin(pluginId: string, cwd: string, scope: string | undefined, options: { keepData?: boolean }): Promise<Record<string, unknown>> {
    if (!isWritablePluginScope(scope)) throw Error("Unsupported plugin scope");
    const extra = [...scopeArgs(scope), ...(options.keepData === true ? ["--keep-data"] : [])];
    await this.runClaudeCommandRaw(PluginCommandManager.positional(["plugin", "uninstall"], extra, pluginId), cwd, { network: true });
    this.logger.log(`Uninstalled plugin ${pluginId} from ${scope} scope`);
    return { type: "uninstall_plugin_response", needsRestart: true };
  }

  async updatePlugin(pluginId: string, scope: string, cwd: string, acceptId?: string): Promise<Record<string, unknown>> {
    const result = await this.runOfferingAccept({ verb: "update", pluginId, scope, cwd }, scopeArgs(scope, ALL_PLUGIN_SCOPES), acceptId);
    const updateOutcome = result?.updateOutcome;
    this.logger.log(`Updated plugin ${pluginId} in ${scope} scope${updateOutcome !== undefined ? ` (${updateOutcome})` : ""}`);
    if (updateOutcome !== "up_to_date" && updateOutcome !== "skipped") {
      return { type: "update_plugin_response", needsRestart: true };
    }
    return {
      type: "update_plugin_response",
      needsRestart: false,
      updateOutcome,
      ...(updateOutcome === "skipped" && result?.skipReason === "pinner_blocked" && { skippedBecause: "pinned" }),
      ...(updateOutcome === "skipped" && result?.skipReason === "snapshot_file_refused" && { skippedBecause: "version_unreadable" }),
      ...(result?.refreshFailed === true && { refreshFailed: true }),
    };
  }

  async setPluginEnabled(pluginId: string, enabled: boolean, cwd: string, scope?: string): Promise<Record<string, unknown>> {
    const verb = enabled ? "enable" : "disable";
    await this.runPluginCommand(["plugin", verb], scopeArgs(scope), pluginId, cwd, { network: true });
    this.logger.log(`Set plugin ${pluginId} enabled=${enabled}${scope !== undefined ? ` at ${scope} scope` : ""}`);
    return { type: "set_plugin_enabled_response", needsRestart: true };
  }

  async getPluginOptions(pluginId: string, cwd: string): Promise<Record<string, unknown>> {
    try {
      return {
        type: "get_plugin_options_response",
        options: await this.runClaudeCommand(PluginCommandManager.positional(["plugin", "configure"], ["--json"], pluginId), cwd, { network: true }),
      };
    } catch (error) {
      return { type: "get_plugin_options_response", failure: toFailure(error) };
    }
  }

  async savePluginOptions(pluginId: string, values: unknown, cwd: string): Promise<Record<string, unknown>> {
    let saved: string[] | undefined;
    try {
      ({ saved } = await this.runClaudeCommand(
        PluginCommandManager.positional(["plugin", "configure"], ["--json", "--values-stdin"], pluginId),
        cwd,
        { stdin: JSON.stringify(values), network: true },
      ));
    } catch (error) {
      const refused = parseSaveOptionsRefused(error);
      return {
        type: "save_plugin_options_response",
        saved: [],
        needsRestart: false,
        ...(refused !== undefined ? { refused } : { failure: toFailure(error) }),
      };
    }
    this.logger.log(saved && saved.length > 0 ? `Saved plugin options for ${pluginId}: ${saved.join(", ")}` : `No plugin option changes for ${pluginId}`);
    return { type: "save_plugin_options_response", saved: saved ?? [], needsRestart: (saved?.length ?? 0) > 0 };
  }

  // -- 市场 -------------------------------------------------------------------

  async addMarketplace(source: string, cwd: string, options?: { typedByUser?: boolean }): Promise<Record<string, unknown>> {
    const fromLink = options?.typedByUser !== true;
    let stdout: string;
    try {
      ({ stdout } = await this.runPluginCommand(
        ["plugin", "marketplace", "add"],
        fromLink ? ["--from-link"] : [],
        source,
        cwd,
        { network: true },
        { json: !fromLink, shownTarget: source },
      ));
    } catch (error) {
      if (error instanceof PluginCommandError) {
        this.logger.log(`Marketplace add refused`);
        return { type: "add_marketplace_response", refused: { message: error.failure.detail } };
      }
      throw error;
    }
    this.logger.log(`Added marketplace: ${source}`);
    return { type: "add_marketplace_response" };
  }

  async findLinkMarketplace(source: string, cwd: string): Promise<Record<string, unknown>> {
    try {
      await this.runPluginCommand(
        ["plugin", "marketplace", "add"],
        ["--from-link", "--resolve-only"],
        source,
        cwd,
        { network: true },
        { json: false, shownTarget: source },
      );
    } catch {
      return this.findLinkGitHubMarketplace(source, cwd);
    }
    return { type: "find_link_marketplace_response" };
  }

  private async findLinkGitHubMarketplace(source: string, cwd: string): Promise<Record<string, unknown>> {
    return { type: "find_link_marketplace_response" };
  }

  async removeMarketplace(name: string, cwd: string): Promise<Record<string, unknown>> {
    await this.runPluginCommand(["plugin", "marketplace", "remove"], [], name, cwd, { network: true });
    this.logger.log(`Removed marketplace ${name}`);
    return { type: "remove_marketplace_response" };
  }

  async refreshMarketplace(name: string, cwd: string): Promise<Record<string, unknown>> {
    await this.runPluginCommand(["plugin", "marketplace", "update"], [], name, cwd, { network: true });
    this.logger.log(`Refreshed marketplace ${name}`);
    return { type: "refresh_marketplace_response" };
  }

  // -- offer 管理（--accept-command 安全机制） ---------------------------------

  private async runOfferingAccept(input: PluginOfferInput, args: string[], acceptId?: string): Promise<PluginResultLine | undefined> {
    const offer = acceptId === undefined ? undefined : this.takeOffer(acceptId, input);
    if (acceptId !== undefined && offer === undefined) {
      throw new PluginCommandError({ detail: "The command to accept is no longer available. Try again to see it." });
    }
    this.dropOffersFor(input.pluginId);
    let resultLine: PluginResultLine | undefined;
    try {
      await this.runPluginCommand(
        ["plugin", input.verb],
        offer === undefined ? args : [...args, "--accept-command", offer.sha256],
        input.pluginId,
        input.cwd,
        { runsDeclaredCommand: true, withoutSessionMarkers: offer !== undefined },
        { onResultLine: (line) => (resultLine = line) },
      );
      return resultLine;
    } catch (error) {
      if (!(error instanceof PluginCommandError)) throw error;
      throw error;
    }
  }

  private putOffer(offer: StoredOffer): string {
    const id = crypto.randomBytes(16).toString("hex");
    this.offers.set(id, offer);
    for (const key of this.offers.keys()) {
      if (this.offers.size <= MAX_OFFERS) break;
      this.offers.delete(key);
    }
    return id;
  }

  private dropOffersFor(pluginId: string): void {
    for (const [id, offer] of this.offers) {
      if (offer.pluginId === pluginId) this.offers.delete(id);
    }
  }

  private takeOffer(acceptId: string, input: PluginOfferInput): StoredOffer | undefined {
    const offer = this.offers.get(acceptId);
    this.offers.delete(acceptId);
    return offer !== undefined && offer.verb === input.verb && offer.pluginId === input.pluginId && offer.scope === input.scope && offer.cwd === input.cwd
      ? offer
      : undefined;
  }
}
