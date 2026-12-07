/**
 * AgentMapDialog —— Agent map 对话框的四个视图（原 KRt / QRt / XLn / QLn / eTn / iTn / oTn / sTn / aTn）。
 *
 * 原版结构（webview/index.original.js @5413021 起）：
 *   KRt  ✕ 对话框壳：标题 "Agent map"，树 + 背景任务列表，按 `sel` 切换三个子视图
 *   QLn  主代理行（This session：状态点 + 标题 + 模型 · 上下文 tokens）
 *   QRt  子代理节点递归（XLn 行 + children 嵌套）
 *   XLn  子代理行（状态点 + description + 耗时/tokens）
 *   eTn  主代理卡（状态 · 模型 · tokens + 各状态计数）
 *   iTn  子代理卡（meta / Spawned by / 活动行 / 失败原因 / 结果 / Prompt /
 *        Tool calls / Open transcript / Stop agent），`view==="transcript"` 时
 *        换成 jRt（SubagentTranscript）
 *   oTn/sTn  背景任务列表与行；aTn 任务卡（含 NRt 实时输出）
 *   kae  子视图壳：复用 Dialog，隐藏关闭按钮、把 onBack 接到关闭位
 *
 * 状态点体系：G$ = 状态 + 权限等待集合 → working/waiting/finished/failed/stopped；
 * g8 = 状态 → 状态点样式（running/waiting/idle/failed）。
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { todoTree as ki } from "../styles";
import { Dialog } from "./placeholders";
import { aj, Xg, type ModelEntry } from "./recovered/fPt";
import { SubagentTranscript } from "./SubagentTranscript";

declare function useSignals(): void;

/* ── 样式模块（原 Ee = MCP 对话框样式表 IHCQeQ，只用到两键） ── */
const Ee = {
  serverItem: "serverItem_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
} as const;

/* ── 状态点（原 K5 / GLn / ff） ── */
const K5 = {
  statusDot: "statusDot_BIoFGQ",
  statusDotRunning: "statusDotRunning_BIoFGQ",
  statusDotWaiting: "statusDotWaiting_BIoFGQ",
  statusDotIdle: "statusDotIdle_BIoFGQ",
  statusDotUnread: "statusDotUnread_BIoFGQ",
  statusDotFailed: "statusDotFailed_BIoFGQ",
  statusDotElsewhere: "statusDotElsewhere_BIoFGQ",
} as const;

const GLn: Record<string, string> = {
  running: K5.statusDotRunning,
  waiting: K5.statusDotWaiting,
  idle: K5.statusDotIdle,
  unread: K5.statusDotUnread,
  failed: K5.statusDotFailed,
};

function StatusDot({ state, ring = false, title, className }: { state: string | undefined; ring?: boolean; title?: string; className?: string }): ReactNode {
  return (
    <span
      className={`${K5.statusDot} ${(state === undefined ? undefined : GLn[state]) ?? ""}${ring ? ` ${K5.statusDotElsewhere}` : ""}${className ? ` ${className}` : ""}`}
      data-status-dot={state}
      title={title}
    />
  );
}

/** m8 @3644900 —— 状态文案 */
const m8: Record<string, string> = {
  working: "Working",
  waiting: "Waiting for your permission",
  finished: "Finished",
  failed: "Failed",
  stopped: "Stopped",
};

/** g8 @3644972 —— 状态 → 状态点样式 */
function g8(status: string | undefined): string | undefined {
  switch (status) {
    case "working":
      return "running";
    case "waiting":
      return "waiting";
    case "finished":
      return "idle";
    case "failed":
    case "stopped":
      return "failed";
    // 原版 @189075-189087 无 default:未命中返回 undefined,状态点不带状态类。
    // 还原补的 default:"idle" 会把未知状态误染成灰色"空闲"点。
  }
}

/** G$ @3644772 —— working 且处于权限等待 → waiting */
function agentStatus(agent: AgentLike, waiting: Set<string>): string {
  const status = agent.status ?? "";
  if (status === "working" && agent.taskId !== undefined && waiting.has(agent.taskId)) return "waiting";
  return status;
}

/* ── 型 ── */
export interface AgentLike {
  taskId: string;
  toolUseId?: string;
  parentToolUseId?: string;
  wakeToolUseIds?: string[];
  description?: string;
  prompt?: unknown;
  summary?: string;
  error?: string;
  status?: string;
  subagentType?: string;
  isBackgrounded?: boolean;
  startTime?: number;
  endTime?: number;
  model?: string;
  textRemoved?: boolean;
  result?: string;
  resultAt?: number;
  usage?: { totalTokens?: number; durationMs?: number };
  recentTools?: string[];
  rowsRemoved?: number;
  [k: string]: unknown;
}

export interface TaskLike {
  taskId: string;
  taskType?: string;
  description?: string;
  startTime?: number;
  toolUseId?: string;
  [k: string]: unknown;
}

interface AgentTreeNode {
  agent: AgentLike;
  children: AgentTreeNode[];
}

type Selection = { kind: "main" } | { kind: "agent"; key: string } | { kind: "task"; taskId: string } | null;

/* ── 小工具 ── */
const KIe = "the main agent";
const tpe = "fork"; // 原常量：fork 型子代理标记

/** YRt —— 行的稳定身份（toolUseId 优先） */
export function agentKey(agent: AgentLike): string {
  return agent.toolUseId ?? agent.taskId;
}

/** I0 @3643209 —— 该子代理占据的行索引集（toolUseId + wakeToolUseIds） */
function callToolUseIds(agent: AgentLike): string[] {
  return agent.toolUseId === undefined ? (agent.wakeToolUseIds ?? []) : [agent.toolUseId, ...(agent.wakeToolUseIds ?? [])];
}

/** eae @5325131 —— 只留属于这些 tool_use 的行 */
function rowsOfAgent(rows: readonly AgentRow[], ids: string[]): AgentRow[] {
  if (ids.length === 0) return [];
  return rows.filter((row) => {
    const id = rowToolUseId(row);
    return id !== undefined && ids.includes(id);
  });
}

/** lv —— 行的归属 toolUseId（父调用 id；原体 lv @186496-186498 sdk 优先，eae @274004 经它过滤行） */
function rowToolUseId(row: AgentRow): string | undefined {
  if (row.sdkParentToolUseId !== undefined) return row.sdkParentToolUseId;
  if (row.parentToolUseId !== undefined) return row.parentToolUseId;
  for (const block of row.content ?? []) {
    const inner = block.content as { type?: string; id?: string } | undefined;
    if (inner?.type === "tool_use" && inner.id !== undefined) return inner.id;
  }
  return undefined;
}

