/**
 * 内嵌 CLI bundle —— stdout 刷写管理器（y7：刷写确认、externally-clocked、
 * endStdoutOnce）与 stderr 背压写入器（b7：>1MiB/10s 丢弃并回灌提示）。
 * CLI 侧独立实现（外层扩展无同族文件）。
 *
 * 来源：vendor/bundle.pretty.js 72809-72928。
 *
 * 原始压缩符号 → 新命名对照表：
 *   fZt（@72809-72812） → classifyStreamWrite（"dropped"/"backed-up"/"accepted"）
 *   y7（@72813-72876）  → StdoutFlushManager
 *   pQr（@72877）       → stdoutFlushManager（模块级单例）
 *   sDe（@72878）       → STDERR_DROP_LENGTH_LIMIT（1048576 = 1 MiB）
 *   mZt（@72879）       → STDERR_DROP_WINDOW_MS（1e4 = 10 s）
 *   hZt（@72880）       → boundStderrWriteInvoker（e7 → bindAsyncResource 包装）
 *   b7（@72881-72921）  → StderrBackpressureWriter
 *   gZt（@72922）       → stderrBackpressureWriter（Ma → markTaggedValue 标记单例）
 *   _Zt（@72923-72925） → writeStderr
 *   e7（@66898）        → bindAsyncResource（./runtimeBasics）
 *   Ma（@69273）        → markTaggedValue（./sidecarRegistry）
 *
 * 可观察字符串（逐字一致）：
 *   "[stderr messages dropped before this line: <n>. Whatever reads this stderr
 *    had not caught up for over 10 s and 1 MiB of output.]\n"
 */

import { bindAsyncResource } from "./runtimeBasics";
import { markTaggedValue } from "./sidecarRegistry";

/** fZt 的写出结果分类。 */
export type StreamWriteOutcome = "dropped" | "backed-up" | "accepted";

/** 最小流面（process.stdout / process.stderr 均满足）。 */
interface WritableStreamLike {
  destroyed: boolean;
  writableEnded: boolean;
  write(chunk: string, onFlush?: () => void): boolean;
}

/**
 * fZt → classifyStreamWrite：向流写出并在 flush 回调里上报。
 * 流已销毁/已结束 → "dropped"；write 返回 false → "backed-up"；否则 "accepted"。
 */
export function classifyStreamWrite(stream: WritableStreamLike, chunk: string, onFlush: () => void): StreamWriteOutcome {
  if (stream.destroyed || stream.writableEnded) return "dropped";
  return stream.write(chunk, onFlush) === false ? "backed-up" : "accepted";
}

/**
 * y7 → StdoutFlushManager：stdout 排队/刷写字节记账与终态确认。
 * - markEverWritten / recordQueued / recordFlushed / markErrored：记账入口；
 * - outstandingBytes：未落盘字节（stdout 销毁或出错时归零）；
 * - endStdoutOnce：TTY/已结束/从未写过时不动，否则 end(stdout) 一次性收尾；
 * - fullyFlushed：注册刷写进度与 "close" 监听，确认 outstanding 归零后 resolve；
 * - ensureExternallyClockedPromise / markExternallyClocked：外部时钟标记
 *   （由外部驱动推进时置位并兑现挂起 promise）；
 * - reset：移除 close 监听并以全新实例覆盖字段。
 */
export class StdoutFlushManager {
  everWritten = false;
  drainPromise: Promise<void> | undefined;
  bytesQueued = 0;
  bytesFlushed = 0;
  notifyFlushProgress: (() => void) | undefined;
  notifyExternallyClocked: (() => void) | undefined;
  externallyClockedPromise: Promise<void> | undefined;
  externallyClocked = false;
  errored = false;
  flushConfirmedPromise: Promise<void> | undefined;
  flushCloseListener: (() => void) | undefined;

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
    if (this.drainPromise === undefined) {
      const stdout = process.stdout;
      if (stdout.isTTY || stdout.destroyed || stdout.writableEnded || !this.everWritten) return;
      this.drainPromise = new Promise((resolve) => stdout.end(resolve));
    }
    return this.drainPromise;
  }

  fullyFlushed(): Promise<void> {
    if (this.flushConfirmedPromise === undefined) {
      this.flushConfirmedPromise = new Promise((resolve) => {
        const check = (): void => {
          if (this.outstandingBytes() <= 0) {
            this.notifyFlushProgress = undefined;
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
    this.notifyExternallyClocked = undefined;
  }

  reset(): void {
    if (this.flushCloseListener !== undefined) process.stdout.removeListener("close", this.flushCloseListener);
    Object.assign(this, new StdoutFlushManager());
  }
}

/** pQr → stdoutFlushManager：stdout 刷写管理器单例。 */
export const stdoutFlushManager = new StdoutFlushManager();

/** sDe → STDERR_DROP_LENGTH_LIMIT：未刷出阈值（1 MiB）。 */
const STDERR_DROP_LENGTH_LIMIT = 1048576;
/** mZt → STDERR_DROP_WINDOW_MS：未刷出时长阈值（10 s）。 */
const STDERR_DROP_WINDOW_MS = 1e4;

/** hZt → boundStderrWriteInvoker：AsyncResource 绑定下的同步调用透传。 */
const boundStderrWriteInvoker = bindAsyncResource((invoke: () => StreamWriteOutcome): StreamWriteOutcome => invoke());

/**
 * b7 → StderrBackpressureWriter：stderr 背压记账写入器。
 * mayDrop 写入在未刷出字节 ≥ 1 MiB 且（已有丢弃或距首批 ≥ 10 s）时直接丢弃；
 * write 返回背压时记账（首批记录起始时间），flush 回调在曾记账时冲销并尝试
 * 回灌丢弃提示；giveUpOnUnflushed 放弃全部未刷出记账并回灌提示。
 */
export class StderrBackpressureWriter {
  unflushed = { length: 0, since: 0 };
  droppedCount = 0;
  droppedTotal = 0;

  write(message: string, mayDrop: boolean): void {
    const unflushed = this.unflushed;
    if (mayDrop && unflushed.length >= STDERR_DROP_LENGTH_LIMIT && (this.droppedCount > 0 || Date.now() - unflushed.since >= STDERR_DROP_WINDOW_MS)) {
      this.droppedCount++;
      this.droppedTotal++;
      return;
    }
    let state: "writing" | "flushed" | "unflushed" = "writing";
    const onFlush = (): void => {
      const wasUnflushed = state === "unflushed";
      state = "flushed";
      if (wasUnflushed) {
        unflushed.length -= message.length;
        this.reportDropped();
      }
    };
    if (boundStderrWriteInvoker(() => classifyStreamWrite(process.stderr, message, onFlush)) === "backed-up" && state === "writing") {
      state = "unflushed";
      if (unflushed.length === 0) unflushed.since = Date.now();
      unflushed.length += message.length;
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
    Object.assign(this, new StderrBackpressureWriter());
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

/** gZt → stderrBackpressureWriter：stderr 写入器单例（Ma 标记，reset 为清理回调）。 */
const stderrBackpressureWriter = markTaggedValue(new StderrBackpressureWriter(), (writer) => writer.reset());

/**
 * _Zt → writeStderr：stderr 写入入口。
 * options.mayDrop（默认 false）透传给写入器，允许在背压时丢弃。
 */
export function writeStderr(message: string, { mayDrop = false }: { mayDrop?: boolean } = {}): void {
  stderrBackpressureWriter.write(message, mayDrop);
}
