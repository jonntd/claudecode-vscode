/**
 * batchedWriter —— 批量写入器 + 进程退出清理注册表 + stdout/stderr 写入状态机。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [5393-5402]  内存空间工厂          uR 模块（mw）→ memorySpaceFactories
 *   - [5403-5416]  async_hooks 获取      bie 模块（fH/yie/mH）→ asyncHooksModule /
 *                  asyncHooksAvailable / processRunContext（AsyncLocalStorage 及降级实现）
 *   - [5417-5472]  批量写入器            Sie → createBatchedWriter
 *                  （默认 1000ms 定时刷写 / 100 条或字节数上限触发立即刷写；
 *                  immediateMode 逐条直写；pending 批经 setImmediate 聚并）
 *   - [5474-5492]  退出清理管理          art/Eie/vie/wd/wie → toAsyncDisposer /
 *                  ProcessExitCleanupManager / getProcessExitCleanup /
 *                  registerProcessCleanup / isCleanupDrainStarted
 *   - [5493-5525]  清理注册表            hH + yy 模块（lrt）→ CleanupRegistry +
 *                  processExitCleanupMemo（per-host 记忆体，经 hostStateOf 解析）
 *   - [837-843]    AsyncResource 绑定    d2 模块（loe/vh）→ bindAsyncResource
 *                  （区间外辅助，因 jie 模块依赖而就地还原；async_hooks 获取与 bie 同值，合并为同一常量）
 *   - [5675-5800]  stdio 写入状态机      $ie/Srt/SH/EH/Hie/jie → writeToStreamStatus /
 *                  StdoutWriteState / StderrWriteState / writeStderr / stdoutWriteState /
 *                  stderrWriteState（同区间"写入层"附属模块，归入本文件）
 *
 * 原始压缩符号 → 新命名对照：
 *   uR   → （内存空间工厂模块）       mw   → memorySpaceFactories
 *   bie  → （async_hooks 模块）      fH   → asyncHooksModule        yie → asyncHooksAvailable
 *   mH   → processRunContext（AsyncLocalStorage<unknown> | 降级对象）
 *   Sie  → createBatchedWriter       art  → toAsyncDisposer
 *   Eie  → ProcessExitCleanupManager hH   → CleanupRegistry         lrt → processExitCleanupMemo
 *   vie  → getProcessExitCleanup     wd   → registerProcessCleanup  wie → isCleanupDrainStarted
 *   Ns   → hostStateOf（sessionContext 已还原，import 复用）
 *   lt   → PerObjectMemo（noWorkingDirError 已还原，import 复用）
 *   d2   → （AsyncResource 绑定模块） vh   → bindAsyncResource
 *   Srt  → writeToStreamStatus       SH   → StdoutWriteState        EH  → StderrWriteState
 *   Hie  → writeStderr               Avr  → stdoutWriteState        wrt → stderrWriteState
 *   Bie  → STDERR_DROP_LENGTH_LIMIT（1048576）      Ert → STDERR_DROP_AGE_LIMIT_MS（1e4）
 *   vrt  → （经 bindAsyncResource 就地调用，未单独保留）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 批量写入默认参数：flushIntervalMs=1000、maxBufferSize=100、maxBufferBytes=Infinity、
 *     immediateMode=false
 *   - stderr 丢弃提示行：
 *     "[stderr messages dropped before this line: N. Whatever reads this stderr had not
 *      caught up for over 10 s and 1 MiB of output.]\n"
 *   - CleanupRegistry.drain：Promise.allSettled 聚合，任一 rejected 时抛出其 reason
 *   - 内存空间标识：home / workspace / system / userNamed
 */

import { PerObjectMemo } from "./noWorkingDirError";
import { hostStateOf } from "./sessionContext";

// ============================================================================
// 内存空间工厂（uR@5393-5402）
// ============================================================================

/** 内存目录空间标识（mw 的 space 字段取值）。 */
export type MemorySpace = "home" | "workspace" | "system" | "userNamed";

