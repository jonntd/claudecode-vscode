/**
 * stringSanitize —— 文本清洗/字符串工具层 + 同区间辅助模块。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [5526-5535]  debug argv 读取上下文  Cie/crt/xie → getDebugArgvReader / debugArgvReaderContext
 *   - [5536-5599]  debug/错误文本过滤     Tie/Aie/kie/urt/drt/prt/Rie/Oie →
 *                  ParsedFilterCache / debugFilterCache / getDebugFilter /
 *                  parseDebugFilterSpec / extractErrorSourceTags / tagsMatchFilter /
 *                  shouldIncludeErrorText
 *   - [5600-5620]  宽松数字解析           gH/_H/yH → parseGroupedNumber / parseLenientNumber
 *   - [5621-5674]  配置目录/环境          hw/Lie/Nie/Mie/Uie/yrt/brt/bH/Qo →
 *                  claudeConfigDirRaw / envStringTrimmed / memoizeByKey /
 *                  configDirOrDisklessNull / projectDirNameEnv / validProjectDirName /
 *                  projectDirNameCacheKey / nodeOptionsIncludes / cachedConfigDir /
 *                  cachedProjectDirName
 *   - [5802-5907]  字符串工具             dR/Cd/_w/ma/vH/Gie/Wie/Crt/by/wo/wH/yw/CH/krt/Yp
 *                  + kn 模块正则（ANSI 剥离、控制字符图形化 ␤␉␛␡␛、grapheme 感知截断）
 *   - [5926-5944]  激进不可见字符剥离     xH 模块（Ort/qie）
 *   - [5945-5952]  组合符串检测           pR 模块（Vie/Dvr/Lvr，≥32 连续组合符）
 *   - [5953-6010]  lookalike 括号映射     AH 模块（Drt ≈50 个 </> 变体 + 双重/中文变体）
 *   - [6011-6017]  lookalike 正则         TH 模块（Bvr/Hvr）
 *
 * 原始压缩符号 → 新命名对照：
 *   Cie  → getDebugArgvReader        crt  → debugArgvReaderContext
 *   Tie  → ParsedFilterCache         Aie  → debugFilterCache
 *   kie  → getDebugFilter            urt  → parseDebugFilterSpec
 *   drt  → extractErrorSourceTags    prt  → tagsMatchFilter
 *   Rie  → shouldIncludeErrorText    Oie/xie/Qo/yH/kn/xH/pR/AH/TH/fR → 模块装配（并入本文件顶层）
 *   gH   → parseGroupedNumber        _H   → parseLenientNumber
 *   frt  → EXP_NUMBER_PATTERN        mrt  → GROUPED_DIGITS_PATTERN
 *   hrt  → GROUP_SEPARATORS_GLOBAL
 *   hw   → claudeConfigDirRaw        Lie  → envStringTrimmed
 *   Nie  → memoizeByKey              Mie  → configDirOrDisklessNull
 *   Uie  → projectDirNameEnv         yrt  → validProjectDirName
 *   brt  → projectDirNameCacheKey    bH   → nodeOptionsIncludes
 *   Die  → os（node:os）             gw   → path（node:path）
 *   Ms   → cachedConfigDir           Fie  → cachedProjectDirName
 *   grt  → PROJECT_DIR_NAME_PATTERN  _rt  → RESERVED_WINDOWS_NAME_PATTERN
 *   aR   → isDisklessBackendActive（launchOptions 已还原，import 复用）
 *   dR   → capitalizeFirst           Cd   → pluralize
 *   _w   → truncateCodePoints        ma   → truncateHeadUtf16
 *   vH   → truncateTailUtf16         Gie  → truncateMiddle
 *   Wie  → normalizeUtf16            Crt  → normalizeUtf16Chunked
 *   by   → stripLoneSurrogates       wo   → cutAtFirst
 *   wH   → trimTrailingChars         yw   → collapseWhitespace
 *   CH   → stripAnsiAndControl       krt  → visualizeControlChars
 *   Yp   → visualizeWhitespace
 *   xrt  → LONE_SURROGATE_GLOBAL     zie  → isWellFormedString
 *   kvr  → toWellFormedString        Kie  → C0_C1_CONTROLS_GLOBAL
 *   Art  → LINE_BREAKS_GLOBAL        Rvr  → C0_C1_OR_LINE_BREAK
 *   Trt  → ANSI_ESCAPE_GLOBAL
 *   Ort  → keepPairedSurrogates      qie  → stripInvisibleAggressively
 *   Rrt  → SURROGATE_RUN_GLOBAL      Prt  → INVISIBLE_BLANK_GLOBAL
 *   Irt  → COMBINING_EXTRA_RANGES    Vie  → COMBINING_CHAR_CLASS_SOURCE
 *   Dvr  → COMBINING_RUN_REGEX       Lvr  → COMBINING_CHAR_REGEX
 *   Yie  → BRACKET_LIKE_RANGES       Drt  → LOOKALIKE_BRACKETS
 *   bw   → DOUBLE_LOOKALIKE_BRACKETS Mvr  → CJK_ANGLE_LOOKALIKE_BRACKETS
 *   Zie  → GREATER_LOOKALIKES        Bvr  → BRACKET_LIKE_REGEX
 *   Hvr  → LOOKALIKE_BRACKET_GLOBAL
 *   Ds/Wp（区间外 @238-241）→ resettable-singleton 注册在本构建为恒等/no-op，按恒等展开
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 过滤串语法：逗号分隔 tag，"!" 前缀 = 排除（全排他或全包含，混合 → null）
 *   - 错误文本 tag 提取：`^MCP server "…"|"…"` → ["mcp", name]；`^前缀:`；`^[…]`；
 *     "1p event:" → "1p"；`:\s*…(?:\s+(?:type|mode|status|event))?:`（<30 且无空格）
 *   - 控制字符图形化：ESC→"␛"、DEL→"␡"、C0→U+2400 段、其余 Cc/Cf/Default_Ignorable
 *     → "\\u{XXXX}" 大写十六进制；换行→"␤"、制表→"␉"
 *   - ANSI 剥离正则 Trt（CSI/OSC 全形）；C0/C1 剥离 Kie=/[\x00-\x08\x0E-\x1F\x7F-\x9F]/g
 *   - lookalike 括号映射表（46 项 + 双重 ≪≫ 等 12 项 + 《》）
 *   - 数字解析：科学计数法 / 分组分隔符（,_\u00A0\u202F 空格）
 *   - 配置目录：CLAUDE_CONFIG_DIR（原样）/ 缺省 ~/.claude（NFC 归一）
 */

