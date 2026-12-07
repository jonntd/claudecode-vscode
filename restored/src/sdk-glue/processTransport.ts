/**
 * processTransport —— SDK 子进程传输层（原始符号: bundle.pretty.js
 * 105471-106329）。
 *
 * 职责：spawn `claude` CLI 子进程（stream-json 双向 JSON-lines）、
 * stderr 尾环脱敏、退出错误分类、进程追踪（进程退出时统一终止）、
 * 延迟 spawn（pendingWrites 暂存）、sigterm 优雅终止（win32 SIGKILL 兜底）、
 * 旗标装配（thinking/effort/budget/model/plugins/sandbox/settings 合并）。
 *
 * 命名对照：
 *   Y4e→ProcessTransport  m6n→isBinaryExecutable  h6n→executableLaunchError
 *   t8→errorCodeSuffix    RN→abortedByUserError   WMe→operationAbortedError
 *   KMe→stringFieldOf     g6n→numberFieldOf       _6n→hasUnref
 *   DS→SDK_PACKAGE_NAME   y6n→isMuslHost          b6n→nativeBinaryPath
 *   S6n→assertDialogKindsConfigured
 *   E6n→DECLINE_REASONS   v6n→isDeclineReason
 *   qV→makeAbortController  K3n→MAX_ABORT_LISTENERS=50
 *   zN→redactSecretText（t6n/n6n 模式链）  oT→tokenRegex  HS→digitAhead
 *   VV→alnumSeedAhead  r6n→isJsonSettingsText  K4e→mergeSandboxConfig
 *   l6n→applySandboxToSettings  Wn→flagPair  YV→flagValueArg  c6n→pushFlag
 *   u6n→KILL_GRACE_MS=2000  Qq→STDERR_TAIL_MAX=2048
 *   q4e→SDK_EXIT_EVENT="sdk-exit-after-stderr-drained"  d6n→STDERR_CLOSE_DELAY_MS=200
 *   e8→mapExitEventName  V4e→ProcessTracker  kN→processTracker
 *   p6n→SKILL_NAME_FORBIDDEN_RE  f6n→validateSkillName
 *   FHe→SdkDebugState  $He→sdkDebugStateOf  BHe→initSdkDebugFile
 *   FNn→debugLogChannel  $Nn→defaultDebugFilePath  Qs→sdkDebugLog
 *   ——  → Tc/Ra/Ac/CT/im 复用 queryControlChannel；aDe→truncateTailUtf16+
 *   normalizeUtf16（stringSanitize 同体）；aFe→isWellFormedString（同体）。
 *
 * 可观察字符串（spawn 错误文案、skill 名校验九条、stderr 尾环）逐字一致。
 */

import * as childProcess from "child_process";
import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as path from "path";
import * as readline from "readline";
import { StringDecoder } from "string_decoder";
import * as crypto from "crypto";
import { TelemetrySafeError } from "../core/telemetrySafeError";
import { normalizeUtf16, truncateTailUtf16 } from "../core/stringSanitize";
import { redactSecrets } from "../redaction/redactionEngine";
import { SdkAbortError, enrichError, errorToString, safeParse, safeStringify } from "./queryControlChannel";

// ---------------------------------------------------------------------------
// 脱敏模式族（原始 oT/HS/VV/Jq/B4e/H4e/j4e/z4e/Q3n/e6n/G4e/W4e/t6n/n6n/zN）
// ---------------------------------------------------------------------------

/** `HS`：64 位内出现数字的前瞻 */
function digitAhead(charClass: string): string {
  return `(?=${charClass}{0,64}[0-9])`;
}

/** `VV`：64 位内含数字与字母的前瞻（防误伤普通词） */
function alnumSeedAhead(seed: number): string {
  return `(?=[A-Za-z0-9_-]{0,64}?(?=[A-Za-z0-9]{${seed}})(?=[A-Za-z0-9]{0,64}[0-9])(?=[A-Za-z0-9]{0,64}[A-Za-z]))`;
}

/** `oT`：前缀+字符类+下限 的令牌正则（词边界版 或 定长前瞻版） */
function tokenRegex(prefix: string, charClass: string, min: number, guard: string, middle = "", suffixClass = "", flags = "g"): RegExp {
  const body = `${charClass}{${min},}${middle}`;
  return new RegExp(`(?:\\b${prefix}${suffixClass}${body}|${prefix}${guard}${body})`, flags);
}

const SLACK_HOOKS_RE = /hooks\.slack\.com\/(?:services|workflows|triggers)\/[A-Za-z0-9/_-]+/gi;

/** `Jq`：Authorization 头族 */
const AUTH_PATTERNS: Array<[RegExp, string]> = [
  [
    /\bBearer\s+(?=[A-Za-z0-9._~+/=-](?:[A-Za-z0-9._~+/=-]|%[0-9A-Fa-f]{2}){7})[A-Za-z0-9._~+/=-](?:[A-Za-z0-9._~+/=-]+|%[0-9A-Fa-f]{2})*/gi,
    "Bearer <token>",
  ],
  [/(:\s*)Basic\s+[A-Za-z0-9+/=]{8,}/gi, "$1Basic <token>"],
  [/\bsk-[A-Za-z0-9_-]{20,}/g, "<token>"],
];

/** `X3n`：严格 Authorization 形态（无替换，仅 prefilter） */
const STRICT_AUTH_PATTERNS = [
  /\bBearer\s{1,512}(?=[A-Za-z0-9._~+/=-](?:[A-Za-z0-9._~+/=-]|%(?!20)[0-9A-Fa-f]{2}){15})(?:eyJ|(?=(?:[A-Za-z0-9._~+/=-]|%(?!20)[0-9A-Fa-f]{2}){0,64}[0-9=]))/i,
  /:\s{0,512}Basic\s{1,512}(?=[A-Za-z0-9+/=]{16})(?=[A-Za-z0-9+/=]{0,64}[0-9=])/i,
  /\bsk-(?=[A-Za-z0-9_-]{20})(?=[A-Za-z0-9_-]{0,64}[0-9])/,
];

/** `B4e`：Anthropic sk- 令牌 */
const ANTHROPIC_PATTERNS: Array<[RegExp, string]> = [
  [tokenRegex("sk-ant-", "[A-Za-z0-9_-]", 8, alnumSeedAhead(8)), "<token>"],
  [tokenRegex("sk-(?:proj|svcacct|admin)-", "[A-Za-z0-9_-]", 20, alnumSeedAhead(20)), "<token>"],
];

/** `H4e/J3n/j4e`：AWS AccessKey */
const AWS_PREFIXES = ["AKIA", "ASIA", "ABIA", "ACCA", "A3T[A-Z0-9]"];
const AWS_PREFIX_ALT = `(?:${AWS_PREFIXES.join("|")})`;
const AWS_PATTERNS: Array<[RegExp, string]> = [
  [new RegExp(`(^|[^A-Za-z0-9+])${AWS_PREFIX_ALT}[A-Z0-9]{16}(?![A-Za-z0-9+=])`, "g"), "$1<token>"],
];

