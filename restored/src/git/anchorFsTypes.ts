/**
 * anchorFsTypes —— anchor 沙箱 FS 层的共享类型/错误工厂/常量（原始模块 `fRe`
 * 的公共面 + `mRe` init 常量 + `aS` 标志常量）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [30901-30954]  G3t/W3t/K3t/Hg（anchored 错误工厂）、iA/IL（路径切分）、
 *                    Q0e（拒绝 O_CREAT）、Bg（父目录错误映射）、LL（同 inode 判定）
 *   - [31349-31398]  sRe（按 realpath 打开持有目录）、aRe（fd → 持有目录包装）、
 *                    t6t（带 chown/chmod 的创建写入）、g9（writeCreatedUnlessMoved）
 *   - [29939-29957]  N0e（limitConcurrency 信号量）
 *   - [29860-29867]  fRe 导出面声明（ANCHOR_UNAVAILABLE_REASONS/OwnerNotGiven/
 *                    anchorOver/checkAnchoring/darwinNoFollowAnyEnforced/
 *                    getUnavailableReason/isAnchorUnavailableReason/loadDarwinAt/
 *                    openTreeAnchor/openTreeAnchorAtName/probeDarwinHeldCreate/
 *                    writeCreatedUnlessMoved）
 *   - [31835-31867]  mRe init 常量：m9（O_NOFOLLOW_ANY=536870912）、
 *                    q3t（O_SYMLINK=2097152）、ap/vS 目录与创建打开标志、
 *                    Y3t/Z3t/X3t/J3t removeTree 预算、J0e 中止错误、ES 同一哨兵、
 *                    lRe（owner 变更时的 mode 掩码）、NL/sA/nRe/cRe/s6t/a6t/l6t
 *                    （promisify 的 fstat/close/open/fsync/fchmod/fchown/writeFile）、
 *                    u6t（无 posixFsAt 的 warn-once）、f9（O_RDONLY|O_SYMLINK|O_NONBLOCK）
 *   - [27157-27175]  aS：Ys（close-on-exec 标志：darwin 16777216 / linux 524288 / 0）
 *
 * 运行时宿主能力（FFI 注入面）：
 *   - win32 的 `Bun.ant.windowsFsAt`（ntdll 句柄面）与 darwin 的
 *     `Bun.ant.posixFsAt`（openat/readdirat 面）是 Bun 运行时宿主能力，
 *     以最小 declare（Bun 可选全局）+ 探测回退呈现；不存在时后端返回
 *     "no_ffi" / "not_bound" 不可用原因。
 *
 * 原始压缩符号 → 新命名对照表：
 *   G3t → isAnchorUnavailableReason   rRe → ANCHOR_UNAVAILABLE_REASONS
 *   W3t → anchoredOpErrorBody         K3t → rootNotCanonicalError
 *   Hg  → anchoredOpError             pi  → anchoredFsError
 *   B3t → anchoredFsErrorBody
 *   iA  → splitAnchoredPath           IL  → splitDirsAndLeaf
 *   sp  → validateHeldLeafName         Q0e → rejectOCreate
 *   Bg  → mapParentError              LL  → sameFileIdentity
 *   sRe → holdByRealPath              aRe → heldFromFd
 *   t6t → writeCreatedFileWithOwnership
 *   g9  → writeCreatedUnlessMoved
 *   ML  → OwnerNotGiven               rw  → isErrnoLike
 *   N0e → limitConcurrency            o9  → once（lodash before(2)）
 *   m9  → O_NOFOLLOW_ANY              q3t → O_SYMLINK_FLAG
 *   Ys  → CLOEXEC_FLAG                ap  → DIR_OPEN_FLAGS
 *   vS  → CREATE_EXCL_FLAGS           f9  → STAT_SYMLINK_FLAGS
 *   Y3t → REMOVE_TREE_ENTRY_BUDGET（1e7） Z3t → REMOVE_TREE_MAX_DEPTH（512）
 *   X3t → REMOVE_TREE_RMDIR_RETRIES（3） J3t → REMOVE_TREE_CONCURRENCY（16）
 *   J0e → REMOVE_TREE_STOPPED         ES  → SAME_FOUND
 *   lRe → maskOwnerMode               NL  → fstatAsync   sA → closeAsync
 *   nRe → openAsync                    cRe → fsyncAsync
 *   s6t → fchmodAsync                  a6t → fchownAsync  l6t → writeFileAsync
 *   u6t → warnNoPosixFsAt（once）      Un/yu/h9/bu → fs/fsPromises/os/util
 *   mRe → （模块 init）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 不可用原因表 ANCHOR_UNAVAILABLE_REASONS（8 项，逐字）
 *   - 错误消息全部逐字（见 anchoredOpErrorBody/anchoredFsErrorBody）
 *   - "claude-nfa-"/"claude-held-" mkdtemp 前缀在 anchorFsDarwin.ts
 *   - "a file call failed (see the code and syscall properties)" 在 anchorFsDarwin.ts
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as nodePath from "path";
import * as nodeUtil from "util";

import { getErrorCodeFromUnknown as getErrorCodeFromUnknownShim } from "../core/pathSafety";
import { getPlatformKind } from "../env/platformInfo";

// ============================================================================
// 运行时宿主能力：Bun.ant FFI 注入面（最小 declare + 探测回退）
// ============================================================================

/** NT 句柄（Bun.ant.windowsFsAt 返回/消费的句柄值）。 */
export type NtHandle = number;

