/**
 * 内嵌 CLI bundle —— 字符串工具：截断（代理对安全）、isWellFormed polyfill、
 * 首现截取/去后缀/计数、控制字符与 ANSI 剥离、Intl.Segmenter 图形簇清洗、
 * 固定点隐藏字符清洗与装饰记号类。与扩展侧 src/core/stringSanitize.ts 同族，
 * 独立副本。
 *
 * 来源：vendor/bundle.pretty.js 72926-73061（iFe/ZN 起于 72926/72929，处于任务分区
 * 边界 72921-72929 的空隙，随字符串工具一并还原；NZt/uFe/hQr/gQr 声明链止于
 * 73061，紧接本区间）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   iFe（@72926-72928）→ capitalizeFirst
 *   ZN（@72929-72931） → pluralize
 *   S7（@72932-72938） → truncateTextHead
 *   aDe（@72939-72945）→ truncateTextTail
 *   sFe（@72946-72949）→ roundTripUtf16
 *   yZt（@72950-72959）→ roundTripUtf16WithoutBuffer
 *   bZt（@72960）      → LONE_SURROGATE_RE
 *   SZt（@72961）      → LONE_SURROGATE_RE_GLOBAL
 *   XN（@72962-72965） → nativeIsWellFormed
 *   fQr（@72966-72969）→ nativeToWellFormed
 *   aFe（@72970-72973）→ isWellFormed
 *   EZt（@72974-72977）→ toWellFormed
 *   vZt（@72978-72981）→ cutBeforeFirst
 *   wZt（@72982-72984）→ removeSuffix
 *   CZt（@72985-72990）→ countOccurrences
 *   lFe（@72991）      → C0_C1_CONTROL_RE
 *   xZt（@72992-72994）→ collapseControlsAndWhitespace
 *   AZt（@72995）      → LINE_SEPARATOR_RE
 *   mQr（@72996）      → CONTROL_AND_LINE_RE
 *   TZt（@72997-72999）→ stripInvisibleChars
 *   kZt（@73000-73001）→ ANSI_ESCAPE_RE
 *   RZt（@73002-73035）→ renderControlChars
 *   cFe（@73036-73038）→ sanitizeForDisplay
 *   OZt（@73039-73041）→ sanitizeLooseText
 *   PZt（@73042）      → SURROGATE_GROUP_RE
 *   IZt（@73043-73045）→ dropLoneSurrogates
 *   DZt（@73046）      → INVISIBLE_CHAR_RE
 *   LZt（@73047-73056）→ stripHiddenCharsToFixedPoint
 *   NZt（@73057-73058）→ EXTRA_MARK_RANGES_SOURCE
 *   uFe（@73059-73060）→ MARK_CHAR_CLASS_SOURCE
 *   hQr（@73061）      → LONG_MARK_RUN_RE
 *   gQr（@73061）      → MARK_CHAR_RE
 *
 * 还原说明：RZt 中与变体选择符（U+FE0F/U+FE0E）、组合键帽（U+20E3）、零宽连接符
 * （U+200D）的字面比较在产物中为不可见字符字面量，此处以 \u 转义书写（字符串值
 * 逐字一致）；换行比较在产物中为含字面换行的模板串，等价于 "\n"。
 */

/** iFe → capitalizeFirst：首字符大写。 */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** ZN → pluralize：单复数形式（默认加 "s"）。 */
export function pluralize(count: number, singular: string, plural: string = singular + "s"): string {
  return count === 1 ? singular : plural;
}

/* ------------------------------------------------------------------ */
/* 截断与 UTF-16 往返（S7 / aDe / sFe / yZt，@72932-72959）              */
/* ------------------------------------------------------------------ */

/**
 * S7 → truncateTextHead：从头截取 maxLength 个 UTF-16 码元；
 * 末位恰为高代理（55296-56319）时再弃一位；经 UTF-16 往返消除残余孤立代理。
 */
export function truncateTextHead(text: string, maxLength: number): string {
  if (maxLength <= 0) return "";
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength);
  const lastCode = sliced.charCodeAt(maxLength - 1);
  return roundTripUtf16(lastCode >= 55296 && lastCode <= 56319 ? sliced.slice(0, -1) : sliced);
}

