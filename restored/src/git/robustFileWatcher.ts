/**
 * robustFileWatcher —— fs.watch + 轮询 fallback + 事件丢失检测的健壮文件监视器
 * （原始模块 `M6` / `Ake`）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [28803-28814]  fL（watchFileReportingErrors：fs.watchFile 包装，回调异常
 *                    与注册异常均吞掉并记错误日志）
 *   - [28816-28819]  M6 模块 init（Cke = require("fs")）
 *   - [28821-28823]  hL（usesConfigWatchEvents：CLAUDE_CODE_CONFIG_WATCH_EVENTS
 *                    且平台为 linux）
 *   - [28824-28831]  xke（directoryIdentityKey：dev:ino 或 "absent"）
 *   - [28832-28866]  U6 类（RobustFileWatcher）：arm（fs.watch 目录事件）、
 *                    poll（fs.watchFile 轮询）、pollInstead（降级轮询 +
 *                    file_watch_fell_back_to_polling 事件）、logMissedChange
 *                    （file_watch_missed_change @28874）、statSoon/statNow
 *                    （settle 去抖）
 *   - [28867-28870]  Ake 模块 init（mL = fs, op = path）
 *
 * 依赖注入说明：
 *   - `we`/`to`/`Xd`（调试日志/错误日志/遥测事件，bundle [8089]/[17054]/[27356]）
 *     以 WatcherLogSink 注入，默认落 console（产物内为外部模块，未在本区间）；
 *   - `$t()`（SafeFs 门面，src/core/safeFs.ts 已还原）的 stat/statBigint/realpath
 *     以 WatcherFs 注入，默认为 node fs/promises 直连（门面仅为慢操作插桩包装，
 *     语义等价）；
 *   - `_t()`（平台判定）import 自 src/env/platformInfo.ts（_t 的 1:1 还原）；
 *   - `ln.CLAUDE_CODE_CONFIG_WATCH_EVENTS`（环境常量表）直接读
 *     process.env.CLAUDE_CODE_CONFIG_WATCH_EVENTS（xt 布尔语义：源为 `&&` 短路，
 *     非空字符串即真值——与 xt() 的 "1/true/yes/on" 不同，此处忠实保留源语义）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   fL  → watchFileReportingErrors   Cke  → watcherFsSync（fs）
 *   hL  → usesConfigWatchEvents      xke  → directoryIdentityKey
 *   U6  → RobustFileWatcher          Ake  → （模块 init）
 *   mL  → watcherFs（fs）            op   → path
 *   we  → logDebug                   to   → logError
 *   Xd  → logTelemetryEvent          Ft   → errorToMessage
 *   $t  → getSafeFs（注入为 WatcherFs）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 日志串："Watching ${dir} for changes to ${name}"、
 *     "Cannot watch for changes to ${file} (${description}); checking it every
 *     ${fallbackPollMs}ms instead"
 *   - 遥测事件名："file_watch_fell_back_to_polling"（字段 watched/cause）、
 *     "file_watch_missed_change"（字段 watched/directory，取值
 *     "absent"|"unchanged"|"replaced"）
 *   - 降级原因串："watcher_error"、"cannot_watch"、"directory_event"、
 *     "missed_change"；目录事件描述
 *     "its directory was probably removed or renamed"、丢失描述
 *     "a change went unnoticed"
 *   - 降级只发生一次（gaveUpOnEvents）；目录 rename 且为目录自身时降级；
 *     轮询回调里 mtime 变化且非 statting → 记丢失并降级
 *   - settle 定时器 unref；监视 persistent:false
 */

import * as nodeFs from "fs";
import * as nodePath from "path";

import { getPlatformKind } from "../env/platformInfo";

// ============================================================================
// 依赖注入面
// ============================================================================

/** `we`/`to`/`Xd` 的注入面（默认 console 落地）。 */
export interface WatcherLogSink {
  logDebug(message: string, options?: { level?: string }): void;
  logError(error: unknown): void;
  logTelemetryEvent(level: string, event: string, fields?: Record<string, unknown>): void;
}

const defaultLogSink: WatcherLogSink = {
  logDebug(message) {
    void message;
  },
  logError(error) {
    void error;
  },
  logTelemetryEvent() {},
};

/** 日志注入点（原始 `we`/`to`/`Xd` 位于 bundle 外部模块；宿主可覆写）。 */
export let watcherLogSink: WatcherLogSink = defaultLogSink;
export function setWatcherLogSink(sink: WatcherLogSink): void {
  watcherLogSink = sink;
}

