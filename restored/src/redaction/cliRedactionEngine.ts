/**
 * CLI 内嵌密钥脱敏引擎（CLI 存储层第二份脱敏引擎 —— 引擎主体）。
 *
 * 来源：vendor/bundle.pretty.js 73062-74196（内嵌 CLI bundle 的密钥脱敏引擎）。
 * 本文件覆盖：tracked 文本原语（`qZt`/`VZt`/`v7`，源 73177-73212）、URL 凭据 span
 * 扫描（ssh:// 的 `dXt`，host+userinfo 的 `pXt`/`fXt`，源 73347-73649）、PEM 私钥块
 * 检测 `E8`/`kXt` 与 `[REDACTED]` 替换 `RXt`/`CFe`（源 73844-73885）、replace 回调与
 * 区间应用 `NN`/`PXt`/`bDe`/`LXt`/`SDe`/`EDe`（源 73923-74026）。
 *
 * 与外层扩展侧 src/redaction/redactionEngine.ts 的关系（两份独立拷贝）：
 * - 外层版还原自同一 bundle 的扩展侧模块（源 6576-7467，函数 `FH`/`got`/`Lse` 等）；
 *   本文件还原自内嵌 CLI 侧的独立第二份（源 73062-74196）。两份算法逐字同构
 *   （正则常量、控制流一致），仅压缩符号名不同；本文件不 import 外层实现。
 * - 外层版还包含 URL 展示脱敏模块（`redactText`/`sanitizeUrlToken` 等，源 6931-7224）；
 *   CLI 侧区间 73062-74196 内不含该模块（`[redacted URL]` 字符串仅存在于外层拷贝），
 *   故本文件没有对应函数，文本级入口为 cliStreamingRedactor.ts 的 `redactCliSecrets`。
 *
 * 原始压缩符号 → 新命名对照表：
 *   ── tracked 文本原语（源 73177-73212）──
 *   qZt  → createTrackedText         （origin[i]=i 恒等映射，源 73177）
 *   VZt  → replaceTrackedMatches     （逐 match 生成替换区间再拼接，源 73182）
 *   v7   → spliceTrackedRanges       （按 [start,end,insert] 拼接并维护 origin，源 73194）
 *   ── URL span 机制共享辅助（源 73240-73649，分散于相邻模块之间）──
 *   JN   → decodePercentBytesLatin1  （%XX → Latin-1 字符，源 73240）
 *   hFe  → findBracketCut            （@[ 与 ']' 括号与切割点定位，源 73260）
 *   ZZt  → buildPercentDecodeMap     （解码文本 → 原始下标映射，源 73310）
 *   YZt  → extractCredentialSpans    （单段 authority 的 @ 凭据区间，源 73288）
 *   gi   → firstIndexAfter           （自位置起首个匹配下标查找器，源 73621）
 *   C7   → regexFromPosition         （自位置起的粘性正则匹配器，源 73625）
 *   fDe  → createAtIndexFinder       （"@" 或 "%40" 上界受限最近下标查找器，源 73633）
 *   dDe  → keywordRuleCache          （关键字规则编译缓存 WeakMap，源 73507）
 *   mXt  → getCompiledKeywordRule    （关键字规则 → 编译正则，源 73508）
 *   fN   → createKeywordMatcher      （位置起点 → 关键字命中匹配器，源 73520）
 *   pDe  → extendSpanAcrossKeys      （跨连续赋值行扩展 span，源 73563）
 *   hXt  → isCredentialSpan          （判断 span 是否为 URL 凭据而非赋值，源 73586）
 *   gXt  → createQuoteOverflow       （引号越界上限查找器，源 73597）
 *   _Xt  → trimUnbalancedQuote       （去除 span 尾部不平衡引号，源 73606）
 *   yXt  → mergeOrderedSpans         （span 排序合并，源 73611）
 *   ── fse 等价常量（源 73347-73361）──
 *   XZt  → WHITESPACE_G              （/\s/g）
 *   JZt  → LINE_BREAKS_G             （/[\n\r\u2028\u2029]/g）
 *   QZt  → ENCODED_AT_BRACKET_G      （/(?:@|%40)(?:\[|%5B)/gi）
 *   eXt  → ENCODED_BRACKET_START_RE  （/^(?:\[|%5B)/i）
 *   tXt  → BRACKET_OR_ENC_G          （/\]|%5D/gi）
 *   nXt  → WEB_SCHEME_BEFORE_RE      （网址 scheme 结尾检测）
 *   gFe  → GIT_SCHEME_BEFORE_RE      （git/ssh scheme 结尾检测）
 *   rXt  → MULTISEP_G                （/[,;|&]/g）
 *   oXt  → SCHEME_HOST_TAIL_RE       （scheme host 前缀检测）
 *   iXt  → URL_SPECIAL_CHARS_RE      （URL 特殊字符检测）
 *   sXt  → QUOTE_CHARS_RE            （/["'`]/）
 *   aXt  → SEP_OR_NEWLINE_G          （/[;|&\n]/g）
 *   lXt  → SPAN_LINE_WEIGHT = 64     （跨行赋值 span 权重）
 *   cXt  → URL_SPAN_MAX = 2048       （URL 凭据扫描窗口上限）
 *   uXt  → WHITESPACE_QUOTES_G       （/[\s"'`]/g）
 *   ── URL span 扫描（源 73362-73506）──
 *   dXt  → findUserinfoRanges        （扫描 "://" 后（git/ssh scheme）的 @ 凭据区间）
 *   pXt  → scanUrlSpans              （URL 登录信息 span 与 host 字段扫描）
 *   fXt  → collectKeywordValueSpans  （关键字赋值 span + URL span 合并收集）
 *   ── PEM 私钥块（源 73844-73885）──
 *   TXt  → PEM_SEARCH_GAP = 64       （END 块搜索前置间隔；与模式表同一 var 声明）
 *   E8   → findPrivateKeyBlock       （定位一个 BEGIN...END PRIVATE KEY 块）
 *   kXt  → hasPrivateKeyBlock        （是否存在 PEM 块）
 *   RXt  → redactPemBlocks           （PEM 块 → [REDACTED]）
 *   CFe  → findPemRanges             （全部 PEM 块区间）
 *   ── replace 回调与区间机制（源 73923-74026）──
 *   NN   → redactMatchGroup          （保留前缀替换为 [REDACTED]）
 *   PXt  → trackedRedactSpec         （tracked 替换规格：keep/insert/keepEnd）
 *   bDe  → collectRedactRanges       （合并三类脱敏区间）
 *   _q   → assignScanCache           （assign 扫描正则缓存）
 *   IXt  → maskedTailSticky          （MASKED_TAIL_SRC 粘性正则）
 *   DXt  → MAX_KEY_LOOKAHEAD = 512   （key 前瞻长度上限）
 *   LXt  → scanAssignValueRanges     （敏感赋值/云 env 值区间扫描）
 *   SDe  → scanAssignPattern         （单组赋值正则扫描）
 *   NXt  → mergeIntervals            （区间排序合并）
 *   EDe  → applyRedactionRanges      （把区间应用到 tracked 文本）
 */

