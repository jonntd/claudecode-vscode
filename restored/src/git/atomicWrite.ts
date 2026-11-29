/**
 * 原子文件写层：临时文件 + rename 发布、win32 EPERM 重试、快照恢复、独占创建、硬链接拒写闸门。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 25252-25254   jve 模块 init（Fe/Ar 装载，[还原省略]）
 *   - 25256-25268   zve/vjt/Gve → 硬链接拒写闸门（Ejt 常量 false，分级开关）
 *   - 25267-25268   Wve 模块 init（Qo 装载，[还原省略]）
 *   - 25270-25274   Vve → shouldRefuseHardLinkWrite（{served:false} 组合）
 *   - 25273-25280   Yve/wjt → 硬链接拒写文案 + EMLINK 错误（TelemetrySafeError）
 *   - 25282-25288   Cjt/Tjt → 临时兄弟名（.tmp.<hex8>）+ win32 EPERM/EBUSY/EACCES 重试判定
 *   - 25290-29295   Rjt → isZeroModeFile（owner 写位为 0 → 只读）
 *   - 25297-25312   Bb/M5 → renameWithRetry / renameFileWithRetry（win32 逐次退避重试）
 *   - 25314-25347   Jve/Pjt/Ijt → 目标形态校验 + 读快照（O_NOFOLLOW、64MiB 上限、mode 低 12 位）
 *   - 25349-25368   Djt → restoreTargetSnapshot（快照回写）
 *   - 25370-25380   KI/qI → 写失败注记（preservedTmp/targetOutcome）+ 可忽略 errno 集
 *   - 25382-25417   Ljt/Njt → stagingDir 校验（O_DIRECTORY|O_NOFOLLOW 打开、他人目录回退）
 *   - 25411-25439   Mjt/Ujt/Qve → win32 临时名占用检查 + 独占创建重试（EEXIST ≤3 次）
 *   - 25441-25455   Fjt/$jt → 独占写（flag "wx"）/独占打开（O_EXCL）
 *   - 25457-25458   px → writeFileAtomicWithMode
 *   - 25460-25601   F5 → atomicWriteFile（主入口：staging/独占暂存 → rename 发布 → 就地回退）
 *   - 25603-25616   常量区（qve/Gn/jr/VI/L5/N5/Zve/Xve/xjt/Ajt/LHr/kjt/Ojt/U5/D5/Kve）+ jd 模块 init
 *
 * 区间外跳过：25617+ 为其他模块（Uwe=remote_cowork 常量、$we=gate 值表、Bwe init、Hwe=会话上下文类），
 * 与原子写无关；25230-25251 为 execFileNoThrow 模块 init 尾部（见 execGit.ts）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Ejt  → HARD_LINK_REFUSAL_GATE      zve  → isHardLinkRefusalGateEnabled
 *   vjt  → isHardLinkRefusalAllowed     Gve  → resolveHardLinkRefusal
 *   Vve  → shouldRefuseHardLinkWrite    Yve  → buildHardLinkErrorMessage
 *   wjt  → createHardLinkRefusalError   Cjt  → makeTempSiblingName
 *   Tjt  → isWin32PermRetryCandidate    Rjt  → isZeroModeFile
 *   Bb   → renameWithRetry              M5   → renameFileWithRetry
 *   Jve  → canOpenTargetDirectly        Pjt  → checkTargetFileKind
 *   Ijt  → readTargetSnapshot           Djt  → restoreTargetSnapshot
 *   KI   → annotateWriteError           qI   → isIgnorableFsError
 *   Ljt  → resolveStagingPath           Njt  → isForeignOwnerDirectory
 *   Mjt  → checkWin32TempExists         Ujt  → createExclusiveExistsError
 *   Qve  → exclusiveCreateWithRetry     Fjt  → exclusiveWriteFile
 *   $jt  → exclusiveOpenFile            px   → writeFileAtomicWithMode
 *   F5   → atomicWriteFile              L5   → STAGING_DIR_NAME（".cc-writes"）
 *   N5   → RENAME_FALLBACK_ERRNOS       Zve  → WIN32_PERM_RETRY_ERRNOS
 *   Xve  → WIN32_PERM_MAX_RETRIES（4）  xjt  → RENAME_RETRY_DELAY_MS（50）
 *   Ajt  → RENAME_RETRY_DELAYS          kjt  → OWNER_WRITE_MODE_MASK（128 = 0o200）
 *   Ojt  → SNAPSHOT_MAX_BYTES（67108864） U5 → O_NONBLOCK_FLAG
 *   D5   → PublishRefusedError          Kve  → EXCLUSIVE_CREATE_MAX_ATTEMPTS（3）
 *   qve  → crypto   Gn → fs   jr → fsp   VI → path   Jo → TelemetrySafeError
 *   ge   → getErrorCodeFromUnknown（src/core/pathSafety）   wr → delayWithAbort（src/core/abortUtils）
 *   We   →（本区间未用到）                  LHr →（[还原省略]，见下）
 *
 * 已知说明：任务提示中的 `jd`/`lu` 在本区间分别为「原子写模块名」与「execFileNoThrow 模块名」，
 * 并非 proper-lockfile（proper-lockfile 的模块名为 Ebe，见 bundle 22660-22684），本层未使用 proper-lockfile。
 */

