/**
 * ConversationChannel（原始符号: mn）的构造依赖与协作对象契约。
 *
 * 来源：vendor/bundle.pretty.js 136023-136126（mn 构造函数 22 参签名 +
 * super 调用参数），以及 mn 方法体引用的外部协作对象。
 *
 * 接线约定（extension.ts）：
 *  - 前 22 个构造参数保持原 mn 的位置顺序；
 *  - 第 23 个参数 collaborators 汇总 bundle 中 mn 直接引用、但实现归属
 *    其它模块（SDK query / Python beside-start / 诊断 hook / Plan 预览 /
 *    Chrome MCP / 认证管理 / 实验门控）的工厂与解析器；
 *  - 基类 CliBridgeManager 继承成员（processRequest/fromClient/sendRequest/
 *    spawnClaude/shutdownAll 等）见 channel.ts 文件头「期望基类 API」清单。
 */

import type * as vscode from "vscode";
import type { DocumentClosedEvent } from "../types";
import type { HostLogger } from "../env/subprocessEnv";
import type { ClaudeBinaryResolution } from "../bridge/claudeBinary";
import type { AudioCaptureBackend, AudioCaptureBackendLoader, SpeechWebSocketFactory } from "../speech/speechToText";

/* ------------------------------------------------------------------ */
/* 构造参数（原始 mn 构造函数 22 参，按位置对应）                        */
/* ------------------------------------------------------------------ */

/** vscode 全局/工作区状态的最小面（原始 e.globalState/workspaceState）。 */
export interface ExtensionStateLike {
  get<T>(key: string): T | undefined;
  update(key: string, value: unknown): Thenable<void>;
}

/** vscode.ExtensionContext 的最小面。 */
export interface ExtensionContextLike {
  globalState: ExtensionStateLike;
  workspaceState: ExtensionStateLike;
  extensionPath: string;
  asAbsolutePath(relativePath: string): string;
  extension: { packageJSON: { version: unknown } };
}

/** 会话设置面（原始 n=settings；mn 与基类共用）。 */
export interface ConversationSettings {
  getFocusView(): string | undefined;
  setHideOnboarding(value: boolean): void | Promise<void>;
  getHideOnboarding(): boolean | undefined;
  /** 实验门控 tengu_harbor_willow 命中时清一次持久化权限模式（mn.onExperimentGatesUpdated） */
  clearPersistedPermissionModeForAutoDefaultOnce?: (() => Promise<void>) | undefined;
}

/** webview 消息面（原始 r=webview；send() 走 postMessage({type:"from-extension", message})）。 */
export interface ChannelWebview {
  postMessage(message: unknown): Thenable<boolean>;
  asWebviewUri(uri: vscode.Uri): vscode.Uri;
}

/** 输出通道面（原始 o=output；HostLogger + info/show）。 */
export interface ChannelOutput extends HostLogger {
  info(message: string, ...rest: unknown[]): void;
  show(preserveFocus?: boolean): void;
}

/** 调试器控制器状态（原始 extensionMcpServer.debuggerController.getState()）。 */
export interface DebuggerControllerState {
  hasActiveSession: boolean;
}

export interface DebuggerControllerLike {
  getState(): DebuggerControllerState;
  onStateChange(handler: (state: DebuggerControllerState) => void): { dispose(): void };
}

/** Jupyter 控制器状态。 */
export interface JupyterControllerState {
  hasNotebooks: boolean;
  notebookCount: number;
  isActiveEditorNotebook: boolean;
}

export interface JupyterControllerLike {
  getState(): JupyterControllerState;
  onStateChange(handler: (state: JupyterControllerState) => void): { dispose(): void };
}

/**
 * IDE MCP 服务器面（原始 i=extensionMcpServer）。
 * spawnClaude 里 mcpServers 装配、debugger/Jupyter MCP 动态挂载共用。
 */
export interface IdeMcpServerLike {
  debuggerController: DebuggerControllerLike;
  jupyterController?: JupyterControllerLike | undefined;
  /** 传给 CLI 的 stdio server 配置（原始 createServerConfig） */
  createServerConfig(): unknown;
}

/** 临时文件提供者面（原始 l/c/u 三个 tempFileProvider）。 */
export interface TempFileProviderLike {
  /** 原始符号 createFile：按目标路径创建托管文件，返回可打开的 {uri} */
  createFile(filePath: string, content: string): { uri: vscode.Uri };
  /** 原始符号 uriFor：反查托管路径的 URI（acceptDiff 用） */
  uriFor(filePath: string): vscode.Uri;
}

/** openDiff 的 accept/reject 回调集（原样透传给 kOe，本还原不展开其形状）。 */
export type DiffAcceptRejectHandle = unknown;

/** 双栏 diff 面板登记表（原始 mn.diffPanelRegistry = new Lte()；acceptDiff 用）。 */
export interface DiffPanelRegistryLike {
  accept(executeCommandId: string, uri: string, key?: string): boolean;
}

/** openDiff 的编辑器呈现（原始 kOe @132xxx；实现归 bridge/diff 域）。 */
export type DiffViewOpener = (
  output: ChannelOutput,
  leftTempFileProvider: TempFileProviderLike,
  rightTempFileProvider: TempFileProviderLike,
  executeCommandId: string,
  oldContent: string,
  newContent: string,
  filePath: string | undefined,
  acceptOrRejectDiffs: DiffAcceptRejectHandle,
  viewColumn: unknown,
  registry: DiffPanelRegistryLike,
  frontmost: unknown,
  pinned: unknown,
) => Promise<unknown>;

