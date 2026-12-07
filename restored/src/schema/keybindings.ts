/**
 * keybindings —— TUI/webview 键位命令表与按键解析
 * （原始符号: bundle.pretty.js 114464-114787 + 113887 Cer 等）。
 *
 * 内容：
 *   - `kX`    → CHAT_COMMAND_ACTIONS：重映射前缀命令（messageSelector:* → select:*）
 *   - `Uer`   → COMMAND_REMAPS
 *   - `X5e`   → ALL_ACTIONS：全部合法键位动作（~155 项，逐条照录）
 *   - `Z5e`   → UI_CONTEXTS：键位上下文名（24 项）
 *   - `IU`    → parseChord（"ctrl+shift+tab" → {key,ctrl,alt,shift,meta,super}）
 *   - `$er`   → parseChords（空格分隔多键）
 *   - `V5e`   → flattenBindings（绑定块 → 扁平 chord 列表）
 *   - `Y5e`   → findAction（在指定上下文列表中查找匹配键位）
 *   - `Ber`   → chordsEqual
 *   - `J5e`   → isValidAction
 *   - `Fer`   → isRemappable
 *   - `q5e`   → applyRemaps
 *   - `c3e`   → validateSessionName / `u3e` → fenceError / `d3e` → toMarkdownFileName
 *   - `l3e/p3e` → yamlScalar/toOutputStyleFrontmatter
 *   - `r3e/a3e` → revealInFileManager
 *   - `f3e`   → BACKGROUND_TASKS_DISABLED
 *   - `g3e`   → spawn (child_process)
 */

// ---------------------------------------------------------------------------
// 重映射前缀命令（原始 kX/Uer）
// ---------------------------------------------------------------------------

/** `kX`：重映射前缀命令（messageSelector:* → select:*，diff:viewDetails → select:accept） */
export const CHAT_COMMAND_ACTIONS = [
  "messageSelector:up",
  "messageSelector:down",
  "messageSelector:top",
  "messageSelector:bottom",
  "messageSelector:select",
  "diff:viewDetails",
] as const;

/** `Uer`：旧名 → 新名 */
export const COMMAND_REMAPS: Record<string, string> = {
  "messageSelector:up": "select:previous",
  "messageSelector:down": "select:next",
  "messageSelector:top": "select:first",
  "messageSelector:bottom": "select:last",
  "messageSelector:select": "select:accept",
  "diff:viewDetails": "select:accept",
};

/** `Fer`：是否可重映射 */
export function isRemappable(action: string): boolean {
  return (CHAT_COMMAND_ACTIONS as readonly string[]).some((item) => item === action);
}

/** `q5e`：应用重映射 */
export function applyRemaps(blocks: Array<{ context: string; bindings: Record<string, string | null> }>): Array<{ context: string; bindings: Record<string, string | null> }> {
  return blocks.map((block) => ({
    context: block.context,
    bindings: Object.fromEntries(
      Object.entries(block.bindings).map(([key, action]) => [
        key,
        action !== null && isRemappable(action) ? COMMAND_REMAPS[action] : action,
      ]),
    ),
  }));
}

// ---------------------------------------------------------------------------
// 全部合法键位动作（原始 X5e，~155 项逐条照录）
// ---------------------------------------------------------------------------

