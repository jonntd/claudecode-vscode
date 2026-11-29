/**
 * env/字符串布尔解析工具。
 *
 * 来源：vendor/bundle.pretty.js 844-861。
 *
 * 原始压缩符号 → 新命名对照表：
 *   xt → isTruthyEnvValue
 *   Za → isFalsyEnvValue
 *   Ls → isSafeRelativePath
 */

/**
 * xt → isTruthyEnvValue：env 值的真值解析。
 * falsy/空 → false；boolean 原样；字符串小写去空白后命中 "1"/"true"/"yes"/"on" → true。
 */
export function isTruthyEnvValue(value: unknown): boolean {
  if (!value) return false;
  if (typeof value === "boolean") return value;
  const normalized = String(value).toLowerCase().trim();
  return ["1", "true", "yes", "on"].includes(normalized);
}

/**
 * Za → isFalsyEnvValue：env 值的假值解析（xt 的反义解析，语义独立实现）。
 * undefined → false；boolean 取反；字符串小写去空白后命中 "0"/"false"/"no"/"off" → true。
 */
export function isFalsyEnvValue(value: unknown): boolean {
  if (value === undefined) return false;
  if (typeof value === "boolean") return !value;
  const normalized = String(value).toLowerCase().trim();
  return ["0", "false", "no", "off"].includes(normalized);
}

/**
 * Ls → isSafeRelativePath：判断字符串是否为可安全用作相对路径/分支名等标识的
 * 受限字符集路径：不得以 `-` 或 `/` 开头；不含 `..`；不含 `.` 段或空段；
 * 仅允许 [a-zA-Z0-9/._+@-]。
 */
export function isSafeRelativePath(value: string): boolean {
  if (!value || value.startsWith("-") || value.startsWith("/")) return false;
  if (value.includes("..")) return false;
  if (value.split("/").some((segment) => segment === "." || segment === "")) return false;
  return /^[a-zA-Z0-9/._+@-]+$/.test(value);
}
