/**
 * fileReadGuards —— SDK 胶水层：文件读取护栏（stat 校验 / 编码探测 / 同步与
 * 异步受控读取 / CRLF 归一）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [93132-93140]  symlink 读取提示（日志门控）        lje（+ uZt/sJt/vt 依赖）
 *   - [93133-93161]  stat 校验 + 字节数上限               W$n/VY/cje
 *   - [93172-93195]  BOM/NUL 编码探测                    uje/dje/K$n/q$n/V$n/Y$n
 *   - [93196-93203]  CRLF/LF 判定                        pje
 *   - [93205-93234]  同步受控读取                        Z$n/fje
 *   - [93235-93268]  异步受控读取                        X$n/J$n（mi/hi/aje/oFe/QUe）
 *
 * 原始压缩符号 → 新命名对照表：
 *   lje  → logSymlinkReadNote
 *   uZt  → resolveSymlinkInfo（原 bundle 72429；本文件同体副本，见下方省略说明）
 *   sJt  → debugLogMayWrite（OFe().mayWrite("debug") → getDebugLogger()）
 *   vt   → logDebug（../core/debugLogger）
 *   W$n  → statAndAssertReadable
 *   VY   → assertReadableStat
 *   cje  → assertByteCountWithinLimit
 *   uje  → detectEncodingFromBom
 *   dje  → PROBE_BYTES（4096）
 *   K$n  → NUL_SCAN_BYTES（8000）
 *   q$n  → containsNulByte
 *   V$n  → detectEncoding
 *   sje  → Buffer（node:buffer，仅用 isUtf8）
 *   Y$n  → readProbeEncoding
 *   pje  → detectLineEndings
 *   Z$n  → readFileGuardedSync
 *   fje  → readFileGuardedContent
 *   X$n  → readFileGuardedAsync
 *   J$n  → readFileHandleGuarded
 *   yi   → getSafeFs（../core/safeFs 的 `_7` 门面）
 *   aje  → fsPromises（node:fs/promises）
 *   QUe  → readOnlyNonBlockingFlags（../core/safeFs @8188 同体）
 *   oFe  → readFileHandleBytes（原 bundle 72800；safeFs 内为私有 → 本文件同体副本）
 *   mi   → pushUsingDisposable（../core/debugLogger @44 同体）
 *   hi   → runDisposeStackAwaitable（原 bundle 66-87 `Mr`；本文件同体副本，
 *          见下方说明）
 *
 * 还原省略（按任务规则标注）：
 *   - `// [还原省略] nFe`：uZt（72429）内的同步 link 缓存走查 nFe（72257，
 *     segmentWalkGenerator 驱动）及 pZt 在 EPERM/EACCES 时降级重走的分支属
 *     路径安全走查器区间（其他批次负责）；此处保留 uZt 的网络路径短路分支与
 *     realpathSync 主分支（普通本地路径下可观察行为一致：软链 → 提示日志）。
 *   - `// [还原省略] pZt 的 EPERM/EACCES 降级`：realpathSync 失败一律按
 *     "非软链" 处理（与原实现非 EPERM/EACCES 路径一致）。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - EISDIR 错误：message "EISDIR: illegal operation on a directory, read"、
 *     code "EISDIR"、errno -21、syscall "read"、path。
 *   - 非常规文件错误：message "Not a regular file (device, FIFO, or socket)"、
 *     code "ERR_NOT_REGULAR_FILE"、path。
 *   - 超限错误：message "File exceeds maxBytes limit"、code "ERR_FILE_TOO_LARGE"、
 *     path/size/maxBytes。
 *   - 编码探测：空 → utf8；FF FE → utf16le；FE FF → notText "utf16be"；
 *     EF BB BF → utf8；前 8000 字节含 NUL → notText "nul"；非合法 UTF-8 →
 *     notText "not_utf8"；探测窗口 4096 字节。
 *   - 行尾判定：前 4096 字符内 CRLF 计数 > 单 LF 计数 → "CRLF"，否则 "LF"；
 *     content 统一 replaceAll("\r\n", "\n")。
 *   - 有界同步读：readSync({length: maxBytes+1})，bytesRead 超限才抛；
 *     异步读走 O_RDONLY|O_NONBLOCK|O_NOCTTY（win32 "r"）打开的句柄。
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import { Buffer, isUtf8 } from "buffer";

import {
  getSafeFs,
  isNetworkMountCached,
  readOnlyNonBlockingFlags,
  SafeFsFacade,
} from "../core/safeFs";
import { getDebugLogger, logDebug, pushUsingDisposable, UsingDisposableEntry } from "../core/debugLogger";
import {
  getErrorCodeFromUnknown,
  isNfsMountPath,
  isUncOrDevicePrefixedPath,
  isWslUncPath,
} from "../core/pathSafety";

// ---------------------------------------------------------------------------
// [93132-93140] lje：symlink 读取提示（日志门控）
// ---------------------------------------------------------------------------

/** uZt 的返回结构（原 bundle 72429）。 */
export interface SymlinkResolution {
  resolvedPath: string;
  isSymlink: boolean;
  isCanonical: boolean;
}

