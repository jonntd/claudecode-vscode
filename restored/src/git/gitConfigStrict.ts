/**
 * gitConfigStrict —— git config INI 严格行走器（扩展侧，与 CLI 侧简化版
 * `pL`@28650-28802 为 bundle 内两份独立实现）+ core.worktree 抽取 + git 布尔解析
 * （原始符号: bundle.pretty.js 56847-57031）。
 *
 * 与 CLI 简化版的差异：
 *   - 回调式逐行走读（header/entry/malformed），支持畸形检测上抛
 *   - 值支持跨行续行（行尾 `\` 续到下一行）、`\n/\t/\b` 等转义、NUL 截断
 *   - 节头支持 `[name]` 与 `[name "subsection"]`（后者含 `\\` 与 `\"` 转义）
 *   - `Vke`：抽取 core.worktree，任何可疑形态（NUL/\r/\t/续行/超 4096/
 *     以 ~ %(: :( 开头）→ null（保守拒绝）
 *
 * 命名对照：
 *   Wke→walkConfigLines      I5t→parseConfigHeader     D5t→parseConfigValueContinued
 *   q6→skipInlineWhitespace  Kke→isAsciiAlpha          qke→isConfigKeyChar
 *   L5t→MAX_WORKTREE_LENGTH  Vke→extractCoreWorktree   Yke→DEV_NULL_NON_REPO
 *   N5t→TRUTHY_WORDS         V6→isGitTruthy            Y6→WORKTREE_ASSIGNMENT_RE
 */

// ---------------------------------------------------------------------------
// 基础字符判定（原始 q6/Kke/qke）
// ---------------------------------------------------------------------------

/** `q6`：跳过行内空白（空格/制表/\r） */
function skipInlineWhitespace(line: string, start: number): number {
  let index = start;
  while (index < line.length && (line[index] === " " || line[index] === "\t" || line[index] === "\r")) index++;
  return index;
}

/** `Kke`：ASCII 字母 */
function isAsciiAlpha(char: string): boolean {
  return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z");
}

/** `qke`：键名字符（字母/数字/连字符） */
function isConfigKeyChar(char: string): boolean {
  return isAsciiAlpha(char) || (char >= "0" && char <= "9") || char === "-";
}

// ---------------------------------------------------------------------------
// 节头解析（原始 I5t）
// ---------------------------------------------------------------------------

export interface ConfigSectionHeader {
  /** 节名（已小写） */
  name: string;
  /** 是否带引号子节 */
  quoted: boolean;
  /** 引号子节内容（含 `\\`/`\"` 转义还原） */
  subsection?: string;
  /** 行内结束位置（`]` 之后） */
  end: number;
}

/** `I5t`：解析 `[name]` / `[name "subsection"]`（失败返回 null） */
export function parseConfigHeader(line: string, start: number): ConfigSectionHeader | null {
  let index = start + 1;
  const nameStart = index;
  while (index < line.length) {
    const char = line[index];
    if (char === undefined || !(isConfigKeyChar(char) || char === ".")) break;
    index++;
  }
  const name = line.slice(nameStart, index);
  if (line[index] === "]") {
    if (name === "") return null;
    return { name: name.toLowerCase(), quoted: false, end: index + 1 };
  }
  if (line[index] !== " " && line[index] !== "\t" && line[index] !== "\r") return null;
  index = skipInlineWhitespace(line, index);
  if (line[index] !== '"') return null;
  index++;
  let subsection = "";
  for (;;) {
    if (index >= line.length) return null;
    const char = line[index];
    if (char === "\\") {
      subsection += line[index + 1] ?? "";
      index += 2;
      continue;
    }
    index++;
    if (char === '"') break;
    subsection += char ?? "";
  }
  if (line[index] !== "]") return null;
  return { name: name.toLowerCase(), quoted: true, subsection, end: index + 1 };
}

// ---------------------------------------------------------------------------
// 值解析（原始 D5t —— 跨行续行 + 转义 + NUL 截断）
// ---------------------------------------------------------------------------

export interface ConfigValueParse {
  /** 解析出的值（null=畸形） */
  value: string | null;
  /** 消耗到的行下标 */
  nextLineIndex: number;
}

/** `D5t`：解析 `key =` 之后的值 —— 引号切换、转义还原、行尾 `\` 续行、
 * 引号外 `#`/`;` 截断、NUL 截断；行内空白折叠为单空格（keepsBlanksAsWritten 时逐字保留） */
export function parseConfigValueContinued(
  line: string,
  start: number,
  lines: string[],
  lineIndex: number,
  keepsBlanksAsWritten: boolean,
): ConfigValueParse {
  let current = line;
  let nextLineIndex = lineIndex;
  let value = "";
  let pendingSpace = "";
  let inQuotes = false;
  let index = start;
  for (;;) {
    if (index >= current.length) {
      if (inQuotes) return { value: null, nextLineIndex };
      break;
    }
    const char = current[index];
    if (!inQuotes && (char === " " || char === "\t" || char === "\r")) {
      if (value !== "") pendingSpace += keepsBlanksAsWritten ? char : " ";
      index++;
      continue;
    }
    if (!inQuotes && (char === ";" || char === "#")) break;
    value += pendingSpace;
    pendingSpace = "";
    if (char === "\\") {
      if (index + 1 >= current.length) {
        if (nextLineIndex >= lines.length) return { value: null, nextLineIndex };
        current = lines[nextLineIndex] ?? "";
        nextLineIndex++;
        index = 0;
        continue;
      }
      let escaped: string;
      switch (current[index + 1]) {
        case "\\":
          escaped = "\\";
          break;
        case '"':
          escaped = '"';
          break;
        case "n":
          escaped = "\n";
          break;
        case "t":
          escaped = "\t";
          break;
        case "b":
          escaped = "\b";
          break;
        default:
          return { value: null, nextLineIndex };
      }
      value += escaped;
      index += 2;
      continue;
    }
    if (char === '"') {
      inQuotes = !inQuotes;
      index++;
      continue;
    }
    value += char;
    index++;
  }
  const nul = value.indexOf("\x00");
  return { value: nul === -1 ? value : value.slice(0, nul), nextLineIndex };
}

