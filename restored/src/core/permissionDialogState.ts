/**
 * permissionDialogState —— 权限对话框与会话 UI 一次性状态族（B2/H2/j2/z2/G2/W2/K2/q2/V2）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [3175-3193]  外部读提示（一次性 offer） H2 前：B2 → OutsideReadPrompt
 *   - [3194-3202]  workflow 用量同意 granted 闩 H2 → WorkflowUsageConsent
 *   - [3203-3209]  ccr recap 在途请求        j2 → CcrRecap
 *   - [3210-3242]  claude.ai 同步桶          z2 → PluginsSync（reload hold / settingsInstall /
 *                  pendingTrashRemovals / missingEntry / 缺口重列）
 *   - [3243-3257]  proactivity 武装          G2 → PromptSuggestion
 *   - [3258-3266]  CCR 会话 id + syncEnabled 闩 W2 → SessionRefsGate
 *   - [3267-3273]  autonomous 循环前导       K2 → AutonomousLoopPreamble
 *   - [3274-3338]  AskUserQuestion 交换史    q2 → BtwHistory（≤20 条、reopen 族、在途问题）
 *   - [3339-3367]  一次性 offer UI           V2 → PendingHint（≤16 条提交史 + 订阅信号）
 *   - [3368]       提交史上限常量            ort → SUBMITTED_OFFER_CAP（16）
 *   - [3369-3371]  Boe 模块 init —— 仅 `Xa()` 装配调用，无独立状态
 *
 * 原始压缩符号 → 新命名对照表：
 *   B2   → OutsideReadPrompt
 *   H2   → WorkflowUsageConsent
 *   j2   → CcrRecap
 *   z2   → PluginsSync
 *   G2   → PromptSuggestion
 *   W2   → SessionRefsGate
 *   K2   → AutonomousLoopPreamble
 *   q2   → BtwHistory
 *   V2   → PendingHint
 *   ort  → SUBMITTED_OFFER_CAP
 *
 * TODO(接线): Voe 装配（autonomousLoopPreamble@3531 / btwHistory@3532 / ccrRecap@3533 /
 *   promptSuggestion@3544 / pendingHint@3545 / pluginsSync@3546 / sessionRefsGate@3551 /
 *   workflowUsageConsent@3555 / outsideReadPrompt@3556）以 `new ...()` 填充槽位
 *   （fork 会话复用 root）——见 sessionContext.ts 的 SessionSlotFactories。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - BtwHistory.append 交换史 slice(-20) 上限 20
 *   - PendingHint 提交史上限 16（超出 shift 最旧）；shownThisSession 一旦置位，
 *     submit/offer 都直接丢弃
 *   - PluginsSync.reloadHeld 为 hold 计数配合 endHoldSetBefore(stamp) 收敛
 *   - W2.latchSyncEnabled 返回闩值本身
 *   - G2.arm() 换新 AbortController 并返回；reset 中止旧的
 */

import { createSignal } from "./noWorkingDirError";

/* ------------------------------------------------------------------ */
/* B2（@3175-3193）外部读提示                                          */
/* ------------------------------------------------------------------ */

/**
 * `B2`（@3175-3193）：外部读提示的打开/应答状态。
 * openToolUseId 记录当前打开提示的工具调用；answered 一次性闩。
 */
export class OutsideReadPrompt {
  openToolUseId: string | undefined;
  answeredThisSession = false;

  get answered(): boolean {
    return this.answeredThisSession;
  }

  markAnswered(): void {
    this.answeredThisSession = true;
  }

  /** 该提示是否在别处打开（非本次工具调用）。 */
  isOpenElsewhere(toolUseId: string | undefined): boolean {
    return this.openToolUseId !== void 0 && this.openToolUseId !== toolUseId;
  }

  open(toolUseId: string): void {
    this.openToolUseId = toolUseId;
  }

  /** 关闭仍指向该工具调用的提示（指向别处时不动作）。 */
  closeFor(toolUseId: string | undefined): void {
    if (toolUseId !== void 0 && this.openToolUseId === toolUseId) this.openToolUseId = void 0;
  }
}

