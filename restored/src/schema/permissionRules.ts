/**
 * permissionRules —— 权限规则 `Tool(content)` 解析/格式化/别名
 * （原始符号: bundle.pretty.js 96441-96660 的 `lze/Rzn/wl/Wq/_zn/EV/Azn/Tzn/kzn/Ozn/Pzn/Izn/cze`
 *   + `gzn` 正则 + `aze/Tto/kto` 内置 MCP 工具名 + 文本清洗 `vzn/wzn/Ezn`）。
 *
 * 权限规则格式：`ToolName` 或 `ToolName(content_specifier)`
 *   例：`Bash(git *)` / `Read(~/.claude/**)` / `mcp__server__tool`
 *
 * 命名对照：
 *   lze→parsePermissionRule  Rzn→splitPermissionRule  wl→formatPermissionRule
 *   Wq→aliasToolName  Ozn→findUnescapedChar  Pzn→findLastUnescapedChar
 *   Azn→escapeRuleContent  Tzn→unescapeRuleContent  kzn→stripRuleEscapes
 *   _zn→hasEnvVarRef  gzn→ENV_VAR_REF_PATTERN
 *   EV→hasWildcard  Izn→sanitizeServerName
 *   cze→createMcpPermissionState
 *   aze→MCP_WORKSPACE_SERVER  Tto→MCP_WORKSPACE_BASH  kto→MCP_WORKSPACE_WEB_FETCH
 *   vzn→stripAnsiSequences(多次)  wzn→cleanTruncate  Szn→ANSI_OR_OSC_PATTERN
 *   KNe→TOOL_NAME_ALIASES(从 hookEvents.ts import)
 */

import { TOOL_NAME_ALIASES } from "./hookEvents";

// ---------------------------------------------------------------------------
// env 变量引用检测（原始 gzn/_zn）
// ---------------------------------------------------------------------------

/** `gzn`：`${VAR}` 或 `${VAR:-default}` 正则 */
const ENV_VAR_REF_PATTERN = String.raw`\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}`;

/** `_zn`：文本是否含 env 变量引用 */
export function hasEnvVarRef(text: string): boolean {
  return new RegExp(ENV_VAR_REF_PATTERN).test(text);
}

// ---------------------------------------------------------------------------
// ANSI 清洗（原始 Szn/vzn/Ezn/wzn）
// ---------------------------------------------------------------------------

/** `Szn`：ANSI CSI + OSC 序列 */
const ANSI_OR_OSC_PATTERN = /\x1b\[[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e]|\x1b[\]PX^_][^\x1b\x07]*(?:\x07|\x1b\\)/g;
const ANSI_STRIP_PASSES = 4; // Ezn

/** `vzn`：多次剥离 ANSI 序列（嵌套场景需要 ≤4 轮） */
export function stripAnsiSequences(text: string): string {
  let result = text;
  for (let pass = 0; pass < ANSI_STRIP_PASSES; pass++) {
    const stripped = result.replace(ANSI_OR_OSC_PATTERN, "");
    if (stripped === result) break;
    result = stripped;
  }
  return result;
}

// ---------------------------------------------------------------------------
// 权限规则解析（原始 lze/Rzn/wl/Ozn/Pzn/Azn/Tzn/kzn/Wq）
// ---------------------------------------------------------------------------

export type ParsedRule =
  | { kind: "bare" }
  | { kind: "malformed" }
  | { kind: "call"; toolName: string; rawContent: string };

export interface SplitRule {
  toolName: string;
  ruleContent?: string;
}

/** `Ozn`：找第一个未转义的目标字符 */
function findUnescapedChar(text: string, target: string): number {
  for (let index = 0; index < text.length; index++) {
    if (text[index] === target) {
      let backslashes = 0;
      let lookback = index - 1;
      while (lookback >= 0 && text[lookback] === "\\") {
        backslashes++;
        lookback--;
      }
      if (backslashes % 2 === 0) return index;
    }
  }
  return -1;
}

