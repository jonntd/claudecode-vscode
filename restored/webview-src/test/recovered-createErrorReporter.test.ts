/**
 * recovered-createErrorReporter.test —— 错误播报工厂（原 uW @271062-271074）语义钉死。
 *
 * 每条断言对应原版压缩体行号：
 *   271067-271069  首次调用只建基线（!t → t=!0; return），不播报
 *   271067         n=o 在播报判定前无条件执行 —— 被静默的调用同样前移基线
 *   271071         suppress（原 r）真值 → 静默；原版调用点 @274311 传 isLoading
 *   271071         消息未变化（原 !s，o !== n）→ 静默
 *   271071         消息 falsy（原 !o：undefined/""/0/false）→ 静默
 *   271072         播报文案逐字模板 `Error: ${o}`（truthy 非 string 也按插值转 string）
 *   271062-271074  每次工厂调用返回独立闭包（t/n 为函数内局部量）
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createErrorReporter } from "../components/recovered/createErrorReporter";

test("首建基线静默;未变化静默;变化才播报 Error: <msg>", () => {
  const calls: string[] = [];
  const rep = createErrorReporter((text) => calls.push(text));
  rep("boom"); // 271067-271069:首次只建基线
  assert.deepEqual(calls, []);
  rep("boom"); // 271071:!s 未变化 → 静默
  assert.deepEqual(calls, []);
  rep("boom2"); // 271072:变化 → 播报,文案逐字 `Error: boom2`
  assert.deepEqual(calls, ["Error: boom2"]);
  rep("boom2", false); // 第二参缺省 false,显式 false 等价 → 变化才播
  assert.deepEqual(calls, ["Error: boom2"]);
});

test("suppress=true 静默且基线仍前移(n=o 无条件执行)", () => {
  const calls: string[] = [];
  const rep = createErrorReporter((text) => calls.push(text));
  rep("first"); // 基线 = "first"
  rep("second", true); // 271071:r 真值 → 静默,但 271067 已把基线刷成 "second"
  assert.deepEqual(calls, []);
  rep("second"); // 与已前移的基线相同 → 静默(不被误报为变化)
  assert.deepEqual(calls, []);
  rep("third");
  assert.deepEqual(calls, ["Error: third"]);
});

test("falsy 消息静默(!o),truthy 非字符串按模板插值", () => {
  const calls: string[] = [];
  const rep = createErrorReporter((text) => calls.push(text));
  rep("init"); // 基线
  rep(""); // 271071:!"" → 静默,基线前移为 ""
  rep(undefined); // changed 但 falsy → 静默
  rep(0); // falsy → 静默
  rep(false); // falsy → 静默
  assert.deepEqual(calls, []);
  rep(5); // truthy 非 string → 271072 模板插值
  assert.deepEqual(calls, ["Error: 5"]);
});

test("首次消息为 undefined 也只建基线,之后变化才播", () => {
  const calls: string[] = [];
  const rep = createErrorReporter((text) => calls.push(text));
  rep(undefined); // 271063-271064:n 初值即 undefined,首调建基线
  rep(undefined); // 未变化 → 静默
  assert.deepEqual(calls, []);
  rep("boom");
  assert.deepEqual(calls, ["Error: boom"]);
});

test("工厂每次调用返回独立闭包,实例互不串扰", () => {
  const a: string[] = [];
  const b: string[] = [];
  const repA = createErrorReporter((text) => a.push(text));
  const repB = createErrorReporter((text) => b.push(text));
  repA("x"); // repA 基线
  repB("x"); // repB 基线
  assert.deepEqual(a, []);
  assert.deepEqual(b, []);
  repA("y");
  assert.deepEqual(a, ["Error: y"]);
  assert.deepEqual(b, []);
  repB("x2");
  assert.deepEqual(b, ["Error: x2"]);
});
