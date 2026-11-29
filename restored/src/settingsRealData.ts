/**
 * settingsRealData —— settings 文件的真实读写（hooks 列表 + 权限规则）。
 *
 * 数据源（与 CLI 同布局）：
 *   policySettings   /Library/Application Support/ClaudeCode/managed-settings.json
 *   userSettings     ~/.claude/settings.json
 *   projectSettings  <cwd>/.claude/settings.json
 *   localSettings    <cwd>/.claude/settings.local.json
 *
 * 消费端形状契约（webview 逆向）：
 *   getHooksListing   → {listing:{hooks, events, eventCatalog, policy, errors}}
 *                       行形状 = 原版 PRn（event/matcher/source/sourceLabel/
 *                       sourceBadge/type/displayText/commandText/contentLabel +
 *                       if/timeout/statusMessage/once/async 派生），ORn 再补
 *                       sourceBadge/editable。editHook 编辑走 SDK（未接线）。
 *   list_permission_rules → {state:{rules, workspaceDirectories, errors}}，
 *                       规则行 = {rule, behavior, source, editability, description?}，
 *                       GAn 按 behavior 分桶（288500）。
 */

import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { sanitizeDeep } from "./cliRealData";

type SourceName = "policySettings" | "userSettings" | "projectSettings" | "localSettings";

interface SettingsSource {
  source: SourceName;
  file: string;
  settings: Record<string, unknown> | undefined;
  /** 文件存在但解析失败（errors 上报，其规则不生效） */
  unreadable?: true;
}

const HOOK_EVENT_CATALOG: Array<{ name: string; summary: string; supportsMatcher: boolean }> = [
  { name: "PreToolUse", summary: "Runs when a tool is about to be used", supportsMatcher: true },
  { name: "PostToolUse", summary: "Runs after a tool completes successfully", supportsMatcher: true },
  { name: "PostToolUseFailure", summary: "Runs after a tool fails", supportsMatcher: true },
  { name: "PostToolBatch", summary: "Runs after a batch of tool calls completes", supportsMatcher: true },
  { name: "Notification", summary: "Runs when Claude sends a notification", supportsMatcher: false },
  { name: "UserPromptSubmit", summary: "Runs when the user submits a prompt", supportsMatcher: false },
  { name: "UserPromptExpansion", summary: "Runs when a prompt expansion is applied", supportsMatcher: false },
  { name: "SessionStart", summary: "Runs when a session starts", supportsMatcher: false },
  { name: "SessionEnd", summary: "Runs when a session ends", supportsMatcher: false },
  { name: "Stop", summary: "Runs when the main agent finishes responding", supportsMatcher: false },
  { name: "StopFailure", summary: "Runs when the main agent response fails", supportsMatcher: false },
  { name: "SubagentStart", summary: "Runs when a subagent starts", supportsMatcher: false },
  { name: "SubagentStop", summary: "Runs when a subagent finishes", supportsMatcher: false },
  { name: "PreCompact", summary: "Runs before conversation compaction", supportsMatcher: false },
  { name: "PostCompact", summary: "Runs after conversation compaction", supportsMatcher: false },
  { name: "PreModelSwitch", summary: "Runs before the model switches", supportsMatcher: false },
  { name: "PostModelSwitch", summary: "Runs after the model switches", supportsMatcher: false },
  { name: "PermissionRequest", summary: "Runs when a permission is requested", supportsMatcher: true },
  { name: "PermissionDenied", summary: "Runs when a permission is denied", supportsMatcher: false },
  { name: "Setup", summary: "Runs on repository setup", supportsMatcher: false },
  { name: "TeammateIdle", summary: "Runs when a teammate agent goes idle", supportsMatcher: false },
  { name: "TaskCreated", summary: "Runs when a task is created", supportsMatcher: false },
  { name: "TaskCompleted", summary: "Runs when a task completes", supportsMatcher: false },
  { name: "Elicitation", summary: "Runs on an MCP elicitation request", supportsMatcher: false },
  { name: "ElicitationResult", summary: "Runs on an MCP elicitation result", supportsMatcher: false },
  { name: "ConfigChange", summary: "Runs when configuration changes", supportsMatcher: false },
  { name: "WorktreeCreate", summary: "Runs when a worktree is created", supportsMatcher: false },
  { name: "WorktreeRemove", summary: "Runs when a worktree is removed", supportsMatcher: false },
  { name: "InstructionsLoaded", summary: "Runs when instruction files load", supportsMatcher: false },
  { name: "CwdChanged", summary: "Runs when the working directory changes", supportsMatcher: false },
  { name: "FileChanged", summary: "Runs when a watched file changes", supportsMatcher: false },
  { name: "DirectoryAdded", summary: "Runs when a directory is added to the workspace", supportsMatcher: false },
  { name: "MessageDisplay", summary: "Runs when a message is displayed", supportsMatcher: false },
];

