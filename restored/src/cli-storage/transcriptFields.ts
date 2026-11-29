/**
 * transcriptFields.ts —— 内嵌 CLI transcript JSONL 快速字段提取（存储层前半 1/7）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原；本文件为 CLI 副本，与扩展副本
 * pluginPrompt.ts / transcriptRead.ts 中同体函数平行存在，压缩符号不同）：
 *   - [77431-77432]  var Cu = 65536, Lwn = new Set(...)（同一条 var；Cu 归 transcriptReadFast.ts）
 *   - [77433-77445]  Nwn  → isSdkOrDaemonSession
 *   - [77446-77450]  Mwn/am → SESSION_UUID_RE / parseSessionUuid
 *   - [77451-77458]  a$e  → unescapeJsonStringLiteral（模块私有）
 *   - [77459-77476]  WA   → scanFirstStringField
 *   - [77477-77503]  xc   → scanLastStringField
 *   - [77504-77506]  L7   → lastLineFieldValue
 *   - [77507-77529]  Uwn  → lastLineFieldValueOfType（模块私有）
 *   - [77530-77550]  l$e  → firstLineFieldValue
 *   - [77551-77553]  Fwn  → realPathRestOptionsOf（与扩展副本 eGt 同体，复用）
 *
 * 原始压缩符号 → 新命名对照：
 *   Lwn  → SDK_ENTRYPOINTS          （Set(["sdk-cli","sdk-ts","sdk-py"])，逐字）
 *   Nwn  → isSdkOrDaemonSession
 *   Mwn  → SESSION_UUID_RE
 *   am   → parseSessionUuid
 *   a$e  → unescapeJsonStringLiteral
 *   WA   → scanFirstStringField     （首个命中字段值）
 *   xc   → scanLastStringField      （最后命中字段值，按出现位置取最大）
 *   L7   → lastLineFieldValue       （尾行扫描包装，L7(text, field, type) → Uwn(text, type, field)）
 *   Uwn  → lastLineFieldValueOfType （自尾向首逐行 JSON.parse，可按 "type":"<type>" 过滤）
 *   l$e  → firstLineFieldValue      （自首向尾逐行 JSON.parse）
 *   Fwn  → realPathRestOptionsOf    （= eGt → hoverRestOptionsFromSource @26205 同体）
 *
 * 外部依赖（均已由既有批次还原，直接 import）：
 *   eGt  → hoverRestOptionsFromSource（../storage/pluginPrompt）
 */

import { hoverRestOptionsFromSource } from "../storage/pluginPrompt";
import type { RealPathRestOptions } from "../storage/transcriptRead";

// [77431-77432] var Cu = 65536, Lwn = new Set(["sdk-cli", "sdk-ts", "sdk-py"]);
// Cu（64 KiB head/tail 窗口）在 transcriptReadFast.ts 还原（原声明与本行同一条 var）。
export const SDK_ENTRYPOINTS: Set<string> = new Set(["sdk-cli", "sdk-ts", "sdk-py"]);

/** Mwn（@77446）：会话 UUID 形态（不区分大小写）。 */
export const SESSION_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Nwn（@77433-77445）→ isSdkOrDaemonSession：SDK/daemon 会话判定。
 * entrypoint ∈ SDK_ENTRYPOINTS，或含 "parentUuid" 的首行上 sessionKind 为
 * "daemon" / "daemon-worker"。headText 通常为快照 head，tailText 为 tail。
 */
export function isSdkOrDaemonSession(headText: string, tailText: string): boolean {
  const entrypoint = scanFirstStringField(headText, "entrypoint") ?? scanLastStringField(tailText, "entrypoint");
  if (entrypoint && SDK_ENTRYPOINTS.has(entrypoint)) return true;
  const parentLine = headText
    .split(
      `
`,
    )
    .find((line) => line.includes(`"parentUuid":`)) ?? headText;
  const sessionKind = scanFirstStringField(parentLine, "sessionKind");
  return sessionKind === "daemon" || sessionKind === "daemon-worker";
}

/** am（@77447-77450）→ parseSessionUuid：字符串且匹配 SESSION_UUID_RE 才返回，否则 null。 */
export function parseSessionUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return SESSION_UUID_RE.test(value) ? value : null;
}

/** a$e（@77451-77458）→ unescapeJsonStringLiteral：含反斜杠的原始子串按 JSON 字面量反转义。 */
function unescapeJsonStringLiteral(text: string): string {
  if (!text.includes("\\")) return text;
  try {
    return JSON.parse(`"${text}"`) as string;
  } catch {
    return text;
  }
}

