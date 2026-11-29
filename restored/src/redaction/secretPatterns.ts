/**
 * 密钥脱敏 — 密钥模式表与共享正则片段。
 *
 * 来源：vendor/bundle.pretty.js 6576-7467（脱敏模块 `fse` + `Jp`）中的模式表部分；
 * 其中零宽注入器 `vw` 与零宽字符类 `Ew`/`hR`/`Sy` 定义于相邻模块（源 6021-6101，
 * 属"网络信息提取"批次 5910-6576），此处按原字符串逐字保留最小副本以保持可独立编译。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Ew   → ZERO_WIDTH_ESCAPED          （零宽/不可见字符转义类，源 6074）
 *   hR   → ARABIC_NUMBER_SIGNS_ESCAPED （阿拉伯数字符号转义类，源 6075）
 *   Sy   → INJECTABLE_GAP              （`[${Ew}${hR}\\ufeff]*`，源 6076）
 *   vw   → injectZeroWidth             （向逐字正则注入零宽类容忍，源 6021）
 *   Cse  → SENSITIVE_KEYWORD_RE        （敏感关键字正则 api[_-]?key|secret|...，源 7237）
 *   Cy   → SENSITIVE_GAP_CLASS         （`[\\s\\u0085${Ew}]`，源 7250）
 *   Oh   → AUTH_SCHEME_PREFIX          （Bearer|Basic 前缀片段，源 7251）
 *   mse  → VALUE_CHUNK_SRC             （赋值 value 主体片段，源 7174）
 *   hse  → VALUE_END_GUARD_SRC         （value 边界负向断言，源 7175）
 *   wR   → ESCAPED_LINE_BREAKS_SRC     （\\n\\r\\x0b... 转义换行类，源 7176）
 *   Xp   → GAP_CLASS_SRC               （`[\\s\\u0085]`，源 7177）
 *   sot  → ESCAPED_QUOTED_RUN_SRC      （反斜杠转义引号串片段，源 7183）
 *   gse  → ESCAPED_VALUE_CHUNK_SRC     （转义场景 value 主体片段，源 7184）
 *   AR   → ASSIGN_VALUE_SRC            （赋值 value 完整片段，源 7185）
 *   Qa   → GITLAB_TOKEN_RUN            （GitLab token 字符游程 `[\w=-]`，源 7188）
 *   Xl   → GITLAB_TOKEN_TAIL_SRC       （`Qa{20,}(?:\.[0-9a-z]{9})?`，源 7189）
 *   dot  → KEY_TAIL_SRC                （key 尾部 `[\w.-]{0,256}`，源 7190）
 *   xse  → VALUE_GAP_SRC               （`Xp*(?!Xp)`，源 7191）
 *   BH   → SENSITIVE_KEY_SRC           （敏感 key 片段 `Cse + dot`，源 7192）
 *   Ase  → CLOUD_ENV_KEY_SRC           （AWS|GOOGLE|GCP|GCLOUD|AZURE_ 片段，源 7193）
 *   NH   → SENSITIVE_ASSIGN_SRC        （敏感赋值完整片段，源 7194）
 *   MH   → CLOUD_ASSIGN_SRC            （云厂商 env 赋值片段，源 7195）
 *   Tse  → ESCAPED_QUOTE_RE            （/\\["']/，源 7196）
 *   kse  → ESCAPED_ASSIGN_SRC          （转义赋值完整片段，源 7197）
 *   Zp   → ASSIGN_KEY_CANDIDATE_SRC    （赋值 key 候选片段，源 7198）
 *   pot  → NEXT_ASSIGN_KEY_SRC         （plain 下一 key 粘性正则源，源 7199）
 *   fot  → NEXT_ASSIGN_KEY_ESCAPED_SRC （escaped 下一 key 粘性正则源，源 7200）
 *   Rse  → MASKED_TAIL_SRC             （`[REDACTED]` 后尾随片段，源 7201）
 *   xw   → JWT_WORD_CLASS_SRC          （`[A-Za-z0-9_-]`，源 7202）
 *   UH   → JWT_SEGMENT_SRC             （JWT 段 `xw{10}xw*`，源 7203）
 *   _se  → JWT_TAIL_SRC                （`.UH.UH`，源 7204）
 *   HH   → JWT_TOKEN_SRC               （JWT 完整匹配源，源 7205）
 *   $H   → TOKEN_TERMINATOR_SRC        （token 终止符 `[\x60'"\s;]|\\[nr]|$`，源 7207）
 *   IH   → TOKEN_END_GUARD_SRC         （token 右边界前瞻，源 7208）
 *   yse  → TOKEN_START_GUARD_SRC       （token 左边界后顾，源 7209）
 *   Ose  → SECRET_PATTERNS             （65 条密钥模式表，源 7264-7432）
 *
 * 模式对象形状：{ id, source, confidence, flags?, prefilter?, redactOnly?, run?, displayRun? }，
 * 所有 id / source 原文与源文件逐字一致。
 */