import * as crypto from "crypto";
import * as fs from "fs";
import * as fsp from "fs/promises";
import type { FileHandle } from "fs/promises";
import * as path from "path";

import { delayWithAbort } from "../core/abortUtils";
import { getErrorCodeFromUnknown } from "../core/pathSafety";
import { TelemetrySafeError } from "../core/telemetrySafeError";

/* ------------------------------------------------------------------ */
/* 常量（bundle 25603-25616）                                           */
/* ------------------------------------------------------------------ */

/** L5 → STAGING_DIR_NAME：stagingDir 布局下临时文件所在的兄弟目录名（调用方拼入，bundle 52519）。 */
export const STAGING_DIR_NAME = ".cc-writes";

/** N5 → RENAME_FALLBACK_ERRNOS：rename 失败可回退为就地写的 errno 集。 */
const RENAME_FALLBACK_ERRNOS = new Set(["EXDEV", "EPERM", "EEXIST", "EBUSY"]);

/** Zve → WIN32_PERM_RETRY_ERRNOS：win32 下可退避重试的 errno 集。 */
const WIN32_PERM_RETRY_ERRNOS = new Set(["EPERM", "EBUSY", "EACCES"]);

/** Xve → WIN32_PERM_MAX_RETRIES：win32 重试上限（重试次数为 Xve-1 = 3）。 */
const WIN32_PERM_MAX_RETRIES = 4;

/** xjt → RENAME_RETRY_DELAY_MS。 */
const RENAME_RETRY_DELAY_MS = 50;

/** Ajt → RENAME_RETRY_DELAYS：每次重试固定 50ms。 */
const RENAME_RETRY_DELAYS: number[] = Array.from({ length: WIN32_PERM_MAX_RETRIES - 1 }, () => RENAME_RETRY_DELAY_MS);

/** kjt → OWNER_WRITE_MODE_MASK：owner 写位（0o200），用于只读目标判定。 */
const OWNER_WRITE_MODE_MASK = 128;

/** Ojt → SNAPSHOT_MAX_BYTES：快照可恢复的大小上限（64MiB）。 */
const SNAPSHOT_MAX_BYTES = 67108864;

/** U5 → O_NONBLOCK_FLAG：非 win32 追加 O_NONBLOCK，win32 为 0。 */
const O_NONBLOCK_FLAG = process.platform === "win32" ? 0 : fs.constants.O_NONBLOCK;

/** Kve → EXCLUSIVE_CREATE_MAX_ATTEMPTS：独占创建的总尝试次数。 */
const EXCLUSIVE_CREATE_MAX_ATTEMPTS = 3;

// [还原省略] LHr（bundle 25610）：`new Int32Array(new SharedArrayBuffer(4))`，本区间内无消费者，省略。