/** `t.open(dir, name, opts)` 的 NT 打开参数。 */
export interface NtOpenOptions {
  access: number;
  disposition: number;
  options: number;
  dontReparse?: boolean;
  attributes?: number;
}

/** `queryInformation` 返回的句柄信息（数值型 attributes/tag，bigint 其余）。 */
export interface NtInformation {
  attributes: number;
  indexNumber: bigint;
  size: bigint;
  numberOfLinks: number;
  lastWriteTime: bigint;
  changeTime: bigint;
  lastAccessTime: bigint;
  creationTime: bigint;
  allocationSize: bigint;
}

/**
 * `Bun.ant.windowsFsAt`（ntdll 句柄面）。这是 Bun 运行时宿主能力；
 * 形状按 bundle [30161-30210] 的消费面声明。
 */
export interface WindowsFsAtApi {
  open(dir: NtHandle, name: string, opts: NtOpenOptions): NtHandle;
  close(handle: NtHandle): void;
  write(handle: NtHandle, buffer: Buffer, position: bigint): number;
  read(handle: NtHandle, buffer: Buffer, position: bigint): number;
  queryInformation(handle: NtHandle): NtInformation;
  queryAttributes(handle: NtHandle): number;
  queryAttributeTag(handle: NtHandle): { attributes: number; reparseTag: number };
  queryId(handle: NtHandle): { volumeSerialNumber?: number } | undefined;
  queryVolume(handle: NtHandle): { serialNumber: number };
  queryDevice(handle: NtHandle): { characteristics: number };
  deleteByHandle(handle: NtHandle, posixSemantics: boolean): void;
  renameByHandle(handle: NtHandle, dir: NtHandle, name: string, replaceExisting: boolean, posixSemantics: boolean): void;
  linkByHandle(handle: NtHandle, dir: NtHandle, name: string): void;
  setAttributes(handle: NtHandle, attributes: number): void;
  setTimes(handle: NtHandle, atimeNt: bigint, mtimeNt: bigint): void;
  setSymlink(handle: NtHandle, target: string): void;
  readSymlink(handle: NtHandle): string;
  listDirectory(handle: NtHandle, bound?: number): string[];
  openHandleCount?: unknown;
}

/** R3t 适配后的 win32 后端面（rename/delete 为封装后的短参形态）。 */
export interface AdaptedWindowsFsAt extends Omit<WindowsFsAtApi, "deleteByHandle" | "renameByHandle"> {
  deleteByHandle(handle: NtHandle): void;
  renameByHandle(handle: NtHandle, dir: NtHandle, name: string, replaceExisting: boolean): void;
}

/** `getBeneath()` 返回的 create 面（darwin held-directory 探测用）。 */
export interface BeneathCreator {
  create(dirFd: number, names: string[], mode: number): number;
}

/** `fstatat` 返回（darwin，bigint dev/ino）。 */
export interface FstatatResult {
  dev: bigint;
  ino: bigint;
}

/**
 * `Bun.ant.posixFsAt`（*at 系统调用面）。这是 Bun 运行时宿主能力；
 * 形状按 bundle [31488-31519]/[31600-31723] 的消费面声明。
 */
export interface PosixFsAtApi {
  openat(dirFd: number, name: string, flags: number, mode?: number): number;
  mkdirat(dirFd: number, name: string, mode: number): void;
  renameat(oldDirFd: number, oldName: string, newDirFd: number, newName: string): void;
  linkat(oldDirFd: number, oldName: string, newDirFd: number, newName: string): void;
  symlinkat(target: string, dirFd: number, name: string): void;
  readlinkat(dirFd: number, name: string): string;
  unlinkat(dirFd: number, name: string, opts?: { removeDir?: boolean }): void;
  readdirat(dirFd: number, opts?: { maxNames?: number; encoding?: "buffer" }): string[] | Buffer[];
  fstatat?(dirFd: number, name: string): FstatatResult | undefined;
  getBeneath?(): BeneathCreator | undefined;
}

/** `declare const Bun`：仅注入 Bun.ant 的最小形状（运行时宿主能力；非 Bun 环境 undefined）。 */
declare const Bun: { ant?: { windowsFsAt?: unknown; posixFsAt?: unknown } } | undefined;

// lib ES2022 未含 esnext.disposable；anchor 层的 [Symbol.asyncDispose] 面需要该符号
declare global {
  interface SymbolConstructor {
    readonly asyncDispose: unique symbol;
  }
}

/** darwin 后端（loadDarwinAt 包装后的 *at 面；host 注入面可带 fstatat）。 */
export interface DarwinAtBackend {
  openat(dirFd: number, name: string, flags: number, mode?: number): number;
  getBeneath?(): BeneathCreator | undefined;
  mkdirat(dirFd: number, name: string, mode: number): void;
  renameat(oldDirFd: number, oldName: string, newDirFd: number, newName: string): void;
  linkat(oldDirFd: number, oldName: string, newDirFd: number, newName: string): void;
  symlinkat(target: string, dirFd: number, name: string): void;
  readlinkat(dirFd: number, name: string): string;
  unlinkat(dirFd: number, name: string): void;
  rmdirat(dirFd: number, name: string): void;
  listDirectory(dirFd: number, bound?: number): string[];
  listDirectoryBytes(dirFd: number): Buffer[];
  fstatat?(dirFd: number, name: string): { dev: bigint; ino: bigint } | undefined;
}

// ============================================================================
// anchor 环境对象（i9 @29960-29962 的形状）
// ============================================================================