/** `Ft`（bundle [112-114]）：error → message。 */
function errorToMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** `$t()` 消费面（stat/statBigint/realpath）的注入面。 */
export interface WatcherFs {
  stat(path: string): Promise<{ mtimeMs: number; size: number }>;
  statBigint(path: string): Promise<{ dev: unknown; ino: unknown }>;
  realpath(path: string): Promise<string>;
}

const defaultWatcherFs: WatcherFs = {
  async stat(pathText) {
    return nodeFs.promises.stat(pathText);
  },
  async statBigint(pathText) {
    return nodeFs.promises.stat(pathText, { bigint: true }) as unknown as { dev: unknown; ino: unknown };
  },
  async realpath(pathText) {
    return nodeFs.promises.realpath(pathText);
  },
};

/** fs 门面注入点（原始为 `$t()` SafeFs 门面）。 */
export let watcherFs: WatcherFs = defaultWatcherFs;
export function setWatcherFs(fs: WatcherFs): void {
  watcherFs = fs;
}

// ============================================================================
// fL / M6（@28803-28819）
// ============================================================================

/** `fL`（@28803-28813）：fs.watchFile 包装；回调与注册异常都吞掉并记错误日志。 */
export function watchFileReportingErrors(
  file: string,
  options: { interval: number; persistent: boolean },
  listener: (current: nodeFs.Stats, previous: nodeFs.Stats) => void,
): (current: nodeFs.Stats, previous: nodeFs.Stats) => void {
  let wrapped = (current: nodeFs.Stats, previous: nodeFs.Stats) => {
    try {
      listener(current, previous);
    } catch (error) {
      watcherLogSink.logError(error);
    }
  };
  try {
    nodeFs.watchFile(file, options, wrapped);
  } catch (error) {
    watcherLogSink.logError(error);
  }
  return wrapped;
}

// ============================================================================
// hL / xke（@28821-28831）
// ============================================================================

/** `hL`（@28821-28823）：是否用 linux inotify 事件（需环境开关）。 */
export function usesConfigWatchEvents(): boolean {
  return Boolean(process.env.CLAUDE_CODE_CONFIG_WATCH_EVENTS) && getPlatformKind() === "linux";
}

/** `xke`（@28824-28831）：目录身份键 `dev:ino`；不可读记 "absent"。 */
async function directoryIdentityKey(directory: string): Promise<string> {
  try {
    let { dev, ino } = await watcherFs.statBigint(directory);
    return `${dev}:${ino}`;
  } catch {
    return "absent";
  }
}

// ============================================================================
// U6（@28832-28866）
// ============================================================================

/** 监视选项（`options`）。 */
export interface RobustWatcherOptions {
  /** `watch`：目录事件源（默认 fs.watch）。 */
  watch?: typeof nodeFs.watch;
  /** `safetyPollMs`：事件监视之外的安全轮询间隔。 */
  safetyPollMs: number;
  /** `fallbackPollMs`：降级后的轮询间隔。 */
  fallbackPollMs: number;
  /** `settleMs`：事件去抖。 */
  settleMs: number;
  /** `label`：遥测字段 `watched`。 */
  label: string;
}

/** `U6`（@28832-28866）：单文件的健壮监视器。 */
export class RobustFileWatcher {
  file: string;
  options: RobustWatcherOptions;
  onStat: (stat: { mtimeMs: number; size: number }) => void;
  watcher: nodeFs.FSWatcher | undefined = void 0;
  watchedDirectory: string | undefined = void 0;
  pollListener: ((current: nodeFs.Stats, previous: nodeFs.Stats) => void) | undefined = void 0;
  pollMs: number | undefined = void 0;
  lastStatMtimeMs: number | undefined = void 0;
  gaveUpOnEvents = false;
  settleTimer: ReturnType<typeof setTimeout> | undefined = void 0;
  arming = false;
  statting = false;
  closed = false;

  private statAfterSettle = () => {
    this.settleTimer = void 0;
    void this.statNow();
  };

  constructor(file: string, options: RobustWatcherOptions, onStat: (stat: { mtimeMs: number; size: number }) => void) {
    this.file = file;
    this.options = options;
    this.onStat = onStat;
    void this.arm();
  }

  /** `close`（@28844-28844） */
  close(): void {
    this.closed = true;
    clearTimeout(this.settleTimer);
    this.stopPolling();
    this.dropWatcher();
  }

  /** `target`（@28846-28851）：realpath 失败回退原路径。 */
  async target(): Promise<string> {
    try {
      return await watcherFs.realpath(this.file);
    } catch {
      return this.file;
    }
  }

