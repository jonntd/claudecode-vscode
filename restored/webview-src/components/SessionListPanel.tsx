/**
 * SessionListPanel —— 侧栏会话列表面板（原 qFt @309619-309937，sessionManager_djirOA
 * 外壳 + Account & usage 页脚）。
 *
 * IS_SESSION_LIST_ONLY=true 的 webview（claudeVSCodeSidebar 窄侧栏）由 main.tsx
 * 渲染本组件（原版 boot @310593 早退分支）。此前还原缺失该分支 → 窄侧栏渲染
 * 完整聊天 UI（VFt）→ 布局全烂（真机样式事故三，2026-11-15）。
 *
 * 结构（原 qFt return @309828-310050，1:1 顺序）：
 *   root_djirOA
 *     AccountUsageSection（原 GFn @309938 —— Account & usage 区块，最前）
 *       └ QFn @309977：sectionHeader（sectionToggle + sectionLink"View details"
 *         → openAccountUsage）+ 展开体（`${Ir.container} ${la.accountUsageBody}`：
 *         Account 段 Email 行（XFn @309972 于 @ 处插 <wbr>）+ Usage 段 meter）
 *     sectionHeader —— Session manager 区（可折叠）
 *       headerRow：New session 按钮 + 字面 null 第二子（原 @309872）
 *       SessionList（Tle @306839；OOQiHg 全族类已在 placeholders 转写）
 *
 * 折叠驱动（原 @309812-309821）：collapsedPanelSections 信号（SessionsStore，
 * 原 store @200033）.includes("usage"/"sessions") → tt/at；切换经
 * setPanelSectionCollapsed（原 @200590 持久化往返）。
 *
 * 门控（原 YFn @309963-309971，宽于「仅 claudeai」——此前注释错裁了 footer）：
 *   meter 命中（GFn r = w8(t) && tv.value!==null，w8 @191704 = authMethod!=="3p"）
 *   || 会话总量命中（UD.value!==null）
 *   || (authMethod 为 claudeai|claudeai-skip-login 且 subscriptionType!==null)
 *   → API-key 等非 3p 鉴权在有 meter/总量数据时同样可见，3p 且无数据 → null。
 *
 * 挂载链（原 @309641-309647）：listSessions("sidebar_mount") + listSessionGroups
 * （还原面 fetchSessionGroups）+ listCollapsedPanelSections + listSessionListFilter；
 * 鉴权身份变化（z9 @178182 → Lk @178195 观察器）→ FV（clearPanelUsageSignals，
 * @178175）清空 tv/UD，非 null 再 requestUsageUpdate（原 @200642）。
 * listSessionListFilter 已接线（store.ts:3512 批次 S 门面 + sessionListFilter
 * 信号，过滤经宿主 settings 持久化）。
 *
 * 五条 effect 链 + 全 props（审计 2026-11-21 批次②补齐，原体逐条锚点）：
 *   ① forceAdopt（原 @309630-309634）：sessionGroupsVersion>0 → listSessionGroups
 *      （还原面 fetchSessionGroups——无 groupWriteSeq 竞控，每拉必采纳，语义等价）
 *   ② p 派生状态行（原 @309649-309658）：sessionStates 中不在本地列的条目
 *      （title || state!=="idle"）→ D0.fromStateInfo @195648 最小信号行 → vq
 *      @194753 按 lastModifiedTime 倒序合并进 localSessions；remote 列剔除
 *      teleportedFromSessionId 命中项（原 y @309660-309671）
 *   ③ sessionStates 同步（原 @309660-309694）：不在 states 列的行 applyReportedState
 *      ("idle")；在列的行 applyReportedState + 持久化标题采纳（无 persisted title
 *      直写 summary，有则记账重拉 listSessions("state_sync") + 2s "state_sync_retry"）
 *   ④ liveElsewhere 终端会话 recheck（原 @309695-309711 + sAe @309504-309552）：
 *      holder==="terminal" && sameProject && 不在本地列 → 限频 check → refresh 时
 *      listSessions("live_elsewhere_sync")，recheckInMs 定时自增重查
 *   ⑤ p.length 双重试（原 @309713-309721）：有派生行 → state_sync + 2s retry
 *      （cleanup 清 timer）
 *   ⑥ unread/openSessionIds 全链（原 @309916-309919 + F @309764-309768）：
 *      openSessionIds/unreadSessionKeys/liveElsewhereSessions 信号 props 直传
 *      SessionList（行开态 StatusDot）；写面 onSetSessionUnread 因 store 门面缺
 *      setSessionUnread（原 @200565）暂传 undefined（SessionList 静默降级，挂账）
 *   ⑦ 补齐接线：activeSession=f.find(sessionId===activeSessionId)（原 @309898）、
 *      onRefresh（原 @309906）、ambientFocusAllowed（原 @309724/E）、
 *      onOpenInNewWindow=worktree pe（原 @309788-309794 + @309900）、
 *      sectionCollapseState 值面（原 @309924-309926）、sessionGroups loaded 门控
 *      （原 @309921-309923）
 * 行兼容垫片：还原树 createSessionObject（store.ts:913）缺 pendingInput 信号（原
 * D0 构造即有 @194918 一带）与 applyReportedState 方法（原 @195714）——消费侧幂等
 * 补齐（ensurePendingInputSignal/applyReportedStateRow），原生补齐归挂账。
 *
 * 排除（原版用户不可达，验收不含）：JFn worktree 输入流 @310043-310082 + $Ft
 * 校验 @309542——qFt 作用域内 O(!0) 零命中（X 仅 @309803/@309883 置 false），
 * headerRow 第二子为字面 null，JFn 全文件唯一渲染点 @309876 由恒 false 的 X 门控。
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement } from "react";
import { SessionList, sessionListStyles } from "./placeholders";
import { $y } from "./ChatComposer"; // $y 唯一真身（placeholders 已降为纯 barrel，不再定义实现）
import { TTe, w8, AccountRow, UsageBar, SessionUsageView } from "./recovered/tMt";
import type { AccountUsageAuthStatus, UsageSessionData } from "./recovered/tMt";
import { zb } from "./recovered/fPt";
import { costPanel, sessionManager } from "../styles";
import {
  useSignals,
  panelUsage,
  sessionTotals,
  clearPanelUsageSignals,
  authUsageIdentity,
  AuthUsageIdentityObserver,
  StoreSignal,
} from "../store";
import type { PanelUsageWindows } from "../store";
import type {
  SessionListItem,
  SessionListFilter,
  LiveElsewhereSession,
  SignalLike,
  SessionGroup,
  SectionCollapseState,
} from "./recovered/SessionList";
import type { SessionsStore, HostContext } from "./AppShell";

/* ── 会话状态推送条目（session_states_update.request.sessions 元素，原消费面
 *    @309660-309694 读 sessionId/state/title）── */
