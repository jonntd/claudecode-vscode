/**
 * extension.ts —— 扩展激活/停用全链（命令注册、webview provider/serializer、URI handler、状态栏）。
 *
 * 来源：bundle.pretty.js
 *   - Q_r@143079（activate 实体）、eyr@143092（激活主体）、iyr@143500（deactivate）
 *   - rnt@143074（状态栏命令 ID 选择）、tyr@143386（walkthrough 一次性引导）、oyr@143494
 *   - 命令注册区 143192-143393；面板序列化 143169-143186；watchForLostTabs 143187-143191
 *   - POe@59839（resolvePanelTarget）、Kf@59649（isClaudePanelTab）、gr@3056
 *   - pS@56744（lockEditorGroup）、dtt/OB@141044-141051、lre@141051
 *   - n6/r6/rTe/tTe@53540-53591、Rae@40899（面板会话恢复新鲜度）、stt@139043
 *   - Xet@138935/nre@138934/g_r@138933（lost-tab 恢复类别）
 *
 * 原始压缩符号 → 新命名对照表：
 *   Q_r  → activateWithDeps（export function activate 为入口）  eyr → activateCore
 *   iyr  → deactivate（export）                                rnt → resolveOpenCommandId
 *   tyr  → maybeShowWalkthrough                                oyr → trackViewingProposedDiff
 *   ont  → extensionActive（模块级）                            Tre → activePanelController（模块级）
 *   pS   → lockEditorGroup                                     POe → resolvePanelTarget
 *   Kf   → isClaudePanelTab                                    gr  → countMatching
 *   OB   → summarizeTabGroup                                   dtt → isPureClaudeTabGroup
 *   r6   → isEmptyTabGroup                                     n6  → isOnlyClaudeTabs
 *   rTe  → pickActiveOrFirstGroupColumn                        tTe → pickRestoreViewColumn
 *   lre  → computePanelViewColumn                              Rae → shouldRestorePanelSession
 *   stt  → isClaudePanelActivationEvent                        Xet → resolveTabRecoveryKind
 *   nre  → LAST_ACTIVATION_SESSION_ID_KEY                      g_r → UNTRACKED_SESSION_SENTINEL
 *   Lit  → PANEL_SESSION_RESTORE_MAX_AGE_MS
 *   I6   → ExtensionStateLike（注入）                           are → PanelControllerLike（注入工厂）
 *   oy/ure → createDiffTempFileProvider/createReadonlyContentProvider（注入）
 *   Bt   → deps.getSetting（注入）                              iy  → getLatestSelection（selectionTracker 导出）
 *   Lv   → deps.isUriIgnored（注入）                            gl/Vl/jo → createAuthManager（注入）
 *   aet/Bne/uet/oxe → deps.activationTelemetry（注入）           vOe/wOe/PJe/CXe/PAe → 注入
 *   Jtt/Qtt/oy(legacy) → deps.ideMcpServer / deps.createDiffTempFileProvider（经 registerLegacyDiffAndMcp 注入）
 *   aj   → DEFAULT_MARKETPLACE.repo（constants.ts）             det → PLUGIN_URL_FRAGMENT_ERROR（本文件内联常量）
 *
 * 注入点（接线 TODO，全部通过 configureActivationDeps 装配，详见 ActivationDeps）：
 *   其余代理负责的模块一律经此注入，不直接 import：
 *   PanelController（are）、ExtensionState（I6）、diff 临时文件 provider（oy/ure）、
 *   gitignore 判定（Lv）、hunk 命令/comment controller（vOe/wOe）、Python 环境监视（PJe）、
 *   最近活动编辑器列跟踪（CXe/xXe）、audio-capture 路径（PAe）、认证管理器（gl/Vl/jo）、
 *   会话 ID/键 zod 校验（iC/oC）、激活期遥测（aet/Bne/uet/oxe）、
 *   IDE MCP server（Jtt/Qtt）与 legacy diff provider（oy，经 commands.ts 注入）、
 *   claude 可执行解析（Dd，经 terminalLauncher 注入）。
 */

import * as vscode from "vscode";
import {
  COMMAND,
  CONTEXT_KEY,
  DEFAULT_MARKETPLACE,
  OUTPUT_CHANNEL_NAME,
  SCHEME,
  STATUS_BAR_TEXT,
  STATUS_BAR_TOOLTIP,
  VIEW,
} from "./constants";
import {
  DiffDecisionEvent,
  DiffTempFileProvider,
  IdeMcpServerDeps,
  registerAcceptRejectDiff,
  registerLegacyDiffAndMcp,
  registerPanelBridgeCommands,
} from "./commands";
import { ClaudeTerminalDeps } from "./terminal/terminalLauncher";
import {
  getLatestSelection,
  IsUriIgnored,
  SelectionContext,
  trackEditorSelections,
} from "./ide/selectionTracker";
import { DocumentClosedEvent } from "./types";
import { CheckpointReviewStore, setSharedCheckpointReviewStore } from "./diff/fileCheckpointReview";
import { InlineCheckpointReviewController } from "./diff/inlineReviewController";

// Re-export types needed by bootstrap
export type { DiffTempFileProvider, DiffDecisionEvent, DocumentClosedEvent };

/** claudeCode.* 设置读取函数（原始符号: Bt@56734 —— workspace.getConfiguration("claudeCode").get(key)） */
export type GetSetting = <T = unknown>(key: string) => T | undefined;

/** readonly 内容 TextDocumentContentProvider（原始 ure 实例：带 scheme 属性） */
export type ReadonlyContentProvider = vscode.TextDocumentContentProvider & { scheme: string };