import * as os from "os";
import * as path from "path";

import { isDisklessBackendActive } from "./launchOptions";

// ============================================================================
// debug argv 读取上下文（Cie/crt/xie@5526-5535）
// ============================================================================

/** argv 读取器形状（读进程 argv 并可裁剪 -- 之后的透传段）。 */
export type ArgvReader = (argv: string[]) => string[];

/**
 * `crt`（@5532-5534，Ds 恒等展开）：debug argv 读取器持有槽位
 * （原经 Ds 注册 reset；宿主装配层注入读取器，见注入点清单）。
 */
const debugArgvReaderContext: { read: ArgvReader | undefined } = { read: void 0 };

/** `Cie`（@5526-5528）：当前 debug argv 读取器（未注入时为 undefined）。 */
export function getDebugArgvReader(): ArgvReader | undefined {
  return debugArgvReaderContext.read;
}

// ============================================================================
// debug/错误文本过滤（Tie/Aie/kie/urt/drt/prt/Rie/Oie@5536-5599）
// ============================================================================

/** urt 解析出的过滤规格。 */
export interface DebugFilterSpec {
  include: string[];
  exclude: string[];
  isExclusive: boolean;
}

/**
 * `Tie`（@5536-5546）：解析结果缓存（lookup/remember/reset）。
 */
export class ParsedFilterCache<T> {
  parsed = new Map<string, T>();

  lookup(key: string): T | undefined {
    return this.parsed.get(key);
  }

  remember(key: string, value: T): void {
    this.parsed.set(key, value);
  }

  reset(): void {
    this.parsed.clear();
  }
}

/** `Aie`（@5598，Oie 模块）：debug 过滤解析缓存单例。 */
const debugFilterCache = new ParsedFilterCache<DebugFilterSpec | null>();

/**
 * `kie`（@5548-5553）：取（并缓存）过滤串的解析结果。
 */
