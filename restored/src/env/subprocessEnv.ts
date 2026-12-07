/**
 * 子进程环境构造与宿主遥测帮手。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 137937-137945  Vl   → adaptLogger（vscode.OutputChannel → {log,warn,error}）
 *   - 137946-137952  Une  → isTelemetryUsable
 *   - 52623-52663    cxe  → postDirectTelemetryEvent（直连 event_logging 批量上报）
 *   - 137953-137958  P0   → reportDirectEvent（组装上报上下文后调 cxe）
 *   - 844-850        xt   → isTruthyEnv
 *   - 128180         hF   → IDE_CLIENT_PLATFORM = "claude_code_vscode"
 *   - 132292-132304  h0   → normalizeEnvSetting
 *   - 132272-132291  Jte/Qte → isConfigDirEnvKey / resolveConfigDirFromEnvSetting
 *   - 135479-135485  Q$   → telemetryEnvAdditions
 *   - 137990-138017  jo   → buildSubprocessEnv（本文件核心）
 *   - 56734-56737    Bt   → readClaudeCodeSetting（claudeCode.* 工作区配置读取）
 *
 * 与原 bundle 的差异：HTTP POST 通过注入的 postJson 接口完成（原实现用 axios），
 * 其余控制流与可观察字符串逐一对照原 bundle 还原。
 */

import * as vscode from "vscode";
import * as crypto from "crypto";
import * as child_process from "child_process";
import * as fs from "fs";
import * as path from "path";

/** 扩展宿主注入 CLI 子进程的平台标识（原始符号: hF @128180） */
export const IDE_CLIENT_PLATFORM = "claude_code_vscode";

/**
 * 宿主日志适配（原始符号: Vl @137937）。
 * mn 构造时用 Vl(output) 把 vscode.OutputChannel 收窄为 {log,warn,error}，
 * 供基类 Dm、auth manager 与诊断 hook 复用。
 */
export interface HostLogger {
  log(message: string, ...rest: unknown[]): void;
  warn(message: string, ...rest: unknown[]): void;
  error(message: string, ...rest: unknown[]): void;
}

export function adaptLogger(output: {
  info(message: string, ...rest: unknown[]): unknown;
  warn(message: string, ...rest: unknown[]): unknown;
  error(message: string, ...rest: unknown[]): unknown;
}): HostLogger {
  return {
    log: (t, ...n) => output.info(t, ...n),
    warn: (t, ...n) => output.warn(t, ...n),
    error: (t, ...n) => output.error(t, ...n),
  };
}

/** 真/开 值判定（原始符号: xt @844）：非空即真，字符串按 "1/true/yes/on" 归一。 */
export function isTruthyEnv(value: unknown): boolean {
  if (!value) return false;
  if (typeof value === "boolean") return value;
  const t = String(value).toLowerCase().trim();
  return ["1", "true", "yes", "on"].includes(t);
}

/** claudeCode.* 工作区配置读取（原始符号: Bt @56734） */
export function readClaudeCodeSetting<T>(key: string): T | undefined {
  return vscode.workspace.getConfiguration("claudeCode").get<T>(key);
}

/**
 * 直连遥测是否可用（原始符号: Une @137946）。
 * 遥测开关打开、未被 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC /
 * DISABLE_TELEMETRY / DO_NOT_TRACK 任一关闭时才上报。
 */
export function isTelemetryUsable(claudeEnv: NodeJS.ProcessEnv): boolean {
  return (
    vscode.env.isTelemetryEnabled &&
    !claudeEnv.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC &&
    !claudeEnv.DISABLE_TELEMETRY &&
    !isTruthyEnv(claudeEnv.DO_NOT_TRACK)
  );
}

/** HTTP JSON POST 契约（原 bundle 由 axios 提供Ws.post；实现由接线层注入）。 */
export type HttpPostJson = (
  url: string,
  body: unknown,
  options: { timeout: number; headers: Record<string, string>; proxy?: boolean | undefined },
) => Promise<unknown>;

/** 上报上下文（原始符号: cxe 的 n 参数 @52623）。 */
export interface DirectTelemetryContext {
  appName: string;
  hostVersion: string;
  extensionVersion: string;
  claudeEnv: NodeJS.ProcessEnv;
  sessionId: string;
  occurredAt: Date | undefined;
  authHeaders: () => Record<string, string>;
  behindProxy: boolean;
}

