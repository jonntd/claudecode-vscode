/**
 * sessionEnumeration.ts —— 内嵌 CLI 会话 transcript 文件枚举/解析（resume 定位）
 * （存储层前半 5/7）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [77996-78089]  y$e → resolveTranscriptFile：给定 sessionId 定位其 <id>.jsonl。
 *     三个分支（互斥，按参序短路）：
 *       1. 有 cwd：realpathOrInput → 盘符候选（win32）× findProjectDirs（去重，
 *          win32 折叠），逐目录 locate；再 findWorktreeProjectDirs locate。
 *       2. 无 cwd 但后端可用（sessionId 为键段且 hoverRest）：缓存代理列举
 *          transcript 命名空间，按 scope mtimeMs 聚合 projectKey 并以
 *          （mtimeMs 降序，projectKey 升序）排序，逐个 locate（projectPath undefined）。
 *       3. 都无：readdir(baseDir) 逐子目录 locate。
 *     locate(dir, projectPath)：目录恰为 projects 一级键段 → 后端 stat（storedBytes
 *     ?? size > 0）；否则 fs.stat（size > 0）。
 *
 * 原始压缩符号 → 新命名对照：
 *   y$e  → resolveTranscriptFile
 *   b$e/Zwn/Xwn（@78090）→ 归 compactBoundaryLoad.ts
 *   i（局部 `${e}.jsonl`）→ fileName        s（局部）→ cachedSource
 *   a（局部）→ hover                        l（局部闭包）→ locate
 *   Li → pathMod  Ei → fsPromises
 *   s1  → paginateEntries   p$e → cacheBackendListEntriesProxy
 *   u$e → transcriptScopeProjectKey  m$e → projectKeyFromProjectsChild
 *   d1  → findProjectDirs    Ywn → findWorktreeProjectDirs
 *   M7  → realpathOrInput    h$e → driveRelativeCandidates
 *   Fwn → realPathRestOptionsOf  Rc → projectsDir
 *
 * 外部依赖（既有批次/本目录模块，直接 import）：
 *   paginateEntries（../storage/transcriptRead，@25945-25967 同体）
 *   ./projectDirs、./transcriptReadFast、./transcriptFields
 *
 * [还原省略] 无。
 */

import * as fsPromises from "fs/promises";
import * as pathMod from "path";
import { paginateEntries } from "../storage/transcriptRead";
import {
  driveRelativeCandidates,
  findProjectDirs,
  findWorktreeProjectDirs,
  projectKeyFromProjectsChild,
  projectsDir,
  realpathOrInput,
} from "./projectDirs";
import { realPathRestOptionsOf } from "./transcriptFields";
import { cacheBackendListEntriesProxy, transcriptScopeProjectKey } from "./transcriptReadFast";
import type { TranscriptHoverOptions, TranscriptListEntry, TranscriptSource } from "./transcriptReadFast";

/** 命中的 transcript 文件（projectPath 为所属 cwd/worktree，后端枚举分支下为 undefined）。 */
export interface ResolvedTranscriptFile {
  filePath: string;
  projectPath: string | undefined;
  fileSize: number;
}

/**
 * y$e（@77996-78089）→ resolveTranscriptFile。
 * 参数：sessionId；cwd（可空）；source（后端源对象，可空）；hoverRestOn（可空）；
 * baseDir（默认 projectsDir()）。
 */
export async function resolveTranscriptFile(
  sessionId: string,
  cwd: string | undefined,
  source: TranscriptSource | undefined,
  hoverRestOn: boolean | undefined,
  baseDir: string = projectsDir(),
): Promise<ResolvedTranscriptFile | undefined> {
  const fileName = `${sessionId}.jsonl`;
  const cachedSource =
    hoverRestOn && source !== undefined && source.isKeySegment(sessionId) ? cacheBackendListEntriesProxy(source) : undefined;
  // cachedSource 仅在 hoverRestOn 为真值时构造，故此处 hoverRestOn 恒为 true（原文透传 r）。
  const hover: TranscriptHoverOptions | undefined =
    cachedSource === undefined ? undefined : { source: cachedSource, hoverRestOn: hoverRestOn! };
  async function locate(dir: string, projectPath: string | undefined): Promise<ResolvedTranscriptFile | undefined> {
    const filePath = pathMod.join(dir, fileName);
    if (cachedSource) {
      const projectKey = projectKeyFromProjectsChild(dir, cachedSource.isKeySegment);
      if (projectKey !== undefined) {
        try {
          const stat = await cachedSource.backend.stat(cachedSource.transcriptKey(projectKey, sessionId));
          if (stat.ok) {
            const storedBytes = stat.value.storedBytes ?? stat.value.size;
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
  if (cwd) {
    const realCwd = await realpathOrInput(cwd, realPathRestOptionsOf(source, hoverRestOn));
    const seenDirs = new Set<string>();
    for (const candidateCwd of driveRelativeCandidates(cwd, realCwd))
      for (const projectDir of await findProjectDirs(candidateCwd, hover, baseDir)) {
        const dirFolded = process.platform === "win32" ? projectDir.toLowerCase() : projectDir;
        if (seenDirs.has(dirFolded)) continue;
        seenDirs.add(dirFolded);
        const found = await locate(projectDir, candidateCwd);
        if (found) return found;
      }
    for (const { worktreePath, projectDir } of await findWorktreeProjectDirs(realCwd, hover, baseDir)) {
      const found = await locate(projectDir, worktreePath);
      if (found) return found;
    }
    return;
  }
  if (cachedSource) {
    const latestByKey = new Map<string, { projectKey: string; mtimeMs: number }>();
    try {
      const outcome = await paginateEntries(
        (cursor) =>
          cachedSource.backend.listEntries({ namespace: "transcript" }, cursor !== undefined ? { cursor } : undefined),
        (entries) => {
          for (const entry of entries as TranscriptListEntry[]) {
            const projectKey = transcriptScopeProjectKey(entry, cachedSource.isKeySegment);
            if (projectKey === undefined) continue;
            const mtimeMs =
              entry.kind === "scope" && entry.mtimeMs !== undefined ? entry.mtimeMs : Number.NEGATIVE_INFINITY;
            const known = latestByKey.get(projectKey);
            if (known === undefined) latestByKey.set(projectKey, { projectKey, mtimeMs });
            else if (mtimeMs > known.mtimeMs) known.mtimeMs = mtimeMs;
          }
        },
      );
      if (outcome.status === "error") return;
    } catch {
      return;
    }
    const ordered = [...latestByKey.values()];
    ordered.sort((a, b) =>
      a.mtimeMs !== b.mtimeMs
        ? b.mtimeMs - a.mtimeMs
        : a.projectKey < b.projectKey
          ? -1
          : a.projectKey > b.projectKey
            ? 1
            : 0,
    );
    for (const { projectKey } of ordered) {
      const found = await locate(pathMod.join(baseDir, projectKey), undefined);
      if (found) return found;
    }
    return;
  }
  let names: string[];
  try {
    names = await fsPromises.readdir(baseDir);
  } catch {
    return;
  }
  for (const name of names) {
    const found = await locate(pathMod.join(baseDir, name), undefined);
    if (found) return found;
  }
  return;
}
