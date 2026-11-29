/**
 * textSanitize —— 终端/模型文本的可见性消毒（原 `lPe` / `sPe` / `qD` / `G$t` / `HV` / `XWe` / `Z$t` / `Yg`
 * @3428120–3602998）。
 *
 * 为什么需要：tool result / notice / slash 输出里会夹带 ESC 序列、C0/C1 控制符、
 * 双向覆盖（U+202A–U+202E）、零宽与其它 Unicode 格式符、以及（消息被截断时产生的）
 * 孤立代理项。直接塞进 DOM 会渲染成豆腐块、错位、或把整行文本顺序翻转。
 *
 * 逐字对齐原版的三段式：
 *   1. 先剥 ESC/C1、C0、`\v\f\r`；
 *   2. 再最多 8 轮 `toWellFormed` + 剥格式符（保留 ZWNJ/ZWJ），稳定即停；
 *   3. 最后兜底剥掉所有代理项与格式符（第 2 步迭代 8 轮仍未收敛时）。
 */

/** 原 G$t —— ESC 与 C1 控制符 */
const ESC_AND_C1 = /[\u001b\u0080-\u009f]/g;
/** 原 HV —— C0 控制符与 DEL/C1 */
const C0_CONTROLS = /[\x00-\x08\x0E-\x1F\x7F-\x9F]/g;
/** 原 `[\v\f\r]` */
const VERTICAL_WHITESPACE = /[\v\f\r]/g;
/** 原 XWe —— 除 ZWNJ(200C)/ZWJ(200D) 之外的 Cf 与行/段分隔符 */
const FORMAT_CHARS = /(?![\u200C\u200D])[\p{Cf}\u2028\u2029]/gu;
/** 原 lPe —— 孤立代理项 */
const LONE_SURROGATES = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
/** 原 Z$t —— 迭代上限 */
const MAX_ROUNDS = 8;

const proto = String.prototype as unknown as { isWellFormed?: () => boolean };
const nativeIsWellFormed = typeof proto.isWellFormed === "function" ? proto.isWellFormed : undefined;

/** 原 sPe —— 是否已是良构 UTF-16 */
export function isWellFormedText(text: string): boolean {
  if (nativeIsWellFormed !== undefined) return nativeIsWellFormed.call(text);
  return !LONE_SURROGATES.test(text);
}

/** 原 qD —— 良构就原样返回，否则剥掉孤立代理项 */
export function dropLoneSurrogates(text: string): string {
  if (isWellFormedText(text)) return text;
  return text.replace(LONE_SURROGATES, "");
}

/**
 * 原 Yg @3602998 —— 文本消毒。
 *   注意第 2 步迭代收敛后就 return（不再剥代理项），只有 8 轮仍未收敛才走第 3 步兜底。
 */
export function sanitizeVisibleText(text: string): string {
  let current = text.replace(ESC_AND_C1, "").replace(C0_CONTROLS, "").replace(VERTICAL_WHITESPACE, "");
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const next = dropLoneSurrogates(current.replace(FORMAT_CHARS, ""));
    if (next === current) return current;
    current = next;
  }
  return current.replace(/[\uD800-\uDFFF]/g, "").replace(FORMAT_CHARS, "");
}
