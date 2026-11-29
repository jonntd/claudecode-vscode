/**
 * apiCapabilityLatches —— 凭据槽位 + MCP 进程接线 + 每模型 API 能力闩 + 账户 credit 闩 + proactivity。
 *
 * 来源（bundle.pretty.js，只读还原）：
 *   - [4589-4595]  账户相等性比较        oie → accountsEqual
 *   - [4596-4854]  凭据槽位             oH → CredentialSlots（FD/后台快照 OAuth、网关、program use case）
 *   - [4855-4887]  MCP 进程接线         iH → McpProcessWiring
 *   - [4888-5188]  每模型 API 能力闩    sH → ApiCapabilityLatches（prompt-cache-1h 白名单、thinking-type
 *                  覆盖、servedModel 映射、effort/structured-outputs/context-1m 不支持集、被拒 beta、
 *                  autoMode 不可用响应簿、server-classifier 公告闩等）
 *   - [5189-5207]  账户 credit 闩       aH → AccountCreditLatches
 *   - [5208-5240]  proactivity          lH → Proactivity（selector gate + 空闲唤醒订阅；iie → noopUnsubscribe）
 *
 * 原始压缩符号 → 新命名对照：
 *   oie  → accountsEqual
 *   oH   → CredentialSlots（#u descriptorAnnouncements / #l credentialRoads / #f gatewayHostStrictHolds）
 *   iH   → McpProcessWiring（#i ensureConnectedClient 工厂）
 *   sH   → ApiCapabilityLatches（#o refusedBetasByModel / #w autoModeUnavailableResponses）
 *   aH   → AccountCreditLatches
 *   lH   → Proactivity（#i gateChangedSignal、#n hostGateUnsubscribe）
 *   iie  → noopUnsubscribe
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 账户相等性按 accountUuid + emailAddress + organizationUuid 三元组
 *   - programUseCaseChoiceMode 默认 "single"
 *   - stamp 相同账户仅更新 seatTier（不递增 epoch）；换账户/清空时 epoch+1 且清 bearerPlan
 *   - iH.reset() 不清 ensureConnectedClient 工厂；oH.resetForTests() 不清 oauthOrgFromBgSnapshot
 *   - autoModeUnavailableResponse 簿按 runKey 计数/清除；server-classifier / no-server-check 公告均一次性
 */

import { createSignal, type Signal } from "./noWorkingDirError";

/** 已认证账户（stampAuthenticatedAccount 的载荷；seatTier 由宿主透传）。 */
export interface AuthenticatedAccount {
  accountUuid: string;
  emailAddress: string;
  organizationUuid: string;
  seatTier?: unknown;
  // [还原省略] 其余账户字段按原样透传。
  [key: string]: unknown;
}

/**
 * `oie`（@4589-4595）：按 accountUuid + emailAddress + organizationUuid 判等。
 */
export function accountsEqual(a: AuthenticatedAccount, b: AuthenticatedAccount): boolean {
  return (
    a.accountUuid === b.accountUuid &&
    a.emailAddress === b.emailAddress &&
    a.organizationUuid === b.organizationUuid
  );
}

/** 会话入口令牌（sessionIngressToken，跨批次类型，按原样透传）。 */
export type SessionIngressToken = string;

/** program use case 拒绝原因（跨批次类型，按原样透传）。 */
export type ProgramUseCaseRefusal = unknown;

/** 启动策略快照（跨批次类型，按原样透传）。 */
export type StartupPolicySnapshot = unknown;

/** 网关认证载荷（跨批次类型，按原样透传）。 */
export type GatewayAuth = unknown;

/**
 * `oH`（@4596-4854）：凭据槽位袋。
 * FD（文件描述符）注入的 OAuth/API key、后台进程快照、网关令牌、program use case 状态。
 */
