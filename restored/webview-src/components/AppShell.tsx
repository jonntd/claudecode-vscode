/**
 * components/AppShell.tsx —— 还原自 minified 组件 VFt（主 App 外壳）。
 *
 * 原始符号：VFt
 * 来源：webview/index.pretty.js 行 308873-309500（任务标注 308873-309472，
 *       实际函数体延伸至 309500 的 return 结束）。
 * CSS 模块哈希：kl → sessionHeader（aqhumA），见 ../styles.ts。
 *
 * 标识符映射（压缩名 → 语义名）：
 *   G→useRef  B→useState  Z→useEffect  Dt→useSignals（自定义 hook，保留原名）
 *   m→单子 createElement  k→多子 createElement  me→Fragment
 *   ut→useMemo（任务标注）；但所有调用点（I/L/R/z/oe/te/pe/X/O、openModal/
 *   closeModal）都把返回值当回调使用——useMemo 语义下会在渲染期直接执行函数体
 *   （如 I 内的 setTimeout、qEt 的 setState），因此按行为证据还原为 useCallback。
 *
 * 未知符号的占位（含原符号名与来源行号）见 ./placeholders.ts。
 * JSX 结构与原始 minified 代码 1:1（含条件渲染顺序、`!1` 死代码占位、
 * className 拼接、事件处理器与埋点调用）。
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { sessionHeader as kl } from "../styles";
import { ChatArea } from "./ChatArea";
import {
  ModalDiffDialog as PIt,
  ModalDiffProvider,
} from "./ModalDiffDialog";
import { useSignals as useSignalsStore } from "../store";
import { AnnouncementLiveRegion } from "../announce"; // 原 _7e（aria-live 播报区）
import {
  AuthScreen, // Vse
  createErrorReporter, // uW
  EditPencilHintIcon, // Use
  findSessionSeed, // Qfe
  getNextMilestone, // vIt
  handleTeleportBranchClose, // WFn
  HistoryIcon, // Hse
  HOST_RECOVERED_MESSAGE, // Wse
  HOST_UNRESPONSIVE_MESSAGE, // fW
  HostUnresponsiveNotice, // JIt
  IconButton, // za (= PEt)
  isOnboardingEnabledFlag, // hW
  LearnClaudeCodeIcon, // i7e (= Sxn)
  logHeaderStateWarning, // dA
  MilestoneToastPopover, // rLt
  NewSessionIcon, // eLt
  OnboardingPanel, // qse
  Popover, // rAe
  pushErrorLog, // _g
  // registerAuthCommands(MIt)——有意裁剪(用户要求 2026-11-23),见下方 Settings 组注释
  registerEventLogSink, // c7t
  RepoMismatchDialog, // sLt
  resetOnboarding, // bIt
  runTracked, // xn
  SessionStatusChip, // KIt
  SessionsDialog, // FFt
  shouldShowHostUnresponsive, // QIt
  subscribeMilestoneToast, // SIt
  TeleportBranchDialog, // WFt
  TeleportingView, // UFt
  WorktreeIcon, // wIe
} from "./placeholders";
import type { AuthGatewayCode, GatewayQuestionValue, LoginMethod } from "./recovered/AuthScreen"; // yIt @5273176 消息流里程碑触发器（本体在 ChatArea @303931-303954）

// ════════════════════════════════════════════════════════════════════
// Props 类型（TODO: 宽松占位声明 —— 精确字段类型待后续从 bundle 还原）
// ════════════════════════════════════════════════════════════════════

/** 近似 solid-js signal 的读取形态（原 bundle 中 `.value` 访问） */
interface SignalLike<T> {
  value: T;
}

export interface SessionsStore {
  activeSession: SignalLike<any>;
  teleportingSession: SignalLike<any>;
  teleportError: SignalLike<any>;
  pendingRemoteTeleport: SignalLike<any>;
  sessions: SignalLike<any[]>;
  remoteSessions: SignalLike<any[]>;
  remoteSessionsLoaded: SignalLike<boolean>;
  remoteConnected: SignalLike<boolean>;
  remoteReconnecting: SignalLike<boolean>;
  localSessionsLoaded: SignalLike<boolean>;
  // ── 折叠面板分区 + 账户用量（原 @200033/@200572/@200590/@200635/@200642；
  //    SessionListPanel qFt @309612-309823 读取面）──
  collapsedPanelSections: SignalLike<string[]>; // 原 @200033 Le([])
  listCollapsedPanelSections(): Promise<void>; // 原 @200572（qFt 挂载链 @309644）
  setPanelSectionCollapsed(section: string, collapsed: boolean): Promise<void>; // 原 @200590（qFt je @309815）
  openAccountUsage(): Promise<void>; // 原 @200635（qFt mt @309819，View details）
  requestUsageUpdate(): Promise<void>; // 原 @200642（qFt 挂载 effect @309636-309640）
  // ── teleport 控制器面（WFn @308847-308872 读取面；TeleportBranchCloseController）──
  finalizeTeleport(session: Record<string, any>, response: Record<string, any>): void; // store ✓
  notifyPanelTeleportAbandoned(session: unknown, openCopySessionId?: string): void; // store ✓
  updateSkippedBranch(sessionId: string, branch: string, failed: boolean): Promise<void>; // store ✓（2026-11-17 补 1:1 @201216）
  // TODO: 其余字段/方法（createSession / fetchTeleportData /
  // focusTabShowing / renameSession / archiveSession / ...）暂以 any 兜底
  [key: string]: any;
}

