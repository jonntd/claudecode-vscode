/**
 * surfaceCaps —— 会话 UI 状态族（D2）+ 会话暂存槽位（L2/Ioe）+ SDK 对话宿主表面能力（N2/Doe）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [2413-2676]  会话 UI 一次性状态族     D2 → SessionFlags
 *   - [2677-2689]  入站文件到达状态工厂     Ioe → newInboundArrivalState
 *   - [2690-2854]  会话暂存槽位             L2 → SessionScratch
 *                  （plan slug 缓存 / 分支链接 / vim 共享态 / 预取票据 / 各去重集合 / 目标 idle 检查）
 *   - [2855-2981]  SDK 对话宿主能力         N2 → SurfaceCapabilities
 *   - [2984]       默认表面能力常量         Doe → DEFAULT_SURFACE_CAPS（Loe 模块 init 内赋值）
 *
 * 同区间跳过/归他批次的部分：
 *   - [2410-2412]  Poe 模块 init —— 仅 `Xa()` 装配调用（perHostContext 原语模块），无独立状态。
 *
 * 原始压缩符号 → 新命名对照表：
 *   D2   → SessionFlags
 *   Ioe  → newInboundArrivalState
 *   L2   → SessionScratch
 *   N2   → SurfaceCapabilities
 *   Doe  → DEFAULT_SURFACE_CAPS
 *
 * TODO(接线): Voe 装配（sessionFlags@3550 / sessionScratch@3552 / surfaceCapabilities@3553）
 *   以 `new D2()/new L2()/new N2()` 填充槽位（fork 会话复用 root）——见 sessionContext.ts
 *   的 SessionSlotFactories；surfaceCapabilities.caps() 的读取面为 mie/hie（@5351/@5354）。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - DEFAULT_SURFACE_CAPS = { renderTarget: "ink", workspace: "local", canDrive: true,
 *     transcriptSource: "local-jsonl", remote: null }
 *   - markRemote(e)：workspace 在 "remote"/"local" 间切换（caps() 的读取面为 mie/hie：
 *     `caps().workspace === "remote"`，见 5351/5354）
 *   - replaceRvSupervisorLinkLive 仅在值变化时发射信号；replaceReplBridgeActive 同值直接返回
 *   - SessionScratch.reset() 对预取票据逐一 clearTimeout+abort，对 goal 检查/重提 clearTimeout，
 *     对 workerCheckin clearInterval(timer)
 *   - replaceChromeAvailabilityStagesLogged(e)：先换新集合，e 为真时才锚定 Date.now()
 */

import { createSignal } from "./noWorkingDirError";

/* ------------------------------------------------------------------ */
/* SurfaceCaps（Doe 常量形状）                                         */
/* ------------------------------------------------------------------ */

/** 表面能力快照（`N2.caps()` 返回形状；Doe 常量给出全部默认字段）。 */
export interface SurfaceCaps {
  /** 渲染目标（默认 "ink"） */
  renderTarget: string;
  /** 会话所在面："local" | "remote"（markRemote 切换） */
  workspace: string;
  /** 宿主能否驱动会话（默认 true） */
  canDrive: boolean;
  /** transcript 来源（默认 "local-jsonl"） */
  transcriptSource: string;
  /** 远端信息（默认 null） */
  remote: unknown;
  // [还原省略] 远端/SDK 变体可能附加字段，按原样透传。
  [key: string]: unknown;
}

/**
 * `Doe` → DEFAULT_SURFACE_CAPS（@2984，Loe 模块 init 赋值）。
 * 注意：每次 N2 构造/reset 都直接引用该共享常量（原 bundle 亦如此，从不原地改写）。
 */
export const DEFAULT_SURFACE_CAPS: SurfaceCaps = {
  renderTarget: "ink",
  workspace: "local",
  canDrive: true,
  transcriptSource: "local-jsonl",
  remote: null,
};

/* ------------------------------------------------------------------ */
/* D2（@2413-2676）会话 UI 一次性状态族                                */
/* ------------------------------------------------------------------ */