/** openContent 的只读/可编辑内容呈现（原始 YZe @131071）。 */
export type ContentViewOpener = (
  output: ChannelOutput,
  readOnlyTempFileProvider: TempFileProviderLike,
  rightTempFileProvider: TempFileProviderLike,
  content: string,
  title: string | undefined,
  editable: boolean,
  viewColumn: unknown,
) => Promise<string | undefined>;

/** 面板标签（原始 h=panelTab；title/iconPath/reveal 由 rename_tab 与角标逻辑使用）。 */
export interface PanelTabLike {
  viewColumn?: vscode.ViewColumn | number | undefined;
  title?: string | undefined;
  iconPath?: vscode.Uri | undefined;
  reveal(preserveFocus?: boolean): void;
}

/** 宿主事件订阅器（原始 s/a 两参，mn 包一层 Disposable 存入 hostEventSubscriptions）。 */
export type HostEventSubscription = { dispose(): void };
export type OnSelectionChanged = (handler: (selection: unknown) => void) => HostEventSubscription;
export type OnDocumentClosed = (handler: (event: DocumentClosedEvent) => void) => HostEventSubscription;

/* ------------------------------------------------------------------ */
/* peer 回调（原始 S/E/C 三参）                                         */
/* ------------------------------------------------------------------ */

export interface SessionStateChangedFlags {
  isPanelInitial: boolean;
  panelNoLongerHosts: boolean;
  isFarewell: boolean;
  idConfirmed: boolean;
}

export type OnSessionStateChanged = (
  sessionId: string,
  state: unknown,
  title: string | undefined,
  flags: SessionStateChangedFlags,
) => void;

export type NotifyPeersLoggedIn = (channel: unknown) => void;
export type NotifyPeersOfOrganizationSignIn = (channel: unknown) => void;

/* ------------------------------------------------------------------ */
/* 认证 / 实验门控 / 遥测                                              */
/* ------------------------------------------------------------------ */

/** 认证管理面（原始 gl 实例；基类持有，mn 也直接取鉴权头）。 */
export interface AuthManagerLike {
  getAuthHeaders(): Promise<Record<string, string> | undefined> | Record<string, string> | undefined;
  getTelemetryAuthHeaders(): Record<string, string>;
  readsAsThirdParty(): boolean;
  isThirdPartyProvider(): boolean;
}

/** 原始符号 gl @authManager 工厂：new gl(Vl(output), env, disableLoginPrompt, thirdParty)。 */
export type AuthManagerFactory = (
  logger: HostLogger,
  env: NodeJS.ProcessEnv,
  disableLoginPrompt: boolean | undefined,
  readsAsThirdParty: boolean,
) => AuthManagerLike;

/** 实验门控（原始 dne/gJe 的 gates 记录；本还原只消费布尔门控）。 */
export type ExperimentGates = Record<string, boolean | undefined>;

/* ------------------------------------------------------------------ */
/* spawnClaude 相关协作对象                                             */
/* ------------------------------------------------------------------ */

/** hook 输入（PreToolUse/PostToolUse 回调第一参，字段值为 CLI 可观察面）。 */
export interface ClaudeHookInput {
  hook_event_name: string;
  tool_name: string;
  tool_input?: { file_path?: unknown } & Record<string, unknown>;
  [key: string]: unknown;
}

/** hook 附加上下文（第三参，含 AbortSignal）。 */
export interface ClaudeHookContext {
  signal?: AbortSignal | undefined;
}

/** hook 返回（{continue:true} 或 PostToolUse 的 additionalContext）。 */
export interface ClaudeHookResult {
  continue?: boolean;
  hookSpecificOutput?: { hookEventName: string; additionalContext: string };
}

/**
 * SDK 启动选项（原始 A 对象；字段名与 CLI 契约一一对应，extraArgs/
 * settingSources/toolConfig 的可观察值保持原样）。
 */
export interface ClaudeSpawnOptions {
  cwd: string;
  resume?: string | undefined;
  canUseTool?: unknown;
  onUserDialog?: unknown;
  supportedDialogKinds?: unknown;
  permissionMode?: string | undefined;
  onProcessSpawned?: ((pid: number) => void) | undefined;
  onStartupHooksRunning?: unknown;
  additionalDirectories?: string[];
  allowDangerouslySkipPermissions?: boolean | undefined;
  model?: string | undefined;
  stderr?: ((line: string) => void) | undefined;
  systemPrompt?: { type: "preset"; preset: "claude_code"; append: string; snapshot: boolean } | undefined;
  enableFileCheckpointing?: boolean;
  thinking?: string | undefined;
  includePartialMessages?: boolean | undefined;
  agentProgressSummaries?: undefined;
  promptSuggestions?: undefined;
  perTaskStopAffordance?: boolean;
  forwardNestedSubagentToolCalls?: boolean;
  hooks?: {
    PreToolUse?: {
      matcher: string;
      hooks: ((input: ClaudeHookInput, output: unknown, context: ClaudeHookContext) => Promise<ClaudeHookResult>)[];
    }[];
    PostToolUse?: {
      matcher: string;
      hooks: ((input: ClaudeHookInput, output: unknown, context: ClaudeHookContext) => Promise<ClaudeHookResult>)[];
    }[];
  };
  settingSources?: ("user" | "project" | "local")[];
  toolConfig?: { askUserQuestion: { previewFormat: "markdown" } };
  extraArgs?: Record<string, null | string | boolean>;
  mcpServers: Record<string, unknown>;
  pathToClaudeCodeExecutable?: string;
  executableArgs?: string[];
  env?: NodeJS.ProcessEnv;
  abortController?: AbortController | undefined;
}

