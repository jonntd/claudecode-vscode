/**
 * transcriptStore —— 扩展侧 TranscriptStore（原始符号: bundle.pretty.js 26357-26740
 * 目录解析/存储键桥, 26897+ GCe 大文件预扫, 53940-54104 键桥, 54734-55843 Qn 类）。
 *
 * 分工：
 *   - 解析/链重建/合并/文本扫描/注水/尾读 → src/storage/transcriptScan.ts
 *     （其中 NWt/MWt/_6/Kx 复用 cli-storage/transcriptLoad；GCe 复用
 *      cli-storage/compactBoundaryLoad.readTranscriptForLoad；S3 复用
 *      transcriptRead.detectTranscriptHasMessages）
 *   - 本文件承载：projects 目录推导（eS/Cg/v3/xx/Vd）、存储键桥（ep/tp/np）、
 *     大文件预扫入口（PWt）、后端感知目录解析（tS/fu/pc/AD/If/w3/pGt）、
 *     **Qn TranscriptStore 全类**（会话枚举/不可读清单/装载/保存/改名/fork/
 *     teleport 溯源/hook 通知）
 *
 * 命名对照：
 *   RWt→joinRelativeCwd  f6→realWorkspacePathResolver  m6→hoverRestOf
 *   OWt→agentIdOfKey     ep→storageKeyOfTranscriptPath tp→backendSourceAdapter
 *   np→hoverRestSource   PWt→readTranscriptBuffer
 *   du→paginateList      NCe→listOptionsForScan(复用 transcriptRead 同名)
 *   LCe→transcriptScopeKeyOfEntry(复用)  E3→dedupeListEntriesProxy
 *   po→projectsDir(复用) eS→deriveProjectDirName(复用) Cg→primaryProjectDirFor
 *   v3→legacyProjectDirFor xx→projectDirPathFor  $Ce→transcriptKeySegmentOf
 *   Vd→projectsDirOverrideOrUndefined  Ms→claudeConfigDir(复用)
 *   fu→realWorkspacePath  If→worktreeRootsOf  w3→windowsDriveVariants
 *   pc→candidateDirsForCwd  AD→dirHoldsRelocatedSession  BCe→snapshotMatchesProject
 *   uGt→backendDirHoldsRelocatedSession  TD→backendScopeKeys  C3→pickCandidateDirs
 *   dGt→hoverCandidateDirs  pGt→worktreeProjectDirs  tS→resolveTranscriptLocation
 *   v6→TranscriptUnreadableError  Qn→TranscriptStore
 *   Wnt/yn→hoverRestEnabled 门（外层 bundle 从未赋值，恒 false；保留 setter）
 *   jn→isDisklessSession（复用 sessionContext）
 *   S3→detectTranscriptHasMessages(复用)  ZWt→同 S3
 *   pr→normalizeNfcOnDarwin(复用)  cn→sessionIdOrNull  Qd→normalizeWebSessionId(复用)
 *   Tg→validateKey(复用)  Mf→keys(复用)  ds→isValidKeySegment(复用)
 *   Dd/YP→git 二进制/env 守卫（注入点：setWorktreeListRunner）
 */

import { execFile as execFileCallback } from "child_process";
import { promisify } from "util";
import * as fsPromises from "fs/promises";
import * as path from "path";
import { keys, validateKey, isValidKeySegment } from "./storageKeys";
import {
  detectTranscriptHasMessages,
  deriveProjectDirName,
  MAX_PROJECT_DIR_NAME,
  projectsDir,
  readHeadTailSnapshot,
  type HeadTailSnapshot,
} from "./transcriptRead";
import { readTranscriptForLoad } from "../cli-storage/compactBoundaryLoad";
import { getProjectsDirOverride } from "../git/worktreeParse";
import { isDisklessSession } from "../core/sessionContext";
import { normalizeNfcOnDarwin } from "../core/pathSafety";
import { SESSION_UUID_RE } from "./transcriptScan";

const execFile = promisify(execFileCallback);

// ---------------------------------------------------------------------------
// 全局门（原始 Wnt/yn）
// ---------------------------------------------------------------------------

let hoverRestEnabled = false;

/** `yn`：hover-rest 是否启用（外层 bundle 中 Wnt 从未赋值 → 恒 false；
 * 保留 setter 供 CLI 侧特性门注入） */
export function hoverRestEnabledNow(): boolean {
  return hoverRestEnabled === true;
}

export function setHoverRestEnabled(value: boolean): void {
  hoverRestEnabled = value === true;
}

/** `jn`：diskless 会话（sessionContext 接线） */
export const isDisklessSessionNow = isDisklessSession;

// ---------------------------------------------------------------------------
// 基础（原始 pr/cn/RWt/f6/m6/np）
// ---------------------------------------------------------------------------

/** `cn`：会话 id 校验（SESSION_UUID_RE） */
export function sessionIdOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return SESSION_UUID_RE.test(value) ? value : null;
}

/** `RWt`：相对路径接到 cwd（带分隔符归一） */
function joinRelativeCwd(relative: string): string {
  const cwd = process.cwd();
  return cwd.endsWith(path.sep) ? cwd + relative : cwd + path.sep + relative;
}

/** hover/后端源形态（原始 tp/np 传入的宿主对象） */
export interface TranscriptBackendSource {
  backend: unknown;
  transcriptKey?: unknown;
  isKeySegment?: (value: string) => boolean;
  realWorkspacePath?: (relative: string) => Promise<unknown>;
  hostFiles?: { realPath: (path: string, options?: { native?: boolean }) => Promise<unknown> };
}

/** `f6`：工作区相对路径 → 真实路径解析器 */
export function realWorkspacePathResolver(source: TranscriptBackendSource): (relative: string) => Promise<unknown> {
  return (relative: string) =>
    (source.hostFiles as NonNullable<TranscriptBackendSource["hostFiles"]>).realPath(
      relative === "" || path.isAbsolute(relative) ? relative : joinRelativeCwd(relative),
      { native: true },
    );
}

/** `m6`：hover-rest 形态（门关 → undefined） */
export function hoverRestOf(source: TranscriptBackendSource | undefined): { hoverRestOn: boolean; realPath: (relative: string) => Promise<unknown> } | undefined {
  return source === undefined ? undefined : { hoverRestOn: hoverRestEnabledNow(), realPath: realWorkspacePathResolver(source) };
}

/** `np`：hover-rest 源包装 */
export function hoverRestSource(source: unknown): { source: unknown; hoverRestOn: boolean } | undefined {
  return source === undefined ? undefined : { source, hoverRestOn: hoverRestEnabledNow() };
}

// ---------------------------------------------------------------------------
// 存储键桥（原始 OWt/ep/tp）
// ---------------------------------------------------------------------------

/** `OWt`：transcript 键上的 agentId（非 transcript/带 journal → undefined；无 agentId → null） */
function agentIdOfKey(key: { namespace?: unknown; journal?: unknown; sessionJournal?: unknown; agentId?: unknown }): string | null | undefined {
  return key.namespace !== "transcript" || key.journal !== undefined || key.sessionJournal !== undefined
    ? undefined
    : ((key.agentId as string | undefined) ?? null);
}

/** `ep`：transcript 路径/键 → 存储键（项目目录与文件名形态全对上才返回） */
export function storageKeyOfTranscriptPath(
  keyOrPath: unknown,
  backend: unknown,
  configProjectsDir: string,
): { backend: unknown; key: Record<string, unknown> } | undefined {
  if (!hoverRestEnabledNow() || backend === undefined) return;
  if (typeof keyOrPath !== "string") {
    const agentId = agentIdOfKey((keyOrPath ?? {}) as { namespace?: unknown; journal?: unknown; sessionJournal?: unknown; agentId?: unknown });
    return agentId === null ? { backend, key: keyOrPath as Record<string, unknown> } : undefined;
  }
  if (!keyOrPath.endsWith(".jsonl")) return;
  const projectDir = path.dirname(keyOrPath);
  if (path.dirname(projectDir) !== configProjectsDir) return;
  const projectKey = path.basename(projectDir);
  const sessionId = path.basename(keyOrPath, ".jsonl");
  if (keyOrPath !== path.join(configProjectsDir, projectDir === configProjectsDir ? "" : projectKey, `${sessionId}.jsonl`) && keyOrPath !== path.join(configProjectsDir, projectKey, `${sessionId}.jsonl`)) return;
  const key = keys.transcript(projectKey, sessionId) as Record<string, unknown>;
  return validateKey(key) === undefined ? { backend, key } : undefined;
}

/** `tp`：后端源适配（isKeySegment/transcriptKey/realWorkspacePath 三件套） */
export function backendSourceAdapter(backend: unknown): TranscriptBackendSource | undefined {
  if (!hoverRestEnabledNow() || backend === undefined) return;
  return { backend, transcriptKey: keys.transcript, isKeySegment: isValidKeySegment, realWorkspacePath: realWorkspacePathResolver(backend as TranscriptBackendSource) };
}

// ---------------------------------------------------------------------------
// 大文件预扫（原始 PWt —— >5MB 走 compact 边界裁剪）
// ---------------------------------------------------------------------------

const PRECOMPACT_SKIP_THRESHOLD = 5242880;

