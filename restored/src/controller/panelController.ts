/**
 * panelController.ts —— 扩展主控制器（原始压缩类 `are`，bundle.pretty.js 139119-141037）。
 *
 * 职责：管理本窗口内全部 Claude surface（侧栏 chat / 编辑器 panel / 会话列表侧栏），
 * 包括 surface 创建与销毁、会话状态广播、未读角标、自动归档扫荡、跨 surface
 * 的 peer 同步（登录/插件/CLI 判定/用量）、丢失 tab 的检测与恢复、
 * 以及 webview HTML（CSP/nonce/data-initial-*）的生成。
 *
 * 来源行区间：
 *   139119-141037  are 类主体（字段、构造器、全部方法、getHtmlForWebview）
 *   140829-140841  panel webview onDidReceiveMessage 挂接（setupPanel 内）
 *   140481-140565  createPanel 全流程
 *   139426-139455  侧栏 webview onDidReceiveMessage（resolveWebviewView 内）
 *   138621-138660  CB（DebouncedWatcher）/ xB（watchSettingsFile）
 *   138880-138934  Qne/ere/AB/ore 及 Zet
 *   138920-139005  Xet/D0/Jet/L0/Qet/ett/ttt/ntt/rre（→ lostTabRecovery.ts）
 *   139008-139006  rtt/ott/itt/stt/att（→ lostTabRecovery.ts）
 *   139061-139118  E_r/v_r/utt/w_r/C_r/x_r/A_r/RB/T_r 常量
 *   138208-138260  pet/fet（fet 还原；pet 注入）
 *   138390-138435  _et/I0/Kne/het/get
 *   40869-40893    Py/Aae 等常量
 *   53289-53700    Y3/TAe/kAe/e6/WAe/uS/Og/iTe/sTe/i6/lTe/cTe/uTe 等 tab/会话助手
 *   59648          Kf（claude panel tab 判定）
 *   111025-111077  DQn/yU（yU 还原，DQn 注入）
 *   111290-111318  b5e（panel usage 归并）
 *   111333         Yo（nonce）
 *   120443-120458  Xu（轮询等待）
 *   132295-132465  DXe/LXe/NXe（加载失败兜底 UI）
 *   134344-134357  ah/oJe（字体配置读取）
 *   143079-143200  Q_r/eyr（activate 参考：are 的 11 个构造实参与每 surface 的
 *                  `new mn(...)` 22 参用法；are 不负责命令注册）
 *
 * 原始压缩符号 → 新命名对照表（类成员）：
 *   are                    → PanelController
 *   allComms               → allComms
 *   closedSurfaces (Qne)   → closedSurfaces（ClosedSurfaces）
 *   panelUsageRelay (ore)  → panelUsageRelay（PanelUsageRelay）
 *   configDirSettings (I0) → configDirSettings（ConfigDirSettingsTracker）
 *   watchedSettingsFiles   → watchedSettingsFiles
 *   ownLogoutInFlight      → ownLogoutInFlight
 *   webviews               → webviews（ChatSurface 集合）
 *   lastFocusedChatSurface → lastFocusedChatSurface
 *   sessionPanels          → sessionPanels
 *   panelBindingConfirmed  → panelBindingConfirmed（WeakMap）
 *   panelLastReportedSession → panelLastReportedSession（WeakMap）
 *   sessionStates          → sessionStates
 *   remoteTeleports        → remoteTeleports
 *   unreadSessionKeys      → unreadSessionKeys
 *   liveRegistry (KJ)      → liveRegistry（注入 LiveRegistryLike）
 *   liveRegistryStarted    → liveRegistryStarted
 *   liveElsewhereSessions  → liveElsewhereSessions
 *   pendingGroupByPanel    → pendingGroupByPanel
 *   pendingRestoreUnreadClear → pendingRestoreUnreadClear
 *   panelComms             → panelComms（panel → 通道）
 *   rememberedTabSessions  → rememberedTabSessions
 *   lostTabClock (rre)     → lostTabClock（LostTabClock）
 *   lostTabWatch           → lostTabWatch
 *   restartConfirmed       → restartConfirmed
 *   notingOpenTabs         → notingOpenTabs
 *   reopeningLostTabs      → reopeningLostTabs
 *   lostTabTimer           → lostTabTimer
 *   lostTabEndCheck        → lostTabEndCheck
 *   panelRevivals          → panelRevivals
 *   lostTabTries           → lostTabTries
 *   labelsFromBeforeActivation → labelsFromBeforeActivation
 *   panelFullEditor        → panelFullEditor（WeakMap）
 *   discardedReplacements  → discardedReplacements（WeakSet）
 *   listedSessions         → listedSessions
 *   lastReportedRememberedKey → lastReportedRememberedKey
 *   lastPersistedPanelSessions → lastPersistedPanelSessions
 *   activeSessionId        → activeSessionId
 *   sessionTotals (ere)    → sessionTotals（SessionTotalsMap）
 *   sessionListView        → sessionListView
 *   sidebarComms           → sidebarComms
 *   sidebarChatShows       → sidebarChatShows
 *   lastSentSidebarSessionIds → lastSentSidebarSessionIds
 *   tabRevivesInFlight     → tabRevivesInFlight
 *   claudeGroupStart       → claudeGroupStart
 *   pendingPanelUsage      → pendingPanelUsage
 *   pendingSidebarActivation → pendingSidebarActivation
 *   pendingSidebarUnreadClear → pendingSidebarUnreadClear
 *   authManager (gl)       → authManager（注入）
 *   recordedReport (une)   → recordedReport（注入工厂）
 *   storedStartupConfig(Zne) → storedStartupConfig（注入）
 *   storedLogin (Yne)      → storedLogin（注入）
 *   rereadStoredLogin      → rereadStoredLogin
 *   extensionMcpServer(Zet) → extensionMcpServer（注入工厂）
 *   atMentionStash (fet)   → atMentionStash
 *   recentlyClosedSessions → recentlyClosedSessions
 *   openAccountUsageInFlight → openAccountUsageInFlight
 *
 * 方法对照（原始 → 新名；其余同名）：
 *   resolveWebviewView/setupPanel/resolveSessionListView/createPanel/
 *   activateInSidebar/reopenLastClosedSession/watchForLostTabs/reopenLostTabs/
 *   updateSessionState/handleSessionRenamed/setSessionUnread/armAutoArchive/
 *   tickAutoArchive/logout/notifyLogout/notifyLogin/reloadPluginsInPeers/
 *   applyRemoteControlAtStartupToPeers/applyChromeEnabledByDefaultToPeers/
 *   relayCliVerdictToPeers/lendStartupSeedFromPeers/openPluginsDialogInChat/
 *   openAccountUsageInChat/notifyToggleDictation/getHtmlForWebview/
 *   notifyFontConfigurationChange —— 同名保留
 *   dtt/OB         → summarizeTabGroup（dtt 未被 are 使用，省略）
 *   lre            → defaultFullEditorColumn
 *   XD             → toStrictBoolean
 *   pS             → lockEditorGroupsIfConfigured
 *   Kf             → isClaudePanelTab
 *   Y3/TAe/kAe     → planAtMentionDelivery / pickChatSurfaceIndex / createMemoizedSurfacePicker
 *   fet            → createAtMentionStash
 *   _et            → broadcastSessionRenamed（私有方法）
 *   yU             → logIncomingWebviewMessage（私有方法；DQn 摘要器注入）
 *   ah/oJe         → readFontConfiguration / normalizeFontSize
 *   u_r/wet        → autoArchiveNoticeText / showAutoArchiveNotice
 *   Yo             → createNonce
 *   N0             → escapeHtml
 *   NXe/LXe/DXe    → renderPanelLoadFailureMarkup / PANEL_LOAD_FAILURE_CSS / PANEL_SCRIPT_ID
 *   Og/AB          → resolveRealPath / firstWorkspaceDir
 *   CB/xB          → DebouncedWatcher / watchSettingsFile
 *   get/Kne/het    → watchConfigurationKeys / watchConfigurationValueForTracker / watchConfigurationValueForRefreshLater
 *   Qne/d_r        → ClosedSurfaces / forgetLaterUnref
 *   ere            → SessionTotalsMap
 *   ore/b5e        → PanelUsageRelay / mergePanelUsageWindows
 *   wr/Xu          → delay / pollUntilReleased
 *   iTe/lTe/i6/sTe/aTe/cTe/uTe/mWt/hWt/o6/Hx/ZAE(ZAe)/YAe/n6/XAe/pWt/rTe/r6/tTe/JAe/QAe/eTe
 *                  → 见各自定义处注释
 *   met/Gne/Qgr/Wne → readClaudeSettingsFile / stripBom / readClaudeConfigDirFromText / extractClaudeConfigDir
 *   We/ge          → isMissingFileError / errorCodeOf
 *   e6             → DEFAULT_LIST_FILTER
 *   E_r/v_r/utt/w_r/C_r/x_r/A_r/RB/T_r/Py/cL → 文件内同名常量
 *
 * 归属说明：findFiles(137550) 是 mn（extends Dm，136023 起）的方法，归
 * controller/channel.ts 代理，本文件不还原。mn 实例一律通过
 * deps.channelFactory（22 参构造，与原 `new mn(...)` 实参一一对应）注入创建。
 *
 * 依赖注入（原 are 内部构造、但实现未在本区间读取的子系统，全部走注入）：
 *   gl（authManager）、Yne（storedLogin）、Zne（storedStartupConfig）、
 *   KJ（liveRegistry，经 createLiveRegistry 回填宿主回调）、Zet（extensionMcpServer，
 *   经 createExtensionMcpServer）、une（recordedReport，经 createRecordedReport）、
 *   zv（账号监视器，经 createAccountWatcher）、mn（channelFactory）、
 *   Nn/jo/Bt/Rwe/cD/Pwe/Jne/Eet/Mwe/mD/lD/Nf/pet/DQn。
 */

import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { DocumentClosedEvent, REMOTE_SESSION_PREFIX, TempFileProvider } from "../types";
import {
  DEFAULT_TAB_TITLE,
  LostTabClock,
  LostTabTries,
  RestartKind,
  anyLostTabMayRemain,
  ClaudeTabRef,
  countMatches,
  createLostTabTries,
  explicitRememberedSessionsForTitle,
  isLostTabTryExhausted,
  LOST_TAB_WAIT_MS,
  noteLostTabOutcome,
  reinsertRememberedTabSessions,
  releaseWaitTimeoutMs,
  replacementTargetForLabel,
  runLostTabRecovery,
  shouldTryLostTabReopen,
  unshownSelectedClaudeTabs,
} from "./lostTabRecovery";
import {
  AutoArchiveHoldContext,
  GroupPickItem,
  ListedSession,
  PanelHostSessionReport,
  PendingRestoreUnreadClear,
  PendingSidebarUnreadClear,
  RememberedTabSession,
  SessionGroup,
  SessionState,
  TrackedSessionState,
  addSessionsToGroup,
  activeSessionIdIfStillTracked,
  applyGroupPick,
  applyPanelHostReportToMaps,
  canStoreSessionState,
  consumePendingUnreadClear,
  decideSidebarReport,
  forgetRestoreDeclinedSession,
  forgetStatesAuthoredBy,
  groupQuickPickItems,
  isPlainSessionKey,
  isValidSessionKeyInput,
  MAX_UNREAD_SESSION_KEYS,
  parseSessionGroups,
  pruneTeleportsPointingAt,
  reassignStateAuthors,
  rebindPanelSession,
  removeSessionIdsFromGroups,
  reportableSessionKey,
  resolveGroupTarget,
  sessionIsKeptForAutoArchive,
  sidebarChatSessionIdsFrom,
  sidebarHoldsSessionCheck,
  sidebarTeleportChanged,
  truncateTitle,
  withRemotePrefix,
} from "./sessionUiState";

// ---------------------------------------------------------------------------
// 常量（原始符号见行尾标注）
// ---------------------------------------------------------------------------

/** 最近关闭会话栈上限（原始符号: E_r） */
const RECENTLY_CLOSED_SESSIONS_CAP = 10; // 原始符号: E_r
/** 挂起侧栏激活的最大存活时间（原始符号: v_r） */
const PENDING_SIDEBAR_ACTIVATION_MAX_AGE_MS = 15000; // 原始符号: v_r
/** 用户 settings.json 监视去抖（原始符号: utt） */
const SETTINGS_FILE_WATCH_DEBOUNCE_MS = 200; // 原始符号: utt
/** claude 配置文件监视去抖（原始符号: w_r） */
const CLAUDE_FILE_WATCH_DEBOUNCE_MS = 500; // 原始符号: w_r
/** 自动归档扫荡周期（原始符号: C_r） */
const AUTO_ARCHIVE_SWEEP_INTERVAL_MS = 3600000; // 原始符号: C_r
/** 等待 chat surface 出现的默认超时（原始符号: x_r） */
const WAIT_CHAT_SURFACES_MS = 10000; // 原始符号: x_r
/** 激活既有 tab 后再等 chat surface 的超时（原始符号: A_r） */
const WAIT_CHAT_SURFACES_AFTER_REVEAL_MS = 3000; // 原始符号: A_r
/** @-mention 暂存 TTL（原始符号: Py） */
const AT_MENTION_STASH_TTL_MS = 15000; // 原始符号: Py
/** 会话已在别处打开时的提示文案（原始符号: RB） */
const ALREADY_OPEN_MESSAGE = "Session is already open. Your prompt was not applied — enter it manually."; // 原始符号: RB
/** 聚焦第 N 个编辑器组（bringTabToFront 用；原始符号: T_r） */
const FOCUS_EDITOR_GROUP_COMMANDS = [
  "workbench.action.focusFirstEditorGroup",
  "workbench.action.focusSecondEditorGroup",
  "workbench.action.focusThirdEditorGroup",
  "workbench.action.focusFourthEditorGroup",
  "workbench.action.focusFifthEditorGroup",
  "workbench.action.focusSixthEditorGroup",
  "workbench.action.focusSeventhEditorGroup",
  "workbench.action.focusEighthEditorGroup",
]; // 原始符号: T_r
/** 用户 settings.json 读取体积上限（原始符号: Jgr） */
const SETTINGS_FILE_MAX_BYTES = 2097152; // 原始符号: Jgr
/** webview 脚本 <script id>（原始符号: DXe） */
const PANEL_SCRIPT_ID = "claude-panel-script"; // 原始符号: DXe
/** 等待会话释放的默认轮询参数（原始符号: $_/qor） */
const RELEASE_POLL_DEFAULT_TIMEOUT_MS = 10000; // 原始符号: $_
const RELEASE_POLL_DEFAULT_INTERVAL_MS = 250; // 原始符号: qor

/** 会话列表过滤器默认值（原始符号: e6） */
const DEFAULT_LIST_FILTER: ListFilter = { activeOnly: false, statuses: [], tabStates: [] }; // 原始符号: e6

/** 折叠面板 section（原始符号: aWt） */
export type CollapsedPanelSection = "usage" | "sessions";
/** 会话列表过滤器（原始符号: uWt schema 形状） */
export interface ListFilter {
  activeOnly: boolean;
  statuses: string[];
  tabStates: string[];
}

/** panel/用量窗口数据（原始符号: b5e 处理的形状） */
export interface PanelUsageWindow {
  resetsAt?: number | undefined;
}
export type PanelUsageWindows = { [key: string]: PanelUsageWindow | null | undefined };

/** 字体配置（原始符号: ah 返回值形状） */
export interface FontConfiguration {
  editorFontFamily: string;
  editorFontSize: number;
  editorFontWeight: string;
  chatFontSize: number;
  chatFontFamily: string;
}

/** CLI 判定上报的最小形状（原始调用只读 apiProvider） */
export interface CliVerdictLike {
  apiProvider?: unknown;
}

/** peer 间转借的启动种子（lendStartupSeed） */
export interface StartupSeedLike {
  cwd: string;
  remoteControlStartup?: unknown;
}

/** 别的窗口正在运行的会话（liveRegistry onChange 载荷元素） */
export interface LiveElsewhereSession {
  sessionId: string;
}

export interface ReloadPluginsResult {
  reloaded: number;
  failed: number;
  failedChannelIds: string[];
  errorCount: number;
}

// ---------------------------------------------------------------------------
// 注入依赖契约
// ---------------------------------------------------------------------------

/** 账号/鉴权管理器（原始符号: gl；are 只读 getAuthStatus） */
export interface AuthManagerLike {
  getAuthStatus(): unknown;
}

/** 记录「本工作区上次跑在哪个 provider 上」（原始符号: une） */
export interface RecordedReportLike {
  noteReport(verdict: CliVerdictLike): void;
  noteProbeUnanswered(): void;
}

/** 存储的登录标签（原始符号: Yne；begin 返回一个提交函数） */
export interface StoredLoginLike {
  begin(): (label: unknown) => void;
  reset(): void;
}

/** 下一窗口用的模型/命令列表缓存（原始符号: Zne；are 仅透传给通道） */
export interface StoredStartupConfigLike {
  readonly kind: "storedStartupConfig"; // 原始键名 qne
}

/** 扩展内置 MCP server 句柄（原始符号: Zet 返回形状） */
export interface ExtensionMcpServerLike {
  createServerConfig(): unknown;
  debuggerController: unknown;
  jupyterController: unknown;
}

/** liveRegistry 宿主回调（原始符号: KJ 的构造依赖，由 are 回填） */
export interface LiveRegistryHost {
  configHome: string;
  ownProcesses: () => unknown[];
  onChange: (sessions: LiveElsewhereSession[]) => void;
  log: (message: string) => void;
  debounceMs: number;
}

/** 活跃 CLI 进程注册表（原始符号: KJ；实现未在本区间，走注入） */
export interface LiveRegistryLike {
  dispose(): void;
  setConfigHome(configHome: string): void;
  addProjectDirs(dirs: string[]): void;
  start(): void;
  readonly hasScanned: boolean;
  readonly directory: string;
  heldByAnotherProcess(sessionId: string): Promise<boolean>;
  heldOrServedElsewhere(sessionId: string, remoteControlHostId: string): Promise<boolean>;
  notifyChanged(): void;
  recompute(): void;
}

/** 账号变更监视器宿主回调（原始符号: zv 的构造依赖） */
export interface AccountWatcherHost {
  readStored: () => Promise<unknown>;
  knownEmail: () => string | undefined;
  ownChangeInFlight: () => boolean;
  probeInFlight: () => boolean;
  refresh: (change: "signed_out" | "signed_in") => void;
}
export interface AccountWatcherLike {
  sync(): Promise<unknown>;
  dispose(): void;
}

/** 文件监视目标（原始符号: Mwe/mD 输出、xB 输入的形状） */
export interface SettingsWatchTarget {
  folder: string;
  fileName: string;
}

/** 进程环境（原始符号: jo 返回形状的子集） */
export type ProcessEnvLike = { CLAUDE_CONFIG_DIR?: string } & Record<string, string | undefined>;

/**
 * 宿主设置（原始符号: I6 ExtensionState 的 are 用子集）。
 * 带问号者为原 bundle 中的可选调用（`?.`）。
 */
export interface HostSettingsLike {
  getUnreadSessionKeys?(): string[] | undefined;
  setUnreadSessionKeys?(keys: string[]): Promise<void>;
  getPanelTabSessions?(): RememberedTabSession[];
  setPanelTabSessions?(sessions: RememberedTabSession[]): Promise<void>;
  getArchivedSessionIds(): string[];
  getSessionGroups(): SessionGroup[];
  setSessionGroups(groups: SessionGroup[]): Promise<void>;
  getAutoArchiveNoticeShown?(): boolean | undefined;
  setAutoArchiveNoticeShown?(): Promise<void>;
  getAutoArchiveInactiveDays?(): number | undefined;
  getCollapsedPanelSections(): CollapsedPanelSection[];
  getSessionListFilter(): ListFilter;
}

/** accept/reject diff 命令事件（原始符号: ROe 返回的事件） */
export type AcceptOrRejectDiffsLike = vscode.Event<{ accepted: boolean; activeTab: vscode.Tab | undefined }>;

/** 通道上报的会话状态回调选项（原 mn 构造第 20 参回调的第四参形状） */
export interface SessionStateReportOptions {
  isPanelInitial?: boolean;
  panelNoLongerHosts?: boolean;
  isFarewell?: boolean;
  idConfirmed?: boolean;
}
export type SessionStateReportHandler = (
  sessionId: string,
  state: SessionState,
  title: string | undefined,
  options: SessionStateReportOptions,
) => void;

/**
 * 一个 webview 通道实例的契约（原始符号: mn，extends Dm）。
 * 实现归 controller/channel.ts 代理；这里只列出 are 实际读写的成员。
 * 可赋值成员即原 mn 上被 are 回调挂接的可写属性。
 */
export interface ChannelLike {
  // ---- 生命周期 / 消息入口 ----
  shutdown(): Promise<void>;
  fromClient(message: unknown): void;

  // ---- 静态属性（panelComms 键侧元数据） ----
  title: string;
  viewColumn?: vscode.ViewColumn;
  visible: boolean;

  // ---- are 主动调用 ----
  sendAtMention(text: string, at: number): void;
  notifyFocusLastMessage(): void;
  notifyCreateNewConversation(): void;
  notifyToggleDictation(): void;
  notifyFontConfigurationChange(fonts: FontConfiguration): void;
  notifyVisibilityChange(visible: boolean): void;
  notifyActivateSession(sessionId: string | undefined, initialPrompt: string | undefined): void;
  notifyOpenAccountUsageDialog(at: number): void;
  notifyOpenPluginsDialog(plugin: string | undefined, marketplace: string | undefined): void;
  requestInputFocus(at: number): void;
  sendSessionStates(
    infos: { sessionId: string; state: SessionState; title?: string }[],
    activeSessionId: string | undefined,
    panelSessionIds: string[],
    unreadSessionKeys: string[],
    liveElsewhereSessions: LiveElsewhereSession[],
    sidebarChatSessionIds: string[] | undefined,
  ): void;
  sendSessionArchiveChanged(sessionId: string, archived: boolean): void;
  sendSessionGroupsChanged(): void;
  sendPanelUsageUpdate(usage: PanelUsageWindows): void;
  sendActiveSessionTotals(totals: unknown): void;
  reportSessionUsage(eventName: string, eventData: unknown, sessionKey: string | undefined): void;
  refreshTabIcon(): void;
  refreshSessionTotals(sessionId: string): void;
  invalidateConfigCache(): void;
  pushStateUpdate(): void;
  takeUpTelemetrySetting(): void;
  syncChatKeybindingsFromDisk(): void;
  syncRemoteControlAtStartupFromDisk(): Promise<void>;
  applyRemoteControlAtStartupFromPeer(enabled: boolean): Promise<void>;
  applyChromeEnabledByDefaultFromPeer(enabled: boolean): Promise<void>;
  noteCliVerdictFromPeer(verdict: CliVerdictLike): void;
  reloadPluginsInChannels(): Promise<ReloadPluginsResult>;
  restartSessionsWhenIdle(): void;
  sweepInactiveSessions(): Promise<unknown>;
  unarchiveSessions(sessionIds: string[]): Promise<string[]>;
  sayKeptEngineHooksWord(): void;
  forgetClosedProcess(pid: number): void;
  sessionMayStillRun(sessionId: string): Promise<boolean>;
  forgetReportedSession(sessionId: string): void;
  sessionTitleOnDisk(sessionId: string): Promise<string | undefined>;
  renameSession(sessionId: string, title: string, skipTranscriptCheck: boolean): Promise<{ skipped?: boolean }>;
  renameSessionOnCli(sessionId: string, title: string): void;
  sendSessionRenamed(sessionId: string, title: string): void;
  teleportOriginOf(sessionId: string): Promise<string | undefined>;
  hasChannelOnSession(sessionId: string): boolean;
  sessionIdsWithChannels(): string[];
  cliReportedAccountEmail(): string | undefined;
  isLoginInFlight(): boolean;
  isAuthProbeInFlight(): boolean;
  getClaudeProcesses(): unknown[];
  lendStartupSeed(): StartupSeedLike | undefined;
  logout(): Promise<unknown>;