/** `e.fs` 的消费面（原为 SafeFs 门面 `$t()`，此处为结构最小面）。 */
export interface AnchorFs {
  open(path: string | Buffer, flags: number | string, mode?: number): Promise<fsPromises.FileHandle>;
  realpath(path: string): Promise<string>;
  lstat(path: string, options: { bigint: true }): Promise<fsSync.BigIntStats>;
  mkdir(path: string, options?: { mode?: number; recursive?: boolean }): Promise<void>;
  symlink(target: string, path: string): Promise<void>;
  rm(path: string, options?: { recursive?: boolean; force?: boolean }): Promise<void>;
  readdir(path: string, options?: { encoding?: "buffer" }): Promise<string[] | Buffer[]>;
  link(oldPath: string, newPath: string): Promise<void>;
  rename(oldPath: string, newPath: string): Promise<void>;
  readlink(path: string): Promise<string>;
  unlink(path: string | Buffer): Promise<void>;
  rmdir(path: string | Buffer): Promise<void>;
}

/** 平台种类（与 `_t()`/getPlatformKind 的联合一致）。 */
export type AnchorPlatform = "macos" | "windows" | "wsl" | "linux" | "unknown";

/** anchor 环境对象：`{ fs, path, platform, ...extra }`（i9 @29960-29962）。 */
export interface AnchorHostEnv {
  fs: AnchorFs;
  path: typeof nodePath;
  platform(): AnchorPlatform;
  darwinAt?: DarwinAtBackend | undefined;
  /** `pRe` 的探测缓存槽（host 携带）。 */
  heldCreateProbed?: Promise<HeldCreateProbeResult> | undefined;
  [extra: string]: unknown;
}

/** 日志注入面（`we`/`to`，bundle [8089]/[17054]）。 */
export interface AnchorLogSink {
  logDebug(message: string, options?: { level?: string }): void;
  logError(error: unknown): void;
}

const defaultAnchorLogSink: AnchorLogSink = { logDebug() {}, logError() {} };
export let anchorLog: AnchorLogSink = defaultAnchorLogSink;
export function setAnchorLogSink(sink: AnchorLogSink): void {
  anchorLog = sink;
}

// ============================================================================
// 打开标志常量（aS @27160-27165、mRe init @31835-31856）
// ============================================================================

/** `Ys`（@27160-27165）：close-on-exec 标志（darwin/linux 数值不同）。 */
export const CLOEXEC_FLAG =
  process.platform === "darwin" ? 16777216 : process.platform === "linux" || process.platform === "android" ? 524288 : 0;

/** `m9`（@31835）：O_NOFOLLOW_ANY（Bun 扩展，0x20000000）。 */
export const O_NOFOLLOW_ANY = 536870912;
/** `q3t`（@31835）：O_SYMLINK（darwin，0x200000）。 */
export const O_SYMLINK_FLAG = 2097152;
/** `ap`（@31851）：目录持有打开标志 O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC。 */
export const DIR_OPEN_FLAGS = fsSync.constants.O_RDONLY | fsSync.constants.O_DIRECTORY | fsSync.constants.O_NOFOLLOW | CLOEXEC_FLAG;
/** `vS`（@31852）：创建标志 O_WRONLY|O_CREAT|O_EXCL|O_CLOEXEC。 */
export const CREATE_EXCL_FLAGS = fsSync.constants.O_WRONLY | fsSync.constants.O_CREAT | fsSync.constants.O_EXCL | CLOEXEC_FLAG;
/** `f9`（@31866）：symlink stat 标志 O_RDONLY|O_SYMLINK|O_NONBLOCK。 */
export const STAT_SYMLINK_FLAGS = fsSync.constants.O_RDONLY | O_SYMLINK_FLAG | fsSync.constants.O_NONBLOCK;

// ============================================================================
// anchored 错误工厂（B3t/pi @30279-30309、W3t/Hg/K3t @30904-30932）
// ============================================================================

/** anchored FS 层错误码（pi 的 code 面）。 */
export type AnchoredFsErrorCode =
  | "EBADF"
  | "EEXIST"
  | "EINVAL"
  | "WORKING_NAME_NOT_PLAIN"
  | "WORKING_FILE_HELD"
  | "ELOOP"
  | "EISDIR"
  | "ENOTDIR"
  | "WORKING_ROOT_NOT_CANONICAL"
  | "WORKING_FILE_NOT_SERVED"
  | "WORKING_FILE_OFFLINE";

/** `B3t`（@30281-30308）：错误码 → 消息（逐字）。 */
function anchoredFsErrorBody(code: AnchoredFsErrorCode): Error {
  switch (code) {
    case "EBADF":
      return Error("the file is closed");
    case "EEXIST":
      return Error("the name is taken");
    case "EINVAL":
      return Error(
        "write(): offset, length and position must be whole numbers of at least 0, and offset plus length must not pass the end of the buffer",
      );
    case "WORKING_NAME_NOT_PLAIN":
      return Error("not a plain file name here");
    case "WORKING_FILE_HELD":
      return Error("another program holds the file");
    case "ELOOP":
      return Error("a link stands at the name");
    case "EISDIR":
      return Error("a directory stands at the name");
    case "ENOTDIR":
      return Error("a link stands where a directory should be");
    case "WORKING_ROOT_NOT_CANONICAL":
      return Error("tree anchor root is not a canonical path");
    case "WORKING_FILE_NOT_SERVED":
      return Error(
        "this file is stored through a Windows storage feature (cloud sync, deduplication) and could not be reopened to read its real contents; it is skipped this round",
      );
    case "WORKING_FILE_OFFLINE":
      return Error(
        "this file is online-only (its data is not on this machine); it is not downloaded, so it is skipped this round",
      );
  }
}

