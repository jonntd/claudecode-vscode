/**
 * settingsSchema —— CLI 侧 settings.json 完整验证 schema 工厂
 * （原始符号: OGe @99787-101046，~85 个字段）。
 *
 * 结构：函数返回 { fieldName: () => zodSchema } 形态的对象。
 * 每个 fieldName 对应 settings.json 中的一个顶层键。
 *
 * 注意：describe() 文本在错误消息中可观察，长度从几个词到 1300+ 字符不等。
 * 完整文本见 vendor/bundle.pretty.js 对应行号。本文件包含全部字段名和 zod 类型，
 * describe() 保留核心内容；超长描述标注原始行号。
 *
 * 命名对照：OGe→buildSettingsSchema  bGe→marketplaceEntrySchema  zM→policyHelperSchema
 *   VWn→perOsPolicyHelperSchema  ize→sandboxSchema  yGe→permissionsSchema(见 permissionRuleValidator.ts)
 *   BM→hooksRecordSchema(见 hooksSchema.ts)  vV→mcpServerSchema(见 mcpServerSchema.ts)
 *   vl→deferredOptional  rM→PROMPT_CACHE_TTL_VALUES  cV→MAX_EFFORT_LEVELS
 *   mGe→dynamicModeList(注入)  bWn→envRecordSchema  hMe→autoCompactWindowSchema
 *   MBn→marketplaceExtraFields(lWn = marketplace source union for policy)
 *   N8→lazySchema  d0n→keyedRecord  C1→discriminatedUnion
 *   gt→enumOf  ze→recordOf  it→unionOf  I()->string  qe()->number  ie()->boolean
 *   Xg→describeValue  cFe→suggestCloseName  hV→filterPrototypeKeys
 *   Vq→SPELLCHECKERS  NGn→GATEWAY_DEFAULT_CIDR  wGe→channelPluginSchema
 *   dzn→GOAL_MODES  mGe→dynamicModeList  RGe→pluginEnabledValueSchema
 *   RV→REMOTE_SHARE_LEVELS  rM→PROMPT_CACHE_TTL_VALUES  izn/szn/azn/lzn→UI enums
 */

import { z } from "zod";
import { PERMISSION_MODES, NOTIFICATION_MODES, VIM_MODES, TIME_FORMAT_MODES, TERMINAL_MODES, THEME_MODES_WITH_AUTO, CHECK_FREQUENCY_MODES } from "./permissionModes";
import { buildPermissionsSchema } from "./permissionRuleValidator";
import { hooksRecordSchema } from "./hooksSchema";
import { mcpServerSchema, isValidMcpServerName, MCP_SERVER_NAME_ERROR, managedMcpServerSchema, MANAGED_MCP_ERROR } from "./mcpServerSchema";
import { hasEnvVarRef } from "./permissionRules";
import { marketplaceSourceSchema } from "./pluginSchemas";
import { validatePermissionRule } from "./permissionRuleValidator";

// ---------------------------------------------------------------------------
// 类型别名（对应 bundle 内的 zod 简写）
// ---------------------------------------------------------------------------

const S = () => z.string();
const N = () => z.number();
const B = () => z.boolean();
const deferred = <T extends z.ZodTypeAny>(schema: () => T): T => schema();

/** `bGe`：marketplace 条目 schema（deferred） */
const marketplaceEntrySchema = () => marketplaceSourceSchema(false);

/** `hMe`：auto-compact window schema（100000-1000000 或 "auto"） */
const autoCompactWindowSchema = () =>
  z.union([z.literal("auto"), z.number().int().min(100000).max(1000000)]);

/** `hV`：过滤 prototype 键 */
function filterPrototypeKeys(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (!Object.hasOwn(Object.prototype, key)) result[key] = value;
  }
  return result;
}

// ---------------------------------------------------------------------------
// 工厂函数（原始 OGe）
// ---------------------------------------------------------------------------