import {
  AUTH_SCHEME_PREFIX,
  CLOUD_ASSIGN_SRC,
  ESCAPED_ASSIGN_SRC,
  ESCAPED_QUOTE_RE,
  KEYWORD_VALUE_RULES,
  MASKED_TAIL_SRC,
  NEXT_ASSIGN_KEY_ESCAPED_SRC,
  NEXT_ASSIGN_KEY_SRC,
  SENSITIVE_ASSIGN_SRC,
  type KeywordValueRule,
  type SecretConfidence,
} from "./cliSecretPatterns";

// ===========================================================================
// tracked 文本原语（源 73177-73212）
// ===========================================================================

/** 带原文位置映射的文本（源 `qZt`/`v7` 的数据形状）。 */
export interface TrackedText {
  text: string;
  origin: Int32Array;
}

/** tracked 替换规格（源 `PXt` 的返回形状）。 */
export interface TrackedReplaceSpec {
  keep: number;
  insert: string;
  keepEnd?: number;
}

/** `qZt` → createTrackedText：origin[i] = i 的恒等映射。 */
export function createTrackedText(text: string): TrackedText {
  const origin = new Int32Array(text.length);
  for (let i = 0; i < text.length; i++) origin[i] = i;
  return { text, origin };
}

/** `VZt` → replaceTrackedMatches：对 tracked 文本逐 match 生成替换区间再拼接。 */
export function replaceTrackedMatches(
  tracked: TrackedText,
  regex: RegExp,
  specFor: (match: RegExpMatchArray) => TrackedReplaceSpec,
): TrackedText {
  const ranges: [number, number, string][] = [];
  for (const match of tracked.text.matchAll(regex)) {
    const { keep, insert, keepEnd = 0 } = specFor(match);
    const start = match.index ?? 0;
    const length = match[0].length;
    const keepStart = Math.min(Math.max(keep | 0, 0), length);
    const keepEndCount = Math.min(Math.max(keepEnd | 0, 0), length - keepStart);
    ranges.push([start + keepStart, start + length - keepEndCount, insert]);
  }
  return spliceTrackedRanges(tracked, ranges);
}

/** `v7` → spliceTrackedRanges：按 [start, end, insert] 拼接并维护 origin 映射（插入区映射 -1）。 */
export function spliceTrackedRanges(tracked: TrackedText, ranges: [number, number, string][]): TrackedText {
  if (ranges.length === 0) return tracked;
  const { text, origin } = tracked;
  let outLength = text.length;
  for (const [start, end, insert] of ranges) outLength += insert.length - (end - start);
  const outOrigin = new Int32Array(outLength);
  const chunks: string[] = [];
  let src = 0;
  let dst = 0;
  for (const [start, end, insert] of ranges) {
    chunks.push(text.slice(src, start));
    outOrigin.set(origin.subarray(src, start), dst);
    dst += start - src;
    chunks.push(insert);
    outOrigin.fill(-1, dst, dst + insert.length);
    dst += insert.length;
    src = end;
  }
  chunks.push(text.slice(src));
  outOrigin.set(origin.subarray(src), dst);
  return { text: chunks.join(""), origin: outOrigin };
}

// ===========================================================================
// URL span 机制共享辅助（源 73240-73649）
// ===========================================================================

/** `JN` → decodePercentBytesLatin1：%XX → Latin-1 字符（%00 保留原样）。 */
export function decodePercentBytesLatin1(text: string): string {
  return text.replace(/%([0-9A-Fa-f]{2})/g, (match, hex: string) => {
    const code = parseInt(hex, 16);
    return code === 0 ? match : String.fromCharCode(code);
  });
}

