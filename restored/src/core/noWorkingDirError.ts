/**
 * noWorkingDirError —— "no working directory" 错误与会话状态聚合入口的基础工具。
 *
 * 来源（bundle.pretty.js，只读还原）：
 *   - [3602-3604]  模块级声明            joe / zoe / Goe / sR
 *   - [3606-3628]  会话状态聚合入口模块  fw（zoe 初始化 + sR 类；Toe/Roe/Poe/Loe/Moe/Foe/$oe/Ln/Boe/Xa/X2 为
 *                  各依赖/槽位类的模块 init，属其他 Phase-1 批次 → TODO(接线)）
 *   - [3629-3655]  per-root 记忆体       Zc（按 `.root` 键控的 WeakMap 惰性槽）
 *   - [3464-3483]  错误报告接线          Woe / Koe / Ch
 *   - [1040-1053]  per-object 记忆体     lt（WeakMap 惰性槽）
 *   - [862-884]    信号发射器            sn（subscribe/emit/clear，监听器异常聚合为 AggregateError）
 *   - [844-848]    AsyncResource 包装    vh（d2 模块，见 bindSignalListener）
 *
 * 原始压缩符号 → 新命名对照：
 *   joe  → NO_PROJECT_DIRECTORY_ERROR_NAME
 *   sR   → NoWorkingDirError
 *   Goe  → noProjectErrorReporter（模块级可变函数）
 *   Woe  → setNoProjectErrorReporter
 *   Koe  → isNoWorkingDirError
 *   Ch   → projectOf
 *   zoe  → errorReporterBagMemo（PerObjectMemo<HostErrorReporterBag>，fw 模块初始化）
 *   Zc   → HostKeyedMemo
 *   lt   → PerObjectMemo
 *   sn   → createSignal
 *   vh   → bindSignalListener（async_hooks AsyncResource.bind，缺失时恒等）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 错误名     "NoProjectDirectoryError"
 *   - 错误消息   "This session has no working directory."
 */

/**
 * `joe`：错误名（原 bundle 3602）。
 */
export const NO_PROJECT_DIRECTORY_ERROR_NAME = "NoProjectDirectoryError";

/**
 * `vh`（d2 模块@844-848）：优先用 async_hooks.AsyncResource.bind 包装监听器，
 * 使信号回调持有正确的异步上下文；运行时不可用时退化为恒等。
 * 原实现经 `globalThis.process?.getBuiltinModule?.("async_hooks")` 获取。
 */
function bindSignalListener<T extends (...args: never[]) => unknown>(listener: T): T {
  const asyncHooks = (() => {
    try {
      const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
      return proc?.getBuiltinModule?.("async_hooks") as
        | { AsyncResource?: { bind<F extends (...args: never[]) => unknown>(fn: F): F } }
        | undefined;
    } catch {
      return undefined;
    }
  })();
  const bind = asyncHooks?.AsyncResource?.bind;
  return bind ? (bind(listener) as T) : listener;
}

/**
 * `sn`（@862-884）：极简信号发射器。
 * emit 同步逐个调用监听器；任一监听器抛错时收集并在末尾以 AggregateError 重抛
 * （单异常时原样抛出）。返回 unsubscribe 句柄。
 */
export interface Signal<Args extends unknown[] = []> {
  subscribe(listener: (...args: Args) => void): () => void;
  emit(...args: Args): void;
  clear(): void;
}

export function createSignal<Args extends unknown[] = []>(): Signal<Args> {
  const listeners = new Set<(...args: Args) => void>();
  return {
    subscribe(listener: (...args: Args) => void): () => void {
      const wrapped = bindSignalListener(listener);
      listeners.add(wrapped);
      return () => {
        listeners.delete(wrapped);
      };
    },
    emit(...args: Args): void {
      let errors: unknown[] | undefined;
      for (const listener of listeners) {
        try {
          listener(...args);
        } catch (error) {
          (errors ??= []).push(error);
        }
      }
      if (errors) {
        throw errors.length === 1 ? errors[0] : new AggregateError(errors, "Signal listener(s) threw");
      }
    },
    clear(): void {
      listeners.clear();
    },
  };
}

/**
 * `lt`（@1040-1053）：按对象键控（WeakMap）的惰性单例记忆体。
 * `of(target)` 首次调用时用工厂构造并缓存；此后同一 target 复用。
 */
