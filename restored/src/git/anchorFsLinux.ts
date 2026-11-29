/**
 * anchorFsLinux —— linux /proc/self/fd anchored FS 后端（原始 `r6t`，位于
 * `fRe`/`mRe` 区段 [31413-31469]）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [31413-31469]  r6t（createLinuxProcfdBackend：以 /proc/self/fd/<fd>/ 前缀
 *                    把 fd 持有的目录作为根，全部经 fsPromises 面操作；
 *                    `bytes` 面用 readdir encoding:"buffer" + Buffer 拼接路径）
 *
 * 依赖注入说明：
 *   - 持有目录/写入/身份助手（sRe/aRe/g9/LL/Hg/Bg）来自 anchorFsTypes.ts；
 *   - `aA`（anchorOver）import 自 anchorFs.ts（无环：anchorFs.ts 不 import 本文件）；
 *   - `ge`/`We`（错误码/ENOENT）import 自 ../core/pathSafety。
 *
 * 原始压缩符号 → 新命名对照表：
 *   r6t → createLinuxProcfdBackend
 *   s   → procFdPath（/proc/self/fd/<fd>/<name>）
 *   a   → procFdBufferPath（Buffer 版）
 *   l   → ops
 *   ap/vS/Un.constants/O_NOFOLLOW/Ys/f9 → DIR_OPEN_FLAGS/CREATE_EXCL_FLAGS/
 *                    O_NOFOLLOW/CLOEXEC_FLAG（anchorFsTypes）
 *   lRe → maskOwnerMode   g9 → writeCreatedUnlessMoved   aRe → heldFromFd
 *   sRe → holdByRealPath  Hg → anchoredOpError
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - list 无界走 readdir("/proc/self/fd/<fd>")；带 bound 一律抛
 *     WORKING_LIST_UNSUPPORTED
 *   - 全部 open/openIn 带 O_NOFOLLOW|O_CLOEXEC；create 走
 *     O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW
 *   - aA 名："linux_procfd"
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";

import {
  anchoredOpError,
  AnchorHostEnv,
  AnchorOps,
  AnchorBigIntStats,
  CLOEXEC_FLAG,
  CREATE_EXCL_FLAGS,
  DIR_OPEN_FLAGS,
  heldFromFd,
  holdByRealPath,
  maskOwnerMode,
  writeCreatedUnlessMoved,
} from "./anchorFsTypes";
import { anchorOver } from "./anchorFs";

/**
 * `r6t`（@31413-31469）：linux /proc/self/fd 后端。
 * 第 4 参数 `o`（createsInHeldDirectory 旗标）在原始体内未被消费（procfd 的
 * create 天然落在持有目录内），忠实保留为未用参数。
 */