/** cxe 内部的代理判定（原始符号: NGt @52618）——常见代理环境变量任一非空。 */
function hasProxyEnvVars(env: NodeJS.ProcessEnv): boolean {
  const keys = ["npm_config_https_proxy", "https_proxy", "npm_config_proxy", "all_proxy"];
  return keys.some((k) => !!(env[k] || env[k.toUpperCase()]));
}

/** 版本号主干（原始符号: MGt @52665）：取 `主.次.补丁[-预发布]` 前缀。 */
function extensionVersionBase(version: string): string | undefined {
  const m = version.match(/^\d+\.\d+\.\d+(?:-[a-z]+)?/);
  return m ? m[0] : undefined;
}

let directTelemetryPostWarned = false;

/**
 * 直连遥测批量上报（原始符号: cxe @52623）。
 * 事件名固定为 `tengu_vscode_${name}`，event_type 固定 "ClaudeCodeInternalEvent"，
 * entrypoint/client_type 固定 "claude-vscode"；默认走 api.anthropic.com，
 * ANTHROPIC_BASE_URL 指向 staging 时改走 staging。鉴权头取自 authHeaders()；
 * 无鉴权头（或 401/403）时退回无鉴权直发。首次失败告警，之后静默。
 */
export function postDirectTelemetryEvent(
  eventName: string,
  data: Record<string, unknown>,
  ctx: DirectTelemetryContext,
  logger: HostLogger,
  postJson: HttpPostJson,
): void {
  if (!isTelemetryUsable(ctx.claudeEnv)) return;
  const additional = {
    ...data,
    ide: { appName: ctx.appName, version: ctx.hostVersion },
    extensionVersion: ctx.extensionVersion,
  };
  let authHeaders: Record<string, string> | undefined;
  if (!ctx.behindProxy && !hasProxyEnvVars(process.env)) {
    try {
      authHeaders = ctx.authHeaders();
    } catch {
      authHeaders = undefined;
    }
  }
  const body = {
    events: [
      {
        event_type: "ClaudeCodeInternalEvent",
        event_data: {
          event_id: crypto.randomUUID(),
          event_name: `tengu_vscode_${eventName}`,
          client_timestamp: ctx.occurredAt ?? new Date(),
          session_id: ctx.sessionId,
          entrypoint: "claude-vscode",
          client_type: "claude-vscode",
          env: {
            version: ctx.extensionVersion,
            version_base: extensionVersionBase(ctx.extensionVersion),
            platform: process.platform,
            arch: process.arch,
          },
          additional_metadata: Buffer.from(JSON.stringify(additional)).toString("base64"),
        },
      },
    ],
  };
  const url = `${
    process.env.ANTHROPIC_BASE_URL === "https://api-staging.anthropic.com"
      ? "https://api-staging.anthropic.com"
      : "https://api.anthropic.com"
  }/api/event_logging/v2/batch`;
  const baseHeaders = { "Content-Type": "application/json", "x-service-name": "claude-code" };
  const onFail = (err: unknown) => {
    if (directTelemetryPostWarned) return;
    directTelemetryPostWarned = true;
    logger.warn(`direct telemetry post failed (further failures silent): ${err}`);
  };
  const post = (headers: Record<string, string>) =>
    postJson(url, body, { timeout: 5000, headers, proxy: false }).catch(onFail);
  if (!authHeaders) {
    post(baseHeaders);
    return;
  }
  postJson(url, body, { timeout: 5000, headers: { ...baseHeaders, ...authHeaders }, proxy: false }).catch(
    (err) => {
      // 401/403 或无状态码（网络失败）→ 退回无鉴权直发
      const status = (err as { response?: { status?: number } } | undefined)?.response?.status;
      if (status === undefined || status === 401 || status === 403) post(baseHeaders);
      else onFail(err);
    },
  );
}

/** 鉴权/遥测上下文提供者（原始符号: P0 的 e 参数 @137953）。 */
export interface DirectTelemetryDeps {
  context: { extension: { packageJSON: { version: unknown } } };
  authManager: { getTelemetryAuthHeaders(): Record<string, string> };
  logger: HostLogger;
}