/** `hFe` → findBracketCut：定位 "@[" 后的 ']' 与切割串下标。 */
export function findBracketCut(text: string, cut: string): { open: number; close: number; cut: number } {
  const encodedAt = text.indexOf("@[");
  const start = encodedAt === -1 ? 0 : encodedAt + 1;
  const open = text[start] === "[" ? start : -1;
  const close = open === -1 ? -1 : text.indexOf("]", open + 1);
  const at = text.indexOf(cut, close === -1 ? 0 : close + 1);
  return { open, close, cut: at };
}

/** `ZZt` → buildPercentDecodeMap：构造 解码文本 → 原始下标 的映射。 */
export function buildPercentDecodeMap(text: string): { text: string; from: (index: number) => number } {
  if (!text.includes("%")) return { text, from: (index) => index };
  const map: number[] = [];
  let decoded = "";
  let consumed = 0;
  for (const run of text.matchAll(/(?:%(?!00)[0-9A-Fa-f]{2})+/g)) {
    const runIndex = run.index!;
    for (let i = consumed; i < runIndex; i++) map.push(i);
    decoded += text.slice(consumed, runIndex);
    let decodedRun: string;
    let widths: number[];
    try {
      decodedRun = decodeURIComponent(run[0]);
      widths = Array.from(decodedRun, (ch) => {
        const cp = ch.codePointAt(0) ?? 0;
        return cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
      });
    } catch {
      decodedRun = decodePercentBytesLatin1(run[0]);
      widths = Array.from(decodedRun, () => 1);
    }
    let offset = runIndex;
    let pos = 0;
    for (const width of widths) {
      const units = (decodedRun.codePointAt(pos) ?? 0) > 65535 ? 2 : 1;
      for (let i = 0; i < units; i++) map.push(offset);
      pos += units;
      offset += 3 * width;
    }
    consumed = runIndex + run[0].length;
  }
  for (let i = consumed; i <= text.length; i++) map.push(i);
  return { text: decoded + text.slice(consumed), from: (index) => map[index] };
}

/** `YZt` → extractCredentialSpans：单段 authority（"host[:port]/path" 之前）@ 凭据区间。 */
export function extractCredentialSpans(segment: string): [number, number][] {
  const { text, from } = buildPercentDecodeMap(segment);
  const { close, cut } = findBracketCut(text, "/");
  const pathStart = cut === -1 ? text.length : cut;
  const ranges: [number, number][] = [];
  const push = (fromIdx: number, toIdx: number) => {
    const at = text.lastIndexOf("@", toIdx - 1);
    if (at >= fromIdx) ranges.push([from(fromIdx), from(at)]);
  };
  if (close === -1) push(0, pathStart);
  else {
    push(0, close);
    push(close + 1, pathStart);
  }
  return ranges;
}

/** `C7` → regexFromPosition：自位置起的粘性正则匹配器（带前进缓存）。 */
export function regexFromPosition(text: string, regex: RegExp): (from: number) => RegExpExecArray | null {
  let cachedFrom = -1;
  let cachedMatch: RegExpExecArray | null = null;
  return (from) => {
    if (cachedFrom === -1 || from < cachedFrom || (cachedMatch !== null && from > cachedMatch.index)) {
      regex.lastIndex = from;
      cachedMatch = regex.exec(text);
      cachedFrom = from;
    }
    return cachedMatch;
  };
}

/** `gi` → firstIndexAfter：自位置起首个匹配下标（无匹配返回 text.length）。 */
export function firstIndexAfter(text: string, regex: RegExp): (from: number) => number {
  const matcher = regexFromPosition(text, regex);
  return (from) => matcher(from)?.index ?? text.length;
}

/** `fDe` → createAtIndexFinder：limit 上界内最近的 "@"（encoded 时 "%40"）下标查找器。 */
export function createAtIndexFinder(text: string, encoded: boolean): (from: number, limit: number) => number {
  let table: Int32Array | null = null;
  return (from, limit) => {
    if (table === null) {
      table = new Int32Array(text.length + 1);
      let last = -1;
      for (let i = 0; i <= text.length; i++) {
        if (encoded) {
          if (i >= 3 && text.startsWith("%40", i - 3)) last = i - 3;
        } else if (i >= 1 && text[i - 1] === "@") last = i - 1;
        table[i] = last;
      }
    }
    const found = table[Math.min(limit, text.length)];
    return found >= from ? found : -1;
  };
}

// ===========================================================================
// fse 等价常量（源 73347-73361）
// ===========================================================================

/** 跨行赋值 span 权重（源 lXt = 64）。 */
const SPAN_LINE_WEIGHT = 64;
/** URL 凭据扫描窗口上限（源 cXt = 2048）。 */
const URL_SPAN_MAX = 2048;

