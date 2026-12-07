/* ════════════════════════════════════════════════════════════════════
 * 引擎面板（Claude Code Mods / Engine Surface）管理器
 * ════════════════════════════════════════════════════════════════════
 * 原版：class Ufe @3728968（15839 字符，41 个公开方法）。
 *
 * 职责：插件（Mods）在聊天面板内绘制交互组件的全套协议——附着（attach）、
 * 行级渲染（render/ask，带并发上限与测量窗口）、推送（toast/status/log/
 * invalidate/panes/scroll/focus）、按压/输入/选择回传、面板栈（roster）、
 * 「未上钩」（unhooked）与「未绘制」（unpainted）抑制、行事实（rowStanding/
 * rowAsShown/rowFromPlugins）供 MessageRow 判定是否让位给引擎。
 *
 * 本文件自包含：不 import store（避免 store ↔ engineSurface 循环依赖），
 * 信号由宿主通过 createSignal 注入（store 传 new StoreSignal）。
 * ════════════════════════════════════════════════════════════════════ */

/* ── 常量（原 @3728698 同段，逐一对应） ───────────────────────────── */

/** 默认视口（原 Wfe） */
export const ENGINE_VIEWPORT = { columns: 60, rows: 20 };

/**
 * 树渲染管线就绪开关（pf 引擎站点请求 + GTt 树净化 + uy/xRt 节点渲染）。
 * 三者现已全部落地（engineSite.ts 的 useEngineSite = 原 pf，engineTree.ts = 原 GTt/hLe/j5，
 * EngineTreeView.tsx = 原 uy/xRt/IW），因此放开：会话按宿主上报的 served 决定行站姿，
 * 未挂钩的组件在首次 ask 后即被标记 unhooked 并回到 free，行不会滞留 held。
 */
export const ENGINE_TREE_RENDER_READY = true;
const TOAST_MAX_MS = 60000; // xQt
const TOAST_LIMIT = 3; // wQt
const TOAST_TEXT_MAX = 500; // CQt
const PLUGIN_TEXT_MAX = 200; // uq
const LOG_TEXT_MAX = 2000; // SQt
const NAME_MAX = 64; // kQt
const UNNAMED = "unnamed"; // EQt
const SEEN_PUSH_CAP = 500; // IQt
const LOG_FLUSH_DELAY = 50; // LQt
const RESIZE_DEBOUNCE = 500; // TQt
const ATTACH_RETRY_DELAY = 2000; // RQt
const PROBE_MISS_LIMIT = 2; // AQt
const ROW_ASK_TIMEOUT = 25000; // DQt
const ENGINE_IDLE_TIMEOUT = 20000; // NQt
const HELD_NOTE_DELAY = 1000; // MQt
const HELD_HEADER_MARGIN = 114; // PQt
const HELD_REST_MARGIN = 42; // OQt
const ROW_ASK_CONCURRENCY = 4; // RKe
const ROW_MEASURE_WINDOW = 250; // FQt
const DEFAULT_TOAST_MS = 4000; // Mfe
const UNICODE_TAG_END = 8205; // BQt（U+200D/VAR 选择符特殊处理）
const VARIATION_SELECTOR_END = 65039; // zQt

/** 需要「面板化」（走 ask 而不排队测距）的组件（原 AKe） */
const PANEL_COMPONENTS = new Set(["AbovePrompt", "Pane", "AskUserQuestion", "Spinner"]);

/** 参与挂钩状态追踪的站点名（原 vKe） */
export const TRACKED_SITES = [
  "AbovePrompt",
  "Pane",
  "AskUserQuestion",
  "UserMessage",
  "AssistantMessage",
  "ToolUse",
  "ToolResult",
  "ToolGroup",
  "CommandOutput",
  "Spinner",
] as const;

/** 日志行会计上限（原 CKe / gQt） */
const LOG_ROW_CAP = 300;
const LOG_NOTICE_RESERVE = 100;

/* ── 微响应式核心（原 Le=signal / Bn=computed / xn=effect / sr=batch） ── */

interface ReadableSignal<T> {
  /** 可读写（宿主注入的 StoreSignal 同形；只读派生值亦可满足本接口） */
  value: T;
  peek(): T;
  subscribe?(fn: () => void): () => void;
}

interface EffectRun {
  offs: Array<() => void>;
  /** 本 effect 自己的重跑调度（订阅回调必须调它，不能读全局变量） */
  schedule: () => void;
}

let currentRun: EffectRun | null = null;

/** 读信号并登记依赖（宿主注入的 StoreSignal 亦适用：只要有 subscribe） */
function track<T>(sig: ReadableSignal<T> | undefined): T | undefined {
  if (sig === undefined) return undefined;
  const v = sig.value;
  const run = currentRun;
  if (run !== null && typeof sig.subscribe === "function") {
    // 关键：捕获本 effect 的 schedule 闭包。曾写成 `() => scheduleRerun`
    // （读模块级变量）——createEffect 返回前会把该变量还原成 no-op，
    // 于是所有 effect 只跑第一次、后续永不重跑（面板永不挂载）。
    const schedule = run.schedule;
    const off = sig.subscribe(() => schedule());
    if (off !== undefined) run.offs.push(off);
  }
  return v;
}

/** 原 xn：建立响应式副作用，返回 dispose */
export function createEffect(fn: () => void | (() => void)): () => void {
  let offs: Array<() => void> = [];
  let disposed = false;
  let pending = false;
  // fn() 自己返回的清理函数(如退订 answerPromptAsks)必须与 offs 一同执行:
  // 此前返回值被丢弃 → 通道切换/dispose 后旧订阅永不解除,条目单调累积。
  let ownCleanup: (() => void) | undefined;
  const run = (): void => {
    if (disposed) return;
    pending = false;
    if (ownCleanup !== undefined) {
      const previous = ownCleanup;
      ownCleanup = undefined;
      previous();
    }
    for (const off of offs) off();
    offs = [];
    const runState: EffectRun = { offs, schedule };
    const prev = currentRun;
    currentRun = runState;
    try {
      ownCleanup = fn() ?? undefined;
    } finally {
      currentRun = prev;
    }
  };
  const schedule = (): void => {
    if (disposed || pending) return;
    pending = true;
    queueMicrotask(run);
  };
  run();
  return () => {
    disposed = true;
    if (ownCleanup !== undefined) {
      const previous = ownCleanup;
      ownCleanup = undefined;
      previous();
    }
    for (const off of offs) off();
    offs = [];
  };
}

/* ── 文本工具（原 La / t4 / Gy / KN / rc / Nh / dq） ────────────────── */

/** 原 La：按 UTF-16 码元截断，避开代理对裂开 */
function sliceUnits(text: string, limit: number): string {
  if (limit <= 0) return "";
  if (text.length <= limit) return text;
  const head = text.slice(0, limit);
  const last = head.charCodeAt(limit - 1);
  return last >= 0xd800 && last <= 0xdbff ? head.slice(0, -1) : head;
}