/** `PWt`：读 transcript 字节（>5MB 且未禁用 → 边界后内容；后端键可达 → 后端读；否则整读） */
export async function readTranscriptBuffer(
  filePath: string,
  fileSize: number,
  source: unknown,
): Promise<Buffer | null> {
  try {
    const hover = hoverRestSource(source);
    if (fileSize > PRECOMPACT_SKIP_THRESHOLD) {
      const slice = await readTranscriptForLoad(filePath, fileSize, hover as never);
      return slice.postBoundaryBuf;
    }
    if (hover !== undefined && hover.hoverRestOn) {
      const backendSource = source as {
        backend: { read: (requests: unknown) => Promise<{ ok: boolean; value?: { items: Array<{ found: boolean; value?: Uint8Array }> } }> };
        key: unknown;
      };
      const read = await backendSource.backend.read([{ key: backendSource.key }]);
      if (!read.ok) return null;
      const item = read.value!.items[0]!;
      if (!item.found) return null;
      return Buffer.from(item.value!.buffer, item.value!.byteOffset, item.value!.byteLength);
    }
    return await fsPromises.readFile(filePath);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 分页驱动（原始 du/NCe/E3）
// ---------------------------------------------------------------------------

export interface PageBudget {
  pagesLeft: number;
}

export type ListPage = { ok: true; value: { items: unknown[]; cursor?: string } } | { ok: false; error: unknown };

/** `du`：listEntries 游标分页驱动（capped/error/done 三态） */
export async function paginateList(
  fetch: (cursor: unknown) => Promise<ListPage>,
  onPage: (items: unknown[]) => Promise<void> | void,
  options?: { maxPages?: number; budget?: PageBudget; until?: () => boolean } | undefined,
): Promise<{ status: "done" | "capped" | "error"; error?: unknown }> {
  const maxPages = Math.max(1, Math.floor(options?.maxPages ?? 10000));
  let cursor: unknown;
  for (let page = 0; page < maxPages; page++) {
    if (options?.budget !== undefined) {
      if (options.budget.pagesLeft < 1) return { status: "capped" };
      options.budget.pagesLeft--;
    }
    const result = await fetch(cursor);
    if (!result.ok) return { status: "error", error: result.error };
    await onPage(result.value.items);
    if (options?.until?.()) return { status: "done" };
    cursor = result.value.cursor;
    if (!cursor) return { status: "done" };
  }
  return { status: "capped" };
}

/** `NCe`：list 选项（跳过统计 + 游标） */
function listOptionsForScan(cursor: unknown): Record<string, unknown> {
  return { skipScopeStats: true, skipKeyStats: true, ...(cursor !== undefined && { cursor }) };
}

/** `E3`：全量 transcript 列表请求的去重代理（同游标并发共享同一 promise） */
export function dedupeListEntriesProxy(source: { backend: Record<string, unknown> }): typeof source {
  const inflight = new Map<string, Promise<ListPage>>();
  const proxied = new Proxy(source.backend, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop !== "listEntries") return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
      return (query: Record<string, unknown>, options?: Record<string, unknown>) => {
        if (
          !(
            query.namespace === "transcript" &&
            !("projectKey" in query) &&
            Object.keys(options ?? {}).every((key) => key === "cursor" || key === "skipScopeStats" || key === "skipKeyStats")
          )
        ) {
          return (target.listEntries as (...args: unknown[]) => unknown)(query, options);
        }
        const dedupeKey = [options?.cursor ?? "", options?.skipScopeStats, options?.skipKeyStats].map(String).join("\x00");
        let pending = inflight.get(dedupeKey);
        if (pending === undefined) {
          pending = (target.listEntries as (q: unknown, o: unknown) => Promise<ListPage>)(query, options);
          inflight.set(dedupeKey, pending);
          const drop = () => {
            inflight.delete(dedupeKey);
          };
          pending.then((result) => {
            if (!result.ok) drop();
          }, drop);
        }
        return pending;
      };
    },
  });
  return { ...source, backend: proxied as Record<string, unknown> };
}

// ---------------------------------------------------------------------------
// projects 目录推导（原始 po/eS/Cg/v3/xx/$Ce/Vd）
// ---------------------------------------------------------------------------

/** `Cg`：主目录名（有覆盖时用覆盖名，否则 eS） */
export function primaryProjectDirFor(projectPath: string): string {
  return getProjectsDirOverride() ?? deriveProjectDirName(projectPath);
}

/** `v3`：legacy 目录名（与主名不同才返回） */
function legacyProjectDirFor(projectPath: string): string | undefined {
  const derived = deriveProjectDirName(projectPath);
  return derived === primaryProjectDirFor(projectPath) ? undefined : derived;
}

/** `xx`：cwd → projects/<dir> 路径 */
export function projectDirPathFor(projectPath: string, base: string = projectsDir()): string {
  return path.join(base, primaryProjectDirFor(projectPath));
}

/** `$Ce`：目录路径恰为 projects/<合法键段> 时取段名 */
function transcriptKeySegmentOf(dirPath: string): string | undefined {
  const base = path.basename(dirPath);
  return path.dirname(dirPath) === projectsDir() && isValidKeySegment(base) ? base : undefined;
}

/** `Vd`：projects 覆盖目录（等于默认目录 → undefined） */
function projectsDirOverrideOrUndefined(): string | undefined {
  const override = getProjectsDirOverride();
  return override === path.join(projectsDir()) ? undefined : override;
}

// ---------------------------------------------------------------------------
// 后端感知目录解析（原始 If/fu/w3/pc/AD/BCe/uGt/TD/C3/dGt/pGt/tS）
// ---------------------------------------------------------------------------

/** hover-rest 包装（原始 pc/AD 的第二参形态） */
export type HoverRest = { source: TranscriptBackendSource; hoverRestOn: boolean } | undefined;

/** worktree 列表执行器（原始 Dd("git")+YP 守卫 + Zzt execFile；默认 PATH git，可注入） */
let worktreeListRunner: ((cwd: string) => Promise<string[]>) | undefined = undefined;

export function setWorktreeListRunner(runner: (cwd: string) => Promise<string[]>): void {
  worktreeListRunner = runner;
}

async function defaultWorktreeList(cwd: string): Promise<string[]> {
  try {
    const { stdout } = await execFile(
      "git",
      ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=", "worktree", "list", "--porcelain"],
      { cwd, timeout: 5000, windowsHide: true },
    );
    if (!stdout) return [];
    return stdout
      .split("\n")
      .filter((line) => line.startsWith("worktree "))
      .map((line) => normalizeNfcOnDarwin(line.slice(9)));
  } catch {
    return [];
  }
}

/** `If`：cwd 的兄弟 worktree 根（git worktree list --porcelain；5s 超时；失败 []） */
export async function worktreeRootsOf(cwd: string): Promise<string[]> {
  const runner = worktreeListRunner ?? defaultWorktreeList;
  try {
    return await runner(cwd);
  } catch {
    return [];
  }
}

/** `fu`：cwd 真实路径（失败 NFC 原样） */
export async function realWorkspacePath(cwd: string, source: TranscriptBackendSource | undefined): Promise<string> {
  try {
    if (source !== undefined && hoverRestEnabledNow() && source.realWorkspacePath !== undefined) {
      const resolved = (await source.realWorkspacePath(cwd)) as { ok: boolean; value?: { found: boolean; path: string } };
      return normalizeNfcOnDarwin(resolved.ok && resolved.value!.found ? resolved.value!.path : cwd);
    }
    return normalizeNfcOnDarwin(await fsPromises.realpath(cwd));
  } catch {
    return normalizeNfcOnDarwin(cwd);
  }
}

/** `w3`：win32 盘符大小写变体（其余平台单值） */
export function windowsDriveVariants(realPath: string, projectPath: string): string[] {
  if (process.platform !== "win32") return [projectPath];
  const drive = /^([A-Za-z]):[\\/]+(.*)$/s.exec(realPath);
  if (drive === null) return [projectPath];
  const [, driveLetter = "", rest = ""] = drive;
  const trimmed = rest.replace(/[\\/]+$/, "");
  const realSegments = trimmed === "" ? [] : trimmed.split(/[\\/]+/);
  const projectSegments = projectPath.replace(/[\\/]+$/, "").split(/[\\/]+/);
  const splitAt = projectSegments.length - realSegments.length;
  const sameSegment = (a: string | undefined, b: string | undefined) => a !== undefined && b !== undefined && a.length === b.length && a.toLowerCase() === b.toLowerCase();
  if (splitAt < 1 || !realSegments.every((segment, index) => sameSegment(segment, projectSegments[splitAt + index])) || (splitAt === 1 && sameSegment(projectSegments[0], `${driveLetter}:`))) {
    return [projectPath];
  }
  return [projectPath, `${driveLetter}:\\${realSegments.join("\\")}`];
}

/** `BCe`：head/tail 的 relocatedCwd/cwd 是否匹配项目名 */
function snapshotMatchesProject(snapshot: HeadTailSnapshot, projectKey: string, caseFold: boolean): boolean {
  const cwd = scanTailRelocated(snapshot.tail) ?? scanHeadCwd(snapshot.head);
  if (cwd === undefined) return false;
  const sanitized = sanitizeProjectKeyForCompare(normalizeNfcOnDarwin(cwd));
  return caseFold ? sanitized.toLowerCase() === projectKey.toLowerCase() : sanitized === projectKey;
}

function scanTailRelocated(tail: string): string | undefined {
  // wD(tail, "relocated", "relocatedCwd")：type=relocated 行内的 relocatedCwd
  return scanTailTypedFieldLocal(tail, "relocatedCwd", "relocated") ?? scanHeadFieldLocal(tail, "cwd");
}

function scanHeadCwd(head: string): string | undefined {
  return scanHeadFieldLocal(head, "cwd");
}

// scanRawField twins：与 transcriptScan 的实现共享（避免跨层 import 循环，本地等价实现）
function unescapeRaw(text: string): string {
  if (!text.includes("\\")) return text;
  try {
    return JSON.parse(`"${text}"`) as string;
  } catch {
    return text;
  }
}

function scanTailTypedFieldLocal(text: string, field: string, type: string): string | undefined {
  const typeNeedle = `"type":"${type}"`;
  const needle = `"${field}":`;
  let end = text.length;
  while (end > 0) {
    const lineStart = text.lastIndexOf("\n", end - 1);
    const line = text.slice(lineStart + 1, end);
    end = lineStart;
    if (line.includes(needle) && line.includes(typeNeedle)) {
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null && parsed.type === type) {
          const value = parsed[field];
          if (typeof value === "string") return value;
        }
      } catch {}
    }
    if (lineStart < 0) break;
  }
  return;
}

function scanHeadFieldLocal(text: string, field: string): string | undefined {
  const needle = `"${field}":`;
  let offset = 0;
  while (offset < text.length) {
    const newline = text.indexOf("\n", offset);
    const line = newline < 0 ? text.slice(offset) : text.slice(offset, newline);
    offset = newline < 0 ? text.length : newline + 1;
    if (line.includes(needle)) {
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed === "object" && parsed !== null) {
          const value = parsed[field];
          if (typeof value === "string") return value;
        }
      } catch {}
    }
  }
  return;
}

function sanitizeProjectKeyForCompare(projectPath: string): string {
  return projectPath.replace(/[^a-zA-Z0-9]/g, "-");
}

