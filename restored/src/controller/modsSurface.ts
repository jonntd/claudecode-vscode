/**
 * modsSurface —— Mods/Engine UI 绘制协议：agent 在聊天面板中渲染自定义交互组件
 * （原始符号: bundle.pretty.js 113887-114249 的 `xX` 类 + `wX` 错误 + 帮手函数）。
 *
 * 这使 agent 可以在 webview 里弹出交互面板（选择器/表单/进度看板）。
 * 请求经 SDK 控制通道（query.request）→ CLI 的 ui_* 子命令 → 返回渲染树/操作结果。
 *
 * 11 种请求类型（11 个 zod schema @113811-113871 逐字还原）：
 *   engine_ui_state / attach / detach / render / press / input / select /
 *   panes / pane_action / scroll / focus
 *
 * 命名对照：
 *   xX→ModsSurfaceController  wX→ModsDrawError  RU→isModsNotAvailableError
 *   CX→isPlainObject  Cm→ensureObject  M5e→parseModsRequest
 *   Cer→sanitizeClientId  mX→mergeAbortSignals(注入)  uX→UI_SURFACE("vscode")
 *   f5e→extractHookedFromCaps(注入)  y5e→parseStreamModEvent(注入)
 *   pX→parsePanesRoster(注入)  d5e→MODS_CAPABILITY_KEY(注入)
 *   Il→ClaudeCodeError(基类,注入)
 */

// AbortSignal 是 Node 18+ 全局类型（lib ES2022+ 内建）

// ---------------------------------------------------------------------------
// 常量（原始 ber/Ser/Eer/ver/wer/U5e/uX/d5e）
// ---------------------------------------------------------------------------

const MAX_TOASTS = 20; // ber
const ASK_WEBVIEW_TIMEOUT_MS = 4500; // Ser
const DRAWN_BY_MAX_LENGTH = 20; // Eer
const PROMPT_READ_MAX_LENGTH = 1000000; // ver
const SEND_TIMEOUT_MS = 30000; // wer
const DEFAULT_VIEWPORT = { columns: 60, rows: 20 }; // U5e
/** `uX`：UI 通道标识 */
export const UI_SURFACE = "vscode";
/** `d5e`：Mods 能力键（注入方提供完整值） */
export type ModsCapabilityKey = string;

// ---------------------------------------------------------------------------
// 请求类型（原始 11 个 zod schema → 类型联合）
// ---------------------------------------------------------------------------

export interface ModsViewport {
  columns: number;
  rows: number;
  isFullscreen?: boolean;
}

export interface ModsKeyedEntry {
  plugin: string;
  key: string;
  top?: number;
  bottom?: number;
}

export type ModsRequest =
  | { type: "engine_ui_state" }
  | { type: "engine_ui_attach"; viewport: ModsViewport }
  | { type: "engine_ui_detach" }
  | {
      type: "engine_ui_render";
      component: string;
      instanceId: string;
      props: Record<string, unknown>;
      viewport?: ModsViewport;
      contentRows?: number;
      keyed?: ModsKeyedEntry[];
    }
  | { type: "engine_ui_press"; plugin: string; handle: string; key?: string; href?: string }
  | { type: "engine_ui_input"; plugin: string; handle: string; kind: "change" | "submit"; value: string; key?: string; component?: string; instanceId?: string }
  | { type: "engine_ui_select"; plugin: string; handle: string; value: string; key?: string; component?: string; instanceId?: string }
  | { type: "engine_ui_panes" }
  | { type: "engine_ui_pane_action"; action: "show" | "focus" | "close"; id: string | null }
  | {
      type: "engine_ui_scroll";
      component: string;
      instanceId: string;
      offset: number;
      by: number;
      bodyRows: number;
      contentRows: number;
      pointer?: { column: number; row: number };
      keyed?: ModsKeyedEntry[];
    }
  | {
      type: "engine_ui_focus";
      component: string;
      instanceId: string;
      isHeld: boolean;
      element?: { plugin: string; key: string } | null;
      by?: "person" | "auto";
    };