/** watchForLostTabs 的恢复类别（原始 Xet 返回值） */
export type TabRecoveryKind = "restart" | "reload" | "unknown" | "untracked";

/** 面板序列化状态的可观察字段（原始 deserializeWebviewPanel 中 A?.sessionID / A?.sessionUpdatedAt） */
interface PanelRestoreState {
  sessionID?: string;
  sessionUpdatedAt?: number;
}

/** 面板打开结果（原始 createPanel 返回值中 eyr 消费的字段） */
export interface PanelOpenResult {
  startedInNewColumn?: boolean;
  shownInSidebar?: boolean;
}

/** editor.open 第 7 参（原始 T?.programmatic；取值为 OOe 产出的判别串） */
interface EditorOpenOptions {
  programmatic?: string;
}

/**
 * ExtensionState（原始符号: I6@56368）——eyr 用到的方法子集。
 * 完整实现在 state 模块（另一代理负责），经 createExtensionState 注入。
 */
export interface ExtensionStateLike {
  /** 原始 I6.migrateAllSettings@56690 */
  migrateAllSettings(): void;
  /**
   * 原始 I6.startBookmarkSweeps —— 返回停止清扫的 dispose 函数
   * （eyr 以 `{ dispose: n.startBookmarkSweeps() }` 挂入 subscriptions）。
   */
  startBookmarkSweeps(): () => void;
  /** 原始 I6.getPreferredLocation@56462：preferredLocation === "sidebar" ? "sidebar" : "panel" */
  getPreferredLocation(): "sidebar" | "panel";
  /** 原始 I6.setPreferredLocation@56465：写 Global 配置 preferredLocation */
  setPreferredLocation(location: "sidebar" | "panel"): Promise<void>;
  /** 原始 I6.getFocusView@56441：Bt("focusView") || false */
  getFocusView(): boolean;
  /** 原始 I6.setFocusView@56442：写 Global 配置 focusView */
  setFocusView(value: boolean): Promise<void>;
}

/** createPanelController 的实参（原始 are 构造器 11 参的具名化） */
export interface PanelControllerArgs {
  extensionUri: vscode.Uri;
  context: vscode.ExtensionContext;
  output: vscode.LogOutputChannel;
  /** 原始 are.settings 字段：I6 实例（unreadSessionKeys/panelTabSessions 等读自此） */
  extensionState: ExtensionStateLike;
  leftTempFileProvider: DiffTempFileProvider;
  rightTempFileProvider: DiffTempFileProvider;
  readOnlyTempFileProvider: ReadonlyContentProvider;
  /** 原始 acceptOrRejectDiffs：registerAcceptRejectDiff 的事件 */
  acceptOrRejectDiffs: vscode.Event<DiffDecisionEvent>;
  selectionChanged: vscode.Event<SelectionContext | undefined>;
  documentClosed: vscode.Event<DocumentClosedEvent>;
  /** 原始 getSelection：`() => iy`，绑 selectionTracker 的 getLatestSelection */
  getLatestSelection: () => SelectionContext | undefined;
}

/**
 * PanelController（原始符号: are@139119）——activate 链用到的全部方法签名（按源码调用点整理）。
 * 实现在 panel 模块（另一代理负责），经 createPanelController 注入。
 */
export interface PanelControllerLike extends vscode.Disposable, vscode.WebviewViewProvider {
  /** 原始 are.setupPanel@140711（eyr 序列化器以 4 参调用；面板内部有 6 参调用形态） */
  setupPanel(
    panel: vscode.WebviewPanel,
    sessionId?: unknown,
    prompt?: unknown,
    fullEditor?: unknown,
    focusInput?: boolean,
    restartConfirmed?: boolean,
  ): void;
  /** 原始 are.activateInSidebar@139798：登记待激活会话，返回可撤销句柄 */
  activateInSidebar(sessionId: unknown, prompt?: unknown): unknown;
  /** 原始 are.clearPendingSidebarActivation@139802 */
  clearPendingSidebarActivation(handle: unknown): void;
  /**
   * 原始 are.createPanel@140481。
   * 调用形态：editor.open 传 (sessionId, prompt, arg2, arg3, fullEditor, focusInput)；
   * primaryEditor.open 传 (sessionId, prompt, viewColumn, undefined, true)；window.open 传 (undefined, undefined)。
   */
  createPanel(
    sessionId?: unknown,
    prompt?: unknown,
    viewColumn?: unknown,
    openArgs?: unknown,
    fullEditor?: unknown,
    focusInput?: boolean,
    activate?: boolean,
    restartConfirmed?: boolean,
  ): Promise<PanelOpenResult>;
  /** 原始 are.hasPanelForSession@139754 */
  hasPanelForSession(sessionId: unknown): boolean;
  /** 原始 are.notifyCreateNewConversation@139744 */
  notifyCreateNewConversation(): void;
  /** 原始 are.reopenLastClosedSession@139818：无会话可恢复时 resolve undefined */
  reopenLastClosedSession(): Promise<PanelOpenResult | undefined>;
  /** 原始 are.markActiveSessionUnread@140006：无活动会话 tab 时返回 false */
  markActiveSessionUnread(): boolean;
  /** 原始 are.renameActiveSessionTab@140012 */
  renameActiveSessionTab(): Promise<boolean>;
  /** 原始 are.addActiveSessionTabToGroup@140038 */
  addActiveSessionTabToGroup(): Promise<boolean>;
  /** 原始 are.notifyToggleDictation@139853 */
  notifyToggleDictation(): void;
  /** 原始 are.deliverAtMention@139262：投递成功返回 true */
  deliverAtMention(text: string): boolean;
  /** 原始 are.revealAndDeliverAtMention@139270 */
  revealAndDeliverAtMention(text: string): boolean;
  /** 原始 are.stashAtMentionForNextChatSurface@139293 */
  stashAtMentionForNextChatSurface(text: string): void;
  /** 原始 are.focusLastMessage：无可聚焦会话返回 false */
  focusLastMessage(): boolean;
  /** 原始 are.notifyFontConfigurationChange@139925 */
  notifyFontConfigurationChange(): void;
  /** 原始 are.watchForLostTabs@140223：返回监控 Disposable（或 undefined 表示未启用） */
  watchForLostTabs(recoveryKind: TabRecoveryKind, otherExtensionPresent: boolean): vscode.Disposable | undefined;
  /** 原始 are.notePanelRevived@140318 */
  notePanelRevived(): void;
  /** 原始 are.restoredTabSetup@140308：反序列化状态 → { fullEditor, openSession } */
  restoredTabSetup(state: unknown, title: string): { fullEditor?: boolean; openSession?: unknown };
  /** 原始 are.registerPanelSession@140583 */
  registerPanelSession(sessionId: string, panel: vscode.WebviewPanel): void;
  /** 原始 are.resolveSessionListView@140871：会话列表视图由 provider 包装转发 */
  resolveSessionListView(
    webviewView: vscode.WebviewView,
    webviewContext: vscode.WebviewViewResolveContext,
    token: vscode.CancellationToken,
  ): void;
  /** 原始 are.logout@139485：返回 null 表示本实例未处理（需走认证管理器兜底） */
  logout(): Promise<boolean | null>;
  /** 原始 are.notifyLogout@139497 */
  notifyLogout(): Promise<void>;
  /** 原始 are.openPluginsDialogInChat@139902 */
  openPluginsDialogInChat(plugin: string, marketplace: string): void;
  /** 原始 are.shutdownAll@139475（deactivate 时 5 秒超时竞速） */
  shutdownAll(): Promise<void>;
}