/** 远程接管（teleport）会话信息（类内自证 hasLoggedFirstMessage 字段）。 */
export interface TeleportedSessionInfo {
  hasLoggedFirstMessage: boolean;
  // [还原省略] 其余 teleport 字段按原样透传。
  [key: string]: unknown;
}

/**
 * `D2`（@2413-2676）：会话 UI 一次性状态族。
 * 引导/信任对话框、plan/auto 模式退出附件、memory 开关族、gate 闩（工具桩/verify/commit/
 * memory 形状）、routine/团队/teleport、claude.md 缓存、skills/plugins 同步开关与否决、
 * 压缩前后挂起对（key + 压缩前响应）。
 */
export class SessionFlags {
  #onboardingShownThisSession = false;
  #lspRecommendationShownThisSession = false;
  #sessionTrustAccepted = false;
  #homeTrustDialogAccepted = false;
  #hasExitedPlanMode = false;
  #needsPlanModeExitAttachment = false;
  #needsAutoModeExitAttachment = false;
  #memoryToggledOff = false;
  #autoMemoryOffThisSession = false;
  #memoryPausedByCommand = false;
  #accountMemorySessionMode: unknown = void 0;
  #accountMemorySessionModeRestored = false;
  #accountMemoryLaunchMode: unknown = void 0;
  #restoredMemoryPause = false;
  #restoredAutoMemoryOff = false;
  #teardownUnwindRequested = false;
  #backgroundAutoModeSetupInFlight = false;
  #deferredToolStubGateLatch: unknown = null;
  #verifySkillRolloutGateLatch: unknown = null;
  #commitSkillRolloutGateLatch: unknown = null;
  #memoryToolsShapeLatch: unknown = null;
  #proposeGoalAvailabilityLogged = false;
  #activeRoutine: unknown = void 0;
  #inheritedTeamName: string | undefined = void 0;
  #teleportedSessionInfo: TeleportedSessionInfo | null = null;
  #cachedClaudeMdContent: unknown = null;
  #accountSkillsSyncEnabled = false;
  #skillsSyncVetoed = false;
  #accountPluginsSyncEnabled = false;
  #pluginsSyncVetoed = false;
  #pendingContextCompacted: unknown = void 0;
  #responseBeforeCompaction: unknown = void 0;

  onboardingShownThisSession(): boolean {
    return this.#onboardingShownThisSession;
  }

  replaceOnboardingShownThisSession(shown: boolean): void {
    this.#onboardingShownThisSession = shown;
  }

  lspRecommendationShownThisSession(): boolean {
    return this.#lspRecommendationShownThisSession;
  }

  replaceLspRecommendationShownThisSession(shown: boolean): void {
    this.#lspRecommendationShownThisSession = shown;
  }

  sessionTrustAccepted(): boolean {
    return this.#sessionTrustAccepted;
  }

  replaceSessionTrustAccepted(accepted: boolean): void {
    this.#sessionTrustAccepted = accepted;
  }

  homeTrustDialogAccepted(): boolean {
    return this.#homeTrustDialogAccepted;
  }

  replaceHomeTrustDialogAccepted(accepted: boolean): void {
    this.#homeTrustDialogAccepted = accepted;
  }

  hasExitedPlanMode(): boolean {
    return this.#hasExitedPlanMode;
  }

  replaceHasExitedPlanMode(exited: boolean): void {
    this.#hasExitedPlanMode = exited;
  }

  needsPlanModeExitAttachment(): boolean {
    return this.#needsPlanModeExitAttachment;
  }

  replaceNeedsPlanModeExitAttachment(needs: boolean): void {
    this.#needsPlanModeExitAttachment = needs;
  }

  needsAutoModeExitAttachment(): boolean {
    return this.#needsAutoModeExitAttachment;
  }

  replaceNeedsAutoModeExitAttachment(needs: boolean): void {
    this.#needsAutoModeExitAttachment = needs;
  }

  memoryToggledOff(): boolean {
    return this.#memoryToggledOff;
  }

  replaceMemoryToggledOff(off: boolean): void {
    this.#memoryToggledOff = off;
  }

  autoMemoryOffThisSession(): boolean {
    return this.#autoMemoryOffThisSession;
  }

  replaceAutoMemoryOffThisSession(off: boolean): void {
    this.#autoMemoryOffThisSession = off;
  }