/** `X5e`：全部合法键位动作 */
export const ALL_ACTIONS: string[] = [
  // app:*
  "app:interrupt",
  "app:exit",
  "app:toggleTodos",
  "app:toggleTranscript",
  "app:toggleBrief",
  "app:toggleReplTab",
  "app:toggleDiffNoiseFilter",
  "app:diffFileListUp",
  "app:diffFileListDown",
  "app:toggleDiffPreSession",
  "app:cycleDiffBase",
  "app:closeSession",
  "app:toggleTerminal",
  "app:redraw",
  "app:openArtifact",
  // strip:*
  "strip:jump1",
  "strip:jump2",
  "strip:jump3",
  "strip:jump4",
  "strip:jump5",
  "strip:jump6",
  "strip:jump7",
  "strip:jump8",
  "strip:jump9",
  "strip:next",
  "strip:previous",
  "strip:tabNext",
  "strip:tabPrevious",
  "strip:viewAll",
  "strip:toggle",
  "strip:new",
  // history:*
  "history:search",
  "history:previous",
  "history:next",
  // chat:*
  "chat:cancel",
  "chat:killAgents",
  "chat:cycleMode",
  "chat:cycleProactivity",
  "chat:attentionUp",
  "chat:attentionDown",
  "chat:modelPicker",
  "chat:increaseEffort",
  "chat:decreaseEffort",
  "chat:fastMode",
  "chat:defaultToNewerModel",
  "chat:thinkingToggle",
  "chat:workflowKeywordToggle",
  "chat:submit",
  "chat:queueSubmit",
  "chat:sendNow",
  "chat:newline",
  "chat:undo",
  "chat:externalEditor",
  "chat:stash",
  "chat:imagePaste",
  "chat:clearInput",
  "chat:clearScreen",
  // autocomplete:*
  "autocomplete:accept",
  "autocomplete:dismiss",
  "autocomplete:previous",
  "autocomplete:next",
  // confirm:*
  "confirm:yes",
  "confirm:no",
  "confirm:previous",
  "confirm:next",
  "confirm:nextField",
  "confirm:previousField",
  "confirm:cycleMode",
  "confirm:toggle",
  // tabs:*
  "tabs:next",
  "tabs:previous",
  // transcript:*
  "transcript:toggleShowAll",
  "transcript:exit",
  // historySearch:*
  "historySearch:next",
  "historySearch:accept",
  "historySearch:cancel",
  "historySearch:execute",
  "historySearch:cycleScope",
  // task:*
  "task:background",
  // theme:*
  "theme:toggleSyntaxHighlighting",
  "theme:editCustom",
  // help:*
  "help:dismiss",
  // proactivityMenu:*
  "proactivityMenu:previousMode",
  "proactivityMenu:nextMode",
  // attachments:*
  "attachments:next",
  "attachments:previous",
  "attachments:remove",
  "attachments:exit",
  // footer:*
  "footer:up",
  "footer:down",
  "footer:next",
  "footer:previous",
  "footer:openSelected",
  "footer:clearSelection",
  "footer:close",
  "footer:dismiss",
  // abovePrompt:*
  "abovePrompt:toggle",
  "abovePrompt:focus",
  "abovePrompt:next",
  "abovePrompt:previous",
  "abovePrompt:press",
  "abovePrompt:leave",
  "abovePrompt:highlightNext",
  "abovePrompt:highlightPrevious",
  // pane:*
  "pane:scrollUp",
  "pane:scrollDown",
  "pane:pageUp",
  "pane:pageDown",
  "pane:top",
  "pane:bottom",
  "pane:grow",
  "pane:shrink",
  "pane:close",
  "pane:next",
  "pane:previous",
  // diff:*
  "diff:dismiss",
  "diff:previousSource",
  "diff:nextSource",
  "diff:back",
  "diff:previousFile",
  "diff:nextFile",
  // feedbackSurvey:*
  "feedbackSurvey:bad",
  "feedbackSurvey:fine",
  "feedbackSurvey:good",
  // modelPicker:*
  "modelPicker:decreaseEffort",
  "modelPicker:increaseEffort",
  "modelPicker:thisSessionOnly",
  // effortSlider:*
  "effortSlider:decreaseEffort",
  "effortSlider:increaseEffort",
  "effortSlider:toggleUltracode",
  "effortSlider:thisSessionOnly",
  "effortSlider:adaptive",
  // select:*
  "select:next",
  "select:previous",
  "select:pageUp",
  "select:pageDown",
  "select:first",
  "select:last",
  "select:accept",
  "select:cancel",
  // plugin:*
  "plugin:toggle",
  "plugin:install",
  "plugin:favorite",
  "plugin:cycleMarketplace",
  // permission:*
  "permission:toggleDebug",
  // settings:*
  "settings:search",
  "settings:retry",
  "settings:periodDay",
  "settings:periodWeek",
  "settings:fixUsage",
  "settings:sortByTokens",
  // voice:*
  "voice:pushToTalk",
  // scroll:*
  "scroll:pageUp",
  "scroll:pageDown",
  "scroll:lineUp",
  "scroll:lineDown",
  "scroll:top",
  "scroll:bottom",
  "scroll:halfPageUp",
  "scroll:halfPageDown",
  "scroll:fullPageUp",
  "scroll:fullPageDown",
  // selection:*
  "selection:copy",
  "selection:clear",
  "selection:extendLeft",
  "selection:extendRight",
  "selection:extendUp",
  "selection:extendDown",
  "selection:extendLineStart",
  "selection:extendLineEnd",
  // agents:*
  "agents:switchView",
  "agents:togglePin",
  "agents:find",
  "agents:nextGroup",
  "agents:previousGroup",
  "agents:rename",
  "agents:setGroup",
];

