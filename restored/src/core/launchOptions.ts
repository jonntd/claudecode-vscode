/**
 * launchOptions —— 存储后端探针（diskless 标志）+ 启动参数状态袋 LaunchOptions。
 *
 * 来源（bundle.pretty.js，只读还原）：
 *   - [3649-3659]  存储后端探针模块 lR（Zoe/aR/Yoe/Xoe；Zc/lt 工具见 noWorkingDirError.ts）
 *   - [3660-4126]  启动参数状态袋      J2 → LaunchOptions（约 60 个启动标志，逐一还原）
 *   - [4127-4129]  Joe 模块 init（仅调用 Xa() —— 会话模块装配，属其他 Phase-1 批次 → TODO(接线)）
 *
 * 原始压缩符号 → 新命名对照：
 *   Yoe  → disklessBackend（模块级可变后端，默认 no-op）
 *   Zoe  → setDisklessBackend
 *   aR   → isDisklessBackendActive
 *   Xoe  → builtReporterMemo（PerObjectMemo<BuildReporterBag>，lR 模块初始化）
 *   J2   → LaunchOptions
 *   Joe  → （init 模块，仅 Xa() 装配调用）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - clientType 默认 "cli"；sessionStartType 默认 "fresh"
 *   - pollEventIngress 默认 "none"；spareClaimState 默认 "none"
 *   - mayForwardHomeSettings 默认 true
 *   - scheduledTasksEnabled false→true 跳变时发射信号（onScheduledTasksEnabled 可订阅）
 *   - ownEventDeliveryRequested() === requestedFlag && !heldFlag
 */

import { createSignal, PerObjectMemo, type Signal } from "./noWorkingDirError";

/**
 * `Yoe` 的后端形状：diskless 探针由宿主装配层注入（Zt 模块 → setDisklessBackend）。
 */
export interface DisklessBackend {
  isDiskless(): boolean;
  isDisklessProcess(): boolean;
  reportBuilt(built: unknown): void;
}

/**
 * `Yoe`（lR 模块@3657）：默认全 no-op 后端。
 */
let disklessBackend: DisklessBackend = {
  isDiskless: () => false,
  isDisklessProcess: () => false,
  reportBuilt: () => {},
};

/**
 * `Zoe`（@3649）：替换 diskless 后端（Zt 装配时注入会话真实实现）。
 */
export function setDisklessBackend(backend: DisklessBackend): void {
  disklessBackend = backend;
}

/**
 * `aR`（@3651）：读取当前后端的 isDiskless()。
 */
export function isDisklessBackendActive(): boolean {
  return disklessBackend.isDiskless();
}

/** `Xoe` 的宿主侧状态袋：构建上报器由其他模块写入。 */
export interface BuildReporterBag {
  reporter?: (built: unknown) => void;
}

/**
 * `Xoe`（lR 模块@3658）：per-host 构建上报袋（`new lt(() => ({}))`）。
 */
export const builtReporterMemo = new PerObjectMemo<BuildReporterBag>(() => ({}));

/** 打印模式（print -p/--output-format 的取值；具体字面量由 CLI 层决定）。 */
export type PrintOutputFormat = string;

/** poll 事件入口形态（默认 "none"，其余取值由 runner 注入）。 */
export type PollEventIngress = string;

/** spare 认领状态（默认 "none"，其余取值由 runner 注入）。 */
export type SpareClaimState = string;

/** 受限工作区状态的宿主描述（跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由受限会话模块（restricted session）提供精确类型。
export type WorkspaceRestrictionState = unknown;

/** cron/调度任务启用跳变信号（`#oe = sn()`）。 */
export type ScheduledTasksEnabledSignal = Signal<[]>;

/**
 * `J2`（@3660-4126）：启动参数状态袋。
 * 私有字段与原 bundle 一一对应（#e/#t/… → 语义命名见各字段注释），方法顺序忠实还原。
 */
