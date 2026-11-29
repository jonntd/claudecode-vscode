/**
 * globMatcher —— 手写排除 glob 引擎（原始符号: jte/cXe/uXe/Dfr/B$/Lfr/pXe/Nfr/Mfr/Ufr/Ffr/$fr/Bfr/Hfr/Ute/Fte/jfr @131524-131917）。
 *
 * 设计要点（与原实现一致）：
 *   - **预算制**：每次 matchExclusion 初始化 `remaining = 4,000,000` 步；编译一条 pattern 计
 *     `33 + pattern.length`，编译内部再按 atoms/展开结果计 units（单 pattern ≤2048，
 *     展开结果 ≤256）；预算耗尽时返回"调用方语义的默认值"（state="excluded" → true，
 *     即**疑似的排除按排除处理**，fail-closed）。
 *   - **编译缓存**：pattern → 编译产物（Map），总 units 超 200,000 时整表清空重建。
 *   - **花括号展开**：`{a,b}` 递归展开（嵌套 ≤8 层、单层 ≤32 项、结果 ≤256），`[…]` 与
 *     `\,` 不作为分隔；模式长度 >1024 或校验失败 → capped。
 *   - **段语义**：`/**`（globstar）吞 0+ 段；末尾 globstar 必须吞 ≥1 段；directoryOnly
 *     （模式带尾斜杠）只对父目录段匹配（允许 `build/` 匹配到 `build` 目录本身）。
 *   - **段内匹配**：贪心 `*` 回溯（DP 右到左），`?` 单字符，`[a-z]`/`[!a-z]` 字符类
 *     （范围 + 大小写折叠，仅非取反类折叠），`x*` 等 atoms 按 1 字符 1 步计费。
 *   - **NFC 归一**：路径或模式含 >127 码点时，归一化后重试一轮。
 */

// ---------------------------------------------------------------------------
// 预算与缓存（原始 Nte/Mte/Dfr）
// ---------------------------------------------------------------------------

export interface GlobBudget {
  remaining: number;
  ignoreCase: boolean;
}

interface CompiledAlternative {
  segments: PatternSegment[];
  directoryOnly: boolean;
}

type CompiledPattern = Array<CompiledAlternative> | null | "capped";

const MATCH_BUDGET_STEPS = 4000000; // jte 初始预算
const PATTERN_ENTRY_COST = 33; // 每条 pattern 的固定编译开销
const MAX_PATTERN_LENGTH = 1024;
const MAX_UNITS_PER_PATTERN = 2048;
const COMPILE_CACHE_TOTAL_UNITS = 200000;
const MAX_BRACE_DEPTH = 8;
const MAX_BRACE_ALTERNATIVES_PER_LEVEL = 32;
const MAX_EXPANSION_RESULTS = 256;

const compileCache = new Map<string, { compiled: CompiledPattern; units: number }>();
let compileCacheUnits = 0;

// ---------------------------------------------------------------------------
// 模式 AST
// ---------------------------------------------------------------------------

type PatternSegment =
  | { kind: "globstar" }
  | { kind: "trailing-globstar" }
  | { kind: "glob"; atoms: PatternAtom[] };

type PatternAtom =
  | { kind: "literal"; ch: string }
  | { kind: "star" }
  | { kind: "any" }
  | { kind: "class"; negate: boolean; items: Array<{ from: string; to: string }> };

/** `B$`：找到字符类的收尾 `]`（首字符视为字面量、`\` 转义）；未闭合返回起始下标 */
function charClassEnd(pattern: string, start: number): number {
  let index = start + 1;
  if (pattern[index] === "!" || pattern[index] === "^") index++;
  let first = true;
  while (index < pattern.length) {
    const char = pattern[index];
    if (char === "\\") {
      index += 2;
      first = false;
      continue;
    }
    if (char === "]" && !first) return index;
    index++;
    first = false;
  }
  return start;
}