  // ---- are 挂接的回调属性 ----
  onSetSessionUnread?: (sessionKey: string, unread: boolean) => void;
  onSessionRenamed?: (sessionId: string, title: unknown, suppressCliEcho: boolean) => void;
  onSessionsListed?: (sessions: ListedSession[]) => void;
  onSessionListRowOpened?: (sessionId: string, eventData: unknown) => void;
  onClientInit?: () => void;
  onRateLimitWindows?: (usage: PanelUsageWindows) => void;
  onSessionTotals?: (sessionId: string, totals: unknown) => void;
  claimInitialUsageRead?: () => boolean;
  onOpenAccountUsage?: () => void;
  onReloadPluginsInPeers?: () => void;
  onSessionArchived?: (sessionId: string) => void;
  onSessionUnarchived?: (sessionId: string) => void;
  onRemoteControlAtStartupChanged?: (enabled: boolean) => void;
  onChromeEnabledByDefaultChanged?: (enabled: boolean) => void;
  onCliVerdict?: (verdict: CliVerdictLike) => void;
  onRecordedReportRetired?: () => void;
  peerStartupSeed?: (cwd: string) => StartupSeedLike | undefined;
  storedStartupConfig?: StoredStartupConfigLike;
  onPanelHostSessionChanged?: (report: PanelHostSessionReport) => void;
  onChannelSessionsChanged?: () => void;
  onWebviewFocused?: () => void;
  isSessionUnread?: (sessionKey: string) => boolean;
  isBindingConfirmed?: (sessionKey: string) => boolean;
  sessionHoldForSweep?: () => (session: { id: string; teleportedFromSessionId?: string }) => boolean;
  onSessionsAutoArchived?: (sessionIds: string[]) => void;
  onClaudeProcessIdKnown?: () => void;
  onEngineHooksWordKept?: () => void;
  onOwnProcessSpawned?: (pid: number) => void;
  sessionHeldElsewhere?: (sessionId: string) => Promise<boolean>;
  closedSurfaceMayHold?: (sessionId: string) => Promise<boolean>;
  remoteControlHostHeldElsewhere?: (sessionId: string, remoteControlHostId: string) => Promise<boolean>;
}

/**
 * 通道工厂 —— 与原 `new mn(...)` 的 22 个实参一一对应
 * （参考 resolveWebviewView@139335 / setupPanel@140660 / resolveSessionListView@140863）。
 */
export type ChatChannelFactory = new (
  context: vscode.ExtensionContext,
  workspaceDir: string,
  settings: HostSettingsLike,
  webview: vscode.Webview,
  output: vscode.LogOutputChannel,
  extensionMcpServer: ExtensionMcpServerLike,
  selectionChangedEvents: vscode.Event<unknown>,
  documentClosedEvents: vscode.Event<DocumentClosedEvent>,
  leftTempFileProvider: TempFileProvider,
  rightTempFileProvider: TempFileProvider,
  readOnlyTempFileProvider: TempFileProvider,
  acceptOrRejectDiffs: AcceptOrRejectDiffsLike,
  getSelection: () => unknown,
  isVisible: () => boolean,
  reveal: () => void,
  panel: vscode.WebviewPanel | undefined,
  reseedPanelUsage: () => Promise<void>,
  siblingSurfaceHoldsSession: (sessionId: string) => boolean,
  fullEditor: boolean,
  onSessionStateReport: SessionStateReportHandler | undefined,
  onLogin: (origin: ChannelLike) => void,
  onOrganizationSignIn: (origin: ChannelLike) => void,
) => ChannelLike;

/** 一个 webview surface 的 are 视角描述（原始: resolveWebviewView 内的对象字面量形状） */
export interface ChatSurface {
  isVisible(): boolean;
  isChatSurface: boolean;
  reveal(): void;
  comms: ChannelLike;
}

/**
 * are 未在本区间读取实现、全部改为注入的依赖集合。
 * 每项标注原始符号与原始构造/调用点。
 */
export interface PanelControllerDeps {
  /** 原始: gl —— `new gl(Vl(output), jo(), Bt("disableLoginPrompt"), C0(context))` */
  authManager: AuthManagerLike;
  /** 原始: une —— `new une(context, authManager, onError)` */
  createRecordedReport: (authManager: AuthManagerLike, onError: (error: unknown) => void) => RecordedReportLike;
  /** 原始: Yne —— `new Yne((p) => mJe(p, Zd(jo()) || C0(context), vscode.env.machineId), () => this.rereadStoredLogin?.())` */
  storedLogin: StoredLoginLike;
  /** 原始: Zne —— `new Zne(context.workspaceState, storedLogin, onError)` */
  storedStartupConfig: StoredStartupConfigLike;
  /** 原始: Zet —— `Zet(context, output)` */
  createExtensionMcpServer: (context: vscode.ExtensionContext, output: vscode.LogOutputChannel) => ExtensionMcpServerLike;
  /** 原始: KJ —— 构造依赖由 are 回填（configHome/ownProcesses/onChange/log/debounceMs: 0） */
  createLiveRegistry: (host: LiveRegistryHost) => LiveRegistryLike;
  /** 原始: mn —— 每个 surface 一个实例（22 参构造，见 ChatChannelFactory） */
  channelFactory: ChatChannelFactory;
  /** 原始: Nn —— CLAUDE_CONFIG_DIR（配置主目录） */
  getConfigHome: () => string;
  /** 原始: lD/Twe.subscribe —— 配置主目录迁移事件，返回取消订阅函数 */
  onConfigHomeMoved: (listener: () => void) => () => void;
  /** 原始: Mwe —— 用户 settings.json 的监视目标列表 */
  listUserSettingsWatchTargets: () => SettingsWatchTarget[];
  /** 原始: mD —— 单个文件（含 symlink 目标）的监视目标列表 */
  listWatchTargetsForFile: (filePath: string) => SettingsWatchTarget[];
  /** 原始: jo —— 进程环境读取 */
  getProcessEnv: () => ProcessEnvLike;
  /** 原始: Bt —— 读取 claudeCode.* 原始配置值（调用点传 "claudeProcessWrapper"/"lockEditorGroups"） */
  readRawSetting: (key: string) => unknown;
  /** 原始: Rwe —— CLAUDE_CONFIG_DIR 是否正被其他来源使用 */
  isConfigDirInUse: (configDir: string | null | undefined, otherDirs: (string | null | undefined)[]) => boolean;
  /** 原始: cD(jo()) —— 全局 claude 配置文件路径（含 oauth 变体后缀） */
  resolveGlobalClaudeFile: () => string;
  /** 原始: Pwe(jo()) —— claudeCode.environmentVariables 设置的当前值 */
  readEnvironmentVariablesValue: () => unknown;
  /** 原始: Jne —— 读取 claude 配置文件中的账号与 CLAUDE_CONFIG_DIR */
  readAccountFromClaudeFile: (filePath: string) => Promise<{ account: unknown; configDir: string | undefined }>;
  /** 原始: Eet —— 读取 claude 配置文件中的登录标签 */
  readStoredLoginLabel: (filePath: string) => Promise<unknown>;
  /** 原始: zv —— 账号变更监视器 */
  createAccountWatcher: (host: AccountWatcherHost) => AccountWatcherLike;
  /** 原始: Nf —— 判定 apiProvider 是否为第三方 */
  isThirdPartyApiProvider: (apiProvider: unknown) => boolean;
  /** 原始: pet —— 校验插件安装链接（vae/wae），返回错误文案或 undefined */
  validatePluginInstallLink: (plugin: string | undefined, marketplace: string | undefined) => string | undefined;
  /** 原始: DQn —— webview 消息脱敏摘要（日志用） */
  summarizeWebviewMessage: (message: unknown) => string;
}

// ---------------------------------------------------------------------------
// 小型还原类/函数（CB、I0、Qne、ere、ore、fet 等）
// ---------------------------------------------------------------------------

function forgetLaterUnref(fn: () => void, ms: number): void {
  // 原始符号: d_r
  setTimeout(fn, ms).unref?.();
}

/** 已关闭 surface 的短期记忆（30 秒），用于进程归属/会话占用判定（原始符号: Qne） */
interface ClosedSurfaceLike {
  forgetClosedProcess(pid: number): void;
  sessionMayStillRun(sessionId: string): Promise<boolean>;
}
class ClosedSurfaces {
  // 原始符号: Qne
  private readonly forgetLater: (fn: () => void, ms: number) => void;
  private readonly surfaces = new Set<ClosedSurfaceLike>();
  constructor(forgetLater: (fn: () => void, ms: number) => void = forgetLaterUnref) {
    this.forgetLater = forgetLater;
  }
  add(surface: ClosedSurfaceLike): void {
    this.surfaces.add(surface);
    this.forgetLater(() => {
      this.surfaces.delete(surface);
    }, 30000);
  }
  forgetProcess(pid: number): void {
    for (const surface of this.surfaces) surface.forgetClosedProcess(pid);
  }
  async holdSession(sessionId: string): Promise<boolean> {
    for (const surface of this.surfaces) if (await surface.sessionMayStillRun(sessionId)) return true;
    return false;
  }
}

/** 活跃会话的用量缓存（原始符号: ere，#私有 Map） */
class SessionTotalsMap {
  // 原始符号: ere
  #totals = new Map<string, unknown>();
  keep(sessionId: string, totals: unknown): boolean {
    if (totals === null) return this.#totals.delete(sessionId);
    this.#totals.set(sessionId, totals);
    return true;
  }
  forget(sessionId: string): void {
    this.#totals.delete(sessionId);
  }
  clear(): boolean {
    const had = this.#totals.size > 0;
    this.#totals.clear();
    return had;
  }
  activeFor(sessionId: string | undefined): unknown {
    return sessionId === void 0 ? null : (this.#totals.get(sessionId) ?? null);
  }
}

/** panel 用量窗口归并（原始符号: b5e） */
function mergePanelUsageWindows(
  current: PanelUsageWindows | null,
  incoming: PanelUsageWindows | null | undefined,
): PanelUsageWindows | null {
  // 原始符号: b5e
  if (!incoming) return current;
  const merged = { ...current } as PanelUsageWindows;
  let changed = false;
  for (const key of ["five_hour", "seven_day", "seven_day_overage_included"]) {
    const value = incoming[key];
    if (value === null) {
      if (merged[key] !== void 0) {
        delete merged[key];
        changed = true;
      }
      continue;
    }
    if (!value || (value.resetsAt === void 0 && merged[key]?.resetsAt !== void 0)) continue;
    merged[key] = value;
    changed = true;
  }
  if (!changed) return current;
  return Object.keys(merged).length === 0 ? null : merged;
}

/** 跨 surface 的用量中继：合并广播 + 首读仲裁（原始符号: ore） */
class PanelUsageRelay {
  // 原始符号: ore
  private merged: PanelUsageWindows | null = null;
  private signedOut = false;
  private initialReadTaken = false;
  broadcast(comms: Iterable<ChannelLike>, usage: PanelUsageWindows): void {
    if (!this.signedOut) this.merged = mergePanelUsageWindows(this.merged, usage);
    for (const target of comms) target.sendPanelUsageUpdate(usage);
  }
  seed(comms: ChannelLike): void {
    if (this.merged !== null) comms.sendPanelUsageUpdate(this.merged);
  }
  claimInitialRead(): boolean {
    if (this.merged !== null || this.signedOut || this.initialReadTaken) return false;
    this.initialReadTaken = true;
    return true;
  }
  onLogout(): void {
    this.merged = null;
    this.signedOut = true;
    this.initialReadTaken = false;
  }
  onLogin(): void {
    this.merged = null;
    this.signedOut = false;
    this.initialReadTaken = true;
  }
  onAccountChangedOutside(): void {
    this.merged = null;
    this.signedOut = false;
    this.initialReadTaken = false;
  }
  onThirdPartyProvider(): void {
    this.merged = null;
  }
}

/** @-mention 暂存（原始符号: fet；TTL 15s，set("") 忽略） */
interface AtMentionStashEntry {
  text: string;
  at: number;
}
interface AtMentionStash {
  set(text: string): void;
  take(): AtMentionStashEntry | undefined;
}
function createAtMentionStash(ttlMs: number = AT_MENTION_STASH_TTL_MS): AtMentionStash {
  // 原始符号: fet
  let entry: AtMentionStashEntry | undefined;
  return {
    set(text: string): void {
      if (text === "") return;
      entry = { text, at: Date.now() };
    },
    take(): AtMentionStashEntry | undefined {
      const current = entry;
      entry = void 0;
      if (current === void 0 || Date.now() - current.at > ttlMs) return;
      return current;
    },
  };
}

/** 文件监视事件去抖器（原始符号: CB） */
interface WatcherEventKinds {
  create?: boolean;
  change?: boolean;
  delete?: boolean;
}
interface DebouncedWatcherOptions {
  base: vscode.Uri;
  pattern: string;
  debounceMs: number;
  events?: WatcherEventKinds;
  onEvent: (events: { uri: vscode.Uri; kind: "create" | "change" | "delete" }[]) => void;
  onError: (error: unknown) => void;
}
class DebouncedWatcher {
  // 原始符号: CB
  private readonly options: DebouncedWatcherOptions;
  private readonly pending = new Map<string, { uri: vscode.Uri; kind: "create" | "change" | "delete" }>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly subscriptions: { dispose(): void }[];
  constructor(vscodeApi: typeof vscode, options: DebouncedWatcherOptions) {
    this.options = options;
    const { create = true, change = true, delete: del = false } = options.events ?? {};
    const watcher = vscodeApi.workspace.createFileSystemWatcher(
      new vscodeApi.RelativePattern(options.base, options.pattern),
      !create,
      !change,
      !del,
    );
    this.subscriptions = [
      watcher,
      watcher.onDidCreate((uri) => this.record(uri, "create")),
      watcher.onDidChange((uri) => this.record(uri, "change")),
      watcher.onDidDelete((uri) => this.record(uri, "delete")),
    ];
  }
  private record(uri: vscode.Uri, kind: "create" | "change" | "delete"): void {
    this.pending.set(uri.toString(), { uri, kind });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.options.debounceMs);
  }
  private flush(): void {
    this.timer = void 0;
    const events = [...this.pending.values()];
    this.pending.clear();
    Promise.resolve()
      .then(() => this.options.onEvent(events))
      .catch((error) => this.options.onError(error));
  }
  dispose(): void {
    clearTimeout(this.timer);
    this.pending.clear();
    for (const subscription of this.subscriptions) subscription.dispose();
  }
}

/** 单文件监视（通配名退化成 "*" 再按 basename 过滤）（原始符号: xB） */
function watchSettingsFile(
  vscodeApi: typeof vscode,
  options: SettingsWatchTarget & {
    debounceMs: number;
    events: WatcherEventKinds;
    onChange: () => void;
    onError: (error: unknown) => void;
  },
): DebouncedWatcher {
  // 原始符号: xB
  const { folder, fileName } = options;
  const literalName = !/[*?[\]{}]/.test(fileName);
  return new DebouncedWatcher(vscodeApi, {
    base: vscodeApi.Uri.file(folder),
    pattern: literalName ? fileName : "*",
    debounceMs: options.debounceMs,
    events: options.events,
    onEvent: (events) => {
      if (literalName || events.some((event) => path.basename(event.uri.fsPath) === fileName)) return options.onChange();
    },
    onError: options.onError,
  });
}

/** Node 错误码提取（原始符号: ge 的本处语义） */
function errorCodeOf(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return void 0;
}
/** 文件不存在（原始符号: We = ge(e) === "ENOENT"） */
function isMissingFileError(error: unknown): boolean {
  // 原始符号: We
  return errorCodeOf(error) === "ENOENT";
}

function stripBom(text: string): string {
  // 原始符号: Gne
  return text.charCodeAt(0) === 65279 ? text.slice(1) : text;
}

/** 从 settings.json 文本提取 env.CLAUDE_CONFIG_DIR（原始符号: Qgr + Wne） */
function readClaudeConfigDirFromText(text: string): { setting: string | null; unusable?: boolean } {
  // 原始符号: Qgr
  const withoutBom = stripBom(text);
  if (withoutBom.trim() === "") return { setting: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(withoutBom);
  } catch {
    return { setting: null, unusable: true };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { setting: null, unusable: true };
  return { setting: extractClaudeConfigDir(parsed) };
}
function extractClaudeConfigDir(parsed: object): string | null {
  // 原始符号: Wne
  const env = (parsed as { env?: unknown }).env;
  if (typeof env !== "object" || env === null) return null;
  const configDir = (env as { CLAUDE_CONFIG_DIR?: unknown }).CLAUDE_CONFIG_DIR;
  if (configDir === void 0) return null;
  return typeof configDir === "string" ? configDir : JSON.stringify(configDir);
}

/** 读用户 settings.json，返回其中的 CLAUDE_CONFIG_DIR（原始符号: met） */
async function readClaudeSettingsFile(
  filePath: string,
  maxBytes: number = SETTINGS_FILE_MAX_BYTES,
): Promise<{ setting: string | null; unusable?: boolean } | undefined> {
  // 原始符号: met
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile() || stat.size > maxBytes) return { setting: null, unusable: true };
    return readClaudeConfigDirFromText(await fs.promises.readFile(filePath, "utf8"));
  } catch (error) {
    return isMissingFileError(error) ? { setting: null } : void 0;
  }
}

/** CLAUDE_CONFIG_DIR 追踪器（原始符号: I0） */
interface ConfigDirSettingRead {
  setting: string | null;
  unusable?: boolean;
}
interface ConfigDirSettingsTrackerDeps {
  refresh: (reason: string) => void;
  inUse?: (setting: string | null | undefined, others: (string | null | undefined)[]) => boolean;
  onError: (error: unknown) => void;
  settleMs?: number;
  unusableSettleMs?: number;
}
function settledTimerCallback(tracker: ConfigDirSettingsTracker): void {
  // 原始符号: e_r
  tracker.settled();
}
class ConfigDirSettingsTracker {
  // 原始符号: I0
  static SETTLE_MS = 1000;
  static UNUSABLE_SETTLE_MS = 15000;
  private readonly deps: ConfigDirSettingsTrackerDeps;
  private readonly sources = new Map<
    string,
    { setting: string | null | undefined; actedOn: string | null | undefined; ticket: number; reason: string; unusable: boolean }
  >();
  private readonly laterReasons = new Set<string>();
  private lastTicket = 0;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  constructor(deps: ConfigDirSettingsTrackerDeps) {
    this.deps = deps;
  }
  check(filePath: string, read: () => Promise<ConfigDirSettingRead | undefined>, reason?: string): void {
    const ticket = this.begin();
    read()
      .then((result) => {
        // 与原实现一致：read() 返回 undefined 时此处解构抛错，交由 onError 记录。
        const { setting, unusable } = result as ConfigDirSettingRead;
        this.record(filePath, ticket, setting, reason, unusable);
      })
      .catch((error) => this.deps.onError(error));
  }
  begin(): number {
    return ++this.lastTicket;
  }
  record(
    filePath: string,
    ticket: number,
    setting: string | null | undefined,
    reason: string = `CLAUDE_CONFIG_DIR changed in ${filePath}`,
    unusable = false,
  ): void {
    if (this.disposed) return;
    const source = this.sources.get(filePath);
    if (source === void 0) {
      this.sources.set(filePath, { setting, actedOn: setting, ticket, reason, unusable });
      return;
    }
    if (source.ticket > ticket || setting === void 0) return;
    source.ticket = ticket;
    source.reason = reason;
    const unusableChanged = source.unusable !== unusable;
    source.unusable = unusable;
    if (source.actedOn === void 0 && this.deps.inUse?.(setting, this.settingsOtherThan(filePath))) {
      source.setting = setting;
      source.actedOn = setting;
      return;
    }
    if (setting === source.setting) {
      if (unusableChanged && setting !== source.actedOn) this.armSettleTimer();
      return;
    }
    source.setting = setting;
    this.armSettleTimer();
  }
  refreshLater(reason: string): void {
    if (this.disposed) return;
    this.laterReasons.add(reason);
    this.armSettleTimer();
  }
  noteRefreshed(): string {
    const reasons: string[] = [];
    for (const source of this.sources.values())
      if (source.setting !== source.actedOn) {
        reasons.push(source.reason);
        source.actedOn = source.setting;
      }
    reasons.push(...this.laterReasons);
    this.laterReasons.clear();
    return reasons.join("; ");
  }
  forget(filePath: string): void {
    this.sources.delete(filePath);
  }
  settingsOtherThan(filePath: string): (string | null | undefined)[] {
    return [...this.sources].filter(([sourcePath]) => sourcePath !== filePath).map(([, source]) => source.setting);
  }
  dispose(): void {
    this.disposed = true;
    if (this.settleTimer !== void 0) {
      clearTimeout(this.settleTimer);
      this.settleTimer = void 0;
    }
  }
  private armSettleTimer(): void {
    if (this.settleTimer !== void 0) clearTimeout(this.settleTimer);
    const anyUnusablePending = [...this.sources.values()].some((source) => source.unusable && source.setting !== source.actedOn);
    this.settleTimer = setTimeout(
      settledTimerCallback,
      anyUnusablePending
        ? (this.deps.unusableSettleMs ?? ConfigDirSettingsTracker.UNUSABLE_SETTLE_MS)
        : (this.deps.settleMs ?? ConfigDirSettingsTracker.SETTLE_MS),
      this,
    );
  }
  settled(): void {
    this.settleTimer = void 0;
    if (this.disposed) return;
    const reason = this.noteRefreshed();
    if (reason === "") return;
    try {
      this.deps.refresh(reason);
    } catch (error) {
      this.deps.onError(error);
    }
  }
}

/** 配置键变化时重建处理器（原始符号: get） */
function watchConfigurationKeys<T>(
  keys: string | string[],
  read: () => T,
  apply: (value: T) => { dispose(): void },
  subscribe: (listener: (event: vscode.ConfigurationChangeEvent) => void) => vscode.Disposable,
): { dispose(): void } {
  // 原始符号: get
  let current = read();
  let applied = apply(current);
  const subscription = subscribe((event) => {
    if (!(typeof keys === "string" ? [keys] : keys).some((key) => event.affectsConfiguration(key))) return;
    const next = read();
    if (next === current) return;
    const nextApplied = apply(next);
    applied.dispose();
    applied = nextApplied;
    current = next;
  });
  return {
    dispose: () => {
      subscription.dispose();
      applied.dispose();
    },
  };
}