export class LaunchOptions {
  #e = false; // isInteractive
  #t = false; // isInteractivityDecided
  #n = false; // isNoDialogLaunch
  #i: PrintOutputFormat | null = null; // printOutputFormat
  #s = false; // thinkingDisplayExplicit
  #c: string | undefined = undefined; // permissionPromptToolName
  #o = false; // hasStreamingInput
  #d = false; // singleShotPrintSession
  #u = false; // printInputClosed
  #l = false; // modelOverrideOptOutForSession
  #r: string | undefined = undefined; // rendererMode
  #p = false; // strictToolResultPairing
  #f = false; // restrictedSession
  #a: WorkspaceRestrictionState | null = null; // workspaceRestrictionState
  #m: (() => void) | null = null; // workspaceRestrictionUnsubscribe
  #b = new Map<string, unknown>(); // restrictedWorkspaceRoots
  #h = "cli"; // clientType
  #y = "fresh"; // sessionStartType
  #_: unknown = undefined; // questionPreviewFormat
  #g = false; // extendedQuestionsEnabled
  #E = false; // questionOptionDescriptionsOptional
  #v: string[] = []; // replConfigArgv
  #S = false; // userMsgOptIn
  #T = false; // searchToolsOptIn
  #w = false; // todoToolsOptIn
  #A = new Set<string>(); // toolsOmittedByLaunchList
  #k = false; // wizardOperatorToolsEnabled
  #C = false; // runnerDeclaredNestedRepositoryDiff
  #R = false; // runnerDeclaredNoRepositoryCheckedOut
  #P = false; // runnerDeclaredFreshMachinePerSession
  #O: PollEventIngress = "none"; // pollEventIngress
  #L = false; // ownEventDeliveryRequested（标志位）
  #I = false; // ownEventDeliveryHeld
  #D = false; // sdkAgentProgressSummariesEnabled
  #M = false; // sessionPersistenceDisabled
  #F = false; // diskless
  #$ : string | undefined = undefined; // ccrSessionUrl
  #x: unknown = undefined; // ccrDerivedSurface
  #N: unknown = undefined; // autoCompactWindowSurface
  #B = false; // wrapUpOffered
  #U: unknown = undefined; // entrypointOnRequests
  #H: unknown = undefined; // coworkEnrollment
  #z: unknown = undefined; // toolsMachine
  #G = false; // sessionBypassPermissionsMode
  #W = false; // disableSlashCommands
  #K = false; // disableFileMentions
  #q: string | null = null; // sessionUploadsDir
  #V: string | null = null; // localUploadsRoot
  #Y = true; // mayForwardHomeSettings
  #Z: unknown = null; // homeSettingsHostConsent
  #j = false; // scheduledTasksEnabled
  #oe: ScheduledTasksEnabledSignal = createSignal(); // scheduledTasksEnabled 跳变信号
  #X: unknown = null; // initJsonSchema
  #J = false; // cliSessionConfigCarried
  #Q = false; // forkRestrictedLaunchConfig
  #ee: Record<string, unknown> = {}; // forkReplayLaunchConfig
  #te: string | null = null; // projectConfigRoot
  #ne: SpareClaimState = "none"; // spareClaimState
  #re: number | undefined = undefined; // spareParkedAtMs

  isInteractive(): boolean {
    return this.#e;
  }

  isInteractivityDecided(): boolean {
    return this.#t;
  }

  isNoDialogLaunch(): boolean {
    return this.#n;
  }

  markNoDialogLaunch(): void {
    this.#n = true;
  }

  replaceIsInteractive(value: boolean): void {
    this.#e = value;
    this.#t = true;
  }

  printOutputFormat(): PrintOutputFormat | null {
    return this.#i;
  }

  replacePrintOutputFormat(value: PrintOutputFormat | null): void {
    this.#i = value;
  }

  thinkingDisplayExplicit(): boolean {
    return this.#s;
  }

  replaceThinkingDisplayExplicit(value: boolean): void {
    this.#s = value;
  }

  permissionPromptToolName(): string | undefined {
    return this.#c;
  }

  replacePermissionPromptToolName(value: string | undefined): void {
    this.#c = value;
  }

  hasStreamingInput(): boolean {
    return this.#o;
  }

  replaceHasStreamingInput(value: boolean): void {
    this.#o = value;
  }

  singleShotPrintSession(): boolean {
    return this.#d;
  }

  replaceSingleShotPrintSession(value: boolean): void {
    this.#d = value;
  }

  printInputClosed(): boolean {
    return this.#u;
  }

  markPrintInputClosed(): void {
    this.#u = true;
  }

  modelOverrideOptOutForSession(): boolean {
    return this.#l;
  }

  replaceModelOverrideOptOutForSession(value: boolean): void {
    this.#l = value;
  }

  rendererMode(): string | undefined {
    return this.#r;
  }

  replaceRendererMode(value: string | undefined): void {
    this.#r = value;
  }

  strictToolResultPairing(): boolean {
    return this.#p;
  }

  replaceStrictToolResultPairing(value: boolean): void {
    this.#p = value;
  }

  restrictedSession(): boolean {
    return this.#f;
  }

  replaceRestrictedSession(value: boolean): void {
    this.#f = value;
  }

  workspaceRestrictionState(): WorkspaceRestrictionState | null {
    return this.#a;
  }

  replaceWorkspaceRestrictionState(value: WorkspaceRestrictionState | null): void {
    this.#a = value;
  }