/** mw 工厂返回形状：空间标识 + 路径。 */
export interface MemorySpaceSpec {
  space: MemorySpace;
  path: string;
}

/**
 * `mw`（@5397-5401）：内存目录空间工厂 —— 按空间类别包装路径。
 */
export const memorySpaceFactories: Record<MemorySpace, (path: string) => MemorySpaceSpec> = {
  home: (path) => ({ space: "home", path }),
  workspace: (path) => ({ space: "workspace", path }),
  system: (path) => ({ space: "system", path }),
  userNamed: (path) => ({ space: "userNamed", path }),
};

// ============================================================================
// async_hooks 获取（bie@5403-5416；d2@837-843 合并复用同一常量）
// ============================================================================

type AsyncHooksModule = typeof import("async_hooks");

/**
 * `fH`/`loe`（@5406、@841）：经 `process.getBuiltinModule` 获取 async_hooks
 * （bie 与 d2 两个模块各自获取同值；此处合并为同一常量）。
 */
const asyncHooksModule: AsyncHooksModule | undefined = (
  globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }
).process?.getBuiltinModule?.("async_hooks") as AsyncHooksModule | undefined;

/** `yie`（@5407）：async_hooks 是否可用。 */
export const asyncHooksAvailable: boolean = asyncHooksModule !== void 0;

/** mH 降级实现的形状（真实 AsyncLocalStorage 结构兼容此接口）。 */
export interface SimpleContextStorage {
  run<T>(store: unknown, callback: () => T): T;
  getStore(): unknown;
}

/**
 * `mH`（@5408-5413）：进程内运行上下文存储。
 * async_hooks 可用时为 AsyncLocalStorage<unknown>，否则为透传降级实现。
 */
export const processRunContext: SimpleContextStorage = asyncHooksModule
  ? (new asyncHooksModule.AsyncLocalStorage() as unknown as SimpleContextStorage)
  : {
      run: (_store, callback) => callback(),
      getStore: () => void 0,
    };

/**
 * `vh`（@842，d2 模块）：AsyncResource.bind 包装（async 上下文透传），不可用时恒等。
 */
export function bindAsyncResource<T>(fn: T): T {
  if (asyncHooksModule) return (asyncHooksModule.AsyncResource.bind as (fn: unknown) => unknown)(fn) as T;
  return fn;
}

// ============================================================================
// 批量写入器（Sie@5417-5472）
// ============================================================================

export interface BatchedWriterOptions<T> {
  /** 批量写出回调（原 writeBatch；调用异常被吞掉）。 */
  writeBatch: (items: T[]) => void;
  /** 单条字节数计量（原 sizeOf）。 */
  sizeOf: (item: T) => number;
  /** 定时刷写间隔（原 flushIntervalMs，默认 1000）。 */
  flushIntervalMs?: number;
  /** 缓冲条数上限（原 maxBufferSize，默认 100）。 */
  maxBufferSize?: number;
  /** 缓冲字节数上限（原 maxBufferBytes，默认 Infinity）。 */
  maxBufferBytes?: number;
  /** 逐条直写模式（原 immediateMode，默认 false）。 */
  immediateMode?: boolean;
}

export interface BatchedWriter<T> {
  write(item: T): void;
  flush(): void;
  dispose(): void;
}

/**
 * `Sie`（@5417-5472）：批量写入器。
 * - write：immediateMode 时逐条直写；否则入缓冲并启动定时器；
 *   条数达 maxBufferSize 或字节数达 maxBufferBytes 时触发 coalesce。
 * - coalesce：已有 pending 批则并入；否则把当前缓冲取走作为 pending 批，
 *   经 setImmediate 在本轮事件循环末尾写出。
 * - flush：先写出 pending 批，再写出缓冲。
 * - 写出（writeBatch）异常一律吞掉（原样）。
 */
