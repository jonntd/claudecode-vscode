/**
 * sessionMetaParse.ts —— 内嵌 CLI 存储层：会话目录解析 + 项目目录缓存 + sidecar
 * custom-title 读取 + transcript 尾部 "continued-in" 跨会话续接探测 + 大 jsonl 快速
 * 扫描（"parentUuid": 判定截断/合法性）+ 会话元数据快照解析（存储层后半 2/6）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [84312-84317]  pOn/fOn → projectsRootDir/projectDirNameOfPath
 *   - [84318-84335]  C2e/teo → SessionDirCache（projectDirCache + agentTranscriptSubdirs）
 *                    与其 per-key memo 实例（mo → PerKeyMemo 邻接补录 @66970-66981）
 *   - [84335-84341]  mOn/hOn/gOn → CUSTOM_TITLE_MAX_CHARS（200）/stripControlChars/
 *                    sanitizeCustomTitle（mFe @73163-73165 邻接补录 → collapseFormattingChars）
 *   - [84342-84359]  _On/yOn → MAX_SIDECAR_DEPTH（6）/sidecarKeyForCustomTitlePath
 *   - [84360-84396]  bOn/SOn/A2e/EOn → customTitleSchema/customTitlePathFor/readCustomTitle/
 *                    readCustomTitleRaw（$u → isDisklessSession 邻接引）
 *   - [84397-84399]  gn → isPlainObject
 *   - [84400-84439]  RLe/vOn/wOn/COn/xOn → CONTINUED_IN_MARKER/continuedInSchema/
 *                    assistantTailSchema/detectContinuedInSessionId/isTerminalAssistantLine
 *   - [84440-84447]  AOn → transcriptContinuedTargetExists
 *   - [84445-84478]  xA/TOn/OLe/kOn → PARENT_UUID_MARKER/PARENT_UUID_SCAN_LIMIT（16 MiB）/
 *                    PARENT_UUID_CHUNK_BYTES（1 MiB）/headTailHasParentUuid
 *   - [84479-84516]  O1 → sessionMetaFromSnapshot
 *   - [84517-84523]  ROn → listScanProjectKeyOf
 *
 * 原始压缩符号 → 新命名对照：
 *   pOn → projectsRootDir          fOn → projectDirNameOfPath
 *   C2e → SessionDirCache          teo → sessionDirCacheMemo
 *   mo  → PerKeyMemo（@66970-66981 同体邻接补录）
 *   mOn → CUSTOM_TITLE_MAX_CHARS   hOn → stripControlChars
 *   gOn → sanitizeCustomTitle      mFe → collapseFormattingChars
 *   _On → MAX_SIDECAR_DEPTH        yOn → sidecarKeyForCustomTitlePath
 *   bOn → customTitleSchema        SOn → customTitlePathFor
 *   A2e → readCustomTitle          EOn → readCustomTitleRaw
 *   gn  → isPlainObject            RLe → CONTINUED_IN_MARKER
 *   vOn → continuedInSchema        wOn → assistantTailSchema
 *   COn → detectContinuedInSessionId   xOn → isTerminalAssistantLine
 *   AOn → transcriptContinuedTargetExists
 *   xA  → PARENT_UUID_MARKER       TOn → PARENT_UUID_SCAN_LIMIT
 *   OLe → PARENT_UUID_CHUNK_BYTES  kOn → headTailHasParentUuid
 *   O1  → sessionMetaFromSnapshot  ROn → listScanProjectKeyOf
 *   fm  → claudeConfigDir（../cli-runtime/cliSpanFilters）
 *   J7/i_/m_/o2e → isJsonlName/isValidKeySegment/keys/validateKey（storageKeys 同体）
 *   Rc  → projectsDir（./projectDirs 同体）  $u → isDisklessSession（core/sessionContext）
 *   l1/FT/UT → readHeadTailSnapshot/hoverOptionsFromSource/transcriptBackendKeyForPath
 *   am → parseSessionUuid   Hwn → extractFirstPromptFromTranscript（transcriptWrite 同体）
 *   WA/xc/L7 → scanFirstStringField/scanLastStringField/lastLineFieldValue
 *   QFe → extractUserMessageSummary（../storage/pluginPrompt）
 *
 * 注入点：
 *   1. bOn/vOn/wOn（zod schema，vendor 78344-83093 区间跳过）——按同语义手写校验器
 *      （customTitle: string；{ type: "continued-in", continuedInSessionId: string }；
 *      { type: "assistant", isApiErrorMessage?, message?{ stop_reason? } }）。
 *   2. EOn 的后端 readText（原文 t.readText([key])，TranscriptStorageBackend 索引签名
 *      之外成员）——经 any 通道透传，运行时形态不变。
 *
 * [还原省略] 无。
 */