/** `AD`：目录内是否藏有 relocated 到 projectPath 的会话（后端/文件双路） */
export async function dirHoldsRelocatedSession(
  dir: string,
  projectPath: string,
  caseFold: boolean,
  rest: HoverRest,
): Promise<boolean> {
  const hoverSource = rest !== undefined && rest.hoverRestOn ? rest.source : undefined;
  const segment = hoverSource === undefined ? undefined : transcriptKeySegmentOf(dir);
  if (hoverSource !== undefined && segment !== undefined) {
    const viaBackend = await backendDirHoldsRelocatedSession(segment, projectPath, caseFold, hoverSource);
    if (viaBackend !== undefined) return viaBackend;
  }
  if (isDisklessSessionNow()) return false;
  const sanitized = sanitizeProjectKeyForCompare(projectPath);
  let dirents;
  try {
    dirents = await fsPromises.readdir(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const dirent of dirents) {
    if (!dirent.isFile() || !dirent.name.endsWith(".jsonl")) continue;
    const snapshot = await readHeadTailSnapshot(path.join(dir, dirent.name));
    if (snapshot === null) continue;
    if (snapshotMatchesProject(snapshot, sanitized, caseFold)) return true;
  }
  return false;
}

/** `uGt`：后端枚举 transcript 键段做 relocated 判定 */
async function backendDirHoldsRelocatedSession(
  scopeKey: string,
  projectPath: string,
  caseFold: boolean,
  source: TranscriptBackendSource,
): Promise<boolean | undefined> {
  const { backend, transcriptKey, isKeySegment } = source as { backend: { listEntries: (q: unknown, o: unknown) => Promise<ListPage>; statStream?: unknown }; transcriptKey: (projectKey: string, sessionId: string) => unknown; isKeySegment: (value: string) => boolean };
  const sanitized = sanitizeProjectKeyForCompare(projectPath);
  let matched = false;
  const seen = new Set<string>();
  try {
    const outcome = await paginateList(
      (cursor) => backend.listEntries({ namespace: "transcript", projectKey: scopeKey }, listOptionsForScan(cursor)),
      async (items) => {
        for (const item of items as Array<{ kind?: string; key?: { namespace?: string; projectKey?: string; agentId?: unknown; sessionId?: string } }>) {
          if (
            item.kind !== "key" ||
            item.key?.namespace !== "transcript" ||
            item.key.projectKey !== scopeKey ||
            item.key.agentId !== undefined ||
            !isKeySegment(item.key.sessionId ?? "") ||
            seen.has(item.key.sessionId!)
          ) {
            continue;
          }
          const sessionId = item.key.sessionId!;
          const snapshot = await readHeadTailFromBackendKey(backend, transcriptKey(scopeKey, sessionId));
          if (snapshot === null) continue;
          seen.add(sessionId);
          if (snapshotMatchesProject(snapshot, sanitized, caseFold)) {
            matched = true;
            return;
          }
        }
      },
      { until: () => matched },
    );
    if (matched) return true;
    if (outcome.status !== "done") return;
  } catch {
    return;
  }
  return false;
}

async function readHeadTailFromBackendKey(backend: { read?: unknown; statStream?: unknown; readRecords?: unknown }, key: unknown): Promise<HeadTailSnapshot | null> {
  const read = (backend as { read: (requests: unknown) => Promise<{ ok: boolean; value?: { items: Array<{ found: boolean; value?: Uint8Array }> } }> }).read;
  if (typeof read !== "function") return null;
  try {
    const result = await read.call(backend, [{ key }]);
    if (!result.ok) return null;
    const item = result.value!.items[0]!;
    if (!item.found) return null;
    const bytes = Buffer.from(item.value!.buffer, item.value!.byteOffset, item.value!.byteLength);
    return { mtime: 0, size: bytes.length, head: bytes.toString("utf8", 0, Math.min(bytes.length, 65536)), tail: bytes.toString("utf8", Math.max(0, bytes.length - 65536)) };
  } catch {
    return null;
  }
}

/** `TD`：后端全量 transcript scope 键（失败且无页 → null） */
export async function backendScopeKeys(source: TranscriptBackendSource): Promise<string[] | null> {
  const { backend, isKeySegment } = source as { backend: { listEntries: (q: unknown, o: unknown) => Promise<ListPage> }; isKeySegment: (value: string) => boolean };
  const keysFound: string[] = [];
  const seen = new Set<string>();
  let pages = 0;
  try {
    const outcome = await paginateList(
      (cursor) => backend.listEntries({ namespace: "transcript" }, listOptionsForScan(cursor)),
      (items) => {
        for (const item of items as Array<{ kind?: string; scope?: { namespace?: string; projectKey?: string; sessionId?: string }; mtimeMs?: number }>) {
          const scopeKey = transcriptScopeKeyOfEntry(item, isKeySegment);
          if (scopeKey !== undefined && !seen.has(scopeKey)) {
            seen.add(scopeKey);
            keysFound.push(scopeKey);
          }
          pages++;
        }
      },
    );
    if (outcome.status === "error") return pages === 0 ? null : keysFound;
  } catch {
    return pages === 0 ? null : keysFound;
  }
  return keysFound;
}

function transcriptScopeKeyOfEntry(item: { kind?: string; scope?: { namespace?: string; projectKey?: string; sessionId?: string } }, isKeySegment: (value: string) => boolean): string | undefined {
  if (
    item.kind !== "scope" ||
    item.scope?.namespace !== "transcript" ||
    item.scope.projectKey === undefined ||
    item.scope.sessionId !== undefined ||
    !isKeySegment(item.scope.projectKey)
  ) {
    return;
  }
  return item.scope.projectKey;
}

/** `C3`：从后端 scope 键中挑出 cwd 的候选目录（主名/legacy 名/前缀匹配 + relocated 校验） */
export async function pickCandidateDirs(
  cwd: string,
  scopeKeys: string[],
  caseFold: boolean,
  rest: HoverRest,
): Promise<string[]> {
  const dirName = sanitizeProjectKeyForCompare(normalizeNfcOnDarwin(cwd));
  const exact = projectDirPathFor(cwd);
  const legacy = legacyProjectDirFor(cwd);
  const prefix = legacy === undefined && dirName.length > MAX_PROJECT_DIR_NAME ? dirName.slice(0, MAX_PROJECT_DIR_NAME) + "-" : undefined;
  const base = projectsDir();
  const fold = (value: string) => (caseFold ? value.toLowerCase() : value);
  const prefixFold = prefix !== undefined ? fold(prefix) : undefined;
  const dirNameFold = fold(dirName);
  let exactPresent = false;
  let legacyDir: string | undefined;
  const prefixMatches: string[] = [];
  const seenFolded = new Set<string>();
  for (const scopeKey of scopeKeys) {
    if (scopeKey === dirName) exactPresent = true;
    else if (legacy !== undefined) {
      if (legacyDir === undefined && fold(scopeKey) === fold(legacy)) legacyDir = path.join(base, scopeKey);
    } else if (prefixFold !== undefined && fold(scopeKey).startsWith(prefixFold) && fold(scopeKey) !== dirNameFold && !seenFolded.has(fold(scopeKey))) {
      seenFolded.add(fold(scopeKey));
      prefixMatches.push(scopeKey);
    }
  }
  const verified: string[] = [];
  for (const scopeKey of prefixMatches) {
    const candidate = path.join(base, scopeKey);
    if (await dirHoldsRelocatedSession(candidate, cwd, caseFold, rest)) verified.push(candidate);
  }
  return [...(exactPresent ? [exact] : []), ...(legacyDir !== undefined ? [legacyDir] : []), ...verified];
}

/** `dGt`：hover 门的候选目录（后端 scope 键不可得时退词法） */
async function hoverCandidateDirs(cwd: string, rest: NonNullable<HoverRest>): Promise<string[]> {
  const scopeKeys = await backendScopeKeys(rest.source);
  if (scopeKeys === null) {
    const legacy = legacyProjectDirFor(cwd);
    return [projectDirPathFor(cwd), ...(legacy !== undefined ? [path.join(projectsDir(), legacy)] : [])];
  }
  return pickCandidateDirs(cwd, scopeKeys, process.platform === "win32", rest);
}

/** `pc`：cwd 的候选 projects 目录（主目录 + legacy + 超长前缀 relocated 校验） */
export async function candidateDirsForCwd(cwd: string, rest: HoverRest, base: string = projectsDir()): Promise<string[]> {
  if (rest !== undefined && rest.hoverRestOn) return hoverCandidateDirs(cwd, rest);
  if (isDisklessSessionNow()) return [];
  const exact = projectDirPathFor(cwd, base);
  const found: string[] = [];
  try {
    await fsPromises.readdir(exact);
    found.push(exact);
  } catch {}
  const legacy = legacyProjectDirFor(cwd);
  if (legacy !== undefined) {
    const legacyDir = path.join(base, legacy);
    try {
      await fsPromises.readdir(legacyDir);
      found.push(legacyDir);
    } catch {}
    return found;
  }
  const derived = deriveProjectDirName(cwd);
  if (derived.length <= MAX_PROJECT_DIR_NAME) return found;
  const caseFold = process.platform === "win32";
  const fold = (value: string) => (caseFold ? value.toLowerCase() : value);
  const prefix = fold(derived.slice(0, MAX_PROJECT_DIR_NAME) + "-");
  const exactFold = fold(exact);
  try {
    for (const dirent of await fsPromises.readdir(base, { withFileTypes: true })) {
      if (!dirent.isDirectory() || !fold(dirent.name).startsWith(prefix)) continue;
      const candidate = path.join(base, dirent.name);
      if (fold(candidate) !== exactFold && (await dirHoldsRelocatedSession(candidate, cwd, caseFold, rest))) found.push(candidate);
    }
  } catch {}
  return found;
}

/** `pGt`：兄弟 worktree 的项目目录对 */
async function worktreeProjectDirs(cwd: string, rest: HoverRest, base: string): Promise<Array<{ worktreePath: string; projectDir: string }>> {
  const result: Array<{ worktreePath: string; projectDir: string }> = [];
  for (const worktreePath of await worktreeRootsOf(cwd)) {
    if (worktreePath === cwd) continue;
    const dirs = await candidateDirsForCwd(worktreePath, rest, base);
    if (rest !== undefined && rest.hoverRestOn) {
      const exact = projectDirPathFor(worktreePath);
      if (!dirs.includes(exact)) dirs.push(exact);
    }
    for (const projectDir of dirs) result.push({ worktreePath, projectDir });
  }
  return result;
}

/** `eGt`：realWorkspacePath → hover rest 选项 */
function realPathRestOf(source: TranscriptBackendSource | undefined, hoverOn: boolean): { hoverRestOn: boolean; realPath: (relative: string) => Promise<unknown> } | undefined {
  return source?.realWorkspacePath === undefined ? undefined : { hoverRestOn: hoverOn, realPath: source.realWorkspacePath };
}

/** `tS`：解析会话 transcript 路径（指定目录/主目录/worktree/后端 scope/全目录五层） */
export async function resolveTranscriptLocation(
  sessionId: string,
  dir: string | undefined,
  source: TranscriptBackendSource | undefined,
  hoverOn: boolean,
  base: string = projectsDir(),
): Promise<{ filePath: string; projectPath?: string; fileSize: number } | undefined> {
  const fileName = `${sessionId}.jsonl`;
  const backendScope = hoverOn && source !== undefined && source.isKeySegment!(sessionId) ? dedupeListEntriesProxy(source as never) : undefined;
  const hoverSource: HoverRest = backendScope === undefined ? undefined : { source: backendScope as unknown as TranscriptBackendSource, hoverRestOn: hoverOn };
  async function locateIn(projectDir: string, projectPath: string | undefined): Promise<{ filePath: string; projectPath?: string; fileSize: number } | undefined> {
    const filePath = path.join(projectDir, fileName);
    if (backendScope) {
      const segment = transcriptKeySegmentOf(projectDir);
      if (segment !== undefined) {
        try {
          const stat = await (backendScope.backend as { stat: (key: unknown) => Promise<{ ok: boolean; value?: { storedBytes?: number; size?: number } }> }).stat((backendScope as unknown as { transcriptKey: (p: string, s: string) => unknown }).transcriptKey(segment, sessionId));
          if (stat.ok) {
            const storedBytes = stat.value!.storedBytes ?? stat.value!.size ?? 0;
            if (storedBytes > 0) return { filePath, projectPath, fileSize: storedBytes };
          }
        } catch {}
        return;
      }
    }
    try {
      const stat = await fsPromises.stat(filePath);
      if (stat.size > 0) return { filePath, projectPath, fileSize: stat.size };
    } catch {}
    return;
  }
  if (dir) {
    const realDir = await realWorkspacePath(dir, source);
    const seen = new Set<string>();
    for (const variant of windowsDriveVariants(realDir, dir)) {
      for (const projectDir of await candidateDirsForCwd(variant, hoverSource, base)) {
        const fold = process.platform === "win32" ? projectDir.toLowerCase() : projectDir;
        if (seen.has(fold)) continue;
        seen.add(fold);
        const found = await locateIn(projectDir, variant);
        if (found) return found;
      }
    }
    for (const { worktreePath, projectDir } of await worktreeProjectDirs(realDir, hoverSource, base)) {
      const found = await locateIn(projectDir, worktreePath);
      if (found) return found;
    }
    return;
  }
  if (backendScope) {
    const mtimeByKey = new Map<string, { projectKey: string; mtimeMs: number }>();
    try {
      const outcome = await paginateList(
        (cursor) => (backendScope.backend as { listEntries: (q: unknown, o: unknown) => Promise<ListPage> }).listEntries({ namespace: "transcript" }, cursor !== undefined ? { cursor } : undefined),
        (items) => {
          for (const item of items as Array<{ kind?: string; scope?: { namespace?: string; projectKey?: string; sessionId?: string }; mtimeMs?: number }>) {
            const scopeKey = transcriptScopeKeyOfEntry(item, (backendScope as unknown as { isKeySegment: (v: string) => boolean }).isKeySegment);
            if (scopeKey === undefined) continue;
            const mtimeMs = item.kind === "scope" && item.mtimeMs !== undefined ? item.mtimeMs : Number.NEGATIVE_INFINITY;
            const existing = mtimeByKey.get(scopeKey);
            if (existing === undefined) mtimeByKey.set(scopeKey, { projectKey: scopeKey, mtimeMs });
            else if (mtimeMs > existing.mtimeMs) existing.mtimeMs = mtimeMs;
          }
        },
      );
      if (outcome.status === "error") return;
    } catch {
      return;
    }
    const ordered = [...mtimeByKey.values()];
    ordered.sort((a, b) => (a.mtimeMs !== b.mtimeMs ? b.mtimeMs - a.mtimeMs : a.projectKey < b.projectKey ? -1 : a.projectKey > b.projectKey ? 1 : 0));
    for (const { projectKey } of ordered) {
      const found = await locateIn(path.join(base, projectKey), undefined);
      if (found) return found;
    }
    return;
  }
  let names: string[];
  try {
    names = await fsPromises.readdir(base);
  } catch {
    return;
  }
  for (const name of names) {
    const found = await locateIn(path.join(base, name), undefined);
    if (found) return found;
  }
  return;
}

// ---------------------------------------------------------------------------
// TranscriptStore（原始 v6/Qn）
// ---------------------------------------------------------------------------

export class TranscriptUnreadableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranscriptUnreadableError";
  }
}