interface AgentRow {
  type?: string;
  content?: Array<{ content?: { type?: string; name?: string; id?: string; text?: string; input?: unknown }; toolResult?: { value?: unknown }; key?: string }>;
  origin?: { kind?: string; subkind?: string };
  parentToolUseId?: string;
  sdkParentToolUseId?: string;
  model?: string;
  createdAt?: number;
  timestamp?: number;
  [k: string]: unknown;
}

/** tTn @5417132 —— 会话里所有 tool_use 块 */
function toolUseBlocks(rows: readonly AgentRow[]): Array<{ content: { type: string; name?: string; id?: string; input?: unknown }; toolResult?: { value?: unknown }; key?: string }> {
  const out: Array<{ content: { type: string; name?: string; id?: string; input?: unknown }; toolResult?: { value?: unknown }; key?: string }> = [];
  for (const row of rows) {
    if (row.type !== "assistant") continue;
    for (const block of row.content ?? []) if (block.content?.type === "tool_use") out.push(block as never);
  }
  return out;
}

/** nTn @5417279 —— 按 tool_use id 找块（从后往前） */
function findToolUse(rows: readonly AgentRow[], id: string | undefined) {
  if (id === undefined) return undefined;
  for (let i = rows.length - 1; i >= 0; i--) {
    for (const block of rows[i].content ?? []) {
      if (block.content?.type === "tool_use" && block.content.id === id) return block;
    }
  }
  return undefined;
}

/** Kpe @3653404 —— 最后一段非空 assistant 文本 */
function lastAssistantText(rows: readonly AgentRow[]): string | undefined {
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.type !== "assistant") continue;
    for (let j = (row.content ?? []).length - 1; j >= 0; j--) {
      const inner = row.content?.[j]?.content as { type?: string; text?: string } | undefined;
      if (inner?.type === "text" && (inner.text ?? "").trim() !== "") return inner.text;
    }
  }
  return undefined;
}

/** ej @3653660 —— tool_result 文本拼接 */
function toolResultText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const content = (value as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return undefined;
  const texts = content
    .map((part) => (part as { text?: unknown })?.text)
    .filter((text): text is string => typeof text === "string");
  return texts.length === 0 ? undefined : texts.join("\n");
}

const XML_ENTITY_RE = /&(?:amp|lt|gt);/g;
const XML_ENTITY_MAP: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">" };
/** jk @187369 */
function unescapeXmlEntities(s: string): string {
  return s.replace(XML_ENTITY_RE, (m) => XML_ENTITY_MAP[m] ?? m);
}

function countLiteral(haystack: string, needle: string): number {
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count += 1;
    pos += needle.length;
  }
  return count;
}

function extractXmlTag(xml: string, tag: string): string | undefined {
  const open = `<${tag}>`;
  const close = `</${tag}>`;
  if (countLiteral(xml, open) !== 1 || countLiteral(xml, close) !== 1) return undefined;
  const start = xml.indexOf(open) + open.length;
  const end = xml.indexOf(close);
  const val = end < start ? undefined : xml.slice(start, end).trim();
  return val === undefined || val.includes("<") ? undefined : val;
}

/** WC @187532 */
function isTaskNotificationOrigin(origin: { kind?: string; subkind?: string } | undefined): boolean {
  if (origin === undefined) return true;
  return origin.kind === "task-notification" && origin.subkind === undefined;
}

const SUMMARY_TAG_RE = /<summary>([\s\S]*?)<\/summary>/;
/** SN @187543 —— 解析 task-notification XML 负载 */
function parseTaskNotification(text: string): { taskId?: string; result?: string } | null {
  const trimmed = text.trimStart();
  const openTag = "<task-notification";
  const closeTag = "</task-notification>";
  if (!trimmed.startsWith(openTag)) return null;
  const closeIdx = trimmed.indexOf(closeTag);
  if (closeIdx === -1) return null;
  if (trimmed.indexOf(closeTag, closeIdx + closeTag.length) !== -1) return null;
  const body = trimmed.slice(0, closeIdx);
  const summaryMatch = SUMMARY_TAG_RE.exec(body);
  if (summaryMatch?.[1]?.includes("<")) return null;
  if (countLiteral(body, "<summary>") > 1 || countLiteral(body, "</summary>") > 1) return null;
  const rawResult = extractXmlTag(body, "result");
  return {
    taskId: extractXmlTag(body, "task-id"),
    result: rawResult === undefined ? undefined : unescapeXmlEntities(rawResult).trim(),
  };
}

/** Gpe @189529 —— 抽取任务通知行 */
function extractTaskNotification(row: AgentRow): { taskId?: string; result?: string } | null {
  if (row.type !== "user" || row.parentToolUseId || !isTaskNotificationOrigin(row.origin)) return null;
  const first = row.content?.[0]?.content;
  return first?.type === "text" && typeof first.text === "string" ? parseTaskNotification(first.text) : null;
}

/** yqt @189481 —— 按 taskId 反查 user 通知行并按 resultAt 择新 */
function taskNotificationResult(agent: AgentLike, sessionRows: readonly AgentRow[]): string | undefined {
  for (let i = sessionRows.length - 1; i >= 0; i--) {
    const row = sessionRows[i];
    const parsed = extractTaskNotification(row);
    if (parsed?.taskId === agent.taskId) {
      const rowTime = row.createdAt ?? row.timestamp ?? 0;
      return agent.resultAt !== undefined && agent.resultAt > rowTime ? agent.result : parsed.result;
    }
  }
  return agent.result;
}

const ASYNC_AGENT_LAUNCHED_RE =
  /^Async agent launched successfully\. \(This tool result is internal metadata[^\n]*\)\nagentId: ([A-Za-z0-9_-]+) /;
const AGENT_USAGE_TRAILER_RE =
  /\n?agentId:[ \t]*([A-Za-z0-9_-]+)[^\n]*(?:\nworktree(?:Path|Branch):[^\n]*)*\n<usage>[^<]*<\/usage>\s*$/;
const HANDBACK_PREFIX = "The report follows:";
const EMPTY_SUBAGENT_RESULTS = new Set(["(Subagent completed but returned no output.)", "(no text output)"]);