export class CredentialSlots {
  // resetForTests 会把初始为 undefined 的 #e/#n/#d 置为 null（忠实保留），故类型含 null。
  #e: SessionIngressToken | null | undefined = undefined; // sessionIngressToken
  #t: string | null = null; // inferenceRequestToken
  #n: string | null | undefined = undefined; // oauthTokenFromFd
  #i = false; // oauthTokenFromBgSnapshot
  #s: unknown = null; // loginStashedInTokenSlot
  #c: string | null = null; // oauthOrgFromBgSnapshot
  #o: string[] | undefined = undefined; // oauthScopesFromFd
  #d: string | null | undefined = undefined; // apiKeyFromFd
  #u = new Set<string>(); // descriptorAnnouncement 消费记录
  #l = new Map<string, unknown>(); // credentialRoads：key → 首次记录的 road
  #r: string | undefined = undefined; // gatewayTokenFromDescriptor
  #p: GatewayAuth | null = null; // gatewayAuth
  #f = new Set<string>(); // gatewayHostStrictHolds
  #a: AuthenticatedAccount | null = null; // authenticatedAccount
  #m = 0; // authenticatedAccountEpoch
  #b: unknown = null; // bearerPlan
  #h: string | null = null; // programUseCaseId
  #g: unknown[] = []; // programUseCaseChoices
  #y: AuthenticatedAccount | null = null; // programUseCase 前次账户（token 更换时暂存）
  #_ = false; // programUseCaseAwaitsAccount
  #E = "single"; // programUseCaseChoiceMode
  #v: ProgramUseCaseRefusal | null = null; // programUseCaseRefusal
  #S = false; // tokenAdoptedSinceStamp
  #T = false; // gatewayServerProcess
  #w: () => boolean = () => false; // gatewayRequiredByHostPolicyReader
  #A: unknown = null; // gatewayRefreshInFlight
  #k: StartupPolicySnapshot | undefined = undefined; // startupPolicySnapshot
  #C: unknown = null; // sdkOAuthTokenRefreshCallback
  #R: unknown = null; // hostAuthTokenRefreshCallback

  sessionIngressToken(): SessionIngressToken | null | undefined {
    return this.#e;
  }

  replaceSessionIngressToken(value: SessionIngressToken | null | undefined): void {
    this.#e = value;
  }

  inferenceRequestToken(): string | null {
    return this.#t;
  }

  replaceInferenceRequestToken(value: string | null): void {
    this.#t = value;
  }

  oauthTokenFromFd(): string | null | undefined {
    return this.#n;
  }

  replaceOauthTokenFromFd(value: string | null | undefined): void {
    this.#n = value;
  }

  oauthTokenFromBgSnapshot(): boolean {
    return this.#i;
  }

  replaceOauthTokenFromBgSnapshot(value: boolean): void {
    this.#i = value;
  }

  loginStashedInTokenSlot(): unknown {
    return this.#s;
  }

  replaceLoginStashedInTokenSlot(value: unknown): void {
    this.#s = value;
  }

  oauthOrgFromBgSnapshot(): string | null {
    return this.#c;
  }

  replaceOauthOrgFromBgSnapshot(value: string | null): void {
    this.#c = value;
  }

  oauthScopesFromFd(): string[] | undefined {
    return this.#o;
  }

  replaceOauthScopesFromFd(value: string[] | undefined): void {
    this.#o = value;
  }

  apiKeyFromFd(): string | null | undefined {
    return this.#d;
  }

  replaceApiKeyFromFd(value: string | null | undefined): void {
    this.#d = value;
  }

  descriptorAnnouncementConsumed(key: string): boolean {
    return this.#u.has(key);
  }

  markDescriptorAnnouncementConsumed(key: string): void {
    this.#u.add(key);
  }

  /** key 未记录且 condition 非 null 时记录首个 road（先到先得）。 */
  credentialRoad(key: string): unknown {
    return this.#l.get(key);
  }

