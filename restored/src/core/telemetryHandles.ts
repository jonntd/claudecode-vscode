/**
 * telemetryHandles —— OpenTelemetry 指标句柄与遥测宿主状态（claude_code.* 计数器族）。
 *
 * 来源（bundle.pretty.js，只读还原）：
 *   - [4418-4422]  nie/rie 工厂（OTLP agent 缓存形状 / 宿主限流状态形状）
 *   - [4423-4595]  rH → TelemetryHandles（8 个 claude_code.* 计数器 + 事件日志缓冲 +
 *                  direct/proxied、strict/customer OTLP agent 缓存 + in-cluster 信任根）
 *
 * 原始压缩符号 → 新命名对照：
 *   nie  → createOtlpAgentFactoryCache
 *   rie  → createHostOtelState
 *   rH   → TelemetryHandles
 *   #b   → hostOtel（rie 形状：rateTokens/rateLastRefillMs/featureOkLogged/reportedDropReasons）
 *   #g   → otlpAgentFactories（nie 形状：direct|proxied × strict|customer）
 *   #a   → pendingEventBuffer（attach 前的事件缓冲，上限 100）
 *
 * 可观察契约（与原 bundle 逐字一致 —— 指标名/描述/单位为遥测契约面）：
 *   claude_code.session.count          "Count of CLI sessions started"
 *   claude_code.lines_of_code.count    "Count of lines of code modified, with the 'type' attribute …"
 *   claude_code.pull_request.count     "Number of pull requests created"
 *   claude_code.commit.count           "Number of git commits created"
 *   claude_code.cost.usage             "Cost of the Claude Code session"（unit "USD"）
 *   claude_code.token.usage            "Number of tokens used"（unit "tokens"）
 *   claude_code.code_edit_tool.decision "Count of code editing tool permission decisions …"
 *   claude_code.active_time.total      "Total active time in seconds"（unit "s"）
 *   omitUnits=true 时单位省略（r = (o) => omitUnits ? void 0 : o）
 */

import type {
  Counter,
  LoggerProvider,
  Meter,
  MeterProvider,
  MetricOptions,
  TracerProvider,
} from "../vendor/otelApi";

/** OTLP HTTP agent 工厂（跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由 OTLP 传输模块（undici/http agent）给出精确类型。
export type OtlpHttpAgentFactory = unknown;

/** in-cluster OTLP 信任根（PEM 集合等，跨批次类型）。 */
// TODO(接线): 原 bundle 由 in-cluster 传输模块给出精确类型。
export type InClusterOtlpTrustRoots = unknown;

/**
 * `nie`（@4418-4420）：OTLP agent 工厂缓存形状 —— direct/proxied × strict/customer 四格。
 */
export interface OtlpAgentFactoryCache {
  direct: { strict: OtlpHttpAgentFactory | null; customer: OtlpHttpAgentFactory | null };
  proxied: { strict: OtlpHttpAgentFactory | null; customer: OtlpHttpAgentFactory | null };
}

export function createOtlpAgentFactoryCache(): OtlpAgentFactoryCache {
  return { direct: { strict: null, customer: null }, proxied: { strict: null, customer: null } };
}

/** OTLP agent 的凭据通道（strict/customer）。 */
export type OtlpAgentChannel = "strict" | "customer";

/**
 * `rie`（@4421-4423）：宿主侧 OTel 发送状态（限流令牌、特性日志去重、已上报丢弃原因）。
 */
export interface HostOtelState {
  rateTokens: number | null;
  rateLastRefillMs: number | null;
  featureOkLogged: boolean;
  reportedDropReasons: Set<string>;
}

export function createHostOtelState(): HostOtelState {
  return {
    rateTokens: null,
    rateLastRefillMs: null,
    featureOkLogged: false,
    reportedDropReasons: new Set(),
  };
}

/** 计数器工厂：由 meter 构造具名 Counter（installMeter 的第二参 `t`）。 */
export type CounterFactory = (name: string, options: MetricOptions) => Counter;

