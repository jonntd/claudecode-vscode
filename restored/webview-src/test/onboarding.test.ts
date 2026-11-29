/**
 * onboarding.test —— 首跑引导状态机（原 e0/V5/PIe/Mse/CIt @5269xxx-5274xxx）。
 *
 * 覆盖：里程碑定义完整性；完成标记的持久化与事件派发；重复标记幂等；
 * tooltip 已忽略后不再标记；toggle 往返。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MILESTONES,
  markMilestoneComplete,
  readCompletedMilestones,
  resetOnboarding,
} from "../components/Onboarding";

const KEY_TOOLTIP = "claude-vscode-onboarding-tooltip-dismissed";

function clearStorage(): void {
  resetOnboarding();
  window.localStorage.clear();
}

test("e0：5 条里程碑，id 唯一且必有 suggestions", () => {
  assert.equal(MILESTONES.length, 5);
  const ids = new Set(MILESTONES.map((m) => m.id));
  assert.equal(ids.size, 5);
  for (const m of MILESTONES) {
    assert.ok(Array.isArray(m.suggestions), `${m.id} 缺 suggestions`);
    assert.ok(m.title.length > 0 && m.successTitle.length > 0, `${m.id} 标题缺失`);
  }
  assert.deepEqual(
    MILESTONES.map((m) => m.id),
    ["write-code", "highlight-code", "claude-rules", "auto-accept", "plan-mode"],
  );
});

test("Mse：标记完成落盘 + 派发 milestone-completed + 幂等", () => {
  clearStorage();
  const events: unknown[] = [];
  const onEvent = (event: Event) => events.push((event as CustomEvent).detail);
  window.addEventListener("claude-onboarding-milestone-completed", onEvent);

  let payload: { completedCount: number; remainingCount: number } | undefined;
  assert.equal(markMilestoneComplete("write-code", (p) => { payload = p; }), true);
  assert.deepEqual(readCompletedMilestones(), ["write-code"]);
  assert.equal(payload?.completedCount, 1);
  assert.equal(payload?.remainingCount, 4);
  assert.equal(events.length, 1);

  // 已完成的重复标记 → false，不重复写
  assert.equal(markMilestoneComplete("write-code"), false);
  assert.deepEqual(readCompletedMilestones(), ["write-code"]);
  // 未知 id → false
  assert.equal(markMilestoneComplete("not-a-milestone"), false);

  window.removeEventListener("claude-onboarding-milestone-completed", onEvent);
});

test("Mse：tooltip 已忽略后不再标记", () => {
  clearStorage();
  window.localStorage.setItem(KEY_TOOLTIP, "true");
  assert.equal(markMilestoneComplete("plan-mode"), false);
  assert.deepEqual(readCompletedMilestones(), []);
});

test("V5：损坏的 localStorage 值回退为空数组", () => {
  clearStorage();
  window.localStorage.setItem("claude-vscode-onboarding-completed", "{not json");
  assert.deepEqual(readCompletedMilestones(), []);
});

/* ── 里程碑触发器（原 v8n/g8n/b8n/yIt/xIt） ── */

import {
  detectMilestonesInMessages,
  detectMilestonesOnSend,
  milestonesArmed,
  milestonesInContent,
} from "../components/Onboarding";

/** 造一条 assistant 内容块（原形状：{content:tool_use, toolResult:{value}}） */
function toolRow(name: string, input: unknown, isError = false): unknown {
  return {
    content: { type: "tool_use", name, input },
    toolResult: { value: isError ? { is_error: true } : { content: "ok" } },
  };
}

test("v8n：成功的 Edit/Write/MultiEdit → write-code", () => {
  for (const name of ["Edit", "Write", "MultiEdit"]) {
    assert.deepEqual(milestonesInContent([toolRow(name, { file_path: "/a/b.ts" })]), ["write-code"]);
  }
  // Read 之类不算
  assert.deepEqual(milestonesInContent([toolRow("Read", { file_path: "/a/b.ts" })]), []);
});

test("v8n：失败的写入不触发（is_error）", () => {
  assert.deepEqual(
    milestonesInContent([toolRow("Edit", { file_path: "/a/b.ts" }, true)]),
    [],
  );
  // 没有 toolResult 也不触发
  assert.deepEqual(milestonesInContent([{ content: { type: "tool_use", name: "Write", input: {} } }]), []);
});

