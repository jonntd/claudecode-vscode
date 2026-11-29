/**
 * worktreeService —— worktree 创建服务（controller/channelDeps.ts:436 WorktreeServiceLike 的实现）
 * （原始符号: bundle.pretty.js 58440-58647 的 `k9/R9/A9/T9/GRe/WRe/KRe/qRe/VRe/W6t/K6t/FL/q6t/V6t/YRe`
 *   + 58456-58476 的 `H6t/j6t/z6t` + 57318-57326 的 `p0e` + 56750-56763 的 `Zx/fS`
 *   + 53188-53212 的 `Pn` + 58297-58319 的 `fi/Su/Yi` + 58340-58347 的 `Gf/Wf`
 *   + 58409-58429 的 `UL/B6t` + 57752-57838 的 `ERe/lA/hRe/b6t/v9`；
 *   入口 createWorktree @137109-137117，binaryFactory→dropRegistrations 见 QQe @135996）
 *
 * 命名对照（原始压缩符号 → 新命名；★=本文件本地还原，其余复用树内已还原实现）：
 *   k9→validateWorktreeNameOrThrow        D6→validateWorktreeName（core/displaySanitize.ts:85）
 *   R9→resolveRepositoryRoot              A9→resolveRepoRootByToplevel
 *   T9→resolveSafeRepoRoot                GRe→pathTrustDiffersForPlatform
 *   WRe→isPathWithinDirectoryLoose        G6t→INVISIBLE_CHARS_VOLUME_RE
 *   u2→isWslPathOnWindows（pathSafety:843） vo→hasTrailingDotOrSpaceSegment（pathSafety:252）
 *   eoe→isPossibleNfsMountPath（pathSafety:501）pa→isNetworkMountPathCached（pathSafety:564）
 *   so→isUnsafePathResolved（pathSafety:377） uy→isUncPathUnsafeAgainst（pathSafety:302）
 *   Hf→worktreesDir（worktreeCreate.ts:31） d0e→worktreeAnchor（worktreeCreate.ts:36）
 *   h0e→checkSymlinkSafety（worktreeCreate.ts:93） cA→WorktreeError（worktreeCreate.ts:318）
 *   J5t→isValidWorktreeName（worktreeCreate.ts:47）
 *   UL→checkWorktreePathSafety            zRe→auditGitConfigForWorktree
 *   c0e→auditFilters（filterAudit.ts:234）  l0e→SETTINGS_NOTE（filterAudit.ts:84）  dR→capitalizeFirst（@5802）
 *   Z6→probeGitLayout（gitLayoutProbe.ts:239）
 *   q6t→probeDefaultBranch（★逐字；worktreeCreate.defaultBranch 为缺 main/master 回落的简化版）
 *   Ls→isValidRefName（@856-862）
 *   GI→buildCredentialSafeEnv（gitEnvHardening.ts:587） yr→buildSafeGitEnv（gitEnvHardening.ts:246）
 *   zI→buildSafeGitInvocation（gitEnvHardening.ts:518）
 *   Rve→sanitizeSshEnvForWindows（gitEnvHardening.ts:729）
 *   jI→ALTERNATE_REFS_CONFIG_ARGS（gitEnvHardening.ts:386，C5@24570 的 alternateRefsCommand）
 *   Fb→GIT_UPLOAD_PACK_ARG（gitEnvHardening.ts:782，"--upload-pack=git-upload-pack" @24716）
 *   Ewe→parseWorktreePorcelain（worktreeParse.ts:170） Pf/n2/mzt/Swe/Ex/Ri→★本地还原（@50343-50382/351/353）
 *   f0e→isManagedWorktreePath（★，@57342-57352） Q5t→caseVariantsOf（★，@57354-57358） rD→matchesWorktreePathAny（★）
 *   m0e→describeWorktreePath（worktreeCreate.ts:68；其内部 redactPath 为恒等简化，
 *       bundle 原版经 fS@56761 脱敏 —— 本文件 fS 为逐字版，二者仅在路径含隐藏字符时有别）
 *   ERe→checkWorktreeGitDirLink（★） lA→normalizeRepoPathForCompare（★） hRe→resolveGitDirOrRefuse（★）
 *   b6t→classifyGitDirLocation（★） v9→isPathWithin（★，@57835-57837）
 *   B6t→auditedGitRun（★，@58417-58429） Pn→runGit（★，@53188-53212）
 *   Yi→gitProbeOrNull（★，@58314-58319）  fi→PROBE_TIMEOUT_MS=5000  Su→LONG_GIT_TIMEOUT_MS=600000（@58297-58298）
 *   Gd→caseFoldAscii（★，@50333-50335；worktreeParse.caseFoldAscii 同体未导出）
 *   Gf/Wf→foldPathForCompare/PATH_FOLD_OPTIONS（★，@58340-58347）
 *   Xn→raceWithTimeoutResolve（cli-runtime/pathTrustBox.ts:116，sUe 同形）
 *   j6t→defaultDropRegistrations（★，@58467-58469；其依赖 DRe@58053-58350 链已还原至
 *       git/anchorFsRegistrationDrop.ts —— anchorFs 域的注册删除子链）
 *   z6t→dropStaleSameNameWorktree（★，@58470-58476）
 *   p0e→isAlreadyUsedError（★，@57318-57326） _0e→cleanProgressOutput（worktreeCreate.ts:132）
 *   Zx→withHiddenCharGuard / fS→redactPathForDisplay（★，@56750-56763）
 *   Ft→errorToString（sdk-glue/queryControlChannel.ts:56）
 *   KRe→createWorktreePipeline（★，@58520-58555） qRe→creationFailureMessage（★，@58557-58561）
 *   VRe→listWorktreePathForBranch（★，@58562-58571） W6t→isGitVersionAtLeast236（★，@58572-58578）
 *   K6t→verifyCreatedWorktree（★逐字，@58579-58610；worktreeCreate.verifyCreatedWorktree 为简化版）
 *   FL→throwUnverifiedWorktree（★，@58611-58615）
 *   V6t→PENDING_PRIMARY_EDITOR_PATH_KEY="pendingPrimaryEditorPath"（@58636）
 *   YRe→createWorktreeAndOpen（★，@58637-58647）
 *   QQe→worktreeRegistrationDropperFor（worktreeRegistrationDrop.ts:108）
 *   Dgr→makeWorktreeRegistrationDropper（worktreeRegistrationDrop.ts:68；其内 Ui@115066 的
 *       env 剥离由本文件 binaryFactory 适配器补偿，映射经 ws→buildCliCommand（claudeBinary.ts:203））
 *   Ui→stripNestedSessionEnv（bridge/claudeCommandRunner.ts:265）
 *   vB/jo→由调用方（channel.ts resolveClaudeBinaryAssets）注入，本文件不涉及
 *
 * 入口（原始 createWorktree @137109-137117，还原为 WorktreeService 三方法）：
 *   k9(name) → R9(cwd)（null → 调用方抛 "Not inside a git repository"）→ YRe(context, t, e, QQe(...))。
 * 消费点：controller/channel.ts:2408 createWorktree；wiring.ts:2471 worktreeService 槽位。
 */