/* ------------------------------------------------------------------ */
/* H2（@3194-3202）workflow 用量同意                                   */
/* ------------------------------------------------------------------ */

/**
 * `H2`（@3194-3202）：workflow 用量同意 granted 闩（只会 true，无 reset）。
 */
export class WorkflowUsageConsent {
  granted = false;

  isGranted(): boolean {
    return this.granted;
  }

  grant(): void {
    this.granted = true;
  }
}

/* ------------------------------------------------------------------ */
/* j2（@3203-3209）ccr recap                                           */
/* ------------------------------------------------------------------ */

/**
 * `j2`（@3203-3209）：ccr recap 的在途请求与 turn-end 启动闩。
 * reset 中止在途 AbortController。
 */
export class CcrRecap {
  inFlight: AbortController | null = null;
  startedForTurnEnd = false;

  reset(): void {
    (this.inFlight?.abort(), (this.inFlight = null), (this.startedForTurnEnd = false));
  }
}

/* ------------------------------------------------------------------ */
/* z2（@3210-3242）claude.ai 同步桶                                    */
/* ------------------------------------------------------------------ */

/** claude.ai 同步首次 Promise（跨批次类型，按原样透传）。 */
export type FirstSyncPromise = Promise<unknown> | null;

/** 同步桶 lastCompleteList 等载荷（跨批次类型，按原样透传）。 */
export type SyncPayload = unknown;

/** settingsInstall 槽（current/next/loaded 三态）。 */
export interface SettingsInstallState {
  current: SyncPayload;
  next: SyncPayload;
  loaded: SyncPayload;
}

/** 缺口条目状态（resync/重列时间戳/已清扫）。 */
export interface MissingEntryState {
  resync: SyncPayload;
  resyncAt: number;
  swept: boolean;
}

/**
 * `z2`（@3210-3242）：claude.ai 同步桶。
 * 首次同步 Promise、listing 状态、错误列表、改动/重载计数、reload hold（计数收敛）、
 * 完整清单/同步 lane、本会话新见目录集合、挂起垃圾桶移除、bucket 根、缺口重列与
 * settings 安装三态。
 */
export class PluginsSync {
  firstSyncPromise: FirstSyncPromise = null;
  accountListing = "pending";
  syncErrors: unknown[] = [];
  lastRoundListed = false;
  listedStamp: SyncPayload = null;
  changesLanded = 0;
  changesReloaded = 0;
  reloadsCompleted = 0;
  holdsSet = 0;
  reloadHeld = false;
  lastCompleteList: SyncPayload = null;
  lastSyncedLaneLoad: SyncPayload = null;
  syncedLaneOpened = false;
  syncedDirsLoadedHere = new Set<string>();
  dirsNewHere = new Set<string>();
  awaitsFirstRun = false;
  removalsDeferredHere = new Set<string>();
  pendingTrashRemovals: unknown[] = [];
  ensureBucketRoot: SyncPayload = null;
  deferredRelist: SyncPayload = null;
  missingEntry: MissingEntryState = { resync: null, resyncAt: -Infinity, swept: false };
  settingsInstall: SettingsInstallState = { current: null, next: null, loaded: null };

  /** 置 reload hold 并递增 hold 计数。 */
  holdReload(): void {
    ((this.reloadHeld = true), this.holdsSet++);
  }

  /** 收敛 hold：hold 计数仍等于某较早快照 stamp 时解除（期间新增 hold 不受影响）。 */
  endHoldSetBefore(stamp: number): void {
    this.reloadHeld &&= this.holdsSet !== stamp;
  }

  /** 记录一次重载：改动取历史最大值，完成计数递增。 */
  reloaded(changes: number): void {
    ((this.changesReloaded = Math.max(this.changesReloaded, changes)), this.reloadsCompleted++);
  }
}

/* ------------------------------------------------------------------ */
/* G2（@3243-3257）proactivity 武装                                    */
/* ------------------------------------------------------------------ */