/**
 * `uZt`（原 bundle 72429-72441）同体副本 → resolveSymlinkInfo：
 * 网络/设备类路径短路（不查软链）；否则 realpathSync，解析结果与原路径不同
 * 即视为"经软链读取"。
 * // [还原省略] nFe 同步 link 缓存走查与 pZt 的 EPERM/EACCES 降级重走
 * （原 bundle 72257/72458，属路径安全走查器区间）：realpathSync 失败一律按
 * "非软链" 返回。
 */
function resolveSymlinkInfo(fs: SafeFsFacade, pathText: string): SymlinkResolution {
  if (
    (isUncOrDevicePrefixedPath(pathText) && !isWslUncPath(pathText)) ||
    isNfsMountPath(pathText) ||
    (process.platform === "darwin" && isNetworkMountCached(pathText))
  ) {
    return { resolvedPath: pathText, isSymlink: false, isCanonical: false };
  }
  try {
    const resolved = fs.realpathSync(pathText);
    return { resolvedPath: resolved, isSymlink: resolved !== pathText, isCanonical: true };
  } catch {
    return { resolvedPath: pathText, isSymlink: false, isCanonical: false };
  }
}

/** `lje`（@93132-93140）→ logSymlinkReadNote：调试日志开启且经软链时打一条提示。 */
function logSymlinkReadNote(fs: SafeFsFacade, pathText: string): void {
  if (!getDebugLogger().mayWrite("debug")) return;
  const { resolvedPath, isSymlink } = resolveSymlinkInfo(fs, pathText);
  if (isSymlink) logDebug(`Reading through symlink: ${pathText} -> ${resolvedPath}`);
}

// ---------------------------------------------------------------------------
// [93133-93161] W$n/VY/cje：stat 校验 + 字节数上限
// ---------------------------------------------------------------------------

/** `W$n`（@93133-93135）→ statAndAssertReadable：statSync 后立即过护栏。 */
function statAndAssertReadable(fs: SafeFsFacade, pathText: string, maxBytes: number | undefined): fsSync.Stats {
  const stats = fs.statSync(pathText);
  assertReadableStat(stats, pathText, maxBytes);
  return stats;
}

/** `VY`（@93141-93161）→ assertReadableStat：目录/非常规文件/超限三类硬拒。 */
export function assertReadableStat(stats: fsSync.Stats, pathText: string, maxBytes: number | undefined): void {
  if (stats.isDirectory())
    throw Object.assign(Error("EISDIR: illegal operation on a directory, read"), {
      code: "EISDIR",
      errno: -21,
      syscall: "read",
      path: pathText,
    });
  if (!stats.isFile())
    throw Object.assign(Error("Not a regular file (device, FIFO, or socket)"), {
      code: "ERR_NOT_REGULAR_FILE",
      path: pathText,
    });
  if (maxBytes !== void 0 && stats.size > maxBytes)
    throw Object.assign(Error("File exceeds maxBytes limit"), {
      code: "ERR_FILE_TOO_LARGE",
      path: pathText,
      size: stats.size,
      maxBytes,
    });
}

/** `cje`（@93162-93171）→ assertByteCountWithinLimit：实际读到字节数的超限校验。 */
export function assertByteCountWithinLimit(byteLength: number, pathText: string, maxBytes: number | undefined): void {
  if (maxBytes === void 0) return;
  if (byteLength > maxBytes)
    throw Object.assign(Error("File exceeds maxBytes limit"), {
      code: "ERR_FILE_TOO_LARGE",
      path: pathText,
      size: byteLength,
      maxBytes,
    });
}

// ---------------------------------------------------------------------------
// [93172-93195] uje/dje/K$n/q$n/V$n/Y$n：BOM/NUL 编码探测
// ---------------------------------------------------------------------------

/** `dje`（@93180）：BOM 探测窗口（字节）。 */
const PROBE_BYTES = 4096;
/** `K$n`（@93180）：NUL 扫描窗口（字节）。 */
const NUL_SCAN_BYTES = 8000;

/** `uje`（@93172-93179）→ detectEncodingFromBom：FF FE → utf16le；EF BB BF → utf8；其余 utf8。 */
export function detectEncodingFromBom(bytes: Uint8Array): BufferEncoding {
  if (bytes.byteLength === 0) return "utf8";
  if (bytes.byteLength >= 2) {
    if (bytes[0] === 255 && bytes[1] === 254) return "utf16le";
  }
  if (bytes.byteLength >= 3 && bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) return "utf8";
  return "utf8";
}

