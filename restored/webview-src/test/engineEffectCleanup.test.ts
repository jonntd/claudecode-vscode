/**
 * engineEffectCleanup.test —— createEffect 的清理语义。
 *
 * 背景(2026-12-06 审计):createEffect 此前完全忽略 fn() 的返回值,而调用方
 *   (EngineSurfaceManager 的 answerPromptAsks 订阅处)注释声称"原 xn 的清理函数"
 *   并 return 了退订函数。后果:通道切换/dispose 后退订永不执行,
 *   connection.enginePromptAnswerers 条目单调累积,旧 answerer 仍会被 engine_prompt_ask 命中。
 *
 * 语义:fn() 返回的清理函数必须在 dispose 时执行;不返回时行为不变;dispose 幂等。
 * 注:effect 重跑路径由模块私有 track() 的 schedule 驱动,测试无法从外部触发,
 *    故只钉 dispose 路径(即本缺陷的真实发生面)。
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { createEffect } from "../engineSurface";

test("fn() 返回的清理函数在 dispose 时执行", () => {
  let cleaned = 0;
  const dispose = createEffect(() => () => {
    cleaned += 1;
  });
  assert.equal(cleaned, 0, "建立时不应执行清理");
  dispose();
  assert.equal(cleaned, 1);
});

test("fn() 不返回清理函数时行为不变(不报错)", () => {
  let ran = 0;
  const dispose = createEffect(() => {
    ran += 1;
  });
  assert.equal(ran, 1);
  assert.doesNotThrow(() => dispose());
  assert.equal(ran, 1, "无清理函数不得报错");
});

test("dispose 幂等:清理函数只执行一次", () => {
  let cleaned = 0;
  const dispose = createEffect(() => () => {
    cleaned += 1;
  });
  dispose();
  dispose();
  assert.equal(cleaned, 1);
});

test("清理函数抛错不影响 dispose 的其余解除", () => {
  let cleaned = 0;
  const dispose = createEffect(() => () => {
    cleaned += 1;
    throw new Error("cleanup boom");
  });
  assert.throws(() => dispose(), /cleanup boom/);
  assert.equal(cleaned, 1);
});