export function getDebugFilter(spec: string): DebugFilterSpec | null {
  const cached = debugFilterCache.lookup(spec);
  if (cached !== void 0) return cached;
  const parsed = parseDebugFilterSpec(spec);
  debugFilterCache.remember(spec, parsed);
  return parsed;
}

/**
 * `urt`（@5554-5566）：解析过滤串 —— 逗号分隔 tag，"!" 前缀 = 排除；
 * 排他/包含混用 → null；空串 → null。
 */
export function parseDebugFilterSpec(spec: string): DebugFilterSpec | null {
  if (!spec || spec.trim() === "") return null;
  const parts = spec
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const hasExcludes = parts.some((part) => part.startsWith("!"));
  const hasIncludes = parts.some((part) => !part.startsWith("!"));
  if (hasExcludes && hasIncludes) return null;
  const tags = parts.map((part) => part.replace(/^!/, "").toLowerCase());
  return { include: hasExcludes ? [] : tags, exclude: hasExcludes ? tags : [], isExclusive: hasExcludes };
}

/**
 * `drt`（@5567-5584）：从错误文本提取来源 tag（去重）。
 * 可观察字符串逐字：`^MCP server ["']([^"']+)["']`、`^([^:[]+):`、`^\[([^\]]+)]`、
 * "1p event:"、`:\s*([^:]+?)(?:\s+(?:type|mode|status|event))?:`。
 */
export function extractErrorSourceTags(text: string): string[] {
  const tags: string[] = [];
  const mcpMatch = text.match(/^MCP server ["']([^"']+)["']/);
  if (mcpMatch && mcpMatch[1]) {
    tags.push("mcp");
    tags.push(mcpMatch[1].toLowerCase());
  } else {
    const prefixMatch = text.match(/^([^:[]+):/);
    if (prefixMatch && prefixMatch[1]) tags.push(prefixMatch[1].trim().toLowerCase());
  }
  const bracketMatch = text.match(/^\[([^\]]+)]/);
  if (bracketMatch && bracketMatch[1]) tags.push(bracketMatch[1].trim().toLowerCase());
  if (text.toLowerCase().includes("1p event:")) tags.push("1p");
  const colonMatch = text.match(/:\s*([^:]+?)(?:\s+(?:type|mode|status|event))?:/);
  if (colonMatch && colonMatch[1]) {
    const candidate = colonMatch[1].trim().toLowerCase();
    if (candidate.length < 30 && !candidate.includes(" ")) tags.push(candidate);
  }
  return Array.from(new Set(tags));
}

/**
 * `prt`（@5585-5590）：tag 集合对过滤规格的匹配。
 * 无规格 → true；空 tag 集合 → false；排他 → 无一命中排除表；否则命中包含表。
 */
export function tagsMatchFilter(tags: string[], filter: DebugFilterSpec | null): boolean {
  if (!filter) return true;
  if (tags.length === 0) return false;
  if (filter.isExclusive) return !tags.some((tag) => filter.exclude.includes(tag));
  return tags.some((tag) => filter.include.includes(tag));
}

/**
 * `Rie`（@5591-5594）：错误文本是否通过过滤（提取 tag 后匹配）。
 */
export function shouldIncludeErrorText(text: string, filter: DebugFilterSpec | null): boolean {
  if (!filter) return true;
  const tags = extractErrorSourceTags(text);
  return tagsMatchFilter(tags, filter);
}

// ============================================================================
// 宽松数字解析（gH/_H/yH@5600-5620）
// ============================================================================

/** `frt`：科学计数法形式。 */
const EXP_NUMBER_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)[eE][+-]?\d+$/;
/** `mrt`：分组分隔数字（1,234,567）。 */
const GROUPED_DIGITS_PATTERN = /^[+-]?\d{1,3}([_,\u00A0\u202F ])\d{3}(?:\1\d{3})*$/;
/** `hrt`：分组分隔符（全局）。 */
const GROUP_SEPARATORS_GLOBAL = /[_,\u00A0\u202F ]/g;

/**
 * `gH`（@5601-5610）：解析带分组分隔符/科学计数法的数字（≤32 位）。
 * 科学计数法 → Number（非整数返回 NaN）；分组形式 → parseInt 去分隔符；
 * 其余返回 undefined。
 */