/**
 * aDe → truncateTextTail：从尾部截取 maxLength 个码元；
 * 首位恰为低代理（56320-57343）时再弃一位；同样经 UTF-16 往返。
 */
export function truncateTextTail(text: string, maxLength: number): string {
  if (maxLength <= 0) return "";
  if (text.length <= maxLength) return text;
  const sliced = text.slice(-maxLength);
  const firstCode = sliced.charCodeAt(0);
  return roundTripUtf16(firstCode >= 56320 && firstCode <= 57343 ? sliced.slice(1) : sliced);
}

/** sFe → roundTripUtf16：Buffer 存在时经 utf16le 往返消除截断产生的孤立代理。 */
function roundTripUtf16(text: string): string {
  if (typeof Buffer < "u") return Buffer.from(text, "utf16le").toString("utf16le");
  return roundTripUtf16WithoutBuffer(text);
}

/** yZt → roundTripUtf16WithoutBuffer：8192 码元分块的 Uint16Array 往返。 */
function roundTripUtf16WithoutBuffer(text: string): string {
  const pieces: string[] = [];
  for (let start = 0; start < text.length; start += 8192) {
    const end = Math.min(start + 8192, text.length);
    const codeUnits = new Uint16Array(end - start);
    for (let index = start; index < end; index++) codeUnits[index - start] = text.charCodeAt(index);
    pieces.push(String.fromCharCode(...codeUnits));
  }
  return pieces.join("");
}

/* ------------------------------------------------------------------ */
/* isWellFormed 兼容层（bZt / SZt / XN / fQr / aFe / EZt，@72960-72977）  */
/* ------------------------------------------------------------------ */

/** bZt → LONE_SURROGATE_RE：孤立高/低代理（非配对）。 */
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
/** SZt → LONE_SURROGATE_RE_GLOBAL：同上（全局）。 */
const LONE_SURROGATE_RE_GLOBAL = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

// XN/fQr：原生 String.prototype.isWellFormed/toWellFormed（ES2024；lib ES2022 下
// 经结构化探测取得，缺失为 undefined）。
const wellFormedPrototype = String.prototype as unknown as {
  isWellFormed?: (this: string) => boolean;
  toWellFormed?: (this: string) => string;
};

/** XN → nativeIsWellFormed：原生 isWellFormed 的无 this 绑定形态。 */
const nativeIsWellFormed: ((value: string) => boolean) | undefined =
  typeof wellFormedPrototype.isWellFormed === "function"
    ? (Function.prototype.call.bind(wellFormedPrototype.isWellFormed) as (value: string) => boolean)
    : undefined;

/** fQr → nativeToWellFormed：原生 toWellFormed 的无 this 绑定形态。 */
const nativeToWellFormed: ((value: string) => string) | undefined =
  typeof wellFormedPrototype.toWellFormed === "function"
    ? (Function.prototype.call.bind(wellFormedPrototype.toWellFormed) as (value: string) => string)
    : undefined;

/** aFe → isWellFormed：无孤立代理即 well-formed（原生优先，正则兜底）。 */
export function isWellFormed(text: string): boolean {
  if (nativeIsWellFormed) return nativeIsWellFormed(text);
  return !LONE_SURROGATE_RE.test(text);
}

/** EZt → toWellFormed：剔除孤立代理（原生优先，正则兜底）。 */
export function toWellFormed(text: string): string {
  if (nativeIsWellFormed && nativeIsWellFormed(text)) return text;
  return text.replace(LONE_SURROGATE_RE_GLOBAL, "");
}

/* ------------------------------------------------------------------ */
/* 首现截取 / 去后缀 / 计数（vZt / wZt / CZt，@72978-72990）              */
/* ------------------------------------------------------------------ */

/** vZt → cutBeforeFirst：首次出现 needle 之前的部分（未出现 → 原串）。 */
export function cutBeforeFirst(text: string, needle: string): string {
  const index = text.indexOf(needle);
  return index === -1 ? text : text.slice(0, index);
}