  /**
   * 替换工作区限制退订句柄：先调用旧句柄（若有），再保存新句柄。
   */
  replaceWorkspaceRestrictionUnsubscribe(unsubscribe: (() => void) | null): void {
    this.#m?.();
    this.#m = unsubscribe;
  }

  restrictedWorkspaceRoots(): Map<string, unknown> {
    return this.#b;
  }

  addRestrictedWorkspaceRoot(root: string, state: unknown): void {
    this.#b.set(root, state);
  }

  clearRestrictedWorkspaceRoots(): void {
    this.#b = new Map();
  }

  clientType(): string {
    return this.#h;
  }

  replaceClientType(value: string): void {
    this.#h = value;
  }

  sessionStartType(): string {
    return this.#y;
  }

  replaceSessionStartType(value: string): void {
    this.#y = value;
  }

  questionPreviewFormat(): unknown {
    return this.#_;
  }

  replaceQuestionPreviewFormat(value: unknown): void {
    this.#_ = value;
  }

  extendedQuestionsEnabled(): boolean {
    return this.#g;
  }

  replaceExtendedQuestionsEnabled(value: boolean): void {
    this.#g = value;
  }

  questionOptionDescriptionsOptional(): boolean {
    return this.#E;
  }

  replaceQuestionOptionDescriptionsOptional(value: boolean): void {
    this.#E = value;
  }

  replConfigArgv(): string[] {
    return this.#v;
  }

  replaceReplConfigArgv(value: string[]): void {
    this.#v = value;
  }

  userMsgOptIn(): boolean {
    return this.#S;
  }

  replaceUserMsgOptIn(value: boolean): void {
    this.#S = value;
  }

  searchToolsOptIn(): boolean {
    return this.#T;
  }

  replaceSearchToolsOptIn(value: boolean): void {
    this.#T = value;
  }

  todoToolsOptIn(): boolean {
    return this.#w;
  }

  replaceTodoToolsOptIn(value: boolean): void {
    this.#w = value;
  }

  toolsOmittedByLaunchList(): Set<string> {
    return this.#A;
  }

  replaceToolsOmittedByLaunchList(value: Set<string>): void {
    this.#A = value;
  }

  wizardOperatorToolsEnabled(): boolean {
    return this.#k;
  }

  replaceWizardOperatorToolsEnabled(value: boolean): void {
    this.#k = value;
  }

  runnerDeclaredNestedRepositoryDiff(): boolean {
    return this.#C;
  }

  replaceRunnerDeclaredNestedRepositoryDiff(value: boolean): void {
    this.#C = value;
  }

  runnerDeclaredNoRepositoryCheckedOut(): boolean {
    return this.#R;
  }

  replaceRunnerDeclaredNoRepositoryCheckedOut(value: boolean): void {
    this.#R = value;
  }

  runnerDeclaredFreshMachinePerSession(): boolean {
    return this.#P;
  }

  replaceRunnerDeclaredFreshMachinePerSession(value: boolean): void {
    this.#P = value;
  }

  pollEventIngress(): PollEventIngress {
    return this.#O;
  }

  markPollEventIngress(value: PollEventIngress): void {
    this.#O = value;
  }

  /** `requested && !held` 的合成读取。 */
  ownEventDeliveryRequested(): boolean {
    return this.#L && !this.#I;
  }

  replaceOwnEventDeliveryHeld(value: boolean): void {
    this.#I = value;
  }

  markOwnEventDeliveryRequested(): void {
    this.#L = true;
  }

  sdkAgentProgressSummariesEnabled(): boolean {
    return this.#D;
  }

  replaceSdkAgentProgressSummariesEnabled(value: boolean): void {
    this.#D = value;
  }

  sessionPersistenceDisabled(): boolean {
    return this.#M;
  }

  replaceSessionPersistenceDisabled(value: boolean): void {
    this.#M = value;
  }

  diskless(): boolean {
    return this.#F;
  }

  replaceDiskless(value: boolean): void {
    this.#F = value;
  }

  ccrSessionUrl(): string | undefined {
    return this.#$;
  }

  replaceCcrSessionUrl(value: string | undefined): void {
    this.#$ = value;
  }

  ccrDerivedSurface(): unknown {
    return this.#x;
  }

  replaceCcrDerivedSurface(value: unknown): void {
    this.#x = value;
  }

  autoCompactWindowSurface(): unknown {
    return this.#N;
  }

  replaceAutoCompactWindowSurface(value: unknown): void {
    this.#N = value;
  }

  wrapUpOffered(): boolean {
    return this.#B;
  }

  replaceWrapUpOffered(value: boolean): void {
    this.#B = value;
  }

  entrypointOnRequests(): unknown {
    return this.#U;
  }

  replaceEntrypointOnRequests(value: unknown): void {
    this.#U = value;
  }