/** 配置值变化 → tracker.check（原始符号: Kne） */
function watchConfigurationValueForTracker(
  tracker: ConfigDirSettingsTracker,
  options: { name: string; reason: string; read: () => string | null; alsoOn?: string[] },
  subscribe: (listener: (event: vscode.ConfigurationChangeEvent) => void) => vscode.Disposable,
): vscode.Disposable {
  // 原始符号: Kne
  const recheck = () => tracker.check(options.name, async () => ({ setting: options.read() }), options.reason);
  recheck();
  return subscribe((event) => {
    if ([options.name, ...(options.alsoOn ?? [])].some((key) => event.affectsConfiguration(key))) recheck();
  });
}

/** 配置值变化 → tracker.refreshLater（原始符号: het） */
function watchConfigurationValueForRefreshLater(
  tracker: ConfigDirSettingsTracker,
  options: { name: string; reason: string; current: () => unknown },
  subscribe: (listener: (event: vscode.ConfigurationChangeEvent) => void) => vscode.Disposable,
): vscode.Disposable {
  // 原始符号: het
  let previous = options.current();
  return subscribe((event) => {
    if (!event.affectsConfiguration(options.name)) return;
    const current = options.current();
    if (current !== previous) {
      previous = current;
      tracker.refreshLater(options.reason);
    }
  });
}

