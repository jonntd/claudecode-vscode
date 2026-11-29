/**
 * Hook 事件名全集。
 *
 * 来源：vendor/bundle.pretty.js 90809-90843
 *   - [90809-90843]  wE（33 个 hook 事件名，顺序逐字照录）
 *
 * 原始压缩符号 → 新命名对照表：
 *   wE  → HOOK_EVENTS（只读元组，33 项）
 *   ——  → HookEventName（由元组推导的字面量联合）
 *
 * 事件名计数：33（PreToolUse…MessageDisplay，与源 90810-90842 行一一对应）。
 */

export const HOOK_EVENTS = [
  "PreToolUse",
  "PostToolUse",
  "PostToolUseFailure",
  "PostToolBatch",
  "Notification",
  "UserPromptSubmit",
  "UserPromptExpansion",
  "SessionStart",
  "SessionEnd",
  "Stop",
  "StopFailure",
  "SubagentStart",
  "SubagentStop",
  "PreCompact",
  "PostCompact",
  "PreModelSwitch",
  "PostModelSwitch",
  "PermissionRequest",
  "PermissionDenied",
  "Setup",
  "TeammateIdle",
  "TaskCreated",
  "TaskCompleted",
  "Elicitation",
  "ElicitationResult",
  "ConfigChange",
  "WorktreeCreate",
  "WorktreeRemove",
  "InstructionsLoaded",
  "CwdChanged",
  "FileChanged",
  "DirectoryAdded",
  "MessageDisplay",
] as const;

/** 全部合法 hook 事件名的字面量联合（由 HOOK_EVENTS 元组推导，保证逐字一致）。 */
export type HookEventName = (typeof HOOK_EVENTS)[number];

/** 事件名总数（应恒等于 33）。 */
export const HOOK_EVENT_COUNT = HOOK_EVENTS.length;