/**
 * 认证管理器（原始符号: gl —— logout 命令在控制器未处理时的兜底，
 * 原调用形态 `new gl(Vl(t), jo())`）。实现在 auth 模块（另一代理负责）。
 */
export interface AuthManagerLike {
  logout(): Promise<boolean | null | undefined>;
}

/** 激活期遥测依赖（原始 aet/Bne/uet/oxe，telemetry 模块另一代理负责） */
export interface ActivationTelemetryDeps {
  /**
   * 原始符号: aet@138104 —— 仅 Production 模式读取上次扩展更新检查记录
   * （EIe@59871：{ version, pending?: { version, attempt } }；无记录/非生产返回 undefined）。
   */
  prepareUpdateCheck(context: vscode.ExtensionContext): UpdateCheckRecord | undefined;
  /**
   * 原始符号: Bne@138113 —— 5 秒后执行扩展更新检查；extra 传 { error } 时为失败变体。
   * 非 error 形态会自行往 context.subscriptions 挂取消 Disposable。
   */
  scheduleUpdateCheck(context: vscode.ExtensionContext, output: vscode.LogOutputChannel, record: UpdateCheckRecord, extra?: { error: unknown }): void;
  /** 原始符号: uet@138177 —— 生产模式下延迟上报激活失败 */
  reportActivationFailure(context: vscode.ExtensionContext, output: vscode.LogOutputChannel, error: unknown): void;
  /** 原始符号: oxe@52524 —— 记录 remoteName 供遥测/环境判定使用 */
  setRemoteName(remoteName: string | undefined): void;
}

/** 扩展更新检查记录（原始 SIe@59865 产出形状） */
export interface UpdateCheckRecord {
  version: string;
  pending?: { version: string; attempt: number };
}

/**
 * 激活依赖装配清单（注入点总表，见文件头）。
 * 接线 TODO：由 bootstrap/装配层在 activate 之前调用 configureActivationDeps。
 */
export interface ActivationDeps {
  /** 原始符号: Bt —— claudeCode.* 设置读取 */
  getSetting: GetSetting;
  /** 原始符号: I6 —— ExtensionState 工厂 */
  createExtensionState(context: vscode.ExtensionContext): ExtensionStateLike;
  /** 原始符号: are —— PanelController 工厂 */
  createPanelController(args: PanelControllerArgs): PanelControllerLike;
  /** 原始符号: oy —— 新版 diff 临时文件 provider 工厂（eyr 用 _claude_vscode_fs_left/right） */
  createDiffTempFileProvider(scheme: string): DiffTempFileProvider;
  /** 原始符号: ure —— readonly 内容 provider 工厂（_claude_vscode_fs_readonly） */
  createReadonlyContentProvider(scheme: string): ReadonlyContentProvider;
  /** 原始符号: Lv —— memoized gitignore 忽略判定（带 .cache.clear） */
  isUriIgnored: IsUriIgnored;
  /** 原始符号: vOe@59499 —— proposed hunk 命令注册 */
  registerHunkCommands(subscriptions: vscode.Disposable[]): void;
  /** 原始符号: wOe@59522 —— proposed hunk comment controller 注册 */
  registerHunkCommentController(subscriptions: vscode.Disposable[]): void;
  /** 原始符号: PJe@135273 —— Python 环境选择监视 */
  watchPythonEnvironment(context: vscode.ExtensionContext): void;
  /** 原始符号: CXe@132150 —— 最近活动编辑器 viewColumn 跟踪（读侧 xXe 由面板模块使用） */
  trackLastActiveTextEditorColumn(): vscode.Disposable;
  /** 原始符号: PAe@53340 —— audio-capture native 模块路径配置 */
  configureAudioCapturePath(path: string): void;
  /** 原始符号: gl/Vl/jo —— 认证管理器工厂（logout 兜底） */
  createAuthManager(output: vscode.LogOutputChannel): AuthManagerLike;
  /** 原始符号: iC@45782 —— 会话 ID zod 校验（sf schema，字符串） */
  isSessionId(value: unknown): value is string;
  /** 原始符号: oC@45779 —— 会话键 zod 校验（QG schema，字符串） */
  isSessionKey(value: unknown): value is string;
  /** 原始符号: aet/Bne/uet/oxe —— 激活期遥测 */
  activationTelemetry: ActivationTelemetryDeps;
  /** 终端启动依赖（原 Dd/Bt），透传给 registerLegacyDiffAndMcp */
  terminal: ClaudeTerminalDeps;
  /** IDE MCP server + legacy diff provider（原 Jtt/Qtt/oy），透传给 registerLegacyDiffAndMcp */
  ideMcpServer: IdeMcpServerDeps;
}