  noteCredentialRoad(key: string, road: unknown, condition: unknown): void {
    if (condition !== null && !this.#l.has(key)) this.#l.set(key, road);
  }

  gatewayTokenFromDescriptor(): string | undefined {
    return this.#r;
  }

  replaceGatewayTokenFromDescriptor(value: string | undefined): void {
    this.#r = value;
  }

  /** 仅复位 FD 注入类槽位（不含 oauthOrgFromBgSnapshot —— 忠实保留原行为）。 */
  resetFdCredentialState(): void {
    this.#e = undefined;
    this.#n = undefined;
    this.#i = false;
    this.#s = null;
    this.#c = null;
    this.#o = undefined;
    this.#d = undefined;
  }

  gatewayAuth(): GatewayAuth | null {
    return this.#p;
  }

  replaceGatewayAuth(value: GatewayAuth | null): void {
    this.#p = value;
  }

  isGatewayHostHeldStrict(host: string): boolean {
    return this.#f.has(host);
  }

  holdGatewayHostStrict(host: string): void {
    this.#f.add(host);
  }

  releaseGatewayHost(host: string): void {
    this.#f.delete(host);
  }

  gatewayServerProcess(): boolean {
    return this.#T;
  }

  replaceGatewayServerProcess(value: boolean): void {
    this.#T = value;
  }

  /** 读取宿主策略判定器（判定器可被 replaceGatewayRequiredByHostPolicyReader 替换）。 */
  gatewayRequiredByHostPolicy(): boolean {
    return this.#w();
  }

  replaceGatewayRequiredByHostPolicyReader(reader: () => boolean): void {
    this.#w = reader;
  }

  authenticatedAccount(): AuthenticatedAccount | null {
    return this.#a;
  }

  authenticatedAccountEpoch(): number {
    return this.#m;
  }

  /**
   * 盖章账户：
   * - 与现有账户同一账户时仅同步 seatTier（原地更新，不递增 epoch、不清 bearerPlan）；
   * - 否则 epoch+1、清 bearerPlan；与 programUseCase 前次账户同一账户时保留 use case 状态，
   *   否则清空 use case（id/choices/mode/refusal）。
   */
  stampAuthenticatedAccount(account: AuthenticatedAccount | null): void {
    const existing = this.#a;
    if (account !== null && existing !== null && accountsEqual(account, existing)) {
      if (account.seatTier !== existing.seatTier) this.#a = account;
      return;
    }
    this.#m += 1;
    this.#a = account;
    this.#b = null;
    const sameUseCaseOwner = account !== null && this.#y !== null && accountsEqual(account, this.#y);
    this.#y = null;
    this.#_ = false;
    this.#S = false;
    if (!sameUseCaseOwner) {
      this.#h = null;
      this.#g = [];
      this.#E = "single";
      this.#v = null;
    }
  }

  /** 为新令牌让位：暂存旧账户/旧 use case，等待下一次 stamp 决定去留。 */
  dropAuthenticatedAccountForNewToken(token: unknown): void {
    const previousUseCaseOwner = this.#a ?? this.#y;
    const awaitsAccount = !token || (this.#a === null && this.#_);
    const useCaseId = this.#h;
    const useCaseChoices = this.#g;
    const useCaseChoiceMode = this.#E;
    const useCaseRefusal = this.#v;
    this.stampAuthenticatedAccount(null);
    this.#y = previousUseCaseOwner;
    this.#_ = awaitsAccount;
    this.#h = useCaseId;
    this.#g = useCaseChoices;
    this.#E = useCaseChoiceMode;
    this.#v = useCaseRefusal;
    this.#S = true;
  }

  tokenAdoptedSinceStamp(): boolean {
    return this.#S;
  }

  /** use case 归属者：等待新账户时为 null。 */
  programUseCaseOwner(): AuthenticatedAccount | null {
    return this.#_ ? null : this.#y;
  }

  programUseCaseAwaitsAccount(): boolean {
    return this.#_;
  }

  bearerPlan(): unknown {
    return this.#b;
  }

  replaceBearerPlan(value: unknown): void {
    this.#b = value;
  }

  programUseCaseId(): string | null {
    return this.#h;
  }

  replaceProgramUseCaseId(value: string | null): void {
    this.#h = value;
  }

  programUseCaseChoices(): unknown[] {
    return this.#g;
  }

  replaceProgramUseCaseChoices(value: unknown[]): void {
    this.#g = value;
  }

  programUseCaseChoiceMode(): string {
    return this.#E;
  }

  replaceProgramUseCaseChoiceMode(value: string): void {
    this.#E = value;
  }

  programUseCaseRefusal(): ProgramUseCaseRefusal | null {
    return this.#v;
  }

  replaceProgramUseCaseRefusal(value: ProgramUseCaseRefusal | null): void {
    this.#v = value;
  }

  startupPolicySnapshot(): StartupPolicySnapshot | undefined {
    return this.#k;
  }

  replaceStartupPolicySnapshot(value: StartupPolicySnapshot | undefined): void {
    this.#k = value;
  }

  gatewayRefreshInFlight(): unknown {
    return this.#A;
  }

  replaceGatewayRefreshInFlight(value: unknown): void {
    this.#A = value;
  }

  sdkOAuthTokenRefreshCallback(): unknown {
    return this.#C;
  }

  replaceSdkOAuthTokenRefreshCallback(value: unknown): void {
    this.#C = value;
  }

  hostAuthTokenRefreshCallback(): unknown {
    return this.#R;
  }

  replaceHostAuthTokenRefreshCallback(value: unknown): void {
    this.#R = value;
  }

  /** 测试复位（不含 #c oauthOrgFromBgSnapshot —— 忠实保留原行为）。 */
  resetForTests(): void {
    this.#e = null;
    this.#t = null;
    this.#n = null;
    this.#i = false;
    this.#s = null;
    this.#o = undefined;
    this.#d = null;
    this.#u.clear();
    this.#l.clear();
    this.#r = undefined;
    this.#p = null;
    this.#f.clear();
    this.#a = null;
    this.#m = 0;
    this.#b = null;
    this.#y = null;
    this.#_ = false;
    this.#h = null;
    this.#g = [];
    this.#E = "single";
    this.#v = null;
    this.#S = false;
    this.#T = false;
    this.#w = () => false;
    this.#A = null;
    this.#k = undefined;
    this.#C = null;
    this.#R = null;
  }
}

/** 直连 MCP 服务端工厂（registerEnsureConnectedClient 的载荷，跨批次类型）。 */
// TODO(接线): 原 bundle 由 MCP 客户端模块给出精确类型。
export type EnsureConnectedClientFactory = () => unknown;

/**
 * `iH`（@4855-4887）：MCP 进程接线袋。
 * 注意 reset() 不清 ensureConnectedClient 工厂（忠实保留原行为）。
 */
export class McpProcessWiring {
  #e: string | undefined = undefined; // directConnectServerUrl
  #t = false; // connectNonBlocking
  #n = false; // strictConfig
  #i: EnsureConnectedClientFactory | undefined; // ensureConnectedClient 工厂

  directConnectServerUrl(): string | undefined {
    return this.#e;
  }

  replaceDirectConnectServerUrl(value: string | undefined): void {
    this.#e = value;
  }

  connectNonBlocking(): boolean {
    return this.#t;
  }

  replaceConnectNonBlocking(value: boolean): void {
    this.#t = value;
  }

  strictConfig(): boolean {
    return this.#n;
  }

  replaceStrictConfig(value: boolean): void {
    this.#n = value;
  }

  registerEnsureConnectedClient(factory: EnsureConnectedClientFactory): void {
    this.#i = factory;
  }

  ensureConnectedClient(): EnsureConnectedClientFactory | undefined {
    return this.#i;
  }

  reset(): void {
    this.#e = undefined;
    this.#t = false;
    this.#n = false;
  }
}

/** autoMode 不可用响应记录（按 runKey 分组，turn 可选）。 */
export interface AutoModeUnavailableResponse {
  runKey: string;
  turn?: number;
  // [还原省略] 其余响应字段按原样透传。
  [key: string]: unknown;
}

/** prompt-cache-1h 白名单（模型名集合；null = 未下发）。 */
export type PromptCache1hAllowlist = string[] | null;

/**
 * `sH`（@4888-5188）：每模型 API 能力闩。
 * 记录从 API 响应/错误中学到的能力支持情况；一次性公告闩 take* 语义与原实现逐字一致。
 */
export class ApiCapabilityLatches {
  #e: PromptCache1hAllowlist = null; // promptCache1hAllowlist
  #t = new Map<string, string>(); // thinkingTypeOverrides: model → thinking type
  #n = new Map<string, string>(); // servedModelsByRequestedModel: requested → served
  #i = new Set<string>(); // effortUnsupportedModels
  #s = new Set<string>(); // structuredOutputsUnsupportedModels
  #c = new Set<string>(); // context1mRefusedModels
  #o = new Map<string, Set<string>>(); // refusedBetasByModel: model → beta names
  #d = new Map<string, unknown>(); // learnedEffortCaps: model → caps
  #u = false; // midConvCachePromotionRejected
  #l = false; // perTurnEffortOkEmitted
  #r = false; // lateToolAdditionsOkEmitted
  #p = false; // toolResultScreeningOkEmitted
  #f = false; // toolChangeHeaderRefused
  #a = false; // promptEndMarkRefused
  #m = false; // inlineToolsRefused
  #b = false; // inlineToolsOkEmitted
  #h = false; // thinkingResumptionRefused
  #y = new Set<string>(); // refusedBetaHeaders
  #_ = false; // thinkingHighlightsRefused
  #g = new Set<string>(); // toolChangeUnsupportedModels
  #E = false; // internalModelFieldsRefused
  #v = false; // internalModelFieldsRefusalAnnounced
  #S = false; // thirdPartyServerClassifierRefused
  #T = false; // threadsHeldForServerClassifier
  #w = new Map<unknown, AutoModeUnavailableResponse>(); // autoModeUnavailableResponses
  #A: unknown = undefined; // autoModeUnavailableStopNotice
  #k: number | undefined = undefined; // localCommandExitCode
  #C = false; // serverClassifierFallbackAnnounced
  #R: unknown = undefined; // noServerCheck 记录值
  #P = false; // noServerCheckAnnounced
  #O = false; // noServerCheckStoppedTurn
  #L: string | undefined = undefined; // observedGateway
  #I: unknown = undefined; // serverClassifierFallbackChoice
  #D = new Map<string, string>(); // inferenceProfileBackingModels
  #M = new Map<string, unknown>(); // foundryDeploymentCapabilities

  promptCache1hAllowlist(): PromptCache1hAllowlist {
    return this.#e;
  }

  replacePromptCache1hAllowlist(value: PromptCache1hAllowlist): void {
    this.#e = value;
  }

  thinkingTypeOverrides(): Map<string, string> {
    return this.#t;
  }

  recordThinkingTypeOverride(model: string, thinkingType: string): void {
    this.#t.set(model, thinkingType);
  }

  servedModelsByRequestedModel(): Map<string, string> {
    return this.#n;
  }

  recordServedModels(requestedModel: string, servedModel: string): void {
    this.#n.set(requestedModel, servedModel);
  }

  effortUnsupportedModels(): Set<string> {
    return this.#i;
  }

  markEffortUnsupported(model: string): void {
    this.#i.add(model);
  }

  structuredOutputsUnsupportedModels(): Set<string> {
    return this.#s;
  }

  markStructuredOutputsUnsupported(model: string): void {
    this.#s.add(model);
  }

  clearStructuredOutputsUnsupported(): void {
    this.#s = new Set();
  }

  context1mRefusedModels(): Set<string> {
    return this.#c;
  }

  markContext1mRefused(model: string): void {
    this.#c.add(model);
  }

  clearContext1mRefused(): void {
    this.#c = new Set();
  }

  /** 原实现按原样返回 Set（存在时）或空数组（不存在时）。 */
  refusedBetas(model: string): Set<string> | string[] {
    return this.#o.get(model) ?? [];
  }

  markBetaRefused(model: string, beta: string): void {
    const existing = this.#o.get(model);
    if (existing) existing.add(beta);
    else this.#o.set(model, new Set([beta]));
  }

  /** 学到的 effort 上限（直接暴露底层 Map 供读取）。 */
  learnedEffortCaps(): Map<string, unknown> {
    return this.#d;
  }

  midConvCachePromotionRejected(): boolean {
    return this.#u;
  }

  markMidConvCachePromotionRejected(): void {
    this.#u = true;
  }

  perTurnEffortOkEmitted(): boolean {
    return this.#l;
  }

  markPerTurnEffortOkEmitted(): void {
    this.#l = true;
  }

  lateToolAdditionsOkEmitted(): boolean {
    return this.#r;
  }

  markLateToolAdditionsOkEmitted(): void {
    this.#r = true;
  }

  toolResultScreeningOkEmitted(): boolean {
    return this.#p;
  }

  markToolResultScreeningOkEmitted(): void {
    this.#p = true;
  }

  toolChangeHeaderRefused(): boolean {
    return this.#f;
  }

  markToolChangeHeaderRefused(): void {
    this.#f = true;
  }

  promptEndMarkRefused(): boolean {
    return this.#a;
  }

  markPromptEndMarkRefused(): void {
    this.#a = true;
  }

  inlineToolsRefused(): boolean {
    return this.#m;
  }

  markInlineToolsRefused(): void {
    this.#m = true;
  }

  inlineToolsOkEmitted(): boolean {
    return this.#b;
  }

  markInlineToolsOkEmitted(): void {
    this.#b = true;
  }

  thinkingResumptionRefused(): boolean {
    return this.#h;
  }

  markThinkingResumptionRefused(): void {
    this.#h = true;
  }

  refusedBetaHeaders(): Set<string> {
    return this.#y;
  }

  markBetaHeaderRefused(beta: string): void {
    this.#y.add(beta);
  }

  unmarkBetaHeaderRefused(beta: string): void {
    this.#y.delete(beta);
  }

  thinkingHighlightsRefused(): boolean {
    return this.#_;
  }

  markThinkingHighlightsRefused(): void {
    this.#_ = true;
  }

  toolChangeUnsupportedModels(): Set<string> {
    return this.#g;
  }

  markToolChangeUnsupportedModel(model: string): void {
    this.#g.add(model);
  }

  internalModelFieldsRefused(): boolean {
    return this.#E;
  }

  markInternalModelFieldsRefused(): void {
    this.#E = true;
  }

  internalModelFieldsRefusalAnnounced(): boolean {
    return this.#v;
  }

  markInternalModelFieldsRefusalAnnounced(): void {
    this.#v = true;
  }

  thirdPartyServerClassifierRefused(): boolean {
    return this.#S;
  }

  markThirdPartyServerClassifierRefused(): void {
    this.#S = true;
  }

  releaseThirdPartyServerClassifierRefusal(): void {
    this.#S = false;
  }

  threadsHeldForServerClassifier(): boolean {
    return this.#T;
  }

  markThreadsHeldForServerClassifier(): void {
    this.#T = true;
  }

  autoModeUnavailableResponse(key: unknown): AutoModeUnavailableResponse | undefined {
    return this.#w.get(key);
  }

  /** 统计给定 runKey 名下的不可用响应条数。 */
  autoModeUnavailableResponsesInARow(runKey: string): number {
    let count = 0;
    for (const response of this.#w.values()) if (response.runKey === runKey) count++;
    return count;
  }

  /** 丢弃同 runKey 中 turn 不匹配（且已带 turn）的旧记录。 */
  dropAutoModeUnavailableResponsesOfOtherTurns(runKey: string, turn: number): void {
    for (const [key, response] of this.#w) {
      if (response.runKey === runKey && response.turn !== undefined && response.turn !== turn) {
        this.#w.delete(key);
      }
    }
  }

  noteAutoModeUnavailableResponse(key: unknown, response: AutoModeUnavailableResponse): void {
    this.#w.set(key, response);
  }

  clearAutoModeUnavailableResponses(runKey: string): void {
    for (const [key, response] of this.#w) {
      if (response.runKey === runKey) this.#w.delete(key);
    }
  }

  setAutoModeUnavailableStopNotice(notice: unknown): void {
    this.#A = notice;
  }

  autoModeUnavailableStopNotice(): unknown {
    return this.#A;
  }

  setLocalCommandExitCode(code: number): void {
    this.#k = code;
  }

  localCommandExitCode(): number | undefined {
    return this.#k;
  }

  observedGateway(): string | undefined {
    return this.#L;
  }

  serverClassifierFallbackChoice(): unknown {
    return this.#I;
  }

  setServerClassifierFallbackChoice(value: unknown): void {
    this.#I = value;
  }

  clearServerClassifierFallbackChoice(): void {
    this.#I = undefined;
  }

  /** 首次观察到即固定（??= 语义）。 */
  noteObservedGateway(gateway: string): void {
    this.#L ??= gateway;
  }

  /** 拒绝公告一次性：仅在已拒绝且未公告过时返回 true。 */
  takeServerClassifierFallbackAnnouncement(): boolean {
    if (!this.#S || this.#C) return false;
    this.#C = true;
    return true;
  }

  /** 记录 no-server-check 值；已有记录时拒绝（返回 false）。 */
  noteNoServerCheck(value: unknown): boolean {
    if (this.#R !== undefined) return false;
    this.#R = value;
    return true;
  }

  noteNoServerCheckStoppedTurn(): void {
    this.#O = true;
  }

  /** 读取并复位 stopped-turn 闩。 */
  takeNoServerCheckStoppedTurn(): boolean {
    const value = this.#O;
    this.#O = false;
    return value;
  }

  /** 一次性取出 no-server-check 记录值（未记录或已公告过时返回 undefined）。 */
  takeNoServerCheckAnnouncement(): unknown {
    if (this.#P || this.#R === undefined) return;
    this.#P = true;
    return this.#R;
  }

  inferenceProfileBackingModels(): Map<string, string> {
    return this.#D;
  }

  recordInferenceProfileBackingModel(inferenceProfile: string, backingModel: string): void {
    this.#D.set(inferenceProfile, backingModel);
  }

  /** Foundry 部署能力表（直接暴露底层 Map 供读取）。 */
  foundryDeploymentCapabilities(): Map<string, unknown> {
    return this.#M;
  }

  reset(): void {
    this.#e = null;
    this.#t = new Map();
    this.#n = new Map();
    this.#i = new Set();
    this.#s = new Set();
    this.#c = new Set();
    this.#o = new Map();
    this.#d = new Map();
    this.#u = false;
    this.#l = false;
    this.#r = false;
    this.#p = false;
    this.#f = false;
    this.#a = false;
    this.#m = false;
    this.#b = false;
    this.#h = false;
    this.#y = new Set();
    this.#_ = false;
    this.#g = new Set();
    this.#E = false;
    this.#v = false;
    this.#S = false;
    this.#T = false;
    this.#w.clear();
    this.#A = undefined;
    this.#k = undefined;
    this.#C = false;
    this.#R = undefined;
    this.#P = false;
    this.#O = false;
    this.#L = undefined;
    this.#I = undefined;
    this.#D = new Map();
    this.#M = new Map();
  }
}

/**
 * `aH`（@5189-5207）：账户 credit 闩。
 */
export class AccountCreditLatches {
  #e = false; // longContext1mCreditsBlocked
  #t = false; // usageCreditsRequired

  longContext1mCreditsBlocked(): boolean {
    return this.#e;
  }

  replaceLongContext1mCreditsBlocked(value: boolean): void {
    this.#e = value;
  }

  usageCreditsRequired(): boolean {
    return this.#t;
  }

  replaceUsageCreditsRequired(value: boolean): void {
    this.#t = value;
  }

  reset(): void {
    this.#e = false;
    this.#t = false;
  }
}

/** `iie`（@5240）：空退订函数（host gate 订阅的默认值）。 */
function noopUnsubscribe(): void {}

/**
 * `lH`（@5208-5240）：proactivity（空闲唤醒）状态。
 * selector gate 的一次性 everOn 记录、重采样跳变信号、host gate 订阅替换。
 */
export class Proactivity {
  #e = false; // selectorGate 当前值
  #t = false; // selectorGateEverOn（latch：一旦为 true 不回落）
  #n: () => void = noopUnsubscribe; // hostGateSubscription
  #i: Signal<[boolean]> = createSignal(); // gate 跳变信号

  selectorGate(): boolean {
    return this.#e;
  }

  selectorGateEverOn(): boolean {
    return this.#t;
  }

  /** 直接设置（不发射跳变信号）。 */
  replaceSelectorGate(value: boolean): void {
    this.#e = value;
    this.#t ||= value;
  }

  /** 仅上抬 everOn latch（继承自父会话）。 */
  inheritSelectorGateEverOn(): void {
    this.#t = true;
  }

  /** 重采样：值变化时发射跳变信号。 */
  resampleSelectorGate(value: boolean): void {
    const previous = this.#e;
    this.#e = value;
    this.#t ||= value;
    if (previous !== value) this.#i.emit(value);
  }

  subscribeSelectorGateChanged(listener: (value: boolean) => void): () => void {
    return this.#i.subscribe(listener);
  }

  /** 替换 host gate 订阅：先调用旧退订函数。 */
  replaceHostGateSubscription(unsubscribe: () => void): void {
    const previous = this.#n;
    this.#n = unsubscribe;
    previous();
  }

  dropHostGateSubscription(): void {
    this.replaceHostGateSubscription(noopUnsubscribe);
  }
}
