/**
 * networkInfoExtraction —— 错误文本中的网络信息提取层（URL/ssh/git host+path 解析、
 * `@[host]` 脱敏标记、userinfo 范围、协议白名单、凭证键值对跨度提取）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [6021-6045]  正则源加工与转义      vw/Urt/mR/gR/tse/RH
 *   - [6046-6101]  Ja 模块常量与正则     ha/Ew/hR/Sy/Jvr/Qvr/kH/ewr/twr/nwr/rwr/Sw/owr/
 *                  Lrt/Nrt/Mrt/Jie/iwr/swr/Frt
 *   - [6102-6137]  来源追踪字符串编辑    nse/rse/_R
 *   - [6138-6212]  host+path 解析        Rh/xd/ww/vy/sse/ose
 *   - [6213-6271]  userinfo/百分号解码    ase/Ey/$rt/ise
 *   - [6272-6350]  协议白名单跨度         yR/OH/eot
 *   - [6351-6417]  凭证跨度收集主入口     pse
 *   - [6418-6559]  键值匹配与跨度加工     tot/bR/cse/not/rot/oot/iot/ei/PH/use
 *   - [6560-6578]  fse 模块正则常量       Brt/Hrt/jrt/zrt/Grt/Wrt/dse/Krt/qrt/Vrt/Yrt/Zrt/Qrt/lse
 *
 * 原始压缩符号 → 新命名对照：
 *   Ja/fse → 模块装配（并入本文件顶层）      yR/Pie 类 init 占位 → 省略（见省略清单）
 *   vw   → withInvisibleCharTolerance       Urt  → zeroWidthJoinerLookbehind
 *   mR   → unicodeEscape                    gR   → controlCharsToSpaces
 *   tse  → escapeInvisibleToUnicodeEscapes  RH   → escapeAllToUnicodeEscapes
 *   ese  → DEFAULT_IGNORABLE_SOURCE         ha   → INVISIBLE_CLASS_SOURCE
 *   Ew   → FORMATTING_CHARS_SOURCE          hR   → ARABIC_NUMBER_SIGNS_SOURCE
 *   Sy   → INVISIBLE_RUN_CLASS              Jvr  → INVISIBLE_CHAR_REGEX
 *   Qvr  → INVISIBLE_SEQUENCES_REGEX        kH   → JOINER_VS_SOURCE
 *   ewr  → INVISIBLE_NOT_JOINER_REGEX       twr  → INVISIBLE_NOT_JOINER_NL_REGEX
 *   nwr  → JOINER_AFTER_WS_REGEX            rwr  → INVISIBLE_CHAR_U_REGEX
 *   Sw   → JOINABLE_MARK_CLASS_SOURCE       owr  → SOFT_BREAK_MARKER_REGEX
 *   Lrt  → ARABIC_LETTER_JOINED_SOURCE      Nrt  → ARABIC_LETTER_ANY_SOURCE
 *   Mrt  → INDIC_ZWJ_LOOKBEHINDS            Jie  → SINHALA_CONSONANT_SOURCE
 *   iwr  → INDIC_ZWJ_ZWNJ_REGEX             swr  → KEYCAP_OR_SMILEY_REGEX
 *   Frt  → ESCAPE_TARGET_CHARS_REGEX
 *   nse  → createOriginTracked              rse  → applyMatchInsertions
 *   _R   → applyOriginTrackedEdits          Rh   → hasBracketedHost
 *   xd   → parseUrlOrNull                   ww   → percentDecodeLatin1
 *   vy   → parseHostPath                    sse  → findMarkerAndCut
 *   ose  → parseMarkerBody                  ase  → userInfoRanges
 *   Ey   → decodePercentSequences           $rt  → trackedPercentDecode
 *   ise  → stripPortSuffix                  OH   → userInfoSpansInWhitelistedProtocols
 *   eot  → computeUrlSpans                  pse  → collectRedactionSpans
 *   tot  → compileKeySpec                   lse  → compiledKeySpecCache
 *   bR   → createKeySpecMatcher             cse  → extendSpanThroughKeyValue
 *   not  → isPlainUserInfoSpan              rot  → createOverflowEnd
 *   oot  → trimUnbalancedTrailingQuote      iot  → mergeOverlappingSpans
 *   ei   → createFindIndex                  PH   → createRegexCursor
 *   use  → createLastAtLookup
 *   Xrt  → SPAN_BUDGET_PER_LINE（64）        Jrt  → PROTOCOL_SPAN_MAX（2048）
 *   Brt  → WHITESPACE_GLOBAL                Hrt  → LINE_ENDING_GLOBAL
 *   jrt  → AT_BRACKET_ENCODED_GLOBAL        zrt  → BRACKET_START_ANCHORED
 *   Grt  → BRACKET_END_ENCODED_GLOBAL       Wrt  → WEB_SCHEME_TAIL
 *   dse  → SSH_GIT_SCHEME_TAIL              Krt  → KV_SEPARATOR_GLOBAL
 *   qrt  → SCHEME_LIKE_TAIL                 Vrt  → BRACKETISH_TEST
 *   Yrt  → QUOTE_CHAR_TEST                  Zrt  → STATEMENT_SEPARATOR_GLOBAL
 *   Qrt  → WHITESPACE_OR_QUOTE_GLOBAL
 *   COMBINING_RUN_REGEX/COMBINING_CHAR_REGEX（Dvr/Lvr）等公共正则见 stringSanitize.ts
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - `@[host]` 脱敏标记：`@[` 开括号 + `]` 闭合 + 分隔符（":" 或 "/"）切片
 *   - parseHostPath：http/https 走 URL 解析；file → null；其余协议剥协议前缀后按 "/" 切；
 *     无协议时按 ":" 切（cut 缺失或 "/" 先于 ":" → null）
 *   - 协议白名单（SSH_GIT_SCHEME_TAIL）：ssh|git|git+ssh|ssh+git（前面须为非 [A-Za-z0-9+.-]）
 *   - Web 协议（WEB_SCHEME_TAIL）：https?|wss?|ftps?
 *   - 凭证键值匹配：word/separator/value 以 "gi"/"iy" 编译，WeakMap 缓存
 *   - 行预算：每行 64（Xrt）字符配额；协议段上限 2048（Jrt）
 *   - 已脱敏标记识别：\[REDACTED 或 ***:*** 前缀（正则，g 标志）
 */

// ============================================================================
// 正则源加工与转义（vw/Urt/mR/gR/tse/RH@6021-6045）
// ============================================================================

/**
 * `vw`（@6021-6023）：把"此处可插入不可见字符"容差注入正则源 ——
 * 小写字母或 ) 后接字母/(/[ 处插入 INVISIBLE_RUN_CLASS；
 * 并把字符类 `[_-]?` 改写为 `(?:[_-]<不可见运行>)?`。
 */
