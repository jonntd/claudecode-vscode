/**
 * anchorFsWin —— win32 anchored FS 后端（`Bun.ant.windowsFsAt` ntdll 句柄面；
 * 原始模块 `u9` / `j0e` / `X0e` + Z0e/V0e/相关助手）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [29973-29993]  c9（isMicrosoftReparseTag）、k3t（ntdll→node 错误）、
 *                    yc（statusOf）、M0e（isUnsupportedStatus）、nA（toNtPath）
 *   - [29994-30019]  U0e（buildReparsePointBuffer）、F0e（stripNtPrefix）、
 *                    $0e（getNtdllBackend，"anchor: ntdll reached through
 *                    Bun.ant.windowsFsAt"）、ui（wrapNtdllStatus）
 *   - [30020-30141]  R3t（adaptWindowsFsAt：名字校验/双类删除/重命名回退/
 *                    reparse 读回/列表上限）
 *   - [30142-30227]  u9 init：In（NT 访问掩码）、a9/kL、ip（disposition）、
 *                    di（open options）、Gr（attributes）、yt（NTSTATUS）、
 *                    T3t（status→errno 映射表，逐字）
 *   - [30264-30275]  j0e：O3t/B0e（conin$/conout$）、I3t/H0e（8.3 短名）、P3t
 *   - [30277-30290]  z0e（2^64 补码 ino 归一）、d9（inoEquals）、G0e（noop）、
 *                    W0e（isOfflineAttributes）
 *   - [30315-30418]  jf（validatePlainFileName）、RL/OL（NT 时间换算）、
 *                    H3t（bigint stat 组装）、j3t（number 化 stat）、
 *                    zf（handle→stat 身份）、SS/PL（reparse 判定）、z3t
 *                    （identity bridge 日志）、q0e（UNC 判定）
 *   - [30420-30851]  Z0e（bringUpWin32HandleBackend：根打开/远程卷排除/身份桥/
 *                    句柄化 ops 集）、V0e（logWin32Aux）
 *   - [30852-30877]  X0e init：p9/D3t/rA/yS/M3t/U3t/oA/bS/K0e/F3t/$3t/Y0e
 *
 * 运行时宿主能力：
 *   - `Bun.ant.windowsFsAt` 为 Bun 运行时宿主能力；以 `declare const Bun` 最小
 *     声明 + typeof 探测呈现（$0e），不可用时 getNtdllBackend 返回 null，
 *     openTreeAnchor 报告 { unavailable: "no_ffi" }。
 *   - `Bb`（win32 共享冲突重试，@25297-25309，模块 `jd`）不在本区间：以
 *     runWithSharingRetry 注入点呈现，默认不重试直通（[还原省略]）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   c9  → isMicrosoftReparseTag      k3t → toNodeFsError
 *   yc  → statusOf                   M0e → isUnsupportedStatus
 *   nA  → toNtPath                   U0e → buildReparsePointBuffer
 *   F0e → stripNtPrefixFromSymlinkTarget
 *   $0e → getNtdllBackend            ui  → wrapNtdllStatus
 *   R3t → adaptWindowsFsAt           In  → NT_ACCESS   a9 → NT_READ_ACCESS
 *   kL  → NT_WRITE_ACCESS            ip  → NT_DISPOSITION
 *   di  → NT_OPEN_OPTIONS            Gr  → NT_FILE_ATTRIBUTES
 *   l9  → FILE_REMOTE_DEVICE_CHARACTERISTIC（16）
 *   x3t → IO_REPARSE_TAG_SYMLINK（2684354572）
 *   A3t → MAXIMUM_REPARSE_DATA_BUFFER_SIZE（16384）
 *   TL  → REPARSE_HEADER_SIZE（8）   s9 → SYMLINK_PATH_HEADER_SIZE（12）
 *   yt  → NTSTATUS                   T3t → NTSTATUS_TO_ERRNO
 *   z0e → normalizeIno               d9 → inoEquals   G0e → noop
 *   W0e → isOfflineAttributes        Bb  → runWithSharingRetry（注入）
 *   RL  → ntToUnixNs                 OL  → unixToNt
 *   H3t → bigStatFromNt              j3t → numberStats
 *   zf  → statFromHandle             SS  → isSymlinkAttributes
 *   PL  → attributesWithReparseTag   z3t → logIdentityBridge
 *   q0e → isUncPathForHold           Z0e → bringUpWin32HandleBackend
 *   V0e → logWin32Aux                $g  → fsSync
 *   p9  → DIR_TRAVERSE_ACCESS        D3t → TRAVERSE_ONLY_ACCESS
 *   rA  → DIR_OPEN_OPTIONS           yS  → OPEN_OPTIONS
 *   M3t → LINK_REFUSAL_STATUS        U3t → TRAILING_DOTS_SPACES_RE（在 anchorFsTypes）
 *   oA  → READ_ATTR_ACCESS           bS  → WRITE_CHUNK（1048576）
 *   K0e → READ_CHUNK（262144）       F3t → WRITE_FLAGS_MASK
 *   $3t → NO_WRITE_FLAGS             Y0e → NT_EPOCH_DELTA（116444736000000000n）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 日志串逐字："anchor: ntdll reached through Bun.ant.windowsFsAt"、
 *     "anchor: no Windows backend, Bun.ant.windowsFsAt unavailable (...)"、
 *     "anchor (win32): ..." 系列（适配器/身份桥/bring-up/关闭辅助）
 *   - 错误串："Windows file-system call failed"、
 *     "not an absolute Windows drive or network-share path"、
 *     "symbolic link target too long for a reparse point"、
 *     "directory-relative names must be a plain file name: not '.', '..',
 *     and no separator or ':'"、"not in this runtime"
 *   - NTSTATUS→errno 映射表逐字（T3t）
 */

import * as fsSync from "fs";

import {
  anchoredFsError,
  AdaptedWindowsFsAt,
  AnchorBigIntStats,
  AnchorHostEnv,
  AnchorOps,
  AnchorStats,
  NtHandle,
  NtOpenOptions,
  realpathRootForEnv,
  TreeAnchorRoot,
  validatePlainFileName,
  WindowsFsAtApi,
  WinCreateAndOpenHandle,
  WinReadHandle,
  AnchorLogSink,
  setAnchorLogSink,
} from "./anchorFsTypes";

// ============================================================================
// NT 常量与状态码（u9 init @30142-30227）
// ============================================================================

/** `In`（@30158-30171）：NT 访问掩码（逐字）。 */
export const NT_ACCESS = {
  DELETE: 65536,
  READ_CONTROL: 131072,
  SYNCHRONIZE: 1048576,
  FILE_LIST_DIRECTORY: 1,
  FILE_READ_DATA: 1,
  FILE_WRITE_DATA: 2,
  FILE_APPEND_DATA: 4,
  FILE_READ_EA: 8,
  FILE_WRITE_EA: 16,
  FILE_TRAVERSE: 32,
  FILE_READ_ATTRIBUTES: 128,
  FILE_WRITE_ATTRIBUTES: 256,
} as const;

/** `a9`（@30172）：读侧掩码组合。 */
export const NT_READ_ACCESS =
  NT_ACCESS.READ_CONTROL | NT_ACCESS.FILE_READ_DATA | NT_ACCESS.FILE_READ_ATTRIBUTES | NT_ACCESS.FILE_READ_EA | NT_ACCESS.SYNCHRONIZE;

/** `kL`（@30173-30176）：写侧掩码组合。 */
export const NT_WRITE_ACCESS =
  NT_ACCESS.READ_CONTROL |
  NT_ACCESS.FILE_WRITE_DATA |
  NT_ACCESS.FILE_WRITE_ATTRIBUTES |
  NT_ACCESS.FILE_WRITE_EA |
  NT_ACCESS.FILE_APPEND_DATA |
  NT_ACCESS.SYNCHRONIZE;

