/**
 * CLI 内嵌密钥模式表（CLI 存储层第二份脱敏引擎 —— 模式表部分）。
 *
 * 来源：vendor/bundle.pretty.js 73062-74196（内嵌 CLI bundle 的密钥脱敏引擎）。
 * 本文件覆盖：敏感键名正则 `_Fe`（源 73650-73655）、共享正则片段（源 73656-73690）、
 * 65 条密钥模式表 `wFe`（源 73689-73843）、token 边界片段与规则编译器
 * `vA`/`OXt`/`xFe`（源 73886-73922）、规则适用判定 `yq`（源 74136-74138）、
 * scan() 显示 label 映射 `GXt`（源 74139-74159）；另含零宽注入最小副本
 * `n1`/`fFe`/`aT`/`r1`（源 73123-73132，相邻"unicode 清洗"模块符号，模式源串依赖）。
 *
 * 与外层扩展侧 src/redaction/secretPatterns.ts 的关系（两份独立拷贝）：
 * - 外层版还原自同一 bundle 的扩展侧模块 `fse`+`Jp`（源 6576-7467）；本文件还原自
 *   内嵌 CLI 侧的独立第二份（源 73062-74196），两份不共享实现、不互相 import。
 * - 模式表条数：两份均为 65 条，id 集合完全一致（脚本化比对：CLI 65 / 外层 65，
 *   差集为空）；每条的 id/source/flags/confidence/redactOnly/prefilter/run/displayRun
 *   逐字一致，仅内部共享片段的压缩符号名不同（如外层 `Oh`↔CLI `d_`、`HH`↔`A7`、
 *   `Xl`↔`vc`、`Qa`↔`Cl`、`Rse`↔`vFe`、`kse`↔`EFe`、`Tse`↔`SFe`）。
 * - 结构差异：外层把共享正则常量包在懒初始化块 `fse = M(() => …)` 中；CLI 侧为
 *   平铺顶层 var 声明。本文件按 CLI 侧平铺形态还原。
 *
 * 原始压缩符号 → 新命名对照表：
 *   n1   → ZERO_WIDTH_ESCAPED           （零宽/不可见字符转义类，源 73123）
 *   fFe  → ARABIC_NUMBER_SIGNS_ESCAPED  （阿拉伯数字符号转义类，源 73124）
 *   aT   → INJECTABLE_GAP               （`[${n1}${fFe}\ufeff]*`，源 73125）
 *   r1   → injectZeroWidth              （向逐字正则注入零宽类容忍，源 73127）
 *   _Fe  → SENSITIVE_KEYWORD_RE         （敏感键名正则 api[_-]?key|secret|…，源 73650）
 *   gE   → SENSITIVE_GAP_CLASS          （`[\s\u0085${n1}]`，源 73656）
 *   d_   → AUTH_SCHEME_PREFIX           （Bearer|Basic 前缀片段，源 73657）
 *   mDe  → VALUE_CHUNK_SRC              （赋值 value 主体片段，源 73660）
 *   hDe  → VALUE_END_GUARD_SRC          （value 边界负向断言，源 73661）
 *   QN   → ESCAPED_LINE_BREAKS_SRC      （\n\r\x0b… 转义换行类，源 73664）
 *   sm   → GAP_CLASS_SRC                （`[\s\u0085]`，源 73665）
 *   RQr  → SENSITIVE_GAP_RE             （gE 的 RegExp 包装；本区间未用，保留，源 73662）
 *   OQr  → VALUE_TERMINATOR_RE          （value 终止符正则；本区间未用，保留，源 73663）
 *   bXt  → ESCAPED_QUOTED_RUN_SRC       （反斜杠转义引号串片段，源 73666）
 *   gDe  → ESCAPED_VALUE_CHUNK_SRC      （转义场景 value 主体片段，源 73667）
 *   o1   → ASSIGN_VALUE_SRC             （赋值 value 完整片段，源 73668）
 *   SXt  → AUTH_SCHEME_RULE             （Bearer/Basic 关键字规则，源 73669）
 *   EXt  → SENSITIVE_KEYWORD_RULE       （敏感关键字赋值规则，源 73670）
 *   vXt  → CLOUD_ENV_RULE               （云厂商 env 赋值规则，源 73671）
 *   wXt  → KEYWORD_VALUE_RULES          （[EXt, vXt, SXt]，源 73672）
 *   Cl   → GITLAB_TOKEN_RUN             （GitLab token 字符游程 `[\w=-]`，源 73673）
 *   vc   → GITLAB_TOKEN_TAIL_SRC        （`Cl{20,}(?:\.[0-9a-z]{9})?`，源 73674）
 *   CXt  → KEY_TAIL_SRC                 （key 尾部 `[\w.-]{0,256}`，源 73675）
 *   yFe  → VALUE_GAP_SRC                （`sm*(?!sm)`，源 73676）
 *   x7   → SENSITIVE_KEY_SRC            （`_Fe.source + CXt`，源 73677）
 *   bFe  → CLOUD_ENV_KEY_SRC            （AWS|GOOGLE|GCP|GCLOUD|AZURE_ 片段，源 73678）
 *   y8   → SENSITIVE_ASSIGN_SRC         （敏感赋值完整片段，源 73679）
 *   b8   → CLOUD_ASSIGN_SRC             （云厂商 env 赋值片段，源 73680）
 *   SFe  → ESCAPED_QUOTE_RE             （/\\["']/，源 73681）
 *   EFe  → ESCAPED_ASSIGN_SRC           （转义赋值完整片段，源 73682）
 *   Qf   → ASSIGN_KEY_CANDIDATE_SRC     （赋值 key 候选片段，源 73683）
 *   xXt  → NEXT_ASSIGN_KEY_SRC          （plain 下一 key 粘性正则源，源 73684）
 *   AXt  → NEXT_ASSIGN_KEY_ESCAPED_SRC  （escaped 下一 key 粘性正则源，源 73685）
 *   vFe  → MASKED_TAIL_SRC              （`[REDACTED]` 后尾随片段，源 73686）
 *   GA   → JWT_WORD_CLASS_SRC           （`[A-Za-z0-9_-]`，源 73687）
 *   S8   → JWT_SEGMENT_SRC              （JWT 段 `GA{10}GA*`，源 73688 前段）
 *   _De  → JWT_TAIL_SRC                 （`.S8.S8`，源 73688 前段）
 *   A7   → JWT_TOKEN_SRC                （JWT 完整匹配源 eyJ…，源 73688）
 *   wFe  → SECRET_PATTERNS              （65 条密钥模式表，源 73689-73843）
 *   v8   → TOKEN_TERMINATOR_SRC         （token 终止符 `[\x60'"\s;]|\\[nr]|$`，源 73886）
 *   gq   → TOKEN_END_GUARD_SRC          （token 右边界前瞻，源 73887）
 *   yDe  → TOKEN_START_GUARD_SRC        （token 左边界后顾，源 73888）
 *   OXt  → compileDisplayRules          （显示脱敏规则编译，源 73889）
 *   vA   → compileRules                 （规则编译，global 控制是否加 g，源 73903）
 *   xFe  → stripTerminatorSuffix        （去掉尾部 token 终止符片段，源 73920）
 *   yq   → shouldApplyRule              （规则是否适用于当前文本，源 74136）
 *   GXt  → DISPLAY_ACRONYMS             （scan() 显示 label 缩写映射，源 74139）
 *   iFe  → capitalizeFirst              （首字母大写；定义于源 72926 相邻字符串工具模块，最小副本）
 *
 * 模式对象形状：{ id, source, confidence, flags?, prefilter?, redactOnly?, run?, displayRun? }，
 * 所有 id / source / flags 原文与源文件逐字一致。
 */

