/**
 * TranscriptDialog —— Agent-map 对话框外壳（原 XRt @278659-278696）。
 *
 * 原版结构：
 *   XRt  外壳。agents 经 Y$（useMemo [agentMapAgents.value, messages.value]）把无父链
 *        agent 按消息行 sdkParentToolUseId 重挂父链（Y$ @189159-189172，经 $pe @189247
 *        找行、Q$ @189256-189263 取行归属）；有 engineSurface 时套两层 wA（引擎任务
 *        容器）：外层收子代理调用行、内层收背景任务输出，再把合并后的行经 qRt
 *        （@278693-278695，taskId 建 Map）交给底下的 Agent map；
 *        没有 engineSurface 时直接渲染 Agent map。
 *   KRt  Agent map 本体 —— 已拆到 ./AgentMapDialog。
 *
 * 样式模块：ki = todoTree（iHnHpw）。
 */

import { useMemo } from "react";
import type { ReactNode } from "react";

import { useSignals } from "../store";
import { AgentMapDialog, type AgentLike } from "./AgentMapDialog";
import { EngineSurfaceTasksView } from "./SmallComponents";
import type { EngineSiteStoreLike, SubagentTaskLike } from "./SmallComponents";

export interface TranscriptDialogProps {
  session: Record<string, unknown>;
  context: unknown;
  renderTranscriptRow: (message: unknown, rowKey: unknown, extras: unknown) => ReactNode;
  onClose: () => void;
}

/** $pe @189247-189254 —— 按 tool_use id 找消息行（含该 tool_use 的行本体） */
function findToolUseRow(messages: readonly unknown[], id: string): { sdkParentToolUseId?: string; parentToolUseId?: string } | undefined {
  for (const row of messages as Array<{ type?: string; content?: Array<{ content?: { type?: string; id?: string } }> }>) {
    if (row.type !== "assistant") continue;
    for (const block of row.content ?? []) {
      if (block.content?.type === "tool_use" && block.content.id === id) return row as { sdkParentToolUseId?: string; parentToolUseId?: string };
    }
  }
  return undefined;
}

/** Q$ @189256-189263 —— 行的归属父链（sdkParentToolUseId 优先） */
function rowParentToolUseId(messages: readonly unknown[], id: string): string | undefined {
  const row = findToolUseRow(messages, id);
  if (row === undefined) return undefined;
  return row.sdkParentToolUseId !== undefined ? row.sdkParentToolUseId : row.parentToolUseId;
}

/** Y$ @189159-189172 —— 无父链的 agent 按 toolUseId 反查消息行重挂父链 */
function remapAgentParents(agents: Map<string, AgentLike>, messages: readonly unknown[]): Map<string, AgentLike> {
  let next: Map<string, AgentLike> | undefined;
  for (const [key, agent] of agents) {
    if (agent.parentToolUseId !== undefined || agent.toolUseId === undefined) continue;
    const parent = rowParentToolUseId(messages, agent.toolUseId);
    if (parent === undefined) continue;
    (next ??= new Map(agents)).set(key, { ...agent, parentToolUseId: parent });
  }
  return next ?? agents;
}

/** qRt @278693-278695 —— 行数组 → taskId 键 Map */
function rowsToTaskMap(rows: readonly unknown[]): Map<string, AgentLike> {
  return new Map(rows.map((row) => [(row as { taskId: string }).taskId, row as AgentLike]));
}

export function TranscriptDialog(props: TranscriptDialogProps): ReactNode {
  const { session, context, renderTranscriptRow, onClose } = props;
  useSignals();
  const rawAgents = ((session as { agentMapAgents?: { value: Map<string, AgentLike> } }).agentMapAgents?.value ?? new Map()) as Map<string, AgentLike>;
  const messagesValue = (session.messages as { value: unknown[] }).value;
  // 原体 XRt @278668：o = At(() => Y$(i, n), [i, n])
  const agents = useMemo(() => remapAgentParents(rawAgents, messagesValue), [rawAgents, messagesValue]);
  const backgroundTasks = ((session as { backgroundTasks?: { value: Map<string, { taskId: string }> } }).backgroundTasks?.value ?? new Map()) as Map<string, { taskId: string }>;
  const taskList = [...backgroundTasks.values()];
  const engineSurface = (session as { engineSurface?: unknown }).engineSurface;
  const messages = session.messages as { value: unknown[] };
  const busy = session.busy as { value: boolean };

  const render = (agentRows: Map<string, AgentLike>, tasks: readonly unknown[]): ReactNode => (
    <AgentMapDialog
      session={session as never}
      context={context}
      agents={agentRows}
      tasks={tasks as never}
      renderTranscriptRow={renderTranscriptRow}
      onClose={onClose}
    />
  );

  if (engineSurface !== undefined && engineSurface !== null) {
    return (
      <EngineSurfaceTasksView
        store={engineSurface as EngineSiteStoreLike}
        messages={messages}
        busy={busy}
        tasks={[...agents.values()] as unknown as SubagentTaskLike[]}
        absent="Agent"
        unoffered="an agent's activity line, summary, result, failure or transcript (the Agent map)"
      >
        {/* 原体 @278682-278688：children: (a) => … 内层 wA(…, tasks: [...r.values()], children: (l) =>
            m(KRt, { ...e, agents: qRt(a), tasks: qRt(l) }) —— agents 用外层合并后的行 */}
        {(mergedAgents) => (
          <EngineSurfaceTasksView
            store={engineSurface as EngineSiteStoreLike}
            messages={messages}
            busy={busy}
            tasks={taskList as unknown as SubagentTaskLike[]}
            absent=""
            unoffered="a background task's output (the Agent map)"
          >
            {(mergedTasks) => render(rowsToTaskMap(mergedAgents), mergedTasks)}
          </EngineSurfaceTasksView>
        )}
      </EngineSurfaceTasksView>
    );
  }
  // 原体 @278689：m(KRt, { ...e, agents: o, tasks: r })
  return render(agents, taskList);
}
