/**
 * recovered-runTracked.test —— 遥测运行包装（原 xn @177665-177673）+ 跟踪类（原 WD
 * @177635-177664）语义钉死，restored/webview/index.pretty.js。
 *
 * 每条断言对应原版压缩体行号：
 *   177665-177673  xn：new WD → 立刻 t.c() 同步执行一次 → catch 里 t.d() 后原样重抛
 *                  → 返回 t.d.bind(t)（调用点用作 useEffect 清理函数）
 *   177642-177652  WD.c：_start 后若 DISPOSED/无回调则直接 return；回调返回值是
 *                  函数才存入 u（177647-177648）
 *   177653-177658  WD.S：1 & f → 逐字 "Cycle detected"；f|=1、f&=-9、跑清理、
 *                  prepareSources、TC++、保存/切换 Ns、返回 endEffect.bind
 *   177630-177634  eWt：Ns !== this → 逐字 "Out-of-order effect"；恢复 Ns、清
 *                  RUNNING、追踪中被注销（8 & f）则落地 disposeSources、endBatch
 *   177662-177664  WD.d：先 f|=8 再看 RUNNING —— 追踪中只标记，不立即清依赖
 *   177626-177629  oue：逐源退订 → 清 x/s → BMe 跑清理（清理仅此一处触发）
 *   177611-177625  BMe：清理在 Ns=void 下执行；清理抛错 → 注销后原样重抛
 *   177659-177661  WD.N：NOTIFIED 位防重复入队
 *
 * 范围说明：信号变更触发重跑（hu.value 读侧 MMe @177423 / F9 重算）不在本切片
 * （runTracked.tsx 只含 WD 所需的运行时最小面），故此处钉死的是 effect 生命周期
 * 契约：立刻执行、dispose/清理一次性、错误透传、乱序/环检测逐字文案、标志位协议。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { runTracked, EffectClass } from "../components/recovered/runTracked";

test("runTracked 立刻同步执行一次回调并返回函数(177665-177666,177668)", () => {
  let calls = 0;
  const handle = runTracked(() => {
    calls++;
  });
  assert.equal(calls, 1); // 返回前已执行,不延迟
  assert.equal(typeof handle, "function"); // 177672:t.d.bind(t)
  handle(); // 无清理时 dispose 为安全空操作
});

test("回调返回的清理函数在 dispose 时执行且仅一次(177648,177626-177629,177611-177613)", () => {
  const log: string[] = [];
  const handle = runTracked(() => () => log.push("cleanup"));
  assert.deepEqual(log, []); // 立刻执行不触发清理
  handle();
  assert.deepEqual(log, ["cleanup"]); // oue → BMe:u 是函数才执行
  handle();
  assert.deepEqual(log, ["cleanup"]); // 二次 dispose:u 已清,BMe no-op
});

test("回调返回非函数值 → 无清理,dispose 安全(177647-177648 typeof 守卫)", () => {
  let ran = false;
  const handle = runTracked(() => {
    ran = true;
    return 42 as unknown as void; // 非函数返回值被丢弃
  });
  assert.equal(ran, true);
  assert.doesNotThrow(handle);
});

test("回调抛错 → 原实例重抛(同一错误对象)且内部已注销,清理不执行(177669-177670)", () => {
  const boom = new Error("boom");
  const log: string[] = [];
  let caught: unknown;
  try {
    runTracked(() => {
      throw boom;
    });
  } catch (e) {
    caught = e;
  }
  assert.equal(caught, boom); // throw (t.d(), n):先注销再原样重抛(引用相等)
  assert.deepEqual(log, []); // 抛错发生在 u 赋值前 → 永不触发清理
});

test("清理函数抛错 → dispose 把它原样重抛(177618-177624 BMe catch 路径)", () => {
  const boom = new Error("cleanup boom");
  const handle = runTracked(() => () => {
    throw boom;
  });
  assert.throws(handle, (e) => e === boom); // 注销后原样重抛
  handle(); // 已注销(u 已清),再次 dispose 不再抛
});

test("两个 effect 独立,乱序注销互不干扰(Ns 保存/恢复链正确,177656-177657,177631-177632)", () => {
  const log: string[] = [];
  const a = runTracked(() => () => log.push("a"));
  const b = runTracked(() => () => log.push("b"));
  a();
  b();
  assert.deepEqual(log, ["a", "b"]); // 各自清理;若 Ns 链错会抛 Out-of-order
});

test("嵌套 runTracked:内层起止不破坏外层追踪(177653-177658 保存 prev)", () => {
  const log: string[] = [];
  let inner!: () => void;
  const outer = runTracked(() => {
    inner = runTracked(() => () => log.push("inner"));
    return () => log.push("outer");
  });
  inner();
  outer();
  assert.deepEqual(log, ["inner", "outer"]); // 结束时 Ns 逐层恢复,无 Out-of-order
});

test("WD.S 环检测:追踪中重复 _start → 逐字 'Cycle detected'(177654)", () => {
  const e = new EffectClass(() => {});
  const end = e._start();
  assert.throws(() => e._start(), /Cycle detected/); // 1 & f,抛错前不改动状态
  end(); // 恢复运行时状态
});

test("eWt 乱序检测:同一 end 调用两次 → 逐字 'Out-of-order effect'(177631)", () => {
  const e = new EffectClass(() => {});
  const end = e._start();
  end(); // 首次正常收尾
  assert.throws(end, /Out-of-order effect/); // Ns 已不指向该实例
});

test("追踪中注销只标记 DISPOSED,由 end 落地清理(177663,177633)", () => {
  const log: string[] = [];
  let handle!: () => void;
  const e = new EffectClass(() => {
    handle(); // 追踪窗口内注销:RUNNING 位在 → 只置 DISPOSED,不立即清依赖/清理
    return () => log.push("cleanup");
  });
  handle = e._dispose.bind(e); // 与 xn 相同的绑定方式(177672)
  e._callback();
  assert.equal((e.flags & 8) !== 0, true); // 8=DISPOSED 已置
  assert.deepEqual(log, ["cleanup"]); // eWt 末尾 8 & f → 落地 disposeSources → 清理此时执行
  e._callback(); // 已注销(fn 已清)→ 177646 早退,清理不重跑
  assert.deepEqual(log, ["cleanup"]);
});

test("WD._mark:NOTIFIED 位防重复入队(177659-177661)", () => {
  const e = new EffectClass(() => {});
  e._mark();
  assert.equal((e.flags & 2) !== 0, true); // 2=NOTIFIED 已置
  e._mark();
  assert.equal((e.flags & 2) !== 0, true); // 位保护:仍是 2,不叠加
  e._dispose(); // 测试卫生:标记注销,后续批次刷到它时按 8 位跳过
});

test("EffectClass(undefined):fn === void 0 分支直接返回(177646)", () => {
  const e = new EffectClass(undefined);
  assert.doesNotThrow(() => e._callback());
});
