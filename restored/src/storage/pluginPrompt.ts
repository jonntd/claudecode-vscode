/**
 * pluginPrompt.ts —— 插件 prompt 改写、用户消息摘要提取、JSONL 行内字段提取与
 * git worktree 列举。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [25967-26011]  插件 prompt 前缀改写      Kzt/qzt/zzt/Gzt/Wzt/yCe + jzt（bCe 模块）
 *   - [26013-26059]  用户消息摘要提取          Zb（bD 模块的 Vzt/Yzt 正则）
 *   - [26061-26086]  git worktree 列举        If（Xb 模块的 SCe/ECe/Zzt）
 *   - [26087-26264]  行内 JSON 字段提取族      vD/cn/ICe/Jb/Fo/wD/Qzt/b3/eGt/CD/xD/DCe
 *
 * 原始压缩符号 → 新命名对照：
 *   Kzt  → matchPluginPromptPrefix        qzt  → rewritePluginPromptPrefix   zzt  → pluginPromptPrefix
 *   Gzt  → isPluginPromptPayload          Wzt  → isPluginPromptHeader        yCe  → rewritePromptForDisplay
 *   jzt  → PLUGIN_PROMPT_TURN_SUFFIX      bCe  → （装配模块）
 *   Zb   → extractUserMessageSummary      bD   → （装配模块）
 *   Vzt  → META_OR_INTERRUPTED_RE         Yzt  → COMMAND_NAME_RE
 *   If   → listWorktreePaths              Xb   → （装配模块）
 *   SCe  → childProcess                   ECe  → utilModule                  Zzt  → execFileAsync
 *   Dd   → resolveWindowsProgram（../env/programResolution，@16105 同体）  YP → isBareXcodeGitStub（@22786 本地补齐）
 *   pr   → normalizePathDarwin（../core/sessionContext）
 *   uK   → stripPastedContent（../env/pastedContent，@16971 同体）
 *   ma   → truncateHeadUtf16（../core/stringSanitize，@5817 同体）
 *   vD   → isSdkOrDaemonEntry             Xzt  → SDK_ENTRYPOINTS（../storage/transcriptRead，$o 模块）
 *   cn   → validSessionId                 ICe  → decodeJsonStringEscapes
 *   Jb   → extractFirstJsonStringField    Fo   → extractLastJsonStringField
 *   wD   → extractLastLineJsonStringField Qzt  → lastLineFieldBackwardImpl
 *   b3   → extractForwardLineJsonStringField                              eGt  → hoverRestOptionsFromSource
 *   CD   → extractFirstUserSummaryFromText                                  xD  → detectFirstUserMediaType
 *   DCe  → extractFirstUserSummaryFromRecords
 */

import { execFile } from "child_process";
import * as fsSync from "fs";
import { promisify } from "util";
import * as pathMod from "path";
import { normalizePathDarwin } from "../core/sessionContext";
import { truncateHeadUtf16 } from "../core/stringSanitize";
import { stripPastedContent } from "../env/pastedContent";
import { resolveWindowsProgram } from "../env/programResolution";
import { SDK_ENTRYPOINTS, SESSION_UUID_RE } from "./transcriptRead";

// ---------------------------------------------------------------------------
// [25967-26011] 插件 prompt 前缀改写（bCe 模块）
// ---------------------------------------------------------------------------

/**
 * jzt：插件 prompt 结尾说明文本（逐字）。
 */
export const PLUGIN_PROMPT_TURN_SUFFIX =
  "\n\nThis is how Claude Code surfaces a prompt a plugin submits between " +
  "turns — it starts this turn in the user's place. Address the message above.";

/** Gzt：payload 是否为 { text: 非空字符串 } 形态。 */
export function isPluginPromptPayload(payload: unknown): boolean {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "text" in payload &&
    typeof (payload as { text: unknown }).text === "string" &&
    (payload as { text: string }).text !== ""
  );
}

