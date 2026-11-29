/**
 * lostTabRecovery.ts —— Claude Code 会话 tab「丢失恢复」启发式纯函数集。
 *
 * 来源：bundle.pretty.js 138621-139118（CB/Qne 等其余符号归 panelController.ts）。
 * 覆盖原始压缩符号：Xet / D0 / __r / y_r / b_r / S_r / Jet / L0 / Qet / ett /
 * ttt / ntt / rre / rtt / ott / itt / stt / att，以及被它们与
 * panelController 共用的 JD / gr / uS 三个小助手。
 *
 * 原始压缩符号 → 新命名对照表：
 *   g_r   → LEGACY_SESSION_ID_STATE_KEY（旧版 workspaceState 键）
 *   Xet   → detectRestartKind
 *   D0    → LOST_TAB_WAIT_MS
 *   __r   → MIN_CHECKS_PER_TAB
 *   y_r   → MAX_REOPENS_PER_TAB
 *   b_r   → MAX_IDLE_ROUNDS
 *   S_r   → MAX_HELD_RETRY_DELAY_MS
 *   Jet   → createLostTabTries
 *   L0    → isLostTabTryExhausted
 *   Qet   → noteLostTabOutcome
 *   ett   → shouldTryLostTabReopen
 *   ttt   → releaseWaitTimeoutMs
 *   ntt   → unshownSelectedClaudeTabs
 *   rre   → LostTabClock
 *   JD    → explicitRememberedSessionsForTitle
 *   rtt   → replacementTargetForLabel
 *   ott   → runLostTabRecovery
 *   itt   → reinsertRememberedTabSessions
 *   stt   → packageJSONHasPanelActivationEvent
 *   att   → anyLostTabMayRemain
 *   gr    → countMatches
 *   uS    → DEFAULT_TAB_TITLE
 *
 * 本文件除类型外不依赖 vscode 运行时（只 import type），控制流与原 bundle 一致。
 */

import type * as vscode from "vscode";
import type { RememberedTabSession } from "./sessionUiState";

/** 旧版扩展把 sessionId 存在这个 workspaceState 键下，读到它视为「无法区分」 */
export const LEGACY_SESSION_ID_STATE_KEY = "someValue.sessionId"; // 原始符号: g_r

/**
 * 扩展重启类型判定（activate 链 Q_r@143190 调用：
 * `watchForLostTabs(Xet(workspaceState.get("lastActivationSessionId"), vscode.env.sessionId), …)`）。
 * @param windowSessionId 当前窗口 `vscode.env.sessionId`
 * @param storedSessionId 上次保存的 sessionId
 */
export type RestartKind = "restart" | "reload" | "unknown" | "untracked";
export function detectRestartKind(windowSessionId: unknown, storedSessionId: unknown): RestartKind {
  // 原始符号: Xet
  if (storedSessionId === LEGACY_SESSION_ID_STATE_KEY) return "untracked";
  if (typeof windowSessionId !== "string") return "unknown";
  return windowSessionId === storedSessionId ? "restart" : "reload";
}

/**
 * 确认是扩展重启时等 5 秒；无法确认时等 10 秒再替换 tab
 * （避免把「窗口重载」误判为「扩展重启」而拆掉刚恢复的 tab）。
 */
export const LOST_TAB_WAIT_MS: { restart: number; unknown: number } = { restart: 5000, unknown: 10000 }; // 原始符号: D0
/** 一个 tab 视为「确实丢了」之前需要的最少观察轮数（原始符号: __r） */
export const MIN_CHECKS_PER_TAB = 5; // 原始符号: __r
/** 单个 tab 最多自动重开 2 次，之后放弃（原始符号: y_r） */
export const MAX_REOPENS_PER_TAB = 2; // 原始符号: y_r
/** 「no longer lost」累计 20 轮后放弃（原始符号: b_r） */
export const MAX_IDLE_ROUNDS = 20; // 原始符号: b_r
/** 「still held」重试退避上限 60 秒（原始符号: S_r） */
export const MAX_HELD_RETRY_DELAY_MS = 60000; // 原始符号: S_r

/** 每个 tab 的重开尝试记录（原始符号: Jet 返回的对象形状） */
export interface LostTabTries {
  reopens: number;
  idleRounds: number;
  leftAlone: boolean;
  waitedForRelease: boolean;
  heldRounds: number;
  retryAt: number;
}

export function createLostTabTries(): LostTabTries {
  // 原始符号: Jet
  return { reopens: 0, idleRounds: 0, leftAlone: false, waitedForRelease: false, heldRounds: 0, retryAt: 0 };
}

/** 放弃条件：被判定「别再动了」、重开次数用尽、或连续多轮无所作为 */
export function isLostTabTryExhausted(record: LostTabTries): boolean {
  // 原始符号: L0
  return record.leftAlone || record.reopens >= MAX_REOPENS_PER_TAB || record.idleRounds >= MAX_IDLE_ROUNDS;
}