/** `pi`（@30310-30313）：带 code 的 anchored FS 错误。 */
export function anchoredFsError(code: AnchoredFsErrorCode): Error & { code: AnchoredFsErrorCode } {
  let error = anchoredFsErrorBody(code) as Error & { code: AnchoredFsErrorCode };
  error.code = code;
  return error as Error & { code: AnchoredFsErrorCode };
}

/** anchored 操作层错误码（Hg 的 code 面）。 */
export type AnchoredOpErrorCode =
  | "WORKING_PARENT_NOT_DIRECTORY"
  | "WORKING_NAME_NOT_PLAIN"
  | "WORKING_FILE_HELD"
  | "WORKING_LIST_UNSUPPORTED"
  | "WORKING_LIST_TOO_LONG"
  | "WORKING_DIRECTORY_MOVED"
  | "WORKING_DIRECTORY_MOVED_UNDONE"
  | "WORKING_LINK_UNSUPPORTED";

/** `W3t`（@30904-30924）：错误码 → 消息（逐字）。 */
function anchoredOpErrorBody(code: AnchoredOpErrorCode): Error {
  switch (code) {
    case "WORKING_PARENT_NOT_DIRECTORY":
      return Error("a destination ancestor is a symlink or not a directory");
    case "WORKING_NAME_NOT_PLAIN":
      return Error("not a plain file name here");
    case "WORKING_FILE_HELD":
      return Error("another program holds the file");
    case "WORKING_LIST_UNSUPPORTED":
      return Error("this backend cannot list a held directory, or cannot stop at the bound that was set");
    case "WORKING_LIST_TOO_LONG":
      return Error("the directory holds more names than may be listed");
    case "WORKING_DIRECTORY_MOVED":
      return Error(
        "the operation succeeded, but a directory that it used may have been moved meanwhile: what it made or moved may lie outside the tree, or have come from outside it",
      );
    case "WORKING_DIRECTORY_MOVED_UNDONE":
      return Error("a directory may have been moved, so the operation made nothing, or what it made was removed again");
    case "WORKING_LINK_UNSUPPORTED":
      return Error("this backend cannot make or read a symbolic link in a held directory");
  }
}

/** `K3t`（@30926-30929）：根非规范错误。 */
export function rootNotCanonicalError(): Error & { code: "WORKING_ROOT_NOT_CANONICAL" } {
  let error = Error("tree anchor root is not a canonical path") as Error & { code: "WORKING_ROOT_NOT_CANONICAL" };
  error.code = "WORKING_ROOT_NOT_CANONICAL";
  return error as Error & { code: "WORKING_ROOT_NOT_CANONICAL" };
}

/** `Hg`（@30930-30933）：带 code 的 anchored 操作错误。 */
export function anchoredOpError(code: AnchoredOpErrorCode): Error & { code: AnchoredOpErrorCode } {
  let error = anchoredOpErrorBody(code) as Error & { code: AnchoredOpErrorCode };
  error.code = code;
  return error as Error & { code: AnchoredOpErrorCode };
}

/** `ML`（@31840-31847）：OwnerNotGiven —— chown 失败包装。 */
export class OwnerNotGiven extends Error {
  code: string | undefined;

  constructor(cause: unknown) {
    super("the new file could not be given its owner", { cause });
    this.code = getErrorCodeFromUnknownShim(cause);
    this.name = "OwnerNotGiven";
  }
}

// ============================================================================
// 不可用原因（rRe/G3t/g6t @31849-31853 + @30901-30903 + @31800-31802）
// ============================================================================

/** anchor 不可用原因。 */
export type AnchorUnavailableReason =
  | "unsupported_platform"
  | "no_procfs"
  | "no_ffi"
  | "nofollow_any_unenforced"
  | "remote_volume"
  | "unstable_identity"
  | "bring_up_failed"
  | "no_hard_links";

/** `rRe`（@31849-31858，逐字）。 */
export const ANCHOR_UNAVAILABLE_REASONS: readonly AnchorUnavailableReason[] = [
  "unsupported_platform",
  "no_procfs",
  "no_ffi",
  "nofollow_any_unenforced",
  "remote_volume",
  "unstable_identity",
  "bring_up_failed",
  "no_hard_links",
];

/** `G3t`（@30901-30903） */
export function isAnchorUnavailableReason(value: string): value is AnchorUnavailableReason {
  return ANCHOR_UNAVAILABLE_REASONS.includes(value as AnchorUnavailableReason);
}

/** `g6t`（@31800-31802） */
export function getUnavailableReason(result: { kind: string; reason?: AnchorUnavailableReason }): AnchorUnavailableReason | null {
  return result.kind === "unavailable" ? (result.reason ?? null) : null;
}

// ============================================================================
// 路径/身份助手（iA/IL/sp @30934-30947、LL @30952-30954、Q0e @30944-30947）
// ============================================================================

/** `iA`（@30934-30938）：锚定相对路径 → 段数组（拒绝 NUL/空段/./.. 与分隔符）。 */
export function splitAnchoredPath(pathText: string, sep: string): string[] {
  let segments = pathText.split("/");
  if (
    pathText.includes("\x00") ||
    segments.some((segment) => segment === "" || segment === "." || segment === ".." || (sep !== "/" && segment.includes(sep)))
  )
    throw Error("anchored path must be relative, of plain segments");
  return segments;
}

