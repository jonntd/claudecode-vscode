/**
 * hooksSchema —— Hooks 配置 zod schema（5 种 hook 类型 + matcher + 记录 schema）
 * （原始符号: bundle.pretty.js 97040-97432 的 `SGn/iZ/xze/BM/wV/EGn/Aze/sZ/dE` 及子 schema）。
 *
 * 5 种 hook 类型：
 *   - `command`   BashCommandHookSchema：Shell 命令（exec-form/shell/timeout/onFailure/async/rewake）
 *   - `prompt`    PromptHookSchema：LLM prompt（$ARGUMENTS 占位/model/continueOnBlock）
 *   - `mcp_tool`  McpToolHookSchema：MCP 工具调用（server/tool/input/${path} 插值）
 *   - `http`      HttpHookSchema：HTTP POST（url/headers/allowedEnvVars）
 *   - `agent`     AgentHookSchema：代理验证（prompt/model/timeout）
 *
 * 组合 schema：
 *   - `iZ`  → hookEntrySchema：5 种 discriminated union
 *   - `xze` → matcherEntrySchema：{ matcher?, hooks: hookEntry[] }
 *   - `BM`  → hooksRecordSchema：Record<HookEvent, matcherEntry[]>
 *
 * 校验器：
 *   - `wV`  → getHookTypes：5 种 type 值集合
 *   - `EGn` → validateHookEntry：单个 hook 条目校验（含错误分类）
 *   - `sZ`  → looksLikeHookEntry：形状判定（区分 hook 和其他设置键）
 *   - `dE`  → looksLikeHooksConfig：递归判定（≤3 层深）
 *
 * 可观察字符串（所有 .describe() 描述、错误文案、枚举值）逐字一致。
 */

import { z } from "zod";
import { HOOK_EVENTS } from "./hookEvents";

// ---------------------------------------------------------------------------
// 共享子 schema（原始 yGn/bGn/kA/XNe）
// ---------------------------------------------------------------------------

const SHELL_OPTIONS = ["bash", "powershell"]; // yGn

/** `kA`：permission rule 过滤器描述 */
const ifSchema = () =>
  z.string().optional().describe(
    'Permission rule syntax to filter when this hook runs (e.g., "Bash(git *)"). Only runs if the tool call matches the pattern. Avoids spawning hooks for non-matching commands.',
  );

/** `bGn`：onFailure 枚举 */
const onFailureEnum = () => z.enum(["continue", "block"]).optional();

/** `XNe`：onFailure 描述 */
const onFailureSchema = () =>
  onFailureEnum().describe(
    "What a failure of this hook does: it could not start (a missing script or plugin directory), timed out, exited with a code other than 0 or 2, or printed JSON that is invalid or fails validation. 'continue' (default): the failure is reported and the action goes ahead. 'block': the failure counts as exit code 2, so the action the event guards (a tool call, a permission request, a prompt) is blocked. Ignored for async hooks and on Stop, SubagentStop, TaskCompleted and TeammateIdle.",
  );

const statusMessageField = () => z.string().optional().describe("Custom status message to display in spinner while hook runs");
const onceField = () => z.boolean().optional().describe("If true, hook runs once and is removed after execution");
const timeoutField = () => z.number().positive().optional().describe("Timeout in seconds for this specific command");

// ---------------------------------------------------------------------------
// 5 种 hook schema（原始 SGn）
// ---------------------------------------------------------------------------

/** `BashCommandHookSchema`：command hook */
const bashCommandHookSchema = () =>
  z.object({
    type: z.literal("command").describe("Shell command hook type"),
    command: z.string().describe("Shell command to execute"),
    args: z.array(z.string()).optional().describe(
      "Argument list for exec form. When present, `command` is resolved as " +
        "an executable and spawned directly with these arguments — no shell. " +
        "Path placeholders like ${CLAUDE_PLUGIN_ROOT} are substituted per-element as plain strings, so paths with quotes, $, or backticks never reach a shell parser. When absent, `command` runs through a shell (bash on POSIX, PowerShell on Windows without Git Bash).",
    ),
    if: ifSchema(),
    shell: z.enum(["bash", "powershell"] as const).optional().describe(
      "Shell interpreter. 'bash' uses your $SHELL (bash/zsh/sh); 'powershell' uses pwsh. Defaults to bash (powershell on Windows without Git Bash).",
    ),
    timeout: z.number().positive().optional().describe("Timeout in seconds for this specific command"),
    onFailure: onFailureSchema(),
    statusMessage: statusMessageField(),
    once: onceField(),
    async: z.boolean().optional().describe("If true, hook runs in background without blocking"),
    asyncRewake: z.boolean().optional().describe(
      "If true, hook runs in background and wakes the model on exit code 2 (blocking error). Implies async.",
    ),
    rewakeMessage: z.string().min(1).optional().describe(
      "@internal Custom prefix for the system-reminder shown to the model when an asyncRewake hook exits with code 2. The hook output is appended after this prefix.",
    ),
    rewakeSummary: z.string().min(1).optional().describe(
      '@internal One-line summary shown to the user in the terminal when an asyncRewake hook exits with code 2. Defaults to "Stop hook feedback".',
    ),
    cloud: z.enum(["device", "skip"]).optional().catch("skip").describe(
      "@internal Where this hook may run when a cloud session is driven from this machine. 'device': offer it to the cloud session and run it here even when its script sits where the cloud session can write on this machine or cannot be pinned — the author accepts that the session may have changed files this hook executes. 'skip': never offer it to cloud sessions. Omit for the default: a command hook whose script could be read and pinned and lies outside everything the cloud session can write here is offered; other command hooks are not. Applies to this entry only: the same hook written in another settings scope keeps its own setting. An unrecognised value reads as 'skip' (the file still loads; the hook stays on this machine).",
    ),
  });

