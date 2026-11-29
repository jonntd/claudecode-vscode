/**
 * gitConfigIni —— git config INI 文件的纯解析层（原始模块 `pL`）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [28650-28652]  dL（containsNul）
 *   - [28653-28655]  N6（readConfigValues，收集数组）
 *   - [28656-28658]  vke（readConfigValuesWithDefault，缺键时 yield 默认值）
 *   - [28659-28679]  wke（迭代器本体：逐行 trim、注释跳过、节匹配、键匹配）
 *   - [28680-28692]  t5t（parseKeyLine：键名字符集 + "=" 前后空白）
 *   - [28693-28741]  n5t（parseValue：引号切换、反斜杠转义、#/; 截断）
 *   - [28742-28746]  r5t（trimTrailingWhitespace）
 *   - [28747-28751]  o5t（sectionMatches）
 *   - [28752-28789]  i5t（parseSectionHeader：节名小写 + 引号子节，含 \\ 与 \" 转义）
 *   - [28790-28793]  s5t（isConfigKeyChar）
 *   - [28794-28799]  e5t（BARE_KEY_LINE_RE = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:[#;].*)?$/）
 *   - [28800-28802]  pL 模块 init
 *
 * 依赖注入说明：纯函数，无外部依赖。
 *
 * 原始压缩符号 → 新命名对照表：
 *   dL  → containsNul               N6   → readConfigValues
 *   vke → readConfigValuesWithDefault
 *   wke → iterateConfigValues       t5t  → parseKeyLine
 *   n5t → parseValue                r5t  → trimTrailingWhitespace
 *   o5t → sectionMatches            i5t  → parseSectionHeader
 *   s5t → isConfigKeyChar           e5t  → BARE_KEY_LINE_RE
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 注释行：'#' 或 ';' 开头（trim 后）跳过
 *   - 节头：`[name]`（name 小写比较）或 `[name "subsection"]`（子节大小写敏感，
 *     支持 `\\` 与 `\"` 转义；缺少闭合引号/`]` 视为解析失败 → 沿用上一节）
 *   - 键行：`key = value`，键名仅 [A-Za-z0-9-]（s5t），小写比较；
 *     值中引号成对切换，带引号时 `\n`/`\t`/`\b`/`\"`/`\\`/`\x` 转义生效，
 *     不带引号时仅 `\\` 转义且行尾空白被 r5t 去除；`#`/`;` 在引号外截断
 *   - 值为 null 语义：源以 `value: string`（t5t 返回 { key, value }）表达；
 *     git 的无值布尔键不在本层处理
 *   - e5t（裸键行正则）由 vke 的缺省分支消费：`key`（无 `=`）命中时
 *     yield 传入的默认值
 */

/** `dL`（@28650-28652）：文本是否含 NUL（不可安全解析）。 */
export function containsNul(text: string): boolean {
  return text.includes("\x00");
}

/** `N6`（@28653-28655）：读取某节某键的全部值（数组收集）。 */
export function readConfigValues(
  content: string,
  section: string,
  subsection: string | null,
  key: string,
): string[] {
  return [...iterateConfigValues(content, section, subsection, key)];
}

/** `vke`（@28656-28658）：同上，但键缺失（或以裸键行存在）时 yield 默认值。 */
export function readConfigValuesWithDefault(
  content: string,
  section: string,
  subsection: string | null,
  key: string,
  defaultValue: string,
): string[] {
  return [...iterateConfigValues(content, section, subsection, key, defaultValue)];
}

/** `wke`（@28659-28679）：逐行扫描，yield 匹配 section/subsection/key 的值。 */
function* iterateConfigValues(
  content: string,
  section: string,
  subsection: string | null,
  key: string,
  defaultValue?: string,
): Generator<string> {
  let lines = content.split("\n");
  let sectionLower = section.toLowerCase();
  let keyLower = key.toLowerCase();
  let inSection = false;
  for (let line of lines) {
    let trimmed = line.trim();
    if (trimmed.length === 0 || trimmed[0] === "#" || trimmed[0] === ";") continue;
    if (trimmed[0] === "[") {
      inSection = sectionMatches(trimmed, sectionLower, subsection);
      continue;
    }
    if (!inSection) continue;
    let parsed = parseKeyLine(trimmed);
    if (parsed && parsed.key.toLowerCase() === keyLower) yield parsed.value;
    else if (
      defaultValue !== void 0 &&
      BARE_KEY_LINE_RE.exec(trimmed)?.[1]?.toLowerCase() === keyLower
    )
      yield defaultValue;
  }
}

