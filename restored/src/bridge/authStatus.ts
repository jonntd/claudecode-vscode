/**
 * 鉴权状态映射、反馈失败原因、应用版本解析与工具调用等待 ——
 * 还原自 vendor/bundle.pretty.js 128089-128268（fsr/hsr/Ssr/hF/h8e 等）。
 *
 * 来源行区间：
 *   - 128089-128104  fsr → mapCliAuthStatus（CLI `claude auth status --json` → webview 鉴权状态）
 *   - 128105-128111  msr → parseForcedLoginMethod
 *   - 128112-128126  mF/_Q → worktreeNameOf/sameWorktreeName（`.claude/worktrees/<name>` 提取）
 *   - 128127-128153  hsr → feedbackFailureReason（submitFeedback 的失败原因→文案）
 *   - 128155-128170  nv/gsr → WEBVIEW_WRITABLE_SETTINGS/FLAGS_ONLY_WRITABLE_SETTINGS
 *   - 128171-128172  Mk → roundTimingMs
 *   - 128173-128198  d8e/ysr/bsr/Ssr/p8e → parseAppVersion 等（遥测版本字段）
 *   - 128199         hF → TELEMETRY_APP = "claude_code_vscode"
 *   - 128202-128267  g8e/h8e/Esr/bQ → awaitToolCall 系列（保存脏文件后放行 Edit/Write）
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   fsr→mapCliAuthStatus        msr→parseForcedLoginMethod
 *   mF→worktreeNameOf           _Q→sameWorktreeName
 *   hsr→feedbackFailureReason   nv→WEBVIEW_WRITABLE_SETTINGS
 *   gsr→FLAGS_ONLY_WRITABLE_SETTINGS  Mk→roundTimingMs
 *   _sr→APP_NAME_RE  d8e→normalizeAppName  ysr→KNOWN_PRERELEASE_CHANNELS
 *   bsr→SEMVER_RE  Ssr→parseAppVersion  p8e→appIdentityForTelemetry
 *   hF→TELEMETRY_APP            f8e→OPEN_DOCUMENT_DEADLINE_MS
 *   m8e→SAVE_DOCUMENT_DEADLINE_MS  g8e→awaitToolCall  h8e→awaitWithDeadline
 *   Esr→toolCallCancelled  bQ→elapsedMs
 */

/** CLI auth status JSON 的最小面（原始 fsr 的 e 参数） */
export interface CliAuthStatusRaw {
  loggedIn?: boolean;
  authMethod?: string;
  email?: unknown;
  subscriptionType?: unknown;
  apiProvider?: unknown;
  analyticsDisabled?: unknown;
  forcedLoginMethod?: unknown;
  gatewaySignInOffered?: unknown;
  projectsDirectory?: unknown;
  orgName?: unknown;
  configDirectory?: unknown;
}

/** webview 鉴权状态（原始 fsr 返回形状） */
export interface WebviewAuthStatus {
  authMethod: string;
  email: string | null;
  subscriptionType: string | null;
}

/**
 * CLI auth status → webview 鉴权状态（原始符号: fsr @128089）。
 * 未登录返回 undefined；authMethod 按表映射，未知值归 "not-specified"。
 */
export function mapCliAuthStatus(raw: unknown): WebviewAuthStatus | undefined {
  const status = raw as CliAuthStatusRaw | undefined;
  if (!status?.loggedIn) return;
  return {
    authMethod:
      (
        {
          "claude.ai": "claudeai",
          third_party: "3p",
          api_key: "api-key",
          api_key_helper: "api-key",
          oauth_token: "console",
        } as Record<string, string>
      )[status.authMethod ?? ""] ?? "not-specified",
    email: (status.email ?? null) as string | null,
    subscriptionType: (status.subscriptionType ?? null) as string | null,
  };
}

