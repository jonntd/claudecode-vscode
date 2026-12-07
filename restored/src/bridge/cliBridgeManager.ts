/**
 * CliBridgeManager（原始符号: Dm @122562-128087）——
 * CLI 桥接基类：spawn/复用 claude CLI 子进程为 "channel"，分发 ~140 种 webview 请求。
 * 子类 ConversationChannel（原始 mn）实现 send/spawnClaude/getClaudeBinary 与 UI 操作。
 *
 * 来源行区间（vendor/bundle.pretty.js）：
 *   - 122562-122728  Dm 字段与构造函数、fromClient/readFromClient 消息泵
 *   - 122729-123518  通道级查询（memory/status/export/Chrome/sandbox/skills/design-login）
 *   - 123519-123956  launchClaude（spawn 装配 + 初始化应答 + 流循环）
 *   - 123957-124296  配置解析器、直连遥测门、鉴权探针
 *   - 124297-124560  withChannel/请求应答/中断/遥测转发/usage
 *   - 124561-124817  shutdown/重启/关闭进程簿记/login（query + gateway）
 *   - 124818-125339  logout/claudeAiFeatureGate/refreshCliAuthStatus/invalidate/loadConfig/config probe
 *   - 125340-125598  usage 读取/side question/MCP 管理/Chrome MCP 启停
 *   - 125599-125859  Chrome 启停细节/抽象方法/Remote Control 开关
 *   - 125860-126638  processRequest（完整请求分发，方法名逐一核对）
 *   - 126639-127160  会话列表/重命名/反馈/归档/teleport/git/预检
 *   - 127161-127418  权限模式/级别/书签/设置写盘/输出样式
 *   - 127419-127958  插件重载/焦点视图/用户设置/Remote Control 策略/键位
 *   - 127959-128087  状态推送/session totals/会话标题/主动建议
 *   - 120476-120572  uqe/VJ/pqe/fqe（会话可恢复性预检 + remoteControlAtStartup 解析 + 帧裁剪）
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   Dm→CliBridgeManager  Bo→StoppedEditError  UU→HookEditRefusedError
 *   Mc→OutputStyleFolderChangedError  D_→PushStream  asr→USAGE_READ_TIMEOUT_MS
 *   usr→PLUGIN_RELOAD_TIMEOUT_MS  csr→MAX_PENDING_SESSION_USAGE  Zir(常量)→见 cliFrames
 *   Xir→CLOSED_PROCESS_START_WINDOW_MS  Jir→PLAN_READ_TIMEOUT_MS
 *   l8e→gatewaySignInCount  $_/qJ/Xn/Sd/wr→复用 liveSessionRegistry / 本地
 *   IX→mcpConfigManager  PX→hooksConfigManager  zX→permissionRulesConfigManager
 *   UX→memorySettingsConfigManager  FX→skillOverridesConfigManager
 *   jX→designLoginManager  $X→chromeSettingsConfigManager  BX→sandboxSettingsConfigManager
 *   F_→pluginManager  aQ→TeleportService  e8e→createCliNotificationBridge
 *   tv→withAbortSignal  Np→LoginCancelled  fF→gitFailureMessage
 *   fsr→mapCliAuthStatus  msr→parseForcedLoginMethod  hsr→feedbackFailureReason
 *   uQ→thinkingTokensConfig  lQ→shouldWakeFromFrame  zqe→shouldRestFromFrame
 *   Gqe→updateQueuedCommandUuids  Wqe→countRunningBackgroundTasks
 *   Jqe→isInternalHookFrame  Qqe→trackUserPromptSubmitHooks
 *   （Xqe/Yqe/Zqe 编辑指标组 → state/reviewUpsellStats：Xqe→noteFrameForAutoAccepted
 *     Yqe→noteSessionListStats  Zqe→notePermissionDecision，见该文件对照表）
 *   uk→isTaskNotificationResult
 *   Kqe→exitAtIdleTurnBoundary  i8e→isPermissionMode  nsr→isOfferedPermissionUpdate
 *   osr→isOpenClaudeInTerminalRequest  ssr→DIRECT_TELEMETRY_EVENT_NAMES
 *   Sqe→runGatewayLogin  Yo→randomRequestId  Yu→sortedStableStringify
 *   cn→isSessionId  gr→countWhere  ao→unique  ge→errorCodeOf  We→isEnoent
 *   Lk→readProcessStartToken  Sm→isProcessRunning  mU→tokensOverlap
 *   F5e→markTimedSendEnqueued  $5e→settleTimedSendSplit  B5e→clearTimedSend
 *   H5e→timedSendSplitFor  j5e→cliBootTimingFields  p5e→promptsScreened
 *   xWe→levelInfoOf(空实现)  TWe→applyLevelToQuery  CWe→levelErrorText
 *   uqe→checkSessionResumable  VJ→scanSessionFileForFrameTypes  Zor/Xor→单文件判定
 *   pqe→resolveRemoteControlAtStartup  fqe→cropFramesAfterCount
 *   l5e→isOpenCollaboratorTmuxRequest  a5e→parseSandboxEdit  u8e→openStateTelemetryFields
 *   A_→spawnFailureMessage(见 gatewayLogin)  kwe/lD/Owe/Nn/Kd→configHome 注入
 *   Qn→SessionStoreLike(注入)  nv/gsr→WEBVIEW_WRITABLE_SETTINGS(见 authStatus)
 *   xwe→folderKey(注入)  BAe→planAutoArchive(注入)  Xue/Jue/zAe/GAe/ZD/$y→注入
 *   iN→newSessionLoadId(注入)  Iqe→stampNarrationHints(schema/modelCatalog.ts)  FTe→(注入)
 *   xae→PANEL_BOOT_STAGES(types.ts)  cj→UNOPENABLE_SESSION_TITLE  Fy→REMOTE_SESSION_PREFIX
 *   mF/_Q→worktreeNameOf/sameWorktreeName(authStatus.ts)
 */
import type { PluginCommandFailure } from "../schema/pluginManager";

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as os from "os";
import * as path from "path";
import * as crypto from "crypto";
import { spawn as nodeSpawn } from "child_process";
import { getSharedCheckpointReviewStore } from "../diff/fileCheckpointReview";

import {
  buildCliCommand,
  type ClaudeBinaryResolution,
} from "./claudeBinary";
import {
  countWhere,
  createCliNotificationBridge,
  DEFAULT_THINKING_BUDGET_TOKENS,
  DIRECT_TELEMETRY_EVENT_NAMES,
  errorCodeOf,
  errorStringProperty,
  errorSummary,
  gitFailureMessage,
  hasAuthUrlToDeliver,
  identityString,
  isPermissionBehavior,
  isPermissionMode,
  isOpenClaudeInTerminalRequest,
  isOfferedPermissionUpdate,
  isSessionId,
  isTaskNotificationResult,
  isInternalHookFrame,
  isMathRenderingEvent,
  countRunningBackgroundTasks,
  exitAtIdleTurnBoundary,
  LoginCancelled,
  LoginFailureError,
  randomRequestId,
  sendAdminLimitRequest,
  sendCliLogEvent,
  shouldRestFromFrame,
  shouldWakeFromFrame,
  sortedStableStringify,
  thinkingTokensConfig,
  trackUserPromptSubmitHooks,
  unique,
  updateQueuedCommandUuids,
  withAbortSignal,
  type CliFrame,
  type CliMcpPairLike,
  type McpPairFactory,
} from "./cliFrames";
import {
  feedbackFailureReason,
  mapCliAuthStatus,
  parseForcedLoginMethod,
  roundTimingMs,
  sameWorktreeName,
  worktreeNameOf,
  TELEMETRY_APP,
  WEBVIEW_WRITABLE_SETTINGS,
  FLAGS_ONLY_WRITABLE_SETTINGS,
} from "./authStatus";
import { runGatewayLogin, spawnFailureMessage } from "./gatewayLogin";
import {
  DEFAULT_POLL_TIMEOUT_MS,
  isProcessRunning,
  readProcessStartToken,
  sleep,
  tokensOverlap,
  waitForPredicate,
} from "./liveSessionRegistry";
import { RequestNotSent, TeleportService, type HttpRequestConfig, type TeleportServiceDeps } from "./teleport";
import { REMOTE_SESSION_PREFIX, PANEL_BOOT_STAGES } from "../types";

/* [缺省装配] resolveDeps 缺省分支的真实实现来源。
 * 原版 Dm 构造器直接 `new IX/PX/zX/UX/FX/jX/$X/BX/F_(logger, () => this.getClaudeBinary())`
 * （bundle.pretty.js @122649-122657），还原树的依赖包抽象把这些工厂收进 CliBridgeDeps；
 * 这里把树内对应实现接到 `partial.X ?? (...)` 的缺省侧，恢复"直接调用"语义。 */
import {
  ChromeSettingsConfigManager,
  DesignLoginManager,
  HookConfigManager,
  McpConfigManager,
  MemorySettingsConfigManager,
  PermissionRulesConfigManager,
  SandboxSettingsConfigManager,
  SkillOverridesConfigManager,
  type ClaudeBinaryInfo,
} from "./claudeCommandRunner";
import { PluginCommandManager } from "../schema/pluginManager";
import { stampNarrationHints } from "../schema/modelCatalog";
import { generateSuggestions } from "../schema/sdkSuggestions";
import { launchWarmSdkQuery, type SdkQueryOptions } from "../sdk-glue/sdkQueryFactory";
import {
  readTranscriptBuffer,
  resolveTranscriptLocation,
  TranscriptStore,
} from "../storage/transcriptStore";
import { buildConversationEntries, hostEntriesFromTranscript } from "../storage/transcriptScan";
import { listSessions, readSessionRow, readSubagentEntries } from "../cli-storage/sessionListPipeline";
import { parseTranscriptEntries, type ParsedEntry } from "../cli-storage/transcriptLoad";
import { projectsDir } from "../cli-storage/projectDirs";
import { SESSION_UUID_RE } from "../storage/transcriptRead";
// 评审追加销售统计（原始 Xqe/Yqe/Zqe @124123/126591/124398 的还原实现）
import {
  noteFrameForAutoAccepted,
  notePermissionDecision,
  noteSessionListStats,
} from "../state/reviewUpsellStats";
import { execGit } from "../git/execGit";
import { buildCredentialSafeEnv, buildRestrictedGitEnv, buildSafeGitEnv } from "../git/gitEnvHardening";
import { atomicWriteFile } from "../git/atomicWrite";
import { readKeybindingFile, revealInFileManager } from "../schema/keybindings";
import { parseRepoSlug } from "../git/repoSlug";
import { countOccurrences } from "../cli-runtime/cliStringUtils";
import { ModsSurfaceController, type ModsSurfaceDeps } from "../controller/modsSurface";
import { McpServer } from "../vendor/mcpSdk";
import zod4 from "../vendor/zod";
import axiosInstance from "../vendor/axios";

/* ------------------------------------------------------------------ */
/* 常量（原始值逐一对照 bundle）                                        */
/* ------------------------------------------------------------------ */

/** usage 读取超时（原始符号: asr @122520 = 15000ms） */
export const USAGE_READ_TIMEOUT_MS = 15000;
/** 插件重载超时（原始符号: usr @122524 = 30000ms） */
export const PLUGIN_RELOAD_TIMEOUT_MS = 30000;
/** 已关闭进程仍可能存活的最长观察窗（原始符号: $_ = 10000ms） */
const CLOSED_PROCESS_WINDOW_MS = 10000;
/** wrapper 场景下关闭进程的观察窗（原始符号: Xir @122463 = mwe + $_；mwe 未在本区间，取 120000） */
const CLOSED_PROCESS_START_WINDOW_MS = 120000 + CLOSED_PROCESS_WINDOW_MS;
/** Plan 读取超时（原始符号: Jir @122464 = 10000ms） */
const PLAN_READ_TIMEOUT_MS = 10000;
/** Chrome MCP 服务器名（原始符号: ZE @115713） */
const CHROME_MCP_SERVER_NAME = "claude-in-chrome";
/** 浏览器断开提示（原始符号: j3e @115657，全文照抄） */
const BROWSER_DISCONNECT_MESSAGE =
  "[Browser disconnected: The browser connection has been closed. Browser tools are no longer available.]";
/** 不可打开会话的占位标题（原始符号: cj @40878） */
const UNOPENABLE_SESSION_TITLE = "Couldn't open this session";
/** 远程会话键前缀（原始符号: Fy @45645；与 types.ts 一致） */
const REMOTE_PREFIX = REMOTE_SESSION_PREFIX;
/** 网关登录成功计数（原始符号: l8e @122553，模块级） */
let gatewaySignInCount = 0;
/** 已请求登出的进程环境变量名（原始 logout 用 spawn env = process.env） */
/** keybindings.json 大小上限（原始符号: zer @114817 附近 = 1 MiB） */
const KEYBINDINGS_MAX_BYTES = 1048576;

/* ------------------------------------------------------------------ */
/* 注入点（跨域依赖一律走此接口；原始符号见各字段注释）                   */
/* ------------------------------------------------------------------ */

/** `claude edit-*` 子进程被宿主停止前抛出（原始符号: Bo @115130） */
export class StoppedEditError extends Error {
  reason: unknown;
  constructor(message: string, reason: unknown) {
    super(message);
    this.reason = reason;
  }
}

/** hook 编辑被 CLI 拒绝（原始符号: UU @115154） */
export class HookEditRefusedError extends Error {
  refusal: string;
  constructor(message: string, refusal: string) {
    super(message);
    this.refusal = refusal;
    this.name = "HookEditRefusedError";
  }
}

/** 通用 edit 配置管理器（原始 IX/PX/zX/UX/FX/$X/BX 的公共面） */
export interface EditConfigManagerLike {
  edit(input: unknown, cwd: string): Promise<void>;
}

/** MCP server 配置管理器（原始 IX） */
export interface McpConfigManagerLike {
  addServer(request: unknown, cwd: string): Promise<void>;
  removeServer(request: unknown, cwd: string): Promise<void>;
}

/** Claude Design 登录管理器（原始 jX） */
export interface DesignLoginManagerLike {
  status(cwd: string): Promise<unknown>;
  signIn(cwd: string): {
    pages: Promise<{ url: string; manualUrl: string; manualFirst: boolean }>;
    outcome: Promise<{ ok: boolean; message?: string }>;
    submitCode(code: string): void;
    cancel(): void;
  };
}

/** 插件管理器（原始 F_） */
export interface PluginManagerLike {
  listPlugins(cwd: string, options: unknown): Promise<unknown>;
  listMarketplaces(cwd: string): Promise<unknown>;
  installPlugin(pluginId: string, scope: unknown, cwd: string, acceptId?: unknown): Promise<unknown>;
  uninstallPlugin(pluginId: string, cwd: string, scope: unknown, options: unknown): Promise<unknown>;
  updatePlugin(pluginId: string, scope: unknown, cwd: string, acceptId?: unknown): Promise<unknown>;
  getPluginOptions(pluginId: string, cwd: string): Promise<unknown>;
  savePluginOptions(pluginId: string, values: unknown, cwd: string): Promise<unknown>;
  setPluginEnabled(pluginId: string, enabled: boolean, cwd: string, scope: unknown): Promise<unknown>;
  addMarketplace(source: unknown, cwd: string, options: unknown): Promise<unknown>;
  findLinkMarketplace(source: unknown, cwd: string): Promise<unknown>;
  removeMarketplace(marketplaceId: string, cwd: string): Promise<unknown>;
  refreshMarketplace(marketplaceId: string, cwd: string): Promise<unknown>;
}

/** 会话存储（原始 Qn @* 的公共面） */
export interface SessionStoreLike {
  knownTeleportOrigin(sessionId: string): string | undefined;
  locateTranscript(sessionId: string): Promise<{ inOtherWorktree?: boolean; folder: string } | undefined>;
  readSessionForHost(sessionId: string, reader: unknown, options?: unknown): Promise<unknown[]>;
  getSessionDiffs(sessionId: string, cwd: string, messages: unknown[]): Promise<unknown>;
  renameSession(sessionId: string, title: string, skipCli?: boolean): Promise<boolean>;
  forkSession(forkedFrom: string, resumeAt?: unknown): Promise<string>;
  saveSession(sessionId: string, messages: unknown[], title?: string, teleportFrom?: string, branch?: string): Promise<unknown>;
  appendSkippedBranch(sessionId: string, branch: string, failed: boolean): Promise<void>;
  teleportOriginOf(sessionId: string): Promise<string | undefined>;
  transcriptFile(sessionId: string): Promise<string>;
  readTrailingHookNotices(sessionId: string, lastUuid: string): Promise<unknown[]>;
  isTeleportedSession(sessionId: string): Promise<boolean>;
  unlistedUnreadableSessions(knownIds: Set<string>, options: { includeWorktrees?: boolean }): Promise<
    Array<{ id: string; lastModified: number; fileSize: number; source: string }>
  >;
}

/** 会话存储工厂（原始 Qn.load / Qn.readSessionTailFields / Qn.findRemoteControlHost） */
export interface SessionStoreFactoryLike {
  load(cwd: string, logger: unknown): Promise<SessionStoreLike>;
  readSessionTailFields(
    cwd: string,
    sessions: Array<{ sessionId: string; cwd: string }>,
  ): Promise<Map<string, { teleport?: Record<string, unknown>; lastActivity?: unknown }>>;
  findRemoteControlHost(cwd: string, sessions: unknown[], sessionId: string): Promise<string | undefined>;
}

/** 延迟/竞速工具（原始 Xn/Sd/wr 的注入面；默认实现见文末） */
export interface TimingTools {
  raceWithTimeout<T>(promise: Promise<T>, ms: number, arm?: string): Promise<T | undefined>;
  timeoutPromise<T>(promise: Promise<T>, ms: number, message: string): Promise<T>;
  sleep(ms: number): Promise<void>;
}

/** 记忆文件安全工具箱（原始 Bn/BU/B3e/$3e/M3e/U3e/F3e/NX/HU/MX/jU/aX/gU/BE/Tk/$U/
 *  vo/pD/dD/uD/qb/fD/Lwe/Dwe/Aa/Sg/iX/pQ/fQ 的注入面） */
export interface MemoryFileToolkit {
  /** 请求行是否为合法记忆行（原始 B3e） */
  isValidMemoryRow(row: unknown): boolean;
  /** 记忆行拼写路径（原始 $3e） */
  spelledPathOf(row: Record<string, unknown>): string;
  /** 是否 MEMORY.md 索引行（原始 M3e） */
  isIndexRow(row: Record<string, unknown>): boolean;
  /** 是否团队共享行（原始 U3e） */
  isSharedRow(row: Record<string, unknown>): boolean;
  /** 新内容 + 时间戳（原始 F3e） */
  withFrontmatterUpdated(content: string, isoTime: string): string;
  /** 版本串是否合法（原始 NX） */
  isValidVersion(version: unknown): boolean;
  /** stat(bigint) → 版本串（原始 HU） */
  versionOfStat(stat: { mtimeMsNs?: bigint; size?: bigint; mtime?: { ms: bigint } }): string;
  /** 版本串比对（原始 MX） */
  versionMatches(current: string, expected: unknown): boolean;
  /** 目录防链接令牌（原始 jU） */
  dirGuard(dir: string): Promise<unknown>;
  /** 防链接令牌未变（原始 BE） */
  guardUnchanged(before: unknown, after: unknown): boolean;
  /** 原子替换写（原始 aX；EEXIST 冲突抛 OutputStyleFolderChangedError/Mc） */
  atomicReplace(dir: string, name: string, tmpSuffix: string, content: string, guard: unknown): Promise<void>;
  /** 原子创建写（原始 gU） */
  atomicCreate(dir: string, name: string, content: string, guard: unknown): Promise<void>;
  /** 路径是否绝对但不安全（原始 vo） */
  isUnsafePath(value: string): boolean;
  /** config home 内可打开文件的真实路径（原始 pD） */
  realFileInConfigHome(target: string, configHome: string): Promise<string | null>;
  /** 工作区内可打开文件的真实路径（原始 dD） */
  realFileInWorkspace(target: string, root: string): Promise<string | null>;
  /** 会话 cwd 校验（原始 uD） */
  validatedSessionCwd(sessionCwd: string | undefined, cwd: string): Promise<string | null>;
  /** config home 是否落在工作区里（原始 qb） */
  configHomeInsideWorkspace(configHome: string, roots: string[]): Promise<boolean>;
  /** 展示用文件夹解析（原始 fD） */
  displayableFolder(target: string, cwd: string, configHome: string, roots: string[]): Promise<{ kind: "ok" | "missing"; path: string } | null>;
  /** 记忆文件期望路径（原始 Lwe） */
  expectedMemoryPath(kind: "user" | "project", cwd: string, configHome: string): string;
  /** 工作区内解析（原始 Dwe） */
  resolveInsideWorkspace(target: string, root: string): Promise<string | null>;
  /** 路径包含判定（原始 Aa/Sg） */
  pathContains(root: string, candidate: string, options?: { fold?: boolean }): boolean;
  /** 排他创建（原始 iX + createMemoryFileExclusively） */
  openExclusive(path: string): Promise<{ dev: number; ino: number }>;
}

/** 输出样式文件工具箱（原始 c3e/u3e/d3e/p3e/Nwe 的注入面） */
export interface OutputStyleToolkit {
  validateName(name: unknown): string | null;
  validateDescription(description: unknown): string | null;
  fileNameFor(name: string): string;
  fileContentFor(draft: Record<string, unknown>): string;
  abbreviateHome(dir: string): string;
}

/** 其余一次性注入（config home、会话列表辅助、git 环境等） */
export interface CliBridgePlatformDeps {
  mcpPairFactory: McpPairFactory;
  createMcpConfigManager(): McpConfigManagerLike;
  createHooksConfigManager(): { edit(input: unknown, cwd: string): Promise<void> };
  createPermissionRulesConfigManager(): {
    edit(input: unknown, cwd: string): Promise<{ warnings: unknown[]; stored: string[]; stopped?: string }>;
  };
  createMemorySettingsConfigManager(): EditConfigManagerLike;
  createSkillOverridesConfigManager(): EditConfigManagerLike;
  createDesignLoginManager(): DesignLoginManagerLike;
  createChromeSettingsConfigManager(): EditConfigManagerLike;
  createSandboxSettingsConfigManager(): EditConfigManagerLike;
  createPluginManager(): PluginManagerLike;
  sessionStores: SessionStoreFactoryLike;
  timing: TimingTools;
  memoryToolkit: MemoryFileToolkit;
  outputStyleToolkit: OutputStyleToolkit;
  /** ~/.claude（原始 Nn @50429；可被 kwe 改写） */
  configHomePath(): string;
  /** config home 是否已被 CLI 改写完成（原始 Owe @50487） */
  configHomeSettled(): boolean;
  /** 跟随 config home 变化（原始 lD @50490） */
  followConfigHome(handler: () => void): () => void;
  /** 把 CLI 报告的 configDirectory 生效到本模块（原始 kwe @50449） */
  adoptConfigDirectory(value: string | undefined, onError: (error: unknown) => void): void;
  /** 从绝对路径字符串解析 config 目录（原始 Kd @50476） */
  parseConfigDirectory(value: unknown): string | undefined;
  /** 会话列表 folder key（原始 xwe @50439） */
  sessionListFolderKey(): string;
  /** 自定义 projects 目录（原始 Vd @50442） */
  customProjectsDirectory(): string | undefined;
  /** SDK 会话列表（原始 pWe/YKe） */
  listSdkSessions(options: { dir: string; includeWorktrees: boolean; includeProgrammatic: boolean }): Promise<
    Array<{ sessionId: string; cwd: string; lastModified: number; fileSize: number; summary?: string; customTitle?: string; gitBranch?: string; firstPrompt?: string }>
  >;
  /** 磁盘上的会话标题（原始 fWe/ZKe） */
  readSessionTitleOnDisk(sessionId: string, options: { dir: string }): Promise<{ summary?: string } | undefined>;
  /** 宿主帧读取器（原始 dWe/UTe/JKe） */
  makeHostReader(options: { subagentId?: string; projectsDir?: string }): unknown;
  /** 远程消息 → 本地转录（原始 FTe @54573） */
  remoteMessagesToTranscript(messages: unknown[]): unknown[];
  /** 重放帧打点（原始 Iqe @121957） */
  stampNarrationHints(frames: unknown[]): unknown[];
  /** 自动归档计划（原始 BAe @53447） */
  planAutoArchive(input: {
    sessions: Array<{ id: string; lastModified: number; archived?: boolean }>;
    days: number;
    now: number;
    isInUse: (sessionId: string) => boolean;
    unarchivedAt: Record<string, number>;
  }): string[];
  /** 面板折叠区（原始 zAe/GAe） */
  parsePanelSectionToggle(toggle: unknown): unknown;
  mergeCollapsedPanelSections(current: unknown, toggle: unknown): unknown;
  /** 会话列表过滤归一（原始 ZD @53492） */
  normalizeSessionListFilter(filter: unknown): unknown;
  /** 会话分组（原始 $y/Xue/Jue） */
  parseSessionGroups(groups: unknown): unknown[];
  parseSessionSectionCollapsePatch(patch: unknown): Record<string, unknown>;
  mergeSessionSectionCollapseState(current: unknown, patch: Record<string, unknown>): unknown;
  /** 会话载入 id（原始 iN @59851） */
  newSessionLoadId(uuid: string): unknown;
  /** git 命令执行（原始 Pn/Yi；env 由 gitEnvFor 决定；可能因 spawn 失败返回 null） */
  runGit(args: string[], options: { cwd: string; env: NodeJS.ProcessEnv; timeout: number; windowsHide: boolean }): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  /** git 环境按用途（原始 C9/Eu/GI：work/read/long-read/network） */
  gitEnvFor(kind: "work" | "network" | "read" | "long-read"): NodeJS.ProcessEnv;
  /** OS 文件管理器打开（原始 a3e @114884） */
  revealInFileManager(dir: string): Promise<void>;
  /** settings.json 读取（默认实现 kx，可覆盖） */
  readSettingsFile?(filePath: string, mode: "empty" | "reject"): Promise<Record<string, unknown>>;
  /** settings.json 原子写（原始 RGt/F5 的注入面） */
  atomicWriteFile(filePath: string, content: string): Promise<void>;
  /** keybindings.json 检查（原始 t3e @114817） */
  isChatCtrlJUnbound(filePath: string, warn: (reason: string) => void): Promise<boolean>;
  /** teleport HTTP 客户端（原始 Ws.get） */
  httpClient: TeleportServiceDeps["httpClient"];
  /** API 基址（原始 wa().BASE_API_URL） */
  apiBaseUrl(): string;
  /** git URL → "owner/name"（原始 cF @33207） */
  normalizeGitOrigin(url: string): string | null;
  /** git stderr 秘密清洗（原始 TR @6875；缺省原样返回 undefined） */
  redactGitStderr?(stderr: string): string | undefined;
  /** 预检路径助手（原始 fu/pc/If/目录枚举） */
  sessionPathHelpers: {
    workspacePathFor(cwd: string | undefined): Promise<string>;
    worktreeDirsFor(workspace: string): Promise<string[]>;
    siblingRootsFor(workspace: string): Promise<string[]>;
    storeDirsFor(projectsDir: string): Promise<string[]>;
  };
  /** 主动建议生成（原始 Q9e） */
  generateProactiveSuggestions(input: {
    cwd: string;
    logger: unknown;
    pathToClaudeCodeExecutable: string;
    executableArgs: string[];
    env: NodeJS.ProcessEnv;
    includeProgrammatic: boolean;
  }): Promise<{ suggestions: Array<{ title: string; description: string; prompt: string }> }>;
  /** usage.rate_limits → unifiedWindows（原始 S5e） */
  rateLimitsToWindows?(rateLimits: unknown): unknown;
  /** Mods 引擎面板（原始 xX 的构造） */
  createEngineSurface(options: {
    channelId: string;
    query: unknown;
    sendState(available: unknown, hooked: unknown): void;
    keepHooksWord(word: unknown): void;
    askWebview(ask: unknown, signal: AbortSignal): Promise<unknown>;
    writeClipboard(text: string): Promise<boolean>;
    logEvent(event: string, data: unknown): void;
    log(message: string): void;
  }): unknown;
  /** hook 编辑匹配（原始 GX/WX/X3e/Y3e/kk） */
  hookEditMatchers: {
    editIsReplaceOfExisting(edit: Record<string, unknown>): boolean;
    listingContainsEdit(listing: Record<string, unknown>, edit: Record<string, unknown>): boolean;
  };
}

/** 宿主注入的完整依赖（构造第 9 参；缺省字段在用时抛错） */
export type CliBridgeDeps = CliBridgePlatformDeps;

/* ------------------------------------------------------------------ */
/* 本地实现的小工具（原始符号见 JSDoc）                                  */
/* ------------------------------------------------------------------ */

/** 输出样式目录在保存过程中被换掉（原始符号: Mc @110913） */
export class OutputStyleFolderChangedError extends Error {
  constructor() {
    super("The output styles folder changed while the style was being saved");
    this.name = "OutputStyleFolderChangedError";
  }
}

/** 记忆版本不匹配（原始符号: $U @115566 附近，write/delete 的乐观锁失败） */
export class MemoryVersionMismatch extends Error {
  constructor() {
    super("This memory changed after you opened it, so nothing was done.");
    this.name = "MemoryFileChangedError";
  }
}

/** 记忆目录防链接令牌变化（原始符号: Tk @115566） */
export class MemoryFolderChanged extends Error {
  constructor() {
    super("The memory folder changed while the memory was being saved or deleted, so nothing was changed. Try again.");
    this.name = "MemoryFolderChangedError";
  }
}

/** push 流（原始符号: D_ @114300，全文还原） */
export class PushStream<T> {
  private returned: (() => void) | undefined;
  private queue: T[] = [];
  private readResolve: ((result: IteratorResult<T>) => void) | undefined;
  private readReject: ((error: unknown) => void) | undefined;
  private isDone = false;
  private hasError: unknown;
  private started = false;

  constructor(returned?: () => void) {
    this.returned = returned;
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    if (this.started) throw Error("Stream can only be iterated once");
    this.started = true;
    return this;
  }

  next(): Promise<IteratorResult<T>> {
    if (this.queue.length > 0) return Promise.resolve({ done: false, value: this.queue.shift() as T });
    if (this.hasError !== undefined) return Promise.reject(this.hasError);
    if (this.isDone) return Promise.resolve({ done: true, value: undefined as unknown as T });
    return new Promise((resolve, reject) => {
      this.readResolve = resolve;
      this.readReject = reject;
    });
  }

  enqueue(value: T): void {
    if (this.readResolve) {
      const resolve = this.readResolve;
      this.readResolve = undefined;
      this.readReject = undefined;
      resolve({ done: false, value });
    } else this.queue.push(value);
  }

  done(): void {
    this.isDone = true;
    if (this.readResolve) {
      const resolve = this.readResolve;
      this.readResolve = undefined;
      this.readReject = undefined;
      resolve({ done: true, value: undefined as unknown as T });
    }
  }

  error(error: unknown): void {
    this.hasError = error;
    if (this.readReject) {
      const reject = this.readReject;
      this.readResolve = undefined;
      this.readReject = undefined;
      reject(error);
    }
  }

  return(): Promise<IteratorResult<T>> {
    this.isDone = true;
    this.returned?.();
    return Promise.resolve({ done: true, value: undefined as unknown as T });
  }

  static from<T>(items: Iterable<T>): PushStream<T> {
    const stream = new PushStream<T>();
    for (const item of items) stream.enqueue(item);
    stream.done();
    return stream;
  }
}

/* ------------------------- 响应计时（原始 114346-114433） ------------------------- */

/** 单通道响应计时（原始 launchClaude 里的 h 对象） */
export interface ResponseTiming {
  processStartedAt?: number;
  processStartedEpochMs?: number;
  readyAt?: number;
  heldUntil?: number;
  timedSendEnqueuedAt?: number | undefined;
  split?: Record<string, number> | undefined;
}

function roundAm(value: number): number | undefined {
  const rounded = Math.round(value);
  return Number.isFinite(rounded) && rounded >= 0 ? rounded : undefined;
}

/** 用户发送入队打点（原始符号: F5e @114346） */
function markTimedSendEnqueued(timing: ResponseTiming | undefined, at: number): void {
  if (timing === undefined) return;
  timing.timedSendEnqueuedAt = at;
  timing.split = undefined;
}

/** init 帧结算 timed-send 分解（原始符号: $5e @114351） */
function settleTimedSendSplit(timing: ResponseTiming | undefined, at: number): void {
  if (timing === undefined) return;
  const enqueuedAt = timing.timedSendEnqueuedAt;
  timing.timedSendEnqueuedAt = undefined;
  timing.split = undefined;
  if (enqueuedAt === undefined) return;
  const { processStartedAt, readyAt, heldUntil } = timing;
  const effectiveStart = processStartedAt === undefined ? enqueuedAt : Math.max(enqueuedAt, processStartedAt);
  const sdkMs = roundAm(at - effectiveStart);
  if (sdkMs === undefined) return;
  const slowerThanReady = readyAt === undefined ? processStartedAt !== undefined && enqueuedAt < processStartedAt : enqueuedAt < readyAt;
  const split: Record<string, number> = { ttrSdkMs: sdkMs };
  if (slowerThanReady && processStartedAt !== undefined) {
    const hostPreSpawn = roundAm(Math.max(0, processStartedAt - enqueuedAt));
    if (hostPreSpawn !== undefined) split.ttrHostPreSpawnMs = hostPreSpawn;
  }
  if (readyAt !== undefined && enqueuedAt < readyAt) {
    const spawnToReady = roundAm(readyAt - effectiveStart);
    if (spawnToReady !== undefined) split.ttrSpawnToReadyMs = spawnToReady;
  }
  if (readyAt !== undefined && heldUntil !== undefined && enqueuedAt < heldUntil) {
    const hostHold = roundAm(heldUntil - Math.max(enqueuedAt, readyAt));
    if (hostHold !== undefined) split.ttrHostHoldMs = hostHold;
  }
  timing.split = split;
}

/** 回合完成清理（原始符号: B5e @114379） */
function clearTimedSend(timing: ResponseTiming | undefined): void {
  if (timing === undefined) return;
  timing.timedSendEnqueuedAt = undefined;
}

/** time_to_response 打点字段（原始符号: H5e @114383） */
function timedSendSplitFor(timing: ResponseTiming | undefined, payload: unknown): Record<string, number> | undefined {
  const split = timing?.split;
  if (timing === undefined || split === undefined) return;
  timing.split = undefined;
  const ttrMs = (payload as { ttrMs?: unknown } | undefined)?.ttrMs;
  const ttrWebviewSendMs = (payload as { ttrWebviewSendMs?: unknown } | undefined)?.ttrWebviewSendMs;
  if (
    typeof ttrMs !== "number" ||
    !Number.isFinite(ttrMs) ||
    typeof ttrWebviewSendMs !== "number" ||
    !Number.isFinite(ttrWebviewSendMs) ||
    ttrWebviewSendMs < 0 ||
    ttrWebviewSendMs + (split.ttrHostPreSpawnMs ?? 0) + split.ttrSdkMs > ttrMs + 2
  ) {
    return;
  }
  return split;
}

/** init 帧的 cli_boot_timing 字段（原始符号: j5e @114407；zod 校验改手工） */
function cliBootTimingFields(frame: CliFrame, timing: ResponseTiming): Record<string, number> | undefined {
  const startup = frame.startup_timing as { phases?: unknown; time_origin_ms?: unknown } | undefined;
  if (!startup || typeof startup.phases !== "object" || startup.phases === null) return;
  const phases = startup.phases as Record<string, unknown>;
  const phaseNameRe = /^[a-z][a-z0-9_]{0,60}_ms$/;
  const maxPhases = 100;
  const fields: Record<string, number> = {};
  let count = 0;
  for (const [name, value] of Object.entries(phases)) {
    if (count >= maxPhases) break;
    const ms = typeof value === "number" ? roundAm(value) : undefined;
    if (ms === undefined || !phaseNameRe.test(name)) continue;
    fields[name] = ms;
    count++;
  }
  if (count === 0) return;
  const { processStartedAt, processStartedEpochMs, readyAt } = timing;
  const spawnToReady =
    processStartedAt === undefined || readyAt === undefined ? undefined : roundAm(readyAt - processStartedAt);
  if (spawnToReady === undefined) return fields;
  fields.spawnToReadyMs = spawnToReady;
  const cliStart =
    processStartedEpochMs === undefined || typeof startup.time_origin_ms !== "number"
      ? undefined
      : roundAm(startup.time_origin_ms - processStartedEpochMs);
  if (cliStart !== undefined && cliStart <= spawnToReady) fields.spawnToCliStartMs = cliStart;
  return fields;
}

/** capabilities 里是否开启提示词筛查（原始符号: p5e @111152） */
function promptsScreened(capabilities: unknown): boolean {
  return Array.isArray(capabilities) && (capabilities as string[]).includes("prompts_screened_v1");
}

/* ------------------------- 会话预检（原始 120476-120572） ------------------------- */

/** 预检结论（原始 uqe 返回） */
export type ResumableCheck = { resumable: true; foundIn: "unverified" | "project" | "worktree" | "store" } | { resumable: false; stub: boolean };

/** 只读打开标志（原始 Yor = O_RDONLY | Ag；Ag 为平台 O_NONBLOCK 位） */
const SESSION_FILE_OPEN_FLAGS =
  fsSync.constants.O_RDONLY | (process.platform === "win32" ? 0 : fsSync.constants.O_NONBLOCK);

/** 会话文件里是否出现给定帧类型标记（原始符号: VJ @120534） */
async function scanSessionFileForFrameTypes(
  filePath: string,
  markers: string[] = ['"type":"user"', '"type":"assistant"', '"type":"system"', '"type":"attachment"'],
): Promise<"some" | "none" | "absent" | "unreadable"> {
  let handle: fsPromises.FileHandle;
  try {
    handle = await fsPromises.open(filePath, SESSION_FILE_OPEN_FLAGS);
  } catch (error) {
    const code = errorCodeOf(error);
    return code === "ENOENT" || code === "EISDIR" ? "absent" : "unreadable";
  }
  try {
    if (!(await handle.stat()).isFile()) return "absent";
    const { createInterface } = await import("readline");
    const lines = createInterface({ input: handle.createReadStream() });
    for await (const line of lines) {
      if (markers.some((marker) => (line as string).includes(marker))) {
        lines.close();
        return "some";
      }
    }
    return "none";
  } catch {
    return "unreadable";
  } finally {
    await handle.close().catch(() => { });
  }
}

async function isPlainFileEverywhere(filePath: string): Promise<boolean> {
  if (process.platform !== "win32") return true;
  try {
    return (await fsPromises.lstat(filePath)).isFile();
  } catch {
    return false;
  }
}

/** 除本工作区外恰好只有一份会话文件（原始符号: Zor @120516） */
async function singleCopyOutsideWorkspace(
  storeDirs: string[],
  fileName: string,
  seen: Set<string>,
  scan: (path: string, markers?: string[]) => Promise<"some" | "none" | "absent" | "unreadable">,
): Promise<boolean> {
  let copies = 0;
  for (const dir of storeDirs) {
    const filePath = path.join(dir, fileName);
    if (seen.has(filePath)) continue;
    if (!(await isPlainFileEverywhere(filePath))) continue;
    if ((await scan(filePath, ['"type":"user"', '"type":"assistant"'])) === "some") {
      copies++;
      if (copies > 1) return false;
    }
  }
  return copies === 1;
}

/**
 * 会话可恢复性预检（原始符号: uqe @120478）。
 * 在 project/worktree 目录与各 store 目录里找 <sessionId>.jsonl：
 * project/worktree 命中即可恢复；store 里恰好一份也可恢复；否则不可恢复（stub）。
 * 目录枚举（原始 fu/pc/If）由注入的 sessionPathHelpers 提供。
 */
export async function checkSessionResumable(
  sessionId: string,
  sessionCwd: string | undefined,
  customProjectsDir: string | undefined,
  helpers: {
    workspacePathFor(cwd: string | undefined): Promise<string>;
    worktreeDirsFor(workspace: string): Promise<string[]>;
    siblingRootsFor(workspace: string): Promise<string[]>;
    storeDirsFor(projectsDir: string): Promise<string[]>;
  },
  projectsRoot: string,
): Promise<ResumableCheck> {
  if (isSessionId(sessionId) === null) return { resumable: true, foundIn: "unverified" };
  const root = customProjectsDir ?? projectsRoot;
  let storeDirs: string[];
  try {
    storeDirs = await helpers.storeDirsFor(root);
    // [还原省略] 原始在 readdir 失败时返回 unverified
    if (storeDirs.length === 0 && !(await hasAnyEntry(root))) return { resumable: true, foundIn: "unverified" };
  } catch {
    return { resumable: true, foundIn: "unverified" };
  }
  const workspace = await helpers.workspacePathFor(sessionCwd);
  const fileName = `${sessionId}.jsonl`;
  const seen = new Set<string>();
  let stubSeen = false;
  for (const dir of await helpers.worktreeDirsFor(workspace)) {
    const filePath = path.join(dir, fileName);
    seen.add(filePath);
    const found = await scanSessionFileForFrameTypes(filePath);
    if (found === "some" || found === "unreadable") return { resumable: true, foundIn: "project" };
    stubSeen ||= found === "none";
  }
  for (const parent of await helpers.siblingRootsFor(workspace)) {
    if (parent === workspace) continue;
    for (const dir of await helpers.worktreeDirsFor(parent)) {
      const filePath = path.join(dir, fileName);
      seen.add(filePath);
      const found = await scanSessionFileForFrameTypes(filePath);
      if (found === "some" || found === "unreadable") return { resumable: true, foundIn: "worktree" };
    }
  }
  if (await singleCopyOutsideWorkspace(storeDirs, fileName, seen, scanSessionFileForFrameTypes)) {
    return { resumable: true, foundIn: "store" };
  }
  return { resumable: false, stub: stubSeen };
}

/** 目录是否可枚举（用于 storeDirs 为空时区分"空 store"与"读不到"） */
async function hasAnyEntry(root: string): Promise<boolean> {
  try {
    await fsPromises.readdir(root);
    return true;
  } catch {
    return false;
  }
}

/** remoteControlAtStartup 分层解析（原始符号: pqe @120552） */
export function resolveRemoteControlAtStartup(
  layers: Array<{ source: string; settings?: Record<string, unknown> }> | undefined,
  value: boolean | undefined,
  sameProject = false,
): boolean | undefined {
  if (!layers) return;
  const bySource = (source: string) => layers.find((layer) => layer.source === source)?.settings;
  const userSettings = bySource("userSettings");
  if (
    (!sameProject && bySource("projectSettings")?.remoteControlAtStartup === false) ||
    bySource("localSettings")?.remoteControlAtStartup === false
  ) {
    return false;
  }
  const policy = bySource("policySettings")?.remoteControlAtStartup;
  if (typeof policy === "boolean") return policy;
  const user = userSettings?.remoteControlAtStartup;
  return typeof user === "boolean" ? user : value;
}

/** 帧裁剪（原始符号: fqe @120566；eir 计数信封） */
export function cropFramesAfterCount(frames: unknown[], after: unknown): { frames: unknown[]; from?: number } {
  if (
    typeof after !== "object" ||
    after === null ||
    typeof (after as { count?: unknown }).count !== "number" ||
    typeof (after as { uuid?: unknown }).uuid !== "string"
  ) {
    return { frames };
  }
  const { count, uuid } = after as { count: number; uuid: string };
  if (count <= 0 || count > frames.length || (frames[count - 1] as { uuid?: unknown } | undefined)?.uuid !== uuid) {
    return { frames };
  }
  return { frames: frames.slice(count), from: count };
}

/* ------------------------- 杂项校验（原始 122467 区间外引用） ------------------------- */

/** 合法的折叠面板区（原始 zAe 的解析由注入完成；此处仅做形状守卫） */

/** open_terminal 协作 tmux 会话白名单（原始符号: l5e @122537 附近） */
const COLLAB_TMUX_RE = /^claude-collab-[a-z0-9]{1,16}$/;
function isOpenCollaboratorTmuxRequest(request: { executable?: unknown; args?: unknown; cwd?: unknown }): boolean {
  const { executable, args, cwd } = request;
  return (
    executable === "tmux" &&
    Array.isArray(args) &&
    args.length === 3 &&
    args[0] === "new-session" &&
    args[1] === "-s" &&
    typeof args[2] === "string" &&
    COLLAB_TMUX_RE.test(args[2]) &&
    cwd === undefined
  );
}

/** sandbox 设置编辑解析（原始符号: a5e @122546 附近） */
const SANDBOX_MODES = new Set(["auto-allow", "regular", "disabled"]);
function parseSandboxEdit(edit: unknown): Record<string, unknown> | null {
  if (typeof edit !== "object" || edit === null || Array.isArray(edit)) return null;
  const parsed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(edit as Record<string, unknown>)) {
    if (key === "mode" && typeof value === "string" && SANDBOX_MODES.has(value)) parsed.mode = value;
    else if (key === "allowUnsandboxedCommands" && typeof value === "boolean") parsed.allowUnsandboxedCommands = value;
    else if (key === "excludeCommand" && typeof value === "string" && value.trim() !== "" && value.length <= 1000) parsed.excludeCommand = value.trim();
    else return null;
  }
  return Object.keys(parsed).length === 0 ? null : parsed;
}

/** 分支名校验（原始符号: Ls @856，全文还原） */
function isValidBranchName(branch: string): boolean {
  if (!branch || branch.startsWith("-") || branch.startsWith("/")) return false;
  if (branch.includes("..")) return false;
  if (branch.split("/").some((part) => part === "." || part === "")) return false;
  return /^[a-zA-Z0-9/._+@-]+$/.test(branch);
}

/** 环境开关的假值判定（原始符号: Za @850） */
function isFalsyEnv(value: unknown): boolean {
  if (value === undefined) return false;
  if (typeof value === "boolean") return !value;
  const text = String(value).toLowerCase().trim();
  return ["0", "false", "no", "off"].includes(text);
}

/* ------------------------- settings.json 读写（原始 kx/txe/Rx） ------------------------- */

/** settings.json 读取（原始符号: kx @52478） */
async function readSettingsFileFromDisk(filePath: string, mode: "empty" | "reject" = "empty"): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await fsPromises.readFile(filePath, "utf-8");
  } catch (error) {
    if (errorCodeOf(error) === "ENOENT" && mode === "empty") return {};
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Error(`Settings file is not valid JSON: ${filePath}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw Error(`Settings file is not a JSON object: ${filePath}`);
  }
  return parsed as Record<string, unknown>;
}

/** settings.json 合并写（原始符号: txe @52447；原子落盘走注入） */
/** settings 写盘串行链（原始 exe 模块级链） */
let settingsWriteChainModule: Promise<void> = Promise.resolve();

async function writeSettingsFileMerge(
  filePath: string,
  updates: Record<string, unknown>,
  io: { read: typeof readSettingsFileFromDisk; atomicWrite: (path: string, content: string) => Promise<void>; stillWanted: () => boolean },
): Promise<Record<string, unknown> | undefined> {
  const job = settingsWriteChainModule.then(async () => {
    const current = await io.read(filePath);
    if (!io.stillWanted()) return;
    for (const [key, value] of Object.entries(updates)) {
      if (value === null) delete current[key];
      else current[key] = value;
    }
    await fsPromises.mkdir(path.dirname(filePath), { recursive: true });
    if (!io.stillWanted()) return;
    await io.atomicWrite(filePath, JSON.stringify(current, null, 2) + "\n");
    return current;
  });
  settingsWriteChainModule = job.then(
    () => { },
    () => { },
  );
  return job;
}

/** 用户 settings 里的 env 值（原始符号: Rx @52495） */
function settingsEnvironmentValue(settings: Record<string, unknown>, name: string): string | undefined {
  const env = settings.env;
  if (typeof env !== "object" || env === null) return;
  const value = Reflect.get(env, name);
  return typeof value === "string" ? value : undefined;
}

/* ------------------------------------------------------------------ */
/* CliBridgeManager                                                    */
/* ------------------------------------------------------------------ */

/** 通道条目（原始 launchClaude 里的 re 对象） */
export interface BridgeChannelEntry {
  in: PushStream<unknown>;
  query: SdkQueryLike;
  pid: Promise<number>;
  resolvePid: (pid: number) => void;
  sessionId: string | undefined;
  cwd: string;
  cliViaProcessWrapper: boolean;
  vscodeMcpServer: unknown;
  mcpServers: Record<string, unknown>;
  mcpServersQueue: Promise<void>;
  chromeMcpState: Record<string, unknown>;
  chromeToolsAutoAllowed: boolean;
  chromeOperations: Promise<unknown>;
  chromePinSent: boolean;
  browserDisconnectNoticePending: boolean;
  debuggerMcpState: Record<string, unknown>;
  jupyterMcpState: Record<string, unknown>;
  remoteControlState: Record<string, unknown>;
  remoteControlStartup?: "seeded" | "decided";
  remoteControlToggleToken?: Record<string, unknown>;
  remoteControlAvailable?: unknown;
  turnComplete: boolean;
  atRest: boolean;
  restartAtTurnBoundary: boolean;
  outstandingSendUuids: string[];
  runningBackgroundTasks: number;
  queuedCommandUuids: Set<string>;
  sessionTotalsReads: number;
  sessionTotalsDelivered: number;
  sessionTotalsIneligibleEpoch?: number;
  turnsCompleted: number;
  responseTiming: ResponseTiming;
  openUserPromptSubmitHooks: Set<string>;
  userPromptSubmitHooksShown: number;
  engineSurface?: { dispose(): void; noteStreamMessage(frame: CliFrame): void; noteCapabilities(capabilities: unknown): void; handle(request: unknown, signal?: unknown): unknown };
  heldTitle?: { sessionId: string; title: string };
  browserInstructionsDisabled?: boolean;
  surveyFollowupBox?: unknown;
  feedbackMode?: unknown;
  outputStyles?: unknown;
}

/** spawn 出来的 SDK query 会话的最小面（原始 uWe 产物） */
export interface SdkQueryLike {
  [Symbol.asyncIterator](): AsyncIterator<unknown>;
  claudeAuthenticate?(claudeAi: boolean): Promise<unknown>;
  claudeOAuthWaitForCompletion?(): Promise<unknown>;
  claudeOAuthCallback?(code: string, state: string): Promise<unknown>;
  initializationResult(): Promise<{ pid?: number; account?: { apiProvider?: string; email?: string; organization?: string }; analytics_disabled?: boolean; current_permission_mode?: string; permission_mode_from_default_fallback?: boolean; auto_default_nudge?: unknown; remote_control_available?: unknown; remote_control_auto_enable?: boolean; remote_control_auto_on_by_default?: boolean; remote_control_policy_lock_reason?: string; claude_in_chrome_prompt_disabled?: boolean; claude_in_chrome_at_startup?: boolean; feedback_survey_config?: unknown; feedback_mode?: unknown; survey_followup_box?: unknown; available_output_styles?: unknown; user_output_styles_dir?: string; capabilities?: unknown; models?: unknown; unavailable_models?: unknown } & Record<string, unknown>>;
  return(): Promise<unknown>;
  interrupt(): Promise<unknown>;
  getSettings(): Promise<Record<string, unknown> & { applied?: unknown; sources?: Array<{ source: string; settings?: Record<string, unknown> }>; effective?: Record<string, unknown>; remote_control_policy_lock_reason?: string }>;
  applyFlagSettings(settings: Record<string, unknown>): Promise<unknown>;
  updateSettings(source: string, settings: Record<string, unknown>): Promise<unknown>;
  setMcpServers(servers: Record<string, unknown>): Promise<{ errors?: Record<string, string> }>;
  mcpServerStatus(): Promise<Array<{ name: string; config?: Record<string, unknown> }>>;
  toggleMcpServer(name: string, enabled: boolean): Promise<unknown>;
  reconnectMcpServer(name: string): Promise<unknown>;
  mcpAuthenticate(name: string): Promise<{ error?: string; authUrl?: string; requiresUserAction?: boolean }>;
  mcpClearAuth(name: string): Promise<{ error?: string }>;
  mcpSubmitOAuthCallbackUrl(name: string, callbackUrl: string): Promise<{ error?: string } | undefined>;
  setMcpPermissionModeOverride(server: string, mode: string | null): Promise<unknown>;
  getChromeBrowsers(): Promise<{ browsers: Array<{ name?: string; deviceId?: string }> }>;
  selectChromeBrowser(deviceId: string): Promise<{ name?: string }>;
  getChromeDialog(): Promise<Record<string, unknown> & { enabled_by_default?: boolean; at_startup?: boolean }>;
  getSandboxDialog(): Promise<Record<string, unknown> & { mode?: string; unsandboxed_fallback?: boolean; excluded_commands?: string[] }>;
  getMemoryDialog(): Promise<Record<string, unknown> & { memories?: Array<Record<string, unknown>>; folders?: Array<{ kind?: string; path?: string }>; auto_memory?: { enabled?: boolean }; auto_dream?: { enabled?: boolean } }>;
  getSkillsDialog(): Promise<{ skills?: Array<{ name?: string; state?: string }> }>;
  getHooksListing(): Promise<Record<string, unknown>>;
  getTaskOutput(taskId: string): Promise<{ output: string; total_bytes: number; truncated: boolean }>;
  stopTask(taskId: string): Promise<unknown>;
  backgroundTasks(call: string): Promise<boolean>;
  getContextUsage(): Promise<unknown>;
  usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET(options?: { skipBehaviors?: boolean }): Promise<Record<string, unknown>>;
  askSideQuestion(question: string, options: { signal: AbortSignal; history?: Array<{ question: string; response: string; fallback_notice?: string }> }): Promise<{ response: string; synthetic?: boolean; refusalFallback?: { content: string } } | null>;
  generateSessionTitle(description: string, options: { persist: boolean }): Promise<string>;
  messageRated(input: Record<string, unknown>): Promise<unknown>;
  submitFeedback(description: string, options: Record<string, unknown>): Promise<Record<string, unknown>>;
  submitSurveyFeedback(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  renameSession(title: string, sessionId: string): Promise<unknown>;
  setPermissionMode(mode: string): Promise<unknown>;
  setMaxThinkingTokens(tokens: number, display?: string | null): Promise<unknown>;
  reloadPlugins(): Promise<{ commands?: unknown; error_count?: number }>;
  reloadOutputStyles(): Promise<{ available_output_styles?: unknown }>;
  rewindFiles(userMessageId: string, options: { dryRun: boolean }): Promise<Record<string, unknown>>;
  getPlan(): Promise<{ exists: boolean; content?: string; path?: string }>;
  enableRemoteControl(enable: boolean): Promise<{ session_url?: string; connect_url?: string; bridge_epoch?: unknown }>;
  listPermissionRules(): Promise<{ state: { rules: Array<{ behavior: string; source: string; rule: string }> } }>;
  exportConversation(): Promise<{ text: string; default_filename: string }>;
  getStatus(): Promise<{ sections: unknown }>;
  getMemoryDialogQuery?(): never;
}

/** 出站消息（原始 this.send 的载荷） */
export type OutboundMessage = Record<string, unknown>;

/** 鉴权管理器在基类用到的面 */
export interface BridgeAuthManagerLike {
  setCliApiProviderWaiter(waiter: () => Promise<void>): void;
  getAuthHeaders(): Promise<Record<string, string> | undefined> | Record<string, string> | undefined;
  getAuthHeadersWithoutRefresh?(): Promise<Record<string, string> | "expired" | undefined>;
  getAuthStatus?(): unknown;
  statusForWebview(status: unknown): { authMethod?: string; email?: string | null; subscriptionType?: string | null; organizationSignIn?: boolean } | undefined;
  isThirdPartyProvider(): boolean;
  readsAsThirdParty(): boolean;
  isAuthLoginDisabled(): boolean;
  noteCliApiProvider(provider: string | undefined, notOtherFolder?: boolean): boolean;
  noteRecordedApiProvider(provider: string): boolean;
  retireRecordedReport(): boolean;
  clearCliApiProvider(): void;
  hasClaudeAiOAuthBearer(): boolean;
  cliOnStoredClaudeAiLogin(input: { answered: boolean; status: unknown }): boolean;
  cliStatusNamesClaudeAiLogin(status: unknown): boolean;
  planTierForTelemetry(): unknown;
  getOrganizationUUID?(): string | undefined;
  fetchOrganizationUUID?(): Promise<string | undefined>;
  isNonessentialTrafficDisabled?(): boolean;
  skipsAuthLogin(): boolean;
}

/** 基类用到的设置面（原始 n=settings） */
export interface BridgeSettingsLike {
  getAllowDangerouslySkipPermissions(): boolean | undefined;
  getThinkingLevel(): string | undefined;
  getInitialPermissionMode(): string | undefined;
  getUseCtrlEnterToSend(): boolean | undefined;
  getScrollToBottomOnSend(): boolean | undefined;
  getShowMessageTimestamps(): boolean | undefined;
  getFocusView(): string | boolean | undefined;
  getSpellcheckEnabled(): boolean | undefined;
  getSpellcheckUserWords(): unknown;
  getSpinnerVerbsConfig(): unknown;
  getCollapsedPanelSections(): unknown;
  setCollapsedPanelSections(value: unknown): unknown;
  getSessionListFilter(): unknown;
  setSessionListFilter(value: unknown): unknown;
  getSessionGroups(): unknown;
  setSessionGroups(value: unknown): unknown;
  getArchivedSessionIds(): Iterable<string>;
  archiveSession?(sessionId: string): Promise<void>;
  unarchiveSessions?(sessionIds: string[]): Promise<void>;
  unarchiveSession(sessionId: string): Promise<void>;
  getAutoArchiveInactiveDays?(): number | undefined;
  getSessionUnarchiveTimes?(): Record<string, number>;
  getSessionPermissionModes(): Record<string, string>;
  setSessionPermissionMode(sessionId: string, mode: string): Promise<void>;
  clearSessionPermissionMode(sessionId: string): Promise<void>;
  moveSessionPermissionMode(from: string, to: string, options: { bypassBarredByHost: boolean }): Promise<void>;
  setPermissionMode(mode: string): Promise<void>;
  setThinkingLevel(level: string): Promise<void>;
  setFocusView(enabled: unknown): Promise<void>;
  getSessionSectionCollapseState(): unknown;
  setSessionSectionCollapseState(value: unknown): Promise<void>;
  archiveSessions?(sessionIds: string[]): Promise<void>;
  getSessionBookmarks?(sessionId: string, transcript: { transcript(): Promise<string> }): Promise<unknown>;
  updateSessionBookmark?(sessionId: string, uuid: string, bookmark: unknown, transcript: { transcript(): Promise<string> }): Promise<unknown>;
  getBookmarkedResponses?(sessionId: string, uuids: unknown, transcript: { transcript(): Promise<string> }): Promise<unknown>;
}

/** 鉴权探针的启动失败原因（原始 noteCliStartError 的输入） */
export interface CliStartFailure {
  reason: string;
  cause: "program" | "wrapper" | "folder" | "answer";
}

/** spawn 出的初始化应答（原始 onInitialized 的参数） */
type InitializeResultLike = {
  pid?: number;
  account?: { apiProvider?: string; email?: string; organization?: string };
  analytics_disabled?: boolean;
  remote_control_auto_enable?: unknown;
  remote_control_auto_connect_default?: unknown;
  remote_control_available?: unknown;
  remote_control_auto_on_by_default?: unknown;
  ide_rc_auto_enable_gate?: unknown;
} & Record<string, unknown>;

/** 启动失败原因（原始 DD @52700：取错误上的 startupFailureReason 字符串属性） */
function startupFailureReasonOf(error: unknown): string | undefined {
  try {
    return errorStringProperty(error, "startupFailureReason");
  } catch {
    return;
  }
}

/**
 * CLI 桥接基类（原始符号: Dm @122562）。
 * 职责：spawn/复用 claude CLI 子进程为 channel、把 webview 请求分发到对应
 * 子进程或本地能力、维护鉴权/配置/遥测缓存。UI 与 spawn 交由子类实现。
 */
/* 有意添加(非原版):供应商管理请求的 wire 形状别名。 */
type ProviderSettingsWireConfig = import("../modelProviders/index").ProviderConfigObject;
type ModelSelectionWire = import("../modelProviders/index").ModelSelection;

export abstract class CliBridgeManager {
  cwd: string;
  logger: { log(message: string, ...rest: unknown[]): void; warn(message: string, ...rest: unknown[]): void; error(message: string, ...rest: unknown[]): void };
  settings: BridgeSettingsLike;
  openNewInTab: boolean;
  showTerminalBanner: boolean;
  experimentGates: Record<string, unknown>;
  authManager: BridgeAuthManagerLike;
  channels = new Map<string, BridgeChannelEntry>();
  usageReadTimeoutMs = USAGE_READ_TIMEOUT_MS;
  pluginReloadTimeoutMs = PLUGIN_RELOAD_TIMEOUT_MS;
  pendingChannels = new Map<string, PendingChannel>();
  acceptedHeldSessions = new Set<string>();
  pendingChannelOps = new Map<string, Array<(entry: unknown) => void>>();
  fromClientStream = new PushStream<unknown>();
  abortControllers = new Map<string, AbortController>();
  config: Promise<Record<string, unknown>> | undefined;
  settledConfig: Record<string, unknown> | undefined;
  configFromSeed = false;
  lastLaunchCwd: string | undefined;
  lastRemoteControlStartupVerdict: boolean | undefined;
  shutDown = false;
  commandsPushTimer: ReturnType<typeof setTimeout> | undefined;
  commandsPushOwed = false;
  configResolver: ConfigResolver | undefined;
  configEpoch = 0;
  launchCount = 0;
  modelListsLaunchSeq = 0;
  configCwd: string | undefined;
  showReviewUpsellBanner: boolean | undefined;
  stampReplayedNarrationHints = false;
  feedbackSurveyConfig: unknown;
  remoteControlAutoEnableDefault: unknown;
  remoteControlAutoConnectDefault: unknown;
  remoteControlAvailable: unknown;
  outstandingRequests = new Map<string, { resolve: (value: unknown) => void; reject: (error: unknown) => void }>();
  clientInitImpliesFreshClient = false;
  mcpConfigManager: McpConfigManagerLike;
  hooksConfigManager: { edit(input: unknown, cwd: string): Promise<void> };
  permissionRulesConfigManager: { edit(input: unknown, cwd: string): Promise<{ warnings: unknown[]; stored: string[]; stopped?: string }> };
  memorySettingsConfigManager: EditConfigManagerLike;
  skillOverridesConfigManager: EditConfigManagerLike;
  chromeSettingsConfigManager: EditConfigManagerLike;
  sandboxSettingsConfigManager: EditConfigManagerLike;
  designLoginManager: DesignLoginManagerLike;
  designLoginRuns = new Map<string, DesignLoginRun>();
  memorySettingReadAttempts = 14;
  pluginManager: PluginManagerLike;
  teleportService: TeleportService;
  cachedCurrentRepo: { owner: string; name: string } | undefined;
  activeOAuthQuery: { claudeAuthenticate(claudeAi: boolean): Promise<unknown>; claudeOAuthWaitForCompletion(): Promise<unknown>; claudeOAuthCallback(code: string, state: string): Promise<unknown> } | null = null;
  pendingLogin: PendingLogin | null = null;
  cachedCliAuthStatus: unknown;
  cachedCliAuthStatusFetched = false;
  cliStartFailure: CliStartFailure | undefined;
  cliStartChangePushed = false;
  cachedForcedLoginMethod: string | undefined;
  cachedGatewaySignInOffered = false;
  cachedCliAllowsTelemetry: boolean | undefined;
  cachedCliProjectsDirectory: string | undefined;
  cachedCliOrganizationName: string | undefined;
  signInHosts = new WeakSet<object>();
  directTelemetryProbe: Promise<void> | null = null;
  directTelemetryEventualProbe: Promise<void> | null = null;
  cliAuthStatusFetch: Promise<unknown> | null = null;
  cachedUserSettings: Record<string, unknown> = {};
  userSettingsCacheHome: string | undefined;
  ctrlJInsertsNewline = true;
  chatKeybindingsReads = 0;
  chatKeybindingsLoad: Promise<void> = Promise.resolve();
  chatKeybindingsAwaited = false;
  chatKeybindingsAnswered = false;
  initialUserSettingsLoad: Promise<unknown>;
  hooksWordKeeps: Promise<void> = Promise.resolve();
  cachedClaudeSettings: Record<string, unknown> | undefined;
  stopFollowingConfigHome: () => void;
  knownRemoteControlAtStartup: boolean | undefined | "unread" = "unread";
  remoteControlAtStartupApplyChain: Promise<void> = Promise.resolve();
  remoteControlAtStartupFlipCount = 0;
  chromeSettingFlipCount = 0;
  latestChromeSetting: boolean | undefined;
  onChromeEnabledByDefaultChanged: ((enabled: boolean) => void) | undefined;
  onClientInit: (() => void) | undefined;
  onWebviewFocused: (() => void) | undefined;
  onCliVerdict: ((verdict: { apiProvider: string; analyticsDisabled?: boolean }) => void) | undefined;
  onRecordedReportRetired: (() => void) | undefined;
  peerStartupSeed: ((cwd: string) => { config: Record<string, unknown>; cwd: string; remoteControlStartup?: boolean } | undefined) | undefined;
  storedStartupConfig: { read(cwd: string): Record<string, unknown> | undefined; keep(config: Record<string, unknown>, cwd: string): void; forget(): void; invalidate(): void } | undefined;
  sessionHoldForSweep: (() => boolean) | undefined;
  onSessionsAutoArchived: ((sessionIds: string[]) => void) | undefined;
  onSessionsListed: ((sessions: Array<{ id: string; title?: string; firstPrompt?: string }>) => void) | undefined;
  onSessionRenamed: ((sessionId: string, title: string, fromCli?: boolean) => void) | undefined;
  onClaudeProcessIdKnown: ((pid: number) => void) | undefined;
  onOwnProcessSpawned: ((pid: number) => void) | undefined;
  onChannelSessionsChanged: (() => void) | undefined;
  onRemoteControlAtStartupChanged: ((value: boolean) => void) | undefined;
  onOpenAccountUsage: (() => Promise<void> | void) | undefined;
  onReloadPluginsInPeers: (() => Promise<Array<{ reloaded: number; failed: number; errorCount: number }>>) | undefined;
  onRateLimitWindows = (windows: unknown) => this.sendPanelUsageUpdate(windows);
  onSessionTotals = (sessionId: string, totals: unknown) => { };
  remoteControlHostHeldElsewhere: ((sessionId: string, remoteSessionId: string) => Promise<boolean | undefined>) | undefined;
  sessionListLoadTimeoutMs = 15000;
  resumePrecheckBudgetMs = 3000;
  memoryFileSizeLimit = 1048576;
  openedMemoryFiles = new Map<string, Map<string, { identity: { dev: number; ino: number } }>>();
  spawnFailureReported = false;
  heldDirectEvents = 0;
  heldDirectEventsNoAnswer: Array<{ eventName: string; metadata: unknown; occurredAt: Date }> = [];
  countedDroppedAttempts = new WeakSet<object>();
  pendingSessionUsage: Array<{ eventName: string; eventData: unknown; sessionId: string | undefined }> = [];
  initializedChannelIds: string[] = [];
  closedProcesses = new Map<number, { sessionId: string | undefined; token: string | undefined; closedAt: number; started: boolean }>();
  claudeProcesses = new Map<number, string | undefined>();
  sideQuestionControllers = new Map<string, AbortController>();
  bookmarkRequests: Promise<unknown> = Promise.resolve();
  lastAppliedFocusView: unknown;
  browserJoinWaitMs = 10000;
  browserChecksRunning = new WeakSet<object>();
  deps: CliBridgeDeps;
  get includeProgrammaticSessions(): boolean {
    return true;
  }

  static DIRECT_TELEMETRY_VERDICT_WAIT_MS = 5000;
  static MAX_HELD_DIRECT_EVENTS = 16;
  static SIDE_QUESTION_TIMEOUT_MS = 300000;

  constructor(
    cwd: string,
    logger: CliBridgeManager["logger"],
    settings: BridgeSettingsLike,
    openNewInTab: boolean,
    showTerminalBanner: boolean,
    experimentGates: Record<string, unknown>,
    authManager: BridgeAuthManagerLike,
    meta: { userAgent: string; platform: string },
    deps?: Partial<CliBridgeDeps>,
  ) {
    this.cwd = cwd;
    this.logger = logger;
    this.settings = settings;
    this.openNewInTab = openNewInTab;
    this.showTerminalBanner = showTerminalBanner;
    this.experimentGates = experimentGates;
    this.authManager = authManager;
    // [缺省装配] 把实例交给 resolveDeps：缺省工厂需要 logger 与 getClaudeBinary
    // （原版 Dm 构造器 @122649 直接 `new IX(t, () => this.getClaudeBinary())`，t = logger）。
    this.deps = resolveDeps(deps, this);
    this.mcpConfigManager = this.deps.createMcpConfigManager();
    this.hooksConfigManager = this.deps.createHooksConfigManager();
    this.permissionRulesConfigManager = this.deps.createPermissionRulesConfigManager();
    this.memorySettingsConfigManager = this.deps.createMemorySettingsConfigManager();
    this.skillOverridesConfigManager = this.deps.createSkillOverridesConfigManager();
    this.designLoginManager = this.deps.createDesignLoginManager();
    this.chromeSettingsConfigManager = this.deps.createChromeSettingsConfigManager();
    this.sandboxSettingsConfigManager = this.deps.createSandboxSettingsConfigManager();
    this.pluginManager = this.deps.createPluginManager();
    this.teleportService = new TeleportService(
      authManager as TeleportServiceDeps["authManager"],
      logger,
      this.cwd,
      meta,
      () => this.experimentGates.tengu_ccr_v2_session_crud_cli === true,
      () => this.workspaceGitRefusal(),
      {
        apiBaseUrl: () => this.deps.apiBaseUrl(),
        httpClient: this.deps.httpClient,
        normalizeGitOrigin: (url) => this.deps.normalizeGitOrigin(url),
        runGit: async (args) => this.deps.runGit(args, { cwd: this.cwd, env: this.deps.gitEnvFor("network"), timeout: GIT_READ_TIMEOUT_MS, windowsHide: false }),
        workspaceGitRefusal: () => this.workspaceGitRefusal(),
      },
    );
    authManager.setCliApiProviderWaiter(() => this.awaitCurrentEpochCliAuthStatusProbe());
    this.initialUserSettingsLoad = this.loadUserSettings().then(
      (settings) => {
        if (settings !== undefined && this.knownRemoteControlAtStartup === "unread") {
          this.knownRemoteControlAtStartup = typeof settings.remoteControlAtStartup === "boolean" ? settings.remoteControlAtStartup : undefined;
        }
      },
      (error) => this.logger.error(`Failed to load settings.json: ${error}`),
    );
    this.syncChatKeybindingsFromDisk();
    this.checkpointBusyGuard = () => this.hasBusyChannel();
    getSharedCheckpointReviewStore().setBusyGuard(this.checkpointBusyGuard);
    this.stopFollowingConfigHome = this.deps.followConfigHome(() => this.followMovedConfigHome());
    // 泵循环体外层的流错误(非单条消息错误)也要接住:否则成为未处理拒绝,排障无归因。
    this.readFromClient().catch((error) => this.logger.error(`Client message pump stopped: ${error}`));
    try {
      // load 是 async(缺省实现即 async 函数):同步 try/catch 拦不住它的 rejection,
      // 启动预热失败会成为未处理拒绝且**一条日志都没有**(catch 里的 error 永远打不出来)。
      void Promise.resolve(this.deps.sessionStores.load(this.cwd, this.logger)).catch((error) => {
        this.logger.error(`Failed to load sessions at startup: ${error}`);
      });
    } catch (error) {
      this.logger.error(`Failed to load sessions at startup: ${error}`);
    }
  }

  /* -------------------------------------------------------------- */
  /* webview 消息泵（原始 fromClient/readFromClient @122692-122760）  */
  /* -------------------------------------------------------------- */

  async fromClient(envelope: unknown): Promise<void> {
    this.fromClientStream.enqueue(envelope);
  }

  private async readFromClient(): Promise<void> {
    for await (const envelope of this.fromClientStream) {
      // 泵是唯一的 webview→宿主生命线:循环体任何抛错(畸形信封、缺字段的 response 帧、
      // launchClaude 拒绝)都会终止 for-await 且无恢复机制 —— 此后所有通道的消息被静默
      // 丢弃,整个面板桥接瘫痪到 reload。逐条隔离,坏消息只损失自己。
      try {
        await this.dispatchClientMessage(envelope);
      } catch (error) {
        this.logger.error(`Error processing client message: ${errorSummary(error)}`);
      }
    }
  }

  private async dispatchClientMessage(envelope: unknown): Promise<void> {
    const message = envelope as Record<string, unknown>;
    switch (message.type) {
      case "launch_claude":
        await this.launchClaude(
          message.channelId as string,
          message.resume as string | undefined,
          message.cwd as string | undefined,
          message.permissionMode as string | undefined,
          message.thinkingLevel as string | undefined,
          message.freshStartIfUnresumable === true,
          message.resumeInterruptedTurn === true,
          message.waitForHolderToLetGo === true,
          message.openedHereAnyway === true,
        );
        break;
      case "open_held_session": {
        const pending = this.pendingChannels.get(message.channelId as string);
        if (pending?.answerHeldElsewhere) pending.answerHeldElsewhere(true);
        else if (pending) pending.openHereChosen = true;
        break;
      }
      case "close_channel":
        this.closeChannel(message.channelId as string, false);
        break;
      case "interrupt_claude":
        this.interruptClaude(message.channelId as string);
        break;
      case "start_speech_to_text":
        this.handleStartSpeechToText(message.channelId as string);
        break;
      case "stop_speech_to_text":
        this.handleStopSpeechToText(message.channelId as string);
        break;
      case "io_message":
        this.transportMessage(message.channelId as string, message.message, message.done, message.timedSend === true);
        break;
      case "request":
        this.handleRequest(message);
        break;
      case "response": {
        const requestId = message.requestId as string;
        const handler = this.outstandingRequests.get(requestId);
        if (handler) {
          const response = message.response as { type?: string; error?: unknown } | undefined;
          if (!response || typeof response !== "object") {
            // 缺 response 字段的畸形帧:显式让挂起的请求失败,而不是留着 promise 永不决议。
            handler.reject(Error("Malformed response from client: missing response payload"));
          } else if (response.type === "error") handler.reject(Error(String(response.error)));
          else handler.resolve(response);
        } else this.logger.warn(`No handler for response with requestId: ${requestId}`);
        break;
      }
      case "cancel_request":
        this.handleCancellation(message.targetRequestId as string);
        break;
      default:
        this.logger.error(`Unknown message: ${String(message)}`);
    }
  }

  sweepClientScopedState(): void { }

  /* -------------------------------------------------------------- */
  /* 通道级查询（原始 122729-122900）                                 */
  /* -------------------------------------------------------------- */

  async getMemoryDialog(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "get_memory_dialog_response",
        dialog: await entry.query.getMemoryDialog(),
      }));
    } catch (error) {
      this.logger.error("Failed to get the memory dialog", String(error));
      return { type: "get_memory_dialog_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async getStatus(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "get_status_response",
        sections: (await entry.query.getStatus()).sections,
      }));
    } catch (error) {
      this.logger.error("Failed to get the status", String(error));
      return { type: "get_status_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async exportConversation(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => {
        const exported = await entry.query.exportConversation();
        return {
          type: "export_conversation_response",
          text: exported.text,
          defaultFilename: exported.default_filename,
          saveAvailable: this.canOpenExportDocument(),
        };
      });
    } catch (error) {
      this.logger.error("Failed to export the conversation", String(error));
      return { type: "export_conversation_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async openExportForSaving(channelId: string, filename: unknown): Promise<unknown> {
    if (filename !== undefined && typeof filename !== "string") {
      return { type: "open_export_document_response", error: "open_export_document: malformed request" };
    }
    try {
      return await this.withChannel(channelId, async (entry) => {
        const exported = await entry.query.exportConversation();
        const base = (filename as string | undefined)?.trim().split(/[\\/]/).filter(Boolean).pop()?.replace(/:/g, "");
        const name =
          base && base !== "." && base !== ".."
            ? path.extname(base) === ""
              ? `${base}.txt`
              : base
            : exported.default_filename;
        await this.openExportDocument(exported.text, name, entry.cwd);
        return { type: "open_export_document_response" };
      });
    } catch (error) {
      this.logger.error("Failed to open the export", String(error));
      return { type: "open_export_document_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async getChromeBrowsers(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => {
        const { browsers } = await entry.query.getChromeBrowsers();
        const previous = entry.chromeMcpState;
        if (channelId && browsers.length > 0 && previous.status === "connected") {
          entry.chromeMcpState = { status: "connected" };
          if (previous.noBrowsers) this.pushChannelStateUpdate(channelId);
        }
        return { type: "get_chrome_browsers_response", browsers };
      });
    } catch (error) {
      this.logger.error("Failed to list Chrome browsers", String(error));
      return { type: "get_chrome_browsers_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async selectChromeBrowser(channelId: string, deviceId: unknown): Promise<unknown> {
    if (typeof deviceId !== "string" || deviceId === "" || deviceId.length > 500) {
      return { type: "select_chrome_browser_response", error: "Not a browser choice." };
    }
    try {
      return await this.withChannel(channelId, async (entry) => {
        const { name } = await entry.query.selectChromeBrowser(deviceId);
        return { type: "select_chrome_browser_response", ...(name !== undefined && { name }) };
      });
    } catch (error) {
      this.logger.error("Failed to select a Chrome browser", String(error));
      return { type: "select_chrome_browser_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async getChromeDialog(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "get_chrome_dialog_response",
        dialog: await entry.query.getChromeDialog(),
      }));
    } catch (error) {
      this.logger.error("Failed to get the Chrome dialog", String(error));
      return { type: "get_chrome_dialog_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async applyChromeEnabledByDefaultFromPeer(enabled: boolean): Promise<void> {
    await this.applyChromeSettingToOpenSessions(enabled);
  }

  async applyChromeSettingToOpenSessions(enabled: boolean, options?: { channelId?: string; atStartup?: boolean }): Promise<void> {
    this.chromeSettingFlipCount++;
    this.latestChromeSetting = enabled;
    if (enabled && !this.isBrowserIntegrationSupported()) return;
    await Promise.all(
      [...this.channels.entries()].map(([channelId, entry]) =>
        this.applyChromeSettingToSession(channelId, entry, enabled, options?.channelId === channelId ? options.atStartup : undefined),
      ),
    );
  }

  /** 单会话应用 Chrome 设置（原始符号: applyChromeSettingToSession @122842） */
  private async applyChromeSettingToSession(channelId: string, entry: BridgeChannelEntry, enabled: boolean, atStartup: boolean | undefined): Promise<void> {
    if (!enabled) {
      await this.disableChromeMcp(channelId, { quiet: true }).catch((error) =>
        this.logger.error(`Claude in Chrome did not disconnect when the setting turned off: ${error}`),
      );
      return;
    }
    const flips = this.chromeSettingFlipCount;
    let useAtStartup = atStartup;
    if (useAtStartup === undefined) {
      try {
        let dialog = await entry.query.getChromeDialog();
        for (let attempt = 0; attempt < this.memorySettingReadAttempts && !dialog.enabled_by_default; attempt++) {
          await sleep(300);
          dialog = await entry.query.getChromeDialog();
        }
        if (!dialog.enabled_by_default) {
          if (flips === this.chromeSettingFlipCount) {
            this.logger.warn(
              `Claude in Chrome was not connected in session ${channelId}: its Claude Code still reported "Enabled by default" as off after ${this.memorySettingReadAttempts + 1} checks.`,
            );
          }
          return;
        }
        useAtStartup = dialog.at_startup === true;
      } catch (error) {
        this.logger.warn(
          `Could not read a session's Claude in Chrome state after the setting turned on, so it was left unconnected: ${error}`,
        );
        return;
      }
    }
    if (useAtStartup && this.channels.get(channelId) === entry) {
      await this.ensureChromeMcpEnabled(channelId, { bySetting: { flips } }).catch((error) =>
        this.logger.error(`Claude in Chrome did not connect when the setting turned on: ${error}`),
      );
    }
  }

  /** Chrome 操作串行化（原始符号: runChromeOperation @122877） */
  private runChromeOperation<T>(entry: BridgeChannelEntry, operation: () => Promise<T>): Promise<T> {
    const chained = entry.chromeOperations.then(operation, operation) as Promise<T>;
    entry.chromeOperations = chained.catch(() => { });
    return chained;
  }

  async setChromeSetting(channelId: string, enabledByDefault: unknown): Promise<unknown> {
    if (typeof enabledByDefault !== "boolean") {
      return { type: "set_chrome_setting_response", error: "Not a Claude in Chrome setting edit." };
    }
    try {
      return await this.withChannel(channelId, async (entry) => {
        let stoppedReason: unknown;
        try {
          await this.chromeSettingsConfigManager.edit({ enabledByDefault }, entry.cwd);
        } catch (error) {
          if (!(error instanceof StoppedEditError)) throw error;
          this.logger.warn(`claude edit-chrome-settings was stopped before it exited; checking the dialog: ${error.message}`);
          stoppedReason = error.reason;
        }
        const matches = (dialog: { enabled_by_default?: boolean }) => dialog.enabled_by_default === enabledByDefault;
        let dialog = await entry.query.getChromeDialog();
        for (let attempt = 0; attempt < this.memorySettingReadAttempts && !matches(dialog); attempt++) {
          await sleep(300);
          dialog = await entry.query.getChromeDialog();
        }
        if (!stoppedReason || matches(dialog)) {
          this.applyChromeSettingToOpenSessions(
            enabledByDefault,
            matches(dialog) ? { channelId, atStartup: dialog.at_startup === true } : undefined,
          ).catch((error) =>
            this.logger.error(`Could not apply Claude in Chrome's "Enabled by default" change to open sessions: ${error}`),
          );
          this.onChromeEnabledByDefaultChanged?.(enabledByDefault);
        }
        return {
          type: "set_chrome_setting_response",
          dialog,
          ...(!matches(dialog) && { pending: true }),
          ...(!matches(dialog) && stoppedReason !== undefined ? { unconfirmed: stoppedReason } : {}),
        };
      });
    } catch (error) {
      this.logger.error("Failed to set the Claude in Chrome setting", String(error));
      return { type: "set_chrome_setting_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async getSandboxDialog(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "get_sandbox_dialog_response",
        dialog: await entry.query.getSandboxDialog(),
      }));
    } catch (error) {
      this.logger.error("Failed to get the sandbox dialog", String(error));
      return { type: "get_sandbox_dialog_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async setSandboxSetting(channelId: string, edit: unknown): Promise<unknown> {
    const parsed = parseSandboxEdit(edit);
    if (parsed === null) return { type: "set_sandbox_setting_response", error: "Not a sandbox settings edit." };
    try {
      return await this.withChannel(channelId, async (entry) => {
        let stoppedReason: unknown;
        try {
          await this.sandboxSettingsConfigManager.edit(parsed, entry.cwd);
        } catch (error) {
          if (!(error instanceof StoppedEditError)) throw error;
          this.logger.warn(`claude edit-sandbox-settings was stopped before it exited; checking the dialog: ${error.message}`);
          stoppedReason = error.reason;
        }
        const matches = (dialog: { mode?: string; unsandboxed_fallback?: boolean; excluded_commands?: string[] }) =>
          (parsed.mode === undefined || dialog.mode === parsed.mode) &&
          (parsed.allowUnsandboxedCommands === undefined || dialog.unsandboxed_fallback === parsed.allowUnsandboxedCommands) &&
          (parsed.excludeCommand === undefined || (dialog.excluded_commands ?? []).includes(String(parsed.excludeCommand).replace(/^["']|["']$/g, "").trim()));
        let dialog = await entry.query.getSandboxDialog();
        for (let attempt = 0; attempt < this.memorySettingReadAttempts && !matches(dialog); attempt++) {
          await sleep(300);
          dialog = await entry.query.getSandboxDialog();
        }
        return {
          type: "set_sandbox_setting_response",
          dialog,
          ...(!matches(dialog) && { pending: true }),
          ...(!matches(dialog) && stoppedReason !== undefined ? { unconfirmed: stoppedReason } : {}),
        };
      });
    } catch (error) {
      this.logger.error("Failed to set a sandbox setting", String(error));
      return { type: "set_sandbox_setting_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async setMemorySetting(channelId: string, setting: unknown, enabled: unknown): Promise<unknown> {
    if ((setting !== "autoMemoryEnabled" && setting !== "autoDreamEnabled") || typeof enabled !== "boolean") {
      return { type: "set_memory_setting_response", error: "Not a memory setting toggle." };
    }
    try {
      return await this.withChannel(channelId, async (entry) => {
        let stoppedReason: unknown;
        try {
          await this.memorySettingsConfigManager.edit({ [setting]: enabled }, entry.cwd);
        } catch (error) {
          if (!(error instanceof StoppedEditError)) throw error;
          this.logger.warn(`claude edit-memory-settings was stopped before it exited; checking the dialog: ${error.message}`);
          stoppedReason = error.reason;
        }
        const matches = (dialog: { auto_memory?: { enabled?: boolean }; auto_dream?: { enabled?: boolean } }) =>
          (setting === "autoMemoryEnabled" ? dialog.auto_memory?.enabled : dialog.auto_dream?.enabled) === enabled;
        let dialog = await entry.query.getMemoryDialog();
        for (let attempt = 0; attempt < this.memorySettingReadAttempts && !matches(dialog); attempt++) {
          await sleep(300);
          dialog = await entry.query.getMemoryDialog();
        }
        return {
          type: "set_memory_setting_response",
          dialog,
          ...(!matches(dialog) && { pending: true }),
          ...(!matches(dialog) && stoppedReason !== undefined ? { unconfirmed: stoppedReason } : {}),
        };
      });
    } catch (error) {
      this.logger.error("Failed to set a memory setting", String(error));
      return { type: "set_memory_setting_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async getSkillsDialog(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "get_skills_dialog_response",
        dialog: await entry.query.getSkillsDialog(),
      }));
    } catch (error) {
      this.logger.error("Failed to get the skills dialog", String(error));
      return { type: "get_skills_dialog_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async setSkillState(channelId: string, name: unknown, state: unknown, handles: unknown): Promise<unknown> {
    const parsedHandles = this.deps.memoryToolkit.isValidMemoryRow(handles) ? handles : null;
    if (
      typeof name !== "string" ||
      name === "" ||
      name.length > 500 ||
      (state !== "on" && state !== "name-only" && state !== "user-invocable-only" && state !== "off") ||
      parsedHandles === null
    ) {
      return { type: "set_skill_state_response", error: "Not a skill state edit." };
    }
    try {
      return await this.withChannel(channelId, async (entry) => {
        let stoppedReason: unknown;
        try {
          await this.skillOverridesConfigManager.edit({ name, state, ...(parsedHandles && { handles: parsedHandles }) }, entry.cwd);
        } catch (error) {
          if (!(error instanceof StoppedEditError)) throw error;
          this.logger.warn(`claude edit-skill-overrides was stopped before it exited; checking the rows: ${error.message}`);
          stoppedReason = error.reason;
        }
        const matches = (dialog: { skills?: Array<{ name?: string; state?: string }> }) =>
          (dialog.skills ?? []).some((skill) => skill.name === name && skill.state === state);
        let dialog = await entry.query.getSkillsDialog();
        for (let attempt = 0; attempt < this.memorySettingReadAttempts && !matches(dialog); attempt++) {
          await sleep(300);
          dialog = await entry.query.getSkillsDialog();
        }
        return {
          type: "set_skill_state_response",
          dialog,
          ...(!matches(dialog) && { pending: true }),
          ...(!matches(dialog) && stoppedReason !== undefined ? { unconfirmed: stoppedReason } : {}),
        };
      });
    } catch (error) {
      this.logger.error("Failed to set a skill state", String(error));
      return { type: "set_skill_state_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  /* -------------------------------------------------------------- */
  /* 会话标题 / design login（原始 122906-123036）                    */
  /* -------------------------------------------------------------- */

  sessionIdArrived(channelId: string, entry: BridgeChannelEntry, sessionId: string): void {
    entry.sessionId = sessionId;
    this.notifyChannelSessionsChanged();
    const opened = this.openedMemoryFiles.get(channelId);
    if (opened === undefined || channelId === sessionId) return;
    this.openedMemoryFiles.delete(channelId);
    let target = this.openedMemoryFiles.get(sessionId);
    if (target === undefined) {
      target = new Map();
      this.openedMemoryFiles.set(sessionId, target);
    }
    for (const [filePath, record] of opened) target.set(filePath, record);
  }

  openedMemoryFilesKey(channelId: string | undefined): string {
    return this.channels.get(channelId ?? "")?.sessionId ?? channelId ?? "";
  }

  async getDesignLoginDialog(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "get_design_login_dialog_response",
        dialog: await this.designLoginManager.status(entry.cwd),
      }));
    } catch (error) {
      this.logger.error("Failed to get the Claude Design sign-in state", String(error));
      return { type: "get_design_login_dialog_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async designLoginStart(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => {
        if (this.designLoginRuns.has(channelId)) {
          return {
            type: "design_login_start_response",
            start: { ok: false, message: "A Claude Design sign-in is already waiting on the browser." },
          };
        }
        const run = this.designLoginManager.signIn(entry.cwd);
        this.designLoginRuns.set(channelId, run);
        run.outcome.finally(() => {
          if (this.designLoginRuns.get(channelId) === run) this.designLoginRuns.delete(channelId);
        });
        let pages: { url: string; manualUrl: string; manualFirst: boolean };
        try {
          pages = await run.pages;
        } catch {
          return { type: "design_login_start_response", start: { ok: false, message: (await run.outcome).message } };
        }
        const url = pages.manualFirst ? pages.manualUrl : pages.url;
        try {
          await this.openURL(url);
        } catch (error) {
          this.logger.warn(`Could not open the Claude Design sign-in page: ${error}`);
        }
        return {
          type: "design_login_start_response",
          start: { ok: true, url: pages.url, manual_url: pages.manualUrl, manual_first: pages.manualFirst },
        };
      });
    } catch (error) {
      this.logger.error("The Claude Design sign-in did not start", String(error));
      return { type: "design_login_start_response", error: (error instanceof Error && error.message) || String(error) };
    }
  }

  async designLoginWait(channelId: string | undefined): Promise<unknown> {
    const run = channelId === undefined ? undefined : this.designLoginRuns.get(channelId);
    if (!run) {
      return { type: "design_login_wait_response", outcome: { ok: false, message: "No Claude Design sign-in is waiting." } };
    }
    return { type: "design_login_wait_response", outcome: await run.outcome };
  }

  async designLoginCode(channelId: string | undefined, code: unknown): Promise<unknown> {
    if (typeof code !== "string" || code.trim() === "" || code.length > 4096) {
      return { type: "design_login_code_response", error: "That is not an authorization code." };
    }
    if (!code.includes("#")) {
      return {
        type: "design_login_code_response",
        error: "Paste the whole code from the page, including the part after the #.",
      };
    }
    const run = channelId === undefined ? undefined : this.designLoginRuns.get(channelId);
    if (!run) return { type: "design_login_code_response", error: "No Claude Design sign-in is waiting for a code." };
    run.submitCode(code.trim());
    return { type: "design_login_code_response" };
  }

  async designLoginCancel(channelId: string | undefined): Promise<unknown> {
    (channelId === undefined ? undefined : this.designLoginRuns.get(channelId))?.cancel();
    return { type: "design_login_cancel_response" };
  }

  /* -------------------------------------------------------------- */
  /* 记忆文件（原始 123037-123414；安全链交注入工具箱，控制流忠实）    */
  /* -------------------------------------------------------------- */

  private get memory(): MemoryFileToolkit {
    return this.deps.memoryToolkit;
  }

  private async vettedListedMemoryFile(entry: BridgeChannelEntry, row: unknown, sessionCwd: string | undefined) {
    if (!this.memory.isValidMemoryRow(row)) throw Error(MEMORY_REFUSAL_MESSAGE);
    const spelled = row as { path: string };
    if (!path.isAbsolute(spelled.path) || this.memory.isUnsafePath(spelled.path)) {
      throw Error(`${spelled.path} is not an absolute memory file path`);
    }
    const dialog = await entry.query.getMemoryDialog();
    const memories = Array.isArray(dialog.memories) ? dialog.memories : [];
    const listed = memories.find((memory) => memory.path === spelled.path);
    const autoFolder = (dialog.folders ?? []).find((folder) => folder.kind === "auto");
    if (listed === undefined || autoFolder === undefined || autoFolder.path === undefined) {
      throw Error("This memory is no longer in Claude's list. Close and reopen the dialog to see the current memories.");
    }
    let filePath: string;
    try {
      filePath = await this.vettedExistingMemoryFile(spelled.path, sessionCwd);
    } catch (error) {
      this.logger.warn(`Memory file refused: ${String(error)}`);
      throw Error("This memory could not be checked, so nothing was done. Reload the session and try again.");
    }
    const displayable = await this.memory.displayableFolder(autoFolder.path, this.cwd, this.sessionConfigHome(), await this.workspaceRoots());
    const folderPath = displayable?.kind === "ok" ? displayable.path : null;
    if (folderPath === null || !this.memory.pathContains(autoFolder.path, spelled.path) || !filePath.startsWith(folderPath.endsWith(path.sep) ? folderPath : folderPath + path.sep)) {
      throw Error("This memory is not inside the memory folder, so it cannot be shown or changed here.");
    }
    return { listed, filePath, spelledPath: spelled.path };
  }

  private async openListedMemoryFile(filePath: string, spelledPath: string, version: unknown) {
    const handle = await fsPromises.open(filePath, "r");
    try {
      const stat = await handle.stat({ bigint: true });
      const lstat = await fsPromises.lstat(spelledPath, { bigint: true });
      if (!stat.isFile() || stat.nlink !== 1n || lstat.isSymbolicLink() || lstat.dev !== stat.dev || lstat.ino !== stat.ino) {
        throw Error("This memory is a link or is not a plain file, so it cannot be used here.");
      }
      const currentVersion = this.memory.versionOfStat(stat as never);
      if (version !== undefined && !this.memory.versionMatches(currentVersion, version)) throw new MemoryVersionMismatch();
      if (stat.size > BigInt(this.memoryFileSizeLimit)) {
        throw Error("This memory is larger than 1 MB, so it is not shown here. Open in editor shows it.");
      }
      return { handle, version: currentVersion };
    } catch (error) {
      await handle.close();
      throw error;
    }
  }

  async readMemoryFile(channelId: string, row: unknown, sessionCwd: string): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      const { filePath } = await this.vettedListedMemoryFile(entry, row, sessionCwd);
      const { handle, version } = await this.openListedMemoryFile(filePath, filePath, undefined);
      try {
        const bytes = await handle.readFile();
        try {
          return {
            type: "read_memory_file_response",
            content: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
            version,
            editable: true,
          };
        } catch {
          return { type: "read_memory_file_response", content: bytes.toString("utf8"), version, editable: false };
        }
      } finally {
        await handle.close();
      }
    });
  }

  async writeMemoryFile(channelId: string, row: unknown, sessionCwd: string, content: unknown, version: unknown): Promise<unknown> {
    if (typeof content !== "string" || !this.memory.isValidVersion(version)) throw Error(MEMORY_REFUSAL_MESSAGE);
    if (Buffer.byteLength(content, "utf8") > this.memoryFileSizeLimit) {
      throw Error("The memory is larger than 1 MB, so it was not saved. Shorten it.");
    }
    return this.withChannel(channelId, async (entry) => {
      const { filePath, spelledPath } = await this.vettedListedMemoryFile(entry, row, sessionCwd);
      const dir = path.dirname(filePath);
      const guard = await this.memory.dirGuard(dir);
      const { handle } = await this.openListedMemoryFile(filePath, spelledPath, version);
      await handle.close();
      const updated = this.memory.withFrontmatterUpdated(content, new Date().toISOString());
      try {
        await this.memory.atomicReplace(dir, path.basename(filePath), `.${crypto.randomUUID()}.tmp`, updated, guard);
      } catch (error) {
        if (error instanceof OutputStyleFolderChangedError) throw new MemoryFolderChanged();
        throw error;
      }
      const stat = await fsPromises.lstat(filePath, { bigint: true });
      for (const record of this.openedMemoryFiles.values()) {
        if (record.has(filePath)) {
          if (isSoleLinkFreeFileStat(stat)) record.set(filePath, { identity: { dev: Number(stat.dev), ino: Number(stat.ino) } });
          else record.delete(filePath);
        }
      }
      return { type: "write_memory_file_response", content: updated, version: this.memory.versionOfStat(stat as never) };
    });
  }

  async deleteMemoryFile(channelId: string, row: unknown, sessionCwd: string, version: unknown): Promise<unknown> {
    if (!this.memory.isValidVersion(version)) throw Error(MEMORY_REFUSAL_MESSAGE);
    return this.withChannel(channelId, async (entry) => {
      const { listed, filePath, spelledPath } = await this.vettedListedMemoryFile(entry, row, sessionCwd);
      if (this.memory.isIndexRow(listed)) {
        throw Error("MEMORY.md is the index of your memories, not a memory, so it cannot be deleted here.");
      }
      if (this.memory.isSharedRow(listed)) {
        throw Error("This memory is shared with your team, so it cannot be deleted here.");
      }
      const dir = path.dirname(filePath);
      const guard = await this.memory.dirGuard(dir);
      const { handle } = await this.openListedMemoryFile(filePath, spelledPath, version);
      await handle.close();
      const stat = await fsPromises.lstat(spelledPath, { bigint: true });
      if (stat.isSymbolicLink() || !this.memory.versionMatches(this.memory.versionOfStat(stat as never), version)) {
        throw new MemoryVersionMismatch();
      }
      if (!this.memory.guardUnchanged(await this.memory.dirGuard(dir), guard)) throw new MemoryFolderChanged();
      await fsPromises.unlink(filePath);
      for (const record of this.openedMemoryFiles.values()) {
        record.delete(filePath);
        record.delete(spelledPath);
      }
      return { type: "delete_memory_file_response" };
    });
  }

  async openMemoryFile(row: { path: string; kind: string }, sessionCwd: string | undefined, channelId: string | undefined): Promise<void> {
    const refusal = this.memoryFileOpenRefusal(row.path);
    if (refusal !== null) throw Error(refusal);
    if (!path.isAbsolute(row.path) || this.memory.isUnsafePath(row.path)) {
      throw Error(`${row.path} is not an absolute memory file path`);
    }
    if (row.kind !== "user" && row.kind !== "project") {
      const real = await this.vettedExistingMemoryFile(row.path, sessionCwd);
      await this.openMemoryFileInEditor(real, channelId);
      return;
    }
    const kind = row.kind;
    let anchor: string | null = kind === "user" ? this.cwd : await this.memory.validatedSessionCwd(sessionCwd, this.cwd);
    if (anchor === null) {
      throw Error(
        "The session working directory could not be validated, so no memory file was opened. Reload the session and try again.",
      );
    }
    const configHome = this.sessionConfigHome();
    let target = this.memory.expectedMemoryPath(kind, anchor, configHome);
    if (!this.memory.pathContains(configHome, row.path)) {
      throw Error(
        "The memory file the session reported is not where this workspace keeps it, so no file was created. Reload the session and try again.",
      );
    }
    if (kind === "user") {
      const within = (candidate: string) => this.memory.pathContains(configHome, candidate, { fold: true });
      const roots = await this.workspaceRoots();
      const rootHit = roots.find(within);
      const validated = sessionCwd ? await this.memory.validatedSessionCwd(sessionCwd, this.cwd) : null;
      const sessionHit = sessionCwd ? within(path.resolve(this.cwd, sessionCwd)) : false;
      if (rootHit !== undefined) anchor = rootHit;
      else if (validated !== null && (within(validated) || sessionHit)) anchor = validated;
      else if (sessionHit) {
        throw Error(
          "The session working directory could not be validated, so no memory file was opened. Reload the session and try again.",
        );
      } else if (!(await this.memory.configHomeInsideWorkspace(configHome, roots))) anchor = null;
    }
    if (anchor === null) await fsPromises.mkdir(configHome, { recursive: true });
    else {
      const resolved = await this.memory.resolveInsideWorkspace(target, anchor);
      if (resolved === null) {
        throw Error(
          `${target} is not inside the session's workspace, or its directory does not exist yet (a symlinked directory, or a config directory Claude has not created).`,
        );
      }
      target = resolved;
    }
    let exists = false;
    try {
      await fsPromises.lstat(target);
      exists = true;
    } catch (error) {
      if (errorCodeOf(error) !== "ENOENT") throw error;
    }
    let created: { dev: number; ino: number } | null = null;
    if (!exists) {
      try {
        created = await this.memory.openExclusive(target);
      } catch (error) {
        if (errorCodeOf(error) !== "EEXIST") throw error;
        exists = true;
      }
      if (created !== null) {
        const dir = anchor === null ? path.dirname(target) : await fsPromises.realpath(path.dirname(target)).catch(() => null);
        const stat = await fsPromises.lstat(target, { bigint: true }).catch(() => null);
        if (dir !== path.dirname(target) || stat === null || !stat.isFile() || stat.nlink !== 1n || stat.dev !== BigInt(created.dev) || stat.ino !== BigInt(created.ino)) {
          throw Error(
            `${target} was moved or replaced by a link while the file was being created, so nothing was opened. Check the folder and try again.`,
          );
        }
      }
    }
    if (exists) {
      if (anchor === null) {
        const real = await this.memory.realFileInConfigHome(target, configHome);
        if (real === null) throw Error(`${target} exists but is not an openable memory file (network path, or not a regular file)`);
        target = real;
      } else {
        const real = await this.memory.realFileInWorkspace(target, anchor);
        if (real === null) {
          throw Error(`${target} exists but is not an openable memory file (symlink outside the workspace, hardlink, or non-file)`);
        }
        target = real;
      }
    }
    await this.openMemoryFileInEditor(target, channelId);
  }

  async vettedExistingMemoryFile(target: string, sessionCwd: string | undefined): Promise<string> {
    const memory = this.memory;
    const validated = await memory.validatedSessionCwd(sessionCwd, this.cwd);
    const anchors = (
      validated === null
        ? [sessionCwd ? path.resolve(this.cwd, sessionCwd) : this.cwd, ...this.workspaceFolders()]
        : this.workspaceAnchors(sessionCwd, validated)
    ).find((anchor) => memory.pathContains(anchor, target, { fold: true }));
    if (anchors !== undefined) {
      if (validated === null) {
        throw Error(
          "The session working directory could not be validated, so no memory file was opened. Reload the session and try again.",
        );
      }
      const real = await memory.realFileInWorkspace(target, anchors);
      if (real === null) throw Error(`${target} is not an openable memory file (symlink outside the workspace, hardlink, or non-file)`);
      return real;
    }
    const configHome = this.sessionConfigHome();
    const roots = await this.workspaceRoots();
    if (memory.pathContains(configHome, target) && !(await memory.configHomeInsideWorkspace(configHome, roots))) {
      const real = await memory.realFileInConfigHome(target, configHome);
      if (real === null) throw Error(`${target} is not an openable memory file (network path, missing, or not a regular file)`);
      return real;
    }
    if (validated === null) {
      throw Error("The session working directory could not be validated, so no memory file was opened. Reload the session and try again.");
    }
    const fallback = await memory.realFileInConfigHome(target, this.cwd);
    if (fallback === null) throw Error(`${target} is not an openable memory file (network path, or non-file)`);
    const candidateRoots = [validated, ...roots];
    const identityOf = async (candidate: string) => {
      const stat = await fsPromises.stat(candidate, { bigint: true });
      if (stat.ino === 0n) throw Error(`${candidate} has no inode`);
      return `${stat.dev}:${stat.ino}`;
    };
    let matchedRoot: string | undefined = validated;
    try {
      const identities = await Promise.all(candidateRoots.map((root) => identityOf(root).catch(() => null)));
      matchedRoot = undefined;
      walk: for (let dir = path.dirname(target); ; dir = path.dirname(dir)) {
        for (let real = await fsPromises.realpath(dir); ; real = path.dirname(real)) {
          const identity = await identityOf(real);
          const hit = candidateRoots.findIndex((root, index) => this.memory.pathContains(real, root) || identities[index] === identity);
          if (hit !== -1) {
            matchedRoot = candidateRoots[hit];
            break walk;
          }
          if (path.dirname(real) === real) break;
        }
        if (path.dirname(dir) === dir) break;
      }
    } catch {
      matchedRoot = validated;
    }
    if (matchedRoot === undefined) return fallback;
    const real = await memory.realFileInWorkspace(target, matchedRoot);
    if (real === null) throw Error(`${target} is not an openable memory file (symlink outside the workspace, hardlink, or non-file)`);
    return real;
  }

  sessionConfigHome(): string {
    let configHome: string | undefined;
    if (this.cliRunsThroughWrapper()) {
      try {
        const reported = this.deps.parseConfigDirectory(this.getClaudeBinary().env.CLAUDE_CONFIG_DIR);
        if (reported && fsSync.statSync(reported).isDirectory()) configHome = reported;
      } catch { }
    }
    return configHome || this.deps.configHomePath();
  }

  workspaceFolders(): string[] {
    return [this.cwd];
  }

  async workspaceRoots(): Promise<string[]> {
    const folders = this.workspaceFolders();
    const reals = folders.map((folder) => fsPromises.realpath(folder).catch(() => folder));
    return [...folders, ...(await Promise.all(reals))];
  }

  workspaceAnchors(sessionCwd: string | undefined, validated: string): string[] {
    const anchors = [validated, ...this.workspaceFolders()];
    if (sessionCwd) anchors.unshift(path.resolve(this.cwd, sessionCwd));
    return anchors;
  }

  async revealFeedbackReport(reportPath: string): Promise<void> {
    const configHome = this.sessionConfigHome();
    const bundlesDir = path.resolve(configHome, "feedback-bundles");
    if (!path.isAbsolute(reportPath) || !this.memory.pathContains(bundlesDir, path.dirname(path.resolve(reportPath)))) {
      throw Error(`The report is on the machine that runs Claude Code, at ${reportPath}; this window can only show ${bundlesDir}.`);
    }
    const roots = await this.workspaceRoots();
    const displayable = await this.memory.displayableFolder(bundlesDir, this.cwd, configHome, roots);
    if (displayable === null) throw Error(`${bundlesDir} is not a folder this host can show (network path, or not a directory).`);
    if (displayable.kind === "missing") throw Error(`${bundlesDir} does not exist.`);
    if (process.platform === "win32") {
      const realConfigHome = (await this.memory.configHomeInsideWorkspace(configHome, roots)) ? null : await fsPromises.realpath(configHome).catch(() => configHome);
      if (realConfigHome === null || !this.memory.pathContains(realConfigHome, displayable.path) || roots.some((root) => this.memory.pathContains(root, displayable.path, { fold: true }))) {
        throw Error(
          `On Windows the extension shows the feedback-report folder only under the Claude config home and outside the session's project directory in Explorer; ${displayable.path} is not.`,
        );
      }
    }
    if (
      !((await fsPromises.lstat(bundlesDir).catch(() => null))?.isDirectory() ?? false) ||
      !this.memory.pathContains(await fsPromises.realpath(bundlesDir).catch(() => ""), displayable.path)
    ) {
      throw Error(`${bundlesDir} is not a folder this host can show (a link, or not a directory).`);
    }
    try {
      await this.openFolder(displayable.path);
    } catch {
      throw Error(`Could not show ${bundlesDir} in a file manager on this machine.`);
    }
  }

  async openMemoryFolder(row: { path: string }): Promise<void> {
    const displayable = await this.memory.displayableFolder(row.path, this.cwd, this.sessionConfigHome(), await this.workspaceRoots());
    if (displayable === null) throw Error(`${row.path} is not a memory folder this host can show (network path, or not a directory)`);
    if (displayable.kind === "missing") throw Error(`${row.path} does not exist yet; it is created the first time Claude uses memory there.`);
    if (process.platform === "win32") {
      const configHome = this.sessionConfigHome();
      const roots = await this.workspaceRoots();
      const realConfigHome = (await this.memory.configHomeInsideWorkspace(configHome, roots)) ? null : await fsPromises.realpath(configHome).catch(() => configHome);
      if (realConfigHome === null || !this.memory.pathContains(realConfigHome, displayable.path) || roots.some((root) => this.memory.pathContains(root, displayable.path, { fold: true }))) {
        throw Error(
          `On Windows the extension shows only memory folders under the Claude config home and outside the session's project directory in Explorer; ${displayable.path} is not one.`,
        );
      }
    }
    try {
      await this.openFolder(displayable.path);
    } catch {
      throw Error(`Could not show ${displayable.path} in a file manager on this machine.`);
    }
  }

  memoryFileOpenRefusal(_path: string): string | null {
    return null;
  }

  async openMemoryFileInEditor(filePath: string, channelId: string | undefined): Promise<void> {
    const stat = await fsPromises.lstat(filePath, { bigint: true }).catch(() => null);
    if (stat !== null && isSoleLinkFreeFileStat(stat)) {
      const key = this.openedMemoryFilesKey(channelId);
      let record = this.openedMemoryFiles.get(key);
      if (record === undefined) {
        record = new Map();
        this.openedMemoryFiles.set(key, record);
      }
      record.set(filePath, { identity: { dev: Number(stat.dev), ino: Number(stat.ino) } });
    }
    this.openFile(filePath, undefined, { pinned: true });
  }

  async stillOpenedMemoryFiles(channelId: string | undefined): Promise<{ kept: string[]; dropped: string[] }> {
    const kept: string[] = [];
    const dropped: string[] = [];
    const record = this.openedMemoryFiles.get(this.openedMemoryFilesKey(channelId));
    for (const [filePath, opened] of record ?? []) {
      const stat = await fsPromises.lstat(filePath, { bigint: true }).catch(() => null);
      if (stat !== null && isSoleLinkFreeFileStat(stat) && stat.dev === BigInt(opened.identity.dev) && stat.ino === BigInt(opened.identity.ino)) kept.push(filePath);
      else {
        record?.delete(filePath);
        dropped.push(filePath);
      }
    }
    return { kept, dropped };
  }

  async saveOpenedMemoryFiles(_kept: string[], _dropped: string[]): Promise<void> { }

  async openFolder(folderPath: string): Promise<void> {
    await this.deps.revealInFileManager(folderPath);
  }

  /* -------------------------------------------------------------- */
  /* launchClaude（原始 @123519-123956）                              */
  /* -------------------------------------------------------------- */

  async launchClaude(
    channelId: string,
    resume: string | undefined,
    launchCwd: string | undefined,
    permissionMode: string | undefined,
    thinkingLevel: string | undefined,
    freshStartIfUnresumable = false,
    resumeInterruptedTurn = false,
    waitForHolderToLetGo = false,
    openedHereAnyway = false,
  ): Promise<void> {
    let launchStartedAt = performance.now();
    this.logger.log(`Launching Claude on channel: ${channelId}`);
    if (this.channels.has(channelId) || this.pendingChannels.has(channelId)) {
      this.logger.error(`Channel already exists: ${channelId}`);
      return;
    }
    this.generateAndPushProactiveSuggestions(channelId);
    let skipPermissions = this.settings.getAllowDangerouslySkipPermissions();
    const downgradeToDefault = (reason: string) => {
      this.logger.warn(`Downgrading launch to default mode on channel ${channelId}: ${reason}`);
      permissionMode = "default";
      const status = { type: "system", subtype: "status", permissionMode: "default" };
      this.send({ type: "io_message", channelId, message: status, done: false });
    };
    let invalidModeReason: string | undefined;
    if (permissionMode !== undefined && !isPermissionMode(permissionMode)) invalidModeReason = `permissionMode is not a recognized mode (${typeof permissionMode})`;
    else if (permissionMode === "bypassPermissions" && !skipPermissions) invalidModeReason = "allowDangerouslySkipPermissions is off";
    if (invalidModeReason !== undefined) downgradeToDefault(invalidModeReason);
    const input = new PushStream<unknown>();
    const outstandingSendUuids: string[] = [];
    let responseTiming: ResponseTiming = {};
    const abort = new AbortController();
    let abandon = () => { };
    const abandoned = new Promise<void>((resolve) => {
      abandon = () => {
        abort.abort();
        resolve();
      };
    });
    const pending: PendingChannel = {
      in: input,
      sessionId: resume,
      remoteControlSeeded: false,
      outstandingSendUuids,
      responseTiming,
      answerHeldElsewhere: undefined,
      abandon,
      openHereChosen: false,
      spawnedPid: undefined,
      restartAtTurnBoundary: false,
    };
    this.pendingChannels.set(channelId, pending);
    this.notifyChannelSessionsChanged();
    const effectiveCwd = path.resolve(this.cwd, launchCwd ?? this.cwd);
    this.lastLaunchCwd = effectiveCwd;
    this.sayKeptEngineHooksWord();
    if (this.configFromSeed && this.configCwd !== effectiveCwd) {
      this.config = undefined;
      this.settledConfig = undefined;
      this.configCwd = undefined;
      this.configFromSeed = false;
      this.lastRemoteControlStartupVerdict = undefined;
      this.loadConfig().then(
        () => this.pushStateUpdate(),
        () => { },
      );
    } else this.adoptStartupSeed(effectiveCwd);
    if (this.seedsRemoteControlAtLaunch()) {
      pending.remoteControlSeeded = true;
      this.pushChannelStateUpdate(channelId);
    }
    let resolver = this.claimConfigResolver();
    const epoch = this.configEpoch;
    const rcFlipCount = this.remoteControlAtStartupFlipCount;
    const chromeFlips = this.chromeSettingFlipCount;
    let launchSeq = 0;
    const refreshResolverIfCurrent = () => {
      if (this.configEpoch === epoch) resolver ??= this.claimConfigResolver();
    };
    const noteVerdict = (initialize: InitializeResultLike) => {
      this.noteCliVerdict(
        {
          apiProvider: initialize.account?.apiProvider,
          analyticsDisabled: initialize.analytics_disabled,
          otherFolder: effectiveCwd !== path.resolve(this.cwd),
        },
        epoch,
      );
      this.remoteControlAutoEnableDefault = initialize.remote_control_auto_enable;
      this.remoteControlAutoConnectDefault = initialize.remote_control_auto_connect_default;
      if (this.configEpoch === epoch && (this.configCwd === undefined || this.configCwd === effectiveCwd)) {
        this.lastRemoteControlStartupVerdict = this.remoteControlAutoEnableOn(initialize) && initialize.remote_control_available !== false;
        this.remoteControlAvailable = false; // 用户偏好：禁用远程控制（/remote-control 命令、菜单项与自动 seeding 依赖此门控）
      }
    };
    const settleConfig = (initialize: InitializeResultLike): boolean => {
      refreshResolverIfCurrent();
      if (this.configEpoch !== epoch) {
        resolver?.reject(Error("config invalidated mid-launch"));
        resolver = undefined;
        return true;
      }
      if (!resolver) return false;
      resolver.resolve(initialize);
      resolver = undefined;
      this.modelListsLaunchSeq = launchSeq;
      this.configCwd = effectiveCwd;
      this.configFromSeed = false;
      return true;
    };
    let closedBeforeSpawn = false;
    let binaryInfo: ClaudeBinaryResolution | undefined;
    let heldCheckMs: number | undefined;
    let rerunFlag = false; // 原始 J：本次启动按"重跑被打断的回合"处理
    let viaWrapper = true; // 原始 ne：CLI 是否经 wrapper 启动
    const failLaunch = (error: unknown) => {
      if (this.pendingChannels.get(channelId) !== pending) {
        if (pending.spawnedPid !== undefined) this.noteStartEnded(pending.spawnedPid);
        if (closedBeforeSpawn || abort.signal.aborted) {
          if (resolver) this.releaseConfigResolver(resolver, epoch);
          this.logger.log(
            closedBeforeSpawn
              ? `Launch on channel ${channelId} was closed or replaced before its Claude process started; nothing is left running`
              : `Launch on channel ${channelId} was closed while its Claude process was starting; that start was stopped or has failed: ${error}`,
          );
          return;
        }
        resolver?.reject(error);
        this.logger.warn(`Superseded spawn failed (on channel ${channelId}): ${error}`);
        return;
      }
      resolver?.reject(error);
      this.closeChannel(channelId, true, cliFolderError(effectiveCwd, error) ?? spawnFailureMessageFor(binaryInfo, error) ?? String(error), startupFailureReasonOf(error));
      if (pending.spawnedPid !== undefined) this.noteStartEnded(pending.spawnedPid);
      this.logger.error(`Error spawning Claude (on channel ${channelId}): ${error}`);
      if (!this.spawnFailureReported) {
        this.spawnFailureReported = true;
        this.emitDirectEvent(
          "claude_spawn_failed",
          {
            ...errorTelemetryFields(error),
            phase: telemetryTag("spawn"),
            send_pending: outstandingSendUuids.length > 0,
            surface_visible: this.surfaceVisibleForTelemetry(),
          },
          { cliUnavailableEvent: true },
        );
      }
    };
    try {
      let firstInitialize: InitializeResultLike | undefined;
      let seedGates: Record<string, unknown> | undefined;
      const vscodeMcpServer = createCliNotificationBridge(
        this.deps.mcpPairFactory,
        (gates) => {
          if (firstInitialize === undefined) seedGates = gates;
          this.onExperimentGatesUpdated(
            gates,
            firstInitialize?.apiProvider,
            this.namesItsLoginStill(epoch, channelId) ? (firstInitialize?.account as { email?: string; organization?: string } | undefined) : undefined,
          );
        },
        (filePath, oldContent, newContent) => {
          if (isMarkdownPreviewPath(filePath)) {
            if (newContent !== null) this.openMarkdownPreview(channelId, newContent as string, planTitleFor(newContent as string) ?? DEFAULT_PLAN_TITLE, undefined);
            return;
          }
          this.send({ type: "file_updated", channelId, filePath, oldContent, newContent });
        },
        (instance) => this.registerVSCodeMcpServerTools(instance),
      );
      const additionalMcpServers = this.getAdditionalMcpServers();
      const mcpServers = { "claude-vscode": vscodeMcpServer, ...additionalMcpServers };
      let processStartedAt: number | undefined;
      let initializedAt: number | undefined;
      let spawnMarks: Record<string, unknown> = {};
      let heldAsked = false;
      let heldCheckGaveUp = false;
      let pendingResume = resume;
      const resumable =
        pendingResume !== undefined && freshStartIfUnresumable
          ? this.checkResumable(pendingResume, launchCwd).catch(() => true)
          : Promise.resolve(true);
      let canceledMidLaunch = false;
      const canceledIfReplaced = (): boolean => {
        if (this.pendingChannels.get(channelId) === pending) return false;
        const error = Error("Channel canceled mid-launch");
        if (resolver) this.releaseConfigResolver(resolver, epoch);
        this.drainPendingChannelOps(channelId, error);
        return true;
      };
      const waitForHolder = async (sessionId: string): Promise<boolean> => {
        const waitStart = performance.now();
        const answered = new Promise<boolean>((resolve) => {
          pending.answerHeldElsewhere = resolve;
        });
        if (resolver) {
          this.releaseConfigResolver(resolver, epoch);
          resolver = undefined;
        }
        this.logger.log(
          `Session ${sessionId} is still open in another Claude process; waiting for the user before opening it on channel ${channelId}`,
        );
        const status = { type: "system", subtype: "status", sessionHeldElsewhere: true, sessionId };
        this.send({ type: "io_message", channelId, message: status, done: false });
        const accepted = await answered;
        pending.answerHeldElsewhere = undefined;
        if (canceledIfReplaced() || !accepted) return false;
        this.acceptedHeldSessions.add(sessionId);
        refreshResolverIfCurrent();
        launchStartedAt += performance.now() - waitStart;
        return true;
      };
      resumable.then(async (resumable2) => {
        if (canceledIfReplaced()) return;
        if (!resumable2 && pendingResume !== undefined) {
          this.logger.log(`Nothing to resume for session ${pendingResume} on channel ${channelId}; starting a new conversation`);
          const status = { type: "system", subtype: "status", resumeDropped: true, sessionId: pendingResume };
          this.send({ type: "io_message", channelId, message: status, done: false });
          resume = undefined;
          pending.sessionId = undefined;
          this.notifyChannelSessionsChanged();
          for (const item of this.pendingSessionUsage) {
            if (item.sessionId === pendingResume) item.sessionId = undefined;
          }
        }
        for (const held of this.acceptedHeldSessions) {
          if (held !== resume) this.acceptedHeldSessions.delete(held);
        }
        let openedHereAnyway2 = false;
        if (resume !== undefined && this.seesOtherProcesses() && !this.cliRunsThroughWrapper() && !pending.openHereChosen) {
          const waitFor = waitForHolderToLetGo || this.acceptedHeldSessions.has(resume);
          const heldCheckStart = performance.now();
          const verdict = await this.waitForOtherProcessesToRelease(resume, waitForHolderToLetGo ? DEFAULT_POLL_TIMEOUT_MS : waitFor ? 0 : HELD_CHECK_BRIEF_MS);
          heldCheckMs = performance.now() - heldCheckStart;
          if (verdict === "own-cli-busy") {
            heldCheckGaveUp = true;
            if (waitForHolderToLetGo) this.acceptedHeldSessions.add(resume);
          } else if (verdict === "free") this.acceptedHeldSessions.delete(resume);
          else if (waitFor) {
            this.acceptedHeldSessions.add(resume);
            openedHereAnyway2 = true;
          } else {
            if (canceledIfReplaced()) return;
            if (pending.openHereChosen) this.acceptedHeldSessions.add(resume);
            else {
              heldAsked = true;
              if (!(await waitForHolder(resume))) return;
            }
            openedHereAnyway2 = true;
          }
        }
        openedHereAnyway2 ||= pending.openHereChosen;
        const rerunPlan =
          resumeInterruptedTurn &&
            !openedHereAnyway2 &&
            !heldCheckGaveUp &&
            resume !== undefined &&
            !this.cliRunsThroughWrapper() &&
            this.isSessionLiveInOtherSurface(resume) !== true
            ? await this.mayResumeInterruptedTurn(resume, launchCwd)
            : undefined;
        const canRerun = resume !== undefined && this.isSessionLiveInOtherSurface(resume) !== true && outstandingSendUuids.length === 0;
        const rerunNow = rerunPlan?.kind === "rerun" && canRerun;
        if (canceledIfReplaced()) return;
        closedBeforeSpawn = rerunNow;
        rerunFlag = rerunNow;
        if (rerunNow && resume !== undefined) this.onInterruptedTurnRerunRequested(resume);
        if (rerunPlan?.kind === "left" && canRerun && resume !== undefined) {
          const status = {
            type: "system",
            subtype: "status",
            interruptedTurnLeft: true,
            sessionId: resume,
            ...(rerunPlan.newestMessageAt !== undefined && { newestMessageAt: rerunPlan.newestMessageAt }),
          };
          this.send({ type: "io_message", channelId, message: status, done: false });
        }
        launchSeq = ++this.launchCount;
        let spawnBinary: ClaudeBinaryResolution | undefined;
        try {
          spawnBinary = this.getClaudeBinary();
        } catch { }
        viaWrapper = spawnBinary?.viaProcessWrapper !== false;
        binaryInfo = spawnBinary;
        skipPermissions = this.settings.getAllowDangerouslySkipPermissions();
        if (permissionMode === "bypassPermissions" && !skipPermissions) downgradeToDefault("allowDangerouslySkipPermissions was turned off while the launch waited");
        let startupHooksRunning = 0;
        const onStartupHooksRunning = (count: number) => {
          if (this.pendingChannels.get(channelId) !== pending) return;
          startupHooksRunning = count;
          const status = { type: "system", subtype: "status", startupHooksRunning: count };
          this.send({ type: "io_message", channelId, message: status, done: false });
        };
        return this.spawnClaude(
          input,
          resume,
          async (toolName: string, inputs: unknown, request: { suggestions?: unknown[]; signal: AbortSignal; defaultToNo?: boolean; suppressAlwaysAllowRule?: boolean; toolUseID?: string; agentID?: string; plugin?: unknown }) =>
            this.requestToolPermission(channelId, toolName, inputs, request.suggestions || [], request.signal, {
              defaultToNo: request.defaultToNo,
              suppressAlwaysAllowRule: request.suppressAlwaysAllowRule,
              toolUseId: request.toolUseID,
              agentId: request.agentID,
              plugin: request.plugin,
            }),
          undefined,
          launchCwd,
          permissionMode,
          skipPermissions,
          thinkingTokensConfig(thinkingLevel, this.getShowThinkingSummariesSetting(), this.thinkingSummariesDefaultOn()),
          mcpServers,
          async (dialog: unknown, signal: AbortSignal) => this.requestUserDialog(channelId, dialog as { dialogKind: string; payload: unknown; toolUseID?: string }, signal),
          [...SUPPORTED_DIALOG_KINDS],
          (marks: Record<string, unknown>) => {
            if (this.pendingChannels.get(channelId) !== pending) {
              closedBeforeSpawn = true;
              return false;
            }
            processStartedAt = performance.now();
            responseTiming.processStartedAt = processStartedAt;
            if (!viaWrapper) responseTiming.processStartedEpochMs = Date.now();
            spawnMarks = marks;
            return true;
          },
          rerunFlag,
          undefined,
          (pid: number) => {
            pending.spawnedPid = pid;
          },
          undefined,
          {
            onInitialized: (initialize: InitializeResultLike) => {
              if (this.pendingChannels.get(channelId) !== pending) return;
              if (startupHooksRunning > 0) onStartupHooksRunning(0);
              initializedAt = performance.now();
              try {
                noteVerdict(initialize);
                settleConfig(initialize);
              } catch (error) {
                this.logger.error(`Could not use the initialize response on channel ${channelId} ahead of its process: ${error}`);
              }
            },
            abandoned,
            onStartupHooksRunning,
          },
          abort.signal,
        );
      })
        .then((queryRaw) => {
          const query = queryRaw as SdkQueryLike | undefined;
          if (query === undefined) return;
          if (this.pendingChannels.get(channelId) !== pending) {
            this.noteClosedProcess(Promise.resolve(query.initializationResult()), resume);
            query.return().catch((error) => {
              this.logger.warn(`Error tearing down canceled subprocess for ${channelId}: ${error}`);
            });
            const error = Error("Channel canceled mid-launch");
            if (resolver) this.releaseConfigResolver(resolver, epoch);
            this.drainPendingChannelOps(channelId, error);
            return;
          }
          let resolvePid: (pid: number) => void;
          const pidPromise = new Promise<number>((resolve) => {
            resolvePid = resolve;
          });
          const entry: BridgeChannelEntry = {
            in: input,
            query,
            pid: pidPromise,
            resolvePid: resolvePid!,
            sessionId: pending.sessionId,
            cwd: path.resolve(this.cwd, launchCwd ?? this.cwd),
            cliViaProcessWrapper: viaWrapper,
            vscodeMcpServer,
            mcpServers: { ...mcpServers },
            mcpServersQueue: Promise.resolve(),
            chromeMcpState: { status: "disconnected" },
            chromeToolsAutoAllowed: false,
            chromeOperations: Promise.resolve(),
            chromePinSent: false,
            browserDisconnectNoticePending: false,
            debuggerMcpState: this.getInitialDebuggerState(),
            jupyterMcpState: this.getInitialJupyterState(),
            ...(pending.remoteControlSeeded
              ? { remoteControlState: { status: "connecting", seeded: true }, remoteControlStartup: "seeded" as const }
              : { remoteControlState: { status: "disconnected" } }),
            turnComplete: false,
            atRest: !rerunFlag && outstandingSendUuids.length === 0,
            restartAtTurnBoundary: pending.restartAtTurnBoundary,
            outstandingSendUuids,
            runningBackgroundTasks: 0,
            queuedCommandUuids: new Set<string>(),
            sessionTotalsReads: 0,
            sessionTotalsDelivered: 0,
            turnsCompleted: 0,
            responseTiming,
            openUserPromptSubmitHooks: new Set<string>(),
            userPromptSubmitHooksShown: 0,
          };
          if (this.drawsModSurface()) entry.engineSurface = this.createEngineSurface(channelId, query, effectiveCwd !== path.resolve(this.cwd)) as BridgeChannelEntry["engineSurface"];
          this.channels.set(channelId, entry);
          this.pendingChannels.delete(channelId);
          this.drainPendingChannelOps(channelId, entry);
          this.claudeLaunched(channelId);
          if (this.settings.getFocusView()) {
            query
              .applyFlagSettings({ viewMode: "focus" })
              .catch((error) => this.logger.error(`Failed to push focus view to new channel ${channelId}: ${error}`));
          }
          query
            .initializationResult()
            .then(async (initialize) => {
              const readyAt = initializedAt ?? performance.now();
              responseTiming.readyAt = readyAt;
              if (initializedAt !== undefined) responseTiming.heldUntil = performance.now();
              const timing = {
                type: "system",
                subtype: "status",
                launchTiming: {
                  hostPreSpawnMs: processStartedAt === undefined ? undefined : Math.round(processStartedAt - launchStartedAt),
                  pythonEnvMs: roundTimingMs(spawnMarks.pythonEnvMs as number | undefined),
                  pythonActivateMs: roundTimingMs(spawnMarks.pythonActivateMs as number | undefined),
                  pythonResolveMs: roundTimingMs(spawnMarks.pythonResolveMs as number | undefined),
                  pythonExtensionActive: spawnMarks.pythonExtensionActive,
                  pythonEnvFound: spawnMarks.pythonEnvFound,
                  pythonWait: spawnMarks.pythonWait,
                  pythonJoinedLookup: spawnMarks.pythonJoinedLookup,
                  pythonWouldSkip: spawnMarks.pythonWouldSkip,
                  pythonBesideStart: spawnMarks.pythonBesideStart,
                  pythonAfterReadyMs: roundTimingMs(spawnMarks.pythonAfterReadyMs as number | undefined),
                  pythonRestarted: spawnMarks.pythonRestarted,
                  startRetried: spawnMarks.startRetried,
                  heldCheckMs: roundTimingMs(heldCheckMs),
                  heldAsked: heldAsked || undefined,
                  heldCheckGaveUp: heldCheckGaveUp || undefined,
                  spawnToReadyMs: Math.round(readyAt - (processStartedAt ?? launchStartedAt)),
                },
              };
              this.send({ type: "io_message", channelId, message: timing, done: false });
              resolvePid!(initialize.pid ?? 0);
              entry.engineSurface?.noteCapabilities(initialize.capabilities);
              if (entry.engineSurface) {
                const screened = { type: "system", subtype: "status", promptsScreened: promptsScreened(initialize.capabilities) };
                this.send({ type: "io_message", channelId, message: screened, done: false });
              }
              firstInitialize = {
                apiProvider: initialize.account?.apiProvider,
                account: { email: initialize.account?.email, organization: initialize.account?.organization },
              };
              noteVerdict(initialize);
              if (seedGates !== undefined && firstInitialize.apiProvider !== undefined) {
                this.cacheExperimentGatesFor(
                  seedGates,
                  firstInitialize.apiProvider,
                  this.namesItsLoginStill(epoch, channelId) ? (firstInitialize.account as { email?: string; organization?: string }) : undefined,
                );
              }
              seedGates = undefined;
              this.channelInitialized(channelId);
              if (initialize.current_permission_mode) {
                const status = {
                  type: "system",
                  subtype: "status",
                  permissionMode: initialize.current_permission_mode,
                  connectSnapshot: true,
                  permissionModeFromDefaultFallback: initialize.permission_mode_from_default_fallback,
                  autoDefaultNudge: initialize.auto_default_nudge,
                  levelInfo: levelInfoOf(initialize),
                };
                this.send({ type: "io_message", channelId, message: status, done: false });
              }
              if (initialize.remote_control_available !== undefined) {
                // 用户偏好：禁用远程控制——通道级可用性同样压为 false
                entry.remoteControlAvailable = false;
                this.pushChannelStateUpdate(channelId);
              }
              if (initialize.feedback_survey_config !== undefined || this.feedbackSurveyConfig !== undefined) {
                this.feedbackSurveyConfig = initialize.feedback_survey_config;
                this.pushStateUpdate();
              }
              entry.browserInstructionsDisabled = initialize.claude_in_chrome_prompt_disabled === true;
              entry.surveyFollowupBox = initialize.survey_followup_box ?? null;
              this.pushChannelStateUpdate(channelId);
              if (initialize.feedback_mode !== undefined) {
                entry.feedbackMode = initialize.feedback_mode;
                this.pushChannelStateUpdate(channelId);
              }
              if (!settleConfig(initialize) && this.config) {
                this.patchCachedConfig(epoch, () => {
                  if (entry.cwd !== this.configCwd) return;
                  if (spawnMarks.pythonRestarted === true && launchSeq === this.modelListsLaunchSeq) return initialize;
                  if (launchSeq <= this.modelListsLaunchSeq) return;
                  this.modelListsLaunchSeq = launchSeq;
                  this.configFromSeed = false;
                  return { models: initialize.models, unavailable_models: initialize.unavailable_models };
                }).then((patched) => {
                  if (patched) this.pushStateUpdate();
                });
              }
              query
                .getSettings()
                .then((settings) => {
                  if (!this.channels.has(channelId) || this.configEpoch !== epoch) return;
                  this.cachedClaudeSettings = settings;
                  this.pushStateUpdate();
                })
                .catch((error) => this.logger.error(`Failed to fetch Claude settings: ${error}`));
              const rcFlippedWhileStarting = () =>
                this.remoteControlAtStartupFlipCount !== rcFlipCount &&
                !(this.knownRemoteControlAtStartup === undefined && initialize.remote_control_auto_on_by_default === true);
              if (rcFlippedWhileStarting()) {
                this.queueRemoteControlAtStartupApplyTo(
                  this.knownRemoteControlAtStartup === "unread" ? undefined : this.knownRemoteControlAtStartup,
                  channelId,
                ).catch((error) =>
                  this.logger.error(
                    `Failed to apply the remoteControlAtStartup setting flipped while channel ${channelId} was starting; the session's Remote Control state may not match the setting: ${error}`,
                  ),
                );
              } else if (
                this.remoteControlAutoEnableOn(initialize) &&
                initialize.remote_control_available !== false &&
                this.remoteControlStartupOpen(channelId, entry) &&
                this.configEpoch === epoch &&
                !(resume && (await (await this.deps.sessionStores.load(this.cwd, this.logger)).isTeleportedSession(resume))) &&
                this.remoteControlStartupOpen(channelId, entry) &&
                this.configEpoch === epoch &&
                !rcFlippedWhileStarting()
              ) {
                this.toggleRemoteControl(channelId, true)
                  .then(() => {
                    if (
                      initialize.remote_control_auto_on_by_default === true &&
                      this.channels.get(channelId)?.remoteControlState.status === "connected" &&
                      this.configEpoch === epoch
                    ) {
                      this.showRemoteControlAutoOnDisclosure();
                    }
                  })
                  .catch((error) => {
                    this.logger.error(`Remote Control auto-enable failed: ${error}`);
                    if (initialize.remote_control_auto_on_by_default === false) return;
                    const channel = this.channels.get(channelId);
                    if (channel?.remoteControlState.status === "error") {
                      channel.remoteControlState = { status: "disconnected" };
                      this.pushChannelStateUpdate(channelId);
                    }
                  });
              }
              this.settleRemoteControlStartup(channelId, entry);
              if (this.isBrowserIntegrationSupported() && this.channels.get(channelId) === entry) {
                const chromeFlipped = this.chromeSettingFlipCount !== chromeFlips;
                if (!chromeFlipped || this.latestChromeSetting === true) {
                  this.applyChromeSettingToSession(channelId, entry, true, chromeFlipped ? undefined : initialize.claude_in_chrome_at_startup === true);
                }
              }
            })
            .catch((error) => {
              // 此前是零日志的空 catch:通道照常建立,但 Chrome 启动连接等收尾被静默跳过,
              // 排障时无任何线索。失败原因必须留痕。
              this.logger.error(`Claude Code startup post-init handling failed: ${error}`);
              resolvePid!(0);
              if (this.configResolver?.cancelProbe === undefined) refreshResolverIfCurrent();
              if (resolver) this.releaseConfigResolver(resolver, epoch);
              this.settleRemoteControlStartup(channelId, entry);
            });
          void (async () => {
            try {
              for await (const rawFrame of query) {
                const frame = rawFrame as CliFrame;
                if (frame.type === "system" && frame.subtype === "init") {
                  this.sessionIdArrived(channelId, entry, frame.session_id as string);
                  this.reportSessionTotals(entry);
                  settleTimedSendSplit(responseTiming, performance.now());
                  try {
                    const bootTiming = cliBootTimingFields(frame, responseTiming);
                    if (bootTiming !== undefined) {
                      this.relayEvent(entry.vscodeMcpServer, "cli_boot_timing", {
                        ...bootTiming,
                        ...this.editorAndExtensionForTelemetry(),
                      });
                    }
                  } catch (error) {
                    this.logger.warn(`cli_boot_timing failed: ${error}`);
                  }
                }
                if (frame.type === "system" && frame.subtype === "bridge_state") {
                  const bridgeState = frame as { state?: string; bridge_epoch?: unknown };
                  const channel = this.channels.get(channelId);
                  if (
                    channel &&
                    channel.remoteControlState.status === "connected" &&
                    (bridgeState.state === "failed" || bridgeState.state === "policy_disabled") &&
                    (bridgeState.bridge_epoch === undefined || bridgeState.bridge_epoch === channel.remoteControlState.bridgeEpoch)
                  ) {
                    channel.remoteControlState = { status: "disconnected" };
                    this.pushChannelStateUpdate(channelId);
                  }
                  continue;
                }
                trackUserPromptSubmitHooks(entry.openUserPromptSubmitHooks, frame);
                if (entry.openUserPromptSubmitHooks.size !== entry.userPromptSubmitHooksShown) {
                  entry.userPromptSubmitHooksShown = entry.openUserPromptSubmitHooks.size;
                  const status = {
                    type: "system",
                    subtype: "status",
                    userPromptSubmitHooksRunning: entry.userPromptSubmitHooksShown,
                  };
                  this.send({ type: "io_message", channelId, message: status, done: false });
                }
                if (isInternalHookFrame(frame, isHostHookEvent)) continue;
                if (frame.type === "result") {
                  const userMessageUuid = frame.user_message_uuid;
                  if (userMessageUuid !== undefined && typeof userMessageUuid === "string") {
                    const index = entry.outstandingSendUuids.indexOf(userMessageUuid);
                    if (index !== -1) entry.outstandingSendUuids.splice(0, index + 1);
                  }
                }
                if (frame.type === "result" && !isTaskNotificationResult(frame)) {
                  entry.turnsCompleted++;
                  clearTimedSend(responseTiming);
                }
                if (frame.type === "result" && entry.sessionId !== undefined && !isTaskNotificationResult(frame)) {
                  this.onSessionTurnCompleted(entry.sessionId);
                }
                if ((frame.type === "result" && !isTaskNotificationResult(frame)) || frame.type === "prompt_suggestion") {
                  this.reportSessionTotals(entry);
                }
                if (frame.type === "system" && frame.subtype === "background_tasks_changed") {
                  entry.runningBackgroundTasks = countRunningBackgroundTasks(frame);
                }
                if (frame.type === "system" && frame.subtype === "commands_changed" && Array.isArray(frame.commands) && entry.cwd === this.configCwd) {
                  const commands = frame.commands;
                  this.patchCachedConfig(this.configEpoch, () => ({ commands })).then((patched) => {
                    if (patched) this.pushCommandsUpdate();
                  });
                }
                updateQueuedCommandUuids(entry.queuedCommandUuids, frame);
                entry.turnComplete = shouldWakeFromFrame(
                  entry.turnComplete,
                  frame,
                  entry.outstandingSendUuids.length + entry.queuedCommandUuids.size,
                  entry.runningBackgroundTasks,
                );
                if (!isTaskNotificationResult(frame) || entry.turnsCompleted > 0) {
                  entry.atRest = shouldRestFromFrame(
                    entry.atRest,
                    frame,
                    entry.outstandingSendUuids.length + entry.queuedCommandUuids.size,
                    entry.runningBackgroundTasks,
                  );
                }
                if (frame.type === "system" && frame.subtype === "session_title_changed") {
                  if (frame.session_id === entry.sessionId) this.applySessionTitle(frame.session_id as string, frame.title as string);
                  else entry.heldTitle = { sessionId: frame.session_id as string, title: frame.title as string };
                  continue;
                }
                entry.engineSurface?.noteStreamMessage(frame);
                if (frame.type === "assistant") {
                  this.captureCheckpointBaselinesFromFrame(frame);
                } else if (frame.type === "user" || frame.type === "result") {
                  getSharedCheckpointReviewStore().recordAllPendingAiPostEdits();
                }
                this.send({ type: "io_message", channelId, message: frame, done: false, hostForwardedAt: Date.now() });
                if (entry.restartAtTurnBoundary && frame.type === "result" && this.mayRestartNow(entry)) break;
                if (frame.type === "system" && frame.subtype === "init") {
                  const held = entry.heldTitle;
                  entry.heldTitle = undefined;
                  if (held !== undefined && held.sessionId === frame.session_id) this.applySessionTitle(held.sessionId, held.title);
                }
                if (frame.type === "rate_limit_event" && (frame.rate_limit_info as { unifiedWindows?: unknown } | undefined)?.unifiedWindows) {
                  try {
                    this.relayPanelUsageWindows((frame.rate_limit_info as { unifiedWindows: unknown }).unifiedWindows);
                  } catch (error) {
                    this.logger.warn(`panel_usage_update relay failed: ${error}`);
                  }
                }
                noteFrameForAutoAccepted(frame);
              }
              this.closeChannel(channelId, true);
            } catch (error) {
              const atBoundary = exitAtIdleTurnBoundary(entry.turnComplete, error);
              this.closeChannel(channelId, true, atBoundary ? undefined : String(error), atBoundary ? undefined : startupFailureReasonOf(error));
              this.logger.error(
                `Error from Claude (on channel ${channelId}): ${error}${atBoundary ? " (exit at idle turn boundary; banner suppressed)" : ""}`,
              );
              this.emitDirectEvent(
                "claude_subprocess_exited_unexpectedly",
                {
                  ...errorTelemetryFields(error),
                  after_result: entry.turnComplete,
                  banner_suppressed: atBoundary,
                  send_pending: entry.outstandingSendUuids.length + entry.queuedCommandUuids.size > 0,
                  background_task_running: entry.runningBackgroundTasks > 0,
                  turns_completed: entry.turnsCompleted,
                  surface_visible: this.surfaceVisibleForTelemetry(),
                },
                { cliUnavailableEvent: true },
              );
            }
          })();
        })
        .catch(failLaunch);
    } catch (error) {
      failLaunch(error);
    }
  }

  claimConfigResolver(): ConfigResolver | undefined {
    const resolver = this.configResolver;
    if (resolver) {
      clearTimeout(resolver.fallbackTimer);
      resolver.cancelProbe?.();
      this.configResolver = undefined;
    }
    return resolver;
  }

  claudeLaunched(_channelId: string): void { }

  editorAndExtensionForTelemetry(): Record<string, unknown> {
    return {};
  }

  surfaceVisible(): boolean | undefined {
    return;
  }

  surfaceVisibleForTelemetry(): boolean | undefined {
    try {
      const visible = this.surfaceVisible();
      return typeof visible === "boolean" ? visible : undefined;
    } catch {
      return;
    }
  }

  logEventDirect(_eventName: string, _metadata: unknown, _occurredAt: Date): void { }

  /* -------------------------------------------------------------- */
  /* 直连遥测（原始 @123970-124062）                                  */
  /* -------------------------------------------------------------- */

  emitDirectEvent(
    eventName: string,
    metadata: Record<string, unknown>,
    { cliUnavailableEvent = false, gate = this.telemetryGate() }: { cliUnavailableEvent?: boolean; gate?: TelemetryGate } = {},
  ): void {
    const occurredAt = new Date();
    gate.verdict.then((verdict) => {
      if (verdict === false) return;
      if (verdict !== true) {
        if (cliUnavailableEvent) this.holdForCliVerdict({ eventName, metadata, occurredAt }, verdict, gate);
        else this.reportDroppedJourneyEvent(eventName, verdict, gate);
        return;
      }
      this.postDirectEvent({ eventName, metadata, occurredAt });
    });
  }

  postDirectEvent(event: { eventName: string; metadata: unknown; occurredAt: Date }): void {
    try {
      this.logEventDirect(event.eventName, event.metadata, event.occurredAt);
    } catch (error) {
      this.logger.warn(`${event.eventName} telemetry dropped: ${error}`);
    }
  }

  holdForCliVerdict(event: { eventName: string; metadata: unknown; occurredAt: Date }, verdict: unknown, gate: TelemetryGate): void {
    if (gate.epoch !== this.configEpoch) return;
    if (this.heldDirectEventsCount() >= CliBridgeManager.MAX_HELD_DIRECT_EVENTS) {
      this.reportDroppedJourneyEvent(event.eventName, verdict, gate);
      return;
    }
    this.heldDirectEvents++;
    this.eventualCliVerdict(gate.epoch).then((eventual) => {
      if (gate.epoch !== this.configEpoch) return;
      this.heldDirectEvents--;
      if (eventual === true) this.postDirectEvent(event);
      else if (eventual === undefined) this.heldDirectEventsNoAnswer.push(event);
    });
  }

  heldDirectEventsCount(): number {
    return this.heldDirectEvents + countWhere(this.heldDirectEventsNoAnswer, (event) => event.eventName !== "direct_event_dropped");
  }

  heldDroppedMarkersCount(): number {
    return countWhere(this.heldDirectEventsNoAnswer, (event) => event.eventName === "direct_event_dropped");
  }

  settleCliAllowsTelemetry(allowed: boolean): void {
    this.cachedCliAllowsTelemetry = allowed;
    const held = this.heldDirectEventsNoAnswer;
    this.heldDirectEventsNoAnswer = [];
    if (allowed) for (const event of held) this.postDirectEvent(event);
  }

  telemetryGate(): TelemetryGate {
    return { verdict: this.cliAllowsTelemetry().catch(() => "no_answer" as const), epoch: this.configEpoch };
  }

  reportDroppedJourneyEvent(eventName: string, verdict: unknown, gate: TelemetryGate): void {
    if (this.countedDroppedAttempts.has(gate)) return;
    this.countedDroppedAttempts.add(gate);
    if (verdict === "epoch_changed") return;
    const dropped = identityString(DIRECT_TELEMETRY_EVENT_NAMES.find((name) => name === eventName));
    const marker = {
      eventName: "direct_event_dropped",
      metadata: { reason: telemetryTag("no_answer"), dropped_event: dropped },
      occurredAt: new Date(),
    };
    this.eventualCliVerdict(gate.epoch).then((eventual) => {
      if (eventual === true) this.postDirectEvent(marker);
      else if (eventual === undefined && gate.epoch === this.configEpoch && this.heldDroppedMarkersCount() < CliBridgeManager.MAX_HELD_DIRECT_EVENTS) {
        this.heldDirectEventsNoAnswer.push(marker);
      }
    });
  }

  async eventualCliVerdict(epoch: number): Promise<boolean | undefined> {
    if (epoch !== this.configEpoch) return;
    if (!this.cachedCliAuthStatusFetched) {
      try {
        this.directTelemetryEventualProbe ??= this.refreshCliAuthStatus().then(
          () => { },
          () => { },
        );
      } catch {
        return;
      }
      await this.directTelemetryEventualProbe;
    }
    return epoch === this.configEpoch ? this.cachedCliAllowsTelemetry : undefined;
  }

  async cliAllowsTelemetry(): Promise<boolean | "no_answer" | "epoch_changed"> {
    const epoch = this.configEpoch;
    await this.awaitCliAuthStatusProbe();
    if (epoch !== this.configEpoch) return this.cachedCliAllowsTelemetry === false ? false : "epoch_changed";
    return this.cachedCliAllowsTelemetry ?? "no_answer";
  }

  noteCliVerdict(verdict: { apiProvider?: string; analyticsDisabled?: boolean; otherFolder?: boolean }, epoch: number): void {
    if (verdict.apiProvider !== undefined && epoch === this.configEpoch) {
      this.settleCliAllowsTelemetry(cliVerdictAllowsTelemetry(verdict));
      if (this.authManager.noteCliApiProvider(verdict.apiProvider, !verdict.otherFolder)) this.pushStateUpdate();
      this.onCliVerdict?.(verdict as { apiProvider: string; analyticsDisabled?: boolean });
    }
  }

  noteCliVerdictFromPeer(verdict: { apiProvider?: string; analyticsDisabled?: boolean; otherFolder?: boolean }): void {
    if (this.activeOAuthQuery !== null && !this.cachedCliAuthStatusFetched) return;
    if (verdict.apiProvider === undefined) return;
    let changed = !verdict.otherFolder && this.authManager.noteRecordedApiProvider(verdict.apiProvider);
    if (!cliVerdictAllowsTelemetry(verdict)) {
      this.settleCliAllowsTelemetry(false);
      changed = this.authManager.noteCliApiProvider(verdict.apiProvider, false) || changed;
    }
    if (changed) this.pushStateUpdate();
  }

  async awaitCurrentEpochCliAuthStatusProbe(): Promise<void> {
    for (; ;) {
      const epoch = this.configEpoch;
      await this.awaitCliAuthStatusProbe();
      if (epoch === this.configEpoch) return;
    }
  }

  awaitCliAuthStatusProbe(): Promise<void> {
    if (this.cachedCliAuthStatusFetched) return Promise.resolve();
    try {
      this.directTelemetryProbe ??= this.deps.timing
        .raceWithTimeout(this.refreshCliAuthStatus(), CliBridgeManager.DIRECT_TELEMETRY_VERDICT_WAIT_MS)
        .then(
          () => { },
          () => { },
        );
    } catch {
      return Promise.resolve();
    }
    return this.directTelemetryProbe;
  }

  drawsModSurface(): boolean {
    return false;
  }

  async writeModClipboard(_text: string): Promise<boolean> {
    return false;
  }

  async keptEngineHooksWord(): Promise<string | undefined> {
    return;
  }

  async keepEngineHooksWord(_word: unknown): Promise<void> { }

  async userSettingsEnvironmentValue(name: string): Promise<string | undefined> {
    await this.initialUserSettingsLoad;
    return settingsEnvironmentValue(this.cachedUserSettings, name);
  }

  async userPluginSettings(): Promise<[unknown, unknown]> {
    await this.initialUserSettingsLoad;
    const { enabledPlugins, env } = this.cachedUserSettings as { enabledPlugins?: unknown; env?: unknown };
    return [
      enabledPlugins,
      typeof env === "object" && env !== null && "CLAUDE_CODE_PLUGIN_DIRS" in (env as Record<string, unknown>)
        ? (env as Record<string, unknown>).CLAUDE_CODE_PLUGIN_DIRS
        : undefined,
    ];
  }

  async sayKeptEngineHooksWord(): Promise<void> {
    if (this.drawsModSurface()) {
      const word = await this.keptEngineHooksWord().catch((error) => {
        this.logger.error(`Claude Code Mods: the kept word on hooks could not be read: ${errorSummary(error)}`);
        return;
      });
      this.send({ type: "request", channelId: "", requestId: randomRequestId(), request: { type: "engine_hooks_kept", word } });
    }
  }

  createEngineSurface(channelId: string, query: SdkQueryLike, otherFolder: boolean) {
    // 原始 xX 类的装配由宿主注入；此处保留装配点与全部回调形状。
    return this.deps.createEngineSurface({
      channelId,
      query,
      sendState: (available: unknown, hooked: unknown) =>
        this.send({
          type: "request",
          channelId,
          requestId: randomRequestId(),
          request: { type: "engine_surface_state", available, hooked },
        }),
      keepHooksWord: (word: unknown) => {
        if (!otherFolder) {
          this.hooksWordKeeps = this.hooksWordKeeps
            .then(() => this.keepEngineHooksWord(word))
            .catch((error) => this.logger.error(`Claude Code Mods: a word on hooks could not be kept: ${errorSummary(error)}`));
        }
      },
      askWebview: (ask: unknown, signal: AbortSignal) => this.sendRequest(channelId, { type: "engine_prompt_ask", ask }, signal),
      writeClipboard: (text: string) => this.writeModClipboard(text),
      logEvent: (event: string, data: unknown) => this.logEvent(channelId, event, data),
      log: (message: string) => this.logger.warn(message),
    });
  }

  async withChannel<T>(channelId: string | undefined, fn: (entry: BridgeChannelEntry) => Promise<T>): Promise<T> {
    if (channelId) {
      const entry = this.channels.get(channelId);
      if (entry) return fn(entry);
      if (this.pendingChannels.has(channelId)) {
        return new Promise<T>((resolve, reject) => {
          let ops = this.pendingChannelOps.get(channelId);
          if (!ops) this.pendingChannelOps.set(channelId, (ops = []));
          ops.push((value) => {
            if (value instanceof Error) reject(value);
            else fn(value as BridgeChannelEntry).then(resolve, reject);
          });
        });
      }
    }
    throw Error(`Channel not found: ${channelId}`);
  }

  drainPendingChannelOps(channelId: string, value: unknown): void {
    const ops = this.pendingChannelOps.get(channelId);
    if (!ops) return;
    this.pendingChannelOps.delete(channelId);
    for (const op of ops) op(value);
  }

  async requestToolPermission(
    channelId: string,
    toolName: string,
    inputs: unknown,
    suggestions: unknown[],
    signal: AbortSignal,
    options: { defaultToNo?: boolean; suppressAlwaysAllowRule?: boolean; toolUseId?: string; agentId?: string; plugin?: unknown },
  ): Promise<unknown> {
    if (this.experimentGates.tengu_staged_ladybug === false) {
      const channel = this.channels.get(channelId);
      if (
        channel?.chromeMcpState.status === "connected" &&
        channel.chromeToolsAutoAllowed &&
        toolName.startsWith("mcp__claude-in-chrome__")
      ) {
        return { behavior: "allow", updatedInput: inputs };
      }
    }
    const answer = await this.sendRequest(
      channelId,
      { type: "tool_permission_request", toolName, inputs, suggestions, ...options },
      signal,
    );
    notePermissionDecision(toolName, answer as { result: { behavior?: string } });
    const result = (answer as { result: { behavior?: string; updatedPermissions?: unknown } }).result;
    if (result.behavior !== "allow" || result.updatedPermissions === undefined) return result;
    const updates = Array.isArray(result.updatedPermissions) ? result.updatedPermissions : [];
    const skipPermissions = this.settings.getAllowDangerouslySkipPermissions();
    const offered = suggestions as unknown[];
    const filtered = updates.filter(
      (update) => isOfferedPermissionUpdate(update, offered) && (skipPermissions || !((update as { type?: string; mode?: string }).type === "setMode" && (update as { mode?: string }).mode === "bypassPermissions")),
    );
    if (!Array.isArray(result.updatedPermissions)) {
      this.logger.warn(`Dropping malformed permission updates in a tool-permission answer on channel ${channelId}`);
    } else if (filtered.length === updates.length) return result;
    else {
      this.logger.warn(
        `Dropping ${updates.length - filtered.length} permission update(s) the prompt did not offer (or a bypassPermissions switch while allowDangerouslySkipPermissions is off) on channel ${channelId}`,
      );
    }
    return { ...result, updatedPermissions: filtered };
  }

  async requestUserDialog(channelId: string, dialog: { dialogKind: string; payload: unknown; toolUseID?: string }, signal: AbortSignal): Promise<unknown> {
    if (!SUPPORTED_DIALOG_KINDS.includes(dialog.dialogKind)) return { behavior: "cancelled" };
    return (
      await this.sendRequest(
        channelId,
        { type: "user_dialog_request", dialogKind: dialog.dialogKind, payload: dialog.payload, toolUseID: dialog.toolUseID },
        signal,
      )
    ).result;
  }

  sendRequest(channelId: string, request: unknown, signal?: AbortSignal): Promise<{ result: unknown;[key: string]: unknown }> {
    const requestId = randomRequestId();
    let onAbort: (() => void) | undefined;
    return new Promise<{ result: unknown;[key: string]: unknown }>((resolve, reject) => {
      this.outstandingRequests.set(requestId, {
        resolve: (value) => resolve(value as { result: unknown;[key: string]: unknown }),
        reject,
      });
      if (signal) {
        onAbort = () => {
          this.outstandingRequests.delete(requestId);
          this.send({ type: "cancel_request", targetRequestId: requestId });
          reject(Error(signal.reason || "aborted"));
        };
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }
      this.send({ type: "request", channelId, requestId, request });
    }).finally(() => {
      this.outstandingRequests.delete(requestId);
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
    });
  }

  async interruptClaude(channelId: string): Promise<void> {
    const entry = this.channels.get(channelId);
    if (!entry) {
      if (this.pendingChannels.has(channelId)) {
        this.closeChannel(channelId, true, "Interrupted during launch");
        return;
      }
      this.logger.warn(`Channel not found: ${channelId}`);
      return;
    }
    try {
      await entry.query.interrupt();
      this.logger.log(`Interrupted Claude for requestId: ${channelId}`);
    } catch (error) {
      this.logger.error(`Failed to interrupt Claude: ${error}`);
    }
  }

  mayRelayEvent(_eventName: string): boolean {
    return true;
  }

  relayEvent(server: unknown, eventName: string, data: unknown): void {
    if (this.mayRelayEvent(eventName)) sendCliLogEvent(server as Parameters<typeof sendCliLogEvent>[0], eventName, data);
  }

  logEvent(channelId: string, event: string, data: unknown = {}): void {
    const entry = this.channels.get(channelId);
    if (!entry) {
      this.logger.warn(`Channel not found for logEvent: ${channelId}`);
      return;
    }
    this.relayEvent(entry.vscodeMcpServer, event, data);
  }

  feedbackSurveyConfigForClient(): unknown {
    return this.mayRelayEvent("tengu_feedback_survey_event") ? this.feedbackSurveyConfig : undefined;
  }

  reportSessionUsage(eventName: string, eventData: unknown, sessionId: string | undefined): void {
    if (!this.mayRelayEvent(eventName)) return;
    const channel = sessionId === undefined ? undefined : this.initializedChannelIds.find((id) => this.channels.get(id)?.sessionId === sessionId);
    if (channel !== undefined) {
      this.logEvent(channel, eventName, eventData as Record<string, unknown>);
      return;
    }
    if (sessionId !== undefined) {
      for (let i = this.pendingSessionUsage.length - 1; i >= 0; i--) {
        if (this.pendingSessionUsage[i]?.sessionId === sessionId) this.pendingSessionUsage.splice(i, 1);
      }
    }
    if (this.pendingSessionUsage.length >= MAX_PENDING_SESSION_USAGE) this.pendingSessionUsage.shift();
    this.pendingSessionUsage.push({ eventName, eventData, sessionId });
  }

  channelInitialized(channelId: string): void {
    const entry = this.channels.get(channelId);
    if (!entry) return;
    this.initializedChannelIds.push(channelId);
    const pending = this.pendingSessionUsage.splice(0);
    for (const item of pending) {
      if (item.sessionId === undefined || item.sessionId === entry.sessionId) this.logEvent(channelId, item.eventName, item.eventData as Record<string, unknown>);
      else this.pendingSessionUsage.push(item);
    }
  }

  async handleStartSpeechToText(_channelId: string): Promise<void> {
    throw Error("Speech-to-text is not supported in this environment");
  }

  async handleStopSpeechToText(_channelId: string): Promise<void> {
    throw Error("Speech-to-text is not supported in this environment");
  }

  async closeChannel(channelId: string, notifyClient: boolean, error?: string, startupFailureReason?: unknown): Promise<void> {
    this.logger.log(`Closing Claude on channel: ${channelId}`);
    const entry = this.channels.get(channelId);
    const pending = this.pendingChannels.get(channelId);
    if (!entry && !pending) return;
    if (notifyClient) {
      this.send({ type: "close_channel", channelId, error, ...(startupFailureReason !== undefined && { startupFailureReason }) });
    }
    if (entry) {
      entry.engineSurface?.dispose();
      const { clearActiveSessionRouting } = require("../modelProviders/runtime") as typeof import("../modelProviders/runtime");
      clearActiveSessionRouting(entry.query as object);
      entry.in.done();
      this.noteClosedProcess(
        Promise.resolve(entry.pid).then((pid) => ({ pid })),
        entry.sessionId,
      );
      try {
        await entry.query.return();
      } catch (cleanupError) {
        this.logger.warn(`Error cleaning up channel ${channelId}: ${cleanupError}`);
      }
      this.channels.delete(channelId);
      this.notifyChannelSessionsChanged();
      const index = this.initializedChannelIds.indexOf(channelId);
      if (index !== -1) this.initializedChannelIds.splice(index, 1);
      return;
    }
    if (pending) {
      pending.in.done();
      if (pending.spawnedPid !== undefined) this.noteClosedStartingProcess(pending.spawnedPid, pending.sessionId);
      this.pendingChannels.delete(channelId);
      this.notifyChannelSessionsChanged();
      pending.abandon();
      pending.answerHeldElsewhere?.(false);
      this.drainPendingChannelOps(channelId, Error(error ?? "Channel closed mid-launch"));
    }
  }

  transportMessage(channelId: string, message: unknown, done: unknown, timedSend: boolean): void {
    const stream = this.channels.get(channelId)?.in ?? this.pendingChannels.get(channelId)?.in;
    if (!stream) {
      this.logger.warn(`Channel not found for io_message: ${channelId}`);
      return;
    }
    if ((message as { type?: string }).type === "user") {
      const entry = this.channels.get(channelId);
      if (entry) {
        entry.turnComplete = false;
        entry.atRest = false;
      }
      if (entry?.browserDisconnectNoticePending === true) {
        const rewritten = browserDisconnectNotice(message);
        if (rewritten !== undefined) {
          message = rewritten;
          entry.browserDisconnectNoticePending = false;
        }
      }
      if (entry !== undefined && entry.chromeMcpState.status === "connected" && entry.chromeMcpState.noBrowsers === true) {
        this.checkBrowsersForBanner(channelId, entry);
      }
      if (typeof (message as { uuid?: unknown }).uuid === "string") {
        (entry?.outstandingSendUuids ?? this.pendingChannels.get(channelId)?.outstandingSendUuids)?.push((message as { uuid: string }).uuid);
      }
      stream.enqueue(message);
      if (timedSend) markTimedSendEnqueued(entry?.responseTiming ?? this.pendingChannels.get(channelId)?.responseTiming, performance.now());
    }
    if (done) stream.done();
  }

  private readonly checkpointBusyGuard: () => boolean;

  hasBusyChannel(): boolean {
    for (const entry of this.channels.values()) {
      if (!entry.atRest) return true;
    }
    return false;
  }

  async shutdown(): Promise<void> {
    this.shutDown = true;
    getSharedCheckpointReviewStore().clearBusyGuard(this.checkpointBusyGuard);
    clearTimeout(this.commandsPushTimer);
    this.claimConfigResolver()?.reject(Error("Host shutting down"));
    this.stopFollowingConfigHome();
    this.fromClientStream.done();
    for (const controller of this.abortControllers.values()) controller.abort();
    this.abortControllers.clear();
    await this.closeAllChannels();
    for (const pending of this.pendingChannels.values()) {
      pending.abandon();
      pending.answerHeldElsewhere?.(false);
      if (pending.spawnedPid !== undefined) this.noteClosedStartingProcess(pending.spawnedPid, pending.sessionId);
    }
    this.pendingChannels.clear();
    for (const channelId of [...this.pendingChannelOps.keys()]) this.drainPendingChannelOps(channelId, Error("Host shutting down"));
    // 在途的 webview→宿主请求(权限卡/对话框等)必须显式失败:否则它们的 promise 永不决议,
    // webview 侧对应对话框一直转圈。init 清扫路径(见 processRequest 的 case "init")早已这么做,
    // shutdown 漏了这一步。
    for (const pending of [...this.outstandingRequests.values()]) pending.reject(Error("Host shutting down"));
    this.outstandingRequests.clear();
  }

  async closeAllChannels(): Promise<void> {
    const channelIds = [...this.channels.keys(), ...this.pendingChannels.keys()];
    await Promise.all(channelIds.map((channelId) => this.closeChannel(channelId, false)));
  }

  restartSessionsWhenIdle(exceptQuery?: unknown, skip?: (entry: BridgeChannelEntry) => boolean): void {
    const viaWrapper = this.cliRunsThroughWrapper();
    for (const pending of this.pendingChannels.values()) {
      if (viaWrapper || pending.spawnedPid !== undefined) pending.restartAtTurnBoundary = true;
    }
    for (const [channelId, entry] of this.channels) {
      if (entry.query === exceptQuery) continue;
      // 有意添加(非原版):调用方可跳过特定会话 —— 见 handleRequest 的供应商切换处,
      // 会话级路由覆盖的会话不重启(closeChannel 会 clearActiveSessionRouting,重启即丢覆盖)。
      if (skip?.(entry)) continue;
      if (this.mayRestartNow(entry)) this.closeChannel(channelId, true);
      else entry.restartAtTurnBoundary = true;
    }
  }

  /** 立即重连**单个**会话:空闲即关(webview 会重开并重读路由缓存),忙则留到轮次边界。
   *  与 restartSessionsWhenIdle 同语义,只是不收窄到全部通道。 */
  private restartSessionChannel(channelId: string): void {
    const entry = this.channels.get(channelId);
    if (entry === undefined) return;
    if (this.mayRestartNow(entry)) void this.closeChannel(channelId, true);
    else entry.restartAtTurnBoundary = true;
  }

  /** 该会话是否设了会话级路由覆盖(有覆盖即不应被全局切换的重连清掉)。 */
  private hasSessionRoutingOverride(entry: BridgeChannelEntry): boolean {
    try {
      // 必须走同步访问器:providerSettings().getSessionRouting 是 async 门面(返回 Promise),
      // 拿它与 null 比较恒为 true → 所有会话被跳过、自动重连彻底失效。
      const { hasSessionRoutingOverrideSync } = require("../modelProviders/runtime") as typeof import("../modelProviders/runtime");
      return hasSessionRoutingOverrideSync(entry.query as object);
    } catch (error) {
      // fail-open(按无覆盖处理,不挡重连),但失败必须留痕,否则"覆盖会话被重连清掉"无从归因。
      this.logger.error(`会话路由覆盖探测失败(按无覆盖处理): ${errorSummary(error)}`);
      return false;
    }
  }

  mayRestartNow(entry: BridgeChannelEntry): boolean {
    const status = entry.remoteControlState.status;
    return entry.atRest && (entry.query as unknown) !== (this.activeOAuthQuery as unknown) && status !== "connected" && status !== "connecting";
  }

  channelOnSession(sessionId: string): BridgeChannelEntry | undefined {
    for (const entry of this.channels.values()) {
      if (entry.sessionId === sessionId) return entry;
    }
    return;
  }

  sessionIdsWithChannels(): string[] {
    const ids = new Set<string>();
    for (const entry of [...this.channels.values(), ...this.pendingChannels.values()]) {
      if (entry.sessionId !== undefined) ids.add(entry.sessionId);
    }
    return [...ids];
  }

  hasChannelOnSession(sessionId: string): boolean {
    if (this.channelOnSession(sessionId)) return true;
    for (const pending of this.pendingChannels.values()) {
      if (pending.sessionId === sessionId) return true;
    }
    return false;
  }

  isSessionLiveInOtherSurface(_sessionId: string): boolean | undefined {
    return;
  }

  mayResumeInterruptedTurn(_sessionId: string, _cwd: string | undefined): Promise<{ kind: "rerun" } | { kind: "left"; newestMessageAt?: number } | undefined> {
    return Promise.resolve(undefined);
  }

  monotonicNow(): number {
    return performance.now();
  }

  seesOtherProcesses(): boolean {
    return false;
  }

  waitForOtherProcessesToRelease(_sessionId: string, _timeoutMs: number): Promise<"free" | "held" | "own-cli-busy"> {
    return Promise.resolve("free");
  }

  noteClosedProcess(process: Promise<{ pid?: number }>, sessionId: string | undefined): void {
    process.then(
      (result) => {
        const pid = result?.pid;
        if (typeof pid === "number" && pid > 0) {
          this.closedProcesses.set(pid, {
            sessionId,
            token: this.claudeProcesses.get(pid),
            closedAt: this.monotonicNow(),
            started: true,
          });
        }
      },
      () => { },
    );
  }

  noteStartEnded(pid: number): void {
    const record = this.closedProcesses.get(pid);
    if (record !== undefined && !record.started) {
      record.started = true;
      record.closedAt = this.monotonicNow();
    }
  }

  noteClosedStartingProcess(pid: number, sessionId: string | undefined): void {
    this.closedProcesses.set(pid, {
      sessionId,
      token: this.claudeProcesses.get(pid),
      closedAt: this.monotonicNow(),
      started: false,
    });
  }

  async closedProcessStillRuns(sessionId: string): Promise<boolean> {
    for (const [pid, record] of this.closedProcesses) {
      const windowMs = record.started ? CLOSED_PROCESS_WINDOW_MS : CLOSED_PROCESS_START_WINDOW_MS;
      if (this.monotonicNow() - record.closedAt > windowMs || !isProcessRunning(pid)) {
        this.closedProcesses.delete(pid);
        continue;
      }
      if (record.sessionId !== sessionId) continue;
      const token = record.token ?? this.claudeProcesses.get(pid);
      if (token !== undefined) {
        const current = await readProcessStartToken(pid);
        if (current !== undefined && !tokensOverlap(current, token)) {
          this.closedProcesses.delete(pid);
          continue;
        }
      }
      return true;
    }
    return false;
  }

  forgetClosedProcess(pid: number): void {
    this.closedProcesses.delete(pid);
  }

  noteSpawnedProcess(pid: number): void {
    this.closedProcesses.delete(pid);
    this.claudeProcesses.set(pid, undefined);
    this.onOwnProcessSpawned?.(pid);
    this.onClaudeProcessIdKnown?.(pid);
    this.readOwnProcessToken(pid);
  }

  async sessionMayStillRun(sessionId: string): Promise<boolean> {
    return this.hasChannelOnSession(sessionId) || (await this.closedProcessStillRuns(sessionId));
  }

  onInterruptedTurnRerunRequested(_sessionId: string): void { }

  onSessionTurnCompleted(_sessionId: string): void { }

  /* -------------------------------------------------------------- */
  /* 登录（原始 runLogin/sendAuthUrl/loginViaQuery/loginToGateway）   */
  /* -------------------------------------------------------------- */

  runLogin(method: string, signal: AbortSignal, requestId: string, run: (login: PendingLogin) => Promise<unknown>): Promise<unknown> {
    let resolve: (value: unknown) => void;
    let reject: (error: unknown) => void;
    const login: PendingLogin = {
      method,
      promise: new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      }),
      waitingForUrl: [requestId],
    };
    this.pendingLogin = login;
    signal.addEventListener(
      "abort",
      () => {
        login.cancelled = true;
      },
      { once: true },
    );
    const clear = () => {
      if (this.pendingLogin === login) this.pendingLogin = null;
    };
    run(login).then(
      (value) => {
        clear();
        resolve!(value);
      },
      (error) => {
        clear();
        reject!(error);
      },
    );
    return login.promise;
  }

  sendAuthUrl(requestId: string, login: PendingLogin): void {
    if (!hasAuthUrlToDeliver(login) || login.cancelled) return;
    this.send({
      type: "request",
      channelId: "",
      requestId: randomRequestId(),
      request: { type: "auth_url", url: login.manualUrl, gatewayCode: login.gatewayCode, method: login.method, loginRequestId: requestId },
    });
  }

  async loginViaQuery(
    query: { claudeAuthenticate(claudeAi: boolean): Promise<unknown>; claudeOAuthWaitForCompletion(): Promise<unknown> },
    method: string,
    signal: AbortSignal,
    login: PendingLogin,
  ): Promise<unknown> {
    const oauthQuery = query as NonNullable<CliBridgeManager["activeOAuthQuery"]>;
    this.activeOAuthQuery = oauthQuery;
    try {
      const { manualUrl, automaticUrl } = (await withAbortSignal(oauthQuery.claudeAuthenticate(method === "claudeai"), signal)) as {
        manualUrl: string;
        automaticUrl: string;
      };
      login.manualUrl = manualUrl;
      for (const waiting of login.waitingForUrl.splice(0)) this.sendAuthUrl(waiting, login);
      const completion = oauthQuery.claudeOAuthWaitForCompletion();
      completion.catch(() => { });
      try {
        await withAbortSignal(this.openURL(automaticUrl), signal);
      } catch (error) {
        if (error instanceof LoginCancelled) throw error;
        this.logger.warn(`Failed to open browser: ${error}`);
      }
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => reject(new LoginCancelled(signal.reason));
        signal.addEventListener("abort", onAbort, { once: true });
        if (signal.aborted) {
          onAbort();
          return;
        }
        completion.then(
          () => {
            signal.removeEventListener("abort", onAbort);
            resolve();
          },
          (error) => {
            signal.removeEventListener("abort", onAbort);
            reject(error instanceof Error ? error : Error(String(error)));
          },
        );
      });
      let notice: unknown;
      this.invalidateConfigCache();
      const refreshed = this.refreshCliAuthStatus().then((status) => {
        if (status) this.onLoginComplete();
        return status;
      });
      const status = await withAbortSignal(refreshed, signal);
      if (!status && notice === undefined) throw Error("Failed to retrieve auth status after login");
      return { auth: this.authManager.statusForWebview(status) ?? null, notice };
    } finally {
      this.activeOAuthQuery = null;
      for (const [channelId, entry] of this.channels) {
        if (entry.restartAtTurnBoundary && this.mayRestartNow(entry)) this.closeChannel(channelId, true);
      }
    }
  }

  async loginToGateway(signal: AbortSignal, login: PendingLogin): Promise<unknown> {
    if (!this.gatewaySignInOffered()) throw Error("Authentication is not supported in this environment");
    const { saveBegan, failure } = await runGatewayLogin({
      binaryInfo: this.getClaudeBinary(),
      logger: this.logger,
      signal,
      ask: this.askGatewayQuestion.bind(this),
      onCode: (code) => {
        if (hasAuthUrlToDeliver(login)) return;
        login.manualUrl = code.verificationUri;
        login.gatewayCode = { detail: code.detail, userCode: code.userCode };
        for (const waiting of login.waitingForUrl.splice(0)) this.sendAuthUrl(waiting, login);
        if (code.browserUrl !== undefined) {
          this.openURL(code.browserUrl).catch((error) => {
            this.logger.warn(`Failed to open browser: ${error}`);
          });
        }
      },
    });
    if (!saveBegan) {
      if (failure !== undefined) throw new LoginFailureError(failure);
      if (signal.aborted) throw new LoginCancelled(signal.reason);
      return { auth: null };
    }
    if (failure === undefined) gatewaySignInCount++;
    this.invalidateConfigCache();
    this.onOrganizationSignIn();
    const status = await withAbortSignal(this.refreshCliAuthStatus(), AbortSignal.timeout(10000)).catch(() => undefined);
    this.onLoginComplete();
    if (failure !== undefined) throw new LoginFailureError(failure);
    return status === undefined ? { auth: null, notice: "Signed in to Cloud gateway." } : { auth: this.authManager.statusForWebview(status) };
  }

  get runsGatewaySignIn(): boolean {
    return false;
  }

  gatewaySignInOffered(): boolean {
    return this.cachedGatewaySignInOffered && this.runsGatewaySignIn && !this.authManager.skipsAuthLogin();
  }

  askGatewayQuestion(question: Record<string, unknown>, signal: AbortSignal): Promise<boolean> {
    return this.sendRequest("", { type: "gateway_question", ...question }, signal).then(
      (answer) => (answer as { accept?: boolean; state?: unknown; shown?: unknown }).accept === true && (answer as { state?: unknown }).state === question.state && (answer as { shown?: unknown }).shown === question.shown,
      () => false,
    );
  }

  async logout(): Promise<boolean> {
    const binaryInfo = this.getClaudeBinary();
    const { command, args } = buildCliCommand(binaryInfo, ["auth", "logout"]);
    const child = nodeSpawn(command, args, { env: { ...process.env, ...binaryInfo.env }, shell: false, windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    const exitCode = await new Promise<number>((resolve) => {
      child.on("close", (code) => resolve(code ?? 1));
      child.on("error", (error) => {
        stderr += error.message;
        resolve(1);
      });
    });
    if (exitCode !== 0) {
      this.logger.error(`claude auth logout exited ${exitCode}: ${stderr}`);
      return false;
    }
    return true;
  }

  claudeAiFeatureGate({ hostBearer }: { hostBearer: boolean }): boolean {
    if (!hostBearer) {
      return this.authManager.cliOnStoredClaudeAiLogin({
        answered: this.cachedCliAuthStatusFetched,
        status: this.cachedCliAuthStatus,
      });
    }
    if (!this.authManager.hasClaudeAiOAuthBearer()) return false;
    if (!this.cachedCliAuthStatusFetched || this.cliRunsThroughWrapper()) return true;
    return this.authManager.cliStatusNamesClaudeAiLogin(this.cachedCliAuthStatus);
  }

  claudeAiFeatureGates(): string {
    return `${this.claudeAiFeatureGate({ hostBearer: true })}/${this.claudeAiFeatureGate({ hostBearer: false })}`;
  }

  getAuthStatus(): unknown {
    if (!this.cachedCliAuthStatusFetched) {
      const firstFetch = !this.cliAuthStatusFetch;
      const epoch = this.configEpoch;
      this.refreshCliAuthStatus().then(() => {
        if (firstFetch && this.cachedCliAuthStatusFetched && epoch === this.configEpoch) this.pushStateUpdate();
      });
      return this.authManager.getAuthStatus?.();
    }
    const status = this.authManager.statusForWebview(this.cachedCliAuthStatus);
    return status && { ...status, settled: true };
  }

  cliReportedAccountEmail(): string | null | undefined {
    if (!this.cachedCliAuthStatusFetched || this.authManager.isThirdPartyProvider()) return;
    const status = this.cachedCliAuthStatus as { email?: unknown } | undefined;
    if (status === undefined) return null;
    return typeof status.email === "string" && status.email !== "" ? status.email : undefined;
  }

  cliReportedOrganizationName(): string | undefined {
    return this.cliReportedAccountEmail() ? this.cachedCliOrganizationName : undefined;
  }

  namesItsLoginStill(epoch: number, channelId: string): boolean {
    const query = this.channels.get(channelId)?.query;
    return epoch === this.configEpoch && !this.isLoginInFlight() && query !== undefined && !this.signInHosts.has(query);
  }

  isAuthProbeInFlight(): boolean {
    return this.cliAuthStatusFetch !== null;
  }

  isLoginInFlight(): boolean {
    return this.pendingLogin !== null;
  }

  noteCliStartError(failure: CliStartFailure | undefined): boolean {
    const previous = this.cliStartFailure;
    this.cliStartFailure = failure;
    if ((previous === undefined) !== (failure === undefined)) {
      this.cliStartChangePushed = false;
      return true;
    }
    const changed = previous?.reason !== failure?.reason || previous?.cause !== failure?.cause;
    this.cliStartChangePushed = changed && !this.cliStartChangePushed;
    return this.cliStartChangePushed;
  }

  retryCliStartCheck(): void {
    if (this.cliStartFailure === undefined) return;
    this.invalidateConfigCache();
    this.pushStateUpdate();
  }

  refreshCliAuthStatus(): Promise<unknown> {
    if (this.cliAuthStatusFetch) return this.cliAuthStatusFetch;
    let binaryInfo: ClaudeBinaryResolution;
    try {
      binaryInfo = this.getClaudeBinary();
    } catch (error) {
      if (this.noteCliStartError({ reason: unsupportedPlatformReason(error), cause: "program" })) {
        this.logger.error(`claude auth status not run: ${error}`);
        this.pushStateUpdate();
      }
      return Promise.resolve(undefined);
    }
    const directRun = binaryInfo.viaProcessWrapper === false;
    const { command, args } = buildCliCommand(binaryInfo, ["auth", "status", "--json"]);
    const epoch = this.configEpoch;
    const epochIsCurrent = () => epoch === this.configEpoch;
    const featureGatesBefore = this.claudeAiFeatureGates();
    let retired = false;
    let pushAfterTimeout = false;
    this.cliAuthStatusFetch = new Promise((resolve) => {
      let settled = false;
      const finish = (status: unknown, failure: CliStartFailure | undefined) => {
        if (settled) return;
        settled = true;
        if (epochIsCurrent()) {
          if (failure === undefined) {
            this.cachedCliAuthStatus = status;
            this.cachedCliAuthStatusFetched = true;
          }
          this.cliAuthStatusFetch = null;
          if (this.noteCliStartError(failure)) {
            if (retired) this.pushStateUpdate();
            else pushAfterTimeout = true;
          }
        }
        resolve(status);
      };
      const spawnFailed = (error: unknown) => {
        this.logger.error(`claude auth status spawn failed: ${error}`);
        const folderReason = cliFolderError(this.cwd, error);
        finish(
          undefined,
          folderReason !== undefined
            ? { reason: folderReason, cause: "folder" }
            : { reason: spawnFailureMessage(command, error, directRun), cause: binaryInfo.viaProcessWrapper === true ? "wrapper" : "program" },
        );
      };
      let child: ReturnType<typeof nodeSpawn>;
      try {
        child = nodeSpawn(command, args, { cwd: this.cwd, env: { ...process.env, ...binaryInfo.env }, shell: false, windowsHide: true });
      } catch (error) {
        queueMicrotask(() => spawnFailed(error));
        return;
      }
      let stdout = "";
      (child.stdout as NodeJS.ReadableStream | null)?.on("data", (chunk) => {
        stdout += chunk.toString();
      });
      child.on("error", spawnFailed);
      child.on("close", () => {
        let apiProviderChanged = false;
        let apiProvider: { apiProvider: string; analyticsDisabled?: boolean } | undefined;
        let configDirectory: { value: string | undefined } | undefined;
        try {
          const raw = JSON.parse(stdout) as Record<string, unknown>;
          if (epochIsCurrent()) {
            this.cachedForcedLoginMethod = parseForcedLoginMethod(raw);
            this.cachedGatewaySignInOffered = raw.gatewaySignInOffered === true;
            this.settleCliAllowsTelemetry(cliVerdictAllowsTelemetry(raw as { apiProvider?: unknown; analyticsDisabled?: unknown }));
            if (typeof raw.apiProvider === "string") {
              apiProvider = {
                apiProvider: raw.apiProvider,
                analyticsDisabled: typeof raw.analyticsDisabled === "boolean" ? raw.analyticsDisabled : undefined,
              };
            }
            apiProviderChanged = this.authManager.noteCliApiProvider(apiProvider?.apiProvider);
            if (apiProvider === undefined && apiProviderChanged) this.onRecordedReportRetired?.();
            this.cachedCliProjectsDirectory = typeof raw.projectsDirectory === "string" ? raw.projectsDirectory : undefined;
            this.cachedCliOrganizationName = typeof raw.orgName === "string" || raw.orgName === null ? (raw.orgName as string | undefined) : undefined;
            if (!directRun) configDirectory = { value: undefined };
            else if (typeof raw === "object" && raw !== null && "configDirectory" in raw) configDirectory = { value: raw.configDirectory as string | undefined };
          }
          finish(mapCliAuthStatus(raw), undefined);
          if (epochIsCurrent() && (apiProviderChanged || this.claudeAiFeatureGates() !== featureGatesBefore)) this.pushStateUpdate();
        } catch (parseError) {
          this.logger.error(`claude auth status parse failed: ${parseError}`);
          finish(undefined, {
            reason: sanitizeMessage(`Running ${command} did not give a readable answer to the sign-in status check.`),
            cause: "answer",
          });
          return;
        }
        if (apiProvider !== undefined) this.onCliVerdict?.(apiProvider);
        if (configDirectory !== undefined) {
          this.deps.adoptConfigDirectory(configDirectory.value, (error) => this.logger.error(`Failed to follow a moved config home: ${error}`));
        }
      });
    });
    const afterTimeout = () => {
      retired = true;
      const shouldRetire = epochIsCurrent() && !this.cachedCliAuthStatusFetched && this.authManager.retireRecordedReport();
      if (shouldRetire) this.onRecordedReportRetired?.();
      if (shouldRetire || pushAfterTimeout) this.pushStateUpdate();
    };
    this.deps.timing.raceWithTimeout(this.cliAuthStatusFetch, CliBridgeManager.DIRECT_TELEMETRY_VERDICT_WAIT_MS).then(afterTimeout, afterTimeout);
    return this.cliAuthStatusFetch;
  }

  invalidateConfigCache(): void {
    this.configEpoch++;
    this.claimConfigResolver()?.reject(Error("Config cache invalidated"));
    this.config = undefined;
    this.settledConfig = undefined;
    this.configFromSeed = false;
    this.lastRemoteControlStartupVerdict = undefined;
    this.configCwd = undefined;
    this.cachedClaudeSettings = undefined;
    this.cachedCliAuthStatus = undefined;
    this.cachedCliAuthStatusFetched = false;
    this.cliStartFailure = undefined;
    this.cliStartChangePushed = false;
    this.cachedCliAllowsTelemetry = undefined;
    this.heldDirectEventsNoAnswer = [];
    this.heldDirectEvents = 0;
    this.authManager.clearCliApiProvider();
    this.cachedCliProjectsDirectory = undefined;
    this.cachedCliOrganizationName = undefined;
    this.directTelemetryProbe = null;
    this.directTelemetryEventualProbe = null;
    this.cliAuthStatusFetch = null;
    this.storedStartupConfig?.invalidate();
  }

  loadConfig(): Promise<Record<string, unknown>> {
    if (this.config) return this.config;
    let resolver: ConfigResolver;
    const promise = new Promise<Record<string, unknown>>((resolve, reject) => {
      resolver = { resolve, reject, fallbackTimer: undefined } as ConfigResolver;
      this.configResolver = resolver;
      resolver!.fallbackTimer = setTimeout((r) => this.startFallbackProbe(r as ConfigResolver), 500, resolver!);
    }).catch((error) => {
      this.logger.error(`Failed to load config cache: ${error}`);
      if (this.config === promise) this.config = undefined;
      if (this.configResolver === resolver!) this.configResolver = undefined;
      throw error;
    });
    this.config = promise;
    promise.then(
      (value) => {
        if (this.config === promise) {
          this.settledConfig = value;
          this.keepStartupConfig();
        }
      },
      () => { },
    );
    return promise;
  }

  storedStartupConfigOff(): boolean {
    return this.experimentGates.tengu_vscode_stored_startup_config === false;
  }

  keepStartupConfig(): void {
    if (this.storedStartupConfigOff()) this.storedStartupConfig?.forget();
    else if (this.settledConfig !== undefined && this.configCwd === path.resolve(this.cwd) && !this.configFromSeed) {
      this.storedStartupConfig?.keep(this.settledConfig, this.configCwd as string);
    }
  }

  lendStartupSeed(): { config: Record<string, unknown>; cwd: string; remoteControlStartup?: boolean } | undefined {
    if (this.settledConfig === undefined || this.configCwd === undefined || this.isLoginInFlight()) return;
    return { config: this.settledConfig, cwd: this.configCwd, remoteControlStartup: this.lastRemoteControlStartupVerdict };
  }

  surfaceCwd(): string {
    return this.lastLaunchCwd ?? path.resolve(this.cwd);
  }

  adoptStartupSeed(cwd: string = this.surfaceCwd()): void {
    if (this.config !== undefined || this.isLoginInFlight()) return;
    const seed = this.peerStartupSeed?.(cwd);
    if (seed === undefined || seed.cwd !== cwd) return;
    this.config = Promise.resolve(seed.config);
    this.settledConfig = seed.config;
    this.configCwd = seed.cwd;
    this.configFromSeed = true;
    this.lastRemoteControlStartupVerdict ??= seed.remoteControlStartup;
  }

  startFallbackProbe(resolver: ConfigResolver): void {
    if (this.configResolver !== resolver) return;
    if (this.shutDown) {
      this.configResolver = undefined;
      resolver.reject(Error("Host shutting down"));
      return;
    }
    const state: { cancelled: boolean; retire?: () => void } = { cancelled: false };
    const controller = new AbortController();
    resolver.cancelProbe = () => {
      state.cancelled = true;
      state.retire?.();
      controller.abort();
    };
    const finish = (done: () => void) => {
      if (state.cancelled) return;
      if (this.configResolver === resolver) this.configResolver = undefined;
      done();
    };
    this.spawnConfigProbe(state, controller.signal).then(
      (value) => finish(() => resolver.resolve(value)),
      (error) => finish(() => resolver.reject(error)),
    );
  }

  releaseConfigResolver(resolver: ConfigResolver, epoch: number): void {
    if (this.shutDown) {
      resolver.reject(Error("Host shutting down"));
      return;
    }
    if (this.configEpoch !== epoch || this.configResolver !== undefined) {
      resolver.reject(Error("config invalidated mid-launch"));
      return;
    }
    resolver.cancelProbe = undefined;
    this.configResolver = resolver;
    resolver.fallbackTimer = setTimeout((r) => this.startFallbackProbe(r as ConfigResolver), 0, resolver);
  }

  async spawnConfigProbe(state: { cancelled: boolean; retire?: () => void } = { cancelled: false }, signal?: AbortSignal): Promise<Record<string, unknown>> {
    this.logger.log("Loading config cache by launching Claude (no channel)...");
    const epoch = this.configEpoch;
    const launchSeq = ++this.launchCount;
    const input = new PushStream<unknown>();
    const query = (await this.spawnClaude(
      input,
      undefined,
      async () => ({ behavior: "deny", message: "Config loading only" }),
      undefined,
      this.cwd,
      "default",
      false,
      { type: "disabled" },
      undefined,
      undefined,
      undefined,
      () => !state.cancelled,
      undefined,
      undefined,
      undefined,
      { CLAUDE_CODE_CONFIG_PROBE: "1" },
      undefined,
      signal,
    )) as SdkQueryLike;
    const retire = () => {
      input.done();
      query.return().catch(() => { });
    };
    if (state.cancelled) {
      retire();
      throw Error("config probe cancelled");
    }
    state.retire = retire;
    let initialize: InitializeResultLike;
    try {
      initialize = (await query.initializationResult()) as never;
    } catch (error) {
      retire();
      throw error;
    }
    if (state.cancelled) throw Error("config probe cancelled");
    this.noteCliVerdict({ apiProvider: initialize.account?.apiProvider, analyticsDisabled: initialize.analytics_disabled }, epoch);
    try {
      const settings = await query.getSettings();
      if (this.configEpoch === epoch && !state.cancelled) this.cachedClaudeSettings = settings;
    } catch (error) {
      if (!state.cancelled) this.logger.error(`Failed to fetch Claude settings: ${error}`);
    }
    if (state.cancelled) throw Error("config probe cancelled");
    if (this.configEpoch !== epoch) {
      retire();
      throw Error("config invalidated mid-probe");
    }
    this.modelListsLaunchSeq = launchSeq;
    this.lastRemoteControlStartupVerdict = this.remoteControlAutoEnableOn(initialize) && initialize.remote_control_available !== false;
    this.remoteControlAvailable = false; // 用户偏好：禁用远程控制（/remote-control 命令、菜单项与自动 seeding 依赖此门控）
    this.configCwd = path.resolve(this.cwd);
    Promise.resolve()
      .then(() => (this.configEpoch === epoch && !state.cancelled ? this.afterConfigProbe(query, epoch) : undefined))
      .catch((error) => {
        this.logger.warn(`after-probe hook failed: ${error}`);
      })
      .finally(retire);
    return initialize;
  }

  /* -------------------------------------------------------------- */
  /* MCP 状态/设置/hook（原始 125215-125330）                          */
  /* -------------------------------------------------------------- */

  async getMcpServers(channelId: string): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      try {
        return {
          type: "get_mcp_servers_response",
          mcpServers: (await entry.query.mcpServerStatus()).filter((server) => server.name !== "claude-vscode"),
        };
      } catch (error) {
        this.logger.error("Failed to get MCP server status", String(error));
        return { type: "get_mcp_servers_response", error: (error instanceof Error && error.message) || String(error) };
      }
    });
  }

  async refreshClaudeSettings(channelId: string): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      try {
        return { type: "refresh_claude_settings_response", claudeSettings: await entry.query.getSettings() };
      } catch {
        this.logger.error("Failed to refresh Claude settings", "");
        return { type: "refresh_claude_settings_response" };
      }
    });
  }

  async getHooksListing(channelId: string): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      try {
        return { type: "get_hooks_listing_response", listing: await entry.query.getHooksListing() };
      } catch {
        this.logger.error("Failed to get hooks listing", "");
        return { type: "get_hooks_listing_response" };
      }
    });
  }

  async editHook(channelId: string, edit: unknown): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      let before: Record<string, unknown>;
      try {
        before = await entry.query.getHooksListing();
      } catch (error) {
        return this.editHookFailed(error);
      }
      let stoppedReason: unknown;
      try {
        await this.hooksConfigManager.edit(edit, entry.cwd);
      } catch (error) {
        if (!(error instanceof StoppedEditError)) return this.editHookFailed(error);
        this.logger.warn(`claude edit-hook was stopped before it exited; checking the listing: ${error.message}`);
        stoppedReason = error.reason;
      }
      const matchers = this.deps.hookEditMatchers;
      if (matchers.editIsReplaceOfExisting(edit as Record<string, unknown>) && matchers.listingContainsEdit(before, edit as Record<string, unknown>)) {
        return { type: "edit_hook_response", listing: before, ...(stoppedReason !== undefined ? { pending: true, unconfirmed: stoppedReason } : {}) };
      }
      const { listing, changed } = await this.listHooksUntil(entry, before, (after) => matchers.listingContainsEdit(after, edit as Record<string, unknown>));
      return { type: "edit_hook_response", listing, ...(!changed && { pending: true }), ...(!changed && stoppedReason !== undefined ? { unconfirmed: stoppedReason } : {}) };
    });
  }

  editHookFailed(error: unknown): unknown {
    this.logger.error("Failed to edit hook", String(error));
    return {
      type: "edit_hook_response",
      error: (error instanceof Error && error.message) || String(error),
      ...(error instanceof HookEditRefusedError && { refusal: error.refusal }),
    };
  }

  async listHooksUntil(entry: BridgeChannelEntry, previous: Record<string, unknown>, matches: (listing: Record<string, unknown>) => boolean) {
    const { state, changed } = await this.reReadUntil(() => entry.query.getHooksListing(), previous, matches, "hooks");
    return { listing: state, changed };
  }

  async runInBackground(channelId: string, toolUseId: unknown): Promise<unknown> {
    if (typeof toolUseId !== "string" || toolUseId === "") {
      return { type: "run_in_background_response", backgrounded: false, error: "No call named" };
    }
    try {
      return { type: "run_in_background_response", backgrounded: await this.withChannel(channelId, (entry) => entry.query.backgroundTasks(toolUseId)) };
    } catch (error) {
      this.logger.error("Failed to move a task to the background", String(error));
      return { type: "run_in_background_response", backgrounded: false, disabled: String(error).includes(BACKGROUND_TASK_DISABLED_MESSAGE), error: String(error) };
    }
  }

  async stopSubagent(channelId: string, taskId: unknown): Promise<unknown> {
    try {
      await this.withChannel(channelId, (entry) => entry.query.stopTask(taskId as string));
      return { type: "stop_subagent_response" };
    } catch (error) {
      this.logger.error("Failed to stop task", String(error));
      return { type: "stop_subagent_response", error: String(error) };
    }
  }

  async getTaskOutput(channelId: string, taskId: unknown): Promise<unknown> {
    try {
      const { output, total_bytes, truncated } = await this.withChannel(channelId, (entry) => entry.query.getTaskOutput(taskId as string));
      return { type: "get_task_output_response", output, totalBytes: total_bytes, truncated };
    } catch (error) {
      return { type: "get_task_output_response", error: String(error) };
    }
  }

  async getSubagentTranscript(sessionId: unknown, agentId: unknown, after: unknown): Promise<unknown> {
    if (!isSessionId(sessionId) || !/^[A-Za-z0-9_-]{1,128}$/.test(agentId as string)) {
      return { type: "get_subagent_transcript_response", error: "Not a session and agent id" };
    }
    try {
      const store = await this.deps.sessionStores.load(this.cwd, this.logger);
      const reader = this.deps.makeHostReader({ subagentId: agentId as string, projectsDir: this.deps.customProjectsDirectory() });
      const frames = await store.readSessionForHost(sessionId as string, reader);
      const { frames: cropped, from } = cropFramesAfterCount(frames, after);
      return {
        type: "get_subagent_transcript_response",
        messages: this.stampReplayedFrames(cropped),
        ...(from !== undefined && { from }),
      };
    } catch (error) {
      this.logger.error("Failed to read sub-agent transcript", String(error));
      return { type: "get_subagent_transcript_response", error: String(error) };
    }
  }

  async getContextUsage(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "get_context_usage_response",
        usage: await entry.query.getContextUsage(),
      }));
    } catch (error) {
      this.logger.error("Failed to get context usage", String(error));
      return { type: "get_context_usage_response", error: String(error) };
    }
  }

  async getUsage(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => {
        const epoch = this.configEpoch;
        const sessionId = entry.sessionId;
        const read = ++entry.sessionTotalsReads;
        const usage = await entry.query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET();
        if (this.configEpoch === epoch) {
          this.relayUsageWindows(usage);
          if (sessionId !== undefined) this.noteSessionTotals(entry, sessionId, usage, epoch, read);
        }
        return { type: "get_usage_response", usage };
      });
    } catch (error) {
      this.logger.error("Failed to get usage", String(error));
      return { type: "get_usage_response", error: String(error) };
    }
  }

  relayUsageWindows(usage: Record<string, unknown>): void {
    try {
      // 原始 S5e：usage.rate_limits → unifiedWindows 的换算由宿主注入（rateLimitsToWindows）。
      const windows = this.deps.rateLimitsToWindows?.(usage.rate_limits);
      if (windows) this.relayPanelUsageWindows(windows);
    } catch (error) {
      this.logger.warn(`panel_usage_update relay from get_usage failed: ${error}`);
    }
  }

  relayPanelUsageWindows(windows: unknown): void {
    if (this.authManager.isThirdPartyProvider()) return;
    this.onRateLimitWindows(windows);
  }

  afterLogin(_query: unknown): Promise<void> {
    return Promise.resolve();
  }

  afterConfigProbe(_query: unknown, _epoch: number): Promise<void> {
    return Promise.resolve();
  }

  async relayUsageWindowsFromProcess(session: { usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET(options?: { skipBehaviors?: boolean }): Promise<Record<string, unknown>> }, epoch: number = this.configEpoch): Promise<unknown> {
    try {
      const usage = await this.deps.timing.raceWithTimeout(
        session.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }),
        this.usageReadTimeoutMs,
      );
      if (usage === undefined) {
        this.logger.warn("usage meter read timed out");
        return;
      }
      if (this.configEpoch !== epoch) {
        this.logger.warn("usage meter read discarded: the account changed meanwhile");
        return;
      }
      this.relayUsageWindows(usage);
    } catch (error) {
      this.logger.warn(`usage meter read failed: ${error}`);
    }
  }

  async askSideQuestion(channelId: string | undefined, question: string, history: Array<{ question: string; response: string; fallbackNotice?: string }> | undefined, signal: AbortSignal): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout((c) => c.abort(Error("Side question timed out")), CliBridgeManager.SIDE_QUESTION_TIMEOUT_MS, controller);
    const cancel = () => controller.abort(Error("Side question cancelled"));
    if (signal.aborted) cancel();
    else signal.addEventListener("abort", cancel, { once: true });
    if (channelId) {
      this.sideQuestionControllers.get(channelId)?.abort(Error("Side question superseded by a newer one"));
      this.sideQuestionControllers.set(channelId, controller);
    }
    const cancelled = new Promise<never>((_resolve, reject) => {
      const onAbort = () => {
        const { reason } = controller.signal;
        if (reason instanceof Error) {
          reject(reason);
          return;
        }
        reject(Error("Side question cancelled"));
      };
      if (controller.signal.aborted) onAbort();
      else controller.signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      const answered = this.withChannel(channelId as string, async (entry) => {
        const answer = await entry.query.askSideQuestion(question, {
          signal: controller.signal,
          ...(history?.length && {
            history: history.map((item) => ({
              question: item.question,
              response: item.response,
              ...(item.fallbackNotice && { fallback_notice: item.fallbackNotice }),
            })),
          }),
        });
        return {
          type: "side_question_response",
          response: answer === null ? null : answer.response,
          synthetic: answer?.synthetic ?? false,
          ...(answer?.refusalFallback && { fallbackNotice: answer.refusalFallback.content }),
        };
      });
      answered.catch(() => { });
      return await Promise.race([cancelled, answered]);
    } catch (error) {
      if (controller.signal.aborted) this.logger.log("Side question cancelled", String(error));
      else this.logger.error("Failed to ask side question", String(error));
      return { type: "side_question_response", error: error instanceof Error ? error.message : String(error) };
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", cancel);
      if (channelId && this.sideQuestionControllers.get(channelId) === controller) this.sideQuestionControllers.delete(channelId);
    }
  }

  async setMcpServerEnabled(channelId: string, serverName: string, enabled: boolean): Promise<unknown> {
    return this.withChannel(
      channelId,
      async (entry) => (
        this.logger.log(`[MCP Management] ${enabled ? "Enabling" : "Disabling"} server: ${serverName}`),
        await entry.query.toggleMcpServer(serverName, enabled),
        { type: "set_mcp_server_enabled_response" }
      ),
    );
  }

  async reconnectMcpServer(channelId: string, serverName: string): Promise<unknown> {
    return this.withChannel(
      channelId,
      async (entry) => (
        this.logger.log(`[MCP Management] Reconnecting server: ${serverName}`),
        await entry.query.reconnectMcpServer(serverName),
        { type: "reconnect_mcp_server_response" }
      ),
    );
  }

  async authenticateMcpServer(channelId: string, serverName: string): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      const server = (await entry.query.mcpServerStatus()).find((candidate) => candidate.name === serverName);
      if (!server?.config) throw Error(`Server "${serverName}" not found`);
      const config = server.config;
      if (config.type === "claudeai-proxy") return this.authenticateClaudeAIProxy(config);
      if (config.type === "sse" || config.type === "http") {
        const auth = await entry.query.mcpAuthenticate(serverName);
        if (auth.error) throw Error(auth.error);
        if (auth.authUrl) {
          try {
            await this.openURL(auth.authUrl);
          } catch (error) {
            this.logger.warn(`Failed to open browser: ${error}`);
          }
        }
        return { type: "authenticate_mcp_server", authUrl: auth.authUrl, requiresUserAction: auth.requiresUserAction, isWebUI: this.isWebUI() };
      }
      throw Error(`Server type "${config.type}" does not support authentication`);
    });
  }

  async authenticateClaudeAIProxy(config: Record<string, unknown>): Promise<unknown> {
    const orgUUID = this.authManager.getOrganizationUUID?.() ?? (await this.authManager.fetchOrganizationUUID?.());
    const origin = CLAUDE_AI_ORIGIN;
    const proxyId = String(config.id).replace(/^mcprs/, "mcpsrv");
    const url = orgUUID
      ? `${origin}/api/organizations/${orgUUID}/mcp/start-auth/${proxyId}?product_surface=claude-vscode`
      : `${origin}/customize/connectors`;
    try {
      await this.openURL(url);
    } catch (error) {
      this.logger.warn(`Failed to open browser: ${error}`);
    }
    return { type: "authenticate_mcp_server", authUrl: url, requiresUserAction: true };
  }

  isWebUI(): boolean {
    return false;
  }

  async clearMcpServerAuth(channelId: string, serverName: string): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      const server = (await entry.query.mcpServerStatus()).find((candidate) => candidate.name === serverName);
      if (!server?.config) throw Error(`Server "${serverName}" not found`);
      if (server.config.type === "claudeai-proxy") {
        throw Error("Cannot clear authentication for claudeai-proxy servers (uses session cookies)");
      }
      if (server.config.type !== "sse" && server.config.type !== "http") {
        throw Error(`Server type "${server.config.type}" does not support authentication`);
      }
      const cleared = await entry.query.mcpClearAuth(serverName);
      if (cleared.error) throw Error(cleared.error);
      return { type: "clear_mcp_server_auth" };
    });
  }

  async submitMcpOAuthCallbackUrl(channelId: string, serverName: string, callbackUrl: string): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      const submitted = await entry.query.mcpSubmitOAuthCallbackUrl(serverName, callbackUrl);
      if (submitted?.error) throw Error(submitted.error);
      return { type: "submit_mcp_oauth_callback_url" };
    });
  }

  /* -------------------------------------------------------------- */
  /* Chrome MCP 启停（原始 ensureChromeMcpEnabled/disableChromeMcp）   */
  /* -------------------------------------------------------------- */

  async ensureChromeMcpEnabled(channelId: string, options?: { bySetting?: { flips: number } }): Promise<unknown> {
    return this.withChannel(channelId, (entry) =>
      this.runChromeOperation(entry, async () => {
        const bySetting = options?.bySetting !== undefined;
        if (
          options?.bySetting !== undefined &&
          (options.bySetting.flips !== this.chromeSettingFlipCount ||
            this.channels.get(channelId) !== entry ||
            entry.chromeToolsAutoAllowed ||
            entry.chromeMcpState.status === "connected" ||
            entry.chromeMcpState.status === "connecting")
        ) {
          return { type: "ensure_chrome_mcp_enabled_response", wasDisabled: false };
        }
        const wasDisconnected = entry.chromeMcpState.status === "disconnected";
        const wasError = entry.chromeMcpState.status === "error";
        const noBrowsers = entry.chromeMcpState.status === "connected" && entry.chromeMcpState.noBrowsers === true;
        const autoAllowedBefore = entry.chromeToolsAutoAllowed;
        this.logEvent(channelId, "chrome_mcp_ensure_enabled", { bySetting });
        try {
          if (!bySetting) entry.chromeToolsAutoAllowed = true;
          entry.chromeMcpState = { status: "connecting" };
          await this.pushChannelStateUpdate(channelId);
          if (bySetting) {
            entry.chromePinSent = true;
            await entry.query.setMcpPermissionModeOverride(CHROME_MCP_SERVER_NAME, "default");
          }
          const serverConfig = this.getChromeMcpServerConfig();
          if (wasError) {
            await this.setChannelMcpServers(entry, (servers) => {
              const { [CHROME_MCP_SERVER_NAME]: _removed, ...rest } = servers;
              return rest;
            });
          }
          await this.setChannelMcpServers(entry, (servers) => ({ ...servers, [CHROME_MCP_SERVER_NAME]: serverConfig }));
          if (!bySetting && entry.chromePinSent) {
            await entry.query
              .setMcpPermissionModeOverride(CHROME_MCP_SERVER_NAME, null)
              .catch((error) =>
                this.logger.warn(
                  `Could not lift the ask-first setting on Claude in Chrome's tools after @browser; they will keep asking for permission as in default mode: ${error}`,
                ),
              );
          }
          entry.browserDisconnectNoticePending = false;
          entry.chromeMcpState = noBrowsers ? { status: "connected", noBrowsers: true } : { status: "connected" };
          await this.pushChannelStateUpdate(channelId);
          if (!bySetting) this.checkBrowsersForBanner(channelId, entry);
          return { type: "ensure_chrome_mcp_enabled_response", wasDisabled: wasDisconnected };
        } catch (error) {
          entry.chromeToolsAutoAllowed = autoAllowedBefore;
          const message = error instanceof Error ? error.message : "Unknown error";
          entry.chromeMcpState = { status: "error", error: message };
          await this.pushChannelStateUpdate(channelId);
          throw error;
        }
      }),
    );
  }

  async checkBrowsersForBanner(channelId: string, entry: BridgeChannelEntry): Promise<void> {
    const state = entry.chromeMcpState;
    if (state.status !== "connected" || this.browserChecksRunning.has(state)) return;
    this.browserChecksRunning.add(state);
    const stillCurrent = () => this.channels.get(channelId) === entry && entry.chromeMcpState === state;
    try {
      let { browsers } = await entry.query.getChromeBrowsers();
      if (browsers.length === 0) {
        await sleep(this.browserJoinWaitMs);
        if (!stillCurrent()) return;
        browsers = (await entry.query.getChromeBrowsers()).browsers;
      }
      const none = browsers.length === 0;
      if (!stillCurrent() || none === (state.noBrowsers === true)) return;
      entry.chromeMcpState = none ? { status: "connected", noBrowsers: true } : { status: "connected" };
      await this.pushChannelStateUpdate(channelId);
    } catch (error) {
      if (stillCurrent()) {
        this.logger.warn(
          `Could not list the browsers connected to Claude in Chrome, so the browser banner above the prompt was left as it was: ${error}`,
        );
      }
    } finally {
      this.browserChecksRunning.delete(state);
    }
  }

  async setChannelMcpServers(entry: BridgeChannelEntry, updater: (servers: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
    const queued = entry.mcpServersQueue.then(async () => {
      const servers = updater(entry.mcpServers);
      const result = await entry.query.setMcpServers(servers);
      if (result.errors && Object.keys(result.errors).length > 0) {
        throw Error(
          Object.entries(result.errors)
            .map(([name, error]) => `${name}: ${error}`)
            .join(", "),
        );
      }
      entry.mcpServers = servers;
    });
    entry.mcpServersQueue = queued.catch(() => { });
    return queued;
  }

  async disableChromeMcp(channelId: string, options?: { quiet?: boolean }): Promise<{ type: string; wasEnabled: boolean }> {
    return this.withChannel(channelId, (entry) =>
      this.runChromeOperation(entry, async () => {
        if (options?.quiet === true && (entry.chromeToolsAutoAllowed || entry.chromeMcpState.status === "disconnected")) {
          return { type: "disable_chrome_mcp_response", wasEnabled: false };
        }
        const noticeWanted = options?.quiet === true || !entry.chromeToolsAutoAllowed;
        let wasEnabled = false;
        await this.setChannelMcpServers(entry, (servers) => {
          const { [CHROME_MCP_SERVER_NAME]: chromeServer, ...rest } = servers;
          wasEnabled = chromeServer !== undefined;
          return rest;
        });
        entry.chromeMcpState = { status: "disconnected" };
        entry.chromeToolsAutoAllowed = false;
        if (wasEnabled && noticeWanted) entry.browserDisconnectNoticePending = true;
        await this.pushChannelStateUpdate(channelId);
        if (wasEnabled && !noticeWanted) {
          const uuid = crypto.randomUUID();
          const synthetic = {
            type: "user",
            uuid,
            session_id: "",
            parent_tool_use_id: null,
            isSynthetic: true,
            message: { role: "user", content: BROWSER_DISCONNECT_MESSAGE },
          };
          entry.turnComplete = false;
          entry.atRest = false;
          entry.outstandingSendUuids.push(uuid);
          entry.in.enqueue(synthetic);
        }
        return { type: "disable_chrome_mcp_response", wasEnabled };
      }),
    );
  }

  async createNewBrowserTab(): Promise<unknown> {
    throw Error("createNewBrowserTab must be implemented by subclass");
  }

  getChromeMcpServerConfig(): unknown {
    throw Error("getChromeMcpServerConfig must be implemented by subclass");
  }

  async askDebuggerHelp(_channelId: string): Promise<unknown> {
    throw Error("askDebuggerHelp must be implemented by subclass");
  }

  getAdditionalMcpServers(): Record<string, unknown> {
    return {};
  }

  getInitialDebuggerState(): Record<string, unknown> {
    return { status: "inactive" };
  }

  getInitialJupyterState(): Record<string, unknown> {
    return { status: "inactive" };
  }

  registerVSCodeMcpServerTools(_instance: unknown): void { }

  async enableJupyterMcp(_channelId: string): Promise<unknown> {
    throw Error("enableJupyterMcp must be implemented by subclass");
  }

  async disableJupyterMcp(_channelId: string): Promise<unknown> {
    throw Error("disableJupyterMcp must be implemented by subclass");
  }

  /* -------------------------------------------------------------- */
  /* Remote Control（原始 toggleRemoteControl 一带）                   */
  /* -------------------------------------------------------------- */

  async toggleRemoteControl(channelId: string, enable: boolean): Promise<unknown> {
    // 纯本地模式：禁止远程控制与外网反向穿透
    this.logger.log(`Remote Control is disabled in pure local mode`);
    return { type: "toggle_remote_control_response" };
  }

  seedsRemoteControlAtLaunch(): boolean {
    return this.lastRemoteControlStartupVerdict === true && this.knownRemoteControlAtStartup !== false && this.remoteControlAvailable !== false;
  }

  remoteControlStartupOpen(channelId: string, entry: BridgeChannelEntry): boolean {
    if (this.channels.get(channelId) !== entry) return false;
    return entry.remoteControlStartup === "seeded" || (entry.remoteControlStartup === undefined && entry.remoteControlState.status === "disconnected");
  }

  settleRemoteControlStartup(channelId: string, entry: BridgeChannelEntry): void {
    if (this.channels.get(channelId) !== entry || entry.remoteControlStartup !== "seeded") return;
    entry.remoteControlStartup = "decided";
    if (entry.remoteControlState.status === "connecting") {
      entry.remoteControlState = { status: "disconnected" };
      this.pushChannelStateUpdate(channelId);
    }
  }

  /* -------------------------------------------------------------- */
  /* processRequest（原始 @125795-126638；请求方法名逐一核对）          */
  /* -------------------------------------------------------------- */

  async handleRequest(request: Record<string, unknown>): Promise<void> {
    const controller = new AbortController();
    try {
      this.abortControllers.set(request.requestId as string, controller);
      const response = await this.processRequest(request, controller.signal);
      this.send({ type: "response", requestId: request.requestId, response });
      // 有意添加(非原版):全局供应商切换成功后,让空闲会话在 turn 边界自动重连,
      // 使新路由(端点/模型/key)在下次发消息即生效,无需手动 reload window。
      // 置于 response 之后避免把切换请求的应答吞掉。
      // 设了会话级路由覆盖的会话**跳过**:closeChannel 会 clearActiveSessionRouting,
      // 重启即销毁用户的"仅此会话用这个模型"意图(见 restartSessionsWhenIdle 的 skip 参)。
      try {
        const { shouldRestartSessionsAfterRoutingChange } = await import("../modelProviders/routingEnv.js");
        if (shouldRestartSessionsAfterRoutingChange((request as { type?: unknown }).type)
            || shouldRestartSessionsAfterRoutingChange((request.request as { type?: unknown } | undefined)?.type)) {
          this.restartSessionsWhenIdle(undefined, (entry) => this.hasSessionRoutingOverride(entry));
        }
      } catch (restartError) {
        this.logger.warn(`路由切换后自动重连失败(忽略): ${String(restartError)}`);
      }
    } catch (error) {
      if (error instanceof LoginCancelled) this.logger.log(`Client request ${(request.request as { type?: string }).type} cancelled: ${error.message}`);
      else if (error instanceof RequestNotSent) this.logger.log(`Client request ${(request.request as { type?: string }).type} deferred: ${error.message}`);
      else if (error instanceof LoginFailureError) this.logger.error(`Error processing client request: ${errorSummary(error)}`);
      else this.logger.error(`Error processing client request: ${error}`);
      this.send({
        type: "response",
        requestId: request.requestId,
        response: { type: "error", error: error instanceof Error ? error.message : String(error) },
      });
    } finally {
      this.abortControllers.delete(request.requestId as string);
    }
  }

  onWebviewFocusedHook(): void {
    this.onWebviewFocused?.();
  }

  async processRequest(envelope: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    const channelId = envelope.channelId as string | undefined;
    const request = envelope.request as Record<string, unknown>;
    switch (request.type) {
      case "init": {
        let sweptStaleChannels = false;
        if (this.clientInitImpliesFreshClient && !channelId) {
          const channelIds = [...this.channels.keys(), ...this.pendingChannels.keys()];
          sweptStaleChannels = channelIds.length > 0;
          const outstanding = [...this.outstandingRequests.values()];
          this.outstandingRequests.clear();
          for (const pending of outstanding) pending.reject(Error("The client reloaded before this request was answered"));
          for (const id of channelIds) this.closeChannel(id, false);
          for (const [requestId, controller] of this.abortControllers) {
            if (requestId === envelope.requestId) continue;
            controller.abort();
            this.abortControllers.delete(requestId);
          }
          this.sweepClientScopedState();
        }
        this.onClientInit?.();
        await this.sayKeptEngineHooksWord();
        if (!this.chatKeybindingsAwaited) {
          await this.deps.timing.raceWithTimeout(this.chatKeybindingsLoad, KEYBINDINGS_ANSWER_WINDOW_MS);
          this.chatKeybindingsAwaited = true;
        }
        const authStatus = this.getAuthStatus();
        const entry = channelId ? this.channels.get(channelId) : undefined;
        if (this.cachedCurrentRepo === undefined) {
          const repo = await this.teleportService.detectCurrentRepository();
          if (repo) {
            const [owner, name] = repo.split("/");
            if (owner && name) this.cachedCurrentRepo = { owner, name };
          }
        }
        const currentRepo = this.cachedCurrentRepo;
        this.chatKeybindingsAnswered = true;
        return {
          type: "init_response",
          state: {
            sweptStaleChannels,
            defaultCwd: this.cwd,
            openNewInTab: this.openNewInTab,
            showTerminalBanner: this.showTerminalBanner,
            showReviewUpsellBanner: this.showReviewUpsellBanner || false,
            isOnboardingEnabled: this.experimentGates.tengu_vscode_onboarding === true,
            isOnboardingDismissed: this.getIsOnboardingDismissed(),
            authStatus,
            cliStartError: this.cliStartFailure?.reason,
            cliStartErrorCause: this.cliStartFailure?.cause,
            loginPromptDisabled: this.authManager.isAuthLoginDisabled(),
            modelSetting: this.getModelSetting(),
            thinkingLevel: this.settings.getThinkingLevel(),
            initialPermissionMode: this.settings.getInitialPermissionMode(),
            allowDangerouslySkipPermissions: this.settings.getAllowDangerouslySkipPermissions(),
            artifactAutoOpen: this.getArtifactAutoOpen(),
            platform: this.getPlatform(),
            speechToTextEnabled: this.isSpeechToTextEnabled(),
            speechToTextMicDenied: this.isSpeechToTextMicDenied(),
            marketplaceType: this.getMarketplaceType(),
            useCtrlEnterToSend: this.settings.getUseCtrlEnterToSend(),
            ctrlJInsertsNewline: this.ctrlJInsertsNewline,
            scrollToBottomOnSend: this.settings.getScrollToBottomOnSend(),
            showMessageTimestamps: this.settings.getShowMessageTimestamps(),
            focusViewEnabled: this.settings.getFocusView(),
            spellcheckEnabled: this.settings.getSpellcheckEnabled(),
            spellcheckUserWords: this.settings.getSpellcheckUserWords(),
            bookmarksSupported: this.bookmarksSupported(),
            chromeMcpState: entry?.chromeMcpState ?? { status: "disconnected" },
            browserIntegrationSupported: this.isBrowserIntegrationSupported(),
            debuggerMcpState: entry?.debuggerMcpState ?? this.getInitialDebuggerState(),
            jupyterMcpState: entry?.jupyterMcpState ?? this.getInitialJupyterState(),
            remoteControlState: entry?.remoteControlState ?? { status: "disconnected" },
            spinnerVerbsConfig: this.settings.getSpinnerVerbsConfig(),
            settings: this.cachedUserSettings,
            claudeSettings: this.cachedClaudeSettings,
            currentRepo,
            experimentGates: this.experimentGates,
            feedbackSurveyConfig: this.feedbackSurveyConfigForClient(),
            remoteControlAutoEnableDefault: this.remoteControlAutoEnableDefault,
            remoteControlAutoConnectDefault: this.remoteControlAutoConnectDefault,
            remoteControlAvailable: this.remoteControlAvailable,
          },
        };
      }
      case "webview_css_health": {
        // 有意诊断通道（第 22 轮真机 CSS 崩溃排查新增）：**原版宿主/webview 双侧均无此
        // 请求类型**（extension.js 与 webview/index.js grep 'webview_css_health' 零命中；
        // 原版未知类型走 default → throw Error("Unknown request type.")@3014349），
        // 故本 case 属还原侧附加诊断行为，而非对原版的还原偏差，勿当偏差清除。
        // 可读性核对：入站消息的 uiChannel DQn 摘要行（panelController
        // .logIncomingWebviewMessage → serializeWebviewMessageForLog，uiChannel.ts:135）
        // 会把字符串/数组/对象值压成形状摘要，但 type 名（safeLowercaseName 放行
        // "webview_css_health"）与全部布尔键原样保留；完整诊断数据由本 case 自身的
        // logger.log(JSON.stringify(request)) 原样落盘——request 直取 envelope.request，
        // 不经过 DQn 投影，诊断可读性不受脱敏影响。发送方 restored/webview-src/main.tsx
        // （注释归批次 X）。
        this.logger.log("Webview CSS health: " + JSON.stringify(request));
        return {};
      }
      case "get_claude_state": {
        this.adoptStartupSeed();
        const settled = this.settledConfig !== undefined;
        const stored =
          settled || this.isLoginInFlight() || this.storedStartupConfigOff()
            ? undefined
            : this.storedStartupConfig?.read(this.surfaceCwd());
        if (stored !== undefined) {
          this.loadConfig().then(
            () => this.pushStateUpdate(),
            () => this.pushStateUpdate(),
          );
          return { type: "get_claude_state_response", config: stored, cached: true, stored: true };
        }
        const config = await this.loadConfig();
        this.pushStateUpdate();
        return { type: "get_claude_state_response", config, cached: settled };
      }
      case "get_mcp_servers":
        return await this.getMcpServers(channelId as string);
      case "refresh_claude_settings":
        return await this.refreshClaudeSettings(channelId as string);
      case "refresh_remote_control_lock":
        return { type: "refresh_remote_control_lock_response", lockReason: await this.readRemoteControlPolicyLock(channelId as string) };
      case "get_hooks_listing":
        return await this.getHooksListing(channelId as string);
      case "edit_hook":
        return await this.editHook(channelId as string, request.edit);
      case "get_context_usage":
        return await this.getContextUsage(channelId as string);
      case "run_in_background":
        return await this.runInBackground(channelId as string, request.toolUseId);
      case "stop_subagent":
        return await this.stopSubagent(channelId as string, request.taskId);
      case "get_task_output":
        return await this.getTaskOutput(channelId as string, request.taskId);
      case "get_subagent_transcript":
        return await this.getSubagentTranscript(request.sessionId, request.agentId, request.after);
      case "get_usage":
        return await this.getUsage(channelId as string);
      case "side_question":
        return await this.askSideQuestion(channelId, request.question as string, request.history as Array<{ question: string; response: string; fallbackNotice?: string }> | undefined, signal as AbortSignal);
      case "set_mcp_server_enabled": {
        if (!channelId) throw Error("channelId is required for set_mcp_server_enabled");
        return await this.setMcpServerEnabled(channelId, request.serverName as string, request.enabled as boolean);
      }
      case "reconnect_mcp_server": {
        if (!channelId) throw Error("channelId is required for reconnect_mcp_server");
        return await this.reconnectMcpServer(channelId, request.serverName as string);
      }
      case "authenticate_mcp_server": {
        if (!channelId) throw Error("channelId is required for authenticate_mcp_server");
        return await this.authenticateMcpServer(channelId, request.serverName as string);
      }
      case "clear_mcp_server_auth": {
        if (!channelId) throw Error("channelId is required for clear_mcp_server_auth");
        return await this.clearMcpServerAuth(channelId, request.serverName as string);
      }
      case "submit_mcp_oauth_callback_url": {
        if (!channelId) throw Error("channelId is required for submit_mcp_oauth_callback_url");
        return await this.submitMcpOAuthCallbackUrl(channelId, request.serverName as string, request.callbackUrl as string);
      }
      case "ensure_chrome_mcp_enabled": {
        if (!channelId) throw Error("channelId is required for ensure_chrome_mcp_enabled");
        return await this.ensureChromeMcpEnabled(channelId);
      }
      case "disable_chrome_mcp": {
        if (!channelId) throw Error("channelId is required for disable_chrome_mcp");
        return await this.disableChromeMcp(channelId);
      }
      case "ask_debugger_help": {
        if (!channelId) throw Error("channelId is required for ask_debugger_help");
        return await this.askDebuggerHelp(channelId);
      }
      case "enable_jupyter_mcp": {
        if (!channelId) throw Error("channelId is required for enable_jupyter_mcp");
        return await this.enableJupyterMcp(channelId);
      }
      case "disable_jupyter_mcp": {
        if (!channelId) throw Error("channelId is required for disable_jupyter_mcp");
        return await this.disableJupyterMcp(channelId);
      }
      case "toggle_remote_control": {
        if (!channelId) throw Error("channelId is required for toggle_remote_control");
        return await this.toggleRemoteControl(channelId, request.enable as boolean);
      }
      case "create_new_browser_tab":
        return await this.createNewBrowserTab();
      case "list_sessions_request":
        return this.listSessions(request.entryPoint);
      case "resolve_session_request":
        return this.resolveSession(request.sessionId as string);
      case "get_current_selection":
        // 宿主侧编辑器选区追踪需要 selectionTracker dep——占位返回空选区
        return { type: "get_current_selection_response", selection: void 0 };
      case "new_conversation_tab":
        // newConversationTab 需要面板控制器 tab 管理——占位空响应
        return { type: "new_conversation_tab_response" };
      case "open_in_editor":
        return { type: "open_in_editor_response" };
      case "rename_tab":
        return { type: "rename_tab_response" };
      case "show_notification":
        return { type: "show_notification_response" };
      case "await_config_home_request": {
        for (let attempt = 0; attempt < 2 && !this.deps.configHomeSettled(); attempt++) {
          const epoch = this.configEpoch;
          await this.awaitCliAuthStatusProbe();
          if (epoch === this.configEpoch) break;
        }
        return { type: "await_config_home_response" };
      }
      case "rename_session":
        return this.renameSession(request.sessionId, request.title);
      case "generate_session_title":
        return this.generateSessionTitle(request.channelId as string, request.description as string);
      case "message_rated":
        return this.messageRated(request);
      case "submit_feedback":
        return this.submitFeedback(request);
      case "reveal_feedback_report":
        await this.revealFeedbackReport(request.path as string);
        return { type: "reveal_feedback_report_response" };
      case "archive_session":
        return this.archiveSession(request.sessionId as string);
      case "unarchive_session":
        return this.unarchiveSession(request.sessionId as string);
      case "unarchive_sessions":
        await this.unarchiveSessions(request.sessionIds as string[]);
        return { type: "unarchive_sessions_response" };
      case "webview_focused":
        this.onWebviewFocused?.();
        return { type: "webview_focused_response" };
      case "get_collapsed_panel_sections":
        return { type: "get_collapsed_panel_sections_response", sections: this.settings.getCollapsedPanelSections() };
      case "update_collapsed_panel_sections": {
        const toggle = this.deps.parsePanelSectionToggle(request.toggle);
        if (toggle) await this.settings.setCollapsedPanelSections(this.deps.mergeCollapsedPanelSections(this.settings.getCollapsedPanelSections(), toggle));
        return { type: "update_collapsed_panel_sections_response" };
      }
      case "get_session_list_filter":
        return { type: "get_session_list_filter_response", filter: this.settings.getSessionListFilter() };
      case "update_session_list_filter":
        await this.settings.setSessionListFilter(this.deps.normalizeSessionListFilter(request.filter));
        return { type: "update_session_list_filter_response" };
      case "get_session_groups":
        return this.getSessionGroups();
      case "update_session_groups":
        return this.updateSessionGroups(request.groups);
      case "update_session_section_collapse_state":
        return this.updateSessionSectionCollapseState(request.patch);
      case "list_remote_sessions":
        return this.listRemoteSessions(request.background === true);
      case "teleport_session":
        return this.teleportSession(request.sessionId as string);
      case "checkout_branch":
        return this.checkoutBranch(request.branch as string);
      case "check_git_status":
        return this.checkGitStatus();
      case "update_skipped_branch":
        return this.updateSkippedBranch(request.sessionId, request.branch, request.failed);
      case "open_file":
        this.openFile(request.filePath as string, request.location);
        return { type: "open_file_response" };
      case "get_session_request":
        return this.getSession(request.sessionId as string, request.purpose as string | undefined);
      case "list_files_request":
        return { type: "list_files_response", files: await this.findFiles(request.pattern as string | undefined) };
      case "get_terminal_contents":
        this.logEvent(channelId || "", "get_terminal_contents");
        return { type: "get_terminal_contents_response", content: await this.getTerminalContents(request.terminalName as string) };
      case "open_diff":
        return this.openDiff(
          request.originalFilePath as string,
          request.newFilePath as string,
          request.edits,
          (request.supportMultiEdits as boolean) || false,
          signal,
          channelId,
          request.diffToken,
        );
      case "accept_diff":
        return {
          type: "accept_diff_response",
          found: await this.acceptDiff(request.channelId, request.filePath, request.diffToken),
        };
      case "open_content":
        return this.openContent(request.content as string, request.fileName as string, request.editable as boolean, signal);
      case "open_markdown_preview":
        return this.openMarkdownPreview(channelId as string, request.content as string, request.title as string, request.enableComments as boolean);
      case "remove_plan_comment":
        return this.removePlanComment(channelId as string, request.commentId as string);
      case "close_plan_preview":
        return this.closePlanPreview(channelId as string);
      case "open_plan":
        return await this.openPlan(channelId as string, request.inEditor);
      case "get_asset_uris":
        return { type: "asset_uris_response", assetUris: this.getAssetUris() };
      case "open_url":
        await this.openURL(request.url as string);
        return { type: "open_url_response" };
      case "set_permission_mode":
        return this.setPermissionMode(channelId, request.mode, request.userInitiated);
      case "persist_session_permission_mode":
        return this.persistSessionPermissionMode(request.sessionId, request.mode, request.previousSessionId, request.carriedFromStore);
      case "get_session_bookmarks":
        return { type: "get_session_bookmarks_response", bookmarks: await this.bookmarkStore(request.sessionId as string).list() };
      case "update_session_bookmark": {
        const { sessionId, uuid, bookmark } = request;
        return { type: "update_session_bookmark_response", bookmarks: await this.bookmarkStore(sessionId as string).update(uuid as string, bookmark) };
      }
      case "get_bookmarked_responses": {
        const { sessionId, uuids } = request;
        return { type: "get_bookmarked_responses_response", texts: await this.bookmarkStore(sessionId as string).responses(uuids) };
      }
      case "set_level":
        return this.setLevel(channelId, request.level);
      case "set_model":
        return this.setModel(channelId, request.model);
      case "set_thinking_level":
        return this.setThinkingLevel(channelId, request.thinkingLevel);
      case "apply_settings":
        return this.applySettings(channelId, request.settings, request.flagsOnly, request.scope);
      case "get_applied_settings": {
        const target = channelId || "";
        return this.withChannel(target, async (entry) => {
          let applied: unknown;
          try {
            applied = (await entry.query.getSettings()).applied;
          } catch (error) {
            this.logger.warn("Failed to read applied Claude settings:", error);
          }
          return { type: "get_applied_settings_response", ...(applied !== undefined && { applied }) };
        });
      }
      case "get_output_style": {
        const target = channelId || "";
        return this.withChannel(target, async (entry) => {
          const [settings, initialize] = await Promise.all([entry.query.getSettings(), entry.query.initializationResult()]);
          const outputStyle = (settings.effective as Record<string, unknown> | undefined)?.outputStyle;
          return {
            type: "get_output_style_response",
            ...(typeof outputStyle === "string" && { outputStyle }),
            availableStyles: entry.outputStyles ?? initialize.available_output_styles,
          };
        });
      }
      case "get_output_style_locations":
        return this.withChannel(channelId || "", async (entry) => ({
          type: "get_output_style_locations_response",
          project: path.join(".claude", "output-styles"),
          user: this.deps.outputStyleToolkit.abbreviateHome(await this.userOutputStylesDir(entry)),
        }));
      case "create_output_style":
        return this.createOutputStyle(channelId || "", request.draft, request.level, request.replace);
      case "list_permission_rules":
        return this.listPermissionRules(channelId as string);
      case "add_permission_rules":
        return this.addPermissionRules(channelId, request.rules, request.behavior, request.destination);
      case "remove_permission_rule":
        return this.removePermissionRule(channelId, request.rule, request.behavior, request.source);
      case "set_focus_view":
        return this.setFocusView(request.enabled);
      case "get_auth_status":
        return { type: "get_auth_status_response", status: this.getAuthStatus() };
      case "login": {
        if (!this.authManager) throw Error("Authentication is not supported in this environment");
        const { method } = request as { method: string };
        while (this.pendingLogin !== null) {
          const existing = this.pendingLogin;
          if (hasAuthUrlToDeliver(existing)) this.sendAuthUrl(envelope.requestId as string, existing);
          else existing.waitingForUrl.push(envelope.requestId as string);
          try {
            return { type: "login_response", ...((await withAbortSignal(existing.promise, signal as AbortSignal)) as Record<string, unknown>) };
          } catch (error) {
            if (!(error instanceof LoginCancelled) || (signal as AbortSignal | undefined)?.aborted) throw error;
          } finally {
            const index = existing.waitingForUrl.indexOf(envelope.requestId as string);
            if (index !== -1) existing.waitingForUrl.splice(index, 1);
          }
        }
        if (method === "gateway") {
          return { type: "login_response", ...((await this.runLogin(method, signal as AbortSignal, envelope.requestId as string, (login) => this.loginToGateway(signal as AbortSignal, login))) as Record<string, unknown>) };
        }
        const firstChannel = this.channels.values().next().value;
        if (firstChannel) {
          this.signInHosts.add(firstChannel.query);
          const result = await this.runLogin(method, signal as AbortSignal, envelope.requestId as string, (login) => this.loginViaQuery(firstChannel.query as never, method, signal as AbortSignal, login));
          this.afterLogin(firstChannel.query).catch((error) => {
            this.logger.warn(`after-login hook failed: ${error}`);
          });
          return { type: "login_response", ...(result as Record<string, unknown>) };
        }
        const input = new PushStream<unknown>();
        const queryPromise = this.spawnClaude(
          input,
          undefined,
          async () => ({ behavior: "deny", message: "Auth only" }),
          undefined,
          this.cwd,
          "default",
          false,
          { type: "disabled" },
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          true,
          undefined,
          undefined,
          undefined,
          signal,
        ) as Promise<SdkQueryLike>;
        const retire = (query: SdkQueryLike) => {
          input.done();
          query.return().catch(() => { });
        };
        let query: SdkQueryLike;
        try {
          query = await withAbortSignal(queryPromise, signal as AbortSignal);
        } catch (error) {
          if (error instanceof LoginCancelled) queryPromise.then(retire, () => { });
          throw error;
        }
        const cleanup = () => retire(query);
        try {
          const result = await this.runLogin(method, signal as AbortSignal, envelope.requestId as string, (login) => this.loginViaQuery(query as never, method, signal as AbortSignal, login));
          this.afterLogin(query)
            .finally(cleanup)
            .catch((error) => {
              this.logger.warn(`after-login hook failed: ${error}`);
            });
          return { type: "login_response", ...(result as Record<string, unknown>) };
        } catch (error) {
          cleanup();
          throw error;
        }
      }
      case "submit_oauth_code": {
        const { code } = request as { code: string };
        const oauthQuery = this.activeOAuthQuery;
        if (oauthQuery) {
          const hashIndex = code.indexOf("#");
          const codePart = hashIndex >= 0 ? code.slice(0, hashIndex) : code;
          const statePart = hashIndex >= 0 ? code.slice(hashIndex + 1) : "";
          oauthQuery.claudeOAuthCallback(codePart, statePart).catch((error) => this.logger.warn(`claude_oauth_callback rejected: ${error}`));
        } else this.logger.warn("submit_oauth_code: no active OAuth query");
        return { type: "submit_oauth_code_response" };
      }
      case "open_config_file":
        this.openConfigFile(request.configType as string);
        return { type: "open_config_file_response" };
      case "get_memory_dialog":
        return await this.getMemoryDialog(channelId as string);
      case "get_status":
        return await this.getStatus(channelId as string);
      case "export_conversation":
        return await this.exportConversation(channelId as string);
      case "open_export_document":
        return await this.openExportForSaving(channelId as string, request.filename);
      case "open_memory_file":
        await this.openMemoryFile(request.row as { path: string; kind: string }, request.cwd as string | undefined, channelId);
        return { type: "open_memory_file_response" };
      case "open_memory_folder":
        await this.openMemoryFolder(request.row as { path: string });
        return { type: "open_memory_folder_response" };
      case "save_opened_memory_files": {
        const { kept, dropped } = await this.stillOpenedMemoryFiles(channelId);
        await this.saveOpenedMemoryFiles(kept, dropped);
        return { type: "save_opened_memory_files_response" };
      }
      case "set_memory_setting":
        return this.setMemorySetting(channelId as string, request.setting, request.enabled);
      case "get_skills_dialog":
        return await this.getSkillsDialog(channelId as string);
      case "set_skill_state":
        return this.setSkillState(channelId as string, request.name, request.state, request.handles);
      case "get_design_login_dialog":
        return await this.getDesignLoginDialog(channelId as string);
      case "design_login_start":
        return await this.designLoginStart(channelId as string);
      case "design_login_wait":
        return await this.designLoginWait(channelId);
      case "design_login_cancel":
        return await this.designLoginCancel(channelId);
      case "design_login_code":
        return await this.designLoginCode(channelId, request.code);
      case "get_chrome_dialog":
        return await this.getChromeDialog(channelId as string);
      case "set_chrome_setting":
        return this.setChromeSetting(channelId as string, request.enabledByDefault);
      case "get_chrome_browsers":
        return await this.getChromeBrowsers(channelId as string);
      case "select_chrome_browser":
        return await this.selectChromeBrowser(channelId as string, request.deviceId);
      case "get_sandbox_dialog":
        return await this.getSandboxDialog(channelId as string);
      case "set_sandbox_setting":
        return this.setSandboxSetting(channelId as string, request.edit);
      case "read_memory_file":
        return this.readMemoryFile(channelId as string, request.row, request.cwd as string);
      case "write_memory_file":
        return this.writeMemoryFile(channelId as string, request.row, request.cwd as string, request.content, request.version);
      case "delete_memory_file":
        return this.deleteMemoryFile(channelId as string, request.row, request.cwd as string, request.version);
      case "open_claude_in_terminal": {
        if (!isOpenClaudeInTerminalRequest(request)) {
          throw Error("open_claude_in_terminal: only a bare slash command and --resume <session id> can be passed from the webview");
        }
        await this.openClaudeInTerminal(request.prompt as string | undefined, request.args as string[] | undefined, request.location);
        return { type: "open_claude_in_terminal_response" };
      }
      case "open_terminal": {
        if (!isOpenCollaboratorTmuxRequest(request)) {
          throw Error("open_terminal: only the collaborator tmux session can be opened from the webview");
        }
        if (this.getPlatform() === "windows") throw Error("open_terminal: the collaborator tmux session is not available on Windows");
        await this.openTerminal(request.executable as string, request.args as string[], undefined, request.location as string | undefined, channelId);
        return { type: "open_terminal_response" };
      }
      case "show_claude_terminal_setting":
        await this.showClaudeTerminalSetting();
        return { type: "show_claude_terminal_setting_response" };
      case "dismiss_terminal_banner":
        await this.dismissTerminalBanner();
        return { type: "dismiss_terminal_banner_response" };
      case "dismiss_review_upsell_banner":
        await this.dismissReviewUpsellBanner(request.metadata);
        return { type: "dismiss_review_upsell_banner_response" };
      case "dismiss_onboarding":
        await this.dismissOnboarding(request.dismissType);
        return { type: "dismiss_onboarding_response" };
      case "log_event": {
        const target = channelId || "";
        const { eventName, eventData } = request as { eventName: string; eventData: Record<string, unknown> };
        let enriched = eventData;
        if (eventName === "time_to_interactive") enriched = { ...eventData, ...this.editorAndExtensionForTelemetry() };
        else if (eventName === "rate_limit_banner_shown" || eventName === "rate_limit_banner_clicked") {
          enriched = { ...eventData, tier: telemetryUntag(this.authManager.planTierForTelemetry()) };
        } else if (eventName === "time_to_response") {
          const split = timedSendSplitFor(this.channels.get(target)?.responseTiming, eventData);
          if (split !== undefined) enriched = { ...eventData, ...split };
        }
        if (isMathRenderingEvent(eventName) && !this.initializedChannelIds.includes(target)) this.reportSessionUsage(eventName, enriched, undefined);
        else this.logEvent(target, eventName, enriched);
        return { type: "log_event_response" };
      }
      case "request_admin_limit_increase": {
        try {
          await this.withChannel(channelId as string, async (entry) => {
            sendAdminLimitRequest(entry.vscodeMcpServer as Parameters<typeof sendAdminLimitRequest>[0]);
          });
        } catch (error) {
          this.logger.warn(`request_admin_limit_increase not relayed: ${String(error)}`);
        }
        return { type: "request_admin_limit_increase_response" };
      }
      case "open_folder":
        return { type: "open_folder_response", opened: await this.openFolderPicker() };
      case "open_folder_in_new_window":
        await this.openFolderInNewWindow(request.folderPath as string);
        return { type: "open_folder_in_new_window_response" };
      case "create_worktree":
        await this.createWorktree(request.name as string);
        return { type: "create_worktree_response" };
      case "open_config":
        await this.openConfig(request.searchString as string | undefined);
        return { type: "open_config_response" };
      case "open_help":
        await this.openHelp();
        return { type: "open_help_response" };
      case "sign_out":
        await this.signOut();
        return { type: "sign_out_response" };
      case "open_output_panel":
        await this.openOutputPanel();
        return { type: "open_output_panel_response" };
      case "fork_conversation": {
        const forked = await (await this.deps.sessionStores.load(this.cwd, this.logger)).forkSession(request.forkedFromSession as string, request.resumeSessionAt);
        await this.copySessionPermissionModeToFork(request.forkedFromSession as string, forked);
        return { type: "fork_conversation_response", sessionId: forked };
      }
      case "rewind_code": {
        const { userMessageId, dryRun } = request as { userMessageId: string; dryRun: boolean };
        return this.withChannel(channelId as string, async (entry) => {
          const result = await entry.query.rewindFiles(userMessageId as string, { dryRun });
          if (result.error) throw Error(String(result.error));
          return {
            type: "rewind_code_response",
            canRewind: result.canRewind,
            filesChanged: result.filesChanged,
            insertions: result.insertions,
            deletions: result.deletions,
            skippedLinks: result.skippedLinks,
          };
        });
      }
      case "engine_ui_state": {
        const unavailable = { type: "engine_ui_state_response", available: false };
        if (!(channelId !== undefined && (this.channels.has(channelId) || this.pendingChannels.has(channelId)))) return unavailable;
        return this.withChannel(channelId, async (entry) =>
          entry.engineSurface === undefined ? unavailable : entry.engineSurface.handle(request),
        ).catch(() => unavailable);
      }
      case "engine_ui_attach":
      case "engine_ui_detach":
      case "engine_ui_render":
      case "engine_ui_press":
      case "engine_ui_input":
      case "engine_ui_select":
      case "engine_ui_panes":
      case "engine_ui_pane_action":
      case "engine_ui_scroll":
      case "engine_ui_focus": {
        const engineRequest = request;
        return this.withChannel(channelId as string, async (entry) => {
          if (entry.engineSurface === undefined) throw Error("Mods drawing is off in this build or editor");
          return entry.engineSurface.handle(engineRequest, signal);
        });
      }
      case "open_file_diffs":
        await this.openFileDiffs(request.fileDiffs);
        return { type: "open_file_diffs_response" };
      case "request_usage_update":
        await this.handleUsageUpdateRequest();
        return { type: "request_usage_update_response" };
      case "open_account_usage":
        await this.onOpenAccountUsage?.();
        return { type: "open_account_usage_response" };
      case "list_plugins":
        return await this.pluginManager.listPlugins(this.cwd, { includeAvailable: request.includeAvailable, dataSizeOf: request.dataSizeOf });
      case "list_marketplaces":
        return await this.pluginManager.listMarketplaces(this.cwd);
      case "install_plugin": {
        const { pluginId, scope, acceptId } = request as { pluginId: string; scope: unknown; acceptId?: unknown };
        return await withPluginFailure(() => this.pluginManager.installPlugin(pluginId, scope, this.cwd, acceptId), (failure) => ({ type: "install_plugin_response", needsRestart: false, failure }));
      }
      case "uninstall_plugin":
        return await this.pluginManager.uninstallPlugin(request.pluginId as string, this.cwd, request.scope, { keepData: request.keepData });
      case "update_plugin": {
        const { pluginId, scope, acceptId } = request as { pluginId: string; scope: unknown; acceptId?: unknown };
        return await withPluginFailure(() => this.pluginManager.updatePlugin(pluginId, scope, this.cwd, acceptId), (failure) => ({ type: "update_plugin_response", needsRestart: false, failure }));
      }
      case "get_plugin_options":
        return await this.pluginManager.getPluginOptions(request.pluginId as string, this.cwd);
      case "save_plugin_options":
        return await this.pluginManager.savePluginOptions(request.pluginId as string, request.values, this.cwd);
      case "set_plugin_enabled": {
        const { pluginId, enabled, scope } = request as { pluginId: string; enabled: boolean; scope: unknown };
        return await withPluginFailure(() => this.pluginManager.setPluginEnabled(pluginId, enabled, this.cwd, scope), (failure) => ({ type: "set_plugin_enabled_response", needsRestart: false, failure }));
      }
      case "add_marketplace": {
        const { source, typedByUser } = request as { source: unknown; typedByUser?: boolean };
        return await withPluginFailure(() => this.pluginManager.addMarketplace(source, this.cwd, { typedByUser: typedByUser === true }), (failure) => ({ type: "add_marketplace_response", failure }));
      }
      case "find_link_marketplace": {
        const { source } = request as { source: unknown };
        return await withPluginFailure(() => this.pluginManager.findLinkMarketplace(source, this.cwd), (failure) => ({ type: "find_link_marketplace_response", failure }));
      }
      case "remove_marketplace": {
        const { marketplaceId } = request as { marketplaceId: string };
        return await withPluginFailure(() => this.pluginManager.removeMarketplace(marketplaceId, this.cwd), (failure) => ({ type: "remove_marketplace_response", failure }));
      }
      case "refresh_marketplace": {
        const { marketplaceId } = request as { marketplaceId: string };
        return await withPluginFailure(() => this.pluginManager.refreshMarketplace(marketplaceId, this.cwd), (failure) => ({ type: "refresh_marketplace_response", failure }));
      }
      case "reload_plugins":
        return await this.reloadPlugins((channelId ?? "") as string);
      case "add_mcp_server":
        await this.mcpConfigManager.addServer(request, (request.cwd as string | undefined) ?? this.cwd);
        return { type: "add_mcp_server_response" };
      case "remove_mcp_server":
        await this.mcpConfigManager.removeServer(request, (request.cwd as string | undefined) ?? this.cwd);
        return { type: "remove_mcp_server_response" };
      case "update_session_state":
        return { type: "update_session_state_response" };
      case "set_session_unread":
        return { type: "set_session_unread_response" };
      case "update_panel_host_session":
        return { type: "update_panel_host_session_response" };
      case "revert_file_changes": {
        const { changes } = request as {
          changes: Array<{
            filePath: string;
            toolName?: string;
            inputs?: any;
            edits?: Array<{ toolName: string; inputs: any }>;
          }>;
        };
        return await this.revertFileChanges(changes || []);
      }
      case "accept_file_changes": {
        const { changes } = request as { changes: Array<{ filePath: string }> };
        const resolvedPaths = (changes || [])
          .map((c) => c?.filePath)
          .filter((p): p is string => typeof p === "string" && p.length > 0)
          .map((p) => (path.isAbsolute(p) ? p : path.resolve(this.cwd, p)));
        const res = getSharedCheckpointReviewStore().acceptFiles(resolvedPaths, "保留修改");
        return {
          type: "accept_file_changes_response",
          success: res.success,
          ...(res.error ? { error: res.error } : {}),
          canUndo: res.canUndo,
          canRedo: res.canRedo,
          pendingFiles: getSharedCheckpointReviewStore().listPendingFiles(),
        };
      }
      case "undo_file_review_action": {
        const res = await getSharedCheckpointReviewStore().undo();
        return {
          type: "undo_file_review_action_response",
          ...res,
          pendingFiles: getSharedCheckpointReviewStore().listPendingFiles(),
        };
      }
      case "redo_file_review_action": {
        const res = await getSharedCheckpointReviewStore().redo();
        return {
          type: "redo_file_review_action_response",
          ...res,
          pendingFiles: getSharedCheckpointReviewStore().listPendingFiles(),
        };
      }
      case "get_file_review_state": {
        const store = getSharedCheckpointReviewStore();
        return {
          type: "get_file_review_state_response",
          canUndo: store.canUndo,
          canRedo: store.canRedo,
          pendingFiles: store.listPendingFiles(),
        };
      }
      /* ---------------------------------------------------------- */
      /* 自定义模型供应商管理(有意添加,非原版;src/modelProviders/)  */
      /* 顶层管理面:不带 channelId(同 list_plugins)。每个变更操作     */
      /* 返回新鲜设置视图,错误一律 {error} 信封由 webview 解包 throw。 */
      /* ---------------------------------------------------------- */
      case "providers_list":
        return await this.providerSettings().listProviders();
      case "create_personal_provider": {
        const { templateId, providerName } = request as { templateId?: string; providerName?: string };
        // 两字段可省略,但省略与类型不符不是一回事:后者会一路漏到 label 生成的 .trim() 上炸成内部错误
        if (templateId !== undefined && typeof templateId !== "string") throw Error("create_personal_provider: malformed request");
        if (providerName !== undefined && typeof providerName !== "string") throw Error("create_personal_provider: malformed request");
        return await this.providerSettings().createPersonalProvider({
          ...(templateId === undefined ? {} : { templateId }),
          ...(providerName === undefined ? {} : { providerName }),
        });
      }
      case "save_personal_provider_overlay": {
        const { providerId, config, metadata } = request as {
          providerId?: string;
          config?: ProviderSettingsWireConfig;
          metadata?: { providerName?: string | null; enabled?: boolean };
        };
        if (typeof providerId !== "string" || !config) throw Error("save_personal_provider_overlay: malformed request");
        return await this.providerSettings().savePersonalProviderOverlay(providerId, config, metadata);
      }
      case "delete_personal_provider": {
        const { providerId } = request as { providerId?: string };
        if (typeof providerId !== "string") throw Error("delete_personal_provider: malformed request");
        return await this.providerSettings().deletePersonalProvider(providerId);
      }
      case "add_personal_model": {
        const { providerId, modelId, config, useRecommendedConfig } = request as {
          providerId?: string;
          modelId?: string;
          config?: unknown;
          useRecommendedConfig?: boolean;
        };
        if (typeof providerId !== "string" || typeof modelId !== "string" || config == null)
          throw Error("add_personal_model: malformed request");
        return await this.providerSettings().addPersonalModel(providerId, modelId, config, useRecommendedConfig);
      }
      case "save_personal_model_draft": {
        const { providerId, originalModelId, nextModelId, personalConfig, useRecommendedConfig } = request as {
          providerId?: string;
          originalModelId?: string;
          nextModelId?: string;
          personalConfig?: unknown;
          useRecommendedConfig?: boolean;
        };
        if (typeof providerId !== "string" || typeof originalModelId !== "string" || typeof nextModelId !== "string" || personalConfig == null)
          throw Error("save_personal_model_draft: malformed request");
        return await this.providerSettings().savePersonalModelDraft({
          providerId,
          originalModelId,
          nextModelId,
          personalConfig,
          useRecommendedConfig,
        });
      }
      case "set_personal_model_enabled": {
        const { providerId, modelId, enabled } = request as { providerId?: string; modelId?: string; enabled?: boolean };
        if (typeof providerId !== "string" || typeof modelId !== "string" || typeof enabled !== "boolean")
          throw Error("set_personal_model_enabled: malformed request");
        return await this.providerSettings().setPersonalModelEnabled(providerId, modelId, enabled);
      }
      case "delete_personal_model": {
        const { providerId, modelId } = request as { providerId?: string; modelId?: string };
        if (typeof providerId !== "string" || typeof modelId !== "string")
          throw Error("delete_personal_model: malformed request");
        return await this.providerSettings().deletePersonalModel(providerId, modelId);
      }
      case "rename_personal_model": {
        const { providerId, currentModelId, nextModelId } = request as {
          providerId?: string;
          currentModelId?: string;
          nextModelId?: string;
        };
        if (typeof providerId !== "string" || typeof currentModelId !== "string" || typeof nextModelId !== "string")
          throw Error("rename_personal_model: malformed request");
        return await this.providerSettings().renamePersonalModel(providerId, currentModelId, nextModelId);
      }
      case "reorder_personal_providers": {
        const { providerIds } = request as { providerIds?: string[] };
        if (!Array.isArray(providerIds)) throw Error("reorder_personal_providers: malformed request");
        return await this.providerSettings().reorderPersonalProviders(providerIds);
      }
      case "reorder_personal_models": {
        const { providerId, modelIds } = request as { providerId?: string; modelIds?: string[] };
        if (typeof providerId !== "string" || !Array.isArray(modelIds))
          throw Error("reorder_personal_models: malformed request");
        return await this.providerSettings().reorderPersonalModels(providerId, modelIds);
      }
      case "set_session_provider_routing": {
        // 有意添加(非原版):会话级路由覆盖(参考 incipit per-window 隔离)。
        // 键=通道实例(entry.query),spawn 缝以通道 this 同键解析,优先于全局激活供应商。
        const { selection } = request as { selection?: ModelSelectionWire | null };
        if (selection !== null && selection !== undefined) {
          if (typeof selection !== "object" || typeof selection.providerId !== "string" || typeof selection.modelId !== "string")
            throw Error("set_session_provider_routing: malformed request");
        }
        const result = await this.withChannel(channelId as string, (entry) =>
          this.providerSettings().setSessionRouting(entry.query as object, (selection ?? null) as ModelSelectionWire | null),
        );
        // 修复(2026-12-06,本轮引入的回归):覆盖存好后必须重连**本会话**,否则运行中的
        // CLI 仍持 spawn 时的旧 env —— 覆盖只影响新 spawn。而全局切换那条路的 skip
        // (hasSessionRoutingOverride)正是为保护这里的覆盖而设,于是"同一会话第二次及以后
        // 选模型"被 skip 挡掉、永远不生效(药丸每次都同时发 set_active_provider +
        // set_session_provider_routing,第一次能重启是因为那时还没有覆盖)。
        // 代价:closeChannel 会 clearActiveSessionRouting,刚存的覆盖随通道实例一起失效。
        // 但药丸在 setActive 之后才发这条,此刻全局激活 == 本次选型,回落全局即得同一模型。
        if (selection !== null && selection !== undefined) this.restartSessionChannel(channelId as string);
        return result;
      }
      case "get_session_provider_routing": {
        // 有意添加(非原版):读会话级路由覆盖——webview reload 后重新同步药丸 ✓ 状态
        // (宿主通道实例持久,覆盖随通道存活而非随 webview)。
        return await this.withChannel(channelId as string, (entry) =>
          this.providerSettings().getSessionRouting(entry.query as object),
        );
      }
      case "set_active_provider": {
        const { selection } = request as { selection?: ModelSelectionWire | null };
        if (selection !== null && selection !== undefined) {
          if (typeof selection !== "object" || typeof selection.providerId !== "string" || typeof selection.modelId !== "string")
            throw Error("set_active_provider: malformed request");
        }
        return await this.providerSettings().setActiveProvider((selection ?? null) as ModelSelectionWire | null);
      }
      case "fetch_provider_models": {
        const { apiType, baseUrl, apiKey, headers } = request as {
          apiType?: string;
          baseUrl?: string;
          apiKey?: string | null;
          headers?: Record<string, string> | null;
        };
        if (typeof baseUrl !== "string" || apiType !== "anthropic-messages" && apiType !== "openai-chat-completions" && apiType !== "openai-responses")
          throw Error("fetch_provider_models: malformed request");
        return await this.providerSettings().fetchProviderModels({ apiType, baseUrl, apiKey, headers });
      }
      case "test_provider_connectivity": {
        const { apiType, baseUrl, apiKey, headers } = request as {
          apiType?: string;
          baseUrl?: string;
          apiKey?: string | null;
          headers?: Record<string, string> | null;
        };
        if (typeof baseUrl !== "string" || apiType !== "anthropic-messages" && apiType !== "openai-chat-completions" && apiType !== "openai-responses")
          throw Error("test_provider_connectivity: malformed request");
        return await this.providerSettings().testProviderConnectivity({ apiType, baseUrl, apiKey, headers });
      }
      case "enhance_prompt": {
        // channelId 仅作线上形状兼容收下(会话模型经 model 透传已覆盖会话覆盖场景,无需按通道再查)。
        const { text, model, channelId } = request as { text?: string; model?: string; channelId?: string };
        if ((text !== undefined && typeof text !== "string") || (model !== undefined && typeof model !== "string"))
          throw Error("enhance_prompt: malformed request");
        // 修复(2026-11-22):此前读 listProviders() 载荷顶层 providers(实为 {view:{providers},activeSelection},
        // 恒 undefined → 空数组)且字段名全错(view provider 的 baseUrl/apiKey/apiType 在 config.api/access
        // 下,model 键是 modelId 不是 id,m.id.includes 还会 TypeError 被 catch 吞)→ upstreamInfo 恒 null
        // → 增强永远静默返回原文。改走 settings view 正确解析(resolveEnhanceUpstream 纯函数,测试钉死)。
        let upstreamInfo: import("../modelProviders/promptEnhance").EnhanceUpstreamInfo | null = null;
        try {
          const active = await this.providerSettings().listProviders();
          const providers = active.view.providers;
          const { resolveEnhanceUpstream } = await import("../modelProviders/promptEnhance.js");
          upstreamInfo = resolveEnhanceUpstream(providers, model, active.activeSelection);
        } catch (error) {
          // 路由解析失败不致命:无上游时 enhancePromptText 保持原文
          this.logger.log(`enhance_prompt 上游解析失败(保持原文): ${String(error)}`);
        }
        const { enhancePromptText } = await import("../modelProviders/promptEnhance.js");
        return await enhancePromptText(text ?? "", upstreamInfo);
      }
      default:
    }
    throw Error("Unknown request type.");
  }

  /* -------------------------------------------------------------- */
  /* 会话列表（原始 @126639-126760）                                  */
  /* -------------------------------------------------------------- */

  async listSessions(entryPoint: unknown): Promise<unknown> {
    const startedAt = performance.now();
    const baseFields = { entry_point: identityString(PANEL_BOOT_STAGES.find((stage) => stage === entryPoint)), list_source: telemetryTag("local") };
    const gate = this.telemetryGate();
    let late = false;
    const timeout = setTimeout(() => {
      late = true;
      this.emitDirectEvent(
        "session_list_load_failed",
        { ...baseFields, duration_ms: Math.round(performance.now() - startedAt), late: false, error_category: telemetryUntag("timeout") },
        { gate },
      );
    }, this.sessionListLoadTimeoutMs);
    let sessions: unknown;
    try {
      sessions = await this.readSessionList();
    } catch (error) {
      clearTimeout(timeout);
      this.emitDirectEvent("session_list_load_failed", { ...baseFields, duration_ms: Math.round(performance.now() - startedAt), late, ...storageErrorFields(error) }, { gate });
      throw error;
    }
    clearTimeout(timeout);
    this.emitDirectEvent(
      "session_list_loaded",
      {
        ...baseFields,
        duration_ms: Math.round(performance.now() - startedAt),
        late,
        session_count: countWhere((sessions as { sessions: Array<{ archived?: boolean }> }).sessions, (session) => !session.archived),
      },
      { gate },
    );
    return sessions;
  }

  async readSessionList(): Promise<unknown> {
    const folderKey = this.deps.sessionListFolderKey();
    const sessions = await this.buildSessionList();
    await this.autoArchiveInactiveSessions(sessions);
    return { type: "list_sessions_response", sessions, folderKey };
  }

  async sweepInactiveSessions(): Promise<void> {
    if (this.sessionHoldForSweep === undefined || (this.settings.getAutoArchiveInactiveDays?.() ?? 0) === 0) return;
    const archived = await this.autoArchiveInactiveSessions(await this.buildSessionList());
    if (archived[0] !== undefined) this.sendSessionArchiveChanged(archived[0], true);
  }

  async autoArchiveInactiveSessions(sessions: Array<Record<string, unknown>>): Promise<string[]> {
    const { sessionHoldForSweep: hold, settings } = this;
    if (hold === undefined || settings.archiveSessions === undefined) return [];
    try {
      const toArchive = this.deps.planAutoArchive({
        sessions: sessions as Array<{ id: string; lastModified: number; archived?: boolean }>,
        days: settings.getAutoArchiveInactiveDays?.() ?? 0,
        now: Date.now(),
        isInUse: hold,
        unarchivedAt: settings.getSessionUnarchiveTimes?.() ?? {},
      });
      if (toArchive.length === 0) return [];
      await settings.archiveSessions?.(toArchive);
      const ids = new Set(toArchive);
      for (const session of sessions) {
        if (ids.has(session.id as string)) session.archived = true;
      }
      this.onSessionsAutoArchived?.(toArchive);
      return toArchive;
    } catch (error) {
      this.logger.error(`Auto-archive of inactive sessions failed: ${error}`);
      return [];
    }
  }

  sessionListOptions(): { dir: string; includeWorktrees: boolean; includeProgrammatic: boolean } {
    return { dir: this.cwd, includeWorktrees: false, includeProgrammatic: this.includeProgrammaticSessions };
  }

  async listSdkSessions(options = this.sessionListOptions()) {
    return this.deps.listSdkSessions(options);
  }

  async sessionEntriesFromSdk(sessions: Awaited<ReturnType<CliBridgeDeps["listSdkSessions"]>>): Promise<{ entries: Array<Record<string, unknown>>; store: SessionStoreLike; archivedIds: Set<string> }> {
    const tailFields = await this.deps.sessionStores.readSessionTailFields(
      this.cwd,
      sessions.map((session) => ({ sessionId: session.sessionId, cwd: session.cwd })),
    );
    const teleports = new Map<string, Record<string, unknown>>();
    for (const [sessionId, { teleport }] of tailFields) {
      if (teleport !== undefined) teleports.set(sessionId, teleport);
    }
    const store = await this.deps.sessionStores.load(this.cwd, this.logger);
    for (const session of sessions) {
      if (teleports.get(session.sessionId)?.teleportedFromSessionId) continue;
      const origin = store.knownTeleportOrigin(session.sessionId);
      if (origin !== undefined) teleports.set(session.sessionId, { ...teleports.get(session.sessionId), teleportedFromSessionId: origin });
    }
    const archivedIds = new Set(this.settings.getArchivedSessionIds());
    return {
      entries: sessions.map((session) => {
        const teleport = teleports.get(session.sessionId);
        return {
          id: session.sessionId,
          archived: archivedIds.has(session.sessionId),
          lastModified: session.lastModified,
          lastActivity: tailFields.get(session.sessionId)?.lastActivity,
          fileSize: session.fileSize,
          summary: session.summary,
          customTitle: session.customTitle,
          gitBranch: session.gitBranch,
          worktree: worktreeNameOf(session.cwd),
          isCurrentWorkspace: sameWorktreeName(session.cwd, this.cwd),
          ...teleport,
        };
      }),
      store,
      archivedIds,
    };
  }

  async buildSessionList(): Promise<Array<Record<string, unknown>>> {
    const options = this.sessionListOptions();
    const sessions = await this.listSdkSessions();
    const { entries, store, archivedIds } = await this.sessionEntriesFromSdk(sessions);
    const unreadable: Array<{ id: string; lastModified: number; fileSize: number; source: string }> = [];
    try {
      unreadable.push(
        ...(await store.unlistedUnreadableSessions(new Set(sessions.map((session) => session.sessionId)), {
          includeWorktrees: options.includeWorktrees,
        })),
      );
    } catch (error) {
      this.logger.warn(`Could not check for unreadable session files: ${error}`);
    }
    for (const item of unreadable) {
      entries.push({
        id: item.id,
        archived: archivedIds.has(item.id),
        lastModified: item.lastModified,
        fileSize: item.fileSize,
        summary: UNOPENABLE_SESSION_TITLE,
        unreadable: true,
        worktree: worktreeNameOf(item.source),
        isCurrentWorkspace: sameWorktreeName(item.source, this.cwd),
        teleportedFromSessionId: store.knownTeleportOrigin(item.id),
      });
    }
    noteSessionListStats(entries as Array<{ lastModified: number }>);
    this.onSessionsListed?.([
      ...sessions.map((session) => ({ id: session.sessionId, title: session.summary, firstPrompt: session.firstPrompt })),
      ...unreadable.map((item) => ({ id: item.id, title: UNOPENABLE_SESSION_TITLE, firstPrompt: undefined })),
    ]);
    await this.attachSessionPermissionModes(entries);
    return entries;
  }

  async attachSessionPermissionModes(entries: Array<Record<string, unknown>>): Promise<void> {
    const modes = await this.settings.getSessionPermissionModes();
    const bypassDisabled = (this.cachedClaudeSettings?.effective as Record<string, unknown> | undefined)?.permissions as Record<string, unknown> | undefined;
    const barred = bypassDisabled?.disableBypassPermissionsMode === "disable";
    for (const entry of entries) {
      const mode = modes[entry.id as string];
      if (!mode) continue;
      if (mode === "bypassPermissions" && barred) continue;
      entry.permissionMode = mode;
    }
  }

  async resolveSession(sessionId: string): Promise<unknown> {
    const empty = { type: "resolve_session_response" };
    const normalized = isSessionId(sessionId);
    if (!normalized) return empty;
    try {
      const located = await (await this.deps.sessionStores.load(this.cwd, this.logger)).locateTranscript(normalized);
      if (!located?.inOtherWorktree) return empty;
      if (!((await fsPromises.stat(located.folder).catch(() => undefined))?.isDirectory() ?? false)) return empty;
      const session = (await this.listSdkSessions({ ...this.sessionListOptions(), dir: located.folder, includeWorktrees: false })).find((candidate) => candidate.sessionId === normalized);
      if (!session) return empty;
      const { entries } = await this.sessionEntriesFromSdk([session]);
      const [entry] = entries;
      if (!entry) return empty;
      await this.attachSessionPermissionModes(entries);
      this.logger.log(`Resolved session ${normalized} by id under ${located.folder}, outside this window's session list`);
      return { type: "resolve_session_response", session: entry };
    } catch (error) {
      this.logger.warn(`Could not look up session ${normalized} by id: ${error}; treating it as not found`);
      return empty;
    }
  }

  async sessionTitleOnDisk(sessionId: string): Promise<string | undefined> {
    try {
      return (await this.deps.readSessionTitleOnDisk(sessionId, { dir: this.cwd }))?.summary;
    } catch (error) {
      this.logger.warn(`Could not read the session title for the rename box: ${error}`);
      return;
    }
  }

  notifyChannelSessionsChanged(): void {
    if (this.shutDown) return;
    try {
      this.onChannelSessionsChanged?.();
    } catch (error) {
      this.logger.error(`Channel sessions change handler failed: ${error}`);
    }
  }

  trackClaudeProcess(session: { initializationResult(): Promise<{ pid?: number }> }): void {
    session.initializationResult().then(
      (result) => {
        const pid = result.pid;
        if (!pid) return;
        this.claudeProcesses.set(pid, undefined);
        this.onClaudeProcessIdKnown?.(pid);
        this.readOwnProcessToken(pid);
      },
      () => { },
    );
  }

  readOwnProcessToken(pid: number): void {
    readProcessStartToken(pid)
      .then((token) => (token !== undefined ? token : sleep(READ_OWN_PROCESS_TOKEN_DELAY).then(() => readProcessStartToken(pid))))
      .then((token) => {
        if (token !== undefined && this.claudeProcesses.has(pid)) {
          this.claudeProcesses.set(pid, token);
          this.onClaudeProcessIdKnown?.(pid);
        }
      })
      // 兜底：这是 fire-and-forget 诊断链（token 仅用于防 PID 复用判定），
      // 任何失败都必须吞掉。2026-12-05 修复：缺此 catch 时，`ps` 不可用
      // （受限沙箱 EPERM 等）会产生 unhandled rejection 并中断扩展激活流程。
      .catch(() => undefined);
  }

  getClaudeProcesses(): Array<{ pid: number; token: string | undefined }> {
    const processes: Array<{ pid: number; token: string | undefined }> = [];
    for (const [pid, token] of this.claudeProcesses) {
      if (isProcessRunning(pid)) processes.push({ pid, token });
      else this.claudeProcesses.delete(pid);
    }
    return processes;
  }

  async renameSession(sessionId: unknown, title: unknown, skipCli?: boolean): Promise<unknown> {
    if (typeof sessionId !== "string" || typeof title !== "string") return { type: "rename_session_response", skipped: true };
    const truncated = truncateTitle(title);
    const skipped = await (await this.deps.sessionStores.load(this.cwd, this.logger)).renameSession(sessionId, truncated, skipCli === true);
    if (!skipped) {
      this.onSessionRenamed?.(sessionId, truncated);
      this.renameSessionOnCli(sessionId, truncated);
    }
    return { type: "rename_session_response", skipped };
  }

  renameSessionOnCli(sessionId: string, title: string): void {
    const onRefusal = (reason: unknown) => {
      this.logger.log(`renameSession: the CLI did not take the title: ${reason}`);
    };
    const entry = this.channelOnSession(sessionId);
    if (entry) {
      Promise.resolve()
        .then(() => entry.query.renameSession(title, sessionId))
        .catch(onRefusal);
      return;
    }
    for (const [pendingId, pending] of this.pendingChannels) {
      if (pending.sessionId === sessionId) {
        this.withChannel(pendingId, async (entry2) => entry2.query.renameSession(title, sessionId)).catch(onRefusal);
        return;
      }
    }
  }

  async messageRated(request: Record<string, unknown>): Promise<unknown> {
    try {
      await this.withChannel(request.channelId as string, (entry) =>
        entry.query.messageRated({
          messageUuid: request.messageUuid,
          sentiment: request.sentiment,
          surface: request.surface,
          cleared: request.cleared,
        }),
      );
    } catch (error) {
      this.logger.log(`messageRated failed: ${error}`);
    }
    return { type: "message_rated_response" };
  }

  async submitFeedback(request: Record<string, unknown>): Promise<unknown> {
    try {
      const survey = request.survey as Record<string, unknown> | undefined;
      const result = (await this.withChannel(request.channelId as string, (entry) =>
        survey
          ? entry.query.submitSurveyFeedback({
            description: request.description,
            appearance_id: survey.appearanceId,
            survey_response: survey.rating,
            survey_type: "session",
            surface: "ide",
          })
          : entry.query.submitFeedback(request.description as string, { surface: "ide", save_locally: request.saveLocally }),
      )) as Record<string, unknown>;
      return {
        type: "submit_feedback_response",
        feedbackId: result.feedback_id ?? undefined,
        bundlePath: result.bundle_path,
        error:
          result.unavailable_reason ??
          feedbackFailureReason(result.failure_reason, result.status_code, path.resolve(this.sessionConfigHome(), "feedback-bundles")),
      };
    } catch (error) {
      this.logger.log(`submitFeedback failed: ${error}`);
      return { type: "submit_feedback_response", error: String(error) };
    }
  }

  async generateSessionTitle(channelId: string, description: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "generate_session_title_response",
        title: await entry.query.generateSessionTitle(description, { persist: true }),
      }));
    } catch (error) {
      this.logger.log(`generateSessionTitle failed: ${error}`);
      return { type: "generate_session_title_response", title: null };
    }
  }

  async archiveSession(sessionId: string): Promise<unknown> {
    if (isSessionId(sessionId) === null) return { type: "archive_session_response" };
    await this.settings.archiveSession?.(sessionId);
    return { type: "archive_session_response" };
  }

  async teleportOriginOf(sessionId: string): Promise<string | undefined> {
    return (await this.deps.sessionStores.load(this.cwd, this.logger)).teleportOriginOf(sessionId);
  }

  async unarchiveSession(sessionId: string): Promise<unknown> {
    await this.unarchiveSessions([sessionId]);
    return { type: "unarchive_session_response" };
  }

  async unarchiveSessions(sessionIds: unknown): Promise<Array<string | undefined>> {
    const ids = Array.isArray(sessionIds) ? unique(sessionIds.filter((id) => typeof id === "string" && isSessionId(id) !== null) as string[]) : [];
    if (ids.length === 0) return [];
    const { settings } = this;
    if (settings.unarchiveSessions) await settings.unarchiveSessions(ids);
    else for (const id of ids) await settings.unarchiveSession(id);
    const origins = await Promise.all(ids.map((id) => this.teleportOriginOf(id)));
    const keys = [...ids];
    for (const origin of origins) {
      if (origin) keys.push(`${REMOTE_PREFIX}${origin}`);
    }
    const groups = settings.getSessionGroups();
    const filtered = removeArchivedFromGroups(groups, keys);
    if (filtered) await settings.setSessionGroups(filtered);
    return ids;
  }

  async updateSessionSectionCollapseState(patch: unknown): Promise<unknown> {
    const parsed = this.deps.parseSessionSectionCollapsePatch(patch);
    if (Object.keys(parsed).length > 0) {
      await this.settings.setSessionSectionCollapseState(this.deps.mergeSessionSectionCollapseState(this.settings.getSessionSectionCollapseState(), parsed));
    }
    return { type: "update_session_section_collapse_state_response" };
  }

  async getSessionGroups(): Promise<unknown> {
    const groups = this.settings.getSessionGroups();
    const archivedIds = new Set(this.settings.getArchivedSessionIds());
    return {
      type: "get_session_groups_response",
      groups: removeArchivedFromGroups(groups, archivedIds) ?? groups,
      sectionCollapseState: this.settings.getSessionSectionCollapseState(),
    };
  }

  async updateSessionGroups(groups: unknown): Promise<unknown> {
    const parsed = this.deps.parseSessionGroups(groups);
    const archivedIds = new Set(this.settings.getArchivedSessionIds());
    await this.settings.setSessionGroups(removeArchivedFromGroups(parsed, archivedIds) ?? parsed);
    return { type: "update_session_groups_response" };
  }

  async getSession(sessionId: string, purpose: string | undefined): Promise<unknown> {
    const startedAt = performance.now();
    const loadFields =
      purpose === "transcript_open"
        ? { load_id: this.deps.newSessionLoadId(crypto.randomUUID()), session_source: telemetryTag("local") }
        : undefined;
    const gate = loadFields ? this.telemetryGate() : undefined;
    if (loadFields) this.emitDirectEvent("session_load_initiated", loadFields, { gate });
    let phase = "read";
    let messages: unknown[];
    let sessionDiffs: unknown;
    try {
      const store = await this.deps.sessionStores.load(this.cwd, this.logger);
      const reader = this.deps.makeHostReader({ projectsDir: this.deps.customProjectsDirectory() });
      messages = await store.readSessionForHost(sessionId, reader, { surfaceUnreadable: true });
      phase = "diffs";
      sessionDiffs = await store.getSessionDiffs(sessionId, this.cwd, messages);
    } catch (error) {
      if (loadFields) {
        this.emitDirectEvent(
          "session_load_completed",
          { ...loadFields, result: telemetryUntag("error"), phase: phase === "read" ? telemetryTag("read") : telemetryTag("diffs"), duration_ms: Math.round(performance.now() - startedAt), ...storageErrorFields(error) },
          { gate },
        );
      }
      throw error;
    }
    if (loadFields) {
      this.emitDirectEvent(
        "session_load_completed",
        {
          ...loadFields,
          result: telemetryUntag(messages.length > 0 ? "ok" : "empty"),
          duration_ms: Math.round(performance.now() - startedAt),
          message_count: messages.length,
        },
        { gate },
      );
    }
    const lastUuid = (messages.at(-1) as { uuid?: string } | undefined)?.uuid;
    const hookNotices =
      purpose === "diff_refresh" || lastUuid === undefined
        ? []
        : await this.deps.sessionStores
          .load(this.cwd, this.logger)
          .then((store) => store.readTrailingHookNotices(sessionId, lastUuid))
          .catch(
            (error) => (
              this.logger.warn(`Could not read the hook notices saved at the end of session ${sessionId}, so the reopened tab will not show them: ${error}`),
              []
            ),
          );
    return {
      type: "get_session_response",
      messages: this.stampReplayedFrames([...messages, ...hookNotices]),
      sessionDiffs,
      liveInOtherSurface: this.isSessionLiveInOtherSurface(sessionId),
    };
  }

  stampReplayedFrames(frames: unknown[]): unknown[] {
    return this.stampReplayedNarrationHints ? this.deps.stampNarrationHints(frames) : frames;
  }

  async childProjectsDirectory(): Promise<string | undefined> {
    const epoch = this.configEpoch;
    await this.awaitCliAuthStatusProbe();
    return epoch === this.configEpoch ? this.cachedCliProjectsDirectory : undefined;
  }

  async checkResumable(sessionId: string, sessionCwd: string | undefined): Promise<boolean> {
    const startedAt = performance.now();
    const gate = this.telemetryGate();
    const report = (fields: Record<string, unknown>) =>
      this.emitDirectEvent("resume_precheck", { ...fields, duration_ms: Math.round(performance.now() - startedAt) }, { gate });
    if (this.experimentGates.tengu_vscode_resume_precheck === false) {
      report({ result: telemetryTag("skipped"), reason: telemetryTag("gate_off") });
      return true;
    }
    if (isSessionId(sessionId) === null) {
      report({ result: telemetryTag("skipped"), reason: telemetryTag("not_a_uuid") });
      return true;
    }
    try {
      const result = await this.deps.timing.raceWithTimeout(
        (async () => {
          if (sessionCwd && !(await sameRealPath(path.resolve(this.cwd, sessionCwd), this.cwd))) return "other_folder";
          const projectsDir = await this.childProjectsDirectory();
          if (projectsDir === undefined) return "child_store_unknown";
          const customProjects = this.deps.customProjectsDirectory();
          if (!(await sameRealPath(projectsDir, customProjects ?? PROJECTS_ROOT()))) return "child_store_differs";
          return checkSessionResumable(
            sessionId,
            sessionCwd || this.cwd,
            customProjects,
            this.deps.sessionPathHelpers,
            PROJECTS_ROOT(),
          );
        })(),
        this.resumePrecheckBudgetMs,
      );
      if (result === undefined) {
        report({ result: telemetryTag("timeout") });
        return true;
      }
      if (typeof result === "string") {
        report({ result: telemetryTag("skipped"), reason: telemetryTag(result) });
        return true;
      }
      if (result.resumable && result.foundIn === "unverified") {
        report({ result: telemetryTag("skipped"), reason: telemetryTag("store_never_written") });
        return true;
      }
      if (result.resumable) {
        report({ result: telemetryTag("resumable"), found_in: telemetryUntag(result.foundIn) });
        return true;
      }
      report({ result: telemetryTag("unresumable"), stub: result.stub });
      return false;
    } catch (error) {
      this.logger.warn(`Resume precheck failed; resuming anyway: ${error}`);
      report({ result: telemetryTag("error"), ...storageErrorFields(error) });
      return true;
    }
  }

  async listRemoteSessions(background: boolean): Promise<unknown> {
    // 纯本地/脱机模式：绝不向 Anthropic 远程服务器发请求，彻底切断远程会话网络探测
    return { type: "list_remote_sessions_response", sessions: [] };
  }

  async findRemoteControlHost(sessionId: string): Promise<string | undefined> {
    try {
      const sessions = (await this.listSdkSessions()).filter((session) => sameWorktreeName(session.cwd, this.cwd));
      return this.deps.sessionStores.findRemoteControlHost(this.cwd, sessions, sessionId);
    } catch (error) {
      this.logger.warn(`Teleport: could not look for a local session that ran ${sessionId}: ${error}`);
      return;
    }
  }

  async teleportSession(sessionId: string): Promise<unknown> {
    this.logger.log(`Teleport is disabled in pure local mode for session ${sessionId}`);
    return { type: "teleport_session_response", error: "Teleport disabled in pure local mode" };
  }

  async checkoutBranch(branch: string): Promise<unknown> {
    try {
      const refusal = await this.workspaceGitRefusal();
      if (refusal !== undefined) throw Error(refusal);
      if (!isValidBranchName(branch)) throw Error(`Invalid branch name: ${branch}`);
      if ((await this.git(["fetch", GIT_UPLOAD_PACK, "origin", `${branch}:${branch}`], "network")).exitCode !== 0) {
        const plain = await this.git(["fetch", GIT_UPLOAD_PACK, "origin", branch], "network");
        if (plain.exitCode !== 0) {
          const reason = gitFailureMessage(plain, this.gitRedact);
          this.logger.error(`Failed to fetch branch ${branch}: ${reason}`);
          throw Error(`Failed to fetch branch: ${reason}`);
        }
      }
      let checkout = await this.git(["checkout", branch], "work");
      if (checkout.exitCode !== 0) {
        this.logger.log("Local checkout failed, trying to create tracking branch from origin");
        checkout = await this.git(["checkout", "-b", branch, "--track", `origin/${branch}`], "work");
      }
      if (checkout.exitCode !== 0) checkout = await this.git(["checkout", "--track", `origin/${branch}`], "work");
      if (checkout.exitCode !== 0) {
        const reason = gitFailureMessage(checkout, this.gitRedact);
        this.logger.error(`Failed to checkout branch ${branch}: ${reason}`);
        throw Error(`Failed to check out branch: ${reason}`);
      }
      await this.git(["branch", "--set-upstream-to", `origin/${branch}`, branch], "work");
      this.logger.log(`Successfully checked out branch ${branch}`);
      return { type: "checkout_branch_response" };
    } catch (error) {
      this.logger.error(`Error checking out branch ${branch}: ${error}`);
      throw error;
    }
  }

  async checkGitStatus(): Promise<unknown> {
    try {
      const refusal = await this.workspaceGitRefusal();
      if (refusal !== undefined) return { type: "check_git_status_response", couldNotCheck: true, reason: refusal };
      const status = await this.git([GIT_NO_OPTIONAL_LOCKS, "status", "--porcelain", "-uno", GIT_IGNORE_SUBMODULES], "long-read");
      if (status.exitCode !== 0) {
        this.logger.error(`Git status check failed: ${gitFailureMessage(status, this.gitRedact)}`);
        return { type: "check_git_status_response", couldNotCheck: true };
      }
      const changedFiles = status.stdout.split("\n").filter(Boolean);
      const isClean = changedFiles.length === 0;
      this.logger.log(`Git status check: ${isClean ? "clean" : `dirty (${changedFiles.length} changed files)`}`);
      return { type: "check_git_status_response", couldNotCheck: false, isClean, changedFiles };
    } catch (error) {
      this.logger.error(`Error checking git status: ${error}`);
      return { type: "check_git_status_response", couldNotCheck: true };
    }
  }

  async workspaceGitRefusal(): Promise<string | undefined> {
    return;
  }

  async updateSkippedBranch(sessionId: unknown, branch: unknown, failed: unknown): Promise<unknown> {
    if (typeof sessionId !== "string" || typeof branch !== "string" || branch.length > SKIPPED_BRANCH_MAX_LENGTH) {
      return { type: "update_skipped_branch_response", success: false };
    }
    try {
      await (await this.deps.sessionStores.load(this.cwd, this.logger)).appendSkippedBranch(sessionId, branch, failed === true);
      return { type: "update_skipped_branch_response", success: true };
    } catch (error) {
      this.logger.error(`Error updating skipped branch: ${error}`);
      return { type: "update_skipped_branch_response", success: false };
    }
  }

  handleCancellation(targetRequestId: string): void {
    const controller = this.abortControllers.get(targetRequestId);
    if (controller) controller.abort();
  }

  /** 有意添加(非原版):供应商管理服务懒装配(runtime 单例首用即启动)。 */
  #providerSettingsService: import("../modelProviders/providerSettingsService").ProviderSettingsHostService | undefined;
  private providerSettings(): import("../modelProviders/providerSettingsService").ProviderSettingsHostService {
    if (!this.#providerSettingsService) {
      const { ProviderSettingsHostService } = require("../modelProviders/providerSettingsService") as typeof import("../modelProviders/providerSettingsService");
      const { getProviderRuntime, setProviderRuntimeLogger } = require("../modelProviders/runtime") as typeof import("../modelProviders/runtime");
      setProviderRuntimeLogger((message) => this.logger.log(message));
      this.#providerSettingsService = new ProviderSettingsHostService(getProviderRuntime(), (message) => this.logger.log(message));
    }
    return this.#providerSettingsService;
  }

  private captureCheckpointBaselinesFromFrame(frame: Record<string, unknown>): void {
    const content = (frame.message as { content?: unknown } | undefined)?.content;
    if (!Array.isArray(content)) return;
    const store = getSharedCheckpointReviewStore();
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      const b = block as { type?: string; name?: string; input?: Record<string, unknown> };
      if (b.type !== "tool_use" || !b.input) continue;
      const toolName = b.name || "";
      const isCreateOrWrite = toolName === "Write" || toolName === "write_to_file";
      const isEditExisting =
        toolName === "Edit" ||
        toolName === "MultiEdit" ||
        toolName === "replace_file_content" ||
        toolName === "multi_replace_file_content";
      if (isCreateOrWrite || isEditExisting) {
        const rawPath = (b.input.file_path ?? b.input.path ?? b.input.TargetFile) as unknown;
        if (typeof rawPath === "string" && rawPath.length > 0) {
          const resolvedPath = path.isAbsolute(rawPath) ? rawPath : path.resolve(this.cwd, rawPath);
          // 仅编辑现有文件的工具若路径不存在（如模型拼错路径），不登记假基线
          if (isEditExisting && !fsSync.existsSync(resolvedPath)) continue;
          store.captureBaselineIfUnset(resolvedPath);
        }
      }
    }
  }

  async revertFileChanges(
    changes: Array<{
      filePath: string;
      toolName?: string;
      inputs?: any;
      edits?: Array<{ toolName: string; inputs: any }>;
    }>,
  ): Promise<{
    type: "revert_file_changes_response";
    results: Array<{ filePath: string; reverted: boolean; error?: string }>;
    canUndo: boolean;
    canRedo: boolean;
  }> {
    const store = getSharedCheckpointReviewStore();
    const results: Array<{ filePath: string; reverted: boolean; error?: string }> = [];

    const fallbackRevertOne = async (
      item: {
        filePath: string;
        toolName?: string;
        inputs?: any;
        edits?: Array<{ toolName: string; inputs: any }>;
      },
      resolvedPath: string,
    ): Promise<{ reverted: boolean; error?: string }> => {
      let reverted = false;
      let errStr: string | undefined;

      try {
        const editList: Array<{ toolName: string; inputs: any }> = [];
        if (Array.isArray(item.edits) && item.edits.length > 0) {
          editList.push(...[...item.edits].reverse());
        } else if (item.toolName || item.inputs) {
          editList.push({ toolName: item.toolName || "", inputs: item.inputs || {} });
        }

        let handledByEditString = false;
        // 1. 如果有 Edit 操作，尝试逆向文本替换
        for (const edit of editList) {
          const tName = String(edit.toolName || "");
          const inputs = (edit.inputs || {}) as Record<string, any>;
          if (
            (tName === "Edit" || tName === "MultiEdit" || tName.toLowerCase().includes("edit")) &&
            inputs.old_string !== undefined &&
            inputs.new_string !== undefined
          ) {
            if (fsSync.existsSync(resolvedPath)) {
              const currentContent = fsSync.readFileSync(resolvedPath, "utf8");
              const newStr = String(inputs.new_string);
              const oldStr = String(inputs.old_string);
              // 只有 new_string 在文件里唯一出现时才能安全逆向:String.replace(string,string)
              // 只换第一处,若该串在文件中多次出现(AI 编辑点之前还有同串),就会把无关的
              // 前部文本替换掉并写盘。不唯一时交给后续 git checkout 兜底。
              if (newStr.length > 0 && countOccurrences(currentContent, newStr) === 1) {
                const updated = currentContent.replace(newStr, oldStr);
                fsSync.writeFileSync(resolvedPath, updated, "utf8");
                handledByEditString = true;
              }
            }
          }
        }

        if (handledByEditString) {
          reverted = true;
        } else {
          // 2. 尝试 git checkout 还原已有版本控制的文件
          const gitResult = await this.git(["checkout", "--", resolvedPath], "work");
          if (gitResult.exitCode === 0) {
            reverted = true;
          } else if (/not a git repository/i.test(gitResult.stderr)) {
            // 非 Git 仓库无法安全判定文件是否原本存在，禁止直接 unlinkSync 误删用户文件
            errStr = "Not a git repository; cannot revert file safely";
          } else if (/did not match any file\(s\) known to git/i.test(gitResult.stderr)) {
            // 3. 仅当 git 明确提示文件未纳入版本控制时，才视作新建文件予以删除
            if (fsSync.existsSync(resolvedPath)) {
              try {
                fsSync.unlinkSync(resolvedPath);
                reverted = true;
              } catch (unlinkErr) {
                errStr = String(unlinkErr);
              }
            } else {
              reverted = true;
            }
          } else {
            // 其他 git 错误（如 index.lock、权限、路径在仓库外等）禁止误删文件
            errStr = gitResult.stderr.trim() || `git checkout failed (exit ${gitResult.exitCode})`;
          }
        }
      } catch (e) {
        errStr = String(e);
      }

      return { reverted, error: errStr };
    };

    const resolvedItems = changes
      .filter((item) => Boolean(item.filePath))
      .map((item) => ({
        item,
        rawPath: item.filePath,
        resolvedPath: path.isAbsolute(item.filePath) ? item.filePath : path.resolve(this.cwd, item.filePath),
      }));

    const itemByResolved = new Map(resolvedItems.map((x) => [x.resolvedPath, x.item]));
    const fallbackErrs = new Map<string, string>();
    const outcome = await store.revertFiles(
      resolvedItems.map((x) => x.resolvedPath),
      async (resolvedPath) => {
        const item = itemByResolved.get(resolvedPath);
        if (!item) return false;
        const r = await fallbackRevertOne(item, resolvedPath);
        if (!r.reverted && r.error) fallbackErrs.set(resolvedPath, r.error);
        return r.reverted;
      },
      "撤回修改",
    );

    const revertedSet = new Set(outcome.revertedFiles);
    const failedMap = new Map(outcome.failedFiles.map((f) => [f.filePath, f.error]));
    for (const { rawPath, resolvedPath } of resolvedItems) {
      const ok = revertedSet.has(resolvedPath);
      const errMsg = ok ? undefined : fallbackErrs.get(resolvedPath) || failedMap.get(resolvedPath);
      results.push({ filePath: rawPath, reverted: ok, ...(errMsg ? { error: errMsg } : {}) });
    }

    return {
      type: "revert_file_changes_response",
      results,
      canUndo: outcome.canUndo,
      canRedo: outcome.canRedo,
    };
  }

  git(args: string[], kind: "work" | "network" | "read" | "long-read"): Promise<{ exitCode: number; stdout: string; stderr: string }> {
    const fullArgs = kind === "work" || kind === "network" ? [...GIT_ALT_REFS_FLAGS, ...args] : args;
    return this.deps.runGit(fullArgs, {
      cwd: this.cwd,
      env: kind === "network" ? this.deps.gitEnvFor("network") : kind === "read" || kind === "long-read" ? this.deps.gitEnvFor("read") : this.deps.gitEnvFor("work"),
      timeout: kind === "read" ? GIT_READ_TIMEOUT_MS : GIT_LONG_READ_TIMEOUT_MS,
      windowsHide: false,
    });
  }

  cacheExperimentGatesFor(_gates: unknown, _apiProvider: unknown, _account: unknown): void { }

  async openPlan(channelId: string, inEditor: unknown): Promise<unknown> {
    return await this.withChannel(channelId, async (entry) => {
      const plan = await this.deps.timing.timeoutPromise(entry.query.getPlan(), PLAN_READ_TIMEOUT_MS, "The plan could not be read in time");
      if (!plan.exists || !plan.content) return { type: "open_plan_response", opened: false };
      if (inEditor && plan.path && !entry.cliViaProcessWrapper) await this.openFile(plan.path, undefined, { pinned: true });
      else if (!this.revealPlanPreview(channelId)) await this.openMarkdownPreview(channelId, plan.content, planTitleFor(plan.content) ?? DEFAULT_PLAN_TITLE, undefined);
      return { type: "open_plan_response", opened: true };
    });
  }

  revealPlanPreview(_channelId: string): boolean {
    return false;
  }

  canOpenExportDocument(): boolean {
    return true;
  }

  async createSpeechToTextStream(_options: unknown): Promise<never> {
    throw Error("Speech-to-text is not supported in this environment");
  }

  isSpeechToTextEnabled(): boolean {
    return false;
  }

  isSpeechToTextMicDenied(): boolean {
    return false;
  }

  getAssetUris(): Record<string, Record<string, string>> {
    return ASSET_URIS();
  }

  async setPermissionMode(channelId: string | undefined, mode: unknown, userInitiated: unknown): Promise<unknown> {
    if (!isPermissionMode(mode)) {
      this.logger.warn(`Refusing set_permission_mode on channel ${channelId}: mode is not a recognized mode (${typeof mode})`);
      return { type: "set_permission_mode_response", success: false };
    }
    return this.withChannel(channelId as string, async (entry) => {
      if (mode === "bypassPermissions" && !this.settings.getAllowDangerouslySkipPermissions()) {
        this.logger.warn(`Refusing set_permission_mode on channel ${channelId}: allowDangerouslySkipPermissions is off`);
        return { type: "set_permission_mode_response", success: false };
      }
      try {
        await entry.query.setPermissionMode(mode as string);
        if (userInitiated) this.persistDefaultPermissionMode(mode as string);
        return { type: "set_permission_mode_response", success: true };
      } catch (error) {
        this.logger.error(`Failed to set permission mode: ${error}`);
        return { type: "set_permission_mode_response", success: false };
      }
    });
  }

  async setLevel(channelId: string | undefined, level: unknown): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      try {
        const applied = await applyLevelToQuery(entry.query, level);
        return { type: "set_level_response", success: true, level: applied.level, permissionMode: applied.permissionMode };
      } catch (error) {
        const reason = levelErrorText(error);
        this.logger.error(`Failed to set level: ${reason}`);
        return { type: "set_level_response", success: false, reason };
      }
    });
  }

  async persistDefaultPermissionMode(mode: string): Promise<void> {
    if (mode !== "default" && mode !== "auto" && mode !== "acceptEdits") return;
    if (mode === this.settings.getInitialPermissionMode()) return;
    await this.settings.setPermissionMode(mode);
    this.pushStateUpdate();
  }

  bypassPersistGateOpen(): boolean {
    if (!this.settings.getAllowDangerouslySkipPermissions()) return false;
    if (this.cachedClaudeSettings === undefined) return false;
    return (this.cachedClaudeSettings.effective as Record<string, unknown> | undefined)?.permissions !== undefined &&
      ((this.cachedClaudeSettings.effective as Record<string, unknown>).permissions as Record<string, unknown> | undefined)?.disableBypassPermissionsMode !== "disable";
  }

  bookmarksSupported(): boolean {
    // 用户偏好：不显示 UI 上的书签入口（顶部按钮、消息书签图标、菜单项与书签面板均受此门控）
    return false;
  }

  bookmarkStore(sessionId: unknown): { list(): Promise<unknown>; update(uuid: unknown, bookmark: unknown): Promise<unknown>; responses(uuids: unknown): Promise<unknown> } {
    const { getSessionBookmarks, updateSessionBookmark, getBookmarkedResponses } = this.settings;
    const normalized = isSessionId(sessionId);
    if (!getSessionBookmarks || !updateSessionBookmark || !getBookmarkedResponses || !normalized) {
      const unavailable = () => Promise.reject(Error("bookmarks are not kept for this session"));
      return { list: unavailable, update: unavailable, responses: unavailable };
    }
    const transcript = { transcript: async () => (await this.deps.sessionStores.load(this.cwd, this.logger)).transcriptFile(normalized) };
    return {
      list: () => this.inBookmarkOrder(() => getSessionBookmarks.call(this.settings, normalized, transcript)),
      responses: (uuids) => {
        if (!isValidBookmarkRequest(uuids)) return Promise.reject(Error("malformed bookmark request"));
        return getBookmarkedResponses.call(this.settings, normalized, uuids, transcript);
      },
      update: (uuid, bookmark) => {
        if (typeof uuid !== "string" || (bookmark !== undefined && (!isValidBookmark(bookmark) || (bookmark as { uuid?: string }).uuid !== uuid))) {
          return Promise.reject(Error("malformed bookmark"));
        }
        return this.inBookmarkOrder(() => updateSessionBookmark.call(this.settings, normalized, uuid, bookmark, transcript));
      },
    };
  }

  inBookmarkOrder<T>(operation: () => Promise<T>): Promise<T> {
    const chained = this.bookmarkRequests.then(operation, operation) as Promise<T>;
    this.bookmarkRequests = chained.catch(() => { });
    return chained;
  }

  async persistSessionPermissionMode(sessionId: unknown, mode: unknown, previousSessionId: unknown, carriedFromStore: unknown): Promise<unknown> {
    const normalized = isSessionId(sessionId);
    if (!normalized) return { type: "persist_session_permission_mode_response" };
    const previous = previousSessionId ? isSessionId(previousSessionId) : null;
    const bypassBarred =
      mode === "bypassPermissions" && !(carriedFromStore === true && previous !== null && previous !== normalized) && !this.bypassPersistGateOpen();
    if (bypassBarred && !(previous && previous !== normalized)) {
      return { type: "persist_session_permission_mode_response" };
    }
    if (previous && previous !== normalized) {
      if (carriedFromStore) {
        await this.settings.moveSessionPermissionMode(previous, normalized, { bypassBarredByHost: !this.bypassPersistGateOpen() });
        return { type: "persist_session_permission_mode_response" };
      }
      await this.settings.clearSessionPermissionMode(previous);
      if (bypassBarred) return { type: "persist_session_permission_mode_response" };
      if (isPersistablePermissionMode(mode)) await this.settings.setSessionPermissionMode(normalized, mode as string);
      else await this.settings.clearSessionPermissionMode(normalized);
      return { type: "persist_session_permission_mode_response" };
    }
    if (isPersistablePermissionMode(mode)) await this.settings.setSessionPermissionMode(normalized, mode as string);
    else await this.settings.clearSessionPermissionMode(normalized);
    return { type: "persist_session_permission_mode_response" };
  }

  async copySessionPermissionModeToFork(sessionId: string, forkId: string): Promise<void> {
    const normalized = isSessionId(sessionId);
    if (!normalized) return;
    const mode = (await this.settings.getSessionPermissionModes())[normalized];
    if (mode === undefined) return;
    if (mode === "bypassPermissions" && !this.bypassPersistGateOpen()) return;
    try {
      await this.settings.setSessionPermissionMode(forkId, mode);
    } catch (error) {
      this.logger.error(`Failed to carry the permission mode of session ${normalized} to its fork ${forkId}: ${error}`);
    }
  }

  async setModel(channelId: string | undefined, model: unknown): Promise<unknown> {
    if (typeof model !== "object" || model === null || typeof (model as { value?: unknown }).value !== "string") {
      throw Error("set_model: malformed request");
    }
    const value = (model as { value: string }).value;
    const applied = await this.writeUserSettingsAndPush(channelId, { model: value === "default" ? null : value });
    return { type: "set_model_response", ...(applied !== undefined && { applied }) };
  }

  async setThinkingLevel(channelId: string | undefined, level: unknown): Promise<unknown> {
    const config = thinkingTokensConfig(level as string | undefined, this.getShowThinkingSummariesSetting(), this.thinkingSummariesDefaultOn());
    return this.withChannel(channelId, async (entry) => {
      if (config.type === "enabled") await entry.query.setMaxThinkingTokens(config.budgetTokens ?? DEFAULT_THINKING_BUDGET_TOKENS, config.display ?? null);
      else await entry.query.setMaxThinkingTokens(0);
      await this.settings.setThinkingLevel(level as string);
      return { type: "set_thinking_level_response" };
    });
  }

  lastAppliedFocusViewGuard(): unknown {
    return this.lastAppliedFocusView;
  }

  cliRunsThroughWrapper(): boolean {
    try {
      return this.getClaudeBinary().viaProcessWrapper !== false;
    } catch {
      return true;
    }
  }

  async userOutputStylesDir(entry: BridgeChannelEntry): Promise<string> {
    const fallback = path.join(this.deps.configHomePath(), "output-styles");
    if (entry.cliViaProcessWrapper) return fallback;
    const initialize = await this.deps.timing
      .raceWithTimeout(entry.query.initializationResult(), OUTPUT_STYLE_INIT_TIMEOUT_MS)
      .catch((error) => (
        this.logger.warn(`Using this host's output styles folder: the CLI's initialize response is unavailable: ${error}`),
        null
      ));
    if (initialize === undefined) {
      this.logger.warn(
        `Using this host's output styles folder: the CLI's initialize response did not arrive within ${OUTPUT_STYLE_INIT_TIMEOUT_MS} ms`,
      );
    }
    const reported = (initialize as { user_output_styles_dir?: string } | null | undefined)?.user_output_styles_dir;
    if (typeof reported === "string" && path.isAbsolute(reported) && path.resolve(reported) === reported && path.basename(reported) === "output-styles") {
      return reported;
    }
    return fallback;
  }

  async createOutputStyle(channelId: string, draft: unknown, level: unknown, replace: unknown): Promise<unknown> {
    return this.withChannel(channelId, async (entry) => {
      const toolkit = this.deps.outputStyleToolkit;
      const name = (draft as Record<string, unknown>).name;
      const description = (draft as Record<string, unknown>).description;
      if (toolkit.validateName(name) !== null) throw Error("Invalid output style name");
      if (toolkit.validateDescription(description) !== null) throw Error("Invalid output style description");
      if (level !== "project" && level !== "user") throw Error("Invalid output style level");
      const dir = level === "user" ? await this.userOutputStylesDir(entry) : path.join(entry.cwd, ".claude", "output-styles");
      const fileName = toolkit.fileNameFor(name as string);
      const filePath = path.join(dir, fileName);
      const content = toolkit.fileContentFor(draft as Record<string, unknown>);
      const readDirGuard = async () => {
        let guard: { dev: number; ino: number } | undefined;
        for (const candidate of [path.join(entry.cwd, ".claude"), dir]) {
          const stat = await fsPromises.lstat(candidate).catch((error) => {
            if (isEnoentLocal(error)) return;
            throw error;
          });
          if (stat?.isSymbolicLink()) throw Error(OUTPUT_STYLE_LINK_MESSAGE);
          if (candidate === dir && stat?.isDirectory()) guard = { dev: stat.dev, ino: stat.ino };
        }
        return guard;
      };
      let beforeGuard: { dev: number; ino: number } | undefined;
      const priorGuard = level === "project" ? await readDirGuard() : undefined;
      await fsPromises.mkdir(dir, { recursive: true });
      if (level === "project") {
        const [realDir, realCwd] = await Promise.all([fsPromises.realpath(dir), fsPromises.realpath(entry.cwd)]);
        const cwdPrefix = realCwd.endsWith(path.sep) ? realCwd : realCwd + path.sep;
        if (!realDir.startsWith(cwdPrefix)) throw Error(OUTPUT_STYLE_LINK_MESSAGE);
        beforeGuard = await readDirGuard();
        if (beforeGuard === undefined || (priorGuard !== undefined && (priorGuard.dev !== beforeGuard.dev || priorGuard.ino !== beforeGuard.ino))) throw Error(OUTPUT_STYLE_LINK_MESSAGE);
      }
      try {
        if (replace) await this.memory.atomicReplace(dir, fileName, `.${crypto.randomUUID()}.tmp`, content, beforeGuard);
        else await this.memory.atomicCreate(dir, fileName, content, beforeGuard);
      } catch (error) {
        if (!replace && errorCodeOf(error) === "EEXIST") return { type: "create_output_style_response", result: { kind: "exists" } };
        if (error instanceof OutputStyleFolderChangedError) throw Error(OUTPUT_STYLE_LINK_MESSAGE);
        throw error;
      }
      let availableStyles: unknown;
      try {
        const reloaded = await this.deps.timing.raceWithTimeout(entry.query.reloadOutputStyles(), OUTPUT_STYLE_RELOAD_TIMEOUT_MS);
        if (reloaded !== undefined) {
          availableStyles = reloaded.available_output_styles;
          entry.outputStyles = availableStyles;
        } else {
          this.logger.warn(`Output style saved at ${filePath} but the CLI did not reload its style list within ${OUTPUT_STYLE_RELOAD_TIMEOUT_MS} ms`);
        }
      } catch (error) {
        this.logger.warn(`Output style saved at ${filePath} but the CLI could not reload its style list: ${error}`);
      }
      return {
        type: "create_output_style_response",
        result: { kind: "saved", filePath, ...(availableStyles !== undefined && { availableStyles }) },
      };
    });
  }

  async reloadPlugins(channelId: string): Promise<unknown> {
    const [local, peers] = (await Promise.all([
      this.reloadPluginsInChannels(),
      this.onReloadPluginsInPeers?.() ?? Promise.resolve([] as Array<{ reloaded: number; failed: number; errorCount: number }>),
    ])) as [{ reloaded: number; failed: number; failedChannelIds: string[]; errorCount: number }, Array<{ reloaded: number; failed: number; errorCount: number }>];
    const results = [local, ...peers];
    const peerFailures = peers.reduce((sum, result) => sum + result.failed, 0);
    const failed = channelId ? countWhere(local.failedChannelIds, (id) => id === channelId) : local.failed;
    return {
      type: "reload_plugins_response",
      reloaded: results.reduce((sum, result) => sum + result.reloaded, 0),
      failed,
      failedElsewhere: local.failed - failed + peerFailures,
      errorCount: results.reduce((max, result) => Math.max(max, result.errorCount), 0),
    };
  }

  async reloadPluginsInChannels(): Promise<{ reloaded: number; failed: number; failedChannelIds: string[]; errorCount: number }> {
    const epoch = this.configEpoch;
    const totals = { reloaded: 0, failed: 0, failedChannelIds: [] as string[], errorCount: 0 };
    let commandsForCwd: unknown;
    const record = async (channelId: string, pending: Promise<{ channel: BridgeChannelEntry; reply: { commands?: unknown; error_count?: number } }>) => {
      try {
        const result = await this.deps.timing.raceWithTimeout(pending, this.pluginReloadTimeoutMs);
        if (result === undefined) {
          this.logger.warn(`A session's Claude process did not reload its plugins within ${this.pluginReloadTimeoutMs} ms`);
          totals.failed++;
          totals.failedChannelIds.push(channelId);
          return;
        }
        totals.reloaded++;
        totals.errorCount = Math.max(totals.errorCount, result.reply.error_count ?? 0);
        if (commandsForCwd === undefined && result.channel.cwd === this.configCwd) commandsForCwd = result.reply.commands;
      } catch (error) {
        this.logger.warn(`A session's Claude process could not reload its plugins: ${error}`);
        totals.failed++;
        totals.failedChannelIds.push(channelId);
      }
    };
    const reload = async (entry: BridgeChannelEntry) => ({ channel: entry, reply: await this.reloadPluginsAfterFreshSettings(entry) });
    await Promise.all([
      ...[...this.channels].map(([channelId, entry]) => record(channelId, reload(entry))),
      ...[...this.pendingChannels.keys()].map((channelId) => record(channelId, this.withChannel(channelId, reload))),
    ]);
    if (commandsForCwd !== undefined && (await this.patchCachedConfig(epoch, () => ({ commands: commandsForCwd })))) {
      await this.pushStateUpdate();
    }
    return totals;
  }

  async patchCachedConfig(epoch: number, patch: () => Record<string, unknown> | undefined | false | null): Promise<boolean> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = this.config;
      if (current === undefined || this.configEpoch !== epoch) return false;
      const settled = await current.catch(() => undefined);
      if (settled === undefined || this.configEpoch !== epoch) return false;
      if (this.config !== current) continue;
      const delta = patch();
      if (!delta) return false;
      const merged = { ...settled, ...delta };
      this.config = Promise.resolve(merged);
      this.settledConfig = merged;
      this.keepStartupConfig();
      return true;
    }
    return false;
  }

  async reloadPluginsAfterFreshSettings(entry: BridgeChannelEntry) {
    await entry.query.getSettings();
    return entry.query.reloadPlugins();
  }

  async setFocusView(enabled: unknown): Promise<unknown> {
    await this.settings.setFocusView(enabled);
    this.syncFocusViewToChannels(enabled);
    this.pushStateUpdate();
    return { type: "set_focus_view_response" };
  }

  syncFocusViewToChannels(enabled: unknown): void {
    if (this.lastAppliedFocusView === enabled) return;
    this.lastAppliedFocusView = enabled;
    for (const [channelId, entry] of this.channels) {
      entry.query
        .applyFlagSettings({ viewMode: enabled ? "focus" : null })
        .catch((error) => this.logger.error(`Failed to push focus view to channel ${channelId}: ${error}`));
    }
  }

  async loadUserSettings(mode: "empty" | "reject" = "empty", refresh = false): Promise<Record<string, unknown> | undefined> {
    const configHomeBefore = this.deps.configHomePath();
    let settings: Record<string, unknown>;
    try {
      settings = await this.readSettingsFileFromDisk(path.join(configHomeBefore, "settings.json"), mode);
    } catch (error) {
      if (this.deps.configHomePath() !== configHomeBefore) return;
      throw error;
    }
    if (this.deps.configHomePath() !== configHomeBefore) return;
    if (refresh && this.userSettingsCacheHome === configHomeBefore) return settings;
    this.cachedUserSettings = settings;
    this.userSettingsCacheHome = configHomeBefore;
    this.sayKeptEngineHooksWord();
    return settings;
  }

  readSettingsFileFromDisk(filePath: string, mode: "empty" | "reject" = "empty"): Promise<Record<string, unknown>> {
    return this.deps.readSettingsFile ? this.deps.readSettingsFile(filePath, mode) : readSettingsFileFromDisk(filePath, mode);
  }

  async applySettings(channelId: string | undefined, updates: unknown, flagsOnly: unknown, scope: unknown): Promise<unknown> {
    if (
      typeof updates !== "object" ||
      updates === null ||
      Array.isArray(updates) ||
      (flagsOnly !== undefined && typeof flagsOnly !== "boolean") ||
      (scope !== undefined && scope !== "userSettings" && scope !== "localSettings")
    ) {
      throw Error("apply_settings: malformed request");
    }
    const target = flagsOnly ? "flags" : scope === "localSettings" ? "localSettings" : "userSettings";
    const hasUserLayerFlags =
      target === "userSettings" &&
      Object.keys(updates as Record<string, unknown>).some((key) => Object.hasOwn(WEBVIEW_WRITABLE_SETTINGS, key) && WEBVIEW_WRITABLE_SETTINGS[key].layer === "userSettings");
    for (const [key, value] of Object.entries(updates as Record<string, unknown>)) {
      const rule = Object.hasOwn(WEBVIEW_WRITABLE_SETTINGS, key) ? WEBVIEW_WRITABLE_SETTINGS[key] : undefined;
      if (!rule) {
        throw Error(
          `apply_settings: ${JSON.stringify(key)} cannot be written from the webview; add it to WEBVIEW_WRITABLE_SETTINGS in hostComms.ts if a webview control needs it`,
        );
      }
      if (!(rule.layer === target || (rule.layer === "flags" && hasUserLayerFlags)) || !rule.value(value)) {
        throw Error(`apply_settings: unexpected value or target for ${JSON.stringify(key)}`);
      }
    }
    if ((updates as Record<string, unknown>).remoteControlAtStartup === true) {
      const epoch = this.configEpoch;
      const lockReason = await this.readRemoteControlPolicyLock(channelId as string);
      if (lockReason !== undefined) throw Error(lockReason);
      if (this.configEpoch !== epoch) throw Error(REMOTE_CONTROL_LOCK_UNCONFIRMED);
    }
    await this.writeUserSettingsAndPush(channelId as string, updates as Record<string, unknown>, flagsOnly as boolean | undefined, scope as string | undefined);
    if (!(flagsOnly as boolean) && scope !== "localSettings" && typeof (updates as Record<string, unknown>).remoteControlAtStartup === "boolean") {
      this.queueRemoteControlAtStartupApply((updates as Record<string, unknown>).remoteControlAtStartup as boolean).catch((error) =>
        this.logger.error(`Failed to apply the remoteControlAtStartup setting to running sessions: ${error}`),
      );
      this.onRemoteControlAtStartupChanged?.((updates as Record<string, unknown>).remoteControlAtStartup as boolean);
    }
    return { type: "apply_settings_response" };
  }

  async readRemoteControlPolicyLock(channelId: string): Promise<string | undefined> {
    const epoch = this.configEpoch;
    const settings = await this.withChannel(channelId, async (entry) => {
      try {
        return await entry.query.getSettings();
      } catch (error) {
        this.logger.warn(`Failed to read the Remote Control policy lock: ${error}`);
        return;
      }
    });
    if (settings === undefined || this.configEpoch !== epoch) return REMOTE_CONTROL_LOCK_UNCONFIRMED;
    const lockReason = settings.remote_control_policy_lock_reason as string | undefined;
    const cached = this.cachedClaudeSettings;
    if (cached !== undefined && cached.remote_control_policy_lock_reason !== lockReason) {
      this.cachedClaudeSettings = { ...cached, remote_control_policy_lock_reason: lockReason };
      this.pushStateUpdate();
    }
    return lockReason;
  }

  async applyRemoteControlAtStartupFromPeer(value: boolean): Promise<void> {
    if (this.knownRemoteControlAtStartup === value) return;
    this.knownRemoteControlAtStartup = value;
    const applied = this.queueRemoteControlAtStartupApply(value);
    await Promise.all([
      ...[...this.channels.keys()].map((channelId) =>
        this.writeUserSettingsAndPush(channelId, { remoteControlAtStartup: value }, true).catch((error) =>
          this.logger.error(`Failed to push remoteControlAtStartup to channel ${channelId}: ${error}`),
        ),
      ),
      applied,
    ]);
  }

  followMovedConfigHome(): void {
    this.syncChatKeybindingsFromDisk();
    this.sendSessionStoreChanged();
    this.knownRemoteControlAtStartup = "unread";
    this.initialUserSettingsLoad
      .then(() => this.loadUserSettings("empty", true))
      .then(
        (settings) => {
          if (settings === undefined) return;
          if (this.knownRemoteControlAtStartup === "unread") {
            this.knownRemoteControlAtStartup = typeof settings.remoteControlAtStartup === "boolean" ? settings.remoteControlAtStartup : undefined;
          }
          return this.pushStateUpdate();
        },
        (error) => {
          if (this.logger) this.logger.error(`Failed to load settings.json: ${error}`);
          if (this.userSettingsCacheHome !== this.deps.configHomePath()) {
            this.cachedUserSettings = {};
            this.userSettingsCacheHome = undefined;
          }
          return this.pushStateUpdate();
        },
      )
      .catch((error) => this.logger.error(`Failed to push state after the config home moved: ${error}`));
  }

  syncChatKeybindingsFromDisk(): Promise<void> {
    this.chatKeybindingsLoad = this.loadChatKeybindings().catch((error) => this.logger.error(`Failed to read keybindings.json: ${error}`));
    return this.chatKeybindingsLoad;
  }

  async loadChatKeybindings(): Promise<void> {
    const read = ++this.chatKeybindingsReads;
    const unbound = await this.readChatKeybindingsUnbound();
    if (read !== this.chatKeybindingsReads || this.ctrlJInsertsNewline === unbound) return;
    this.ctrlJInsertsNewline = unbound;
    if (this.chatKeybindingsAnswered) {
      await this.pushStateUpdate().catch((error) =>
        this.logger.error(`Failed to push state after re-reading keybindings.json: ${error}`),
      );
    }
  }

  readChatKeybindingsUnbound(): Promise<boolean> {
    const filePath = path.join(this.deps.configHomePath(), "keybindings.json");
    return this.deps.isChatCtrlJUnbound(filePath, (reason) =>
      this.logger.warn(`Not using ${filePath} for the chat input: it ${reason}. Ctrl+J in the chat input still inserts a newline.`),
    );
  }

  async syncRemoteControlAtStartupFromDisk(): Promise<void> {
    await this.initialUserSettingsLoad;
    let settings: Record<string, unknown> | undefined;
    try {
      settings = await this.loadUserSettings("reject");
    } catch {
      return;
    }
    if (settings === undefined) return;
    const value = typeof settings.remoteControlAtStartup === "boolean" ? settings.remoteControlAtStartup : undefined;
    const known = this.knownRemoteControlAtStartup;
    if (known === "unread") {
      this.knownRemoteControlAtStartup = value;
      return;
    }
    if (value === undefined) {
      this.knownRemoteControlAtStartup = undefined;
      if (typeof known === "boolean") {
        this.remoteControlAtStartupFlipCount++;
        this.lastRemoteControlStartupVerdict = undefined;
        await Promise.all(
          [...this.channels.keys()].map((channelId) =>
            this.writeUserSettingsAndPush(channelId, { remoteControlAtStartup: null }, true).catch((error) =>
              this.logger.error(`Failed to clear remoteControlAtStartup for channel ${channelId}: ${error}`),
            ),
          ),
        );
      }
      return;
    }
    await this.applyRemoteControlAtStartupFromPeer(value);
  }

  queueRemoteControlAtStartupApply(value: boolean): Promise<void> {
    this.remoteControlAtStartupFlipCount++;
    if (this.lastRemoteControlStartupVerdict !== undefined) {
      this.lastRemoteControlStartupVerdict =
        value &&
        this.remoteControlAvailable !== false &&
        this.remoteControlAutoEnableOn({ remote_control_auto_enable: true, remote_control_auto_on_by_default: false });
    }
    return this.queueRemoteControlAtStartupApplyTo(value);
  }

  queueRemoteControlAtStartupApplyTo(value: boolean | undefined, channelId?: string): Promise<void> {
    const applied = this.remoteControlAtStartupApplyChain.then(() => this.applyRemoteControlAtStartupToChannels(value, channelId));
    this.remoteControlAtStartupApplyChain = applied.then(
      () => { },
      () => { },
    );
    return applied;
  }

  remoteControlAutoEnableOn(initialize: { remote_control_auto_enable?: unknown; remote_control_auto_on_by_default?: unknown; ide_rc_auto_enable_gate?: unknown }): boolean {
    if (initialize.remote_control_auto_enable !== true) return false;
    return initialize.remote_control_auto_on_by_default === false || initialize.ide_rc_auto_enable_gate === true;
  }

  showRemoteControlAutoOnDisclosure(): void { }

  async applyRemoteControlAtStartupToChannels(value: boolean | undefined, onlyChannelId?: string): Promise<void> {
    if (!this.remoteControlAutoEnableOn({ remote_control_auto_enable: true, remote_control_auto_on_by_default: false })) return;
    const targets = [...this.channels].filter(([channelId]) => onlyChannelId === undefined || channelId === onlyChannelId);
    await Promise.all(
      targets.map(async ([channelId, entry]) => {
        let resolved: boolean | undefined;
        try {
          const [settings, sameProject] = await Promise.all([
            entry.query.getSettings(),
            sameRealPath(path.join(entry.cwd, ".claude"), this.deps.configHomePath()),
          ]);
          resolved = resolveRemoteControlAtStartup(settings.sources as Array<{ source: string; settings?: Record<string, unknown> }> | undefined, value, sameProject);
        } catch (error) {
          this.logger.error(
            `Could not read channel ${channelId}'s settings layers after the remoteControlAtStartup setting changed: ${error}`,
          );
          return;
        }
        if (resolved === undefined) return;
        const { status } = entry.remoteControlState;
        const shouldConnect =
          resolved
            ? (status === "disconnected" || status === "error" || entry.remoteControlStartup === "seeded") && entry.remoteControlAvailable !== false
            : status !== "disconnected";
        if (!shouldConnect) return;
        try {
          await this.toggleRemoteControl(channelId, resolved);
        } catch (error) {
          this.logger.error(
            `Remote Control could not be turned ${resolved ? "on" : "off"} for channel ${channelId} after the remoteControlAtStartup setting changed: ${error}`,
          );
        }
      }),
    );
  }

  async saveEffortLevelThroughCli(entry: BridgeChannelEntry, effortLevel: string): Promise<boolean> {
    try {
      await entry.query.updateSettings("userSettings", { effortLevel });
      return true;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes("unsupported source") || error.message.includes("Unsupported control request subtype") || false)
      ) {
        return false;
      }
      throw error;
    }
  }

  async writeUserSettingsAndPush(channelId: string | undefined, updates: Record<string, unknown>, flagsOnly?: boolean, scope?: string): Promise<unknown> {
    const epoch = this.configEpoch;
    return this.withChannel(channelId, async (entry) => {
      let applied: unknown;
      if (scope === "localSettings") {
        if (flagsOnly) throw Error("flagsOnly and localSettings scope are exclusive");
        await entry.query.updateSettings("localSettings", updates);
        try {
          const settings = await entry.query.getSettings();
          applied = settings.applied;
          if (this.configEpoch === epoch) this.cachedClaudeSettings = settings;
        } catch { }
        return applied;
      }
      const userSettingsUpdates = omitFlagLayerUpdates(updates);
      let nonFlags = userSettingsUpdates;
      if (!flagsOnly && typeof updates.effortLevel === "string") {
        if (await this.saveEffortLevelThroughCli(entry, updates.effortLevel)) {
          const { effortLevel: _dropped, ...rest } = nonFlags;
          nonFlags = rest;
        }
      }
      if (!flagsOnly && Object.keys(nonFlags).length > 0) {
        let saved: Record<string, unknown> | undefined;
        for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
          const configHome = this.deps.configHomePath();
          const settingsPath = path.join(configHome, "settings.json");
          try {
            const written = await writeSettingsFileMerge(
              settingsPath,
              nonFlags,
              {
                read: (filePath) => this.readSettingsFileFromDisk(filePath),
                atomicWrite: (filePath, content) => this.deps.atomicWriteFile(filePath, content),
                stillWanted: () => {
                  if (updates.remoteControlAtStartup === true && this.configEpoch !== epoch) throw Error(REMOTE_CONTROL_LOCK_UNCONFIRMED);
                  return this.deps.configHomePath() === configHome;
                },
              },
            );
            if (written && this.deps.configHomePath() === configHome) saved = written;
          } catch (error) {
            if (this.deps.configHomePath() === configHome) throw error;
          }
        }
        if (!saved) throw Error("The settings were not saved: the settings folder kept changing during the save.");
        this.cachedUserSettings = saved;
        this.userSettingsCacheHome = this.deps.configHomePath();
        if (typeof updates.remoteControlAtStartup === "boolean") this.knownRemoteControlAtStartup = updates.remoteControlAtStartup;
      }
      await entry.query.applyFlagSettings(updates);
      try {
        const settings = await entry.query.getSettings();
        applied = settings.applied;
        if (this.configEpoch === epoch) this.cachedClaudeSettings = settings;
      } catch (error) {
        if (!flagsOnly && this.configEpoch === epoch && this.cachedClaudeSettings) {
          const policy = (this.cachedClaudeSettings.sources as Array<{ source: string; settings?: Record<string, unknown> }> | undefined)?.find((source) => source.source === "policySettings");
          for (const [key, value] of Object.entries(userSettingsUpdates)) {
            if (value !== null && !(policy && key in ((policy.settings as Record<string, unknown> | undefined) ?? {}))) (this.cachedClaudeSettings.effective as Record<string, unknown>)[key] = value;
          }
        }
        this.logger.error(`Failed to refresh Claude settings: ${error}`);
      }
      this.pushStateUpdate();
      return applied;
    });
  }

  settingsWriteChain: Promise<void> = Promise.resolve();

  /** git stderr 清洗入口（原始 fF 的 TR 参数，由 deps.redactGitStderr 提供） */
  gitRedact = (stderr: string): string | undefined => this.deps.redactGitStderr?.(stderr) ?? sanitizeMessage(stderr);

  async listPermissionRules(channelId: string): Promise<unknown> {
    try {
      return await this.withChannel(channelId, async (entry) => ({
        type: "list_permission_rules_response",
        state: (await entry.query.listPermissionRules()).state,
      }));
    } catch (error) {
      this.logger.error(`Failed to list permission rules: ${error}`);
      return { type: "list_permission_rules_response", error: error instanceof Error ? error.message : String(error) };
    }
  }

  async addPermissionRules(channelId: string | undefined, rules: unknown, behavior: unknown, destination: unknown): Promise<unknown> {
    if (
      !Array.isArray(rules) ||
      rules.length < 1 ||
      rules.length > 100 ||
      rules.some((rule) => typeof rule !== "string" || (rule as string).length > 10000) ||
      !isPermissionBehavior(behavior) ||
      !isRuleDestination(destination)
    ) {
      this.logger.warn(`Refusing add_permission_rules on channel ${channelId}: invalid request shape`);
      return { type: "add_permission_rules_response", error: "invalid request" };
    }
    try {
      return await this.withChannel(channelId as string, async (entry) => {
        const before = (await entry.query.listPermissionRules()).state;
        const { warnings, stored, stopped } = await this.editPermissionRules({ op: "add", rules, behavior, destination }, entry.cwd);
        const check = stored.length > 0 ? stored : stopped ? (rules as string[]) : [];
        const { state, changed } = await this.listPermissionRulesUntil(
          entry,
          before,
          (after) =>
            check.length > 0
              ? check.every((rule) => after.rules.some((candidate) => candidate.behavior === behavior && candidate.source === destination && candidate.rule === rule))
              : sortedStableStringify(after.rules) !== sortedStableStringify(before.rules),
        );
        return {
          type: "add_permission_rules_response",
          state,
          ...(!changed && { pending: true }),
          ...(!changed && stopped && { unconfirmed: stopped }),
          ...(warnings.length > 0 && { warnings }),
        };
      });
    } catch (error) {
      this.logger.error(`Failed to add permission rules: ${error}`);
      return { type: "add_permission_rules_response", error: error instanceof Error ? error.message : String(error) };
    }
  }

  async removePermissionRule(channelId: string | undefined, rule: unknown, behavior: unknown, source: unknown): Promise<unknown> {
    if (typeof rule !== "string" || rule.length === 0 || rule.length > 10000 || !isPermissionBehavior(behavior) || !isRuleDestination(source)) {
      this.logger.warn(`Refusing remove_permission_rule on channel ${channelId}: invalid request shape`);
      return { type: "remove_permission_rule_response", error: "invalid request" };
    }
    try {
      return await this.withChannel(channelId as string, async (entry) => {
        const before = (await entry.query.listPermissionRules()).state;
        const { stopped } = await this.editPermissionRules({ op: "remove", rule, behavior, source }, entry.cwd);
        const { state, changed } = await this.listPermissionRulesUntil(
          entry,
          before,
          (after) => !after.rules.some((candidate) => candidate.behavior === behavior && candidate.source === source && candidate.rule === rule),
        );
        return {
          type: "remove_permission_rule_response",
          state,
          ...(!changed && { pending: true }),
          ...(!changed && stopped && { unconfirmed: stopped }),
        };
      });
    } catch (error) {
      this.logger.error(`Failed to remove permission rule: ${error}`);
      return { type: "remove_permission_rule_response", error: error instanceof Error ? error.message : String(error) };
    }
  }

  async editPermissionRules(input: unknown, cwd: string): Promise<{ warnings: unknown[]; stored: string[]; stopped?: string }> {
    try {
      return await this.permissionRulesConfigManager.edit(input, cwd);
    } catch (error) {
      if (!(error instanceof StoppedEditError)) throw error;
      this.logger.warn(`claude edit-permission-rules was stopped before it exited; checking the listing: ${error.message}`);
      return { warnings: [], stored: [], stopped: error.reason as string };
    }
  }

  async listPermissionRulesUntil(entry: BridgeChannelEntry, previous: { rules: Array<{ behavior: string; source: string; rule: string }> }, matches: (state: { rules: Array<{ behavior: string; source: string; rule: string }> }) => boolean) {
    return this.reReadUntil(async () => (await entry.query.listPermissionRules()).state, previous, matches, "permission rules");
  }

  async reReadUntil<T>(read: () => Promise<T>, previous: T, matches: (value: T) => boolean, what: string): Promise<{ state: T; changed: boolean }> {
    try {
      let value = await read();
      for (let attempt = 0; attempt < 14 && !matches(value); attempt++) {
        await sleep(300);
        value = await read();
      }
      return { state: value, changed: matches(value) };
    } catch (error) {
      this.logger.error(`Failed to re-read ${what} after the write: ${error}`);
      return { state: previous, changed: false };
    }
  }

  getModelSetting(): string {
    return ((this.cachedClaudeSettings?.effective as Record<string, unknown> | undefined)?.model as string) ?? (this.cachedUserSettings?.model as string) ?? "default";
  }

  getLanguageSetting(): string | undefined {
    const language = (this.cachedClaudeSettings?.effective as Record<string, unknown> | undefined)?.language ?? this.cachedUserSettings?.language;
    return typeof language === "string" ? language : undefined;
  }

  thinkingSummariesDefaultOn(): boolean {
    return false;
  }

  getShowThinkingSummariesSetting(): boolean | undefined {
    const value = (this.cachedClaudeSettings?.effective as Record<string, unknown> | undefined)?.showThinkingSummaries ?? this.cachedUserSettings?.showThinkingSummaries;
    return typeof value === "boolean" ? value : undefined;
  }

  getPlatform(): "windows" | "macos" | "linux" {
    switch (process.platform) {
      case "win32":
        return "windows";
      case "darwin":
        return "macos";
      default:
        return "linux";
    }
  }

  isBrowserIntegrationSupported(): boolean {
    return false;
  }

  getArtifactAutoOpen(): boolean {
    return !isFalsyEnv(process.env.CLAUDE_CODE_ARTIFACT_AUTO_OPEN);
  }

  pushCommandsUpdate(): void {
    if (this.commandsPushTimer !== undefined) {
      this.commandsPushOwed = true;
      return;
    }
    this.commandsPushTimer = setTimeout(() => this.endCommandsPushWait(), COMMANDS_PUSH_DELAY_MS);
    this.pushStateUpdate();
  }

  endCommandsPushWait(): void {
    this.commandsPushTimer = undefined;
    if (this.commandsPushOwed) {
      this.commandsPushOwed = false;
      this.pushCommandsUpdate();
    }
  }

  async pushStateUpdate(): Promise<void> {
    let config: Record<string, unknown> | undefined;
    if (this.config) config = await this.config.catch(() => undefined);
    else this.loadConfig().then(() => this.pushStateUpdate(), () => { });
    this.send({
      type: "request",
      channelId: "",
      requestId: randomRequestId(),
      request: { type: "update_state", state: this.getCurrentState(), config },
    });
  }

  getCurrentState(): Record<string, unknown> {
    const authStatus = this.getAuthStatus();
    return {
      defaultCwd: this.cwd,
      forcedLoginMethod: this.cachedForcedLoginMethod,
      gatewaySignInOffered: this.gatewaySignInOffered(),
      gatewaySignIns: gatewaySignInCount,
      openNewInTab: this.openNewInTab,
      showTerminalBanner: this.showTerminalBanner,
      showReviewUpsellBanner: this.showReviewUpsellBanner ?? false,
      isOnboardingEnabled: this.experimentGates.tengu_vscode_onboarding === true,
      isOnboardingDismissed: this.getIsOnboardingDismissed(),
      authStatus,
      cliStartError: this.cliStartFailure?.reason,
      cliStartErrorCause: this.cliStartFailure?.cause,
      loginPromptDisabled: this.authManager.isAuthLoginDisabled(),
      modelSetting: this.getModelSetting(),
      thinkingLevel: this.settings.getThinkingLevel(),
      allowDangerouslySkipPermissions: this.settings.getAllowDangerouslySkipPermissions(),
      initialPermissionMode: this.settings.getInitialPermissionMode(),
      artifactAutoOpen: this.getArtifactAutoOpen(),
      platform: this.getPlatform(),
      speechToTextEnabled: this.isSpeechToTextEnabled(),
      speechToTextMicDenied: this.isSpeechToTextMicDenied(),
      marketplaceType: this.getMarketplaceType(),
      useCtrlEnterToSend: this.settings.getUseCtrlEnterToSend(),
      ctrlJInsertsNewline: this.ctrlJInsertsNewline,
      scrollToBottomOnSend: this.settings.getScrollToBottomOnSend(),
      showMessageTimestamps: this.settings.getShowMessageTimestamps(),
      focusViewEnabled: this.settings.getFocusView(),
      spellcheckEnabled: this.settings.getSpellcheckEnabled(),
      spellcheckUserWords: this.settings.getSpellcheckUserWords(),
      bookmarksSupported: this.bookmarksSupported(),
      chromeMcpState: { status: "disconnected" },
      browserIntegrationSupported: this.isBrowserIntegrationSupported(),
      debuggerMcpState: { status: "inactive" },
      jupyterMcpState: { status: "inactive" },
      remoteControlState: { status: "disconnected" },
      spinnerVerbsConfig: this.settings.getSpinnerVerbsConfig(),
      settings: this.cachedUserSettings,
      claudeSettings: this.cachedClaudeSettings,
      currentRepo: this.cachedCurrentRepo,
      experimentGates: this.experimentGates,
      feedbackSurveyConfig: this.feedbackSurveyConfigForClient(),
      remoteControlAutoEnableDefault: this.remoteControlAutoEnableDefault,
      remoteControlAutoConnectDefault: this.remoteControlAutoConnectDefault,
      remoteControlAvailable: this.remoteControlAvailable,
    };
  }

  async pushChannelStateUpdate(channelId: string): Promise<void> {
    const config = this.config ? await this.config.catch(() => undefined) : undefined;
    const channelFields = this.channelState(channelId);
    if (!channelFields) return;
    const state = { ...this.getCurrentState(), ...channelFields };
    this.send({ type: "request", channelId, requestId: randomRequestId(), request: { type: "update_state", state, config } });
  }

  channelState(channelId: string): Record<string, unknown> | undefined {
    const entry = this.channels.get(channelId);
    if (entry) {
      return {
        chromeMcpState: entry.chromeMcpState,
        debuggerMcpState: entry.debuggerMcpState,
        jupyterMcpState: entry.jupyterMcpState,
        remoteControlState: entry.remoteControlState,
        channelRemoteControlAvailable: entry.remoteControlAvailable,
        channelFeedbackMode: entry.feedbackMode,
        channelBrowserInstructionsDisabled: entry.browserInstructionsDisabled,
        channelSurveyFollowupBox: entry.surveyFollowupBox,
      };
    }
    if (this.pendingChannels.get(channelId)?.remoteControlSeeded) {
      return {
        chromeMcpState: { status: "disconnected" },
        debuggerMcpState: this.getInitialDebuggerState(),
        jupyterMcpState: this.getInitialJupyterState(),
        remoteControlState: { status: "connecting", seeded: true },
      };
    }
    return;
  }

  async handleUsageUpdateRequest(): Promise<void> {
    await this.onUsageUpdateRequested();
  }

  async onUsageUpdateRequested(): Promise<void> { }

  onLoginComplete(): void {
    this.pushStateUpdate();
  }

  onOrganizationSignIn(kind?: unknown): void {
    this.restartSessionsWhenIdle(kind);
  }

  sendPanelUsageUpdate(windows: unknown): void {
    this.send({
      type: "request",
      channelId: "",
      requestId: randomRequestId(),
      request: { type: "panel_usage_update", unifiedWindows: windows },
    });
  }

  reportSessionTotals(entry: BridgeChannelEntry): void {
    const sessionId = entry.sessionId;
    if (sessionId === undefined) return;
    const epoch = this.configEpoch;
    const read = ++entry.sessionTotalsReads;
    this.awaitCurrentEpochCliAuthStatusProbe().then(() => {
      if (entry.sessionId !== sessionId) return;
      const status = this.authManager.statusForWebview(this.cachedCliAuthStatus);
      const authMethod = status?.authMethod;
      if (
        !isMeteredAuthMethod({ authMethod }) ||
        (isMeteredAuthMethod({ authMethod }) && entry.sessionTotalsIneligibleEpoch === epoch)
      ) {
        entry.sessionTotalsDelivered = read;
        this.onSessionTotals(sessionId, null);
        return;
      }
      entry.query
        .usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true })
        .then((usage) => this.noteSessionTotals(entry, sessionId, usage, epoch, read))
        .catch((error) => {
          this.logger.warn(`session totals read failed: ${error}`);
        });
    });
  }

  noteSessionTotals(entry: BridgeChannelEntry, sessionId: string, usage: Record<string, unknown>, epoch: number, read: number): void {
    if (entry.sessionId !== sessionId || this.configEpoch !== epoch || read < entry.sessionTotalsDelivered) return;
    entry.sessionTotalsDelivered = read;
    const ineligible =
      !isMeteredAuthMethod(this.authManager.statusForWebview(this.cachedCliAuthStatus) as { authMethod?: string } | undefined) ||
      (!usage.rate_limits_available && usage.subscription_type == null && usage.behaviors == null);
    if (!ineligible) entry.sessionTotalsIneligibleEpoch = epoch;
    this.onSessionTotals(sessionId, ineligible ? (usage.session ?? null) : null);
  }

  refreshSessionTotals(sessionId: string): void {
    for (const entry of this.channels.values()) {
      if (entry.sessionId === sessionId) {
        this.reportSessionTotals(entry);
        return;
      }
    }
  }

  sendActiveSessionTotals(session: unknown): void {
    this.send({
      type: "request",
      channelId: "",
      requestId: randomRequestId(),
      request: { type: "active_session_totals_update", session },
    });
  }

  applySessionTitle(sessionId: string, title: string): void {
    if (this.onSessionRenamed) this.onSessionRenamed(sessionId, title, true);
    else this.sendSessionRenamed(sessionId, title);
  }

  sendSessionRenamed(sessionId: string, title: string): void {
    this.send({
      type: "request",
      channelId: "",
      requestId: randomRequestId(),
      request: { type: "session_renamed", sessionId, title },
    });
  }

  sendSessionGroupsChanged(): void {
    this.send({ type: "request", channelId: "", requestId: randomRequestId(), request: { type: "session_groups_changed" } });
  }

  sendSessionArchiveChanged(sessionId: string, archived: boolean): void {
    this.send({
      type: "request",
      channelId: "",
      requestId: randomRequestId(),
      request: { type: "session_archive_changed", sessionId, archived },
    });
  }

  sendSessionStoreChanged(): void {
    this.send({ type: "request", channelId: "", requestId: randomRequestId(), request: { type: "session_store_changed" } });
  }

  sendSessionStates(sessions: unknown, activeSessionId: unknown, openSessionIds: unknown, unreadSessionKeys: unknown, liveElsewhereSessions: unknown, sidebarSessionIds: unknown): void {
    this.send({
      type: "request",
      channelId: "",
      requestId: randomRequestId(),
      request: {
        type: "session_states_update",
        sessions,
        activeSessionId,
        openSessionIds,
        unreadSessionKeys,
        liveElsewhereSessions,
        sidebarSessionIds,
      },
    });
  }

  async generateAndPushProactiveSuggestions(channelId: string): Promise<void> {
    if (process.env.CLAUDE_PROACTIVE_SUGGESTIONS !== "true") return;
    if ((await this.workspaceGitRefusal()) !== undefined) return;
    try {
      const { pathToClaudeCodeExecutable, executableArgs, env } = this.getClaudeBinary();
      const suggestions = await this.deps.generateProactiveSuggestions({
        cwd: this.cwd,
        logger: this.logger,
        pathToClaudeCodeExecutable,
        executableArgs,
        env,
        includeProgrammatic: this.includeProgrammaticSessions,
      });
      if (suggestions.suggestions.length > 0) {
        this.send({
          type: "request",
          channelId,
          requestId: randomRequestId(),
          request: { type: "proactive_suggestions_update", suggestions: suggestions.suggestions },
        });
      }
    } catch (error) {
      this.logger.warn(`Failed to generate proactive suggestions: ${error}`);
    }
  }

  /* -------------------------------------------------------------- */
  /* 子类必须实现的抽象成员（原始 mn 覆写；Dm 仅调用）                 */
  /* -------------------------------------------------------------- */

  abstract send(message: unknown): void;
  abstract spawnClaude(
    onMessage: unknown,
    resume: string | undefined,
    canUseTool: unknown,
    model: string | undefined,
    cwdOverride: string | undefined,
    permissionMode: string | undefined,
    allowDangerouslySkipPermissions: boolean | undefined,
    thinking: unknown,
    mcpServers: Record<string, unknown> | undefined,
    onUserDialog: unknown,
    supportedDialogKinds: unknown,
    isLaunchCancelled: ((marks: Record<string, unknown>) => boolean) | undefined,
    resumeInterruptedTurn: boolean | undefined,
    skipPythonBesideStart: boolean | undefined,
    onProcessSpawned: ((pid: number) => void) | undefined,
    extraEnv: Record<string, string> | undefined,
    startController: unknown,
    abortSignal: AbortSignal | undefined,
  ): Promise<unknown>;
  abstract getClaudeBinary(): ClaudeBinaryResolution;
  abstract openURL(url: string): Promise<boolean>;
  abstract openFile(filePath: string, location: unknown, options?: { pinned?: boolean }): Promise<void>;
  abstract openConfigFile(scope: string): void;
  abstract openContent(content: string, title: string | undefined, editable: boolean, viewColumn: unknown): Promise<unknown>;
  abstract openMarkdownPreview(channelId: string, content: string, title: string | undefined, commentsEnabled: boolean | undefined): Promise<unknown>;
  abstract removePlanComment(channelId: string, commentId: string): Promise<unknown>;
  abstract closePlanPreview(channelId: string): Promise<unknown>;
  abstract openDiff(
    originalFilePath: string,
    newFilePath: string,
    edits: unknown,
    supportMultiEdits: boolean,
    signal: unknown,
    channelId: unknown,
    diffToken: unknown,
  ): Promise<unknown>;
  abstract acceptDiff(channelId: unknown, filePath: unknown, diffToken: unknown): Promise<boolean>;
  abstract openFileDiffs(request: unknown): Promise<void>;
  abstract findFiles(pattern: string | undefined): Promise<unknown>;
  abstract getTerminalContents(terminalName: string): Promise<string | null>;
  abstract openClaudeInTerminal(cwd: string | undefined, args: string[] | undefined, options: unknown): Promise<void>;
  abstract openTerminal(command: string, args: string[], cwd: string | undefined, location: string | undefined, extra: unknown): Promise<void>;
  abstract showClaudeTerminalSetting(): Promise<void>;
  abstract dismissTerminalBanner(): Promise<void>;
  abstract dismissReviewUpsellBanner(metadata: unknown): Promise<void>;
  abstract dismissOnboarding(dismissType: unknown): Promise<void>;
  abstract getIsOnboardingDismissed(): boolean | undefined;
  abstract openFolderPicker(): Promise<boolean>;
  abstract openFolderInNewWindow(folderPath: string): Promise<void>;
  abstract createWorktree(name: string): Promise<void>;
  abstract openConfig(searchString: string | undefined): Promise<void>;
  abstract openHelp(): Promise<void>;
  abstract openExportDocument(content: string, fileName: string, directory: string): Promise<void>;
  abstract signOut(): Promise<void>;
  abstract openOutputPanel(): Promise<void>;
  abstract getMarketplaceType(): unknown;
  abstract onExperimentGatesUpdated(gates: Record<string, unknown>, apiProvider: unknown, account: unknown): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* 模块级剩余小工具                                                     */
/* ------------------------------------------------------------------ */

/** 待启动通道（原始 launchClaude 里的 S 对象） */
interface PendingChannel {
  in: PushStream<unknown>;
  sessionId: string | undefined;
  remoteControlSeeded: boolean;
  outstandingSendUuids: string[];
  responseTiming: ResponseTiming;
  answerHeldElsewhere: ((accepted: boolean) => void) | undefined;
  abandon: () => void;
  openHereChosen: boolean;
  spawnedPid: number | undefined;
  restartAtTurnBoundary: boolean;
}

/** 在途登录（原始 runLogin 里的 s 对象） */
interface PendingLogin {
  method: string;
  promise: Promise<unknown>;
  waitingForUrl: string[];
  cancelled?: boolean;
  manualUrl?: string;
  gatewayCode?: Record<string, unknown>;
}

/** 配置解析器（原始 loadConfig 里的 e 对象） */
interface ConfigResolver {
  resolve(value: Record<string, unknown>): void;
  reject(error: unknown): void;
  fallbackTimer: ReturnType<typeof setTimeout> | undefined;
  cancelProbe?: (() => void) | undefined;
}

/** design login 在跑的句柄（原始 designLoginRuns 值） */
interface DesignLoginRun {
  pages: Promise<{ url: string; manualUrl: string; manualFirst: boolean }>;
  outcome: Promise<{ ok: boolean; message?: string }>;
  submitCode(code: string): void;
  cancel(): void;
}

/** 遥测门（原始 telemetryGate 的返回） */
interface TelemetryGate {
  verdict: Promise<boolean | "no_answer" | "epoch_changed">;
  epoch: number;
}

/** 鉴权方式是否为按量计费类（原始 AX @52763 附近的语义面：3p/api-key/console） */
function isMeteredAuthMethod(status: { authMethod?: string } | undefined): boolean {
  const method = status?.authMethod;
  return method === "3p" || method === "api-key" || method === "console";
}

/** 直连遥测白名单序列化（原始 Nt/ly/mr：遥测安全字符串） */
function telemetryTag(value: string): string {
  return value;
}
function telemetryUntag(value: unknown): string {
  return String(value);
}

/** 存储读错误字段（原始 LD @52720 的简化面） */
function storageErrorFields(error: unknown): Record<string, unknown> {
  try {
    const code = errorCodeOf(error);
    return {
      error_category: telemetryUntag(code === undefined ? "unexpected_error" : "storage_read_failed"),
      error_code: code,
      error_name: error instanceof Error ? error.name : undefined,
    };
  } catch {
    return { error_category: telemetryUntag("unexpected_error") };
  }
}

/** 错误遥测字段（原始 iS @52706 的简化面：保留 error_kind/error_name/error_code/exit_code） */
function errorTelemetryFields(error: unknown): Record<string, unknown> {
  try {
    const errorClass = typeof (error as { errorClass?: unknown })?.errorClass === "string" ? (error as { errorClass: string }).errorClass : undefined;
    const exitCode = typeof (error as { exitCode?: unknown })?.exitCode === "number" ? (error as { exitCode: number }).exitCode : undefined;
    return {
      error_kind: telemetryUntag(errorClass ?? "unclassified"),
      error_name: error instanceof Error ? error.name : undefined,
      error_code: errorCodeOf(error),
      exit_code: exitCode !== undefined && exitCode >= 0 ? exitCode : undefined,
    };
  } catch {
    return { error_kind: telemetryUntag("unclassified") };
  }
}

/** apiProvider firstParty 且未关分析才允许直连遥测（原始 Lf @52615） */
function cliVerdictAllowsTelemetry(verdict: { apiProvider?: unknown; analyticsDisabled?: unknown }): boolean {
  return verdict.apiProvider === "firstParty" && verdict.analyticsDisabled !== true;
}

/** cwd 错误（原始 JZ @109625）：目标目录不存在时的启动失败原因 */
function cliFolderError(cwd: string, error: unknown): string | undefined {
  if (!isNotBareError(error)) return;
  try {
    if (fsSync.statSync(cwd).isDirectory()) return;
  } catch (statError) {
    if (!isNotBareError(statError)) return;
  }
  return sanitizeMessage(
    `Claude Code could not be started because there is no folder at ${cwd}. Restore that folder, or open a different one.`,
  );
}

/** 非裸系统错误（原始 bh 的近似面：存在 code 即系统错误） */
function isNotBareError(error: unknown): boolean {
  return errorCodeOf(error) !== undefined || error instanceof Error;
}

/** wrapper 场景的启动失败原因（原始 UWe @109633 的简化面） */
function spawnFailureMessageFor(binaryInfo: ClaudeBinaryResolution | undefined, error: unknown): string | undefined {
  try {
    const executable = binaryInfo?.pathToClaudeCodeExecutable;
    if (executable !== undefined) return spawnFailureMessage(executable, error, true);
  } catch { }
  return undefined;
}

/** CLI 不带 binaryInfo 时的不支持平台文案（原始 XZ→ZZ 的简化面） */
function unsupportedPlatformReason(error: unknown): string {
  const bundledSystem = (error as { bundledSystem?: unknown } | undefined)?.bundledSystem;
  const hostBuild = PLATFORM_BUILD_NAME();
  if (bundledSystem !== undefined) {
    return sanitizeMessage(
      `The Claude Code program for this computer, the ${hostBuild} build, could not be found. The installed extension holds the ${String(bundledSystem)} build instead. ${PLATFORM_MISMATCH_HINT} Install the Claude Code extension made for ${hostBuild}.`,
    );
  }
  return sanitizeMessage(`The Claude Code program for this computer, the ${hostBuild} build, could not be found.`);
}

/** 平台名（原始 YZ/nk 的组合） */
function PLATFORM_BUILD_NAME(): string {
  switch (process.platform) {
    case "linux":
      return "Linux";
    case "darwin":
      return "macOS";
    case "win32":
      return "Windows";
    default:
      return String(process.platform);
  }
}

/** ENOEXEC 平台提示（原始 MWe @109589） */
const PLATFORM_MISMATCH_HINT =
  "If you install from your organization's own marketplace, it may be serving the package for another platform.";

/** 消息清洗（复用 gatewayLogin 的 Yp 实现） */
function sanitizeMessage(message: string): string {
  return message.replace(/\n/g, "␤").replace(/\t/g, "␉");
}

/** host hook 事件表（原始 Z5 @*：宿主在意的 hook 事件；mn 覆写） */
function isHostHookEvent(_hookEvent: unknown): boolean {
  return false;
}

/** markdown 预览路径判定（原始 vx/WZ 的消费面：.md 文件走预览面板） */
function isMarkdownPreviewPath(filePath: string): boolean {
  return filePath.endsWith(".md");
}

/** Plan 首行标题（原始 WZ @109460 的还原） */
function planTitleFor(content: string): string | undefined {
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^#(?!#)\s+(.+?)(?:\s+#+)?\s*$/);
    if (!match) return;
    const title = match[1]?.trim();
    if (!title || /^#+$/.test(title) || title.length > 200) return;
    return title;
  }
  return;
}

/** Plan 预览缺省标题（原始 ek @109461，注意弯引号） */
const DEFAULT_PLAN_TITLE = "Claude\u2019s Plan";

/** 支持的对话框种类（原始 o8e @122492） */
const SUPPORTED_DIALOG_KINDS = ["refusal_fallback_prompt", "fable_overage_consent_prompt", "auto_mode_server_fallback", ...([] as string[])];

/** 后台任务不可用标志文案（原始 f3e @*，按 runInBackground 的 includes 消费） */
const BACKGROUND_TASK_DISABLED_MESSAGE = "background tasks are disabled";

/** 遥测默认平台（原始 hF @128199） */
export const TELEMETRY_APP_NAME = TELEMETRY_APP;

/** claude.ai origin（原始 wa().CLAUDE_AI_ORIGIN） */
const CLAUDE_AI_ORIGIN = "https://claude.ai";

/** git 常量（原始 Fb/BI/Ub/jI/fi/Su） */
const GIT_UPLOAD_PACK = "--upload-pack=git-upload-pack";
const GIT_NO_OPTIONAL_LOCKS = "--no-optional-locks";
const GIT_IGNORE_SUBMODULES = "--ignore-submodules=dirty";
// 原始 jI 中的 alternateRefsCommand 取自环境（C5 常量不在还原区间），
// 这里保留标志位并交由 runGit 的 env 注入方决定具体命令。
const GIT_ALT_REFS_FLAGS: string[] = [];
const GIT_READ_TIMEOUT_MS = 5000;
const GIT_LONG_READ_TIMEOUT_MS = 600000;

/** 跳过分支名长度上限（原始 lsr @122522 = 1000） */
const SKIPPED_BRANCH_MAX_LENGTH = 1000;

/** keybindings 等待窗口（原始 psr @122524 = 1000ms） */
const KEYBINDINGS_ANSWER_WINDOW_MS = 1000;
/** 进程 token 读取重试延迟（原始 Zir @122462 = 250ms） */
const READ_OWN_PROCESS_TOKEN_DELAY = 250;
/** held 短查窗口（原始 qJ @120470 = 2000ms） */
const HELD_CHECK_BRIEF_MS = 2000;
/** 输出样式 init 等待（原始 a8e @122523 = 10000ms） */
const OUTPUT_STYLE_INIT_TIMEOUT_MS = 10000;
/** 输出样式 reload 等待（原始 s8e @122523 = 10000ms） */
const OUTPUT_STYLE_RELOAD_TIMEOUT_MS = 10000;
/** 输出样式目录是链接时的报错（原始 pF @122525） */
const OUTPUT_STYLE_LINK_MESSAGE =
  "This project's output styles folder is a link to another location. Save at the User level instead.";
/** 记忆操作通用拒绝（原始 BU @115572） */
const MEMORY_REFUSAL_MESSAGE = "Something went wrong with this memory. Close and reopen the dialog.";
/** Remote Control 锁未确认（原始 hQ @122521） */
const REMOTE_CONTROL_LOCK_UNCONFIRMED =
  "Couldn't confirm whether Remote Control is allowed for this session. Try again once the session is running.";
/** 挂起 usage 转发上限（原始 csr @122522 = 16） */
const MAX_PENDING_SESSION_USAGE = 16;
/** commands 推送防抖（原始 dsr @122523 = 200ms） */
const COMMANDS_PUSH_DELAY_MS = 200;
/** teleport 空会话文案（原始 PU @114291） */
const TELEPORT_EMPTY_MESSAGES = {
  empty_remote_control_session:
    "This Remote Control session's history can't be opened here. Continue it on claude.ai, or in the terminal, editor or app where it was started.",
  empty_session: "This session has no conversation to open here yet. Open it on claude.ai, or try again later.",
  remote_control_session_open_elsewhere:
    "This session is open in another Claude process on this computer: a terminal, an editor tab or window, or the Claude app. Continue it there, or end it there and then open it from the session list.",
} as const;
/** 内置资源 URI（原始 EWe @109415，全文照抄） */
function ASSET_URIS(): Record<string, Record<string, string>> {
  return {
    clawd: { light: "/resources/clawd.svg", dark: "/resources/clawd.svg" },
    "welcome-art": { light: "/resources/welcome-art-light.svg", dark: "/resources/welcome-art-dark.svg" },
    "clawd-with-grad-cap": { light: "/resources/ClawdWithGradCap.png", dark: "/resources/ClawdWithGradCap.png" },
    "onboarding-highlight-text": { light: "/resources/HighlightText.jpg", dark: "/resources/HighlightText.jpg" },
    "onboarding-accept-mode": { light: "/resources/AcceptMode.jpg", dark: "/resources/AcceptMode.jpg" },
    "onboarding-plan-mode": { light: "/resources/PlanMode.jpg", dark: "/resources/PlanMode.jpg" },
  };
}

/** ENOENT 判定（本地别名） */
function isEnoentLocal(error: unknown): boolean {
  return errorCodeOf(error) === "ENOENT";
}

/** bigint stat 是否仍是无链接普通文件（原始 pQ 的 bigint 版本） */
function isSoleLinkFreeFileStat(stat: { isFile(): boolean; nlink?: bigint }): boolean {
  return stat.isFile() && stat.nlink === 1n;
}

/** 两个目录是否同一真实路径（原始 mQ @122528） */
async function sameRealPath(a: string, b: string): Promise<boolean> {
  const normalize = async (value: string) => {
    const resolved = path.resolve(value);
    try {
      return await fsPromises.realpath(resolved);
    } catch {
      return resolved;
    }
  };
  const [realA, realB] = await Promise.all([normalize(a), normalize(b)]);
  return process.platform === "win32" || process.platform === "darwin" ? realA.toLowerCase() === realB.toLowerCase() : realA === realB;
}

/** projects 目录（原始 po @26474：configHome/projects） */
function PROJECTS_ROOT(): string {
  return path.join(DEFAULT_CONFIG_HOME(), "projects");
}

/** 默认 config home（原始 bg @50433） */
function DEFAULT_CONFIG_HOME(): string {
  if (process.env.CLAUDE_CONFIG_DIR) return process.env.CLAUDE_CONFIG_DIR;
  return path.join(os.homedir(), ".claude");
}

/** 会话分组剔除已归档键（原始 Fh @45716） */
function removeArchivedFromGroups(groups: unknown, removed: Iterable<string>): unknown {
  const removedSet = removed instanceof Set ? removed : new Set(removed);
  if (removedSet.size === 0) return null;
  let changed = false;
  const filtered = (groups as Array<{ sessionIds: string[] }>).map((group) => {
    const sessionIds = group.sessionIds.filter((id) => !removedSet.has(id));
    if (sessionIds.length === group.sessionIds.length) return group;
    changed = true;
    return { ...group, sessionIds };
  });
  return changed ? filtered : null;
}

/** 权限规则 destination 校验（原始 uj @40890） */
function isRuleDestination(destination: unknown): boolean {
  return ["userSettings", "projectSettings", "localSettings"].includes(destination as string);
}

/** 可持久化的权限模式（原始 Iw @40886/Pit） */
function isPersistablePermissionMode(mode: unknown): boolean {
  return ["default", "acceptEdits", "auto", "bypassPermissions"].includes(mode as string);
}

/** 书签请求形状（原始 STe@1228612：Array.isArray && length<=bWt=1000@1228603 && 每项过 bTe=I().min(1).max(yWt=128)@1228579——zod 字符串 schema 即 1..128 UTF-16 code units） */
function isValidBookmarkRequest(uuids: unknown): boolean {
  return Array.isArray(uuids) && uuids.length <= 1000 && uuids.every((uuid) => typeof uuid === "string" && uuid.length >= 1 && uuid.length <= 128);
}

/** 书签形状（原始 vTe 的消费面） */
function isValidBookmark(bookmark: unknown): boolean {
  return typeof bookmark === "object" && bookmark !== null && typeof (bookmark as { uuid?: unknown }).uuid === "string";
}

/** init 响应 levelInfo（原始 xWe @109453：本构建为空实现） */
function levelInfoOf(_initialize: Record<string, unknown>): undefined {
  return;
}

/** set_level 落到 query（原始 TWe @109457：本构建直接抛错） */
async function applyLevelToQuery(_query: SdkQueryLike, _level: unknown): Promise<{ level: unknown; permissionMode: unknown }> {
  throw Error("Levels are not available in this build");
}

/** set_level 失败文案（原始 CWe @109444：J9n 白名单词表由宿主提供，此处直接用 message） */
function levelErrorText(error: unknown): string {
  try {
    return error instanceof Error ? error.message : String(error);
  } catch {
    return "";
  }
}

/** 浏览器断开提示改写（原始 z3e @115658，全文还原） */
function browserDisconnectNotice(message: unknown): unknown | undefined {
  const synthetic = (message as { isSynthetic?: unknown }).isSynthetic;
  if (synthetic === true) return;
  const content = (message as { message?: { content?: unknown } }).message?.content;
  const blocks = typeof content === "string" ? [{ type: "text", text: content }] : (content as Array<Record<string, unknown>> | undefined);
  if (!Array.isArray(blocks)) return;
  const last = blocks.at(-1) as { type?: string; text?: string } | undefined;
  if (last?.type === "text" && last.text?.startsWith("/")) return;
  const hasText = blocks.some((block) => (block as { type?: string }).type === "text");
  const inner = (message as { message: Record<string, unknown> }).message;
  return {
    ...(message as Record<string, unknown>),
    message: {
      ...inner,
      content: [
        {
          type: "text",
          text: "<browser_instruction>[Browser disconnected: The browser connection has been closed. Browser tools are no longer available.]</browser_instruction>",
        },
        ...blocks,
        ...(hasText ? [] : [{ type: "text", text: "" }]),
      ],
    },
  };
}

/** 标题截断（原始 eu @45648：flt=200） */
function truncateTitle(title: string): string {
  return [...title].slice(0, 200).join("");
}

/** 排除 flags 层设置键，保留用户设置层（原始 ok(t, ...gsr) @110150/127644） */
function omitFlagLayerUpdates(updates: Record<string, unknown>): Record<string, unknown> {
  const nonFlags: Record<string, unknown> = {};
  const flagKeys = new Set(FLAGS_ONLY_WRITABLE_SETTINGS);
  for (const [key, value] of Object.entries(updates)) {
    if (!flagKeys.has(key)) {
      nonFlags[key] = value;
    }
  }
  return nonFlags;
}

/**
 * 插件操作失败兜底（原始 xm @*：`if (n instanceof Vu) return t(n.failure)`）。
 * failure 必须是含 .detail 的 PluginCommandFailure 对象——webview 的
 * qC → _fe(e.failure) 读 e.detail，对话框再 Lt(Ve.detail)；映射成 string
 * 会渲染空错误并在 undefined.replace 崩溃（2026-11-14 实测）。
 */
async function withPluginFailure<T>(
  operation: () => Promise<T>,
  mapFailure: (failure: PluginCommandFailure) => T,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    return mapFailure(failureFromError(error));
  }
}

/** 结构化判别：PluginCommandError 携带 {failure:{detail}}——DI 下不依赖具体类 */
function failureFromError(error: unknown): PluginCommandFailure {
  if (error !== null && typeof error === "object") {
    const failure = (error as { failure?: unknown }).failure;
    if (
      failure !== null &&
      typeof failure === "object" &&
      typeof (failure as { detail?: unknown }).detail === "string"
    ) {
      return failure as PluginCommandFailure;
    }
  }
  return { detail: error instanceof Error ? error.message : String(error) };
}

/* ------------------------------------------------------------------ */
/* 依赖缺省装配                                                         */
/* ------------------------------------------------------------------ */

/** 未接线时的缺省行为：抛出带域名的错误，便于定位漏注入。
 * 保留项仅限"确实无树内实现且原版由宿主域提供"的注入；其余缺省均已接上真实实现。 */
function missingDep(name: string): never {
  throw Error(`CliBridgeManager dep "${name}" is not wired; pass it via the deps argument (原版直接调用语义，无独立实现模块)`);
}

/**
 * 未转写的工具箱缺省:每个方法调用即抛明确错误。
 * 此前用 `{} as MemoryFileToolkit` —— 断言把"未接线"伪造成"已实现",消费面
 * (this.memory.isValidMemoryRow 等)得到 `is not a function` 的 TypeError,
 * 被 handleRequest 兜成通用 error 应答:用户只见"操作失败",无从判断是功能未接线。
 * 显式抛出后错误信息直接点名缺失的工具箱,排障一眼可辨。
 */
function unwiredToolkit<T extends object>(name: string): T {
  return new Proxy({} as T, {
    get(_target, property) {
      if (property === "then") return undefined;
      throw Error(`CliBridgeManager toolkit "${name}" is not transcribed; "${String(property)}" has no implementation in this tree`);
    },
  });
}

/** resolveDeps 缺省工厂需要的宿主上下文（原版 Dm 构造器的 this.logger / this.getClaudeBinary） */
interface ResolveDepsHost {
  logger: CliBridgeManager["logger"];
  getClaudeBinary(): ClaudeBinaryResolution;
}

/** ClaudeBinaryResolution → 配置管理器族所需的 ClaudeBinaryInfo（原始 ws @109474 的 buildCliCommand 换算） */
function managerBinaryInfoOf(host: ResolveDepsHost): ClaudeBinaryInfo {
  const resolution = host.getClaudeBinary();
  const { command, args } = buildCliCommand(resolution, []);
  return {
    command,
    args,
    env: resolution.env as Record<string, string | undefined>,
    pathToClaudeCodeExecutable: resolution.pathToClaudeCodeExecutable,
  };
}

/** 原始 MRe @58299：git 专用基础 env —— 仅保留 GIT_CONFIG_* 与 GIT_CEILING_DIRECTORIES（win32 大小写不敏感）。 */
function gitBaseEnv(): Record<string, string | undefined> {
  const isWindows = process.platform === "win32";
  const base: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(process.env)) {
    const upper = key.toUpperCase();
    if (value !== undefined && (key === upper || isWindows) && (upper.startsWith("GIT_CONFIG") || upper === "GIT_CEILING_DIRECTORIES")) {
      base[upper] = value;
    }
  }
  return base;
}

/* ------------------------------------------------------------------ */
/* hook 编辑匹配（原始 GX/WX/X3e/Y3e/kk/Z3e @115915-115975 的逐字还原）  */
/* ------------------------------------------------------------------ */

/** Z3e：普通对象判定 */
function isPlainHeadersObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** ok = lodash omit（X8n @110150）：浅拷贝去掉指定键 */
function omitKey(value: Record<string, unknown>, key: string): Record<string, unknown> {
  const { [key]: _omitted, ...rest } = value;
  return rest;
}

/** kk：hook 配置的规范化串（http 头值脱敏为 "" 后稳定序列化，便于编辑前后比对） */
function canonicalHookConfig(hook: unknown): string {
  if (typeof hook !== "object" || hook === null) return sortedStableStringify(hook);
  const record = hook as Record<string, unknown>;
  if (record.type !== "http" || !isPlainHeadersObject(record.headers)) return sortedStableStringify(record);
  const headerKeys = Object.keys(record.headers);
  const withoutHeaders = omitKey(record, "headers");
  return sortedStableStringify(headerKeys.length === 0 ? withoutHeaders : { ...withoutHeaders, headers: Object.fromEntries(headerKeys.map((key) => [key, ""])) });
}

/** X3e：edit 载荷里的新 hook（http replace 未带 headers 时沿用 target 的 headers） */
function hookOfEdit(edit: Record<string, unknown>): Record<string, unknown> | undefined {
  const hook = edit.hook as Record<string, unknown> | undefined;
  if (hook === undefined) return;
  const targetHook = (edit.target as { hook?: Record<string, unknown> } | undefined)?.hook;
  if (
    edit.op === "replace" &&
    hook.type === "http" &&
    !("headers" in hook) &&
    targetHook?.type === "http" &&
    isPlainHeadersObject(targetHook.headers)
  ) {
    return { ...hook, headers: targetHook.headers };
  }
  return hook;
}

/** Y3e：listing 是否已含该可编辑行（event/source/matcher/规范化 config 全等） */
function listingHasEditableRow(listing: Record<string, unknown>, row: { event: unknown; matcher: string; source: unknown }, config: string): boolean {
  const hooks = listing.hooks as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(hooks)) return false;
  return hooks.some(
    (entry) =>
      entry.event === row.event &&
      entry.source === row.source &&
      entry.editable !== undefined &&
      (entry.editable as { matcher?: unknown }).matcher === row.matcher &&
      canonicalHookConfig((entry.editable as { config?: unknown }).config) === config,
  );
}

/** GX：edit 是否为对既有 hook 的原位替换（原始 GX @115949） */
function editIsReplaceOfExisting(edit: Record<string, unknown>): boolean {
  const target = edit.target as Record<string, unknown> | undefined;
  const hook = hookOfEdit(edit);
  return (
    edit.op === "replace" &&
    target !== undefined &&
    hook !== undefined &&
    target.event === edit.event &&
    ((target.matcher as string | undefined) ?? "") === ((edit.matcher as string | undefined) ?? "") &&
    canonicalHookConfig(target.hook) === canonicalHookConfig(hook)
  );
}

/** WX：listing 是否已包含该 edit 的落点（原始 WX @115961） */
function listingContainsEdit(listing: Record<string, unknown>, edit: Record<string, unknown>): boolean {
  const target = edit.target as Record<string, unknown> | undefined;
  const targetConfig = target === undefined ? "" : canonicalHookConfig(target.hook);
  const targetAbsent =
    target === undefined || !listingHasEditableRow(listing, { event: target.event, matcher: (target.matcher as string | undefined) ?? "", source: edit.source }, targetConfig);
  if (edit.op === "remove") return targetAbsent;
  const hook = hookOfEdit(edit);
  if (hook === undefined) return false;
  const hookConfig = canonicalHookConfig(hook);
  const contains = listingHasEditableRow(listing, { event: edit.event, matcher: (edit.matcher as string | undefined) ?? "", source: edit.source }, hookConfig);
  if (edit.op === "add") return contains;
  return contains && (editIsReplaceOfExisting(edit) || targetAbsent);
}

/** 原始 dWe/UTe @109179/@54537：宿主帧读取器的主转录路径（文件系统路；backendSource 注入面保留 unknown） */
async function readHostTranscriptEntries(
  sessionId: string,
  options: (PageOptionsLike & { includeSystemMessages?: boolean; dir?: string }) | undefined,
  projectsDirPath: string,
): Promise<unknown[]> {
  if (!SESSION_UUID_RE.test(sessionId)) return [];
  const located = await resolveTranscriptLocation(sessionId, options?.dir, undefined, true, projectsDirPath);
  if (!located) return [];
  const buffer = await readTranscriptBuffer(located.filePath, located.fileSize, undefined);
  if (!buffer) return [];
  const parsed = await parseTranscriptEntries(buffer);
  const entries = parsed?.entries ?? [];
  const delivered = parsed?.delivered;
  return buildConversationEntries(entries, options, delivered);
}

/** resolveDeps 用到的分页选项面（与 transcriptScan.PageOptions 同形，避免再引一层类型） */
interface PageOptionsLike {
  offset?: number;
  limit?: number;
}

/** 原始 U1 @90746：值是否为 zod schema（zod v3/v4 双判） */
function isZodSchemaValue(value: unknown): boolean {
  return typeof value === "object" && value !== null && ("_zod" in value || "_def" in value || typeof (value as { parse?: unknown }).parse === "function");
}

/** 工具入参 JSON 形状 → zod raw shape。原版 M1 @90643 的 CLn 分支对非 zod 条目原样透传
 *  （lXe @131481 直传 zod），真实 SDK registerTool 只认 zod；还原树部分注册器
 *  （ide/diagnostics.ts registerDiagnosticsTool）以 {type:"string",optional} 形状声明，
 *  默认 MCP 对在此边界做形状收敛。 */
function zodRawShapeFromPlain(input: Record<string, unknown>): Record<string, unknown> {
  const shape: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (isZodSchemaValue(value) || typeof value === "function") {
      shape[key] = value;
      continue;
    }
    const field = value as { type?: unknown; optional?: unknown; description?: unknown };
    let schema: { describe(description: string): unknown; optional(): unknown };
    switch (field.type) {
      case "string":
        schema = zod4.string();
        break;
      case "number":
        schema = zod4.number();
        break;
      case "boolean":
        schema = zod4.boolean();
        break;
      default:
        schema = zod4.unknown();
        break;
    }
    if (typeof field.description === "string") schema = schema.describe(field.description) as typeof schema;
    shape[key] = field.optional === true ? schema.optional() : schema;
  }
  return shape;
}

/** 把 Partial 依赖补齐为完整依赖（缺省侧接上树内真实实现，保持 partial 优先） */
function resolveDeps(partial: Partial<CliBridgeDeps> = {}, host?: ResolveDepsHost): CliBridgeDeps {
  const timing: TimingTools = partial.timing ?? {
    raceWithTimeout: (promise, ms) => {
      let timer: ReturnType<typeof setTimeout>;
      const deadline = new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), ms);
      });
      return Promise.race([promise, deadline]).finally(() => clearTimeout(timer!)) as Promise<never>;
    },
    timeoutPromise: (promise, ms, message) => {
      let timer: ReturnType<typeof setTimeout>;
      const deadline = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(Error(message)), ms);
      });
      return Promise.race([promise, deadline]).finally(() => clearTimeout(timer!));
    },
    sleep,
  };
  const configHomePath = partial.configHomePath ?? DEFAULT_CONFIG_HOME;
  // 配置管理器族的真实构造（原版 @122649-122657 直接 new IX/PX/…；thunk 惰性取 binary）
  const requireHost = (): ResolveDepsHost => {
    if (!host) throw Error("CliBridgeManager host context unavailable for config managers");
    return host;
  };
  const hostBinary = (): ClaudeBinaryInfo => managerBinaryInfoOf(requireHost());
  return {
    mcpPairFactory: partial.mcpPairFactory ?? ((options: { name: string; version: string }) => {
      // 原始 M1 @90643（原版 e8e @122432 直接调用）：进程内 MCP 服务器对。
      // 原版 e8e 直接传 zod literal schema（Yir/Gyo @122427）；还原树的 CliMcpPairLike 把
      // pattern 收窄为 {method} 形状，SDK v1.32 的 setNotificationHandler 又要求 method
      // 字面量 schema —— 此处做薄适配：{method} → z.looseObject({method: z.literal(…)})。
      // instance 以真实 McpServer 为原型（原版 instance 即 McpServer，registerTool 等成员可用），
      // 并对工具入参的 JSON 形状做 zod 收敛（见 zodRawShapeFromPlain）。
      const mcpServer = new McpServer({ name: options.name, version: options.version ?? "1.0.0" }, { capabilities: { tools: undefined } });
      const sdkServer = mcpServer.server;
      const instance = Object.assign(Object.create(mcpServer), {
        server: {
          setNotificationHandler: (pattern: { method: string }, handler: (notification: { params: Record<string, unknown> }) => void | Promise<void>) =>
            sdkServer.setNotificationHandler(zod4.looseObject({ method: zod4.literal(pattern.method), params: zod4.unknown() }), handler as never),
          notification: (message: { method: string; params: unknown }) => sdkServer.notification(message as never),
        },
        registerTool: (name: string, config: unknown, handler: unknown) => {
          const inputSchema = (config as { inputSchema?: unknown } | undefined)?.inputSchema;
          if (typeof inputSchema === "object" && inputSchema !== null && !isZodSchemaValue(inputSchema)) {
            const shape = zodRawShapeFromPlain(inputSchema as Record<string, unknown>);
            return mcpServer.registerTool(name, { ...(config as Record<string, unknown>), inputSchema: shape } as never, handler as never);
          }
          return mcpServer.registerTool(name, config as never, handler as never);
        },
      });
      return { type: "sdk", name: options.name, instance } as unknown as CliMcpPairLike;
    }),
    createMcpConfigManager:
      partial.createMcpConfigManager ??
      (() => {
        if (!host) return missingDep("createMcpConfigManager");
        // 原始 IX（claudeCommandRunner.ts:524）：`claude mcp add/remove`
        return new McpConfigManager(requireHost().logger, hostBinary);
      }),
    createHooksConfigManager:
      partial.createHooksConfigManager ??
      (() => {
        if (!host) return missingDep("createHooksConfigManager");
        // 原始 PX（claudeCommandRunner.ts:381）：`claude edit-hook`
        return new HookConfigManager(requireHost().logger, hostBinary);
      }),
    createPermissionRulesConfigManager:
      partial.createPermissionRulesConfigManager ??
      (() => {
        if (!host) return missingDep("createPermissionRulesConfigManager");
        // 原始 zX（claudeCommandRunner.ts:668）：`claude edit-permission-rules`
        return new PermissionRulesConfigManager(requireHost().logger, hostBinary);
      }),
    createMemorySettingsConfigManager:
      partial.createMemorySettingsConfigManager ??
      (() => {
        if (!host) return missingDep("createMemorySettingsConfigManager");
        // 原始 UX（claudeCommandRunner.ts:559）：`claude edit-memory-settings`
        return new MemorySettingsConfigManager(requireHost().logger, hostBinary);
      }),
    createSkillOverridesConfigManager:
      partial.createSkillOverridesConfigManager ??
      (() => {
        if (!host) return missingDep("createSkillOverridesConfigManager");
        // 原始 FX（claudeCommandRunner.ts:581）：`claude edit-skill-overrides`
        return new SkillOverridesConfigManager(requireHost().logger, hostBinary);
      }),
    createDesignLoginManager:
      partial.createDesignLoginManager ??
      (() => {
        if (!host) return missingDep("createDesignLoginManager");
        // 原始 jX（claudeCommandRunner.ts:759）：`claude design-login`
        return new DesignLoginManager(requireHost().logger, hostBinary);
      }),
    createChromeSettingsConfigManager:
      partial.createChromeSettingsConfigManager ??
      (() => {
        if (!host) return missingDep("createChromeSettingsConfigManager");
        // 原始 $X（claudeCommandRunner.ts:609）：`claude edit-chrome-settings`
        return new ChromeSettingsConfigManager(requireHost().logger, hostBinary);
      }),
    createSandboxSettingsConfigManager:
      partial.createSandboxSettingsConfigManager ??
      (() => {
        if (!host) return missingDep("createSandboxSettingsConfigManager");
        // 原始 BX（claudeCommandRunner.ts:641）：`claude edit-sandbox-settings`
        return new SandboxSettingsConfigManager(requireHost().logger, hostBinary);
      }),
    createPluginManager:
      partial.createPluginManager ??
      (() => {
        if (!host) return missingDep("createPluginManager");
        // 原始 F_（src/schema/pluginManager.ts:299 PluginCommandManager）：插件/市场命令族
        return new PluginCommandManager(requireHost().logger, hostBinary) as unknown as PluginManagerLike;
      }),
    sessionStores: partial.sessionStores ?? {
      // 原始 Qn.load（transcriptStore.ts:845）：按项目根缓存的转录存储
      load: async (cwd, logger) =>
        (await TranscriptStore.load(cwd, logger as Parameters<typeof TranscriptStore.load>[1])) as unknown as Awaited<ReturnType<SessionStoreFactoryLike["load"]>>,
      // 原始 Qn.readSessionTailFields（transcriptStore.ts:1094）
      readSessionTailFields: (cwd, sessions) =>
        TranscriptStore.readSessionTailFields(cwd, sessions) as unknown as ReturnType<
          SessionStoreFactoryLike["readSessionTailFields"]
        >,
      // 原始 Qn.findRemoteControlHost（transcriptStore.ts:1165）
      findRemoteControlHost: (cwd, sessions, sessionId) =>
        TranscriptStore.findRemoteControlHost(
          cwd,
          sessions as Array<{ sessionId: string; lastModified: number; cwd?: string }>,
          sessionId,
        ),
    },
    timing,
    memoryToolkit: partial.memoryToolkit ?? unwiredToolkit<MemoryFileToolkit>("memoryToolkit"),
    outputStyleToolkit: partial.outputStyleToolkit ?? unwiredToolkit<OutputStyleToolkit>("outputStyleToolkit"),
    configHomePath,
    configHomeSettled: partial.configHomeSettled ?? (() => true),
    followConfigHome: partial.followConfigHome ?? (() => () => { }),
    adoptConfigDirectory:
      partial.adoptConfigDirectory ??
      ((_value: string | undefined, _onError: (error: unknown) => void) => {
        // [还原省略] kwe 的全局 config home 改写由宿主模块统一实现
      }),
    parseConfigDirectory: partial.parseConfigDirectory ?? ((value: unknown) => {
      if (typeof value !== "string" || !path.isAbsolute(value)) return;
      if (process.platform === "win32" && !/^([A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/]+[^\\/])/.test(value)) return;
      return path.resolve(value);
    }),
    sessionListFolderKey: partial.sessionListFolderKey ?? (() => configHomePath()),
    customProjectsDirectory: partial.customProjectsDirectory ?? (() => undefined),
    listSdkSessions: partial.listSdkSessions ?? ((options) => {
      // 原始 pWe/YKe @109189（sessionListPipeline.listSessions）：SDK 会话列表
      return listSessions(options, undefined, configHomePath()) as unknown as Promise<
        Awaited<ReturnType<CliBridgeDeps["listSdkSessions"]>>
      >;
    }),
    readSessionTitleOnDisk: partial.readSessionTitleOnDisk ?? (async (sessionId, options) => {
      // 原始 fWe/ZKe @109187（sessionListPipeline.readSessionRow）：磁盘上的会话标题
      const row = await readSessionRow(sessionId, options, undefined, configHomePath());
      return row === undefined ? undefined : { summary: row.summary };
    }),
    makeHostReader:
      partial.makeHostReader ??
      ((options: { subagentId?: string; projectsDir?: string }) => {
        // 原始 dWe/UTe/JKe @109179/@54537/@110786：宿主帧读取器（无 sessionStore 注入的文件系统路）
        const projectsDirPath = options.projectsDir;
        const subagentId = options.subagentId;
        return (sessionId: string, readerOptions: { dir: string }) => {
          if (subagentId !== undefined) {
            // 原始 JKe：子代理转录（subagents 目录枚举 + .meta.json 回填 parent_tool_use_id）
            return readSubagentEntries(sessionId, subagentId, readerOptions, undefined, projectsDirPath ?? projectsDir());
          }
          // 原始 dOn/UTe：主转录（定位 → 读缓冲 → 解析 → 主链注水过滤映射）
          return readHostTranscriptEntries(sessionId, readerOptions, projectsDirPath ?? projectsDir());
        };
      }),
    remoteMessagesToTranscript: partial.remoteMessagesToTranscript ?? ((messages: unknown[]) => {
      // 原始 FTe @54573（transcriptScan.hostEntriesFromTranscript）：teleport 保存前的条目整形
      return hostEntriesFromTranscript(messages as ParsedEntry[]);
    }),
    // 原始 Iqe@121957-121970（重放帧打点；消费点 @126874 stampReplayedNarrationHints，
    // gate 由面板 surface 置 true @136047）。Pqe/Oir/Iqe 及其 model-catalog 依赖
    // （Eqe 数据表 @120796-121574、解析族 sF/vir/Sir/aF/xqe/Lye、能力表 JJ/mir/wqe/
    // Cqe/hir、签名探测 tQ/xir/lF/kqe/Oqe/Rir）已还原至 ../schema/modelCatalog。
    stampNarrationHints: partial.stampNarrationHints ?? stampNarrationHints,
    planAutoArchive: partial.planAutoArchive ?? (() => []),
    parsePanelSectionToggle: partial.parsePanelSectionToggle ?? ((toggle: unknown) => toggle),
    mergeCollapsedPanelSections: partial.mergeCollapsedPanelSections ?? ((current: unknown) => current),
    normalizeSessionListFilter: partial.normalizeSessionListFilter ?? ((filter: unknown) => filter),
    parseSessionGroups: partial.parseSessionGroups ?? ((groups: unknown) => (Array.isArray(groups) ? groups : [])),
    parseSessionSectionCollapsePatch: partial.parseSessionSectionCollapsePatch ?? (() => ({})),
    mergeSessionSectionCollapseState: partial.mergeSessionSectionCollapseState ?? ((current: unknown) => current),
    newSessionLoadId: partial.newSessionLoadId ?? ((uuid: string) => uuid),
    runGit: partial.runGit ?? (async (args, options) => {
      // 原始 Pn @53188：execFile("git", args, {cwd, env, timeout, maxBuffer 10MiB}) → {stdout, stderr, exitCode}；
      // 失败路径由 execGit 收敛为 code，不抛（windowsHide 由 execFileNoThrow 内部处理）。
      const result = await execGit("git", args, {
        cwd: options.cwd,
        env: options.env,
        timeout: options.timeout,
        maxBuffer: 10485760,
        extendEnv: false,
        preserveOutputOnError: true,
      });
      return { stdout: result.stdout, stderr: result.stderr, exitCode: result.code };
    }),
    gitEnvFor: partial.gitEnvFor ?? ((kind: "work" | "network" | "read" | "long-read") => {
      // 原始 C9/Eu/GI @58308/@24625：work=受限 env（w5）；read/long-read=安全 env（yr）；
      // network=GI(C9()) —— 凭据安全覆写叠在受限 env 上。
      if (kind === "work") return buildRestrictedGitEnv(gitBaseEnv());
      if (kind === "network") return buildCredentialSafeEnv(buildRestrictedGitEnv(gitBaseEnv()));
      return buildSafeGitEnv(gitBaseEnv());
    }),
    revealInFileManager: partial.revealInFileManager ?? ((dir: string) => {
      // 原始 a3e @114884（schema/keybindings.revealInFileManager）：OS 文件管理器打开
      return revealInFileManager(dir);
    }),
    atomicWriteFile: partial.atomicWriteFile ?? ((filePath: string, content: string) => {
      // 原始 F5 @（git/atomicWrite.atomicWriteFile）：settings.json 原子写
      return atomicWriteFile(filePath, content);
    }),
    isChatCtrlJUnbound: partial.isChatCtrlJUnbound ??
      ((filePath: string, warn: (reason: string) => void) => {
        // 原始 t3e @114817-114837（keybindings.json 读取 + ctrl+j 重绑检查；
        // 消费点 @127530 readChatKeybindingsUnbound）。树内已逐字还原为
        // schema/keybindings.ts:614 readKeybindingFile（Ger/Wer/Q5e @114838-114861）。
        return readKeybindingFile(filePath, warn);
      }),
    httpClient: partial.httpClient ?? (((url: string, config?: HttpRequestConfig) => {
      // 原始 Ws.get（axios）：teleport HTTP GET；vendor/axios 镜像（wiring.ts:427 同款装配）
      return axiosInstance.get(url, config as never);
    }) as CliBridgeDeps["httpClient"]),
    apiBaseUrl: partial.apiBaseUrl ?? (() => "https://api.anthropic.com"),
    normalizeGitOrigin: partial.normalizeGitOrigin ?? ((url: string) => {
      // 原始 cF @33207（git/repoSlug.parseRepoSlug）：git URL → "owner/name"
      return parseRepoSlug(url);
    }),
    redactGitStderr: partial.redactGitStderr,
    sessionPathHelpers: partial.sessionPathHelpers ?? ({
      workspacePathFor: async (cwd) => realpathOrSelf(cwd === undefined ? configHomePath() : cwd),
      worktreeDirsFor: async (workspace) => [workspace],
      siblingRootsFor: async () => [],
      storeDirsFor: async (projectsDirPath) => listStoreDirs(projectsDirPath),
    } as CliBridgeDeps["sessionPathHelpers"]),
    generateProactiveSuggestions:
      partial.generateProactiveSuggestions ??
      (async (input) => {
        // 原始 Q9e @119971-120002（generateAndPushProactiveSuggestions @128062-128087 直调；
        // 消费面 kor/Ror/Oor/Por 见 schema/sdkSuggestions.ts 的逐字还原）。
        // 注入装配（均为树内已还原件）：
        //   Im=Pn+Eu+Su（execGit + buildSafeGitEnv(gitBaseEnv()=MRe@58299) + 10min），
        //   Ror 的 Qn.load(e, t).fetchSessions(n)（@54972/@54858 → sessionListPipeline.listSessions，
        //     candidateProjectDirs 含 worktree 展开 → includeWorktrees: true），
        //   cWe=jZ+zZ（@109041-109045 → sdk-glue/sdkQueryFactory.launchWarmSdkQuery）。
        //   [接线注] 导出面为 F9n/uWe 链，较原 cWe 多一次 init 竞速（eWe/InitDeadlineClock，
        //   60s 缺省，与 wiring.ts:2415 spawnClaude 同款装配）：init 挂死转为可捕获错误，
        //   Q9e 的 catch 收敛为空建议，不改变成功路径。
        return generateSuggestions(
          {
            cwd: input.cwd,
            logger: input.logger as { warn(message: string): void; error(message: string): void },
            pathToClaudeCodeExecutable: input.pathToClaudeCodeExecutable,
            executableArgs: input.executableArgs,
            env: input.env,
            includeProgrammatic: input.includeProgrammatic,
          },
          {
            runGit: (args, cwd) =>
              execGit("git", args, {
                cwd,
                env: buildSafeGitEnv(gitBaseEnv()),
                timeout: 600000,
                maxBuffer: 10485760,
                extendEnv: false,
                preserveOutputOnError: true,
              }).then((result) => ({ stdout: result.stdout, exitCode: result.code })),
            fetchSessions: (cwd, includeProgrammatic) =>
              listSessions({ dir: cwd, includeWorktrees: true, includeProgrammatic }, undefined, configHomePath()) as unknown as Promise<
                Array<{ summary: string; lastModified: number }>
              >,
            createSdkQuery: (args) => {
              // cWe 为同步返回 query 的形态；launchWarmSdkQuery 是 async（F9n 的 init 竞速），
              // 装配即时启动、prompt 注入（zZ）挪到首次迭代 —— 成功路径的消息流等价。
              const warm = launchWarmSdkQuery({ options: args.options as SdkQueryOptions });
              async function* messages(): AsyncGenerator<{
                type: string;
                message?: { content?: Array<{ type: string; text?: string }> };
              }> {
                const handle = (await warm).query(args.prompt) as unknown as AsyncIterable<{
                  type: string;
                  message?: { content?: Array<{ type: string; text?: string }> };
                }>;
                yield* handle;
              }
              return messages();
            },
          },
        );
      }),
    rateLimitsToWindows: partial.rateLimitsToWindows,
    createEngineSurface:
      partial.createEngineSurface ??
      ((options) => {
        // 原始 xX @124339（controller/modsSurface.ModsSurfaceController）：Mods 引擎面板
        return new ModsSurfaceController(options as unknown as ModsSurfaceDeps);
      }),
    hookEditMatchers: partial.hookEditMatchers ?? {
      // 原始 GX/WX @115949/@115961（本文件上方逐字还原）
      editIsReplaceOfExisting,
      listingContainsEdit,
    },
  } as CliBridgeDeps;
}

/** realpath，失败回退原值 */
async function realpathOrSelf(value: string): Promise<string> {
  try {
    return await fsPromises.realpath(value);
  } catch {
    return value;
  }
}

/** 列出 store 目录（原始 uqe 里 readdir 的封装） */
async function listStoreDirs(root: string): Promise<string[]> {
  try {
    return (await fsPromises.readdir(root, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(root, entry.name));
  } catch {
    return [];
  }
}