/** `ip`（@30177）：NT 打开 disposition。 */
export const NT_DISPOSITION = { FILE_OPEN: 1, FILE_CREATE: 2 } as const;

/** `di`（@30178-30183）：NT 打开选项。 */
export const NT_OPEN_OPTIONS = {
  FILE_DIRECTORY_FILE: 1,
  FILE_WRITE_THROUGH: 2,
  FILE_SYNCHRONOUS_IO_NONALERT: 32,
  FILE_NON_DIRECTORY_FILE: 64,
  FILE_OPEN_REPARSE_POINT: 2097152,
} as const;

/** `Gr`（@30184-30189）：NT 文件属性。 */
export const NT_FILE_ATTRIBUTES = { READONLY: 1, DIRECTORY: 16, NORMAL: 128, REPARSE_POINT: 1024 } as const;

/** `yt`（@30197-30226）：NTSTATUS 代码（逐字）。 */
export const NTSTATUS = {
  STOPPED_ON_SYMLINK: 2147483693,
  NOT_IMPLEMENTED: 3221225474,
  INVALID_INFO_CLASS: 3221225475,
  INFO_LENGTH_MISMATCH: 3221225476,
  INVALID_HANDLE: 3221225480,
  INVALID_PARAMETER: 3221225485,
  NO_SUCH_FILE: 3221225487,
  INVALID_DEVICE_REQUEST: 3221225488,
  ACCESS_DENIED: 3221225506,
  OBJECT_NAME_INVALID: 3221225523,
  OBJECT_NAME_NOT_FOUND: 3221225524,
  OBJECT_NAME_COLLISION: 3221225525,
  OBJECT_PATH_NOT_FOUND: 3221225530,
  OBJECT_PATH_SYNTAX_BAD: 3221225531,
  SHARING_VIOLATION: 3221225539,
  FILE_LOCK_CONFLICT: 3221225556,
  DELETE_PENDING: 3221225558,
  DISK_FULL: 3221225599,
  MEDIA_WRITE_PROTECTED: 3221225634,
  FILE_IS_A_DIRECTORY: 3221225658,
  NOT_SUPPORTED: 3221225659,
  NOT_SAME_DEVICE: 3221225684,
  DIRECTORY_NOT_EMPTY: 3221225729,
  NOT_A_DIRECTORY: 3221225731,
  NAME_TOO_LONG: 3221225734,
  CANNOT_DELETE: 3221225761,
  FILE_DELETED: 3221225763,
  INVALID_LEVEL: 3221225800,
  USER_MAPPED_FILE: 3221226051,
  TOO_MANY_LINKS: 3221226085,
  REPARSE_POINT_ENCOUNTERED: 3221226763,
  BAD_NETWORK_PATH: 3221225662,
  BAD_NETWORK_NAME: 3221225676,
  PRIVILEGE_NOT_HELD: 3221225569,
  IO_REPARSE_TAG_NOT_HANDLED: 3221226105,
  NOT_A_REPARSE_POINT: 3221226101,
  IO_REPARSE_DATA_INVALID: 3221226104,
  NO_MEMORY: 3221225495,
  INSUFFICIENT_RESOURCES: 3221225626,
  DEVICE_NOT_READY: 3221225635,
  IO_TIMEOUT: 3221225653,
  TOO_MANY_OPENED_FILES: 3221225759,
  IO_DEVICE_ERROR: 3221225861,
} as const;

/** `T3t`（@30227-30267）：NTSTATUS → node errno 映射（逐字）。 */
export const NTSTATUS_TO_ERRNO: ReadonlyMap<number, string> = new Map([
  [NTSTATUS.NO_SUCH_FILE, "ENOENT"],
  [NTSTATUS.OBJECT_NAME_NOT_FOUND, "ENOENT"],
  [NTSTATUS.OBJECT_PATH_NOT_FOUND, "ENOENT"],
  [NTSTATUS.OBJECT_NAME_INVALID, "EINVAL"],
  [NTSTATUS.OBJECT_PATH_SYNTAX_BAD, "EINVAL"],
  [NTSTATUS.OBJECT_NAME_COLLISION, "EEXIST"],
  [NTSTATUS.ACCESS_DENIED, "EPERM"],
  [NTSTATUS.CANNOT_DELETE, "EPERM"],
  [NTSTATUS.DELETE_PENDING, "EPERM"],
  [NTSTATUS.SHARING_VIOLATION, "EBUSY"],
  [NTSTATUS.FILE_LOCK_CONFLICT, "EBUSY"],
  [NTSTATUS.USER_MAPPED_FILE, "EBUSY"],
  [NTSTATUS.FILE_DELETED, "ENOENT"],
  [NTSTATUS.TOO_MANY_LINKS, "EMLINK"],
  [NTSTATUS.INVALID_HANDLE, "EBADF"],
  [NTSTATUS.NOT_A_DIRECTORY, "ENOTDIR"],
  [NTSTATUS.FILE_IS_A_DIRECTORY, "EISDIR"],
  [NTSTATUS.DIRECTORY_NOT_EMPTY, "ENOTEMPTY"],
  [NTSTATUS.NOT_SAME_DEVICE, "EXDEV"],
  [NTSTATUS.STOPPED_ON_SYMLINK, "ELOOP"],
  [NTSTATUS.REPARSE_POINT_ENCOUNTERED, "ELOOP"],
  [NTSTATUS.IO_REPARSE_TAG_NOT_HANDLED, "ELOOP"],
  [NTSTATUS.NOT_A_REPARSE_POINT, "EINVAL"],
  [NTSTATUS.IO_REPARSE_DATA_INVALID, "EINVAL"],
  [NTSTATUS.BAD_NETWORK_PATH, "ENOENT"],
  [NTSTATUS.BAD_NETWORK_NAME, "ENOENT"],
  [NTSTATUS.PRIVILEGE_NOT_HELD, "EPERM"],
  [NTSTATUS.DISK_FULL, "ENOSPC"],
  [NTSTATUS.MEDIA_WRITE_PROTECTED, "EROFS"],
  [NTSTATUS.NAME_TOO_LONG, "ENAMETOOLONG"],
  [NTSTATUS.NOT_SUPPORTED, "ENOTSUP"],
  [NTSTATUS.NOT_IMPLEMENTED, "ENOTSUP"],
  [NTSTATUS.INVALID_DEVICE_REQUEST, "ENOTSUP"],
  [NTSTATUS.INVALID_INFO_CLASS, "ENOTSUP"],
  [NTSTATUS.INVALID_LEVEL, "ENOTSUP"],
  [NTSTATUS.INVALID_PARAMETER, "EINVAL"],
  [NTSTATUS.INFO_LENGTH_MISMATCH, "EINVAL"],
  [NTSTATUS.NO_MEMORY, "ENOMEM"],
  [NTSTATUS.INSUFFICIENT_RESOURCES, "ENOMEM"],
  [NTSTATUS.TOO_MANY_OPENED_FILES, "EMFILE"],
  [NTSTATUS.IO_DEVICE_ERROR, "EIO"],
  [NTSTATUS.DEVICE_NOT_READY, "EAGAIN"],
  [NTSTATUS.IO_TIMEOUT, "ETIMEDOUT"],
]);

/** `l9`（@30144）：FILE_REMOTE_DEVICE_CHARACTERISTIC（逐字 16）。 */
export const FILE_REMOTE_DEVICE_CHARACTERISTIC = 16;
/** `x3t`（@30145）：IO_REPARSE_TAG_SYMLINK。 */
export const IO_REPARSE_TAG_SYMLINK = 2684354572;
/** `A3t`（@30146）：MAXIMUM_REPARSE_DATA_BUFFER_SIZE。 */
export const MAXIMUM_REPARSE_DATA_BUFFER_SIZE = 16384;
/** `TL`（@30147）：reparse 头大小。 */
export const REPARSE_HEADER_SIZE = 8;
/** `s9`（@30148）：symlink 路径缓冲头大小。 */
export const SYMLINK_PATH_HEADER_SIZE = 12;
/** `Y0e`（@30873）：NT 纪元差（1601→1970，100ns tick）。 */
export const NT_EPOCH_DELTA = 116444736000000000n;

