/**
 * diagnosticLog.ts —— 诊断 JSONL 日志（AsyncLocalStorage 门控 + 排队写入器）、
 * 目录确保状态袋、共享 open 标志与存储 ALS。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [27311-27323]  诊断上下文 ALS 门控       Rxe/KGt/l3r（Oxe 模块）
 *   - [27320-27346]  排队写入器                Pxe/Lxe
 *   - [27347-27397]  追加入口                  VGt/Xd/YGt/Ixe/ZGt/XGt（MD 模块）
 *   - [27399-27418]  目录确保状态袋            Nxe/x3r（Mxe 模块）
 *   - [27429-27433]  共享 open 标志            lS 模块：M3/U3/Ag
 *   - [27435-27437]  存储 ALS                  Fxe 模块：P3r
 *
 * 原始压缩符号 → 新命名对照：
 *   Rxe  → isDiagnosticsContextActive    KGt → diagnosticsContextALS     kxe → asyncHooks
 *   l3r  → diagnosticsEventMemo（lt → PerObjectMemo<Set>）               Oxe → （装配模块）
 *   Pxe  → swallowAppendError            Lxe → QueuedDiagnosticAppender
 *   VGt  → diagnosticAppenderOf（Ns → hostStateOf）  qGt → diagnosticAppenderMemo
 *   Xd   → appendDiagnosticLog           YGt → resolveDiagnosticPayload  Ixe → formatDiagnosticLine
 *   ZGt  → diagnosticsFilePath           XGt → isDisklessForDiagnostics  Dxe → pathMod
 *   Gi   → safeJsonStringify（@8135 本地还原：try/catch JSON.stringify，异常时 undefined）
 *   MACRO → 构建期版本宏（经 globalThis 探测）
 *   wd   → registerProcessCleanup（../core/batchedWriter @5487 同体）
 *   $t   → getSafeFs（../core/safeFs @8444 同体）
 *   ln   → env 常量（CLAUDE_CODE_DIAGNOSTICS_FILE → ../env/telemetryEnvVars）
 *   jn   → isDisklessSession   Th → isDisklessProcess（../core/sessionContext）
 *   Nxe  → EnsuredDirsState            x3r → ensuredDirsStateMemo          Mxe → （装配模块）
 *   M3   → fsSync                      U3  → O_NONBLOCK_FLAG               Ag  → O_NOFOLLOW_NONBLOCK_FLAGS
 *   P3r  → storageContextALS           Uxe → asyncHooks（Fxe 装配）
 *   lt   → PerObjectMemo（../core/noWorkingDirError）
 */

import { AsyncLocalStorage } from "async_hooks";
import * as pathMod from "path";
import { constants as fsConstants } from "fs";
import { PerObjectMemo } from "../core/noWorkingDirError";
import { registerProcessCleanup } from "../core/batchedWriter";
import { getSafeFs } from "../core/safeFs";
import { hostStateOf, isDisklessProcess, isDisklessSession } from "../core/sessionContext";
import { CLAUDE_CODE_DIAGNOSTICS_FILE } from "../env/telemetryEnvVars";

// ---------------------------------------------------------------------------
// [27311-27323] Oxe：诊断上下文 ALS 门控
// ---------------------------------------------------------------------------

/** KGt：诊断事件上下文 AsyncLocalStorage（是否处于被门控的诊断上下文内）。 */
export const diagnosticsContextALS = new AsyncLocalStorage<unknown>();

/** Rxe → isDiagnosticsContextActive：当前是否存在诊断上下文。 */
export function isDiagnosticsContextActive(): boolean {
  return diagnosticsContextALS.getStore() !== undefined;
}

/** l3r：per-host 诊断事件集合记忆体（lt → PerObjectMemo<Set>）。 */
export const diagnosticsEventMemo = new PerObjectMemo<Set<unknown>>(() => new Set());

// ---------------------------------------------------------------------------
// [27320-27346] Pxe/Lxe：排队写入器
// ---------------------------------------------------------------------------

/** Pxe → swallowAppendError：吞掉追加错误。 */
function swallowAppendError(): void {}

/**
 * Lxe → QueuedDiagnosticAppender：串行排队追加（同文件尾项合并），首次使用时
 * 注册进程退出 flush；目录缺失时先建目录再重试。
 */
export class QueuedDiagnosticAppender {
  pendingWrite: Promise<void> = Promise.resolve();
  cleanupRegistered = false;
  notStarted: { logFile: string; lines: string }[] = [];
  appendOldest: () => Promise<void> = this.appendOldestNotStarted.bind(this);

  append(logFile: string, lines: string): void {
    const last = this.notStarted.at(-1);
    if (last?.logFile === logFile) {
      last.lines += lines;
      return;
    }
    this.notStarted.push({ logFile, lines });
    this.pendingWrite = this.pendingWrite.then(this.appendOldest).catch(swallowAppendError);
    if (!this.cleanupRegistered) {
      this.cleanupRegistered = true;
      registerProcessCleanup(() => this.flush());
    }
  }

  async appendOldestNotStarted(): Promise<void> {
    const entry = this.notStarted.shift();
    if (entry === undefined) return;
    const safeFs = getSafeFs();
    try {
      await safeFs.appendFile(entry.logFile, entry.lines);
    } catch {
      await safeFs.mkdir(pathMod.dirname(entry.logFile)).catch(swallowAppendError);
      await safeFs.appendFile(entry.logFile, entry.lines);
    }
  }

