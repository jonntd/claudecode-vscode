/**
 * projectDirs.ts —— 内嵌 CLI 项目目录解析（configDir/projects 下的 slug 目录）与
 * cwd 搬迁检测（存储层前半 4/7）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [77735-77757]  lm/Gwn/XS/c1/oM/NDe → 项目键工具（slug ≤200 + hash36 后缀、
 *                     大小写归一、反斜杠归一）
 *   - [77758-77774]  Wwn  → isRelocatedCwdRealpath（大小写变体 + 敏感路径 + 排除
 *                     前缀 + realpath 后仍是变体）
 *   - [77775-77782]  Kwn  → isPathExcludedByPrefixes（前缀相等或目录前缀）
 *   - [77783-77785]  MDe  → isCaseInsensitivePlatform（win32/darwin）
 *   - [77786-77802]  Rc/yE/N7/u1/m$e → projectsDir / 主目录名 / 旧目录名 / 目录路径 /
 *                     projects 子目录 → projectKey
 *   - [77803-77813]  M7   → realpathOrInput（hoverRest 实路径解析，失败回退原值）
 *   - [77814-77826]  h$e  → driveRelativeCandidates（win32 盘符相对路径候选）
 *   - [77827-77849]  U7   → isCwdRelocatedInDir（后端 scope 命中或逐 .jsonl 快照比对）
 *   - [77850-77855]  g$e  → snapshotMatchesCwd（tail 的 relocated[type=relocatedCwd]
 *                     优先，head 的 cwd 兜底）
 *   - [77856-77892]  qwn  → scanBackendProjectForCwd（后端 key 枚举 + head/tail 比对）
 *   - [77893-77923]  d1   → findProjectDirs（主目录 + 旧名目录 + 200 截断碰撞扫描）
 *   - [77924-77931]  Vwn  → findProjectDirsViaBackend（后端 projectKeys 命中装配）
 *   - [77932-77957]  F7   → listTranscriptProjectKeys（后端 scope 枚举；全失败 → null）
 *   - [77958-77982]  _$e  → matchProjectDirsFromKeys（主/旧/哈希前缀候选 + 搬迁复核）
 *   - [77983-77995]  Ywn  → findWorktreeProjectDirs（worktree 感知）
 *
 * 原始压缩符号 → 新命名对照：
 *   lm   → MAX_PROJECT_DIR_NAME（200） Gwn → projectHash36      XS → sanitizeProjectKey
 *   c1   → deriveProjectDirName        oM  → normalizePathForCompare
 *   NDe  → isCaseVariantOf             Wwn → isRelocatedCwdRealpath
 *   Kwn  → isPathExcludedByPrefixes    MDe → isCaseInsensitivePlatform
 *   Rc   → projectsDir                 yE  → primaryProjectDirName
 *   N7   → legacyProjectDirName        u1  → projectDirFor
 *   m$e  → projectKeyFromProjectsChild M7  → realpathOrInput
 *   h$e  → driveRelativeCandidates     U7  → isCwdRelocatedInDir
 *   g$e  → snapshotMatchesCwd          qwn → scanBackendProjectForCwd
 *   d1   → findProjectDirs             Vwn → findProjectDirsViaBackend
 *   F7   → listTranscriptProjectKeys   _$e → matchProjectDirsFromKeys
 *   Ywn  → findWorktreeProjectDirs
 *   rm   → fsSync  Ei → fsPromises  Li → pathMod  bi → normalizeDarwinNfc
 *   u8   → isSensitiveOsPath  fm → claudeConfigDir  YYt → projectDirName
 *   $u   → isDisklessSession  s1 → paginateEntries  s$e → listWorktreePaths
 *
 * 外部依赖（区间外/既有批次，直接 import）：
 *   bi/u8  → normalizeDarwinNfc/isSensitiveOsPath（../cli-runtime/pathTrustBox）
 *   fm/YYt → claudeConfigDir/projectDirName（../cli-runtime/cliSpanFilters）
 *   $u     → isDisklessSession（../core/sessionContext）
 *   s1     → paginateEntries（../storage/transcriptRead，@25945-25967 同体）
 *   s$e    → listWorktreePaths（../storage/pluginPrompt；s$e @77410-77430 与扩展副本
 *            If @26061 同体，其 Windows git 解析族 Iwn/Own/Cwn @77306-77408 位于区间外）
 *   u$/d$/p$/l1/f$e → transcriptReadFast（./transcriptReadFast）
 *   L7/l$e → lastLineFieldValue/firstLineFieldValue（./transcriptFields）
 *
 * [还原省略] Gwn 的哈希体 xtn（@75279，区间外）以同体 stringHash32 本地还原。
 */