export function parseGroupedNumber(text: string): number | undefined {
  if (text.length <= 32) {
    if (EXP_NUMBER_PATTERN.test(text)) {
      const value = Number(text);
      return Number.isInteger(value) ? value : NaN;
    }
    if (GROUPED_DIGITS_PATTERN.test(text)) return parseInt(text.replace(GROUP_SEPARATORS_GLOBAL, ""), 10);
  }
  return;
}

/** `_H`（@5611-5613）：trim 后宽松解析为整数（回退 parseInt）。 */
export function parseLenientNumber(value: unknown): number {
  const text = String(value).trim();
  return parseGroupedNumber(text) ?? parseInt(text, 10);
}

// ============================================================================
// 配置目录/环境（hw/Lie/Nie/Mie/Uie/yrt/brt/bH/Qo@5621-5674）
// ============================================================================

/** `hw`（@5622-5624）：CLAUDE_CONFIG_DIR 原始值（不 trim）。 */
export function claudeConfigDirRaw(): string | undefined {
  return process.env.CLAUDE_CONFIG_DIR;
}

/**
 * `Lie`（@5625-5630）：读取环境变量并 trim；CLAUDE_CONFIG_DIR 特例走 hw()（不 trim）。
 * 空串返回 undefined。
 */
export function envStringTrimmed(name: string): string | undefined {
  const raw = name === "CLAUDE_CONFIG_DIR" ? claudeConfigDirRaw() : process.env[name];
  if (raw === void 0) return;
  const trimmed = String(raw).trim();
  return trimmed ? trimmed : void 0;
}

/**
 * `Nie`（@5631-5641）：按 key 工厂记忆化（key 由 keyOf() 每次现算；
 * 附带 .cache 供测试/失效；原 Map 经 Ds 恒等展开，无 reset 注册）。
 */
export function memoizeByKey<K, V>(
  factory: () => V,
  keyOf: () => K,
): (() => V) & { cache: Map<K, { value: V }> } {
  const cache = new Map<K, { value: V }>();
  function memoized(): V {
    const key = keyOf();
    const hit = cache.get(key);
    if (hit) return hit.value;
    const value = factory();
    cache.set(key, { value });
    return value;
  }
  return Object.assign(memoized, { cache });
}

/**
 * `Mie`（@5642-5644）：配置目录（diskless 会话 → null）。
 */
export function configDirOrDisklessNull(): string | null {
  return isDisklessBackendActive() ? null : cachedConfigDir();
}

/** `Uie`（@5645-5647）：CLAUDE_CODE_PROJECT_DIR_NAME 环境值。 */
export function projectDirNameEnv(): string | undefined {
  return process.env.CLAUDE_CODE_PROJECT_DIR_NAME;
}

/** `grt`：项目目录名白名单（1-64 位 [A-Za-z0-9_-]）。 */
const PROJECT_DIR_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
/** `_rt`：Windows 保留设备名。 */
const RESERVED_WINDOWS_NAME_PATTERN = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

/**
 * `yrt`（@5648-5651）：项目目录名合法性（白名单内且非保留名）。
 */
export function validProjectDirName(name: string | undefined): string | undefined {
  if (!name || !PROJECT_DIR_NAME_PATTERN.test(name) || RESERVED_WINDOWS_NAME_PATTERN.test(name)) return;
  return name;
}

/**
 * `brt`（@5652-5654）：项目目录名缓存键（diskless 标志 \0 配置目录 \0 环境值）。
 */
export function projectDirNameCacheKey(): string {
  return `${isDisklessBackendActive()}\x00${claudeConfigDirRaw() ?? ""}\x00${projectDirNameEnv() ?? ""}`;
}

/** `bH`（@5655-5659）：NODE_OPTIONS 是否包含某选项。 */
export function nodeOptionsIncludes(option: string): boolean {
  const nodeOptions = process.env.NODE_OPTIONS;
  if (!nodeOptions) return false;
  return nodeOptions.split(/\s+/).includes(option);
}

/** `Ms`（@5673）：配置目录记忆化（CLAUDE_CONFIG_DIR 或 ~/.claude，NFC 归一）。 */
const cachedConfigDir = memoizeByKey<string | undefined, string>(
  () => (claudeConfigDirRaw() ?? path.join(os.homedir(), ".claude")).normalize("NFC"),
  claudeConfigDirRaw,
);