/**
 * 记录一轮恢复尝试的结果，更新退避状态。
 * - left alone：无法辨认该 tab 显示的会话 → 永久放弃
 * - no longer lost：tab 自己恢复了/已不在丢失集合 → 空转计数 +1
 * - still held：会话仍被别的进程占用 → heldRounds +1，按 2^n 退避（封顶 60s）
 */
export function noteLostTabOutcome(record: LostTabTries, outcome: LostTabOutcome, now: number): void {
  // 原始符号: Qet
  if (outcome === "left alone") {
    record.leftAlone = true;
  } else if (outcome === "no longer lost") {
    record.idleRounds++;
  } else if (outcome === "still held") {
    record.heldRounds++;
    record.retryAt = now + Math.min(LOST_TAB_WAIT_MS.restart * 2 ** (record.heldRounds - 1), MAX_HELD_RETRY_DELAY_MS);
  }
}

/**
 * 本轮是否允许尝试重开：未放弃、已过退避时间，且
 * （没有等待过会话释放，或窗口当前持有焦点——避免后台窗口反复抢 tab）。
 */
export function shouldTryLostTabReopen(record: LostTabTries, now: number, windowFocused: boolean): boolean {
  // 原始符号: ett
  return !isLostTabTryExhausted(record) && now >= record.retryAt && (record.heldRounds === 0 || windowFocused);
}

/**
 * waitForRelease 的超时参数：第一次等待不设超时（无限等会话释放），
 * 之后每轮都传 0（不再等待，直接判定仍被占用）。
 */
export function releaseWaitTimeoutMs(record: LostTabTries): number | undefined {
  // 原始符号: ttt
  const firstWait = !record.waitedForRelease;
  record.waitedForRelease = true;
  return firstWait ? undefined : 0;
}

/** 编辑器组里的一个 Claude tab 引用（viewColumn + tab 标题） */
export interface ClaudeTabRef {
  viewColumn: number;
  label: string;
}

/** 一个已绑定 panel 的通道表面引用（title/viewColumn/visible） */
export interface PanelSurfaceRef {
  title: string;
  viewColumn?: number;
  visible?: boolean;
}

/** 未显示、且未被任何可见 panel/标题认领的「选中的 Claude tab」集合（原始符号: ntt） */
export function unshownSelectedClaudeTabs(
  groups: { viewColumn: number; selectedClaudeTab: string | undefined }[],
  surfaces: PanelSurfaceRef[],
): ClaudeTabRef[] {
  // 原始符号: ntt
  // 任一 panel 的 viewColumn 未知（不可见 panel）时整体放弃判定，避免误判。
  if (surfaces.some((surface) => surface.visible && surface.viewColumn === void 0)) return [];
  const result: ClaudeTabRef[] = [];
  for (const group of groups) {
    const label = group.selectedClaudeTab;
    if (label === void 0) continue;
    // 该 tab 已被可见 panel（同列）或某 panel 标题认领 → 不算丢失。
    if (!surfaces.some((surface) => (surface.visible && surface.viewColumn === group.viewColumn) || surface.title === label))
      result.push({ viewColumn: group.viewColumn, label });
  }
  return result;
}

/**
 * 丢失检测时钟（原始符号: rre）：同一列的同一标题连续观察
 * minChecks 轮、且跨度达到 graceMs，才判定「确实无响应」。
 * 列/标题变化会重置计数。
 */
export class LostTabClock {
  // 原始符号: rre
  private readonly graceMs: number;
  private readonly minChecks: number;
  private readonly pending = new Map<number, { label: string; since: number; checks: number }>();

  constructor(graceMs: number, minChecks: number = MIN_CHECKS_PER_TAB) {
    this.graceMs = graceMs;
    this.minChecks = minChecks;
  }

  /** 退出观察态时清空所有未决判定 */
  forget(): void {
    this.pending.clear();
  }

  /** 每秒调用一次；返回本轮判定为「丢失」的 tab 集合 */
  check(candidates: ClaudeTabRef[], now: number): ClaudeTabRef[] {
    const due: ClaudeTabRef[] = [];
    const seenColumns = new Set<number>();
    for (const candidate of candidates) {
      seenColumns.add(candidate.viewColumn);
      const pending = this.pending.get(candidate.viewColumn);
      if (pending === void 0 || pending.label !== candidate.label) {
        this.pending.set(candidate.viewColumn, { label: candidate.label, since: now, checks: 1 });
        continue;
      }
      pending.checks++;
      if (pending.checks >= this.minChecks && now - pending.since >= this.graceMs) {
        due.push(candidate);
        this.pending.delete(candidate.viewColumn);
      }
    }
    // 已不再出现的列直接移除（tab 被用户关掉/挪走）。
    for (const column of [...this.pending.keys()]) if (!seenColumns.has(column)) this.pending.delete(column);
    return due;
  }
}