interface SessionStateInfo {
  sessionId: string;
  state: string;
  title?: string;
  [k: string]: unknown;
}

/** 信号形最小面（recovered/SessionList.tsx:131 同形） */
type AnyRow = Record<string, any>;

/* ════════════════════════════════════════════════════════════════════
 * 面板用量条（原 jFt/$Fn/jFn @309554-309595 —— tv 信号驱动的 meter 条）
 * ════════════════════════════════════════════════════════════════════ */

/** $y 入参时间显示配置（与 tMt.tsx:229 TimeDisplayLike 同形；宿主
 *  messageTimeDisplay 按 unknown 透传） */
type TimeDisplayLike =
  | { kind: "preset"; preset: "auto" | "12-hour" | "24-hour" | "24-hour-utc"; timeZone?: string }
  | { kind: "pattern"; pattern: string; timeZone?: string };

/** _q @199747 —— 限额类型 → 文案（jFn 仅读 seven_day_overage_included；
 *  与 ChatComposer.tsx:3142 同一字面转写） */
const _q: Record<string, string> = {
  five_hour: "5-hour limit",
  seven_day: "weekly limit",
  seven_day_opus: "weekly Opus limit",
  seven_day_sonnet: "weekly Sonnet limit",
  seven_day_overage_included: "Fable limit",
  overage: "usage credit limit",
};

/** jFt @309554-309560 —— meter 条真身：读 tv（panelUsage），无数据 → null */
function PanelUsageMeter({ resetTimeDisplay }: { resetTimeDisplay: unknown }): ReactElement | null {
  useSignals(); // 原 Dt() @309555
  const windows = panelUsage.value; // 原 t = tv.value
  if (!windows) return null;
  return <PanelUsageMeterLive windows={windows} resetTimeDisplay={resetTimeDisplay} />;
}

/** $Fn @309561-309564 —— zb()（每秒强制重渲）在先、jFn 在后（原逗号序列语义
 *  (zb(), m(jFn, {windows, nowMs: Date.now(), ...}))——Date.now() 每秒刷新驱动
 *  resetsAt 过期置零） */
function PanelUsageMeterLive({ windows, resetTimeDisplay }: { windows: PanelUsageWindows; resetTimeDisplay: unknown }): ReactElement | null {
  zb(); // 原 @309562
  return <PanelUsageBars windows={windows} nowMs={Date.now()} resetTimeDisplay={resetTimeDisplay} />;
}

/** jFn @309565-309595 —— 三行窗口（Session 5hr / Weekly 7day / _q.seven_day_
 *  overage_included??"limit"）：resetsAt 已过（*1000≤nowMs）→ percent 0 且无
 *  resetText；无 resetsAt → 无 resetText；全空 → null */