/**
 * WA（@77459-77476）→ scanFirstStringField：原始子串扫描，返回字段值首次命中
 * （ needles 顺序：`"f":"` 优先于 `"f": "`，与原文一致；转义按两字符跳过）。
 */
export function scanFirstStringField(text: string, field: string): string | undefined {
  const needles = [`"${field}":"`, `"${field}": "`];
  for (const needle of needles) {
    const at = text.indexOf(needle);
    if (at < 0) continue;
    const valueStart = at + needle.length;
    let cursor = valueStart;
    while (cursor < text.length) {
      if (text[cursor] === "\\") {
        cursor += 2;
        continue;
      }
      if (text[cursor] === `"`) return unescapeJsonStringLiteral(text.slice(valueStart, cursor));
      cursor++;
    }
  }
  return;
}

/**
 * xc（@77477-77503）→ scanLastStringField：原始子串扫描，全部命中后按
 * 位置最大者取值（跨两种 needles 比较）。
 */
export function scanLastStringField(text: string, field: string): string | undefined {
  const needles = [`"${field}":"`, `"${field}": "`];
  let best: string | undefined;
  let bestAt = -1;
  for (const needle of needles) {
    let searchFrom = 0;
    while (true) {
      const at = text.indexOf(needle, searchFrom);
      if (at < 0) break;
      const valueStart = at + needle.length;
      let cursor = valueStart;
      while (cursor < text.length) {
        if (text[cursor] === "\\") {
          cursor += 2;
          continue;
        }
        if (text[cursor] === `"`) {
          if (at > bestAt) {
            best = unescapeJsonStringLiteral(text.slice(valueStart, cursor));
            bestAt = at;
          }
          break;
        }
        cursor++;
      }
      searchFrom = cursor + 1;
    }
  }
  return best;
}

/** L7（@77504-77506）→ lastLineFieldValue：按行尾→行首扫描取最后一条（可按 type 过滤）。 */
export function lastLineFieldValue(text: string, field: string, type?: string): string | undefined {
  return lastLineFieldValueOfType(text, type, field);
}

/** Uwn（@77507-77529）→ lastLineFieldValueOfType：lastLineFieldValue 的实现体。 */
function lastLineFieldValueOfType(text: string, type: string | undefined, field: string): string | undefined {
  const typeNeedle = type === undefined ? undefined : `"type":"${type}"`;
  const fieldNeedle = `"${field}":`;
  let end = text.length;
  while (end > 0) {
    const lineStart = text.lastIndexOf(
      `
`,
      end - 1,
    );
    const line = text.slice(lineStart + 1, end);
    end = lineStart;
    if (line.includes(fieldNeedle) && (typeNeedle === undefined || line.includes(typeNeedle)))
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null && (type === undefined || parsed.type === type)) {
          const value = parsed[field];
          if (typeof value === "string") return value;
        }
      } catch {}
    if (lineStart < 0) break;
  }
  return;
}

/** l$e（@77530-77550）→ firstLineFieldValue：按行首→行尾扫描取第一条命中字段值。 */
export function firstLineFieldValue(text: string, field: string): string | undefined {
  const fieldNeedle = `"${field}":`;
  let start = 0;
  while (start < text.length) {
    const nl = text.indexOf(
      `
`,
      start,
    );
    const line = nl < 0 ? text.slice(start) : text.slice(start, nl);
    start = nl < 0 ? text.length : nl + 1;
    if (line.includes(fieldNeedle))
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null) {
          const value = parsed[field];
          if (typeof value === "string") return value;
        }
      } catch {}
  }
  return;
}

/**
 * Fwn（@77551-77553）→ realPathRestOptionsOf：源对象携带 realWorkspacePath 实路径
 * 解析器（返回 { ok, value: { found, path } }）时构造 { hoverRestOn, realPath } 选项。
 * 与扩展副本 eGt → hoverRestOptionsFromSource（pluginPrompt.ts @26205 同体）完全一致，
 * 直接复用；原文 t 直接透传（可为 undefined，真值语义与 false 一致），此处归一。
 */
export function realPathRestOptionsOf(
  source:
    | { realWorkspacePath?: (pathText: string) => Promise<{ ok: boolean; value: { found: boolean; path: string } }> }
    | undefined,
  hoverRestOn: boolean | undefined,
): RealPathRestOptions | undefined {
  return hoverRestOptionsFromSource(source, hoverRestOn === undefined ? false : hoverRestOn);
}