const SOURCE_LABELS: Record<SourceName, string> = {
  policySettings: "Managed settings",
  userSettings: "User settings",
  projectSettings: "Project settings",
  localSettings: "Local settings",
};

const SOURCE_BADGES: Record<SourceName, string> = {
  policySettings: "Managed",
  userSettings: "User",
  projectSettings: "Project",
  localSettings: "Local",
};

/** 可编辑 = 写得进普通 settings 文件（policy 只读） */
const EDITABLE_SOURCES: ReadonlySet<SourceName> = new Set(["userSettings", "projectSettings", "localSettings"]);

export function userSettingsFile(claudeDir?: string): string {
  return path.join(claudeDir ?? os.homedir(), ".claude", "settings.json");
}

export function managedSettingsFile(claudeDir?: string): string {
  // 测试用 claudeDir 注入 policy 层（生产读系统 managed 目录）
  return claudeDir
    ? path.join(claudeDir, "managed-settings.json")
    : path.join("/Library", "Application Support", "ClaudeCode", "managed-settings.json");
}

function projectSettingsFile(cwd: string): string {
  return path.join(cwd, ".claude", "settings.json");
}

function localSettingsFile(cwd: string): string {
  return path.join(cwd, ".claude", "settings.local.json");
}

function destinationToFile(cwd: string, destination: unknown, claudeDir?: string): string | undefined {
  switch (destination) {
    case "user": return userSettingsFile(claudeDir);
    case "project": return projectSettingsFile(cwd);
    case "local": return localSettingsFile(cwd);
    default: return undefined;
  }
}

function sourceToFile(cwd: string, source: unknown, claudeDir?: string): string | undefined {
  switch (source) {
    case "userSettings": return userSettingsFile(claudeDir);
    case "projectSettings": return projectSettingsFile(cwd);
    case "localSettings": return localSettingsFile(cwd);
    default: return undefined;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readSettings(file: string): { settings?: Record<string, unknown>; unreadable?: true; missing?: true } {
  let raw: string;
  try { raw = fs.readFileSync(file, "utf8"); } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") return { missing: true };
    return { unreadable: true };
  }
  try {
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? { settings: parsed } : { unreadable: true };
  } catch {
    return { unreadable: true };
  }
}

function writeSettings(file: string, settings: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // 原子写：临时文件 + rename（避免半写状态被 CLI 读走）
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + "\n");
  fs.renameSync(tmp, file);
}

/** effective 合成：policy < user < project < local（后者覆盖前者） */
function deepMerge(base: Record<string, unknown>, override: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (isPlainObject(out[k]) && isPlainObject(v)) out[k] = deepMerge(out[k] as Record<string, unknown>, v);
    else out[k] = v;
  }
  return out;
}

export function readSettingsSources(cwd: string, claudeDir?: string): { sources: SettingsSource[]; effective: Record<string, unknown>; errors: Array<{ file: string; message: string }> } {
  const specs: Array<{ source: SourceName; file: string }> = [
    { source: "policySettings", file: managedSettingsFile(claudeDir) },
    { source: "userSettings", file: userSettingsFile(claudeDir) },
    { source: "projectSettings", file: projectSettingsFile(cwd) },
    { source: "localSettings", file: localSettingsFile(cwd) },
  ];
  const sources: SettingsSource[] = [];
  const errors: Array<{ file: string; message: string }> = [];
  let effective: Record<string, unknown> = {};
  for (const { source, file } of specs) {
    const r = readSettings(file);
    if (r.settings) {
      sources.push({ source, file, settings: r.settings });
      effective = deepMerge(effective, r.settings);
    } else if (r.unreadable) {
      sources.push({ source, file, settings: {}, unreadable: true });
      errors.push({ file, message: "Settings file failed to parse" });
    } else {
      sources.push({ source, file, settings: {} });
    }
  }
  return { sources, effective, errors };
}

// ── hooks ───────────────────────────────────────────────────────────────────