import { execFile } from "child_process";
import * as fsPromises from "fs/promises";
import * as path from "path";
import { promisify } from "util";
import * as vscode from "vscode";

import { buildCliCommand, type ClaudeBinaryResolution } from "../bridge/claudeBinary";
import { stripNestedSessionEnv, type ClaudeBinaryInfo } from "../bridge/claudeCommandRunner";
import type { HostLogger } from "../env/subprocessEnv";
import { errorToString } from "../sdk-glue/queryControlChannel";
import {
  hasTrailingDotOrSpaceSegment,
  isNetworkMountPathCached,
  isPossibleNfsMountPath,
  isUncPathUnsafeAgainst,
  isUnsafePathResolved,
  isWslPathOnWindows,
} from "../core/pathSafety";
import { validateWorktreeName } from "../core/displaySanitize";
import { raceWithTimeoutResolve } from "../cli-runtime/pathTrustBox";
import { auditFilters, SETTINGS_NOTE, type GitRunner } from "./filterAudit";
import { probeGitLayout } from "./gitLayoutProbe";
import {
  ALTERNATE_REFS_CONFIG_ARGS,
  buildCredentialSafeEnv,
  buildSafeGitEnv,
  buildSafeGitInvocation,
  GIT_UPLOAD_PACK_ARG,
  sanitizeSshEnvForWindows,
} from "./gitEnvHardening";
import { parseWorktreePorcelain } from "./worktreeParse";
import { dropWorktreeRegistration } from "./anchorFsRegistrationDrop";
import {
  checkSymlinkSafety,
  cleanProgressOutput,
  describeWorktreePath,
  isValidWorktreeName,
  vetWorktreeRegistrations,
  WorktreeError,
  worktreeAnchor,
  worktreesDir,
} from "./worktreeCreate";
import { worktreeRegistrationDropperFor } from "./worktreeRegistrationDrop";

/* ------------------------------------------------------------------ */
/* 超时常量与 git 运行器（原始 fi/Su/Pn/Yi）                            */
/* ------------------------------------------------------------------ */

/** `fi`（@58297）：快速 git 探测超时（5s）。 */
const PROBE_TIMEOUT_MS = 5000;

/** `Su`（@58298）：fetch / worktree add / 注册清理超时（10min）。 */
const LONG_GIT_TIMEOUT_MS = 600000;

/** `Pn` 的选项形状（@53188：cwd/env/timeout/windowsHide）。 */
interface RunGitOptions {
  cwd?: string;
  env?: Record<string, string | undefined>;
  timeout?: number;
  windowsHide?: boolean;
}

interface RunGitResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

const execFileAsync = promisify(execFile);

/** `Pn`（@53188-53212）：扩展侧 git 运行器 —— args/env 经 zI=buildSafeGitInvocation 净化，
 *  maxBuffer 10MiB、windowsHide 缺省真；失败收敛为 {stdout, stderr, exitCode}
 *  （错误形状缺 code/stdout/stderr 时按原实现重抛；timeout killed → exitCode -1）。 */
async function runGit(file: string, args: string[], options: RunGitOptions = {}): Promise<RunGitResult> {
  const safe = buildSafeGitInvocation(file, args, options.env ?? process.env);
  try {
    const { stdout, stderr } = await execFileAsync(file, safe?.args ?? args, {
      cwd: options.cwd,
      env: safe?.env ?? options.env,
      timeout: options.timeout,
      maxBuffer: 10485760,
      windowsHide: options.windowsHide ?? true,
    });
    return { stdout: stdout || "", stderr: stderr || "", exitCode: 0 };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && "stdout" in error && "stderr" in error) {
      const shaped = error as { code?: unknown; killed?: boolean; stdout?: unknown; stderr?: unknown };
      return {
        stdout: (shaped.stdout as string | undefined) || "",
        stderr: (shaped.stderr as string | undefined) || "",
        exitCode: typeof shaped.code === "number" ? shaped.code : shaped.killed ? -1 : 1,
      };
    }
    throw error;
  }
}

/** `Yi`（@58314-58319）：git 探测包装 —— 成功（exitCode 0）但 stdout 为空时重试一次，
 *  两次皆空/失败形态返回 null（失败 = exitCode 非零或 stdout 非空时直接返回）。 */
async function gitProbeOrNull(run: () => Promise<RunGitResult>): Promise<RunGitResult | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await run();
    if (result.exitCode !== 0 || result.stdout !== "") return result;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* 错误文本/路径脱敏（原始 Zx/fS/_0e 接线、ge/We）                       */
/* ------------------------------------------------------------------ */

/** `ge`（@113-117）：错误对象上的 string code。 */
function errorCodeOf(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return undefined;
}

/** `We`（@136-138）：ENOENT 判定。 */
function isEnoentError(error: unknown): boolean {
  return errorCodeOf(error) === "ENOENT";
}

