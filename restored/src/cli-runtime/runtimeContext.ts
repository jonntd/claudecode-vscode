/**
 * runtimeContext —— 内嵌 CLI 第二副本的运行时上下文聚合体 + 根会话单例 + 会话访问器（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [71345-71919]（只读还原；71086-71345 见 credentialSlots.ts，
 * 71920 起见 exitCleanup.ts）。
 *
 * 范围归属说明：
 *   - [71345-71377]  OUe  SDK direct-connect 接线（mcpProcessWiring 槽位）
 *   - [71378-71678]  PUe  服务端能力标志（requestLatches 槽位）
 *   - [71679-71697]  IUe  额度门（accountCreditLatches 槽位；1M context credits）
 *   - [71698-71730]  DUe  selector gate（proactivity 槽位）+ eDe no-op 退订
 *   - [71731-71742]  LUe  后台家务一次性认领（backgroundHousekeeping 槽位）
 *   - [71743-71772]  NUe  运行时上下文聚合体（13 槽位；导出 CliRuntimeContext 类型，
 *                         projectSessionState.ts 以 `import type` 消费）
 *   - [71773-71841]  vYt/wYt/p7/E_/v_/t1/CYt/MUe/接线/xYt/记忆体/AYt/$u/UUe/FUe/TYt/
 *                         uQr/bt/kYt/RYt
 *   - [71842-71919]  $Ue/p8/OYt/BUe/PYt/IYt（内存空间工厂 / async_hooks / 批量写入器 /
 *                         清理句柄归一）—— 与 src/core/batchedWriter.ts 的
 *                         mw/fH/yie/mH/Sie/art 为同一平行副本（本批次 cliDebugLogger 已按
 *                         "PYt → createBatchedWriter、BUe → processRunContext、
 *                         OYt → asyncHooksAvailable、$Ue → memorySpaceFactories" 映射复用），
 *                         经本文件再导出；IYt（toAsyncDisposer）未从 core 导出，
 *                         于 exitCleanup.ts 邻接补录。
 *
 * 原始压缩符号 → 新命名对照表：
 *   OUe  → SdkDirectConnectState （directConnectServerUrl/connectNonBlocking/strictConfig/
 *                                  ensureConnectedClient 工厂；reset 不清工厂）
 *   PUe  → ServerCapabilityLatches（每模型服务端能力标志簿）
 *   IUe  → AccountCreditLatches  （longContext1mCreditsBlocked / usageCreditsRequired）
 *   DUe  → ProactivitySelectorGate（selector gate + everOn latch + 跳变信号 + host gate 订阅）
 *   eDe  → noopUnsubscribe
 *   LUe  → BackgroundHousekeepingState（started/stagingReaped 一次性认领）
 *   NUe  → CliRuntimeContext     （13 槽位聚合体，构造函数逐槽拷贝）
 *   vYt  → createCliRuntimeContext（全新上下文；槽位实例化顺序与源一致）
 *   wYt  → createRootCliSession  （bYt + 随机会话 id + cwd 三元组项目）
 *   p7   → defaultRootCliSession （模块级根会话单例）
 *   E_   → currentCliSession     （对外访问器）
 *   v_   → activeCliSession      （内部访问器：覆盖钩子优先，否则根会话）
 *   t1   → rootHostStateOf       （把 per-host 记忆体解析到根会话 host 上）
 *   CYt  → bareSessionOverride   （仅当覆盖上下文未携带 session 时返回它）
 *   MUe  → sessionOverrideGetter （模块级覆盖钩子；本 build 无赋值点，恒 undefined）
 *   xYt  → currentCliSessionId   （裸覆盖 sessionId 优先）
 *   sQr  → perRootSignalHubMemoA （hE 惰性信号订阅器，本 build 无消费点）
 *   aQr  → perRootSignalHubMemoB （同上）
 *   lQr  → perRootSignalHubMemoC （同上）
 *   cQr  → perRootSignalHubMemoD （同上）
 *   AYt  → currentGatewayAuth    （active 会话 credentialSlots.gatewayAuth()）
 *   $u   → isCliDiskless         （active 会话 launchOptions.diskless()）
 *   UUe  → isDisklessOnActiveSession（$u 的展开体）
 *   FUe  → isDisklessOnRootSession（根会话单例上的 diskless）
 *   TYt  → currentCcrDerivedSurface
 *   uQr  → perHostSignalHubMemo  （mo 惰性信号订阅器）
 *   bt   → invalidArgumentError  （{ code: "InvalidArgument", argument, reason? }）
 *   kYt  → BYTE_VIEW_UNSUPPORTED （"ByteViewUnsupported"）
 *   RYt  → isByteViewUnsupportedError
 *   $Ue  → memorySpaceFactories  （core/batchedWriter 再导出）
 *   p8   → asyncHooksModule      （core/batchedWriter 内部常量，未导出）
 *   OYt  → asyncHooksAvailable   （core/batchedWriter 再导出）
 *   BUe  → processRunContext     （core/batchedWriter 再导出）
 *   PYt  → createBatchedWriter   （core/batchedWriter 再导出）
 *   IYt  → toAsyncDisposer       （exitCleanup.ts 邻接补录）
 *
 * 可观察契约（逐字一致）：
 *   - OUe.reset() 不清 ensureConnectedClient 工厂
 *   - PUe.takeServerClassifierFallbackAnnouncement：仅 thirdPartyServerClassifierRefused
 *     且未取过时返回 true（一次性）；noteNoServerCheck 首次记录返回 true；
 *     takeNoServerCheckAnnouncement 一次性返回首个 no-server-check 备注
 *   - IUe 两闩默认 false
 *   - DUe.replaceSelectorGate 不发射跳变；resampleSelectorGate 仅在值变化时发射；
 *     everOn 一旦为 true 不回落；replaceHostGateSubscription 先调用旧退订
 *   - LUe.claim/claimStagingReap 各仅首次返回 true
 *   - NUe 13 槽位：clock/backgroundHousekeeping/launchOptions/settingsSource/
 *     extensionsConfig/modelStringsCache/diagnostics/telemetryHandles/credentialSlots/
 *     mcpProcessWiring/requestLatches/accountCreditLatches/proactivity
 *   - 模块装配序：p7 根会话单例 → yYt 接线（无项目错误上报）→ SYt 接线
 *     （diskless 后端：isDiskless=$u、isDisklessProcess=FUe、reportBuilt→builtReporterMemo）
 *   - bt 载荷：{ code: "InvalidArgument", argument, ...(reason !== undefined && { reason }) }
 */