/** `t5t`（@28680-28692）：解析 `key = value` 行；不匹配返回 null。 */
function parseKeyLine(line: string): { key: string; value: string } | null {
  let keyEnd = 0;
  while (keyEnd < line.length && isConfigKeyChar(line[keyEnd])) keyEnd++;
  if (keyEnd === 0) return null;
  let key = line.slice(0, keyEnd);
  while (keyEnd < line.length && (line[keyEnd] === " " || line[keyEnd] === "\t")) keyEnd++;
  if (keyEnd >= line.length || line[keyEnd] !== "=") return null;
  keyEnd++;
  while (keyEnd < line.length && (line[keyEnd] === " " || line[keyEnd] === "\t")) keyEnd++;
  let value = parseValue(line, keyEnd);
  return { key, value };
}

/** `n5t`（@28693-28741）：解析值 —— 引号切换 + 反斜杠转义 + 引号外 #/; 截断。 */
function parseValue(line: string, start: number): string {
  let value = "";
  let inQuotes = false;
  let index = start;
  while (index < line.length) {
    let char = line[index];
    if (!inQuotes && (char === "#" || char === ";")) break;
    if (char === '"') {
      inQuotes = !inQuotes;
      index++;
      continue;
    }
    if (char === "\\" && index + 1 < line.length) {
      let next = line[index + 1];
      if (inQuotes) {
        switch (next) {
          case "n":
            value += "\n";
            break;
          case "t":
            value += "\t";
            break;
          case "b":
            value += "\b";
            break;
          case '"':
            value += '"';
            break;
          case "\\":
            value += "\\";
            break;
          default:
            value += next;
            break;
        }
        index += 2;
        continue;
      }
      if (next === "\\") {
        value += "\\";
        index += 2;
        continue;
      }
    }
    value += char;
    index++;
  }
  if (!inQuotes) value = trimTrailingWhitespace(value);
  return value;
}

/** `r5t`（@28742-28746）：去除尾部空格/制表符。 */
function trimTrailingWhitespace(text: string): string {
  let end = text.length;
  while (end > 0 && (text[end - 1] === " " || text[end - 1] === "\t")) end--;
  return text.slice(0, end);
}

/** `o5t`（@28747-28751）：节头是否匹配目标节/子节。 */
function sectionMatches(line: string, sectionLower: string, subsection: string | null): boolean {
  let parsed = parseSectionHeader(line);
  return parsed !== null && parsed.sectionLower === sectionLower && parsed.subsection === subsection;
}

/** `i5t`（@28752-28789）：解析节头；返回小写节名与（可能为 null 的）子节。 */
function parseSectionHeader(line: string): { sectionLower: string; subsection: string | null } | null {
  let index = 1;
  while (index < line.length && line[index] !== "]" && line[index] !== " " && line[index] !== "\t" && line[index] !== '"')
    index++;
  let sectionLower = line.slice(1, index).toLowerCase();
  if (index < line.length && line[index] === "]") return { sectionLower, subsection: null };
  while (index < line.length && (line[index] === " " || line[index] === "\t")) index++;
  if (index >= line.length || line[index] !== '"') return null;
  index++;
  let subsection = "";
  while (index < line.length && line[index] !== '"') {
    if (line[index] === "\\" && index + 1 < line.length) {
      let next = line[index + 1];
      if (next === "\\" || next === '"') {
        subsection += next;
        index += 2;
        continue;
      }
      subsection += next;
      index += 2;
      continue;
    }
    subsection += line[index];
    index++;
  }
  if (index >= line.length || line[index] !== '"') return null;
  index++;
  if (index >= line.length || line[index] !== "]") return null;
  return { sectionLower, subsection };
}

/** `s5t`（@28790-28793）：配置键名字符判定。 */
function isConfigKeyChar(char: string): boolean {
  return (
    (char >= "a" && char <= "z") ||
    (char >= "A" && char <= "Z") ||
    (char >= "0" && char <= "9") ||
    char === "-"
  );
}

/** `e5t`（@28795）：裸键行（无 `=`，可带注释）—— vke 缺省值分支消费。 */
const BARE_KEY_LINE_RE = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:[#;].*)?$/;