export function withInvisibleCharTolerance(patternSource: string): string {
  return patternSource
    .replace(/([a-z)])(?=[a-z(\[])/gi, `$1${INVISIBLE_RUN_CLASS}`)
    .replace(/\[_-\]\?/g, `(?:[_-]${INVISIBLE_RUN_CLASS})?`);
}

/** `mR`（@6029-6031）：码点 → `\u{hex}` 转义。 */
export function unicodeEscape(codePoint: number): string {
  return `\\u{${codePoint.toString(16)}}`;
}

/**
 * `Urt`（@6024-6028）：为婆罗米系区块起点构造 ZWJ/ZWNJ 前视断言
 * （3328 区块无可选尾项）。可观察模式逐字一致。
 */
export function zeroWidthJoinerLookbehind(blockStart: number): string {
  const range = `[${unicodeEscape(blockStart + 21)}-${unicodeEscape(blockStart + 57)}]`;
  const optionalTail = blockStart === 3328 ? "" : `${unicodeEscape(blockStart + 60)}?`;
  return `[\\u200C\\u200D](?<=${range}${optionalTail}${unicodeEscape(blockStart + 77)}.)(?=${range})`;
}

/** `gR`（@6032-6034）：控制/格式/行分隔符序列折叠为单个空格。 */
export function controlCharsToSpaces(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ");
}

// ============================================================================
// Ja 模块常量与正则（@6046-6101）
// ============================================================================

/** `ese`（@6046）：默认可忽略码点 + 盲文空图案源。 */
export const DEFAULT_IGNORABLE_SOURCE = "\\p{Default_Ignorable_Code_Point}\\u2800";

/** `ha`（@6069）：完整不可见字符类源（Cc/Cf/Cs/Co/Cn/行分隔 + 默认可忽略）。 */
export const INVISIBLE_CLASS_SOURCE = `\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Cn}\\u2028\\u2029${DEFAULT_IGNORABLE_SOURCE}`;

/** `Ew`（@6070，原 String.raw）：格式/不可见字符码点表源（逐字）。 */
export const FORMATTING_CHARS_SOURCE =
  "\\u00ad\\u034f\\u061c\\u115f\\u1160\\u17b4\\u17b5\\u180b-\\u180f\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\u2800\\u3164\\ufe00-\\ufe0f\\uffa0\\ufff0-\\ufffb\\uDC00-\\uDFFF\\uDB40-\\uDB43";

/** `hR`（@6071，原 String.raw）：阿拉伯数字符号码点表源（逐字）。 */
export const ARABIC_NUMBER_SIGNS_SOURCE = "\\u0600-\\u0605\\u06dd\\u070f\\u0890\\u0891\\u08e2";

/** `Sy`（@6073）：不可见字符可运行类源（FORMATTING_CHARS_SOURCE + 阿拉伯数字符号 + BOM）。 */
export const INVISIBLE_RUN_CLASS = `[${FORMATTING_CHARS_SOURCE}${ARABIC_NUMBER_SIGNS_SOURCE}\\ufeff]*`;

/** `Jvr`（@6072）：单个不可见字符（无 flags，与原一致）。 */
export const INVISIBLE_CHAR_REGEX = new RegExp(`[${FORMATTING_CHARS_SOURCE}${ARABIC_NUMBER_SIGNS_SOURCE}\\ufeff]`);

/** `Qvr`（@6078）：不可见字符连续序列。 */
export const INVISIBLE_SEQUENCES_REGEX = new RegExp(`[${INVISIBLE_CLASS_SOURCE}]+`, "gu");

/** `kH`（@6051）：ZWJ + 变体选择符 15/16 源。 */
export const JOINER_VS_SOURCE = "\\u200D\\uFE0E\\uFE0F";

/** `ewr`（@6079）：不可见序列（不含 ZWJ/VS）。 */
export const INVISIBLE_NOT_JOINER_REGEX = new RegExp(
  `(?:(?![${JOINER_VS_SOURCE}])[${INVISIBLE_CLASS_SOURCE}])+`,
  "gu",
);

/** `twr`（@6080）：不可见序列（不含 ZWJ/VS/换行）。 */
export const INVISIBLE_NOT_JOINER_NL_REGEX = new RegExp(
  `(?:(?![${JOINER_VS_SOURCE}\\n])[${INVISIBLE_CLASS_SOURCE}])+`,
  "gu",
);

/** `nwr`（@6081）：空白后的 ZWJ/VS 串。 */
export const JOINER_AFTER_WS_REGEX = new RegExp(`(?<!\\S)[${JOINER_VS_SOURCE}]+`, "gu");

/** `rwr`（@6082）：单个不可见字符（u flag）。 */
export const INVISIBLE_CHAR_U_REGEX = new RegExp(`[${INVISIBLE_CLASS_SOURCE}]`, "u");

/** `Sw`（@6054）：可连接标记类源（Mn + Hangar 中部/尾部元音字母区）。 */
export const JOINABLE_MARK_CLASS_SOURCE = "[\\p{M}\\u1160-\\u11FF\\uD7B0-\\uD7FF]";

/** `owr`（@6083-6090）：软换行/软断字标记检测（可观察模式逐字）。 */
export const SOFT_BREAK_MARKER_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}\\p{M}])${JOINABLE_MARK_CLASS_SOURCE}|${JOINABLE_MARK_CLASS_SOURCE}{9}|\\p{Soft_Dotted}\\p{M}*\\u0307|[\\u0131\\u0237]\\p{M}|(?<=[\\p{sc=Latin}\\p{sc=Common}]${JOINABLE_MARK_CLASS_SOURCE}*)(?!\\p{sc=Inherited})${JOINABLE_MARK_CLASS_SOURCE}`,
  "u",
);

/** `Lrt`（@6085，原 String.raw）：可连接阿拉伯字母表源（逐字）。 */
export const ARABIC_LETTER_JOINED_SOURCE =
  "\\u0620\\u0626\\u0628\\u062A-\\u062E\\u0633-\\u063F\\u0641-\\u0647\\u0649\\u064A\\u066E\\u066F\\u0678-\\u0687\\u069A-\\u06BF\\u06C1\\u06C2\\u06CC\\u06CE\\u06D0\\u06D1\\u06FA-\\u06FC\\u06FF\\u0750-\\u0758\\u075C-\\u076A\\u076D-\\u0770\\u0772\\u0775-\\u0777\\u077A-\\u077F\\u0886\\u0889-\\u088D\\u088F\\u08A0-\\u08A9\\u08AF\\u08B0\\u08B3-\\u08B8\\u08BA-\\u08C8";

/** `Nrt`（@6086，原 String.raw）：全部阿拉伯字母表源（逐字）。 */
export const ARABIC_LETTER_ANY_SOURCE =
  "\\u0620\\u0622-\\u063F\\u0641-\\u064A\\u066E\\u066F\\u0671-\\u0673\\u0675-\\u06D3\\u06D5\\u06EE\\u06EF\\u06FA-\\u06FC\\u06FF\\u0750-\\u077F\\u0870-\\u0882\\u0886\\u0889-\\u088F\\u08A0-\\u08AC\\u08AE-\\u08C8";

/** `Mrt`（@6087）：七个婆罗米系区块的 ZWJ 前视断言。 */
export const INDIC_ZWJ_LOOKBEHINDS: string[] = [2304, 2432, 2688, 2816, 3072, 3200, 3328].map(
  zeroWidthJoinerLookbehind,
);

/** `Jie`（@6088，原 String.raw）：僧伽罗辅音区。 */
export const SINHALA_CONSONANT_SOURCE = "[\\u0D9A-\\u0DC6]";

/** `iwr`（@6091-6098）：ZWJ/ZWNJ 合法连接位置检测（Indic/Sinhala/Arabic 合并模式）。 */
export const INDIC_ZWJ_ZWNJ_REGEX = new RegExp(
  [
    ...INDIC_ZWJ_LOOKBEHINDS,
    `\\u200D(?<=${SINHALA_CONSONANT_SOURCE}\\u0DCA.)(?=${SINHALA_CONSONANT_SOURCE})`,
    `\\u200C(?<=[${ARABIC_LETTER_JOINED_SOURCE}](?:(?=[\\p{sc=Arabic}\\p{sc=Inherited}])(?!\\p{Default_Ignorable_Code_Point})\\p{Mn}){0,8}.)(?=[${ARABIC_LETTER_ANY_SOURCE}])`,
  ].join("|"),
  "gu",
);

/** `swr`（@6099）：键帽组合符或 ☺+可连接标记。 */
export const KEYCAP_OR_SMILEY_REGEX = new RegExp(`\\u20E3|\\u263A${JOINABLE_MARK_CLASS_SOURCE}`, "u");

/** `Frt`（@6100）：需转义为 \uXXXX 的字符（Cf/Co/Cn/行分隔/C1/默认可忽略）。 */
export const ESCAPE_TARGET_CHARS_REGEX = new RegExp(
  `[\\p{Cf}\\p{Co}\\p{Cn}\\u2028\\u2029\\u007F-\\u009F${DEFAULT_IGNORABLE_SOURCE}]`,
  "gu",
);

/**
 * `tse`（@6035-6039）：把需转义字符逐码元展开为 `\uXXXX`（小写十六进制，4 位补零）。
 */
export function escapeInvisibleToUnicodeEscapes(text: string): string {
  return text.replace(ESCAPE_TARGET_CHARS_REGEX, (matched) =>
    Array.from(
      { length: matched.length },
      (_unused, index) => `\\u${matched.charCodeAt(index).toString(16).padStart(4, "0")}`,
    ).join(""),
  );
}

/** `RH`（@6040-6044）：全部字符逐码元转义为 `\uXXXX`。 */
export function escapeAllToUnicodeEscapes(text: string): string {
  return text
    .split("")
    .map((char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"))
    .join("");
}

// ============================================================================
// 来源追踪字符串编辑（nse/rse/_R@6102-6137）
// ============================================================================

/** 带来源索引的字符串：origin[i] 为结果第 i 个码元在原文中的位置（-1 = 插入内容）。 */
export interface OriginTrackedString {
  text: string;
  origin: Int32Array;
}

/** rse 的逐匹配编辑规格。 */
export interface MatchEditSpec {
  /** 匹配内保留的开头码元数。 */
  keep: number;
  /** 在保留段之后插入的文本。 */
  insert: string;
  /** 匹配内保留的结尾码元数（默认 0）。 */
  keepEnd?: number;
}

/** `nse`（@6102-6106）：恒等来源追踪字符串。 */
export function createOriginTracked(text: string): OriginTrackedString {
  const origin = new Int32Array(text.length);
  for (let index = 0; index < text.length; index++) origin[index] = index;
  return { text, origin };
}

/** `rse`（@6107-6118）：按 matchAll 逐匹配应用编辑（keep/keepEnd 夹取到匹配长度内）。 */
export function applyMatchInsertions(
  tracked: OriginTrackedString,
  pattern: RegExp,
  editOf: (match: RegExpMatchArray) => MatchEditSpec,
): OriginTrackedString {
  const edits: Array<[number, number, string]> = [];
  for (const match of tracked.text.matchAll(pattern)) {
    const { keep, insert, keepEnd = 0 } = editOf(match);
    const start = match.index ?? 0;
    const length = match[0].length;
    const kept = Math.min(Math.max(keep | 0, 0), length);
    const keptEnd = Math.min(Math.max(keepEnd | 0, 0), length - kept);
    edits.push([start + kept, start + length - keptEnd, insert]);
  }
  return applyOriginTrackedEdits(tracked, edits);
}

/**
 * `_R`（@6119-6137）：应用一组 [start, end, insert] 编辑并重算来源索引
 * （插入段来源记为 -1；编辑须按起始位置升序且不重叠）。
 */
export function applyOriginTrackedEdits(
  tracked: OriginTrackedString,
  edits: Array<[number, number, string]>,
): OriginTrackedString {
  if (edits.length === 0) return tracked;
  const { text, origin } = tracked;
  let totalLength = text.length;
  for (const [from, to, insert] of edits) totalLength += insert.length - (to - from);
  const nextOrigin = new Int32Array(totalLength);
  const parts: string[] = [];
  let readPos = 0;
  let writePos = 0;
  for (const [from, to, insert] of edits) {
    parts.push(text.slice(readPos, from));
    nextOrigin.set(origin.subarray(readPos, from), writePos);
    writePos += from - readPos;
    parts.push(insert);
    nextOrigin.fill(-1, writePos, writePos + insert.length);
    writePos += insert.length;
    readPos = to;
  }
  parts.push(text.slice(readPos));
  nextOrigin.set(origin.subarray(readPos), writePos);
  return { text: parts.join(""), origin: nextOrigin };
}

// ============================================================================
// host+path 解析（Rh/xd/ww/vy/sse/ose@6138-6212）
// ============================================================================

/** 解析出的 host 与路径。 */
export interface HostPath {
  host: string;
  path: string;
}

/** `xd`（@6158-6164）：安全 URL 解析（失败 → null）。 */
export function parseUrlOrNull(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** `ww`（@6165-6170）：百分号序列按字节逐个解码为码元（%00 原样保留）。 */
export function percentDecodeLatin1(text: string): string {
  return text.replace(/%([0-9A-Fa-f]{2})/g, (matched, hex: string) => {
    const byte = parseInt(hex, 16);
    return byte === 0 ? matched : String.fromCharCode(byte);
  });
}

/** `sse`（@6185-6192）：定位 `@[`…`]` 标记与分隔符切片位置。 */
export interface MarkerSpan {
  open: number;
  close: number;
  cut: number;
}

export function findMarkerAndCut(text: string, separator: string): MarkerSpan {
  const atMarker = text.indexOf("@[");
  const candidate = atMarker === -1 ? 0 : atMarker + 1;
  const open = text[candidate] === "[" ? candidate : -1;
  const close = open === -1 ? -1 : text.indexOf("]", open + 1);
  const cut = text.indexOf(separator, close === -1 ? 0 : close + 1);
  return { open, close, cut };
}

/** `ise`（@6265-6271）：剥离首个 ":" 后的纯数字端口（0-65535）。 */
export function stripPortSuffix(text: string): string {
  const colon = text.indexOf(":");
  const after = text.slice(colon + 1);
  if (colon === -1 || !/^[ \t\n\v\f\r]*[+-]?\d+$/.test(after)) return text;
  const port = Number.parseInt(after.trim(), 10);
  return port >= 0 && port < 65536 ? text.slice(0, colon) : text;
}

/**
 * `ose`（@6193-6212）：解析标记体 —— 有 `]` 闭合时取标记内 host
 * （可带端口/userinfo，经 stripPortSuffix 与 ssh:// URL 双重校验）；
 * 无闭合时取分隔符前的最后一段 @ 后缀（IPv6 方括号形式拒绝）。
 */
export function parseMarkerBody(text: string, separator: string): HostPath | null {
  const { open, close, cut } = findMarkerAndCut(text, separator);
  const markerStart = open === -1 ? 0 : open;
  const slash = text.indexOf("/");
  if (separator === ":" && (cut === -1 || (slash !== -1 && slash < text.indexOf(":")))) return null;
  const hostPath = cut === -1 ? "" : text.slice(separator === ":" ? cut + 1 : cut);
  if (close !== -1) {
    const tail = text.slice(close + 1, cut === -1 ? text.length : cut);
    const withoutOpenBracket = text.slice(0, markerStart) + text.slice(markerStart + 1, close);
    const hostBase = stripPortSuffix(tail) !== tail ? withoutOpenBracket : stripPortSuffix(withoutOpenBracket);
    const userHost = hostBase.slice(hostBase.lastIndexOf("@") + 1);
    const hostname = parseUrlOrNull(`ssh://[${userHost}]/`)?.hostname;
    return userHost ? { host: hostname || userHost, path: hostPath } : null;
  }
  const prefix = cut === -1 ? text : text.slice(0, cut);
  const candidate = prefix.slice(prefix.lastIndexOf("@") + 1);
  if (candidate.startsWith("[")) return null;
  const host = separator === "/" ? candidate.replace(/:\d*$/, "") : candidate;
  return host ? { host, path: hostPath } : null;
}

