/**
 * Onboarding —— 首跑引导浮层（原 qse @5307174 及其子系统）。
 *
 * 原始符号（webview bundle 反查，行号为字符偏移）：
 *   e0        @5269316  里程碑定义（5 条，title/successTitle/description/suggestions/footer/hasImage）
 *   AIe/DIe   @5269xxx  localStorage 键：tooltip-dismissed / completed
 *   uA/Nse    @5269xxx  自定义事件：state-change / milestone-completed
 *   MIe/V5/PIe/gIt/bIt  tooltip 已忽略 / 读取已完成 / 持久化 / 忽略 tooltip / 全部重置
 *   Mse       @5270xxx  标记里程碑完成（派发事件 + onComplete 回调）
 *   wIt       @5273471  全部完成判定（订阅 state-change）
 *   CIt       @5273642  里程碑列表 + 勾选切换 + dismissOnboarding（tooltip 模式才落盘）
 *   SIt       @5302xxx  订阅 milestone-completed（detail 回灌）
 *   K8n       @5303478  里程碑配图（assetUris 取 dark 变体）
 *   G8n       @5303742  footer 文本内 "Ask before editing" 斜体切分
 *   tLt       @5302835  容器（tooltip / standalone 两种 className）
 *   jse       @5303005  头部（返回/图标 + 标题 + 关闭）
 *   iLt       @5305279  里程碑复选框
 *   nLt       @5303950  里程碑详情（配图 + 描述 + 建议列表 + footer）
 *   oLt       @5305543  里程碑列表（勾选 + 标题 + Show me + Finish onboarding + 页脚链接）
 *   qse       @5307174  入口：列表 ⇄ 详情切换 + 关闭/完成时上报 logEvent
 */

import { createElement as h, Fragment, useEffect, useState, type ReactNode } from "react";
import { milestonePanel as Eo } from "../styles";

// ── 里程碑定义（e0 @5269316，原文逐字） ──
export interface Milestone {
  id: string;
  title: string;
  successTitle: string;
  description?: string;
  suggestions: string[];
  footer?: string;
  hasImage?: boolean;
}

export const MILESTONES: Milestone[] = [
  {
    id: "write-code",
    title: "Prompt Claude to write code",
    successTitle: "edited a file with Claude",
    suggestions: [
      "Update or create a helpful README",
      "Write a test for a recent change",
      "Explore the codebase and suggest a change",
      "Just create a sample file",
    ],
    footer: "In Ask before editing mode, Claude will never change files without approval.",
  },
  {
    id: "highlight-code",
    title: "Highlight code and ask for edits",
    successTitle: "highlighted code and prompted Claude",
    description:
      "Claude knows which file you're viewing in VS Code, and can see what's selected. Highlight code in the editor, then prompt Claude to edit it.",
    suggestions: ["What does this code do?", "Does this look right?", "Can you refactor this into smaller pieces?"],
    hasImage: true,
  },
  {
    id: "claude-rules",
    title: "Give Claude rules to remember",
    successTitle: "created a CLAUDE.md file",
    description:
      "Create a CLAUDE.md file and add permanent instructions for Claude. Every time you prompt Claude, it'll receive these instructions. Include rules for how to interact, coding norms, and details about your project.",
    suggestions: [
      "Explore this codebase and document it in CLAUDE.md",
      "In CLAUDE.md, remember that I always prefer...",
    ],
  },
  {
    id: "auto-accept",
    title: "Let Claude edit without stopping",
    successTitle: "used Auto-Accept mode",
    description:
      "By default, Claude asks you before editing a file. Press Shift-Tab or click the mode picker to switch to Auto-Accept mode. Then, send a prompt and watch Claude edit without stopping!",
    suggestions: [],
    hasImage: true,
  },
  {
    id: "plan-mode",
    title: "Use Plan mode for complex changes",
    successTitle: "used Plan mode",
    description:
      "Press Shift-Tab twice, or click the mode picker twice, to cycle into Plan Mode. This forces Claude to write a detailed plan before it can edit any code.",
    suggestions: [],
    hasImage: true,
  },
];

