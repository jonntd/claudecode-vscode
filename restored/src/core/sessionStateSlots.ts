/**
 * sessionStateSlots —— 会话状态槽位类族 A（x2/A2/T2/k2/R2/O2/P2/I2）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [1887-1907]  使用量/积分模式同意槽位   x2 → UsageCreditsOnlyModelConsentSlots
 *   - [1908-1930]  hook 注册表槽位           A2 → HookRegistry
 *   - [1931-1951]  已调用技能槽位            T2 → InvokedSkills
 *   - [1952-2027]  MCP 会话接线槽位          k2 → McpSessionWiring
 *   - [2028-2137]  主循环模型选择槽位        R2 → ModelSelection
 *   - [2138-2163]  prompt 装配分区槽位       O2 → PromptAssembly
 *   - [2164-2336]  请求日志槽位              P2 → RequestJournal（含 Ooe → resumeAskOf）
 *   - [2337-2341]  恢复 ask 重建帮手         Ooe → resumeAskOf
 *   - [2342-2408]  会话定时任务槽位          I2 → SessionCron
 *
 * 同区间跳过/归他批次的部分：
 *   - [1881-1886]  w2（全零 token 快照）+ Roe 模块 init —— 已由 src/core/costTracker.ts 还原，本文件不重复。
 *   - [2410-2412]  Poe 模块 init —— 仅 `Xa()` 装配调用（Xa = perHostContext.ts 的 lt/wh 原语模块），
 *                  纯依赖排序语句，无独立可观察状态，此处以模块加载语义等价，不再还原。
 *   - 槽位类的会话装配点在 fw 模块 Voe（buildSessionContext，3496-3605；本文件类挂载于
 *     usageCreditsOnlyModelConsentSlots@3537 / hookRegistry@3538 / invokedSkills@3540 /
 *     mcpSessionWiring@3541 / modelSelection@3542 / promptAssembly@3543 / requestJournal@3548 /
 *     sessionCron@3549）：fork 会话复用 root 槽位，其余 new 实例化 —— 见 sessionContext.ts 的
 *     SessionSlotFactories（TODO(接线) 注入本文件类）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   x2   → UsageCreditsOnlyModelConsentSlots
 *   A2   → HookRegistry
 *   T2   → InvokedSkills
 *   k2   → McpSessionWiring（注意与 apiCapabilityLatches.ts 的 iH=McpProcessWiring 是不同类）
 *   R2   → ModelSelection
 *   O2   → PromptAssembly
 *   P2   → RequestJournal
 *   Ooe  → resumeAskOf
 *   I2   → SessionCron
 *
 * 类型说明：原 bundle 为压缩产物，槽位载荷类型已被擦除；凡类内部无法自证形状的载荷一律
 * 以 `unknown` 透传（契约由消费方窄化）。可自证的形状（键为字符串插值/计数器/布尔闩）按
 * 观察结果窄化。原文 `-1 / 0` 一律等价记作 `-Infinity`。
 */

import { createSignal } from "./noWorkingDirError";

/* ------------------------------------------------------------------ */
/* x2（@1887-1907）使用量/积分模式同意槽位                              */
/* ------------------------------------------------------------------ */

/** 会话 id（跨批次类型，按原样透传）。 */
export type SessionRef = string;

/**
 * `x2`（@1887-1907）：usage-credits-only 模型的会话级同意槽位。
 * 两个独立记忆：按会话记住"已回退同意"的会话集合，以及每个会话最近一次同意的 key。
 */
export class UsageCreditsOnlyModelConsentSlots {
  #fallbackSessions = new Set<SessionRef>();
  #consentKeys = new Map<SessionRef, string>();

  /** 该会话此前是否已走会话级同意回退。 */
  consentSessionFallback(session: SessionRef): boolean {
    return this.#fallbackSessions.has(session);
  }

  /** 记录/清除该会话的会话级同意回退。 */
  replaceConsentSessionFallback(session: SessionRef, value: boolean): void {
    if (value) this.#fallbackSessions.add(session);
    else this.#fallbackSessions.delete(session);
  }

  /** 该会话最近一次记录的同意 key；未记录时为 null。 */
  sessionConsentKey(session: SessionRef): string | null {
    return this.#consentKeys.get(session) ?? null;
  }

