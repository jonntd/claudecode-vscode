/**
 * permissionModes —— 权限模式常量、模式能力标志表与 UI 枚举
 * （原始符号: bundle.pretty.js 96285-96393 + 96394-96396 常量）。
 *
 * 来源：
 *   - `XT` @96285 → PERMISSION_MODES（字母序 6 项）
 *   - `rzn/ozn` @96286-96287 → PERMISSION_MODES_VARIANTS（数组拷贝）
 *   - `V1` @96288 → normalizeMode（"manual" → "default"）
 *   - `Cto` @96291 → SET_PERMISSION_MODE_ERROR（文案内嵌 XT.join）
 *   - `xto` @96292-96386 → MODE_CAPABILITY_FLAGS（11 个标志 × 7 属性，全部逐条；
 *     尾部三个空 spread `{}` 为构建期占位，逐字保留为注释）
 *   - `izn/szn/azn/lzn/czn/uzn/dzn` @96387-96393 → 通知/vim/时间格式/终端/主题/检查频率枚举
 *   - `pzn/fzn` @96394-96395 → 100000/1000000 数值常量
 *
 * 可观察字符串（模式名/标志名/枚举值）逐字一致。
 */

/** `XT`：权限模式全集（字母序） */
export const PERMISSION_MODES = ["acceptEdits", "auto", "bypassPermissions", "default", "dontAsk", "plan"];
/** `rzn/ozn`：数组拷贝变体 */
export const PERMISSION_MODES_VARIANTS = [...PERMISSION_MODES];
export type PermissionMode = (typeof PERMISSION_MODES)[number];

/** `V1`：模式归一化（"manual" 是 "default" 的旧别名） */
export function normalizeMode(mode: string): string {
  return mode === "manual" ? "default" : mode;
}

/** `Cto`：set permission mode 失败文案（内嵌 XT.join） */
export const SET_PERMISSION_MODE_ERROR = `Cannot set permission mode: must be one of ${PERMISSION_MODES.join(", ")}`;

/** 模式能力标志的 7 个属性 */
export interface ModeCapabilityFlag {
  bypassImmune: boolean;
  waivableInBypass: boolean;
  classifierRouted: boolean;
  autoModeDeny: boolean;
  hostPersonOnly: boolean;
  localProjectionOnly: boolean;
  servedUnplaceable: boolean;
}

/** `xto`：模式能力标志表（11 项全部逐条；尾部 `...{}` 空占位按源保留注释） */
export const MODE_CAPABILITY_FLAGS: Record<string, ModeCapabilityFlag> = {
  dangerousRemoval: {
    bypassImmune: true,
    waivableInBypass: true,
    classifierRouted: true,
    autoModeDeny: true,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  backgroundOperator: {
    bypassImmune: false,
    waivableInBypass: false,
    classifierRouted: true,
    autoModeDeny: false,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  suspiciousWindowsPath: {
    bypassImmune: false,
    waivableInBypass: false,
    classifierRouted: true,
    autoModeDeny: false,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  isolatePeerMachines: {
    bypassImmune: true,
    waivableInBypass: false,
    classifierRouted: false,
    autoModeDeny: false,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  restrictedMode: {
    bypassImmune: true,
    waivableInBypass: false,
    classifierRouted: false,
    autoModeDeny: false,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  outsideReadsBlocked: {
    bypassImmune: true,
    waivableInBypass: false,
    classifierRouted: false,
    autoModeDeny: false,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  claudeSettingsFile: {
    bypassImmune: false,
    waivableInBypass: false,
    classifierRouted: false,
    autoModeDeny: false,
    hostPersonOnly: true,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  internalHardDeny: {
    bypassImmune: false,
    waivableInBypass: false,
    classifierRouted: false,
    autoModeDeny: false,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: true,
  },
  connectorFileSend: {
    bypassImmune: true,
    waivableInBypass: false,
    classifierRouted: false,
    autoModeDeny: false,
    hostPersonOnly: false,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  unfinishedCheck: {
    bypassImmune: true,
    waivableInBypass: false,
    classifierRouted: false,
    autoModeDeny: false,
    hostPersonOnly: true,
    localProjectionOnly: false,
    servedUnplaceable: false,
  },
  // 构建期空 spread 占位（源 96383-96385 `...{}` × 3，逐字保留语义）
};

/** `izn`：通知模式枚举 */
export const NOTIFICATION_MODES = ["auto", "iterm2", "terminal_bell", "iterm2_with_bell", "kitty", "ghostty", "notifications_disabled"];
/** `szn`：vim 模式枚举 */
export const VIM_MODES = ["normal", "vim"];
/** `azn`：时间格式枚举 */
export const TIME_FORMAT_MODES = ["auto", "12-hour", "24-hour", "24-hour-utc"];
/** `lzn`：终端枚举 */
export const TERMINAL_MODES = ["auto", "tmux", "iterm2", "in-process"];
/** `czn`：主题枚举 */
export const THEME_MODES = ["dark", "light", "light-daltonized", "dark-daltonized", "light-ansi", "dark-ansi"];
/** `uzn`：主题枚举（含 auto） */
export const THEME_MODES_WITH_AUTO = ["auto", ...THEME_MODES];
/** `dzn`：检查频率枚举 */
export const CHECK_FREQUENCY_MODES = ["auto", "alwaysAsk", "disabled"];
/** `pzn`：上限常量 1 */
export const CAP_LIMIT_100K = 100000; // pzn
/** `fzn`：上限常量 2 */
export const CAP_LIMIT_1M = 1000000; // fzn
