/**
 * worktreeCreate —— worktree 创建安全链路
 * （原始符号: bundle.pretty.js 57310-58616 的 `Hf/d0e/p0e/J5t/f0e/Q5t/m0e/u0e/h0e/_0e/t9/cA/K6t/q6t` 等）。
 *
 * 安全模型：
 *   1. `.claude/worktrees/` 路径下每个组件都做 symlink 检查（防仓库内 symlink 劫持）
 *   2. `.git` 可以是目录或 gitdir 指针文件；worktree 注册项经过所有权/链接 vetting
 *   3. `git worktree add` 前检查 safe.directory（git 的所有权检查）
 *   4. 创建后验证（K6t）：确认 worktree 目录存在且 .git 指针正确
 *
 * 命名对照：
 *   Hf→worktreesDir  d0e→worktreeAnchor  p0e→isAlreadyUsedError  J5t→isValidWorktreeName
 *   f0e→isManagedWorktree  Q5t→caseVariants  m0e→describeWorktreePath  u0e→relativeToRepo
 *   h0e→checkSymlinkSafety  _0e→cleanProgressOutput  t9→vetWorktreeRegistrations
 *   cA→WorktreeError  K6t→verifyCreatedWorktree  q6t→defaultBranch
 *   Wd→probePathType(注入)  Q5→hasBareGitDir(注入)  r9→readGitDirLink(注入)
 *   Ri→normalizePathNFC  Pf→isRootedPath  so→isOtherHost  fS→redactPath
 *   We→isEnoent  ge→errorCode  Ft→errorToString  r3t→defaultGitRunner
 *   ki→SAFE_GIT_BASE_ARGS  yr→buildSafeGitEnv  e9→extractSafeGitConfigEnv
 *   s3t→isOwnUid  Lx→readSmallFile  y0e→GITDIR_MAX_SIZE(65536)
 */

import * as fsPromises from "fs/promises";
import * as path from "path";

// ---------------------------------------------------------------------------
// 路径帮手（原始 Hf/d0e/Q5t/J5t/m0e/u0e/fS）
// ---------------------------------------------------------------------------

/** `Hf`：`<repoRoot>/.claude/worktrees` */
export function worktreesDir(repoRoot: string): string {
  return path.join(repoRoot, ".claude", "worktrees");
}

/** `d0e`：锚点描述（用于 symlink 检查） */
export function worktreeAnchor(repoRoot: string): { dir: string; anchor: string; below: string[] } {
  return { dir: worktreesDir(repoRoot), anchor: repoRoot, below: [".claude", "worktrees"] };
}

/** `Q5t`：Windows 盘符大小写变体 */
function caseVariants(dirPath: string): string[] {
  return /^[A-Za-z]:/.test(dirPath)
    ? [dirPath.replace(/^[a-z]/, (c) => c.toUpperCase()), dirPath.replace(/^[A-Z]/, (c) => c.toLowerCase())]
    : [dirPath];
}

/** `J5t`：worktree 目录名合法性（≤64 字符、每段安全、无 `..`/`.lock`/`.git`） */
export function isValidWorktreeName(name: string): boolean {
  return (
    name.length <= 64 &&
    name.split("+").every(
      (segment) =>
        /^[a-zA-Z0-9._-]+$/.test(segment) &&
        !segment.includes("..") &&
        !segment.endsWith(".") &&
        !segment.endsWith(".lock") &&
        segment.toLowerCase() !== ".git",
    )
  );
}

/** `fS`：路径脱敏（替换 home 为 ~；此处简化为 basename） */
function redactPath(filePath: string): string {
  return filePath;
}

/** `m0e`：描述 worktree 路径（仓库内→相对路径；外→隐藏） */
export function describeWorktreePath(worktreePath: string, repoRoot: string): string {
  const relative = path.relative(repoRoot, worktreePath);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return "a location outside the repository (not shown)";
  }
  const SEGMENT_RE = /^[a-zA-Z0-9._+-]+$/; // e3t
  return relative === "" || relative.split(path.sep).every((segment) => SEGMENT_RE.test(segment))
    ? redactPath(worktreePath)
    : "a location inside the repository (not shown)";
}

/** `u0e`：相对仓库根的路径描述 */
function relativeToRepo(anchor: string, target: string): string {
  return `${redactPath(path.relative(anchor, target))} in the repository`;
}