export interface HostContext {
  host: string;
  hostUnresponsive: SignalLike<boolean>;
  isAuthenticated: SignalLike<boolean>;
  isOnboardingEnabled: SignalLike<boolean>;
  isOnboardingDismissed: SignalLike<boolean>;
  authStatus: SignalLike<any>;
  slashCommands: SignalLike<any>;
  gatewaySignInOffered: any;
  commandRegistry: any;
  defaultCwd: SignalLike<string>;
  currentRepo: SignalLike<any>;
  assetUris: SignalLike<any>;
  // ── AuthScreenContext 面（recovered/AuthScreen.tsx:112-133；store 除注明外均已接线）──
  canCloseLogin: { readonly value: boolean }; // store ✓
  gatewayQuestion: GatewayQuestionValue | undefined; // 原体 getter @269960；PanelConnection 未镜像推送信号，现恒 undefined
  forcedLoginMethod: { readonly value: LoginMethod | undefined }; // 原体 @269952；store 值域已收窄
  cliStartError: string | undefined; // 原体 getter @269966（config 镜像）
  cliStartErrorCause: string | undefined; // 原体 getter @269971（config 镜像）
  login(
    method: LoginMethod,
    onProgress: (url: string | undefined, gatewayCode: AuthGatewayCode | undefined) => void,
    signal?: AbortSignal,
  ): Promise<boolean>; // store ✓
  submitOAuthCode(code: string): Promise<void>; // store ✓
  closeLogin(): void; // store ✓
  openURL(url: string | undefined): void; // 原体 AuthScreen "Write review" 分支可传 undefined（AuthScreen.tsx 头注）
  openClaudeInTerminal(command?: string, args?: string[], target?: string): void; // 原体 @270094 (e,t,n)，@272610 AuthScreen 零参调用、@295921 传 ("cmd",[],"window")
  openInEditor(sessionId?: string, newSessionGroupId?: string, usage?: unknown): void; // 原体 @270039 → connection @179727（usage 第三参透传）；qFt 侧栏行点击/New session/组内新会话三入口全经此
  // TODO: 其余方法（startNewConversationTab / openURL / openFolderInNewWindow /
  // openClaudeInTerminal / showLogin / signOut / dismissOnboarding / ...）暂以 any 兜底
  [key: string]: any;
}

interface AppShellProps {
  sessions: SessionsStore;
  context: HostContext;
}

// ════════════════════════════════════════════════════════════════════
// lBn —— activate_session 激活深链真身（原体 @310480-310516 + fU/o9 @310478-310479；
// 消费者 @310798-310800：a.activateSessionEvents.add(({sessionId: D, initialPrompt: V})
// => { lBn(c, D, V, x, _) })）。export 供语义钉死测试（audit2-shell）。
// ════════════════════════════════════════════════════════════════════

/** 原 Fk @185771 —— 远程会话深链前缀 */
const Fk = "remote:";
/** 原 Phe @185780-185783 —— "remote:<id>" → <id>（非前缀 → undefined；空余段 → undefined） */
function Phe(e: string): string | undefined {
  if (!e.startsWith(Fk)) return;
  return e.slice(Fk.length) || void 0;
}
/** 原 fU/o9 @310478-310479 —— 模块级新鲜度令牌 + boot 链。还原树 boot 建会话链
 *  （store.ts createStores 内 async IIFE）不导出共享 Promise → 此处 o9 以已决议
 *  Promise 近似：lBn 即刻进入分支（boot 与 activate 的串行化在还原树由 store 层
 *  boot 逻辑先行完成）。fU 新鲜度语义 1:1。 */
let fU = 0;
const o9: Promise<void> = Promise.resolve();
/** activateSessionFromServer 首分支垫片已撤（2026-11-23 消费侧垫片切换挂账）：
 *  lBn 直调 sessions.activateSessionFromServer 全量方法（store.ts 4672+，含服务端
 *  补拉半边+adoptPersistedSessionMode 三键+seedSelectionIfUnset）。 */
/** 原 lBn @310480-310516。参数序（原消费者 @310798-310800）：
 *  e=会话仓 t=sessionId n=initialPrompt i=陈旧通道清扫（原 x）o=restore_declined
 *  上报（原 _）。远程路径走 pendingRemoteTeleport；普通路径 activateSessionFromServer
 *  失败（false/异常）回退 createSession({isExplicit:!1, isSuperseded:a})。 */
function lBn(
  e: SessionsStore,
  t: string | undefined,
  n: string | undefined,
  i: () => void,
  o: (sessionId?: string) => void,
): void {
  const r = ++fU;
  const s = t !== undefined ? Phe(t) : undefined;
  if (s !== undefined) {
    void o9.then(() => {
      if (r === fU) i();
    });
    const a = () => {
      if (r !== fU) return;
      if (e.remoteSessionsLoaded.value) (e.pendingRemoteTeleport as { value: unknown }).value = s;
      else o(t);
    };
    // 原体 @310492-310494：Promise.all([o9, e.listSessions("activate"),
    // e.listRemoteSessions()]).then(a, a)（listSessionsAfterInFlight("activate")
    // 属 openRemoteControlHost @201150，非 lBn——本处本就 1:1）。
    void Promise.all([o9, e.listSessions("activate"), e.listRemoteSessions()]).then(a, a);
    return;
  }
  void o9.then(() => {
    if (r !== fU) return;
    const a = () => r !== fU;
    if (t) {
      void (e.activateSessionFromServer as unknown as (
        id: string,
        prompt?: string,
        isStale?: () => boolean,
      ) => Promise<boolean>)(t, n, a).then(
        (l) => {
          if (!l && !a())
            (i(),
              o(t),
              void (e.createSession as (opts?: Record<string, unknown>) => Promise<unknown>)({
                isExplicit: false,
                isSuperseded: a,
              }).then((c) => {
                if (c && n) (c as { initialPrompt?: { value: string } }).initialPrompt!.value = n;
              }));
        },
        () => {
          if (!a()) (i(), o(t));
        },
      );
      return;
    }
    (i(),
      void (e.createSession as (opts?: Record<string, unknown>) => Promise<unknown>)({
        isSuperseded: a,
      }).then((l) => {
        if (l && n) (l as { initialPrompt?: { value: string } }).initialPrompt!.value = n;
      }));
  });
}
export { lBn, Phe };

