/**
 * CLI 内嵌流式脱敏器（CLI 存储层第二份脱敏引擎 —— 引擎类与单例）。
 *
 * 来源：vendor/bundle.pretty.js 74025-74159（内嵌 CLI bundle 的密钥脱敏引擎收尾段）。
 * 本文件覆盖：流式脱敏器类 `AFe`（源 74027-74114：规则懒编译 + ≤512 字符 LRU 结果缓存，
 * 供 CLI 调试日志 `emit` 等流式写入路径对逐行/逐块文本脱敏使用）、单例 `FXt` 与入口
 * `$Xt`（源 74115-74118）、显示脱敏回调 `jXt`（源 74123-74127）、若干按源逐字保留的
 * 未使用正则（源 74119-74135）。
 *
 * 与外层扩展侧 src/redaction/redactionEngine.ts 的关系（两份独立拷贝）：
 * - 外层版的同构类为 `Lse` → SecretRedactionEngine（源 6767-6930）；本类的每个方法体
 *   与之逐字同构（含 `scan` 的 label 生成、`redact` 的 LRU 缓存与淘汰策略），仅压缩
 *   符号名不同；本文件不 import 外层实现。
 * - CLI 内嵌引擎仅供 CLI 自身使用（bundle 内唯一消费点：CLI 调试日志 emit，
 *   源 74353 `$Xt(e.trim())`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   MXt  → REDACT_CACHE_MAX_TEXT    （可缓存文本长度上限 512，源 74025）
 *   UXt  → REDACT_CACHE_MAX_ENTRIES （结果缓存条目上限 512，源 74026）
 *   AFe  → CliStreamingRedactor     （流式脱敏器类，源 74027-74114）
 *   FXt  → defaultCliStreamingRedactor（模块级单例，源 74115）
 *   $Xt  → redactCliSecrets         （默认引擎 redact 入口，源 74116）
 *   PQr  → JWT_PATTERN_RE           （JWT 非全局正则；本区间未用，保留，源 74119）
 *   IQr  → JWT_PATTERN_G            （JWT 全局正则；本区间未用，保留，源 74120）
 *   BXt  → DISPLAY_META_CHARS_RE    （显示脱敏拒绝元字符集，源 74121）
 *   HXt  → DISPLAY_PATH_CHARS_RE    （显示脱敏拒绝路径字符集，源 74122）
 *   jXt  → displayRedactReplacer    （显示脱敏 replace 回调，源 74123）
 *   eM   → SCHEME_LEAD_SRC          （scheme 前导捕获组源；未用，保留，源 74128）
 *   zXt  → WEB_SCHEMES_SRC          （网页 scheme 集；未用，保留，源 74129）
 *   TFe  → GIT_SCHEMES_SRC          （git/ssh scheme 集；未用，保留，源 74130）
 *   DQr  → SCHEMEY_PREFIX_RE        （scheme 前缀检测正则；未用，保留，源 74131）
 *   LQr  → SCHEME_COLON_G           （scheme: 全局正则；未用，保留，源 74135）
 */

import {
  capitalizeFirst,
  compileDisplayRules,
  compileRules,
  DISPLAY_ACRONYMS,
  JWT_TOKEN_SRC,
  shouldApplyRule,
  type CompiledDisplayRule,
  type CompiledSecretRule,
  type SecretConfidence,
} from "./cliSecretPatterns";
import {
  applyRedactionRanges,
  collectRedactRanges,
  createTrackedText,
  findPemRanges,
  hasPrivateKeyBlock,
  redactMatchGroup,
  redactPemBlocks,
  replaceTrackedMatches,
  spliceTrackedRanges,
  trackedRedactSpec,
  type TrackedText,
} from "./cliRedactionEngine";

/** 可缓存文本长度上限（源 74025 `MXt` = 512）。 */
const REDACT_CACHE_MAX_TEXT = 512;
/** 结果缓存条目上限（源 74026 `UXt` = 512）。 */
const REDACT_CACHE_MAX_ENTRIES = 512;

