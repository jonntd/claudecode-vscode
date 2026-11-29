/**
 * permissionRuleValidator —— 权限规则完整校验器
 * （原始符号: bundle.pretty.js 99090-99370 的 `gGe` 及其全部辅助函数 + zod 包装）。
 *
 * 权限规则格式：`Tool` 或 `Tool(content_specifier)`，content 内 `(` `)` 需转义。
 *
 * 校验链（gGe 主入口按序执行，首个错误/警告即返回）：
 *   1. 空规则
 *   2. 畸形 Tool(content)（括号位置/嵌套）
 *   3. 空括号
 *   4. MCP 工具名解析（mcp__server__tool）+ MCP 不支持括号模式
 *   5. MCP allow 通配符限制
 *   6. 工具名大写检查
 *   7. 歧义转义括号（Windows 路径建议）
 *   8. WebSearch/WebFetch 自定义校验
 *   9. Bash 前缀 `*` 安全警告 + git 特别提示 + `:*` 尾缀冲突
 *   10. 文件模式工具 `:*` 语法错误
 *   11. Write/Edit/Glob/Read 规则纠正建议
 *
 * 命名对照：
 *   gGe→validatePermissionRule  cWn→bashPrefixOf  uWn→isEscapedWildcard
 *   jM→TOOL_VALIDATION_RULES  aMe→isFilePatternTool  dWn→isBashPrefixTool
 *   pWn→getCustomValidator  hGe→isEscapedAt  lMe→countUnescaped
 *   fWn→ESCAPED_PAREN_RE  mWn→hasAmbiguousEscapes  hWn→REDIRECT_PREFIX_RE
 *   gWn→isRedirectOrPipe  kV→hasUnescapedWildcard  _Wn→detectLeadingWildcard
 *   cMe→mcpAllowWildcardError  _Ge→permissionRuleSchema  uMe→denyRuleSchema
 *   yWn→allowRuleSchema  yGe→buildPermissionsSchema
 *   Nu→zod issue code enum (custom)
 */

import { z } from "zod";
import { splitPermissionRule, formatPermissionRule, hasWildcard } from "./permissionRules";
import { parseMcpToolName } from "./mcpServerSchema";

// ---------------------------------------------------------------------------
// 前缀/通配符检测（原始 cWn/uWn/hGe/lMe/kV/_Wn）
// ---------------------------------------------------------------------------

/** `cWn`：`prefix:*` → prefix（不含 `:*`） */
function bashPrefixOf(content: string): string | null {
  return content.match(/^(.+):\*$/)?.[1] ?? null;
}

/** `uWn`：尾部 `*` 是否被转义 */
function isEscapedWildcard(content: string): boolean {
  const trimmed = content.trimEnd();
  if (!trimmed.endsWith("*")) return false;
  let backslashes = 0;
  let pos = trimmed.length - 2;
  while (pos >= 0 && trimmed[pos] === "\\") {
    backslashes++;
    pos--;
  }
  return backslashes % 2 === 0;
}

/** `hGe`：指定位置是否被反斜杠转义 */
function isEscapedAt(text: string, position: number): boolean {
  let backslashes = 0;
  let lookback = position - 1;
  while (lookback >= 0 && text[lookback] === "\\") {
    backslashes++;
    lookback--;
  }
  return backslashes % 2 !== 0;
}

/** `lMe`：未转义目标字符计数 */
function countUnescaped(text: string, char: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index++) {
    if (text[index] === char && !isEscapedAt(text, index)) count++;
  }
  return count;
}

const ESCAPED_PAREN_RE = /(?:^|[^\\])\\[()]/; // fWn

/** `mWn`：歧义转义括号（有 `\\(` 或 `\\)` 但未转义 `(` 和 `)` 计数不等） */
function hasAmbiguousEscapes(content: string): boolean {
  return ESCAPED_PAREN_RE.test(content) && countUnescaped(content, "(") !== countUnescaped(content, ")");
}