/** 原 t4：控制字符/不可见格式字符判定 */
function isControlCode(cp: number): boolean {
  if (cp < 160) return (cp < 32 && cp !== 9 && cp !== 10) || cp >= 127;
  if (cp < 8192)
    return (
      cp === 173 ||
      cp === 847 ||
      cp === 1564 ||
      cp === 4447 ||
      cp === 4448 ||
      cp === 6068 ||
      cp === 6069 ||
      (cp >= 6155 && cp <= 6159)
    );
  if (cp < 65536)
    return (
      (cp >= 8203 && cp <= 8207) ||
      (cp >= 8232 && cp <= 8238) ||
      (cp >= 8288 && cp <= 8303) ||
      cp === 12644 ||
      (cp >= 65024 && cp <= 65039) ||
      cp === 65279 ||
      cp === 65440 ||
      (cp >= 65520 && cp <= 65531)
    );
  return (
    cp === 69759 ||
    (cp >= 78896 && cp <= 78911) ||
    cp === 94180 ||
    (cp >= 113824 && cp <= 113827) ||
    (cp >= 119155 && cp <= 119162) ||
    (cp >= 917504 && cp <= 921599)
  );
}

/** 原 Gy：折叠空白 + 控制字符转义 + 截断加省略号 */
export function sanitizePluginText(text: string, limit: number): string {
  const head = sliceUnits(text, limit * 4);
  let out = "";
  for (const ch of head.replace(/\s+/g, " ").trim()) {
    const cp = ch.codePointAt(0) as number;
    const isSelectorish = cp === UNICODE_TAG_END || cp === VARIATION_SELECTOR_END;
    out += isControlCode(cp) && !isSelectorish ? `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}` : ch;
  }
  return out.length > limit ? `${sliceUnits(out, limit - 1)}…` : out;
}

/** 原 KN：插件名归一（空 → "unnamed"） */
export function normalizePluginName(name: string): string {
  return sanitizePluginText(name, NAME_MAX) || UNNAMED;
}

/** 原 rc：英文单复数 */
function plural(count: number, word: string, pluralForm = `${word}s`): string {
  return count === 1 ? word : pluralForm;
}

/** 原 Nh：计数 */
function countWhere<T>(items: readonly T[], pred: (item: T) => boolean): number {
  let n = 0;
  for (const item of items) n += Number(Boolean(pred(item)));
  return n;
}

/* ── 行事实判定（原 Bfe / zfe / lv / TKe / cq / dq / Zk） ──────────── */

type AnyRow = Record<string, any>;

/** 原 Zk：无 origin 或 origin.kind === "human" */
function isHumanOrigin(origin: AnyRow | undefined): boolean {
  return origin === undefined || origin.kind === "human";
}

/** 原 TKe：行内可见文本拼接（partial 行不缓存） */
const rowTextCache = new WeakMap<object, string>();
function rowText(row: AnyRow): string {
  const cached = rowTextCache.get(row);
  if (cached !== undefined) return cached;
  let text = "";
  for (const block of row.content ?? []) {
    const inner = block?.content;
    if (inner?.type === "text") text += inner.text;
  }
  if (!(row.content ?? []).some((b: AnyRow) => b?.isPartial)) rowTextCache.set(row, text);
  return text;
}

/** 原 lv：父工具 id（SDK 侧优先） */
function parentToolId(row: AnyRow): string | null | undefined {
  return row.sdkParentToolUseId ?? row.parentToolUseId;
}

/** 原 Bfe：真人 prompt 行 */
function isHumanPromptRow(row: AnyRow): boolean {
  return (
    row.type === "user" &&
    !row.isEmpty &&
    !row.isSynthetic &&
    !row.notAPrompt &&
    !row.interruptedByShutdown &&
    !row.parentToolUseId &&
    isHumanOrigin(row.origin) &&
    !(row.content ?? []).some((b: AnyRow) => b?.content?.type === "tool_result") &&
    rowText(row).trim() !== ""
  );
}

/** 原 zfe：assistant 可见文本行 */
function isAssistantTextRow(row: AnyRow): boolean {
  return (
    row.type === "assistant" &&
    !row.isEmpty &&
    !row.hiddenFromChat &&
    row.isSynthetic !== true &&
    !row.isSynthesizedByLoop &&
    (row.content ?? []).some((b: AnyRow) => b?.content?.type === "text" && !isBlankText(b.content) && b.content.text.trim() !== "")
  );
}

/** 原 Hd：文本为空/占位 */
function isBlankText(block: AnyRow): boolean {
  return !block.text?.trim();
}

/** 原 cq：行的引擎站点名 */
export function siteOfRow(row: AnyRow): string | undefined {
  if (row.type === "user") return row.uuid !== undefined && isHumanPromptRow(row) ? "UserMessage" : undefined;
  return isAssistantTextRow(row) ? "AssistantMessage" : undefined;
}

/** 原 F8：行文本（assistant 取可见文本块，其余走行文本） */
function textOfRow(row: AnyRow): string {
  if (row.type === "assistant") {
    return (row.content ?? [])
      .flatMap((b: AnyRow) => (b?.content?.type === "text" && !isBlankText(b.content) ? [b.content.text] : []))
      .join("  ");
  }
  return rowText(row);
}

/** 原 dq：剥掉 "<plugin>: " 前缀 */
function stripPluginPrefix(text: string, plugin: string): string {
  const prefix = `${plugin}: `;
  return text.startsWith(prefix) ? text.slice(prefix.length) : text;
}

/* ── 日志行会计（原 class Pfe） ─────────────────────────────────────── */

export type MetaRowFactory = (text: string, awayFromPrompt?: boolean) => AnyRow;

/**
 * 原 Pfe：插件日志行合并/裁剪/「早先 N 行不再显示」notice 记账。
 * 每插入一行都登记 plugin 归属，超过 LOG_ROW_CAP 时按插件 FIFO 丢最旧，
 * 并在原位置写一条 notice 行说明被丢了什么。
 */
export class LogRowStore {
  private pluginOf = new WeakMap<object, string>();
  private dropped = new Map<string, number>();
  private notices = new WeakSet<object>();
  private notice: AnyRow | undefined;
  cuts = 0;

  constructor(private readonly metaRow: MetaRowFactory) {}