const WHITESPACE_G = /\s/g; // 源 XZt
const LINE_BREAKS_G = /[\n\r\u2028\u2029]/g; // 源 JZt
const ENCODED_AT_BRACKET_G = /(?:@|%40)(?:\[|%5B)/gi; // 源 QZt
const ENCODED_BRACKET_START_RE = /^(?:\[|%5B)/i; // 源 eXt
const BRACKET_OR_ENC_G = /\]|%5D/gi; // 源 tXt
const WEB_SCHEME_BEFORE_RE = /(?:^|[^A-Za-z0-9+.-])(?:https?|wss?|ftps?)$/i; // 源 nXt
const GIT_SCHEME_BEFORE_RE = /(?:^|[^A-Za-z0-9+.-])(?:ssh|git|git\+ssh|ssh\+git)$/i; // 源 gFe
const MULTISEP_G = /[,;|&]/g; // 源 rXt
const SCHEME_HOST_TAIL_RE = /(?:^|[^A-Za-z0-9+.-])[A-Za-z][A-Za-z0-9+.-]{0,31}$/; // 源 oXt
const URL_SPECIAL_CHARS_RE = /["'`|,;&<>()[\]\\@/?#]|%40|%5B/i; // 源 iXt
const QUOTE_CHARS_RE = /["'`]/; // 源 sXt
const SEP_OR_NEWLINE_G = /[;|&\n]/g; // 源 aXt
const WHITESPACE_QUOTES_G = /[\s"'`]/g; // 源 uXt

// ===========================================================================
// URL span 扫描机制（源 73362-73649）
// ===========================================================================

interface UrlSpan {
  start: number;
  end: number;
  separatorEnd: number;
  loginEnd: number;
  bracketClose?: number;
}

interface HostPart {
  start: number;
  fieldEnd: number;
  lastEncodedAt: number;
}

interface RedactSpan {
  start: number;
  end: number;
  userinfo?: UrlSpan;
}

interface KeywordHit {
  keyStart: number;
  valueStart: number;
  valueEnd: () => number | null;
}

interface CompiledKeywordRule {
  word: RegExp;
  notTail: RegExp;
  separator: RegExp;
  value: RegExp;
}

interface KeyWalkState {
  nextKey: (from: number) => KeywordHit[];
  plainKeys: (from: number) => KeywordHit[];
  nextLineEnd: (from: number) => number;
  span: number;
  lineEnd: number;
  resumeAt: number;
  overflowEnd: (from: number) => number;
}

/** `dDe` → keywordRuleCache：关键字规则编译缓存（WeakMap）。 */
const keywordRuleCache = new WeakMap<object, CompiledKeywordRule>();

/** `mXt` → getCompiledKeywordRule：关键字规则 → 编译正则（WeakMap 缓存）。 */
function getCompiledKeywordRule(rule: KeywordValueRule): CompiledKeywordRule {
  let compiled = keywordRuleCache.get(rule);
  if (!compiled) {
    compiled = {
      word: new RegExp(rule.word, "gi"),
      notTail: new RegExp(`(?!${rule.tail})[^]`, "gi"),
      separator: new RegExp(rule.separator, "iy"),
      value: new RegExp(rule.value, "iy"),
    };
    keywordRuleCache.set(rule, compiled);
  }
  return compiled;
}

/** `dXt` → findUserinfoRanges：扫描 "://" 后（git/ssh scheme）的 @ 凭据区间。 */
export function findUserinfoRanges(text: string): [number, number][] {
  const ranges: [number, number][] = [];
  const wsIndex = firstIndexAfter(text, WHITESPACE_QUOTES_G);
  let consumed = 0;
  for (let at = text.indexOf("://"); at !== -1; ) {
    const after = at + 3;
    if (at >= consumed && GIT_SCHEME_BEFORE_RE.test(text.slice(Math.max(0, at - 8), at))) {
      consumed = Math.min(wsIndex(after), after + URL_SPAN_MAX);
      for (const [s, a] of extractCredentialSpans(text.slice(after, consumed))) ranges.push([after + s, after + a]);
    }
    at = text.indexOf("://", after);
  }
  return ranges;
}

/** `pXt` → scanUrlSpans：URL 登录信息 span 与 host 字段扫描。 */
export function scanUrlSpans(text: string): { spans: UrlSpan[]; hostParts: HostPart[] } {
  const spans: UrlSpan[] = [];
  const hostParts: HostPart[] = [];
  const nextWs = firstIndexAfter(text, WHITESPACE_G);
  const nextSlash = firstIndexAfter(text, /\//g);
  const encodedAtBracket = regexFromPosition(text, ENCODED_AT_BRACKET_G);
  const nextBracketClose = firstIndexAfter(text, BRACKET_OR_ENC_G);
  const nextSlash2 = firstIndexAfter(text, /\//g);
  const nextSepOrNl = firstIndexAfter(text, SEP_OR_NEWLINE_G);
  const nextPathSpecial = firstIndexAfter(text, /[/?#]/g);
  const nextMultiSep = firstIndexAfter(text, MULTISEP_G);
  const nextAt = firstIndexAfter(text, /@/g);
  const nextEncodedAt = firstIndexAfter(text, /%40/gi);
  const nextMasked = firstIndexAfter(text, /\[REDACTED|\*\*\*:\*\*\*/g);
  const nextColonOrPct = firstIndexAfter(text, /[:%]/g);
  const nextMeta = firstIndexAfter(text, /["'`,;|&<>{}()]/g);
  const findAt = createAtIndexFinder(text, false);
  const findEncodedAt = createAtIndexFinder(text, true);
  for (let at = text.indexOf("://"); at !== -1; ) {
    const after = at + 3;
    let bracketClose: number | undefined;
    const nextScheme = text.indexOf("://", after);
    const wsAt = nextWs(after);
    const atIdx = nextAt(after);
    let end: number;
    if (WEB_SCHEME_BEFORE_RE.test(text.slice(Math.max(0, at - 8), at))) {
      const pathSpecial = Math.min(nextPathSpecial(after), wsAt);
      const multiSep = Math.min(nextMultiSep(after), pathSpecial);
      end =
        atIdx < pathSpecial
          ? Math.max(findAt(after, pathSpecial), findEncodedAt(atIdx, pathSpecial))
          : Math.max(findAt(after, Math.min(nextSlash(after), wsAt)), findEncodedAt(after, multiSep));
      if (end <= after) {
        const sepLimit = Math.min(pathSpecial, nextSepOrNl(after));
        hostParts.push({
          start: after,
          fieldEnd: Math.min(multiSep, sepLimit),
          lastEncodedAt: findEncodedAt(after, sepLimit),
        });
      }
    } else {
      let slashLimit = Math.min(nextSlash(after), wsAt);
      const schemeLimit = Math.min(wsAt, nextScheme === -1 ? text.length : nextScheme);
      const isGit = GIT_SCHEME_BEFORE_RE.test(text.slice(Math.max(0, at - 8), at));
      const encAtBracket = isGit ? encodedAtBracket(after) : null;
      const encBracketStart = isGit ? ENCODED_BRACKET_START_RE.exec(text.slice(after, after + 3)) : null;
      const candidates: [number, number][] = [
        [encBracketStart !== null ? after + encBracketStart[0].length : -1, schemeLimit],
        [encAtBracket !== null && encAtBracket.index < schemeLimit ? encAtBracket.index + encAtBracket[0].length : -1, wsAt],
      ];
      for (const [from, limit] of candidates) {
        const closeAt = from === -1 ? wsAt : nextBracketClose(from);
        if (closeAt < limit) {
          bracketClose = Math.max(bracketClose ?? closeAt, closeAt);
          slashLimit = Math.max(slashLimit, Math.min(nextSlash2(closeAt), wsAt));
        }
      }
      end = Math.max(findAt(after, slashLimit), findEncodedAt(after, slashLimit));
    }
    if (end > after) {
      spans.push({
        start: after,
        end,
        separatorEnd: end + (text[end] === "@" ? 1 : 3),
        loginEnd: atIdx <= end ? atIdx : Math.min(nextEncodedAt(after), end),
        bracketClose,
      });
    } else {
      const maskedAt = nextMasked(after);
      if (maskedAt > after && maskedAt < Math.min(wsAt, nextSlash(after), nextMeta(after)) && nextColonOrPct(after) < maskedAt)
        spans.push({ start: after, end: maskedAt, separatorEnd: maskedAt, loginEnd: maskedAt });
    }
    at = nextScheme;
  }
  return { spans, hostParts };
}

/** `fN` → createKeywordMatcher：自位置起查找最近的关键字赋值命中（多规则并列）。 */
export function createKeywordMatcher(text: string, rules: KeywordValueRule[]): (from: number) => KeywordHit[] {
  const matchers = rules.map((rule) => {
    const { word, notTail, separator, value } = getCompiledKeywordRule(rule);
    const findWord = regexFromPosition(text, word);
    const nextNotTail = firstIndexAfter(text, notTail);
    let sepCachedAt = -1;
    let sepEnd = -1;
    let valCachedAt = -1;
    let valEnd: number | null = null;
    const valueEndAt = (from: number): number | null => {
      if (from !== valCachedAt) {
        valCachedAt = from;
        value.lastIndex = from;
        valEnd = value.test(text) ? value.lastIndex : null;
      }
      return valEnd;
    };
    const separatorEndAt = (from: number): number => {
      if (from !== sepCachedAt) {
        sepCachedAt = from;
        separator.lastIndex = from;
        sepEnd = separator.test(text) ? separator.lastIndex : -1;
      }
      return sepEnd;
    };
    let queryAt = -1;
    let cachedHit: KeywordHit | null = null;
    return (from: number): KeywordHit | null => {
      if (queryAt !== -1 && from >= queryAt && (cachedHit === null || from <= cachedHit.keyStart)) return cachedHit;
      queryAt = from;
      cachedHit = null;
      for (let wordMatch = findWord(from); wordMatch !== null; ) {
        const wordEnd = wordMatch.index + wordMatch[0].length;
        const sepAt = separatorEndAt(rule.tail ? nextNotTail(wordEnd) : wordEnd);
        if (sepAt !== -1) {
          cachedHit = { keyStart: wordMatch.index, valueStart: sepAt, valueEnd: () => valueEndAt(sepAt) };
          break;
        }
        wordMatch = findWord(wordMatch.index + 1);
      }
      return cachedHit;
    };
  });
  return (from: number) => {
    let hits: KeywordHit[] = [];
    for (const matcher of matchers) {
      const hit = matcher(from);
      if (hit && (!hits[0] || hit.keyStart <= hits[0].keyStart))
        hits = hits[0] && hit.keyStart === hits[0].keyStart ? [...hits, hit] : [hit];
    }
    return hits;
  };
}

/** `pDe` → extendSpanAcrossKeys：跨连续赋值行扩展 span（受 span 预算约束）。 */
export function extendSpanAcrossKeys(text: string, span: RedactSpan, state: KeyWalkState): RedactSpan {
  if (span.userinfo && isCredentialSpan(text, span.userinfo, state)) return span;
  let end = span.end;
  state.resumeAt = Math.max(state.resumeAt, span.start);
  for (let hits = state.nextKey(state.resumeAt); hits[0] !== undefined && hits[0].keyStart < end; ) {
    const keyStart = hits[0].keyStart;
    if (keyStart > state.lineEnd) {
      const lineEnd = state.nextLineEnd(keyStart);
      state.span = SPAN_LINE_WEIGHT * (lineEnd - state.lineEnd);
      state.lineEnd = lineEnd;
    }
    let valueEnd: number | null = null;
    let chosen = hits[0];
    for (const hit of hits)
      if (((valueEnd = hit.valueEnd()), valueEnd !== null)) {
        chosen = hit;
        break;
      }
    const valueStop = valueEnd ?? chosen.valueStart;
    if (((state.span -= valueStop - keyStart), state.span < 0))
      return { start: span.start, end: Math.max(end, state.overflowEnd(span.start)) };
    end = Math.max(end, valueStop);
    state.resumeAt = chosen.valueStart;
    hits = state.nextKey(state.resumeAt);
  }
  return end === span.end ? span : { start: span.start, end };
}

/** `hXt` → isCredentialSpan：span 是否为 URL 凭据而非关键字赋值。 */
export function isCredentialSpan(text: string, span: UrlSpan, state: KeyWalkState): boolean {
  if (
    text[span.end] !== "@" ||
    URL_SPECIAL_CHARS_RE.test(text.slice(span.start, span.end)) ||
    !SCHEME_HOST_TAIL_RE.test(text.slice(Math.max(0, span.start - 36), span.start - 3))
  )
    return false;
  for (
    let hits = state.plainKeys(span.start);
    hits[0] !== undefined && hits[0].keyStart < span.end;
    hits = state.plainKeys(hits[0].keyStart + 1)
  )
    if (hits.some((hit) => hit.valueStart === span.end)) return false;
  return true;
}

/** `gXt` → createQuoteOverflow：引号越界上限查找器。 */
export function createQuoteOverflow(text: string, lineEnd: () => number): (from: number) => number {
  const nextQuote = firstIndexAfter(text, /["'`]/g);
  let cachedLineEnd = -1;
  let limit = text.length;
  return (from) => {
    if (lineEnd() !== cachedLineEnd) {
      cachedLineEnd = lineEnd();
      limit = nextQuote(from) < cachedLineEnd ? text.length : cachedLineEnd;
    }
    return limit;
  };
}

/** `_Xt` → trimUnbalancedQuote：span 尾部为不平衡引号时回退一位。 */
export function trimUnbalancedQuote(text: string, span: RedactSpan): RedactSpan {
  const last: string | undefined = text[span.end - 1];
  if (last === undefined || !QUOTE_CHARS_RE.test(last)) return span;
  return (text.slice(span.start, span.end).split(last).length - 1) % 2 === 1
    ? { start: span.start, end: span.end - 1 }
    : span;
}

/** `yXt` → mergeOrderedSpans：span 按 start 排序并合并重叠（合并后仅保留 start/end）。 */
export function mergeOrderedSpans(spans: RedactSpan[]): RedactSpan[] {
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: RedactSpan[] = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last === undefined || span.start >= last.end) merged.push(span);
    else merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, span.end) };
  }
  return merged;
}

/** `fXt` → collectKeywordValueSpans：关键字赋值 span + URL span 合并收集。 */
export function collectKeywordValueSpans(text: string, rules: KeywordValueRule[]): RedactSpan[] {
  const { spans, hostParts } = scanUrlSpans(text);
  if (spans.length === 0 && hostParts.length === 0) return [];
  const nextSpecial = firstIndexAfter(text, /[\s"'>}|,;&`)\]]/g);
  const nextWhitespace = firstIndexAfter(text, /\s/g);
  const loginEnds: { start: number; end: number; loginEnd: number }[] = [];
  const collected: RedactSpan[] = [];
  for (const span of spans) {
    loginEnds.push({ start: span.start, end: span.end, loginEnd: span.loginEnd });
    collected.push({ ...span, userinfo: span });
  }
  const hostMatcher = createKeywordMatcher(text, rules);
  for (const host of hostParts) {
    const hit = hostMatcher(host.start)[0];
    if (hit && hit.keyStart < host.fieldEnd && text.slice(host.start, hit.keyStart).includes("%")) {
      const stop = host.lastEncodedAt > hit.keyStart ? host.lastEncodedAt : hit.valueStart;
      loginEnds.push({ start: host.start, end: stop, loginEnd: stop });
      collected.push(
        stop > hit.valueStart
          ? {
              start: host.start,
              end: stop,
              userinfo: { start: host.start, end: stop, separatorEnd: stop + 3, loginEnd: stop },
            }
          : { start: host.start, end: stop },
      );
    }
  }
  if (collected.length === 0) return [];
  loginEnds.sort((a, b) => a.start - b.start);
  const valueMatcher = createKeywordMatcher(text, rules);
  let consumed = 0;
  for (let from = 0, hits = valueMatcher(from); hits[0] !== undefined; ) {
    let chosen: KeywordHit | undefined;
    let valueEnd: number | null = null;
    for (const hit of hits)
      if (((valueEnd = hit.valueEnd()), valueEnd !== null)) {
        chosen = hit;
        break;
      }
    if (chosen === undefined || valueEnd === null) {
      from = hits[0].keyStart + 1;
      hits = valueMatcher(from);
      continue;
    }
    while (consumed < loginEnds.length && loginEnds[consumed].start <= chosen.keyStart) consumed++;
    const overlapping = loginEnds[consumed];
    if (overlapping !== undefined && overlapping.start < valueEnd) {
      const first: string = text[chosen.valueStart] ?? "";
      const stop =
        (first === '"' || first === "'") && valueEnd - 1 > chosen.valueStart && text[valueEnd - 1] === first
          ? Math.max(valueEnd, overlapping.end)
          : nextWhitespace(Math.max(valueEnd, overlapping.end, nextSpecial(overlapping.loginEnd + 1)));
      collected.push({ start: chosen.valueStart, end: stop });
    }
    from = valueEnd;
    hits = valueMatcher(from);
  }
  const state: KeyWalkState = {
    nextKey: createKeywordMatcher(text, rules),
    plainKeys: createKeywordMatcher(text, rules),
    nextLineEnd: firstIndexAfter(text, LINE_BREAKS_G),
    span: 0,
    lineEnd: -1,
    resumeAt: 0,
    overflowEnd: createQuoteOverflow(text, () => state.lineEnd),
  };
  const result: RedactSpan[] = [];
  for (const span of mergeOrderedSpans(collected)) {
    const last = result.at(-1);
    result.push(
      last !== undefined && span.start < last.end
        ? extendSpanAcrossKeys(text, { start: result.pop()!.start, end: Math.max(last.end, span.end) }, state)
        : extendSpanAcrossKeys(text, span, state),
    );
  }
  return result.map((span) => (span.userinfo ? span : trimUnbalancedQuote(text, span)));
}

// ===========================================================================
// PEM 私钥块扫描（源 73844-73885）
// ===========================================================================

/** PEM 搜索前置间隔（源 TXt = 64，与模式表同一 var 声明）。 */
const PEM_SEARCH_GAP = 64;

/** `E8` → findPrivateKeyBlock：定位一个 BEGIN...END PRIVATE KEY 块。 */
export function findPrivateKeyBlock(text: string, fromIndex: number): { start: number; end: number } | null {
  const beginRe = /-----BEGIN[ A-Z0-9_-]{0,100}?PRIVATE KEY(?: BLOCK)?-----/gi;
  const endRe = /-----END[ A-Z0-9_-]{0,100}?PRIVATE KEY(?: BLOCK)?-----/gi;
  beginRe.lastIndex = fromIndex;
  const begin = beginRe.exec(text);
  if (!begin) return null;
  endRe.lastIndex = begin.index + begin[0].length + PEM_SEARCH_GAP;
  const end = endRe.exec(text);
  if (!end) return null;
  return { start: begin.index, end: end.index + end[0].length };
}

/** `kXt` → hasPrivateKeyBlock：文本中是否存在 PEM 私钥块。 */
export function hasPrivateKeyBlock(text: string): boolean {
  return findPrivateKeyBlock(text, 0) !== null;
}

/** `RXt` → redactPemBlocks：将全部 PEM 块替换为 [REDACTED]。 */
export function redactPemBlocks(text: string): string {
  const blocks = findPemRanges(text);
  if (blocks.length === 0) return text;
  let result = "";
  let cursor = 0;
  for (const { start, end } of blocks) {
    result += text.slice(cursor, start) + "[REDACTED]";
    cursor = end;
  }
  return result + text.slice(cursor);
}

/** `CFe` → findPemRanges：找出全部 PEM 私钥块区间。 */
export function findPemRanges(text: string): { start: number; end: number }[] {
  let at = text.indexOf("-----");
  while (at !== -1) {
    while (text.charCodeAt(at + 5) === 45) at++;
    if (
      (text.charCodeAt(at + 5) | 32) === 98 &&
      (text.charCodeAt(at + 6) | 32) === 101 &&
      (text.charCodeAt(at + 7) | 32) === 103 &&
      (text.charCodeAt(at + 8) | 32) === 105 &&
      (text.charCodeAt(at + 9) | 32) === 110
    )
      break;
    at = text.indexOf("-----", at + 5);
  }
  const ranges: { start: number; end: number }[] = [];
  if (at === -1) return ranges;
  for (let block = findPrivateKeyBlock(text, at); block; block = findPrivateKeyBlock(text, block.end)) ranges.push(block);
  return ranges;
}

// ===========================================================================
// replace 回调与区间机制（源 73923-74026）
// ===========================================================================

/** `NN` → redactMatchGroup：保留 match 前缀/引号，把捕获 token 替换为 [REDACTED]。 */
export function redactMatchGroup(match: string, token: unknown): string {
  if (typeof token !== "string") return "[REDACTED]";
  const quote = token.length >= 2 && (token[0] === '"' || token[0] === "'") && token.at(-1) === token[0] ? token[0] : "";
  const at = match.lastIndexOf(token);
  return `${match.slice(0, at)}${quote}[REDACTED]${quote}${match.slice(at + token.length)}`;
}

/** `PXt` → trackedRedactSpec：match → keep/insert/keepEnd 替换规格。 */
export function trackedRedactSpec(match: RegExpMatchArray): TrackedReplaceSpec {
  const token = match[1] as string | undefined;
  if (typeof token !== "string") return { keep: 0, insert: "[REDACTED]" };
  const quoteOffset = token.length >= 2 && (token[0] === '"' || token[0] === "'") && token.at(-1) === token[0] ? 1 : 0;
  const at = match[0].lastIndexOf(token);
  return { keep: at + quoteOffset, insert: "[REDACTED]", keepEnd: match[0].length - at - token.length + quoteOffset };
}

/** `NXt` → mergeIntervals：区间过滤空段、排序、合并重叠。 */
export function mergeIntervals(ranges: [number, number][]): [number, number][] {
  const sorted = ranges.filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of sorted) {
    const last = merged.at(-1);
    if (last !== undefined && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** 赋值扫描配置（源 `_q` 的形状）。 */
interface AssignScanConfig {
  assign: RegExp;
  nextKey: RegExp;
  valueWithWhitespace: RegExp;
  skipsStrays: boolean;
}

/** 赋值扫描正则缓存（源 `_q`）。 */
let assignScanCache: { plain: AssignScanConfig; escaped: AssignScanConfig } | null = null;

/** `IXt` → maskedTailSticky：MASKED_TAIL_SRC 粘性正则。 */
const maskedTailSticky = new RegExp(MASKED_TAIL_SRC, "y");

/** key 前瞻长度上限（源 DXt = 512）。 */
const MAX_KEY_LOOKAHEAD = 512;

/** `LXt` → scanAssignValueRanges：敏感赋值/AWS/GOOGLE/GCP/GCLOUD/AZURE env 值区间扫描。 */
export function scanAssignValueRanges(text: string): [number, number][] {
  assignScanCache ??= {
    plain: {
      assign: new RegExp(`${SENSITIVE_ASSIGN_SRC}|${CLOUD_ASSIGN_SRC}`, "gi"),
      nextKey: new RegExp(NEXT_ASSIGN_KEY_SRC, "iy"),
      valueWithWhitespace: new RegExp(`["']|${AUTH_SCHEME_PREFIX}`, "iy"),
      skipsStrays: false,
    },
    escaped: {
      assign: new RegExp(`${SENSITIVE_ASSIGN_SRC}|${CLOUD_ASSIGN_SRC}|${ESCAPED_ASSIGN_SRC}`, "gi"),
      nextKey: new RegExp(NEXT_ASSIGN_KEY_ESCAPED_SRC, "iy"),
      valueWithWhitespace: new RegExp(`\\\\*["']|${AUTH_SCHEME_PREFIX}`, "iy"),
      skipsStrays: true,
    },
  };
  const plain = scanAssignPattern(text, assignScanCache.plain);
  return ESCAPED_QUOTE_RE.test(text) ? [...plain, ...scanAssignPattern(text, assignScanCache.escaped)] : plain;
}

/** `SDe` → scanAssignPattern：单组赋值正则的 value 区间扫描（含跨 key 链与 stray 跳过）。 */
export function scanAssignPattern(
  text: string,
  { assign, nextKey, valueWithWhitespace, skipsStrays }: AssignScanConfig,
): [number, number][] {
  const ranges: [number, number][] = [];
  let valueStart: number | undefined;
  let assignEnd = 0;
  const maskedTail = maskedTailSticky;
  assign.lastIndex = 0;
  for (let match = assign.exec(text); match !== null; match = assign.exec(text)) {
    const value = match[1] ?? match[2] ?? match[3];
    const end = match.index + match[0].length;
    const valueStartPos = end - value.length;
    nextKey.lastIndex = valueStartPos;
    let nextKeyEnd = value.length <= MAX_KEY_LOOKAHEAD && nextKey.test(text) ? nextKey.lastIndex : undefined;
    if (nextKeyEnd !== undefined && nextKeyEnd < end) {
      valueWithWhitespace.lastIndex = nextKeyEnd;
      if (!valueWithWhitespace.test(text)) nextKeyEnd = undefined;
    }
    if (
      skipsStrays &&
      valueStart !== undefined &&
      match.index >= valueStart &&
      match.index < assignEnd &&
      nextKeyEnd === undefined
    ) {
      valueStart = undefined;
      assign.lastIndex = assignEnd;
      continue;
    }
    if (valueStart !== undefined && match.index < valueStart) {
      const quoted = /^(["'])[^]*\1$/.test(value);
      const quoteOffset = quoted && assignEnd <= valueStartPos ? 1 : 0;
      maskedTail.lastIndex = end;
      ranges.push([valueStartPos + quoteOffset, !quoted && maskedTail.test(text) ? maskedTail.lastIndex : end - quoteOffset]);
    }
    assignEnd = end;
    valueStart = nextKeyEnd;
    if (valueStart !== undefined) assign.lastIndex = valueStartPos;
  }
  return ranges;
}

/** `bDe` → collectRedactRanges：关键字赋值 span + URL 凭据 + 赋值区间合并。 */
export function collectRedactRanges(text: string): [number, number][] {
  const keywordRanges: [number, number][] = collectKeywordValueSpans(text, KEYWORD_VALUE_RULES).map(
    ({ start, end }) => {
      const quoted = /^(["'])[^]*\1$/.test(text.slice(start, end)) ? 1 : 0;
      return [start + quoted, end - quoted];
    },
  );
  const urlRanges = findUserinfoRanges(text);
  const assignRanges = scanAssignValueRanges(text);
  return urlRanges.length === 0 && assignRanges.length === 0
    ? keywordRanges
    : mergeIntervals([...keywordRanges, ...urlRanges, ...assignRanges]);
}

/** `EDe` → applyRedactionRanges：把脱敏区间经 origin 映射应用到 tracked 文本。 */
export function applyRedactionRanges(tracked: TrackedText, ranges: [number, number][]): TrackedText {
  const { text, origin } = tracked;
  const replacements: [number, number, string][] = [];
  let rangeIndex = 0;
  for (let pos = 0; pos < text.length; ) {
    const mapped = origin[pos];
    while (rangeIndex < ranges.length && ranges[rangeIndex][1] <= mapped) rangeIndex++;
    const range: [number, number] | undefined = ranges[rangeIndex];
    if (mapped < 0 || range === undefined || mapped < range[0]) {
      pos++;
      continue;
    }
    let start = pos;
    while (start > 0 && origin[start - 1] < 0) start--;
    while (pos < text.length && (origin[pos] < 0 || (origin[pos] >= range[0] && origin[pos] < range[1]))) pos++;
    const last = replacements.at(-1);
    if (last !== undefined && last[1] >= start) last[1] = pos;
    else replacements.push([start, pos, "[REDACTED]"]);
  }
  return spliceTrackedRanges(tracked, replacements);
}

// 供 cliStreamingRedactor.ts 引用的置信度类型再导出。
export type { SecretConfidence };