/** `Lfr`：花括号合法性（单层 ≤32 项、嵌套 ≤8 层）；未闭合的 `[` 使后续 `[` 按字面量处理 */
function validateBraces(pattern: string): boolean {
  let depth = 0;
  let maxDepth = 0;
  let alternativesAtLevel = 0;
  let classOpen = true;
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === "\\") {
      i++;
      continue;
    }
    if (char === "[" && classOpen) {
      const end = charClassEnd(pattern, i);
      classOpen = end !== i;
      i = end;
      continue;
    }
    if (char === "{") {
      depth++;
      alternativesAtLevel++;
      if (depth > maxDepth) maxDepth = depth;
      if (alternativesAtLevel > MAX_BRACE_ALTERNATIVES_PER_LEVEL || maxDepth > MAX_BRACE_DEPTH) return false;
    } else if (char === "}" && depth > 0) {
      depth--;
    }
  }
  return true;
}

/** `Nfr`：按未嵌套/不在字符类内的 `,` 切分花括号内容 */
function splitBraceAlternatives(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let classOpen = true;
  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    if (char === "\\") {
      i++;
      continue;
    }
    if (char === "[" && classOpen) {
      const end = charClassEnd(body, i);
      classOpen = end !== i;
      i = end;
      continue;
    }
    if (char === "{") depth++;
    else if (char === "}") {
      if (depth > 0) depth--;
    } else if (char === "," && depth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));
  return parts;
}

/** `pXe`：递归展开最外层花括号组（计费：模式长度 + 每个展开结果长度；结果 ≤256） */
function expandBraces(pattern: string, budget: GlobBudget | undefined): string[] | null {
  if (budget) {
    budget.remaining -= pattern.length;
    if (budget.remaining < 0) return null;
  }
  let depth = 0;
  let openIndex = -1;
  let classOpen = true;
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === "\\") {
      i++;
      continue;
    }
    if (char === "[" && classOpen) {
      const end = charClassEnd(pattern, i);
      classOpen = end !== i;
      i = end;
      continue;
    }
    if (char === "{") {
      if (depth === 0) openIndex = i;
      depth++;
    } else if (char === "}") {
      if (depth === 0) continue;
      depth--;
      if (depth === 0) {
        const head = pattern.slice(0, openIndex);
        const body = pattern.slice(openIndex + 1, i);
        const tail = pattern.slice(i + 1);
        const alternatives = splitBraceAlternatives(body).filter((part) => part.length > 0);
        if (alternatives.length === 0) return [];
        const expanded: string[] = [];
        for (const alternative of alternatives) {
          const nested = expandBraces(alternative + tail, budget);
          if (!nested) return null;
          for (const candidate of nested) {
            expanded.push(head + candidate);
            if (budget) {
              budget.remaining -= expanded[expanded.length - 1].length;
              if (budget.remaining < 0) return null;
            }
            if (expanded.length > MAX_EXPANSION_RESULTS) return null;
          }
        }
        return expanded;
      }
    }
  }
  return [pattern];
}

/** `Mfr`：模式 → 段数组（`\/` 按分隔处理；空段非法；`**` 特判 globstar/末尾 globstar） */
function parseSegments(pattern: string, budget: { units: number }): PatternSegment[] | null {
  const segments: string[] = [];
  let current = "";
  let afterEmptySegment = false;
  let classOpen = true;
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === "\\" && pattern[i + 1] === "/" && current.length > 0) continue;
    if (char === "\\" && i + 1 < pattern.length) {
      current += char + pattern[i + 1];
      i++;
      afterEmptySegment = true;
      continue;
    }
    if (char === "[" && classOpen) {
      const end = charClassEnd(pattern, i);
      classOpen = end !== i;
      current += pattern.slice(i, end + 1);
      i = end;
      afterEmptySegment = true;
      continue;
    }
    if (char === "/") {
      if (current.length > 0) {
        segments.push(current);
        current = "";
      } else if (afterEmptySegment) {
        return null;
      }
      afterEmptySegment = true;
      continue;
    }
    current += char;
    afterEmptySegment = true;
  }
  if (current.length > 0) segments.push(current);
  if (segments.length === 0) return null;
  const parsed: PatternSegment[] = [];
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    budget.units += 1;
    if (segment === "**") {
      parsed.push(i === segments.length - 1 && segments.length > 1 ? { kind: "trailing-globstar" } : { kind: "globstar" });
    } else {
      parsed.push({ kind: "glob", atoms: parseAtoms(segment, budget) });
    }
    if (budget.units > MAX_UNITS_PER_PATTERN) return parsed;
  }
  return parsed;
}

