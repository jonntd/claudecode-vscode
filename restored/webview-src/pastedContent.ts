/**
 * pastedContent —— `<pasted_content>` 包裹体的分词与重写（原 `_8` @3685789 /
 * `A$e` / `D$e` / `pKt` / `hKt` / `fKt` / `mKt` / `gKt`，以及包装器 `VN` @3696523）。
 *
 * 粘贴大段内容时，客户端把它整段塞进
 *
 *   <pasted_content id="a1b2">
 *   …正文…
 *   </pasted_content id="a1b2">
 *
 * 渲染时若只想展示其中一段（`D$e(text, id)`），就要把其它块「拼接回自然文本」：
 * 相邻块之间该不该补换行，取决于前一块行尾、后一块行首的标点与缩进 —— 下面的
 * `rewrite` 逐字照抄原版的这套判定，别按直觉简化。
 */

/** 原 `fKt`：会被粘贴块「吸附」的行尾标点（表示句子还没结束） */
const TRAILING_OPEN = /[([{"'`]/;
/** 原 `mKt`：句末标点集 */
const SENTENCE_END = /[)\]}"'`.,;:!?]/;

/** 原 `hKt`：拼结束标签 */
export function closingTag(id: string): string {
  return `</pasted_content id="${id}">\n`;
}

/** 原 `pKt`：id 必须是 4 位小写十六进制 */
export function isBlockId(candidate: string): boolean {
  if (candidate.length !== 4) return false;
  for (let i = 0; i < candidate.length; i += 1) {
    const code = candidate.charCodeAt(i);
    if (!((code >= 48 && code <= 57) || (code >= 97 && code <= 102))) return false;
  }
  return true;
}

/** 原 `gKt`：从 `from` 起跳过句末标点，判断是否到达文本结尾或空白 */
export function endsSentence(text: string, from = 0, to = text.length): boolean {
  let i = from;
  while (i < to && SENTENCE_END.test(text[i])) i += 1;
  return i >= to || /\s/.test(text[i]);
}

export type PastedPart =
  | { kind: "text"; text: string }
  | { kind: "block"; id: string; body: string; raw: string };

const OPEN = '<pasted_content id="';

/** 原 `_8`：把带包裹体的文本切成 文本/块 交替的序列 */
export function tokenize(text: string): PastedPart[] {
  const parts: PastedPart[] = [];
  let consumed = 0;
  let cursor = 0;
  for (;;) {
    const open = text.indexOf(OPEN, cursor);
    if (open === -1) break;
    const idAt = open + OPEN.length;
    const id = text.slice(idAt, idAt + 4);
    if (!isBlockId(id) || !text.startsWith('">\n', idAt + 4)) {
      cursor = idAt;
      continue;
    }
    const bodyStart = idAt + 4 + 3;
    const close = closingTag(id).slice(0, -1);
    const closeAt = text.indexOf(`\n${close}`, bodyStart - 1) + 1;
    if (closeAt === 0) break;
    // 块前最多吃掉两个换行（它们属于包裹体，不属于正文）
    let rawStart = open;
    for (let i = 0; i < 2 && rawStart > consumed && text[rawStart - 1] === "\n"; i += 1) rawStart -= 1;
    if (rawStart > consumed) parts.push({ kind: "text", text: text.slice(consumed, rawStart) });
    consumed = closeAt + close.length;
    // 块后最多吃掉两个换行
    for (let i = 0; i < 2 && text[consumed] === "\n"; i += 1) consumed += 1;
    parts.push({ kind: "block", id, body: text.slice(bodyStart, closeAt - 1), raw: text.slice(rawStart, consumed) });
    cursor = consumed;
  }
  if (consumed < text.length) parts.push({ kind: "text", text: text.slice(consumed) });
  return parts;
}

/** 原 `A$e`：去掉包裹体、只留内容（用于纯文本展示） */
export function stripWrappers(text: string): string {
  const parts = tokenize(text);
  if (parts.length === 1 && parts[0].kind === "text") return text;
  return parts.map((part) => (part.kind === "text" ? part.text : part.body)).join("");
}

/**
 * 原 `D$e`：把除 `id` 之外的粘贴块拼回自然文本，只留这一块的正文。
 * `id` 不在文本里时原样返回（此时调用方等于不做任何处理）。
 */
export function rewrite(text: string, id: string): string {
  const parts = tokenize(text);
  if (!parts.some((part) => part.kind === "block" && part.id === id)) return text;
  let out = "";
  let pendingBreak = false;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const next = parts[index + 1];
    const nextIsKept = next?.kind === "block" && next.id === id;
    if (part.kind === "text" || part.id !== id) {
      let piece = part.kind === "text" ? part.text : part.raw;
      if (pendingBreak) piece = piece.replace(/^\s+/, "");
      if (nextIsKept && next.kind === "block" && next.body.includes("\n")) piece = piece.replace(/\s+$/, "");
      if (piece === "") continue;
      if (pendingBreak && out !== "") out += "\n";
      out += piece;
      pendingBreak = false;
      continue;
    }
    const multiline = part.body.includes("\n");
    let back = out.length;
    while (back > 0 && TRAILING_OPEN.test(out[back - 1])) back -= 1;
    const startsFresh = back === 0 || /\s/.test(out[back - 1]);
    if ((multiline || pendingBreak || !startsFresh) && out !== "") out += "\n";
    out += part.body;
    const after = next === undefined ? "" : next.kind === "text" ? next.text : next.raw;
    pendingBreak = multiline || nextIsKept || /^\s\s/.test(after) || !endsSentence(after);
  }
  return out;
}

/**
 * 原 `VN`：只有「人类发送 + 显式引用某块」时才重写，其余一律原样。
 * 这是渲染路径上唯一的入口，别在别处绕开它。
 */
export function withPastedRewrite(text: string, origin: unknown, id: unknown): string {
  if (id === undefined) return text;
  if ((origin as { kind?: string } | undefined)?.kind !== "human") return text;
  return rewrite(text, String(id));
}
