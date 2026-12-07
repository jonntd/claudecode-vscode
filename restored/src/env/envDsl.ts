/**
 * env 值解析器 DSL（il 模块）：str/rawStr/bool/triBool/int(min,max)/names/enum。
 *
 * 来源：vendor/bundle.pretty.js 16281-16484
 *   - [16281-16290]  ff → shellQuoteJoin（同模块前段，shell 引号拼接）
 *   - [16291-16293]  ng → makeEnvParser
 *   - [16294-16297]  eht → parseTrimmedNonEmpty
 *   - [16298-16300]  tht → envValueToString
 *   - [16301-16304]  U_e → serializeEnvValue
 *   - [16305-16317]  F_e → makeIntParser
 *   - [16318-16339]  il 模块装配（nht/rht/oht/iht/sht 常量 + g 对象）
 *   - 依赖：xt/Za（src/core/envBooleans）、gH/_H（src/core/stringSanitize 的
 *          parseGroupedNumber/parseLenientNumber）、Qo/yH 模块 init。
 *
 * 原始压缩符号 → 新命名对照表：
 *   ff   → shellQuoteJoin
 *   ng   → makeEnvParser
 *   eht  → parseTrimmedNonEmpty
 *   tht  → envValueToString
 *   U_e  → serializeEnvValue
 *   F_e  → makeIntParser
 *   nht  → STR_PARSER           （ng(eht)）
 *   rht  → RAW_STR_PARSER       （ng(恒等)）
 *   oht  → BOOL_PARSER          （ng(xt)）
 *   iht  → TRI_BOOL_PARSER      （ng(xt/Za 三态)）
 *   sht  → DEFAULT_INT_PARSER   （F_e()）
 *   g    → envDsl（导出对象；消费方按 bundle 习惯命名 g）
 *   xt   → isTruthyEnvValue（src/core/envBooleans）
 *   Za   → isFalsyEnvValue（src/core/envBooleans）
 *   gH   → parseGroupedNumber（src/core/stringSanitize）
 *   _H   → parseLenientNumber（src/core/stringSanitize）
 */

import { isFalsyEnvValue, isTruthyEnvValue } from "../core/envBooleans";
import { parseGroupedNumber, parseLenientNumber } from "../core/stringSanitize";

/**
 * ff（@16281-16290）：POSIX shell 单引号拼接。
 * 空串 → ''；安全字符集 [A-Za-z0-9_./:=@+,-] 原样；其余单引号包裹并把 '
 * 替换为 '"'"'。
 */
export function shellQuoteJoin(args: readonly unknown[]): string {
  return args
    .map((arg) => {
      const text = String(arg);
      if (text === "") return "''";
      if (/^[A-Za-z0-9_./:=@+,-]+$/.test(text)) return text;
      return "'" + text.replaceAll("'", `'"'"'`) + "'";
    })
    .join(" ");
}

/** 解析器统一形态：parse(raw) 将原始 env 值（string | undefined）解析为 T | undefined。 */
export interface EnvValueParser<T> {
  parse(raw: string | undefined): T | undefined;
}

/** tht（@16298-16300）：undefined 透传，其余 String()。 */
function envValueToString(value: string | undefined): string | undefined {
  return value === undefined ? undefined : String(value);
}

/** ng（@16291-16293）：包装原始解析函数为 { parse }。 */
function makeEnvParser<T>(parseValue: (raw: string | undefined) => T | undefined): EnvValueParser<T> {
  return { parse: (raw) => parseValue(envValueToString(raw)) };
}

