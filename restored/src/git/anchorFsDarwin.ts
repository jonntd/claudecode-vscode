/**
 * anchorFsDarwin —— darwin anchored FS 后端（`Bun.ant.posixFsAt` 的 *at 面；
 * 原始 `uRe`/`dRe`/`d6t`/`p6t`/`pRe`/`f6t`/`m6t`/`o6t`/`i6t`/`c6t`）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [31471-31486]  o6t（getPosixFsAt 探测：globalThis.Bun?.ant?.posixFsAt +
 *                    typeof openat === "function"）、i6t（listWithCap）、
 *                    c6t（fileHandleFromFd：fd → stat/writeFile/chown/chmod/
 *                    sync/close 句柄面）
 *   - [31488-31524]  uRe（loadDarwinAt：错误包装 + rmdirat=unlinkat removeDir +
 *                    readdirat bound；getBeneath 为 once(noop)）
 *   - [31526-31553]  dRe/d6t（darwinNoFollowAnyEnforced：以 "claude-nfa-" 前缀
 *                    mkdtemp 探测 O_NOFOLLOW_ANY 是否强制）
 *   - [31555-31599]  p6t（createInHeldDarwin：getBeneath 绑定检查 + 探测缓存）、
 *                    pRe（probeDarwinHeldCreate 缓存）、f6t（探测本体：
 *                    "claude-held-" mkdtemp，mode/place 对拍）
 *   - [31600-31723]  m6t（createDarwinAtBackend：fstatat/openat 组合的 lstat、
 *                    身份校验 open、held create、bytes 面、forAnchorBeneath）
 *
 * 运行时宿主能力：
 *   - `Bun.ant.posixFsAt` 为 Bun 运行时宿主能力；o6t 经
 *     `globalThis.Bun?.ant?.posixFsAt` 探测（无 Bun 时 null），uRe 为空时
 *     warn-once（u6t）并返回 null → openTreeAnchor 报 "no_ffi"。
 *
 * 原始压缩符号 → 新命名对照表：
 *   o6t → getPosixFsAt          i6t → listWithCap
 *   c6t → fileHandleFromFd      uRe → loadDarwinAt
 *   n   → wrapFileCall          t   → getBeneathOnce（o9(() => {})）
 *   DL  → darwinAtCache         u6t → warnNoPosixFsAt（once）
 *   rw  → isErrnoLike（@133-135）
 *   dRe → darwinNoFollowAnyEnforced   d6t → probeNoFollowAnyEnforced
 *   m9  → O_NOFOLLOW_ANY       vS  → CREATE_EXCL_FLAGS  ap → DIR_OPEN_FLAGS
 *   h9  → os                   yu  → fsPromises
 *   p6t → createInHeldDarwin   pRe → probeDarwinHeldCreate（缓存）
 *   f6t → probeHeldCreate      NL  → fstatAsync  sA → closeAsync
 *   nRe → openAsync            cRe → fsyncAsync  LL → sameFileIdentity
 *   We  → isEnoent（ge(e) === "ENOENT"）
 *   m6t → createDarwinAtBackend
 *   u   → openRelativeToRoot   d   → lstatInDir   p → statByOpen
 *   f   → verifyHandleIdentity  m  → openOrCreate  _  → buildOps
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - mkdtemp 前缀："claude-nfa-"（O_NOFOLLOW_ANY 探测）、
 *     `${tmpdir()}/claude-held-`（held create 探测）
 *   - 日志串逐字："anchor: this runtime has no Bun.ant.posixFsAt, so the macOS
 *     backend cannot come up"、"anchor: O_NOFOLLOW_ANY probe not run (...)"、
 *     "anchor: the probe of the create in a held directory ..., so this ...
 *     creates by full path"、"anchor: ..." 探测分支
 *   - 错误串："a file call failed (see the code and syscall properties)"、
 *     "not the file the held directory names"
 *   - 探测结果："not_bound"/"probe_not_run"/"probe_create_failed"/
 *     "probe_wrong_mode"/"probe_wrong_place"
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as nodeOs from "os";
import * as nodePath from "path";
import * as nodeUtil from "util";

import { getErrorCodeFromUnknown as ge } from "../core/pathSafety";

import {
  anchoredOpError,
  AnchorBigIntStats,
  AnchorHostEnv,
  AnchorOps,
  CLOEXEC_FLAG,
  closeAsync,
  CREATE_EXCL_FLAGS,
  DarwinAtBackend,
  DIR_OPEN_FLAGS,
  fstatAsync,
  fsyncAsync,
  heldFromFd,
  HeldCreateProbeResult,
  holdByRealPath,
  mapParentError,
  maskOwnerMode,
  once,
  openAsync,
  O_NOFOLLOW_ANY,
  OwnerChange,
  sameFileIdentity,
  STAT_SYMLINK_FLAGS,
  WinCreateAndOpenHandle,
  WinReadHandle,
  writeCreatedUnlessMoved,
  anchorLog,
} from "./anchorFsTypes";
import { anchorOver } from "./anchorFs";

// ============================================================================
// o6t / i6t / c6t（@31471-31486）
// ============================================================================

/** `o6t`（@31471-31474）：探测 Bun.ant.posixFsAt（非 win32 且有 openat 才可用）。 */
export function getPosixFsAt(): PosixFsAtLike | null {
  let api = (globalThis as { Bun?: { ant?: { posixFsAt?: unknown } } }).Bun?.ant?.posixFsAt;
  return process.platform !== "win32" && typeof (api as PosixFsAtLike | undefined)?.openat === "function"
    ? (api as PosixFsAtLike)
    : null;
}