  /** 记录/清除该会话的同意 key（null 即清除）。 */
  replaceSessionConsentKey(session: SessionRef, key: string | null): void {
    if (key === null) this.#consentKeys.delete(session);
    else this.#consentKeys.set(session, key);
  }

  reset(): void {
    (this.#fallbackSessions.clear(), this.#consentKeys.clear());
  }
}

/* ------------------------------------------------------------------ */
/* A2（@1908-1930）hook 注册表槽位                                     */
/* ------------------------------------------------------------------ */

/** `A2.#e` 初始袋：注册表惰性装载容器（首个消费者用 `holder()` 拿引用并填 registeredHooks）。 */
export interface HookRegistryHolderBag {
  registeredHooks: unknown;
}

/**
 * `A2`（@1908-1930）：主线程 hook 注册表槽位。
 * holder 袋按引用共享（惰性装载），agent 类型与 hooks 由装配层替换。
 */
export class HookRegistry {
  #bag: HookRegistryHolderBag = { registeredHooks: null };
  #mainThreadAgentType: unknown = void 0;
  #mainThreadAgentHooks: unknown = void 0;

  /** 惰性装载容器（调用方持有引用并写入 registeredHooks）。 */
  holder(): HookRegistryHolderBag {
    return this.#bag;
  }

  mainThreadAgentType(): unknown {
    return this.#mainThreadAgentType;
  }

  replaceMainThreadAgentType(agentType: unknown): void {
    this.#mainThreadAgentType = agentType;
  }

  mainThreadAgentHooks(): unknown {
    return this.#mainThreadAgentHooks;
  }

  replaceMainThreadAgentHooks(hooks: unknown): void {
    this.#mainThreadAgentHooks = hooks;
  }

