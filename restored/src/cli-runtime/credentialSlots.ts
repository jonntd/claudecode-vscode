/**
 * credentialSlots —— 内嵌 CLI 第二副本的凭据槽位巨型状态 + 诊断/遥测槽位家族（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [70869-71345]（只读还原）。
 *
 * 范围归属说明（与 launchFlags.ts 头注衔接）：
 *   - ZIe/TUe/XIe/JIe/kUe（@70869-71080，诊断 + 遥测句柄）按 launchFlags.ts 头注
 *     "ZIe/TUe（诊断）起归 credentialSlots.ts" 归入本文件；它们与 src/core 的
 *     nH → Diagnostics（flagSettingsSource）/ rH → TelemetryHandles（telemetryHandles）
 *     为同一平行副本（方法一一对应、可观察字符串逐字一致），import 复用并经本文件再导出。
 *   - QIe（@71081-71085）为 RUe 直接消费的邻接补录（账户三元组判等），本地还原。
 *   - RUe（@71086-71345）凭据槽巨型状态，本地完整还原。
 *
 * 原始压缩符号 → 新命名对照表：
 *   ZIe  → EMPTY_SLOW_OPERATIONS（core/flagSettingsSource 再导出；共享空数组 @70869）
 *   TUe  → CliDiagnostics        （core/flagSettingsSource 的 Diagnostics；errorLog 环形
 *                                  上限 100、slowOperations 10s TTL、devBar 60s TTL）
 *   XIe  → createOtlpAgentFactoryCache（core/telemetryHandles；direct/proxied × strict/customer）
 *   JIe  → createHostOtelState   （core/telemetryHandles；rateTokens/rateLastRefillMs/
 *                                  featureOkLogged/reportedDropReasons）
 *   kUe  → CliTelemetryHandles   （core/telemetryHandles 的 TelemetryHandles；8 个
 *                                  claude_code.* 计数器 + 事件日志缓冲 + OTLP 缓存）
 *   QIe  → isSameAuthenticatedAccount（accountUuid + emailAddress + organizationUuid 判等）
 *   RUe  → CliCredentialSlots    （凭据槽巨型状态，约 30 组访问器）
 *
 * 私有字段对照（RUe，#e/#t/… → 语义名）：
 *   #e→#sessionIngressToken      #t→#inferenceRequestToken   #n→#oauthTokenFromFd
 *   #i→#oauthTokenFromBgSnapshot #s→#loginStashedInTokenSlot #c→#oauthOrgFromBgSnapshot
 *   #o→#oauthScopesFromFd        #d→#apiKeyFromFd            #u→#descriptorAnnouncements
 *   #l→#credentialRoads          #r→#gatewayTokenFromDescriptor #p→#gatewayAuth
 *   #f→#gatewayHostStrictHolds   #a→#authenticatedAccount    #m→#authenticatedAccountEpoch
 *   #b→#bearerPlan               #h→#programUseCaseId        #y→#programUseCasePreviousAccount
 *   #_→#programUseCaseAwaitsAccount #g→#programUseCaseChoices #E→#programUseCaseChoiceMode
 *   #v→#programUseCaseRefusal    #S→#tokenAdoptedSinceStamp  #T→#gatewayServerProcess
 *   #w→#gatewayRequiredByHostPolicyReader  #A→#gatewayRefreshInFlight
 *   #k→#startupPolicySnapshot    #C→#sdkOAuthTokenRefreshCallback #R→#hostAuthTokenRefreshCallback
 *
 * 可观察契约（逐字一致）：
 *   - resetFdCredentialState 仅重置 #e/#n/#i/#s/#c/#o/#d 七槽（不清 #t inferenceRequestToken）
 *   - noteCredentialRoad(key, road, condition)：condition !== null 且未记录过时才落笔
 *   - stampAuthenticatedAccount：同一账户仅同步 seatTier（不递增 epoch、不清 bearerPlan）；
 *     否则 epoch+1 并清 bearerPlan；与 programUseCase 前次账户同一账户时保留 use case 状态，
 *     否则清空（id/choices/mode 回 "single"/refusal）
 *   - dropAuthenticatedAccountForNewToken：暂存旧账户与 use case，置 tokenAdoptedSinceStamp
 *   - programUseCaseOwner：等待新账户（#_）时返回 null
 *   - resetForTests 不清 #c（oauthOrgFromBgSnapshot），且把初值 undefined 的 #e/#n/#d 置 null
 */

import type {
  AuthenticatedAccount,
  GatewayAuth,
  ProgramUseCaseRefusal,
  SessionIngressToken,
  StartupPolicySnapshot,
} from "../core/apiCapabilityLatches";