/** 遥测统计存储（statsStore，跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由成本/统计追踪模块给出精确类型。
export type TelemetryStatsStore = unknown;

/**
 * 事件日志器（eventLogger，`#p`）。
 * 原实现来自日志后端（emit 单条事件）。
 * TODO(接线): 与 src/vendor/otelApi（logs 命名空间）或独立 event-logger 批次对齐。
 */
export interface EventLoggerLike {
  emit(event: unknown): void;
}

/** 事件日志器归属者标识（`#f`，attachEventLogger 的第二参）。 */
export type EventLoggerOwner = unknown;

/** 窗口关闭原因（`#m`，closeWindow 的入参，按原样透传）。 */
export type WindowCloseCause = unknown;

/**
 * `rH`（@4423-4595）：遥测句柄袋。
 * installMeter 绑定 meter 并创建 8 个 claude_code.* 计数器；
 * attachEventLogger 接管事件日志器并冲刷缓冲事件（上限 100）。
 */
export class TelemetryHandles {
  #e: Meter | null = null; // meter
  #t: Counter | null = null; // sessionCounter
  #n: Counter | null = null; // locCounter
  #i: Counter | null = null; // prCounter
  #s: Counter | null = null; // commitCounter
  #c: Counter | null = null; // costCounter
  #o: Counter | null = null; // tokenCounter
  #d: Counter | null = null; // codeEditToolDecisionCounter
  #u: Counter | null = null; // activeTimeCounter
  #l: TelemetryStatsStore | null = null; // statsStore
  #r: LoggerProvider | null = null; // loggerProvider
  #p: EventLoggerLike | null = null; // eventLogger
  #f: EventLoggerOwner | null = null; // eventLoggerOwner
  #a: unknown[] | null = []; // pendingEventBuffer（初始即"开窗"空缓冲；attach/closeWindow 后为 null）
  #m: WindowCloseCause | null = null; // windowCloseCause
  #b: HostOtelState = createHostOtelState(); // hostOtel
  #h: MeterProvider | null = null; // meterProvider
  #y: TracerProvider | null = null; // tracerProvider
  #_: unknown = null; // cachedTelemetryResource
  #g: OtlpAgentFactoryCache = createOtlpAgentFactoryCache(); // otlpAgentFactories
  #E: InClusterOtlpTrustRoots | null = null; // inClusterOtlpTrustRoots
  #v: OtlpHttpAgentFactory | null = null; // inClusterOtlpAgentFactory