  append(
    messages: AnyRow[],
    pending: Array<{ plugin: string; text: string }>,
    boundary: number,
    isNewRow: (row: AnyRow) => boolean,
  ): { messages: AnyRow[]; boundary: number } {
    const next = [...messages];
    for (const { plugin, text } of pending) {
      const row = this.metaRow(`${plugin} plugin: ${text}`, true);
      this.pluginOf.set(row, plugin);
      next.push(row);
    }
    const own = countWhere(next, (row) => this.pluginOf.has(row));
    if (own <= LOG_ROW_CAP) return { messages: next, boundary };

    this.cuts += 1;
    let toDrop = own - (LOG_ROW_CAP - LOG_NOTICE_RESERVE);
    const kept: AnyRow[] = [];
    let boundaryShift = 0;
    let noticeIndex = -1;
    let inDroppedRun = false;
    let isFirst = true;
    for (const [index, row] of next.entries()) {
      const plugin = this.pluginOf.get(row);
      if (plugin === undefined || toDrop === 0) {
        if (row === this.notice) {
          noticeIndex = kept.length;
          inDroppedRun = true;
        } else if (isNewRow(row)) {
          inDroppedRun = false;
        }
        kept.push(row);
        continue;
      }
      toDrop -= 1;
      if (inDroppedRun) {
        if (index < boundary) boundaryShift += 1;
      } else {
        if (!isFirst) this.writeNotice(kept, noticeIndex);
        this.dropped.clear();
        noticeIndex = kept.length;
        inDroppedRun = true;
        kept.push(row);
      }
      isFirst = false;
      this.dropped.set(plugin, (this.dropped.get(plugin) ?? 0) + 1);
    }
    this.writeNotice(kept, noticeIndex);
    return { messages: kept, boundary: boundary - boundaryShift };
  }

  remove(messages: AnyRow[], boundary: number): { messages: AnyRow[]; boundary: number } {
    const kept = messages.filter((row) => !this.isOwn(row));
    if (kept.length < messages.length) this.cuts += 1;
    return { messages: kept, boundary: boundary - countWhere(messages.slice(0, boundary), (row) => this.isOwn(row)) };
  }

  isOwn(row: AnyRow): boolean {
    return this.pluginOf.has(row) || this.notices.has(row);
  }

  private writeNotice(messages: AnyRow[], index: number): void {
    const detail = [...this.dropped]
      .map(([plugin, count]) => `${count.toLocaleString("en-US")} earlier ${plural(count, "line")} from the ${plugin} plugin`)
      .join(", ");
    const notice = this.metaRow(`${detail} no longer shown`, false);
    this.notices.add(notice);
    this.notice = notice;
    if (index >= 0) messages[index] = notice;
  }
}

/* ── 宿主接口（原 store 里内联的 engineSurface host 对象 @3770377） ──── */

export interface EngineRequest {
  type: string;
  [key: string]: unknown;
}

export interface EngineHost {
  channelId: ReadableSignal<string | undefined>;
  served: ReadableSignal<boolean | undefined>;
  named: ReadableSignal<string[] | undefined>;
  kept: ReadableSignal<string | boolean | undefined>;
  request(request: EngineRequest): Promise<any>;
  logEvent(name: string, props: Record<string, unknown>): void;
  insertLogRows(rows: Array<{ plugin: string; text: string }>): void;
  removeLogRows(): void;
  noteInput(isInStack: boolean): void;
  isHoldingCards(): boolean;
  isCardDue(): boolean;
  answerPromptAsks(channelId: string, answerer: ((ask: AnyRow) => AnyRow) | undefined): () => void;
  createSignal<T>(value: T): ReadableSignal<T>;
  metaRow: MetaRowFactory;
}

export interface EngineRenderRequest {
  component: string;
  instanceId: string;
  props?: unknown;
  viewport?: unknown;
}

export interface EnginePress {
  plugin: string;
  /** 原 dae：`handle` 是插件侧的整数 handle（z.int().nonnegative()） */
  handle: number;
  key?: string;
  href?: string;
}

export interface EngineComposer {
  read(): { text: string; cursor: number };
  write(text: string): void;
  isWritable(): boolean;
}

interface RowRecord {
  answer: string | undefined;
  shown: AnyRow | undefined;
  theirs: unknown;
}

interface RowAsk {
  wake: () => void;
  distance: () => number;
  measured: number | undefined;
}

/* ── 管理器（原 class Ufe） ─────────────────────────────────────────── */

export class EngineSurfaceManager {
  available: ReadableSignal<boolean>;
  statuses: ReadableSignal<Array<{ plugin: string; text: string }>>;
  toasts: ReadableSignal<Array<{ id: string; plugin: string; text: string }>>;
  roster: ReadableSignal<Record<string, any> | null>;
  epoch: ReadableSignal<number>;
  instanceEpochs: ReadableSignal<Map<string, number>>;
  hookedNews: ReadableSignal<number>;
  shownCallNews: ReadableSignal<number>;
  standingNews: ReadableSignal<number>;
  rowNews: ReadableSignal<number>;
  heldNotePlace: ReadableSignal<Element | null>;

  logRows: LogRowStore;
  composer: EngineComposer | undefined;
  viewport: { columns: number; rows: number; isFullscreen?: boolean } = ENGINE_VIEWPORT;

  private attachedChannel: string | undefined;
  private isAttaching = false;
  private isShown = true;
  private resizeTimer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  private invalidations = 0;
  private heldPushes: AnyRow[] | undefined;
  private pendingLogRows: Array<{ plugin: string; text: string }> = [];
  private logRowTimer: ReturnType<typeof setTimeout> | undefined;
  private unhooked = new Set<string>();
  private replyStartsCache: { messages: unknown; starts: Set<AnyRow> } | undefined;
  private hooked = new Set<string>();
  private unofferedNoted = new Set<string>();
  private shownCalls = new Map<string, unknown>();
  private probeMisses = new Map<string, number>();
  private unanswered = new Set<string>();
  private probes = new Map<string, Promise<boolean>>();
  private rowAskCount = 0;
  private lastRowAsk = new Map<string, number>();
  private rowAsksGivenUpTo = 0;
  private engineTimer: ReturnType<typeof setTimeout> | undefined;
  private isEngineOverdue = false;
  private rowRecords = new WeakMap<AnyRow, RowRecord>();
  private isRowNewsQueued = false;
  private unpainted = new Map<Element, { since: number; isTurnHeader: boolean }>();
  private unpaintedInView = new Set<Element>();
  private unpaintedWatch: { headers: IntersectionObserver; rest: IntersectionObserver } | undefined;
  private heldNoteTimer: ReturnType<typeof setTimeout> | undefined;
  private rowAsksOut = 0;
  private rowAskLine: RowAsk[] = [];
  private rowsMeasuredAt = 0;
  private isRowAskFillQueued = false;
  private seenPushes = new Set<string>();
  private shownSites = new Set<string>();
  private openedPanes = new Set<string>();
  private toastTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private stopWatching: () => void;
  private stopWatchingNames: () => void;
  private lastInput = { at: 0, isInStack: false };