/** 强制登录方法白名单（原始符号: msr @128105） */
export function parseForcedLoginMethod(raw: unknown): "claudeai" | "console" | "gateway" | undefined {
  const value = (raw as CliAuthStatusRaw | undefined)?.forcedLoginMethod;
  return value === "claudeai" || value === "console" || value === "gateway" ? value : undefined;
}

/** worktree 路径提取（原始符号: XG 正则 + mF @128112） */
const WORKTREE_RE = /[/\\]\.claude[/\\]worktrees[/\\]([^/\\]+)$/;

export function worktreeNameOf(path: unknown): { name: string; path: string } | undefined {
  if (!path) return;
  const match = WORKTREE_RE.exec(path as string);
  if (!match?.[1]) return;
  return { name: match[1], path: path as string };
}

/**
 * 两个 cwd 是否属于同名 worktree（原始符号: _Q @128121）。
 * 任一侧无法解析出 worktree 时视为同仓。
 */
export function sameWorktreeName(cwd: unknown, other: string): boolean {
  const otherWorktree = worktreeNameOf(other);
  if (!otherWorktree) return true;
  if (!cwd) return true;
  return worktreeNameOf(cwd)?.name === otherWorktree.name;
}

/**
 * 反馈提交失败原因 → 人类可读文案（原始符号: hsr @128127）。
 * 文案逐字对照原 bundle；未知原因原样透出。
 */
export function feedbackFailureReason(
  reason: unknown,
  statusCode: unknown,
  bundlesDir: string,
): string | undefined {
  if (!reason) return;
  switch (reason) {
    case "zdr_org":
      return "feedback collection is not available for organizations with custom data retention policies";
    case "auth_error":
      return "not signed in";
    case "auth_refused":
      return "the server did not accept the credentials this session uses";
    case "scope_refused":
      return "the sign-in this session uses is not allowed to send feedback";
    case "org_refused":
      return "your organization does not accept feedback";
    case "http_error":
      return statusCode ? `server returned ${statusCode}` : "server error";
    case "timeout":
      return "request timed out";
    case "network_error":
      return "couldn't reach the service";
    case "payload_too_large_precheck":
    case "payload_too_large_413":
    case "payload_too_large_timeout":
    case "payload_too_large_range_error":
      return "session transcript is too large to upload";
    case "bundle_write_failed":
      return `nothing was written under ${bundlesDir}`;
    default:
      return reason as string;
  }
}

/* ------------------------------------------------------------------ */
/* webview 可写设置白名单（原始 nv/gsr @128155-128170）                 */
/* ------------------------------------------------------------------ */

/** 原始符号: nv @128155 */
export const WEBVIEW_WRITABLE_SETTINGS: Record<string, { layer: "userSettings" | "flags" | "localSettings"; value: (v: unknown) => boolean }> = {
  effortLevel: { layer: "userSettings", value: (v) => typeof v === "string" && v !== "auto" },
  ultracode: { layer: "flags", value: (v) => v === null || typeof v === "boolean" },
  switchModelsOnFlag: { layer: "userSettings", value: (v) => typeof v === "boolean" },
  outputStyle: { layer: "localSettings", value: (v) => typeof v === "string" },
  remoteControlAtStartup: { layer: "userSettings", value: (v) => typeof v === "boolean" },
  fastMode: { layer: "userSettings", value: (v) => v === false },
};

/** flags-only 请求可携带的键（原始符号: gsr @128169） */
export const FLAGS_ONLY_WRITABLE_SETTINGS = Object.keys(WEBVIEW_WRITABLE_SETTINGS).filter(
  (key) => WEBVIEW_WRITABLE_SETTINGS[key].layer === "flags",
);

/** 计时取整（原始符号: Mk @128171） */
export function roundTimingMs(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value);
}

/* ------------------------------------------------------------------ */
/* 应用名/版本（原始 d8e/ysr/bsr/Ssr/p8e/hF @128173-128199）            */
/* ------------------------------------------------------------------ */