export function createBatchedWriter<T>({
  writeBatch,
  sizeOf,
  flushIntervalMs = 1000,
  maxBufferSize = 100,
  maxBufferBytes = 1 / 0,
  immediateMode = false,
}: BatchedWriterOptions<T>): BatchedWriter<T> {
  let buffer: T[] = [];
  let bufferedBytes = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingBatch: T[] | null = null;

  function clearTimer(): void {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  /** `d`：写出（异常吞掉）。 */
  function writeOut(items: T[]): void {
    try {
      writeBatch(items);
    } catch {}
  }

  /** `p`：flush —— 先写 pending 批，再写缓冲。 */
  function flush(): void {
    if (pendingBatch) {
      writeOut(pendingBatch);
      pendingBatch = null;
    }
    if (buffer.length === 0) return;
    const toWrite = buffer;
    buffer = [];
    bufferedBytes = 0;
    clearTimer();
    writeOut(toWrite);
  }

  /** `f`：按需启动定时刷写。 */
  function scheduleFlush(): void {
    if (!timer) timer = setTimeout(flush, flushIntervalMs);
  }

  /** `m`：coalesce —— 缓冲转 pending 批（或并入既有 pending 批）。 */
  function coalesce(): void {
    if (pendingBatch) {
      pendingBatch.push(...buffer);
      buffer = [];
      bufferedBytes = 0;
      clearTimer();
      return;
    }
    const taken = buffer;
    buffer = [];
    bufferedBytes = 0;
    clearTimer();
    pendingBatch = taken;
    setImmediate(() => {
      const batch = pendingBatch;
      pendingBatch = null;
      if (batch) writeOut(batch);
    });
  }

  return {
    write(item: T): void {
      if (immediateMode) {
        writeOut([item]);
        return;
      }
      buffer.push(item);
      bufferedBytes += sizeOf(item);
      scheduleFlush();
      if (buffer.length >= maxBufferSize || bufferedBytes >= maxBufferBytes) coalesce();
    },
    flush,
    dispose(): void {
      flush();
    },
  };
}

// ============================================================================
// 进程退出清理注册表（art/Eie/hH/yy@5474-5525）
// ============================================================================

/**
 * 原 bundle 直接使用 Symbol.dispose / Symbol.asyncDispose（ESNext Disposable）；
 * 当前 TS 工具链已为这两个 well-known symbol 提供类型，直接引用（运行时取值一致）。
 */

/** 可注册的清理句柄：裸函数或带 dispose/asyncDispose 的对象。 */
export type CleanupHandlerInput =
  | (() => unknown)
  | {
      readonly [Symbol.dispose]?: () => unknown;
      readonly [Symbol.asyncDispose]?: () => unknown;
    };

/**
 * `art`（@5474-5478）：把清理句柄归一为异步清理函数。
 * 函数原样返回；带 asyncDispose 的对象返回其 asyncDispose 调用；
 * 否则返回其 dispose 调用。
 */
function toAsyncDisposer(handler: CleanupHandlerInput): () => unknown {
  if (typeof handler === "function") return handler;
  if (Symbol.asyncDispose in handler) return () => handler[Symbol.asyncDispose]!();
  return () => handler[Symbol.dispose]!();
}

/**
 * `hH`（@5497-5525）：进程退出清理注册表。
 * - register：登记句柄，返回反注册函数（其上附带 Symbol.dispose 指向自身）；
 * - drain：置位 drainStarted，取走全部句柄后 allSettled 并行执行，
 *   任一 rejected 则抛出其 reason；
 * - [Symbol.asyncDispose]：等价于 await drain()。
 */
export class CleanupRegistry {
  #handlers = new Set<() => unknown>();
  #drainStarted = false;

  get drainStarted(): boolean {
    return this.#drainStarted;
  }

  register(handler: CleanupHandlerInput): (() => void) & { [Symbol.dispose]: () => void } {
    const disposer = toAsyncDisposer(handler);
    this.#handlers.add(disposer);
    const unregister = () => {
      this.#handlers.delete(disposer);
    };
    return Object.assign(unregister, { [Symbol.dispose]: unregister });
  }

  async drain(): Promise<void> {
    this.#drainStarted = true;
    const handlers = Array.from(this.#handlers);
    this.#handlers.clear();
    const rejected = (await Promise.allSettled(handlers.map(async (handler) => handler()))).find(
      (result) => result.status === "rejected",
    ) as PromiseRejectedResult | undefined;
    if (rejected !== void 0) throw rejected.reason;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.drain();
  }

  get sizeForTesting(): number {
    return this.#handlers.size;
  }
}

/**
 * `Eie`（@5479-5483）：进程退出清理管理器（cleanup 常规清理 + preExitFlush 退出前刷写）。
 */
export class ProcessExitCleanupManager {
  cleanup = new CleanupRegistry();
  preExitFlush = new CleanupRegistry();
  preExitFlushWaits = new Map();
}

/** `lrt`（@5524）：per-host 清理管理器记忆体（经 hostStateOf 解析到根会话 host）。 */
export const processExitCleanupMemo = new PerObjectMemo<ProcessExitCleanupManager>(
  () => new ProcessExitCleanupManager(),
);

/** `vie`（@5484）：当前 host 的进程退出清理管理器（Ns(lrt)）。 */
export function getProcessExitCleanup(): ProcessExitCleanupManager {
  return hostStateOf(processExitCleanupMemo);
}

/** `wd`（@5487）：注册进程退出清理句柄，返回反注册函数。 */
export function registerProcessCleanup(
  handler: CleanupHandlerInput,
): (() => void) & { [Symbol.dispose]: () => void } {
  return getProcessExitCleanup().cleanup.register(handler);
}

/** `wie`（@5490）：清理 drain 是否已启动。 */
export function isCleanupDrainStarted(): boolean {
  return getProcessExitCleanup().cleanup.drainStarted;
}

// ============================================================================
// stdout/stderr 写入状态机（$ie/Srt/SH/EH/Hie/jie@5675-5800）
// ============================================================================

/** `Srt`（@5676-5679）：向流写一块文本，返回投放状态。 */
export type StreamWriteStatus = "dropped" | "backed-up" | "accepted";

export function writeToStreamStatus(
  stream: NodeJS.WriteStream,
  chunk: string,
  onFlushed?: () => void,
): StreamWriteStatus {
  if (stream.destroyed || stream.writableEnded) return "dropped";
  return stream.write(chunk, onFlushed) === false ? "backed-up" : "accepted";
}

/**
 * `SH`（@5680-5742）：stdout 写入状态机 —— 排队/已刷字节计量、
 * 端尾 flush 确认、外部时钟（父进程控速）标记。
 */
export class StdoutWriteState {
  everWritten = false;
  drainPromise: Promise<void> | undefined = void 0;
  bytesQueued = 0;
  bytesFlushed = 0;
  notifyFlushProgress: (() => void) | undefined = void 0;
  notifyExternallyClocked: (() => void) | undefined = void 0;
  externallyClockedPromise: Promise<void> | undefined = void 0;
  externallyClocked = false;
  errored = false;
  flushConfirmedPromise: Promise<void> | undefined = void 0;
  flushCloseListener: (() => void) | undefined = void 0;

  markEverWritten(): void {
    this.everWritten = true;
  }

  recordQueued(bytes: number): void {
    this.bytesQueued += bytes;
  }

  recordFlushed(bytes: number): void {
    this.bytesFlushed += bytes;
    this.notifyFlushProgress?.();
  }

  markErrored(): void {
    this.errored = true;
    this.notifyFlushProgress?.();
  }

  outstandingBytes(): number {
    return process.stdout.destroyed || this.errored ? 0 : this.bytesQueued - this.bytesFlushed;
  }

  endStdoutOnce(): Promise<void> | undefined {
    if (this.drainPromise === void 0) {
      const stdout = process.stdout;
      if (stdout.isTTY || stdout.destroyed || stdout.writableEnded || !this.everWritten) return;
      this.drainPromise = new Promise((resolve) => stdout.end(resolve));
    }
    return this.drainPromise;
  }

  fullyFlushed(): Promise<void> {
    if (this.flushConfirmedPromise === void 0) {
      this.flushConfirmedPromise = new Promise((resolve) => {
        const check = () => {
          if (this.outstandingBytes() <= 0) {
            this.notifyFlushProgress = void 0;
            resolve();
          }
        };
        this.notifyFlushProgress = check;
        this.flushCloseListener = check;
        process.stdout.once("close", check);
        check();
      });
    }
    return this.flushConfirmedPromise;
  }

  isExternallyClocked(): boolean {
    return this.externallyClocked;
  }

  ensureExternallyClockedPromise(): Promise<void> {
    return (this.externallyClockedPromise ??= new Promise((resolve) => {
      this.notifyExternallyClocked = resolve;
    }));
  }

  markExternallyClocked(): void {
    this.externallyClocked = true;
    this.ensureExternallyClockedPromise();
    this.notifyExternallyClocked?.();
    this.notifyExternallyClocked = void 0;
  }

  reset(): void {
    if (this.flushCloseListener !== void 0) process.stdout.removeListener("close", this.flushCloseListener);
    Object.assign(this, new StdoutWriteState());
  }
}

/** stderr 未刷出累计（EH.unflushed 形状）。 */
export interface UnflushedState {
  length: number;
  since: number;
}

/** `Bie`（@5789）：未刷出字节量达此阈值后开始按时间窗丢弃。 */
const STDERR_DROP_LENGTH_LIMIT = 1048576;
/** `Ert`（@5790）：丢弃时间窗（10s）。 */
const STDERR_DROP_AGE_LIMIT_MS = 1e4;

/**
 * `EH`（@5744-5783）：stderr 写入状态机 —— 写入堆积计量 + 超限丢弃计数，
 * 堆积回落到阈值以下时补一条丢弃提示。
 */
export class StderrWriteState {
  unflushed: UnflushedState = { length: 0, since: 0 };
  droppedCount = 0;
  droppedTotal = 0;

  write(chunk: string, mayDrop: boolean): void {
    const unflushed = this.unflushed;
    if (
      mayDrop &&
      unflushed.length >= STDERR_DROP_LENGTH_LIMIT &&
      (this.droppedCount > 0 || Date.now() - unflushed.since >= STDERR_DROP_AGE_LIMIT_MS)
    ) {
      this.droppedCount++;
      this.droppedTotal++;
      return;
    }
    let state: "writing" | "unflushed" | "flushed" = "writing";
    const onFlushed = () => {
      const wasUnflushed = state === "unflushed";
      state = "flushed";
      if (wasUnflushed) {
        unflushed.length -= chunk.length;
        this.reportDropped();
      }
    };
    const status = bindAsyncResource(() => writeToStreamStatus(process.stderr, chunk, onFlushed))();
    if (status === "backed-up" && state === "writing") {
      state = "unflushed";
      if (unflushed.length === 0) unflushed.since = Date.now();
      unflushed.length += chunk.length;
    }
  }

  giveUpOnUnflushed(): void {
    this.unflushed = { length: 0, since: 0 };
    this.reportDropped();
  }

  getDroppedTotal(): number {
    return this.droppedTotal;
  }

  reset(): void {
    Object.assign(this, new StderrWriteState());
  }

  reportDropped(): void {
    if (this.droppedCount > 0 && this.unflushed.length < STDERR_DROP_LENGTH_LIMIT) {
      const dropped = this.droppedCount;
      this.droppedCount = 0;
      this.write(
        `[stderr messages dropped before this line: ${dropped}. Whatever reads this stderr had not caught up for over 10 s and 1 MiB of output.]
`,
        false,
      );
    }
  }
}

/** `Avr`（@5799）：stdout 写入状态单例。 */
export const stdoutWriteState = new StdoutWriteState();

/** `wrt`（@5800，Ds 恒等展开）：stderr 写入状态单例（原经 Ds 注册 reset 回调，见省略清单）。 */
export const stderrWriteState = new StderrWriteState();

/** `Hie`（@5785-5787）：写 stderr（mayDrop 时允许按窗口丢弃）。 */
export function writeStderr(chunk: string, { mayDrop = false }: { mayDrop?: boolean } = {}): void {
  stderrWriteState.write(chunk, mayDrop);
}