import * as fsPromises from "fs/promises";
import * as pathMod from "path";
import { normalizeDarwinNfc, isSensitiveOsPath } from "../cli-runtime/pathTrustBox";
import { claudeConfigDir, projectDirName } from "../cli-runtime/cliSpanFilters";
import { isDisklessSession } from "../core/sessionContext";
import { listWorktreePaths } from "../storage/pluginPrompt";
import { paginateEntries } from "../storage/transcriptRead";
import type { RealPathRestOptions } from "../storage/transcriptRead";
import { firstLineFieldValue, lastLineFieldValue } from "./transcriptFields";
import {
  listScanOptions,
  readHeadTailFromSource,
  readHeadTailSnapshot,
  transcriptScopeProjectKey,
} from "./transcriptReadFast";
import type {
  TranscriptHoverOptions,
  TranscriptListEntry,
  TranscriptSource,
} from "./transcriptReadFast";

// ---------------------------------------------------------------------------
// 项目键工具（slug ≤200 + hash36 后缀）
// ---------------------------------------------------------------------------

/** xtn（@75279，区间外）→ stringHash32：djb2 滚动哈希（transcriptRead.ts 同体）。 */
function stringHash32(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index++) hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
  return hash;
}

/** Gwn（@77736-77738）→ projectHash36：|hash| 的 36 进制串。 */
export function projectHash36(projectPath: string): string {
  return Math.abs(stringHash32(projectPath)).toString(36);
}

/** XS（@77739-77741）→ sanitizeProjectKey：非字母数字 → "-"。 */
export function sanitizeProjectKey(projectPath: string): string {
  return projectPath.replace(/[^a-zA-Z0-9]/g, "-");
}

/** lm（@77735）：项目目录名截断上限。 */
export const MAX_PROJECT_DIR_NAME = 200;

/** c1（@77742-77746）→ deriveProjectDirName：净化名 ≤200 直接用；否则截断 + "-" + hash36。 */
export function deriveProjectDirName(projectPath: string): string {
  const sanitized = sanitizeProjectKey(projectPath);
  if (sanitized.length <= MAX_PROJECT_DIR_NAME) return sanitized;
  return `${sanitized.slice(0, MAX_PROJECT_DIR_NAME)}-${projectHash36(projectPath)}`;
}

/** oM（@77747-77750）→ normalizePathForCompare：反斜杠归一，win 比较时再小写。 */
export function normalizePathForCompare(pathText: string, caseFold: boolean): string {
  const slashed = pathText.replaceAll("\\", "/");
  return caseFold ? slashed.toLowerCase() : slashed;
}

/** NDe（@77751-77757）→ isCaseVariantOf：净化名等值（按大小写折叠）但原始路径不等值。 */
export function isCaseVariantOf(pathA: string, pathB: string, caseFold: boolean): boolean {
  const nfcA = normalizeDarwinNfc(pathA);
  const nfcB = normalizeDarwinNfc(pathB);
  const fold = (value: string) => (caseFold ? value.toLowerCase() : value);
  if (fold(sanitizeProjectKey(nfcA)) !== fold(sanitizeProjectKey(nfcB))) return false;
  return normalizePathForCompare(nfcA, caseFold) !== normalizePathForCompare(nfcB, caseFold);
}

/**
 * Wwn（@77758-77774）→ isRelocatedCwdRealpath：pathA/pathB 大小写变体（同一目录的
 * 大小写漂移）判定。先比净化名（折叠），排除敏感路径与 isExcluded 命中者；再解析
 * pathA 实路径（hoverRest 走源解析器，失败即 false），与 pathB 的 realpathOrInput
 * 复比变体。
 */
