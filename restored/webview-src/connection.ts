/**
 * connection.ts —— webview ↔ 宿主消息层（原版 aAe/Connection/readMessages 的忠实移植）。
 *
 * 来源：webview/index.pretty.js
 *   - readMessages @179035（消息分发表，4334 字符逐 case 对齐）
 *   - sendRequest @179100 附近（outstandingRequests + channelId 信封）
 *   - processRequestInner @179350 附近（宿主→webview 反向请求 16 case 分发）
 *   - aAe @310086（acquireVsCodeApi 包装：update 合并 + value 读取）
 *   - B9（按通道的 push 流：async-iterable + enqueue/done/error）
 *
 * 信号：还原源未引入 @preact/signals —— 自带最小 ConnSignal（value/peek/set/
 * subscribe），供还原组件以 .value 消费（与原版读法一致）。
 */

/* ── 最小信号原语 ──────────────────────────────────────────────────────────── */

export class ConnSignal<T> {
  private listeners = new Set<(value: T) => void>();
  constructor(public value: T) {}
  peek(): T {
    return this.value;
  }
  set(next: T): void {
    this.value = next;
    for (const fn of [...this.listeners]) fn(next);
  }
  subscribe(fn: (value: T) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

/* ── 按通道 push 流（原版 B9：async-iterable + enqueue/done/error）────────── */

export class PushStream<T> implements AsyncIterable<T> {
  private queue: T[] = [];
  private resolvers: Array<{ resolve: (r: IteratorResult<T>) => void; reject: (e: Error) => void }> = [];
  private finished = false;
  private failure: Error | undefined;

  enqueue(item: T): void {
    if (this.finished) return;
    const next = this.resolvers.shift();
    if (next) next.resolve({ value: item, done: false });
    else this.queue.push(item);
  }
  done(): void {
    this.finished = true;
    for (const r of this.resolvers.splice(0)) r.resolve({ value: undefined as never, done: true });
  }
  error(e: Error): void {
    this.finished = true;
    this.failure = e;
    for (const r of this.resolvers.splice(0)) r.reject(e);
  }
  [Symbol.asyncIterator](): AsyncIterator<T> {
    return {
      next: async (): Promise<IteratorResult<T>> => {
        if (this.queue.length > 0) return { value: this.queue.shift()!, done: false };
        if (this.failure) throw this.failure;
        if (this.finished) return { value: undefined as never, done: true };
        return new Promise<IteratorResult<T>>((resolve, reject) => this.resolvers.push({ resolve, reject }));
      },
    };
  }
}

/* ── 事件发射器（原版 emit 模式：多播 + dispose）──────────────────────────── */

export class ConnEvent<T> {
  private listeners = new Set<(payload: T) => void>();
  emit(payload: T): void {
    for (const fn of [...this.listeners]) fn(payload);
  }
  subscribe(fn: (payload: T) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

/* ── 字体配置（原 UPe @3442364 / WPe=y0()+ZWt=12 @3442348 / YWt+YD @3442985-3443030）──
 *
 * font_configuration_changed 反向请求改写宿主建页注入的 style#claude-font-configuration
 * （restored/src/controller/panelController.ts:4075）的 5 个 CSS 变量;有变化即广播重算后
 * 的 --app-monospace-font-size 字号（原 WPe.emit(YD()) @3442906;monaco 侧 $V @3443156
 * 订阅 → updateOptions({fontSize})）。ModalDiffDialog.tsx:154 已有 WPe 的私有移植
 * （editorFontSizeSignal），桥接该信号归其文件所有者跟进。 */

/** 字号重算广播（原 WPe = y0() 事件发射器 @3442348） */
export const fontSizeRecalcEvents = new ConnEvent<number>();

/** 重读 --app-monospace-font-size,解析失败回退 12（原 YWt @3442985 + YD @3443012,ZWt=12 @3442348） */
export function readEditorFontSize(): number {
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue("--app-monospace-font-size");
  const parsed = /^(\d+(?:\.\d+)?)px$/.exec(raw.trim())?.[1];
  return Number(parsed) || 12;
}

/** 原 UPe @3442364:改写 style#claude-font-configuration 首条 CSSStyleRule 的
 *  5 个变量,有变化即广播字号重算。字段缺省时沿用原版模板串语义（如 "undefinedpx"） */
function applyFontConfiguration(fontConfig: Record<string, unknown>): void {
  const rule = (document.querySelector("style#claude-font-configuration") as HTMLStyleElement | null)?.sheet
    ?.cssRules[0];
  if (!(rule instanceof window.CSSStyleRule)) return;
  let changed = false;
  const editorFontFamily = fontConfig.editorFontFamily as string;
  const editorFontSize = fontConfig.editorFontSize as number;
  const editorFontWeight = fontConfig.editorFontWeight;
  const chatFontSize = fontConfig.chatFontSize as number;
  const chatFontFamily = fontConfig.chatFontFamily as string;
  for (const [prop, value] of Object.entries({
    "--vscode-editor-font-family": editorFontFamily,
    "--vscode-editor-font-size": `${editorFontSize}px`,
    "--vscode-editor-font-weight": String(editorFontWeight),
    "--vscode-chat-font-size": `${chatFontSize}px`,
    "--vscode-chat-font-family": chatFontFamily,
  })) {
    if (rule.style.getPropertyValue(prop).trim() !== value) {
      rule.style.setProperty(prop, value, rule.style.getPropertyPriority(prop));
      changed = true;
    }
  }
  if (changed) fontSizeRecalcEvents.emit(readEditorFontSize());
}

/* ── vscode api 包装（原版 aAe @310086）───────────────────────────────────── */

interface VsCodeApi {
  postMessage(msg: unknown): void;
  getState(): unknown;
  setState(state: unknown): unknown;
}

function acquireApi(): VsCodeApi {
  const provider = (window as unknown as { acquireVsCodeApi?: () => VsCodeApi }).acquireVsCodeApi;
  try {
    if (typeof provider === "function") return provider();
  } catch {
    /* 已被获取过或非 webview 环境 */
  }
  // 非 webview 环境（测试/独立预览）：空实现，UI 仍可渲染
  const store: Record<string, unknown> = {};
  return {
    postMessage: () => {},
    getState: () => store,
    setState: (s) => Object.assign(store, s),
  };
}

/* ── 反向请求处理器注册表 ──────────────────────────────────────────────────── */

export type ReverseRequestHandler = (
  request: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<unknown> | unknown;

/** 宿主→webview 反向请求类型（原版 processRequestInner 的 case 全集） */
export const REVERSE_REQUEST_TYPES = [
  "tool_permission_request",
  "user_dialog_request",
  "insert_at_mention",
  "selection_changed",
  "document_closed",
  "create_new_conversation",
  "activate_session",
  "toggle_dictation",
  "focus_last_message",
  "open_account_usage_dialog",
  "focus_input",
  "open_plugins_dialog",
  "visibility_changed",
  "auth_url",
  "gateway_question",
  "update_state",
  "font_configuration_changed", // 原 @3472153 → UPe 改写 style#claude-font-configuration 并广播字号重算
  "proactive_suggestions_update", // 原 @3472223 → proactiveSuggestionsByChannel 按信封 channelId 落值
  "engine_ui_state",
  "engine_surface_state",
  "engine_prompt_ask",
  "session_states_update",
  "session_archive_changed", // 原 @3472532 → store 效应 archive_sync 刷新侧栏
  "session_store_changed", // 原 @3472544 → store 效应 store_sync 刷新侧栏
  "active_session_totals_update",
  "panel_usage_update", // 原 @180211 panel_usage_update → BV（store 侧落 tv 信号）
  "engine_hooks_kept",
] as const;

/** 反向请求应答类型全集（原体 processRequestInner @180024-180294 回 response 信封的
 *  仅此 4 类：tool_permission_request @180033 / user_dialog_request @180039 /
 *  gateway_question @180126 / engine_prompt_ask @180270）。其余 case
 *  （engine_surface_state/update_state/visibility_changed/panel_usage_update/
 *  active_session_totals_update/session_groups_changed/selection_changed/...）为
 *  fire-and-forget 推送，处理不回信封——原体引擎面状态推送 harness 插桩实测零应答
 *  （第 44 轮），宿主 sendState 走 send 无 outstanding 簿记（cliBridgeManager.ts:3218）。
 *  此前无条件回 {} 信封 → "No handler for response with requestId" 噪声 + 线序偏离。 */
const REVERSE_RESPONSE_TYPES = new Set<string>([
  "tool_permission_request",
  "user_dialog_request",
  "gateway_question",
  "engine_prompt_ask",
] as const);

/** create_output_style 响应 result（原 @179959 读 .result；宿主
 *  cliBridgeManager.ts:6428 EEXIST→{kind:"exists"}、:6445
 *  {kind:"saved", filePath, availableStyles?}——Composer.tsx CreateOutputStyleResult
 *  同形状） */
export interface CreateOutputStyleResult {
  kind: "exists" | "saved";
  filePath?: string;
  availableStyles?: string[];
}

/* ── 连接类 ────────────────────────────────────────────────────────────────── */

export class PanelConnection {
  api: VsCodeApi;
  /** 连接状态（connected/disconnected） */
  state = new ConnSignal<"connected" | "disconnected">("disconnected");
  /** 按通道的 CLI 流 */
  streams = new Map<string, PushStream<unknown>>();
  /** 语音电平回调（原版 speechAudioLevelHandlers） */
  speechAudioLevelHandlers = new Map<string, (level: number) => void>();
  speechToTextStreams = new Map<string, PushStream<string>>();
  speechToTextStopHandlers = new Map<string, (reason: string) => void>();
  /** 出站请求 */
  outstandingRequests = new Map<
    string,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  incomingRequestControllers = new Map<string, AbortController>();
  /** 反向请求处理器（AppShell/组件通过 onReverseRequest 注册） */
  reverseHandlers = new Map<string, ReverseRequestHandler>();
  /** plan_comment 聚合（原版 planCommentsByChannel） */
  planCommentsByChannel = new ConnSignal<Map<string, unknown[]>>(new Map());
  /** 反向事件（原版 event emitter 族——还原组件按需订阅） */
  atMentionEvents = new ConnEvent<string>();
  selectionChangedEvents = new ConnEvent<unknown>();
  documentClosedEvents = new ConnEvent<{ filePath: string; uri: unknown }>();
  createNewConversationEvents = new ConnEvent<void>();
  activateSessionEvents = new ConnEvent<{ sessionId: string; initialPrompt?: string }>();
  toggleDictationSignal = new ConnEvent<void>();
  focusLastMessageSignal = new ConnEvent<void>();
  openPluginsDialogEvents = new ConnEvent<{ pluginName?: string; marketplaceSource?: string }>();
  userDialogResolved = new ConnEvent<{ channelId: string; dialogKind: string; payload: unknown; result: unknown }>();
  /* ── 引擎面板（Mods）状态面（原 @3443382 engineSurfaceServed/engineHooksNamed/engineHooksKept） ── */
  engineSurfaceServed = new ConnSignal<Map<string, boolean | undefined>>(new Map());
  engineHooksNamed = new ConnSignal<Map<string, string[] | undefined>>(new Map());
  engineHooksKept = new ConnSignal<string | boolean | undefined>(undefined);
  /** 按通道的 engine_prompt_ask 应答器（原 enginePromptAnswerers） */
  enginePromptAnswerers = new Map<string, (ask: Record<string, unknown>) => Record<string, unknown>>();
  fileUpdated = new ConnEvent<{ file?: string; [key: string]: unknown }>();
  /** 状态面（update_state 推送落点——AppShell/组件以 .value 消费） */
  config = new ConnSignal<Record<string, unknown> | undefined>(undefined);
  claudeConfig = new ConnSignal<Record<string, unknown> | undefined>(undefined);
  /** update_state 携带的 CLI config（原版 @180150 经 XWt 合并进 claudeConfig 的载荷） */
  pushedClaudeConfig = new ConnSignal<Record<string, unknown> | undefined>(undefined);
  authStatus = new ConnSignal<Record<string, unknown> | null>(null);
  /** AWS 认证进行中（原 @3445517 awsAuthInProgress=Le(void 0);io_message auth_status
   *  帧 @3447390 isAuthenticating 真值→{output,error} 否则清空;store 会话镜像归批次 X） */
  awsAuthInProgress = new ConnSignal<{ output: unknown; error: unknown } | undefined>(undefined);
  /** update_state 按通道镜像的三 MCP 状态（原 @3445869 chromeMcpStateByChannel=
   *  Le(new Map);debugger/jupyter 同型;update_state @3470502/@3470687/@3470880 按
   *  信封 channelId 写;store 侧 Bn 按通道派生归批次 X） */
  chromeMcpStateByChannel = new ConnSignal<Map<string, Record<string, unknown>>>(new Map());
  debuggerMcpStateByChannel = new ConnSignal<Map<string, Record<string, unknown>>>(new Map());
  jupyterMcpStateByChannel = new ConnSignal<Map<string, Record<string, unknown>>>(new Map());
  /** proactive_suggestions_update 按通道镜像（原 @3445827
   *  proactiveSuggestionsByChannel=Le(new Map)；case @3472223 按信封 channelId 写；
   *  store 侧按通道派生归批次 X） */
  proactiveSuggestionsByChannel = new ConnSignal<Map<string, unknown[]>>(new Map());
  /** session_states_update 六信号（原 @3446186 sessionStates=Le([])、@3446266
   *  activeSessionId、@3446293 openSessionIds、@3446319 unreadSessionKeys、
   *  @3446348 liveElsewhereSessions、@3446381 sidebarSessionIds;消费面 store 侧栏
   *  效果归批次 X） */
  sessionStates = new ConnSignal<Record<string, unknown>[] | undefined>([]);
  activeSessionId = new ConnSignal<string | undefined>(undefined);
  openSessionIds = new ConnSignal<string[] | undefined>(undefined);
  unreadSessionKeys = new ConnSignal<string[] | undefined>(undefined);
  liveElsewhereSessions = new ConnSignal<Record<string, unknown>[] | undefined>(undefined);
  sidebarSessionIds = new ConnSignal<string[] | undefined>(undefined);
  isVisible = new ConnSignal<boolean>(true);
  fromHost: AsyncIterable<Record<string, unknown>>;
  private fromHostQueue: Record<string, unknown>[] = [];
  private fromHostResolvers: Array<(r: IteratorResult<Record<string, unknown>>) => void> = [];
  private hostClosed = false;
  opened: Promise<unknown>;

  constructor() {
    this.api = acquireApi();
    // 原 @310445:webview 连接构造即 connected——fileOpener.openContent 的
    // 无连接分支(原 @270027)以本信号为状态面
    this.state.value = "connected";
    // 原版：window message → from-extension 过滤 → fromHost 队列
    window.addEventListener("message", (l: MessageEvent) => {
      const data = l.data as { type?: string; message?: unknown } | null;
      if (data && data.type === "from-extension" && data.message !== undefined) {
        this.enqueueFromHost(data.message as Record<string, unknown>);
      }
    });
    const self = this;
    this.fromHost = {
      [Symbol.asyncIterator](): AsyncIterator<Record<string, unknown>> {
        return {
          next: async (): Promise<IteratorResult<Record<string, unknown>>> => {
            if (self.fromHostQueue.length > 0) return { value: self.fromHostQueue.shift()!, done: false };
            if (self.hostClosed) return { value: undefined as never, done: true };
            return new Promise((resolve) => self.fromHostResolvers.push(resolve));
          },
        };
      },
    };
    this.opened = this.requestInit();
    void this.readMessages();
  }

  private enqueueFromHost(message: Record<string, unknown>): void {
    const next = this.fromHostResolvers.shift();
    if (next) next({ value: message, done: false });
    else this.fromHostQueue.push(message);
  }

  /** 出站消息（原版 send：直接 postMessage 裸消息） */
  send(message: Record<string, unknown>): void {
    this.api.postMessage(message);
  }

  /** 请求/响应（原版 sendRequest：outstandingRequests + 信封 channelId + AbortSignal） */
  sendRequest(
    request: Record<string, unknown>,
    channelId?: string,
    signal?: AbortSignal,
    requestId = `wv-${Math.random().toString(36).slice(2)}`,
  ): Promise<unknown> {
    if (signal?.aborted) return Promise.reject(Error("Request cancelled before send"));
    // 照宿主侧 sendRequest(cliBridgeManager) 的同款语义:abort 时清簿记 + 出站 cancel +
    // **reject 挂起的 promise**。此前只发出站不 reject → 宿主对已取消请求不应答时
    // promise 永不决议、outstandingRequests 条目永久残留。
    let rejectPending: ((reason?: unknown) => void) | undefined;
    const onAbort = () => {
      this.outstandingRequests.delete(requestId);
      this.cancelRequest(requestId);
      rejectPending?.(Error("Request aborted"));
    };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
    const promise = new Promise((resolve, reject) => {
      rejectPending = reject;
      this.outstandingRequests.set(requestId, {
        resolve: (v) => resolve(v),
        reject,
      });
      this.send({ type: "request", channelId, requestId, request });
    }).finally(() => {
      this.outstandingRequests.delete(requestId);
      if (signal) signal.removeEventListener("abort", onAbort);
    });
    return promise;
  }

  cancelRequest(targetRequestId: string): void {
    this.send({ type: "cancel_request", targetRequestId });
  }

  /** init 状态是否带 sweptStaleChannels（原 staleChannelSweepPending @179155） */
  staleChannelSweepPending = false;
  /** get_claude_state 回包是否命中缓存（原 claudeConfigAnsweredFromCache @179160） */
  claudeConfigAnsweredFromCache = false;
  /** get_claude_state stored 回包落点（原 storedClaudeConfig = Le @179162 消费面） */
  storedClaudeConfig = new ConnSignal<Record<string, unknown> | undefined>(undefined);

  /**
   * 原体 requestInit @179153-179166 1:1：init 响应 → 状态落信号 → **fire-and-forget
   * getClaudeState()**（不 await —— opened 在 get_claude_state 出站后才决议，boot 的
   * opened.then（get_current_selection/get_asset_uris）因此排在其后；原版实测位 3
   * get_claude_state → 位 4 选区 → 位 5 资产）。此前还原只发 init 且不落连接级信号
   * → 引导序列缺 get_claude_state 位、由 boot 链乱序补发（真 Chrome 插桩 2026-11-21）。
   */
  async requestInit(): Promise<void> {
    const e = (await this.sendRequest({ type: "init" })) as {
      state?: Record<string, unknown>;
    };
    this.staleChannelSweepPending = e.state?.sweptStaleChannels === true;
    this.config.set(e.state);
    const auth = e.state?.authStatus;
    if (auth !== undefined) this.authStatus.set(auth as Record<string, unknown>);
    else if (this.authStatus.value === undefined) this.authStatus.set(null);
    void this.getClaudeState();
  }

  /** 原体 getClaudeState @179158-179166 1:1（cached/stored 分支；stored 落
   *  storedClaudeConfig，其余落 claudeConfig——store 层镜像消费）。 */
  async getClaudeState(): Promise<void> {
    const e = (await this.sendRequest({ type: "get_claude_state" })) as {
      cached?: boolean;
      stored?: boolean;
      config?: Record<string, unknown>;
    };
    this.claudeConfigAnsweredFromCache = e.cached === true;
    if (e.stored === true) this.storedClaudeConfig.set(e.config);
    else this.claudeConfig.set(e.config);
  }

  /** 注册/注销某通道的 engine_prompt_ask 应答器（原 setEnginePromptAnswerer） */
  setEnginePromptAnswerer(
    channelId: string,
    answerer: ((ask: Record<string, unknown>) => Record<string, unknown>) | undefined,
  ): () => void {
    if (answerer === undefined) this.enginePromptAnswerers.delete(channelId);
    else this.enginePromptAnswerers.set(channelId, answerer);
    return () => {
      if (this.enginePromptAnswerers.get(channelId) === answerer) this.enginePromptAnswerers.delete(channelId);
    };
  }

  /** engine_ui_* 出站请求（原 engineSurfaceRequest：带通道发） */
  engineSurfaceRequest(channelId: string, request: Record<string, unknown>): Promise<unknown> {
    return this.sendRequest(request, channelId);
  }

  /** 反向请求处理注册 */
  onReverseRequest(type: string, handler: ReverseRequestHandler): void {
    this.reverseHandlers.set(type, handler);
  }

  /** 宿主→webview 反向请求分发（原版 processRequest + processRequestInner） */
  async processRequest(envelope: Record<string, unknown>): Promise<void> {
    const controller = new AbortController();
    this.incomingRequestControllers.set(envelope.requestId as string, controller);
    // type 提升到 try 外：catch 分支按应答类型决定回错误信封还是 console.error
    const type = ((envelope.request ?? {}) as Record<string, unknown>).type as string;
    try {
      const request = (envelope.request ?? {}) as Record<string, unknown>;
      const handler = this.reverseHandlers.get(type);
      let response: unknown = {};
      if (type === "update_state") {
        // update_state：config/authStatus 落信号（原版 case update_state 的状态合并）
        const state = (request.state ?? {}) as Record<string, unknown>;
        this.config.set(state);
        // 与 requestInit 同款守卫:宿主 getAuthStatus() 在鉴权状态尚未取回时返回 undefined,
        // 而 getCurrentState() 会无条件把它放进 authStatus 键。此处若照字面 `?? null` 覆盖,
        // 推送期间会把已有鉴权态打成 null → 登录提示闪烁、限流横幅与 signInOffered 门控失真。
        const auth = state.authStatus as Record<string, unknown> | undefined;
        if (auth !== undefined) this.authStatus.set(auth);
        else if (this.authStatus.value === undefined) this.authStatus.set(null);
        // request.config（CLI config）→ pushedClaudeConfig（原版 @180150 XWt 合并
        // 载荷；曾整字段丢弃 → claudeConfig 不随推送刷新）
        this.pushedClaudeConfig.set(request.config as Record<string, unknown> | undefined);
        // 原 @3470502/@3470687/@3470880:state.{chrome,debugger,jupyter}McpState 按
        // 信封 channelId 落按通道 Map(payload 与 channelId 均真值才写,与原版 &&
        // 条件逐字一致);曾整键丢弃 → chrome/debugger/jupyter 横幅永不随推送刷新
        const channelId = envelope.channelId as string | undefined;
        if (state.chromeMcpState && channelId) {
          const next = new Map(this.chromeMcpStateByChannel.value);
          next.set(channelId, state.chromeMcpState as Record<string, unknown>);
          this.chromeMcpStateByChannel.set(next);
        }
        if (state.debuggerMcpState && channelId) {
          const next = new Map(this.debuggerMcpStateByChannel.value);
          next.set(channelId, state.debuggerMcpState as Record<string, unknown>);
          this.debuggerMcpStateByChannel.set(next);
        }
        if (state.jupyterMcpState && channelId) {
          const next = new Map(this.jupyterMcpStateByChannel.value);
          next.set(channelId, state.jupyterMcpState as Record<string, unknown>);
          this.jupyterMcpStateByChannel.set(next);
        }
        response = {};
      } else if (type === "font_configuration_changed") {
        // 原 @3472153:UPe(e.request.fontConfig)——改写 style#claude-font-configuration
        // 的 5 个 CSS 变量,有变化即广播字号重算(WPe.emit(YD()) @3442906);曾整 case
        // 缺失 → 字体设置变更后须重开面板才生效
        applyFontConfiguration(request.fontConfig as Record<string, unknown>);
        response = {};
      } else if (type === "proactive_suggestions_update") {
        // 原 @3472223:按信封 channelId 落 proactiveSuggestionsByChannel(宿主
        // CLAUDE_PROACTIVE_SUGGESTIONS==="true" 且 git 通过时推送,cliBridgeManager
        // .ts:7270;原版 case 体无守卫,set 无条件,suggestions 原样落值)。曾整 case
        // 缺失 → 会话 proactiveSuggestions 恒 [],空态建议 pill 永不显示
        const next = new Map(this.proactiveSuggestionsByChannel.value);
        next.set(envelope.channelId as string, request.suggestions as unknown[]);
        this.proactiveSuggestionsByChannel.set(next);
        response = {};
      } else if (type === "session_states_update") {
        // 原 @3472773:sessions/activeSessionId 无条件落值,openSessionIds/
        // unreadSessionKeys/liveElsewhereSessions/sidebarSessionIds 仅 !==void 0
        // 才写;case 体无 response 赋值 → 回 {}(与未处理路径同形)
        this.sessionStates.set(request.sessions as Record<string, unknown>[] | undefined);
        this.activeSessionId.set(request.activeSessionId as string | undefined);
        if (request.openSessionIds !== void 0) this.openSessionIds.set(request.openSessionIds as string[]);
        if (request.unreadSessionKeys !== void 0) this.unreadSessionKeys.set(request.unreadSessionKeys as string[]);
        if (request.liveElsewhereSessions !== void 0)
          this.liveElsewhereSessions.set(request.liveElsewhereSessions as Record<string, unknown>[]);
        if (request.sidebarSessionIds !== void 0) this.sidebarSessionIds.set(request.sidebarSessionIds as string[]);
        response = {};
      } else if (type === "engine_surface_state") {
        // 原 @3470192：按通道记录 served / hooked 名单
        const channelId = envelope.channelId as string | undefined;
        if (channelId !== undefined) {
          const served = new Map(this.engineSurfaceServed.value);
          served.set(channelId, request.available as boolean | undefined);
          const named = new Map(this.engineHooksNamed.value);
          if (request.hooked === undefined) named.delete(channelId);
          else named.set(channelId, request.hooked as string[]);
          this.engineSurfaceServed.set(served);
          this.engineHooksNamed.set(named);
        }
        response = {};
      } else if (type === "engine_hooks_kept") {
        // 原 @3470543：word 为 "off" 或站点名单
        this.engineHooksKept.set(request.word as string | boolean | undefined);
        response = {};
      } else if (type === "engine_prompt_ask") {
        // 原 @3470615：通道应答器处理输入框读写请求（缺省只回类型）
        const channelId = envelope.channelId as string | undefined;
        const answerer = channelId !== undefined ? this.enginePromptAnswerers.get(channelId) : undefined;
        response =
          answerer !== undefined
            ? answerer((request.ask ?? {}) as Record<string, unknown>)
            : { type: "engine_prompt_ask_response" };
      } else if (type === "visibility_changed") {
        this.isVisible.set(request.isVisible === true);
        response = {};
      } else if (type === "gateway_question") {
        // 原体 @180116-180134：Promise 应答（accept 由用户决定）；桥接环境无弹层面，
        // 立即拒绝应答（响应形状 1:1：{type,state,shown,accept}，state 透传请求载荷）
        response = {
          type: "gateway_question_response",
          state: request.state,
          shown: false,
          accept: false,
        };
      } else if (handler) {
        // reverseHandlers 注册族（tool_permission_request/user_dialog_request 等）——
        // 处理器返回值即应答体（tool_permission_response/user_dialog_response 形状
        // 与原体 handleToolPermissionRequest/handleUserDialogRequest 一致）
        response = await handler(request, controller.signal);
      } else if (!(REVERSE_REQUEST_TYPES as readonly string[]).includes(type)) {
        // 原体 processRequestInner default 分支 @180292：未知类型 console.error
        console.error(`Unknown request type: ${request}`);
      }
      // ── 应答类型驱动（原体应答全集 = 4 类）──
      // 原体 processRequestInner @180024-180294 仅 tool_permission_request(@180033)/
      // user_dialog_request(@180039)/gateway_question(@180126)/engine_prompt_ask
      // (@180270) 回 response 信封；其余（engine_surface_state/update_state/
      // visibility_changed/panel_usage_update/active_session_totals_update/
      // session_groups_changed/... ）为 fire-and-forget 推送，零应答出站（原体
      // 引擎面状态推送 harness 插桩实测无 response；宿主侧 sendState 走 send
      // 无 outstanding 簿记，cliBridgeManager.ts:3218）。此前无条件回 {} 信封 →
      // 宿主 "No handler for response with requestId" 噪声 + 线序偏离。
      if (REVERSE_RESPONSE_TYPES.has(type)) {
        this.send({ type: "response", requestId: envelope.requestId as string, response });
      }
    } catch (error) {
      if (REVERSE_RESPONSE_TYPES.has(type)) {
        this.send({
          type: "response",
          requestId: envelope.requestId as string,
          response: { type: "error", error: error instanceof Error ? error.message : String(error) },
        });
      } else {
        // fire-and-forget 族处理异常不回信封（原体 processRequest 未 await、异常为
        // 未处理拒绝）；保留 console.error 诊断面
        console.error(`Reverse request ${type} processing failed:`, error);
      }
    } finally {
      this.incomingRequestControllers.delete(envelope.requestId as string);
    }
  }

  /**
   * 消息分发表（原版 readMessages @179035 逐 case 对齐）。
   * 未知类型按原版语义静默（宿主可能下发新版消息）。
   */
  async readMessages(): Promise<void> {
    try {
      for await (const e of this.fromHost) {
        switch (e.type) {
          case "io_message": {
            const channelId = e.channelId as string;
            const message = e.message as Record<string, unknown>;
            if (message.type === "auth_status") {
              // 原 @3447390:isAuthenticating 真值→awsAuthInProgress 落 {output,error},
              // 否则清空(信号声明 @3445517 Le(void 0));曾仅留注释,信号恒 null →
              // ChatArea.tsx:2402 AWS 认证卡永不显示。store 会话镜像归批次 X
              if (message.isAuthenticating) this.awsAuthInProgress.set({ output: message.output, error: message.error });
              else this.awsAuthInProgress.set(undefined);
            }
            const stream = this.streams.get(channelId);
            if (stream) stream.enqueue(message);
            else console.warn(`Session not found: ${channelId}`);
            break;
          }
          case "speech_audio_level":
            this.speechAudioLevelHandlers.get(e.channelId as string)?.(e.level as number);
            break;
          case "speech_to_text_message": {
            const stream = this.speechToTextStreams.get(e.channelId as string);
            if (stream) stream.enqueue(e.text as string);
            else console.warn(`Speech-to-text stream not found: ${e.channelId}`);
            break;
          }
          case "file_updated":
            this.fileUpdated.emit(e as { file?: string });
            break;
          case "plan_comment": {
            const map = new Map(this.planCommentsByChannel.peek());
            const list = map.get(e.channelId as string) ?? [];
            map.set(e.channelId as string, [...list, e.comment]);
            this.planCommentsByChannel.set(map);
            break;
          }
          case "close_channel": {
            const channelId = e.channelId as string;
            const stream = this.streams.get(channelId);
            if (stream) {
              if (e.error) stream.error(Error(String(e.error)));
              stream.done();
            } else console.warn(`Session not found: ${channelId}`);
            this.streams.delete(channelId);
            this.speechAudioLevelHandlers.delete(channelId);
            this.speechToTextStreams.delete(channelId);
            this.speechToTextStopHandlers.delete(channelId);
            break;
          }
          case "request":
            void this.processRequest(e);
            break;
          case "response": {
            const requestId = e.requestId as string;
            const handler = this.outstandingRequests.get(requestId);
            if (handler) {
              const response = (e.response ?? {}) as { type?: string; error?: unknown };
              if (response.type === "error") handler.reject(Error(String(response.error)));
              else handler.resolve(response);
              this.outstandingRequests.delete(requestId);
            } else console.warn(`No handler for response with requestId: ${requestId}`);
            break;
          }
          case "cancel_request": {
            const controller = this.incomingRequestControllers.get(e.targetRequestId as string);
            if (controller) controller.abort();
            break;
          }
        }
      }
    } catch (error) {
      for (const stream of this.streams.values()) stream.error(error instanceof Error ? error : Error(String(error)));
    }
    for (const stream of this.streams.values()) stream.done();
    this.streams.clear();
    for (const stream of this.speechToTextStreams.values()) stream.done();
    this.speechToTextStreams.clear();
    this.speechAudioLevelHandlers.clear();
    this.speechToTextStopHandlers.clear();
    for (const pending of this.outstandingRequests.values()) pending.reject(Error("Connection closed"));
    this.outstandingRequests.clear();
  }

  /* ── 会话生命周期（原版 179146-179200）─────────────────────────────────── */

  launchClaude(
    channelId: string,
    cwd: string,
    options: {
      resume?: string;
      permissionMode?: string;
      thinkingLevel?: string;
      freshStartIfUnresumable?: boolean;
      resumeInterruptedTurn?: boolean;
      waitForHolderToLetGo?: boolean;
      openedHereAnyway?: boolean;
    } = {},
  ): PushStream<unknown> {
    const stream = new PushStream<unknown>();
    this.streams.set(channelId, stream);
    // 原 @179171-179182 九字段 1:1(resume 族此前缺失 → 恢复历史会话/reload
    // 面板一律全新 CLI 会话 → 聊天区空白,真机 2026-11-20)。宿主消息泵
    // cliBridgeManager.ts:1376-1385 全字段接收,processTransport.ts:928
    // `--resume <id>` spawn。
    this.send({
      type: "launch_claude",
      channelId,
      cwd,
      resume: options.resume,
      freshStartIfUnresumable: options.freshStartIfUnresumable,
      resumeInterruptedTurn: options.resumeInterruptedTurn,
      waitForHolderToLetGo: options.waitForHolderToLetGo,
      openedHereAnyway: options.openedHereAnyway,
      permissionMode: options.permissionMode,
      thinkingLevel: options.thinkingLevel,
    });
    return stream;
  }

  sendInput(channelId: string, message: unknown, done = true): void {
    this.send({ type: "io_message", channelId, message, done });
  }

  interruptClaude(channelId: string): void {
    this.send({ type: "interrupt_claude", channelId });
  }

  closeChannel(channelId: string): void {
    this.send({ type: "close_channel", channelId });
    this.streams.get(channelId)?.done();
    this.streams.delete(channelId);
  }

  /* ── 请求方法面（还原组件引用的 26 个 + 通用会话族；形状照录原版）──────── */

  getSession(sessionId: string, purpose?: string): Promise<unknown> {
    return this.sendRequest({ type: "get_session_request", sessionId, purpose });
  }
  listSessions(entryPoint?: unknown): Promise<unknown> {
    return this.sendRequest({ type: "list_sessions_request", entryPoint });
  }
  resolveSession(sessionId: string): Promise<unknown> {
    return this.sendRequest({ type: "resolve_session_request", sessionId });
  }
  checkGitStatus(): Promise<unknown> {
    return this.sendRequest({ type: "check_git_status" });
  }
  getAuthStatus(): Promise<unknown> {
    return this.sendRequest({ type: "get_auth_status" });
  }
  getMcpServers(): Promise<unknown> {
    return this.sendRequest({ type: "get_mcp_servers" });
  }
  getStatus(): Promise<unknown> {
    return this.sendRequest({ type: "get_status" });
  }
  exportConversation(): Promise<unknown> {
    return this.sendRequest({ type: "export_conversation" });
  }
  openExportDocument(filename?: string): Promise<unknown> {
    return this.sendRequest({ type: "open_export_document", filename });
  }
  getMemoryDialog(): Promise<unknown> {
    return this.sendRequest({ type: "get_memory_dialog" });
  }
  setMemorySetting(setting: string, enabled: boolean): Promise<unknown> {
    return this.sendRequest({ type: "set_memory_setting", setting, enabled });
  }
  readMemoryFile(row: unknown, cwd?: string): Promise<unknown> {
    return this.sendRequest({ type: "read_memory_file", row, cwd });
  }
  writeMemoryFile(row: unknown, cwd?: string, content?: string, version?: string): Promise<unknown> {
    return this.sendRequest({ type: "write_memory_file", row, cwd, content, version });
  }
  deleteMemoryFile(row: unknown, cwd?: string, version?: string): Promise<unknown> {
    return this.sendRequest({ type: "delete_memory_file", row, cwd, version });
  }
  openMemoryFile(row: unknown, cwd?: string): Promise<unknown> {
    return this.sendRequest({ type: "open_memory_file", row, cwd });
  }
  openMemoryFolder(row: unknown): Promise<unknown> {
    return this.sendRequest({ type: "open_memory_folder", row });
  }
  getSkillsDialog(): Promise<unknown> {
    return this.sendRequest({ type: "get_skills_dialog" });
  }
  setSkillState(name: string, state: string, handles?: unknown[]): Promise<unknown> {
    // 原版 @1698：{type:"set_skill_state",name,state,handles}；宿主 channel
    // cliBridgeManager.ts:5286 读 name/state/handles 三段。还原曾漏 handles →
    // 宿主手传 handles=undefined，技能 state 落不到对应目录。
    return this.sendRequest({ type: "set_skill_state", name, state, handles });
  }
  getHooksListing(): Promise<unknown> {
    return this.sendRequest({ type: "get_hooks_listing" });
  }
  editHook(edit: unknown): Promise<unknown> {
    return this.sendRequest({ type: "edit_hook", edit });
  }
  getSandboxDialog(): Promise<unknown> {
    return this.sendRequest({ type: "get_sandbox_dialog" });
  }
  setSandboxSetting(edit: unknown): Promise<unknown> {
    return this.sendRequest({ type: "set_sandbox_setting", edit });
  }
  getChromeDialog(): Promise<unknown> {
    return this.sendRequest({ type: "get_chrome_dialog" });
  }
  setChromeSetting(enabledByDefault: boolean): Promise<unknown> {
    return this.sendRequest({ type: "set_chrome_setting", enabledByDefault });
  }
  getChromeBrowsers(): Promise<unknown> {
    return this.sendRequest({ type: "get_chrome_browsers" });
  }
  selectChromeBrowser(deviceId: string): Promise<unknown> {
    return this.sendRequest({ type: "select_chrome_browser", deviceId });
  }
  getDesignLoginDialog(): Promise<unknown> {
    return this.sendRequest({ type: "get_design_login_dialog" });
  }
  listPermissionRules(): Promise<unknown> {
    return this.sendRequest({ type: "list_permission_rules" });
  }
  addPermissionRules(rules: unknown, behavior: string, destination: string): Promise<unknown> {
    return this.sendRequest({ type: "add_permission_rules", rules, behavior, destination });
  }
  removePermissionRule(rule: unknown, behavior: string, source: string): Promise<unknown> {
    return this.sendRequest({ type: "remove_permission_rule", rule, behavior, source });
  }
  getUsage(): Promise<unknown> {
    return this.sendRequest({ type: "get_usage" });
  }
  getContextUsage(): Promise<unknown> {
    return this.sendRequest({ type: "get_context_usage" });
  }
  getTaskOutput(taskId: string): Promise<unknown> {
    return this.sendRequest({ type: "get_task_output", taskId });
  }
  // 原体 @3455462:getSubagentTranscript(e,t,n){sendRequest({type,sessionId:e,
  // agentId:t,...n!==void 0&&{after:n}})} —— after 是 {count,uuid} 增量游标对象
  // (无信封;裸请求,宿主 cliBridgeManager.ts:4297 应答)。
  getSubagentTranscript(sessionId: string, agentId: string, after?: { count: number; uuid: string }): Promise<unknown> {
    return this.sendRequest({ type: "get_subagent_transcript", sessionId, agentId, ...(after !== undefined ? { after } : {}) });
  }
  getOutputStyle(): Promise<unknown> {
    return this.sendRequest({ type: "get_output_style" });
  }
  /** getOutputStyleLocations（原 @179955-179958）：channelId 走 sendRequest 第二参 →
   *  {project, user}（宿主 cliBridgeManager.ts:5157-5160
   *  get_output_style_locations_response；webviewProtocol.ts:572 预览双 {project,user}） */
  async getOutputStyleLocations(
    channelId?: string,
  ): Promise<{ project?: string; user?: string }> {
    const response = (await this.sendRequest({ type: "get_output_style_locations" }, channelId)) as {
      project?: string;
      user?: string;
    };
    return { project: response.project, user: response.user };
  }
  /** createOutputStyle（原 @179959-179966）：{type:"create_output_style", draft, level,
   *  replace}（channelId 第二参）→ 响应取 .result */
  async createOutputStyle(
    channelId: string | undefined,
    draft: unknown,
    level: unknown,
    replace: boolean,
  ): Promise<CreateOutputStyleResult> {
    return (
      (await this.sendRequest(
        { type: "create_output_style", draft, level, replace },
        channelId,
      )) as { result: CreateOutputStyleResult }
    ).result;
  }
  getAppliedSettings(): Promise<unknown> {
    return this.sendRequest({ type: "get_applied_settings" });
  }
  // 原体 @179947-179949 getAppliedSettings(e)：channelId 走 sendRequest 第二参
  // （通道级；响应取 .applied）——system/status+connectSnapshot 帧 → rereadAppliedSettings
  // @197814-197843 消费（引导序列位 15 get_applied_settings|ch 的出站面）。
  async getAppliedSettingsForChannel(channelId: string): Promise<unknown> {
    return (
      (await this.sendRequest({ type: "get_applied_settings" }, channelId)) as {
        applied?: unknown;
      }
    ).applied;
  }
  // 原体 @179679-179684：boot opened.then @310834-310841 消费（引导序列位 4/5；
  // 选区落 d.currentSelection + 事件广播，资产落 d.assetUris）。
  getCurrentSelection(): Promise<unknown> {
    return this.sendRequest({ type: "get_current_selection" });
  }
  getAssetUris(): Promise<unknown> {
    return this.sendRequest({ type: "get_asset_uris" });
  }
  // 书签三方法（原 @179607-179630，1:1：响应取 .bookmarks/.texts 字段解包——
  // bookmarkHost 消费面 reloadSessionBookmarks/updateSessionBookmark 期望的是
  // 数组而非原始响应；此前只实现 get 且未解包 → 真机 "host.getSessionBookmarks
  // is not a function"（2026-11-19，根因是 bookmarkHost 返回空对象，本三方法为
  // 其宿主面））
  async getSessionBookmarks(sessionId: string): Promise<unknown> {
    return (
      (await this.sendRequest({ type: "get_session_bookmarks", sessionId })) as {
        bookmarks?: unknown;
      }
    ).bookmarks;
  }
  async updateSessionBookmark(sessionId: string, uuid: string, bookmark?: unknown): Promise<unknown> {
    return (
      (await this.sendRequest({
        type: "update_session_bookmark",
        sessionId,
        uuid,
        ...(bookmark !== void 0 && { bookmark }),
      })) as { bookmarks?: unknown }
    ).bookmarks;
  }
  async getBookmarkedResponses(sessionId: string, uuids: string[]): Promise<unknown> {
    return (
      (await this.sendRequest({
        type: "get_bookmarked_responses",
        sessionId,
        uuids,
      })) as { texts?: unknown }
    ).texts;
  }
  getSessionGroups(): Promise<unknown> {
    return this.sendRequest({ type: "get_session_groups" });
  }
  updateSessionGroups(groups: unknown): Promise<unknown> {
    return this.sendRequest({ type: "update_session_groups", groups });
  }
  getSessionListFilter(): Promise<unknown> {
    return this.sendRequest({ type: "get_session_list_filter" });
  }
  updateSessionListFilter(filter: unknown): Promise<unknown> {
    return this.sendRequest({ type: "update_session_list_filter", filter });
  }
  getCollapsedPanelSections(): Promise<unknown> {
    return this.sendRequest({ type: "get_collapsed_panel_sections" });
  }
  updateCollapsedPanelSections(toggle: unknown): Promise<unknown> {
    return this.sendRequest({ type: "update_collapsed_panel_sections", toggle });
  }
  // 原体 @179824-179830：组内分区折叠态持久化写面（store 门面
  // updateSessionSectionCollapseState @200649 → connection → wire patch）。
  updateSessionSectionCollapseState(patch: unknown): Promise<unknown> {
    return this.sendRequest({ type: "update_session_section_collapse_state", patch });
  }
  // 原体 @179843-179848：会话未读态写面（SessionList F @309764 → store 门面
  // setSessionUnread @200565 → connection → wire sessionKey/unread）。
  setSessionUnread(sessionKey: string, unread: boolean): Promise<unknown> {
    return this.sendRequest({ type: "set_session_unread", sessionKey, unread });
  }
  refreshClaudeSettings(): Promise<unknown> {
    return this.sendRequest({ type: "refresh_claude_settings" });
  }
  listPlugins(options?: { includeAvailable?: boolean; dataSizeOf?: string }): Promise<unknown> {
    return this.sendRequest({ type: "list_plugins", includeAvailable: options?.includeAvailable, dataSizeOf: options?.dataSizeOf });
  }
  listMarketplaces(): Promise<unknown> {
    return this.sendRequest({ type: "list_marketplaces" });
  }
  installPlugin(pluginId: string, scope: string, acceptId?: string): Promise<unknown> {
    return this.sendRequest({ type: "install_plugin", pluginId, scope, ...(acceptId !== undefined && { acceptId }) });
  }
  uninstallPlugin(pluginId: string, scope?: string, keepData?: boolean): Promise<unknown> {
    return this.sendRequest({ type: "uninstall_plugin", pluginId, scope, keepData });
  }
  updatePlugin(pluginId: string, scope: string, acceptId?: string): Promise<unknown> {
    return this.sendRequest({ type: "update_plugin", pluginId, scope, ...(acceptId !== undefined && { acceptId }) });
  }
  setPluginEnabled(pluginId: string, enabled: boolean, scope?: string): Promise<unknown> {
    return this.sendRequest({ type: "set_plugin_enabled", pluginId, enabled, scope });
  }
  addMarketplace(source: string, typedByUser?: boolean): Promise<unknown> {
    return this.sendRequest({ type: "add_marketplace", source, ...(typedByUser !== undefined && { typedByUser }) });
  }
  removeMarketplace(marketplaceId: string): Promise<unknown> {
    return this.sendRequest({ type: "remove_marketplace", marketplaceId });
  }
  refreshMarketplace(marketplaceId: string): Promise<unknown> {
    return this.sendRequest({ type: "refresh_marketplace", marketplaceId });
  }
  getPluginOptions(pluginId: string): Promise<unknown> {
    return this.sendRequest({ type: "get_plugin_options", pluginId });
  }
  savePluginOptions(pluginId: string, values: unknown): Promise<unknown> {
    return this.sendRequest({ type: "save_plugin_options", pluginId, values });
  }
  reloadPlugins(): Promise<unknown> {
    return this.sendRequest({ type: "reload_plugins" });
  }
  addMcpServer(name: string, scope: string, config: unknown, cwd?: string): Promise<unknown> {
    return this.sendRequest({ type: "add_mcp_server", name, scope, config, cwd });
  }
  removeMcpServer(name: string, scope: string, cwd?: string): Promise<unknown> {
    return this.sendRequest({ type: "remove_mcp_server", name, scope, cwd });
  }
  setMcpServerEnabled(serverName: string, enabled: boolean): Promise<unknown> {
    return this.sendRequest({ type: "set_mcp_server_enabled", serverName, enabled });
  }
  reconnectMcpServer(serverName: string): Promise<unknown> {
    return this.sendRequest({ type: "reconnect_mcp_server", serverName });
  }
  /**
   * 信封字段名照原版：severity/buttons/onlyIfNotVisible，并回读响应的 buttonValue。
   * 原版 webview：{type:"show_notification",message:e,severity:t,buttons:n,onlyIfNotVisible:i}
   *   .then(o=>o.buttonValue)（index.original.js offset 3463342）
   * 曾发 kind → 宿主 channel.ts:1525 解构 severity 得 undefined 落 default 分支，
   * buttons/onlyIfNotVisible 全丢，且调用方永远拿不到按钮选择。
   */
  showNotification(
    message: string,
    severity?: "info" | "warning" | "error",
    buttons?: readonly string[],
    onlyIfNotVisible?: boolean,
  ): Promise<string | undefined> {
    return this.sendRequest({
      type: "show_notification",
      message,
      severity,
      buttons,
      onlyIfNotVisible,
    }).then((response) => (response as { buttonValue?: string } | undefined)?.buttonValue);
  }
  openUrl(url: string): Promise<unknown> {
    return this.sendRequest({ type: "open_url", url });
  }
  openFile(filePath: unknown, location?: unknown): Promise<unknown> {
    return this.sendRequest({ type: "open_file", filePath, location });
  }
  openConfigFile(configType: string): Promise<unknown> {
    return this.sendRequest({ type: "open_config_file", configType });
  }
  logEvent(eventName: string, data?: unknown): Promise<unknown> {
    // 信封字段名照原版：eventName/eventData（宿主 case log_event 读取；
    // 曾发 event_type/data → 宿主读全 undefined，事件全部丢失）
    // cast 置于载荷对象之外：载荷内联 `as Record<string, unknown>` 会让
    // audit-protocol-keys 的键名收割把 `string` 计为载荷键（假漂移）；
    // 局部名取 eventData 与键名一致（简写值标识符会被收割为键）
    const eventData = (data ?? {}) as Record<string, unknown>;
    return this.sendRequest({ type: "log_event", eventName, eventData });
  }
  renameSession(sessionId: string, title: string): Promise<unknown> {
    return this.sendRequest({ type: "rename_session", sessionId, title });
  }
  archiveSession(sessionId: string): Promise<unknown> {
    return this.sendRequest({ type: "archive_session", sessionId });
  }
  unarchiveSession(sessionId: string): Promise<unknown> {
    return this.sendRequest({ type: "unarchive_session", sessionId });
  }
  // 原体 @200746-200749 消费面（restoreArchivedSessions → n.unarchiveSessions(ids)）：
  // 多选反归档 wire {type:"unarchive_sessions", sessionIds}（原 @179800-179802）。
  unarchiveSessions(sessionIds: string[]): Promise<unknown> {
    return this.sendRequest({ type: "unarchive_sessions", sessionIds });
  }
  setModel(model: unknown): Promise<unknown> {
    return this.sendRequest({ type: "set_model", model });
  }
  setLevel(level: unknown): Promise<unknown> {
    return this.sendRequest({ type: "set_level", level });
  }
  setThinkingLevel(thinkingLevel: unknown): Promise<unknown> {
    return this.sendRequest({ type: "set_thinking_level", thinkingLevel });
  }
  startNewConversationTab(initialPrompt?: string, sessionId?: string): Promise<unknown> {
    return this.sendRequest({ type: "new_conversation_tab", initialPrompt, sessionId });
  }
  // 原 @179727-179734:第三参 n 原样作 usage 出站(宿主 channel.ts:1470
  // parseSessionUsage 解析,用于 session_list_row_clicked 埋点;qFt 行点击
  // @309727 传 {openState,isRemote})——此前丢 usage 参。
  openInEditor(sessionId: string | undefined, newSessionGroupId?: string, usage?: unknown): Promise<unknown> {
    return this.sendRequest({ type: "open_in_editor", sessionId, newSessionGroupId, usage });
  }
  forkConversation(forkedFromSession: string, resumeSessionAt?: string): Promise<unknown> {
    return this.sendRequest({ type: "fork_conversation", forkedFromSession, resumeSessionAt });
  }
  rewindCode(channelId: string, userMessageId: string, dryRun?: boolean): Promise<unknown> {
    return this.sendRequest({ type: "rewind_code", userMessageId, dryRun }, channelId);
  }
  // 原体 @3455654:askSideQuestion(e,t,n,i){sendRequest({type:"side_question",
  // question:t,...n.length>0&&{history:n}},e,i)} —— 第 4 参 signal 透传 sendRequest
  // 支持侧问 abort(此前缺 signal 参,门面无法取消)。
  askSideQuestion(channelId: string, question: string, history?: unknown[], signal?: AbortSignal): Promise<unknown> {
    return this.sendRequest({ type: "side_question", question, ...(history?.length && { history }) }, channelId, signal);
  }
  /** openContent(原 @179551-179557):{type:"open_content", content, fileName,
   *  editable} → 响应取 .updatedContent(宿主侧 cliBridgeManager.ts:5096 case
   *  "open_content" → channel.ts:2132 应答 open_content_response)。
   *  store 层 fileOpener.openContent(原 @270027-270030)经此下持。 */
  async openContent(
    content: string,
    fileName: string,
    editable: boolean,
    signal?: AbortSignal,
  ): Promise<string | undefined> {
    return (
      (await this.sendRequest(
        { type: "open_content", content, fileName, editable },
        void 0,
        signal,
      )) as { updatedContent?: string }
    ).updatedContent;
  }
  webviewFocused(): void {
    this.sendRequest({ type: "webview_focused" }).catch(() => {});
  }
  revertFileChanges(changes: unknown[]): Promise<unknown> {
    return this.sendRequest({ type: "revert_file_changes", changes });
  }
  acceptFileChanges(changes: unknown[]): Promise<unknown> {
    return this.sendRequest({ type: "accept_file_changes", changes });
  }
  undoFileReviewAction(): Promise<unknown> {
    return this.sendRequest({ type: "undo_file_review_action" });
  }
  redoFileReviewAction(): Promise<unknown> {
    return this.sendRequest({ type: "redo_file_review_action" });
  }
  getFileReviewState(): Promise<unknown> {
    return this.sendRequest({ type: "get_file_review_state" });
  }
  /* ---------------------------------------------------------- */
  /* 自定义模型供应商管理(有意添加,非原版)——顶层管理面,不带通道。  */
  /* 键名与宿主 cliBridgeManager case 的 request.<键> 严格一致。    */
  /* ---------------------------------------------------------- */
  listProviders(): Promise<unknown> {
    return this.sendRequest({ type: "providers_list" });
  }
  createPersonalProvider(input: { templateId?: string; providerName?: string }): Promise<unknown> {
    return this.sendRequest({
      type: "create_personal_provider",
      ...(input?.templateId === undefined ? {} : { templateId: input.templateId }),
      ...(input?.providerName === undefined ? {} : { providerName: input.providerName }),
    });
  }
  savePersonalProviderOverlay(
    providerId: string,
    config: unknown,
    metadata?: { providerName?: string | null; enabled?: boolean },
  ): Promise<unknown> {
    return this.sendRequest({
      type: "save_personal_provider_overlay",
      providerId,
      config,
      ...(metadata === undefined ? {} : { metadata }),
    });
  }
  deletePersonalProvider(providerId: string): Promise<unknown> {
    return this.sendRequest({ type: "delete_personal_provider", providerId });
  }
  addPersonalModel(
    providerId: string,
    modelId: string,
    config: unknown,
    useRecommendedConfig?: boolean,
  ): Promise<unknown> {
    return this.sendRequest({
      type: "add_personal_model",
      providerId,
      modelId,
      config,
      ...(useRecommendedConfig === undefined ? {} : { useRecommendedConfig }),
    });
  }
  savePersonalModelDraft(input: {
    providerId: string;
    originalModelId: string;
    nextModelId: string;
    personalConfig: unknown;
    useRecommendedConfig?: boolean;
  }): Promise<unknown> {
    return this.sendRequest({
      type: "save_personal_model_draft",
      providerId: input.providerId,
      originalModelId: input.originalModelId,
      nextModelId: input.nextModelId,
      personalConfig: input.personalConfig,
      ...(input.useRecommendedConfig === undefined ? {} : { useRecommendedConfig: input.useRecommendedConfig }),
    });
  }
  setPersonalModelEnabled(providerId: string, modelId: string, enabled: boolean): Promise<unknown> {
    return this.sendRequest({ type: "set_personal_model_enabled", providerId, modelId, enabled });
  }
  deletePersonalModel(providerId: string, modelId: string): Promise<unknown> {
    return this.sendRequest({ type: "delete_personal_model", providerId, modelId });
  }
  renamePersonalModel(providerId: string, currentModelId: string, nextModelId: string): Promise<unknown> {
    return this.sendRequest({ type: "rename_personal_model", providerId, currentModelId, nextModelId });
  }
  reorderPersonalProviders(providerIds: string[]): Promise<unknown> {
    return this.sendRequest({ type: "reorder_personal_providers", providerIds });
  }
  reorderPersonalModels(providerId: string, modelIds: string[]): Promise<unknown> {
    return this.sendRequest({ type: "reorder_personal_models", providerId, modelIds });
  }
  setActiveProvider(selection: unknown): Promise<unknown> {
    return this.sendRequest({ type: "set_active_provider", selection });
  }
  fetchProviderModels(input: { apiType: string; baseUrl: string; apiKey?: string | null; headers?: Record<string, string> | null }): Promise<unknown> {
    return this.sendRequest({ type: "fetch_provider_models", apiType: input.apiType, baseUrl: input.baseUrl, apiKey: input.apiKey, headers: input.headers });
  }
  testProviderConnectivity(input: { apiType: string; baseUrl: string; apiKey?: string | null; headers?: Record<string, string> | null }): Promise<unknown> {
    return this.sendRequest({ type: "test_provider_connectivity", apiType: input.apiType, baseUrl: input.baseUrl, apiKey: input.apiKey, headers: input.headers });
  }
  // 原 persistSessionPermissionMode @179598 —— 会话权限模式持久化(面板级请求;
  // YKe.tryCommit/moveCommittedEntry 消费,modePersist 簇 2026-11-23 还原)
  persistSessionPermissionMode(sessionId: string, mode: string, previousSessionId?: string, carriedFromStore?: boolean): Promise<unknown> {
    return this.sendRequest({ type: "persist_session_permission_mode", sessionId, mode, previousSessionId, carriedFromStore });
  }
  enhancePrompt(text: string, opts: { model?: string; channelId?: string } = {}): Promise<{ text: string; unchanged?: boolean }> {
    return this.sendRequest({ type: "enhance_prompt", text, model: opts.model, channelId: opts.channelId }) as Promise<{ text: string; unchanged?: boolean }>;
  }
}