/* ------------------------------------------------------------------ */
/* 硬链接拒写闸门（bundle 25256-25280）                                 */
/* ------------------------------------------------------------------ */

/** Ejt → HARD_LINK_REFUSAL_GATE：分级开关（原 bundle 模块级 var，初值 false，无其他赋值点）。 */
let HARD_LINK_REFUSAL_GATE = false;

/** zve → isHardLinkRefusalGateEnabled。 */
function isHardLinkRefusalGateEnabled(): boolean {
  return HARD_LINK_REFUSAL_GATE;
}

/** vjt → isHardLinkRefusalAllowed：非 served 环境的放行判定（恒 false）。 */
function isHardLinkRefusalAllowed(): boolean {
  return false;
}

/** Gve → resolveHardLinkRefusal：闸门关闭 → 不拒；served 环境 → 不拒；其余看放行判定。 */
function resolveHardLinkRefusal({ served }: { served: boolean }): boolean {
  if (!isHardLinkRefusalGateEnabled()) return false;
  return served ? false : isHardLinkRefusalAllowed();
}

/** Vve → shouldRefuseHardLinkWrite：F5 就地写入分支的组合入口。 */
function shouldRefuseHardLinkWrite(): boolean {
  return resolveHardLinkRefusal({ served: false });
}

/** Yve → buildHardLinkErrorMessage：硬链接目标就地写改写的拒因文案（逐字一致）。 */
function buildHardLinkErrorMessage(file: string, linkCount: number): string {
  return `Could not rewrite ${file} in place: this file has other names on disk (it is hard-linked, ${linkCount} names in all), and writing it in place would change the file under every one of those names. Remove the extra links, then try again.`;
}

/** wjt → createHardLinkRefusalError：EMLINK 错误（TelemetrySafeError 载体）。 */
function createHardLinkRefusalError(file: string, linkCount: number): Error {
  return Object.assign(
    new TelemetrySafeError(
      buildHardLinkErrorMessage(file, linkCount),
      "in-place write refused: the target has other names (a hard link)",
    ),
    { code: "EMLINK", path: file },
  );
}

/* ------------------------------------------------------------------ */
/* 重试原语（bundle 25282-25312）                                       */
/* ------------------------------------------------------------------ */

/** Cjt → makeTempSiblingName：目标同目录的 `<name>.tmp.<hex8>` 兄弟名。 */
function makeTempSiblingName(target: string): string {
  return `${target}.tmp.${crypto.randomBytes(4).toString("hex")}`;
}

/** Tjt → isWin32PermRetryCandidate：win32 且 errno 可重试且未达上限（默认 Xve-1 次）。 */
function isWin32PermRetryCandidate(error: unknown, attempt: number, maxAttempts: number = WIN32_PERM_MAX_RETRIES - 1): boolean {
  if (process.platform !== "win32") return false;
  const code = getErrorCodeFromUnknown(error);
  return code !== undefined && WIN32_PERM_RETRY_ERRNOS.has(code) && attempt < maxAttempts;
}

/** Rjt → isZeroModeFile：lstat 后 owner 写位为 0（只读）判定；打开失败视为否。 */
async function isZeroModeFile(target: string): Promise<boolean> {
  try {
    return ((await fsp.lstat(target)).mode & OWNER_WRITE_MODE_MASK) === 0;
  } catch {
    return false;
  }
}

/**
 * Bb → renameWithRetry：执行操作；win32 下 EPERM/EBUSY/EACCES 逐次退避重试。
 * 首次失败且目标只读（owner 写位为 0）时立即抛出，不重试；返回是否发生过重试。
 */
export async function renameWithRetry(
  operation: () => Promise<unknown>,
  targetPath: string | undefined,
  delays: number[] = RENAME_RETRY_DELAYS,
): Promise<boolean> {
  let retried = false;
  for (let attempt = 0; ; attempt++)
    try {
      await operation();
      return retried;
    } catch (error) {
      if (isWin32PermRetryCandidate(error, attempt, delays.length)) {
        if (attempt === 0 && targetPath !== undefined && (await isZeroModeFile(targetPath))) throw error;
        retried = true;
        await delayWithAbort(delays[attempt]);
        continue;
      }
      throw error;
    }
}

