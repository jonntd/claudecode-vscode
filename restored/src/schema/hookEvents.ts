/**
 * hookEvents + toolAliases —— SDK Hook 事件名全集与工具改名映射
 * （原始符号: bundle.pretty.js 90809-90843 的 `wE`（33 项逐条）与 91770-91779 的 `iNn`（8 条逐条））。
 *
 * 这两个表是 spawn 链路（mn.spawnClaude 的 hooks 装配）与 MCP 工具协商的契约面，
 * 全部字符串逐字一致。
 */

/** `wE`：Hook 事件名全集（33 项，@90809-90843 逐条照录） */
export const HOOK_EVENTS = [
  "PreToolUse",
  "PostToolUse",
  "PostToolUseFailure",
  "PostToolBatch",
  "Notification",
  "UserPromptSubmit",
  "UserPromptExpansion",
  "SessionStart",
  "SessionEnd",
  "Stop",
  "StopFailure",
  "SubagentStart",
  "SubagentStop",
  "PreCompact",
  "PostCompact",
  "PreModelSwitch",
  "PostModelSwitch",
  "PermissionRequest",
  "PermissionDenied",
  "Setup",
  "TeammateIdle",
  "TaskCreated",
  "TaskCompleted",
  "Elicitation",
  "ElicitationResult",
  "ConfigChange",
  "WorktreeCreate",
  "WorktreeRemove",
  "InstructionsLoaded",
  "CwdChanged",
  "FileChanged",
  "DirectoryAdded",
  "MessageDisplay",
] as const;

export type HookEvent = (typeof HOOK_EVENTS)[number];

/** `iNn`：工具改名映射（8 条，@91770-91779 逐条照录）——
 *  旧名 → 新名（Task→Agent、KillShell/KillBash→TaskStop、Brief→SendUserMessage、
 *  ListMcpResources→ListMcpResourcesTool 等） */
export const TOOL_NAME_ALIASES: Record<string, string> = {
  Task: "Agent",
  KillShell: "TaskStop",
  KillBash: "TaskStop",
  ListPeers: "ListAgents",
  Brief: "SendUserMessage",
  ListMcpResources: "ListMcpResourcesTool",
  ReadMcpResource: "ReadMcpResourceTool",
  ReadMcpResourceDir: "ReadMcpResourceDirTool",
};