/** `z4e`：GitHub/Square/GitLab/Slack 令牌 */
const PROVIDER_PATTERNS: Array<[RegExp, string]> = [
  [tokenRegex("gh[opusr]_", "[A-Za-z0-9]", 20, digitAhead("[A-Za-z0-9]")), "<token>"],
  [/github_pat_[A-Za-z0-9_]{82,}/g, "<token>"],
  [/sq0(?:atp|csp)-[A-Za-z0-9_-]{22,}/g, "<token>"],
  [/(^|[^A-Za-z0-9+/])EAAA[A-Za-z0-9+/=%_-]{56,}/g, "$1<token>"],
  [
    tokenRegex("gl(?:pat|dt|rt|ft|soat|oas|agent|ptt|cbt|imt|ffct)-", "[A-Za-z0-9_=-]", 20, digitAhead("[A-Za-z0-9_=-]"), "(?:\\.[0-9a-z]{9})?"),
    "<token>",
  ],
  [
    tokenRegex("(?:xox[abe-z](?:\\.xox[a-z])?|xapp|xwfp)-", "[A-Za-z0-9+/=%_-]", 10, "(?=[0-9])", "", digitAhead("[A-Za-z0-9+/=%_-]"), "gi"),
    "<token>",
  ],
  [
    new RegExp(
      `(?:\\bxox[cd]-[A-Za-z0-9+/=%_-]{10,}|xox[cd]-${digitAhead("[A-Za-z0-9+/=%_-]")}[A-Za-z0-9+/=%_-]{16,})`,
      "gi",
    ),
    "<token>",
  ],
  [SLACK_HOOKS_RE, "hooks.slack.com/<redacted>"],
];

/** `Q3n`：JWT */
const JWT_PATTERN: Array<[RegExp, string]> = [
  [
    new RegExp(
      "(?<![A-Za-z0-9_-])(?=[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]{10}[A-Za-z0-9_-]*\\.[A-Za-z0-9_-]{10}[A-Za-z0-9_-]*)((?:[A-Za-z0-9_-]*?-)??)ey[A-Za-z0-9_-]{10}[A-Za-z0-9_-]*\\.[A-Za-z0-9_-]{10}[A-Za-z0-9_-]*\\.[A-Za-z0-9_-]{10}[A-Za-z0-9_-]*",
      "g",
    ),
    "$1<jwt>",
  ],
];

/** `e6n`：JWT 前缀（prefilter） */
const JWT_PREFIX_RE = /\beyJ(?:[A-Za-z0-9_-]{256}|[A-Za-z0-9_-]{8,2048}\.[A-Za-z0-9_-]{10})/;

/** `G4e`：Google 令牌 */
const GOOGLE_PATTERNS: Array<[RegExp, string]> = [
  [/(^|[^A-Za-z0-9+_-])AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9+=_-])/g, "$1<token>"],
  [/(^|[^A-Za-z0-9+_-])GOCSPX-[A-Za-z0-9_-]{28}(?![A-Za-z0-9+=_-])/g, "$1<token>"],
];

/** `W4e`：Stripe 令牌 */
const STRIPE_PATTERNS: Array<[RegExp, string]> = [
  [
    /(^|[^A-Za-z0-9+_-])[sr]k_(?:live|test|prod)_(?=[A-Za-z0-9]{0,64}[0-9])[A-Za-z0-9]{24,}(?![A-Za-z0-9+=_-])/g,
    "$1<token>",
  ],
];

/** `t6n`：认证/通用令牌链 */
const PRIMARY_REDACT_PATTERNS: Array<[RegExp, string]> = [
  AUTH_PATTERNS[0]!,
  AUTH_PATTERNS[1]!,
  ...ANTHROPIC_PATTERNS,
  AUTH_PATTERNS[2]!,
  ...AWS_PATTERNS,
];

/** `n6n`：服务商令牌链 */
const PROVIDER_REDACT_PATTERNS: Array<[RegExp, string]> = [...PROVIDER_PATTERNS, ...JWT_PATTERN, ...GOOGLE_PATTERNS, ...STRIPE_PATTERNS];

/** `zN`：SDK 侧 stderr 秘密脱敏（模式链顺序替换） */
export function redactSecretText(text: unknown): string {
  return [...PRIMARY_REDACT_PATTERNS, ...PROVIDER_REDACT_PATTERNS].reduce(
    (acc, [pattern, replacement]) => acc.replace(pattern, replacement),
    String(text),
  );
}

// ---------------------------------------------------------------------------
// sandbox 设置合并（原始 r6n/K4e/l6n + Wn/YV/c6n）
// ---------------------------------------------------------------------------

const SANDBOX_ARRAY_CONCAT_KEYS = new Set([
  "filesystem.denyRead",
  "filesystem.denyWrite",
  "network.deniedDomains",
  "credentials.files",
  "credentials.envVars",
]);
const SANDBOX_NO_MERGE_KEYS = new Set(["ripgrep", "network.tlsTerminate"]);
const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const SANDBOX_PORT_KEYS = ["httpProxyPort", "socksProxyPort"];

function isPlainObjectValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function uniqValues<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function isJsonSettingsText(text: unknown): boolean {
  const trimmed = String(text).trim();
  return trimmed.startsWith("{") && trimmed.endsWith("}");
}

/** `K4e`：sandbox 配置深合并（deny 列表拼接；ripgrep/tlsTerminate 不合并） */
function mergeSandboxConfig(base: unknown, overrides: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const merged: Record<string, unknown> = isPlainObjectValue(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(overrides)) {
    if (PROTO_KEYS.has(key) || value === undefined) continue;
    const qualifiedKey = prefix ? `${prefix}.${key}` : key;
    const existing = Object.hasOwn(merged, key) ? merged[key] : undefined;
    if (SANDBOX_ARRAY_CONCAT_KEYS.has(qualifiedKey) && Array.isArray(existing) && Array.isArray(value)) merged[key] = uniqValues([...existing, ...value]);
    else if (isPlainObjectValue(existing) && isPlainObjectValue(value) && !SANDBOX_NO_MERGE_KEYS.has(qualifiedKey)) merged[key] = mergeSandboxConfig(existing, value, qualifiedKey);
    else merged[key] = value;
  }
  return merged;
}

/** `l6n`：把 sandbox 选项合并进 settings 文本（路径+沙盒互斥；显式域解禁默认端口） */
export function applySandboxToSettings(options: Record<string, unknown>, sandbox: Record<string, unknown> | undefined): Record<string, unknown> {
  const result = { ...options };
  if (!sandbox) return result;
  const existingSettings = result.settings;
  if (existingSettings && !isJsonSettingsText(existingSettings)) {
    throw Error("Cannot use both a settings file path and the sandbox option. Include the sandbox configuration in your settings file instead.");
  }
  let parsed: Record<string, unknown> = {};
  if (existingSettings) {
    try {
      parsed = safeParse<Record<string, unknown>>(existingSettings as string) ?? {};
    } catch {}
  }
  const merged = mergeSandboxConfig(parsed.sandbox, sandbox);
  const sandboxRecord = sandbox as Record<string, Record<string, unknown> | undefined>;
  const denyFiles = sandboxRecord.credentials?.files;
  const hasFilesystem = sandboxRecord.filesystem !== undefined || (Array.isArray(denyFiles) && denyFiles.some((entry) => isPlainObjectValue(entry) && entry.mode === "deny"));
  const filesystem = merged.filesystem;
  if (hasFilesystem && sandboxRecord.filesystem?.disabled === undefined && isPlainObjectValue(filesystem) && filesystem.disabled === true) delete filesystem.disabled;
  const network = sandboxRecord.network;
  const hasNetwork = network?.allowedDomains !== undefined || ((network?.deniedDomains as unknown[] | undefined)?.length ?? 0) > 0 || network?.strictAllowlist === true;
  const mergedNetwork = merged.network;
  if (hasNetwork && isPlainObjectValue(mergedNetwork)) {
    for (const portKey of SANDBOX_PORT_KEYS) if (network?.[portKey] === undefined && mergedNetwork[portKey] !== undefined) delete mergedNetwork[portKey];
  }
  if (sandbox.enabled === true && merged.failIfUnavailable === undefined) merged.failIfUnavailable = true;
  result.settings = safeStringify({ ...parsed, sandbox: merged });
  return result;
}

