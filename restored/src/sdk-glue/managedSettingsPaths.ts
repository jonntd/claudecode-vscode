/**
 * managedSettingsPaths —— SDK 胶水层：受管(managed)设置路径（三平台默认值 +
 * managed-settings.d drop-in 目录，带惰性缓存）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [94521-94536]  状态袋（managedFilePath/dropInDir 惰性缓存） kje
 *   - [94537-94540]  per-host 单例 + 读取入口                      aBn/Rje
 *   - [94541-94552]  平台默认值（cBn 空钩子 + switch）             lBn/cBn
 *
 * 原始压缩符号 → 新命名对照表：
 *   kje  → ManagedSettingsPathState
 *   aBn  → managedSettingsPathState
 *   Rje  → managedFilePathOf（= aBn.getManagedFilePath() 的模块级入口）
 *   lBn  → defaultManagedSettingsFilePath
 *   cBn  → platformOverrideForManagedSettings（本构建中恒 undefined 的空钩子）
 *   Tje  → path（node:path，仅 join）
 *   _E   → getPlatformKind（../env/platformInfo）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - macOS   默认受管文件路径：/Library/Application Support/ClaudeCode
 *   - Windows 默认受管文件路径：C:\Program Files\ClaudeCode
 *   - 其余平台默认受管文件路径：/etc/claude-code
 *   - drop-in 目录：<受管文件路径>/managed-settings.d
 *   - clearDropInDir 只清 drop-in 缓存；reset 两者皆清。
 */

import * as path from "path";

import { getPlatformKind } from "../env/platformInfo";

/**
 * `kje`（@94521-94536）→ ManagedSettingsPathState：受管设置路径状态袋。
 * managedFilePath 与 dropInDir 各自惰性求值并缓存。
 */
export class ManagedSettingsPathState {
  managedFilePath: string | undefined = void 0;
  dropInDir: string | undefined = void 0;

  /** `getManagedFilePath`：惰性求默认路径（cBn 钩子 → 平台 switch）。 */
  getManagedFilePath(): string {
    return (this.managedFilePath ??= defaultManagedSettingsFilePath());
  }

  /** `getDropInDir`：join(managedFilePath, "managed-settings.d")，惰性缓存。 */
  getDropInDir(): string {
    return (this.dropInDir ??= path.join(managedFilePathOf(), "managed-settings.d"));
  }

  /** `clearDropInDir`：仅清 drop-in 缓存。 */
  clearDropInDir(): void {
    this.dropInDir = void 0;
  }

  /** `reset`：两者皆清。 */
  reset(): void {
    this.managedFilePath = void 0;
    this.dropInDir = void 0;
  }
}

/** `aBn`（@94537）：模块级单例。 */
export const managedSettingsPathState = new ManagedSettingsPathState();

/** `Rje`（@94538-94540）→ managedFilePathOf：当前受管文件路径。 */
export function managedFilePathOf(): string {
  return managedSettingsPathState.getManagedFilePath();
}

/**
 * `lBn`（@94541-94552）→ defaultManagedSettingsFilePath：平台默认值。
 * cBn 钩子先行（本构建恒 undefined）；随后按平台分发，逐字值：
 *   macos → "/Library/Application Support/ClaudeCode"
 *   windows → "C:\Program Files\ClaudeCode"
 *   default → "/etc/claude-code"
 */
function defaultManagedSettingsFilePath(): string {
  const override = platformOverrideForManagedSettings();
  if (override !== void 0) return override;
  switch (getPlatformKind()) {
    case "macos":
      return "/Library/Application Support/ClaudeCode";
    case "windows":
      return "C:\\Program Files\\ClaudeCode";
    default:
      return "/etc/claude-code";
  }
}

/** `cBn`（@94553-94555）→ platformOverrideForManagedSettings：空钩子，恒 undefined。 */
function platformOverrideForManagedSettings(): string | undefined {
  return;
}