// ============================================================================
// 错误助手（c9/k3t/yc/M0e @29973-29992）
// ============================================================================

/** `c9`（@29973-29975）：Microsoft 定义 reparse tag（高位 0x20000000）。 */
export function isMicrosoftReparseTag(reparseTag: number): boolean {
  return (reparseTag & 536870912) !== 0;
}

/** `k3t`（@29976-29983）：NT status → node 风格错误（code/syscall/status）。 */
export function toNodeFsError(syscall: string, status: number): Error & { code: string; syscall: string; status: number } {
  let code = NTSTATUS_TO_ERRNO.get(status >>> 0) ?? "EUNKNOWN";
  return Object.assign(Error("Windows file-system call failed"), { code, syscall, status }) as Error & {
    code: string;
    syscall: string;
    status: number;
  };
}

/** `yc`（@29984-29986）：从错误对象读 NT status。 */
export function statusOf(error: unknown): number | undefined {
  return typeof error === "object" && error !== null && "status" in error && typeof (error as { status: unknown }).status === "number"
    ? (error as { status: number }).status
    : void 0;
}

/** `M0e`（@29987-29997）：状态是否属于"此实现不支持"类。 */
export function isUnsupportedStatus(error: unknown): boolean {
  let status = statusOf(error);
  return (
    status === NTSTATUS.NOT_IMPLEMENTED ||
    status === NTSTATUS.INVALID_INFO_CLASS ||
    status === NTSTATUS.INVALID_PARAMETER ||
    status === NTSTATUS.NOT_SUPPORTED ||
    status === NTSTATUS.INVALID_DEVICE_REQUEST ||
    status === NTSTATUS.INVALID_LEVEL
  );
}

// ============================================================================
// nA / U0e / F0e（@29998-30019）：NT 路径与 reparse buffer
// ============================================================================

/** `nA`（@29998-30007）：Win32 绝对路径 → NT 路径（\\??\\ / \\??\\UNC\\）。 */
export function toNtPath(pathText: string): string {
  let stripped =
    pathText.startsWith("\\\\?\\UNC\\")
      ? "\\\\" + pathText.slice(8)
      : pathText.startsWith("\\\\?\\")
        ? pathText.slice(4)
        : pathText;
  let plain = !stripped.includes("/") && !/(^|\\)\.\.?(\\|$)/.test(stripped);
  if (plain && /^[a-zA-Z]:\\/.test(stripped)) return "\\??\\" + stripped;
  if (plain && /^\\\\[^\\?.][^\\]*\\[^\\]+/.test(stripped)) return "\\??\\UNC\\" + stripped.slice(2);
  throw Object.assign(Error("not an absolute Windows drive or network-share path"), { code: "EINVAL" });
}

/** `U0e`（@30008-30017）：symlink 目标 → IO_REPARSE_TAG_SYMLINK reparse buffer。 */
export function buildReparsePointBuffer(target: string): Buffer {
  let substitute = Buffer.from(toNtPath(target), "utf16le");
  let print = Buffer.from(stripNtPrefixFromSymlinkTarget(toNtPath(target)), "utf16le");
  let payloadLength = SYMLINK_PATH_HEADER_SIZE + substitute.length + print.length;
  if (REPARSE_HEADER_SIZE + payloadLength > MAXIMUM_REPARSE_DATA_BUFFER_SIZE)
    throw Object.assign(Error("symbolic link target too long for a reparse point"), { code: "ENAMETOOLONG" });
  let buffer = Buffer.alloc(REPARSE_HEADER_SIZE + payloadLength);
  buffer.writeUInt32LE(IO_REPARSE_TAG_SYMLINK, 0);
  buffer.writeUInt16LE(payloadLength, 4);
  buffer.writeUInt16LE(0, 8);
  buffer.writeUInt16LE(substitute.length, 10);
  buffer.writeUInt16LE(substitute.length, 12);
  buffer.writeUInt16LE(print.length, 14);
  buffer.writeUInt32LE(0, 16);
  substitute.copy(buffer, REPARSE_HEADER_SIZE + SYMLINK_PATH_HEADER_SIZE);
  print.copy(buffer, REPARSE_HEADER_SIZE + SYMLINK_PATH_HEADER_SIZE + substitute.length);
  return buffer;
}

/** `F0e`（@30018-30022）：symlink 打印目标去掉 \\??\\ 前缀。 */
export function stripNtPrefixFromSymlinkTarget(ntPath: string): string {
  if (/^\\\?\?\\UNC\\/i.test(ntPath)) return "\\\\" + ntPath.slice(8);
  return /^\\\?\?\\[A-Za-z]:/.test(ntPath) ? ntPath.slice(4) : ntPath;
}

// ============================================================================
// $0e / ui / R3t（@30024-30141）：ntdll 后端获取与适配
// ============================================================================

// 日志注入面（`we`，bundle [8089]）
let winLog: AnchorLogSink = { logDebug() {}, logError() {} };
export function setAnchorWinLogSink(sink: AnchorLogSink): void {
  winLog = sink;
  setAnchorLogSink(sink);
}

/** NT 状态错误形状（包装后抛出的错误）。 */
type NtStatusError = Error & { code?: string; status?: number };

/** `Fg`：缓存的 ntdll 后端（null = 不可用）。 */
let ntdllBackend: AdaptedWindowsFsAt | null | undefined;

/** `$0e`（@30024-30034）：取 Bun.ant.windowsFsAt 并适配；win32 之外为 null。 */
export function getNtdllBackend(): AdaptedWindowsFsAt | null {
  if (ntdllBackend !== void 0) return ntdllBackend;
  if (process.platform !== "win32") {
    ntdllBackend = null;
    return ntdllBackend;
  }
  try {
    ntdllBackend = adaptWindowsFsAt((globalThis as { Bun?: { ant?: { windowsFsAt?: unknown } } }).Bun?.ant?.windowsFsAt as WindowsFsAtApi);
    winLog.logDebug("anchor: ntdll reached through Bun.ant.windowsFsAt");
  } catch (error) {
    winLog.logDebug(`anchor: no Windows backend, Bun.ant.windowsFsAt unavailable (${errorToMessage(error)})`, { level: "warn" });
    ntdllBackend = null;
  }
  return ntdllBackend;
}

/** `Ft`（bundle [112-114]）：error → message。 */
function errorToMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** `ui`（@30036-30046）：把宿主抛出的 NT status 错误翻译为 node 风格错误。 */
function wrapNtdllStatus<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  return (...args: A) => {
    try {
      return fn(...args);
    } catch (error) {
      let status = statusOf(error);
      if (status === void 0) throw error;
      throw toNodeFsError(
        typeof error === "object" && error !== null && "syscall" in error && typeof (error as { syscall: unknown }).syscall === "string"
          ? (error as { syscall: string }).syscall
          : "ntdll",
        status,
      );
    }
  };
}

/** 名字是否为目录内普通名（R3t 内 `u`）。 */
function isPlainNameForHandle(name: string): boolean {
  return name !== "" && name !== "." && name !== ".." && !/[\\/:]/.test(name);
}

/** R3t 内 `d`：目录相对名错误。 */
function directoryRelativeNameError(): Error & { code: string } {
  return Object.assign(
    Error("directory-relative names must be a plain file name: not '.', '..', and no separator or ':'"),
    { code: "EINVAL" },
  ) as Error & { code: string };
}