/** Zpe @189566 —— 剥除内部元数据与 [Subagent hand-back] 包装 */
export function stripSubagentHandback(text: string | undefined): string | undefined {
  if (text === undefined || ASYNC_AGENT_LAUNCHED_RE.test(text)) return undefined;
  const trailer = AGENT_USAGE_TRAILER_RE.exec(text);
  let body = trailer ? text.slice(0, trailer.index) : text;
  const handbackIdx = body.search(/^\[Subagent hand-back\]/m);
  const reportIdx =
    handbackIdx !== -1 && /^(  [^\n]*\n|\n)*$/.test(body.slice(0, handbackIdx))
      ? body.indexOf(HANDBACK_PREFIX, handbackIdx)
      : -1;
  if (reportIdx !== -1) {
    body = body
      .slice(reportIdx + HANDBACK_PREFIX.length)
      .split("\n")
      .map((line) => (line.startsWith("  ") ? line.slice(2) : line))
      .join("\n");
  }
  body = body.trim();
  return body === "" || EMPTY_SUBAGENT_RESULTS.has(body) ? undefined : body;
}

/** TVe @189524 —— 子代理结果文本（文本被裁剪 → 无；否则 最后文本 → yqt → Zpe(tool_result) → summary） */
export function agentResultText(agent: AgentLike, sessionRows: readonly AgentRow[], fallback?: string, resultValue?: unknown): string | undefined {
  if (agent.textRemoved === true) return undefined;
  return fallback ?? taskNotificationResult(agent, sessionRows) ?? stripSubagentHandback(toolResultText(resultValue)) ?? agent.summary;
}

/** yVe @3648927 —— 父代理（按 parentToolUseId 反查） */
function parentAgent(agents: Map<string, AgentLike>, agent: AgentLike): AgentLike | undefined {
  if (agent.parentToolUseId === undefined || agent.parentToolUseId === null) return undefined;
  for (const other of agents.values()) if (other.toolUseId === agent.parentToolUseId) return other;
  return undefined;
}

/** LVe @3653062 —— 模型（子代理自己的 → 会话的） */
function agentModel(agent: AgentLike, rows: readonly AgentRow[], session: SessionLike): string | undefined {
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.type !== "assistant" || row.model === undefined) continue;
    return row.model;
  }
  return agent.model ?? (session.model as string | undefined);
}