/** posixFsAt 原始面（Bun 宿主能力；本地最小形状）。 */
export interface PosixFsAtLike {
  openat(dirFd: number, name: string, flags: number, mode?: number): number;
  mkdirat(dirFd: number, name: string, mode: number): void;
  renameat(oldDirFd: number, oldName: string, newDirFd: number, newName: string): void;
  linkat(oldDirFd: number, oldName: string, newDirFd: number, newName: string): void;
  symlinkat(target: string, dirFd: number, name: string): void;
  readlinkat(dirFd: number, name: string): string;
  unlinkat(dirFd: number, name: string, opts?: { removeDir?: boolean }): void;
  readdirat(dirFd: number, opts?: { maxNames?: number; encoding?: "buffer" }): string[] | Buffer[];
  fstatat?(dirFd: number, name: string): { dev: bigint; ino: bigint } | undefined;
  getBeneath?(): { create(dirFd: number, names: string[], mode: number): number } | undefined;
}

/** `i6t`（@31476-31478）：带 maxNames 上限的 readdirat（负 bound → 空表）。 */
export function listWithCap(api: PosixFsAtLike, dirFd: number, bound: number): string[] {
  return bound >= 0 ? (api.readdirat(dirFd, { maxNames: Math.min(Math.floor(bound), Number.MAX_SAFE_INTEGER) }) as string[]) : [];
}

/** `c6t`（@31480-31486）：fd → 文件句柄面（stat/writeFile/chown/chmod/sync/close）。 */
export function fileHandleFromFd(fd: number) {
  return {
    stat: (options: { bigint?: boolean }) => fstatAsync(fd, options),
    // `l6t(e, t)` = promisify(fs.writeFile)(fd, data) —— fs.writeFile 接受 fd
    writeFile: (buffer: Buffer) => (writeFileAsync as unknown as (fd: number, data: Buffer) => Promise<void>)(fd, buffer),
    chown: (uid: number, gid: number) => fchownShim(fd, uid, gid),
    chmod: (mode: number) => fchmodShim(fd, mode),
    sync: () => fsyncAsync(fd),
    close: () => closeAsync(fd),
  };
}

// promisify 的写入/chown/chmod（l6t/s6t/a6t 面；c6t 内为 fd 面）
import { fchmodAsync as fchmodShim, fchownAsync as fchownShim, writeFileAsync } from "./anchorFsTypes";

// ============================================================================
// uRe（@31488-31524）：loadDarwinAt
// ============================================================================

/** `rw`（@133-135）：errno 形错误判定。 */
function isErrnoLike(error: unknown): error is { errno: number } {
  return error !== null && typeof error === "object" && "errno" in error && typeof (error as { errno: unknown }).errno === "number";
}

/** `DL`：loadDarwinAt 的模块级缓存。 */
let darwinAtCache: DarwinAtBackend | undefined;

/** `u6t`（@31868-31868）：无 posixFsAt 的 warn-once。 */
const warnNoPosixFsAt = once(() => anchorLog.logDebug("anchor: this runtime has no Bun.ant.posixFsAt, so the macOS backend cannot come up", { level: "warn" }));

