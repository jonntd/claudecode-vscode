/**
 * pluginSchemas —— 插件 manifest 与 marketplace source zod schema
 * （原始符号: bundle.pretty.js 97710-99000 的 `Q1/mZ/ea/Gto/Gze/Wze/Kze/hZ/gZ/qze/Vze/Zze/Xze/oMe/l4n` + `sGe/yZ/PLe/uGe/L4n` 等）。
 *
 * 插件 manifest（`ea`）字段：
 *   $schema/name/displayName/version/description/author/homepage/repository/
 *   license/keywords/defaultEnabled/dependencies/metadata
 *
 * 扩展 schema（每个都是 `{ key: pathOrArrayOrRecord }` 形态）：
 *   hooks(Gto) / commands(Gze) / agents(Wze) / skills(Kze) / outputStyles(hZ) /
 *   themes(gZ) / workflows(qze) / mcpServers(Vze) / userConfig(Zze) / channels(Xze) /
 *   lsp(oMe) / monitors(l4n) / syntaxHighlighting(s4n)
 *
 * marketplace source（`sGe(e)`）9 种 source 类型 + 内联 settings + 5 种插件条目来源：
 *   github/git/npm/file/directory/skills-dir/hostPattern/pathPattern/settings
 *   插件条目来源：path/npm/url/github/git-subdir/archive
 *
 * 可观察字符串（错误文案、describe() 描述）逐字一致。
 */

import { z } from "zod";

// ---------------------------------------------------------------------------
// 插件名 schema（原始 Q1）
// ---------------------------------------------------------------------------

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/;

/** `Q1`：插件名（min 1 / 无空格 / 无控制字符） */
export const pluginNameSchema = () =>
  z.string()
    .min(1, "Plugin name cannot be empty")
    .refine((name) => !name.includes(" "), {
      message: 'Plugin name cannot contain spaces. Use kebab-case (e.g., "my-plugin")',
    })
    .refine((name) => !CONTROL_CHAR_RE.test(name), {
      message: "Plugin name cannot contain control or bidirectional-formatting characters",
    });

/** `mZ`：作者 schema */
export const authorSchema = () =>
  z.object({
    name: z.string().min(1, "Author name cannot be empty").describe("Display name of the plugin author or organization"),
    email: z.string().optional().describe("Contact email for support or feedback"),
    url: z.string().optional().describe("Website, GitHub profile, or organization URL"),
  });

// ---------------------------------------------------------------------------
// 插件 manifest（原始 ea）
// ---------------------------------------------------------------------------

/** `ea`：完整插件 manifest schema */
export const pluginManifestSchema = () =>
  z.object({
    $schema: z.string().optional().describe("JSON Schema reference for editor autocomplete/validation; ignored at load time"),
    name: pluginNameSchema().describe("Unique identifier for the plugin, used for namespacing (prefer kebab-case)"),
    displayName: z.string().optional().describe(
      'Human-readable name shown in UI (e.g., "GitHub Utils"). Falls back to `name` when omitted. Unlike `name`, may contain spaces and any casing; not used for namespacing or lookup.',
    ),
    version: z.string().optional().describe("Semantic version (e.g., 1.2.3) following semver.org specification"),
    description: z.string().optional().describe("Brief, user-facing explanation of what the plugin provides"),
    author: authorSchema().optional().describe("Information about the plugin creator or maintainer"),
    homepage: z.string().url().optional().describe("Plugin homepage or documentation URL"),
    repository: z.string().optional().describe("Source code repository URL"),
    license: z.string().optional().describe("SPDX license identifier (e.g., MIT, Apache-2.0)"),
    keywords: z.array(z.string()).optional().describe("Tags for plugin discovery and categorization"),
    defaultEnabled: z.boolean().optional().describe(
      "Whether the plugin starts enabled when the user has no explicit enabled/disabled setting for it (default: true). Explicit enabledPlugins values always win, and a plugin required by an enabled dependent is enabled regardless of this value.",
    ),
    dependencies: z.array(z.string()).optional().describe(
      `Plugins that must be enabled for this plugin to function. Bare names (no "@marketplace") are resolved against the declaring plugin's own marketplace.`,
    ),
    metadata: z.record(z.string(), z.any()).optional().describe(
      "Free-form metadata for the plugin author's own use (e.g. entitlement or catalog fields). Preserved on the parsed manifest but not read by Claude Code.",
    ),
  });

