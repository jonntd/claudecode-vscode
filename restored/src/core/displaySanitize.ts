/**
 * displaySanitize —— 展示层清洗：隐藏字符掩蔽 / worktree 名称校验 / 单行截断
 * （原始符号: bundle.pretty.js 56747-57030 前段）。
 *
 * 内容：
 *   - `TKt/kKt/RKt/uke/Zx/fS` → 隐藏/控制字符检测与掩蔽
 *     （Cc/Cf/Zl/Zp/Default_Ignorable/U+2800/非空格 Zs + 代理对；
 *      "<label> is not shown here because it holds hidden or control characters"）
 *   - `OKt/PKt/D6` → worktree 名称 UI 校验（≤64 字符、[A-Za-z0-9._-]、
 *     无 ".."、不以 "."/".lock" 结尾、不可为 ".git"）—— worktree 创建对话框文案逐字
 *   - `dke/L6` → 引号类字符与前置组合标记（display 引号统一为 '）
 *   - `DKt/LKt/NKt` → POSIX 风格 ANSI 剥离（CSI + OSC/DCO/SOS/PM/APC，最多 4 遍）
 *   - `IKt/Xx/UKt` → 单行展示文本：ANSI→空格、双空格折叠、NFC、反引号类→'、
 *     剥前置组合标记、截断（默认 160，转义序列感知切点）
 *   - `MKt/Q8r/pke` → 省略号截断（默认 2000）+ 不可见字符类 + 引号包裹的中段截断
 *
 * 命名对照：
 *   TKt→HIDDEN_CHARS_RE   kKt→hasHiddenOrFormattingChar  RKt→SURROGATE_RE
 *   uke→isHiddenOrSurrogate                              Zx→maskHiddenChars
 *   fS→maskHiddenPath     OKt→WORKTREE_NAME_RE           PKt→isDotGitName
 *   D6→validateWorktreeName  dke→QUOTE_LIKE_GLOBAL       L6→LEADING_COMBINING_MARKS_GLOBAL
 *   DKt→POSIX_ANSI_ESCAPE_GLOBAL  LKt→MAX_ANSI_PASSES     NKt→stripAnsiPosix
 *   IKt→sanitizeOneLine   Xx→truncateDisplayText         UKt→cutBeforeTruncatedEscape
 *   MKt→ellipsisTruncate  Q8r→INVISIBLE_OR_UNKNOWN_RE    pke→formatQuotedTruncated
 *   ha→INVISIBLE_CLASS    ese→（并入 INVISIBLE_CLASS）
 *
 * 基础原语复用 stringSanitize（by/yw/CH/ma/Gie 的还原实现）。
 */

import {
  stripLoneSurrogates,
  collapseWhitespace,
  stripAnsiAndControl,
  truncateHeadUtf16,
  truncateMiddle,
} from "./stringSanitize";

// ---------------------------------------------------------------------------
// 隐藏/控制字符检测与掩蔽（原始 TKt/kKt/RKt/uke/Zx/fS）
// ---------------------------------------------------------------------------

/** `TKt`：隐藏/格式字符类（Cc/Cf/Zl/Zp/Default_Ignorable/盲文空 U+2800 + 非空格 Zs） */
const HIDDEN_CHARS_RE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?!\u0020)\p{Zs}/u;

/** `kKt`：是否含隐藏/格式字符 */
export function hasHiddenOrFormattingChar(text: string): boolean {
  return HIDDEN_CHARS_RE.test(text);
}

/** `RKt`：代理对 */
const SURROGATE_RE = /\p{Cs}/u;

/** `uke`：隐藏/格式字符或代理对 */
export function isHiddenOrSurrogate(text: string): boolean {
  return hasHiddenOrFormattingChar(text) || SURROGATE_RE.test(text);
}

/** `Zx`：任一行含隐藏字符时整段掩蔽 */
export function maskHiddenChars(text: string, label: string): string {
  return text.split(/\r?\n/).some(isHiddenOrSurrogate)
    ? `${label} is not shown here because it holds hidden or control characters`
    : text;
}

/** `fS`：路径掩蔽（单值形态） */
export function maskHiddenPath(pathText: string): string {
  return isHiddenOrSurrogate(pathText)
    ? "a path not shown here because it holds hidden or control characters"
    : pathText;
}

// ---------------------------------------------------------------------------
// worktree 名称校验（原始 OKt/PKt/D6 —— 创建对话框文案逐字）
// ---------------------------------------------------------------------------

/** `OKt`：名称字符集 */
const WORKTREE_NAME_RE = /^[a-zA-Z0-9._-]+$/;

/** `PKt`：名称是否为 .git（忽略大小写与尾点） */
function isDotGitName(name: string): boolean {
  return name.toLowerCase().replace(/\.+$/, "") === ".git";
}

/** `D6`：worktree 名称校验（合法返回 null，非法返回提示文案） */
export function validateWorktreeName(name: string | undefined): string | null {
  if (!name) return "Name is required";
  if (name.length > 64) return "Name must be 64 characters or fewer";
  if (!WORKTREE_NAME_RE.test(name)) return "Only letters, numbers, dots, hyphens, and underscores";
  if (name === "." || name === ".." || name.includes("..")) return 'Name cannot be "." or ".." or contain ".."';
  if (name.endsWith(".") || name.endsWith(".lock")) return 'Name cannot end with "." or ".lock"';
  if (isDotGitName(name)) return 'Name cannot be ".git"';
  return null;
}