  memoryPausedByCommand(): boolean {
    return this.#memoryPausedByCommand;
  }

  replaceMemoryPausedByCommand(paused: boolean): void {
    this.#memoryPausedByCommand = paused;
  }

  accountMemorySessionMode(): unknown {
    return this.#accountMemorySessionMode;
  }

  /** 记录账户 memory 会话模式；restored=true 且模式非空时闩上 restored 标记。 */
  replaceAccountMemorySessionMode(mode: unknown, restored = false): void {
    ((this.#accountMemorySessionMode = mode), (this.#accountMemorySessionModeRestored = restored && mode !== void 0));
  }

  accountMemorySessionModeRestored(): boolean {
    return this.#accountMemorySessionModeRestored;
  }

  accountMemoryLaunchMode(): unknown {
    return this.#accountMemoryLaunchMode;
  }

  replaceAccountMemoryLaunchMode(mode: unknown): void {
    this.#accountMemoryLaunchMode = mode;
  }

  restoredMemoryPause(): boolean {
    return this.#restoredMemoryPause;
  }

  replaceRestoredMemoryPause(paused: boolean): void {
    this.#restoredMemoryPause = paused;
  }

  restoredAutoMemoryOff(): boolean {
    return this.#restoredAutoMemoryOff;
  }

  replaceRestoredAutoMemoryOff(off: boolean): void {
    this.#restoredAutoMemoryOff = off;
  }

  teardownUnwindRequested(): boolean {
    return this.#teardownUnwindRequested;
  }

  replaceTeardownUnwindRequested(requested: boolean): void {
    this.#teardownUnwindRequested = requested;
  }

  backgroundAutoModeSetupInFlight(): boolean {
    return this.#backgroundAutoModeSetupInFlight;
  }

  replaceBackgroundAutoModeSetupInFlight(inFlight: boolean): void {
    this.#backgroundAutoModeSetupInFlight = inFlight;
  }

  deferredToolStubGateLatch(): unknown {
    return this.#deferredToolStubGateLatch;
  }

  replaceDeferredToolStubGateLatch(latch: unknown): void {
    this.#deferredToolStubGateLatch = latch;
  }

  verifySkillRolloutGateLatch(): unknown {
    return this.#verifySkillRolloutGateLatch;
  }

  replaceVerifySkillRolloutGateLatch(latch: unknown): void {
    this.#verifySkillRolloutGateLatch = latch;
  }

  commitSkillRolloutGateLatch(): unknown {
    return this.#commitSkillRolloutGateLatch;
  }

  replaceCommitSkillRolloutGateLatch(latch: unknown): void {
    this.#commitSkillRolloutGateLatch = latch;
  }

  memoryToolsShapeLatch(): unknown {
    return this.#memoryToolsShapeLatch;
  }

  replaceMemoryToolsShapeLatch(latch: unknown): void {
    this.#memoryToolsShapeLatch = latch;
  }

  proposeGoalAvailabilityLogged(): boolean {
    return this.#proposeGoalAvailabilityLogged;
  }

  markProposeGoalAvailabilityLogged(): void {
    this.#proposeGoalAvailabilityLogged = true;
  }

  activeRoutine(): unknown {
    return this.#activeRoutine;
  }

  replaceActiveRoutine(routine: unknown): void {
    this.#activeRoutine = routine;
  }

  inheritedTeamName(): string | undefined {
    return this.#inheritedTeamName;
  }

  replaceInheritedTeamName(name: string | undefined): void {
    this.#inheritedTeamName = name;
  }

  teleportedSessionInfo(): TeleportedSessionInfo | null {
    return this.#teleportedSessionInfo;
  }

  replaceTeleportedSessionInfo(info: TeleportedSessionInfo | null): void {
    this.#teleportedSessionInfo = info;
  }

  /** 标记首条 teleport 消息已记录（仅在有 teleport 信息时生效）。 */
  markFirstTeleportMessageLogged(): void {
    if (this.#teleportedSessionInfo) this.#teleportedSessionInfo.hasLoggedFirstMessage = true;
  }

  cachedClaudeMdContent(): unknown {
    return this.#cachedClaudeMdContent;
  }

  replaceCachedClaudeMdContent(content: unknown): void {
    this.#cachedClaudeMdContent = content;
  }

  accountSkillsSyncEnabled(): boolean {
    return this.#accountSkillsSyncEnabled;
  }

  replaceAccountSkillsSyncEnabled(enabled: boolean): void {
    this.#accountSkillsSyncEnabled = enabled;
  }

  skillsSyncVetoed(): boolean {
    return this.#skillsSyncVetoed;
  }

  replaceSkillsSyncVetoed(vetoed: boolean): void {
    this.#skillsSyncVetoed = vetoed;
  }

  accountPluginsSyncEnabled(): boolean {
    return this.#accountPluginsSyncEnabled;
  }

  replaceAccountPluginsSyncEnabled(enabled: boolean): void {
    this.#accountPluginsSyncEnabled = enabled;
  }

  pluginsSyncVetoed(): boolean {
    return this.#pluginsSyncVetoed;
  }

  replacePluginsSyncVetoed(vetoed: boolean): void {
    this.#pluginsSyncVetoed = vetoed;
  }

  /** 武装"已压缩上下文"挂起对（key + 压缩前响应）。 */
  armPendingContextCompacted(key: unknown, response: unknown): void {
    ((this.#pendingContextCompacted = key), (this.#responseBeforeCompaction = response));
  }

  /** 取走挂起的"已压缩上下文" key。 */
  consumePendingContextCompacted(): unknown {
    const key = this.#pendingContextCompacted;
    return ((this.#pendingContextCompacted = void 0), key);
  }

  forgetPendingContextCompacted(): void {
    ((this.#pendingContextCompacted = void 0), (this.#responseBeforeCompaction = void 0));
  }

  responseBeforeCompaction(): unknown {
    return this.#responseBeforeCompaction;
  }

  forgetResponseBeforeCompaction(): void {
    this.#responseBeforeCompaction = void 0;
  }

  reset(): void {
    ((this.#accountSkillsSyncEnabled = false),
      (this.#skillsSyncVetoed = false),
      (this.#accountPluginsSyncEnabled = false),
      (this.#pluginsSyncVetoed = false),
      (this.#onboardingShownThisSession = false),
      (this.#lspRecommendationShownThisSession = false),
      (this.#sessionTrustAccepted = false),
      (this.#homeTrustDialogAccepted = false),
      (this.#hasExitedPlanMode = false),
      (this.#needsPlanModeExitAttachment = false),
      (this.#needsAutoModeExitAttachment = false),
      (this.#memoryToggledOff = false),
      (this.#autoMemoryOffThisSession = false),
      (this.#memoryPausedByCommand = false),
      (this.#accountMemorySessionMode = void 0),
      (this.#accountMemorySessionModeRestored = false),
      (this.#accountMemoryLaunchMode = void 0),
      (this.#restoredMemoryPause = false),
      (this.#restoredAutoMemoryOff = false),
      (this.#teardownUnwindRequested = false),
      (this.#backgroundAutoModeSetupInFlight = false),
      (this.#deferredToolStubGateLatch = null),
      (this.#verifySkillRolloutGateLatch = null),
      (this.#commitSkillRolloutGateLatch = null),
      (this.#memoryToolsShapeLatch = null),
      (this.#proposeGoalAvailabilityLogged = false),
      (this.#activeRoutine = void 0),
      (this.#inheritedTeamName = void 0),
      (this.#teleportedSessionInfo = null),
      (this.#cachedClaudeMdContent = null),
      (this.#pendingContextCompacted = void 0),
      (this.#responseBeforeCompaction = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* Ioe（@2677-2689）+ L2（@2690-2854）会话暂存槽位                     */
/* ------------------------------------------------------------------ */

/** 预取票据：到期定时器 + 中止控制器（reset 时逐一 clearTimeout+abort）。 */
export interface PrefetchTicket {
  expiry: NodeJS.Timeout;
  abort: AbortController;
}

/** 入站文件预取簿：按 fileUuid 的票据 + 最近预取起点（reset 时整体重建）。 */
export interface InboundAttachmentDownloads {
  byFileUuid: Map<string, PrefetchTicket>;
  recentPrefetchStarts: unknown[];
}

/** worker 定期检查状态（类内自证 timer 字段，reset 用 clearInterval）。 */
export interface WorkerCheckinState {
  timer: NodeJS.Timeout;
  // [还原省略] 其余 worker 检查字段按原样透传。
  [key: string]: unknown;
}

/**
 * `Ioe` → newInboundArrivalState（@2677-2689）：入站文件到达簿初始状态。
 * 主线/旁路两条到达队列各带计数、串行 Promise、放弃标记；pathsArriving(Beside) 为按
 * 路径到达的进行中文件表。
 */
export function newInboundArrivalState(): {
  messagesArriving: number;
  lastInLine: Promise<void>;
  gaveUpOn: unknown;
  besideLine: number;
  lastBesideLine: Promise<void>;
  gaveUpOnBeside: unknown;
  pathsArrivingBeside: Map<string, unknown>;
  toolCallsWaiting: number;
  pathsArriving: Map<string, unknown>;
} {
  return {
    messagesArriving: 0,
    lastInLine: Promise.resolve(),
    gaveUpOn: void 0,
    besideLine: 0,
    lastBesideLine: Promise.resolve(),
    gaveUpOnBeside: void 0,
    pathsArrivingBeside: new Map(),
    toolCallsWaiting: 0,
    pathsArriving: new Map(),
  };
}

/** 入站文件到达簿（Ioe 返回形状）。 */
export type InboundArrivalState = ReturnType<typeof newInboundArrivalState>;

/**
 * `L2`（@2690-2854）：会话暂存槽位（scratch）。
 * plan slug 缓存、分支/PR 链接、vim 共享态、agent 颜色、各类一次性去重集合、
 * 附件摘要/落地文件表、入站文件到达簿、chrome 可用性阶段日志、goal idle 检查/重提、
 * 中断连击与 worker 检查。
 */
export class SessionScratch {
  #planSlugCache = new Map<string, string>();
  #pendingBranchLinks = new Map<string, string>();
  #vimSharedState: unknown = null;
  #agentColorMap = new Map<string, string>();
  #sessionCreatedTeams = new Set<string>();
  #sessionSpawnedTeammatePanes = new Set<string>();
  #surfacedHookSpawnFailures = new Set<string>();
  #bareMcpServerMatchersWarned = new Set<string>();
  #pendingConversationEditKinds = new Set<string>();
  #clientTruncatedAssistantIds = new Set<string>();
  #heldStatelessReplyIds = new Set<string>();
  #unsupportedThreadKeys = new Set<string>();
  #pendingPrLinks = new Set<string>();
  #policyPredicateTelemetryEmitted = new Set<string>();
  #humanAttachmentDigests = new Map<string, string>();
  #inboundAttachmentFiles = new Map<string, unknown>();
  #filesPlacedByName = new Map<string, unknown>();
  #filesPlacedByNameRead: unknown = void 0;
  #inboundAttachmentDownloads: InboundAttachmentDownloads = { byFileUuid: new Map(), recentPrefetchStarts: [] };
  #arrivingInboundFiles = newInboundArrivalState();
  #chromeAvailabilityStagesLogged = new Set<string>();
  #chromeAvailabilityAnchorMs: number | undefined = void 0;
  #pendingGoalIdleCheckin: NodeJS.Timeout | undefined = void 0;
  #pendingGoalReprompt: NodeJS.Timeout | undefined = void 0;
  #goalInterruptionStreak: number | undefined = void 0;
  #workerCheckin: WorkerCheckinState | undefined = void 0;

  planSlugCache(): Map<string, string> {
    return this.#planSlugCache;
  }

  forgetPlanSlug(key: string): void {
    this.#planSlugCache.delete(key);
  }

  pendingBranchLinks(): Map<string, string> {
    return this.#pendingBranchLinks;
  }

  /** 重建分支链接表（丢弃全部挂起项）。 */
  replacePendingBranchLinks(): void {
    this.#pendingBranchLinks = new Map();
  }

  vimSharedState(): unknown {
    return this.#vimSharedState;
  }

  replaceVimSharedState(state: unknown): void {
    this.#vimSharedState = state;
  }

  agentColorMap(): Map<string, string> {
    return this.#agentColorMap;
  }

  sessionCreatedTeams(): Set<string> {
    return this.#sessionCreatedTeams;
  }

  sessionSpawnedTeammatePanes(): Set<string> {
    return this.#sessionSpawnedTeammatePanes;
  }

  surfacedHookSpawnFailures(): Set<string> {
    return this.#surfacedHookSpawnFailures;
  }

  bareMcpServerMatchersWarned(): Set<string> {
    return this.#bareMcpServerMatchersWarned;
  }

  pendingConversationEditKinds(): Set<string> {
    return this.#pendingConversationEditKinds;
  }

  clientTruncatedAssistantIds(): Set<string> {
    return this.#clientTruncatedAssistantIds;
  }

  heldStatelessReplyIds(): Set<string> {
    return this.#heldStatelessReplyIds;
  }

  unsupportedThreadKeys(): Set<string> {
    return this.#unsupportedThreadKeys;
  }

  pendingPrLinks(): Set<string> {
    return this.#pendingPrLinks;
  }

  policyPredicateTelemetryEmitted(): Set<string> {
    return this.#policyPredicateTelemetryEmitted;
  }

  humanAttachmentDigests(): Map<string, string> {
    return this.#humanAttachmentDigests;
  }

  inboundAttachmentFiles(): Map<string, unknown> {
    return this.#inboundAttachmentFiles;
  }

  filesPlacedByName(): Map<string, unknown> {
    return this.#filesPlacedByName;
  }

  filesPlacedByNameRead(): unknown {
    return this.#filesPlacedByNameRead;
  }

  setFilesPlacedByNameRead(state: unknown): void {
    this.#filesPlacedByNameRead = state;
  }

  inboundAttachmentDownloads(): InboundAttachmentDownloads {
    return this.#inboundAttachmentDownloads;
  }

  arrivingInboundFiles(): InboundArrivalState {
    return this.#arrivingInboundFiles;
  }

  chromeAvailabilityStagesLogged(): Set<string> {
    return this.#chromeAvailabilityStagesLogged;
  }

  /** 换新阶段日志集合；传真值时同时锚定 Date.now() 作为可用性判定锚点。 */
  replaceChromeAvailabilityStagesLogged(logged: unknown): void {
    if (((this.#chromeAvailabilityStagesLogged = new Set()), logged)) this.#chromeAvailabilityAnchorMs = Date.now();
  }

  chromeAvailabilityAnchorMs(): number | undefined {
    return this.#chromeAvailabilityAnchorMs;
  }

  pendingGoalIdleCheckin(): NodeJS.Timeout | undefined {
    return this.#pendingGoalIdleCheckin;
  }

  replacePendingGoalIdleCheckin(timer: NodeJS.Timeout | undefined): void {
    this.#pendingGoalIdleCheckin = timer;
  }

  pendingGoalReprompt(): NodeJS.Timeout | undefined {
    return this.#pendingGoalReprompt;
  }

  replacePendingGoalReprompt(timer: NodeJS.Timeout | undefined): void {
    this.#pendingGoalReprompt = timer;
  }

  goalInterruptionStreak(): number | undefined {
    return this.#goalInterruptionStreak;
  }

  replaceGoalInterruptionStreak(streak: number | undefined): void {
    this.#goalInterruptionStreak = streak;
  }

  workerCheckin(): WorkerCheckinState | undefined {
    return this.#workerCheckin;
  }

  replaceWorkerCheckin(checkin: WorkerCheckinState | undefined): void {
    this.#workerCheckin = checkin;
  }

  reset(): void {
    ((this.#planSlugCache = new Map()),
      (this.#pendingBranchLinks = new Map()),
      (this.#vimSharedState = null),
      (this.#agentColorMap = new Map()),
      (this.#sessionCreatedTeams = new Set()),
      (this.#sessionSpawnedTeammatePanes = new Set()),
      (this.#surfacedHookSpawnFailures = new Set()),
      (this.#bareMcpServerMatchersWarned = new Set()),
      (this.#pendingConversationEditKinds = new Set()),
      (this.#clientTruncatedAssistantIds = new Set()),
      (this.#heldStatelessReplyIds = new Set()),
      (this.#unsupportedThreadKeys = new Set()),
      (this.#pendingPrLinks = new Set()),
      (this.#policyPredicateTelemetryEmitted = new Set()),
      (this.#humanAttachmentDigests = new Map()),
      (this.#inboundAttachmentFiles = new Map()),
      (this.#filesPlacedByName = new Map()),
      (this.#filesPlacedByNameRead = void 0));
    for (const ticket of this.#inboundAttachmentDownloads.byFileUuid.values())
      (clearTimeout(ticket.expiry), ticket.abort.abort());
    ((this.#inboundAttachmentDownloads = { byFileUuid: new Map(), recentPrefetchStarts: [] }),
      (this.#arrivingInboundFiles = newInboundArrivalState()),
      (this.#chromeAvailabilityStagesLogged = new Set()),
      (this.#chromeAvailabilityAnchorMs = void 0),
      clearTimeout(this.#pendingGoalIdleCheckin),
      (this.#pendingGoalIdleCheckin = void 0),
      clearTimeout(this.#pendingGoalReprompt),
      (this.#pendingGoalReprompt = void 0),
      (this.#goalInterruptionStreak = void 0),
      clearInterval(this.#workerCheckin?.timer),
      (this.#workerCheckin = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* N2（@2855-2981）SDK 对话宿主能力                                    */
/* ------------------------------------------------------------------ */

/** 主循环状态（类内自证 "idle"/"running" 两个判定值）。 */
export type MainLoopStatus = "idle" | "running";

/** 云端 cwd 记录（replaceCloudCwd 载荷；sessionId 用于 cloudCwdOfSession 匹配）。 */
export interface CloudCwdRecord {
  sessionId: string;
  cwd: string;
  // [还原省略] 其余云端 cwd 字段按原样透传。
  [key: string]: unknown;
}

/**
 * `N2`（@2855-2981）：SDK 对话宿主能力槽位。
 * SDK 对话激活/支持种类、每任务停止/快速追问抢占/嵌套 subagent 工具转发、chrome setup
 * offer 渲染、attacher 能力、RV supervisor 链路、SDK betas、表面能力（caps/markRemote/
 * 云端 cwd）、repl bridge 与主循环忙闲。三个能力变化信号（attacherCapsChanged /
 * rvSupervisorLinkChanged / cloudCwdChanged）。
 */
export class SurfaceCapabilities {
  #sdkDialogHostActive = false;
  #sdkSupportedDialogKinds: unknown = void 0;
  #sdkSupportedDialogKindsSource: unknown = void 0;
  #sdkPerTaskStopAffordance: unknown = void 0;
  #sdkRapidFollowupPreempt: unknown = void 0;
  #sdkForwardNestedSubagentToolCalls: unknown = void 0;
  #hostRendersChromeSetupOffer: unknown = void 0;
  #attacherCaps: unknown = null;
  #rvSupervisorLinkLive = false;
  #sdkBetas: unknown = void 0;
  #caps: SurfaceCaps = DEFAULT_SURFACE_CAPS;
  #replBridgeActive = false;
  #mainLoopStatus: MainLoopStatus = "idle";
  #cloudCwd: CloudCwdRecord | null = null;

  attacherCapsChanged = createSignal();
  rvSupervisorLinkChanged = createSignal();
  cloudCwdChanged = createSignal();

  sdkDialogHostActive(): boolean {
    return this.#sdkDialogHostActive;
  }

  markSdkDialogHostActive(active: boolean): void {
    this.#sdkDialogHostActive = active;
  }

  sdkSupportedDialogKinds(): unknown {
    return this.#sdkSupportedDialogKinds;
  }

  sdkSupportedDialogKindsSource(): unknown {
    return this.#sdkSupportedDialogKindsSource;
  }

  /** 声明支持的对话框种类；kinds 为 undefined 时来源一并置 undefined。 */
  declareDialogKinds(kinds: unknown, source: unknown): void {
    ((this.#sdkSupportedDialogKinds = kinds), (this.#sdkSupportedDialogKindsSource = kinds === void 0 ? void 0 : source));
  }

  sdkPerTaskStopAffordance(): unknown {
    return this.#sdkPerTaskStopAffordance;
  }

  declarePerTaskStopAffordance(affordance: unknown): void {
    this.#sdkPerTaskStopAffordance = affordance;
  }

  sdkRapidFollowupPreempt(): unknown {
    return this.#sdkRapidFollowupPreempt;
  }

  declareRapidFollowupPreempt(preempt: unknown): void {
    this.#sdkRapidFollowupPreempt = preempt;
  }

  sdkForwardNestedSubagentToolCalls(): unknown {
    return this.#sdkForwardNestedSubagentToolCalls;
  }

  declareForwardNestedSubagentToolCalls(forward: unknown): void {
    this.#sdkForwardNestedSubagentToolCalls = forward;
  }

  hostRendersChromeSetupOffer(): unknown {
    return this.#hostRendersChromeSetupOffer;
  }

  declareHostRendersChromeSetupOffer(renders: unknown): void {
    this.#hostRendersChromeSetupOffer = renders;
  }

  attacherCaps(): unknown {
    return this.#attacherCaps;
  }

  replaceAttacherCaps(caps: unknown): void {
    ((this.#attacherCaps = caps), this.attacherCapsChanged.emit());
  }

  rvSupervisorLinkLive(): boolean {
    return this.#rvSupervisorLinkLive;
  }

  replaceRvSupervisorLinkLive(live: boolean): void {
    if (this.#rvSupervisorLinkLive === live) return;
    ((this.#rvSupervisorLinkLive = live), this.rvSupervisorLinkChanged.emit());
  }

  sdkBetas(): unknown {
    return this.#sdkBetas;
  }

  replaceSdkBetas(betas: unknown): void {
    this.#sdkBetas = betas;
  }

  caps(): SurfaceCaps {
    return this.#caps;
  }

  replaceCaps(caps: SurfaceCaps): void {
    this.#caps = caps;
  }

  /** 切换本地/远端面（workspace 字段），其余 caps 字段保持。 */
  markRemote(remote: boolean): void {
    this.#caps = { ...this.#caps, workspace: remote ? "remote" : "local" };
  }

  /** 该会话在远端面且有云端 cwd 记录时返回 cwd，否则 null。 */
  cloudCwdOfSession(sessionId: string): string | null {
    return this.#caps.workspace === "remote" && this.#cloudCwd?.sessionId === sessionId ? this.#cloudCwd.cwd : null;
  }

  replaceCloudCwd(record: CloudCwdRecord | null): void {
    ((this.#cloudCwd = record), this.cloudCwdChanged.emit());
  }

  replBridgeActive(): boolean {
    return this.#replBridgeActive;
  }

  replaceReplBridgeActive(active: boolean): void {
    if (this.#replBridgeActive === active) return;
    this.#replBridgeActive = active;
  }

  mainLoopBusy(): boolean {
    return this.#mainLoopStatus !== "idle";
  }

  mainQueryRunning(): boolean {
    return this.#mainLoopStatus === "running";
  }

  replaceMainLoopStatus(status: MainLoopStatus): void {
    this.#mainLoopStatus = status;
  }

  reset(): void {
    ((this.#sdkDialogHostActive = false),
      (this.#sdkSupportedDialogKinds = void 0),
      (this.#sdkSupportedDialogKindsSource = void 0),
      (this.#sdkPerTaskStopAffordance = void 0),
      (this.#sdkRapidFollowupPreempt = void 0),
      (this.#sdkForwardNestedSubagentToolCalls = void 0),
      (this.#hostRendersChromeSetupOffer = void 0),
      (this.#attacherCaps = null),
      (this.#sdkBetas = void 0),
      (this.#caps = DEFAULT_SURFACE_CAPS),
      (this.#replBridgeActive = false),
      (this.#mainLoopStatus = "idle"),
      (this.#rvSupervisorLinkLive = false),
      (this.#cloudCwd = null),
      this.attacherCapsChanged.clear(),
      this.rvSupervisorLinkChanged.clear(),
      this.cloudCwdChanged.clear());
  }
}
