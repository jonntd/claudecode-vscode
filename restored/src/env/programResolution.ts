/**
 * 会话能力守卫（programGuard/refuseIfDiskless）与 Windows 程序解析（System32 where.exe，5s 超时 + 每 host 结果缓存）。
 *
 * 来源：vendor/bundle.pretty.js 16021-16124（YW/ob 两模块）
 *   - [16021-16026]  bP/SP + yP 文案（YW 模块，init @16027-16030 仅依赖 Zt/Fe）
 *   - [16032-16114]  wmt/E_e/__e/Tmt/v_e/kmt/Dd
 *   - [16116-16123]  ob 模块装配（require + Cmt/Amt 赋值）
 *   - 注：16125 起为 ZW（lodash 全局对象探测）等 vendor 模块，本文件不含。
 *
 * 原始压缩符号 → 新命名对照表：
 *   bP   → isDisklessForProgramGuard    （jn() 直通；jn → src/core/sessionContext.isDisklessSession）
 *   SP   → refuseIfDiskless             （programGuard：diskless 会话拒绝程序启动）
 *   yP   → PROGRAMS_UNAVAILABLE_MESSAGE
 *   YW   → （模块 init，仅 Zt()/Fe()）
 *   wmt  → isWin32Platform
 *   E_e  → ResolvedMapCache             （程序名 → 解析结果（路径或 null）的每 host 缓存）
 *   __e  → isMissingPath                （lstat throwIfNoEntry 判缺失）
 *   Tmt  → hasInterestingExtension      （可执行扩展名过滤）
 *   Amt  → INTERESTING_EXECUTABLE_EXTENSIONS
 *   xmt  → WHERE_EXE_TIMEOUT_MS         （5000）
 *   v_e  → resolveViaWhereExe
 *   kmt  → isWhereNotFoundStatus        （status===1 且无 signal/code → where 未找到）
 *   Dd   → resolveWindowsProgram
 *   Cmt  → resolvedMapCacheMemo         （new lt(() => new E_e())，键为会话 host）
 *   Lie  → envStringTrimmed（src/core/stringSanitize）
 *   fy   → isInsideWindowsAliasDir（src/core/pathSafety）
 *   lt   → PerHostContext（src/core/perHostContext）
 *   Hn   → getSessionContext（src/core/sessionContext）
 *   Jo   → TelemetrySafeError（src/core/telemetrySafeError）
 */

import { execFileSync } from "child_process";
import { lstatSync } from "fs";
import * as path from "path";
import { PerHostContext } from "../core/perHostContext";
import { getSessionContext, isDisklessSession } from "../core/sessionContext";
import { isInsideWindowsAliasDir } from "../core/pathSafety";
import { envStringTrimmed } from "../core/stringSanitize";
import { TelemetrySafeError } from "../core/telemetrySafeError";

/** yP（@16025）：diskless 会话拒绝程序启动时的错误文案。 */
export const PROGRAMS_UNAVAILABLE_MESSAGE = "Programs are unavailable in this session; the command was not run.";

/** bP（@16021-16022）：程序守卫视角的 diskless 判定（jn 直通）。 */
function isDisklessForProgramGuard(): boolean {
  return isDisklessSession();
}

/**
 * SP（@16023-16026）：programGuard——diskless 会话中拒绝程序启动。
 * 抛 TelemetrySafeError（Jo），telemetryMessage 为固定文案。
 */
export function refuseIfDiskless(): void {
  if (isDisklessForProgramGuard()) {
    throw new TelemetrySafeError(PROGRAMS_UNAVAILABLE_MESSAGE, "a program start was refused in a diskless session");
  }
}

// ============================================================================
// ob 模块：Windows 程序解析（@16032-16123）
// ============================================================================

/** wmt（@16032-16034）：当前平台是否 win32。 */
function isWin32Platform(): boolean {
  return process.platform === "win32";
}

/** Amt（@16122）：视为"可执行"的扩展名集合（小写）。 */
const INTERESTING_EXECUTABLE_EXTENSIONS = new Set<string>([".com", ".exe", ".bat", ".cmd"]);

/** xmt（@16121）：where.exe 执行超时（毫秒）。 */
const WHERE_EXE_TIMEOUT_MS = 5000;

/**
 * E_e（@16035-16046）：ResolvedMapCache——程序名到解析结果的缓存。
 * 值为 string（已解析路径）或 null（已确认不存在）。
 */