/** R3t 内 `c`：旧类回退日志。 */
function logOldClassFallback(operation: string, error: unknown): void {
  winLog.logDebug(
    `anchor (win32): ${operation} failed (status 0x${((statusOf(error) ?? 0) >>> 0).toString(16)}); trying the older class`,
  );
}

/**
 * `R3t`（@30048-30141）：把 Bun.ant.windowsFsAt 适配为带名字校验/回退语义的
 * ntdll 后端。
 */
export function adaptWindowsFsAt(raw: WindowsFsAtApi | undefined | null): AdaptedWindowsFsAt {
  if (typeof raw?.open !== "function") throw Error("not in this runtime");
  let deleteByHandle = wrapNtdllStatus(raw.deleteByHandle);
  let renameByHandle = wrapNtdllStatus(raw.renameByHandle);
  let queryAttributes = wrapNtdllStatus(raw.queryAttributes);
  let setAttributes = wrapNtdllStatus(raw.setAttributes);
  let listDirectory = wrapNtdllStatus(raw.listDirectory);
  let open = wrapNtdllStatus(raw.open);
  let linkByHandle = wrapNtdllStatus(raw.linkByHandle);
  let readSymlink = wrapNtdllStatus(raw.readSymlink);
  return {
    open: (dir, name, opts) => {
      if (dir !== 0 && !isPlainNameForHandle(name)) throw directoryRelativeNameError();
      return open(dir, name, opts);
    },
    close: wrapNtdllStatus(raw.close),
    write: wrapNtdllStatus(raw.write),
    read: wrapNtdllStatus(raw.read),
    queryInformation: wrapNtdllStatus(raw.queryInformation),
    queryAttributes,
    queryAttributeTag: wrapNtdllStatus(raw.queryAttributeTag),
    queryId: wrapNtdllStatus(raw.queryId),
    queryVolume: wrapNtdllStatus(raw.queryVolume),
    queryDevice: wrapNtdllStatus(raw.queryDevice),
    deleteByHandle: (handle) => {
      try {
        deleteByHandle(handle, true);
        return;
      } catch (error) {
        if (!isUnsupportedStatus(error) && statusOf(error) !== NTSTATUS.CANNOT_DELETE) throw error;
        logOldClassFallback("FileDispositionInformationEx", error);
      }
      try {
        deleteByHandle(handle, false);
      } catch (error) {
        if (statusOf(error) !== NTSTATUS.CANNOT_DELETE) throw error;
        let attributes = queryAttributes(handle);
        if ((attributes & NT_FILE_ATTRIBUTES.READONLY) === 0) throw error;
        setAttributes(handle, (attributes & ~NT_FILE_ATTRIBUTES.READONLY) === 0 ? NT_FILE_ATTRIBUTES.NORMAL : attributes & ~NT_FILE_ATTRIBUTES.READONLY);
        try {
          deleteByHandle(handle, false);
        } catch (retryError) {
          try {
            setAttributes(handle, attributes);
          } catch {}
          throw retryError;
        }
      }
    },
    renameByHandle: (handle, dir, name, replaceExisting) => {
      if (!isPlainNameForHandle(name)) throw directoryRelativeNameError();
      try {
        renameByHandle(handle, dir, name, replaceExisting, true);
        return;
      } catch (error) {
        if (!isUnsupportedStatus(error)) throw error;
        logOldClassFallback("FileRenameInformationEx", error);
      }
      renameByHandle(handle, dir, name, replaceExisting, false);
    },
    linkByHandle: (handle, dir, name) => {
      if (!isPlainNameForHandle(name)) throw directoryRelativeNameError();
      linkByHandle(handle, dir, name);
    },
    setAttributes,
    setTimes: wrapNtdllStatus(raw.setTimes),
    setSymlink: wrapNtdllStatus(raw.setSymlink),
    readSymlink: (handle) => stripNtPrefixFromSymlinkTarget(readSymlink(handle)),
    listDirectory: (handle, bound) => listDirectory(handle, bound === void 0 ? void 0 : bound >= 0 ? Math.min(Math.floor(bound), 4294967295) : 0),
    openHandleCount: raw.openHandleCount,
  };
}

// ============================================================================
// ino/属性助手（z0e/d9/W0e @30277-30290）
// ============================================================================

/** `z0e`（@30277-30279）：把 2^64 补码负 ino 归一。 */
export function normalizeIno(ino: bigint): bigint {
  return ino >= -(2n ** 63n) && ino < -1n ? ino + 2n ** 64n : ino;
}

/** `d9`（@30280-30282）：归一后 ino 相等。 */
export function inoEquals(a: bigint, b: bigint): boolean {
  return normalizeIno(a) === normalizeIno(b);
}

/** `G0e`（@30283）：noop。 */
export const noop = (): void => {};

/** `N3t`/`L3t`（@30857-30858）：offline 属性位（FILE_ATTRIBUTE_RECALL_ON_*）。 */
const ATTRIBUTE_OFFLINE_MASK = 4194304;
const ATTRIBUTE_RECALL_MASK = 4096;

/** `W0e`（@30285-30287）：文件是否 offline（云占位/再调用属性）。 */
export function isOfflineAttributes(attributes: number): boolean {
  return (attributes & ATTRIBUTE_OFFLINE_MASK) !== 0 || ((attributes & ATTRIBUTE_RECALL_MASK) !== 0 && (attributes & NT_FILE_ATTRIBUTES.REPARSE_POINT) !== 0);
}

// ============================================================================
// 时间/stat 助手（RL/OL/H3t/j3t/zf/SS/PL @30330-30418）
// ============================================================================

/** `RL`（@30330-30332）：NT 100ns tick → Unix 纳秒。 */
export function ntToUnixNs(ntTicks: bigint): bigint {
  return (ntTicks - NT_EPOCH_DELTA) * 100n;
}

/** `OL`（@30333-30335）：Unix 秒（浮点） → NT tick。 */
export function unixToNt(seconds: number): bigint {
  return BigInt(Math.round(seconds * 1e6)) * 10n + NT_EPOCH_DELTA;
}

/** `H3t`（@30337-30383）：句柄信息 → bigint stat。 */
export function bigStatFromNt(dev: bigint, info: HandleStatSource, times: { atimeNs: bigint; birthtimeNs: bigint }, allocation: bigint): AnchorBigIntStats {
  let reparse = (info.attributes & NT_FILE_ATTRIBUTES.REPARSE_POINT) !== 0 && isMicrosoftReparseTag(info.reparseTag);
  let directory = !reparse && (info.attributes & NT_FILE_ATTRIBUTES.DIRECTORY) !== 0;
  let mode = reparse ? 0o120000n : directory ? 0o040000n : 0o100000n;
  let permissions = (info.attributes & NT_FILE_ATTRIBUTES.READONLY) !== 0 ? 0o444n : 0o666n;
  let toMs = (ns: bigint) => Number(ns / 1000000n);
  let toDate = (ns: bigint) => new Date(Number(ns / 1000000n));
  return {
    dev,
    ino: info.ino,
    mode: mode | permissions,
    nlink: info.nlink,
    uid: 0n,
    gid: 0n,
    rdev: 0n,
    size: directory ? 0n : info.size,
    blksize: 4096n,
    blocks: allocation / 512n,
    atimeMs: toMs(times.atimeNs),
    mtimeMs: toMs(info.mtimeNs),
    ctimeMs: toMs(info.ctimeNs),
    birthtimeMs: toMs(times.birthtimeNs),
    atimeNs: times.atimeNs,
    mtimeNs: info.mtimeNs,
    ctimeNs: info.ctimeNs,
    birthtimeNs: times.birthtimeNs,
    atime: toDate(times.atimeNs),
    mtime: toDate(info.mtimeNs),
    ctime: toDate(info.ctimeNs),
    birthtime: toDate(times.birthtimeNs),
    isFile: () => !reparse && !directory,
    isDirectory: () => directory,
    isSymbolicLink: () => reparse,
    isBlockDevice: () => false,
    isCharacterDevice: () => false,
    isFIFO: () => false,
    isSocket: () => false,
  };
}