// ── 存储与事件 ──
const KEY_TOOLTIP_DISMISSED = "claude-vscode-onboarding-tooltip-dismissed";
const KEY_COMPLETED = "claude-vscode-onboarding-completed";
const EVENT_STATE_CHANGE = "claude-onboarding-state-change";
const EVENT_MILESTONE_COMPLETED = "claude-onboarding-milestone-completed";

/** 在 window 上派发自定义事件（测试环境里 Node 与 jsdom 的 CustomEvent 不同源，须取 window 侧构造器） */
function dispatchWindowEvent(name: string, detail?: unknown): void {
  const Ctor =
    (window as unknown as { CustomEvent?: typeof CustomEvent }).CustomEvent ??
    (globalThis as unknown as { CustomEvent: typeof CustomEvent }).CustomEvent;
  window.dispatchEvent(detail === undefined ? new Ctor(name) : new Ctor(name, { detail }));
}

function notifyStateChange(): void {
  dispatchWindowEvent(EVENT_STATE_CHANGE);
}

/** MIe —— tooltip 是否已被忽略 */
function isTooltipDismissed(): boolean {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    return globalThis.localStorage.getItem(KEY_TOOLTIP_DISMISSED) === "true";
  }
  return false;
}

/** V5 —— 已完成里程碑 id 列表 */
export function readCompletedMilestones(): string[] {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    const raw = globalThis.localStorage.getItem(KEY_COMPLETED);
    if (raw) {
      try {
        return JSON.parse(raw) as string[];
      } catch {
        return [];
      }
    }
  }
  return [];
}

/** PIe —— 持久化已完成列表 */
function persistCompletedMilestones(ids: string[]): void {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    globalThis.localStorage.setItem(KEY_COMPLETED, JSON.stringify(ids));
  }
}

/** gIt —— 忽略 tooltip 引导 */
function dismissTooltip(): void {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    globalThis.localStorage.setItem(KEY_TOOLTIP_DISMISSED, "true");
    notifyStateChange();
  }
}

/** bIt —— 重置引导（保留给“重新观看引导”入口） */
export function resetOnboarding(): void {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    globalThis.localStorage.removeItem(KEY_TOOLTIP_DISMISSED);
    globalThis.localStorage.removeItem(KEY_COMPLETED);
    notifyStateChange();
  }
}

/** Mse —— 标记单个里程碑完成（已忽略 tooltip / 已完成 / 未知 id → false） */
export function markMilestoneComplete(
  id: string,
  onComplete?: (payload: { milestoneId: string; completedCount: number; remainingCount: number }) => void,
): boolean {
  if (isTooltipDismissed()) return false;
  const completed = readCompletedMilestones();
  if (completed.includes(id)) return false;
  const milestone = MILESTONES.find((m) => m.id === id);
  if (!milestone) return false;
  const next = [...completed, id];
  persistCompletedMilestones(next);
  onComplete?.({
    milestoneId: id,
    completedCount: next.length,
    remainingCount: MILESTONES.length - next.length,
  });
  notifyStateChange();
  dispatchWindowEvent(EVENT_MILESTONE_COMPLETED, { milestoneId: id, milestone });
  return true;
}

/** wIt —— 是否全部里程碑已完成（订阅 state-change 重算） */
function useAllMilestonesComplete(): boolean {
  const [, bump] = useState(0);
  useEffect(() => {
    const onChange = () => bump((n) => n + 1);
    window.addEventListener(EVENT_STATE_CHANGE, onChange);
    return () => window.removeEventListener(EVENT_STATE_CHANGE, onChange);
  }, []);
  return readCompletedMilestones().length >= MILESTONES.length;
}