/** URI handler /install-plugin 分支中 fragment 非空的报错文案（原始符号: det@138206） */
const PLUGIN_URL_FRAGMENT_ERROR = "Invalid plugin installation URL. The link contains a '#', so nothing was installed.";

/** workspaceState 键：上次激活时的 VSCode sessionId（原始符号: nre@138934） */
const LAST_ACTIVATION_SESSION_ID_KEY = "lastActivationSessionId";
/** 未跟踪哨兵（原始符号: g_r@138933，Xet 判定用） */
const UNTRACKED_SESSION_SENTINEL = "someValue.sessionId";
/** 面板会话恢复新鲜度上限（原始符号: Lit@40897 = 600000ms，Rae 使用） */
const PANEL_SESSION_RESTORE_MAX_AGE_MS = 600000;

/** 当前激活依赖（configureActivationDeps 注入） */
let activationDeps: ActivationDeps | undefined;
/** 扩展是否处于激活态（原始符号: ont@143077） */
let extensionActive = false;
/** 当前 PanelController 引用（原始符号: Tre@143078，deactivate 时 shutdownAll） */
let activePanelController: PanelControllerLike | undefined;

/**
 * 注入激活依赖（接线 TODO 的装配入口，必须在 activate 之前调用）。
 * @param deps 见 ActivationDeps
 */
export function configureActivationDeps(deps: ActivationDeps): void {
  activationDeps = deps;
}

/** 取已注入的激活依赖；未装配时给出明确报错 */
function requireDeps(): ActivationDeps {
  if (!activationDeps) {
    throw new Error(
      "Claude Code extension activation dependencies are not configured; call configureActivationDeps() before activate().",
    );
  }
  return activationDeps;
}

/**
 * 扩展激活入口（原始符号: Q_r@143079）。
 * 副作用：置 NoDefaultCurrentDirectoryInExePath=1；创建 "Claude VSCode" 日志输出通道；
 * 记录 remoteName；失败时上报激活失败遥测后原样抛出。
 */
// 有意添加(非原版):自定义模型供应商 runtime 生命周期钩子。
import { disposeProviderRuntime, whenProviderRuntimeReady } from "./modelProviders/runtime";

export function activate(context: vscode.ExtensionContext): void {
  activateWithDeps(context, requireDeps());
}

/** 原始 Q_r 实体（依赖显式传入，便于测试与装配） */
export function activateWithDeps(context: vscode.ExtensionContext, deps: ActivationDeps): void {
  process.env.NoDefaultCurrentDirectoryInExePath = "1";
  extensionActive = true;
  // 有意添加(非原版):自定义模型供应商 runtime 预热——异步装载 provider_config.json 并解析激活路由,
  // 使首个 CLI spawn(可能早于任何 providers_list 请求)就带上路由 env。失败不阻塞激活(runtime 内已捕获记日志)。
  void whenProviderRuntimeReady();
  const output = vscode.window.createOutputChannel(OUTPUT_CHANNEL_NAME, { log: true });
  context.subscriptions.push(output);
  deps.activationTelemetry.setRemoteName(vscode.env.remoteName);
  const updateCheck = deps.activationTelemetry.prepareUpdateCheck(context);
  try {
    activateCore(context, output, deps);
  } catch (error) {
    if (updateCheck) deps.activationTelemetry.scheduleUpdateCheck(context, output, updateCheck, { error });
    deps.activationTelemetry.reportActivationFailure(context, output, error);
    throw error;
  }
  if (updateCheck) deps.activationTelemetry.scheduleUpdateCheck(context, output, updateCheck);
}

/**
 * 激活主体（原始符号: eyr@143092）。
 * 装配顺序忠实原 bundle：context 键 → ExtensionState → 忽略缓存监听 → diff provider 注册 →
 * viewingProposedDiff/最近编辑器列跟踪 → accept/reject diff 与 hunk UI → 选区跟踪 →
 * PanelController → 字体监听 → 面板桥接命令 → legacy diff + MCP → 版本判定/视图注册 →
 * lost-tab 监控 → 全部用户命令 → 状态栏 → URI handler → walkthrough。
 */