// ---------------------------------------------------------------------------
// 展示清洗原语（原始 dke/L6/DKt/LKt/NKt/gR 局部）
// ---------------------------------------------------------------------------

/** `dke`：引号类字符（全角/弯引号/prime 族等 → '） */
const QUOTE_LIKE_GLOBAL =
  /[\p{Pi}\p{Pf}\u201a\u201e\u201f\u2e32\u2e34\u2e41\u2e49\u2e42\u3003\u300c-\u300f\ufe41-\ufe44\u301d-\u301f\u275b-\u2760\u276e\u276f\u{1f676}-\u{1f678}\u2032-\u2037\u2057\u02b9\u02ba\u0374\u02bd-\u02bf\u02c8\u02d2\u02d3\u02ca\u02ce\u02cf\u02dd\u02f4-\u02f6\u02ee\u00b4\u0384\u0385\u1fbd\u1fbf\u1fcd-\u1fcf\u1fdd-\u1fdf\u1ffd\u1ffe\u05f3\u05f4\u0559-\u055b\u07f4\u07f5\ua67f\ua78b\ua78c\uff02\uff07\uff62\uff63]/gu;

/** `L6`：前置组合标记（前邻为空格/标点/开头时） */
const LEADING_COMBINING_MARKS_GLOBAL = /(?<![^\s\p{P}])\p{M}+/gu;

/** `DKt`：POSIX 风格 ANSI 转义（CSI + OSC/DCS/SOS/PM/APC） */
const POSIX_ANSI_ESCAPE_GLOBAL = /\x1b[[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e]|\x1b[\]PX^_][^\x1b\x07]*(?:\x07|\x1b\\)/g;
/** `LKt`：最多剥离遍数 */
const MAX_ANSI_PASSES = 4;

/** `NKt`：反复剥离 ANSI 直到稳定（≤4 遍，防嵌套重组） */
export function stripAnsiPosix(text: string): string {
  let current = text;
  for (let pass = 0; pass < MAX_ANSI_PASSES; pass++) {
    const next = current.replace(POSIX_ANSI_ESCAPE_GLOBAL, "");
    if (next === current) break;
    current = next;
  }
  return current;
}

/** `gR`（局部）：Cc/Cf/行分隔符连片 → 单空格 */
function replaceControlRunsWithSpace(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ");
}

/** `IKt`：单行净化 —— 孤立代理 → ANSI 4 遍剥离 → 控制连片转空格 → 双空格折叠 → trim */
function sanitizeOneLine(text: string): string {
  return replaceControlRunsWithSpace(stripAnsiPosix(stripLoneSurrogates(text)))
    .replace(/ {2,}/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// 截断（原始 Xx/UKt/MKt/Q8r/pke）
// ---------------------------------------------------------------------------

/** `UKt`：按 UTF-16 上限截头；若切点落在转义序列中间则整段回退到序列之前 */
function cutBeforeTruncatedEscape(text: string, maxLength: number): string {
  const head = truncateHeadUtf16(text, maxLength * 8);
  if (head.length === text.length) return head;
  const partial = /\x1b(?:[\]PX^_][^\x1b\x07]*\x1b?|\[[\x30-\x3f]*[\x20-\x2f]*)$/.exec(head);
  if (partial === null) return head;
  const tail = text.slice(partial.index);
  const complete = tail[1] === "["
    ? /^\x1b[[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e]/.test(tail)
    : /^\x1b[\]PX^_][^\x1b\x07]*(?:\x07|\x1b\\)/.test(tail);
  return complete ? head.slice(0, partial.index) : head;
}

/** `MKt`：超长加省略号（默认 2000） */
export function ellipsisTruncate(text: string, maxLength = 2000): string {
  return text.length > maxLength ? `${truncateHeadUtf16(text, maxLength)}…` : text;
}

/** `Xx`：单行展示文本（默认 160）—— 净化 → NFC → 反引号类→' → 剥前置组合标记 → 截断 */
export function truncateDisplayText(text: string, maxLength = 160): string {
  return ellipsisTruncate(
    sanitizeOneLine(cutBeforeTruncatedEscape(text, maxLength))
      .normalize("NFC")
      .replace(/[`\uff40\u02cb\u1fef\u2035]/g, "'")
      .replace(LEADING_COMBINING_MARKS_GLOBAL, ""),
    maxLength,
  );
}

/** `ha/ese`：不可见字符类（Cc/Cf/Cs/Co/Cn/U2028/2029/Default_Ignorable/U+2800） */
const INVISIBLE_CLASS = "\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Cn}\\u2028\\u2029\\p{Default_Ignorable_Code_Point}\\u2800";

/** `Q8r`：非空格空白或不可见字符 */
export const INVISIBLE_OR_UNKNOWN_RE = new RegExp(`[^\\S ]|[${INVISIBLE_CLASS}]`, "u");

/** `pke`：引号包裹的展示文本（可选 head/tail 中段截断；引号类统一为 '） */
export function formatQuotedTruncated(text: string, clip?: { head: number; tail: number } | undefined): string {
  const cleaned = collapseWhitespace(stripAnsiAndControl(stripLoneSurrogates(text).replace(/\s+/g, " ")))
    .normalize("NFC")
    .replace(QUOTE_LIKE_GLOBAL, "'")
    .replace(/["ʻʼ]/g, "'")
    .replace(LEADING_COMBINING_MARKS_GLOBAL, "")
    .trim();
  if (!cleaned) return "";
  return `“${clip ? truncateMiddle(cleaned, clip.head, clip.tail, () => "…") : cleaned}”`;
}
