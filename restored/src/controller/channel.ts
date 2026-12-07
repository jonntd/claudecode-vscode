/**
 * 会话通道控制器（原始符号: mn extends Dm @136023-137936）——
 * 每个 webview surface（面板/侧栏/全编辑器）一个实例。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 135904-135930  YQe 系统提示词附加段（SYSTEM_PROMPT_APPENDIX，全文还原）
 *   - 136023-136126  mn 类字段与构造函数（22 参 + super 组装）
 *   - 136126-136238  宿主→webview 通知装配（selection_changed/document_closed）
 *   - 136168-136367  fromClient 队列化 + 看门狗分流、sendAtMention、各 notify*、send
 *   - 136368-136473  processRequest（宿主请求分流，其余透传基类）
 *   - 136474-136660  spawnClaude（选项组装/诊断 hooks/uWe SDK query/失败重试一次/Python beside-start）
 *   - 136661-137211  UI 命令组（openFile/openConfigFile/openContent/Plan 预览/openDiff/openURL/openTerminal/…）
 *   - 137211-137550  语音转写（handleStartSpeechToText/createSpeechToTextStream/…）
 *   - 137550-137840  findFiles/浏览器标签/Chrome MCP/debugger+Jupyter MCP 动态挂载/shutdown
 *   - 137840-137936  shell PATH/BROWSER 静态解析（resolveShellPath 等）
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   mn→ConversationChannel  Dm→CliBridgeManager(基类)  Vl→adaptLogger  jo→buildSubprocessEnv
 *   YQe→SYSTEM_PROMPT_APPENDIX  MXe→parsePanelLoadFailure  M$→awaitClientReady
 *   vB→resolveClaudeBinaryAssets  Ugr→findBundledBinaryPath  Fgr→detectBundledBinarySystem
 *   ws→buildCliCommand  XZe→launchEnvFor  ew→identityString  iS→(注入 errorTelemetryFields)
 *   $Xe→tabBadgeState  UXe→updateTabBadgeAnchor  FXe→forgetTabBadgeAnchor  BXe→TAB_BADGE_ICONS
 *   nTe→chooseViewColumn  Xte→resolveWorkspacePath  Kf→isClaudeTab  ff→shellQuoteCommand
 *   eu→truncateTitle  P0→reportDirectEvent  net→(注入 getIdeIdentity)  w0→accountFingerprint
 *   hJe→accountHashFor  Nf→isThirdPartyApiProvider  gJe/_Je/dne/Gmr→本地实现（experimentGates.*）
 *   U$→rerunKey  JZe→evaluateInterruptedTurn  Xu→waitForPredicate  Xn→raceWithTimeout
 *   Sd→timeoutPromise  Sm→isProcessAlive  GJe→ensureWindowsShellAvailable  AWe→(空操作)
 *   OWe/PWe/IWe/DWe→托管 hooks 词相关本地实现  Dte→(注入 DiagnosticsTrackerLike)
 *   V$→(注入 PlanPreviewPanelFactory)  p0→(注入 ChromeMcpClientFactory)  Lte→DiffPanelRegistryLike
 *   Mne→NotSignedInError  qQe→connectSpeechSocket  VQe→mergeTranscript  Bgr→pcmRmsLevel
 *   DAe/LAe/NAe/MAe/UAe/J3→hasAudioCapture/isMicDenied/awaitMicPermission/hasAudioSignal/
 *   startAudioCapture/stopAudioCapture  lj→SILENCE_TIMEOUT_MS  Cae→MAX_DURATION_MS
 *   SB→SHELL_PATH_READ_DEADLINE_MS  Nne→shellEnvProbeArgs  Py→CLIENT_READY_WINDOW_MS
 *   eet/Mgr→RC_DISCLOSURE_*  qZ→PLUGIN_HOOKS_WORD_KEY  ek→DEFAULT_PLAN_TITLE
 *
 * ── 期望基类 API（CliBridgeManager，即原始 Dm @122562；与 Dm 代理对接用）──
 * 构造：new CliBridgeManager(cwd, logger, settings, openNewInTab, showTerminalBanner,
 *                            experimentGates, authManager, meta{userAgent, platform})
 * 字段：cwd; logger; settings; openNewInTab; showTerminalBanner; experimentGates;
 *       authManager: AuthManagerLike; channels: Map<string, ChannelEntry>（ChannelEntry 含
 *       mcpServers/debuggerMcpState/jupyterMcpState）; shutDown: boolean;
 *       stopFollowingConfigHome?: () => void; showReviewUpsellBanner?: boolean;
 * 方法：fromClient(envelope): Promise<void>;
 *       processRequest(envelope, ctx?): Promise<unknown>;
 *       pushStateUpdate(): Promise<void>; logout(): Promise<unknown>;
 *       shutdown(): Promise<void>;
 *       ensureChromeMcpEnabled(arg, opts?): Promise<unknown>;
 *       disableChromeMcp(arg, opts?): Promise<{wasEnabled: boolean}>;
 *       openFolder(path): Promise<unknown>; getLanguageSetting(): string | undefined;
 *       onLoginComplete(): void; onOrganizationSignIn(kind: unknown): void;
 *       emitDirectEvent(name, data, opts?): void; logEvent(channelId, event, data?): void;
 *       withChannel<T>(channelId, fn: (entry) => Promise<T>): Promise<T>;
 *       setChannelMcpServers(entry, updater: (servers) => servers): Promise<void>;
 *       pushChannelStateUpdate(channelId): Promise<void>;
 *       retryCliStartCheck(): void; syncFocusViewToChannels(mode): void;
 *       noteSpawnedProcess(pid): void; trackClaudeProcess(session): void;
 *       relayUsageWindowsFromProcess(session, kind?): unknown;
 *       unarchiveSessions(sessionIds: string[]): Promise<Array<string | undefined>>;
 *       invalidateConfigCache(): void; restartSessionsWhenIdle(): void;
 *       cliReportedAccountEmail(): string | undefined;
 *       cliReportedOrganizationName(): string | undefined;
 *       closedProcessStillRuns(key): Promise<boolean>;
 *       surfaceVisibleForTelemetry(): boolean | undefined;
 *       claudeAiFeatureGate(opts: {hostBearer: boolean}): boolean;
 *       userPluginSettings(): Promise<unknown>;
 *       userSettingsEnvironmentValue(name): Promise<string | undefined>;
 */

import * as vscode from "vscode";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as crypto from "crypto";
import * as util from "util";
import { spawn, execFile, execFileSync } from "child_process";

import { USER_AGENT } from "../constants";
import { CliBridgeManager } from "../bridge/cliBridgeManager";
import {
  adaptLogger,
  buildSubprocessEnv,
  isThirdPartyEnv,
  isTruthyEnv,
  omitEnvKeys,
  readClaudeCodeSetting,
  reportDirectEvent,
  IDE_CLIENT_PLATFORM,
  type HostLogger,
} from "../env/subprocessEnv";
// 有意添加(非原版):自定义模型供应商路由(env 注入层,src/modelProviders/runtime.ts)。
import {
  applyActiveProviderRoutingEnv,
  getActiveProviderModelIdSync,
  getActiveProviderSettingsJsonSync,
} from "../modelProviders/runtime";
import {
  buildCliCommand,
  resolveClaudeBinaryAssets,
  type ClaudeBinaryResolution,
} from "../bridge/claudeBinary";
import {
  awaitMicPermission,
  connectSpeechSocket,
  hasAudioCapture,
  hasAudioSignal,
  isMicDenied,
  mergeTranscript,
  pcmRmsLevel,
  startAudioCapture,
  stopAudioCapture,
  MAX_DURATION_MS,
  SILENCE_TIMEOUT_MS,
  NotSignedInError,
  type SpeechSocketHandle,
  type TranscriptState,
} from "../speech/speechToText";
import type {
  AtMentionMatch,
  BrowserTabInfo,
  ChannelOutput,
  ChannelWebview,
  ChromeMcpClientLike,
  ClaudeHookContext,
  ClaudeHookInput,
  ClaudeHookResult,
  ClaudeSpawnOptions,
  ConversationChannelCollaborators,
  ConversationSettings,
  DiffPanelRegistryLike,
  ExtensionContextLike,
  HostEventSubscription,
  IdeMcpServerLike,
  NotifyPeersLoggedIn,
  NotifyPeersOfOrganizationSignIn,
  OnDocumentClosed,
  OnSelectionChanged,
  OnSessionStateChanged,
  PanelTabLike,
  PlanComment,
  PlanPreviewPanelLike,
  SdkQuerySession,
  TempFileProviderLike,
} from "./channelDeps";

/* ------------------------------------------------------------------ */
/* 常量（原始值逐一对照 bundle）                                         */
/* ------------------------------------------------------------------ */

/** 系统提示词附加段（原始符号: YQe @135904，全文照抄） */
const SYSTEM_PROMPT_APPENDIX = `
# VSCode Extension Context

You are running inside a VSCode native extension environment.

## Code References in Text
IMPORTANT: When referencing files or code locations, use markdown link syntax to make them clickable:
- For files: [filename.ts](src/filename.ts)
- For specific lines: [filename.ts:42](src/filename.ts#L42)
- For a range of lines: [filename.ts:42-51](src/filename.ts#L42-L51)
- For folders: [src/utils/](src/utils/)
Unless explicitly asked for by the user, DO NOT USE backticks \` or HTML tags like code for file references - always use markdown [text](link) format.
The URL links should be relative paths from the root of  the user's workspace.

## User Selection Context
The user's IDE selection (if any) is included in the conversation context and marked with ide_selection tags. This represents code or text the user has highlighted in their editor and may or may not be relevant to their request.

## Who you are writing for
Before you write a reply or anything the user asked you to produce, decide who will read it.
- A reply to the user is written for the user, as the rest of this prompt describes.
- Anything the user asks you to produce for someone else is written for that audience, not for the user. Signs that a piece is for someone else: the request names a recipient, group or venue; it asks for something meant to be sent or published (a document, message, email, post, slides, announcement, report, PR description); or it is a document, not code, saved to a file that someone other than the user will read. Match its length, terms, structure and level of detail to what that audience needs, even where that differs from how you write replies to the user.
- When you produce something for someone else, start the message in which you hand it over with one short line naming the audience as you understood it, for example "Written for: engineers new to this codebase." Put that line in your message, never inside the file or the piece itself. That line is there so the user can correct you.
- A correction of the audience applies to that piece and to its later revisions, not to other pieces in the session. Treat it as a standing preference only when the user says so (for example "always", "from now on", "remember"), and then save it where you keep the user's other preferences.
- If you are running as a subagent, ignore this section.

## Focus view in this editor
This section applies only while a section titled "Focus mode" appears earlier in this prompt; if there is none, ignore this section. That section describes the terminal's Focus view and does not apply here, and neither does guidance above that text between tool calls may not be shown to the user, or that you should close with a recap that stands on its own. In this editor's Focus view, tool calls, tool results, and thinking are collapsed into expandable summary rows, and every text message you write stays visible in order, including text between tool calls, so the user can see it. Brief updates between tool calls are fine. Do not repeat what you already said in your final message; if the tool calls since your last text message did not change what you said, a brief closing note is enough. Still end each turn with a text message, even a short one, rather than ending on a tool call. If you are running as a subagent, ignore this section. Only your final message is returned to your caller, so put everything it needs there.`;

/** clientReady 新鲜窗口（原始符号: Py @40869 = 15000ms） */
const CLIENT_READY_WINDOW_MS = 15000;
/** shell PATH 探测 deadline（原始符号: SB @136019 = 10000ms） */
const SHELL_PATH_READ_DEADLINE_MS = 10000;
/** 启动后补发可见性的定时（原始 @136136 = 100ms） */
const VISIBILITY_KICKOFF_MS = 100;
/** 终端 shell integration 兜底（原始 @137030 = 3000ms） */
const TERMINAL_SHELL_INTEGRATION_TIMEOUT_MS = 3000;
/** $BROWSER 打开的竞速窗口（原始 @137023 = 2000ms） */
const BROWSER_RACE_MS = 2000;
/** 远程控制自动开启提示的全局键与上限（原始符号: eet/Mgr @136009-136010） */
const RC_DISCLOSURE_KEY = "rcAutoOnDisclosureImpressions";
const RC_DISCLOSURE_MAX_IMPRESSIONS = 3;
/** 面板角标图标（原始符号: BXe @132506） */
const TAB_BADGE_ICONS = { pending: "claude-logo-pending.svg", done: "claude-logo-done.svg", plain: "gode-code-logo.svg" } as const;
/** 面板加载失败原因/动作白名单（原始符号: Qfr/emr @131263-131264） */
const PANEL_LOAD_FAILURE_REASONS = ["not_delivered", "syntax_error", "exception", "never_started"] as const;
const PANEL_LOAD_FAILURE_ACTIONS = ["reload_window", "show_logs"] as const;
/** resume 相关 env 前缀与阈值（原始符号: Efr/ZZe/Sfr @131121-131123） */
const CLAUDE_CODE_RESUME_PREFIX = "CLAUDE_CODE_RESUME_";
const RESUME_INTERRUPTED_TURN_MAX_AGE_MS = 3600000;
const RESUME_INTERRUPTED_TURN_MAX_RERUNS = 2;
/** 全局状态键（原始 bundle 内字面量） */
const SHOW_TERMINAL_BANNER_KEY = "showTerminalBanner";
const REVIEW_UPSELL_DISMISSED_KEY = "reviewUpsellDismissedMetadata";
const REVIEW_UPSELL_LAST_SHOWN_KEY = "reviewUpsellLastShownTimestamp";
const CHROME_NOTIFICATION_DISMISSED_KEY = "chromeExtensionNotificationDismissed";
/** 托管 hooks 词的工作区状态键（原始符号: qZ @109483） */
const PLUGIN_HOOKS_WORD_KEY = "modsHookedComponents";
/** Plan 预览缺省标题（原始符号: ek @109479，注意弯引号） */
const DEFAULT_PLAN_TITLE = "Claude\u2019s Plan";
/** 重跑计数的全局状态键前缀（原始符号: U$ @131124） */
const CONTINUE_AFTER_RERUN_PREFIX = "continueAfterReload.reruns:";
/** Chrome 扩展安装页（原始符号: bWe @109309） */
const CHROME_EXTENSION_INSTALL_URL = "https://claude.ai/chrome";

/** CLI 报告版本（原始 spawnClaude 内局部 X = "2.1.317"） */
const CLI_REPORTED_VERSION = "2.1.317";

/* ------------------------------------------------------------------ */
/* 模块级小帮手                                                         */
/* ------------------------------------------------------------------ */

/** 恒等字符串（原始符号: ew/ly @97；仅归一 undefined） */
function identityString(value: unknown): string | undefined {
  return value == null ? undefined : (value as string);
}

/** 错误对象上的 string 属性（原始符号: hl @52762） */
function errorStringProperty(error: unknown, key: string): string | undefined {
  const value =
    typeof error === "object" && error !== null && Object.hasOwn(error, key)
      ? Reflect.get(error, key)
      : undefined;
  return typeof value === "string" ? value : undefined;
}

/** 错误对象上的整型属性（原始符号: xg @52766；Gb="startupHooksOpen" @50266） */
function errorIntProperty(error: unknown, key: string): number | undefined {
  const value =
    typeof error === "object" && error !== null && Object.hasOwn(error, key)
      ? Reflect.get(error, key)
      : undefined;
  return typeof value === "number" && Number.isInteger(value) ? value : undefined;
}

const STARTUP_HOOKS_OPEN_KEY = "startupHooksOpen";

/** 进程存活探测（原始符号: Sm @110883） */
function isProcessAlive(pid: number): boolean {
  if (pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** 睡眠（原始符号: wr @259 的无 abort 子集） */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 轮询等待谓词（原始符号: Xu @120445；默认超时 10s、间隔 250ms）。
 * 谓词返回 false 时继续轮询；返回 true 走人；超时返回 false。
 */
async function waitForPredicate(
  check: () => Promise<boolean> | boolean,
  options: { timeoutMs?: number | undefined; pollMs?: number | undefined } = {},
): Promise<boolean> {
  const timeoutMs = options.timeoutMs ?? 10000;
  const pollMs = options.pollMs ?? 250;
  const deadline = Date.now() + timeoutMs;
  while ((await check()) !== false) {
    if (Date.now() >= deadline) return false;
    await sleep(pollMs);
  }
  return true;
}

/** 竞速超时（原始符号: Xn @292；超时以 undefined 结束） */
function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | undefined> {
  let cancel = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    cancel = () => resolve(undefined);
    timer = setTimeout(cancel, timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
    cancel();
  });
}

/** 带文案的超时竞速（原始符号: Sd @283） */
function timeoutPromise<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer!));
}

/** shell 引用命令串（原始符号: ff @16281） */
function shellQuoteCommand(parts: string[]): string {
  return parts
    .map((part) => {
      const text = String(part);
      if (text === "") return "''";
      if (/^[A-Za-z0-9_./:=@+,-]+$/.test(text)) return text;
      return "'" + text.replaceAll("'", `'"'"'`) + "'";
    })
    .join(" ");
}

/** 标题截断（原始符号: eu/_w @45648/5808；上限 200 码点） */
function truncateTitle(title: string): string {
  if (title.length <= 200) return title;
  return [...title].slice(0, 200).join("");
}

/** 子进程 promise 化（原始符号: Pn @spawn wrapper；失败带 exitCode/stderr） */
function execFileAsync(
  command: string,
  args: string[],
  options: { cwd?: string | undefined; timeout?: number | undefined; windowsHide?: boolean | undefined } = {},
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      timeout: options.timeout,
      windowsHide: options.windowsHide,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += String(chunk);
    });
    child.on("close", (code, signal) => {
      resolve({ exitCode: code ?? (signal === null ? 1 : -1), stdout, stderr });
    });
    child.on("error", (error) => {
      resolve({ exitCode: 1, stdout, stderr: stderr || String(error) });
    });
  });
}

/** 异步 execFile（原始符号: GC；stdin ignore、maxBuffer 1e7） */
function execFileCollect(
  command: string,
  args: string[],
  options: { timeout?: number | undefined },
): Promise<{ stdout: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { timeout: options.timeout, maxBuffer: 10000000, encoding: "utf8", shell: false },
      (error, stdout) => {
        if (error) reject(error);
        else resolve({ stdout: String(stdout) });
      },
    );
  });
}

/** PATH/BROWSER 探测参数（原始符号: Nne @136020：`printf '<标记>'; printenv KEY; printf '<标记>'`） */
function shellEnvProbeArgs(marker: string, key: string): string[] {
  return ["-lic", `printf '${marker}'; command printenv ${key}; printf '${marker}'`];
}

/** 两次重试的 git 探测（原始符号: Yi @58314） */
async function execGitWithRetry(
  run: () => Promise<{ exitCode: number; stdout: string }>,
): Promise<{ exitCode: number; stdout: string } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await run();
    if (result.exitCode !== 0 || result.stdout !== "") return result;
  }
  return null;
}

/** git 环境清理（原始符号: Eu→yr(MRe())；本还原保留完整环境并标注省略） */
function gitEnvironment(): NodeJS.ProcessEnv {
  // [还原省略] yr/MRe 的 git 专用 env 清洗（剔除 git 提示语相关变量），语义为默认环境
  return { ...process.env };
}

/** git 命令超时（原始符号: fi @58297 = 5000ms） */
const GIT_TIMEOUT_MS = 5000;