/** 记忆表里「非推断、未被占用」的同标题条目（原始符号: JD） */
export function explicitRememberedSessionsForTitle(
  title: string,
  remembered: RememberedTabSession[],
  trackedSessionIds: Set<string>,
): RememberedTabSession[] {
  // 原始符号: JD
  return remembered.filter(
    (entry) => entry.title === title && entry.inferred !== true && !trackedSessionIds.has(entry.sessionId),
  );
}

/** 统计满足谓词的元素个数（原始符号: gr；被 lostTabRecovery 与 panelController 共用） */
export function countMatches<T>(values: Iterable<T>, predicate: (value: T) => unknown): number {
  // 原始符号: gr
  let count = 0;
  for (const value of values) count += Number(!!predicate(value));
  return count;
}

/** Claude tab 的默认标题（无会话标题时的 tab 名，原始符号: uS） */
export const DEFAULT_TAB_TITLE = "Gode Code"; // 原始符号: uS

/** 替换目标判定结果（原始符号: rtt 返回值形状） */
export type ReplacementTarget =
  | { kind: "session"; sessionId: string; fullEditor?: boolean }
  | { kind: "new" }
  | { kind: "leave" };

/**
 * 根据 tab 标题推断它显示的是哪个会话：
 * - 该标题的 Claude tab 数恰好比 panel 标题数多 1，且记忆表有唯一匹配 → session
 * - 标题是默认标题 "Claude Code"、tab 多出一个且无记忆记录 → 新空会话
 * - 其余情况 → leave（无法辨认，别动它）
 */
export function replacementTargetForLabel(
  label: string,
  openTabLabels: string[],
  openPanelTitles: string[],
  remembered: RememberedTabSession[],
  trackedSessionIds: Set<string>,
): ReplacementTarget {
  // 原始符号: rtt
  const extraClaudeTabs =
    countMatches(openTabLabels, (candidate) => candidate === label) -
    countMatches(openPanelTitles, (candidate) => candidate === label);
  const rememberedForTitle = explicitRememberedSessionsForTitle(label, remembered, trackedSessionIds);
  if (extraClaudeTabs === 1 && rememberedForTitle.length === 1) {
    const { sessionId, fullEditor } = rememberedForTitle[0];
    return fullEditor === void 0 ? { kind: "session", sessionId } : { kind: "session", sessionId, fullEditor };
  }
  if (extraClaudeTabs >= 1 && label === DEFAULT_TAB_TITLE && rememberedForTitle.length === 0) return { kind: "new" };
  return { kind: "leave" };
}

/**
 * 一次丢失 tab 替换动作的宿主回调（由 PanelController.reopenLostTabIn 注入，
 * 对应原 are 内联对象）。每个成员的语义见 runLostTabRecovery 内注释。
 */
export interface LostTabRecoveryHost {
  /** 找到当前仍处于丢失态的 tab（不存在则判定流程终止） */
  findTab(): vscode.Tab | undefined;
  /** 目标判定（replacementTargetForLabel 的包装） */
  target(): ReplacementTarget;
  /** 等待会话被其他进程释放；返回 false 表示超时仍被占用 */
  waitForRelease(sessionId: string): Promise<boolean>;
  /** 会话是否已在本窗口内打开（panel / 通道 / 侧栏任一处） */
  sessionOpenHere(sessionId: string): boolean;
  /** 暂时移除记忆表条目，返回恢复函数（失败回滚用） */
  dropRecord(sessionId: string): (() => void) | undefined;
  /** 打开替换 panel */
  openReplacement(sessionId: string | undefined, fullEditor: boolean | undefined): Promise<vscode.WebviewPanel | undefined>;
  /** 已被 VSCode 自行恢复的 tab 计数 */
  revivals(): number;
  /** 旧 tab 若被 pin，替换后重新 pin */
  pinIfTabWasPinned(tab: vscode.Tab): Promise<void>;
  /** 丢弃多余替换 panel（revival 竞态时） */
  discard(panel: vscode.WebviewPanel): void;
  /** 关闭旧 tab；失败时宿主自行记录警告 */
  close(tab: vscode.Tab): Promise<void>;
}

/** 单次替换尝试的结局（原始符号: ott 返回值） */
export type LostTabOutcome =
  | "reopened"
  | "reopened as new"
  | "left alone"
  | "still held"
  | "revived meanwhile"
  | "no longer lost";