/** `Fie`（@5674）：项目目录名记忆化（配置目录或 diskless 时才读取）。 */
const cachedProjectDirName = memoizeByKey<string, string | undefined>(
  () => (claudeConfigDirRaw() || isDisklessBackendActive() ? validProjectDirName(projectDirNameEnv()) : void 0),
  projectDirNameCacheKey,
);

export { cachedConfigDir, cachedProjectDirName };

// ============================================================================
// 字符串工具（dR..Yp + kn@5802-5924）
// ============================================================================

/** `dR`（@5802-5804）：首字母大写。 */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `Cd`（@5805-5807）：单复数（count===1 取单数；复数缺省为单数+s）。 */
export function pluralize(count: number, singular: string, plural: string = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

/**
 * `_w`（@5808-5816）：按 code point 截断（for..of 迭代；达到上限即停）。
 */
export function truncateCodePoints(text: string, maxCodePoints: number): string {
  if (text.length <= maxCodePoints) return text;
  const parts: string[] = [];
  for (const char of text) {
    if (parts.length >= maxCodePoints) break;
    parts.push(char);
  }
  return parts.join("");
}

/**
 * `ma`（@5817-5823）：头部截断至 maxUnits 个 UTF-16 单元；
 * 末尾若是孤立高位代理则去掉，再经 normalizeUtf16 清洗。
 */
export function truncateHeadUtf16(text: string, maxUnits: number): string {
  if (maxUnits <= 0) return "";
  if (text.length <= maxUnits) return text;
  const slice = text.slice(0, maxUnits);
  const last = slice.charCodeAt(maxUnits - 1);
  return normalizeUtf16(last >= 55296 && last <= 56319 ? slice.slice(0, -1) : slice);
}

/**
 * `vH`（@5824-5830）：尾部截断至 maxUnits 个 UTF-16 单元；
 * 开头若是孤立低位代理则去掉，再经 normalizeUtf16 清洗。
 */
export function truncateTailUtf16(text: string, maxUnits: number): string {
  if (maxUnits <= 0) return "";
  if (text.length <= maxUnits) return text;
  const slice = text.slice(-maxUnits);
  const first = slice.charCodeAt(0);
  return normalizeUtf16(first >= 56320 && first <= 57343 ? slice.slice(1) : slice);
}

/**
 * `Gie`（@5831-5836）：中段截断 —— 头 maxHead + 尾 maxTail，中间交给
 * fill(count) 生成省略文本。
 */
export function truncateMiddle(
  text: string,
  maxHead: number,
  maxTail: number,
  fill: (omittedChars: number) => string,
): string {
  if (text.length <= maxHead + maxTail) return text;
  const head = maxHead > 0 ? truncateHeadUtf16(text, maxHead) : "";
  const tail = maxTail > 0 ? truncateTailUtf16(text, maxTail) : "";
  return `${head}${fill(text.length - head.length - tail.length)}${tail}`;
}

/**
 * `Wie`（@5837-5840）：经 Buffer utf16le 往返归一（剔除未配对代理）；
 * 无 Buffer 环境回退 Crt。
 */
export function normalizeUtf16(text: string): string {
  if (typeof Buffer !== "undefined") return Buffer.from(text, "utf16le").toString("utf16le");
  return normalizeUtf16Chunked(text);
}

/** `Crt`（@5841-5850）：8192 单元分块 String.fromCharCode 往返（Buffer 缺席时的等价实现）。 */
export function normalizeUtf16Chunked(text: string): string {
  const chunks: string[] = [];
  for (let start = 0; start < text.length; start += 8192) {
    const end = Math.min(start + 8192, text.length);
    const units = new Uint16Array(end - start);
    for (let index = start; index < end; index++) units[index - start] = text.charCodeAt(index);
    chunks.push(String.fromCharCode(...units));
  }
  return chunks.join("");
}

/** `xrt`：孤立代理（不与配对代理相邻）全局匹配。 */
export const LONE_SURROGATE_GLOBAL = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** `zie`（@5912-5919）：String.prototype.isWellFormed 的可调用绑定（缺席时 undefined）。 */
const isWellFormedString: ((str: string) => boolean) | undefined = (() => {
  const fn = (String.prototype as { isWellFormed?: (this: string) => boolean }).isWellFormed;
  return typeof fn === "function" ? (Function.prototype.call.bind(fn) as (str: string) => boolean) : void 0;
})();

/** `kvr`（@5920-5923）：String.prototype.toWellFormed 的可调用绑定（本区间未使用，保留导出）。 */
export const toWellFormedString: ((str: string) => string) | undefined = (() => {
  const fn = (String.prototype as { toWellFormed?: (this: string) => string }).toWellFormed;
  return typeof fn === "function" ? (Function.prototype.call.bind(fn) as (str: string) => string) : void 0;
})();

/**
 * `by`（@5851-5854）：剔除孤立代理（isWellFormed 可用且已良构时原样返回）。
 */
export function stripLoneSurrogates(text: string): string {
  if (isWellFormedString && isWellFormedString(text)) return text;
  return text.replace(LONE_SURROGATE_GLOBAL, "");
}

/** `wo`（@5855-5858）：在首次出现 separator 处截断（不含 separator）。 */
export function cutAtFirst(text: string, separator: string): string {
  const index = text.indexOf(separator);
  return index === -1 ? text : text.slice(0, index);
}

/** `wH`（@5859-5863）：从尾部剔除 charset 内的字符。 */
export function trimTrailingChars(text: string, charset: string): string {
  let length = text.length;
  while (length > 0 && charset.includes(text[length - 1])) length--;
  return text.slice(0, length);
}

/** `Kie`：C0/C1 控制字符（含 DEL/DEL 段）全局匹配。 */
export const C0_C1_CONTROLS_GLOBAL = /[\x00-\x08\x0E-\x1F\x7F-\x9F]/g;

/** `yw`（@5864-5866）：剔 C0/C1 后折叠空白并 trim。 */
export function collapseWhitespace(text: string): string {
  return text.replace(C0_C1_CONTROLS_GLOBAL, "").replace(/\s+/g, " ").trim();
}

/** `Art`：显式换行类字符（含 \u2028\u2029）。 */
const LINE_BREAKS_GLOBAL = /[\t\n\v\f\r\u2028\u2029]/g;
/** `Rvr`：Kie|Art 合并（无 flags，与原一致）。 */
export const C0_C1_OR_LINE_BREAK = new RegExp(`${C0_C1_CONTROLS_GLOBAL.source}|${LINE_BREAKS_GLOBAL.source}`);
/** `Trt`：ANSI/VT 转义序列（CSI/OSC/短转义）全局匹配。 */
export const ANSI_ESCAPE_GLOBAL =
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*|[a-zA-Z\d]+(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?(?:\u0007|\u001B\u005C|\u009C))|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g;

/**
 * `CH`（@5867-5871）：清洗链 —— 孤立代理剔除 → ANSI 剥离 →
 * Cc/Cf/行分隔符删除。
 */
export function stripAnsiAndControl(text: string): string {
  return stripLoneSurrogates(text)
    .replace(ANSI_ESCAPE_GLOBAL, "")
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "");
}