/** `IL`（@30940-30942）：路径 → { dirs, leaf }。 */
export function splitDirsAndLeaf(pathText: string, sep: string): { dirs: string[]; leaf: string } {
  let segments = splitAnchoredPath(pathText, sep);
  return { dirs: segments.slice(0, -1), leaf: segments.at(-1) ?? "" };
}

/** `sp`（@31344-31347）：持有目录叶名必须为单一普通名。 */
export function validateHeldLeafName(name: string): string {
  if (name === "" || name === "." || name === ".." || name.includes("/") || name.includes("\\") || name.includes("\x00"))
    throw Error("a held-directory leaf must be one plain name");
  return name;
}

/** `Q0e`（@30944-30947）：锚定 open 拒绝 O_CREAT。 */
export function rejectOCreate(flags: number): number {
  if ((flags & fsSync.constants.O_CREAT) !== 0) throw Error("anchored open never creates");
  return flags;
}

/** `Bg`（@30948-30950）：父目录错误映射（ENOTDIR/ELOOP → WORKING_PARENT_NOT_DIRECTORY）。 */
export function mapParentError(error: unknown): unknown {
  let code = getErrorCodeFromUnknownShim(error);
  return code === "ENOTDIR" || code === "ELOOP" ? anchoredOpError("WORKING_PARENT_NOT_DIRECTORY") : error;
}

/** `LL`（@30952-30954）：bigint 身份相等（ino 非 0 且 dev/ino 均同）。 */
export function sameFileIdentity(a: { ino: bigint; dev: bigint }, b: { ino: bigint; dev: bigint }): boolean {
  return a.ino !== 0n && a.dev === b.dev && a.ino === b.ino;
}

// ============================================================================
// removeTree 常量与哨兵（mRe init @31857-31862）
// ============================================================================

/** `Y3t`：removeTree 条目预算（1e7）。 */
export const REMOVE_TREE_ENTRY_BUDGET = 1e7;
/** `Z3t`：removeTree 深度上限（512）。 */
export const REMOVE_TREE_MAX_DEPTH = 512;
/** `X3t`：removeTree rmdir 重试次数（3）。 */
export const REMOVE_TREE_RMDIR_RETRIES = 3;
/** `J3t`：removeTree 并发（16）。 */
export const REMOVE_TREE_CONCURRENCY = 16;
/** `J0e`（@31854）：removeTree 中止哨兵错误。 */
export const REMOVE_TREE_STOPPED: Error = Error("removeTree stopped after a failure");
/** `ES`（@31856）：身份检查"同一"哨兵。 */
export const SAME_FOUND: { found: "same" } = { found: "same" };

/** `lRe`（@31864）：owner 变更存在时将 mode 掩码收敛到属主位。 */
export const maskOwnerMode = (mode: number, ownerChange: unknown): number => (ownerChange === void 0 ? mode : mode & 448);

// ============================================================================
// promisify 的 fs 原语（NL/sA/nRe/cRe/s6t/a6t/l6t @31863-31865）
// ============================================================================

/** `NL`：promisify(fs.fstat)（支持 bigint 选项）。 */
export const fstatAsync = nodeUtil.promisify(fsSync.fstat) as (
  fd: number,
  options?: { bigint?: boolean },
) => Promise<fsSync.Stats | fsSync.BigIntStats>;
/** `sA`：promisify(fs.close)。 */
export const closeAsync = nodeUtil.promisify(fsSync.close) as (fd: number) => Promise<void>;
/** `nRe`：promisify(fs.open)。 */
export const openAsync = nodeUtil.promisify(fsSync.open) as (path: string, flags: number | string, mode?: number) => Promise<number>;
/** `cRe`：promisify(fs.fsync)。 */
export const fsyncAsync = nodeUtil.promisify(fsSync.fsync) as (fd: number) => Promise<void>;
/** `s6t`：promisify(fs.fchmod)。 */
export const fchmodAsync = nodeUtil.promisify(fsSync.fchmod) as (fd: number, mode: number) => Promise<void>;
/** `a6t`：promisify(fs.fchown)。 */
export const fchownAsync = nodeUtil.promisify(fsSync.fchown) as (fd: number, uid: number, gid: number) => Promise<void>;
/** `l6t`：promisify(fs.writeFile)。 */
export const writeFileAsync = nodeUtil.promisify(fsSync.writeFile) as (path: string, options?: { encoding?: string } | string) => Promise<void>;

// ============================================================================
// once / 信号量（o9 @29746-29754 的 before(2) 语义、N0e @29939-29957）
// ============================================================================

/** `o9`（lodash before(2)）：首次执行并缓存结果，之后调用返回缓存值。 */
export function once<T extends (...args: never[]) => unknown>(fn: T): (...args: Parameters<T>) => ReturnType<T> {
  let called = false;
  let result: ReturnType<T>;
  return (...args: Parameters<T>) => {
    if (called) return result;
    called = true;
    result = fn(...args) as ReturnType<T>;
    return result;
  };
}

/** `N0e`（@29939-29957）：并发上限信号量包装。 */
export function limitConcurrency<A extends unknown[], R>(limit: number, task: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  let active = 0;
  let waiting: (() => void)[] = [];
  function acquire(): Promise<void> {
    if (active < limit) {
      active++;
      return Promise.resolve();
    }
    return new Promise((resolve) => waiting.push(resolve));
  }
  function release(): void {
    let next = waiting.shift();
    if (next) next();
    else active--;
  }
  return async (...args: A) => {
    await acquire();
    try {
      return await task(...args);
    } finally {
      release();
    }
  };
}