/** zf/H3t 消费的句柄信息形状。 */
interface HandleStatSource {
  attributes: number;
  reparseTag: number;
  ino: bigint;
  size: bigint;
  nlink: bigint;
  mtimeNs: bigint;
  ctimeNs: bigint;
}

/** `j3t`（@30385-30403）：bigint stat → number 化 stat。 */
export function numberStats(big: AnchorBigIntStats): AnchorStats {
  let toNumber = (value: bigint | number): number => Number(value);
  return {
    dev: toNumber(big.dev),
    ino: toNumber(big.ino),
    mode: toNumber(big.mode),
    nlink: toNumber(big.nlink),
    uid: 0,
    gid: 0,
    rdev: 0,
    size: toNumber(big.size),
    blksize: toNumber(big.blksize),
    blocks: toNumber(big.blocks),
    atimeMs: toNumber(big.atimeNs) / 1e6,
    mtimeMs: toNumber(big.mtimeNs) / 1e6,
    ctimeMs: toNumber(big.ctimeNs) / 1e6,
    birthtimeMs: toNumber(big.birthtimeNs) / 1e6,
    atime: big.atime,
    mtime: big.mtime,
    ctime: big.ctime,
    birthtime: big.birthtime,
    isFile: () => big.isFile(),
    isDirectory: () => big.isDirectory(),
    isSymbolicLink: () => big.isSymbolicLink(),
    isBlockDevice: () => false,
    isCharacterDevice: () => false,
    isFIFO: () => false,
    isSocket: () => false,
  } as unknown as AnchorStats;
}

/** `zf`（@30405-30422）：句柄 → 身份/时间信息 + stats 组装器。 */
export function statFromHandle(api: WindowsFsAtApi, handle: NtHandle): {
  dev32: bigint;
  dev64: number | null;
  ino: bigint;
  size: bigint;
  nlink: bigint;
  mtimeNs: bigint;
  ctimeNs: bigint;
  attributes: number;
  reparseTag: number;
  stats: (device: "serial32" | "serial64") => AnchorBigIntStats;
} {
  let information = api.queryInformation(handle);
  let reparseTag = (information.attributes & NT_FILE_ATTRIBUTES.REPARSE_POINT) !== 0 ? api.queryAttributeTag(handle).reparseTag : 0;
  let id = api.queryId(handle);
  let volume = api.queryVolume(handle);
  let source = {
    dev32: BigInt(volume.serialNumber),
    dev64: id?.volumeSerialNumber ?? null,
    ino: information.indexNumber,
    size: information.size,
    nlink: BigInt(information.numberOfLinks),
    mtimeNs: ntToUnixNs(information.lastWriteTime),
    ctimeNs: ntToUnixNs(information.changeTime),
    attributes: information.attributes,
    reparseTag,
  };
  let times = { atimeNs: ntToUnixNs(information.lastAccessTime), birthtimeNs: ntToUnixNs(information.creationTime) };
  return {
    ...source,
    stats: (device) => bigStatFromNt(device === "serial64" && source.dev64 !== null ? BigInt(source.dev64) : source.dev32, source, times, information.allocationSize),
  };
}

/** `SS`（@30424-30426）：信息是否为符号链接。 */
export function isSymlinkAttributes(info: { attributes: number; reparseTag: number }): boolean {
  return (info.attributes & NT_FILE_ATTRIBUTES.REPARSE_POINT) !== 0 && isMicrosoftReparseTag(info.reparseTag);
}

/** `PL`（@30427-30430）：句柄 → { attributes, reparseTag }。 */
export function attributesWithReparseTag(api: WindowsFsAtApi, handle: NtHandle): { attributes: number; reparseTag: number } {
  let attributes = api.queryAttributes(handle);
  return (attributes & NT_FILE_ATTRIBUTES.REPARSE_POINT) !== 0 ? api.queryAttributeTag(handle) : { attributes, reparseTag: 0 };
}

/** `z3t`（@30432-30440）：bun 与 NT 身份的桥接日志（dev/ino 对齐方式）。 */
export function logIdentityBridge(identity: { dev32: bigint; dev64: number | null; ino: bigint }, bunStat: { dev: bigint; ino: bigint }): "serial32" | "serial64" | null {
  let matchesSerial = (serial: bigint | null) => serial !== null && bunStat.ino !== 0n && bunStat.dev === serial && inoEquals(bunStat.ino, identity.ino);
  let bridge: "serial32" | "serial64" | null = matchesSerial(identity.dev32) ? "serial32" : identity.dev64 !== null && matchesSerial(BigInt(identity.dev64)) ? "serial64" : null;
  winLog.logDebug(
    `anchor (win32): identity bridge ${bridge ?? "none"} — bun dev=${bunStat.dev} ino=${bunStat.ino}; nt serial32=${identity.dev32} serial64=${identity.dev64 ?? "n/a"} index=${identity.ino}`,
  );
  return bridge;
}

/** `q0e`（@30442-30444）：UNC 路径判定（含 \\??\\UNC\\）。 */
export function isUncPathForHold(pathText: string): boolean {
  return /^\\\\\?\\UNC\\/i.test(pathText) || (pathText.startsWith("\\\\") && !pathText.startsWith("\\\\?\\") && !pathText.startsWith("\\\\."));
}

// ============================================================================
// X0e init 常量（@30852-30877）
// ============================================================================

/** `p9`（@30857）：目录遍历/读属性访问。 */
export const DIR_TRAVERSE_ACCESS =
  NT_ACCESS.FILE_LIST_DIRECTORY | NT_ACCESS.FILE_TRAVERSE | NT_ACCESS.FILE_READ_ATTRIBUTES | NT_ACCESS.SYNCHRONIZE;
/** `D3t`（@30858）：仅遍历+读属性（pass-through 目录）。 */
export const TRAVERSE_ONLY_ACCESS = NT_ACCESS.FILE_TRAVERSE | NT_ACCESS.FILE_READ_ATTRIBUTES | NT_ACCESS.SYNCHRONIZE;
/** `rA`（@30859）：目录打开选项。 */
export const DIR_OPEN_OPTIONS = NT_OPEN_OPTIONS.FILE_DIRECTORY_FILE | NT_OPEN_OPTIONS.FILE_OPEN_REPARSE_POINT | NT_OPEN_OPTIONS.FILE_SYNCHRONOUS_IO_NONALERT;
/** `yS`（@30860）：普通打开选项。 */
export const OPEN_OPTIONS = NT_OPEN_OPTIONS.FILE_OPEN_REPARSE_POINT | NT_OPEN_OPTIONS.FILE_SYNCHRONOUS_IO_NONALERT;
/** `M3t`（@30861）：filter-served 文件二次开入的 link 拒绝状态集合。 */
export const LINK_REFUSAL_STATUS = new Set([2147483693, 3221226763]);
/** `oA`（@30856）：读属性访问。 */
export const READ_ATTR_ACCESS = NT_ACCESS.FILE_READ_ATTRIBUTES | NT_ACCESS.SYNCHRONIZE;
/** `bS`（@30867）：写入块大小（1048576）。 */
export const WRITE_CHUNK = 1048576;
/** `K0e`（@30868）：读取块大小（262144）。 */
export const READ_CHUNK = 262144;
/** `F3t`（@30869）：允许的写标志掩码。 */
export const WRITE_FLAGS_MASK =
  fsSync.constants.O_WRONLY | fsSync.constants.O_RDWR | fsSync.constants.O_APPEND | fsSync.constants.O_TRUNC;
/** `$3t`（@30870）：anchored open 从不写入（NOFOLLOW/NONBLOCK 透传）。 */
export const NO_WRITE_FLAGS = (fsSync.constants.O_NOFOLLOW ?? 0) | (fsSync.constants.O_NONBLOCK ?? 0);