/** `Wn`：`--flag=value` 形态 */
export function flagPair(flag: string, value: unknown): string {
  return `${flag}=${value}`;
}

/** `YV`：值以 "-" 开头时用 = 形态防误判为旗标 */
export function flagValueArg(flag: string, value: unknown): string[] {
  const text = String(value);
  if (text.length > 1 && text.startsWith("-")) return [flagPair(flag, text)];
  return [flag, text];
}

/** `c6n`：push `--key[=value]` */
function pushFlag(args: string[], key: string, value: unknown): void {
  args.push(...flagValueArg(`--${key}`, value));
}

// ---------------------------------------------------------------------------
// 常量与进程追踪（原始 u6n/Qq/q4e/d6n/e8/V4e/kN）
// ---------------------------------------------------------------------------

/** `u6n`：关闭宽限 2s */
export const KILL_GRACE_MS = 2000;
/** `Qq`：stderr 尾环上限 */
export const STDERR_TAIL_MAX = 2048;
/** `q4e`：stderr 排空后的退出事件名 */
export const SDK_EXIT_EVENT = "sdk-exit-after-stderr-drained";
/** `d6n`：等待 stderr 排空的延时 */
export const STDERR_CLOSE_DELAY_MS = 200;

/** `e8`：exit 事件改名（排空语义） */
export function mapExitEventName(event: string): string {
  return event === "exit" ? SDK_EXIT_EVENT : event;
}

/** `V4e`：存活子进程追踪（进程退出时统一终止） */
export class ProcessTracker {
  private readonly tracked = new Set<TrackedChildProcess>();
  private registered = false;
  private readonly killAllHandler = () => this.killAll();

  track(child: TrackedChildProcess): void {
    this.tracked.add(child);
    if (!this.registered) {
      this.registered = true;
      process.on("exit", this.killAllHandler);
    }
  }

  untrack(child: TrackedChildProcess): void {
    this.tracked.delete(child);
  }

  isTracking(child: TrackedChildProcess): boolean {
    return this.tracked.has(child);
  }

  get size(): number {
    return this.tracked.size;
  }

  killAll(): void {
    for (const child of this.tracked) {
      if (child.killed) continue;
      if (process.platform === "win32") {
        try {
          child.stdin.end();
        } catch {}
      } else child.kill("SIGTERM");
    }
  }

  reset(): void {
    process.off("exit", this.killAllHandler);
    this.registered = false;
    this.tracked.clear();
  }
}

export const processTracker = new ProcessTracker();

/** `qV`：AbortController（监听器上限 50） */
const MAX_ABORT_LISTENERS = 50;

export function makeAbortController(): AbortController {
  const controller = new AbortController();
  (childProcess as unknown as { __maxListeners?: unknown }).__maxListeners; // 占位（原 N4e.setMaxListeners 对 events 模块）
  return controller;
}

// ---------------------------------------------------------------------------
// SDK 调试日志（原始 FHe/$He/BHe/FNn/$Nn/Qs）
// ---------------------------------------------------------------------------

interface SdkDebugState {
  debugFilePath: string | undefined | null;
  initPromise: Promise<void> | null;
  logStem: string | null;
}

const sdkDebugState: SdkDebugState = { debugFilePath: undefined, initPromise: null, logStem: null };

function configDebugDir(): string {
  const configDir = (process.env.CLAUDE_CONFIG_DIR ?? path.join(process.env.HOME ?? "", ".claude")).normalize("NFC");
  return path.join(configDir, "debug");
}

/** `BHe`：初始化调试文件（未开 DEBUG_CLAUDE_AGENT_SDK → null；否则 <config>/debug/sdk-<uuid>.txt） */
function initSdkDebugFile(): Promise<void> {
  if (sdkDebugState.initPromise) return sdkDebugState.initPromise;
  if (!isEnvTruthy(process.env.DEBUG_CLAUDE_AGENT_SDK)) {
    sdkDebugState.debugFilePath = null;
    sdkDebugState.initPromise = Promise.resolve();
    return sdkDebugState.initPromise;
  }
  const dir = configDebugDir();
  sdkDebugState.logStem = `sdk-${crypto.randomUUID()}`;
  sdkDebugState.debugFilePath = path.join(dir, `${sdkDebugState.logStem}.txt`);
  process.stderr.write(`SDK debug logs: ${sdkDebugState.debugFilePath}\n`);
  sdkDebugState.initPromise = fsPromises.mkdir(dir).catch(() => {});
  return sdkDebugState.initPromise;
}

/** `$Nn`：默认调试文件路径（已初始化后取） */
export function defaultDebugFilePath(): string | null {
  void initSdkDebugFile();
  return sdkDebugState.debugFilePath ?? null;
}

/** `Qs`：SDK 调试日志（未启用 → 空转；带可选 fs append 通道句柄则走通道） */
export function sdkDebugLog(message: string, channelHandle?: { append: (channel: unknown, lines: unknown[]) => Promise<void> } | undefined): void {
  if (sdkDebugState.debugFilePath === null) return;
  // spawn 命令行会把 --settings 的整段 JSON(含供应商 ANTHROPIC_AUTH_TOKEN)写进日志,
  // 落盘前必须过脱敏——否则第三方供应商的 key 以明文留在磁盘调试日志里。
  const line = `${new Date().toISOString()} ${redactSecrets(message)}\n`;
  void initSdkDebugFile().then(() => {
    if (channelHandle !== undefined) {
      const channel = sdkDebugState.logStem === null ? null : { namespace: "log", sessionId: sdkDebugState.logStem, channel: "debug" };
      if (channel === null) return;
      void channelHandle.append(channel, [{ data: line }]).catch(() => {});
      return;
    }
    if (sdkDebugState.debugFilePath) {
      void fsPromises.appendFile(sdkDebugState.debugFilePath, line).catch(() => {});
    }
  });
}

/** `er`：env 布尔解析 */
export function isEnvTruthy(value: unknown): boolean {
  if (!value) return false;
  if (typeof value === "boolean") return value;
  const text = String(value).toLowerCase().trim();
  return ["1", "true", "yes", "on"].includes(text);
}

// ---------------------------------------------------------------------------
// 错误工具（原始 PN/FIe/Sn/RN/WMe/KMe/g6n/_6n/t8/z7t 本地化）
// ---------------------------------------------------------------------------

function errorCodeOf(error: unknown): string | undefined {
  return error !== null && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string" ? (error as { code: string }).code : undefined;
}

function normalizedErrorCode(error: unknown): string | undefined {
  const code = errorCodeOf(error);
  return code && /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : undefined;
}

const SPAWN_ERRNOS = new Set(["ENOENT", "EACCES", "EPERM", "ENOTDIR", "ELOOP", "ENAMETOOLONG", "EROFS"]);

/** `FIe`：spawn 类错误码 */
export function isSpawnError(error: unknown): boolean {
  const code = errorCodeOf(error);
  return code !== undefined && SPAWN_ERRNOS.has(code);
}

