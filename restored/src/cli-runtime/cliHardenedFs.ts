/**
 * 内嵌 CLI bundle —— 加固 fs 门面 _7（同步侧带慢操作埋点、异步侧直通 fs/promises、
 * 目录打开探测、受限读取）与取用器 yi。与扩展侧 src/core/safeFs.ts 同族，独立副本。
 *
 * 来源：vendor/bundle.pretty.js 72483-72808（_7 对象 72483-72793；yi 72794-72796；
 * oFe 72797-72808，为 readFileBytes 的共享读循环，随门面一并还原）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   _7（@72483-72793）  → hardenedFs（HardenedFs 门面对象）
 *   yi（@72794-72796）  → getHardenedFs
 *   oFe（@72797-72808） → readBytesUpTo
 *   Rt（@60027）        → node:fs 命名空间（同步 fs 与 constants）
 *   Yt（@60028）        → node:fs/promises（异步 fs）
 *   Sn（@69339）        → errorCodeOf（./errorTelemetryHelpers）
 *   bi（@69436）        → normalizeDarwinNfc（./pathTrustBox，realpath darwin NFC）
 *   Ii / mi / hi        → slowOperationSpan / beginUsing / endUsing（./cliSafeJson）
 *   eZt / QUe / QYt     → getNoFollowOpenFlags / getReadOpenFlags / RENAME_ARROW
 *                         （./cliPathTools，来源 72147-72152/72146）
 *
 * 可观察字符串（逐字一致）：
 *   "openDirNoFollow is a POSIX-only examination probe"
 *   "openDirNoFollowSync is a POSIX-only examination probe"
 *   "ENOENT: no such file or directory"（由 cliPathTools 的 pZt 合成，见彼处）
 *   埋点标签：`fs.existsSync(…)` / `fs.statSync(…)` / `fs.lstatSync(…)` /
 *   `fs.readFileSync(…)` / `fs.readSync(…, <n> bytes)` /
 *   `fs.appendFileSync(…, <n> chars)` / `fs.unlinkSync(…)` / `fs.renameSync(… → …)` /
 *   `fs.readlinkSync(…)` / `fs.realpathSync(…)` / `fs.mkdirSync(…)` /
 *   `fs.readdirSync(…)` / `fs.rmSync(…)`
 *
 * 控制流说明：同步方法的 `using` 埋点按产物降级形态还原
 * （try { beginUsing } catch { 记错 } finally { endUsing }；异常于清理后原样重抛）。
 */

import * as fs from "node:fs";
import type { BigIntStats, Dirent, RmOptions, Stats } from "node:fs";
import * as fsp from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";

import { errorCodeOf } from "./errorTelemetryHelpers";
import { normalizeDarwinNfc } from "./pathTrustBox";
import { beginUsing, endUsing, slowOperationSpan, type UsingStackEntry } from "./cliSafeJson";
import { getNoFollowOpenFlags, getReadOpenFlags, RENAME_ARROW } from "./cliPathTools";

/** _7 的类型面（与产物方法一一对应；参数可选性为类型层补充）。 */
export interface HardenedFs {
  cwd(): string;
  existsSync(path: string): boolean;
  stat(path: string): Promise<Stats>;
  lstat(path: string): Promise<Stats>;
  openDirNoFollow(path: string): Promise<void>;
  openDirNoFollowSync(path: string): void;
  lstatBigint(path: string): Promise<BigIntStats>;
  statBigint(path: string): Promise<BigIntStats>;
  readdir(path: string): Promise<Dirent[]>;
  unlink(path: string): Promise<void>;
  rmdir(path: string): Promise<void>;
  rm(path: string, options?: RmOptions): Promise<void>;
  mkdir(path: string, options?: { mode?: number }): Promise<void>;
  readFile(path: string, options?: { encoding?: BufferEncoding | undefined }): Promise<string | Buffer>;
  rename(oldPath: string, newPath: string): Promise<void>;
  realpath(path: string): Promise<string>;
  readlink(path: string): Promise<string>;
  copyFile(src: string, dest: string): Promise<void>;
  appendFile(path: string, data: string | Uint8Array, options?: { mode?: number }): Promise<void>;
  symlink(target: string, path: string, type?: "dir" | "file" | "junction"): Promise<void>;
  link(existingPath: string, newPath: string): Promise<void>;
  chmod(path: string, mode: number): Promise<void>;
  statSync(path: string): Stats;
  lstatSync(path: string): Stats;
  readFileSync(path: string, options?: { encoding?: BufferEncoding | undefined }): string | Buffer;
  readSync(path: string, options: { length: number }): { buffer: Buffer; bytesRead: number };
  appendFileSync(path: string, data: string | Uint8Array, options?: { mode?: number }): void;
  unlinkSync(path: string): void;
  renameSync(oldPath: string, newPath: string): void;
  readlinkSync(path: string): string;
  realpathSync(path: string): string;
  mkdirSync(path: string, options?: { mode?: number }): void;
  readdirSync(path: string): Dirent[];
  rmSync(path: string, options?: RmOptions): void;
  createWriteStream(path: string): fs.WriteStream;
  readFileBytes(path: string, maxLength: number | undefined): Promise<Buffer>;
  readFileFdGated(path: string, maxLength: number): Promise<{ content: string; stats: Stats } | null>;
}