/** 原版 NRn：hook 配置 → 命令文本 */
function hookCommandText(config: Record<string, unknown>): string {
  switch (config.type) {
    case "command":
      return Array.isArray(config.args) ? [config.command, ...(config.args as unknown[])].join(" ") : String(config.command ?? "");
    case "prompt":
    case "agent":
      return String(config.prompt ?? "");
    case "http":
      return String(config.url ?? "");
    case "mcp_tool":
      return `${config.server}/${config.tool}`;
  }
  // script 变体
  if (config.type === "script") {
    if (typeof config.file === "string") return config.file;
    if (typeof config.script === "string") return config.script;
  }
  return JSON.stringify(config);
}

/** 原版 MRn：hook 配置 → 类型标签 */
function hookContentLabel(config: Record<string, unknown>): string {
  switch (config.type) {
    case "command": return "Command";
    case "prompt":
    case "agent": return "Prompt";
    case "http": return "URL";
    case "mcp_tool": return "MCP tool";
  }
  if (config.type === "script") return typeof config.file === "string" ? "Script file" : "Script";
  return "Definition";
}

/** getHooksListing 响应：{listing:{hooks, events, eventCatalog, policy, errors}} */
export function hooksListingFromSettings(cwd: string, claudeDir?: string): {
  hooks: Array<Record<string, unknown>>;
  events: Array<{ name: string; summary: string; supportsMatcher: boolean }>;
  eventCatalog: Record<string, { summary: string; supportsMatcher: boolean }>;
  policy: Record<string, unknown>;
  errors: Array<{ file: string; message: string }>;
} {
  const { sources, effective, errors } = readSettingsSources(cwd, claudeDir);
  const hooks: Array<Record<string, unknown>> = [];
  let policyHookCount = 0;
  for (const src of sources) {
    const rawHooks = src.settings?.hooks;
    if (!isPlainObject(rawHooks)) continue;
    for (const [event, groups] of Object.entries(rawHooks)) {
      if (!Array.isArray(groups)) continue;
      for (const group of groups as Array<Record<string, unknown>>) {
        const matcher = typeof group.matcher === "string" ? group.matcher : "";
        const configs = Array.isArray(group.hooks) ? group.hooks : [];
        for (const config of configs as Array<Record<string, unknown>>) {
          if (!isPlainObject(config)) continue;
          if (src.source === "policySettings") policyHookCount += 1;
          const commandText = hookCommandText(config);
          const statusMessage = typeof config.statusMessage === "string" && config.statusMessage !== "" ? config.statusMessage : undefined;
          hooks.push({
            event,
            matcher,
            source: src.source,
            sourceLabel: SOURCE_LABELS[src.source],
            sourceBadge: SOURCE_BADGES[src.source],
            editable: EDITABLE_SOURCES.has(src.source),
            type: config.type,
            displayText: statusMessage ?? commandText,
            commandText,
            contentLabel: hookContentLabel(config),
            ...(config.if !== undefined && { condition: config.if }),
            ...(config.timeout !== undefined && { timeout: config.timeout }),
            ...(statusMessage !== undefined && { statusMessage }),
            ...(config.once === true && { runsOnce: true }),
            ...(config.type === "command" && (config.async === true || config.asyncRewake === true) && { runsInBackground: true }),
          });
        }
      }
    }
  }
  const policySettings = sources.find((s) => s.source === "policySettings")?.settings ?? {};
  const strict = policySettings.strictPluginOnlyCustomization;
  const eventCatalog: Record<string, { summary: string; supportsMatcher: boolean }> = {};
  for (const e of HOOK_EVENT_CATALOG) eventCatalog[e.name] = { summary: e.summary, supportsMatcher: e.supportsMatcher };
  return {
    hooks,
    events: HOOK_EVENT_CATALOG.map(({ name, summary, supportsMatcher }) => ({ name, summary, supportsMatcher })),
    eventCatalog,
    policy: {
      managedOnly: policySettings.allowManagedHooksOnly === true,
      pluginOnly: strict === true || (Array.isArray(strict) && strict.includes("hooks")),
      allDisabled: (effective as { disableAllHooks?: boolean }).disableAllHooks === true,
      disabledByPolicy: policySettings.disableAllHooks === true,
      policyHookCount,
      ...(sources.find((s) => s.source === "policySettings")?.unreadable && { policyUnreadable: true }),
    },
    errors,
  };
}

// ── 权限规则 ────────────────────────────────────────────────────────────────