/** `RN`：用户中止错误 */
export function abortedByUserError(): Error {
  return enrichError(new SdkAbortError("Claude Code process aborted by user"), {
    telemetryMessage: "Claude Code process aborted by user",
    errorClass: "aborted",
  });
}

/** `WMe`：操作中止错误 */
export function operationAbortedError(): Error {
  return enrichError(new SdkAbortError("Operation aborted"), { telemetryMessage: "Operation aborted", errorClass: "aborted" });
}

/** `KMe`：error 上 string 字段 */
function stringFieldOf(error: object, field: string): string | undefined {
  const value = Object.hasOwn(error, field) ? Reflect.get(error, field) : undefined;
  return typeof value === "string" ? value : undefined;
}

/** `g6n`：error 上 number 字段 */
function numberFieldOf(error: object, field: string): number | undefined {
  const value = Object.hasOwn(error, field) ? Reflect.get(error, field) : undefined;
  return typeof value === "number" ? value : undefined;
}

/** `_6n`：对象是否有 unref 方法 */
function hasUnref(value: unknown): boolean {
  return typeof Reflect.get(value as object, "unref") === "function";
}

/** `t8`：错误码后缀 ` (CODE)` */
function errorCodeSuffix(error: unknown): string {
  const code = normalizedErrorCode(error);
  return code === undefined ? "" : ` (${code})`;
}

// ---------------------------------------------------------------------------
// 技能名校验（原始 p6n/f6n）
// ---------------------------------------------------------------------------

const SKILL_NAME_FORBIDDEN_RE = /[(),\u0000-\u001f\u007f-\u009f]/;
const WELL_FORMED_BINDING: ((str: string) => boolean) | undefined = (() => {
  const fn = (String.prototype as { isWellFormed?: (this: string) => boolean }).isWellFormed;
  return typeof fn === "function" ? (Function.prototype.call.bind(fn) as (str: string) => boolean) : undefined;
})();
const LONE_SURROGATE_FALLBACK_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** `aFe`：字符串良构（isWellFormed 绑定，缺席时正则回退） */
function isWellFormedText(text: string): boolean {
  if (WELL_FORMED_BINDING) return WELL_FORMED_BINDING(text);
  return !LONE_SURROGATE_FALLBACK_RE.test(text);
}

/** `f6n`：skill 名九道校验（错误文案逐字） */
export function validateSkillName(name: unknown): string {
  if (typeof name !== "string" || name.trim() === "") throw Error("Skill names must be non-empty strings.");
  if (!isWellFormedText(name)) {
    throw new TelemetrySafeError(
      `Invalid skill name ${safeStringify(name)}: the name contains an unpaired surrogate, which cannot survive the UTF-8 encoding of the CLI invocation; no skill discovered from the filesystem can have such a name.`,
      "skill name with unpaired surrogate rejected",
    );
  }
  if (name !== name.trim()) {
    throw new TelemetrySafeError(
      `Invalid skill name ${safeStringify(name)}: leading or trailing whitespace is not allowed — the Skill tool trims the invoked name, so a padded rule can never match. Remove the padding.`,
      "skill name with surrounding whitespace rejected",
    );
  }
  if (SKILL_NAME_FORBIDDEN_RE.test(name)) {
    throw new TelemetrySafeError(
      `Invalid skill name ${safeStringify(name)}: parentheses, commas, and control characters are not allowed in skill names. Skill names match the skill's directory name (or 'plugin:skill' for plugin-qualified skills); rename the skill if its directory name contains these characters.`,
      "invalid skill name rejected",
    );
  }
  if (name === "*") throw Error("Invalid skill name '*': use skills: 'all' to enable every skill.");
  if (name.endsWith(":*") || name.endsWith(" *")) {
    throw new TelemetrySafeError(
      `Invalid skill name ${safeStringify(name)}: wildcard-suffix names are not allowed; list each skill by its exact name.`,
      "wildcard-suffix skill name rejected",
    );
  }
  if (name.startsWith("/")) {
    throw new TelemetrySafeError(
      `Invalid skill name ${safeStringify(name)}: skill names may not start with '/'. Skills are invoked as slash commands, but the skills option takes the skill's canonical name — the directory name, or 'plugin:skill'.`,
      "skill name with leading slash rejected",
    );
  }
  if (name.includes("\\\\")) {
    throw new TelemetrySafeError(
      `Invalid skill name ${safeStringify(name)}: consecutive backslashes are not allowed — the permission-rule parser collapses escaped backslashes, so the rule would name a different skill. Rename the skill.`,
      "skill name with consecutive backslashes rejected",
    );
  }
  if (name.endsWith("\\")) {
    throw new TelemetrySafeError(
      `Invalid skill name ${safeStringify(name)}: names may not end with an unpaired backslash.`,
      "skill name with unpaired trailing backslash rejected",
    );
  }
  return name;
}

// ---------------------------------------------------------------------------
// 平台判定与原生二进制（原始 DS/y6n/b6n/S6n/E6n/v6n）
// ---------------------------------------------------------------------------

/** `DS`：SDK 包名 */
export const SDK_PACKAGE_NAME = "@anthropic-ai/claude-agent-sdk";

/** `y6n`：linux 无 glibc 运行时（musl 宿主推断） */
export function isMuslHost(): boolean {
  if (process.platform !== "linux") return false;
  const report = typeof (process as unknown as { report?: { getReport?: () => { header?: { glibcVersionRuntime?: string } } | null } }).report?.getReport === "function" ? (process as unknown as { report: { getReport: () => { header?: { glibcVersionRuntime?: string } } | null } }).report.getReport() : null;
  return report != null && report.header?.glibcVersionRuntime === undefined;
}

export interface NativeBinaryLookupOptions {
  platform?: string;
  arch?: string;
  exists?: (path: string) => boolean;
  preferMusl?: boolean;
}

/** `b6n`：原生二进制路径探测（平台/架构/musl 序） */
export function nativeBinaryPath(lookup: (relative: string) => string, options: NativeBinaryLookupOptions = {}): string | null {
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const exists = options.exists ?? fsSync.existsSync;
  const preferMusl = options.preferMusl ?? isMuslHost();
  const base = "claude";
  const ext = platform === "win32" ? ".exe" : "";
  const candidates = (
    platform === "android"
      ? [`${SDK_PACKAGE_NAME}-linux-${arch}-android`]
      : platform === "linux"
        ? preferMusl
          ? [`${SDK_PACKAGE_NAME}-linux-${arch}-musl`, `${SDK_PACKAGE_NAME}-linux-${arch}`]
          : [`${SDK_PACKAGE_NAME}-linux-${arch}`, `${SDK_PACKAGE_NAME}-linux-${arch}-musl`]
        : [`${SDK_PACKAGE_NAME}-${platform}-${arch}`]
  ).map((pkg) => `${pkg}/${base}${ext}`);
  for (const candidate of candidates) {
    try {
      const resolved = lookup(candidate);
      if (exists(resolved)) return resolved;
    } catch {}
  }
  return null;
}

/** `S6n`：supportedDialogKinds 必须配 onUserDialog */
export function assertDialogKindsConfigured({ supportedDialogKinds, onUserDialog }: { supportedDialogKinds?: string[]; onUserDialog?: unknown }): void {
  if (supportedDialogKinds !== undefined && supportedDialogKinds.length > 0 && !onUserDialog) {
    throw Error(
      "supportedDialogKinds requires an onUserDialog callback -- declaring dialog kinds without a handler would park dialogs nothing can answer. Provide onUserDialog, or omit supportedDialogKinds.",
    );
  }
}