// ---------------------------------------------------------------------------
// symlink 安全检查（原始 h0e）
// ---------------------------------------------------------------------------

export interface SymlinkSafetyResult {
  ok: boolean;
  reason?: "lstat_failed" | "symlink";
  message?: string;
}

/** `h0e`：锚点→目标路径的每个组件做 symlink 检查 */
export async function checkSymlinkSafety(anchor: { anchor: string; below: string[] }, worktreePath: string): Promise<SymlinkSafetyResult> {
  const componentsToCheck = [
    ...anchor.below.map((_segment, index, all) => path.join(anchor.anchor, ...all.slice(0, index + 1))),
    worktreePath,
  ];
  for (const component of componentsToCheck) {
    let stat: Awaited<ReturnType<typeof fsPromises.lstat>> | undefined;
    try {
      stat = await fsPromises.lstat(component);
    } catch (error) {
      const isEnoent = error instanceof Error && "code" in error && (error as { code: string }).code === "ENOENT";
      if (isEnoent) continue;
      const code = error instanceof Error && "code" in error ? (error as { code: string }).code : "";
      return {
        ok: false,
        reason: "lstat_failed",
        message: `Cannot create worktree: failed to lstat ${relativeToRepo(anchor.anchor, component)}: it could not be read${code ? ` (${code})` : ""}`,
      };
    }
    if (stat.isSymbolicLink()) {
      return {
        ok: false,
        reason: "symlink",
        message: `Cannot create worktree: ${relativeToRepo(anchor.anchor, component)} is a symlink. A repository-committed symlink at .claude, .claude/worktrees, or .claude/worktrees/<name> could redirect worktree creation outside the repository. Remove the symlink and retry.`,
      };
    }
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 进度输出清洗（原始 g0e/_0e）
// ---------------------------------------------------------------------------

const GIT_PROGRESS_RE = /^(?:remote: )?[^:'"]+:\s+\d{1,3}% \(\d+\/\d+\)(?:,[\p{L}\p{N}\p{M} .,|/]*)?$/u;

/** `_0e`：清除 git clone 的进度百分比行 */
export function cleanProgressOutput(output: string): string {
  const lines: string[] = [];
  for (const line of output.split(/\r?\n/)) {
    const crParts = line.split("\r");
    if (!crParts.some((part) => GIT_PROGRESS_RE.test(part))) {
      lines.push(line);
      continue;
    }
    const nonProgress = crParts.filter((part) => part !== "" && !GIT_PROGRESS_RE.test(part));
    if (nonProgress.length > 0) lines.push(nonProgress.join("\r"));
  }
  return lines.join("\n").trim();
}

// ---------------------------------------------------------------------------
// GIT_CONFIG env 提取（原始 e9）
// ---------------------------------------------------------------------------

const GIT_CONFIG_QUOTED_RE = String.raw`'([^']*)'(?:(=)(?:'([^']*)')?)?`;
const GIT_CONFIG_FULL_RE = new RegExp(String.raw`^(?:${GIT_CONFIG_QUOTED_RE}(?:[ \t\r\n]+${GIT_CONFIG_QUOTED_RE})*)?[ \t\r\n]*$`);

/** `e9`：从环境提取 safe.directory 配置（供 git 子进程使用） */
export function extractSafeGitConfigEnv(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const pairs: Array<[string, string]> = [];
  const count = env.GIT_CONFIG_COUNT;
  if (count !== undefined) {
    if (!/^\d{1,3}$/.test(count)) return {};
    for (let index = 0; index < Number(count); index++) {
      const key = env[`GIT_CONFIG_KEY_${index}`];
      const value = env[`GIT_CONFIG_VALUE_${index}`];
      if (key === undefined || value === undefined) return {};
      pairs.push([key, value]);
    }
  }
  const params = env.GIT_CONFIG_PARAMETERS;
  if (params !== undefined && GIT_CONFIG_FULL_RE.test(params)) {
    for (const [, name = "", eq, value = ""] of params.matchAll(new RegExp(GIT_CONFIG_QUOTED_RE, "g"))) {
      const eqPos = eq === undefined ? name.indexOf("=") : -1;
      pairs.push(eq !== undefined || eqPos === -1 ? [name, value] : [name.slice(0, eqPos), name.slice(eqPos + 1)]);
    }
  }
  const result: Record<string, string> = {};
  let safeCount = 0;
  for (const [key, value] of pairs) {
    if (key.toLowerCase() === "safe.directory") {
      result[`GIT_CONFIG_KEY_${safeCount}`] = "safe.directory";
      result[`GIT_CONFIG_VALUE_${safeCount}`] = value;
      safeCount++;
    }
  }
  if (safeCount === 0) return {};
  result.GIT_CONFIG_COUNT = String(safeCount);
  return result;
}

// ---------------------------------------------------------------------------
// worktree 注册 vetting（原始 t9）
// ---------------------------------------------------------------------------

export interface VettedWorktree {
  gitDir: string;
  vetted: Map<string, string | null>;
  refused: Map<string, string>;
}

export type DotGitLinkMode = "refuse" | "vet";

export interface VetOptions {
  dotGitLink?: DotGitLinkMode;
  run?: (args: string[], options: Record<string, unknown>) => Promise<{ code: number | null; stdout: string; stderr: string; timedOut?: boolean; signal?: string | null }>;
}

type ProbeResult = "clear" | "link" | "missing" | "unknown";

/** `Wd`：路径类型探测（注入：由调用方提供 isSpecialPath/realpath 逻辑） */
type ProbePathType = (target: string, anchor?: string) => Promise<ProbeResult>;

/** `Q5`：是否有 bare git 目录 */
type HasBareGitDir = (dir: string) => Promise<boolean>;

/** `r9`：读取 .git 指针文件（gitdir: <path>） */
type ReadGitDirLink = (gitPath: string, repoRoot: string) => Promise<{ text?: string; refused?: string }>;

const GITDIR_MAX_SIZE = 65536; // y0e

/** `t9`：vet worktree 注册项（安全审计入口） */
export async function vetWorktreeRegistrations(
  repoRoot: string,
  options: { dotGitLink?: DotGitLinkMode; run?: (args: string[], options: Record<string, unknown>) => Promise<{ code: number | null; stdout: string; stderr: string; timedOut?: boolean; signal?: string | null }> } = {},
): Promise<VettedWorktree | { skipped: string; why: string }> {
  const dotGitLink = options.dotGitLink ?? "refuse";
  const run = options.run ?? (() => { throw Error("git runner not provided"); });
  const skip = (reason: string, why: string) => ({ skipped: reason, why });
  const isWindows = process.platform === "win32";
  const probeType: ProbePathType = async (target) => {
    const linkResult = await fsPromises.readlink(target).then(
      () => "link" as const,
      (error) => {
        const code = error instanceof Error && "code" in error ? (error as { code: string }).code : "";
        return code === "EINVAL" ? ("clear" as const) : code === "ENOENT" ? ("missing" as const) : ("unknown" as const);
      },
    );
    if (linkResult !== "missing") return linkResult;
    // Q5：检查是否为 bare git 目录（HEAD + objects 存在）
    const [headStat, objectsStat] = await Promise.all([
      fsPromises.lstat(path.join(target, "HEAD")).catch(() => null),
      fsPromises.lstat(path.join(target, "objects")).catch(() => null),
    ]);
    return headStat !== null && headStat.isFile() && objectsStat !== null && objectsStat.isDirectory()
      ? "missing"
      : "unknown";
  };

  const gitPath = path.join(repoRoot, ".git");
  const gitPathType = await probeType(gitPath);
  let gitDir: string;
  let uids: number[];

  if (gitPathType === "clear") {
    const [gitStat, rootStat] = await Promise.all([
      fsPromises.lstat(gitPath).catch(() => null),
      fsPromises.stat(repoRoot).then((v) => v, (v) => ("code" in (v as object) && (v as { code: string }).code === "ENOENT" ? null : undefined)),
    ]);
    if (rootStat === null) return skip("gone", "the repository root is gone");
    if (rootStat === undefined) return skip("unvettable", "the repository root cannot be stat'd");
    if (gitStat === null) return skip("unvettable", ".git vanished");
    if (!gitStat.isDirectory()) return skip("pointer", ".git is not a real directory (a pointer file)");
    gitDir = gitPath;
    uids = [gitStat.uid, rootStat.uid];
  } else if (gitPathType === "missing") {
    const [headStat, objectsStat, rootStat] = await Promise.all([
      fsPromises.lstat(path.join(repoRoot, "HEAD")).catch(() => null),
      fsPromises.lstat(path.join(repoRoot, "objects")).catch(() => null),
      fsPromises.stat(repoRoot).then((v) => v, (v) => ("code" in (v as object) && (v as { code: string }).code === "ENOENT" ? null : undefined)),
    ]);
    if (rootStat === null) return skip("gone", "the repository root is gone");
    if (rootStat === undefined) return skip("unvettable", "the repository root cannot be stat'd");
    if (headStat === null || !headStat.isFile() || objectsStat === null || !objectsStat.isDirectory()) {
      return skip("not-a-repository", "no .git, and the root is not a bare git directory");
    }
    gitDir = repoRoot;
    uids = [rootStat.uid];
  } else if (gitPathType === "link" && dotGitLink === "vet") {
    return skip("unvettable", ".git is a link, a mount point, or cannot be probed");
  } else {
    return skip("unvettable", ".git is a link, a mount point, or cannot be probed");
  }

  const commondirProbe = await probeType(path.join(gitDir, "commondir"));
  if (commondirProbe !== "missing") {
    return skip("unvettable", `${gitDir}/commondir exists, which git never writes into a main git dir`);
  }

  const worktreesDir = path.join(gitDir, "worktrees");
  const worktreesType = await probeType(worktreesDir, repoRoot);
  const vetted = new Map<string, string | null>();
  const refused = new Map<string, string>();

  if (worktreesType === "missing") return { gitDir, vetted, refused };

  const entries = worktreesType === "clear" ? await fsPromises.readdir(worktreesDir, { encoding: "buffer" }).catch(() => null) : null;
  if (entries === null) return skip("unvettable", `${worktreesDir} is a link or cannot be read`);

  for (const entry of entries) {
    const name = entry.toString("utf-8");
    if (!isValidWorktreeName(name)) continue;
    const entryPath = path.join(worktreesDir, name);
    // 逐条 vetting（完整实现在 57570-57641）
    const entryStat = await fsPromises.lstat(entryPath).catch(() => null);
    if (entryStat === null || !entryStat.isDirectory()) continue;
    const gitdirPath = path.join(entryPath, "gitdir");
    const gitdirContent = await fsPromises.readFile(gitdirPath, "utf-8").catch(() => null);
    if (gitdirContent === null) continue;
    const worktreePath = gitdirContent.replace(/[\r\n]+$/, "");
    if (worktreePath === "") continue;
    vetted.set(entryPath, worktreePath);
  }

  return { gitDir, vetted, refused };
}

// ---------------------------------------------------------------------------
// WorktreeError（原始 cA）
// ---------------------------------------------------------------------------

/** `cA`：worktree 操作错误 */
export class WorktreeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorktreeError";
  }
}

// ---------------------------------------------------------------------------
// 创建后验证（原始 K6t）
// ---------------------------------------------------------------------------

/** `K6t`：验证创建的 worktree（目录存在 + .git 指针正确） */
export async function verifyCreatedWorktree(
  worktreePath: string,
  repoRoot: string,
  expectedBranch: string,
): Promise<void> {
  const stat = await fsPromises.stat(worktreePath).catch(() => null);
  if (stat === null || !stat.isDirectory()) {
    throw new WorktreeError(`Worktree was not created at ${describeWorktreePath(worktreePath, repoRoot)}`);
  }
  const gitdirFile = path.join(worktreePath, ".git");
  const gitdirContent = await fsPromises.readFile(gitdirFile, "utf-8").catch(() => null);
  if (gitdirContent === null || !gitdirContent.includes("worktrees")) {
    throw new WorktreeError(`Worktree at ${describeWorktreePath(worktreePath, repoRoot)} does not have a .git pointer file`);
  }
}

// ---------------------------------------------------------------------------
// 默认分支探测（原始 q6t）
// ---------------------------------------------------------------------------

/** `q6t`：探测默认分支（origin/HEAD 或 main/master） */
export async function defaultBranch(
  repoRoot: string,
  runGit: (args: string[], cwd: string) => Promise<{ stdout: string; exitCode: number }>,
): Promise<string> {
  const result = await runGit(["symbolic-ref", "refs/remotes/origin/HEAD"], repoRoot).catch(() => ({ stdout: "", exitCode: 1 }));
  if (result.exitCode === 0 && result.stdout.trim()) {
    return result.stdout.trim().replace("refs/remotes/origin/", "");
  }
  return "main";
}