import { constants as fsConstants } from "fs";
import * as fsPromises from "fs/promises";
import * as pathMod from "path";
import { claudeConfigDir } from "../cli-runtime/cliSpanFilters";
import { isDisklessSession } from "../core/sessionContext";
import { extractUserMessageSummary } from "../storage/pluginPrompt";
import { isJsonlName, isValidKeySegment, keys, validateKey } from "../storage/storageKeys";
import { extractFirstPromptFromTranscript } from "./transcriptWrite";
import {
  hoverOptionsFromSource,
  isHoverRestEnabled,
  transcriptBackendKeyForPath,
} from "./streamMerge";
import type { TranscriptEntry } from "./streamMerge";
import { HEAD_TAIL_WINDOW, readHeadTailSnapshot } from "./transcriptReadFast";
import {
  firstLineFieldValue,
  lastLineFieldValue,
  parseSessionUuid,
  scanFirstStringField,
  scanLastStringField,
} from "./transcriptFields";
import { projectsDir } from "./projectDirs";

// ---------------------------------------------------------------------------
// [84312-84335] 会话目录解析 + 项目目录缓存
// ---------------------------------------------------------------------------

/** pOn（@84312-84314）→ projectsRootDir：<configDir>/projects（与 Rc/projectsDir 同体）。 */
export function projectsRootDir(): string {
  return pathMod.join(claudeConfigDir(), "projects");
}

/** fOn（@84315-84317）→ projectDirNameOfPath：直接位于 projects 之下的一级子目录名。 */
export function projectDirNameOfPath(dirPath: string): string | undefined {
  return pathMod.dirname(dirPath) === projectsRootDir() ? pathMod.basename(dirPath) : undefined;
}

/**
 * mo（@66970-66981）→ PerKeyMemo：per-key 惰性实例缓存（WeakMap 承载，同 key 复用）。
 * [邻接补录] 原文位于 @66970-66981（区间外），为 teo 的直接依赖。
 */
class PerKeyMemo<T> {
  #factory: () => T;
  #instances = new WeakMap<object, T>();
  constructor(factory: () => T) {
    this.#factory = factory;
  }
  of(key: object): T {
    const known = this.#instances.get(key);
    if (known !== undefined) return known;
    const created = this.#factory();
    this.#instances.set(key, created);
    return created;
  }
}

/** C2e（@84318-84333）→ SessionDirCache：项目目录/sidecar 子目录缓存。 */
export class SessionDirCache {
  projectDirCache = new Map<string, string>();
  agentTranscriptSubdirs = new Map<string, string>();
  cacheProjectDir(key: string, dir: string): void {
    this.projectDirCache.set(key, dir);
  }
  clearProjectDirCache(): void {
    this.projectDirCache.clear();
  }
  setAgentTranscriptSubdir(key: string, subdir: string): void {
    this.agentTranscriptSubdirs.set(key, subdir);
  }
  clearAgentTranscriptSubdir(key: string): void {
    this.agentTranscriptSubdirs.delete(key);
  }
}

/** teo（@84334）→ sessionDirCacheMemo：SessionDirCache 的 per-key memo 实例。 */
export const sessionDirCacheMemo = new PerKeyMemo(() => new SessionDirCache());

// ---------------------------------------------------------------------------
// [84335-84341] custom-title 清洗
// ---------------------------------------------------------------------------

/** mOn（@84335）→ CUSTOM_TITLE_MAX_CHARS：custom title 字符上限（200）。 */
export const CUSTOM_TITLE_MAX_CHARS = 200;

/** mFe（@73163-73165）→ collapseFormattingChars：控制/格式字符折叠为空格。[邻接补录 @73163] */
function collapseFormattingChars(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ");
}

/** hOn（@84336-84338）→ stripControlChars：去 C0/C1 控制字符后按码点截到 200。 */
export function stripControlChars(text: string): string {
  return [...text.replace(/[\x00-\x1f\x7f-\x9f]/g, "")].slice(0, CUSTOM_TITLE_MAX_CHARS).join("");
}

/** gOn（@84339-84341）→ sanitizeCustomTitle：trim → 折叠格式字符 → 去控制字符截断 → trim。 */
export function sanitizeCustomTitle(text: string): string {
  return stripControlChars(collapseFormattingChars(text.trim())).trim();
}