/* ------------------------------------------------------------------ */
/* 邻接补录（@70869-71080）：诊断 / 遥测槽位 —— core 平行副本复用再导出      */
/* ------------------------------------------------------------------ */

export {
  Diagnostics as CliDiagnostics,
  EMPTY_SLOW_OPERATIONS,
} from "../core/flagSettingsSource";
export {
  TelemetryHandles as CliTelemetryHandles,
  createHostOtelState,
  createOtlpAgentFactoryCache,
} from "../core/telemetryHandles";

/* ------------------------------------------------------------------ */
/* QIe（@71081-71085）账户三元组判等                                     */
/* ------------------------------------------------------------------ */

/**
 * QIe（@71081-71085）：按 accountUuid + emailAddress + organizationUuid 判等。
 * （与 core/apiCapabilityLatches 的 oie → accountsEqual 同一平行副本，因 RUe
 * 直接消费而就地还原。）
 */
function isSameAuthenticatedAccount(a: AuthenticatedAccount, b: AuthenticatedAccount): boolean {
  return (
    a.accountUuid === b.accountUuid && a.emailAddress === b.emailAddress && a.organizationUuid === b.organizationUuid
  );
}

/* ------------------------------------------------------------------ */
/* RUe（@71086-71345）凭据槽巨型状态                                     */
/* ------------------------------------------------------------------ */

/**
 * RUe → CliCredentialSlots（@71086-71345）：内嵌 CLI 的凭据槽位状态袋。
 * 访问器顺序与 bundle 源一致；控制流逐句对应（含条件赋值与部分重置的坑位）。
 */
export class CliCredentialSlots {
  // resetForTests 会把初始为 undefined 的 #e/#n/#d 置为 null（忠实保留），故类型含 null。
  #sessionIngressToken: SessionIngressToken | null | undefined = undefined;
  #inferenceRequestToken: string | null = null;
  #oauthTokenFromFd: string | null | undefined = undefined;
  #oauthTokenFromBgSnapshot = false;
  #loginStashedInTokenSlot: unknown = null;
  #oauthOrgFromBgSnapshot: string | null = null;
  #oauthScopesFromFd: string[] | undefined = undefined;
  #apiKeyFromFd: string | null | undefined = undefined;
  #descriptorAnnouncements = new Set<string>();
  #credentialRoads = new Map<string, unknown>();
  #gatewayTokenFromDescriptor: string | undefined = undefined;
  #gatewayAuth: GatewayAuth | null = null;
  #gatewayHostStrictHolds = new Set<string>();
  #authenticatedAccount: AuthenticatedAccount | null = null;
  #authenticatedAccountEpoch = 0;
  #bearerPlan: unknown = null;
  #programUseCaseId: string | null = null;
  #programUseCaseChoices: unknown[] = [];
  #programUseCasePreviousAccount: AuthenticatedAccount | null = null;
  #programUseCaseAwaitsAccount = false;
  #programUseCaseChoiceMode = "single";
  #programUseCaseRefusal: ProgramUseCaseRefusal | null = null;
  #tokenAdoptedSinceStamp = false;
  #gatewayServerProcess = false;
  #gatewayRequiredByHostPolicyReader: () => boolean = () => false;
  #gatewayRefreshInFlight: unknown = null;
  #startupPolicySnapshot: StartupPolicySnapshot | undefined = undefined;
  #sdkOAuthTokenRefreshCallback: unknown = null;
  #hostAuthTokenRefreshCallback: unknown = null;