/** Wzt：首行是否为 "The <label> plugin sent a message:\n" 头部。 */
export function isPluginPromptHeader(headerLine: string): boolean {
  return (
    headerLine.length > 28 &&
    headerLine.startsWith("The ") &&
    headerLine.endsWith(" plugin sent a message:\n")
  );
}

/** Kzt：若 (文本, payload) 构成插件 prompt 形态，取出 { label, text }。 */
export function matchPluginPromptPrefix(
  text: string,
  payload: unknown,
): { label: string; text: string } | undefined {
  const headerLine = text.slice(0, text.indexOf("\n") + 1);
  return isPluginPromptPayload(payload) &&
    isPluginPromptHeader(headerLine) &&
    text === headerLine + (payload as { text: string }).text + PLUGIN_PROMPT_TURN_SUFFIX
    ? { label: headerLine.slice(4, -24), text: (payload as { text: string }).text }
    : undefined;
}

/** zzt：由插件名拼出标准前缀句。 */
export function pluginPromptPrefix(label: string): string {
  return `Prompt from the ${label} plugin`;
}

/** qzt：把 "The X plugin sent a message:\n" 头部改写为标准前缀 + 分隔符。 */
export function rewritePluginPromptPrefix(text: string, payload: unknown, separator: string): string {
  const matched = matchPluginPromptPrefix(text, payload);
  if (matched === undefined) return text;
  return `${pluginPromptPrefix(matched.label)}${separator}${matched.text}`;
}

/** yCe：展示态改写（分隔符固定为 ": "）。 */
export const rewritePromptForDisplay = (text: string, payload: unknown): string =>
  rewritePluginPromptPrefix(text, payload, ": ");

// ---------------------------------------------------------------------------
// [26013-26059] Zb：用户消息摘要提取（bD 模块）
// ---------------------------------------------------------------------------

/** Vzt：元内容/被打断请求前缀（跳过不计）。 */
export const META_OR_INTERRUPTED_RE =
  /^(?:\s*<[a-z][\w-]*[\s>]|\[Request interrupted by user[^\]]*\])/;

/** Yzt：<command-name> 捕获。 */
export const COMMAND_NAME_RE = /<command-name>(.*?)<\/command-name>/;

/** BASH_INPUT_RE：bash 透传输入标记。 */
const BASH_INPUT_RE = /<bash-input>([\s\S]*?)<\/bash-input>/;

/** Zb 的摘要状态（命令回退名累积）。 */
export interface UserSummaryState {
  commandFallback: string;
}

/**
 * Zb → extractUserMessageSummary：从一条已解析的 transcript 记录提取用户消息摘要。
 * mode："stored"（原始内容）或 "shown"（对纯文本 content 应用插件 prompt 前缀改写）。
 * 控制流忠实（@26013-26051）：tool_result 即刻终止返回 undefined；
 * <command-name> 记入 state.commandFallback；<bash-input> 返回 "! <cmd>"；
 * 元内容/被打断前缀跳过；超 200 字符截断加 "…"。
 */
export function extractUserMessageSummary(
  entry: any,
  state: UserSummaryState,
  mode: "stored" | "shown" = "stored",
): string | undefined {
  if (entry.type !== "user") return;
  if (entry.isMeta === true || entry.isCompactSummary === true) return;
  const message = entry.message;
  if (!message) return;
  const content = message.content;
  const shown =
    mode === "shown" && typeof content === "string"
      ? rewritePromptForDisplay(content, entry.pluginPrompt)
      : content;
  const wasRewritten = shown !== content;
  const texts: string[] = [];
  if (typeof shown === "string") {
    texts.push(shown);
  } else if (Array.isArray(content)) {
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "tool_result") return;
      if (block.type === "text" && typeof block.text === "string") texts.push(block.text);
    }
  }
  for (const raw of texts) {
    let text = stripPastedContent(raw)
      .replaceAll(
        `
`,
        " ",
      )
      .trim();
    if (!text) continue;
    const command = wasRewritten ? null : COMMAND_NAME_RE.exec(text);
    if (command) {
      if (!state.commandFallback) state.commandFallback = command[1];
      continue;
    }
    const bashInput = wasRewritten ? null : BASH_INPUT_RE.exec(text);
    if (bashInput) return `! ${bashInput[1].trim()}`;
    if (META_OR_INTERRUPTED_RE.test(text)) continue;
    if (text.length > 200) text = truncateHeadUtf16(text, 200).trim() + "…";
    return text;
  }
  return;
}