// ---------------------------------------------------------------------------
// [84342-84359] sidecar key 推导（custom-title.json 路径 → 键）
// ---------------------------------------------------------------------------

/** _On（@84342）→ MAX_SIDECAR_DEPTH：sidecar 键的最大段深（6，与 storageKeys J4t 同值）。 */
export const MAX_SIDECAR_DEPTH = 6;

/**
 * yOn（@84343-84359）→ sidecarKeyForCustomTitlePath：把 custom-title.json 的绝对路径
 * 回溯到 projects 根，收集 ≤6 段（越界即弃）；段全部过 isValidKeySegment 后构造
 * sidecar 键（键校验失败则弃）。文件名本身是 .jsonl（J7）同样弃。
 */
export function sidecarKeyForCustomTitlePath(filePath: string): unknown | undefined {
  const fileName = pathMod.basename(filePath);
  if (isJsonlName(fileName)) return;
  const projectsRoot = projectsDir();
  const segments = [fileName];
  let dir = pathMod.dirname(filePath);
  while (dir !== projectsRoot && segments.length <= MAX_SIDECAR_DEPTH + 1) {
    const parent = pathMod.dirname(dir);
    if (parent === dir) return;
    segments.unshift(pathMod.basename(dir));
    dir = parent;
  }
  if (dir !== projectsRoot || segments.length < 3) return;
  const [projectKey, sessionId, ...relPath] = segments;
  if (!isValidKeySegment(projectKey) || !isValidKeySegment(sessionId) || relPath.length === 0 || !relPath.every(isValidKeySegment))
    return;
  const key = keys.sidecar(projectKey, sessionId, relPath);
  return validateKey(key) === undefined ? key : undefined;
}

// ---------------------------------------------------------------------------
// [84360-84396] custom-title.json 读取
// ---------------------------------------------------------------------------

/**
 * bOn（@84360）→ customTitleSchema：zod ce(() => Q({ customTitle: O() })) 的同语义手写
 * 校验器（customTitle 须为 string；多余字段如 zod 默认剥离般忽略）。
 * [还原省略] zod schema 本体（vendor 78344-83093 区间跳过）。
 */
function customTitleSchema() {
  return {
    safeParse(value: unknown): { success: true; data: { customTitle: string } } | { success: false } {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return { success: false };
      const customTitle = (value as Record<string, unknown>).customTitle;
      if (typeof customTitle !== "string") return { success: false };
      return { success: true, data: { customTitle } };
    },
  };
}

/** SOn（@84361-84363）→ customTitlePathFor：<transcript 同目录>/<sessionId>/custom-title.json。 */
export function customTitlePathFor(transcriptPath: string, sessionId: string): string {
  return pathMod.join(pathMod.dirname(transcriptPath), sessionId, "custom-title.json");
}

/**
 * A2e（@84364-84376）→ readCustomTitle：读 raw → JSON.parse → schema 校验 → 清洗；
 * 清洗结果为空串视为无 title（`gOn(...) || void 0`）。
 */
export async function readCustomTitle(transcriptPath: string, sessionId: string, backend?: any): Promise<string | undefined> {
  const raw = await readCustomTitleRaw(customTitlePathFor(transcriptPath, sessionId), backend);
  if (raw === undefined) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  const validated = customTitleSchema().safeParse(parsed);
  if (!validated.success) return;
  return sanitizeCustomTitle(validated.data.customTitle) || undefined;
}

/**
 * EOn（@84377-84396）→ readCustomTitleRaw：hoverRest 激活且路径可推导 sidecar 键 →
 * 后端 readText；diskless（$u）→ 放弃；否则 fs 读 utf8。任何失败静默为 undefined。
 */
async function readCustomTitleRaw(titlePath: string, backend?: any): Promise<string | undefined> {
  if (isHoverRestEnabled() && backend !== undefined) {
    try {
      const key = sidecarKeyForCustomTitlePath(titlePath);
      if (key !== undefined) {
        const read = await backend.readText([key]);
        if (!read.ok) return;
        const item = read.value.items[0];
        return item.found ? item.value : undefined;
      }
    } catch {
      return;
    }
  }
  if (isDisklessSession()) return;
  try {
    return await fsPromises.readFile(titlePath, "utf8");
  } catch {
    return;
  }
}

// ---------------------------------------------------------------------------
// [84397-84439] continued-in 尾部探测
// ---------------------------------------------------------------------------