/** `q$n`（@93184-93186）→ containsNulByte：前 8000 字节是否含 NUL。 */
function containsNulByte(bytes: Uint8Array): boolean {
  return bytes.subarray(0, NUL_SCAN_BYTES).includes(0);
}

/** 非"纯文本"标记（V$n 的 notText 取值）。 */
export type NotTextReason = "utf16be" | "nul" | "not_utf8";

/** `V$n` 的返回结构。 */
export interface EncodingDetection {
  encoding: BufferEncoding;
  notText?: NotTextReason | undefined;
}

/**
 * `V$n`（@93187-93194）→ detectEncoding：BOM 定编码（非 utf8 直接采纳）；
 * utf8 下再判 FE FF（BE BOM）、NUL、合法 UTF-8 三类"非纯文本"形态。
 */
export function detectEncoding(bytes: Buffer): EncodingDetection {
  const encoding = detectEncodingFromBom(bytes.subarray(0, PROBE_BYTES));
  if (encoding !== "utf8") return { encoding };
  if (bytes.byteLength >= 2 && bytes[0] === 254 && bytes[1] === 255) return { encoding, notText: "utf16be" };
  if (containsNulByte(bytes)) return { encoding, notText: "nul" };
  return isUtf8(bytes) ? { encoding } : { encoding, notText: "not_utf8" };
}

/** `Y$n`（@93189-93191）→ readProbeEncoding：读前 4096 字节判 BOM。 */
function readProbeEncoding(pathText: string): BufferEncoding {
  const { buffer, bytesRead } = getSafeFs().readSync(pathText, { length: PROBE_BYTES });
  return detectEncodingFromBom(buffer.subarray(0, bytesRead));
}

// ---------------------------------------------------------------------------
// [93196-93203] pje：CRLF/LF 判定
// ---------------------------------------------------------------------------

/** `pje`（@93196-93203）→ detectLineEndings：CRLF 计数 > 单 LF 计数 → "CRLF"。 */
export function detectLineEndings(text: string): "CRLF" | "LF" {
  let crlfCount = 0;
  let lfCount = 0;
  for (let index = 0; index < text.length; index++)
    if (text[index] === "\n") {
      if (index > 0 && text[index - 1] === "\r") crlfCount++;
      else lfCount++;
    }
  return crlfCount > lfCount ? "CRLF" : "LF";
}

// ---------------------------------------------------------------------------
// [93205-93234] Z$n/fje：同步受控读取
// ---------------------------------------------------------------------------

/** 受控读取的统一返回结构（notText 仅在探测到时出现）。 */
export interface GuardedFileRead {
  content: string;
  encoding: BufferEncoding;
  lineEndings: "CRLF" | "LF";
  notText?: NotTextReason | undefined;
}

/**
 * `Z$n`（@93205-93232）→ readFileGuardedSync：软链提示 → stat 护栏 →
 * onStat 回调 → BOM 探编码 →（有界时 readSync(maxBytes+1) + 字节数校验，
 * 否则 readFileSync 全文）→ 行尾判定 → CRLF 归一。
 */
export function readFileGuardedSync(
  pathText: string,
  maxBytes: number | undefined,
  onStat?: ((stats: fsSync.Stats) => void) | undefined,
): GuardedFileRead {
  const safeFs = getSafeFs();
  logSymlinkReadNote(safeFs, pathText);
  const stats = statAndAssertReadable(safeFs, pathText, maxBytes);
  onStat?.(stats);
  const encoding = readProbeEncoding(pathText);
  let content: string;
  if (maxBytes === void 0) {
    content = safeFs.readFileSync(pathText, { encoding });
  } else {
    const { buffer, bytesRead } = safeFs.readSync(pathText, { length: maxBytes + 1 });
    assertByteCountWithinLimit(bytesRead, pathText, maxBytes);
    content = buffer.subarray(0, bytesRead).toString(encoding);
  }
  const lineEndings = detectLineEndings(content.slice(0, 4096));
  return {
    content: content.replaceAll(`\r
`, `
`),
    encoding,
    lineEndings,
  };
}

/** `fje`（@93233-93234）→ readFileGuardedContent：只要 content。 */
export function readFileGuardedContent(
  pathText: string,
  maxBytes: number | undefined,
  onStat?: ((stats: fsSync.Stats) => void) | undefined,
): string {
  return readFileGuardedSync(pathText, maxBytes, onStat).content;
}

// ---------------------------------------------------------------------------
// [93235-93268] X$n/J$n：异步受控读取
// ---------------------------------------------------------------------------

/**
 * `oFe`（原 bundle 72799-72811）同体副本 → readFileHandleBytes：从已打开句柄
 * 读满 length 字节（kind==="file" 时按位置读，否则顺序读；65536 分块）。
 */