/** eht（@16294-16297）：trim 后非空才返回（返回 trimmed 值）。 */
function parseTrimmedNonEmpty(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

/** U_e（@16301-16304）：序列化回 shell/env 形态：boolean → "1"/"0"。 */
export function serializeEnvValue(value: string | boolean | number): string {
  if (typeof value === "boolean") return value ? "1" : "0";
  return String(value);
}

/** F_e 的选项（bundle 中仅 min/max/digitsOnly/wholeValue 四键）。 */
export interface IntParserOptions {
  min?: number;
  max?: number;
  digitsOnly?: boolean;
  wholeValue?: boolean;
}

/**
 * F_e（@16305-16317）：整数解析器工厂。
 * digitsOnly：仅允许 [+-]?\d+（否则 undefined）；
 * wholeValue：非纯数字时须能经 gH（分组数字）解析（否则 undefined）；
 * 之后经 _H 宽松取整，非有限数/min/max 越界均 undefined。
 */
function makeIntParser(options?: IntParserOptions): EnvValueParser<number> {
  return makeEnvParser((raw) => {
    if (raw === undefined) return;
    if (options?.digitsOnly && !/^[+-]?\d+$/.test(raw.trim())) return;
    if (options?.wholeValue && !/^[+-]?\d+$/.test(raw.trim()) && parseGroupedNumber(raw.trim()) === undefined) return;
    const parsed = parseLenientNumber(raw);
    if (!Number.isFinite(parsed)) return;
    if (options?.min !== undefined && parsed < options.min) return;
    if (options?.max !== undefined && parsed > options.max) return;
    return parsed;
  });
}

// ============================================================================
// il 模块装配（@16318-16339）：常量解析器 + g 对象
// ============================================================================

/** nht（@16326）：str 解析器。 */
const STR_PARSER = makeEnvParser(parseTrimmedNonEmpty);

/** rht（@16327）：rawStr 解析器（原样透传，含空串）。 */
const RAW_STR_PARSER = makeEnvParser<string>((raw) => raw);

/** oht（@16328）：bool 解析器（xt；未设置解析为 false）。 */
const BOOL_PARSER = makeEnvParser<boolean>((raw) => isTruthyEnvValue(raw));

/** iht（@16329-16333）：triBool 解析器（xt→true，Za→false，其余 undefined）。 */
const TRI_BOOL_PARSER = makeEnvParser<boolean>((raw) => {
  if (isTruthyEnvValue(raw)) return true;
  if (isFalsyEnvValue(raw)) return false;
  return;
});

/** sht（@16334）：默认 int 解析器（无选项）。 */
const DEFAULT_INT_PARSER = makeIntParser();

/** envDsl（g，@16320-16338）：env 值解析器 DSL 入口。 */
export const envDsl = {
  /** str：trim 后非空字符串。 */
  str: (): EnvValueParser<string> => STR_PARSER,
  /** rawStr：原始字符串（未设置仍为 undefined）。 */
  rawStr: (): EnvValueParser<string> => RAW_STR_PARSER,
  /** bool：xt 语义（未设置 → false）。 */
  bool: (): EnvValueParser<boolean> => BOOL_PARSER,
  /** triBool：三态（未设置/无法识别 → undefined）。 */
  triBool: (): EnvValueParser<boolean> => TRI_BOOL_PARSER,
  /** int：整数解析，可带 min/max/digitsOnly/wholeValue。 */
  int: (options?: IntParserOptions): EnvValueParser<number> => (options ? makeIntParser(options) : DEFAULT_INT_PARSER),
  /** names：逗号分隔名称集合（去空白、去重、至多 maxCount 个），空集 → undefined。 */
  names: (maxCount: number): EnvValueParser<readonly string[]> =>
    makeEnvParser((raw) => {
      if (maxCount <= 0) return undefined;
      const collected = new Set<string>();
      for (const part of raw?.split(",") ?? []) {
        const name = part.trim();
        if (name.length > 0) collected.add(name);
        if (collected.size === maxCount) break;
      }
      return collected.size > 0 ? Object.freeze([...collected]) : undefined;
    }),
  /** enum：限定枚举值（trim 后须在 allowed 内）。 */
  enum: (allowed: readonly string[]): EnvValueParser<string> =>
    makeEnvParser((raw) => (raw !== undefined && allowed.includes(raw.trim()) ? raw.trim() : undefined)),
};