test("v8n：写 CLAUDE.md 额外触发 claude-rules（大小写不敏感）", () => {
  assert.deepEqual(
    milestonesInContent([toolRow("Write", { file_path: "/repo/CLAUDE.md" })]),
    ["write-code", "claude-rules"],
  );
  assert.deepEqual(
    milestonesInContent([toolRow("Edit", { file_path: "/repo/sub/claude.MD" })]),
    ["write-code", "claude-rules"],
  );
  // 名字相近但不同名不触发
  assert.deepEqual(milestonesInContent([toolRow("Edit", { file_path: "/repo/CLAUDE.md.bak" })]), [
    "write-code",
  ]);
});

test("v8n：ExitPlanMode → plan-mode（与写码互不干扰）", () => {
  assert.deepEqual(milestonesInContent([toolRow("ExitPlanMode", {})]), ["plan-mode"]);
  assert.deepEqual(
    milestonesInContent([toolRow("Edit", { file_path: "/x" }), toolRow("ExitPlanMode", {})]),
    ["write-code", "plan-mode"],
  );
});

test("_It：引导关闭或 tooltip 已忽略时触发器不生效", () => {
  clearStorage();
  assert.equal(milestonesArmed(true), true);
  // 关掉引导开关
  assert.equal(milestonesArmed(false), false);
  // 忽略 tooltip 后即使开关是开的也不武装
  window.localStorage.setItem(KEY_TOOLTIP, "true");
  assert.equal(milestonesArmed(true), false);
  clearStorage();
});

test("yIt：只扫游标之后的行，标记完成并回调计数", () => {
  clearStorage();
  const messages = [
    { type: "user", content: [{ content: { type: "text" } }] },
    { type: "assistant", content: [toolRow("Edit", { file_path: "/a.ts" })] },
  ];
  const payloads: Array<{ milestoneId: string; completedCount: number; remainingCount: number }> = [];
  detectMilestonesInMessages(messages, 0, true, (p) => payloads.push(p));
  assert.deepEqual(readCompletedMilestones(), ["write-code"]);
  assert.deepEqual(payloads, [{ milestoneId: "write-code", completedCount: 1, remainingCount: 4 }]);

  // 游标推进后再扫不会重复（markMilestoneComplete 本身也幂等）
  detectMilestonesInMessages(messages, messages.length, true, (p) => payloads.push(p));
  assert.equal(payloads.length, 1);

  // 新行出现 → 继续触发
  detectMilestonesInMessages(
    [...messages, { type: "assistant", content: [toolRow("ExitPlanMode", {})] }],
    1,
    true,
    (p) => payloads.push(p),
  );
  assert.deepEqual(readCompletedMilestones(), ["write-code", "plan-mode"]);
  assert.equal(payloads.length, 2);
});

test("yIt：引导关闭时整段跳过（一条都不标记）", () => {
  clearStorage();
  detectMilestonesInMessages(
    [{ type: "assistant", content: [toolRow("Write", { file_path: "/CLAUDE.md" })] }],
    0,
    false,
  );
  assert.deepEqual(readCompletedMilestones(), []);
});

test("xIt：发送时有选区 → highlight-code；acceptEdits → auto-accept", () => {
  clearStorage();
  const payloads: Array<{ milestoneId: string }> = [];
  const log = (p: { milestoneId: string }) => payloads.push(p);
  detectMilestonesOnSend({ selectedText: "const a = 1" }, true, "default", true, log);
  assert.deepEqual(readCompletedMilestones(), ["highlight-code"]);

  detectMilestonesOnSend(undefined, false, "acceptEdits", true, log);
  assert.deepEqual(readCompletedMilestones(), ["highlight-code", "auto-accept"]);

  // 没选区、非 acceptEdits → 什么都不发生
  detectMilestonesOnSend({}, false, "plan", true, log);
  assert.equal(payloads.length, 2);

  // 引导关掉 → 不触发
  detectMilestonesOnSend({ selectedText: "x" }, true, "acceptEdits", false, log);
  assert.equal(payloads.length, 2);
  clearStorage();
});