import * as crypto from "node:crypto";
import { SystemClock as o7 } from "./errorTelemetryHelpers";
import { createSignalHub as fo, PerKeyLazyContainer as mo, type CliSignalHub } from "./runtimeBasics";
import { resolveVisibleRemoteSessionUuid as E7t } from "./nestedSessionId";
import { INITIAL_CLI_CWD as N7t, resolveCliCwd as R1e } from "./usageSignals";
import {
  builtReporterMemo as EYt,
  createSessionRoot as bYt,
  noProjectReporterMemo as _Yt,
  PerRootLazyContainer as hE,
  SessionLaunchState as wUe,
  setDisklessReporterBackend as SYt,
  setNoProjectErrorReporter as yYt,
  type CliSessionRoot,
  type NoProjectDirectoryError,
} from "./projectSessionState";
import { ExtensionsConfigState as xUe, FlagSettingsState as CUe, ModelStringsCacheState as AUe } from "./launchFlags";
import { CliCredentialSlots as RUe, CliDiagnostics as TUe, CliTelemetryHandles as kUe } from "./credentialSlots";
import type { AutoModeUnavailableResponse, PromptCache1hAllowlist } from "../core/apiCapabilityLatches";

/* ------------------------------------------------------------------ */
/* OUe（@71345-71377）SDK direct-connect                                 */
/* ------------------------------------------------------------------ */

/** direct-connect 客户端工厂（ensureConnectedClient 槽位载荷，跨批次类型透传）。 */
// TODO(接线): 原 bundle 由 SDK 客户端模块给出精确类型。
export type EnsureConnectedClientFactory = () => unknown;

/**
 * OUe → SdkDirectConnectState（@71345-71377）：SDK 直连接线状态。
 * reset() 不清 #i（ensureConnectedClient 工厂）—— 忠实保留。
 */
export class SdkDirectConnectState {
  #directConnectServerUrl: string | undefined = undefined;
  #connectNonBlocking = false;
  #strictConfig = false;
  #ensureConnectedClient: EnsureConnectedClientFactory | undefined;

  directConnectServerUrl(): string | undefined {
    return this.#directConnectServerUrl;
  }
  replaceDirectConnectServerUrl(value: string | undefined): void {
    this.#directConnectServerUrl = value;
  }
  connectNonBlocking(): boolean {
    return this.#connectNonBlocking;
  }
  replaceConnectNonBlocking(value: boolean): void {
    this.#connectNonBlocking = value;
  }
  strictConfig(): boolean {
    return this.#strictConfig;
  }
  replaceStrictConfig(value: boolean): void {
    this.#strictConfig = value;
  }
  registerEnsureConnectedClient(factory: EnsureConnectedClientFactory): void {
    this.#ensureConnectedClient = factory;
  }
  ensureConnectedClient(): EnsureConnectedClientFactory | undefined {
    return this.#ensureConnectedClient;
  }
  reset(): void {
    this.#directConnectServerUrl = undefined;
    this.#connectNonBlocking = false;
    this.#strictConfig = false;
  }
}

