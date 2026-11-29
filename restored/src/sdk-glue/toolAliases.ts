/**
 * 工具改名映射（旧名 → 新名）。
 *
 * 来源：vendor/bundle.pretty.js 91770-91779
 *   - [91770-91779]  iNn（8 条工具别名映射，顺序逐字照录）
 *
 * 原始压缩符号 → 新命名对照表：
 *   iNn → TOOL_ALIASES（只读映射）
 *   ——  → LegacyToolName / ToolAliasTarget（键/值字面量联合，由映射推导）
 *
 * 映射计数：8 条（Task→Agent、KillShell/KillBash→TaskStop、ListPeers→ListAgents、
 * Brief→SendUserMessage、ListMcpResources/ReadMcpResource/ReadMcpResourceDir→*Tool）。
 * 注：紧随其后的 class CT extends Error {}（@91780）不在本区间，未纳入本文件。
 */

export const TOOL_ALIASES = {
  Task: "Agent",
  KillShell: "TaskStop",
  KillBash: "TaskStop",
  ListPeers: "ListAgents",
  Brief: "SendUserMessage",
  ListMcpResources: "ListMcpResourcesTool",
  ReadMcpResource: "ReadMcpResourceTool",
  ReadMcpResourceDir: "ReadMcpResourceDirTool",
} as const;

/** 存在别名的旧工具名（键面）。 */
export type LegacyToolName = keyof typeof TOOL_ALIASES;

/** 别名目标工具名（值面，去重后的联合）。 */
export type ToolAliasTarget = (typeof TOOL_ALIASES)[LegacyToolName];

/** iNn 的运行时读取形态（unknown key → 查表）。 */
export function resolveToolAlias(toolName: string): string | undefined {
  return (TOOL_ALIASES as Readonly<Record<string, string>>)[toolName];
}
