/**
 * <pasted_content id="xxxx"> 粘贴块解析/还原（nye/uK）+ system-reminder 标签常量（rye 模块）。
 *
 * 来源：vendor/bundle.pretty.js 16903-16982
 *   - [16903-16905]  Y_t → closingPasteTag
 *   - [16907-16913]  Z_t → isPasteIdCharset
 *   - [16915-16970]  nye → splitPastedContent
 *   - [16971-16975]  uK → stripPastedContent
 *   - [16976-16982]  dK/X_t/vDr + rye 模块装配（"<system-reminder>" 与去 ">" 变体）
 *
 * 原始压缩符号 → 新命名对照表：
 *   Y_t  → closingPasteTag
 *   Z_t  → isPasteIdCharset
 *   nye  → splitPastedContent
 *   uK   → stripPastedContent
 *   dK   → noopInitMarker（模块级空占位）
 *   X_t  → SYSTEM_REMINDER_OPEN_TAG
 *   vDr  → SYSTEM_REMINDER_OPEN_TAG_WITHOUT_GT
 */

/** 粘贴块解析产物片段。 */
export type PastedContentPart =
  | { kind: "text"; text: string }
  | { kind: "block"; id: string; body: string; raw: string };

/** Y_t（@16903-16905）：粘贴块闭合标签（含尾部换行）。 */
function closingPasteTag(id: string): string {
  return `</pasted_content id="${id}">
`;
}

/**
 * Z_t（@16907-16913）：4 字符 paste id 合法性（0-9 或 a-f）。
 */
function isPasteIdCharset(candidate: string): boolean {
  if (candidate.length !== 4) return false;
  for (let index = 0; index < candidate.length; index++) {
    const code = candidate.charCodeAt(index);
    if (!((code >= 48 && code <= 57) || (code >= 97 && code <= 102))) return false;
  }
  return true;
}

/**
 * nye（@16915-16970）：把文本切分为 text 与 block 片段（控制流忠实）。
 * 扫描 `<pasted_content id="`（20 字符头）→ 4 字符 id（Z_t 校验）→ `">\n` 收口；
 * 闭合为 `\n</pasted_content id="id">`（起始换行算在闭合标记内，u = indexOf 后 +1）；
 * 起始位置 d 至多回退 2 个换行（与闭合前的空行对齐）；结尾位置 n 同样至多跳过 2 个换行；
 * 每个匹配记录 {kind:"block", id, body, raw}，中间夹的文本记 {kind:"text"}；
 * 找不到闭合（u === 0）即停止；残段以 text 收尾。
 */
export function splitPastedContent(text: string): PastedContentPart[] {
  const parts: PastedContentPart[] = [];
  let cursor = 0;
  let searchFrom = 0;
  for (;;) {
    const openAt = text.indexOf('<pasted_content id="', searchFrom);
    if (openAt === -1) break;
    const idStart = openAt + 20;
    const id = text.slice(idStart, idStart + 4);
    if (!isPasteIdCharset(id) || !text.startsWith(`">
`, idStart + 4)) {
      searchFrom = idStart;
      continue;
    }
    const bodyStart = idStart + 4 + 3;
    const closingTag = closingPasteTag(id).slice(0, -1);
    const closeAt =
      text.indexOf(
        `
${closingTag}`,
        bodyStart - 1,
      ) + 1;
    if (closeAt === 0) break;
    let partStart = openAt;
    for (
      let trim = 0;
      trim < 2 &&
      partStart > cursor &&
      text[partStart - 1] ===
        `
`;
      trim++
    ) {
      partStart--;
    }
    if (partStart > cursor) parts.push({ kind: "text", text: text.slice(cursor, partStart) });
    cursor = closeAt + closingTag.length;
    for (
      let skip = 0;
      skip < 2 &&
      text[cursor] ===
        `
`;
      skip++
    ) {
      cursor++;
    }
    parts.push({ kind: "block", id, body: text.slice(bodyStart, closeAt - 1), raw: text.slice(partStart, cursor) });
    searchFrom = cursor;
  }
  if (cursor < text.length) parts.push({ kind: "text", text: text.slice(cursor) });
  return parts;
}

/**
 * uK（@16971-16975）：还原为无标签文本。
 * 若整体只有一个 text 片段则原样返回；否则按片段取 text 原文 / block 的 body 拼接。
 */
export function stripPastedContent(text: string): string {
  const parts = splitPastedContent(text);
  if (parts.length === 1 && parts[0].kind === "text") return text;
  return parts.map((part) => (part.kind === "text" ? part.text : part.body)).join("");
}

// ============================================================================
// rye 模块（@16976-16982）：system-reminder 标签常量
// ============================================================================

/** dK（@16976）：模块级空占位（rye init 调用点）。 */
export const noopInitMarker = () => {};

/** X_t（@16977）：system-reminder 开标签。 */
export const SYSTEM_REMINDER_OPEN_TAG = "<system-reminder>";

/** vDr（@16981，rye 装配）：去尾 ">" 的变体（"<system-reminder"）。 */
export const SYSTEM_REMINDER_OPEN_TAG_WITHOUT_GT = SYSTEM_REMINDER_OPEN_TAG.slice(0, -1);