/* ------------------------------------------------------------------ */
/* PUe（@71378-71678）服务端能力标志                                      */
/* ------------------------------------------------------------------ */

/** thinking-type 覆盖载荷（跨批次类型透传）。 */
export type ThinkingTypeOverride = unknown;
/** served models 映射载荷（跨批次类型透传）。 */
export type ServedModelsRecord = unknown;
/** effort 上限学习载荷（跨批次类型透传）。 */
export type LearnedEffortCap = unknown;
/** 推理 profile 背书模型映射载荷（跨批次类型透传）。 */
export type InferenceProfileBackingModel = unknown;
/** foundry 部署能力载荷（跨批次类型透传）。 */
export type FoundryDeploymentCapability = unknown;

/**
 * PUe → ServerCapabilityLatches（@71378-71678）：从 API 响应/错误中学到的服务端能力标志簿。
 * 访问器顺序与 bundle 源一致；一次性公告闩（take*）语义逐字保留。
 */
export class ServerCapabilityLatches {
  #promptCache1hAllowlist: PromptCache1hAllowlist = null;
  #thinkingTypeOverrides = new Map<string, ThinkingTypeOverride>();
  #servedModelsByRequestedModel = new Map<string, ServedModelsRecord>();
  #effortUnsupportedModels = new Set<string>();
  #structuredOutputsUnsupportedModels = new Set<string>();
  #context1mRefusedModels = new Set<string>();
  #refusedBetasByModel = new Map<string, Set<string>>();
  #learnedEffortCaps = new Map<string, LearnedEffortCap>();
  #midConvCachePromotionRejected = false;
  #perTurnEffortOkEmitted = false;
  #lateToolAdditionsOkEmitted = false;
  #toolResultScreeningOkEmitted = false;
  #toolChangeHeaderRefused = false;
  #promptEndMarkRefused = false;
  #inlineToolsRefused = false;
  #inlineToolsOkEmitted = false;
  #thinkingResumptionRefused = false;
  #refusedBetaHeaders = new Set<string>();
  #thinkingHighlightsRefused = false;
  #toolChangeUnsupportedModels = new Set<string>();
  #internalModelFieldsRefused = false;
  #internalModelFieldsRefusalAnnounced = false;
  #thirdPartyServerClassifierRefused = false;
  #threadsHeldForServerClassifier = false;
  #autoModeUnavailableResponses = new Map<string, AutoModeUnavailableResponse>();
  #autoModeUnavailableStopNotice: unknown = undefined;
  #localCommandExitCode: unknown = undefined;
  #serverClassifierAnnouncementTaken = false;
  #noServerCheckNote: unknown = undefined;
  #noServerCheckAnnouncementTaken = false;
  #noServerCheckStoppedTurn = false;
  #observedGateway: unknown = undefined;
  #serverClassifierFallbackChoice: unknown = undefined;
  #inferenceProfileBackingModels = new Map<string, InferenceProfileBackingModel>();
  #foundryDeploymentCapabilities = new Map<string, FoundryDeploymentCapability>();

