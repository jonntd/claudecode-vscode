/**
 * tuiKeybindings —— CLI TUI 键绑定命令表（原始符号:
 * bundle.pretty.js 114464-114786）。
 *
 * 职责：CLI 终端 UI 的 30 个上下文 + ~170 个动作名的权威表，以及
 * 单键 chord 解析（ctrl/alt/shift/meta/super 修饰符 + esc/return/del/
 * space/箭头别名）与消息选择器的旧名→新名映射。
 *
 * 命名对照：
 *   kX→MESSAGE_SELECTOR_ACTIONS  Uer→MESSAGE_SELECTOR_ALIASES
 *   Fer→isMessageSelectorAction  q5e→remapMessageSelectorContexts
 *   IU→parseChord  $er→parseChords  V5e→flattenBindings  Y5e→matchChord
 *   Ber→chordEquals  Z5e→TUI_CONTEXTS  X5e→TUI_ACTIONS
 *   Her→TUI_ACTION_SET  J5e→isKnownAction
 *
 * 全部动作名/上下文名逐字一致（kX 6 条 + X5e ~170 条）。
 */

/** `kX`：消息选择器的动作子集 */
export const MESSAGE_SELECTOR_ACTIONS = [
  "messageSelector:up",
  "messageSelector:down",
  "messageSelector:top",
  "messageSelector:bottom",
  "messageSelector:select",
  "diff:viewDetails",
];

/** `Uer`：消息选择器旧名 → 新名 */
export const MESSAGE_SELECTOR_ALIASES: Record<string, string> = {
  "messageSelector:up": "select:previous",
  "messageSelector:down": "select:next",
  "messageSelector:top": "select:first",
  "messageSelector:bottom": "select:last",
  "messageSelector:select": "select:accept",
  "diff:viewDetails": "select:accept",
};

/** `Fer`：是否为消息选择器动作 */
export function isMessageSelectorAction(action: string): boolean {
  return MESSAGE_SELECTOR_ACTIONS.some((entry) => entry === action);
}

export interface ContextBindings {
  context: string;
  bindings: Record<string, unknown>;
}

/** `q5e`：上下文绑定表中把消息选择器旧名重映射为新名 */
export function remapMessageSelectorContexts(contexts: ContextBindings[]): ContextBindings[] {
  return contexts.map((entry) => ({
    context: entry.context,
    bindings: Object.fromEntries(
      Object.entries(entry.bindings).map(([key, value]) => [key, value !== null && typeof value === "string" && isMessageSelectorAction(value) ? MESSAGE_SELECTOR_ALIASES[value]! : value]),
    ),
  }));
}

export interface Chord {
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  super: boolean;
}

/** `IU`：`ctrl+alt+x` 形式 → chord（别名归一：esc→escape/return→enter/
 * del→delete/space→" "/箭头符号→方向名） */
export function parseChord(text: string): Chord {
  const parts = text.split("+");
  const chord: Chord = { key: "", ctrl: false, alt: false, shift: false, meta: false, super: false };
  for (const part of parts) {
    const lowered = part.toLowerCase();
    switch (lowered) {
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
        chord.key = lowered;
        break;
    }
  }
  return chord;
}

/** `$er`：绑定键串 → chord 数组（空格即单 chord " "；多 chord 以空白分隔） */
export function parseChords(text: string): Chord[] {
  if (text === " ") return [parseChord("space")];
  return text.trim().split(/\s+/).map(parseChord);
}

export interface FlatBinding {
  chord: Chord[];
  action: unknown;
  context: string;
}

/** `V5e`：上下文绑定表 → 扁平 chord 列表 */
export function flattenBindings(contexts: ContextBindings[]): FlatBinding[] {
  const flat: FlatBinding[] = [];
  for (const entry of contexts) {
    for (const [key, action] of Object.entries(entry.bindings)) {
      flat.push({ chord: parseChords(key), action, context: entry.context });
    }
  }
  return flat;
}

/** `Ber`：chord 等价（alt 与 meta 视作等价位） */
function chordEquals(candidate: Chord, pressed: Chord): boolean {
  return candidate.key === pressed.key && candidate.ctrl === pressed.ctrl && candidate.shift === pressed.shift && (candidate.alt || candidate.meta) === (pressed.alt || pressed.meta) && candidate.super === pressed.super;
}

