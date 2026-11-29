/**
 * taskQueue.ts —— Promise 串行队列 / 按键任务表 / mutex 与终端转义（CSI/OSC）常量。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [25796-25802]  Promise 串行化            Wwe → serializePromise
 *   - [25803-25813]  mutex 工厂                Kwe → createMutex
 *   - [25814-25856]  按键任务表                qwe → createKeyedTaskRunner（createKeyedTaskRunner）
 *   - [25857-25858]  drain 轮数常量            xzt → KEYED_RUNNER_DRAIN_PASSES（=5）
 *   - [25858]        空占位                    Yb  → noop
 *   - [25859-25864]  终端引导字节表            lCe/cCe/f3 + m3 模块
 *   - [25865-25888]  CSI 序列构造              cs/h3 + uCe 模块（yGr…IGr 15 个转义常量）
 *   - [25889-25900]  g3/_3 装配（依赖声明）
 *   - [25901-25923]  文本限额常量              wx/dCe/JGr/pCe/QGr/e4r + yD 模块
 *
 * 原始压缩符号 → 新命名对照：
 *   Wwe  → serializePromise            Kwe  → createMutex            qwe  → createKeyedTaskRunner
 *   xzt  → KEYED_RUNNER_DRAIN_PASSES   Yb   → noop                   lCe  → ESC_CHAR
 *   cCe  → INTRO_SEPARATOR             f3   → TERMINAL_INTRO_BYTES   m3   → （引导字节装配）
 *   cs   → buildControlSequence        h3   → CSI_PREFIX             uCe  → （转义常量装配）
 *   yGr  → CSI_CURSOR_CHAR_ABS         bGr  → CSI_CURSOR_HOME        SGr  → CSI_ERASE_LINE_ALL
 *   EGr  → CSI_ERASE_SCREEN_ALL        vGr  → CSI_ERASE_SCROLLBACK   wGr  → CSI_RESET_SCROLL_REGION
 *   CGr  → CSI_BRACKETED_PASTE_BEGIN   xGr  → CSI_BRACKETED_PASTE_END
 *   AGr  → CSI_FOCUS_IN                TGr  → CSI_FOCUS_OUT
 *   kGr  → CSI_KITTY_PUSH_FLAGS_5      RGr  → CSI_KITTY_PUSH_FLAGS_1 OGr  → CSI_KITTY_POP_FLAGS
 *   PGr  → CSI_MODIFY_OTHER_KEYS_2     IGr  → CSI_MODIFY_OTHER_KEYS_DISABLE
 *   g3/_3→ （装配模块）                 wx   → noopFn                 dCe  → TEXT_WINDOW_BYTES
 *   JGr  → MAX_TEXT_BYTES              pCe  → KILOBYTE               QGr  → MAX_WINDOW_BYTES
 *   e4r  → INVALID_TEXT_CHAR_RE        ha   → CONTROL_FORMAT_CHAR_CLASS（Ja 模块 @6046-6073，内联值）
 *   yD   → （文本限额装配）
 */

// ---------------------------------------------------------------------------
// [25796-25802] Wwe：把任意异步函数串行化（前一次完成前挂起下一次；错误不阻断队列）。
// ---------------------------------------------------------------------------

export function serializePromise<Args extends unknown[], R>(
  fn: (...args: Args) => Promise<R>,
): (...args: Args) => Promise<R> {
  let tail: Promise<unknown> = Promise.resolve();
  return (...args: Args) => {
    const run = tail.then(() => fn(...args));
    tail = run.catch(() => {});
    return run;
  };
}

// ---------------------------------------------------------------------------
// [25803-25813] Kwe：mutex —— acquire() 返回释放函数；释放前新申请排队。
// ---------------------------------------------------------------------------

export function createMutex(): { acquire(): Promise<() => void> } {
  let tail = Promise.resolve();
  return {
    acquire() {
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const previous = tail;
      tail = gate;
      return previous.then(() => release);
    },
  };
}

// ---------------------------------------------------------------------------
// [25814-25858] qwe：按键任务表 —— 同 key 串行、跨 key 并行；drain 限轮数自旋。
// ---------------------------------------------------------------------------

/** xzt：drain() 的最大轮数（每轮等待当前全部在飞任务收敛）。 */
const KEYED_RUNNER_DRAIN_PASSES = 5;

export interface KeyedTaskRunner {
  run(key: unknown, task: () => Promise<unknown>): Promise<unknown>;
  has(key: unknown): boolean;
  readonly size: number;
  settle(): Promise<void>;
  drain(): Promise<void>;
  clearForTest(): void;
}