/** SDK 单次查询会话（原始 Ue.query(J) 的返回）。 */
export interface SdkQuerySession {
  initializationResult(): Promise<{ pid?: number | undefined } & Record<string, unknown>>;
  /** beside-start 退役路径 bJe 使用（await session.return(void 0)） */
  return(value: undefined): Promise<unknown>;
}

/** SDK query 句柄（原始 uWe → warm → .query）。 */
export interface SdkQuery {
  query(onMessage: unknown): SdkQuerySession;
}

/** 启动超时标记（mn 重试一次的信号，原始 { timedOutWith: ne }）。 */
export interface SdkStartTimedOut {
  timedOutWith: unknown;
}

/** 原始符号 uWe @109092：预热并返回 query 工厂。 */
export type SdkQueryLauncher = (
  args: { options: ClaudeSpawnOptions },
) => Promise<(SdkQuery & Partial<SdkStartTimedOut>) | SdkStartTimedOut>;

/** Python 扩展 beside-start 协作对象（原始 OJe/SJe @135257/135113 的注入面）。 */
export interface PythonBesideStartCoordinator {
  /** 原始符号 OJe：评估是否值得为 Python 环境提前启动 */
  environmentForLaunch(
    baseEnv: NodeJS.ProcessEnv,
    warn: (message: string) => void,
  ): {
    waited: Promise<{ env: NodeJS.ProcessEnv; marks: Record<string, number> }>;
    skipRule: Record<string, unknown>;
    worthStartingBeside: boolean;
  };
  /** 原始符号 SJe：等待查找完成/放弃，竞速启动；lookup 即原始 te（解析后的 env） */
  startAfterReady(args: {
    baseEnv: NodeJS.ProcessEnv;
    lookup: Promise<NodeJS.ProcessEnv>;
    abandoned: Promise<void> | undefined;
    start: (env: NodeJS.ProcessEnv, gate: () => Promise<boolean>) => Promise<SdkQuerySession>;
    retire: (session: SdkQuerySession) => Promise<void>;
  }): Promise<{ process: SdkQuerySession; afterReadyMs: number; restarted: boolean }>;
}

/** 附加目录解析（原始 jRe/HRe @58384：额外工作区目录纳入 additionalDirectories）。 */
export type AdditionalDirectoriesResolver = (
  workspaceFolders: string[],
  cwd: string,
  resolveRoots: unknown,
) => Promise<string[]>;

/* ------------------------------------------------------------------ */
/* 诊断 hook / Plan 预览 / Chrome MCP                                   */
/* ------------------------------------------------------------------ */

/** 诊断基线抓取器（原始 Dte @131359；实现归 ide/ 代理）。 */
export interface DiagnosticsTrackerLike {
  captureBaseline(input: ClaudeHookInput): Promise<ClaudeHookResult>;
  findDiagnosticsProblems(input: ClaudeHookInput): Promise<ClaudeHookResult>;
}

export type DiagnosticsTrackerFactory = (logger: HostLogger) => DiagnosticsTrackerLike;

/** Plan 注释（原始 plan_comment 消息体；id 为必有的去重键）。 */
export interface PlanComment {
  id: string;
  [key: string]: unknown;
}

/** Plan 预览面板面（原始 V$ @134845；实现归 ide/ 代理）。 */
export interface PlanPreviewPanelLike {
  setTitle(title: string): void;
  updateContent(content: string): void;
  setCommentsEnabled(enabled: boolean): void;
  removeComment(commentId: string): void;
  reveal(): void;
  /** shutdown 时把面板从视图层摘除（不 dispose webview） */
  detach(): void;
  dispose(): void;
  onDidDispose(handler: () => void): void;
}

/** 原始符号 V$.create 的位置参数（title 缺省用 "Claude’s Plan"）。 */
export type PlanPreviewPanelFactory = (
  content: string,
  title: string,
  commentsEnabled: boolean,
  viewColumn: vscode.ViewColumn,
  onComment: (comment: PlanComment) => void,
  onOpenFileRef: (comment: PlanComment) => void,
) => PlanPreviewPanelLike;

/** Chrome 标签信息（原始 p0.getBrowserTabs 的行）。 */
export interface BrowserTabInfo {
  tabGroupId: string;
  tabId: number;
  title: string;
  url: string;
}

/** Chrome in Chrome MCP 客户端面（原始 p0 @130929）。 */
export interface ChromeMcpClientLike {
  getBrowserTabs(): Promise<BrowserTabInfo[]>;
  createNewBrowserTab(): Promise<{ tabGroupId: string; tabId: number }>;
  disconnect(): Promise<void>;
}

/** 原始符号 p0 构造：new p0(output, () => getClaudeBinary())。 */
export type ChromeMcpClientFactory = (
  output: ChannelOutput,
  binary: () => ClaudeBinaryResolution,
) => ChromeMcpClientLike;

/* ------------------------------------------------------------------ */
/* 搜索 / 打开文件 / 会话状态解析                                        */
/* ------------------------------------------------------------------ */

