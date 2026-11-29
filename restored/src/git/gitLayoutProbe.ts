/**
 * gitLayoutProbe —— 同步 .git 布局探测（原始符号: bundle.pretty.js 57025-57160）。
 *
 * 职责：不启动 git 子进程，仅凭文件系统形态判明仓库布局：
 *   - `Z6` → probeGitLayout(repoDir)：{ gitDir, workTree, commonDir } | null
 *     （.git 目录 / .git 文件 gitdir: 指针 / .git 符号链接 / 裸仓库根四态）
 *   - `e0e` → pinGitLayout(dir)：探测失败回退到 devNull 占位（后续 git 调用
 *     拿 GIT_DIR 指向 devNull，等于禁用仓库上下文）
 *   - `Zke/U5t/B5t/$5t/H5t/F5t/t0e/Xke/n0e/X6` → 根解析 / linked-worktree 布局
 *     （worktrees/<id>/gitdir 回指 + commondir 校验 + core.worktree 配置比对）
 *   - `wL/Jke` → dev/ino 同目录判定（bigint stat；ino 为 0 时回退 realpath，
 *     darwin NFC + 大小写折叠）
 *   - `Yke` → devNull "not-a-git-repository" 占位路径
 *
 * 命名对照：
 *   Z6→probeGitLayout     Zke→resolveRepoRootReal  U5t→resolveGitDirLayout
 *   e0e→pinGitLayout      F5t→isSelfContainedGitDir  t0e→readWorktreeConfigPair
 *   Xke→readConfigFileText  n0e→lacksCommondir     X6→isPathMissing
 *   $5t→verifyCommondirTarget  B5t→readGitdirWorktree  H5t→readCoreWorktreeFromConfigs
 *   wL→isSameDirectoryByIdentity  Jke→foldForIdentityCompare  Yke→DEV_NULL_NON_REPO
 *   依赖：pathSafety（so→isUnsafePathResolved / Q0→realpathWithCode）、
 *         fsSyncWalk（Jx 家族/tA）、gitConfigIni（N6/vke/dL）、gitConfigStrict（Vke/V6/Y6）
 */

import * as fsSync from "fs";
import * as os from "os";
import * as path from "path";
import { isUnsafePathResolved, realpathOrNull, realpathWithCode } from "../core/pathSafety";
import {
  isUnusableRegularPath,
  isPathUnsafeWithinConfigDir,
  lstatKindSync,
  readFileCapped,
  readlinkSafeSync,
  READ_CAP_SMALL,
  READ_CAP_LARGE,
  walkPathSync,
  walkSegmentsSync,
  type WalkProbeCache,
} from "../core/fsSyncWalk";
import { getPlatformKind } from "../env/platformInfo";
import { containsNul, readConfigValues, readConfigValuesWithDefault } from "./gitConfigIni";
import { extractCoreWorktree, isGitTruthy, WORKTREE_ASSIGNMENT_RE } from "./gitConfigStrict";

// ---------------------------------------------------------------------------
// dev/ino 同目录判定（原始 wL/Jke）
// ---------------------------------------------------------------------------

/** `Jke`：平台折叠 —— macos NFC + 大小写折叠，windows 大小写折叠，其余原样 */
function foldForIdentityCompare(pathText: string): string {
  switch (getPlatformKind()) {
    case "macos":
      return pathText
        .normalize("NFC")
        .toLowerCase()
        .replace(/ı/g, "i")
        .replace(/ſ/g, "s");
    case "windows":
      return pathText.toLowerCase().replace(/ı/g, "i").replace(/ſ/g, "s");
    default:
      return pathText;
  }
}

