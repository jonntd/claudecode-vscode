/**
 * 内嵌 CLI bundle —— OTEP span 标签过滤 + 本地化整数解析 + CLAUDE_CONFIG_DIR /
 * 项目目录名 memoize。与扩展侧 src/core/debugLogger.ts 的 span 过滤同族，独立副本。
 *
 * 来源：vendor/bundle.pretty.js 71966-72088（FYt 起于 71985，缓存壳 zUe/tDe/UYt
 * 起于 71966，为完整控制流一并还原）。60013 起为内嵌 CLI 自带 runtime，无 vendor 干扰。
 *
 * 原始压缩符号 → 新命名对照表：
 *   zUe（@71966-71974）→ SpanFilterParseCache
 *   tDe（@71978）      → spanFilterParseCache（模块级单例）
 *   UYt（@71979-71984）→ parseSpanTagFilterCached
 *   FYt（@71985-72000）→ parseSpanTagFilter
 *   $Yt（@72001-72015）→ extractSpanTagsFromErrorString
 *   BYt（@72016-72021）→ tagsMatchFilter
 *   HYt（@72022-72028）→ errorStringMatchesFilter
 *   jYt（@72029）      → EXPONENTIAL_NUMBER_RE
 *   zYt（@72029）      → GROUPED_INTEGER_RE
 *   GYt（@72031）      → DIGIT_GROUP_SEPARATOR_RE
 *   WUe（@72030-72039）→ tryParseLocalizedInteger
 *   KUe（@72040-72043）→ parseIntegerLikeEnvValue
 *   sT（@72044-72046） → readClaudeConfigDirEnv
 *   qUe（@72047-72052）→ readTrimmedEnvValue
 *   VUe（@72053-72055）→ readEnvFlag（er → isTruthyEnvValue，与 src/core/envBooleans.ts
 *                        的 xt（@844-861）同语义，借扩展侧副本）
 *   YUe（@72056-72066）→ createKeyedMemo（Ma → markTaggedValue，见 sidecarRegistry）
 *   fm（@72067）       → claudeConfigDir（memoize：env 或 ~/.claude，NFC 归一化）
 *   ZUe（@72068-72070）→ activeClaudeConfigDirOrNull（d7 → isDisklessBackendActive）
 *   WYt（@72071-72074）→ isClaudeConfigDirPath
 *   XUe（@72075-72077）→ readProjectDirNameEnv
 *   KYt（@72078）      → PROJECT_DIR_NAME_PATTERN
 *   qYt（@72079）      → WINDOWS_RESERVED_NAME_RE
 *   JUe（@72080-72083）→ sanitizeProjectDirName
 *   VYt（@72084-72086）→ projectDirNameMemoKey
 *   YYt（@72087）      → projectDirName（memoize）
 *
 * 依赖（均为既有还原文件，非本区间同族模块）：
 *   Ma（@69273）→ markTaggedValue  （src/cli-runtime/sidecarRegistry.ts）
 *   er（@66894）→ isTruthyEnvValue （src/core/envBooleans.ts，同语义副本）
 *   d7（@70152）→ isDisklessBackendActive（src/cli-runtime/projectSessionState.ts）
 *   u_（@60026）→ node:path；GUe（@60025）→ node:os
 */

import * as nodeOs from "node:os";
import * as nodePath from "node:path";

import { isTruthyEnvValue } from "../core/envBooleans";
import { markTaggedValue } from "./sidecarRegistry";
import { isDisklessBackendActive } from "./projectSessionState";

/* ------------------------------------------------------------------ */
/* SpanTagFilter 解析（zUe / tDe / UYt / FYt，@71966-72000）             */
/* ------------------------------------------------------------------ */

/** 解析产物：include/exclude 均为小写标签；isExclusive 标记纯排除模式。 */
export interface SpanTagFilter {
  include: string[];
  exclude: string[];
  isExclusive: boolean;
}

/** zUe → SpanFilterParseCache：spec → filter 的解析结果缓存。 */
export class SpanFilterParseCache {
  parsed = new Map<string, SpanTagFilter | null>();

  lookup(spec: string): SpanTagFilter | null | undefined {
    return this.parsed.get(spec);
  }

  remember(spec: string, filter: SpanTagFilter | null): void {
    this.parsed.set(spec, filter);
  }

  reset(): void {
    this.parsed.clear();
  }
}

/** tDe → spanFilterParseCache：模块级解析缓存单例。 */
const spanFilterParseCache = new SpanFilterParseCache();

/**
 * UYt → parseSpanTagFilterCached：带缓存的过滤器解析。
 * 首次未命中时解析并写入缓存（含 null 结果）。
 */
export function parseSpanTagFilterCached(spec: string): SpanTagFilter | null {
  const cached = spanFilterParseCache.lookup(spec);
  if (cached !== undefined) return cached;
  const parsed = parseSpanTagFilter(spec);
  spanFilterParseCache.remember(spec, parsed);
  return parsed;
}

