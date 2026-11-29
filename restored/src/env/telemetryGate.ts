/**
 * 遥测开关（UC 模块）：essential-traffic / no-telemetry / default 三档判定。
 *
 * 来源：vendor/bundle.pretty.js 16983-16994
 *   - [16983-16988]  MC → getTelemetryMode
 *   - [16989-16991]  pK → isEssentialTrafficOnly
 *   - [16992-16994]  UC 模块装配（init 调 Qo()，env 帮手依赖）
 *
 * 原始压缩符号 → 新命名对照表：
 *   MC   → getTelemetryMode
 *   pK   → isEssentialTrafficOnly
 *   xt   → isTruthyEnvValue（src/core/envBooleans）
 */

import { isTruthyEnvValue } from "../core/envBooleans";

/** 遥测模式三档。 */
export type TelemetryMode = "essential-traffic" | "no-telemetry" | "default";

/**
 * MC（@16983-16988）：遥测模式判定（优先级忠实）。
 * CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC → "essential-traffic"；
 * DISABLE_TELEMETRY → "no-telemetry"；
 * DO_NOT_TRACK（xt 语义）→ "no-telemetry"；
 * 其余 → "default"。
 */
export function getTelemetryMode(): TelemetryMode {
  if (process.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC) return "essential-traffic";
  if (process.env.DISABLE_TELEMETRY) return "no-telemetry";
  if (isTruthyEnvValue(process.env.DO_NOT_TRACK)) return "no-telemetry";
  return "default";
}

/** pK（@16989-16991）：是否仅允许必要流量。 */
export function isEssentialTrafficOnly(): boolean {
  return getTelemetryMode() === "essential-traffic";
}