// ---------------------------------------------------------------------------
// 扩展 schema（每个都是 `{ key: pathOrArrayOrRecord }` 形态，逐字 describe）
// ---------------------------------------------------------------------------

/** `Gto`：hooks.json schema */
export const hooksJsonSchema = () =>
  z.object({
    $schema: z.string().optional().catch(undefined).describe("JSON Schema reference for editor autocomplete/validation; ignored at load time"),
    description: z.string().optional().describe("Brief, user-facing explanation of what these hooks provide"),
    hooks: z.unknown().optional().describe("The hooks provided by the plugin, in the same format as the one used for settings"),
    modules: z.array(z.string()).max(1, { message: "hooks.json `modules` names one hooks module per plugin; a second entry is refused" }).optional().describe(
      `The hooks module: one path, relative to this hooks.json, of a module exporting register(on). The module, and every file it imports from the plugin, is named like code (.ts, .tsx, .jsx, .js, .mjs, .cts or .mts; a file named otherwise is not loaded) and is an ES module whatever its suffix. What it hooks and calls is read from its source before it loads; \`claude plugin validate\` shows the result.`,
    ),
    surface: z.never().optional(),
  }).refine((data) => data.hooks !== undefined || (data.modules?.length ?? 0) > 0, {
    message: "hooks.json must have `hooks` (the hook matchers) or `modules` (hooks modules), or both",
  });

/** `Gze`：commands 扩展 */
export const commandsExtensionSchema = () =>
  z.object({
    commands: z.union([
      z.string().describe(
        "Path to a command file or skill directory, relative to the plugin root. When set, the commands/ directory is not auto-loaded — list its files here if you want both.",
      ),
      z.array(z.string()).describe(
        "List of command file or skill directory paths. When set, the commands/ directory is not auto-loaded.",
      ),
      z.record(z.string(), z.object({
        source: z.string().optional().describe("Path to command markdown file, relative to plugin root"),
        content: z.string().optional().describe("Inline markdown content for the command"),
        description: z.string().optional().describe("Command description override"),
        argumentHint: z.string().optional().describe('Hint for command arguments (e.g., "[file]")'),
        model: z.string().optional().describe("Default model for this command"),
        allowedTools: z.array(z.string()).optional().describe("Tools allowed when command runs"),
      }).refine((data) => (data.source && !data.content) || (!data.source && data.content), {
        message: 'Command must have either "source" (file path) or "content" (inline markdown), but not both',
      })).describe(
        'Object mapping of command names to their metadata and source files. Command name becomes the slash command name (e.g., "about" → "/plugin:about")',
      ),
    ]),
  });

/** `Wze`：agents 扩展 */
export const agentsExtensionSchema = () =>
  z.object({
    agents: z.union([
      z.string(),
      z.array(z.string()),
    ]),
  });

/** `Kze`：skills 扩展 */
export const skillsExtensionSchema = () =>
  z.object({
    skills: z.union([z.string(), z.array(z.string())]),
  });

/** `hZ`：output styles 扩展 */
export const outputStylesExtensionSchema = () =>
  z.object({
    outputStyles: z.union([z.string(), z.array(z.string())]),
  });

/** `gZ`：themes 扩展 */
export const themesExtensionSchema = () =>
  z.object({
    themes: z.union([z.string(), z.array(z.string())]),
  });