// [还原省略] bD 模块装配（@26052-26059）仅为正则初始化声明，随上文字段生效。

// ---------------------------------------------------------------------------
// [26061-26086] If：git worktree 列举（Xb 模块）
// ---------------------------------------------------------------------------

const childProcess = { execFile };
const utilModule = { promisify };
/** Zzt：promisify(execFile)。 */
const execFileAsync = utilModule.promisify(childProcess.execFile);

/**
 * YP（@22786）→ isBareXcodeGitStub：darwin 下 /usr/bin/git 是否为未装 CLT 的存根。
 * [还原省略→本地补齐] 原符号属 ob/ZK 模块（@22786-22811），此处逐行还原实现。
 */
function isBareXcodeGitStub(gitPath: string, env: NodeJS.ProcessEnv): boolean {
  if (process.platform !== "darwin" || Boolean(env.DEVELOPER_DIR)) return false;
  try {
    return (
      (gitPath.includes("/")
        ? gitPath
        : (env.PATH ?? "")
            .split(":")
            .filter((entry) => pathMod.isAbsolute(entry))
            .map((entry) => pathMod.join(entry, gitPath))
            .find((candidate) => fsSync.existsSync(candidate))) === "/usr/bin/git" &&
      fsSync.statSync("/Library/Developer/CommandLineTools", { throwIfNoEntry: false }) === undefined &&
      fsSync.lstatSync("/var/db/xcode_select_link", { throwIfNoEntry: false }) === undefined &&
      !fsSync.readdirSync("/Applications").some((name) => /^Xcode.*\.app$/i.test(name))
    );
  } catch {
    return false;
  }
}

/**
 * If → listWorktreePaths：`git worktree list --porcelain`，返回 worktree 路径列表
 * （禁用 hooks 与 fsmonitor；超时 5s；darwin 存根 git 直接判空）。
 */