/** wZt → removeSuffix：以 suffix 结尾时剥除，否则原样。 */
export function removeSuffix(text: string, suffix: string): string {
  return text.endsWith(suffix) ? text.slice(0, text.length - suffix.length) : text;
}

/** CZt → countOccurrences：needle 的非重叠出现次数（从 fromIndex 起逐位搜索）。 */
export function countOccurrences(text: string, needle: string, fromIndex = 0): number {
  let count = 0;
  let found = text.indexOf(needle, fromIndex);
  while (found !== -1) {
    count++;
    found = text.indexOf(needle, found + 1);
  }
  return count;
}

/* ------------------------------------------------------------------ */
/* 控制字符与 ANSI（lFe / xZt / AZt / mQr / TZt / kZt，@72991-73001）     */
/* ------------------------------------------------------------------ */

/** lFe → C0_C1_CONTROL_RE：C0（除 \t\n\r 已含于区间外）与 C1 控制字符。 */
const C0_C1_CONTROL_RE = /[\x00-\x08\x0E-\x1F\x7F-\x9F]/g;

/** xZt → collapseControlsAndWhitespace：剥控制字符 → 空白折叠为单空格 → trim。 */
export function collapseControlsAndWhitespace(text: string): string {
  return text.replace(C0_C1_CONTROL_RE, "").replace(/\s+/g, " ").trim();
}

/** AZt → LINE_SEPARATOR_RE：显式行/段分隔符（\v\f\r 与 U+2028/U+2029）。 */
const LINE_SEPARATOR_RE = /[\t\n\v\f\r\u2028\u2029]/g;
/** mQr → CONTROL_AND_LINE_RE：控制字符 ∪ 行/段分隔符（由两个来源串拼接）。 */
const CONTROL_AND_LINE_RE = new RegExp(`${C0_C1_CONTROL_RE.source}|${LINE_SEPARATOR_RE.source}`);

/**
 * TZt → stripInvisibleChars：剥 Cc/Cf/Cs、Default_Ignorable_Code_Point、
 * U+2028/U+2029。
 */
export function stripInvisibleChars(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu, "");
}

/** kZt → ANSI_ESCAPE_RE：ANSI/VT 转义序列（CSI/OSC/两字符转义全形态）。 */
const ANSI_ESCAPE_RE =
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*|[a-zA-Z\d]+(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?(?:\u0007|\u001B\u005C|\u009C))|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g;

/* ------------------------------------------------------------------ */
/* 图形簇级控制字符渲染（RZt / cFe / OZt，@73002-73041）                  */
/* ------------------------------------------------------------------ */

/**
 * RZt → renderControlChars：按 Intl.Segmenter 图形簇渲染不可见字符。
 * - 无 Cc/Cf/Default_Ignorable/U+2028/U+2029 时原样返回；
 * - 保留：换行/制表符（由 cFe 再映射）、emoji/区域指示/键帽序列的变体选择符
 *   （U+FE0F/U+FE0E）、键帽组合符（U+20E3）、序列内 ZWJ（U+200D）、
 *   旗标标签段（U+E0030-E007A，码点 917504-917631 区间内）；
 * - ESC（27）→ "␛"；<32 → U+2400 起控制图片符（9216+code）；DEL（127）→ "␡"；
 *   其余 → "\u{<十六大写>}"。
 */
export function renderControlChars(text: string): string {
  const invisible = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
  if (!invisible.test(text)) return text;
  let rendered = "";
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)) {
    const isPictographicOrKeycap = /\p{Extended_Pictographic}|\p{Regional_Indicator}|^[#*0-9]\uFE0F?\u20E3$/u.test(segment);
    const isFlagTagSequence = /^\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{1,6}\u{E007F}$/u.test(segment);
    invisible.lastIndex = 0;
    rendered += segment.replace(invisible, (matched: string, offset: number): string => {
      if (matched === "\n" || matched === "\t") return matched;
      const codePoint = matched.codePointAt(0) ?? 0;
      if (
        isPictographicOrKeycap &&
        (matched === "️" /* VS16 U+FE0F */ ||
          matched === "︎" /* VS15 U+FE0E */ ||
          matched === "⃣" /* U+20E3 */ ||
          (matched === "‍" /* ZWJ U+200D */ && offset + matched.length < segment.length) ||
          (isFlagTagSequence && codePoint >= 917536 && codePoint <= 917631))
      )
        return matched;
      if (codePoint === 27) return "␛";
      if (codePoint < 32) return String.fromCodePoint(9216 + codePoint);
      if (codePoint === 127) return "␡";
      return `\\u{${codePoint.toString(16).toUpperCase()}}`;
    });
  }
  return rendered;
}