/** `qze`：workflows 扩展 */
export const workflowsExtensionSchema = () =>
  z.object({
    workflows: z.union([z.string(), z.array(z.string())]).optional(),
  });

/** `Vze`：MCP servers 扩展 */
export const mcpServersExtensionSchema = () =>
  z.object({
    mcpServers: z.union([z.string(), z.string(), z.record(z.string(), z.string()), z.array(z.union([z.string(), z.record(z.string(), z.string())]))]),
  });

/** `Yze`：user config field schema（含 superRefine options 校验） */
export const userConfigFieldSchema = () =>
  z.object({
    type: z.enum(["string", "number", "boolean", "directory", "file"]).describe("Type of the configuration value"),
    title: z.string().describe("Human-readable label shown in the config dialog"),
    description: z.string().describe("Help text shown beneath the field in the config dialog"),
    required: z.boolean().optional().describe("If true, validation fails when this field is empty"),
    default: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional().describe("Default value used when the user provides nothing"),
    multiple: z.boolean().optional().describe("For string type: allow an array of strings"),
    sensitive: z.boolean().optional().describe(
      "If true, masks dialog input and stores value in secure storage (keychain/credentials file) instead of settings.json",
    ),
    min: z.number().optional().describe("Minimum value (number type only)"),
    max: z.number().optional().describe("Maximum value (number type only)"),
    options: z.array(
      z.string().min(1, "An option cannot be empty").max(64, "An option can be at most 64 characters")
        .refine((opt) => !CONTROL_CHAR_RE.test(opt), { message: "An option cannot contain control, invisible or bidirectional-formatting characters" })
        .refine((opt) => opt.trim() === opt, { message: "An option cannot start or end with a space" }),
    ).min(1, "options needs at least one value")
      .refine((opts) => new Set(opts.map((opt) => opt.toLowerCase())).size === opts.length, { message: "options cannot repeat a value (in any letter case)" })
      .optional().describe(
        "For string type: the only values the field takes. /config shows the field as a picker over them, and a stored value outside them counts as unset",
      ),
  }).strict().superRefine((data, ctx) => {
    if (data.options === undefined) return;
    if (data.type !== "string" || data.multiple === true || data.sensitive === true) {
      ctx.addIssue({ code: "custom", path: ["options"], message: 'options is only for a field of type "string" that is neither multiple nor sensitive' });
      return;
    }
    if (data.default === undefined) {
      if (data.required !== true) {
        ctx.addIssue({ code: "custom", path: ["default"], message: "a field with options needs a default among them, or required: true" });
      }
      return;
    }
    if (typeof data.default !== "string" || !data.options.includes(data.default)) {
      ctx.addIssue({ code: "custom", path: ["default"], message: `default must be one of the options: ${data.options.join(", ")}` });
    }
  });

/** `Zze`：user config 扩展 */
export const userConfigExtensionSchema = () =>
  z.object({
    userConfig: z.record(
      z.string().regex(/^[A-Za-z_]\w*$/, "Option keys must be valid identifiers (letters, digits, underscore; no leading digit) — they become CLAUDE_PLUGIN_OPTION_<KEY> env vars in hooks"),
      userConfigFieldSchema(),
    ).optional().describe(
      "User-configurable values this plugin needs. Prompted at enable time. Non-sensitive values saved to settings.json; sensitive values to secure storage. Available as ${user_config.KEY} in MCP/LSP server config, hook commands, and (non-sensitive only) skill/agent content. Keep sensitive value counts small.",
    ),
  });

/** `Xze`：channels 扩展 */
export const channelsExtensionSchema = () =>
  z.object({
    channels: z.array(
      z.object({
        server: z.string().min(1).describe("Name of the MCP server this channel binds to. Must match a key in this plugin's mcpServers."),
        displayName: z.string().optional().describe(
          'Human-readable name shown in the config dialog title (e.g., "Telegram"). Defaults to the server name.',
        ),
        userConfig: z.record(z.string(), userConfigFieldSchema()).optional().describe(
          "Fields to prompt the user for when enabling this plugin in assistant mode. Saved values are substituted into ${user_config.KEY} references in the mcpServers env.",
        ),
      }).strict(),
    ).describe(
      "Channels this plugin provides. Each entry declares an MCP server as a message channel and optionally specifies user configuration to prompt for at enable time.",
    ),
  });