/** `uRe`（@31488-31524）：包装 posixFsAt 为错误标注的 *at 后端（缓存）。 */
export function loadDarwinAt(): DarwinAtBackend | null {
  let api = getPosixFsAt();
  if (api === null) {
    warnNoPosixFsAt();
    return null;
  }
  if (darwinAtCache !== void 0) return darwinAtCache;
  // `t`（getBeneath）：once(() => { return; }) —— 本后端的 beneath 恒为 undefined
  let getBeneathOnce = once((): BeneathCreatorLike | undefined => {
    return void 0 as unknown as BeneathCreatorLike | undefined;
  });
  let wrapFileCall = <R>(syscall: string, call: () => R): R => {
    try {
      return call();
    } catch (error) {
      let wrapped = Error("a file call failed (see the code and syscall properties)") as Error & { errno?: number; code?: string; syscall?: string };
      wrapped.errno = isErrnoLike(error) && error.errno !== void 0 ? Math.abs(error.errno) : 0;
      wrapped.code = wrapped.errno === 0 ? (ge(error) ?? "EUNKNOWN") : nodeUtil.getSystemErrorName(-wrapped.errno);
      wrapped.syscall = syscall;
      throw wrapped;
    }
  };
  darwinAtCache = {
    openat: (dirFd, name, flags, mode) => wrapFileCall("openat", () => api.openat(dirFd, name, flags, mode)),
    getBeneath: () => getBeneathOnce(),
    mkdirat: (dirFd, name, mode) => wrapFileCall("mkdirat", () => api.mkdirat(dirFd, name, mode)),
    renameat: (oldDirFd, oldName, newDirFd, newName) => wrapFileCall("renameat", () => api.renameat(oldDirFd, oldName, newDirFd, newName)),
    linkat: (oldDirFd, oldName, newDirFd, newName) => wrapFileCall("linkat", () => api.linkat(oldDirFd, oldName, newDirFd, newName)),
    symlinkat: (target, dirFd, name) => wrapFileCall("symlinkat", () => api.symlinkat(target, dirFd, name)),
    readlinkat: (dirFd, name) => wrapFileCall("readlinkat", () => api.readlinkat(dirFd, name)),
    unlinkat: (dirFd, name) => wrapFileCall("unlinkat", () => api.unlinkat(dirFd, name)),
    rmdirat: (dirFd, name) => wrapFileCall("unlinkat", () => api.unlinkat(dirFd, name, { removeDir: true })),
    listDirectory: (dirFd, bound) =>
      wrapFileCall("readdir", () => (bound === void 0 ? (api.readdirat(dirFd) as string[]) : listWithCap(api, dirFd, bound))),
    listDirectoryBytes: (dirFd) => wrapFileCall("readdir", () => api.readdirat(dirFd, { encoding: "buffer" })) as Buffer[],
  };
  return darwinAtCache;
}

/** beneath create 面别名。 */
type BeneathCreatorLike = { create(dirFd: number, names: string[], mode: number): number };

// ============================================================================
// dRe / d6t（@31526-31553）：O_NOFOLLOW_ANY 强制探测（"claude-nfa-"）
// ============================================================================

/** `dRe`（@31526-31528）：缓存于 env.noFollowAnyEnforced。 */
export async function darwinNoFollowAnyEnforced(env: AnchorHostEnv): Promise<boolean> {
  return (env.noFollowAnyEnforced ??= await probeNoFollowAnyEnforced(env)) as boolean;
}