/**
 * `G2`（@3243-3257）：proactivity（主动建议）轮次记账与武装。
 * eligibleTurns/unusedInARow 计数、askOnNextTurn 归零、arm() 换新 AbortController。
 */
export class PromptSuggestion {
  abortController: AbortController | null = null;
  eligibleTurns = 0;
  unusedInARow = 0;

  askOnNextTurn(): void {
    this.eligibleTurns = 0;
  }

  reset(): void {
    (this.abortController?.abort(), (this.abortController = null));
  }

  /** 中止旧控制器并武装新控制器，返回之。 */
  arm(): AbortController {
    const controller = new AbortController();
    return ((this.abortController = controller), controller);
  }
}

/* ------------------------------------------------------------------ */
/* W2（@3258-3266）CCR 会话引用                                        */
/* ------------------------------------------------------------------ */

/**
 * `W2`（@3258-3266）：CCR 会话 id 与 syncEnabled 的会话级闩。
 * latchCcrSessionID 直写；latchSyncEnabled 返回闩值。
 */
export class SessionRefsGate {
  #ccrSessionID: string | undefined = void 0;
  #syncEnabled: boolean | undefined = void 0;

  ccrSessionID(): string | undefined {
    return this.#ccrSessionID;
  }

  latchCcrSessionID(sessionId: string): void {
    this.#ccrSessionID = sessionId;
  }

  syncEnabled(): boolean | undefined {
    return this.#syncEnabled;
  }