/** `oMe`：LSP 服务器 schema */
export const lspServerSchema = () =>
  z.object({
    command: z.string().min(1).refine(
      (cmd) => !cmd.includes(" ") || cmd.startsWith("/"),
      { message: "Command should not contain spaces. Use args array for arguments." },
    ).describe('Command to execute the LSP server (e.g., "typescript-language-server")'),
    args: z.array(z.string().min(1)).optional().describe("Command-line arguments to pass to the server"),
    extensionToLanguage: z.record(
      z.string().min(2).refine((ext) => ext.startsWith("."), { message: 'File extensions must start with dot (e.g., ".ts", not "ts")' }),
      z.string().min(1),
    ).refine((mapping) => Object.keys(mapping).length > 0, { message: "extensionToLanguage must have at least one mapping" }).describe(
      "Mapping from file extension to LSP language ID. File extensions and languages are derived from this mapping.",
    ),
    transport: z.enum(["stdio", "socket"]).default("stdio").describe("Communication transport mechanism"),
    env: z.record(z.string(), z.string()).optional().describe("Environment variables to set when starting the server"),
    initializationOptions: z.unknown().optional().describe("Initialization options passed to the server during initialization"),
    settings: z.unknown().optional().describe("Settings passed to the server via workspace/didChangeConfiguration"),
    workspaceFolder: z.string().optional().describe("Workspace folder path to use for the server"),
    startupTimeout: z.number().int().positive().optional().describe("Maximum time to wait for server startup (milliseconds)"),
    shutdownTimeout: z.number().int().positive().optional().describe("Maximum time to wait for graceful shutdown (milliseconds)"),
    requestTimeout: z.number().int().positive().max(2147483647).optional().describe("Maximum time to wait for the server to answer a request (milliseconds). Defaults to 60000."),
    restartOnCrash: z.boolean().optional().describe("Whether to restart the server if it crashes"),
    maxRestarts: z.number().int().nonnegative().optional().describe("Maximum number of restart attempts before giving up"),
    diagnostics: z.boolean().optional().describe(
      "Whether to push publishDiagnostics into the agent context after edits. Set to false to keep LSP navigation (goToDefinition, hover, etc.) but suppress automatic diagnostic injection. Defaults to true.",
    ),
  });

/** `l4n`：后台监视器 schema */
export const monitorSchema = () =>
  z.object({
    name: z.string().min(1).describe(
      "Identifier for this monitor, unique within the plugin. Used to dedupe so re-arming (plugin reload, repeat skill invoke) does not spawn duplicates.",
    ),
    command: z.string().min(1).describe(
      'Shell command to run as a persistent background monitor. Each stdout line is delivered to the model as a <task_notification> event; the process runs for the session lifetime. ${CLAUDE_PLUGIN_ROOT}, ${CLAUDE_PLUGIN_DATA}, ${CLAUDE_PROJECT_DIR}, ${user_config.*}, and ${ENV_VAR} are substituted. Runs in the session cwd (the named --project-config-root when a host set one) — prefix with `cd "${CLAUDE_PLUGIN_ROOT}" && ` if the script needs its own directory.',
    ),
    description: z.string().min(1).describe(
      "Short human-readable description of what is being monitored (shown in task panel and notification summary).",
    ),
    when: z.union([
      z.literal("always"),
      z.string().startsWith("on-skill-invoke:").refine((val) => val.length > 16, { message: "on-skill-invoke: must specify a skill name" }),
    ]).default("always").describe(
      'Arm trigger. "always" arms at session start and on plugin reload. "on-skill-invoke:<skill>" arms the first time that skill is dispatched (via Skill tool or slash command).',
    ),
  });

