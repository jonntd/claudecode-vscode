/**
 * 密钥脱敏引擎：PEM 私钥块扫描、token 模式匹配脱敏、env 赋值扫描、URL userinfo 脱敏、
 * redactText 主入口。
 *
 * 来源：vendor/bundle.pretty.js 6576-7467（脱敏模块 `fse` + `Jp`）。
 * 注：`fse`（6576-6590）与 `Jp`（7235-7467）为同一脱敏模块的两个初始化段；
 *     下列"跨边界辅助"源自相邻模块（源 5802-6550，属"网络信息提取"批次），
 *     为保证本文件可独立编译与行为完整而逐字保留最小副本，未 import 其他批次文件。
 *
 * 原始压缩符号 → 新命名对照表（本文件）：
 *   ── 跨边界辅助（源 5802-6550，最小副本）──
 *   dR   → capitalizeFirst           （首字母大写）
 *   wo   → cutAtFirst                （在首个分隔符处截断）
 *   nse  → createTrackedText         （创建带 origin 映射的文本）
 *   rse  → replaceTrackedMatches     （按 match 回调替换 tracked 文本）
 *   _R   → spliceTrackedRanges       （向 tracked 文本拼接替换区间）
 *   ww   → decodePercentBytesLatin1  （%XX → Latin-1 字符）
 *   xd   → tryParseUrl               （new URL 容错）
 *   Ey   → decodeURIComponentSafe    （百分比解码，失败回退）
 *   ise  → stripPortIfValid          （端口为 0-65535 时去除端口）
 *   sse  → findBracketCut            （@[ 与 ']' 括号与切割点定位）
 *   ose  → parseScpLikeHost          （scp-like 主机解析）
 *   vy   → parseUrlHostPath          （URL/scp 主机+路径解析）
 *   ase  → extractCredentialSpans    （一段 authority 中的 @ 凭据区间）
 *   $rt  → buildPercentDecodeMap     （构造 百分比解码 → 原索引 映射）
 *   PH   → regexFromPosition         （自位置起的粘性正则匹配器）
 *   ei   → firstIndexAfter           （自位置起首个匹配下标查找器）
 *   use  → createAtIndexFinder       （"@" 或 "%40" 上界受限最近下标查找器）
 *   OH   → findUserinfoRanges        （扫描 "://" 后的 @ 凭据区间）
 *   eot  → scanUrlSpans              （URL 登录信息 span 扫描）
 *   tot  → getCompiledKeywordRule    （关键字规则 → 编译正则，WeakMap 缓存）
 *   bR   → createKeywordMatcher      （位置起点 → 关键字命中匹配器）
 *   cse  → extendSpanAcrossKeys      （跨连续赋值行扩展 span）
 *   not  → isCredentialSpan          （判断 span 是否为 URL 凭据而非赋值）
 *   rot  → createQuoteOverflow       （引号越界上限查找器）
 *   oot  → trimUnbalancedQuote       （去除 span 尾部不平衡引号）
 *   iot  → mergeOrderedSpans         （span 排序合并）
 *   pse  → collectKeywordValueSpans  （关键字赋值 + URL span 合并收集）
 *   Xrt  → SPAN_LINE_WEIGHT = 64     （跨行赋值 span 权重）
 *   Jrt  → URL_SPAN_MAX = 2048       （URL 凭据扫描窗口上限）
 *   ── fse 模块（源 6576-6590）──
 *   Brt  → WHITESPACE_G              （/\s/g）
 *   Hrt  → LINE_BREAKS_G             （/[\n\r\u2028\u2029]/g）
 *   jrt  → ENCODED_AT_BRACKET_G      （/(?:@|%40)(?:\[|%5B)/gi）
 *   zrt  → ENCODED_BRACKET_START_RE  （/^(?:\[|%5B)/i）
 *   Grt  → BRACKET_OR_ENC_G          （/\]|%5D/gi）
 *   Wrt  → WEB_SCHEME_BEFORE_RE      （网址 scheme 结尾检测）
 *   dse  → GIT_SCHEME_BEFORE_RE      （git/ssh scheme 结尾检测）
 *   Krt  → MULTISEP_G                （/[,;|&]/g）
 *   qrt  → SCHEME_HOST_TAIL_RE       （scheme host 前缀检测）
 *   Vrt  → URL_SPECIAL_CHARS_RE      （URL 特殊字符检测）
 *   Yrt  → QUOTE_CHARS_RE            （/["'`]/）
 *   Zrt  → SEP_OR_NEWLINE_G          （/[;|&\n]/g）
 *   Qrt  → WHITESPACE_QUOTES_G       （/[\s"'`]/g）
 *   lse  → keywordRuleCache          （关键字规则编译缓存 WeakMap）
 *   ── Jp 函数与常量（源 6591-7466）──
 *   FH   → findPrivateKeyBlock       （PEM 块定位）
 *   hot  → hasPrivateKeyBlock        （是否存在 PEM 块）
 *   got  → redactPemBlocks           （PEM 块 → [REDACTED]）
 *   Pse  → findPemRanges             （全部 PEM 块区间）
 *   mot  → PEM_SEARCH_GAP = 64       （END 块搜索前置间隔）
 *   _ot  → compileDisplayRules       （显示脱敏规则编译）
 *   Cw   → compileRules              （规则编译，global 控制是否加 g）
 *   Ise  → stripTerminatorSuffix     （去掉尾部 token 终止符片段）
 *   SR   → redactMatchGroup          （replace 回调：保留前缀替换为 [REDACTED]）
 *   yot  → trackedRedactSpec         （tracked 替换规格：keep/insert/keepEnd）
 *   bse  → collectRedactRanges       （合并三类脱敏区间）
 *   Eot  → scanAssignValueRanges     （赋值/AWS/GOOGLE/AZURE env 区间扫描）
 *   DH   → assignScanCache           （assign 扫描正则缓存）
 *   Sse  → scanAssignPattern         （单组赋值正则扫描）
 *   bot  → maskedTailSticky          （Rse 粘性正则）
 *   Sot  → MAX_KEY_LOOKAHEAD = 512   （key 前瞻长度上限）
 *   vot  → REDACT_CACHE_MAX_TEXT = 512
 *   wot  → REDACT_CACHE_MAX_ENTRIES = 512
 *   Dse  → mergeIntervals            （区间排序合并）
 *   Ese  → applyRedactionRanges      （把区间应用到 tracked 文本）
 *   Lse  → SecretRedactionEngine     （脱敏引擎类）
 *   Cot  → defaultSecretRedactor     （模块级默认引擎实例）
 *   Nse  → redactSecrets             （默认引擎 redact 入口）
 *   Tot  → displayRedactReplacer     （显示脱敏 replace 回调）
 *   vse  → decodePercentSequences    （%40/%3a/%5c 解码）
 *   Mse  → redactWithDecodeCheck     （解码一致性校验脱敏）
 *   TR   → redactUrlCredentials      （文本 URL 凭据脱敏）
 *   kot  → sanitizeUrlOrigin         （origin 级脱敏（带解码校验））
 *   ER   → sanitizeOriginImpl        （origin 脱敏实现）
 *   Ad   → sanitizeUrlToken          （URL token 脱敏（带解码校验））
 *   Rot  → sanitizeUrlImpl           （URL 脱敏实现）
 *   Aw   → displaySafeUrl            （展示用 URL 脱敏）
 *   kR   → replaceAllOccurrences     （全量字面替换）
 *   Use  → redactUrlEverywhere       （按 URL 及其变体全文替换 + redactText）
 *   zH   → getUrlVariants            （URL 及其 @ 后变体列表）
 *   Oot  → isComplexUrl              （是否需保守脱敏）
 *   wse  → needsConservativeSanitize （isComplexUrl || hasUrlEncodedAt）
 *   Not  → hasUrlEncodedAt           （编码 @ 检测）
 *   Fse  → hasEncodedAtHost          （hostname 含 %3a 且路径含 @）
 *   RR   → hasEmbeddedCredentials    （/:|%3a/i 检测）
 *   $se  → isScpLikeWithUser         （scp-like 且带 userinfo）
 *   wy   → isScpLike                 （scp-like 形态检测）
 *   vR   → validateUrlSanitize       （脱敏结果安全性校验，失败 → [redacted URL]）
 *   Iot  → isBrokenAuthority         （authority 结构破损检测）
 *   Dot  → hasUrlHost                （new URL 有 host）
 *   Lot  → isHostColonMismatch       （scp host 与脱敏结果不一致检测）
 *   GH   → isUserinfoSafeScheme      （非 ssh 系 scheme）
 *   ga   → stripControlChars         （去首部控制符与 \t\n\r）
 *   xR   → hasDoubleSchemeCredentials（双 scheme 带凭据检测）
 *   Hse  → isWindowsPathWithUser     （Windows 路径带 @ 检测）
 *   Fot  → windowsPathUserCheck      （反斜杠后含 @ 检测）
 *   $ot  → hasEncodedBracketUser     （git/ssh URL 编码 @[ 检测）
 *   Bot  → isSshHostMismatch         （ssh host 与 URL host 不一致）
 *   jse  → isDestinationSuspicious   （目标地址可疑总检测）
 *   Hot  → windowsFileColonInUser    （file: 路径冒号在 @ 前检测）
 *   jot  → isPlainPathUser           （纯路径式 userinfo 检测）
 *   WH   → schemePrefixLength        （scheme:// 前缀长度）
 *   KH   → lastUserinfoIndex         （最后一个 @ 的有效下标）
 *   zot  → isHostLikeBeforeAt        （@ 前是否形如 host）
 *   qot  → findEncodedUserEnd        （编码场景 userinfo 结束下标）
 *   qH   → redactText                （redactText 主入口）
 *   LH   → shouldApplyRule           （规则是否适用于当前文本）
 *   zi   → REDACTED_URL = "[redacted URL]"
 *   CR   → SCHEME_LEAD_SRC           （scheme 前导捕获组源）
 *   Mot  → WEB_SCHEMES_SRC           （https?|wss?|ftps?）
 *   Bse  → GIT_SCHEMES_SRC           （ssh+git|git+ssh|ssh|git）
 *   Uot  → SCHEMEY_PREFIX_RE         （scheme 前缀检测正则）
 *   Got  → URL_TOKEN_G               （URL token 全局正则）
 *   Tw   → URL_DELIMITER_RE          （URL 边界字符类）
 *   Wot  → AT_SIGN_TOKEN_G           （含 @ token 全局正则）
 *   Kot  → SCHEME_COLON_G            （scheme: 全局正则）
 *   Vot  → DISPLAY_ACRONYMS          （显示 label 缩写映射）
 *   xot  → DISPLAY_META_CHARS_RE     （显示脱敏拒绝字符集）
 *   Aot  → DISPLAY_PATH_CHARS_RE     （显示脱敏拒绝路径字符集）
 *   jH   → WINDOWS_PATH_RE           （Windows 路径正则）
 *   Pot  → COLON_OR_ENCODED_RE       （/:|%3a/i）
 *   wwr  → JWT_PATTERN_RE            （JWT 非全局正则，本区间未用，保留）
 *   Cwr  → JWT_PATTERN_G             （JWT 全局正则，本区间未用，保留）
 *   Ewr  → WHITESPACE_ZW_RE          （Cy 正则，本区间未用，保留）
 *   vwr  → VALUE_TERMINATOR_RE       （value 终止符正则，本区间未用，保留）
 *   uot  → KEYWORD_VALUE_RULES       （关键字赋值规则表 [lot, cot, aot]）
 *   lot  → SENSITIVE_KEYWORD_RULE
 *   cot  → CLOUD_ENV_RULE
 *   aot  → AUTH_SCHEME_RULE
 */