  constructor(private readonly host: EngineHost) {
    this.available = host.createSignal(false);
    this.statuses = host.createSignal<Array<{ plugin: string; text: string }>>([]);
    this.toasts = host.createSignal<Array<{ id: string; plugin: string; text: string }>>([]);
    this.roster = host.createSignal<Record<string, any> | null>(null);
    this.epoch = host.createSignal(0);
    this.instanceEpochs = host.createSignal(new Map<string, number>());
    this.hookedNews = host.createSignal(0);
    this.shownCallNews = host.createSignal(0);
    this.standingNews = host.createSignal(0);
    this.rowNews = host.createSignal(0);
    this.heldNotePlace = host.createSignal<Element | null>(null);
    this.logRows = new LogRowStore(host.metaRow);

    // 原 constructor 的第一个 xn：随 channelId/served 变化重挂载
    this.stopWatching = createEffect(() => {
      const channel = track(host.channelId);
      const served = track(host.served);
      if (
        !(
          channel !== undefined &&
          channel === this.attachedChannel &&
          served !== false
        )
      ) {
        this.reset();
        if (served === false) host.removeLogRows();
        if (channel !== undefined && served === true) void this.attach(channel);
        else if (channel !== undefined && served === undefined) void this.askWhetherServed(channel);
      }
      if (served === false) {
        this.rowRecords = new WeakMap();
        this.shownCalls.clear();
        this.tellRowNews();
      }
      this.takeNames(host.named.peek());
      // 原 xn 的清理函数：退订 answerPromptAsks
      const liveChannel = host.channelId.peek();
      if (liveChannel === undefined) return;
      return host.answerPromptAsks(liveChannel, (ask: AnyRow) => this.answerPromptAsk(ask));
    });
    // 原 constructor 的第二个 xn：named 变化 → 同步挂钩状态
    this.stopWatchingNames = createEffect(() => {
      const named = track(host.named);
      this.takeNames(named);
    });
  }

  dispose(): void {
    this.stopWatching();
    this.stopWatchingNames();
    this.reset();
    clearTimeout(this.engineTimer);
    this.unpaintedWatch?.headers.disconnect();
    this.unpaintedWatch?.rest.disconnect();
    this.unpaintedWatch = undefined;
    this.unpainted.clear();
    this.unpaintedInView.clear();
    this.tellHeldNote();
  }

  /** 是否在视口内（stage 可见性） */
  setShown(shown: boolean): void {
    if (shown === this.isShown) return;
    this.isShown = shown;
    const channel = this.host.channelId.peek();
    if (channel === undefined) return;
    if (shown) void this.askWhetherServed(channel);
    else void this.host.request({ type: "engine_ui_detach" }).catch(() => undefined);
  }

  /* ── 推送（原 acceptPush） ── */
  acceptPush(push: AnyRow): void {
    if (this.heldPushes !== undefined) {
      this.heldPushes.push(push);
      return;
    }
    if ((push.kind === "toast" || push.kind === "log") && push.uuid !== "" && this.isRepeat(push.uuid)) return;
    switch (push.kind) {
      case "toast":
        this.showToast(push.uuid, push.plugin, push.text, push.timeoutMs);
        break;
      case "status":
        this.setStatus(push.plugin, push.text);
        break;
      case "log":
        this.pendingLogRows.push({ plugin: normalizePluginName(push.plugin), text: sanitizePluginText(push.text, LOG_TEXT_MAX) });
        if (this.logRowTimer === undefined) this.flushLogRows();
        break;
      case "invalidate":
        this.invalidate(push.instances?.map((i: AnyRow) => `${i.component}:${i.instanceId}`));
        break;
      case "panes":
        this.takeRoster(push.roster);
        break;
      case "scroll":
      case "focus":
        break;
    }
  }

  flushLogRows(): void {
    if (this.pendingLogRows.length === 0) return;
    const rows = this.pendingLogRows;
    this.pendingLogRows = [];
    clearTimeout(this.logRowTimer);
    this.logRowTimer = setTimeout(() => this.endLogRowWait(), LOG_FLUSH_DELAY);
    this.host.insertLogRows(rows);
  }

  endLogRowWait(): void {
    this.logRowTimer = undefined;
    this.flushLogRows();
  }

  epochFor(component: string, instanceId: string): string {
    const instanceEpoch = this.instanceEpochs.value.get(`${component}:${instanceId}`);
    return `${this.epoch.value}:${instanceEpoch ?? 0}`;
  }

  /** 行级渲染请求（原 render：测距排队 + 并发上限 + 世代守卫） */
  async render(
    request: EngineRenderRequest,
    isStillWanted: () => boolean = () => true,
    distance: () => number = () => 0,
  ): Promise<AnyRow | undefined> {
    if (PANEL_COMPONENTS.has(request.component)) return this.ask(request, isStillWanted);
    const generation = this.generation;
    this.rowAskCount += 1;
    this.lastRowAsk.set(`${request.component}:${request.instanceId}`, this.rowAskCount);
    await new Promise<void>((resolve) => {
      this.rowAskLine.push({ wake: resolve, distance, measured: undefined });
      if (!this.isRowAskFillQueued) {
        this.isRowAskFillQueued = true;
        queueMicrotask(() => this.fillRowAsks());
      }
    });
    try {
      return this.generation === generation && isStillWanted() ? await this.ask(request, isStillWanted) : undefined;
    } finally {
      if (this.generation === generation) {
        this.rowAsksOut -= 1;
        this.fillRowAsks();
      }
    }
  }

  private fillRowAsks(): void {
    this.isRowAskFillQueued = false;
    if (this.rowAsksOut >= ROW_ASK_CONCURRENCY || this.rowAskLine.length === 0) return;
    const isStale = Date.now() - this.rowsMeasuredAt >= ROW_MEASURE_WINDOW;
    if (isStale) this.rowsMeasuredAt = Date.now();
    for (const slot of this.rowAskLine) if (isStale || slot.measured === undefined) slot.measured = slot.distance();
    while (this.rowAsksOut < ROW_ASK_CONCURRENCY && this.rowAskLine.length > 0) {
      let best = 0;
      for (const [index, slot] of this.rowAskLine.entries()) {
        if ((slot.measured as number) < (this.rowAskLine[best].measured as number)) best = index;
      }
      this.rowAsksOut += 1;
      this.rowAskLine.splice(best, 1)[0].wake();
    }
  }