  /**
   * 绑定 meter 并创建 8 个计数器；`omitUnits` 时计数器 option 省略 unit。
   */
  installMeter(meter: Meter, counterFactory: CounterFactory, { omitUnits = false }: { omitUnits?: boolean } = {}): void {
    this.#e = meter;
    const unit = (value: string | undefined) => (omitUnits ? undefined : value);
    this.#t = counterFactory("claude_code.session.count", { description: "Count of CLI sessions started" });
    this.#n = counterFactory("claude_code.lines_of_code.count", {
      description:
        "Count of lines of code modified, with the 'type' attribute indicating whether lines were added or removed and the 'model' attribute indicating which model made the change",
    });
    this.#i = counterFactory("claude_code.pull_request.count", { description: "Number of pull requests created" });
    this.#s = counterFactory("claude_code.commit.count", { description: "Number of git commits created" });
    this.#c = counterFactory("claude_code.cost.usage", { description: "Cost of the Claude Code session", unit: unit("USD") });
    this.#o = counterFactory("claude_code.token.usage", { description: "Number of tokens used", unit: unit("tokens") });
    this.#d = counterFactory("claude_code.code_edit_tool.decision", {
      description:
        "Count of code editing tool permission decisions (accept/reject) for Edit, Write, and NotebookEdit tools",
    });
    this.#u = counterFactory("claude_code.active_time.total", { description: "Total active time in seconds", unit: unit("s") });
  }

  meter(): Meter | null {
    return this.#e;
  }

  sessionCounter(): Counter | null {
    return this.#t;
  }

  locCounter(): Counter | null {
    return this.#n;
  }

  prCounter(): Counter | null {
    return this.#i;
  }

  commitCounter(): Counter | null {
    return this.#s;
  }

  costCounter(): Counter | null {
    return this.#c;
  }

  tokenCounter(): Counter | null {
    return this.#o;
  }

  codeEditToolDecisionCounter(): Counter | null {
    return this.#d;
  }

  activeTimeCounter(): Counter | null {
    return this.#u;
  }

  statsStore(): TelemetryStatsStore | null {
    return this.#l;
  }

  replaceStatsStore(value: TelemetryStatsStore | null): void {
    this.#l = value;
  }

  loggerProvider(): LoggerProvider | null {
    return this.#r;
  }

  replaceLoggerProvider(value: LoggerProvider | null): void {
    this.#r = value;
  }

  eventLogger(): EventLoggerLike | null {
    return this.#p;
  }

  eventLoggerOwner(): EventLoggerOwner | null {
    return this.#f;
  }

  /**
   * 接管事件日志器：有日志器时冲刷并清空 pending 缓冲（最多 100 条，逐条 emit）。
   */
  attachEventLogger(logger: EventLoggerLike | null, owner: EventLoggerOwner): void {
    this.#p = logger;
    this.#f = logger ? owner : null;
    if (!logger) return;
    const pending = this.#a;
    this.#a = null;
    if (pending) {
      for (const event of pending) logger.emit(event);
    }
  }

  /** 缓冲一条 pending 事件；无窗口（缓冲为 null）或已满 100 条时拒绝。 */
  bufferPendingEvent(event: unknown): boolean {
    if (this.#a === null || this.#a.length >= 100) return false;
    this.#a.push(event);
    return true;
  }

  /** 关窗：清空缓冲并记录关闭原因。 */
  closeWindow(cause: WindowCloseCause): void {
    this.#a = null;
    this.#m = cause;
  }

  windowCloseCause(): WindowCloseCause | null {
    return this.#m;
  }

  /** 缓冲非 null 即视为开窗（初始/复位后为开窗空缓冲）。 */
  isWindowOpen(): boolean {
    return this.#a !== null;
  }

  hostOtel(): HostOtelState {
    return this.#b;
  }

  meterProvider(): MeterProvider | null {
    return this.#h;
  }

  replaceMeterProvider(value: MeterProvider | null): void {
    this.#h = value;
  }

  tracerProvider(): TracerProvider | null {
    return this.#y;
  }

  replaceTracerProvider(value: TracerProvider | null): void {
    this.#y = value;
  }

  cachedTelemetryResource(): unknown {
    return this.#_;
  }

  replaceCachedTelemetryResource(value: unknown): void {
    this.#_ = value;
  }

  /** proxied=true 取 proxied 通道，否则 direct；通道为 strict|customer。 */
  cachedOtlpHttpAgentFactory(proxied: boolean, channel: OtlpAgentChannel): OtlpHttpAgentFactory | null {
    return this.#g[proxied ? "proxied" : "direct"][channel];
  }

  replaceCachedOtlpHttpAgentFactory(proxied: boolean, channel: OtlpAgentChannel, factory: OtlpHttpAgentFactory | null): void {
    this.#g[proxied ? "proxied" : "direct"][channel] = factory;
  }

  inClusterOtlpTrustRoots(): InClusterOtlpTrustRoots | null {
    return this.#E;
  }

  replaceInClusterOtlpTrustRoots(value: InClusterOtlpTrustRoots | null): void {
    this.#E = value;
  }

  inClusterOtlpAgentFactory(): OtlpHttpAgentFactory | null {
    return this.#v;
  }

  replaceInClusterOtlpAgentFactory(value: OtlpHttpAgentFactory | null): void {
    this.#v = value;
  }

  reset(): void {
    this.#e = null;
    this.#t = null;
    this.#n = null;
    this.#i = null;
    this.#s = null;
    this.#c = null;
    this.#o = null;
    this.#d = null;
    this.#u = null;
    this.#l = null;
    this.#r = null;
    this.#p = null;
    this.#f = null;
    this.#a = [];
    this.#m = null;
    this.#b = createHostOtelState();
    this.#h = null;
    this.#y = null;
    this.#_ = null;
    this.#g = createOtlpAgentFactoryCache();
    this.#E = null;
    this.#v = null;
  }
}
