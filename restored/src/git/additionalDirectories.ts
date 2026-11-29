/**
 * additionalDirectories —— 附加工作区目录纳入 --add-dir 的过滤链
 * （原始符号 jRe/HRe@58329-58422，spawnClaude@136478 的第三参即 HRe 本体）。
 *
 * 来源：vendor/bundle.pretty.js
 *   - [24497]     ki → SAFE_GIT_BASE_ARGS（gitEnvHardening，同源）
 *   - [24797]     HI → GIT_PROBE_BASE_ENV（{GIT_TERMINAL_PROMPT:"0",GIT_ASKPASS:"",GCM_INTERACTIVE:"never"}）
 *   - [24444]     yr → buildSafeGitEnv（gitEnvHardening，同源）
 *   - [58322]     $Re → GIT_PROBE_TIMEOUT_MS = 5000
 *   - [58329-58336] BRe → realpathOrNull（Xn 超时返回缺省值而非 reject；本地 awaitWithDefault）
 *   - [58337-58339] x9 → isUncOrNfsMountPath（Yc||Io，pathSafety 同源）
 *   - [58340-58348] Gf/Wf → foldPathForCompare/PATH_FOLD_OPTIONS（Gd@50333 简易大小写折叠本地实现）
 *   - [58350-58355] F6t/wS → isUncOrNfsOnWin32/canonicalizeForCompare
 *   - [58357-58362] $6t → probeBlocker（"network" | "wsl-futile" | null）
 *   - [58364-58383] HRe → probeLinkedWorktreeLayout（git rev-parse --path-format=absolute
 *                     --show-toplevel --git-common-dir，cwd=os.tmpdir()，env=yr(HI)，5s）
 *   - [58384-58422] jRe → resolveAdditionalDirectories（过滤链，语义见 resolveAdditionalDirectories 注释）
 *
 * 原始压缩符号 → 新命名对照表：
 *   jRe → resolveAdditionalDirectories   HRe → probeLinkedWorktreeLayout
 *   $Re → GIT_PROBE_TIMEOUT_MS           HI  → GIT_PROBE_BASE_ENV
 *   ki  → SAFE_GIT_BASE_ARGS             yr  → buildSafeGitEnv
 *   Pn  → execGit（git/execGit）          BRe → realpathOrNull
 *   Xn  → awaitWithDefault（本地实现；abortUtils.withTimeout 为 reject 语义，不复用）
 *   x9  → isUncOrNfsMountPath            Yc  → isNonWslUncPath（core/pathSafety）
 *   Io  → isNfsMountPath                 fa  → isWslUncPath（core/pathSafety）
 *   xi  → isUncOrDevicePrefixedPath（core/pathSafety）
 *   Gf  → foldPathForCompare             Gd  → simpleCaseFold（本地）
 *   Wf  → PATH_FOLD_OPTIONS              F6t → isUncOrNfsOnWin32
 *   wS  → canonicalizeForCompare         $6t → probeBlocker
 *
 * 过滤语义（逐字保真，p[m]=保留）：
 *   1) 与 cwd 恒等（realpath 或大小写/Unicode 折叠后）的目录剔除；
 *   2) 若存在与 cwd 恒等的目录（a=true）或剔除后为空 → 直接返回保留集（不做 worktree 探测）；
 *   3) cwd 本身是 UNC/NFS 挂载 → 返回保留集；
 *   4) cwd 是链接工作仓（probe 成功）时：目录若为「同一主仓的不同 checkout」→ 剔除；
 *      UNC/NFS 目录或探测失败 → 保留（不可验证时保留用户显式选择）。
 *
 * 消费点：ConversationChannelCollaborators.resolveAdditionalDirectories
 * （channel.ts:1587 传 (workspaceFolders, resolve(cwd, effectiveCwd), undefined)；
 * 原版第三参即同模块 HRe，故本模块忽略第三参、内部使用 probeLinkedWorktreeLayout）。
 */