const ACTION_SET = new Set(ALL_ACTIONS);

// ---------------------------------------------------------------------------
// UI 上下文名（原始 Z5e，24 项）
// ---------------------------------------------------------------------------

export const UI_CONTEXTS = [
  "Global",
  "Chat",
  "Autocomplete",
  "Confirmation",
  "Help",
  "ProactivityMenu",
  "Transcript",
  "HistorySearch",
  "Task",
  "ThemePicker",
  "Settings",
  "Tabs",
  "Attachments",
  "Footer",
  "AbovePrompt",
  "AbovePromptInput",
  "AbovePromptSelect",
  "Pane",
  "PaneField",
  "MessageSelector",
  "DiffDialog",
  "DiffPanel",
  "FeedbackSurvey",
  "SessionTabs",
  "ModelPicker",
  "EffortSlider",
  "Select",
  "Plugin",
  "Scroll",
  "Agents",
];
const CONTEXT_SET = new Set(UI_CONTEXTS);

// ---------------------------------------------------------------------------
// 键位解析与匹配（原始 IU/$er/V5e/Y5e/Ber/J5e）
// ---------------------------------------------------------------------------

export interface Chord {
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  super: boolean;
}

/** `IU`："ctrl+shift+tab" → Chord */
export function parseChord(binding: string): Chord {
  const parts = binding.split("+");
  const chord: Chord = { key: "", ctrl: false, alt: false, shift: false, meta: false, super: false };
  for (const part of parts) {
    const lower = part.toLowerCase();
    switch (lower) {
      case "ctrl":
      case "control":
        chord.ctrl = true;
        break;
      case "alt":
      case "opt":
      case "option":
        chord.alt = true;
        break;
      case "shift":
        chord.shift = true;
        break;
      case "meta":
        chord.meta = true;
        break;
      case "cmd":
      case "command":
      case "super":
      case "win":
        chord.super = true;
        break;
      case "esc":
        chord.key = "escape";
        break;
      case "return":
        chord.key = "enter";
        break;
      case "del":
        chord.key = "delete";
        break;
      case "space":
        chord.key = " ";
        break;
      case "↑":
        chord.key = "up";
        break;
      case "↓":
        chord.key = "down";
        break;
      case "←":
        chord.key = "left";
        break;
      case "→":
        chord.key = "right";
        break;
      default:
        chord.key = lower;
        break;
    }
  }
  return chord;
}

/** `$er`：空格分隔多键 → Chord[] */
export function parseChords(binding: string): Chord[] {
  if (binding === " ") return [parseChord("space")];
  return binding.trim().split(/\s+/).map(parseChord);
}

/** `V5e`：绑定块 → 扁平 chord 列表 */
export function flattenBindings(blocks: Array<{ context: string; bindings: Record<string, string | null> }>): Array<{ chord: Chord[]; action: string | null; context: string }> {
  const result: Array<{ chord: Chord[]; action: string | null; context: string }> = [];
  for (const block of blocks) {
    for (const [keystroke, action] of Object.entries(block.bindings)) {
      result.push({ chord: parseChords(keystroke), action, context: block.context });
    }
  }
  return result;
}

/** `Ber`：两个 chord 是否匹配 */
function chordsEqual(a: Chord, b: Chord): boolean {
  return (
    a.key === b.key &&
    a.ctrl === b.ctrl &&
    a.shift === b.shift &&
    (a.alt || a.meta) === (b.alt || b.meta) &&
    a.super === b.super
  );
}

/** `Y5e`：在指定上下文列表中查找匹配键位 */
export function findAction(chord: Chord, contexts: string[], flattened: Array<{ chord: Chord[]; action: string | null; context: string }>): string | undefined {
  let result: string | undefined;
  for (const entry of flattened) {
    if (entry.chord.length !== 1 || !contexts.includes(entry.context)) continue;
    const first = entry.chord[0];
    if (first && chordsEqual(first, chord)) result = entry.action ?? undefined;
  }
  return result;
}

/** `J5e`：是否为合法动作（内置或 command: 前缀） */
export function isValidAction(action: string): boolean {
  return ACTION_SET.has(action) || action.startsWith("command:");
}

// ---------------------------------------------------------------------------
// 会话名校验（原始 c3e/u3e/d3e）
// ---------------------------------------------------------------------------

