/**
 * runTracked —— 遥测运行包装（信号 effect 运行器，原 xn @177665-177675，restored/webview/index.pretty.js）。
 *
 * 语义（逐行对齐原版压缩体；丢失源中曾是恒等 (fn)=>fn（build@241873），完整还原按原版 xn+WD）：
 *   function xn(e) {
 *     var t = new WD(e);          // 新建 effect 实例
 *     try { t.c(); }              // 立刻同步执行回调（追踪期间读到的信号登记为依赖）
 *     catch (n) { throw (t.d(), n); }  // 回调抛错 → 先注销实例再原样重抛
 *     return t.d.bind(t);         // 返回绑定实例的 dispose —— 调用点用作 useEffect 清理函数
 *   }
 *
 * 用途/调用点（原版）：遥测/上报包装 —— 立刻跑一遍回调并追踪其读到的信号，
 * 返回的函数作为清理函数（dispose 后信号变更不再触发回调重跑）：
 *   - AppShell.tsx:260 / 394   return runTracked(() => { reportError(sessions.teleportError.value); })
 *   - ChatComposer（placeholders.tsx:4499）  useEffect(() => xn(() => { ... }))
 * 两者都在 useEffect 内调用，返回值即 effect cleanup —— 与恒等版 (fn)=>fn 的返回
 * 值形态兼容（函数），但语义升级为“追踪 + 可注销”。
 *
 * 依赖：WD（原 WD @177635-177664，跟踪类，未还原）——按任务约定一并转写进本文件并
 * export，加去重注释。WD 的方法与原版模块级信号核心状态/辅助函数（@preact/signals-core
 * 运行时，MV/BMe/oue/eWt/OMe/FMe/PMe + Ns/HD/TC/iue @177379-177634）耦合；这些共享
 * 运行时未列入本次丢失名单、全树无别处还原，故按原版最小切片逐字转写在文件底部
 * （不导出）。源信号本体（原 hu=Signal @177442 / F9=Computed @177566 / MMe @177423）
 * 不在本切片内，仅以结构化接口呈现 WD 所读写的协议面。
 */

/** 原依赖节点字段（@preact/signals-core SourceNode；节点由信号 value 读取时的 MMe @177423 构造） */
interface SignalSourceNode {
  /** 原 i —— 登记时的源版本号（prepareSources 会把它改成 -1 表示待比对） */
  i: number;
  /** 原 S —— 源信号（hu/F9 实例） */
  S: SourceSignal;
  /** 原 p —— 前驱源节点 */
  p: SignalSourceNode | undefined;
  /** 原 n —— 后继源节点 */
  n: SignalSourceNode | undefined;
  /** 原 r —— prepareSources 前的回滚链头 */
  r: SignalSourceNode | undefined;
}

/** 源信号协议面（原 hu=Signal @177442 / F9=Computed @177566 实例被本切片读写的成员） */
interface SourceSignal {
  /** 原 i —— 版本号 */
  i: number;
  /** 原 n —— 订阅节点链头 */
  n: SignalSourceNode | undefined;
  /** 原 h —— hasChanged（源版本与依赖节点记录版本比对） */
  h(): boolean;
  /** 原 S —— 订阅节点（hu.prototype.S @177449） */
  S(node: SignalSourceNode): void;
  /** 原 U —— 退订节点（hu.prototype.U @177456） */
  U(node: SignalSourceNode): void;
}

/* 状态位（@preact/signals-core Flags）：
   1=RUNNING(追踪中) 2=NOTIFIED(已入待刷队列) 4=OUTDATED 8=DISPOSED
   16=HAS_ERROR 32=TRACKED(4/16 仅原 F9=Computed 使用，不在本切片) */

/** 原 Ns @177409 —— 当前追踪中的 effect */
let activeSignal: EffectClass | undefined = void 0;
/** 原 HD @177419 —— 待刷 effect 队列头 */
let flushEffects: EffectClass | undefined = void 0;
/** 原 TC @177419 —— 批次/追踪深度（原版初值 0） */
let cycleActiveEffect = 0;
/** 原 iue @177420 —— 写循环深度 */
let cycleWriteDepth = 0;

/**
 * WD —— 信号 effect 跟踪类（原 WD @177635-177664，@preact/signals-core EffectClass）。
 * 与 recovered/WD.tsx 可能重复,集成时去重
 */
export class EffectClass {
  /** 原 x —— 回调（disposeSources 置回 void 0） */
  fn: (() => void | (() => void)) | undefined;
  /** 原 u —— 回调返回的清理函数 */
  cleanup: (() => void) | undefined;
  /** 原 s —— 源依赖节点链头 */
  sources: SignalSourceNode | undefined;
  /** 原 o —— 待刷队列后继 */
  nextPending: EffectClass | undefined;
  /** 原 f —— 状态位（初值 32=TRACKED） */
  flags: number;

  constructor(fn: (() => void | (() => void)) | undefined) {
    this.fn = fn;
    this.cleanup = void 0;
    this.sources = void 0;
    this.nextPending = void 0;
    this.flags = 32;
  }

  /** 原 c @177642-177652 —— 执行回调；先 _start 取回“结束”函数，finally 里调用 */
  _callback(): void {
    const end = this._start();
    try {
      if (8 & this.flags) return; // DISPOSED → 不再执行
      if (this.fn === void 0) return; // 无回调
      const cleanup = this.fn();
      if (typeof cleanup === "function") this.cleanup = cleanup;
    } finally {
      end();
    }
  }