/** @-mention 候选（原始 findFiles 的行形状）。 */
export interface AtMentionMatch {
  path: string;
  name: string;
  type: string;
}

/** @-mention 搜索协作面（原始 NJe/qte；ripgrep 失败回退 vscode.findFiles）。 */
export interface AtMentionSearchLike {
  ripgrepSearch(query: string | undefined, cwd: string, logger: HostLogger): Promise<AtMentionMatch[]>;
  findFilesFallback(query: string | undefined, includeDirectories?: boolean): Promise<AtMentionMatch[]>;
  /** 原始符号 TXe @132161：Markdown 标题 → 行号 */
  findMarkdownHeadingLine(text: string, heading: string): number | undefined;
  /** 原始符号 xXe @132153：面板偏好列（模块级状态） */
  getPreferredPanelViewColumn(): number | undefined;
}

/** 会话 ID 校验（原始 oC：QG schema 校验）。 */
export type SessionIdValidator = (sessionId: string) => boolean;

/** 会话键解析（原始 tet：cn(sessionId) !== null，识别 remote: 前缀键）。 */
export type SessionKeyValidator = (sessionId: string) => boolean;

/** update_session_state 请求体解析（原始 ade：Elt schema）。 */
export type SessionStateUpdateParser = (
  update: unknown,
) => | {
      sessionId: string;
      state: unknown;
      title?: string | undefined;
      isPanelInitial?: boolean | undefined;
      panelNoLongerHosts?: boolean | undefined;
      isFarewell?: boolean | undefined;
      idConfirmed?: boolean | undefined;
    }
  | null;

/** update_panel_host_session 解析（原始 sde：Slt schema）。 */
export type PanelHostSessionParser = (update: unknown) => unknown | null;

/** open_in_editor 的 usage 载荷解析（原始 u8e：kae 枚举 + isRemote）。 */
export type SessionUsageParser = (usage: unknown) => { open_state: string; is_remote: boolean } | undefined;

/* ------------------------------------------------------------------ */
/* 文件保存 / worktree / 其它                                            */
/* ------------------------------------------------------------------ */

/** PreToolUse(Edit/Write/Read) 前自动保存（原始 g8e @128185）。 */
export type DocumentAutosaver = (args: {
  uri: vscode.Uri;
  toolName: string;
  openDocument: (uri: vscode.Uri) => Thenable<unknown>;
  log: HostLogger;
  signal: AbortSignal | undefined;
}) => Promise<void>;

