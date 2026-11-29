/**
 * textSanitize.test —— 原 `Yg` 文本消毒的差分对拍。
 *
 * `referenceYg` 是把原 bundle（`webview/index.original.js` @3428120 / @3602962–3603000）里
 * 的常量与函数逐字搬过来的参照实现；本文件的断言全部是「我方实现 === 参照实现」，
 * 而不是「看起来合理」。任何一边改动都会被这条差分抓到。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { dropLoneSurrogates, isWellFormedText, sanitizeVisibleText } from "../textSanitize";

/* ── 参照实现（逐字来自原 bundle） ─────────────────────────────────── */
const ref_lPe = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ref_sPe =
  typeof (String.prototype as unknown as { isWellFormed?: () => boolean }).isWellFormed === "function"
    ? Function.prototype.call.bind(
        (String.prototype as unknown as { isWellFormed: () => boolean }).isWellFormed,
      ) as (s: string) => boolean
    : undefined;
const ref_HV = /[\x00-\x08\x0E-\x1F\x7F-\x9F]/g;
const ref_XWe = /(?![\u200C\u200D])[\p{Cf}\u2028\u2029]/gu;
const ref_G$t = /[\u001b\u0080-\u009f]/g;
const ref_Z$t = 8;

function ref_qD(e: string): string {
  if (ref_sPe && ref_sPe(e)) return e;
  return e.replace(ref_lPe, "");
}

function referenceYg(e: string): string {
  let t = e.replace(ref_G$t, "").replace(ref_HV, "").replace(/[\v\f\r]/g, "");
  for (let n = 0; n < ref_Z$t; n++) {
    const i = ref_qD(t.replace(ref_XWe, ""));
    if (i === t) return t;
    t = i;
  }
  return t.replace(/[\ud800-\udfff]/g, "").replace(ref_XWe, "");
}
/* ────────────────────────────────────────────────────────────────── */

const CORPUS: string[] = [
  "",
  "plain text",
  "中文正文，含标点。",
  "emoji 🚀🧪 与组合字 é",
  "\u001b[31mred\u001b[0m text",
  "\u001b]0;title\u0007window",
  "C0:\u0000\u0001\u0007\u0008\u000e\u001f end",
  "C1:\u0080\u009b\u009f end",
  "vertical:\u000b\u000c\r end",
  "soft:\u200b\u2060\u2066text\u2069\u200f",
  "line\u2028para\u2029sep",
  "zwnj\u200c zwj\u200d kept",
  "bidi:\u202a\u202b\u202c\u202d\u202e reordered",
  `lone high: ${String.fromCharCode(0xd83d)}!`,
  `lone low: ${String.fromCharCode(0xde80)}!`,
  `mixed ${String.fromCharCode(0xd83d)}${String.fromCharCode(0xde80)} pair`,
  `nested ${String.fromCharCode(0xd83d)}${String.fromCharCode(0xdc00)}${String.fromCharCode(0xd83d)}`,
  "tool result:\n```js\nconst a = 1;\n```\u001b[0m",
  "\u001b\u0000\u200b\u2028mixed bag\u0085\u009f",
];

test("sanitizeVisibleText 与原版 Yg 逐字等价（19 例差分）", () => {
  for (const input of CORPUS) {
    assert.equal(sanitizeVisibleText(input), referenceYg(input), `input=${JSON.stringify(input)}`);
  }
});

test("ESC/C0/C1/\\v\\f\\r 一律剥除", () => {
  assert.equal(sanitizeVisibleText("\u001b[1mA\u0000B\u0085C\vD\fE\rF"), "[1mABCDEF");
});

test("格式符剥除，但 ZWNJ/ZWJ 保留", () => {
  assert.equal(sanitizeVisibleText("a\u200bb\u200cc\u200dd\u2066e"), "ab\u200cc\u200dde");
});

test("孤立代理项剥除，合法代理对（emoji）保留", () => {
  const lone = `${String.fromCharCode(0xd83d)}x${String.fromCharCode(0xde80)}`;
  assert.equal(sanitizeVisibleText(lone), "x");
  assert.equal(sanitizeVisibleText("🚀"), "🚀");
});

test("isWellFormedText / dropLoneSurrogates 与参照实现一致", () => {
  for (const input of CORPUS) {
    if (ref_sPe) assert.equal(isWellFormedText(input), ref_sPe(input), `input=${JSON.stringify(input)}`);
    assert.equal(dropLoneSurrogates(input), ref_qD(input), `input=${JSON.stringify(input)}`);
  }
});