/**
 * 丢失 tab 的完整替换流程（原始符号: ott）：
 * 1. 目标是 leave → 不动；
 * 2. 等待会话释放，超时 → still held（由 Qet 安排退避重试）；
 * 3. 等待期间 VSCode 自己恢复了 tab → revived meanwhile；
 * 4. tab 已消失/目标变化/会话已在本地打开 → no longer lost；
 * 5. 否则打开替换 panel：失败回滚记忆表；打开后若又发生 revival，
 *    丢弃替换并恢复记录；一切顺利则关闭旧 tab。
 */
export async function runLostTabRecovery(host: LostTabRecoveryHost, revivalsAtStart: number): Promise<LostTabOutcome> {
  // 原始符号: ott
  const initialTarget = host.target();
  if (initialTarget.kind === "leave") return "left alone";
  const sessionId = initialTarget.kind === "session" ? initialTarget.sessionId : void 0;
  if (sessionId !== void 0 && !(await host.waitForRelease(sessionId))) return "still held";
  if (host.revivals() !== revivalsAtStart) return "revived meanwhile";
  const currentTab = host.findTab();
  const currentTarget = host.target();
  if (
    currentTab === void 0 ||
    currentTarget.kind !== initialTarget.kind ||
    (currentTarget.kind === "session" && currentTarget.sessionId !== sessionId) ||
    (sessionId !== void 0 && host.sessionOpenHere(sessionId))
  )
    return "no longer lost";
  const restoreRecord = sessionId === void 0 ? void 0 : host.dropRecord(sessionId);
  let replacement: vscode.WebviewPanel | undefined;
  try {
    replacement = await host.openReplacement(sessionId, initialTarget.kind === "session" ? initialTarget.fullEditor : void 0);
  } catch (error) {
    restoreRecord?.();
    throw error;
  }
  if (replacement === void 0) {
    restoreRecord?.();
    return "no longer lost";
  }
  await host.pinIfTabWasPinned(currentTab);
  if (host.revivals() !== revivalsAtStart) {
    host.discard(replacement);
    restoreRecord?.();
    return "revived meanwhile";
  }
  await host.close(currentTab);
  return sessionId === void 0 ? "reopened as new" : "reopened";
}

/**
 * 把被 dropRecord 移除的记忆表条目插回（原始符号: itt）；
 * 已被本窗口占用（tracked）或已存在的条目不重复插入。
 */
export function reinsertRememberedTabSessions(
  remembered: RememberedTabSession[],
  dropped: RememberedTabSession[],
  trackedSessionIds: Set<string>,
): RememberedTabSession[] {
  // 原始符号: itt
  const restored = [...remembered];
  for (const entry of dropped)
    if (!trackedSessionIds.has(entry.sessionId) && !restored.some((existing) => existing.sessionId === entry.sessionId))
      restored.push(entry);
  return restored;
}

/**
 * 判断某个已安装扩展的 package.json 是否声明了 `onWebviewPanel:claudeVSCodePanel`
 * 激活事件——有则说明是另一个 Claude Code 构建，放弃丢失 tab 检测（原始符号: stt）。
 */
export function packageJSONHasPanelActivationEvent(packageJSON: unknown): boolean {
  // 原始符号: stt
  if (typeof packageJSON !== "object" || packageJSON === null || !("activationEvents" in packageJSON)) return false;
  const activationEvents = (packageJSON as { activationEvents?: unknown }).activationEvents;
  return Array.isArray(activationEvents) && activationEvents.includes("onWebviewPanel:claudeVSCodePanel");
}

/**
 * 是否仍有「无法自圆其说」的丢失 tab：对每个激活前就存在的 tab 标题，
 * 若「未认领的 Claude tab 数」超过「已放弃重开的 tab 数」（下限 0），则仍有遗留。
 * panel 标题按标题抵扣 tab 计数；viewColumn 判定失败的（undefined）不计入已放弃。
 */
export function anyLostTabMayRemain(
  tabs: ClaudeTabRef[],
  surfaces: PanelSurfaceRef[],
  labelsFromBeforeActivation: Set<string>,
  isGivenUp: (viewColumn: number | undefined, label: string) => boolean,
): boolean {
  // 原始符号: att
  for (const label of labelsFromBeforeActivation) {
    const matchesViewColumn = (viewColumn: number | undefined): boolean => viewColumn !== void 0 && isGivenUp(viewColumn, label);
    const panelSurfaces = surfaces.filter((surface) => surface.title === label);
    const unaccountedTabs = countMatches(tabs, (tab) => tab.label === label) - panelSurfaces.length;
    const givenUpTabs =
      countMatches(tabs, (tab) => tab.label === label && matchesViewColumn(tab.viewColumn)) -
      countMatches(panelSurfaces, (surface) => matchesViewColumn(surface.viewColumn));
    if (unaccountedTabs > Math.max(0, givenUpTabs)) return true;
  }
  return false;
}
