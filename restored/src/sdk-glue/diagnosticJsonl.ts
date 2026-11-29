/**
 * diagnosticJsonl —— SDK 胶水层：诊断 JSONL 追加日志（串行排队写入器 + 退出 flush）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [93047-93053]  诊断上下文 ALS 门控 + per-host 事件集合    U$n/F$n/Xeo/ENe
 *   - [93054-93084]  串行排队写入器                            ije
 *   - [93085-93101]  per-host 记忆体 + 追加入口                $$n/B$n/H$n/j$n
 *   - [93102-93128]  行格式 / 文件路径解析                     vNe/z$n/G$n
 *
 * 原始压缩符号 → 新命名对照表：
 *   oje  → asyncHooks（node:async_hooks，经既有模块等价 import）
 *   U$n  → diagnosticsContextALS（本文件自持 AsyncLocalStorage —— SDK 侧实例，
 *          与 CLI 侧 bundle 27318 行的 KGt 是两个独立对象，故不复用
 *          src/storage/diagnosticLog.ts 里的实例）
 *   F$n  → isDiagnosticsContextActive
 *   Xeo  → diagnosticsEventMemo（mo → PerObjectMemo<Set>）
 *   mo   → PerObjectMemo（../core/noWorkingDirError @1040 同体）
 *   ENe  → swallowAppendError
 *   ije  → QueuedDiagnosticAppender
 *   $$n  → diagnosticAppenderMemo（mo → PerObjectMemo<QueuedDiagnosticAppender>）
 *   B$n  → diagnosticAppenderOf（t1 → hostStateOf；p7.host 语义）
 *   t1   → hostStateOf（../core/sessionContext @765 同体）
 *   H$n  → appendDiagnosticLog
 *   j$n  → resolveDiagnosticPayload
 *   vNe  → formatDiagnosticLine
 *   Gt   → safeJsonStringify（../core/debugLogger；原 bundle 72104，try/catch
 *          JSON.stringify，异常时 undefined）
 *   z$n  → diagnosticsFilePath
 *   G$n  → isDisklessForDiagnostics
 *   F$n()/$u()  → isDiagnosticsContextActive() ? isDisklessSession() : …
 *   $u   → isDisklessSession（../core/sessionContext；v_().host…diskless()）
 *   FUe  → isDisklessProcess（../core/sessionContext；p7.host…diskless()）
 *   yi   → getSafeFs（../core/safeFs 的 `_7` 门面）
 *   rje  → pathMod（node:path，仅用 dirname）
 *   jUe  → registerProcessCleanup（../core/batchedWriter；CLI 侧 wd @5487 同体）
 *   MT   → env 常量（CLAUDE_CODE_DIAGNOSTICS_FILE → ../env/telemetryEnvVars）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 行字段顺序 timestamp/level/event/data/cc_version，cc_version 恒为
 *     "0.3.317"（bundle 内 MACRO 已被内联为 `typeof { VERSION: "0.3.317" } <
 *     "u" ? "0.3.317" : "unknown"`，恒真分支，逐字保留该表达式）。
 *   - 载荷取值/格式化失败 → { diagnostics_payload_failed: true }。
 *   - mode "now" → 同步 appendFileSync（吞错）；默认 "queued" → 排队写入器。
 *   - 排队写入器：同一文件尾项合并；appendFile 失败先建目录再重试；首次使用
 *     注册退出 flush。
 *   - diskless 会话/进程时 diagnosticsFilePath() 返回 undefined（禁用）。
 */

import { AsyncLocalStorage } from "async_hooks";
import * as pathMod from "path";

import { PerObjectMemo } from "../core/noWorkingDirError";
import { registerProcessCleanup } from "../core/batchedWriter";
import { getSafeFs } from "../core/safeFs";
import { safeJsonStringify } from "../core/debugLogger";
import { hostStateOf, isDisklessProcess, isDisklessSession } from "../core/sessionContext";
import { CLAUDE_CODE_DIAGNOSTICS_FILE } from "../env/telemetryEnvVars";

// ---------------------------------------------------------------------------
// [93047-93053] U$n/F$n/Xeo：诊断上下文 ALS 门控 + per-host 事件集合
// ---------------------------------------------------------------------------

/** `U$n`（@93048）：SDK 侧诊断上下文 AsyncLocalStorage（独立实例）。 */
export const diagnosticsContextALS = new AsyncLocalStorage<unknown>();