import {
  ASSIGN_VALUE_SRC,
  AUTH_SCHEME_PREFIX,
  CLOUD_ASSIGN_SRC,
  ESCAPED_ASSIGN_SRC,
  ESCAPED_QUOTE_RE,
  GAP_CLASS_SRC,
  injectZeroWidth,
  JWT_TOKEN_SRC,
  MASKED_TAIL_SRC,
  NEXT_ASSIGN_KEY_ESCAPED_SRC,
  NEXT_ASSIGN_KEY_SRC,
  SECRET_PATTERNS,
  SENSITIVE_ASSIGN_SRC,
  SENSITIVE_GAP_CLASS,
  SENSITIVE_KEYWORD_RE,
  type SecretConfidence,
  TOKEN_END_GUARD_SRC,
  TOKEN_START_GUARD_SRC,
  TOKEN_TERMINATOR_SRC,
} from "./secretPatterns";

// ===========================================================================
// 跨边界辅助（最小副本，见文件头说明）
// ===========================================================================

/** 再导出模式表，便于其他模块从本文件取用。 */
export { SECRET_PATTERNS };
export type { SecretPatternDef, SecretConfidence } from "./secretPatterns";

/** 带原文位置映射的文本（源 `nse`/`_R` 的数据形状）。 */
export interface TrackedText {
  text: string;
  origin: Int32Array;
}

/** tracked 替换规格（源 `yot` 的返回形状）。 */
export interface TrackedReplaceSpec {
  keep: number;
  insert: string;
  keepEnd?: number;
}

/** `dR` → capitalizeFirst：首字母大写。 */
function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `wo` → cutAtFirst：在首个 delimiter 处截断。 */
function cutAtFirst(text: string, delimiter: string): string {
  const at = text.indexOf(delimiter);
  return at === -1 ? text : text.slice(0, at);
}

/** `nse` → createTrackedText：origin[i] = i 的恒等映射。 */
function createTrackedText(text: string): TrackedText {
  const origin = new Int32Array(text.length);
  for (let i = 0; i < text.length; i++) origin[i] = i;
  return { text, origin };
}

/** `rse` → replaceTrackedMatches：对 tracked 文本逐 match 生成替换区间再拼接。 */
function replaceTrackedMatches(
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

/** `_R` → spliceTrackedRanges：按 [start, end, insert] 拼接并维护 origin 映射（插入区映射 -1）。 */
function spliceTrackedRanges(tracked: TrackedText, ranges: [number, number, string][]): TrackedText {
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

/** `ww` → decodePercentBytesLatin1：%XX → Latin-1 字符（%00 保留原样）。 */
function decodePercentBytesLatin1(text: string): string {
  return text.replace(/%([0-9A-Fa-f]{2})/g, (match, hex: string) => {
    const code = parseInt(hex, 16);
    return code === 0 ? match : String.fromCharCode(code);
  });
}

/** `xd` → tryParseUrl：new URL 容错包装。 */
function tryParseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** `Ey` → decodeURIComponentSafe：百分比解码，失败回退 Latin-1 解码。 */
function decodeURIComponentSafe(text: string): string {
  return text.replace(/(?:%(?!00)[0-9A-Fa-f]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return decodePercentBytesLatin1(run);
    }
  });
}

/** `ise` → stripPortIfValid：端口为 0-65535 的数字时去除 ":port"。 */
function stripPortIfValid(text: string): string {
  const colon = text.indexOf(":");
  const port = text.slice(colon + 1);
  if (colon === -1 || !/^[ \t\n\v\f\r]*[+-]?\d+$/.test(port)) return text;
  const parsed = Number.parseInt(port.trim(), 10);
  return parsed >= 0 && parsed < 65536 ? text.slice(0, colon) : text;
}

/** `sse` → findBracketCut：定位 "@[" 后的 ']' 与切割串下标。 */
function findBracketCut(text: string, cut: string): { open: number; close: number; cut: number } {
  const encodedAt = text.indexOf("@[");
  const start = encodedAt === -1 ? 0 : encodedAt + 1;
  const open = text[start] === "[" ? start : -1;
  const close = open === -1 ? -1 : text.indexOf("]", open + 1);
  const at = text.indexOf(cut, close === -1 ? 0 : close + 1);
  return { open, close, cut: at };
}

/** `ose` → parseScpLikeHost：scp-like（user@host:port/path）解析。 */
function parseScpLikeHost(text: string, mode: string): { host: string; path: string } | null {
  const { open, close, cut } = findBracketCut(text, mode);
  const openAt = open === -1 ? 0 : open;
  const slash = text.indexOf("/");
  if (mode === ":" && (cut === -1 || (slash !== -1 && slash < text.indexOf(":")))) return null;
  const path = cut === -1 ? "" : text.slice(mode === ":" ? cut + 1 : cut);
  if (close !== -1) {
    const afterBracket = text.slice(close + 1, cut === -1 ? text.length : cut);
    const withoutOpen = text.slice(0, openAt) + text.slice(openAt + 1, close);
    const cleaned = stripPortIfValid(afterBracket) !== afterBracket ? withoutOpen : stripPortIfValid(withoutOpen);
    const userHost = cleaned.slice(cleaned.lastIndexOf("@") + 1);
    const host = tryParseUrl(`ssh://[${userHost}]/`)?.hostname;
    return userHost ? { host: host || userHost, path } : null;
  }
  const beforeCut = cut === -1 ? text : text.slice(0, cut);
  const userHost = beforeCut.slice(beforeCut.lastIndexOf("@") + 1);
  if (userHost.startsWith("[")) return null;
  const host = mode === "/" ? userHost.replace(/:\d*$/, "") : userHost;
  return host ? { host, path } : null;
}

/** `vy` → parseUrlHostPath：URL/scp 主机+路径解析。 */
function parseUrlHostPath(text: string, { asRewritten = false } = {}): { host: string; path: string } | null {
  const trimmed = text.trimStart();
  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(trimmed);
  if (schemeMatch) {
    const scheme = schemeMatch[1]?.toLowerCase();
    if (scheme === "file") return null;
    if (scheme === "http" || scheme === "https") {
      const parsed = tryParseUrl(trimmed);
      return parsed?.hostname ? { host: parsed.hostname, path: parsed.pathname } : null;
    }
    return parseScpLikeHost(decodeURIComponentSafe(trimmed.slice(schemeMatch[0].length)), "/");
  }
  return parseScpLikeHost(asRewritten ? decodeURIComponentSafe(trimmed) : trimmed, ":");
}

/** `$rt` → buildPercentDecodeMap：构造 解码文本 → 原始下标 的映射。 */
function buildPercentDecodeMap(text: string): { text: string; from: (index: number) => number } {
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
        const cp = ch.codePointAt(0)!;
        return cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
      });
    } catch {
      decodedRun = decodePercentBytesLatin1(run[0]);
      widths = Array.from(decodedRun, () => 1);
    }
    let offset = runIndex;
    let pos = 0;
    for (const width of widths) {
      const units = decodedRun.codePointAt(pos)! > 65535 ? 2 : 1;
      for (let i = 0; i < units; i++) map.push(offset);
      pos += units;
      offset += 3 * width;
    }
    consumed = runIndex + run[0].length;
  }
  for (let i = consumed; i <= text.length; i++) map.push(i);
  return { text: decoded + text.slice(consumed), from: (index) => map[index] };
}