/** gn（@84397-84399）→ isPlainObject：非数组对象判定。 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** RLe（@84400）→ CONTINUED_IN_MARKER：跨会话续接行标记（逐字）。 */
export const CONTINUED_IN_MARKER = '"type":"continued-in"';

/**
 * vOn（@84400-84402）→ continuedInSchema：{ type: "continued-in", continuedInSessionId: string }
 * 的同语义手写校验器。[还原省略] zod schema 本体。
 */
function continuedInSchema() {
  return {
    safeParse(value: unknown): { success: true; data: { type: "continued-in"; continuedInSessionId: string } } | { success: false } {
      if (!isPlainObject(value)) return { success: false };
      if (value.type !== "continued-in") return { success: false };
      if (typeof value.continuedInSessionId !== "string") return { success: false };
      return { success: true, data: { type: "continued-in", continuedInSessionId: value.continuedInSessionId } };
    },
  };
}

/**
 * wOn（@84403-84408）→ assistantTailSchema：尾行 assistant 形态
 * （{ type: "assistant", isApiErrorMessage?: boolean, message?: { stop_reason?: string | null } }）
 * 的同语义手写校验器。[还原省略] zod schema 本体。
 */
function assistantTailSchema() {
  return {
    safeParse(
      value: unknown,
    ): { success: true; data: { type: "assistant"; isApiErrorMessage?: boolean; message?: { stop_reason?: string | null } } } | { success: false } {
      if (!isPlainObject(value)) return { success: false };
      if (value.type !== "assistant") return { success: false };
      if (value.isApiErrorMessage !== undefined && typeof value.isApiErrorMessage !== "boolean") return { success: false };
      if (value.message === undefined) return { success: true, data: { type: "assistant" } };
      if (!isPlainObject(value.message)) return { success: false };
      const stopReason = value.message.stop_reason;
      if (stopReason !== undefined && stopReason !== null && typeof stopReason !== "string") return { success: false };
      return {
        success: true,
        data: {
          type: "assistant",
          ...(value.isApiErrorMessage !== undefined && { isApiErrorMessage: value.isApiErrorMessage as boolean }),
          message: { ...(stopReason !== undefined && { stop_reason: stopReason as string | null }) },
        },
      };
    },
  };
}

/**
 * COn（@84409-84434）→ detectContinuedInSessionId：自尾行向首逐行扫描 tail 文本。
 * 快速预判不含 CONTINUED_IN_MARKER 即弃；含续接标记的行经 schema 校验出 sessionId
 * （parseSessionUuid 清洗，非法 → undefined）；含 user/assistant 的行按
 * isTerminalAssistantLine 判定"会话仍在本文件继续"→ 返回 undefined（停止续接）。
 */
export function detectContinuedInSessionId(tailText: string): string | undefined {
  if (!tailText.includes(CONTINUED_IN_MARKER)) return;
  let cursor = tailText.length;
  while (cursor > 0) {
    const newlineAt = tailText.lastIndexOf("\n", cursor - 1);
    const line = tailText.slice(newlineAt + 1, cursor);
    cursor = newlineAt;
    const isContinuedIn = line.includes(CONTINUED_IN_MARKER);
    const isUserOrAssistant = line.includes('"type":"user"') || line.includes('"type":"assistant"');
    if (isContinuedIn || isUserOrAssistant)
      try {
        const parsed = JSON.parse(line);
        if (isContinuedIn) {
          const validated = continuedInSchema().safeParse(parsed);
          if (validated.success) return parseSessionUuid(validated.data.continuedInSessionId) ?? undefined;
        }
        if (isUserOrAssistant && isTerminalAssistantLine(parsed)) return;
      } catch {}
    if (newlineAt < 0) break;
  }
  return;
}

/**
 * xOn（@84435-84439）→ isTerminalAssistantLine：assistant 行是否为本会话的"终结行"
 * （非 api error 且带 string stop_reason）；非 assistant 形态则回退到
 * extractUserMessageSummary（QFe，commandFallback 命中即视作 user 终结行）。
 */
function isTerminalAssistantLine(parsed: unknown): boolean {
  const validated = assistantTailSchema().safeParse(parsed);
  if (validated.success)
    return validated.data.isApiErrorMessage !== true && typeof validated.data.message?.stop_reason === "string";
  return isPlainObject(parsed) && extractUserMessageSummary(parsed as TranscriptEntry, { commandFallback: "" }) !== undefined;
}