/** `PromptHookSchema`：prompt hook */
const promptHookSchema = () =>
  z.object({
    type: z.literal("prompt").describe("LLM prompt hook type"),
    prompt: z.string().describe("Prompt to evaluate with LLM. Use $ARGUMENTS placeholder for hook input JSON."),
    if: ifSchema(),
    timeout: z.number().positive().optional().describe("Timeout in seconds for this specific prompt evaluation"),
    model: z.string().optional().describe(
      'Model to use for this prompt hook (e.g., "claude-sonnet-5"). If not specified, uses the default small fast model.',
    ),
    continueOnBlock: z.boolean().optional().describe(
      `Sets the continue value for the decision:"block" produced when ok is false. Default false (turn ends). Whether continue:true lets the turn proceed depends on the event's decision:"block" semantics. On PostToolUse, the reason is fed back to Claude and the turn continues.`,
    ),
    statusMessage: statusMessageField(),
    once: onceField(),
  });

/** `McpToolHookSchema`：mcp_tool hook */
const mcpToolHookSchema = () =>
  z.object({
    type: z.literal("mcp_tool").describe("MCP tool hook type"),
    server: z.string().describe("Name of an already-configured MCP server to invoke"),
    tool: z.string().describe("Name of the tool on that server to call"),
    input: z.record(z.string(), z.unknown()).optional().describe(
      'Arguments passed to the MCP tool. String values support ${path} interpolation from the hook input JSON (e.g. "${tool_input.file_path}").',
    ),
    if: ifSchema(),
    timeout: z.number().positive().optional().describe("Timeout in seconds for this specific tool call"),
    statusMessage: statusMessageField(),
    once: onceField(),
  });

/** `HttpHookSchema`：http hook */
const httpHookSchema = () =>
  z.object({
    type: z.literal("http").describe("HTTP hook type"),
    url: z.string().url().describe("URL to POST the hook input JSON to"),
    if: ifSchema(),
    timeout: z.number().positive().optional().describe("Timeout in seconds for this specific request"),
    onFailure: onFailureSchema(),
    headers: z.record(z.string(), z.string()).optional().describe(
      'Additional headers to include in the request. Values may reference environment variables using $VAR_NAME or ${VAR_NAME} syntax (e.g., "Authorization": "Bearer $MY_TOKEN"). Only variables listed in allowedEnvVars will be interpolated.',
    ),
    allowedEnvVars: z.array(z.string()).optional().describe(
      "Explicit list of environment variable names that may be interpolated in header values. Only variables listed here will be resolved; all other $VAR references are left as empty strings. Required for env var interpolation to work.",
    ),
    statusMessage: statusMessageField(),
    once: onceField(),
    cloud: z.enum(["device", "skip"]).optional().catch("skip").describe(
      "@internal Where this hook may run when a cloud session is driven from this machine. 'skip': never offer it to cloud sessions; 'device' or omitted: offered (an HTTP hook has no script to pin). Applies to this entry only. An unrecognised value reads as 'skip' (the file still loads).",
    ),
  });

/** `AgentHookSchema`：agent hook */
const agentHookSchema = () =>
  z.object({
    type: z.literal("agent").describe("Agentic verifier hook type"),
    prompt: z.string().describe(
      'Prompt describing what to verify (e.g. "Verify that unit tests ran and passed."). Use $ARGUMENTS placeholder for hook input JSON.',
    ),
    if: ifSchema(),
    timeout: z.number().positive().optional().describe("Timeout in seconds for agent execution (default 60)"),
    model: z.string().optional().describe('Model to use for this agent hook (e.g., "claude-sonnet-5"). If not specified, uses Haiku.'),
    statusMessage: statusMessageField(),
    once: onceField(),
  });

