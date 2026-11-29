/**
 * agentMap.test —— Agent map 子系统（原 KRt/QRt/XLn/QLn/bVe/YRt）与子代理
 * transcript 的帧流水线（原 vW/XIe/NLt/OLe/$$/MW）。
 *
 * SSR 下 effect 不跑，因此这里验证的是「结构」：树排序与挂载、行的键、
 * 行文本落到约定类名，以及帧→行折叠的语义（tool_result 回填、去重、prompt 兜底）。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AgentMapDialog, agentKey, agentTree } from "../components/AgentMapDialog";
import { TranscriptDialog } from "../components/TranscriptDialog";
import { rowsFromFrames } from "../store";

function agent(overrides: Record<string, unknown> = {}) {
  return { taskId: "t1", toolUseId: "tu1", description: "agent one", status: "working", startTime: 1000, ...overrides } as never;
}

/* ── bVe：排序与挂载 ── */

test("bVe：working 先、按 startTime 升序；终态按 endTime 降序", () => {
  const agents = new Map<string, never>([
    ["a", agent({ taskId: "a", toolUseId: "ta", status: "finished", startTime: 1, endTime: 10 })],
    ["b", agent({ taskId: "b", toolUseId: "tb", status: "working", startTime: 50 })],
    ["c", agent({ taskId: "c", toolUseId: "tc", status: "working", startTime: 20 })],
    ["d", agent({ taskId: "d", toolUseId: "td", status: "finished", startTime: 1, endTime: 99 })],
  ]);
  const roots = agentTree(agents);
  assert.deepEqual(
    roots.map((node) => node.agent.taskId),
    ["c", "b", "d", "a"],
  );
});

test("bVe：按 parentToolUseId 挂到父节点下，环不致死", () => {
  const agents = new Map<string, never>([
    ["parent", agent({ taskId: "parent", toolUseId: "tp", status: "working", startTime: 1 })],
    ["child", agent({ taskId: "child", toolUseId: "tc", parentToolUseId: "tp", status: "working", startTime: 2 })],
    // 互为父子的环：两个都成根，不递归炸栈
    ["x", agent({ taskId: "x", toolUseId: "tx", parentToolUseId: "ty", status: "finished", endTime: 5 })],
    ["y", agent({ taskId: "y", toolUseId: "ty", parentToolUseId: "tx", status: "finished", endTime: 6 })],
  ]);
  const roots = agentTree(agents);
  const parent = roots.find((node) => node.agent.taskId === "parent");
  assert.ok(parent, "父节点应是根");
  assert.deepEqual(
    parent!.children.map((node) => node.agent.taskId),
    ["child"],
  );
  // 环只有一端能当根（另一端已成它的子节点，vVe 守卫拦住回挂）
  assert.equal(roots.length, 2, "环上只留一个根");
  const cycleRoot = roots.find((node) => node.agent.taskId === "x" || node.agent.taskId === "y");
  assert.ok(cycleRoot, "环上应有一个根");
  assert.equal(cycleRoot!.children.length, 1, "环的另一端挂成子节点");
});

test("YRt：行身份用 toolUseId，缺失时回落 taskId", () => {
  assert.equal(agentKey(agent({ toolUseId: "tu9" })), "tu9");
  assert.equal(agentKey(agent({ toolUseId: undefined, taskId: "t9" })), "t9");
});

/* ── KRt 渲染形状 ── */

function sessionLike(agents: Map<string, never>) {
  return {
    messages: { value: [] },
    agentMapAgents: { value: agents },
    permissionRequests: { value: [] },
    backgroundTasks: { value: new Map() },
    backgroundTaskOutcomes: { value: new Map() },
    subagentTasks: { value: new Map() },
    usageData: { value: { totalTokens: 1234 } },
    summary: { value: "Fix the thing" },
    visiblyBusy: { value: true },
    busy: { value: true },
  } as never;
}

test("KRt：主代理行 + 子代理行 + 计数文案", () => {
  const agents = new Map<string, never>([
    ["t1", agent({ taskId: "t1", toolUseId: "tu1", description: "explore the repo", status: "working", startTime: Date.now() - 5000 })],
  ]);
  const html = renderToStaticMarkup(
    createElement(AgentMapDialog as never, {
      session: sessionLike(agents),
      context: {},
      agents,
      tasks: [],
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  assert.match(html, /Agent map/);
  assert.match(html, /1 agent · click an agent for details/);
  assert.match(html, /This session|Fix the thing/);
  assert.match(html, /explore the repo/);
  assert.match(html, /data-agent-status="working"/);
  // 行是按钮（可点开的语义）
  assert.match(html, /<button[^>]*data-agent-status="working"/);
});

test("KRt：背景任务列表 + 任务行属性", () => {
  const agents = new Map<string, never>();
  const tasks = [{ taskId: "bg1", taskType: "local_bash", description: "run the tests", startTime: Date.now() - 3000 }];
  const html = renderToStaticMarkup(
    createElement(AgentMapDialog as never, {
      session: sessionLike(agents),
      context: {},
      agents,
      tasks,
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  assert.match(html, /0 agents · click an agent for details/);
  // 原版文案就是「N background N task(s)」两段拼接（size 与 plural 都写一遍）
  assert.match(html, /1 background 1 task · click a task for details/);
  assert.match(html, /data-task-type="local_bash"/);
  assert.match(html, /run the tests/);
});

test("XRt：无 engineSurface 时直接落 Agent map（不需要引擎容器）", () => {
  const agents = new Map<string, never>();
  const html = renderToStaticMarkup(
    createElement(TranscriptDialog as never, {
      session: sessionLike(agents),
      context: {},
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  assert.match(html, /Agent map/);
});

/* ── 帧流水线（原 vW / XIe / rowsFromFrames） ── */

test("rowsFromFrames：user/assistant 帧成行，tool_result 回填到 tool_use 块", () => {
  const rows = rowsFromFrames([
    { type: "user", message: { role: "user", content: [{ type: "text", text: "hello" }] } },
    { type: "assistant", uuid: "u1", message: { role: "assistant", content: [{ type: "tool_use", id: "tu1", name: "Read", input: {} }] } },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].content[0].content.type, "tool_use");
  const filled = rowsFromFrames(
    [{ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", content: "file body" }] } }],
    rows,
  );
  assert.equal(filled.length, 2, "tool_result-only 帧不入列表，只回填");
  assert.deepEqual(filled[1].content[0].toolResult?.value, { type: "tool_result", tool_use_id: "tu1", content: "file body" });
});

test("rowsFromFrames：同一 assistant uuid 重复到达时替换而非追加", () => {
  const frame = (text: string) => ({
    type: "assistant",
    uuid: "same",
    message: { role: "assistant", content: [{ type: "text", text }] },
  });
  const rows = rowsFromFrames([frame("first"), frame("second")]);
  assert.equal(rows.length, 1);
  assert.equal((rows[0].content[0].content as { text: string }).text, "second");
});