  coworkEnrollment(): unknown {
    return this.#H;
  }

  replaceCoworkEnrollment(value: unknown): void {
    this.#H = value;
  }

  toolsMachine(): unknown {
    return this.#z;
  }

  replaceToolsMachine(value: unknown): void {
    this.#z = value;
  }

  sessionBypassPermissionsMode(): boolean {
    return this.#G;
  }

  replaceSessionBypassPermissionsMode(value: boolean): void {
    this.#G = value;
  }

  disableSlashCommands(): boolean {
    return this.#W;
  }

  replaceDisableSlashCommands(value: boolean): void {
    this.#W = value;
  }

  disableFileMentions(): boolean {
    return this.#K;
  }

  replaceDisableFileMentions(value: boolean): void {
    this.#K = value;
  }

  sessionUploadsDir(): string | null {
    return this.#q;
  }

  replaceSessionUploadsDir(value: string | null): void {
    this.#q = value;
  }

  localUploadsRoot(): string | null {
    return this.#V;
  }

  replaceLocalUploadsRoot(value: string | null): void {
    this.#V = value;
  }

  mayForwardHomeSettings(): boolean {
    return this.#Y;
  }

  replaceMayForwardHomeSettings(value: boolean): void {
    this.#Y = value;
  }

  homeSettingsHostConsent(): unknown {
    return this.#Z;
  }

  replaceHomeSettingsHostConsent(value: unknown): void {
    this.#Z = value;
  }

  scheduledTasksEnabled(): boolean {
    return this.#j;
  }

  /** false→true 跳变时发射一次信号。 */
  replaceScheduledTasksEnabled(value: boolean): void {
    const transitioned = value && !this.#j;
    this.#j = value;
    if (transitioned) this.#oe.emit();
  }

  onScheduledTasksEnabled(listener: () => void): () => void {
    return this.#oe.subscribe(listener);
  }

  initJsonSchema(): unknown {
    return this.#X;
  }

  replaceInitJsonSchema(value: unknown): void {
    this.#X = value;
  }

  cliSessionConfigCarried(): boolean {
    return this.#J;
  }

  replaceCliSessionConfigCarried(value: boolean): void {
    this.#J = value;
  }

  forkRestrictedLaunchConfig(): boolean {
    return this.#Q;
  }

  replaceForkRestrictedLaunchConfig(value: boolean): void {
    this.#Q = value;
  }

  forkReplayLaunchConfig(): Record<string, unknown> {
    return this.#ee;
  }

  spareClaimState(): SpareClaimState {
    return this.#ne;
  }

  replaceSpareClaimState(value: SpareClaimState): void {
    this.#ne = value;
  }

  spareParkedAtMs(): number | undefined {
    return this.#re;
  }

  replaceSpareParkedAtMs(value: number | undefined): void {
    this.#re = value;
  }

  replaceForkReplayLaunchConfig(value: Record<string, unknown>): void {
    this.#ee = value;
  }

  projectConfigRoot(): string | null {
    return this.#te;
  }

  replaceProjectConfigRoot(value: string | null): void {
    this.#te = value;
  }

  /** 复位全部标志（字段与调用顺序忠实于原 bundle；退订句柄经 replace 语义先调用旧句柄）。 */
  reset(): void {
    this.#e = false;
    this.#t = false;
    this.#n = false;
    this.#i = null;
    this.#ne = "none";
    this.#re = undefined;
    this.#s = false;
    this.#c = undefined;
    this.#o = false;
    this.#d = false;
    this.#u = false;
    this.#l = false;
    this.#r = undefined;
    this.#p = false;
    this.#f = false;
    this.#a = null;
    this.replaceWorkspaceRestrictionUnsubscribe(null);
    this.#b = new Map();
    this.#h = "cli";
    this.#y = "fresh";
    this.#_ = undefined;
    this.#g = false;
    this.#E = false;
    this.#v = [];
    this.#S = false;
    this.#T = false;
    this.#w = false;
    this.#A = new Set();
    this.#k = false;
    this.#C = false;
    this.#R = false;
    this.#P = false;
    this.#O = "none";
    this.#L = false;
    this.#I = false;
    this.#D = false;
    this.#M = false;
    this.#F = false;
    this.#$ = undefined;
    this.#x = undefined;
    this.#N = undefined;
    this.#B = false;
    this.#U = undefined;
    this.#H = undefined;
    this.#z = undefined;
    this.#G = false;
    this.#W = false;
    this.#K = false;
    this.#q = null;
    this.#V = null;
    this.#Y = true;
    this.#Z = null;
    this.#j = false;
    this.#X = null;
    this.#J = false;
    this.#Q = false;
    this.#ee = {};
    this.#te = null;
  }
}