// ---------------------------------------------------------------------------
// 行走器（原始 Wke）
// ---------------------------------------------------------------------------

/** 回调中的节形态（不含行内 end 位置） */
export type ConfigSection = Omit<ConfigSectionHeader, "end">;

export interface ConfigWalkHandlers {
  /** 节头解析成功（section 为最近的节头，或 null=尚无节） */
  header?: (section: ConfigSection) => void;
  /** 键值对（value 为 undefined 表示无 `=` 的裸键行） */
  entry?: (section: ConfigSection | null, key: string, value: string | undefined) => void;
  /** 畸形行 */
  malformed?: () => void;
}

export interface ConfigWalkOptions {
  maxLines?: number;
  keepsBlanksAsWritten?: boolean;
}

/** `Wke`：逐行走读 config 文本（BOM 剥离、maxLines 截断、畸形上报） */
export function walkConfigLines(content: string, handlers: ConfigWalkHandlers, { maxLines = 2000, keepsBlanksAsWritten = false }: ConfigWalkOptions = {}): void {
  const lines = (content.codePointAt(0) === 65279 ? content.slice(1) : content).split(/\r\n|\n/).slice(0, maxLines);
  let section: ConfigSection | null = null;
  const onMalformed = () => {
    section = null;
    handlers.malformed?.();
  };
  let lineIndex = 0;
  while (lineIndex < lines.length) {
    const line = lines[lineIndex] ?? "";
    lineIndex++;
    let cursor = skipInlineWhitespace(line, 0);
    let malformed = false;
    while (line[cursor] === "[") {
      const header = parseConfigHeader(line, cursor);
      if (header === null) {
        onMalformed();
        malformed = true;
        break;
      }
      const { end, ...parsed } = header;
      section = parsed;
      handlers.header?.(section);
      cursor = skipInlineWhitespace(line, end);
    }
    if (malformed) continue;
    const first = line[cursor];
    if (first === undefined || first === "#" || first === ";") continue;
    if (!isAsciiAlpha(first)) {
      onMalformed();
      continue;
    }
    const keyStart = cursor;
    while (cursor < line.length && isConfigKeyChar(line[cursor] ?? "")) cursor++;
    const key = line.slice(keyStart, cursor).toLowerCase();
    while (cursor < line.length && (line[cursor] === " " || line[cursor] === "\t")) cursor++;
    if (cursor >= line.length) {
      handlers.entry?.(section, key, undefined);
      continue;
    }
    if (line[cursor] !== "=") {
      onMalformed();
      continue;
    }
    const parsed = parseConfigValueContinued(line, cursor + 1, lines, lineIndex, keepsBlanksAsWritten);
    lineIndex = parsed.nextLineIndex;
    if (parsed.value === null) {
      onMalformed();
      continue;
    }
    handlers.entry?.(section, key, parsed.value);
  }
}

// ---------------------------------------------------------------------------
// core.worktree 抽取与 git 布尔（原始 L5t/Vke/N5t/V6/Y6）
// ---------------------------------------------------------------------------

/** `L5t`：worktree 值长度上限 */
const MAX_WORKTREE_LENGTH = 4096;
/** `N5t`：git 真值词 */
const TRUTHY_WORDS = new Set(["true", "yes", "on"]);
/** `Y6`：worktree 赋值形态（[core] 之外的裸 `worktree =` 也算） */
export const WORKTREE_ASSIGNMENT_RE = /(^|\])[^\S\n\r\u2028\u2029]*worktree\s*=/im;
/** worktree 值的可疑前缀（~ / %( / :( —— pathspec 或外部引用） */
const SUSPICIOUS_WORKTREE_PREFIX_RE = /^(?:~|%\(|:\()/;
/** 行内续行/控制字符嫌疑（去前导空白后的非注释行） */
const SUSPICIOUS_LINE_RE = /[\r\t]|(?:^|[^\\])(?:\\\\)*\\$/;

/** `V6`：git 布尔解析（true/yes/on 或非零数字，可带 k/m/g 后缀与 +/- 号） */
export function isGitTruthy(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  const numeric = /^[+-]?(\d+)[kmg]?$/.exec(normalized);
  return TRUTHY_WORDS.has(normalized) || (numeric !== null && Number(numeric[1]) !== 0);
}

/** `Vke`：抽取 core.worktree —— 遇 NUL、\r/\t、续行、畸形、超长或可疑前缀 → null */
export function extractCoreWorktree(content: string): string | null | undefined {
  let worktree: string | undefined;
  let suspicious =
    content.includes("\x00") ||
    content
      .split(/\r?\n/)
      .map((line) => line.replace(/^[ \t]+/, ""))
      .some((line) => !/^[#;]/.test(line) && SUSPICIOUS_LINE_RE.test(line));
  walkConfigLines(
    content,
    {
      entry: (section, key, value) => {
        if (section?.name === "core" && !section.quoted && key === "worktree") {
          worktree = value;
          suspicious ||= value === undefined || value === "" || value.length > MAX_WORKTREE_LENGTH || SUSPICIOUS_WORKTREE_PREFIX_RE.test(value);
        }
      },
      malformed: () => {
        suspicious = true;
      },
    },
    { maxLines: Number.POSITIVE_INFINITY },
  );
  return suspicious ? null : worktree;
}