/* ════════════════════════════════════════════════════════════════════
 * 里程碑触发器（原 f8n / m8n / g8n / b8n / v8n / _It / yIt / xIt）
 *
 * 引导面板只是展示；里程碑真正「被打勾」靠这两条触发器：
 *   1. 消息流观察（yIt）：每来一条 assistant 行，看里面有没有成功的
 *      Edit/Write/MultiEdit（→ write-code，若目标是 CLAUDE.md 再 → claude-rules）
 *      或 ExitPlanMode（→ plan-mode）；
 *   2. 发送观察（xIt）：发提示词那一刻，若有代码选区 → highlight-code；
 *      若当前是 acceptEdits 模式 → auto-accept。
 * 两者都只在引导开启且 tooltip 未被忽略时生效（原 `_It`），并各自带去重
 * （markMilestoneComplete 内部判定），所以重复触发是安全的。
 * ════════════════════════════════════════════════════════════════════ */

/** 原 f8n：算「写过代码」的工具名 */
const WRITE_TOOLS = ["Edit", "Write", "MultiEdit"];
/** 原 m8n：计划模式出口工具 */
const PLAN_MODE_TOOL = "ExitPlanMode";
/** 原 CLAUDE.md 判定 */
const CLAUDE_RULES_FILE = /CLAUDE\.md$/i;

/** 原 g8n —— 工具结果是否成功（没有 is_error） */
function toolSucceeded(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  return (value as { is_error?: unknown }).is_error !== true;
}

/** 原 b8n —— 从 tool_use 块里取 file_path */
function editedFilePath(row: unknown): { file_path?: string } | undefined {
  if (!row || typeof row !== "object") return undefined;
  const block = (row as { content?: unknown }).content;
  if (!block || typeof block !== "object" || (block as { type?: unknown }).type !== "tool_use")
    return undefined;
  const input = (block as { input?: unknown }).input;
  if (typeof input !== "object" || input === null || !("file_path" in input)) return undefined;
  return { file_path: (input as { file_path?: string }).file_path };
}

/** 原 v8n —— 一段 assistant 内容里命中的所有里程碑 id（按出现顺序、可重复） */
export function milestonesInContent(rows: readonly unknown[]): string[] {
  const found: string[] = [];
  for (const row of rows) {
    const block = (row as { content?: unknown } | null)?.content;
    if (!block || typeof block !== "object" || (block as { type?: unknown }).type !== "tool_use") continue;
    if (!toolSucceeded((row as { toolResult?: { value?: unknown } }).toolResult?.value)) continue;
    const name = (block as { name?: unknown }).name;
    if (typeof name !== "string") continue;
    if (WRITE_TOOLS.includes(name)) {
      found.push("write-code");
      const target = editedFilePath(row);
      if (target?.file_path && CLAUDE_RULES_FILE.test(target.file_path)) found.push("claude-rules");
    }
    if (name === PLAN_MODE_TOOL) found.push("plan-mode");
  }
  return found;
}

/** 原 _It —— 触发器总开关：引导开着，且未被「忽略引导」关掉 */
export function milestonesArmed(isOnboardingEnabled: boolean): boolean {
  return isOnboardingEnabled && !isTooltipDismissed();
}

/**
 * 原 yIt —— 扫消息流新增部分，把命中的里程碑逐个标记完成。
 * `fromIndex` 由调用方记录「上次扫到哪」，消息变短（新会话/清空）时回到 0。
 */
export function detectMilestonesInMessages(
  messages: readonly unknown[],
  fromIndex: number,
  isOnboardingEnabled: boolean,
  onComplete?: (payload: {
    milestoneId: string;
    completedCount: number;
    remainingCount: number;
  }) => void,
): void {
  if (!milestonesArmed(isOnboardingEnabled)) return;
  for (let index = fromIndex; index < messages.length; index++) {
    const row = messages[index] as { type?: unknown; content?: unknown } | null;
    if (row?.type !== "assistant" || !Array.isArray(row.content)) continue;
    for (const id of milestonesInContent(row.content)) markMilestoneComplete(id, onComplete);
  }
}

/**
 * 原 xIt —— 发送那一刻的触发器。
 * `hasSelection` 是调用方算出的「这段选区是否真的跟着提示词一起发出去了」。
 */
