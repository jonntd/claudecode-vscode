/**
 * sessionStateClasses —— CLI 运行时会话状态类群 A（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [67719-68803]（只读还原）。
 *
 * 同区间跳过/归他批次的部分：
 *   - [67719-67838] D1e（会话成本追踪类，67584-67838 的尾部：restore/snapshot/reset 等）
 *     —— 与已还原的 src/core/costTracker.ts（C2 → CostTracker）同类族，本文件不含。
 *   - 本文件实际覆盖 [67839-68803]：L1e/N1e/M1e/U1e/F1e/$1e/B1e/DIe/H1e/j1e/LIe/z1e。
 *
 * 说明：bundle 中存在两份并列的会话槽位类族 —— 早前批次已还原第一份
 * （src/core/sessionStateSlots.ts：x2/A2/T2/k2/R2/O2/P2/I2 @1887-2408），
 * 本文件还原第二份（L1e…z1e @67839-68803）。两份为 bundle 内并存的独立类，
 * 各自 1:1 还原，互不合并。
 *
 * 原始压缩符号 → 新命名对照表：
 *   L1e  → ConsentFallbackState    （consent 会话回退集合 + 会话 consent key）
 *   N1e  → SessionHookRegistration （hooks 注册表 holder + 主线程 agent 类型/hooks）
 *   M1e  → InvokedSkillLedger      （已调用技能记录表）
 *   U1e  → McpRuntimeWiring        （MCP 已批准服务器 + clients/swapper/connections 接线）
 *   F1e  → MainLoopModelOverrides  （主循环模型/effort/回退闩）
 *   $1e  → MemorySectionLedger     （memory sections + 失效 epoch）
 *   B1e  → RequestReplayJournal    （最近 API 请求/主线程缓存 TTL 请求日志）
 *   DIe  → resumeAskOf             （由 resume seed 重建主线程 ask 记录）
 *   H1e  → AskTaskQueue            （ask 任务链队列 + tick 在飞 + keepalive/唤醒计数）
 *   j1e  → SessionBooleanSwitches  （会话布尔开关快照：32 槽位 / 20 个布尔闩）
 *   LIe  → createArrivalQueueState （消息到达排序初始状态工厂）
 *   z1e  → MessageArrivalRegistry  （消息到达排序 + 各类会话期去重集合）
 *
 * 私有字段对照（按类，#e/#t/… → 语义名）：
 *   L1e: #e→#consentFallbacks #t→#consentKeys
 *   N1e: #e→#holderBag #t→#mainThreadAgentType #n→#mainThreadAgentHooks
 *   M1e: #e→#skills
 *   U1e: #e→#approvedServers #t→#clientsAccessor #n→#tenantClients
 *        #i→#connectedClientWiring #s→#toolsSwapper #c→#connectionsAccessor
 *   F1e: #e→#mainLoopModelOverride #t→#mainLoopEffortState #n→#initialMainLoopModel
 *        #i→#initialModelSettingLayer #s→#resolvedOrgDefault #c→#initialEnvDefaultModel
 *        #o→#refusalFallbackOccurred #d→#refusalFallbackHeaderArmed
 *        #u→#refusalFallbackLatchOriginRequestId #l→#silentLaneServerArmed
 *        #r→#refusalFallbackModelLatch #p→#carriedEffortEndReason #f→#availabilityFallbackChain
 *   $1e: #e→#sections #t→#epochCounter #n→#lastInvalidationReason
 *   B1e: #e→#lastAPIRequest #t→#lastCancelledAPIMessageId #n→#lastAPIRequestMessages
 *        #i→#lastClassifierRequests #s→#promptId #c→#promptIndex #o→#lastPersonPrompt
 *        #d→#lastMainRequestId #u→#mainChainReleaseCount #l→#lastMainResponse
 *        #r→#lastMainThreadCacheTtlMs #p→#lastMainThreadCacheRenewal
 *        #f→#lastMainThreadCacheAsk #a→#lastMainThreadRequestAt
 *        #m→#lastLiveMainThreadRequestAt #b→#mainThreadRequestedInProcess
 *        #h→#lastMainThreadContextTokens #g→#resumeSeed #y→#lastApiCompletionTimestamp
 *        #_→#pendingPostCompaction
 *   H1e: #e→#tasks #t→#chainStartedAt #n→#tickInFlightPrompt #i→#tickInFlightPlugin
 *        #s→#consecutiveKeepalives #c→#ended #o→#wakeFires
 *   j1e: #e→#onboardingShown #t→#lspRecommendationShown #n→#sessionTrustAccepted
 *        #i→#homeTrustDialogAccepted #s→#hasExitedPlanMode #c→#needsPlanModeExitAttachment
 *        #o→#needsAutoModeExitAttachment #d→#memoryToggledOff #u→#autoMemoryOffThisSession
 *        #l→#restoredAutoMemoryOff #r→#memoryPausedByCommand
 *        （方法名 restoredAutoMemoryOff 读取 #l；memoryPausedByCommand 读取 #r）
 *        #p→#accountMemorySessionMode #f→#accountMemorySessionModeRestored
 *        #a→#accountMemoryLaunchMode #m→#restoredMemoryPause #b→#backgroundAutoModeSetupInFlight
 *        #h→#deferredToolStubGateLatch #y→#verifySkillRolloutGateLatch
 *        #_→#commitSkillRolloutGateLatch #g→#teardownUnwindRequested
 *        #E→#memoryToolsShapeLatch #v→#proposeGoalAvailabilityLogged
 *        #S→#accountSkillsSyncEnabled #T→#skillsSyncVetoed #w→#accountPluginsSyncEnabled
 *        #A→#pluginsSyncVetoed #k→#pendingContextCompacted #C→#responseBeforeCompaction
 *        #R→#activeRoutine #P→#inheritedTeamName #O→#teleportedSessionInfo
 *        #L→#cachedClaudeMdContent
 *   z1e: #e→#planSlugCache #t→#pendingBranchLinks #n→#vimSharedState #i→#agentColorMap
 *        #s→#sessionCreatedTeams #c→#sessionSpawnedTeammatePanes
 *        #o→#surfacedHookSpawnFailures #d→#bareMcpServerMatchersWarned
 *        #u→#pendingConversationEditKinds #l→#clientTruncatedAssistantIds
 *        #r→#heldStatelessReplyIds #p→#unsupportedThreadKeys #f→#pendingPrLinks
 *        #a→#policyPredicateTelemetryEmitted #m→#humanAttachmentDigests
 *        #b→#inboundAttachmentFiles #h→#filesPlacedByName #y→#filesPlacedByNameRead
 *        #_→#inboundAttachmentDownloads #g→#arrivingInboundFiles
 *        #E→#chromeAvailabilityStagesLogged #v→#chromeAvailabilityAnchorMs
 *        #S→#pendingGoalIdleCheckin #T→#pendingGoalReprompt #w→#goalInterruptionStreak
 *        #A→#workerCheckin
 *
 * 布尔开关快照计数核对（j1e）：
 *   共 32 个槽位；其中 20 个初始化为 !1（布尔闩）：
 *   #e #t #n #i #s #c #o #d #u #l #r #f #m #b #g #v #S #T #w #A；
 *   其余 12 个为非布尔载荷（#p/#a 模式、#h/#y/#_/#E 闩载荷、#k/#C 压缩前后挂起、
 *   #R/#P 例程/团队名、#O/#L 传送信息/缓存内容）。reset() 对全部 32 个逐一复位。
 *
 * 类型说明：原 bundle 为压缩产物，载荷类型已擦除；无法自证形状的载荷以 unknown 透传。
 * 原文 `-1 / 0` 等价记作 `-Infinity`（本文件无）。信号原语 fo() 取自 src/core/signals.ts
 * （sn → createSignal，与 bundle 内 fo@66906 同构）。
 */