/** `TKt`（@56750）/`RKt`（@56754）：隐藏与控制字符（含代理对）。 */
const HIDDEN_OR_CONTROL_CHARS_RE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?!\u0020)\p{Zs}/u;
const SURROGATE_CHARS_RE = /\p{Cs}/u;

/** `kKt`+`uke`（@56751-56756）：是否含隐藏/控制字符。 */
function holdsHiddenOrControlChars(text: string): boolean {
  return HIDDEN_OR_CONTROL_CHARS_RE.test(text) || SURROGATE_CHARS_RE.test(text);
}

/** `Zx`（@56758-56760）：文本脱敏 —— 任一行含隐藏/控制字符时以固定文案替代。 */
function withHiddenCharGuard(text: string, subject: string): string {
  return text.split(/\r?\n/).some(holdsHiddenOrControlChars)
    ? `${subject} is not shown here because it holds hidden or control characters`
    : text;
}

/** `fS`（@56761-56763）：路径脱敏。 */
function redactPathForDisplay(p: string): string {
  return holdsHiddenOrControlChars(p) ? "a path not shown here because it holds hidden or control characters" : p;
}

/** `dR`（@5802-5804）：首字母大写。 */
function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* ------------------------------------------------------------------ */
/* 名称校验与仓库根解析（原始 k9/R9/A9/T9/GRe/WRe/G6t/u2/vo/eoe/pa）      */
/* ------------------------------------------------------------------ */

/** `k9`（@58477-58480）：名称校验（D6），非法即抛 `Invalid worktree name: <提示>`（文案逐字）。 */
function validateWorktreeNameOrThrow(name: string): void {
  const message = validateWorktreeName(name);
  if (message !== null) throw Error(`Invalid worktree name: ${message}`);
}

/** `G6t`（@58519）：darwin 卷名中的不可见字符（T9 消毒对象）。 */
const INVISIBLE_CHARS_VOLUME_RE = /[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g;

/** `GRe`（@58511-58513）：路径信任差异 —— win 用 UNC 词法判定（uy），POSIX 用相对解析判定（so）。 */
function pathTrustDiffersForPlatform(p: string, against: string): boolean {
  return process.platform === "win32" ? isUncPathUnsafeAgainst(p, against) : isUnsafePathResolved(p, against);
}

/** `WRe`（@58514-58518）：candidate 词法包含 dir（dir 的 `.`/`..` 段视为不安全）。 */
function isPathWithinDirectoryLoose(candidate: string, dir: string): boolean {
  if (hasTrailingDotOrSpaceSegment(dir)) return false;
  const stripped = candidate.replace(/\/+$/, "");
  return dir === stripped || dir.startsWith(stripped + "/");
}

/** `T9`（@58498-58510）：候选仓库根的安全判定，可疑返回 null（逐字）。
 *  darwin 对首段卷名做 G6t 不可见字符消毒；网络挂载（pa）与主机信任差异（GRe）
 *  需经 cwd 的 realpath 复核。 */
async function resolveSafeRepoRoot(candidate: string, cwd: string): Promise<string | null> {
  if (isWslPathOnWindows(candidate)) return candidate;
  const sanitized =
    process.platform === "darwin"
      ? candidate.replace(/^\/([^/]*)/, (_all, volume: string) => `/${volume.replace(INVISIBLE_CHARS_VOLUME_RE, "")}`)
      : candidate;
  if (hasTrailingDotOrSpaceSegment(candidate) || isPossibleNfsMountPath(sanitized)) return null;
  if (process.platform !== "win32" && isNetworkMountPathCached(sanitized)) {
    if (isPathWithinDirectoryLoose(candidate, cwd)) return candidate;
    const real = await fsPromises.realpath(cwd).catch(() => null);
    return real !== null && isPathWithinDirectoryLoose(candidate, real) ? candidate : null;
  }
  if (!pathTrustDiffersForPlatform(sanitized, cwd)) return candidate;
  const real = await fsPromises.realpath(cwd).catch(() => null);
  return real !== null && !pathTrustDiffersForPlatform(sanitized, real) ? candidate : null;
}

/** `A9`（@58493-58497）：`git rev-parse --show-toplevel` → T9。 */
async function resolveRepoRootByToplevel(cwd: string): Promise<string | null> {
  const toplevel = await gitProbeOrNull(() =>
    runGit("git", ["rev-parse", "--show-toplevel"], { cwd, env: buildSafeGitEnv(undefined), timeout: PROBE_TIMEOUT_MS }),
  );
  if (toplevel === null || toplevel.exitCode !== 0) return null;
  return resolveSafeRepoRoot(toplevel.stdout.trim(), cwd);
}

/** `R9`（@58481-58491）：cwd → 仓库根。git-common-dir basename 为 .git 时取其 dirname；
 *  bare 仓库取 common-dir；否则 show-toplevel；全部经 T9 安全判定。 */
async function resolveRepositoryRoot(cwd: string): Promise<string | null> {
  const commonDir = await gitProbeOrNull(() =>
    runGit("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
      cwd,
      env: buildSafeGitEnv(undefined),
      timeout: PROBE_TIMEOUT_MS,
    }),
  );
  if (commonDir === null || commonDir.exitCode !== 0) return null;
  const commonDirPath = commonDir.stdout.trim();
  if (path.basename(commonDirPath) === ".git") {
    return (await resolveSafeRepoRoot(path.dirname(commonDirPath), cwd)) ?? (await resolveRepoRootByToplevel(cwd));
  }
  const bare = await gitProbeOrNull(() =>
    runGit("git", ["rev-parse", "--is-bare-repository"], { cwd, env: buildSafeGitEnv(undefined), timeout: PROBE_TIMEOUT_MS }),
  );
  if (bare === null) return null;
  if (bare.exitCode === 0 && bare.stdout.trim() === "true") {
    return (await resolveSafeRepoRoot(commonDirPath, cwd)) ?? (await resolveRepoRootByToplevel(cwd));
  }
  return resolveRepoRootByToplevel(cwd);
}