// ============================================================================
// Bb 注入点（共享冲突重试，@25297-25309 的 `jd` 模块，本区间外）
// ============================================================================

/** `Bb` 注入点：默认不重试直通（[还原省略] wr/backoff/可重试判定）。 */
export let runWithSharingRetry: <R>(operation: () => Promise<R>) => Promise<R> = async (operation) => operation();
export function setSharingRetryRunner(runner: <R>(operation: () => Promise<R>) => Promise<R>): void {
  runWithSharingRetry = runner;
}

// ============================================================================
// Z0e（@30446-30851）：win32 句柄后端 bring-up
// ============================================================================

/** Z0e 的 4 参数形态：env、ntdll api、state{realRoot}。 */
export interface Win32BackendState {
  realRoot: string;
  isRootNameExchangeable?: boolean;
}

/** bring-up 结果（unanchored 原因或句柄后端）。 */
export type Win32BringUp =
  | { unanchored: "remote_volume" | "unstable_identity" | "bring_up_failed" }
  | { root: TreeAnchorRoot; held: NtHandle; ops: AnchorOps<NtHandle> };

/**
 * `Z0e`（@30446-30851）：打开根句柄、排除远程卷、校验身份桥，构造句柄化
 * ops 集。所有可观察日志串逐字保留。
 */