function delay(ms: number): Promise<void> {
  // 原始符号: wr（are 仅使用单参形式；abort/clock 参数省略）
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** 轮询等待直到 poll 返回 false（= 已释放）或超时（原始符号: Xu） */
async function pollUntilReleased(
  poll: () => Promise<boolean> | boolean,
  options: { timeoutMs?: number; pollMs?: number } = {},
): Promise<boolean> {
  // 原始符号: Xu
  const timeoutMs = options.timeoutMs ?? RELEASE_POLL_DEFAULT_TIMEOUT_MS;
  const pollMs = options.pollMs ?? RELEASE_POLL_DEFAULT_INTERVAL_MS;
  // 单调钟:Date.now() 受 NTP 校时/手动改时影响,时钟回拨会把 deadline 推远、
  // 让等待时长被拉长回拨量(前跳则提前超时)。轮询期限只该看经过的时间。
  const startedAt = performance.now();
  while ((await poll()) !== false) {
    if (performance.now() - startedAt >= timeoutMs) return false;
    await delay(pollMs);
  }
  return true;
}

/** @-mention 投递目标规划（原始符号: Y3） */
type SurfaceDeliverPlan = { kind: "deliver"; targets: number[] } | { kind: "reveal"; target: number } | { kind: "open" };
function planAtMentionDelivery(surfaces: { isChatSurface: boolean; isVisible: boolean }[]): SurfaceDeliverPlan {
  // 原始符号: Y3
  const visibleChatSurfaces: number[] = [];
  for (const [index, surface] of surfaces.entries())
    if (surface.isChatSurface && surface.isVisible) visibleChatSurfaces.push(index);
  if (visibleChatSurfaces.length > 0) return { kind: "deliver", targets: visibleChatSurfaces };
  for (let index = surfaces.length - 1; index >= 0; index--) if (surfaces[index].isChatSurface) return { kind: "reveal", target: index };
  return { kind: "open" };
}

/** 挑一个 chat surface 的下标：活跃可见 > 第一个可见 > 最后一个 chat（原始符号: TAe） */
function pickChatSurfaceIndex(surfaces: { isChatSurface: boolean; isVisible: boolean; isActive: boolean }[]): number | undefined {
  // 原始符号: TAe
  let firstVisible: number | undefined;
  let lastChat: number | undefined;
  for (const [index, surface] of surfaces.entries()) {
    if (!surface.isChatSurface) continue;
    if (surface.isVisible) {
      if (surface.isActive) return index;
      firstVisible ??= index;
    }
    lastChat = index;
  }
  return firstVisible ?? lastChat;
}

/** pick-or-open 单飞包装（原始符号: kAe） */
function createMemoizedSurfacePicker<T>(picker: { pickExisting(): T | undefined; openAndPick(): Promise<T> }): () => Promise<T> {
  // 原始符号: kAe
  let inFlight: Promise<T> | undefined;
  return () => {
    const existing = picker.pickExisting();
    if (existing !== void 0) return Promise.resolve(existing);
    inFlight ??= picker.openAndPick().finally(() => {
      inFlight = void 0;
    });
    return inFlight;
  };
}

/** tab 是否为 Claude panel tab（原始符号: Kf） */
function isClaudePanelTab(tab: vscode.Tab): boolean {
  // 原始符号: Kf
  return tab.input instanceof vscode.TabInputWebview && tab.input.viewType.includes("claudeVSCodePanel");
}

function toStrictBoolean(value: unknown): boolean {
  // 原始符号: XD
  return value === true;
}

/** 编辑器组摘要（原始符号: OB） */
interface TabGroupSummary {
  viewColumn: vscode.ViewColumn;
  isActive: boolean;
  claudeTabCount: number;
  otherTabCount: number;
}
function summarizeTabGroup(group: vscode.TabGroup): TabGroupSummary {
  // 原始符号: OB
  const claudeTabCount = countMatches(group.tabs, isClaudePanelTab);
  return {
    viewColumn: group.viewColumn,
    isActive: group.isActive,
    claudeTabCount,
    otherTabCount: group.tabs.length - claudeTabCount,
  };
}

/** 整组都是 Claude tab（原始符号: n6） */
function onlyClaudeTabs(group: TabGroupSummary): boolean {
  // 原始符号: n6
  return group.claudeTabCount > 0 && group.otherTabCount === 0;
}
/** 挑列：活跃且满足谓词 > 第一个满足（原始符号: rTe） */
function pickViewColumn(groups: TabGroupSummary[], predicate: (group: TabGroupSummary) => boolean): vscode.ViewColumn | undefined {
  // 原始符号: rTe
  return (groups.find((group) => group.isActive && predicate(group)) ?? groups.find(predicate))?.viewColumn;
}
/** 活跃或首个「纯 Claude 组」（原始符号: XAe） */
function activeOrFirstClaudeOnlyGroup(groups: TabGroupSummary[]): vscode.ViewColumn | undefined {
  // 原始符号: XAe
  return pickViewColumn(groups, onlyClaudeTabs);
}
/** 活跃或首个「含 Claude tab 的组」（原始符号: pWt） */
function activeOrFirstClaudeGroup(groups: TabGroupSummary[]): vscode.ViewColumn | undefined {
  // 原始符号: pWt
  return activeOrFirstClaudeOnlyGroup(groups) ?? pickViewColumn(groups, (group) => group.claudeTabCount > 0);
}
/** 空（新开）组（原始符号: r6） */
function isEmptyGroup(group: TabGroupSummary): boolean {
  // 原始符号: r6
  return group.claudeTabCount === 0 && group.otherTabCount === 0;
}
/** 全编辑器模式下的默认列（原始符号: tTe） */
function pickRememberedFullEditorColumn(groups: TabGroupSummary[]): vscode.ViewColumn | undefined {
  // 原始符号: tTe
  return activeOrFirstClaudeOnlyGroup(groups) ?? groups.find((group) => group.isActive && group.claudeTabCount > 0)?.viewColumn;
}
/** lre：全编辑器重开时的默认列（原始符号: lre） */
function defaultFullEditorColumn(): vscode.ViewColumn {
  // 原始符号: lre
  return pickRememberedFullEditorColumn(vscode.window.tabGroups.all.map(summarizeTabGroup)) ?? vscode.ViewColumn.Active;
}
/** 新 panel 的首选列（原始符号: JAe） */
function chooseColumnForNewPanel(
  groups: TabGroupSummary[],
  usedColumns: vscode.ViewColumn[],
): { viewColumn: vscode.ViewColumn; startsClaudeGroup: boolean } | undefined {
  // 原始符号: JAe
  const existing = activeOrFirstClaudeGroup(groups);
  if (existing !== void 0) return { viewColumn: existing, startsClaudeGroup: false };
  const [first] = groups;
  return groups.length === 1 && first && isEmptyGroup(first)
    ? { viewColumn: first.viewColumn, startsClaudeGroup: true }
    : void 0;
}
/** 新 panel 的次选列：沿用已占用列（原始符号: QAe） */
function chooseColumnNearExisting(
  groups: TabGroupSummary[],
  usedColumns: vscode.ViewColumn[],
): { viewColumn: vscode.ViewColumn; startsClaudeGroup: boolean } | undefined {
  // 原始符号: QAe
  const used = usedColumns.find((column) => column >= 1);
  if (used === void 0) return;
  const group = groups.find((candidate) => candidate.viewColumn === used);
  return { viewColumn: used, startsClaudeGroup: group !== void 0 && isEmptyGroup(group) };
}
/** 新建 Claude 组后的列判定（原始符号: eTe） */
function startClaudeGroupColumn(
  groups: TabGroupSummary[],
): { viewColumn: vscode.ViewColumn; startsClaudeGroup: boolean } | undefined {
  // 原始符号: eTe
  const active = groups.find((group) => group.isActive);
  return active && isEmptyGroup(active) ? { viewColumn: active.viewColumn, startsClaudeGroup: true } : void 0;
}

/** tab 标题缩略：>25 字符截到 24 + "…"（原始符号: YAe） */
function shortenTabTitle(title: string | undefined): string {
  // 原始符号: YAe
  if (!title) return "Gode Code";
  return title.length > 25 ? title.substring(0, 24) + "…" : title;
}

function normalizeTitleWhitespace(value: string): string {
  // 原始符号: VAe
  return value.replace(/\s+/g, " ").trim();
}
/** 标题模糊匹配（含 "…" 截断前缀比较）（原始符号: ZAe） */
function titlesLikelyMatch(left: string, right: string): boolean {
  // 原始符号: ZAe
  const a = normalizeTitleWhitespace(left);
  const b = normalizeTitleWhitespace(right);
  if (a === "" || b === "") return false;
  if (a.endsWith("…")) {
    const prefix = a.slice(0, -1);
    return prefix !== "" && b !== prefix && b.startsWith(prefix);
  }
  return a === b;
}

/** 计数表（原始符号: o6） */
function tally<T>(values: Iterable<T>): Map<T, number> {
  // 原始符号: o6
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}
/** 消费一次计数（原始符号: Hx） */
function consumeTally<T>(counts: Map<T, number>, value: T): boolean {
  // 原始符号: Hx
  const count = counts.get(value);
  if (count === void 0) return false;
  if (count <= 1) counts.delete(value);
  else counts.set(value, count - 1);
  return true;
}

/** 记忆表中仍能在打开的 tab 里找到的条目（原始符号: iTe） */
function retainRememberedForOpenTabs(
  remembered: RememberedTabSession[],
  openTabLabels: string[],
  trackedSessionIds: Set<string>,
): RememberedTabSession[] {
  // 原始符号: iTe
  const open = new Set(openTabLabels);
  const kept: RememberedTabSession[] = [];
  const seen = new Set<string>();
  for (const entry of remembered) {
    if (trackedSessionIds.has(entry.sessionId) || seen.has(entry.sessionId)) continue;
    if (!open.has(entry.title)) continue;
    kept.push(entry);
    seen.add(entry.sessionId);
  }
  return kept;
}

/** 可上报的记忆条目 = 打开的 tab 标题 − 已打开 panel 标题（原始符号: i6） */
function selectReportableRememberedSessions(
  remembered: RememberedTabSession[],
  openTabLabels: string[],
  openPanelTitles: string[],
): RememberedTabSession[] {
  // 原始符号: i6
  const remaining = tally(openTabLabels);
  for (const title of openPanelTitles) consumeTally(remaining, title);
  return remembered.filter((entry) => consumeTally(remaining, entry.title));
}

/** 推断（inferred）条目若不再被打开 tab 支持则剔除（原始符号: lTe） */
function dropUnconfirmedInferred(
  remembered: RememberedTabSession[],
  openTabLabels: string[],
  openPanelTitles: string[],
): RememberedTabSession[] {
  // 原始符号: lTe
  const stillOpenIds = new Set(
    selectReportableRememberedSessions(remembered, openTabLabels, openPanelTitles).map((entry) => entry.sessionId),
  );
  return remembered.filter((entry) => !entry.inferred || stillOpenIds.has(entry.sessionId));
}

/** 通过列表标题推断 tab ↔ 会话绑定（原始符号: sTe） */
function inferRememberedTabSessions(
  openTabLabels: string[],
  knownTitles: string[],
  listed: { sessionId: string; titles: string[] }[],
  alreadyKnown: Set<string>,
): RememberedTabSession[] {
  // 原始符号: sTe
  const remaining = tally(openTabLabels);
  for (const title of knownTitles) consumeTally(remaining, title);
  const known = new Set(alreadyKnown);
  const inferred: RememberedTabSession[] = [];
  for (const [title, count] of remaining) {
    if (title === DEFAULT_TAB_TITLE) continue;
    const matches = listed.filter((candidate) => !known.has(candidate.sessionId) && candidate.titles.some((t) => titlesLikelyMatch(title, t)));
    if (matches.length !== count) continue;
    for (const match of matches) {
      inferred.push({ sessionId: match.sessionId, title, inferred: true });
      known.add(match.sessionId);
    }
  }
  return inferred;
}

/** 无法被 panel/记忆表解释的 Claude tab 数（原始符号: aTe） */
function countUnaccountedClaudeTabs(
  openTabLabels: string[],
  openPanelTitles: string[],
  remembered: RememberedTabSession[],
): number {
  // 原始符号: aTe
  const remaining = tally(openTabLabels);
  for (const title of openPanelTitles) consumeTally(remaining, title);
  for (const entry of remembered) consumeTally(remaining, entry.title);
  remaining.delete(DEFAULT_TAB_TITLE);
  let total = 0;
  for (const count of remaining.values()) total += count;
  return total;
}

/** 记忆条目 ↔ 打开 tab 的配对下标（原始符号: cTe） */
function findRememberedTabIndex(
  tabs: { label: string; viewColumn: vscode.ViewColumn; isActive: boolean }[],
  panels: { title: string; viewColumn: vscode.ViewColumn | undefined; visible: boolean }[],
  title: string,
): number | undefined {
  // 原始符号: cTe
  const used = new Set<number>();
  for (const panel of panels) {
    if (panel.viewColumn === void 0) continue;
    const index = tabs.findIndex(
      (tab, i) => !used.has(i) && tab.label === panel.title && tab.viewColumn === panel.viewColumn && tab.isActive === panel.visible,
    );
    if (index >= 0) used.add(index);
  }
  const target = tabs.findIndex((tab, i) => !used.has(i) && tab.label === title);
  return target >= 0 ? target : void 0;
}

/** 记忆表推断该标题是否为全编辑器（原始符号: mWt） */
function inferredFullEditorForTitle(
  title: string,
  remembered: RememberedTabSession[],
  trackedSessionIds: Set<string>,
): boolean | undefined {
  // 原始符号: mWt
  const values = new Set(
    explicitRememberedSessionsForTitle(title, remembered, trackedSessionIds).map((entry) => entry.fullEditor),
  );
  return values.size === 1 ? values.values().next().value : void 0;
}

/** 记忆表中该标题唯一对应的显式会话 id（原始符号: hWt） */
function explicitRememberedSessionIdForTitle(
  title: string,
  remembered: RememberedTabSession[],
  trackedSessionIds: Set<string>,
): string | undefined {
  // 原始符号: hWt
  if (title === DEFAULT_TAB_TITLE) return;
  const matches = explicitRememberedSessionsForTitle(title, remembered, trackedSessionIds);
  return matches.length === 1 ? matches[0].sessionId : void 0;
}

/** 反序列化 panel state → fullEditor / 待打开会话（原始符号: uTe） */
function restoredTabSetupFor(
  state: unknown,
  label: string,
  remembered: RememberedTabSession[],
  trackedSessionIds: Set<string>,
  openTabLabels: string[],
  openPanelTitles: string[],
): { fullEditor: boolean; openSession: string | undefined } {
  // 原始符号: uTe
  const serializedFullEditor =
    typeof (state as { isFullEditor?: unknown }).isFullEditor === "boolean"
      ? (state as { isFullEditor: boolean }).isFullEditor
      : void 0;
  const fullEditor = serializedFullEditor ?? toStrictBoolean(inferredFullEditorForTitle(label, remembered, trackedSessionIds));
  if (typeof (state as { sessionID?: unknown }).sessionID === "string") return { fullEditor, openSession: void 0 };
  if (serializedFullEditor !== void 0) {
    const openedFor = (state as { openedFor?: unknown }).openedFor;
    return { fullEditor, openSession: typeof openedFor === "string" && !trackedSessionIds.has(openedFor) ? openedFor : void 0 };
  }
  const extraClaudeTabs =
    countMatches(openTabLabels, (candidate) => candidate === label) - countMatches(openPanelTitles, (candidate) => candidate === label);
  return { fullEditor, openSession: extraClaudeTabs <= 1 ? explicitRememberedSessionIdForTitle(label, remembered, trackedSessionIds) : void 0 };
}

/** realpath + macOS NFC 归一（原始符号: Og） */
function resolveRealPath(filePath: string): string {
  // 原始符号: Og
  let resolved = filePath;
  try {
    resolved = fs.realpathSync(resolved);
  } catch {}
  return process.platform === "darwin" ? resolved.normalize("NFC") : resolved;
}
/** 首选工作区目录（无工作区时回 home）（原始符号: AB） */
function firstWorkspaceDir(folders: string[]): string {
  // 原始符号: AB
  return resolveRealPath(folders[0] || os.homedir());
}

/** webview nonce（原始符号: Yo；v5e = crypto） */
function createNonce(): string {
  // 原始符号: Yo
  return crypto.randomBytes(16).toString("hex");
}

/** HTML 属性转义（原始符号: N0） */
function escapeHtml(value: string): string {
  // 原始符号: N0
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** 字体配置读取（原始符号: ah） */
function readFontConfiguration(): FontConfiguration {
  // 原始符号: ah
  const editorConfig = vscode.workspace.getConfiguration("chat.editor");
  let editorFontFamily = editorConfig.get<string>("fontFamily") || "default";
  if (editorFontFamily === "default") editorFontFamily = "monospace";
  const chatConfig = vscode.workspace.getConfiguration("chat");
  let chatFontFamily = chatConfig.get<string>("fontFamily") || "default";
  if (chatFontFamily === "default") chatFontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif";
  return {
    editorFontFamily,
    editorFontSize: normalizeFontSize(editorConfig.get("fontSize"), 12),
    editorFontWeight: editorConfig.get<string>("fontWeight") || "normal",
    chatFontSize: normalizeFontSize(chatConfig.get("fontSize"), 13),
    chatFontFamily,
  };
}
function normalizeFontSize(value: unknown, fallback: number): number {
  // 原始符号: oJe
  const parsed = Number(value);
  return parsed > 0 ? parsed : fallback;
}

/** 会话列表过滤器是否非默认（原始符号: WAe） */
function isNonEmptyListFilter(filter: ListFilter): boolean {
  // 原始符号: WAe
  return filter.activeOnly || filter.statuses.length > 0 || filter.tabStates.length > 0;
}

/** 自动归档通知文案（原始符号: u_r） */
function autoArchiveNoticeText(count: number, days: number): string {
  // 原始符号: u_r
  const sessions = count === 1 ? "1 session" : `${count} sessions`;
  const inactivity =
    days === 0 ? "with no recent activity" : days === 1 ? "with no activity in the last day" : `with no activity in the last ${days} days`;
  return `Claude Code archived ${sessions} ${inactivity}. ${count === 1 ? "It is" : "They are"} still available under Archived sessions in your session history.`;
}

/** 自动归档通知宿主（原始符号: autoArchiveNoticeHost 返回的对象形状） */
interface AutoArchiveNoticeHost {
  wasShown(): boolean;
  markShown(): Promise<void>;
  days(): number;
  show(message: string, ...items: string[]): Thenable<string | undefined>;
  archivedIds(): string[];
  unarchive(sessionIds: string[]): Promise<string[]>;
  notifyUnarchived(sessionId: string): void;
  openSettings(): Promise<void>;
}

/** 首次自动归档时弹一次通知（原始符号: wet） */
async function showAutoArchiveNotice(host: AutoArchiveNoticeHost, sessionIds: string[]): Promise<void> {
  // 原始符号: wet
  if (sessionIds.length === 0 || host.wasShown()) return;
  await host.markShown();
  const choice = await host.show(autoArchiveNoticeText(sessionIds.length, host.days()), "Unarchive", "Open Settings");
  if (choice === "Unarchive") {
    const archived = new Set(host.archivedIds());
    const unarchivable = sessionIds.filter((sessionId) => archived.has(sessionId));
    if (unarchivable.length === 0) return;
    const unarchived = await host.unarchive(unarchivable);
    if (unarchived[0] !== void 0) host.notifyUnarchived(unarchived[0]);
  } else if (choice === "Open Settings") {
    await host.openSettings();
  }
}

/** panel 加载失败兜底样式（原始符号: LXe，原文照录） */
const PANEL_LOAD_FAILURE_CSS = `
          #claude-load-failure:not(:empty) {
            box-sizing: border-box;
            flex: 1;
            min-width: 0;
            max-height: 100vh;
            overflow: auto;
            padding: 1.25em;
            color: var(--vscode-foreground);
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            line-height: 1.5;
            overflow-wrap: anywhere;
          }
          #claude-load-failure:not(:empty) ~ #root {
            display: none;
          }
          #claude-load-failure h1 {
            margin: 0 0 0.5em;
            font-size: 1.25em;
            font-weight: 600;
          }
          #claude-load-failure p {
            margin: 0 0 0.75em;
          }
          #claude-load-failure ol {
            margin: 0 0 1em;
            padding-inline-start: 1.5em;
          }
          #claude-load-failure li {
            margin-bottom: 0.4em;
          }
          #claude-load-failure button {
            margin: 0 0.5em 0.5em 0;
            padding: 0.35em 0.9em;
            border: 1px solid var(--vscode-button-border, transparent);
            border-radius: 2px;
            background: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
            font: inherit;
            cursor: pointer;
          }
          #claude-load-failure button:hover {
            background: var(--vscode-button-secondaryHoverBackground);
          }
          #claude-load-failure button[data-action='reload_window'] {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
          }
          #claude-load-failure button[data-action='reload_window']:hover {
            background: var(--vscode-button-hoverBackground);
          }
          #claude-load-failure-detail {
            color: var(--vscode-descriptionForeground);
            font-family: var(--vscode-editor-font-family);
            font-size: 0.9em;
          }`; // 原始符号: LXe

/** 加载失败兜底 DOM + 看门狗脚本（原始符号: NXe，脚本体原文照录） */
function renderPanelLoadFailureMarkup(nonce: string): string {
  // 原始符号: NXe
  return `<div id="claude-load-failure" role="alert"></div>
        <template id="claude-load-failure-notice">
          <h1>Claude Code couldn’t load</h1>
          <p>This panel couldn’t start, so there’s nothing to show here. Your conversations are saved and aren’t affected.</p>
          <p>Try these in order:</p>
          <ol>
            <li>Reload the window.</li>
            <li>Update the editor to its latest version, then restart it.</li>
            <li>Uninstall Claude Code in the Extensions view, restart the editor, then install it again.</li>
            <li>Install the previous version of Claude Code from the Extensions view.</li>
          </ol>
          <button type="button" data-action="reload_window">Reload window</button>
          <button type="button" data-action="show_logs">Show logs</button>
          <p id="claude-load-failure-detail"></p>
        </template>
        <script nonce="${nonce}">
          (() => {
            const conclude = (reason, detail, line, column) => {
              if (window.CLAUDE_PANEL_STARTED) {
                window.removeEventListener('error', onError, true)
                document.removeEventListener('load', onLoad, true)
                return
              }
              const bundle = document.getElementById('${PANEL_SCRIPT_ID}')
              window.caches
                ?.keys()
                .then(names =>
                  Promise.all(
                    names.map(name =>
                      window.caches
                        .open(name)
                        .then(cache => cache.delete(bundle.src)),
                    ),
                  ),
                )
                .catch(() => {})
              const report = {
                type: 'panel_load_failed',
                reason,
                detail,
                line,
                column,
              }
              if (!window.CLAUDE_PANEL_FIRST_FAILURE) {
                window.CLAUDE_PANEL_FIRST_FAILURE = report
                const url = new URL(bundle.src)
                url.searchParams.set('retry', '1')
                const again = document.createElement('script')
                again.id = bundle.id
                again.type = 'module'
                again.nonce = bundle.nonce
                again.src = url.href
                bundle.replaceWith(again)
                return
              }
              window.removeEventListener('error', onError, true)
              document.removeEventListener('load', onLoad, true)
              const notice = document.getElementById('claude-load-failure')
              notice.append(
                document.getElementById('claude-load-failure-notice').content,
              )
              document.getElementById('claude-load-failure-detail').textContent =
                line ? detail + ' (index.js:' + line + ':' + column + ')' : detail
              const vscode = acquireVsCodeApi()
              notice.addEventListener('click', click => {
                const action = click.target.dataset.action
                if (action) {
                  vscode.postMessage({ type: 'panel_load_failure_action', action })
                }
              })
              vscode.postMessage(report)
            }
            const onError = event => {
              const bundle = document.getElementById('${PANEL_SCRIPT_ID}')
              if (event.target === bundle) {
                conclude('not_delivered', 'webview/index.js could not be fetched')
              } else if (
                event.target === window &&
                event.filename === bundle?.src
              ) {
                conclude(
                  event.error instanceof SyntaxError ? 'syntax_error' : 'exception',
                  String(event.message).slice(0, 300),
                  event.lineno,
                  event.colno,
                )
              }
            }
            const onLoad = event => {
              if (event.target.id === '${PANEL_SCRIPT_ID}') {
                conclude(
                  'never_started',
                  'webview/index.js ran to its end without starting the panel',
                )
              }
            }
            window.addEventListener('error', onError, true)
            document.addEventListener('load', onLoad, true)
          })()
        </script>`;
}

export interface CreatePanelResult {
  startedInNewColumn: boolean;
  createdPanel?: vscode.WebviewPanel;
}

interface ClosedSessionRecord {
  sessionId: string;
  viewColumn: vscode.ViewColumn | undefined;
  fullEditor: boolean;
}

interface PendingSidebarActivation {
  sessionId: string | undefined;
  initialPrompt: string | undefined;
  parkedAt: number;
  usage?: { eventName: string; eventData: unknown };
}

// ---------------------------------------------------------------------------
// PanelController（原始符号: are）
// ---------------------------------------------------------------------------

export class PanelController implements vscode.WebviewViewProvider {
  /** 原始符号: are 的同名字段 */
  private readonly extensionUri: vscode.Uri;
  private readonly context: vscode.ExtensionContext;
  private readonly output: vscode.LogOutputChannel;
  private readonly settings: HostSettingsLike;
  private readonly leftTempFileProvider: TempFileProvider;
  private readonly rightTempFileProvider: TempFileProvider;
  private readonly readOnlyTempFileProvider: TempFileProvider;
  private readonly acceptOrRejectDiffs: AcceptOrRejectDiffsLike;
  private readonly selectionChangedEvents: vscode.Event<unknown>;
  private readonly documentClosedEvents: vscode.Event<DocumentClosedEvent>;
  private readonly getSelection: () => unknown;
  private readonly deps: PanelControllerDeps;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly allComms = new Set<ChannelLike>();
  private readonly closedSurfaces = new ClosedSurfaces(); // 原始符号: Qne
  private readonly panelUsageRelay = new PanelUsageRelay(); // 原始符号: ore
  private readonly configDirSettings: ConfigDirSettingsTracker; // 原始符号: I0
  private readonly watchedSettingsFiles = new Set<string>();
  private ownLogoutInFlight = false;
  private readonly webviews = new Set<ChatSurface>();
  private lastFocusedChatSurface: ChatSurface | undefined;
  private readonly sessionPanels = new Map<string, vscode.WebviewPanel>();
  private readonly panelBindingConfirmed = new WeakMap<vscode.WebviewPanel, boolean>();
  private readonly panelLastReportedSession = new WeakMap<vscode.WebviewPanel, string>();
  private readonly sessionStates = new Map<string, TrackedSessionState>();
  private readonly remoteTeleports = new Map<string, string>();
  private readonly unreadSessionKeys: Set<string>;
  private readonly liveRegistry: LiveRegistryLike; // 原始符号: KJ
  private liveRegistryStarted = false;
  private liveElsewhereSessions: LiveElsewhereSession[] = [];
  private readonly pendingGroupByPanel = new Map<vscode.WebviewPanel, string>();
  private readonly pendingRestoreUnreadClear = new Map<vscode.WebviewPanel, PendingRestoreUnreadClear>();
  private readonly panelComms = new Map<vscode.WebviewPanel, ChannelLike>();
  private rememberedTabSessions: RememberedTabSession[] = [];
  private lostTabClock: LostTabClock | undefined; // 原始符号: rre
  private lostTabWatch: { dispose(): void } | undefined;
  private liveRegistryWatcher: { dispose(): void } | undefined;
  private restartConfirmed = false;
  private notingOpenTabs = false;
  private reopeningLostTabs = false;
  private lostTabTimer: ReturnType<typeof setInterval> | undefined;
  private lostTabEndCheck: ReturnType<typeof setTimeout> | undefined;
  private panelRevivals = 0;
  private readonly lostTabTries = new Map<string, LostTabTries>();
  private readonly labelsFromBeforeActivation = new Set<string>();
  private readonly panelFullEditor = new WeakMap<vscode.WebviewPanel, boolean>();
  private readonly discardedReplacements = new WeakSet<vscode.WebviewPanel>();
  private listedSessions = new Map<string, ListedSession>();
  private lastReportedRememberedKey = "";
  private lastPersistedPanelSessions: string | undefined;
  private activeSessionId: string | undefined;
  private readonly sessionTotals = new SessionTotalsMap(); // 原始符号: ere
  private sessionListView: vscode.WebviewView | undefined;
  private sidebarComms: ChannelLike | undefined;
  private sidebarChatShows: (() => string | undefined) | undefined;
  private lastSentSidebarSessionIds = "";
  private readonly tabRevivesInFlight = new Set<string>();
  private claudeGroupStart: Promise<{ viewColumn: vscode.ViewColumn; startsClaudeGroup: boolean } | undefined> | undefined;
  private readonly pendingPanelUsage = new Map<string, { eventName: string; eventData: unknown }>();
  private pendingSidebarActivation: PendingSidebarActivation | undefined;
  private pendingSidebarUnreadClear: PendingSidebarUnreadClear | undefined;
  private readonly authManager: AuthManagerLike; // 原始符号: gl
  private readonly recordedReport: RecordedReportLike; // 原始符号: une
  private readonly storedStartupConfig: StoredStartupConfigLike; // 原始符号: Zne
  private readonly storedLogin: StoredLoginLike; // 原始符号: Yne
  private rereadStoredLogin: (() => void) | undefined;
  private readonly extensionMcpServer: ExtensionMcpServerLike; // 原始符号: Zet
  private readonly atMentionStash: AtMentionStash; // 原始符号: fet
  private recentlyClosedSessions: ClosedSessionRecord[] = [];
  private openAccountUsageInFlight: Promise<void> | undefined;

  /**
   * 构造参数顺序与 activate 链（eyr@143123）的 `new are(...)` 一一对应，
   * 末位追加注入依赖集合。
   */
  constructor(
    extensionUri: vscode.Uri,
    context: vscode.ExtensionContext,
    output: vscode.LogOutputChannel,
    settings: HostSettingsLike,
    leftTempFileProvider: TempFileProvider,
    rightTempFileProvider: TempFileProvider,
    readOnlyTempFileProvider: TempFileProvider,
    acceptOrRejectDiffs: AcceptOrRejectDiffsLike,
    selectionChangedEvents: vscode.Event<unknown>,
    documentClosedEvents: vscode.Event<DocumentClosedEvent>,
    getSelection: () => unknown,
    deps: PanelControllerDeps,
  ) {
    this.extensionUri = extensionUri;
    this.context = context;
    this.output = output;
    this.settings = settings;
    this.leftTempFileProvider = leftTempFileProvider;
    this.rightTempFileProvider = rightTempFileProvider;
    this.readOnlyTempFileProvider = readOnlyTempFileProvider;
    this.acceptOrRejectDiffs = acceptOrRejectDiffs;
    this.selectionChangedEvents = selectionChangedEvents;
    this.documentClosedEvents = documentClosedEvents;
    this.getSelection = getSelection;
    this.deps = deps;
    this.authManager = deps.authManager;
    this.storedLogin = deps.storedLogin;
    this.storedStartupConfig = deps.storedStartupConfig;
    this.recordedReport = deps.createRecordedReport(deps.authManager, (error) =>
      this.output.error(
        `Could not save which provider this workspace last ran on; the next window may start with the wrong account sections for a moment: ${error}`,
      ),
    );
    this.extensionMcpServer = deps.createExtensionMcpServer(context, output);
    this.unreadSessionKeys = new Set(settings.getUnreadSessionKeys?.() ?? []);
    this.liveRegistry = deps.createLiveRegistry({
      configHome: deps.getConfigHome(),
      ownProcesses: () => [...this.allComms].flatMap((comms) => comms.getClaudeProcesses()),
      onChange: (sessions) => {
        this.liveElsewhereSessions = sessions;
        this.broadcastSessionStates();
      },
      log: (message) => this.output.debug(message),
      debounceMs: 0,
    });
    this.disposables.push(this.liveRegistry);
    const autoArchiveTimer = setInterval(this.tickAutoArchive, AUTO_ARCHIVE_SWEEP_INTERVAL_MS); // 原始: setInterval(this.tickAutoArchive, C_r)
    this.disposables.push({
      dispose: () => clearInterval(autoArchiveTimer),
    });
    this.rememberedTabSessions = settings.getPanelTabSessions?.() ?? [];
    this.reconcileRememberedTabSessions();
    this.disposables.push(
      vscode.window.tabGroups.onDidChangeTabs((event) => {
        if (
          event.closed.some(
            (tab) => !(tab.input instanceof vscode.TabInputWebview && tab.input.viewType.includes("claudeVSCodePanel")),
          )
        )
          void vscode.commands.executeCommand("setContext", "claude-vscode.lastClosedWasSession", false);
        if ([...event.closed, ...event.changed, ...event.opened].some(isClaudePanelTab)) this.onRibbonChanged(true);
      }),
      vscode.window.tabGroups.onDidChangeTabGroups(() => this.onRibbonChanged(false)),
    );
    this.configDirSettings = new ConfigDirSettingsTracker({
      refresh: (reason) => this.refreshEveryHost(reason),
      inUse: (configDir, others) =>
        !deps.readRawSetting("claudeProcessWrapper") &&
        deps.isConfigDirInUse(configDir, [deps.getProcessEnv().CLAUDE_CONFIG_DIR, ...others]),
      onError: (error) => this.output.error(`Failed to follow a CLAUDE_CONFIG_DIR change: ${error}`),
    });
    this.disposables.push(this.configDirSettings);
    this.watchUserSettingsFile();
    this.watchGlobalClaudeFile();
    this.watchGlobalClaudeFileName();
    this.watchProcessWrapperSetting();
    this.watchEnvironmentVariablesSetting();
    this.disposables.push(
      vscode.env.onDidChangeTelemetryEnabled(() => {
        for (const comms of this.allComms) comms.takeUpTelemetrySetting();
        for (const comms of this.allComms) comms.pushStateUpdate();
      }),
    );
    this.disposables.push({ dispose: deps.onConfigHomeMoved(() => this.followMovedConfigHome()) }); // 原始: lD(() => this.followMovedConfigHome())
    this.atMentionStash = createAtMentionStash();
  }

  /** 配置主目录迁移后重挂监视（原始符号: followMovedConfigHome） */
  private followMovedConfigHome(): void {
    this.watchUserSettingsFile();
    this.liveRegistry.setConfigHome(this.deps.getConfigHome());
    if (this.liveRegistryStarted) this.watchLiveRegistryDirectory();
  }

  // -------------------------------------------------------------------------
  // @-mention / focus 路由
  // -------------------------------------------------------------------------

  /** 直接投递给所有可见 chat surface（原始符号: deliverAtMention） */
  deliverAtMention(text: string): boolean {
    const at = Date.now();
    const surfaces = [...this.webviews];
    const plan = planAtMentionDelivery(surfaces.map((surface) => ({ isChatSurface: surface.isChatSurface, isVisible: surface.isVisible() })));
    if (plan.kind !== "deliver") return false;
    for (const index of plan.targets) surfaces[index].comms.sendAtMention(text, at);
    return true;
  }

  /** 先尝试展示并投递；不可 reveal 时退回 deliver（原始符号: revealAndDeliverAtMention） */
  revealAndDeliverAtMention(text: string): boolean {
    const at = Date.now();
    const surfaces = [...this.webviews];
    const plan = planAtMentionDelivery(surfaces.map((surface) => ({ isChatSurface: surface.isChatSurface, isVisible: surface.isVisible() })));
    if (plan.kind !== "reveal") return plan.kind === "deliver" ? this.deliverAtMention(text) : false;
    const target = surfaces[plan.target];
    target.comms.sendAtMention(text, at);
    target.reveal();
    return true;
  }

  /** 聚焦最后一条消息（原始符号: focusLastMessage） */
  focusLastMessage(): boolean {
    const target = this.pickOneChatSurface();
    if (!target) return false;
    target.comms.notifyFocusLastMessage();
    target.reveal();
    return true;
  }

  private pickOneChatSurface(candidates: ChatSurface[] = [...this.webviews]): ChatSurface | undefined {
    // 原始符号: pickOneChatSurface
    const index = pickChatSurfaceIndex(
      candidates.map((surface) => ({
        isChatSurface: surface.isChatSurface,
        isVisible: surface.isVisible(),
        isActive: surface === this.lastFocusedChatSurface,
      })),
    );
    return index === void 0 ? void 0 : candidates[index];
  }

  stashAtMentionForNextChatSurface(text: string): void {
    this.atMentionStash.set(text);
  }

  private deliverStashedAtMention(comms: ChannelLike): void {
    // 原始符号: deliverStashedAtMention
    const stashed = this.atMentionStash.take();
    if (stashed !== void 0) comms.sendAtMention(stashed.text, stashed.at);
  }

  // -------------------------------------------------------------------------
  // 侧栏 surface（resolveWebviewView，原始 139335-139445）
  // -------------------------------------------------------------------------

  /** 原始符号: are.resolveWebviewView（sidebar / sidebarSecondary 共用） */
  resolveWebviewView(webviewView: vscode.WebviewView, context: unknown, token: unknown): void {
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, "webview"),
        vscode.Uri.joinPath(this.extensionUri, "resources"),
      ],
    };
    webviewView.webview.html = this.getHtmlForWebview(webviewView.webview, void 0, void 0, true);
    webviewView.show(true);
    const folders = vscode.workspace.workspaceFolders?.map((folder) => folder.uri.fsPath) || [];
    const workspaceDir = firstWorkspaceDir(folders);
    // 侧栏当前展示会话的锚点（原始局部变量 i/s）。
    let anchorSessionId: string | undefined;
    let anchorConfirmed = false;
    const comms = new this.deps.channelFactory(
      this.context,
      workspaceDir,
      this.settings,
      webviewView.webview,
      this.output,
      this.extensionMcpServer,
      this.selectionChangedEvents,
      this.documentClosedEvents,
      this.leftTempFileProvider,
      this.rightTempFileProvider,
      this.readOnlyTempFileProvider,
      this.acceptOrRejectDiffs,
      this.getSelection,
      () => webviewView.visible,
      () => webviewView.show(),
      void 0,
      () => this.reseedPanelUsage(comms),
      (candidate) => this.siblingSurfaceHoldsSession(comms, candidate),
      false,
      (sessionId, state, title, { panelNoLongerHosts, isFarewell, idConfirmed }) => {
        if (panelNoLongerHosts === true || isFarewell === true) {
          if (panelNoLongerHosts === true && anchorSessionId === sessionId) {
            anchorSessionId = void 0;
            anchorConfirmed = false;
          }
          this.updateSessionState(sessionId, state, title, comms);
          return;
        }
        const decision = decideSidebarReport({
          sessionId,
          idConfirmed: idConfirmed === true,
          visible: webviewView.visible,
          anchor: { sessionId: anchorSessionId, confirmed: anchorConfirmed },
          pendingClear: this.pendingSidebarUnreadClear,
        });
        if (decision.clear) this.clearSessionUnreadOnView(sessionId);
        anchorConfirmed = decision.anchorConfirmed;
        anchorSessionId = sessionId;
        if (!decision.keepPendingClear) this.pendingSidebarUnreadClear = void 0;
        this.updateSessionState(sessionId, state, title, comms);
      },
      (origin) => this.notifyLogin(origin),
      (origin) => this.notifyOrganizationSignIn(origin),
    );
    this.allComms.add(comms);
    this.wireLiveRegistry(comms);
    comms.onSetSessionUnread = (sessionKey, unread) => this.setSessionUnread(sessionKey, unread);
    comms.onSessionRenamed = (sessionId, title, suppressCliEcho) => this.handleSessionRenamed(sessionId, title, comms, suppressCliEcho);
    comms.onSessionsListed = (sessions) => this.noteListedSessions(sessions);
    webviewView.onDidChangeVisibility(
      () => {
        if (webviewView.visible && anchorSessionId !== void 0 && anchorConfirmed) this.clearSessionUnreadOnView(anchorSessionId);
      },
      null,
      this.disposables,
    );
    comms.onClientInit = () => {
      comms.notifyFontConfigurationChange(readFontConfiguration());
      this.broadcastSessionStates();
      this.panelUsageRelay.seed(comms);
      this.refreshActiveSessionTotals();
    };
    comms.onRateLimitWindows = (usage) => this.broadcastPanelUsage(usage);
    comms.onSessionTotals = (sessionId, totals) => this.keepSessionTotals(sessionId, totals);
    comms.claimInitialUsageRead = () => this.panelUsageRelay.claimInitialRead();
    comms.onOpenAccountUsage = () => this.openAccountUsageInChat();
    comms.onReloadPluginsInPeers = () => this.reloadPluginsInPeers(comms);
    comms.onSessionArchived = (sessionId) => {
      this.pruneRemoteTeleports(sessionId);
      this.broadcastSessionArchiveChanged(comms, sessionId, true);
    };
    comms.onSessionUnarchived = (sessionId) => this.broadcastSessionArchiveChanged(comms, sessionId, false);
    comms.onRemoteControlAtStartupChanged = (enabled) => this.applyRemoteControlAtStartupToPeers(comms, enabled);
    comms.onChromeEnabledByDefaultChanged = (enabled) => this.applyChromeEnabledByDefaultToPeers(comms, enabled);
    comms.onCliVerdict = (verdict) => this.relayCliVerdictToPeers(comms, verdict);
    comms.onRecordedReportRetired = () => this.recordedReport.noteProbeUnanswered();
    comms.peerStartupSeed = (cwd) => this.lendStartupSeedFromPeers(comms, cwd);
    comms.storedStartupConfig = this.storedStartupConfig;
    this.armAutoArchive(comms, "chat", workspaceDir);
    comms.onPanelHostSessionChanged = (report) => {
      if (report.kind !== "restore_declined") {
        const plan = consumePendingUnreadClear(this.pendingSidebarUnreadClear, report, webviewView.visible);
        if (plan.consume) {
          this.pendingSidebarUnreadClear = void 0;
          if (plan.shownCopy !== void 0) {
            anchorSessionId = plan.shownCopy;
            anchorConfirmed = true;
          }
          if (plan.clearKey !== void 0) this.setSessionUnread(plan.clearKey, false);
        }
        if (sidebarTeleportChanged(this.remoteTeleports, this.sessionPanels, report)) this.broadcastSessionStates();
        else this.broadcastIfSidebarChatSessionsChanged();
        return;
      }
      if (anchorSessionId === report.sessionId) {
        anchorSessionId = void 0;
        anchorConfirmed = false;
      }
      if (
        forgetRestoreDeclinedSession(
          { sessionPanels: this.sessionPanels, remoteTeleports: this.remoteTeleports, sessionStates: this.sessionStates },
          comms,
          report.sessionId,
        )
      )
        this.broadcastSessionStates();
      else this.broadcastIfSidebarChatSessionsChanged();
    };
    this.sidebarComms = comms;
    this.sidebarChatShows = () => (anchorConfirmed ? anchorSessionId : void 0);
    comms.onChannelSessionsChanged = () => this.broadcastIfSidebarChatSessionsChanged();
    this.deliverPendingSidebarActivation();
    const surface: ChatSurface = {
      isVisible: () => webviewView.visible,
      isChatSurface: true,
      reveal: () => webviewView.show(),
      comms,
    };
    comms.onWebviewFocused = () => {
      this.lastFocusedChatSurface = surface;
    };
    this.webviews.add(surface);
    this.updateSidebarActiveState();
    this.deliverStashedAtMention(comms);
    this.broadcastSessionStates();
    // 侧栏 webview 消息入口（原始 139426-139431）。
    webviewView.webview.onDidReceiveMessage(
      (message) => {
        this.logIncomingWebviewMessage(message);
        comms?.fromClient(message);
      },
      null,
      this.disposables,
    );
    webviewView.onDidDispose(
      () => {
        this.retireComms(comms);
        if (this.lastFocusedChatSurface === surface) this.lastFocusedChatSurface = void 0;
        if (this.sidebarComms === comms) {
          this.sidebarComms = void 0;
          this.sidebarChatShows = void 0;
          this.pendingSidebarUnreadClear = void 0;
        }
        this.webviews.delete(surface);
        this.updateSidebarActiveState();
        // 侧栏消失：其作者身份的状态改绑到对应 panel（无 panel 则删除）（原始: pde）。
        if (reassignStateAuthors(this.sessionStates, comms, (sessionId) => this.sessionPanels.get(sessionId)))
          this.broadcastSessionStates();
        else this.broadcastIfSidebarChatSessionsChanged();
      },
      null,
      this.disposables,
    );
    webviewView.onDidChangeVisibility(
      () => {
        comms.notifyVisibilityChange(webviewView.visible);
        this.updateSidebarActiveState();
      },
      null,
      this.disposables,
    );
    this.updateSidebarActiveState();
    webviewView.show(true);
  }

  /** setContext claude-vscode.sideBarActive（原始符号: updateSidebarActiveState） */
  private updateSidebarActiveState(): void {
    let active = false;
    for (const surface of this.webviews)
      if (surface.isChatSurface && surface.isVisible()) {
        active = true;
        break;
      }
    void vscode.commands.executeCommand("setContext", "claude-vscode.sideBarActive", active);
  }

  dispose(): void {
    for (const panel of [...this.panelComms.keys()]) panel.dispose();
    this.liveRegistryWatcher?.dispose();
    while (this.disposables.length) {
      const disposable = this.disposables.pop();
      if (disposable) disposable.dispose();
    }
  }

  async shutdownAll(): Promise<void> {
    await Promise.allSettled([...this.allComms].map((comms) => comms.shutdown()));
  }

  private siblingSurfaceHoldsSession(self: ChannelLike, sessionId: string): boolean {
    for (const comms of this.allComms) if (comms !== self && comms.hasChannelOnSession(sessionId)) return true;
    return false;
  }

  /** 通道退场：停机、摘除、记入 30 秒短期记忆（原始符号: retireComms） */
  private retireComms(comms: ChannelLike): void {
    // shutdown 会 reject(chromeMcpClient.disconnect 的 raceWithTimeout 原样传播 rejection,
    // 3s 超时只是"不等了"不是"吞掉")。裸 void 让它成为未处理拒绝且零归因;
    // 同 controller 的 shutdownAll 特意用 allSettled,这里漏了。
    comms.shutdown().catch((error: unknown) => this.output.error(`Failed to shut down a retired surface: ${error}`));
    this.allComms.delete(comms);
    this.closedSurfaces.add(comms);
  }

  // -------------------------------------------------------------------------
  // 登录/账号/peer 同步
  // -------------------------------------------------------------------------

  /** 本窗口登出：借第一个通道执行（原始符号: logout） */
  async logout(): Promise<unknown> {
    const first = this.allComms.values().next().value;
    if (!first) return null;
    this.ownLogoutInFlight = true;
    try {
      const result = await first.logout();
      if (!result) this.ownLogoutInFlight = false;
      return result;
    } catch (error) {
      this.ownLogoutInFlight = false;
      throw error;
    }
  }

  /** 登出广播（原始符号: notifyLogout） */
  async notifyLogout(): Promise<void> {
    this.ownLogoutInFlight = false;
    this.panelUsageRelay.onLogout();
    this.forgetSessionTotals();
    for (const comms of this.allComms) comms.invalidateConfigCache();
    for (const comms of this.allComms) comms.pushStateUpdate();
    this.refreshActiveSessionTotals();
  }

  /** 登录广播（仅 peer 通道）（原始符号: notifyLogin） */
  notifyLogin(origin: ChannelLike): void {
    this.panelUsageRelay.onLogin();
    this.forgetSessionTotals();
    const peers = [...this.allComms].filter((comms) => comms !== origin);
    for (const comms of peers) comms.invalidateConfigCache();
    for (const comms of peers) comms.pushStateUpdate();
    this.refreshActiveSessionTotals();
  }

  /** 组织登录 → 空闲时重启各会话（原始符号: notifyOrganizationSignIn） */
  notifyOrganizationSignIn(origin: ChannelLike): void {
    for (const comms of this.allComms) if (comms !== origin) comms.restartSessionsWhenIdle();
  }

  /** 让 peer 通道重载插件（原始符号: reloadPluginsInPeers） */
  reloadPluginsInPeers(origin: ChannelLike): Promise<ReloadPluginsResult[]> {
    return Promise.all(
      [...this.allComms]
        .filter((comms) => comms !== origin)
        .map((comms) =>
          comms.reloadPluginsInChannels().catch(
            (error): ReloadPluginsResult => (
              this.output.error(`Failed to reload plugins in a peer webview's sessions: ${error}`),
              { reloaded: 0, failed: 1, failedChannelIds: [], errorCount: 0 }
            ),
          ),
        ),
    );
  }

  /** remoteControlAtStartup 变更同步到 peer（原始符号: applyRemoteControlAtStartupToPeers） */
  applyRemoteControlAtStartupToPeers(origin: ChannelLike, enabled: boolean): void {
    for (const comms of this.allComms) {
      if (comms === origin) continue;
      comms.applyRemoteControlAtStartupFromPeer(enabled).catch((error) =>
        this.output.error(`Failed to apply the remoteControlAtStartup setting to a peer webview's sessions: ${error}`),
      );
    }
  }

  /** Chrome 默认启用变更同步到 peer（原始符号: applyChromeEnabledByDefaultToPeers） */
  applyChromeEnabledByDefaultToPeers(origin: ChannelLike, enabled: boolean): void {
    for (const comms of this.allComms) {
      if (comms === origin) continue;
      comms.applyChromeEnabledByDefaultFromPeer(enabled).catch((error) =>
        this.output.error(
          `Could not apply Claude in Chrome's "Enabled by default" change to sessions in another Claude Code tab in this window: ${error}`,
        ),
      );
    }
  }

  /** CLI 判定中继给 peer，并记录（原始符号: relayCliVerdictToPeers） */
  private relayCliVerdictToPeers(origin: ChannelLike, verdict: CliVerdictLike): void {
    const thirdParty = this.deps.isThirdPartyApiProvider(verdict.apiProvider);
    if (thirdParty) this.panelUsageRelay.onThirdPartyProvider();
    for (const comms of this.allComms) {
      if (comms === origin) continue;
      comms.noteCliVerdictFromPeer(verdict);
    }
    this.recordedReport.noteReport(verdict);
    if (thirdParty) this.refreshActiveSessionTotals();
  }

  /** 从 peer 转借匹配 cwd 的启动种子（原始符号: lendStartupSeedFromPeers） */
  private lendStartupSeedFromPeers(origin: ChannelLike, cwd: string): StartupSeedLike | undefined {
    let fallback: StartupSeedLike | undefined;
    for (const comms of this.allComms) {
      if (comms === origin) continue;
      const seed = comms.lendStartupSeed();
      if (seed === void 0 || seed.cwd !== cwd) continue;
      if (seed.remoteControlStartup !== void 0) return seed;
      fallback ??= seed;
    }
    return fallback;
  }

  // -------------------------------------------------------------------------
  // 设置文件 / 配置目录监视
  // -------------------------------------------------------------------------

  /** 监视用户 settings.json 与 keybindings.json（原始符号: watchUserSettingsFile） */
  private watchUserSettingsFile(): void {
    const settingsPath = path.join(this.deps.getConfigHome(), "settings.json"); // 原始: mh.join(Nn(), "settings.json")
    if (this.watchedSettingsFiles.has(settingsPath)) return;
    this.watchedSettingsFiles.add(settingsPath);
    const checkConfigDir = () => this.configDirSettings.check(settingsPath, () => readClaudeSettingsFile(settingsPath));
    checkConfigDir();
    try {
      for (const target of this.deps.listUserSettingsWatchTargets())
        this.disposables.push(
          watchSettingsFile(vscode, {
            ...target,
            debounceMs: SETTINGS_FILE_WATCH_DEBOUNCE_MS,
            events: { create: true, change: true, delete: true },
            onChange: () => {
              this.syncRemoteControlAtStartupFromDisk();
              checkConfigDir();
            },
            onError: (error) => this.output.error(`Failed to handle a change to ${path.join(target.folder, target.fileName)}: ${error}`),
          }),
        );
    } catch (error) {
      this.watchedSettingsFiles.delete(settingsPath);
      this.output.error(
        `Could not watch the user settings file, so a change to "Enable Remote Control for all sessions" made outside this window will reach its sessions only when they next start, and a CLAUDE_CONFIG_DIR set there will be followed only after a reload: ${error}`,
      );
    }
    const keybindingsPath = path.join(path.dirname(settingsPath), "keybindings.json");
    try {
      for (const target of this.deps.listWatchTargetsForFile(keybindingsPath))
        this.disposables.push(
          watchSettingsFile(vscode, {
            ...target,
            debounceMs: SETTINGS_FILE_WATCH_DEBOUNCE_MS,
            events: { create: true, change: true, delete: true },
            onChange: () => {
              for (const comms of this.allComms) comms.syncChatKeybindingsFromDisk();
            },
            onError: (error) => this.output.error(`Failed to handle a change to ${path.join(target.folder, target.fileName)}: ${error}`),
          }),
        );
    } catch (error) {
      this.output.error(
        `Could not watch ${keybindingsPath}, so if you change Ctrl+J there, chat panels and tabs that are already open keep the old behavior until you reload the window: ${error}`,
      );
    }
  }

  /** 监视全局 claude 配置文件（路径随 oauth 变体设置变化）（原始符号: watchGlobalClaudeFile） */
  private watchGlobalClaudeFile(): void {
    this.disposables.push(
      watchConfigurationKeys(
        ["claudeCode.environmentVariables", "claudeCode.claudeProcessWrapper"],
        () => this.deps.resolveGlobalClaudeFile(),
        (filePath) => this.watchGlobalClaudeFileAt(filePath),
        (listener) => vscode.workspace.onDidChangeConfiguration(listener),
      ),
    );
  }

  /** 监视 oauth 变体（staging/local/custom）设置变化（原始符号: watchGlobalClaudeFileName） */
  private watchGlobalClaudeFileName(): void {
    this.disposables.push(
      watchConfigurationValueForRefreshLater(
        this.configDirSettings,
        {
          name: "claudeCode.environmentVariables",
          reason:
            "USE_STAGING_OAUTH, USE_LOCAL_OAUTH or CLAUDE_CODE_CUSTOM_OAUTH_URL changed in the claudeCode.environmentVariables setting",
          current: () => this.deps.readEnvironmentVariablesValue(),
        },
        (listener) => vscode.workspace.onDidChangeConfiguration(listener),
      ),
    );
  }

  /**
   * 监视某个全局 claude 配置文件：CLAUDE_CONFIG_DIR 跟随、登录标签跟随、
   * 跨窗口账号变更监视（原始符号: watchGlobalClaudeFileAt）。
   */
  private watchGlobalClaudeFileAt(envFilePath: string): { dispose(): void } {
    const disposables: { dispose(): void }[] = [];
    let disposed = false;
    const readStored = (): Promise<unknown> => {
      const configDirTicket = this.configDirSettings.begin();
      const loginTicket = this.storedLogin.begin();
      const reading = this.deps.readAccountFromClaudeFile(envFilePath);
      reading
        .then(({ account, configDir }) => {
          if (!disposed) {
            this.configDirSettings.record(envFilePath, configDirTicket, configDir);
            loginTicket(account);
          }
        })
        .catch((error) => this.output.error(`Failed to follow a CLAUDE_CONFIG_DIR change in ${envFilePath}: ${error}`));
      return reading.then(({ account }) => account);
    };
    this.storedLogin.reset();
    void readStored().catch((error) => this.output.error(`Failed to read ${envFilePath}: ${error}`));
    const rereadStoredLogin = (): void => {
      const loginTicket = this.storedLogin.begin();
      this.deps.readStoredLoginLabel(envFilePath).then(
        (label) => {
          if (!disposed) loginTicket(label);
        },
        (error) => this.output.error(`Failed to read ${envFilePath}: ${error}`),
      );
    };
    this.rereadStoredLogin = rereadStoredLogin;
    const accountWatcher = this.deps.createAccountWatcher({
      readStored,
      knownEmail: () => [...this.allComms].map((comms) => comms.cliReportedAccountEmail()).find((email) => email !== void 0),
      ownChangeInFlight: () => this.ownLogoutInFlight || [...this.allComms].some((comms) => comms.isLoginInFlight()),
      probeInFlight: () => [...this.allComms].some((comms) => comms.isAuthProbeInFlight()),
      refresh: (change) =>
        this.refreshEveryHost(
          `The signed-in account changed outside this window (${change === "signed_out" ? "signed out" : "another account signed in"})`,
        ),
    });
    disposables.push(accountWatcher);
    try {
      for (const target of this.deps.listWatchTargetsForFile(envFilePath))
        disposables.push(
          watchSettingsFile(vscode, {
            ...target,
            debounceMs: CLAUDE_FILE_WATCH_DEBOUNCE_MS,
            events: { create: true, change: true, delete: true },
            onChange: () => {
              void accountWatcher.sync().then(() => {
                return;
              });
            },
            onError: (error) => this.output.error(`Failed to handle a change to ${path.join(target.folder, target.fileName)}: ${error}`),
          }),
        );
    } catch (error) {
      this.output.error(
        `Could not watch ${envFilePath} (or, for a symlinked file, its target), so an account change made outside this window (a login or logout in a terminal, or in another window) may show only after a reload, and so may a CLAUDE_CONFIG_DIR set in its env map: ${error}`,
      );
    }
    return {
      dispose: () => {
        disposed = true;
        for (const disposable of disposables) disposable.dispose();
        this.configDirSettings.forget(envFilePath);
        if (this.rereadStoredLogin === rereadStoredLogin) {
          this.storedLogin.reset();
          this.rereadStoredLogin = void 0;
        }
      },
    };
  }

  /** claudeProcessWrapper 设置监视（原始符号: watchProcessWrapperSetting） */
  private watchProcessWrapperSetting(): void {
    this.disposables.push(
      watchConfigurationValueForTracker(
        this.configDirSettings,
        {
          name: "claudeCode.claudeProcessWrapper",
          reason: "The claudeCode.claudeProcessWrapper setting was set or cleared",
          read: () => (this.deps.readRawSetting("claudeProcessWrapper") ? "set" : null),
        },
        (listener) => vscode.workspace.onDidChangeConfiguration(listener),
      ),
    );
  }

  /** environmentVariables 设置监视（CLAUDE_CONFIG_DIR 变化）（原始符号: watchEnvironmentVariablesSetting） */
  private watchEnvironmentVariablesSetting(): void {
    this.disposables.push(
      watchConfigurationValueForTracker(
        this.configDirSettings,
        {
          name: "claudeCode.environmentVariables",
          reason: "CLAUDE_CONFIG_DIR changed in the claudeCode.environmentVariables setting",
          read: () => this.deps.getProcessEnv().CLAUDE_CONFIG_DIR ?? null,
          alsoOn: ["claudeCode.claudeProcessWrapper"],
        },
        (listener) => vscode.workspace.onDidChangeConfiguration(listener),
      ),
    );
  }

  /** 全部 surface 刷新（配置目录变化时）（原始符号: refreshEveryHost） */
  private refreshEveryHost(reason: string): void {
    const refreshed = this.configDirSettings.noteRefreshed();
    this.output.info(`${refreshed === "" ? reason : `${reason}; ${refreshed}`}; refreshing every webview`);
    this.panelUsageRelay.onAccountChangedOutside();
    this.forgetSessionTotals();
    for (const comms of this.allComms) comms.invalidateConfigCache();
    for (const comms of this.allComms) comms.pushStateUpdate();
    this.refreshActiveSessionTotals();
  }

  /** 磁盘上的 remoteControlAtStartup 变更应用到各通道（原始符号: syncRemoteControlAtStartupFromDisk） */
  private syncRemoteControlAtStartupFromDisk(): void {
    for (const comms of this.allComms)
      comms.syncRemoteControlAtStartupFromDisk().catch((error) =>
        this.output.error(`Failed to apply a remoteControlAtStartup change read from the settings file: ${error}`),
      );
  }

  // -------------------------------------------------------------------------
  // 会话/账号入口（对话框类）
  // -------------------------------------------------------------------------

  /** 新建会话：投给一个可见 chat surface（原始符号: notifyCreateNewConversation） */
  notifyCreateNewConversation(): void {
    const target = this.pickOneChatSurface(this.chatSurfaces().filter((surface) => surface.isVisible()));
    if (!target) return;
    target.comms.notifyCreateNewConversation();
  }

  private resolveTeleportedCopy(sessionId: string | undefined): string | undefined {
    const original = sessionId !== void 0 ? stripRemotePrefixOf(sessionId) : void 0;
    if (original === void 0) return sessionId;
    return this.remoteTeleports.get(original) ?? sessionId;
  }

  hasPanelForSession(sessionId: string | undefined): boolean {
    const resolved = this.resolveTeleportedCopy(sessionId);
    return resolved !== void 0 && this.sessionPanels.has(resolved);
  }

  /** 侧栏是否持有该会话（原始符号: sidebarHoldsSession） */
  private sidebarHoldsSession(sessionId: string): boolean {
    const sidebar = this.sidebarComms;
    return sidebarHoldsSessionCheck(
      sessionId,
      sidebar && {
        hasChannelOnSession: (candidate) => sidebar.hasChannelOnSession(candidate),
        shownSessionId: this.sidebarChatShows?.(),
      },
      (key) => this.resolveTeleportedCopy(key),
    );
  }

  /** 侧栏当前会话 id 集合（原始符号: sidebarChatSessionIds） */
  private sidebarChatSessionIds(): string[] {
    const sidebar = this.sidebarComms;
    return sidebarChatSessionIdsFrom(
      sidebar && { sessionIdsWithChannels: sidebar.sessionIdsWithChannels(), shownSessionId: this.sidebarChatShows?.() },
    );
  }

  private broadcastIfSidebarChatSessionsChanged(): void {
    if (this.sidebarChatSessionIds().join(",") !== this.lastSentSidebarSessionIds) this.broadcastSessionStates();
  }

  /** 在侧栏中展示会话（原始符号: showSessionInSidebar） */
  showSessionInSidebar(sessionId: string, prompt: string | undefined): { startedInNewColumn: boolean; shownInSidebar: boolean } {
    this.activateInSidebar(sessionId, prompt);
    [...this.webviews].find((surface) => surface.comms === this.sidebarComms)?.reveal();
    if (prompt) vscode.window.showInformationMessage(ALREADY_OPEN_MESSAGE);
    return { startedInNewColumn: false, shownInSidebar: true };
  }

  /** 延迟投递的面板用量上报（panel 尚未建好时暂存）（原始符号: reportPendingPanelUsage） */
  private reportPendingPanelUsage(sessionId: string, panel: vscode.WebviewPanel): void {
    const pending = this.pendingPanelUsage.get(sessionId);
    if (!pending) return;
    this.pendingPanelUsage.delete(sessionId);
    this.panelComms.get(panel)?.reportSessionUsage(pending.eventName, pending.eventData, reportableSessionKey(sessionId));
  }

  /** 会话列表行点击的上报路由（原始符号: reportSessionListRowOpened） */
  reportSessionListRowOpened(sessionId: string, eventData: unknown): void {
    const resolved = this.resolveTeleportedCopy(sessionId);
    const panel = resolved !== void 0 ? this.sessionPanels.get(resolved) : void 0;
    if (!panel && resolved !== void 0 && this.tabRevivesInFlight.has(resolved)) {
      this.pendingPanelUsage.set(resolved, { eventName: "session_list_row_clicked", eventData });
      return;
    }
    const target = panel ? this.panelComms.get(panel) : this.sidebarComms;
    if (target) {
      target.reportSessionUsage("session_list_row_clicked", eventData, reportableSessionKey(resolved));
      return;
    }
    const pendingActivation = this.pendingSidebarActivation;
    if (!panel && resolved !== void 0 && pendingActivation && pendingActivation.sessionId === resolved)
      pendingActivation.usage = { eventName: "session_list_row_clicked", eventData };
  }

  /** 在侧栏激活会话（挂起至侧栏就绪）（原始符号: activateInSidebar） */
  activateInSidebar(sessionId: string, initialPrompt: string | undefined): PendingSidebarActivation {
    const pending: PendingSidebarActivation = {
      sessionId: this.resolveTeleportedCopy(sessionId),
      initialPrompt,
      parkedAt: Date.now(),
    };
    this.pendingSidebarActivation = pending;
    this.deliverPendingSidebarActivation();
    return pending;
  }

  clearPendingSidebarActivation(pending: PendingSidebarActivation): void {
    if (this.pendingSidebarActivation === pending) this.pendingSidebarActivation = void 0;
  }

  /** 侧栏就绪时投递挂起的激活（超时丢弃）（原始符号: deliverPendingSidebarActivation） */
  private deliverPendingSidebarActivation(): void {
    const pending = this.pendingSidebarActivation;
    const sidebar = this.sidebarComms;
    if (!pending || !sidebar) return;
    this.pendingSidebarActivation = void 0;
    if (Date.now() - pending.parkedAt > PENDING_SIDEBAR_ACTIVATION_MAX_AGE_MS) return;
    this.pendingSidebarUnreadClear = pending.sessionId !== void 0 ? { sessionKey: pending.sessionId, clearOnCommit: true } : void 0;
    sidebar.notifyActivateSession(pending.sessionId, pending.initialPrompt);
    if (pending.usage) sidebar.reportSessionUsage(pending.usage.eventName, pending.usage.eventData, reportableSessionKey(pending.sessionId));
  }

  /** 重开最近关闭的会话 tab（原始符号: reopenLastClosedSession） */
  async reopenLastClosedSession(): Promise<CreatePanelResult | undefined> {
    let candidate: ClosedSessionRecord | undefined;
    while (this.recentlyClosedSessions.length > 0) {
      const entry = this.recentlyClosedSessions.pop();
      if (entry && !this.sessionPanels.has(entry.sessionId)) {
        candidate = entry;
        break;
      }
    }
    this.updateLastClosedWasSessionContext();
    if (!candidate) {
      await this.claudeGroupStart;
      return;
    }
    if (candidate.fullEditor) return this.createPanel(candidate.sessionId, void 0, defaultFullEditorColumn(), void 0, true);
    const viewColumn = candidate.viewColumn;
    const groupExists = vscode.window.tabGroups.all.some((group) => group.viewColumn === viewColumn);
    return this.createPanel(candidate.sessionId, void 0, groupExists ? viewColumn : void 0);
  }

  private pushRecentlyClosedSession(sessionId: string, viewColumn: vscode.ViewColumn | undefined, fullEditor: boolean): void {
    // 原始符号: pushRecentlyClosedSession
    const existing = this.recentlyClosedSessions.findIndex((entry) => entry.sessionId === sessionId);
    if (existing !== -1) this.recentlyClosedSessions.splice(existing, 1);
    this.recentlyClosedSessions.push({ sessionId, viewColumn, fullEditor });
    if (this.recentlyClosedSessions.length > RECENTLY_CLOSED_SESSIONS_CAP) this.recentlyClosedSessions.shift();
    this.updateLastClosedWasSessionContext();
  }

  private updateLastClosedWasSessionContext(): void {
    void vscode.commands.executeCommand(
      "setContext",
      "claude-vscode.lastClosedWasSession",
      this.recentlyClosedSessions.length > 0,
    );
  }

  notifyToggleDictation(): void {
    for (const comms of this.allComms) comms.notifyToggleDictation();
  }

  /** Account & usage 对话框：单飞打开（原始符号: openAccountUsageInChat） */
  async openAccountUsageInChat(): Promise<void> {
    if (this.openAccountUsageInFlight) return this.openAccountUsageInFlight;
    this.openAccountUsageInFlight = this.doOpenAccountUsageInChat().finally(() => {
      this.openAccountUsageInFlight = void 0;
    });
    return this.openAccountUsageInFlight;
  }

  private chatSurfaces(): ChatSurface[] {
    return [...this.webviews].filter((surface) => surface.isChatSurface);
  }

  private async waitForChatSurfaces(timeoutMs: number = WAIT_CHAT_SURFACES_MS): Promise<ChatSurface[]> {
    const deadline = Date.now() + timeoutMs;
    let surfaces = this.chatSurfaces();
    while (surfaces.length === 0 && Date.now() < deadline) {
      await delay(100);
      surfaces = this.chatSurfaces();
    }
    return surfaces;
  }

  /** 优先复用、否则打开一个 chat surface（原始符号: pickOrOpenOneChatSurface = kAe(...)） */
  private readonly pickOrOpenOneChatSurface = createMemoizedSurfacePicker({
    pickExisting: () => this.pickOneChatSurface(this.chatSurfaces()),
    openAndPick: async () => {
      const tabs = this.claudeTabs();
      const tab = tabs.find((candidate) => candidate.isActive) ?? tabs.at(-1);
      if (tab) {
        await this.bringTabToFront(tab);
        const surface = this.pickOneChatSurface(await this.waitForChatSurfaces(WAIT_CHAT_SURFACES_AFTER_REVEAL_MS));
        if (surface) return surface;
      }
      await vscode.commands.executeCommand("claude-vscode.editor.openLast");
      return this.pickOneChatSurface(await this.waitForChatSurfaces());
    },
  });

  private async doOpenAccountUsageInChat(): Promise<void> {
    const at = Date.now();
    const target = await this.pickOrOpenOneChatSurface();
    if (!target) {
      this.output.error(
        "Account & Usage link: no Claude Code tab or sidebar opened in time, so the Account & usage dialog was not shown. Try the link again.",
      );
      return;
    }
    target.reveal();
    target.comms.notifyOpenAccountUsageDialog(at);
  }

  /** 插件安装链接 → 在 chat surface 打开插件对话框（原始符号: openPluginsDialogInChat） */
  async openPluginsDialogInChat(plugin: string | undefined, marketplace: string | undefined): Promise<void> {
    const invalid = this.deps.validatePluginInstallLink(plugin, marketplace); // 原始: pet(e, t)
    if (invalid !== void 0) {
      vscode.window.showErrorMessage(invalid);
      return;
    }
    let target: ChatSurface | undefined;
    try {
      target = await this.pickOrOpenOneChatSurface();
    } catch (error) {
      this.output.error(`Plugin install link: could not open a Claude Code tab or sidebar, so the plugin dialog was not shown: ${String(error)}`);
      return;
    }
    if (!target) {
      this.output.error(
        "Plugin install link: no Claude Code tab or sidebar opened in time, so the plugin dialog was not shown. Try the link again.",
      );
      return;
    }
    target.reveal();
    target.comms.notifyOpenPluginsDialog(plugin, marketplace);
  }

  /** 字体配置变化广播（原始符号: notifyFontConfigurationChange） */
  notifyFontConfigurationChange(): void {
    const fonts = readFontConfiguration();
    for (const comms of this.allComms) comms.notifyFontConfigurationChange(fonts);
  }

  /** 新通道注册后补发用量与总计（原始符号: reseedPanelUsage） */
  private reseedPanelUsage(comms: ChannelLike): Promise<void> {
    this.panelUsageRelay.seed(comms);
    this.refreshActiveSessionTotals();
    return Promise.resolve();
  }

  // -------------------------------------------------------------------------
  // 会话状态 / 未读
  // -------------------------------------------------------------------------

  /** 记录一个会话状态并广播（原始符号: updateSessionState） */
  private updateSessionState(sessionId: string, state: SessionState, title: string | undefined, author: ChannelLike | vscode.WebviewPanel): void {
    if (canStoreSessionState(this.sessionStates, sessionId))
      this.sessionStates.set(sessionId, { info: { sessionId, state, title }, author });
    this.broadcastSessionStates();
  }

  private refreshUnreadFromStore(): void {
    const keys = this.settings.getUnreadSessionKeys?.();
    if (keys === void 0) return;
    this.unreadSessionKeys.clear();
    for (const key of keys) this.unreadSessionKeys.add(key);
  }

  /** 视图可见时清未读（含 remote: 源会话键）（原始符号: clearSessionUnreadOnView） */
  private clearSessionUnreadOnView(sessionId: string): boolean {
    let cleared = this.setSessionUnread(sessionId, false);
    for (const [original, copyId] of this.remoteTeleports)
      if (copyId === sessionId) {
        const remoteKey = withRemotePrefix(original);
        if (remoteKey !== void 0) cleared = this.setSessionUnread(remoteKey, false) || cleared;
      }
    return cleared;
  }

  /** 设置/清除会话未读并广播（500 上限淘汰）（原始符号: setSessionUnread） */
  private setSessionUnread(sessionKey: string, unread: boolean): boolean {
    if (!isValidSessionKeyInput(sessionKey) || (unread !== true && unread !== false)) return false;
    if (unread) {
      for (const [, pending] of this.pendingRestoreUnreadClear)
        if (pending.sessionKey === sessionKey) pending.clearOnCommit = false;
      if (this.pendingSidebarUnreadClear?.sessionKey === sessionKey) this.pendingSidebarUnreadClear.clearOnCommit = false;
    }
    const before = new Set(this.unreadSessionKeys);
    this.refreshUnreadFromStore();
    const storeChanged = before.size !== this.unreadSessionKeys.size || [...this.unreadSessionKeys].some((key) => !before.has(key));
    if (this.unreadSessionKeys.has(sessionKey) === unread) {
      if (storeChanged) {
        for (const comms of this.allComms) comms.refreshTabIcon();
        this.broadcastSessionStates();
        return true;
      }
      return false;
    }
    if (unread) {
      while (this.unreadSessionKeys.size >= MAX_UNREAD_SESSION_KEYS) {
        const oldest = this.unreadSessionKeys.values().next().value;
        if (oldest === void 0) break;
        this.unreadSessionKeys.delete(oldest);
      }
      this.unreadSessionKeys.add(sessionKey);
    } else {
      this.unreadSessionKeys.delete(sessionKey);
    }
    this.settings.setUnreadSessionKeys?.([...this.unreadSessionKeys]).catch((error) => {
      this.output.error(`Failed to persist unread marks: ${error}`);
    });
    for (const comms of this.allComms) comms.refreshTabIcon();
    this.broadcastSessionStates();
    return true;
  }

  /** 会话改名广播 + 状态同步（原始符号: handleSessionRenamed） */
  private handleSessionRenamed(sessionId: string, title: unknown, reportingComms: ChannelLike, suppressCliEcho = false): void {
    if (typeof title !== "string") return;
    const normalized = truncateTitle(title);
    this.broadcastSessionRenamed(this.allComms, sessionId, normalized, reportingComms, suppressCliEcho);
    const existing = this.sessionStates.get(sessionId);
    if (existing && existing.info.title !== normalized) {
      this.sessionStates.set(sessionId, { ...existing, info: { ...existing.info, title: normalized } });
      this.broadcastSessionStates();
    }
  }

  /** 改名扩散：所有通道收通知，非上报方再落到 CLI（原始符号: _et） */
  private broadcastSessionRenamed(
    comms: Iterable<ChannelLike>,
    sessionId: string,
    title: string,
    reportingComms: ChannelLike,
    suppressCliEcho: boolean,
  ): void {
    // 原始符号: _et
    for (const target of comms) {
      target.sendSessionRenamed(sessionId, title);
      if (target !== reportingComms && !suppressCliEcho) target.renameSessionOnCli(sessionId, title);
    }
  }

  // -------------------------------------------------------------------------
  // 活跃 panel / tab 命令支撑
  // -------------------------------------------------------------------------

  private activePanelSessionId(): string | undefined {
    for (const [sessionId, panel] of this.sessionPanels) if (panel.active) return sessionId;
    return;
  }

  /** tab 命令目标解析；未完成绑定时提示并返回 "handled"（原始符号: resolveTabCommandTarget） */
  private resolveTabCommandTarget(): string | undefined | "handled" {
    const sessionId = this.activePanelSessionId();
    if (sessionId !== void 0) {
      const panel = this.sessionPanels.get(sessionId);
      if (panel !== void 0 && this.panelBindingConfirmed.get(panel) !== true) {
        vscode.window.showInformationMessage("This session tab is still connecting — try again in a moment.");
        return "handled";
      }
    }
    return sessionId;
  }

  /** 原始符号: markActiveSessionUnread */
  markActiveSessionUnread(): boolean {
    const sessionId = this.resolveTabCommandTarget();
    if (sessionId === "handled") return true;
    if (!sessionId) return false;
    this.setSessionUnread(sessionId, true);
    return true;
  }

  /** 原始符号: renameActiveSessionTab */
  async renameActiveSessionTab(): Promise<boolean> {
    const sessionId = this.resolveTabCommandTarget();
    if (sessionId === "handled") return true;
    if (!sessionId) return false;
    if (stripRemotePrefixOf(sessionId) !== void 0) {
      vscode.window.showInformationMessage("This session tab cannot be renamed until it finishes opening.");
      return true;
    }
    const panel = this.sessionPanels.get(sessionId);
    const comms = panel ? this.panelComms.get(panel) : void 0;
    if (!comms) return false;
    const title = await vscode.window.showInputBox({
      prompt: "Rename session tab",
      value: this.sessionStates.get(sessionId)?.info.title ?? truncateTitle((await comms.sessionTitleOnDisk(sessionId)) ?? ""),
      validateInput: (value) => (value.trim() ? void 0 : "Enter a session name"),
    });
    if (title === void 0) return true;
    try {
      const { skipped } = await comms.renameSession(sessionId, title.trim(), true);
      if (skipped) {
        this.output.info(`Rename session tab skipped: no readable transcript for ${sessionId}`);
        vscode.window.showInformationMessage("This session could not be renamed.");
      }
    } catch (error) {
      this.output.error(`Failed to rename session tab: ${error}`);
      vscode.window.showInformationMessage("This session could not be renamed.");
    }
    return true;
  }

  /** 原始符号: addActiveSessionTabToGroup */
  async addActiveSessionTabToGroup(): Promise<boolean> {
    const sessionId = this.resolveTabCommandTarget();
    if (sessionId === "handled") return true;
    if (!sessionId) return false;
    const archivedMessage = "This session is archived. Unarchive it to add it to a group.";
    if (this.settings.getArchivedSessionIds().includes(sessionId)) {
      vscode.window.showInformationMessage(archivedMessage);
      return true;
    }
    const teleportOrigin = await this.teleportOriginOf(sessionId);
    const groups = this.settings.getSessionGroups();
    const items: GroupPickItem[] = [
      ...groupQuickPickItems(groups, resolveGroupTarget(groups, sessionId, teleportOrigin)),
      { label: "New group…", create: true },
    ];
    const pick = await vscode.window.showQuickPick(items, { placeHolder: "Add this session tab to a group" });
    if (!pick) return true;
    let newGroupName: string | undefined;
    if (pick.create === true) {
      newGroupName = await vscode.window.showInputBox({ prompt: "New group name", value: "New group" });
      if (newGroupName === void 0) return true;
    }
    if (this.settings.getArchivedSessionIds().includes(sessionId)) {
      vscode.window.showInformationMessage(archivedMessage);
      return true;
    }
    const current = this.settings.getSessionGroups();
    const next = applyGroupPick(current, resolveGroupTarget(current, sessionId, teleportOrigin), pick, newGroupName);
    if (next !== current) this.persistGroupsFromHost(next);
    return true;
  }

  private async teleportOriginOf(sessionId: string): Promise<string | undefined> {
    if (stripRemotePrefixOf(sessionId) !== void 0) return;
    const panel = this.sessionPanels.get(sessionId);
    return (panel ? this.panelComms.get(panel) : void 0)?.teleportOriginOf(sessionId);
  }

  /** 活跃 panel 变化：更新 activeSessionId 与未读清除（原始符号: setActivePanel） */
  private setActivePanel(panel: vscode.WebviewPanel, clearUnread: boolean): void {
    for (const [sessionId, bound] of this.sessionPanels)
      if (bound === panel) {
        this.activeSessionId = sessionId;
        if (
          !(
            clearUnread &&
            (this.panelBindingConfirmed.get(panel) ?? false) &&
            this.pendingRestoreUnreadClear.get(panel)?.sessionKey !== sessionId &&
            this.clearSessionUnreadOnView(sessionId)
          )
        )
          this.broadcastSessionStates();
        this.refreshActiveSessionTotals();
        return;
      }
  }

  private refreshActiveSessionTotals(): void {
    const sessionId = this.activeSessionId;
    if (sessionId === void 0) return;
    const panel = this.sessionPanels.get(sessionId);
    (panel ? this.panelComms.get(panel) : void 0)?.refreshSessionTotals(sessionId);
  }

  private broadcastPanelUsage(usage: PanelUsageWindows): void {
    this.panelUsageRelay.broadcast(this.allComms, usage);
  }

  private broadcastSessionArchiveChanged(origin: ChannelLike, sessionId: string, archived: boolean): void {
    for (const surface of this.webviews)
      if (!surface.isChatSurface && surface.comms !== origin) surface.comms.sendSessionArchiveChanged(sessionId, archived);
  }

  // -------------------------------------------------------------------------
  // live registry / 用量 / 总计
  // -------------------------------------------------------------------------

  /** 启动活跃进程注册表（原始符号: startLiveRegistry） */
  private startLiveRegistry(workspaceDir: string): void {
    this.liveRegistry.addProjectDirs([workspaceDir]);
    if (this.liveRegistryStarted) return;
    this.liveRegistryStarted = true;
    this.watchLiveRegistryDirectory();
    this.liveRegistry.start();
  }

  /** 注册表目录删除监视（原始符号: watchLiveRegistryDirectory） */
  private watchLiveRegistryDirectory(): void {
    // 配置主目录每次迁移都会重挂,旧的必须显式退订,否则每个已废弃目录留一个常驻 watcher
    this.liveRegistryWatcher?.dispose();
    this.liveRegistryWatcher = new DebouncedWatcher(vscode, {
      base: vscode.Uri.file(this.liveRegistry.directory),
      pattern: "*.json",
      debounceMs: 150,
      events: { delete: true },
      onEvent: () => this.liveRegistry.notifyChanged(),
      onError: (error) => this.output.debug(`live session registry watcher: ${String(error)}`),
    });
  }

  /** 全量广播会话状态 + tab 记忆 + 用量 + 角标（原始符号: broadcastSessionStates） */
  private broadcastSessionStates(): void {
    const infos = Array.from(this.sessionStates.values(), (state) => state.info);
    const panelSessionIds = Array.from(this.sessionPanels.keys());
    this.reconcileRememberedTabSessions();
    const rememberedIds = this.reportableRememberedTabSessions().map((entry) => entry.sessionId);
    panelSessionIds.push(...rememberedIds);
    this.lastReportedRememberedKey = rememberedIds.join(",");
    this.persistPanelSessions();
    const unreadKeys = Array.from(this.unreadSessionKeys);
    for (const [original, copyId] of this.remoteTeleports) {
      const remoteKey = withRemotePrefix(original);
      if (remoteKey !== void 0 && this.sessionPanels.has(copyId) && !this.sessionPanels.has(remoteKey)) panelSessionIds.push(remoteKey);
    }
    const reported = new Set(panelSessionIds);
    const liveElsewhere = this.liveElsewhereSessions.filter((session) => !reported.has(session.sessionId));
    const sidebar = this.sidebarComms;
    const sidebarChatIds = this.sidebarChatSessionIds();
    this.lastSentSidebarSessionIds = sidebarChatIds.join(",");
    for (const comms of this.allComms)
      comms.sendSessionStates(infos, this.activeSessionId, panelSessionIds, unreadKeys, liveElsewhere, comms === sidebar ? void 0 : sidebarChatIds);
    this.broadcastActiveSessionTotals();
    this.updateSessionListBadge(infos);
  }

  private keepSessionTotals(sessionId: string, totals: unknown): void {
    if (this.sessionTotals.keep(sessionId, totals) && sessionId === this.activeSessionId) this.broadcastActiveSessionTotals();
  }

  private forgetSessionTotals(): void {
    if (this.sessionTotals.clear()) this.broadcastActiveSessionTotals();
  }

  private broadcastActiveSessionTotals(): void {
    const totals = this.sessionTotals.activeFor(this.activeSessionId);
    for (const comms of this.allComms) comms.sendActiveSessionTotals(totals);
  }

  private claudeTabs(): vscode.Tab[] {
    return vscode.window.tabGroups.all.flatMap((group) => group.tabs.filter(isClaudePanelTab));
  }

  /** tab 记忆与当前 tab/panel 对账（原始符号: reconcileRememberedTabSessions） */
  private reconcileRememberedTabSessions(force = false): void {
    const openTabLabels = this.claudeTabs().map((tab) => tab.label);
    if (!force && openTabLabels.length === 0) return;
    this.rememberedTabSessions = retainRememberedForOpenTabs(this.rememberedTabSessions, openTabLabels, new Set(this.sessionPanels.keys()));
    this.rememberedTabSessions = dropUnconfirmedInferred(
      this.rememberedTabSessions,
      openTabLabels,
      Array.from(this.panelComms.keys(), (comms) => comms.title),
    );
  }

  private reportableRememberedTabSessions(): RememberedTabSession[] {
    return selectReportableRememberedSessions(
      this.rememberedTabSessions,
      this.claudeTabs().map((tab) => tab.label),
      Array.from(this.panelComms.keys(), (comms) => comms.title),
    );
  }

  /** tab 饰带变化（原始符号: onRibbonChanged） */
  private onRibbonChanged(fromTabsEvent: boolean): void {
    this.reconcileRememberedTabSessions(fromTabsEvent);
    this.inferTabBindings();
    if (this.reportableRememberedTabSessions().map((entry) => entry.sessionId).join(",") !== this.lastReportedRememberedKey)
      this.broadcastSessionStates();
    else this.persistPanelSessions();
  }

  private noteListedSessions(sessions: ListedSession[]): void {
    this.listedSessions = new Map(sessions.map((session) => [session.id, session]));
    this.reconcileRememberedTabSessions();
    this.inferTabBindings();
  }

  /** 从列表标题推断 tab 绑定（原始符号: inferTabBindings） */
  private inferTabBindings(): void {
    const openTabLabels = this.claudeTabs().map((tab) => tab.label);
    if (openTabLabels.length === 0 || this.listedSessions.size === 0) return;
    const knownTitles = [
      ...Array.from(this.panelComms.keys(), (comms) => comms.title),
      ...this.rememberedTabSessions.map((entry) => entry.title),
    ];
    const alreadyKnown = new Set([...this.sessionPanels.keys(), ...this.rememberedTabSessions.map((entry) => entry.sessionId)]);
    const candidates = Array.from(this.listedSessions.values(), (session) => ({
      sessionId: session.id,
      titles: session.firstPrompt === void 0 || session.firstPrompt === session.title ? [session.title] : [session.title, session.firstPrompt],
    }));
    const inferred = inferRememberedTabSessions(openTabLabels, knownTitles, candidates, alreadyKnown);
    if (inferred.length > 0) {
      this.rememberedTabSessions.push(...inferred);
      this.broadcastSessionStates();
    }
  }

  /** tab 记录持久化（panel + 记忆表）（原始符号: persistPanelSessions） */
  private persistPanelSessions(): void {
    const records: RememberedTabSession[] = [];
    for (const [sessionId, panel] of this.sessionPanels)
      if (isPlainSessionKey(sessionId))
        records.push({ sessionId, title: panel.title, fullEditor: this.panelFullEditor.get(panel) });
    records.push(...this.rememberedTabSessions);
    const serialized = JSON.stringify(records);
    if (serialized === this.lastPersistedPanelSessions) return;
    this.lastPersistedPanelSessions = serialized;
    this.settings.setPanelTabSessions?.(records).catch((error) => {
      this.output.error(`Failed to persist the tab record: ${error}`);
    });
  }

  /** 让一个被记住的 tab 重新可见（原始符号: revealRememberedTab） */
  private async revealRememberedTab(entry: RememberedTabSession): Promise<boolean> {
    const tabs = this.claudeTabs();
    const index = findRememberedTabIndex(
      tabs.map((tab) => ({ label: tab.label, viewColumn: tab.group.viewColumn, isActive: tab.isActive })),
      Array.from(this.panelComms.keys(), (comms) => ({ title: comms.title, viewColumn: comms.viewColumn, visible: comms.visible })),
      entry.title,
    );
    const tab = index === void 0 ? void 0 : tabs[index];
    return tab ? this.bringTabToFront(tab) : false;
  }

  /** 把 tab 调到前台（先聚焦列，再按序号打开）（原始符号: bringTabToFront） */
  private async bringTabToFront(tab: vscode.Tab): Promise<boolean> {
    const focusCommand = FOCUS_EDITOR_GROUP_COMMANDS[tab.group.viewColumn - 1];
    if (focusCommand === void 0) return false;
    try {
      await vscode.commands.executeCommand(focusCommand);
      const tabIndex = tab.group.tabs.indexOf(tab);
      if (tabIndex < 0) return false;
      await vscode.commands.executeCommand("workbench.action.openEditorAtIndex", tabIndex);
      for (let waited = 0; !tab.isActive && waited < 1000; waited += 50) await delay(50);
      return tab.isActive;
    } catch (error) {
      this.output.debug(`reveal restored session tab failed: ${String(error)}`);
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // 丢失 tab 恢复（watchForLostTabs 一族；启发式在 lostTabRecovery.ts）
  // -------------------------------------------------------------------------

  /**
   * 扩展重启后观察 Claude tab 是否失联（原始符号: watchForLostTabs）。
   * 返回停止观察的句柄（由 activate 挂到 subscriptions）。
   */
  watchForLostTabs(restartKind: RestartKind, anotherBuildOpensTabs: boolean): { dispose(): void } | undefined {
    if (restartKind === "reload" || restartKind === "untracked" || anotherBuildOpensTabs) {
      const reason = anotherBuildOpensTabs
        ? "another installed Claude Code build opens these tabs"
        : restartKind === "reload"
          ? "the window was reloaded or just opened"
          : "this VS Code build does not report a window session ID, so an extension restart cannot be told apart from a window reload";
      this.output.debug(`Not checking for Claude Code tabs left unresponsive by an extension restart: ${reason}`);
      return;
    }
    this.output.debug(
      `Checking for Claude Code tabs left unresponsive by an extension restart (${restartKind === "restart" ? "restart confirmed" : `could not confirm this was an extension restart, so waiting ${LOST_TAB_WAIT_MS.unknown / 1000} s instead of ${LOST_TAB_WAIT_MS.restart / 1000} s before replacing a tab`})`,
    );
    this.lostTabClock = new LostTabClock(LOST_TAB_WAIT_MS[restartKind]);
    this.restartConfirmed = restartKind === "restart";
    this.notingOpenTabs = true;
    this.noteOpenTabs();
    const onTabGroups = vscode.window.tabGroups.onDidChangeTabGroups(this.onTabsChangedWhileWatching);
    const onTabs = vscode.window.tabGroups.onDidChangeTabs(this.onTabsChangedWhileWatching);
    const stopNotingTimer = setTimeout(this.stopNotingOpenTabs, 10000);
    this.lostTabWatch = {
      dispose: () => {
        this.pauseLostTabChecks();
        clearTimeout(stopNotingTimer);
        clearTimeout(this.lostTabEndCheck);
        this.lostTabEndCheck = void 0;
        onTabGroups.dispose();
        onTabs.dispose();
        this.lostTabClock = void 0;
      },
    };
    this.updateLostTabChecks();
    return this.lostTabWatch;
  }

  private noteOpenTabs(): void {
    for (const tab of this.claudeTabs()) this.labelsFromBeforeActivation.add(tab.label);
  }

  private readonly onTabsChangedWhileWatching = () => {
    if (this.notingOpenTabs) this.noteOpenTabs();
    const openKeys = new Set(this.claudeTabs().map((tab) => `${tab.group.viewColumn}\x00${tab.label}`));
    for (const key of this.lostTabTries.keys()) if (!openKeys.has(key)) this.lostTabTries.delete(key);
    this.updateLostTabChecks();
  };

  private readonly stopNotingOpenTabs = () => {
    this.notingOpenTabs = false;
    if (this.labelsFromBeforeActivation.size === 0) {
      this.stopWatchingForLostTabs("no Claude Code tab was open");
      return;
    }
    this.updateLostTabChecks();
  };

  private readonly updateLostTabChecks = () => {
    if (this.lostTabClock === void 0) return;
    if (
      !this.unshownSelectedClaudeTabs().some(
        ({ viewColumn, label }) => this.labelsFromBeforeActivation.has(label) && !this.lostTabIsGivenUp(viewColumn, label),
      )
    )
      this.pauseLostTabChecks();
    else if (this.lostTabTimer === void 0) this.lostTabTimer = setInterval(this.checkForLostTabs, 1000);
    if (!this.notingOpenTabs && this.lostTabEndCheck === void 0 && !this.anyLostTabMayRemain())
      this.lostTabEndCheck = setTimeout(this.endWatchIfNoLostTabs, 2000);
  };

  private pauseLostTabChecks(): void {
    if (this.lostTabTimer === void 0) return;
    clearInterval(this.lostTabTimer);
    this.lostTabTimer = void 0;
    this.lostTabClock?.forget();
  }

  private readonly endWatchIfNoLostTabs = () => {
    this.lostTabEndCheck = void 0;
    if (!this.anyLostTabMayRemain()) this.stopWatchingForLostTabs("no Claude Code tab is left to reopen");
  };

  private anyLostTabMayRemain(): boolean {
    return anyLostTabMayRemain(
      this.claudeTabs().map((tab) => ({ viewColumn: tab.group.viewColumn, label: tab.label })),
      Array.from(this.panelComms.keys(), (comms) => ({ title: comms.title, viewColumn: comms.viewColumn })),
      this.labelsFromBeforeActivation,
      (viewColumn, label) => this.lostTabIsGivenUp(viewColumn, label),
    );
  }

  private stopWatchingForLostTabs(reason: string): void {
    if (this.lostTabClock === void 0) return;
    this.output.debug(`Stopped checking for Claude Code tabs left unresponsive by an extension restart: ${reason}`);
    this.lostTabWatch?.dispose();
  }

  /** 反序列化 panel 时判定 setup 参数（原始符号: restoredTabSetup） */
  restoredTabSetup(state: unknown, label: string): { fullEditor: boolean; openSession: string | undefined } {
    return restoredTabSetupFor(
      state,
      label,
      this.rememberedTabSessions,
      new Set(this.sessionPanels.keys()),
      this.claudeTabs().map((tab) => tab.label),
      Array.from(this.panelComms.keys(), (comms) => comms.title),
    );
  }

  /** VSCode 自己恢复了 tab（原始符号: notePanelRevived） */
  notePanelRevived(): void {
    this.panelRevivals++;
    if (!this.restartConfirmed) this.stopWatchingForLostTabs("VS Code restored a Claude Code tab");
    queueMicrotask(this.updateLostTabChecks);
  }

  private unshownSelectedClaudeTabs(): ClaudeTabRef[] {
    return unshownSelectedClaudeTabs(
      vscode.window.tabGroups.all.map((group) => ({
        viewColumn: group.viewColumn,
        selectedClaudeTab: group.activeTab && isClaudePanelTab(group.activeTab) ? group.activeTab.label : void 0,
      })),
      Array.from(this.panelComms.keys(), (comms) => ({ title: comms.title, viewColumn: comms.viewColumn, visible: comms.visible })),
    );
  }

  private readonly checkForLostTabs = () => {
    if (this.reopeningLostTabs || this.lostTabClock === void 0) return;
    const now = Date.now();
    const lost = this.lostTabClock.check(this.unshownSelectedClaudeTabs(), now).filter(({ viewColumn, label }) => {
      if (this.lostTabIn(viewColumn, label) === void 0) return false;
      const record = this.lostTabTriesLeft(viewColumn, label);
      return record !== void 0 && shouldTryLostTabReopen(record, now, vscode.window.state.focused);
    });
    if (lost.length === 0) return;
    this.output.debug(`Claude Code tabs still unresponsive after the wait, in editor groups: ${lost.map((tab) => tab.viewColumn).join(", ")}`);
    this.reopeningLostTabs = true;
    this.reopenLostTabs(lost, this.panelRevivals).finally(() => {
      this.reopeningLostTabs = false;
      this.updateLostTabChecks();
    });
  };

  /** 逐个重开丢失 tab（先等命令系统就绪）（原始符号: reopenLostTabs） */
  private async reopenLostTabs(lost: ClaudeTabRef[], revivalsAtStart: number): Promise<void> {
    await vscode.commands.getCommands(true).then(
      () => delay(0),
      () => delay(0),
    );
    for (const { viewColumn, label } of lost)
      try {
        await this.reopenLostTabIn(viewColumn, label, revivalsAtStart);
      } catch (error) {
        this.output.error(
          `The Claude Code tab in editor group ${viewColumn} stopped responding and could not be reopened. Close it and reopen the conversation from the session list. Error: ${String(error)}`,
        );
      }
  }

  private lostTabIn(viewColumn: number, label: string): vscode.Tab | undefined {
    if (
      this.lostTabClock === void 0 ||
      !this.labelsFromBeforeActivation.has(label) ||
      !this.unshownSelectedClaudeTabs().some((candidate) => candidate.viewColumn === viewColumn && candidate.label === label)
    )
      return;
    return vscode.window.tabGroups.all.find((group) => group.viewColumn === viewColumn)?.activeTab;
  }

  private lostTabIsGivenUp(viewColumn: number | undefined, label: string): boolean {
    const key = `${viewColumn}\x00${label}`;
    const record = this.lostTabTries.get(key);
    return record !== void 0 && isLostTabTryExhausted(record);
  }

  private lostTabTriesLeft(viewColumn: number, label: string): LostTabTries | undefined {
    const key = `${viewColumn}\x00${label}`;
    const record = this.lostTabTries.get(key) ?? createLostTabTries();
    this.lostTabTries.set(key, record);
    return isLostTabTryExhausted(record) ? void 0 : record;
  }

  /** 单个丢失 tab 的替换执行（原始符号: reopenLostTabIn） */
  private async reopenLostTabIn(viewColumn: number, label: string, revivalsAtStart: number): Promise<void> {
    const record = this.lostTabTriesLeft(viewColumn, label);
    if (record === void 0 || this.lostTabIn(viewColumn, label) === void 0) return;
    const findTab = () => this.lostTabIn(viewColumn, label);
    let oldTabClosed = true;
    const outcome = await runLostTabRecovery(
      {
        findTab,
        target: () =>
          replacementTargetForLabel(
            label,
            this.claudeTabs().map((tab) => tab.label),
            Array.from(this.panelComms.keys(), (comms) => comms.title),
            this.rememberedTabSessions,
            new Set(this.sessionPanels.keys()),
          ),
        waitForRelease: (sessionId) => {
          const timeoutMs = releaseWaitTimeoutMs(record); // 原始: ttt(r)
          return pollUntilReleased(() => this.liveRegistry.heldByAnotherProcess(sessionId), timeoutMs === void 0 ? {} : { timeoutMs });
        },
        sessionOpenHere: (sessionId) =>
          this.sessionPanels.has(sessionId) ||
          [...this.allComms].some((comms) => comms.hasChannelOnSession(sessionId)) ||
          this.sidebarHoldsSession(sessionId),
        dropRecord: (sessionId) => {
          const dropped = this.rememberedTabSessions.filter((entry) => entry.sessionId === sessionId);
          this.rememberedTabSessions = this.rememberedTabSessions.filter((entry) => entry.sessionId !== sessionId);
          return () => {
            this.rememberedTabSessions = reinsertRememberedTabSessions(
              this.rememberedTabSessions,
              dropped,
              new Set(this.sessionPanels.keys()),
            );
            this.broadcastSessionStates();
          };
        },
        openReplacement: async (sessionId, fullEditor) => {
          record.reopens++;
          const { createdPanel } = await this.createPanel(
            sessionId,
            void 0,
            viewColumn as vscode.ViewColumn,
            void 0,
            fullEditor,
            false,
            true,
            this.restartConfirmed,
          );
          return createdPanel;
        },
        revivals: () => this.panelRevivals,
        pinIfTabWasPinned: async (tab) => {
          if (tab.isPinned && tab.group.isActive)
            await vscode.commands.executeCommand("workbench.action.pinEditor").then(
              void 0,
              () => {
                return;
              },
            );
        },
        discard: (panel) => {
          this.discardedReplacements.add(panel);
          panel.dispose();
        },
        close: async (tab) => {
          const closed = await vscode.window.tabGroups.close(tab, true).then(
            void 0,
            () => false,
          );
          if (!closed) {
            oldTabClosed = false;
            this.output.warn(
              `Opened a new Claude Code tab in editor group ${viewColumn} to replace the one that stopped responding, but could not close the old tab. Close it yourself; it is the one that does not respond.`,
            );
          }
        },
      },
      revivalsAtStart,
    );
    const heldBeforeThisRound = record.heldRounds > 0;
    noteLostTabOutcome(record, outcome, Date.now());
    switch (outcome) {
      case "reopened":
      case "reopened as new":
        if (oldTabClosed) this.lostTabTries.delete(`${viewColumn}\x00${label}`);
        this.output.info(
          outcome === "reopened"
            ? `The Claude Code tab in editor group ${viewColumn} stopped responding, so its conversation was reopened in a new tab.`
            : `The Claude Code tab in editor group ${viewColumn} stopped responding and had no saved conversation, so it was replaced with a new, empty one.`,
        );
        return;
      case "left alone":
        this.output.info(
          `The Claude Code tab in editor group ${viewColumn} stopped responding, and Claude Code could not tell which conversation it showed. Close it and reopen the conversation from the session list.`,
        );
        return;
      case "still held":
        if (!heldBeforeThisRound)
          this.output.info(
            `The Claude Code tab in editor group ${viewColumn} stopped responding. Its conversation is still in use elsewhere, for example in another VS Code window, or a reply to it is still being written. When the conversation is free, Claude Code replaces this tab while it is selected and this window is focused.`,
          );
        return;
      case "revived meanwhile":
        this.output.debug(
          `VS Code restored a Claude Code tab, so the unresponsive tab in editor group ${viewColumn} was left as it is. Any replacement already opened for it was closed.`,
        );
        return;
      case "no longer lost":
        if (isLostTabTryExhausted(record))
          this.output.info(
            `Stopped trying to reopen the Claude Code tab in editor group ${viewColumn}. If it still does not respond, close it and reopen the conversation from the session list.`,
          );
        return;
    }
  }

  // -------------------------------------------------------------------------
  // 角标 / panel 创建
  // -------------------------------------------------------------------------

  /** 会话列表角标：等待输入的会话数（原始符号: updateSessionListBadge） */
  private updateSessionListBadge(infos: { state: SessionState }[]): void {
    if (!this.sessionListView) return;
    const waiting = infos.filter((info) => info.state === "waiting_input").length;
    this.sessionListView.badge =
      waiting > 0
        ? { tooltip: `${waiting} session${waiting > 1 ? "s" : ""} waiting for input`, value: waiting }
        : { value: 0, tooltip: "" };
  }

  /**
   * 创建（或复用）一个编辑器 panel（原始符号: createPanel）。
   * 已在 panel/侧栏/记忆 tab 中打开时路由到对应出口。
   */
  async createPanel(
    sessionId: string | undefined,
    initialPrompt: string | undefined,
    viewColumn: vscode.ViewColumn | undefined,
    groupBy?: string,
    fullEditor?: unknown,
    focusInput?: boolean,
    preserveFocus?: boolean,
    reopenedAfterRestart = false,
  ): Promise<CreatePanelResult> {
    sessionId = this.resolveTeleportedCopy(sessionId);
    if (sessionId) {
      const existing = this.sessionPanels.get(sessionId);
      if (existing) {
        existing.reveal();
        if (initialPrompt) vscode.window.showInformationMessage(ALREADY_OPEN_MESSAGE);
        return { startedInNewColumn: false };
      }
      if (this.sidebarHoldsSession(sessionId)) return this.showSessionInSidebar(sessionId, initialPrompt);
      const remembered = this.rememberedTabSessions.find((entry) => entry.sessionId === sessionId);
      if (remembered) {
        const revivalKey = sessionId;
        this.tabRevivesInFlight.add(revivalKey);
        this.revealRememberedTab(remembered).then((revealed) => {
          this.tabRevivesInFlight.delete(revivalKey);
          if (!revealed) {
            this.rememberedTabSessions = this.rememberedTabSessions.filter((entry) => entry !== remembered);
            this.createPanel(sessionId, initialPrompt, viewColumn, groupBy, fullEditor, focusInput).then(
              (result) => {
                if (result.startedInNewColumn) void this.lockEditorGroupsIfConfigured();
              },
              (error) => {
                this.output.error(`Could not open session ${sessionId} in an editor tab: ${error}. Try opening the session again.`);
              },
            );
          } else if (initialPrompt) {
            vscode.window.showInformationMessage(ALREADY_OPEN_MESSAGE);
          }
        });
        return { startedInNewColumn: false };
      }
    }
    let startedInNewColumn = false;
    let targetColumn: vscode.ViewColumn;
    if (viewColumn !== void 0) {
      targetColumn = viewColumn;
    } else {
      const groups = vscode.window.tabGroups.all.map(summarizeTabGroup);
      const usedColumns = [...this.panelComms.keys()].flatMap((comms) =>
        comms.viewColumn === void 0 ? [] : [comms.viewColumn],
      );
      let choice = chooseColumnForNewPanel(groups, usedColumns) ?? chooseColumnNearExisting(groups, usedColumns);
      if (!choice) {
        choice = await this.startClaudeGroup();
        const revivedPanel = sessionId !== void 0 ? this.sessionPanels.get(sessionId) : void 0;
        if (revivedPanel) {
          revivedPanel.reveal();
          if (initialPrompt) vscode.window.showInformationMessage(ALREADY_OPEN_MESSAGE);
          return { startedInNewColumn: false };
        }
        if (sessionId !== void 0 && this.sidebarHoldsSession(sessionId)) return this.showSessionInSidebar(sessionId, initialPrompt);
      }
      targetColumn = choice?.viewColumn ?? vscode.ViewColumn.Active;
      startedInNewColumn = choice?.startsClaudeGroup ?? false;
    }
    const listedTitle =
      sessionId === void 0 ? void 0 : (this.listedSessions.get(sessionId)?.title ?? this.sessionStates.get(sessionId)?.info.title);
    const panel = vscode.window.createWebviewPanel(
      "claudeVSCodePanel",
      truncateTitle(shortenTabTitle(listedTitle)),
      preserveFocus === true ? { viewColumn: targetColumn, preserveFocus } : targetColumn,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        enableFindWidget: true,
        localResourceRoots: [
          vscode.Uri.joinPath(this.extensionUri, "webview"),
          vscode.Uri.joinPath(this.extensionUri, "resources"),
        ],
      },
    );
    const fullEditorFlag = toStrictBoolean(fullEditor);
    if (!sessionId && groupBy) this.pendingGroupByPanel.set(panel, groupBy);
    this.setupPanel(panel, sessionId, initialPrompt, fullEditorFlag, focusInput === true, reopenedAfterRestart);
    if (sessionId) {
      this.sessionPanels.set(sessionId, panel);
      this.reportPendingPanelUsage(sessionId, panel);
      this.panelBindingConfirmed.set(panel, true);
      this.pendingRestoreUnreadClear.set(panel, { sessionKey: sessionId, clearOnCommit: true });
      this.broadcastSessionStates();
    }
    return { startedInNewColumn, createdPanel: panel };
  }

  /** 新建锁定编辑器组（原始符号: startClaudeGroup） */
  private startClaudeGroup(): Promise<{ viewColumn: vscode.ViewColumn; startsClaudeGroup: boolean } | undefined> {
    if (this.claudeGroupStart) return this.claudeGroupStart;
    const started = (async () => {
      try {
        await vscode.commands.executeCommand(
          vscode.workspace.getConfiguration("workbench.editor").get("openSideBySideDirection") === "down"
            ? "workbench.action.newGroupBelow"
            : "workbench.action.newGroupRight",
        );
      } catch (error) {
        this.output.warn(
          `Could not create a new editor group for Claude: ${error}. Claude opens in the active editor group instead, and that group is not locked.`,
        );
        return;
      }
      return startClaudeGroupColumn(vscode.window.tabGroups.all.map(summarizeTabGroup));
    })();
    this.claudeGroupStart = started;
    const clear = () => {
      if (this.claudeGroupStart === started) this.claudeGroupStart = void 0;
    };
    started.then(clear, clear);
    return started;
  }

  /** serializer 恢复后登记 panel ↔ 会话（原始符号: registerPanelSession） */
  registerPanelSession(sessionId: string, panel: vscode.WebviewPanel): void {
    this.sessionPanels.set(sessionId, panel);
    this.reportPendingPanelUsage(sessionId, panel);
    this.panelBindingConfirmed.set(panel, true);
    this.pendingRestoreUnreadClear.set(panel, { sessionKey: sessionId, clearOnCommit: true });
    this.broadcastSessionStates();
  }

  /** 初始分组归属（pendingGroupByPanel → session groups）（原始符号: assignPendingGroup） */
  private assignPendingGroup(panel: vscode.WebviewPanel, sessionId: string): void {
    const groupId = this.pendingGroupByPanel.get(panel);
    if (groupId === void 0) return;
    this.pendingGroupByPanel.delete(panel);
    const groups = this.settings.getSessionGroups();
    const next = addSessionsToGroup(groups, groupId, [sessionId]);
    if (next === groups) return;
    this.persistGroupsFromHost(next);
  }

  /** 分组持久化（剔除已归档会话后写回）（原始符号: persistGroupsFromHost） */
  private persistGroupsFromHost(groups: SessionGroup[]): void {
    const parsed = parseSessionGroups(groups);
    const archivedIds = new Set(this.settings.getArchivedSessionIds());
    this.settings
      .setSessionGroups(removeSessionIdsFromGroups(parsed, archivedIds) ?? parsed)
      .then(() => {
        for (const comms of this.allComms) comms.sendSessionGroupsChanged();
      })
      .catch((error) => {
        this.output.error(`Failed to persist session groups: ${error}`);
      });
  }

  // -------------------------------------------------------------------------
  // 自动归档
  // -------------------------------------------------------------------------

  /**
   * 挂接扫荡判定与归档通知（原始符号: armAutoArchive）。
   * kind === "chat" 且存在会话列表 surface 时，扫荡对 panel 始终放行（保留）。
   */
  private armAutoArchive(comms: ChannelLike, kind: "chat" | "sessionList", workspaceDir: string): void {
    comms.sessionHoldForSweep = () => {
      if (kind === "chat" && this.sessionListComms() !== void 0) return () => true;
      if (!this.liveRegistryStarted) this.startLiveRegistry(workspaceDir);
      if (!this.liveRegistry.hasScanned) return () => true;
      const openTabLabels = this.claudeTabs().map((tab) => tab.label);
      if (
        countUnaccountedClaudeTabs(openTabLabels, Array.from(this.panelComms.keys(), (surface) => surface.title), this.rememberedTabSessions) > 0 ||
        this.rememberedTabSessions.some((entry) => entry.inferred)
      )
        return () => true;
      this.refreshUnreadFromStore();
      const holdContext: AutoArchiveHoldContext = {
        openSessionIds: new Set([...this.sessionPanels.keys(), ...this.rememberedTabSessions.map((entry) => entry.sessionId)]),
        sessionStates: this.sessionStates,
        unreadSessionKeys: this.unreadSessionKeys,
        groupedSessionKeys: new Set(this.settings.getSessionGroups().flatMap((group) => group.sessionIds)),
        liveElsewhereSessionIds: new Set(this.liveElsewhereSessions.map((session) => session.sessionId)),
      };
      return (session: { id: string; teleportedFromSessionId?: string }) =>
        sessionIsKeptForAutoArchive(session.id, holdContext, session.teleportedFromSessionId);
    };
    comms.onSessionsAutoArchived = (sessionIds) => {
      for (const sessionId of sessionIds) this.pruneRemoteTeleports(sessionId);
      showAutoArchiveNotice(this.autoArchiveNoticeHost(comms), sessionIds).catch((error) => {
        this.output.error(`Auto-archive notice or its button action failed: ${error}`);
      });
    };
  }

  /** 归档通知宿主（原始符号: autoArchiveNoticeHost） */
  private autoArchiveNoticeHost(comms: ChannelLike): AutoArchiveNoticeHost {
    const { settings } = this;
    return {
      wasShown: () => settings.getAutoArchiveNoticeShown?.() ?? true,
      markShown: async () => {
        await settings.setAutoArchiveNoticeShown?.();
      },
      days: () => settings.getAutoArchiveInactiveDays?.() ?? 0,
      show: (message, ...items) => vscode.window.showInformationMessage(message, ...items),
      archivedIds: () => settings.getArchivedSessionIds(),
      unarchive: (sessionIds) => comms.unarchiveSessions(sessionIds),
      notifyUnarchived: (sessionId) => {
        for (const peer of this.allComms) peer.sendSessionArchiveChanged(sessionId, false);
      },
      openSettings: async () => {
        await vscode.commands.executeCommand("workbench.action.focusFirstEditorGroup");
        await vscode.commands.executeCommand("workbench.action.openSettings", "claudeCode.archiveInactiveSessions");
      },
    };
  }

  private sessionListComms(): ChannelLike | undefined {
    for (const surface of this.webviews) if (!surface.isChatSurface) return surface.comms;
    return;
  }

  /** 每小时扫荡一次（原始符号: tickAutoArchive） */
  private readonly tickAutoArchive = () => {
    (this.sessionListComms() ?? this.allComms.values().next().value)
      ?.sweepInactiveSessions()
      .catch((error) => {
        this.output.error(`Auto-archive sweep failed: ${error}`);
      });
  };

  private pruneRemoteTeleports(sessionId: string): void {
    if (pruneTeleportsPointingAt(this.remoteTeleports, sessionId)) this.broadcastSessionStates();
  }

  /** 通道 ↔ 注册表挂接（原始符号: wireLiveRegistry） */
  private wireLiveRegistry(comms: ChannelLike): void {
    comms.onClaudeProcessIdKnown = () => this.liveRegistry.recompute();
    comms.onEngineHooksWordKept = () => {
      for (const peer of this.allComms) peer.sayKeptEngineHooksWord();
    };
    comms.onOwnProcessSpawned = (pid) => {
      this.closedSurfaces.forgetProcess(pid);
      for (const peer of this.allComms) peer.forgetClosedProcess(pid);
    };
    comms.sessionHeldElsewhere = (sessionId) => this.liveRegistry.heldByAnotherProcess(sessionId);
    comms.closedSurfaceMayHold = (sessionId) => this.closedSurfaces.holdSession(sessionId);
    comms.remoteControlHostHeldElsewhere = (sessionId, remoteControlHostId) =>
      this.liveRegistry.heldOrServedElsewhere(sessionId, remoteControlHostId);
  }

  /** panel 宿主会话变化上报（原始符号: applyPanelHostSessionReport） */
  private applyPanelHostSessionReport(panel: vscode.WebviewPanel, report: PanelHostSessionReport): void {
    if (report.kind === "restore_declined" || report.kind === "teleport_abandoned") this.pendingRestoreUnreadClear.delete(panel);
    if (report.kind === "restore_declined") {
      if (this.panelLastReportedSession.get(panel) === report.sessionId) {
        this.panelLastReportedSession.delete(panel);
        this.panelBindingConfirmed.delete(panel);
      } else if (this.panelLastReportedSession.get(panel) === void 0) {
        this.panelBindingConfirmed.delete(panel);
      }
      this.panelComms.get(panel)?.forgetReportedSession(report.sessionId);
      this.panelComms.get(panel)?.refreshTabIcon();
    } else if (report.kind === "teleport_resolved") {
      const pending = this.pendingRestoreUnreadClear.get(panel);
      if (pending !== void 0 && pending.sessionKey === withRemotePrefix(report.teleportedFromSessionId)) {
        this.pendingRestoreUnreadClear.delete(panel);
        if (pending.clearOnCommit && panel.active && panel.visible) this.setSessionUnread(pending.sessionKey, false);
      }
    }
    const maps = {
      sessionPanels: this.sessionPanels,
      remoteTeleports: this.remoteTeleports,
      sessionStates: this.sessionStates,
      activeSessionId: this.activeSessionId,
    };
    const changed = applyPanelHostReportToMaps(maps, panel, report);
    this.activeSessionId = maps.activeSessionId;
    if (changed) this.broadcastSessionStates();
  }

  // -------------------------------------------------------------------------
  // 编辑器 panel surface（setupPanel，原始 140567-140827）
  // -------------------------------------------------------------------------

  /** 原始符号: are.setupPanel（panel/serializer 共用） */
  setupPanel(
    panel: vscode.WebviewPanel,
    sessionId: string | undefined,
    initialPrompt: string | undefined,
    fullEditor: boolean,
    focusInput: boolean,
    reopenedAfterRestart = false,
  ): void {
    this.panelFullEditor.set(panel, !!fullEditor);
    const folders = vscode.workspace.workspaceFolders?.map((folder) => folder.uri.fsPath) || [];
    const workspaceDir = firstWorkspaceDir(folders);
    const logoPath = vscode.Uri.joinPath(this.extensionUri, "resources", "gode-code-logo.svg");
    panel.iconPath = { light: logoPath, dark: logoPath };
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, "webview"),
        vscode.Uri.joinPath(this.extensionUri, "resources"),
      ],
    };
    panel.webview.html = this.getHtmlForWebview(panel.webview, sessionId, initialPrompt, false, fullEditor, void 0, reopenedAfterRestart);
    const comms = new this.deps.channelFactory(
      this.context,
      workspaceDir,
      this.settings,
      panel.webview,
      this.output,
      this.extensionMcpServer,
      this.selectionChangedEvents,
      this.documentClosedEvents,
      this.leftTempFileProvider,
      this.rightTempFileProvider,
      this.readOnlyTempFileProvider,
      this.acceptOrRejectDiffs,
      this.getSelection,
      () => panel.visible,
      () => panel.reveal(),
      panel,
      () => this.reseedPanelUsage(comms),
      (candidate) => this.siblingSurfaceHoldsSession(comms, candidate),
      !!fullEditor,
      (reportedSessionId, state, title, { isPanelInitial, panelNoLongerHosts, isFarewell, idConfirmed }) => {
        if (panelNoLongerHosts) {
          if (this.sessionPanels.get(reportedSessionId) === panel) {
            this.sessionPanels.delete(reportedSessionId);
            this.panelBindingConfirmed.delete(panel);
          }
          this.pendingRestoreUnreadClear.delete(panel);
          this.panelLastReportedSession.delete(panel);
          this.activeSessionId = activeSessionIdIfStillTracked(this.activeSessionId, this.sessionPanels);
          this.updateSessionState(reportedSessionId, state, title, panel);
          return;
        }
        if (isFarewell) {
          this.updateSessionState(reportedSessionId, state, title, panel);
          return;
        }
        const boundHere = this.sessionPanels.get(reportedSessionId) === panel;
        const alreadyReportedHere = this.panelLastReportedSession.get(panel) === reportedSessionId;
        // 尚未上报过、但 panel 是为一个 remote: 副本开的 → 视为已知（teleport 副本）。
        const wasTeleportCopy =
          !this.panelLastReportedSession.has(panel) &&
          [...this.sessionPanels].some(
            ([candidateSessionId, candidatePanel]) => candidatePanel === panel && stripRemotePrefixOf(candidateSessionId) !== void 0,
          );
        const knownHere = boundHere || alreadyReportedHere || wasTeleportCopy;
        const previouslyConfirmed = knownHere && (this.panelBindingConfirmed.get(panel) ?? false);
        const rebind = rebindPanelSession(this.sessionPanels, panel, reportedSessionId, this.activeSessionId);
        this.activeSessionId = panel.active ? reportedSessionId : rebind.activeSessionId;
        this.panelBindingConfirmed.set(panel, knownHere ? previouslyConfirmed || idConfirmed === true : idConfirmed === true);
        this.panelLastReportedSession.set(panel, reportedSessionId);
        const pending = this.pendingRestoreUnreadClear.get(panel);
        if (pending !== void 0) {
          if (pending.sessionKey !== reportedSessionId) {
            if (stripRemotePrefixOf(pending.sessionKey) === void 0 || idConfirmed) this.pendingRestoreUnreadClear.delete(panel);
          } else if (idConfirmed || this.panelBindingConfirmed.get(panel) === true) {
            this.pendingRestoreUnreadClear.delete(panel);
            if (pending.clearOnCommit && panel.active && panel.visible) this.clearSessionUnreadOnView(reportedSessionId);
          }
        }
        if (isPanelInitial) this.assignPendingGroup(panel, reportedSessionId);
        else if (idConfirmed) this.pendingGroupByPanel.delete(panel);
        if (!(alreadyReportedHere && previouslyConfirmed) && panel.active && panel.visible && idConfirmed)
          this.clearSessionUnreadOnView(reportedSessionId);
        this.updateSessionState(reportedSessionId, state, title, panel);
      },
      (origin) => this.notifyLogin(origin),
      (origin) => this.notifyOrganizationSignIn(origin),
    );
    this.allComms.add(comms);
    this.panelComms.set(panel, comms);
    this.wireLiveRegistry(comms);
    this.armAutoArchive(comms, "chat", workspaceDir);
    comms.onSetSessionUnread = (sessionKey, unread) => this.setSessionUnread(sessionKey, unread);
    comms.isSessionUnread = (sessionKey) => this.unreadSessionKeys.has(sessionKey);
    comms.isBindingConfirmed = (sessionKey) => this.sessionPanels.get(sessionKey) === panel && this.panelBindingConfirmed.get(panel) === true;
    comms.onSessionRenamed = (reportedSessionId, title, suppressCliEcho) =>
      this.handleSessionRenamed(reportedSessionId, title, comms, suppressCliEcho);
    comms.onSessionsListed = (sessions) => this.noteListedSessions(sessions);
    comms.onClientInit = () => {
      comms.notifyFontConfigurationChange(readFontConfiguration());
      this.broadcastSessionStates();
      this.panelUsageRelay.seed(comms);
      this.refreshActiveSessionTotals();
    };
    comms.onRateLimitWindows = (usage) => this.broadcastPanelUsage(usage);
    comms.onSessionTotals = (reportedSessionId, totals) => this.keepSessionTotals(reportedSessionId, totals);
    comms.claimInitialUsageRead = () => this.panelUsageRelay.claimInitialRead();
    comms.onOpenAccountUsage = () => this.openAccountUsageInChat();
    comms.onReloadPluginsInPeers = () => this.reloadPluginsInPeers(comms);
    comms.onSessionArchived = (archivedSessionId) => {
      this.pruneRemoteTeleports(archivedSessionId);
      this.broadcastSessionArchiveChanged(comms, archivedSessionId, true);
    };
    comms.onSessionUnarchived = (unarchivedSessionId) => this.broadcastSessionArchiveChanged(comms, unarchivedSessionId, false);
    comms.onRemoteControlAtStartupChanged = (enabled) => this.applyRemoteControlAtStartupToPeers(comms, enabled);
    comms.onChromeEnabledByDefaultChanged = (enabled) => this.applyChromeEnabledByDefaultToPeers(comms, enabled);
    comms.onCliVerdict = (verdict) => this.relayCliVerdictToPeers(comms, verdict);
    comms.onRecordedReportRetired = () => this.recordedReport.noteProbeUnanswered();
    comms.peerStartupSeed = (cwd) => this.lendStartupSeedFromPeers(comms, cwd);
    comms.storedStartupConfig = this.storedStartupConfig;
    comms.onPanelHostSessionChanged = (report) => this.applyPanelHostSessionReport(panel, report);
    const surface: ChatSurface = { isVisible: () => panel.visible, isChatSurface: true, reveal: () => panel.reveal(), comms };
    comms.onWebviewFocused = () => {
      this.lastFocusedChatSurface = surface;
    };
    this.webviews.add(surface);
    this.updateSidebarActiveState();
    this.deliverStashedAtMention(comms);
    if (focusInput) comms.requestInputFocus(Date.now());
    // panel webview 消息入口（原始 140829-140836）：disposables 随 panel 销毁清理。
    const panelDisposables: vscode.Disposable[] = [];
    panel.webview.onDidReceiveMessage(
      (message) => {
        this.logIncomingWebviewMessage(message);
        comms?.fromClient(message);
      },
      null,
      panelDisposables,
    );
    let lastColumn = fullEditor ? void 0 : panel.viewColumn;
    let wasActiveAndVisible = panel.active && panel.visible;
    panel.onDidChangeViewState(
      () => {
        if (!fullEditor && panel.viewColumn !== void 0) lastColumn = panel.viewColumn;
        comms.notifyVisibilityChange(panel.visible);
        this.updateSidebarActiveState();
        this.updateLostTabChecks();
        const activeAndVisible = panel.active && panel.visible;
        if (panel.active) this.setActivePanel(panel, activeAndVisible && !wasActiveAndVisible);
        wasActiveAndVisible = activeAndVisible;
      },
      null,
      panelDisposables,
    );
    panel.onDidDispose(
      () => {
        this.retireComms(comms);
        if (this.lastFocusedChatSurface === surface) this.lastFocusedChatSurface = void 0;
        this.webviews.delete(surface);
        this.updateSidebarActiveState();
        this.pendingGroupByPanel.delete(panel);
        this.pendingRestoreUnreadClear.delete(panel);
        this.panelComms.delete(panel);
        for (const [boundSessionId, boundPanel] of this.sessionPanels)
          if (boundPanel === panel) {
            this.sessionPanels.delete(boundSessionId);
            this.sessionTotals.forget(boundSessionId);
            if (this.activeSessionId === boundSessionId) this.activeSessionId = void 0;
            if (!this.discardedReplacements.has(panel)) this.pushRecentlyClosedSession(boundSessionId, lastColumn, !!fullEditor);
          }
        forgetStatesAuthoredBy(this.sessionStates, panel);
        this.broadcastSessionStates();
        for (const disposable of panelDisposables) disposable.dispose();
        panelDisposables.length = 0;
      },
      null,
      panelDisposables,
    );
  }

  // -------------------------------------------------------------------------
  // 会话列表 surface（resolveSessionListView，原始 140841-140965）
  // -------------------------------------------------------------------------

  /** 原始符号: are.resolveSessionListView（claudeVSCodeSessionsList） */
  resolveSessionListView(view: vscode.WebviewView, context: unknown, token: unknown): void {
    this.sessionListView = view;
    view.onDidChangeVisibility(
      () => {
        this.updateSidebarActiveState();
        if (view.visible) this.refreshActiveSessionTotals();
      },
      null,
      this.disposables,
    );
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, "webview"),
        vscode.Uri.joinPath(this.extensionUri, "resources"),
      ],
    };
    view.webview.html = this.getHtmlForWebview(view.webview, void 0, void 0, false, false, true);
    view.show(true);
    const folders = vscode.workspace.workspaceFolders?.map((folder) => folder.uri.fsPath) || [];
    const workspaceDir = firstWorkspaceDir(folders);
    this.startLiveRegistry(workspaceDir);
    const comms = new this.deps.channelFactory(
      this.context,
      workspaceDir,
      this.settings,
      view.webview,
      this.output,
      this.extensionMcpServer,
      this.selectionChangedEvents,
      this.documentClosedEvents,
      this.leftTempFileProvider,
      this.rightTempFileProvider,
      this.readOnlyTempFileProvider,
      this.acceptOrRejectDiffs,
      this.getSelection,
      () => view.visible,
      () => view.show(),
      void 0,
      () => this.reseedPanelUsage(comms),
      (candidate) => this.siblingSurfaceHoldsSession(comms, candidate),
      false,
      void 0,
      (origin) => this.notifyLogin(origin),
      (origin) => this.notifyOrganizationSignIn(origin),
    );
    this.allComms.add(comms);
    this.wireLiveRegistry(comms);
    view.onDidChangeVisibility(() => comms.notifyVisibilityChange(view.visible), null, this.disposables);
    comms.onSetSessionUnread = (sessionKey, unread) => this.setSessionUnread(sessionKey, unread);
    comms.onSessionRenamed = (sessionId, title, suppressCliEcho) => this.handleSessionRenamed(sessionId, title, comms, suppressCliEcho);
    comms.onSessionsListed = (sessions) => this.noteListedSessions(sessions);
    comms.onSessionListRowOpened = (sessionId, eventData) => this.reportSessionListRowOpened(sessionId, eventData);
    comms.onClientInit = () => {
      comms.notifyFontConfigurationChange(readFontConfiguration());
      this.broadcastSessionStates();
      this.panelUsageRelay.seed(comms);
      this.refreshActiveSessionTotals();
    };
    comms.onRateLimitWindows = (usage) => this.broadcastPanelUsage(usage);
    comms.onSessionTotals = (sessionId, totals) => this.keepSessionTotals(sessionId, totals);
    comms.claimInitialUsageRead = () => this.panelUsageRelay.claimInitialRead();
    comms.onOpenAccountUsage = () => this.openAccountUsageInChat();
    comms.onReloadPluginsInPeers = () => this.reloadPluginsInPeers(comms);
    comms.onSessionArchived = (sessionId) => {
      this.pruneRemoteTeleports(sessionId);
      this.broadcastSessionArchiveChanged(comms, sessionId, true);
    };
    comms.onSessionUnarchived = (sessionId) => this.broadcastSessionArchiveChanged(comms, sessionId, false);
    comms.onRemoteControlAtStartupChanged = (enabled) => this.applyRemoteControlAtStartupToPeers(comms, enabled);
    comms.onChromeEnabledByDefaultChanged = (enabled) => this.applyChromeEnabledByDefaultToPeers(comms, enabled);
    comms.onCliVerdict = (verdict) => this.relayCliVerdictToPeers(comms, verdict);
    comms.onRecordedReportRetired = () => this.recordedReport.noteProbeUnanswered();
    comms.storedStartupConfig = this.storedStartupConfig;
    this.armAutoArchive(comms, "sessionList", workspaceDir);
    const surface: ChatSurface = {
      isVisible: () => view.visible,
      isChatSurface: false,
      reveal: () => view.show(),
      comms,
    };
    this.webviews.add(surface);
    this.updateSidebarActiveState();
    this.broadcastSessionStates();
    // 会话列表 webview 消息入口（原始 139426 处同型挂接）。
    view.webview.onDidReceiveMessage(
      (message) => {
        this.logIncomingWebviewMessage(message);
        comms?.fromClient(message);
      },
      null,
      this.disposables,
    );
    view.onDidDispose(
      () => {
        this.retireComms(comms);
        this.webviews.delete(surface);
        this.updateSidebarActiveState();
        this.sessionListView = void 0;
      },
      null,
      this.disposables,
    );
  }

  // -------------------------------------------------------------------------
  // webview HTML
  // -------------------------------------------------------------------------

  /**
   * 生成 webview HTML（原始符号: getHtmlForWebview@140966）。
   * 参数：webview、initialSession、initialPrompt、isSidebar、isFullEditor、
   * isSessionListOnly、reopenedAfterRestart（默认 false）。
   * 可观察结构（CSP 指令、nonce、data-initial-*、IS_SIDEBAR 等全局）与原 bundle 一致。
   */
  private getHtmlForWebview(
    webview: vscode.Webview,
    initialSession: string | undefined,
    initialPrompt: string | undefined,
    isSidebar: boolean,
    isFullEditor?: boolean,
    isSessionListOnly?: boolean,
    reopenedAfterRestart = false,
  ): string {
    // 资源 URI 内容摘要版本号(缓存击穿):部署为原位换文件、URL 不变——webview
    // service worker 按 URL 缓存,历史坏 CSS 部署可能被无限缓存提供(真机样式
    // 事故"错乱持续"的根因假设)。摘要参数使每次部署 URL 必变,缓存永不陈旧。
    const resourceVersion = (relative: string): string => {
      try {
        return crypto.createHash("sha256").update(fs.readFileSync(vscode.Uri.joinPath(this.extensionUri, relative).fsPath)).digest("hex").slice(0, 10);
      } catch {
        return "0";
      }
    };
    const scriptUri = `${webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "webview", "index.js"))}?v=${resourceVersion("webview/index.js")}`;
    const stylesheetUri = `${webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "webview", "index.css"))}?v=${resourceVersion("webview/index.css")}`;
    const nonce = createNonce();
    const authStatus = this.authManager.getAuthStatus();
    const collapsedSections = isSessionListOnly ? this.settings.getCollapsedPanelSections() : [];
    const listFilter = isSessionListOnly ? this.settings.getSessionListFilter() : DEFAULT_LIST_FILTER;
    const styleSrc = `style-src ${webview.cspSource} 'unsafe-inline'`;
    const fontSrc = `font-src ${webview.cspSource}`;
    const imgSrc = `img-src ${webview.cspSource} data:`;
    const workerSrc = `worker-src ${webview.cspSource}`;
    const { editorFontFamily, editorFontSize, editorFontWeight, chatFontSize, chatFontFamily } = readFontConfiguration();
    return `<!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">

        <!--
          Use a content security policy to only allow loading images from our extension directory or data URIs,
          and only allow scripts that have a specific nonce.
          Note: External https: URLs are blocked to prevent data exfiltration via markdown image URLs.
        -->
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; ${styleSrc}; ${fontSrc}; ${imgSrc}; script-src 'nonce-${nonce}'; ${workerSrc};">

        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <link href="${stylesheetUri}" rel="stylesheet">
        <style id="claude-hide-mic">
          /* 用户偏好：不提供语音输入入口（隐藏原版 webview 的麦克风按钮与提示） */
          .micButtonWrapper_cKsPxg,
          .micTooltipNotice_cKsPxg,
          .micTooltipError_cKsPxg,
          .micTooltipAction_cKsPxg,
          .micTooltipSized_cKsPxg,
          .micTooltipShortcut_cKsPxg {
            display: none !important;
          }
        </style>
        <style id="claude-font-configuration">
          :root {
            --vscode-editor-font-family: ${editorFontFamily} !important;
            --vscode-editor-font-size: ${editorFontSize}px !important;
            --vscode-editor-font-weight: ${editorFontWeight} !important;
            --vscode-chat-font-size: ${chatFontSize}px;
            --vscode-chat-font-family: ${chatFontFamily};
          }
        </style>
        <style>
          #claude-error {
            max-height: 30vh;
            overflow: auto;
          }
          /* When empty, collapse the 13px of default <pre> margin without
             breaking the wv-wait #claude-error sentinel. Body is a flex
             container (webview/index.css) — an empty flex item collapses
             to zero along one axis. Playwright's waitFor({state:'visible'})
             needs both dimensions > 0, so min-width + min-height keep the
             sentinel working regardless of layout direction. opacity:0
             hides the 1px. */
          #claude-error:empty {
            min-width: 1px;
            min-height: 1px;
            opacity: 0;
            margin: 0;
            overflow: hidden;
          }${PANEL_LOAD_FAILURE_CSS}
        </style>
      </head>
      <body>
        <pre id="claude-error"></pre>
        ${renderPanelLoadFailureMarkup(nonce)}
        <div id="root"${initialPrompt ? ` data-initial-prompt="${escapeHtml(initialPrompt)}"` : ""}${initialSession ? ` data-initial-session="${escapeHtml(initialSession)}"` : ""}${initialSession && reopenedAfterRestart ? ' data-reopened-after-restart="true"' : ""}${authStatus ? ` data-initial-auth-status="${escapeHtml(JSON.stringify(authStatus))}"` : ""}${collapsedSections.length > 0 ? ` data-initial-collapsed-sections="${escapeHtml(JSON.stringify(collapsedSections))}"` : ""}${isNonEmptyListFilter(listFilter) ? ` data-initial-list-filter="${escapeHtml(JSON.stringify(listFilter))}"` : ""}></div>
        <script nonce="${nonce}">
          window.IS_SIDEBAR = ${isSidebar ? "true" : "false"}
          window.IS_FULL_EDITOR = ${isFullEditor ? "true" : "false"}
          window.IS_SESSION_LIST_ONLY = ${isSessionListOnly ? "true" : "false"}
          window.CLAUDE_WEBVIEW_VERSION = "${resourceVersion("webview/index.js")}"
        </script>
        <script id="${PANEL_SCRIPT_ID}" nonce="${nonce}" src="${scriptUri}" type="module"></script>
      </body>
      </html>`;
  }

  // -------------------------------------------------------------------------
  // 日志
  // -------------------------------------------------------------------------

  /** webview 入站消息日志（原始符号: yU；摘要器 DQn 注入） */
  private logIncomingWebviewMessage(message: unknown): void {
    const summary = `Received message from webview: ${this.deps.summarizeWebviewMessage(message)}`;
    const request = typeof message === "object" && message !== null ? (message as { request?: unknown }).request : void 0;
    const isTaskOutputPoll =
      typeof request === "object" && request !== null && (request as { type?: unknown }).type === "get_task_output";
    if (isTaskOutputPoll) this.output.debug(summary);
    else this.output.info(summary);
  }

  /** 新开 tab 后锁定编辑器组（原始符号: pS；Bt("lockEditorGroups")） */
  private async lockEditorGroupsIfConfigured(): Promise<void> {
    if (!(this.deps.readRawSetting("lockEditorGroups") ?? true)) return;
    await vscode.commands.executeCommand("workbench.action.lockEditorGroup");
  }
}

// ---------------------------------------------------------------------------
// are 内引用的 Od 别名（注意：types.ts 的 stripRemotePrefix 对非 remote 键返回
// 原键，而原 Od 对非 remote 键返回 undefined —— 语义不同，故保留本包装）
// ---------------------------------------------------------------------------

/** remote: 前缀剥离（原始符号: Od@45672） */
function stripRemotePrefixOf(key: string): string | undefined {
  if (!key.startsWith(REMOTE_SESSION_PREFIX)) return;
  return key.slice(REMOTE_SESSION_PREFIX.length) || void 0;
}