/** `F$n`（@93050-93052）：当前是否存在诊断上下文。 */
export function isDiagnosticsContextActive(): boolean {
  return diagnosticsContextALS.getStore() !== void 0;
}

/** `Xeo`（@93052）：per-host 诊断事件集合记忆体（mo → PerObjectMemo<Set>）。 */
export const diagnosticsEventMemo = new PerObjectMemo<Set<unknown>>(() => new Set());

/** `ENe`（@93053）：吞掉追加/建目录错误的空函数。 */
function swallowAppendError(): void {}

// ---------------------------------------------------------------------------
// [93054-93084] ije：串行排队写入器
// ---------------------------------------------------------------------------

/**
 * `ije`（@93054-93084）→ QueuedDiagnosticAppender：串行排队追加。
 * - 同一 logFile 的尾项就地合并（`notStarted.at(-1)`）；
 * - pendingWrite 链上逐项 shift 落盘，链上错误整体吞掉；
 * - 首次使用时注册进程退出 flush（jUe → registerProcessCleanup）；
 * - appendFile 失败（含目录缺失）→ mkdir(dirname) 后重试一次。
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
    if (entry === void 0) return;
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
// [93085-93101] $$n/B$n/H$n/j$n：per-host 记忆体 + 追加入口
// ---------------------------------------------------------------------------

/** `$$n`（@93085）：per-host QueuedDiagnosticAppender 记忆体。 */
export const diagnosticAppenderMemo = new PerObjectMemo<QueuedDiagnosticAppender>(() => new QueuedDiagnosticAppender());

/** `B$n`（@93087-93089）：当前 host 的排队写入器（t1 → hostStateOf）。 */
export function diagnosticAppenderOf(): QueuedDiagnosticAppender {
  return hostStateOf(diagnosticAppenderMemo);
}

/**
 * `j$n`（@93098-93102）→ resolveDiagnosticPayload：载荷可为值或取值函数；
 * 取值/调用失败或为空时回退 {}，取值抛错时给失败标记。
 */
function resolveDiagnosticPayload(payload: unknown): Record<string, unknown> {
  try {
    return ((typeof payload === "function" ? payload() : payload) as Record<string, unknown>) ?? {};
  } catch {
    return { diagnostics_payload_failed: true };
  }
}

/**
 * `H$n`（@93090-93097）→ appendDiagnosticLog：追加一条诊断 JSONL。
 * 先解析目标文件（diskless 时直接返回），再格式化（格式化失败降级为
 * diagnostics_payload_failed 标记行），最后按 mode 分发：
 * "now" → 同步 appendFileSync（吞错）；默认 "queued" → 排队写入器。
 */
export function appendDiagnosticLog(level: string, event: string, payload: unknown, mode: "queued" | "now" = "queued"): void {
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
// [93102-93128] vNe/z$n/G$n：行格式 / 文件路径解析
// ---------------------------------------------------------------------------

/**
 * `vNe`（@93112-93128）→ formatDiagnosticLine：一条 JSONL。
 * cc_version：bundle 内 MACRO 版本宏已被内联为对象字面量
 * `typeof { VERSION: "0.3.317" } < "u" ? "0.3.317" : "unknown"` —— 表达式恒真，
 * 观察值恒为 "0.3.317"；按 1:1 规则逐字保留该表达式。
 */
function formatDiagnosticLine(level: string, event: string, data: Record<string, unknown>): string {
  const line = {
    timestamp: new Date().toISOString(),
    level,
    event,
    data,
    cc_version: typeof { VERSION: "0.3.317" } < "u" ? "0.3.317" : "unknown",
  };
  return (
    safeJsonStringify(line) +
    `
`
  );
}

/**
 * `G$n`（@93126-93128）→ isDisklessForDiagnostics：诊断上下文内看会话级
 * diskless（$u），否则看进程级（FUe）。
 */
function isDisklessForDiagnostics(): boolean {
  return isDiagnosticsContextActive() ? isDisklessSession() : isDisklessProcess();
}

/** `z$n`（@93124-93125）→ diagnosticsFilePath：diskless 时禁用（undefined）。 */
export function diagnosticsFilePath(): string | undefined {
  return isDisklessForDiagnostics() ? void 0 : CLAUDE_CODE_DIAGNOSTICS_FILE.parse(process.env.CLAUDE_CODE_DIAGNOSTICS_FILE);
}