/**
 * 组装上报上下文并转发（原始符号: P0 @137953）。
 * appName/hostVersion 取自 vscode.env，sessionId 用 machineId，
 * behindProxy 取 http.proxy 配置；遥测不可用时静默丢弃（见 isTelemetryUsable）。
 */
export function reportDirectEvent(
  deps: DirectTelemetryDeps,
  eventName: string,
  data: Record<string, unknown>,
  occurredAt?: Date,
  postJson?: HttpPostJson,
): void {
  const claudeEnv = buildSubprocessEnv();
  if (!isTelemetryUsable(claudeEnv)) return;
  postDirectTelemetryEvent(
    eventName,
    data,
    {
      appName: vscode.env.appName,
      hostVersion: vscode.version,
      extensionVersion: String(deps.context.extension.packageJSON.version),
      claudeEnv,
      sessionId: vscode.env.machineId,
      occurredAt,
      authHeaders: () => deps.authManager.getTelemetryAuthHeaders(),
      behindProxy: !!vscode.workspace.getConfiguration("http").get<string | undefined>("proxy"),
    },
    deps.logger,
    postJson ?? defaultHttpPost,
  );
}

/**
 * 默认 HTTP POST（原生 fetch 实现；原 bundle 为 axios，语义对齐：
 * timeout 超时、proxy:false 时忽略环境代理）。
 */
const defaultHttpPost: HttpPostJson = (url, body, options) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout);
  return fetch(url, {
    method: "POST",
    headers: options.headers,
    body: JSON.stringify(body),
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
};

/** settings.json 的 env 段条目（原始符号: h0 的产物）。 */
export interface EnvSettingEntry {
  name: string;
  value: string;
}

/**
 * settings.json `env` 段归一化（原始符号: h0 @132292）。
 * 数组形式取 {name,value} 项；对象形式展开为键值对；null/空串一律转 ""。
 */
export function normalizeEnvSetting(setting: unknown): EnvSettingEntry[] {
  if (Array.isArray(setting)) {
    return setting
      .filter((t) => t != null && typeof t === "object" && typeof (t as { name?: unknown }).name === "string")
      .map((t) => {
        const rec = t as { name: string; value: unknown };
        return { name: rec.name, value: rec.value == null ? "" : String(rec.value) };
      });
  }
  if (setting != null && typeof setting === "object") {
    return Object.entries(setting as Record<string, unknown>).map(([name, value]) => ({
      name,
      value: value == null ? "" : String(value),
    }));
  }
  return [];
}

/** 是否 CLAUDE_CONFIG_DIR 键（原始符号: Jte @132272；win32 大小写不敏感） */
export function isConfigDirEnvKey(name: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === "win32" ? name.toUpperCase() === "CLAUDE_CONFIG_DIR" : name === "CLAUDE_CONFIG_DIR";
}

/**
 * 从 settings env 段解析 CLAUDE_CONFIG_DIR（原始符号: Qte @132275）。
 * 最后一处绝对路径赋值生效；claudeProcessWrapper 启用时走 win32 绝对路径判定。
 */
export function resolveConfigDirFromEnvSetting(
  entries: EnvSettingEntry[],
  processWrapper: boolean,
): string | undefined {
  let dir: string | undefined;
  for (const { name, value } of entries) {
    const absolute = processWrapper
      ? /^([a-zA-Z]:)?[\\/]/.test(value) // 原始符号 RXe.win32.isAbsolute
      : path.isAbsolute(value);
    if (isConfigDirEnvKey(name) && absolute) dir = value;
  }
  return dir;
}

/** 关闭遥测时补写的 env（原始符号: Q$ @135479） */
export function telemetryEnvAdditions(): Partial<Record<"DISABLE_TELEMETRY", string>> {
  return vscode.env.isTelemetryEnabled ? {} : { DISABLE_TELEMETRY: "1" };
}

/** 环境对象中剔除谓词命中的键（原始符号: eX→eVn @110172；XZe 用于剥离 CLAUDE_CODE_RESUME_*） */
export function omitEnvKeys(
  env: NodeJS.ProcessEnv,
  predicate: (key: string, upperKey: string) => boolean,
): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(env)) {
    if (predicate(key, key.toUpperCase())) continue;
    out[key] = value;
  }
  return out;
}