function activateCore(context: vscode.ExtensionContext, output: vscode.LogOutputChannel, deps: ActivationDeps): void {
  vscode.commands.executeCommand("setContext", CONTEXT_KEY.UPDATE_SUPPORTED, false);
  const extensionState = deps.createExtensionState(context);
  extensionState.migrateAllSettings();
  context.subscriptions.push({ dispose: extensionState.startBookmarkSweeps() });
  deps.watchPythonEnvironment(context);
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration("claudeCode.respectGitIgnore") ||
        event.affectsConfiguration("files.exclude") ||
        event.affectsConfiguration("search.exclude") ||
        event.affectsConfiguration("search.useIgnoreFiles")
      )
        deps.isUriIgnored.cache?.clear?.();
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      deps.isUriIgnored.cache?.clear?.();
    }),
  );
  const leftProvider = deps.createDiffTempFileProvider(SCHEME.FS_LEFT);
  context.subscriptions.push(vscode.workspace.registerFileSystemProvider(leftProvider.scheme, leftProvider));
  const rightProvider = deps.createDiffTempFileProvider(SCHEME.FS_RIGHT);
  context.subscriptions.push(vscode.workspace.registerFileSystemProvider(rightProvider.scheme, rightProvider));
  const readOnlyProvider = deps.createReadonlyContentProvider(SCHEME.FS_READONLY);
  context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider(readOnlyProvider.scheme, readOnlyProvider));
  context.subscriptions.push(trackViewingProposedDiff(rightProvider.scheme));
  context.subscriptions.push(deps.trackLastActiveTextEditorColumn());
  const acceptOrRejectDiffs = registerAcceptRejectDiff(context.subscriptions);
  deps.registerHunkCommands(context.subscriptions);
  deps.registerHunkCommentController(context.subscriptions);
  const { selectionChanged, documentClosed } = trackEditorSelections(context.subscriptions, {
    isUriIgnored: deps.isUriIgnored,
    getSetting: deps.getSetting,
  });
  const controller = deps.createPanelController({
    extensionUri: context.extensionUri,
    context,
    output,
    extensionState,
    leftTempFileProvider: leftProvider,
    rightTempFileProvider: rightProvider,
    readOnlyTempFileProvider: readOnlyProvider,
    acceptOrRejectDiffs,
    selectionChanged,
    documentClosed,
    getLatestSelection,
  });
  activePanelController = controller;
  context.subscriptions.push(controller);
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration("chat.fontSize") ||
        event.affectsConfiguration("chat.fontFamily") ||
        event.affectsConfiguration("chat.editor.fontSize") ||
        event.affectsConfiguration("chat.editor.fontFamily") ||
        event.affectsConfiguration("chat.editor.fontWeight")
      )
        controller.notifyFontConfigurationChange();
    }),
  );
  registerPanelBridgeCommands(context.subscriptions, controller);
  registerLegacyDiffAndMcp(context, output, {
    nativeAtMentionCallback: (text) => controller.deliverAtMention(text),
    terminalDeps: deps.terminal,
    ideMcpServer: deps.ideMcpServer,
  });
  const versionParts = vscode.version.split(".").map(Number);
  const major = versionParts[0] ?? 0;
  const minor = versionParts[1] ?? 0;
  const supportsSecondarySidebar = major > 1 || (major === 1 && minor >= 106);
  if (!supportsSecondarySidebar) {
    vscode.commands.executeCommand("setContext", CONTEXT_KEY.DOES_NOT_SUPPORT_SECONDARY_SIDEBAR, true);
  }
  vscode.commands.executeCommand("setContext", CONTEXT_KEY.SESSIONS_LIST_ENABLED, true);
  vscode.commands.executeCommand("setContext", CONTEXT_KEY.PRIMARY_EDITOR_ENABLED, true);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(VIEW.SIDEBAR, controller, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(VIEW.SIDEBAR_SECONDARY, controller, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      VIEW.SESSIONS_LIST,
      {
        resolveWebviewView(webviewView, webviewContext, token) {
          controller.resolveSessionListView(webviewView, webviewContext, token);
        },
      },
      { webviewOptions: { retainContextWhenHidden: true } },
    ),
  );
  context.subscriptions.push(
    vscode.window.registerWebviewPanelSerializer(VIEW.PANEL, {
      async deserializeWebviewPanel(panel: vscode.WebviewPanel, state: unknown) {
        controller.notePanelRevived();
        const panelState = state as PanelRestoreState | undefined;
        const setup = controller.restoredTabSetup(panelState ?? {}, panel.title);
        const fullEditor = setup.fullEditor;
        const openSession = deps.isSessionId(setup.openSession) ? setup.openSession : undefined;
        controller.setupPanel(panel, openSession, undefined, fullEditor);
        const sessionId = typeof panelState?.sessionID === "string" ? panelState.sessionID : openSession;
        if (deps.isSessionId(sessionId) && shouldRestorePanelSession(sessionId, panelState?.sessionUpdatedAt)) {
          controller.registerPanelSession(sessionId, panel);
        }
      },
    }),
  );
  const lostTabWatch = controller.watchForLostTabs(
    resolveTabRecoveryKind(context.workspaceState.get(LAST_ACTIVATION_SESSION_ID_KEY), vscode.env.sessionId),
    vscode.extensions.all.some((extension) => extension.id !== context.extension.id && isClaudePanelActivationEvent(extension.packageJSON)),
  );
  if (lostTabWatch) context.subscriptions.push(lostTabWatch);
  // 真实文件快照 + 编辑器内 Hunk 级保留/撤回审阅控制器
  const checkpointStore = new CheckpointReviewStore({
    writeDiskOverride: InlineCheckpointReviewController.syncFileToDiskAndEditor,
  });
  setSharedCheckpointReviewStore(checkpointStore);
  context.subscriptions.push(new InlineCheckpointReviewController(checkpointStore));
  context.workspaceState
    .update(LAST_ACTIVATION_SESSION_ID_KEY, vscode.env.sessionId)
    .then(undefined, (error) => {
      output.warn(
        `Gode Code could not save data it needs to recover its tabs if the extension restarts. If a Gode Code tab stops responding, run Developer: Reload Window. Error: ${String(error)}`,
      );
    });
  context.subscriptions.push(
    vscode.commands.registerCommand(
      COMMAND.EDITOR_OPEN,
      async (sessionId?: unknown, prompt?: unknown, arg2?: unknown, arg3?: unknown, fullEditor?: unknown, options?: EditorOpenOptions) => {
        const decision = resolvePanelTarget({
          programmatic: options?.programmatic,
          preferredLocation: extensionState.getPreferredLocation(),
          sessionAlreadyOpenInPanel: controller.hasPanelForSession(sessionId),
          fullEditor: fullEditor === true,
        });
        if (decision.target === "sidebar") {
          const pendingActivation = controller.activateInSidebar(sessionId, prompt);
          try {
            await vscode.commands.executeCommand(
              supportsSecondarySidebar ? "claudeVSCodeSidebarSecondary.focus" : "claudeVSCodeSidebar.focus",
            );
          } catch (error) {
            controller.clearPendingSidebarActivation(pendingActivation);
            throw error;
          }
          return;
        }
        const { startedInNewColumn, shownInSidebar } = await controller.createPanel(
          sessionId,
          prompt,
          arg2,
          arg3,
          fullEditor,
          decision.focusInput,
        );
        if (startedInNewColumn) await lockEditorGroup();
        if (decision.updatePreferredLocationToPanel && shownInSidebar !== true) extensionState.setPreferredLocation("panel");
      },
    ),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.PRIMARY_EDITOR_OPEN, async (sessionId?: unknown, prompt?: unknown) => {
      await controller.createPanel(sessionId, prompt, computePanelViewColumn(), undefined, true);
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.EDITOR_OPEN_LAST, async () => {
      if (extensionState.getPreferredLocation() === "sidebar") {
        await vscode.commands.executeCommand(COMMAND.SIDEBAR_OPEN);
        return;
      }
      await vscode.commands.executeCommand(COMMAND.EDITOR_OPEN);
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.NEW_CONVERSATION, async () => {
      controller.notifyCreateNewConversation();
    }),
  );
  let reopenQueue = Promise.resolve();
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.REOPEN_CLOSED_SESSION, () => {
      const task = reopenQueue.then(async () => {
        const reopened = await controller.reopenLastClosedSession();
        if (!reopened) {
          await vscode.commands.executeCommand("workbench.action.reopenClosedEditor");
          return;
        }
        if (reopened.startedInNewColumn) await lockEditorGroup();
      });
      reopenQueue = task.catch(() => {});
      return task;
    }),
  );
  deps.configureAudioCapturePath(context.asAbsolutePath("resources/audio-capture"));
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.TOGGLE_DICTATION, () => {
      controller.notifyToggleDictation();
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.MARK_SESSION_UNREAD, () => {
      if (!controller.markActiveSessionUnread())
        vscode.window.showInformationMessage("No active Gode Code session tab to mark as unread.");
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.RENAME_SESSION_TAB, async () => {
      if (!(await controller.renameActiveSessionTab()))
        vscode.window.showInformationMessage("No active Gode Code session tab to rename.");
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.ADD_SESSION_TAB_TO_GROUP, async () => {
      if (!(await controller.addActiveSessionTabToGroup()))
        vscode.window.showInformationMessage("No active Gode Code session tab to add to a group.");
    }),
  );
  let focusViewQueue = Promise.resolve();
  let focusViewInFlight = false;
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.TOGGLE_FOCUS_VIEW, () => {
      if (focusViewInFlight) return focusViewQueue;
      focusViewInFlight = true;
      const task = focusViewQueue
        .catch(() => {})
        .then(async () => {
          focusViewInFlight = false;
          await extensionState.setFocusView(!extensionState.getFocusView());
        });
      focusViewQueue = task;
      return task;
    }),
  );
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
  statusBarItem.text = STATUS_BAR_TEXT;
  statusBarItem.tooltip = STATUS_BAR_TOOLTIP;
  const updateStatusBarCommand = () => {
    statusBarItem.command = resolveOpenCommandId(deps.getSetting("useTerminal"));
  };
  updateStatusBarCommand();
  statusBarItem.show();
  context.subscriptions.push(
    statusBarItem,
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("claudeCode.useTerminal")) updateStatusBarCommand();
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.SIDEBAR_OPEN, async () => {
      extensionState.setPreferredLocation("sidebar");
      if (!supportsSecondarySidebar) {
        vscode.window.showWarningMessage(
          "Secondary Sidebar not supported in this version of VSCode. Please update your VSCode to use. Opening in Activity Bar instead.",
        );
        await vscode.commands.executeCommand("claudeVSCodeSidebar.focus");
        return;
      }
      await vscode.commands.executeCommand("claudeVSCodeSidebarSecondary.focus");
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.WINDOW_OPEN, async () => {
      const previousGroups = new Set(vscode.window.tabGroups.all);
      await controller.createPanel(undefined, undefined);
      await vscode.commands.executeCommand("workbench.action.moveEditorToNewWindow");
      const activeGroup = vscode.window.tabGroups.activeTabGroup;
      if (!previousGroups.has(activeGroup) && isPureClaudeTabGroup(activeGroup)) await lockEditorGroup();
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.LOGOUT, async () => {
      let loggedOut: boolean | null | undefined = await controller.logout();
      if (loggedOut === null) loggedOut = await deps.createAuthManager(output).logout();
      if (loggedOut) {
        await controller.notifyLogout();
        vscode.window.showInformationMessage("Successfully logged out from Claude");
      } else {
        vscode.window.showErrorMessage("Failed to logout completely. Some credentials may remain.");
      }
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.SHOW_LOGS, () => {
      output.show();
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND.OPEN_WALKTHROUGH, () => {
      const extensionId = context.extension.id;
      vscode.commands.executeCommand("workbench.action.openWalkthrough", `${extensionId}#claude-code-walkthrough`, false);
    }),
  );
  context.subscriptions.push(
    vscode.window.registerUriHandler({
      handleUri(uri: vscode.Uri) {
        const query = new URLSearchParams(uri.query);
        switch (uri.path) {
          case "/install-plugin": {
            if (uri.fragment !== "") {
              vscode.window.showErrorMessage(PLUGIN_URL_FRAGMENT_ERROR);
              return;
            }
            const plugin = query.get("plugin");
            const marketplace = query.get("marketplace") ?? DEFAULT_MARKETPLACE.repo;
            if (!plugin) {
              vscode.window.showErrorMessage("Invalid plugin installation URL. The plugin parameter is required.");
              return;
            }
            controller.openPluginsDialogInChat(plugin, marketplace);
            return;
          }
          case "/open": {
            const session = query.get("session") ?? undefined;
            const prompt = query.get("prompt") ?? undefined;
            if (session !== undefined && !deps.isSessionKey(session)) return;
            vscode.commands.executeCommand(COMMAND.PRIMARY_EDITOR_OPEN, session, prompt);
            return;
          }
        }
      },
    }),
  );
  if (process.env.ENABLE_INSTALL_PLUGIN === "true") {
    context.subscriptions.push(
      vscode.commands.registerCommand(COMMAND.INSTALL_PLUGIN, async () => {
        const input = await vscode.window.showInputBox({
          prompt: "plugin@marketplace (e.g. my-plugin@https://github.com/org/repo)",
          placeHolder: "plugin@marketplace",
        });
        if (!input) return;
        const [plugin, ...marketplaceParts] = input.split("@");
        const marketplace = marketplaceParts.join("@") || DEFAULT_MARKETPLACE.repo;
        if (!plugin) return;
        await controller.openPluginsDialogInChat(plugin, marketplace);
      }),
    );
  }
  maybeShowWalkthrough(context);
}

/**
 * 扩展停用（原始符号: iyr@143500）。
 * 打点 "Claude code extension is now deactivated"，清激活态；
 * 若 PanelController 存在，与其 shutdownAll 做 5 秒超时竞速。
 */
export async function deactivate(): Promise<void> {
  console.log("Claude code extension is now deactivated");
  extensionActive = false;
  // 有意添加(非原版):释放供应商 runtime(含本地翻译代理 HTTP 服务)。
  disposeProviderRuntime();
  if (activePanelController) {
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 5000));
    await Promise.race([activePanelController.shutdownAll(), timeout]);
  }
}