  /** 原 S @177653-177658 —— 开始追踪，返回绑定 endEffect(prev) 的结束函数 */
  _start(): () => void {
    if (1 & this.flags) throw Error("Cycle detected");
    this.flags |= 1; // RUNNING
    this.flags &= -9; // 清 DISPOSED
    cleanupEffect(this);
    prepareSources(this);
    cycleActiveEffect++;
    const prevActiveSignal = activeSignal;
    activeSignal = this;
    return endEffect.bind(this, prevActiveSignal);
  }

  /** 原 N @177659-177661 —— 标脏并排入待刷队列（NOTIFIED 位防重复入队） */
  _mark(): void {
    if (!(2 & this.flags)) {
      this.flags |= 2;
      this.nextPending = flushEffects;
      flushEffects = this;
    }
  }

  /** 原 d @177662-177664 —— 注销：置 DISPOSED；若未在追踪中则立刻清依赖+跑清理 */
  _dispose(): void {
    this.flags |= 8;
    if (!(1 & this.flags)) disposeSources(this);
  }
}

/** 原 xn @177665-177673 —— runTracked 本体 */
export function runTracked(fn: () => void | (() => void)): () => void {
  const effect = new EffectClass(fn);
  try {
    effect._callback();
  } catch (error) {
    effect._dispose();
    throw error;
  }
  return effect._dispose.bind(effect);
}

/* ------------------------------------------------------------------ */
/* 原版模块级信号核心运行时切片（逐字对齐 @177379-177634，不导出）        */
/* ------------------------------------------------------------------ */

/** 原 PMe @177525 —— 任一源版本变化或 hasChanged → 需要重算 */
function needsToRecompute(effect: EffectClass): boolean {
  for (let node = effect.sources; node !== void 0; node = node.n) {
    if (node.S.i !== node.i || !node.S.h() || node.S.i !== node.i) return true;
  }
  return false;
}

/** 原 OMe @177530 —— 把依赖节点重新压回各源信号的订阅链头（t.i 置 -1 待比对） */
function prepareSources(effect: EffectClass): void {
  for (let node = effect.sources; node !== void 0; node = node.n) {
    const rollback = node.S.n;
    if (rollback !== void 0) node.r = rollback;
    node.S.n = node;
    node.i = -1;
    if (node.n === void 0) {
      effect.sources = node;
      break;
    }
  }
}

/** 原 FMe @177540 —— 摘除本次追踪新登记的节点，其余按回滚链恢复 */
function unsubscribeSources(effect: EffectClass): void {
  let node = effect.sources;
  let head: SignalSourceNode | undefined = void 0;
  while (node !== void 0) {
    const prev = node.p;
    if (node.i === -1) {
      node.S.U(node);
      if (prev !== void 0) prev.n = node.n;
      if (node.n !== void 0) node.n.p = prev;
    } else {
      head = node;
    }
    node.S.n = node.r;
    if (node.r !== void 0) node.r = void 0;
    node = prev;
  }
  effect.sources = head;
}

/** 原 BMe @177611 —— 在无追踪上下文中跑清理函数；清理抛错 → 注销实例后原样重抛 */
function cleanupEffect(effect: EffectClass): void {
  const cleanup = effect.cleanup;
  effect.cleanup = void 0;
  if (typeof cleanup === "function") {
    cycleActiveEffect++;
    const prevActiveSignal = activeSignal;
    activeSignal = void 0;
    try {
      cleanup();
    } catch (error) {
      effect.flags &= -2; // 清 RUNNING
      effect.flags |= 8; // 置 DISPOSED
      disposeSources(effect);
      throw error;
    } finally {
      activeSignal = prevActiveSignal;
      endBatch();
    }
  }
}

/** 原 oue @177626 —— 逐源退订，清空回调与依赖，再跑清理 */
function disposeSources(effect: EffectClass): void {
  for (let node = effect.sources; node !== void 0; node = node.n) node.S.U(node);
  effect.fn = void 0;
  effect.sources = void 0;
  cleanupEffect(effect);
}

/** 原 eWt @177630 —— _start 返回的结束函数（bind(this, prevActiveSignal)） */
function endEffect(this: EffectClass, prevActiveSignal: EffectClass | undefined): void {
  if (activeSignal !== this) throw Error("Out-of-order effect");
  unsubscribeSources(this);
  activeSignal = prevActiveSignal;
  this.flags &= -2; // 清 RUNNING
  if (8 & this.flags) disposeSources(this); // 追踪期间被注销 → 现在落地清理
  endBatch();
}

/** 原 MV @177379 —— 批次收尾：刷完待刷队列（错误只记首个，最后统一抛出） */
function endBatch(): void {
  if (!(cycleActiveEffect > 1)) {
    let error: unknown = void 0;
    let hasError = false;
    while (flushEffects !== void 0) {
      let effect: EffectClass | undefined = flushEffects;
      flushEffects = void 0;
      cycleWriteDepth++;
      while (effect !== void 0) {
        const next: EffectClass | undefined = effect.nextPending;
        effect.nextPending = void 0;
        effect.flags &= -3; // 清 NOTIFIED
        if (!(8 & effect.flags) && needsToRecompute(effect)) {
          try {
            effect._callback();
          } catch (caught) {
            if (!hasError) {
              error = caught;
              hasError = true;
            }
          }
        }
        effect = next;
      }
    }
    cycleWriteDepth = 0;
    cycleActiveEffect--;
    if (hasError) throw error;
  } else {
    cycleActiveEffect--;
  }
}