/**
 * 构造 CLI 子进程环境（原始符号: jo @137990）。
 *
 * 顺序忠实还原：
 *  1. 复制 process.env（可选 PATH 覆盖）；
 *  2. 写死 MCP_CONNECTION_NONBLOCKING=true、CLAUDE_CODE_ENABLE_TASKS=0、
 *     CLAUDE_CODE_EMIT_STARTUP_TIMING=1、CLAUDE_CODE_STARTUP_FAILURE_RESULTS=1；
 *  3. 应用 settings.json `claudeCode.environmentVariables`（跳过 CLAUDE_CONFIG_DIR 键），
 *     绝对路径的 CLAUDE_CONFIG_DIR 单独回写；
 *  4. 遥测关闭时并入 DISABLE_TELEMETRY=1，固定 CLAUDE_CODE_ENTRYPOINT=claude-vscode；
 *  5. 剥离宿主侧痕迹：CLAUDECODE、CLAUDE_CODE_CHILD_SESSION、TRACEPARENT、TRACESTATE
 *     （避免被启动的 claude 把自己识别为子会话/携带宿主 trace 上下文）。
 */
export function buildSubprocessEnv(pathOverride?: string): NodeJS.ProcessEnv {
  const envSetting = normalizeEnvSetting(readClaudeCodeSetting<unknown>("environmentVariables"));
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (pathOverride) env.PATH = pathOverride;
  env.MCP_CONNECTION_NONBLOCKING = "true";
  env.CLAUDE_CODE_ENABLE_TASKS = "0";
  env.CLAUDE_CODE_EMIT_STARTUP_TIMING = "1";
  env.CLAUDE_CODE_STARTUP_FAILURE_RESULTS = "1";
  const blockedEnvKeys = new Set([
    "__proto__",
    "constructor",
    "prototype",
    "NODE_OPTIONS",
    "LD_PRELOAD",
    "LD_LIBRARY_PATH",
    "DYLD_INSERT_LIBRARIES",
    "DYLD_LIBRARY_PATH",
    "ELECTRON_RUN_AS_NODE",
    "BASH_ENV",
    "ENV",
    "ZDOTDIR",
    "IFS",
  ]);
  const workspaceTrusted = (vscode?.workspace as { isTrusted?: boolean } | undefined)?.isTrusted !== false;
  if (workspaceTrusted) {
    for (const entry of envSetting) {
      if (isConfigDirEnvKey(entry.name)) continue;
      if (!entry.name || blockedEnvKeys.has(entry.name) || blockedEnvKeys.has(entry.name.toUpperCase())) continue;
      Object.defineProperty(env, entry.name, {
        value: entry.value || "",
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  const configDir = resolveConfigDirFromEnvSetting(envSetting, Boolean(readClaudeCodeSetting("claudeProcessWrapper")));
  if (configDir !== undefined) env.CLAUDE_CONFIG_DIR = configDir;
  Object.assign(env, telemetryEnvAdditions());
  env.CLAUDE_CODE_ENTRYPOINT = "claude-vscode";
  delete env.CLAUDECODE;
  delete env.CLAUDE_CODE_CHILD_SESSION;
  delete env.TRACEPARENT;
  delete env.TRACESTATE;
  return env;
}

/* ------------------------------------------------------------------ */
/* 第三方 provider 环境判定 / 遥测级别（mn 构造与更新检查共用）           */
/* ------------------------------------------------------------------ */

/** 第三方 provider 的 env 开关（原始符号: hwe @50267）。 */
const THIRD_PARTY_ENV_KEYS = [
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_FOUNDRY",
  "CLAUDE_CODE_USE_ANTHROPIC_AWS",
  "CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD",
  "CLAUDE_CODE_USE_MANTLE",
  "CLAUDE_CODE_USE_VERTEX",
  // 原始符号 DGt @52611 = [...hwe, "CLAUDE_CODE_USE_GATEWAY"]
  "CLAUDE_CODE_USE_GATEWAY",
];

/** 环境是否走第三方 provider（原始符号: Zd @52612） */
export function isThirdPartyEnv(claudeEnv: NodeJS.ProcessEnv): boolean {
  return THIRD_PARTY_ENV_KEYS.some((key) => isTruthyEnv(claudeEnv[key]));
}

/** 直连遥测级别（原始符号: MC @16983） */
export function telemetryLevel(): "essential-traffic" | "no-telemetry" | "default" {
  if (process.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC) return "essential-traffic";
  if (process.env.DISABLE_TELEMETRY) return "no-telemetry";
  if (isTruthyEnv(process.env.DO_NOT_TRACK)) return "no-telemetry";
  return "default";
}

/* ------------------------------------------------------------------ */
/* 配置文件读取（原始 138225-138620 区间的 env 相关部分）                */
/* ------------------------------------------------------------------ */

/** BOM 剥离（原始符号: Gne @138233） */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 65279 ? text.slice(1) : text;
}

/** settings.json env 段解析结果（原始符号: Qgr 的返回）。 */
export interface SettingsEnvParseResult {
  /** 解析出的 CLAUDE_CONFIG_DIR（JSON 值非字符串时序列化为字符串） */
  setting: string | null;
  /** 文件存在但整体不可用（空/坏 JSON/非对象） */
  unusable?: boolean | undefined;
}

/** 解析 settings.json 文本中的 env.CLAUDE_CONFIG_DIR（原始符号: Qgr/Wne @138235/138243）。 */
export function parseSettingsEnvConfigDir(text: string): SettingsEnvParseResult {
  const stripped = stripBom(text);
  if (stripped.trim() === "") return { setting: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return { setting: null, unusable: true };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { setting: null, unusable: true };
  }
  return { setting: extractConfigDirFromSettingsObject(parsed) };
}

/**
 * 从 settings JSON 对象提取 env.CLAUDE_CONFIG_DIR（原始符号: Wne @138243）。
 * env 段缺失/非对象 → null；值为字符串原样返回，其它 JSON 值 JSON.stringify。
 */
export function extractConfigDirFromSettingsObject(parsed: unknown): string | null {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const envSection = (parsed as { env?: unknown }).env;
  if (typeof envSection !== "object" || envSection === null) return null;
  const configDir = (envSection as { CLAUDE_CONFIG_DIR?: unknown }).CLAUDE_CONFIG_DIR;
  if (configDir === undefined) return null;
  return typeof configDir === "string" ? configDir : JSON.stringify(configDir);
}

/** 文件大小上限（原始符号: Jgr @138232 = 2MB）。 */
const SETTINGS_FILE_MAX_BYTES = 2097152;

/**
 * 读取 settings.json 的 CLAUDE_CONFIG_DIR（原始符号: met @138250）。
 * 文件缺失 → {setting: undefined}（表示「没有该来源」）；
 * 非 ENOENT 错误也视为缺失；文件过大/不可解析 → unusable。
 */
export async function readSettingsEnvConfigDir(
  settingsPath: string,
  maxBytes: number = SETTINGS_FILE_MAX_BYTES,
): Promise<{ setting: string | null | undefined; unusable?: boolean | undefined }> {
  try {
    const stat = await fs.promises.stat(settingsPath);
    if (!stat.isFile() || stat.size > maxBytes) return { setting: null, unusable: true };
    return parseSettingsEnvConfigDir(await fs.promises.readFile(settingsPath, "utf8"));
  } catch (error) {
    return { setting: isEnoentError(error) ? null : undefined };
  }
}

/** ~/.claude.json oauthAccount 校验目标（原始符号: c_r @138587）。 */
export interface ClaudeJsonAccount {
  emailAddress: string;
  organizationUuid?: string | undefined;
}

/** ~/.claude.json 读取结果（原始符号: Jne 的返回形状）。 */
export type ClaudeJsonAccountResult =
  | { account: { kind: "unreadable" }; configDir: string | null | undefined }
  | { account: { kind: "none" }; configDir: string | null | undefined }
  | {
      account: { kind: "account"; email: string; organization: string | undefined };
      configDir: string | null | undefined;
    };

/** 64MB 读取上限（原始符号: l_r @138586 = 67108864）。 */
const CLAUDE_JSON_MAX_BYTES = 67108864;

/** 读 ~/.claude.json 的 oauthAccount 与 env.CLAUDE_CONFIG_DIR（原始符号: Jne @138594）。 */
export async function readClaudeJsonAccount(configJsonPath: string): Promise<ClaudeJsonAccountResult> {
  const unreadable: ClaudeJsonAccountResult = { account: { kind: "unreadable" }, configDir: undefined };
  let text: string;
  try {
    const { size } = await fs.promises.stat(configJsonPath);
    if (size > CLAUDE_JSON_MAX_BYTES) return unreadable;
    text = await fs.promises.readFile(configJsonPath, "utf8");
  } catch (error) {
    return isEnoentError(error)
      ? { account: { kind: "none" }, configDir: null }
      : unreadable;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripBom(text));
  } catch {
    return unreadable;
  }
  if (typeof parsed !== "object" || parsed === null) return unreadable;
  const configDir = extractConfigDirFromSettingsObject(parsed);
  const oauth = (parsed as { oauthAccount?: unknown }).oauthAccount;
  if (typeof oauth === "object" && oauth !== null) {
    const emailAddress = (oauth as { emailAddress?: unknown }).emailAddress;
    const organizationUuid = (oauth as { organizationUuid?: unknown }).organizationUuid;
    if (typeof emailAddress === "string" && emailAddress.length > 0) {
      return {
        account: {
          kind: "account",
          email: emailAddress,
          organization: typeof organizationUuid === "string" ? organizationUuid : undefined,
        },
        configDir,
      };
    }
  }
  return { account: { kind: "none" }, configDir };
}

/** 只取账号（原始符号: Eet @138593）。 */
export async function readClaudeJsonEmail(configJsonPath: string): Promise<ClaudeJsonAccount | null | undefined> {
  const result = await readClaudeJsonAccount(configJsonPath);
  return result.account.kind === "account"
    ? { emailAddress: result.account.email, organizationUuid: result.account.organization }
    : null;
}

/** ENOENT 判定（原 bundle 用 We(err)，等价 code === "ENOENT"）。 */
function isEnoentError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

/* ------------------------------------------------------------------ */
/* 更新检查 / 激活失败上报 / install-plugin 校验（原始 138032-138224）    */
/* 探活 cwd 由调用方传入（原始符号 qgr @138112：workspaceFolders[0] ?? homedir()） */
/* ------------------------------------------------------------------ */

/** spawn 选项（原始 oet 的 e 参数：vB 解析结果）。 */
export interface AuthProbeTarget {
  command: string;
  args: string[];
  env?: NodeJS.ProcessEnv | undefined;
}

/** `claude auth status --json` 探活结论（原始 oet 的 o 参数形状）。 */
export type AuthStatusProbeResult =
  | { outcome: "answered"; report: Record<string, unknown> }
  | { outcome: "spawn_error"; error: unknown }
  | { outcome: "bad_output"; exitCode?: number | undefined; signal?: string | undefined }
  | { outcome: "timeout" };

/** stdout 上限（原始符号: Hgr @138031 = 65536） */
const AUTH_PROBE_MAX_STDOUT = 65536;
/** 输出超限后的宽限（原始符号: Ggr @138039 = 5000ms） */
const AUTH_PROBE_KILL_GRACE_MS = 5000;

/** 超时/超限后的两级终止（原始符号: Fne/Wgr @138037-138042） */
function killProbeProcess(child: child_process.ChildProcess): void {
  child.kill();
  setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }, AUTH_PROBE_KILL_GRACE_MS).unref();
}