// ---------------------------------------------------------------------------
// [84440-84478] 续接目标存在性 + 大 jsonl 快速扫描
// ---------------------------------------------------------------------------

/**
 * AOn（@84440-84447）→ transcriptContinuedTargetExists：续接目标 <dir>/<sessionId>.jsonl
 * 的 head/tail 快照可读且其（必要时全文件）含 '"parentUuid":' 标记。
 */
export async function transcriptContinuedTargetExists(
  transcriptPath: string,
  continuedSessionId: string,
  backend?: any,
): Promise<boolean> {
  const targetPath = pathMod.join(pathMod.dirname(transcriptPath), `${continuedSessionId}.jsonl`);
  const snapshot = await readHeadTailSnapshot(targetPath, hoverOptionsFromSource(transcriptBackendKeyForPath(targetPath, backend)));
  return snapshot !== null && (await headTailHasParentUuid(targetPath, snapshot.head, snapshot.tail, snapshot.size, backend));
}

/** xA（@84445）→ PARENT_UUID_MARKER：parentUuid 快速判定标记（逐字）。 */
export const PARENT_UUID_MARKER = '"parentUuid":';

/** TOn（@84446）→ PARENT_UUID_SCAN_LIMIT：全文件扫描上限 16 MiB。 */
export const PARENT_UUID_SCAN_LIMIT = 16777216;

/** OLe（@84447）→ PARENT_UUID_CHUNK_BYTES：分块读取粒度 1 MiB。 */
export const PARENT_UUID_CHUNK_BYTES = 1048576;

/**
 * kOn（@84448-84478）→ headTailHasParentUuid：截断/合法性判定。
 * head 或 tail 已含标记 → true；文件 ≤ HEAD_TAIL_WINDOW（65536）→ false（快照即全文件，
 * 无标记即无 parentUuid）；hoverRest 后端键可解析 → true；否则非 win32 以
 * O_RDONLY|O_NOFOLLOW|O_NONBLOCK 打开（先 lstat 验 regular file）滑窗扫描至
 * 16 MiB：命中标记 → true；EOF 未命中 → false；扫满 16 MiB → true。
 * 任何异常 → false。
 */