/** `ase` → extractCredentialSpans：单段 authority（"host[:port]/path" 之前）@ 凭据区间。 */
function extractCredentialSpans(segment: string): [number, number][] {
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

/** `PH` → regexFromPosition：自位置起的粘性正则匹配器（带前进缓存）。 */
function regexFromPosition(text: string, regex: RegExp): (from: number) => RegExpExecArray | null {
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

/** `ei` → firstIndexAfter：自位置起首个匹配下标（无匹配返回 text.length）。 */
function firstIndexAfter(text: string, regex: RegExp): (from: number) => number {
  const matcher = regexFromPosition(text, regex);
  return (from) => matcher(from)?.index ?? text.length;
}

/** `use` → createAtIndexFinder：limit 上界内最近的 "@"（encoded 时 "%40"）下标查找器。 */
function createAtIndexFinder(text: string, encoded: boolean): (from: number, limit: number) => number {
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
// fse 模块共享正则（源 6576-6590）
// ===========================================================================

/** 跨行赋值 span 权重（源 Xrt = 64）。 */
const SPAN_LINE_WEIGHT = 64;
/** URL 凭据扫描窗口上限（源 Jrt = 2048）。 */
const URL_SPAN_MAX = 2048;

const WHITESPACE_G = /\s/g; // 源 Brt
const LINE_BREAKS_G = /[\n\r\u2028\u2029]/g; // 源 Hrt
const ENCODED_AT_BRACKET_G = /(?:@|%40)(?:\[|%5B)/gi; // 源 jrt
const ENCODED_BRACKET_START_RE = /^(?:\[|%5B)/i; // 源 zrt
const BRACKET_OR_ENC_G = /\]|%5D/gi; // 源 Grt
const WEB_SCHEME_BEFORE_RE = /(?:^|[^A-Za-z0-9+.-])(?:https?|wss?|ftps?)$/i; // 源 Wrt
const GIT_SCHEME_BEFORE_RE = /(?:^|[^A-Za-z0-9+.-])(?:ssh|git|git\+ssh|ssh\+git)$/i; // 源 dse
const MULTISEP_G = /[,;|&]/g; // 源 Krt
const SCHEME_HOST_TAIL_RE = /(?:^|[^A-Za-z0-9+.-])[A-Za-z][A-Za-z0-9+.-]{0,31}$/; // 源 qrt
const URL_SPECIAL_CHARS_RE = /["'`|,;&<>()[\]\\@/?#]|%40|%5B/i; // 源 Vrt
const QUOTE_CHARS_RE = /["'`]/; // 源 Yrt
const SEP_OR_NEWLINE_G = /[;|&\n]/g; // 源 Zrt
const WHITESPACE_QUOTES_G = /[\s"'`]/g; // 源 Qrt

/** 关键字规则编译缓存（源 lse WeakMap）。 */
const keywordRuleCache = new WeakMap<object, CompiledKeywordRule>();

// ===========================================================================
// URL span 扫描机制（跨边界最小副本，源 6273-6550）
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

/** `OH` → findUserinfoRanges：扫描 "://" 后（git/ssh scheme）的 @ 凭据区间。 */
function findUserinfoRanges(text: string): [number, number][] {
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

/** `eot` → scanUrlSpans：URL 登录信息 span 与 host 字段扫描。 */
function scanUrlSpans(text: string): { spans: UrlSpan[]; hostParts: HostPart[] } {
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

/** `tot` → getCompiledKeywordRule：关键字规则 → 编译正则（WeakMap 缓存）。 */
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

/** `bR` → createKeywordMatcher：自位置起查找最近的关键字赋值命中（多规则并列）。 */
function createKeywordMatcher(text: string, rules: KeywordValueRule[]): (from: number) => KeywordHit[] {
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

/** `cse` → extendSpanAcrossKeys：跨连续赋值行扩展 span（受 span 预算约束）。 */
function extendSpanAcrossKeys(text: string, span: RedactSpan, state: KeyWalkState): RedactSpan {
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

/** `not` → isCredentialSpan：span 是否为 URL 凭据而非关键字赋值。 */
function isCredentialSpan(text: string, span: UrlSpan, state: KeyWalkState): boolean {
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

/** `rot` → createQuoteOverflow：引号越界上限查找器。 */
function createQuoteOverflow(text: string, lineEnd: () => number): (from: number) => number {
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

/** `oot` → trimUnbalancedQuote：span 尾部为不平衡引号时回退一位。 */
function trimUnbalancedQuote(text: string, span: RedactSpan): RedactSpan {
  const last: string | undefined = text[span.end - 1];
  if (last === undefined || !QUOTE_CHARS_RE.test(last)) return span;
  return (text.slice(span.start, span.end).split(last).length - 1) % 2 === 1
    ? { start: span.start, end: span.end - 1 }
    : span;
}

/** `iot` → mergeOrderedSpans：span 按 start 排序并合并重叠（合并后仅保留 start/end）。 */
function mergeOrderedSpans(spans: RedactSpan[]): RedactSpan[] {
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: RedactSpan[] = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last === undefined || span.start >= last.end) merged.push(span);
    else merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, span.end) };
  }
  return merged;
}

/** `pse` → collectKeywordValueSpans：关键字赋值 span + URL span 合并收集。 */
function collectKeywordValueSpans(text: string, rules: KeywordValueRule[]): RedactSpan[] {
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
// 关键字赋值规则（源 7252-7256：aot/lot/cot/uot）
// ===========================================================================

/** 关键字赋值规则定义（源 aot/lot/cot 的形状）。 */
export interface KeywordValueRule {
  word: string;
  tail: string;
  separator: string;
  value: string;
}

/** Bearer/Basic 认证头规则（源 aot）。 */
const AUTH_SCHEME_RULE: KeywordValueRule = {
  word: "\\b(?:Bearer|Basic)",
  tail: "",
  separator: `${GAP_CLASS_SRC}+`,
  value: "[A-Za-z0-9+/=._~-]{20,}",
};

/** 敏感关键字赋值规则（源 lot）。 */
const SENSITIVE_KEYWORD_RULE: KeywordValueRule = {
  word: `(?:${SENSITIVE_KEYWORD_RE.source})`,
  tail: "[\\w.-]",
  separator: `["']?${GAP_CLASS_SRC}*[=:]${GAP_CLASS_SRC}*`,
  value: ASSIGN_VALUE_SRC,
};

/** 云厂商 env 赋值规则（源 cot）。 */
const CLOUD_ENV_RULE: KeywordValueRule = {
  word: "\\b(?:AWS|GOOGLE|GCP|GCLOUD|AZURE)_\\w",
  tail: "\\w",
  separator: `${GAP_CLASS_SRC}*[=:]${GAP_CLASS_SRC}*`,
  value: ASSIGN_VALUE_SRC,
};

/** `uot` → KEYWORD_VALUE_RULES：[lot, cot, aot]。 */
const KEYWORD_VALUE_RULES: KeywordValueRule[] = [SENSITIVE_KEYWORD_RULE, CLOUD_ENV_RULE, AUTH_SCHEME_RULE];

// ===========================================================================
// PEM 私钥块扫描（源 6591-6640）
// ===========================================================================

/** PEM 搜索前置间隔（源 mot = 64）。 */
const PEM_SEARCH_GAP = 64;

/** `FH` → findPrivateKeyBlock：定位一个 BEGIN...END PRIVATE KEY 块。 */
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

/** `hot` → hasPrivateKeyBlock：文本中是否存在 PEM 私钥块。 */
export function hasPrivateKeyBlock(text: string): boolean {
  return findPrivateKeyBlock(text, 0) !== null;
}

/** `got` → redactPemBlocks：将全部 PEM 块替换为 [REDACTED]。 */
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

/** `Pse` → findPemRanges：找出全部 PEM 私钥块区间。 */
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
// 规则编译（源 6642-6700）
// ===========================================================================

/** 编译后的脱敏规则。 */
export interface CompiledSecretRule {
  id: string;
  confidence: SecretConfidence;
  redactOnly?: boolean;
  prefilter?: RegExp;
  re: RegExp;
}

/** 编译后的显示脱敏规则。 */
export interface CompiledDisplayRule {
  id: string;
  confidence: SecretConfidence;
  prefilter?: RegExp;
  re: RegExp;
}

/** `Ise` → stripTerminatorSuffix：去掉尾部 token 终止符片段。 */
function stripTerminatorSuffix(source: string): string {
  return source.endsWith(TOKEN_TERMINATOR_SRC) ? source.slice(0, -TOKEN_TERMINATOR_SRC.length) : source;
}

/** `_ot` → compileDisplayRules：显示脱敏规则（高置信度加边界断言变体）。 */
export function compileDisplayRules(): CompiledDisplayRule[] {
  return SECRET_PATTERNS.map(({ id, confidence, source, flags = "", displayRun }) => {
    const base = { id, confidence };
    const globalFlags = flags.replace("g", "") + "g";
    if (confidence !== "high") return { ...base, re: new RegExp(source, globalFlags) };
    const stripped = stripTerminatorSuffix(source);
    if (displayRun === undefined)
      return { ...base, re: new RegExp(TOKEN_START_GUARD_SRC + stripped + TOKEN_END_GUARD_SRC, globalFlags) };
    return {
      ...base,
      prefilter: new RegExp(stripped, flags.replace("g", "")),
      re: new RegExp(
        `(?<!${displayRun})(?=${displayRun}+${TOKEN_END_GUARD_SRC})${displayRun}*?${TOKEN_START_GUARD_SRC}(${stripped})${TOKEN_END_GUARD_SRC}`,
        globalFlags,
      ),
    };
  });
}

/** `Cw` → compileRules：模式表 → 编译规则；global=true 时全部加 g 标志。 */
export function compileRules(global: boolean): CompiledSecretRule[] {
  return SECRET_PATTERNS.map((pattern) => {
    const flags = (pattern.flags ?? "").replace("g", "");
    const base = {
      id: pattern.id,
      confidence: pattern.confidence,
      ...(pattern.redactOnly === true && { redactOnly: pattern.redactOnly }),
      ...(pattern.prefilter !== undefined && { prefilter: pattern.prefilter }),
    };
    if (pattern.run === undefined)
      return { ...base, re: new RegExp(pattern.source, global ? flags + "g" : (pattern.flags ?? "")) };
    return {
      ...base,
      prefilter: new RegExp(stripTerminatorSuffix(pattern.source), flags),
      re: new RegExp(
        `(?:(?<!${pattern.run})|(?<=\\\\[nr]))(?=${pattern.run}+${TOKEN_TERMINATOR_SRC})${pattern.run}*?${pattern.source}`,
        global ? flags + "g" : flags,
      ),
    };
  });
}

// ===========================================================================
// replace 回调与区间机制（源 6691-6810）
// ===========================================================================

/** `SR` → redactMatchGroup：保留 match 前缀/引号，把捕获 token 替换为 [REDACTED]。 */
function redactMatchGroup(match: string, token: unknown): string {
  if (typeof token !== "string") return "[REDACTED]";
  const quote = token.length >= 2 && (token[0] === '"' || token[0] === "'") && token.at(-1) === token[0] ? token[0] : "";
  const at = match.lastIndexOf(token);
  return `${match.slice(0, at)}${quote}[REDACTED]${quote}${match.slice(at + token.length)}`;
}

/** `yot` → trackedRedactSpec：match → keep/insert/keepEnd 替换规格。 */
function trackedRedactSpec(match: RegExpMatchArray): TrackedReplaceSpec {
  const token = match[1] as string | undefined;
  if (typeof token !== "string") return { keep: 0, insert: "[REDACTED]" };
  const quoteOffset = token.length >= 2 && (token[0] === '"' || token[0] === "'") && token.at(-1) === token[0] ? 1 : 0;
  const at = match[0].lastIndexOf(token);
  return { keep: at + quoteOffset, insert: "[REDACTED]", keepEnd: match[0].length - at - token.length + quoteOffset };
}

/** `Dse` → mergeIntervals：区间过滤空段、排序、合并重叠。 */
function mergeIntervals(ranges: [number, number][]): [number, number][] {
  const sorted = ranges.filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of sorted) {
    const last = merged.at(-1);
    if (last !== undefined && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** 赋值扫描配置（源 DH 的形状）。 */
interface AssignScanConfig {
  assign: RegExp;
  nextKey: RegExp;
  valueWithWhitespace: RegExp;
  skipsStrays: boolean;
}

/** 赋值扫描正则缓存（源 DH）。 */
let assignScanCache: { plain: AssignScanConfig; escaped: AssignScanConfig } | null = null;

/** `bot` → maskedTailSticky：Rse 粘性正则。 */
const maskedTailSticky = new RegExp(MASKED_TAIL_SRC, "y");

/** key 前瞻长度上限（源 Sot = 512）。 */
const MAX_KEY_LOOKAHEAD = 512;

/** `Eot` → scanAssignValueRanges：敏感赋值/AWS/GOOGLE/AZURE env 值区间扫描。 */
function scanAssignValueRanges(text: string): [number, number][] {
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

/** `Sse` → scanAssignPattern：单组赋值正则的 value 区间扫描（含跨 key 链与 stray 跳过）。 */
function scanAssignPattern(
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

/** `bse` → collectRedactRanges：关键字赋值 span + URL 凭据 + 赋值区间合并。 */
function collectRedactRanges(text: string): [number, number][] {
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

/** `Ese` → applyRedactionRanges：把脱敏区间经 origin 映射应用到 tracked 文本。 */
function applyRedactionRanges(tracked: TrackedText, ranges: [number, number][]): TrackedText {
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

// ===========================================================================
// 脱敏引擎类（源 6811-6930 Lse）
// ===========================================================================

/** `Lse` → SecretRedactionEngine：密钥脱敏引擎（规则懒编译 + LRU 文本缓存）。 */
export class SecretRedactionEngine {
  testRules: CompiledSecretRule[] | null = null;
  redactRules: CompiledSecretRule[] | null = null;
  displayRules: CompiledDisplayRule[] | null = null;
  resultCache = new Map<string, string>();

  /** `scan`：检测文本命中的高置信度规则（供测试/展示 label），外加 private-key。 */
  scan(text: string): { ruleId: string; label: string }[] {
    this.testRules ??= compileRules(false);
    const results: { ruleId: string; label: string }[] = [];
    for (const rule of this.testRules)
      if (rule.confidence === "high" && rule.prefilter?.test(text) !== false && rule.re.test(text))
        results.push({
          ruleId: rule.id,
          label: rule.id
            .split("-")
            .map((part) => DISPLAY_ACRONYMS[part] ?? capitalizeFirst(part))
            .join(" "),
        });
    if (hasPrivateKeyBlock(text)) results.push({ ruleId: "private-key", label: "Private Key" });
    return results;
  }

  /** `redactContext`：PEM 块 + 低置信度规则（redactOnly 仅当 includeRedactOnly）。 */
  redactContext(text: string, includeRedactOnly = false): string {
    this.redactRules ??= compileRules(true);
    let redacted = redactPemBlocks(text);
    for (const rule of this.redactRules)
      if (rule.confidence === "low" && shouldApplyRule(rule, includeRedactOnly, redacted))
        redacted = redacted.replace(rule.re, redactMatchGroup);
    return redacted;
  }

  /** `redactTokens`：全部高置信度 token 脱敏。 */
  redactTokens(text: string): string {
    this.redactRules ??= compileRules(true);
    let redacted = text;
    for (const rule of this.redactRules)
      if (rule.confidence === "high" && rule.prefilter?.test(redacted) !== false)
        redacted = redacted.replace(rule.re, redactMatchGroup);
    return redacted;
  }

  /** `trackedByRules`：tracked 文本的低置信度上下文 + 高置信度 token 脱敏。 */
  trackedByRules(text: string, includeRedactOnly = false): TrackedText {
    return this.trackedTokens(this.trackedContext(text, includeRedactOnly));
  }

  /** `trackedContext`：PEM 块 [REDACTED] + 低置信度规则（tracked）。 */
  trackedContext(text: string, includeRedactOnly = false): TrackedText {
    const withPem = spliceTrackedRanges(
      createTrackedText(text),
      findPemRanges(text).map(({ start, end }) => [start, end, "[REDACTED]"] as [number, number, string]),
    );
    return this.trackedRules(withPem, "low", includeRedactOnly);
  }

  /** `redactOnlyRules`：仅 redactOnly 规则（强制 includeRedactOnly）。 */
  redactOnlyRules(text: string): string {
    this.redactRules ??= compileRules(true);
    let redacted = text;
    for (const rule of this.redactRules)
      if (rule.redactOnly === true && shouldApplyRule(rule, true, redacted))
        redacted = redacted.replace(rule.re, redactMatchGroup);
    return redacted;
  }

  /** `trackedTokens`：tracked 文本的高置信度 token 脱敏。 */
  trackedTokens(tracked: TrackedText): TrackedText {
    return this.trackedRules(tracked, "high");
  }

  /** `trackedRules`：按置信度对 tracked 文本应用规则（yot 替换规格）。 */
  trackedRules(tracked: TrackedText, confidence: SecretConfidence, includeRedactOnly = false): TrackedText {
    this.redactRules ??= compileRules(true);
    let result = tracked;
    for (const rule of this.redactRules)
      if (rule.confidence === confidence && shouldApplyRule(rule, includeRedactOnly, result.text)) {
        rule.re.lastIndex = 0;
        result = replaceTrackedMatches(result, rule.re, trackedRedactSpec);
      }
    return result;
  }

  /** `redactWithUrlRanges`：有脱敏区间时走 tracked+区间合并，否则常规两级脱敏。 */
  redactWithUrlRanges(text: string): string {
    const ranges = collectRedactRanges(text);
    return ranges.length === 0
      ? this.redactTokens(this.redactContext(text, true))
      : applyRedactionRanges(this.trackedByRules(text, true), ranges).text;
  }

  /** `redactTracked`：tracked 形式的完整脱敏结果。 */
  redactTracked(text: string): TrackedText {
    return applyRedactionRanges(this.trackedByRules(text, true), collectRedactRanges(text));
  }

  /** `redact`：主入口（≤512 字符文本走 LRU 缓存）。 */
  redact(text: string): string {
    const cacheable = text.length <= REDACT_CACHE_MAX_TEXT;
    if (cacheable) {
      const cached = this.resultCache.get(text);
      if (cached !== undefined) return cached;
    }
    const result = this.redactWithUrlRanges(text);
    if (cacheable) {
      if (this.resultCache.size >= REDACT_CACHE_MAX_ENTRIES)
        this.resultCache.delete(this.resultCache.keys().next().value as string);
      this.resultCache.set(text, result);
    }
    return result;
  }

  /** `redactForDisplay`：显示脱敏（高置信度 + 边界变体，Tot 回调）。 */
  redactForDisplay(text: string): string {
    this.displayRules ??= compileDisplayRules();
    let redacted = text;
    for (const rule of this.displayRules) {
      if (rule.confidence !== "high" || rule.prefilter?.test(redacted) === false) continue;
      redacted = redacted.replace(rule.re, displayRedactReplacer);
    }
    return redacted;
  }
}

/** 缓存容量（源 vot = 512 / wot = 512）。 */
const REDACT_CACHE_MAX_TEXT = 512;
const REDACT_CACHE_MAX_ENTRIES = 512;

/** `Cot` → defaultSecretRedactor：模块级默认引擎实例。 */
const defaultSecretRedactor = new SecretRedactionEngine();

/** `Nse` → redactSecrets：默认引擎 redact 入口。 */
export function redactSecrets(text: string): string {
  return defaultSecretRedactor.redact(text);
}

/** `LH` → shouldApplyRule：规则是否适用于当前文本。 */
function shouldApplyRule(rule: CompiledSecretRule, includeRedactOnly: boolean, text: string): boolean {
  return (includeRedactOnly || rule.redactOnly !== true) && (rule.prefilter === undefined || rule.prefilter.test(text));
}

// ===========================================================================
// URL 脱敏与 redactText（源 6931-7224 + 7433-7466）
// ===========================================================================

/** `[redacted URL]` 占位（源 zi）。 */
export const REDACTED_URL = "[redacted URL]";

/** `Tot` → displayRedactReplacer：显示脱敏回调（含元字符的值不脱敏）。 */
function displayRedactReplacer(match: string, token: unknown): string {
  const candidate = typeof token === "string" ? token : match;
  if (DISPLAY_META_CHARS_RE.test(candidate) || DISPLAY_PATH_CHARS_RE.test(candidate)) return match;
  return redactMatchGroup(match, token);
}

/** `vse` → decodePercentSequences：解码 %40/%3a(/%5c) 序列。 */
function decodePercentSequences(text: string): string {
  const trimmed = stripControlChars(text);
  if (!/%(?:40|3a|5c)/i.test(trimmed)) return text;
  const isWebUrl = /^(?:https?|wss?|ftp|file):/i.test(trimmed);
  return trimmed.replace(isWebUrl ? /%(40|3a)/gi : /%(40|3a|5c)/gi, (_match, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
}

/** `Mse` → redactWithDecodeCheck：原串与解码串脱敏结果一致才采用，否则占位。 */
function redactWithDecodeCheck(text: string, redact: (input: string) => string, fallback: string): string {
  const direct = redact(text);
  const decoded = decodePercentSequences(text);
  if (direct === fallback || decoded === text) return direct;
  return direct !== null && decodePercentSequences(direct) === redact(decoded) ? direct : fallback;
}

/** `TR` → redactUrlCredentials：对文本中 URL @ 凭据区间脱敏并修复残留 userinfo。 */
export function redactUrlCredentials(text: string): string {
  const parts: string[] = [];
  let cursor = 0;
  for (const [start, end] of mergeIntervals(findUserinfoRanges(text))) {
    parts.push(text.slice(cursor, start), "[REDACTED]");
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts
    .join("")
    .replace(/:\/\/[^/?#]*(@|%40)/g, (match, at: string) => (at === "@" ? "://" : "://[REDACTED]%40"));
}

/** `kot` → sanitizeUrlOrigin：origin 级 URL 脱敏（带解码一致性校验）。 */
function sanitizeUrlOrigin(url: string): string {
  return redactWithDecodeCheck(url, sanitizeOriginImpl, REDACTED_URL);
}

/** `ER` → sanitizeOriginImpl：origin 脱敏实现。 */
function sanitizeOriginImpl(url: string): string {
  if (!url) return url;
  if (hasDoubleSchemeCredentials(url) || isWindowsPathWithUser(url) || isScpLikeWithUser(url)) return REDACTED_URL;
  try {
    const parsed = new URL(url);
    if (!parsed.host) throw TypeError("opaque");
    if (
      ((parsed.username !== "" || parsed.password !== "") &&
        `${parsed.pathname}${parsed.search}${parsed.hash}`.includes("@")) ||
      hasEncodedAtHost(parsed) ||
      isDestinationSuspicious(url, parsed)
    )
      return REDACTED_URL;
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    const trimmed = stripControlChars(url);
    const schemeEnd = schemePrefixLength(trimmed);
    const rest = trimmed.slice(schemeEnd);
    const atIndex = lastUserinfoIndex(rest);
    const queryIndex = rest.search(/[?#]/);
    if (atIndex !== -1 && queryIndex !== -1 && queryIndex < atIndex) return REDACTED_URL;
    const afterAt = atIndex === -1 ? rest : rest.slice(atIndex + 1);
    const atInAfter = afterAt.search(/[?#]/);
    if (
      atInAfter !== -1 &&
      afterAt.includes("@", atInAfter) &&
      (atIndex !== -1 || !isHostLikeBeforeAt(afterAt, atInAfter, schemeEnd !== 0))
    )
      return REDACTED_URL;
    const authority = cutAtFirst(cutAtFirst(atIndex === -1 ? trimmed : trimmed.slice(schemeEnd + atIndex + 1), "?"), "#");
    const lastAt = authority.lastIndexOf("@");
    const host = lastAt === -1 ? authority : authority.slice(lastAt + 1);
    return isScpLike(host) &&
      !isScpLike(trimmed) &&
      !/^:\d+\/?$/.test(host.startsWith("[") ? host.slice(host.indexOf("]") + 1) : host.slice(host.indexOf(":")))
      ? REDACTED_URL
      : host;
  }
}

/** `Ad` → sanitizeUrlToken：URL token 脱敏（带解码一致性校验）。 */
export function sanitizeUrlToken(url: string): string {
  return redactWithDecodeCheck(url, sanitizeUrlImpl, REDACTED_URL);
}

/** `Rot` → sanitizeUrlImpl：URL 脱敏实现。 */
function sanitizeUrlImpl(url: string): string {
  if (hasDoubleSchemeCredentials(url) || isScpLikeWithUser(url)) return REDACTED_URL;
  if (WINDOWS_PATH_RE.test(url)) {
    const queryIndex = url.indexOf("?", url.startsWith("\\\\?\\") ? 4 : 0);
    return queryIndex === -1 ? url : url.slice(0, queryIndex);
  }
  if (isWindowsPathWithUser(url) && !isPlainPathUser(url)) return REDACTED_URL;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return validateUrlSanitize(url, needsConservativeSanitize(url) ? sanitizeOriginImpl(url) : url);
  }
  if (!parsed.host)
    return validateUrlSanitize(url, parsed.search || parsed.hash || needsConservativeSanitize(url) ? sanitizeOriginImpl(url) : url);
  if (isDestinationSuspicious(url, parsed)) return REDACTED_URL;
  const nonSshUser = parsed.username !== "" && isUserinfoSafeScheme(parsed.protocol.slice(0, -1));
  const userWithoutPath = parsed.username !== "" && !/^[^:]*:\//.test(stripControlChars(url));
  return validateUrlSanitize(
    url,
    nonSshUser ||
      userWithoutPath ||
      parsed.password ||
      hasEmbeddedCredentials(parsed.username) ||
      hasEncodedAtHost(parsed) ||
      parsed.search ||
      parsed.hash
      ? sanitizeOriginImpl(url)
      : url,
  );
}

/** `Aw` → displaySafeUrl：展示用 URL 脱敏。 */
export function displaySafeUrl(url: string): string {
  return validateUrlSanitize(url, sanitizeUrlOrigin(url));
}

/** `kR` → replaceAllOccurrences：全量字面替换。 */
function replaceAllOccurrences(text: string, search: string, replacement: string): string {
  return search === "" || search === replacement ? text : text.split(search).join(replacement);
}

/** `Use` → redactUrlEverywhere：按 URL 及其变体全文替换后再 redactText。 */
export function redactUrlEverywhere(text: string, url: string | string[] | undefined): string {
  const urls = typeof url === "string" || url === undefined ? [url] : url;
  for (const candidate of urls) {
    const variants = getUrlVariants(candidate);
    const sanitized = candidate && variants.length > 0 ? sanitizeUrlToken(candidate) : "";
    for (const variant of variants) text = replaceAllOccurrences(text, variant, sanitized);
  }
  return redactText(text);
}

/** `zH` → getUrlVariants：URL 及其 scheme://@ 之后的变体列表。 */
function getUrlVariants(url: string | undefined): string[] {
  if (!url || !URL_DELIMITER_RE.test(url) || sanitizeUrlToken(url) === url) return [];
  const variants = [url];
  const schemeEnd = schemePrefixLength(url);
  const rest = url.slice(schemeEnd);
  const slash = rest.indexOf("/");
  for (const at of new Set([rest.indexOf("@"), lastUserinfoIndex(rest)]))
    if (schemeEnd !== 0 && at !== -1 && (slash === -1 || at < slash)) variants.push(url.slice(0, schemeEnd) + rest.slice(at + 1));
  return variants;
}

/** `Oot` → isComplexUrl：是否含查询/锚点/编码 @ 等需保守脱敏的特征。 */
function isComplexUrl(url: string): boolean {
  const trimmed = stripControlChars(url);
  const schemeEnd = schemePrefixLength(trimmed);
  const hasScheme = schemeEnd !== 0;
  const hashIndex = trimmed.indexOf("#");
  if (trimmed.includes("?") || (hashIndex !== -1 && (hasScheme || trimmed.includes("@", hashIndex)))) return true;
  const rest = trimmed.slice(schemeEnd);
  const at = lastUserinfoIndex(rest);
  if (at === -1) return false;
  const before = trimmed.slice(0, schemeEnd - 3);
  const authority = /^(?:ftps?|wss?)$/i.test(before) ? rest.slice(0, at).replace(/^[/\\]+/, "") : rest.slice(0, at);
  return (
    hasEmbeddedCredentials(authority) ||
    (hasScheme && (/https?$/i.test(before) || (!authority.includes("/") && isUserinfoSafeScheme(before))))
  );
}

/** `wse` → needsConservativeSanitize：isComplexUrl || hasUrlEncodedAt。 */
function needsConservativeSanitize(url: string): boolean {
  return isComplexUrl(url) || hasUrlEncodedAt(url);
}

/** `Not` → hasUrlEncodedAt：协议后存在 ?/# 或 authority 带凭据。 */
function hasUrlEncodedAt(url: string): boolean {
  const trimmed = url.replace(/^[\u0000-\u0020]+/, "");
  const schemeEnd = trimmed.indexOf("://");
  if (schemeEnd !== -1 && /[?#]/.test(trimmed)) return true;
  const authority = cutAtFirst(schemeEnd === -1 ? trimmed : trimmed.slice(schemeEnd + 3), "/");
  const lastAt = authority.lastIndexOf("@");
  return (
    lastAt !== -1 &&
    (hasEmbeddedCredentials(authority.slice(0, lastAt)) ||
      (schemeEnd !== -1 && isUserinfoSafeScheme(trimmed.slice(0, schemeEnd))))
  );
}

/** `Fse` → hasEncodedAtHost：hostname 含 %3a 且路径/查询/锚点含 @。 */
function hasEncodedAtHost(parsed: URL): boolean {
  return (
    !parsed.hostname.startsWith("[") &&
    /%3a/i.test(parsed.hostname) &&
    `${parsed.pathname}${parsed.search}${parsed.hash}`.includes("@")
  );
}

/** `RR` → hasEmbeddedCredentials：`:|%3a` 检测。 */
function hasEmbeddedCredentials(text: string): boolean {
  return COLON_OR_ENCODED_RE.test(text);
}

/** `$se` → isScpLikeWithUser：scp-like 形态且 @ 前含冒号（userinfo）。 */
function isScpLikeWithUser(url: string): boolean {
  const trimmed = stripControlChars(url);
  const colon = trimmed.indexOf(":");
  const scheme = colon === -1 ? "" : trimmed.slice(0, colon);
  if (
    !/^[a-z][a-z0-9+.-]*$/i.test(scheme) ||
    !/(?:ssh|git\+ssh|ssh\+git|git|file)$/i.test(scheme) ||
    WINDOWS_PATH_RE.test(trimmed)
  )
    return false;
  const rest = trimmed.slice(colon + 1);
  const afterSlashes = cutAtFirst(rest.slice(/^\/*/.exec(rest)![0].length), "/");
  const special = afterSlashes.search(/[?#]/);
  if (!(/%40/i.test(afterSlashes) || (special !== -1 && afterSlashes.includes("@", special)))) return false;
  const decoded = afterSlashes.replace(/%([0-9a-f]{2})/gi, (_match, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  const lastAt = decoded.lastIndexOf("@");
  return lastAt !== -1 && decoded.slice(0, lastAt).includes(":");
}

/** `wy` → isScpLike：host:path 形态（无 ://，冒号在斜杠前）。 */
function isScpLike(text: string): boolean {
  const colon = text.indexOf(":");
  const slash = text.indexOf("/");
  return colon > 0 && !text.includes("://") && (slash === -1 || colon < slash);
}

/** `vR` → validateUrlSanitize：脱敏结果安全性校验，可疑则回退 [redacted URL]。 */
function validateUrlSanitize(original: string, sanitized: string): string {
  const suspicious = (candidate: string, candidate2: string): boolean => {
    const trimmed = stripControlChars(candidate);
    return (
      isBrokenAuthority(candidate) ||
      (/^(?:ssh|git|git\+ssh|ssh\+git|file):\/\//i.test(trimmed) &&
        candidate2 !== candidate &&
        !candidate2.toLowerCase().startsWith(trimmed.slice(0, trimmed.indexOf("://") + 3).toLowerCase())) ||
      (isScpLike(candidate) &&
        (hasUrlHost(candidate) || /[\t\n\r]/.test(candidate) || isHostColonMismatch(candidate, candidate2)))
    );
  };
  return (sanitized !== original && isScpLike(sanitized) && !isScpLike(original)) ||
    suspicious(original, sanitized) ||
    suspicious(sanitized, sanitized)
    ? REDACTED_URL
    : sanitized;
}

/** `Iot` → isBrokenAuthority：authority 结构破损（协议前缀错位）检测。 */
function isBrokenAuthority(text: string): boolean {
  const trimmed = text.replace(/^[\u0000-\u0020]+/, "");
  const schemeMatch = /^[a-z+\t\n\r]*:[\t\n\r]*\/[\t\n\r]*\//i.exec(trimmed);
  const sshLike =
    schemeMatch !== null && /^(?:ssh|git|git\+ssh|ssh\+git|file):\/\/$/i.test(schemeMatch[0].replace(/[\t\n\r]/g, ""))
      ? schemeMatch
      : null;
  if (!sshLike && !isScpLike(text)) return false;
  const authority = sshLike
    ? /^(?:[\w.~+-]+(?::[^@/?#%\s[\]]*)?@)?(?:\w(?:[\w.-]*\w)?|\[[\da-f]*:[\da-f.]*:[\da-f:.]*\])?(?::[\w~-]*)?(?:\/|$)/i
    : /^(?:[\w.~+-]+@)?(?:\w(?:[\w.-]*\w)?|\[[\da-f]*:[\da-f.]*:[\da-f:.]*\]):/i;
  const rest = sshLike ? trimmed.slice(sshLike[0].length) : text;
  const afterSlash = sshLike ? rest.slice(Math.max(rest.indexOf("/"), 0)) : "";
  return !authority.test(rest) || /(?:@|%40)(?:\[|%5b)/i.test(afterSlash);
}

/** `Dot` → hasUrlHost：new URL 是否有 host。 */
function hasUrlHost(text: string): boolean {
  try {
    return new URL(text).host !== "";
  } catch {
    return false;
  }
}

/** `Lot` → isHostColonMismatch：scp host 与脱敏结果 host 不一致检测。 */
function isHostColonMismatch(text: string, sanitized: string): boolean {
  const trimmed = stripControlChars(text);
  const colon = trimmed.indexOf(":");
  const scheme = trimmed.slice(0, colon);
  if (colon <= 0 || /[/?#]/.test(scheme) || text.includes("://")) return false;
  const lastAt = scheme.lastIndexOf("@");
  const bracketAt = trimmed.indexOf("@[");
  const open = bracketAt !== -1 ? bracketAt + 1 : trimmed.startsWith("[") ? 0 : -1;
  let hostPart = scheme.slice(lastAt + 1);
  if (open !== -1) {
    const close = trimmed.indexOf("]", open);
    if (open !== lastAt + 1 || trimmed[close + 1] !== ":" || /[/?#@\\]/.test(trimmed.slice(open + 1, close))) return true;
    hostPart = trimmed.slice(open, close + 1);
  }
  return sanitized !== text && sanitized !== REDACTED_URL && !sanitized.startsWith(`${hostPart}:`);
}

/** `GH` → isUserinfoSafeScheme：非 ssh 系 scheme。 */
function isUserinfoSafeScheme(scheme: string): boolean {
  return !/^(?:ssh|git\+ssh|ssh\+git)$/i.test(scheme);
}

/** `ga` → stripControlChars：去首部控制符并去除 \t\n\r。 */
function stripControlChars(text: string): string {
  return text.replace(/^[\u0000-\u0020]+/, "").replace(/[\t\n\r]/g, "");
}

/** `xR` → hasDoubleSchemeCredentials：双 scheme 中第二个 scheme 带凭据检测。 */
function hasDoubleSchemeCredentials(url: string, { forDestination = false } = {}): boolean {
  const normalized = stripControlChars(url).replace(/\\/g, "/");
  const special = normalized.search(/[?#]/);
  const beforeSpecial = special === -1 ? normalized : normalized.slice(0, special);
  const schemeMatch = (forDestination ? /^[a-z][a-z0-9+.-]*:\/*/i.exec(beforeSpecial) : null) ?? /:\/+/.exec(beforeSpecial);
  if (!schemeMatch) return false;
  const after = schemeMatch.index + schemeMatch[0].length;
  const secondScheme = (forDestination ? SCHEMEY_PREFIX_RE : /[a-z][a-z0-9+.-]{1,31}:\/+/i).exec(beforeSpecial.slice(after));
  const secondEnd = after + (secondScheme?.index ?? 0) + (secondScheme?.[0].length ?? 0);
  return (
    secondScheme !== null &&
    (normalized.includes("@", secondEnd) || /%40/i.test(cutAtFirst(normalized.slice(secondEnd), "/")))
  );
}

/** `Hse` → isWindowsPathWithUser：非 Windows 路径/file: 但反斜杠后含 @。 */
function isWindowsPathWithUser(url: string): boolean {
  const trimmed = stripControlChars(url);
  if (WINDOWS_PATH_RE.test(trimmed) || /^file:/i.test(trimmed)) return false;
  return windowsPathUserCheck(url);
}

/** `Fot` → windowsPathUserCheck：?/# 前首个反斜杠之后含 @。 */
function windowsPathUserCheck(url: string): boolean {
  const trimmed = stripControlChars(url);
  const special = trimmed.search(/[?#]/);
  const before = special === -1 ? trimmed : trimmed.slice(0, special);
  const backslash = before.indexOf("\\");
  return backslash !== -1 && trimmed.includes("@", backslash);
}

/** `$ot` → hasEncodedBracketUser：git/ssh URL 路径中编码 @[ 检测。 */
function hasEncodedBracketUser(url: string): boolean {
  const trimmed = stripControlChars(url);
  const schemeMatch = /(?:ssh|git\+ssh|ssh\+git|git):\/\//i.exec(trimmed);
  if (!schemeMatch) return false;
  const rest = trimmed
    .slice(schemeMatch.index + schemeMatch[0].length)
    .replace(/%40/gi, "@")
    .replace(/%5b/gi, "[");
  const special = rest.search(/[/?#]/);
  return special !== -1 && rest.includes("@[", special);
}

/** `Bot` → isSshHostMismatch：ssh 系 scheme 的 scp host 与 URL host 不一致。 */
function isSshHostMismatch(text: string, parsed: URL): boolean {
  if (!/^(?:ssh|git|git\+ssh|ssh\+git):$/i.test(parsed.protocol)) return false;
  const host = parseUrlHostPath(stripControlChars(text))?.host;
  return host !== undefined && host.toLowerCase() !== decodeURIComponentSafe(parsed.hostname).toLowerCase();
}

/** `jse` → isDestinationSuspicious：URL 目标地址可疑总检测。 */
function isDestinationSuspicious(url: string, parsed: URL): boolean {
  return (
    hasDoubleSchemeCredentials(url, { forDestination: true }) ||
    hasDoubleSchemeCredentials(parsed.href, { forDestination: true }) ||
    hasEncodedBracketUser(url) ||
    isSshHostMismatch(url, parsed) ||
    (parsed.protocol === "file:" && windowsFileColonInUser(url))
  );
}

/** `Hot` → windowsFileColonInUser：file: 路径中 @ 前含冒号。 */
function windowsFileColonInUser(url: string): boolean {
  const trimmed = stripControlChars(url);
  const special = trimmed.search(/[?#]/);
  const before = special === -1 ? trimmed : trimmed.slice(0, special);
  const backslash = before.indexOf("\\");
  const lastAt = trimmed.lastIndexOf("@");
  return backslash !== -1 && lastAt > backslash && /:|%3a/i.test(trimmed.slice(backslash, lastAt));
}

/** `jot` → isPlainPathUser：纯路径式 userinfo 检测。 */
function isPlainPathUser(path: string): boolean {
  return (
    /^[\w .+~@\\/-]*$/.test(path) &&
    !/\\(?:[^A-Za-z0-9@]|$)| $|\.[_~+]*\.|(?:^|\/)[_~+]*\.[_~+]*$/.test(path) &&
    !/(?:^|[^\\])@|@[^\\/ ]*(?:[/ ]|$)/.test(path)
  );
}

/** `WH` → schemePrefixLength：scheme:// 前缀长度（无合法 scheme 返回 0）。 */
function schemePrefixLength(url: string): number {
  const at = url.indexOf("://");
  return at !== -1 && /^[a-z][a-z0-9+.-]*$/i.test(url.slice(0, at)) ? at + 3 : 0;
}

/** `KH` → lastUserinfoIndex：最后一个有效 @（不在路径查询段）的下标。 */
function lastUserinfoIndex(rest: string): number {
  const at = rest.indexOf("@");
  if (at === -1) return -1;
  const special = rest.search(/[?#]/);
  if (special !== -1 && special < at && rest.lastIndexOf("/", special) !== -1) return -1;
  const slash = rest.indexOf("/", at);
  return rest.lastIndexOf("@", slash === -1 ? rest.length : slash);
}

/** `zot` → isHostLikeBeforeAt：@ 前是否形如 host（可选端口）。 */
function isHostLikeBeforeAt(rest: string, atInAfter: number, hasScheme: boolean): boolean {
  const slash = rest.indexOf("/");
  if (slash <= 0 || slash > atInAfter) return false;
  const hostPart = rest.slice(0, slash).replace(/^\[[^\]]*\]/, "");
  return !hasEmbeddedCredentials(hasScheme ? hostPart.replace(/:\d+$/, "") : hostPart);
}

/** `qot` → findEncodedUserEnd：含 @ token 中 userinfo 的结束下标。 */
function findEncodedUserEnd(token: string): number {
  const lower = token.toLowerCase();
  const lastAt = Math.max(lower.lastIndexOf("@"), lower.lastIndexOf("%40"));
  for (const match of token.matchAll(SCHEME_COLON_G)) {
    const matchIndex = match.index!;
    const schemeEnd = matchIndex + match[0].length;
    if (lastAt < schemeEnd) return -1;
    const first = match[1] as string | undefined;
    const second = match[2] as string | undefined;
    const lead = matchIndex + (first ?? second ?? "").length;
    if (second === undefined) return lead;
    const colon = lower.indexOf(":", schemeEnd);
    const bound = Math.min(colon === -1 ? lastAt : colon, lastAt);
    if ((colon !== -1 && colon < lastAt) || lower.slice(schemeEnd, bound).includes("%3a")) return lead;
  }
  return -1;
}

/** `qH` → redactText：redactText 主入口（URL token 与 @ token 两级替换）。 */
export function redactText(text: string): string {
  if (!text) return text;
  return text
    .replace(URL_TOKEN_G, (token) => sanitizeUrlToken(token))
    .replace(AT_SIGN_TOKEN_G, (match, lead: string, token: string) => {
      const userEnd = findEncodedUserEnd(token);
      return userEnd === -1 ? lead + token : lead + token.slice(0, userEnd) + sanitizeUrlToken(token.slice(userEnd));
    });
}

// ===========================================================================
// 模块级常量与显示映射（源 7433-7466）
// ===========================================================================

/** 显示脱敏拒绝字符集（源 xot）。 */
const DISPLAY_META_CHARS_RE = /[$\x60|;&<>()\s]/;
/** 显示脱敏拒绝路径字符集（源 Aot）。 */
const DISPLAY_PATH_CHARS_RE = /[/.@:~*?\\]/;

/** Windows 路径正则（源 jH）。 */
const WINDOWS_PATH_RE = /^(?:(?:file:\/\/)?[a-z]:(?:\\|\/(?!\/))|\\\\)/i;
/** `:|%3a` 检测（源 Pot）。 */
const COLON_OR_ENCODED_RE = /:|%3a/i;

/** scheme 前导捕获组源（源 CR）。 */
const SCHEME_LEAD_SRC = "(^|[^a-z0-9+.-]|%[0-9a-f]{2})";
/** 网页 scheme 集（源 Mot）。 */
const WEB_SCHEMES_SRC = "https?|wss?|ftps?";
/** git/ssh scheme 集（源 Bse）。 */
const GIT_SCHEMES_SRC = "ssh\\+git|git\\+ssh|ssh|git";

/** scheme 前缀检测正则（源 Uot）。 */
const SCHEMEY_PREFIX_RE = new RegExp(
  `[a-z](?:[a-z0-9+.-]{1,31}:\\/+|:\\/\\/)|(?:https?|ftps?):(?!\\/)|${SCHEME_LEAD_SRC}(?:wss?|file):(?!\\/)|${SCHEME_LEAD_SRC}(?:${GIT_SCHEMES_SRC}):(?!\\/)(?=[^@/?#\\s]*?(?::|%3a))`,
  "i",
);

/** URL token 全局正则（源 Got）。 */
const URL_TOKEN_G = /[a-z][a-z0-9+.-]{0,31}:\/\/[^\s'"`<>]+/gi;
/** URL 边界字符类（源 Tw）。 */
export const URL_DELIMITER_RE = /[\s'"`<>]/;
/** 含 @ token 全局正则（源 Wot）。 */
const AT_SIGN_TOKEN_G = /(^|[\s'"`<>])([^\s'"`<>]*(?:@|%40)[^\s'"`<>]*)/gi;
/** scheme: 全局正则（源 Kot）。 */
const SCHEME_COLON_G = new RegExp(
  `${SCHEME_LEAD_SRC}(?:${WEB_SCHEMES_SRC}):(?!\\/\\/)|${SCHEME_LEAD_SRC}(?:${GIT_SCHEMES_SRC}):(?!\\/\\/)`,
  "gi",
);

/** `Vot` → DISPLAY_ACRONYMS：scan() 显示 label 的缩写映射。 */
const DISPLAY_ACRONYMS: Record<string, string> = {
  aws: "AWS",
  gcp: "GCP",
  api: "API",
  pat: "PAT",
  ad: "AD",
  tf: "TF",
  oauth: "OAuth",
  npm: "NPM",
  pypi: "PyPI",
  jwt: "JWT",
  ci: "CI",
  scim: "SCIM",
  github: "GitHub",
  gitlab: "GitLab",
  openai: "OpenAI",
  digitalocean: "DigitalOcean",
  huggingface: "HuggingFace",
  hashicorp: "HashiCorp",
  sendgrid: "SendGrid",
};

// 以下为本模块声明但本区间未使用的正则，按源逐字保留（源 7254/7433-7434）。
/** `Ewr`：SENSITIVE_GAP_CLASS 正则（未用，保留）。 */
const WHITESPACE_ZW_RE = new RegExp(SENSITIVE_GAP_CLASS);
/** `vwr`：value 终止符正则（未用，保留）。 */
const VALUE_TERMINATOR_RE = new RegExp(`(?:[=:]|["']|\\b(?:${injectZeroWidth("bearer|basic")}))$`, "i");
/** `wwr`：JWT 非全局正则（未用，保留）。 */
const JWT_PATTERN_RE = new RegExp(JWT_TOKEN_SRC);
/** `Cwr`：JWT 全局正则（未用，保留）。 */
const JWT_PATTERN_G = new RegExp(JWT_TOKEN_SRC, "g");

// 保持与源相同的声明集合：显式引用以避免潜在的未使用告警。
void WHITESPACE_ZW_RE;
void VALUE_TERMINATOR_RE;
void JWT_PATTERN_RE;
void JWT_PATTERN_G;