export interface Logger {
  log: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
}

export interface SessionDirEntry {
  dir: string;
  source: string;
}

export interface UnreadableSession {
  id: string;
  lastModified: number;
  fileSize: number;
  source: string;
  path: string;
  statKey: string;
}

type ProbeVerdict = "has" | "none" | "nothing" | { code?: string; lastModified: number; fileSize: number; statKey: string };

const CANDIDATE_DIRS_TTL_MS = 5000;
const UNREADABLE_BATCH_SIZE = 32;
const ELSEWHERE_MEMO_TTL_MS = 60000;

export interface SessionSummaryRow {
  lastModified: number;
  id: string;
  summary: string;
  customTitle?: string;
}

export interface TeleportInfo {
  teleportedFromSessionId?: string;
  teleportBranch?: string;
  teleportedMessageCount?: number;
  teleportedCountSkipsMetaRows?: boolean;
  teleportSavedAt?: number;
  skippedBranch?: string;
  branchCheckoutFailed?: boolean;
}

export class TranscriptStore {
  private readonly projectRoot: string;
  private readonly logger: Logger;
  private static readonly cache = new Map<string, TranscriptStore>();
  private readonly sessionMessages = new Map<string, Set<string>>();
  private readonly messages = new Map<string, Record<string, unknown>>();
  private readonly summaries = new Map<string, string>();
  private readonly customTitles = new Map<string, string>();
  private readonly fileHistorySnapshots = new Map<string, Record<string, unknown>>();
  private readonly teleportedFromSessionIds = new Map<string, string>();
  private readonly loadedSessions = new Set<string>();
  private readonly scanConfirmedNotTeleported = new Set<string>();
  private readonly sessionFilePaths = new Map<string, { filePath: string; hasMessages: boolean; source: string }>();
  private candidateDirsCache: { at: number; dirs: SessionDirEntry[] } | undefined;
  private readonly verdictMemo = new Map<string, { statKey: string; verdict: ProbeVerdict }>();
  private readonly elsewhereMemo = new Map<string, { statKey: string; at: number; opens: boolean }>();
  private unreadableRescanMemoAt: number | undefined;

  constructor(projectRoot: string, logger: Logger) {
    this.projectRoot = projectRoot;
    this.logger = logger;
  }

  /** `Qn.load`：按项目根缓存实例 */
  static async load(projectRoot: string, logger: Logger): Promise<TranscriptStore> {
    const dir = projectDirOfRoot(projectRoot);
    if (!TranscriptStore.cache.has(dir)) TranscriptStore.cache.set(dir, new TranscriptStore(projectRoot, logger));
    return TranscriptStore.cache.get(dir)!;
  }

  // -- 目录与候选 -----------------------------------------------------------

  private candidateDirsMemoLive(): boolean {
    return this.candidateDirsCache !== undefined && Date.now() - this.candidateDirsCache.at < CANDIDATE_DIRS_TTL_MS;
  }

  /** `windowFolderDirs`：主项目目录 + worktree 目录（同根窗口） */
  private async windowFolderDirs(rootReal: string): Promise<SessionDirEntry[]> {
    const dirs: SessionDirEntry[] = [{ dir: projectDirOfRoot(this.projectRoot), source: this.projectRoot }];
    for (const dir of await candidateDirsForCwd(rootReal, undefined)) if (!dirs.some((entry) => entry.dir === dir)) dirs.push({ dir, source: this.projectRoot });
    return dirs;
  }

  /** `candidateProjectDirs`：窗口目录 + 兄弟 worktree 目录（5s memo） */
  async candidateProjectDirs(options?: { fresh?: boolean }): Promise<SessionDirEntry[]> {
    if (!options?.fresh && this.candidateDirsMemoLive()) return this.candidateDirsCache!.dirs;
    const at = Date.now();
    const rootReal = await realWorkspacePathOfRoot(this.projectRoot);
    const dirs = await this.windowFolderDirs(rootReal);
    const push = (dir: string, source: string) => {
      if (!dirs.some((entry) => entry.dir === dir)) dirs.push({ dir, source });
    };
    let worktrees: string[];
    try {
      worktrees = await worktreeRootsOf(rootReal);
    } catch {
      worktrees = [];
    }
    for (const worktree of worktrees) {
      if (worktree === rootReal) continue;
      for (const dir of await candidateDirsForCwd(worktree, undefined)) push(dir, worktree);
    }
    this.candidateDirsCache = { at, dirs };
    return dirs;
  }

  // -- 不可读清单 -----------------------------------------------------------

  /** `unlistedUnreadableSessions`：不在已知列表中且不可读的会话（含"他处打开"过滤） */
  async unlistedUnreadableSessions(knownIds: Set<string>, options: { includeWorktrees: boolean }): Promise<Array<Omit<UnreadableSession, "path" | "statKey"> & { path?: string; statKey?: string }>> {
    const candidateDirs = options.includeWorktrees
      ? await this.candidateProjectDirs()
      : await this.windowFolderDirs(await realWorkspacePathOfRoot(this.projectRoot));
    const unlisted = new Set<string>();
    for (const { dir } of candidateDirs) {
      let names: string[];
      try {
        names = await fsPromises.readdir(dir);
      } catch {
        continue;
      }
      for (const name of names) {
        if (!name.endsWith(".jsonl")) continue;
        const id = sessionIdOrNull(name.slice(0, -6));
        if (id && !knownIds.has(id)) unlisted.add(id);
      }
    }
    const ids = [...unlisted];
    const probed = new Set<string>();
    const unreadable: UnreadableSession[] = [];
    for (let offset = 0; offset < ids.length; offset += UNREADABLE_BATCH_SIZE) {
      const batch = ids.slice(offset, offset + UNREADABLE_BATCH_SIZE);
      for (const found of await Promise.all(batch.map((id) => this.unreadableIn(id, candidateDirs, probed)))) if (found !== undefined) unreadable.push(found);
    }
    for (const key of this.verdictMemo.keys()) if (!probed.has(key)) this.verdictMemo.delete(key);
    const candidateDirSet = new Set(candidateDirs.map((entry) => entry.dir));
    const shape = (rows: UnreadableSession[]) =>
      rows.map(({ id, lastModified, fileSize, source }) => ({ id, lastModified, fileSize, source }));
    if (unreadable.length === 0 || options.includeWorktrees) return shape(unreadable);
    const filtered: UnreadableSession[] = [];
    let otherDirs: SessionDirEntry[] | undefined;
    for (const row of unreadable) {
      const memo = this.elsewhereMemo.get(row.path!);
      let opensElsewhere: boolean;
      if (memo !== undefined && memo.statKey === row.statKey && Date.now() - memo.at < ELSEWHERE_MEMO_TTL_MS) {
        opensElsewhere = memo.opens;
      } else {
        otherDirs ??= (await this.candidateProjectDirs()).filter((entry) => !candidateDirSet.has(entry.dir));
        opensElsewhere = false;
        for (const { dir } of otherDirs) {
          if ((await this.probeHasMessages(path.join(dir, `${row.id}.jsonl`))) === "has") {
            opensElsewhere = true;
            break;
          }
        }
        this.elsewhereMemo.set(row.path!, { statKey: row.statKey!, at: Date.now(), opens: opensElsewhere });
      }
      if (!opensElsewhere) filtered.push(row);
    }
    for (const [key, memo] of this.elsewhereMemo) if (Date.now() - memo.at >= ELSEWHERE_MEMO_TTL_MS) this.elsewhereMemo.delete(key);
    return shape(filtered);
  }