/**
 * `claude auth status --json` 子进程探活（原始符号: oet @138044）。
 * n 毫秒超时；stdout 超过 64KB 视为坏输出并终止；仅接受 JSON 对象。
 */
export function probeClaudeAuthStatus(
  target: { command: string; args: string[]; env: NodeJS.ProcessEnv },
  cwd: string,
  timeoutMs: number,
  signal?: AbortSignal | undefined,
): Promise<AuthStatusProbeResult> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ outcome: "spawn_error", error: new Error("Aborted") });
      return;
    }
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;
    const settle = (result: AuthStatusProbeResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (onAbort) signal?.removeEventListener("abort", onAbort);
      resolve(result);
    };
    try {
      const child = child_process.spawn(target.command, target.args, {
        cwd,
        env: { ...process.env, ...target.env },
        shell: false,
        stdio: ["ignore", "pipe", "ignore"],
        windowsHide: true,
      });
      timer = setTimeout(() => {
        settle({ outcome: "timeout" });
        killProbeProcess(child);
      }, timeoutMs);
      onAbort = () => killProbeProcess(child);
      signal?.addEventListener("abort", onAbort, { once: true });
      let stdout = "";
      let oversized = false;
      child.stdout?.on("data", (chunk: Buffer) => {
        if (oversized) return;
        stdout += chunk.toString();
        if (stdout.length > AUTH_PROBE_MAX_STDOUT) {
          oversized = true;
          stdout = "";
          killProbeProcess(child);
        }
      });
      child.on("error", (error) => settle({ outcome: "spawn_error", error }));
      child.on("close", (code, signalName) => {
        let report: unknown;
        try {
          report = oversized ? undefined : JSON.parse(stdout);
        } catch {
          report = undefined;
        }
        if (typeof report === "object" && report !== null && !Array.isArray(report)) {
          settle({ outcome: "answered", report: report as Record<string, unknown> });
        } else {
          settle({ outcome: "bad_output", exitCode: code ?? undefined, signal: signalName ?? undefined });
        }
      });
    } catch (error) {
      settle({ outcome: "spawn_error", error });
    }
  });
}