const FILENAME_INVALID_CHARS = /[\\/:*?"<>|]/;
const FILENAME_CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const WINDOWS_DEVICE_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/** `c3e`：会话名校验（返回错误类型或 null=合法） */
export function validateSessionName(name: string, existing?: string[]): "empty" | "characters" | "taken" | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "empty";
  if (FILENAME_INVALID_CHARS.test(trimmed) || FILENAME_CONTROL_CHARS.test(trimmed) || trimmed.startsWith(".") || WINDOWS_DEVICE_NAMES.test(trimmed) || trimmed.includes("---")) {
    return "characters";
  }
  const lowered = trimmed.toLowerCase();
  if (existing?.some((item) => item.toLowerCase() === lowered)) return "taken";
  return null;
}

/** `u3e`：含 `---` 检测 */
export function fenceError(name: string): "fence" | null {
  return name.includes("---") ? "fence" : null;
}

/** `d3e`：名称 → markdown 文件名 */
export function toMarkdownFileName(name: string): string {
  return `${name.trim()}.md`;
}

// ---------------------------------------------------------------------------
// YAML 标量与输出样式 frontmatter（原始 l3e/p3e）
// ---------------------------------------------------------------------------

const YAML_PLAIN_RE = /^[A-Za-z][A-Za-z0-9 ,.!?'()-]*[A-Za-z0-9.!?')]$/;
const YAML_BOOL_LIKE = /^(true|false|yes|no|on|off|null)$/i;

/** `l3e`：YAML 安全标量 */
function yamlScalar(value: string): string {
  return YAML_PLAIN_RE.test(value) && !YAML_BOOL_LIKE.test(value) ? value : JSON.stringify(value);
}

/** `p3e`：输出样式 frontmatter */
export function toOutputStyleFrontmatter(options: { name: string; description: string; keepCodingInstructions?: boolean; instructions: string }): string {
  const fields = [`name: ${yamlScalar(options.name.trim())}`];
  const description = options.description.trim();
  if (description.length > 0) fields.push(`description: ${yamlScalar(description)}`);
  if (options.keepCodingInstructions) fields.push("keep-coding-instructions: true");
  return `---\n${fields.join("\n")}\n---\n\n${options.instructions.trim()}\n`;
}

// ---------------------------------------------------------------------------
// 文件管理器打开（原始 r3e/a3e）
// ---------------------------------------------------------------------------

import { execFile } from "child_process";
import * as os from "os";

/** `r3e`：平台 → reveal 命令 */
function revealCommand(platform: string, target: string): { command: string; args: string[] } {
  if (platform === "macos") return { command: "open", args: ["-R", "--", target] };
  if (platform === "windows") return { command: "explorer", args: [`/select,${target}`] };
  return {
    command: "dbus-send",
    args: [
      "--session",
      "--print-reply",
      "--dest=org.freedesktop.FileManager1",
      "--type=method_call",
      "/org/freedesktop/FileManager1",
      "org.freedesktop.FileManager1.ShowItems",
      `array:string:${require("url").pathToFileURL(target).href.replaceAll(",", "%2C")}`,
      "string:",
    ],
  };
}

/** 外部文件管理器的调用上限:dbus-send --print-reply 在会话总线不可达/挂起时可能永不返回。 */
const REVEAL_FILE_MANAGER_TIMEOUT_MS = 10_000;

/** `a3e`：在文件管理器中显示文件 */
export function revealInFileManager(target: string): Promise<void> {
  const platform = process.platform === "darwin" ? "macos" : process.platform === "win32" ? "windows" : "linux";
  if (platform === "windows" && /[,=]/.test(target)) return Promise.reject(Error("separator character in path"));
  const { command, args } = revealCommand(platform, target);
  const executable = command === "explorer" ? path.join(process.env.SystemRoot ?? "C:\\Windows", "explorer.exe") : command;
  return new Promise((resolve, reject) => {
    execFile(executable, args, { cwd: os.tmpdir(), windowsHide: false, timeout: REVEAL_FILE_MANAGER_TIMEOUT_MS }, (error) => {
      if (error && !(process.platform === "win32" && typeof (error as { code?: unknown }).code === "number")) reject(error);
      else resolve();
    });
  });
}

import * as path from "path";

/** `f3e`：后台任务禁用文案 */
export const BACKGROUND_TASKS_DISABLED = "Background tasks are disabled in this session.";

// ---------------------------------------------------------------------------
// 键位配置 zod schema（原始 jer/Cco，@114791-114814）
// ---------------------------------------------------------------------------

import { z } from "zod";