/* ------------------------------------------------------------------ */
/* 配置审计（原始 B6t/zRe/c0e/Z6/dR/l0e）                               */
/* ------------------------------------------------------------------ */

/** `B6t`（@58417-58429）：把 Pn 包装成 filterAudit 的 run 形态 —— 计时器先行，
 *  超时（时钟先到）再试一次，两次都超时返回 {code:-1, stdout:"", stderr:""}。 */
function auditedGitRun(run: (file: string, args: string[], options: RunGitOptions) => Promise<RunGitResult>): GitRunner {
  return async (args, { cwd, env, timeout }) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
      }, timeout);
      let result: RunGitResult;
      try {
        result = await run("git", args, { cwd, env, timeout });
      } finally {
        clearTimeout(timer);
      }
      if (!timedOut) return { code: result.exitCode, stdout: result.stdout, stderr: result.stderr };
    }
    return { code: -1, stdout: "", stderr: "" };
  };
}

/** `zRe`（@58431-58454）：worktree 创建前的 git 配置审计（c0e=auditFilters）。
 *  通过返回 -c 中和参数；失败按 reason 抛出（文案逐字；config_unreadable 依
 *  Z6=probeGitLayout 的结果区分 .git 形态异常与读取失败两种文案）。 */
async function auditGitConfigForWorktree(repoRoot: string): Promise<string[]> {
  const audit = await auditFilters(repoRoot, { run: auditedGitRun(runGit) });
  if (audit.ok) return audit.args;
  const note = `${capitalizeFirst(SETTINGS_NOTE)}.`;
  switch (audit.reason) {
    case "config_unreadable":
      throw Error(
        probeGitLayout(repoRoot) === null
          ? "This folder's .git is set up in a way that can't be safely checked: for example, it is a link, a file pointing to a folder that doesn't point back here, or a folder that uses another repository's data. Worktrees can't be created in a repository set up this way."
          : "Could not check this repository's git config for programs git would run while creating the worktree.",
      );
    case "conditional_include":
      throw Error(
        `This repository's git config has an includeIf setting, which can load other settings that cannot be checked for programs git would run. ${note}`,
      );
    case "filter_name_unrepresentable":
      throw Error(
        `This repository's git config defines a filter whose name contains "=" or a line break, so it cannot be turned off while the worktree is created. ${note}`,
      );
    case "unsafe_key":
      throw Error(
        `This repository's git config, or a file it includes, names a program Git LFS would run during checkout (a setting under lfs.customtransfer, lfs.extension, or one ending in standalonetransferagent). ${note}`,
      );
  }
}

/* ------------------------------------------------------------------ */
/* worktree 注册 vetting（原始 ERe/lA/hRe/b6t/v9/H6t + Ex/Ri/Pf/n2 等）   */
/* ------------------------------------------------------------------ */

/** `Ri`（@50364-50366）：去尾部斜杠（全空则原样）。 */
function trimTrailingSeparatorsLocal(p: string): string {
  const trimmed = p.replace(process.platform === "win32" ? /[\\/]+$/ : /\/+$/, "");
  return trimmed === "" ? p : trimmed;
}

/** `n2`（@351-353）+`Ant`（@346-348）+`mzt`（@50377）+`Pf`（@50379-50382）：
 *  绝对路径合法性 —— 无控制字符、绝对、无 `..` 段；win 需盘符/UNC 开头。 */
function hasDotSegmentForPlatform(p: string): boolean {
  return process.platform === "win32"
    ? hasTrailingDotOrSpaceSegment(p)
    : /(^|\/)\.{1,2}(\/|$)/.test(p);
}

function isWellFormedAbsolutePath(p: string): boolean {
  if (/\p{Cc}/u.test(p) || !path.isAbsolute(p) || hasDotSegmentForPlatform(p)) return false;
  return process.platform !== "win32" || /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(p);
}

/** `Gd`（@50333-50335）：ASCII 大小写折叠（ı→i、ſ→s）。 */
function caseFoldAscii(text: string): string {
  return text.toLowerCase().replace(/ı/g, "i").replace(/ſ/g, "s");
}

/** `fzt`（@50341-50343）：仅 windows/macos 折叠。 */
function foldCaseForPlatform(p: string): string {
  const platform = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux";
  return platform === "windows" || platform === "macos" ? caseFoldAscii(p) : p;
}

/** `Ex`（@50362-50364）：worktree 路径规范化（Ri + macos NFC + 平台折叠）。 */
function canonicalWorktreePath(p: string): string {
  const trimmed = trimTrailingSeparatorsLocal(p);
  return foldCaseForPlatform(process.platform === "darwin" ? trimmed.normalize("NFC") : trimmed);
}