import { createSignal } from "../core/signals";

/* ------------------------------------------------------------------ */
/* L1e（@67839-67858）consent 会话回退                                  */
/* ------------------------------------------------------------------ */

export class ConsentFallbackState {
  #consentFallbacks = new Set<string>();
  #consentKeys = new Map<string, string>();

  consentSessionFallback(sessionId: string): boolean {
    return this.#consentFallbacks.has(sessionId);
  }

  replaceConsentSessionFallback(sessionId: string, enabled: boolean): void {
    if (enabled) this.#consentFallbacks.add(sessionId);
    else this.#consentFallbacks.delete(sessionId);
  }

  sessionConsentKey(sessionId: string): string | null {
    return this.#consentKeys.get(sessionId) ?? null;
  }

  replaceSessionConsentKey(sessionId: string, consentKey: string | null): void {
    if (consentKey === null) this.#consentKeys.delete(sessionId);
    else this.#consentKeys.set(sessionId, consentKey);
  }

  reset(): void {
    (this.#consentFallbacks.clear(), this.#consentKeys.clear());
  }
}

/* ------------------------------------------------------------------ */
/* N1e（@67860-67881）hooks 注册                                        */
/* ------------------------------------------------------------------ */

export class SessionHookRegistration {
  #holderBag: { registeredHooks: unknown } = { registeredHooks: null };
  #mainThreadAgentType: string | undefined = void 0;
  #mainThreadAgentHooks: unknown = void 0;

  /** 返回 holder 包（按引用共享，调用方持有后写入对同类实例可见）。 */
  holder(): { registeredHooks: unknown } {
    return this.#holderBag;
  }

  mainThreadAgentType(): string | undefined {
    return this.#mainThreadAgentType;
  }

  replaceMainThreadAgentType(agentType: string | undefined): void {
    this.#mainThreadAgentType = agentType;
  }

  mainThreadAgentHooks(): unknown {
    return this.#mainThreadAgentHooks;
  }

  replaceMainThreadAgentHooks(hooks: unknown): void {
    this.#mainThreadAgentHooks = hooks;
  }