  private async ask(request: EngineRenderRequest, isStillWanted: () => boolean): Promise<AnyRow | undefined> {
    const { component } = request;
    const siteKey = `${component}:${request.instanceId}`;
    if (!this.available.peek()) return undefined;
    if (this.unhooked.has(component)) {
      this.unanswered.add(siteKey);
      return undefined;
    }
    this.unanswered.delete(siteKey);
    let probe = this.probes.get(component);
    while (probe !== undefined) {
      const settled = await probe;
      if (!isStillWanted() || !this.available.peek()) return undefined;
      if (this.unhooked.has(component)) {
        this.unanswered.add(siteKey);
        return undefined;
      }
      probe = settled ? undefined : this.probes.get(component);
    }
    const invalidations = this.invalidations;
    const generation = this.generation;
    const pending = this.host
      .request({ type: "engine_ui_render", ...request })
      .catch(() => undefined) as Promise<AnyRow | undefined>;
    if (!this.hooked.has(component) && !this.probes.has(component)) {
      const tracking = pending.then((response) => response !== undefined);
      this.probes.set(component, tracking);
      void tracking.finally(() => {
        if (this.probes.get(component) === tracking) this.probes.delete(component);
      });
    }
    const isRowAsk = !PANEL_COMPONENTS.has(component);
    const overdueTimer = isRowAsk ? setTimeout(() => this.noteOverdue(generation), ROW_ASK_TIMEOUT) : undefined;
    const response = await pending;
    clearTimeout(overdueTimer);
    if (this.generation !== generation) return undefined;
    const factsBefore = this.standingFactsOf(component, siteKey);
    if (response === undefined) this.unanswered.add(siteKey);
    else this.unanswered.delete(siteKey);
    if (this.invalidations === invalidations) {
      if (response !== undefined) this.probeMisses.delete(component);
      else if (!this.hooked.has(component)) {
        const misses = (this.probeMisses.get(component) ?? 0) + 1;
        this.probeMisses.set(component, misses);
        if (misses >= PROBE_MISS_LIMIT) this.unhooked.add(component);
      }
    }
    if (response?.hooked === true) {
      if (this.unhooked.delete(component), !this.hooked.has(component)) {
        this.hooked.add(component);
        this.hookedNews.value += 1;
        const waiting = [...this.unanswered].filter((key) => key.startsWith(`${component}:`));
        if (waiting.length > 0) {
          for (const key of waiting) this.unanswered.delete(key);
          this.askAgain(waiting);
        }
      }
    } else if (response !== undefined) {
      if (this.hooked.delete(component)) this.hookedNews.value += 1;
      if (this.invalidations === invalidations) this.unhooked.add(component);
      else if (isRowAsk) this.askAgain([siteKey]);
    }
    if (this.standingFactsOf(component, siteKey) !== factsBefore) this.tellStandingNews();
    return response;
  }

  private noteOverdue(generation: number): void {
    if (this.generation !== generation) return;
    this.rowAsksGivenUpTo = this.rowAskCount;
    this.tellStandingNews();
  }

  /** 行站姿：free（自绘）/ held（引擎占用，需挂载）/ released（引擎已放手） */
  rowStanding(component: string, instanceId: string): "free" | "held" | "released" {
    void this.standingNews.value;
    const taken = this.isTakenAsHooked(component);
    if (this.host.served.value === false || taken === false) return "free";
    const siteKey = `${component}:${instanceId}`;
    const isWaiting = this.available.value
      ? !this.unanswered.has(siteKey)
      : this.host.channelId.value !== undefined && !this.isEngineOverdue;
    return (this.lastRowAsk.get(siteKey) ?? Number.POSITIVE_INFINITY) <= this.rowAsksGivenUpTo
      ? "released"
      : isWaiting
        ? "held"
        : taken === true
          ? "released"
          : "free";
  }

  /* ── 未绘制站点（原 holdUnpainted / watchHeldPlaces） ── */
  holdUnpainted(element: Element, isTurnHeader: boolean): () => void {
    this.unpainted.set(element, { since: Date.now(), isTurnHeader });
    this.unpaintedWatch?.[isTurnHeader ? "headers" : "rest"].observe(element);
    return () => {
      this.unpainted.delete(element);
      this.unpaintedWatch?.[isTurnHeader ? "headers" : "rest"].unobserve(element);
      if (this.unpaintedInView.delete(element)) this.tellHeldNote();
    };
  }

  watchHeldPlaces(root: Element): () => void {
    const watch = {
      headers: this.watchHeldPlacesIn(root, "-1px 0px 0px", true),
      rest: this.watchHeldPlacesIn(root, `-${HELD_HEADER_MARGIN}px 0px -${HELD_REST_MARGIN}px`, false),
    };
    this.unpaintedWatch?.headers.disconnect();
    this.unpaintedWatch?.rest.disconnect();
    this.unpaintedWatch = watch;
    for (const [element, { isTurnHeader }] of this.unpainted) watch[isTurnHeader ? "headers" : "rest"].observe(element);
    return () => {
      watch.headers.disconnect();
      watch.rest.disconnect();
      if (this.unpaintedWatch === watch) {
        this.unpaintedWatch = undefined;
        this.unpaintedInView.clear();
        this.tellHeldNote();
      }
    };
  }