/** `wL`：两路径是否同一目录（bigint stat：dev 相等 + ino 相等；ino 为 0 时回退折叠 realpath） */
function isSameDirectoryByIdentity(left: string, right: string): boolean {
  try {
    const leftStat = fsSync.statSync(left, { bigint: true });
    const rightStat = fsSync.statSync(right, { bigint: true });
    if (!leftStat.isDirectory() || leftStat.dev !== rightStat.dev) return false;
    if (leftStat.ino !== 0n && rightStat.ino !== 0n) return leftStat.ino === rightStat.ino;
    return foldForIdentityCompare(fsSync.realpathSync.native(left)) === foldForIdentityCompare(fsSync.realpathSync.native(right));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 基元（原始 X6/n0e/Yke/M5t/Zke）
// ---------------------------------------------------------------------------

/** `X6`：路径缺失判定（lstat 成功 → false；ENOENT → true；其他错误 → false） */
function isPathMissing(directory: string, name: string): boolean {
  try {
    fsSync.lstatSync(path.join(directory, name));
    return false;
  } catch (error) {
    return (error as { code?: unknown } | null)?.code === "ENOENT";
  }
}

/** `n0e`：无 commondir 文件（自包含 git 目录的标志） */
function lacksCommondir(gitDir: string): boolean {
  return isPathMissing(gitDir, "commondir");
}

/** `Yke`：devNull 占位（探测失败时的 GIT_DIR，禁用仓库上下文） */
const DEV_NULL_NON_REPO = path.join(os.devNull, "not-a-git-repository");

/** `M5t`：realpath 失败但可保守解析的 errno 集 */
const CONSERVATIVE_REALPATH_ERRNOS = new Set(["ENOENT", "ENOTDIR", "ELOOP"]);

/** `Zke`：仓库根 realpath；ENOENT/ENOTDIR/ELOOP → null（不可信），其余错误 → 词法 resolve */
function resolveRepoRootReal(repoDir: string): string | null {
  const { real, code } = realpathWithCode(repoDir);
  if (real !== undefined) return real;
  return code !== undefined && CONSERVATIVE_REALPATH_ERRNOS.has(code) ? null : path.resolve(repoDir);
}

// ---------------------------------------------------------------------------
// config 读取（原始 Xke/t0e）
// ---------------------------------------------------------------------------

/** `Xke`：读 gitDir 内的 config 文本 —— 目录内走查（`_u`）失败或含 NUL → undefined */
function readConfigFileText(gitDir: string, name: string): string | undefined {
  const configPath = path.join(gitDir, name);
  const text = isPathUnsafeWithinConfigDir(configPath, gitDir) ? undefined : readFileCapped(configPath, READ_CAP_LARGE);
  return text === undefined || containsNul(text) ? undefined : text;
}

/** worktree 配置对（原始 t0e 返回形态） */
interface WorktreeConfigPair {
  /** 参与 worktree 语义的 config 文本 */
  read: string[];
  /** 存在但未启用（extensions.worktreeConfig 未开）的 config.worktree 文本 */
  unread?: string;
}

/** `t0e`：config 与 config.worktree 的启用关系 ——
 * config.worktree 存在且 extensions.worktreeConfig 真值 → 双读；
 * config.worktree 存在但未启用 → 单读 + unread（供 worktree= 扫描拒绝）；
 * config.worktree 存在但读不到/含 NUL → null（不可判） */
function readWorktreeConfigPair(gitDir: string): WorktreeConfigPair | null {
  const config = readConfigFileText(gitDir, "config");
  if (config === undefined) return null;
  if (isPathMissing(gitDir, "config.worktree")) return { read: [config], unread: undefined };
  const configWorktree = readConfigFileText(gitDir, "config.worktree");
  if (configWorktree === undefined) return null;
  const enabled = readConfigValuesWithDefault(config, "extensions", null, "worktreeConfig", "").at(-1);
  return enabled !== undefined && isGitTruthy(enabled) ? { read: [config, configWorktree], unread: undefined } : { read: [config], unread: configWorktree };
}

// ---------------------------------------------------------------------------
// linked-worktree 布局（原始 B5t/$5t/H5t/F5t/U5t）
// ---------------------------------------------------------------------------

/** `B5t`：读 gitDir 内 gitdir 文件 → 回指的 .git 文件所在目录（即 worktree 根）；
 * 回指不以 .git 结尾或形态可疑 → null */
function readGitdirWorktree(gitDir: string, workTree: string): string | null {
  const gitdirPath = path.join(gitDir, "gitdir");
  if (isUnusableRegularPath(gitdirPath, gitDir)) return null;
  const target = readFileCapped(gitdirPath, READ_CAP_SMALL)?.trim();
  if (target === undefined || isUnsafePathResolved(target, workTree) || walkPathSync(target, gitDir, workTree)) return null;
  const resolved = path.resolve(gitDir, target);
  return path.basename(resolved) === ".git" ? path.dirname(resolved) : null;
}

/** `$5t`：worktree gitdir 的 commondir 文件 → 主仓库 git 目录；目标可疑或不同目录 → false */
function verifyCommondirTarget(gitDir: string, mainCommonDir: string, workTree: string): boolean {
  const commondirPath = path.join(gitDir, "commondir");
  if (isUnusableRegularPath(commondirPath, gitDir)) return false;
  const target = readFileCapped(commondirPath, READ_CAP_SMALL)?.trim();
  if (target === undefined || target === "" || isUnsafePathResolved(target, workTree) || walkPathSync(target, gitDir, workTree)) return false;
  return isSameDirectoryByIdentity(path.resolve(gitDir, target), mainCommonDir);
}

/** `H5t`：从 config（/config.worktree）抽 core.worktree —— 多值须指向同一目录；
 * unread 中含 worktree= 赋值 → 保守 [null]（必失败） */
function readCoreWorktreeFromConfigs(gitDir: string): string | null {
  const pair = readWorktreeConfigPair(gitDir);
  const extracted =
    pair === null || (pair.unread !== undefined && WORKTREE_ASSIGNMENT_RE.test(pair.unread))
      ? [null]
      : pair.read.map((text) => extractCoreWorktree(text));
  const [first, ...rest] = [...new Set(extracted.filter((value) => value !== undefined))].map((value) =>
    value === null || isUnsafePathResolved(value, gitDir) || walkPathSync(value, gitDir) ? null : path.resolve(gitDir, value),
  );
  return typeof first === "string" && rest.every((value) => value !== null && isSameDirectoryByIdentity(first, value)) ? first : null;
}

/** `F5t`：目录本身是否为自包含 git 目录（HEAD 文件 + refs 目录 + 无 commondir，
 * config 可读且 core.bare 为真，无裸 worktree= 赋值） */
function isSelfContainedGitDir(repoDir: string): boolean {
  try {
    if (
      !fsSync.lstatSync(path.join(repoDir, "HEAD")).isFile() ||
      !fsSync.lstatSync(path.join(repoDir, "refs")).isDirectory() ||
      !lacksCommondir(repoDir)
    ) {
      return false;
    }
  } catch {
    return false;
  }
  const pair = readWorktreeConfigPair(repoDir);
  if (
    pair === null ||
    pair.read.some((text) => WORKTREE_ASSIGNMENT_RE.test(text)) ||
    (pair.unread !== undefined &&
      (WORKTREE_ASSIGNMENT_RE.test(pair.unread) || readConfigValues(pair.unread, "core", null, "bare").some((value) => !isGitTruthy(value))))
  ) {
    return false;
  }
  const bare = pair.read.flatMap((text) => readConfigValues(text, "core", null, "bare")).at(-1);
  return bare !== undefined && isGitTruthy(bare);
}

/** `U5t`：由 gitDir + workTree 判布局 —— worktrees/<id>/ 回指结构优先，
 * 否则按 config core.worktree 自包含布局 */
function resolveGitDirLayout(gitDir: string, workTree: string): { gitDir: string; workTree: string; commonDir: string } | null {
  const linkedWorktree = readGitdirWorktree(gitDir, workTree);
  if (linkedWorktree !== null) {
    const mainCommonDir = path.dirname(path.dirname(gitDir));
    return path.basename(path.dirname(gitDir)) === "worktrees" && isSameDirectoryByIdentity(linkedWorktree, workTree) && verifyCommondirTarget(gitDir, mainCommonDir, workTree)
      ? { gitDir, workTree, commonDir: mainCommonDir }
      : null;
  }
  const coreWorktree = readCoreWorktreeFromConfigs(gitDir);
  return coreWorktree !== null && isSameDirectoryByIdentity(coreWorktree, workTree) && lacksCommondir(gitDir)
    ? { gitDir, workTree, commonDir: gitDir }
    : null;
}

// ---------------------------------------------------------------------------
// 入口（原始 Z6/e0e）
// ---------------------------------------------------------------------------

export interface GitLayout {
  gitDir: string;
  workTree: string | null;
  commonDir: string;
}

/** `Z6`：同步 .git 布局探测（四种形态；不可判 → null）
 *  1. <dir>/.git 缺失但 <dir> 自身是裸 git 目录 → gitDir=<dir>
 *  2. <dir>/.git 是目录（且无 commondir）→ 常规布局
 *  3. <dir>/.git 是符号链接或 gitdir: 指针文件 → linked 布局（worktrees/<id> 或 core.worktree）
 */
export function probeGitLayout(repoDir: string): GitLayout | null {
  const dotGitPath = path.join(repoDir, ".git");
  let dotGitStat: fsSync.Stats;
  try {
    dotGitStat = fsSync.lstatSync(dotGitPath);
  } catch (error) {
    const missing = (error as { code?: unknown } | null)?.code === "ENOENT";
    const selfContained = missing && isSelfContainedGitDir(repoDir) ? resolveRepoRootReal(repoDir) : null;
    return selfContained === null ? null : { gitDir: selfContained, workTree: null, commonDir: selfContained };
  }
  const repoRoot = resolveRepoRootReal(repoDir);
  if (repoRoot === null) return null;
  if (dotGitStat.isDirectory()) {
    const gitDir = path.join(repoRoot, ".git");
    return lacksCommondir(gitDir) ? { gitDir, workTree: repoRoot, commonDir: gitDir } : null;
  }
  let gitDirPointer: string | null;
  if (dotGitStat.isSymbolicLink()) {
    gitDirPointer = readlinkSafeSync(dotGitPath);
  } else if (dotGitStat.isFile()) {
    const text = readFileCapped(dotGitPath, READ_CAP_SMALL)?.trim();
    gitDirPointer = text !== undefined && text.startsWith("gitdir:") ? text.slice(7).trim() : null;
  } else return null;
  if (gitDirPointer === null || gitDirPointer === "" || isUnsafePathResolved(gitDirPointer, repoDir) || walkPathSync(gitDirPointer, repoDir)) return null;
  const resolvedGitDir = realpathOrNull(path.resolve(repoDir, gitDirPointer));
  return resolvedGitDir === null ? null : resolveGitDirLayout(resolvedGitDir, repoRoot);
}

/** `e0e`：布局钉取 —— 探测失败回退 devNull 占位（workTree 仍为该目录） */
export function pinGitLayout(dir: string): GitLayout {
  return probeGitLayout(dir) ?? { gitDir: DEV_NULL_NON_REPO, workTree: dir, commonDir: DEV_NULL_NON_REPO };
}