// ============================================================================
// 持有目录与 ops 类型（各后端与 aA 的公共面）
// ============================================================================

/** bigint 统计面（H3t/win 后端与 node BigIntStats 的公共字段）。 */
export interface AnchorBigIntStats {
  dev: bigint;
  ino: bigint;
  mode: bigint;
  nlink: bigint;
  uid: bigint;
  gid: bigint;
  rdev: bigint;
  size: bigint;
  blksize: bigint;
  blocks: bigint;
  atimeMs: number;
  mtimeMs: number;
  ctimeMs: number;
  birthtimeMs: number;
  atimeNs: bigint;
  mtimeNs: bigint;
  ctimeNs: bigint;
  birthtimeNs: bigint;
  atime: Date;
  mtime: Date;
  ctime: Date;
  birthtime: Date;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
  isBlockDevice(): boolean;
  isCharacterDevice(): boolean;
  isFIFO(): boolean;
  isSocket(): boolean;
}

/** 持有目录（dir 为后端句柄：win=NtHandle、linux=FileHandle、darwin=number fd）。 */
export interface HeldDirectory<Dir = unknown> {
  realPath: string;
  dir: Dir;
  stat(): Promise<AnchorBigIntStats>;
  close(): Promise<void>;
}

/** 树锚根（n 参数的 stat/close 面）。 */
export interface TreeAnchorRoot {
  stat(): Promise<AnchorBigIntStats>;
  close(): Promise<void>;
}

/** owner 变更（g9/t6t 的 chown 面）。 */
export interface OwnerChange {
  uid?: number;
  gid?: number;
}

/** win32 createAndOpen 句柄形状（Z0e 内 A.createAndOpen 的返回）。 */
export interface WinCreateAndOpenHandle {
  stat(): Promise<AnchorBigIntStats>;
  writeFile(buffer: Buffer): Promise<void>;
  write(buffer: Buffer, offset: number, length: number, position: number): Promise<{ bytesWritten: number }>;
  utimes(atimeMs: number, mtimeMs: number): Promise<void>;
  sync(): Promise<void>;
  close(): Promise<void>;
}

/** win32 读句柄形状（Z0e 内 f 的返回）。 */
export interface WinReadHandle {
  stat(query?: { bigint?: boolean }): Promise<AnchorBigIntStats | AnchorStats>;
  read(buffer: Buffer, offset: number, length: number, position: number): Promise<{ bytesRead: number }>;
  readFile(): Promise<Buffer>;
  createReadStream(): AsyncGenerator<Buffer, void, void>;
  chmod(mode: number): Promise<void>;
  utimes(atimeMs: number, mtimeMs: number): Promise<void>;
  close(): Promise<void>;
}

/** 普通（number 化）统计面（j3t 的返回）。 */
export type AnchorStats = AnchorBigIntStats & Record<string, unknown>;

/**
 * 后端 ops 面（各平台后端构造、aA 消费）。
 * `Dir` 为目录句柄类型（win=NtHandle、linux=FileHandle、darwin=fd number）；
 * `HeldDir` 为持有目录 `dir` 字段的载荷类型（darwin 为 { fd } 包装，
 * 其余与 Dir 相同）；可选成员按原始 `i.xxx === void 0` 判定面声明。
 */
export interface AnchorOps<Dir = unknown, HeldDir = Dir> {
  openDir(dir: Dir, name: string, dontReparse?: boolean): Promise<Dir>;
  openDirToPass?(dir: Dir, name: string, dontReparse: boolean): Promise<Dir>;
  mkdir(dir: Dir, name: string, mode?: number | null): Promise<void>;
  closeDir(handle: Dir): Promise<void>;
  create(dir: Dir, name: string, dirs: string[], content: Buffer, mode: number, writeThrough: boolean, owner?: OwnerChange, onStatDone?: (stat: AnchorBigIntStats | null) => Promise<void> | void): Promise<void>;
  createAndOpen(dir: Dir, name: string, dirs: string[], mode: number): Promise<WinCreateAndOpenHandle | fsPromises.FileHandle>;
  link(fromDir: Dir, fromName: string, toDir: Dir, toName: string): Promise<void>;
  rename(fromDir: Dir, fromName: string, toDir: Dir, toName: string): Promise<void>;
  renameNoReplace?(fromDir: Dir, fromName: string, toDir: Dir, toName: string, onPlaced?: (stat: AnchorBigIntStats | null) => Promise<boolean | void> | boolean | void): Promise<void>;
  symlink(target: string, dir: Dir, name: string): Promise<void>;
  readlink(dir: Dir, name: string): Promise<string>;
  unlink(dir: Dir, name: string): Promise<void>;
  rmdir(dir: Dir, name: string): Promise<void>;
  list?(dir: Dir, bound?: number): Promise<string[]>;
  lstat(dir: Dir, name: string): Promise<AnchorBigIntStats>;
  open(dir: Dir, name: string, dirs: string[], flags: number): Promise<WinReadHandle | fsPromises.FileHandle>;
  hold?(realPath: string): Promise<HeldDirectory<HeldDir> | null>;
  getHeldDir(held: HeldDirectory<HeldDir>): Dir;
  holdOpenedDir(handle: Dir, realPath: string): HeldDirectory<HeldDir>;
  renameOut?(fromDir: Dir, fromName: string, to: HeldDirectory<HeldDir>, toName: string): Promise<void>;
  renameIn?(from: HeldDirectory<HeldDir>, fromName: string, toDir: Dir, toName: string): Promise<void>;
  linkIn?(from: HeldDirectory<HeldDir>, fromName: string, toDir: Dir, toName: string): Promise<void>;
  renameInNoReplace?(from: HeldDirectory<HeldDir>, fromName: string, toDir: Dir, toName: string, onPlaced?: (stat: AnchorBigIntStats | null) => Promise<boolean | void> | boolean | void): Promise<void>;
  statIn?(held: HeldDirectory<HeldDir>, name: string): Promise<AnchorBigIntStats>;
  openIn?(held: HeldDirectory<HeldDir>, name: string, flags: number): Promise<WinReadHandle | fsPromises.FileHandle>;
  unlinkIn?(held: HeldDirectory<HeldDir>, name: string): Promise<void>;
  bytes?: {
    list(dir: Dir): Promise<string[] | Buffer[]>;
    openDir(dir: Dir, name: Buffer): Promise<Dir>;
    unlink(dir: Dir, name: Buffer): Promise<void>;
    rmdir(dir: Dir, name: Buffer): Promise<void>;
  };
  createsInHeldDirectory?: boolean;
  heldCreateRefusal?: string;
  forAnchorBeneath?: AnchorOps<Dir, HeldDir>;
  openBeneath?(dirs: string[], name: string, flags: number): Promise<WinReadHandle | fsPromises.FileHandle>;
  statDirectoryByPath?(dirs: unknown): Promise<AnchorBigIntStats>;
}