// ---------------------------------------------------------------------------
// 零宽注入（跨边界最小副本：源 73123-73132，相邻 unicode 清洗模块）
// ---------------------------------------------------------------------------

/** 零宽与不可见字符的转义序列类（源 73123 `n1`）。 */
export const ZERO_WIDTH_ESCAPED =
  String.raw`\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\uffa0\ufff0-\ufffb\uDC00-\uDFFF\uDB40-\uDB43`;

/** 阿拉伯数字符号（源 73124 `fFe`）。 */
export const ARABIC_NUMBER_SIGNS_ESCAPED = String.raw`\u0600-\u0605\u06dd\u070f\u0890\u0891\u08e2`;

/** 可插入任意位置的零宽间隙类（源 73125 `aT`）。 */
export const INJECTABLE_GAP = `[${ZERO_WIDTH_ESCAPED}${ARABIC_NUMBER_SIGNS_ESCAPED}\\ufeff]*`;

/**
 * `r1` → injectZeroWidth：在字母/右括号之后（下一个字符为字母/左括号/左方括号时）
 * 注入零宽间隙类；并把 `[_-]?` 替换为容忍零宽注入的形式。
 * 用于让关键字正则匹配被零宽字符打散的文本。
 */
export function injectZeroWidth(source: string): string {
  return source
    .replace(/([a-z)])(?=[a-z(\[])/gi, `$1${INJECTABLE_GAP}`)
    .replace(/\[_-\]\?/g, `(?:[_-]${INJECTABLE_GAP})?`);
}

// ---------------------------------------------------------------------------
// 敏感键名正则与共享正则字符串片段（源 73650-73690）
// ---------------------------------------------------------------------------

/** 敏感键名正则（源 73650 `_Fe`）：api[_-]?key|secret|token|password|…（经零宽注入）。 */
export const SENSITIVE_KEYWORD_RE = new RegExp(
  injectZeroWidth(
    String.raw`api[_-]?key|secret|token|password|passwd|credential|bearer|authorization|auth[_-]?header|memory[_-]?request[_-]?mac|cookie|session[_-]?(?:id|key)|connection[_-]?string|(?:private|ssh|encryption|signing|access|deploy|master|license)[_-]?key|client[_-]?secret`,
  ),
  "i",
);

/** 敏感场景空白类（源 73656 `gE`）。 */
export const SENSITIVE_GAP_CLASS = `[\\s\\u0085${ZERO_WIDTH_ESCAPED}]`;

/** Bearer|Basic 认证 scheme 前缀片段（源 73657 `d_`）。 */
export const AUTH_SCHEME_PREFIX = `(?:${injectZeroWidth("Bearer|Basic")})[${ZERO_WIDTH_ESCAPED}]*[\\s\\u0085]+`;

/** 赋值 value 主体片段（源 73660 `mDe`）。 */
export const VALUE_CHUNK_SRC = "[^\\s\\u0085,;&}\\])]+";

/** value 边界负向断言（源 73661 `hDe`）。 */
export const VALUE_END_GUARD_SRC = "(?![\\w\\[({$/+=~!@%^?\\\\-])";

/** 转义换行类（源 73664 `QN`）。 */
export const ESCAPED_LINE_BREAKS_SRC = "\\n\\r\\x0b\\x0c\\u0085\\u2028\\u2029";

/** 空白间隙类（源 73665 `sm`）。 */
export const GAP_CLASS_SRC = "[\\s\\u0085]";

/** 反斜杠转义引号串片段（源 73666 `bXt`）。 */
export const ESCAPED_QUOTED_RUN_SRC = `\\\\+(?:"[^"${ESCAPED_LINE_BREAKS_SRC}]*(?<!\\\\)(?=\\\\+")|'[^'${ESCAPED_LINE_BREAKS_SRC}]*(?<!\\\\)(?=\\\\+'))`;

/** 转义场景 value 主体片段（源 73667 `gDe`）。 */
export const ESCAPED_VALUE_CHUNK_SRC = `[^\\s\\u0085,;&})"'\\\\]+`;

/** 赋值 value 完整片段（源 73668 `o1`）。 */
export const ASSIGN_VALUE_SRC =
  `"[^"${ESCAPED_LINE_BREAKS_SRC}]*"|'[^'${ESCAPED_LINE_BREAKS_SRC}]*'|"[^"]*"${VALUE_END_GUARD_SRC}|'[^']*'${VALUE_END_GUARD_SRC}|` +
  `[^\\s-]{0,4}\\[REDACTED\\]['"\`]?|${AUTH_SCHEME_PREFIX}(?:\\[REDACTED\\]|${VALUE_CHUNK_SRC})|${VALUE_CHUNK_SRC}`;

/** GitLab token 字符游程（源 73673 `Cl`）。 */
export const GITLAB_TOKEN_RUN = "[\\w=-]";

/** GitLab token 尾部（源 73674 `vc`）。 */
export const GITLAB_TOKEN_TAIL_SRC = `${GITLAB_TOKEN_RUN}{20,}(?:\\.[0-9a-z]{9})?`;

/** key 尾部片段（源 73675 `CXt`）。 */
export const KEY_TAIL_SRC = "[\\w.-]{0,256}(?![\\w.-])";

/** value 前间隙（源 73676 `yFe`）。 */
export const VALUE_GAP_SRC = `${GAP_CLASS_SRC}*(?!${GAP_CLASS_SRC})`;

/** 敏感 key 片段（源 73677 `x7`）。 */
export const SENSITIVE_KEY_SRC = `(?:${SENSITIVE_KEYWORD_RE.source})${KEY_TAIL_SRC}`;

/** 云厂商 env key 片段（源 73678 `bFe`）。 */
export const CLOUD_ENV_KEY_SRC = `\\b(?:${injectZeroWidth("AWS|GOOGLE|GCP|GCLOUD|AZURE")})${INJECTABLE_GAP}_\\w+`;

/** 敏感赋值完整片段（源 73679 `y8`）。 */
export const SENSITIVE_ASSIGN_SRC = `${SENSITIVE_KEY_SRC}(?:${INJECTABLE_GAP}["'])?${SENSITIVE_GAP_CLASS}*[=:]${VALUE_GAP_SRC}(${ASSIGN_VALUE_SRC})`;

/** 云厂商 env 赋值片段（源 73680 `b8`）。 */
export const CLOUD_ASSIGN_SRC = `${CLOUD_ENV_KEY_SRC}${SENSITIVE_GAP_CLASS}*[=:]${GAP_CLASS_SRC}*(${ASSIGN_VALUE_SRC})`;

/** 转义引号预过滤正则（源 73681 `SFe`）。 */
export const ESCAPED_QUOTE_RE = /\\["']/;

/** 转义赋值完整片段（源 73682 `EFe`）。 */
export const ESCAPED_ASSIGN_SRC = `${SENSITIVE_KEY_SRC}${INJECTABLE_GAP}\\\\+["']${SENSITIVE_GAP_CLASS}*[=:]${VALUE_GAP_SRC}(${ESCAPED_QUOTED_RUN_SRC}|${AUTH_SCHEME_PREFIX}${ESCAPED_VALUE_CHUNK_SRC}|${ESCAPED_VALUE_CHUNK_SRC}|\\\\+["'][^\\s\\u0085,;&})"'\\\\]*)`;

/** 赋值 key 候选片段（源 73683 `Qf`）。 */
export const ASSIGN_KEY_CANDIDATE_SRC = `[^\\s\\u0085,;&}\\])"']{0,64}?(?:${SENSITIVE_KEY_SRC}|${CLOUD_ENV_KEY_SRC})`;

/** plain 下一 key 粘性正则源（源 73684 `xXt`）。 */
export const NEXT_ASSIGN_KEY_SRC = `(?:${AUTH_SCHEME_PREFIX})?(?:[{[(]{0,8}(?:"${ASSIGN_KEY_CANDIDATE_SRC}"|'${ASSIGN_KEY_CANDIDATE_SRC}')|${ASSIGN_KEY_CANDIDATE_SRC})${SENSITIVE_GAP_CLASS}*[=:]`;

/** escaped 下一 key 粘性正则源（源 73685 `AXt`）。 */
export const NEXT_ASSIGN_KEY_ESCAPED_SRC = `(?:${AUTH_SCHEME_PREFIX})?(?:[{[(]{0,8}(?:"${ASSIGN_KEY_CANDIDATE_SRC}"|'${ASSIGN_KEY_CANDIDATE_SRC}'|\\\\+"${ASSIGN_KEY_CANDIDATE_SRC}\\\\+"|\\\\+'${ASSIGN_KEY_CANDIDATE_SRC}\\\\+')|${ASSIGN_KEY_CANDIDATE_SRC})${SENSITIVE_GAP_CLASS}*[=:]`;

/** `[REDACTED]` 后尾随片段（源 73686 `vFe`）。 */
export const MASKED_TAIL_SRC = "\\][^\\s\"'>}|,;&`)\\]]*";

/** JWT 字符类（源 73687 `GA`）。 */
export const JWT_WORD_CLASS_SRC = "[A-Za-z0-9_-]";

/** JWT 段（源 73688 `S8`）。 */
export const JWT_SEGMENT_SRC = `${JWT_WORD_CLASS_SRC}{10}${JWT_WORD_CLASS_SRC}*`;

/** JWT 尾部（源 73688 `_De`）。 */
export const JWT_TAIL_SRC = `\\.${JWT_SEGMENT_SRC}\\.${JWT_SEGMENT_SRC}`;

/** JWT 完整匹配源（源 73688 `A7`）。 */
export const JWT_TOKEN_SRC = `(?<!${JWT_WORD_CLASS_SRC})(?=${JWT_WORD_CLASS_SRC}+${JWT_TAIL_SRC})(?:${JWT_WORD_CLASS_SRC}*?-)??(eyJ${JWT_SEGMENT_SRC}${JWT_TAIL_SRC})`;

// ---------------------------------------------------------------------------
// 以下为本模块声明但本区间未使用的正则，按源逐字保留（源 73662-73663）。
// ---------------------------------------------------------------------------

/** `RQr`：SENSITIVE_GAP_CLASS 正则（未用，保留）。 */
const SENSITIVE_GAP_RE = new RegExp(SENSITIVE_GAP_CLASS);
/** `OQr`：value 终止符正则（未用，保留）。 */
const VALUE_TERMINATOR_RE = new RegExp(`(?:[=:]|["']|\\b(?:${injectZeroWidth("bearer|basic")}))$`, "i");

// ---------------------------------------------------------------------------
// 关键字赋值规则（源 73669-73672）
// ---------------------------------------------------------------------------

/** 关键字赋值规则定义（源 SXt/EXt/vXt 的形状）。 */
export interface KeywordValueRule {
  word: string;
  tail: string;
  separator: string;
  value: string;
}

/** Bearer/Basic 认证头规则（源 73669 `SXt`）。 */
const AUTH_SCHEME_RULE: KeywordValueRule = {
  word: "\\b(?:Bearer|Basic)",
  tail: "",
  separator: `${GAP_CLASS_SRC}+`,
  value: "[A-Za-z0-9+/=._~-]{20,}",
};

/** 敏感关键字赋值规则（源 73670 `EXt`）。 */
const SENSITIVE_KEYWORD_RULE: KeywordValueRule = {
  word: `(?:${SENSITIVE_KEYWORD_RE.source})`,
  tail: "[\\w.-]",
  separator: `["']?${GAP_CLASS_SRC}*[=:]${GAP_CLASS_SRC}*`,
  value: ASSIGN_VALUE_SRC,
};

/** 云厂商 env 赋值规则（源 73671 `vXt`）。 */
const CLOUD_ENV_RULE: KeywordValueRule = {
  word: "\\b(?:AWS|GOOGLE|GCP|GCLOUD|AZURE)_\\w",
  tail: "\\w",
  separator: `${GAP_CLASS_SRC}*[=:]${GAP_CLASS_SRC}*`,
  value: ASSIGN_VALUE_SRC,
};

/** `wXt` → KEYWORD_VALUE_RULES：[EXt, vXt, SXt]。 */
export const KEYWORD_VALUE_RULES: KeywordValueRule[] = [SENSITIVE_KEYWORD_RULE, CLOUD_ENV_RULE, AUTH_SCHEME_RULE];

// ---------------------------------------------------------------------------
// 65 条密钥模式表（源 73689-73843 `wFe`）
// ---------------------------------------------------------------------------

/** 置信度：high 直接作为 token 脱敏；low 仅在上下文/赋值场景脱敏。 */
export type SecretConfidence = "high" | "low";

/** 单条密钥模式定义（对应源中 `wFe` 数组元素）。 */
export interface SecretPatternDef {
  /** 模式 id（可观察字符串，与源逐字一致）。 */
  id: string;
  /** 正则源串（可为模板插值片段）。 */
  source: string;
  /** 置信度。 */
  confidence: SecretConfidence;
  /** 额外正则 flags（默认 ""）。 */
  flags?: string;
  /** 预过滤正则（编译规则沿用同一 RegExp 实例）。 */
  prefilter?: RegExp;
  /** 仅在 redactOnly 场景（redactOnlyRules/redactContext(…, true)）应用。 */
  redactOnly?: boolean;
  /** token 字符游程类（用于带边界前瞻的编译变体）。 */
  run?: string;
  /** 显示脱敏用的字符游程类（compileDisplayRules 变体）。 */
  displayRun?: string;
}

/**
 * `wFe` → SECRET_PATTERNS：65 条密钥模式表。
 * 顺序与源一致；来源行号见各条注释（均为 vendor/bundle.pretty.js 行号）。
 */
export const SECRET_PATTERNS: SecretPatternDef[] = [
  // 源 73691-73695
  {
    id: "url-userinfo",
    source: `:\\/\\/((["'])[^/@\\s]*\\2(?=@)|(?:[^/@\\s"'|,;&\`]+(?=@))|[^/@\\s"'|,;&\`]*["'|,;&\`][^/@\\s]*@)@?`,
    confidence: "low",
  },
  // 源 73696-73700
  {
    id: "gcp-service-account",
    source: "\\b([a-z0-9-]{1,64}@[a-z0-9-]+\\.iam\\.gserviceaccount\\.com)\\b",
    flags: "i",
    confidence: "low",
  },
  // 源 73701
  { id: "loose-anthropic-key", source: "\\b(sk-ant-?[\\w-]{10,})", confidence: "low" },
  // 源 73702
  { id: "http-auth-scheme", source: `\\b${AUTH_SCHEME_PREFIX}([A-Za-z0-9+/=._~-]{20,})`, flags: "i", confidence: "low" },
  // 源 73703
  { id: "loose-jwt", prefilter: /eyJ/, source: JWT_TOKEN_SRC, confidence: "low" },
  // 源 73704
  { id: "sensitive-assign", source: SENSITIVE_ASSIGN_SRC, flags: "i", confidence: "low" },
  // 源 73705
  { id: "cloud-env-var", source: CLOUD_ASSIGN_SRC, flags: "i", confidence: "low" },
  // 源 73706-73712
  {
    id: "url-userinfo-tail",
    source:
      ":\\/\\/(\\[REDACTED\\](?!@|%40[^\\s\"'>}|,;&`)\\]@/]*(?:[\\s\"'>}|,;&`)\\]/]|$))[^\\s\"'>}|,;&`)\\]]*?(?=[\\s\"'>}|,;&`)\\]]|:\\/\\/|$))",
    confidence: "low",
  },
  // 源 73713-73717
  {
    id: "url-userinfo-later-at",
    source: ":\\/\\/(\\[REDACTED\\]@(?:[^\\s:/?#\"'>}|,;&`)\\]]|:(?!\\/\\/)){0,256})(?=@|%40)",
    confidence: "low",
  },
  // 源 73718-73722
  {
    id: "url-userinfo-encoded",
    source:
      ":\\/\\/((?:\\[REDACTED\\]@)?(?:(?:[^/?#@\\s\"',;&<>|)\\]{}`[]*[\"'`<>{}[\\]][^/?#@\\s,;&|{}\"'`<>[\\]()]*(?=%40))|[^/?#@\\s\"',;&<>|)\\]}`[]+(?=%40)|(?=[^/?#@\\s\"',;&<>|)\\]}`[]*?(?:%|:[^/?#@\\s\"',;&<>|)\\]}`[]))[^/?#@\\s\"',;&<>|)\\]}`[]+(?=\\[REDACTED\\])))",
    confidence: "low",
  },
  // 源 73723-73724
  { id: "masked-value-rest", source: `\\[REDACTED\\](${MASKED_TAIL_SRC})`, confidence: "low" },
  // 源 73725-73730
  {
    id: "anthropic-signed-key-rest",
    redactOnly: true,
    prefilter: /\[REDACTED\]\.eyJ/,
    source: "\\[REDACTED\\]\\.(eyJ[\\w-]+\\.[\\w-]+)",
    confidence: "low",
  },
  // 源 73731
  { id: "sensitive-assign-escaped", redactOnly: true, prefilter: ESCAPED_QUOTE_RE, source: ESCAPED_ASSIGN_SRC, flags: "i", confidence: "low" },
  // 源 73732
  { id: "aws-access-token", source: "\\b((?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16})\\b", confidence: "high" },
  // 源 73733
  { id: "gcp-api-key", source: "\\b(AIza[\\w-]{35})(?![\\w-])", confidence: "high" },
  // 源 73734
  { id: "google-oauth-client-secret", source: "\\bGOCSPX-[\\w-]{28}(?![\\w-])", confidence: "high" },
  // 源 73735-73739
  {
    id: "azure-ad-client-secret",
    source: `(?:^|[\\\\'"\\x60\\s>=:(,)])([a-zA-Z0-9_~.]{3}\\dQ~[a-zA-Z0-9_~.-]{31,34})(?:$|[\\\\'"\\x60\\s<),])`,
    confidence: "high",
  },
  // 源 73740-73741
  { id: "digitalocean-pat", source: `\\b(dop_v1_[a-f0-9]{64})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 73742-73746
  {
    id: "digitalocean-access-token",
    source: `\\b(doo_v1_[a-f0-9]{64})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73747-73751
  {
    id: "anthropic-api-key",
    source: `\\b(sk[-]ant[-]api03-[a-zA-Z0-9_\\-]{93}AA)(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73752-73756
  {
    id: "anthropic-admin-api-key",
    source: `\\b(sk-ant-admin01-[a-zA-Z0-9_\\-]{93}AA)(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73757-73761
  {
    id: "anthropic-oauth-token",
    source: `\\b(sk-ant-(?:oat|ort)\\d{2}-[\\w-]{20,})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    run: "[\\w-]",
    confidence: "high",
  },
  // 源 73762
  { id: "openai-api-key", source: "sk-[A-Za-z0-9_-]{8,200}T3BlbkFJ[A-Za-z0-9_-]{8,200}", confidence: "high" },
  // 源 73763
  { id: "openai-legacy-api-key", source: "\\bsk-[a-zA-Z0-9]{48}(?![a-zA-Z0-9])", confidence: "high" },
  // 源 73764
  { id: "huggingface-access-token", source: `\\b(hf_[a-zA-Z]{34})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 73765
  { id: "supabase-secret-key", source: "\\bsb_secret_[A-Za-z0-9_-]{20,}", confidence: "high" },
  // 源 73766
  { id: "supabase-access-token", source: "\\bsbp_[a-z0-9]{40,}", confidence: "high" },
  // 源 73767
  { id: "github-pat", source: "ghp_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 73768
  { id: "github-fine-grained-pat", source: "github_pat_\\w{82}", confidence: "high" },
  // 源 73769
  { id: "github-app-token", source: "(?:ghu|ghs)_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 73770
  { id: "github-oauth", source: "gho_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 73771
  { id: "github-refresh-token", source: "ghr_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 73772
  { id: "gitlab-pat", source: `glpat-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  // 源 73773
  { id: "gitlab-deploy-token", source: `gldt-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  // 源 73774
  {
    id: "gitlab-runner-authentication-token",
    source: `glrt-${GITLAB_TOKEN_TAIL_SRC}`,
    displayRun: GITLAB_TOKEN_RUN,
    confidence: "high",
  },
  // 源 73775
  { id: "gitlab-oauth-app-secret", source: `gloas-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  // 源 73776
  {
    id: "gitlab-pipeline-trigger-token",
    source: `glptt-${GITLAB_TOKEN_TAIL_SRC}`,
    displayRun: GITLAB_TOKEN_RUN,
    confidence: "high",
  },
  // 源 73777
  {
    id: "gitlab-kubernetes-agent-token",
    source: `glagent-${GITLAB_TOKEN_TAIL_SRC}`,
    displayRun: GITLAB_TOKEN_RUN,
    confidence: "high",
  },
  // 源 73778
  {
    id: "gitlab-incoming-mail-token",
    source: `glimt-${GITLAB_TOKEN_TAIL_SRC}`,
    displayRun: GITLAB_TOKEN_RUN,
    confidence: "high",
  },
  // 源 73779
  {
    id: "gitlab-scim-oauth-token",
    source: `glsoat-${GITLAB_TOKEN_TAIL_SRC}`,
    displayRun: GITLAB_TOKEN_RUN,
    confidence: "high",
  },
  // 源 73780
  { id: "gitlab-ci-build-token", source: `glcbt-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  // 源 73781
  { id: "gitlab-feed-token", source: `glft-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  // 源 73782
  {
    id: "gitlab-feature-flag-client-token",
    source: `glffct-${GITLAB_TOKEN_TAIL_SRC}`,
    displayRun: GITLAB_TOKEN_RUN,
    confidence: "high",
  },
  // 源 73783
  { id: "slack-bot-token", source: "xoxb-[0-9]{10,13}-[0-9]{10,13}[a-zA-Z0-9-]*", confidence: "high" },
  // 源 73784
  { id: "slack-user-token", source: "xox[a-z](?:-[0-9]{10,13}){3}-[a-zA-Z0-9-]{28,34}", confidence: "high" },
  // 源 73785
  { id: "slack-rotation-token", source: "xoxe(?:\\.xox[a-z])?-[0-9]-[A-Za-z0-9-]{28,}", confidence: "high" },
  // 源 73786
  { id: "slack-app-token", source: "xapp-\\d-[A-Z0-9]+-\\d+-[a-z0-9]+", flags: "i", confidence: "high" },
  // 源 73787-73788
  { id: "slack-workflow-token", source: "\\bxwfp-[a-zA-Z0-9-]{20,}", confidence: "high" },
  // 源 73789-73793
  {
    id: "slack-webhook-url",
    source: "(?:https?://)?hooks\\.slack\\.com/(?:services|workflows|triggers)/[A-Za-z0-9+/_-]{40,}",
    flags: "i",
    confidence: "high",
  },
  // 源 73794
  { id: "twilio-api-key", source: "SK[0-9a-fA-F]{32}", confidence: "high" },
  // 源 73795-73799
  {
    id: "sendgrid-api-token",
    source: `\\b(SG\\.[a-zA-Z0-9=_\\-.]{66})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73800
  { id: "npm-access-token", source: `\\b(npm_[a-zA-Z0-9]{36})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 73801-73802
  { id: "pypi-upload-token", source: "pypi-AgEIcHlwaS5vcmc[\\w-]{50,1000}", confidence: "high" },
  // 源 73803-73806
  {
    id: "databricks-api-token",
    source: `\\b(dapi[a-f0-9]{32}(?:-\\d)?)(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73807
  { id: "hashicorp-tf-api-token", source: "[a-zA-Z0-9]{14}\\.atlasv1\\.[a-zA-Z0-9\\-_=]{60,70}", confidence: "high" },
  // 源 73808-73809
  { id: "pulumi-api-token", source: `\\b(pul-[a-f0-9]{40})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 73810-73814
  {
    id: "postman-api-token",
    source: `\\b(PMAK-[a-fA-F0-9]{24}-[a-fA-F0-9]{34})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73815-73819
  {
    id: "grafana-api-key",
    source: `\\b(eyJrIjoi[A-Za-z0-9+/]{70,400}={0,3})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73820-73824
  {
    id: "grafana-cloud-api-token",
    source: `\\b(glc_[A-Za-z0-9+/]{32,400}={0,3})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73825-73828
  {
    id: "grafana-service-account-token",
    source: `\\b(glsa_[A-Za-z0-9]{32}_[A-Fa-f0-9]{8})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73829-73830
  { id: "sentry-user-token", source: `\\b(sntryu_[a-f0-9]{64})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 73831-73836
  {
    id: "sentry-org-token",
    source:
      "\\bsntrys_eyJpYXQiO[a-zA-Z0-9+/]{10,200}(?:LCJyZWdpb25fdXJs|InJlZ2lvbl91cmwi|cmVnaW9uX3VybCI6)[a-zA-Z0-9+/]{10,200}={0,2}_[a-zA-Z0-9+/]{43}",
    confidence: "high",
  },
  // 源 73837-73840
  {
    id: "stripe-access-token",
    source: `\\b((?:sk|rk)_(?:test|live|prod)_[a-zA-Z0-9]{10,99})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 73841
  { id: "shopify-access-token", source: "shpat_[a-fA-F0-9]{32}", confidence: "high" },
  // 源 73842
  { id: "shopify-shared-secret", source: "shpss_[a-fA-F0-9]{32}", confidence: "high" },
];

// ---------------------------------------------------------------------------
// token 边界片段与规则编译器（源 73886-73922）
// ---------------------------------------------------------------------------

/** token 终止符片段（源 73886 `v8`）。 */
export const TOKEN_TERMINATOR_SRC = `(?:[\\x60'"\\s;]|\\\\[nr]|$)`;

/** token 右边界前瞻（源 73887 `gq`）。 */
export const TOKEN_END_GUARD_SRC = "(?=[^a-zA-Z0-9_\\-+=]|$)";

/** token 左边界后顾（源 73888 `yDe`）。 */
export const TOKEN_START_GUARD_SRC = "(?<![a-zA-Z0-9_\\-])";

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

/** `xFe` → stripTerminatorSuffix：去掉尾部 token 终止符片段。 */
export function stripTerminatorSuffix(source: string): string {
  return source.endsWith(TOKEN_TERMINATOR_SRC) ? source.slice(0, -TOKEN_TERMINATOR_SRC.length) : source;
}

/**
 * `OXt` → compileDisplayRules：显示脱敏规则（低置信度用原始 source；
 * 高置信度加边界断言，displayRun 变体再加游程前瞻/后顾）。
 */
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

/**
 * `vA` → compileRules：模式表 → 编译规则；global=true 时全部加 g 标志。
 * run 字段非空的模式（anthropic-oauth-token）编译为带游程边界断言的变体，
 * prefilter 改用去终止符源串重新编译。
 */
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

// ---------------------------------------------------------------------------
// 规则适用判定与显示 label 映射（源 74136-74159 + 72926）
// ---------------------------------------------------------------------------

/** `yq` → shouldApplyRule：规则是否适用于当前文本（redactOnly 与 prefilter 判定）。 */
export function shouldApplyRule(rule: CompiledSecretRule, includeRedactOnly: boolean, text: string): boolean {
  return (includeRedactOnly || rule.redactOnly !== true) && (rule.prefilter === undefined || rule.prefilter.test(text));
}

/** `GXt` → DISPLAY_ACRONYMS：scan() 显示 label 的缩写映射。 */
export const DISPLAY_ACRONYMS: Record<string, string> = {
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

/** `iFe` → capitalizeFirst：首字母大写（源 72926，相邻字符串工具模块的最小副本）。 */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// 保持与源相同的声明集合：显式引用以避免潜在的未使用告警。
void SENSITIVE_GAP_RE;
void VALUE_TERMINATOR_RE;