/** `v9`（@57835-57837）：路径包含判定（词法）。 */
function isPathWithin(p: string, dir: string): boolean {
  return p === dir || p.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

/** `lA`（@57787-57789）：normalize + 去尾斜杠（根路径原样）。 */
function normalizeRepoPathForCompare(p: string): string {
  const normalized = path.normalize(p);
  return path.parse(normalized).root === normalized ? normalized : trimTrailingSeparatorsLocal(normalized);
}

/** `hRe`（@57791-57794）：realpath + 拼 gitDir 子路径（失败 refused）。 */
async function resolveGitDirOrRefuse(base: string, suffix: string): Promise<{ gitDir: string } | { refused: string }> {
  const resolved = await fsPromises.realpath(base).catch(() => null);
  return resolved === null ? { refused: `${base} could not be resolved` } : { gitDir: path.join(resolved, suffix) };
}

/** `b6t`（@57796-57806）：gitDir 是否落在 working tree 内（dev/ino 祖先链核对）。 */
async function classifyGitDirLocation(gitDir: string, workTree: string): Promise<"inside" | "elsewhere" | "unknown"> {
  if (isPathWithin(canonicalWorktreePath(gitDir), canonicalWorktreePath(workTree))) return "inside";
  const workTreeStat = await fsPromises.stat(workTree, { bigint: true }).catch(() => null);
  if (workTreeStat === null) return "unknown";
  for (let ancestor = gitDir; ; ancestor = path.dirname(ancestor)) {
    const ancestorStat = await fsPromises.lstat(ancestor, { bigint: true }).catch(() => null);
    if (ancestorStat === null) return "unknown";
    if (ancestorStat.dev === workTreeStat.dev && ancestorStat.ino === workTreeStat.ino) return "inside";
    if (path.dirname(ancestor) === ancestor) return "elsewhere";
  }
}

/** `ERe`（@57752-57767）：.git 链接的 gitDir 指向判定（refused = 不能安全打开；文案逐字）。 */
async function checkWorktreeGitDirLink(repoRoot: string, gitDir: string): Promise<{ gitDir: string } | { refused: string }> {
  const normalizedRoot = normalizeRepoPathForCompare(repoRoot);
  const normalizedGitDir = normalizeRepoPathForCompare(gitDir);
  if (normalizedGitDir === normalizedRoot) {
    const rootHasDotGit = await fsPromises.lstat(path.join(normalizedRoot, ".git")).then(
      () => true,
      (error) => !isEnoentError(error),
    );
    return rootHasDotGit
      ? {
          refused: `the repository's .git is a link to its own root, ${normalizedRoot}, which cannot be used as a git directory safely`,
        }
      : resolveGitDirOrRefuse(normalizedRoot, "");
  }
  if (normalizedGitDir === normalizeRepoPathForCompare(path.join(repoRoot, ".git"))) {
    return resolveGitDirOrRefuse(normalizedRoot, ".git");
  }
  const location = await classifyGitDirLocation(normalizedGitDir, normalizedRoot);
  return location === "elsewhere"
    ? { gitDir: normalizedGitDir }
    : {
        refused:
          location === "inside"
            ? `the repository's .git is a link to ${normalizedGitDir}, inside its own working tree, which cannot be opened safely`
            : `the repository's .git is a link to ${normalizedGitDir}, which could not be checked against the working tree`,
      };
}

/** `H6t`（@58456-58465）：vet worktree 注册（t9=vetWorktreeRegistrations + ERe 链接检查）。
 *  返回 null = 无法安全判定（skipped/refused）。
 *  [还原注] 还原版 VetOptions.run 声明要求 {code, stdout, stderr}，原实现仅回传
 *  {code, stdout}（@58459-58460）；此处多带 stderr 以对齐签名，消费侧不读它。 */
async function vetWorktreeState(
  repoRoot: string,
): Promise<{ gitDir: string; allEntriesReal: boolean; entries: number } | null> {
  const vetted = await vetWorktreeRegistrationsLocal(path.normalize(repoRoot));
  if ("skipped" in vetted) return null;
  const checked = await checkWorktreeGitDirLink(path.normalize(repoRoot), vetted.gitDir);
  return "refused" in checked
    ? null
    : {
        gitDir: checked.gitDir,
        allEntriesReal: vetted.refused.size === 0,
        entries: vetted.vetted.size + vetted.refused.size,
      };
}

/** t9 调用形态（@58457-58461：dotGitLink="vet"，run=Pn→{code, stdout}）。 */
async function vetWorktreeRegistrationsLocal(repoRoot: string) {
  return vetWorktreeRegistrations(repoRoot, {
    dotGitLink: "vet",
    run: (args, options) =>
      runGit("git", args, options as RunGitOptions).then((result) => ({
        code: result.exitCode,
        stdout: result.stdout,
        stderr: result.stderr,
      })),
  });
}

/* ------------------------------------------------------------------ */
/* 注册清理（原始 j6t/z6t）                                             */
/* ------------------------------------------------------------------ */

/** dropRegistrations 的入参形状（z6t @58474 回调）。 */
interface WorktreeDropRequest {
  repoRoot: string;
  gitDir: string;
  worktreePaths: string[];
}

/** `j6t`（@58467-58469）：dropRegistrations 缺省实现（POSIX 侧逐条删注册，逐字）。
 *  DRe 链已还原至 git/anchorFsRegistrationDrop.ts（anchorFs 注册删除子链）；
 *  每条路径以 Xn(raceWithTimeoutResolve, Su) 竞速，超时静默放弃
 *  （kept/dropped 结果仅经 fs→keptOutcome 以 warn 级日志收敛，不向调用方报错）。
 *  平台语义：QQe@135998 仅 win32 返回 CLI dropper，POSIX 落到本缺省 → DRe 链
 *  （macos 无 FFI 时走 M6t 的 O_NOFOLLOW_ANY 普通 fs 回退，见该文件头注）。 */
const defaultDropRegistrations = async ({ repoRoot, gitDir, worktreePaths }: WorktreeDropRequest): Promise<void> => {
  for (const worktreePath of worktreePaths) {
    await raceWithTimeoutResolve(dropWorktreeRegistration(gitDir, { worktreePath, repoSpelled: repoRoot }, { locked: "keep" }), LONG_GIT_TIMEOUT_MS);
  }
};

/** `z6t`（@58470-58476）：清理既有同名 worktree 注册 —— H6t vet（Xn=竞速 10min）后，
 *  allEntriesReal 时经 VRe 定位既有同名注册路径，交 dropRegistrations。 */
async function dropStaleSameNameWorktree(
  repoRoot: string,
  worktreePath: string,
  branchName: string,
  dropRegistrations: (input: WorktreeDropRequest) => Promise<void>,
): Promise<void> {
  const vetted = (await raceWithTimeoutResolve(vetWorktreeState(repoRoot), LONG_GIT_TIMEOUT_MS)) ?? null;
  if (vetted === null || vetted.entries === 0) return;
  const { gitDir } = vetted;
  const found = vetted.allEntriesReal
    ? await listWorktreePathForBranch(repoRoot, branchName, gitDir)
    : { kind: "none" as const };
  await dropRegistrations({
    repoRoot,
    gitDir,
    worktreePaths: found.kind === "path" && found.path !== worktreePath ? [worktreePath, found.path] : [worktreePath],
  });
}

/* ------------------------------------------------------------------ */
/* worktree list 探测与创建后验证（原始 VRe/W6t/Ewe/K6t/FL/q6t/Ls）       */
/* ------------------------------------------------------------------ */

/** `W6t`（@58572-58578）：git >= 2.36 才支持 porcelain -z 的可靠解析；版本读不到按支持处理。 */
async function isGitVersionAtLeast236(repoRoot: string): Promise<boolean> {
  const probe = await runGit("git", ["--version"], { cwd: repoRoot, env: buildSafeGitEnv(undefined), timeout: PROBE_TIMEOUT_MS });
  const match = /git version (\d+)\.(\d+)/.exec(probe.stdout);
  if (probe.exitCode !== 0 || match === null) return true;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major > 2 || (major === 2 && minor >= 36);
}

/** `VRe`（@58562-58571）：`git worktree list --porcelain -z`（可选 --git-dir）→
 *  Ewe=parseWorktreePorcelain 定位 branchRef 对应的 worktree 路径。 */
type WorktreeListProbe =
  | { kind: "unreadable" }
  | { kind: "unsupported" }
  | { kind: "none" }
  | { kind: "path"; path: string };

async function listWorktreePathForBranch(repoRoot: string, branchRef: string, gitDir?: string): Promise<WorktreeListProbe> {
  const probe = await runGit(
    "git",
    [...(gitDir !== undefined ? ["--git-dir", gitDir] : []), "worktree", "list", "--porcelain", "-z"],
    { cwd: repoRoot, env: buildSafeGitEnv(undefined), timeout: PROBE_TIMEOUT_MS },
  );
  if (probe.exitCode !== 0) {
    return (await isGitVersionAtLeast236(repoRoot)) ? { kind: "unreadable" } : { kind: "unsupported" };
  }
  const found = parseWorktreePorcelain(probe.stdout, branchRef);
  return found === null ? { kind: "none" } : { kind: "path", path: found };
}

/** `Q5t`（@57354-57358）：Windows 盘符大小写变体。 */
function caseVariantsOf(dirPath: string): string[] {
  return /^[A-Za-z]:/.test(dirPath)
    ? [dirPath.replace(/^[a-z]/, (c) => c.toUpperCase()), dirPath.replace(/^[A-Z]/, (c) => c.toLowerCase())]
    : [dirPath];
}

/** `Swe`（@50369-50372）：Ri + macos NFC。 */
function nfcTrimPath(p: string): string {
  const trimmed = trimTrailingSeparatorsLocal(p);
  return process.platform === "darwin" ? trimmed.normalize("NFC") : trimmed;
}

/** `rD`（@50366-50368）：规范化后与候选之一相等。 */
function matchesWorktreePathAny(p: string, candidates: string[]): boolean {
  const normalized = nfcTrimPath(p);
  return candidates.some((candidate) => nfcTrimPath(path.normalize(candidate)) === normalized);
}

/** `f0e`（@57342-57352）：路径是否为本扩展管理的 worktree（.claude/worktrees 下、
 *  目录名合法、锚点目录齐备）。 */
async function isManagedWorktreePath(candidate: string, roots: string[]): Promise<boolean> {
  const normalized = path.normalize(candidate);
  if (!isWellFormedAbsolutePath(candidate) || /[\\/]$/.test(normalized)) return false;
  const base = path.basename(normalized);
  if (!isValidWorktreeName(base)) return false;
  const owner = roots.find((root) =>
    matchesWorktreePathAny(normalized, caseVariantsOf(root).map((variant) => path.join(worktreesDir(variant), base))),
  );
  if (owner === undefined) return false;
  for (const dir of [path.join(owner, ".claude"), worktreesDir(owner), path.join(worktreesDir(owner), base)]) {
    if ((await fsPromises.lstat(dir).catch(() => null))?.isDirectory() !== true) return false;
  }
  return true;
}

/** `Wf`（@58344-58347）：路径折叠配置（win/darwin 折叠大小写；darwin 再折 NFC）。 */
const PATH_FOLD_OPTIONS = {
  foldCase: process.platform === "win32" || process.platform === "darwin",
  foldUnicode: process.platform === "darwin",
} as const;

/** `Gf`（@58340-58343）：按 Wf 折叠路径用于比较。 */
function foldPathForCompare(p: string, options: { foldCase: boolean; foldUnicode: boolean }): string {
  const normalized = options.foldUnicode ? p.normalize("NFC") : p;
  return options.foldCase ? caseFoldAscii(normalized) : normalized;
}

/** `FL`（@58611-58615）：创建后验证失败的统一抛错（后缀文案逐字）。 */
function throwUnverifiedWorktree(message: string): never {
  throw new WorktreeError(
    `${message} Nothing was deleted. Use another name for this worktree. Before deleting any folder named above, check whether it is a link and, if it is not, what it holds, because it may be another worktree. Also check any folder a redirect could have reached, such as .git/hooks, where a file placed there runs on the next git command.`,
  );
}

/** `K6t`（@58579-58610）：创建后验证 —— realpath 链与 git 的 worktree 注册一致
 *  （注册路径须为本扩展管理的 worktree；unsupported 视为已确认），否则抛 FL（逐字）。 */
async function verifyCreatedWorktree(repoRoot: string, worktreePath: string, branchName: string): Promise<void> {
  const registration = await listWorktreePathForBranch(repoRoot, branchName);
  const anchors = [repoRoot, await fsPromises.realpath(repoRoot).catch(() => null)].filter(
    (p): p is string => p !== null,
  );
  const state =
    registration.kind === "path" && !(await isManagedWorktreePath(registration.path, anchors))
      ? ({ kind: "withheld" } as const)
      : registration;
  const registeredPath = state.kind === "path" ? state.path : null;
  const registeredReal = registeredPath === null ? null : await fsPromises.realpath(registeredPath).catch(() => null);
  const redacted = redactPathForDisplay(worktreePath);
  let worktreeReal: string;
  let repoReal: string;
  try {
    [worktreeReal, repoReal] = await Promise.all([fsPromises.realpath(worktreePath), fsPromises.realpath(repoRoot)]);
  } catch {
    return throwUnverifiedWorktree(
      `Cannot create worktree: ${redacted} could not be checked after git created it, so git may have written the worktree through a link that has since changed.`,
    );
  }
  const expectedDir = path.join(worktreesDir(repoReal), path.basename(worktreePath));
  const expectedKey = foldPathForCompare(expectedDir, PATH_FOLD_OPTIONS);
  const confirmed =
    state.kind === "unsupported" ? true : registeredReal !== null && foldPathForCompare(registeredReal, PATH_FOLD_OPTIONS) === expectedKey;
  if (foldPathForCompare(worktreeReal, PATH_FOLD_OPTIONS) !== expectedKey) {
    return throwUnverifiedWorktree(
      `Cannot create worktree: ${redacted} leads through a link to ${describeWorktreePath(worktreeReal, repoReal)}, so git may have written the worktree there.`,
    );
  }
  if (!confirmed) {
    return state.kind === "unreadable"
      ? throwUnverifiedWorktree(
          `Cannot create worktree: git's worktree list could not be read, so the new worktree at ${redacted} could not be confirmed.`,
        )
      : throwUnverifiedWorktree(
          `Cannot create worktree: git's worktree list does not confirm that ${redacted} holds the branch ${branchName}, so where git wrote the worktree is not known.`,
        );
  }
}

/** `Ls`（@856-862）：ref/分支名合法性。 */
function isValidRefName(name: string): boolean {
  if (!name || name.startsWith("-") || name.startsWith("/")) return false;
  if (name.includes("..")) return false;
  if (name.split("/").some((segment) => segment === "." || segment === "")) return false;
  return /^[a-zA-Z0-9/._+@-]+$/.test(name);
}

/** `q6t`（@58616-58635）：默认分支探测 —— origin/HEAD → main/master rev-parse 回落 → "main"。
 *  [还原注] worktreeCreate.defaultBranch 为同源简化版（缺前缀校验与 main/master 回落），
 *  此处按 bundle 逐字还原。 */
async function probeDefaultBranch(repoRoot: string): Promise<string> {
  const head = await runGit("git", ["symbolic-ref", "refs/remotes/origin/HEAD"], {
    cwd: repoRoot,
    env: buildSafeGitEnv(undefined),
    timeout: PROBE_TIMEOUT_MS,
  });
  if (head.exitCode === 0) {
    const ref = head.stdout.trim();
    const prefix = "refs/remotes/origin/";
    if (ref.startsWith(prefix) && isValidRefName(ref.slice(prefix.length))) return ref.slice(prefix.length);
  }
  for (const branch of ["main", "master"]) {
    const probe = await runGit("git", ["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${branch}`], {
      cwd: repoRoot,
      env: buildSafeGitEnv(undefined),
      timeout: PROBE_TIMEOUT_MS,
    });
    if (probe.exitCode === 0) return branch;
  }
  return "main";
}

/* ------------------------------------------------------------------ */
/* 创建管线与入口（原始 p0e/KRe/qRe/V6t/YRe）                            */
/* ------------------------------------------------------------------ */

/** `p0e`（@57318-57326）：分支被既有 worktree 占用的 fatal 前缀匹配（4 种形态逐字）。 */
function isAlreadyUsedError(stderr: string, branchName: string): boolean {
  const lines = stderr.split(/[\r\n]/);
  return [
    `fatal: '${branchName}' is already used by worktree at `,
    `fatal: '${branchName}' is already checked out at `,
    `fatal: cannot force update the branch '${branchName}' used by worktree at `,
    `fatal: cannot force update the branch '${branchName}' checked out at `,
  ].some((prefix) => lines.some((line) => line.startsWith(prefix)));
}

/** `UL`（@58409-58412）：worktree 路径的 symlink 安全校验（h0e+d0e），失败抛 cA。 */
async function checkWorktreePathSafety(repoRoot: string, worktreePath: string): Promise<void> {
  const result = await checkSymlinkSafety(worktreeAnchor(repoRoot), worktreePath);
  if (!result.ok) throw new WorktreeError(result.message!);
}

/** `KRe`（@58520-58555）：worktree 创建管线主体（逐字）。
 *  dropRegistrations 缺省 = j6t（@58467；DRe 链见 git/anchorFsRegistrationDrop.ts）。 */
async function createWorktreePipeline(
  repoRoot: string,
  name: string,
  { dropRegistrations = defaultDropRegistrations }: { dropRegistrations?: (input: WorktreeDropRequest) => Promise<void> } = {},
): Promise<string> {
  validateWorktreeNameOrThrow(name);
  const worktreePath = path.join(worktreesDir(repoRoot), name);
  const branchName = `worktree-${name}`;
  await checkWorktreePathSafety(repoRoot, worktreePath);
  const existing = await gitProbeOrNull(() =>
    runGit("git", ["rev-parse", "--show-toplevel"], { cwd: worktreePath, env: buildSafeGitEnv(undefined), timeout: PROBE_TIMEOUT_MS }),
  );
  if (existing !== null && existing.exitCode === 0 && path.resolve(existing.stdout.trim()) === path.resolve(worktreePath)) {
    await checkWorktreePathSafety(repoRoot, worktreePath);
    return worktreePath;
  }
  if (existing === null || existing.exitCode === -1) {
    throw Error(`Timed out checking for an existing worktree at ${redactPathForDisplay(worktreePath)}`);
  }
  await checkWorktreePathSafety(repoRoot, worktreePath);
  await fsPromises.mkdir(worktreesDir(repoRoot), { recursive: true });
  await auditGitConfigForWorktree(repoRoot);
  const defaultBranch = await probeDefaultBranch(repoRoot);
  const credentialEnv = buildCredentialSafeEnv();
  const fetchEnv = await sanitizeSshEnvForWindows(
    credentialEnv,
    async (args) =>
      (await gitProbeOrNull(() => runGit("git", args, { cwd: repoRoot, env: credentialEnv, timeout: PROBE_TIMEOUT_MS }))) ?? {
        exitCode: -1,
        stdout: "",
      },
  );
  const fetchRef =
    (
      await runGit("git", [...ALTERNATE_REFS_CONFIG_ARGS, "fetch", GIT_UPLOAD_PACK_ARG, "origin", defaultBranch], {
        cwd: repoRoot,
        env: fetchEnv,
        timeout: LONG_GIT_TIMEOUT_MS,
      })
    ).exitCode === 0
      ? `origin/${defaultBranch}`
      : "HEAD";
  await dropStaleSameNameWorktree(repoRoot, worktreePath, branchName, dropRegistrations);
  await runGit("git", ["branch", "-D", branchName], { cwd: repoRoot, env: buildSafeGitEnv(undefined), timeout: LONG_GIT_TIMEOUT_MS });
  const configArgs = await auditGitConfigForWorktree(repoRoot);
  await checkWorktreePathSafety(repoRoot, worktreePath);
  const added = await runGit(
    "git",
    [...configArgs, "worktree", "add", "-b", branchName, worktreePath, fetchRef],
    {
      cwd: repoRoot,
      env: { ...buildSafeGitEnv(undefined), LC_ALL: "C" },
      timeout: LONG_GIT_TIMEOUT_MS,
    },
  );
  if (added.exitCode !== 0) {
    if (isAlreadyUsedError(added.stderr, branchName)) {
      throw new WorktreeError(
        `Cannot create worktree: the branch ${branchName} is already checked out elsewhere in this repository. Use another name for this worktree.`,
      );
    }
    throw Error(withHiddenCharGuard(cleanProgressOutput(added.stderr), "git worktree add failed; its error") || "git worktree add failed");
  }
  await verifyCreatedWorktree(repoRoot, worktreePath, branchName);
  return worktreePath;
}

/** `qRe`（@58557-58561）：创建失败 → 用户可读文案（cA 保留原文，其余加前缀并脱敏）。 */
function creationFailureMessage(error: unknown): string {
  if (error instanceof WorktreeError) return error.message;
  const text = error instanceof Error ? error.message : String(error);
  return `Failed to create worktree: ${withHiddenCharGuard(text, "its error")}`;
}

/** `V6t`（@58636）：主编辑器打开前暂存 worktree 路径的 globalState 键。 */
const PENDING_PRIMARY_EDITOR_PATH_KEY = "pendingPrimaryEditorPath";

/** YRe 的 context 形状（channelDeps.ExtensionContextLike.globalState 的结构子集）。 */
export interface WorktreeServiceContextLike {
  globalState: { update(key: string, value: unknown): Thenable<void> };
}

/** `YRe`（@58637-58647）：创建 + 打开新窗口（逐字）。
 *  成功路径：globalState.update("pendingPrimaryEditorPath", path) →
 *  executeCommand("vscode.openFolder", Uri.file(path), { forceNewWindow: true })；
 *  创建失败经 qRe 文案化；打开失败抛 `Created the worktree but could not open it: ...`。 */
async function createWorktreeAndOpen(
  context: WorktreeServiceContextLike,
  repoRoot: string,
  name: string,
  dropRegistrations: (input: WorktreeDropRequest) => Promise<void>,
): Promise<void> {
  let worktreePath: string;
  try {
    worktreePath = await createWorktreePipeline(repoRoot, name, { dropRegistrations });
  } catch (error) {
    throw Error(creationFailureMessage(error));
  }
  try {
    await context.globalState.update(PENDING_PRIMARY_EDITOR_PATH_KEY, worktreePath);
    await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(worktreePath), { forceNewWindow: true });
  } catch (error) {
    throw Error(`Created the worktree but could not open it: ${withHiddenCharGuard(errorToString(error), "its error")}`);
  }
}