/** `E6n/v6n`：oauth 拒绝原因枚举 */
export const DECLINE_REASONS = ["signed_out", "identity_changed", "transient", "refresh_failed"];

export function isDeclineReason(value: unknown): boolean {
  return DECLINE_REASONS.some((reason) => reason === value);
}

// ---------------------------------------------------------------------------
// 可执行文件形态（原始 m6n/h6n）
// ---------------------------------------------------------------------------

/** `m6n`：路径不是脚本扩展名 → 视作二进制/可执行 */
export function isBinaryExecutable(executablePath: string): boolean {
  return ![".js", ".mjs", ".tsx", ".ts", ".jsx"].some((ext) => executablePath.endsWith(ext));
}

export interface ExecutableLaunchError {
  message: string;
  telemetryMessage: string;
  errorClass: string;
}

/** `h6n`：可执行文件启动失败/缺失的双态错误 */
export function executableLaunchError(executablePath: string, isBinary: boolean): ExecutableLaunchError {
  const kind = isBinary ? "native binary" : "executable";
  const redacted = redactSecretText(executablePath);
  if (fsSync.existsSync(executablePath)) {
    return {
      message: isBinary
        ? `Claude Code native binary at ${redacted} exists but failed to launch. This usually means the binary does not match this system's libc — e.g. spawning a musl-linked binary on a glibc Linux host fails because the musl dynamic loader (/lib/ld-musl-*) is missing. Specify a matching binary with options.pathToClaudeCodeExecutable.`
        : `Claude Code executable at ${redacted} exists but failed to launch.`,
      telemetryMessage: `Claude Code ${kind} exists at the configured path but failed to launch`,
      errorClass: "executable_launch_failed",
    };
  }
  return {
    message: isBinary
      ? `Claude Code native binary not found at ${redacted}. Please ensure Claude Code is installed via native installer or specify a valid path with options.pathToClaudeCodeExecutable.`
      : `Claude Code executable not found at ${redacted}. Is options.pathToClaudeCodeExecutable set?`,
    telemetryMessage: `Claude Code ${kind} not found at the configured path`,
    errorClass: "executable_not_found",
  };
}

// ---------------------------------------------------------------------------
// 传输选项与进程形态
// ---------------------------------------------------------------------------

export interface ProcessTransportOptions {
  abortController?: AbortController;
  deferSpawn?: boolean;
  cwd?: string;
  executable?: string;
  executableArgs?: string[];
  pathToClaudeCodeExecutable?: string;
  env?: Record<string, string | undefined>;
  debug?: boolean;
  debugFile?: string;
  effort?: string;
  thinkingConfig?: { type: "enabled" | "disabled" | "adaptive"; budgetTokens?: number; display?: boolean };
  maxTurns?: number;
  maxBudgetUsd?: number;
  taskBudget?: { total: number };
  model?: string;
  agent?: string;
  fallbackModel?: string;
  betas?: string[];
  jsonSchema?: unknown;
  permissionMode?: string;
  allowDangerouslySkipPermissions?: boolean;
  permissionPromptToolName?: string;
  permissionPrompts?: string;
  continueConversation?: boolean;
  resume?: string;
  resumeSessionAt?: string;
  resumeDropsTurn?: boolean;
  sessionId?: string;
  settingSources?: string[];
  skills?: "all" | string[];
  disallowedTools?: string[];
  allowedTools?: string[];
  tools?: string[] | "default";
  mcpServers?: Record<string, unknown>;
  strictMcpConfig?: boolean;
  canUseTool?: unknown;
  includePartialMessages?: boolean;
  includeHookEvents?: boolean;
  channels?: string[];
  sessionMirror?: boolean;
  forkSession?: boolean;
  persistSession?: boolean;
  additionalDirectories?: string[];
  projectConfigRoot?: string;
  plugins?: Array<{ type: string; path?: string; skipMcpDiscovery?: boolean }>;
  pluginsViaInitialize?: boolean;
  managedSettings?: string;
  settings?: string;
  sandbox?: Record<string, unknown>;
  spawnClaudeCodeProcess?: (options: { command: string; args: string[]; cwd?: string; env: Record<string, string | undefined>; signal: AbortSignal }) => SpawnedProcess;
  onProcessSpawned?: (pid: number) => void;
  stderr?: (chunk: string) => void;
  [key: string]: unknown;
}

interface TrackedChildProcess {
  pid?: number;
  stdin: { end: () => void; write: (data: string) => boolean; writableEnded: boolean; on: (event: string, handler: (error: Error) => void) => void };
  stdout: NodeJS.ReadableStream;
  killed: boolean;
  exitCode: number | null;
  signalCode: string | null;
  kill: (signal?: string) => void;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  once: (event: string, handler: (...args: unknown[]) => void) => void;
  off: (event: string, handler: (...args: unknown[]) => void) => void;
  emit: (event: string, ...args: unknown[]) => void;
}

type SpawnedProcess = TrackedChildProcess;

interface ExitListenerEntry {
  callback: (error: Error | undefined) => void;
  handler: (code: number | null, signal: string | null) => void;
}

// ---------------------------------------------------------------------------
// ProcessTransport（原始 Y4e）
// ---------------------------------------------------------------------------

export class ProcessTransport {
  private readonly options: ProcessTransportOptions;
  private process: SpawnedProcess | undefined;
  private processStdin: TrackedChildProcess["stdin"] | undefined;
  private processStdout: NodeJS.ReadableStream | undefined;
  private ready = false;
  private readonly abortController: AbortController;
  private exitError: Error | undefined;
  private exitEventDelivered = false;
  private stderrTail = "";
  private exitListeners: ExitListenerEntry[] = [];
  private abortHandler: (() => void) | undefined;
  private readonly forwardedAbort = new AbortController();
  private pendingWrites: string[] = [];
  private pendingEndInput = false;
  private spawnResolve: (() => void) | undefined;
  private spawnReject: ((error: unknown) => void) | undefined;
  private spawnPromise: Promise<void> | undefined;

  constructor(options: ProcessTransportOptions) {
    this.options = options;
    this.abortController = options.abortController ?? new AbortController();
    if (options.deferSpawn) {
      this.spawnPromise = new Promise<void>((resolve, reject) => {
        this.spawnResolve = resolve;
        this.spawnReject = reject;
      });
      this.spawnPromise.catch(() => {});
    } else this.initialize();
  }

  /** `spawn`：延迟启动（冲刷 pendingWrites / pendingEndInput） */
  spawn(): void {
    try {
      this.initialize();
    } catch (error) {
      this.spawnAbort(error as Error);
      throw error;
    }
    const queued = this.pendingWrites;
    this.pendingWrites = [];
    if (this.spawnResolve) {
      this.spawnResolve();
      this.spawnResolve = undefined;
      this.spawnReject = undefined;
    }
    for (const frame of queued) this.write(frame);
    if (this.pendingEndInput) {
      this.pendingEndInput = false;
      this.processStdin?.end();
    }
  }

  spawnAbort(error: unknown): void {
    if (this.spawnReject) {
      this.spawnReject(error);
      this.spawnReject = undefined;
      this.spawnResolve = undefined;
      this.pendingWrites = [];
    }
  }