/**
 * FYt → parseSpanTagFilter：解析逗号分隔的 include/exclude 标签串。
 * 空串 → null；同时出现 "!" 前缀与非 "!" 项（混合模式）→ null；
 * 纯 "!" 前缀 → 排除模式（include 空）；纯无前缀 → 包含模式（exclude 空）。
 */
export function parseSpanTagFilter(spec: string): SpanTagFilter | null {
  if (!spec || spec.trim() === "") return null;
  const parts = spec
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const hasExclusions = parts.some((part) => part.startsWith("!"));
  const hasInclusions = parts.some((part) => !part.startsWith("!"));
  if (hasExclusions && hasInclusions) return null;
  const tags = parts.map((part) => part.replace(/^!/, "").toLowerCase());
  return { include: hasExclusions ? [] : tags, exclude: hasExclusions ? tags : [], isExclusive: hasExclusions };
}

/* ------------------------------------------------------------------ */
/* 错误串标签提取与匹配（$Yt / BYt / HYt，@72001-72028）                 */
/* ------------------------------------------------------------------ */

/**
 * $Yt → extractSpanTagsFromErrorString：从报错串提取 span 标签。
 * - "MCP server \"X\"" 前缀 → "mcp" + 小写服务器名；否则 "XXX:" 前缀 → 小写前缀；
 * - "[YYY]" 前缀 → 小写方括号内容；
 * - 含 "1p event:"（大小写不敏感）→ "1p"；
 * - ":tag type/mode/status/event:" 形态 → 30 字符内且无空格的 tag。
 * 返回去重后的标签集。
 */
export function extractSpanTagsFromErrorString(message: string): string[] {
  const tags: string[] = [];
  const mcpMatch = message.match(/^MCP server ["']([^"']+)["']/);
  if (mcpMatch && mcpMatch[1]) {
    tags.push("mcp");
    tags.push(mcpMatch[1].toLowerCase());
  } else {
    const prefixMatch = message.match(/^([^:[]+):/);
    if (prefixMatch && prefixMatch[1]) tags.push(prefixMatch[1].trim().toLowerCase());
  }
  const bracketMatch = message.match(/^\[([^\]]+)]/);
  if (bracketMatch && bracketMatch[1]) tags.push(bracketMatch[1].trim().toLowerCase());
  if (message.toLowerCase().includes("1p event:")) tags.push("1p");
  const kvMatch = message.match(/:\s*([^:]+?)(?:\s+(?:type|mode|status|event))?:/);
  if (kvMatch && kvMatch[1]) {
    const tag = kvMatch[1].trim().toLowerCase();
    if (tag.length < 30 && !tag.includes(" ")) tags.push(tag);
  }
  return Array.from(new Set(tags));
}

/** BYt → tagsMatchFilter：标签集对过滤器求值。无过滤器 → true；空标签集 → false。 */
export function tagsMatchFilter(tags: string[], filter: SpanTagFilter | null): boolean {
  if (!filter) return true;
  if (tags.length === 0) return false;
  if (filter.isExclusive) return !tags.some((tag) => filter.exclude.includes(tag));
  return tags.some((tag) => filter.include.includes(tag));
}

/** HYt → errorStringMatchesFilter：提取标签后求值。无过滤器 → true。 */
export function errorStringMatchesFilter(message: string, filter: SpanTagFilter | null): boolean {
  if (!filter) return true;
  const tags = extractSpanTagsFromErrorString(message);
  return tagsMatchFilter(tags, filter);
}

/* ------------------------------------------------------------------ */
/* 本地化整数解析（jYt / zYt / GYt / WUe / KUe，@72029-72043）           */
/* ------------------------------------------------------------------ */

/** jYt → EXPONENTIAL_NUMBER_RE：科学计数法数字。 */
const EXPONENTIAL_NUMBER_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)[eE][+-]?\d+$/;
/** zYt → GROUPED_INTEGER_RE：千位分组（_, \u00A0, \u202F, 空格，分隔符须一致）。 */
const GROUPED_INTEGER_RE = /^[+-]?\d{1,3}([_,\u00A0\u202F ])\d{3}(?:\1\d{3})*$/;
/** GYt → DIGIT_GROUP_SEPARATOR_RE：分组分隔符。 */
const DIGIT_GROUP_SEPARATOR_RE = /[_,\u00A0\u202F ]/g;

/**
 * WUe → tryParseLocalizedInteger：宽松解析 32 字符内的整数。
 * 科学计数法 → Number（非整数 → NaN）；分组形式 → 去分隔符后 parseInt；
 * 其余/超长 → undefined。
 */
export function tryParseLocalizedInteger(text: string): number | undefined {
  if (text.length <= 32) {
    if (EXPONENTIAL_NUMBER_RE.test(text)) {
      const parsed = Number(text);
      return Number.isInteger(parsed) ? parsed : NaN;
    }
    if (GROUPED_INTEGER_RE.test(text)) return parseInt(text.replace(DIGIT_GROUP_SEPARATOR_RE, ""), 10);
  }
  return undefined;
}