/** 状态栏命令 ID：useTerminal 开 → terminal.open，否则 editor.openLast（原始符号: rnt@143074） */
function resolveOpenCommandId(useTerminal: unknown): string {
  return useTerminal ? COMMAND.TERMINAL_OPEN : COMMAND.EDITOR_OPEN_LAST;
}

/**
 * 一次性 walkthrough 引导（原始符号: tyr@143386）。
 * 已迁移过位置或已展示过 walkthrough 时跳过；否则记录时间戳并在 1 秒后打开 walkthrough。
 */
async function maybeShowWalkthrough(context: vscode.ExtensionContext): Promise<void> {
  if (context.globalState.get("lastClaudeLocationMigrated")) return;
  if (context.globalState.get("walkthroughShown") !== undefined) return;
  await context.globalState.update("walkthroughShown", Date.now());
  setTimeout(() => {
    vscode.commands.executeCommand(COMMAND.OPEN_WALKTHROUGH);
  }, 1000);
}

/**
 * 新版 viewingProposedDiff context 跟踪（原始符号: oyr@143494）。
 * 任一可见编辑器是右侧 diff scheme（_claude_vscode_fs_right）时置 context 键。
 */
function trackViewingProposedDiff(scheme: string): vscode.Disposable {
  return vscode.window.onDidChangeVisibleTextEditors((editors) => {
    const viewingDiff = editors.some((editor) => editor?.document.uri.scheme === scheme);
    vscode.commands.executeCommand("setContext", CONTEXT_KEY.VIEWING_PROPOSED_DIFF, viewingDiff);
  });
}