/** worktree 创建协作面（原始 k9/R9/YRe/QQe）。 */
export interface WorktreeServiceLike {
  validateName(name: string): void;
  resolveRepository(cwd: string): Promise<unknown | undefined>;
  createWorktree(
    context: ExtensionContextLike,
    repository: unknown,
    name: string,
    binaryFactory: () => ClaudeBinaryResolution,
    logger: HostLogger,
  ): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* 语音                                                                */
/* ------------------------------------------------------------------ */

/** NODE_EXTRA_CA_CERTS/CLAUDE_CODE_CERT_STORE 信任面（原始 PD/oS/OD @speech 相关）。 */
export interface CertificateTrustReport {
  /** 已合并的 store 列表（"bundled"/"system"/"file" 子集） */
  stores: string[];
  /** CLAUDE_CODE_CERT_STORE 里无法识别的词 */
  unrecognized: string[];
  expiredSystemCertificates: number;
  systemStoreLeftOut: "cannot list" | "nothing current" | undefined;
  description: string;
  certificates: string | Buffer | string[] | undefined;
  file:
    | {
        path: string;
        included: boolean;
        error?: string | undefined;
      }
    | undefined;
  /** 原始符号 oS 结果：CLAUDE_CODE_CERT_STORE 的来源判定 */
  certStoreResolved: { value: string | undefined; source: "environment" | "settings" } | undefined;
  /** 原始符号 oS 结果：NODE_EXTRA_CA_CERTS 的来源判定 */
  caFileResolved: { value: string | undefined; source: "environment" | "settings" } | undefined;
}

export interface CertificateTrustInspectorLike {
  /** 原始符号 PD：合并 CLAUDE_CODE_CERT_STORE 与 NODE_EXTRA_CA_CERTS */
  inspect(args: {
    certStore: { value: string | undefined; source: "environment" | "settings" } | undefined;
    caFile: { value: string | undefined; source: "environment" | "settings" } | undefined;
  }): Promise<CertificateTrustReport>;
  /** 原始符号 oS：process.env 与 settings.json env 段的合并判定 */
  resolveSetting(
    envValue: string | undefined,
    settingsValue: string | undefined,
  ): { value: string | undefined; source: "environment" | "settings" } | undefined;
  /** 原始符号 ID：连接失败时的证书/TLS 诊断提示（文案归本域） */
  tlsDiagnosticHint(args: {
    code: string | undefined;
    file: CertificateTrustReport["file"];
    fileNamedIn: string;
    settingsPath: string;
  }): string | undefined;
}

/* ------------------------------------------------------------------ */
/* 汇总                                                                */
/* ------------------------------------------------------------------ */

/**
 * 第 23 个构造参数：mn 直接引用、实现归属其它模块的协作对象集。
 * 全部可选缺失时按 mn 原始行为退化为最保守分支（如无 beside-start、无 ripgrep）。
 */
export interface ConversationChannelCollaborators {
  authManagerFactory: AuthManagerFactory;
  sdkQueryLauncher: SdkQueryLauncher;
  pythonBesideStart?: PythonBesideStartCoordinator | undefined;
  resolveAdditionalDirectories?: AdditionalDirectoriesResolver | undefined;
  diagnosticsTrackerFactory: DiagnosticsTrackerFactory;
  planPreviewPanelFactory: PlanPreviewPanelFactory;
  chromeMcpClientFactory: ChromeMcpClientFactory;
  atMentionSearch?: AtMentionSearchLike | undefined;
  sessionIdValidator: SessionIdValidator;
  sessionKeyValidator: SessionKeyValidator;
  parseSessionStateUpdate: SessionStateUpdateParser;
  parsePanelHostSessionUpdate: PanelHostSessionParser;
  parseSessionUsage: SessionUsageParser;
  parsePlanCommentFileRef: (comment: PlanComment) => { filePath: string; location?: unknown } | undefined;
  autosaveDocument: DocumentAutosaver;
  worktreeService?: WorktreeServiceLike | undefined;
  certificateTrust: CertificateTrustInspectorLike;
  audioCaptureLoader: AudioCaptureBackendLoader;
  speechWebSocketFactory?: SpeechWebSocketFactory | undefined;
  /** openDiff 编辑器呈现（原始 kOe） */
  openDiffView: DiffViewOpener;
  /** openContent 内容呈现（原始 YZe） */
  openContentView: ContentViewOpener;
  /** IDE 身份（原始 net→p8e @128177：appName 归一 + 版本规整） */
  getIdeIdentity?: () => { appName: string; version: string } | undefined;
  /** 会话最近消息时间（原始 Qn.readNewestMessageTime） */
  readNewestMessageTime?: (cwd: string, sessionId: string, resolvedCwd: string) => Promise<number | undefined>;
  /** 评审追加销售统计（原始 Vqe @122379 的 Ll 快照） */
  getReviewUpsellStats?: () => {
    totalSessions: number;
    recentSessions: number;
    editsAccepted: number;
    editsAutoAccepted: number;
    editsDeclined: number;
  };
  /** Chrome 扩展安装检测（原始 SWe @109410：native messaging 探测） */
  isChromeExtensionInstalled?: () => Promise<boolean>;
  /** VSCode MCP 服务器工具注册（原始 lXe @131481：getDiagnostics 工具） */
  vscodeMcpToolRegistrar?: (server: unknown) => void;
  /** 语音语言归一（原始 nR：语言码 + 是否回退值） */
  speechLanguageResolver?: (setting: string | undefined) => { code: string; fellBackFrom?: boolean } | undefined;
  /** 错误 → 遥测字段（原始 iS @52706 的归类产物） */
  errorTelemetryFields?(error: unknown): Record<string, unknown>;
  /** 直连遥测 HTTP POST（原始 cxe 的 axios 依赖；缺省用 fetch） */
  postDirectTelemetryJson?: import("../env/subprocessEnv").HttpPostJson | undefined;
}

/* ------------------------------------------------------------------ */
/* 接线帮手（原始 bundle 138225-138620 区间；extension.ts 装配用）        */
/* ------------------------------------------------------------------ */

/** @-mention 暂存条目（原始符号: fet 的 t）。 */
export interface AtMentionPending {
  text: string;
  at: number;
}

/**
 * @-mention 暂存（原始符号: fet @138225）。
 * 快捷键插入的 @-mention 文本先暂存，take() 在 TTL（默认 15000ms=原始 Py）
 * 内取出一次；过期或未设置返回 undefined。
 */
export function createAtMentionStaging(ttlMs: number = 15000): {
  set(text: string): void;
  take(): AtMentionPending | undefined;
} {
  let pending: AtMentionPending | undefined;
  return {
    set(text) {
      if (text === "") return;
      pending = { text, at: Date.now() };
    },
    take() {
      const current = pending;
      pending = undefined;
      if (current === undefined || Date.now() - current.at > ttlMs) return undefined;
      return current;
    },
  };
}

/** ConfigDir 收敛器依赖（原始符号: I0.deps）。 */
export interface ConfigDirConvergerDeps {
  refresh(reason: string): void;
  onError(error: unknown): void;
  /** 已有配置在其它来源里生效时不切换（原始 deps.inUse） */
  inUse?(setting: string | null, otherSettings: Array<string | null | undefined>): boolean;
  settleMs?: number | undefined;
  unusableSettleMs?: number | undefined;
}

/** 单个 CLAUDE_CONFIG_DIR 来源的记录（原始符号: I0.sources 的行）。 */
interface ConfigDirSourceRecord {
  setting: string | null | undefined;
  actedOn: string | null | undefined;
  ticket: number;
  reason: string;
  unusable: boolean;
}

/**
 * CLAUDE_CONFIG_DIR 多来源收敛器（原始符号: I0 @138262）。
 * 各来源（settings.json / 旧文件等）独立 check，带票号防乱序；
 * 变化经 SETTLE_MS(1s)（不可用时 15s）静默后由 refresh 统一生效，
 * noteRefreshed() 汇总本次生效的原因串。
 */
export class ConfigDirSettingsConverger {
  deps: ConfigDirConvergerDeps;
  static SETTLE_MS = 1000;
  static UNUSABLE_SETTLE_MS = 15000;
  sources = new Map<string, ConfigDirSourceRecord>();
  laterReasons = new Set<string>();
  lastTicket = 0;
  settleTimer: ReturnType<typeof setTimeout> | undefined;
  disposed = false;

