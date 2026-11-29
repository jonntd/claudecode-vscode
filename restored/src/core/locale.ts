/**
 * locale 代码解析：把用户提供的语言名/locale 字符串归一化为受支持的两位语言码。
 *
 * 来源：vendor/bundle.pretty.js 892-980（函数 nR + 模块 init `doe`/`ji`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   nR   → resolveLocaleCode
 *   $nt  → LOCALE_NAME_TO_CODE（语言本地名/英文名 → 语言码）
 *   uoe  → SUPPORTED_LOCALE_CODES（20 个受支持语言码）
 *   doe  → （模块 init：初始化 $nt/uoe 两个常量，本文件以模块级 const 承载）
 *   ji   → （模块 init：依序调用 d2()/coe()/doe()，即 async-hooks 绑定、Signal、
 *           locale 三个模块的加载副作用；对应 src/core/signals.ts 与本文件，无独立代码）
 */

/**
 * $nt → LOCALE_NAME_TO_CODE：语言名称（英文/本地名，小写匹配）→ 语言码。
 * 键与值均与产物逐字一致。
 */
const LOCALE_NAME_TO_CODE: Record<string, string> = {
  english: "en",
  spanish: "es",
  español: "es",
  espanol: "es",
  french: "fr",
  français: "fr",
  francais: "fr",
  japanese: "ja",
  日本語: "ja",
  german: "de",
  deutsch: "de",
  portuguese: "pt",
  português: "pt",
  portugues: "pt",
  italian: "it",
  italiano: "it",
  korean: "ko",
  한국어: "ko",
  hindi: "hi",
  हिन्दी: "hi",
  हिंदी: "hi",
  indonesian: "id",
  "bahasa indonesia": "id",
  bahasa: "id",
  russian: "ru",
  русский: "ru",
  polish: "pl",
  polski: "pl",
  turkish: "tr",
  türkçe: "tr",
  turkce: "tr",
  dutch: "nl",
  nederlands: "nl",
  ukrainian: "uk",
  українська: "uk",
  greek: "el",
  ελληνικά: "el",
  czech: "cs",
  čeština: "cs",
  cestina: "cs",
  danish: "da",
  dansk: "da",
  swedish: "sv",
  svenska: "sv",
  norwegian: "no",
  norsk: "no",
};

/**
 * uoe → SUPPORTED_LOCALE_CODES：受支持的语言码集合（20 种语言）。
 */
const SUPPORTED_LOCALE_CODES = new Set([
  "en",
  "es",
  "fr",
  "ja",
  "de",
  "pt",
  "it",
  "ko",
  "hi",
  "id",
  "ru",
  "pl",
  "tr",
  "nl",
  "uk",
  "el",
  "cs",
  "da",
  "sv",
  "no",
]);

/** nR → resolveLocaleCode 的返回结构。 */
export interface ResolvedLocale {
  /** 归一化后的语言码；无法识别时为 "en"。 */
  code: string;
  /** 仅在完全无法识别时出现：原始输入。 */
  fellBackFrom?: string;
}

/**
 * nR → resolveLocaleCode：按以下顺序解析：
 * 1. 空/未提供 → { code: "en" }；
 * 2. 小写去空白后整体命中受支持码 → 直接采用；
 * 3. 命中语言名称表 → 采用表值；
 * 4. 取 `-` 前的主子标签命中受支持码 → 采用；
 * 5. 兜底 { code: "en", fellBackFrom: 原始输入 }。
 */
export function resolveLocaleCode(input: string | undefined): ResolvedLocale {
  if (!input) return { code: "en" };
  const normalized = input.toLowerCase().trim();
  if (!normalized) return { code: "en" };
  if (SUPPORTED_LOCALE_CODES.has(normalized)) return { code: normalized };
  const mapped = LOCALE_NAME_TO_CODE[normalized];
  if (mapped) return { code: mapped };
  const primary = normalized.split("-")[0]!;
  if (primary && SUPPORTED_LOCALE_CODES.has(primary)) return { code: primary };
  return { code: "en", fellBackFrom: input };
}