import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { SAFE_GIT_BASE_ARGS, buildSafeGitEnv } from "./gitEnvHardening";
import { execGit } from "./execGit";
import {
  isNonWslUncPath,
  isNfsMountPath,
  isUncOrDevicePrefixedPath,
  isWslUncPath,
} from "../core/pathSafety";

/** `$Re`（@58322）：git 探测超时。 */
const GIT_PROBE_TIMEOUT_MS = 5000;

/** `HI`（@24797）：探测的 git 基础 env（禁终端提示/askpass/GCM 交互）。 */
const GIT_PROBE_BASE_ENV: Record<string, string> = {
  GIT_TERMINAL_PROMPT: "0",
  GIT_ASKPASS: "",
  GCM_INTERACTIVE: "never",
};

/**
 * `Xn`（@292）：带缺省值的超时竞速（超时返回 fallback，不 reject）。
 * abortUtils.withTimeout 为 reject 语义，与原 Xn 不同，故本地实现。
 */
async function awaitWithDefault<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), timeoutMs);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** `BRe`（@58329-58336）：realpath（5s 超时，失败/超时 → null）。 */
async function realpathOrNull(target: string): Promise<string | null> {
  return (await awaitWithDefault(fs.promises.realpath(target).catch(() => null), GIT_PROBE_TIMEOUT_MS, null)) ?? null;
}

/** `x9`（@58337-58339）：UNC（非 WSL）或 NFS 挂载路径。 */
function isUncOrNfsMountPath(target: string): boolean {
  return isNonWslUncPath(target) || isNfsMountPath(target);
}

/** `Gf` 第二参形状（fold 开关，Wf 满足）。 */
interface PathFoldOptions {
  foldCase: boolean;
  foldUnicode: boolean;
}

/** `Gd`（@50333）：简易大小写折叠（toLowerCase + ı→i + ſ→s）。 */
function simpleCaseFold(value: string): string {
  return value.toLowerCase().replace(/ı/g, "i").replace(/ſ/g, "s");
}

/** `Gf`（@58340-58344）：比较用折叠（NFC + 大小写，按平台开关）。 */
function foldPathForCompare(value: string, options: PathFoldOptions): string {
  const nfc = options.foldUnicode ? value.normalize("NFC") : value;
  return options.foldCase ? simpleCaseFold(nfc) : nfc;
}

/** `Wf`（@58346-58349）：折叠开关（darwin 双开；win32 仅大小写）。 */
const PATH_FOLD_OPTIONS = {
  foldCase: process.platform === "win32" || process.platform === "darwin",
  foldUnicode: process.platform === "darwin",
} as const;

/** `F6t`（@58352-58354）：win32 上的 UNC/NFS 判定。 */
function isUncOrNfsOnWin32(target: string): boolean {
  return (process.platform === "win32" && isNonWslUncPath(target)) || isNfsMountPath(target);
}

/** `wS`（@58356-58361）：比较用规范化（UNC/NFS 不做 realpath，折叠收尾）。 */
async function canonicalizeForCompare(target: string): Promise<string> {
  if (isUncOrNfsOnWin32(target)) return foldPathForCompare(target, PATH_FOLD_OPTIONS);
  return foldPathForCompare((await realpathOrNull(target)) ?? target, PATH_FOLD_OPTIONS);
}

/** `$6t`（@58357-58362）：探测前置阻塞（UNC/NFS → "network"；WSL → "wsl-futile"；否则 null）。 */
function probeBlocker(target: string): "network" | "wsl-futile" | null {
  if (isUncOrNfsMountPath(target)) return "network";
  if (isWslUncPath(target)) return "wsl-futile";
  return null;
}

/** 链接工作仓布局（HRe 的返回形状）。 */
export interface LinkedWorktreeLayout {
  /** `checkoutRoot`：BRe(toplevel) —— realpath 后的工作仓根 */
  checkoutRoot: string;
  /** `mainRoot`：--git-common-dir 的主仓目录 */
  mainRoot: string;
}