  private watchHeldPlacesIn(
    root: Element,
    rootMargin: string,
    requireFullVisibility: boolean,
  ): IntersectionObserver {
    return new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting, intersectionRatio } of entries) {
          if (isIntersecting && (!requireFullVisibility || intersectionRatio >= 1) && this.unpainted.has(target)) {
            this.unpaintedInView.add(target);
          } else this.unpaintedInView.delete(target);
        }
        this.tellHeldNote();
      },
      { root, rootMargin, threshold: requireFullVisibility ? 1 : 0 },
    );
  }

  /* ── 行记录（原 noteRow / rowAnswerOf / rowAsShown / rowFromPlugins） ── */
  noteRow(row: AnyRow, answer: string | undefined, shown: AnyRow | undefined, theirs: unknown): void {
    const record = this.rowRecords.get(row);
    if (record === undefined && answer === undefined && shown === row) return;
    const isNews = record?.shown !== shown || record?.theirs !== theirs;
    this.rowRecords.set(row, { answer, shown, theirs });
    if (isNews && !this.isRowNewsQueued) {
      this.isRowNewsQueued = true;
      queueMicrotask(() => this.tellRowNews());
    }
  }

  rowAnswerOf(row: AnyRow): string | undefined {
    return this.rowRecords.get(row)?.answer;
  }

  /** 该行是否有引擎绘制的内容（无 → undefined，回退自绘） */
  rowAsShown(row: AnyRow): AnyRow | undefined {
    void this.rowNews.value;
    const shown = this.rowRecords.get(row)?.shown;
    if (shown !== undefined) return shown;
    const site = siteOfRow(row);
    return site !== undefined && this.rowStanding(site, "") === "held" ? undefined : row;
  }

  rowFromPlugins(row: AnyRow): { plugins: string[]; words: string } | undefined {
    void this.rowNews.value;
    const plugin = this.available.value ? row.commandPlugin : undefined;
    if (plugin === undefined) return this.rowRecords.get(row)?.theirs as { plugins: string[]; words: string } | undefined;
    return { plugins: [plugin], words: stripPluginPrefix(textOfRow(row), plugin) };
  }

  isUnhooked(component: string): boolean {
    return this.unhooked.has(component);
  }

  noteShownCall(instanceId: string, call: unknown): void {
    if (this.shownCalls.get(instanceId) !== call) {
      this.shownCalls.set(instanceId, call);
      this.shownCallNews.value += 1;
    }
  }

  /** ToolUse 行的引擎接管状态：undefined=自绘，null=等待引擎，其余=引擎绘制 */
  shownCallOf(instanceId: string): unknown {
    void this.shownCallNews.value;
    const standing = this.rowStanding("ToolUse", instanceId);
    const call = standing !== "free" ? this.shownCalls.get(instanceId) : undefined;
    return call === undefined && standing === "held" ? null : call;
  }

  noteUnoffered(component: string): void {
    if (this.unofferedNoted.has(component)) return;
    this.unofferedNoted.add(component);
    console.warn(`Claude Code Mods: no hook is offered ${component}`);
  }

  isHooked(component: string): boolean {
    void this.hookedNews.value;
    return this.hooked.has(component);
  }

  mayAsk(component: string, instanceId: string): boolean {
    void this.epochFor(component, instanceId);
    return !this.unhooked.has(component);
  }

  get lastMeasuredViewport(): typeof this.viewport {
    return this.viewport;
  }

  /** 每条 assistant 回复的起始行集合（引擎用它给回复挂站点） */
  replyStartsOf(messages: AnyRow[]): Set<AnyRow> {
    if (this.replyStartsCache?.messages === messages) return this.replyStartsCache.starts;
    const starts = new Set<AnyRow>();
    let isNewTurn = true;
    for (const row of messages) {
      if (isHumanPromptRow(row)) isNewTurn = true;
      else if (isNewTurn && isAssistantTextRow(row) && parentToolId(row) == null) {
        starts.add(row);
        isNewTurn = false;
      }
    }
    this.replyStartsCache = { messages, starts };
    return starts;
  }

  resize(viewport: { columns: number; rows: number; isFullscreen?: boolean }): void {
    if (
      viewport.columns === this.viewport.columns &&
      viewport.rows === this.viewport.rows &&
      viewport.isFullscreen === this.viewport.isFullscreen
    )
      return;
    this.viewport = viewport;
    clearTimeout(this.resizeTimer);
    this.resizeTimer = setTimeout(() => this.reattachResized(), RESIZE_DEBOUNCE);
  }

  retryAttach(channel: string, generation: number): void {
    if (this.generation === generation && this.attachedChannel === undefined && !this.isAttaching) void this.attach(channel, true);
  }

  reattachResized(): void {
    if (this.attachedChannel !== undefined && !this.isAttaching) void this.attach(this.attachedChannel);
  }

  composerText(): string | undefined {
    return this.composer?.read().text;
  }

  noteShown(site: string): void {
    if (this.shownSites.has(site)) return;
    this.shownSites.add(site);
    this.host.logEvent("mods_surface_shown", { site });
  }

  press(target: { component: string; instanceId: string }, click: EnginePress): void {
    this.host.logEvent("mods_surface_press", { site: target.component });
    void this.host
      .request({
        type: "engine_ui_press",
        plugin: click.plugin,
        handle: click.handle,
        ...(click.key !== undefined && { key: click.key }),
        ...(click.href !== undefined && { href: click.href }),
      })
      .then((response) => {
        if (!response?.handled) this.invalidate([`${target.component}:${target.instanceId}`]);
      })
      .catch(() => undefined);
  }

  input(
    target: { component: string; instanceId: string },
    field: { plugin: string; handle: number; key?: string },
    kind: string,
    value: string,
  ): Promise<boolean> {
    if (kind === "submit") this.host.logEvent("mods_surface_input_submit", { site: target.component });
    return this.host
      .request({
        type: "engine_ui_input",
        plugin: field.plugin,
        handle: field.handle,
        kind,
        value,
        key: field.key,
        component: target.component,
        instanceId: target.instanceId,
      })
      .then((response) => {
        this.afterValue(target, response);
        return Boolean(response?.handled);
      })
      .catch(() => false);
  }

  select(
    target: { component: string; instanceId: string },
    field: { plugin: string; handle: number; key?: string },
    value: unknown,
  ): void {
    this.host.logEvent("mods_surface_select", { site: target.component });
    void this.host
      .request({
        type: "engine_ui_select",
        plugin: field.plugin,
        handle: field.handle,
        value,
        key: field.key,
        component: target.component,
        instanceId: target.instanceId,
      })
      .then((response) => this.afterValue(target, response))
      .catch(() => undefined);
  }

  async paneAction(action: string, id: string | undefined): Promise<void> {
    const response = await this.host.request({ type: "engine_ui_pane_action", action, id }).catch(() => undefined);
    const roster = this.roster.peek();
    if (response === undefined || roster === null) return;
    this.takeRoster({
      ...roster,
      panes: action === "close" && response.closed === true ? roster.panes.filter((pane: AnyRow) => pane.id !== id) : roster.panes,
      shownId:
        response.shownId !== undefined
          ? response.shownId
          : action === "close" && response.closed === true && roster.shownId === id
            ? null
            : roster.shownId,
      focusedId: response.focusedId !== undefined ? response.focusedId : roster.focusedId,
      focusRequestedId: action === "focus" ? null : roster.focusRequestedId,
    });
  }

  dismissToast(id: string): void {
    clearTimeout(this.toastTimers.get(id));
    this.toastTimers.delete(id);
    this.toasts.value = this.toasts.peek().filter((toast) => toast.id !== id);
  }

  noteInput(isInStack: boolean): void {
    this.lastInput = { at: Date.now(), isInStack };
    this.host.noteInput(isInStack);
  }

  isHoldingCards(): boolean {
    return this.host.isHoldingCards();
  }

  noteKeyOnPage(): void {
    if (Date.now() - this.lastInput.at < 1500) this.noteInput(this.lastInput.isInStack);
  }

  setComposer(composer: EngineComposer | undefined): void {
    this.composer = composer;
  }

  /** engine_prompt_ask 应答（原 answerPromptAsk） */
  answerPromptAsk(ask: AnyRow): AnyRow {
    const composer = this.composer;
    const reply: AnyRow = { type: "engine_prompt_ask_response" };
    if (composer === undefined || !this.available.peek())
      return ask.kind === "read" ? reply : { ...reply, ...(ask.kind === "fill" ? { filled: false } : { shown: false }) };
    switch (ask.kind) {
      case "read":
        return { ...reply, ...composer.read() };
      case "fill": {
        if (!composer.isWritable() || this.host.isCardDue()) return { ...reply, filled: false };
        const current = composer.read();
        const next =
          ask.mode === "replace"
            ? ask.text
            : ask.mode === "append"
              ? current.text + ask.text
              : current.text.slice(0, current.cursor) + ask.text + current.text.slice(current.cursor);
        composer.write(next);
        return { ...reply, filled: true };
      }
      case "suggest":
        return { ...reply, shown: false };
      default:
        return reply;
    }
  }

  async askWhetherServed(channel: string): Promise<void> {
    const generation = this.generation;
    this.heldPushes ??= [];
    const state = await this.host.request({ type: "engine_ui_state" }).catch(() => undefined);
    if (this.generation !== generation) return;
    if (state?.available === true) {
      this.takeNames(state.hooked);
      await this.attach(channel);
      return;
    }
    this.releaseHeldPushes();
  }

  async attach(channel: string, isRetry = false): Promise<void> {
    if (!this.isShown) {
      this.releaseHeldPushes();
      return;
    }
    const generation = this.generation;
    const viewport = this.viewport;
    clearTimeout(this.resizeTimer);
    this.isAttaching = true;
    this.heldPushes ??= [];
    const response = await this.host
      .request({ type: "engine_ui_attach", viewport })
      .catch(() => undefined);
    if (this.generation !== generation) return;
    this.isAttaching = false;
    if (response !== undefined) {
      this.attachedChannel = channel;
      this.available.value = true;
      this.applySnapshot(response.snapshot);
    }
    this.releaseHeldPushes();
    if (response === undefined) {
      if (!isRetry && this.attachedChannel === undefined)
        setTimeout(() => this.retryAttach(channel, generation), ATTACH_RETRY_DELAY);
      return;
    }
    if (this.viewport !== viewport) void this.attach(channel);
    if (response.snapshot?.panes === undefined) {
      const panes = await this.host.request({ type: "engine_ui_panes" }).catch(() => undefined);
      if (panes !== undefined && this.generation === generation) this.takeRoster(panes.roster);
    }
  }

  /** 宿主通告的挂钩站点名 → 同步 hooked/unhooked */
  takeNames(names: string[] | undefined): void {
    if (names === undefined) return;
    for (const site of TRACKED_SITES) {
      const isHooked = names.includes(site);
      (isHooked ? this.hooked : this.unhooked).add(site);
      (isHooked ? this.unhooked : this.hooked).delete(site);
    }
    this.tellStandingNews();
  }

  isTakenAsHooked(component: string): boolean | undefined {
    if (this.unhooked.has(component) || this.hooked.has(component)) return this.hooked.has(component);
    const named = this.host.named.value ?? this.host.kept.value;
    if (named === undefined || (named === "off" && this.host.served.value === true)) return undefined;
    return named !== "off" && (named as string[]).includes(component);
  }

  private standingFactsOf(component: string, siteKey: string): string {
    return [this.hooked.has(component), this.unhooked.has(component), this.unanswered.has(siteKey)].join();
  }

  private tellStandingNews(): void {
    this.standingNews.value = this.standingNews.peek() + 1;
  }

  /**
   * 原 tellHeldNote：在「已进入视口但尚未绘制」的站点里选出 DOM 序最靠前的一个，
   * 作为「引擎正在生成」的提示锚点；全部尚未进视口时按最早入场时间延迟重算。
   */
  private tellHeldNote(): void {
    clearTimeout(this.heldNoteTimer);
    const held = this.heldNotePlace.peek();
    if (held === null) {
      let earliest = Number.POSITIVE_INFINITY;
      for (const element of this.unpaintedInView) earliest = Math.min(earliest, this.unpainted.get(element)?.since ?? Number.POSITIVE_INFINITY);
      const wait = earliest + HELD_NOTE_DELAY - Date.now();
      if (wait > 0) {
        if (wait !== Number.POSITIVE_INFINITY) this.heldNoteTimer = setTimeout(() => this.tellHeldNote(), wait);
        return;
      }
    } else if (this.unpaintedInView.has(held)) return;
    let first: Element | null = null;
    for (const element of this.unpaintedInView) {
      if (first === null || element.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) first = element;
    }
    this.heldNotePlace.value = first;
  }

  private tellRowNews(): void {
    this.isRowNewsQueued = false;
    this.rowNews.value = this.rowNews.peek() + 1;
  }

  /** 引擎开始工作时启动空闲计时（超时 → endEngineWait） */
  awaitEngine(): void {
    this.isEngineOverdue = false;
    clearTimeout(this.engineTimer);
    if (this.host.channelId.peek() !== undefined && this.host.served.peek() !== false)
      this.engineTimer = setTimeout(() => this.endEngineWait(), ENGINE_IDLE_TIMEOUT);
  }

  endEngineWait(): void {
    this.isEngineOverdue = true;
    this.tellStandingNews();
  }

  private releaseHeldPushes(): void {
    const queued = this.heldPushes ?? [];
    this.heldPushes = undefined;
    for (const push of queued) this.acceptPush(push);
  }

  private applySnapshot(snapshot: AnyRow | undefined): void {
    if (snapshot === undefined) return;
    for (const status of snapshot.statuses ?? []) this.setStatus(status.plugin, status.text);
    for (const toast of snapshot.toasts ?? []) this.acceptPush(toast);
    if (snapshot.panes !== undefined) this.takeRoster(snapshot.panes);
  }

  reset(): void {
    for (const timer of this.toastTimers.values()) clearTimeout(timer);
    this.toastTimers.clear();
    clearTimeout(this.resizeTimer);
    this.flushLogRows();
    clearTimeout(this.logRowTimer);
    this.logRowTimer = undefined;
    this.unhooked.clear();
    this.hooked.clear();
    this.hookedNews.value += 1;
    this.probes.clear();
    this.unanswered.clear();
    this.probeMisses.clear();
    this.lastRowAsk.clear();
    this.awaitEngine();
    this.generation += 1;
    this.rowAsksOut = 0;
    for (const slot of this.rowAskLine.splice(0)) slot.wake();
    this.heldPushes = undefined;
    this.attachedChannel = undefined;
    this.isAttaching = false;
    this.available.value = false;
    this.statuses.value = [];
    this.toasts.value = [];
    this.roster.value = null;
  }

  private afterValue(target: { component: string; instanceId: string }, response: AnyRow | undefined): void {
    if (!response?.handled) this.invalidate([`${target.component}:${target.instanceId}`]);
  }

  /** 失效：无 key → 全局 epoch+1；有 key → 逐实例 epoch+1 */
  invalidate(keys: string[] | undefined): void {
    this.invalidations += 1;
    if (this.unhooked.size > 0) {
      this.unhooked.clear();
      this.tellStandingNews();
    }
    this.probeMisses.clear();
    if (keys === undefined) {
      this.epoch.value = this.epoch.peek() + 1;
      return;
    }
    this.askAgain(keys);
  }

  askAgain(keys: string[]): void {
    const next = new Map(this.instanceEpochs.peek());
    for (const key of keys) next.set(key, (next.get(key) ?? 0) + 1);
    this.instanceEpochs.value = next;
  }

  isRepeat(uuid: string): boolean {
    if (this.seenPushes.has(uuid)) return true;
    if (this.seenPushes.size >= SEEN_PUSH_CAP) {
      const oldest = this.seenPushes.values().next().value;
      if (oldest !== undefined) this.seenPushes.delete(oldest);
    }
    this.seenPushes.add(uuid);
    return false;
  }

  showToast(uuid: string, plugin: string, text: string, timeoutMs: number | undefined): void {
    const id = uuid === "" ? globalThis.crypto.randomUUID() : uuid;
    const toast = { id, plugin: sanitizePluginText(plugin, PLUGIN_TEXT_MAX), text: sanitizePluginText(text, TOAST_TEXT_MAX) };
    const kept = this.toasts.peek().slice(-(TOAST_LIMIT - 1));
    for (const existing of this.toasts.peek()) if (!kept.includes(existing)) this.dismissToast(existing.id);
    this.toasts.value = [...kept, toast];
    this.toastTimers.set(
      id,
      setTimeout(() => this.dismissToast(id), toastTimeout(timeoutMs)),
    );
    this.host.logEvent("mods_toast_shown", {});
  }

  setStatus(plugin: string, text: string | null): void {
    const name = sanitizePluginText(plugin, PLUGIN_TEXT_MAX);
    const kept = this.statuses.peek().filter((status) => status.plugin !== name);
    this.statuses.value = text === null || text === "" ? kept : [...kept, { plugin: name, text: sanitizePluginText(text, PLUGIN_TEXT_MAX) }];
  }

  takeRoster(roster: AnyRow): void {
    for (const pane of roster.panes ?? []) {
      if (!this.openedPanes.has(pane.id)) {
        this.openedPanes.add(pane.id);
        this.host.logEvent("mods_pane_opened", {});
      }
    }
    this.roster.value = {
      ...roster,
      panes: (roster.panes ?? []).map((pane: AnyRow) => ({ ...pane, title: sanitizePluginText(pane.title, PLUGIN_TEXT_MAX) })),
    };
  }
}

