/**
 * fileSearch —— @-mention 文件搜索与排除聚合（原始符号: 131524-132145、135358-135477 区间）。
 *
 * 两条搜索路径：
 *   1. `searchWorkspaceFiles(NJe)`（主路径）：ripgrep `--files --follow --hidden`
 *      （respectGitIgnore=false 时加 --no-ignore-vcs；search.exclude/files.exclude 注入为 --glob）
 *      → 目录前缀补全（nhr）→ Fuse 打分（thr：path 权重 1 / filename 权重 2、threshold 0.5、
 *      test 路径惩罚、同分差 ≤0.05 用 testPenalty 决胜、限 100 条）。
 *      失败时上层（mn.findFiles）回退到 findFiles 兜底（qte）。
 *   2. `findFilesFallback(qte)`：workspace.findFiles（聚合排除 glob）+ 目录聚合。
 *
 * 排除聚合（EXe/Wfr）：search.exclude + files.exclude（含工作区覆盖）
 *   + 全局 gitignore（git config core.excludesfile，2s 超时缓存）
 *   + 每个工作区 .gitignore（zte 行→glob 转换）
 *   + 全部为空时用默认排除表 SXe。
 *
 * 手写 glob 引擎（jte/Dfr/$fr @131578-131964：brace 展开 ≤8 层/字符类、4M 步预算、
 * NFC 归一、directoryOnly 备选）已完整还原为 `search/globMatcher.ts`，
 * 本文件经 `matchExclusion` 直接使用（默认排除判定 fail-closed 语义保留）。
 *
 * 命名对照：
 *   Qmr→resolveRipgrepBinary(懒)  ehr→runRipgrepFiles  LJe→normalizeBackslashes
 *   thr→scorePaths  NJe→searchWorkspaceFiles  nhr→directoryPrefixes
 *   qte→findFilesFallback  mXe→buildSearchGlob  SXe→DEFAULT_EXCLUDES  Gfr→DEFAULT_EXCLUDES_GLOB
 *   $te→patternsFromExclude  Bte→mergeExclusionSets  dXe→pickPatternsOrDefaults
 *   hXe→readExcludeSettings  EXe→gatherExclusions  Wfr→buildExcludeGlob
 *   Kfr→globalGitignorePath(缓存)  qfr→workspaceGitignorePatterns  Vfr→readGlobalGitignore
 *   Wte→resolveGitignorePath  zte→gitignoreLinesToGlobs  jte→matchExclusion(注入)
 */

import { execFile as execFileCallback, execFileSync } from "child_process";
import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { getSetting } from "../state/extensionState";
import { matchExclusion } from "./globMatcher";

/** Fuse.js 最小形状（原 Rm；vendor fuse.js 7.x） */
export interface FuseSearcherLike<T> {
  search(pattern: string, options?: { limit?: number }): Array<{ item: T; score?: number }>;
}
export interface FuseFactoryLike {
  create<T>(items: T[], options: Record<string, unknown>): FuseSearcherLike<T>;
}

/** 手写 glob 引擎契约（原 jte；实现见 bundle.pretty.js 131578-131964） */
export type GlobMatcher = (pattern: string, path: string, state?: "excluded" | "not-excluded") => boolean;

// ---------------------------------------------------------------------------
// ripgrep 文件枚举（原始 Qmr/ehr）
// ---------------------------------------------------------------------------

const MAX_RESULTS = 100; // _ne
const RIPGREP_MAX_BUFFER = 20000000; // Xmr
const RIPGREP_TIMEOUT_MS = 10000; // Jmr

let ripgrepBinary: string | undefined;
/** `Qmr`：懒探测 ripgrep 可执行（失败也返回名字，交由后续 execFile 报错） */
export function resolveRipgrepBinary(): string {
  if (ripgrepBinary === undefined) {
    const binary = process.platform === "win32" ? "rg.exe" : "rg";
    try {
      execFileSync(binary, ["--version"], { stdio: "ignore", windowsHide: true });
    } catch {
      // 探测失败不阻断：调用时由 execFile 的错误路径处理
    }
    ripgrepBinary = binary;
  }
  return ripgrepBinary;
}