  /** `arm`（@28853-28876）：对目标目录挂 fs.watch；目录自身 rename → 降级。 */
  async arm(): Promise<void> {
    this.arming = true;
    let target = await this.target();
    this.watchedDirectory = await directoryIdentityKey(nodePath.dirname(target));
    this.arming = false;
    if (this.closed) return;
    let baseName = nodePath.basename(target);
    let parentName = nodePath.basename(nodePath.dirname(target));
    try {
      let watchImpl = this.options.watch ?? nodeFs.watch;
      let handle = watchImpl(nodePath.dirname(target), { persistent: false }, (eventType, filename) => {
        if (this.watcher !== handle) return;
        if (filename === null || filename === baseName) this.statSoon();
        else if (eventType === "rename" && filename === parentName)
          this.pollInstead(handle, "directory_event", "its directory was probably removed or renamed");
      });
      handle.on("error", (error) => this.pollInstead(handle, "watcher_error", errorToMessage(error)));
      this.watcher = handle;
    } catch (error) {
      this.pollInstead(void 0, "cannot_watch", errorToMessage(error));
      return;
    }
    watcherLogSink.logDebug(`Watching ${nodePath.dirname(target)} for changes to ${baseName}`);
    this.poll(this.options.safetyPollMs);
    this.statSoon();
  }

  /** `poll`（@28877-28895）：安全轮询；mtime 变化且事件未捕获 → 记丢失并降级。 */
  poll(interval: number): void {
    this.stopPolling();
    this.pollMs = interval;
    this.pollListener = watchFileReportingErrors(
      this.file,
      { interval, persistent: false },
      ({ mtimeMs, size }: nodeFs.Stats) => {
        if (this.settleTimer !== void 0) return;
        this.onStat({ mtimeMs, size });
        if (this.arming) return;
        if (this.watcher === void 0) {
          if (!this.gaveUpOnEvents) void this.arm();
        } else if (mtimeMs !== this.lastStatMtimeMs && !this.statting) {
          void this.logMissedChange();
          this.pollInstead(this.watcher, "missed_change", "a change went unnoticed");
        }
      },
    );
  }

  /** `logMissedChange`（@28897-28903，file_watch_missed_change @28874） */
  async logMissedChange(): Promise<void> {
    let directory = await directoryIdentityKey(nodePath.dirname(await this.target()));
    watcherLogSink.logTelemetryEvent("warn", "file_watch_missed_change", {
      watched: this.options.label,
      directory: directory === "absent" ? "absent" : directory === this.watchedDirectory ? "unchanged" : "replaced",
    });
  }

  /** `stopPolling`（@28904-28908） */
  stopPolling(): void {
    if (this.pollListener !== void 0) {
      nodeFs.unwatchFile(this.file, this.pollListener);
      this.pollListener = void 0;
    }
  }

  /** `pollInstead`（@28909-28921）：降级为 fallbackPollMs 轮询（仅一次）。 */
  pollInstead(watcher: nodeFs.FSWatcher | undefined, cause: string, description: string): void {
    if (watcher !== this.watcher) return;
    this.gaveUpOnEvents ||= watcher !== void 0;
    this.dropWatcher();
    if (this.pollMs !== this.options.fallbackPollMs) {
      watcherLogSink.logDebug(
        `Cannot watch for changes to ${this.file} (${description}); checking it every ${this.options.fallbackPollMs}ms instead`,
        { level: "warn" },
      );
      watcherLogSink.logTelemetryEvent("warn", "file_watch_fell_back_to_polling", {
        watched: this.options.label,
        cause,
      });
      this.poll(this.options.fallbackPollMs);
      this.statSoon();
    }
  }

  /** `statSoon`（@28922-28926）：settle 去抖后 statNow。 */
  statSoon(): void {
    if (this.closed || this.settleTimer !== void 0) return;
    this.settleTimer = setTimeout(this.statAfterSettle, this.options.settleMs);
    this.settleTimer.unref();
  }

  /** `statNow`（@28927-28942）：stat 失败视为 {0,0}；回调异常吞掉。 */
  async statNow(): Promise<void> {
    let stat: { mtimeMs: number; size: number };
    this.statting = true;
    try {
      let { mtimeMs, size } = await watcherFs.stat(this.file);
      stat = { mtimeMs, size };
    } catch {
      stat = { mtimeMs: 0, size: 0 };
    }
    this.statting = false;
    if (this.closed) return;
    this.lastStatMtimeMs = stat.mtimeMs;
    try {
      this.onStat(stat);
    } catch (error) {
      watcherLogSink.logError(error);
    }
  }

  /** `dropWatcher`（@28943-28945） */
  dropWatcher(): void {
    this.watcher = void 0;
  }
}