/** M5 → renameFileWithRetry：带重试的 rename（默认 fs/promises.rename）。 */
export function renameFileWithRetry(
  from: string,
  to: string,
  renameFn: (from: string, to: string) => Promise<void> = fsp.rename,
): Promise<boolean> {
  return renameWithRetry(() => renameFn(from, to), to);
}

/* ------------------------------------------------------------------ */
/* 目标形态校验与快照（bundle 25314-25380）                              */
/* ------------------------------------------------------------------ */

type TargetFileKindCheck = { kind: "pass" } | { kind: "refuse" } | { kind: "failed"; error: unknown };

/** Pjt → checkTargetFileKind：非 win32 直接放行；win32 lstat 校验常规文件（ENOENT 按 allowMissing）。 */
async function checkTargetFileKind(target: string, allowMissing: boolean, platform: NodeJS.Platform = process.platform): Promise<TargetFileKindCheck> {
  if (platform !== "win32") return { kind: "pass" };
  try {
    return { kind: (await fsp.lstat(target)).isFile() ? "pass" : "refuse" };
  } catch (error) {
    if (getErrorCodeFromUnknown(error) === "ENOENT") return { kind: allowMissing ? "pass" : "refuse" };
    return { kind: "failed", error };
  }
}

/** Jve → canOpenTargetDirectly：checkTargetFileKind 的布尔组合（kind === "pass"）。 */
async function canOpenTargetDirectly(target: string, allowMissing: boolean, platform: NodeJS.Platform = process.platform): Promise<boolean> {
  return (await checkTargetFileKind(target, allowMissing, platform)).kind === "pass";
}

type TargetSnapshot = { kind: "unavailable" } | { kind: "absent" } | { kind: "snapshot"; bytes: Uint8Array; mode: number };

/**
 * Ijt → readTargetSnapshot：读目标当前内容做快照（O_NOFOLLOW + O_NONBLOCK；
 * 仅常规文件、≤64MiB；mode 取低 12 位）。win32 不加 O_NOFOLLOW。
 */
async function readTargetSnapshot(target: string, followSymlinks = false): Promise<TargetSnapshot> {
  if (!followSymlinks && !(await canOpenTargetDirectly(target, true))) return { kind: "unavailable" };
  let handle: FileHandle;
  try {
    handle = await fsp.open(
      target,
      process.platform === "win32"
        ? fs.constants.O_RDONLY
        : fs.constants.O_RDONLY | (followSymlinks ? 0 : fs.constants.O_NOFOLLOW) | O_NONBLOCK_FLAG,
    );
  } catch (error) {
    return getErrorCodeFromUnknown(error) === "ENOENT" ? { kind: "absent" } : { kind: "unavailable" };
  }
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > SNAPSHOT_MAX_BYTES) return { kind: "unavailable" };
    return { kind: "snapshot", bytes: new Uint8Array(await handle.readFile()), mode: stat.mode & 4095 };
  } catch {
    return { kind: "unavailable" };
  } finally {
    await handle.close().catch(() => {});
  }
}

/**
 * Djt → restoreTargetSnapshot：把快照回写进目标（O_WRONLY|O_CREAT|O_TRUNC[|O_NOFOLLOW|O_NONBLOCK]，
 * win32 用 "w"），写完按快照 mode chmod；任一步失败视为恢复失败。
 */