/** cFe → sanitizeForDisplay：控制字符渲染后，换行 → "␤"、制表 → "␉"。 */
export function sanitizeForDisplay(text: string): string {
  return renderControlChars(text).replace(/\n/g, "␤").replace(/\t/g, "␉");
}

/** OZt → sanitizeLooseText：剥 ANSI → 折叠控制/空白 → 剥不可见 → trim。 */
export function sanitizeLooseText(text: string): string {
  return stripInvisibleChars(collapseControlsAndWhitespace(text.replace(ANSI_ESCAPE_RE, ""))).trim();
}

/* ------------------------------------------------------------------ */
/* 隐藏字符固定点清洗（PZt / IZt / DZt / LZt，@73042-73056）              */
/* ------------------------------------------------------------------ */

/** PZt → SURROGATE_GROUP_RE：配对或孤立代理（逐组匹配）。 */
const SURROGATE_GROUP_RE = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDBFF]|[\uDC00-\uDFFF]/g;

/** IZt → dropLoneSurrogates：保留完整代理对，剔除孤立代理。 */
export function dropLoneSurrogates(text: string): string {
  return text.replace(SURROGATE_GROUP_RE, (group: string) => (group.length === 2 ? group : ""));
}

/** DZt → INVISIBLE_CHAR_RE：Cc/Cf/Zl/Zp/Default_Ignorable/盲文空白 + 非 U+0020 空格。 */
const INVISIBLE_CHAR_RE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?!\u0020)\p{Zs}/gu;

/**
 * LZt → stripHiddenCharsToFixedPoint：孤立代理剔除 + 不可见字符剥除，
 * 迭代至不动点（≤64 轮），未收敛 → 空串；非字符串输入 → 空串。
 */
export function stripHiddenCharsToFixedPoint(value: unknown): string {
  if (typeof value !== "string") return "";
  let current = value;
  for (let round = 0; round < 64; round++) {
    const next = dropLoneSurrogates(current).replace(INVISIBLE_CHAR_RE, "");
    if (next === current) return next;
    current = next;
  }
  return "";
}

/* ------------------------------------------------------------------ */
/* 装饰记号（NZt / uFe / hQr / gQr，@73057-73061）                       */
/* ------------------------------------------------------------------ */

/** NZt → EXTRA_MARK_RANGES_SOURCE：额外组合记号码位区间（正则源码形态）。 */
const EXTRA_MARK_RANGES_SOURCE =
  "\\u05C8\\u05C9\\u1ADE\\u1ADF\\u1AEC-\\u1AF0\\u{10ECB}-\\u{10ECF}\\u{10EF0}-\\u{10EF9}\\u{1D127}\\u{1D128}\\u{1D250}-\\u{1D252}\\u{1D25B}\\u{1D25C}\\u{1D25F}\\u{1D280}\\u{1D281}";
/** uFe → MARK_CHAR_CLASS_SOURCE：组合记号字符类（\p{M} + 半角浊音/清音 + 额外区间）。 */
const MARK_CHAR_CLASS_SOURCE = `[\\p{M}\\uFF9E\\uFF9F${EXTRA_MARK_RANGES_SOURCE}]`;
/** hQr → LONG_MARK_RUN_RE：32 个以上连续记号（用于叠加字符检测）。 */
const LONG_MARK_RUN_RE = new RegExp(`${MARK_CHAR_CLASS_SOURCE}{32,}`, "gu");
/** gQr → MARK_CHAR_RE：单个记号字符。 */
const MARK_CHAR_RE = new RegExp(MARK_CHAR_CLASS_SOURCE, "u");