export async function isRelocatedCwdRealpath(
  pathA: string,
  pathB: string,
  caseFold: boolean,
  isExcluded: (path: string) => boolean | Promise<boolean>,
  rest?: RealPathRestOptions,
): Promise<boolean> {
  if (!isCaseVariantOf(pathA, pathB, caseFold)) return false;
  if (isSensitiveOsPath(pathA) || isSensitiveOsPath(pathB)) return false;
  if ((await isExcluded(pathA)) || (await isExcluded(pathB))) return false;
  let realA: string;
  try {
    if (rest !== undefined && rest.hoverRestOn) {
      const resolved = await rest.realPath(pathA);
      if (!resolved.ok || !resolved.value.found) return false;
      realA = normalizeDarwinNfc(resolved.value.path);
    } else realA = normalizeDarwinNfc(await fsPromises.realpath(pathA));
  } catch {
    return false;
  }
  const realB = await realpathOrInput(pathB, rest);
  return isCaseVariantOf(realA, realB, caseFold);
}

/**
 * Kwn（@77775-77782）→ isPathExcludedByPrefixes：pathText 等于某前缀或位于其
 * 目录下（前缀以 "/" 收尾原样使用，否则补 "/"）。
 */
export function isPathExcludedByPrefixes(pathText: string, prefixes: string[] | undefined, caseFold: boolean): boolean {
  if (prefixes === undefined) return false;
  const foldedPath = normalizePathForCompare(normalizeDarwinNfc(pathText), caseFold);
  return prefixes.some((prefix) => {
    const foldedPrefix = normalizePathForCompare(normalizeDarwinNfc(prefix), caseFold);
    return foldedPath === foldedPrefix || foldedPath.startsWith(foldedPrefix.endsWith("/") ? foldedPrefix : foldedPrefix + "/");
  });
}

/** MDe（@77783-77785）→ isCaseInsensitivePlatform：win32 或 darwin。 */
export function isCaseInsensitivePlatform(): boolean {
  return process.platform === "win32" || process.platform === "darwin";
}

// ---------------------------------------------------------------------------
// 项目目录名与路径
// ---------------------------------------------------------------------------

/** Rc（@77786-77788）→ projectsDir：configDir/projects。 */
export function projectsDir(): string {
  return pathMod.join(claudeConfigDir(), "projects");
}

/** yE（@77789-77791）→ primaryProjectDirName：CLAUDE_CODE_PROJECT_DIR_NAME 覆盖优先，缺省 slug。 */
export function primaryProjectDirName(projectPath: string): string {
  return projectDirName() ?? deriveProjectDirName(projectPath);
}

/** N7（@77792-77795）→ legacyProjectDirName：与主名相同（无 hash 后缀差异）则无旧名。 */
export function legacyProjectDirName(projectPath: string): string | undefined {
  const sanitized = deriveProjectDirName(projectPath);
  return sanitized === primaryProjectDirName(projectPath) ? undefined : sanitized;
}

/** u1（@77796-77798）→ projectDirFor：baseDir/主名。 */
export function projectDirFor(projectPath: string, baseDir: string = projectsDir()): string {
  return pathMod.join(baseDir, primaryProjectDirName(projectPath));
}

/** m$e（@77799-77802）→ projectKeyFromProjectsChild：恰为 projectsDir 一级子目录且是键段。 */
export function projectKeyFromProjectsChild(dirPath: string, isKeySegment: (value: string) => boolean): string | undefined {
  const name = pathMod.basename(dirPath);
  return pathMod.dirname(dirPath) === projectsDir() && isKeySegment(name) ? name : undefined;
}

/** M7（@77803-77813）→ realpathOrInput：实路径解析（hoverRest 走源解析器）；失败回退原值（NFC）。 */
export async function realpathOrInput(pathText: string, rest?: RealPathRestOptions): Promise<string> {
  try {
    if (rest !== undefined && rest.hoverRestOn) {
      const resolved = await rest.realPath(pathText);
      return normalizeDarwinNfc(resolved.ok && resolved.value.found ? resolved.value.path : pathText);
    }
    return normalizeDarwinNfc(await fsPromises.realpath(pathText));
  } catch {
    return normalizeDarwinNfc(pathText);
  }
}