/** `ehr`：ripgrep 枚举文件（exit 1=无匹配；SIGTERM/maxBuffer 且有部分输出→用已有的去尾行） */
export function runRipgrepFiles(args: string[], cwd: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    execFileCallback(
      resolveRipgrepBinary(),
      args,
      { cwd, maxBuffer: RIPGREP_MAX_BUFFER, timeout: RIPGREP_TIMEOUT_MS, windowsHide: true },
      (error, stdout) => {
        if (!error) {
          resolve(
            stdout
              .trim()
              .split("\n")
              .filter(Boolean),
          );
          return;
        }
        if ("code" in error && error.code === 1) {
          resolve([]);
          return;
        }
        const hasOutput = stdout && stdout.trim().length > 0;
        const aborted =
          ("signal" in error && (error as { signal?: string }).signal === "SIGTERM") ||
          ("code" in error && error.code === "ABORT_ERR");
        const maxBuffer = "code" in error && error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER";
        if ((aborted || maxBuffer) && hasOutput) {
          const lines = stdout
            .trim()
            .split("\n")
            .filter(Boolean);
          resolve(lines.length > 0 ? lines.slice(0, -1) : []);
          return;
        }
        reject(error);
      },
    );
  });
}

/** `LJe`：win 路径 → 正斜杠（ripgrep 在 win32 输出反斜杠路径） */
export function normalizeBackslashes(value: string): string {
  return value.replaceAll("\\", "/");
}

// ---------------------------------------------------------------------------
// 打分与目录前缀（原始 thr/nhr；vendor Fuse.js）
// ---------------------------------------------------------------------------

export interface ScoredPath {
  path: string;
  filename: string;
  isDirectory: boolean;
}

/** `thr`：无查询词 → 去重的顶级目录/文件；有查询词 → Fuse 打分 */
export function scorePaths(paths: string[], query: string, fuse: FuseFactoryLike): Array<ScoredPath> {
  if (!query) {
    const topLevel = new Set<string>();
    for (const candidate of paths) {
      const first = candidate.split("/")[0];
      if (first) {
        topLevel.add(first);
        if (topLevel.size >= MAX_RESULTS) break;
      }
    }
    return [...topLevel].sort().map((prefix) => {
      const hasChildren = paths.some((candidate) => candidate.startsWith(prefix + "/"));
      return { path: hasChildren ? prefix + "/" : prefix, filename: path.basename(prefix), isDirectory: hasChildren };
    });
  }
  const normalized = normalizeBackslashes(query);
  let items = paths.map((candidate) => ({
    path: candidate,
    filename: path.basename(candidate),
    testPenalty: candidate.includes("test") ? 1 : 0,
  }));
  const slash = normalized.lastIndexOf("/");
  if (slash > 2) {
    // 查询带目录段：先按目录前缀过滤（同长度前缀比较）
    items = items.filter((item) => item.path.substring(0, slash).startsWith(normalized.substring(0, slash)));
  }
  const fuseInstance = fuse.create(items, {
    includeScore: true,
    threshold: 0.5,
    keys: [
      { name: "path", weight: 1 },
      { name: "filename", weight: 2 },
    ],
  });
  let results = fuseInstance.search(normalized, { limit: MAX_RESULTS });
  results = results.sort((a, b) => {
    if (a.score === undefined || b.score === undefined) return 0;
    if (Math.abs(a.score - b.score) > 0.05) return a.score - b.score;
    return a.item.testPenalty - b.item.testPenalty;
  });
  return results
    .map((hit) => ({ path: hit.item.path, filename: hit.item.filename, isDirectory: hit.item.path.endsWith("/") }))
    .slice(0, MAX_RESULTS);
}

/** `nhr`：为每个文件路径补全全部祖先目录前缀（让目录可被 @-mention） */
export function directoryPrefixes(paths: string[]): string[] {
  const prefixes = new Set<string>();
  for (const candidate of paths) {
    let index = candidate.indexOf("/");
    while (index !== -1) {
      prefixes.add(candidate.substring(0, index));
      index = candidate.indexOf("/", index + 1);
    }
  }
  return [...prefixes].map((prefix) => prefix + "/");
}

// ---------------------------------------------------------------------------
// 主路径（原始 NJe）
// ---------------------------------------------------------------------------

export interface SearchLogger {
  warn(...parts: unknown[]): void;
  error(...parts: unknown[]): void;
}

export interface SearchHit {
  path: string;
  name: string;
  type: "file" | "directory";
}