export class PerObjectMemo<T> {
  #factory: () => T;
  #cache = new WeakMap<object, T>();

  constructor(factory: () => T) {
    this.#factory = factory;
  }

  of(target: object): T {
    const cached = this.#cache.get(target);
    if (cached !== undefined) return cached;
    const created = this.#factory();
    this.#cache.set(target, created);
    return created;
  }
}

/** `Zc.of/peek/drop` 的目标形状：带 `.root` 键的宿主对象（会话上下文）。 */
export interface RootedTarget {
  root: object;
}

/**
 * `Zc`（@3629-3655）：按 `target.root` 键控（WeakMap）的惰性单例记忆体。
 * 与 PerObjectMemo 的差异：fork 出的会话与根会话共享同一 `.root`，故共享同一槽位。
 */
export class HostKeyedMemo<T> {
  #factory: () => T;
  #cache = new WeakMap<object, T>();

  constructor(factory: () => T) {
    this.#factory = factory;
  }

  peek(target: RootedTarget): T | undefined {
    return this.#cache.get(target.root);
  }

  of(target: RootedTarget): T {
    const key = target.root;
    const cached = this.#cache.get(key);
    if (cached !== undefined) return cached;
    const created = this.#factory();
    this.#cache.set(key, created);
    return created;
  }

  drop(target: RootedTarget): void {
    this.#cache.delete(target.root);
  }
}

/** 会话的项目路径三元组（`iR` 归一化后的形状；`Ch` 返回值）。 */
export interface ProjectPaths {
  originalCwd: string;
  projectRoot: string;
  cwd: string;
}

/**
 * `Goe`（@3603）：无工作目录错误的观察者报告函数；默认空操作，
 * 由 `setNoProjectErrorReporter`（`Woe`@3464）在宿主装配时替换。
 */
let noProjectErrorReporter: (error: unknown) => void = () => {};

export function setNoProjectErrorReporter(reporter: (error: unknown) => void): void {
  noProjectErrorReporter = reporter;
}

/**
 * `Koe`（@3469-3475）：按错误名判定（不依赖 instanceof，跨 realm 安全）。
 */
export function isNoWorkingDirError(error: unknown): boolean {
  try {
    return error instanceof Error && error.name === NO_PROJECT_DIRECTORY_ERROR_NAME;
  } catch {
    return false;
  }
}

/**
 * `Ch`（@3479-3483）：取出会话的项目路径；项目为 null（无工作目录）时抛 `NoWorkingDirError`。
 */
export function projectOf(session: { project: ProjectPaths | null }): ProjectPaths {
  const { project } = session;
  if (project === null) throw new NoWorkingDirError();
  return project;
}

/**
 * `zoe` 的宿主侧状态袋：`fw` 模块以 `new lt(() => ({}))` 初始化；
 * 其他模块会向 `errorReporterBagMemo.of(host)` 写入 `reporter`。
 */
export interface HostErrorReporterBag {
  reporter?: (error: unknown) => void;
}

/**
 * `zoe`（fw 模块@3614）：per-host 错误报告袋。
 * Zt 模块（见 sessionContext.ts）装配时接线：
 * `setNoProjectErrorReporter((e) => errorReporterBagMemo.of(currentSessionContext().host).reporter?.(e))`。
 */
export const errorReporterBagMemo = new PerObjectMemo<HostErrorReporterBag>(() => ({}));

/**
 * `sR`（fw 模块@3615-3626）：无工作目录错误。
 * 构造时尽力通知观察者（Goe），报告器自身抛错被吞掉（`catch {}`）。
 * fw 模块开头的 Toe()/Roe()/Poe()/Loe()/Moe()/Foe()/$oe()/Ln()/Boe()/Xa()/X2() 为各依赖/会话槽位类
 * 所属模块的 init —— 属其他 Phase-1 批次。
 * TODO(接线): 槽位模块（S2/K2/q2/j2/v2/C2/F2/x2/A2/$2/T2/k2/R2/O2/G2/V2/z2/U2/P2/I2/D2/W2/L2/N2/M2/H2/B2/Z2）
 *             的 init 在装配层按原顺序补齐。
 */
export class NoWorkingDirError extends Error {
  name = NO_PROJECT_DIRECTORY_ERROR_NAME;

  constructor() {
    super("This session has no working directory.");
    try {
      noProjectErrorReporter(this);
    } catch {}
  }
}