  constructor(deps: ConfigDirConvergerDeps) {
    this.deps = deps;
  }

  /** 检查一个来源并异步记录（原始 check）。 */
  check(source: string, read: () => Promise<{ setting: string | null; unusable?: boolean }>, reason: string): void {
    const ticket = this.begin();
    read()
      .then(({ setting, unusable }) => this.record(source, ticket, setting, reason, unusable))
      .catch((error) => this.deps.onError(error));
  }

  private begin(): number {
    return ++this.lastTicket;
  }

  /** 记录一次读数（原始 record；setting === undefined 表示来源消失，忽略）。 */
  record(
    source: string,
    ticket: number,
    setting: string | null | undefined,
    reason: string = `CLAUDE_CONFIG_DIR changed in ${source}`,
    unusable = false,
  ): void {
    if (this.disposed) return;
    const existing = this.sources.get(source);
    if (existing === undefined) {
      this.sources.set(source, { setting, actedOn: setting, ticket, reason, unusable });
      return;
    }
    if (existing.ticket > ticket || setting === undefined) return;
    existing.ticket = ticket;
    existing.reason = reason;
    const unusableChanged = existing.unusable !== unusable;
    existing.unusable = unusable;
    if (existing.actedOn === undefined && this.deps.inUse?.(setting, this.settingsOtherThan(source))) {
      existing.setting = setting;
      existing.actedOn = setting;
      return;
    }
    if (setting === existing.setting) {
      if (unusableChanged && setting !== existing.actedOn) this.armSettleTimer();
      return;
    }
    existing.setting = setting;
    this.armSettleTimer();
  }

  /** 延后刷新（原始 refreshLater；用于仅配置监听发现的变化）。 */
  refreshLater(reason: string): void {
    if (this.disposed) return;
    this.laterReasons.add(reason);
    this.armSettleTimer();
  }

  /** 汇总并返回本次生效的原因（原始 noteRefreshed）。 */
  noteRefreshed(): string {
    const reasons: string[] = [];
    for (const record of this.sources.values()) {
      if (record.setting !== record.actedOn) {
        reasons.push(record.reason);
        record.actedOn = record.setting;
      }
    }
    reasons.push(...this.laterReasons);
    this.laterReasons.clear();
    return reasons.join("; ");
  }

  forget(source: string): void {
    this.sources.delete(source);
  }

  settingsOtherThan(source: string): Array<string | null | undefined> {
    return [...this.sources].filter(([name]) => name !== source).map(([, record]) => record.setting);
  }

  dispose(): void {
    this.disposed = true;
    if (this.settleTimer !== undefined) {
      clearTimeout(this.settleTimer);
      this.settleTimer = undefined;
    }
  }

  private armSettleTimer(): void {
    if (this.settleTimer !== undefined) clearTimeout(this.settleTimer);
    const anyUnusablePending = [...this.sources.values()].some(
      (record) => record.unusable && record.setting !== record.actedOn,
    );
    this.settleTimer = setTimeout(
      settleConverger,
      anyUnusablePending
        ? (this.deps.unusableSettleMs ?? ConfigDirSettingsConverger.UNUSABLE_SETTLE_MS)
        : (this.deps.settleMs ?? ConfigDirSettingsConverger.SETTLE_MS),
      this,
    );
  }