// ---------------------------------------------------------------------------
// 零宽注入（跨边界最小副本：源 6021-6023 / 6074-6076，Ja 模块）
// ---------------------------------------------------------------------------

/** 零宽与不可见字符的转义序列类（源 6074 `Ew`）。 */
export const ZERO_WIDTH_ESCAPED =
  String.raw`\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\uffa0\ufff0-\ufffb\uDC00-\uDFFF\uDB40-\uDB43`;

/** 阿拉伯数字符号（源 6075 `hR`）。 */
export const ARABIC_NUMBER_SIGNS_ESCAPED = String.raw`\u0600-\u0605\u06dd\u070f\u0890\u0891\u08e2`;

/** 可插入任意位置的零宽间隙类（源 6076 `Sy`）。 */
export const INJECTABLE_GAP = `[${ZERO_WIDTH_ESCAPED}${ARABIC_NUMBER_SIGNS_ESCAPED}\\ufeff]*`;

/**
 * `vw` → injectZeroWidth：在字母/右括号之后（下一个字符为字母/左括号/左方括号时）
 * 注入零宽间隙类；并把 `[_-]?` 替换为容忍零宽注入的形式。
 * 用于让关键字正则匹配被零宽字符打散的文本。
 */
export function injectZeroWidth(source: string): string {
  return source
    .replace(/([a-z)])(?=[a-z(\[])/gi, `$1${INJECTABLE_GAP}`)
    .replace(/\[_-\]\?/g, `(?:[_-]${INJECTABLE_GAP})?`);
}

// ---------------------------------------------------------------------------
// 共享正则字符串片段（源 7235-7263）
// ---------------------------------------------------------------------------

/** 敏感关键字正则（源 7237 `Cse`）：api[_-]?key|secret|token|password|... （经零宽注入）。 */
export const SENSITIVE_KEYWORD_RE = new RegExp(
  injectZeroWidth(
    String.raw`api[_-]?key|secret|token|password|passwd|credential|bearer|authorization|auth[_-]?header|memory[_-]?request[_-]?mac|cookie|session[_-]?(?:id|key)|connection[_-]?string|(?:private|ssh|encryption|signing|access|deploy|master|license)[_-]?key|client[_-]?secret`,
  ),
  "i",
);

/** 敏感场景空白类（源 7250 `Cy`）。 */
export const SENSITIVE_GAP_CLASS = `[\\s\\u0085${ZERO_WIDTH_ESCAPED}]`;

/** Bearer|Basic 认证 scheme 前缀片段（源 7251 `Oh`）。 */
export const AUTH_SCHEME_PREFIX = `(?:${injectZeroWidth("Bearer|Basic")})[${ZERO_WIDTH_ESCAPED}]*[\\s\\u0085]+`;

/** 赋值 value 主体片段（源 7174 `mse`）。 */
export const VALUE_CHUNK_SRC = "[^\\s\\u0085,;&}\\])]+";

/** value 边界负向断言（源 7175 `hse`）。 */
export const VALUE_END_GUARD_SRC = "(?![\\w\\[({$/+=~!@%^?\\\\-])";

/** 转义换行类（源 7176 `wR`）。 */
export const ESCAPED_LINE_BREAKS_SRC = "\\n\\r\\x0b\\x0c\\u0085\\u2028\\u2029";

/** 空白间隙类（源 7177 `Xp`）。 */
export const GAP_CLASS_SRC = "[\\s\\u0085]";

/** 反斜杠转义引号串片段（源 7183 `sot`）。 */
export const ESCAPED_QUOTED_RUN_SRC = `\\\\+(?:"[^"${ESCAPED_LINE_BREAKS_SRC}]*(?<!\\\\)(?=\\\\+")|'[^'${ESCAPED_LINE_BREAKS_SRC}]*(?<!\\\\)(?=\\\\+'))`;

/** 转义场景 value 主体片段（源 7184 `gse`）。 */
export const ESCAPED_VALUE_CHUNK_SRC = `[^\\s\\u0085,;&})"'\\\\]+`;

/** 赋值 value 完整片段（源 7185 `AR`）。 */
export const ASSIGN_VALUE_SRC =
  `"[^"${ESCAPED_LINE_BREAKS_SRC}]*"|'[^'${ESCAPED_LINE_BREAKS_SRC}]*'|"[^"]*"${VALUE_END_GUARD_SRC}|'[^']*'${VALUE_END_GUARD_SRC}|` +
  `[^\\s-]{0,4}\\[REDACTED\\]['"\`]?|${AUTH_SCHEME_PREFIX}(?:\\[REDACTED\\]|${VALUE_CHUNK_SRC})|${VALUE_CHUNK_SRC}`;

/** GitLab token 字符游程（源 7188 `Qa`）。 */
export const GITLAB_TOKEN_RUN = "[\\w=-]";

/** GitLab token 尾部（源 7189 `Xl`）。 */
export const GITLAB_TOKEN_TAIL_SRC = `${GITLAB_TOKEN_RUN}{20,}(?:\\.[0-9a-z]{9})?`;

/** key 尾部片段（源 7190 `dot`）。 */
export const KEY_TAIL_SRC = "[\\w.-]{0,256}(?![\\w.-])";

/** value 前间隙（源 7191 `xse`）。 */
export const VALUE_GAP_SRC = `${GAP_CLASS_SRC}*(?!${GAP_CLASS_SRC})`;

/** 敏感 key 片段（源 7192 `BH`）。 */
export const SENSITIVE_KEY_SRC = `(?:${SENSITIVE_KEYWORD_RE.source})${KEY_TAIL_SRC}`;

/** 云厂商 env key 片段（源 7259 `Ase`）。 */
export const CLOUD_ENV_KEY_SRC = `\\b(?:${injectZeroWidth("AWS|GOOGLE|GCP|GCLOUD|AZURE")})${INJECTABLE_GAP}_\\w+`;

/** 敏感赋值完整片段（源 7194 `NH`，捕获组 1 为 value）。 */
export const SENSITIVE_ASSIGN_SRC = `${SENSITIVE_KEY_SRC}(?:${INJECTABLE_GAP}["'])?${SENSITIVE_GAP_CLASS}*[=:]${VALUE_GAP_SRC}(${ASSIGN_VALUE_SRC})`;

/** 云厂商 env 赋值片段（源 7195 `MH`，捕获组 1 为 value）。 */
export const CLOUD_ASSIGN_SRC = `${CLOUD_ENV_KEY_SRC}${SENSITIVE_GAP_CLASS}*[=:]${GAP_CLASS_SRC}*(${ASSIGN_VALUE_SRC})`;

/** 转义引号检测正则（源 7196 `Tse`）。 */
export const ESCAPED_QUOTE_RE = /\\["']/;

/** 转义赋值完整片段（源 7197 `kse`，捕获组 1 为 value）。 */
export const ESCAPED_ASSIGN_SRC = `${SENSITIVE_KEY_SRC}${INJECTABLE_GAP}\\\\+["']${SENSITIVE_GAP_CLASS}*[=:]${VALUE_GAP_SRC}(${ESCAPED_QUOTED_RUN_SRC}|${AUTH_SCHEME_PREFIX}${ESCAPED_VALUE_CHUNK_SRC}|${ESCAPED_VALUE_CHUNK_SRC}|\\\\+["'][^\\s\\u0085,;&})"'\\\\]*)`;

/** 赋值 key 候选片段（源 7198 `Zp`）。 */
export const ASSIGN_KEY_CANDIDATE_SRC = `[^\\s\\u0085,;&}\\])"']{0,64}?(?:${SENSITIVE_KEY_SRC}|${CLOUD_ENV_KEY_SRC})`;

/** plain 下一 key 粘性正则源（源 7199 `pot`）。 */
export const NEXT_ASSIGN_KEY_SRC = `(?:${AUTH_SCHEME_PREFIX})?(?:[{[(]{0,8}(?:"${ASSIGN_KEY_CANDIDATE_SRC}"|'${ASSIGN_KEY_CANDIDATE_SRC}')|${ASSIGN_KEY_CANDIDATE_SRC})${SENSITIVE_GAP_CLASS}*[=:]`;

/** escaped 下一 key 粘性正则源（源 7200 `fot`）。 */
export const NEXT_ASSIGN_KEY_ESCAPED_SRC = `(?:${AUTH_SCHEME_PREFIX})?(?:[{[(]{0,8}(?:"${ASSIGN_KEY_CANDIDATE_SRC}"|'${ASSIGN_KEY_CANDIDATE_SRC}'|\\\\+"${ASSIGN_KEY_CANDIDATE_SRC}\\\\+"|\\\\+'${ASSIGN_KEY_CANDIDATE_SRC}\\\\+')|${ASSIGN_KEY_CANDIDATE_SRC})${SENSITIVE_GAP_CLASS}*[=:]`;

/** `[REDACTED]` 后尾随片段（源 7201 `Rse`）。 */
export const MASKED_TAIL_SRC = "\\][^\\s\"'>}|,;&`)\\]]*";

/** JWT 字符类（源 7202 `xw`）。 */
export const JWT_WORD_CLASS_SRC = "[A-Za-z0-9_-]";

/** JWT 段（源 7203 `UH`）。 */
export const JWT_SEGMENT_SRC = `${JWT_WORD_CLASS_SRC}{10}${JWT_WORD_CLASS_SRC}*`;

/** JWT 双段尾部（源 7204 `_se`）。 */
export const JWT_TAIL_SRC = `\\.${JWT_SEGMENT_SRC}\\.${JWT_SEGMENT_SRC}`;

/** JWT 完整匹配源（源 7269 `HH`，捕获组 1 为 token）。 */
export const JWT_TOKEN_SRC = `(?<!${JWT_WORD_CLASS_SRC})(?=${JWT_WORD_CLASS_SRC}+${JWT_TAIL_SRC})(?:${JWT_WORD_CLASS_SRC}*?-)??(eyJ${JWT_SEGMENT_SRC}${JWT_TAIL_SRC})`;

/** token 终止符（源 7207 `$H`）。 */
export const TOKEN_TERMINATOR_SRC = `(?:[\\x60'"\\s;]|\\\\[nr]|$)`;

/** token 右边界前瞻（源 7208 `IH`）。 */
export const TOKEN_END_GUARD_SRC = "(?=[^a-zA-Z0-9_\\-+=]|$)";

/** token 左边界后顾（源 7209 `yse`）。 */
export const TOKEN_START_GUARD_SRC = "(?<![a-zA-Z0-9_\\-])";

// ---------------------------------------------------------------------------
// 模式表（源 7264-7432 `Ose`，65 条，id/source/confidence 逐字一致）
// ---------------------------------------------------------------------------

/** 密钥置信度。 */
export type SecretConfidence = "low" | "high";

/** 单条密钥模式定义（对应源中 Ose 数组元素）。 */
export interface SecretPatternDef {
  /** 模式 id（可观察字符串，与源逐字一致）。 */
  id: string;
  /** 正则源串（可为模板插值片段）。 */
  source: string;
  /** 置信度：high 直接作为 token 脱敏；low 仅在上下文/赋值场景脱敏。 */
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
 * `Ose` → SECRET_PATTERNS：65 条密钥模式表。
 * 顺序与源一致；来源行号见各条注释。
 */
export const SECRET_PATTERNS: SecretPatternDef[] = [
  // 源 7266-7271
  {
    id: "url-userinfo",
    source: `:\\/\\/((["'])[^/@\\s]*\\2(?=@)|(?:[^/@\\s"'|,;&\`]+(?=@))|[^/@\\s"'|,;&\`]*["'|,;&\`][^/@\\s]*@)@?`,
    confidence: "low",
  },
  // 源 7272-7276
  {
    id: "gcp-service-account",
    source: "\\b([a-z0-9-]{1,64}@[a-z0-9-]+\\.iam\\.gserviceaccount\\.com)\\b",
    flags: "i",
    confidence: "low",
  },
  // 源 7282
  { id: "loose-anthropic-key", source: "\\b(sk-ant-?[\\w-]{10,})", confidence: "low" },
  // 源 7283
  { id: "http-auth-scheme", source: `\\b${AUTH_SCHEME_PREFIX}([A-Za-z0-9+/=._~-]{20,})`, flags: "i", confidence: "low" },
  // 源 7284
  { id: "loose-jwt", prefilter: /eyJ/, source: JWT_TOKEN_SRC, confidence: "low" },
  // 源 7285
  { id: "sensitive-assign", source: SENSITIVE_ASSIGN_SRC, flags: "i", confidence: "low" },
  // 源 7286
  { id: "cloud-env-var", source: CLOUD_ASSIGN_SRC, flags: "i", confidence: "low" },
  // 源 7287-7293
  {
    id: "url-userinfo-tail",
    source:
      ":\\/\\/(\\[REDACTED\\](?!@|%40[^\\s\"'>}|,;&`)\\]@/]*(?:[\\s\"'>}|,;&`)\\]/]|$))[^\\s\"'>}|,;&`)\\]]*?(?=[\\s\"'>}|,;&`)\\]]|:\\/\\/|$))",
    confidence: "low",
  },
  // 源 7294-7298
  {
    id: "url-userinfo-later-at",
    source: ":\\/\\/(\\[REDACTED\\]@(?:[^\\s:/?#\"'>}|,;&`)\\]]|:(?!\\/\\/)){0,256})(?=@|%40)",
    confidence: "low",
  },
  // 源 7299-7303
  {
    id: "url-userinfo-encoded",
    source:
      ":\\/\\/((?:\\[REDACTED\\]@)?(?:(?:[^/?#@\\s\"',;&<>|)\\]{}`[]*[\"'`<>{}[\\]][^/?#@\\s,;&|{}\"'`<>[\\]()]*(?=%40))|[^/?#@\\s\"',;&<>|)\\]}`[]+(?=%40)|(?=[^/?#@\\s\"',;&<>|)\\]}`[]*?(?:%|:[^/?#@\\s\"',;&<>|)\\]}`[]))[^/?#@\\s\"',;&<>|)\\]}`[]+(?=\\[REDACTED\\])))",
    confidence: "low",
  },
  // 源 7304
  { id: "masked-value-rest", source: `\\[REDACTED\\](${MASKED_TAIL_SRC})`, confidence: "low" },
  // 源 7305-7311
  {
    id: "anthropic-signed-key-rest",
    redactOnly: true,
    prefilter: /\[REDACTED\]\.eyJ/,
    source: "\\[REDACTED\\]\\.(eyJ[\\w-]+\\.[\\w-]+)",
    confidence: "low",
  },
  // 源 7312
  { id: "sensitive-assign-escaped", redactOnly: true, prefilter: ESCAPED_QUOTE_RE, source: ESCAPED_ASSIGN_SRC, flags: "i", confidence: "low" },
  // 源 7313
  { id: "aws-access-token", source: "\\b((?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16})\\b", confidence: "high" },
  // 源 7314
  { id: "gcp-api-key", source: "\\b(AIza[\\w-]{35})(?![\\w-])", confidence: "high" },
  // 源 7315
  { id: "google-oauth-client-secret", source: "\\bGOCSPX-[\\w-]{28}(?![\\w-])", confidence: "high" },
  // 源 7316-7320
  {
    id: "azure-ad-client-secret",
    source: `(?:^|[\\\\'"\\x60\\s>=:(,)])([a-zA-Z0-9_~.]{3}\\dQ~[a-zA-Z0-9_~.-]{31,34})(?:$|[\\\\'"\\x60\\s<),])`,
    confidence: "high",
  },
  // 源 7321
  { id: "digitalocean-pat", source: `\\b(dop_v1_[a-f0-9]{64})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 7322-7327
  {
    id: "digitalocean-access-token",
    source: `\\b(doo_v1_[a-f0-9]{64})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7328-7332
  {
    id: "anthropic-api-key",
    source: `\\b(sk[-]ant[-]api03-[a-zA-Z0-9_\\-]{93}AA)(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7333-7337
  {
    id: "anthropic-admin-api-key",
    source: `\\b(sk-ant-admin01-[a-zA-Z0-9_\\-]{93}AA)(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7338-7342
  {
    id: "anthropic-oauth-token",
    source: `\\b(sk-ant-(?:oat|ort)\\d{2}-[\\w-]{20,})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    run: "[\\w-]",
    confidence: "high",
  },
  // 源 7343
  { id: "openai-api-key", source: "sk-[A-Za-z0-9_-]{8,200}T3BlbkFJ[A-Za-z0-9_-]{8,200}", confidence: "high" },
  // 源 7344
  { id: "openai-legacy-api-key", source: "\\bsk-[a-zA-Z0-9]{48}(?![a-zA-Z0-9])", confidence: "high" },
  // 源 7345-7349
  {
    id: "huggingface-access-token",
    source: `\\b(hf_[a-zA-Z]{34})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7350
  { id: "supabase-secret-key", source: "\\bsb_secret_[A-Za-z0-9_-]{20,}", confidence: "high" },
  // 源 7351
  { id: "supabase-access-token", source: "\\bsbp_[a-z0-9]{40,}", confidence: "high" },
  // 源 7352
  { id: "github-pat", source: "ghp_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 7353
  { id: "github-fine-grained-pat", source: "github_pat_\\w{82}", confidence: "high" },
  // 源 7354
  { id: "github-app-token", source: "(?:ghu|ghs)_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 7355
  { id: "github-oauth", source: "gho_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 7356
  { id: "github-refresh-token", source: "ghr_[0-9a-zA-Z]{36}", confidence: "high" },
  // 源 7357-7367（GitLab 系列，Xl/Qa 插值）
  { id: "gitlab-pat", source: `glpat-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-deploy-token", source: `gldt-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-runner-authentication-token", source: `glrt-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-oauth-app-secret", source: `gloas-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-pipeline-trigger-token", source: `glptt-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-kubernetes-agent-token", source: `glagent-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-incoming-mail-token", source: `glimt-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-scim-oauth-token", source: `glsoat-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-ci-build-token", source: `glcbt-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-feed-token", source: `glft-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  { id: "gitlab-feature-flag-client-token", source: `glffct-${GITLAB_TOKEN_TAIL_SRC}`, displayRun: GITLAB_TOKEN_RUN, confidence: "high" },
  // 源 7368
  { id: "slack-bot-token", source: "xoxb-[0-9]{10,13}-[0-9]{10,13}[a-zA-Z0-9-]*", confidence: "high" },
  // 源 7369
  { id: "slack-user-token", source: "xox[a-z](?:-[0-9]{10,13}){3}-[a-zA-Z0-9-]{28,34}", confidence: "high" },
  // 源 7370
  { id: "slack-rotation-token", source: "xoxe(?:\\.xox[a-z])?-[0-9]-[A-Za-z0-9-]{28,}", confidence: "high" },
  // 源 7371
  { id: "slack-app-token", source: "xapp-\\d-[A-Z0-9]+-\\d+-[a-z0-9]+", flags: "i", confidence: "high" },
  // 源 7372
  { id: "slack-workflow-token", source: "\\bxwfp-[a-zA-Z0-9-]{20,}", confidence: "high" },
  // 源 7373-7378
  {
    id: "slack-webhook-url",
    source: "(?:https?://)?hooks\\.slack\\.com/(?:services|workflows|triggers)/[A-Za-z0-9+/_-]{40,}",
    flags: "i",
    confidence: "high",
  },
  // 源 7379
  { id: "twilio-api-key", source: "SK[0-9a-fA-F]{32}", confidence: "high" },
  // 源 7380-7384
  {
    id: "sendgrid-api-token",
    source: `\\b(SG\\.[a-zA-Z0-9=_\\-.]{66})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7385
  { id: "npm-access-token", source: `\\b(npm_[a-zA-Z0-9]{36})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 7386
  { id: "pypi-upload-token", source: "pypi-AgEIcHlwaS5vcmc[\\w-]{50,1000}", confidence: "high" },
  // 源 7387-7392
  {
    id: "databricks-api-token",
    source: `\\b(dapi[a-f0-9]{32}(?:-\\d)?)(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7393-7396
  {
    id: "hashicorp-tf-api-token",
    source: "[a-zA-Z0-9]{14}\\.atlasv1\\.[a-zA-Z0-9\\-_=]{60,70}",
    confidence: "high",
  },
  // 源 7397
  { id: "pulumi-api-token", source: `\\b(pul-[a-f0-9]{40})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 7398-7403
  {
    id: "postman-api-token",
    source: `\\b(PMAK-[a-fA-F0-9]{24}-[a-fA-F0-9]{34})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7404-7409
  {
    id: "grafana-api-key",
    source: `\\b(eyJrIjoi[A-Za-z0-9+/]{70,400}={0,3})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7410-7413
  {
    id: "grafana-cloud-api-token",
    source: `\\b(glc_[A-Za-z0-9+/]{32,400}={0,3})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7414-7417
  {
    id: "grafana-service-account-token",
    source: `\\b(glsa_[A-Za-z0-9]{32}_[A-Fa-f0-9]{8})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7418
  { id: "sentry-user-token", source: `\\b(sntryu_[a-f0-9]{64})(?:[\\x60'"\\s;]|\\\\[nr]|$)`, confidence: "high" },
  // 源 7419-7425
  {
    id: "sentry-org-token",
    source:
      "\\bsntrys_eyJpYXQiO[a-zA-Z0-9+/]{10,200}(?:LCJyZWdpb25fdXJs|InJlZ2lvbl91cmwi|cmVnaW9uX3VybCI6)[a-zA-Z0-9+/]{10,200}={0,2}_[a-zA-Z0-9+/]{43}",
    confidence: "high",
  },
  // 源 7426-7429
  {
    id: "stripe-access-token",
    source: `\\b((?:sk|rk)_(?:test|live|prod)_[a-zA-Z0-9]{10,99})(?:[\\x60'"\\s;]|\\\\[nr]|$)`,
    confidence: "high",
  },
  // 源 7430
  { id: "shopify-access-token", source: "shpat_[a-fA-F0-9]{32}", confidence: "high" },
  // 源 7431
  { id: "shopify-shared-secret", source: "shpss_[a-fA-F0-9]{32}", confidence: "high" },
];