export async function bringUpWin32HandleBackend(env: AnchorHostEnv, api: AdaptedWindowsFsAt, state: Win32BringUpState): Promise<Win32BringUp> {
  let { realRoot } = state;
  if (isUncPathForHold(realRoot)) {
    winLog.logDebug("anchor (win32): the root is on a network share: no anchored backend here");
    return { unanchored: "remote_volume" };
  }
  let rootHandle: NtHandle = 0;
  let deviceKind: "serial32" | "serial64" | undefined;
  try {
    rootHandle = api.open(0, toNtPath(realRoot), { access: DIR_TRAVERSE_ACCESS, disposition: NT_DISPOSITION.FILE_OPEN, options: DIR_OPEN_OPTIONS });
    if ((api.queryDevice(rootHandle).characteristics & FILE_REMOTE_DEVICE_CHARACTERISTIC) !== 0) {
      api.close(rootHandle);
      winLog.logDebug("anchor (win32): the root is on a remote volume: no anchored backend here");
      return { unanchored: "remote_volume" };
    }
    let identity = statFromHandle(api, rootHandle);
    if (isSymlinkAttributes(identity)) throw anchoredFsError("ELOOP");
    if ((await realpathRootForEnv(env, state)) !== realRoot) throw anchoredFsError("WORKING_ROOT_NOT_CANONICAL");
    let bridge = logIdentityBridge(identity, await env.fs.lstat(realRoot, { bigint: true }));
    if (bridge === null) {
      api.close(rootHandle);
      return { unanchored: "unstable_identity" };
    }
    deviceKind = bridge;
  } catch (error) {
    if (rootHandle !== 0) api.close(rootHandle);
    let code = errorCodeOf(error);
    if (
      code === "ENOENT" ||
      code === "ENOTDIR" ||
      code === "ELOOP" ||
      code === "EPERM" ||
      code === "WORKING_ROOT_NOT_CANONICAL" ||
      code === "EBUSY" ||
      code === "EMFILE" ||
      code === "ENFILE" ||
      code === "ENOMEM" ||
      code === "EAGAIN" ||
      code === "ETIMEDOUT" ||
      code === "EIO"
    )
      throw error;
    winLog.logDebug(
      `anchor (win32): bring-up failed (${code ?? "no code"}, status 0x${(statusOf(error) ?? 0).toString(16)}): no anchored backend here`,
      { level: "warn" },
    );
    return { unanchored: "bring_up_failed" };
  }
  // —— 以下为 Z0e 的 ops 闭包（变量名对齐原文：a/l/c/u/d/p/f/m/h/b/_/v/S/E/C/A）——
  let openByName = (dir: NtHandle, name: string, access: number, options: number, dontReparse = false): NtHandle =>
    api.open(dir, validatePlainFileName(name, dontReparse), { access, disposition: NT_DISPOSITION.FILE_OPEN, options });
  let withHandle = async <R>(dir: NtHandle, name: string, access: number, options: number, run: (handle: NtHandle) => R | Promise<R>): Promise<R> => {
    let handle = openByName(dir, name, access, options);
    try {
      return await run(handle);
    } finally {
      api.close(handle);
    }
  };
  let lstatHandle = (dir: NtHandle, name: string) =>
    withHandle(dir, name, READ_ATTR_ACCESS, OPEN_OPTIONS, (handle) => statFromHandle(api, handle).stats(deviceKind as "serial32" | "serial64"));
  let openFile = async (dir: NtHandle, name: string, flags: number): Promise<WinReadHandle> => {
    if ((flags & ~NO_WRITE_FLAGS & WRITE_FLAGS_MASK) !== 0) throw Error("anchored open never writes on this backend");
    let handle = openReadable(dir, name, OPEN_OPTIONS, false);
    try {
      let attributes = attributesWithReparseTag(api, handle);
      if (isSymlinkAttributes(attributes)) throw anchoredFsError("ELOOP");
      if ((attributes.attributes & NT_FILE_ATTRIBUTES.DIRECTORY) !== 0) throw anchoredFsError("EISDIR");
      if (isOfflineAttributes(attributes.attributes)) throw anchoredFsError("WORKING_FILE_OFFLINE");
      if ((attributes.attributes & NT_FILE_ATTRIBUTES.REPARSE_POINT) === 0) return makeFileHandle(handle);
    } catch (error) {
      api.close(handle);
      throw error;
    }
    return makeFileHandle(reopenFilterServedFile(dir, name, handle));
  };
  let openReadable = (dir: NtHandle, name: string, options: number, dontReparse: boolean): NtHandle => {
    let attempt = (access: number) => api.open(dir, validatePlainFileName(name), { access, disposition: NT_DISPOSITION.FILE_OPEN, options, dontReparse });
    try {
      return attempt(NT_READ_ACCESS | NT_ACCESS.FILE_WRITE_ATTRIBUTES);
    } catch (error) {
      let code = errorCodeOf(error);
      if (code !== "EPERM" && code !== "EROFS") throw error;
      return attempt(NT_READ_ACCESS);
    }
  };
  let reopenFilterServedFile = (dir: NtHandle, name: string, original: NtHandle): NtHandle => {
    try {
      let reopened: NtHandle;
      try {
        reopened = openReadable(dir, name, NT_OPEN_OPTIONS.FILE_SYNCHRONOUS_IO_NONALERT, true);
      } catch (error) {
        if (LINK_REFUSAL_STATUS.has(statusOf(error) ?? 0)) {
          winLog.logDebug(
            `anchor (win32): a filter-served file's second open met a link refusal (status 0x${(statusOf(error) ?? 0).toString(16)}); reported as a link`,
          );
          throw error;
        }
        throw (
          winLog.logDebug(
            `anchor (win32): a filter-served file could not be reopened for its bytes (${errorCodeOf(error) ?? "no code"}, status 0x${(statusOf(error) ?? 0).toString(16)}); unreadable this round`,
          ),
          anchoredFsError("WORKING_FILE_NOT_SERVED")
        );
      }
      try {
        let information = api.queryInformation(reopened);
        if (isOfflineAttributes(information.attributes)) throw anchoredFsError("WORKING_FILE_OFFLINE");
        if (
          information.indexNumber !== api.queryInformation(original).indexNumber ||
          api.queryVolume(reopened).serialNumber !== api.queryVolume(original).serialNumber
        ) {
          throw (
            winLog.logDebug("anchor (win32): a filter-served file reopened as another file; unreadable this round"),
            anchoredFsError("WORKING_FILE_NOT_SERVED")
          );
        }
        return reopened;
      } catch (error) {
        api.close(reopened);
        throw error;
      }
    } finally {
      api.close(original);
    }
  };
  let makeFileHandle = (handle: NtHandle): WinReadHandle => {
    let closed = false;
    let ensureOpen = (): NtHandle => {
      if (closed) throw anchoredFsError("EBADF");
      return handle;
    };
    let statBig = (): AnchorBigIntStats => statFromHandle(api, ensureOpen()).stats(deviceKind as "serial32" | "serial64");
    async function* readChunks(): AsyncGenerator<Buffer, void, void> {
      for (let position = 0; ; ) {
        let chunk = Buffer.allocUnsafe(READ_CHUNK);
        let bytesRead = api.read(ensureOpen(), chunk, BigInt(position));
        if (bytesRead === 0) return;
        position += bytesRead;
        yield chunk.subarray(0, bytesRead);
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    }
    return {
      stat: async (query) => (query?.bigint === true ? statBig() : numberStats(statBig())),
      read: async (buffer, offset, length, position) => {
        let slice = buffer.subarray(offset, offset + Math.min(length, READ_CHUNK));
        let bytesRead = api.read(ensureOpen(), slice, BigInt(position));
        await new Promise<void>((resolve) => setImmediate(resolve));
        return { bytesRead };
      },
      readFile: async () => {
        let chunks: Buffer[] = [];
        for await (let chunk of readChunks()) chunks.push(chunk);
        return Buffer.concat(chunks);
      },
      createReadStream: () => readChunks(),
      chmod: async (mode) => {
        let attributes = api.queryAttributes(ensureOpen());
        let next = (mode & 128) === 0 ? attributes | NT_FILE_ATTRIBUTES.READONLY : attributes & ~NT_FILE_ATTRIBUTES.READONLY;
        if (next !== attributes) api.setAttributes(ensureOpen(), next === 0 ? NT_FILE_ATTRIBUTES.NORMAL : next);
      },
      utimes: async (atimeMs, mtimeMs) => api.setTimes(ensureOpen(), unixToNt(atimeMs), unixToNt(mtimeMs)),
      close: async () => {
        if (!closed) {
          closed = true;
          api.close(handle);
        }
      },
    };
  };
  let mapHeldBusy = async <R>(operation: () => Promise<R>): Promise<R> => {
    try {
      return await operation();
    } catch (error) {
      throw errorCodeOf(error) === "EBUSY" ? Object.assign(anchoredFsError("WORKING_FILE_HELD"), { cause: error }) : error;
    }
  };
  let withHeldRetry = <R>(operation: () => Promise<R>): Promise<R> => mapHeldBusy(async () => runWithSharingRetry(operation));
  let RENAME_ACCESS = NT_ACCESS.DELETE | NT_ACCESS.FILE_WRITE_ATTRIBUTES | READ_ATTR_ACCESS;
  let statOrNull = (handle: NtHandle): AnchorBigIntStats | null => {
    try {
      return statFromHandle(api, handle).stats(deviceKind as "serial32" | "serial64");
    } catch (error) {
      logWin32Aux("a new file's stat could not be read through its handle, so the folder check goes on without it", error);
      return null;
    }
  };
  let renameOp = (
    dir: NtHandle,
    name: string,
    toDir: NtHandle,
    toName: string,
    replaceAllowed: boolean,
    onPlaced?: (stat: AnchorBigIntStats | null) => Promise<boolean | void> | boolean | void,
  ): Promise<void> =>
    (replaceAllowed ? mapHeldBusy : withHeldRetry)(() =>
      withHandle(dir, name, onPlaced === void 0 ? NT_ACCESS.DELETE | READ_ATTR_ACCESS : RENAME_ACCESS, OPEN_OPTIONS, async (handle) => {
        api.renameByHandle(handle, toDir, validatePlainFileName(toName), replaceAllowed);
        try {
          if ((await onPlaced?.(statOrNull(handle))) === true) api.deleteByHandle(handle);
        } catch (error) {
          logWin32Aux(
            "a renamed file could not be removed through its handle after its folder failed the check, so it stays at its new name",
            error,
          );
        }
      }),
    );
  let linkOp = (dir: NtHandle, name: string, toDir: NtHandle, toName: string): Promise<void> =>
    withHeldRetry(() =>
      withHandle(dir, name, NT_ACCESS.FILE_WRITE_ATTRIBUTES | NT_ACCESS.SYNCHRONIZE, OPEN_OPTIONS, (handle) =>
        api.linkByHandle(handle, toDir, validatePlainFileName(toName)),
      ),
    );
  let unlinkOp = (dir: NtHandle, name: string): Promise<void> =>
    withHeldRetry(() =>
      withHandle(dir, name, RENAME_ACCESS, OPEN_OPTIONS, (handle) => {
        let attributes = attributesWithReparseTag(api, handle);
        if ((attributes.attributes & NT_FILE_ATTRIBUTES.DIRECTORY) !== 0 && !isSymlinkAttributes(attributes)) throw anchoredFsError("EISDIR");
        api.deleteByHandle(handle);
      }),
    );
  let openDirChecked = (dir: NtHandle, name: string, access: number, dontReparse = false): NtHandle => {
    let handle = api.open(dir, name, { access, disposition: NT_DISPOSITION.FILE_OPEN, options: DIR_OPEN_OPTIONS, dontReparse });
    try {
      if (isSymlinkAttributes(attributesWithReparseTag(api, handle))) throw anchoredFsError("ENOTDIR");
      return handle;
    } catch (error) {
      api.close(handle);
      throw error;
    }
  };
  let ops: AnchorOps<NtHandle> = {
    openDir: async (dir, name) => openDirChecked(dir, name, DIR_TRAVERSE_ACCESS),
    openDirToPass: async (dir, name, dontReparse) => openDirChecked(dir, name, TRAVERSE_ONLY_ACCESS, dontReparse),
    mkdir: async (dir, name) => {
      api.close(
        api.open(dir, validatePlainFileName(name), {
          access: READ_ATTR_ACCESS,
          disposition: NT_DISPOSITION.FILE_CREATE,
          options: DIR_OPEN_OPTIONS,
          attributes: NT_FILE_ATTRIBUTES.NORMAL,
        }),
      );
    },
    closeDir: async (handle) => {
      api.close(handle);
    },
    create: async (dir, name, dirs, content, mode, writeThrough, owner, onStatDone) => {
      let handle = api.open(dir, validatePlainFileName(name), {
        access: NT_WRITE_ACCESS | NT_ACCESS.FILE_READ_ATTRIBUTES | NT_ACCESS.DELETE,
        disposition: NT_DISPOSITION.FILE_CREATE,
        options:
          NT_OPEN_OPTIONS.FILE_NON_DIRECTORY_FILE |
          NT_OPEN_OPTIONS.FILE_OPEN_REPARSE_POINT |
          NT_OPEN_OPTIONS.FILE_SYNCHRONOUS_IO_NONALERT |
          (writeThrough ? NT_OPEN_OPTIONS.FILE_WRITE_THROUGH : 0),
        attributes: (mode & 128) === 0 ? NT_FILE_ATTRIBUTES.READONLY : NT_FILE_ATTRIBUTES.NORMAL,
      });
      try {
        for (let offset = 0; offset < content.length; offset += WRITE_CHUNK) {
          api.write(handle, content.subarray(offset, offset + WRITE_CHUNK), BigInt(offset));
          if (offset + WRITE_CHUNK < content.length) await new Promise<void>((resolve) => setImmediate(resolve));
        }
        await onStatDone?.(statOrNull(handle));
      } catch (error) {
        try {
          api.deleteByHandle(handle);
        } catch {}
        api.close(handle);
        throw error;
      }
      api.close(handle);
      void owner;
      void dirs;
    },
    createAndOpen: async (dir, name, dirs, mode) => {
      let handle = api.open(dir, validatePlainFileName(name), {
        access: NT_WRITE_ACCESS | NT_ACCESS.FILE_READ_ATTRIBUTES,
        disposition: NT_DISPOSITION.FILE_CREATE,
        options:
          NT_OPEN_OPTIONS.FILE_NON_DIRECTORY_FILE |
          NT_OPEN_OPTIONS.FILE_OPEN_REPARSE_POINT |
          NT_OPEN_OPTIONS.FILE_SYNCHRONOUS_IO_NONALERT |
          NT_OPEN_OPTIONS.FILE_WRITE_THROUGH,
        attributes: (mode & 128) === 0 ? NT_FILE_ATTRIBUTES.READONLY : NT_FILE_ATTRIBUTES.NORMAL,
      });
      let closed = false;
      let ensureOpen = (): NtHandle => {
        if (closed) throw anchoredFsError("EBADF");
        return handle;
      };
      void dirs;
      let result: WinCreateAndOpenHandle = {
        stat: async () => statFromHandle(api, ensureOpen()).stats(deviceKind as "serial32" | "serial64"),
        writeFile: async (buffer) => {
          for (let offset = 0; offset < buffer.length; offset += WRITE_CHUNK) {
            api.write(ensureOpen(), buffer.subarray(offset, offset + WRITE_CHUNK), BigInt(offset));
            await new Promise<void>((resolve) => setImmediate(resolve));
          }
        },
        write: async (buffer, offset, length, position) => {
          if (![offset, length, position].every((value) => Number.isSafeInteger(value) && value >= 0) || offset + length > buffer.length)
            throw anchoredFsError("EINVAL");
          let slice = buffer.subarray(offset, offset + Math.min(length, WRITE_CHUNK));
          api.write(ensureOpen(), slice, BigInt(position));
          await new Promise<void>((resolve) => setImmediate(resolve));
          return { bytesWritten: slice.length };
        },
        utimes: async (atimeMs, mtimeMs) => api.setTimes(ensureOpen(), unixToNt(atimeMs), unixToNt(mtimeMs)),
        sync: async () => {},
        close: async () => {
          if (!closed) {
            closed = true;
            api.close(handle);
          }
        },
      };
      return result;
    },
    link: linkOp,
    rename: (dir, name, toDir, toName) => renameOp(dir, name, toDir, toName, true),
    renameNoReplace: (dir, name, toDir, toName, onPlaced) => renameOp(dir, name, toDir, toName, false, onPlaced),
    symlink: async (target, dir, name) => {
      buildReparsePointBuffer(target);
      let handle: NtHandle;
      try {
        handle = api.open(dir, validatePlainFileName(name), {
          access: NT_WRITE_ACCESS | NT_ACCESS.FILE_READ_ATTRIBUTES | NT_ACCESS.DELETE,
          disposition: NT_DISPOSITION.FILE_CREATE,
          options: NT_OPEN_OPTIONS.FILE_NON_DIRECTORY_FILE | NT_OPEN_OPTIONS.FILE_OPEN_REPARSE_POINT | NT_OPEN_OPTIONS.FILE_SYNCHRONOUS_IO_NONALERT,
          attributes: NT_FILE_ATTRIBUTES.NORMAL,
        });
      } catch (error) {
        throw errorCodeOf(error) === "EISDIR" ? anchoredFsError("EEXIST") : error;
      }
      try {
        api.setSymlink(handle, target);
      } catch (error) {
        try {
          api.deleteByHandle(handle);
        } catch {}
        api.close(handle);
        throw error;
      }
      api.close(handle);
    },
    readlink: (dir, name) => withHandle(dir, name, READ_ATTR_ACCESS, OPEN_OPTIONS, (handle) => api.readSymlink(handle)),
    unlink: unlinkOp,
    rmdir: (dir, name) =>
      withHandle(dir, name, RENAME_ACCESS, DIR_OPEN_OPTIONS, (handle) => {
        if (isSymlinkAttributes(attributesWithReparseTag(api, handle))) throw anchoredFsError("ENOTDIR");
        api.deleteByHandle(handle);
      }),
    list: async (dir, bound) => api.listDirectory(dir, bound),
    lstat: lstatHandle,
    open: (dir, name, dirs, flags) => openFile(dir, name, flags),
    hold: async (pathText) => {
      let real = await env.fs.realpath(pathText).catch(() => null);
      let root = real !== null && /^[a-zA-Z]:$/.test(real) ? `${real}\\` : real;
      if (root === null || isUncPathForHold(root)) return null;
      let handle: NtHandle;
      try {
        handle = api.open(0, toNtPath(root), { access: DIR_TRAVERSE_ACCESS, disposition: NT_DISPOSITION.FILE_OPEN, options: DIR_OPEN_OPTIONS });
      } catch {
        return null;
      }
      try {
        if ((api.queryDevice(handle).characteristics & FILE_REMOTE_DEVICE_CHARACTERISTIC) !== 0) {
          api.close(handle);
          return null;
        }
        let [identity, bunStat] = await Promise.all([statFromHandle(api, handle), env.fs.lstat(root, { bigint: true })]);
        let stat = identity.stats(deviceKind as "serial32" | "serial64");
        if (isSymlinkAttributes(identity) || !stat.isDirectory() || !bunStat.isDirectory() || stat.ino === 0n || stat.dev !== bunStat.dev || !inoEquals(stat.ino, bunStat.ino)) {
          api.close(handle);
          return null;
        }
      } catch {
        api.close(handle);
        return null;
      }
      return ops.holdOpenedDir(handle, root);
    },
    getHeldDir: (held) => held.dir,
    holdOpenedDir: (handle, realPath) => {
      let closed = false;
      return {
        realPath,
        dir: handle,
        stat: async () => statFromHandle(api, handle).stats(deviceKind as "serial32" | "serial64"),
        close: async () => {
          if (!closed) {
            closed = true;
            api.close(handle);
          }
        },
      };
    },
    renameOut: (dir, name, to, toName) => renameOp(dir, name, to.dir, toName, true),
    renameIn: (from, name, toDir, toName) => renameOp(from.dir, name, toDir, toName, true),
    linkIn: (from, name, toDir, toName) => linkOp(from.dir, name, toDir, toName),
    renameInNoReplace: (from, name, toDir, toName, onPlaced) => renameOp(from.dir, name, toDir, toName, false, onPlaced),
    statIn: (held, name) => lstatHandle(held.dir, name),
    openIn: (held, name, flags) => openFile(held.dir, name, flags),
    unlinkIn: (held, name) => unlinkOp(held.dir, name),
  };
  // 根句柄的关闭面（R 对象 @30780-30790）
  let rootClosed = false;
  let root: TreeAnchorRoot = {
    stat: async () => {
      if (rootClosed) throw anchoredFsError("EBADF");
      return statFromHandle(api, rootHandle).stats(deviceKind as "serial32" | "serial64");
    },
    close: async () => {
      if (!rootClosed) {
        rootClosed = true;
        api.close(rootHandle);
      }
    },
  };
  winLog.logDebug("anchor (win32): held-handle backend up");
  return { root, held: rootHandle, ops };
}

/** Z0e 的 state 形状（realRoot）。 */
export interface Win32BringUpState extends Win32BackendState {}

/** `ge`（@115-119）别名。 */
function errorCodeOf(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string")
    return (error as { code: string }).code;
  return void 0;
}

/**
 * `V0e`（@30812-30821）：非致命辅助操作日志（NT status 与 errno 并列）。
 */
export function logWin32Aux(message: string, error: unknown): void {
  let status = statusOf(error);
  if (status === void 0) {
    winLog.logError(error);
    return;
  }
  winLog.logDebug(`anchor (win32): ${message} (${errorCodeOf(error) ?? "no code"}, status 0x${status.toString(16)})`);
}