/**
 * `krt`（@5872-5905）：grapheme 感知控制字符图形化。
 * - Cc/Cf/Default_Ignorable/U+2028/U+2029 逐 grapheme 扫描；
 * - emoji/区域指示符/键帽/标签序列中的 VS16、VS15、U+20E3、ZWJ、标签字符保留；
 * - ESC→"␛"；<32→U+2400 段（␀..␟）；DEL→"␡"；其余→"\\u{XXXX}"（大写十六进制）；
 * - 换行与制表保留原字符（由 Yp 统一替换）。
 */
export function visualizeControlChars(text: string): string {
  const invisible = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
  if (!invisible.test(text)) return text;
  let result = "";
  for (const { segment } of new Intl.Segmenter(void 0, { granularity: "grapheme" }).segment(text)) {
    const isEmojiLike =
      /\p{Extended_Pictographic}|\p{Regional_Indicator}|^[#*0-9]\uFE0F?\u20E3$/u.test(segment);
    const isFlagTagSequence = /^\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{1,6}\u{E007F}$/u.test(segment);
    invisible.lastIndex = 0;
    result += segment.replace(invisible, (matched: string, offset: number) => {
      if (matched === "\n" || matched === "\t") return matched;
      const codePoint = matched.codePointAt(0) ?? 0;
      if (
        isEmojiLike &&
        (matched === "\u{FE0F}" /* ️ 变体选择符-16（原为字面字符） */ ||
          matched === "\u{FE0E}" /* ︎ 变体选择符-15（原为字面字符） */ ||
          matched === "\u{20E3}" /* ⃣ 组合键帽（原为字面字符） */ ||
          (matched === "\u{200D}" && offset + matched.length < segment.length) /* 零宽连接符 */ ||
          (isFlagTagSequence && codePoint >= 917536 && codePoint <= 917631) /* 标签字符 */)
      ) {
        return matched;
      }
      if (codePoint === 27) return "␛";
      if (codePoint < 32) return String.fromCodePoint(9216 + codePoint);
      if (codePoint === 127) return "␡";
      return `\\u{${codePoint.toString(16).toUpperCase()}}`;
    });
  }
  return result;
}

/** `Yp`（@5906-5908）：图形化后把换行替换为 "␤"、制表替换为 "␉"。 */
/**
 * `$a/TX`（@114276-114290）：bidi 控制符转义（U+061C/U+200E/U+200F/U+202A-202E/U+2066-2069）
 * —— 递归走字符串/数组/对象，对象键可选同样处理，控制符替换为 `\uXXXX`（大写十六进制）。
 */
export const BIDI_CONTROLS_GLOBAL = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function escapeBidiControlsDeep(value: unknown, transformKeys = false): unknown {
  const escapeText = (text: string) => text.replace(BIDI_CONTROLS_GLOBAL, (char) => `\\u${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`);
  if (typeof value === "string") return escapeText(value);
  if (Array.isArray(value)) return value.map((entry) => escapeBidiControlsDeep(entry, transformKeys));
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      Object.defineProperty(result, transformKeys ? escapeText(key) : key, {
        value: escapeBidiControlsDeep(entry, transformKeys),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return result;
  }
  return value;
}

export function visualizeWhitespace(text: string): string {
  return visualizeControlChars(text).replace(/\n/g, "␤").replace(/\t/g, "␉");
}

// ============================================================================
// 激进不可见字符剥离（xH@5926-5944）
// ============================================================================

/** `Rrt`：配对代理或单个代理（全局）。 */
const SURROGATE_RUN_GLOBAL = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDBFF]|[\uDC00-\uDFFF]/g;
/** `Prt`：控制/格式/行/段分隔/默认可忽略/盲文空图案 + 非 U+0020 的空格分隔符。 */
export const INVISIBLE_BLANK_GLOBAL =
  /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?!\u0020)\p{Zs}/gu;