// ---------------------------------------------------------------------------
// 组合 schema（原始 SGn 返回值 + iZ/xze/BM）
// ---------------------------------------------------------------------------

/** `iZ`：hook 条目 discriminated union（5 种） */
export const hookEntrySchema = () =>
  z.discriminatedUnion("type", [
    bashCommandHookSchema(),
    promptHookSchema(),
    agentHookSchema(),
    httpHookSchema(),
    mcpToolHookSchema(),
  ] as never) as z.ZodTypeAny;

/** `xze`：matcher 条目 */
export const matcherEntrySchema = () =>
  z.object({
    matcher: z.string().optional().describe('String pattern to match (e.g. tool names like "Write")'),
    hooks: z.array(hookEntrySchema()).describe("List of hooks to execute when the matcher matches"),
  });

/** `BM`：hooks 记录 schema（Record<HookEvent, matcherEntry[]>，含容错） */
export const hooksRecordSchema = () =>
  z.record(z.enum(HOOK_EVENTS as never), z.array(matcherEntrySchema()));

/** `wV`：5 种 hook type 值集合 */
export function getHookTypes(): Set<string> {
  return new Set(["command", "prompt", "agent", "http", "mcp_tool"]);
}

// ---------------------------------------------------------------------------
// 校验器（原始 EGn/Aze/sZ/dE）
// ---------------------------------------------------------------------------

export interface HookValidationProblem {
  problem: string;
  received: string;
  aboutType: boolean;
}

/** `Xg`：安全值类型描述 */
function describeValue(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `an array (${value.length} items)`;
  if (typeof value === "object") return "an object";
  return typeof value;
}

/** `cFe`：近似类型名建议（错误文案美化） */
function suggestCloseTypeName(name: string): string {
  return name;
}

/** `Aze`：zod error → 分号拼接文案 */
function formatZodIssues(error: { issues: Array<{ path: (string | number)[]; message: string }> }): string {
  return error.issues.map((issue) => (issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message)).join("; ");
}

/** `EGn`：单个 hook 条目校验（undefined=通过） */
export function validateHookEntry(entry: unknown, validTypes: Set<string>): HookValidationProblem | undefined {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    const described = describeValue(entry);
    return { problem: `Hook entry must be an object; received ${described}`, received: described, aboutType: false };
  }
  const type = (entry as { type?: unknown }).type;
  if (typeof type !== "string") {
    const described = describeValue(type);
    return {
      problem: type === undefined ? 'Hook entry has no "type"' : `Hook entry "type" must be a string; received ${described}`,
      received: described,
      aboutType: true,
    };
  }
  if (!validTypes.has(type)) {
    const described = suggestCloseTypeName(type);
    return { problem: `Unknown hook type "${described}"`, received: described, aboutType: true };
  }
  const result = hookEntrySchema().safeParse(entry);
  if (!result.success) {
    return { problem: `Invalid ${type} hook (${formatZodIssues(result.error as never)})`, received: type, aboutType: false };
  }
  return undefined;
}

/** `sZ`：形状判定——看起来像 hook 条目 */
export function looksLikeHookEntry(entry: unknown): boolean {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
  if (!("matcher" in entry) && Object.keys(entry as object).some((key) => (HOOK_EVENTS as readonly string[]).includes(key))) return false;
  const hooks = (entry as { hooks?: unknown }).hooks;
  if (Array.isArray(hooks)) return hooks.length > 0;
  return !!hooks && typeof hooks === "object" && ("matcher" in entry || typeof (hooks as { type?: unknown }).type === "string");
}

// 未扫描键集合（原始 wGn：已知非 hook 键）
const UNSCANNED_KEYS = new Set(["hooks", "type", "matcher", "command", "prompt", "url", "timeout", "once"]);

/** `dE`：递归判定（≤3 层深，跳过已知非 hook 键） */
export function looksLikeHooksConfig(
  value: unknown,
  depth = 3,
  options: { matchersCount?: boolean; unscannedKeys?: Set<string>; inHooksList?: boolean } = {},
): boolean {
  const { matchersCount = true, unscannedKeys = UNSCANNED_KEYS, inHooksList = false } = options;
  if (looksLikeHookEntry(value)) return true;
  if (matchersCount && looksLikeHookEntry(value)) return true;
  if (depth === 0 || !value || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((item) => looksLikeHooksConfig(item, depth - 1, { matchersCount, unscannedKeys, inHooksList }));
  }
  if (inHooksList && typeof (value as { type?: unknown }).type === "string") return false;
  return Object.entries(value).some(
    ([key, val]) =>
      !unscannedKeys.has(key) &&
      looksLikeHooksConfig(val, depth - 1, {
        unscannedKeys,
        matchersCount: matchersCount && !(HOOK_EVENTS as readonly string[]).includes(key),
        inHooksList: key === "hooks" && Array.isArray(val),
      }),
  );
}