/** `Ey`（@6226-6234）：百分号序列解码（decodeURIComponent 失败回退逐字节解码）。 */
export function decodePercentSequences(text: string): string {
  return text.replace(/(?:%(?!00)[0-9A-Fa-f]{2})+/g, (matched) => {
    try {
      return decodeURIComponent(matched);
    } catch {
      return percentDecodeLatin1(matched);
    }
  });
}

/**
 * `vy`（@6171-6184）：host+path 解析入口 ——
 * 带协议：file → null；http/https 走 URL；其余剥前缀后按 "/" 切；
 * 无协议：asRewritten 时先整体百分号解码，再按 ":" 切。
 */
export function parseHostPath(text: string, { asRewritten = false }: { asRewritten?: boolean } = {}): HostPath | null {
  const trimmed = text.trimStart();
  const protocolMatch = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(trimmed);
  if (protocolMatch) {
    const scheme = protocolMatch[1]?.toLowerCase();
    if (scheme === "file") return null;
    if (scheme === "http" || scheme === "https") {
      const url = parseUrlOrNull(trimmed);
      return url?.hostname ? { host: url.hostname, path: url.pathname } : null;
    }
    return parseMarkerBody(decodePercentSequences(trimmed.slice(protocolMatch[0].length)), "/");
  }
  return parseMarkerBody(asRewritten ? decodePercentSequences(trimmed) : trimmed, ":");
}

