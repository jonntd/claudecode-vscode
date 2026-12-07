/**
 * sessionListPipeline —— CLI 侧会话列表枚举管线（原始符号:
 * bundle.pretty.js 110177-110995）。
 *
 * 职责：
 *   A. **custom-title 与 continued-in**：标题消毒（控制符剔除 + 200 上限）、
 *      custom-title.json 读取（hover 后端/文件双路）、continued-in 尾扫
 *      （stop_reason/错误消息守卫）、parentUuid 深扫（16MiB 预算）
 *   B. **会话枚举管线**：目录枚举（后端 scope/文件系统双路）→ 行构建
 *      （tX：customTitle/firstPrompt/gitBranch/cwd/tag/createdAt 六字段）→
 *      relocated 检查 → 32 批分页富化（mtime+sessionId 稳定排序）→ 去重
 *      （lastModified 最优）；orchestration 三入口（YKe 列表 / ZKe 单会话 /
 *      qKe·uQn·dQn 目录展开含 worktree 前缀重定位）
 *   C. **子代理枚举**：subagents 目录树递归（文件/后端 scope 双路）→
 *      transcript 键/侧车键构造 → 子代理 transcript 读取（行解析 → 主链回溯 →
 *      注水 → agent 入口整形，toolUseId/parentAgentId 从 .meta.json 侧车取）
 *
 * 命名对照：
 *   MKe→isMathRenderingEvent  ZJn→projectsRootDir(复用 sessionMetaParse)
 *   UKe→projectKeyOfDirPath  FKe→ProjectDirCache  Sso→projectDirCacheMemo
 *   $Ke→TITLE_MAX_CHARS=200  XJn→stripControlAndClip  BKe→sanitizeTitle
 *   JJn→customTitleFileSchema  QJn→customTitlePathForDir
 *   uU→readCustomTitleFromFile  eQn→readTextFileOrBackend
 *   jKe→CONTINUED_IN_MARKER(复用)  tQn→continuedInSchema  nQn→assistantStopSchema
 *   GKe→continuedInSessionIdFromTail  rQn→isTerminalAssistantLine
 *   WKe→continuedTargetHasMessages  KKe→scanForParentUuid
 *   ik→PARENT_UUID_MARKER(复用)  oQn→PARENT_UUID_SCAN_LIMIT  zKe→SCAN_CHUNK
 *   tX→sessionRowFromSnapshot  iQn→projectKeyOrUndefined
 *   nX→budgetOf  _Ce→MAX_SCAN_PAGES(复用 paginateList 默认)
 *   fU→enumerateSessionsInDir  VKe→buildSessionRow
 *   sQn→ENRICH_BATCH=32  aQn→compareByMtimeThenId
 *   lQn→enrichPaged  cQn→enrichDeduped  qKe→expandDirsForPaths
 *   uQn→expandDirWithWorktrees  dQn→allProjectsRows  YKe→listSessions
 *   ZKe→readSessionRow
 *   pQn→subagentsDirFor  XKe→transcriptRelPathOf  fQn→subagentKeyOf
 *   mQn→sidecarKeyOf  hQn→enumerateSubagents  gQn→subagentScopeKeyOf
 *   _Qn→SUBAGENT_LIST_MAX_PAGES=10000  yQn→backendEnumerateSubagents
 *   bQn→parseTranscriptLinesLoose  SQn→mainChainOf  JKe→readSubagentEntries
 *   EQn→subagentEntriesFromBuffer
 *   rX→sessionsDirOf(复用 liveSessionRegistry.registryDir)
 *   ——  → Fo/CD/xD/vD/wD/b3/cn/pu/m6/np/ep/tp/du/E3/TD/C3/AD/pc/Cg/xx/Yd/w3/fu/
 *   qx/y6/b6/jx/p2/Us/Ta/Zb/We/ge/yn/jn 复用 transcriptScan/transcriptStore/
 *   queuedCommandIntent/idValidation/pluginPrompt；mc→isValidKeySegment、
 *   Mf→keys、Tg→validateKey、H3→validateKeySpecifics（storageKeys）。
 */

import * as fsPromises from "fs/promises";
import * as fsSync from "fs";
import * as path from "path";
import { z } from "zod";
import {
  scanHeadTailField as Fo,
  firstPromptFromHead as CD,
  firstAttachmentKind as xD,
  headTailIsSidechainOrDaemon as vD,
  scanTailTyped,
  scanRawTextField as Jb,
  SESSION_UUID_RE,
  readHeadTailSnapshot as pu,
  parseTranscriptEntries as parseEntriesLoose,
} from "../storage/transcriptScan";
import type { ParsedEntry } from "./transcriptLoad";
import {
  hoverRestOf as m6,
  storageKeyOfTranscriptPath,
  backendSourceAdapter as tp,
  hoverRestEnabledNow as yn,
  isDisklessSessionNow as jn,
  paginateList as du,
  dedupeListEntriesProxy as E3,
  backendScopeKeys as TD,
  pickCandidateDirs as C3,
  dirHoldsRelocatedSession as AD,
  candidateDirsForCwd as pc,
  primaryProjectDirFor as Cg,
  projectDirPathFor as xx,
  realWorkspacePath as fu,
  windowsDriveVariants as w3,
  worktreeRootsOf as If,
  type TranscriptBackendSource,
} from "../storage/transcriptStore";
import { MAX_PROJECT_DIR_NAME as Yd, projectsDir as po } from "../storage/transcriptRead";
import { keys as Mf, validateKey as Tg, validateKey as H3, isValidKeySegment as mc } from "../storage/storageKeys";
import { hydrateQueuedEntries as qx, toAgentEntry as y6, pageSlice as b6 } from "../storage/transcriptScan";
import { sanitizeRunId as jx } from "./queuedCommandIntent";
import { isIdLikeString as p2 } from "../core/idValidation";
import { extractUserMessageSummary as Zb } from "../storage/pluginPrompt";
import { isPlainObject as Ta } from "./sessionMetaParse";
import { safeParse as Us } from "../sdk-glue/queryControlChannel";
import { isValidKeySegment as ds } from "../storage/storageKeys";