/** `Ort`（@5926-5928）：保留配对代理，剔除孤立代理。 */
export function keepPairedSurrogates(text: string): string {
  return text.replace(SURROGATE_RUN_GLOBAL, (matched) => (matched.length === 2 ? matched : ""));
}

/**
 * `qie`（@5929-5938）：迭代剥离（≤64 轮；剥离后不稳定则放弃返回 ""）。
 */
export function stripInvisibleAggressively(text: unknown): string {
  if (typeof text !== "string") return "";
  let current = text;
  for (let round = 0; round < 64; round++) {
    const next = keepPairedSurrogates(current).replace(INVISIBLE_BLANK_GLOBAL, "");
    if (next === current) return next;
    current = next;
  }
  return "";
}

// ============================================================================
// 组合符串检测（pR@5945-5952）
// ============================================================================

/** `Irt`：Mn 之外的补充组合范围（含 UD 增补平面）。 */
const COMBINING_EXTRA_RANGES =
  "\\u05C8\\u05C9\\u1ADE\\u1ADF\\u1AEC-\\u1AF0\\u{10ECB}-\\u{10ECF}\\u{10EF0}-\\u{10EF9}\\u{1D127}\\u{1D128}\\u{1D250}-\\u{1D252}\\u{1D25B}\\u{1D25C}\\u{1D25F}\\u{1D280}\\u{1D281}";