/**
 * `Rh`（@6138-6157）：文本是否含方括号 host 形态 ——
 * 识别 URL/无协议 scp 形态中的 IPv6 方括号（经 ssh:// URL 校验），
 * 其余形态检查 "@[" 标记或以 "[" 开头。
 */
export function hasBracketedHost(text: string): boolean {
  let start = 0;
  while (start < text.length && text.charCodeAt(start) <= 32) start++;
  const trimmed = text.slice(start);
  const protocolMatch = /^([A-Za-z0-9][A-Za-z0-9+.-]*):\/\//.exec(trimmed);
  const scheme = protocolMatch?.[1]?.toLowerCase();
  const rest = protocolMatch ? trimmed.slice(protocolMatch[0].length) : trimmed;
  const colon = rest.indexOf(":");
  const slash = rest.indexOf("/");
  const looksLikeUrl =
    scheme !== void 0 ? scheme !== "file" : colon !== -1 && (slash === -1 || colon < slash) && !/^[A-Za-z]:/.test(rest);
  if (!looksLikeUrl) {
    const decodedRest = protocolMatch ? percentDecodeLatin1(rest) : rest;
    return decodedRest.includes("@[") || decodedRest.startsWith("[");
  }
  const decoded = percentDecodeLatin1(rest);
  const bracketMatch = protocolMatch
    ? /^(?:[^@/?#\\[\]]+@)?(\[[0-9A-Fa-f:.]+\])(?::\d*)?(?=\/|$)/.exec(decoded)
    : /^[^@:/[\]]+@(\[[0-9A-Fa-f:.]+\])(?=:)/.exec(decoded);
  // ipv6Validated 为真当且仅当 bracketMatch !== null（原控制流）。
  const ipv6Validated = bracketMatch !== null && !!parseUrlOrNull(`ssh://${bracketMatch[1]}/`)?.hostname;
  return /[[\]]/.test(decoded.slice(ipv6Validated ? bracketMatch![0].length : 0));
}

// ============================================================================
// userinfo/百分号解码（ase/$rt@6213-6271）
// ============================================================================

/**
 * `$rt`（@6235-6263）：带来源追踪的百分号解码 ——
 * 返回解码文本与 from(新索引 → 原索引) 映射（多字节字符的每个码元
 * 映射到对应 %XX 三元组起点；代理对码元共享同一原索引）。
 */
export function trackedPercentDecode(text: string): { text: string; from: (index: number) => number } {
  if (!text.includes("%")) return { text, from: (index) => index };
  const origins: number[] = [];
  let decoded = "";
  let cursor = 0;
  for (const match of text.matchAll(/(?:%(?!00)[0-9A-Fa-f]{2})+/g)) {
    for (let index = cursor; index < match.index; index++) origins.push(index);
    decoded += text.slice(cursor, match.index);
    let decodedChunk: string;
    let utf8Lengths: number[];
    try {
      decodedChunk = decodeURIComponent(match[0]);
      utf8Lengths = Array.from(decodedChunk, (char) => {
        const codePoint = char.codePointAt(0)!;
        return codePoint < 128 ? 1 : codePoint < 2048 ? 2 : codePoint < 65536 ? 3 : 4;
      });
    } catch {
      decodedChunk = percentDecodeLatin1(match[0]);
      utf8Lengths = Array.from(decodedChunk, () => 1);
    }
    let rawIndex = match.index;
    let unitIndex = 0;
    for (const utf8Length of utf8Lengths) {
      const units = decodedChunk.codePointAt(unitIndex)! > 65535 ? 2 : 1;
      for (let unit = 0; unit < units; unit++) origins.push(rawIndex);
      unitIndex += units;
      rawIndex += 3 * utf8Length;
    }
    decoded += decodedChunk;
    cursor = match.index + match[0].length;
  }
  for (let index = cursor; index <= text.length; index++) origins.push(index);
  return { text: decoded + text.slice(cursor), from: (index) => origins[index] };
}

/**
 * `ase`（@6213-6225）：host 文本中 userinfo（"@" 之前）的范围
 * （解码后坐标映射回原文；"]" 闭合标记把范围拆成标记前/后两段）。
 */
export function userInfoRanges(hostText: string): Array<[number, number]> {
  const { text, from } = trackedPercentDecode(hostText);
  const { close, cut } = findMarkerAndCut(text, "/");
  const limit = cut === -1 ? text.length : cut;
  const ranges: Array<[number, number]> = [];
  const addRange = (lower: number, upper: number) => {
    const at = text.lastIndexOf("@", upper - 1);
    if (at >= lower) ranges.push([from(lower), from(at)]);
  };
  if (close === -1) addRange(0, limit);
  else {
    addRange(0, close);
    addRange(close + 1, limit);
  }
  return ranges;
}

// ============================================================================
// 协议白名单跨度（OH/eot@6272-6350）
// ============================================================================

// ---- fse 模块正则常量（@6560-6575）----

/** `Brt`：空白（全局；经游标复用 lastIndex）。 */
export const WHITESPACE_GLOBAL = /\s/g;
/** `Hrt`：行结束符。 */
export const LINE_ENDING_GLOBAL = /[\n\r\u2028\u2029]/g;
/** `jrt`：`@[`/`%40%5B`（编码形态，大小写不敏感）。 */
export const AT_BRACKET_ENCODED_GLOBAL = /(?:@|%40)(?:\[|%5B)/gi;
/** `zrt`：开头即 `[`/`%5B`。 */
export const BRACKET_START_ANCHORED = /^(?:\[|%5B)/i;
/** `Grt`：`]`/`%5D`（编码形态）。 */
export const BRACKET_END_ENCODED_GLOBAL = /\]|%5D/gi;
/** `Wrt`：Web 系协议尾部（http/https/ws/wss/ftp/ftps，前置非 scheme 字符或开头）。 */
export const WEB_SCHEME_TAIL = /(?:^|[^A-Za-z0-9+.-])(?:https?|wss?|ftps?)$/i;
/** `dse`：ssh/git 白名单协议尾部（含 git+ssh/ssh+git 组合）。 */
export const SSH_GIT_SCHEME_TAIL = /(?:^|[^A-Za-z0-9+.-])(?:ssh|git|git\+ssh|ssh\+git)$/i;
/** `Krt`：键值分隔符（,;|&）。 */
export const KV_SEPARATOR_GLOBAL = /[,;|&]/g;
/** `qrt`：类 scheme 尾部（≤32 字符的字母点划段）。 */
export const SCHEME_LIKE_TAIL = /(?:^|[^A-Za-z0-9+.-])[A-Za-z][A-Za-z0-9+.-]{0,31}$/;
/** `Vrt`：排除性字符（引号/管道/括号/转义等，含 %40/%5B）。 */
export const BRACKETISH_TEST = /["'`|,;&<>()[\]\\@/?#]|%40|%5B/i;
/** `Yrt`：引号字符。 */
export const QUOTE_CHAR_TEST = /["'`]/;
/** `Zrt`：语句分隔（;|&\n）。 */
export const STATEMENT_SEPARATOR_GLOBAL = /[;|&\n]/g;
/** `Qrt`：空白或引号。 */
export const WHITESPACE_OR_QUOTE_GLOBAL = /[\s"'`]/g;

/** `Xrt`（@6574）：每行跨度预算（64 字符）。 */
const SPAN_BUDGET_PER_LINE = 64;
/** `Jrt`（@6575）：协议段跨度上限（2048）。 */
const PROTOCOL_SPAN_MAX = 2048;

// ---- 正则游标工具（ei/PH/use@6531-6559）----

/**
 * `PH`（@6535-6542）：有状态正则游标 —— 复用 lastIndex，缓存上次匹配，
 * 仅当查询位置回退或越过上次匹配末尾时才重新 exec。
 */
export function createRegexCursor(text: string, pattern: RegExp): (from: number) => RegExpExecArray | null {
  let lastFrom = -1;
  let lastMatch: RegExpExecArray | null = null;
  return (from: number) => {
    if (lastFrom === -1 || from < lastFrom || (lastMatch !== null && from > lastMatch.index)) {
      pattern.lastIndex = from;
      lastMatch = pattern.exec(text);
      lastFrom = from;
    }
    return lastMatch;
  };
}

/** `ei`（@6531-6534）：下一次匹配的起始索引（无匹配 → text.length）。 */
export function createFindIndex(text: string, pattern: RegExp): (from: number) => number {
  const cursor = createRegexCursor(text, pattern);
  return (from: number) => cursor(from)?.index ?? text.length;
}

/**
 * `use`（@6543-6559）：懒构建的"最近 @"（encoded 时为 "%40"）索引表 ——
 * 查询 [from, to) 内最后一个 @ 的位置（无 → -1）。
 */
export function createLastAtLookup(text: string, encoded: boolean): (from: number, to: number) => number {
  let table: Int32Array | null = null;
  return (from: number, to: number) => {
    if (table === null) {
      table = new Int32Array(text.length + 1);
      let lastAt = -1;
      for (let index = 0; index <= text.length; index++) {
        if (encoded) {
          if (index >= 3 && text.startsWith("%40", index - 3)) lastAt = index - 3;
        } else if (index >= 1 && text[index - 1] === "@") lastAt = index - 1;
        table[index] = lastAt;
      }
    }
    const found = table[Math.min(to, text.length)];
    return found >= from ? found : -1;
  };
}

/** eot 输出的 URL 跨度。 */
export interface UrlSpan {
  start: number;
  end: number;
  separatorEnd: number;
  loginEnd: number;
  /** 仅 ssh/git 类协议赋值（`]` 闭合位置）。 */
  bracketClose?: number;
}

/** eot 输出的 host 字段头部（用于后续键值校验）。 */
export interface HostHeaderPart {
  start: number;
  fieldEnd: number;
  lastEncodedAt: number;
}

/**
 * `eot`（@6287-6349）：全文 URL 跨度与 host 头部计算 ——
 * Web 协议（Wrt 命中）按 @/%40 定 userinfo 终点，无 userinfo 时登记 hostParts；
 * ssh/git 白名单协议经 `@[`/`%40%5B` 与 `]`/`%5D` 定括号闭合；
 * 无跨度但存在已脱敏标记（[REDACTED|***:***) 时也登记为跨度。
 */
export function computeUrlSpans(text: string): { spans: UrlSpan[]; hostParts: HostHeaderPart[] } {
  const spans: UrlSpan[] = [];
  const hostParts: HostHeaderPart[] = [];
  const whitespaceStop = createFindIndex(text, WHITESPACE_GLOBAL);
  const slashStop = createFindIndex(text, /\//g);
  const atBracketCursor = createRegexCursor(text, AT_BRACKET_ENCODED_GLOBAL);
  const bracketEndStop = createFindIndex(text, BRACKET_END_ENCODED_GLOBAL);
  const slashStop2 = createFindIndex(text, /\//g);
  const statementSepStop = createFindIndex(text, STATEMENT_SEPARATOR_GLOBAL);
  const pathDelimStop = createFindIndex(text, /[/?#]/g);
  const kvSepStop = createFindIndex(text, KV_SEPARATOR_GLOBAL);
  const atStop = createFindIndex(text, /@/g);
  const encodedAtStop = createFindIndex(text, /%40/gi);
  const redactedStop = createFindIndex(text, /\[REDACTED|\*\*\*:\*\*\*/g);
  const colonPercentStop = createFindIndex(text, /[:%]/g);
  const punctuationStop = createFindIndex(text, /["'`,;|&<>{}()]/g);
  const plainAtLookup = createLastAtLookup(text, false);
  const encodedAtLookup = createLastAtLookup(text, true);

  for (let protocolEnd = text.indexOf("://"); protocolEnd !== -1; ) {
    const afterProtocol = protocolEnd + 3;
    let bracketClose: number | undefined;
    const nextProtocolEnd = text.indexOf("://", afterProtocol);
    const whitespaceLimit = whitespaceStop(afterProtocol);
    const lastPlainAt = atStop(afterProtocol);
    let end: number;
    if (WEB_SCHEME_TAIL.test(text.slice(Math.max(0, protocolEnd - 8), protocolEnd))) {
      const pathLimit = Math.min(pathDelimStop(afterProtocol), whitespaceLimit);
      const kvLimit = Math.min(kvSepStop(afterProtocol), pathLimit);
      end =
        lastPlainAt < pathLimit
          ? Math.max(plainAtLookup(afterProtocol, pathLimit), encodedAtLookup(lastPlainAt, pathLimit))
          : Math.max(
              plainAtLookup(afterProtocol, Math.min(slashStop(afterProtocol), whitespaceLimit)),
              encodedAtLookup(afterProtocol, kvLimit),
            );
      if (end <= afterProtocol) {
        const sepLimit = Math.min(pathLimit, statementSepStop(afterProtocol));
        hostParts.push({
          start: afterProtocol,
          fieldEnd: Math.min(kvLimit, sepLimit),
          lastEncodedAt: encodedAtLookup(afterProtocol, sepLimit),
        });
      }
    } else {
      let pathLimit = Math.min(slashStop(afterProtocol), whitespaceLimit);
      const spanLimit = Math.min(whitespaceLimit, nextProtocolEnd === -1 ? text.length : nextProtocolEnd);
      const isSshLike = SSH_GIT_SCHEME_TAIL.test(text.slice(Math.max(0, protocolEnd - 8), protocolEnd));
      const atBracketMatch = isSshLike ? atBracketCursor(afterProtocol) : null;
      const bracketStartMatch = isSshLike ? BRACKET_START_ANCHORED.exec(text.slice(afterProtocol, afterProtocol + 3)) : null;
      const candidates: Array<[number, number]> = [
        [bracketStartMatch !== null ? afterProtocol + bracketStartMatch[0].length : -1, spanLimit],
        [atBracketMatch !== null && atBracketMatch.index < spanLimit ? atBracketMatch.index + atBracketMatch[0].length : -1, whitespaceLimit],
      ];
      for (const [from, to] of candidates) {
        const bracketEnd = from === -1 ? whitespaceLimit : bracketEndStop(from);
        if (bracketEnd < to) {
          bracketClose = Math.max(bracketClose ?? bracketEnd, bracketEnd);
          pathLimit = Math.max(pathLimit, Math.min(slashStop2(bracketEnd), whitespaceLimit));
        }
      }
      end = Math.max(plainAtLookup(afterProtocol, pathLimit), encodedAtLookup(afterProtocol, pathLimit));
    }
    if (end > afterProtocol) {
      spans.push({
        start: afterProtocol,
        end,
        separatorEnd: end + (text[end] === "@" ? 1 : 3),
        loginEnd: lastPlainAt <= end ? lastPlainAt : Math.min(encodedAtStop(afterProtocol), end),
        bracketClose,
      });
    } else {
      const redactedAt = redactedStop(afterProtocol);
      if (
        redactedAt > afterProtocol &&
        redactedAt < Math.min(whitespaceLimit, slashStop(afterProtocol), punctuationStop(afterProtocol)) &&
        colonPercentStop(afterProtocol) < redactedAt
      ) {
        spans.push({ start: afterProtocol, end: redactedAt, separatorEnd: redactedAt, loginEnd: redactedAt });
      }
    }
    protocolEnd = nextProtocolEnd;
  }
  return { spans, hostParts };
}

/**
 * `OH`（@6273-6286）：ssh/git 白名单协议下 "://" 之后的 userinfo 范围
 * （原文坐标；同一 "://" 只处理一次，跳过嵌套上限 2048）。
 */
export function userInfoSpansInWhitelistedProtocols(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const whitespaceOrQuoteStop = createFindIndex(text, WHITESPACE_OR_QUOTE_GLOBAL);
  let processedThrough = 0;
  for (let protocolEnd = text.indexOf("://"); protocolEnd !== -1; ) {
    const afterProtocol = protocolEnd + 3;
    if (protocolEnd >= processedThrough && SSH_GIT_SCHEME_TAIL.test(text.slice(Math.max(0, protocolEnd - 8), protocolEnd))) {
      processedThrough = Math.min(whitespaceOrQuoteStop(afterProtocol), afterProtocol + PROTOCOL_SPAN_MAX);
      for (const [start, end] of userInfoRanges(text.slice(afterProtocol, processedThrough))) {
        ranges.push([afterProtocol + start, afterProtocol + end]);
      }
    }
    protocolEnd = text.indexOf("://", afterProtocol);
  }
  return ranges;
}

// ============================================================================
// 键值匹配与凭证跨度收集（tot/bR/cse/not/rot/oot/iot/pse@6418-6515、6351-6417）
// ============================================================================

/** 凭证键值对匹配规格（word/separator/value 为正则源；tail 为排除后缀源）。 */
export interface KeySpec {
  word: string;
  tail: string;
  separator: string;
  value: string;
}

interface CompiledKeySpec {
  word: RegExp;
  notTail: RegExp;
  separator: RegExp;
  value: RegExp;
}

/** `lse`（@6576）：键规格编译缓存（WeakMap，跨调用共享 regex 状态）。 */
const compiledKeySpecCache = new WeakMap<KeySpec, CompiledKeySpec>();

/** `tot`（@6418-6429）：编译键规格（word/notTail "gi"；separator/value "iy"）。 */
function compileKeySpec(spec: KeySpec): CompiledKeySpec {
  let compiled = compiledKeySpecCache.get(spec);
  if (!compiled) {
    compiled = {
      word: new RegExp(spec.word, "gi"),
      notTail: new RegExp(`(?!${spec.tail})[^]`, "gi"),
      separator: new RegExp(spec.separator, "iy"),
      value: new RegExp(spec.value, "iy"),
    };
    compiledKeySpecCache.set(spec, compiled);
  }
  return compiled;
}

/** 单个键的匹配（valueEnd 为懒求值的值终点）。 */
export interface KeyMatch {
  keyStart: number;
  valueStart: number;
  valueEnd: () => number | null;
}

export type KeyMatchFinder = (from: number) => KeyMatch[];

/**
 * `bR`（@6430-6472）：键规格 → 匹配器。返回查询函数：
 * 各规格自 from 起找首个命中键，收集 keyStart 最小（含并列）的匹配。
 */
export function createKeySpecMatcher(text: string, specs: KeySpec[]): KeyMatchFinder {
  const matchers = specs.map((spec) => {
    const { word, notTail, separator, value } = compileKeySpec(spec);
    const wordCursor = createRegexCursor(text, word);
    const notTailFinder = createFindIndex(text, notTail);
    let cachedValueFrom = -1;
    let cachedValueEnd: number | null = null;
    const valueEndAt = (from: number): number | null => {
      if (from !== cachedValueFrom) {
        cachedValueFrom = from;
        value.lastIndex = from;
        cachedValueEnd = value.test(text) ? value.lastIndex : null;
      }
      return cachedValueEnd;
    };
    let cachedSeparatorFrom = -1;
    let cachedSeparatorEnd = -1;
    const separatorEndAt = (from: number): number => {
      if (from !== cachedSeparatorFrom) {
        cachedSeparatorFrom = from;
        separator.lastIndex = from;
        cachedSeparatorEnd = separator.test(text) ? separator.lastIndex : -1;
      }
      return cachedSeparatorEnd;
    };
    let lastCallFrom = -1;
    let lastMatch: KeyMatch | null = null;
    return (from: number): KeyMatch | null => {
      if (lastCallFrom !== -1 && from >= lastCallFrom && (lastMatch === null || from <= lastMatch.keyStart)) {
        return lastMatch;
      }
      lastCallFrom = from;
      lastMatch = null;
      for (let wordMatch = wordCursor(from); wordMatch !== null; ) {
        const afterWord = wordMatch.index + wordMatch[0].length;
        const valueStart = separatorEndAt(spec.tail ? notTailFinder(afterWord) : afterWord);
        if (valueStart !== -1) {
          lastMatch = { keyStart: wordMatch.index, valueStart, valueEnd: () => valueEndAt(valueStart) };
          break;
        }
        wordMatch = wordCursor(wordMatch.index + 1);
      }
      return lastMatch;
    };
  });
  return (from: number) => {
    let matches: KeyMatch[] = [];
    for (const matcher of matchers) {
      const found = matcher(from);
      if (found && (!matches[0] || found.keyStart <= matches[0].keyStart)) {
        matches = matches[0] && found.keyStart === matches[0].keyStart ? [...matches, found] : [found];
      }
    }
    return matches;
  };
}

/** cse 的可变延展状态（span/lineEnd/resumeAt 随迭代更新）。 */
export interface SpanExtensionState {
  nextKey: KeyMatchFinder;
  plainKeys: KeyMatchFinder;
  nextLineEnd: (from: number) => number;
  span: number;
  lineEnd: number;
  resumeAt: number;
  overflowEnd: (from: number) => number;
}

/**
 * `not`（@6496-6506）：判定一个 userinfo 跨度是"普通"形态（非凭证）——
 * 终点须为 "@"、跨度内不含排除字符、前 36 字符像 `scheme:`，
 * 且没有任何 plainKeys 的 value 正好落在终点。
 */
export function isPlainUserInfoSpan(text: string, span: UrlSpan, state: SpanExtensionState): boolean {
  if (
    text[span.end] !== "@" ||
    BRACKETISH_TEST.test(text.slice(span.start, span.end)) ||
    !SCHEME_LIKE_TAIL.test(text.slice(Math.max(0, span.start - 36), span.start - 3))
  ) {
    return false;
  }
  for (
    let matches = state.plainKeys(span.start);
    matches[0] !== void 0 && matches[0].keyStart < span.end;
    matches = state.plainKeys(matches[0].keyStart + 1)
  ) {
    if (matches.some((match) => match.valueStart === span.end)) return false;
  }
  return true;
}

/**
 * `cse`（@6473-6495）：沿后续键值对延展跨度（值区间也纳入脱敏）。
 * 每行键值消耗 span 预算（Xrt=64/行）；预算耗尽时以 overflowEnd 兜底。
 */
export function extendSpanThroughKeyValue(
  text: string,
  span: RedactionSpan,
  state: SpanExtensionState,
): RedactionSpan {
  if (span.userinfo && isPlainUserInfoSpan(text, span.userinfo, state)) return span;
  let end = span.end;
  state.resumeAt = Math.max(state.resumeAt, span.start);
  for (let matches = state.nextKey(state.resumeAt); matches[0] !== void 0 && matches[0].keyStart < end; ) {
    const keyStart = matches[0].keyStart;
    if (keyStart > state.lineEnd) {
      const lineEnd = state.nextLineEnd(keyStart);
      state.span = SPAN_BUDGET_PER_LINE * (lineEnd - state.lineEnd);
      state.lineEnd = lineEnd;
    }
    let valueEnd: number | null = null;
    let chosen = matches[0];
    for (const candidate of matches) {
      valueEnd = candidate.valueEnd();
      if (valueEnd !== null) {
        chosen = candidate;
        break;
      }
    }
    const extent = valueEnd ?? chosen.valueStart;
    state.span -= extent - keyStart;
    if (state.span < 0) return { start: span.start, end: Math.max(end, state.overflowEnd(span.start)) };
    end = Math.max(end, extent);
    state.resumeAt = chosen.valueStart;
    matches = state.nextKey(state.resumeAt);
  }
  return end === span.end ? span : { start: span.start, end };
}

/**
 * `rot`（@6507-6515）：溢出兜底终点 —— 行尾前出现引号时取 text.length，
 * 否则取行尾（行号变化时重算）。
 */
export function createOverflowEnd(text: string, lineEndOf: () => number): (from: number) => number {
  const quoteFinder = createFindIndex(text, /["'`]/g);
  let cachedLineEnd = -1;
  let overflowEnd = text.length;
  return (from: number) => {
    if (lineEndOf() !== cachedLineEnd) {
      cachedLineEnd = lineEndOf();
      overflowEnd = quoteFinder(from) < cachedLineEnd ? text.length : cachedLineEnd;
    }
    return overflowEnd;
  };
}

/** pse 输出跨度（userinfo 段附带完整 UrlSpan）。 */
export interface RedactionSpan {
  start: number;
  end: number;
  loginEnd?: number;
  separatorEnd?: number;
  userinfo?: UrlSpan;
}

/**
 * `oot`（@6516-6520）：修剪不配对的收尾引号（跨度内引号计数为奇数时缩 1）。
 */
export function trimUnbalancedTrailingQuote(text: string, span: RedactionSpan): RedactionSpan {
  const last = text[span.end - 1];
  if (last === void 0 || !QUOTE_CHAR_TEST.test(last)) return span;
  return (text.slice(span.start, span.end).split(last).length - 1) % 2 === 1
    ? { start: span.start, end: span.end - 1 }
    : span;
}

/**
 * `iot`（@6521-6530）：按起点升序（同起点取更长者）合并重叠跨度
 * （合并结果只保留 start/end）。
 */
export function mergeOverlappingSpans(spans: RedactionSpan[]): RedactionSpan[] {
  spans.sort((left, right) => left.start - right.start || right.end - left.end);
  const merged: RedactionSpan[] = [];
  for (const span of spans) {
    const previous = merged.at(-1);
    if (previous === void 0 || span.start >= previous.end) merged.push(span);
    else merged[merged.length - 1] = { start: previous.start, end: Math.max(previous.end, span.end) };
  }
  return merged;
}

/**
 * `pse`（@6351-6417）：凭证脱敏跨度收集主入口 ——
 * 1) URL 跨度与其 userinfo 段；2) host 头部中键前含 % 的编码值段；
 * 3) 覆盖在既有跨度上的键值对的值段（引号包裹时整段含引号）；
 * 4) 合并重叠后逐段做键值延展（cse）与收尾引号修剪（oot）。
 */
export function collectRedactionSpans(text: string, specs: KeySpec[]): RedactionSpan[] {
  const { spans, hostParts } = computeUrlSpans(text);
  if (spans.length === 0 && hostParts.length === 0) return [];
  const terminatorStop = createFindIndex(text, /[\s"'>}|,;&`)\]]/g);
  const whitespaceStop = createFindIndex(text, /\s/g);
  const simpleSpans: Array<{ start: number; end: number; loginEnd: number }> = [];
  const redactionSpans: RedactionSpan[] = [];
  for (const span of spans) {
    simpleSpans.push({ start: span.start, end: span.end, loginEnd: span.loginEnd });
    redactionSpans.push({ ...span, userinfo: span });
  }
  const hostKeyFinder = createKeySpecMatcher(text, specs);
  for (const part of hostParts) {
    const match = hostKeyFinder(part.start)[0];
    if (match && match.keyStart < part.fieldEnd && text.slice(part.start, match.keyStart).includes("%")) {
      const encodedEnd = part.lastEncodedAt > match.keyStart ? part.lastEncodedAt : match.valueStart;
      simpleSpans.push({ start: part.start, end: encodedEnd, loginEnd: encodedEnd });
      redactionSpans.push(
        encodedEnd > match.valueStart
          ? {
              start: part.start,
              end: encodedEnd,
              userinfo: { start: part.start, end: encodedEnd, separatorEnd: encodedEnd + 3, loginEnd: encodedEnd },
            }
          : { start: part.start, end: encodedEnd },
      );
    }
  }
  if (redactionSpans.length === 0) return [];
  simpleSpans.sort((left, right) => left.start - right.start);
  const kvFinder = createKeySpecMatcher(text, specs);
  let spanIndex = 0;
  for (let from = 0, matches = kvFinder(from); matches[0] !== void 0; ) {
    let match: KeyMatch | undefined;
    let valueEnd: number | null = null;
    for (const candidate of matches) {
      valueEnd = candidate.valueEnd();
      if (valueEnd !== null) {
        match = candidate;
        break;
      }
    }
    if (match === void 0 || valueEnd === null) {
      from = matches[0].keyStart + 1;
      matches = kvFinder(from);
      continue;
    }
    while (spanIndex < simpleSpans.length && simpleSpans[spanIndex].start <= match.keyStart) spanIndex++;
    const covering = simpleSpans[spanIndex];
    if (covering !== void 0 && covering.start < valueEnd) {
      const quote = text[match.valueStart] ?? "";
      const valueSpanEnd =
        (quote === '"' || quote === "'") && valueEnd - 1 > match.valueStart && text[valueEnd - 1] === quote
          ? Math.max(valueEnd, covering.end)
          : whitespaceStop(Math.max(valueEnd, covering.end, terminatorStop(covering.loginEnd + 1)));
      redactionSpans.push({ start: match.valueStart, end: valueSpanEnd });
    }
    from = valueEnd;
    matches = kvFinder(from);
  }
  const extensionState: SpanExtensionState = {
    nextKey: createKeySpecMatcher(text, specs),
    plainKeys: createKeySpecMatcher(text, specs),
    nextLineEnd: createFindIndex(text, LINE_ENDING_GLOBAL),
    span: 0,
    lineEnd: -1,
    resumeAt: 0,
    overflowEnd: createOverflowEnd(text, () => extensionState.lineEnd),
  };
  const extended: RedactionSpan[] = [];
  for (const merged of mergeOverlappingSpans(redactionSpans)) {
    const previous = extended.at(-1);
    extended.push(
      previous !== void 0 && merged.start < previous.end
        ? extendSpanThroughKeyValue(
            text,
            { start: extended.pop()!.start, end: Math.max(previous.end, merged.end) },
            extensionState,
          )
        : extendSpanThroughKeyValue(text, merged, extensionState),
    );
  }
  return extended.map((span) => (span.userinfo ? span : trimUnbalancedTrailingQuote(text, span)));
}