/**
 * 编辑器组锁定（原始符号: pS@56744）。
 * claudeCode.lockEditorGroups 关闭（缺省开启）时直接 resolve。
 */
async function lockEditorGroup(): Promise<void> {
  const deps = requireDeps();
  if (!(deps.getSetting<boolean>("lockEditorGroups") ?? true)) return;
  await vscode.commands.executeCommand("workbench.action.lockEditorGroup");
}

/** editor.open 目标决策（原始符号: POe@59839） */
interface PanelTargetDecision {
  target: "sidebar" | "panel";
  updatePreferredLocationToPanel: boolean;
  focusInput: boolean;
}

/**
 * 解析 editor.open 的目标与副作用（原始符号: POe@59839）。
 * 程序化打开（programmatic 非空）：仅 honor-preferred-location + 偏好 sidebar + 会话未开面板时
 * 进侧栏，否则开面板，且不改偏好、不聚焦输入；用户命令打开恒开面板。
 */
function resolvePanelTarget(options: {
  programmatic?: string;
  preferredLocation?: string;
  sessionAlreadyOpenInPanel: boolean;
  fullEditor: boolean;
}): PanelTargetDecision {
  const { programmatic, preferredLocation, sessionAlreadyOpenInPanel, fullEditor } = options;
  if (programmatic) {
    return {
      target:
        programmatic === "honor-preferred-location" && preferredLocation === "sidebar" && !sessionAlreadyOpenInPanel
          ? "sidebar"
          : "panel",
      updatePreferredLocationToPanel: false,
      focusInput: false,
    };
  }
  return { target: "panel", updatePreferredLocationToPanel: !fullEditor, focusInput: true };
}