/** Windows Git Bash 预检（原始符号: GJe @135711；可观察文案原样保留） */
function ensureWindowsShellAvailable(): void {
  if (process.platform !== "win32") return;
  const configured = process.env.CLAUDE_CODE_GIT_BASH_PATH;
  if (configured && fs.existsSync(configured)) return;
  const candidates = ["C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files (x86)\\Git\\bin\\bash.exe"];
  if (process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, "Programs", "Git", "bin", "bash.exe"));
  }
  if (candidates.some((candidate) => fs.existsSync(candidate))) return;
  const systemRoot = process.env.SystemRoot ?? "C:\\Windows";
  if (fs.existsSync(`${systemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`)) return;
  try {
    execFileSync("where.exe", ["git"], { stdio: "pipe", encoding: "utf8" });
    return;
  } catch {
    // 继续尝试 PowerShell
  }
  for (const shell of ["pwsh", "powershell"]) {
    try {
      execFileSync("where.exe", [shell], { stdio: "pipe", encoding: "utf8" });
      return;
    } catch {
      // 继续尝试下一个
    }
  }
  throw Error(`Claude Code on Windows requires either Git for Windows (for bash) or PowerShell. Install one of:
  - Git for Windows: https://git-scm.com/downloads/win
  - PowerShell 7: https://aka.ms/powershell
Or set CLAUDE_CODE_GIT_BASH_PATH to your bash.exe location.`);
}

/** 启动选项上叠加的空操作埋点（原始符号: AWe @109456，实为空函数） */
function noteSpawnOptions(_options: ClaudeSpawnOptions): void {}

/** 面板加载失败解析（原始符号: MXe @132466） */
export type PanelLoadFailureMessage =
  | { type: "panel_load_failure_action"; action: "reload_window" | "show_logs" | undefined }
  | {
      type: "panel_load_failed";
      reason: (typeof PANEL_LOAD_FAILURE_REASONS)[number] | undefined;
      detail: string;
      line: number | undefined;
      column: number | undefined;
      recovered: boolean;
    };

function isPositiveSafeInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function parsePanelLoadFailure(message: unknown): PanelLoadFailureMessage | undefined {
  if (typeof message !== "object" || message === null || !("type" in message)) return undefined;
  const record = message as Record<string, unknown>;
  if (record.type === "panel_load_failure_action") {
    return {
      type: record.type,
      action: PANEL_LOAD_FAILURE_ACTIONS.find((action) => "action" in record && record.action === action),
    };
  }
  if (record.type !== "panel_load_failed") return undefined;
  return {
    type: record.type,
    reason: PANEL_LOAD_FAILURE_REASONS.find((reason) => "reason" in record && record.reason === reason),
    detail:
      "detail" in record && typeof record.detail === "string"
        ? record.detail.replace(/[^\x20-\x7e]+/g, " ").slice(0, 300)
        : "",
    line: isPositiveSafeInteger(record.line),
    column: isPositiveSafeInteger(record.column),
    recovered: "recovered" in record && record.recovered === true,
  };
}

/** clientReady 新鲜窗口等待（原始符号: M$ @131059） */
async function awaitClientReady(clientReady: Promise<void>, referenceAt: number): Promise<boolean> {
  const remaining = Math.min(CLIENT_READY_WINDOW_MS, CLIENT_READY_WINDOW_MS - (Date.now() - referenceAt));
  if (remaining <= 0) return false;
  return (await raceWithTimeout(clientReady.then(() => true), remaining)) === true;
}

/** 面板角标状态（原始符号: $Xe @132493） */
type TabBadgeState = "pending" | "done" | "plain";

interface TabBadgeAnchor {
  sessionId: string;
  idConfirmed: boolean;
  state: unknown;
}

function tabBadgeState(
  renameFlags: { hasPendingPermissions?: unknown; hasUnseenCompletion?: unknown } | undefined,
  anchor: TabBadgeAnchor | undefined,
  opts: {
    isSessionUnread?: ((sessionId: string) => boolean) | undefined;
    isBindingConfirmed?: ((sessionId: string) => boolean) | undefined;
  },
): TabBadgeState {
  if (renameFlags?.hasPendingPermissions) return "pending";
  const unread =
    anchor !== undefined && (anchor.idConfirmed || opts.isBindingConfirmed?.(anchor.sessionId) === true)
      ? opts.isSessionUnread?.(anchor.sessionId)
      : undefined;
  if ((unread !== undefined ? unread : renameFlags?.hasUnseenCompletion === true) && anchor?.state !== "running") {
    return "done";
  }
  return "plain";
}

/** update_session_state 后的角标锚点（原始符号: UXe @132483） */
function updateTabBadgeAnchor(
  anchor: TabBadgeAnchor | undefined,
  update: {
    sessionId: string;
    state: unknown;
    panelNoLongerHosts?: boolean | undefined;
    isFarewell?: boolean | undefined;
    idConfirmed?: boolean | undefined;
  },
): { anchor: TabBadgeAnchor | undefined; changed: boolean } {
  if (update.panelNoLongerHosts === true) {
    if (anchor?.sessionId === update.sessionId) return { anchor: undefined, changed: true };
    return { anchor, changed: false };
  }
  if (update.isFarewell === true) return { anchor, changed: false };
  const next: TabBadgeAnchor = {
    sessionId: update.sessionId,
    idConfirmed: update.idConfirmed === true,
    state: update.state,
  };
  const changed =
    anchor === undefined ||
    anchor.sessionId !== next.sessionId ||
    anchor.idConfirmed !== next.idConfirmed ||
    anchor.state !== next.state;
  return { anchor: next, changed };
}

/** forgetReportedSession 后的角标锚点（原始符号: FXe @132491） */
function forgetTabBadgeAnchor(
  anchor: TabBadgeAnchor | undefined,
  sessionId: string,
): { anchor: TabBadgeAnchor | undefined; changed: boolean } {
  if (anchor?.sessionId !== sessionId) return { anchor, changed: false };
  return { anchor: undefined, changed: true };
}

/** 是否 Claude webview 标签（原始符号: Kf @59648） */
function isClaudeTab(tab: vscode.Tab): boolean {
  return tab.input instanceof vscode.TabInputWebview && tab.input.viewType.includes("claudeVSCodePanel");
}

/** 跨工作区解析相对路径（原始符号: Xte @132256） */
function resolveWorkspacePath(
  query: string,
  folders: { name: string; fsPath: string }[],
  existsSync: (candidate: string) => boolean,
): string | undefined {
  const relative = query.replace(/^\.[\\/]/, "");
  const slashIndex = relative.search(/[\\/]/);
  const head = slashIndex > 0 ? relative.slice(0, slashIndex) : undefined;
  const tail = slashIndex > 0 ? relative.slice(slashIndex + 1) : undefined;
  for (const folder of folders) {
    const direct = path.join(folder.fsPath, relative);
    if (existsSync(direct)) return direct;
    if (tail !== undefined && folder.name === head) {
      const named = path.join(folder.fsPath, tail);
      if (existsSync(named)) return named;
    }
  }
  return undefined;
}

/** 打开文件时的列选择（原始符号: nTe @53571） */
function chooseViewColumn(
  groups: { viewColumn: vscode.ViewColumn; frontTab: "none" | "claude" | "webview" | "terminal" | "editor"; showsFile: boolean; onlyClaudeTabs: boolean }[],
  targetColumn: vscode.ViewColumn,
  preferredColumn: number | undefined,
): vscode.ViewColumn | "beside" | undefined {
  if (!groups.find((group) => group.viewColumn === targetColumn)?.onlyClaudeTabs) return undefined;
  const others = groups.filter((group) => group.viewColumn !== targetColumn).sort((a, b) => a.viewColumn - b.viewColumn);
  const editorGroups = others.filter((group) => group.frontTab === "editor");
  return (
    (
      editorGroups.find((group) => group.showsFile) ??
      editorGroups.find((group) => group.viewColumn === preferredColumn) ??
      editorGroups[0] ??
      others.find((group) => group.frontTab === "webview" || group.frontTab === "none")
    )?.viewColumn ?? "beside"
  );
}

/** programmatic 打开策略（原始符号: OOe @59836） */
function programmaticOpenMode(request: Record<string, unknown>): string {
  return request.sessionId === undefined && request.initialPrompt === undefined
    ? "honor-preferred-location"
    : "pin-to-panel";
}

/** launch 前剥离 resume 相关 env（原始符号: XZe @131149） */
function launchEnvFor(env: NodeJS.ProcessEnv, resumeInterruptedTurn: boolean): NodeJS.ProcessEnv {
  const stripped = omitEnvKeys(env, (_key, upperKey) => upperKey.startsWith(CLAUDE_CODE_RESUME_PREFIX));
  if (!resumeInterruptedTurn) return stripped;
  return {
    ...stripped,
    CLAUDE_CODE_RESUME_INTERRUPTED_TURN: "1",
    CLAUDE_CODE_RESUME_INTERRUPTED_TURN_MAX_AGE_MS: String(RESUME_INTERRUPTED_TURN_MAX_AGE_MS),
  };
}

/* ---- 实验门控（原始符号: Nf/w0/hJe/Gmr/dne/Kmr/Wmr/gJe/_Je @135048-135105） ---- */

function isThirdPartyApiProvider(apiProvider: unknown): boolean {
  return apiProvider !== undefined && apiProvider !== "firstParty";
}

function gatesStorageKey(thirdParty: boolean): string {
  return thirdParty ? "experimentGates.thirdParty" : "experimentGates";
}

const FIRST_PARTY_GATES_KEY = "experimentGates.firstParty";
const FIRST_PARTY_GATES_MAX_ENTRIES = 4;

/** 账号指纹（原始符号: w0 @135048：sha256(JSON[machineId, email, org]) 前 16 位） */
function accountFingerprint(email: string | null, organization: string | undefined, machineId: string): string {
  if (!email) return "none";
  return crypto
    .createHash("sha256")
    .update(JSON.stringify([machineId, email, organization ?? ""]))
    .digest("hex")
    .slice(0, 16);
}

/** CLI 上报账号的指纹（原始符号: hJe @135067） */
function accountHashFor(
  email: string | null | undefined,
  organization: string | undefined,
  machineId: string,
): string | undefined {
  return email === undefined || (email !== null && organization === undefined)
    ? undefined
    : accountFingerprint(email, organization, machineId);
}

function looksLikeGatesRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 从 globalState 读门控（原始符号: Gmr @135072；firstParty 缓存按账号取，缺省取第一条） */
function readGatesFor(
  context: ExtensionContextLike,
  thirdParty: boolean,
  accountHash: string | undefined,
): Record<string, unknown> {
  if (!thirdParty) {
    const cached = context.globalState.get(FIRST_PARTY_GATES_KEY) as unknown;
    if (cached !== undefined) {
      if (!Array.isArray(cached)) return {};
      const entries = cached as { account?: unknown; gates?: unknown }[];
      const match =
        accountHash === undefined
          ? entries[0]
          : entries.find((entry) => typeof entry?.account === "string" && entry.account === accountHash);
      return (looksLikeGatesRecord(match?.gates) ? match!.gates : {}) as Record<string, unknown>;
    }
  }
  const stored = context.globalState.get(gatesStorageKey(thirdParty)) as unknown;
  return looksLikeGatesRecord(stored) ? stored : {};
}

/** 初始门控（原始符号: dne @135090） */
function deriveInitialExperimentGates(
  context: ExtensionContextLike,
  thirdParty: boolean,
  accountHash: string | undefined,
): Record<string, unknown> {
  const gates = { ...readGatesFor(context, thirdParty, accountHash) };
  if (gates.tengu_auto_mode_state === "disabled") delete gates.tengu_auto_mode_state;
  return gates;
}

function resolveThirdPartyVerdict(
  seededThirdParty: boolean,
  readsAsThirdParty: boolean,
  accountHash: string | undefined,
): { thirdParty: boolean; account: string | undefined } | undefined {
  // 原始符号: Wmr/Kmr @135086-135089
  const direct = seededThirdParty === undefined || seededThirdParty === readsAsThirdParty ? undefined : readsAsThirdParty;
  const verdict = direct ?? (seededThirdParty === false && accountHash !== undefined ? false : undefined);
  return verdict === undefined ? undefined : { thirdParty: verdict, account: accountHash };
}

/** 第三方门控播种判定（原始符号: gJe @135090） */
function deriveSeededGates(
  context: ExtensionContextLike,
  currentGates: Record<string, unknown>,
  seededThirdParty: boolean | undefined,
  readsAsThirdParty: boolean,
  computeAccountHash: () => string | undefined,
): { thirdParty: boolean; gates: Record<string, unknown> } | undefined {
  if (seededThirdParty === undefined) return undefined;
  const verdict = resolveThirdPartyVerdict(seededThirdParty, readsAsThirdParty, computeAccountHash());
  if (verdict === undefined) return undefined;
  const gates = deriveInitialExperimentGates(context, verdict.thirdParty, verdict.account);
  if (
    verdict.thirdParty === seededThirdParty &&
    util.isDeepStrictEqual(gates, currentGates as Record<string, unknown>)
  ) {
    return undefined;
  }
  return { thirdParty: verdict.thirdParty, gates };
}

/** 缓存第三方/首方门控（原始符号: _Je @135096） */
function cacheExperimentGates(
  context: ExtensionContextLike,
  thirdParty: boolean,
  gates: Record<string, unknown>,
  accountHash: string,
): Promise<void> {
  if (thirdParty) {
    return Promise.resolve(context.globalState.update(gatesStorageKey(true), gates)).then(() => undefined);
  }
  const cachedRaw = context.globalState.get(FIRST_PARTY_GATES_KEY) as unknown;
  const entries = Array.isArray(cachedRaw)
    ? (cachedRaw as { account?: unknown; gates?: unknown }[]).filter((entry) => typeof entry === "object" && entry !== null)
    : [];
  const filtered = entries.filter((entry) => entry.account !== accountHash);
  const hadLegacy = context.globalState.get(gatesStorageKey(false)) !== undefined;
  const clearLegacy = hadLegacy ? context.globalState.update(gatesStorageKey(false), undefined) : Promise.resolve();
  const save = context.globalState.update(FIRST_PARTY_GATES_KEY, [{ account: accountHash, gates }, ...filtered].slice(0, FIRST_PARTY_GATES_MAX_ENTRIES));
  return Promise.all([clearLegacy, save]).then(() => undefined);
}

/* ---- 中断回合重跑（原始符号: U$/JZe/sqe/aqe @131124/131158/120458-120470） ---- */

function rerunKey(sessionId: string): string {
  return `${CONTINUE_AFTER_RERUN_PREFIX}${sessionId}`;
}

interface InterruptedTurnInputs {
  enabled: boolean;
  rerunsBegun: number;
  newestMessageAt: () => Promise<number | undefined>;
  heldByAnother: () => Promise<boolean>;
  waitForRelease: (check: () => Promise<boolean> | boolean) => Promise<boolean>;
  now: () => number;
}

/** 中断回合可否重跑（原始符号: JZe @131158） */
async function evaluateInterruptedTurn(inputs: InterruptedTurnInputs): Promise<{ kind: "left"; newestMessageAt: number | undefined } | { kind: "rerun" } | undefined> {
  if (!inputs.enabled || inputs.rerunsBegun >= RESUME_INTERRUPTED_TURN_MAX_RERUNS) {
    return (await inputs.heldByAnother()) !== false
      ? undefined
      : { kind: "left", newestMessageAt: await inputs.newestMessageAt() };
  }
  if (!(await inputs.waitForRelease(inputs.heldByAnother))) return undefined;
  const newestMessageAt = await inputs.newestMessageAt();
  return newestMessageAt !== undefined && inputs.now() - newestMessageAt >= RESUME_INTERRUPTED_TURN_MAX_AGE_MS
    ? { kind: "left", newestMessageAt }
    : { kind: "rerun" };
}

/** 其它持有者判定（原始符号: sqe @120458） */
async function isHeldByAny(
  sessionId: string,
  probe: (sessionId: string) => Promise<boolean>,
  heldElsewhere: ((sessionId: string) => boolean) | undefined,
): Promise<boolean> {
  if (await probe(sessionId)) return true;
  return heldElsewhere === undefined ? false : heldElsewhere(sessionId);
}

/** 等待其它进程释放（原始符号: aqe @120462 + Vor @120455；$_=10000、qJ=2000） */
async function waitForOtherHolders(
  sessionId: string,
  probe: (sessionId: string) => Promise<boolean>,
  heldElsewhere: ((sessionId: string) => boolean) | undefined,
  heldTimeoutMs: number,
): Promise<"free" | "held" | "own-cli-busy"> {
  const startedAt = Date.now();
  if (!(await waitForPredicate(() => probe(sessionId), { timeoutMs: 10000 }))) return "own-cli-busy";
  if (heldElsewhere === undefined) return "free";
  const remaining = heldTimeoutMs <= 2000 ? heldTimeoutMs : Math.max(0, startedAt + heldTimeoutMs - Date.now());
  const released = await waitForPredicate(async () => (await heldElsewhere(sessionId)) !== false, {
    timeoutMs: remaining,
  });
  return released ? "free" : "held";
}

/* ---- 托管 hooks 词（原始符号: OWe/PWe/IWe/DWe @109485-109520） ---- */

function managedSettingsPaths(): { file: string; dropInDir: string } {
  const platform =
    process.platform === "darwin" ? "macos" : process.platform === "win32" ? "windows" : "other";
  const base =
    platform === "macos"
      ? "/Library/Application Support/ClaudeCode"
      : platform === "windows"
        ? "C:\\Program Files\\ClaudeCode"
        : "/etc/claude-code";
  return { file: path.join(base, "managed-settings.json"), dropInDir: path.join(base, "managed-settings.d") };
}

function managedHooksWordPicture(inputs: {
  pluginDirs: string[] | undefined;
  userSettings: unknown;
  processWrapper: unknown;
  managedSettingsMtimeMs: number | undefined;
  managedDropIns: [string, number][];
}): string {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify([
        inputs.pluginDirs ?? null,
        inputs.userSettings ?? null,
        inputs.processWrapper ?? null,
        inputs.managedSettingsMtimeMs ?? null,
        inputs.managedDropIns,
      ]),
    )
    .digest("hex")
    .slice(0, 16);
}

/** 读工作区里已保存的 hooks 保留词（原始符号: IWe @109515） */
function readManagedHooksWord(
  workspaceState: ExtensionStateLikeAlias,
  picture: string,
): string[] | "off" | undefined {
  const stored = workspaceState.get(PLUGIN_HOOKS_WORD_KEY) as unknown;
  if (typeof stored !== "object" || stored === null) return undefined;
  const record = stored as { word?: unknown; picture?: unknown };
  if (record.picture !== picture) return undefined;
  if (record.word === "off") return "off";
  return Array.isArray(record.word) ? (record.word as string[]) : undefined;
}

/** 保存 hooks 保留词；无变化返回 false（原始符号: DWe @109518） */
async function writeManagedHooksWord(
  workspaceState: ExtensionStateLikeAlias,
  word: string[] | "off",
  picture: string,
): Promise<boolean> {
  // 原实现 word.toSorted()（ES2023）；等价非变异排序
  const next = { word: word === "off" ? word : [...word].sort(), picture };
  if (util.isDeepStrictEqual(workspaceState.get(PLUGIN_HOOKS_WORD_KEY) as unknown, next)) return false;
  await workspaceState.update(PLUGIN_HOOKS_WORD_KEY, next);
  return true;
}

type ExtensionStateLikeAlias = { get<T>(key: string): T | undefined; update(key: string, value: unknown): Thenable<void> };

/** 评审追加销售门槛（原始符号: DJe @135350 + IJe @135344） */
function reviewUpsellShownRecently(timestamp: number | undefined): boolean {
  if (timestamp !== undefined) {
    if (Date.now() - timestamp < 86400000) return true;
  }
  return false;
}

function reviewUpsellStatsQualify(stats: {
  totalSessions: number;
  recentSessions: number;
  editsAccepted: number;
  editsAutoAccepted: number;
  editsDeclined: number;
}): boolean {
  if (stats.totalSessions <= 12) return false;
  if (stats.recentSessions <= 4) return false;
  if (stats.editsAccepted < 4 && stats.editsAutoAccepted < 10) return false;
  if (stats.editsDeclined > 1) return false;
  return true;
}