/* ------------------------------------------------------------------ */
/* 服务入口（原始 createWorktree @137109-137117 的三段拆分）              */
/* ------------------------------------------------------------------ */

/** WorktreeServiceLike（controller/channelDeps.ts:436）的实现。
 *  原始符号：k9/R9/createWorktree（e=name；t=R9(this.cwd)；QQe(() => vB(...), logger)）。 */
export class WorktreeService {
  /** `k9`（@58477）：名称校验，非法抛 `Invalid worktree name: <提示>`。 */
  validateName(name: string): void {
    validateWorktreeNameOrThrow(name);
  }

  /** `R9`（@58481）：cwd → 仓库根；不可判定返回 null（调用方抛 "Not inside a git repository"）。 */
  resolveRepository(cwd: string): Promise<unknown | undefined> {
    return resolveRepositoryRoot(cwd);
  }

  /** `createWorktree`（@137109-137117 的 YRe 段，@58637-58647）：
   *  binaryFactory → dropRegistrations（QQe @135996，win32 才有；缺省落 j6t 注记错误）。 */
  async createWorktree(
    context: WorktreeServiceContextLike,
    repository: unknown,
    name: string,
    binaryFactory: () => ClaudeBinaryResolution,
    logger: HostLogger,
  ): Promise<void> {
    const repoRoot = repository as string;
    const dropRegistrations = worktreeRegistrationDropperFor(() => {
      const resolution = binaryFactory();
      const { command, args } = buildCliCommand(resolution);
      const binaryInfo: ClaudeBinaryInfo = {
        command,
        args,
        env: resolution.env,
        pathToClaudeCodeExecutable: resolution.pathToClaudeCodeExecutable,
      };
      // 原版 Dgr 在调用 rs 前经 Ui(s)（@115066）剥 CLAUDECODE/CLAUDE_CODE_CHILD_SESSION/
      // TRACEPARENT/TRACESTATE；还原版 makeWorktreeRegistrationDropper 未做，在此补偿。
      return stripNestedSessionEnv(binaryInfo);
    }, logger);
    await createWorktreeAndOpen(context, repoRoot, name, dropRegistrations ?? defaultDropRegistrations);
  }
}