function PanelUsageBars({ windows, nowMs, resetTimeDisplay }: { windows: PanelUsageWindows; nowMs: number; resetTimeDisplay: unknown }): ReactElement | null {
  if (!windows) return null;
  const rows = [
    { label: "Session (5hr)", window: windows.five_hour },
    { label: "Weekly (7 day)", window: windows.seven_day },
    { label: _q.seven_day_overage_included ?? "limit", window: windows.seven_day_overage_included },
  ].flatMap(({ label, window: windowRow }) => {
    if (!windowRow) return [];
    const showDay = windowRow !== windows.five_hour; // 原 s = r !== e.five_hour
    const expired = windowRow.resetsAt !== undefined && windowRow.resetsAt * 1000 <= nowMs; // 原 a
    return [
      {
        label,
        percent: expired ? 0 : Math.round(windowRow.utilization * 1e4) / 100,
        resetText:
          expired || windowRow.resetsAt === undefined
            ? undefined
            : $y(windowRow.resetsAt, resetTimeDisplay as TimeDisplayLike | undefined, showDay),
      },
    ];
  });
  if (rows.length === 0) return null;
  return (
    <div className={costPanel.usageBars}>
      {rows.map((row) => (
        <UsageBar key={row.label} label={row.label} utilization={row.percent} resetText={row.resetText} />
      ))}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 侧栏面板本体（原 qFt @309619-309937）
 * ════════════════════════════════════════════════════════════════════ */

/** 原 sAe @309504-309552 逐字转写 —— 终端 live-elsewhere 会话重查限频控制器：
 *  每会话 10s 冷却、同 key 连续最多 2 次 / 总计最多 8 次，全局 10s 冷却。
 *  check 返回 {refresh, recheckInMs}（refresh=本次应重拉列表，recheckInMs=
 *  下次应重查的延时，无待重查项 → undefined）。 */
class LiveElsewhereRecheck {
  private attempts = new Map<string, { key: string; count: number; total: number; lastAt: number }>();
  private lastGlobalAt = -Infinity;

  check(
    entries: Array<{ sessionId: string; holder?: string; activity?: string }>,
    now: number,
  ): { refresh: boolean; recheckInMs: number | undefined } {
    const ids = new Set(entries.map((s) => s.sessionId)); // 原 n
    for (const id of [...this.attempts.keys()]) if (!ids.has(id)) this.attempts.delete(id);
    const globalWait = this.lastGlobalAt + 1e4 - now; // 原 i
    let refresh = false; // 原 o
    let recheckInMs: number | undefined; // 原 r
    for (const s of entries) {
      const key = `${s.holder}:${s.activity}`; // 原 a
      let att = this.attempts.get(s.sessionId); // 原 l
      if (att === undefined) {
        att = { key, count: 0, total: 0, lastAt: -Infinity };
        this.attempts.set(s.sessionId, att);
      } else if (att.key !== key) {
        att.key = key;
        att.count = 0;
      }
      if (att.count >= 2 || att.total >= 8) continue;
      const localWait = att.lastAt + 1e4 - now; // 原 c
      const wait = Math.max(globalWait, localWait); // 原 d
      if (wait <= 0) {
        att.count++;
        att.total++;
        att.lastAt = now;
        refresh = true;
        if (att.count < 2 && att.total < 8)
          recheckInMs = Math.min(recheckInMs ?? Infinity, 1e4);
      } else {
        recheckInMs = Math.min(recheckInMs ?? Infinity, wait);
      }
    }
    if (refresh) this.lastGlobalAt = now;
    return { refresh, recheckInMs };
  }
}

/** 行 pendingInput 幂等补齐。还原树 createSessionObject（store.ts:913）缺
 *  pendingInput 信号（原 D0 构造即有 @194918 一带）；SessionList openStateOf
 *  （recovered/SessionList.tsx:2486-2487）在 openSessionIds/unreadSessionKeys/
 *  liveElsewhereSessions 任一提供时读 session.pendingInput.value —— 不补齐则
 *  整列表 "Cannot read properties of undefined (reading 'value')" 崩。store.ts
 *  侧原生补齐归挂账（needsFollowup），此处消费侧垫片幂等无副作用。 */
function ensurePendingInputSignal(row: AnyRow): StoreSignal<boolean> {
  let sig = row.pendingInput as StoreSignal<boolean> | undefined;
  if (sig === undefined) {
    sig = new StoreSignal<boolean>(false);
    row.pendingInput = sig;
  }
  return sig;
}

/** 原 D0.applyReportedState @195714-195719 逐字语义 —— 还原行缺该方法
 *  （同 pendingInput，挂账），此处以同语义信号写面实现：
 *  e==="running" 或当前 busy&&!pendingInput → advanceActivityTime(t)；
 *  busy = e!=="idle"；pendingInput = e==="waiting_input"。 */
function applyReportedStateRow(row: AnyRow, state: string, at: number): void {
  const busy = row.busy as StoreSignal<boolean>;
  const pendingInput = ensurePendingInputSignal(row);
  const wasBusyRunning = busy.value && !pendingInput.value; // 原 n @195715
  if (state === "running" || wasBusyRunning)
    (row.advanceActivityTime as (t: number) => void)(at);
  busy.value = state !== "idle";
  pendingInput.value = state === "waiting_input";
}

/** 原 D0.fromStateInfo @195648-195659 逐字写面 —— 纯状态派生行（宿主
 *  session_states_update 有状态、本地 list_sessions 未列的会话）：
 *  sessionId/transcriptOnDisk/summary/lastModifiedTime=Date.now()/
 *  busy=state!=="idle"/pendingInput=state==="waiting_input"/isExplicit=true。
 *  原 new D0(KFn, t) 是全信号对象；还原树 createSessionObject 不导出，这里
 *  按 SessionList 消费面（recovered/SessionList.tsx SessionListItem 全字段 +
 *  rowInfoOf 读取）给最小信号行，展示域与原等价。 */
function sessionRowFromStateInfo(
  sessionId: string,
  state: string,
  title: string | undefined,
): SessionListItem {
  return {
    sessionId: new StoreSignal<string | undefined>(sessionId),
    summary: new StoreSignal<string | undefined>(title),
    messages: new StoreSignal<unknown[]>([]),
    busy: new StoreSignal<boolean>(state !== "idle"),
    pendingInput: new StoreSignal<boolean>(state === "waiting_input"),
    isRemote: new StoreSignal<boolean>(false),
    remoteStatus: new StoreSignal<string | undefined>(undefined),
    gitBranch: new StoreSignal<string | undefined>(undefined),
    teleportedFromSessionId: new StoreSignal<string | undefined>(undefined),
    teleportedMessageCount: new StoreSignal<number | undefined>(undefined),
    archived: new StoreSignal<boolean>(false),
    worktree: new StoreSignal<{ path: string; name: string } | undefined>(undefined),
    lastModifiedTime: new StoreSignal<number>(Date.now()),
    transcriptOnDisk: true, // 原 @195652
    isExplicit: new StoreSignal<boolean>(true), // 原 @195657
    cwd: new StoreSignal<string>(""),
  };
}

/** 原 vq @194753-194756 逐字 —— lastModifiedTime 倒序（新→旧） */
function vqSortedByLastModified(rows: AnyRow[]): AnyRow[] {
  return [...rows].sort(
    (t, n) => n.lastModifiedTime.value - t.lastModifiedTime.value,
  );
}

/** qFt 8 props 签名（原 @309619-309629；boot @310596-310610 全传）。信号 props
 *  由 main.tsx 侧栏分支以 StoreSignal 镜像提供（原 Iue 派生信号面 @178909-178919
 *  的还原对应物；元素形状照 connection 侧 session_states_update 推送载荷）。
 *  六个信号 props 在原版为必传（boot 全传）；还原 TS 面声明为可选是兼容既有
 *  双 props 挂载（panelUsage.test.tsx）——组件内读取全部带缺省守卫，生产 boot
 *  与钉死测试恒传全 8 props，可观察行为与原 1:1。 */
export interface SessionListPanelProps {
  sessions: SessionsStore;
  context: HostContext;
  sessionStates?: SignalLike<Record<string, unknown>[]>; // 原 n @309622
  activeSessionId?: SignalLike<string | undefined>; // 原 i @309623
  openSessionIds?: SignalLike<string[] | undefined>; // 原 o @309624
  unreadSessionKeys?: SignalLike<string[] | undefined>; // 原 r @309625
  liveElsewhereSessions?: SignalLike<Record<string, unknown>[] | undefined>; // 原 s @309626
  sessionGroupsVersion?: SignalLike<number>; // 原 a @309627
}

export function SessionListPanel({
  sessions,
  context,
  sessionStates: sessionStatesSignal,
  activeSessionId: activeSessionIdSignal,
  openSessionIds: openSessionIdsSignal,
  unreadSessionKeys: unreadSessionKeysSignal,
  liveElsewhereSessions: liveElsewhereSignal,
  sessionGroupsVersion: sessionGroupsVersionSignal,
}: SessionListPanelProps) {
  useSignals(); // Dt()——订阅渲染期读到的信号（原 qFt @309628）

  // ── ① forceAdopt（原 @309629-309634：l = a.value; Z(() => { if (l > 0)
  //    e.listSessionGroups({ forceAdopt: !0 }); }, [l, e])）。session_groups_changed
  //    推送版本化归 main.tsx 侧栏分支（原 case @180241-180242 对应物）。
  //    还原面 fetchSessionGroups 无 groupWriteSeq 竞控 = 每拉必采纳，语义等价
  //    forceAdopt；实参仅示意意图。 ──
  const sessionGroupsVersion = sessionGroupsVersionSignal?.value ?? 0; // 原 l @309629
  useEffect(() => {
    if (sessionGroupsVersion > 0)
      void (sessions.fetchSessionGroups as (opts?: unknown) => Promise<void>)({ forceAdopt: true });
  }, [sessionGroupsVersion, sessions]);

  // ── 鉴权身份变化 → FV() + requestUsageUpdate（原 @309635-309640）──
  // c = z9(t.authStatus.value)；d = useRef(new Lk())；effect：observe(c) 变化时
  // 先 FV() 再 (c !== null) → requestUsageUpdate()（原逗号序列语义保留）
  const usageIdentity = authUsageIdentity(context.authStatus.value); // 原 c @309633
  const identityObserver = useRef(new AuthUsageIdentityObserver()); // 原 d = G(new Lk())
  useEffect(() => {
    if (identityObserver.current.observe(usageIdentity)) {
      clearPanelUsageSignals();
      if (usageIdentity !== null) void sessions.requestUsageUpdate();
    }
  }, [usageIdentity, sessions]);

  // ── 挂载请求链（原 qFt @309641-309647：listSessions("sidebar_mount") +
  //    listSessionGroups + listCollapsedPanelSections + listSessionListFilter；
  //    还原面 listSessionGroups 名为 fetchSessionGroups）──
  useEffect(() => {
    void (sessions.listSessions as (entryPoint?: string) => Promise<void>)("sidebar_mount");
    void (sessions.fetchSessionGroups as () => Promise<void>)();
    void sessions.listCollapsedPanelSections();
    // 原体 @309646 e.listSessionListFilter() —— 回读宿主持久化的会话列表
    // 过滤条件写入 store.sessionListFilter 信号（store.ts:3512 批次 S 门面）。
    // 此前缺位 → 过滤条件仅存 SessionList 本地 state，重载后回落默认
    // （审计 2026-11-21 批次 W）。
    void (sessions.listSessionListFilter as () => Promise<void>)();
  }, [sessions]);

  // ── ② p 派生状态行 + f/y 合并（原 @309647-309671）──
  const localRows = sessions.sessions.value as AnyRow[]; // 原 u = e.sessions.value @309647
  const stateInfos = (sessionStatesSignal?.value ?? []) as SessionStateInfo[]; // 原 h = n.value @309648
  const remoteRowsRaw = sessions.remoteSessions.value as AnyRow[]; // 原 g @309659
  // 行 pendingInput 垫片（见 ensurePendingInputSignal 注释）：幂等补齐先于
  // SessionList 渲染（同 commit 内父先渲染），本地+远程两列都过 rowInfoOf
  for (const row of localRows) ensurePendingInputSignal(row);
  for (const row of remoteRowsRaw) ensurePendingInputSignal(row);
  const derivedRows = useMemo(() => {
    // 原 p @309649-309658：states 中不在本地列 && (title || state!=="idle")
    // → D0.fromStateInfo(KFn, t)。还原面 createSessionObject 不导出 → 最小信号行
    // sessionRowFromStateInfo（展示域等价，见函数注释）
    const listedIds = new Set(localRows.map((row) => row.sessionId.value)); // 原 wt
    return stateInfos
      .filter((info) => !listedIds.has(info.sessionId))
      .filter((info) => info.title || info.state !== "idle")
      .map((info) => sessionRowFromStateInfo(info.sessionId, info.state, info.title));
  }, [localRows, stateInfos]);
  const mergedLocalRows = vqSortedByLastModified([...localRows, ...derivedRows]); // 原 f @309658
  const remoteRows = useMemo(() => {
    // 原 y @309660-309671：远程列剔除 teleportedFromSessionId 命中的行（teleport
    // 落地后本地已列，远程重复项不再显示；列空集时原样返回）
    const teleportedIds = new Set(
      localRows.map((row) => row.teleportedFromSessionId.value).filter((id) => !!id),
    );
    if (teleportedIds.size === 0) return remoteRowsRaw;
    return remoteRowsRaw.filter((row) => {
      const id = row.sessionId.value;
      return !id || !teleportedIds.has(id);
    });
  }, [remoteRowsRaw, localRows]);

  // ── ③ sessionStates 同步 + 持久化标题采纳 + 双重试（原 @309660-309694）──
  const adoptedTitleSeen = useRef(new Map<string, string>()); // 原 b = G(new Map())
  useEffect(() => {
    let changed = false; // 原 wt
    const now = Date.now(); // 原 Ot
    const reportedIds = new Set(stateInfos.map((info) => info.sessionId)); // 原 Cn
    for (const row of localRows) {
      const id = row.sessionId.value;
      // 不在 states 列的行 → idle（原 @309676-309678）
      if (id && !reportedIds.has(id)) applyReportedStateRow(row, "idle", now);
    }
    for (const info of stateInfos) {
      const row = localRows.find((r) => r.sessionId.value === info.sessionId);
      if (!row) continue;
      applyReportedStateRow(row, info.state, now); // 原 @309683
      // 持久化标题采纳（原 @309684-309690）：无 persisted title → 直写 summary；
      // 有 → 仅记账，记账变化（宿主改了自定义标题）→ state_sync 双重试重拉
      if (!info.title || info.title === row.summary.value) continue;
      if (!row.hasPersistedTitle.value) row.summary.value = info.title;
      else if (adoptedTitleSeen.current.get(info.sessionId) !== info.title) {
        adoptedTitleSeen.current.set(info.sessionId, info.title);
        changed = true;
      }
    }
    if (changed) {
      void (sessions.listSessions as (m?: string) => Promise<void>)("state_sync");
      // 原体 @309693 裸 setTimeout（无 cleanup，卸载后照发——组件与面板同生命周期）
      setTimeout(
        (store: SessionsStore) =>
          void (store.listSessions as (m?: string) => Promise<void>)("state_sync_retry"),
        2000,
        sessions,
      );
    }
  }, [stateInfos, localRows, sessions]);

  // ── ④ liveElsewhere 终端会话 recheck（原 @309695-309711 + sAe @309504）──
  const liveElsewhere = liveElsewhereSignal?.value; // 原 _ = s.value @309695
  const localSessionsLoaded = sessions.localSessionsLoaded.value; // 原 x @309696
  const recheckRef = useRef<LiveElsewhereRecheck | null>(null); // 原 w = G(null)
  const [recheckTick, setRecheckTick] = useState(0); // 原 [C, S] = B(0)
  useEffect(() => {
    if (!localSessionsLoaded || !liveElsewhere || liveElsewhere.length === 0) return;
    const listedIds = new Set(
      localRows.map((row) => row.sessionId.value).filter((id) => !!id),
    ); // 原 wt @309702
    const terminalEntries = liveElsewhere.filter(
      (entry) =>
        (entry as AnyRow).holder === "terminal" &&
        Boolean((entry as AnyRow).sameProject) &&
        !listedIds.has((entry as AnyRow).sessionId),
    ) as Array<{ sessionId: string; holder?: string; activity?: string }>; // 原 Ot @309703-309705
    recheckRef.current ??= new LiveElsewhereRecheck();
    const { refresh, recheckInMs } = recheckRef.current.check(terminalEntries, Date.now());
    if (refresh) void (sessions.listSessions as (m?: string) => Promise<void>)("live_elsewhere_sync");
    if (recheckInMs === undefined) return;
    const timer = setTimeout(() => setRecheckTick((tick) => tick + 1), recheckInMs);
    return () => clearTimeout(timer);
  }, [liveElsewhere, localSessionsLoaded, localRows, sessions, recheckTick]);

  // ── ⑤ p.length 双重试（原 @309713-309721）：有派生状态行 → state_sync +
  //    2s retry；本 effect 有 cleanup 清 timer（与 ③ 的裸 setTimeout 不同）──
  useEffect(() => {
    if (derivedRows.length > 0) {
      void (sessions.listSessions as (m?: string) => Promise<void>)("state_sync");
      const timer = setTimeout(
        (store: SessionsStore) =>
          void (store.listSessions as (m?: string) => Promise<void>)("state_sync_retry"),
        2000,
        sessions,
      );
      return () => clearTimeout(timer);
    }
  }, [derivedRows.length, sessions]);

  // ── ⑥⑦ 派生回调（原 E/I/L/R/D/V/q/F/z/oe/te/pe @309724-309796）──
  const activeId = activeSessionIdSignal?.value; // 原 i.value（@309898 activeSession 派生读）
  const ambientFocusAllowed = useCallback(() => context.ambientFocusAllowed(), [context]); // 原 E @309724-309726
  const openInNewWindow = useCallback(
    (session: AnyRow) => {
      // 原 pe @309788-309794：worktree.path → t.openFolderInNewWindow(Ot)
      const path = (session.worktree as { value?: { path?: string } } | undefined)?.value?.path;
      if (path) context.openFolderInNewWindow(path);
    },
    [context],
  );

  // ── 折叠分区（原 De/tt/at/je @309812-309817）──
  const collapsedSections = sessions.collapsedPanelSections.value; // 原 De
  const usageCollapsed = collapsedSections.includes("usage"); // 原 tt
  const sessionsCollapsed = collapsedSections.includes("sessions"); // 原 at
  const setSectionCollapsed = useCallback(
    (section: string, collapsed: boolean) => {
      void sessions.setPanelSectionCollapsed(section, collapsed);
    },
    [sessions],
  ); // 原 je @309814-309817（ut→useCallback，与 AppShell 同法）
  const openUsageDetails = useCallback(() => {
    void sessions.openAccountUsage();
  }, [sessions]); // 原 mt @309819-309821

  const sm = sessionManager;

  return (
    <div className={sm.root}>
      {/* 原 @309828-309835 —— Account & usage 区块最前 */}
      <AccountUsageSection
        collapsed={usageCollapsed}
        authStatus={context.authStatus.value}
        resetTimeDisplay={context.messageTimeDisplay}
        onToggle={() => setSectionCollapsed("usage", !usageCollapsed)}
        onViewUsage={openUsageDetails}
      />
      <div className={sm.sectionHeader}>
        <button
          className={sm.sectionToggle}
          onClick={() => setSectionCollapsed("sessions", !sessionsCollapsed)}
          aria-expanded={!sessionsCollapsed}
          title={sessionsCollapsed ? "Expand session manager" : "Collapse session manager"}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            data-slot="icon"
            className={`${sm.sectionChevron} ${sessionsCollapsed ? "" : sm.sectionChevronExpanded}`}
          >
            <path
              fillRule="evenodd"
              d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
              clipRule="evenodd"
            />
          </svg>
          <span className={sm.sectionLabel}>Session manager</span>
        </button>
      </div>
      {/* 原 @309866-309869：折叠态为 `${la.sessionsBody} ${la.sessionsBodyCollapsed}` 双类名组合 */}
      <div className={sessionsCollapsed ? `${sm.sessionsBody} ${sm.sessionsBodyCollapsed}` : sm.sessionsBody}>
        <div className={sm.headerRow}>
          <button
            className={sm.newSessionButton}
            onClick={() => {
              // 原版 @309862：t.openInEditor() 零参——编辑器区开新聊天面板
              // （非 startNewConversationTab：后者受 config.openNewInTab 门控且
              // 还原面恒 () => false 空操作）。此前点击无反应（同 openInEditor
              // 缺失根因族）。
              context.openInEditor?.();
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              data-slot="icon"
              className={sm.newSessionIcon}
            >
              <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
            </svg>
            New session
          </button>
          {null}
        </div>
        <SessionList
          localSessions={mergedLocalRows as SessionListItem[]}
          localSessionsLoaded={sessions.localSessionsLoaded.value}
          remoteSessions={remoteRows as SessionListItem[]}
          remoteConnected={sessions.remoteConnected.value}
          remoteReconnecting={sessions.remoteReconnecting.value}
          remoteSessionsLoaded={sessions.remoteSessionsLoaded.value}
          onReconnectRemote={() => {
            void (sessions.listRemoteSessions as (o?: unknown) => Promise<void>)();
          }}
          // 原 @309898：activeSession = f.find(sessionId === i.value) ?? null ——
          // 从合并列（含派生状态行）按 activeSessionId prop 定位，非 store.activeSession
          // （后者是会话对象，不在列时原版同样落 null）
          activeSession={
            (mergedLocalRows.find((row) => row.sessionId.value === activeId) as
              | SessionListItem
              | undefined) ?? null
          }
          onSessionClick={(session: any, openState?: string) => {
            // 原版 qFt I @309725-309730：context.openInEditor(Mh(id, isRemote),
            // void 0, {openState: Ot ?? "none", isRemote})。Mh @185776：空 id→
            // undefined（宿主按新会话开编辑器）、远程加 "remote:" 前缀（Fk
            // @185771）；openState 由 SessionList 行内 Je 状态机派生第二参回传。
            // 此前 context.openInEditor 缺失 → 可选链静默空转 → 行点击零出站
            // 消息、零反应（真机 2026-11-19 磁盘日志实锤）。
            const row = session as { sessionId?: { value?: string }; isRemote?: { value?: boolean } };
            const id = row.sessionId?.value;
            const isRemote = row.isRemote?.value === true;
            context.openInEditor?.(
              !id ? undefined : isRemote ? `remote:${id}` : id,
              void 0,
              { openState: openState ?? "none", isRemote },
            );
          }}
          onRenameSession={(sessionId: string, title: string) => {
            void (sessions.renameSession as (id: string, t: string) => Promise<void>)(sessionId, title);
          }}
          onArchiveSession={(session: SessionListItem) => {
            // 真 SessionList(Tle)回传会话对象(原版即如此);会话 id 在 session.sessionId.value
            // 防御 `?.`(与 onSessionClick 同式):行对象无 sessionId 信号时读 .value 即
            // "Cannot read properties of undefined (reading 'value')" 渲染崩(真机 2026-11-19)
            void (sessions.archiveSession as (id: string) => Promise<void>)(
              session.sessionId?.value ?? "",
            );
          }}
          onUnarchiveSession={(session: SessionListItem) => {
            void (sessions.unarchiveSession as (id: string) => Promise<void>)(
              session.sessionId?.value ?? "",
            );
          }}
          // 原 V @309750-309756 → e.unarchiveSessions（store 门面 @200726-200757 实装
          // —— 乐观 archived=false + 失败回滚 + 组剪枝 + 尾拉；SessionList 多选反归档
          // 菜单恢复原版可见。2026-11-21 挂账收口）
          onUnarchiveSessions={(rows: SessionListItem[]) => {
            void (sessions.unarchiveSessions as (rows: unknown[]) => Promise<void>)(rows as unknown[]);
          }}
          // 原 @309900：t.host !== "jetbrains" && f.some(worktree) 才传 pe
          // （@309788-309794 worktree.path → t.openFolderInNewWindow）；JFn worktree
          // 输入流（X 门控恒 false）保持排除，本 prop 与其无关
          onOpenInNewWindow={
            context.host !== "jetbrains" && mergedLocalRows.some((row) => row.worktree.value)
              ? openInNewWindow
              : undefined
          }
          currentCwd={context.defaultCwd.value}
          authMethod={context.authStatus.value?.authMethod}
          // 原 @309905：e.noteRemoteTabShown（store 门面 @201013-201019 实装——落
          // remoteTabShown 标记 + true 时后台 list_remote_sessions，挂账收口）
          onRemoteTabShown={(shown: boolean) => {
            (sessions.noteRemoteTabShown as (shown: boolean) => void)(shown);
          }}
          // 原 @309906-309909：listSessions("refresh_button") + listSessionGroups
          onRefresh={() => {
            void (sessions.listSessions as (m?: string) => Promise<void>)("refresh_button");
            void (sessions.fetchSessionGroups as () => Promise<void>)();
          }}
          autoFocusSearch={true}
          ambientFocusAllowed={ambientFocusAllowed}
          isSessionListOnly={true}
          onOpenURL={context.openURL}
          // ── ⑥ unread/openSessionIds 全链（原 @309916-309919）——行开态
          // StatusDot/远端占位渲染面；写面 onSetSessionUnread 见下 ──
          openSessionIds={openSessionIdsSignal?.value}
          unreadSessionKeys={unreadSessionKeysSignal?.value}
          liveElsewhereSessions={liveElsewhere as LiveElsewhereSession[] | undefined}
          // 原 F @309764-309768：keys 逐个 → e.setSessionUnread(key, unread)
          // （store 门面 @200565-200570 实装,挂账收口——"Mark as unread/read" 菜单恢复）
          onSetSessionUnread={(keys: string[], unread: boolean) => {
            for (const key of keys) void (sessions.setSessionUnread as (key: string, unread: boolean) => Promise<void>)(key, unread);
          }}
          // 原版 te @309782-309786：组内新会话 → t.openInEditor(void 0, wt)
          // （仅 newSessionGroupId，宿主 channel.ts:1471 pin-to-panel）
          onNewSessionInGroup={(groupId: string) => {
            context.openInEditor?.(void 0, groupId);
          }}
          // 原 @309921-309923：sessionGroups 仅在 loaded 后传（未拉到 → void 0，
          // SessionList 不把 undefined 持久化误当已加载）
          sessionGroups={
            sessions.sessionGroupsLoaded.value
              ? (sessions.sessionGroups.value as SessionGroup[])
              : undefined
          }
          onUpdateSessionGroups={(groups: any) => {
            void (sessions.updateSessionGroups as (g: any) => Promise<void>)(groups);
          }}
          // 原 @309924-309926：sectionCollapseState 值面同 loaded 门控；写面 z
          // @309770-309772 → e.updateSessionSectionCollapseState（store 门面
          // @200649-200676 实装——布尔归一+写序号竞控+失败尾拉,挂账收口）
          sectionCollapseState={
            sessions.sessionGroupsLoaded.value
              ? (sessions.sessionSectionCollapseState.value as unknown as SectionCollapseState)
              : undefined
          }
          onUpdateSectionCollapseState={(patch: Partial<SectionCollapseState>) => {
            void (sessions.updateSessionSectionCollapseState as (patch: unknown) => Promise<void>)(patch);
          }}
          // 原体 @6008900 listFilter:e.sessionListFilter.value、onUpdateListFilter:oe，
          // oe @6006100 = ut((wt)=>{e.updateSessionListFilter(wt)},[e])——过滤条件存
          // store 信号并经宿主 settings 持久化（store.ts:3392/3525 批次 S 门面）。
          // 此前未传 → SessionList 走本地 useState 回退，重载丢过滤（审计 2026-11-21
          // 批次 W）。
          listFilter={sessions.sessionListFilter.value}
          onUpdateListFilter={(filter: SessionListFilter) => {
            void (sessions.updateSessionListFilter as (f: SessionListFilter) => Promise<void>)(filter);
          }}
        />
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * Account & usage 区块（原 GFn/ZFn/YFn/XFn/QFn @309938-310042）
 * ════════════════════════════════════════════════════════════════════ */

/** GFn @309938-309956 —— 区块外壳：meter 命中 = w8(t) && tv.value!==null
 *  （&& 短路次序保留：w8 假时不读 tv → 不订阅）；门控不过 → null */
export function AccountUsageSection({
  collapsed,
  authStatus,
  resetTimeDisplay,
  onToggle,
  onViewUsage,
}: {
  collapsed: boolean;
  authStatus: AccountUsageAuthStatus | null | undefined;
  resetTimeDisplay: unknown;
  onToggle: () => void;
  onViewUsage: () => void;
}): ReactElement | null {
  useSignals(); // 原 Dt() @309939
  const metered = w8(authStatus) && panelUsage.value !== null; // 原 r @309940
  const totals = sessionTotals.value; // 原 s @309941（UD.value）
  if (!shouldShowAccountUsage(authStatus, metered, totals !== null)) return null;
  return (
    <AccountUsageSectionBody
      collapsed={collapsed}
      email={authStatus?.email ?? null}
      meter={resolveAccountMeter(metered, totals, resetTimeDisplay)}
      onToggle={onToggle}
      onViewUsage={onViewUsage}
    />
  );
}

/** ZFn @309957-309962 —— meter 二选一：面板用量条（tv）优先；无 tv 而有会话
 *  总量（UD）→ RTe compact + la.accountRows；都没有 → null */
function resolveAccountMeter(
  metered: boolean,
  totals: UsageSessionData | null,
  resetTimeDisplay: unknown,
): ReactElement | null {
  if (metered) return <PanelUsageMeter resetTimeDisplay={resetTimeDisplay} />;
  if (totals !== null) return <SessionUsageView session={totals} compact={true} rowsClassName={sessionManager.accountRows} />;
  return null;
}

/** YFn @309963-309971 —— 显示门控：meter 命中 || 总量命中 ||
 *  (authMethod ∈ {claudeai, claudeai-skip-login} 且 subscriptionType !== null)。
 *  比「仅 claudeai」宽：meter/UD 命中时 API-key 会话同样可见（w8 仅挡 3p） */
export function shouldShowAccountUsage(
  e: AccountUsageAuthStatus | null | undefined,
  t: boolean,
  n = false,
): boolean {
  return (
    t ||
    n ||
    ((e?.authMethod === "claudeai" || e?.authMethod === "claudeai-skip-login") && e.subscriptionType !== null)
  );
}

/** XFn @309972-309976 —— email 在 @ 处插 <wbr>（窄侧栏防溢出；无 @ 原样返回） */
export function emailWithWordBreak(e: string): string | ReactElement {
  const t = e.indexOf("@");
  if (t < 0) return e;
  return <Fragment>{[e.slice(0, t + 1), <wbr />, e.slice(t + 1)]}</Fragment>;
}

/** QFn @309977-310042 —— 区块本体：header（sectionToggle + sectionLink
 *  "View details"，title=TTe @290335）+ 折叠/无内容时不渲染展开体；
 *  展开体 = `${Ir.container} ${la.accountUsageBody}`，内含 Account 段
 *  （my Email 行）与 Usage 段（meter） */
export function AccountUsageSectionBody({
  collapsed,
  email,
  meter,
  onToggle,
  onViewUsage,
}: {
  collapsed: boolean;
  email: string | null;
  meter: ReactElement | null;
  onToggle: () => void;
  onViewUsage: () => void;
}): ReactElement {
  const hasEmail = email !== null && email !== ""; // 原 r @309988
  const hasMeter = meter !== null; // 原 s @309989
  return (
    <Fragment>
      <div className={sessionManager.sectionHeader}>
        <button
          className={sessionManager.sectionToggle}
          onClick={onToggle}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand account & usage" : "Collapse account & usage"}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            data-slot="icon"
            className={`${sessionManager.sectionChevron} ${collapsed ? "" : sessionManager.sectionChevronExpanded}`}
          >
            <path
              fillRule="evenodd"
              d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
              clipRule="evenodd"
            />
          </svg>
          <span className={sessionManager.sectionLabel}>Account &amp; usage</span>
        </button>
        <button className={sessionManager.sectionLink} onClick={onViewUsage} title={TTe}>
          View details
        </button>
      </div>
      {!collapsed &&
        (hasEmail || hasMeter) && (
          <div className={`${costPanel.container} ${sessionManager.accountUsageBody}`}>
            {hasEmail && (
              <div className={costPanel.section}>
                <h4 className={costPanel.sectionTitle}>Account</h4>
                <div className={`${costPanel.accountInfo} ${sessionManager.accountRows}`}>
                  <AccountRow label="Email" value={emailWithWordBreak(email)} />
                </div>
              </div>
            )}
            {hasMeter && (
              <div className={costPanel.section}>
                <h4 className={costPanel.sectionTitle}>Usage</h4>
                {meter}
              </div>
            )}
          </div>
        )}
    </Fragment>
  );
}