async function restoreTargetSnapshot(target: string, snapshot: { bytes: Uint8Array; mode: number }, followSymlinks = false): Promise<boolean> {
  if (!followSymlinks && !(await canOpenTargetDirectly(target, true))) return false;
  let handle: FileHandle;
  try {
    handle = await fsp.open(
      target,
      process.platform === "win32"
        ? "w"
        : fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC | (followSymlinks ? 0 : fs.constants.O_NOFOLLOW) | O_NONBLOCK_FLAG,
      snapshot.mode,
    );
  } catch {
    return false;
  }
  try {
    if (!(await handle.stat()).isFile()) {
      await handle.close().catch(() => {});
      return false;
    }
    await handle.writeFile(snapshot.bytes);
    await handle.chmod(snapshot.mode).catch(() => {});
    await handle.close();
    return true;
  } catch {
    await handle.close().catch(() => {});
    return false;
  }
}

/** 就地写失败后目标的结局（targetOutcome 注记）。 */
type TargetOutcome = "restored" | "removed" | "partial" | "untouched";

/**
 * KI → annotateWriteError：就地写失败时给错误追加人类可读尾注与 preservedTmp/targetOutcome 字段；
 * 非 Error 或注记失败静默吞掉，原对象返回。
 */
function annotateWriteError(error: unknown, preservedTmp: string | undefined, targetOutcome: TargetOutcome): unknown {
  try {
    if (error instanceof Error) {
      error.message = `${error.message}; ${preservedTmp !== undefined ? `new contents preserved at ${preservedTmp}; ` : ""}${
        targetOutcome === "restored"
          ? "original target restored"
          : targetOutcome === "removed"
            ? "partial target removed"
            : targetOutcome === "untouched"
              ? "target untouched"
              : "target left partial — treat contents as torn"
      }`;
      Object.assign(error, { ...(preservedTmp !== undefined && { preservedTmp }), targetOutcome });
    }
  } catch {}
  return error;
}

/** qI → isIgnorableFsError：fsync/chmod 等不支持类失败可忽略的 errno 集。 */
function isIgnorableFsError(error: unknown): boolean {
  const code = getErrorCodeFromUnknown(error);
  return code === "EINVAL" || code === "ENOTSUP" || code === "EPERM" || code === "ENOSYS";
}

/* ------------------------------------------------------------------ */
/* stagingDir 解析与独占创建（bundle 25382-25455）                       */
/* ------------------------------------------------------------------ */

/** Njt → isForeignOwnerDirectory：staging 目录属主不是当前 uid（无法核实则视为否）。 */
async function isForeignOwnerDirectory(stagingDir: string): Promise<boolean> {
  const uid = process.getuid?.();
  if (uid === undefined) return false;
  try {
    return (await fsp.lstat(stagingDir)).uid !== uid;
  } catch {
    return false;
  }
}

/**
 * Ljt → resolveStagingPath：stagingDir 可用（O_RDONLY|O_DIRECTORY|O_NOFOLLOW 打开成功）时
 * 返回 stagingDir/<basename(target)>；目录缺失/成环/非目录或属主为他人时回退目标原目录；
 * EACCES/EPERM 且目录属主为当前用户时抛出原错误。
 */
async function resolveStagingPath(target: string, stagingDir: string | undefined): Promise<string> {
  if (stagingDir === undefined || process.platform === "win32") return target;
  try {
    await (await fsp.open(stagingDir, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW)).close();
  } catch (error) {
    switch (getErrorCodeFromUnknown(error)) {
      case "ENOENT":
      case "ELOOP":
      case "ENOTDIR":
        return target;
      case "EACCES":
      case "EPERM":
        if (await isForeignOwnerDirectory(stagingDir)) return target;
        throw error;
      default:
        throw error;
    }
  }
  return path.join(stagingDir, path.basename(target));
}

/** Mjt → checkWin32TempExists：win32 下 lstat 检查临时名是否已被占用（其他平台恒 false）。 */
async function checkWin32TempExists(tempPath: string, platform: NodeJS.Platform): Promise<boolean | { cause: unknown }> {
  if (platform !== "win32") return false;
  try {
    await fsp.lstat(tempPath);
    return true;
  } catch (error) {
    return getErrorCodeFromUnknown(error) === "ENOENT" ? false : { cause: error };
  }
}