export async function listWorktreePaths(cwd: string): Promise<string[]> {
  const gitPath = resolveWindowsProgram("git");
  if (gitPath === null || isBareXcodeGitStub(gitPath, process.env)) return [];
  try {
    const { stdout } = await execFileAsync(
      gitPath,
      ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=", "worktree", "list", "--porcelain"],
      { cwd, timeout: 5000, windowsHide: true },
    );
    if (!stdout) return [];
    return stdout
      .split(
        `
`,
      )
      .filter((line: string) => line.startsWith("worktree "))
      .map((line: string) => normalizePathDarwin(line.slice(9)));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// [26087-26264] 行内 JSON 字段提取族
// ---------------------------------------------------------------------------

/**
 * vD → isSdkOrDaemonEntry：head/tail 文本是否表明 SDK 或 daemon 会话。
 * entrypoint 命中 SDK_ENTRYPOINTS（Xzt）即真；否则在首个含 "parentUuid" 的行
 * （或全文）上取 sessionKind，为 daemon / daemon-worker 即真。
 */
export function isSdkOrDaemonEntry(headText: string, tailText: string): boolean {
  const entrypoint = extractFirstJsonStringField(headText, "entrypoint") ?? extractLastJsonStringField(tailText, "entrypoint");
  if (entrypoint && SDK_ENTRYPOINTS.has(entrypoint)) return true;
  const parentLine = headText
    .split(
      `
`,
    )
    .find((line) => line.includes('"parentUuid":')) ?? headText;
  const sessionKind = extractFirstJsonStringField(parentLine, "sessionKind");
  return sessionKind === "daemon" || sessionKind === "daemon-worker";
}

/** cn → validSessionId：UUID 形态校验（$o 模块 @26971 的 Jzt → SESSION_UUID_RE）。 */
export function validSessionId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return SESSION_UUID_RE.test(value) ? value : null;
}

/**
 * ICe → decodeJsonStringEscapes：含反斜杠的片段按 JSON 字符串语义解码；
 * 解析失败原样返回。
 */
export function decodeJsonStringEscapes(fragment: string): string {
  if (!fragment.includes("\\")) return fragment;
  try {
    return JSON.parse(`"${fragment}"`) as string;
  } catch {
    return fragment;
  }
}

/**
 * Jb → extractFirstJsonStringField：按 `"key":"` 与 `"key": "` 两种形态取
 * 第一个出现的字符串值（扫描时跳过 `\\` 转义对）。
 */
export function extractFirstJsonStringField(text: string, key: string): string | undefined {
  const patterns = [`"${key}":"`, `"${key}": "`];
  for (const pattern of patterns) {
    const at = text.indexOf(pattern);
    if (at < 0) continue;
    const valueStart = at + pattern.length;
    let cursor = valueStart;
    while (cursor < text.length) {
      if (text[cursor] === "\\") {
        cursor += 2;
        continue;
      }
      if (text[cursor] === '"') return decodeJsonStringEscapes(text.slice(valueStart, cursor));
      cursor++;
    }
  }
  return;
}

/**
 * Fo → extractLastJsonStringField：同上两形态，但扫描全部出现位置，
 * 保留起始下标最大的值。
 */
export function extractLastJsonStringField(text: string, key: string): string | undefined {
  const patterns = [`"${key}":"`, `"${key}": "`];
  let best: string | undefined;
  let bestAt = -1;
  for (const pattern of patterns) {
    let searchFrom = 0;
    for (;;) {
      const at = text.indexOf(pattern, searchFrom);
      if (at < 0) break;
      const valueStart = at + pattern.length;
      let cursor = valueStart;
      while (cursor < text.length) {
        if (text[cursor] === "\\") {
          cursor += 2;
          continue;
        }
        if (text[cursor] === '"') {
          if (at > bestAt) {
            best = decodeJsonStringEscapes(text.slice(valueStart, cursor));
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

/**
 * wD → extractLastLineJsonStringField：自尾部按行回溯，找含 `"key":`（可选
 * `"type":"<type>"` 限定）的行并 JSON.parse 取值。
 * 参数序与 bundle 一致：wD(text, type, key) —— 第 2 参为 type 限定，第 3 参为字段名。
 */
export function extractLastLineJsonStringField(
  text: string,
  typeName: string | undefined,
  key: string,
): string | undefined {
  return lastLineFieldBackwardImpl(text, typeName, key);
}

/** Qzt：wD 的实现体（参数序：文本, type 限定, key）。 */
function lastLineFieldBackwardImpl(text: string, typeName: string | undefined, key: string): string | undefined {
  const typeNeedle = typeName === undefined ? undefined : `"type":"${typeName}"`;
  const keyNeedle = `"${key}":`;
  let end = text.length;
  while (end > 0) {
    const lineStart = text.lastIndexOf(
      `
`,
      end - 1,
    );
    const line = text.slice(lineStart + 1, end);
    end = lineStart;
    if (line.includes(keyNeedle) && (typeNeedle === undefined || line.includes(typeNeedle))) {
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null && (typeName === undefined || parsed.type === typeName)) {
          const value = parsed[key];
          if (typeof value === "string") return value;
        }
      } catch {}
    }
    if (lineStart < 0) break;
  }
  return;
}

/**
 * b3 → extractForwardLineJsonStringField：自头按行前向扫描，首个含 `"key":`
 * 且可解析出字符串值的行生效。
 */
export function extractForwardLineJsonStringField(text: string, key: string): string | undefined {
  const needle = `"${key}":`;
  let offset = 0;
  while (offset < text.length) {
    const lineEnd = text.indexOf(
      `
`,
      offset,
    );
    const line = lineEnd < 0 ? text.slice(offset) : text.slice(offset, lineEnd);
    offset = lineEnd < 0 ? text.length : lineEnd + 1;
    if (line.includes(needle)) {
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null) {
          const value = parsed[key];
          if (typeof value === "string") return value;
        }
      } catch {}
    }
  }
  return;
}

/**
 * eGt → hoverRestOptionsFromSource：源对象带 realWorkspacePath（实路径解析器，
 * 返回 { ok, value: { found, path } }）时构造 { hoverRestOn, realPath } 选项，否则 undefined。
 */
export function hoverRestOptionsFromSource(
  source:
    | { realWorkspacePath?: (pathText: string) => Promise<{ ok: boolean; value: { found: boolean; path: string } }> }
    | undefined,
  hoverRestOn: boolean,
): import("./transcriptRead").RealPathRestOptions | undefined {
  return source?.realWorkspacePath === undefined
    ? undefined
    : { hoverRestOn, realPath: source.realWorkspacePath };
}

/**
 * CD → extractFirstUserSummaryFromText：在整段 transcript 文本中按行前向扫描
 * 用户记录（剔除 tool_result / isMeta / isCompactSummary），返回首条摘要；
 * 无命中时返回 commandFallback（<command-name> 的首见值）。
 */
export function extractFirstUserSummaryFromText(text: string, mode: "stored" | "shown" = "stored"): string {
  let offset = 0;
  const state: UserSummaryState = { commandFallback: "" };
  while (offset < text.length) {
    const lineEnd = text.indexOf(
      `
`,
      offset,
    );
    const line = lineEnd >= 0 ? text.slice(offset, lineEnd) : text.slice(offset);
    offset = lineEnd >= 0 ? lineEnd + 1 : text.length;
    if (!line.includes('"type":"user"') && !line.includes('"type": "user"')) continue;
    if (line.includes('"tool_result"')) continue;
    if (line.includes('"isMeta":true') || line.includes('"isMeta": true')) continue;
    if (line.includes('"isCompactSummary":true') || line.includes('"isCompactSummary": true')) continue;
    try {
      const parsed = JSON.parse(line);
      const summary = extractUserMessageSummary(parsed, state, mode);
      if (summary !== undefined) return summary;
    } catch {
      continue;
    }
  }
  return state.commandFallback;
}

/**
 * xD → detectFirstUserMediaType：前向找首个用户记录中的 image/document 类型，
 * 返回 "Image" / "Document"，找不到返回 ""。
 */
export function detectFirstUserMediaType(text: string): string {
  let offset = 0;
  while (offset < text.length) {
    const lineEnd = text.indexOf(
      `
`,
      offset,
    );
    const line = lineEnd >= 0 ? text.slice(offset, lineEnd) : text.slice(offset);
    offset = lineEnd >= 0 ? lineEnd + 1 : text.length;
    if (!line.includes('"type":"user"') && !line.includes('"type": "user"')) continue;
    if (line.includes('"tool_result"')) continue;
    if (line.includes('"isMeta":true') || line.includes('"isMeta": true')) continue;
    if (line.includes('"type":"image"') || line.includes('"type": "image"')) return "Image";
    if (line.includes('"type":"document"') || line.includes('"type": "document"')) return "Document";
  }
  return "";
}

/**
 * DCe → extractFirstUserSummaryFromRecords：对已解析记录数组取首条摘要；
 * 无命中返回 commandFallback。
 */
export function extractFirstUserSummaryFromRecords(
  records: unknown[],
  mode: "stored" | "shown" = "stored",
): string {
  const state: UserSummaryState = { commandFallback: "" };
  for (const record of records) {
    if (typeof record !== "object" || record === null) continue;
    const summary = extractUserMessageSummary(record, state, mode);
    if (summary !== undefined) return summary;
  }
  return state.commandFallback;
}