export function buildSettingsSchema(
  dynamicModes: string[] = [],
  options: { strictPolicyHelperKeys?: boolean } = {},
): Record<string, () => z.ZodTypeAny> {
  const strictPolicyHelperKeys = options.strictPolicyHelperKeys ?? false;

  // `n`：marketplace 键名匹配校验
  function marketplaceKeyCheck(scope: string) {
    return z.record(z.string(), marketplaceEntrySchema()).check((ctx) => {
      for (const [key, entryUnknown] of Object.entries(ctx.value as Record<string, unknown>)) {
        const entry = entryUnknown as { source?: { source?: string; name?: string } };
        if (entry.source?.source === "settings" && entry.source.name !== key) {
          ctx.issues.push({
            code: "custom" as never,
            input: entry.source.name,
            path: [key, "source", "name"],
            message: `Settings-sourced marketplace name must match its ${scope} key (got key "${key}" but source.name "${entry.source.name}")`,
          });
        }
      }
    });
  }

  // `r`：policy helper 包装
  const policyWrap = (schema: z.ZodTypeAny, transform?: (value: unknown) => unknown) =>
    strictPolicyHelperKeys
      ? z.preprocess((value) => {
          if (value === null) return undefined;
          return transform ? transform(value) : value;
        }, schema)
      : schema.catch(undefined);

  return {
    // -- 认证与凭据 ---------------------------------------------------------

    $schema: () => S().optional().describe("JSON Schema reference for Claude Code settings"),
    apiKeyHelper: () => S().optional().describe("Path to a script that outputs authentication values"),
    proxyAuthHelper: () => S().optional().describe("Shell command that outputs a Proxy-Authorization header value (EAP)"),
    awsCredentialExport: () => S().optional().describe("Path to a script that exports AWS credentials"),
    awsAuthRefresh: () => S().optional().describe("Path to a script that refreshes AWS authentication"),
    gcpAuthRefresh: () => S().optional().describe("Command to refresh GCP authentication (e.g., gcloud auth application-default login)"),
    processWrapper: () => S().optional().describe(
      "Corporate launcher argv prefix for the background-agent supervisor, the sessions and workers it hosts, and the other covered background processes listed in the Claude Code corporate-launcher documentation. Equivalent to the CLAUDE_CODE_PROCESS_WRAPPER environment variable, which takes precedence when set. Honored from managed settings, a --settings/SDK-supplied settings file, and user settings, in that precedence order; project and local settings are ignored.", // [原文 99820]
    ),
    policyHelper: () => policyWrap(
      z.unknown().optional().describe("Executable that computes managed settings at startup. Honored only from admin-controlled policy sources."),
      (value) => (value && typeof value === "object" && !Array.isArray(value) && (value as { path?: null }).path === null ? undefined : value),
    ),
    policyHelpers: () => policyWrap(z.unknown().optional()).describe(
      `@internal Per-OS variant of policyHelper, keyed by platform: macos, linux, windows, wsl, plus an optional "default" entry that is a STATIC settings payload (a JSON object of managed settings, not a helper). Each per-OS entry carries a helper — a "path", or an inline "script" + "interpreter" delivered to a fixed interpreter over stdin, either with timeoutMs/refreshIntervalMs — its own static "defaultSettings" payload, or both; an entry may be payload-only. Selection for a platform walks its chain (the platform's own entry; on wsl the linux entry next): the first helper on the chain wins over policyHelper; if no helper is configured — or the selected helper fails at startup or refresh — the first payload applies (the chain's "defaultSettings" in platform-specific-first order, then the top-level "default", applied with no process spawned; unrecognized platforms reach only "default"); with no payload either, policyHelper. Honored from admin-controlled policy sources, and from remote managed settings — a payload of plain policy as delivered, like any other remote key; a helper, or a payload carrying anything the managed-settings approval dialog lists, only once the settings are verified this session and approved there (policyHelper itself is never honored from remote).`, // [原文 99830]
    ),

    // -- 文件/搜索 ---------------------------------------------------------

    fileSuggestion: () => z.object({ type: z.literal("command"), command: z.string() }).optional().describe("Custom file suggestion configuration for @ mentions"),
    respectGitignore: () => B().optional().describe(
      "Whether file picker should respect .gitignore files (default: true). Note: .ignore files are always respected.",
    ),

    // -- 健康/提醒 ---------------------------------------------------------

    breakReminder: () => z.object({
      enabled: B().optional().describe("Show a friendly nudge after sustained continuous use (default false). Must be true for the reminder to fire."),
      intervalMinutes: N().int().positive().optional().describe("Minutes of continuous use before the reminder fires (default 30). Re-fires every interval until you take a break."),
      breakThresholdMinutes: N().int().positive().optional().describe("Minutes of inactivity that count as a break and reset the timer (default 10)"),
      message: S().optional().describe("Custom reminder text. Leave unset for a rotating set of friendly nudges."),
    }).optional().describe("@internal Opt-in break reminder. When enabled, shows a dismissible nudge after sustained continuous use. Never blocks — just a friendly heads-up."),
    quietHours: () => z.object({
      enabled: B().optional().describe("Show a one-time nudge when you start or keep using the CLI inside your quiet-hours window (default false)."),
      start: S().regex(/^([01]?\d|2[0-3]):[0-5]\d$/, 'Expected 24-hour local time "HH:MM" (e.g. "22:00")').optional().describe('Start of the quiet-hours window, 24-hour local time "HH:MM".'),
      end: S().regex(/^([01]?\d|2[0-3]):[0-5]\d$/, 'Expected 24-hour local time "HH:MM" (e.g. "07:00")').optional().describe('End of the quiet-hours window, 24-hour local time "HH:MM". May be earlier than start for an overnight range.'),
    }).optional().describe("@internal Opt-in quiet hours. When enabled, shows a single soft nudge per session while inside the configured local-time window. Never blocks."),

    // -- 清理/同步 ---------------------------------------------------------

    cleanupPeriodDays: () => N().int().positive().optional().describe(
      "Number of days to retain chat transcripts before automatic cleanup (default: 30). Minimum 1. Use a large value for long retention; use --no-session-persistence to disable transcript writes entirely.",
    ),
    desktopSessionCleanupPeriodDays: () => N().int().nonnegative().optional().describe(
      "Retention ceiling in days for session transcripts created or last written by a desktop-host surface (Claude Desktop, Cowork), which are otherwise exempt from the cleanupPeriodDays sweep. 0 (the default) means no ceiling: such transcripts are kept until deleted another way. Unlike cleanupPeriodDays, 0 is allowed because this setting never disables writes — it only bounds an exemption from deletion. The ceiling is a hard cap: it also bounds an active archive grace, so the grace window of a release marker never keeps files past the ceiling. Ignored when cleanupPeriodDays is managed by org policy. A ceiling at or below cleanupPeriodDays effectively disables the exemption: those transcripts age out on the regular cleanupPeriodDays schedule, so the effective retention is whichever of the two periods is longer.", // [原文 99919]
    ),
    syncClaudeAiSkills: () => B().optional().describe(
      "Set to false to turn off syncing of the skills you have enabled on claude.ai. [...完整文本见 99925]", // [原文 99925]
    ),
    syncClaudeAiPlugins: () => B().optional().describe(
      "Set to false to turn off syncing of the plugins you have enabled on claude.ai. [...完整文本见 99931]", // [原文 99931]
    ),

    // -- Skill listing -------------------------------------------------------

    skillListingMaxDescChars: () => N().int().positive().optional().describe(
      "Per-skill description character cap in the skill listing sent to Claude (default: 1536). Descriptions longer than this are truncated. Raise to opt in to higher per-turn context cost.",
    ),
    skillListingBudgetFraction: () => N().gt(0).lte(1).optional().describe(
      "Fraction of the context window (in characters) reserved for the skill listing sent to Claude (default: 0.01 = 1%). When the listing exceeds this, descriptions are shortened to fit. Raise to opt in to higher per-turn context cost.",
    ),

    // -- WSL ----------------------------------------------------------------

    wslInheritsWindowsSettings: () => B().optional().describe(
      "When set to true in either admin-only Windows source — the HKLM SOFTWARE/Policies/ClaudeCode registry key or C:/Program Files/ClaudeCode/managed-settings.json — WSL reads managed settings from the full Windows policy chain (HKLM, C:/Program Files/ClaudeCode via DrvFs, HKCU) in addition to /etc/claude-code. Windows sources take priority. The flag is also required in HKCU itself for HKCU policy to apply on WSL (double opt-in: admin enables the chain, user confirms HKCU). On native Windows the flag has no effect.", // [原文 99953]
    ),

    // -- Env ----------------------------------------------------------------

    env: () => z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])).describe("Environment variables to set for Claude Code sessions"),

    // -- Attribution ---------------------------------------------------------

    attribution: () => z.union([z.boolean(), z.object({
      commit: S().optional().describe("Attribution text for git commits, including any trailers. Empty string hides attribution."),
      pr: S().optional().describe("Attribution text for pull request descriptions. Empty string hides attribution."),
      sessionUrl: B().optional().describe("Whether to append the claude.ai session link to commits and PRs created from web or Remote Control sessions (default: true). Set to false to omit the Claude-Session trailer and PR-body link."),
    }).passthrough()], {
      error: (issue: unknown) => {
        const typed = issue as { errors?: Array<{ path: (string | number)[]; message: string }>; input?: unknown };
        const pathed = (typed.errors ?? []).flat().filter((e) => e.path.length > 0);
        if (pathed.length > 0) return pathed.map((e) => `${e.path.join(".")}: ${e.message.replace(/^Invalid input: /, "")}`).join("; ");
        return `Expected false, true, or an object such as { "commit": "", "pr": "" }, but received ${Array.isArray(typed.input) ? "array" : typed.input === null ? "null" : typeof typed.input}`;
      },
    }).transform((value) => {
      if (typeof value !== "boolean") return value;
      return value ? {} : { commit: "", pr: "", sessionUrl: false };
    }).pipe(z.object({
      commit: S().optional(),
      pr: S().optional(),
      sessionUrl: B().optional(),
    }).passthrough()).optional().describe(
      'Customize attribution text for commits and PRs. Each field defaults to the standard Claude Code attribution if not set. Set to false to hide all attribution, the same as { "commit": "", "pr": "", "sessionUrl": false }. Setting it to true is the same as leaving it out. Older Claude Code versions reject true or false here, so use the object form in settings files shared across versions.', // [原文 99984]
    ),
    attributionProject: () => S().optional().describe(
      `The claude.ai Project this session names for your organization's usage reports: the Project's UUID, or its ID starting with "claude_proj_". An empty string names none and stops lower-precedence files from naming one; the organization default still applies. Sent only when Claude Code uses your claude.ai login, connects directly to the Anthropic API, is not in a cloud session, and CLAUDE_CODE_ATTRIBUTION_HEADER is not 0. CLAUDE_CODE_ATTRIBUTION_PROJECT takes precedence over it. Set in managed settings, it overrides people's own settings files. A project's .claude/settings.json and settings.local.json count only once the folder is trusted; for runs in a folder nobody has trusted, such as CI, use CLAUDE_CODE_ATTRIBUTION_PROJECT.`, // [原文 99991]
    ),
    attributionProjectPolicy: () => z.object({
      default: S().optional().describe('The Project used when neither CLAUDE_CODE_ATTRIBUTION_PROJECT nor attributionProject names one: its UUID, or its ID starting with "claude_proj_".'),
    }).optional().describe(
      "Your organization's default for attributionProject. Only honored from managed settings (server-managed, MDM / OS policy, or managed-settings.json); ignored in user, project, local and --settings sources.",
    ),
    includeCoAuthoredBy: () => B().optional().describe("Deprecated: Use attribution instead. Whether to include Claude's co-authored by attribution in commits and PRs (defaults to true)"),
    includeGitInstructions: () => B().optional().describe("Include built-in commit and PR workflow instructions in Claude's system prompt (default: true)"),

    // -- Permissions ---------------------------------------------------------

    permissions: () => (buildPermissionsSchema(dynamicModes) as unknown as z.ZodTypeAny).describe("Tool usage permissions configuration"),

    // -- Model -----------------------------------------------------------------

    model: () => S().optional().describe("Override the default model used by Claude Code"),
    fallbackModel: () => z.array(S()).optional().describe(
      'Fallback model(s) tried in order when the primary model is overloaded or unavailable. Each element accepts a model name or alias; "default" expands to the default model. CLI --fallback-model takes precedence.',
    ),
    availableModels: () => z.array(S()).optional().describe(
      'Allowlist of models that users can select. Accepts family aliases ("opus" allows any opus version), version prefixes ("opus-4-5" allows that version and any model ID that extends it, so "claude-opus-5" also allows "claude-opus-5-5"), and full model IDs. If undefined, all models are available. If empty array, only the default model is available. Typically set in managed settings by enterprise administrators.', // [原文 100029]
    ),
    enforceAvailableModels: () => B().optional().describe(
      "When true and availableModels is a non-empty array, the Default model selection is also constrained: if the default model for the user tier is not in availableModels, Default resolves to the first allowed availableModels entry instead. Has no effect when availableModels is unset or an empty array. Typically set in managed settings by enterprise administrators.", // [原文 100035]
    ),
    availableModelsMatch: () => z.enum(["prefix", "exact"]).optional().describe(
      'How availableModels entries match model IDs. "prefix" (the default) lets an entry also allow any model ID that extends it. "exact" keeps that matching but stops a model ID entry from allowing other versions. Family aliases ("opus") still allow the whole family. With "exact" and a list that names at least one model, the Default option also uses only a listed model. Haiku background models, and hooks and other helper requests that pick their own model, are not restricted. Read from managed settings only.', // [原文 100041]
    ),
    deniedModels: () => z.array(S()).optional().describe(
      'Models users cannot select, even when availableModels allows them. A family alias ("opus") blocks that family. A model ID blocks that version in every spelling. Aliases whose model depends on the release or settings (best, opusplan, default) are ignored. The Default option steps down past a blocked model; if the Default has no allowed model to step down to, Claude Code will not start. Read from managed settings only.', // [原文 100047]
    ),
    modelOverrides: () => z.record(S(), S()).optional().describe(
      'Override mapping from Anthropic model ID (e.g. "claude-opus-4-6") to provider-specific model ID (e.g. a Bedrock inference profile ARN). Typically set in managed settings by enterprise administrators.',
    ),
    modelPicker: () => z.object({
      options: z.array(z.unknown()).describe("Rows to show in the /model picker, in order."),
      replaceBuiltInOptions: z.boolean().optional().describe(
        "When true, the picker shows only the Default row and these options — the built-in lineup, gateway-discovered models and ANTHROPIC_CUSTOM_MODEL_OPTION are hidden. When false or unset, these options are added after the built-in lineup.",
      ),
    }).optional().describe(
      "Curate the /model picker: an ordered list of models with your own labels, independent of the built-in lineup and of Claude Code releases. availableModels still applies to these rows. Honored from managed, --settings/SDK, and user settings only (not from a project checkout); the highest-precedence of those that defines modelPicker wins outright (no merging across sources). Typically set in managed settings by enterprise administrators.", // [原文 100067]
    ),
    modelPricing: () => z.object({
      multiplier: z.unknown(),
      overrides: z.record(z.string(), z.unknown()).optional(),
    }).optional().describe(
      "Price usage at your organization's contracted rates instead of list price. Affects every spend figure Claude Code reports. Only honored from managed settings, or — when none of those sets it — when supplied by a host application that manages the model provider; ignored in user, project, local and --settings sources.", // [原文 100084]
    ),

    // -- MCP -----------------------------------------------------------------

    enableAllProjectMcpServers: () => B().optional().describe("Whether to automatically approve all MCP servers in the project"),
    enabledMcpjsonServers: () => z.array(S()).optional().describe("List of approved MCP servers from .mcp.json"),
    disabledMcpjsonServers: () => z.array(S()).optional().describe("List of rejected MCP servers from .mcp.json"),
    disableClaudeAiConnectors: () => B().optional().describe(
      "When true in any settings source, claude.ai MCP cloud connectors are not auto-fetched or connected, and a claudeai-proxy server passed explicitly (e.g. via --mcp-config or the SDK mcpServers option) does not connect either. Any-source-true wins: a project can opt out, but a project-level false cannot override a user-level true.", // [原文 100095]
    ),
    skillOverrides: () => z.record(S(), z.enum(["on", "name-only", "user-invocable-only", "off"])).optional().describe(
      'Per-skill listing overrides keyed by skill name. "name-only" lists the skill without its description; "user-invocable-only" hides it from the model but keeps /name; "off" hides it from both. Absent = on.',
    ),
    disableBundledSkills: () => B().optional().describe(
      "Disable the skills and workflows that ship with Claude Code: bundled skills and workflows are removed entirely; built-in slash commands stay typable but are hidden from the model. Plugins, .claude/skills/, and .claude/commands/ are unaffected. Equivalent to CLAUDE_CODE_DISABLE_BUNDLED_SKILLS=1.", // [原文 100107]
    ),
    managedMcpServers: () => z.record(
      S().refine(isValidMcpServerName, { error: MCP_SERVER_NAME_ERROR }),
      managedMcpServerSchema(),
      { error: MANAGED_MCP_ERROR },
    ).describe(
      `MCP servers the organization provides to every user, keyed by server name, each with the .mcp.json entry shape; only "http" and "sse" servers are accepted. Honored from managed settings only; users cannot remove them, deniedMcpServers still applies, and they need no allowedMcpServers entry.`, // [原文 100111]
    ),
    allowedMcpServers: () => z.array(z.unknown()).describe(
      "Enterprise allowlist of the MCP servers users may use. Denylist takes precedence - if a server is on both lists, it is denied.",
    ),
    deniedMcpServers: () => z.array(z.unknown()).describe(
      "Enterprise denylist of MCP servers that are explicitly blocked. Denylist takes precedence over allowlist.",
    ),

    // -- Hooks -----------------------------------------------------------------

    hooks: () => (hooksRecordSchema() as unknown as z.ZodTypeAny).describe("Custom commands to run before/after tool executions"),

    // -- Worktree -----------------------------------------------------------------

    worktree: () => z.object({
      symlinkDirectories: z.array(S()).optional().describe(
        'Directories to symlink from main repository to worktrees to avoid disk bloat. Must be explicitly configured - no directories are symlinked by default. Common examples: "node_modules", ".cache", ".bin"',
      ),
      sparsePaths: z.array(S()).optional().describe(
        "Directories to include when creating worktrees, via git sparse-checkout (cone mode). Dramatically faster in large monorepos — only the listed paths are written to disk.",
      ),
      baseRef: z.enum(["fresh", "head"]).optional().describe(
        "Which ref new worktrees branch from. 'fresh' (default) branches from origin/<default-branch> for a clean tree. 'head' branches from your current local HEAD so unpushed commits and feature-branch state are present. Applies to --worktree, EnterWorktree, and agent isolation.",
      ),
      bgIsolation: z.enum(["worktree", "none"]).optional().catch(undefined).describe(
        "Isolation mode for background sessions in this repo. 'worktree' (default) blocks Edit/Write in the main checkout until EnterWorktree is called. 'none' lets background jobs edit the working copy directly.",
      ),
      location: S().optional().catch(undefined).describe(
        "Directory under which Claude Code Desktop creates the worktrees of SSH sessions that run on this machine (an absolute path or one starting with ~/), instead of <project>/.claude/worktrees. Read by the desktop app from the SSH host user settings; a location chosen in the desktop app's SSH connection settings takes precedence. The CLI (--worktree, EnterWorktree, agent isolation) does not read it yet.", // [原文 100150]
      ),
    }).optional().describe(
      "Git worktree configuration: the CLI --worktree flag, EnterWorktree and agent isolation, plus the location Claude Code Desktop uses for SSH-session worktrees on this machine.",
    ),

    // -- 功能开关 -----------------------------------------------------------------

    disableAllHooks: () => B().optional().describe(
      "Disable all hooks and statusLine execution: the hooks defined in settings files and by installed plugins. Features built into Claude Code are not hooks in this sense and keep working; each has its own switch.", // [原文 100161]
    ),
    disableAgentView: () => B().optional().describe(
      "Disable agent view (`claude agents`, `--bg`, /background, the on-demand daemon). Typically set in managed settings. Equivalent to CLAUDE_CODE_DISABLE_AGENT_VIEW=1.",
    ),
    disableRemoteControl: () => B().optional().describe(
      "Disable Remote Control (claude.ai/code, `claude remote-control`, `--remote-control`/`--rc`, auto-start, and the in-session toggle). Typically set in managed settings.",
    ),
    disableWorkflows: () => B().optional().describe(
      "Disable the Workflows feature. [...完整文本见 100179]", // [原文 100179]
    ),
    disableArtifact: () => B().optional().describe("Deprecated: use enableArtifact: false. Still honored — true disables the Artifact tool; false is ignored."),
    enableArtifact: () => B().optional().describe(
      "Turn the Artifact tool on or off. Off in any of managed, --settings, or user settings wins; project and local settings can only turn it off. Unset defaults to on once the feature is available.",
    ),
    enableWorkflows: () => B().optional().describe("Enable or disable the Workflows feature for this user. Unset = default by plan once the feature is available."),
    workflowSizeGuideline: () => z.enum(["unrestricted", "small", "medium", "large"]).optional().describe(
      'Advisory size guideline for the dynamic workflows Claude writes: "small" aims for fewer than 5 agents, "medium" fewer than 10, "large" fewer than 50, and "unrestricted" sends no guideline. Unset defaults to "medium", or "small" on Pro plans. A value here — including from managed settings — takes precedence over the "Dynamic workflow size" choice in /config, and that /config row is hidden while a settings file provides the key. This is a guideline, not an enforced limit.', // [原文 100203]
    ),
    workflowKeywordTriggerEnabled: () => B().optional().describe(
      'Enable the "ultracode" keyword trigger: including the keyword in a prompt opts that turn into the Workflow tool. Set to false to disable the trigger. Default: true.',
    ),
    disableSkillShellExecution: () => B().optional().describe(
      "Disable inline shell execution in skills and custom slash commands from user, project, or plugin sources. Commands are replaced with a placeholder instead of being run.", // [原文 100215]
    ),

    // -- Shell -----------------------------------------------------------------

    defaultShell: () => z.enum(["bash", "powershell"]).optional().describe(
      "Default shell for input-box ! commands. Defaults to 'bash' on all platforms (no Windows auto-flip).",
    ),
    bashEditDiffEnabled: () => B().optional().describe(
      "Whether the Bash tool shows a diff of the files a Bash command changed (PostToolUse Bash hooks get the changed-file list in tool_response). Set to false to turn that off. Default: off, except in auto and bypassPermissions modes when the Bash tool handles file edits or the model's configuration turns it on. Only user, flag or policy settings can turn it on in other modes.", // [原文 100227]
    ),
    bashOutputMaxChars: () => N().int().positive().optional().catch(undefined).describe(
      "How many characters of a successful Bash or PowerShell command's output Claude receives inline (default 30000; values clamp to 4000-128000). Output past this is saved to a file and Claude receives a short preview plus the path. When set, this also replaces BASH_MAX_OUTPUT_LENGTH, which on its own only sizes the read-back window.", // [原文 100236]
    ),
    taskOutputMaxChars: () => N().int().positive().optional().catch(undefined).describe(
      "Deprecated: no longer has any effect (the TaskOutput tool was removed). Read a background task's output file with the Read tool instead.",
    ),
    respondToBashCommands: () => B().optional().describe(
      "Whether Claude responds after an input-box ! bash command runs. Set to false to add the command output to context without a response. Default: true.",
    ),

    // -- Policy -----------------------------------------------------------------

    allowManagedHooksOnly: () => B().optional().describe(
      "When true (and set in managed settings), only hooks from managed settings and from plugins that managed settings enable run. User, project, and local hooks and the hooks of plugins the user installed are ignored. Features built into Claude Code are not hooks in this sense and keep working.", // [原文 100257]
    ),
    allowedHttpHookUrls: () => z.array(S()).optional().describe(
      'Allowlist of URL patterns that HTTP hooks may target. Supports * as a wildcard (e.g. "https://hooks.example.com/*"). When set, HTTP hooks with non-matching URLs are blocked. If undefined, all URLs are allowed. If empty array, no HTTP hooks are allowed. Arrays merge across settings sources (same semantics as allowedMcpServers).', // [原文 100263]
    ),
    httpHookAllowedEnvVars: () => z.array(S()).optional().describe(
      "Allowlist of environment variable names HTTP hooks may interpolate into headers. When set, each hook's effective allowedEnvVars is the intersection with this list. If undefined, no restriction is applied. Arrays merge across settings sources.", // [原文 100269]
    ),
    allowManagedPermissionRulesOnly: () => B().optional().describe(
      "When true (and set in managed settings), permission rules from user, project, local, and --settings files and allow rules from --allowedTools are ignored; only managed settings can add allow rules through settings. [...完整文本见 100276]", // [原文 100276]
    ),
    allowManagedMcpServersOnly: () => B().optional().describe(
      "When true (and set in managed settings), allowedMcpServers is only read from managed settings. deniedMcpServers still merges from all sources, so users can deny servers for themselves. Users can still add their own MCP servers, but only the admin-defined allowlist applies.", // [原文 100283]
    ),
    allowAllClaudeAiMcps: () => B().optional().describe(
      "When true (and set in managed settings), claude.ai cloud MCP connectors load alongside managed-mcp.json instead of being suppressed by its exclusive-control lockdown. Default off preserves the lockdown. Read from managed settings only.", // [原文 100289]
    ),
    allowClaudeInChromeWithManagedMcp: () => B().optional().describe(
      "When true (and set in device managed settings: MDM, the managed-settings.json file, or a policy helper those configure), the built-in Claude in Chrome MCP server can run alongside managed-mcp.json instead of being blocked by its exclusive-control lockdown. deniedMcpServers and the organization's Claude in Chrome setting still block it. Default off preserves the lockdown.", // [原文 100295]
    ),
    strictPluginOnlyCustomization: () => z.unknown().optional().catch(undefined).describe(
      'When set in managed settings, blocks non-plugin customization sources for the listed surfaces. Array form locks specific surfaces (e.g. ["skills", "hooks"]); `true` locks all four; `false` is an explicit no-op. Blocked: ~/.claude/{surface}/, .claude/{surface}/ (project), settings.json hooks, .mcp.json. NOT blocked: managed (policySettings) sources, plugin-provided customizations. Composes with strictKnownMarketplaces for end-to-end admin control.', // [原文 100302]
    ),

    // -- Display/UI -----------------------------------------------------------------

    statusLine: () => z.object({
      type: z.literal("command"),
      command: S(),
      padding: N().optional(),
      refreshInterval: N().min(1).optional().catch(undefined).describe("Re-run the status line command every N seconds in addition to event-driven updates"),
      hideVimModeIndicator: B().optional().describe("Hide the built-in `-- INSERT --` / `-- VISUAL --` indicator below the prompt. Use this when your status line script renders `vim.mode` itself."),
    }).optional().describe("Custom status line display configuration"),
    prUrlTemplate: () => S().optional().describe(
      'URL template for PR links in the footer link badges and inline messages. The detected git PR is rendered as the first footer-link badge. Placeholders: {host} {owner} {repo} {number} {url}. Example: "https://reviews.example.com/{owner}/{repo}/pull/{number}"', // [原文 100328]
    ),
    footerLinksRegexes: () => z.array(z.unknown()).transform((items) => items.filter((item) => item !== null)).optional().catch(undefined).describe(
      "Extra clickable footer badges that appear when a regex matches turn output (tool results and assistant responses). Read from user, flag, and managed settings only; ignored in project .claude/settings.json and local .claude/settings.local.json. At most 5 badges render; the oldest is displaced by newer matches and /clear removes them. Use to surface IDs printed by project CLIs as session links.", // [原文 100336]
    ),
    subagentStatusLine: () => z.object({ type: z.literal("command"), command: S() }).optional().describe(
      "Custom per-subagent status line shown in the agent panel; receives row context as JSON on stdin",
    ),
    theme: () => z.union([z.enum(THEME_MODES_WITH_AUTO as never), S().startsWith("custom:").transform((val) => val)]).optional().catch(undefined).describe("Color theme for the UI"),
    editorMode: () => z.enum(VIM_MODES as never).optional().catch(undefined).describe("Key binding mode for the prompt input"),
    verbose: () => B().optional().describe("Show full tool output instead of truncated summaries"),
    preferredNotifChannel: () => z.enum(NOTIFICATION_MODES as never).optional().catch(undefined).describe("Preferred OS notification channel"),
    autoCompactEnabled: () => B().optional().describe("Automatically compact conversation when context fills"),
    precomputeCompactionEnabled: () => B().optional().describe(
      "Precompute the compaction summary in the background before it is needed. Only applies when auto-compact is on.", // [原文 100973]
    ),
    idleCompaction: () => B().optional().describe(
      "Set to false to stop Claude Code from compacting a long conversation while the session is idle. Defaults to true.", // [原文 100979]
    ),
    switchModelsOnFlag: () => B().optional().describe(
      "When safeguards flag a message, automatically switch to a different model to keep chatting. When off, your session will pause instead.", // [原文 100985]
    ),
    autoContinueAtUsageLimit: () => B().optional().describe(
      "When a claude.ai usage limit stops your session, wait for the limit to reset and continue the task automatically. When off, the limit dialog offers the wait as a choice instead.", // [原文 100991]
    ),
    autoScrollEnabled: () => B().optional().describe("Auto-scroll the conversation view to bottom (fullscreen mode only)"),
    wheelScrollAccelerationEnabled: () => B().optional().describe("Ramp mouse-wheel scroll speed during fast scrolls (fullscreen mode only)"),
    fileCheckpointingEnabled: () => B().optional().describe("Snapshot files before edits so /rewind can restore them"),
    showTurnDuration: () => B().optional().describe('Show "Cooked for Nm Ns" after each assistant turn'),
    showMessageTimestamps: () => B().optional().describe("Stamp each message with its arrival time"),
    terminalProgressBarEnabled: () => B().optional().describe("Emit OSC 9;4 progress sequences during long operations"),
    todoFeatureEnabled: () => B().optional().describe("Enable the todo / task tracking panel"),
    teammateMode: () => z.enum(TERMINAL_MODES as never).optional().catch(undefined).describe("How spawned teammates execute (tmux, iterm2, in-process, auto)"),
    timeFormat: () => z.union([z.enum(TIME_FORMAT_MODES as never), S()]).optional().describe(
      'Clock format for times shown in the UI: "auto" (default, follows the locale), "12-hour", "24-hour", "24-hour-utc" ("18:05Z"), or a strftime pattern such as "%H:%M" (any value containing "%"; other values read as "auto"). A pattern replaces the time everywhere; message timestamps show only the pattern, so include %Y-%m-%d for the date. /config offers the presets; a pattern is set here.', // [原文 100811]
    ),
    timeZone: () => S().optional().describe(
      'IANA time zone for times shown in the UI, e.g. "UTC" or "Europe/Dublin". Default: the system time zone. An unknown name falls back to the system time zone.', // [原文 100817]
    ),
    prefersReducedMotion: () => B().optional().describe("Reduce or disable animations for accessibility (spinner shimmer, flash effects, etc.)"),
    maxProseWidth: () => N().int().min(40).optional().catch(undefined).describe(
      "Maximum width, in terminal columns, of the prose in Claude's responses (paragraphs, headings, lists, blockquotes). In a wider terminal the prose wraps at this width while tables and code blocks keep the full width; only the display wraps, the response text itself gains no line breaks. Minimum 40. Unset (the default) uses the full terminal width.", // [原文 100546]
    ),

    // -- 安全/策略 -----------------------------------------------------------------

    disableCommandPluginSources: () => B().optional().describe(
      "Controls the `command` plugin source, whose plugin directory is produced by running a marketplace-declared command on this machine. true: command-sourced plugins are never installed, updated, or re-resolved (the command never runs). false: explicitly allowed. Unset: follows allowManagedHooksOnly. Only honored from managed settings.", // [原文 100392]
    ),
    disableSideloadFlags: () => B().optional().describe(
      "When true (and set in managed settings), rejects the --plugin-dir, --plugin-url, --agents, and non-sdk --mcp-config CLI flags at startup. Closes the CLI-flag bypass of strictKnownMarketplaces. Only honored from managed settings; ignored in user/project/local settings.", // [原文 100401]
    ),
    pluginSuggestionMarketplaces: () => z.array(S()).optional().describe(
      "Marketplace names whose plugins may surface as contextual install suggestions (relevance-based tips). Only honored when set in managed settings (policy scope); the key is ignored in user, project, and local settings.", // [原文 100407]
    ),
    forceLoginMethod: () => z.enum(["claudeai", "console", "gateway"]).optional().catch(undefined).describe(
      'Force a specific login method: "claudeai" for Claude Pro/Max, "console" for Console billing, "gateway" for the Cloud gateway OIDC device flow',
    ),
    forceLoginGatewayUrl: () => S().min(1).optional().catch(undefined).describe(
      'Cloud gateway URL to pre-fill during login, alongside forceLoginMethod: "gateway". Honored from admin-controlled managed settings and, on a machine with none of those, from your own user settings; ignored in project, local, flag, and remote-delivered settings.', // [原文 100422]
    ),
    parentSettingsBehavior: () => z.enum(["first-wins", "merge"]).optional().describe(
      `Controls whether the SDK parent tier (Options.managedSettings / --managed-settings) layers under this admin tier. "first-wins" (the default): parent is dropped — admin tiers are the only policy source. "merge": parent's restrictive-only-filtered settings union under the admin winner.`, // [原文 100436]
    ),
    managedSourcesBehavior: () => z.enum(["first-wins", "merge"]).optional().describe(
      'Controls how the managed settings sources compose. "first-wins" (default): the highest-priority source present is the managed tier alone. "merge": every present source deep-merges with fixed precedence. Honored only from the highest-priority source present.', // [原文 100444]
    ),
    forceLoginOrgUUID: () => z.union([S(), z.array(S())]).optional().describe(
      "Organization UUID to require for OAuth login. Accepts a single UUID string or an array of UUIDs (any one is permitted). When set in managed settings, login fails if the authenticated account does not belong to a listed organization.",
    ),
    allowedProviders: () => z.preprocess(
      (value) => (Array.isArray(value) ? value.filter(isKnownProvider) : value),
      z.array(z.enum(API_PROVIDERS as never)),
    ).optional().catch(undefined).describe(
      `Managed settings only. The API providers Claude Code may use on this machine. Unset allows every provider; an empty array allows none. Only a list in managed-settings.json or MDM is enforcement on the machine.`, // [完整文本 ~1300 字符见 100466]
    ),
    forceRemoteSettingsRefresh: () => B().optional().describe(
      "When set in managed settings, the CLI blocks startup until remote managed settings are freshly fetched, and exits if the fetch fails",
    ),
    otelHeadersHelper: () => S().optional().describe("Path to a script that outputs OpenTelemetry headers"),
    outputStyle: () => S().optional().describe("Controls the output style for assistant responses"),
    viewMode: () => z.enum(["default", "verbose", "focus"]).optional().catch(undefined).describe("Default transcript view mode on startup"),
    language: () => S().optional().describe('Preferred language for Claude responses and voice dictation (e.g., "japanese", "spanish")'),
    skipWebFetchPreflight: () => B().optional().describe("Skip the WebFetch blocklist check for enterprise environments with restrictive security policies"),
    sandbox: () => z.unknown().describe("Sandbox configuration"),

    // -- 反馈/Spinner/杂项 ---------------------------------------------------------

    feedbackSurveyRate: () => N().min(0).max(1).optional().describe("Probability (0–1) that the session quality survey appears when eligible. 0.05 is a reasonable starting point."),
    feedbackDrafts: () => z.enum(["notify", "quiet", "off"]).optional().describe(
      'Model-drafted feedback (the SendFeedback tool). "notify" (default) shows a one-line notice when a draft is queued; "quiet" shows only the footer counter; "off" disables the tool entirely so drafts are never queued.',
    ),
    spinnerTipsEnabled: () => B().optional().describe("Whether to show tips in the spinner"),
    spinnerVerbs: () => z.object({ mode: z.enum(["append", "replace"]), verbs: z.array(S()) }).optional().describe('Customize spinner verbs. mode: "append" adds verbs to defaults, "replace" uses only your verbs.'),
    spinnerTipsOverride: () => z.object({
      excludeDefault: z.boolean().optional().catch(undefined),
      tips: z.unknown().optional(),
      tipsFile: S().optional().catch(undefined).describe(
        "Absolute or ~/ local path to a JSON file holding an array of tips (same shapes as `tips`); honored from user, --settings and on-disk managed settings only. Read once per CLI process (restart to pick up edits).",
      ),
      label: S().optional().catch(undefined).describe('Prefix shown before your tips in the spinner (default "Tip")'),
    }).passthrough().optional().catch(undefined).describe(
      "Add your organization's own tips to the spinner tip rotation.", // [原文 100536]
    ),
    syntaxHighlightingDisabled: () => B().optional().describe("Whether to disable syntax highlighting in diffs"),
    spellcheck: () => z.object({
      enabled: B().optional().catch(undefined).describe("Turn on spell checking of the prompt input (default: false)"),
      checker: S().optional().catch(undefined).describe("Which spell checker to run"),
      language: S().optional().catch(undefined).describe("Dictionary to use"),
      color: S().optional().catch(undefined).describe("Color of misspelled words"),
    }).passthrough().optional().catch(undefined).describe(
      "Underline misspelled words in the prompt input as you type", // [原文 100577]
    ),
    terminalTitleFromRename: () => B().optional().describe("Whether /rename updates the terminal tab title (defaults to true)."),
    promptCacheTtl: () => z.enum(["5m", "1h"]).optional().catch(undefined).describe(
      'Prompt cache TTL for the main conversation: "5m" or "1h". Unset = automatic. The CLAUDE_CODE_PROMPT_CACHE_TTL environment variable takes precedence.', // [原文 100590]
    ),
    subagentPromptCacheTtl: () => z.enum(["5m", "1h"]).optional().catch(undefined).describe(
      'Prompt cache TTL for everything outside the main conversation. Unset = automatic. The CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL environment variable takes precedence.', // [原文 100598]
    ),
    alwaysThinkingEnabled: () => B().optional().describe(
      "When false, thinking is disabled. When absent or true, thinking is enabled automatically for supported models.",
    ),
    effortLevel: () => z.enum(["low", "medium", "high", "xhigh"]).optional().catch(undefined).describe("Persisted effort level for supported models."),
    maxEffortLevel: () => z.enum(["low", "medium", "high", "xhigh"]).optional().catch(undefined).describe(
      "Maximum effort level. Anything above it is clamped to it. Combines with an organization's per-model effort cap by taking the lower of the two.", // [原文 100616]
    ),
    modelSettings: () => z.preprocess(
      (value) => (typeof value === "object" && value !== null && !Array.isArray(value) ? filterPrototypeKeys(value as Record<string, unknown>) : value),
      z.record(S(), z.object({
        effortLevel: z.enum(["low", "medium", "high", "xhigh"]).optional().catch(undefined).describe("Persisted effort level for this model."),
        maxEffortLevel: z.enum(["low", "medium", "high", "xhigh"]).optional().catch(undefined).describe("Maximum effort level for this model."),
        autoCompactWindow: z.union([z.literal("auto"), z.number().int().min(100000).max(1000000)]).describe("Auto-compact window for this model."),
      }).passthrough().optional().catch(undefined)),
    ).optional().catch(undefined).describe("Per-model settings keyed by canonical model name."),
    ultracode: () => B().optional().catch(undefined).describe(
      "Enable ultracode for the session: standing dynamic-workflow orchestration at any effort level. Session-scoped.", // [原文 100654]
    ),
    autoCompactWindow: () => autoCompactWindowSchema().describe("Auto-compact window size"),
    advisorModel: () => S().optional().describe("Advisor model for the server-side advisor tool."),
    fastMode: () => B().optional().describe("When true, fast mode is enabled. When absent or false, fast mode is off."),
    fastModePerSessionOptIn: () => B().optional().describe("When true, fast mode does not persist across sessions. Each session starts with fast mode off."),
    promptSuggestionEnabled: () => B().optional().describe("When false, prompt suggestions are disabled. When absent or true, prompt suggestions are enabled."),
    emojiCompletionEnabled: () => B().optional().describe(
      "When false, the :emoji: shortcode typeahead (the suggestion popup and the :name: inline replacement) is disabled. When absent or true, it is enabled.",
    ),
    awaySummaryEnabled: () => B().optional().describe(
      "@internal When false, the session recap (shown when you return after being away for 5+ minutes) is disabled. When absent or true, recap is enabled.", // [原文 100681]
    ),
    responseComparisonEnabled: () => B().optional().describe(
      "@internal Set to false to stop Claude Code from showing two answers to one message and asking which is better.", // [原文 100687]
    ),
    showClearContextOnPlanAccept: () => B().optional().describe('When true, the plan-approval dialog offers a "clear context" option. Defaults to false.'),
    askUserQuestionTimeout: () => z.enum(["60s", "5m", "10m", "never"]).optional().catch(undefined).describe(
      "Idle time before Claude's questions auto-continue with any answers selected so far. Defaults to never.", // [原文 100698]
    ),
    dialogExpiry: () => z.enum(["60s", "5m", "10m", "never"]).optional().catch(undefined).describe(
      "Max time a permission/user dialog forwarded to a remote client stays parked awaiting an answer. Defaults to 5m. Read from trusted sources only.", // [原文 100707]
    ),
    agent: () => S().optional().describe(
      "Name of an agent (built-in or custom) to use for the main thread. Applies the agent's system prompt, tool restrictions, and model.",
    ),
    modelProposedGoals: () => z.enum(CHECK_FREQUENCY_MODES as never).optional().catch(undefined).describe(
      "@internal Controls the ProposeGoal tool (model-proposed session goals). Read from trusted sources only.", // [原文 100720]
    ),
    companyAnnouncements: () => z.array(S()).optional().describe(
      "Company announcements to display at startup (one will be randomly selected if multiple are provided)",
    ),
    pluginConfigs: () => z.record(S(), z.union([
      z.object({
        mcpServers: z.record(S(), z.record(S(), z.union([S(), N(), B(), z.array(S())]))).optional().describe("User configuration values for MCP servers keyed by server name"),
        options: z.record(S(), z.union([S(), N(), B(), z.array(S())])).optional().describe("Non-sensitive option values from plugin manifest userConfig, keyed by option name."),
      }),
      z.unknown(), // zBe() channel configs
    ])).optional().describe("Per-plugin configuration including MCP server user configs, keyed by plugin ID (plugin@marketplace format)"),
    remote: () => z.object({
      defaultEnvironmentId: S().optional().describe("Default environment ID to use for cloud sessions"),
    }).optional().describe("Cloud session configuration"),
    autoUpdatesChannel: () => z.enum(["latest", "stable", "rc"]).optional().describe("Release channel for auto-updates (latest or stable)"),
    minimumVersion: () => S().optional().describe("Minimum version to stay on - prevents downgrades when switching to stable channel"),
    requiredMinimumVersion: () => S().optional().describe(
      "Minimum Claude Code version required to start. If the running version is older, Claude Code exits at startup with instructions to update. Only enforced from managed (policy) settings.",
    ),
    requiredMaximumVersion: () => S().optional().describe(
      "Maximum Claude Code version allowed to start. If the running version is newer, Claude Code exits at startup with instructions to install an approved version. Only enforced from managed (policy) settings.",
    ),
    plansDirectory: () => S().optional().describe("Custom directory for plan files, relative to project root. If not set, defaults to ~/.claude/plans/"),
    tui: () => z.enum(["default", "fullscreen"]).optional().describe(
      'Terminal UI renderer. "fullscreen" uses the flicker-free alt-screen renderer with virtualized scrollback. "default" uses the classic main-screen renderer.',
    ),
    voice: () => z.object({
      enabled: B().optional(),
      mode: z.enum(["hold", "tap"]).optional().describe("'hold' (default): hold to talk. 'tap': tap to start, tap to stop+submit."),
      autoSubmit: B().optional().describe("Submit the prompt when hold-to-talk is released (hold mode only)"),
    }).optional().describe("Voice mode settings (hold-to-talk / tap-to-toggle dictation)"),
    channelsEnabled: () => B().optional().describe(
      "Managed-org opt-in for channel notifications. Set true to allow; users then select servers via --channels.", // [原文 100795]
    ),
    allowedChannelPlugins: () => z.array(z.unknown()).optional().describe(
      "Managed-org allowlist of channel plugins. Requires channelsEnabled: true.", // [原文 100801]
    ),
    doneMeansMerged: () => B().optional().describe(
      "@internal When true, Claude keeps working until the PR is ready for you to merge.", // [原文 100823]
    ),
    totalTokensReminder: () => z.enum(["off", "infinite", "fixed", "countdown", "padded-countdown"]).optional().describe(
      "@internal Emit a <total_tokens>N tokens left</total_tokens> block in the system prompt. Defaults to padded-countdown.", // [原文 100829]
    ),
    totalTokensReminderBudget: () => N().int().positive().optional().describe(
      "@internal Starting budget (tokens) for totalTokensReminder 'padded-countdown' mode. Defaults to 15000000.", // [原文 100839]
    ),
    totalTokensReminderAfterUserTurn: () => B().optional().describe(
      "@internal When true, emit the totalTokensReminder block after each regular user prompt.", // [原文 100845]
    ),
    autoMemoryEnabled: () => B().optional().describe("Enable auto-memory for this project."),
    autoMemoryDirectory: () => S().optional().describe(
      "Custom directory path for auto-memory storage. Ignored if set in projectSettings for security.", // [原文 100857]
    ),
    autoDreamEnabled: () => B().optional().describe("Enable background memory consolidation (auto-dream)."),
    showThinkingSummaries: () => B().optional().describe(
      "Request API-side thinking summaries and show them in the conversation and in the transcript view.", // [原文 100868]
    ),
    skipDangerousModePermissionPrompt: () => B().optional().describe("Whether the user has accepted the bypass permissions mode dialog"),
    skipWorkflowUsageWarning: () => B().optional().describe(
      "@internal Whether the user has accepted the multi-agent workflow usage warning.", // [原文 100876]
    ),
    disableAutoMode: () => z.enum(["disable"]).optional().describe("Disable auto mode"),
    remoteTools: () => z.object({
      allowUnattendedServing: B().optional().describe(
        "@internal When false in managed or user settings, a cloud session in auto mode may not run commands on this computer without a person approving each one. Default: true.", // [原文 100884]
      ),
    }).optional().describe("@internal How this computer serves tool calls to cloud sessions"),
    sshConfigs: () => z.array(z.object({
      id: S().describe("Unique identifier for this SSH config."),
      name: S().describe("Display name for the SSH connection"),
      sshHost: S().describe('SSH host in format "user@hostname" or "hostname", or a host alias from ~/.ssh/config'),
      sshPort: N().int().optional().describe("SSH port (default: 22)"),
      sshIdentityFile: S().optional().describe("Path to SSH identity file (private key)"),
      startDirectory: S().optional().describe("Default working directory on the remote host."),
    })).optional().describe(
      "SSH connection configurations for remote environments.", // [原文 100906]
    ),
    sshHostCommands: () => z.unknown().optional().describe(
      "SSH connections in Claude Desktop whose host comes from a command. Desktop reads this key only from user settings and from this computer's managed settings.", // [原文 100913]
    ),
    claudeMd: () => S().optional().describe("CLAUDE.md-style instructions injected as organization-managed memory. Only honored from managed/policy settings."),
    claudeMdExcludes: () => z.array(S()).optional().describe(
      'Glob patterns or absolute paths of CLAUDE.md files to exclude from loading.', // [原文 100925]
    ),
    pluginTrustMessage: () => S().optional().describe(
      'Custom message to append to the plugin trust warning shown before installation. Only read from policy settings.', // [原文 100931]
    ),
    keybindingFlavor: () => z.enum(["classic", "readline"]).optional().catch(undefined).describe(
      "Deprecated: no longer has any effect.",
    ),
    vimInsertModeRemaps: () => z.record(S(), z.unknown()).optional().catch(undefined).describe(
      'Vim INSERT-mode key-sequence remaps, e.g. {"jj": "<Esc>"}.', // [原文 100960]
    ),

    // -- 远程控制（用户指示暂缓但保留字段名） -----------------------------------

    remoteControlAtStartup: () => B().optional().describe("Start Remote Control bridge automatically each session"),
    remoteControl: () => z.object({
      shareHostProfile: z.enum(["off", "basic", "full"]).optional().catch(undefined).describe(
        "@internal What a Remote Control environment reports about this machine when it registers.", // [原文 101015]
      ),
    }).optional().describe("@internal Remote Control (`claude remote-control`) options"),
    isolatePeerMachines: () => B().optional().describe(
      "Require explicit approval before SendMessage can reach a peer session on another machine via Remote Control",
    ),
    daemonColdStart: () => z.enum(["transient", "ask"]).optional().describe(
      "When no background service is running: 'transient' spawns one for this login session; 'ask' offers to install it persistently", // [原文 101030]
    ),
    crossSessionInbound: () => z.enum(["accept", "hold", "refuse"]).optional().catch(undefined).describe(
      "Inbound cross-session peer messages. An explicit value always wins.", // [原文 101037]
    ),
    autoUploadSessions: () => B().optional().describe("Mirror local sessions to claude.ai as view-only (no remote control)"),
    inputNeededNotifEnabled: () => B().optional().describe("Push to mobile when a permission prompt or question is waiting"),
    agentPushNotifEnabled: () => B().optional().describe("Allow Claude to push proactive mobile notifications"),
  };
}

// ---------------------------------------------------------------------------
// 工厂消费者（原始 ZWn @101047）
// ---------------------------------------------------------------------------

/** `ZWn`：用工厂产出构建完整 settings zod object */
export function buildSettingsZodObject(
  dynamicModes: string[] = [],
  options: { strictPolicyHelperKeys?: boolean } = {},
): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const factory = buildSettingsSchema(dynamicModes, options);
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const [fieldName, schemaFactory] of Object.entries(factory)) {
    shape[fieldName] = schemaFactory();
  }
  return z.object(shape) as z.ZodObject<Record<string, z.ZodTypeAny>>;
}

// `API_PROVIDERS` 引用（从 mcpServerSchema 导入供 allowedProviders 使用）
import { API_PROVIDERS } from "./mcpServerSchema";
// `isKnownProvider` 同理
import { isKnownProvider } from "./mcpServerSchema";
