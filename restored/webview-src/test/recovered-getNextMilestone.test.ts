/**
 * recovered-getNextMilestone.test —— 语义钉死:getNextMilestone(原 vIt @5272328,
 * restored/webview/index.pretty.js 271361-271371)。
 *
 * 期望行为逐字对齐原版:
 *   - 未知 id(findIndex === -1)→ null,不进任何扫描
 *   - 先从当前里程碑往后找:第一个未完成的
 *   - 已完成的被跳过(t.includes(o.id) 为假才返回)
 *   - 之后全部完成时,从头兜底找第一个未完成的
 *   - 全部完成 → null
 *   - 返回的是 MILESTONES(e0)数组里的原对象,非拷贝
 * 完成列表存于原 DIe 键 "claude-vscode-onboarding-completed"(V5 → readCompletedMilestones 读)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import "./setup";
import { MILESTONES, markMilestoneComplete } from "../components/Onboarding";
import { getNextMilestone } from "../components/recovered/getNextMilestone";

const KEY_COMPLETED = "claude-vscode-onboarding-completed"; // 原 DIe @5271306

function setCompleted(ids: string[]): void {
  window.localStorage.setItem(KEY_COMPLETED, JSON.stringify(ids));
}

function clearCompleted(): void {
  window.localStorage.removeItem(KEY_COMPLETED);
}

const idOf = (index: number): string => MILESTONES[index].id;

test("未知 id → null(findIndex -1 短路)", () => {
  clearCompleted();
  assert.equal(getNextMilestone("not-a-milestone"), null);
});

test("无完成记录:当前之后第一个里程碑", () => {
  clearCompleted();
  assert.equal(getNextMilestone(idOf(0)), MILESTONES[1]);
  assert.equal(getNextMilestone(idOf(3)), MILESTONES[4]);
});

test("跳过已完成,命中之后第一个未完成的", () => {
  clearCompleted();
  setCompleted([idOf(1), idOf(2)]);
  assert.equal(getNextMilestone(idOf(0)), MILESTONES[3]);
});

test("当前自身已完成也照常往后推进", () => {
  clearCompleted();
  setCompleted([idOf(0), idOf(1)]);
  assert.equal(getNextMilestone(idOf(1)), MILESTONES[2]);
});

test("之后全部完成 → 从头兜底找第一个未完成的", () => {
  clearCompleted();
  setCompleted([idOf(1), idOf(2), idOf(3), idOf(4)]);
  assert.equal(getNextMilestone(idOf(3)), MILESTONES[0]);
});

test("当前是最后一个里程碑:前面还有未完成的 → 兜底命中", () => {
  clearCompleted();
  setCompleted([idOf(0)]);
  assert.equal(getNextMilestone(idOf(4)), MILESTONES[1]);
});

test("全部完成 → null", () => {
  clearCompleted();
  setCompleted(MILESTONES.map((m) => m.id));
  assert.equal(getNextMilestone(idOf(0)), null);
  assert.equal(getNextMilestone(idOf(4)), null);
});

test("返回 MILESTONES 数组里的原对象(非拷贝)", () => {
  clearCompleted();
  setCompleted([]);
  assert.equal(getNextMilestone(idOf(0)), MILESTONES[1]);
});

test("V5 读侧边界:键缺失与空串都视作无完成记录", () => {
  clearCompleted();
  assert.deepEqual(getNextMilestone(idOf(0)), MILESTONES[1]);
  window.localStorage.setItem(KEY_COMPLETED, "");
  assert.deepEqual(getNextMilestone(idOf(0)), MILESTONES[1]);
});

test("与 markMilestoneComplete 同一条存储链路:标记后 getNextMilestone 跳过它", () => {
  clearCompleted();
  assert.equal(markMilestoneComplete(idOf(0)), true);
  assert.equal(getNextMilestone(idOf(0)), MILESTONES[1]);
});