/** Ujt → createExclusiveExistsError：独占创建重试耗尽的 EEXIST 错误。 */
function createExclusiveExistsError(tempPath: string, cause: boolean | { cause: unknown }): Error {
  return Object.assign(Error("EEXIST: name already taken (exclusive create)", typeof cause === "object" ? { cause: cause.cause } : undefined), {
    code: "EEXIST",
    syscall: "lstat",
    path: tempPath,
  });
}

/**
 * Qve → exclusiveCreateWithRetry：随机临时名独占创建；win32 下临时名被占用或 create 报 EEXIST
 * 时换名重试（至多 EXCLUSIVE_CREATE_MAX_ATTEMPTS 次），耗尽抛 EEXIST 错误。
 */
async function exclusiveCreateWithRetry<T>(
  target: string,
  platform: NodeJS.Platform,
  create: (tempPath: string) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const tempPath = makeTempSiblingName(target);
    const existing = await checkWin32TempExists(tempPath, platform);
    if (existing !== false) {
      if (attempt < EXCLUSIVE_CREATE_MAX_ATTEMPTS) continue;
      throw createExclusiveExistsError(tempPath, existing);
    }
    try {
      return await create(tempPath);
    } catch (error) {
      if (getErrorCodeFromUnknown(error) === "EEXIST" && attempt < EXCLUSIVE_CREATE_MAX_ATTEMPTS) continue;
      throw error;
    }
  }
}

/** Fjt → exclusiveWriteFile：以 flag "wx" 独占写入 utf8 内容，返回临时路径；非 EEXIST 失败时清理临时文件。 */
async function exclusiveWriteFile(target: string, data: string, mode: number | undefined, platform: NodeJS.Platform = process.platform): Promise<string> {
  return exclusiveCreateWithRetry(target, platform, async (tempPath) => {
    try {
      await fsp.writeFile(tempPath, data, { encoding: "utf8", mode, flag: "wx" });
      return tempPath;
    } catch (error) {
      if (getErrorCodeFromUnknown(error) !== "EEXIST") await fsp.unlink(tempPath).catch(() => {});
      throw error;
    }
  });
}

interface ExclusiveOpen {
  fh: FileHandle;
  tmp: string;
}

/** $jt → exclusiveOpenFile：以 O_WRONLY|O_CREAT|O_EXCL（win32 为 "wx"）独占打开临时文件。 */
async function exclusiveOpenFile(target: string, mode: number | undefined, platform: NodeJS.Platform = process.platform): Promise<ExclusiveOpen> {
  return exclusiveCreateWithRetry(target, platform, async (tempPath) => ({
    fh: await fsp.open(tempPath, platform === "win32" ? "wx" : fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, mode),
    tmp: tempPath,
  }));
}

/* ------------------------------------------------------------------ */
/* atomicWriteFile 主入口（bundle 25457-25601）                          */
/* ------------------------------------------------------------------ */

export interface AtomicWriteOptions {
  /** 新建/已有文件的默认 mode（新建用 createMode 等价）。 */
  mode?: number;
  /** 新建文件的 mode（与 mode 等价来源，见 F5 的 p = r ?? o）。 */
  createMode?: number;
  /** 精确 mode：暂存文件以该 mode 创建并 chmod，发布后不再依赖旧文件 mode。 */
  exactMode?: number;
  /** 为 true 时暂存文件 fsync（EINVAL/ENOTSUP/EPERM/ENOSYS 忽略）。 */
  flush?: boolean;
  /** 为 true 时不加 O_NOFOLLOW（跟随符号链接读写）。 */
  followSymlinks?: boolean;
  /** 允许在暂存创建被拒（EACCES）且目标存在时回退为就地写。 */
  inPlaceOnTempCreateRefused?: boolean;
  /** 暂存目录（".cc-writes" 布局）；不可用时回退目标原目录。 */
  stagingDir?: string;
  /** 自定义 rename（发布动作），默认 fs/promises.rename。 */
  renameFn?: (from: string, to: string) => Promise<void>;
  /** 发布闸门：rename 前调用，返回 false 抛 PublishRefusedError。 */
  beforePublish?: () => boolean;
}