export function detectMilestonesOnSend(
  selection: { selectedText?: string } | undefined,
  hasSelection: boolean,
  permissionMode: string | undefined,
  isOnboardingEnabled: boolean,
  onComplete?: (payload: {
    milestoneId: string;
    completedCount: number;
    remainingCount: number;
  }) => void,
): void {
  if (!milestonesArmed(isOnboardingEnabled)) return;
  if (hasSelection && selection?.selectedText) markMilestoneComplete("highlight-code", onComplete);
  if (permissionMode === "acceptEdits") markMilestoneComplete("auto-accept", onComplete);
}

/** SIt —— 订阅里程碑完成事件，把 detail 回灌给调用方 */
export function useMilestoneCompleted(onDetail: (detail: unknown) => void): void {
  useEffect(() => {
    const handler = (event: Event) => onDetail((event as CustomEvent).detail);
    window.addEventListener(EVENT_MILESTONE_COMPLETED, handler);
    return () => window.removeEventListener(EVENT_MILESTONE_COMPLETED, handler);
  }, [onDetail]);
}

/** CIt —— 里程碑状态 hook（列表 + 切换 + dismissOnboarding） */
export function useOnboardingMilestones(mode: "standalone" | "tooltip"): {
  milestones: Array<Milestone & { completed: boolean }>;
  toggleMilestone: (id: string) => void;
  dismissOnboarding: () => void;
} {
  const [completed, setCompleted] = useState<string[]>(() => readCompletedMilestones());
  useEffect(() => {
    function refresh(): void {
      setCompleted(readCompletedMilestones());
    }
    function onStorage(event: StorageEvent): void {
      if (event.key !== KEY_COMPLETED) return;
      try {
        setCompleted(event.newValue ? (JSON.parse(event.newValue) as string[]) : []);
      } catch {
        setCompleted([]);
      }
    }
    window.addEventListener(EVENT_STATE_CHANGE, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT_STATE_CHANGE, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const milestones = MILESTONES.map((m) => ({ ...m, completed: completed.includes(m.id) }));
  function toggleMilestone(id: string): void {
    const next = completed.includes(id) ? completed.filter((x) => x !== id) : [...completed, id];
    setCompleted(next);
    persistCompletedMilestones(next);
  }
  function dismissOnboarding(): void {
    if (mode === "tooltip") dismissTooltip();
  }
  return { milestones, toggleMilestone, dismissOnboarding };
}

// ── 展示辅助 ──
/** K8n —— 里程碑配图（仅三条带图，取 dark 变体） */
function milestoneIconSrc(id: string, assetUris?: Record<string, { dark?: string } | undefined>): string | null {
  if (!assetUris) return null;
  switch (id) {
    case "highlight-code":
      return assetUris["onboarding-highlight-text"]?.dark ?? null;
    case "auto-accept":
      return assetUris["onboarding-accept-mode"]?.dark ?? null;
    case "plan-mode":
      return assetUris["onboarding-plan-mode"]?.dark ?? null;
    default:
      return null;
  }
}

/** G8n —— footer 中 "Ask before editing" 用斜体强调 */
function renderFooter(text: string): ReactNode {
  if (!text.includes("Ask before editing")) return text;
  const [before, after] = text.split("Ask before editing");
  return h(Fragment, null, before, h("span", { className: Eo.detailFooterItalic }, "Ask before editing"), after);
}

interface IconButtonProps {
  ariaLabel: string;
  onClick: () => void;
  children?: ReactNode;
}

/** za —— 图标按钮（无边框、方形热区） */
function IconButton({ ariaLabel, onClick, children }: IconButtonProps): ReactNode {
  return h(
    "button",
    {
      type: "button",
      className: Eo.headerSpacer,
      "aria-label": ariaLabel,
      title: ariaLabel,
      onClick,
      style: {
        background: "none",
        border: "none",
        padding: 0,
        width: 20,
        height: 20,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        color: "inherit",
      },
    },
    children,
  );
}

/** ol —— 主按钮 */
function PrimaryButton({ onClick, children }: { onClick: () => void; children?: ReactNode }): ReactNode {
  return h(
    "button",
    {
      type: "button",
      onClick,
      style: {
        padding: "6px 12px",
        borderRadius: 4,
        border: "1px solid var(--app-button-background, var(--vscode-button-background, #0e639c))",
        background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
        color: "var(--app-button-foreground, var(--vscode-button-foreground, #fff))",
        cursor: "pointer",
      },
    },
    children,
  );
}

/** Ch —— 外部链接（统一走 openURL） */
function Link({ href, openURL, className, children }: { href: string; openURL?: (url: string) => void; className?: string; children?: ReactNode }): ReactNode {
  return h(
    "a",
    {
      href,
      className,
      onClick: (event: React.MouseEvent) => {
        if (!openURL) return;
        event.preventDefault();
        openURL(href);
      },
    },
    children,
  );
}

/** aa —— 动作链接（非跳转） */
function ActionLink({ onAction, className, children }: { onAction?: () => void; className?: string; children?: ReactNode }): ReactNode {
  return h(
    "button",
    {
      type: "button",
      className,
      onClick: onAction,
      style: { background: "none", border: "none", padding: 0, cursor: "pointer", color: "inherit", font: "inherit" },
    },
    children,
  );
}

/** oH —— 返回箭头 */
function BackArrow({}: Record<string, never>): ReactNode {
  return h("svg", { width: 14, height: 14, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": true }, h("path", { d: "M7.4 2.6 2 8l5.4 5.4 1.1-1.1L4.9 8.7H14V7.3H4.9l3.6-3.6-1.1-1.1Z" }));
}

/** eu —— 关闭图标 */
function CloseGlyph(): ReactNode {
  return h("svg", { width: 14, height: 14, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": true }, h("path", { d: "m8 6.94 3.47-3.47 1.06 1.06L9.06 8l3.47 3.47-1.06 1.06L8 9.06l-3.47 3.47-1.06-1.06L6.94 8 3.47 4.53l1.06-1.06L8 6.94Z" }));
}

/** g5 —— 勾选图标 */
function CheckGlyph({ className }: { className?: string }): ReactNode {
  return h("svg", { className, width: 12, height: 12, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": true }, h("path", { d: "M6.2 11.4 2.6 7.8l1.1-1.1 2.5 2.5 6-6 1.1 1.1-7.1 7.1Z" }));
}

/** o7e —— 建议条目箭头 */
function SuggestionArrow({ className }: { className?: string }): ReactNode {
  return h("svg", { className, width: 12, height: 12, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": true }, h("path", { d: "M6 3.5 10.5 8 6 12.5 4.9 11.4 8.3 8 4.9 4.6 6 3.5Z" }));
}

/** tLt —— 容器 */
function Container({ mode, children }: { mode: "standalone" | "tooltip"; children?: ReactNode }): ReactNode {
  const className =
    mode === "tooltip" ? Eo.containerTooltipContent : `${Eo.containerBase} ${Eo.containerStandalone}`;
  return h("div", { className }, children);
}

/** iLt —— 复选框（点击不冒泡到整行） */
function MilestoneCheckbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }): ReactNode {
  return h(
    "button",
    {
      type: "button",
      className: `${Eo.checkbox} ${checked ? Eo.checkboxChecked : ""}`,
      "aria-checked": checked,
      "aria-label": label,
      role: "checkbox",
      onClick: (event: React.MouseEvent) => {
        event.stopPropagation();
        onChange();
      },
    },
    checked ? h(CheckGlyph, { className: Eo.checkIcon }) : null,
  );
}

/** jse —— 头部 */
function OnboardingHeader({
  title,
  mode,
  onBack,
  onClose,
  iconSrc,
}: {
  title: string;
  mode: "standalone" | "tooltip";
  onBack?: () => void;
  onClose?: () => void;
  iconSrc?: string | null;
}): ReactNode {
  const className = mode === "tooltip" ? `${Eo.header} ${Eo.headerTooltip}` : Eo.header;
  return h(
    "div",
    { className },
    onBack
      ? h(IconButton, { ariaLabel: "Back", onClick: onBack }, h(BackArrow, {}))
      : iconSrc
        ? h("div", { className: Eo.headerIcon }, h("img", { src: iconSrc, alt: "", className: Eo.headerIconImage }))
        : null,
    h("span", { className: Eo.headerTitle }, title),
    h("div", { className: Eo.headerSpacer }),
    onClose ? h(IconButton, { ariaLabel: "Hide onboarding", onClick: onClose }, h(CloseGlyph, {})) : null,
  );
}

/** nLt —— 里程碑详情 */
function MilestoneDetail({
  milestone,
  mode,
  onBack,
  assetUris,
  onPromptSuggestionClick,
}: {
  milestone: Milestone;
  mode: "standalone" | "tooltip";
  onBack: () => void;
  assetUris?: Record<string, { dark?: string } | undefined>;
  onPromptSuggestionClick?: (suggestion: string) => void;
}): ReactNode {
  const iconSrc = milestoneIconSrc(milestone.id, assetUris);
  return h(
    Fragment,
    null,
    h(OnboardingHeader, { title: milestone.title, mode, onBack }),
    h(
      "div",
      { className: Eo.detailContent },
      iconSrc ? h("img", { src: iconSrc, alt: "", className: Eo.detailImage }) : null,
      h(
        "div",
        { className: Eo.detailTextContent },
        milestone.description ? h("p", { className: Eo.detailDescription }, milestone.description) : null,
        milestone.suggestions.length > 0
          ? h(
              Fragment,
              null,
              h("p", { className: Eo.suggestionsLabel }, "Try something like:"),
              milestone.suggestions.map((suggestion, index) =>
                h(
                  "div",
                  {
                    key: index,
                    className: Eo.suggestionItem,
                    onClick: () => onPromptSuggestionClick?.(suggestion),
                    role: onPromptSuggestionClick ? "button" : undefined,
                    tabIndex: onPromptSuggestionClick ? 0 : undefined,
                    onKeyDown: onPromptSuggestionClick
                      ? (event: React.KeyboardEvent) => {
                          if (event.key === "Enter" || event.key === " ") event.preventDefault();
                        }
                      : undefined,
                    onKeyUp: onPromptSuggestionClick
                      ? (event: React.KeyboardEvent) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onPromptSuggestionClick(suggestion);
                          }
                        }
                      : undefined,
                  },
                  h("div", { className: Eo.suggestionBullet }, h(SuggestionArrow, { className: Eo.suggestionArrow })),
                  h("span", { className: Eo.suggestionText }, suggestion),
                ),
              ),
            )
          : null,
        milestone.footer ? h("p", { className: Eo.detailFooter }, renderFooter(milestone.footer)) : null,
      ),
    ),
  );
}

/** oLt —— 里程碑列表 */
function MilestoneList({
  mode,
  milestones,
  isComplete,
  onMilestoneClick,
  onToggle,
  onClose,
  onDismiss,
  onFinish,
  openURL,
  iconSrc,
}: {
  mode: "standalone" | "tooltip";
  milestones: Array<Milestone & { completed: boolean }>;
  isComplete: boolean;
  onMilestoneClick: (id: string) => void;
  onToggle: (id: string) => void;
  onClose?: () => void;
  onDismiss?: () => void;
  onFinish: () => void;
  openURL?: (url: string) => void;
  iconSrc?: string | null;
}): ReactNode {
  const nextId = milestones.find((m) => !m.completed)?.id ?? null;
  return h(
    Fragment,
    null,
    h(OnboardingHeader, { title: "Learn Claude Code", mode, onClose, iconSrc }),
    h(
      "div",
      { className: Eo.scrollableContent },
      h(
        "div",
        { className: Eo.milestoneList },
        milestones.map((milestone) => {
          const isNext = milestone.id === nextId;
          const className = [Eo.milestoneRow, milestone.completed ? Eo.milestoneRowCompleted : "", isNext ? Eo.milestoneRowNext : ""]
            .filter(Boolean)
            .join(" ");
          return h(
            "div",
            { key: milestone.id, className, onClick: () => onMilestoneClick(milestone.id) },
            h(MilestoneCheckbox, {
              checked: milestone.completed,
              onChange: () => onToggle(milestone.id),
              label: milestone.title,
            }),
            h(
              "span",
              { className: `${Eo.milestoneText} ${isNext && !milestone.completed ? Eo.milestoneTextBold : ""}` },
              milestone.title,
            ),
            h(
              "button",
              {
                className: Eo.showMeButton,
                type: "button",
                "aria-label": `Show me: ${milestone.title}`,
                onClick: (event: React.MouseEvent) => {
                  event.stopPropagation();
                  onMilestoneClick(milestone.id);
                },
              },
              h("span", { className: Eo.showMeButtonText }, "Show me"),
            ),
          );
        }),
      ),
      isComplete ? h("div", { className: Eo.finishSection }, h(PrimaryButton, { onClick: onFinish }, "Finish onboarding")) : null,
      mode === "tooltip"
        ? h(
            Fragment,
            null,
            h(
              "div",
              { className: Eo.footer },
              h(Link, { className: Eo.footerLink, href: "https://code.claude.com/docs/en/vs-code", openURL }, "Docs"),
              h("span", { className: Eo.footerSeparator }, "·"),
              h(
                Link,
                { className: Eo.footerLink, href: "https://github.com/anthropics/claude-code/issues", openURL },
                "Feedback",
              ),
              !isComplete
                ? h(
                    Fragment,
                    null,
                    h("span", { className: Eo.footerSeparator }, "·"),
                    h(ActionLink, { className: Eo.footerLink, onAction: onDismiss }, "Hide onboarding"),
                  )
                : null,
            ),
          )
        : null,
    ),
  );
}

export interface OnboardingProps {
  mode: "standalone" | "tooltip";
  onClose?: () => void;
  assetUris?: Record<string, { dark?: string } | undefined>;
  openURL?: (url: string) => void;
  onPromptSuggestionClick?: (suggestion: string) => void;
  session?: { logEvent?: (name: string, payload?: Record<string, unknown>) => void };
  onDismissOnboarding?: (source: "welcome" | "tooltip") => void;
}

/** qse @5307174 —— 首跑引导入口 */
export function Onboarding({ mode, onClose, assetUris, openURL, onPromptSuggestionClick, session, onDismissOnboarding }: OnboardingProps): ReactNode {
  const [detailId, setDetailId] = useState<string | null>(null);
  const { milestones, toggleMilestone, dismissOnboarding } = useOnboardingMilestones(mode);
  const isComplete = useAllMilestonesComplete();
  const source = mode === "standalone" ? "welcome" : "tooltip";

  function finish(): void {
    dismissOnboarding();
    onDismissOnboarding?.(source);
  }
  function logDismissed(reason: "hide_link" | "finish_button"): void {
    const completed = readCompletedMilestones();
    session?.logEvent?.("onboarding_dismissed", {
      source: reason,
      isComplete: completed.length >= MILESTONES.length,
      completedCount: completed.length,
    });
  }
  function handleClose(): void {
    if (mode === "standalone") finish();
    onClose?.();
  }
  function handleDismissLink(): void {
    logDismissed("hide_link");
    finish();
    onClose?.();
  }
  function handleFinish(): void {
    logDismissed("finish_button");
    finish();
    onClose?.();
  }

  const detail = detailId ? milestones.find((m) => m.id === detailId) : undefined;
  const headerIcon = assetUris?.["clawd-with-grad-cap"]?.dark ?? null;

  return h(
    Container,
    { mode },
    detail
      ? h(MilestoneDetail, {
          milestone: detail,
          mode,
          onBack: () => setDetailId(null),
          assetUris,
          onPromptSuggestionClick,
        })
      : h(MilestoneList, {
          mode,
          milestones,
          isComplete,
          onMilestoneClick: setDetailId,
          onToggle: toggleMilestone,
          onClose: handleClose,
          onDismiss: handleDismissLink,
          onFinish: handleFinish,
          openURL,
          iconSrc: headerIcon,
        }),
  );
}
