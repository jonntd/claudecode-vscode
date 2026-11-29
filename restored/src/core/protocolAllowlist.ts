/**
 * protocolAllowlist —— 协议白名单 + 定长类型化栈 Stack。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：[8789-8854]（模块 `Ay`：URL 反斜杠探测
 * `Ih` + 协议白名单 `cae`；类 `ky`：定长类型化数值栈）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Ih   → urlAuthorityHasBackslash（URL 的协议后/authority 段是否含反斜杠）
 *   cae  → PROTOCOL_ALLOWLIST（协议白名单：http/https/ws/wss/ftp）
 *   Ay   → （模块 init：仅初始化 cae；并入本文件顶层）
 *   ky   → Stack（定长类型化栈，capacity 在 create 时选定 TypedArray 堆）
 *   #e   → Stack.#constructing（私有静态"构造中"哨兵，强制经 Stack.create 实例化）
 *   Qp   → isPositiveCapacityInt（正整数容量校验，@8839）
 *   fae  → selectCapacityTypedArray（容量 → TypedArray 构造器选择，@8840）
 *   Rw   → BigCapacityArray（容量 > 2^32 时的 Array 子类堆；定义于 vendor 区
 *          @8895-8900，属 lru-cache 模块所有物 —— 本文件本地同体副本，见下方注）
 *
 * 区间边界说明：
 *   - [8854-9702] 为 vendor lru-cache 模块（`ej` init @8854、`Ty/dae/QH/MR/uae/pae/
 *     uae/wit/mCr/Qp/fae/Rw/Ki` 声明块），由另一批次还原（src/vendor/lruCache.ts）。
 *     `ky` Stack 是 lru-cache 的内部结构，但按任务切分归入本文件；其依赖的
 *     `Qp`/`fae` 声明在 vendor 声明块（@8839/@8840），`Rw` 在 vendor init
 *     （@8895），此处按 1:1 同体重建（lruCache.ts 未导出这三个符号）。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 协议白名单：new Set(["http", "https", "ws", "wss", "ftp"])
 *   - Ih：先剥前导 [\x00-\x20] 与所有 [\t\n\r]；无 "://" → false；scheme 小写后
 *     在白名单内时，authority 的前导分隔符串含 "\" → true；随后首个 [/?#] 之前
 *     的段含 "\" → true
 *   - Stack：只能经 Stack.create(n) 实例化，否则 TypeError("instantiate Stack
 *     using Stack.create(n)")；容量非法/超上限时 create 返回普通空数组 []
 */

// ============================================================================
// 协议白名单（cae + Ay 模块 @8803-8805）
// ============================================================================

/** `cae`（@8803，Ay init @8804）：允许进入 URL 归一化/解析流程的协议集合。 */
export const PROTOCOL_ALLOWLIST: ReadonlySet<string> = new Set(["http", "https", "ws", "wss", "ftp"]);

// ============================================================================
// URL 反斜杠探测（Ih@8789-8801）
// ============================================================================

/**
 * `Ih`（@8789-8801）：URL 文本中是否出现"歧义反斜杠"。
 * - 前导 [\x00-\x20] 剥离、[\t\n\r] 全部移除后找 "://"（找不到 → false）；
 * - scheme 小写后若在白名单内：取 authority 前导分隔符串（`^[/\\]+`），
 *   含 "\" 即为真（浏览器把 `\` 当 `/` 处理导致的割接歧义），并把它从后续
 *   扫描段剥掉；
 * - 再取下一个 [/?#] 之前的段（无则取余下全部），含 "\" 即为真。
 */
export function urlAuthorityHasBackslash(url: string): boolean {
  url = url.replace(/^[\x00-\x20]+/, "").replace(/[\t\n\r]/g, "");
  const schemeEnd = url.indexOf("://");
  if (schemeEnd === -1) return false;
  let rest = url.slice(schemeEnd + 3);
  const scheme = url.slice(0, schemeEnd).toLowerCase();
  if (PROTOCOL_ALLOWLIST.has(scheme)) {
    const leadingSeparators = rest.match(/^[/\\]+/)?.[0] ?? "";
    if (leadingSeparators.includes("\\")) return true;
    rest = rest.slice(leadingSeparators.length);
  }
  const authorityEnd = rest.search(/[/?#]/);
  return (authorityEnd === -1 ? rest : rest.slice(0, authorityEnd)).includes("\\");
}

// ============================================================================
// 定长类型化栈（ky Stack @8807-8825 + Qp/fae @8839-8847 + Rw 本地副本）
// ============================================================================

/** `Rw`（vendor 区 @8895-8900，lru-cache 模块所有物；本地同体副本）：容量超出 32 位 TypedArray 时的零填充堆。 */
class BigCapacityArray extends Array<number> {
  constructor(capacity: number) {
    super(capacity);
    this.fill(0);
  }
}

/** Stack 堆的候选类型（fae 的返回值域）。 */
type CapacityHeap = Uint8Array | Uint16Array | Uint32Array | BigCapacityArray;

/** `Qp`（@8839）：容量必须是有限正整数。 */
function isPositiveCapacityInt(capacity: unknown): boolean {
  return (
    !!capacity && capacity === Math.floor(capacity as number) && (capacity as number) > 0 && isFinite(capacity as number)
  );
}

/** `fae`（@8840-8847）：按容量上界选择堆实现；非法/超 MAX_SAFE_INTEGER → null。 */
function selectCapacityTypedArray(capacity: number): (new (length: number) => CapacityHeap) | null {
  if (!isPositiveCapacityInt(capacity)) return null;
  if (capacity <= Math.pow(2, 8)) return Uint8Array;
  if (capacity <= Math.pow(2, 16)) return Uint16Array;
  if (capacity <= Math.pow(2, 32)) return Uint32Array;
  if (capacity <= Number.MAX_SAFE_INTEGER) return BigCapacityArray;
  return null;
}

/**
 * `ky`（@8807-8825）：定长类型化数值栈。
 * - 只能经 `Stack.create(capacity)` 实例化（私有静态哨兵把关）；
 * - push/pop 以 `length` 游标在预分配堆上 O(1) 移动，不做边界检查
 *   （调用方保证不越界）。
 */
export class Stack {
  heap: CapacityHeap;
  length: number;
  static #constructing = false;

  /** `ky.create`（@8811-8817）：容量非法 → 返回普通空数组；否则构造栈实例。 */
  static create(capacity: number): Stack | never[] {
    const Heap = selectCapacityTypedArray(capacity);
    if (!Heap) return [];
    Stack.#constructing = true;
    const stack = new Stack(capacity, Heap);
    Stack.#constructing = false;
    return stack;
  }

  constructor(capacity: number, Heap: new (length: number) => CapacityHeap) {
    if (!Stack.#constructing) throw TypeError("instantiate Stack using Stack.create(n)");
    this.heap = new Heap(capacity);
    this.length = 0;
  }

  /** `push`（@8822）：写入游标位并前移。 */
  push(value: number): void {
    this.heap[this.length++] = value;
  }

  /** `pop`（@8823-8824）：回退游标并返回该位的值。 */
  pop(): number {
    return this.heap[--this.length];
  }
}