  private settled(): void {
    this.settleTimer = undefined;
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

function settleConverger(converger: ConfigDirSettingsConverger): void {
  converger["settled"]();
}

/** CLAUDE_CONFIG_DIR 来源定义（原始符号: Kne 的 t）。 */
export interface ConfigDirSourceDef {
  name: string;
  alsoOn?: string[] | undefined;
  reason: string;
  read(): string | null | undefined;
}

/**
 * 把一个「读配置」来源挂到 onDidChangeConfiguration 监听（原始符号: Kne @138356）。
 * 返回的 dispose 由调用方登记。
 */
export function watchConfigDirSource(
  converger: ConfigDirSettingsConverger,
  source: ConfigDirSourceDef,
  onDidChangeConfiguration: (handler: (event: { affectsConfiguration(section: string): boolean }) => void) => {
    dispose(): void;
  },
): { dispose(): void } {
  const check = () =>
    converger.check(source.name, async () => ({ setting: source.read() as string | null }), source.reason);
  check();
  return onDidChangeConfiguration((event) => {
    if ([source.name, ...(source.alsoOn ?? [])].some((section) => event.affectsConfiguration(section))) check();
  });
}

/** 会话快照配置监听定义（原始符号: het 的 t）。 */
export interface StartupConfigSourceDef {
  name: string;
  reason: string;
  current(): string | undefined;
}

/**
 * 监听 storedStartupConfig 的来源变化（原始符号: het @138366）。
 * 变化时只做 refreshLater（缓存下次会话再生效）。
 */
export function watchStartupConfigSource(
  converger: ConfigDirSettingsConverger,
  source: StartupConfigSourceDef,
  onDidChangeConfiguration: (handler: (event: { affectsConfiguration(section: string): boolean }) => void) => {
    dispose(): void;
  },
): { dispose(): void } {
  let previous = source.current();
  return onDidChangeConfiguration((event) => {
    if (!event.affectsConfiguration(source.name)) return;
    const current = source.current();
    if (current !== previous) {
      previous = current;
      converger.refreshLater(source.reason);
    }
  });
}

/** storedStartupConfig 全局存储键（原始符号: qne @138494）。 */
export const STORED_STARTUP_CONFIG_KEY = "storedStartupConfig";

/** 记录保留期（原始符号: t_r @138495 = 14 天）。 */
const STORED_STARTUP_CONFIG_MAX_AGE_MS = 1209600000;
/** 记录体积上限（原始符号: n_r @138496 = 256KB）。 */
const STORED_STARTUP_CONFIG_MAX_BYTES = 262144;
/** 未变化时的重写冷却（原始符号: r_r @138497 = 1 天）。 */
const STORED_STARTUP_CONFIG_SAVE_COOLDOWN_MS = 86400000;

/** 模型描述（原始符号: Vne @138499 的还原形状）。 */
export interface StartupConfigModel {
  value: string;
  resolvedModel?: string | undefined;
  displayName: string;
  description: string;
  supportsEffort?: boolean | undefined;
  supportedEffortLevels?: ("low" | "medium" | "high" | "xhigh" | "max")[] | undefined;
  supportsAdaptiveThinking?: boolean | undefined;
  supportsFastMode?: boolean | undefined;
  supportsAutoMode?: boolean | undefined;
  supportsThinkingOff?: boolean | undefined;
  disabled?: boolean | undefined;
}

/** storedStartupConfig.config 的还原形状（原始符号: bet @138511）。 */
export interface StartupConfig {
  commands: {
    name: string;
    description: string;
    argumentHint: string;
    aliases?: string[] | undefined;
    builtin?: boolean | undefined;
    plugin?: string | undefined;
  }[];
  output_style: string;
  available_output_styles: string[];
  models: StartupConfigModel[];
  unavailable_models?: StartupConfigModel[] | undefined;
  agents: [];
  account: Record<string, never>;
}

/** 存储记录（原始符号: i_r @138524）。 */
interface StoredStartupConfigRecord {
  savedAt: number;
  cwd: string;
  login: string;
  config: StartupConfig;
}

/** 结构校验的最小面：models 至少 1 条且每条有 value/displayName。 */
function looksLikeStartupConfig(value: unknown): value is StartupConfig {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<StartupConfig>;
  return (
    typeof candidate.output_style === "string" &&
    Array.isArray(candidate.available_output_styles) &&
    Array.isArray(candidate.models) &&
    candidate.models.length > 0 &&
    candidate.models.every(
      (model) =>
        typeof model === "object" &&
        model !== null &&
        typeof (model as StartupConfigModel).value === "string" &&
        typeof (model as StartupConfigModel).displayName === "string",
    )
  );
}

/** 登录态快照（原始符号: Yne @138526）。 */
export class StartupLoginTracker {
  labelOf: (value: unknown) => string | undefined;
  startRead: () => void;
  stored: { value: unknown } | undefined;
  reads = 0;

  constructor(labelOf: (value: unknown) => string | undefined, startRead: () => void) {
    this.labelOf = labelOf;
    this.startRead = startRead;
  }

  current(): string | undefined {
    return this.stored && this.labelOf(this.stored.value);
  }

  begin(): (value: unknown) => void {
    const read = ++this.reads;
    return (value) => {
      if (read === this.reads && this.labelOf(value) !== undefined) this.stored = { value };
    };
  }

  reset(): void {
    this.reads++;
    this.stored = undefined;
  }

  reread(): void {
    this.reset();
    this.startRead();
  }
}

/**
 * storedStartupConfig 15 天缓存（原始符号: Zne @138541；t_r 实为 14 天）。
 * read() 仅在登录态一致、cwd 一致且记录未过期时给出配置；
 * keep() 通过 o_r 校验（本还原为形状检查）且序列化 ≤256KB 时写回。
 */
export class StoredStartupConfigCache {
  store: ExtensionStateLike;
  login: StartupLoginTracker;
  onSaveFailed: (error: unknown) => void;
  now: () => number;

  constructor(store: ExtensionStateLike, login: StartupLoginTracker, onSaveFailed: (error: unknown) => void, now: () => number = Date.now) {
    this.store = store;
    this.login = login;
    this.onSaveFailed = onSaveFailed;
    this.now = now;
  }

  read(cwd: string): (StartupConfig & { agents: []; account: Record<string, never> }) | undefined {
    const record = this.record();
    const loginLabel = this.login.current();
    if (record === undefined || (loginLabel !== undefined && record.login !== loginLabel)) {
      this.forget();
      return undefined;
    }
    if (loginLabel === undefined || record.cwd !== cwd) return undefined;
    if (!looksLikeStartupConfig(record.config)) {
      this.forget();
      return undefined;
    }
    return { ...record.config, agents: [], account: {} };
  }

  keep(config: unknown, cwd: string): void {
    const loginLabel = this.login.current();
    if (loginLabel === undefined) return;
    if (!looksLikeStartupConfig(config)) {
      this.forget();
      return;
    }
    const serialized = JSON.stringify(config);
    if (serialized.length > STORED_STARTUP_CONFIG_MAX_BYTES) {
      this.forget();
      return;
    }
    const existing = this.record();
    const now = this.now();
    if (
      existing !== undefined &&
      existing.cwd === cwd &&
      existing.login === loginLabel &&
      now - existing.savedAt < STORED_STARTUP_CONFIG_SAVE_COOLDOWN_MS &&
      JSON.stringify(existing.config) === serialized
    ) {
      return;
    }
    this.save({ savedAt: now, cwd, login: loginLabel, config: config as StartupConfig });
  }

  forget(): void {
    if (this.store.get(STORED_STARTUP_CONFIG_KEY) !== undefined) this.save(undefined);
  }

  invalidate(): void {
    this.forget();
    this.login.reread();
  }

  private record(): StoredStartupConfigRecord | undefined {
    const raw = this.store.get(STORED_STARTUP_CONFIG_KEY) as unknown;
    if (typeof raw !== "object" || raw === null) return undefined;
    const candidate = raw as Partial<StoredStartupConfigRecord>;
    if (
      typeof candidate.savedAt !== "number" ||
      typeof candidate.cwd !== "string" ||
      typeof candidate.login !== "string" ||
      !looksLikeStartupConfig(candidate.config)
    ) {
      return undefined;
    }
    const age = this.now() - candidate.savedAt;
    return age >= 0 && age <= STORED_STARTUP_CONFIG_MAX_AGE_MS ? (raw as StoredStartupConfigRecord) : undefined;
  }

  private save(value: StoredStartupConfigRecord | undefined): void {
    this.store.update(STORED_STARTUP_CONFIG_KEY, value).then(undefined, this.onSaveFailed);
  }
}

/** 磁盘账号与已知邮箱的比对结论（原始符号: s_r @138566）。 */
export type OAuthAccountComparison = "skip" | "signed_out" | "account_replaced";

/**
 * oauthAccount 邮箱比对器（原始符号: zv @138577）。
 * 磁盘邮箱与已知邮箱不一致时按 signed_out / account_replaced 触发 refresh；
 * 自身变更在飞（ownChangeInFlight）时最多 stand-down 3 分钟并 2s 重试，
 * 同一结论 60s 内只触发一次。
 */
export class OAuthAccountWatcher {
  deps: {
    now?: (() => number) | undefined;
    retryWhileBusyMs?: number | undefined;
    standDownMaxMs?: number | undefined;
    memoCooldownMs?: number | undefined;
    ownChangeInFlight(): boolean;
    readStored(): Promise<{ kind: "unreadable" } | { kind: "none" } | { kind: "account"; email: string }>;
    knownEmail(): string | undefined;
    probeInFlight(): boolean;
    refresh(action: OAuthAccountComparison): void;
  };
  static RETRY_WHILE_BUSY_MS = 2000;
  static STAND_DOWN_MAX_MS = 180000;
  static MEMO_COOLDOWN_MS = 60000;
  lastActedOn: { onDisk: string | null; known: string; at: number } | null = null;
  retry: ReturnType<typeof setTimeout> | undefined;
  disposed = false;
  standingDownSince: number | undefined;

  constructor(deps: OAuthAccountWatcher["deps"]) {
    this.deps = deps;
  }

  dispose(): void {
    this.disposed = true;
    if (this.retry !== undefined) {
      clearTimeout(this.retry);
      this.retry = undefined;
    }
  }

  private armRetry(): void {
    this.retry ??= setTimeout(
      retryOAuthWatcher,
      this.deps.retryWhileBusyMs ?? OAuthAccountWatcher.RETRY_WHILE_BUSY_MS,
      this,
    );
  }

  private retryFired(): void {
    this.retry = undefined;
    void this.sync();
  }

  async sync(): Promise<OAuthAccountComparison | "skip"> {
    if (this.disposed) return "skip";
    const now = this.deps.now?.() ?? Date.now();
    if (this.deps.ownChangeInFlight()) {
      this.standingDownSince ??= now;
      if (now - this.standingDownSince < (this.deps.standDownMaxMs ?? OAuthAccountWatcher.STAND_DOWN_MAX_MS)) {
        this.armRetry();
        return "skip";
      }
      this.standingDownSince = undefined;
    } else {
      this.standingDownSince = undefined;
    }
    const stored = await this.deps.readStored();
    if (this.disposed) return "skip";
    const known = this.deps.knownEmail();
    const comparison = compareStoredAccount(stored, known);
    if (stored.kind === "unreadable") return "skip";
    if (known === undefined) {
      if (this.deps.probeInFlight()) this.armRetry();
      return "skip";
    }
    const onDiskEmail = stored.kind === "account" ? stored.email : null;
    if (comparison === "skip") {
      this.lastActedOn = null;
      return "skip";
    }
    if (
      this.lastActedOn !== null &&
      this.lastActedOn.onDisk === onDiskEmail &&
      this.lastActedOn.known === known &&
      now - this.lastActedOn.at < (this.deps.memoCooldownMs ?? OAuthAccountWatcher.MEMO_COOLDOWN_MS)
    ) {
      return "skip";
    }
    this.lastActedOn = { onDisk: onDiskEmail, known, at: now };
    this.deps.refresh(comparison);
    return comparison;
  }
}

function retryOAuthWatcher(watcher: OAuthAccountWatcher): void {
  watcher["retryFired"]();
}

/** 磁盘账号 vs 已知邮箱（原始符号: s_r @138566）。 */
function compareStoredAccount(
  stored: { kind: "unreadable" } | { kind: "none" } | { kind: "account"; email: string },
  known: string | undefined,
): OAuthAccountComparison {
  if (stored.kind === "unreadable" || known === undefined) return "skip";
  const email = stored.kind === "account" ? stored.email : null;
  if (email === known) return "skip";
  return email === null ? "signed_out" : "account_replaced";
}