class ResolvedMapCache {
  resolved = new Map<string, string | null>();
  lookup(name: string): string | null | undefined {
    return this.resolved.get(name);
  }
  remember(name: string, resolved: string | null): void {
    this.resolved.set(name, resolved);
  }
  forget(name: string): void {
    this.resolved.delete(name);
  }
}

/** Cmt（@16121）：每 host 一份 ResolvedMapCache（lt，键 = 会话 host 对象）。 */
const resolvedMapCacheMemo = new PerHostContext<ResolvedMapCache>(() => new ResolvedMapCache());

/**
 * __e（@16047-16053）：路径是否缺失（lstat throwIfNoEntry → undefined）；
 * lstat 本身抛错按"不缺失"处理。
 */
function isMissingPath(p: string): boolean {
  try {
    return lstatSync(p, { throwIfNoEntry: false }) === undefined;
  } catch {
    return false;
  }
}

/**
 * Tmt（@16054-16059）：候选路径是否带"可执行"扩展名。
 * 小写 → 去目录部分 → 去尾部空格/点；最后一个 "."（位置 >0）之后的扩展名须命中 Amt。
 */
function hasInterestingExtension(p: string): boolean {
  const normalized = p
    .toLowerCase()
    .replace(/.*[\\/]/, "")
    .replace(/[. ]+$/, "");
  const dot = normalized.lastIndexOf(".");
  return dot > 0 && INTERESTING_EXECUTABLE_EXTENSIONS.has(normalized.slice(dot));
}

/**
 * kmt（@16097-16106）：where.exe 的退出状态是否表示"未找到"（status===1 且无 signal/code）。
 */
function isWhereNotFoundStatus(error: unknown): boolean {
  if (error === null || typeof error !== "object") return false;
  const status = "status" in error ? (error as { status?: unknown }).status : undefined;
  const signal = "signal" in error ? (error as { signal?: unknown }).signal : undefined;
  const code = "code" in error ? (error as { code?: unknown }).code : undefined;
  return status === 1 && !signal && !code;
}

/**
 * v_e（@16060-16096）：经 System32 where.exe 解析程序名（带缓存）。
 * 命中缓存：路径仍存在 → 返回；路径已消失 → forget；
 * 缓存 null（确认不存在）：allowCachedNull 为 false 时直接返回 null，否则 forget 重试。
 * 未命中：SYSTEMROOT\System32\where.exe 同步执行（5s 超时、windowsHide），
 * 逐行过滤：缺失跳过；落入 cwd 的 WindowsApps 别名树（fy）仅标记 seen；
 * 无可执行扩展名跳过；首个幸存者写缓存并返回。
 * 有结果但全部被别名树吞掉（seen=true）→ 不缓存 null；
 * 无结果 → 缓存 null。where 以 status 1 退出（未找到）→ 缓存 null。
 */
function resolveViaWhereExe(name: string, allowCachedNull = false): string | null {
  const cache = resolvedMapCacheMemo.of(getSessionContext().host);
  const cached = cache.lookup(name);
  if (cached !== undefined) {
    if (cached !== null) {
      if (!isMissingPath(cached)) return cached;
      cache.forget(name);
    } else {
      if (!allowCachedNull) return cached;
      cache.forget(name);
    }
  }
  const systemRoot = envStringTrimmed("SYSTEMROOT") || "C:\\Windows";
  const whereExe = path.join(systemRoot, "System32", "where.exe");
  try {
    const lines = execFileSync(whereExe, [name], {
      stdio: "pipe",
      encoding: "utf8",
      timeout: WHERE_EXE_TIMEOUT_MS,
      windowsHide: true,
      env: process.env,
    })
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    const cwd = process.cwd();
    let sawAliasDirHit = false;
    for (const candidate of lines) {
      if (isMissingPath(candidate)) continue;
      if (isInsideWindowsAliasDir(candidate, cwd)) {
        sawAliasDirHit = true;
        continue;
      }
      if (!hasInterestingExtension(candidate)) continue;
      cache.remember(name, candidate);
      return candidate;
    }
    if (lines.length > 0 && !sawAliasDirHit) cache.remember(name, null);
    return null;
  } catch (error) {
    if (isWhereNotFoundStatus(error)) cache.remember(name, null);
    return null;
  }
}

/**
 * Dd（@16107-16113）：Windows 程序解析入口。
 * 非 win32 或名称本身含路径分隔符 → 原样返回；否则走 where.exe 解析。
 */
export function resolveWindowsProgram(name: string, allowCachedNull = false): string | null {
  if (!isWin32Platform()) return name;
  if (name.includes("/") || name.includes("\\")) return name;
  return resolveViaWhereExe(name, allowCachedNull);
}