/** held-create 探测结果（f6t/p6t 的返回面）。 */
export type HeldCreateProbeResult =
  | null
  | "not_bound"
  | "probe_not_run"
  | "probe_create_failed"
  | "probe_wrong_mode"
  | "probe_wrong_place";

// ============================================================================
// i9 / AL（@29960-29969）：默认 anchor 环境与 realpath 助手
// ============================================================================

/** `AL` init（@29969-29972）：w3t = fs/promises、C3t = path（默认环境注入）。 */
const DEFAULT_FS = fsPromises as unknown as AnchorFs;

/** `i9`（@29960-29962）：默认 anchor 环境（fs/promises + path + 平台判定）。 */
export function defaultHostEnv(extra: Partial<AnchorHostEnv> = {}): AnchorHostEnv {
  return {
    fs: DEFAULT_FS,
    path: nodePath,
    // `_t()`（bundle [17215-17217]）= src/env/platformInfo.ts 的 getPlatformKind
    platform: () => getPlatformKind(),
    ...extra,
  };
}

/** `xL`（@29964-29966）：环境的真实根（可换名根交换时重拼目录）。 */
export async function realpathRootForEnv(env: AnchorHostEnv, state: { realRoot: string; isRootNameExchangeable?: boolean }): Promise<string> {
  return state.isRootNameExchangeable === true
    ? env.path.join(await env.fs.realpath(env.path.dirname(state.realRoot)), env.path.basename(state.realRoot))
    : env.fs.realpath(state.realRoot);
}

// ============================================================================
// sRe / aRe / t6t / g9（@31349-31398）：持有目录与创建写入
// ============================================================================

/** `sRe`（@31349-31362）：按 realpath 以 nofollow 打开目录并校验身份。 */
export async function holdByRealPath(env: AnchorHostEnv, realPath: string): Promise<HeldDirectory<fsPromises.FileHandle> | null> {
  let { fs } = env;
  let resolved = await fs.realpath(realPath).catch(() => null);
  if (resolved === null) return null;
  let handle = await fs.open(resolved, DIR_OPEN_FLAGS).catch(() => null);
  if (handle === null) return null;
  try {
    let [handleStat, lstat] = await Promise.all([handle.stat({ bigint: true }), fs.lstat(resolved, { bigint: true })]);
    if (!handleStat.isDirectory() || !lstat.isDirectory() || handleStat.ino === 0n || handleStat.dev !== lstat.dev || handleStat.ino !== lstat.ino) {
      await handle.close().catch(() => {});
      return null;
    }
  } catch {
    await handle.close().catch(() => {});
    return null;
  }
  return { realPath: resolved, dir: handle, stat: () => handle.stat({ bigint: true }) as unknown as Promise<AnchorBigIntStats>, close: () => handle.close() };
}

/** `aRe`（@31364-31366）：fd/FileHandle → { stat, close } 根包装。 */
export function heldFromFd(handle: fsPromises.FileHandle): TreeAnchorRoot {
  return { stat: () => handle.stat({ bigint: true }) as unknown as Promise<AnchorBigIntStats>, close: () => handle.close() };
}

/** `t6t`（@31367-31384）：创建后写入（gid 先行、uid 后行，失败即撤销）。 */
async function writeCreatedFileWithOwnership(
  handle: {
    writeFile(buffer: Buffer): Promise<void>;
    chown(uid: number, gid: number): Promise<void>;
    chmod(mode: number): Promise<void>;
    sync(): Promise<void>;
    close(): Promise<void>;
  },
  content: Buffer,
  mode: number,
  sync: boolean,
  undo: () => Promise<void>,
  owner: { from: { uid: number; gid: number }; to: { uid: number; gid: number } } | undefined,
  done: () => void | Promise<void>,
): Promise<void> {
  let chown = (uid: number, gid: number) =>
    handle.chown(uid, gid).catch((error) => {
      throw new OwnerNotGiven(error);
    });
  try {
    await handle.writeFile(content);
    if (owner !== void 0 && owner.to.gid !== owner.from.gid) await chown(owner.from.uid, owner.to.gid);
    await handle.chmod(mode);
    if (owner !== void 0 && owner.to.uid !== owner.from.uid) await chown(owner.to.uid, owner.to.gid);
    if (sync) await handle.sync();
    await done();
  } catch (error) {
    throw (await undo().catch(() => {}), await handle.close().catch(() => {}), error);
  }
  try {
    await handle.close();
  } catch (error) {
    throw (await undo().catch(() => {}), error);
  }
}