  updateEnv(env: Record<string, string | undefined>): void {
    if (this.options.env) Object.assign(this.options.env, env);
    else this.options.env = { ...env };
  }

  updateResume(resume: string): void {
    this.options.resume = resume;
  }

  getDefaultExecutable(): string {
    return process.versions.bun !== undefined ? "bun" : "node";
  }

  /** `spawnLocalProcess`：真实子进程（stderr 尾环 + 排空关闭语义） */
  spawnLocalProcess({ command, args, cwd, env, signal }: { command: string; args: string[]; cwd?: string; env?: Record<string, string | undefined>; signal: AbortSignal }): SpawnedProcess {
    const child = childProcess.spawn(command, args, { cwd, stdio: ["pipe", "pipe", "pipe"], signal, env, windowsHide: true }) as unknown as SpawnedProcess & { stderr: NodeJS.ReadableStream };
    if (child.pid !== undefined && this.options.onProcessSpawned) {
      try {
        this.options.onProcessSpawned(child.pid);
      } catch (error) {
        sdkDebugLog(`onProcessSpawned threw: ${errorToString(error)}`);
      }
    }
    const decoder = new StringDecoder("utf8");
    let stderrClosed = false;
    let exited = false;
    let drainedCleanupDone = false;
    let drainTimer: ReturnType<typeof setTimeout> | undefined;
    const debugEnabled = isEnvTruthy(process.env.DEBUG_CLAUDE_AGENT_SDK) || this.options.stderr !== undefined;
    child.stderr.on("data", (chunk: Buffer) => {
      if (drainedCleanupDone) return;
      const text = decoder.write(chunk);
      this.stderrTail += text;
      if (this.stderrTail.length > 2 * STDERR_TAIL_MAX) this.stderrTail = truncateTailUtf16(redactSecretText(this.stderrTail), STDERR_TAIL_MAX);
      if (debugEnabled) {
        sdkDebugLog(text);
        this.options.stderr?.(text);
      }
    });
    child.stderr.on("error", (error: { code?: string; message: string }) => {
      sdkDebugLog(`[ProcessTransport] stderr read failed: ${error.code ?? error.message}`);
    });
    const drain = () => {
      if (drainedCleanupDone) return;
      drainedCleanupDone = true;
      if (drainTimer) clearTimeout(drainTimer);
      (child as unknown as { emit: (event: string, ...args: unknown[]) => void }).emit(SDK_EXIT_EVENT, (child as { exitCode: number | null }).exitCode, (child as { signalCode: string | null }).signalCode);
      const stderr = child.stderr as unknown as { unref?: () => void; destroy: () => void };
      if (hasUnref(stderr)) stderr.unref!();
      else stderr.destroy();
    };
    child.stderr.once("close", () => {
      this.stderrTail += decoder.end();
      stderrClosed = true;
      if (exited) drain();
    });
    (child as unknown as { once: (event: string, handler: () => void) => void }).once("exit", () => {
      exited = true;
      this.ready = false;
      if (stderrClosed) drain();
      else drainTimer = setTimeout(drain, STDERR_CLOSE_DELAY_MS);
    });
    return {
      stdin: child.stdin as TrackedChildProcess["stdin"],
      stdout: child.stdout as NodeJS.ReadableStream,
      get killed() {
        return child.killed;
      },
      get exitCode() {
        return child.exitCode;
      },
      get signalCode() {
        return child.signalCode;
      },
      kill: child.kill.bind(child),
      on: (event, handler) => child.on(mapExitEventName(event), handler as never),
      once: (event, handler) => child.once(mapExitEventName(event), handler as never),
      off: (event, handler) => child.off(mapExitEventName(event), handler as never),
      emit: (event, ...emitArgs) => child.emit(mapExitEventName(event), ...emitArgs),
    };
  }