export interface PermissionRuleItem {
  rule: string;
  behavior: "allow" | "deny" | "ask";
  source: SourceName;
  editability: "persistent";
  description?: string;
  notInEffect?: true;
}

/** list_permission_rules 响应：{state:{rules, workspaceDirectories, errors}} */
export function permissionRulesFromSettings(cwd: string, claudeDir?: string): {
  rules: PermissionRuleItem[];
  /** JAn 页脚读 o0(e.originalCwd)——缺失会以 undefined.replace 崩掉整个对话框 */
  originalCwd: string;
  /** 行形状为 {path, source}（JAn 读 t.path/t.source），不是纯字符串 */
  workspaceDirectories: Array<{ path: string; source: SourceName }>;
  errors: Array<{ file: string; message: string }>;
} {
  const { sources, effective, errors } = readSettingsSources(cwd, claudeDir);
  const rules: PermissionRuleItem[] = [];
  const workspaceDirectories: Array<{ path: string; source: SourceName }> = [];
  for (const src of sources) {
    if (src.unreadable) continue; // 解析失败的文件其规则不生效
    const permissions = src.settings?.permissions;
    if (isPlainObject(permissions)) {
      for (const behavior of ["allow", "deny", "ask"] as const) {
        const list = permissions[behavior];
        if (!Array.isArray(list)) continue;
        for (const entry of list) {
          if (typeof entry !== "string") continue;
          rules.push({ rule: entry, behavior, source: src.source, editability: "persistent" });
        }
      }
      const dirs = permissions.additionalDirectories;
      if (Array.isArray(dirs)) {
        for (const d of dirs) {
          if (typeof d === "string") workspaceDirectories.push({ path: d, source: src.source });
        }
      }
    }
  }
  return { rules, originalCwd: cwd, workspaceDirectories, errors };
}

/** add_permission_rules：写入目标 settings 文件的 permissions[behavior] */
export function addPermissionRulesReal(
  cwd: string,
  rules: string[],
  behavior: "allow" | "deny" | "ask",
  destination: unknown,
  claudeDir?: string,
): { state: ReturnType<typeof permissionRulesFromSettings> } {
  const file = destinationToFile(cwd, destination, claudeDir);
  if (!file) throw Error(`Unsupported permission destination`);
  if (!Array.isArray(rules) || rules.some((r) => typeof r !== "string")) throw Error("Permission rules must be strings");
  const r = readSettings(file);
  const settings = r.settings ?? {};
  const permissions = isPlainObject(settings.permissions) ? { ...(settings.permissions as Record<string, unknown>) } : {};
  const list = Array.isArray(permissions[behavior]) ? [...(permissions[behavior] as unknown[])] : [];
  for (const rule of rules) if (!list.includes(rule)) list.push(rule);
  permissions[behavior] = list;
  writeSettings(file, { ...settings, permissions });
  return { state: permissionRulesFromSettings(cwd, claudeDir) };
}

/** remove_permission_rule：从 source 指定的文件里移除第一条匹配规则 */
export function removePermissionRuleReal(
  cwd: string,
  rule: string,
  behavior: "allow" | "deny" | "ask",
  source: unknown,
  claudeDir?: string,
): { state: ReturnType<typeof permissionRulesFromSettings> } {
  const file = sourceToFile(cwd, source, claudeDir);
  if (!file) throw Error(`Unsupported permission rule source`);
  const r = readSettings(file);
  const settings = r.settings;
  if (!settings) throw Error("Settings file not found for this rule");
  const permissions = isPlainObject(settings.permissions) ? { ...(settings.permissions as Record<string, unknown>) } : {};
  const list = Array.isArray(permissions[behavior]) ? [...(permissions[behavior] as unknown[])] : [];
  const idx = list.indexOf(rule);
  if (idx >= 0) list.splice(idx, 1);
  permissions[behavior] = list;
  writeSettings(file, { ...settings, permissions });
  return { state: permissionRulesFromSettings(cwd, claudeDir) };
}

// ── claudeSettings 合成（refresh_claude_settings 响应）──────────────────────

/** {applied, effective, sources, errors} —— EDt 的 ARn 回退路径读 sources */
export function claudeSettingsFromSettings(cwd: string, claudeDir?: string): Record<string, unknown> {
  const { sources, effective, errors } = readSettingsSources(cwd, claudeDir);
  return {
    applied: {},
    effective: sanitizeDeep(effective),
    sources: sources.map((s) => ({ source: s.source, settings: sanitizeDeep(s.settings ?? {}) })),
    errors: sanitizeDeep(errors),
  };
}