// ---------------------------------------------------------------------------
// marketplace source schema（原始 sGe(bool)）
// ---------------------------------------------------------------------------

const COMMIT_SHA_RE = /^[a-f0-9]{40}$/; // qq
const SHA256_RE = /^[0-9a-fA-F]{64}$/; // cGe

/** `qq`：40 位 git commit SHA */
export const commitShaSchema = () => z.string().length(40).regex(/^[a-f0-9]{40}$/, "Must be a full 40-character lowercase git commit SHA");

/** `sGe(strict)`：marketplace source schema（9 种 source 类型 + 内联 settings） */
export function marketplaceSourceSchema(isPolicy: boolean) {
  return z.union([
    // directory
    z.object({ source: z.literal("directory"), path: z.string().describe("Local directory containing .claude-plugin/marketplace.json") }),
    // github
    z.object({
      source: z.literal("github"),
      repo: z.string().describe(
        'GitHub repository in owner/repo format. ONLY in the managed-settings policy lists (strictKnownMarketplaces / blockedMarketplaces) the owner-wildcard form "owner/*" matches every repository under exactly that owner. Everywhere else (marketplace add, extraKnownMarketplaces, known_marketplaces.json) the value must name a single repository — a wildcard is taken literally and fails to clone.',
      ),
      ref: z.string().optional().describe('Git branch or tag to use (e.g., "main", "v1.0.0"). Defaults to repository default branch.'),
      path: z.string().optional().describe("Path to marketplace.json within repo (defaults to .claude-plugin/marketplace.json)"),
      sparsePaths: z.array(z.string()).optional().describe(
        'Directories to include via git sparse-checkout (cone mode). Use for monorepos where the marketplace lives in a subdirectory. Example: [".claude-plugin", "plugins"]. If omitted, the full repository is cloned.',
      ),
      skipLfs: z.boolean().optional().describe(
        "Has no effect; accepted so existing settings keep working. Claude Code's own git never downloads Git LFS content: LFS-tracked files in the marketplace repository are checked out as pointer files whether or not this is set, and adding or updating the marketplace says how many were. To fetch their content, run `git lfs pull` in the marketplace's checkout under ~/.claude/plugins/marketplaces/.",
      ),
    }),
    // git
    z.object({
      source: z.literal("git"),
      url: z.string().describe("Full git repository URL"),
      ref: z.string().optional().describe('Git branch or tag to use (e.g., "main", "v1.0.0"). Defaults to repository default branch.'),
      path: z.string().optional().describe("Path to marketplace.json within repo (defaults to .claude-plugin/marketplace.json)"),
      sparsePaths: z.array(z.string()).optional(),
      skipLfs: z.boolean().optional(),
    }),
    // npm
    z.object({
      source: z.literal("npm"),
      package: z.string().describe(
        'npm package containing marketplace.json (e.g. "@acme/claude-marketplace"). In strictKnownMarketplaces / blockedMarketplaces an entry also governs plugins installed straight from the npm marketplace (`<package>@npm`): an exact package name matches that package, and "@acme/*" matches every package under the scope.',
      ),
      version: z.string().optional().describe('Version or range to fetch (e.g. "1.4.0", "^1.4"); defaults to the latest dist-tag'),
      registry: z.string().url().refine((url) => url.startsWith("http"), "Registry must be an http(s) URL").optional().describe(
        `Registry URL. When adding a marketplace: a one-off registry override (otherwise your npm configuration decides). In a policy entry: the origin and path prefix the package's RESOLVED tarball URL must fall under (e.g. "https://npm.example.com/api/npm/internal/"); under allowManagedPermissionRulesOnly, an npm marketplace keeps plugin allowed-tools only when both the entry and the registration pin this same registry.`,
      ),
    }),
    // file
    z.object({ source: z.literal("file"), path: z.string().describe("Local file path to marketplace.json") }),
    // skills-dir sentinel
    z.object({ source: z.literal("skills-dir") }).describe(
      "Policy-list sentinel for the ~/.claude/skills/ auto-load (@skills-dir plugins). In strictKnownMarketplaces: opt the scan back IN (by default any allowlist blocks it). In blockedMarketplaces: turn the scan OFF without otherwise restricting marketplaces. Only meaningful in those two managed-settings lists (areLocalPluginDirsAllowedByPolicy); known_marketplaces.json / marketplace add etc. ignore it.",
    ),
    // hostPattern
    z.object({
      source: z.literal("hostPattern"),
      hostPattern: z.string().describe(
        'Regex pattern to match the host/domain extracted from any marketplace source type. For github sources, matches against github.com. For git sources (SSH or HTTPS), extracts the hostname from the URL. Use in strictKnownMarketplaces to allow all marketplaces from a specific host (e.g., "^github\\.mycompany\\.com$").',
      ),
    }),
    // pathPattern
    z.object({
      source: z.literal("pathPattern"),
      pathPattern: z.string().describe(
        'Regex pattern matched against the .path field of file and directory sources. Use in strictKnownMarketplaces to allow filesystem-based marketplaces alongside hostPattern restrictions for network sources. Use ".*" to allow all filesystem paths, or a narrower pattern (e.g., "^/opt/approved/") to restrict to specific directories.',
      ),
    }),
    // settings（内联 manifest）
    z.object({
      source: z.literal("settings"),
      name: isPolicy
        ? z.string().describe(
            "Marketplace name, as stored in known_marketplaces.json. A reserved name is refused per entry at load (revalidateReservedNameEntry); a look-alike name is judged when that marketplace's own catalog is parsed (catalogNameSchemaFor).",
          )
        : z.string().refine((name) => !RESERVED_MARKETPLACE_NAMES.has(name.toLowerCase()), {
            message:
              "Reserved marketplace names cannot be used with settings sources. validateOfficialNameSource only accepts github/git sources from anthropics/* for these names; a settings source would be rejected after loadAndCacheMarketplace has already written to disk with cleanupNeeded=false.",
          }).describe(
            "Marketplace name. Must match the extraKnownMarketplaces key (enforced); the synthetic manifest is written under this name. Same validation as PluginMarketplaceSchema plus reserved-name rejection — validateOfficialNameSource runs after the disk write, too late to clean up.",
          ),
      plugins: z.array(z.unknown()).describe("Plugin entries declared inline in settings.json"),
      owner: authorSchema().optional(),
    }).describe(
      "Inline marketplace manifest defined directly in settings.json. The reconciler writes a synthetic marketplace.json to the cache; diffMarketplaces detects edits via isEqual on the stored source (the plugins array is inside this object, so edits surface as sourceChanged).",
    ),
  ] as never) as z.ZodTypeAny;
}