// ════════════════════════════════════════════════════════════════════
// ModalDiffProvider（原符号 qEt）—— 真身自 ./ModalDiffDialog（同符号模块 jEt/qEt/
// xse/PIt），本文件此前内联副本已下线（占位清零规则：真身 re-export）。
// ════════════════════════════════════════════════════════════════════

// ════════════════════════════════════════════════════════════════════
// AppShell（原符号 VFt）
// ════════════════════════════════════════════════════════════════════

export function AppShell({ sessions, context }: AppShellProps) {
  useSignalsStore(); // Dt() —— 自动订阅（../store 渲染期捕获实现）

  // ── boot 会话激活同步 flush 对齐（空态抽签时点；原体锚点见下方长注）──
  // 原体 react-solid 桥为 useSyncExternalStore shim（@177700 aWt：handleStoreChange →
  // forceStoreRerender → SyncLane → scheduleMicrotask(flushSyncCallbacks)）。第 44 轮
  // 插桩实测原体空态抽签的 flush 链 = flushSyncCallbacks ← performSyncWorkOnRoot →
  // commitRootImpl → flushPassiveEffects(起始)（minified LV/E9/HHt/hk/LC，
  // index.original.js 8:22701/8:41027/8:39803/8:38804/6:2758）——即「前一次 sync flush
  // 提交空态挂载（EmptyState passive 待冲刷），后一次 sync flush 的工作起始冲刷执行
  // 抽签效应」，且该 flush 微任务在 boot 请求回调（opened.then 注册序）之后、solid
  // 批末效应（preloadConnection→launchClaude）之前入队运行 → 抽签落 12 条引导请求
  // 之后、launch 之前（LCG 位 14，原体 18 次消耗实测）。
  // 还原 useSignals（store.ts）用裸 setState 订阅 → DefaultLane 调度器宏任务，空态
  // 挂载的抽签 flush 晚于 launch 微任务（debugfix 实验：抽签落 launch 之后，位 16）。
  // 此处以 flushSync 对恢复 SyncLane 语义：第一 flush 同步提交 bootSessionReady
  // （ChatArea/EmptyState 挂载、passive 待冲刷），第二 flush 的 SyncLane 工作起始
  // flushPassiveEffects 执行抽签——两 flush 均在 activeSession 写入的订阅回调内就地
  // 完成（cbA 微任务仍在执行，launch 的 opened.then 回调已入队未运行）→ 抽签先于
  // launchChannel。前置依赖：store.createSession 须先 await connection.opened 再置
  // activeSession（原 @200352 await this.getConnection() 1:1；store.ts 归属，已另报）——
  // 否则 activeSession 在 t=0 同步置位、本订阅注册（首次渲染）时已错过 null→session
  // 迁移，bootSessionReady 初值即 true、行为与旧版一致（当前源树状态，无回归）。
  const [bootSessionReady, setBootSessionReady] = useState(
    () => sessions.activeSession.value !== null,
  );
  const [, bumpSyncFlushTick] = useState(0);
  const bootSyncFlushedRef = useRef(bootSessionReady);
  // 订阅用 useLayoutEffect（commit 期同步注册）而非 useEffect（passive，调度器宏任务
  // 后）——patch1 下 boot 激活由 init 应答驱动（真机 ~5ms 定时器），若经 passive 注册
  // 会与激活竞态（运行时烟雾 jsdom 实测：激活先于注册 → 本订阅错过 activeSession 置位
  // → bootSessionReady 恒 false → ChatArea 永不挂载）。layout 注册在 commit 内同步
  // 完成，必然先于/紧随首渲染：激活在首渲染前 → 门初值 true 直渲染；激活在 commit 后
  // → 本订阅在位、flushSync 对开门。
  useLayoutEffect(() => {
    // SessionsStore.activeSession 声明为 SignalLike(仅 .value 面)；真身 StoreSignal
    // 带 subscribe(还原树其余消费点同形强转,如 teleportOrActivate 直写 .value)。
    return (sessions.activeSession as unknown as {
      subscribe(fn: () => void): () => void;
    }).subscribe(() => {
      if (bootSyncFlushedRef.current) return;
      if (sessions.activeSession.value === null) return;
      bootSyncFlushedRef.current = true;
      // flush #1：同步提交挂载（EmptyState passive 待冲刷）
      flushSync(() => {
        setBootSessionReady(true);
      });
      // flush #2：SyncLane 更新 → 其工作起始 flushPassiveEffects 执行空态抽签效应
      // （原体 LC′ 同链；抽签 LCG 位 14 → 提示语与原体逐字一致）
      flushSync(() => {
        bumpSyncFlushTick((t) => t + 1);
      });
    });
  }, [sessions]);

  // ── 宿主事件订阅（原 VFt 消费者面 @310796-310810：create_new_conversation /
  //    activate_session → lBn 真身 @310480-310516）──
  useEffect(() => {
    const disposables: Array<() => void> = [];
    // create_new_conversation：IDE 侧新建入口 → 本地建会话
    disposables.push(
      (context as unknown as { createNewConversationEvents: { subscribe(fn: () => void): () => void } })
        .createNewConversationEvents.subscribe(() => {
          // 原体 @6024418 消费端门控:if(!a.isVisible.value)return —— 面板隐藏
          // （宿主 visibility_changed → connection.isVisible @3469490）时忽略推送，
          // 不在后台静默 createSession。store 级 isVisible 由 connection.isVisible
          // 镜像（store.ts:4321）。此前无门控 → 隐藏时后台建空白会话并切当前
          // （审计 2026-11-21 批次 W）。
          if (!((context as unknown as { isVisible: { value: boolean } }).isVisible.value)) return;
          if (!(context as unknown as { startNewConversationTab: () => boolean }).startNewConversationTab()) {
            void (sessions.createSession as () => Promise<unknown>)().then((created: any) => {
              sessions.activeSession.value = created;
            });
          }
        }),
    );
    // activate_session：原消费者 @310798-310800 —— lBn(c, D, V, x, _)（真身见文件头）。
    // x/_ 为 boot 作用域回调（原 @310627-310632）：consumeStaleChannelSweep
    // （@180313 连接层本地标志）与 updatePanelHostSession（@179848 → update_panel_host_session
    // 出站）为连接层方法，还原树 context 未镜像 → 可选调用在此恒 no-op（与原版
    // sweep 标志永不置位同效），lBn 调用点形状 1:1 保留。
    const x = () => {
      (context as { consumeStaleChannelSweep?: () => unknown }).consumeStaleChannelSweep?.();
    };
    const _ = (D?: string) => {
      if (D)
        (context as { updatePanelHostSession?: (u: unknown) => unknown }).updatePanelHostSession?.({
          kind: "restore_declined",
          sessionId: D,
        });
    };
    disposables.push(
      (context as unknown as {
        activateSessionEvents: { subscribe(fn: (payload: { sessionId?: string; initialPrompt?: string }) => void): () => void };
      }).activateSessionEvents.subscribe(({ sessionId, initialPrompt }) => {
        lBn(sessions, sessionId, initialPrompt, x, _);
      }),
    );
    return () => {
      for (const d of disposables) d();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // —— header 标题重命名相关 ref（原 n / i / u / h / p）——
  const titleGroupRef = useRef<HTMLDivElement | null>(null); // n：测量标题组宽度
  const titleInputRef = useRef<HTMLInputElement | null>(null); // i：重命名输入框
  const titleWidthRef = useRef<number | null>(null); // u：进入重命名前的像素宽度
  const renameModeRef = useRef<"commit" | "cancel">("commit"); // h：失焦时提交还是取消
  const renameSnapshotRef = useRef<any>(null); // p：{ sessionId, summary } 快照

  // —— 弹层锚点 ref（原 o / r）——
  const historyButtonRef = useRef<HTMLButtonElement | null>(null); // o：会话历史按钮
  const learnButtonRef = useRef<HTMLButtonElement | null>(null); // r：Learn 按钮/popover 锚点

  // —— 会话历史对话框开关（原 s / a）——
  const [historyOpen, setHistoryOpen] = useState(false);
  const hostUnresponsive = context.hostUnresponsive.value; // 原 l（渲染期读取一次）
  // 宿主恢复响应时自动关闭历史对话框
  useEffect(() => {
    if (hostUnresponsive) setHistoryOpen(false);
  }, [hostUnresponsive]);

  // —— 标题重命名状态（原 c / d）——
  const [renaming, setRenaming] = useState(false);

  // —— Learn 面板开关（原 f / g）——
  const [learnPanelOpen, setLearnPanelOpen] = useState(false);

  // —— teleport 分支选择对话框状态（原 y / b）——
  // 形态：{ branch, showSkipOption, session?, response? } | null
  const [branchDialog, setBranchDialog] = useState<any>(null);

  // —— teleport 仓库不匹配对话框状态（原 _ / x）——
  // 形态：{ session, owner, name } | null
  const [repoMismatch, setRepoMismatch] = useState<any>(null);

  // w：进入 teleport 前的会话（取消时恢复为 activeSession）
  const preTeleportSessionRef = useRef<any>(undefined);

  // C：新手引导未完成
  const onboardingNotDismissed = !context.isOnboardingDismissed.value;

  // —— 里程碑 toast 状态（原 S / E）——
  // 形态：{ milestone, nextMilestone } | null
  const [milestoneToast, setMilestoneToast] = useState<any>(null);

  // I —— 里程碑 toast 展示回调（订阅自 window 自定义事件，SIt）：
  // 延迟 250ms 弹出，8s 后自动消失（除非 milestone 已切换）。
  const showMilestoneToast = useCallback((event: any) => {
    setTimeout(() => {
      const next = getNextMilestone(event.milestoneId);
      setMilestoneToast({ milestone: event.milestone, nextMilestone: next });
      setTimeout(() => {
        setMilestoneToast((current: any) =>
          current?.milestone.id === event.milestoneId ? null : current,
        );
      }, 8000);
    }, 250);
  }, []);

  // SIt(I) —— 把里程碑 toast 回调挂到 window 事件上
  subscribeMilestoneToast(showMilestoneToast);

  /* ── 消息流里程碑触发器（原 @303931-303954）已归位 ChatArea（ee 游标 +
   *    deps [messages.value, isOnboardingEnabled.value, Ur]；ChatArea 按会话
   *    internalId 重挂 → 游标归零。AppShell 原版无此 effect，此前误挂已删）。 ── */

  // teleportError → 全局错误 sink（去抖上报）。
  // 原体 xn 依赖信号实现 SourceNode 协议而 StoreSignal 无该协议，故改用直接 subscribe +
  // useRef 跨重跑持久化 reporter 实例，避免每次重建 reporter 把新错误吞成"基线"。
  const teleportErrorReporterRef = useRef<ReturnType<typeof createErrorReporter> | null>(null);
  useEffect(() => {
    if (!teleportErrorReporterRef.current) {
      teleportErrorReporterRef.current = createErrorReporter(pushErrorLog);
    }
    const reportError = teleportErrorReporterRef.current;
    const sig = sessions.teleportError as unknown as {
      value: unknown;
      subscribe?: (fn: () => void) => () => void;
    };
    if (typeof sig.subscribe === "function") {
      reportError(sig.value);
      return sig.subscribe(() => {
        reportError(sig.value);
      });
    }
    return runTracked(() => {
      reportError(sessions.teleportError.value);
    });
  }, [sessions]);

  // 注册事件日志 sink：activeSession 可记录事件时路由给它
  useEffect(
    () =>
      registerEventLogSink((kind: any, data: any) => {
        const active = sessions.activeSession.value;
        if (!active?.canLogEvents()) return false;
        active.logEvent(kind, data);
        return true;
      }),
    [sessions],
  );

  // 输入卡顿采样：PerformanceObserver 观察长任务（>200ms），5s 节流埋点
  useEffect(() => {
    if (typeof PerformanceObserver === "undefined") return;
    let lastLoggedAt = 0;
    // 页面隐藏期间的事件不计入
    let hiddenSince =
      document.visibilityState === "hidden" ? performance.now() : -Infinity;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") hiddenSince = performance.now();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    let observer: PerformanceObserver | undefined;
    try {
      observer = new PerformanceObserver((entries) => {
        for (const entry of entries.getEntries()) {
          if (entry.duration <= 200) continue;
          if (entry.startTime <= hiddenSince) continue;
          const now = performance.now();
          if (now - lastLoggedAt < 5000) continue;
          lastLoggedAt = now;
          sessions.activeSession.value?.logEvent("input_lag_sample", {
            durationMs: Math.round(entry.duration),
          });
        }
      });
      observer.observe({ type: "event", buffered: true });
    } catch {}
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [sessions]);

  // 命令面板注册（clear/new/resume；内部构建额外注册 issue/share/reset-onboarding）
  useEffect(() => {
    context.commandRegistry.registerAction(
      {
        id: "clear-conversation",
        label: "Clear conversation",
        description: "Start a new conversation",
      },
      "Context",
      () => {
        sessions.createSession();
      },
    );
    context.commandRegistry.registerAction(
      {
        id: "new-conversation",
        label: "New conversation",
        description: "Open a new conversation in a new tab or the sidebar",
        filterOnly: true,
      },
      "Context",
      () => {
        if (!context.startNewConversationTab()) sessions.createSession();
      },
    );
    context.commandRegistry.registerAction(
      {
        id: "resume-conversation",
        label: "Resume conversation",
        description: "Continue a previous conversation",
        filterOnly: true,
      },
      "Context",
      () => {
        setHistoryOpen(true);
      },
    );
    // 仅内部构建（IS_ANT）注册的命令
    if ((window as any).IS_ANT) {
      context.commandRegistry.registerAction(
        {
          id: "issue",
          label: "/issue: flag model behavior (internal)",
          description: "Report model issues to the research team",
        },
        "Support",
        () => {
          const activeId = sessions.activeSession.value?.sessionId.value;
          const args: string[] = [];
          if (activeId) args.push("--resume", activeId);
          context.openClaudeInTerminal("/issue", args, "bottom");
        },
      );
      context.commandRegistry.registerAction(
        {
          id: "share",
          label: "Share with team (internal)",
          description: "Share conversation with team members",
        },
        "Support",
        () => {
          const activeId = sessions.activeSession.value?.sessionId.value;
          const args: string[] = [];
          if (activeId) args.push("--resume", activeId);
          context.openClaudeInTerminal("/share", args, "bottom");
        },
      );
      context.commandRegistry.registerAction(
        {
          id: "reset-onboarding",
          label: "Reset onboarding [internal]",
          description: "Restart the onboarding flow",
        },
        "Settings",
        () => {
          resetOnboarding();
          setLearnPanelOpen(true);
        },
      );
    }
  }, [sessions, context]);

  // 有意裁剪(用户要求 2026-11-23):不再注册 Switch account/Sign out 两命令
  // (命令菜单 Settings 组,原 MIt @5277827 的 login/logout)。registerAuthCommands
  // 机械保留于 recovered/registerAuthCommands.tsx(1:1 转写+测试钉死原版语义),
  // 仅装配层停用——审计轮勿判缺陷;恢复=还原本调用块:
  //   registerAuthCommands(
  //     context.commandRegistry,
  //     context.authStatus.value,
  //     context.slashCommands.value,
  //     { showLogin: () => void context.showLogin(), signOut: () => context.signOut() },
  //     context.gatewaySignInOffered,
  //   );

  // L —— 激活会话；远程会话先走 teleport 流程（仓库校验 → 拉取 → 分支对话框/直接完成）
  const teleportOrActivate = useCallback(
    async (session: any) => {
      if (session.isRemote.value) {
        const repo = session.remoteRepo.value;
        const current = context.currentRepo.value;
        // 仓库不匹配（双方都有但不一致）
        if (repo && current && (repo.owner !== current.owner || repo.name !== current.name)) {
          setHistoryOpen(false);
          setRepoMismatch({ session, owner: repo.owner, name: repo.name });
          sessions.activeSession.value?.logEvent(
            "teleport_repo_mismatch_shown",
            {},
          );
          return;
        }
        // 本地未打开仓库但远程有
        if (repo && !current) {
          setHistoryOpen(false);
          setRepoMismatch({ session, owner: repo.owner, name: repo.name });
          sessions.activeSession.value?.logEvent(
            "teleport_repo_mismatch_shown",
            {},
          );
          return;
        }
        setHistoryOpen(false);
        preTeleportSessionRef.current = sessions.activeSession.value;
        const data = await sessions.fetchTeleportData(session);
        if (!data.success) return;
        if (data.reusedExisting) return;
        if (data.response.branch) {
          setBranchDialog({
            branch: data.response.branch,
            showSkipOption: true,
            session,
            response: data.response,
          });
          sessions.activeSession.value?.logEvent(
            "teleport_branch_dialog_shown",
            {},
          );
        } else {
          sessions.finalizeTeleport(session, data.response);
        }
      } else {
        sessions.activeSession.value = session;
      }
    },
    [sessions, context],
  );

  // R —— 会话列表点击：能聚焦到已有 tab 就聚焦，否则走激活/teleport
  const handleSessionClick = useCallback(
    (session: any) => {
      if (sessions.focusTabShowing(session, { includeSidebarChat: true })) {
        setHistoryOpen(false);
        return;
      }
      teleportOrActivate(session);
    },
    [sessions, teleportOrActivate],
  );

  const pendingRemoteTeleport = sessions.pendingRemoteTeleport.value; // 原 D
  const remoteSessions = sessions.remoteSessions.value; // 原 V
  const remoteSessionsLoaded = sessions.remoteSessionsLoaded.value; // 原 q
  const sessionList = sessions.sessions.value; // 原 F

  // 待 teleport 的远程会话：找到则激活；列表已加载但找不到则放弃并通知面板
  useEffect(() => {
    if (!pendingRemoteTeleport) return;
    const target = remoteSessions.find(
      (rs: any) => rs.sessionId.value === pendingRemoteTeleport,
    );
    if (target) {
      sessions.pendingRemoteTeleport.value = void 0;
      teleportOrActivate(target);
      return;
    }
    if (remoteSessionsLoaded) {
      sessions.pendingRemoteTeleport.value = void 0;
      const seed = findSessionSeed(sessionList, pendingRemoteTeleport);
      if (seed) sessions.activateWithSeed(seed);
      else sessions.notifyPanelTeleportAbandoned(pendingRemoteTeleport);
    }
  }, [pendingRemoteTeleport, remoteSessions, remoteSessionsLoaded, sessionList, sessions, teleportOrActivate]);

  // z —— 重命名会话
  const renameSession = useCallback(
    (sessionId: any, summary: any) => {
      sessions.renameSession(sessionId, summary);
    },
    [sessions],
  );

  // oe —— 进入标题重命名：记录快照与当前宽度，聚焦并全选输入框
  const beginRename = useCallback(() => {
    const activeId = sessions.activeSession.value?.sessionId.value;
    if (!activeId) return;
    renameSnapshotRef.current = {
      sessionId: activeId,
      summary: sessions.activeSession.value?.summary.value || "Untitled",
    };
    titleWidthRef.current = titleGroupRef.current?.offsetWidth ?? null;
    renameModeRef.current = "commit";
    setRenaming(true);
    // 原代码通过 setTimeout 第三参把 ref 传入回调（避免闭包时序问题）
    setTimeout((input: any) => {
      input.current?.focus();
      input.current?.select();
    }, 0, titleInputRef);
  }, [sessions]);

  // te —— 结束标题重命名：仅 commit 模式且内容有变时提交
  const commitRename = useCallback(() => {
    const snapshot = renameSnapshotRef.current;
    if (renameModeRef.current === "commit" && snapshot) {
      const value = titleInputRef.current?.value.trim();
      const activeId = sessions.activeSession.value?.sessionId.value;
      if (value && value !== snapshot.summary && activeId === snapshot.sessionId) {
        renameSession(snapshot.sessionId, value);
      }
    }
    renameSnapshotRef.current = null;
    setRenaming(false);
  }, [sessions, renameSession]);

  // pe / X —— 归档 / 取消归档
  const handleArchive = useCallback(
    (sessionId: any) => {
      sessions.archiveSession(sessionId);
    },
    [sessions],
  );
  const handleUnarchive = useCallback(
    (sessionId: any) => {
      sessions.unarchiveSession(sessionId);
    },
    [sessions],
  );

  // O —— 在新窗口打开会话所在 worktree
  const handleOpenInNewWindow = useCallback(
    (session: any) => {
      const path = session.worktree.value?.path;
      if (path) context.openFolderInNewWindow(path);
    },
    [context],
  );

  // Q —— 是否应显示“宿主无响应”整体提示（覆盖聊天区）
  const headerState = shouldShowHostUnresponsive({
    hostUnresponsive,
    signedIn: context.isAuthenticated.value,
    teleporting: sessions.teleportingSession.value !== void 0,
    hasConversation: sessions.activeSession.value !== void 0,
  });
  // dA —— 状态不一致时的 dev 警告上报（warnMessage ↔ okMessage）
  logHeaderStateWarning(headerState, HOST_UNRESPONSIVE_MESSAGE, HOST_RECOVERED_MESSAGE);

  // 未登录：只渲染全局层 + 登录界面
  if (!context.isAuthenticated.value) {
    return (
      <div className={kl.root}>
        <AnnouncementLiveRegion />
        <AuthScreen context={context} />
      </div>
    );
  }

  return (
    <ModalDiffProvider>
      {/* 主布局（原 k("div", { className: `${kl.root} ...` })） */}
      <div className={`${kl.root} ${(window as any).IS_FULL_EDITOR ? kl.editorMode : ""}`}>
        <AnnouncementLiveRegion />
        {/* header：标题区 + 右侧按钮区 */}
        <div className={kl.header}>
          {/* 非 full-editor 模式下渲染标题组 */}
          {!(window as any).IS_FULL_EDITOR && (
            <>
              <div
                ref={titleGroupRef}
                className={`${kl.titleGroup} ${renaming ? kl.editing : ""}`}
                style={renaming && titleWidthRef.current ? { width: `${titleWidthRef.current}px` } : undefined}
              >
                {renaming ? (
                  /* 重命名输入框 */
                  <input
                    ref={titleInputRef}
                    className={kl.titleInput}
                    defaultValue={sessions.activeSession.value?.summary.value || "Untitled"}
                    onBlur={commitRename}
                    onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        event.currentTarget.blur();
                      } else if (event.key === "Escape") {
                        // Escape 取消重命名
                        event.preventDefault();
                        renameModeRef.current = "cancel";
                        event.currentTarget.blur();
                      }
                      event.stopPropagation();
                    }}
                  />
                ) : (
                  /* 标题按钮：点击进入重命名 */
                  <button
                    type="button"
                    className={kl.titleText}
                    title={sessions.activeSession.value?.summary.value || "Untitled"}
                    disabled={!sessions.activeSession.value?.sessionId.value}
                    onClick={beginRename}
                  >
                    <span className={kl.titleTextInner}>
                      {sessions.activeSession.value?.summary.value || "Untitled"}
                    </span>
                    <EditPencilHintIcon className={kl.titleEditHint} />
                  </button>
                )}
              </div>
              <div className={kl.headerSpacer} />
            </>
          )}
          {false /* 原始代码中的 !1 死代码占位（渲染为空） */}
          {/* 非 full-editor 模式下渲染右侧按钮区 */}
          {!(window as any).IS_FULL_EDITOR && (
            <>
              {isOnboardingEnabledFlag(context.isOnboardingEnabled.value) &&
                context.isOnboardingEnabled?.value === true && onboardingNotDismissed && (
                  <IconButton
                    ref={learnButtonRef}
                    ariaLabel="Learn Claude Code"
                    iconSize={16}
                    onClick={() => setLearnPanelOpen(!learnPanelOpen)}
                  >
                    <LearnClaudeCodeIcon />
                  </IconButton>
                )}

              {!hostUnresponsive && (
                <>
                  <IconButton
                    ref={historyButtonRef}
                    ariaLabel="Session history"
                    iconSize={20}
                    onClick={() => setHistoryOpen(!historyOpen)}
                  >
                    <HistoryIcon />
                  </IconButton>
                  <IconButton
                    ariaLabel="New session"
                    iconSize={20}
                    onClick={() => {
                      if (!context.startNewConversationTab())
                        sessions.createSession();
                    }}
                  >
                    <NewSessionIcon />
                  </IconButton>
                </>
              )}
            </>
          )}
        </div>
        {/* Learn 引导浮层 */}
        {learnPanelOpen && (
          <Popover anchorRef={learnButtonRef} onClose={() => setLearnPanelOpen(false)}>
            <OnboardingPanel
              mode="tooltip"
              onClose={() => setLearnPanelOpen(false)}
              assetUris={context.assetUris.value}
              openURL={context.openURL}
              session={sessions.activeSession.value}
              onDismissOnboarding={context.dismissOnboarding}
            />
          </Popover>
        )}
        {/* 里程碑 toast 浮层（Learn 面板未打开时） */}
        {milestoneToast && !learnPanelOpen && (
          <Popover
            anchorRef={learnButtonRef}
            onClose={() => setMilestoneToast(null)}
            width={320}
          >
            <MilestoneToastPopover
              milestone={milestoneToast.milestone}
              nextMilestone={milestoneToast.nextMilestone}
              onLearnNext={() => {
                setMilestoneToast(null);
                setLearnPanelOpen(true);
              }}
              onClose={() => setMilestoneToast(null)}
              assetUris={context.assetUris.value}
            />
          </Popover>
        )}
        {/* 主体内容区 */}
        <div className={kl.body}>
          <div className={kl.content}>
            {headerState ? (
              /* 宿主无响应：整区提示 */
              <HostUnresponsiveNotice />
            ) : sessions.teleportingSession.value ? (
              /* teleport 进行中 */
              <div className={kl.sessionBody}>
                <TeleportingView session={sessions.teleportingSession.value} />
              </div>
            ) : sessions.activeSession.value && bootSessionReady ? (
              /* 正常会话视图（bootSessionReady：boot 激活经 flushSync 对同步开门——
                 原体在 init 响应任务级联内激活后才渲染 $At/VAt，抽签时点对齐见上注；
                 旧源树（createSession 同步置位）初值即 true，行为不变） */
              <div className={kl.sessionBody}>
                {sessions.teleportError.value && (
                  /* teleport 错误横幅 */
                  <div className={kl.teleportErrorBanner}>
                    <div className={kl.teleportErrorMessage}>
                      {sessions.teleportError.value}
                    </div>
                    <button
                      className={kl.teleportErrorDismiss}
                      onClick={() => {
                        sessions.teleportError.value = void 0;
                      }}
                      aria-label="Dismiss error"
                    >
                      ×
                    </button>
                  </div>
                )}
                {context.host !== "jetbrains" &&
                  sessions.activeSession.value?.worktree.value &&
                  sessions.activeSession.value.worktree.value.path !==
                    context.defaultCwd.value && (
                    /* worktree 横幅：会话工作树 != 当前目录时提示 */
                    <div className={kl.worktreeBanner}>
                      <div className={kl.worktreeBannerLeft}>
                        <WorktreeIcon size={14} className={kl.worktreeBannerIcon} />
                        <span>This session is in worktree</span>
                        <span className={kl.worktreeBannerName}>
                          {sessions.activeSession.value.worktree.value.name}
                        </span>
                      </div>
                      <button
                        className={kl.worktreeBannerButton}
                        onClick={() => {
                          const path =
                            sessions.activeSession.value?.worktree.value?.path;
                          if (path) context.openFolderInNewWindow(path);
                        }}
                      >
                        Open worktree
                      </button>
                    </div>
                  )}
                {/* 主聊天视图（以 internalId 作为 React key）——真身 ChatArea（原 _Ft） */}
                <ChatArea
                  key={sessions.activeSession.value.internalId}
                  session={sessions.activeSession.value}
                  context={context as never}
                  onCreateNewSession={(prompt: any) => {
                    if (!context.startNewConversationTab(prompt))
                      sessions.createSession().then((created: any) => {
                        created.initialPrompt.value = prompt;
                        sessions.activeSession.value = created;
                      });
                  }}
                  onReplaceWithNewSession={(prompt: any) => {
                    const active = sessions.activeSession.value;
                    sessions
                      .createSession({ existingWorktree: active?.worktree.value })
                      .then(
                        (created: any) => {
                          created.initialPrompt.value = prompt;
                        },
                        (error: any) => {
                          if (active) active.error.value = String(error);
                        },
                      );
                  }}
                  onTeleportCheckout={(branch: any) => {
                    setBranchDialog({ branch, showSkipOption: false });
                    sessions.activeSession.value?.logEvent(
                      "teleport_branch_dialog_shown",
                      {},
                    );
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {/* 会话历史对话框 */}
      <SessionsDialog
        isOpen={historyOpen && !hostUnresponsive}
        onClose={() => setHistoryOpen(false)}
        onOpen={() => {
          sessions.listSessions("sessions_dialog");
          sessions.listRemoteSessions();
        }}
        localSessions={historyOpen ? sessions.listedSessions() : []}
        localSessionsLoaded={sessions.localSessionsLoaded.value}
        remoteSessions={sessions.remoteSessions.value}
        remoteConnected={sessions.remoteConnected.value}
        remoteReconnecting={sessions.remoteReconnecting.value}
        remoteSessionsLoaded={sessions.remoteSessionsLoaded.value}
        onReconnectRemote={() => {
          sessions.listRemoteSessions();
        }}
        activeSession={sessions.activeSession.value || null}
        onSessionClick={handleSessionClick}
        onRenameSession={renameSession}
        onArchiveSession={handleArchive}
        onUnarchiveSession={handleUnarchive}
        onOpenInNewWindow={context.host !== "jetbrains" ? handleOpenInNewWindow : void 0}
        currentCwd={context.defaultCwd.value}
        buttonRef={historyButtonRef}
        authMethod={context.authStatus.value?.authMethod}
        onOpenURL={context.openURL}
      />
      {/* teleport 分支选择对话框 */}
      {branchDialog && (
        <TeleportBranchDialog
          branch={branchDialog.branch}
          showSkipOption={branchDialog.showSkipOption}
          onClose={(result: any) => {
            if (result === "cancelled" && branchDialog.showSkipOption && preTeleportSessionRef.current)
              sessions.activeSession.value = preTeleportSessionRef.current;
            preTeleportSessionRef.current = void 0;
            handleTeleportBranchClose(result, sessions, branchDialog, setBranchDialog);
          }}
          onCheckout={() => sessions.checkoutBranch(branchDialog.branch)}
          onCheckGitStatus={() => sessions.checkGitStatus()}
        />
      )}
      {/* teleport 仓库不匹配对话框 */}
      {repoMismatch && (
        <RepoMismatchDialog
          repoOwner={repoMismatch.owner}
          repoName={repoMismatch.name}
          onOpenFolder={async () => {
            sessions.activeSession.value?.logEvent("teleport_repo_mismatch_result", {
              opened_folder: true,
              continued_here: false,
              cancelled: false,
            });
            sessions.notifyPanelTeleportAbandoned(repoMismatch.session);
            setRepoMismatch(null);
            await sessions.openFolder();
          }}
          onContinueHere={async () => {
            sessions.activeSession.value?.logEvent("teleport_repo_mismatch_result", {
              opened_folder: false,
              continued_here: true,
              cancelled: false,
            });
            const mismatchSession = repoMismatch.session;
            setRepoMismatch(null);
            preTeleportSessionRef.current = sessions.activeSession.value;
            const data = await sessions.fetchTeleportData(mismatchSession);
            if (!data.success) return;
            if (data.reusedExisting) return;
            if (data.response.branch) {
              setBranchDialog({
                branch: data.response.branch,
                showSkipOption: true,
                session: mismatchSession,
                response: data.response,
              });
              sessions.activeSession.value?.logEvent(
                "teleport_branch_dialog_shown",
                {},
              );
            } else {
              sessions.finalizeTeleport(mismatchSession, data.response);
            }
          }}
          onCancel={() => {
            sessions.activeSession.value?.logEvent("teleport_repo_mismatch_result", {
              opened_folder: false,
              continued_here: false,
              cancelled: true,
            });
            sessions.notifyPanelTeleportAbandoned(repoMismatch.session);
            setRepoMismatch(null);
          }}
        />
      )}
      {/* ModalDiff 渲染出口（消费 Provider 状态） */}
      <PIt />
    </ModalDiffProvider>
  );
}