/** 应用名白名单（原始符号: _sr @128173） */
const APP_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._+()-]{0,63}$/;

/** 预发布通道白名单（原始符号: ysr @128174） */
const KNOWN_PRERELEASE_CHANNELS = ["insider", "next"];

/** 语义化版本（原始符号: bsr @128175） */
const SEMVER_RE = /^(\d{1,8})\.(\d{1,8})\.(\d{1,8})(?:-([\s\S]*))?$/;

/**
 * 版本号 → 遥测安全字符串（原始符号: Ssr @128176）。
 * 每段先过遥测白名单字符串化（Nt/j0），不合规段记为 "other"。
 * 这里直接返回白名单化文本：主版本段固定 `<数字>.<数字>.<数字>`，
 * 预发布通道仅接受 insider/next，其余记 "other"。
 */
export function parseAppVersion(version: string): string {
  const match = SEMVER_RE.exec(version);
  if (!match) return "other";
  const base = `${sanitizeNumber(match[1])}.${sanitizeNumber(match[2])}.${sanitizeNumber(match[3])}`;
  if (match[4] === undefined) return base;
  const channel = KNOWN_PRERELEASE_CHANNELS.find((c) => c === match[4]);
  return `${base}-${channel === undefined ? "other" : channel}`;
}

function sanitizeNumber(part: string): string {
  const n = Number(part);
  return String(n);
}

/** 应用名遥测归一（原始符号: d8e @128174） */
export function normalizeAppName(appName: string): string {
  if (APP_NAME_RE.test(appName)) return appName;
  return "nonconforming";
}

/** 遥测应用身份（原始符号: p8e @128197） */
export function appIdentityForTelemetry(appName: string, version: string): { appName: string; version: string } {
  return { appName: normalizeAppName(appName), version: parseAppVersion(version) };
}

/** 遥测应用名（原始符号: hF @128199 = "claude_code_vscode"） */
export const TELEMETRY_APP = "claude_code_vscode";

/* ------------------------------------------------------------------ */
/* 工具调用等待（原始 g8e/h8e/Esr/bQ @128202-128267）                   */
/* ------------------------------------------------------------------ */

/** 打开文档的超时（原始符号: f8e @128200 = 10000ms） */
export const OPEN_DOCUMENT_DEADLINE_MS = 10000;
/** 保存文档的超时（原始符号: m8e @128201 = 120000ms） */
export const SAVE_DOCUMENT_DEADLINE_MS = 120000;

/** 带期限等待的结果（原始 h8e 的返回 discriminated union） */
export type AwaitWithDeadlineResult<T> =
  | { kind: "cancelled" }
  | { kind: "timed-out" }
  | { kind: "failed"; error: unknown }
  | { kind: "answered"; value: T };

/**
 * 带取消与期限的等待（原始符号: h8e @128253）。
 * 谓词在期限前返回值 → answered；超时 → timed-out；signal 中止 → cancelled。
 */
export async function awaitWithDeadline<T>(options: {
  request: () => T | Promise<T>;
  deadlineMs: number;
  signal: AbortSignal;
  arm: string | undefined;
  raceWithTimeout: <U>(promise: Promise<U>, ms: number, arm?: string) => Promise<U | undefined>;
}): Promise<AwaitWithDeadlineResult<T>> {
  const { request, deadlineMs, signal, arm, raceWithTimeout } = options;
  if (signal.aborted) return { kind: "cancelled" };
  try {
    const value = await raceWithTimeout(Promise.resolve(request()), deadlineMs, arm);
    return value === undefined ? { kind: "timed-out" } : { kind: "answered", value };
  } catch (error) {
    return signal.aborted ? { kind: "cancelled" } : { kind: "failed", error };
  }
}

/** 取消错误文案（原始符号: Esr @128264） */
export function toolCallCancelled(): Error {
  return Error("The tool call was cancelled");
}

/** 自起点以来的毫秒数（原始符号: bQ @128267） */
export function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}