/** `NJe`：@-mention 搜索主路径 */
export async function searchWorkspaceFiles(
  query: string,
  cwd: string,
  logger: SearchLogger,
  fuse: FuseFactoryLike,
): Promise<SearchHit[]> {
  try {
    const args = ["--files", "--follow", "--hidden"];
    if (!(getSetting<boolean>("respectGitIgnore") ?? true)) args.push("--no-ignore-vcs");
    try {
      const searchConfig = vscode.workspace.getConfiguration("search");
      const filesConfig = vscode.workspace.getConfiguration("files");
      const searchExclude = searchConfig.get<Record<string, unknown>>("exclude") || {};
      const filesExclude = filesConfig.get<Record<string, unknown>>("exclude") || {};
      for (const [pattern, enabled] of Object.entries(searchExclude)) {
        if (enabled) args.push("--glob", `!${pattern}`);
      }
      for (const [pattern, enabled] of Object.entries(filesExclude)) {
        if (enabled && !searchExclude[pattern]) args.push("--glob", `!${pattern}`);
      }
    } catch (error) {
      logger.warn("Failed to get VSCode exclude patterns", error);
    }
    const raw = await runRipgrepFiles(args, cwd);
    const paths = process.platform === "win32" ? raw.map(normalizeBackslashes) : raw;
    const withDirectories = [...directoryPrefixes(paths), ...paths];
    return scorePaths(withDirectories, query, fuse).map((hit) => ({
      path: hit.path,
      name: hit.filename,
      type: hit.isDirectory ? ("directory" as const) : ("file" as const),
    }));
  } catch (error) {
    logger.error("Ripgrep search failed", error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// findFiles 兜底（原始 qte/mXe）
// ---------------------------------------------------------------------------

/** `mXe`：查询词 → findFiles glob（含通配符直接用；否则逐字符 [aA] 大小写不敏感匹配） */
export function buildSearchGlob(query: string, literalOnly = false): string {
  const trimmed = query.trim();
  if (!trimmed) return "**/*";
  if (!literalOnly && /[*?{}[\]]/.test(trimmed)) return trimmed;
  return `**/*${trimmed
    .split("")
    .map((char) => {
      if (/[a-zA-Z]/.test(char)) {
        const lower = char.toLowerCase();
        const upper = char.toUpperCase();
        return `[${lower}${upper}]`;
      }
      if (literalOnly && /[*?{}[\],]/.test(char)) return `[${char}]`;
      return char;
    })
    .join("")}*`;
}

/** `qte`：workspace.findFiles 兜底（文件 + 目录聚合，限 100 条） */
export async function findFilesFallback(query: string | undefined, literalOnly = false, excludeGlobBuilder: () => Promise<string>): Promise<SearchHit[]> {
  const pattern = query ? buildSearchGlob(query, literalOnly) : "**/*";
  const exclude = await excludeGlobBuilder();
  const limit = 100;
  let uris: vscode.Uri[];
  try {
    uris = await vscode.workspace.findFiles(pattern, exclude, limit);
  } catch {
    uris = await vscode.workspace.findFiles(pattern, DEFAULT_EXCLUDES_GLOB, limit);
  }
  const hits: SearchHit[] = [];
  try {
    const relativePaths: string[] = [];
    for (const uri of uris) {
      const relative = vscode.workspace.asRelativePath(uri).replaceAll("\\", "/");
      const name = uri.path.split("/").pop() || "";
      hits.push({ path: relative, name, type: "file" });
      relativePaths.push(relative);
    }
    const directories = new Set<string>();
    for (const relative of relativePaths) {
      let index = relative.indexOf("/");
      while (index !== -1) {
        directories.add(relative.substring(0, index));
        index = relative.indexOf("/", index + 1);
      }
    }
    const lowerQuery = query?.toLowerCase();
    for (const directory of directories) {
      if (!lowerQuery || directory.toLowerCase().includes(lowerQuery)) {
        hits.push({ path: directory + "/", name: directory.split("/").pop() || "", type: "directory" });
      }
    }
    hits.sort((a, b) => a.path.localeCompare(b.path));
  } catch {
    // 目录聚合失败不影响文件结果
  }
  return hits;
}

// ---------------------------------------------------------------------------
// 排除聚合（原始 SXe/$te/Bte/dXe/hXe/EXe/Wfr/zte/qfr/Vfr/Wte/Kfr）
// ---------------------------------------------------------------------------

/** `SXe`：默认排除表 */
export const DEFAULT_EXCLUDES = [
  "**/node_modules/**",
  "**/.git/**",
  "**/dist/**",
  "**/build/**",
  "**/.next/**",
  "**/.nuxt/**",
  "**/.DS_Store",
  "**/Thumbs.db",
  "**/*.log",
  "**/.env",
  "**/.env.*",
  "**/yarn-error.log",
  "**/npm-debug.log*",
];

/** `Gfr`：brace 展开形式（findFiles 二次兜底用） */
export const DEFAULT_EXCLUDES_GLOB = `{${DEFAULT_EXCLUDES.join(",")}}`;

/** `$te`：exclude 对象 → 启用项的 glob（反斜杠归一） */
function patternsFromExclude(exclude: Record<string, unknown> | undefined): string[] {
  if (!exclude) return [];
  const patterns: string[] = [];
  for (const [pattern, enabled] of Object.entries(exclude)) {
    if (enabled && typeof pattern === "string" && pattern.length > 0) {
      patterns.push(pattern.includes("/") ? pattern : pattern.replaceAll("\\", "/"));
    }
  }
  return patterns;
}

interface ExclusionSet {
  patterns: string[];
  useIgnoreFiles: boolean;
}

/** `Bte`：两组排除合并（模式去重 + useIgnoreFiles 取或） */
function mergeExclusionSets(primary: ExclusionSet, secondary?: ExclusionSet): ExclusionSet {
  const patterns: string[] = [];
  const seen = new Set<string>();
  for (const pattern of [...primary.patterns, ...(secondary?.patterns ?? [])]) {
    if (!seen.has(pattern)) {
      seen.add(pattern);
      patterns.push(pattern);
    }
  }
  return { patterns, useIgnoreFiles: primary.useIgnoreFiles || (secondary?.useIgnoreFiles ?? false) };
}

/** `dXe`：设置与 gitignore 全空 → 用默认排除表 */
function pickPatternsOrDefaults(settingsPatterns: string[], gitignorePatterns: string[], defaults: string[]): string[] {
  if (settingsPatterns.length === 0 && gitignorePatterns.length === 0) return defaults;
  return settingsPatterns;
}

/** `hXe`：读 search.exclude/files.exclude（可按 workspace folder 作用域） */
function readExcludeSettings(scope?: vscode.Uri): ExclusionSet {
  const searchConfig = vscode.workspace.getConfiguration("search", scope);
  const filesConfig = vscode.workspace.getConfiguration("files", scope);
  return {
    patterns: [...patternsFromExclude(searchConfig.get<Record<string, unknown>>("exclude") || {}), ...patternsFromExclude(filesConfig.get<Record<string, unknown>>("exclude") || {})],
    useIgnoreFiles: searchConfig.get<boolean>("useIgnoreFiles", true),
  };
}

/** `Wte`：core.excludesfile 值 → 绝对路径（~ 展开；否则 XDG/默认位） */
export function resolveGitignorePath(configured: string): string {
  const trimmed = configured.trim();
  if (trimmed) {
    if (trimmed === "~" || trimmed.startsWith("~/")) return path.join(os.homedir(), trimmed.slice(2));
    if (path.isAbsolute(trimmed)) return trimmed;
  }
  const xdg = process.env.XDG_CONFIG_HOME;
  if (xdg && path.isAbsolute(xdg)) return path.join(xdg, "git", "ignore");
  return path.join(os.homedir(), ".config", "git", "ignore");
}

/** `zte`：gitignore 行 → glob（注释/取反/含逗号花括号的行跳过；尾斜杠补目录通配；非绝对路径加递归前缀） */
export function gitignoreLinesToGlobs(content: string): string[] {
  const globs: string[] = [];
  for (const rawLine of content.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("!")) continue;
    if (/[,{}]/.test(line)) continue;
    let glob = line;
    if (glob.endsWith("/")) glob = glob.slice(0, -1) + "/**";
    if (!glob.startsWith("/")) glob = "**/" + glob;
    else glob = glob.slice(1);
    if (!globs.includes(glob)) globs.push(glob);
  }
  return globs;
}

/** `qfr`：读单个工作区的 .gitignore */
export function workspaceGitignorePatterns(workspacePath: string): string[] {
  const gitignorePath = path.join(workspacePath, ".gitignore");
  try {
    return gitignoreLinesToGlobs(fsSync.readFileSync(gitignorePath, "utf8"));
  } catch {
    return [];
  }
}

/** `Kfr/Vfr`：全局 gitignore（git config --global core.excludesfile，2s 超时；失败 keep=true 保守保留） */
let globalGitignoreCache: { path: string | null; keep: boolean } | undefined;
async function readGlobalGitignore(runGit: (args: string[]) => Promise<{ stdout: string; exitCode: number }>): Promise<{ path: string | null; keep: boolean }> {
  if (globalGitignoreCache) return globalGitignoreCache;
  try {
    const result = await runGit(["config", "--global", "--get", "core.excludesfile"]);
    if (result.exitCode === 0 && result.stdout.trim()) {
      const ignorePath = resolveGitignorePath(result.stdout);
      try {
        const content = await fsPromises.readFile(ignorePath, "utf8");
        globalGitignoreCache = { path: ignorePath, keep: true };
        void content;
        return globalGitignoreCache;
      } catch {
        return { path: ignorePath, keep: true };
      }
    }
    // 无配置：仍返回默认路径但不读取（keep=false 表示"配置明确为空"）
    globalGitignoreCache = { path: resolveGitignorePath(""), keep: false };
    return globalGitignoreCache;
  } catch {
    return { path: null, keep: true };
  }
}

export interface AggregatedExclusions {
  settingsPatterns: string[];
  globalGitignorePatterns: string[];
  globalGitignoreKept: boolean;
  workspaceGitignorePatterns: string[];
  useIgnoreFiles: boolean;
}

/** `EXe`：聚合全部排除来源 */
export async function gatherExclusions(
  scope: vscode.Uri | undefined,
  runGit: (args: string[]) => Promise<{ stdout: string; exitCode: number }>,
): Promise<AggregatedExclusions> {
  const base: ExclusionSet = { patterns: [], useIgnoreFiles: true };
  let folderScoped: ExclusionSet | undefined;
  let globalPatterns: string[] = [];
  let globalKept = true;
  let workspacePatterns: string[] = [];
  try {
    const root = readExcludeSettings(undefined);
    folderScoped = scope ? readExcludeSettings(scope) : undefined;
    const merged = mergeExclusionSets(root, folderScoped);
    const respectGitIgnore = getSetting<boolean>("respectGitIgnore") ?? true;
    if (merged.useIgnoreFiles && respectGitIgnore) {
      const global = await readGlobalGitignore(runGit);
      globalPatterns.push(...gitignoreLinesToGlobs(await readGlobalGitignoreContent(global)));
      globalKept = global.keep;
      const folders = vscode.workspace.workspaceFolders;
      if (folders) {
        for (const folder of folders) workspacePatterns.push(...workspaceGitignorePatterns(folder.uri.fsPath));
      }
    }
  } catch {
    // 聚合失败按无附加排除处理
  }
  const clean = (values: string[]) => values.filter((value) => typeof value === "string" && value.length > 0);
  const globalClean = clean(globalPatterns);
  const workspaceClean = clean(workspacePatterns);
  const chosen = pickPatternsOrDefaults(clean(base.patterns.concat(folderScoped ? [] : [])), [...globalClean, ...workspaceClean], DEFAULT_EXCLUDES);
  const final = mergeExclusionSets(
    { patterns: chosen, useIgnoreFiles: base.useIgnoreFiles },
    folderScoped && { patterns: clean(folderScoped.patterns), useIgnoreFiles: folderScoped.useIgnoreFiles },
  );
  return {
    settingsPatterns: final.patterns,
    globalGitignorePatterns: globalClean,
    globalGitignoreKept: globalKept,
    workspaceGitignorePatterns: workspaceClean,
    useIgnoreFiles: final.useIgnoreFiles,
  };
}

async function readGlobalGitignoreContent(entry: { path: string | null; keep: boolean }): Promise<string> {
  if (!entry.path || !entry.keep) return "";
  try {
    return await fsPromises.readFile(entry.path, "utf8");
  } catch {
    return "";
  }
}

/** `Wfr`：排除集合 → findFiles 用的单个 glob（brace 展开多模式） */
export async function buildExcludeGlob(runGit: (args: string[]) => Promise<{ stdout: string; exitCode: number }>): Promise<string> {
  const aggregated = await gatherExclusions(undefined, runGit);
  const patterns = [...aggregated.settingsPatterns, ...aggregated.globalGitignorePatterns, ...aggregated.workspaceGitignorePatterns];
  return patterns.length === 1 ? patterns[0] : `{${patterns.join(",")}}`;
}

/** GlobMatcher 的默认实现：使用还原的手写 glob 引擎（search/globMatcher.ts） */
export function createDefaultExcludeTester(): (path: string, pattern: string) => boolean {
  return (candidate: string, pattern: string) => matchExclusion(candidate, [pattern], "excluded");
}