  latchSyncEnabled(enabled: boolean): boolean {
    return ((this.#syncEnabled = enabled), enabled);
  }
}

/* ------------------------------------------------------------------ */
/* K2（@3267-3273）autonomous 循环前导                                 */
/* ------------------------------------------------------------------ */

/** autonomous 循环文件载荷（跨批次类型，按原样透传）。 */
export type LoopFilePayload = unknown;

/**
 * `K2`（@3267-3273）：autonomous 循环前导投递状态。
 * 前导已投递闩 + 最近投递的循环文件。
 */
export class AutonomousLoopPreamble {
  autonomousPreambleDelivered = false;
  lastLoopFileDelivered: LoopFilePayload = null;

  reset(): void {
    ((this.autonomousPreambleDelivered = false), (this.lastLoopFileDelivered = null));
  }
}

/* ------------------------------------------------------------------ */
/* q2（@3274-3338）AskUserQuestion 交换史                              */
/* ------------------------------------------------------------------ */

/** 一条 AskUserQuestion 交换（question/response 必有；fallbackNotice/agentId 按需）。 */
export interface BtwExchange {
  question: string;
  response: string;
  fallbackNotice?: string;
  agentId?: string;
}

/** 多所有者 reopen 句柄（cancel 由首个 arm 者创建）。 */
export interface PendingReopen {
  owners: Set<string>;
  cancel: () => void;
}

/** reopen 工厂：armReopen 的第二参，调用即返回取消函数。 */
export type ReopenArmer = () => () => void;

/** 在途问题载荷（跨批次类型，按原样透传）。 */
export type InFlightQuestion = unknown;

/**
 * `q2`（@3274-3338）：AskUserQuestion 交换史槽位（btwHistory 读取面）。
 * 交换史（≤20）、reopen 多所有者武装/收敛、reopener 兜底重开、在途问题栈。
 */
export class BtwHistory {
  exchanges: BtwExchange[] = [];

  replace(exchanges: BtwExchange[]): void {
    this.exchanges = exchanges;
  }

  /** 追加一条交换（带条件展开 fallbackNotice/agentId），裁剪至最近 20 条。 */
  append(question: string, response: string, fallbackNotice?: string, agentId?: string): void {
    this.exchanges = [
      ...this.exchanges,
      { question, response, ...(fallbackNotice && { fallbackNotice }), ...(agentId && { agentId }) },
    ].slice(-20);
  }

  pendingReopen: PendingReopen | null = null;
  reopenAway = false;

  get reopenPending(): boolean {
    return this.pendingReopen !== null;
  }

  /** 武装 reopen：已有挂起时仅并入所有者；否则创建 {owners, cancel}。 */
  armReopen(owner: string, armer: ReopenArmer): void {
    if (this.pendingReopen) {
      this.pendingReopen.owners.add(owner);
      return;
    }
    this.pendingReopen = { owners: new Set([owner]), cancel: armer() };
  }

  /**
   * 收敛 reopen：无挂起时仅清 reopenAway；带 owner 时先移除该所有者，
   * 仍有其他所有者则保留；否则 cancel + 清空。
   */
  clearPendingReopen(owner?: string): void {
    const pending = this.pendingReopen;
    if (!pending) {
      this.reopenAway = false;
      return;
    }
    if (owner !== void 0) {
      if ((pending.owners.delete(owner), pending.owners.size > 0)) return;
    }
    (pending.cancel(), (this.pendingReopen = null), (this.reopenAway = false));
  }

  reopener: (() => boolean) | null = null;

  setReopener(reopener: () => boolean): void {
    this.reopener = reopener;
  }

  get hasReopener(): boolean {
    return this.reopener !== null;
  }

  /** 触发 reopener 兜底重开；未设置时 false。 */
  reopenNow(): boolean {
    return this.reopener?.() ?? false;
  }

  inFlightQuestions: InFlightQuestion[] = [];

  get inFlight(): InFlightQuestion | null {
    return this.inFlightQuestions.at(-1) ?? null;
  }

  /** 栈顶之外的在途问题（beside-top）。 */
  pendingBesidesTop(): InFlightQuestion[] {
    return this.inFlightQuestions.slice(0, -1);
  }

  /** 入栈在途问题（已存在则不动，保持首入位次）。 */
  setInFlight(question: InFlightQuestion): void {
    if (!this.inFlightQuestions.includes(question)) this.inFlightQuestions = [...this.inFlightQuestions, question];
  }

  clearInFlight(question: InFlightQuestion): void {
    if (this.inFlightQuestions.includes(question))
      this.inFlightQuestions = this.inFlightQuestions.filter((item) => item !== question);
  }
}

/* ------------------------------------------------------------------ */
/* V2（@3339-3367）一次性 offer UI                                     */
/* ------------------------------------------------------------------ */

/** 一次性 offer 载荷（跨批次类型，按原样透传）。 */
export type PendingHintOffer = unknown;

/**
 * `V2`（@3339-3367）：一次性 offer UI 槽位（pendingHint 读取面）。
 * 当前挂起 offer、本会话已展示闩、提交史（≤16，超出淘汰最旧），
 * changed/submittedChanged 信号与 React 订阅面（subscribe/getSnapshot/subscribeSubmitted）。
 */
export class PendingHint {
  pending: PendingHintOffer = null;
  shownThisSession = false;
  changed = createSignal();
  submitted: PendingHintOffer[] = [];
  submittedChanged = createSignal();
  subscribe = this.changed.subscribe;
  getSnapshot = (): PendingHintOffer => this.pending;
  subscribeSubmitted = this.submittedChanged.subscribe;

  /** 记录用户主动提交：已展示过则丢弃；超出 16 条淘汰最旧。 */
  submit(offer: PendingHintOffer): void {
    if (this.shownThisSession) return;
    if (this.submitted.length >= SUBMITTED_OFFER_CAP) this.submitted.shift();
    (this.submitted.push(offer), this.submittedChanged.emit());
  }

  /** 取走全部提交史。 */
  takeSubmitted(): PendingHintOffer[] {
    const submitted = this.submitted;
    return ((this.submitted = []), submitted);
  }

  /** 挂起 offer：已展示过则丢弃。 */
  offer(offer: PendingHintOffer): void {
    if (this.shownThisSession) return;
    ((this.pending = offer), this.changed.emit());
  }

  dismiss(): void {
    if (this.pending !== null) ((this.pending = null), this.changed.emit());
  }

  markShown(): void {
    this.shownThisSession = true;
  }
}

/** `ort` → SUBMITTED_OFFER_CAP（@3368）：提交史上限。 */
export const SUBMITTED_OFFER_CAP = 16;