  flush(): Promise<void> {
    return this.pendingWrite;
  }
}

// ---------------------------------------------------------------------------
// [27347-27397] MD：追加入口
// ---------------------------------------------------------------------------

/** qGt：per-host QueuedDiagnosticAppender 记忆体（lt → PerObjectMemo）。 */
export const diagnosticAppenderMemo = new PerObjectMemo<QueuedDiagnosticAppender>(() => new QueuedDiagnosticAppender());

/** VGt → diagnosticAppenderOf：当前 host 的排队写入器（Ns → hostStateOf）。 */
export function diagnosticAppenderOf(): QueuedDiagnosticAppender {
  return hostStateOf(diagnosticAppenderMemo);
}

/**
 * Gi（@8135-8146）→ safeJsonStringify：JSON.stringify 的 try/catch 包装
 * （异常时返回 undefined；replacer/space 透传）。本地还原。
 */
function safeJsonStringify(value: unknown, replacer?: unknown, space?: unknown): string | undefined {
  try {
    return JSON.stringify(value, replacer as undefined, space as undefined);
  } catch {
    return undefined;
  }
}

/** MACRO：构建期版本宏（bundle 内为编译期注入的全局；此处经 globalThis 探测）。 */
const MACRO_GLOBAL = (globalThis as { MACRO?: { VERSION?: string } }).MACRO;

/** YGt → resolveDiagnosticPayload：函数或值皆可；取值/调用失败时给失败标记。 */
function resolveDiagnosticPayload(payload: unknown): Record<string, unknown> {
  try {
    return ((typeof payload === "function" ? payload() : payload) as Record<string, unknown>) ?? {};
  } catch {
    return { diagnostics_payload_failed: true };
  }
}

/** Ixe → formatDiagnosticLine：一条 JSONL（timestamp/level/event/data/cc_version）。 */
function formatDiagnosticLine(level: string, event: string, data: Record<string, unknown>): string {
  const line = {
    timestamp: new Date().toISOString(),
    level,
    event,
    data,
    cc_version: MACRO_GLOBAL !== undefined ? MACRO_GLOBAL.VERSION : "unknown",
  };
  const serialized =
    safeJsonStringify(line) ??
    JSON.stringify({
      timestamp: line.timestamp,
      level: line.level,
      event: line.event,
      data: { error: "[unserializable diagnostic data]" },
      cc_version: line.cc_version,
    });
  return serialized + "\n";
}

/** XGt → isDisklessForDiagnostics：诊断上下文内看会话级 diskless，否则看进程级。 */
function isDisklessForDiagnostics(): boolean {
  return isDiagnosticsContextActive() ? isDisklessSession() : isDisklessProcess();
}

/** ZGt → diagnosticsFilePath：diskless 时禁用（undefined），否则取环境配置路径。 */
export function diagnosticsFilePath(): string | undefined {
  return isDisklessForDiagnostics() ? undefined : CLAUDE_CODE_DIAGNOSTICS_FILE.parse(process.env.CLAUDE_CODE_DIAGNOSTICS_FILE);
}

/**
 * Xd → appendDiagnosticLog：追加一条诊断 JSONL。
 * mode："queued"（经 per-host 排队写入器）或 "now"（同步追加）。
 */
export function appendDiagnosticLog(
  level: string,
  event: string,
  payload: unknown,
  mode: "queued" | "now" = "queued",
): void {
  const logFile = diagnosticsFilePath();
  if (!logFile) return;
  let line: string;
  try {
    line = formatDiagnosticLine(level, event, resolveDiagnosticPayload(payload));
  } catch {
    line = formatDiagnosticLine(level, event, { diagnostics_payload_failed: true });
  }
  if (mode === "now") {
    try {
      getSafeFs().appendFileSync(logFile, line);
    } catch {}
  } else {
    diagnosticAppenderOf().append(logFile, line);
  }
}

// ---------------------------------------------------------------------------
// [27399-27418] Nxe：目录确保状态袋（Mxe 模块）
// ---------------------------------------------------------------------------

/** Nxe → EnsuredDirsState：已确保目录与子进程临时目录记忆体槽位。 */
export class EnsuredDirsState {
  ensured: unknown = undefined;
  childProcessTmpDirMemo: unknown = undefined;

  markEnsured(ensured: unknown): void {
    this.ensured = ensured;
  }

  setChildProcessTmpDirMemo(memo: unknown): void {
    this.childProcessTmpDirMemo = memo;
  }
}

/** x3r：per-host EnsuredDirsState 记忆体。 */
export const ensuredDirsStateMemo = new PerObjectMemo<EnsuredDirsState>(() => new EnsuredDirsState());

// ---------------------------------------------------------------------------
// [27429-27437] lS/Fxe：共享 open 标志与存储 ALS
// ---------------------------------------------------------------------------

/** U3：非 win32 的 O_NONBLOCK。 */
export const O_NONBLOCK_FLAG = process.platform === "win32" ? 0 : fsConstants.O_NONBLOCK;

/** Ag：非 win32 的 O_NOFOLLOW | O_NONBLOCK。 */
export const O_NOFOLLOW_NONBLOCK_FLAGS = process.platform === "win32" ? 0 : fsConstants.O_NOFOLLOW | O_NONBLOCK_FLAG;

/** P3r：存储上下文 AsyncLocalStorage（存储后端批次消费）。 */
export const storageContextALS = new AsyncLocalStorage<unknown>();