/** gVe @3645624 —— 各状态计数 */
function statusCounts(agents: Map<string, AgentLike>, waiting: Set<string>): Record<string, number> {
  const counts: Record<string, number> = { working: 0, waiting: 0, finished: 0, failed: 0, stopped: 0 };
  for (const agent of agents.values()) {
    const status = agentStatus(agent, waiting);
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}

/** bVe @3645709 —— 扁平 Map → 树（working 先、startTime 升序；终态 endTime 降序） */
export function agentTree(agents: Map<string, AgentLike>): AgentTreeNode[] {
  const sortKey = (a: AgentLike): number => (a.status === "working" ? 0 : a.status === "failed" ? 1 : 2);
  const sorted = [...agents.values()].sort((a, b) => {
    const ka = sortKey(a);
    const kb = sortKey(b);
    if (ka !== kb) return ka - kb;
    if (ka === 0) return (a.startTime ?? 0) - (b.startTime ?? 0);
    if (a.endTime === undefined || b.endTime === undefined) {
      if (a.endTime !== b.endTime) return a.endTime === undefined ? 1 : -1;
      return (b.startTime ?? 0) - (a.startTime ?? 0);
    }
    return (b.endTime ?? 0) - (a.endTime ?? 0) || (b.startTime ?? 0) - (a.startTime ?? 0);
  });
  const nodes: AgentTreeNode[] = [];
  const byToolUseId = new Map<string, AgentTreeNode>();
  for (const agent of sorted) {
    const node: AgentTreeNode = { agent, children: [] };
    nodes.push(node);
    if (agent.toolUseId !== undefined) byToolUseId.set(agent.toolUseId, node);
  }
  const isDescendant = (node: AgentTreeNode, candidate: AgentTreeNode): boolean => {
    for (const child of node.children) if (child === candidate || isDescendant(child, candidate)) return true;
    return false;
  };
  const roots: AgentTreeNode[] = [];
  for (const node of nodes) {
    const parentId = node.agent.parentToolUseId;
    const parent = parentId === undefined || parentId === null ? undefined : byToolUseId.get(parentId);
    if (parent !== undefined && parent !== node && !isDescendant(node, parent)) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

/** f8 @189060 —— 权限等待中的 agentId 集合 */
function waitingAgentIds(requests: unknown): Set<string> {
  const waiting = new Set<string>();
  for (const request of (requests as Array<{ agentId?: string }>) ?? []) {
    if (request.agentId !== undefined) waiting.add(request.agentId);
  }
  return waiting;
}

/* ── 数字/文案格式化（q7 / Fb / rc） ── */
/** 原体 q7 @275106-275112:整秒向下取整、秒位不四舍五入。
 *  还原版用 toFixed(1)/Math.round 会出 "1.5s"、"500ms" 之外的偏差,且 3599999ms 算出
 *  "59m 60s"(Math.round(59999/1000)=60,非法进位),原版是 "59m 59s"。 */
function shortDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m ${total % 60}s`;
}

function shortCount(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}

function plural(count: number, word: string): string {
  return count === 1 ? `1 ${word}` : `${count} ${word}s`;
}

/** ZLn @5414577 —— 子代理耗时（<1s 不显示） */
function agentElapsed(agent: AgentLike, now: number): number | undefined {
  if (agent.status === "working") return now - (agent.startTime ?? now);
  const wall = agent.endTime !== undefined && agent.endTime > (agent.startTime ?? 0) ? agent.endTime - (agent.startTime ?? 0) : undefined;
  const reported = agent.usage?.durationMs !== undefined && agent.usage.durationMs > 0 ? agent.usage.durationMs : undefined;
  const elapsed = agent.status === "finished" ? (reported ?? wall) : (wall ?? reported);
  return elapsed === undefined || elapsed < 1000 ? undefined : elapsed;
}

/** JRt @5414411 —— 「耗时 · tokens」行 */
function agentStatusLine(agent: AgentLike, now: number): string {
  const elapsed = agentElapsed(agent, now);
  const tokens = agent.usage?.totalTokens;
  return [elapsed === undefined ? undefined : shortDuration(elapsed), tokens === undefined || tokens <= 0 ? undefined : `${shortCount(tokens)} tokens`]
    .filter((part) => part !== undefined)
    .join(" · ");
}

/* ── AW/zb @277767-277797 —— 每秒重渲染 tick（供 working 子代理行/运行中任务行的
   耗时列）。SmallComponents.tsx:1218-1260 已有等价件（useRepeatingCallback/
   useClockTick）但未导出，按同形态本地落地。 ── */

/** 以动态延迟重复执行回调（返回 null 停止）（原 AW @277767-277789） */
function useRepeatingCallback(callback: () => void, getDelay: (attempt: number) => number | null): void {
  const callbackRef = useRef(callback);
  const getDelayRef = useRef(getDelay);
  const attemptRef = useRef(0);
  // 浏览器域 setTimeout 返回 number,测试域(Node)返回 Timeout——原体裸引用对应双域句柄类型
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  useEffect(() => {
    getDelayRef.current = getDelay;
  }, [getDelay]);
  useEffect(() => {
    attemptRef.current = 0;
    function schedule() {
      callbackRef.current();
      const delay = getDelayRef.current(attemptRef.current);
      attemptRef.current++;
      // 原体 @277783 用裸 setTimeout(r.current = setTimeout(s, l));同首拍路径——
      // 测试域 jsdom 的 window.setTimeout 句柄 Node clearTimeout 清不掉,裸引用可清
      if (delay !== null) timeoutRef.current = setTimeout(schedule, delay);
    }
    const first = getDelayRef.current(0);
    attemptRef.current = 1;
    // 原体 @277786 用裸 setTimeout(r.current = setTimeout(s, a));测试域(jsdom)里
    // window.setTimeout 返回 jsdom 计时器句柄,Node 全局 clearTimeout 清不掉 →
    // 卸载后 tick 链永久续期挂住事件循环,裸引用与原体一致且同一 realm 可清理
    if (first !== null) timeoutRef.current = setTimeout(schedule, first);
    return () => {
      if (timeoutRef.current !== undefined) clearTimeout(timeoutRef.current);
    };
  }, []);
}

/** 每秒触发一次重渲染（原 zb @277792-277797） */
function useClockTick(): void {
  const [, setTick] = useState(0);
  useRepeatingCallback(
    () => setTick((prev) => prev + 1),
    () => 1000,
  );
}

/** eAt @278817-278819 —— 行 meta 耗时列：working 走秒级 tick 分支 */
function AgentElapsed({ agent }: { agent: AgentLike }): ReactNode {
  return agent.status === "working" ? <WorkingAgentElapsed agent={agent} /> : <>{agentStatusLine(agent, Date.now())}</>;
}

/** YLn @278820-278822 —— working 分支（原 `zb(), JRt(e, Date.now())` 逗号开头） */
function WorkingAgentElapsed({ agent }: { agent: AgentLike }): ReactNode {
  useClockTick();
  return <>{agentStatusLine(agent, Date.now())}</>;
}

/** nAt @279173-279176 —— 任务耗时列：运行中（startTime 定义且未结束）走秒级 tick */
function TaskElapsed({ task, endedAt }: { task: TaskLike; endedAt?: number }): ReactNode {
  return task.startTime !== undefined && endedAt === undefined ? (
    <RunningTaskElapsed task={task} />
  ) : (
    <>{taskStatusLine(task, endedAt ?? Date.now())}</>
  );
}

/** rTn @279178-279180 —— 运行中任务分支（原 `zb(), uLe(e, Date.now())`） */
function RunningTaskElapsed({ task }: { task: TaskLike }): ReactNode {
  useClockTick();
  return <>{taskStatusLine(task, Date.now())}</>;
}

/** cLe / ITt @5346779 —— 任务类型文案（原版 @275056-275069 全 12 条）
 *
 *  还原版只有 3 条且首字母大写(Bash/Agent/Workflow),原版是全小写(subagent/workflow/shell…)。
 *  差额让其余 9 种任务类型全退化成兜底 "task"。改回原版值的同时已同步补 i18n/zh.ts 词条
 *  (词典键是英文原文,只改这边不补词条会让中文层漏翻)。 */
const TASK_TYPE_LABELS: Record<string, string> = {
  local_agent: "subagent",
  local_workflow: "workflow",
  local_bash: "shell",
  monitor_mcp: "monitor",
  monitor_ws: "monitor",
  mcp_task: "MCP task",
  in_process_teammate: "teammate",
  dream: "dream",
  auto_mode_scan: "auto-mode scan",
  local_memory_import: "memory import",
  post_turn_memory: "memory save",
  remote_agent: "cloud session",
};

function taskTypeLabel(taskType: string | undefined): string {
  return (taskType !== undefined && TASK_TYPE_LABELS[taskType]) || "task";
}

/** iae @5346825 —— 任务标题 */
function taskTitle(task: TaskLike): string {
  return task.description || taskTypeLabel(task.taskType);
}

/** uLe @5346879 —— 「类型 · 运行时长」 */
function taskStatusLine(task: TaskLike, endedAt: number): string {
  const elapsed = task.startTime === undefined ? undefined : endedAt - task.startTime;
  return [taskTypeLabel(task.taskType), elapsed === undefined || elapsed < 1000 ? undefined : shortDuration(elapsed)]
    .filter((part) => part !== undefined)
    .join(" · ");
}

/** ly @5184666 —— 折叠箭头（20×20 描边 chevron） */
function SectionChevron(): ReactNode {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M7.12771 5.16489C7.28926 4.98544 7.55225 4.95072 7.75273 5.0682L7.83477 5.12778L12.835 9.62788C12.9402 9.72264 12.9999 9.85833 13 9.99995C13 10.1063 12.9667 10.2093 12.9053 10.2939L12.835 10.372L7.83477 14.8721C7.62952 15.0567 7.31242 15.0402 7.12771 14.835C6.94336 14.6298 6.95983 14.3126 7.16482 14.128L11.7519 9.99995L7.16482 5.87193L7.09744 5.79674C6.95939 5.60969 6.96617 5.34444 7.12771 5.16489Z"
        fill="currentColor"
      />
    </svg>
  );
}

/* ── 会话形状 ── */
export interface SessionLike {
  messages: { value: AgentRow[] };
  permissionRequests: { value: unknown };
  backgroundTasks: { value: Map<string, TaskLike> };
  backgroundTaskOutcomes: { value: Map<string, string> };
  subagentTasks: { value: Map<string, AgentLike> };
  summary?: { value?: string };
  visiblyBusy?: { value?: boolean };
  busy?: { value?: boolean };
  usageData?: { value?: { totalTokens?: number } };
  model?: string;
  stopSubagent?: (taskId: string) => Promise<unknown>;
  getTaskOutput?: (taskId: string) => Promise<{ output: string; totalBytes?: number; truncated?: boolean }>;
  engineSurface?: unknown;
  [k: string]: unknown;
}

export interface AgentMapDialogProps {
  session: SessionLike;
  context: unknown;
  agents: Map<string, AgentLike>;
  tasks: TaskLike[];
  renderTranscriptRow: (message: unknown, rowKey: unknown, extras: unknown) => ReactNode;
  onClose: () => void;
}

/* ================================================================== */
/* sTn @5420760 —— 背景任务行                                           */
/* ================================================================== */

function TaskRow({ task, onClick }: { task: TaskLike; onClick: () => void }): ReactNode {
  return (
    <button type="button" className={`${Ee.serverItem} ${ki.row}`} onClick={onClick} title={taskTitle(task)} data-task-type={task.taskType}>
      <span className={ki.rowTitle}>
        <StatusDot state="running" />
        <span>{taskTitle(task)}</span>
      </span>
      {/* 原体 sTn @279181-279196：rowMeta = m(nAt, { task })，运行中走秒级 tick */}
      <span className={ki.rowMeta}>
        <TaskElapsed task={task} />
      </span>
    </button>
  );
}

/* ================================================================== */
/* XLn @5415006 —— 子代理行                                             */
/* ================================================================== */

function AgentRowView({ agent, waiting, onClick }: { agent: AgentLike; waiting: Set<string>; onClick: () => void }): ReactNode {
  const status = agentStatus(agent, waiting);
  return (
    <button
      type="button"
      className={`${Ee.serverItem} ${ki.row}`}
      onClick={onClick}
      title={agent.description}
      data-agent-status={status}
    >
      <span className={ki.rowTitle}>
        <StatusDot state={g8(status)} />
        <span>{agent.description}</span>
      </span>
      {/* 原体 XLn @278837：rowMeta = m(eAt, { agent })，working 分支走秒级 tick */}
      <span className={ki.rowMeta}>
        <AgentElapsed agent={agent} />
      </span>
    </button>
  );
}

/* ================================================================== */
/* QLn @5415360 —— 主代理行                                             */
/* ================================================================== */

/** FLe —— 主代理模型展示名（原体 @189866 区域：claudeConfig.models × modelSelection
 *  → Xg 解析条目 → aj 展示名；aj 第二参缺省 = 服务模型分支不触发，与原 FLe 调用形态一致） */
function mainAgentModelLabel(session: SessionLike): string | undefined {
  const claudeConfig = (session as { claudeConfig?: { value?: { models?: ModelEntry[] } } }).claudeConfig;
  const modelSelection = (session as { modelSelection?: { value?: string } }).modelSelection;
  const models = claudeConfig?.value?.models;
  const entry = models ? Xg(models, modelSelection?.value) : undefined;
  return entry ? aj(entry, undefined) : undefined;
}

function MainAgentRow({ session, onClick }: { session: SessionLike; onClick: () => void }): ReactNode {
  useSignals();
  const title = session.summary?.value || "This session";
  const busy = session.visiblyBusy?.value === true;
  const tokens = session.usageData?.value?.totalTokens ?? 0;
  return (
    <button type="button" className={`${Ee.serverItem} ${ki.row} ${ki.rowMain}`} onClick={onClick} title={title}>
      <span className={ki.rowTitle}>
        <StatusDot state={busy ? "running" : "idle"} />
        <span>{title}</span>
      </span>
      {/* 原体 QLn @278855-278857：rowMeta = [FLe(e), tAt(e)].filter(≠void 0).join(" · ") */}
      <span className={ki.rowMeta}>
        {[mainAgentModelLabel(session), `${shortCount(tokens)} tokens in context`].filter((part) => part !== undefined).join(" · ")}
      </span>
    </button>
  );
}

/* ================================================================== */
/* QRt @5414084 —— 节点递归                                             */
/* ================================================================== */

function AgentTree({ node, waiting, onSelect }: { node: AgentTreeNode; waiting: Set<string>; onSelect: (key: string) => void }): ReactNode {
  return (
    <div className={ki.child}>
      <div className={ki.node}>
        <AgentRowView agent={node.agent} waiting={waiting} onClick={() => onSelect(agentKey(node.agent))} />
        {node.children.length > 0 && (
          <div className={ki.children}>
            {node.children.map((child) => (
              <AgentTree key={child.agent.taskId} node={child} waiting={waiting} onSelect={onSelect} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/* kae @5416647 —— 子视图壳（Dialog + 返回即关闭）                       */
/* ================================================================== */

function Card({ title, onBack, children, width = 420, focusKey, scrollInside }: { title: ReactNode; onBack: () => void; children: ReactNode; width?: number; focusKey?: string; scrollInside?: boolean }): ReactNode {
  const shellRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const dialog = shellRef.current?.querySelector('[role="dialog"]') as HTMLElement | null;
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
  }, [focusKey]);
  const [restoreTo] = useState(() => document.activeElement);
  useEffect(
    () => () => {
      if (restoreTo instanceof HTMLElement && restoreTo.isConnected) restoreTo.focus();
    },
    [restoreTo],
  );
  return (
    <div ref={shellRef} onKeyDown={(event) => event.stopPropagation()}>
      <Dialog title={title as never} onClose={onBack} onBack={onBack} showCloseButton={false} width={width} maxWidth={width} scrollInside={scrollInside}>
        {children}
      </Dialog>
    </div>
  );
}

/* ================================================================== */
/* GRt @5422000 —— 活动行（waiting / working）                          */
/* ================================================================== */

function ActivityLine({ status, inFlightCall, activityText, waitingToolName }: { status: string; inFlightCall?: { content?: { name?: string; input?: unknown } } | undefined; activityText?: string; waitingToolName?: string }): ReactNode {
  if (status === "waiting") {
    const tool = waitingToolName !== undefined && waitingToolName !== "" ? ` to run ${waitingToolName}` : "";
    return (
      <div className={ki.activity}>
        {"Waiting for your permission"}
        {tool}
        {". Answer it in the session's permission card."}
      </div>
    );
  }
  if (status !== "working") return null;
  if (inFlightCall === undefined) return activityText === undefined ? null : <div className={ki.activity}>{activityText}</div>;
  const name = inFlightCall.content?.name;
  return (
    <div className={`${ki.activity} ${ki.toolCall}`}>
      <span className={ki.activityLabel}>Now</span>
      {name === "Task" ? "Agent" : name}
    </div>
  );
}

/* ================================================================== */
/* ZRt @5422968 —— 工具调用行                                           */
/* ================================================================== */

function ToolCallLine({ block, waiting, running }: { block: { content?: { name?: string } }; waiting: boolean; running: boolean }): ReactNode {
  const inFlight = running && (block as { toolResult?: { value?: unknown } }).toolResult?.value === undefined;
  return (
    <li className={ki.toolCall}>
      {waiting ? <StatusDot state="waiting" /> : inFlight ? <StatusDot state="running" /> : <span className={ki.toolCallSpacer} />}
      {(block.content?.name ?? "") === "Task" ? "Agent" : block.content?.name}
    </li>
  );
}

/* ================================================================== */
/* NRt @277846-277931 —— 背景任务实时输出                                */
/* ================================================================== */

/** TLn @277827 —— 轮询间隔 */
const TASK_OUTPUT_POLL_MS = 1000;

/** Lt @178734-178742 —— bidi 控制字符转义为 \uXXXX（字符串路径；原实现经 Ay
 *  @178750 递归任意 JSON，此处只传 string，与 McpDialog.tsx 同款收窄） */
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g; // 原体 @178733

function Lt(text: string): string {
  return text.replace(KWt, (ch) => `\\u${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`);
}

/** jy @191739 —— 剥除 ANSI 转义序列（BKt @191735-191738） */
const BKt =
  /(?:\u001B\[|\u009B)[0-9:;<=>?]*[ -/]*[@-~]|\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)|\u001B[()*+][0-~]|\u001B[@-Z\\^_0-9=>c]/g;

function jy(text: string): string {
  return text.replace(BKt, "");
}

/** RLn @277828-277843 —— 输出文本预处理：截断时切掉首行 + 剥 ^U+FFFD、ANSI 剥除、
 *  bidi 转义、逐行剥尾 \r 并取最后一个 \r 之后的存活段 */
function processTaskOutput(text: string, truncated: boolean | undefined): string {
  const newlineAt = text.indexOf("\n");
  const sliced = truncated && newlineAt !== -1 && newlineAt < text.length - 1 ? text.slice(newlineAt + 1) : text;
  return Lt(jy(truncated && sliced === text ? sliced.replace(/^\uFFFD+/, "") : sliced))
    .split("\n")
    .map((line) => {
      const withoutTrailingCr = line.endsWith("\r") ? line.slice(0, -1) : line;
      return withoutTrailingCr.slice(withoutTrailingCr.lastIndexOf("\r") + 1);
    })
    .join("\n");
}

/** Zhe @186141-186148 —— 字节数 humanize（bytes/KB/MB/GB，.0 尾剥除） */
function formatByteSize(bytes: number): string {
  const kb = bytes / 1024;
  if (kb < 1) return `${bytes} bytes`;
  if (kb < 1024) return `${kb.toFixed(1).replace(/\.0$/, "")}KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1).replace(/\.0$/, "")}MB`;
  return `${(mb / 1024).toFixed(1).replace(/\.0$/, "")}GB`;
}

function TaskOutput({ session, taskId, running }: { session: SessionLike; taskId: string; running: boolean }): ReactNode {
  const [expanded, setExpanded] = useState(true); // 原 i = B(!0)
  const [output, setOutput] = useState<{ text: string; totalBytes?: number; truncated?: boolean } | undefined>(undefined); // 原 r
  const [failed, setFailed] = useState(false); // 原 a
  const [visible, setVisible] = useState(() => document.visibilityState !== "hidden"); // 原 c
  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  useEffect(() => {
    // 原 @277855-277881：if (a || !i || !c) return; 轮询 TLn
    if (failed || !expanded || !visible) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const getOutput = session.getTaskOutput;
      if (getOutput === undefined) {
        setFailed(true);
        return;
      }
      getOutput.call(session, taskId).then(
        ({ output: text, totalBytes, truncated }) => {
          if (cancelled) return;
          // 原 @277867：s({ text: RLn(y, _), totalBytes: b, truncated: _ })
          setOutput({ text: processTaskOutput(text, truncated), totalBytes, truncated });
          if (running) timer = setTimeout(tick, TASK_OUTPUT_POLL_MS);
        },
        () => {
          if (!cancelled) setFailed(true);
        },
      );
    };
    tick();
    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [session, taskId, running, failed, expanded, visible]);
  const boxRef = useRef<HTMLPreElement | null>(null); // 原 u
  const stickRef = useRef(true); // 原 h = G(!0)
  useLayoutEffect(() => {
    // 原 @277885-277887：if (p !== null && h.current) p.scrollTop = p.scrollHeight
    const box = boxRef.current;
    if (box !== null && stickRef.current) box.scrollTop = box.scrollHeight;
  }, [output?.text, expanded]); // 原 [r?.text, i]
  return (
    <div className={ki.section}>
      {/* 原 @277888-277900：分节头是 button（chevron + aria-expanded）；展开时清失败态重轮询 */}
      <button
        type="button"
        className={ki.sectionHeader}
        aria-expanded={expanded}
        onClick={() => {
          stickRef.current = true;
          if (!expanded) setFailed(false);
          setExpanded((prev) => !prev);
        }}
      >
        <SectionChevron />
        {"Output"}
      </button>
      {expanded &&
        (output === undefined ? (
          failed && <div className={ki.meta}>{"Output is not available."}</div>
        ) : output.text === "" ? (
          <div className={ki.meta}>{running ? "No output yet." : "No output."}</div>
        ) : (
          <>
            <pre
              ref={boxRef}
              className={`${ki.prompt} ${ki.output}`}
              tabIndex={0}
              onScroll={(event) => {
                // 原 @277921-277923：粘底阈值 <4px
                const box = event.currentTarget;
                stickRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 4;
              }}
            >
              {output.text}
            </pre>
            {output.truncated && (
              <div className={ki.meta}>
                {/* 原 @277918-277925：["Showing the end of ", Zhe(r.totalBytes), " of output."] */}
                {"Showing the end of "}
                {formatByteSize(output.totalBytes as number)}
                {" of output."}
              </div>
            )}
          </>
        ))}
    </div>
  );
}

/* ================================================================== */
/* aTn @5420900 —— 任务卡                                               */
/* ================================================================== */

function TaskCard({ session, taskId, live, showOutput, onBack }: { session: SessionLike; taskId: string; live: TaskLike | undefined; showOutput: boolean; onBack: () => void }): ReactNode {
  useSignals();
  const lastLive = useRef(live);
  useEffect(() => {
    if (live !== undefined) lastLive.current = live;
  }, [live]);
  const task = live ?? lastLive.current;
  const [stopping, setStopping] = useState(false);
  const [stopFailed, setStopFailed] = useState(false);
  const [stopped, setStopped] = useState(false);
  const isRunning = live !== undefined && !stopped;
  const [endedAt, setEndedAt] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (isRunning || stopping) setEndedAt(undefined);
    else setEndedAt((current) => current ?? Date.now());
  }, [isRunning, stopping]);
  const outcome = session.backgroundTaskOutcomes?.value?.get(taskId);
  if (task === undefined) return null;
  const status = isRunning ? "working" : (outcome ?? (stopped ? "stopped" : undefined));
  const statusText = stopping ? "Stopping…" : isRunning ? "Running" : status === undefined ? "Ended" : (m8[status] ?? status);
  return (
    <Card
      title={
        <span className={ki.cardTitle}>
          <StatusDot state={stopping ? "running" : status === undefined ? "idle" : g8(status)} />
          <span>{taskTitle(task)}</span>
        </span>
      }
      onBack={onBack}
    >
      {/* 原体 aTn @279221-279224：meta = [_, " · ", m(nAt, { task: s, endedAt: f })] */}
      <div className={ki.meta}>
        {statusText}
        {" · "}
        <TaskElapsed task={task} endedAt={endedAt} />
      </div>
      {showOutput && task.taskType === "local_bash" && <TaskOutput session={session} taskId={task.taskId} running={live !== undefined} />}
      {(isRunning || stopping) && (
        <div className={ki.actions}>
          <button
            type="button"
            className={`${Ee.actionButton} ${ki.dangerButton}`}
            disabled={stopping}
            onClick={() => {
              setStopping(true);
              setStopFailed(false);
              const stop = session.stopSubagent;
              const done = stop === undefined ? Promise.reject(new Error("no stop API")) : stop.call(session, task.taskId);
              done.then(
                () => {
                  setStopping(false);
                  setStopped(true);
                },
                () => {
                  setStopping(false);
                  setStopFailed(true);
                },
              );
            }}
          >
            {stopping ? "Stopping…" : "Stop"}
          </button>
        </div>
      )}
      {stopFailed && <div className={ki.failure}>{"The task could not be stopped. It may have finished already."}</div>}
    </Card>
  );
}

/* ================================================================== */
/* eTn @5416044 —— 主代理卡                                             */
/* ================================================================== */

function MainAgentCard({ session, agents, waiting, onBack }: { session: SessionLike; agents: Map<string, AgentLike>; waiting: Set<string>; onBack: () => void }): ReactNode {
  useSignals();
  const busy = session.visiblyBusy?.value === true;
  const counts = statusCounts(agents, waiting);
  const lines = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => `${count} ${(m8[status] ?? status).toLowerCase()}`);
  return (
    <Card
      title={
        <span className={ki.cardTitle}>
          <StatusDot state={busy ? "running" : "idle"} />
          <span>{session.summary?.value || "This session"}</span>
        </span>
      }
      onBack={onBack}
    >
      {/* 原体 eTn @278893-278896：meta = [Working/Idle, FLe(e), tAt(e)].filter(≠void 0).join(" · ") */}
      <div className={ki.meta}>
        {[busy ? "Working" : "Idle", mainAgentModelLabel(session), `${shortCount(session.usageData?.value?.totalTokens ?? 0)} tokens in context`]
          .filter((part) => part !== undefined)
          .join(" · ")}
      </div>
      <div className={ki.counts}>
        {agents.size} {plural(agents.size, "agent")}
      </div>
      {lines.map((line) => (
        <div className={ki.meta} key={line}>
          {line}
        </div>
      ))}
    </Card>
  );
}

/* ================================================================== */
/* iTn @5417439 —— 子代理卡（card / transcript）                        */
/* ================================================================== */

function AgentCard({ session, agents, agent, waiting, renderTranscriptRow, onBack }: { session: SessionLike; agents: Map<string, AgentLike>; agent: AgentLike; waiting: Set<string>; renderTranscriptRow: AgentMapDialogProps["renderTranscriptRow"]; onBack: () => void }): ReactNode {
  useSignals();
  const [view, setView] = useState<"card" | "transcript">("card");
  // 原体 @278971 是 B(i.status === "working"):仅进行中的子代理默认展开 Prompt 分节
  const [promptOpen, setPromptOpen] = useState(agent.status === "working");
  const [callsOpen, setCallsOpen] = useState(true);
  const [stopping, setStopping] = useState(false);
  const [stopFailed, setStopFailed] = useState(false);
  const status = agentStatus(agent, waiting);
  const messages = session.messages?.value ?? [];
  const ids = callToolUseIds(agent);
  const rows = useMemo(() => rowsOfAgent(messages, ids), [messages, ids.join(" ")]);
  const calls = useMemo(() => toolUseBlocks(rows), [rows]);
  const spawnedBy = useMemo(() => parentAgent(agents, agent), [agents, agent]);
  const resultBlock = useMemo(() => findToolUse(messages, agent.toolUseId), [messages, agent.toolUseId]);
  const result = useMemo(
    () => (status === "finished" ? agentResultText(agent, messages, lastAssistantText(rows), resultBlock?.toolResult?.value) : undefined),
    [status, rows, messages, agent, resultBlock],
  );
  const running = status === "working" || status === "waiting";
  const inFlight = running ? [...calls].reverse().find((call) => call.toolResult?.value === undefined) : undefined;
  const recentTool = session.subagentTasks?.value?.get(agent.taskId)?.recentTools?.at(-1);
  const permission = ((session.permissionRequests?.value ?? []) as Array<{ agentId?: string; toolName?: string; toolUseId?: string }>).find(
    (request) => request.agentId === agent.taskId,
  );
  const failure =
    status === "failed"
      ? (agent.error ?? agent.summary)
      : status === "stopped" && agent.summary !== undefined && agent.summary !== agent.description
        ? agent.summary
        : undefined;
  const header = (
    <span className={ki.cardTitle}>
      <StatusDot state={g8(status)} />
      <span>{agent.description}</span>
    </span>
  );
  const meta = (
    <>
      <div className={ki.meta}>
        {[m8[status], agent.subagentType, agentModel(agent, rows, session), agent.isBackgrounded === undefined ? undefined : agent.isBackgrounded ? "background" : "foreground"]
          .filter((part) => part !== undefined)
          .join(" · ")}
      </div>
      <div className={ki.meta}>
        {"Spawned by "}
        {spawnedBy ? spawnedBy.description : KIe}
      </div>
      <div className={ki.meta}>{agentStatusLine(agent, Date.now())}</div>
    </>
  );
  if (view === "transcript") {
    return (
      <Card title={<span className={ki.transcriptHeader}>{header}{meta}</span>} onBack={() => setView("card")} width={1000} focusKey="transcript" scrollInside>
        <SubagentTranscript key={agent.taskId} session={session as never} agent={agent as never} running={running} renderRow={renderTranscriptRow} />
      </Card>
    );
  }
  return (
    <Card title={header} onBack={onBack} focusKey="card">
      {meta}
      <ActivityLine status={status} inFlightCall={inFlight as never} activityText={recentTool} waitingToolName={permission?.toolName} />
      {failure !== undefined && <div className={ki.failure}>{failure}</div>}
      {result !== undefined && <div className={ki.result}>{result}</div>}
      {agent.prompt !== undefined && (
        <div className={ki.section}>
          <button type="button" className={ki.sectionHeader} aria-expanded={promptOpen} onClick={() => setPromptOpen((open) => !open)}>
            <SectionChevron />
            {"Prompt"}
          </button>
          {promptOpen && <pre className={ki.prompt}>{String(agent.prompt)}</pre>}
        </div>
      )}
      <div className={ki.section}>
        <button type="button" className={ki.sectionHeader} aria-expanded={callsOpen} onClick={() => setCallsOpen((open) => !open)}>
          <SectionChevron />
          {"Tool calls ("}
          {calls.length}
          {")"}
        </button>
        {callsOpen && calls.length > 0 && (
          <ul className={ki.toolCalls}>
            {calls.map((call) => (
              <ToolCallLine
                key={call.key ?? call.content?.id}
                block={call as never}
                waiting={permission?.toolUseId !== undefined && permission.toolUseId === call.content?.id}
                running={running}
              />
            ))}
          </ul>
        )}
      </div>
      <div className={ki.actions}>
        <button type="button" className={Ee.actionButton} onClick={() => setView("transcript")}>
          {"Open transcript"}
        </button>
        {running && (
          <button
            type="button"
            className={`${Ee.actionButton} ${ki.dangerButton}`}
            disabled={stopping}
            onClick={() => {
              setStopping(true);
              setStopFailed(false);
              const stop = session.stopSubagent;
              const done = stop === undefined ? Promise.reject(new Error("no stop API")) : stop.call(session, agent.taskId);
              done.then(
                () => setStopping(false),
                () => {
                  setStopping(false);
                  setStopFailed(true);
                },
              );
            }}
          >
            {stopping ? "Stopping…" : "Stop agent"}
          </button>
        )}
      </div>
      {stopFailed && <div className={ki.failure}>{"The agent could not be stopped. It may have finished already."}</div>}
    </Card>
  );
}

/* ================================================================== */
/* oTn @5420640 —— 背景任务列表                                         */
/* ================================================================== */

function TaskList({ tasks, onSelect }: { tasks: Map<string, TaskLike>; onSelect: (taskId: string) => void }): ReactNode {
  return (
    <div className={ki.tasks}>
      <div className={ki.tasksHeader}>
        {tasks.size}
        {" background "}
        {plural(tasks.size, "task")}
        {" · click a task for details"}
      </div>
      {[...tasks.values()].map((task) => (
        <TaskRow key={task.taskId} task={task} onClick={() => onSelect(task.taskId)} />
      ))}
    </div>
  );
}

/* ================================================================== */
/* KRt @5413021 —— Agent map                                           */
/* ================================================================== */

export function AgentMapDialog({ session, context, agents, tasks, renderTranscriptRow, onClose }: AgentMapDialogProps): ReactNode {
  useSignals();
  const host = (context as { host?: string } | undefined)?.host;
  const [selection, setSelection] = useState<Selection>(null);
  const waiting = waitingAgentIds(session.permissionRequests?.value);
  const tree = useMemo(() => agentTree(agents), [agents]);
  const taskMap = useMemo(() => {
    const map = new Map<string, TaskLike>();
    for (const task of tasks) if (task?.taskId !== undefined) map.set(task.taskId, task);
    return map;
  }, [tasks]);
  const selectedAgent =
    selection?.kind === "agent" ? [...agents.values()].find((candidate) => agentKey(candidate) === selection.key) : undefined;
  return (
    <Dialog title="Agent map" onClose={onClose} maxWidth={1200} scrollInside>
      <div className={ki.subtitle}>
        {agents.size} {plural(agents.size, "agent")} · click an agent for details
      </div>
      <div className={ki.tree}>
        <div className={ki.node}>
          <MainAgentRow session={session} onClick={() => setSelection({ kind: "main" })} />
          {tree.length > 0 && (
            <div className={ki.children}>
              {tree.map((node) => (
                <AgentTree key={node.agent.taskId} node={node} waiting={waiting} onSelect={(key) => setSelection({ kind: "agent", key })} />
              ))}
            </div>
          )}
        </div>
      </div>
      {taskMap.size > 0 && <TaskList tasks={taskMap} onSelect={(taskId) => setSelection({ kind: "task", taskId })} />}
      {selection?.kind === "main" && <MainAgentCard session={session} agents={agents} waiting={waiting} onBack={() => setSelection(null)} />}
      {selectedAgent !== undefined && (
        <AgentCard
          session={session}
          agents={agents}
          agent={selectedAgent}
          waiting={waiting}
          renderTranscriptRow={renderTranscriptRow}
          onBack={() => setSelection(null)}
        />
      )}
      {selection?.kind === "task" && (
        // 原体 @278762-278772 第三参是 key。TaskList 常驻渲染,可在 A 的任务卡开着时直接点 B
        // → selection 从 A 直跳 B、组件不卸载,TaskCard 的 lastLive/stopping/stopped/endedAt
        // 全部串到 B 上(B 显示成 "Stopped"、耗时是 A 的)。
        <TaskCard
          key={selection.taskId}
          session={session}
          taskId={selection.taskId}
          live={taskMap.get(selection.taskId)}
          showOutput={host === "vscode"}
          onBack={() => setSelection(null)}
        />
      )}
    </Dialog>
  );
}