/** `Pzn`：找最后一个未转义的目标字符 */
function findLastUnescapedChar(text: string, target: string): number {
  for (let index = text.length - 1; index >= 0; index--) {
    if (text[index] === target) {
      let backslashes = 0;
      let lookback = index - 1;
      while (lookback >= 0 && text[lookback] === "\\") {
        backslashes++;
        lookback--;
      }
      if (backslashes % 2 === 0) return index;
    }
  }
  return -1;
}

/** `lze`：解析规则文本为 bare/call/malformed */
export function parsePermissionRule(text: string): ParsedRule {
  if (typeof text === "string" && !text.includes("(") && !text.includes(")")) return { kind: "bare" };
  const openPos = findUnescapedChar(text, "(");
  const closePos = findLastUnescapedChar(text, ")");
  if (openPos === -1 && closePos === -1) return { kind: "bare" };
  const toolName = text.substring(0, openPos);
  if (openPos === -1 || closePos <= openPos || closePos !== text.length - 1 || /[()]/.test(toolName)) {
    return { kind: "malformed" };
  }
  return { kind: "call", toolName, rawContent: text.substring(openPos + 1, closePos) };
}

/** `kzn`：去掉 `\\(` → `(`、`\\)` → `)` */
function stripRuleEscapes(content: string): string {
  return content.replaceAll("\\(", "(").replaceAll("\\)", ")");
}

/** `Tzn`：去转义后还原双反斜杠 */
function unescapeRuleContent(content: string): string {
  return stripRuleEscapes(content).replaceAll("\\\\", "\\");
}

/** `Azn`：`(`→`\\(`、`)`→`\\)`、`\\`→`\\\\` */
function escapeRuleContent(content: string): string {
  return content.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
}

/** `Wq`：工具名别名归一化（Task→Agent 等） */
export function aliasToolName(name: string): string {
  return Object.hasOwn(TOOL_NAME_ALIASES, name) ? TOOL_NAME_ALIASES[name] : name;
}

/** `Rzn`：规则文本 → { toolName, ruleContent? }（含别名归一化） */
export function splitPermissionRule(text: string): SplitRule {
  const parsed = parsePermissionRule(text);
  if (parsed.kind !== "call" || !parsed.toolName) return { toolName: aliasToolName(text) };
  if (parsed.rawContent === "" || parsed.rawContent === "*") return { toolName: aliasToolName(parsed.toolName) };
  const content = unescapeRuleContent(parsed.rawContent);
  return { toolName: aliasToolName(parsed.toolName), ruleContent: content };
}

/** `wl`：SplitRule → 规则文本（重新转义） */
export function formatPermissionRule(rule: SplitRule): string {
  if (!rule.ruleContent) return rule.toolName;
  return `${rule.toolName}(${escapeRuleContent(rule.ruleContent)})`;
}

// ---------------------------------------------------------------------------
// 内置 MCP 工具名与通配符（原始 aze/Tto/kto/EV/Izn/cze）
// ---------------------------------------------------------------------------

const MCP_WORKSPACE_SERVER = "workspace"; // aze
/** `Tto`：内置 workspace bash 工具 */
export const MCP_WORKSPACE_BASH = `mcp__${MCP_WORKSPACE_SERVER}__bash`;
/** `kto`：内置 workspace web_fetch 工具 */
export const MCP_WORKSPACE_WEB_FETCH = `mcp__${MCP_WORKSPACE_SERVER}__web_fetch`;

/** `EV`：规则是否含通配符 */
export function hasWildcard(rule: string): boolean {
  return rule.includes("*");
}

/** `Izn`：服务器名 → 安全 ID */
export function sanitizeServerName(name: string): string {
  let sanitized = name.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (name.startsWith("claude.ai ")) sanitized = sanitized.replace(/_+/g, "_").replace(/^_|_$/g, "");
  return sanitized;
}

/** `cze`：MCP 权限状态（默认关闭） */
export function createMcpPermissionState() {
  return {
    active: false,
    enforcesGrants: false,
    readLegacyKeyOwner: () => {
      return undefined;
    },
  };
}