/** 保留市场名（原始 dZ，从 117694 区域） */
const RESERVED_MARKETPLACE_NAMES = new Set([
  "claude-plugins-official",
  "anthropic-marketplace",
  "anthropic-plugin-directory",
  "claude-for-legal",
  "anthropic-skills",
]);

// ---------------------------------------------------------------------------
// 插件条目来源（原始 uGe：path/npm/url/github/git-subdir/archive）
// ---------------------------------------------------------------------------

/** `uGe`：插件条目来源 union（6 种） */
export const pluginEntrySourceSchema = () =>
  z.union([
    // path
    z.preprocess(
      (value) => (value === "." ? "./" : value),
      z.string().describe(
        "Path to the plugin root, relative to the marketplace root (the directory containing .claude-plugin/, not .claude-plugin/ itself)",
      ),
    ),
    // npm
    z.object({
      source: z.literal("npm"),
      package: z.string().describe("Package name (or url, or local path, or anything else that can be passed to `npm` as a package)"),
      version: z.string().optional().describe("Specific version or version range (e.g., ^1.0.0, ~2.1.0)"),
      registry: z.string().url().refine((url) => url.startsWith("http"), "Registry must be an http(s) URL").optional().describe("Custom NPM registry URL (defaults to using system default, likely npmjs.org)"),
    }).describe("NPM package as plugin source"),
    // url
    z.object({
      source: z.literal("url"),
      url: z.string().describe("Full git repository URL (https:// or git@)"),
      ref: z.string().optional().describe('Git branch or tag to use (e.g., "main", "v1.0.0"). Defaults to repository default branch.'),
      sha: commitShaSchema().optional().describe("Specific commit SHA to use"),
    }),
    // github
    z.object({
      source: z.literal("github"),
      repo: z.string().describe("GitHub repository in owner/repo format"),
      ref: z.string().optional().describe('Git branch or tag to use (e.g., "main", "v1.0.0"). Defaults to repository default branch.'),
      sha: commitShaSchema().optional().describe("Specific commit SHA to use"),
    }),
    // git-subdir
    z.object({
      source: z.literal("git-subdir"),
      url: z.string().describe("Git repository: GitHub owner/repo shorthand, https://, or git@ URL"),
      path: z.string().min(1).describe(
        'Subdirectory within the repo containing the plugin (e.g., "tools/claude-plugin"). Checked out sparsely — over https or ssh as a partial clone (--filter=tree:0) — to minimize bandwidth for monorepos.',
      ),
      ref: z.string().optional().describe('Git branch or tag to use (e.g., "main", "v1.0.0"). Defaults to repository default branch.'),
    }),
    // archive
    z.object({
      source: z.literal("archive"),
      url: z.string().url().refine(
        (url) => {
          try {
            const parsed = new URL(url);
            return parsed.protocol === "https:" && !isLoopbackOrMetadataHost(parsed.hostname);
          } catch {
            return false;
          }
        },
        { message: "Archive URLs must use https:// and must not point at a loopback, link-local, or cloud-metadata host" },
      ).describe(
        "HTTPS URL of a zip archive containing the plugin. The plugin root (the directory holding .claude-plugin/) may be at the top of the archive or nested one directory deep — a single wrapping directory is stripped.",
      ),
      sha256: z.string().regex(/^[0-9a-fA-F]{64}$/, "Must be a 64-character hex SHA-256 digest").optional().describe(
        "SHA-256 digest of the archive. When set, every download is verified against it and the install is refused on mismatch. It also serves as the version identity when neither plugin.json nor the marketplace entry declares a `version`. Recommended. Note the update signal is the version string (plugin.json version, else the entry version, else this digest) — changing only the digest while a version is declared does not trigger an update.",
      ),
    }).describe(
      "Plugin distributed as a zip archive fetched over HTTPS — for hosting on any static file server or artifact repository (S3, GitLab, nginx) with no git or npm on the client. Authentication: the entry's own `headers` / `headersHelper` (bound to this URL), overlaid on the enclosing url-source marketplace's headers (static or `headersHelper`-minted) when the archive shares its origin.",
    ),
  ] as never) as z.ZodTypeAny;

/** `I4n`：archive URL 错误文案 */
export const ARCHIVE_URL_ERROR = "Archive URLs must use https:// and must not point at a loopback, link-local, or cloud-metadata host";

function isLoopbackOrMetadataHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  const metadataHosts = new Set(["metadata.google.internal", "metadata.goog", "metadata", "instance-data"]);
  return (
    metadataHosts.has(host) ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "0.0.0.0" ||
    host === "::" ||
    host === "::1" ||
    host.startsWith("127.") ||
    host.startsWith("169.254.") ||
    host.startsWith("::ffff:127.") ||
    host.startsWith("::ffff:169.254.") ||
    host.startsWith("fe80:")
  );
}