/** `jer`：单个 context 的键位绑定块 schema */
export const keybindingBlockSchema = z
  .object({
    context: z.enum(UI_CONTEXTS as never).describe("UI context where these bindings apply. Global bindings work everywhere."),
    bindings: z.record(
      z.string().describe('Keystroke pattern (e.g., "ctrl+k", "shift+tab")'),
      z
        .union([
          z.enum(ALL_ACTIONS as never),
          z.string().regex(/^command:[a-zA-Z0-9:\-_]+$/).describe(
            'Command binding (e.g., "command:help", "command:compact"). Executes the slash command as if typed.',
          ),
          z.null().describe("Set to null to unbind a default shortcut"),
        ])
        .describe("Action to trigger, command to invoke, or null to unbind"),
    ).describe("Map of keystroke patterns to actions"),
  })
  .describe("A block of keybindings for a specific context");

/** `Cco`：完整键位配置文件 schema */
export const keybindingsConfigSchema = z
  .object({
    $schema: z.string().optional().describe("JSON Schema URL for editor validation"),
    $docs: z.string().optional().describe("Documentation URL"),
    bindings: z.array(keybindingBlockSchema).describe("Array of keybinding blocks by context"),
  })
  .describe("Claude Code keybindings configuration. Customize keyboard shortcuts by context.");

// ---------------------------------------------------------------------------
// 键位文件读取器（原始 t3e/Ger/Wer/Q5e，@114816-114862）
// ---------------------------------------------------------------------------

import { promises as fsPromisesMod } from "fs";

const KEYBINDING_FILE_SIZE_LIMIT = 1048576; // zer

export type KeybindingFileStatus = "bound" | "unbound" | "unusable";

/** `Wer`：键位绑定块数组形状校验 */
function isValidBindingArray(bindings: unknown): boolean {
  return (
    Array.isArray(bindings) &&
    bindings.every(
      (block) =>
        isPlainObjectValue(block) &&
        typeof (block as { context?: unknown }).context === "string" &&
        isPlainObjectValue((block as { bindings?: unknown }).bindings) &&
        Object.values((block as { bindings: Record<string, unknown> }).bindings).every(
          (action) => action === null || typeof action === "string",
        ),
    )
  );
}

/** `Q5e`：普通对象判定 */
function isPlainObjectValue(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `Ger`：键位 JSON 内容 → 状态（"bound"/"unbound"/"unusable"） */
export function classifyKeybindingContent(content: string): KeybindingFileStatus {
  try {
    const parsed = JSON.parse(content);
    if (typeof parsed !== "object" || parsed === null || !("bindings" in parsed) || !isValidBindingArray(parsed.bindings)) return "unusable";
    const flattened = flattenBindings(applyRemaps(parsed.bindings as Array<{ context: string; bindings: Record<string, string | null> }>)).filter(
      (entry) => entry.action === null || isValidAction(entry.action),
    );
    return findAction(parseChord("ctrl+j"), ["Chat"], flattened) === undefined ? "unbound" : "bound";
  } catch {
    return "unusable";
  }
}

/** `t3e`：读取并校验键位文件（O_NONBLOCK + 1MiB 上限 + ctrl+j 必须可重绑检查） */
export async function readKeybindingFile(
  filePath: string,
  onWarning: (message: string) => void = () => {},
): Promise<boolean> {
  let handle: fsPromisesMod.FileHandle | undefined;
  try {
    handle = await fsPromisesMod.open(
      filePath,
      process.platform === "win32" ? fsPromisesMod.constants.O_RDONLY : fsPromisesMod.constants.O_RDONLY | fsPromisesMod.constants.O_NONBLOCK,
    );
    const stat = await handle.stat();
    if (!stat.isFile()) {
      onWarning("is not a regular file");
      return false;
    }
    if (stat.size > KEYBINDING_FILE_SIZE_LIMIT) {
      onWarning("is larger than 1 MiB");
      return false;
    }
    const content = await handle.readFile("utf-8");
    const status = classifyKeybindingContent(content);
    if (status === "unusable") {
      onWarning('is not JSON of the form {"bindings": [{"context": …, "bindings": {"<key>": "<action>" or null}}]}');
    }
    return status === "unbound";
  } catch (error) {
    const isEnoent = error instanceof Error && "code" in error && (error as { code: string }).code === "ENOENT";
    if (!isEnoent) onWarning(`could not be read (${error instanceof Error ? error.name : "unknown error"})`);
    return false;
  } finally {
    await handle?.close().catch(() => {});
  }
}