/** `ep` 本地包装（原始为 2 参；transcriptStore 版本需 configProjectsDir 第三参） */
function epLocal(transcriptPath: string, source: TranscriptBackendSource | undefined): { backend: unknown; key: Record<string, unknown> } | undefined {
  return storageKeyOfTranscriptPath(transcriptPath, (source as TranscriptBackendSource | undefined)?.backend, po());
}

/** `pu` 本地包装：文件路径直接读快照（后端读由 transcriptRead 的 hover 分支承接） */
async function puLocal(transcriptPath: string) {
  return pu(transcriptPath);
}

function isENOENTLocal(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "ENOENT";
}

function errnoLocal(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

// ---------------------------------------------------------------------------
// A. custom-title 与 continued-in（原始 MKe/$Ke/XJn/BKe/JJn/QJn/uU/eQn/GKe/rQn/WKe/KKe）
// ---------------------------------------------------------------------------

/** `MKe`：数学渲染事件名（用于遥测去重，保留导出） */
export function isMathRenderingEvent(event: unknown): boolean {
  return event === "math_rendering_drawn" || event === "math_rendering_refused";
}

const TITLE_MAX_CHARS = 200;

/** `XJn`：控制字符剔除 + 200 字符截断 */
export function stripControlAndClip(text: string): string {
  return [...text.replace(/[\x00-\x1f\x7f-\x9f]/g, "")].slice(0, TITLE_MAX_CHARS).join("");
}

/** `BKe`：控制连片转空格 → 消毒（原 gR 连片空格替换） */
export function sanitizeTitle(text: string): string {
  const collapsed = text.trim().replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ");
  return stripControlAndClip(collapsed).trim();
}

/** `JJn`：custom-title.json schema */
const customTitleFileSchema = z.object({ customTitle: z.string() });

/** `QJn`：transcript 同目录 <sessionId>/custom-title.json */
export function customTitlePathForDir(transcriptPath: string, sessionId: string): string {
  return path.join(path.dirname(transcriptPath), sessionId, "custom-title.json");
}

/** `eQn`：读文本（hover 后端 readText 优先；diskless 跳过；文件兜底） */
async function readTextFileOrBackend(filePath: string, source: TranscriptBackendSource | undefined, backendTextReader?: { readText: (keys: unknown[]) => Promise<{ ok: boolean; value?: { items: Array<{ found: boolean; value?: string }> } }> }): Promise<string | undefined> {
  if (yn() && source !== undefined && backendTextReader !== undefined) {
    try {
      const key = sidecarTextKeyOf(filePath);
      if (key !== undefined) {
        const read = await backendTextReader.readText([key]);
        if (!read.ok) return;
        const item = read.value!.items[0]!;
        return item.found ? item.value : undefined;
      }
    } catch {
      return;
    }
  }
  if (jn()) return;
  try {
    return await fsPromises.readFile(filePath, "utf8");
  } catch {
    return;
  }
}

/** 侧车文本键（键段校验通过才返回；无法构造 → undefined） */
function sidecarTextKeyOf(filePath: string): unknown | undefined {
  const rel = path.relative(po(), filePath);
  if (rel === "" || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return undefined;
  const segments = rel.split(path.sep);
  if (segments.length < 3 || (segments[2] !== "subagents" && segments[2] !== "custom-title.json")) return undefined;
  const key = Mf.sidecar(segments[0]!, segments[1]!, segments.slice(2));
  return Tg(key) === undefined ? key : undefined;
}

/** `uU`：custom-title.json → 消毒后标题 */
export async function readCustomTitleFromFile(transcriptPath: string, sessionId: string, source: TranscriptBackendSource | undefined, backendTextReader?: { readText: (keys: unknown[]) => Promise<{ ok: boolean; value?: { items: Array<{ found: boolean; value?: string }> } }> }): Promise<string | undefined> {
  const text = await readTextFileOrBackend(customTitlePathForDir(transcriptPath, sessionId), source, backendTextReader);
  if (text === undefined) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return;
  }
  const validated = customTitleFileSchema.safeParse(parsed);
  if (!validated.success) return;
  return sanitizeTitle(validated.data.customTitle) || undefined;
}

/** `tQn`：continued-in 行 schema */
const continuedInSchema = z.object({ type: z.literal("continued-in"), continuedInSessionId: z.string() });

/** `nQn`：assistant 终止行 schema */
const assistantStopSchema = z.object({
  type: z.literal("assistant"),
  isApiErrorMessage: z.boolean().optional(),
  message: z.object({ stop_reason: z.string().nullish() }).optional(),
});

/** `rQn`：该 user/assistant 行是否为正常终止行（正常终止 → 不再向前找 continued-in） */
function isTerminalAssistantLine(parsed: unknown): boolean {
  const validated = assistantStopSchema.safeParse(parsed);
  if (validated.success) {
    return validated.data.isApiErrorMessage !== true && typeof validated.data.message?.stop_reason === "string";
  }
  return Ta(parsed) && Zb(parsed, { commandFallback: "" }) !== undefined;
}

/** `GKe`：tail 倒扫 continued-in 标记（遇正常终止行停止） */
export function continuedInSessionIdFromTail(tail: string): string | undefined {
  if (!tail.includes('"type":"continued-in"')) return;
  let end = tail.length;
  while (end > 0) {
    const lineStart = tail.lastIndexOf("\n", end - 1);
    const line = tail.slice(lineStart + 1, end);
    end = lineStart;
    const isContinued = line.includes('"type":"continued-in"');
    const isMessage = line.includes('"type":"user"') || line.includes('"type":"assistant"');
    if (isContinued || isMessage) {
      try {
        const parsed = JSON.parse(line);
        if (isContinued) {
          const validated = continuedInSchema.safeParse(parsed);
          if (validated.success) return SESSION_UUID_RE.test(validated.data.continuedInSessionId) ? validated.data.continuedInSessionId : undefined;
        }
        if (isMessage && isTerminalAssistantLine(parsed)) return;
      } catch {}
    }
    if (lineStart < 0) break;
  }
  return;
}

const PARENT_UUID_MARKER = '"parentUuid":';
const PARENT_UUID_SCAN_LIMIT = 16777216;
const SCAN_CHUNK = 1048576;

/** `WKe`：continued 目标会话确有 parentUuid（head/tail 快查 + 16MiB 深扫） */
export async function continuedTargetHasMessages(filePath: string, sessionId: string, source: TranscriptBackendSource | undefined, head: string, tail: string, size: number): Promise<boolean> {
  if (head.includes(PARENT_UUID_MARKER) || tail.includes(PARENT_UUID_MARKER)) return true;
  if (size <= 65536) return false;
  if (epLocal(filePath, source) !== undefined) return true;
  try {
    const posix = process.platform !== "win32";
    if (!posix && !(await fsPromises.lstat(filePath)).isFile()) return false;
    const handle = await fsPromises.open(filePath, posix ? fsSync.constants.O_RDONLY | fsSync.constants.O_NOFOLLOW | fsSync.constants.O_NONBLOCK : fsSync.constants.O_RDONLY);
    try {
      if (!(await handle.stat()).isFile()) return false;
      const buffer = Buffer.allocUnsafe(SCAN_CHUNK + PARENT_UUID_MARKER.length);
      let carry = 0;
      let scanned = 0;
      while (scanned < PARENT_UUID_SCAN_LIMIT) {
        const { bytesRead } = await handle.read(buffer, carry, SCAN_CHUNK, scanned);
        if (bytesRead === 0) return false;
        const filled = carry + bytesRead;
        if (buffer.subarray(0, filled).includes(PARENT_UUID_MARKER)) return true;
        carry = Math.min(PARENT_UUID_MARKER.length, filled);
        buffer.copyWithin(0, filled - carry, filled);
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
// B. 会话枚举管线（原始 tX/iQn/nX/fU/VKe/aQn/lQn/cQn/qKe/uQn/dQn/YKe/ZKe/FKe/Sso）
// ---------------------------------------------------------------------------

export interface SessionRow {
  sessionId: string;
  summary: string;
  lastModified: number;
  fileSize: number;
  customTitle: string | undefined;
  firstPrompt: string | undefined;
  gitBranch: string | undefined;
  cwd: string | undefined;
  tag: string | undefined;
  createdAt: number | undefined;
}

export interface SessionCandidate {
  sessionId: string;
  filePath: string;
  mtime: number;
  projectPath: string | undefined;
  ownWorktrees: string[] | undefined;
}

/** `FKe/Sso`：项目目录缓存（per host） */
export class ProjectDirCache {
  private readonly projectDirCache = new Map<string, unknown>();
  private readonly agentTranscriptSubdirs = new Map<string, unknown>();
  cacheProjectDir(key: string, value: unknown): void {
    this.projectDirCache.set(key, value);
  }
  clearProjectDirCache(): void {
    this.projectDirCache.clear();
  }
  setAgentTranscriptSubdir(key: string, value: unknown): void {
    this.agentTranscriptSubdirs.set(key, value);
  }
  clearAgentTranscriptSubdir(key: string): void {
    this.agentTranscriptSubdirs.delete(key);
  }
}

/** `UKe`：projects 直下目录名 */
function projectKeyOfDirPath(dirPath: string): string | undefined {
  return path.dirname(dirPath) === po() ? path.basename(dirPath) : undefined;
}

/** `iQn`：合法键段的 projects 目录名 */
function projectKeyOrUndefined(dirPath: string): string | undefined {
  const base = projectKeyOfDirPath(dirPath);
  return base !== undefined && ds(base) ? base : undefined;
}

/** `nX`：分页预算 */
function budgetOf(pages: number): { pagesLeft: number } {
  return { pagesLeft: 10000 + pages };
}

/** `tX`：head/tail 快照 → 会话行（六字段 + sidechain 跳过） */
export function sessionRowFromSnapshot(sessionId: string, snapshot: { head: string; tail: string; mtime: number; size: number }, projectPath: string | undefined, sidecarTitle: string | undefined): SessionRow | null {
  const { head, tail, mtime, size } = snapshot;
  const firstLineEnd = head.indexOf("\n");
  const firstLine = firstLineEnd >= 0 ? head.slice(0, firstLineEnd) : head;
  if (firstLine.includes('"isSidechain":true') || firstLine.includes('"isSidechain": true')) return null;
  const customTitle = Fo(tail, "customTitle") || sidecarTitle || Fo(head, "customTitle") || Fo(tail, "aiTitle") || Fo(head, "aiTitle") || undefined;
  const firstPrompt = CD(head) || undefined;
  const createdAtRaw = Jb(head, "timestamp");
  let createdAt: number | undefined;
  if (createdAtRaw) {
    const parsed = Date.parse(createdAtRaw);
    if (!Number.isNaN(parsed)) createdAt = parsed;
  }
  const summary = customTitle || Fo(tail, "lastPrompt") || Fo(tail, "summary") || firstPrompt || xD(head);
  if (!summary) return null;
  const gitBranch = Fo(tail, "gitBranch") || Jb(head, "gitBranch") || undefined;
  const cwd = scanTailTyped(tail, "relocatedCwd", "relocated") || Jb(head, "cwd") || projectPath || undefined;
  const tagLine = tail
    .split("\n")
    .findLast((line) => line.includes('"type":"tag"') && line.includes('"tag":"'));
  const tag = tagLine ? Fo(tagLine, "tag") || undefined : undefined;
  return { sessionId, summary, lastModified: mtime, fileSize: size, customTitle, firstPrompt, gitBranch, cwd, tag, createdAt };
}

/** `fU`：单目录会话枚举（后端 scope 键 / 文件系统双路） */
export async function enumerateSessionsInDir(
  dir: string,
  withMtime: boolean,
  projectPath: string | undefined,
  backend: TranscriptBackendSource | undefined,
  budget?: { pagesLeft: number },
  ownWorktrees?: string[],
): Promise<SessionCandidate[]> {
  const scopeKey = yn() && backend !== undefined ? projectKeyOrUndefined(dir) : undefined;
  if (backend !== undefined && scopeKey !== undefined) {
    const byId = new Map<string, SessionCandidate>();
    try {
      await du(
        (cursor) =>
          (backend.backend as { listEntries: (query: unknown, options: unknown) => Promise<{ ok: boolean; value: { items: Array<{ kind: string; key: { namespace: string; sessionId?: string; agentId?: unknown }; mtimeMs?: number }>; cursor?: string }; error?: unknown }> }).listEntries(
            { namespace: "transcript", projectKey: scopeKey },
            { skipScopeStats: true, ...(withMtime ? {} : { skipKeyStats: true }), ...(cursor !== undefined ? { cursor } : {}) },
          ) as never,
        (items) => {
          for (const raw of items as Array<{ kind: string; key: { namespace: string; sessionId?: string; agentId?: unknown }; mtimeMs?: number }>) {
            const item = raw;
            if (item.kind !== "key" || item.key.namespace !== "transcript") continue;
            const sessionId = SESSION_UUID_RE.test(item.key.sessionId ?? "") ? item.key.sessionId! : undefined;
            if (!sessionId) continue;
            if (withMtime && item.mtimeMs === undefined) continue;
            const mtime = withMtime ? Math.trunc(item.mtimeMs ?? 0) : 0;
            const existing = byId.get(sessionId);
            if (existing !== undefined) {
              if (mtime > existing.mtime) existing.mtime = mtime;
              continue;
            }
            byId.set(sessionId, { sessionId, filePath: path.join(dir, `${item.key.sessionId}.jsonl`), mtime, projectPath, ownWorktrees });
          }
        },
        budget !== undefined ? { budget } : undefined,
      );
    } catch {}
    return [...byId.values()];
  }
  let names: string[];
  try {
    names = await fsPromises.readdir(dir);
  } catch {
    return [];
  }
  return (
    await Promise.all(
      names.map(async (name): Promise<SessionCandidate | null> => {
        if (!name.endsWith(".jsonl")) return null;
        const sessionId = SESSION_UUID_RE.test(name.slice(0, -6)) ? name.slice(0, -6) : undefined;
        if (!sessionId) return null;
        const filePath = path.join(dir, name);
        if (!withMtime) return { sessionId, filePath, mtime: 0, projectPath, ownWorktrees };
        try {
          const stat = await fsPromises.stat(filePath);
          return { sessionId, filePath, mtime: stat.mtime.getTime(), projectPath, ownWorktrees };
        } catch {
          return null;
        }
      }),
    )
  ).filter((entry): entry is SessionCandidate => entry !== null);
}

/** `VKe`：候选 → 会话行（continued-in/relocated 检查 + sidecar 标题） */
async function buildSessionRow(candidate: SessionCandidate, includeProgrammatic: boolean, source: TranscriptBackendSource | undefined): Promise<SessionRow | null> {
  const snapshot = await puLocal(candidate.filePath);
  if (!snapshot) return null;
  if (!includeProgrammatic && vD(snapshot.head, snapshot.tail)) return null;
  const continuedTo = continuedInSessionIdFromTail(snapshot.tail);
  if (continuedTo !== undefined && (await continuedTargetHasMessages(candidate.filePath, continuedTo, source, snapshot.head, snapshot.tail, snapshot.size))) return null;
  const sidecarTitle = Fo(snapshot.tail, "customTitle") === undefined ? await readCustomTitleFromFile(candidate.filePath, candidate.sessionId, source) : undefined;
  const row = sessionRowFromSnapshot(candidate.sessionId, snapshot, candidate.projectPath, sidecarTitle);
  if (!row) return null;
  const relocated = scanTailTyped(snapshot.tail, "relocatedCwd", "relocated") ?? Jb(snapshot.head, "cwd");
  if (
    relocated !== undefined &&
    candidate.projectPath !== undefined &&
    !isOwnWorktreePath(relocated, candidate.ownWorktrees) &&
    (await isRelocatedAway(relocated, candidate.projectPath, source))
  ) {
    return null;
  }
  if (candidate.mtime) row.lastModified = candidate.mtime;
  return row;
}

function isOwnWorktreePath(cwd: string, ownWorktrees: string[] | undefined): boolean {
  return ownWorktrees?.some((worktree) => worktree === cwd) ?? false;
}

async function isRelocatedAway(cwd: string, projectPath: string, source: TranscriptBackendSource | undefined): Promise<boolean> {
  // 原 UCe：realpath 后仍不在项目目录下 → 视作迁出（保守判定，细节走 pathSafety）
  try {
    const real = await fsPromises.realpath(cwd).catch(() => cwd);
    const projectReal = await fsPromises.realpath(projectPath).catch(() => projectPath);
    const rel = path.relative(projectReal, real);
    return !(rel === "" || (!rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)));
  } catch {
    return true;
  }
}

const ENRICH_BATCH = 32;

/** `aQn`：mtime 降序 + sessionId 升序稳定排序 */
function compareByMtimeThenId(a: SessionCandidate, b: SessionCandidate): number {
  if (b.mtime !== a.mtime) return b.mtime - a.mtime;
  return b.sessionId < a.sessionId ? -1 : b.sessionId > a.sessionId ? 1 : 0;
}

/** `lQn`：分页富化（跳过前 offset 条；limit 截断；32 批并发） */
async function enrichPaged(candidates: SessionCandidate[], limit: number | undefined, offset: number, includeProgrammatic: boolean, source: TranscriptBackendSource | undefined): Promise<SessionRow[]> {
  candidates.sort(compareByMtimeThenId);
  const rows: SessionRow[] = [];
  const ceiling = limit && limit > 0 ? limit : Number.POSITIVE_INFINITY;
  let skipped = 0;
  const seen = new Set<string>();
  for (let index = 0; index < candidates.length && rows.length < ceiling; ) {
    const batchEnd = Math.min(index + ENRICH_BATCH, candidates.length);
    const batch = candidates.slice(index, batchEnd);
    const built = await Promise.all(batch.map((candidate) => buildSessionRow(candidate, includeProgrammatic, source)));
    for (let position = 0; position < built.length && rows.length < ceiling; position++) {
      index++;
      const row = built[position];
      if (!row) continue;
      if (seen.has(row.sessionId)) continue;
      seen.add(row.sessionId);
      if (skipped < offset) {
        skipped++;
        continue;
      }
      rows.push(row);
    }
  }
  return rows;
}

/** `cQn`：全量富化 + 按 lastModified 去重排序 */
async function enrichDeduped(candidates: SessionCandidate[], includeProgrammatic: boolean, source: TranscriptBackendSource | undefined): Promise<SessionRow[]> {
  const built = await Promise.all(candidates.map((candidate) => buildSessionRow(candidate, includeProgrammatic, source)));
  const byId = new Map<string, SessionRow>();
  for (const row of built) {
    if (!row) continue;
    const existing = byId.get(row.sessionId);
    if (!existing || row.lastModified > existing.lastModified) byId.set(row.sessionId, row);
  }
  const rows = [...byId.values()];
  rows.sort((a, b) => (a.lastModified !== b.lastModified ? b.lastModified - a.lastModified : a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
  return rows;
}

/** `qKe`：多 cwd 展开 → 候选（目录去重 + 预算） */
async function expandDirsForPaths(projectPaths: string[], withMtime: boolean, budgetFlag: boolean, backend: TranscriptBackendSource | undefined, base: string): Promise<SessionCandidate[]> {
  const win32 = process.platform === "win32";
  const rest = backend !== undefined && backend.realWorkspacePath !== undefined ? backend : undefined;
  const dirs: Array<{ projectDir: string; projectPath: string }> = [];
  const seen = new Set<string>();
  for (const projectPath of projectPaths) {
    for (const projectDir of await pc(projectPath, rest !== undefined && yn() ? { source: rest, hoverRestOn: true } : undefined, base)) {
      const fold = win32 ? projectDir.toLowerCase() : projectDir;
      if (seen.has(fold)) continue;
      seen.add(fold);
      dirs.push({ projectDir, projectPath });
    }
  }
  const budget = budgetOf(dirs.length);
  const candidates: SessionCandidate[] = [];
  for (const { projectDir, projectPath } of dirs) {
    candidates.push(...(await enumerateSessionsInDir(projectDir, withMtime, projectPath, backend, budget)));
  }
  return candidates;
}

/** `uQn`：单 cwd 展开（含 worktree 名前缀重定位匹配） */
async function expandDirWithWorktrees(cwd: string, includeWorktrees: boolean, withMtime: boolean, backend: TranscriptBackendSource | undefined, base: string, rest: TranscriptBackendSource | undefined): Promise<SessionCandidate[]> {
  const real = await fu(cwd, rest);
  const variants = w3(real, cwd);
  let worktrees: string[];
  if (includeWorktrees) {
    try {
      worktrees = await If(real);
    } catch {
      worktrees = [];
    }
  } else worktrees = [];
  if (worktrees.length <= 1) return expandDirsForPaths(variants, withMtime, withMtime, backend, base);
  const win32 = process.platform === "win32";
  const worktreeNames = worktrees.map((worktree) => {
    const name = Cg(worktree);
    const fold = win32 ? name.toLowerCase() : name;
    return { path: worktree, exactName: fold, truncatedPrefix: name.length > Yd ? fold.slice(0, Yd) : undefined };
  });
  worktreeNames.sort((a, b) => b.exactName.length - a.exactName.length);
  const restHover = rest !== undefined && yn() ? { source: rest, hoverRestOn: true } : undefined;
  const restForList = restHover !== undefined ? await TD(restHover.source) : null;
  let scopeKeys: string[] | null = restForList;
  if (scopeKeys === null) {
    try {
      const dirents = await fsPromises.readdir(base, { withFileTypes: true });
      scopeKeys = dirents.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch {
      return expandDirsForPaths(variants, withMtime, withMtime, undefined, base);
    }
  }
  const candidates: SessionCandidate[] = [];
  const seen = new Set<string>();
  const budget = budgetOf(scopeKeys.length + variants.length);
  const allPaths = [...variants, ...worktrees];
  for (const variant of variants) {
    const dirs = restForList !== null && restHover !== undefined ? await C3(variant, restForList, win32, restHover) : await pc(variant, undefined, base);
    for (const dir of dirs) {
      const fold = win32 ? path.basename(dir).toLowerCase() : path.basename(dir);
      if (seen.has(fold)) continue;
      seen.add(fold);
      candidates.push(...(await enumerateSessionsInDir(dir, withMtime, variant, backend, budget, allPaths)));
    }
  }
  for (const scopeKey of scopeKeys) {
    const fold = win32 ? scopeKey.toLowerCase() : scopeKey;
    if (seen.has(fold)) continue;
    for (const { path: worktreePath, exactName, truncatedPrefix } of worktreeNames) {
      if (fold === exactName || (truncatedPrefix !== undefined && fold.startsWith(truncatedPrefix + "-") && (await AD(path.join(base, scopeKey), worktreePath, win32, restHover)))) {
        seen.add(fold);
        candidates.push(...(await enumerateSessionsInDir(path.join(base, scopeKey), withMtime, worktreePath, backend, budget, allPaths)));
        break;
      }
    }
  }
  return candidates;
}

/** `dQn`：全 projects 目录枚举（后端 scope 优先） */
async function allProjectsRows(withMtime: boolean, backend: TranscriptBackendSource | undefined, base: string, rest: TranscriptBackendSource | undefined): Promise<SessionCandidate[]> {
  const adapter = tp(backend);
  const scopeKeys = adapter !== undefined ? await TD(adapter) : null;
  let dirNames: string[] = scopeKeys ?? [];
  if (dirNames.length === 0) {
    try {
      const dirents = await fsPromises.readdir(base, { withFileTypes: true });
      dirNames = dirents.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch {
      return [];
    }
  }
  const budget = budgetOf(dirNames.length);
  return (
    await Promise.all(dirNames.map((scopeKey) => enumerateSessionsInDir(path.join(base, scopeKey), withMtime, undefined, backend, budget)))
  ).flat();
}

export interface ListSessionsOptions {
  dir?: string;
  limit?: number;
  offset?: number;
  includeWorktrees?: boolean;
  includeProgrammatic?: boolean;
}

/** `YKe`：会话列表入口（dir 展开 / 全 projects 两路 → 富化分页或去重） */
export async function listSessions(options: ListSessionsOptions | undefined, backendSource: unknown, configDir: string): Promise<SessionRow[]> {
  const rest = yn() ? (backendSource as TranscriptBackendSource | undefined) : undefined;
  const { dir, limit, offset, includeWorktrees, includeProgrammatic } = options ?? {};
  if (limit !== undefined && limit <= 0) return [];
  const offsetValue = offset ?? 0;
  const includeProgrammaticValue = includeProgrammatic ?? true;
  const paged = (limit !== undefined && limit > 0) || offsetValue > 0;
  const base = po();
  const candidates = dir ? await expandDirWithWorktrees(dir, includeWorktrees ?? true, paged, rest, base, rest) : await allProjectsRows(paged, rest, base, rest);
  if (!paged) return enrichDeduped(candidates, includeProgrammaticValue, rest);
  return enrichPaged(candidates, limit, offsetValue, includeProgrammaticValue, rest);
}

/** `ZKe`：单会话行（定位 → 快照 → sidecar 标题 → 行构建） */
export async function readSessionRow(sessionId: string, options: { dir?: string } = {}, backendSource: unknown, configDir: string = po()): Promise<SessionRow | undefined> {
  const id = SESSION_UUID_RE.test(sessionId) ? sessionId : undefined;
  if (!id) return;
  const hoverOn = yn();
  const rest = hoverOn ? (backendSource as TranscriptBackendSource | undefined) : undefined;
  const { resolveTranscriptLocation } = await import("../storage/transcriptStore.js");
  const located = await resolveTranscriptLocation(id, options.dir, tp(rest), hoverOn, configDir);
  if (!located) return;
  const snapshot = await puLocal(located.filePath);
  if (!snapshot) return;
  const sidecarTitle = Fo(snapshot.tail, "customTitle") === undefined ? await readCustomTitleFromFile(located.filePath, id, rest) : undefined;
  return sessionRowFromSnapshot(id, snapshot, located.projectPath, sidecarTitle) ?? undefined;
}

// ---------------------------------------------------------------------------
// C. 子代理枚举（原始 pQn/XKe/fQn/mQn/hQn/gQn/yQn/bQn/SQn/JKe/EQn）
// ---------------------------------------------------------------------------

/** `pQn`：会话 transcript → subagents 目录 */
export async function subagentsDirFor(sessionId: string, dir: string | undefined, backendSource: unknown, hoverOn: boolean, configDir: string = po()): Promise<string | null> {
  const { resolveTranscriptLocation } = await import("../storage/transcriptStore.js");
  const located = await resolveTranscriptLocation(sessionId, dir, tp(hoverOn ? (backendSource as TranscriptBackendSource | undefined) : undefined), hoverOn, configDir);
  if (!located) return null;
  return located.filePath.replace(/\.jsonl$/, "") + "/subagents";
}

/** `XKe`：transcript 相对路径段（projects/<p>/<s>/subagents/...） */
function transcriptRelPathOf(filePath: string): string[] | null {
  const rel = path.relative(po(), filePath);
  if (rel === "" || rel.startsWith(`..${path.sep}`) || rel === ".." || path.isAbsolute(rel)) return null;
  const segments = rel.split(path.sep);
  return segments.length < 4 || segments[2] !== "subagents" ? null : segments;
}

/** `fQn`：子代理 transcript 键 */
function subagentKeyOf(filePath: string): unknown | null {
  const segments = transcriptRelPathOf(filePath);
  const last = segments?.at(-1);
  if (!segments || !last?.startsWith("agent-") || !last.endsWith(".jsonl")) return null;
  const agentId = last.slice(6, -6);
  const agentRelPath = segments.slice(3, -1);
  if (!mc([segments[0]!, segments[1]!, agentId]) || (agentRelPath.length > 0 && !mc(agentRelPath))) return null;
  const key = Mf.transcript(segments[0]!, segments[1]!, agentId, agentRelPath.length > 0 ? agentRelPath : undefined);
  return Tg(key) === undefined ? key : null;
}

/** `mQn`：子代理侧车键（.meta.json） */
function sidecarKeyOf(filePath: string): unknown | null {
  const segments = transcriptRelPathOf(filePath);
  if (!segments) return null;
  const relPath = segments.slice(2);
  if (!mc([segments[0]!, segments[1]!]) || !mc(relPath)) return null;
  const key = Mf.sidecar(segments[0]!, segments[1]!, relPath);
  return Tg(key) === undefined ? key : null;
}

const SUBAGENT_LIST_MAX_PAGES = 10000;

export interface SubagentEntry {
  agentId: string;
  filePath: string;
}

/** `hQn`：subagents 目录枚举（文件递归 / 后端 scope BFS） */
export async function enumerateSubagents(subagentsDir: string, backendSource: unknown, options: { rejectUnlistable?: boolean } = {}): Promise<SubagentEntry[]> {
  const backend = yn() && backendSource !== undefined ? (backendSource as TranscriptBackendSource) : null;
  if (backendSource !== undefined && backend !== null) {
    const scopeKey = subagentScopeKeyOf(subagentsDir);
    if (scopeKey !== null) return backendEnumerateSubagents(backend, scopeKey, subagentsDir, SUBAGENT_LIST_MAX_PAGES, options.rejectUnlistable ?? false);
  }
  const entries: SubagentEntry[] = [];
  async function walk(dir: string): Promise<void> {
    let dirents: Array<{ isFile: () => boolean; isDirectory: () => boolean; name: string }>;
    try {
      dirents = await fsPromises.readdir(dir, { withFileTypes: true });
    } catch (error) {
      if ((options.rejectUnlistable ?? false) && !isENOENTLocal(error)) throw error;
      return;
    }
    for (const dirent of dirents) {
      if (dirent.isFile() && dirent.name.startsWith("agent-") && dirent.name.endsWith(".jsonl")) {
        entries.push({ agentId: dirent.name.slice(6, -6), filePath: path.join(dir, dirent.name) });
      } else if (dirent.isDirectory()) await walk(path.join(dir, dirent.name));
    }
  }
  await walk(subagentsDir);
  return entries;
}

/** `gQn`：subagents 目录 → transcript scope 键 */
function subagentScopeKeyOf(subagentsDir: string): { namespace: string; projectKey: string; sessionId: string } | null {
  const rel = path.relative(po(), subagentsDir);
  if (rel === "" || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
  const segments = rel.split(path.sep);
  if (segments.length !== 3 || segments[2] !== "subagents" || !mc([segments[0]!, segments[1]!])) return null;
  const key = { namespace: "transcript", projectKey: segments[0]!, sessionId: segments[1]! };
  return H3(key) === undefined ? key : null;
}

/** `yQn`：后端 BFS 枚举子代理（scope 逐层下钻） */
async function backendEnumerateSubagents(backend: TranscriptBackendSource, scopeKey: Record<string, unknown>, subagentsDir: string, maxPages: number, rejectUnlistable: boolean): Promise<SubagentEntry[]> {
  const entries: SubagentEntry[] = [];
  const stack = [scopeKey];
  const seenScopes = new Set([""]);
  let pages = 0;
  try {
    while (stack.length > 0) {
      if (++pages > maxPages) throw Error("sub-agent listing incomplete");
      const current = stack.shift()!;
      const nestedScopes: Array<Record<string, unknown>> = [];
      const outcome = await du(
        (cursor) =>
          (backend.backend as { listEntries: (query: unknown, options: unknown) => Promise<{ ok: boolean; value: { items: Array<{ kind: string; key: { namespace: string; agentId?: unknown; agentRelPath?: string[] }; scope?: { namespace: string; agentRelPath?: string[] } }>; cursor?: string }; error?: unknown }> }).listEntries(
            current,
            { skipKeyStats: true, skipScopeStats: true, ...(cursor !== undefined ? { cursor } : {}) },
          ) as never,
        (items) => {
          for (const item of items as Array<{ kind: string; key: { namespace: string; agentId?: unknown; agentRelPath?: string[] }; scope?: { namespace: string; agentRelPath?: string[] } }>) {
            if (item.kind === "key" && item.key.namespace === "transcript" && item.key.agentId !== undefined && ds(item.key.agentId) && (item.key.agentRelPath === undefined || mc(item.key.agentRelPath))) {
              const agentId = item.key.agentId as string;
              entries.push({ agentId, filePath: path.join(subagentsDir, ...(item.key.agentRelPath ?? []), `agent-${agentId}.jsonl`) });
            } else if (item.kind === "scope" && item.scope !== undefined && item.scope.namespace === "transcript" && item.scope.agentRelPath !== undefined && mc(item.scope.agentRelPath) && !seenScopes.has(item.scope.agentRelPath.join("/"))) {
              const nested = { ...current, agentRelPath: item.scope.agentRelPath };
              if (H3(nested) === undefined) {
                seenScopes.add(item.scope.agentRelPath.join("/"));
                nestedScopes.push(nested);
              }
            }
          }
        },
      );
      if (outcome.status !== "done") throw Error("sub-agent listing incomplete");
      stack.unshift(...nestedScopes);
    }
  } catch (error) {
    if (rejectUnlistable) throw error;
    return [];
  }
  return entries;
}

/** `bQn`：buffer → 行解析（user/assistant/attachment + uuid） */
function parseTranscriptLinesLoose(buffer: Buffer): ParsedEntry[] {
  const entries: ParsedEntry[] = [];
  const total = buffer.length;
  let offset = 0;
  while (offset < total) {
    let lineEnd = buffer.indexOf(10, offset);
    if (lineEnd === -1) lineEnd = total;
    let start = offset;
    while (start < lineEnd && buffer[start]! <= 32) start++;
    offset = lineEnd + 1;
    if (start >= lineEnd) continue;
    const line = buffer.toString("utf-8", start, lineEnd);
    try {
      const parsed = Us(line) as ParsedEntry;
      const type = parsed.type;
      if ((type === "user" || type === "assistant" || type === "attachment") && typeof parsed.uuid === "string") entries.push(parsed);
    } catch {}
  }
  return entries;
}

/** `SQn`：最后一条 user/assistant 的主链回溯 */
function mainChainOf(entries: ParsedEntry[]): ParsedEntry[] {
  if (entries.length === 0) return [];
  const byUuid = new Map(entries.map((entry) => [entry.uuid as string, entry]));
  const leaf = entries.findLast((entry) => entry.type === "user" || entry.type === "assistant");
  if (!leaf) return [];
  const chain: ParsedEntry[] = [];
  const seen = new Set<string>();
  let current: ParsedEntry | undefined = leaf;
  while (current) {
    if (seen.has(current.uuid as string)) break;
    seen.add(current.uuid as string);
    chain.push(current);
    current = current.parentUuid ? byUuid.get(current.parentUuid as string) : undefined;
  }
  return chain.reverse();
}

/** `JKe`：子代理 transcript 读取 → 注水条目（侧车取 toolUseId/parentAgentId） */
export async function readSubagentEntries(sessionId: string, agentId: string, options: { dir?: string } | undefined, backendSource: unknown, configDir: string = po()): Promise<Array<Record<string, unknown>>> {
  if (!SESSION_UUID_RE.test(sessionId)) return [];
  if (!agentId) return [];
  const hoverOn = yn();
  const rest = hoverOn ? (backendSource as TranscriptBackendSource | undefined) : undefined;
  const subagentsDir = await subagentsDirFor(sessionId, options?.dir, backendSource, hoverOn, configDir);
  if (!subagentsDir) return [];
  const entry = (await enumerateSubagents(subagentsDir, backendSource)).find((candidate) => candidate.agentId === agentId);
  if (!entry) return [];
  let buffer: Buffer;
  const key = rest !== undefined ? subagentKeyOf(entry.filePath) : null;
  if (rest !== undefined && key !== null) {
    try {
      const read = await (rest.backend as { read: (requests: unknown) => Promise<{ ok: boolean; value?: { items: Array<{ found: boolean; value?: Uint8Array }> } }> }).read([key]);
      const item = read.ok ? read.value!.items[0] : undefined;
      if (!item?.found) return [];
      buffer = Buffer.from(item.value!);
    } catch {
      return [];
    }
  } else {
    try {
      buffer = await fsPromises.readFile(entry.filePath);
    } catch {
      return [];
    }
  }
  let toolUseId: unknown;
  let parentAgentId: unknown;
  try {
    const metaPath = entry.filePath.replace(/\.jsonl$/, ".meta.json");
    const metaKey = rest !== undefined ? sidecarKeyOf(metaPath) : null;
    let metaText: string;
    if (rest !== undefined && metaKey !== null) {
      const read = await (rest.backend as { read: (requests: unknown) => Promise<{ ok: boolean; value?: { items: Array<{ found: boolean; value?: Uint8Array }> } }> }).read([metaKey]);
      if (!read.ok || !read.value!.items[0]?.found) throw Error("sidecar absent");
      metaText = Buffer.from(read.value!.items[0]!.value!).toString("utf-8");
    } else metaText = await fsPromises.readFile(metaPath, "utf-8");
    const meta = Us(metaText) as { toolUseId?: unknown; parentAgentId?: unknown };
    toolUseId = meta.toolUseId;
    parentAgentId = meta.parentAgentId;
  } catch {}
  return subagentEntriesFromBuffer(buffer, options, toolUseId, parentAgentId);
}

/** `EQn`：buffer → 主链 → 注水 → agent 入口（分页） */
function subagentEntriesFromBuffer(buffer: Buffer, page: { dir?: string } | undefined, toolUseId: unknown, parentAgentId: unknown): Array<Record<string, unknown>> {
  if (buffer.length === 0) return [];
  const entries = parseTranscriptLinesLoose(buffer);
  const chain = mainChainOf(entries);
  const parentToolUseId = typeof toolUseId === "string" ? jx(toolUseId) : undefined;
  const parentAgent = typeof parentAgentId === "string" && p2(parentAgentId) ? parentAgentId : undefined;
  const hydrated = qx(chain, { keepMeta: true })
    .filter((entry) => entry.type === "user" || entry.type === "assistant")
    .map((entry) => y6(entry, parentToolUseId ?? null, parentAgent ?? null));
  return b6(hydrated as Array<Record<string, unknown>>, page as never);
}

// 复用与引用（保持对照表符号可检索）
void xx;