export function createLinuxProcfdBackend(
  env: AnchorHostEnv,
  held: fsPromises.FileHandle,
  state: { realRoot: string; directoryCheck?: unknown },
  createsInHeldDirectory: boolean,
): ReturnType<typeof anchorOver> {
  void createsInHeldDirectory;
  let { fs } = env;
  let { realRoot, directoryCheck } = state;
  let procFdPath = (dir: fsPromises.FileHandle, name: string): string => `/proc/self/fd/${dir.fd}/${name}`;
  let procFdBufferPath = (dir: fsPromises.FileHandle, name: Buffer): Buffer =>
    Buffer.concat([Buffer.from(`/proc/self/fd/${dir.fd}/`), name]);
  let ops: AnchorOps<fsPromises.FileHandle> = {
    openDir: (dir, name) => fs.open(procFdPath(dir, name), DIR_OPEN_FLAGS),
    mkdir: async (dir, name, mode) => {
      await fs.mkdir(procFdPath(dir, name), { mode: mode as number | undefined });
    },
    closeDir: (handle) => handle.close(),
    // 原始展开 `{ ...{} }`：无 createsInHeldDirectory/statDirectoryByPath 面
    create: async (dir, name, dirs, content, mode, sync, owner, onWritten) => {
      await writeCreatedUnlessMoved(
        (await fs.open(procFdPath(dir, name), CREATE_EXCL_FLAGS | fsSync.constants.O_NOFOLLOW, maskOwnerMode(mode, owner))) as unknown as Parameters<
          typeof writeCreatedUnlessMoved
        >[0],
        content,
        mode,
        () => fs.lstat(procFdPath(dir, name), { bigint: true }).catch(() => null) as Promise<{ dev: bigint; ino: bigint } | null>,
        () => fs.unlink(procFdPath(dir, name)),
        sync,
        owner,
        onWritten,
      );
      if (sync) await dir.sync().catch(() => {});
    },
    createAndOpen: (dir, name, dirs, mode) => fs.open(procFdPath(dir, name), CREATE_EXCL_FLAGS | fsSync.constants.O_NOFOLLOW, mode),
    link: (fromDir, fromName, toDir, toName) => fs.link(procFdPath(fromDir, fromName), procFdPath(toDir, toName)),
    rename: (fromDir, fromName, toDir, toName) => fs.rename(procFdPath(fromDir, fromName), procFdPath(toDir, toName)),
    symlink: (target, dir, name) => fs.symlink(target, procFdPath(dir, name)),
    readlink: (dir, name) => fs.readlink(procFdPath(dir, name)),
    unlink: (dir, name) => fs.unlink(procFdPath(dir, name)),
    rmdir: (dir, name) => fs.rmdir(procFdPath(dir, name)),
    list: async (dir, bound) => {
      if (bound === void 0) return fs.readdir(`/proc/self/fd/${dir.fd}`) as Promise<string[]>;
      throw anchoredOpError("WORKING_LIST_UNSUPPORTED");
    },
    bytes: {
      list: (dir) => fs.readdir(`/proc/self/fd/${dir.fd}`, { encoding: "buffer" }) as Promise<Buffer[]>,
      openDir: (dir, name) => fs.open(procFdBufferPath(dir, name), DIR_OPEN_FLAGS),
      unlink: (dir, name) => fs.unlink(procFdBufferPath(dir, name)),
      rmdir: (dir, name) => fs.rmdir(procFdBufferPath(dir, name)),
    },
    lstat: (dir, name) => fs.lstat(procFdPath(dir, name), { bigint: true }) as unknown as Promise<AnchorBigIntStats>,
    open: (dir, name, dirs, flags) => fs.open(procFdPath(dir, name), flags | fsSync.constants.O_NOFOLLOW | CLOEXEC_FLAG),
    hold: (realPathOfHold) => holdByRealPath(env, realPathOfHold),
    getHeldDir: (heldDir) => heldDir.dir,
    holdOpenedDir: (handle, heldRealPath) => ({
      realPath: heldRealPath,
      dir: handle,
      stat: () => handle.stat({ bigint: true }) as unknown as Promise<AnchorBigIntStats>,
      close: () => handle.close(),
    }),
    renameOut: (fromDir, fromName, to, toName) => fs.rename(procFdPath(fromDir, fromName), procFdPath(to.dir, toName)),
    renameIn: (from, fromName, toDir, toName) => fs.rename(procFdPath(from.dir, fromName), procFdPath(toDir, toName)),
    linkIn: (from, fromName, toDir, toName) => fs.link(procFdPath(from.dir, fromName), procFdPath(toDir, toName)),
    statIn: (heldDir, name) => fs.lstat(procFdPath(heldDir.dir, name), { bigint: true }) as unknown as Promise<AnchorBigIntStats>,
    openIn: (heldDir, name, flags) => fs.open(procFdPath(heldDir.dir, name), flags | fsSync.constants.O_NOFOLLOW | CLOEXEC_FLAG),
    unlinkIn: (heldDir, name) => fs.unlink(procFdPath(heldDir.dir, name)),
  };
  return anchorOver("linux_procfd", env, heldFromFd(held), held, realRoot, ops, [], directoryCheck);
}