async function readFileHandleBytes(handle: fsPromises.FileHandle, length: number, kind?: "file" | undefined): Promise<Buffer> {
  const positioned = kind !== void 0 ? kind === "file" : (await handle.stat()).isFile();
  const chunks: Buffer[] = [];
  let total = 0;
  while (total < length) {
    const chunk = Buffer.allocUnsafe(Math.min(65536, length - total));
    const { bytesRead } = await handle.read(chunk, 0, chunk.length, positioned ? total : null);
    if (bytesRead === 0) break;
    chunks.push(chunk.subarray(0, bytesRead));
    total += bytesRead;
  }
  return Buffer.concat(chunks, total);
}

/**
 * `J$n`（@93252-93268）→ readFileHandleGuarded：句柄 stat 护栏 →（有界时
 * 读 maxBytes+1 字节）字节数校验 → 编码探测（含 notText）→ 行尾判定 →
 * CRLF 归一（notText 以条件展开透传）。
 */
async function readFileHandleGuarded(handle: fsPromises.FileHandle, pathText: string, maxBytes: number | undefined): Promise<GuardedFileRead> {
  assertReadableStat(await handle.stat(), pathText, maxBytes);
  const bytes = maxBytes === void 0 ? await handle.readFile() : await readFileHandleBytes(handle, maxBytes + 1, "file");
  assertByteCountWithinLimit(bytes.length, pathText, maxBytes);
  const { encoding, notText } = detectEncoding(bytes);
  const content = bytes.toString(encoding);
  const lineEndings = detectLineEndings(content.slice(0, 4096));
  return {
    content: content.replaceAll(`\r
`, `
`),
    encoding,
    lineEndings,
    ...(notText && { notText }),
  };
}

/**
 * `hi`（原 bundle 66-87 `Mr`）同体副本 → runDisposeStackAwaitable：
 * 弹出并执行 using 待释放栈；异步条目以 promise 链续接，返回该链（调用方
 * `i && (await i)` 等待 close 完成；释放期间的新错误以 SuppressedError 链接）。
 * 注：../core/debugLogger 的 runDisposeStack 丢弃了该链（void），而本区间
 * [93235-93241] 的 finally 明确 await 其返回值，故按原样同体重建。
 */
function runDisposeStackAwaitable(stack: UsingDisposableEntry[], error: unknown, hasError: 0 | 1 | undefined): unknown {
  const suppressedErrorCtor =
    typeof SuppressedError === "function"
      ? SuppressedError
      : (function (suppressed: unknown, previous: unknown, message: string) {
          const created = Error(message) as Error & { error?: unknown; suppressed?: unknown };
          created.name = "SuppressedError";
          created.error = suppressed;
          created.suppressed = previous;
          return created;
        } as unknown as new (suppressed: unknown, previous: unknown, message: string) => Error);
  let pendingError = error;
  let pendingFlag: 0 | 1 | undefined = hasError;
  const suppress = (next: unknown) => {
    pendingError = pendingFlag ? new suppressedErrorCtor(next, pendingError, "An error was suppressed during disposal") : ((pendingFlag = 1), next);
  };
  const unwind = (): unknown => {
    let entry: UsingDisposableEntry | undefined;
    while ((entry = stack.pop())) {
      try {
        const result = entry[1] && entry[1].call(entry[2]);
        if (entry[0]) return Promise.resolve(result).then(unwind, (late) => (suppress(late), unwind()));
      } catch (late) {
        suppress(late);
      }
    }
    if (pendingFlag) throw pendingError;
    return;
  };
  return unwind();
}

/**
 * `X$n`（@93235-93251）→ readFileGuardedAsync：软链提示 → stat 护栏 →
 * 以 QUe 标志开 fd（using 声明入栈）→ J$n 读全/有界读；finally 里等待
 * dispose 链（句柄关闭）并透传错误。
 */
export async function readFileGuardedAsync(pathText: string, maxBytes: number | undefined): Promise<GuardedFileRead> {
  const disposeStack: UsingDisposableEntry[] = [];
  let capturedError: unknown;
  let hasError: 0 | 1 | undefined;
  try {
    const safeFs = getSafeFs();
    logSymlinkReadNote(safeFs, pathText);
    assertReadableStat(await safeFs.stat(pathText), pathText, maxBytes);
    const handle = pushUsingDisposable(disposeStack, await fsPromises.open(pathText, readOnlyNonBlockingFlags()), 1) as fsPromises.FileHandle;
    return await readFileHandleGuarded(handle, pathText, maxBytes);
  } catch (error) {
    capturedError = error;
    hasError = 1;
  } finally {
    const disposeResult = runDisposeStackAwaitable(disposeStack, capturedError, hasError);
    if (disposeResult) await disposeResult;
  }
  throw new Error("unreachable"); // try 必 return；catch 路径经 finally 重抛，不可达
}