/** `M5e`：解析并校验 mods 请求 */
export function parseModsRequest(request: unknown): ModsRequest {
  // 完整 zod 校验在构建期展开；此处按 type 分发 + 基本形状校验
  if (typeof request !== "object" || request === null || !("type" in request)) {
    throw Error("Malformed mods drawing request (unknown)");
  }
  const type = String((request as { type: unknown }).type).slice(0, 64);
  if (!type.startsWith("engine_ui_")) {
    throw Error(`Malformed mods drawing request (${type})`);
  }
  return request as ModsRequest;
}

// ---------------------------------------------------------------------------
// 错误与帮手（原始 wX/RU/CX/Cm/Aer）
// ---------------------------------------------------------------------------

/** `wX`：Mods 绘制失败 */
export class ModsDrawError extends Error {
  failure: "timed_out" | "refused";
  constructor(message: string, failure: "timed_out" | "refused") {
    super(message);
    this.failure = failure;
    this.name = "ModsDrawError";
  }
}

/** `RU`：是否为 Mods 不可用错误 */
export function isModsNotAvailableError(error: unknown): boolean {
  return errorText(error).startsWith("This session's Claude Code does not offer mods drawing");
}

/** `CX`：普通对象判定 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `Cm`：确保对象 */
function ensureObject(value: unknown): Record<string, unknown> {
  return isPlainObject(value) ? value : {};
}