/** 统计满足条件的元素个数（原始符号: gr@3056） */
function countMatching<T>(items: readonly T[], predicate: (item: T) => boolean): number {
  let count = 0;
  for (const item of items) count += Number(Boolean(predicate(item)));
  return count;
}

/** 是否为 Claude 面板 webview tab（原始符号: Kf@59649） */
function isClaudePanelTab(tab: vscode.Tab): boolean {
  return tab.input instanceof vscode.TabInputWebview && tab.input.viewType.includes("claudeVSCodePanel");
}

/** tab 组摘要（原始符号: OB@141047） */
interface TabGroupSummary {
  viewColumn: vscode.ViewColumn | undefined;
  isActive: boolean;
  claudeTabCount: number;
  otherTabCount: number;
}

/** 汇总一个 tab 组的 Claude/非 Claude tab 数（原始符号: OB@141047） */
function summarizeTabGroup(group: vscode.TabGroup): TabGroupSummary {
  const claudeTabCount = countMatching(group.tabs, isClaudePanelTab);
  return { viewColumn: group.viewColumn, isActive: group.isActive, claudeTabCount, otherTabCount: group.tabs.length - claudeTabCount };
}

/** 空组（无任何 tab）（原始符号: r6@53584） */
function isEmptyTabGroup(summary: TabGroupSummary): boolean {
  return summary.claudeTabCount === 0 && summary.otherTabCount === 0;
}

/** 纯 Claude tab 组（有 Claude tab 且无其他 tab）（原始符号: n6@53540） */
function isOnlyClaudeTabs(summary: TabGroupSummary): boolean {
  return summary.claudeTabCount > 0 && summary.otherTabCount === 0;
}

/** 优先取满足条件的活动组，否则取第一个满足条件的组（原始符号: rTe@53587） */
function pickActiveOrFirstGroupColumn(groups: readonly TabGroupSummary[], predicate: (summary: TabGroupSummary) => boolean): vscode.ViewColumn | undefined {
  return (groups.find((group) => group.isActive && predicate(group)) ?? groups.find(predicate))?.viewColumn;
}

/**
 * 面板恢复列选择（原始符号: tTe@53565）：
 * 优先纯 Claude 活动组，否则任一纯 Claude 组，最后取活动的含 Claude 组。
 */
function pickRestoreViewColumn(groups: readonly TabGroupSummary[]): vscode.ViewColumn | undefined {
  return pickActiveOrFirstGroupColumn(groups, isOnlyClaudeTabs) ?? groups.find((group) => group.isActive && group.claudeTabCount > 0)?.viewColumn;
}

/** primaryEditor.open 的目标列（原始符号: lre@141051；无候选时回退 Active） */
function computePanelViewColumn(): vscode.ViewColumn {
  return pickRestoreViewColumn(vscode.window.tabGroups.all.map(summarizeTabGroup)) ?? vscode.ViewColumn.Active;
}

/** window.open 用：新窗口组是否为纯 Claude tab 组（原始符号: dtt@141044 = n6(OB(e))） */
function isPureClaudeTabGroup(group: vscode.TabGroup): boolean {
  return isOnlyClaudeTabs(summarizeTabGroup(group));
}

/**
 * 反序列化的会话是否值得重新登记（原始符号: Rae@40899）。
 * 无时间戳视为新鲜；超过 10 分钟视为过期。
 */
function shouldRestorePanelSession(sessionId: string | undefined, sessionUpdatedAt: number | undefined): boolean {
  if (!sessionId) return false;
  return sessionUpdatedAt === undefined || Date.now() - sessionUpdatedAt < PANEL_SESSION_RESTORE_MAX_AGE_MS;
}

/**
 * 其他扩展的 package.json 是否声明了 onWebviewPanel:claudeVSCodePanel
 * （原始符号: stt@139043，lost-tab 监控的"另一份 Claude 扩展"判定）。
 */
function isClaudePanelActivationEvent(packageJSON: unknown): boolean {
  if (typeof packageJSON !== "object" || packageJSON === null || !("activationEvents" in packageJSON)) return false;
  const activationEvents = (packageJSON as Record<string, unknown>).activationEvents;
  return Array.isArray(activationEvents) && activationEvents.includes("onWebviewPanel:claudeVSCodePanel");
}

/**
 * lost-tab 恢复类别（原始符号: Xet@138935）。
 * 哨兵未记录 → "untracked"；workspaceState 无值 → "unknown"；相同 → "restart"，否则 "reload"。
 */
function resolveTabRecoveryKind(lastSessionId: unknown, currentSessionId: string): TabRecoveryKind {
  if (currentSessionId === UNTRACKED_SESSION_SENTINEL) return "untracked";
  if (typeof lastSessionId !== "string") return "unknown";
  return lastSessionId === currentSessionId ? "restart" : "reload";
}