/** `Ufr`：段 → atoms（literal/star/any/class） */
function parseAtoms(segment: string, budget: { units: number }): PatternAtom[] {
  const atoms: PatternAtom[] = [];
  for (let i = 0; i < segment.length; i++) {
    const char = segment[i];
    budget.units += 1;
    if (budget.units > MAX_UNITS_PER_PATTERN) return atoms;
    if (char === "\\") {
      const next = segment[i + 1];
      atoms.push({ kind: "literal", ch: next === undefined ? "\\" : next });
      i += next === undefined ? 0 : 1;
      continue;
    }
    if (char === "*") {
      if (atoms[atoms.length - 1]?.kind !== "star") atoms.push({ kind: "star" });
      continue;
    }
    if (char === "?") {
      atoms.push({ kind: "any" });
      continue;
    }
    if (char === "[") {
      const parsed = parseCharClass(segment, i, budget);
      if (parsed) {
        atoms.push(parsed.atom);
        i = parsed.end;
        continue;
      }
      atoms.push({ kind: "literal", ch: char });
      continue;
    }
    atoms.push({ kind: "literal", ch: char });
  }
  return atoms;
}

/** `Ffr`：解析 `[…]`（`!`/`^` 取反、`a-z` 范围、`\` 转义） */
function parseCharClass(
  segment: string,
  start: number,
  budget: { units: number },
): { atom: PatternAtom & { kind: "class" }; end: number } | null {
  let index = start + 1;
  let negate = false;
  if (segment[index] === "!" || segment[index] === "^") {
    negate = true;
    index++;
  }
  const items: Array<{ from: string; to: string }> = [];
  let first = true;
  while (index < segment.length) {
    let char = segment[index];
    if (char === "]" && !first) return { atom: { kind: "class", negate, items }, end: index };
    if (char === "\\" && index + 1 < segment.length) {
      index++;
      char = segment[index];
    }
    budget.units += 1;
    if (budget.units > MAX_UNITS_PER_PATTERN) return null;
    if (segment[index + 1] === "-" && segment[index + 2] !== undefined && segment[index + 2] !== "]") {
      let to = segment[index + 2];
      let nextIndex = index + 2;
      if (to === "\\" && segment[index + 3] !== undefined) {
        to = segment[index + 3];
        nextIndex = index + 3;
      }
      items.push({ from: char, to });
      index = nextIndex + 1;
      first = false;
      continue;
    }
    items.push({ from: char, to: char });
    index++;
    first = false;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 编译缓存（原始 Dfr）
// ---------------------------------------------------------------------------

/** `Dfr`：pattern → 编译产物（缓存；`null`=无备选，`"capped"`=超限放弃） */
function compilePattern(pattern: string, budget: GlobBudget): CompiledPattern {
  const cached = compileCache.get(pattern);
  if (cached !== undefined) return cached.compiled;
  if (pattern.length > MAX_PATTERN_LENGTH || !validateBraces(pattern)) return "capped";
  let compiled: CompiledPattern = null;
  const units = { units: 1 };
  const expanded = expandBraces(pattern, budget);
  if (!expanded) {
    compiled = budget.remaining < 0 ? null : "capped";
  } else {
    const alternatives: CompiledAlternative[] = [];
    for (const candidate of expanded) {
      // 去掉未转义的尾斜杠（奇数个前置 `\` 表示最后一个是被转义的斜杠）
      let length = candidate.length;
      while (length > 0 && candidate[length - 1] === "/") {
        let backslashes = 0;
        while (candidate[length - 2 - backslashes] === "\\") backslashes++;
        length -= backslashes % 2 === 1 ? 2 : 1;
      }
      const directoryOnly = length < candidate.length;
      const segments = parseSegments(candidate.slice(0, length), units);
      if (units.units > MAX_UNITS_PER_PATTERN) {
        compiled = "capped";
        break;
      }
      if (segments && segments.length > 0) alternatives.push({ segments, directoryOnly });
    }
    if (compiled !== "capped" && alternatives.length > 0) compiled = alternatives;
  }
  if ((budget.remaining -= units.units) < 0) return null;
  if (compiled === "capped") return "capped";
  if (compileCacheUnits + units.units > COMPILE_CACHE_TOTAL_UNITS) {
    compileCache.clear();
    compileCacheUnits = 0;
  }
  compileCache.set(pattern, { compiled, units: units.units });
  compileCacheUnits += units.units;
  return compiled;
}

// ---------------------------------------------------------------------------
// 匹配（原始 $fr/Bfr/Hfr/Ute/Fte/jfr）
// ---------------------------------------------------------------------------

/** `Hfr`：单 atom 对单字符 */
function matchAtom(atom: PatternAtom, char: string, budget: GlobBudget): boolean {
  switch (atom.kind) {
    case "literal":
      return atom.ch === char || (budget.ignoreCase && asciiCaseInsensitiveEqual(atom.ch, char));
    case "any":
      return true;
    case "class": {
      let matched = false;
      budget.remaining -= atom.items.length;
      // 大小写折叠仅用于非取反类（原始语义）
      const foldLower = budget.ignoreCase && !atom.negate ? asciiLower(char) : char;
      const foldUpper = budget.ignoreCase && !atom.negate ? asciiUpper(char) : char;
      for (const item of atom.items) {
        if (
          (char >= item.from && char <= item.to) ||
          (foldLower >= item.from && foldLower <= item.to) ||
          (foldUpper >= item.from && foldUpper <= item.to)
        ) {
          matched = true;
          break;
        }
      }
      return atom.negate ? !matched : matched;
    }
    case "star":
      return true;
  }
}

/** `Bfr`：单段匹配（贪心 `*` 回溯，1 字符 1 步） */
function matchSegment(atoms: PatternAtom[], text: string, budget: GlobBudget): boolean {
  let atomIndex = 0;
  let charIndex = 0;
  let starAtomIndex = -1;
  let starCharIndex = -1;
  while (charIndex < text.length) {
    budget.remaining -= 1;
    if (budget.remaining < 0) return false;
    const atom = atoms[atomIndex];
    if (atom !== undefined && atom.kind !== "star" && matchAtom(atom, text[charIndex], budget)) {
      atomIndex++;
      charIndex++;
      continue;
    }
    if (atom !== undefined && atom.kind === "star") {
      starAtomIndex = ++atomIndex;
      starCharIndex = charIndex;
      continue;
    }
    if (starAtomIndex !== -1) {
      atomIndex = starAtomIndex;
      charIndex = ++starCharIndex;
      continue;
    }
    return false;
  }
  while (atomIndex < atoms.length && atoms[atomIndex].kind === "star") atomIndex++;
  return atomIndex === atoms.length;
}

/** `$fr`：段级 DP（globstar 吞 0+ 段；末尾 globstar 必须吞 ≥1 段） */
function matchSegments(pattern: PatternSegment[], path: string[], budget: GlobBudget): boolean {
  const segmentCount = pattern.length;
  const pathCount = path.length;
  const nextRow = new Array<boolean>(pathCount + 1).fill(true);
  for (let s = segmentCount - 1; s >= 0; s--) {
    const row = new Array<boolean>(pathCount + 1).fill(false);
    const segment = pattern[s];
    if (segment.kind === "globstar") {
      for (let p = pathCount; p >= 0; p--) row[p] = nextRow[p] || (p < pathCount && row[p + 1]);
      budget.remaining -= pathCount + 1;
    } else if (segment.kind === "trailing-globstar") {
      for (let p = 0; p <= pathCount; p++) row[p] = p < pathCount;
      budget.remaining -= pathCount + 1;
    } else {
      for (let p = 0; p < pathCount; p++) row[p] = matchSegment(segment.atoms, path[p], budget) && nextRow[p + 1] === true;
      row[pathCount] = false;
    }
    if (budget.remaining < 0) return false;
    nextRow.splice(0, nextRow.length, ...row);
  }
  return nextRow[0];
}

// -- 大小写折叠（原始 Ute/Fte/jfr） -------------------------------------------

function asciiLower(char: string): string {
  const code = char.charCodeAt(0);
  if (code < 128) return code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : char;
  const lowered = char.toLowerCase();
  return lowered.length === 1 ? lowered : char;
}

function asciiUpper(char: string): string {
  const code = char.charCodeAt(0);
  if (code < 128) return code >= 97 && code <= 122 ? String.fromCharCode(code - 32) : char;
  const uppered = char.toUpperCase();
  return uppered.length === 1 ? uppered : char;
}

function asciiCaseInsensitiveEqual(a: string, b: string): boolean {
  const aCode = a.charCodeAt(0);
  const bCode = b.charCodeAt(0);
  if (aCode < 128 && bCode < 128) {
    const folded = aCode | 32;
    return folded === (bCode | 32) && folded >= 97 && folded <= 122;
  }
  return asciiLower(a) === asciiLower(b) || asciiUpper(a) === asciiUpper(b);
}

// ---------------------------------------------------------------------------
// 入口（原始 cXe/uXe/jte）
// ---------------------------------------------------------------------------

/** `cXe`：路径 → 段（反斜杠归一、去空段） */
function splitPath(pathValue: string): string[] {
  return pathValue
    .replaceAll("\\", "/")
    .split("/")
    .filter((segment) => segment.length > 0);
}

/** `uXe`：是否含非 ASCII 码点（决定是否需要 NFC 重试） */
function hasNonAscii(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) > 127) return true;
  }
  return false;
}