/** 更新检查跳过原因（原始符号: Hne @138088 的返回文案）。 */
export function updateCheckSkipReason(claudeEnv: NodeJS.ProcessEnv, processWrapper: unknown): string | undefined {
  if (!isTelemetryUsable(claudeEnv) || telemetryLevel() !== "default" || isThirdPartyEnv(claudeEnv)) {
    return "telemetry is off";
  }
  return processWrapper ? "a process wrapper is configured" : undefined;
}

/** 跳过原因的措辞映射（原始符号: Vgr @138121）。 */
const ACTIVATION_SKIP_REASON_LABELS: Record<string, string> = {
  "telemetry is off": "telemetry is off or a third-party provider is set",
  "a process wrapper is configured": "a process wrapper is configured",
};

/** 更新检查执行器（原始 vIe；由更新检查域提供）。 */
export type ExtensionUpdateCheckRunner = (
  attempt: { fromVersion: string; toVersion: string; attempt: number },
  hooks: {
    store: { get<T>(key: string): T | undefined; update(key: string, value: unknown): Thenable<void> };
    activationError: unknown;
    probe: (signal: AbortSignal) => Promise<AuthStatusProbeResult>;
    post: (event: string, data: Record<string, unknown>, occurredAt?: Date) => void;
    signal: AbortSignal;
    logger: HostLogger;
  },
) => void;