  sessionIngressToken(): SessionIngressToken | null | undefined {
    return this.#sessionIngressToken;
  }
  replaceSessionIngressToken(value: SessionIngressToken | null | undefined): void {
    this.#sessionIngressToken = value;
  }
  inferenceRequestToken(): string | null {
    return this.#inferenceRequestToken;
  }
  replaceInferenceRequestToken(value: string | null): void {
    this.#inferenceRequestToken = value;
  }
  oauthTokenFromFd(): string | null | undefined {
    return this.#oauthTokenFromFd;
  }
  replaceOauthTokenFromFd(value: string | null | undefined): void {
    this.#oauthTokenFromFd = value;
  }
  oauthTokenFromBgSnapshot(): boolean {
    return this.#oauthTokenFromBgSnapshot;
  }
  replaceOauthTokenFromBgSnapshot(value: boolean): void {
    this.#oauthTokenFromBgSnapshot = value;
  }
  loginStashedInTokenSlot(): unknown {
    return this.#loginStashedInTokenSlot;
  }
  replaceLoginStashedInTokenSlot(value: unknown): void {
    this.#loginStashedInTokenSlot = value;
  }
  oauthOrgFromBgSnapshot(): string | null {
    return this.#oauthOrgFromBgSnapshot;
  }
  replaceOauthOrgFromBgSnapshot(value: string | null): void {
    this.#oauthOrgFromBgSnapshot = value;
  }
  oauthScopesFromFd(): string[] | undefined {
    return this.#oauthScopesFromFd;
  }
  replaceOauthScopesFromFd(value: string[] | undefined): void {
    this.#oauthScopesFromFd = value;
  }
  apiKeyFromFd(): string | null | undefined {
    return this.#apiKeyFromFd;
  }
  replaceApiKeyFromFd(value: string | null | undefined): void {
    this.#apiKeyFromFd = value;
  }
  descriptorAnnouncementConsumed(key: string): boolean {
    return this.#descriptorAnnouncements.has(key);
  }
  markDescriptorAnnouncementConsumed(key: string): void {
    this.#descriptorAnnouncements.add(key);
  }
  credentialRoad(key: string): unknown {
    return this.#credentialRoads.get(key);
  }
  noteCredentialRoad(key: string, road: unknown, condition: unknown): void {
    if (condition !== null && !this.#credentialRoads.has(key)) this.#credentialRoads.set(key, road);
  }
  gatewayTokenFromDescriptor(): string | undefined {
    return this.#gatewayTokenFromDescriptor;
  }
  replaceGatewayTokenFromDescriptor(value: string | undefined): void {
    this.#gatewayTokenFromDescriptor = value;
  }
  resetFdCredentialState(): void {
    this.#sessionIngressToken = undefined;
    this.#oauthTokenFromFd = undefined;
    this.#oauthTokenFromBgSnapshot = false;
    this.#loginStashedInTokenSlot = null;
    this.#oauthOrgFromBgSnapshot = null;
    this.#oauthScopesFromFd = undefined;
    this.#apiKeyFromFd = undefined;
  }
  gatewayAuth(): GatewayAuth | null {
    return this.#gatewayAuth;
  }
  replaceGatewayAuth(value: GatewayAuth | null): void {
    this.#gatewayAuth = value;
  }
  isGatewayHostHeldStrict(host: string): boolean {
    return this.#gatewayHostStrictHolds.has(host);
  }
  holdGatewayHostStrict(host: string): void {
    this.#gatewayHostStrictHolds.add(host);
  }
  releaseGatewayHost(host: string): void {
    this.#gatewayHostStrictHolds.delete(host);
  }
  gatewayServerProcess(): boolean {
    return this.#gatewayServerProcess;
  }
  replaceGatewayServerProcess(value: boolean): void {
    this.#gatewayServerProcess = value;
  }
  gatewayRequiredByHostPolicy(): boolean {
    return this.#gatewayRequiredByHostPolicyReader();
  }
  replaceGatewayRequiredByHostPolicyReader(reader: () => boolean): void {
    this.#gatewayRequiredByHostPolicyReader = reader;
  }
  authenticatedAccount(): AuthenticatedAccount | null {
    return this.#authenticatedAccount;
  }
  authenticatedAccountEpoch(): number {
    return this.#authenticatedAccountEpoch;
  }
  stampAuthenticatedAccount(account: AuthenticatedAccount | null): void {
    const existing = this.#authenticatedAccount;
    if (account !== null && existing !== null && isSameAuthenticatedAccount(account, existing)) {
      if (account.seatTier !== existing.seatTier) this.#authenticatedAccount = account;
      return;
    }
    this.#authenticatedAccountEpoch += 1;
    this.#authenticatedAccount = account;
    this.#bearerPlan = null;
    const sameUseCaseOwner =
      account !== null && this.#programUseCasePreviousAccount !== null &&
      isSameAuthenticatedAccount(account, this.#programUseCasePreviousAccount);
    this.#programUseCasePreviousAccount = null;
    this.#programUseCaseAwaitsAccount = false;
    this.#tokenAdoptedSinceStamp = false;
    if (!sameUseCaseOwner) {
      this.#programUseCaseId = null;
      this.#programUseCaseChoices = [];
      this.#programUseCaseChoiceMode = "single";
      this.#programUseCaseRefusal = null;
    }
  }
  dropAuthenticatedAccountForNewToken(token: unknown): void {
    const previousUseCaseOwner = this.#authenticatedAccount ?? this.#programUseCasePreviousAccount;
    const awaitsAccount = !token || (this.#authenticatedAccount === null && this.#programUseCaseAwaitsAccount);
    const useCaseId = this.#programUseCaseId;
    const useCaseChoices = this.#programUseCaseChoices;
    const useCaseChoiceMode = this.#programUseCaseChoiceMode;
    const useCaseRefusal = this.#programUseCaseRefusal;
    this.stampAuthenticatedAccount(null);
    this.#programUseCasePreviousAccount = previousUseCaseOwner;
    this.#programUseCaseAwaitsAccount = awaitsAccount;
    this.#programUseCaseId = useCaseId;
    this.#programUseCaseChoices = useCaseChoices;
    this.#programUseCaseChoiceMode = useCaseChoiceMode;
    this.#programUseCaseRefusal = useCaseRefusal;
    this.#tokenAdoptedSinceStamp = true;
  }
  tokenAdoptedSinceStamp(): boolean {
    return this.#tokenAdoptedSinceStamp;
  }
  programUseCaseOwner(): AuthenticatedAccount | null {
    return this.#programUseCaseAwaitsAccount ? null : this.#programUseCasePreviousAccount;
  }
  programUseCaseAwaitsAccount(): boolean {
    return this.#programUseCaseAwaitsAccount;
  }
  bearerPlan(): unknown {
    return this.#bearerPlan;
  }
  replaceBearerPlan(value: unknown): void {
    this.#bearerPlan = value;
  }
  programUseCaseId(): string | null {
    return this.#programUseCaseId;
  }
  replaceProgramUseCaseId(value: string | null): void {
    this.#programUseCaseId = value;
  }
  programUseCaseChoices(): unknown[] {
    return this.#programUseCaseChoices;
  }
  replaceProgramUseCaseChoices(value: unknown[]): void {
    this.#programUseCaseChoices = value;
  }
  programUseCaseChoiceMode(): string {
    return this.#programUseCaseChoiceMode;
  }
  replaceProgramUseCaseChoiceMode(value: string): void {
    this.#programUseCaseChoiceMode = value;
  }
  programUseCaseRefusal(): ProgramUseCaseRefusal | null {
    return this.#programUseCaseRefusal;
  }
  replaceProgramUseCaseRefusal(value: ProgramUseCaseRefusal | null): void {
    this.#programUseCaseRefusal = value;
  }
  startupPolicySnapshot(): StartupPolicySnapshot | undefined {
    return this.#startupPolicySnapshot;
  }
  replaceStartupPolicySnapshot(value: StartupPolicySnapshot | undefined): void {
    this.#startupPolicySnapshot = value;
  }
  gatewayRefreshInFlight(): unknown {
    return this.#gatewayRefreshInFlight;
  }
  replaceGatewayRefreshInFlight(value: unknown): void {
    this.#gatewayRefreshInFlight = value;
  }
  sdkOAuthTokenRefreshCallback(): unknown {
    return this.#sdkOAuthTokenRefreshCallback;
  }
  replaceSdkOAuthTokenRefreshCallback(value: unknown): void {
    this.#sdkOAuthTokenRefreshCallback = value;
  }
  hostAuthTokenRefreshCallback(): unknown {
    return this.#hostAuthTokenRefreshCallback;
  }
  replaceHostAuthTokenRefreshCallback(value: unknown): void {
    this.#hostAuthTokenRefreshCallback = value;
  }
  resetForTests(): void {
    this.#sessionIngressToken = null;
    this.#inferenceRequestToken = null;
    this.#oauthTokenFromFd = null;
    this.#oauthTokenFromBgSnapshot = false;
    this.#loginStashedInTokenSlot = null;
    this.#oauthScopesFromFd = undefined;
    this.#apiKeyFromFd = null;
    this.#descriptorAnnouncements.clear();
    this.#credentialRoads.clear();
    this.#gatewayTokenFromDescriptor = undefined;
    this.#gatewayAuth = null;
    this.#gatewayHostStrictHolds.clear();
    this.#authenticatedAccount = null;
    this.#authenticatedAccountEpoch = 0;
    this.#bearerPlan = null;
    this.#programUseCasePreviousAccount = null;
    this.#programUseCaseAwaitsAccount = false;
    this.#programUseCaseId = null;
    this.#programUseCaseChoices = [];
    this.#programUseCaseChoiceMode = "single";
    this.#programUseCaseRefusal = null;
    this.#tokenAdoptedSinceStamp = false;
    this.#gatewayServerProcess = false;
    this.#gatewayRequiredByHostPolicyReader = () => false;
    this.#gatewayRefreshInFlight = null;
    this.#startupPolicySnapshot = undefined;
    this.#sdkOAuthTokenRefreshCallback = null;
    this.#hostAuthTokenRefreshCallback = null;
  }
}