async function headTailHasParentUuid(
  filePath: string,
  headText: string,
  tailText: string,
  fileSize: number,
  backend?: any,
): Promise<boolean> {
  if (headText.includes(PARENT_UUID_MARKER) || tailText.includes(PARENT_UUID_MARKER)) return true;
  if (fileSize <= HEAD_TAIL_WINDOW) return false;
  if (transcriptBackendKeyForPath(filePath, backend) !== undefined) return true;
  try {
    const noFollowPlatform = process.platform !== "win32";
    if (!noFollowPlatform && !(await fsPromises.lstat(filePath)).isFile()) return false;
    const handle = await fsPromises.open(
      filePath,
      noFollowPlatform
        ? fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW | fsConstants.O_NONBLOCK
        : fsConstants.O_RDONLY,
    );
    try {
      if (!(await handle.stat()).isFile()) return false;
      const buffer = Buffer.allocUnsafe(PARENT_UUID_CHUNK_BYTES + PARENT_UUID_MARKER.length);
      let keep = 0;
      let scanned = 0;
      while (scanned < PARENT_UUID_SCAN_LIMIT) {
        const { bytesRead } = await handle.read(buffer, keep, PARENT_UUID_CHUNK_BYTES, scanned);
        if (bytesRead === 0) return false;
        const filled = keep + bytesRead;
        if (buffer.subarray(0, filled).includes(PARENT_UUID_MARKER)) return true;
        keep = Math.min(PARENT_UUID_MARKER.length, filled);
        buffer.copyWithin(0, filled - keep, filled);
        scanned += bytesRead;
      }
      return true;
    } finally {
      await handle.close();
    }
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// [84479-84523] 会话元数据快照解析
// ---------------------------------------------------------------------------

/** O1 的入参快照形态（原文 t = l1 的产物 + mtime/size 直取）。 */
export interface SessionSnapshot {
  head: string;
  tail: string;
  mtime: number;
  size: number;
}

/** O1（@84479-84516）→ sessionMetaFromSnapshot 的返回形态。 */
export interface SessionMeta {
  sessionId: string;
  summary: string;
  lastModified: number;
  fileSize: number;
  customTitle?: string;
  firstPrompt?: string;
  gitBranch?: string;
  cwd?: string;
  tag?: string;
  createdAt?: number;
}

/**
 * O1（@84479-84516）→ sessionMetaFromSnapshot：head/tail 快照 → 会话元数据。
 * 首行 sidechain 会话（"isSidechain":true 带/不带空格）→ null；
 * title 优先级：tail customTitle → sidecar customTitle → head customTitle →
 * tail aiTitle → head aiTitle；firstPrompt = Hwn(head)；createdAt = head timestamp
 * 可解析时的时间戳；summary = title || tail lastPrompt || tail summary ||
 * firstPrompt || jwn(head)（"Image"/"Document" 兜底）；无 summary → null；
 * gitBranch = tail || head；cwd = tail relocated/relocatedCwd || head cwd ||
 * projectPath；tag = tail 中最后一条 '"type":"tag"' 行的 tag 字段。
 */
export function sessionMetaFromSnapshot(
  sessionId: string,
  snapshot: SessionSnapshot,
  projectPath: string | undefined,
  customTitle: string | undefined,
): SessionMeta | null {
  const { head, tail, mtime, size } = snapshot;
  const firstNewline = head.indexOf("\n");
  const headFirstLine = firstNewline >= 0 ? head.slice(0, firstNewline) : head;
  if (headFirstLine.includes('"isSidechain":true') || headFirstLine.includes('"isSidechain": true')) return null;
  const title =
    scanLastStringField(tail, "customTitle") || customTitle || scanLastStringField(head, "customTitle") || scanLastStringField(tail, "aiTitle") || scanLastStringField(head, "aiTitle") || undefined;
  const firstPrompt = extractFirstPromptFromTranscript(head) || undefined;
  const headTimestamp = scanFirstStringField(head, "timestamp");
  let createdAt: number | undefined;
  if (headTimestamp) {
    const parsed = Date.parse(headTimestamp);
    if (!Number.isNaN(parsed)) createdAt = parsed;
  }
  const summary = title || scanLastStringField(tail, "lastPrompt") || scanLastStringField(tail, "summary") || firstPrompt || summaryFallbackOf(head);
  if (!summary) return null;
  const gitBranch = scanLastStringField(tail, "gitBranch") || scanFirstStringField(head, "gitBranch") || undefined;
  const cwd = lastLineFieldValue(tail, "relocated", "relocatedCwd") || scanFirstStringField(head, "cwd") || projectPath || undefined;
  // 原文 .findLast(...)（ES2023）——以反向遍历等价实现
  const tailLines = tail.split("\n");
  let tagLine: string | undefined;
  for (let index = tailLines.length - 1; index >= 0; index--) {
    const line = tailLines[index];
    if (line.includes('"type":"tag"') && line.includes('"tag":"')) {
      tagLine = line;
      break;
    }
  }
  const tag = tagLine ? scanLastStringField(tagLine, "tag") || undefined : undefined;
  return {
    sessionId,
    summary,
    lastModified: mtime,
    fileSize: size,
    customTitle: title,
    firstPrompt,
    gitBranch,
    cwd,
    tag,
    createdAt,
  };
}

/**
 * jwn（@77615-77631）→ summaryFallbackOf：head 逐行前向扫描 user 行（跳过
 * tool_result/isMeta），命中 image → "Image"、document → "Document"，否则空串。
 * [邻接补录 @77615-77631]（O1 的直接依赖，与 jwn 同体）。
 */
function summaryFallbackOf(headText: string): string {
  let offset = 0;
  while (offset < headText.length) {
    const newlineAt = headText.indexOf("\n", offset);
    const line = newlineAt >= 0 ? headText.slice(offset, newlineAt) : headText.slice(offset);
    offset = newlineAt >= 0 ? newlineAt + 1 : headText.length;
    if (!line.includes('"type":"user"') && !line.includes('"type": "user"')) continue;
    if (line.includes('"tool_result"')) continue;
    if (line.includes('"isMeta":true') || line.includes('"isMeta": true')) continue;
    if (line.includes('"type":"image"') || line.includes('"type": "image"')) return "Image";
    if (line.includes('"type":"document"') || line.includes('"type": "document"')) return "Document";
  }
  return "";
}

/**
 * ROn（@84517-84523）→ listScanProjectKeyOf：projects 一级目录名且过键段校验者
 * 作为后端 listScan 的 projectKey。
 */
export function listScanProjectKeyOf(dirPath: string): string | undefined {
  const projectKey = projectDirNameOfPath(dirPath);
  return projectKey !== undefined && isValidKeySegment(projectKey) ? projectKey : undefined;
}