/** aside-start 消息门（原始符号: yJe @135107：gate 为真才转发底层消息） */
async function* gatedMessages(gate: () => Promise<boolean>, messages: AsyncIterable<unknown>): AsyncGenerator<unknown> {
  if (await gate()) yield* messages;
}

/** beside-start 进程退役（原始符号: bJe @135109） */
async function retireBesideStartedProcess(session: SdkQuerySession): Promise<boolean> {
  const { pid } = await session.initializationResult();
  await session.return(undefined);
  return pid === undefined || waitForPredicate(async () => isProcessAlive(pid));
}

/* ------------------------------------------------------------------ */
/* 渠道基类接线                                                          */
/* ------------------------------------------------------------------ */

/** 期望基类 API（见文件头清单）——保证 mn 用到的继承成员都有类型。 */
export interface CliBridgeManagerApi {
  readonly cwd: string;
  readonly logger: HostLogger;
  readonly settings: ConversationSettings;
  openNewInTab: boolean;
  showTerminalBanner: boolean;
  experimentGates: Record<string, unknown>;
  authManager: {
    getAuthHeaders(): Promise<Record<string, string> | undefined> | Record<string, string> | undefined;
    getTelemetryAuthHeaders(): Record<string, string>;
    readsAsThirdParty(): boolean;
    isThirdPartyProvider(): boolean;
  };
  readonly channels: Map<
    string,
    { mcpServers: Record<string, unknown>; debuggerMcpState: Record<string, unknown>; jupyterMcpState: Record<string, unknown> }
  >;
  shutDown: boolean;
  stopFollowingConfigHome?: (() => void) | undefined;
  showReviewUpsellBanner?: boolean | undefined;
  fromClient(envelope: unknown): Promise<void>;
  processRequest(envelope: unknown, context: unknown): Promise<unknown>;
  pushStateUpdate(): Promise<void>;
  logout(): Promise<unknown>;
  shutdown(): Promise<void>;
  ensureChromeMcpEnabled(arg: unknown, opts?: unknown): Promise<unknown>;
  disableChromeMcp(arg: unknown, opts?: unknown): Promise<{ wasEnabled: boolean }>;
  openFolder(folderPath: string): Promise<unknown>;
  getLanguageSetting(): string | undefined;
  onLoginComplete(): void;
  onOrganizationSignIn(kind: unknown): void;
  emitDirectEvent(name: string, data: Record<string, unknown>, opts?: { cliUnavailableEvent?: boolean }): void;
  logEvent(channelId: string, event: string, data?: Record<string, unknown>): void;
  withChannel<T>(channelId: string, fn: (entry: ConversationChannelApiChannelEntry) => Promise<T>): Promise<T>;
  setChannelMcpServers(
    entry: ConversationChannelApiChannelEntry,
    updater: (servers: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<void>;
  pushChannelStateUpdate(channelId: string): Promise<void>;
  retryCliStartCheck(): void;
  syncFocusViewToChannels(mode: unknown): void;
  noteSpawnedProcess(pid: number): void;
  trackClaudeProcess(session: SdkQuerySession): void;
  relayUsageWindowsFromProcess(session: SdkQuerySession, kind?: unknown): unknown;
  unarchiveSessions(sessionIds: string[]): Promise<Array<string | undefined>>;
  invalidateConfigCache(): void;
  restartSessionsWhenIdle(): void;
  cliReportedAccountEmail(): string | null | undefined;
  cliReportedOrganizationName(): string | undefined;
  closedProcessStillRuns(key: string): Promise<boolean>;
  surfaceVisibleForTelemetry(): boolean | undefined;
  claudeAiFeatureGate(opts: { hostBearer: boolean }): boolean;
  userPluginSettings(): Promise<unknown>;
  userSettingsEnvironmentValue(name: string): Promise<string | undefined>;
}

export interface ConversationChannelApiChannelEntry {
  mcpServers: Record<string, unknown>;
  debuggerMcpState: Record<string, unknown>;
  jupyterMcpState: Record<string, unknown>;
}

type BridgeConstructor = new (
  cwd: string,
  logger: HostLogger,
  settings: ConversationSettings,
  openNewInTab: boolean,
  showTerminalBanner: boolean,
  experimentGates: Record<string, unknown>,
  authManager: CliBridgeManagerApi["authManager"],
  meta: { userAgent: string; platform: string },
) => CliBridgeManagerApi;

const BridgeBase = CliBridgeManager as unknown as BridgeConstructor;

/* ------------------------------------------------------------------ */
/* 语音通道内部记录                                                      */
/* ------------------------------------------------------------------ */

interface SpeechToTextChannelRecord {
  abort: (reason?: string) => void;
}

/* ------------------------------------------------------------------ */
/* ConversationChannel                                                  */
/* ------------------------------------------------------------------ */

/**
 * 每个 webview surface 一个实例（原始符号: mn extends Dm @136023）。
 * 构造参数 1-22 与原 mn 完全同位；第 23 参 collaborators 汇总注入协作对象。
 */
export class ConversationChannel extends BridgeBase {
  context: ExtensionContextLike;
  cwd: string;
  settings: ConversationSettings;
  webview: ChannelWebview;
  output: ChannelOutput;
  extensionMcpServer: IdeMcpServerLike;
  leftTempFileProvider: TempFileProviderLike;
  rightTempFileProvider: TempFileProviderLike;
  readOnlyTempFileProvider: TempFileProviderLike;
  acceptOrRejectDiffs: unknown;
  getCurrentSelection: () => unknown;
  isVisible: () => boolean;
  makeVisible: () => void;
  panelTab: PanelTabLike | undefined;
  answerUsageUpdateRequest: () => Promise<void>;
  siblingSurfaceHoldsSession: (sessionId: string) => boolean;
  isFullEditor: boolean;
  onSessionStateChanged: OnSessionStateChanged | undefined;
  notifyPeersLoggedIn: NotifyPeersLoggedIn | undefined;
  notifyPeersOfOrganizationSignIn: NotifyPeersOfOrganizationSignIn | undefined;
  collaborators: ConversationChannelCollaborators;

  get includeProgrammaticSessions(): boolean {
    return Boolean(readClaudeCodeSetting("claudeProcessWrapper"));
  }

  /** 原始字段 stampReplayedNarrationHints：面板 surface 重放注解标记 */
  stampReplayedNarrationHints = true;
  /** 原始字段 clientInitImpliesFreshClient：面板 client init 视为新客户端 */
  clientInitImpliesFreshClient = true;

  /** 远程控制自动开启提示每会话只显示一次（原始静态字段） */
  static rcAutoOnDisclosureShownThisSession = false;
  /** shell PATH 解析缓存（原始静态字段：shellPathCache/shellPathReads/shellBrowserCache） */
  static shellPathCache = new Map<string, string | undefined>();
  static shellPathReads = new Map<string, Promise<void>>();
  static shellBrowserCache = new Map<string, Promise<string | undefined>>();

  /** webview 消息串行队列（原始字段 sendQueue） */
  sendQueue: Promise<void> = Promise.resolve();
  hostEventSubscriptions: { dispose(): unknown }[] = [];
  speechToTextChannels = new Map<string, SpeechToTextChannelRecord>();
  seededGatesThirdParty: boolean | undefined;
  resolveClientReady!: () => void;
  clientReady: Promise<void> = new Promise<void>((resolve) => {
    this.resolveClientReady = resolve;
  });
  onPanelHostSessionChanged: ((update: unknown) => void) | undefined;
  onSessionArchived: ((sessionId: string) => void) | undefined;
  onSessionUnarchived: ((sessionId: string) => void) | undefined;
  claimInitialUsageRead: (() => boolean) | undefined;
  chromeMcpClient: ChromeMcpClientLike | undefined;
  browserTabsCache: { tabs: BrowserTabInfo[]; timestamp: number } | undefined;
  isSessionUnread: ((sessionId: string) => boolean) | undefined;
  isBindingConfirmed: ((sessionId: string) => boolean) | undefined;
  onEngineHooksWordKept: (() => void) | undefined;
  onSetSessionUnread: ((sessionKey: string, unread: boolean) => void) | undefined;
  onSessionListRowOpened: ((sessionId: string, usage: { open_state: string; is_remote: boolean }) => void) | undefined;
  tabBadgeAnchor: TabBadgeAnchor | undefined;
  lastRenameTabFlags: { hasPendingPermissions: unknown; hasUnseenCompletion: unknown } | undefined;

  /** 双栏 diff 面板登记表（原始静态 mn.diffPanelRegistry = new Lte()；由接线层赋值） */
  static diffPanelRegistry: DiffPanelRegistryLike = { accept: () => false };

  panelLoadFailureReported = false;
  receiveQueue: Promise<void> = Promise.resolve();
  receivesQueued = 0;
  planCommentsByChannel = new Map<string, PlanComment[]>();
  planPreviewPanelByChannel = new Map<string, PlanPreviewPanelLike>();
  planPreviewsDetached = false;
  chromeMcpDisconnectWaitMs = 3000;
  spawnFailureReported = false;
  sessionHeldElsewhere: ((sessionId: string) => boolean) | undefined;
  closedSurfaceMayHold: ((sessionId: string) => Promise<boolean>) | undefined;

  constructor(
    context: ExtensionContextLike,
    cwd: string,
    settings: ConversationSettings,
    webview: ChannelWebview,
    output: ChannelOutput,
    extensionMcpServer: IdeMcpServerLike,
    onSelectionChanged: OnSelectionChanged,
    onDocumentClosed: OnDocumentClosed,
    leftTempFileProvider: TempFileProviderLike,
    rightTempFileProvider: TempFileProviderLike,
    readOnlyTempFileProvider: TempFileProviderLike,
    acceptOrRejectDiffs: unknown,
    getCurrentSelection: () => unknown,
    isVisible: () => boolean,
    makeVisible: () => void,
    panelTab: PanelTabLike | undefined,
    answerUsageUpdateRequest: () => Promise<void>,
    siblingSurfaceHoldsSession: (sessionId: string) => boolean,
    isFullEditor: boolean = false,
    onSessionStateChanged: OnSessionStateChanged | undefined = undefined,
    notifyPeersLoggedIn: NotifyPeersLoggedIn | undefined = undefined,
    notifyPeersOfOrganizationSignIn: NotifyPeersOfOrganizationSignIn | undefined = undefined,
    collaborators: ConversationChannelCollaborators,
  ) {
    const env = buildSubprocessEnv();
    // 有意添加(非原版):自定义模型供应商路由(src/modelProviders/)——把激活供应商的端点/密钥/模型
    // 注入本会话种子 env,让实验门控的第三方判定与鉴权面跟 spawn 侧一致。未配置供应商时零改动。
    applyActiveProviderRoutingEnv(env);
    const workspaceThirdParty = readThirdPartyWorkspaceFlag(context);
    const seededThirdParty = isThirdPartyEnv(env) || workspaceThirdParty;
    const gates = deriveInitialExperimentGates(context, seededThirdParty, undefined);
    const showTerminalBannerSetting = context.globalState.get<boolean | undefined>(SHOW_TERMINAL_BANNER_KEY);
    super(
      cwd,
      adaptLogger(output),
      settings,
      !!panelTab,
      showTerminalBannerSetting === undefined ? true : showTerminalBannerSetting,
      gates,
      collaborators.authManagerFactory(
        adaptLogger(output),
        env,
        readClaudeCodeSetting<boolean>("disableLoginPrompt"),
        seededThirdParty,
      ),
      { userAgent: USER_AGENT, platform: IDE_CLIENT_PLATFORM },
    );
    this.context = context;
    this.cwd = cwd;
    this.settings = settings;
    this.webview = webview;
    this.output = output;
    this.extensionMcpServer = extensionMcpServer;
    this.leftTempFileProvider = leftTempFileProvider;
    this.rightTempFileProvider = rightTempFileProvider;
    this.readOnlyTempFileProvider = readOnlyTempFileProvider;
    this.acceptOrRejectDiffs = acceptOrRejectDiffs;
    this.getCurrentSelection = getCurrentSelection;
    this.isVisible = isVisible;
    this.makeVisible = makeVisible;
    this.panelTab = panelTab;
    this.answerUsageUpdateRequest = answerUsageUpdateRequest;
    this.siblingSurfaceHoldsSession = siblingSurfaceHoldsSession;
    this.isFullEditor = isFullEditor;
    this.onSessionStateChanged = onSessionStateChanged;
    this.notifyPeersLoggedIn = notifyPeersLoggedIn;
    this.notifyPeersOfOrganizationSignIn = notifyPeersOfOrganizationSignIn;
    this.collaborators = collaborators;
    this.seededGatesThirdParty = seededThirdParty;
    ConversationChannel.readShellPath(output);
    void this.checkAndUpdateReviewUpsellBanner();
    this.hostEventSubscriptions.push(
      {
        dispose: this.extensionMcpServer.debuggerController.onStateChange((state) => {
          this.updateDebuggerStateForAllChannels(state);
        }).dispose,
      },
    );
    const jupyterController = this.extensionMcpServer.jupyterController;
    if (jupyterController) {
      this.hostEventSubscriptions.push({
        dispose: jupyterController.onStateChange((state) => {
          this.updateJupyterStateForAllChannels(state);
        }).dispose,
      });
    }
    this.hostEventSubscriptions.push(
      onSelectionChanged((selection) => {
        this.send({
          type: "request",
          channelId: "",
          requestId: "",
          request: { type: "selection_changed", selection },
        });
      }),
    );
    this.hostEventSubscriptions.push(
      onDocumentClosed((event) => {
        this.send({
          type: "request",
          channelId: "",
          requestId: "",
          request: { type: "document_closed", filePath: event.filePath, uri: event.uri },
        });
      }),
    );
    const visibilityKickoff = setTimeout(() => {
      this.notifyVisibilityChange(this.isVisible());
    }, VISIBILITY_KICKOFF_MS);
    this.hostEventSubscriptions.push({ dispose: () => clearTimeout(visibilityKickoff) });
    this.hostEventSubscriptions.push(
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration("claudeCode.focusView")) {
          this.syncFocusViewToChannels(this.settings.getFocusView());
        }
        if (
          event.affectsConfiguration("claudeCode.hideOnboarding") ||
          event.affectsConfiguration("claudeCode.allowDangerouslySkipPermissions") ||
          event.affectsConfiguration("claudeCode.useCtrlEnterToSend") ||
          event.affectsConfiguration("claudeCode.scrollToBottomOnSend") ||
          event.affectsConfiguration("claudeCode.showMessageTimestamps") ||
          event.affectsConfiguration("claudeCode.focusView") ||
          event.affectsConfiguration("claudeCode.initialPermissionMode") ||
          event.affectsConfiguration("claudeCode.spellcheck") ||
          event.affectsConfiguration("claudeCode.spinnerVerbs")
        ) {
          void this.pushStateUpdate();
        }
        if (event.affectsConfiguration("claudeCode.claudeProcessWrapper")) this.retryCliStartCheck();
      }),
    );
  }

  /* -------------------------------------------------------------- */
  /* webview 消息接收（原始 136168-136232）                           */
  /* -------------------------------------------------------------- */

  /**
   * webview → 宿主入口（原始符号: fromClient @136168）。
   * 非面板加载失败消息触发 resolveClientReady；队列化保证 webview/index.js
   * shell PATH 看门狗（readShellPath）先完成再消费。
   */
  fromClient(envelope: unknown): Promise<void> {
    const failure = parsePanelLoadFailure(envelope);
    if (failure === undefined) this.resolveClientReady();
    if (this.receivesQueued === 0 && ConversationChannel.unreadShell() === undefined) {
      return this.receive(envelope, failure);
    }
    this.receivesQueued++;
    const queued = this.receiveQueue.then(async () => {
      try {
        await ConversationChannel.readShellPath(this.output);
      } finally {
        this.receivesQueued--;
      }
      if (this.shutDown) return;
      await this.receive(envelope, failure);
    });
    this.receiveQueue = queued.catch(() => {});
    return queued;
  }

  /** 分流（原始符号: receive @136185）：面板加载失败单独处理，其余透传基类。 */
  receive(envelope: unknown, failure: PanelLoadFailureMessage | undefined): Promise<void> {
    if (failure === undefined) {
      this.panelLoadFailureReported = false;
      return Promise.resolve(super.fromClient(envelope)).then(() => undefined);
    }
    return this.receivePanelLoadFailure(failure);
  }

  /** 面板加载失败处理（原始符号: receivePanelLoadFailure @136189） */
  async receivePanelLoadFailure(failure: PanelLoadFailureMessage): Promise<void> {
    try {
      if (failure.type === "panel_load_failure_action") {
        if (!this.panelLoadFailureReported) return;
        if (failure.action === "show_logs") await this.openOutputPanel();
        else if (failure.action === "reload_window")
          await vscode.commands.executeCommand("workbench.action.reloadWindow");
        return;
      }
      if (this.panelLoadFailureReported && !failure.recovered) return;
      this.panelLoadFailureReported = !failure.recovered;
      const scriptSize = await fs.promises
        .stat(this.context.asAbsolutePath("webview/index.js"))
        .then(
          (stat) => stat.size,
          () => undefined,
        );
      const detail = `(${failure.reason ?? "unknown reason"}): ${failure.detail}${
        failure.line === undefined ? "" : ` at line ${failure.line}, column ${failure.column ?? "?"}`
      }. webview/index.js ${scriptSize === undefined ? "could not be read from disk" : `is ${scriptSize} bytes on disk`}.`;
      if (failure.recovered) {
        this.output.warn(
          `A Claude Code panel had to ask for its script twice, because the first time it did not run ${detail}`,
        );
      } else {
        this.output.error(
          `A Claude Code panel is showing an error instead of its interface, because its script did not run ${detail}`,
        );
      }
      this.emitDirectEvent(
        "panel_load_failed",
        {
          reason: identityString(failure.reason),
          error_line: failure.line,
          error_column: failure.column,
          script_bytes_on_disk: scriptSize,
          recovered: failure.recovered,
          surface_visible: this.surfaceVisibleForTelemetry(),
        },
        { cliUnavailableEvent: true },
      );
    } catch (error) {
      this.output.warn(`Could not act on a message from a panel that failed to load: ${String(error)}`);
    }
  }

  /** 快捷键 @-mention（原始符号: sendAtMention @136225） */
  async sendAtMention(text: string, referenceAt: number): Promise<void> {
    if (!(await awaitClientReady(this.clientReady, referenceAt))) {
      if (text !== "") {
        this.output.warn(
          `The @-mention from your keyboard shortcut was not inserted because the chat view took longer than ${
            CLIENT_READY_WINDOW_MS / 1000
          } seconds to start. Press the shortcut again once the chat view has loaded.`,
        );
      }
      return;
    }
    this.send({
      type: "request",
      channelId: "",
      requestId: "",
      request: { type: "insert_at_mention", text },
    });
    if (this.panelTab) this.panelTab.reveal();
  }

  /** 聚焦最后一条消息（原始符号: notifyFocusLastMessage @136241） */
  async notifyFocusLastMessage(): Promise<void> {
    await this.clientReady;
    this.send({ type: "request", channelId: "", requestId: "", request: { type: "focus_last_message" } });
  }

  /** 面板角标图标（原始符号: applyTabIcon @136247） */
  applyTabIcon(): void {
    if (!this.panelTab) return;
    const badge = tabBadgeState(this.lastRenameTabFlags, this.tabBadgeAnchor, {
      isSessionUnread: this.isSessionUnread,
      isBindingConfirmed: this.isBindingConfirmed,
    });
    this.panelTab.iconPath = vscode.Uri.file(path.join(this.context.extensionPath, "resources", TAB_BADGE_ICONS[badge]));
  }

  /** 会话上报移除（原始符号: forgetReportedSession @136257） */
  forgetReportedSession(sessionId: string): void {
    const { anchor, changed } = forgetTabBadgeAnchor(this.tabBadgeAnchor, sessionId);
    this.tabBadgeAnchor = anchor;
    if (changed) this.applyTabIconIfPanel();
  }

  refreshTabIcon(): void {
    this.applyTabIconIfPanel();
  }

  applyTabIconIfPanel(): void {
    if (this.panelTab) this.applyTabIcon();
  }

  surfaceVisible(): boolean {
    return this.isVisible();
  }

  drawsModSurface(): boolean {
    return true;
  }

  /** 托管 hooks 保留词（原始符号: keptEngineHooksWord/keepEngineHooksWord @136270） */
  async keptEngineHooksWord(): Promise<string[] | "off" | undefined> {
    return readManagedHooksWord(this.context.workspaceState, await this.pluginPicture());
  }

  async keepEngineHooksWord(word: string[] | "off"): Promise<void> {
    const picture = await this.pluginPicture();
    if (await writeManagedHooksWord(this.context.workspaceState, word, picture)) {
      this.onEngineHooksWordKept?.();
    }
  }

  /** 托管配置指纹（原始符号: pluginPicture @136280） */
  async pluginPicture(): Promise<string> {
    const { file, dropInDir } = managedSettingsPaths();
    const statMtime = (target: string): Promise<number | undefined> =>
      fs.promises.stat(target).then(
        (stat) => stat.mtimeMs,
        () => undefined,
      );
    const dropIns = await fs.promises.readdir(dropInDir).catch(() => [] as string[]);
    return managedHooksWordPicture({
      pluginDirs: buildSubprocessEnv().CLAUDE_CODE_PLUGIN_DIRS as string[] | undefined,
      userSettings: await this.userPluginSettings(),
      processWrapper: readClaudeCodeSetting("claudeProcessWrapper"),
      managedSettingsMtimeMs: await statMtime(file),
      // 原实现 dropIns.toSorted()（ES2023）；等价非变异排序
      managedDropIns: await Promise.all(
        [...dropIns].sort().map(async (name) => [name, await statMtime(path.join(dropInDir, name))] as [string, number]),
      ),
    });
  }

  /** 写剪贴板（原始符号: writeModClipboard @136307） */
  async writeModClipboard(text: string): Promise<boolean> {
    await vscode.env.clipboard.writeText(text);
    return true;
  }

  /** 可见性变化（原始符号: notifyVisibilityChange @136312） */
  notifyVisibilityChange(isVisible: boolean): void {
    this.send({
      type: "request",
      channelId: "",
      requestId: "",
      request: { type: "visibility_changed", isVisible },
    });
    if (isVisible) void this.checkAndUpdateReviewUpsellBanner();
  }

  notifyFontConfigurationChange(fontConfig: unknown): void {
    this.send({
      type: "request",
      channelId: "",
      requestId: "",
      request: { type: "font_configuration_changed", fontConfig },
    });
  }

  notifyCreateNewConversation(): void {
    this.send({ type: "request", channelId: "", requestId: "", request: { type: "create_new_conversation" } });
  }

  async notifyActivateSession(sessionId: string, initialPrompt: string | undefined): Promise<void> {
    await this.clientReady;
    this.send({
      type: "request",
      channelId: "",
      requestId: "",
      request: { type: "activate_session", sessionId, initialPrompt },
    });
  }

  notifyToggleDictation(): void {
    this.send({ type: "request", channelId: "", requestId: "", request: { type: "toggle_dictation" } });
  }

  async notifyOpenPluginsDialog(pluginName: string, marketplaceSource: string): Promise<void> {
    await this.clientReady;
    this.send({
      type: "request",
      channelId: "",
      requestId: "",
      request: { type: "open_plugins_dialog", pluginName, marketplaceSource },
    });
  }

  async notifyOpenAccountUsageDialog(referenceAt: number): Promise<void> {
    if (!(await awaitClientReady(this.clientReady, referenceAt))) {
      this.output.error(
        "Account & Usage link: chat surface did not finish booting within the freshness window — dropping the dialog request",
      );
      return;
    }
    this.send({ type: "request", channelId: "", requestId: "", request: { type: "open_account_usage_dialog" } });
  }

  async requestInputFocus(referenceAt: number): Promise<void> {
    if (!(await awaitClientReady(this.clientReady, referenceAt))) return;
    this.send({ type: "request", channelId: "", requestId: "", request: { type: "focus_input" } });
  }

  /** 宿主 → webview 出口（原始符号: send @136341；串行 + 顺带刷新追加销售横幅） */
  send(message: unknown): void {
    this.sendQueue = this.sendQueue
      .then(() => this.webview.postMessage({ type: "from-extension", message }).then(() => {}))
      .catch(() => {});
    void this.checkAndUpdateReviewUpsellBanner();
  }

  /* -------------------------------------------------------------- */
  /* 宿主请求分流（原始符号: processRequest @136349）                 */
  /* -------------------------------------------------------------- */

  async processRequest(envelope: RpcEnvelopeLike, context: unknown): Promise<unknown> {
    if (envelope.request.type === "get_current_selection") {
      return { type: "get_current_selection_response", selection: this.getCurrentSelection() };
    } else if (envelope.request.type === "new_conversation_tab") {
      if (envelope.request.sessionId !== undefined && !this.collaborators.sessionIdValidator(envelope.request.sessionId)) {
        return { type: "new_conversation_tab_response" };
      }
      await vscode.commands.executeCommand(
        "claude-vscode.editor.open",
        envelope.request.sessionId,
        envelope.request.initialPrompt,
        this.panelTab?.viewColumn,
        undefined,
        undefined,
        { programmatic: programmaticOpenMode(envelope.request) },
      );
      return { type: "new_conversation_tab_response" };
    } else if (envelope.request.type === "open_in_editor") {
      if (envelope.request.sessionId !== undefined && !this.collaborators.sessionIdValidator(envelope.request.sessionId)) {
        return { type: "open_in_editor_response" };
      }
      await vscode.commands.executeCommand(
        "claude-vscode.editor.open",
        envelope.request.sessionId,
        undefined,
        undefined,
        envelope.request.newSessionGroupId,
        true,
        {
          programmatic:
            envelope.request.newSessionGroupId && !envelope.request.sessionId
              ? "pin-to-panel"
              : "honor-preferred-location",
        },
      );
      if (envelope.request.sessionId !== undefined) {
        const usage = this.collaborators.parseSessionUsage(envelope.request.usage);
        if (usage !== undefined && this.mayRelayEvent("session_list_row_clicked")) {
          this.onSessionListRowOpened?.(envelope.request.sessionId, usage);
        }
      }
      return { type: "open_in_editor_response" };
    } else if (envelope.request.type === "rename_tab") {
      if (this.panelTab && typeof envelope.request.title === "string") {
        this.panelTab.title = truncateTitle(envelope.request.title);
        this.lastRenameTabFlags = {
          hasPendingPermissions: envelope.request.hasPendingPermissions,
          hasUnseenCompletion: envelope.request.hasUnseenCompletion,
        };
        this.applyTabIcon();
      }
      return { type: "rename_tab_response" };
    } else if (envelope.request.type === "update_session_state") {
      const update = this.collaborators.parseSessionStateUpdate(envelope.request);
      if (update) {
        const { anchor, changed } = updateTabBadgeAnchor(this.tabBadgeAnchor, update);
        this.tabBadgeAnchor = anchor;
        this.onSessionStateChanged?.(update.sessionId, update.state, update.title, {
          isPanelInitial: update.isPanelInitial === true,
          panelNoLongerHosts: update.panelNoLongerHosts === true,
          isFarewell: update.isFarewell === true,
          idConfirmed: update.idConfirmed === true,
        });
        if (changed) this.applyTabIconIfPanel();
      }
      return { type: "update_session_state_response" };
    } else if (envelope.request.type === "set_session_unread") {
      this.onSetSessionUnread?.(envelope.request.sessionKey, envelope.request.unread);
      return { type: "set_session_unread_response" };
    } else if (envelope.request.type === "update_panel_host_session") {
      const update = this.collaborators.parsePanelHostSessionUpdate(envelope.request.update);
      if (update) this.onPanelHostSessionChanged?.(update);
      return { type: "update_panel_host_session_response" };
    } else if (envelope.request.type === "archive_session") {
      const response = await super.processRequest(envelope, context);
      if (this.collaborators.sessionKeyValidator(envelope.request.sessionId)) {
        this.onSessionArchived?.(envelope.request.sessionId);
      }
      return response;
    } else if (envelope.request.type === "unarchive_session") {
      const response = await super.processRequest(envelope, context);
      if (this.collaborators.sessionKeyValidator(envelope.request.sessionId)) {
        this.onSessionUnarchived?.(envelope.request.sessionId);
      }
      return response;
    } else if (envelope.request.type === "unarchive_sessions") {
      const [firstUnarchived] = await this.unarchiveSessions(envelope.request.sessionIds);
      if (firstUnarchived !== undefined) this.onSessionUnarchived?.(firstUnarchived);
      return { type: "unarchive_sessions_response" };
    } else if (envelope.request.type === "show_notification") {
      const { message, severity, buttons, onlyIfNotVisible } = envelope.request;
      if (onlyIfNotVisible && this.isVisible()) return { type: "show_notification_response" };
      let selected: string | undefined;
      switch (severity) {
        case "error":
          selected = await vscode.window.showErrorMessage(message, ...(buttons || []));
          break;
        case "warning":
          selected = await vscode.window.showWarningMessage(message, ...(buttons || []));
          break;
        case "info":
        default:
          selected = await vscode.window.showInformationMessage(message, ...(buttons || []));
          break;
      }
      if (selected) this.makeVisible();
      return { type: "show_notification_response", buttonValue: selected };
    }
    return super.processRequest(envelope, context);
  }

  /* -------------------------------------------------------------- */
  /* CLI 启动（原始符号: spawnClaude @136474）                        */
  /* -------------------------------------------------------------- */

  /**
   * 启动一次 Claude CLI（原始 spawnClaude，18 参同位 + 重试一次语义）：
   * - PreToolUse 抓诊断基线、PostToolUse 报新增诊断（诊断 hook）；
   * - systemPrompt=preset claude_code + SYSTEM_PROMPT_APPENDIX，快照开启；
   * - extraArgs 固定五项；mcpServers 由调用方传入；
   * - Python 扩展在飞时可选 beside-start；启动失败且进程已退出时整体重试一次。
   */
  async spawnClaude(
    onMessage: unknown,
    resume: string | undefined,
    canUseTool: unknown,
    model: string | undefined,
    cwdOverride: string | undefined,
    permissionMode: string | undefined,
    allowDangerouslySkipPermissions: boolean | undefined,
    thinking: string | undefined,
    mcpServers: Record<string, unknown> = {},
    onUserDialog: unknown,
    supportedDialogKinds: unknown,
    isLaunchCancelled: ((marks: Record<string, unknown>) => boolean) | undefined,
    resumeInterruptedTurn: boolean | undefined,
    skipPythonBesideStart: boolean | undefined,
    onProcessSpawned: ((pid: number) => void) | undefined,
    extraEnv: Record<string, string> | undefined,
    startController:
      | {
          onStartupHooksRunning?: unknown;
          abandoned?: Promise<void> | undefined;
          onInitialized(result: { pid?: number | undefined } & Record<string, unknown>): void;
        }
      | undefined,
    abortSignal: AbortSignal | undefined,
  ): Promise<SdkQuerySession> {
    ensureWindowsShellAvailable();
    const diagnosticsTracker = this.collaborators.diagnosticsTrackerFactory(adaptLogger(this.output));
    const effectiveCwd = cwdOverride || this.cwd;
    const workspaceFolders = (vscode.workspace.workspaceFolders || []).map((folder) => folder.uri.fsPath);
    const additionalDirectories = this.collaborators.resolveAdditionalDirectories
      ? await this.collaborators.resolveAdditionalDirectories(workspaceFolders, path.resolve(this.cwd, effectiveCwd), undefined)
      : [];
    let spawnedPid: number | undefined;
    const options: ClaudeSpawnOptions = {
      cwd: effectiveCwd,
      resume,
      canUseTool,
      onUserDialog,
      supportedDialogKinds,
      permissionMode: permissionMode ?? (readClaudeCodeSetting("claudeProcessWrapper") ? "default" : undefined),
      ...(readClaudeCodeSetting("claudeProcessWrapper")
        ? {}
        : {
            onProcessSpawned: (pid: number) => {
              spawnedPid = pid;
              onProcessSpawned?.(pid);
              this.noteSpawnedProcess(pid);
            },
          }),
      onStartupHooksRunning: startController?.onStartupHooksRunning,
      additionalDirectories,
      allowDangerouslySkipPermissions,
      model,
      stderr: (line: string) => {
        if (line.includes("An update to our Consumer Terms and Privacy Policy")) {
          vscode.window
            .showErrorMessage(
              "An update to our Consumer Terms and Privacy Policy has taken effect on October 8, 2025. You must run claude in the terminal to review the updated terms.",
              "Resolve in Terminal",
            )
            .then((choice) => {
              if (choice === "Resolve in Terminal") void this.openClaudeInTerminal();
            });
        }
        this.output.info(`From claude: ${line}`);
      },
      systemPrompt: { type: "preset", preset: "claude_code", append: SYSTEM_PROMPT_APPENDIX, snapshot: true },
      enableFileCheckpointing: true,
      thinking,
      includePartialMessages: !vscode.env.remoteName,
      agentProgressSummaries: undefined,
      promptSuggestions: undefined,
      perTaskStopAffordance: true,
      forwardNestedSubagentToolCalls: true,
      hooks: {
        PreToolUse: [
          { matcher: "Edit|Write|MultiEdit", hooks: [(input: ClaudeHookInput) => diagnosticsTracker.captureBaseline(input)] },
          {
            matcher: "Edit|Write|Read",
            hooks: [(input: ClaudeHookInput, _output: unknown, hookContext: ClaudeHookContext) => this.saveFileIfNeeded(input, hookContext.signal)],
          },
        ],
        PostToolUse: [{ matcher: "Edit|Write|MultiEdit", hooks: [(input: ClaudeHookInput) => diagnosticsTracker.findDiagnosticsProblems(input)] }],
      },
      settingSources: ["user", "project", "local"],
      toolConfig: { askUserQuestion: { previewFormat: "markdown" } },
      extraArgs: {
        debug: null,
        "debug-to-stderr": null,
        "enable-auth-status": null,
        "no-chrome": null,
        "replay-user-messages": null,
      },
      mcpServers,
    };
    // 有意添加(非原版):激活自定义供应商时,spawn 的 --model 与 --settings 以路由模型为准——
    // 面板/设置里的 model(settings.json 或 launch 参数)会压过 ANTHROPIC_MODEL env,
    // 且 ~/.claude/settings.json 的 env 段也会覆盖子进程 env;此处仅在激活第三方路由时注入,
    // 未激活路由时零改动,保证官方 ~/.claude/settings.json 照常生效。
    const routedModel = getActiveProviderModelIdSync(this);
    if (routedModel) options.model = routedModel;
    const routedSettingsJson = getActiveProviderSettingsJsonSync(this);
    if (routedSettingsJson && options.extraArgs) {
      options.extraArgs.settings = routedSettingsJson;
    }
    noteSpawnOptions(options);
    const { pathToClaudeCodeExecutable, executableArgs, env: baseEnv } = this.getClaudeBinary();
    const pythonBesideStartCandidate = !skipPythonBesideStart && (readClaudeCodeSetting<boolean>("usePythonEnvironment") ?? true);
    options.pathToClaudeCodeExecutable = pathToClaudeCodeExecutable;
    options.executableArgs = executableArgs;

    const launchMarks: Record<string, unknown> = {};
    const launch = async (
      env: NodeJS.ProcessEnv,
      messages: unknown,
      previousTimeout: unknown = undefined,
    ): Promise<SdkQuerySession> => {
      options.env = {
        ...(this.experimentGates.tengu_optimized_puzzle !== false
          ? { CLAUDE_CODE_EMIT_USER_PROMPT_SUBMIT_HOOK_EVENTS: "1" }
          : {}),
        ...launchEnvFor(env, resumeInterruptedTurn === true),
        ...extraEnv,
      };
      const disableTelemetry = buildSubprocessEnv().DISABLE_TELEMETRY;
      if (disableTelemetry === undefined) delete options.env.DISABLE_TELEMETRY;
      else options.env.DISABLE_TELEMETRY = disableTelemetry;
      this.output.info(
        `Spawning Claude with SDK query function - cwd: ${options.cwd}, permission mode: ${options.permissionMode}, version: ${CLI_REPORTED_VERSION}, ${options.pathToClaudeCodeExecutable}, resume: ${resume}`,
      );
      if (!vscode.env.isTelemetryEnabled) {
        this.output.info(
          "VS Code's telemetry setting is off: Claude starts with DISABLE_TELEMETRY=1, so it sends no usage metrics or error reports and fetches no feature flags",
        );
      }
      if (isLaunchCancelled?.(launchMarks) === false) {
        throw Error("The launch was closed or replaced before its CLI process started");
      }
      if (abortSignal?.aborted) throw Error("The start was stopped before its CLI process started");
      const abortController = new AbortController();
      const onAbort = () => abortController.abort();
      abortSignal?.addEventListener("abort", onAbort, { once: true });
      options.abortController = abortController;
      spawnedPid = undefined;
      const started = await this.collaborators
        .sdkQueryLauncher({ options })
        .finally(() => {
          abortSignal?.removeEventListener("abort", onAbort);
        })
        .catch(async (error: unknown) => {
          const pid = spawnedPid;
          if (
            previousTimeout !== undefined ||
            resumeInterruptedTurn === true ||
            this.experimentGates.tengu_vscode_start_second_try === false ||
            errorStringProperty(error, "errorClass") !== "initialize_timeout" ||
            (errorIntProperty(error, STARTUP_HOOKS_OPEN_KEY) ?? 0) > 0 ||
            pid === undefined ||
            !(await waitForPredicate(async () => isProcessAlive(pid)))
          ) {
            throw error;
          }
          this.output.warn(
            `Claude Code did not finish starting, and its process (pid ${pid}) has exited; starting Claude Code once more. The first start's error: ${error}`,
          );
          launchMarks.startRetried = true;
          return { timedOutWith: error };
        });
      if ("timedOutWith" in started) return launch(env, messages, started.timedOutWith);
      if (previousTimeout !== undefined && startController !== undefined) {
        this.emitDirectEvent("claude_start_recovered", this.errorTelemetryFields(previousTimeout), {
          cliUnavailableEvent: true,
        });
      }
      const session = started.query(messages);
      this.trackClaudeProcess(session);
      return session;
    };

    if (!pythonBesideStartCandidate) return launch(baseEnv, onMessage);

    const pythonStartAt = performance.now();
    const pythonBeside = this.collaborators.pythonBesideStart;
    const assessment = pythonBeside
      ? pythonBeside.environmentForLaunch(baseEnv, (message) => this.output.warn(message))
      : {
          waited: Promise.resolve({ env: baseEnv as NodeJS.ProcessEnv, marks: {} as Record<string, number> }),
          skipRule: {} as Record<string, unknown>,
          worthStartingBeside: false,
        };
    Object.assign(launchMarks, assessment.skipRule);
    const resolvedEnv: Promise<NodeJS.ProcessEnv> = assessment.waited.then(({ env, marks }) => {
      Object.assign(launchMarks, marks, {
        pythonEnvMs: performance.now() - pythonStartAt,
        pythonEnvFound: env !== baseEnv,
      });
      for (const key of ["PATH", "VIRTUAL_ENV", "CONDA_PREFIX", "CONDA_DEFAULT_ENV"]) {
        if (env[key] !== baseEnv[key]) this.output.info(`Python env: ${key}=${env[key]}`);
      }
      return env;
    });
    if (
      pythonBeside === undefined ||
      startController === undefined ||
      !assessment.worthStartingBeside ||
      resumeInterruptedTurn === true ||
      this.experimentGates.tengu_vscode_python_beside_start === false
    ) {
      return launch(await resolvedEnv, onMessage);
    }
    launchMarks.pythonBesideStart = true;
    const besideStart = await pythonBeside.startAfterReady({
      baseEnv,
      lookup: resolvedEnv,
      abandoned: startController.abandoned,
      start: async (env: NodeJS.ProcessEnv, gate: () => Promise<boolean>) => {
        const session = await launch(env, gatedMessages(gate, onMessage as AsyncIterable<unknown>));
        startController.onInitialized(await session.initializationResult());
        return session;
      },
      retire: (session: SdkQuerySession) =>
        retireBesideStartedProcess(session).then(
          (retired) => {
            if (!retired) {
              this.output.warn(
                "The Claude process started before the Python extension answered is still shutting down",
              );
            }
          },
          (error) =>
            this.output.warn(
              `Could not shut down the Claude process started before the Python extension answered: ${error}`,
            ),
        ),
    });
    launchMarks.pythonAfterReadyMs = besideStart.afterReadyMs;
    launchMarks.pythonRestarted = besideStart.restarted;
    return besideStart.process;
  }

  /** 错误 → 遥测字段（原始符号: iS @52706；由注入提供） */
  private errorTelemetryFields(error: unknown): Record<string, unknown> {
    return this.collaborators.errorTelemetryFields?.(error) ?? { error_kind: "unclassified" };
  }

  workspaceFolders(): string[] {
    const folders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
    return [this.cwd, ...folders];
  }

  /** 解析 CLI 启动资产（原始符号: getClaudeBinary @136671 + resolveClaudeBinary @136683） */
  getClaudeBinary(): ClaudeBinaryResolution {
    try {
      return this.resolveClaudeBinary();
    } catch (error) {
      if (!this.spawnFailureReported) {
        this.spawnFailureReported = true;
        this.emitDirectEvent(
          "claude_spawn_failed",
          {
            ...this.errorTelemetryFields(error),
            phase: "binary_resolution",
            surface_visible: this.surfaceVisibleForTelemetry(),
          },
          { cliUnavailableEvent: true },
        );
      }
      throw error;
    }
  }

  resolveClaudeBinary(): ClaudeBinaryResolution {
    // 有意添加(非原版):spawn env 的供应商路由注入点——CLI 子进程的实际 env 由本方法逐次构建
    // (getClaudeBinary→resolveClaudeBinary,launch @1669 的 options.env 即源于此),
    // 与构造器种子 env(1070 行)分开注入。同步读 runtime 路由缓存,未配置供应商时零改动。
    const routingEnv = buildSubprocessEnv(ConversationChannel.resolveShellPath(this.output));
    // 会话键=通道实例:per-session 路由覆盖(incipit per-window 隔离语义)优先于全局。
    applyActiveProviderRoutingEnv(routingEnv, this);
    return resolveClaudeBinaryAssets(this.context, routingEnv);
  }

  getChromeMcpServerConfig(): { type: "stdio"; command: string; args: string[] } {
    const { command, args } = buildCliCommand(this.getClaudeBinary(), ["--claude-in-chrome-mcp"]);
    return { type: "stdio", command, args };
  }

  /** 远程控制自动开启提示（原始符号: showRemoteControlAutoOnDisclosure @136694） */
  showRemoteControlAutoOnDisclosure(): void {
    if (ConversationChannel.rcAutoOnDisclosureShownThisSession) return;
    if (this.experimentGates.tengu_cobalt_harbor_notice === false) return;
    const impressions = (this.context.globalState.get<number | undefined>(RC_DISCLOSURE_KEY) ?? 0) as number;
    if (impressions >= RC_DISCLOSURE_MAX_IMPRESSIONS) return;
    ConversationChannel.rcAutoOnDisclosureShownThisSession = true;
    this.context.globalState.update(RC_DISCLOSURE_KEY, impressions + 1).then(
      () => {},
      () => {},
    );
    vscode.window.showInformationMessage(
      'Keep working from anywhere: check progress or reply to this session from the mobile app, desktop app, or claude.ai. To keep sessions in this IDE only, turn off "Enable Remote Control for all sessions" in Claude settings.',
    );
  }

  /** 门控/登录态变化后的全局状态推送（原始符号: pushStateUpdate @136715） */
  async pushStateUpdate(): Promise<void> {
    if (ConversationChannel.unreadShell() !== undefined) {
      await ConversationChannel.readShellPath(this.output);
      if (this.shutDown) return;
    }
    const seeded = deriveSeededGates(
      this.context,
      this.experimentGates,
      this.seededGatesThirdParty,
      this.authManager.readsAsThirdParty(),
      () =>
        accountHashFor(
          this.cliReportedAccountEmail(),
          this.cliReportedOrganizationName(),
          vscode.env.machineId,
        ),
    );
    if (seeded !== undefined) {
      this.seededGatesThirdParty = seeded.thirdParty;
      this.experimentGates = seeded.gates;
      void this.checkAndUpdateReviewUpsellBanner();
    }
    return super.pushStateUpdate();
  }

  async logout(): Promise<unknown> {
    if (ConversationChannel.unreadShell() !== undefined) await ConversationChannel.readShellPath(this.output);
    return super.logout();
  }

  /** 门控写入 globalState（原始符号: cacheExperimentGatesFor @136727） */
  cacheExperimentGatesFor(gates: Record<string, unknown>, apiProvider: unknown, account: { email?: string | null | undefined; organization?: string | undefined } | undefined): void {
    const thirdParty = isThirdPartyApiProvider(apiProvider);
    if (!thirdParty && account === undefined) return;
    const accountHash = accountFingerprint(account?.email ?? null, account?.organization, vscode.env.machineId);
    void cacheExperimentGates(this.context, thirdParty, gates, accountHash);
  }

  /** 门控更新（原始符号: onExperimentGatesUpdated @136733） */
  async onExperimentGatesUpdated(
    gates: Record<string, unknown>,
    apiProvider: unknown,
    account: { email?: string | null | undefined; organization?: string | undefined } | undefined,
  ): Promise<void> {
    this.experimentGates = gates;
    this.seededGatesThirdParty = undefined;
    if (apiProvider !== undefined) this.cacheExperimentGatesFor(gates, apiProvider, account);
    await this.checkAndUpdateReviewUpsellBanner();
    if (gates.tengu_harbor_willow === true) {
      await this.settings
        .clearPersistedPermissionModeForAutoDefaultOnce?.()
        ?.catch((error: unknown) => this.output.error(`Failed to clear persisted permission mode: ${error}`));
    }
    await this.pushStateUpdate();
  }

  async onUsageUpdateRequested(): Promise<void> {
    await this.answerUsageUpdateRequest();
  }

  afterLogin(session: SdkQuerySession): unknown {
    return this.relayUsageWindowsFromProcess(session);
  }

  afterConfigProbe(session: SdkQuerySession, kind?: unknown): unknown {
    if (this.authManager.isThirdPartyProvider() || !this.claimInitialUsageRead?.()) return Promise.resolve();
    return this.relayUsageWindowsFromProcess(session, kind);
  }

  onLoginComplete(): void {
    super.onLoginComplete();
    this.notifyPeersLoggedIn?.(this);
  }

  onOrganizationSignIn(kind: unknown): void {
    super.onOrganizationSignIn(kind);
    this.notifyPeersOfOrganizationSignIn?.(this);
  }

  get runsGatewaySignIn(): boolean {
    return true;
  }

  /** CLI 已启动（原始符号: claudeLaunched @136761） */
  claudeLaunched(channelId: string): void {
    this.logEvent(channelId, "claude_launched", { ide: this.ideIdentity(), isFullEditor: this.isFullEditor });
    if (this.extensionMcpServer.debuggerController.getState().hasActiveSession) {
      void this.addDebuggerMcpToChannel(channelId);
    }
    void this.pushChannelStateUpdate(channelId);
  }

  editorAndExtensionForTelemetry(): { ide: { appName: string; version: string } | undefined; extensionVersion: string } {
    return { ide: this.ideIdentity(), extensionVersion: String(this.context.extension.packageJSON.version) };
  }

  private ideIdentity(): { appName: string; version: string } | undefined {
    return this.collaborators.getIdeIdentity?.();
  }

  /** 遥测设置变更（原始符号: takeUpTelemetrySetting @136767） */
  takeUpTelemetrySetting(): void {
    this.invalidateConfigCache();
    this.restartSessionsWhenIdle();
    void this.chromeMcpClient?.disconnect();
  }

  /** 直连遥测白名单（原始符号: mayRelayEvent @136772） */
  mayRelayEvent(eventName: string): boolean {
    return vscode.env.isTelemetryEnabled || eventName === "auto_default_nudge_resolved";
  }

  logEventDirect(eventName: string, data: Record<string, unknown>, occurredAt?: Date): void {
    reportDirectEvent(
      { context: this.context, authManager: this.authManager, logger: adaptLogger(this.output) as HostLogger },
      eventName,
      data,
      occurredAt,
      this.collaborators.postDirectTelemetryJson,
    );
  }

  /* -------------------------------------------------------------- */
  /* UI 命令组（原始 136787-137211）                                  */
  /* -------------------------------------------------------------- */

  /** 打开文件并定位（原始符号: openFile @136787） */
  async openFile(
    filePath: string,
    location: { searchText?: string | undefined; heading?: string | undefined; startLine?: number | undefined; endLine?: number | undefined } | undefined,
    options?: { pinned?: boolean | undefined } | undefined,
  ): Promise<void> {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const candidates =
      folders.length > 0
        ? folders.map((folder, index) => ({ name: folder.name, fsPath: index === 0 ? this.cwd : folder.uri.fsPath }))
        : [{ name: path.basename(this.cwd), fsPath: this.cwd }];
    let resolved = path.isAbsolute(filePath)
      ? filePath
      : (resolveWorkspacePath(filePath, candidates, (candidate) => fs.existsSync(candidate)) ?? path.join(this.cwd, filePath));
    if (!fs.existsSync(resolved) && path.isAbsolute(filePath)) {
      // 形如 /org/repo/... 的仓库内路径 → 去掉前两级再试
      const repoMatch = filePath.match(/^\/[^/]+\/[^/]+\/(.+)$/);
      if (repoMatch) {
        const tail = repoMatch[1];
        const withinCwd = path.join(this.cwd, tail);
        if (fs.existsSync(withinCwd)) resolved = withinCwd;
      }
    }
    if (!fs.existsSync(resolved) && !path.isAbsolute(filePath)) {
      const fallback = await this.collaborators.atMentionSearch?.findFilesFallback(filePath, true);
      if (fallback && fallback.length > 0) {
        resolved =
          resolveWorkspacePath(fallback[0].path, candidates, (candidate) => fs.existsSync(candidate)) ??
          path.join(this.cwd, fallback[0].path);
      }
    }
    const uri = vscode.Uri.file(resolved);
    let statOk = true;
    try {
      if (fs.statSync(resolved).isDirectory()) {
        void vscode.commands.executeCommand("revealInExplorer", uri);
        return;
      }
    } catch {
      statOk = false;
    }
    let panelColumn: vscode.ViewColumn | number | undefined;
    try {
      panelColumn = this.panelTab?.viewColumn;
    } catch {
      // [还原省略] viewColumn 读取失败按 undefined 处理
    }
    const chosen =
      typeof panelColumn === "number"
        ? chooseViewColumn(
            vscode.window.tabGroups.all.map((group) => {
              const frontTab = group.activeTab;
              return {
                viewColumn: group.viewColumn,
                frontTab:
                  frontTab === undefined
                    ? ("none" as const)
                    : isClaudeTab(frontTab)
                      ? ("claude" as const)
                      : frontTab.input instanceof vscode.TabInputWebview
                        ? ("webview" as const)
                        : frontTab.input instanceof vscode.TabInputTerminal
                          ? ("terminal" as const)
                          : ("editor" as const),
                showsFile: frontTab?.input instanceof vscode.TabInputText && frontTab.input.uri.toString() === uri.toString(),
                onlyClaudeTabs: group.tabs.every(isClaudeTab),
              };
            }),
            panelColumn as vscode.ViewColumn,
            this.collaborators.atMentionSearch?.getPreferredPanelViewColumn(),
          )
        : undefined;
    const viewColumn = chosen === "beside" ? vscode.ViewColumn.Beside : chosen;
    const showOptions: vscode.TextDocumentShowOptions = {
      ...(viewColumn !== undefined && { viewColumn: viewColumn as vscode.ViewColumn }),
      ...(options?.pinned && { preview: false }),
    };
    vscode.window.showTextDocument(uri, showOptions).then(
      (editor) => {
        if (location?.searchText) {
          const document = editor.document;
          const index = document.getText().indexOf(location.searchText);
          if (index !== -1) {
            const start = document.positionAt(index);
            const end = document.positionAt(index + location.searchText.length);
            const range = new vscode.Range(start, end);
            editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
            editor.selection = new vscode.Selection(start, end);
          }
        } else if (location?.heading) {
          const line = this.collaborators.atMentionSearch?.findMarkdownHeadingLine(editor.document.getText(), location.heading);
          if (line !== undefined) {
            const position = new vscode.Position(line - 1, 0);
            const range = new vscode.Range(position, position);
            editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
            editor.selection = new vscode.Selection(position, position);
          }
        } else if (location) {
          const range = new vscode.Range(
            new vscode.Position((location.startLine || 1) - 1, 0),
            new vscode.Position((location.endLine || location.startLine || 1) - 1, 0),
          );
          editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
          editor.selection = new vscode.Selection(range.start, range.end);
        }
      },
      () => {
        if (!statOk) {
          this.warnCouldNotOpen(resolved);
          return;
        }
        vscode.commands.executeCommand("vscode.open", uri, showOptions).then(
          () => {},
          () => this.warnCouldNotOpen(resolved),
        );
      },
    );
  }

  warnCouldNotOpen(filePath: string): void {
    this.output.warn(`Could not open ${filePath}`);
    void vscode.window.showWarningMessage("Couldn't open that file. Its path is in the Claude Code output logs.");
  }

  /** 打开 MCP 配置文件（原始符号: openConfigFile @136913；目标路径 cD @50493） */
  openConfigFile(scope: string): void {
    let target: string;
    const stub = `{
  "mcpServers": {}
}
`;
    const userConfig = claudeJsonPath(buildSubprocessEnv());
    switch (scope) {
      case "mcp-local":
      case "mcp-user":
        target = userConfig;
        break;
      case "mcp-project":
        target = path.join(this.cwd, ".mcp.json");
        break;
      default:
        target = userConfig;
        break;
    }
    try {
      fs.writeFileSync(target, stub, { encoding: "utf-8", flag: "wx" });
    } catch (error) {
      if ((error as { code?: string }).code !== "EEXIST") throw error;
    }
    const uri = vscode.Uri.file(target);
    vscode.workspace.openTextDocument(uri).then(
      (document) => {
        void vscode.window.showTextDocument(document, { preview: false });
      },
      (error) => {
        this.output.error(`Failed to open config file ${target}: ${error}`);
      },
    );
  }

  /** 只读/可编辑内容预览（原始符号: openContent @136948） */
  async openContent(content: string, title: string | undefined, editable: boolean, viewColumn: unknown): Promise<{ type: "open_content_response"; updatedContent: string | undefined }> {
    return {
      type: "open_content_response",
      updatedContent: await this.collaborators.openContentView(
        this.output,
        this.readOnlyTempFileProvider,
        this.rightTempFileProvider,
        content,
        title,
        editable,
        viewColumn,
      ),
    };
  }

  revealPlanPreview(channelId: string): boolean {
    const panel = this.planPreviewPanelByChannel.get(channelId);
    if (!panel) return false;
    panel.reveal();
    return true;
  }

  /** Markdown 预览（原始符号: openMarkdownPreview @136960） */
  async openMarkdownPreview(channelId: string, content: string, title: string | undefined, commentsEnabled: boolean | undefined): Promise<{ type: "open_markdown_preview_response" }> {
    if (this.planPreviewsDetached) return { type: "open_markdown_preview_response" };
    const existing = this.planPreviewPanelByChannel.get(channelId);
    if (existing) {
      if (title) existing.setTitle(title);
      existing.updateContent(content);
      existing.setCommentsEnabled(!!commentsEnabled);
      this.planCommentsByChannel.set(channelId, []);
      return { type: "open_markdown_preview_response" };
    }
    this.planCommentsByChannel.set(channelId, []);
    const panel = this.collaborators.planPreviewPanelFactory(
      content,
      title || DEFAULT_PLAN_TITLE,
      commentsEnabled ?? false,
      typeof this.panelTab?.viewColumn === "number"
        ? ((this.panelTab.viewColumn as number) + 1) as vscode.ViewColumn
        : this.isFullEditor
          ? vscode.ViewColumn.Beside
          : vscode.ViewColumn.One,
      (comment: PlanComment) => {
        const comments = this.planCommentsByChannel.get(channelId) ?? [];
        comments.push(comment);
        this.planCommentsByChannel.set(channelId, comments);
        this.send({ type: "plan_comment", channelId, comment });
      },
      (comment: PlanComment) => {
        const ref = this.collaborators.parsePlanCommentFileRef(comment);
        if (ref) void this.openFile(ref.filePath, ref.location as Parameters<typeof this.openFile>[1]);
      },
    );
    this.planPreviewPanelByChannel.set(channelId, panel);
    panel.onDidDispose(() => {
      this.planPreviewPanelByChannel.delete(channelId);
    });
    return { type: "open_markdown_preview_response" };
  }

  /** 删除 Plan 注释（原始符号: removePlanComment @137006） */
  async removePlanComment(channelId: string, commentId: string): Promise<{ type: "remove_plan_comment_response" }> {
    const comments = this.planCommentsByChannel.get(channelId) ?? [];
    this.planCommentsByChannel.set(
      channelId,
      comments.filter((comment) => comment.id !== commentId),
    );
    this.planPreviewPanelByChannel.get(channelId)?.removeComment(commentId);
    return { type: "remove_plan_comment_response" };
  }

  async closePlanPreview(channelId: string): Promise<{ type: "close_plan_preview_response" }> {
    const panel = this.planPreviewPanelByChannel.get(channelId);
    if (panel) {
      panel.dispose();
      this.planPreviewPanelByChannel.delete(channelId);
    }
    return { type: "close_plan_preview_response" };
  }

  /** 双栏 diff（原始符号: openDiff @137019） */
  async openDiff(
    executeCommandId: string,
    oldContent: string,
    newContent: string,
    filePath: string | undefined,
    viewColumn: unknown,
    frontmost: unknown,
    pinned: unknown,
  ): Promise<{ type: "open_diff_response"; newEdits: unknown }> {
    return {
      type: "open_diff_response",
      newEdits: await this.collaborators.openDiffView(
        this.output,
        this.leftTempFileProvider,
        this.rightTempFileProvider,
        executeCommandId,
        oldContent,
        newContent,
        filePath,
        this.acceptOrRejectDiffs,
        viewColumn,
        ConversationChannel.diffPanelRegistry,
        frontmost,
        pinned,
      ),
    };
  }

  /** 接受 diff（原始符号: acceptDiff @137029） */
  async acceptDiff(executeCommandId: string, filePath: string, key: string): Promise<boolean> {
    if (typeof executeCommandId !== "string" || typeof filePath !== "string" || typeof key !== "string") return false;
    let uri: string;
    try {
      uri = this.rightTempFileProvider.uriFor(filePath).toString();
    } catch {
      return false;
    }
    const accepted = ConversationChannel.diffPanelRegistry.accept(executeCommandId, uri, key);
    this.output.info("accept_diff from panel", executeCommandId, filePath, "found:", accepted);
    return accepted;
  }

  /** 打开外链（原始符号: openURL @137043；远程场景走 $BROWSER） */
  async openURL(url: string): Promise<boolean> {
    if (vscode.env.remoteName) {
      const browser = process.env.BROWSER ?? (await ConversationChannel.resolveShellBrowser(this.output));
      if (browser) {
        let protocol: string | undefined;
        try {
          protocol = new URL(url).protocol;
        } catch {
          // 非法 URL 直接落到下面的 openExternal（与 openExternalTarget 的容错一致），不在此抛出
          protocol = undefined;
        }
        if (protocol === "http:" || protocol === "https:") {
          const opened = execFileAsync(browser, [url], { windowsHide: false }).catch((error: unknown) => ({
            exitCode: 1,
            stdout: "",
            stderr: String(error),
          }));
          const settled = await Promise.race([
            opened,
            new Promise<undefined>((resolve) => {
              setTimeout(() => resolve(undefined), BROWSER_RACE_MS);
            }),
          ]);
          if (settled === undefined || settled.exitCode === 0) return true;
          this.output.warn(`$BROWSER exited ${settled.exitCode}, falling back to openExternal: ${settled.stderr}`);
        }
      }
    }
    return vscode.env.openExternal(ConversationChannel.openExternalTarget(url));
  }

  /** openExternal 目标（原始符号: openExternalTarget @137068；非 http(s) 走 Uri.parse） */
  static openExternalTarget(url: string): vscode.Uri {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return vscode.Uri.parse(url);
    }
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? vscode.Uri.parse(parsed.href) : vscode.Uri.parse(url);
  }

  async openClaudeInTerminal(cwd?: string, args?: string[], options?: unknown): Promise<void> {
    await vscode.commands.executeCommand("claude-vscode.terminal.open", cwd, args, options);
  }

  /** 打开终端（原始符号: openTerminal @137083；shell integration 3s 兜底） */
  async openTerminal(command: string, args: string[] = [], cwd: string | undefined, location: string | undefined, _extra?: unknown): Promise<void> {
    const env = { ...process.env };
    const name = "Gode Code";
    const terminalLocation: { viewColumn: vscode.ViewColumn } | undefined =
      location === "beside" || location === undefined
        ? { viewColumn: vscode.ViewColumn.Beside }
        : location === "window"
          ? { viewColumn: vscode.ViewColumn.One }
          : undefined;
    const terminal = vscode.window.createTerminal({
      name,
      iconPath: vscode.Uri.file(path.join(this.context.extensionPath, "resources", "gode-code-logo.svg")),
      cwd: cwd || this.cwd,
      location: terminalLocation,
      isTransient: true,
      env,
      strictEnv: true,
    });
    const commandLine = [command, ...args];
    terminal.show();
    let shellIntegrationListener: vscode.Disposable | undefined;
    let executionListener: vscode.Disposable | undefined;
    let executionTimer: ReturnType<typeof setTimeout> | undefined;
    await new Promise<void>((resolve) => {
      let resolved = false;
      shellIntegrationListener = vscode.window.onDidChangeTerminalShellIntegration((event) => {
        if (event.terminal === terminal && !resolved) {
          resolved = true;
          executionListener = vscode.window.onDidStartTerminalShellExecution((startEvent) => {
            if (startEvent.terminal === terminal) {
              clearTimeout(executionTimer);
              resolve();
            }
          });
          // integration 就绪但执行迟迟不开始(终端随即被关——isTransient 终端易被快速关闭、
          // 或 integration 通道故障)时,resolve 的唯一来源永不到来,而下方 3s 兜底的
          // `!resolved` 判据此刻已假 → promise 永挂:open_terminal 永不应答、webview 侧
          // 工具调用无限等待,且两个监听器泄漏(finally 不执行)。这里补一道执行超时。
          executionTimer = setTimeout(() => {
            this.output.warn("Terminal shell integration ready but execution never started; settling open_terminal");
            resolve();
          }, TERMINAL_SHELL_INTEGRATION_TIMEOUT_MS);
          event.shellIntegration.executeCommand(shellQuoteCommand(commandLine));
        }
      });
      setTimeout(() => {
        if (!terminal.shellIntegration && !resolved) {
          resolved = true;
          terminal.sendText(shellQuoteCommand(commandLine));
          resolve();
        }
      }, TERMINAL_SHELL_INTEGRATION_TIMEOUT_MS);
    }).finally(() => {
      clearTimeout(executionTimer);
      shellIntegrationListener?.dispose();
      executionListener?.dispose();
    });
    if (location === "window") {
      await vscode.commands.executeCommand("workbench.action.moveEditorToNewWindow");
    }
  }

  async showClaudeTerminalSetting(): Promise<void> {
    await vscode.commands.executeCommand("workbench.action.focusFirstEditorGroup");
    await vscode.commands.executeCommand("workbench.action.openSettings", "claudeCode.useTerminal");
  }

  async dismissTerminalBanner(): Promise<void> {
    this.showTerminalBanner = false;
    await this.context.globalState.update(SHOW_TERMINAL_BANNER_KEY, false);
  }

  async dismissReviewUpsellBanner(metadata: unknown): Promise<void> {
    this.context.globalState.update(REVIEW_UPSELL_DISMISSED_KEY, metadata);
    this.showReviewUpsellBanner = false;
    await this.pushStateUpdate();
  }

  async dismissOnboarding(_arg: unknown): Promise<void> {
    await this.settings.setHideOnboarding(true);
    await this.pushStateUpdate();
  }

  getIsOnboardingDismissed(): boolean | undefined {
    return this.settings.getHideOnboarding();
  }

  /** 评审追加销售横幅（原始符号: checkAndUpdateReviewUpsellBanner @137130） */
  async checkAndUpdateReviewUpsellBanner(): Promise<void> {
    try {
      if (this.showReviewUpsellBanner !== undefined || this.experimentGates.tengu_vscode_review_upsell !== true) return;
      if (this.context.globalState.get(REVIEW_UPSELL_DISMISSED_KEY) !== undefined) {
        this.showReviewUpsellBanner = false;
        await this.pushStateUpdate();
        return;
      }
      const lastShown = this.context.globalState.get<number | undefined>(REVIEW_UPSELL_LAST_SHOWN_KEY);
      if (reviewUpsellShownRecently(lastShown)) {
        this.showReviewUpsellBanner = false;
        await this.pushStateUpdate();
        return;
      }
      const stats = this.collaborators.getReviewUpsellStats?.();
      const qualifies = stats !== undefined && reviewUpsellStatsQualify(stats);
      if (qualifies && this.showReviewUpsellBanner !== true) {
        this.showReviewUpsellBanner = qualifies;
        if (qualifies) this.context.globalState.update(REVIEW_UPSELL_LAST_SHOWN_KEY, Date.now());
        await this.pushStateUpdate();
      }
    } catch (error) {
      this.output.warn(`Failed to check review upsell banner: ${error}`);
    }
  }

  async openFolderPicker(): Promise<boolean> {
    return (await vscode.commands.executeCommand("vscode.openFolder")) !== undefined || true;
  }

  async openFolderInNewWindow(folderPath: string): Promise<void> {
    await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(folderPath), { forceNewWindow: true });
  }

  /** 创建 worktree（原始符号: createWorktree @137183） */
  async createWorktree(name: string): Promise<void> {
    const worktree = this.collaborators.worktreeService;
    if (!worktree) throw Error("Not inside a git repository");
    worktree.validateName(name);
    const repository = await worktree.resolveRepository(this.cwd);
    if (!repository) throw Error("Not inside a git repository");
    await worktree.createWorktree(this.context, repository, name, () =>
      resolveClaudeBinaryAssets(this.context, buildSubprocessEnv()), this.output,
    );
  }

  async openConfig(section?: string): Promise<void> {
    await vscode.commands.executeCommand("workbench.action.focusFirstEditorGroup");
    await vscode.commands.executeCommand("workbench.action.openSettings", section || "claudeCode");
  }

  async openHelp(): Promise<void> {
    const uri = vscode.Uri.parse("https://code.claude.com/docs/en/vs-code");
    await vscode.env.openExternal(uri);
  }

  /** 导出文档（原始符号: openExportDocument @137200） */
  async openExportDocument(content: string, fileName: string, directory: string): Promise<void> {
    const target = path.resolve(directory, fileName);
    const untitledPaths = new Set(
      vscode.workspace.textDocuments.filter((document) => document.uri.scheme === "untitled").map((document) => document.uri.path),
    );
    const exists = async (candidate: string): Promise<boolean> =>
      untitledPaths.has(candidate) ||
      (await fs.promises.lstat(candidate).then(
        () => true,
        () => false,
      ));
    const { name, ext } = path.parse(fileName);
    let finalPath = target;
    for (let index = 2; await exists(finalPath); index++) {
      finalPath = path.resolve(directory, `${name} (${index})${ext}`);
    }
    const document = await vscode.workspace.openTextDocument(vscode.Uri.from({ scheme: "untitled", path: finalPath }));
    const edit = new vscode.WorkspaceEdit();
    edit.insert(document.uri, new vscode.Position(0, 0), content);
    await vscode.workspace.applyEdit(edit);
    await vscode.window.showTextDocument(document, { preview: false });
    void vscode.commands.executeCommand("workbench.action.files.saveAs");
  }

  async signOut(): Promise<void> {
    try {
      await vscode.commands.executeCommand("claude-vscode.logout");
    } catch (error) {
      void vscode.window.showErrorMessage(`Failed to sign out: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** 打开文件夹（原始符号: openFolder @137229；远程场景透传基类） */
  async openFolder(folderPath: string): Promise<void> {
    if (vscode.env.remoteName) {
      await super.openFolder(folderPath);
      return;
    }
    await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(folderPath));
  }

  /** 保存已打开的记忆文件（原始符号: saveOpenedMemoryFiles @137237） */
  async saveOpenedMemoryFiles(memoryPaths: string[], otherPaths: string[]): Promise<void> {
    const needsSave = (paths: string[], document: vscode.TextDocument): boolean =>
      document.isDirty && document.uri.scheme === "file" && paths.some((target) => isSameFsPath(document.uri.fsPath, target));
    const unsaved: string[] = [];
    for (const document of vscode.workspace.textDocuments) {
      if (needsSave(memoryPaths, document)) {
        if (!(await document.save())) throw Error(`${document.uri.fsPath} could not be saved`);
      } else if (needsSave(otherPaths, document)) {
        unsaved.push(document.uri.fsPath);
      }
    }
    if (unsaved.length > 0) {
      throw Error(`${unsaved.join(", ")} changed on disk after it was opened and was not saved`);
    }
  }

  async openOutputPanel(): Promise<void> {
    this.output.show();
  }

  /** 打开文件 diff 汇总（原始符号: openFileDiffs @137251） */
  async openFileDiffs(request: { title?: string | undefined; diffs: Record<string, { oldContent: string | null; newContent: string | null }> }): Promise<void> {
    const changes: [vscode.Uri, vscode.Uri | undefined, vscode.Uri | undefined][] = [];
    for (const [filePath, diff] of Object.entries(request.diffs)) {
      if (diff.oldContent === diff.newContent) continue;
      const absolute = path.isAbsolute(filePath) ? filePath : path.join(this.cwd, filePath);
      const oldUri = diff.oldContent !== null ? this.leftTempFileProvider.createFile(absolute, diff.oldContent).uri : undefined;
      let newUri: vscode.Uri | undefined;
      if (diff.newContent !== null) {
        let onDisk: string | undefined;
        try {
          onDisk = fs.readFileSync(absolute, "utf8");
        } catch {
          // 读取失败按“磁盘内容未知”处理
        }
        if (onDisk === diff.newContent) newUri = vscode.Uri.file(absolute);
        else newUri = this.readOnlyTempFileProvider.createFile(absolute, diff.newContent).uri;
      }
      const titleUri = vscode.Uri.file(absolute);
      changes.push([titleUri, oldUri, newUri]);
    }
    if (changes.length > 0) {
      const title = request.title ?? "Review changes";
      await vscode.commands.executeCommand("vscode.changes", title, changes);
    }
  }

  /* -------------------------------------------------------------- */
  /* 语音转写（原始 137282-137550）                                   */
  /* -------------------------------------------------------------- */

  isSpeechToTextEnabled(): boolean {
    if (vscode.env.remoteName) return false;
    if (!this.claudeAiFeatureGate({ hostBearer: true })) return false;
    return hasAudioCapture(this.collaborators.audioCaptureLoader);
  }

  isSpeechToTextMicDenied(): boolean {
    return this.isSpeechToTextEnabled() && isMicDenied(this.collaborators.audioCaptureLoader);
  }

  /** 语音语言（原始符号: getLanguageSetting @137294；accessibility.voice 回退） */
  getLanguageSetting(): string | undefined {
    const setting = super.getLanguageSetting();
    if (setting) return setting;
    const voiceLanguage = vscode.workspace.getConfiguration("accessibility.voice").get<string | undefined>("speechLanguage");
    if (voiceLanguage && !isFallbackSpeechLanguage(voiceLanguage)) return voiceLanguage;
    return undefined;
  }

  /** 开始语音转写（原始符号: handleStartSpeechToText @137303） */
  async handleStartSpeechToText(channelId: string): Promise<void> {
    this.output.info(`Starting speech-to-text on channel: ${channelId}`);
    if (this.speechToTextChannels.has(channelId)) {
      // 这是通知式分派(cliBridgeManager 不 await),抛错只会变成一条泛化错误日志。
      // 记录被显式忽略:清理发生在转写迭代器 finally(socket 关闭,最多 3s),此窗口内的
      // 重复 start 若强行覆盖,旧记录的收尾会 delete 同一个 channelId 把**新**记录一并删掉。
      this.output.warn(`Speech-to-text already starting on channel: ${channelId}; ignoring duplicate start`);
      return;
    }
    const controller = new AbortController();
    this.speechToTextChannels.set(channelId, { abort: () => controller.abort() });
    const firstChannel = this.channels.keys().next().value;
    const startedAt = Date.now();
    if (firstChannel) this.logEvent(firstChannel, "voice_recording_started", {});
    const logFor = (event: string, data: Record<string, unknown>) => {
      if (firstChannel) this.logEvent(firstChannel, event, data);
    };
    try {
      const { iterator, abort, getResult } = await this.createSpeechToTextStream(channelId, controller.signal);
      this.speechToTextChannels.set(channelId, { abort });
      if (controller.signal.aborted) abort("user");
      void (async () => {
        let lastText = "";
        let failure: string | undefined;
        try {
          for await (const text of iterator) {
            lastText = text;
            this.send({ type: "speech_to_text_message", channelId, text, done: false });
          }
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error);
          this.output.error(`Error from speech-to-text (on channel ${channelId}): ${error}`);
        } finally {
          const { stopReason, error, retried, captureBackend, hadAudioSignal } = getResult();
          const durationMs = Date.now() - startedAt;
          let reportedError = failure ?? error;
          if (
            !reportedError &&
            lastText.length === 0 &&
            durationMs > 2000 &&
            !hadAudioSignal
          ) {
            reportedError =
              "No audio detected from microphone. Check that the correct input device is selected and that VS Code has microphone access.";
          }
          const silenceStop =
            !reportedError && (stopReason === "silence" || stopReason === "max_duration") ? stopReason : undefined;
          this.closeSpeechToTextChannel(channelId, true, reportedError, undefined, silenceStop);
          if (reportedError) logFor("voice_recording_error", { reason: reportedError });
          logFor("voice_recording_completed", {
            transcriptChars: lastText.length,
            recordingDurationMs: durationMs,
            stopReason: reportedError ? "error" : (stopReason ?? "unknown"),
            error: reportedError,
            retried,
            captureBackend,
            hadAudioSignal,
          });
        }
      })();
    } catch (error) {
      if (controller.signal.aborted) {
        this.closeSpeechToTextChannel(channelId, true);
        logFor("voice_recording_completed", {
          transcriptChars: 0,
          recordingDurationMs: Date.now() - startedAt,
          stopReason: "user",
        });
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      const errorKind = error instanceof NotSignedInError ? "not_signed_in" : undefined;
      this.closeSpeechToTextChannel(channelId, true, message, errorKind);
      this.output.error(`Error starting speech-to-text (on channel ${channelId}): ${error}`);
      logFor("voice_recording_error", { reason: message });
      logFor("voice_recording_completed", {
        transcriptChars: 0,
        recordingDurationMs: Date.now() - startedAt,
        stopReason: "error",
        error: message,
      });
    }
  }

  isSessionLiveInOtherSurface(sessionId: string): boolean {
    return this.siblingSurfaceHoldsSession(sessionId);
  }

  /** 中断回合重跑策略（原始符号: mayResumeInterruptedTurn @137437） */
  async mayResumeInterruptedTurn(sessionId: string, sessionCwd: string | undefined): Promise<{ kind: "left"; newestMessageAt: number | undefined } | { kind: "rerun" } | undefined> {
    return evaluateInterruptedTurn({
      enabled: readClaudeCodeSetting<boolean>("continueAfterReload") !== false,
      rerunsBegun: this.context.globalState.get<number | undefined>(rerunKey(sessionId)) ?? 0,
      newestMessageAt: () => {
        const read = this.collaborators.readNewestMessageTime;
        return read
          ? read(this.cwd, sessionId, path.resolve(this.cwd, sessionCwd ?? this.cwd))
          : Promise.resolve(undefined);
      },
      heldByAnother: () =>
        isHeldByAny(
          sessionId,
          async (key) => (await this.closedProcessStillRuns(key)) || (await this.closedSurfaceMayHold?.(key)) === true,
          this.sessionHeldElsewhere,
        ),
      waitForRelease: waitForPredicate,
      now: Date.now,
    });
  }

  onInterruptedTurnRerunRequested(sessionId: string): void {
    const key = rerunKey(sessionId);
    const reruns = this.context.globalState.get<number | undefined>(key) ?? 0;
    this.context.globalState.update(key, reruns + 1);
  }

  onSessionTurnCompleted(sessionId: string): void {
    const key = rerunKey(sessionId);
    if (this.context.globalState.get(key) !== undefined) this.context.globalState.update(key, undefined);
  }

  seesOtherProcesses(): boolean {
    return true;
  }

  /** 等待其它 surface/进程释放（原始符号: waitForOtherProcessesToRelease @137466） */
  async waitForOtherProcessesToRelease(sessionId: string, heldTimeoutMs: number): Promise<"free" | "held" | "own-cli-busy"> {
    const isPanel = this.panelTab !== undefined;
    if (isPanel && this.siblingSurfaceHoldsSession(sessionId)) return "held";
    const verdict = await waitForOtherHolders(
      sessionId,
      async (key) => (await this.closedSurfaceMayHold?.(key)) === true,
      this.sessionHeldElsewhere,
      heldTimeoutMs,
    );
    return verdict === "free" && isPanel && this.siblingSurfaceHoldsSession(sessionId) ? "held" : verdict;
  }

  /** 清扫孤儿语音通道（原始符号: sweepClientScopedState @137477） */
  sweepClientScopedState(): void {
    for (const [channelId, record] of this.speechToTextChannels) {
      try {
        record.abort("user");
        this.output.info(`Swept orphaned speech-to-text channel: ${channelId}`);
      } catch (error) {
        this.output.error(`Failed to sweep speech-to-text channel ${channelId}: ${error}`);
      }
    }
  }

  async handleStopSpeechToText(channelId: string): Promise<void> {
    const record = this.speechToTextChannels.get(channelId);
    if (!record) {
      this.output.warn(`Speech-to-text channel not found: ${channelId}`);
      return;
    }
    try {
      record.abort("user");
      this.output.info(`Stopped speech-to-text for channel: ${channelId}`);
    } catch (error) {
      this.output.error(`Failed to stop speech-to-text: ${error}`);
    }
  }

  /** 关闭语音通道（原始符号: closeSpeechToTextChannel @137493） */
  closeSpeechToTextChannel(
    channelId: string,
    notify: boolean,
    error?: string | undefined,
    errorKind?: string | undefined,
    stopReason?: string | undefined,
  ): void {
    this.output.info(`Closing speech-to-text on channel: ${channelId}`);
    if (notify) {
      this.send({
        type: "close_channel",
        channelId,
        error,
        ...(errorKind && { errorKind }),
        ...(stopReason && { stopReason }),
      });
    }
    this.speechToTextChannels.delete(channelId);
  }

  /**
   * 建立语音转写流（原始符号: createSpeechToTextStream @137505）。
   * Bearer token 取自 authManager；keyterms = cwd 基名 + git 分支词条；
   * 证书信任面由注入的 certificateTrust 给出（原文告警文案保留）；
   * 录音端 early error（首个转写前）重试一次连接。
   */
  async createSpeechToTextStream(
    channelId: string,
    signal: AbortSignal | undefined,
  ): Promise<{
    iterator: AsyncGenerator<string>;
    abort: (reason?: string) => void;
    getResult: () => { stopReason: string | undefined; error: string | undefined; retried: boolean; captureBackend: string | undefined; hadAudioSignal: boolean };
  }> {
    const authHeaders = await this.authManager.getAuthHeaders();
    if (!authHeaders?.Authorization) throw new NotSignedInError();
    const bearerToken = authHeaders.Authorization.replace("Bearer ", "");
    await awaitMicPermission(this.collaborators.audioCaptureLoader, signal);
    if (signal?.aborted) throw Error("Speech-to-text cancelled before recording started");

    let finished = false;
    let stopReason: string | undefined;
    let streamError: string | undefined;
    let closePromise: Promise<void> | null = null;
    const pendingTranscripts: string[] = [];
    let notifyDrained: (() => void) | null = null;
    const pushTranscript = (text: string) => {
      pendingTranscripts.push(text);
      if (notifyDrained) {
        notifyDrained();
        notifyDrained = null;
      }
    };

    // keyterms：cwd 基名（2..50）+ git 分支词条（camelCase 拆分，2..20）
    const keyterms = new Set<string>();
    const baseName = path.basename(this.cwd);
    if (baseName.length > 2 && baseName.length <= 50) keyterms.add(baseName);
    const branch = await execGitWithRetry(() =>
      execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
        cwd: this.cwd,
        timeout: GIT_TIMEOUT_MS,
      }),
    );
    if (branch !== null && branch.exitCode === 0) {
      const branchName = branch.stdout.trim();
      if (branchName && branchName !== "HEAD") {
        for (const token of branchName.replace(/([a-z])([A-Z])/g, "$1 $2").split(/[-_./\s]+/)) {
          const trimmed = token.trim();
          if (trimmed.length > 2 && trimmed.length <= 20) keyterms.add(trimmed);
        }
      }
    }

    const transcriptState: TranscriptState = { committed: "" };
    let lastTranscriptAt = Date.now();
    let receivedAnyTranscript = false;
    const RETRY_DELAY_MS = 250;
    const MAX_BUFFERED_FRAMES_BYTES = 160000;

    const certStoreResolved = this.collaborators.certificateTrust.resolveSetting(
      process.env.CLAUDE_CODE_CERT_STORE,
      await this.userSettingsEnvironmentValue("CLAUDE_CODE_CERT_STORE"),
    );
    const caFileResolved = this.collaborators.certificateTrust.resolveSetting(
      process.env.NODE_EXTRA_CA_CERTS,
      await this.userSettingsEnvironmentValue("NODE_EXTRA_CA_CERTS"),
    );
    const settingsPath = path.join(configHome(), "settings.json");
    const certStoreSourceLabel =
      certStoreResolved?.source === "environment" ? "the environment VS Code was started with" : settingsPath;
    const caFileSourceLabel =
      caFileResolved?.source === "environment" ? "the environment VS Code was started with" : settingsPath;
    const report = await this.collaborators.certificateTrust.inspect({
      certStore: certStoreResolved,
      caFile: caFileResolved,
    });
    const expiredCount = report.expiredSystemCertificates;
    const storeLeftOutNotices: string[] = [];
    if (certStoreResolved) storeLeftOutNotices.push(`CLAUDE_CODE_CERT_STORE from ${certStoreSourceLabel}`);
    if (report.systemStoreLeftOut === "cannot list") {
      storeLeftOutNotices.push("the operating system's store is left out because this VS Code's Node.js cannot list it");
    } else if (report.systemStoreLeftOut === "nothing current") {
      storeLeftOutNotices.push(
        expiredCount > 0
          ? "the operating system's store is left out because every certificate it lists has expired"
          : "the operating system's store is left out because it lists no certificates",
      );
    } else if (expiredCount > 0 && report.stores.includes("system")) {
      storeLeftOutNotices.push(
        `${String(expiredCount)} expired ${pluralize(expiredCount, "certificate")} from the operating system's store left out`,
      );
    }
    const trustDescription = report.description + (storeLeftOutNotices.length > 0 ? ` (${storeLeftOutNotices.join("; ")})` : "");
    const storeLeftOut = report.systemStoreLeftOut !== undefined && !report.file;
    const trustLogLevel = storeLeftOut ? "warn" : "info";
    const proxyHint = storeLeftOut
      ? `. If dictation fails behind a TLS-inspecting proxy, set NODE_EXTRA_CA_CERTS to the full path of the proxy's CA certificates file, ${settingsPath}, then start dictation again.`
      : "";
    if (report.file) {
      if (report.file.included) {
        this.output.info(
          `Speech-to-text: dictation trusts ${trustDescription}, plus the CA certificates file ${report.file.path} (NODE_EXTRA_CA_CERTS from ${caFileSourceLabel})`,
        );
      } else {
        const remedy =
          caFileResolved?.source === "environment"
            ? "Set NODE_EXTRA_CA_CERTS to the full path of a readable PEM certificates file and restart VS Code, or fix the file it names and start dictation again."
            : "Change NODE_EXTRA_CA_CERTS in that settings file to the full path of a readable PEM certificates file, or fix the file it names, then start dictation again.";
        this.output.warn(
          `Speech-to-text: cannot use the CA certificates file ${report.file.path} (NODE_EXTRA_CA_CERTS from ${caFileSourceLabel}): ${report.file.error}. Dictation will connect trusting only ${trustDescription} and may fail behind a TLS-inspecting proxy. ${remedy}`,
        );
      }
    } else if (certStoreResolved || storeLeftOut) {
      this.output[trustLogLevel](`Speech-to-text: dictation trusts ${trustDescription}${proxyHint}`);
    }

    if (certStoreResolved && report.unrecognized.length > 0) {
      this.output.warn(
        `Speech-to-text: CLAUDE_CODE_CERT_STORE from ${certStoreSourceLabel} names ${report.unrecognized.join(", ")}; only bundled and system are certificate stores, so the rest is ignored.`,
      );
    }

    let warnedAboutTrust = false;
    let generation = 0;
    let socket: SpeechSocketHandle;
    let finish: (reason: string) => void = () => {};
    let silenceTimer: ReturnType<typeof setInterval> | undefined;
    let maxDurationTimer: ReturnType<typeof setTimeout> | undefined;
    let bufferedFrames: Buffer[] = [];
    let bufferedFramesBytes = 0;
    let retriedOnce = false;
    const audioCaptureLoader = this.collaborators.audioCaptureLoader;
    const output = this.output;
    const channels = this.channels;

    const openSocketGeneration = (): SpeechSocketHandle => {
      const myGeneration = ++generation;
      return connectSpeechSocket(
        bearerToken,
        {
          onOpen: () => {
            if (myGeneration !== generation || finished) return;
            for (const frame of bufferedFrames) socket.sendAudio(frame);
          },
          onTranscript: (text: string, final: boolean) => {
            if (myGeneration !== generation) return;
            if (text) {
              lastTranscriptAt = Date.now();
              if (!receivedAnyTranscript) {
                receivedAnyTranscript = true;
                bufferedFrames.length = 0;
                bufferedFramesBytes = 0;
              }
            }
            pushTranscript(mergeTranscript(transcriptState, text, final));
          },
          onError: (message: string, meta?: { fatal?: boolean; code?: string | undefined }) => {
            if (myGeneration !== generation) return;
            this.output.error(`Speech-to-text error: ${message}`);
            const trustHint =
              meta === undefined
                ? undefined
                : this.collaborators.certificateTrust.tlsDiagnosticHint({
                    code: meta.code,
                    file: report.file,
                    fileNamedIn: caFileSourceLabel,
                    settingsPath,
                  });
            if (trustHint !== undefined && !warnedAboutTrust) {
              warnedAboutTrust = true;
              output.warn(trustHint);
            }
            if (finished) return;
            if (!meta?.fatal && !receivedAnyTranscript && !retriedOnce) {
              retriedOnce = true;
              output.info("Speech-to-text: early error before first transcript, retrying once");
              const firstChannel = channels.keys().next().value;
              if (firstChannel) this.logEvent(firstChannel, "voice_recording_retry", { reason: message });
              lastTranscriptAt = Date.now();
              generation++;
              socket.close();
              setTimeout(() => {
                if (!finished) socket = openSocketGeneration();
              }, RETRY_DELAY_MS);
              return;
            }
            streamError = message;
            finish("error");
          },
        },
        {
          language: speechLanguageCode(this.getLanguageSetting(), this.collaborators.speechLanguageResolver),
          extraKeyterms: [...keyterms],
          typedInterims: this.experimentGates.tengu_brick_follow === true,
          ca: report.certificates,
        },
        this.collaborators.speechWebSocketFactory,
      );
    };
    socket = openSocketGeneration();

    const LEVEL_INTERVAL_MS = 50;
    let lastLevelAt = 0;
    const sendLevel = (level: number) => {
      this.send({ type: "speech_audio_level", channelId, level });
    };

    finish = (reason: string) => {
      if (finished) return;
      finished = true;
      stopReason = stopReason ?? reason;
      if (silenceTimer) {
        clearInterval(silenceTimer);
        silenceTimer = undefined;
      }
      if (maxDurationTimer) {
        clearTimeout(maxDurationTimer);
        maxDurationTimer = undefined;
      }
      sendLevel(0);
      stopAudioCapture(audioCaptureLoader);
      closePromise = socket.close();
      closePromise.finally(() => {
        if (notifyDrained) {
          notifyDrained();
          notifyDrained = null;
        }
      });
    };

    silenceTimer = setInterval(() => {
      if (Date.now() - lastTranscriptAt > SILENCE_TIMEOUT_MS) {
        this.output.info(`Speech-to-text: auto-stopping after ${SILENCE_TIMEOUT_MS}ms without a transcript`);
        finish("silence");
      }
    }, 1000);
    maxDurationTimer = setTimeout(() => {
      this.output.info("Speech-to-text: auto-stopping at max duration");
      finish("max_duration");
    }, MAX_DURATION_MS);

    let captureBackend: string | undefined;
    let hadAudioSignal = false;
    try {
      captureBackend = startAudioCapture((chunk: Buffer) => {
        if (finished) return;
        if (!hadAudioSignal && hasAudioSignal(chunk)) hadAudioSignal = true;
        if (!receivedAnyTranscript && bufferedFramesBytes < MAX_BUFFERED_FRAMES_BYTES) {
          bufferedFrames.push(chunk);
          bufferedFramesBytes += chunk.length;
        }
        socket.sendAudio(chunk);
        const now = Date.now();
        if (now - lastLevelAt >= LEVEL_INTERVAL_MS) {
          lastLevelAt = now;
          sendLevel(pcmRmsLevel(chunk));
        }
      }, audioCaptureLoader);
    } catch (error) {
      streamError = error instanceof Error ? error.message : String(error);
      finish("error");
    }

    const transcriptIterator = async function* (): AsyncGenerator<string> {
      try {
        while (!finished) {
          if (pendingTranscripts.length > 0) {
            yield pendingTranscripts.shift()!;
          } else {
            await new Promise<void>((resolve) => {
              notifyDrained = resolve;
              setTimeout(() => {
                if (notifyDrained === resolve) {
                  notifyDrained = null;
                  resolve();
                }
              }, 100);
            });
          }
        }
        if (closePromise) await closePromise;
        while (pendingTranscripts.length > 0) yield pendingTranscripts.shift()!;
      } finally {
        if (!finished) {
          stopAudioCapture(audioCaptureLoader);
          socket.close();
        }
      }
    };

    return {
      iterator: transcriptIterator(),
      abort: (reason?: string) => finish(reason ?? "user"),
      getResult: () => ({
        stopReason,
        error: streamError,
        retried: retriedOnce,
        captureBackend,
        hadAudioSignal,
      }),
    };
  }

  /* -------------------------------------------------------------- */
  /* @-mention / 浏览器标签（原始 137550-137640）                     */
  /* -------------------------------------------------------------- */

  /** webview 资源 URI 表（原始符号: getAssetUris @137540 + vWe @109422） */
  getAssetUris(): Record<string, { light: string; dark: string }> {
    const assets: Record<string, { light: string; dark: string }> = {
      clawd: { light: "./resources/clawd.svg", dark: "./resources/clawd.svg" },
      "welcome-art": {
        light: "./resources/welcome-art-light.svg",
        dark: "./resources/welcome-art-dark.svg",
      },
      "clawd-with-grad-cap": {
        light: "./resources/ClawdWithGradCap.png",
        dark: "./resources/ClawdWithGradCap.png",
      },
      "onboarding-highlight-text": {
        light: "./resources/HighlightText.jpg",
        dark: "./resources/HighlightText.jpg",
      },
      "onboarding-accept-mode": {
        light: "./resources/AcceptMode.jpg",
        dark: "./resources/AcceptMode.jpg",
      },
      "onboarding-plan-mode": { light: "./resources/PlanMode.jpg", dark: "./resources/PlanMode.jpg" },
    };
    const toWebviewUri = (relative: string): string =>
      this.webview.asWebviewUri(vscode.Uri.file(this.context.asAbsolutePath(relative))).toString();
    for (const key of Object.keys(assets)) {
      assets[key] = { light: toWebviewUri(assets[key].light), dark: toWebviewUri(assets[key].dark) };
    }
    return assets;
  }

  async findFiles(query: string | undefined): Promise<AtMentionMatch[]> {
    const lowered = query?.toLowerCase() ?? "";
    if (lowered.startsWith("browser:")) return this.getMatchingBrowserTabs(query, false);
    if (process.env.AT_MENTION_TERMINAL === "true") {
      if (lowered.startsWith("terminal:")) return this.getMatchingTerminals(query);
    }
    const browserPrefix = "browser:";
    const terminalPrefix = "terminal:";
    const startsWithBrowser = lowered && browserPrefix.startsWith(lowered);
    const startsWithTerminal = lowered && terminalPrefix.startsWith(lowered);
    let terminals: AtMentionMatch[] = [];
    if (process.env.AT_MENTION_TERMINAL === "true") terminals = this.getMatchingTerminals(query);
    const browserTabs = await this.getMatchingBrowserTabs(query, true);
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) return [...terminals, ...browserTabs];
    const search = this.collaborators.atMentionSearch;
    let files: AtMentionMatch[];
    try {
      files = search ? await search.ripgrepSearch(query, this.cwd, this.output) : [];
    } catch (error) {
      this.output.warn(`Ripgrep search failed, falling back to VSCode findFiles: ${error}`);
      files = search ? await search.findFilesFallback(query) : [];
    }
    if (startsWithBrowser) return [...browserTabs, ...terminals, ...files];
    else if (startsWithTerminal) return [...terminals, ...browserTabs, ...files];
    return [...files, ...terminals, ...browserTabs];
  }

  getMatchingTerminals(query: string | undefined): AtMentionMatch[] {
    const lowered = query?.toLowerCase() ?? "";
    return vscode.window.terminals
      .filter((terminal) => {
        const name = terminal.name.replace(/ /g, "_");
        return !query || `terminal:${name}`.toLowerCase().includes(lowered);
      })
      .map((terminal) => {
        const name = terminal.name.replace(/ /g, "_");
        return { path: `terminal:${name}`, name: `terminal:${name}`, type: "terminal" };
      });
  }

  refreshBrowserTabsCache(): void {
    if (!this.chromeMcpClient) {
      this.chromeMcpClient = this.collaborators.chromeMcpClientFactory(this.output, () => this.getClaudeBinary());
    }
    this.chromeMcpClient
      .getBrowserTabs()
      .then(
        (tabs) => {
          this.browserTabsCache = { tabs, timestamp: Date.now() };
        },
        (error) => {
          this.output.warn(`Failed to refresh browser tabs cache: ${error}`);
        },
      );
  }

  filterBrowserTabs(tabs: BrowserTabInfoAlias[], query: string | undefined): AtMentionMatch[] {
    const lowered = query?.toLowerCase() ?? "";
    return tabs
      .filter((tab) => {
        if (!query) return true;
        return `browser:${tab.title}`.toLowerCase().includes(lowered) || tab.url.toLowerCase().includes(lowered);
      })
      .map((tab) => {
        const name = tab.title.replace(/ /g, "_");
        return {
          path:
            tab.tabGroupId === "" && tab.tabId === 0
              ? "browser:new_tab"
              : `browser:${tab.tabGroupId}:${tab.tabId}:${tab.url}`,
          name: `browser:${name}`,
          type: "browser",
        };
      });
  }

  async getMatchingBrowserTabs(query: string | undefined, useCache: boolean = false): Promise<AtMentionMatch[]> {
    try {
      if (useCache) {
        const cached = this.browserTabsCache?.tabs ?? [];
        this.refreshBrowserTabsCache();
        return this.filterBrowserTabs(cached as BrowserTabInfoAlias[], query);
      }
      if (!this.chromeMcpClient) {
        this.chromeMcpClient = this.collaborators.chromeMcpClientFactory(this.output, () => this.getClaudeBinary());
      }
      const tabs = await this.chromeMcpClient.getBrowserTabs();
      this.browserTabsCache = { tabs, timestamp: Date.now() };
      return this.filterBrowserTabs(tabs, query);
    } catch (error) {
      this.output.warn(`Failed to get browser tabs: ${error}`);
      return this.filterBrowserTabs((this.browserTabsCache?.tabs ?? []) as BrowserTabInfoAlias[], query);
    }
  }

  /** Chrome MCP 启用（原始符号: ensureChromeMcpEnabled @137640；先装扩展提示） */
  async ensureChromeMcpEnabled(arg: unknown, opts?: { bySetting?: unknown }): Promise<unknown> {
    if (
      opts?.bySetting === undefined &&
      (process.platform === "darwin" || process.platform === "win32" || process.platform === "linux")
    ) {
      if (!this.context.globalState.get(CHROME_NOTIFICATION_DISMISSED_KEY)) {
        try {
          const installed = this.collaborators.isChromeExtensionInstalled
            ? await this.collaborators.isChromeExtensionInstalled()
            : true;
          if (!installed) {
            this.output.info("Chrome extension not detected, showing installation prompt");
            const choice = await vscode.window.showInformationMessage(
              "Claude in Chrome: Install the browser extension to control Chrome from Claude Code",
              "Install Extension",
              "Don't Show Again",
            );
            if (choice === "Install Extension") {
              await vscode.env.openExternal(vscode.Uri.parse(CHROME_EXTENSION_INSTALL_URL));
            } else if (choice === "Don't Show Again") {
              await this.context.globalState.update(CHROME_NOTIFICATION_DISMISSED_KEY, true);
            }
          }
        } catch (error) {
          this.output.warn(`Failed to check Chrome extension installation: ${error}`);
        }
      }
    }
    return super.ensureChromeMcpEnabled(arg, opts);
  }

  async disableChromeMcp(arg: unknown, opts?: unknown): Promise<{ wasEnabled: boolean }> {
    const result = await super.disableChromeMcp(arg, opts);
    if (result.wasEnabled && this.chromeMcpClient) await this.chromeMcpClient.disconnect();
    return result;
  }

  async createNewBrowserTab(): Promise<{ type: "create_new_browser_tab_response"; tabGroupId: string; tabId: number }> {
    if (!this.chromeMcpClient) {
      this.chromeMcpClient = this.collaborators.chromeMcpClientFactory(this.output, () => this.getClaudeBinary());
    }
    const { tabGroupId, tabId } = await this.chromeMcpClient.createNewBrowserTab();
    return { type: "create_new_browser_tab_response", tabGroupId, tabId };
  }

  getMarketplaceType(): "openvsx" | "vscode" {
    const appName = vscode.env.appName.toLowerCase();
    if (appName.includes("vscodium") || appName.includes("gitpod") || appName.includes("code - oss") || appName.includes("cursor")) {
      return "openvsx";
    }
    return "vscode";
  }

  isBrowserIntegrationSupported(): boolean {
    return this.claudeAiFeatureGate({ hostBearer: false });
  }

  /** 终端内容复制（原始符号: getTerminalContents @137682） */
  async getTerminalContents(terminalName: string): Promise<string | null> {
    const terminal = vscode.window.terminals.find((candidate) => candidate.name.replace(/ /g, "_") === terminalName);
    if (!terminal) return null;
    const previousClipboard = await vscode.env.clipboard.readText();
    try {
      terminal.show();
      await vscode.commands.executeCommand("workbench.action.terminal.selectAll");
      await vscode.commands.executeCommand("workbench.action.terminal.copySelection");
      await vscode.commands.executeCommand("workbench.action.terminal.clearSelection");
      let contents = await vscode.env.clipboard.readText();
      const maxLines = 100;
      const lines = contents.split("\n");
      if (lines.length > maxLines) {
        contents = lines.slice(-maxLines).join("\n");
      }
      await vscode.env.clipboard.writeText(previousClipboard);
      return contents;
    } catch (error) {
      await vscode.env.clipboard.writeText(previousClipboard);
      this.output.error(`Failed to get terminal contents: ${error}`);
      return null;
    }
  }

  /** PreToolUse(Edit/Write/Read) 前自动保存（原始符号: saveFileIfNeeded @137712） */
  async saveFileIfNeeded(input: ClaudeHookInput, signal: AbortSignal | undefined): Promise<ClaudeHookResult> {
    if (!readClaudeCodeSetting("autosave")) return { continue: true };
    if (input.hook_event_name !== "PreToolUse") return { continue: true };
    if (input.tool_name !== "Edit" && input.tool_name !== "Write" && input.tool_name !== "Read") {
      return { continue: true };
    }
    const filePath = input.tool_input?.file_path;
    if (typeof filePath !== "string" || filePath.toLowerCase().startsWith("file:") || (isRemoteishPath(filePath) && !isWslPath(filePath))) {
      return { continue: true };
    }
    const uri = fileUriFor(filePath);
    if (uri.authority && !/^wsl(\$|\.localhost)$/i.test(uri.authority)) return { continue: true };
    try {
      await this.collaborators.autosaveDocument({
        uri,
        toolName: input.tool_name,
        openDocument: (target) => vscode.workspace.openTextDocument(target),
        log: this.output,
        signal,
      });
    } catch {
      // [还原省略] 自动保存失败静默（原实现空 catch）
    }
    return { continue: true };
  }

  getAdditionalMcpServers(): Record<string, never> {
    return {};
  }

  getInitialDebuggerState(): { status: "active" } | { status: "inactive" } {
    return this.extensionMcpServer.debuggerController.getState().hasActiveSession
      ? { status: "active" }
      : { status: "inactive" };
  }

  async askDebuggerHelp(_arg: unknown): Promise<{ type: "ask_debugger_help_response" }> {
    return { type: "ask_debugger_help_response" };
  }

  /** debugger MCP 动态挂载（原始符号: updateDebuggerStateForAllChannels @137737） */
  updateDebuggerStateForAllChannels(state: { hasActiveSession: boolean }): void {
    for (const [channelId, entry] of this.channels) {
      const attached = "claude-vscode-extension" in entry.mcpServers;
      if (state.hasActiveSession && !attached) void this.addDebuggerMcpToChannel(channelId);
      else if (!state.hasActiveSession && attached) void this.removeDebuggerMcpFromChannel(channelId);
    }
  }

  async addDebuggerMcpToChannel(channelId: string): Promise<void> {
    return this.withChannel(channelId, async (entry) => {
      this.logEvent(channelId, "debugger_mcp_add_to_channel");
      try {
        this.output.info(`[Debugger] Adding extension MCP server to channel ${channelId}`);
        const serverConfig = this.extensionMcpServer.createServerConfig();
        await this.setChannelMcpServers(entry, (servers) => ({ ...servers, "claude-vscode-extension": serverConfig }));
        entry.debuggerMcpState = { status: "active" };
        await this.pushChannelStateUpdate(channelId);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        this.output.error(`[Debugger] Failed to add MCP server: ${message}`);
        entry.debuggerMcpState = { status: "error", error: message };
        await this.pushChannelStateUpdate(channelId);
      }
    }).catch((error) => {
      this.output.warn(`[Debugger] add skipped: ${error}`);
    });
  }

  async removeDebuggerMcpFromChannel(channelId: string): Promise<void> {
    return this.withChannel(channelId, async (entry) => {
      try {
        this.output.info(`[Debugger] Removing extension MCP server from channel ${channelId}`);
        await this.setChannelMcpServers(entry, (servers) => {
          const { "claude-vscode-extension": _removed, ...rest } = servers;
          return rest;
        });
        entry.debuggerMcpState = { status: "inactive" };
        await this.pushChannelStateUpdate(channelId);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        this.output.error(`[Debugger] Failed to remove MCP server: ${message}`);
      }
    }).catch((error) => {
      this.output.warn(`[Debugger] remove skipped: ${error}`);
    });
  }

  getInitialJupyterState():
    | { status: "available"; notebookCount: number; isActiveEditorNotebook: boolean }
    | { status: "inactive" } {
    const state = this.extensionMcpServer.jupyterController?.getState();
    if (state?.hasNotebooks) {
      return {
        status: "available",
        notebookCount: state.notebookCount,
        isActiveEditorNotebook: state.isActiveEditorNotebook,
      };
    }
    return { status: "inactive" };
  }

  /** 注册 getDiagnostics 工具（原始符号: registerVSCodeMcpServerTools @137846 + lXe/eB） */
  registerVSCodeMcpServerTools(server: unknown): void {
    this.collaborators.vscodeMcpToolRegistrar?.(server);
  }

  async enableJupyterMcp(channelId: string): Promise<{ type: "enable_jupyter_mcp_response" }> {
    return this.withChannel(channelId, async (entry) => {
      this.logEvent(channelId, "jupyter_mcp_enable", {});
      try {
        this.output.info(`[Jupyter] Adding extension MCP server to channel ${channelId}`);
        const serverConfig = this.extensionMcpServer.createServerConfig();
        await this.setChannelMcpServers(entry, (servers) => ({ ...servers, "claude-vscode-extension": serverConfig }));
        entry.jupyterMcpState = { status: "active" };
        await this.pushChannelStateUpdate(channelId);
        return { type: "enable_jupyter_mcp_response" };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        this.output.error(`[Jupyter] Failed to add MCP server: ${message}`);
        entry.jupyterMcpState = { status: "error", error: message };
        await this.pushChannelStateUpdate(channelId);
        throw error;
      }
    });
  }

  async disableJupyterMcp(channelId: string): Promise<{ type: "disable_jupyter_mcp_response" }> {
    return this.withChannel(channelId, async (entry) => {
      try {
        this.output.info(`[Jupyter] Removing extension MCP server from channel ${channelId}`);
        await this.setChannelMcpServers(entry, (servers) => {
          const { "claude-vscode-extension": _removed, ...rest } = servers;
          return rest;
        });
        const state = this.extensionMcpServer.jupyterController?.getState();
        if (state?.hasNotebooks) {
          entry.jupyterMcpState = {
            status: "available",
            notebookCount: state.notebookCount,
            isActiveEditorNotebook: state.isActiveEditorNotebook,
          };
        } else {
          entry.jupyterMcpState = { status: "inactive" };
        }
        await this.pushChannelStateUpdate(channelId);
        return { type: "disable_jupyter_mcp_response" };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        this.output.error(`[Jupyter] Failed to remove MCP server: ${message}`);
        throw error;
      }
    });
  }

  isWebUI(): boolean {
    return vscode.env.uiKind === vscode.UIKind.Web;
  }

  /** Jupyter 状态广播（原始符号: updateJupyterStateForAllChannels @137875） */
  updateJupyterStateForAllChannels(state: { hasNotebooks: boolean; notebookCount: number; isActiveEditorNotebook: boolean }): void {
    for (const [channelId, entry] of this.channels) {
      const currentStatus = entry.jupyterMcpState.status;
      if (state.hasNotebooks) {
        if (currentStatus === "inactive" || currentStatus === "available") {
          entry.jupyterMcpState = {
            status: "available",
            notebookCount: state.notebookCount,
            isActiveEditorNotebook: state.isActiveEditorNotebook,
          };
          void this.pushChannelStateUpdate(channelId);
        }
      } else if (currentStatus === "active" || currentStatus === "available") {
        entry.jupyterMcpState = { status: "inactive" };
        void this.pushChannelStateUpdate(channelId);
      }
    }
  }

  /** 关停（原始符号: shutdown @137901）：清扫语音通道、摘除 Plan 预览、断开 Chrome MCP。 */
  async shutdown(): Promise<void> {
    this.sweepClientScopedState();
    for (const subscription of this.hostEventSubscriptions) subscription.dispose();
    this.hostEventSubscriptions.length = 0;
    this.stopFollowingConfigHome?.();
    this.planPreviewsDetached = true;
    for (const panel of this.planPreviewPanelByChannel.values()) panel.detach();
    this.planPreviewPanelByChannel.clear();
    this.planCommentsByChannel.clear();
    const chromeMcpClient = this.chromeMcpClient;
    this.chromeMcpClient = undefined;
    await Promise.all([
      chromeMcpClient ? raceWithTimeout(chromeMcpClient.disconnect(), this.chromeMcpDisconnectWaitMs) : Promise.resolve(),
      super.shutdown(),
    ]);
  }

  /* -------------------------------------------------------------- */
  /* shell PATH/BROWSER 静态解析（原始 137840-137936）                */
  /* -------------------------------------------------------------- */

  /**
   * 同步解析 shell PATH（原始符号: resolveShellPath @137842）。
   * 非 win32 且 vscode.env.shell 存在时，用随机标记包裹 `printenv PATH`，
   * 同步 exec 并按标记截取真实 PATH；结果缓存在 shellPathCache。
   */
  static resolveShellPath(output: ChannelOutput): string | undefined {
    if (process.platform === "win32") return undefined;
    const shell = vscode.env.shell;
    if (!shell) return undefined;
    const cached = ConversationChannel.shellPathCache.get(shell);
    if (cached !== undefined) return cached || undefined;
    try {
      output.warn(
        `resolveShellPath: running ${shell} synchronously, which blocks the extension host until its start-up files have finished`,
      );
    } catch {
      // [还原省略] 日志失败静默
    }
    const marker = crypto.randomUUID().replace(/-/g, "");
    try {
      const { stdout } = execFileSync(shell, shellEnvProbeArgs(marker, "PATH"), {
        timeout: SHELL_PATH_READ_DEADLINE_MS,
        encoding: "utf8",
        shell: false,
      }) as unknown as { stdout: string };
      return ConversationChannel.rememberShellPath(output, shell, stdout, marker);
    } catch (error) {
      return ConversationChannel.rememberShellPath(output, shell, "", marker, error);
    }
  }

  static shellPathReadDeadlineMs = SHELL_PATH_READ_DEADLINE_MS;

  /** 还有哪个 shell 的 PATH 未读（原始符号: unreadShell @137866） */
  static unreadShell(): string | undefined {
    if (process.platform === "win32") return undefined;
    const shell = vscode.env.shell;
    if (!shell || ConversationChannel.shellPathCache.has(shell)) return undefined;
    return shell;
  }

  /** 异步补读 shell PATH（原始符号: readShellPath @137874） */
  static async readShellPath(output: ChannelOutput): Promise<void> {
    for (let shell = ConversationChannel.unreadShell(); shell !== undefined; shell = ConversationChannel.unreadShell()) {
      let pending = ConversationChannel.shellPathReads.get(shell);
      if (!pending) {
        const marker = crypto.randomUUID().replace(/-/g, "");
        const deadline = ConversationChannel.shellPathReadDeadlineMs;
        pending = timeoutPromise(
          execFileCollect(shell, shellEnvProbeArgs(marker, "PATH"), { timeout: SHELL_PATH_READ_DEADLINE_MS }),
          deadline,
          `did not print its PATH within ${deadline / 1000} s, so Claude uses VS Code's own PATH: the shell's start-up files (such as ~/.zshrc) are slow, or start a program in the background without redirecting its output`,
        )
          .then(
            ({ stdout }) => {
              ConversationChannel.rememberShellPath(output, shell, stdout, marker);
            },
            (error) => {
              ConversationChannel.rememberShellPath(output, shell, "", marker, error);
            },
          )
          .catch(() => {
            if (!ConversationChannel.shellPathCache.has(shell)) ConversationChannel.shellPathCache.set(shell, "");
          });
        ConversationChannel.shellPathReads.set(shell, pending);
      }
      await pending;
    }
  }

  /** 记录解析结果（原始符号: rememberShellPath @137905） */
  static rememberShellPath(
    output: ChannelOutput,
    shell: string,
    stdout: string,
    marker: string,
    error?: unknown,
  ): string | undefined {
    const extracted = stdout.match(new RegExp(marker + "([\\s\\S]*?)" + marker))?.[1]?.trim();
    const resolved = extracted && extracted.includes(":") ? extracted : undefined;
    if (ConversationChannel.shellPathCache.has(shell)) return resolved;
    ConversationChannel.shellPathCache.set(shell, resolved ?? "");
    if (resolved) output.info(`resolveShellPath: ${shell} -> ${resolved.split(":").length} entries`);
    else if (error === undefined) output.info(`resolveShellPath: ${shell} returned empty/invalid PATH`);
    else output.info(`resolveShellPath: ${shell} failed: ${error}`);
    return resolved;
  }

  /** shell BROWSER 解析（原始符号: resolveShellBrowser @137921） */
  static resolveShellBrowser(output: ChannelOutput): Promise<string | undefined> {
    if (process.platform === "win32") return Promise.resolve(undefined);
    const shell = vscode.env.shell;
    if (!shell) return Promise.resolve(undefined);
    const cached = ConversationChannel.shellBrowserCache.get(shell);
    if (cached) return cached;
    const marker = crypto.randomUUID().replace(/-/g, "");
    const pending = execFileAsync(shell, shellEnvProbeArgs(marker, "BROWSER"), {
      timeout: SHELL_PATH_READ_DEADLINE_MS,
    }).then(({ stdout }) => {
      const browser = stdout.match(new RegExp(marker + "([\\s\\S]*?)" + marker))?.[1]?.trim();
      if (browser) output.info(`resolveShellBrowser: ${shell} -> ${browser}`);
      return browser || undefined;
    });
    ConversationChannel.shellBrowserCache.set(shell, pending);
    return pending;
  }
}