/** `Vie`：组合字符类源（\\p{M} + 半角浊点 + 补充范围）。 */
export const COMBINING_CHAR_CLASS_SOURCE = `[\\p{M}\\uFF9E\\uFF9F${COMBINING_EXTRA_RANGES}]`;

/** `Dvr`：≥32 连续组合字符（检测"组合符炸弹"）。 */
export const COMBINING_RUN_REGEX = new RegExp(`${COMBINING_CHAR_CLASS_SOURCE}{32,}`, "gu");

/** `Lvr`：单个组合字符。 */
export const COMBINING_CHAR_REGEX = new RegExp(COMBINING_CHAR_CLASS_SOURCE, "u");

// ============================================================================
// lookalike 括号映射（AH@5953-6010）
// ============================================================================

/** `Yie`：形似括号的字符区间表。 */
export const BRACKET_LIKE_RANGES = "˹-˼⌌-⌏⌜-⌟⎛-⏌⏜-⏡⸀-⸍⸜⸝─-╿";

/** `Drt`：lookalike 括号 → ASCII 括号映射（46 项，含两个代理对项）。 */
export const LOOKALIKE_BRACKETS = new Map<string, string>([
  ["˂", "<"],
  ["˃", ">"],
  ["ᐳ", ">"],
  ["ᐸ", "<"],
  ["ᚲ", "<"],
  ["‹", "<"],
  ["›", ">"],
  ["≮", "<"],
  ["≯", ">"],
  ["≺", "<"],
  ["≻", ">"],
  ["⊀", "<"],
  ["⊁", ">"],
  ["⋖", "<"],
  ["⋗", ">"],
  ["〈", "<"],
  ["〉", ">"],
  ["❬", "<"],
  ["❭", ">"],
  ["❮", "<"],
  ["❯", ">"],
  ["❰", "<"],
  ["❱", ">"],
  ["⟨", "<"],
  ["⟩", ">"],
  ["⦑", "<"],
  ["⦒", ">"],
  ["⦓", "<"],
  ["⦔", ">"],
  ["⧼", "<"],
  ["⧽", ">"],
  ["⩹", "<"],
  ["⩺", ">"],
  ["⪦", "<"],
  ["⪧", ">"],
  ["〈", "<"],
  ["〉", ">"],
  ["︿", "<"],
  ["﹀", ">"],
  ["﹤", "<"],
  ["﹥", ">"],
  ["＜", "<"],
  ["＞", ">"],
  ["\uD81B\uDF3F", ">"],
  ["\uD834\uDE36", "<"],
  ["\uD834\uDE37", ">"],
]);

/** `bw`：Drt + 双重角括号（≪⋘⪡⫷⟪︽ → "<"；≫⋙⪢⫸⟫︾ → ">"）。 */
export const DOUBLE_LOOKALIKE_BRACKETS = new Map<string, string>([
  ...LOOKALIKE_BRACKETS,
  ...Array.from("≪⋘⪡⫷⟪︽", (char) => [char, "<"] as const),
  ...Array.from("≫⋙⪢⫸⟫︾", (char) => [char, ">"] as const),
]);

/** `Mvr`：bw + 中文双角括号（《》）。 */
export const CJK_ANGLE_LOOKALIKE_BRACKETS = new Map<string, string>([
  ...DOUBLE_LOOKALIKE_BRACKETS,
  ["《", "<"],
  ["》", ">"],
]);

/** `Zie`：映射为 ">" 的双重变体集合（模板串与原逐字一致）。 */
export const GREATER_LOOKALIKES = new Set(`⦒⦔⩺⪧${"≫⋙⪢⫸⟫︾"}`);

// ============================================================================
// lookalike 正则（TH@6011-6017）
// ============================================================================

/** `Bvr`：形似括号字符或非 ASCII 的数学/修饰/符号。 */
export const BRACKET_LIKE_REGEX = new RegExp(
  `[${BRACKET_LIKE_RANGES}]|(?![\\x00-\\x7f])[\\p{Sm}\\p{Sk}\\p{So}]`,
  "gu",
);

/** `Hvr`：bw 全部键合成的字符类。 */
export const LOOKALIKE_BRACKET_GLOBAL = new RegExp(
  `[${[...DOUBLE_LOOKALIKE_BRACKETS.keys()].join("")}]`,
  "gu",
);