/** D5 → PublishRefusedError：beforePublish 拒绝发布。 */
export class PublishRefusedError extends Error {
  target: string;

  constructor(target: string) {
    super("beforePublish refused the write; nothing was published");
    this.name = "PublishRefusedError";
    this.target = target;
  }
}

/** px → writeFileAtomicWithMode：F5 的 (target, data, mode, renameFn) 简写形态。 */
export async function writeFileAtomicWithMode(
  target: string,
  data: string,
  mode: number | undefined,
  renameFn?: (from: string, to: string) => Promise<void>,
): Promise<void> {
  return atomicWriteFile(target, data, { mode, renameFn });
}

/**
 * F5 → atomicWriteFile：原子文件写主入口。
 * 流程：resolveStagingPath → 独占暂存（exactMode/flush 走 FileHandle 形态，否则 "wx" 写）
 * → renameWithRetry 发布（beforePublish 闸门）→ 失败按 RENAME_FALLBACK_ERRNOS 回退就地写
 * （先读快照；失败可恢复/清理并注记 targetOutcome）。
 */
export async function atomicWriteFile(target: string, data: string, options: AtomicWriteOptions = {}): Promise<void> {
  const { mode, createMode, exactMode, flush, followSymlinks, inPlaceOnTempCreateRefused, stagingDir, renameFn, beforePublish } =
    options;
  const writeMode = mode ?? createMode;
  const assertPublishAllowed = () => {
    if (beforePublish !== undefined && !beforePublish()) throw new PublishRefusedError(target);
  };
  const stagedTarget = await resolveStagingPath(target, stagingDir);
  const noFollowFlag = followSymlinks === true || process.platform === "win32" ? 0 : fs.constants.O_NOFOLLOW;
  let tempFile: string | undefined;
  let tempFileOwned = false;
  let stagedContentsReady = false;
  /** 就地写（bundle 的闭包 S）：preservedTmp 为发布失败的暂存文件（成功后清理）。 */
  const writeInPlace = async (preservedTmp?: string) => {
    const snapshot = await readTargetSnapshot(target, followSymlinks === true);
    const snapshotData = snapshot.kind === "snapshot" ? snapshot : undefined;
    assertPublishAllowed();
    const handle = await fsp.open(
      target,
      process.platform === "win32"
        ? fs.constants.O_WRONLY | fs.constants.O_CREAT
        : fs.constants.O_WRONLY | fs.constants.O_CREAT | noFollowFlag | O_NONBLOCK_FLAG,
      exactMode ?? writeMode,
    );
    let stat: Awaited<ReturnType<FileHandle["stat"]>>;
    try {
      stat = await handle.stat();
    } catch (error) {
      await handle.close().catch(() => {});
      tempFileOwned = preservedTmp !== undefined;
      throw annotateWriteError(error, preservedTmp, "untouched");
    }
    const isCharacterDevice = stat.isCharacterDevice();
    if (!stat.isFile() && !isCharacterDevice) {
      await handle.close().catch(() => {});
      throw Object.assign(Error("refusing the in-place arm on a non-regular target"), { code: "ENXIO", path: target });
    }
    if (!isCharacterDevice && stat.nlink > 1 && shouldRefuseHardLinkWrite()) {
      await handle.close().catch(() => {});
      throw createHardLinkRefusalError(target, stat.nlink);
    }
    if (beforePublish !== undefined && !beforePublish()) {
      if ((await handle.close().catch(() => {}), snapshot.kind === "absent" && stat.size === 0 && !isCharacterDevice))
        await fsp.unlink(target).catch(() => {});
      throw new PublishRefusedError(target);
    }
    let truncated = false;
    try {
      if (!isCharacterDevice) {
        await handle.truncate(0);
        truncated = true;
      }
      await handle.writeFile(data, { encoding: "utf8" });
      const appliedMode = isCharacterDevice ? undefined : (exactMode ?? (snapshot.kind !== "absent" ? mode : undefined));
      if (appliedMode !== undefined) await handle.chmod(appliedMode).catch(() => {});
      if (flush === true)
        try {
          await handle.sync();
        } catch (syncError) {
          if (!isIgnorableFsError(syncError)) throw syncError;
        }
      await handle.close();
    } catch (error) {
      await handle.close().catch(() => {});
      if (!truncated) {
        tempFileOwned = preservedTmp !== undefined;
        throw annotateWriteError(error, preservedTmp, "untouched");
      }
      tempFileOwned = preservedTmp !== undefined;
      const outcome =
        snapshotData !== undefined && (await restoreTargetSnapshot(target, snapshotData, followSymlinks === true))
          ? "restored"
          : (await fsp.unlink(target).then(
                () => true,
                (unlinkError) => getErrorCodeFromUnknown(unlinkError) === "ENOENT",
              ))
            ? "removed"
            : "partial";
      throw annotateWriteError(error, preservedTmp, outcome);
    }
    const staleTemp = preservedTmp ?? tempFile;
    if (staleTemp !== undefined) await fsp.unlink(staleTemp).catch(() => {});
  };
  try {
    try {
      if (exactMode !== undefined || flush === true) {
        const staged = await exclusiveOpenFile(stagedTarget, exactMode ?? writeMode);
        const stagedHandle = staged.fh;
        tempFile = staged.tmp;
        let writeFailed = false;
        let writeError: unknown;
        try {
          await stagedHandle.writeFile(data, { encoding: "utf8" });
          if (exactMode !== undefined)
            try {
              await stagedHandle.chmod(exactMode);
            } catch (chmodError) {
              if (!isIgnorableFsError(chmodError)) throw chmodError;
            }
          if (flush === true)
            try {
              await stagedHandle.sync();
            } catch (syncError) {
              if (!isIgnorableFsError(syncError)) throw syncError;
            }
        } catch (error) {
          writeFailed = true;
          writeError = error;
        }
        if (!writeFailed) stagedContentsReady = true;
        try {
          await stagedHandle.close();
        } catch (closeError) {
          if (!writeFailed) {
            tempFileOwned = true;
            throw annotateWriteError(closeError, tempFile, "untouched");
          }
        }
        if (writeFailed) throw writeError;
      } else {
        tempFile = await exclusiveWriteFile(stagedTarget, data, writeMode);
        stagedContentsReady = true;
      }
    } catch (stagingError) {
      if (inPlaceOnTempCreateRefused !== true) throw stagingError;
      if (stagedContentsReady) throw stagingError;
      if (getErrorCodeFromUnknown(stagingError) !== "EACCES") throw stagingError;
      if (
        !(await fsp.stat(target).then(
          () => true,
          () => false,
        ))
      )
        throw stagingError;
      await writeInPlace(undefined);
      return;
    }
    if (tempFile === undefined) throw Error("staging block exited without a staging file");
    const publishSource = tempFile;
    try {
      const publish = renameFn ?? fsp.rename;
      await renameFileWithRetry(publishSource, target, (from, to) => {
        assertPublishAllowed();
        return publish(from, to);
      });
    } catch (renameError) {
      const code = getErrorCodeFromUnknown(renameError);
      if (code === undefined || !RENAME_FALLBACK_ERRNOS.has(code)) throw renameError;
      await writeInPlace(publishSource);
    }
  } catch (error) {
    if (tempFile !== undefined && !tempFileOwned) await fsp.unlink(tempFile).catch(() => {});
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* 测试接缝（bundle 内为模块私有，不改变可观察行为）                      */
/* ------------------------------------------------------------------ */

/** 供 smoke test 使用的内部原语导出（原始 bundle 中为模块私有）。 */
export const __internalsForTesting = {
  exclusiveCreateWithRetry,
  renameWithRetry,
  renameFileWithRetry,
  makeTempSiblingName,
  isZeroModeFile,
  shouldRefuseHardLinkWrite,
  resolveStagingPath,
  STAGING_DIR_NAME,
};