/**
 * h$e（@77814-77826）→ driveRelativeCandidates：非 win32 仅 [realCwd]；win32 下
 * originalCwd 形如 "<盘>:\..." 且 realCwd 的对应尾段大小写仅盘符段可不同时，
 * 追加 "<盘>:\<盘内前缀>" 候选。
 */
export function driveRelativeCandidates(originalCwd: string, realCwd: string): string[] {
  if (process.platform !== "win32") return [realCwd];
  const driveMatch = /^([A-Za-z]):[\\/]+(.*)$/s.exec(originalCwd);
  if (driveMatch === null) return [realCwd];
  const [, drive = "", rest = ""] = driveMatch;
  const inner = rest.replace(/[\\/]+$/, "");
  const innerSegments = inner === "" ? [] : inner.split(/[\\/]+/);
  const realSegments = realCwd.replace(/[\\/]+$/, "").split(/[\\/]+/);
  const overlap = realSegments.length - innerSegments.length;
  const sameFold = (a: string | undefined, b: string | undefined) =>
    a !== undefined && b !== undefined && a.length === b.length && a.toLowerCase() === b.toLowerCase();
  if (
    overlap < 1 ||
    !innerSegments.every((segment, index) => sameFold(segment, realSegments[overlap + index])) ||
    (overlap === 1 && sameFold(realSegments[0], `${drive}:`))
  )
    return [realCwd];
  return [realCwd, `${drive}:\\${innerSegments.join("\\")}`];
}

// ---------------------------------------------------------------------------
// cwd 搬迁检测
// ---------------------------------------------------------------------------

/** g$e（@77850-77855）→ snapshotMatchesCwd：tail 的 relocated(relocatedCwd) 优先，head 的 cwd 兜底。 */
function snapshotMatchesCwd(snapshot: { head: string; tail: string }, sanitizedCwd: string, caseFold: boolean): boolean {
  const cwdField =
    lastLineFieldValue(snapshot.tail, "relocated", "relocatedCwd") ?? firstLineFieldValue(snapshot.head, "cwd");
  if (cwdField === undefined) return false;
  const sanitized = sanitizeProjectKey(normalizeDarwinNfc(cwdField));
  return caseFold ? sanitized.toLowerCase() === sanitizedCwd.toLowerCase() : sanitized === sanitizedCwd;
}

/**
 * qwn（@77856-77892）→ scanBackendProjectForCwd：后端枚举 projectKey 下全部会话 key，
 * 逐会话 head/tail 快照比对 cwd；命中 true；枚举耗尽 false；错误/未完成 → undefined
 * （交由调用方回退文件扫描）。
 */