/**
 * `g9`（@31386-31397）：writeCreatedUnlessMoved —— 写入前核对创建句柄与路径
 * 身份一致（未被动过），随后走 writeCreatedFileWithOwnership。
 */
export async function writeCreatedUnlessMoved(
  handle: {
    stat(options: { bigint: true }): Promise<AnchorBigIntStats>;
    writeFile(buffer: Buffer): Promise<void>;
    chown(uid: number, gid: number): Promise<void>;
    chmod(mode: number): Promise<void>;
    sync(): Promise<void>;
    close(): Promise<void>;
  },
  content: Buffer,
  mode: number,
  currentIdentity: () => Promise<{ dev: bigint; ino: bigint } | null>,
  remove: () => void | Promise<void>,
  sync = false,
  ownerChange?: OwnerChange,
  onWritten: (made: AnchorBigIntStats | null) => void | Promise<void> = () => Promise.resolve(),
): Promise<void> {
  let { made, lookError } = await handle
    .stat({ bigint: true })
    .then((stat) => ({ made: stat, lookError: void 0 as unknown | undefined }), (error) => ({ made: null, lookError: error }));
  let undo = async () => {
    let now = await currentIdentity();
    if (made !== null && made.ino !== 0n && now !== null && now.dev === made.dev && now.ino === made.ino) await remove();
  };
  if (ownerChange !== void 0 && made === null) throw (await handle.close().catch(() => {}), new OwnerNotGiven(lookError));
  let currentOwner = made && { uid: Number(made.uid), gid: Number(made.gid) };
  return writeCreatedFileWithOwnership(
    handle,
    content,
    mode,
    sync,
    undo,
    ownerChange === void 0 || currentOwner === null
      ? void 0
      : ({ from: currentOwner, to: { ...currentOwner, ...ownerChange } } as {
            from: { uid: number; gid: number };
            to: { uid: number; gid: number };
          }),
    () => onWritten(made),
  );
}

// ============================================================================
// win32 名称校验（jf @30315-30327 及其依赖 j0e @30264-30275、cy @325-328）
// ============================================================================

/** `P3t`（@30274）：8.3 短名正则。 */
const SHORT_NAME_RE = /^[^.]{1,6}~\d+(\.[^.]{1,3})?$/;

/** `O3t`（@30264-30266）：截 '.' 之后并去尾空格。 */
function trimAtDotThenSpaces(name: string): string {
  return trimTrailingChars(cutAt(name, "."), " ");
}

/** `B0e`（@30267-30269）：conin$/conout$ 保留设备名。 */
export function isConioReservedName(name: string): boolean {
  return /^con(in|out)\$$/i.test(trimAtDotThenSpaces(name));
}

/** `I3t`（@30270-30272）：截 ':' 之后并去尾 ". " 字符。 */
function trimAtColonThenDotSpace(name: string): string {
  return trimTrailingChars(cutAt(name, ":"), ". ");
}

/** `H0e`（@30273-30275）：任一段命中 8.3 短名。 */
export function hasShortNameSegment(pathText: string): boolean {
  return pathText.split("/").some((segment) => SHORT_NAME_RE.test(trimAtColonThenDotSpace(segment)));
}

/** `wo`（@5855-5857）：截断到首个 needle 之前。 */
function cutAt(text: string, needle: string): string {
  let index = text.indexOf(needle);
  return index === -1 ? text : text.slice(0, index);
}

/** `wH`（@5859-5864）：去除尾部属于 chars 的字符。 */
function trimTrailingChars(text: string, chars: string): string {
  let end = text.length;
  while (end > 0 && chars.includes(text[end - 1])) end--;
  return text.slice(0, end);
}

/** `cy`（@325-328）：Windows 保留设备名（con/prn/aux/nul/com1-3/lpt1-3 等）。 */
export function isWindowsReservedDeviceNameShim(name: string): boolean {
  let dotIndex = name.indexOf(".");
  let base = (dotIndex === -1 ? name : name.slice(0, dotIndex)).replace(/ +$/, "");
  return /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i.test(base);
}

/** `U3t`（@30855）：尾随点/空格段。 */
const TRAILING_DOTS_SPACES_RE = /[. ]+$/;

/** `jf`（@30315-30327）：NT 后端目录内名字必须为"普通文件名"。 */
export function validatePlainFileName(name: string, allowDirectoryRelative = false): string {
  if (
    name === "" ||
    name === "." ||
    name === ".." ||
    /[\\/:*?"<>|\x00-\x1f]/.test(name) ||
    TRAILING_DOTS_SPACES_RE.test(name) ||
    isWindowsReservedDeviceNameShim(name) ||
    isConioReservedName(name) ||
    (!allowDirectoryRelative && hasShortNameSegment(name))
  )
    throw anchoredFsError("WORKING_NAME_NOT_PLAIN");
  return name;
}