  /** `initialize`：装配旗标 + spawn + 退出错误分类 */
  initialize(): void {
    try {
      const {
        additionalDirectories = [],
        projectConfigRoot,
        agent,
        betas,
        cwd,
        executable = this.getDefaultExecutable(),
        executableArgs = [],
        extraArgs = {},
        pathToClaudeCodeExecutable,
        env = { ...process.env } as Record<string, string | undefined>,
        thinkingConfig,
        maxTurns,
        maxBudgetUsd,
        taskBudget,
        model,
        fallbackModel,
        jsonSchema,
        permissionMode,
        allowDangerouslySkipPermissions,
        permissionPromptToolName,
        permissionPrompts,
        continueConversation,
        resume,
        settingSources,
        skills,
        disallowedTools = [],
        tools,
        mcpServers,
        strictMcpConfig,
        canUseTool,
        includePartialMessages,
        plugins,
        pluginsViaInitialize,
        sandbox,
      } = this.options;
      let { allowedTools = [] } = this.options;
      if (skills !== undefined) {
        const skillFlags = skills === "all" ? ["Skill"] : (skills as string[]).map((name) => `Skill(${validateSkillName(name)})`);
        const existing = new Set(allowedTools);
        allowedTools = [...allowedTools, ...skillFlags.filter((flag) => !existing.has(flag))];
      }
      const args: string[] = ["--output-format", "stream-json", "--verbose", "--input-format", "stream-json"];
      if (thinkingConfig) {
        switch (thinkingConfig.type) {
          case "enabled":
            if (thinkingConfig.budgetTokens === undefined) args.push("--thinking=adaptive");
            else args.push(flagPair("--max-thinking-tokens", thinkingConfig.budgetTokens));
            break;
          case "disabled":
            args.push("--thinking=disabled");
            break;
          case "adaptive":
            args.push("--thinking=adaptive");
            break;
        }
        if (thinkingConfig.type !== "disabled" && thinkingConfig.display) args.push(flagPair("--thinking-display", thinkingConfig.display));
      }
      if (this.options.effort) args.push(flagPair("--effort", this.options.effort));
      if (maxTurns) args.push(flagPair("--max-turns", maxTurns));
      if (maxBudgetUsd !== undefined) args.push(flagPair("--max-budget-usd", maxBudgetUsd));
      if (taskBudget) args.push(flagPair("--task-budget", taskBudget.total));
      if (model) args.push(flagPair("--model", model));
      if (agent) args.push(flagPair("--agent", agent));
      if (betas && betas.length > 0) args.push(flagPair("--betas", betas.join(",")));
      if (jsonSchema) args.push(flagPair("--json-schema", safeStringify(jsonSchema)));
      if (this.options.debugFile) args.push(flagPair("--debug-file", this.options.debugFile));
      else if (this.options.debug) args.push("--debug");
      if (!this.options.debugFile && !this.options.spawnClaudeCodeProcess) {
        const defaultDebugFile = defaultDebugFilePath();
        if (defaultDebugFile) args.push(flagPair("--debug-file", defaultDebugFile));
      }
      if (canUseTool) {
        if (permissionPromptToolName) throw Error("canUseTool callback cannot be used with permissionPromptToolName. Please use one or the other.");
        args.push("--permission-prompt-tool=stdio");
      } else if (permissionPromptToolName) args.push(flagPair("--permission-prompt-tool", permissionPromptToolName));
      if (permissionPrompts) args.push(flagPair("--permission-prompts", permissionPrompts));
      if (continueConversation) args.push("--continue");
      if (resume) args.push(flagPair("--resume", resume));
      if (this.options.channels && this.options.channels.length > 0) {
        for (const channel of this.options.channels) args.push(flagPair("--channels", channel));
      }
      if (allowedTools.length > 0) args.push(flagPair("--allowedTools", allowedTools.join(",")));
      if (disallowedTools.length > 0) args.push(flagPair("--disallowedTools", disallowedTools.join(",")));
      if (tools !== undefined) {
        if (Array.isArray(tools)) args.push(flagPair("--tools", tools.join(",")));
        else args.push("--tools=default");
      }
      if (mcpServers && Object.keys(mcpServers).length > 0) args.push(...flagValueArg("--mcp-config", safeStringify({ mcpServers })!));
      if (settingSources !== undefined) args.push(flagPair("--setting-sources", settingSources.join(",")));
      if (strictMcpConfig) args.push("--strict-mcp-config");
      if (permissionMode) args.push(flagPair("--permission-mode", permissionMode));
      if (allowDangerouslySkipPermissions) args.push("--allow-dangerously-skip-permissions");
      if (fallbackModel) {
        if (model && fallbackModel === model) {
          throw Error("Fallback model cannot be the same as the main model. Please specify a different model for fallbackModel option.");
        }
        args.push(flagPair("--fallback-model", fallbackModel));
      }
      if (this.options.includeHookEvents) args.push("--include-hook-events");
      if (includePartialMessages) args.push("--include-partial-messages");
      if (this.options.sessionMirror) args.push("--session-mirror");
      if (projectConfigRoot !== undefined) args.push(flagPair("--project-config-root", projectConfigRoot));
      for (const dir of additionalDirectories) args.push(flagPair("--add-dir", dir));
      if (pluginsViaInitialize) args.push("--await-initialize");
      else if (plugins && plugins.length > 0) {
        for (const plugin of plugins) {
          if (plugin.type === "local") args.push(plugin.skipMcpDiscovery ? flagPair("--plugin-dir-no-mcp", plugin.path!) : flagPair("--plugin-dir", plugin.path!));
          else throw Error(`Unsupported plugin type: ${plugin.type}`);
        }
      }
      if (this.options.forkSession) args.push("--fork-session");
      if (this.options.resumeSessionAt) args.push(flagPair("--resume-session-at", this.options.resumeSessionAt));
      if (this.options.resumeDropsTurn !== undefined) args.push(flagPair("--resume-drops-turn", this.options.resumeDropsTurn));
      if (this.options.sessionId) args.push(flagPair("--session-id", this.options.sessionId));
      if (this.options.persistSession === false) args.push("--no-session-persistence");
      if (this.options.managedSettings) args.push(...flagValueArg("--managed-settings", this.options.managedSettings));
      const extra = { ...(extraArgs ?? {}) } as Record<string, unknown>;
      if (this.options.settings) extra.settings = this.options.settings;
      const merged = applySandboxToSettings(extra, sandbox);
      for (const [key, value] of Object.entries(merged)) {
        if (value === null) args.push(`--${key}`);
        else pushFlag(args, key, value);
      }
      if (!env.CLAUDE_CODE_ENTRYPOINT) env.CLAUDE_CODE_ENTRYPOINT = "sdk-ts";
      if (isEnvTruthy(env.DEBUG_CLAUDE_AGENT_SDK)) env.DEBUG = "1";
      else delete env.DEBUG;
      const pathIsBinary = pathToClaudeCodeExecutable !== undefined && isBinaryExecutable(pathToClaudeCodeExecutable);
      const command = pathIsBinary ? pathToClaudeCodeExecutable : executable;
      const commandArgs = pathIsBinary ? [...executableArgs, ...args] : [...executableArgs, pathToClaudeCodeExecutable ?? "", ...args];
      const spawnOptions = { command, args: commandArgs, cwd, env, signal: this.forwardedAbort.signal };
      if (this.options.spawnClaudeCodeProcess) {
        sdkDebugLog(`Spawning Claude Code (custom): ${command} ${commandArgs.join(" ")}`);
        this.process = this.options.spawnClaudeCodeProcess(spawnOptions);
      } else {
        sdkDebugLog(`Spawning Claude Code: ${command} ${commandArgs.join(" ")}`);
        this.process = this.spawnLocalProcess(spawnOptions);
      }
      this.processStdin = this.process.stdin;
      this.processStdout = this.process.stdout;
      this.processStdin.on("error", (error: { code?: string; message: string }) => {
        sdkDebugLog(`[ProcessTransport] stdin write failed (child likely exited): ${error.code ?? error.message}`);
        this.ready = false;
      });
      processTracker.track(this.process);
      this.abortHandler = () => this.close();
      this.abortController.signal.addEventListener("abort", this.abortHandler);
      if (this.abortController.signal.aborted) this.close();
      const child = this.process;
      child.on("error", (error: unknown) => {
        this.ready = false;
        const err = error as { syscall?: string };
        const spawnLike = err.syscall !== undefined ? err.syscall.startsWith("spawn") : isSpawnError(error);
        if (spawnLike && !child.killed) processTracker.untrack(child);
        if (this.abortController.signal.aborted) {
          this.exitError = abortedByUserError();
          enrichError(error as object, { telemetryMessage: "Claude Code process aborted by user", errorClass: "aborted" });
        } else if (spawnLike && isSpawnError(error)) {
          const { message, telemetryMessage, errorClass } = executableLaunchError(pathToClaudeCodeExecutable ?? "", pathIsBinary);
          const fields = { telemetryMessage: `${telemetryMessage}${errorCodeSuffix(error)}`, errorClass, code: normalizedErrorCode(error) };
          this.exitError = enrichError(ReferenceError(message), fields);
          enrichError(error as object, fields);
          sdkDebugLog(this.exitError.message);
        } else {
          const fields = {
            telemetryMessage: spawnLike ? `Failed to spawn Claude Code process${errorCodeSuffix(error)}` : `Claude Code process error${errorCodeSuffix(error)}`,
            errorClass: spawnLike ? "spawn_failed" : "process_error",
            code: normalizedErrorCode(error),
          };
          this.exitError = enrichError(Error(`Failed to spawn Claude Code process: ${redactSecretText((error as Error).message)}`), fields);
          enrichError(error as object, fields);
          sdkDebugLog(this.exitError.message);
        }
      });
      child.on("exit", (code: number | null, signal: string | null) => {
        this.exitEventDelivered = true;
        this.ready = false;
        if (this.abortController.signal.aborted) this.exitError = abortedByUserError();
        else {
          const exitError = this.getProcessExitError(code, signal);
          if (exitError) {
            this.exitError = exitError;
            sdkDebugLog(exitError.message);
          }
        }
      });
      this.ready = !this.abortController.signal.aborted;
    } catch (error) {
      this.ready = false;
      throw error;
    }
  }

  /** `getProcessExitError`：非零退出/信号终止的分类错误 */
  getProcessExitError(code: number | null, signal: string | null): Error | undefined {
    if (code !== 0 && code !== null) {
      const exitCode = Number.isInteger(code) ? code : undefined;
      return enrichError(Error(`Claude Code process exited with code ${code}${this.formatStderrTail()}`), {
        telemetryMessage: `Claude Code process exited with code ${exitCode ?? "unknown"}`,
        errorClass: "process_exited_nonzero",
        exitCode,
      });
    } else if (signal) {
      const normalized = /^SIG[A-Z0-9]{1,8}$/.test(signal) ? signal : "unknown";
      return enrichError(Error(`Claude Code process terminated by signal ${signal}${this.formatStderrTail()}`), {
        telemetryMessage: `Claude Code process terminated by signal ${normalized}`,
        errorClass: "process_killed_by_signal",
        signal: normalized,
      });
    }
    return;
  }