/** `d6t`（@31530-31553）：mkdtemp("claude-nfa-") 内以 symlink 探测强制性。 */
async function probeNoFollowAnyEnforced(env: AnchorHostEnv): Promise<boolean> {
  let { fs, path } = env;
  let tempDir: string | null = null;
  try {
    tempDir = await fs.realpath(await fsPromises.mkdtemp(nodePath.join(nodeOs.tmpdir(), "claude-nfa-")));
    await fs.mkdir(nodePath.join(tempDir, "d"));
    await fs.symlink(nodePath.join(tempDir, "d"), nodePath.join(tempDir, "l"));
    let flags = CREATE_EXCL_FLAGS | O_NOFOLLOW_ANY;
    try {
      await (await fs.open(nodePath.join(tempDir, "d", "control"), flags, 384)).close();
    } catch (error) {
      if (ge(error) === "EINVAL") return false;
      throw error;
    }
    try {
      await (await fs.open(nodePath.join(tempDir, "l", "probe"), flags, 384)).close();
      return false;
    } catch (error) {
      if (ge(error) === "ELOOP") return true;
      throw error;
    }
  } catch (error) {
    anchorLog.logDebug(`anchor: O_NOFOLLOW_ANY probe not run (${ge(error) ?? "not an errno"})`);
    return true;
  } finally {
    if (tempDir !== null) await fsPromises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

// ============================================================================
// p6t / pRe / f6t（@31555-31599）：held-directory create 探测（"claude-held-"）
// ============================================================================

/** `p6t`（@31555-31561）：beneath 未绑定 → "not_bound"；否则探测/包装 create。 */
export async function createInHeldDarwin(env: AnchorHostEnv, backend: DarwinAtBackend): Promise<HeldCreateProbeResult | ((dirFd: number, name: string, mode: number) => number)> {
  let beneath = backend.getBeneath?.();
  if (beneath === void 0) return "not_bound";
  return (await probeDarwinHeldCreate(env, beneath)) ?? ((dirFd: number, name: string, mode: number) => beneath.create(dirFd, [name], mode & 511));
}

/** `pRe`（@31563-31568）：探测结果缓存于 env.heldCreateProbed（失败态即弃）。 */
export function probeDarwinHeldCreate(env: AnchorHostEnv, beneath: BeneathCreatorLike): Promise<HeldCreateProbeResult> {
  return (env.heldCreateProbed ??= probeHeldCreate(beneath).then((result) => {
    if (result === "probe_not_run" || result === "probe_create_failed") env.heldCreateProbed = void 0;
    return result;
  }));
}

/** `f6t`（@31570-31597）：在 mkdtemp("claude-held-") 内对拍 mode/位置。 */
async function probeHeldCreate(beneath: BeneathCreatorLike): Promise<HeldCreateProbeResult> {
  let log = (how: string, who: string) =>
    anchorLog.logDebug(`anchor: the probe of the create in a held directory ${how}, so this ${who} creates by full path`);
  let tempDir: string | null = null;
  let opened: number[] = [];
  let statAndTrack = (fd: number) => {
    opened.push(fd);
    return fstatAsync(fd, { bigint: true }) as unknown as Promise<AnchorBigIntStats>;
  };
  try {
    tempDir = await fsPromises.mkdtemp(`${nodeOs.tmpdir()}/claude-held-`);
    let heldDirFd = await openAsync(tempDir, DIR_OPEN_FLAGS);
    opened.push(heldDirFd);
    let byPathStat = await statAndTrack(await openAsync(`${tempDir}/by-path`, CREATE_EXCL_FLAGS, 384));
    let createdStat: AnchorBigIntStats;
    try {
      createdStat = await statAndTrack(beneath.create(heldDirFd, ["held"], 384));
    } catch (error) {
      log(`failed (${ge(error) ?? "not an errno"})`, "anchor");
      return "probe_create_failed";
    }
    if (createdStat.mode !== byPathStat.mode) {
      log(`made a file of mode ${createdStat.mode.toString(8)} where node made one of ${byPathStat.mode.toString(8)}`, "host");
      return "probe_wrong_mode";
    }
    let lstat = await fsPromises.lstat(`${tempDir}/held`, { bigint: true }).catch((error) => {
      if (ge(error) === "ENOENT") return null;
      throw error;
    });
    if (lstat === null || !sameFileIdentity(createdStat, lstat)) {
      log("made a file that is not seen at its name", "host");
      return "probe_wrong_place";
    }
    return null;
  } catch (error) {
    log(`could not be staged (${ge(error) ?? "not an errno"})`, "anchor");
    return "probe_not_run";
  } finally {
    await Promise.all(opened.map((fd) => closeAsync(fd).catch(() => {})));
    if (tempDir !== null) await fsPromises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

// ============================================================================
// m6t（@31600-31723）：darwin_at 后端
// ============================================================================

/** `m6t`（@31600-31723）：以 darwinAt + 根 fd 组装 AnchorOps 并交 anchorOver。 */
export function createDarwinAtBackend(
  env: AnchorHostEnv,
  backend: DarwinAtBackend,
  rootHandle: fsPromises.FileHandle,
  state: { realRoot: string; directoryCheck?: unknown },
  createsInHeld: HeldCreateProbeResult | ((dirFd: number, name: string, mode: number) => number) | null,
  allowsOpenBeneathOmission: boolean,
  onOpenVerified: ((path: string) => void) | null,
): ReturnType<typeof anchorOver> {
  let { fs, path } = env;
  let { realRoot, directoryCheck } = state;
  let openRelativeToRoot = (dirs: string[], leaf: string, flags: number, mode?: number): Promise<fsPromises.FileHandle> =>
    fs.open(nodePath.join(realRoot, ...dirs, leaf), (flags & ~fsSync.constants.O_NOFOLLOW) | O_NOFOLLOW_ANY | CLOEXEC_FLAG, mode);
  let lstatInDir = async (dirFd: number, name: string): Promise<AnchorBigIntStats> => {
    let direct = backend.fstatat?.(dirFd, name);
    if (direct !== void 0 && direct.dev >= 0n && direct.ino < 2n ** 63n) return direct as unknown as AnchorBigIntStats;
    return statByOpen(dirFd, name, STAT_SYMLINK_FLAGS);
  };
  let statByOpen = async (dirFd: number, name: string, flags: number): Promise<AnchorBigIntStats> => {
    let fd = backend.openat(dirFd, name, flags | CLOEXEC_FLAG);
    try {
      return (await fstatAsync(fd, { bigint: true })) as unknown as AnchorBigIntStats;
    } finally {
      await closeAsync(fd);
    }
  };
  let verifyHandleIdentity = async (
    handle: fsPromises.FileHandle,
    stat: () => Promise<AnchorBigIntStats>,
    onMismatch?: () => void,
  ): Promise<fsPromises.FileHandle> => {
    try {
      let [handleStat, current] = await Promise.all([handle.stat({ bigint: true }), stat()]);
      if (handleStat.dev !== current.dev || handleStat.ino !== current.ino) {
        onMismatch?.();
        throw Object.assign(Error("not the file the held directory names"), { code: "ELOOP" });
      }
      return handle;
    } catch (error) {
      await handle.close().catch(() => {});
      throw error;
    }
  };
  let openOrCreate = async (
    createInHeld: ((dirFd: number, name: string, mode: number) => number) | null,
    dirFd: number,
    leaf: string,
    dirs: string[],
    mode?: number,
  ): Promise<fsPromises.FileHandle | WinReadHandle> => {
    try {
      return createInHeld === null
        ? await openRelativeToRoot(dirs, leaf, CREATE_EXCL_FLAGS, mode)
        : (fileHandleFromFd(createInHeld(dirFd, leaf, mode as number)) as unknown as WinReadHandle);
    } catch (error) {
      throw mapParentError(error);
    }
  };
  let { listDirectory, listDirectoryBytes } = backend;
  let buildOps = (createInHeld: ((dirFd: number, name: string, mode: number) => number) | null): AnchorOps<number, { fd: number }> => ({
    ...(listDirectoryBytes !== void 0 && {
      bytes: {
        list: async (dirFd: number) => listDirectoryBytes(dirFd),
        openDir: async (dirFd: number, name: Buffer) => backend.openat(dirFd, name as unknown as string, DIR_OPEN_FLAGS),
        // 原始把 readdirat(encoding:"buffer") 的 Buffer 名直接透传给 *at FFI
        unlink: async (dirFd: number, name: Buffer) => backend.unlinkat(dirFd, name as unknown as string),
        rmdir: async (dirFd: number, name: Buffer) => backend.rmdirat(dirFd, name as unknown as string),
      },
    }),
    openDir: async (dirFd: number, name: string) => backend.openat(dirFd, name, DIR_OPEN_FLAGS),
    mkdir: async (dirFd: number, name: string, mode?: number | null) => backend.mkdirat(dirFd, name, mode as number),
    closeDir: (fd: number) => closeAsync(fd),
    createsInHeldDirectory: createInHeld !== null,
    ...(createInHeld !== null && {
      statDirectoryByPath: async (statTarget: unknown) => {
        // 原始把 handle 槽位直接作为 u() 的 dirs 参数传入
        let handle = await openRelativeToRoot(statTarget as string[], "", DIR_OPEN_FLAGS | fsSync.constants.O_NONBLOCK).catch((error) => {
          throw mapParentError(error);
        });
        try {
          return (await handle.stat({ bigint: true })) as unknown as AnchorBigIntStats;
        } finally {
          await handle.close();
        }
      },
    }),
    create: async (dirFd, name, dirs, content, mode, sync, owner, onWritten) => {
      await writeCreatedUnlessMoved(
        await openOrCreate(createInHeld, dirFd, name, dirs, maskOwnerMode(mode, owner)) as unknown as Parameters<typeof writeCreatedUnlessMoved>[0],
        content,
        mode,
        () => statByOpen(dirFd, name, STAT_SYMLINK_FLAGS).catch(() => null),
        () => backend.unlinkat(dirFd, name),
        sync,
        owner,
        onWritten,
      );
      if (sync) await fsyncAsync(dirFd).catch(() => {});
    },
    createAndOpen: (dirFd, name, dirs, mode) =>
      openRelativeToRoot(dirs, name, CREATE_EXCL_FLAGS, mode).catch((error) => {
        throw mapParentError(error);
      }) as Promise<WinCreateAndOpenHandle | fsPromises.FileHandle>,
    link: async (fromDir, fromName, toDir, toName) => backend.linkat(fromDir, fromName, toDir, toName),
    rename: async (fromDir, fromName, toDir, toName) => backend.renameat(fromDir, fromName, toDir, toName),
    symlink: async (target, dirFd, name) => {
      if (backend.symlinkat === void 0) throw anchoredOpError("WORKING_LINK_UNSUPPORTED");
      backend.symlinkat(target, dirFd, name);
    },
    readlink: async (dirFd, name) => {
      if (backend.readlinkat === void 0) throw anchoredOpError("WORKING_LINK_UNSUPPORTED");
      return backend.readlinkat(dirFd, name);
    },
    unlink: async (dirFd, name) => backend.unlinkat(dirFd, name),
    rmdir: async (dirFd, name) => backend.rmdirat(dirFd, name),
    ...(listDirectory !== void 0 && { list: async (dirFd: number, bound?: number) => listDirectory(dirFd, bound) }),
    lstat: lstatInDir,
    open: async (dirFd, name, dirs, flags) =>
      verifyHandleIdentity(await openRelativeToRoot(dirs, name, flags), () => lstatInDir(dirFd, name), () =>
        onOpenVerified?.([...dirs, name].join("/")),
      ),
    ...(onOpenVerified === null && { openBeneath: (dirs: string[], name: string, flags: number) => openRelativeToRoot(dirs, name, flags) }),
    hold: (realPath) => holdByRealPath(env, realPath),
    getHeldDir: (held) => held.dir.fd,
    holdOpenedDir: (fd, heldRealPath) => ({
      realPath: heldRealPath,
      dir: { fd },
      stat: () => fstatAsync(fd, { bigint: true }) as unknown as Promise<AnchorBigIntStats>,
      close: () => closeAsync(fd),
    }),
    renameOut: async (fromDir, fromName, to, toName) => backend.renameat(fromDir, fromName, to.dir.fd, toName),
    renameIn: async (from, fromName, toDir, toName) => backend.renameat(from.dir.fd, fromName, toDir, toName),
    linkIn: async (from, fromName, toDir, toName) => backend.linkat(from.dir.fd, fromName, toDir, toName),
    statIn: (held, name) => lstatInDir(held.dir.fd, name),
    openIn: async (held, name, flags) =>
      verifyHandleIdentity(
        await fs.open(nodePath.join(held.realPath, name), (flags & ~fsSync.constants.O_NOFOLLOW) | O_NOFOLLOW_ANY | CLOEXEC_FLAG),
        () => statByOpen(held.dir.fd, name, STAT_SYMLINK_FLAGS),
      ),
    unlinkIn: async (held, name) => backend.unlinkat(held.dir.fd, name),
  });
  return anchorOver(
    "darwin_at",
    env,
    heldFromFd(rootHandle),
    rootHandle.fd,
    realRoot,
    {
      ...buildOps(typeof createsInHeld === "function" ? createsInHeld : null),
      ...(typeof createsInHeld === "string" && { heldCreateRefusal: createsInHeld }),
      ...(!allowsOpenBeneathOmission && { forAnchorBeneath: buildOps(null) }),
    },
    [],
    directoryCheck,
  );
}

// OwnerChange 保留为类型引用（create 的 7 参面）
export type { OwnerChange as DarwinOwnerChange };