/** KUe → parseIntegerLikeEnvValue：trim 后走 tryParseLocalizedInteger，兜底 parseInt。 */
export function parseIntegerLikeEnvValue(value: unknown): number {
  const text = String(value).trim();
  return tryParseLocalizedInteger(text) ?? parseInt(text, 10);
}

/* ------------------------------------------------------------------ */
/* 环境读取与配置目录 memoize（sT…YYt，@72044-72087）                    */
/* ------------------------------------------------------------------ */

/** sT → readClaudeConfigDirEnv：原始读取 CLAUDE_CONFIG_DIR（可能为 undefined/空串）。 */
export function readClaudeConfigDirEnv(): string | undefined {
  return process.env.CLAUDE_CONFIG_DIR;
}

/**
 * qUe → readTrimmedEnvValue：读取 env 并 trim；undefined 原样返回；trim 后为空 → undefined。
 * CLAUDE_CONFIG_DIR 走专用读取器。
 */
export function readTrimmedEnvValue(name: string): string | undefined {
  const raw = name === "CLAUDE_CONFIG_DIR" ? readClaudeConfigDirEnv() : process.env[name];
  if (raw === undefined) return;
  const trimmed = String(raw).trim();
  return trimmed ? trimmed : undefined;
}

/** VUe → readEnvFlag：env 值真值解析（er → isTruthyEnvValue，见头注）。 */
export function readEnvFlag(name: string): boolean {
  return isTruthyEnvValue(process.env[name]);
}

/**
 * YUe → createKeyedMemo：按键 memoize。
 * keyOf() 求缓存键；未命中才执行 create()。返回函数附带 .cache
 * （经 Ma → markTaggedValue 标记，第二参数为清理回调，产物中被丢弃）。
 */
export function createKeyedMemo<R>(
  create: () => R,
  keyOf: () => string | undefined,
): (() => R) & { cache: Map<string | undefined, { value: R }> } {
  const cache = markTaggedValue(new Map<string | undefined, { value: R }>(), (memo) => {
    memo.clear();
  });
  function memoized(): R {
    const key = keyOf();
    const hit = cache.get(key);
    if (hit) return hit.value;
    const value = create();
    cache.set(key, { value });
    return value;
  }
  return Object.assign(memoized, { cache });
}

/**
 * fm → claudeConfigDir：配置目录 memoize（键 = CLAUDE_CONFIG_DIR 原值）。
 * env 未设 → os.homedir()/.claude；结果 NFC 归一化。
 */
export const claudeConfigDir = createKeyedMemo(
  () => (readClaudeConfigDirEnv() ?? nodePath.join(nodeOs.homedir(), ".claude")).normalize("NFC"),
  readClaudeConfigDirEnv,
);

/** ZUe → activeClaudeConfigDirOrNull：diskless 后端（d7）激活时无配置目录 → null。 */
export function activeClaudeConfigDirOrNull(): string | null {
  return isDisklessBackendActive() ? null : claudeConfigDir();
}

/** WYt → isClaudeConfigDirPath：任一方为 null 时按恒等比较，否则按 resolve 后比较。 */
export function isClaudeConfigDirPath(path: string | null): boolean {
  const active = activeClaudeConfigDirOrNull();
  return active === null || path === null ? active === path : nodePath.resolve(active) === nodePath.resolve(path);
}

/** XUe → readProjectDirNameEnv：原始读取 CLAUDE_CODE_PROJECT_DIR_NAME。 */
export function readProjectDirNameEnv(): string | undefined {
  return process.env.CLAUDE_CODE_PROJECT_DIR_NAME;
}

/** KYt → PROJECT_DIR_NAME_PATTERN：项目目录名白名单（1-64 位字母数字下划线连字符）。 */
const PROJECT_DIR_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
/** qYt → WINDOWS_RESERVED_NAME_RE：Windows 保留设备名（con/prn/aux/nul/com[0-9]/lpt[0-9]）。 */
const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

/** JUe → sanitizeProjectDirName：空/不合规/保留名 → undefined。 */
export function sanitizeProjectDirName(name: string | undefined): string | undefined {
  if (!name || !PROJECT_DIR_NAME_PATTERN.test(name) || WINDOWS_RESERVED_NAME_RE.test(name)) return;
  return name;
}

/** VYt → projectDirNameMemoKey：diskless 标志 + 配置目录 env + 目录名 env 的组合键。 */
function projectDirNameMemoKey(): string {
  return `${isDisklessBackendActive()}\x00${readClaudeConfigDirEnv() ?? ""}\x00${readProjectDirNameEnv() ?? ""}`;
}

/**
 * YYt → projectDirName：项目目录名 memoize。
 * 仅当配置目录 env 已设或处于 diskless 模式时采用 CLAUDE_CODE_PROJECT_DIR_NAME
 * （经 sanitizeProjectDirName）；否则 undefined。
 */
export const projectDirName = createKeyedMemo(
  () => (readClaudeConfigDirEnv() || isDisklessBackendActive() ? sanitizeProjectDirName(readProjectDirNameEnv()) : undefined),
  projectDirNameMemoKey,
);