async function scanBackendProjectForCwd(
  projectKey: string,
  cwd: string,
  caseFold: boolean,
  source: TranscriptSource,
): Promise<boolean | undefined> {
  const { backend, transcriptKey, isKeySegment } = source;
  const sanitizedCwd = sanitizeProjectKey(cwd);
  let matched = false;
  const seen = new Set<string>();
  try {
    const outcome = await paginateEntries(
      (cursor) => backend.listEntries({ namespace: "transcript", projectKey }, listScanOptions(cursor)),
      async (entries) => {
        for (const entry of entries as TranscriptListEntry[]) {
          if (
            entry.kind !== "key" ||
            entry.key.namespace !== "transcript" ||
            entry.key.projectKey !== projectKey ||
            entry.key.agentId !== undefined ||
            !isKeySegment(entry.key.sessionId) ||
            seen.has(entry.key.sessionId)
          )
            continue;
          const sessionId = entry.key.sessionId;
          const snapshot = await readHeadTailFromSource({ backend, key: transcriptKey(projectKey, sessionId) });
          if (snapshot === null) continue;
          seen.add(sessionId);
          if (snapshotMatchesCwd(snapshot, sanitizedCwd, caseFold)) {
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

/**
 * U7（@77827-77849）→ isCwdRelocatedInDir：dirPath 是否为 cwd 的（搬迁后）项目目录。
 * hoverRest 且 dirPath 为 projects 一级键段 → 后端判定优先；diskless → false；
 * 否则逐 .jsonl 快照（无 hover 参数，纯文件读）比对。
 */
export async function isCwdRelocatedInDir(
  dirPath: string,
  cwd: string,
  caseFold: boolean,
  hover?: TranscriptHoverOptions,
): Promise<boolean> {
  const source = hover !== undefined && hover.hoverRestOn ? hover.source : undefined;
  const childKey = source === undefined ? undefined : projectKeyFromProjectsChild(dirPath, source.isKeySegment);
  if (source !== undefined && childKey !== undefined) {
    const backendMatch = await scanBackendProjectForCwd(childKey, cwd, caseFold, source);
    if (backendMatch !== undefined) return backendMatch;
  }
  if (isDisklessSession()) return false;
  const sanitizedCwd = sanitizeProjectKey(cwd);
  let dirents;
  try {
    dirents = await fsPromises.readdir(dirPath, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const dirent of dirents) {
    if (!dirent.isFile() || !dirent.name.endsWith(".jsonl")) continue;
    const snapshot = await readHeadTailSnapshot(pathMod.join(dirPath, dirent.name));
    if (snapshot === null) continue;
    if (snapshotMatchesCwd(snapshot, sanitizedCwd, caseFold)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 目录枚举
// ---------------------------------------------------------------------------

/**
 * d1（@77893-77923）→ findProjectDirs：主目录（可读才收录）；存在旧名 → 只补旧名
 * 目录；slug 未截断（无 hash 后缀可能）则止步；否则扫描 baseDir 下同前缀（截断名
 * + "-"）且大小写折叠不同的目录，逐个 isCwdRelocatedInDir 复核。
 */
export async function findProjectDirs(
  cwd: string,
  hover?: TranscriptHoverOptions,
  baseDir: string = projectsDir(),
): Promise<string[]> {
  if (hover !== undefined && hover.hoverRestOn) return findProjectDirsViaBackend(cwd, hover);
  if (isDisklessSession()) return [];
  const primaryDir = projectDirFor(cwd, baseDir);
  const dirs: string[] = [];
  try {
    await fsPromises.readdir(primaryDir);
    dirs.push(primaryDir);
  } catch {}
  const legacyName = legacyProjectDirName(cwd);
  if (legacyName !== undefined) {
    const legacyDir = pathMod.join(baseDir, legacyName);
    try {
      await fsPromises.readdir(legacyDir);
      dirs.push(legacyDir);
    } catch {}
    return dirs;
  }
  const sanitized = deriveProjectDirName(cwd);
  if (sanitized.length <= MAX_PROJECT_DIR_NAME) return dirs;
  const caseFold = process.platform === "win32";
  const fold = (value: string) => (caseFold ? value.toLowerCase() : value);
  const hashPrefix = fold(sanitized.slice(0, MAX_PROJECT_DIR_NAME) + "-");
  const primaryFolded = fold(primaryDir);
  try {
    for (const dirent of await fsPromises.readdir(baseDir, { withFileTypes: true })) {
      if (!dirent.isDirectory() || !fold(dirent.name).startsWith(hashPrefix)) continue;
      const candidate = pathMod.join(baseDir, dirent.name);
      if (fold(candidate) !== primaryFolded && (await isCwdRelocatedInDir(candidate, cwd, caseFold))) dirs.push(candidate);
    }
  } catch {}
  return dirs;
}

/**
 * Vwn（@77924-77931）→ findProjectDirsViaBackend：后端 projectKeys 可得时走
 * matchProjectDirsFromKeys；后端全失败（null）→ 仅主目录（+旧名目录）。
 */
async function findProjectDirsViaBackend(cwd: string, hover: TranscriptHoverOptions): Promise<string[]> {
  const projectKeys = await listTranscriptProjectKeys(hover.source);
  if (projectKeys === null) {
    const legacyName = legacyProjectDirName(cwd);
    return [projectDirFor(cwd), ...(legacyName !== undefined ? [pathMod.join(projectsDir(), legacyName)] : [])];
  }
  return matchProjectDirsFromKeys(cwd, projectKeys, process.platform === "win32", hover);
}

/**
 * F7（@77932-77957）→ listTranscriptProjectKeys：后端枚举 transcript 命名空间，
 * transcriptScopeProjectKey 提取项目级 scope 键（去重保序）。任一页错误：已过
 * ≥1 页 → 已收集键；首页即败 → null。
 */
export async function listTranscriptProjectKeys(source: TranscriptSource): Promise<string[] | null> {
  const { backend, isKeySegment } = source;
  const keys: string[] = [];
  const seen = new Set<string>();
  let pages = 0;
  try {
    const outcome = await paginateEntries(
      (cursor) => backend.listEntries({ namespace: "transcript" }, listScanOptions(cursor)),
      (entries) => {
        for (const entry of entries as TranscriptListEntry[]) {
          const projectKey = transcriptScopeProjectKey(entry, isKeySegment);
          if (projectKey !== undefined && !seen.has(projectKey)) {
            seen.add(projectKey);
            keys.push(projectKey);
          }
        }
        pages++;
      },
    );
    if (outcome.status === "error") return pages === 0 ? null : keys;
  } catch {
    return pages === 0 ? null : keys;
  }
  return keys;
}

/**
 * _$e（@77958-77982）→ matchProjectDirsFromKeys：在 projectKeys 中装配候选目录。
 * 命中主名 → projectDirFor；存在旧名 → 取首个折叠相等的键；无旧名且主名超 200 →
 * 取截断前缀（折叠）相异者，逐个 isCwdRelocatedInDir（携带 hover）复核。
 */
async function matchProjectDirsFromKeys(
  cwd: string,
  projectKeys: string[],
  caseFold: boolean,
  hover?: TranscriptHoverOptions,
): Promise<string[]> {
  const primaryName = primaryProjectDirName(cwd);
  const primaryDir = projectDirFor(cwd);
  const legacyName = legacyProjectDirName(cwd);
  const hashPrefix =
    legacyName === undefined && primaryName.length > MAX_PROJECT_DIR_NAME ? primaryName.slice(0, MAX_PROJECT_DIR_NAME) + "-" : undefined;
  const configDir = projectsDir();
  const fold = (value: string) => (caseFold ? value.toLowerCase() : value);
  const foldedPrefix = hashPrefix !== undefined ? fold(hashPrefix) : undefined;
  const foldedPrimary = fold(primaryName);
  let hasPrimary = false;
  let legacyDir: string | undefined;
  const hashCandidates: string[] = [];
  const seenFolded = new Set<string>();
  for (const key of projectKeys)
    if (key === primaryName) hasPrimary = true;
    else if (legacyName !== undefined) {
      if (legacyDir === undefined && fold(key) === fold(legacyName)) legacyDir = pathMod.join(configDir, key);
    } else if (
      foldedPrefix !== undefined &&
      fold(key).startsWith(foldedPrefix) &&
      fold(key) !== foldedPrimary &&
      !seenFolded.has(fold(key))
    ) {
      seenFolded.add(fold(key));
      hashCandidates.push(key);
    }
  const verified: string[] = [];
  for (const key of hashCandidates) {
    const candidate = pathMod.join(configDir, key);
    if (await isCwdRelocatedInDir(candidate, cwd, caseFold, hover)) verified.push(candidate);
  }
  return [...(hasPrimary ? [primaryDir] : []), ...(legacyDir !== undefined ? [legacyDir] : []), ...verified];
}

/**
 * Ywn（@77983-77995）→ findWorktreeProjectDirs：对 cwd 的每个 worktree（不含 cwd
 * 本身）求项目目录；hoverRest 激活时补主目录（去重）。
 */
export async function findWorktreeProjectDirs(
  cwd: string,
  hover?: TranscriptHoverOptions,
  baseDir: string = projectsDir(),
): Promise<{ worktreePath: string; projectDir: string }[]> {
  const result: { worktreePath: string; projectDir: string }[] = [];
  for (const worktreePath of await listWorktreePaths(cwd)) {
    if (worktreePath === cwd) continue;
    const dirs = await findProjectDirs(worktreePath, hover, baseDir);
    if (hover !== undefined && hover.hoverRestOn) {
      const primary = projectDirFor(worktreePath);
      if (!dirs.includes(primary)) dirs.push(primary);
    }
    for (const projectDir of dirs) result.push({ worktreePath, projectDir });
  }
  return result;
}

// [还原省略] snapshotMatchesCwd 的入参在原文为 l1/f$e 的返回对象（含 mtime/size 或
// mtimeMs/totalBytes），此处仅取 { head, tail } 最小面；完整类型见 transcriptReadFast.ts。