  formatStderrTail(): string {
    const tail = truncateTailUtf16(redactSecretText(this.stderrTail), STDERR_TAIL_MAX).trim();
    return tail ? `. stderr: ${tail}` : "";
  }

  /** `write`：stdin 写帧（延迟 spawn 暂存 / 退出态拒绝） */
  write(frame: string): void {
    if (this.abortController.signal.aborted) throw operationAbortedError();
    if (this.spawnResolve) {
      this.pendingWrites.push(frame);
      return;
    }
    if (!this.ready || !this.processStdin) throw Error("ProcessTransport is not ready for writing");
    if (this.processStdin.writableEnded) {
      sdkDebugLog("[ProcessTransport] Dropping write to ended stdin stream");
      return;
    }
    if (this.process?.killed || this.process?.exitCode !== null) throw Error("Cannot write to terminated process");
    if (this.exitError) {
      throw enrichError(Error(`Cannot write to process that exited with error: ${this.exitError.message}`), {
        telemetryMessage: `Cannot write to process that exited with error: ${(this.exitError as unknown as { telemetryMessage?: string }).telemetryMessage ?? "untagged exit error"}`,
        errorClass: stringFieldOf(this.exitError, "errorClass"),
        code: normalizedErrorCode(this.exitError),
        exitCode: numberFieldOf(this.exitError, "exitCode"),
        signal: stringFieldOf(this.exitError, "signal"),
      });
    }
    sdkDebugLog(`[ProcessTransport] Writing to stdin: ${frame.substring(0, 100)}`);
    try {
      if (!this.processStdin.write(frame)) sdkDebugLog("[ProcessTransport] Write buffer full, data queued");
    } catch (error) {
      this.ready = false;
      throw Error(`Failed to write to process stdin: ${errorToString(error)}`);
    }
  }

  [Symbol.dispose](): void {
    this.close();
  }

  /** `close`：SIGTERM → 5s → SIGKILL；exit 监听清账 */
  close(): void {
    this.spawnAbort(this.abortController.signal.aborted ? abortedByUserError() : Error("Query closed before spawn"));
    if (this.processStdin) {
      this.processStdin.end();
      this.processStdin = undefined;
    }
    if (this.abortHandler) {
      this.abortController.signal.removeEventListener("abort", this.abortHandler);
      this.abortHandler = undefined;
    }
    const exitCode = this.process?.exitCode ?? null;
    const signalCode = this.process?.signalCode ?? null;
    const notYetDelivered = !this.exitEventDelivered && ((exitCode !== null && exitCode >= 0) || signalCode !== null);
    let closeExitError: Error | undefined;
    if (notYetDelivered) {
      this.exitEventDelivered = true;
      closeExitError = this.abortController.signal.aborted ? abortedByUserError() : this.getProcessExitError(exitCode, signalCode);
      if (closeExitError && !this.exitError) this.exitError = closeExitError;
    }
    const listeners = this.exitListeners;
    this.exitListeners = [];
    for (const { callback, handler } of listeners) {
      this.process?.off("exit", handler as never);
      if (notYetDelivered) {
        try {
          callback(closeExitError);
        } catch (error) {
          sdkDebugLog(`[ProcessTransport] onExit callback threw during close(): ${errorToString(error)}`);
        }
      }
    }
    const forwardAbort = () => {
      if (this.abortController.signal.aborted) this.forwardedAbort.abort(this.abortController.signal.reason);
    };
    const child = this.process;
    if (child && !child.killed && child.exitCode === null && child.signalCode == null) {
      setTimeout(
        (target, finalize) => {
          if (target.exitCode !== null || target.signalCode != null) {
            finalize();
            return;
          }
          if (process.platform === "win32") {
            setTimeout(
              (inner, done) => {
                if (inner.exitCode === null) inner.kill("SIGKILL");
                done();
              },
              5000,
              target,
              finalize,
            ).unref();
            return;
          }
          target.kill("SIGTERM");
          setTimeout(
            (inner) => {
              if (inner.exitCode === null) inner.kill("SIGKILL");
            },
            5000,
            target,
          ).unref();
          finalize();
        },
        KILL_GRACE_MS,
        child,
        forwardAbort,
      ).unref();
      (child as unknown as { once: (event: string, handler: () => void) => void }).once("exit", () => processTracker.untrack(child));
    } else if (child) {
      processTracker.untrack(child);
      forwardAbort();
    }
    this.ready = false;
  }

  isReady(): boolean {
    return this.ready;
  }

  /** `readMessages`：stdout 逐行 JSON（非 JSON 行跳过；退出错误尾抛） */
  async *readMessages(): AsyncGenerator<Record<string, unknown>> {
    if (this.spawnPromise) {
      await this.spawnPromise;
      this.spawnPromise = undefined;
    }
    if (!this.processStdout) throw Error("ProcessTransport output stream not available");
    if (this.exitError) throw this.exitError;
    const lines = readline.createInterface({ input: this.processStdout });
    const detachErrorCloser = this.process
      ? (() => {
          const child = this.process!;
          const onError = () => lines.close();
          child.on("error", onError as never);
          return () => child.off("error", onError as never);
        })()
      : undefined;
    if (this.exitError) lines.close();
    try {
      for await (const line of lines) {
        if (line.trim()) {
          let parsed: Record<string, unknown>;
          try {
            parsed = safeParse<Record<string, unknown>>(line)!;
          } catch {
            sdkDebugLog(`Non-JSON stdout: ${line}`);
            continue;
          }
          yield parsed;
        }
      }
      if (this.exitError) throw this.exitError;
      await this.waitForExit();
    } finally {
      detachErrorCloser?.();
      lines.close();
    }
  }

  endInput(): void {
    if (this.spawnResolve) {
      this.pendingEndInput = true;
      return;
    }
    if (this.processStdin) this.processStdin.end();
  }

  /** `onExit`：退出回调登记（close 时冲刷未送达的退出） */
  onExit(callback: (error: Error | undefined) => void): () => void {
    if (!this.process) return () => {};
    const handler = (code: number | null, signal: string | null) => {
      const error = this.getProcessExitError(code, signal);
      callback(error);
    };
    this.process.on("exit", handler as never);
    this.exitListeners.push({ callback, handler });
    return () => {
      this.process?.off("exit", handler as never);
      const index = this.exitListeners.findIndex((entry) => entry.handler === handler);
      if (index !== -1) this.exitListeners.splice(index, 1);
    };
  }

  async waitForExit(): Promise<void> {
    if (this.exitError) throw this.exitError;
    if (!this.process || this.process.exitCode === 0 || (this.process.killed && this.exitEventDelivered)) return;
    return new Promise<void>((resolve, reject) => {
      const onExit = (code: number | null, signal: string | null) => {
        if (this.abortController.signal.aborted) {
          reject(operationAbortedError());
          return;
        }
        const error = this.getProcessExitError(code, signal);
        if (error) reject(error);
        else resolve();
      };
      this.process!.once("exit", onExit as never);
      const onError = (error: unknown) => {
        this.process!.off("exit", onExit as never);
        reject(error as Error);
      };
      this.process!.once("error", onError as never);
      this.process!.once("exit", () => {
        this.process!.off("error", onError as never);
      });
    });
  }
}