/** 激活失败上报执行器（原始 wIe；由更新检查域提供）。 */
export type ActivationFailureReporter = (
  report: { error: unknown; occurredAt: Date },
  hooks: {
    probe: (signal: AbortSignal) => Promise<AuthStatusProbeResult>;
    post: (event: string, data: Record<string, unknown>, occurredAt?: Date) => void;
    logger: HostLogger;
    timeoutMs: number;
  },
) => void;

/** 更新检查延迟（原始符号: $ne @138063 = 5000ms）。 */
export const UPDATE_CHECK_DELAY_MS = 5000;
/** 激活失败上报超时（原始符号: oq @59908 = 300000ms）。 */
export const ACTIVATION_FAILURE_TIMEOUT_MS = 300000;

/**
 * 调度一次扩展更新检查（原始符号: Bne @138064）。
 * 5s 后执行；r=false 时把取消挂到 context.subscriptions。
 */
export function scheduleExtensionUpdateCheck(
  context: {
    globalState: { get<T>(key: string): T | undefined; update(key: string, value: unknown): Thenable<void> };
    subscriptions: { dispose(): unknown }[];
  },
  output: { warn(message: string, ...rest: unknown[]): unknown },
  attempt: { fromVersion: string; toVersion: string; attempt: number },
  activationError: unknown,
  runUpdateCheck: ExtensionUpdateCheckRunner,
  probeTarget: { command: string; args: string[]; env: NodeJS.ProcessEnv } | undefined,
  trackSubscription: boolean,
  postEvent: (event: string, data: Record<string, unknown>, occurredAt?: Date) => void,
  probeCwd: string,
): void {
  const abortController = new AbortController();
  const timer = setTimeout(() => {
    try {
      const logger = adaptLogger(output as Parameters<typeof adaptLogger>[0]);
      const claudeEnv = buildSubprocessEnv();
      const skip = updateCheckSkipReason(claudeEnv, readClaudeCodeSetting("claudeProcessWrapper"));
      if (skip) {
        logger.log(
          `Extension update check: ${attempt.fromVersion} -> ${attempt.toVersion} (attempt ${attempt.attempt}): skipped, ${skip}`,
        );
        return;
      }
      runUpdateCheck(attempt, {
        store: context.globalState,
        activationError,
        probe: (signal: AbortSignal) =>
          probeClaudeAuthStatus(
            probeTarget ?? { command: "", args: [], env: claudeEnv },
            probeCwd,
            60000,
            signal,
          ),
        post: postEvent,
        signal: abortController.signal,
        logger,
      });
    } catch (error) {
      output.warn(`extension update check failed: ${error}`);
    }
  }, UPDATE_CHECK_DELAY_MS);
  if (!trackSubscription) {
    context.subscriptions.push({
      dispose: () => {
        clearTimeout(timer);
        abortController.abort();
      },
    });
  }
}