  /** `unreadableIn`：单会话在各候选目录的探活；首个 "has" 即视作可读 */
  private async unreadableIn(id: string, dirs: SessionDirEntry[], probed: Set<string>): Promise<UnreadableSession | undefined> {
    let firstUnreadable: UnreadableSession | undefined;
    for (const { dir, source } of dirs) {
      const filePath = path.join(dir, `${id}.jsonl`);
      probed.add(filePath);
      const verdict = await this.probeCandidate(filePath, { memo: true });
      if (verdict === "has") return;
      if (verdict !== "none" && verdict !== "nothing") {
        firstUnreadable ??= { id, source, lastModified: verdict.lastModified, fileSize: verdict.fileSize, path: filePath, statKey: verdict.statKey };
      }
    }
    return firstUnreadable;
  }

  /** `probeCandidate`：三态探活（nothing/none/has + 不可读细节；statKey 记忆） */
  async probeCandidate(filePath: string, options?: { follow?: boolean; memo?: boolean }): Promise<ProbeVerdict> {
    let stat: Awaited<ReturnType<typeof fsPromises.stat>>;
    try {
      stat = options?.follow ? await fsPromises.stat(filePath) : await fsPromises.lstat(filePath);
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === "ENOENT" || code === "ENOTDIR") return "nothing";
      const failedCode = code as string;
      try {
        const lstat = await fsPromises.lstat(filePath);
        return { code: failedCode, lastModified: lstat.mtime.getTime(), fileSize: lstat.size, statKey: `lstat:${lstat.mtimeMs}:${lstat.size}` };
      } catch {}
      try {
        const bucket = await fsPromises.stat(path.dirname(filePath));
        return { code: failedCode, lastModified: bucket.mtime.getTime(), fileSize: 0, statKey: `bucket:${bucket.mtimeMs}` };
      } catch {
        return { code: failedCode, lastModified: 0, fileSize: 0, statKey: "none" };
      }
    }
    if (!options?.follow && !stat.isFile()) return "none";
    if (stat.size === 0) return "nothing";
    const statKey = `${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
    if (options?.memo) {
      const memo = this.verdictMemo.get(filePath);
      if (memo?.statKey === statKey) return memo.verdict;
    }
    const verdict = await detectTranscriptHasMessages(filePath);
    if (verdict === "unknown") return { lastModified: stat.mtime.getTime(), fileSize: stat.size, statKey };
    if (options?.memo) this.verdictMemo.set(filePath, { statKey, verdict });
    return verdict;
  }

  private async probeHasMessages(filePath: string): Promise<ProbeVerdict> {
    return this.probeCandidate(filePath);
  }

  // -- 会话枚举 -------------------------------------------------------------

  /** `fetchSessions`：全候选目录取会话摘要（同 id 取最新 mtime） */
  async fetchSessions(includeEmpty = true): Promise<SessionSummaryRow[]> {
    const merged = new Map<string, SessionSummaryRow>();
    for (const { dir } of await this.candidateProjectDirs()) {
      for (const row of await this.fetchSessionsInDir(dir, includeEmpty)) {
        const existing = merged.get(row.id);
        if (!existing || row.lastModified > existing.lastModified) merged.set(row.id, row);
      }
    }
    return [...merged.values()];
  }

  /** `fetchSessionsInDir`：目录内 .jsonl → 摘要（sidechain/daemon/空壳跳过） */
  async fetchSessionsInDir(dir: string, includeEmpty: boolean): Promise<SessionSummaryRow[]> {
    let names: string[];
    try {
      names = await fsPromises.readdir(dir);
    } catch {
      return [];
    }
    return (
      await Promise.all(
        names.map(async (name): Promise<SessionSummaryRow | null> => {
          if (!name.endsWith(".jsonl")) return null;
          const id = sessionIdOrNull(name.slice(0, -6));
          if (!id) return null;
          const snapshot = await readHeadTailSnapshot(path.join(dir, name));
          if (!snapshot) return null;
          const { head, tail, mtime } = snapshot;
          const firstLineEnd = head.indexOf("\n");
          const firstLine = firstLineEnd >= 0 ? head.slice(0, firstLineEnd) : head;
          if (firstLine.includes('"isSidechain":true') || firstLine.includes('"isSidechain": true')) return null;
          if (!includeEmpty && headTailIsSidechainOrDaemonLocal(head, tail)) return null;
          const title = scanField(tail, "customTitle") ?? scanField(head, "customTitle") ?? scanField(tail, "aiTitle") ?? scanField(head, "aiTitle");
          const summary = title || scanField(tail, "lastPrompt") || scanField(tail, "summary") || firstPromptFromHeadLocal(head) || firstAttachmentKindLocal(head);
          if (!summary) return null;
          return { lastModified: mtime, id, summary, customTitle: title ?? undefined };
        }),
      )
    ).filter((row): row is SessionSummaryRow => row !== null);
  }

  /** `getSessionDiffs`：UI 会话 diff（基线占位，暂不实现） */
  async getSessionDiffs(_sessionId: string, _options: unknown, _extra: unknown): Promise<void> {
    return;
  }

  // -- 链与 teleport --------------------------------------------------------

  /** `getTranscript`：parentUuid/logicalParentUuid 链回溯（环检测） */
  getTranscript(leaf: Record<string, unknown> & { uuid: string; parentUuid?: string | null; logicalParentUuid?: string | null }): Array<Record<string, unknown>> {
    const chain: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    let current: Record<string, unknown> | undefined = leaf;
    while (current) {
      if (seen.has(current.uuid as string)) {
        this.logger.error(`Sessions.getTranscript: cycle in parent chain at message ${current.uuid}; keeping only the entries newer than the cycle`);
        break;
      }
      seen.add(current.uuid as string);
      chain.push(current);
      const parent = (current.parentUuid ?? current.logicalParentUuid) as string | undefined;
      current = parent ? this.messages.get(parent) : undefined;
    }
    return chain.reverse();
  }

  /** `teleportOriginOf`：teleport 源会话 id（memo → tail 扫描） */
  async teleportOriginOf(sessionId: string): Promise<string | undefined> {
    if (!isValidKeySegment(sessionId)) return;
    const known = this.knownTeleportOrigin(sessionId);
    if (known !== undefined) return known;
    return (await TranscriptStore.readTeleportMetadata(this.projectRoot, [sessionId])).get(sessionId)?.teleportedFromSessionId;
  }

  knownTeleportOrigin(sessionId: string): string | undefined {
    return this.teleportedFromSessionIds.get(sessionId);
  }

  /** `isTeleportedSession`：三态溯源（memo → tail → 全文扫描；扫描异常保守 true） */
  async isTeleportedSession(sessionId: string): Promise<boolean> {
    if (!isValidKeySegment(sessionId)) return false;
    if (this.teleportedFromSessionIds.has(sessionId)) return true;
    if ((await TranscriptStore.readTeleportMetadata(this.projectRoot, [sessionId])).get(sessionId)?.teleportedFromSessionId !== undefined) return true;
    if (this.scanConfirmedNotTeleported.has(sessionId)) return false;
    try {
      const hasMarker = await scanForTeleportMarkerLocal(path.join(projectDirOfRoot(this.projectRoot), `${sessionId}.jsonl`));
      if (!hasMarker) this.scanConfirmedNotTeleported.add(sessionId);
      return hasMarker;
    } catch (error) {
      this.logger.error(`Teleport-provenance scan failed for ${sessionId}, skipping Remote Control auto-enable: ${error}`);
      return true;
    }
  }

  /** `readSessionTailFields`：批量会话尾字段（teleport/skippedBranch/lastActivity） */
  static async readSessionTailFields(
    projectRoot: string,
    sessions: Array<{ sessionId: string; cwd?: string }>,
    options: { lastActivity?: boolean } = {},
  ): Promise<Map<string, { teleport?: TeleportInfo; lastActivity?: number }>> {
    const withActivity = options.lastActivity !== false;
    const baseDir = projectDirOfRoot(projectRoot);
    const result = new Map<string, { teleport?: TeleportInfo; lastActivity?: number }>();
    await Promise.all(
      sessions.map(async ({ sessionId, cwd }) => {
        if (!isValidKeySegment(sessionId)) return;
        const fileName = `${sessionId}.jsonl`;
        const snapshot = await readTailSnapshotLocal(path.join(baseDir, fileName), withActivity);
        const teleport: TeleportInfo = {};
        for (const line of snapshot?.tail.split("\n") ?? []) {
          if (line.includes('"teleported-from"')) {
            try {
              const parsed = JSON.parse(line);
              if (parsed.type === "teleported-from" && hasMessagesInTeleportLocal(parsed)) {
                teleport.teleportedFromSessionId = parsed.remoteSessionId;
                teleport.teleportBranch = parsed.branch;
                const counts = teleportCountFieldsLocal(parsed);
                if (counts !== undefined) {
                  teleport.teleportedMessageCount = counts.count;
                  if (counts.countSkipsMetaRows) teleport.teleportedCountSkipsMetaRows = true;
                }
                const savedAt = Date.parse(parsed.savedAt ?? "");
                if (snapshot !== undefined && Number.isFinite(savedAt)) teleport.teleportSavedAt = Math.min(savedAt, snapshot.mtime);
              }
            } catch {}
          } else if (line.includes('"teleport-skipped-branch"')) {
            try {
              const parsed = JSON.parse(line);
              if (parsed.type === "teleport-skipped-branch") {
                teleport.skippedBranch = parsed.branch;
                teleport.branchCheckoutFailed = parsed.failed;
              }
            } catch {}
          }
        }
        let lastActivity = snapshot?.lastActivity;
        const altDir = cwd === undefined ? undefined : projectDirOfRoot(cwd);
        if (withActivity && lastActivity === undefined && altDir !== undefined && altDir !== baseDir) {
          lastActivity = (await readTailSnapshotLocal(path.join(altDir, fileName), true))?.lastActivity;
        }
        const fields: { teleport?: TeleportInfo; lastActivity?: number } = {};
        if (Object.keys(teleport).length > 0) fields.teleport = teleport;
        if (lastActivity !== undefined) fields.lastActivity = lastActivity;
        if (fields.teleport !== undefined || lastActivity !== undefined) result.set(sessionId, fields);
      }),
    );
    return result;
  }

  /** `readNewestMessageTime`：两个项目目录里 tail 的最新 user/assistant 时间 */
  static async readNewestMessageTime(projectRoot: string, sessionId: string, altRoot: string): Promise<number | undefined> {
    if (!isValidKeySegment(sessionId)) return;
    for (const dir of new Set([projectDirOfRoot(projectRoot), projectDirOfRoot(altRoot)])) {
      const filePath = path.join(dir, `${sessionId}.jsonl`);
      let snapshot = await readTailSnapshotLocal(filePath, false);
      let found = snapshot && lastTimestampFromTailLocal(snapshot.tail);
      if (snapshot !== undefined && found === undefined) {
        snapshot = await readTailSnapshotLocal(filePath, false, LARGE_TAIL_BYTES_LOCAL);
        found = snapshot && lastTimestampFromTailLocal(snapshot.tail);
      }
      if (found !== undefined && found > 0) return found;
    }
    return;
  }

  /** `findRemoteControlHost`：bridge-session 序号最大的会话（web 会话匹配） */
  static async findRemoteControlHost(projectRoot: string, sessions: Array<{ sessionId: string; lastModified: number; cwd?: string }>, webSessionId: string): Promise<string | undefined> {
    const normalized = normalizeWebSessionIdLocal(webSessionId);
    const baseDir = projectDirOfRoot(projectRoot);
    const sequences = await Promise.all(
      sessions.map(async ({ sessionId, cwd }) => {
        if (!isValidKeySegment(sessionId)) return;
        const dirs = new Set(cwd === undefined ? [baseDir] : [projectDirOfRoot(cwd), baseDir]);
        for (const dir of dirs) {
          const snapshot = await readTailSnapshotLocal(path.join(dir, `${sessionId}.jsonl`), false);
          const sequence = snapshot === undefined ? undefined : bridgeSequenceFromTailLocal(snapshot.tail, sessionId);
          if (sequence !== undefined) return sequence.webSessionId === normalized ? sequence : undefined;
        }
        return;
      }),
    );
    let best: { sessionId: string; lastModified: number; sequenceNum: number } | undefined;
    for (const [index, row] of sessions.entries()) {
      const sequence = sequences[index];
      if (
        sequence !== undefined &&
        (best === undefined || sequence.sequenceNum > best.sequenceNum || (sequence.sequenceNum === best.sequenceNum && row.lastModified > best.lastModified))
      ) {
        best = { sessionId: row.sessionId, lastModified: row.lastModified, sequenceNum: sequence.sequenceNum };
      }
    }
    return best?.sessionId;
  }

  /** `readTeleportMetadata`：批量 teleport 元数据 */
  static async readTeleportMetadata(projectRoot: string, sessionIds: string[]): Promise<Map<string, TeleportInfo>> {
    const result = new Map<string, TeleportInfo>();
    const fields = await TranscriptStore.readSessionTailFields(
      projectRoot,
      sessionIds.map((sessionId) => ({ sessionId })),
      { lastActivity: false },
    );
    for (const [sessionId, field] of fields) if (field.teleport !== undefined) result.set(sessionId, field.teleport);
    return result;
  }

  // -- 文件解析 -------------------------------------------------------------

  /** `resolveSessionFile`：会话文件定位（memo → 新鲜重扫 → 不可读抛错） */
  async resolveSessionFile(sessionId: string): Promise<{ filePath: string; hasMessages: boolean; source: string } | undefined> {
    if (!sessionIdOrNull(sessionId)) return;
    const memo = this.sessionFilePaths.get(sessionId);
    if (memo && (await this.probeHasMessages(memo.filePath)) === "has") return memo;
    this.sessionFilePaths.delete(sessionId);
    let usedMemo = false;
    const scan = async (fresh: boolean): Promise<{ filePath: string; hasMessages: boolean; source: string } | undefined> => {
      const fileName = `${sessionId}.jsonl`;
      let emptyCandidate: { filePath: string; hasMessages: boolean; source: string } | undefined;
      let unreadable: { filePath: string; code?: string } | undefined;
      usedMemo = !fresh && this.candidateDirsMemoLive();
      for (const { dir, source } of await this.candidateProjectDirs({ fresh })) {
        const filePath = path.join(dir, fileName);
        const verdict = await this.probeCandidate(filePath, { follow: true });
        if (verdict === "nothing") continue;
        if (verdict === "has") {
          const found = { filePath, hasMessages: true, source };
          this.sessionFilePaths.set(sessionId, found);
          return found;
        }
        if (verdict === "none") emptyCandidate ??= { filePath, hasMessages: false, source };
        else unreadable ??= { filePath, code: verdict.code };
      }
      if (unreadable !== undefined) {
        const suffix = unreadable.code ? ` (${unreadable.code})` : "";
        throw new TranscriptUnreadableError(`Session ${sessionId}: transcript candidate ${unreadable.filePath} could not be read${suffix} — check permissions or try again`);
      }
      return emptyCandidate;
    };
    let found: { filePath: string; hasMessages: boolean; source: string } | undefined;
    try {
      found = await scan(false);
    } catch (error) {
      if (!usedMemo || this.candidateDirsCache?.at === this.unreadableRescanMemoAt) throw error;
      let rescanned: { filePath: string; hasMessages: boolean; source: string } | undefined;
      try {
        rescanned = await scan(true);
      } finally {
        this.unreadableRescanMemoAt = this.candidateDirsCache?.at;
      }
      if (rescanned?.hasMessages) return rescanned;
      throw error;
    }
    if (found?.hasMessages) return found;
    if (!usedMemo) return found;
    return (await scan(true)) ?? found;
  }

  // -- 装载/保存/fork -------------------------------------------------------

  /** `ensureSessionLoaded`：全量装载到内存（messages/summaries/titles/snapshots） */
  async ensureSessionLoaded(sessionId: string): Promise<boolean> {
    if (this.loadedSessions.has(sessionId)) return true;
    const resolved = await this.resolveSessionFile(sessionId);
    if (!resolved?.hasMessages) return false;
    const filePath = resolved.filePath;
    const byUuid = new Map<string, Record<string, unknown>>();
    const summaries = new Map<string, string>();
    let customTitle: string | undefined;
    let hasCustomTitle = false;
    const snapshots = new Map<string, Record<string, unknown>>();
    try {
      for (const entry of await readTranscriptEntriesLooseLocal(filePath)) {
        const record = entry as Record<string, unknown>;
        const type = record.type as string | undefined;
        if (type === "user" || type === "assistant" || type === "attachment" || type === "system") byUuid.set(record.uuid as string, record);
        else if (type === "progress") byUuid.set(record.uuid as string, record);
        else if (type === "summary" && record.leafUuid) summaries.set(record.leafUuid as string, record.summary as string);
        else if (type === "custom-title" && record.customTitle) {
          customTitle = record.customTitle as string;
          hasCustomTitle = true;
        } else if (type === "ai-title" && record.aiTitle && !hasCustomTitle) customTitle = record.aiTitle as string;
        else if (type === "teleported-from" && record.remoteSessionId && hasMessagesInTeleportLocal(record)) this.teleportedFromSessionIds.set(sessionId, record.remoteSessionId as string);
        else if (type === "file-history-snapshot") snapshots.set(record.messageId as string, record);
        else if (type === "file-history-delta") applyFileHistoryDeltaLocal(snapshots, record as never, { synthesizeMissingBase: true });
      }
    } catch {
      return false;
    }
    if (byUuid.size === 0) return false;
    this.sessionMessages.set(sessionId, new Set(byUuid.keys()));
    for (const [uuid, record] of byUuid) this.messages.set(uuid, record);
    for (const [leafUuid, summary] of summaries) this.summaries.set(leafUuid, summary);
    if (customTitle) this.customTitles.set(sessionId, customTitle);
    for (const [messageId, snapshot] of snapshots) this.fileHistorySnapshots.set(messageId, snapshot);
    this.loadedSessions.add(sessionId);
    return true;
  }

  /** `saveSession`：teleport 落盘（条目整形 + summary + teleport-from 标记） */
  async saveSession(sessionId: string, entries: Array<Record<string, unknown>>, summary: string | undefined, remoteSessionId: string | undefined, branch: string | undefined): Promise<number> {
    const dir = projectDirOfRoot(this.projectRoot);
    const filePath = path.join(dir, `${sessionId}.jsonl`);
    await fsPromises.mkdir(dir, { recursive: true });
    let body = "";
    const uuids = new Set<string>();
    const records = new Map<string, Record<string, unknown>>();
    let lastUuid: string | null = null;
    const now = Date.now();
    for (const entry of monotonizeTimestampsLocal(entries, now)) {
      if (!("message" in entry)) continue;
      const queued = entry.type === "user" ? (entry.queuedCommandEntry as { uuid?: string; attachment?: unknown } | undefined) : undefined;
      const uuid = queued?.uuid || (entry.uuid as string) || crypto.randomUUID();
      uuids.add(uuid);
      const timestamp = entry.timestamp as string;
      let record: Record<string, unknown>;
      if (queued) {
        record = {
          type: "attachment",
          attachment: queued.attachment,
          uuid,
          parentUuid: lastUuid,
          sessionId,
          timestamp,
          cwd: this.projectRoot,
          userType: "unknown",
          version: "1.0",
          isSidechain: false,
        };
      } else if (entry.type === "user") {
        const denial = "toolDenialUnanswered" in entry ? streamClosedReasonLocal(entry.toolDenialUnanswered) : undefined;
        record = {
          type: "user",
          message: { role: "user", content: (entry.message as { content: unknown }).content },
          uuid,
          parentUuid: lastUuid,
          sessionId,
          timestamp,
          cwd: this.projectRoot,
          userType: "unknown",
          version: "1.0",
          isSidechain: false,
          ...(entry.origin != null && { origin: entry.origin }),
          ...(entry.isSynthetic === true && { isMeta: true }),
          ...("isCompactSummary" in entry && entry.isCompactSummary === true && { isCompactSummary: true }),
          ...("interruptedByShutdown" in entry && entry.interruptedByShutdown === true && { interruptedByShutdown: true }),
          ...(denial !== undefined && { toolDenialUnanswered: denial }),
        };
      } else if (entry.type === "assistant") {
        record = {
          type: "assistant",
          message: entry.message,
          uuid,
          parentUuid: lastUuid,
          sessionId,
          timestamp,
          cwd: this.projectRoot,
          userType: "unknown",
          version: "1.0",
          isSidechain: false,
          requestId: uuid,
        };
      } else continue;
      records.set(uuid, record);
      body += JSON.stringify(record) + "\n";
      lastUuid = uuid;
    }
    if (summary && lastUuid) body += JSON.stringify({ type: "summary", leafUuid: lastUuid, summary }) + "\n";
    if (remoteSessionId) {
      const all = [...records.values()];
      const shownCount = countMatching(all, (record) => {
        const { isMeta, origin } = metaAndOriginOfLocal(record);
        return !isMeta || isInboxEntryDefaultLocal(origin);
      });
      const marker = {
        type: "teleported-from",
        remoteSessionId,
        branch,
        messageCount: records.size,
        visibleMessageCount: countMatching(all, (record) => !metaAndOriginOfLocal(record).isMeta),
        shownMessageCount: shownCount,
        savedAt: new Date(now).toISOString(),
      };
      body += JSON.stringify(marker) + "\n";
      this.teleportedFromSessionIds.set(sessionId, remoteSessionId);
    }
    await fsPromises.writeFile(filePath, body);
    this.sessionMessages.set(sessionId, uuids);
    for (const [uuid, record] of records) this.messages.set(uuid, record);
    this.loadedSessions.add(sessionId);
    this.logger.log(`Saved teleported session ${sessionId} with ${entries.length} messages`);
    return now;
  }

  /** `appendSkippedBranch`：teleport-skipped-branch 标记追加 */
  async appendSkippedBranch(sessionId: string, branch: string, failed: boolean): Promise<void> {
    if (!sessionIdOrNull(sessionId)) throw Error("invalid session id");
    const resolved = await this.resolveSessionFile(sessionId);
    const filePath = resolved?.filePath ?? path.join(projectDirOfRoot(this.projectRoot), `${sessionId}.jsonl`);
    const marker = { type: "teleport-skipped-branch", branch, failed };
    if (resolved) {
      if (!(await appendIfRegularLocal(filePath, JSON.stringify(marker) + "\n"))) {
        this.logger.warn(`appendSkippedBranch: ${filePath} moved mid-write — marker dropped for this attempt`);
      }
    } else {
      await createAndAppendLocal(filePath, JSON.stringify(marker) + "\n");
    }
  }

  /** `transcriptFile`：有消息的 transcript 路径（失败 null） */
  async transcriptFile(sessionId: string): Promise<string | undefined | null> {
    try {
      const resolved = await this.resolveSessionFile(sessionId);
      return resolved?.hasMessages === true ? resolved.filePath : undefined;
    } catch {
      return null;
    }
  }

  /** `locateTranscript`：会话所在项目目录（是否别的 worktree） */
  async locateTranscript(sessionId: string): Promise<{ folder: string; inOtherWorktree: boolean } | undefined> {
    const resolved = await this.resolveSessionFile(sessionId);
    if (!resolved?.hasMessages) return;
    return { folder: resolved.source, inOtherWorktree: resolved.source !== this.projectRoot };
  }

  /** `readSessionForHost`：按会话 cwd 选目录读宿主列表（空结果时上抛不可读错误） */
  async readSessionForHost<T>(sessionId: string, reader: (sessionId: string, options: { dir: string }) => Promise<T>, options?: { surfaceUnreadable?: boolean }): Promise<T> {
    let dir = this.projectRoot;
    const id = sessionIdOrNull(sessionId);
    let unreadable: TranscriptUnreadableError | undefined;
    if (id) {
      try {
        const resolved = await this.resolveSessionFile(id);
        if (resolved?.hasMessages) dir = resolved.source;
      } catch (error) {
        this.logger.warn(`readSessionForHost: resolution failed for ${id} (${error}) — trying the window folder`);
        if (options?.surfaceUnreadable && error instanceof TranscriptUnreadableError) unreadable = error;
      }
    }
    const rows = await reader(sessionId, { dir });
    if (unreadable !== undefined && Array.isArray(rows) && rows.length === 0) throw unreadable;
    return rows;
  }

  /** `readTrailingHookNotices`：tail 的 hook 停续通知（排除当前 uuid） */
  async readTrailingHookNotices(sessionId: string, excludeUuid: string): Promise<HookNoticeLocal[]> {
    const id = sessionIdOrNull(sessionId);
    if (!id) return [];
    let resolved: { filePath: string; hasMessages: boolean; source: string } | undefined;
    try {
      resolved = await this.resolveSessionFile(id);
    } catch {
      return [];
    }
    if (!resolved?.hasMessages) return [];
    let snapshot = await readTailSnapshotLocal(resolved.filePath, false);
    if (
      snapshot !== undefined &&
      snapshot.tail.includes('"preventContinuation":true') &&
      !snapshot.tail.includes(`"uuid":${JSON.stringify(excludeUuid)}`)
    ) {
      snapshot = (await readTailSnapshotLocal(resolved.filePath, false, LARGE_TAIL_BYTES_LOCAL)) ?? snapshot;
    }
    return snapshot === undefined ? [] : trailingHookNoticesLocal(snapshot.tail, excludeUuid, sessionId);
  }

  /** `renameSession`：写入 custom-title（迁移时重试 + 镜像到空壳存根） */
  async renameSession(sessionId: string, title: string, skipIfMissing: boolean): Promise<boolean> {
    if (!sessionIdOrNull(sessionId)) return true;
    const resolved = await this.resolveSessionFile(sessionId);
    const filePath = resolved?.filePath ?? path.join(projectDirOfRoot(this.projectRoot), `${sessionId}.jsonl`);
    const write = async (marker: Record<string, unknown>): Promise<boolean> => {
      const line = JSON.stringify(marker) + "\n";
      if (!resolved) {
        await createAndAppendLocal(filePath, line);
        return true;
      }
      if (await appendIfRegularLocal(filePath, line)) return true;
      const moved = await this.resolveSessionFile(sessionId);
      return Boolean(moved?.hasMessages && (await appendIfRegularLocal(moved.filePath, line)));
    };
    if (skipIfMissing && (await readHeadTailSnapshot(filePath)) === null) return true;
    const marker = { type: "custom-title", sessionId, customTitle: title };
    if (!(await write(marker))) throw Error(`Session ${sessionId} transcript moved during rename — try again`);
    if (resolved?.hasMessages) await this.mirrorTitleIntoStubs(sessionId, resolved, marker);
    this.customTitles.set(sessionId, title);
    return false;
  }

  /** `mirrorTitleIntoStubs`：把标题镜像进其他候选目录的空壳存根 */
  private async mirrorTitleIntoStubs(sessionId: string, resolved: { filePath: string }, marker: Record<string, unknown>): Promise<void> {
    const line = JSON.stringify(marker) + "\n";
    const sourceDir = path.dirname(resolved.filePath);
    for (const { dir } of await this.candidateProjectDirs()) {
      if (dir === sourceDir) continue;
      const stubPath = path.join(dir, `${sessionId}.jsonl`);
      try {
        if ((await detectTranscriptHasMessages(stubPath)) === "none") await appendIfRegularLocal(stubPath, line);
      } catch (error) {
        this.logger.warn(`renameSession: could not mirror the title into ${stubPath}: ${error}`);
      }
    }
  }

  /** `forkSession`：从指定消息 fork 新会话（compact 边界折叠 + uuid 换代 + 快照搬运） */
  async forkSession(sessionId: string, upToUuid: string | undefined): Promise<string> {
    if (!sessionIdOrNull(sessionId)) throw Error("invalid session id");
    this.loadedSessions.delete(sessionId);
    const messageIds = (await this.ensureSessionLoaded(sessionId)) ? this.sessionMessages.get(sessionId) : undefined;
    if (!messageIds) throw Error(`Session ${sessionId} not found`);
    const all: Array<Record<string, unknown>> = Array.from(messageIds).flatMap((uuid) => {
      const message = this.messages.get(uuid);
      return message ? [message] : [];
    });
    const newest = all.toSorted((a, b) => new Date(b.timestamp as string).getTime() - new Date(a.timestamp as string).getTime())[0];
    if (!newest) throw Error(`No messages found for session ${sessionId}`);
    let chain = this.getTranscript(newest as never) as Array<Record<string, unknown>>;
    if (upToUuid) {
      const nonSidechain = all.filter((entry) => !entry.isSidechain);
      const lastVisible = chain.findLast((entry) => entry.type === "user" || entry.type === "assistant") ?? newest;
      const appended = nonSidechain.slice(nonSidechain.indexOf(lastVisible) + 1);
      const combined = chain.concat(appended);
      const index = findQueuedEntryIndexLocal(combined as never, upToUuid);
      const found = index < chain.length ? index : -1;
      if (found !== -1) chain = chain.slice(0, found + 1);
      else {
        const target = this.messages.get(upToUuid);
        const pivot = combined[index] ?? (target && messageIds.has(target.uuid as string) ? target : nonSidechain[findQueuedEntryIndexLocal(nonSidechain as never, upToUuid)]);
        if (!pivot) throw Error(`Message ${upToUuid} not found in session ${sessionId}`);
        chain = this.getTranscript(pivot as never) as Array<Record<string, unknown>>;
      }
    }
    const lastKeptUuid = upToUuid ? (chain.at(-1)?.uuid as string | undefined) : undefined;
    const lastVisibleIndex = chain.findLastIndex((entry) => entry.type === "user" || entry.type === "assistant");
    const boundaryIndex = chain.findIndex((entry, index) => index > lastVisibleIndex && entry.type === "system" && entry.subtype === "compact_boundary");
    if (boundaryIndex > 0) chain = chain.slice(0, boundaryIndex);
    const pivot = chain.at(-1);
    chain = (
      mergeUndeliveredAssistantEntriesLocal(
        new Map(all.slice(0, all.indexOf(pivot as Record<string, unknown>) + 1).map((entry) => [entry.uuid as string, entry])) as never,
        chain as never,
        new Set(chain.map((entry) => entry.uuid as string)),
      ) as unknown as Array<Record<string, unknown>>
    )
      .filter((entry) => entry !== pivot)
      .concat(pivot!);
    const byUuid = new Map(all.map((entry) => [entry.uuid as string, entry]));
    const keptUuids = new Set(chain.map((entry) => entry.uuid as string));
    let rebuilt = chain;
    chain = [];
    for (const entry of rebuilt) {
      if (entry.type !== "system" || entry.subtype !== "compact_boundary") {
        chain.push(entry);
        continue;
      }
      const preserved = (entry.compactMetadata as Record<string, unknown> | undefined)?.preservedMessages ?? (entry.compactMetadata as Record<string, unknown> | undefined)?.preservedSegment;
      if (!preserved) {
        chain.push(entry);
        continue;
      }
      const anchorUuid = (preserved as { anchorUuid: string }).anchorUuid;
      const boundaryUuids = new Set(extractPreservedUuidsLocal(entry as never) as string[]);
      const afterBoundary = new Set(rebuilt.slice(rebuilt.indexOf(entry) + 1).map((e) => e.uuid as string));
      const straddles = upToUuid !== undefined && [...boundaryUuids].some((uuid) => afterBoundary.has(uuid)) && [...boundaryUuids].some((uuid) => !afterBoundary.has(uuid));
      if (straddles) chain = chain.filter((kept) => !boundaryUuids.has(kept.uuid as string));
      if (!keptUuids.has(anchorUuid) || anchorUuid === lastKeptUuid || straddles) {
        chain.push({
          ...entry,
          compactMetadata: { ...(entry.compactMetadata as Record<string, unknown>), preservedMessages: undefined, preservedSegment: undefined },
        });
        continue;
      }
      for (const uuid of boundaryUuids) {
        const walked: Array<Record<string, unknown>> = [];
        for (let current = byUuid.get(uuid); current && !keptUuids.has(current.uuid as string); current = byUuid.get(current.parentUuid as string)) {
          keptUuids.add(current.uuid as string);
          walked.push(current);
        }
        for (const walkedEntry of walked.reverse()) chain.push(walkedEntry);
      }
      chain.push(entry);
    }
    const forkId = crypto.randomUUID();
    const sourcePath = this.sessionFilePaths.get(sessionId)?.filePath ?? path.join(projectDirOfRoot(this.projectRoot), `${sessionId}.jsonl`);
    const forkDir = projectDirOfRoot(await realWorkspacePathOfRoot(this.projectRoot));
    await fsPromises.mkdir(forkDir, { recursive: true });
    const forkPath = path.join(forkDir, `${forkId}.jsonl`);
    const summary = chain.length > 0 ? this.summaries.get(chain[chain.length - 1]!.uuid as string) : undefined;
    const snapshots = new Map<string, Record<string, unknown>>();
    const deltas: Array<Record<string, unknown>> = [];
    for (const entry of await readTranscriptEntriesLooseLocal(sourcePath)) {
      const record = entry as Record<string, unknown>;
      if (record.type === "file-history-snapshot") snapshots.set(record.messageId as string, record);
      else if (record.type === "file-history-delta") deltas.push(record);
    }
    const remapping = new Map<string, string>();
    for (const entry of chain) remapping.set(entry.uuid as string, crypto.randomUUID());
    for (const delta of deltas) if (remapping.has(delta.messageId as string)) applyFileHistoryDeltaLocal(snapshots, delta as never);
    const withoutProgress = chain.filter((entry) => entry.type !== "progress");
    if (withoutProgress.length === 0) throw Error(`Session ${sessionId} has no messages to fork`);
    const indexByUuid = new Map<string, number>();
    chain.forEach((entry, index) => indexByUuid.set(entry.uuid as string, index));
    const forked: Array<Record<string, unknown>> = [];
    const forkedSnapshots: Array<Record<string, unknown>> = [];
    let body = "";
    const savedAtIso = new Date().toISOString();
    const seenBackups = new Set<string>();
    for (let index = 0; index < withoutProgress.length; index++) {
      const entry = withoutProgress[index]!;
      const newUuid = remapping.get(entry.uuid as string)!;
      let parentUuid: string | null = null;
      if (entry.parentUuid) {
        let parentId = entry.parentUuid as string;
        let searchIndex = indexByUuid.get(entry.uuid as string)!;
        while (parentId) {
          const parentIndex = indexByUuid.get(parentId);
          if (parentIndex === undefined || parentIndex >= searchIndex) break;
          const parent = chain[parentIndex]!;
          if (parent.type !== "progress") {
            parentUuid = remapping.get(parentId) || null;
            break;
          }
          searchIndex = parentIndex;
          parentId = parent.parentUuid as string;
        }
      }
      const entryIndex = indexByUuid.get(entry.uuid as string)!;
      const previous = chain[entryIndex - 1];
      const assistantSourceUuid =
        entry.type === "user"
          ? entry.sourceToolAssistantUUID
          : entry.type === "assistant" && previous?.type === "assistant" && (previous.message as { id?: string }).id === (entry.message as { id?: string }).id
            ? previous.uuid
            : undefined;
      if (parentUuid === null && entry.parentUuid && assistantSourceUuid && (indexByUuid.get(assistantSourceUuid as string) ?? Number.POSITIVE_INFINITY) < entryIndex) {
        parentUuid = remapping.get(assistantSourceUuid as string) ?? null;
      }
      const timestamp = index === withoutProgress.length - 1 ? savedAtIso : entry.timestamp;
      const neutralized = entry.type === "system" && entry.subtype === "model_refusal_fallback" ? { neutralizedByFork: true } : undefined;
      const remappedSourceUuid = lookupEntryBySourceUuidLocal(entry as never, remapping);
      const forkedEntry: Record<string, unknown> = {
        ...entry,
        ...neutralized,
        ...remapCompactMetadataUuidsLocal(entry as never, remapping),
        ...(remappedSourceUuid !== undefined && entry.type === "attachment" && (entry.attachment as { type?: string }).type === "queued_command" && { attachment: { ...(entry.attachment as Record<string, unknown>), source_uuid: remappedSourceUuid } }),
        uuid: newUuid,
        parentUuid,
        logicalParentUuid: entry.logicalParentUuid == null ? entry.logicalParentUuid : (remapping.get(entry.logicalParentUuid as string) ?? null),
        sessionId: forkId,
        timestamp,
        sessionKind: undefined,
      };
      forked.push(forkedEntry);
      body += JSON.stringify(forkedEntry) + "\n";
      const snapshot = snapshots.get(entry.uuid as string);
      if (snapshot) {
        const newMessageId = remapping.get(entry.uuid as string)!;
        const cloned = { ...(snapshot as Record<string, unknown>), messageId: newMessageId, snapshot: { ...(snapshot as { snapshot: Record<string, unknown> }).snapshot, messageId: newMessageId } };
        body += JSON.stringify(cloned) + "\n";
        forkedSnapshots.push(cloned);
        copyFileHistoryBackupsLocal((snapshot as { snapshot: { trackedFileBackups?: Record<string, { backupFileName?: string }> } }).snapshot, sessionId, forkId, this.logger, seenBackups);
      }
    }
    const lastUuid = forked[forked.length - 1]?.uuid as string | undefined;
    if (summary && lastUuid) body += JSON.stringify({ type: "summary", leafUuid: lastUuid, summary }) + "\n";
    const forkTitle = `${this.customTitles.get(sessionId) || titleFromMessagesLocal(forked as never) || "Forked session"} (fork)`;
    body += JSON.stringify({ type: "custom-title", sessionId: forkId, customTitle: forkTitle }) + "\n";
    await fsPromises.appendFile(forkPath, body);
    this.sessionMessages.set(forkId, new Set(forked.map((entry) => entry.uuid as string)));
    for (const entry of forked) this.messages.set(entry.uuid as string, entry);
    for (const snapshot of forkedSnapshots) this.fileHistorySnapshots.set(snapshot.messageId as string, snapshot);
    if (summary && lastUuid) this.summaries.set(lastUuid, summary);
    this.customTitles.set(forkId, forkTitle);
    this.loadedSessions.add(forkId);
    return forkId;
  }
}

// ---------------------------------------------------------------------------
// 项目目录与工具（本地薄封装）
// ---------------------------------------------------------------------------

/** `Zs`：项目根 → projects/<dir> */
function projectDirOfRoot(projectRoot: string): string {
  return path.join(projectsDir(), deriveProjectDirName(projectRoot));
}

/** `fu`（根路径形态） */
async function realWorkspacePathOfRoot(projectRoot: string): Promise<string> {
  try {
    return normalizeNfcOnDarwin(await fsPromises.realpath(projectRoot));
  } catch {
    return normalizeNfcOnDarwin(projectRoot);
  }
}

/** `gr`：计数匹配（原始 3056） */
function countMatching<T>(items: T[], predicate: (item: T) => boolean): number {
  let count = 0;
  for (const item of items) count += Number(!!predicate(item));
  return count;
}

// transcriptScan 家族的本地别名（保持对照表符号可检索）
import { streamClosedReason as streamClosedReasonLocal, isInboxEntryDefault as isInboxEntryDefaultLocal } from "../core/taskNotification";
import {
  buildConversationEntries as buildConversationEntriesLocal,
  scanHeadTailField as scanField,
  firstPromptFromHead as firstPromptFromHeadLocal,
  firstAttachmentKind as firstAttachmentKindLocal,
  titleFromMessages as titleFromMessagesLocal,
  headTailIsSidechainOrDaemon as headTailIsSidechainOrDaemonLocal,
  monotonizeTimestamps as monotonizeTimestampsLocal,
  toHostEntry as toHostEntryLocal,
  metaAndOriginOf as metaAndOriginOfLocal,
  extractPreservedUuids as extractPreservedUuidsLocal,
  remapCompactMetadataUuids as remapCompactMetadataUuidsLocal,
  findQueuedEntryIndex as findQueuedEntryIndexLocal,
  lookupEntryBySourceUuid as lookupEntryBySourceUuidLocal,
  applyFileHistoryDelta as applyFileHistoryDeltaLocal,
  copyFileHistoryBackups as copyFileHistoryBackupsLocal,
  appendIfRegular as appendIfRegularLocal,
  createAndAppend as createAndAppendLocal,
  readTranscriptEntriesLoose as readTranscriptEntriesLooseLocal,
  trailingHookNotices as trailingHookNoticesLocal,
  type HookNotice as HookNoticeLocal,
  scanForTeleportMarker as scanForTeleportMarkerLocal,
  bridgeSequenceFromTail as bridgeSequenceFromTailLocal,
  normalizeWebSessionId as normalizeWebSessionIdLocal,
  teleportCountFields as teleportCountFieldsLocal,
  hasMessagesInTeleport as hasMessagesInTeleportLocal,
  readTailSnapshot as readTailSnapshotLocal,
  lastTimestampFromTail as lastTimestampFromTailLocal,
  LARGE_TAIL_BYTES as LARGE_TAIL_BYTES_LOCAL,
  mergeUndeliveredAssistantEntries as mergeUndeliveredAssistantEntriesLocal,
} from "./transcriptScan";

void buildConversationEntriesLocal;
void toHostEntryLocal;