  promptCache1hAllowlist(): PromptCache1hAllowlist {
    return this.#promptCache1hAllowlist;
  }
  replacePromptCache1hAllowlist(value: PromptCache1hAllowlist): void {
    this.#promptCache1hAllowlist = value;
  }
  thinkingTypeOverrides(): Map<string, ThinkingTypeOverride> {
    return this.#thinkingTypeOverrides;
  }
  recordThinkingTypeOverride(model: string, override: ThinkingTypeOverride): void {
    this.#thinkingTypeOverrides.set(model, override);
  }
  servedModelsByRequestedModel(): Map<string, ServedModelsRecord> {
    return this.#servedModelsByRequestedModel;
  }
  recordServedModels(requested: string, served: ServedModelsRecord): void {
    this.#servedModelsByRequestedModel.set(requested, served);
  }
  effortUnsupportedModels(): Set<string> {
    return this.#effortUnsupportedModels;
  }
  markEffortUnsupported(model: string): void {
    this.#effortUnsupportedModels.add(model);
  }
  structuredOutputsUnsupportedModels(): Set<string> {
    return this.#structuredOutputsUnsupportedModels;
  }
  markStructuredOutputsUnsupported(model: string): void {
    this.#structuredOutputsUnsupportedModels.add(model);
  }
  clearStructuredOutputsUnsupported(): void {
    this.#structuredOutputsUnsupportedModels = new Set();
  }
  context1mRefusedModels(): Set<string> {
    return this.#context1mRefusedModels;
  }
  markContext1mRefused(model: string): void {
    this.#context1mRefusedModels.add(model);
  }
  clearContext1mRefused(): void {
    this.#context1mRefusedModels = new Set();
  }
  refusedBetas(model: string): Set<string> | string[] {
    return this.#refusedBetasByModel.get(model) ?? [];
  }
  markBetaRefused(model: string, beta: string): void {
    const existing = this.#refusedBetasByModel.get(model);
    if (existing) existing.add(beta);
    else this.#refusedBetasByModel.set(model, new Set([beta]));
  }
  learnedEffortCaps(): Map<string, LearnedEffortCap> {
    return this.#learnedEffortCaps;
  }
  midConvCachePromotionRejected(): boolean {
    return this.#midConvCachePromotionRejected;
  }
  markMidConvCachePromotionRejected(): void {
    this.#midConvCachePromotionRejected = true;
  }
  perTurnEffortOkEmitted(): boolean {
    return this.#perTurnEffortOkEmitted;
  }
  markPerTurnEffortOkEmitted(): void {
    this.#perTurnEffortOkEmitted = true;
  }
  lateToolAdditionsOkEmitted(): boolean {
    return this.#lateToolAdditionsOkEmitted;
  }
  markLateToolAdditionsOkEmitted(): void {
    this.#lateToolAdditionsOkEmitted = true;
  }
  toolResultScreeningOkEmitted(): boolean {
    return this.#toolResultScreeningOkEmitted;
  }
  markToolResultScreeningOkEmitted(): void {
    this.#toolResultScreeningOkEmitted = true;
  }
  toolChangeHeaderRefused(): boolean {
    return this.#toolChangeHeaderRefused;
  }
  markToolChangeHeaderRefused(): void {
    this.#toolChangeHeaderRefused = true;
  }
  promptEndMarkRefused(): boolean {
    return this.#promptEndMarkRefused;
  }
  markPromptEndMarkRefused(): void {
    this.#promptEndMarkRefused = true;
  }
  inlineToolsRefused(): boolean {
    return this.#inlineToolsRefused;
  }
  markInlineToolsRefused(): void {
    this.#inlineToolsRefused = true;
  }
  inlineToolsOkEmitted(): boolean {
    return this.#inlineToolsOkEmitted;
  }
  markInlineToolsOkEmitted(): void {
    this.#inlineToolsOkEmitted = true;
  }
  thinkingResumptionRefused(): boolean {
    return this.#thinkingResumptionRefused;
  }
  markThinkingResumptionRefused(): void {
    this.#thinkingResumptionRefused = true;
  }
  refusedBetaHeaders(): Set<string> {
    return this.#refusedBetaHeaders;
  }
  markBetaHeaderRefused(header: string): void {
    this.#refusedBetaHeaders.add(header);
  }
  unmarkBetaHeaderRefused(header: string): void {
    this.#refusedBetaHeaders.delete(header);
  }
  thinkingHighlightsRefused(): boolean {
    return this.#thinkingHighlightsRefused;
  }
  markThinkingHighlightsRefused(): void {
    this.#thinkingHighlightsRefused = true;
  }
  toolChangeUnsupportedModels(): Set<string> {
    return this.#toolChangeUnsupportedModels;
  }
  markToolChangeUnsupportedModel(model: string): void {
    this.#toolChangeUnsupportedModels.add(model);
  }
  internalModelFieldsRefused(): boolean {
    return this.#internalModelFieldsRefused;
  }
  markInternalModelFieldsRefused(): void {
    this.#internalModelFieldsRefused = true;
  }
  internalModelFieldsRefusalAnnounced(): boolean {
    return this.#internalModelFieldsRefusalAnnounced;
  }
  markInternalModelFieldsRefusalAnnounced(): void {
    this.#internalModelFieldsRefusalAnnounced = true;
  }
  thirdPartyServerClassifierRefused(): boolean {
    return this.#thirdPartyServerClassifierRefused;
  }
  markThirdPartyServerClassifierRefused(): void {
    this.#thirdPartyServerClassifierRefused = true;
  }
  releaseThirdPartyServerClassifierRefusal(): void {
    this.#thirdPartyServerClassifierRefused = false;
  }
  threadsHeldForServerClassifier(): boolean {
    return this.#threadsHeldForServerClassifier;
  }
  markThreadsHeldForServerClassifier(): void {
    this.#threadsHeldForServerClassifier = true;
  }
  autoModeUnavailableResponse(key: string): AutoModeUnavailableResponse | undefined {
    return this.#autoModeUnavailableResponses.get(key);
  }
  autoModeUnavailableResponsesInARow(runKey: string): number {
    let count = 0;
    for (const response of this.#autoModeUnavailableResponses.values()) if (response.runKey === runKey) count++;
    return count;
  }
  dropAutoModeUnavailableResponsesOfOtherTurns(runKey: string, turn: number): void {
    for (const [key, response] of this.#autoModeUnavailableResponses)
      if (response.runKey === runKey && response.turn !== undefined && response.turn !== turn)
        this.#autoModeUnavailableResponses.delete(key);
  }
  noteAutoModeUnavailableResponse(key: string, response: AutoModeUnavailableResponse): void {
    this.#autoModeUnavailableResponses.set(key, response);
  }
  clearAutoModeUnavailableResponses(runKey: string): void {
    for (const [key, response] of this.#autoModeUnavailableResponses)
      if (response.runKey === runKey) this.#autoModeUnavailableResponses.delete(key);
  }
  setAutoModeUnavailableStopNotice(notice: unknown): void {
    this.#autoModeUnavailableStopNotice = notice;
  }
  autoModeUnavailableStopNotice(): unknown {
    return this.#autoModeUnavailableStopNotice;
  }
  setLocalCommandExitCode(code: unknown): void {
    this.#localCommandExitCode = code;
  }
  localCommandExitCode(): unknown {
    return this.#localCommandExitCode;
  }
  observedGateway(): unknown {
    return this.#observedGateway;
  }
  serverClassifierFallbackChoice(): unknown {
    return this.#serverClassifierFallbackChoice;
  }
  setServerClassifierFallbackChoice(choice: unknown): void {
    this.#serverClassifierFallbackChoice = choice;
  }
  clearServerClassifierFallbackChoice(): void {
    this.#serverClassifierFallbackChoice = undefined;
  }
  noteObservedGateway(gateway: unknown): void {
    this.#observedGateway ??= gateway;
  }
  takeServerClassifierFallbackAnnouncement(): boolean {
    if (!this.#thirdPartyServerClassifierRefused || this.#serverClassifierAnnouncementTaken) return false;
    this.#serverClassifierAnnouncementTaken = true;
    return true;
  }
  noteNoServerCheck(note: unknown): boolean {
    if (this.#noServerCheckNote !== undefined) return false;
    this.#noServerCheckNote = note;
    return true;
  }
  noteNoServerCheckStoppedTurn(): void {
    this.#noServerCheckStoppedTurn = true;
  }
  takeNoServerCheckStoppedTurn(): boolean {
    const stopped = this.#noServerCheckStoppedTurn;
    this.#noServerCheckStoppedTurn = false;
    return stopped;
  }
  takeNoServerCheckAnnouncement(): unknown {
    if (this.#noServerCheckAnnouncementTaken || this.#noServerCheckNote === undefined) return;
    this.#noServerCheckAnnouncementTaken = true;
    return this.#noServerCheckNote;
  }
  inferenceProfileBackingModels(): Map<string, InferenceProfileBackingModel> {
    return this.#inferenceProfileBackingModels;
  }
  recordInferenceProfileBackingModel(model: string, backing: InferenceProfileBackingModel): void {
    this.#inferenceProfileBackingModels.set(model, backing);
  }
  foundryDeploymentCapabilities(): Map<string, FoundryDeploymentCapability> {
    return this.#foundryDeploymentCapabilities;
  }

  reset(): void {
    this.#promptCache1hAllowlist = null;
    this.#thinkingTypeOverrides = new Map();
    this.#servedModelsByRequestedModel = new Map();
    this.#effortUnsupportedModels = new Set();
    this.#structuredOutputsUnsupportedModels = new Set();
    this.#context1mRefusedModels = new Set();
    this.#refusedBetasByModel = new Map();
    this.#learnedEffortCaps = new Map();
    this.#midConvCachePromotionRejected = false;
    this.#perTurnEffortOkEmitted = false;
    this.#lateToolAdditionsOkEmitted = false;
    this.#toolResultScreeningOkEmitted = false;
    this.#toolChangeHeaderRefused = false;
    this.#promptEndMarkRefused = false;
    this.#inlineToolsRefused = false;
    this.#inlineToolsOkEmitted = false;
    this.#thinkingResumptionRefused = false;
    this.#refusedBetaHeaders = new Set();
    this.#thinkingHighlightsRefused = false;
    this.#toolChangeUnsupportedModels = new Set();
    this.#internalModelFieldsRefused = false;
    this.#internalModelFieldsRefusalAnnounced = false;
    this.#thirdPartyServerClassifierRefused = false;
    this.#threadsHeldForServerClassifier = false;
    this.#autoModeUnavailableResponses.clear();
    this.#autoModeUnavailableStopNotice = undefined;
    this.#localCommandExitCode = undefined;
    this.#serverClassifierAnnouncementTaken = false;
    this.#noServerCheckNote = undefined;
    this.#noServerCheckAnnouncementTaken = false;
    this.#noServerCheckStoppedTurn = false;
    this.#observedGateway = undefined;
    this.#serverClassifierFallbackChoice = undefined;
    this.#inferenceProfileBackingModels = new Map();
    this.#foundryDeploymentCapabilities = new Map();
  }
}

/* ------------------------------------------------------------------ */
/* IUe（@71679-71697）额度门                                             */
/* ------------------------------------------------------------------ */

/**
 * IUe → AccountCreditLatches（@71679-71697）：账户额度门
 * （1M context credits 阻断 / usage credits 必需）。
 */
export class AccountCreditLatches {
  #longContext1mCreditsBlocked = false;
  #usageCreditsRequired = false;

  longContext1mCreditsBlocked(): boolean {
    return this.#longContext1mCreditsBlocked;
  }
  replaceLongContext1mCreditsBlocked(value: boolean): void {
    this.#longContext1mCreditsBlocked = value;
  }
  usageCreditsRequired(): boolean {
    return this.#usageCreditsRequired;
  }
  replaceUsageCreditsRequired(value: boolean): void {
    this.#usageCreditsRequired = value;
  }
  reset(): void {
    this.#longContext1mCreditsBlocked = false;
    this.#usageCreditsRequired = false;
  }
}

/* ------------------------------------------------------------------ */
/* eDe / DUe（@71698-71730）selector gate                                */
/* ------------------------------------------------------------------ */

/** eDe（@71730）：空退订函数（host gate 订阅的默认值）。 */
function noopUnsubscribe(): void {}

/**
 * DUe → ProactivitySelectorGate（@71698-71729）：selector gate 状态。
 * - replaceSelectorGate：直接置值（不发射跳变），everOn latch 只上抬；
 * - resampleSelectorGate：值变化时发射跳变信号；
 * - replaceHostGateSubscription：替换前先调用旧退订函数。
 */
export class ProactivitySelectorGate {
  #gate = false;
  #everOn = false;
  #hostGateUnsubscribe: () => void = noopUnsubscribe;
  #gateChanged: CliSignalHub = fo();

  selectorGate(): boolean {
    return this.#gate;
  }
  selectorGateEverOn(): boolean {
    return this.#everOn;
  }
  replaceSelectorGate(value: boolean): void {
    this.#gate = value;
    this.#everOn ||= value;
  }
  inheritSelectorGateEverOn(): void {
    this.#everOn = true;
  }
  resampleSelectorGate(value: boolean): void {
    const previous = this.#gate;
    this.#gate = value;
    this.#everOn ||= value;
    if (previous !== value) this.#gateChanged.emit(value);
  }
  subscribeSelectorGateChanged(listener: (value: boolean) => void): () => void {
    return this.#gateChanged.subscribe(listener);
  }
  replaceHostGateSubscription(unsubscribe: () => void): void {
    const previous = this.#hostGateUnsubscribe;
    this.#hostGateUnsubscribe = unsubscribe;
    previous();
  }
  dropHostGateSubscription(): void {
    this.replaceHostGateSubscription(noopUnsubscribe);
  }
}

/* ------------------------------------------------------------------ */
/* LUe（@71731-71742）后台家务一次性认领                                   */
/* ------------------------------------------------------------------ */

/** LUe → BackgroundHousekeepingState（@71731-71742）：主循环/暂存回收各认领一次。 */
export class BackgroundHousekeepingState {
  started = false;
  stagingReaped = false;
  claim(): boolean {
    if (this.started) return false;
    this.started = true;
    return true;
  }
  claimStagingReap(): boolean {
    if (this.stagingReaped) return false;
    this.stagingReaped = true;
    return true;
  }
}

/* ------------------------------------------------------------------ */
/* NUe（@71743-71772）运行时上下文聚合体                                  */
/* ------------------------------------------------------------------ */

/** NUe 构造入参（字段名与原 bundle 完全一致）。 */
export interface CliRuntimeContextSpec {
  clock: o7;
  backgroundHousekeeping: BackgroundHousekeepingState;
  launchOptions: wUe;
  settingsSource: CUe;
  extensionsConfig: xUe;
  modelStringsCache: AUe;
  diagnostics: TUe;
  telemetryHandles: kUe;
  credentialSlots: RUe;
  mcpProcessWiring: SdkDirectConnectState;
  requestLatches: ServerCapabilityLatches;
  accountCreditLatches: AccountCreditLatches;
  proactivity: ProactivitySelectorGate;
}

/**
 * NUe → CliRuntimeContext（@71743-71772）：13 槽位运行时上下文聚合体。
 * 构造函数逐槽拷贝（字段名与原 bundle 一致）。本类型被 projectSessionState.ts
 * 以 `import type { CliRuntimeContext }` 消费。
 */
export class CliRuntimeContext {
  clock: o7;
  backgroundHousekeeping: BackgroundHousekeepingState;
  launchOptions: wUe;
  settingsSource: CUe;
  extensionsConfig: xUe;
  modelStringsCache: AUe;
  diagnostics: TUe;
  telemetryHandles: kUe;
  credentialSlots: RUe;
  mcpProcessWiring: SdkDirectConnectState;
  requestLatches: ServerCapabilityLatches;
  accountCreditLatches: AccountCreditLatches;
  proactivity: ProactivitySelectorGate;

  constructor(spec: CliRuntimeContextSpec) {
    this.clock = spec.clock;
    this.backgroundHousekeeping = spec.backgroundHousekeeping;
    this.launchOptions = spec.launchOptions;
    this.settingsSource = spec.settingsSource;
    this.extensionsConfig = spec.extensionsConfig;
    this.modelStringsCache = spec.modelStringsCache;
    this.diagnostics = spec.diagnostics;
    this.telemetryHandles = spec.telemetryHandles;
    this.credentialSlots = spec.credentialSlots;
    this.mcpProcessWiring = spec.mcpProcessWiring;
    this.requestLatches = spec.requestLatches;
    this.accountCreditLatches = spec.accountCreditLatches;
    this.proactivity = spec.proactivity;
  }
}

/* ------------------------------------------------------------------ */
/* vYt / wYt / p7（@71773-71793）根会话装配                               */
/* ------------------------------------------------------------------ */

/**
 * vYt（@71773-71789）：全新运行时上下文。
 * 槽位实例化顺序与源一致：clock → backgroundHousekeeping → launchOptions →
 * settingsSource → extensionsConfig → modelStringsCache → diagnostics →
 * telemetryHandles → credentialSlots → mcpProcessWiring → requestLatches →
 * accountCreditLatches → proactivity。
 */
function createCliRuntimeContext(): CliRuntimeContext {
  return new CliRuntimeContext({
    clock: new o7(),
    backgroundHousekeeping: new BackgroundHousekeepingState(),
    launchOptions: new wUe(),
    settingsSource: new CUe(),
    extensionsConfig: new xUe(),
    modelStringsCache: new AUe(),
    diagnostics: new TUe(),
    telemetryHandles: new kUe(),
    credentialSlots: new RUe(),
    mcpProcessWiring: new SdkDirectConnectState(),
    requestLatches: new ServerCapabilityLatches(),
    accountCreditLatches: new AccountCreditLatches(),
    proactivity: new ProactivitySelectorGate(),
  });
}

/**
 * wYt（@71790-71792）：新根会话 —— host 为全新上下文，id 取嵌套会话可见 UUID
 * （无则随机 UUID），项目三元组取 cwd（默认模块级初始 cwd）。
 */
function createRootCliSession(cwd: string = R1e()): CliSessionRoot {
  return bYt({ host: createCliRuntimeContext(), id: E7t() ?? crypto.randomUUID(), project: { originalCwd: cwd, projectRoot: cwd, cwd } });
}

/** p7（@71793）：模块级根会话单例（以模块加载时的归一化 cwd 初始化）。 */
const defaultRootCliSession: CliSessionRoot = createRootCliSession(N7t);

/* ------------------------------------------------------------------ */
/* E_ / v_ / t1 / CYt / MUe / 接线 / xYt（@71794-71814）                  */
/* ------------------------------------------------------------------ */

/** 会话上下文覆盖钩子载荷（session/sessionId 由宿主装配注入）。 */
export interface CliSessionOverride {
  session?: CliSessionRoot;
  sessionId?: string;
}

/** E_（@71794-71796）：当前会话（对外访问器，Zl 同构平行副本）。 */
export function currentCliSession(): CliSessionRoot {
  return activeCliSession();
}

/** v_（@71797-71799）：active 会话 —— 覆盖钩子优先，否则根会话单例。 */
function activeCliSession(): CliSessionRoot {
  return sessionOverrideGetter()?.session ?? defaultRootCliSession;
}

/**
 * t1（@71800-71802）：把 per-host 记忆体解析到根会话 host 上。
 * 入参可为 mo（按 host 直接键控）或 hE（按 host.root 键控）两种容器；
 * 与 core/sessionContext 的 Ns → hostStateOf 同构平行副本。
 */
export function rootHostStateOf<T>(memo: { of(target: any): T }): T {
  return memo.of(defaultRootCliSession.host);
}

/** CYt（@71803-71806）：仅当覆盖上下文未携带 session 时返回它（裸覆盖）。 */
function bareSessionOverride(): CliSessionOverride | undefined {
  const override = sessionOverrideGetter();
  return override?.session ? undefined : override;
}

/** MUe（@71807）：会话上下文覆盖钩子（原 bundle 为模块级可变 var；本 build 无赋值点）。 */
let sessionOverrideGetter: () => CliSessionOverride | undefined = () => undefined;

// yYt 接线（@71809）：无项目错误经 noProjectReporterMemo 上报到 active 会话 host。
yYt((error: NoProjectDirectoryError) => _Yt.of(activeCliSession().host).reporter?.(error));

// SYt 接线（@71811）：diskless 上报后端 —— isDiskless=$u、isDisklessProcess=FUe、
// reportBuilt 经 builtReporterMemo 上报到 active 会话 host。
SYt({
  isDiskless: () => isCliDiskless(),
  isDisklessProcess: () => isDisklessOnRootSession(),
  reportBuilt: (report: unknown) => EYt.of(activeCliSession().host).reporter?.(report),
});

/** xYt（@71812-71814）：当前会话 id —— 裸覆盖的 sessionId 优先。 */
export function currentCliSessionId(): string | undefined {
  return bareSessionOverride()?.sessionId ?? activeCliSession().id;
}

/* ------------------------------------------------------------------ */
/* sQr/aQr/lQr/cQr/uQr（@71815-71834）信号订阅器记忆体                     */
/* ------------------------------------------------------------------ */

/** sQr（@71815）：per-root 惰性信号订阅器（本 build 无消费点，忠实保留）。 */
export const perRootSignalHubMemoA: hE<CliSignalHub> = new hE(() => fo());
/** aQr（@71815-71816）：per-root 惰性信号订阅器（同上）。 */
export const perRootSignalHubMemoB: hE<CliSignalHub> = new hE(() => fo());
/** lQr（@71817）：per-root 惰性信号订阅器（同上）。 */
export const perRootSignalHubMemoC: hE<CliSignalHub> = new hE(() => fo());
/** cQr（@71817-71818）：per-root 惰性信号订阅器（同上）。 */
export const perRootSignalHubMemoD: hE<CliSignalHub> = new hE(() => fo());

/** AYt（@71819-71821）：active 会话的网关认证槽位。 */
export function currentGatewayAuth(): unknown {
  return activeCliSession().host.credentialSlots.gatewayAuth();
}

/** $u（@71822-71824）：active 会话是否 diskless。 */
export function isCliDiskless(): boolean {
  return isDisklessOnActiveSession();
}

/** UUe（@71825-71827）：$u 的展开体。 */
function isDisklessOnActiveSession(): boolean {
  return activeCliSession().host.launchOptions.diskless();
}

/** FUe（@71828-71830）：根会话单例是否 diskless（isDisklessProcess 语义）。 */
export function isDisklessOnRootSession(): boolean {
  return defaultRootCliSession.host.launchOptions.diskless();
}

/** TYt（@71831-71833）：active 会话的 CCR 派生面槽位。 */
export function currentCcrDerivedSurface(): unknown {
  return activeCliSession().host.launchOptions.ccrDerivedSurface();
}

/** uQr（@71834）：per-host 惰性信号订阅器（mo 容器）。 */
export const perHostSignalHubMemo: mo<CliSignalHub> = new mo(() => fo());

/* ------------------------------------------------------------------ */
/* bt / kYt / RYt（@71835-71841）校验错误与 ByteView 判定                  */
/* ------------------------------------------------------------------ */

/**
 * bt（@71835-71837）：InvalidArgument 校验错误载荷。
 * 与 src/storage/storageKeys.ts 的 $e → validationError 同构平行副本（该处未导出）。
 */
export interface InvalidArgumentError {
  code: "InvalidArgument";
  argument: string;
  reason?: string;
}
export function invalidArgumentError(argument: string, reason?: string): InvalidArgumentError {
  return { code: "InvalidArgument", argument, ...(reason !== undefined && { reason }) };
}

/** kYt（@71838）：ByteView 不支持遥测码（逐字 "ByteViewUnsupported"）。 */
export const BYTE_VIEW_UNSUPPORTED = "ByteViewUnsupported";

/** RYt（@71839-71841）：unknown 是否为 ByteViewUnsupported 失败错误。 */
export function isByteViewUnsupportedError(error: unknown): boolean {
  const candidate = error as { code: unknown; telemetryCode: unknown };
  return candidate.code === "Failed" && "telemetryCode" in candidate && candidate.telemetryCode === BYTE_VIEW_UNSUPPORTED;
}

/* ------------------------------------------------------------------ */
/* $Ue / p8 / OYt / BUe / PYt / IYt（@71842-71919）—— core 平行副本再导出   */
/* ------------------------------------------------------------------ */

// $Ue（@71842-71847）：内存目录空间工厂（core 的 mw → memorySpaceFactories）；
// OYt（@71851）：async_hooks 是否可用（core 的 yie）；
// BUe（@71852-71857）：进程内运行上下文存储（core 的 mH → processRunContext）；
// PYt（@71858-71914）：批量写入器（core 的 Sie → createBatchedWriter）。
export { memorySpaceFactories, asyncHooksAvailable, processRunContext, createBatchedWriter } from "../core/batchedWriter";

/** 未再导出的邻接符号：p8（@71849-71850，asyncHooksModule）为 core/batchedWriter 内部
 * 常量；IYt（@71915-71919，toAsyncDisposer）未从 core 导出，于 exitCleanup.ts 邻接补录。 */