/** `Y5e`：按键 → 动作（后写胜出，上下文需在活跃集中，单 chord 限定） */
export function matchChord(pressed: Chord, activeContexts: string[], bindings: FlatBinding[]): string | undefined {
  let matched: string | undefined;
  for (const binding of bindings) {
    if (binding.chord.length !== 1 || !activeContexts.includes(binding.context)) continue;
    const single = binding.chord[0]!;
    if (single && chordEquals(single, pressed)) matched = binding.action as string;
  }
  return matched;
}

/** `Z5e`：TUI 上下文名（30 个，逐字） */
export const TUI_CONTEXTS = [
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

export const TUI_CONTEXT_SET = new Set(TUI_CONTEXTS);

/** `X5e`：TUI 动作名（~170 个，逐字） */
export const TUI_ACTIONS = [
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
  "history:search",
  "history:previous",
  "history:next",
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
  "autocomplete:accept",
  "autocomplete:dismiss",
  "autocomplete:previous",
  "autocomplete:next",
  "confirm:yes",
  "confirm:no",
  "confirm:previous",
  "confirm:next",
  "confirm:nextField",
  "confirm:previousField",
  "confirm:cycleMode",
  "confirm:toggle",
  "tabs:next",
  "tabs:previous",
  "transcript:toggleShowAll",
  "transcript:exit",
  "historySearch:next",
  "historySearch:accept",
  "historySearch:cancel",
  "historySearch:execute",
  "historySearch:cycleScope",
  "task:background",
  "theme:toggleSyntaxHighlighting",
  "theme:editCustom",
  "help:dismiss",
  "proactivityMenu:previousMode",
  "proactivityMenu:nextMode",
  "attachments:next",
  "attachments:previous",
  "attachments:remove",
  "attachments:exit",
  "footer:up",
  "footer:down",
  "footer:next",
  "footer:previous",
  "footer:openSelected",
  "footer:clearSelection",
  "footer:close",
  "footer:dismiss",
  "abovePrompt:toggle",
  "abovePrompt:focus",
  "abovePrompt:next",
  "abovePrompt:previous",
  "abovePrompt:press",
  "abovePrompt:leave",
  "abovePrompt:highlightNext",
  "abovePrompt:highlightPrevious",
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
  "diff:dismiss",
  "diff:previousSource",
  "diff:nextSource",
  "diff:back",
  "diff:previousFile",
  "diff:nextFile",
  "feedbackSurvey:bad",
  "feedbackSurvey:fine",
  "feedbackSurvey:good",
  "modelPicker:decreaseEffort",
  "modelPicker:increaseEffort",
  "modelPicker:thisSessionOnly",
  "effortSlider:decreaseEffort",
  "effortSlider:increaseEffort",
  "effortSlider:toggleUltracode",
  "effortSlider:thisSessionOnly",
  "effortSlider:adaptive",
  "select:next",
  "select:previous",
  "select:pageUp",
  "select:pageDown",
  "select:first",
  "select:last",
  "select:accept",
  "select:cancel",
  "plugin:toggle",
  "plugin:install",
  "plugin:favorite",
  "plugin:cycleMarketplace",
  "permission:toggleDebug",
  "settings:search",
  "settings:retry",
  "settings:periodDay",
  "settings:periodWeek",
  "settings:fixUsage",
  "settings:sortByTokens",
  "voice:pushToTalk",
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
  "selection:copy",
  "selection:clear",
  "selection:extendLeft",
  "selection:extendRight",
  "selection:extendUp",
  "selection:extendDown",
  "selection:extendLineStart",
  "selection:extendLineEnd",
  "agents:switchView",
  "agents:togglePin",
  "agents:find",
  "agents:nextGroup",
  "agents:previousGroup",
  "agents:rename",
  "agents:setGroup",
];

/** `Her`：动作集 */
export const TUI_ACTION_SET = new Set(TUI_ACTIONS);

/** `J5e`：动作名合法（集合内或 `command:` 前缀） */
export function isKnownAction(action: string): boolean {
  return TUI_ACTION_SET.has(action) || action.startsWith("command:");
}