/* ------------------------------------------------------------------ */
/* 文件局部小帮手（继续）                                                */
/* ------------------------------------------------------------------ */

/** RPC 信封最小形状（完整定义见 ../types.ts）。 */
interface RpcEnvelopeLike {
  type: string;
  channelId: string;
  requestId: string;
  request: Record<string, any> & { type: string };
}

type BrowserTabInfoAlias = { tabGroupId: string; tabId: number; title: string; url: string };

/** 第三方 provider 的工作区标记（原始符号: C0 @135007；键 lastProviderVerdictThirdParty @135006）。 */
function readThirdPartyWorkspaceFlag(context: ExtensionContextLike): boolean {
  const workspaceFlag = context.workspaceState.get<boolean | undefined>("lastProviderVerdictThirdParty");
  if (typeof workspaceFlag === "boolean") return workspaceFlag;
  return context.globalState.get("lastProviderVerdictThirdParty") === true;
}

/** Claude 配置目录（原始符号: Nn/bg @50429；CLAUDE_CONFIG_DIR 优先） */
function configHome(): string {
  if (process.env.CLAUDE_CONFIG_DIR) return process.env.CLAUDE_CONFIG_DIR;
  return path.join(os.homedir(), ".claude");
}

/** 语音语言解析占位（原始符号: nR；由注入的 speechLanguageResolver 决定） */
function speechLanguageCode(
  setting: string | undefined,
  resolver: ((setting: string | undefined) => { code: string } | undefined) | undefined,
): string | undefined {
  if (resolver) return resolver(setting)?.code;
  return setting;
}