  reset(): void {
    ((this.#bag = { registeredHooks: null }), (this.#mainThreadAgentType = void 0), (this.#mainThreadAgentHooks = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* T2（@1931-1951）已调用技能槽位                                      */
/* ------------------------------------------------------------------ */

/** 技能调用名（跨批次类型，按原样透传）。 */
export type SkillName = string;

/**
 * `T2`（@1931-1951）：本会话已调用技能的记录表（lookup/record/forget）。
 */
export class InvokedSkills {
  #skills = new Map<SkillName, unknown>();

  skills(): Map<SkillName, unknown> {
    return this.#skills;
  }

  lookup(skill: SkillName): unknown {
    return this.#skills.get(skill);
  }

  record(skill: SkillName, record: unknown): void {
    this.#skills.set(skill, record);
  }

  forget(skill: SkillName): void {
    this.#skills.delete(skill);
  }

  forgetAll(): void {
    this.#skills.clear();
  }

  reset(): void {
    this.#skills = new Map();
  }
}

/* ------------------------------------------------------------------ */
/* k2（@1952-2027）MCP 会话接线槽位                                    */
/* ------------------------------------------------------------------ */

/** MCP 客户端集合访问器（跨批次类型，载荷按原样透传）。 */
export type McpClientsAccessor = () => unknown;

/** 工具集替换器：按 server 名换入/换出工具，返回是否成功。 */
export type McpToolsSwapper = (serverName: unknown, tools: unknown, options: unknown) => boolean;

/** 访问器独占释放句柄（重复 acquire 时原持有者不受影响）。 */
export type AccessorDisposer = () => void;

/** 已批准 MCP server（按 workspace 键批准的 server 名）。 */
export interface ApprovedMcpServer {
  name: string;
  workspaceKey: string;
}

/**
 * `k2`（@1952-2027）：MCP 会话接线槽位。
 * 批准记录持久累积；clients/toolsSwapper/connections 为一次性独占接线
 * （acquire 已被占用时返回空释放句柄，不覆盖原持有者）。
 */
export class McpSessionWiring {
  #approved: ApprovedMcpServer[] = [];
  #clientsAccessor: McpClientsAccessor | undefined;
  #tenantClientsAccessor: McpClientsAccessor | undefined;
  #connectedClientWiring: unknown = void 0;
  #toolsSwapper: McpToolsSwapper | undefined;
  #connections: unknown = void 0;

  approvedServers(): ApprovedMcpServer[] {
    return this.#approved;
  }

  /** 批准 workspace 下的若干 server 名（重复的 name+workspaceKey 不重复追加）。 */
  approveServers(workspaceKey: string, serverNames: string[]): void {
    for (const name of serverNames)
      if (!this.#approved.some((server) => server.name === name && server.workspaceKey === workspaceKey))
        this.#approved.push({ name, workspaceKey });
  }

  /** 注册 clients 访问器（覆盖现有注册；不独占）。 */
  registerClientsAccessor(accessor: McpClientsAccessor): void {
    this.#clientsAccessor = accessor;
  }

  /** 独占 acquire clients 访问器；已被占用时返回空释放句柄且不覆盖。 */
  acquireClientsAccessor(accessor: McpClientsAccessor): AccessorDisposer {
    if (this.#clientsAccessor) return () => {};
    this.#clientsAccessor = accessor;
    return () => {
      if (this.#clientsAccessor === accessor) this.#clientsAccessor = void 0;
    };
  }

  clientsFromAccessor(): unknown {
    return this.#clientsAccessor?.();
  }

  /** 注册租户级（兜底）clients 访问器。 */
  registerTenantClients(accessor: McpClientsAccessor): void {
    this.#tenantClientsAccessor = accessor;
  }

  /** 优先会话级注册，其次租户级兜底。 */
  clientsFromAccessorOrTenant(): unknown {
    return (this.#clientsAccessor ?? this.#tenantClientsAccessor)?.();
  }

  registerConnectedClientWiring(wiring: unknown): void {
    this.#connectedClientWiring = wiring;
  }

  connectedClientWiring(): unknown {
    return this.#connectedClientWiring;
  }

  registerToolsSwapper(swapper: McpToolsSwapper): void {
    this.#toolsSwapper = swapper;
  }

  /** 独占 acquire 工具集替换器；已被占用时返回空释放句柄且不覆盖。 */
  acquireToolsSwapper(swapper: McpToolsSwapper): AccessorDisposer {
    if (this.#toolsSwapper) return () => {};
    this.#toolsSwapper = swapper;
    return () => {
      if (this.#toolsSwapper === swapper) this.#toolsSwapper = void 0;
    };
  }

  /** 委托 toolsSwapper 换工具；未接线时返回 false。 */
  swapServerTools(serverName: unknown, tools: unknown, options: unknown): boolean {
    if (!this.#toolsSwapper) return false;
    return this.#toolsSwapper(serverName, tools, options);
  }

  registerConnections(connections: unknown): void {
    this.#connections = connections;
  }

  /** 独占 acquire connections；已被占用时返回空释放句柄且不覆盖。 */
  acquireConnections(connections: unknown): AccessorDisposer {
    if (this.#connections) return () => {};
    this.#connections = connections;
    return () => {
      if (this.#connections === connections) this.#connections = void 0;
    };
  }

  connections(): unknown {
    return this.#connections;
  }

  /** reset 只清批准记录与 clients 访问器（忠实保留：tenant/wiring/swapper/connections 不清）。 */
  reset(): void {
    ((this.#approved = []), (this.#clientsAccessor = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* R2（@2028-2137）主循环模型选择槽位                                  */
/* ------------------------------------------------------------------ */

/** 拒绝回退模型闩（carriedEffort 由类内自证；其余字段跨批次透传）。 */
export interface RefusalFallbackModelLatch {
  carriedEffort?: unknown;
  [key: string]: unknown;
}

/** 拒绝回退链尾的终止原因（replaceRefusalFallbackModelLatch 的默认值）。 */
export type CarriedEffortEndReason = string;

/**
 * `R2`（@2028-2137）：主循环模型选择槽位。
 * 覆盖模型/初始模型/org 默认/env 默认 + 拒绝回退（occurred/header/silentLane/model latch）。
 */
export class ModelSelection {
  #mainLoopModelOverride: string | undefined = void 0;
  #mainLoopEffortState: unknown = void 0;
  #initialMainLoopModel: string | undefined = void 0;
  #initialModelSettingLayer: unknown = void 0;
  #resolvedOrgDefault: string | undefined = void 0;
  #initialEnvDefaultModel: string | undefined = void 0;
  #refusalFallbackOccurred = false;
  #refusalFallbackHeaderArmed = false;
  #refusalFallbackLatchOriginRequestId: string | undefined = void 0;
  #silentLaneServerArmed = false;
  #refusalFallbackModelLatch: RefusalFallbackModelLatch | undefined = void 0;
  #carriedEffortEnd: CarriedEffortEndReason | undefined = void 0;
  #availabilityFallbackChain: unknown = void 0;

  mainLoopModelOverride(): string | undefined {
    return this.#mainLoopModelOverride;
  }

  overrideMainLoopModel(model: string | undefined): void {
    this.#mainLoopModelOverride = model;
  }

  mainLoopEffortState(): unknown {
    return this.#mainLoopEffortState;
  }

  replaceMainLoopEffortState(state: unknown): void {
    this.#mainLoopEffortState = state;
  }

  initialMainLoopModel(): string | undefined {
    return this.#initialMainLoopModel;
  }

  replaceInitialMainLoopModel(model: string | undefined): void {
    this.#initialMainLoopModel = model;
  }

  initialModelSettingLayer(): unknown {
    return this.#initialModelSettingLayer;
  }

  replaceInitialModelSettingLayer(layer: unknown): void {
    this.#initialModelSettingLayer = layer;
  }

  resolvedOrgDefault(): string | undefined {
    return this.#resolvedOrgDefault;
  }

  replaceResolvedOrgDefault(model: string | undefined): void {
    this.#resolvedOrgDefault = model;
  }

  initialEnvDefaultModel(): string | undefined {
    return this.#initialEnvDefaultModel;
  }

  replaceInitialEnvDefaultModel(model: string | undefined): void {
    this.#initialEnvDefaultModel = model;
  }

  refusalFallbackOccurred(): boolean {
    return this.#refusalFallbackOccurred;
  }

  /** 闩上拒绝回退并记录首个来源请求 id（??= 语义：已有来源时不覆盖）。 */
  markRefusalFallbackOccurred(originRequestId: string): void {
    ((this.#refusalFallbackOccurred = true), (this.#refusalFallbackLatchOriginRequestId ??= originRequestId));
  }

  refusalFallbackHeaderArmed(): boolean {
    return this.#refusalFallbackHeaderArmed;
  }

  /** 武装回退响应头并记录首个来源请求 id。 */
  armRefusalFallbackHeader(originRequestId: string): void {
    ((this.#refusalFallbackHeaderArmed = true), (this.#refusalFallbackLatchOriginRequestId ??= originRequestId));
  }

  refusalFallbackLatchOriginRequestId(): string | undefined {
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

  refusalFallbackModelLatch(): RefusalFallbackModelLatch | undefined {
    return this.#refusalFallbackModelLatch;
  }

  /**
   * 替换模型闩；旧闩携带 effort 而新闩不携带时，把 end 原因记为 carriedEffortEnd
   * （默认 "superseded"；unlatchRefusalFallbackModel 可传自定义原因）。
   */
  replaceRefusalFallbackModelLatch(
    latch: RefusalFallbackModelLatch | undefined,
    end: CarriedEffortEndReason = "superseded",
  ): void {
    if (this.#refusalFallbackModelLatch?.carriedEffort !== void 0 && latch?.carriedEffort === void 0)
      this.#carriedEffortEnd = end;
    this.#refusalFallbackModelLatch = latch;
  }

  unlatchRefusalFallbackModel(end: CarriedEffortEndReason): void {
    this.replaceRefusalFallbackModelLatch(void 0, end);
  }

  /** 取走并清除 carriedEffortEnd 原因。 */
  takeCarriedEffortEnd(): CarriedEffortEndReason | undefined {
    const end = this.#carriedEffortEnd;
    return ((this.#carriedEffortEnd = void 0), end);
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
      (this.#carriedEffortEnd = void 0),
      (this.#availabilityFallbackChain = void 0));
  }
}

/* ------------------------------------------------------------------ */
/* O2（@2138-2163）prompt 装配分区槽位                                 */
/* ------------------------------------------------------------------ */

/**
 * `O2`（@2138-2163）：prompt 装配的分区缓存 + 失效纪元。
 * recordSection 记录各装配分区；noteInvalidation 递增纪元并记原因（默认 "other"）。
 */
export class PromptAssembly {
  #sections = new Map<unknown, unknown>();
  #epoch = 0;
  #lastInvalidationReason: string | undefined = void 0;

  sections(): Map<unknown, unknown> {
    return this.#sections;
  }

  recordSection(section: unknown, value: unknown): void {
    this.#sections.set(section, value);
  }

  forgetAllSections(): void {
    this.#sections.clear();
  }

  noteInvalidation(reason = "other"): void {
    ((this.#epoch += 1), (this.#lastInvalidationReason = reason));
  }

  epoch(): number {
    return this.#epoch;
  }

  lastInvalidationReason(): string | undefined {
    return this.#lastInvalidationReason;
  }

  /** reset 只清 sections，纪元/原因保留（忠实保留）。 */
  reset(): void {
    this.#sections = new Map();
  }
}

/* ------------------------------------------------------------------ */
/* P2（@2164-2336）请求日志槽位                                        */
/* ------------------------------------------------------------------ */

/** 主线程缓存 ask-live 记录（replaceLastMainThreadCacheTtlMs 写入）。 */
export interface MainThreadCacheAskRecord {
  ttlMs: number;
  model: unknown;
  requestAt: number;
  askedAt: number;
}

/** 主线程缓存续期记录。 */
export interface MainThreadCacheRenewalRecord {
  requestAt: number;
  at: number;
}

/** 主线程缓存 ask 载荷（重建 ask-live 记录时携带 ttlMs/model）。 */
export type MainThreadCacheAskPayload = { ttlMs: number; model: unknown } & Record<string, unknown>;

/** 恢复种子（stageResumeSeed 写入；ask 为可重建的 ask 载荷）。 */
export interface ResumeSeed {
  sessionId?: string;
  ttlMs: number;
  requestAt: number | null;
  ask?: MainThreadCacheAskPayload;
  contextTokens?: number | null;
  // [还原省略] 其余恢复种子字段按原样透传。
  [key: string]: unknown;
}

/** applyResumeSeed 直填字段所需的种子形状（contextTokens 直接赋给 number|null 槽）。 */
type SeedWithNullableContext = ResumeSeed & { contextTokens: number | null };

/**
 * `Ooe` → resumeAskOf（@2337-2341）：从恢复种子重建 ask-live 记录。
 * 种子带 ask、requestAt 非空且未过期（<= now）时返回 { ...ask, requestAt, askedAt }，否则 null。
 */
function resumeAskOf(seed: ResumeSeed | null | undefined): MainThreadCacheAskRecord | null {
  return seed?.ask !== void 0 && seed.requestAt !== null && seed.requestAt <= Date.now()
    ? { ...seed.ask, requestAt: seed.requestAt, askedAt: seed.requestAt }
    : null;
}

/**
 * `P2`（@2164-2336）：请求日志槽位。
 * 记录最近一次 API 请求族（请求/取消/消息/分类器）、prompt 计数、主线程缓存 TTL 问答
 * （ask-live 判定 + 续期时间）、恢复种子与压缩前挂起状态。
 */
export class RequestJournal {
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
  #resumeSeed: ResumeSeed | null = null;
  #lastApiCompletionTimestamp: number | null | undefined = void 0;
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

  replaceLastCancelledAPIMessageId(messageId: string | null): void {
    this.#lastCancelledAPIMessageId = messageId;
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

  replacePromptId(promptId: string | null): void {
    this.#promptId = promptId;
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

  /** 记录最近一次主请求 id/响应；id 为 undefined（清空）时递增链释放计数。 */
  replaceLastMainRequestId(requestId: string | undefined, response: unknown): void {
    if (((this.#lastMainRequestId = requestId), (this.#lastMainResponse = response), requestId === void 0))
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

  /**
   * 记录主线程缓存 TTL 问答：同时落请求时刻、ask-live 记录与"最近活请求时刻"，
   * 并闩上 mainThreadRequestedInProcess。askedAt 在追问（asked=true）时沿用上次值。
   */
  replaceLastMainThreadCacheTtlMs(ttlMs: number, model: unknown, asked = false): void {
    ((this.#lastMainThreadCacheTtlMs = ttlMs),
      (this.#lastMainThreadRequestAt = Date.now()),
      (this.#lastMainThreadCacheAsk = {
        ttlMs,
        model,
        requestAt: this.#lastMainThreadRequestAt,
        askedAt: asked ? (this.#lastMainThreadCacheAsk?.askedAt ?? this.#lastMainThreadRequestAt) : this.#lastMainThreadRequestAt,
      }),
      (this.#lastLiveMainThreadRequestAt = this.#lastMainThreadRequestAt),
      (this.#mainThreadRequestedInProcess = true));
  }

  /** ask-live 判定：同一请求、同一 TTL/model 且未超过 TTL。 */
  isLastMainThreadAskLive(ttlMs: number, model: unknown): boolean {
    const ask = this.#lastMainThreadCacheAsk;
    return (
      ask !== null &&
      ask.requestAt === this.#lastMainThreadRequestAt &&
      ask.ttlMs === ttlMs &&
      ask.model === model &&
      Date.now() - ask.askedAt < ttlMs
    );
  }

  adjustLastMainThreadCacheTtlMs(ttlMs: number): void {
    this.#lastMainThreadCacheTtlMs = ttlMs;
  }

  /** 记录缓存续期时刻（不早于已记录值；仅在存在请求时刻时生效）。 */
  recordLastMainThreadCacheRenewal(at: number): void {
    if (this.#lastMainThreadRequestAt !== null)
      this.#lastMainThreadCacheRenewal = {
        requestAt: this.#lastMainThreadRequestAt,
        at: Math.max(at, this.lastMainThreadCacheRenewedAt() ?? -Infinity),
      };
  }

  lastMainThreadCacheRenewedAt(): number | null {
    const renewal = this.#lastMainThreadCacheRenewal;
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

  stageResumeSeed(seed: ResumeSeed): void {
    this.#resumeSeed = seed;
  }

  applyResumeSeed(seed: SeedWithNullableContext): void {
    ((this.#resumeSeed = null),
      (this.#lastMainThreadCacheTtlMs = seed.ttlMs),
      (this.#lastMainThreadRequestAt = seed.requestAt),
      (this.#lastMainThreadCacheAsk = resumeAskOf(seed)),
      (this.#lastMainThreadContextTokens = seed.contextTokens));
  }

  clearLastMainThreadRequest(sessionId?: string): void {
    // 清空时若有同会话的恢复种子，则以种子值回填（快照恢复语义）。
    const seed = sessionId !== void 0 && this.#resumeSeed?.sessionId === sessionId ? this.#resumeSeed : null;
    ((this.#resumeSeed = null),
      (this.#lastMainThreadCacheTtlMs = seed?.ttlMs ?? null),
      (this.#lastMainThreadRequestAt = seed?.requestAt ?? null),
      (this.#lastMainThreadCacheAsk = resumeAskOf(seed)),
      (this.#lastMainThreadContextTokens = seed?.contextTokens ?? null),
      (this.#lastLiveMainThreadRequestAt = null),
      (this.#mainThreadRequestedInProcess = false));
  }

  lastApiCompletionTimestamp(): number | null | undefined {
    return this.#lastApiCompletionTimestamp;
  }

  replaceLastApiCompletionTimestamp(timestamp: number | null | undefined): void {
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
/* I2（@2342-2408）会话定时任务槽位                                    */
/* ------------------------------------------------------------------ */

/**
 * `I2`（@2342-2408）：会话定时任务（cron）槽位。
 * 任务队列、链启动时刻、tick 在途 prompt/plugin、keepalive 计数、结束闩与唤醒计数；
 * `changed`/`pendingLoopWakeup` 为可订阅信号。
 */
export class SessionCron {
  #tasks: unknown[] = [];
  #chainStartedAt: Record<string, number> = Object.create(null);
  #tickInFlightPrompt: string | null = null;
  #tickInFlightPlugin: string | undefined = void 0;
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

  chainStartedAt(taskId: string): number | undefined {
    return this.#chainStartedAt[taskId];
  }

  recordChainStart(taskId: string, at: number): void {
    this.#chainStartedAt[taskId] = at;
  }

  forgetChainStart(taskId: string): void {
    delete this.#chainStartedAt[taskId];
  }

  tickInFlightPrompt(): string | null {
    return this.#tickInFlightPrompt;
  }

  tickInFlightPlugin(): string | undefined {
    return this.#tickInFlightPlugin;
  }

  /** 记录在途 tick prompt；prompt 为 null 时 plugin 一并清空。 */
  replaceTickInFlightPrompt(prompt: string | null, plugin: string | undefined): void {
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