// ── 记忆文件（memory dialog + read/write/delete）────────────────────────────

import * as crypto from "crypto";

export interface MemoryFileRow {
  kind: "user" | "project" | "local" | "project-alt" | "other";
  path: string;
  label: string;
  description: string;
  exists: boolean;
}

/**
 * 标准记忆文件行（原版 uAn 语义：local 的描述由 webview 硬编码，其余来自
 * host）。memories（自动记忆）来自 CLI session query——桥接不虚构，恒空。
 */
export function memoryFileRows(cwd: string, claudeDir?: string): MemoryFileRow[] {
  const specs: Array<{ kind: MemoryFileRow["kind"]; file: string; label: string; description: string }> = [
    { kind: "user", file: path.join(claudeDir ?? os.homedir(), ".claude", "CLAUDE.md"), label: "CLAUDE.md", description: "Global instructions loaded in every session" },
    { kind: "project", file: path.join(cwd, "CLAUDE.md"), label: "CLAUDE.md", description: "Project instructions, shared with the team" },
    { kind: "local", file: path.join(cwd, "CLAUDE.local.md"), label: "CLAUDE.local.md", description: "" },
    { kind: "project-alt", file: path.join(cwd, ".claude", "CLAUDE.md"), label: ".claude/CLAUDE.md", description: "Alternate project file" },
  ];
  return specs.map((s) => ({
    kind: s.kind,
    path: s.file,
    label: s.label,
    description: s.description,
    exists: fs.existsSync(s.file),
  }));
}

/** get_memory_dialog 响应（形状闸：jDt 要求 files/folders 数组 + auto_memory/auto_dream） */
export function memoryDialogFromFiles(cwd: string, claudeDir?: string): Record<string, unknown> {
  return {
    dialog: {
      files: memoryFileRows(cwd, claudeDir),
      folders: [],
      memories: [],
      auto_memory: { enabled: false, toggleable: false, status: "Off" },
      auto_dream: { shown: false, enabled: false, toggleable: false, status: "Off", detail: "" },
    },
  };
}

function contentVersion(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex").slice(0, 16);
}

/**
 * 原版 vettedListedMemoryFile 等体：row.path 必须在标准清单内（防任意文件
 * 读写）。命中返回绝对路径；否则抛错。
 */
function vetMemoryRow(cwd: string, row: unknown, claudeDir?: string): string {
  if (!isPlainObject(row) || typeof row.path !== "string") throw Error("Malformed memory file row");
  const listed = memoryFileRows(cwd, claudeDir).find((f) => f.path === row.path);
  if (!listed) throw Error("This memory file is not part of the current listing");
  return row.path;
}

export function readMemoryFileReal(cwd: string, row: unknown, claudeDir?: string): { content: string; version: string; editable: true } {
  const file = vetMemoryRow(cwd, row, claudeDir);
  if (!fs.existsSync(file)) throw Error("This memory file does not exist yet");
  const content = fs.readFileSync(file, "utf8");
  return { content, version: contentVersion(content), editable: true };
}

export function writeMemoryFileReal(
  cwd: string,
  row: unknown,
  content: string,
  version: unknown,
  claudeDir?: string,
): { content: string; version: string } {
  const file = vetMemoryRow(cwd, row, claudeDir);
  if (typeof content !== "string") throw Error("Memory file content must be a string");
  if (fs.existsSync(file)) {
    const current = contentVersion(fs.readFileSync(file, "utf8"));
    if (typeof version === "string" && version !== "" && version !== current) {
      throw Error("This file changed since it was loaded — reopen it and reapply your edit");
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // 记忆文件是原始 Markdown，不是 settings JSON——原子写原始内容
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
  return { content, version: contentVersion(content) };
}

export function deleteMemoryFileReal(cwd: string, row: unknown, version: unknown, claudeDir?: string): Record<string, unknown> {
  const file = vetMemoryRow(cwd, row, claudeDir);
  if (!fs.existsSync(file)) throw Error("This memory file no longer exists");
  const current = contentVersion(fs.readFileSync(file, "utf8"));
  if (typeof version === "string" && version !== "" && version !== current) {
    throw Error("This file changed since it was loaded — reopen it and reapply your edit");
  }
  fs.rmSync(file);
  return {};
}