/** accessibility.voice 语言是否为回退值（原始符号: nR(t).fellBackFrom 的近似）。 */
function isFallbackSpeechLanguage(_setting: string): boolean {
  // [还原省略] nR 的语言归一表；无法识别时才视为回退，此处保守视为“非回退”
  return false;
}

/** 英文复数（原始符号: Cd @133xxx 的 "certificate"/"certificates" 分支）。 */
function pluralize(count: number, singular: string): string {
  return count === 1 ? singular : `${singular}s`;
}

/** ~/.claude[-变体].json 路径（原始符号: cD @50493）。 */
function claudeJsonPath(env: NodeJS.ProcessEnv): string {
  const suffix = env.CLAUDE_CODE_CUSTOM_OAUTH_URL
    ? "-custom-oauth"
    : isTruthyEnv(env.USE_LOCAL_OAUTH)
      ? "-local-oauth"
      : isTruthyEnv(env.USE_STAGING_OAUTH)
        ? "-staging-oauth"
        : "";
  return path.join(env.CLAUDE_CONFIG_DIR || os.homedir(), `.claude${suffix}.json`);
}

/** 路径是否 UNC/URL 形（原始符号: xi @334 + eR/Xre @744/825）。 */
function isRemoteishPath(filePath: string): boolean {
  if (/^[\\/]{2}/.test(filePath)) return true;
  // 原始符号 eR：含 "??" 且（win32 归一化后）匹配 /^\/\?\?\//
  return filePath.includes("??") && /^[\\/]\?\?[\\/]/.test(filePath);
}

/** 是否 WSL 路径（原始符号: fa @590）。 */
function isWslPath(filePath: string): boolean {
  const match = /^[\\/]{2}wsl(?:\$|\.localhost)[\\/]([^\\/]*)/i.exec(filePath);
  return match !== null && !/^\.{0,2}[. ]*$/.test(match[1] ?? "");
}

/** 文件路径 → Uri（原始符号: Iv @131267；win32 走 file:// 规整）。 */
function fileUriFor(filePath: string): vscode.Uri {
  if (process.platform === "win32") {
    const normalized = filePath.replace(/\\/g, "/");
    return normalized.startsWith("file://") ? vscode.Uri.parse(normalized) : vscode.Uri.file(filePath);
  }
  return vscode.Uri.file(filePath);
}

/** win32 大小写不敏感的同路径判定（原始符号: Ngr @135999）。 */
function isSameFsPath(a: string, b: string): boolean {
  if (a === b) return true;
  return (
    process.platform === "win32" &&
    a.length === b.length &&
    a.charAt(1) === ":" &&
    a.charAt(0).toLowerCase() === b.charAt(0).toLowerCase() &&
    a.slice(1) === b.slice(1)
  );
}