/** _7 → hardenedFs：加固 fs 门面。 */
export const hardenedFs: HardenedFs = {
  cwd() {
    return process.cwd();
  },

  existsSync(path: string): boolean {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.existsSync(${path})`, 0);
      return fs.existsSync(path);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  async stat(path: string) {
    return fsp.stat(path);
  },

  async lstat(path: string) {
    return fsp.lstat(path);
  },

  async openDirNoFollow(path: string): Promise<void> {
    if (process.platform === "win32") throw Error("openDirNoFollow is a POSIX-only examination probe");
    await (await fsp.open(path, fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW)).close();
  },

  openDirNoFollowSync(path: string): void {
    if (process.platform === "win32") throw Error("openDirNoFollowSync is a POSIX-only examination probe");
    const fd = fs.openSync(path, fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    fs.closeSync(fd);
  },

  async lstatBigint(path: string) {
    return fsp.lstat(path, { bigint: true });
  },

  async statBigint(path: string) {
    return fsp.stat(path, { bigint: true });
  },

  async readdir(path: string) {
    return fsp.readdir(path, { withFileTypes: true });
  },

  async unlink(path: string) {
    return fsp.unlink(path);
  },

  async rmdir(path: string) {
    return fsp.rmdir(path);
  },

  async rm(path: string, options?: RmOptions) {
    return fsp.rm(path, options);
  },

  async mkdir(path: string, options?: { mode?: number }): Promise<void> {
    try {
      await fsp.mkdir(path, { recursive: true, ...options });
    } catch (error) {
      if (errorCodeOf(error) !== "EEXIST") throw error;
    }
  },

  async readFile(path: string, options?: { encoding?: BufferEncoding | undefined }) {
    return fsp.readFile(path, { encoding: options?.encoding });
  },

  async rename(oldPath: string, newPath: string) {
    return fsp.rename(oldPath, newPath);
  },

  async realpath(path: string) {
    return normalizeDarwinNfc(await fsp.realpath(path));
  },

  async readlink(path: string) {
    return fsp.readlink(path);
  },

  async copyFile(src: string, dest: string) {
    return fsp.copyFile(src, dest);
  },

  async appendFile(path: string, data: string | Uint8Array, options?: { mode?: number }): Promise<void> {
    if (options?.mode !== undefined) {
      try {
        const handle = await fsp.open(path, "ax", options.mode);
        try {
          await handle.appendFile(data);
        } finally {
          await handle.close();
        }
        return;
      } catch (error) {
        if (errorCodeOf(error) !== "EEXIST") throw error;
      }
    }
    return fsp.appendFile(path, data);
  },

  async symlink(target: string, path: string, type?: "dir" | "file" | "junction") {
    return fsp.symlink(target, path, type);
  },

  async link(existingPath: string, newPath: string) {
    return fsp.link(existingPath, newPath);
  },

  async chmod(path: string, mode: number) {
    return fsp.chmod(path, mode);
  },

  statSync(path: string): Stats {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.statSync(${path})`, 0);
      return fs.statSync(path);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  lstatSync(path: string): Stats {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.lstatSync(${path})`, 0);
      return fs.lstatSync(path);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  readFileSync(path: string, options?: { encoding?: BufferEncoding | undefined }): string | Buffer {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.readFileSync(${path})`, 0);
      return fs.readFileSync(path, { encoding: options?.encoding });
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  readSync(path: string, options: { length: number }): { buffer: Buffer; bytesRead: number } {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.readSync(${path}, ${options.length} bytes)`, 0);
      let fd: number | undefined;
      try {
        fd = fs.openSync(path, "r");
        const chunks: Buffer[] = [];
        let offset = 0;
        while (offset < options.length) {
          const chunk = Buffer.allocUnsafe(Math.min(65536, options.length - offset));
          const bytesRead = fs.readSync(fd, chunk, 0, chunk.length, offset);
          if (bytesRead === 0) break;
          chunks.push(chunk.subarray(0, bytesRead));
          offset += bytesRead;
        }
        return { buffer: Buffer.concat(chunks, offset), bytesRead: offset };
      } finally {
        if (fd !== undefined) fs.closeSync(fd);
      }
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  appendFileSync(path: string, data: string | Uint8Array, options?: { mode?: number }): void {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.appendFileSync(${path}, ${data.length} chars)`, 0);
      if (options?.mode !== undefined) {
        try {
          const fd = fs.openSync(path, "ax", options.mode);
          try {
            fs.appendFileSync(fd, data);
          } finally {
            fs.closeSync(fd);
          }
          return;
        } catch (error) {
          if (errorCodeOf(error) !== "EEXIST") throw error;
        }
      }
      fs.appendFileSync(path, data);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
  },

  unlinkSync(path: string): void {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.unlinkSync(${path})`, 0);
      fs.unlinkSync(path);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
  },

  renameSync(oldPath: string, newPath: string): void {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.renameSync(${oldPath} ${RENAME_ARROW} ${newPath})`, 0);
      fs.renameSync(oldPath, newPath);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
  },

  readlinkSync(path: string): string {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.readlinkSync(${path})`, 0);
      return fs.readlinkSync(path);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  realpathSync(path: string): string {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.realpathSync(${path})`, 0);
      return normalizeDarwinNfc(fs.realpathSync(path));
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  mkdirSync(path: string, options?: { mode?: number }): void {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.mkdirSync(${path})`, 0);
      const mkdirOptions: { recursive: boolean; mode?: number } = { recursive: true };
      if (options?.mode !== undefined) mkdirOptions.mode = options.mode;
      try {
        fs.mkdirSync(path, mkdirOptions);
      } catch (error) {
        if (errorCodeOf(error) !== "EEXIST") throw error;
      }
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
  },

  readdirSync(path: string): Dirent[] {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.readdirSync(${path})`, 0);
      return fs.readdirSync(path, { withFileTypes: true });
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
    throw caughtError;
  },

  rmSync(path: string, options?: RmOptions): void {
    const usingStack: UsingStackEntry[] = [];
    let caughtError: unknown;
    let caughtFlag: number | undefined;
    try {
      beginUsing(usingStack, slowOperationSpan`fs.rmSync(${path})`, 0);
      fs.rmSync(path, options);
    } catch (error) {
      caughtError = error;
      caughtFlag = 1;
    } finally {
      endUsing(usingStack, caughtError, caughtFlag);
    }
  },

  createWriteStream(path: string) {
    return fs.createWriteStream(path);
  },

  async readFileBytes(path: string, maxLength: number | undefined): Promise<Buffer> {
    if (maxLength === undefined) return fsp.readFile(path);
    const handle = await fsp.open(path, getReadOpenFlags());
    try {
      if (!(await handle.stat()).isFile()) return Buffer.alloc(0);
      return await readBytesUpTo(handle, maxLength, "file");
    } finally {
      await handle.close();
    }
  },

  async readFileFdGated(path: string, maxLength: number): Promise<{ content: string; stats: Stats } | null> {
    try {
      const extraFlags = getNoFollowOpenFlags();
      if (extraFlags === 0) {
        if (!(await fsp.lstat(path)).isFile()) return null;
      }
      const handle = await fsp.open(path, fs.constants.O_RDONLY | extraFlags);
      try {
        const stats = await handle.stat();
        if (!stats.isFile() || stats.size > maxLength) return null;
        const size = Number(stats.size);
        const buffer = Buffer.allocUnsafe(size);
        let read = 0;
        while (read < size) {
          const { bytesRead } = await handle.read(buffer, read, size - read, read);
          if (bytesRead === 0) break;
          read += bytesRead;
        }
        return { content: (read < size ? buffer.subarray(0, read) : buffer).toString("utf8"), stats };
      } finally {
        await handle.close();
      }
    } catch {
      return null;
    }
  },
};

/** yi → getHardenedFs：门面取用器（产物恒返回 _7 单例）。 */
export function getHardenedFs(): HardenedFs {
  return hardenedFs;
}

/**
 * oFe → readBytesUpTo：FileHandle 限长读取（64 KiB 分块）。
 * kindHint 给定时不做 stat（"file" → 按偏移定位读；否则位置 null 顺序读），
 * 未给出时按 isFile 决定定位读或顺序读。
 */
async function readBytesUpTo(handle: FileHandle, maxLength: number, kindHint?: "file"): Promise<Buffer> {
  const positioned = kindHint !== undefined ? kindHint === "file" : (await handle.stat()).isFile();
  const chunks: Buffer[] = [];
  let total = 0;
  while (total < maxLength) {
    const chunk = Buffer.allocUnsafe(Math.min(65536, maxLength - total));
    const { bytesRead } = await handle.read(chunk, 0, chunk.length, positioned ? total : null);
    if (bytesRead === 0) break;
    chunks.push(chunk.subarray(0, bytesRead));
    total += bytesRead;
  }
  return Buffer.concat(chunks, total);
}