  reset(): void {
    ((this.#holderBag = { registeredHooks: null }),
      (this.#mainThreadAgentType = void 0),
      (this.#mainThreadAgentHooks = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* M1e（@67883-67902）已调用技能记录                                    */
/* ------------------------------------------------------------------ */

export type SkillName = string;

export class InvokedSkillLedger {
  #skills = new Map<SkillName, unknown>();

  skills(): Map<SkillName, unknown> {
    return this.#skills;
  }

  lookup(name: SkillName): unknown {
    return this.#skills.get(name);
  }

  record(name: SkillName, payload: unknown): void {
    this.#skills.set(name, payload);
  }

  forget(name: SkillName): void {
    this.#skills.delete(name);
  }

  forgetAll(): void {
    this.#skills.clear();
  }

  reset(): void {
    this.#skills = new Map();
  }
}

/* ------------------------------------------------------------------ */
/* U1e（@67904-67978）MCP 会话接线                                     */
/* ------------------------------------------------------------------ */

export interface ApprovedMcpServer {
  name: string;
  workspaceKey: string;
}

export type AccessorDisposer = () => void;

export class McpRuntimeWiring {
  #approvedServers: ApprovedMcpServer[] = [];
  #clientsAccessor: (() => unknown) | undefined;
  #tenantClients: (() => unknown) | undefined;
  #connectedClientWiring: unknown;
  #toolsSwapper:
    | ((serverName: unknown, tools: unknown, options: unknown) => boolean)
    | undefined;
  #connectionsAccessor: (() => unknown) | undefined;

  approvedServers(): ApprovedMcpServer[] {
    return this.#approvedServers;
  }

  approveServers(workspaceKey: string, serverNames: string[]): void {
    for (let name of serverNames)
      if (!this.#approvedServers.some((s) => s.name === name && s.workspaceKey === workspaceKey))
        this.#approvedServers.push({ name, workspaceKey });
  }

  registerClientsAccessor(accessor: () => unknown): void {
    this.#clientsAccessor = accessor;
  }

  acquireClientsAccessor(accessor: () => unknown): AccessorDisposer {
    if (this.#clientsAccessor) return () => {};
    return (
      (this.#clientsAccessor = accessor),
      () => {
        if (this.#clientsAccessor === accessor) this.#clientsAccessor = void 0;
      }
    );
  }

  clientsFromAccessor(): unknown {
    return this.#clientsAccessor?.();
  }

  registerTenantClients(accessor: () => unknown): void {
    this.#tenantClients = accessor;
  }

  clientsFromAccessorOrTenant(): unknown {
    return (this.#clientsAccessor ?? this.#tenantClients)?.();
  }

  registerConnectedClientWiring(wiring: unknown): void {
    this.#connectedClientWiring = wiring;
  }

  connectedClientWiring(): unknown {
    return this.#connectedClientWiring;
  }

  registerToolsSwapper(
    swapper: (serverName: unknown, tools: unknown, options: unknown) => boolean,
  ): void {
    this.#toolsSwapper = swapper;
  }

  acquireToolsSwapper(
    swapper: (serverName: unknown, tools: unknown, options: unknown) => boolean,
  ): AccessorDisposer {
    if (this.#toolsSwapper) return () => {};
    return (
      (this.#toolsSwapper = swapper),
      () => {
        if (this.#toolsSwapper === swapper) this.#toolsSwapper = void 0;
      }
    );
  }

  swapServerTools(serverName: unknown, tools: unknown, options: unknown): boolean {
    if (!this.#toolsSwapper) return false;
    return this.#toolsSwapper(serverName, tools, options);
  }

  registerConnections(accessor: () => unknown): void {
    this.#connectionsAccessor = accessor;
  }

  acquireConnections(accessor: () => unknown): AccessorDisposer {
    if (this.#connectionsAccessor) return () => {};
    return (
      (this.#connectionsAccessor = accessor),
      () => {
        if (this.#connectionsAccessor === accessor) this.#connectionsAccessor = void 0;
      }
    );
  }

  connections(): unknown {
    return this.#connectionsAccessor;
  }

  reset(): void {
    ((this.#approvedServers = []), (this.#clientsAccessor = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* F1e（@67980-68088）主循环模型/effort 覆盖                            */
/* ------------------------------------------------------------------ */

/** 拒答回退模型闩载荷（形状由 replaceRefusalFallbackModelLatch 的 carriedEffort 判定自证）。 */
export type RefusalFallbackLatch = {
  carriedEffort?: unknown;
} & Record<string, unknown>;

export class MainLoopModelOverrides {
  #mainLoopModelOverride: unknown = void 0;
  #mainLoopEffortState: unknown = void 0;
  #initialMainLoopModel: unknown = void 0;
  #initialModelSettingLayer: unknown = void 0;
  #resolvedOrgDefault: unknown = void 0;
  #initialEnvDefaultModel: unknown = void 0;
  #refusalFallbackOccurred = false;
  #refusalFallbackHeaderArmed = false;
  #refusalFallbackLatchOriginRequestId: unknown = void 0;
  #silentLaneServerArmed = false;
  #refusalFallbackModelLatch: RefusalFallbackLatch | undefined = void 0;
  #carriedEffortEndReason: unknown = void 0;
  #availabilityFallbackChain: unknown = void 0;

  mainLoopModelOverride(): unknown {
    return this.#mainLoopModelOverride;
  }

  overrideMainLoopModel(model: unknown): void {
    this.#mainLoopModelOverride = model;
  }

  mainLoopEffortState(): unknown {
    return this.#mainLoopEffortState;
  }

  replaceMainLoopEffortState(state: unknown): void {
    this.#mainLoopEffortState = state;
  }

  initialMainLoopModel(): unknown {
    return this.#initialMainLoopModel;
  }

  replaceInitialMainLoopModel(model: unknown): void {
    this.#initialMainLoopModel = model;
  }

  initialModelSettingLayer(): unknown {
    return this.#initialModelSettingLayer;
  }

  replaceInitialModelSettingLayer(layer: unknown): void {
    this.#initialModelSettingLayer = layer;
  }

  resolvedOrgDefault(): unknown {
    return this.#resolvedOrgDefault;
  }

  replaceResolvedOrgDefault(model: unknown): void {
    this.#resolvedOrgDefault = model;
  }

  initialEnvDefaultModel(): unknown {
    return this.#initialEnvDefaultModel;
  }

  replaceInitialEnvDefaultModel(model: unknown): void {
    this.#initialEnvDefaultModel = model;
  }

  refusalFallbackOccurred(): boolean {
    return this.#refusalFallbackOccurred;
  }

  markRefusalFallbackOccurred(originRequestId: unknown): void {
    ((this.#refusalFallbackOccurred = true), (this.#refusalFallbackLatchOriginRequestId ??= originRequestId));
  }

  refusalFallbackHeaderArmed(): boolean {
    return this.#refusalFallbackHeaderArmed;
  }

  armRefusalFallbackHeader(originRequestId: unknown): void {
    ((this.#refusalFallbackHeaderArmed = true), (this.#refusalFallbackLatchOriginRequestId ??= originRequestId));
  }

  refusalFallbackLatchOriginRequestId(): unknown {
    return this.#refusalFallbackLatchOriginRequestId;
  }

  silentLaneServerArmed(): boolean {
    return this.#silentLaneServerArmed;
  }

  armSilentLaneFromServer(): void {
    this.#silentLaneServerArmed = true;
  }

  forgetRefusalFallbackOccurred(): void {
    ((this.#refusalFallbackOccurred = false),
      (this.#refusalFallbackHeaderArmed = false),
      (this.#silentLaneServerArmed = false),
      (this.#refusalFallbackLatchOriginRequestId = void 0));
  }

  refusalFallbackModelLatch(): RefusalFallbackLatch | undefined {
    return this.#refusalFallbackModelLatch;
  }

  replaceRefusalFallbackModelLatch(
    latch: RefusalFallbackLatch | undefined,
    endReason: unknown = "superseded",
  ): void {
    if (this.#refusalFallbackModelLatch?.carriedEffort !== void 0 && latch?.carriedEffort === void 0)
      this.#carriedEffortEndReason = endReason;
    this.#refusalFallbackModelLatch = latch;
  }

  unlatchRefusalFallbackModel(endReason: unknown): void {
    this.replaceRefusalFallbackModelLatch(void 0, endReason);
  }

  takeCarriedEffortEnd(): unknown {
    let reason = this.#carriedEffortEndReason;
    return ((this.#carriedEffortEndReason = void 0), reason);
  }

  availabilityFallbackChain(): unknown {
    return this.#availabilityFallbackChain;
  }

  replaceAvailabilityFallbackChain(chain: unknown): void {
    this.#availabilityFallbackChain = chain;
  }

  reset(): void {
    ((this.#mainLoopModelOverride = void 0),
      (this.#mainLoopEffortState = void 0),
      (this.#initialMainLoopModel = void 0),
      (this.#initialModelSettingLayer = void 0),
      (this.#resolvedOrgDefault = void 0),
      (this.#initialEnvDefaultModel = void 0),
      (this.#refusalFallbackOccurred = false),
      (this.#refusalFallbackHeaderArmed = false),
      (this.#silentLaneServerArmed = false),
      (this.#refusalFallbackLatchOriginRequestId = void 0),
      (this.#refusalFallbackModelLatch = void 0),
      (this.#carriedEffortEndReason = void 0),
      (this.#availabilityFallbackChain = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* $1e（@68090-68114）memory sections + epoch                          */
/* ------------------------------------------------------------------ */

export type MemorySectionId = string;

export class MemorySectionLedger {
  #sections = new Map<MemorySectionId, unknown>();
  #epochCounter = 0;
  #lastInvalidationReason: unknown = void 0;

  sections(): Map<MemorySectionId, unknown> {
    return this.#sections;
  }

  recordSection(id: MemorySectionId, payload: unknown): void {
    this.#sections.set(id, payload);
  }

  forgetAllSections(): void {
    this.#sections.clear();
  }

  noteInvalidation(reason: unknown = "other"): void {
    ((this.#epochCounter += 1), (this.#lastInvalidationReason = reason));
  }

  epoch(): number {
    return this.#epochCounter;
  }

  lastInvalidationReason(): unknown {
    return this.#lastInvalidationReason;
  }

  reset(): void {
    this.#sections = new Map();
  }
}

/* ------------------------------------------------------------------ */
/* B1e（@68116-68287）请求重放日志 + DIe（@68289-68292）resume ask 重建  */
/* ------------------------------------------------------------------ */

/** 主线程缓存 ask 记录（形状由 replaceLastMainThreadCacheTtlMs / isLastMainThreadAskLive 自证）。 */
export interface MainThreadCacheAskRecord {
  ttlMs: number | null;
  model: unknown;
  requestAt: number;
  askedAt: number;
}

/** resume 种子（形状由 applyResumeSeed / DIe / clearLastMainThreadRequest 自证）。 */
export interface ResumeSeed {
  sessionId?: string;
  ask?: { ttlMs: number; model: unknown };
  requestAt: number | null;
  ttlMs: number;
  contextTokens: number | null;
}

/** 主线程缓存续期记录（形状由 recordLastMainThreadCacheRenewal 自证）。 */
export interface MainThreadCacheRenewalRecord {
  requestAt: number;
  at: number;
}

/**
 * DIe → resumeAskOf：由 resume seed 重建主线程 ask 记录；仅在 seed 带 ask 且
 * requestAt 非 null 且不晚于当前时刻时返回。
 */
export function resumeAskOf(seed: ResumeSeed | null | undefined): MainThreadCacheAskRecord | null {
  return seed?.ask !== void 0 && seed.requestAt !== null && seed.requestAt <= Date.now()
    ? { ...seed.ask, requestAt: seed.requestAt, askedAt: seed.requestAt }
    : null;
}

export class RequestReplayJournal {
  #lastAPIRequest: unknown = null;
  #lastCancelledAPIMessageId: string | null = null;
  #lastAPIRequestMessages: unknown = null;
  #lastClassifierRequests: unknown = null;
  #promptId: string | null = null;
  #promptIndex = 0;
  #lastPersonPrompt: unknown = null;
  #lastMainRequestId: string | undefined = void 0;
  #mainChainReleaseCount = 0;
  #lastMainResponse: unknown = void 0;
  #lastMainThreadCacheTtlMs: number | null = null;
  #lastMainThreadCacheRenewal: MainThreadCacheRenewalRecord | null = null;
  #lastMainThreadCacheAsk: MainThreadCacheAskRecord | null = null;
  #lastMainThreadRequestAt: number | null = null;
  #lastLiveMainThreadRequestAt: number | null = null;
  #mainThreadRequestedInProcess = false;
  #lastMainThreadContextTokens: number | null = null;
  #lastApiCompletionTimestamp: number | null = null;
  #pendingPostCompaction = false;

  lastAPIRequest(): unknown {
    return this.#lastAPIRequest;
  }

  replaceLastAPIRequest(request: unknown): void {
    this.#lastAPIRequest = request;
  }

  lastCancelledAPIMessageId(): string | null {
    return this.#lastCancelledAPIMessageId;
  }

  replaceLastCancelledAPIMessageId(id: string | null): void {
    this.#lastCancelledAPIMessageId = id;
  }

  lastAPIRequestMessages(): unknown {
    return this.#lastAPIRequestMessages;
  }

  replaceLastAPIRequestMessages(messages: unknown): void {
    this.#lastAPIRequestMessages = messages;
  }

  lastClassifierRequests(): unknown {
    return this.#lastClassifierRequests;
  }

  replaceLastClassifierRequests(requests: unknown): void {
    this.#lastClassifierRequests = requests;
  }

  promptId(): string | null {
    return this.#promptId;
  }

  replacePromptId(id: string | null): void {
    this.#promptId = id;
  }

  promptIndex(): number {
    return this.#promptIndex;
  }

  replacePromptIndex(index: number): void {
    this.#promptIndex = index;
  }

  incrementPromptIndex(): number {
    return (this.#promptIndex++, this.#promptIndex);
  }

  lastPersonPrompt(): unknown {
    return this.#lastPersonPrompt;
  }

  replaceLastPersonPrompt(prompt: unknown): void {
    this.#lastPersonPrompt = prompt;
  }

  lastMainRequestId(): string | undefined {
    return this.#lastMainRequestId;
  }

  replaceLastMainRequestId(id: string | undefined, response: unknown): void {
    if (((this.#lastMainRequestId = id), (this.#lastMainResponse = response), id === void 0))
      this.#mainChainReleaseCount += 1;
  }

  lastMainResponse(): unknown {
    return this.#lastMainResponse;
  }

  mainChainReleaseCount(): number {
    return this.#mainChainReleaseCount;
  }

  lastMainThreadCacheTtlMs(): number | null {
    return this.#lastMainThreadCacheTtlMs;
  }

  replaceLastMainThreadCacheTtlMs(ttlMs: number | null, model: unknown, keepAskedAt = false): void {
    let requestAt = Date.now();
    ((this.#lastMainThreadCacheTtlMs = ttlMs),
      (this.#lastMainThreadRequestAt = requestAt),
      (this.#lastMainThreadCacheAsk = {
        ttlMs,
        model,
        requestAt,
        askedAt: keepAskedAt ? (this.#lastMainThreadCacheAsk?.askedAt ?? requestAt) : requestAt,
      }),
      (this.#lastLiveMainThreadRequestAt = requestAt),
      (this.#mainThreadRequestedInProcess = true));
  }

  isLastMainThreadAskLive(ttlMs: number, model: unknown): boolean {
    let ask = this.#lastMainThreadCacheAsk;
    return (
      ask !== null &&
      ask.requestAt === this.#lastMainThreadRequestAt &&
      ask.ttlMs === ttlMs &&
      ask.model === model &&
      Date.now() - ask.askedAt < ttlMs
    );
  }

  adjustLastMainThreadCacheTtlMs(ttlMs: number | null): void {
    this.#lastMainThreadCacheTtlMs = ttlMs;
  }

  recordLastMainThreadCacheRenewal(renewedAt: number): void {
    if (this.#lastMainThreadRequestAt !== null)
      this.#lastMainThreadCacheRenewal = {
        requestAt: this.#lastMainThreadRequestAt,
        at: Math.max(renewedAt, this.lastMainThreadCacheRenewedAt() ?? -Infinity),
      };
  }

  lastMainThreadCacheRenewedAt(): number | null {
    let renewal = this.#lastMainThreadCacheRenewal;
    return renewal !== null && renewal.requestAt === this.#lastMainThreadRequestAt ? renewal.at : null;
  }

  lastLiveMainThreadRequestAt(): number | null {
    return this.#lastLiveMainThreadRequestAt;
  }

  lastMainThreadRequestAt(): number | null {
    return this.#lastMainThreadRequestAt;
  }

  mainThreadRequestedInProcess(): boolean {
    return this.#mainThreadRequestedInProcess;
  }

  recordMainThreadTurnStart(): void {
    this.#mainThreadRequestedInProcess = true;
  }

  replaceLastMainThreadRequest(requestAt: number | null, ttlMs: number | null): void {
    ((this.#lastMainThreadRequestAt = requestAt), (this.#lastMainThreadCacheTtlMs = ttlMs));
  }

  lastMainThreadContextTokens(): number | null {
    return this.#lastMainThreadContextTokens;
  }

  replaceLastMainThreadContextTokens(tokens: number | null): void {
    this.#lastMainThreadContextTokens = tokens;
  }

  stageResumeSeed(seed: ResumeSeed | null): void {
    this.#resumeSeed = seed;
  }

  applyResumeSeed(seed: ResumeSeed): void {
    ((this.#resumeSeed = null),
      (this.#lastMainThreadCacheTtlMs = seed.ttlMs),
      (this.#lastMainThreadRequestAt = seed.requestAt),
      (this.#lastMainThreadCacheAsk = resumeAskOf(seed)),
      (this.#lastMainThreadContextTokens = seed.contextTokens));
  }

  // 原始类体中 #g 在方法之间声明（字段初始化顺序位于其余字段之后）——位置照录。
  #resumeSeed: ResumeSeed | null = null;

  clearLastMainThreadRequest(sessionId: string | undefined): void {
    let seed = sessionId !== void 0 && this.#resumeSeed?.sessionId === sessionId ? this.#resumeSeed : null;
    ((this.#resumeSeed = null),
      (this.#lastMainThreadCacheTtlMs = seed?.ttlMs ?? null),
      (this.#lastMainThreadRequestAt = seed?.requestAt ?? null),
      (this.#lastMainThreadCacheAsk = resumeAskOf(seed)),
      (this.#lastMainThreadContextTokens = seed?.contextTokens ?? null),
      (this.#lastLiveMainThreadRequestAt = null),
      (this.#mainThreadRequestedInProcess = false));
  }

  lastApiCompletionTimestamp(): number | null {
    return this.#lastApiCompletionTimestamp;
  }

  replaceLastApiCompletionTimestamp(timestamp: number | null): void {
    this.#lastApiCompletionTimestamp = timestamp;
  }

  pendingPostCompaction(): boolean {
    return this.#pendingPostCompaction;
  }

  replacePendingPostCompaction(pending: boolean): void {
    this.#pendingPostCompaction = pending;
  }

  reset(): void {
    ((this.#lastAPIRequest = null),
      (this.#lastCancelledAPIMessageId = null),
      (this.#lastAPIRequestMessages = null),
      (this.#lastClassifierRequests = null),
      (this.#promptId = null),
      (this.#promptIndex = 0),
      (this.#lastPersonPrompt = null),
      (this.#lastMainRequestId = void 0),
      (this.#lastMainResponse = void 0),
      (this.#mainChainReleaseCount += 1),
      (this.#lastMainThreadCacheTtlMs = null),
      (this.#lastMainThreadRequestAt = null),
      (this.#lastLiveMainThreadRequestAt = null),
      (this.#mainThreadRequestedInProcess = false),
      (this.#lastMainThreadContextTokens = null),
      (this.#resumeSeed = null),
      (this.#lastApiCompletionTimestamp = null),
      (this.#pendingPostCompaction = false));
  }
}

/* ------------------------------------------------------------------ */
/* H1e（@68294-68360）ask 请求队列                                      */
/* ------------------------------------------------------------------ */

export class AskTaskQueue {
  #tasks: unknown[] = [];
  #chainStartedAt: Record<string, number> = Object.create(null);
  #tickInFlightPrompt: unknown = null;
  #tickInFlightPlugin: unknown = void 0;
  #consecutiveKeepalives = 0;
  #ended = false;
  #wakeFires = 0;

  changed = createSignal();
  pendingLoopWakeup = createSignal();

  tasks(): unknown[] {
    return this.#tasks;
  }

  schedule(task: unknown): void {
    this.#tasks.push(task);
  }

  replaceTasks(tasks: unknown[]): void {
    this.#tasks = tasks;
  }

  chainStartedAt(key: string): number | undefined {
    return this.#chainStartedAt[key];
  }

  recordChainStart(key: string, at: number): void {
    this.#chainStartedAt[key] = at;
  }

  forgetChainStart(key: string): void {
    delete this.#chainStartedAt[key];
  }

  tickInFlightPrompt(): unknown {
    return this.#tickInFlightPrompt;
  }

  tickInFlightPlugin(): unknown {
    return this.#tickInFlightPlugin;
  }

  replaceTickInFlightPrompt(prompt: unknown, plugin: unknown): void {
    ((this.#tickInFlightPrompt = prompt), (this.#tickInFlightPlugin = prompt === null ? void 0 : plugin));
  }

  consecutiveKeepalives(): number {
    return this.#consecutiveKeepalives;
  }

  replaceConsecutiveKeepalives(count: number): void {
    this.#consecutiveKeepalives = count;
  }

  ended(): boolean {
    return this.#ended;
  }

  replaceEnded(ended: boolean): void {
    this.#ended = ended;
  }

  wakeFires(): number {
    return this.#wakeFires;
  }

  recordWakeFire(): void {
    this.#wakeFires++;
  }

  resetWakeFires(): void {
    this.#wakeFires = 0;
  }

  reset(): void {
    ((this.#tasks = []),
      (this.#chainStartedAt = Object.create(null)),
      (this.#tickInFlightPrompt = null),
      (this.#tickInFlightPlugin = void 0),
      (this.#consecutiveKeepalives = 0),
      (this.#ended = false),
      (this.#wakeFires = 0));
  }
}

/* ------------------------------------------------------------------ */
/* j1e（@68362-68624）会话布尔开关快照（32 槽位 / 20 布尔闩）            */
/* ------------------------------------------------------------------ */

export class SessionBooleanSwitches {
  #onboardingShown = false;
  #lspRecommendationShown = false;
  #sessionTrustAccepted = false;
  #homeTrustDialogAccepted = false;
  #hasExitedPlanMode = false;
  #needsPlanModeExitAttachment = false;
  #needsAutoModeExitAttachment = false;
  #memoryToggledOff = false;
  #autoMemoryOffThisSession = false;
  #memoryPausedByCommand = false;
  #restoredAutoMemoryOff = false;
  #accountMemorySessionMode: unknown = void 0;
  #accountMemorySessionModeRestored = false;
  #accountMemoryLaunchMode: unknown = void 0;
  #restoredMemoryPause = false;
  #backgroundAutoModeSetupInFlight = false;
  #deferredToolStubGateLatch: unknown = null;
  #verifySkillRolloutGateLatch: unknown = null;
  #commitSkillRolloutGateLatch: unknown = null;
  #teardownUnwindRequested = false;
  #memoryToolsShapeLatch: unknown = null;
  #proposeGoalAvailabilityLogged = false;
  #accountSkillsSyncEnabled = false;
  #skillsSyncVetoed = false;
  #accountPluginsSyncEnabled = false;
  #pluginsSyncVetoed = false;
  #pendingContextCompacted: unknown = void 0;
  #responseBeforeCompaction: unknown = void 0;
  #activeRoutine: unknown = void 0;
  #inheritedTeamName: unknown = void 0;
  #teleportedSessionInfo: unknown = null;
  #cachedClaudeMdContent: unknown = null;

  onboardingShownThisSession(): boolean {
    return this.#onboardingShown;
  }

  replaceOnboardingShownThisSession(shown: boolean): void {
    this.#onboardingShown = shown;
  }

  lspRecommendationShownThisSession(): boolean {
    return this.#lspRecommendationShown;
  }

  replaceLspRecommendationShownThisSession(shown: boolean): void {
    this.#lspRecommendationShown = shown;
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

  replaceMemoryToggledOff(toggled: boolean): void {
    this.#memoryToggledOff = toggled;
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

  replaceAccountMemorySessionMode(mode: unknown, restored = false): void {
    ((this.#accountMemorySessionMode = mode),
      (this.#accountMemorySessionModeRestored = restored && mode !== void 0));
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

  inheritedTeamName(): unknown {
    return this.#inheritedTeamName;
  }

  replaceInheritedTeamName(name: unknown): void {
    this.#inheritedTeamName = name;
  }

  teleportedSessionInfo(): unknown {
    return this.#teleportedSessionInfo;
  }

  replaceTeleportedSessionInfo(info: unknown): void {
    this.#teleportedSessionInfo = info;
  }

  markFirstTeleportMessageLogged(): void {
    if (this.#teleportedSessionInfo) (this.#teleportedSessionInfo as { hasLoggedFirstMessage: boolean }).hasLoggedFirstMessage = true;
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

  armPendingContextCompacted(compacted: unknown, responseBefore: unknown): void {
    ((this.#pendingContextCompacted = compacted), (this.#responseBeforeCompaction = responseBefore));
  }

  consumePendingContextCompacted(): unknown {
    let pending = this.#pendingContextCompacted;
    return ((this.#pendingContextCompacted = void 0), pending);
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
      (this.#onboardingShown = false),
      (this.#lspRecommendationShown = false),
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
/* LIe（@68626-68637）消息到达排序初始状态工厂                           */
/* ------------------------------------------------------------------ */

/** 到达队列状态（形状由 LIe 工厂逐字自证）。 */
export interface ArrivalQueueState {
  messagesArriving: number;
  lastInLine: Promise<void>;
  gaveUpOn: unknown;
  besideLine: number;
  lastBesideLine: Promise<void>;
  gaveUpOnBeside: unknown;
  pathsArrivingBeside: Map<unknown, unknown>;
  toolCallsWaiting: number;
  pathsArriving: Map<unknown, unknown>;
}

export function createArrivalQueueState(): ArrivalQueueState {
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

/* ------------------------------------------------------------------ */
/* z1e（@68639-68802）消息到达排序 + 会话期去重集合                      */
/* ------------------------------------------------------------------ */

/** 附件预取条目（形状由 reset() 的 clearTimeout(e.expiry)/e.abort.abort() 自证）。 */
export type InboundAttachmentDownload = {
  expiry: ReturnType<typeof setTimeout>;
  abort: AbortController;
} & Record<string, unknown>;

/** worker check-in（形状由 reset() 的 clearInterval(this.#A?.timer) 自证）。 */
export type WorkerCheckin = { timer: ReturnType<typeof setInterval> } & Record<string, unknown>;

export class MessageArrivalRegistry {
  #planSlugCache = new Map<string, unknown>();
  #pendingBranchLinks = new Map<string, unknown>();
  #vimSharedState: unknown = null;
  #agentColorMap = new Map<string, unknown>();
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
  #humanAttachmentDigests = new Map<string, unknown>();
  #inboundAttachmentFiles = new Map<string, unknown>();
  #filesPlacedByName = new Map<string, unknown>();
  #filesPlacedByNameRead: unknown;
  #inboundAttachmentDownloads: { byFileUuid: Map<string, InboundAttachmentDownload>; recentPrefetchStarts: unknown[] } = {
    byFileUuid: new Map(),
    recentPrefetchStarts: [],
  };
  #arrivingInboundFiles: ArrivalQueueState = createArrivalQueueState();
  #chromeAvailabilityStagesLogged = new Set<string>();
  #chromeAvailabilityAnchorMs: number | undefined = void 0;
  #pendingGoalIdleCheckin: ReturnType<typeof setTimeout> | undefined = void 0;
  #pendingGoalReprompt: ReturnType<typeof setTimeout> | undefined = void 0;
  #goalInterruptionStreak: unknown = void 0;
  #workerCheckin: WorkerCheckin | undefined = void 0;

  planSlugCache(): Map<string, unknown> {
    return this.#planSlugCache;
  }

  forgetPlanSlug(slug: string): void {
    this.#planSlugCache.delete(slug);
  }

  pendingBranchLinks(): Map<string, unknown> {
    return this.#pendingBranchLinks;
  }

  replacePendingBranchLinks(): void {
    this.#pendingBranchLinks = new Map();
  }

  vimSharedState(): unknown {
    return this.#vimSharedState;
  }

  replaceVimSharedState(state: unknown): void {
    this.#vimSharedState = state;
  }

  agentColorMap(): Map<string, unknown> {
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

  humanAttachmentDigests(): Map<string, unknown> {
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

  setFilesPlacedByNameRead(read: unknown): void {
    this.#filesPlacedByNameRead = read;
  }

  inboundAttachmentDownloads(): { byFileUuid: Map<string, InboundAttachmentDownload>; recentPrefetchStarts: unknown[] } {
    return this.#inboundAttachmentDownloads;
  }

  arrivingInboundFiles(): ArrivalQueueState {
    return this.#arrivingInboundFiles;
  }

  chromeAvailabilityStagesLogged(): Set<string> {
    return this.#chromeAvailabilityStagesLogged;
  }

  /** 参数 e 仅用于判定是否落锚（记录 anchor 时间戳）；集合本身被替换为新的空集。 */
  replaceChromeAvailabilityStagesLogged(anchor: unknown): void {
    if (((this.#chromeAvailabilityStagesLogged = new Set()), anchor)) this.#chromeAvailabilityAnchorMs = Date.now();
  }

  chromeAvailabilityAnchorMs(): number | undefined {
    return this.#chromeAvailabilityAnchorMs;
  }

  pendingGoalIdleCheckin(): ReturnType<typeof setTimeout> | undefined {
    return this.#pendingGoalIdleCheckin;
  }

  replacePendingGoalIdleCheckin(timer: ReturnType<typeof setTimeout> | undefined): void {
    this.#pendingGoalIdleCheckin = timer;
  }

  pendingGoalReprompt(): ReturnType<typeof setTimeout> | undefined {
    return this.#pendingGoalReprompt;
  }

  replacePendingGoalReprompt(timer: ReturnType<typeof setTimeout> | undefined): void {
    this.#pendingGoalReprompt = timer;
  }

  goalInterruptionStreak(): unknown {
    return this.#goalInterruptionStreak;
  }

  replaceGoalInterruptionStreak(streak: unknown): void {
    this.#goalInterruptionStreak = streak;
  }

  workerCheckin(): WorkerCheckin | undefined {
    return this.#workerCheckin;
  }

  replaceWorkerCheckin(checkin: WorkerCheckin | undefined): void {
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
    for (let download of this.#inboundAttachmentDownloads.byFileUuid.values())
      (clearTimeout(download.expiry), download.abort.abort());
    ((this.#inboundAttachmentDownloads = { byFileUuid: new Map(), recentPrefetchStarts: [] }),
      (this.#arrivingInboundFiles = createArrivalQueueState()),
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
