/**
 * ID 字符串校验工具（模块 `my`）。
 *
 * 来源：vendor/bundle.pretty.js 981-994（rR、p2、常量 poe/Bnt/Hnt/Wyr 与模块 init `my`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   rR   → identityString（恒等函数；用作惰性 setter 的默认取值）
 *   p2   → isIdLikeString（1-128 个 [\w-] 字符）
 *   poe  → ID_FRAGMENT_1_63（正则片段 "[\\w-]{1,63}"）
 *   Bnt  → ID_1_63_REGEX（^<poe>$；产物内无其他调用点，按原样保留）
 *   Hnt  → ID_1_128_REGEX（/^[\w-]{1,128}$/）
 *   Wyr  → ACCOUNT_ID_REGEX（^a(?:<poe>-)?[0-9a-f]{16}$；产物内无其他调用点，按原样保留）
 *   my   → （模块 init：构造上述三个正则常量，本文件以模块级 const 承载）
 */

/** rR → identityString：恒等函数。产物中用于 mainAgentId 的惰性赋值（`??= rR(e)`）。 */
export function identityString(value: string): string {
  return value;
}

/** poe → ID_FRAGMENT_1_63：可复用的正则片段。 */
const ID_FRAGMENT_1_63 = "[\\w-]{1,63}";

/** Bnt → ID_1_63_REGEX：整串 1-63 个 [\w-]。 */
const ID_1_63_REGEX = new RegExp(`^${ID_FRAGMENT_1_63}$`);
void ID_1_63_REGEX;

/** Hnt → ID_1_128_REGEX：整串 1-128 个 [\w-]。 */
const ID_1_128_REGEX = /^[\w-]{1,128}$/;

/** Wyr → ACCOUNT_ID_REGEX：`a` + 可选 `<片段>-` 前缀 + 16 位十六进制。 */
const ACCOUNT_ID_REGEX = new RegExp(`^a(?:${ID_FRAGMENT_1_63}-)?[0-9a-f]{16}$`);
void ACCOUNT_ID_REGEX;

/** p2 → isIdLikeString：是否为 1-128 个 [\w-] 字符的 ID 形字符串。 */
export function isIdLikeString(value: string): boolean {
  return ID_1_128_REGEX.test(value);
}