/** 原 qQt：toast 超时归一（非有限/非正 → 默认 4000ms，上限 60s） */
export function toastTimeout(timeoutMs: number | undefined): number {
  return Number.isFinite(timeoutMs) && (timeoutMs as number) > 0
    ? Math.min(Math.round(timeoutMs as number), TOAST_MAX_MS)
    : DEFAULT_TOAST_MS;
}

/* ── 帧解析（原 mQt / wKe / bKe @3722485-3724300） ─────────────────── */

const str = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const num = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** 只允许带滚动/焦点语义的站点（原 gKe） */
const SCROLLABLE_SITES = new Set(["AbovePrompt", "Pane"]);

/** 原 fQt：焦点目标 {plugin,key} */
function focusTarget(frame: AnyRow): { plugin: string; key: string } | null {
  if (typeof frame !== "object" || frame === null) return null;
  const plugin = str(frame.plugin);
  const key = str(frame.key);
  return plugin === undefined || key === undefined ? null : { plugin, key };
}

/** 原 mQt：面板栈（roster）归一 */
export function parseRoster(frame: AnyRow): AnyRow | undefined {
  if (typeof frame !== "object" || frame === null) return undefined;
  if (!Array.isArray(frame.panes)) return undefined;
  const panes: AnyRow[] = [];
  for (const raw of frame.panes) {
    if (typeof raw !== "object" || raw === null) continue;
    const id = str(raw.id);
    const plugin = str(raw.plugin);
    if (id === undefined || plugin === undefined) continue;
    panes.push({
      id,
      plugin,
      title: str(raw.title) ?? id,
      ...(raw.close_on_escape === true && { closeOnEscape: true }),
      ...(raw.hold_toasts === true && { holdToasts: true }),
      ...(str(raw.background_color) !== undefined && { backgroundColor: str(raw.background_color) }),
      ...(num(raw.rows) !== undefined && { rows: num(raw.rows) }),
      ...(num(raw.columns) !== undefined && { columns: num(raw.columns) }),
    });
  }
  return {
    panes,
    shownId: str(frame.shown_id) ?? null,
    focusedId: str(frame.focused_id) ?? null,
    focusRequestedId: str(frame.focus_requested_id) ?? null,
  };
}

