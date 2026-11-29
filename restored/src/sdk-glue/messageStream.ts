/**
 * 异步拉取流 + 远控会话 schema。
 *
 * 来源：vendor/bundle.pretty.js 91942-91998
 *   - [91942-91997]  HHe（AsyncPullStream：单次迭代、queue/readResolve 双通道、
 *                    enqueue/done/error、dropNewestQueued、return() 触发 returned 回调）
 *   - [91998]        Zeo（远控会话 schema：z.lazy(() => z.object({session_id, ws_url,
 *                    work_dir?, session_key?}))）
 *
 * 原始压缩符号 → 新命名对照表：
 *   HHe → AsyncPullStream
 *   Zeo → RemoteControlSessionSchema
 *   ——  → RemoteControlSessionInfo（schema 输出类型面）
 *
 * 跨段借用的符号（未在本区间，等价注入）：
 *   ce → zod4 z.lazy（vendor zod @83095-83097）
 *   Q  → zod4 z.object（vendor zod @82814-82817）
 *   O  → zod4 z.string（vendor zod @82546-82548）
 *
 * [还原省略] dropNewestQueued 使用 Array.prototype.findLastIndex（ES2023）；
 * tsconfig lib=ES2022 无该声明，故以局部类型断言保留原方法调用（运行时 Node ≥18 支持）。
 */

import zod4 from "../vendor/zod";

/**
 * HHe（@91942-91997）：单消费者异步拉取流。
 * - next()：队列优先 → done → 挂起等待（readResolve/readReject）；
 * - enqueue/done/error：生产者侧唤醒挂起的读取者或入队；
 * - [Symbol.asyncIterator]()：只允许迭代一次（started 标记）；
 * - return()：置 done 并触发构造时传入的 returned 回调。
 */
export class AsyncPullStream<T> implements AsyncIterableIterator<T> {
  returned?: () => void;
  queue: T[] = [];
  readResolve?: ((result: IteratorResult<T, undefined>) => void) | undefined;
  readReject?: ((error: unknown) => void) | undefined;
  isDone = false;
  hasError?: unknown;
  started = false;

  constructor(returned?: () => void) {
    this.returned = returned;
  }

  get ended(): boolean {
    return this.isDone;
  }

  [Symbol.asyncIterator](): AsyncIterableIterator<T> {
    if (this.started) throw Error("Stream can only be iterated once");
    this.started = true;
    return this;
  }

  next(): Promise<IteratorResult<T, undefined>> {
    if (this.queue.length > 0) return Promise.resolve({ done: false, value: this.queue.shift() as T });
    if (this.isDone) return Promise.resolve({ done: true, value: void 0 });
    if (this.hasError) return Promise.reject(this.hasError);
    return new Promise<IteratorResult<T, undefined>>((resolve, reject) => {
      this.readResolve = resolve;
      this.readReject = reject;
    });
  }

  get readerIsWaiting(): boolean {
    return this.readResolve !== void 0 && !this.isDone;
  }

  enqueue(item: T): void {
    if (this.readResolve) {
      const resolve = this.readResolve;
      this.readResolve = void 0;
      this.readReject = void 0;
      resolve({ done: false, value: item });
    } else {
      this.queue.push(item);
    }
  }

  dropNewestQueued(predicate: (item: T) => boolean): void {
    const index = (this.queue as T[] & { findLastIndex(predicate: (item: T) => boolean): number }).findLastIndex(
      predicate,
    );
    if (index !== -1) this.queue.splice(index, 1);
  }

  done(): void {
    this.isDone = true;
    if (this.readResolve) {
      const resolve = this.readResolve;
      this.readResolve = void 0;
      this.readReject = void 0;
      resolve({ done: true, value: void 0 });
    }
  }

  error(error: unknown): void {
    this.hasError = error;
    if (this.readReject) {
      const reject = this.readReject;
      this.readResolve = void 0;
      this.readReject = void 0;
      reject(error);
    }
  }

  return(): Promise<IteratorResult<T, undefined>> {
    this.isDone = true;
    if (this.returned) this.returned();
    return Promise.resolve({ done: true, value: void 0 });
  }
}

/** Zeo（@91998）的输出类型面（字段名逐字）。 */
export interface RemoteControlSessionInfo {
  session_id: string;
  ws_url: string;
  work_dir?: string;
  session_key?: string;
}

/**
 * Zeo（@91998）：远控会话 schema。
 * ce(() => Q({ session_id: O(), ws_url: O(), work_dir: O().optional(), session_key: O().optional() }))
 */
export const RemoteControlSessionSchema = zod4.lazy(() =>
  zod4.object({
    session_id: zod4.string(),
    ws_url: zod4.string(),
    work_dir: zod4.string().optional(),
    session_key: zod4.string().optional(),
  }),
) as unknown as zod4.ZodType<RemoteControlSessionInfo>;