export function createKeyedTaskRunner(): KeyedTaskRunner {
  const pending = new Map<unknown, Promise<void>>();
  return {
    run(key, task) {
      const run = (pending.get(key) ?? Promise.resolve()).then(() => task());
      const settled = run.then(
        () => {},
        () => {},
      );
      pending.set(key, settled);
      settled.then(() => {
        if (pending.get(key) === settled) pending.delete(key);
      });
      return run;
    },
    has(key) {
      return pending.has(key);
    },
    get size() {
      return pending.size;
    },
    async settle() {
      await Promise.all([...pending.values()]);
    },
    async drain() {
      for (let pass = 0; pass < KEYED_RUNNER_DRAIN_PASSES; pass++) {
        const running = [...pending.values()];
        if (running.length === 0) return;
        await Promise.all(running);
      }
    },
    clearForTest() {
      pending.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// [25858-25864] Yb 空占位；lCe/cCe/f3 终端引导字节表（m3 模块）。
// ---------------------------------------------------------------------------

/** Yb：模块装配空占位（供各 init 调用）。 */
export const noop = (): void => {};

/** lCe：ESC 字符。 */
const ESC_CHAR = "\x1B";

/** cCe：引导序列分隔符。 */
const INTRO_SEPARATOR = ";";

/** f3：终端引导（intro）字节值表 —— 均为对应 ASCII 字符码。 */
export const TERMINAL_INTRO_BYTES = {
  CSI: 91,
  OSC: 93,
  DCS: 80,
  APC: 95,
  PM: 94,
  SOS: 88,
  ST: 92,
};

// ---------------------------------------------------------------------------
// [25865-25888] cs/h3 + uCe：CSI 前缀与派生转义常量。
// ---------------------------------------------------------------------------

/** h3：CSI 引导串 "\x1B["。 */
const CSI_PREFIX = ESC_CHAR + String.fromCharCode(TERMINAL_INTRO_BYTES.CSI);

/**
 * cs：由若干段拼一个 CSI 序列 —— 无参 → "\x1B["；单参 → "\x1B<p>"；
 * 多参 → "\x1B<p1>;…;<pLast>"（最后一段紧跟分号之后，不加分号）。
 */
export function buildControlSequence(...parts: unknown[]): string {
  if (parts.length === 0) return CSI_PREFIX;
  if (parts.length === 1) return `${CSI_PREFIX}${parts[0]}`;
  const head = parts.slice(0, -1);
  const last = parts.at(-1);
  return `${CSI_PREFIX}${head.join(INTRO_SEPARATOR)}${last}`;
}

/** 以下 15 个转义常量与 bundle @25872-25886 逐字对应。 */
export const CSI_CURSOR_CHAR_ABS = buildControlSequence("G");
export const CSI_CURSOR_HOME = buildControlSequence("H");
export const CSI_ERASE_LINE_ALL = buildControlSequence(2, "K");
export const CSI_ERASE_SCREEN_ALL = buildControlSequence(2, "J");
export const CSI_ERASE_SCROLLBACK = buildControlSequence(3, "J");
export const CSI_RESET_SCROLL_REGION = buildControlSequence("r");
export const CSI_BRACKETED_PASTE_BEGIN = buildControlSequence("200~");
export const CSI_BRACKETED_PASTE_END = buildControlSequence("201~");
export const CSI_FOCUS_IN = buildControlSequence("I");
export const CSI_FOCUS_OUT = buildControlSequence("O");
export const CSI_KITTY_PUSH_FLAGS_5 = buildControlSequence(">5u");
export const CSI_KITTY_PUSH_FLAGS_1 = buildControlSequence(">1u");
export const CSI_KITTY_POP_FLAGS = buildControlSequence("<u");
export const CSI_MODIFY_OTHER_KEYS_2 = buildControlSequence(">4;2m");
export const CSI_MODIFY_OTHER_KEYS_DISABLE = buildControlSequence(">4m");

// [还原省略] g3/_3 模块装配（@25889-25900）仅为 init 依赖声明（m3/uCe/Yb 链）。

// ---------------------------------------------------------------------------
// [25901-25923] wx + yD：文本限额常量（Ja 的 ha 字符类内联）。
// ---------------------------------------------------------------------------

/** wx：另一处空占位函数。 */
export const noopFn = (): void => {};

/** dCe：文本扫描页大小（4 KiB）。 */
export const TEXT_WINDOW_BYTES = 4096;

/** JGr：4*4096*4096 = 64 MiB 文本上限。 */
export const MAX_TEXT_BYTES = 4 * TEXT_WINDOW_BYTES * TEXT_WINDOW_BYTES;

/** pCe：KiB。 */
export const KILOBYTE = 1024;

/** QGr：64*1024*1024 = 64 MiB 窗口上限。 */
export const MAX_WINDOW_BYTES = 64 * KILOBYTE * KILOBYTE;

/**
 * ha（Ja 模块 @6046-6073）的字符类值，内联还原：
 * `\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\u2028\u2029` + ese（`\p{Default_Ignorable_Code_Point}\u2800`）。
 */
const CONTROL_FORMAT_CHAR_CLASS =
  "\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Cn}\\u2028\\u2029\\p{Default_Ignorable_Code_Point}\\u2800";

/** e4r：单个"非法文本字符"（制表/换行/回车以外命中的控制类字符）。 */
export const INVALID_TEXT_CHAR_RE = new RegExp(`(?![\\t\\n\\r])[${CONTROL_FORMAT_CHAR_CLASS}]`, "u");