/**
 * `AFe` → CliStreamingRedactor：流式脱敏器。
 * 规则懒编译（testRules/redactRules/displayRules）+ ≤512 字符文本的 LRU 结果缓存；
 * `redact` 为主入口（有 URL/赋值区间时走 tracked 文本 + 区间合并路径）。
 */
export class CliStreamingRedactor {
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

  /** `trackedRules`：按置信度对 tracked 文本应用规则（trackedRedactSpec 替换规格）。 */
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

  /** `redactForDisplay`：显示脱敏（高置信度 + 边界变体，displayRedactReplacer 回调）。 */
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

/** `FXt` → defaultCliStreamingRedactor：模块级默认引擎单例。 */
const defaultCliStreamingRedactor = new CliStreamingRedactor();

/** `$Xt` → redactCliSecrets：默认引擎 redact 入口。 */
export function redactCliSecrets(text: string): string {
  return defaultCliStreamingRedactor.redact(text);
}

// ---------------------------------------------------------------------------
// 显示脱敏回调与按源保留的未使用正则（源 74119-74159）
// ---------------------------------------------------------------------------

/** 显示脱敏拒绝元字符集（源 74121 `BXt`）。 */
const DISPLAY_META_CHARS_RE = /[$\x60|;&<>()\s]/;
/** 显示脱敏拒绝路径字符集（源 74122 `HXt`）。 */
const DISPLAY_PATH_CHARS_RE = /[/.@:~*?\\]/;

/** `jXt` → displayRedactReplacer：显示脱敏回调（含元字符/路径字符的值不脱敏）。 */
function displayRedactReplacer(match: string, token: unknown): string {
  const candidate = typeof token === "string" ? token : match;
  if (DISPLAY_META_CHARS_RE.test(candidate) || DISPLAY_PATH_CHARS_RE.test(candidate)) return match;
  return redactMatchGroup(match, token);
}

// 以下为本模块声明但本区间未使用的正则，按源逐字保留（源 74119-74135）。
/** `PQr`：JWT 非全局正则（未用，保留）。 */
const JWT_PATTERN_RE = new RegExp(JWT_TOKEN_SRC);
/** `IQr`：JWT 全局正则（未用，保留）。 */
const JWT_PATTERN_G = new RegExp(JWT_TOKEN_SRC, "g");

/** scheme 前导捕获组源（源 74128 `eM`）。 */
const SCHEME_LEAD_SRC = "(^|[^a-z0-9+.-]|%[0-9a-f]{2})";
/** 网页 scheme 集（源 74129 `zXt`）。 */
const WEB_SCHEMES_SRC = "https?|wss?|ftps?";
/** git/ssh scheme 集（源 74130 `TFe`）。 */
const GIT_SCHEMES_SRC = "ssh\\+git|git\\+ssh|ssh|git";

/** `DQr` → SCHEMEY_PREFIX_RE：scheme 前缀检测正则（未用，保留）。 */
const SCHEMEY_PREFIX_RE = new RegExp(
  `[a-z](?:[a-z0-9+.-]{1,31}:\\/+|:\\/\\/)|(?:https?|ftps?):(?!\\/)|${SCHEME_LEAD_SRC}(?:wss?|file):(?!\\/)|${SCHEME_LEAD_SRC}(?:${GIT_SCHEMES_SRC}):(?!\\/)(?=[^@/?#\\s]*?(?::|%3a))`,
  "i",
);

/** `LQr` → SCHEME_COLON_G：scheme: 全局正则（未用，保留）。 */
const SCHEME_COLON_G = new RegExp(
  `${SCHEME_LEAD_SRC}(?:${WEB_SCHEMES_SRC}):(?!\\/\\/)|${SCHEME_LEAD_SRC}(?:${GIT_SCHEMES_SRC}):(?!\\/\\/)`,
  "gi",
);

// 保持与源相同的声明集合：显式引用以避免潜在的未使用告警。
void JWT_PATTERN_RE;
void JWT_PATTERN_G;
void SCHEMEY_PREFIX_RE;
void SCHEME_COLON_G;