const REDIRECT_PREFIX_RE = /^(?:[|&;<>]|\d+[<>])/; // hWn

/** `gWn`：是否为重定向/管道符号 */
function isRedirectOrPipe(token: string): boolean {
  return REDIRECT_PREFIX_RE.test(token);
}

/** `kV`：是否有未转义 `*` */
function hasUnescapedWildcard(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    if (text[index] === "*" && !isEscapedAt(text, index)) return true;
  }
  return false;
}

/** `_Wn`：Bash 前缀通配符检测（命令首词含 `*`） */
function detectLeadingWildcard(content: string): string | undefined {
  if (content.endsWith(":*")) return undefined;
  const tokens = content.trim().split(/\s+/).filter(Boolean);
  const first = tokens[0];
  if (tokens.length < 3 || first === undefined || hasUnescapedWildcard(first)) return undefined;
  let sawWildcard = false;
  for (const token of tokens.slice(1)) {
    if (isRedirectOrPipe(token)) return undefined;
    if (hasUnescapedWildcard(token)) {
      sawWildcard = true;
      continue;
    }
    if (token.startsWith("-")) continue;
    return sawWildcard ? first : undefined;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// 工具分类与自定义校验（原始 jM/aMe/dWn/pWn）
// ---------------------------------------------------------------------------

/** `jM`：工具校验规则表 */
const TOOL_VALIDATION_RULES = {
  filePatternTools: ["Read", "Write", "Edit", "Glob", "NotebookRead", "NotebookEdit", "Cd"],
  bashPrefixTools: ["Bash"],
  customValidation: {
    WebSearch: (content: string) => {
      if (content.includes("*") || content.includes("?")) {
        return {
          valid: false as const,
          error: "WebSearch does not support wildcards",
          suggestion: "Use exact search terms without * or ?",
          examples: ["WebSearch(claude ai)", "WebSearch(typescript tutorial)"],
        };
      }
      return { valid: true as const };
    },
    WebFetch: (content: string) => {
      if (content.includes("://") || content.startsWith("http")) {
        return {
          valid: false as const,
          error: "WebFetch permissions use domain format, not URLs",
          suggestion: 'Use "domain:hostname" format',
          examples: ["WebFetch(domain:example.com)", "WebFetch(domain:github.com)"],
        };
      }
      if (!content.startsWith("domain:")) {
        return {
          valid: false as const,
          error: 'WebFetch permissions must use "domain:" prefix',
          suggestion: 'Use "domain:hostname" format',
          examples: ["WebFetch(domain:example.com)", "WebFetch(domain:*.google.com)"],
        };
      }
      return { valid: true as const };
    },
  },
} as const;

function isFilePatternTool(toolName: string): boolean {
  return (TOOL_VALIDATION_RULES.filePatternTools as readonly string[]).includes(toolName);
}
function isBashPrefixTool(toolName: string): boolean {
  return (TOOL_VALIDATION_RULES.bashPrefixTools as readonly string[]).includes(toolName);
}
function getCustomValidator(toolName: string): ((content: string) => { valid: boolean; error?: string; suggestion?: string; examples?: string[] }) | undefined {
  return (TOOL_VALIDATION_RULES.customValidation as Record<string, undefined | ((content: string) => { valid: boolean; error?: string; suggestion?: string; examples?: string[] })>)[toolName];
}

// ---------------------------------------------------------------------------
// 校验结果类型
// ---------------------------------------------------------------------------

export interface PermissionRuleResult {
  valid: boolean;
  error?: string;
  suggestion?: string;
  examples?: string[];
  warning?: string;
  securityNotice?: string;
}

// ---------------------------------------------------------------------------
// MCP allow 通配符限制（原始 cMe）
// ---------------------------------------------------------------------------

function mcpAllowWildcardError(toolName: string): PermissionRuleResult | undefined {
  if (!hasWildcard(toolName)) return undefined;
  const parsed = parseMcpToolName(toolName);
  if (parsed && !hasWildcard(parsed.serverName)) return undefined;
  return {
    valid: false,
    error: `Wildcard tool name "${toolName}" is not supported in allow rules`,
    suggestion:
      "An allow pattern must name the scope it widens — globs are permitted only in the tool position after a literal mcp__<server>__ prefix. Deny and ask rules accept wildcards anywhere",
    examples: ["mcp__puppeteer__*", "mcp__github__get_*"],
  };
}

// ---------------------------------------------------------------------------
// 主校验器（原始 gGe，全部分支逐一还原）
// ---------------------------------------------------------------------------

/** `gGe`：权限规则完整校验（规则文本 + 规则类型 allow/deny/ask） */
export function validatePermissionRule(rule: string | undefined, mode?: "allow" | "deny" | "ask"): PermissionRuleResult {
  if (!rule || rule.trim() === "") {
    return { valid: false, error: "Permission rule cannot be empty" };
  }

  // 1. 畸形 Tool(content) 检测
  const { parsePermissionRule } = require("./permissionRules") as typeof import("./permissionRules");
  const parsed = parsePermissionRule(rule);
  if (parsed.kind === "malformed") {
    return {
      valid: false,
      error: "Malformed Tool(content) rule",
      suggestion:
        'Rules take the form Tool or Tool(content) and must end at the closing ")"; parentheses inside the content are literal',
    };
  }

  // 2. 空括号检测
  if (parsed.kind === "call" && parsed.rawContent === "") {
    if (!parsed.toolName) {
      return { valid: false, error: "Empty parentheses with no tool name", suggestion: "Specify a tool name before the parentheses" };
    }
    return {
      valid: false,
      error: "Empty parentheses",
      suggestion: `Either specify a pattern or use just "${parsed.toolName}" without parentheses`,
      examples: [parsed.toolName, `${parsed.toolName}(some-pattern)`],
    };
  }

  // 3. 拆分规则（含别名归一化）
  const split = splitPermissionRule(rule);
  const mcpInfo = parseMcpToolName(split.toolName);

  // 4. MCP 工具名处理
  if (mcpInfo) {
    if (parsed.kind === "call") {
      const wildcardSuffix = mcpInfo.toolName && !hasWildcard(mcpInfo.toolName) ? `${split.toolName}__*` : undefined;
      return {
        valid: false,
        error: "MCP rules do not support patterns in parentheses",
        suggestion:
          wildcardSuffix === undefined
            ? `Use "${split.toolName}" without parentheses, or use "mcp__${mcpInfo.serverName}__*" for all tools`
            : `Use "${split.toolName}" without parentheses. For all tools of a server, use "mcp__${mcpInfo.serverName}__*" for the server "${mcpInfo.serverName}", or "${wildcardSuffix}" for a server named "${mcpInfo.serverName}__${mcpInfo.toolName}"`,
        examples: [
          `mcp__${mcpInfo.serverName}`,
          `mcp__${mcpInfo.serverName}__*`,
          mcpInfo.toolName && mcpInfo.toolName !== "*" ? `mcp__${mcpInfo.serverName}__${mcpInfo.toolName}` : undefined,
          wildcardSuffix,
        ].filter(Boolean) as string[],
      };
    }
    if (mode === "allow") {
      const wildcardError = mcpAllowWildcardError(split.toolName);
      if (wildcardError) return wildcardError;
    }
    return { valid: true };
  }

  // 5. 工具名非空
  if (!split.toolName || split.toolName.length === 0) {
    return { valid: false, error: "Tool name cannot be empty" };
  }

  // 6. MCP allow 通配符限制
  if (mode === "allow") {
    const wildcardError = mcpAllowWildcardError(split.toolName);
    if (wildcardError) return wildcardError;
  }

  // 7. 工具名大写检查
  if (!split.toolName.includes("_") && split.toolName[0] !== split.toolName[0]?.toUpperCase()) {
    return { valid: false, error: "Tool names must start with uppercase", suggestion: `Use "${split.toolName.charAt(0).toUpperCase()}${split.toolName.slice(1)}"` };
  }

  // 8. 歧义转义括号
  if (parsed.kind === "call" && hasAmbiguousEscapes(parsed.rawContent)) {
    const isFilePattern = isFilePatternTool(split.toolName);
    return {
      valid: false,
      error: 'Ambiguous "\\(" or "\\)" beside an unescaped parenthesis',
      suggestion: isFilePattern
        ? "Write a Windows path with forward slashes, or spell a literal parenthesis as [(] or [)]"
        : 'Double a backslash that is a path separator ("\\\\("), and escape literal parentheses in pairs',
      examples: isFilePattern
        ? [`${split.toolName}(C:/Projects/(drafts)/**)`, `${split.toolName}(C:\\Projects\\[(]drafts)\\**)`]
        : [`${split.toolName}(C:\\tools\\\\(x86)\\run.exe *)`],
    };
  }

  // 9. 自定义校验（WebSearch/WebFetch）
  const customValidator = getCustomValidator(split.toolName);
  if (customValidator && split.ruleContent !== undefined) {
    const customResult = customValidator(split.ruleContent);
    if (!customResult.valid) return customResult;
  }

  // 10. Bash 前缀规则
  if (isBashPrefixTool(split.toolName) && split.ruleContent !== undefined) {
    const content = split.ruleContent;
    if (content === ":*") {
      return {
        valid: false,
        error: "Prefix cannot be empty before :*",
        suggestion: "Specify a command prefix before :*",
        examples: ["Bash(npm *)", "Bash(git *)"],
      };
    }
    if (mode === "allow") {
      const leadingWildcard = detectLeadingWildcard(content);
      if (leadingWildcard !== undefined) {
        const isGit = leadingWildcard === "git";
        const gitWarning = isGit ? " For git, options such as -c and --exec-path can run arbitrary commands." : "";
        const gitHint = isGit ? " (for example Bash(git status *))" : "";
        return {
          valid: true,
          warning: `${formatPermissionRule(split)} has a wildcard before the rest of the command, so it also matches any options inserted at that position and approves them without a prompt.${gitWarning} Replace that * with the exact value you mean, or only use * after the subcommand${gitHint}.`,
          securityNotice: `${formatPermissionRule(split)} allows any option at its * · use an exact value`,
        };
      }
    }
    // `:*` 与 `*` 混合检测
    const prefix = bashPrefixOf(content)?.trimEnd();
    if (prefix !== undefined) {
      if (hasUnescapedWildcard(prefix)) {
        const escaped = isEscapedWildcard(prefix);
        const behavior = escaped ? "matches only commands containing a literal * at that position" : "will likely never match";
        const suggestion = escaped ? prefix : `${prefix}*`;
        const modeNote =
          mode === "allow"
            ? " Replace that * with the exact value you mean."
            : suggestion.endsWith(":*")
              ? ""
              : ` Use ${formatPermissionRule({ toolName: split.toolName, ruleContent: suggestion })} for wildcard matching.`;
        return {
          valid: true,
          warning: `${formatPermissionRule(split)} mixes * with the trailing :* prefix syntax, so it is matched as a literal prefix (the * is not expanded) and ${behavior}.${modeNote}`,
          ...(mode !== "allow" && {
            securityNotice: `${formatPermissionRule(split)} reads its * literally${suggestion.endsWith(":*") ? "" : ` · use ${formatPermissionRule({ toolName: split.toolName, ruleContent: suggestion })}`}`,
          }),
        };
      }
    } else if (content.includes(":*") && !content.endsWith(":*")) {
      const modeNote =
        mode === "allow"
          ? "Replace that :* with the exact value you mean."
          : "It already matches as a * wildcard; moving :* to the end would make it a literal prefix and change which commands match.";
      return {
        valid: true,
        warning: `${formatPermissionRule(split)} has a :* that is not at the end, so it is matched as a * wildcard (the : is literal), not as the trailing :* prefix syntax. ${modeNote}`,
        ...(mode === "allow" && { securityNotice: `${formatPermissionRule(split)} reads its :* as a wildcard · use an exact value` }),
      };
    }
  }

  // 11. 文件模式工具 `:*` 语法错误
  if (isFilePatternTool(split.toolName) && split.ruleContent !== undefined) {
    if (split.ruleContent.includes(":*")) {
      return {
        valid: false,
        error: 'The ":*" syntax is only for Bash prefix rules',
        suggestion: 'Use glob patterns like "*" or "**" for file matching',
        examples: [
          `${split.toolName}(*.ts) - matches .ts files`,
          `${split.toolName}(src/**) - matches all files in src`,
          `${split.toolName}(**/*.test.ts) - matches test files`,
        ],
      };
    }
  }

  // 12. Write/Edit/Glob/Read 规则纠正建议
  if (split.ruleContent !== undefined) {
    const suggestedTool =
      split.toolName === "Write" || split.toolName === "NotebookEdit" || split.toolName === "MultiEdit"
        ? "Edit"
        : split.toolName === "Glob"
          ? "Read"
          : undefined;
    if (suggestedTool !== undefined && !split.ruleContent.includes(":*")) {
      return {
        valid: true,
        warning: `${formatPermissionRule(split)} is not matched by file permission checks — only ${suggestedTool}(path) rules are. Use ${formatPermissionRule({ toolName: suggestedTool, ruleContent: split.ruleContent })} instead (${suggestedTool} rules cover all file-${suggestedTool === "Edit" ? "editing" : "reading"} tools).`,
        ...(mode !== "allow" && {
          securityNotice: `${formatPermissionRule(split)} never matches · use ${formatPermissionRule({ toolName: suggestedTool, ruleContent: split.ruleContent })}`,
        }),
      };
    }
  }

  return { valid: true };
}

// ---------------------------------------------------------------------------
// zod 包装（原始 _Ge/uMe/yWn/yGe）
// ---------------------------------------------------------------------------

/** `_Ge`：权限规则 zod schema（superRefine → gGe 校验结果） */
function permissionRuleSchema(mode?: "allow" | "deny" | "ask") {
  return z.string().superRefine((text, ctx) => {
    const result = validatePermissionRule(text, mode);
    if (!result.valid) {
      let message = result.error!;
      if (result.suggestion) message += `. ${result.suggestion}`;
      if (result.examples && result.examples.length > 0) message += `. Examples: ${result.examples.join(", ")}`;
      ctx.addIssue({ code: "custom", message, input: text });
    }
  });
}

/** `uMe`：deny 规则 schema */
export const denyRuleSchema = () => permissionRuleSchema();

/** `yWn`：allow 规则 schema */
export const allowRuleSchema = () => permissionRuleSchema("allow");

/** `yGe`：permissions 设置 schema（allow/deny/ask/defaultMode） */
export function buildPermissionsSchema(dynamicModes: string[] = []) {
  return z.object({
    allow: z.array(allowRuleSchema()).optional().describe("List of permission rules for allowed operations"),
    deny: z.array(denyRuleSchema()).optional().describe("List of permission rules for denied operations"),
    ask: z.array(denyRuleSchema()).optional().describe("List of permission rules that should always prompt for confirmation"),
    defaultMode: z.preprocess(normalizeMode, z.enum([...PERMISSION_MODES_LIST, ...dynamicModes] as never)).optional().describe(
      "The default permission mode for new conversations. 'manual' is an alias for 'default'.",
    ),
  });
}

// 内部引用（避免循环依赖）
import { PERMISSION_MODES as PERMISSION_MODES_LIST } from "./permissionModes";
function normalizeMode(mode: unknown): unknown {
  return mode === "manual" ? "default" : mode;
}