/**
 * 原 wKe：从 CLI 帧里抽引擎推送（system/ui_*）。
 * 命中即返回 push 对象，调用方应消费该帧、不再走常规消息管道。
 */
export function parseEnginePush(frame: AnyRow): AnyRow | undefined {
  if (typeof frame !== "object" || frame === null) return undefined;
  if (frame.type !== "system" || typeof frame.subtype !== "string") return undefined;
  const uuid = str(frame.uuid) ?? "";
  switch (frame.subtype) {
    case "ui_toast": {
      const plugin = str(frame.plugin);
      const text = str(frame.text);
      if (plugin === undefined || text === undefined) return undefined;
      return { kind: "toast", uuid, plugin, text, timeoutMs: num(frame.timeout_ms) ?? DEFAULT_TOAST_MS };
    }
    case "ui_status": {
      const plugin = str(frame.plugin);
      if (plugin === undefined) return undefined;
      return { kind: "status", uuid, plugin, text: str(frame.text) ?? null };
    }
    case "ui_log": {
      const plugin = str(frame.plugin);
      const text = str(frame.text);
      if (plugin === undefined || text === undefined) return undefined;
      return { kind: "log", uuid, plugin, text };
    }
    case "ui_invalidate": {
      const instances = Array.isArray(frame.instances)
        ? frame.instances.flatMap((raw: AnyRow) => {
            if (typeof raw !== "object" || raw === null) return [];
            const surface = str(raw.surface);
            const component = str(raw.component);
            const instanceId = str(raw.instance_id);
            return surface === undefined || component === undefined || instanceId === undefined
              ? []
              : [{ surface, component, instanceId }];
          })
        : undefined;
      return { kind: "invalidate", uuid, ...(instances !== undefined && { instances }) };
    }
    case "ui_panes": {
      const roster = parseRoster(frame);
      return roster === undefined ? undefined : { kind: "panes", uuid, roster };
    }
    case "ui_scroll": {
      const clientId = str(frame.client_id);
      const instanceId = str(frame.instance_id);
      const offset = num(frame.offset);
      if (clientId === undefined || !SCROLLABLE_SITES.has(frame.component) || instanceId === undefined || offset === undefined)
        return undefined;
      return {
        kind: "scroll",
        uuid,
        clientId,
        component: frame.component,
        instanceId,
        offset,
        ...(typeof frame.follow_end === "boolean" && { followEnd: frame.follow_end }),
      };
    }
    case "ui_focus": {
      const clientId = str(frame.client_id);
      const instanceId = str(frame.instance_id);
      const element = focusTarget(frame);
      if (clientId === undefined || !SCROLLABLE_SITES.has(frame.component) || instanceId === undefined || element === null)
        return undefined;
      return { kind: "focus", uuid, clientId, component: frame.component, instanceId, element };
    }
    default:
      return undefined;
  }
}

/** 原 bKe：init/status/ui_invalidate 携带的「prompts 已筛过」标记 */
export function promptsScreenedOf(frame: AnyRow): boolean | undefined {
  if (typeof frame !== "object" || frame === null || frame.type !== "system") return undefined;
  switch (frame.subtype) {
    case "init":
      return undefined;
    case "status":
      return typeof frame.promptsScreened === "boolean" ? frame.promptsScreened : undefined;
    case "ui_invalidate":
      return frame.prompts_screened === true ? true : undefined;
    default:
      return undefined;
  }
}