/**
 * `HRe`（@58364-58383）：目录是否为链接工作仓 ——
 * 网络盘/WSL 阻塞 → null；`git rev-parse --path-format=absolute --show-toplevel
 * --git-common-dir`（cwd=os.tmpdir()，env=buildSafeGitEnv(GIT_PROBE_BASE_ENV)，5s）
 * 恰好两行绝对路径；UNC/NFS/设备前缀路径 → null；toplevel 经 realpath 兜底；
 * mainRoot = basename(commonDir)===".git" ? dirname(commonDir) : commonDir。
 */
export async function probeLinkedWorktreeLayout(directory: string): Promise<LinkedWorktreeLayout | null> {
  if (probeBlocker(directory) !== null) return null;
  const result = await execGit(
    "git",
    ["-C", directory, ...SAFE_GIT_BASE_ARGS, "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"],
    { cwd: os.tmpdir(), env: buildSafeGitEnv(GIT_PROBE_BASE_ENV), timeout: GIT_PROBE_TIMEOUT_MS, extendEnv: false },
  );
  if (result.code !== 0) return null;
  const lines = result.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (lines.length !== 2) return null;
  const [topLevel = "", commonDir = ""] = lines;
  if (!path.isAbsolute(topLevel) || !path.isAbsolute(commonDir)) return null;
  if (isUncOrDevicePrefixedPath(topLevel) || isUncOrDevicePrefixedPath(commonDir) || isNfsMountPath(topLevel) || isNfsMountPath(commonDir))
    return null;
  const checkoutRoot = await realpathOrNull(topLevel);
  if (checkoutRoot === null) return null;
  return {
    checkoutRoot,
    mainRoot: path.basename(commonDir) === ".git" ? path.dirname(commonDir) : commonDir,
  };
}

/**
 * `jRe`（@58384-58422）：附加目录过滤链（语义见文件头「过滤语义」）。
 * @param additionalDirs 候选目录（workspace folders）
 * @param cwd 会话工作目录
 * @param probe 工作仓布局探测（原版即同模块 HRe）
 */
export async function resolveAdditionalDirectories(
  additionalDirs: string[],
  cwd: string,
  probe: (directory: string) => Promise<LinkedWorktreeLayout | null> = probeLinkedWorktreeLayout,
): Promise<string[]> {
  const [cwdCanonical, dirCanonical] = await Promise.all([canonicalizeForCompare(cwd), Promise.all(additionalDirs.map((dir) => canonicalizeForCompare(dir)))]);
  const cwdFolded = foldPathForCompare(cwd, PATH_FOLD_OPTIONS);
  const sameAsCwd = (index: number): boolean => {
    const dirFolded = foldPathForCompare(additionalDirs[index] as string, PATH_FOLD_OPTIONS);
    return dirCanonical[index] === cwdCanonical || dirFolded === cwdFolded || dirCanonical[index] === cwdFolded || dirFolded === cwdCanonical;
  };
  const hasExactDuplicate = additionalDirs.some((_, index) => sameAsCwd(index));
  const kept = additionalDirs.filter((_, index) => !sameAsCwd(index));
  if (hasExactDuplicate || kept.length === 0) return kept;
  if (isUncOrNfsMountPath(cwd)) return kept;
  const cwdLayout = await probe(cwd).catch(() => null);
  if (cwdLayout === null) return kept;
  const [cwdMainRoot, cwdCheckoutRoot] = await Promise.all([canonicalizeForCompare(cwdLayout.mainRoot), canonicalizeForCompare(cwdLayout.checkoutRoot)]);
  const keep = await Promise.all(
    kept.map(async (dir): Promise<boolean> => {
      if (isUncOrNfsMountPath(dir)) return true;
      const layout = await probe(dir).catch(() => null);
      if (layout === null) return true;
      const [mainRoot, checkoutRoot] = await Promise.all([canonicalizeForCompare(layout.mainRoot), canonicalizeForCompare(layout.checkoutRoot)]);
      return !(mainRoot === cwdMainRoot && checkoutRoot !== cwdCheckoutRoot);
    }),
  );
  return kept.filter((_, index) => keep[index]);
}
