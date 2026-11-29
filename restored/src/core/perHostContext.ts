/**
 * 每 host 弱映射上下文容器（lt）与深比较（wh）。
 *
 * 来源：vendor/bundle.pretty.js 1049-1092（两者同属一个模块 `Xa`，故按任务说明
 * 合并到本文件还原；另含同模块的调试开关 `yn`/`Wnt`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   yn   → isDebugEnabled（调试开关；`Wnt` 在 bundle 中仅声明/读取，恒为 false）
 *   Wnt  → DEBUG_FLAG
 *   lt   → PerHostContext（类）
 *   goe  → isObjectLike
 *   wh   → deepEqual
 *   Knt  → deepEqualIterative
 *   qnt  → isSameContainerKind
 *   _oe  → isPlainObject
 */

/** Wnt → DEBUG_FLAG：模块级调试标记（bundle 中无赋值点，语义为可由外部打开的开关）。 */
let DEBUG_FLAG: boolean | undefined;

/** yn → isDebugEnabled：调试开关读取（`Wnt === true`）。 */
export function isDebugEnabled(): boolean {
  return DEBUG_FLAG === true;
}

/**
 * lt → PerHostContext：以宿主对象（host）为弱键的按需状态容器。
 * 全 bundle 广泛使用：`new lt(() => 新状态)` 后用 `.of(host)` 取得该 host 的专属状态，
 * host 不可达时状态随 WeakMap 自动回收。
 */
export class PerHostContext<T> {
  #createState: () => T;
  #states = new WeakMap<object, T>();

  constructor(createState: () => T) {
    this.#createState = createState;
  }

  /** of(key)：返回该 host 关联的状态；不存在则用工厂创建并缓存。 */
  of(key: object): T {
    const existing = this.#states.get(key);
    if (existing !== void 0) return existing;
    const created = this.#createState();
    this.#states.set(key, created);
    return created;
  }
}

/** goe → isObjectLike：非 null 的对象（或数组等引用类型）。 */
function isObjectLike(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/** wh → deepEqual：迭代式深比较，允许循环引用（Object.entries + true）。 */
export function deepEqual(a: unknown, b: unknown): boolean {
  return deepEqualIterative(a, b, Object.entries as (o: object) => [string, unknown][], true);
}

/**
 * Knt → deepEqualIterative：栈式深比较。
 * - 基本值按 !== 判等；
 * - 对象需同种容器（qnt）且键集合一致；值对压栈续比；
 * - allowCycles 为 true 时用 Map<对象, Set<目标>> 跳过已见配对（容忍循环引用），
 *   否则见重复配对即判不等。
 */
function deepEqualIterative(
  a: unknown,
  b: unknown,
  entriesOf: (o: object) => [string, unknown][],
  allowCycles: boolean,
): boolean {
  const seen = new Map<object, Set<object>>();
  const stack: [unknown, unknown][] = [[a, b]];
  while (stack.length > 0) {
    const [left, right] = stack.pop()!;
    if (!isObjectLike(left) || !isObjectLike(right)) {
      if (left !== right) return false;
      continue;
    }
    const seenTargets = seen.get(left);
    if (seenTargets !== void 0) {
      if (seenTargets.has(right)) continue;
      if (!allowCycles) return false;
      seenTargets.add(right);
    } else seen.set(left, new Set([right]));
    const rightEntries = new Map(entriesOf(right));
    const leftEntries = entriesOf(left);
    if (!isSameContainerKind(left, right) || leftEntries.length !== rightEntries.size) return false;
    for (const [key, value] of leftEntries) {
      if (!rightEntries.has(key)) return false;
      stack.push([value, rightEntries.get(key)]);
    }
  }
  return true;
}

/** qnt → isSameContainerKind：两边须同为等长数组，或同为普通对象。 */
function isSameContainerKind(left: object, right: object): boolean {
  if (Array.isArray(left) || Array.isArray(right))
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length;
  return isPlainObject(left) && isPlainObject(right);
}

/** _oe → isPlainObject：原型为 Object.prototype 或 null 的对象。 */
function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
