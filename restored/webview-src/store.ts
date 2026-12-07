/**
 * store.ts —— 会话 store 图（PanelConnection → AppShell/ChatArea 全量信号面）。
 *
 * 原始依据：
 *   - 信号系统 = @preact/signals（Dt=useSignals 自动订阅）——此处以渲染期
 *     捕获 + 订阅集合实现等价语义（组件调用 useSignals() 后，本渲染内读到的
 *     .value 全部订阅，变更即强制重渲）。
 *   - 行工厂 Wy/Hy/Rp/ca @186510-186900；追加逻辑 z8 @199688（tool_result
 *     回填 tool_use 块 + assistant 按 uuid/betaMessageId 原位替换）。
 *   - 会话 send @196089（本地行 + sendInput done:false + busy/summary）。
 *   - 反向请求 processRequestInner @180016（tool_permission_request/
 *     user_dialog_request/insert_at_mention/focus_input 等 16 case）。
 *
 * 深层裁剪（本 pass 未还原，已留 TODO）：held prompts 队列语义、compact
 * 边界、agent map、replay 撤销、fast-mode 状态机——消息管道按主路径
 * （init/assistant/user/tool_result/result/prompt_suggestion）实现。
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PanelConnection, ConnSignal, ConnEvent, type PushStream, type CreateOutputStyleResult } from "./connection";
import type { SessionsStore, HostContext } from "./components/AppShell";
import type { HostContext as RowHostContext, ChatMessage } from "./components/MessageRow";
import type { PermissionRequest, PermissionSuggestion } from "./components/PermissionCard";
import type { ComposerHandle } from "./components/ChatComposer";
import type { RefusalFallbackNotice } from "./components/recovered/wPt";
import type { UsageSessionData } from "./components/recovered/tMt";
import { estimateTokens, STREAM_WINDOW_MS } from "./components/composerStats/turnStats";
import {
  EngineSurfaceManager,
  ENGINE_TREE_RENDER_READY,
  parseEnginePush,
  promptsScreenedOf,
  type EngineHost,
} from "./engineSurface";

/* ════════════════════════════════════════════════════════════════════
 * 信号系统（@preact/signals 等价实现）
 * ════════════════════════════════════════════════════════════════════ */

/** 渲染期活动捕获集合：useSignals() 置入，render body 读 .value 时收集 */
let activeTracker: Set<StoreSignal<unknown>> | null = null;

export class StoreSignal<T> {
  private _value: T;
  private listeners = new Set<() => void>();
  constructor(value: T) {
    this._value = value;
  }
  /** 渲染期读取：若在 useSignals 捕获窗口内则登记订阅 */
  get value(): T {
    if (activeTracker) (activeTracker as Set<StoreSignal<unknown>>).add(this as StoreSignal<unknown>);
    return this._value;
  }
  set value(v: T) {
    this._value = v;
    this.flush();
  }
  peek(): T {
    return this._value;
  }
  set(v: T): void {
    this.value = v;
  }
  // 返回解绑函数(原 @preact/signals 语义;useSignals 清理 forEach((off) => off())——
  // 曾返回 {dispose} 对象 → 任何组件卸载即 "off is not a function" 整树崩溃)
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private flush(): void {
    for (const fn of [...this.listeners]) fn();
  }
}

/**
 * 自动订阅（原版 Dt=useSignals @preact/signals-react 等价）：
 * 本渲染内读到的每个 .value 都建立订阅 → 任一变更 force 重渲。
 * 粗粒度（组件级而非块级），语义与可见行为一致。
 */
export function useSignals(): void {
  const [, force] = useState(0);
  const seenRef = useRef<Set<StoreSignal<unknown>>>(new Set());
  const subsRef = useRef<Map<StoreSignal<unknown>, () => void> | null>(null);
  const fresh = new Set<StoreSignal<unknown>>();
  activeTracker = fresh;
  queueMicrotask(() => {
    if (activeTracker === fresh) activeTracker = null;
  });
  useLayoutEffect(() => {
    activeTracker = null;
    for (const sig of fresh) seenRef.current.add(sig);
    const subs = subsRef.current ?? (subsRef.current = new Map());
    for (const sig of seenRef.current) {
      if (!subs.has(sig)) subs.set(sig, sig.subscribe(() => force((n) => n + 1)));
    }
  });
  useEffect(
    () => () => {
      subsRef.current?.forEach((off) => off());
      subsRef.current = null;
    },
    [],
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 面板用量信号（原版 tv/UD @178173-178174、FV @178175-178177、iPe @178160、
 * BV @180211、z9 @178182、kWt @178191、Lk @178195 —— 模块级信号；
 * GFn/ZFn（components/SessionListPanel.tsx）渲染期直读 .value，
 * panel_usage_update / active_session_totals_update 推送经
 * createStores 内 onReverseRequest 落这两个信号）
 * ════════════════════════════════════════════════════════════════════ */

/** 面板用量窗口（iPe/jFn 读取面：utilization 必备、resetsAt 可缺省） */
export interface PanelUsageWindow {
  utilization: number;
  resetsAt?: number;
}

/** unifiedWindows 键面（iPe @178160 只拷贝这三个键） */
export interface PanelUsageWindows {
  five_hour?: PanelUsageWindow | null;
  seven_day?: PanelUsageWindow | null;
  seven_day_overage_included?: PanelUsageWindow | null;
}

/** tv @178173 —— panel_usage_update 聚合窗口（无数据 = null） */
export const panelUsage = new StoreSignal<PanelUsageWindows | null>(null);

/** UD @178174 —— active_session_totals_update 活动会话用量（无数据 = null） */
export const sessionTotals = new StoreSignal<UsageSessionData | null>(null);

/** FV @178175-178177 —— 鉴权身份变化时清空两个用量信号（qFt 挂载 effect 消费） */
export function clearPanelUsageSignals(): void {
  panelUsage.value = null;
  sessionTotals.value = null;
}

/** iPe @178160-178176 —— 三键合并：新键值 null → 删除已有键；新值缺 resetsAt
 *  而旧值有 → 保留旧值；无任何变更返回原引用；合并结果全空 → null */
function mergePanelUsageWindows(e: PanelUsageWindows | null, t: Record<string, unknown>): PanelUsageWindows | null {
  if (!t) return e;
  const n = { ...e } as Record<string, unknown>;
  let i = false;
  for (const o of ["five_hour", "seven_day", "seven_day_overage_included"]) {
    const r = t[o] as PanelUsageWindow | null | undefined;
    if (r === null) {
      if (n[o] !== undefined) {
        delete n[o];
        i = true;
      }
      continue;
    }
    if (!r || (r.resetsAt === undefined && (n[o] as PanelUsageWindow | undefined)?.resetsAt !== undefined)) continue;
    n[o] = r;
    i = true;
  }
  if (!i) return e;
  return Object.keys(n).length === 0 ? null : (n as PanelUsageWindows);
}

/** BV @180211-180212 —— panel_usage_update 落点（合并结果引用变了才写信号） */
function applyPanelUsageUpdate(e: Record<string, unknown> | null | undefined): void {
  const t = mergePanelUsageWindows(panelUsage.value, e as Record<string, unknown>);
  if (t !== panelUsage.value) panelUsage.value = t;
}

/** z9 @178182-178189 —— 鉴权用量身份：undefined 透传；null → null；
 *  authMethod==="3p" → "3p"；否则 email ?? undefined */
export function authUsageIdentity(e: Record<string, unknown> | null | undefined): string | null | undefined {
  if (e === undefined) return undefined;
  if (e === null) return null;
  if (e.authMethod === "3p") return "3p";
  return (e.email as string | undefined) ?? undefined;
}

/** kWt @178191 —— 双方均有定义且不同（undefined 不算变化） */
function usageIdentityChanged(e: string | null | undefined, t: string | null | undefined): boolean {
  return e !== undefined && e !== null && t !== undefined && e !== t;
}

/** Lk @178195-178203 —— 鉴权用量身份观察器：undefined 不记录、不触发 */
export class AuthUsageIdentityObserver {
  last: string | null | undefined = undefined;
  observe(e: string | null | undefined): boolean {
    const t = this.last;
    if (e !== undefined) this.last = e;
    return usageIdentityChanged(t, e);
  }
}

/* ════════════════════════════════════════════════════════════════════
 * 限流横幅链（原版 oje/yj/gfe/rje/RJt/LJt/NJt 族 @3695778-3876000 —— 模块级
 * 纯函数；状态面 frameRateLimitWarning/shownRateLimit/dismissedRateLimitKeys/
 * seenOverageStatus 在 createSessionObject 内，写面 = processFrame 的
 * rate_limit_event 分支 @3862366。审计 2026-11-21：还原侧信号链整段缺失。）
 * ════════════════════════════════════════════════════════════════════ */

/** RC @3422110 —— 反向推送重放/缓冲 TTL（15s） */
export const RC = 15000;

/** zC @3434330 —— loop 合成模型名占位（lastServedModel 写面排除） */
const LOOP_MODEL_NAME = "<synthetic>";

/** Xfe @3749892 —— 反馈禁用通知文案（openFeedbackDialog 拦截分支） */
const FEEDBACK_DISABLED_NOTICE = "Feedback is turned off by your organization's policy or this environment's settings.";

/** shownRateLimit 载荷（GVe 的 shown；ChatComposer.tsx RateLimitWarningData 同形状） */
export interface RateLimitWarningData {
  status: string;
  rateLimitType?: string;
  resetsAt?: number;
  overageStatus?: string;
  usageCreditOffer?: unknown;
  adminRequestOffer?: unknown;
  [k: string]: unknown;
}

/** _q @199747 —— 限额类型 → 文案（ChatComposer.tsx _q 同表） */
const RATE_LIMIT_TYPE_LABELS: Record<string, string> = {
  five_hour: "5-hour limit",
  seven_day: "weekly limit",
  seven_day_opus: "weekly Opus limit",
  seven_day_sonnet: "weekly Sonnet limit",
  seven_day_overage_included: "Fable limit",
  overage: "usage credit limit",
};

/** yj @3695778 —— 限流帧去重键 */
function rateLimitKey(e: { status?: unknown; rateLimitType?: unknown; resetsAt?: unknown }): string {
  return `${e.status}:${e.rateLimitType ?? ""}:${e.resetsAt ?? ""}`;
}
/** gfe @3695854 —— 键是否可 dismiss（非空 type/resetsAt 段） */
function rateLimitKeyDismissible(e: string): boolean {
  return !e.endsWith(":");
}
/** oje @3695893 —— rate_limit_event 处置：allowed→clear；已 dismiss→keep-hidden；否则 show */
function resolveRateLimitAction(e: Record<string, unknown>, dismissed: Set<string>): "clear" | "keep-hidden" | "show" {
  if (e.status === "allowed") return "clear";
  return dismissed.has(rateLimitKey(e)) ? "keep-hidden" : "show";
}
/** FKt @3695929 —— 已展示重置时间漂移阈值 */
const RATE_LIMIT_RESET_DRIFT_MS = 1800;
/** rje @3696003 —— 已展示窗口重置时间与 panelUsage 相差 ≥30 分钟时旧横幅作废 */
function rateLimitShownStale(e: RateLimitWarningData, t: PanelUsageWindows | null): boolean {
  if (!t || typeof e.resetsAt !== "number") return false;
  const n =
    e.rateLimitType === "five_hour" || e.rateLimitType === "seven_day" || e.rateLimitType === "seven_day_overage_included"
      ? (t as Record<string, PanelUsageWindow | null | undefined>)[e.rateLimitType]
      : undefined;
  return n?.resetsAt !== undefined && n.resetsAt - e.resetsAt >= RATE_LIMIT_RESET_DRIFT_MS;
}
/** w8 @3696817 —— claudeAiLimitsShown：非 3p 鉴权即显示限流横幅 */
function authShowsAiLimits(e: Record<string, unknown> | null | undefined): boolean {
  return e?.authMethod !== "3p";
}
/** M$ @3585620 / yWe @3585664 —— utilization → 百分数 */
function utilizationPercent(e: number): number {
  return Math.round(e * 1000) / 10;
}
function utilizationCapped(e: number): number {
  return Math.min(utilizationPercent(e), 100);
}
/** nWe @3581797 —— 低于该 utilization 不出警告 */
const RATE_LIMIT_WARN_THRESHOLD = 0.7;
/** Q9 @3581798 —— 横幅换行前缀 */
const RATE_LIMIT_NOTE_PREFIX = "\n";
/** oWe @3581843 —— admin ask 文案的实验门键 */
const RATE_LIMIT_ADMIN_ASK_GATE = "tengu_wise_bear_copy";
/** IJt @3872630 —— grace claim 窗口利用率阈值 */
const GRACE_CLAIM_THRESHOLD = 0.99;
/** LJt @3872639 —— usage grace 事实（双窗口高占用聚合） */
function resolveUsageLimitGraceClaim(e: Record<string, unknown>): { rateLimitType: string | null; resetsAt: number } | null {
  let t: { rateLimitType: string | null; resetsAt: number } | null = null;
  for (const n of ["five_hour", "seven_day"]) {
    const i = (e.unifiedWindows as Record<string, PanelUsageWindow | undefined> | undefined)?.[n];
    if (i === undefined || (i.utilization as number) < GRACE_CLAIM_THRESHOLD) continue;
    t = t === null ? { rateLimitType: n, resetsAt: i.resetsAt as number } : { rateLimitType: null, resetsAt: Math.max(t.resetsAt, i.resetsAt as number) };
  }
  if (t !== null) return t;
  return e.rateLimitType !== undefined && e.rateLimitType !== "overage" && e.resetsAt !== undefined
    ? { rateLimitType: e.rateLimitType as string, resetsAt: e.resetsAt as number }
    : null;
}
/** lj @189923 —— overage 是否可用（含警告态） */
function overageUsable(e: { overageStatus?: unknown }): boolean {
  return e.overageStatus === "allowed" || e.overageStatus === "allowed_warning";
}
/** RJt @3874368 —— overageStatus 记账（首次见到即缓存，后续帧回填） */
function trackOverageStatus(e: Record<string, unknown>, seen: Map<string, unknown>): unknown {
  const n = rateLimitKey(e);
  if (!rateLimitKeyDismissible(n)) return e.overageStatus;
  if (e.overageStatus !== undefined) {
    seen.set(n, e.overageStatus);
    return e.overageStatus;
  }
  return seen.get(n);
}
/** rWe @3581852 —— 限额类型 → settings note 键段 */
function rateLimitNoteKind(e: string): string | undefined {
  switch (e) {
    case "five_hour":
      return "session";
    case "seven_day":
      return "weekly";
    case "seven_day_opus":
    case "seven_day_sonnet":
    case "seven_day_overage_included":
      return "model";
    default:
      return;
  }
}
/** pue @3427550 —— 按码点截断 */
function truncateByCodePoint(e: string, t: number): string {
  if (e.length <= t) return e;
  const n: string[] = [];
  for (const i of e) {
    if (n.length >= t) break;
    n.push(i);
  }
  return n.join("");
}
/** Eqt/Iqt/Lqt @3657702 —— ANSI/Cf/控制字符清洗表（Jpe 前置） */
const NOTE_ANSI_RE = /(?:\u001B\[|\u009B)[^@-~]*[@-~]?|(?:\u001B[\]PX^_]|[\u0090\u0098\u009D-\u009F])[^\u0007\u001B\u009C]*(?:\u0007|\u001B\\|\u009C)?|\u001B[@-_]?/g;
const NOTE_CF_RE = /[\p{Cf}\p{Cs}]/gu;
const NOTE_CTRL_RE = /[\u001C-\u001F\u0084\u0085]/g;
/** fue @3428708 —— 折叠空白 */
function collapseNoteWhitespace(e: string): string {
  return e.replace(NOTE_ANSI_RE, "").replace(NOTE_CF_RE, "").replace(NOTE_CTRL_RE, " ").replace(/\s+/g, " ").trim();
}
/** Jpe @3657913 —— note 文案截断（≤400 码点） */
function truncateNote(e: string, t: number): string {
  return truncateByCodePoint(collapseNoteWhitespace(e), t).trimEnd();
}
/** _$t @3581860 —— note 对象标记 */
function noteHasOnlyIfUnusedReset(e: unknown): boolean {
  return typeof e === "object" && e !== null && Reflect.get(e, "only_if_unused_reset") === true;
}
/** sWe @3581868 —— settings note 提取（仅未用尽重置时跳过） */
function extractSettingNote(e: unknown, t: string, n: (v: string) => string | undefined, i?: boolean): string | undefined {
  if (typeof e !== "object" || e === null) return;
  if (noteHasOnlyIfUnusedReset(e) && i !== true) return;
  const o = Reflect.get(e, `note_${t}`);
  if (typeof o !== "string") return;
  const r = n(o);
  return r && !(r.endsWith("…") && !o.trimEnd().endsWith("…")) ? r : undefined;
}
/** DJt @3874709 —— overageDisabledReason → 文案 */
const OVERAGE_DISABLED_LABELS: Record<string, string> = {
  seat_tier_level_disabled: "Your seat type doesn't include usage credits",
  seat_tier_zero_credit_limit: "Your seat type doesn't include usage credits",
  member_level_disabled: "Your usage allocation has been disabled by your admin",
  member_zero_credit_limit: "Your usage allocation has been disabled by your admin",
  group_zero_credit_limit: "Your group's usage limit is set to $0",
};
/** AJt @3874524 —— 从 experimentGates 字符串提取 admin ask 文案 */
function extractAdminAsk(e: unknown, t: string): string | undefined {
  const n = rateLimitNoteKind(t);
  if (n === undefined || typeof e !== "string") return;
  try {
    return extractSettingNote(
      JSON.parse(e),
      n,
      (i) => {
        const o = truncateNote(i, 400);
        return o === "" || [...o].length > 200 ? undefined : o;
      },
    );
  } catch {
    return;
  }
}
/* $y @191002 —— 相对重置时间（"soon / at HH:MM / 日期 at HH:MM"）。完整实现
 * （含 pattern 档）在 ChatComposer.tsx:3114；本树 context.messageTimeDisplay
 * 恒 undefined → 仅走默认 preset "auto" 单档，故此处只移植该档。 */
const RESET_TIME_CACHE = new Map<string, Intl.DateTimeFormat>();
function resetTimeFormatter(options: Intl.DateTimeFormatOptions, timeZone?: string): Intl.DateTimeFormat {
  const merged = timeZone ? { ...options, timeZone } : options;
  const key = `en-US|${JSON.stringify(merged)}`;
  let f = RESET_TIME_CACHE.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", merged);
    RESET_TIME_CACHE.set(key, f);
  }
  return f;
}
function rateLimitResetsAtLabel(e: number, t: unknown, n = false): string {
  const i = e * 1000;
  if (Number.isNaN(new Date(i).getTime())) return "";
  const o = i - Date.now();
  if (o < 60000) return "soon";
  const timeZone = (t as { timeZone?: string } | undefined)?.timeZone;
  const time = resetTimeFormatter({ hour: "2-digit", minute: "2-digit", hourCycle: "h12" }, timeZone).format(new Date(i));
  if (o < 86400000 && !n) return `at ${time}`;
  const yearOptions = { weekday: "short", month: "short", day: "numeric" } as Intl.DateTimeFormatOptions;
  const sameYear = resetTimeFormatter({ year: "numeric", timeZone }).format(new Date(i)) === resetTimeFormatter({ year: "numeric", timeZone }).format(new Date());
  const date = resetTimeFormatter(sameYear ? yearOptions : { ...yearOptions, year: "numeric" }, timeZone).format(new Date(i));
  return `${date} at ${time}`;
}
/** NJt @3874747 —— 限流警告消息文案（rateLimitWarning 信号值） */
function buildRateLimitWarning(e: Record<string, unknown>, t: unknown, n: unknown): string | null {
  if (e.status === "allowed") return null;
  const label = e.rateLimitType ? (RATE_LIMIT_TYPE_LABELS[e.rateLimitType as string] ?? "usage limit") : "usage limit";
  const resets = e.resetsAt ? ` · resets ${rateLimitResetsAtLabel(e.resetsAt as number, n, e.rateLimitType !== "five_hour")}` : "";
  if (e.status === "rejected") {
    if (!e.rateLimitType) return null;
    const suffix =
      e.rateLimitType === "seven_day_overage_included" && overageUsable(e as { overageStatus?: unknown }) ? " · continue with usage credits" : "";
    const note =
      overageUsable(e as { overageStatus?: unknown }) || e.overageDisabledReason === "out_of_credits" || e.overageDisabledReason === "org_level_disabled_until"
        ? undefined
        : extractAdminAsk(t, e.rateLimitType as string);
    const noteBlock = note ? RATE_LIMIT_NOTE_PREFIX + note : "";
    if (e.adminRequestOffer !== undefined) {
      const disabled = e.overageDisabledReason === undefined ? undefined : OVERAGE_DISABLED_LABELS[e.overageDisabledReason as string];
      const h = (e.overageResetsAt as number | undefined) ?? (e.resetsAt as number | undefined);
      const p =
        e.rateLimitType !== "overage" && e.resetsAt
          ? ` · your ${label} resets ${rateLimitResetsAtLabel(e.resetsAt as number, n, e.rateLimitType !== "five_hour")}`
          : disabled === undefined && h
            ? ` · resets ${rateLimitResetsAtLabel(h as number, n, true)}`
            : "";
      return `${disabled ?? "You've hit your spend limit"}${p}${noteBlock}`;
    }
    return `You've hit your ${label}${resets}${suffix}${noteBlock}`;
  }
  if (e.utilization !== undefined && (e.utilization as number) < RATE_LIMIT_WARN_THRESHOLD) return null;
  const suffix = e.rateLimitType === "seven_day_overage_included" ? " · continue with usage credits" : "";
  const pct = e.utilization
    ? Math.floor(e.rateLimitType === "overage" ? utilizationPercent(e.utilization as number) : utilizationCapped(e.utilization as number))
    : undefined;
  if (pct) return `You've used ${pct}% of your ${label}${resets}${suffix}`;
  const a = e.surpassedThreshold;
  if (a !== undefined && (a as number) > 0 && (a as number) < 1)
    return `Over ${Math.floor(utilizationPercent(a as number))}% of your ${label} used${resets}${suffix}`;
  return `Approaching ${label}${resets}${suffix}`;
}

/* ════════════════════════════════════════════════════════════════════
 * 会话列表过滤（原版 RVt schema/rv/Rhe/xHe/k$ @3570227-3570310 —— 模块级
 * 纯函数；SessionList.tsx:544 DEFAULT_LIST_FILTER 同形状。store 侧不 import
 * SessionList.tsx（其反向依赖 ../store，避免运行期环）。审计 2026-11-21：
 * 还原侧 sessionListFilter 信号面整段缺失，过滤条件不持久化。）
 * ════════════════════════════════════════════════════════════════════ */

export interface SessionListFilterShape {
  activeOnly: boolean;
  statuses: string[];
  tabStates: string[];
}

/** Lhe/The @3570245 —— 合法枚举值 */
const SESSION_LIST_STATUS_VALUES = ["needs_input", "working", "completed"];
const SESSION_LIST_TAB_STATE_VALUES = ["open", "closed"];

/** rv @3570263 —— 默认过滤（SessionList.tsx:544 DEFAULT_LIST_FILTER 同形状） */
const SESSION_LIST_FILTER_DEFAULT: SessionListFilterShape = { activeOnly: false, statuses: [], tabStates: [] };

/** Rhe @3570268 —— 宿主回包归一：形状/枚举不合法整包回默认；成员去重 */
function normalizeSessionListFilter(e: unknown): SessionListFilterShape {
  const t = e as { activeOnly?: unknown; statuses?: unknown; tabStates?: unknown } | null | undefined;
  if (typeof t !== "object" || t === null) return { ...SESSION_LIST_FILTER_DEFAULT };
  if (typeof t.activeOnly !== "boolean" || !Array.isArray(t.statuses) || !Array.isArray(t.tabStates)) return { ...SESSION_LIST_FILTER_DEFAULT };
  if (!t.statuses.every((s) => SESSION_LIST_STATUS_VALUES.includes(s as never))) return { ...SESSION_LIST_FILTER_DEFAULT };
  if (!t.tabStates.every((s) => SESSION_LIST_TAB_STATE_VALUES.includes(s as never))) return { ...SESSION_LIST_FILTER_DEFAULT };
  return {
    activeOnly: t.activeOnly,
    statuses: [...new Set(t.statuses as string[])],
    tabStates: [...new Set(t.tabStates as string[])],
  };
}

/** xHe @3570297 —— #root dataset 种子（JSON 串）解析 */
function parseSessionListFilterSeed(e: string | undefined): SessionListFilterShape {
  if (!e) return { ...SESSION_LIST_FILTER_DEFAULT };
  let t: unknown;
  try {
    t = JSON.parse(e);
  } catch (n) {
    console.error("Failed to parse the session list filter seed:", n);
    return { ...SESSION_LIST_FILTER_DEFAULT };
  }
  return normalizeSessionListFilter(t);
}

/** k$ @3570310 —— 过滤是否非默认（非默认种子才采用） */
function sessionFilterIsCustomized(e: SessionListFilterShape): boolean {
  return e.activeOnly || e.statuses.length > 0 || e.tabStates.length > 0;
}

/* ════════════════════════════════════════════════════════════════════
 * 宿主无响应 watchdog（原 dAe @6017218 类 + rBn 计时臂 + sBn 来源过滤
 * @6019618；接线 = uAe ctor @6019728 probe getSessionListFilter。审计
 * 2026-11-21：还原侧无 watchdog，hostUnresponsive 恒 false。）
 * ════════════════════════════════════════════════════════════════════ */

/** rBn @6019618 —— setTimeout 计时臂 */
function armWithTimeout(e: () => void, t: number): () => void {
  const n = setTimeout(e, t);
  return () => clearTimeout(n);
}

/** dAe @6017218 —— idle→waiting→probing→unresponsive 状态机（1:1） */
export class HostLivenessWatchdog {
  phase: "idle" | "waiting" | "probing" | "unresponsive" = "idle";
  private cancelTimer: (() => void) | undefined;
  private probe: () => void;
  private onUnresponsiveChange: (unresponsive: boolean) => void;
  private silenceBeforeProbeMs: number;
  private probeTimeoutMs: number;
  private arm: (fn: () => void, ms: number) => () => void;
  constructor({
    probe,
    onUnresponsiveChange,
    silenceBeforeProbeMs = 15000,
    probeTimeoutMs = 75000,
    arm = armWithTimeout,
  }: {
    probe: () => void;
    onUnresponsiveChange: (unresponsive: boolean) => void;
    silenceBeforeProbeMs?: number;
    probeTimeoutMs?: number;
    arm?: (fn: () => void, ms: number) => () => void;
  }) {
    this.probe = probe;
    this.onUnresponsiveChange = onUnresponsiveChange;
    this.silenceBeforeProbeMs = silenceBeforeProbeMs;
    this.probeTimeoutMs = probeTimeoutMs;
    this.arm = arm;
  }
  messageSent(): void {
    if (this.phase !== "idle") return;
    this.phase = "waiting";
    this.cancelTimer = this.arm(this.onSilence, this.silenceBeforeProbeMs);
  }
  messageReceived(): void {
    this.cancelTimer?.();
    this.cancelTimer = undefined;
    const e = this.phase === "unresponsive";
    this.phase = "idle";
    if (e) this.onUnresponsiveChange(false);
  }
  private onSilence = (): void => {
    this.phase = "probing";
    this.cancelTimer = this.arm(this.onProbeTimeout, this.probeTimeoutMs);
    this.probe();
  };
  private onProbeTimeout = (): void => {
    this.cancelTimer = undefined;
    this.phase = "unresponsive";
    this.onUnresponsiveChange(true);
  };
}

/** sBn @6019618 —— 来源窗口是否在自身窗口链上（webview 子 iframe 消息不计入存活） */
function isSourceWithinWindow(e: MessageEvent["source"]): boolean {
  const root = e !== null && typeof e === "object" && "parent" in e ? (e as Window) : null;
  let t = root;
  while (t !== null && t.parent !== t) if ((t = t.parent) === window || t === null) return true;
  return false;
}

/* ════════════════════════════════════════════════════════════════════
 * uue @3425452 —— TTL 缓冲发射器（boot @6019660 `new uue(RC,(D)=>D!=="")`：
 * at-mention 无订阅者时缓冲，订阅瞬间回放 ≤bufferTtlMs 条目。ConnSignal
 * 形状兼容（value/peek/set/subscribe）。审计 2026-11-21：还原侧 at-mention
 * 推送零消费者且无缓冲，晚挂载消费者错过推送。）
 * ════════════════════════════════════════════════════════════════════ */
export class UueSignal<T> {
  private listeners = new Set<(value: T) => void>();
  private pending: Array<{ data: T; at: number }> = [];
  private current: T;
  constructor(
    private bufferTtlMs: number,
    private shouldBuffer: ((v: T) => boolean) | undefined,
    initial: T,
  ) {
    this.current = initial;
  }
  get value(): T {
    return this.current;
  }
  peek(): T {
    return this.current;
  }
  set(next: T): void {
    this.current = next;
    if (this.listeners.size === 0) {
      if (this.shouldBuffer === undefined || this.shouldBuffer(next)) this.pending.push({ data: next, at: Date.now() });
      return;
    }
    for (const fn of [...this.listeners]) fn(next);
  }
  subscribe(fn: (value: T) => void): () => void {
    this.listeners.add(fn);
    const now = Date.now();
    for (const { data, at } of this.pending.splice(0)) if (now - at <= this.bufferTtlMs) fn(data);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

/* bfe @3696069 —— 选区深比较（applySelectionUpdate/dismissedSelection 消费） */
function selectionEquals(e: unknown, t: unknown): boolean {
  if (e === t) return true;
  if (!e || !t) return false;
  const a = e as Record<string, unknown>;
  const b = t as Record<string, unknown>;
  return (
    a.filePath === b.filePath &&
    a.startLine === b.startLine &&
    a.endLine === b.endLine &&
    a.startColumn === b.startColumn &&
    a.endColumn === b.endColumn &&
    a.selectedText === b.selectedText
  );
}

/* ── 折叠面板分区（原 QWt/JWt/Tue/GPe/ZPe @180384-180408 —— collapsedPanelSections
 *    信号（SessionsStore）的校验/种子/切换三个纯函数） ── */

/** QWt @180384 —— 合法分区名全集 */
const PANEL_SECTIONS = ["usage", "sessions"] as const;

/** JWt @180388 —— 分区名合法性 */
function isPanelSection(e: unknown): boolean {
  return (PANEL_SECTIONS as readonly unknown[]).includes(e);
}

/** Tue @180390-180396 —— 宿主 sections 列表校验：非数组 → []；逐项合法且去重 */
function normalizeCollapsedPanelSections(e: unknown): string[] {
  if (!Array.isArray(e)) return [];
  const t: string[] = [];
  for (const n of e) if (isPanelSection(n) && !t.includes(n as string)) t.push(n as string);
  return t;
}

/** 原 Ok @185741 —— 会话分区折叠态缺省（ungrouped 展开、archived 折叠） */
const SESSION_SECTION_COLLAPSE_DEFAULT = { ungroupedCollapsed: false, archivedCollapsed: true };
/** 原 THe @185742-185748 —— 宿主 sectionCollapseState 归一：非对象 → 缺省；
 *  逐键布尔校验、缺键落缺省（listSessionGroups 采纳面 @200518）。 */
function normalizeSectionCollapseState(e: unknown): { ungroupedCollapsed: boolean; archivedCollapsed: boolean } {
  if (!e || typeof e !== "object") return { ...SESSION_SECTION_COLLAPSE_DEFAULT };
  const { ungroupedCollapsed: t, archivedCollapsed: n } = e as Record<string, unknown>;
  return {
    ungroupedCollapsed: typeof t === "boolean" ? t : SESSION_SECTION_COLLAPSE_DEFAULT.ungroupedCollapsed,
    archivedCollapsed: typeof n === "boolean" ? n : SESSION_SECTION_COLLAPSE_DEFAULT.archivedCollapsed,
  };
}

/** 原 RHe @185750-185756 —— updateSessionSectionCollapseState 入参归一：仅收布尔键 */
function normalizeSessionSectionCollapsePatch(e: unknown): { ungroupedCollapsed?: boolean; archivedCollapsed?: boolean } {
  if (!e || typeof e !== "object") return {};
  const { ungroupedCollapsed: t, archivedCollapsed: n } = e as Record<string, unknown>;
  const out: { ungroupedCollapsed?: boolean; archivedCollapsed?: boolean } = {};
  if (typeof t === "boolean") out.ungroupedCollapsed = t;
  if (typeof n === "boolean") out.archivedCollapsed = n;
  return out;
}

/** 原 hN @185829-185843 —— 组内会话剪枝：按 id 集滤 sessionIds；无命中 → null（不写） */
function pruneSessionGroups(
  groups: Array<Record<string, unknown>>,
  ids: Set<string>,
): Array<Record<string, unknown>> | null {
  if (ids.size === 0) return null;
  let changed = false;
  const next = groups.map((group) => {
    const list = (group.sessionIds as string[] | undefined) ?? [];
    const kept = list.filter((id) => !ids.has(id));
    if (kept.length === list.length) return group;
    changed = true;
    return { ...group, sessionIds: kept };
  });
  return changed ? next : null;
}

// 原体 z9n/Ese @269819-269823：拼写检查宿主面钩子（模块级缓存，原 bundle 全程仅
// 声明处赋 null——压缩原体 @5244598-5244602 实证）→ Ese()===null → spellcheckEnabled
// getter 恒 false（@269944-269947）。按原体留变量保语义（赋值面原版即不存在）。
let spellcheckSurfaceHostElement: unknown = null;
function spellcheckSurfaceHost(): unknown {
  return spellcheckSurfaceHostElement;
}

/** GPe @180398-180408 —— #root dataset 种子（JSON 串）解析；解析失败报错回 [] */
function parseCollapsedPanelSectionsSeed(e: string | undefined): string[] {
  if (!e) return [];
  let t: unknown;
  try {
    t = JSON.parse(e);
  } catch (n) {
    console.error("Failed to parse the collapsed panel sections seed:", n);
    return [];
  }
  return normalizeCollapsedPanelSections(t);
}

/** ZPe @180403-180408 —— 单分区切换：collapsed → 追加（已在则原引用）；展开 → 剔除 */
function toggleCollapsedPanelSection(e: string[], t: { section: string; collapsed: boolean }): string[] {
  if (t.collapsed) return e.includes(t.section) ? e : [...e, t.section];
  return e.filter((n) => n !== t.section);
}

/* ════════════════════════════════════════════════════════════════════
 * 行工厂（原版 Rp/ca/Wy/Hy @186510-186900）
 * ════════════════════════════════════════════════════════════════════ */

type RowBlock = ChatMessage["content"][number];

interface ToolResultBox {
  value?: unknown;
}

/**
 * makeBlock —— 原体 ca 块实例 @186724-186739：每个块构造即带三个信号 getter
 * （toolResultSignal=Le() @186726 / progressSignal=Le([]) @186727 /
 * questionReplaySignal=Le() @186728，getter 名 toolResult/progress/questionReplay
 * @186747/@186782/@186760）。还原树行是纯对象 → 以信号盒 {value} 形状产出缺省
 * （ToolCard.tsx O9n 线已改原体直接访问、无可选链 → 三属性必须恒存在，否则每个
 * 工具卡渲染即 TypeError）。toolResult 回填（appendFrame setToolResult 等价路径）
 * 以 {value:块} 覆盖同一属性。 */
function makeBlock(content: RowBlock["content"], opts: { partial?: boolean; toolResult?: ToolResultBox } = {}): RowBlock {
  // 原 ca @186726-186728 三信号缺省：toolResult=Le()→{value:undefined}、
  // progress=Le([])→{value:[]}、questionReplay=Le()→{value:undefined}。
  // ChatMessage 块型（MessageRow.tsx,他代理文件）未声明 progress/questionReplay
  // → 经 Record 构造后窄化回 RowBlock（运行时三属性恒在）。
  const block: Record<string, unknown> = {
    key: String(Math.random()),
    isPartial: opts.partial,
    toolResult: opts.toolResult ?? { value: undefined },
    progress: { value: [] },
    questionReplay: { value: undefined },
    content,
  };
  return block as RowBlock;
}

function isEmptyRow(row: ChatMessage): boolean {
  if (row.type === "meta" || row.type === "compact" || row.type === "refusal_fallback") return false;
  if (row.content.length === 0) return true;
  const kinds = row.content.map((b) => b.content.type);
  return (
    kinds.every((k) => k === "tool_result") ||
    kinds.every((k) => k === "tool_use" && row.content.every((b) => b.isPartial === true)) ||
    kinds.every((k) => k === "text" && !(b0text(row) ?? "").trim())
  );
}
function b0text(row: ChatMessage): string | undefined {
  const b = row.content.find((x) => x.content.type === "text");
  return b && b.content.type === "text" ? ((b.content as { text?: string }).text ?? undefined) : undefined;
}

/** Wy @186528 —— SDK frame → 行（tool_result-only user frame 亦产行，由 z8 决定不入列表） */
function rowFromFrame(
  frame: Record<string, unknown>,
  opts: { foldedIntoTurn?: boolean; agentSender?: string; hiddenFromChat?: boolean } = {},
): ChatMessage | undefined {
  const type = frame.type as string;
  if (type !== "user" && type !== "assistant") return undefined;
  const message = (frame.message ?? {}) as { content?: unknown; id?: string; model?: string };
  const LOOP_MODEL = "<synthetic>"; // 原版 zC：loop 合成模型名占位
  const parentToolUseId = type === "user" ? (frame.parent_tool_use_id ?? null) : null;
  const origin = type === "user" ? (frame.origin ?? undefined) : undefined;
  const isSynthetic =
    type === "user" ? ((frame.isSynthetic as boolean | undefined) ?? (frame.is_meta === true && frame.origin != null ? true : undefined)) : undefined;
  const notAPrompt =
    type === "user" && (frame.is_meta === true || frame.isCompletedLocalCommand === true);
  const interruptedByShutdown = type === "user" && frame.interruptedByShutdown === true;
  const narrationHint = type === "assistant" && "narration_hint" in frame ? (frame.narration_hint as string) : undefined;
  const hiddenHint = narrationHint === "hidden" || narrationHint === "faint" ? narrationHint : undefined;
  const rawContent = message.content;
  const content: RowBlock[] =
    typeof rawContent === "string"
      ? [makeBlock({ type: "text", text: rawContent })]
      : Array.isArray(rawContent)
        ? (rawContent as Array<Record<string, unknown>>)
            .filter((p) => p.type !== "fallback")
            .map((p) => makeBlock(p as RowBlock["content"]))
        : [];
  const model = type === "assistant" && message.model && message.model !== LOOP_MODEL ? (message.model as string) : undefined;
  const timestamp = frame.timestamp as string | undefined;
  const row: ChatMessage & Record<string, unknown> = {
    type: type as ChatMessage["type"],
    uuid: (frame.uuid as string | undefined) ?? undefined,
    origin,
    isSynthetic,
    parentToolUseId: (parentToolUseId as string | null | undefined) ?? undefined,
    sdkParentToolUseId: frame.parent_tool_use_id ?? null,
    hiddenFromChat: opts.hiddenFromChat ?? false,
    foldedIntoTurn: opts.foldedIntoTurn ?? false,
    agentSender: opts.agentSender,
    betaMessageId: type === "assistant" ? message.id : undefined,
    notAPrompt: notAPrompt === true,
    interruptedByShutdown,
    model,
    createdAt: timestamp !== undefined ? (Number.isNaN(Date.parse(timestamp)) ? undefined : Date.parse(timestamp)) : undefined,
    commandPlugin: type === "assistant" ? ((frame.local_command_run as Record<string, unknown> | undefined)?.plugin) : undefined,
    content,
    get isEmpty() {
      return isEmptyRow(row);
    },
  };
  return row;
}

/** Hy @186510 —— meta 行（系统提示/通知） */
function metaRow(text: string, awayFromPrompt = false): ChatMessage {
  const row: ChatMessage & Record<string, unknown> = {
    type: "meta",
    uuid: globalThis.crypto.randomUUID(),
    statusAwayFromPrompt: awayFromPrompt,
    content: [makeBlock({ type: "text", text })],
    get isEmpty() {
      return isEmptyRow(row);
    },
  };
  return row;
}

/** Kfe —— 按 tool_use_id 定位行+块（tool_result 回填目标） */
function findToolBlock(
  rows: ChatMessage[],
  toolUseId: string,
): { row: ChatMessage & Record<string, unknown>; block: RowBlock; rowIdx: number; blockIdx: number } | undefined {
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    const rec = rows[rowIdx] as ChatMessage & Record<string, unknown>;
    for (let blockIdx = 0; blockIdx < rec.content.length; blockIdx++) {
      const block = rec.content[blockIdx];
      if (block.content.type === "tool_use" && (block.content as { id?: string }).id === toolUseId) {
        return { row: rec, block, rowIdx, blockIdx };
      }
    }
  }
  return undefined;
}

/** Q$ @189xxx —— toolUseId → 所在行的父工具 id（sdkParentToolUseId 优先） */
function parentToolUseOf(rows: ChatMessage[], toolUseId: string): string | undefined {
  const hit = findToolBlock(rows, toolUseId);
  if (hit === undefined) return undefined;
  const rec = hit.row as unknown as { sdkParentToolUseId?: string | null; parentToolUseId?: string | null };
  return rec.sdkParentToolUseId !== undefined && rec.sdkParentToolUseId !== null ? rec.sdkParentToolUseId : (rec.parentToolUseId ?? undefined);
}

/** z8 @199688 —— 追加/替换（tool_result 回填 + assistant 按 uuid/betaMessageId 原位替换） */
function appendFrame(rows: ChatMessage[], frame: Record<string, unknown>): ChatMessage[] {
  const next = [...rows];
  if (frame.type === "user" && Array.isArray(frame.message && (frame.message as Record<string, unknown>).content)) {
    const content = (frame.message as { content: Array<Record<string, unknown>> }).content;
    for (const block of content) {
      if (block.type !== "tool_result") continue;
      const hit = findToolBlock(next, block.tool_use_id as string);
      if (hit) {
        // 不可变替换(原版 setToolResult 走信号——此处 plain 对象,mutation 对
        // memo 化行组件不可见 → OUT 行永不出现;新身份强制重渲染)
        // 原 ca 三信号面 @186726-186728 回填路径同样保全:spread 不拷原型
        // getter(ca 实例行经此回填时丢三属性)→ 显式保留既有引用/缺省
        // (O9n 线 ToolCard 原体直接访问 toolResult/progress/questionReplay 不抛)
        const oldBlock = hit.block as RowBlock & { progress?: unknown; questionReplay?: unknown };
        const newBlock = {
          ...oldBlock,
          toolResult: { value: block },
          progress: oldBlock.progress ?? { value: [] },
          questionReplay: oldBlock.questionReplay ?? { value: undefined },
        } as RowBlock;
        const newContent = hit.row.content.map((b, i) => (i === hit.blockIdx ? newBlock : b));
        next[hit.rowIdx] = { ...hit.row, content: newContent };
      }
    }
    // tool_result-only user frame 不入列表（原版 z8：仅回填）
    const nonResult = content.filter((b) => b.type !== "tool_result");
    if (nonResult.length === 0) return next;
  }
  const row = rowFromFrame(frame);
  if (!row || row.content.length === 0) return next;

  // ① 通用 uuid 去重/原位更新（user / assistant 均覆盖；解决 CLI 回传 user 帧导致双气泡）
  if (row.uuid !== undefined) {
    const idx = next.findIndex((r) => r.uuid === row.uuid);
    if (idx !== -1) {
      next[idx] = row;
      return next;
    }
  }

  // ② assistant betaMessageId 兜底匹配（当 row.uuid 未定义时）
  if (frame.type === "assistant") {
    const byBeta = next.findIndex(
      (r) =>
        (r as ChatMessage & Record<string, unknown>).betaMessageId === (row as ChatMessage & Record<string, unknown>).betaMessageId &&
        r.uuid === undefined &&
        (r.content[0]?.content.type ?? "") === (row.content[0]?.content.type ?? ""),
    );
    if (byBeta !== -1) {
      next[byBeta] = row;
      return next;
    }
  }

  // ③ user 普通文本消息内容比对去重（防止 CLI 回传时丢弃 uuid 或另起新 uuid 导致的重复气泡）
  if (frame.type === "user" && !row.parentToolUseId && !row.isSynthetic && !row.notAPrompt) {
    const rowText = b0text(row)?.trim();
    // 倒序寻找本会话中最近一条普通用户提示行（当前回合对应行，忽略中途已到达的 assistant 思考/回复帧）
    for (let i = next.length - 1; i >= 0; i--) {
      const item = next[i];
      if (item.type === "user" && !item.parentToolUseId && !item.isSynthetic && !item.notAPrompt) {
        const itemText = b0text(item)?.trim();
        if (itemText === rowText || !rowText) {
          row.uuid = row.uuid ?? item.uuid;
          if (row.createdAt === undefined && item.createdAt !== undefined) {
            row.createdAt = item.createdAt;
          }
          next[i] = row;
          return next;
        }
        break;
      }
    }
  }

  next.push(row);
  return next;
}

/* ── mainAgentCalls 数据管道（原体 cVe/EJt 族）────────────────────────── */
// 原体 By @186340 / E0 @186342 / zy @186347 —— send/agent 工具名
const MAIN_AGENT_SEND_TOOL = "SendMessage";
const MAIN_AGENT_AGENT_TOOLS = ["Agent", "Task"];
// 原体 aje @191734 —— plugin hook 投递占位文案（delivered 判定排除）
const MAIN_AGENT_PLUGIN_HOOK_NOTICE = "Delivered by a plugin hook; nothing else was sent.";

/** 原 cVe @188948-188965 —— assistant 帧 message.content → mainAgentCalls 登记行：
 *  Agent/Task tool_use → {id,tool:"agent",name}；SendMessage tool_use（to/message
 *  皆 string）→ {id,tool:"send",to,message,delivered:false}。消费面 wLt @273361
 *  （SubagentTranscript recordBase）：agent 行登记 name→id，delivered send 行按
 *  to（taskId 或经 name 映射的 toolUseId）投递 message。 */
export function extractMainAgentCallRows(content: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(content)) return [];
  const rows: Array<Record<string, unknown>> = [];
  for (const block of content as Array<Record<string, unknown>>) {
    if (block.type !== "tool_use" || !("id" in block) || !("name" in block)) continue;
    const { id, name } = block as { id: unknown; name: unknown };
    const input = "input" in block ? block.input : undefined;
    if (typeof id !== "string" || typeof input !== "object" || input === null) continue;
    if (MAIN_AGENT_AGENT_TOOLS.includes(name as string)) {
      rows.push({
        id,
        tool: "agent",
        name: "name" in input && typeof (input as Record<string, unknown>).name === "string" ? (input as Record<string, unknown>).name : undefined,
      });
      continue;
    }
    if (
      name === MAIN_AGENT_SEND_TOOL &&
      "to" in input &&
      typeof (input as Record<string, unknown>).to === "string" &&
      "message" in input &&
      typeof (input as Record<string, unknown>).message === "string"
    ) {
      rows.push({ id, tool: "send", to: (input as Record<string, unknown>).to, message: (input as Record<string, unknown>).message, delivered: false });
    }
  }
  return rows;
}

/** 原 EJt @199664-199684 —— tool_result 块 → SendMessage 投递确认判定：
 *  is_error===true → false；content（串或 {type:"text",text} 块数组）串接后取
 *  首行 JSON 解析；success===true 且 message !== plugin hook 占位文案 → true。
 *  原 SJt/kJt zod 形 @199662-199663 以手写收窄等价。 */
export function isMainAgentSendDelivered(block: unknown): boolean {
  if (typeof block !== "object" || block === null) return false;
  const rec = block as Record<string, unknown>;
  if (rec.is_error === true) return false;
  const content = "content" in rec ? rec.content : undefined;
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? (content as Array<unknown>)
            .flatMap((part) =>
              typeof part === "object" && part !== null && (part as Record<string, unknown>).type === "text" && typeof (part as Record<string, unknown>).text === "string"
                ? [(part as { text: string }).text]
                : [],
            )
            .join("\n")
        : "";
  const firstNewline = text.indexOf("\n");
  let parsed: unknown;
  try {
    parsed = JSON.parse(firstNewline === -1 ? text : text.slice(0, firstNewline));
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null) return false;
  const obj = parsed as Record<string, unknown>;
  return obj.success === true && obj.message !== MAIN_AGENT_PLUGIN_HOOK_NOTICE;
}

/* ── rowsFromFrames 状态累加（原体 SLt @273404 状态半 + 其依赖闭包）────────
 * ⑤ 原体 XIe @273644-273682 逐帧经 SLt 分类并跨增量加载持久化累加器
 * {nextSend, promptSeen, forkFrameSeen}。还原树 rowsFromFrames 此前只回传
 * rows（SubagentTranscript.tsx 本地 vW/XIe 垫 dummy state）。本节按原体移植
 * **状态半**：对 state 有影响的分支（coordinator/KWe 剥包裹、Kk 中断文案直通、
 * bEn prompt 等价、fork 样板首帧）逐字 1:1；d8(peerMessage)/ac(taskNotification)
 * 两个**不触碰状态**的早退分支解析器（SN/CN/d8 重型解析族）未随管线移植
 * —— 其帧落 fallback 分支，状态偏差仅在帧文本恰与 agent prompt 相等这一病态
 * 场景才会显现（deferred 如实挂账）。行整形（labeled/hidden/left out 的行
 * 重建 vLt 族）仍归消费侧 NLt，rows 输出保持既有 appendFrame 折叠不变。 */

/** 原体 XIe 累加器 @273676 {nextSend:0,promptSeen:!1}（forkFrameSeen 增量位） */
export interface RowsFromFramesState {
  nextSend?: number;
  promptSeen?: boolean;
  forkFrameSeen?: boolean;
}
/** 原体 NLt record 参（jRt @278486 L = {mainSends, prompt, forked}） */
export interface RowsFromFramesRecord {
  mainSends?: unknown[];
  prompt?: unknown;
  forked?: boolean;
}

// 原体 Uk @186102 "fork-boilerplate" / Ghe @186103 "Your directive: "
const FORK_TAG = "fork-boilerplate";
const FORK_DIRECTIVE_LEAD = "Your directive: ";
// 原体 q$t @186899 + ape/lpe @186905-186907 —— 协调者消息包裹头尾
const COORDINATOR_LEAD = "The coordinator sent a message while you were working:\n";
const COORDINATOR_TAIL = "\n\nAddress this before completing your current task.";
// 原体 Kk @187454 —— 字面中断文案 → plain 直通（无状态副作用）
const INTERRUPT_TEXTS: Record<string, string> = {
  "[Request interrupted by user]": "Interrupted",
  "[Request interrupted by user for tool use]": "Tool interrupted",
};
// 原体 KWt @178733 —— Ay 归一时需转义的不可见方向字符
const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
// 原体 Lt @178734（bEn 调用面恒字符串：Ay 的字符串分支）
function normalizeForCompare(e: string): string {
  return e.replace(BIDI_CONTROLS, (ch) => `\\u${(ch.codePointAt(0) as number).toString(16).toUpperCase().padStart(4, "0")}`);
}
// 原体 V7 @273629 / jIe @273637 —— JSON 字符串化（循环结构兜底，深度上限 64）
const SERIALIZE_DEPTH_LIMIT = 64;
const SERIALIZE_DEPTH_EXCEEDED = "[Object]";
function serializeLoose(e: unknown, depth = 0): string {
  if (typeof e !== "object" || e === null) return JSON.stringify(e) ?? "null";
  if (depth >= SERIALIZE_DEPTH_LIMIT) return SERIALIZE_DEPTH_EXCEEDED;
  if (Array.isArray(e)) return `[${e.map((i) => serializeLoose(i, depth + 1)).join(",")}]`;
  return `{${Object.entries(e)
    .map(([key, val]) => `${JSON.stringify(key)}:${serializeLoose(val, depth + 1)}`)
    .join(",")}}`;
}
function stringifyLoose(e: unknown): string {
  try {
    return JSON.stringify(e) ?? String(e);
  } catch {
    return serializeLoose(e, 0);
  }
}
// 原体 mEn @273352-273371 —— fork 样板包裹（t 为空串或 FORK_WORKFLOW_EXCEPTION 注记）
function forkBoilerplateWrapped(e: string, note: string): string {
  return `<${FORK_TAG}>
You are a worker fork. The transcript above is the parent's history — inherited reference, not your situation. You are NOT a continuation of that agent. Execute ONE directive, then stop.

Hard rules:
- Do NOT spawn subagents with the Agent tool. The "default to forking" guidance is for the parent; you ARE the fork, execute directly.${note}
- One shot: report once and stop. No follow-up questions, no proposed next steps, no waiting for the user.

Guidelines (your directive may override any of these):
- Stay in scope. Other forks may be handling adjacent work; if you spot something outside your directive, note it in a sentence and move on.
- Open with one line restating your task, so the parent can spot scope drift at a glance.
- Be concise — as short as the answer allows, no shorter. Plain text, no preamble, no meta-commentary.
- If you committed changes, list the paths and commit hashes in your report.
</${FORK_TAG}>

${FORK_DIRECTIVE_LEAD}${e}`;
}
// 原体 uLt @273373-273380 —— 按样板变体回提 directive
function unwrapForkDirective(e: string, variants: readonly string[]): string | undefined {
  const marker = `</${FORK_TAG}>\n\n${FORK_DIRECTIVE_LEAD}`;
  const idx = e.indexOf(marker);
  if (idx === -1) return;
  const rest = e.slice(idx + marker.length);
  return variants.some((variant) => e === forkBoilerplateWrapped(rest, variant)) ? rest : undefined;
}
// 原体 hLt @273376 恒 null → gEn @273397 = [""]（异常变体不可达，照原体留空态）
const FORK_BOILERPLATE_VARIANTS = [""];
/** 原 bEn @273383-273401 —— prompt 等价 / fork directive 回提 */
function matchPromptText(e: string, t: { prompt: unknown; forked: boolean }): string | undefined {
  const normalized = normalizeForCompare(e);
  if (typeof t.prompt !== "string") return undefined; // 原 Lt(非串 prompt)→ n===i 恒 false、uLt 回提亦 false
  const target = normalizeForCompare(t.prompt);
  if (normalized === target) return e;
  return t.forked && unwrapForkDirective(normalized, FORK_BOILERPLATE_VARIANTS) === target ? (t.prompt as string) : undefined;
}
/** 原 KWe @186921-186925 —— 协调者包裹剥离（ape/lpe @186905-186907） */
function unwrapCoordinatorMessage(e: string): string | undefined {
  return e.length >= COORDINATOR_LEAD.length + COORDINATOR_TAIL.length && e.startsWith(COORDINATOR_LEAD) && e.endsWith(COORDINATOR_TAIL)
    ? e.slice(COORDINATOR_LEAD.length, e.length - COORDINATOR_TAIL.length)
    : undefined;
}
/** 原 gLt @273543-273551 —— message → 块数组（串/数组/其余 V7 兜底） */
function frameContentBlocks(message: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  const content = message?.content;
  if (content === undefined || content === null) return [];
  if (typeof content === "string") return [{ type: "text", text: content }];
  if (Array.isArray(content)) return content as Array<Record<string, unknown>>;
  return [{ type: "text", text: stringifyLoose(content) }];
}
/** 原 Qse @273569 —— 块形判定（对象 + string type） */
function isShapedBlock(e: unknown): e is Record<string, unknown> {
  return typeof e === "object" && e !== null && "type" in e && typeof (e as Record<string, unknown>).type === "string";
}
/** 原 $Ie @273553-273567 —— text 块且除 type 外仅 text:null|undefined */
function isEmptyTextBlock(e: unknown): boolean {
  if (!isShapedBlock(e)) return false;
  if ((e as Record<string, unknown>).type !== "text") return false;
  return Object.entries(e as Record<string, unknown>).every(([key, value]) => key === "type" || (key === "text" && value == null));
}
/** 原 ILt @273496-273502 —— 剔 tool_result 与空/whitespace 文本块 */
function keepRestBlocks(blocks: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return blocks.filter(
    (block) =>
      block.type !== "tool_result" &&
      !(block.type === "text" && (typeof block.text !== "string" || (block.text as string).trim() === "")),
  );
}
/** 原体 XIe user 分支块归一 @273696-273698：Qse 块按型保真，其余 V7 文本化 */
function normalizeUserBlocks(blocks: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return blocks.map((block) =>
    isShapedBlock(block) && (block.type !== "text" || typeof block.text === "string" || isEmptyTextBlock(block))
      ? block
      : { type: "text", text: stringifyLoose(block) },
  );
}
/** 原 SLt @273404-273449 状态半 —— 返回分类 kind（行整形归消费侧 NLt/vLt） */
function classifyUserFrameState(
  frame: { queued: boolean; stamped: boolean; origin: unknown; text: string | undefined },
  record: RowsFromFramesRecord,
  state: RowsFromFramesState,
): "sender-less" | "labeled" | "left out" | "hidden" | "plain" | "notice" {
  const { queued, stamped, origin, text: singleText } = frame;
  const originRec = origin as { kind?: string; plugin?: unknown } | undefined;
  if (originRec?.kind === "coordinator" && originRec.plugin === undefined) {
    const h = singleText === undefined ? undefined : queued ? singleText : unwrapCoordinatorMessage(singleText);
    const mainSends = (record.mainSends as string[] | undefined) ?? [];
    const p = h === undefined ? -1 : mainSends.indexOf(h, state.nextSend ?? 0);
    if (h !== undefined && p !== -1) {
      state.nextSend = p + 1;
      return "labeled";
    }
    return "sender-less";
  }
  const human = originRec?.kind === "human";
  if (stamped && !human) return queued ? "left out" : "hidden";
  if (!human && singleText !== undefined && Object.hasOwn(INTERRUPT_TEXTS, singleText)) return "plain";
  // （原体 d8/ac 两个早退分支未移植——不触碰状态，偏差面见小节头注）
  if (!human && state.promptSeen !== true && record.prompt !== undefined && singleText !== undefined) {
    if (matchPromptText(singleText, { prompt: record.prompt, forked: record.forked === true }) !== undefined) {
      state.promptSeen = true;
      return "plain";
    }
  }
  const forkFrame =
    record.forked === true &&
    !human &&
    state.promptSeen !== true &&
    state.forkFrameSeen !== true &&
    singleText?.startsWith(`<${FORK_TAG}>`) === true;
  if (forkFrame) state.forkFrameSeen = true;
  return "sender-less";
}

/**
 * rowsFromFrames —— 原 `vW`/`XIe`（@5318701/@5318741）：把一串会话帧折成行。
 * 子代理 transcript 的磁盘帧与主会话帧同构，所以直接复用 `appendFrame`。
 * `base` 是已建好的行（增量续传时传入）。
 *
 * ⑤ 状态出参（原体 XIe @273644-273682）：调用方传 `opts.state`（可空对象，本函数
 * 就地累积，跨增量加载持久化）即启用 SLt 状态半（`opts.record` 缺省 {}）；
 * **不传则行为与旧签名逐字节一致**（appendFrame 折叠，默认调用形态不变）。
 * rows 输出两种形态一致（行整形 vLt 族仍归消费侧 NLt）。
 */
export function rowsFromFrames(
  frames: readonly unknown[],
  base: ChatMessage[] = [],
  opts?: { state?: RowsFromFramesState; record?: RowsFromFramesRecord },
): ChatMessage[] {
  let rows = [...base];
  const state = opts?.state;
  const record: RowsFromFramesRecord = opts?.record ?? {};
  for (const frame of frames) {
    if (typeof frame !== "object" || frame === null) continue;
    const rec = frame as Record<string, unknown>;
    if (state !== undefined && rec.type === "user") {
      // 原体 XIe user 分支 @273695-273703：块归一 → ILt 过滤 → rest 空则跳过
      // SLt（无状态副作用）→ queued/isQueuedCommand===!0、stamped/isSynthetic 真值
      // 或 is_meta===!0
      const normalized = normalizeUserBlocks(frameContentBlocks(rec.message as Record<string, unknown> | undefined));
      const rest = keepRestBlocks(normalized);
      if (rest.length > 0) {
        const singleText =
          rest.length === 1 && rest[0].type === "text" && typeof rest[0].text === "string" ? (rest[0].text as string) : undefined;
        classifyUserFrameState(
          {
            queued: "isQueuedCommand" in rec && rec.isQueuedCommand === true,
            stamped: Boolean(rec.isSynthetic) || rec.is_meta === true,
            origin: rec.origin,
            text: singleText,
          },
          record,
          state,
        );
      }
    }
    rows = appendFrame(rows, rec);
  }
  return rows;
}

/* ════════════════════════════════════════════════════════════════════
 * 会话对象（原版 SessionStore 类的信号+方法面）
 * ════════════════════════════════════════════════════════════════════ */

export interface Stores {
  connection: PanelConnection;
  sessions: SessionsStore;
  context: HostContext;
  rowContext: RowHostContext;
}

interface PermissionAnswer {
  behavior: string;
  updatedInput?: unknown;
  updatedPermissions?: unknown;
  message?: string;
}

/** 权限请求对象（原版 VD @180277 等价：accept/reject → Promise 应答） */
function makePermissionRequest(
  channelId: string,
  request: Record<string, unknown>,
): PermissionRequest & { resolveWith(a: PermissionAnswer): void } {
  let resolveAnswer!: (a: PermissionAnswer) => void;
  const settled = new Promise<PermissionAnswer>((resolve) => {
    resolveAnswer = resolve;
  });
  const listeners = new Set<(r: { behavior: string }) => void>();
  const req: PermissionRequest & Record<string, unknown> = {
    id: (request.toolUseId as string) ?? globalThis.crypto.randomUUID(),
    channelId,
    toolName: (request.toolName as string) ?? "",
    inputs: request.inputs as Record<string, unknown> | undefined,
    suggestions: (request.suggestions ?? []) as PermissionSuggestion[],
    defaultToNo: request.defaultToNo === true,
    suppressAlwaysAllowRule: request.suppressAlwaysAllowRule === true || request.plugin !== undefined,
    toolUseId: request.toolUseId as string | undefined,
    agentId: request.agentId as string | undefined,
    plugin: request.plugin,
    accept: (inputs?: unknown, suggestions?: PermissionSuggestion[]) => {
      resolveAnswer({ behavior: "allow", updatedInput: inputs, updatedPermissions: suggestions as unknown });
      for (const cb of [...listeners]) cb({ behavior: "allow" });
    },
    reject: (message: string, withoutReason: boolean) => {
      resolveAnswer({ behavior: "deny", message, ...(withoutReason ? { withoutReason: true } : {}) });
      for (const cb of [...listeners]) cb({ behavior: "deny" });
    },
    onResolved: (cb: (r: { behavior: string }) => void) => {
      listeners.add(cb);
    },
    resolveWith: (a: PermissionAnswer) => resolveAnswer(a),
  };
  (req as PermissionRequest & { answer: Promise<PermissionAnswer> }).answer = settled;
  return req as PermissionRequest & { resolveWith(a: PermissionAnswer): void; answer: Promise<PermissionAnswer> };
}

/** user_dialog 请求对象（原版 handleUserDialogRequest 等价） */
interface UserDialogRequest {
  dialogKind: string;
  payload: unknown;
  complete(choice: unknown): void;
  cancel(): void;
}

// 原体对话框 kind 常量：Ik="fable_overage_consent_prompt"（@3426163）、
// Ek="auto_mode_server_fallback"（@3423525）；handleUserDialogRequest 守卫
// @3475259 为 dialogKind!==Ik&&dialogKind!==Ek&&(dialogKind!=="refusal_fallback_prompt"
// ||!WV(experimentGates)) → {behavior:"cancelled"}。此前误还原为
// "auto_mode_fallback"/"fable_overage_consent" → fable/auto-mode 两类 dialog 恒走
// cancelled 分支（ChatArea.tsx:241-242 同名单独同步归组件所有者跟进）。
const SUPPORTED_DIALOG_KINDS = ["fable_overage_consent_prompt", "auto_mode_server_fallback", "refusal_fallback_prompt"];

/** 创建会话对象（信号面 + 方法面 + 消息管道） */
/* ── 原 YKe @194576-194746 —— 会话权限模式持久化意图簿记(1:1;续十三 2026-11-23
 *   activateSessionFromServer 三键收口:adoptPersistedSessionMode 的 seedMirror/
 *   permissionModeIsRestoreSeed 面 + setPermissionModeFromPermissionRequest 的
 *   permissionRequestCycle/flush 面)。onCommitSettledWithFlushOwed = commit 在飞
 *   期间被吞 flush 的重提回调(原 194799 modePersist = new YKe(() => this.flushSessionModePersist()))。 */
/* 原 bWt @177876 —— PV 的"常规模式"表(plan/dontAsk 不在内 → 进它们即特权收缩) */
const PV_MODES = ["default", "acceptEdits", "auto", "bypassPermissions"];
/** 原 PV @177877 */
function PV(e: string): boolean {
  return PV_MODES.includes(e);
}
type ModePersistIntent = {
  mode: string;
  token: number;
  outcome: "pending" | "launchApplied" | "accepted" | "refused" | "unknown";
  privilegeReducing: boolean;
  committed: boolean;
  owedReductionFromSupersession: boolean;
  hadCommitFailure: boolean;
  owedClearSessionId?: string;
};
type ModePersistCycleOpts = { exitingMode?: string; pushDeliverable?: boolean };
interface ModePersistConnection {
  persistSessionPermissionMode(sessionId: string, mode: string, previousSessionId?: string, carriedFromStore?: boolean): Promise<unknown>;
}
export class YKe {
  onCommitSettledWithFlushOwed: () => void;
  intent: ModePersistIntent | undefined;
  token = 0;
  commitInFlight = false;
  flushSwallowedWhileCommitInFlight = false;
  storeMirror: string | undefined;
  constructor(e: () => void) {
    this.onCommitSettledWithFlushOwed = e;
  }
  get mirror(): string | undefined {
    return this.storeMirror;
  }
  get currentToken(): number {
    return this.token;
  }
  seedMirror(e: string): void {
    this.storeMirror = e;
  }
  reconcileMirror(e: string): void {
    this.storeMirror = e;
  }
  deliberateCycle(e: string, t: ModePersistCycleOpts): number {
    this.token++;
    const n = this.intent;
    const i = n?.committed ? undefined : n?.owedClearSessionId;
    const o = n !== undefined && !n.committed && n.outcome !== "refused" && n.privilegeReducing;
    const r = n !== undefined && !n.committed && (n.privilegeReducing || n.owedReductionFromSupersession);
    this.intent = {
      mode: e,
      token: this.token,
      outcome: t.pushDeliverable ? "pending" : "launchApplied",
      privilegeReducing: !PV(e) || (e !== "bypassPermissions" && (t.exitingMode === "bypassPermissions" || this.storeMirror === "bypassPermissions" || o)),
      committed: false,
      owedReductionFromSupersession: false,
      hadCommitFailure: n !== undefined && !n.committed && n.hadCommitFailure,
      owedClearSessionId: i,
    };
    this.intent.owedReductionFromSupersession = r && !this.intent.privilegeReducing;
    return this.token;
  }
  permissionRequestCycle(e: string, t: string): void {
    const n = this.storeMirror;
    const i = this.intent !== undefined && !this.intent.committed ? this.intent.mode : undefined;
    const o = e === "default" && t !== "dontAsk";
    const r = n === undefined || n === "default" || n === e;
    const s = i === undefined || i === "default" || i === e || !PV(i);
    if (!o && r && s) return;
    this.deliberateCycle("default", { exitingMode: t, pushDeliverable: false });
  }
  pushResolved(e: number, t: boolean): void {
    if (this.intent?.token !== e) return;
    this.intent.outcome = t ? "accepted" : "refused";
    if (!t) this.convertDyingObligationCarrierToClear();
  }
  pushUnsettled(e: number): void {
    if (this.intent?.token !== e) return;
    if (this.intent.outcome === "pending") this.intent.outcome = "unknown";
    this.convertDyingObligationCarrierToClear();
  }
  convertDyingObligationCarrierToClear(): void {
    const e = this.intent;
    if (e === undefined || e.committed || !e.owedReductionFromSupersession || (e.outcome !== "refused" && e.outcome !== "unknown")) return;
    e.mode = "plan";
    e.privilegeReducing = true;
    e.owedReductionFromSupersession = false;
  }
  hasStaleEntryDebt(): boolean {
    const e = this.intent;
    return e !== undefined && !e.committed && e.hadCommitFailure;
  }
  noteSessionIdChange(e: string): void {
    const t = this.intent;
    if (t !== undefined && !t.committed) t.owedClearSessionId ??= e;
  }
  hasPendingDeliberateChoice(): boolean {
    const e = this.intent;
    return e !== undefined && !e.committed && e.outcome !== "refused";
  }
  intentNeedsCommit(): boolean {
    const e = this.intent;
    return e !== undefined && !e.committed && (e.privilegeReducing || e.outcome === "accepted" || e.outcome === "launchApplied");
  }
  tryCommit(e: ModePersistConnection, t: string, n?: string): boolean {
    const i = this.intent;
    if (i === undefined || !this.intentNeedsCommit()) return false;
    if (this.commitInFlight) {
      this.flushSwallowedWhileCommitInFlight = true;
      return false;
    }
    const o = this.storeMirror;
    const r = PV(i.mode) ? i.mode : undefined;
    this.storeMirror = r;
    const s = i.owedClearSessionId !== undefined && i.owedClearSessionId !== t ? i.owedClearSessionId : n;
    this.commitInFlight = true;
    const a = i.mode;
    e.persistSessionPermissionMode(t, i.mode, s).then(
      () => {
        this.commitInFlight = false;
        if (this.intent?.token === i.token && this.intent.mode === a) {
          this.intent.committed = true;
          this.intent.hadCommitFailure = false;
          this.intent.owedClearSessionId = undefined;
        }
        this.reofferSwallowedFlush();
      },
      () => {
        this.commitInFlight = false;
        if (this.intent !== undefined && !this.intent.committed) {
          this.intent.hadCommitFailure = true;
          this.intent.owedClearSessionId ??= t;
        }
        if (this.storeMirror === r) this.storeMirror = o;
        this.reofferSwallowedFlush();
      },
    );
    return true;
  }
  reofferSwallowedFlush(): void {
    if (!this.flushSwallowedWhileCommitInFlight) return;
    this.flushSwallowedWhileCommitInFlight = false;
    if (this.intentNeedsCommit()) this.onCommitSettledWithFlushOwed();
  }
  moveCommittedEntry(e: ModePersistConnection, t: string, n?: string): void {
    const i = this.storeMirror;
    if (i === undefined) return;
    e.persistSessionPermissionMode(t, i, n, true).catch(() => {});
  }
}

function createSessionObject(connection: PanelConnection, context: HostContext): Record<string, any> & { claudeChannelId?: string } {
  const sig = <T,>(v: T) => new StoreSignal<T>(v);
  // 有意添加(非原版):会话级供应商路由覆盖(incipit per-window 隔离语义;UI 临时态,随会话生死)。
  const providerRoutingOverride = sig<{ providerId: string; modelId: string; providerName?: string } | null>(null);

  const messages = sig<ChatMessage[]>([]);
  const busy = sig(false);
  // 原体 pendingInput = Le(!1) @194882（D0 构造即有；fromStateInfo @195656 与
  // applyReportedState @195714-195719 写面；SessionListPanel openStateOf 读面）
  const pendingInput = sig(false);
  const visiblyBusy = sig(false);
  const isLoading = sig(false);
  const error = sig<unknown>(undefined);
  const startupFailureReason = sig<unknown>(undefined);
  const loadFailed = sig(false);
  // 原体 status = Le(void 0) @195043 —— 字符串|undefined（@198940 e.status||void 0；
  // PLe @278047 "compacting" 字符串比较；SubagentTranscript.tsx:253 {value:string}；
  // bridge/cliFrames.ts:151 frame.status === null 清空语义）
  const status = sig<string | undefined>(undefined);
  const sessionIdSig = sig<string | undefined>(undefined);
  // 原 sessionIdHeuristic @194809(会话级;adoptHeuristicSessionId @197337 置位,
  // confirmCliSessionId @197376 复位——后者未还原,旗标恒 false=行为等价)
  const sessionIdHeuristicSig = sig<boolean>(false);
  // 原 modePersist @194799 实例 + permissionModeIsRestoreSeed 旗标(@197404 显式
  // pick 复位;reconcile 消费簇未还原——旗标当前只写不读,结构就位待补链)
  const modePersist = new YKe(() => {
    flushSessionModePersist();
  });
  let permissionModeIsRestoreSeed = false;
  /** 原 flushSessionModePersist @197536 —— 守卫(会话 id/connection/connected/启发式)后 tryCommit */
  function flushSessionModePersist(): void {
    const e = sessionIdSig.value;
    if (!e || (connection.state?.value ?? "connected") !== "connected" || sessionIdHeuristicSig.peek()) return;
    modePersist.tryCommit(connection as unknown as ModePersistConnection, e);
  }
  /** 原 adoptPersistedSessionMode @197324 —— 三键之一:置值+seedMirror+RestoreSeed 旗标 */
  function adoptPersistedSessionMode(e: string): void {
    permissionMode.value = e;
    modePersist.seedMirror(e);
    permissionModeIsRestoreSeed = true;
  }
  /** 原 adoptHeuristicSessionId @197337 */
  function adoptHeuristicSessionId(e: string): void {
    sessionIdHeuristicSig.value = true;
    sessionIdSig.value = e;
  }
  const permissionRequests = sig<PermissionRequest[]>([]);
  const userDialogRequests = sig<UserDialogRequest[]>([]);
  const heldPrompts = sig<Array<{ uuid: string; message: ChatMessage; notice?: ChatMessage }>>([]);
  const composerAttachments = sig<unknown[]>([]);
  const selection = sig<unknown>(undefined);
  const promptCacheRecord = sig<unknown>(undefined); // 原 promptCacheRecord = Le(void 0) @195038（ZMt 读取面）
  const remoteRepo = sig<{ owner: string; name: string; branch: string } | undefined>(undefined); // 原 remoteRepo = Le(undefined) @195016
  const skippedBranch = sig<string | undefined>(undefined); // 原 skippedBranch = Le(void 0) @194918
  const branchCheckoutFailed = sig(false); // 原 branchCheckoutFailed = Le(!1) @194919
  const currentMainLoopModel = sig<string | undefined>(undefined); // 原 currentMainLoopModel = Le(void 0) @194966
  const analyticsDisabled = sig(false); // 原 analyticsDisabled = Le(!1) @194977
  const reportedUltracodeAvailable = sig<boolean | undefined>(undefined); // 原 reportedUltracodeAvailable = Le(void 0) @195102
  const ultracodeEnabled = sig(false); // 原 ultracodeEnabled = Le(!1) @194981
  // ultracodeAvailable/ultracodeActive —— 既有 inline sig 成员（下方 session 字面量）；
  // 原体为 Bn 派生 @195104/@195106，写入位（宿主回推）未接线 → 恒初值，与原体未推送时同值
  const effortAutoControl = sig<unknown>(undefined); // 原 effortAutoControl = Bn @195109（函数体恒 return；undefined 等价）
  const surveyFollowupBox = sig<unknown>(undefined); // 原 Bn @198140（channel/latched 读取面未接线 → 恒 void 0，与原体未推送时同值）
  const eventsAwaitingProcess: Array<{ eventName: string; eventData?: Record<string, unknown> }> = []; // 原 @195211
  let readyChannelId: string | undefined; // 原体字段（readMessages 的 init 帧落定 @198266-198269；未接线 → flush 早退）
  const permissionMode = sig<string>("auto"); // 原版 2.1.317 会话默认 auto（onboarding 卡/⚡Auto 药丸门控；此前 "default" → 卡与药丸不渲染）
  const permissionModeFromDefaultFallback = sig<boolean>(true); // 原 RAt 卡片标题变体门控（auto 来自默认 → true；用户显式切换后 false）
  const thinkingLevel = sig<string | undefined>(undefined);
  const autoModeAvailability = sig<string>("unknown"); // 原 @195123 计算裁剪版——store 镜像 recompute 后同步进活动会话;此前恒 unavailable→权限菜单缺 Auto
  const stackInputActive = sig(false);
  const promptInputActive = sig(false);
  const modInputActive = sig(false);
  // 三 MCP 状态初值照原体 Bn 回退面：chrome {status:"disconnected"}、
  // debugger/jupyter {status:"inactive"}（@3765804/@3765993/@3766177 切片）；
  // 写面 = 下方 claudeChannelIdSignal 之后的按通道同步（批次 X 审计 2026-11-21）。
  const chromeMcpState = sig<Record<string, unknown>>({ status: "disconnected" });
  const debuggerMcpState = sig<Record<string, unknown>>({ status: "inactive" });
  const jupyterMcpState = sig<Record<string, unknown>>({ status: "inactive" });
  const outputStyleList = sig<unknown>(undefined);
  const feedbackDialog = sig<{ report: string; onSent?: () => void } | null>(null);
  const promptSuggestion = sig<unknown>(null);
  const proactiveSuggestions = sig<unknown[]>([]); // 写面 = 下方按通道同步（原 @3765631 Bn 派生）
  const awsAuthInProgress = sig<{ output: unknown; error: unknown } | undefined>(undefined); // 原体 Le(void 0) @3445517 + 会话镜像 @3767915；写面 = 下方同步
  const agentMapAgents = sig<Map<string, unknown>>(new Map());
  const backgroundTasks = sig<Map<string, unknown>>(new Map());
  const subagentTasks = sig<Map<string, unknown>>(new Map());
  // 原 @1942xx 后台任务簿记：foregroundCalls(taskId→toolUseId 前台守卫)、
  // backgroundTaskStarts(启动时间环形记录)、backgroundTaskIds/Outcomes(tasks 列表镜像 + 终态缓存)
  const foregroundCalls = sig<Map<string, unknown>>(new Map());
  // 原版 session.backgroundTasksRefused：runInBackground 返回 "disabled" 时置 true，
  // 之后 Run in background 行整体隐藏（原 @3811907 `this.backgroundTasksRefused.value=!0`）
  const backgroundTasksRefused = sig(false);
  const backgroundTaskIds = sig<Set<string>>(new Set());
  const backgroundTaskOutcomes = sig<Map<string, unknown>>(new Map());
  const backgroundTaskStarts = new Map<string, { startTime: number; toolUseId?: string }>();
  const subagentSpawnToolUseIds = new Map<string, string>();
  const isRemote = sig(false); // 原 isRemote = Le(!1) @194910（finalizeTeleport 写入面）
  const teleportedMessageCount = sig<number | undefined>(undefined);
  const teleportSavedAt = sig<number | undefined>(undefined); // 原 teleportSavedAt = Le(void 0) @194915（finalizeTeleport 写入面）
  // ── 列表行域字段（原 D0.fromServer @195661-195691 写入面；SessionList Tle
  //    @306839 渲染消费面全部按信号读）——2026-11-19 真机崩溃补全 ──
  const archived = sig(false); // 原 archived（fromServer @195678；isSessionArchived @307xxx 读）
  const gitBranch = sig<string | undefined>(undefined); // 原 fromServer @195675
  const fileSize = sig<number | undefined>(undefined); // 原 fromServer @195676
  const teleportedFromSessionId = sig<string | undefined>(undefined); // 原 doListSessions @200861 读
  const teleportedCountSkipsMetaRows = sig(false); // 原 fromServer @195684
  // 原 transcriptOnDisk 实例属性（非信号）@195664 的闭包镜像 —— 会话对象属性以
  // getter/setter 转发（mergeServerSessions 外部写仍生效），loadFromServer 读此值
  // 决定 getSession 的 purpose（"transcript_open"）
  let transcriptOnDiskFlag = false;
  // 原 loadFromServer @195844 单飞句柄（loadingPromise）
  const loadingPromiseRef: { current: Promise<void> | undefined } = { current: undefined };
  const remoteStatus = sig<Record<string, unknown> | undefined>(undefined); // 原 refreshFromRemoteServer @195707
  const modelSelection = sig<string | undefined>(undefined);
  const effortLevel = sig<string | undefined>(undefined);
  const reopenSkipped = sig<{ title: string; unfinishedOpens: number; openAnyway: () => void } | undefined>(undefined);
  const initialPrompt = sig<string | undefined>(undefined);
  const summary = sig("");
  const hasPersistedTitle = sig(false);
  const cwd = sig("");
  const hasConversationContent = sig(false);
  const remoteControlAvailable = sig<boolean | undefined>(undefined);
  const remoteControlState = sig<Record<string, unknown>>({ status: "disconnected" });
  const drawnClaudeConfig = sig<Record<string, unknown> | undefined>(undefined);
  const lastModifiedTime = sig(Date.now());
  const unreadable = sig(false);
  // 原 @194978 SessionsStore.productFeedbackDisabled = Le(!1) 默认关；
  // 由 system/init 帧 `product_feedback_disabled ?? false` 覆盖（见下方 frame 处理）。
  // 提为局部 const，供 frame 处理（431）与会话对象字面量（797）两处引用。
  const productFeedbackDisabled = sig<boolean>(false);

  /* ── 限流/设置错误/回退提示/逐出簿记（审计 2026-11-21 批次 S 补链）── */
  // 原体 frameRateLimitWarning/shownRateLimit=Le(null) @3762587/3762618 ——
  // rate_limit_event 帧（@3862366）的落点信号；此前整体缺失。
  const frameRateLimitWarning = sig<string | null>(null);
  const shownRateLimit = sig<RateLimitWarningData | null>(null);
  // 原体 dismissedRateLimitKeys=new Set @3759301 / seenOverageStatus=new Map @3759202 /
  // hasShownFableOverageNotification=!1 @3759414 / evictedWireUuids=new Set @3763505
  const dismissedRateLimitKeys = new Set<string>();
  const seenOverageStatus = new Map<string, unknown>();
  let hasShownFableOverageNotification = false;
  const evictedWireUuids = new Set<string>();
  // 原体 usageLimitGrace=Le(null)/usageLimitGraceClaim=Le(null) @3759310 —— 提为局部
  // const（原为字面量内联 sig，setUsageLimitGrace 闭包写不到）。
  const usageLimitGrace = sig<null | "covered" | "stopped" | "finishing" | "dismissed">(null);
  const usageLimitGraceClaim = sig<unknown>(null);
  // 原体 refusalFallbackNotice=Le(null) @3759420 —— 提为局部 const（dismiss/
  // applyRefusalFallback 写面引用）。
  const refusalFallbackNotice = sig<RefusalFallbackNotice | null>(null);
  // 原体 dismissedSettingsErrorsKey=Le(null) @3763601 —— settingsErrors dismiss 簿记。
  const dismissedSettingsErrorsKey = sig<string | null>(null);
  // 原体 cliReportsUltracode=!1 @3760446、effortSeeded/shownLevelUnpicked
  // （adoptAppliedEffort @3826760 写面）—— 实例属性镜像为闭包簿记。
  let cliReportsUltracode = false;
  let effortSeeded = false;
  let shownLevelUnpicked = false;
  // 原体 dismissedSelection 实例属性（applySelectionUpdate/dismissSelection @3784261）
  let dismissedSelection: unknown;
  // 原体 lastSentSelection（bfe @191692 去重；send @196105）
  let lastSentSelection:
    | { filePath?: string; startLine?: number; endLine?: number; startColumn?: number; endColumn?: number; selectedText?: string }
    | undefined;
  // 原体 session.permissionRequested=new oc @3763235 —— 权限卡片推送事件面
  // （connection 级 emit → 会话过滤再发 @3776084；消费面 eBt @6015128 系统通知/diff）。
  const permissionRequestedEvent = new ConnEvent<PermissionRequest>();

  /* ── 派生信号（原 Bn；derivedFrom 自原 2125 处上移至此——派生面需在会话
   *    字面量前定型，engineSurface 接线沿用不变）── */
  /** 派生可订阅值：读多个源信号，任一变化即通知（原 Bn=computed） */
  const derivedFrom = <T,>(
    read: () => T,
    sources: Array<{ subscribe: (fn: () => void) => () => void }>,
  ): { value: T; peek: () => T; subscribe: (fn: () => void) => () => void } => ({
    get value(): T {
      return read();
    },
    peek: read,
    subscribe: (fn: () => void) => {
      const offs = sources.map((source) => source.subscribe(() => fn()));
      return () => {
        for (const off of offs) off();
      };
    },
  });

  /**
   * 值去重派生（原 Bn=computed 的变更语义 @177540-177556：源写 → 订阅者重算，
   * **派生值不变 → 版本不进 → 依赖它的 effect 不重跑**——F9.h 的 `this.v !== t` 门）。
   * derivedFrom 无值门：源任一写即通知（即使派生值未变）——原版引擎面 served/named
   * computed 依赖 engineSurfaceServed Map（每次推送整 Map 替换），值不变时原版不
   * 重跑引擎 effect、还原树会重跑 → engine_ui_state 在 available:false 推送后再问
   * （三发根因之一，真 Chrome 插桩 2026-11-21）。引擎面接线统一走本派生。
   */
  const computedFrom = <T,>(
    read: () => T,
    sources: Array<{ subscribe: (fn: () => void) => () => void }>,
  ): { value: T; peek: () => T; subscribe: (fn: () => void) => () => void } => {
    let last: T;
    let initialized = false;
    const notify = (): void => {
      const next = read();
      if (initialized && Object.is(next, last)) return;
      initialized = true;
      last = next;
      fnListeners.forEach((fn) => fn());
    };
    const fnListeners = new Set<() => void>();
    return {
      get value(): T {
        return read();
      },
      peek: read,
      subscribe: (fn: () => void) => {
        fnListeners.add(fn);
        const offs = sources.map((source) => source.subscribe(notify));
        return () => {
          fnListeners.delete(fn);
          for (const off of offs) off();
        };
      },
    };
  };

  // 原体 @3762642/3762830/3762974：rateLimitWarning/rateLimitShown/claudeAiLimitsShown
  // 三级派生。claudeAiLimitsShown 源 = authStatus（context.authStatus 与 createStores
  // 的 authStatus 是同一信号）；tv = 模块级 panelUsage。
  const authStatusSig = context.authStatus as unknown as StoreSignal<Record<string, unknown> | null>;
  const claudeAiLimitsShown = derivedFrom<boolean>(() => authShowsAiLimits(authStatusSig.value), [authStatusSig]);
  const rateLimitWarning = derivedFrom<string | null>(() => {
    const e = frameRateLimitWarning.value;
    if (e === null || !claudeAiLimitsShown.value) return null;
    const t = shownRateLimit.value;
    return t && rateLimitShownStale(t, panelUsage.value) ? null : e;
  }, [frameRateLimitWarning, shownRateLimit, claudeAiLimitsShown, panelUsage]);
  const rateLimitShown = derivedFrom<RateLimitWarningData | null>(() => (rateLimitWarning.value === null ? null : shownRateLimit.value), [
    rateLimitWarning,
    shownRateLimit,
  ]);
  // 原体 @3763637：settingsErrors = config.claudeSettings.errors 按 dismissed 键过滤的派生。
  const configSig = context.config as unknown as StoreSignal<Record<string, unknown> | undefined>;
  const claudeConfigSig = context.claudeConfig as unknown as StoreSignal<Record<string, unknown> | undefined>;
  const settingsErrorsList = derivedFrom<unknown[]>(() => {
    const e = ((configSig.value?.claudeSettings as Record<string, unknown> | undefined)?.errors ?? []) as unknown[];
    if (e.length === 0) return [];
    if (JSON.stringify(e) === dismissedSettingsErrorsKey.value) return [];
    return e;
  }, [configSig, dismissedSettingsErrorsKey]);
  const sessionDisposables: Array<() => void> = [];
  let sessionDisposed = false;
  // 原体 @3773062（xn tracked）：错误清空后自动复位 dismissal。
  sessionDisposables.push(
    configSig.subscribe(() => {
      const e = ((configSig.peek()?.claudeSettings as Record<string, unknown> | undefined)?.errors ?? []) as unknown[];
      if (e.length === 0 && dismissedSettingsErrorsKey.peek()) dismissedSettingsErrorsKey.value = null;
    }),
  );
  // 原体 @3764124/3764221：ultracodeAvailable/ultracodeActive 派生（点亮源 =
  // reportedUltracodeAvailable，写入位 = adoptAppliedEffort/setModel）。
  const ultracodeAvailableSig = derivedFrom<boolean>(() => reportedUltracodeAvailable.value === true, [reportedUltracodeAvailable]);
  const ultracodeActiveSig = derivedFrom<boolean>(
    () => (ultracodeEnabled as StoreSignal<boolean>).value && ultracodeAvailableSig.value,
    [ultracodeEnabled, ultracodeAvailableSig],
  );

  let claudeChannelId: string | undefined;
  /** 通道 id 的响应式镜像（引擎管理器按它挂载/卸载；原 channelId Signal） */
  const claudeChannelIdSignal = sig<string | undefined>(undefined);
  let channelScopedUnsubs: Array<() => void> = [];
  const detachChannelScopedSubs = (): void => {
    while (channelScopedUnsubs.length > 0) channelScopedUnsubs.pop()!();
  };
  let ensureEngineSurfaceFn: (() => EngineSurfaceManager) | undefined;
  const setChannel = (value: string | undefined): void => {
    claudeChannelId = value;
    if (value !== undefined && !sessionDisposed) {
      attachChannelScopedSubs();
      ensureEngineSurfaceFn?.();
    } else if (value === undefined) {
      detachChannelScopedSubs();
    }
    if (claudeChannelIdSignal.peek() !== value) claudeChannelIdSignal.value = value;
  };
  /* ── 按通道派生的会话信号（批次 X 审计 2026-11-21 补链）──
   * 原体为 Bn computed：@3765804 chromeMcpState/@3765993 debuggerMcpState/
   * @3766177 jupyterMcpState =Bn(()=>connection.{chrome,debugger,jupyter}McpStateByChannel
   * .value + this.claudeChannelId 取值，chrome 回退 {status:"disconnected"}、debugger/
   * jupyter 回退 {status:"inactive"})；@3767915 awsAuthInProgress=Bn(()=>connection
   * .awsAuthInProgress?.value)；@3765631 proactiveSuggestions=Bn(proactiveSuggestionsByChannel
   * 按通道取值,无通道回退 [])。写入面在 connection 侧已就位（update_state 三 Map
   * @3470502/@3470687/@3470880、io_message auth_status @3447390、
   * proactive_suggestions_update @3472223）。还原 useSignals 只捕获 StoreSignal
   * （connection 层 ConnSignal 渲染期不可追踪），故以「订阅回写 StoreSignal」等价
   * 实现派生（store 级 autoModeAvailability 镜像同型）——此前三 McpState/
   * proactiveSuggestions/awsAuthInProgress 恒初值 → Chrome/Debugger/Jupyter 横幅、
   * EmptyState 建议 pill、AWS 认证卡(ChatArea.tsx:2402-2406)永不随推送刷新。
   * 生命周期优化：按通道 Map 订阅仅在会话持有通道时挂接，list 行零额外订阅，dispose 全量退订。 */
  const syncChannelDerivedSignals = (): void => {
    const t = claudeChannelId;
    const chrome = connection.chromeMcpStateByChannel.peek();
    chromeMcpState.value = !chrome || t === undefined ? { status: "disconnected" } : (chrome.get(t) ?? { status: "disconnected" });
    const dbg = connection.debuggerMcpStateByChannel.peek();
    debuggerMcpState.value = !dbg || t === undefined ? { status: "inactive" } : (dbg.get(t) ?? { status: "inactive" });
    const jup = connection.jupyterMcpStateByChannel.peek();
    jupyterMcpState.value = !jup || t === undefined ? { status: "inactive" } : (jup.get(t) ?? { status: "inactive" });
    const suggestions = connection.proactiveSuggestionsByChannel.peek();
    proactiveSuggestions.value = !suggestions || t === undefined ? [] : (suggestions.get(t) ?? []);
    awsAuthInProgress.value = connection.awsAuthInProgress.peek();
  };
  const attachChannelScopedSubs = (): void => {
    if (channelScopedUnsubs.length > 0 || sessionDisposed) return;
    channelScopedUnsubs = [
      connection.chromeMcpStateByChannel.subscribe(syncChannelDerivedSignals),
      connection.debuggerMcpStateByChannel.subscribe(syncChannelDerivedSignals),
      connection.jupyterMcpStateByChannel.subscribe(syncChannelDerivedSignals),
      connection.proactiveSuggestionsByChannel.subscribe(syncChannelDerivedSignals),
    ];
  };
  sessionDisposables.push(
    connection.awsAuthInProgress.subscribe(() => {
      awsAuthInProgress.value = connection.awsAuthInProgress.peek();
    }),
    claudeChannelIdSignal.subscribe(syncChannelDerivedSignals),
  );
  syncChannelDerivedSignals();
  /** 原 @195050 thinkingTokenEstimate = Le(void 0) —— 思考实时估算 token 信号 + @195295 失活清零 */
  const thinkingTokenEstimate = sig<number | undefined>(undefined);
  sessionDisposables.push(
    busy.subscribe(() => {
      if (!busy.peek()) thinkingTokenEstimate.value = undefined;
    }),
  );
  /** 引擎面板管理器（原 @3770377：host==="vscode" 时创建） */
  let engineSurface: EngineSurfaceManager | undefined;
  /** 日志行插入边界（原 replayInsertIndex） */
  let replayInsertIndex = 0;
  /** 原 notePromptsScreened 的落点（会话对象建好后接线） */
  let notePromptsScreenedImpl: ((screened: boolean) => void) | undefined;
  /** 原 promptsScreened 标志（Mods 是否已筛过提示） */
  let promptsScreened = false;
  let channelGeneration = 0;
  let turnComplete = true;
  let turnStarting = false;
  let turnHadReplyFrame = false;

  // 无通道查询（宿主顶层 dispatch）；带通道查询走 sessionQuery（信封 channelId）
  const topQuery = (request: Record<string, unknown>): Promise<unknown> => connection.sendRequest(request as never);
  // 通道级 case 查询（get_usage / *_dialog / memory / chrome / skills / design-login：
  // 宿主 `channelId as string` 直查通道表，真机无通道日志实锤 "Channel not found:
  // undefined"，2026-11-19 get_usage×4 全拒）。与 sessionQuery 的区别：绝不调用
  // ensureChannel —— 对话框是只读面,不得为拉数据把 Claude 拉起来。无活动通道时
  // 本地即弃(发过去也必被宿主拒,徒增 "Channel not found" 日志噪音)。
  const channelQuery = (request: Record<string, unknown>): Promise<unknown> => {
    const ch = claudeChannelId;
    if (ch === undefined) return Promise.reject(new Error("No active channel"));
    return connection.sendRequest(request as never, ch);
  };

  /* ── 子代理/后台任务管线（原 @3857xxx handleTaskStarted/Progress/Notification/Updated/BackgroundTasksChanged） ── */
  // 原 KWt 正文双向控制符消毒（Lt @189xxx：字符串/数组/对象递归替换 → \uXXXX 转义）
  const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
  const LtSanitize = (v: unknown): any => {
    if (typeof v === "string") return v.replace(KWt, (n) => `\\u${(n.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`);
    if (Array.isArray(v)) return v.map((i) => LtSanitize(i));
    if (v !== null && typeof v === "object") {
      const o: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) o[k] = LtSanitize(val);
      return o;
    }
    return v;
  };
  // 原 K$：call: 前缀 = 尚未拿到真实 taskId 的占位 agent（dVe="call:"）
  const CALL_PREFIX = "call:";
  const isCallId = (taskId: string): boolean => taskId.startsWith(CALL_PREFIX);
  // 原 Wpe —— 按 toolUseId 找 agent
  const agentByToolUseId = (agents: Map<string, unknown>, toolUseId: string): Record<string, any> | undefined => {
    for (const a of agents.values()) if ((a as Record<string, any>).toolUseId === toolUseId) return a as Record<string, any>;
    return undefined;
  };
  // 原 oj —— 前台记录摘除
  const dropForeground = (calls: Map<string, unknown>, taskId: string): Map<string, unknown> => {
    if (!calls.has(taskId)) return calls;
    const n = new Map(calls);
    n.delete(taskId);
    return n;
  };
  // 原 zVe —— task_started 前台守卫更新（前台本地任务记录 toolUseId；其余摘除）
  const FOREGROUND_TASK_TYPES = new Set(["local_bash", "local_agent"]);
  const CLOSED_STATUSES = new Set(["completed", "failed", "killed"]);
  const updateForegroundOnStart = (calls: Map<string, unknown>, t: Record<string, any>): Map<string, unknown> => {
    if (t.is_backgrounded === false && t.skip_transcript !== true && t.tool_use_id !== undefined && t.task_type !== undefined && FOREGROUND_TASK_TYPES.has(t.task_type)) {
      if (calls.get(t.task_id) === t.tool_use_id) return calls;
      const n = new Map(calls);
      n.set(t.task_id, t.tool_use_id);
      return n;
    }
    return dropForeground(calls, t.task_id);
  };
  // 原 HVe —— task_updated 前台守卫更新
  const updateForegroundOnPatch = (calls: Map<string, unknown>, taskId: string, patch: Record<string, any>): Map<string, unknown> => {
    if (patch.is_backgrounded === true || (patch.status !== undefined && CLOSED_STATUSES.has(patch.status))) return dropForeground(calls, taskId);
    return calls;
  };
  // 原 Upe —— call: 占位 taskId → 真实 taskId 迁移
  const rekeyAgent = (agents: Map<string, unknown>, taskId: string, toolUseId: unknown): Map<string, unknown> => {
    if (agents.has(taskId) || toolUseId === undefined) return agents;
    const placeholder = agentByToolUseId(agents, toolUseId as string);
    if (placeholder === undefined || !isCallId(placeholder.taskId)) return agents;
    const n = new Map(agents);
    n.delete(placeholder.taskId);
    n.set(taskId, { ...placeholder, taskId });
    return n;
  };
  // 原 lVe —— agent upsert（task_started：新建/换 toolUseId/沿父链）
  const upsertAgentOnStart = (agents: Map<string, unknown>, t: Record<string, any>): Map<string, unknown> => {
    const existing = agents.get(t.taskId) as Record<string, any> | undefined;
    const byCall = existing === undefined && t.toolUseId !== undefined ? agentByToolUseId(agents, t.toolUseId) : undefined;
    const base = existing ?? (byCall !== undefined && isCallId(byCall.taskId) ? byCall : undefined);
    const n = new Map(agents);
    if (base !== undefined && base.taskId !== t.taskId) n.delete(base.taskId);
    const wakeToolUseIds =
      existing !== undefined && t.toolUseId !== undefined && t.toolUseId !== existing.toolUseId && !(existing.wakeToolUseIds ?? []).includes(t.toolUseId)
        ? [...(existing.wakeToolUseIds ?? []), t.toolUseId]
        : existing?.wakeToolUseIds;
    n.set(t.taskId, {
      ...base,
      taskId: t.taskId,
      toolUseId: base?.toolUseId ?? t.toolUseId,
      parentToolUseId: base?.toolUseId !== undefined ? base.parentToolUseId : t.parentToolUseId,
      description: existing?.description ?? t.description,
      prompt: t.prompt,
      subagentType: t.subagentType,
      isBackgrounded: t.isBackgrounded,
      startTime: t.startTime,
      status: existing?.status ?? "working",
      wakeToolUseIds,
    });
    return n;
  };
  // 原 uVe —— task_progress usage 更新（stopped+processEnded → 复活 working）
  const applyAgentUsage = (agents: Map<string, unknown>, taskId: string, usage: unknown): Map<string, unknown> => {
    const a = agents.get(taskId) as Record<string, any> | undefined;
    if (!a) return agents;
    const n = new Map(agents);
    n.set(taskId, a.status === "stopped" && a.processEnded ? { ...a, usage, status: "working", endTime: undefined, processEnded: undefined } : { ...a, usage });
    return n;
  };
  // 原 J$ —— 终态归并 completed→finished / killed→stopped
  const mapOutcomeStatus = (s: unknown): string | undefined => {
    switch (s) {
      case "completed":
        return "finished";
      case "failed":
        return "failed";
      case "killed":
      case "stopped":
        return "stopped";
      default:
        return undefined;
    }
  };
  // 原 Vpe —— task_updated 状态补丁
  const patchAgent = (agents: Map<string, unknown>, taskId: string, patch: Record<string, any>): Map<string, unknown> => {
    const a = agents.get(taskId) as Record<string, any> | undefined;
    if (!a) return agents;
    const o = { ...a };
    let changed = false;
    const s = mapOutcomeStatus(patch.status);
    if (s !== undefined && (a.status !== s || a.processEnded)) {
      o.status = s;
      o.endTime = patch.end_time ?? a.endTime ?? Date.now();
      o.processEnded = undefined;
      changed = true;
    }
    if (patch.error !== undefined && patch.error !== a.error) {
      o.error = patch.error;
      changed = true;
    }
    if (patch.is_backgrounded !== undefined && patch.is_backgrounded !== a.isBackgrounded) {
      o.isBackgrounded = patch.is_backgrounded;
      changed = true;
    }
    if (!changed) return agents;
    const n = new Map(agents);
    n.set(taskId, o);
    return n;
  };
  // 原 hVe —— task_notification 终态写入
  const finishAgent = (agents: Map<string, unknown>, t: Record<string, any>): Map<string, unknown> => {
    const a = agents.get(t.taskId) as Record<string, any> | undefined;
    if (!a) return agents;
    const n = new Map(agents);
    n.set(t.taskId, {
      ...a,
      status: mapOutcomeStatus(t.status) ?? "finished",
      summary: t.summary,
      usage: t.usage ?? a.usage,
      outputFile: t.outputFile ?? a.outputFile,
      endTime: a.endTime ?? t.endTime,
      processEnded: undefined,
    });
    return n;
  };
  // 原 rememberBackgroundTaskStart —— 启动时间环形簿记（cap Vfe=1000）
  const TASK_BOOKKEEPING_CAP = 1000;
  const evictOldest = <T,>(m: Map<string, T>): void => {
    if (m.size > TASK_BOOKKEEPING_CAP) {
      const oldest = m.keys().next().value;
      if (oldest !== undefined) m.delete(oldest);
    }
  };
  const handleTaskStarted = (t: Record<string, any>): void => {
    if (!("task_id" in t)) return;
    foregroundCalls.value = updateForegroundOnStart(foregroundCalls.peek(), t);
    if (t.task_type !== "local_agent") {
      const rec = { startTime: Date.now(), toolUseId: t.tool_use_id };
      backgroundTaskStarts.delete(t.task_id);
      backgroundTaskStarts.set(t.task_id, rec);
      evictOldest(backgroundTaskStarts);
      const existing = backgroundTasks.peek().get(t.task_id) as Record<string, any> | undefined;
      if (existing !== undefined && existing.startTime === undefined) {
        const n = new Map(backgroundTasks.peek());
        n.set(t.task_id, { ...existing, ...rec });
        backgroundTasks.value = n;
      }
      return;
    }
    const toolUseId = t.tool_use_id ?? subagentSpawnToolUseIds.get(t.task_id);
    if (toolUseId !== undefined) {
      subagentSpawnToolUseIds.delete(t.task_id);
      subagentSpawnToolUseIds.set(t.task_id, toolUseId);
      evictOldest(subagentSpawnToolUseIds);
    }
    const n = new Map(subagentTasks.peek());
    n.set(t.task_id, {
      taskId: t.task_id,
      toolUseId,
      description: LtSanitize(t.description),
      prompt: LtSanitize(t.prompt),
      taskType: t.task_type,
      isBackgrounded: t.is_backgrounded,
      startTime: Date.now(),
      status: "running",
    });
    subagentTasks.value = n;
    agentMapAgents.value = rekeyAgent(
      upsertAgentOnStart(agentMapAgents.peek(), {
        taskId: t.task_id,
        toolUseId,
        parentToolUseId: toolUseId === undefined ? undefined : parentToolUseOf(messages.peek(), toolUseId as string),
        description: LtSanitize(t.description),
        prompt: LtSanitize(t.prompt),
        subagentType: LtSanitize(t.subagent_type),
        isBackgrounded: t.is_backgrounded,
        startTime: Date.now(),
      }),
      t.task_id,
      toolUseId,
    );
  };
  const handleTaskProgress = (t: Record<string, any>): void => {
    if (!("task_id" in t)) return;
    agentMapAgents.value = applyAgentUsage(
      rekeyAgent(agentMapAgents.peek(), t.task_id, t.tool_use_id),
      t.task_id,
      { totalTokens: t.usage?.total_tokens, toolUses: t.usage?.tool_uses, durationMs: t.usage?.duration_ms },
    );
    const task = subagentTasks.peek().get(t.task_id) as Record<string, any> | undefined;
    if (!task) return;
    let recentTools: string[] | undefined = task.recentTools;
    const description = LtSanitize(t.description);
    const sum = LtSanitize(t.summary);
    const lastTool = LtSanitize(t.last_tool_name);
    const activity = description && description !== task.description ? description : lastTool;
    if (!sum && activity && activity !== recentTools?.[recentTools.length - 1]) recentTools = [...(recentTools ?? []), activity].slice(-3);
    const n = new Map(subagentTasks.peek());
    n.set(t.task_id, {
      ...task,
      usage: { totalTokens: t.usage?.total_tokens, toolUses: t.usage?.tool_uses, durationMs: t.usage?.duration_ms },
      summary: sum ?? task.summary,
      recentTools,
    });
    subagentTasks.value = n;
  };
  const handleTaskNotification = (t: Record<string, any>): void => {
    if (!("task_id" in t)) return;
    agentMapAgents.value = finishAgent(rekeyAgent(agentMapAgents.peek(), t.task_id, t.tool_use_id), {
      taskId: t.task_id,
      status: t.status,
      summary: LtSanitize(t.summary),
      usage: t.usage && { totalTokens: t.usage.total_tokens, toolUses: t.usage.tool_uses, durationMs: t.usage.duration_ms },
      outputFile: t.output_file,
      endTime: Date.now(),
    });
    backgroundTaskStarts.delete(t.task_id);
    foregroundCalls.value = dropForeground(foregroundCalls.peek(), t.task_id);
    if (!agentMapAgents.peek().has(t.task_id)) {
      const i = new Map(backgroundTaskOutcomes.peek());
      i.delete(t.task_id);
      i.set(t.task_id, t.status === "completed" ? "finished" : t.status);
      evictOldest(i);
      backgroundTaskOutcomes.value = i;
    }
    if (!subagentTasks.peek().has(t.task_id)) return;
    const n = new Map(subagentTasks.peek());
    n.delete(t.task_id);
    subagentTasks.value = n;
  };
  const handleTaskUpdated = (t: Record<string, any>): void => {
    const { status: st, is_backgrounded: bg } = t.patch ?? {};
    foregroundCalls.value = updateForegroundOnPatch(foregroundCalls.peek(), t.task_id, t.patch ?? {});
    agentMapAgents.value = patchAgent(agentMapAgents.peek(), t.task_id, { status: st, error: LtSanitize(t.patch?.error), end_time: t.patch?.end_time, is_backgrounded: bg });
    const task = subagentTasks.peek().get(t.task_id) as Record<string, any> | undefined;
    if (!task) return;
    const n = new Map(subagentTasks.peek());
    if (st === "completed" || st === "failed" || st === "killed") n.delete(t.task_id);
    else if (bg !== undefined && bg !== task.isBackgrounded) n.set(t.task_id, { ...task, isBackgrounded: bg });
    else return;
    subagentTasks.value = n;
  };
  const handleBackgroundTasksChanged = (t: Record<string, any>): void => {
    const ids = new Set<string>((t.tasks as Array<Record<string, any>>).map((a) => a.task_id));
    let pruned: Map<string, unknown> | undefined;
    for (const [id, task] of subagentTasks.peek()) if ((task as Record<string, any>).isBackgrounded === true && !ids.has(id)) (pruned ??= new Map(subagentTasks.peek())).delete(id);
    if (pruned) subagentTasks.value = pruned;
    const agentIds = new Set<string>();
    for (const a of t.tasks as Array<Record<string, any>>) if (a.task_type === "local_agent" || a.task_type === "local_workflow") agentIds.add(a.task_id);
    const prev = backgroundTaskIds.peek();
    if (prev.size !== agentIds.size || ![...agentIds].every((a) => prev.has(a))) backgroundTaskIds.value = agentIds;
    const next = new Map<string, unknown>();
    for (const a of t.tasks as Array<Record<string, any>>) {
      if (a.task_type === "local_agent") continue;
      next.set(a.task_id, { taskId: a.task_id, taskType: a.task_type, description: LtSanitize(a.description), ...backgroundTaskStarts.get(a.task_id) });
    }
    const cur = backgroundTasks.peek();
    const same =
      next.size === cur.size &&
      [...next].every(([id, v]) => {
        const c = cur.get(id) as Record<string, any> | undefined;
        return c !== undefined && c.taskType === (v as Record<string, any>).taskType && c.description === (v as Record<string, any>).description && c.startTime === (v as Record<string, any>).startTime;
      });
    if (!same) backgroundTasks.value = next;
  };

  /* ── 消息管道（原版 readMessages/processIncomingMessage 主路径） ── */
  // usageData(原 @195032:{totalTokens,totalCost,contextWindow,maxOutputTokens};
  // assistant 帧 usage 累计/result 结算/回合开始重置——pPt 上下文用量按钮的数据源)
  const usageData = sig<{
    totalTokens: number;
    totalCost: number;
    contextWindow: number;
    maxOutputTokens: number;
    inputTokens?: number;
    outputTokens?: number;
    cacheReadTokens?: number;
    cacheCreationTokens?: number;
  }>({
    totalTokens: 0,
    totalCost: 0,
    contextWindow: 0,
    maxOutputTokens: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
  });
  const usageByMessageId = new Map<
    string,
    { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheCreationTokens: number }
  >();
  const streamTps = sig<number | null>(null);
  let tpsWindow: Array<{ t: number; tokens: number }> = [];
  let turnTpsStartMs: number | null = null;
  let turnHadStreamTps = false;
  let turnHadAssistantUsage = false;

  const recordStreamDeltaTps = (deltaText: string): void => {
    if (!deltaText) return;
    const now = Date.now();
    if (turnTpsStartMs === null) turnTpsStartMs = now;
    const tokens = Math.max(0.25, estimateTokens(deltaText));
    tpsWindow.push({ t: now, tokens });
    const cutoff = now - STREAM_WINDOW_MS;
    while (tpsWindow.length > 0 && tpsWindow[0]!.t < cutoff) {
      tpsWindow.shift();
    }
    let sumTokens = 0;
    for (const s of tpsWindow) sumTokens += s.tokens;
    const spanMs = Math.max(250, now - tpsWindow[0]!.t);
    if (sumTokens > 0) {
      turnHadStreamTps = true;
      streamTps.value = sumTokens / (spanMs / 1000);
    }
  };
  // 原体 mainAgentCalls = Le([]) @195000 / mainAgentCallIndex = new Map @195001 ——
  // 主循环 agent 调用记录(SubagentTranscript recordBase 经 wLt @273361 消费)。
  // 提为闭包 const(原为类字段):processFrame 帧喂入与 loadFromServer 重放共用。
  const mainAgentCalls = sig<unknown[]>([]);
  const mainAgentCallIndex = new Map<string, number>();
  /** 原 noteMainAgentCalls @198728-198744 —— 登记行并入(按 id 索引原位更新;
   *  send 行旧值已 delivered → 保留 delivered 覆盖位) */
  const noteMainAgentCalls = (rows: Array<Record<string, unknown>>): void => {
    if (rows.length === 0) return;
    const next = [...(mainAgentCalls.peek() as Array<Record<string, unknown>>)];
    for (const row of rows) {
      const idx = mainAgentCallIndex.get(row.id as string);
      if (idx === undefined) {
        mainAgentCallIndex.set(row.id as string, next.length);
        next.push(row);
      } else {
        const old = next[idx] as Record<string, unknown> | undefined;
        next[idx] =
          row.tool === "send" && old?.tool === "send" && old.delivered === true
            ? { ...row, delivered: true }
            : row;
      }
    }
    mainAgentCalls.value = next;
  };
  /** 原 noteMainAgentSendsDelivered @198745-198762 —— user 帧 tool_result 块 →
   *  send 行 delivered 置位(仅未确认行;EJt 判定) */
  const noteMainAgentSendsDelivered = (content: unknown[]): void => {
    let next: Array<Record<string, unknown>> | undefined;
    for (const block of content) {
      if (
        (block as Record<string, unknown>).type !== "tool_result" ||
        !("tool_use_id" in (block as Record<string, unknown>)) ||
        typeof (block as Record<string, unknown>).tool_use_id !== "string" ||
        !isMainAgentSendDelivered(block)
      )
        continue;
      const idx = mainAgentCallIndex.get((block as { tool_use_id: string }).tool_use_id);
      const row = idx === undefined ? undefined : (mainAgentCalls.peek() as Array<Record<string, unknown>>)[idx];
      if (idx === undefined || row?.tool !== "send" || row.delivered === true) continue;
      next ??= [...(mainAgentCalls.peek() as Array<Record<string, unknown>>)];
      next[idx] = { ...row, delivered: true };
    }
    if (next !== undefined) mainAgentCalls.value = next;
  };
  /** 原 resetMainAgentCalls @198763-198765 */
  const resetMainAgentCalls = (): void => {
    mainAgentCallIndex.clear();
    mainAgentCalls.value = [];
  };
  /** 原体 processMessage 主循环帧喂入(user @198772-198778 / assistant
   *  @198796-198797;live processFrame 与 loadFromServer 重放共用喂入形状)。
   *  Array.isArray 守卫为本树补充:原体 assistant 帧无守卫(cVe 直接 flatMap,
   *  畸形帧会 throw)——行为面等价(真帧 content 恒数组),防整树崩溃。 */
  const feedMainAgentFrame = (frame: Record<string, unknown>): void => {
    const type = frame.type as string;
    if (type === "user" && !frame.parent_tool_use_id) {
      const content = (frame.message as { content?: unknown } | undefined)?.content;
      if (Array.isArray(content)) noteMainAgentSendsDelivered(content);
    }
    if (type === "assistant" && !frame.parent_tool_use_id) {
      const content = (frame.message as { content?: unknown } | undefined)?.content;
      if (Array.isArray(content)) noteMainAgentCalls(extractMainAgentCallRows(content));
    }
  };
  const processFrame = (frame: Record<string, unknown>): void => {
    const type = frame.type as string;
    // 原体 pKe @193229 + processMessage @198768-198771：实时 thinking_tokens 估算写入信号
    if (
      type === "system" &&
      frame.subtype === "thinking_tokens" &&
      typeof frame.estimated_tokens === "number"
    ) {
      thinkingTokenEstimate.value = frame.estimated_tokens;
      return;
    }
    // 引擎面板先行拦截（原 processIncomingMessage @3843306：ui_* 推送消费掉、不再进常规管道）
    if (engineSurface !== undefined) {
      const push = parseEnginePush(frame as Record<string, any>);
      if (push !== undefined) {
        engineSurface.acceptPush(push);
        return;
      }
      const screened = promptsScreenedOf(frame as Record<string, any>);
      if (screened !== undefined) notePromptsScreenedImpl?.(screened);
      engineSurface.flushLogRows();
    }
    if (type === "system" && frame.subtype === "init") {
      busy.value = true;
      visiblyBusy.value = true;
      turnComplete = false;
      // 原体 @198873-198878：init 帧携带不同 session_id（sessionId 已落定）→
      // 全量复位面含 resetMainAgentCalls（会话换体/续接新 transcript）
      if (sessionIdSig.peek() !== undefined && typeof frame.session_id === "string" && frame.session_id !== sessionIdSig.peek())
        resetMainAgentCalls();
      if (typeof frame.session_id === "string") sessionIdSig.value = frame.session_id;
      if (typeof frame.model === "string" && modelSelection.peek() === undefined) modelSelection.value = frame.model;
      // 原 @3858502（fromServer init 帧）：`if(e.model)this.currentMainLoopModel.value=e.model`
      // —— 无条件写主循环模型。此前无写面 → 反馈问卷 NMt 白名单门恒 false（审计 2026-11-21）。
      if (frame.model) currentMainLoopModel.value = frame.model as string;
      return;
    }
    if (type === "system" && frame.subtype === "status") {
      // 原体 @198939-198942：帧未携带 userPromptSubmitHooksRunning 时才写 status
      if (!("userPromptSubmitHooksRunning" in frame)) {
        status.value = (frame as { status?: string }).status || undefined;
      }
      // 原体 @198944-198958：launchTiming → noteUserPromptSubmitHooks(0)+startupHooksRunning=0
      // （原体此处还复位 launchReadyAt/flushTtiReport/waitForHolderOnLaunch/heldElsewhere/noReplyNotice
      //  —— TTI 报告面未还原）；随后 startupHooksRunning 直接镜像、
      //  userPromptSubmitHooksRunning 经 note 计时机（rJt=1000 延迟 + sJt=1000 最短显示）
      const hooksFrame = frame as { launchTiming?: unknown; startupHooksRunning?: unknown; userPromptSubmitHooksRunning?: unknown };
      if (hooksFrame.launchTiming) {
        noteUserPromptSubmitHooks(0);
        startupHooksRunning.value = 0;
      }
      const hooksCount = "startupHooksRunning" in hooksFrame ? hooksFrame.startupHooksRunning : undefined;
      if (typeof hooksCount === "number" && Number.isInteger(hooksCount) && hooksCount >= 0)
        startupHooksRunning.value = hooksCount;
      const hooksRunningCount = "userPromptSubmitHooksRunning" in hooksFrame ? hooksFrame.userPromptSubmitHooksRunning : undefined;
      if (typeof hooksRunningCount === "number" && Number.isInteger(hooksRunningCount) && hooksRunningCount >= 0)
        noteUserPromptSubmitHooks(hooksRunningCount);
      // 原体 @198483-198486：connectSnapshot 帧 → rereadAppliedSettings({model:
      // modelSelectionProvisional})——boot 后 get_applied_settings|ch 的出站触发者
      // （原版引导序列位 15；真 Chrome 插桩 applied_settings 于 launch 后 status 帧
      // 到达时发出，fixture real-host-capture#14 同形状）。
      if ((frame as { connectSnapshot?: unknown }).connectSnapshot === true)
        void rereadAppliedSettings({ model: modelSelectionProvisional });
      return;
    }
    if (type === "prompt_suggestion") {
      promptSuggestion.value = frame.suggestion ?? null;
      return;
    }
    if (type === "result") {
      busy.value = false;
      visiblyBusy.value = false;
      turnComplete = true;
      turnStarting = false;
      turnHadReplyFrame = false;
      // usage 结算(原 @199040:total_cost_usd + modelUsage[当前模型].contextWindow/maxOutputTokens)
      {
        const resultUsage = (frame as { usage?: Record<string, unknown> }).usage;
        if (!turnHadAssistantUsage && resultUsage && typeof resultUsage === "object") {
          updateUsage(resultUsage);
        }
        const cost = (frame as { total_cost_usd?: unknown }).total_cost_usd;
        if (cost !== undefined) {
          const mu = (frame as { modelUsage?: Record<string, { contextWindow?: number; maxOutputTokens?: number }> }).modelUsage;
          const o = mu ? Object.values(mu)[0] : undefined;
          const n = usageData.peek();
          usageData.set({
            ...n,
            totalTokens: n.totalTokens,
            totalCost: cost as number,
            contextWindow: o?.contextWindow ?? n.contextWindow,
            maxOutputTokens: o?.maxOutputTokens ?? n.maxOutputTokens,
          });
        }
        if (!turnHadStreamTps) {
          const outTok = Number((resultUsage as { output_tokens?: unknown } | undefined)?.output_tokens ?? 0);
          const durMs = Number(
            (frame as { duration_api_ms?: unknown; duration_ms?: unknown }).duration_api_ms ??
              (frame as { duration_ms?: unknown }).duration_ms ??
              0,
          );
          if (outTok > 0 && durMs > 0) {
            streamTps.value = outTok / Math.max(0.1, durMs / 1000);
          }
        }
        tpsWindow = [];
        turnTpsStartMs = null;
        turnHadStreamTps = false;
        turnHadAssistantUsage = false;
      }
      // 兜底：宿主 CLI 未发 command_lifecycle/isReplay 拾取帧时，队列随回合
      // 结束释放进消息列表（偏离原版等待拾取语义，保证 UI 不吞排队提示）。
      releaseHeldPrompts(() => false);
      if (frame.fast_mode_state !== undefined) {
        /* fast mode 状态机未还原 */
      }
      // 原 @198936（system/init 帧）：analytics_disabled / product_feedback_disabled
      // 由 CLI init 帧下发（?? false）。此前 productFeedbackDisabled 硬编码 true →
      // review 上行横幅挂载门 `showReviewUpsellBanner && !productFeedbackDisabled`
      // 恒假（DPt 永不渲染）+ MessageRow.tsx:3735 vellum 反馈条恒关。
      if (frame.product_feedback_disabled !== undefined) {
        productFeedbackDisabled.set(frame.product_feedback_disabled === true);
      }
      if (frame.analytics_disabled !== undefined) {
        context.analyticsDisabled.set(frame.analytics_disabled === true);
        analyticsDisabled.set(frame.analytics_disabled === true); // 原体为 session 成员 @194977
      }
      return;
    }
    if (type === "command_lifecycle") {
      if (frame.ran_ahead === true) {
        // 原版：立刻执行的排队命令打 notice——本 pass 保留队列原样
        return;
      }
      const { pickedUp, startsTurn } = heldPickupFor(frame);
      const hadHeld = pickedUp.length > 0;
      releaseHeldPrompts((h) => !pickedUp.some((p) => p.uuid === h.uuid));
      noteTurnStart(startsTurn, hadHeld);
      return;
    }
    if (type === "system" && frame.subtype === "task_started") { handleTaskStarted(frame as Record<string, any>); return; }
    if (type === "system" && frame.subtype === "task_progress") { handleTaskProgress(frame as Record<string, any>); return; }
    if (type === "system" && frame.subtype === "task_notification") { handleTaskNotification(frame as Record<string, any>); return; }
    if (type === "system" && frame.subtype === "task_updated") { handleTaskUpdated(frame as Record<string, any>); return; }
    if (type === "system" && frame.subtype === "background_tasks_changed") { handleBackgroundTasksChanged(frame as Record<string, any>); return; }
    if (type === "stream_event") {
      const ev = (frame as { event?: { type?: string; delta?: { text?: string; thinking?: string; partial_json?: string } } }).event;
      if (ev?.type === "message_start" && turnTpsStartMs === null) {
        turnTpsStartMs = Date.now();
      } else if (ev?.type === "content_block_delta" && ev.delta) {
        const deltaText = ev.delta.text || ev.delta.thinking || ev.delta.partial_json || "";
        recordStreamDeltaTps(deltaText);
      }
      return;
    }
    if (type === "tool_progress" || type === "auth_status" || type === "tool_use_summary") return;
    if (type === "system" && frame.subtype === "notification" && typeof frame.text === "string") {
      messages.value = [...messages.value, metaRow(frame.text)];
      return;
    }
    // ── 原 @3862366（fromServer rate_limit_event）：BV 合并窗口 + setUsageLimitGrace
    //    + clear/show 两写点 + fable overage 一次性通知。此前无分支 → 限流横幅链
    //    整段断裂（审计 2026-11-21）。原 sr(...) 批处理在还原信号系统下即顺序写。
    if (type === "rate_limit_event") {
      const n = (frame.rate_limit_info ?? {}) as Record<string, unknown>;
      applyPanelUsageUpdate(n.unifiedWindows as Record<string, unknown> | null | undefined);
      session.setUsageLimitGrace(n);
      const action = resolveRateLimitAction(n, dismissedRateLimitKeys);
      if (action === "clear") {
        frameRateLimitWarning.value = null;
        shownRateLimit.value = null;
      } else if (action === "show") {
        const message = buildRateLimitWarning(n, (configSig.value?.experimentGates as Record<string, unknown> | undefined)?.[RATE_LIMIT_ADMIN_ASK_GATE], context.messageTimeDisplay);
        const overageStatus = trackOverageStatus(n, seenOverageStatus);
        frameRateLimitWarning.value = message;
        shownRateLimit.value =
          message === null
            ? null
            : {
                status: n.status as string,
                rateLimitType: n.rateLimitType as string | undefined,
                resetsAt: n.resetsAt as number | undefined,
                overageStatus: overageStatus as string | undefined,
                usageCreditOffer: n.status === "rejected" ? (n.usageCreditOffer as RateLimitWarningData["usageCreditOffer"]) : undefined,
                adminRequestOffer: n.status === "rejected" ? (n.adminRequestOffer as RateLimitWarningData["adminRequestOffer"]) : undefined,
              };
      }
      if (
        n.overageInUse === true &&
        !hasShownFableOverageNotification &&
        ((currentMainLoopModel.peek() as string | undefined)?.startsWith("claude-fable-") || ((modelSelection.peek() as string | undefined)?.includes("fable") ?? false))
      ) {
        hasShownFableOverageNotification = true;
        void session.showNotification("Now using usage credits for Fable", "warning");
      }
      return;
    }
    // ── 原 @3849849（fromServer model_refusal_fallback 系统帧）：bPe 解析 +
    //    WV(tengu_loggia_carousel) 门 → FWe 行 + applyRefusalFallback（notice +
    //    双模型信号）。此前无分支 → refusalFallbackNotice 恒 null、回退提示条永不
    //    出现（审计 2026-11-21）。
    if (type === "system" && frame.subtype === "model_refusal_fallback") {
      const parsed = parseModelRefusalFallbackFrame(frame);
      if (parsed && isLoggiaCarouselEnabled()) {
        // 原体 @3849849：o.push(FWe({direction,originalModel,fallbackModel,content})) 行 +
        // this.applyRefusalFallback({direction,originalModel,fallbackModel,apiRefusalCategory},…)
        // —— 行与 notice 是两个对象。
        const notice: RefusalFallbackNotice = {
          direction: parsed.direction,
          originalModel: parsed.originalModel,
          fallbackModel: parsed.fallbackModel,
          apiRefusalCategory: parsed.apiRefusalCategory,
        };
        messages.value = [
          ...messages.value,
          refusalFallbackRow({
            direction: parsed.direction,
            originalModel: parsed.originalModel,
            fallbackModel: parsed.fallbackModel,
            content: parsed.content,
          }),
        ];
        hasConversationContent.value = messages.value.length > 0;
        applyRefusalFallback(notice, parsed.retractedMessageUuids.length, parsed.retractedUuidsFieldPresent);
      }
      return;
    }
    if (
      busy.peek() &&
      type === "assistant" &&
      Array.isArray((frame.message as { content?: unknown[] })?.content)
    ) {
      turnHadReplyFrame = true;
    }
    if (type === "assistant") {
      const assistantMsg = frame.message as { id?: unknown; usage?: Record<string, unknown> } | undefined;
      const usage = assistantMsg?.usage;
      if (usage) {
        turnHadAssistantUsage = true;
        updateUsage(usage, typeof assistantMsg?.id === "string" ? assistantMsg.id : undefined);
        const outTok = Number((usage as { output_tokens?: unknown }).output_tokens ?? 0);
        if (!turnHadStreamTps && outTok > 0 && turnTpsStartMs !== null) {
          const spanSec = Math.max(0.2, (Date.now() - turnTpsStartMs) / 1000);
          streamTps.value = outTok / spanSec;
        }
      }
    }
    // 原 @3856111（assistant 帧）：主循环回复帧实服模型 → lastServedModel
    // （zC="<synthetic>" 合成帧排除）。此前无写面 → Composer 模型指示退化为
    // modelSelection 显示名（审计 2026-11-21）。
    if (type === "assistant" && !frame.parent_tool_use_id) {
      const served = (frame.message as { model?: unknown } | undefined)?.model;
      if (served && served !== LOOP_MODEL_NAME) (session.lastServedModel as StoreSignal<string | null | undefined>).value = served as string;
    }
    // 原体 processMessage 主循环帧喂入（user 帧 tool_result 投递确认
    // @198772-198778 + assistant 帧 tool_use 登记行 @198796-198797）——
    // 行 append（原 z8 由调用方随后执行）之前喂入
    feedMainAgentFrame(frame);
    messages.value = appendFrame(messages.value, frame);
    hasConversationContent.value = messages.value.length > 0;
    if (type === "result") return;
  };

  // updateUsage(原 @199330:totalTokens = input + cache_creation + cache_read + output)
  const updateUsage = (usage: Record<string, unknown>, messageId?: string) => {
    const u = usage as { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number };
    const cacheCreation = u.cache_creation_input_tokens ?? 0;
    const cacheRead = u.cache_read_input_tokens ?? 0;
    const outTokens = u.output_tokens ?? 0;
    const total = (u.input_tokens ?? 0) + cacheCreation + cacheRead + outTokens;
    const n = usageData.peek();
    const inTokens = (u.input_tokens ?? 0) + cacheRead + cacheCreation;
    const prev = messageId ? usageByMessageId.get(messageId) : undefined;
    if (messageId) {
      usageByMessageId.set(messageId, {
        inputTokens: inTokens,
        outputTokens: outTokens,
        cacheReadTokens: cacheRead,
        cacheCreationTokens: cacheCreation,
      });
    }
    usageData.set({
      totalTokens: total,
      totalCost: n.totalCost,
      contextWindow: n.contextWindow,
      maxOutputTokens: n.maxOutputTokens,
      inputTokens: Math.max(0, (n.inputTokens ?? 0) - (prev?.inputTokens ?? 0)) + inTokens,
      outputTokens: Math.max(0, (n.outputTokens ?? 0) - (prev?.outputTokens ?? 0)) + outTokens,
      cacheReadTokens: Math.max(0, (n.cacheReadTokens ?? 0) - (prev?.cacheReadTokens ?? 0)) + cacheRead,
      cacheCreationTokens: Math.max(0, (n.cacheCreationTokens ?? 0) - (prev?.cacheCreationTokens ?? 0)) + cacheCreation,
    });
  };

  /* ── 模型采纳链 / 回退提示（审计 2026-11-21 批次 S：currentMainLoopModel/
   *    lastServedModel/refusalFallbackNotice 写面 + ultracode 采纳）── */
  // WV @3430381 —— tengu_loggia_carousel 门（model_refusal_fallback 处理开关）
  const isLoggiaCarouselEnabled = (): boolean =>
    (configSig.value?.experimentGates as Record<string, unknown> | undefined)?.tengu_loggia_carousel === true;
  // GD @3431236 —— uuid 数组去重过滤
  const stringList = (e: unknown): string[] =>
    Array.isArray(e) ? ([...new Set((e as unknown[]).filter((t) => typeof t === "string"))] as string[]) : [];
  // vPe @3431330 —— dialog payload → retractedMessageUuids
  const retractedUuidsOf = (payload: unknown): string[] => stringList((payload as { retractedMessageUuids?: unknown } | undefined)?.retractedMessageUuids);
  // bPe @3430387 —— model_refusal_fallback 系统帧解析（1:1 校验面）
  const parseModelRefusalFallbackFrame = (frame: Record<string, unknown>) => {
    if (frame.type !== "system" || frame.subtype !== "model_refusal_fallback") return undefined;
    const direction = frame.direction;
    if (
      typeof frame.original_model !== "string" ||
      typeof frame.fallback_model !== "string" ||
      typeof frame.content !== "string" ||
      typeof frame.uuid !== "string" ||
      typeof frame.session_id !== "string" ||
      (direction !== "retry" && direction !== "revert" && direction !== "sticky")
    )
      return undefined;
    return {
      direction: direction as "retry" | "revert" | "sticky",
      originalModel: frame.original_model as string,
      fallbackModel: frame.fallback_model as string,
      content: frame.content as string,
      apiRefusalCategory: typeof frame.api_refusal_category === "string" ? (frame.api_refusal_category as string) : null,
      retractedMessageUuids: stringList(frame.retracted_message_uuids),
      retractedUuidsFieldPresent: Array.isArray(frame.retracted_message_uuids),
    };
  };
  // FWe @3592390 —— refusal_fallback 行（MessageRow YDt 读 refusalFallbackMetadata.content）。
  // 原体行元数据 = {direction,originalModel,fallbackModel,content}，与 notice
  // （apiRefusalCategory）是两个对象（@3849849 各自构造）。
  const refusalFallbackRow = (metadata: { direction: string; originalModel: string; fallbackModel: string; content: string }): ChatMessage =>
    ({
      type: "refusal_fallback",
      uuid: globalThis.crypto.randomUUID(),
      content: [],
      refusalFallbackMetadata: metadata,
    }) as ChatMessage;
  // _ue @3434397 + yue @3434435 —— 模型名 → models 表条目（value 精确命中 ?? 家族别名）
  const MODEL_FAMILY_ALIASES = ["opus", "sonnet", "haiku", "fable"];
  const findModelEntry = (name: string, models: unknown): { value: string } | undefined => {
    if (!Array.isArray(models)) return undefined;
    const list = models as Array<Record<string, unknown>>;
    const byValue = list.find((n) => n.value === name);
    if (byValue !== undefined) return byValue as { value: string };
    const fam = MODEL_FAMILY_ALIASES.find((i) => name.includes(i));
    return fam !== undefined ? (list.find((n) => n.value === fam) as { value: string } | undefined) : undefined;
  };
  // 原 @3800499 applyRefusalFallback：notice + 双模型信号转写 + modelSelection 同步
  // + reread + 埋点。原 modelSelectionProvisional/modelSelectionWrites 簿记未还原，
  // 同步面保留 models 表命中即写（与原体非 provisional 分支同形）。
  const applyRefusalFallback = (notice: RefusalFallbackNotice, retractedCount: number, retractedUuidsFieldPresent: boolean): void => {
    refusalFallbackNotice.value = notice;
    currentMainLoopModel.value = notice.fallbackModel;
    (session.lastServedModel as StoreSignal<string | null | undefined>).value = notice.fallbackModel;
    const models = (claudeConfigSig.value as { models?: unknown } | undefined)?.models;
    let pickerSynced = false;
    if (models !== undefined) {
      const hit = findModelEntry(notice.fallbackModel, models);
      pickerSynced = hit !== undefined;
      if (hit !== undefined) modelSelection.value = hit.value;
    }
    void rereadAppliedSettings({ model: false });
    session.logEvent("refusal_fallback_received", {
      directionRetry: notice.direction === "retry",
      pickerSynced,
      retractedUuidsFieldPresent,
      retractedCount,
    });
  };
  // 原 @3826760 adoptAppliedEffort：CLI settings 回包采纳（ultracode/ultrathink/effort）。
  // t.available/level/ultracode = 乐观写已发生的源标记（防回写覆盖）。
  const adoptAppliedEffort = (
    e: Record<string, unknown> | undefined,
    t: { available?: boolean; ultracode?: boolean; level?: boolean } = {},
  ): void => {
    if (e === undefined) return;
    if (e.ultracodeAvailable !== undefined) {
      cliReportsUltracode = true;
      if (!t.available) reportedUltracodeAvailable.value = e.ultracodeAvailable as boolean;
    }
    if (!t.available) (session.ultrathinkAvailable as StoreSignal<boolean>).value = e.ultrathinkAvailable === true;
    if (!t.ultracode && e.ultracodeRequested !== undefined) ultracodeEnabled.value = e.ultracodeRequested as boolean;
    if (!t.level && typeof e.effort === "string") {
      effortSeeded = true;
      if (effortLevel.value !== e.effort) {
        effortLevel.value = e.effort;
        shownLevelUnpicked = true;
      }
    }
  };
  // 原 @3827490 adoptCliReportedModel：applied.model → modelSelection 同步
  // （原 currentModelInfo 分支未还原——如实缺位，其余 1:1）。
  const adoptCliReportedModel = (e: string): void => {
    // 原体 @197863/197878：采纳路径清 modelSelectionProvisional（status/回读后
    // 不再以 provisional 实参触发 rereadAppliedSettings）。
    modelSelectionProvisional = false;
    const t = (claudeConfigSig.value as { models?: unknown } | undefined)?.models;
    if (t === undefined) return;
    const n = (Array.isArray(t) ? (t as Array<Record<string, unknown>>).find((i) => i.value !== "default" && i.resolvedModel === e) : undefined) ?? findModelEntry(e, t);
    if (n !== undefined) modelSelection.value = n.value as string;
  };
  // 原 @3827560 rereadAppliedSettings：get_applied_settings 回读并采纳。
  // effortChangeCount/ultracodeChangeCount/modelSelectionWrites/modelSwitches 簿记未
  // 还原 → t 参数全部按"无乐观写"处理（available 恒传 true 防 available 面回写）。
  const rereadAppliedSettings = async (e: { model?: boolean; effort?: boolean } = {}): Promise<void> => {
    const ch = claudeChannelId;
    if (ch === undefined) return;
    const prevMainLoopModel = currentMainLoopModel.peek();
    let applied: Record<string, unknown> | undefined;
    try {
      const reply = (await queueSettingsApply(() => connection.sendRequest({ type: "get_applied_settings" } as never, ch))) as {
        applied?: Record<string, unknown>;
      };
      applied = reply?.applied;
    } catch (c) {
      console.error("Failed to re-read applied Claude settings:", c);
      return;
    }
    if (applied === undefined || claudeChannelId !== ch) return;
    // 原 available = this.modelSwitches!==s（s 为本函数入口快照）——簿记未还原且还原树
    // 无并发模型切换计数 → 单流下恒 false（即采纳），同原体主路径。
    adoptAppliedEffort(applied, { level: e.effort === false, available: false });
    if (e.model !== false && applied.model !== prevMainLoopModel) {
      currentMainLoopModel.value = applied.model as string;
      (session.lastServedModel as StoreSignal<string | null | undefined>).value = undefined;
      adoptCliReportedModel(applied.model as string);
    }
  };
  /* ── 回退逐出（原 ope @3797785 / evictRetractedMessages @3801110 /
   *    shiftIndicesPastEvicted @3801188 / Nh @3570227）── */
  // 原 userDialogResolved 消费者 @3770103（会话构造期订阅）——dialog 解析后按
  // retractedMessageUuids 逐出 transcript 行；fable overage 弹层一次性置位。
  sessionDisposables.push(
    connection.userDialogResolved.subscribe((r) => {
      if (r.channelId !== claudeChannelId) return;
      if (r.dialogKind === "fable_overage_consent_prompt") {
        hasShownFableOverageNotification = true;
        return;
      }
      if (r.dialogKind !== "refusal_fallback_prompt") return;
      const uuids = retractedUuidsOf(r.payload);
      const next = evictRetractedMessages(messages.value, uuids, "dialog_resolution");
      if (next !== messages.value) messages.value = next;
    }),
  );
  // Nh @3570227 —— 谓词计数
  const countMatching = (e: ChatMessage[], t: (row: ChatMessage) => boolean): number => {
    let n = 0;
    for (const i of e) n += Number(!!t(i));
    return n;
  };
  // 原 @3801188 shiftIndicesPastEvicted：回放插入边界/teleport 计数随逐出前移
  const shiftIndicesPastEvicted = (rows: ChatMessage[], pred: (row: ChatMessage) => boolean): void => {
    const count = (arr: ChatMessage[]): number => countMatching(arr, pred);
    replayInsertIndex -= count(rows.slice(0, Math.max(0, replayInsertIndex)));
    const i = teleportedMessageCount.peek();
    if (i !== undefined && i > 0) {
      const o = count(rows.slice(0, i));
      if (o > 0) teleportedMessageCount.value = i - o;
    }
  };
  // ope @3797785 —— 按 uuid 集过滤行
  const evictRowsByUuids = (rows: ChatMessage[], uuids: string[]): { messages: ChatMessage[]; evictedCount: number } => {
    if (uuids.length === 0) return { messages: rows, evictedCount: 0 };
    const wanted = new Set(uuids);
    const kept = rows.filter((o) => o.uuid === undefined || !wanted.has(o.uuid));
    return kept.length === rows.length ? { messages: rows, evictedCount: 0 } : { messages: kept, evictedCount: rows.length - kept.length };
  };
  // 原 @3801110 evictRetractedMessages（banner/supersedes/dialog_resolution 三 lane 埋点）
  const evictRetractedMessages = (rows: ChatMessage[], uuids: string[], lane: "banner" | "supersedes" | "dialog_resolution"): ChatMessage[] => {
    if (uuids.length === 0) return rows;
    const { messages: kept, evictedCount } = evictRowsByUuids(rows, uuids);
    const wanted = new Set(uuids);
    if (evictedCount > 0) shiftIndicesPastEvicted(rows, (l) => l.uuid !== undefined && wanted.has(l.uuid));
    const present = new Set(rows.flatMap((l) => (l.uuid === undefined ? [] : [l.uuid])));
    const previouslyEvicted = uuids.filter((l) => !present.has(l) && evictedWireUuids.has(l)).length;
    for (const l of uuids) if (present.has(l)) evictedWireUuids.add(l);
    session.logEvent("refusal_fallback_evicted", {
      laneBanner: lane === "banner",
      laneSupersedes: lane === "supersedes",
      laneDialogResolution: lane === "dialog_resolution",
      laneReplay: false,
      requestedCount: uuids.length,
      evictedCount,
      previouslyEvictedCount: previouslyEvicted,
    });
    return kept;
  };
  const readChannel = async (stream: PushStream<unknown>, channel: string): Promise<void> => {
    try {
      for await (const frame of stream) {
        if (channel !== claudeChannelId) continue; // 通道已被替代
        try {
          processFrame(frame as Record<string, unknown>);
        } catch (e) {
          console.warn("store: failed to process frame", e);
        }
      }
    } catch (e) {
      if (channel === claudeChannelId) {
        error.value = e instanceof Error ? e.message : String(e);
      }
    } finally {
      if (channel === claudeChannelId) {
        // 流干净结束但未收到 result：标记连接中断（原版 surfaceStrandedSendOnCleanStreamEnd 简版）
        if (busy.value && error.peek() === undefined) {
          error.value =
            "The connection to Claude Code ended before this message completed — it may not have been processed, so please send it again.";
          busy.value = false;
          visiblyBusy.value = false;
        }
      }
    }
  };

  const ensureChannel = async (): Promise<string> => {
    if (claudeChannelId !== undefined && connection.streams.has(claudeChannelId)) return claudeChannelId;
    return launchChannel();
  };

  // 原 modelSelectionProvisional @194826：launch 以 config.modelSetting 种子时置位
  // （adoptCliReportedModel/status 回包采纳后清位）。status+connectSnapshot 帧 →
  // rereadAppliedSettings({model: provisional}) @198483 的实参源。
  let modelSelectionProvisional = false;

  // 有意添加(非原版):启动去重。原幂等守卫靠 `streams.has(claudeChannelId)`,但
  // streams.set 发生在下方 `await Promise.resolve()` 之后 —— 同一微任务批次内的第二个
  // 调用者(boot 时 preloadConnection 的两个 then 回调 / 同批两个 sessionQuery)会看到
  // claudeChannelId 已置而 streams 还空 → 守卫失效 → 拉起第二个 CLI 进程,败者成孤儿
  // 通道(其帧被 readChannel 的 `channel !== claudeChannelId` 静默丢弃 → 消息发进孤儿、
  // 界面永不回复)。用 in-flight promise 把守卫变成原子的。
  let launchInFlight: Promise<string> | undefined;

  const launchChannel = (): Promise<string> => {
    // 原体 @196377-196381 launchClaude 首行幂等：已有通道直接返回（boot 中
    // preloadConnection 于 activeSession 效应每次触发都会调，双跑/双会话激活不重发）。
    if (claudeChannelId !== undefined && connection.streams.has(claudeChannelId)) return Promise.resolve(claudeChannelId);
    if (launchInFlight !== undefined) return launchInFlight;
    const run = doLaunchChannel().finally(() => {
      if (launchInFlight === run) launchInFlight = undefined;
    });
    launchInFlight = run;
    return run;
  };

  const doLaunchChannel = async (): Promise<string> => {
    const chId = `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    setChannel(chId);
    turnComplete = true;
    const cwdValue = cwd.peek() || String((context.defaultCwd as any)?.peek?.() ?? (context.defaultCwd as any)?.value ?? "");
    // 原版 @196392-196405 会话级 launchClaude 九参:resume=sessionId.value;
    // freshStartIfUnresumable = sessionId 有值 && 非 remote && 本地无 assistant
    // 回复(恢复历史会话而本地无 transcript 时,宿主 resume 失败则新开——
    // freshStartIfUnresumable @196437:sessionId!==void 0 && !isRemote &&
    // !showsAssistantReplies)。此前 launch 不带 resume → 点历史会话/reload
    // 恢复面板后一律全新 CLI 会话 → 聊天区空白(真机 2026-11-20)。
    const resume = sessionIdSig.peek();
    const freshStartIfUnresumable =
      resume !== undefined &&
      !isRemote.peek() &&
      !messages.peek().some((m) => m.type === "assistant" && !m.isSynthetic);
    // 原体 @196395-196399：模型未选/provisional 时以 config.modelSetting 种子并置
    // provisional（status+connectSnapshot 的 rereadAppliedSettings 实参源）。
    if (!modelSelection.peek() || modelSelectionProvisional) {
      modelSelectionProvisional = true;
      modelSelection.value = (claudeConfigSig.peek() as { modelSetting?: string } | undefined)?.modelSetting;
    }
    // 原体 @196385-196401：`this.claudeChannelId = t; let n = await this.getConnection();`
    // ——通道信号写入即同步冲刷引擎效应（signals 批末同步 MV @177379）→
    // engine_ui_state 先于 launch_claude 出站（原版实测位 13/14）。还原引擎效应为
    // 微任务调度（engineSurface.createEffect @105-135，文件外）→ 此处让出一个微任务
    // 位引擎问询先出站，与原版线序 1:1。
    await Promise.resolve();
    // 让出期间若本次启动已被取代(restart 拆通道清空 / 另一次启动接管),放弃出站 ——
    // 否则会给一个已死的 chId 拉起孤儿 CLI 进程。
    if (claudeChannelId !== chId) return chId;
    connection.launchClaude(chId, cwdValue, {
      resume,
      permissionMode: permissionMode.peek(),
      thinkingLevel: thinkingLevel.peek(),
      freshStartIfUnresumable,
    });
    const stream = connection.streams.get(chId);
    if (stream) void readChannel(stream, chId);
    return chId;
  };

  /* ── send（原版 @196089 + m$e @190615 + bfe @191692 主路径） ── */
  const selectionsEqual = (
    a: { filePath?: string; startLine?: number; endLine?: number; startColumn?: number; endColumn?: number; selectedText?: string } | undefined,
    b: { filePath?: string; startLine?: number; endLine?: number; startColumn?: number; endColumn?: number; selectedText?: string } | undefined,
  ): boolean => {
    if (a === b) return true;
    if (!a || !b) return false;
    return (
      a.filePath === b.filePath &&
      a.startLine === b.startLine &&
      a.endLine === b.endLine &&
      a.startColumn === b.startColumn &&
      a.endColumn === b.endColumn &&
      a.selectedText === b.selectedText
    );
  };
  const send = async (
    text: string,
    attachments?: unknown[],
    allowSelection = true,
    origin?: { kind: string },
    opts: { inlinePastes?: unknown[]; priority?: string; skipAppendUserRow?: boolean; expandMentions?: boolean; clientComposed?: boolean } = {},
  ): Promise<void> => {
    const isSlash = (origin?.kind === "human" && text.trimStart().startsWith("/")) || text.trimStart().startsWith("/");
    const sel = selection.peek() as
      | { filePath?: string; startLine?: number; endLine?: number; startColumn?: number; endColumn?: number; selectedText?: string }
      | undefined;
    let selToSend: typeof sel | undefined;
    if (allowSelection && !selectionsEqual(lastSentSelection, sel)) {
      selToSend = sel;
      lastSentSelection = sel ? { ...sel } : undefined;
    }
    const selectionTag = selToSend?.filePath
      ? selToSend.selectedText
        ? `<ide_selection>The user selected ${
            typeof selToSend.startLine === "number" && typeof selToSend.endLine === "number"
              ? `the lines ${selToSend.startLine} to ${selToSend.endLine} `
              : ""
          }from ${selToSend.filePath}:\n${selToSend.selectedText}\n\nThis may or may not be related to the current task.</ide_selection>`
        : `<ide_opened_file>The user opened the file ${selToSend.filePath} in the IDE. This may or may not be related to the current task.</ide_opened_file>`
      : undefined;
    // 原 m$e @190633：{ file, dataUrl } → Anthropic image/document 块；已结构化的块直接透传
    const attachmentBlocks: unknown[] = [];
    for (const att of attachments ?? []) {
      if (att && typeof att === "object" && "dataUrl" in att && "file" in att) {
        const { file, dataUrl } = att as { file: { name?: string; type?: string }; dataUrl?: string };
        if (typeof dataUrl !== "string") continue;
        const commaIdx = dataUrl.indexOf(",");
        if (commaIdx === -1) continue;
        const header = dataUrl.slice(0, commaIdx);
        const b64 = dataUrl.slice(commaIdx + 1);
        const mimeMatch = /data:([^;]+)/.exec(header);
        const mime = (mimeMatch?.[1] ?? file.type ?? "application/octet-stream").toLowerCase();
        if (mime === "image/jpeg" || mime === "image/png" || mime === "image/gif" || mime === "image/webp") {
          attachmentBlocks.push({ type: "image", source: { type: "base64", media_type: mime, data: b64 } });
        } else if (mime === "application/pdf") {
          attachmentBlocks.push({
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: b64 },
            title: file.name ?? "document.pdf",
          });
        } else {
          try {
            const bin = atob(b64);
            const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
            const decoded = new TextDecoder().decode(bytes);
            attachmentBlocks.push({
              type: "document",
              source: { type: "text", media_type: "text/plain", data: decoded },
              title: file.name ?? "attachment.txt",
            });
          } catch {
            /* 解码失败跳过坏附件 */
          }
        }
      } else {
        attachmentBlocks.push(att);
      }
    }
    // 原 qqt @190558：@terminal:<name> 展开为 <terminal name="..."> 块
    const terminalBlocks: unknown[] = [];
    if (opts.expandMentions !== false && text.includes("@terminal:")) {
      const matches = [...text.matchAll(/@terminal:([^\s]+)/g)];
      for (const match of matches) {
        const terminalName = match[1];
        if (!terminalName) continue;
        try {
          const resp = (await sessionQuery({ type: "get_terminal_contents", terminalName })) as
            | { content?: string | null }
            | undefined;
          if (typeof resp?.content === "string" && resp.content.length > 0) {
            terminalBlocks.push({
              type: "text",
              text: `<terminal name="${terminalName}">\n${resp.content}\n</terminal>`,
            });
          }
        } catch {
          /* 无通道或终端内容拉取失败不阻断发送 */
        }
      }
    }
    const hasExtraBlocks = attachmentBlocks.length > 0 || terminalBlocks.length > 0 || Boolean(selectionTag);
    const uuid = globalThis.crypto.randomUUID();
    const userFrame: Record<string, unknown> = {
      type: "user",
      uuid,
      session_id: "",
      parent_tool_use_id: null,
      ...(origin ? { origin } : {}),
      message: {
        role: "user",
        content: hasExtraBlocks
          ? [
              ...(selectionTag ? [{ type: "text", text: selectionTag }] : []),
              ...attachmentBlocks,
              ...terminalBlocks,
              ...(text.trim() !== "" || attachmentBlocks.length === 0 ? [{ type: "text", text }] : []),
            ]
          : text,
      },
      ...(opts.inlinePastes && opts.inlinePastes.length > 0 ? { inline_pastes: [...opts.inlinePastes] } : {}),
      ...(opts.priority ? { priority: opts.priority } : {}),
      ...(opts.clientComposed ? { client_composed: true } : {}),
      timestamp: new Date().toISOString(),
    };
    const row = rowFromFrame({ ...userFrame });
    // 原 @196089：turn 运行中/已有排队 → 本地行进 heldPrompts 队列（CLI 侧仍
    // 立即 sendInput，由 CLI 缓冲；UI 显示 "You, queued" 直到被拾取）。
    const turnRunningOrQueued = busy.peek() || turnStarting || heldPrompts.peek().length > 0;
    const held = row !== undefined && turnRunningOrQueued;
    if (row && !held && !opts.skipAppendUserRow) {
      messages.value = [...messages.value, row];
      hasConversationContent.value = true;
    }
    if (!summary.peek() && !isSlash) summary.value = text;
    lastModifiedTime.value = Date.now();
    if (held) {
      // 原体 @3790297:held 分支仅入队,不入 messages;随后无条件走到 sendInput
      // (CLI 侧缓冲排队消息)。此前提前 return → 排队消息对 CLI 完全丢失,
      // 拾取仅回放 UI 行(审计 2026-11-21)。
      heldPrompts.value = [...heldPrompts.peek(), { uuid, message: row! }];
    }
    busy.value = true;
    visiblyBusy.value = true;
    turnComplete = false;
    promptSuggestion.value = null;
    const ch = await ensureChannel();
    connection.sendInput(ch, userFrame, false);
  };

  /* ── held prompts 拾取（原 heldPickupFor/noteTurnStart/appendPickedUp/
   *    releaseHeldPrompts @196246-196295）── */
  const heldPickupFor = (frame: Record<string, unknown>): { pickedUp: Array<{ uuid: string; message: ChatMessage; notice?: ChatMessage }>; startsTurn: boolean } => {
    const held = heldPrompts.peek();
    const none = { pickedUp: [] as typeof held, startsTurn: false };
    if (typeof frame !== "object" || frame === null) return none;
    if (frame.type === "command_lifecycle") {
      const idx = held.findIndex((o) => o.uuid === frame.command_uuid);
      if (frame.state === "started") {
        return { pickedUp: idx === -1 ? [] : held.slice(0, idx + 1), startsTurn: !turnHadReplyFrame };
      }
      if (
        idx !== -1 &&
        (frame.state === "completed" || frame.state === "cancelled" || frame.state === "discarded" || frame.state === "refused")
      ) {
        return { pickedUp: held.slice(idx, idx + 1), startsTurn: false };
      }
      return none;
    }
    if (frame.type === "user" && "isReplay" in frame && frame.isReplay) {
      const idx = held.findIndex((o) => o.uuid === frame.uuid);
      if (idx === -1) return none;
      return { pickedUp: held.slice(0, idx + 1), startsTurn: !turnHadReplyFrame };
    }
    return none;
  };
  const noteTurnStart = (startsTurn: boolean, hadHeld: boolean): void => {
    if (startsTurn) {
      turnStarting = true;
      if (hadHeld) {
        turnHadReplyFrame = false;
        busy.value = true;
        visiblyBusy.value = true;
        turnComplete = false;
      }
    }
  };
  const appendPickedUp = (rows: ChatMessage[], picked: Array<{ uuid: string; message: ChatMessage; notice?: ChatMessage }>): void => {
    for (const { uuid, message, notice } of picked) {
      if (rows.some((s2) => s2.uuid === uuid)) continue;
      rows.push(message);
      if (notice) rows.push(notice);
    }
  };
  const releaseHeldPrompts = (keep: (h: { uuid: string }) => boolean): void => {
    const picked = heldPrompts.peek().filter((h) => !keep(h));
    if (picked.length === 0) return;
    const rows = [...messages.value];
    appendPickedUp(rows, picked);
    messages.value = rows;
    hasConversationContent.value = rows.length > 0;
    heldPrompts.value = heldPrompts.peek().filter(keep);
  };

  /* ── 方法面（形状照录原版会话类） ── */

  const insertMetaMessage = (text: string, away = false): void => {
    messages.value = [...messages.value, metaRow(text, away)];
    hasConversationContent.value = messages.value.length > 0;
  };

  // 带通道查询：信封级 channelId（宿主 withChannel 路由，见 webview-shape-contracts）
  const sessionQuery = async (request: Record<string, unknown>): Promise<unknown> => {
    const ch = await ensureChannel();
    return connection.sendRequest(request as never, ch);
  };

  // ── 启动钩子 / UserPromptSubmit 钩子（原体 @195045-195049；spinner/hooks 文案读取面）──
  const startupHooksRunning = sig(0); // 原 startupHooksRunning = Le(0) @195045
  const userPromptSubmitHooksRunning = sig(false); // 原 userPromptSubmitHooksRunning = Le(!1) @195046
  let userPromptSubmitHooksTimer: ReturnType<typeof setTimeout> | undefined; // 原 @195047
  let userPromptSubmitHooksMinShownTimer: ReturnType<typeof setTimeout> | undefined; // 原体赋值未显式声明
  const userPromptSubmitHooksReported = new Set<string>(); // 原 @195049
  const HOOKS_DELAY_MS = 1000; // 原 rJt @194478
  const HOOKS_MIN_SHOWN_MS = 1000; // 原 sJt @194479

  // 原体 canLogEvents @198226：Boolean(this.connection.value && this.claudeChannelId)；
  // 还原树为单连接（connection 结构上恒在）→ 只看通道
  function canLogEvents(): boolean {
    return Boolean(claudeChannelId);
  }

  // 原体 noteUserPromptSubmitHooks @195539-195569（1:1；e=钩子计数，t=true 时连带清最短显示计时）
  function noteUserPromptSubmitHooks(e: number, t = false): void {
    if (e > 0) {
      userPromptSubmitHooksTimer ??= setTimeout(() => {
        if (userPromptSubmitHooksRunning.value) return;
        userPromptSubmitHooksRunning.value = true;
        userPromptSubmitHooksMinShownTimer = setTimeout(() => {
          userPromptSubmitHooksMinShownTimer = undefined;
          if (userPromptSubmitHooksTimer === undefined) userPromptSubmitHooksRunning.value = false;
        }, HOOKS_MIN_SHOWN_MS);
        const n = busy.value
          ? "user_prompt_submit_hooks_shown"
          : "user_prompt_submit_hooks_unseen";
        if (!userPromptSubmitHooksReported.has(n) && canLogEvents()) {
          userPromptSubmitHooksReported.add(n);
          session.logEvent(n, {});
        }
      }, HOOKS_DELAY_MS);
      return;
    }
    clearTimeout(userPromptSubmitHooksTimer);
    userPromptSubmitHooksTimer = undefined;
    if (t) {
      clearTimeout(userPromptSubmitHooksMinShownTimer);
      userPromptSubmitHooksMinShownTimer = undefined;
    }
    if (userPromptSubmitHooksMinShownTimer === undefined) userPromptSubmitHooksRunning.value = false;
  }

  // 原体 logEventOnceProcessReady @198239-198241 + flushEventsAwaitingProcess @198243-198252（1:1）
  function logEventOnceProcessReady(eventName: string, eventData?: Record<string, unknown>): void {
    eventsAwaitingProcess.push({ eventName, eventData });
    flushEventsAwaitingProcess();
  }
  function flushEventsAwaitingProcess(): void {
    if (readyChannelId === undefined || readyChannelId !== claudeChannelId) return;
    for (const { eventName, eventData } of eventsAwaitingProcess.splice(0))
      session.logEvent(eventName, eventData);
  }

  // 原体 pluginReloadFailed=Le(!1) @3818960(store 层);门面 reloadPlugins 按
  // 通道写值(t===claudeChannelId 时 failed>0 → true,catch → true)——此前是
  // 对象属性内联 sig,方法体无法引用,恒 false → 重启横幅永不亮(审计 2026-11-21)。
  const pluginReloadFailedSig = sig(false);

  // 原体 settingsApplyChain=Promise.resolve();queueSettingsApply(e,t={isWrite:!0})
  // @1942xx 族:设置应用串行链(前序失败继续执行下一写)。写计数(settingsWritesPending)
  // 消费面未还原,暂不加计数。
  let settingsApplyChain: Promise<unknown> = Promise.resolve();
  const queueSettingsApply = <T,>(task: () => Promise<T>): Promise<T> => {
    const run = settingsApplyChain.then(task, task);
    settingsApplyChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const session: Record<string, any> & { claudeChannelId?: string } = {
    connection,
    context,
    /* 信号面 */
    messages,
    busy,
    pendingInput, // 原 pendingInput = Le(!1) @194882（D0 构造即有；applyReportedState 写面）
    // config = state 信号（原版 @195081 `config = Bn(() =>
    // this.connection.value?.config.value)`——update_state/init 载荷，含
    // experimentGates；曾误映射 claudeConfig（CLI config，无 experimentGates）→
    // ChatComposer `experimentGates.tengu_lantern_sconce` 读 undefined → 整树卸载
    // → 真机"什么也不显示"（真机空白事故二，2026-11-15）
    config: context.config as never,
    claudeConfig: context.claudeConfig as never,
    // drawnClaudeConfig(原 @195094 Bn:claudeConfig ?? storedClaudeConfig)——
    // 此前恒 undefined → Model 弹窗 models 空(无法加载模型列表)
    drawnClaudeConfig: context.claudeConfig as never,
    usageData,
    streamTps,
    enhancePrompt: (text: string, opts?: { model?: string }) => {
      const currentModel = opts?.model ?? (modelSelection.peek() as string | undefined);
      return connection.enhancePrompt(text, { model: currentModel, channelId: claudeChannelId });
    },
    // bookmarkHost（原 @195082：bookmarksSupported===true → 返回 **connection
    // 宿主面**（getSessionBookmarks/getBookmarkedResponses/updateSessionBookmark
    // 三方法，connection.ts 1:1 @179607-179630），否则 undefined → header 书签
    // 按钮 null。此前支持时返回空对象 {} → 真机点击 "host.getSessionBookmarks
    // is not a function"（2026-11-19 磁盘日志实锤）。支持性来自
    // state.bookmarksSupported；config.value 读入 useSignals 捕获集→到达后按钮出现）
    bookmarkHost: () =>
      (context.config as { value?: Record<string, unknown> }).value?.bookmarksSupported === true
        ? {
            getSessionBookmarks: (id: string) => connection.getSessionBookmarks(id),
            getBookmarkedResponses: (id: string, uuids: string[]) =>
              connection.getBookmarkedResponses(id, uuids),
            updateSessionBookmark: (id: string, uuid: string, bookmark?: unknown) =>
              connection.updateSessionBookmark(id, uuid, bookmark),
          }
        : undefined,
    // 原体 session.permissionRequested=new oc @3763235 + onPermissionRequested @3865302
    // —— 权限卡片推送事件（tool_permission_request 处理器 emit；boot 经此注册
    // 系统通知/diff 消费者 eBt @6015128）。此前事件面缺失（审计 2026-11-21）。
    permissionRequested: permissionRequestedEvent,
    onPermissionRequested: (fn: (req: PermissionRequest) => void) => permissionRequestedEvent.subscribe(fn),
    runningAgentCalls: sig(new Map<string, unknown>()),
    foregroundCalls,
    autoDefaultNudge: sig<unknown>(undefined),
    worktree: sig<{ path?: string; name?: string } | undefined>(undefined),
    // 原体 @3784261 applySelectionUpdate(e)：dismissedSelection 抑制面（关闭文档后
    // 同文件浅选区不复活）+ 真写选区信号。此前 () => {} no-op → document_closed
    // 逐出链断裂、选区 chip 残留（审计 2026-11-21）。
    applySelectionUpdate: (v: unknown): void => {
      if (v && dismissedSelection) {
        const d = dismissedSelection as Record<string, unknown>;
        const r = v as Record<string, unknown>;
        if ((r.startColumn === undefined && !r.selectedText && r.filePath === d.filePath) || selectionEquals(v, d)) {
          dismissedSelection = v;
          return;
        }
      }
      dismissedSelection = undefined;
      selection.value = v;
    },
    backgroundTasksRefused,
    /**
     * 原版 session.runInBackground @3811733 —— 把前台 tool_use 移到后台。
     * 逐个发 `run_in_background`（宿主 src/bridge/cliBridgeManager.ts:4266 路由），
     * allSettled 后聚合出 moved/disabled/failed/not_found；
     * disabled 时置 backgroundTasksRefused（之后整行隐藏）并打点。
     */
    runInBackground: async (ids: string[]): Promise<string> => {
      const ch = claudeChannelId;
      if (ch === undefined) return "failed";
      const settled = await Promise.allSettled(
        ids.map((toolUseId) => connection.sendRequest({ type: "run_in_background", toolUseId } as never, ch)),
      );
      const ok = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value as Record<string, unknown>] : []));
      const outcome = ok.some((r) => r.backgrounded === true)
        ? "moved"
        : ok.some((r) => r.disabled === true)
          ? "disabled"
          : ok.length < settled.length || ok.some((r) => r.error !== undefined)
            ? "failed"
            : "not_found";
      if (outcome === "disabled") backgroundTasksRefused.value = true;
      session.logEvent("run_in_background", {
        calls: ids.length,
        moved: outcome === "moved",
        not_found: outcome === "not_found",
        disabled: outcome === "disabled",
        failed: outcome === "failed",
      });
      return outcome;
    },
    /** 原版 session.stopSubagent @3811893 —— 停掉子代理；工作中的本地记为 killed。 */
    stopSubagent: async (taskId: string) => {
      const ch = claudeChannelId;
      if (ch === undefined) throw new Error("No running Claude process");
      const reply = (await connection.sendRequest({ type: "stop_subagent", taskId } as never, ch)) as { error?: string };
      if (reply?.error !== undefined) throw new Error(reply.error);
      const agent = (agentMapAgents.peek() as Map<string, { status?: string }>).get(taskId);
      if (agent?.status === "working") agentMapAgents.value = patchAgent(agentMapAgents.peek(), taskId, { status: "killed" });
    },
    /**
     * 原版 session.openPlan @3816079 —— 打开会话计划（宿主 open_plan 路由：
     * inEditor→openFile(pin) 否则 reveal/openMarkdownPreview）。
     * 返回 "opened"/"none"；无连接或无通道 → "unavailable"。
     */
    openPlan: async (inEditor: boolean): Promise<string> => {
      const ch = claudeChannelId;
      if (ch === undefined) return "unavailable";
      const reply = (await connection.sendRequest({ type: "open_plan", channelId: ch, inEditor } as never, ch)) as {
        opened?: boolean;
      };
      return reply?.opened ? "opened" : "none";
    },
    /** 原版 session.openExportDocument @3806057 —— 打开导出文档（filename 可选）；error → throw。 */
    openExportDocument: async (filename?: string) => {
      const ch = claudeChannelId;
      if (ch === undefined) throw new Error("Saving a file is not available here");
      const reply = (await connection.sendRequest({ type: "open_export_document", channelId: ch, filename } as never, ch)) as {
        error?: string;
      };
      if (reply?.error !== undefined) throw new Error(reply.error);
    },
    /** 原版 session.getTaskOutput @3811900 —— 背景任务输出轮询（AgentMapDialog 的 NRt）。 */
    getTaskOutput: async (taskId: string) => {
      const ch = claudeChannelId;
      if (ch === undefined) throw new Error("No running Claude process");
      const reply = (await connection.sendRequest({ type: "get_task_output", taskId } as never, ch)) as {
        error?: string;
        output?: string;
        totalBytes?: number;
        truncated?: boolean;
      };
      if (reply?.error !== undefined || reply?.output === undefined || reply?.totalBytes === undefined || reply?.truncated === undefined)
        throw new Error(reply?.error ?? "No output in the reply");
      return { output: reply.output, totalBytes: reply.totalBytes, truncated: reply.truncated };
    },
    // 原体门面 @3816849:getSubagentTranscript(agentId, since) → wire 发
    // {type:"get_subagent_transcript",sessionId,agentId,...after}(after={count,uuid}
    // 增量游标;agentId 空白或无 sessionId → {frames:[]});响应 error 抛出、
    // messages 解包为 frames。此前会话门面缺此方法 → AgentMap transcript
    // 调用即 TypeError 整树崩(审计 2026-11-21;connection.ts:606 wire 本就有)。
    getSubagentTranscript: async (agentId: string, since?: { count: number; uuid: string }) => {
      const sid = sessionIdSig.peek();
      if (sid === undefined || agentId === "") return { frames: [] };
      const reply = (await connection.getSubagentTranscript(sid, agentId, since as never)) as {
        error?: string;
        messages?: unknown[];
        from?: unknown;
      };
      if (reply?.error !== undefined) throw Error(reply.error);
      return { frames: reply?.messages ?? [], ...(reply?.from !== undefined && { from: reply.from }) };
    },
    // 原体门面 @3816989:askSideQuestion(question, history, signal) → launchClaude
    // → connection.askSideQuestion(channelId, question, history, signal)(signal 作
    // sendRequest 第三参支持 abort)。此前门面缺此方法 → 侧问提交即 TypeError,
    // 面板永久卡 pending(审计 2026-11-21)。
    askSideQuestion: async (
      question: string,
      history: Array<{ question: string; response: string; fallbackNotice?: string }>,
      signal?: AbortSignal,
    ) => {
      const ch = await ensureChannel();
      return connection.askSideQuestion(ch, question, history, signal);
    },
    // 原体 mainAgentCalls=Le([]) @195000 + mainAgentCallIndex=new Map @195001:
    // 主循环 agent 调用记录(assistant 帧 keep 流,SubagentTranscript recordBase
    // 经 wLt @273361 消费)。population 管道 = 下方三方法 + processFrame/
    // loadFromServer 喂入(原体 noteMainAgentCalls @198728 族)。
    mainAgentCalls,
    noteMainAgentCalls,
    noteMainAgentSendsDelivered,
    resetMainAgentCalls,
    rateMessage: sig<unknown>(undefined),
    // 原体门面 @3840509:可调用 async 方法(缺通道抛 "No active session"),
    // 委托 connection.rewindCode 发 {type:"rewind_code",userMessageId,dryRun}。
    // 此前占位为 sig 信号对象 → RewindDialog/MessageRow 按函数调用即 TypeError,
    // dryRun 探测恒败 → code/both 回滚选项永不出现(审计 2026-11-21)。
    // 有意添加(非原版):会话级路由覆盖信号(药丸 ✓ 展示)与设置方法(带通道信封;宿主按通道实例键控)。
    providerRoutingOverride,
    getSessionProviderRouting: async () => {
      const reply = (await sessionQuery({ type: "get_session_provider_routing" })) as {
        sessionActiveSelection?: { providerId: string; modelId: string; providerName?: string } | null;
      };
      providerRoutingOverride.value = reply?.sessionActiveSelection ?? null;
      return reply;
    },
    setSessionProviderRouting: async (selection: { providerId: string; modelId: string; providerName?: string } | null) => {
      const reply = (await sessionQuery({ type: "set_session_provider_routing", selection })) as {
        sessionActiveSelection?: { providerId: string; modelId: string; providerName?: string } | null;
      };
      // 宿主原样回传 selection(含 providerName);药丸标签前缀需要它,响应缺键时以请求值兜底。
      const active = reply?.sessionActiveSelection ?? null;
      providerRoutingOverride.value =
        active && selection && selection.providerId === active.providerId && selection.providerName
          ? { ...active, providerName: selection.providerName }
          : active;
      return reply;
    },
    rewindCode: async (userMessageId: string, options?: { dryRun?: boolean }) => {
      if (claudeChannelId === undefined) throw Error("No active session");
      return connection.rewindCode(claudeChannelId, userMessageId, options?.dryRun);
    },
    pastedContentId: sig<string | undefined>(undefined),
    visiblyBusy,
    isLoading,
    error,
    startupFailureReason,
    loadFailed,
    status,
    sessionId: sessionIdSig,
    permissionRequests,
    userDialogRequests,
    heldPrompts,
    composerAttachments,
    selection,
    promptCacheRecord,
    remoteRepo,
    skippedBranch,
    branchCheckoutFailed,
    currentMainLoopModel,
    analyticsDisabled,
    reportedUltracodeAvailable,
    ultracodeEnabled,
    effortAutoControl,
    surveyFollowupBox,
    startupHooksRunning,
    userPromptSubmitHooksRunning,
    permissionMode,
    permissionModeFromDefaultFallback,
    // 原 modePersist @194799 实例面 + permissionModeIsRestoreSeed 旗标(续十三
    // 2026-11-23 三键收口):adoptPersistedSessionMode @197324 置镜+旗标;
    // reconcilePersistedSessionMode/confirmCliSessionId 消费簇未还原(见挂账)。
    modePersist,
    adoptPersistedSessionMode,
    seedMirrorSessionMode: (e: string): void => modePersist.seedMirror(e),
    flushSessionModePersist,
    sessionIdHeuristic: sessionIdHeuristicSig,
    adoptHeuristicSessionId,
    get sessionIdIsHeuristic() {
      return sessionIdHeuristicSig.value;
    },
    thinkingLevel,
    autoModeAvailability,
    stackInputActive,
    promptInputActive,
    modInputActive,
    chromeMcpState,
    outputStyleList,
    feedbackDialog,
    promptSuggestion,
    proactiveSuggestions,
    awsAuthInProgress,
    agentMapAgents,
    backgroundTasks,
    subagentTasks,
    backgroundTaskIds,
    backgroundTaskOutcomes,
    teleportedMessageCount,
    teleportSavedAt,
    isRemote,
    modelSelection,
    effortLevel,
    reopenSkipped,
    initialPrompt,
    summary,
    hasPersistedTitle,
    cwd,
    hasConversationContent,
    remoteControlAvailable,
    remoteControlState,
    lastModifiedTime,
    unreadable,
    archived,
    gitBranch,
    fileSize,
    teleportedFromSessionId,
    teleportedCountSkipsMetaRows,
    remoteStatus,
    thinkingTokenEstimate,
    // 原 transcriptOnDisk 实例属性（非信号）@195664 —— 闭包镜像转发（fromServer/
    // mergeServerSessions 外部写经 setter 落到 transcriptOnDiskFlag）；loadFromServer
    // 据此决定 getSession purpose
    get transcriptOnDisk(): boolean {
      return transcriptOnDiskFlag;
    },
    set transcriptOnDisk(v: boolean) {
      transcriptOnDiskFlag = v;
    },
    advanceActivityTime: (e: number): void => {
      if (e > lastModifiedTime.peek()) lastModifiedTime.value = e;
    },
    // 原体 applyReportedState @195714-195719 逐字 —— session_states_update 行状态
    // 落会话（SessionListPanel @309660-309694 同步链消费）：
    // e==="running" 或当前 busy&&!pendingInput → advanceActivityTime(t)；
    // busy = e!=="idle"；pendingInput = e==="waiting_input"。
    applyReportedState: (e: string, t: number = Date.now()): void => {
      const wasBusyRunning = busy.peek() && !pendingInput.peek();
      if (e === "running" || wasBusyRunning) session.advanceActivityTime(t);
      busy.value = e !== "idle";
      pendingInput.value = e === "waiting_input";
    },
    isExplicit: sig(false),
    interruptReason: sig<unknown>(undefined),
    // 常量派生（深层语义未还原的置安全默认）
    heldElsewhere: sig(false),
    // 原体 @194929-194934 是计算信号,谓词为
    //   type === "user" || (type === "assistant" && isSynthetic !== true)
    // 还原版丢了 user 分支、又多了 busy —— 有 user 行无 assistant 行时判错。
    // 消费点 ChatArea(≡ 原版 @304592)。
    hasPromptOrReply: {
      get value() {
        return messages.value.some((m) => m.type === "user" || (m.type === "assistant" && m.isSynthetic !== true));
      },
    },
    // 会话能力（深层开关默认关）
    focusViewEnabled: sig(false),
    browserInstructionsDisabled: sig(false),
    listFiles: async (query: string): Promise<unknown> => {
      try {
        // 原体 connection.listFiles(e) @3461157:{type:"list_files_request",pattern:e};
        // 宿主 case "list_files_request" 读 request.pattern。此前发
        // {type:"list_files",query} —— 宿主无 case,@-mention 文件搜索静默失效。
        return await sessionQuery({ type: "list_files_request", pattern: query });
      } catch {
        return undefined;
      }
    },
    // 原体 @3784261 dismissSelection：先存 dismissedSelection（applySelectionUpdate
    // 的抑制面），再清选区。此前直清 —— 关闭文档失效判定面缺失（审计 2026-11-21）。
    dismissSelection: () => {
      dismissedSelection = selection.value;
      selection.value = undefined;
    },
    // 原体 store.setModel(e) @3824295 —— e 是 ModelEntry 对象,signal 存 e.value,
    // 上线发整个对象 l.setModel(c, e)(@3828803);宿主 setModel(e,t) 校验 t.value
    // 是 string(@3035953,"set_model: malformed request" 实锤 2026-11-18 22:09)。
    // 此前误拆字符串发送 → 真机模型切换静默失效。
    // 原 @3824295-3828xxx 全链:乐观写(modelSelection/reportedUltracodeAvailable 清空/
    // ultrathink=false/lastServedModel 清空/refusalFallbackNotice 清空)→ queueSettingsApply
    // → adoptAppliedEffort(h.applied) → applied 缺失时 reread;catch 恢复快照 + reread +
    // 错误通知。此前仅写 modelSelection、忽略回包 → ultracode 采纳链断裂(审计 2026-11-21)。
    setModel: async (model: { value: string; [k: string]: unknown }) => {
      const prevModelSelection = modelSelection.value;
      const prevLastServed = (session.lastServedModel as StoreSignal<string | null | undefined>).peek();
      const prevRefusalNotice = refusalFallbackNotice.peek();
      const prevReportedUltracode = reportedUltracodeAvailable.peek();
      modelSelection.value = model.value;
      reportedUltracodeAvailable.value = undefined;
      (session.ultrathinkAvailable as StoreSignal<boolean>).value = false;
      (session.lastServedModel as StoreSignal<string | null | undefined>).value = undefined;
      refusalFallbackNotice.value = null;
      if (claudeChannelId === undefined) return;
      try {
        const reply = (await queueSettingsApply(() => sessionQuery({ type: "set_model", model }))) as {
          applied?: Record<string, unknown>;
        };
        adoptAppliedEffort(reply?.applied, { available: modelSelection.value !== model.value });
        if (reply?.applied === undefined) void rereadAppliedSettings({ model: false });
        return;
      } catch (d) {
        if (modelSelection.value === model.value) {
          modelSelection.value = prevModelSelection;
          if (reportedUltracodeAvailable.peek() === undefined) reportedUltracodeAvailable.value = prevReportedUltracode;
          (session.lastServedModel as StoreSignal<string | null | undefined>).value = prevLastServed;
          refusalFallbackNotice.value = prevRefusalNotice;
          void rereadAppliedSettings({ model: false, effort: false });
          void session.showNotification(`Failed to set model: ${d instanceof Error ? d.message : String(d)}`, "error");
        }
        return;
      }
    },
    // 原体 store.writeEffortLevel(e) @3832438 —— 上线是 apply_settings({effortLevel})
    // (WEBVIEW_WRITABLE_SETTINGS 白名单含 effortLevel);"set_effort_level" 请求类型
    // 宿主无 case(原版无此请求),此前发送必然 Unknown request type 被吞。
    setEffortLevel: async (level: string) => {
      effortLevel.value = level;
      try {
        await sessionQuery({ type: "apply_settings", settings: { effortLevel: level } });
      } catch {}
    },
    // 原 @197329-197333 —— setPermissionModeFromPermissionRequest(mode, persist)：
    // modePersist.permissionRequestCycle/flushSessionModePersist 簿记为裁剪面，
    // 链尾 setPermissionMode(mode, persist, !1) 的 accepted/refused 结论（原
    // @197510 `return _ ? "accepted" : "refused"`，由宿主 set_permission_mode_
    // response.success 投影——cliBridgeManager.ts:6218/:6223/:6231）必须透传回
    // lNt 消费端（PermissionCard De @287613：auto 被拒回落 acceptEdits）。
    // wire userInitiated=false（原 @197437 n&&!r，n=!1）；persist falsy → "noPush"
    // （原 @197436）。本地 permissionMode 即时落值（原 @197426 if (!l) ...value = e）。
    setPermissionModeFromPermissionRequest: async (mode: string, persist: boolean): Promise<string> => {
      // 原 @197330-197333:cycle → flush → setPermissionMode(e, t, !1)。cycle 记
      // "default" 收缩意图(permissionRequestCycle 内部守卫:default 且非 dontAsk
      // 退出等),flush→tryCommit 把 launchApplied 意图落 persist_session_permission
      // _mode(特权收缩安全网,persist falsy 也要走)。
      modePersist.permissionRequestCycle(mode, permissionMode.value);
      flushSessionModePersist();
      if (!persist) return "noPush";
      permissionMode.value = mode;
      const response = (await sessionQuery({ type: "set_permission_mode", mode, userInitiated: false })) as
        | { success?: boolean }
        | undefined;
      return response !== undefined && response.success === true ? "accepted" : "refused";
    },
    toggleRemoteControl: () => {},
    openHereAnyway: () => {},
    // 原体 @195844-195995:历史会话 transcript 加载器(唯一历史通道——CLI SDK 模式
    // --resume 不回放历史,真机 2026-11-20 实锤)。单飞 + loadFailed retry 语义;
    // getSession(sessionId, transcriptOnDisk ? "transcript_open" : undefined) 拉宿主
    // 读 jsonl 的帧形状消息(宿主 get_session_response 顶层 messages,cliBridgeManager
    // :5939)→ rowFromFrame 行 → messages 整体替换 → 尾部 launch(原 @195955
    // this.launchClaude({resumeInterruptedTurn,...});resume 由 launchChannel 携带)。
    // 此前为 () => {} 空桩 → 点历史会话 transcript 永不拉取 → 聊天区空白。
    loadFromServer: (opts?: { retry?: boolean }): Promise<void> => {
      if (loadingPromiseRef.current !== undefined) return loadingPromiseRef.current;
      if (loadFailed.peek()) {
        if (!opts?.retry) return Promise.resolve();
        loadFailed.value = false;
        if (error.peek() !== undefined) error.value = undefined;
      }
      isLoading.value = true;
      let loaded = false;
      const purpose = transcriptOnDiskFlag ? "transcript_open" : undefined;
      const p = (async () => {
        const sid = sessionIdSig.peek();
        if (sid === undefined || sid === "") {
          isLoading.value = false;
          return;
        }
        // 原体 @195865 getSession 异常不吞——传播到外层 catch(@195981)置 loadFailed
        const resp = (await connection.getSession(sid, purpose)) as { messages?: unknown[] } | undefined;
        // 陈旧守卫(原 @195864:sessionId 变更即弃,isLoading 归位)
        if (resp === undefined || sessionIdSig.peek() !== sid) {
          isLoading.value = false;
          return;
        }
        // 原体 @195872：重放前 resetMainAgentCalls，随后逐帧 processMessage 喂入
        // （user/assistant 主循环帧 → noteMainAgentSendsDelivered/noteMainAgentCalls）
        resetMainAgentCalls();
        lastSentSelection = undefined;
        usageByMessageId.clear();
        {
          const n = usageData.peek();
          usageData.set({
            ...n,
            totalTokens: 0,
            inputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheCreationTokens: 0,
          });
        }
        const rows: ChatMessage[] = [];
        for (const m of resp.messages ?? []) {
          const msg = m as Record<string, unknown>;
          feedMainAgentFrame(msg);
          if (msg.type === "assistant") {
            const assistantMsg = msg.message as { id?: unknown; usage?: Record<string, unknown> } | undefined;
            if (assistantMsg?.usage && typeof assistantMsg.usage === "object") {
              updateUsage(assistantMsg.usage, typeof assistantMsg.id === "string" ? assistantMsg.id : undefined);
            }
          }
          const row = rowFromFrame(msg);
          if (row !== undefined) rows.push(row);
        }
        messages.value = rows;
        hasConversationContent.value = rows.length > 0;
        replayInsertIndex = rows.length;
        loaded = true;
        // 原体尾部 launch(resumeInterruptedTurnOnLoad/noReplyNotice/maybeReplay
        // UnansweredQuestion 面 未还原,如实缺位);通道已在则不重launch
        // (原 launchClaude 首行幂等 @196377,现内置于 launchChannel)
        if (claudeChannelId === undefined) void launchChannel();
        isLoading.value = false;
      })();
      const wrapped = p
        .catch(() => {
          // 原体 @195981-195993:失败 → isLoading 归位 + 未加载过则 loadFailed=true
          isLoading.value = false;
          if (!loaded) {
            loadFailed.value = true;
          }
        })
        .finally(() => {
          if (loadingPromiseRef.current === wrapped) loadingPromiseRef.current = undefined;
        });
      loadingPromiseRef.current = wrapped;
      return wrapped;
    },
    // 原体 @195635 isOffline:无连接 && 有 sessionId && 无消息 && 不在加载中 ——
    // activeSession watcher(原 @200172-200186)据此触发 loadFromServer
    isOffline: (): boolean =>
      claudeChannelId === undefined &&
      sessionIdSig.peek() !== undefined &&
      messages.peek().length === 0 &&
      loadingPromiseRef.current === undefined,
    // 原体 @196697-196700 restartClaude：teardownProcess(!0)（interrupt+close 旧通道
    // + resetPerProcessState 清 claudeChannelId @196723-196736）→ await launchClaude()。
    // launchChannel 现带 @196377 幂等 → 重启必须先拆旧通道,否则幂等挡死不再拉起。
    restartClaude: () => {
      error.value = undefined;
      startupFailureReason.value = undefined;
      busy.value = false;
      visiblyBusy.value = false;
      const old = claudeChannelId;
      if (old !== undefined) {
        connection.interruptClaude(old);
        connection.closeChannel(old);
        setChannel(undefined);
      }
      // 清 in-flight:否则重启会复用刚被本次拆掉的旧启动(其 chId 已关),拿回一个死通道。
      launchInFlight = undefined;
      void launchChannel();
    },
    // 原体 @3838218 openFeedbackDialog(e,t)：feedbackDisabled 拦截（弹 Xfe 通知不开窗）
    // + feedback_form_opened 埋点 + report ?? '' 归一。此前无守卫/无埋点/undefined 直落
    // feedbackDialog.report（审计 2026-11-21）。
    openFeedbackDialog: (source: string, payload?: { report?: string; onSent?: () => void }): void => {
      if (session.feedbackDisabled) {
        void session.showNotification(FEEDBACK_DISABLED_NOTICE, "info");
        return;
      }
      session.logEvent("feedback_form_opened", { source });
      feedbackDialog.value = { report: payload?.report ?? "", onSent: payload?.onSent };
    },
    insertMetaMessage,
    send,
    interrupt: () => {
      if (claudeChannelId !== undefined) connection.interruptClaude(claudeChannelId);
      busy.value = false;
      visiblyBusy.value = false;
      turnComplete = true;
    },
    // log_event（原版 eventName/eventData 信封；会话级事件带通道信封路由，
    // 宿主 cliBridgeManager case log_event 以 channelId||"" 落日志）
    logEvent: (name: string, data?: Record<string, unknown>) => {
      const ch = typeof claudeChannelId === "string" && claudeChannelId ? claudeChannelId : undefined;
      void connection.sendRequest({ type: "log_event", eventName: name, eventData: data ?? {} } as never, ch).catch(() => {});
    },
    // 曾为 `async () => undefined` 空桩：MessageRow.tsx:3440/3449/3458/3738 与
    // RewindDialog.tsx:1589/1602/1609 的 asEngine(session).showNotification(...)
    // （rewind skippedLinks 警告、fork 失败等）全部静默丢弃，从不落到宿主。
    showNotification: (
      message: string,
      severity?: "info" | "warning" | "error",
      buttons?: readonly string[],
      onlyIfNotVisible?: boolean,
    ): Promise<string | undefined> =>
      connection.showNotification(message, severity, buttons, onlyIfNotVisible),
    // 原体门面 @3810175:getConnection+launchClaude 后发裸 {type:"save_opened_memory_files"}
    // (wire @3454383 + 信道信封);错误上抛给 ChatArea 的 Reload Claude 流程 catch。
    // 此前空桩 → 重载前打开中的 memory 编辑不被保存(审计 2026-11-21)。
    saveOpenedMemoryFiles: async () => {
      await sessionQuery({ type: "save_opened_memory_files" });
    },
    // 原体门面 @3809961:launchClaude 后发 {type:"open_memory_file",row,cwd}
    // (wire @3454180;宿主 @5271 校验后在编辑器打开)。此前空桩 → 点击无反应。
    openMemoryFile: async (row: unknown) => {
      await sessionQuery({ type: "open_memory_file", row, cwd: cwd.peek() });
    },
    getUsage: async () => {
      try {
        return await channelQuery({ type: "get_usage" });
      } catch {
        return {};
      }
    },
    // 原体门面 @197121-197125(与紧邻的 getUsage @197126 同族):connection.getContextUsage
    // 与宿主 case 都早已就绪,唯独会话门面漏了这个方法 → 调用点取到 undefined 直接调用,
    // /context 对话框打开即 TypeError 且停在 "Loading context usage…"。
    getContextUsage: async () => {
      try {
        return await channelQuery({ type: "get_context_usage" });
      } catch {
        return {};
      }
    },
    // 原体门面 @3839554:launchClaude → wire {type:"submit_feedback",channelId,
    // description,saveLocally,survey}(channelId 亦在载荷,宿主 withChannel 读载荷键);
    // error → showNotification("Couldn't send feedback: …","error") + false;成功按
    // confirmSent 致谢 → true。bundlePath 分支(feedbackMode.kind==="bundle" 本地保存)
    // 依赖还原树未还原的 feedbackMode 信号,saveLocally 恒 false 时不可达,略。
    // 此前空桩恒 false → 反馈提交零出站(审计 2026-11-21)。
    submitFeedback: async (description: string, options?: { confirmSent?: boolean; survey?: unknown }) => {
      let reply: { error?: string; feedbackId?: string; bundlePath?: string } | undefined;
      try {
        const ch = await ensureChannel();
        reply = (await connection.sendRequest(
          { type: "submit_feedback", channelId: ch, description, saveLocally: false, survey: options?.survey } as never,
          ch,
        )) as { error?: string; feedbackId?: string; bundlePath?: string };
      } catch (e) {
        reply = { error: e instanceof Error ? e.message : String(e) };
      }
      if (reply?.error !== undefined) {
        void connection.showNotification(`Couldn't send feedback: ${reply.error}`, "error");
        return false;
      }
      if (options?.confirmSent)
        void connection.showNotification(
          reply?.feedbackId !== undefined ? `Thank you for your report! Feedback ID: ${reply.feedbackId}` : `Thank you for your report!`,
          "info",
        );
      return true;
    },
    submitOAuthCode: async () => {},
    closeLogin: () => {},
    login: async () => {},
    canCloseLogin: sig(false),
    // 局部 const 复用（见上方声明）；此前为 sig(true) → review 横幅门 `&& !productFeedbackDisabled`
    // 恒假，DPt 永不渲染。
    productFeedbackDisabled,
    // feedbackSavedLocally —— 原体 getter @198154（见下方 accessor）；sig 副本已删
    // refusalFallbackNotice —— 原体 Le(null) @3759420；提为局部 const（见上方声明），
    // 写面 = applyRefusalFallback @3800499 / dismissRefusalFallbackNotice @3800430 /
    // setModel 乐观清空 @3824703。此前 sig(null) 无任何写面 → 'Switched to <model>'
    // 提示条永不出现、关闭按钮无效果（审计 2026-11-21）。
    refusalFallbackNotice,
    // 原体 @3800430 dismissRefusalFallbackNotice(){this.refusalFallbackNotice.value=null}
    dismissRefusalFallbackNotice: () => {
      refusalFallbackNotice.value = null;
    },
    fastModeState: sig("off"),
    // settingsErrors —— 原体 Bn @3763637（config.claudeSettings.errors × dismissed 键
    // 过滤派生）；此前 sig([]) 无写面 → 设置解析错误横幅永不显示（审计 2026-11-21）。
    settingsErrors: settingsErrorsList,
    // claudeAiLimitsShown —— 原体 Bn @3762974（w8(authStatus) 派生）；此前 sig(false)。
    claudeAiLimitsShown,
    // archived/gitBranch/fileSize/teleportedFromSessionId/teleportedCountSkipsMetaRows/
    // remoteStatus/transcriptOnDisk/advanceActivityTime —— 已在上列命名信号面返回
    // （原 fromServer @195661-78 家族）；此处曾重复声明触发 TS1117。
    unread: sig(false),
    customTitle: sig<string | undefined>(undefined),
    getFocusView: () => false,

    /* 对话框/查询族（通道查询；原版 xIfRunning 家族） */
    getMcpServers: async () => {
      try {
        return await sessionQuery({ type: "get_mcp_servers" });
      } catch (e) {
        return { type: "get_mcp_servers_response", error: e instanceof Error ? e.message : String(e) };
      }
    },
    /* ── MCP 族(原版 wire 键名 1:1;此前发 name/url/transport/args 而宿主读
     *    serverName/callbackUrl/scope/config/cwd → 全族必败)──
     * 原体 wire @3455780-3456479:set/reconnect/authenticate/clear 全 serverName:t;
     * submit 双键 serverName+callbackUrl;add {name,scope,config,cwd}、
     * remove {name,scope,cwd}(门面补 cwd=this.cwd.value)。
     * UI 调用点 McpDialog 传参语义:name=服务器名、scope=配置作用域、config=配置对象。 */
    setMcpServerEnabled: async (name: string, enabled: boolean) => sessionQuery({ type: "set_mcp_server_enabled", serverName: name, enabled }),
    reconnectMcpServer: async (name: string) => sessionQuery({ type: "reconnect_mcp_server", serverName: name }),
    authenticateMcpServer: async (name: string) => sessionQuery({ type: "authenticate_mcp_server", serverName: name }),
    clearMcpServerAuth: async (name: string) => sessionQuery({ type: "clear_mcp_server_auth", serverName: name }),
    submitMcpOAuthCallbackUrl: async (name: string, url: string) =>
      sessionQuery({ type: "submit_mcp_oauth_callback_url", serverName: name, callbackUrl: url }),
    // 原体 @3456293 addMcpServer(e,t,n,i){...{name:e,scope:t,config:n,cwd:i}}(门面补 cwd)
    addMcpServer: async (name: string, scope: string, config: unknown) =>
      sessionQuery({ type: "add_mcp_server", name, scope, config, cwd: cwd.peek() }),
    // 原体 @3456429 removeMcpServer(e,t,n){...{name:e,scope:t,cwd:n}}(无条件 scope+cwd)
    removeMcpServer: async (name: string, scope: string) =>
      sessionQuery({ type: "remove_mcp_server", name, scope, cwd: cwd.peek() }),
    refreshClaudeSettingsIfRunning: async () => {
      try {
        return (await sessionQuery({ type: "refresh_claude_settings" })) ?? null;
      } catch {
        return null;
      }
    },
    getHooksListingIfRunning: async () => {
      if (claudeChannelId === undefined) return null;
      try {
        return await sessionQuery({ type: "get_hooks_listing" });
      } catch {
        return null;
      }
    },
    editHookIfRunning: async (hook: unknown) => {
      if (claudeChannelId === undefined) return null;
      try {
        return await sessionQuery({ type: "edit_hook", edit: hook });
      } catch {
        return null;
      }
    },
    openFile: (path: string) => void topQuery({ type: "open_file", filePath: path }).catch(() => {}),
    openUrl: (url: string) => void topQuery({ type: "open_url", url }).catch(() => {}),
    getDesignLoginDialog: async () => {
      // 原体门面:getDesignLoginDialog(){...if(!n.dialog)throw Error(n.error??"The sign-in returned no state");return n.dialog}
      const reply = (await channelQuery({ type: "get_design_login_dialog" })) as { dialog?: unknown; error?: string };
      if (!reply?.dialog) throw Error(reply?.error ?? "The sign-in returned no state");
      return reply.dialog;
    },
    // 原体 store.designLogin(e) @3812499:designLoginStart → start.url 经回调上报
    // → designLoginWait 收尾;"design_login" 单请求宿主无 case(原版/宿主是
    // design_login_start/wait/code/cancel 四件,@5288-5296)。
    designLogin: async (onPages: unknown): Promise<{ ok: boolean; message?: string }> => {
      const ch = await ensureChannel();
      const start = (await connection.sendRequest({ type: "design_login_start" } as never, ch)) as {
        start?: { ok?: boolean; message?: string; url?: string; manual_url?: string; manual_first?: boolean };
        error?: string;
      };
      if (!start?.start) throw Error(start?.error ?? "The sign-in did not start");
      if (start.start.ok === false) return { ok: false, message: start.start.message };
      if (typeof onPages === "function")
        (onPages as (p: { url?: string; manualUrl?: string; manualFirst?: boolean } | null) => void)({
          url: start.start.url,
          manualUrl: start.start.manual_url,
          manualFirst: start.start.manual_first === true,
        });
      const wait = (await connection.sendRequest({ type: "design_login_wait" } as never, ch)) as {
        outcome?: { ok?: boolean; message?: string };
        error?: string;
      };
      if (!wait?.outcome) throw Error(wait?.error ?? "The sign-in returned no result");
      return wait.outcome as { ok: boolean; message?: string };
    },
    // 原体 store.designLoginCode(e) @3812953:无活动通道抛 "No session is waiting
    // for a code";connection.designLoginCode(t,e) @3464xxx → {type:"design_login_code",code}
    designLoginCode: async (code: string) => {
      if (claudeChannelId === undefined) throw Error("No session is waiting for a code");
      // 原体门面 @3812953:i=await connection.designLoginCode(t,e);i.error!==void 0 → throw。
      // 此前不读 error → 无效授权码被当成功静默失败(审计 2026-11-21)。
      const reply = (await sessionQuery({ type: "design_login_code", code })) as { error?: string };
      if (reply?.error !== undefined) throw Error(reply.error);
    },
    designLoginCancel: async () => sessionQuery({ type: "design_login_cancel" }).catch(() => {}),
    /* ── 对话框族(原体会话门面一律解包:dialog 缺失 throw Error(error ?? 文案);
     *    此前返回原始信封 → 组件顶层读 dialog 字段全 undefined。审计 2026-11-21。
     *    原体经 queueSettingsApply 串行链;还原实现同款链,写计数消费面未还原不加)── */
    getChromeDialog: async () => {
      const reply = (await sessionQuery({ type: "get_chrome_dialog" })) as { dialog?: unknown; error?: string };
      if (!reply?.dialog) throw Error(reply?.error ?? "No Claude in Chrome state was returned");
      return reply.dialog;
    },
    setChromeSetting: (enabled: boolean) =>
      queueSettingsApply(async () => {
        const reply = (await sessionQuery({ type: "set_chrome_setting", enabledByDefault: enabled })) as {
          dialog?: unknown;
          error?: string;
          pending?: unknown;
          unconfirmed?: unknown;
        };
        if (!reply?.dialog) throw Error(reply?.error ?? "The setting was not saved");
        return { dialog: reply.dialog, pending: reply.pending === true, unconfirmed: reply.unconfirmed };
      }),
    getChromeBrowsers: async () => {
      const reply = (await sessionQuery({ type: "get_chrome_browsers" })) as { browsers?: unknown; error?: string };
      if (!reply?.browsers) throw Error(reply?.error ?? "No browsers were returned");
      return reply.browsers;
    },
    // 原体 @179320-179324:返回解包后的响应、错误上抛。此前 void + .catch(()=>{}) 吞掉一切
    // → ChromeDialog 的 catch 分支("Couldn't switch browser: …")与回退永不按设计工作,
    // 切换失败时界面仍显示 "Now using browser …" 成功提示。宿主失败走 {error} 信封(不 reject)。
    selectChromeBrowser: async (deviceId: string) => {
      const reply = (await channelQuery({ type: "select_chrome_browser", deviceId })) as { name?: unknown; error?: string };
      if (reply?.error) throw Error(reply.error);
      return reply?.name;
    },
    getSandboxDialog: async () => {
      const reply = (await sessionQuery({ type: "get_sandbox_dialog" })) as { dialog?: unknown; error?: string };
      if (!reply?.dialog) throw Error(reply?.error ?? "No sandbox dialog was returned");
      return reply.dialog;
    },
    // 原体 @3454128 wire 恒为 {type:"set_sandbox_setting",edit:t}(edit 嵌套,不摊平);
    // 此前摊平 → 宿主 parseSandboxEdit 读 request.edit 得 undefined → 恒 "Not a
    // sandbox settings edit."(mode/allow/excludeCommand 三类编辑全失效)。
    setSandboxSetting: (edit: unknown) =>
      queueSettingsApply(async () => {
        const reply = (await sessionQuery({ type: "set_sandbox_setting", edit })) as {
          dialog?: unknown;
          error?: string;
          pending?: unknown;
          unconfirmed?: unknown;
        };
        if (!reply?.dialog) throw Error(reply?.error ?? "The sandbox settings were not saved");
        return { dialog: reply.dialog, pending: reply.pending === true, unconfirmed: reply.unconfirmed };
      }),
    // 原体门面 @3811288:getSkillsDialog({startClaude}={}) → startClaude ? launch :
    // claudeChannelId;无通道 → {skills:[]};wire 恒为裸 {type}(startClaude 本地消费,
    // 不上线);响应无 dialog 时 error 含 "Unsupported control request subtype" →
    // {skills:[]},否则 throw;成功解包 .dialog。此前 options 摊平上线的 startClaude
    // 为杜撰键,且组件读 .skills 得 undefined → 技能列表恒空。
    getSkillsDialog: async (options?: { startClaude?: boolean }) => {
      const startClaude = options?.startClaude === true;
      const ch = startClaude ? await ensureChannel() : claudeChannelId;
      if (ch === undefined) return { skills: [] };
      const reply = (await connection.sendRequest({ type: "get_skills_dialog" } as never, ch)) as {
        dialog?: { skills?: unknown[] };
        error?: string;
      };
      if (!reply?.dialog) {
        if (reply?.error?.includes("Unsupported control request subtype")) return { skills: [] };
        throw Error(reply?.error ?? "No skills were returned");
      }
      return reply.dialog;
    },
    // 原体门面 setSkillState(e,t,n,i) → withSkillIdentity(响应原样返回,dialog.skills
    // 归一)。此前返回 void(调用面消费差异 low,先补返回)。
    setSkillState: async (name: string, state: string, handles?: unknown) => {
      const reply = await channelQuery({
        type: "set_skill_state",
        name,
        state,
        ...(handles !== undefined ? { handles } : {}),
      });
      return reply;
    },
    getMemoryDialog: async () => {
      const reply = (await sessionQuery({ type: "get_memory_dialog" })) as { dialog?: unknown; error?: string };
      if (!reply?.dialog) throw Error(reply?.error ?? "No memory dialog was returned");
      return reply.dialog;
    },
    /* ── memory 文件族(原版 wire 恒携带 cwd=this.cwd.value;此前 read 条件展开
     *    丢弃、write/delete 无 cwd → 宿主校验链偏离;审计 2026-11-21)──
     * 原体 wire @3454432/3454519/3454632:read {row,cwd}、write {row,cwd,content,version}、
     * delete {row,cwd,version} 全无条件。 */
    readMemoryFile: async (row: unknown) => channelQuery({ type: "read_memory_file", row, cwd: cwd.peek() }),
    writeMemoryFile: async (row: unknown, content?: string, version?: string) =>
      channelQuery({ type: "write_memory_file", row, cwd: cwd.peek(), content, version }),
    deleteMemoryFile: async (row: unknown, version?: string) =>
      channelQuery({ type: "delete_memory_file", row, cwd: cwd.peek(), version }),
    openMemoryFolder: (row: unknown) => void topQuery({ type: "open_memory_folder", row }).catch(() => {}),
    // 原体门面 setMemorySetting:queueSettingsApply → wire → 无 dialog throw
    // "The memory setting was not saved" → 返回 {dialog,pending,unconfirmed}。
    // 此前返回 void → MemoryDialog 开关切换读 We.dialog TypeError(审计 2026-11-21)。
    setMemorySetting: (key: string, enabled: unknown) =>
      queueSettingsApply(async () => {
        const reply = (await sessionQuery({ type: "set_memory_setting", setting: key, enabled })) as {
          dialog?: unknown;
          error?: string;
          pending?: unknown;
          unconfirmed?: unknown;
        };
        if (!reply?.dialog) throw Error(reply?.error ?? "The memory setting was not saved");
        return { dialog: reply.dialog, pending: reply.pending === true, unconfirmed: reply.unconfirmed };
      }),
    // 原体门面 getStatus:launch → 无 sections throw "No status was returned" →
    // 返回 sections 数组(此前返回原始信封 → StatusDialog n.sections.map TypeError)。
    getStatus: async () => {
      const reply = (await sessionQuery({ type: "get_status" })) as { sections?: unknown; error?: string };
      if (!reply?.sections) throw Error(reply?.error ?? "No status was returned");
      return reply.sections;
    },
    // 原体门面 exportConversation:n=await wire;text/defaultFilename 缺失即
    // throw Error(n.error??"No export was returned")——ExportDialog 靠该 throw 走
    // failed 态显示错误。此前错误信封被当成功展开 → 失败显示为"就绪+空文本"。
    exportConversation: async () => {
      const reply = (await sessionQuery({ type: "export_conversation" })) as {
        text?: string;
        defaultFilename?: string;
        error?: string;
      };
      if (reply?.text === undefined || reply?.defaultFilename === undefined)
        throw Error(reply?.error ?? "No export was returned");
      return reply;
    },
    /* ── 插件族(原版 wire 键名 1:1;此前发 name/marketplace/source 而宿主读
     *    pluginId/scope/acceptId/keepData/values/marketplaceId/typedByUser →
     *    全族必败;connection.ts 的正确形状实现无人调用,活路径即本门面)── */
    // 原体 @3457052 listPlugins(e){...includeAvailable:e?.includeAvailable,dataSizeOf:e?.dataSizeOf}
    listPlugins: async (options?: { includeAvailable?: unknown; dataSizeOf?: unknown }) =>
      topQuery({
        type: "list_plugins",
        ...(options?.includeAvailable !== undefined ? { includeAvailable: options.includeAvailable } : {}),
        ...(options?.dataSizeOf !== undefined ? { dataSizeOf: options.dataSizeOf } : {}),
      }),
    listMarketplaces: async () => topQuery({ type: "list_marketplaces" }),
    // 原体 @3457280 installPlugin(e,t,n){...{pluginId:e,scope:t,...n!==void 0&&{acceptId:n}}}
    installPlugin: async (pluginId: string, scope: string, acceptId?: unknown) =>
      topQuery({ type: "install_plugin", pluginId, scope, ...(acceptId !== undefined ? { acceptId } : {}) }),
    // 原体 @3457364 uninstallPlugin(e,t,n){...{pluginId:e,scope:t,keepData:n}}(keepData 无条件)
    uninstallPlugin: async (pluginId: string, scope: string, keepData?: unknown) =>
      topQuery({ type: "uninstall_plugin", pluginId, scope, keepData }),
    // 原体 @3457500 updatePlugin(e,t,n){...{pluginId:e,scope:t,...n!==void 0&&{acceptId:n}}}
    updatePlugin: async (pluginId: string, scope: string, acceptId?: unknown) =>
      topQuery({ type: "update_plugin", pluginId, scope, ...(acceptId !== undefined ? { acceptId } : {}) }),
    // 原体 @3457615 getPluginOptions(e){...{pluginId:e}}
    getPluginOptions: async (pluginId: string) => topQuery({ type: "get_plugin_options", pluginId }),
    // 原体 @3457702 savePluginOptions(e,t){...{pluginId:e,values:t}}
    savePluginOptions: async (pluginId: string, values: unknown) => topQuery({ type: "save_plugin_options", pluginId, values }),
    // 原体 @3457800 setPluginEnabled(e,t,n){...{pluginId:e,enabled:t,scope:n}}
    setPluginEnabled: async (pluginId: string, enabled: boolean, scope: string) =>
      topQuery({ type: "set_plugin_enabled", pluginId, enabled, scope }),
    // 原体 @3457902 addMarketplace(e,t){...{source:e,typedByUser:t?.typedByUser}}
    addMarketplace: async (source: string, options?: { typedByUser?: unknown }) =>
      topQuery({ type: "add_marketplace", source, typedByUser: options?.typedByUser }),
    findLinkMarketplace: async (source: string) => topQuery({ type: "find_link_marketplace", source }),
    // 原体 @3458097 removeMarketplace(e){...{marketplaceId:e}}
    removeMarketplace: async (marketplaceId: string) => topQuery({ type: "remove_marketplace", marketplaceId }),
    // 原体 @3458188 refreshMarketplace(e){...{marketplaceId:e}}
    refreshMarketplace: async (marketplaceId: string) => topQuery({ type: "refresh_marketplace", marketplaceId }),
    // 原体门面 @3818960:launchClaude 后按通道发 reload_plugins;t===claudeChannelId
    // 时 pluginReloadFailed=failed>0,catch 置 true 并重抛。此前 topQuery 无信道
    // 且信号恒 false(重启横幅永不亮)。
    reloadPlugins: async () => {
      const ch = await ensureChannel();
      try {
        const reply = (await connection.sendRequest({ type: "reload_plugins" } as never, ch)) as { failed?: number } | undefined;
        if (ch === claudeChannelId) pluginReloadFailedSig.value = (reply?.failed ?? 0) > 0;
        return reply;
      } catch (e) {
        if (ch === claudeChannelId) pluginReloadFailedSig.value = true;
        throw e;
      }
    },
    pluginReloadFailed: pluginReloadFailedSig,
    pendingPluginInstall: sig<unknown>(undefined),
    listPermissionRules: async () => {
      const ch = await ensureChannel();
      try {
        return await connection.sendRequest({ type: "list_permission_rules" } as never, ch);
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
      }
    },
    addPermissionRules: async (rules: unknown, behavior: string, destination: string) => {
      const ch = await ensureChannel();
      return connection.sendRequest({ type: "add_permission_rules", rules, behavior, destination } as never, ch);
    },
    removePermissionRule: async (rule: unknown, behavior: string, source: string) => {
      const ch = await ensureChannel();
      return connection.sendRequest({ type: "remove_permission_rule", rule, behavior, source } as never, ch);
    },

    /* Composer 面（原版 ComposerSession 扩展字段；无宿主对应面的置安全默认） */
    composerDraft: "",
    composerPastes: [] as string[],
    sentPastes: { sent: [], recalled: [] },
    ultrathinkAvailable: sig(false),
    speechToTextStopReason: sig<string | undefined>(undefined),
    speechToTextActive: sig(false),
    speechToTextError: sig<string | null>(null),
    speechToTextErrorKind: sig("none"),
    speechAudioLevel: { value: 0 },
    lastServedModel: sig<string | null | undefined>(undefined),
    outputStyle: sig<string | null | undefined>(undefined),
    // 三 MCP 状态由上方 syncChannelDerivedSignals 按通道派生（原 @3765804/@3765993/
    // @3766177 Bn；chrome 回退 disconnected、debugger/jupyter 回退 inactive——
    // 此前内联 sig 初值 "disconnected" 与原版回退反向偏差且无写面）
    debuggerMcpState,
    jupyterMcpState,
    // rateLimitWarning/rateLimitShown —— 原体 Bn @3762642/@3762830；frameRateLimitWarning/
    // shownRateLimit（上方局部 const）的派生。此前 sig 恒 null → CLI 限流横幅与
    // Get more usage 区永不显示（审计 2026-11-21）。
    rateLimitWarning,
    rateLimitShown,
    rateLimitBannerShownKey: "",
    usageLimitGrace,
    usageLimitGraceClaim,
    noteComposerInput: () => {},
    refreshOutputStyleForPicker: () => {},
    // 原 @197972-197976：无通道 throw Error("No active Claude channel")；
    // 委托连接层 getOutputStyleLocations（原 @179955，channelId 走 sendRequest 第二参）
    getOutputStyleLocations: async (): Promise<{ project?: string; user?: string }> => {
      if (!claudeChannelId) throw Error("No active Claude channel");
      return connection.getOutputStyleLocations(claudeChannelId);
    },
    // 原 @197978-197987：connection.createOutputStyle(channelId, draft, level, replace)
    // （原 @179959）；kind==="saved" 且 availableStyles 存在 → 写 outputStyleList
    // （原 @197986-197987，ComposeOutputStyleDialog existingStyles 消费面）；结果原样
    // 透传——kind==="exists"（宿主 :6428 EEXIST）不带 availableStyles，原样返回
    createOutputStyle: async (
      draft: unknown,
      level: unknown,
      replace: boolean,
    ): Promise<CreateOutputStyleResult> => {
      if (!claudeChannelId) throw Error("No active Claude channel");
      const result = await connection.createOutputStyle(claudeChannelId, draft, level, replace);
      if (result.kind === "saved" && result.availableStyles !== undefined)
        outputStyleList.value = result.availableStyles;
      return result;
    },
    // 原体 store.setOutputStyle(e) @3835288:applySettings({outputStyle:e},{scope:"localSettings"})
    // (WEBVIEW_WRITABLE_SETTINGS.outputStyle layer=localSettings);"set_output_style"
    // 请求类型宿主无 case,此前发送必然 Unknown request type 被吞。
    setOutputStyle: (style: string) => {
      session.outputStyle.value = style;
      void sessionQuery({ type: "apply_settings", settings: { outputStyle: style }, scope: "localSettings" }).catch(() => {});
    },
    // 原体门面 @3822162 setPermissionMode(e,t,n=!0):UI 路径 userInitiated 恒 true
    // (宿主 :6227 仅 userInitiated 时 persistDefaultPermissionMode);此前载荷缺键
    // → 恒 undefined → 权限模式变更永不持久化为默认值。FromPermissionRequest 路径
    // (本文件另一处)原版即 false,已正确。
    // 原体 @197401-197411:第 4 参 opts.requireVerdict 为真且推不出去 → 返回 "noPush",
    // 且**不改本地模式**。此前门面既无第 4 参也无返回值,调用点的 verdict 分支
    // (ChatAreaParts 的 noPush 早退)全成死代码:点 "Yes, set auto mode as my default"
    // 时若通道未连上,本地权限模式被改成 auto 却既不回滚也不提示,nudge 卡照常消失。
    // 注:调用点还判了 verdict === "refused",但原版本函数只产出 "noPush"
    // (全文件 "refused" 的 9 处均属另一个 intent outcome 概念),故不臆造该出口。
    setPermissionMode: async (mode: string, announce: boolean, userInitiated?: boolean, opts?: { requireVerdict?: boolean }) => {
      const pushable = claudeChannelId !== undefined && connection.state.value === "connected";
      if (opts?.requireVerdict && !pushable) return "noPush";
      permissionModeFromDefaultFallback.set(false);
      permissionMode.value = mode;
      // 原体 @197459:!c || !connection || !announce(第 2 参)→ "noPush"
      if (opts?.requireVerdict && (claudeChannelId === undefined || !announce)) return "noPush";
      try {
        return await sessionQuery({ type: "set_permission_mode", mode, userInitiated: userInitiated ?? true });
      } catch {
        return "noPush";
      }
    },
    // 原体 @198233-198238:未连接/无通道时直接返回,否则发请求并吞错。
    // 此前空桩 → 限流横幅的 "Request more" 入口点击只打埋点、零出站。
    // 宿主 case 在 cliBridgeManager(request_admin_limit_increase),只读信封 channelId、无载荷键。
    requestAdminLimitIncrease: () => {
      if (claudeChannelId === undefined) return;
      void channelQuery({ type: "request_admin_limit_increase" }).catch(() => {});
    },
    // 原体 @196498-196501:置 "dismissed" 后连带关掉限流横幅。
    // 配套防重入(下方 setUsageLimitGrace 的 t === "dismissed" 早退)与 sig 枚举早已就位,
    // 只缺写面 → grace 横幅关不掉,ChatComposer 的 case "dismissed" 分支成死代码。
    dismissUsageLimitGrace: () => {
      usageLimitGrace.value = "dismissed";
      session.dismissRateLimitWarning();
    },
    // 原体 @3800091 dismissRateLimitWarning：当前键可 dismiss 时记入
    // dismissedRateLimitKeys（同键不再重现），清 frameRateLimitWarning + banner key。
    // 此前空桩 → ChatComposer.tsx:5417 关闭横幅无效果（审计 2026-11-21）。
    dismissRateLimitWarning: () => {
      if (rateLimitWarning.value) {
        const e = shownRateLimit.peek();
        const t = e ? rateLimitKey(e) : null;
        if (t && rateLimitKeyDismissible(t)) dismissedRateLimitKeys.add(t);
        frameRateLimitWarning.value = null;
      }
      session.rateLimitBannerShownKey = null;
    },
    // 原体 @3796412 resetRateLimitBanner：鉴权身份变化（SessionListPanel Lk 观察器）时
    // 整链复位。此前会话面缺该方法。
    resetRateLimitBanner: () => {
      frameRateLimitWarning.value = null;
      shownRateLimit.value = null;
      usageLimitGrace.value = null;
      usageLimitGraceClaim.value = null;
      dismissedRateLimitKeys.clear();
      session.rateLimitBannerShownKey = null;
      seenOverageStatus.clear();
    },
    // 原体 @3795581 setUsageLimitGrace（rate_limit_event 帧写面 @3862366 调用）：
    // grace 激活/覆盖/拒绝三态机；busy 时 "finishing"。
    setUsageLimitGrace: (e: Record<string, unknown>): void => {
      if (e.rateLimitGraceActive !== true) {
        usageLimitGrace.value = null;
        usageLimitGraceClaim.value = null;
        return;
      }
      const t = usageLimitGrace.peek();
      if (t === "dismissed") return;
      if (overageUsable(e as { overageStatus?: unknown })) {
        usageLimitGrace.value = "covered";
        return;
      }
      if (e.status === "rejected") {
        if (t === "covered" || (t === "stopped" && e.rateLimitType !== undefined && e.rateLimitType !== "overage")) {
          usageLimitGrace.value = null;
          usageLimitGraceClaim.value = null;
        }
        return;
      }
      const n = resolveUsageLimitGraceClaim(e);
      if (n !== null) usageLimitGraceClaim.value = n;
      if (t === null || t === "covered") usageLimitGrace.value = busy.peek() ? "finishing" : "stopped";
    },
    // 原体 @3802336 dismissSettingsErrors：同值错误集 dismissal（JSON 串键）。
    // 此前空桩 → ChatComposer.tsx:5346 关闭横幅无效果（审计 2026-11-21）。
    dismissSettingsErrors: () => {
      const e = ((configSig.value?.claudeSettings as Record<string, unknown> | undefined)?.errors ?? []) as unknown[];
      if (e.length === 0) return;
      dismissedSettingsErrorsKey.value = JSON.stringify(e);
    },
    dismissRemoteControlError: () => {},
    disableChromeMcp: () => {},
    enableJupyterMcp: () => {},
    disableJupyterMcp: () => {},
    askDebuggerHelp: () => {},
    // 原体 getter @198148-198153：productFeedbackDisabled ∨ feedbackMode==="disabled"
    // （feedbackMode 的 channel/latched 面未接线 → 与原体未推送时同值）
    get feedbackDisabled(): boolean {
      return (productFeedbackDisabled as StoreSignal<boolean>).value;
    },
    // 原体 getter @198154-198156：feedbackMode==="bundle"（channel 面未接线 → 恒 false）
    get feedbackSavedLocally(): boolean {
      return false;
    },
    logEventOnceProcessReady,
    startSpeechToText: async () => {},
    stopSpeechToText: async () => {},
    switchModelsOnFlag: sig(true),
    setSwitchModelsOnFlag: (_v: boolean) => {},
    // ultracodeAvailable/ultracodeActive —— 原体 Bn @3764124/@3764221（reportedUltracodeAvailable
    // /ultracodeEnabled 派生，见上方局部 const）。此前 sig(false) 且 reportedUltracodeAvailable
    // 无写面 → Composer effort 区 ultracode 开关/激活态永不出现（审计 2026-11-21）。
    ultracodeAvailable: ultracodeAvailableSig,
    ultracodeActive: ultracodeActiveSig,
    // 原体 @3832550 setUltracode：本地写 ultracodeEnabled → apply_settings({ultracode})
    // flagsOnly；失败回写并 reread。此前空体 → 开关切换零出站。
    setUltracode: (v: boolean): void => {
      if ((ultracodeEnabled as StoreSignal<boolean>).value === v) return;
      ultracodeEnabled.value = v;
      void queueSettingsApply(async () => {
        try {
          await sessionQuery({ type: "apply_settings", settings: { ultracode: v ? true : null }, flagsOnly: true });
        } catch (e) {
          ultracodeEnabled.value = !v;
          void rereadAppliedSettings({ model: false, effort: false });
          void session.showNotification(`Failed to turn Ultracode ${v ? "on" : "off"}: ${e instanceof Error ? e.message : String(e)}`, "error");
        }
      });
    },
    currentModelSupportsFastMode: sig(false),
    runningAgentCallIds: new Set<string>(),
    groupKeyRows: new Map<string, unknown>(),
    openedArtifactUrls: new Set<string>(),
    slashSendUuids: new Set<string>(),
    unnamedSends: new Map<string, string | undefined>(),
    unacknowledgedSendUuids: new Set<string>(),

    /* 通道生命周期（内部） */
    __ensureChannel: ensureChannel,
    __launchChannel: launchChannel,
    claudeChannelIdGetter: () => claudeChannelId,
    __setClaudeChannelId: (v: string | undefined) => {
      setChannel(v);
    },
    __getChannelGeneration: () => channelGeneration,
    // 原体 @195756-195761 preloadConnection：getConnection().then(() =>
    // this.launchClaude().then(() => this.armTtiReport()))——launch_claude 的唯一
    // boot 触发者（activeSession 效应 @200172-200186 else 分支调用）。连接闸门 =
    // comms open promise（opened 决议后）；launchClaude 首行幂等 @196377 挡二次
    // （现内置于 launchChannel）。activatedAt/activatedVisible/armTtiReport（TTI
    // 埋点面）未还原，如实缺位声明。
    preloadConnection: () => {
      void connection.opened.then(() => {
        void launchChannel();
      });
    },
  };
  /* ════════════════════════════════════════════════════════════════════
   * 引擎面板（Mods）接线（原 @3770377 this.engineSurface = new Ufe({...})）
   * ════════════════════════════════════════════════════════════════════ */

  // 原 notePromptsScreened @3788219：记录筛选状态 + 冲掉未命名发送的挂起命名
  notePromptsScreenedImpl = (screened: boolean): void => {
    promptsScreened = screened;
    const unnamed = session.unnamedSends as Map<string, string | undefined>;
    if (!(unnamed instanceof Map)) return;
    for (const [key, value] of [...unnamed]) {
      if (screened) unnamed.set(key, undefined);
      else if (value !== undefined) unnamed.delete(key);
    }
  };
  (session as Record<string, unknown>).promptsScreened = () => promptsScreened;

  // 原 Gfe 近似：日志行插入时的「边界行」判定（notice 落在真人回合起点上方）
  const isNewRowForLogBoundary = (row: Record<string, any>): boolean => {
    switch (row.type) {
      case "compact":
      case "refusal_fallback":
        return true;
      case "meta":
        return !row.statusAwayFromPrompt;
      case "assistant":
        return row.isSynthetic === true || (!row.hiddenFromChat && !row.isSynthesizedByLoop);
      case "user":
        return true;
      default:
        return false;
    }
  };

  const insertLogRows = (rows: Array<{ plugin: string; text: string }>): void => {
    const current = session.messages as StoreSignal<ChatMessage[]>;
    const before = current.peek();
    const appended = engineSurface?.logRows.append(before, rows, replayInsertIndex, isNewRowForLogBoundary);
    if (appended === undefined) return;
    current.value = appended.messages as ChatMessage[];
    replayInsertIndex = replayInsertIndex === before.length ? appended.messages.length : appended.boundary;
  };

  const removeLogRows = (): void => {
    const current = session.messages as StoreSignal<ChatMessage[]>;
    const before = current.peek();
    const pruned = engineSurface?.logRows.remove(before, replayInsertIndex);
    if (pruned === undefined || pruned.messages.length >= before.length) return;
    current.value = pruned.messages as ChatMessage[];
    replayInsertIndex = pruned.boundary;
  };

  const ensureEngineSurface = (): EngineSurfaceManager => {
    if (engineSurface !== undefined) return engineSurface;
    engineSurface = new EngineSurfaceManager({
      channelId: claudeChannelIdSignal,
      // served/named/kept 用值去重派生 computedFrom（原 Bn 变更语义 @177540-177556）：
      // engine_surface_state 推送整 Map 替换,本通道值未变时原版 computed 版本不进、
      // 引擎 effect 不重跑;derivedFrom 无值门 → available:false 推送后 effect 重跑
      // （served 已定义 → 不再问,但 takeNames/reset 之类副作用照跑）且其他会话的
      // served 仍 undefined 时会重问 → engine_ui_state 三发(真 Chrome 插桩 2026-11-21)。
      served: computedFrom(
        () => {
          // 树渲染管线（pf/GTt/uy）尚未落地前一律按「本会话不提供 mods 绘制」处理：
          // 原版 rowStanding 在 served===false 时直接返回 "free"，工具行/助手行保持内置渲染，
          // 不会卡在 toolRowHeld 占位（能报 mods 能力的 CLI 会推 available:true）。
          if (!ENGINE_TREE_RENDER_READY) return false;
          const channel = claudeChannelIdSignal.peek();
          return channel === undefined ? undefined : connection.engineSurfaceServed.value.get(channel);
        },
        [claudeChannelIdSignal, connection.engineSurfaceServed],
      ),
      named: computedFrom(
        () => {
          const channel = claudeChannelIdSignal.peek();
          return channel === undefined ? undefined : connection.engineHooksNamed.value.get(channel);
        },
        [claudeChannelIdSignal, connection.engineHooksNamed],
      ),
      kept: computedFrom(() => connection.engineHooksKept.value, [connection.engineHooksKept]),
      request: (request) => {
        const channel = claudeChannelId;
        if (channel === undefined) return Promise.reject(Error("No live channel"));
        return connection.engineSurfaceRequest(channel, request);
      },
      logEvent: (name, props) => session.logEvent(name, props),
      insertLogRows,
      removeLogRows,
      noteInput: (isInStack) => {
        (session.modInputActive as StoreSignal<boolean>).value = isInStack;
      },
      isHoldingCards: () =>
        (session.permissionRequests as StoreSignal<unknown[]>).peek().length > 0 &&
        (session.modInputActive as StoreSignal<boolean>).peek(),
      isCardDue: () =>
        (session.permissionRequests as StoreSignal<unknown[]>).peek().length > 0 ||
        (session.userDialogRequests as StoreSignal<unknown[]>).peek().length > 0,
      answerPromptAsks: (channel, answerer) => connection.setEnginePromptAnswerer(channel, answerer),
      createSignal: <T,>(value: T) => new StoreSignal<T>(value),
      metaRow: (text, awayFromPrompt) => metaRow(text, awayFromPrompt),
    } satisfies EngineHost);
    return engineSurface;
  };
  ensureEngineSurfaceFn = ensureEngineSurface;
  Object.defineProperty(session, "engineSurface", {
    get: () => (sessionDisposed ? engineSurface : ensureEngineSurface()),
    configurable: true,
  });
  (session as Record<string, unknown>).dispose = (): void => {
    if (sessionDisposed) return;
    sessionDisposed = true;
    engineSurface?.dispose();
    detachChannelScopedSubs();
    while (sessionDisposables.length > 0) sessionDisposables.pop()!();
  };

  session.getMcpServersIfRunning = async () => {
    if (claudeChannelId === undefined) return undefined;
    return session.getMcpServers();
  };
  // claudeChannelId 以 getter 形式暴露（原版为实例字段）
  Object.defineProperty(session, "claudeChannelId", {
    get: () => claudeChannelId,
    set: (v: string | undefined) => {
      setChannel(v);
    },
  });
  return session;
}

/* ════════════════════════════════════════════════════════════════════
 * createStores —— 连接 + store 图 + 初始请求链 + 反向请求处理
 * ════════════════════════════════════════════════════════════════════ */

/* ContentBlock 渲染器注册表(renderContent 延迟接线——ContentBlock 模块加载时注册) */
let contentBlockRenderer: ((props: Record<string, unknown>) => unknown) | undefined;
export function registerContentBlockRenderer(fn: (props: Record<string, unknown>) => unknown): void {
  contentBlockRenderer = fn;
}
function getContentBlockRenderer(): ((props: Record<string, unknown>) => unknown) | undefined {
  return contentBlockRenderer;
}

export function createStores(): Stores {
  const connection = new PanelConnection();

  // 有意添加(非原版):自定义模型供应商信号面——药丸弹层(ModelProviderSection 弹层消费)与
  // 管理对话框共享同一视图快照;14 门面方法的每次响应都回写 view/active,两处 UI 恒一致。
  const modelProvidersView = new StoreSignal<Record<string, unknown> | null>(null);
  const modelProvidersActive = new StoreSignal<Record<string, unknown> | null>(null);
  let modelProvidersSingleFlight: Promise<void> | null = null;
  const applyProviderResponse = (response: unknown): unknown => {
    const payload = response as { view?: unknown; activeSelection?: unknown } | null | undefined;
    if (payload && typeof payload === "object") {
      if (payload.view !== undefined) modelProvidersView.value = payload.view as Record<string, unknown>;
      if ("activeSelection" in payload)
        modelProvidersActive.value = ((payload.activeSelection as Record<string, unknown> | null) ?? null) as Record<string, unknown> | null;
    }
    return response;
  };

  // ── sessions store ──
  const activeSession = new StoreSignal<Record<string, unknown> | null>(null);
  // 原 @200172-200186 activeSession watcher:激活会话 isOffline()||loadFailed →
  // loadFromServer(历史 transcript 拉取 + 尾部 resume launch —— 历史会话显示的
  // 唯一通道);**else → c.preloadConnection()**(@200182 —— launch_claude 的唯一 boot
  // 触发者:connection opened 闸门后 launchChannel,launchClaude 幂等 @196377 挡二次)。
  // awaitingUrlSession 门与 reloadSessionDiff 为桥接裁剪(还原树无该簿记,如实缺位声明)。
  // loadFromServer 内部吞错,无未处理拒绝。
  activeSession.subscribe(() => {
    const s = activeSession.peek() as
      | {
          isOffline?: () => boolean;
          loadFromServer?: (o?: { retry?: boolean }) => Promise<void>;
          loadFailed?: { peek?: () => boolean };
          preloadConnection?: () => void;
        }
      | null;
    if (s === null || typeof s.isOffline !== "function" || typeof s.loadFromServer !== "function") return;
    let failed = false;
    try {
      failed = s.loadFailed?.peek?.() === true;
    } catch {}
    try {
      if (s.isOffline() || failed) void s.loadFromServer({ retry: failed });
      else if (typeof s.preloadConnection === "function") s.preloadConnection();
    } catch {}
  });
  const sessionsList = new StoreSignal<Record<string, unknown>[]>([]);
  const localSessionsLoaded = new StoreSignal<boolean>(false);
  const config = new StoreSignal<Record<string, unknown> | undefined>(undefined);

  // autoModeAvailability store 镜像（原 @195123 计算裁剪版：settings 禁用/experimentGates
  // 门禁禁用→unavailable；配置缺失/模型支持未接线→unknown）。镜像后同步进活动会话
  // （会话级信号驱动权限药丸菜单 qe() 的 Auto 条目）。
  const recomputeAutoModeAvailability = (): string => {
    const cfg = config.peek() as Record<string, unknown> | undefined;
    if (!cfg) return "unknown";
    const settings = (cfg.claudeSettings ?? {}) as Record<string, unknown>;
    const effective = (settings.effective ?? {}) as Record<string, unknown>;
    const permissions = (effective.permissions ?? {}) as Record<string, unknown>;
    const disabled =
      permissions.disableAutoMode === "disable" || effective.disableAutoMode === "disable";
    const gate = (cfg.experimentGates as Record<string, unknown> | undefined)?.tengu_auto_mode_state;
    return disabled || (gate !== undefined && gate !== "enabled" && gate !== "opt-in")
      ? "unavailable"
      : "unknown";
  };
  const storeAutoModeAvailability = new StoreSignal<string>("unknown");
  const claudeConfig = new StoreSignal<Record<string, unknown> | undefined>(undefined);
  // 原体 @5248682 slashCommands 派生（见 context 字面量注释）——CLI 宣告 commands 镜像
  const slashCommandsSig = new StoreSignal<Record<string, unknown>[] | undefined>(undefined);
  const recomputeSlashCommands = (): void => {
    const cmds = (claudeConfig.peek() as Record<string, unknown> | undefined)?.commands;
    slashCommandsSig.value = cmds as Record<string, unknown>[] | undefined;
  };
  claudeConfig.subscribe(recomputeSlashCommands);
  recomputeSlashCommands();
  const authStatus = new StoreSignal<Record<string, unknown> | null>(null);
  const busy = new StoreSignal<boolean>(false);
  const messages = new StoreSignal<ChatMessage[]>([]);
  const hasConversationContent = new StoreSignal<boolean>(false);
  const hostUnresponsive = new StoreSignal<boolean>(false);
  const isOnboardingEnabled = new StoreSignal<boolean>(false);
  const isOnboardingDismissed = new StoreSignal<boolean>(true);
  const forcedLoginMethod = new StoreSignal<"claudeai" | "console" | "gateway" | undefined>(undefined);
  const normalizeForcedLoginMethod = (v: unknown): "claudeai" | "console" | "gateway" | undefined =>
    v === "claudeai" || v === "console" || v === "gateway" ? v : undefined;
  const defaultCwd = new StoreSignal<string>("");
  const currentRepo = new StoreSignal<Record<string, unknown> | null>(null);
  const isVisible = new StoreSignal<boolean>(true);
  const showTerminalBanner = new StoreSignal<boolean>(false); // 宿主 state.showTerminalBanner（原 WAt 门控）
  const teleportError = new StoreSignal<unknown>(undefined);

  const teleportingSessionSignal = new StoreSignal<Record<string, unknown> | undefined>(undefined);

  /* 反向请求事件面（原版 connection 信号等价） */
  // 原 boot @6019660:atMentionEvents = new uue(RC,(D)=>D!=="") —— TTL 缓冲发射器;
  // 此前裸 ConnSignal,晚挂载消费者错过推送(审计 2026-11-21)。
  const atMentionEvents = new UueSignal<string>(RC, (text) => text !== "", "");
  const focusLastMessageSignal = new ConnSignal<void>(undefined as never);
  // 原体 pendingAtMentions 数组 + pendingFocusLastMessageAt 时间戳(Lue 字段
  // @3445175/3445178;visibility_changed 显形时 ≤RC 重放 @3469490/3469689)。
  let pendingAtMentions: Array<{ text: string; at: number }> = [];
  let pendingFocusLastMessageAt: number | undefined;
  // 原体 d.assetUris=Le(void 0) @5250232 —— boot @6024668 getAssetUris().then 写入;
  // 此前恒 {} → welcome-art/里程碑配图全部取空(审计 2026-11-21)。
  const assetUrisSignal = new StoreSignal<Record<string, unknown>>({});
  const inputFocusRequests = new StoreSignal<number>(0);
  const pendingPluginInstall = new StoreSignal<unknown>(undefined);
  const createNewConversationEvents = new ConnSignal<void>(undefined as never);
  const activateSessionEvents = new ConnSignal<{ sessionId?: string; initialPrompt?: string }>(undefined as never);
  const openPluginsDialogEvents = new ConnSignal<{ pluginName?: string; marketplaceSource?: string }>(undefined as never);
  const accountUsageDialogRequests = new StoreSignal<number>(0);
  const ambientFocusWindowRef = { current: true };

  // 会话对象（activeSession 的工厂；ChatArea 消费其全量信号面）
  const contextRef: { current: HostContext } = { current: undefined as unknown as HostContext };
  const sessionFactory = () => createSessionObject(connection, contextRef.current);

  // ═══ record→会话对象映射（原 D0.fromServer @195661-195691 / fromRemoteServer
  //    @195692-195703 / refreshFromRemoteServer @195704-08 / gq @194750 / aGe
  //    排序尾 @200015-200019）══
  // sessionsList/remoteSessions 元素必须是**信号形会话对象**：消费面
  // （components/recovered/SessionList.tsx 原 Tle 全信号面、AppShell
  //  teleportOrActivate/activate_session、SessionListPanel 行点击链）一律读
  //  `.value`。还原面曾把宿主裸记录直接入列 → 真机全线读 undefined.value：
  //  聊天面板点历史消息即崩 "Cannot read properties of undefined (reading
  //  'value')"（session.isRemote.value @AppShell:438，真机 2026-11-19 实锤），
  //  侧栏行渲染 "Untitled"/空时间同根静默劣化。薄 fixture 教训再现：测试
  //  手工构造信号对象，真实回包是裸记录。
  const gq = (e: Record<string, unknown>): number =>
    ((e.lastActivity as number | undefined) ?? (e.lastModified as number | undefined) ?? 0);
  /** 原 fromServer 1:1（reconcile 复用已有对象时同函数重写持久字段） */
  const applyServerRow = (sess: any, e: Record<string, unknown>): void => {
    sess.sessionId.value = e.id as string;
    sess.transcriptOnDisk = true;
    sess.lastModifiedTime.value = gq(e);
    sess.summary.value = (e.summary as string | undefined) ?? "";
    sess.hasPersistedTitle.value = !!e.customTitle;
    if (e.customTitle) sess.summary.value = e.customTitle as string; // 原 adoptPersistedTitle @200553-200558 语义并集
    sess.unreadable.value = e.unreadable === true;
    sess.worktree.value = e.worktree as any;
    if (e.worktree) sess.cwd.value = (e.worktree as { path?: string }).path ?? "";
    sess.isExplicit.value = true;
    sess.gitBranch.value = e.gitBranch as string | undefined;
    sess.fileSize.value = e.fileSize as number | undefined;
    sess.archived.value = e.archived === true;
    if (e.teleportedFromSessionId !== undefined)
      sess.teleportedFromSessionId.value = e.teleportedFromSessionId as string;
    if (e.teleportedMessageCount !== undefined) {
      sess.teleportedMessageCount.value = e.teleportedMessageCount as number;
      sess.teleportedCountSkipsMetaRows.value = e.teleportedCountSkipsMetaRows === true;
    }
    sess.teleportSavedAt.value = e.teleportSavedAt as number | undefined;
    if (e.skippedBranch) {
      sess.skippedBranch.value = e.skippedBranch;
      sess.branchCheckoutFailed.value = e.branchCheckoutFailed ?? false;
    }
    if (e.teleportBranch)
      sess.remoteRepo.value = { owner: "", name: "", branch: e.teleportBranch };
  };
  const sessionFromServer = (e: Record<string, unknown>): any => {
    const created = sessionFactory() as any;
    applyServerRow(created, e);
    return created;
  };
  /** 原 doListSessions @200827-200925 主体裁剪版：id 匹配复用（保信号对象
   *  身份 → activeSession 引用不破）/ 新增 fromServer / 不在列且非在用者清理
   *  （unlistedAfterMove 簿记未还原，挂账）/ aGe 排序（去重面挂账）*/
  const mergeServerSessions = (
    existing: any[],
    rows: Array<Record<string, unknown>>,
  ): any[] => {
    const out = [...existing];
    const seen = new Set<string>();
    for (const e of rows) {
      const id = e.id as string | undefined;
      if (!id) continue;
      seen.add(id);
      const found = out.find((s) => s.sessionId.value === id);
      if (found) {
        // 原版 doListSessions @200861：对已存在会话只 advanceActivityTime(只增不减)，
        // 不用 fromServer 的 gq(e) 覆盖 lastModifiedTime。applyServerRow 里
        // `lastModifiedTime.value = gq(e)` 对新建是对的，对复用则会在宿主回包
        // 缺 lastActivity 时把时间戳回落成 lastModified/0 → UI 层
        // vqSortedByLastModified 重排 → 点击激活会话后整行上下跳。此处保存旧值，
        // applyServerRow 后按 max 恢复，精确复刻 advanceActivityTime 语义。
        const prevActivity = (found.lastModifiedTime.value as number) ?? 0;
        applyServerRow(found, e);
        found.advanceActivityTime(prevActivity);
        if (e.lastActivity !== undefined) found.advanceActivityTime(e.lastActivity as number);
      } else {
        out.push(sessionFromServer(e));
      }
    }
    const kept = out.filter((s) => {
      const id = s.sessionId.value as string | undefined;
      if (!id || seen.has(id)) return true;
      if (s === activeSession.peek()) return true;
      if (s.busy?.peek?.() === true || s.isLoading?.peek?.() === true) return true;
      (s as { dispose?: () => void }).dispose?.();
      return false;
    });
    return kept.sort((a, b) => (b.lastModifiedTime.value ?? 0) - (a.lastModifiedTime.value ?? 0));
  };
  /** 原 fromRemoteServer + refreshFromRemoteServer @195692-195708 */
  const applyRemoteRow = (sess: any, e: Record<string, unknown>): void => {
    sess.sessionId.value = e.id as string;
    sess.transcriptOnDisk = true;
    sess.worktree.value = e.worktree as any;
    sess.isExplicit.value = true;
    sess.isRemote.value = true;
    sess.lastModifiedTime.value = gq(e);
    sess.summary.value = (e.summary as string | undefined) ?? "";
    sess.remoteRepo.value = e.remoteRepo as any;
    sess.remoteStatus.value = e.remoteStatus as Record<string, unknown> | undefined;
  };
  const mergeRemoteSessions = (
    existing: any[],
    rows: Array<Record<string, unknown>>,
  ): any[] => {
    const out = [...existing];
    const seen = new Set<string>();
    for (const e of rows) {
      const id = e.id as string | undefined;
      if (!id) continue;
      seen.add(id);
      const found = out.find((s) => s.sessionId.value === id && s.isRemote.value);
      if (found) applyRemoteRow(found, e);
      else {
        const created = sessionFactory() as any;
        applyRemoteRow(created, e);
        out.push(created);
      }
    }
    // 远程域清理：上轮在列、本轮不在且非 active 的远程对象剔除并释放订阅
    return out.filter((s) => {
      const id = s.sessionId.value as string | undefined;
      if (!id || seen.has(id)) return true;
      if (!s.isRemote.value) return true; // 本地对象不属于远程域
      if (s === activeSession.peek()) return true;
      (s as { dispose?: () => void }).dispose?.();
      return false;
    });
  };

  // 原 @200033-200036：collapsedPanelSections 信号 + 持久化往返簿记
  // （写入在途计数 / 写序号 / 读被跳过标记——setPanelSectionCollapsed 与
  // listCollapsedPanelSections 的竞态防护）
  const collapsedPanelSections = new StoreSignal<string[]>([]);
  let sectionWritesInFlight = 0;
  let sectionWriteSeq = 0;
  let sectionReadSkipped = false;

  /* ── 会话列表过滤（原 @3882368 sessionListFilter=Le(rv)/listFilterWriteSeq=0；
   *    门面 @3895650 listSessionListFilter/@3895940 updateSessionListFilter）──
   * 原版经宿主 settings 持久化（update 即写、启动经 data-initial-list-filter 回灌 +
   * 挂载重读），重载后保留；此前 connection.ts:679-684 两 wire 方法零调用、过滤条件
   * 仅存 SessionList 组件 useState（审计 2026-11-21）。 */
  const sessionListFilter = new StoreSignal<SessionListFilterShape>({ ...SESSION_LIST_FILTER_DEFAULT });
  let listFilterWriteSeq = 0;

  // 原 @200029-200031 groupWritesInFlight/groupWriteSeq/groupReadOwed + 会话分区
  // 簿记 @200025-200027（sessionSectionWriteSeq/WritesInFlight/ReadSkipped）——
  // listSessionGroups 竞控 + updateSessionSectionCollapseState 写序号防陈旧回包。
  let groupWritesInFlight = 0;
  let groupWriteSeq = 0;
  let groupReadOwed = false;
  let groupNoticeSeq = 0;
  let sessionSectionWriteSeq = 0;
  let sessionSectionWritesInFlight = 0;
  let sessionSectionReadSkipped = false;
  // 原 @200480 listSessionsPromise —— listSessions 单飞守卫载体
  let listSessionsPromise: Promise<void> | undefined;
  // 原 @200011 remoteTabShown = !1 —— SessionList onRemoteTabShown 落点（noteRemoteTabShown）
  let remoteTabShown = false;
  // 原 @200014 remoteListInFlight —— listRemoteSessions 后台单飞载体
  let remoteListInFlight: { background: boolean; done: Promise<void> } | undefined;

  // 原 doListRemoteSessions @201037+ 主体（在飞守卫后的实际拉取）——远程列映射为
  // isRemote=true 信号形会话对象（AppShell:508/SessionList remoteStatus 消费面）。
  // 原体尚有 listSessionsPromise 排队/remoteReconnecting 置位半——reconnecting 信号
  // 还原树恒 false（桥接裁剪,如实声明）。sessions 于下方字面量赋值,调用期已就位。
  const doListRemoteSessions = async (background: boolean): Promise<void> => {
    try {
      const reply = (await connection.sendRequest({
        type: "list_remote_sessions",
        ...(background ? { background: true } : {}),
      })) as { sessions?: Array<Record<string, unknown>> };
      sessions.remoteSessions.value = mergeRemoteSessions(
        (sessions.remoteSessions as unknown as { peek(): any[] }).peek(),
        reply.sessions ?? [],
      );
      sessions.remoteConnected.value = true;
      sessions.remoteSessionsLoaded.value = true;
    } catch {
      sessions.remoteSessions.value = [];
      sessions.remoteConnected.value = false;
      sessions.remoteSessionsLoaded.value = true;
    }
  };
  // 原 reloadRemoteSessionsInView @201016-201019：非账号等待态即后台重拉
  // （经 listRemoteSessions 门面——在飞单飞并入；remoteListAwaitsAccount 簿记
  // 未还原 → 恒 false = 原体非等待路径）。sessions 于下方字面量赋值,调用期已就位。
  const reloadRemoteSessionsInView = (): void => {
    void (sessions as unknown as { listRemoteSessions(o?: { background?: boolean }): Promise<void> }).listRemoteSessions({ background: true });
  };

  /* ── 原体 Iue @178893-178920 派生信号面（SessionsStore 镜像）────────────
   *    Iue 的七个 Bn 读 connection 信号（sessionStates/openSessionIds/
   *    unreadSessionKeys/liveElsewhereSessions/sidebarSessionIds/
   *    sessionGroupsVersion/activeSessionId），boot @310607 把整面递给 qFt
   *    8 props。此前还原树把这组面留在 main.tsx 的 StoreSignal 镜像桥
   *    （仅 list-only webview 装配）。本节在 SessionsStore 上补**原生派生面**
   *    （形状 {value, peek, subscribe} 与 StoreSignal 兼容）——main.tsx 桥可
   *    随之简化为直传 sessions.sessionStates 等（消费侧文件,报告注明）。
   *    Bn 值去重语义照 F9.h 门（派生值身份不变 → 订阅者不重跑；`?? []` 兜底
   *    每读新实例 → 恒通知,与原传播图一致）。 */
  const derivedFromConnection = <T,>(
    read: () => T,
    sources: Array<{ subscribe: (fn: () => void) => () => void }>,
  ): { value: T; peek: () => T; subscribe: (fn: () => void) => () => void } => {
    let last: T;
    let initialized = false;
    const listeners = new Set<() => void>();
    const notify = (): void => {
      const next = read();
      if (initialized && Object.is(next, last)) return;
      initialized = true;
      last = next;
      for (const fn of [...listeners]) fn();
    };
    return {
      get value(): T {
        return read();
      },
      peek: (): T => read(),
      subscribe: (fn: () => void): (() => void) => {
        listeners.add(fn);
        const offs = sources.map((source) => source.subscribe(notify));
        return () => {
          listeners.delete(fn);
          for (const off of offs) off();
        };
      },
    };
  };
  // 原体 @178909-178918 七派生（`?? []`/`?? 0` 兜底照原体;其余无兜底）
  const sessionStatesDerived = derivedFromConnection(
    () => connection.sessionStates.value ?? [],
    [connection.sessionStates],
  );
  const openSessionIdsDerived = derivedFromConnection(() => connection.openSessionIds.value, [connection.openSessionIds]);
  const unreadSessionKeysDerived = derivedFromConnection(() => connection.unreadSessionKeys.value, [connection.unreadSessionKeys]);
  const liveElsewhereSessionsDerived = derivedFromConnection(() => connection.liveElsewhereSessions.value, [connection.liveElsewhereSessions]);
  const sidebarSessionIdsDerived = derivedFromConnection(() => connection.sidebarSessionIds.value, [connection.sidebarSessionIds]);
  // 原体 connection.sessionGroupsVersion = Le(0) @179001 + Iue Bn `?? 0`
  // @178916-178918 —— 还原树 connection 面无该信号 → store 层载体,
  // session_groups_changed 处理器（下方 onReverseRequest）做版本化 ++
  const sessionGroupsVersion = new StoreSignal<number>(0);
  const activeSessionIdDerived = derivedFromConnection(() => connection.activeSessionId.value, [connection.activeSessionId]);

  // 原 seedSelectionIfUnset @200390-200394 —— 选区未置且面板可见 → 种 context
  // 当前选区(applySelectionUpdate 随行暴露,审计 2026-11-21 已还原 @3784261)。
  const seedSelectionIfUnsetImpl = (session: Record<string, any>): void => {
    const current = (context.currentSelection as { value: unknown } | undefined)?.value;
    if (
      (session.selection as { value: unknown } | undefined)?.value === undefined &&
      connection.isVisible.value !== false &&
      current != null
    )
      (session.applySelectionUpdate as (v: unknown) => void)(current);
  };
  const sessions: SessionsStore = {
    activeSession,
    sessions: sessionsList,
    /* ── 原体 Iue 派生信号面 @178909-178919（小节头注;main.tsx 镜像桥可简化
     *    为直传 sessions.sessionStates 等七面）── */
    sessionStates: sessionStatesDerived,
    openSessionIds: openSessionIdsDerived,
    unreadSessionKeys: unreadSessionKeysDerived,
    liveElsewhereSessions: liveElsewhereSessionsDerived,
    sidebarSessionIds: sidebarSessionIdsDerived,
    sessionGroupsVersion,
    activeSessionId: activeSessionIdDerived,
    localSessionsLoaded,
    teleportError,
    teleportingSession: teleportingSessionSignal,
    pendingRemoteTeleport: new StoreSignal<Record<string, unknown> | undefined>(undefined),
    remoteSessions: new StoreSignal<Record<string, unknown>[]>([]),
    remoteSessionsLoaded: new StoreSignal<boolean>(false),
    remoteConnected: new StoreSignal<boolean>(false),
    remoteReconnecting: new StoreSignal<boolean>(false),
    config,
    claudeConfig,
    authStatus,
    busy,
    messages,
    hasConversationContent,
    defaultCwd,
    currentRepo,
    isOnboardingDismissed,
    hostUnresponsive,
    isVisible,
    // 原体 @200350-200401 createSession：工厂创建 → await this.getConnection()
    // （@200352，连接 opened 决议后才激活）→ watch/isExplicit/激活。第 44 轮收口
    // 实测原体空态抽签时点（LCG 位 14 = 12 条引导 requestId 之后、launchClaude
    // 之前，flush 链 flushSyncCallbacks←performSyncWorkOnRoot→commitRootImpl→
    // flushPassiveEffects(起始)）由本 await 决定：activeSession 在 init 响应任务的
    // 微任务级联内（createSession 延续）置位 → 空态挂载的 React sync flush 排在
    // opened.then 注册的引导请求回调之后、solid 批末效应（preloadConnection→
    // launchClaude）之前。此前同步置位 → activeSession 在 t=0 即存在 → 空态在首次
    // 提交挂载 → 抽抢跑到位 4。原版 createSession 不发 launch —— launch 由
    // activeSession 效应 @200172-200186 → preloadConnection @195756 触发
    // （boot IIFE 先于 createSession 分支调用 → 引导查询的 opened 延续先注册、
    // launch 的 opened.then 后注册 → launch_claude 最后出站）。
    createSession: async (
      opts: {
        isExplicit?: boolean;
        existingWorktree?: { name?: string; path: string };
        restoresUrlSession?: boolean;
        isSuperseded?: () => boolean;
      } = {},
    ) => {
      const created = sessionFactory() as any;
      await connection.opened;
      const isExplicit = opts.isExplicit !== false;
      created.isExplicit.value = isExplicit;
      const cfg = config.peek() as Record<string, unknown> | undefined;
      if (typeof cfg?.initialPermissionMode === "string" && cfg.initialPermissionMode.length > 0) {
        created.permissionMode.value = cfg.initialPermissionMode;
      }
      if (opts.existingWorktree) {
        created.worktree.value = opts.existingWorktree;
        created.cwd.value = opts.existingWorktree.path;
      }
      if (opts.isSuperseded?.()) return created;
      const prevActive = activeSession.peek() as { isPanelInitial?: boolean; sessionId?: { peek?: () => unknown } } | null;
      if (isExplicit && prevActive?.isPanelInitial === true && !prevActive.sessionId?.peek?.()) {
        created.isPanelInitial = true;
      }
      sessionsList.value = [created, ...sessionsList.peek()];
      activeSession.set(created);
      seedSelectionIfUnsetImpl(created);
      return created;
    },
    sessionGroups: new StoreSignal<Array<Record<string, unknown>>>([]),
    sessionGroupsLoaded: new StoreSignal<boolean>(false),
    sessionSectionCollapseState: new StoreSignal<Record<string, unknown>>({}),
    // 原 @200033 collapsedPanelSections = Le([]) —— 侧栏 Account & usage / Session
    // manager 两个分区的折叠态（qFt @309812 读取）
    collapsedPanelSections: collapsedPanelSections,
    // 原体 @3882368 sessionListFilter=Le(rv) —— 会话列表过滤状态（SessionListPanel
    // 挂载 listSessionListFilter 回读 + updateSessionListFilter 乐观写；SessionList
    // listFilter/onUpdateListFilter props 消费面由批次 W 接线）
    sessionListFilter,
    // 原 listSessionGroups @200498-200519 1:1：组读 + 分区折叠态竞控采纳——
    // 写在途 → 置 sessionSectionReadSkipped 跳过本读；写序号已前进 → 重读；
    // 否则采纳 THe(o.sectionCollapseState)（归一 @185742 + Ok @185741 缺省）。
    // 组值采纳：groupWritesInFlight>0 → return；非 forceAdopt 且 groupWriteSeq
    // 已前进 → return；否则清 groupReadOwed + 落 groups/loaded。
    // （此前还原名 fetchSessionGroups、无任何竞控——现为 1:1 名面 + 语义。）
    listSessionGroups: async (opts?: { forceAdopt?: boolean }) => {
      try {
        const seq = groupWriteSeq;
        const sectionSeq = sessionSectionWriteSeq;
        const reply = (await connection.sendRequest({ type: "get_session_groups" })) as {
          groups?: Array<Record<string, unknown>>;
          sectionCollapseState?: Record<string, unknown>;
        };
        if (sessionSectionWritesInFlight > 0) {
          sessionSectionReadSkipped = true;
        } else if (sectionSeq !== sessionSectionWriteSeq) {
          sessionSectionReadSkipped = false;
          void (sessions.listSessionGroups as () => Promise<void>)();
        } else {
          sessionSectionReadSkipped = false;
          sessions.sessionSectionCollapseState.value = normalizeSectionCollapseState(reply.sectionCollapseState);
        }
        if (groupWritesInFlight > 0) return;
        if (!opts?.forceAdopt && seq !== groupWriteSeq) return;
        groupReadOwed = false;
        sessions.sessionGroups.value = reply.groups ?? [];
        sessions.sessionGroupsLoaded.value = true;
      } catch (e) {
        console.error("Failed to load session groups:", e);
      }
    },
    // 原 updateSessionGroups @200521-200546 1:1：groupWriteSeq++ + 乐观落值 +
    // groupWritesInFlight++ → 持久化；失败置 groupReadOwed + 通知（通知面
    // showNotification 原文照录）；收尾在飞-- → groupReadOwed 且无在飞 → 重拉。
    // （此前还原为"乐观落值+无条件尾拉 fetchSessionGroups"——与原体不一致，
    // 原体成功路径不重拉。）
    updateSessionGroups: async (groups: Array<Record<string, unknown>>) => {
      const next = Array.isArray(groups) ? groups : []; // 原 NHe @185825 校验失败 → []
      const seq = ++groupWriteSeq;
      sessions.sessionGroups.value = next;
      groupWritesInFlight += 1;
      try {
        await connection.sendRequest({ type: "update_session_groups", groups: next });
      } catch (e) {
        console.error("Failed to persist session groups:", e);
        groupReadOwed = true;
        if (seq > groupNoticeSeq) {
          groupNoticeSeq = groupWriteSeq;
          void connection
            .showNotification(
              "Couldn't save your change to session groups. If the change is missing now or after a restart, make it again.",
              "error",
            )
            .catch(() => {});
        }
      } finally {
        groupWritesInFlight -= 1;
      }
      if (groupReadOwed && groupWritesInFlight === 0) void (sessions.listSessionGroups as () => Promise<void>)();
    },
    // 批次 S 旧名（SessionListPanel forceAdopt @335 / 挂载链 @355 / onRefresh 消费面
    // 与 store 内多处调用）→ 委托 1:1 名面，保持既有消费点零改动。
    fetchSessionGroups: (opts?: { forceAdopt?: boolean }) => (sessions.listSessionGroups as (o?: { forceAdopt?: boolean }) => Promise<void>)(opts),
    /* ── 折叠面板分区 + 账户用量（原 @200572-200612/@200635-200644 1:1；
     *    qFt 挂载链 @309644 与 GFn/View details 消费） ── */
    // 原 listCollapsedPanelSections @200572-200589：读序号防陈旧回包；写入在途时
    // 跳过本读（置 sectionReadSkipped）；写序号已前进 → 重读一次
    listCollapsedPanelSections: async () => {
      try {
        const t = sectionWriteSeq;
        const n = (await connection.sendRequest({ type: "get_collapsed_panel_sections" })) as {
          sections?: unknown;
        };
        if (sectionWritesInFlight > 0) {
          sectionReadSkipped = true;
          return;
        }
        sectionReadSkipped = false;
        if (t !== sectionWriteSeq) {
          void (sessions.listCollapsedPanelSections as () => Promise<void>)();
          return;
        }
        collapsedPanelSections.value = normalizeCollapsedPanelSections(n.sections);
      } catch (e) {
        console.error("Failed to load collapsed panel sections:", e);
      }
    },
    // 原 setPanelSectionCollapsed @200590-200612：乐观写本地信号（ZPe 切换）+
    // 持久化；失败或在途读被跳过 → 复位后重拉
    setPanelSectionCollapsed: async (section: string, collapsed: boolean) => {
      const toggle = { section, collapsed };
      sectionWriteSeq += 1;
      collapsedPanelSections.value = toggleCollapsedPanelSection(collapsedPanelSections.value, toggle);
      sectionWritesInFlight += 1;
      let failed = false;
      try {
        await connection.sendRequest({ type: "update_collapsed_panel_sections", toggle } as never);
      } catch (e) {
        console.error("Failed to persist collapsed panel sections:", e);
        failed = true;
      } finally {
        sectionWritesInFlight -= 1;
      }
      if (failed || sectionReadSkipped) {
        sectionReadSkipped = sectionWritesInFlight > 0;
        if (!sectionReadSkipped) void (sessions.listCollapsedPanelSections as () => Promise<void>)();
      }
    },
    // 原 openAccountUsage @200635-200637：View details 按钮（qFt mt @309819-309821）
    openAccountUsage: async () => {
      try {
        await connection.sendRequest({ type: "open_account_usage" });
      } catch (e) {
        console.error("Failed to open Account & usage:", e);
      }
    },
    // 原体 @3895650 listSessionListFilter：读序号防陈旧回包（写序号已前进 → 本读作废），
    // 归一后与当前值不同才写信号。挂载链 = SessionListPanel listSessions("sidebar_mount")
    // 同链（原 @6003954）。此前 store 无该方法面（审计 2026-11-21）。
    listSessionListFilter: async () => {
      const seq = listFilterWriteSeq;
      try {
        const reply = (await connection.sendRequest({ type: "get_session_list_filter" })) as { filter?: unknown };
        if (seq !== listFilterWriteSeq) return;
        const next = normalizeSessionListFilter(reply.filter);
        if (JSON.stringify(next) !== JSON.stringify(sessionListFilter.peek())) sessionListFilter.value = next;
      } catch (e) {
        console.error("Failed to load the session list filter:", e);
      }
    },
    // 原体 @3895940 updateSessionListFilter：先写序号 + 本地信号（乐观），再持久化；
    // 失败仅 console.error（原体同语义,无回滚）。此前 wire 方法零调用 → 重载丢过滤（审计 2026-11-21）。
    updateSessionListFilter: async (filter: SessionListFilterShape): Promise<void> => {
      listFilterWriteSeq += 1;
      sessionListFilter.value = filter;
      try {
        await connection.sendRequest({ type: "update_session_list_filter", filter } as never);
      } catch (e) {
        console.error("Failed to persist the session list filter:", e);
      }
    },
    // 原 requestUsageUpdate @200642-200644：鉴权身份变化后拉用量
    // （qFt 挂载 effect @309636-309640）
    requestUsageUpdate: async () => {
      try {
        await connection.sendRequest({ type: "request_usage_update" });
      } catch (e) {
        console.error("Failed to request a usage update:", e);
      }
    },
    /* ── 侧栏门面四方法（原 @200565/@200649/@200726/@201013——此前挂账,SessionList
     *    F/V/z/@309905 消费面静默降级为 undefined,菜单项隐藏）── */
    // 原 setSessionUnread @200565-200570：sessionKey/unread 透传 wire
    // {type:"set_session_unread", sessionKey, unread}（connection @179843-179848）。
    setSessionUnread: async (sessionKey: string, unread: boolean) => {
      try {
        await connection.setSessionUnread(sessionKey, unread);
      } catch (e) {
        console.error("Failed to set session unread:", e);
      }
    },
    // 原 updateSessionSectionCollapseState @200649-200676：RHe 布尔归一（空补丁零出站）
    // → 写序号++ + 本地合并（Ahe @185758 展开）+ 写在途++ → 持久化；失败 → 尾拉；
    // 收尾在途-- → 失败或在途读被跳过 → 复位读被跳标记 → 无在飞写时尾拉组。
    updateSessionSectionCollapseState: async (patch: unknown) => {
      const normalized = normalizeSessionSectionCollapsePatch(patch);
      if (Object.keys(normalized).length === 0) return;
      sessionSectionWriteSeq += 1;
      sessions.sessionSectionCollapseState.value = {
        ...sessions.sessionSectionCollapseState.value,
        ...normalized,
      };
      sessionSectionWritesInFlight += 1;
      let failed = false;
      try {
        await connection.updateSessionSectionCollapseState(normalized);
      } catch (e) {
        console.error("Failed to persist section collapse state:", e);
        failed = true;
      } finally {
        sessionSectionWritesInFlight -= 1;
      }
      if (failed || sessionSectionReadSkipped) {
        sessionSectionReadSkipped = sessionSectionWritesInFlight > 0;
        if (!sessionSectionReadSkipped) void (sessions.listSessionGroups as () => Promise<void>)();
      }
    },
    // 原 unarchiveSessions @200726-200757：收 [会话,id] 对 → restoreArchivedSessions
    // （teleported 会话加 "remote:" 前缀 @185771 入剪枝集）→ 组乐观剪枝（hN @185829）
    // → groupWritesInFlight++ → writeArchivedFlags（乐观 archived=false + 失败回滚
    // @200758-200784）→ 尾拉组。wire = unarchive_sessions(sessionIds)（connection @911）。
    unarchiveSessions: async (rows: Array<Record<string, any>>) => {
      const pairs: Array<[Record<string, any>, string]> = [];
      for (const row of rows) {
        const id = row?.sessionId?.value as string | undefined;
        if (id) pairs.push([row, id]);
      }
      if (pairs.length === 0) return;
      // 原 restoreArchivedSessions @200739-200757：剪枝集含 teleported 镜像键
      const keys = new Set<string>();
      for (const [row, id] of pairs) {
        keys.add(id);
        const teleported = row?.teleportedFromSessionId?.value as string | undefined;
        if (teleported) keys.add(`remote:${teleported}`); // 原 Fk @185771
      }
      const pruned = pruneSessionGroups(sessions.sessionGroups.value, keys);
      if (pruned !== null) sessions.sessionGroups.value = pruned;
      groupWritesInFlight += 1;
      try {
        // 原 writeArchivedFlags @200758-200784：乐观 archived=false + 失败回滚
        for (const [row] of pairs) row.archived.value = false;
        try {
          await connection.unarchiveSessions(pairs.map(([, id]) => id));
        } catch (e) {
          console.error(`Failed to unarchive ${pairs.length === 1 ? "session" : "sessions"}:`, e);
          for (const [row] of pairs) row.archived.value = true;
        }
      } finally {
        groupWritesInFlight -= 1;
      }
      void (sessions.listSessionGroups as () => Promise<void>)();
    },
    // 原 noteRemoteTabShown @201013-201015：落标记 + true 时后台重拉远端列
    // （reloadRemoteSessionsInView @201016-201019 → listRemoteSessions background）。
    noteRemoteTabShown: (shown: boolean) => {
      remoteTabShown = shown;
      if (shown) reloadRemoteSessionsInView();
    },
    /* ── 会话列表/生命周期面（AppShell 调用；原版 @179634-179890/
     *    200386-200470/201095-201215 语义，桥接裁剪点见注释）── */
    // 原 listSessions @200480-200494：listSessionsPromise 单飞守卫——在飞期间
    // 并发调用（"panel_boot"/"sidebar_mount"/"manual" 等）await 同一在飞读、
    // 不再出站（boot 双跑/多触发点下 list_sessions_request 恰 1 条 wire 的机制）。
    listSessions: async (entryPoint?: string) => {
      if (listSessionsPromise !== undefined) {
        await listSessionsPromise;
        return;
      }
      const task = (async () => {
        try {
          const result = (await connection.sendRequest({ type: "list_sessions_request", ...(entryPoint !== undefined ? { entryPoint } : {}) })) as {
            sessions?: Array<Record<string, unknown>>;
          };
          // 原 doListSessions @200828：`if (!b.isCurrentWorkspace) continue` —— 只收
          // 当前工作区会话。缺此过滤时其他文件夹的会话会漏进侧栏（1:1 语义）。
          // 列元素经 mergeServerSessions 映射为信号形会话对象（原 fromServer 面）。
          const rows = (result.sessions ?? []).filter((b) => (b as { isCurrentWorkspace?: boolean }).isCurrentWorkspace === true);
          sessionsList.set(mergeServerSessions(sessionsList.peek(), rows));
          localSessionsLoaded.set(true);
        } catch (e) {
          console.warn("store: list_sessions failed:", e);
        }
      })();
      listSessionsPromise = task;
      try {
        await task;
      } finally {
        listSessionsPromise = undefined;
      }
    },
    // 原 listSessionsAfterInFlight @200493-200497：在飞列表读完成后**再拉一轮**
    // （archive/store 推送与 activate 深链的重拉面——与 listSessions 的"并入在飞"
    // 相反：推送语义是"在飞读已过时，读毕必须重读"）。
    listSessionsAfterInFlight: async (entryPoint?: string) => {
      if (listSessionsPromise !== undefined) await listSessionsPromise.catch(() => {});
      await (sessions.listSessions as (m?: string) => Promise<void>)(entryPoint);
    },
    listedSessions: () => sessionsList.value,
    // 原 listRemoteSessions @201021-201034：remoteListInFlight 单飞——在飞时
    // background 触发并入在飞读、非 background 触发并入无 background 标记的在飞读
    // （false/未传并入、双方都 background 则并入）；否则开新读。
    // remoteListAsked/remoteListLive/awaitingUrlSession/账号态簿记未还原（如实缺位）。
    listRemoteSessions: async (options?: { background?: boolean }) => {
      const background = options?.background === true;
      const inFlight = remoteListInFlight;
      if (inFlight !== undefined && (background || !inFlight.background)) {
        await inFlight.done;
        return;
      }
      const task = { background, done: Promise.resolve().then(() => doListRemoteSessions(background)) };
      remoteListInFlight = task;
      try {
        await task.done;
      } finally {
        if (remoteListInFlight === task) remoteListInFlight = undefined;
      }
    },
    renameSession: async (sessionId: string, title: string) => {
      try {
        await connection.sendRequest({ type: "rename_session", sessionId, title });
        // 本地列表同步标题（原 adoptPersistedTitle @200548-200560：写信号而非换行对象）
        for (const s of sessionsList.peek() as any[]) {
          if (s.sessionId.value === sessionId) {
            s.summary.value = title;
            s.hasPersistedTitle.value = true;
          }
        }
      } catch (e) {
        console.warn("store: rename_session failed:", e);
      }
    },
    archiveSession: async (sessionId: string) => {
      // 原体 archiveSession @3898019 + writeArchivedFlag @3899122 +
      // replaceActiveSessionIfArchived @3899845:乐观写 archived 旗标(失败回滚);
      // 归档的若是激活会话 → activeSession 清空并 createSession()(其内部自动激活
      // 新会话,与原版一致)——此前归档激活会话后聊天区仍停留在已归档会话。
      const row = (sessionsList.peek() as any[]).find((s) => s.sessionId.value === sessionId);
      const active = activeSession.peek() as any;
      if (row) row.archived.value = true;
      try {
        await connection.sendRequest({ type: "archive_session", sessionId });
      } catch (e) {
        if (row) row.archived.value = false;
        console.warn("store: archive_session failed:", e);
        return;
      }
      if (active && active.sessionId?.value === sessionId) {
        activeSession.set(null); // 原体置 void 0;本树 StoreSignal 类型为 |null
        void (sessions.createSession as () => unknown)();
      }
      void (sessions.listSessions as (m?: string) => Promise<void>)();
    },
    unarchiveSession: async (sessionId: string) => {
      try {
        await connection.sendRequest({ type: "unarchive_session", sessionId });
      } catch (e) {
        console.warn("store: unarchive_session failed:", e);
      }
      void (sessions.listSessions as (m?: string) => Promise<void>)();
    },
    checkGitStatus: async () => {
      try {
        return await connection.sendRequest({ type: "check_git_status" });
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
      }
    },
    checkoutBranch: async (branch: string) => {
      try {
        await connection.sendRequest({ type: "checkout_branch", branch });
        return { success: true };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
    openFolder: async () => {
      try {
        const reply = (await connection.sendRequest({ type: "open_folder" })) as { opened?: boolean };
        return reply.opened === true;
      } catch {
        return false;
      }
    },
    // 原 @200431 tabOpenElsewhere 深链裁剪——桥接为单面板宿主，无别处打开的标签
    focusTabShowing: () => false,
    // 原 @200397：激活种子会话（selection 种子 + teleport 解析通知为桥接裁剪）
    activateWithSeed: (seed: Record<string, unknown>) => {
      activeSession.set(seed);
    },
    // 原 @200457：teleport 放弃通知（面板宿主消息，桥接无此通道）→ 无操作
    notifyPanelTeleportAbandoned: () => {},
    // 原 @201095：仅远程会话可 teleport；桥接无远程端 → 非远程快速失败
    fetchTeleportData: async (session: Record<string, any>) => {
      if (session?.isRemote?.value !== true || !session?.sessionId?.value) return { success: false };
      teleportError.set(undefined);
      teleportingSessionSignal.set(session);
      try {
        const response = (await connection.sendRequest({ type: "teleport_session", sessionId: session.sessionId.value })) as Record<string, unknown>;
        return { success: true, reusedExisting: false, response };
      } catch (e) {
        teleportError.set(e instanceof Error ? e.message : String(e));
        return { success: false };
      } finally {
        teleportingSessionSignal.set(undefined);
      }
    },
    // 原 @201168：teleport 落地（消息注入/摘要/本地 id/列表重排）
    finalizeTeleport: (session: Record<string, any>, response: Record<string, any>) => {
      const remoteId = session.sessionId?.value;
      session.isRemote.value = false;
      if (remoteId) (session.teleportedFromSessionId as { value: string | undefined }).value = remoteId;
      if (Array.isArray(response.messages)) {
        (session.messages as { value: unknown[] }).value = response.messages;
      }
      if (response.summary) session.summary.value = response.summary;
      (session.teleportedMessageCount as { value: number }).value = (session.messages as { value: unknown[] }).value.length;
      (session.teleportSavedAt as { value: number }).value = response.savedAt ?? Date.now();
      if (response.localSessionId) session.sessionId.value = response.localSessionId;
      sessions.remoteSessions.value = sessions.remoteSessions.value.filter((row) => row !== session);
      sessionsList.value = [session as Record<string, unknown>, ...sessionsList.value];
      activeSession.set(session);
    },
    // 原 Jfe.updateSkippedBranch @201216-201217 → connection.updateSkippedBranch @179671-179678（1:1）
    updateSkippedBranch: async (sessionId: string, branch: string, failed: boolean): Promise<void> => {
      await connection.sendRequest({ type: "update_skipped_branch", sessionId, branch, failed } as never);
    },
    // 恢复已有会话（sessions 列表点击 → resolve_session_request + resume launch）
    openSession: (row: Record<string, unknown>) => {
      // 列表元素自本修后是信号形会话对象(mergeServerSessions);兼容裸记录入参
      // (AppShell boot 深链等历史调用面),字段统一经 *Sig 取值。
      const rec = row as Record<string, any>;
      // boot 深链(kind:"open_session")传进来的正是 sessionsList 里的信号形会话对象 ——
      // 此时必须**复用**而不是新建:新建会让 activeSession 指向一个不在列表里的对象
      // (侧栏高亮定位失败),且新对象的 messages/busy/permissionMode 全是空初值。
      // 复用行对象时它已带 resolve 过的 cwd/标题,无需再发 resolve_session_request。
      const listed = (sessionsList.value as Array<Record<string, unknown>>).find((r) => r === rec);
      if (listed !== undefined) {
        activeSession.set(listed as any);
        return Promise.resolve(listed);
      }
      const sigVal = (v: unknown): unknown =>
        v !== null && typeof v === "object" && "value" in (v as object) ? (v as { value: unknown }).value : v;
      const sid = (sigVal(rec.sessionId) as string | undefined) ?? (rec.id as string | undefined);
      const created = sessionFactory() as any;
      if (sid !== undefined) created.sessionId.value = sid;
      // 原 D0.fromServer @195661-195692 的行→会话面:transcriptOnDisk=true +
      // worktree→cwd + summary/hasPersistedTitle(loadFromServer→launch 前同步
      // 就位,避免 launch 落默认 cwd/标题空)
      created.transcriptOnDisk = true;
      const worktreeIn = sigVal(rec.worktree) as { path?: string } | undefined;
      if (worktreeIn?.path) created.cwd.value = worktreeIn.path;
      created.summary.value = (sigVal(rec.summary) as string | undefined) ?? "";
      created.hasPersistedTitle.value = !!rec.customTitle;
      // 原 D0.fromServer @195682-195690 的记录→会话映射（teleport 三行 1:1；
      // skippedBranch/branchCheckoutFailed/teleportBranch 为持久化记录字段）
      const skipped = sigVal(rec.skippedBranch);
      if (skipped) {
        created.skippedBranch.value = skipped;
        created.branchCheckoutFailed.value = sigVal(rec.branchCheckoutFailed) ?? false;
      }
      const remoteRepoIn = sigVal(rec.remoteRepo) as { branch?: string } | undefined;
      const teleportBranch = (sigVal(rec.teleportBranch) as string | undefined) ?? remoteRepoIn?.branch;
      if (teleportBranch)
        created.remoteRepo.value = { owner: "", name: "", branch: teleportBranch };
      // 原体 activateSessionFromServer @200951 不直接 launch:activeSession 置位
      // (置于 sessionId/transcriptOnDisk 之后)→ store 级 watcher(isOffline
      // @195635)→ loadFromServer(拉 transcript 渲染)→ 尾部 launch(resume)。
      // 此前此处直 __launchChannel 与 loadFromServer 尾部双 launch,且 transcript
      // 永不拉取(空桩)→ 聊天区空白(真机 2026-11-20)。
      activeSession.set(created);
      void (async () => {
        try {
          const resolved = (await connection.sendRequest({ type: "resolve_session_request", sessionId: sid })) as Record<string, unknown>;
          created.cwd.value = (resolved.cwd as string) ?? defaultCwd.peek();
        } catch {}
      })();
      return Promise.resolve(created);
    },
    // 原 seedSelectionIfUnset @200390-200394(实现在上方闭包,本成员=原版公开面)
    seedSelectionIfUnset: seedSelectionIfUnsetImpl,
    /* ── 原 activateSessionFromServer @200951-201033 1:1（服务端补拉半边）──
     *    列表命中直激活；未命中经 listSessions("activate") 复查（原体走
     *    connection 级裸读 @179634，不并 store 单飞、不 merge 侧栏列表）→
     *    resolveSession 未列出会话补拉 → D0.fromServer 建会话面入列激活。
     *    参数序（原消费者 @310502/@310685）：sessionId、initialPrompt、
     *    isStale（激活已被更新一轮否决）、onSession（命中/新建行回调，
     *    原 z=resumeInterruptedTurnOnLoad 注记入口）、opts.listIsCurrent
     *    （fresh_after_missing_saved 传入：跳过列表复查 @310692）。 */
    activateSessionFromServer: async (
      sessionId: string,
      initialPrompt?: string,
      isStale?: () => boolean,
      onSession?: (session: Record<string, any>) => void,
      opts?: { listIsCurrent?: boolean },
    ): Promise<boolean> => {
      // 原 r() @200952-200962：store 列表按 sessionId.value 命中 → initialPrompt
      // 写入 + onSession + activeSession 置位；loadFailed → loadFromServer({retry})
      // （其余加载由 activeSession watcher @200172 驱动，同原体不在此 launch）
      const activateExisting = (): boolean => {
        const found = (sessionsList.value as Array<Record<string, any>>).find(
          (h) => (h as { sessionId?: { value?: string } }).sessionId?.value === sessionId,
        );
        if (!found) return false;
        if (initialPrompt !== undefined) found.initialPrompt.value = initialPrompt;
        onSession?.(found);
        activeSession.set(found);
        const loadFailedSig = found.loadFailed as { value: boolean } | undefined;
        if (loadFailedSig?.value) void (found.loadFromServer as (o?: { retry?: boolean }) => Promise<void>)({ retry: true });
        return true;
      };
      if (activateExisting()) return true;
      let serverRow: Record<string, unknown> | undefined;
      if (!opts?.listIsCurrent) {
        // 原体 `u = await s.listSessions("activate")` @200969：connection 级裸读
        // （@179634 直 sendRequest；非 store 单飞 listSessions——activate 复查不
        // 并轨在飞读、不落侧栏列表）。此处经 connection.listSessions 直发，回包
        // 原样自持（u.sessions.find(h => h.id === e) 在裸回包上查 @200974）。
        const listed = (await connection.listSessions("activate")) as { sessions?: Array<Record<string, unknown>> } | undefined;
        if (isStale?.()) return true;
        if (activateExisting()) return true;
        serverRow = listed?.sessions?.find((h) => h.id === sessionId);
      }
      if (serverRow === undefined) {
        // 原体 @200976-200980：`a = await s.resolveSession(e)`——connection 级
        // @179651 返回 .session（可 undefined）；还原树 connection.resolveSession
        // 返回整信封 → 此处解 .session（宿主 resolve_session_response @5697 形状）。
        // 陈旧否决 → r() 复查 → 仍无 → false（回退建会话由 lBn 决策面负责）。
        const resolved = (await connection.resolveSession(sessionId)) as { session?: Record<string, unknown> } | undefined;
        serverRow = resolved?.session;
        if (isStale?.()) return true;
        if (activateExisting()) return true;
        if (!serverRow) return false;
      }
      // 原体 @200982-201000：D0.fromServer 建面（sessionFromServer = applyServerRow
      // 同函数）→ restorableSessionMode @200715 + adoptPersistedSessionMode
      // @197324（modePersist.seedMirror/permissionModeIsRestoreSeed 面未还原，
      // permissionMode 直写如实偏差）→ 无持久模式回退 initialPermissionMode
      // @200985 → watch（原体 permissionRequested/onCliSessionId 注册面：还原树
      // 权限推送经 store 层转发 @4900、dropCopies 未还原）→ initialPrompt →
      // 头插列表 → onSession → 激活。
      const created = sessionFromServer(serverRow) as Record<string, any>;
      const kk = (configValue: unknown): boolean =>
        configValue !== undefined &&
        (configValue as Record<string, unknown>).allowDangerouslySkipPermissions === true &&
        ((configValue as Record<string, unknown>).claudeSettings as Record<string, any> | undefined)?.effective?.permissions?.disableBypassPermissionsMode !== "disable";
      const restorableMode = (row: Record<string, unknown>, connectionConfig: { value?: unknown } | undefined): string | undefined => {
        const mode = row.permissionMode as string | undefined;
        if (!mode) return undefined;
        if (mode === "bypassPermissions" && !kk(connectionConfig?.value)) return undefined;
        return mode;
      };
      const initialPermissionMode = (connection.config as { value?: Record<string, unknown> } | undefined)?.value?.initialPermissionMode as string | undefined;
      const persisted = restorableMode(serverRow, connection.config as { value?: unknown } | undefined);
      // 原体 @200984-200986：有持久模式 → adoptPersistedSessionMode（置值+modePersist
      // seedMirror+permissionModeIsRestoreSeed=true，三键收口 2026-11-23）；无 → 回退
      // initialPermissionMode 直写。
      if (persisted !== undefined) (created.adoptPersistedSessionMode as (m: string) => void)(persisted);
      else if (initialPermissionMode !== undefined) created.permissionMode.value = initialPermissionMode;
      if (initialPrompt !== undefined) created.initialPrompt.value = initialPrompt;
      sessionsList.value = [created as unknown as Record<string, unknown>, ...sessionsList.value];
      onSession?.(created);
      activeSession.set(created);
      // 原体 @201000：seedSelectionIfUnset(l)（选区未置且面板可见 → 种当前选区）。
      seedSelectionIfUnsetImpl(created);
      return true;
    },
  };

  // 原 @200330-200331：constructor 内同步应用 #root dataset 种子（原 uAe
  // .collapsedPanelSectionsSeed @310427 = dataset.initialCollapsedSections；
  // 还原宿主 panelController 尚未注入该 dataset → 恒 undefined → []，no-op）
  {
    const seedRaw = (document.getElementById("root") as HTMLElement | null)?.dataset?.initialCollapsedSections;
    const seeded = parseCollapsedPanelSectionsSeed(seedRaw);
    if (seeded.length > 0) collapsedPanelSections.value = seeded;
  }
  // 原体 @3888850：constructor 内同步应用会话列表过滤种子（uAe.sessionListFilterSeed
  // @6017378 = dataset.initialListFilter；还原宿主 panelController.ts:4108 已注入）——
  // k$ 非默认才采用。此前无种子面 → 重载即回落默认过滤（审计 2026-11-21）。
  {
    const filterSeedRaw = (document.getElementById("root") as HTMLElement | null)?.dataset?.initialListFilter;
    const seededFilter = parseSessionListFilterSeed(filterSeedRaw);
    if (sessionFilterIsCustomized(seededFilter)) sessionListFilter.value = seededFilter;
  }

  /* ── context（HostContext 全量面） ── */
  type CommandSpec = Record<string, unknown> & { id: string; label?: string };
  const commandRegistry = {
    _version: 0,
    _sections: new Map<string, Array<{ spec: CommandSpec; section: string; fn: () => void }>>(),
    _listeners: new Set<() => void>(),
    _bump() {
      commandRegistry._version++;
      for (const fn of [...commandRegistry._listeners]) fn();
    },
    // 原 registerAction @253098 → registerActions 单条委托(1:1)
    registerAction(spec: CommandSpec, section: string, fn: () => void) {
      commandRegistry.registerActions([{ command: spec, action: fn }], section);
    },
    // 原 registerActions @253101 —— 批量 upsert:同 id 原位替换(保序),新 id 追加;
    // "Slash Commands" 按标签排序;"Context"/"Settings"/"Model" 按原版固定序;
    // Context 组 bookmarks 移到 rewind 之后(1:1)。
    registerActions(entries: Array<{ command: CommandSpec; action: () => void }>, section: string) {
      if (!commandRegistry._sections.has(section)) commandRegistry._sections.set(section, []);
      const list = commandRegistry._sections.get(section)!;
      const indexById = new Map(list.map((o, r) => [o.spec.id as string, r]));
      for (const { command, action } of entries) {
        const at = indexById.get(command.id);
        if (at !== undefined) list[at] = { spec: command, section, fn: action };
        else {
          indexById.set(command.id, list.length);
          list.push({ spec: command, section, fn: action });
        }
      }
      if (section === "Slash Commands") list.sort((o, r) => String(o.spec.label ?? "").localeCompare(String(r.spec.label ?? "")));
      if (section === "Context") {
        const order = ["attach-file", "mention-file", "clear-conversation"];
        list.sort((s, a) => {
          const l = order.indexOf(s.spec.id as string);
          const c = order.indexOf(a.spec.id as string);
          const d = l === -1 ? order.length : l;
          const u = c === -1 ? order.length : c;
          return d - u;
        });
        const bm = list.findIndex((s) => s.spec.id === "bookmarks");
        if (bm !== -1 && list.some((s) => s.spec.id === "rewind")) {
          const [row] = list.splice(bm, 1);
          const at = list.findIndex((l2) => l2.spec.id === "rewind");
          list.splice(at + 1, 0, row);
        }
      }
      if (section === "Settings") {
        const order = ["login", "login-alias", "logout", "logout-alias"];
        list.sort((r, s) => {
          const a = order.indexOf(r.spec.id as string);
          const l = order.indexOf(s.spec.id as string);
          const c = a === -1 ? order.length : a;
          const d = l === -1 ? order.length : l;
          return c - d;
        });
      }
      if (section === "Model") {
        const order = ["model", "effort-level", "effort-auto", "ultracode", "toggle-thinking", "switch-models-on-flag", "account-usage"];
        list.sort((r, s) => {
          const a = order.indexOf(r.spec.id as string);
          const l = order.indexOf(s.spec.id as string);
          const c = a === -1 ? order.length : a;
          const d = l === -1 ? order.length : l;
          return c - d;
        });
      }
      commandRegistry._bump();
    },
    unregisterAction(id: string, section?: string) {
      for (const [sec, list] of [...commandRegistry._sections]) {
        if (section !== undefined && sec !== section) continue;
        const filtered = list.filter((x) => x.spec.id !== id);
        if (filtered.length !== list.length) {
          if (filtered.length === 0) commandRegistry._sections.delete(sec);
          else commandRegistry._sections.set(sec, filtered);
          commandRegistry._bump();
        }
      }
    },
    executeCommand(id: string) {
      for (const list of commandRegistry._sections.values()) {
        const hit = list.find((x) => x.spec.id === id);
        if (hit) {
          hit.fn();
          return;
        }
      }
    },
    // q6e.getCommand @253170-253177（1:1：按 sections 顺序找首个 id 命中）
    getCommand(id: string) {
      for (const list of commandRegistry._sections.values()) {
        const hit = list.find((x) => x.spec.id === id);
        if (hit) return hit.spec;
      }
      return undefined;
    },
    findCommandByLabel(label: string) {
      for (const list of commandRegistry._sections.values()) {
        const hit = list.find((x) => x.spec.label === label);
        if (hit) return hit.spec;
      }
      return undefined;
    },
    // q6e.getCommandsBySection @253190-253197（1:1：hasQuery=true 不过滤 filterOnly）
    getCommandsBySection(hasQuery = false) {
      const out: Record<string, Array<CommandSpec & { run: () => void }>> = {};
      for (const [sec, list] of commandRegistry._sections) {
        const kept = hasQuery ? list : list.filter((x) => !(x.spec as { filterOnly?: boolean }).filterOnly);
        if (kept.length > 0) out[sec] = kept.map((x) => ({ ...x.spec, run: x.fn }));
      }
      return out;
    },
    subscribe(fn: () => void) {
      // 返回解绑函数（useSyncExternalStore 契约：React 卸载时把它当函数调用；
      // 曾返回 {dispose} 对象 → "destroy is not a function"/cleanup 泄漏）
      commandRegistry._listeners.add(fn);
      return () => {
        commandRegistry._listeners.delete(fn);
      };
    },
    version: 1,
  };

  const safeFocus = (el: HTMLElement | null) => {
    try {
      el?.focus({ preventScroll: false });
    } catch {}
  };

  // 原体 forceLogin=Le(!1) @5248600:登录 UI 的开关信号(showLogin 置位/
  // closeLogin 复位);isAuthenticated 原版是 Bn(()=>!forceLogin&&hasSessionView)
  // 派生,还原以可变信号等价(showLogin 写 false/closeLogin 写 true)。
  const forceLogin = new StoreSignal<boolean>(false);
  const isAuthenticatedSig = new StoreSignal<boolean>(true);
  const canCloseLoginSig = new StoreSignal<boolean>(false);

  const context: HostContext = {
    host: "vscode",
    get codeColorsEnabled() {
      // 原 @269913 —— experimentGates.tengu_vscode_code_colors !== false(默认开)
      const c = config.value as { experimentGates?: Record<string, unknown> } | undefined;
      return c?.experimentGates?.tengu_vscode_code_colors !== false;
    },
    hostUnresponsive,
    // 原体 isAuthenticated=Bn(()=>!forceLogin&&hasSessionView) 派生;showLogin/
    // closeLogin 写本信号等价(还原树暂无 hasSessionView 门控)。
    isAuthenticated: isAuthenticatedSig,
    // 原体 @269980-269982 派生信号(读 config.value?.isOnboardingEnabled ?? false)：
    // 随 boot init 与 update_state 推送同步写入本信号，保持 SignalLike<boolean> 契约。
    isOnboardingEnabled,
    isOnboardingDismissed,
    authStatus,
    // 原体 @5248682：slashCommands=Bn(()=>(claudeConfig??storedClaudeConfig)?.commands)
    // —— CLI 宣告 commands 的派生信号（registerAuthCommands hA 判定据此注销内置
    // login/logout filterOnly 别名）。此前恒 [] 无写面 → CLI 宣告同名命令时内置
    // 别名不注销（审计 2026-11-21）。还原树 claudeConfig 覆盖原体
    // claudeConfig??storedClaudeConfig 两侧（init get_claude_state + update_state 推送）。
    slashCommands: slashCommandsSig,
    gatewaySignInOffered: false,
    loginPromptDisabled: false,
    commandRegistry: commandRegistry as unknown as HostContext["commandRegistry"],
    defaultCwd,
    currentRepo,
    assetUris: assetUrisSignal,
    config,
    claudeConfig,
    // renderContent(原 @270148:Ke(z7/F9n, {content, context})——工具渲染器
    // renderOutput 渲染工具结果内容块;此前缺失 → Bash OUT 行抛 "renderContent
    // is not a function" → F9n 边界吞错 → 工具卡 OUT 行不渲染)
    renderContent: (blockModel: { content: unknown }) => {
      // 经注册表取 ContentBlock(ContentBlock 模块加载时自注册——避免 store→组件
      // 模块循环的求值期依赖;未注册时降级为纯文本)
      const render = getContentBlockRenderer();
      if (!render) {
        const c = (blockModel.content as { content?: unknown }).content;
        return (typeof c === "string" ? c : JSON.stringify(c ?? "")) as unknown;
      }
      return render({
        content: { content: blockModel.content },
        context: contextRef.current,
      }) as unknown;
    },
    isVisible,
    // terminal banner（原 WAt @281204：宿主 state.showTerminalBanner 推送；
    // 此前 context 缺该信号 → banner 永不渲染——真机样式事故三缺口之一）
    showTerminalBanner,
    dismissTerminalBanner: () => {
      try {
        globalThis.localStorage?.setItem("claude-vscode-terminal-banner-dismissed", "true");
      } catch {}
      showTerminalBanner.set(false);
    },
    showClaudeTerminalSetting: () => {
      void connection.sendRequest({ type: "open_config_file", configType: "terminal" } as never).catch(() => {});
    },
    // 原 @269937：focusViewEnabled 由宿主 config 推送（settings.getFocusView，
    // init state + update_state 双路径）——getter 读 config 信号（渲染期读入
    // useSignals 捕获集合，config 变更即重渲）
    get focusViewEnabled() {
      const c = config.value as Record<string, unknown> | undefined;
      return c?.focusViewEnabled === true;
    },
    showMessageTimestamps: false,
    messageTimeDisplay: undefined,
    scrollToBottomOnSend: true,
    ambientFocusAllowed: () => ambientFocusWindowRef.current,
    safeFocus,
    atMentionEvents,
    focusLastMessageSignal,
    inputFocusRequests,
    consumeInputFocusRequest: () => {
      const n = inputFocusRequests.peek();
      if (n > 0) {
        inputFocusRequests.value = 0;
        return true;
      }
      return false;
    },
    pendingPluginInstall,
    createNewConversationEvents,
    activateSessionEvents,
    openPluginsDialogEvents,
    accountUsageDialogRequests,
    openURL: (url: string) => void connection.sendRequest({ type: "open_url", url }).catch(() => {}),
    openFile: (path: string) => void connection.sendRequest({ type: "open_file", filePath: path }).catch(() => {}),
    revertFileChanges: (changes: unknown[]) => connection.revertFileChanges(changes),
    acceptFileChanges: (changes: unknown[]) => connection.acceptFileChanges(changes),
    undoFileReviewAction: () => connection.undoFileReviewAction(),
    redoFileReviewAction: () => connection.redoFileReviewAction(),
    getFileReviewState: () => connection.getFileReviewState(),
    // 有意添加(非原版):自定义模型供应商管理门面(connection 顶层请求直通;返回原始响应,
    // 响应解包与错误信封 throw 由 ModelProviderSection 组件面处理)。
    listProviders: () =>
      connection
        .listProviders()
        .then(applyProviderResponse) as Promise<{ view: unknown; activeSelection: unknown }>,
    createPersonalProvider: (input?: { templateId?: string; providerName?: string }) =>
      connection
        .createPersonalProvider(input ?? {})
        .then(applyProviderResponse) as Promise<unknown>,
    savePersonalProviderOverlay: (
      providerId: string,
      config: unknown,
      metadata?: { providerName?: string | null; enabled?: boolean },
    ) =>
      connection
        .savePersonalProviderOverlay(providerId, config, metadata)
        .then(applyProviderResponse) as Promise<unknown>,
    deletePersonalProvider: (providerId: string) =>
      connection.deletePersonalProvider(providerId).then(applyProviderResponse) as Promise<unknown>,
    addPersonalModel: (providerId: string, modelId: string, config: unknown, useRecommendedConfig?: boolean) =>
      connection
        .addPersonalModel(providerId, modelId, config, useRecommendedConfig)
        .then(applyProviderResponse) as Promise<unknown>,
    savePersonalModelDraft: (input: {
      providerId: string;
      originalModelId: string;
      nextModelId: string;
      personalConfig: unknown;
      useRecommendedConfig?: boolean;
    }) => connection.savePersonalModelDraft(input).then(applyProviderResponse) as Promise<unknown>,
    setPersonalModelEnabled: (providerId: string, modelId: string, enabled: boolean) =>
      connection
        .setPersonalModelEnabled(providerId, modelId, enabled)
        .then(applyProviderResponse) as Promise<unknown>,
    deletePersonalModel: (providerId: string, modelId: string) =>
      connection.deletePersonalModel(providerId, modelId).then(applyProviderResponse) as Promise<unknown>,
    renamePersonalModel: (providerId: string, currentModelId: string, nextModelId: string) =>
      connection
        .renamePersonalModel(providerId, currentModelId, nextModelId)
        .then(applyProviderResponse) as Promise<unknown>,
    reorderPersonalProviders: (providerIds: string[]) =>
      connection.reorderPersonalProviders(providerIds).then(applyProviderResponse) as Promise<unknown>,
    reorderPersonalModels: (providerId: string, modelIds: string[]) =>
      connection.reorderPersonalModels(providerId, modelIds).then(applyProviderResponse) as Promise<unknown>,
    setActiveProvider: (selection: unknown) =>
      connection.setActiveProvider(selection).then(applyProviderResponse) as Promise<unknown>,
    // 药丸弹层聚合面:视图/激活信号 + 单飞刷新 + 激活动作(复用 setActiveProvider 通道)。
    modelProviders: {
      view: modelProvidersView,
      active: modelProvidersActive,
      refresh: (): Promise<void> => {
        if (!modelProvidersSingleFlight) {
          modelProvidersSingleFlight = connection
            .listProviders()
            .then(applyProviderResponse)
            .then(
              () => undefined,
              () => undefined,
            )
            .finally(() => {
              modelProvidersSingleFlight = null;
            });
        }
        return modelProvidersSingleFlight;
      },
      setActive: (selection: unknown) =>
        connection.setActiveProvider(selection).then(applyProviderResponse) as Promise<unknown>,
    },
    fetchProviderModels: (input: { apiType: string; baseUrl: string; apiKey?: string | null; headers?: Record<string, string> | null }) =>
      connection.fetchProviderModels(input) as Promise<unknown>,
    testProviderConnectivity: (input: { apiType: string; baseUrl: string; apiKey?: string | null; headers?: Record<string, string> | null }) =>
      connection.testProviderConnectivity(input) as Promise<unknown>,
    // 原体 @5244738 getPlanComments(e)=connection.planCommentsByChannel.value.get(e)??[] /
    // @5251336 removePlanComment(e,t)=connection.removePlanComment(e,t)（connection 面
    // @3451921：本地 map 按 id 过滤 + 出站 remove_plan_comment）。此前携桩的 rowContext
    // 是死代码、真实消费面 stores.context 缺方法 → plan 权限卡求值即 TypeError、
    // [Re: ...] 注入/评论移除全失效（审计 2026-11-21）。
    getPlanComments: (channelId: string): unknown[] => connection.planCommentsByChannel.value.get(channelId) ?? [],
    removePlanComment: (channelId: string, commentId: string): void => {
      const map = new Map(connection.planCommentsByChannel.peek() as Map<string, Array<{ id?: string }>>);
      const list = map.get(channelId) ?? [];
      map.set(channelId, list.filter((r) => r.id !== commentId));
      connection.planCommentsByChannel.set(map);
      void connection.sendRequest({ type: "remove_plan_comment", channelId, commentId } as never).catch(() => {});
    },
    // 原体 @270039 openInEditor(e,t,n) → connection.openInEditor @179727 出站
    // {type:"open_in_editor", sessionId, newSessionGroupId, usage}(usage 第三参
    // 原样透传,宿主 channel.ts:1470 parseSessionUsage 解析做
    // session_list_row_clicked 埋点)。qFt 侧栏三入口全经此:行点击 @309727
    // (Mh remote: 前缀)、组内新会话 @309784(仅 newSessionGroupId)、New session
    // 按钮 @309865(零参)。此前 context 缺该方法 → SessionListPanel 可选链
    // 静默空转 → 侧栏点击零反应(真机 2026-11-19 实锤,0 出站消息)。
    openInEditor: (sessionId?: string, newSessionGroupId?: string, usage?: unknown) =>
      void connection.sendRequest({ type: "open_in_editor", sessionId, newSessionGroupId, usage } as never).catch(() => {}),
    // 原体 @3464642 wire 键为 folderPath(此前发 path → 宿主读 folderPath 得 undefined →
    // Uri.file(undefined) 抛异常被吞,新窗口不打开;审计 2026-11-21)。
    openFolderInNewWindow: (folderPath: string) => void connection.sendRequest({ type: "open_folder_in_new_window", folderPath } as never).catch(() => {}),
    // 原体 @270094 openClaudeInTerminal(e,t,n) → connection.openClaudeInTerminal
    // @3463938:{type:"open_claude_in_terminal",prompt:e,args:t,location:n}
    // (宿主 case @5316 校验 prompt/args/location);"open_in_terminal" 宿主无 case。
    openClaudeInTerminal: (command?: string, args?: string[], target?: string) =>
      void connection.sendRequest({ type: "open_claude_in_terminal", prompt: command, args, location: target } as never).catch(() => {}),
    openConfig: () => void connection.sendRequest({ type: "open_config" } as never).catch(() => {}),
    openHelp: () => void connection.sendRequest({ type: "open_help" } as never).catch(() => {}),
    // 原体门面 @5249898:config.openNewInTab 为真时发 new_conversation_tab 出站
    // (connection @3461368 {initialPrompt,sessionId})并返回 true;否则 false 交给
    // 调用方走 createSession 侧栏路径。此前恒 false 且不读 config → 四条新建
    // 路径(命令/按钮/create_new_conversation/ChatArea)永不走编辑器新标签。
    startNewConversationTab: (initialPrompt?: string, sessionId?: string) => {
      if ((config.peek() as { openNewInTab?: boolean } | undefined)?.openNewInTab !== true) return false;
      void connection.startNewConversationTab(initialPrompt, sessionId).catch(() => {});
      return true;
    },
    sessions,
    forkConversationInPlace: async (sessionId: string, prompt: string, resumeAtMessageId?: string) => {
      const prevSession = activeSession.peek() as Record<string, { value?: unknown } | undefined> | null;
      const reply = (await connection.forkConversation(sessionId, resumeAtMessageId)) as { sessionId?: string } | undefined;
      const newSessionId = reply?.sessionId;
      if (newSessionId !== undefined) {
        const created = (await (sessions as unknown as {
          openSession(row: Record<string, unknown>): Promise<Record<string, any> | undefined>;
        }).openSession({ id: newSessionId })) as
          | {
              send: (text: string, attachments?: unknown[], allowSelection?: boolean, origin?: { kind: string }) => Promise<void>;
              initialPrompt?: { value: string };
              modelSelection?: { value: unknown };
              permissionMode?: { value: unknown };
              effortLevel?: { value: unknown };
            }
          | undefined;
        if (created !== undefined) {
          if (prevSession?.modelSelection?.value !== undefined && created.modelSelection && created.modelSelection.value === undefined) {
            created.modelSelection.value = prevSession.modelSelection.value;
          }
          if (prevSession?.permissionMode?.value !== undefined && created.permissionMode && created.permissionMode.value === undefined) {
            created.permissionMode.value = prevSession.permissionMode.value;
          }
          if (prevSession?.effortLevel?.value !== undefined && created.effortLevel && created.effortLevel.value === undefined) {
            created.effortLevel.value = prevSession.effortLevel.value;
          }
          if (prompt !== "") {
            void created.send(prompt, [], true, { kind: "human" });
          }
        }
      }
      return newSessionId;
    },
    // 原体门面 @5250167:forkConversation(sessionId,prompt,resumeAt) → wire 发
    // fork_conversation(响应取 .sessionId)→ openNewInTab ? startNewConversationTab
    // (prompt,newId) : viewSession(newId,prompt)(=activateSessionFromServer:激活
    // 会话+initialPrompt)。此前 context 缺方法 → fork 对话/从消息 fork 调用即
    // TypeError(审计 2026-11-21)。
    forkConversation: async (sessionId: string, prompt: string, resumeAtMessageId?: string) => {
      const reply = (await connection.forkConversation(sessionId, resumeAtMessageId)) as { sessionId?: string } | undefined;
      const newSessionId = reply?.sessionId;
      if (newSessionId !== undefined) {
        if ((config.peek() as { openNewInTab?: boolean } | undefined)?.openNewInTab === true) {
          void connection.startNewConversationTab(prompt, newSessionId).catch(() => {});
        } else {
          const created = (await (sessions as unknown as {
            openSession(row: Record<string, unknown>): Promise<Record<string, any> | undefined>;
          }).openSession({ id: newSessionId })) as { initialPrompt?: { value: string } } | undefined;
          if (created !== undefined && prompt !== "") created.initialPrompt!.value = prompt;
        }
      }
      return "";
    },
    // 原体 @5250949 showLogin(){this.forceLogin.value=!0} —— 纯本地信号置位
    // (isAuthenticated=Bn(()=>!forceLogin&&hasSessionView) 翻 false → 主布局切换
    // AuthScreen);原版从不发送 show_login 出站(两端宿主均无 case)。
    // 此前杜撰出站 + isAuthenticated 恒 true → Sign-in 点击无任何可见反应。
    showLogin: () => {
      forceLogin.value = true;
      isAuthenticatedSig.value = false;
      canCloseLoginSig.value = true;
    },
    signOut: () => void connection.sendRequest({ type: "sign_out" } as never).catch(() => {}),
    // 原体 @5250956 closeLogin(){this.forceLogin.value=!1}
    closeLogin: () => {
      forceLogin.value = false;
      isAuthenticatedSig.value = true;
      canCloseLoginSig.value = false;
    },
    canCloseLogin: canCloseLoginSig,
    submitOAuthCode: async () => {},
    // 原体 @270081 login(method, onProgress, signal) → Promise<boolean>（auth_url 到达即完成）；
    // stub 未接线 → false（登录未完成）
    login: async (): Promise<boolean> => false,
    // 原体 getter @269960：读 connection 的 gatewayQuestion 推送信号（原 @180121 写入）；
    // PanelConnection 尚未镜像该推送信号，现恒 undefined —— 与原版未推送时同值
    gatewayQuestion: undefined as never,
    // 原体 getter @269966/@269971：读 config.value?.cliStartError / cliStartErrorCause
    get cliStartError(): string | undefined {
      const c = config.value as { cliStartError?: string } | undefined;
      return c?.cliStartError;
    },
    get cliStartErrorCause(): string | undefined {
      const c = config.value as { cliStartErrorCause?: string } | undefined;
      return c?.cliStartErrorCause;
    },
    // 原体 @5251656 dismissOnboarding=(e)=>{...t.dismissOnboarding(e)} 转发实参 →
    // connection @3464438 出站 {type:"dismiss_onboarding",dismissType:e}
    // （e = Onboarding.tsx:705 的 "welcome"|"tooltip"）。此前丢弃实参、载荷缺
    // dismissType 键（审计 2026-11-21）。
    dismissOnboarding: (dismissType: "welcome" | "tooltip") => {
      isOnboardingDismissed.value = true;
      void connection.sendRequest({ type: "dismiss_onboarding", dismissType } as never).catch(() => {});
    },
    productFeedbackDisabled: new StoreSignal<boolean>(true),
    analyticsDisabled: new StoreSignal<boolean>(false),
    busy,
    commandRegistryV: commandRegistry as unknown as HostContext["commandRegistry"],
    /* ComposerContext 面 */
    // 曾缺失此键 → ChatComposer.tsx:3372（usage 修正失败）与 :4630（@-mention 警告）
    // 的 t.showNotification(...) 运行期为 undefined，同步 TypeError。
    showNotification: (
      message: string,
      severity?: "info" | "warning" | "error",
      buttons?: readonly string[],
      onlyIfNotVisible?: boolean,
    ): Promise<string | undefined> =>
      connection.showNotification(message, severity, buttons, onlyIfNotVisible),
    showReviewUpsellBanner: new StoreSignal<boolean>(false),
    // 原 context.marketplaceType（@295582/295622/295587 DPt 读 e.marketplaceType
    // 选 review URL / "for VS Code" 文案）。宿主 state 携带 marketplaceType
    // （cliBridgeManager.ts:4879/7068 getMarketplaceType），init/update_state 落
    // store config（见下方两处 set），getter 读之，缺省 "vscode"。
    get marketplaceType(): string {
      const c = config.peek() as { marketplaceType?: unknown } | undefined;
      return c?.marketplaceType === "openvsx" ? "openvsx" : "vscode";
    },
    // 原 @179871 SessionsStore.dismissReviewUpsellBanner(e)：sendRequest
    // {type:"dismiss_review_upsell_banner", metadata:e} → 宿主 channel.ts:2357
    // 落 globalState + showReviewUpsellBanner=false + pushStateUpdate（回推后
    // 下方 update_state 镜像把信号置回 false，横幅卸载）。
    dismissReviewUpsellBanner: (metadata: unknown): Promise<unknown> =>
      connection.sendRequest({ type: "dismiss_review_upsell_banner", metadata } as never),
    // 原体 getter @269944-269947：`get spellcheckEnabled() { if (Ese() === null)
    //   return !1; return this.comms.connection.value?.config.value?.spellcheckEnabled ?? !1; }`
    // —— Ese() 读模块级 z9n（@269819-269823，原 bundle 全程仅声明处 null 赋值——压缩原体
    // grep 实证 @5244598-5244602）→ 本构建恒 null → getter 恒 false。此前还原写死 true
    // → 拼写检查门全开（挂账收口 2026-11-21）。z9n 钩子按原体留模块级变量保语义。
    get spellcheckEnabled(): boolean {
      if (spellcheckSurfaceHost() === null) return false;
      return (config.peek() as { spellcheckEnabled?: boolean } | undefined)?.spellcheckEnabled ?? false;
    },
    spellcheckUserWords: new StoreSignal<string[]>([]),
    currentSelection: new StoreSignal<{ startColumn?: number } | null>(null),
    consumeAccountUsageDialogRequest: () => {
      const n = accountUsageDialogRequests.peek();
      if (n > 0) {
        accountUsageDialogRequests.value = 0;
        return true;
      }
      return false;
    },
    // 以下四项原体全是读 config.value 的 getter/计算信号（@269896-269901），还原成了死常量,
    // 宿主推送的非默认值全被忽略。照同文件 focusViewEnabled 的既有 getter 模式还原。
    // ctrlJInsertsNewline 尤其要紧:原体默认 `?? !0`(true),还原写死 false —— 默认值反转。
    get ctrlJInsertsNewline() {
      const c = config.value as Record<string, unknown> | undefined;
      return c?.ctrlJInsertsNewline ?? true;
    },
    get useCtrlEnterToSend() {
      const c = config.value as Record<string, unknown> | undefined;
      return c?.useCtrlEnterToSend ?? false;
    },
    speechToTextEnabled: false,
    speechToTextMicDenied: false,
    toggleDictationSignal: new ConnSignal<void>(undefined as never),
    // 原体 @269952-269955 computed（读 config.forcedLoginMethod）；值域 LoginMethod
    // （AuthScreen.tsx:79；@190056 比较 "console"/"gateway"，@272549 读 .value）。
    // 随 boot init 与 update_state 推送同步写入本信号，保持 SignalLike 契约与订阅追踪。
    forcedLoginMethod,
    platform: "darwin",
    showReviewUpsellDismiss: () => {},
  };
  contextRef.current = context;

  // rowContext.fileOpener（原 @270022-270031 fileOpener 面）：open → connection 层
  // open_file；openContent（原 @270027-270030）——连接在（原 @310445 构造即
  // connected）走 connection.openContent（原 @179551，payload editable），无连接
  // resolve void。RowHostContext.fileOpener 只声明 open，调用侧经
  // as unknown as 收窄（MessageRow:2651 / ToolRenderersBasic:147 /
  // ToolRenderersWeb:91），故此处先按完整形态定型再挂进 rowContext。
  const rowFileOpener: {
    open: (path: string, loc?: unknown) => void;
    openContent: (content: string, fileName: string, editable: boolean) => Promise<string | undefined>;
  } = {
    // 原体 @179218-179220:openFile 带 location 键(宿主 cliBridgeManager 读 request.location,
    // channel.ts 用 location.{searchText,heading,startLine,endLine} 跳行/高亮)。
    // 此前类型声明有 loc 形参、实现却没转发 → 文件能打开但不跳起始行、Edit 不高亮 new_string。
    open: (path: string, loc?: unknown) => void connection.sendRequest({ type: "open_file", filePath: path, location: loc }).catch(() => {}),
    openContent: (content: string, fileName: string, editable: boolean): Promise<string | undefined> => {
      if (connection.state.value !== "connected") return Promise.resolve(undefined);
      return connection.openContent(content, fileName, editable);
    },
  };

  // rowContext（MessageRow HostContext 面）
  const rowContext: RowHostContext = {
    openURL: (url: string) => void connection.sendRequest({ type: "open_url", url }).catch(() => {}),
    host: "vscode",
    get codeColorsEnabled() {
      const c = config.value as { experimentGates?: Record<string, unknown> } | undefined;
      return c?.experimentGates?.tengu_vscode_code_colors !== false;
    },
    fileOpener: rowFileOpener,
    get focusViewEnabled() {
      const c = config.value as Record<string, unknown> | undefined;
      return c?.focusViewEnabled === true;
    },
    showMessageTimestamps: false,
    isAuthenticated: context.isAuthenticated as never,
    authStatus,
    commandRegistry: commandRegistry as never,
    safeFocus,
    // 原体 @5244738：context 转发 connection 聚合（与上方 stores.context 实现一致）；
    // 此前 () => []/() => {} 死桩（rowContext 未被消费,桩照录以免回归）。
    getPlanComments: (channelId: string): unknown[] => context.getPlanComments(channelId),
    removePlanComment: (channelId: string, commentId: string): void => context.removePlanComment(channelId, commentId),
  };

  /* ── 反向请求注册（原版 processRequestInner @180016） ── */
  const activeSessionRef = () => activeSession.peek() as Record<string, unknown> | null;

  connection.onReverseRequest("tool_permission_request", async (request, signal) => {
    const s = activeSessionRef();
    if (!s) return { type: "tool_permission_response", result: { behavior: "deny", message: "No active session" } };
    const ch = (s.claudeChannelIdGetter as () => string | undefined)();
    const req = makePermissionRequest(ch ?? "", request);
    // 原体 @3474195 handleToolPermissionRequest：abort → reject("Aborted",!1) ——
    // 宿主 cancel_request（connection.ts cancel_request→controller.abort）时卡片即撤、
    // 立即回 deny/Aborted 响应。此前 signal 被丢弃 → 宿主 abort 后卡片残留（审计 2026-11-21）。
    const abortReject = (): void => req.reject("Aborted", false);
    if (signal?.aborted) {
      abortReject();
      return { type: "tool_permission_response", result: { behavior: "deny", message: "Aborted" } };
    }
    signal?.addEventListener("abort", abortReject, { once: true });
    const list = (s.permissionRequests as StoreSignal<PermissionRequest[]>).peek();
    (s.permissionRequests as StoreSignal<PermissionRequest[]>).value = [...list, req];
    // 原体 @3474368：卡片入列后 permissionRequested.emit —— 消费面（系统通知 +
    // Edit/Write 自动 diff + ExitPlanMode 计划预览）boot 侧注册，还原暂缺 → 挂账。
    (s.permissionRequested as ConnEvent<PermissionRequest> | undefined)?.emit(req);
    const answer = await (req as unknown as { answer: Promise<PermissionAnswer> }).answer;
    (s.permissionRequests as StoreSignal<PermissionRequest[]>).value = (s.permissionRequests as StoreSignal<PermissionRequest[]>)
      .peek()
      .filter((x) => x !== req);
    return { type: "tool_permission_response", result: answer };
  });

  connection.onReverseRequest("user_dialog_request", async (request, signal) => {
    const kind = request.dialogKind as string;
    const s = activeSessionRef();
    const ch = s ? ((s.claudeChannelIdGetter as () => string | undefined)() ?? "") : "";
    // 原体 case @3467815：handleUserDialogRequest 返回值（含 unsupported-kind/
    // 无会话的 cancelled 早退）一律在应答后 emit userDialogResolve —— 消费者
    // （会话构造 @3770103）对 refusal_fallback_prompt 解析做 transcript 逐出、对
    // fable overage 弹层置一次性标志。此前零 emit → 被拒消息残留（审计 2026-11-21）。
    // 注：emit 的 channelId 原体取信封 e.channelId；还原 onReverseRequest 不透传信封
    // （connection.ts:353），以推送到达时的活动会话通道近似。
    let result: unknown;
    if (!SUPPORTED_DIALOG_KINDS.includes(kind) || !s) {
      result = { behavior: "cancelled" };
    } else {
      // 宿主 cancel_request（connection.ts cancel_request→controller.abort）时对话框必须撤卡
      // 并以 cancelled 应答 —— 此前 signal 被丢弃 → 对话框永不移除、应答链悬空
      // （与 tool_permission_request 同款缺陷,该处 2026-11-21 已修）。
      let finishDialog: ((r: unknown) => void) | undefined;
      const onAbort = (): void => finishDialog?.({ behavior: "cancelled" });
      if (signal?.aborted) {
        result = { behavior: "cancelled" };
      } else {
        result = await new Promise<unknown>((resolve) => {
          let done = false;
          finishDialog = (r: unknown) => {
            if (done) return;
            done = true;
            resolve(r);
            (s.userDialogRequests as StoreSignal<UserDialogRequest[]>).value = (s.userDialogRequests as StoreSignal<UserDialogRequest[]>)
              .peek()
              .filter((x) => x !== (dialog as unknown as UserDialogRequest));
          };
          const dialog = {
            dialogKind: kind,
            payload: request.payload,
            complete: (choice: unknown) => finishDialog?.(choice),
            cancel: () => finishDialog?.({ behavior: "cancelled" }),
          } as UserDialogRequest;
          signal?.addEventListener("abort", onAbort, { once: true });
          (s.userDialogRequests as StoreSignal<UserDialogRequest[]>).value = [
            ...(s.userDialogRequests as StoreSignal<UserDialogRequest[]>).peek(),
            dialog,
          ];
        }).finally(() => {
          signal?.removeEventListener("abort", onAbort);
        });
      }
    }
    connection.userDialogResolved.emit({ channelId: ch, dialogKind: kind, payload: request.payload, result });
    return { type: "user_dialog_response", result };
  });

  // 原体 @3468104 case insert_at_mention：可见即 emit，隐藏入 pendingAtMentions
  // （visibility_changed 显形时 ≤RC 重放 @3469490）。此前隐藏即丢且信号零缓冲
  // （审计 2026-11-21）。
  connection.onReverseRequest("insert_at_mention", async (request) => {
    if (isVisible.value) atMentionEvents.set(request.text as string);
    else pendingAtMentions.push({ text: request.text as string, at: Date.now() });
    return {};
  });
  connection.onReverseRequest("focus_input", async () => {
    inputFocusRequests.value = inputFocusRequests.peek() + 1;
    return {};
  });
  // 原体 @3468738 case focus_last_message：可见即 emit，隐藏记 pendingFocusLastMessageAt
  // 时间戳（visibility_changed 显形时 ≤RC 重放 @3469689）。此前隐藏即丢（审计 2026-11-21）。
  connection.onReverseRequest("focus_last_message", async () => {
    if (isVisible.value) focusLastMessageSignal.set(undefined as never);
    else pendingFocusLastMessageAt = Date.now();
    return {};
  });
  connection.onReverseRequest("open_account_usage_dialog", async () => {
    accountUsageDialogRequests.value = accountUsageDialogRequests.peek() + 1;
    return {};
  });
  // 原 @180211-180212：panel_usage_update → BV 合并进 tv 面板用量信号
  // （宿主 cliBridgeManager.ts:7146 sendPanelUsageUpdate 推送）
  connection.onReverseRequest("panel_usage_update", async (request) => {
    applyPanelUsageUpdate(request.unifiedWindows as Record<string, unknown>);
    return {};
  });
  // 原 @180214-180215：active_session_totals_update → UD 活动会话用量信号
  // （宿主 cliBridgeManager.ts:7200 sendActiveSessionTotals 推送）
  connection.onReverseRequest("active_session_totals_update", async (request) => {
    sessionTotals.value = request.session as UsageSessionData | null;
    return {};
  });
  connection.onReverseRequest("create_new_conversation", async () => {
    createNewConversationEvents.set(undefined as never);
    return {};
  });
  connection.onReverseRequest("activate_session", async (request) => {
    activateSessionEvents.set({ sessionId: request.sessionId as string | undefined, initialPrompt: request.initialPrompt as string | undefined });
    return {};
  });
  connection.onReverseRequest("open_plugins_dialog", async (request) => {
    const payload = { pluginName: request.pluginName as string | undefined, marketplaceSource: request.marketplaceSource as string | undefined };
    openPluginsDialogEvents.set(payload);
    // 原 boot @6024590：s.add((D)=>{d.pendingPluginInstall.value=D}) —— 推送落
    // context.pendingPluginInstall（PluginsDialog 打开时自动安装；ChatArea onClose
    // 清空面已有）。此前该字段无写入者 → 市场链接触发的自动安装前置失效（审计 2026-11-21）。
    pendingPluginInstall.value = payload;
    return {};
  });
  connection.onReverseRequest("selection_changed", async (request) => {
    if (connection.isVisible.peek() !== false) {
      const s = activeSessionRef();
      if (s) (s.applySelectionUpdate as (v: unknown) => void)(request.selection);
    }
    return {};
  });
  // 原体 @3468359 case document_closed：emit documentClosedEvents → 会话构造订阅
  // （原 Jfe ctor @3888480）→ invalidateSelectionsForClosedDocument 清匹配选区。
  // 此前无操作 → 关闭文档后选区 chip 残留（审计 2026-11-21）。
  connection.onReverseRequest("document_closed", async (request) => {
    connection.documentClosedEvents.emit({ filePath: request.filePath as string, uri: request.uri });
    return {};
  });
  // 原体 @3472218 case proactive_suggestions_update：按 channelId 落 ByChannel map →
  // 按通道 computed（@3765631）→ EmptyState 建议 pill。还原 connection.onReverseRequest
  // 不透传信封 channelId（connection.ts:353 只传 request/signal），无法建 ByChannel 面
  // → 落推送到达时的活动会话（宿主 push 紧随 launchClaude，即该通道）。此前推送被
  // 静默丢弃、proactiveSuggestions 恒 []（审计 2026-11-21）。
  connection.onReverseRequest("proactive_suggestions_update", async (request) => {
    const s = activeSessionRef();
    if (s) (s.proactiveSuggestions as StoreSignal<unknown[]>).value = ((request.suggestions as unknown[]) ?? []);
    return {};
  });
  connection.onReverseRequest("session_groups_changed", async () => {
    // 原体 case @180241-180242：连接面 sessionGroupsVersion.value++（推送只增
    // 版本，重拉由 qFt forceAdopt effect @309630-309634 消费）。还原树保留既有
    // 直拉 fetchSessionGroups（聊天 webview 无 qFt effect 的既有补拉），叠加
    // SessionsStore 原生 sessionGroupsVersion 版本化（Iue 面 @178916 消费侧）。
    sessionGroupsVersion.value += 1;
    void (sessions.fetchSessionGroups as () => Promise<void>)();
    return {};
  });
  // 原体 @3472532 session_archive_changed → sessionArchiveChanged 信号 → store 效应
  // @3884946:listSessionsAfterInFlight("archive_sync") + listSessionGroups();
  // 原体 @3472544 session_store_changed → sessionStoreChanges 计数 → 效应
  // @3884962:listSessionsAfterInFlight("store_sync")。宿主推送源:启动清扫
  // auto-archive(sweepInactiveSessions,cliBridgeManager:5546)与配置迁移
  // (followMovedConfigHome,:6639)。此前处理器未注册 → 推送被静默丢弃,侧栏在
  // 自动归档/跨窗变更后不刷新(2026-11-20 实锤)。
  connection.onReverseRequest("session_archive_changed", async () => {
    // 原体 @200157-200161：listSessionsAfterInFlight("archive_sync") + listSessionGroups()
    // （在飞读毕必重读；组读无守卫）
    void (sessions.listSessionsAfterInFlight as (m?: string) => Promise<void>)("archive_sync");
    void (sessions.listSessionGroups as () => Promise<void>)();
    return {};
  });
  connection.onReverseRequest("session_store_changed", async () => {
    // 原体 @200166-200169：listSessionsAfterInFlight("store_sync")
    void (sessions.listSessionsAfterInFlight as (m?: string) => Promise<void>)("store_sync");
    return {};
  });
  // 原 @180056 session_renamed → 列表标题同步（adoptPersistedTitle 等价）
  connection.onReverseRequest("session_renamed", async (request) => {
    const sessionId = request.sessionId as string;
    const title = request.title as string;
    if (typeof sessionId === "string" && typeof title === "string") {
      // 原 adoptPersistedTitle @200548-200560（信号写，保对象身份）
      for (const s of sessionsList.peek() as any[]) {
        if (s.sessionId.value === sessionId) {
          s.summary.value = title;
          s.hasPersistedTitle.value = true;
        }
      }
    }
    return {};
  });
  connection.onReverseRequest("toggle_dictation", async () => ({}));
  connection.onReverseRequest("auth_url", async () => ({}));
  connection.onReverseRequest("await_config_home_request", async () => ({ configHome: "" }));
  connection.onReverseRequest("list_plan_comments", async () => ({ comments: [] }));
  connection.onReverseRequest("plan_comment", async () => ({}));

  /* ── document_closed → 选区逐出（原 Jfe ctor @3888480 订阅 + @3892120 函数体）──
   * 按 uri/filePath 匹配清空所有会话（含不在列表内的活动会话）的选区。 */
  const invalidateSelectionsForClosedDocument = (doc: { filePath: string; uri: unknown }): void => {
    const hit = (sel: unknown): boolean => {
      if (sel === undefined) return false;
      const s = sel as { sourceUri?: unknown; filePath?: unknown };
      if (s.sourceUri !== undefined) return s.sourceUri === doc.uri;
      return s.filePath === doc.filePath;
    };
    for (const s of sessionsList.value as Array<Record<string, any>>) {
      if (hit(s.selection?.value)) (s.applySelectionUpdate as (v: unknown) => void)(undefined);
    }
    const n = activeSession.value as Record<string, any> | null;
    if (n && !(sessionsList.value as Array<Record<string, any>>).includes(n) && hit(n.selection?.value)) {
      (n.applySelectionUpdate as (v: unknown) => void)(undefined);
    }
  };
  connection.documentClosedEvents.subscribe((doc) => invalidateSelectionsForClosedDocument(doc));

  /* ── 可见性镜像 + 隐藏推送重放（原 Lue visibility_changed case @3469490/3469689 的
   *    重放半；置位半在 connection.ts inline case，本订阅跟随其信号）──
   * 原版单一 isVisible 信号（connection 级）——还原侧 store 级 isVisible 此前无写面
   * （恒 true），一并镜像使 context.isVisible/UI 门控随之生效。 */
  connection.isVisible.subscribe((visible) => {
    isVisible.value = visible;
    if (!visible) return;
    const now = Date.now();
    if (pendingAtMentions.length > 0) {
      const queue = pendingAtMentions;
      pendingAtMentions = [];
      for (const p of queue) if (now - p.at <= RC) atMentionEvents.set(p.text);
    }
    if (pendingFocusLastMessageAt !== undefined) {
      const at = pendingFocusLastMessageAt;
      pendingFocusLastMessageAt = undefined;
      if (now - at <= RC) focusLastMessageSignal.set(undefined as never);
    }
  });

  /* ── 宿主无响应 watchdog（原 uAe ctor @6019728：watchHostLiveness=
   *    !IS_SIDEBAR&&!IS_SESSION_LIST_ONLY；probe=getSessionListFilter；send 臂=
   *    每次 postMessage；window from-extension 消息=复位）──
   * 此前无 watchdog → hostUnresponsive 恒 false，变灰/禁用门全部死路（审计 2026-11-21）。
   * 原 send 臂为 uAe.send 覆写；还原 PanelConnection.send 为原型方法，createStores 侧
   * 以实例包装等价接入（首条 init 请求发生于构造期，先于此包装——仅影响首次臂计时数毫秒）。 */
  const hostLiveness =
    (window as unknown as { IS_SIDEBAR?: boolean; IS_SESSION_LIST_ONLY?: boolean }).IS_SIDEBAR !== true &&
    (window as unknown as { IS_SESSION_LIST_ONLY?: boolean }).IS_SESSION_LIST_ONLY !== true
      ? new HostLivenessWatchdog({
          probe: () => {
            connection.getSessionListFilter().catch(() => {});
          },
          onUnresponsiveChange: (unresponsive) => {
            hostUnresponsive.value = unresponsive;
          },
        })
      : undefined;
  if (hostLiveness !== undefined) {
    window.addEventListener("message", (l: MessageEvent) => {
      const data = l.data as { type?: string } | null;
      if (data?.type === "from-extension" && !isSourceWithinWindow(l.source)) hostLiveness.messageReceived();
    });
    const origSend = connection.send.bind(connection);
    connection.send = (message: Record<string, unknown>): void => {
      origSend(message);
      hostLiveness.messageSent();
    };
  }

  /* ── boot 会话决策（原版 @310610-310785：listSessions("panel_boot") → XFt/oBn/YFt）──
   * 真机空白事故（2026-11-15）：此步缺失 → activeSession 恒 undefined → AppShell
   * 无会话分支渲染 null（AppShell.tsx :698/:777）→ 面板打开即空白。
   * 候选源：#root dataset（宿主 data-initial-*，panelController:4098 注入）+ 面板
   * 持久化 state（原版 lAe watcher setState 持久化 sessionID；还原桥未持久化 →
   * sessionToResume/unfinishedOpen 分支不可达）。
   * S=YFt @310156（无 sessionToResume/initialSession/initialPrompt）为真时，原版
   * 同步立即 createSession({isExplicit:!1}) 且 isPanelInitial=!0（@310780-310785，
   * 与请求链并行，不等待 init/get_claude_state——真机 get_claude_state 需等 CLI
   * config 加载，链内等待会白屏数秒）。空 cwd 经宿主 path.resolve 回退（launchClaude）。*/
  const bootDataset = ((document.getElementById("root") as HTMLElement | null)?.dataset ?? {}) as Record<string, string | undefined>;
  const bootInitialSession = bootDataset.initialSession;
  const bootInitialPrompt = bootDataset.initialPrompt;
  // 仅会话列表 webview（IS_SESSION_LIST_ONLY）不建会话——原版 cBn boot 唯一
  // 早退分支 @310593 只门控 window.IS_SESSION_LIST_ONLY；IS_SIDEBAR 全 bundle
  // 仅两处引用：pFn 守卫 @306156 与 watchHostLiveness @310547，均不参与 boot。
  // 侧栏（宿主注入 IS_SIDEBAR=true、IS_SESSION_LIST_ONLY=false）与主面板同路：
  // YFt @310156 为真即无条件 createSession({isExplicit:!1})（@310779-310785），
  // 且非 list-only 一律渲染 VFt（@310856）→ 侧栏启动即建会话挂载 ChatArea
  // （含 pFn 拖放提示 hook 的生效环境）。此前 isPanelMode 额外排除 IS_SIDEBAR
  // 使侧栏 boot 恒空（activeSession=null → AppShell 内容区 null）——2026-11-19
  // 独立复审偏差修正。
  const isNotListOnly =
    (window as unknown as { IS_SESSION_LIST_ONLY?: boolean }).IS_SESSION_LIST_ONLY !== true;
  /* ── 初始请求链 ──
   * 原体 boot 出站序（真 Chrome 插桩 seed 空态实测 15 条，cBn @310523-310856 +
   * Jfe ctor 效应 @200123-200134）：
   *   init → webview_focused(main.tsx) → get_claude_state(connection.requestInit 尾
   *   fire @179166) → get_current_selection → get_asset_uris(opened.then @310834-310841)
   *   → list_sessions_request + get_session_groups/collapsed/list_filter ×2（activeConnection
   *   效应 boot 双跑——原版 comms.open 于效应首跑内被门面 getConnection 重入 → 连接信号
   *   两写 → 效应再跑一轮，插桩 TAGARR 实证；listSessions 被 @200480 单飞守卫挡为 1 条）
   *   → engine_ui_state|ch → launch_claude|ch(preloadConnection @195756，最后出站)
   *   → get_applied_settings|ch（launch 后 status+connectSnapshot 帧 → rereadAppliedSettings）。 */
  // boot init state 快照：IIFE 内落值（cb2），boot 并行分支的 createSession 延续
  // （cbA，patch1 后晚于 cb2 运行）经 boot 分支 .then 消费 cwd/autoMode 回填。
  let bootInitState: Record<string, unknown> | undefined;
  void (async () => {
    await connection.opened;
    // requestInit 已把 init state 落 connection.config（原 @179153-179166）——
    // store 级镜像读取（update_state 推送镜像同一落点）
    const state = (connection.config.peek() ?? {}) as Record<string, unknown>;
    bootInitState = state;
    config.set(state);
    authStatus.set((state.authStatus as Record<string, unknown>) ?? null);
    defaultCwd.set((state.defaultCwd as string) ?? "");
    isOnboardingEnabled.set(state.isOnboardingEnabled === true);
    isOnboardingDismissed.set((state.isOnboardingDismissed as boolean) ?? true);
    forcedLoginMethod.set(normalizeForcedLoginMethod(state.forcedLoginMethod));
    if (state.currentRepo) currentRepo.set(state.currentRepo as Record<string, unknown>);
    // （boot 会话 cwd 回填/autoMode 同步已随 patch1 激活后移迁至 boot 并行分支
    //   createSession().then——原位在 cb2 内、早于 activeSession 置位，会空转）
    showTerminalBanner.set(state.showTerminalBanner === true);
    // init 首帧同步 review 上行横幅门控（与 update_state 镜像一致）
    context.showReviewUpsellBanner.set(state.showReviewUpsellBanner === true);
    storeAutoModeAvailability.set(recomputeAutoModeAvailability());

    // ── 原体 boot opened.then @310834-310841 1:1：选区 → 资产（位 4/5）──
    // 选区落 d.currentSelection + 事件广播（@310835-310837）；资产落 d.assetUris
    // （@310838-310840，宿主 cliBridgeManager.ts:5116 ASSET_URIS 六项）。此前
    // get_current_selection 零发、get_asset_uris 乱序在 get_claude_state 之前。
    void connection
      .getCurrentSelection()
      .then((reply) => {
        const selection = (reply as { selection?: unknown } | undefined)?.selection;
        context.currentSelection.set((selection ?? null) as { startColumn?: number } | null);
        // 事件广播（原 @310804 o.add(D => d.currentSelection.value = D) 的发射面——
        // selection_changed 反向推送与 boot 初选区共用同一事件）
        connection.selectionChangedEvents.emit(selection);
      })
      .catch((e) => {
        console.warn("Failed to get initial selection:", e);
      });
    void connection
      .getAssetUris()
      .then((reply) => {
        const uris = (reply as { assetUris?: Record<string, unknown> } | undefined)?.assetUris;
        if (uris !== undefined) assetUrisSignal.value = uris;
      })
      .catch(() => {});

    // ── 原体 Jfe ctor activeConnection 效应 @200123-200134（连接可用即拉列表+三查询；
    //    boot 期该效应同步双跑——原版 comms.open 于效应首跑内被门面 getConnection 重入,
    //    连接信号 close/reopen 两写 → 效应再跑一轮（插桩 TAGARR:两组 LST/LSG/LCP/LSF）。
    //    还原树无 comms.open 重入竞态,以显式两跑复刻可观察线序;listSessions 由
    //    @200480 单飞守卫挡为 1 条 wire,三查询无守卫各 ×2 —— 位 6-12）──
    void sessions.listSessions("connection");
    void sessions.listSessionGroups();
    void sessions.listCollapsedPanelSections();
    void sessions.listSessionListFilter();
    // 第二跑（同上,双跑复刻）
    void sessions.listSessionGroups();
    void sessions.listCollapsedPanelSections();
    void sessions.listSessionListFilter();

    // ── open_session / fresh_with_prompt（原版 oBn 决策分支 @310193-310210,需列表
    //    结果 → 链内：o9 = c.listSessions("panel_boot").then(() => XFt(...)).then(决策)
    //    @310645-310654——panel_boot 与 "connection" 并发调用被单飞守卫并轨,此处 await
    //    即等在飞列表读）。blank（无 sessionToResume/initialSession/initialPrompt）→
    //    oBn 落 {kind:"blank"} → 决策分支不建会话（@310769 `} else (D.kind, x());`）——
    //    首会话由 boot 并行分支（S=YFt @310779-310785,本 IIFE 之后的 createSession
    //    分支）唯一创建。此前 blank 也走 createSession → boot 双会话 → launch_claude
    //    双发（位 1+8,双 channel 双 io_message 流,真 Chrome 插桩 2026-11-21）。
    //    list-only webview 跳过（原版 @310593 早退后整段决策链不执行）。
    if (isNotListOnly) {
      try {
      await (sessions.listSessions as (m?: string) => Promise<void>)("panel_boot");
      const initialSession = bootInitialSession;
      const initialPrompt = bootInitialPrompt;
      let bootSession: { initialPrompt?: { value: string | undefined } } | undefined;
      if (initialSession !== undefined) {
        // kind:"open_session"：列表行激活（resolve_session_request 补 cwd/标题）；
        // 列表未命中回退 fresh——原版 activateSessionFromServer 失败同语义（@310712）
        const row = sessionsList.value.find(
          (r) => (r as any).sessionId?.value === initialSession,
        );
        bootSession = row
          ? ((sessions.openSession as (row: Record<string, unknown>) => Promise<unknown>)(row) as unknown as typeof bootSession)
          : await (sessions.createSession as () => Promise<typeof bootSession>)();
      } else if (initialPrompt !== undefined) {
        // kind:"fresh_with_prompt"（仅 initialPrompt 无 initialSession；原 @310760-310766）
        bootSession = await (sessions.createSession as () => Promise<typeof bootSession>)();
      }
      // kind:"blank" → 不建会话（原 @310769）
      if (initialPrompt !== undefined && bootSession) {
        (bootSession.initialPrompt as { value: string | undefined } | undefined)!.value = initialPrompt;
      }
      } catch (error) {
        console.error("Failed to create the boot session:", error);
      }
    }
  })();

  if (isNotListOnly && bootInitialSession === undefined && bootInitialPrompt === undefined) {
    void (async () => {
      try {
        const created = (await (
          sessions.createSession as (opts?: { isExplicit?: boolean }) => Promise<{ isPanelInitial?: boolean }>
        )({ isExplicit: false })) as { isPanelInitial?: boolean };
        created.isPanelInitial = true;
        // ── boot 会话激活后回填（patch1 迁移）：原 IIFE 内的 cwd 回填/autoMode
        //    同步在 cb2 内早于 activeSession 置位（createSession await opened
        //    @200352 后激活在 cbA），原位会空转。bootInitState 由 IIFE（cb2）先落、
        //    本 then（cbA 之后）消费——顺序安全。launch 载荷侧 defaultCwd 兜底链
        //    不变（store launchChannel cwd.peek()||context.defaultCwd）。──
        const state = bootInitState ?? {};
        const bootActive = created as { cwd?: { value: string }; autoModeAvailability?: { value: string } };
        if (bootActive.cwd && !bootActive.cwd.value && typeof state.defaultCwd === "string") {
          bootActive.cwd.value = state.defaultCwd;
        }
        if (bootActive.autoModeAvailability) bootActive.autoModeAvailability.value = storeAutoModeAvailability.peek();
      } catch (error) {
        console.error("Failed to create the boot session:", error);
      }
    })();
  }

  // update_state 推送镜像进 store 级 config（原版单一 state 信号语义 @180137：
  // connection.config 即 state 且整包替换；还原侧 store 级 config 是 init 状态
  // 落点、connection.config 是推送落点——不镜像则推送后 session.config 与宿主
  // 状态脱节，experimentGates 等字段缺失即渲染崩溃）
  connection.config.subscribe((pushed) => {
    if (pushed && typeof pushed === "object") {
      config.set(pushed as Record<string, unknown>);
      const auth = (pushed as Record<string, unknown>).authStatus;
      if (auth !== undefined) authStatus.set(auth as Record<string, unknown>);
      isOnboardingEnabled.set((pushed as Record<string, unknown>).isOnboardingEnabled === true);
      if ("isOnboardingDismissed" in (pushed as Record<string, unknown>)) {
        isOnboardingDismissed.set((pushed as Record<string, unknown>).isOnboardingDismissed === true);
      }
      forcedLoginMethod.set(normalizeForcedLoginMethod((pushed as Record<string, unknown>).forcedLoginMethod));
      showTerminalBanner.set((pushed as Record<string, unknown>).showTerminalBanner === true);
      // 同步 review 上行横幅门控信号（原 pushStateUpdate 携带 showReviewUpsellBanner，
      // cliBridgeManager.ts:7053）；此前镜像漏它 → DPt 挂载门恒假。
      context.showReviewUpsellBanner.set((pushed as Record<string, unknown>).showReviewUpsellBanner === true);
      storeAutoModeAvailability.set(recomputeAutoModeAvailability());
      {
        const act = sessions.activeSession.value as { autoModeAvailability?: { value: string } } | undefined;
        if (act?.autoModeAvailability) act.autoModeAvailability.value = storeAutoModeAvailability.value;
      }
    }
  });
  // update_state.request.config → claudeConfig（原版 XWt @180142：有值整包替换；
  // 无值保留旧值但清空 account 防陈旧鉴权显示——claudeConfigAnsweredFromCache 降级）
  connection.pushedClaudeConfig.subscribe((cfg) => {
    const old = claudeConfig.peek() as Record<string, unknown> | undefined;
    if (cfg !== undefined) {
      claudeConfig.set(cfg);
      return;
    }
    if (old === undefined) return;
    const account = old.account as Record<string, unknown> | undefined;
    if (account && Object.keys(account).length > 0) claudeConfig.set({ ...old, account: {} });
  });

  return { connection, sessions, context, rowContext };
}

/** React hook：显式订阅单个信号（AppShell 局部使用） */
export function useSignalValue<T>(signal: StoreSignal<T>): T {
  const [, force] = useState(0);
  useEffect(() => {
    const sub = signal.subscribe(() => force((n) => n + 1));
    return sub;
  }, [signal]);
  return signal.value;
}

/** ComposerHandle 类型 re-export（ChatArea l ref 用） */
export type { ComposerHandle };