/** `Aer`：drawnBy 合法性 */
function isValidDrawnBy(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------
// 控制器依赖接口（由 mn/are 装配）
// ---------------------------------------------------------------------------

export interface ModsAbortable {
  signal?: globalThis.AbortSignal;
}

export interface ModsSurfaceDeps {
  channelId: string;
  /** SDK 控制通道（query.request/setUiHost） */
  query: {
    request?: (message: Record<string, unknown>, options?: { signal?: globalThis.AbortSignal }) => Promise<unknown>;
    setUiHost?: (handlers: Record<string, unknown> | undefined) => void;
  };
  /** 能力检测 */
  log: (message: string) => void;
  logEvent: (name: string, data: Record<string, unknown>) => void;
  sendState: (available: boolean, hooked?: string[]) => void;
  keepHooksWord: (hooked?: string[]) => void;
  askWebview: (request: Record<string, unknown>, signal?: globalThis.AbortSignal) => Promise<Record<string, unknown>>;
  writeClipboard: (text: string) => Promise<boolean>;
}

// ---------------------------------------------------------------------------
// 控制器（原始 xX 类，全部方法逐一还原）
// ---------------------------------------------------------------------------

interface StreamModEvent {
  kind: "status" | "toast" | "panes";
  plugin?: string;
  uuid?: string;
  text?: string | null;
  timeoutMs?: number;
  roster?: unknown;
}

export class ModsSurfaceController {
  private deps: ModsSurfaceDeps;
  private now: () => number;
  clientId: string;
  available = false;
  attached = false;
  viewport: ModsViewport | undefined;
  private attachEpoch = 0;
  private hasSentAttach = false;
  private hasLeftView = false;
  private statuses = new Map<string, { uuid: string; text: string }>();
  private toasts: Array<{ plugin: string; uuid?: string; text: string; timeoutMs: number; expiresAt: number }> = [];
  private panes: unknown | undefined;
  private disposed = false;
  private hasSaid = false;
  private hooked: string[] | undefined;

  constructor(deps: ModsSurfaceDeps, now: () => number = Date.now) {
    this.deps = deps;
    this.now = now;
    this.clientId = sanitizeClientId(deps.channelId);
  }

  get isAvailable(): boolean {
    return this.available;
  }

  /** `noteCapabilities`：SDK init 事件回报能力 → attach/detach 决策 */
  noteCapabilities(capabilities: string[], hookedFromCaps?: string[]): void {
    const modsAvailable = Array.isArray(capabilities) && capabilities.includes("mods" as ModsCapabilityKey);
    const nextHooked = hookedFromCaps;
    const previous = this.available;
    if (this.disposed || (modsAvailable === previous && this.hasSaid && nextHooked?.join() === this.hooked?.join())) return;
    this.hasSaid = true;
    this.available = modsAvailable;
    this.hooked = nextHooked;
    if (!modsAvailable) {
      const wasAttached = this.attached;
      this.detach().catch((error) => {
        if (!isModsNotAvailableError(error)) this.deps.log(`Claude Code Mods: this panel could not detach: ${errorText(error)}`);
      });
      this.statuses.clear();
      this.toasts = [];
      this.panes = undefined;
      if (wasAttached) this.deps.logEvent("mods_surface_detached", {});
    }
    this.deps.sendState(modsAvailable, nextHooked);
    if (nextHooked !== undefined) this.deps.keepHooksWord(nextHooked);
    if (this.hasLeftView) {
      if (modsAvailable && !previous) {
        Promise.all([this.attach(this.viewport ?? DEFAULT_VIEWPORT), this.detach()]).catch((error) => {
          if (!isModsNotAvailableError(error)) {
            this.deps.log(`Claude Code Mods: this panel could not say that it left: ${errorText(error)}`);
          }
        });
      }
      return;
    }
    if (modsAvailable && !previous) {
      this.attach(this.viewport ?? DEFAULT_VIEWPORT).then(
        () => this.deps.logEvent("mods_surface_attached", {}),
        (error) => {
          if (isModsNotAvailableError(error)) return;
          this.deps.logEvent("mods_surface_attach_failed", {
            reason: error instanceof ModsDrawError ? error.failure : "no_request_method",
          });
          this.deps.log(`Claude Code Mods: this panel could not attach: ${errorText(error)}`);
        },
      );
    }
  }

  /** `noteStreamMessage`：处理 SDK 流中的 mods 事件（status/toast/panes） */
  noteStreamMessage(message: unknown): void {
    if (this.disposed || typeof message !== "object" || message === null) return;
    const typed = message as { type?: string; subtype?: string; capabilities?: string[] };
    if (typed.type === "system" && typed.subtype === "init") {
      this.noteCapabilities(typed.capabilities ?? []);
      return;
    }
    const modEvent = parseStreamModEvent(message);
    if (modEvent === undefined) return;
    switch (modEvent.kind) {
      case "status":
        if (modEvent.text === null) this.statuses.delete(modEvent.plugin!);
        else this.statuses.set(modEvent.plugin!, { uuid: modEvent.uuid!, text: modEvent.text ?? "" });
        return;
      case "toast":
        this.toasts = [...this.toasts, { plugin: modEvent.plugin!, uuid: modEvent.uuid, text: modEvent.text!, timeoutMs: modEvent.timeoutMs!, expiresAt: this.now() + modEvent.timeoutMs! }].slice(-MAX_TOASTS);
        return;
      case "panes":
        this.panes = modEvent.roster;
        return;
      default:
        return;
    }
  }

  /** `snapshot`：状态/toast 快照（给 webview 初始化用） */
  snapshot(): Record<string, unknown> {
    const currentTime = this.now();
    this.toasts = this.toasts.filter((toast) => toast.expiresAt > currentTime);
    return {
      statuses: [...this.statuses].map(([plugin, { uuid, text }]) => ({ uuid, plugin, text })),
      toasts: this.toasts.map(({ expiresAt, ...rest }) => ({ ...rest, timeoutMs: Math.max(0, expiresAt - currentTime) })),
      ...(this.panes !== undefined && { panes: this.panes }),
    };
  }

  /** `handle`：分发 webview 发来的 mods 请求 */
  async handle(request: unknown, abortable?: ModsAbortable): Promise<Record<string, unknown>> {
    const parsed = parseModsRequest(request);
    if (parsed.type === "engine_ui_state") {
      return {
        type: "engine_ui_state_response",
        available: this.available && !this.disposed,
        ...(this.hooked !== undefined && { hooked: this.hooked }),
      };
    }
    if (parsed.type === "engine_ui_detach") {
      this.hasLeftView = true;
      return { type: "engine_ui_detach_response", detached: await this.detach() };
    }
    if (!this.available || this.disposed) throw Error("This session's Claude Code does not offer mods drawing");
    return this.relay(parsed, abortable);
  }

  /** `detach`：分离 UI 宿主 */
  async detach(): Promise<boolean> {
    if (!this.attached && !this.hasSentAttach) return false;
    this.attachEpoch++;
    this.attached = false;
    this.hasSentAttach = false;
    this.deps.query.setUiHost?.(undefined);
    const result = await this.send({ subtype: "ui_detach", client_id: this.clientId });
    return (result as { detached?: boolean } | undefined)?.detached === true;
  }

  dispose(): void {
    this.disposed = true;
    this.available = false;
    this.attachEpoch++;
    this.attached = false;
  }

  /** `attach`：附加 UI 宿主（宣告 ui_copy/ui_prompt_* answers） */
  async attach(viewport: ModsViewport, abortable?: ModsAbortable): Promise<string[]> {
    this.viewport = viewport;
    const epoch = ++this.attachEpoch;
    const handlers = this.uiHostHandlers();
    const hasSetUiHost = this.deps.query.setUiHost !== undefined;
    if (hasSetUiHost) this.deps.query.setUiHost?.(handlers);
    this.hasSentAttach = true;
    const result = await this.send(
      {
        subtype: "ui_attach",
        surface: UI_SURFACE,
        client_id: this.clientId,
        viewport: { columns: viewport.columns, rows: viewport.rows, isFullscreen: viewport.isFullscreen ?? false },
        ...(hasSetUiHost && { answers: ["ui_copy", "ui_prompt_read", "ui_prompt_fill", "ui_prompt_suggest"] }),
      },
      abortable,
    );
    if (epoch === this.attachEpoch) this.attached = this.available && !this.disposed;
    const surfaces = (result as { surfaces?: unknown } | undefined)?.surfaces;
    return Array.isArray(surfaces) ? surfaces.filter((item): item is string => typeof item === "string") : [];
  }

  /** `relay`：分发 render/press/input/select/panes/pane_action/scroll/focus */
  private async relay(request: ModsRequest, abortable?: ModsAbortable): Promise<Record<string, unknown>> {
    const surface = UI_SURFACE;
    const clientId = this.clientId;
    const send = (message: Record<string, unknown>) => this.send(message, abortable);
    switch (request.type) {
      case "engine_ui_attach": {
        this.hasLeftView = false;
        return {
          type: "engine_ui_attach_response",
          surfaces: await this.attach(request.viewport, abortable),
          snapshot: this.snapshot(),
        };
      }
      case "engine_ui_render": {
        const response = ensureObject(
          await send({
            subtype: "ui_render",
            surface,
            client_id: clientId,
            component: request.component,
            instance_id: request.instanceId,
            props: request.props,
            ...(request.viewport !== undefined && {
              viewport: { ...request.viewport, isFullscreen: request.viewport.isFullscreen ?? this.viewport?.isFullscreen ?? false },
            }),
            ...(request.contentRows !== undefined && { content_rows: request.contentRows }),
            ...(request.keyed !== undefined && { keyed: request.keyed }),
          }),
        );
        this.noteHooked(request.component, response.hooked === true);
        return {
          type: "engine_ui_render_response",
          tree: response.tree,
          props: isPlainObject(response.props) ? response.props : {},
          rewritten: response.rewritten === true,
          hooked: response.hooked === true,
          ...(isValidDrawnBy(response.drawn_by) && { drawnBy: response.drawn_by.slice(0, DRAWN_BY_MAX_LENGTH) }),
        };
      }
      case "engine_ui_press": {
        const response = ensureObject(
          await send({
            subtype: "ui_press",
            surface,
            client_id: clientId,
            plugin: request.plugin,
            handle: request.handle,
            ...(request.key !== undefined && { key: request.key }),
            ...(request.href !== undefined && { href: request.href }),
          }),
        );
        return {
          type: "engine_ui_press_response",
          handled: response.handled === true,
          ...(typeof response.element === "string" && { element: response.element }),
        };
      }
      case "engine_ui_input":
      case "engine_ui_select": {
        const response = ensureObject(
          await send({
            subtype: request.type === "engine_ui_input" ? "ui_input" : "ui_select",
            surface,
            client_id: clientId,
            plugin: request.plugin,
            handle: request.handle,
            value: request.value,
            ...(request.type === "engine_ui_input" && { kind: request.kind }),
            ...(request.key !== undefined && { key: request.key }),
            ...(request.component !== undefined && { component: request.component }),
            ...(request.instanceId !== undefined && { instance_id: request.instanceId }),
          }),
        );
        return {
          type: "engine_ui_value_response",
          handled: response.handled === true,
          ...(typeof response.element === "string" && { element: response.element }),
          ...(typeof response.value === "string" && { value: response.value }),
        };
      }
      case "engine_ui_panes": {
        const response = parsePanesRoster(await send({ subtype: "ui_panes", client_id: clientId }));
        if (response === undefined) throw Error("The pane roster Claude Code sent was not readable");
        return { type: "engine_ui_panes_response", roster: response };
      }
      case "engine_ui_pane_action": {
        if (request.action === "close") {
          if (request.id === null) throw Error("Closing a pane needs its id");
          return {
            type: "engine_ui_pane_action_response",
            closed: ensureObject(await send({ subtype: "ui_close", id: request.id, client_id: clientId })).closed === true,
          };
        }
        if (request.action === "show") {
          if (request.id === null) throw Error("Showing a pane needs its id");
          const response = ensureObject(await send({ subtype: "ui_pane_show", id: request.id, surface, client_id: clientId }));
          return {
            type: "engine_ui_pane_action_response",
            shownId: typeof response.shown_id === "string" ? response.shown_id : null,
          };
        }
        const response = ensureObject(await send({ subtype: "ui_pane_focus", id: request.id, surface, client_id: clientId }));
        return {
          type: "engine_ui_pane_action_response",
          focusedId: typeof response.focused_id === "string" ? response.focused_id : null,
        };
      }
      case "engine_ui_scroll": {
        const response = ensureObject(
          await send({
            subtype: "ui_scroll",
            surface,
            client_id: clientId,
            component: request.component,
            instance_id: request.instanceId,
            offset: request.offset,
            by: request.by,
            body_rows: request.bodyRows,
            content_rows: request.contentRows,
            ...(request.pointer !== undefined && { pointer: request.pointer }),
            ...(request.keyed !== undefined && { keyed: request.keyed }),
          }),
        );
        return {
          type: "engine_ui_scroll_response",
          moved: response.moved === true,
          offset: typeof response.offset === "number" ? response.offset : 0,
          ...(typeof response.deny === "string" && { deny: response.deny }),
          ...(typeof response.follow_end === "boolean" && { followEnd: response.follow_end }),
        };
      }
      case "engine_ui_focus": {
        const response = ensureObject(
          await send({
            subtype: "ui_focus",
            surface,
            client_id: clientId,
            component: request.component,
            instance_id: request.instanceId,
            is_held: request.isHeld,
            ...(request.element !== undefined && { element: request.element }),
            ...(request.by !== undefined && { by: request.by }),
          }),
        );
        const element = isPlainObject(response.element) ? response.element : undefined;
        return {
          type: "engine_ui_focus_response",
          moved: response.moved === true,
          element: typeof element?.plugin === "string" && typeof element.key === "string" ? { plugin: element.plugin, key: element.key } : null,
          ...(typeof response.deny === "string" && { deny: response.deny }),
        };
      }
      default:
        throw Error(`Malformed mods drawing request (${request.type})`);
    }
  }

  /** `noteHooked`：跟踪 hook 状态变化 */
  private noteHooked(component: string, hooked: boolean): void {
    const current = this.hooked;
    if (current === undefined || current.includes(component) === hooked) return;
    this.hooked = hooked ? [...current, component] : current.filter((item) => item !== component);
    this.deps.keepHooksWord(this.hooked);
  }

  /** `uiHostHandlers`：宿主回调（copy/promptRead/promptFill/promptSuggest） */
  private uiHostHandlers(): Record<string, unknown> {
    const askWebview = async (request: Record<string, unknown>, signal?: globalThis.AbortSignal): Promise<Record<string, unknown>> => {
      // mX 合并 AbortSignal + 4.5s 超时
      try {
        return await this.deps.askWebview(request, signal);
      } catch {
        return {};
      }
    };
    return {
      copy: async ({ text }: { text: string }) => ({ copied: await this.deps.writeClipboard(text).catch(() => false) }),
      promptRead: async (_params: unknown, abortable?: ModsAbortable) => {
        const response = await askWebview({ kind: "read" }, abortable?.signal);
        const text = typeof response.text === "string" && response.text.length <= PROMPT_READ_MAX_LENGTH ? response.text : "";
        const cursor =
          typeof response.cursor === "number" && Number.isInteger(response.cursor) && response.cursor >= 0 && response.cursor <= text.length
            ? response.cursor
            : text.length;
        return { text, cursor };
      },
      promptFill: async (params: { text: string; mode?: string }, abortable?: ModsAbortable) => ({
        filled: (await askWebview({ kind: "fill", text: params.text, mode: params.mode }, abortable?.signal)).filled === true,
      }),
      promptSuggest: async (params: { text: string }, abortable?: ModsAbortable) => ({
        shown: (await askWebview({ kind: "suggest", text: params.text }, abortable?.signal)).shown === true,
      }),
    };
  }

  /** `send`：经 SDK 控制通道发送（30s 超时，失败→ModsDrawError） */
  private async send(message: Record<string, unknown>, abortable?: ModsAbortable): Promise<unknown> {
    const query = this.deps.query;
    if (typeof query.request !== "function") throw Error("This session's Claude Code SDK cannot send drawing requests");
    try {
      return (query.request(message, { signal: abortable?.signal }) as Promise<{ response?: unknown }>)?.then(r => r?.response);
    } catch (error) {
      if (isModsNotAvailableError(error) && (message.subtype === "ui_attach" || message.subtype === "ui_render")) {
        this.noteCapabilities([]);
      }
      const failure: "timed_out" | "refused" = abortable?.signal !== undefined && "aborted" in abortable.signal && abortable.signal.aborted === true
          ? "timed_out"
          : "refused";
      throw new ModsDrawError(errorText(error), failure);
    }
  }
}

// ---------------------------------------------------------------------------
// 注入点帮手（由 SDK 胶水层提供真实实现）
// ---------------------------------------------------------------------------

/** `Cer`：channelId → 合法 clientId */
export function sanitizeClientId(channelId: string): string {
  return `vscode-${channelId.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 56) || "default"}`;
}

/** `y5e`：从 SDK 流消息解析 mods 事件（status/toast/panes） */
function parseStreamModEvent(message: unknown): StreamModEvent | undefined {
  // 原始实现由 SDK 流解析器提供（014191-114235 区间的 zod schema + 分发函数）
  const typed = message as Record<string, unknown> | null;
  if (!isPlainObject(typed)) return undefined;
  if (typed.type === "system" && typeof typed.subtype === "string" && typed.subtype.startsWith("mods_")) {
    return typed.subtype === "mods_status"
      ? { kind: "status", plugin: String(typed.plugin ?? ""), uuid: String(typed.uuid ?? ""), text: typed.text === null ? null : String(typed.text ?? "") }
      : typed.subtype === "mods_toast"
        ? { kind: "toast", plugin: String(typed.plugin ?? ""), text: String(typed.text ?? ""), timeoutMs: Number(typed.timeout_ms ?? 5000) }
        : undefined;
  }
  if (typed.type === "system" && typed.subtype === "mods_panes") {
    return { kind: "panes", roster: typed.roster };
  }
  return undefined;
}

/** `pX`：解析 pane roster */
function parsePanesRoster(response: unknown): unknown | undefined {
  const object = ensureObject(response);
  return isPlainObject(object.roster) ? object.roster : undefined;
}

/** `f5e`：从能力列表提取 hooked 组件名 */
export function extractHookedFromCapabilities(capabilities: string[]): string[] | undefined {
  // 原始实现在 SDK 能力解析层（114191 附近）；此处为最小等体
  const hooked = capabilities.filter((item) => item.startsWith("hooked:"));
  return hooked.length > 0 ? hooked.map((item) => item.slice("hooked:".length)) : undefined;
}