export type GlobMatchState = "excluded" | "not-excluded";

export interface GlobMatchOptions {
  ignoreCase?: boolean;
  normalizeUnicode?: boolean;
}

/**
 * `jte`：路径是否命中排除模式集合。
 *
 * 预算耗尽时返回 `state === "excluded"`——即"判断是否被排除"的场景下
 * 疑似命中按排除处理（fail-closed），"判断是否可用"的场景下返回 false。
 */
export function matchExclusion(
  pathValue: string,
  patterns: string[],
  state: GlobMatchState = "not-excluded",
  options: GlobMatchOptions = {},
): boolean {
  const ignoreCase = options.ignoreCase === true;
  const pathSegments = splitPath(pathValue);
  if (pathSegments.length === 0) return false;
  const parentSegments = pathSegments.slice(0, -1);
  const normalizeUnicode = options.normalizeUnicode === true;
  let normalizedSegments = pathSegments;
  let normalizedParents = parentSegments;
  if (normalizeUnicode && hasNonAscii(pathValue)) {
    const nfc = pathValue.normalize("NFC");
    if (nfc !== pathValue) {
      normalizedSegments = splitPath(nfc);
      normalizedParents = normalizedSegments.slice(0, -1);
    }
  }
  const budget: GlobBudget = { remaining: MATCH_BUDGET_STEPS, ignoreCase };
  const exhausted = () => state === "excluded";
  const tryPattern = (pattern: string, segments: string[], parents: string[]): boolean | undefined => {
    budget.remaining -= PATTERN_ENTRY_COST + pattern.length;
    if (budget.remaining < 0) return exhausted();
    const compiled = compilePattern(pattern, budget);
    if (budget.remaining < 0) return exhausted();
    if (compiled === "capped") return state === "excluded" ? true : undefined;
    if (!compiled) return undefined;
    for (const alternative of compiled) {
      const target = alternative.directoryOnly ? parents : segments;
      if (target.length === 0) continue;
      if (matchSegments(alternative.segments, target, budget)) return true;
      if (budget.remaining < 0) return exhausted();
    }
    return undefined;
  };
  for (const pattern of patterns) {
    const hit = tryPattern(pattern, pathSegments, parentSegments);
    if (hit !== undefined) return hit;
    if (normalizeUnicode) {
      const normalizedPattern = hasNonAscii(pattern) ? pattern.normalize("NFC") : pattern;
      if (normalizedPattern !== pattern || normalizedSegments !== pathSegments) {
        const retry = tryPattern(normalizedPattern, normalizedSegments, normalizedParents);
        if (retry !== undefined) return retry;
      }
    }
  }
  return false;
}