/** 激活失败上报（原始符号: uet/Ygr @138118-138152；仅 Production 生效）。 */
export function reportActivationFailure(
  context: { extensionMode: number; globalState: { get<T>(key: string): T | undefined } },
  productionModeFlag: number,
  output: { warn(message: string, ...rest: unknown[]): unknown },
  error: unknown,
  runActivationFailureReport: ActivationFailureReporter,
  probeTarget: { command: string; args: string[]; env: NodeJS.ProcessEnv } | undefined,
  postEvent: (event: string, data: Record<string, unknown>, occurredAt?: Date) => void,
  probeCwd: string,
): void {
  try {
    if (context.extensionMode !== productionModeFlag) return;
    setTimeout(() => {
      try {
        const logger = adaptLogger(output as Parameters<typeof adaptLogger>[0]);
        const claudeEnv = buildSubprocessEnv();
        const skip = updateCheckSkipReason(claudeEnv, readClaudeCodeSetting("claudeProcessWrapper"));
        if (skip) {
          logger.log(`Activation failure telemetry: not sent, ${ACTIVATION_SKIP_REASON_LABELS[skip] ?? skip}`);
          return;
        }
        runActivationFailureReport(
          { error, occurredAt: new Date() },
          {
            probe: (signal: AbortSignal) =>
              probeClaudeAuthStatus(
                probeTarget ?? { command: "", args: [], env: claudeEnv },
                probeCwd,
                60000,
                signal,
              ),
            post: postEvent,
            logger,
            timeoutMs: ACTIVATION_FAILURE_TIMEOUT_MS,
          },
        );
      } catch (reportError) {
        logActivationReportFailure((message) => output.warn(message), reportError);
      }
    }, UPDATE_CHECK_DELAY_MS);
  } catch (setupError) {
    logActivationReportFailure((message) => output.warn(message), setupError);
  }
}

/** 上报自身失败的兜底文案（原始符号: aN @59975）。 */
function logActivationReportFailure(warn: (message: string) => void, error: unknown): void {
  try {
    let text: string;
    try {
      text = String(error);
    } catch {
      text = "an error that cannot be shown as text";
    }
    warn(`Activation failure telemetry: not sent, the report itself failed: ${text}`);
  } catch {
    // [还原省略] 双层兜底与原实现一致
  }
}

export const INSTALL_PLUGIN_URL_ERRORS = {
  /** 原始符号: Zgr @138155 */
  NAME: "Invalid plugin installation URL. The plugin name can't be used in a link, so nothing was installed.",
  /** 原始符号: det @138156 */
  MARKETPLACE_HASH: "Invalid plugin installation URL. The link contains a '#', so nothing was installed.",
  /** 原始符号: Xgr @138157 */
  SOURCE: "Invalid plugin installation URL. The marketplace can't be used in a link, so nothing was installed.",
} as const;

/**
 * install-plugin 链接校验（原始符号: pet @138158）。
 * vae/wae（名称/marketplace 的 zod 校验）由插件域注入，抛错即返回对应文案。
 */
export function validateInstallPluginUrl(
  pluginName: unknown,
  marketplaceSource: unknown,
  validateName: (name: unknown) => void,
  validateMarketplace: (source: unknown) => void,
): string | undefined {
  try {
    validateName(pluginName);
  } catch {
    return INSTALL_PLUGIN_URL_ERRORS.NAME;
  }
  try {
    validateMarketplace(marketplaceSource);
  } catch {
    return INSTALL_PLUGIN_URL_ERRORS.SOURCE;
  }
  return undefined;
}

