/**
 * debugLogger —— 调试日志器（原始模块 `zn`）+ 慢操作插桩与安全 JSON（`Wi` 模块）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [7468-8105]  zn 模块体：级别名判定（tit）、debug 文件路径解析（Wse）、
 *                  v5/raw 落盘决策（qse）、userNamed 路径（VH）、v5 错误判定（iit）、
 *                  storageV5 保留开关（sit）、v5 追加（Vse）、日志器类（Yse）、
 *                  配置单例（Zse）、装配（lit/cit/uit/we）
 *   - [8106-8126]  zn 模块 init：fs/promises、path、LOG_LEVELS、控制字符正则、
 *                  常量（10 MiB/1 MiB/1e4/262144/5000/100）、per-host 配置记忆体
 *   - [8132-8182]  Wi 模块：安全 JSON stringify/parse（Gi/Us，try/finally Nr/Mr
 *                  包装）、纯包装（Xse/OR）、span 描述（Jse/pit/xo）、
 *                  慢操作阈值（Xwr，env CLAUDE_CODE_SLOW_OPERATION_THRESHOLD_MS，默认 20ms）
 *
 * 依赖注入说明（跨批次边界）：
 *   - xt/isTruthyEnvValue（@844）→ src/core/envBooleans.ts
 *   - a2（@602，win32 歧义路径判定）→ src/core/pathSafety.ts 的 isWin32UnsafePath
 *   - We/z0（@136/@143，ENOENT/EISDIR 判定）→ 基于	pathSafety.getErrorCodeFromUnknown 的本地同体副本
 *   - Cie/kie/Rie（@5526/@5548/@5591）、Ms/Mie（@5673/@5642）→ src/core/stringSanitize.ts
 *   - tse/RH/ha（@6035/@6040/@6073）→ src/core/networkInfoExtraction.ts
 *     （escapeInvisibleToUnicodeEscapes / escapeAllToUnicodeEscapes / INVISIBLE_CLASS_SOURCE）
 *   - Nse（@6855，Cot.redact）→ src/redaction/redactionEngine.ts 的 redactSecrets
 *   - mH/yie/vh/Sie/wd/Hie/mw（@5408/@5407/@842/@5417/@5487/@5785/@5397）→ src/core/batchedWriter.ts
 *   - Xn（@292）→ src/core/abortUtils.ts 的 raceWithDeadline
 *   - yn/Wnt（@1036，调试开关；Wnt 在 bundle 中无赋值点，恒 false）→ src/core/perHostContext.ts 的 isDebugEnabled
 *   - lt/Ns（@1049/@5318）→ src/core/noWorkingDirError.ts 的 PerObjectMemo +
 *     src/core/sessionContext.ts 的 hostStateOf
 *   - _y/jn（@5326/@5343）→ src/core/sessionContext.ts 的 sessionId/isDisklessSession
 *   - Nr/Mr/hnt/gnt（@40-76，TS `using` 降级运行时助手，bundle 顶层）→ 本文件
 *     pushUsingDisposable/runDisposeStack（1:1 语义，含 SuppressedError 链）
 *
 * 原始压缩符号 → 新命名对照表：
 *   tit  → isLogLevelName             Wse  → resolveDebugFilePath
 *   Kse  → noopAppendCatch            rit  → confirmAppendStuck
 *   qse  → computeAppendDecision      VH   → userNamedDebugPath
 *   iit  → isHostFilesEnoentFailure   sit  → keepStorageV5WhenAsyncHooks
 *   Vse  → appendToV5Storage          Yse  → DebugLogger
 *   Zse  → DebugLoggerConfig          lit  → getDebugLoggerConfig
 *   cit  → createDebugLogger          uit  → getDebugLogger
 *   we   → logDebug（全局调试日志入口）
 *   ti   → fsp（node:fs/promises）    Co   → nodePath
 *   YH   → LOG_LEVELS                 Yot  → DEBUG_INVISIBLE_CHAR_REGEX
 *   Zot  → ROTATE_SIZE_LIMIT（10485760）
 *   zse  → BACKLOG_BYTE_LIMIT（1048576）
 *   Xot  → BACKLOG_STALL_MS（1e4）    Jot  → CHUNK_GROUP_BYTE_LIMIT（262144）
 *   Qot  → STUCK_SUSPECT_AFTER_MS（5000）
 *   Gse  → STUCK_CONFIRM_DELAY_MS（100）
 *   eit  → boundInvoke（vh((e) => e())）
 *   nit  → V5_ONLY_DECISION（{ arm: "v5", target: null }）
 *   oit  → EMPTY_LOG_ORIGIN（{ sessionId: "", fromBackend: false }）
 *   ait  → debugLoggerConfigMemo
 *   pit  → getNoopSpan                xo   → slowOperationSpan（标签模板）
 *   dit  → noopDisposableTarget       Xwr  → SLOW_OPERATION_THRESHOLD_MS
 *   Gi   → safeJsonStringify          Us   → safeJsonParse
 *   Xse  → plainJsonStringify         OR   → plainJsonParse
 *   Jse  → describeValueForSpan
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - env：CLAUDE_CODE_DEBUG_LOG_LEVEL（级别名，默认 "debug"）、
 *     CLAUDE_CODE_DEBUG_LOGS_DIR、DEBUG、DEBUG_SDK、
 *     CLAUDE_CODE_SLOW_OPERATION_THRESHOLD_MS（默认 20）
 *   - argv：--debug=<filter>、--debug-to-stderr / -d2e、--debug-file=<path> /
 *     --debug-file <path>、--debug / -d、"--" 之后的透传段被裁剪（除非注入了
 *     debug argv 读取器）
 *   - 级别：{ verbose: 0, debug: 1, info: 2, warn: 3, error: 4 }
 *   - arm："v5"（来自 configHome 的会话日志，前端行）/ "raw"（其余）
 *   - 日志行：`${ISO 时间} [${级别大写}] ${内容}\n`；多行内容经
 *     JSON.stringify 压平；控制字符（除 \t）以 \uXXXX/␤ 形式转义
 *   - 常量：轮转 10485760、积压上限 1048576、停摆窗 1e4、分块组上限 262144、
 *     停摆嫌疑 5000、确认延时 100、writer 参数 1000/100
 *   - 丢弃提示行：`${ISO} [WARN] debug messages not logged: ${n} since the line
 *     above, because writes to this log were over 10 s behind, with over 1 MiB waiting\n`
 *   - markLatest 拒绝告警："debug log: the storage backend refused markLatest;
 *     <debug folder>/latest is not pointed in this process"（warn 级）
 *   - 超限文案两条（log 内 maxMessageLength / leftOutBefore）
 */

import * as fsp from "fs/promises";
import * as nodePath from "path";

import { raceWithDeadline } from "./abortUtils";
import {
  asyncHooksAvailable,
  bindAsyncResource,
  createBatchedWriter,
  memorySpaceFactories,
  processRunContext,
  registerProcessCleanup,
  writeStderr,
  type BatchedWriter,
  type MemorySpaceSpec,
} from "./batchedWriter";
import { isTruthyEnvValue } from "./envBooleans";
import {
  escapeAllToUnicodeEscapes,
  escapeInvisibleToUnicodeEscapes,
  INVISIBLE_CLASS_SOURCE,
} from "./networkInfoExtraction";
import { isDebugEnabled } from "./perHostContext";
import { PerObjectMemo } from "./noWorkingDirError";
import {
  getDebugArgvReader,
  getDebugFilter,
  shouldIncludeErrorText,
  cachedConfigDir,
  configDirOrDisklessNull,
  type DebugFilterSpec,
} from "./stringSanitize";
import { SAFE_FS } from "./safeFs";
import { getErrorCodeFromUnknown, isWin32UnsafePath } from "./pathSafety";
import { hostStateOf, isDisklessSession, sessionId } from "./sessionContext";
import { redactSecrets } from "../redaction/redactionEngine";

// ============================================================================
// `using` 降级运行时助手（hnt/gnt/Nr/Mr @40-76，bundle 顶层共享）
// ============================================================================

/** `hnt`/`gnt`（@40-41）：Symbol.dispose / Symbol.asyncDispose 兼容取值。 */
const SYMBOL_DISPOSE: symbol = (Symbol as { dispose?: symbol }).dispose ?? Symbol.for("Symbol.dispose");
const SYMBOL_ASYNC_DISPOSE: symbol = (Symbol as { asyncDispose?: symbol }).asyncDispose ?? Symbol.for("Symbol.asyncDispose");

/** 可丢弃对象的形状（经 symbol 索引访问 dispose 方法）。 */
type DisposableLike = { [key: symbol]: (() => unknown) | undefined };

/** Nr/Mr 共用的栈条目：[isAsync, dispose?, target?]（纯 async/await 降级占位条目仅含第 0 位）。 */
export type UsingDisposableEntry = [flags: 0 | 1 | undefined, dispose?: () => unknown, target?: unknown];

/**
 * `Nr`（@44-59）：把"using 声明"的目标压入待释放栈并原样返回。
 * 目标为 null/undefined 时仅 async 场景压入占位条目。
 */
export function pushUsingDisposable(stack: UsingDisposableEntry[], target: unknown, isAsync: 0 | 1): unknown {
  if (target != null) {
    if (typeof target !== "object" && typeof target !== "function")
      throw TypeError('Object expected to be assigned to "using" declaration');
    let dispose: (() => unknown) | undefined;
    if (isAsync) dispose = (target as DisposableLike)[SYMBOL_ASYNC_DISPOSE];
    if (dispose === void 0) dispose = (target as DisposableLike)[SYMBOL_DISPOSE];
    if (typeof dispose !== "function") throw TypeError("Object not disposable");
    stack.push([isAsync, dispose, target]);
  } else if (isAsync) {
    stack.push([isAsync]);
  }
  return target;
}

/**
 * `Mr`（@61-76）：弹出并执行待释放栈；第一个错误等待释放完成后抛出，
 * 释放期间的新错误用 SuppressedError（或降级构造）链接。
 */
export function runDisposeStack(stack: UsingDisposableEntry[], error: unknown, hasError: 0 | 1 | undefined): void {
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
  let pendingFlag = hasError;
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
  unwind();
}

// ============================================================================
// Wi 模块：慢操作插桩 + 安全 JSON（[8132-8182]）
// ============================================================================

/**
 * `Xwr`（@8173-8180）：慢操作阈值（毫秒）——
 * env CLAUDE_CODE_SLOW_OPERATION_THRESHOLD_MS（非负数字才生效），缺省 20。
 */
export const SLOW_OPERATION_THRESHOLD_MS: number = (() => {
  const raw = process.env.CLAUDE_CODE_SLOW_OPERATION_THRESHOLD_MS;
  if (raw !== void 0) {
    const parsed = Number(raw);
    if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
  }
  return 20;
})();

/** `dit`（@8181）：no-op 一次性 span 对象（Symbol.dispose 为空操作）。 */
const noopDisposableTarget: DisposableLike = { [SYMBOL_DISPOSE]: () => {} };

/** `pit`/`xo`（@8132-8133/@8182）：慢操作 span 标签模板 —— 本构建返回静态 no-op span。 */
export function slowOperationSpan(_parts: TemplateStringsArray, ..._values: unknown[]): DisposableLike {
  return noopDisposableTarget;
}

/** `Jse`（@8153-8155）：span 描述里的值 —— 字符串折算为长度，其余原样。 */
function describeValueForSpan(value: unknown): unknown {
  return typeof value === "string" ? value.length : value;
}

/**
 * `Gi`（@8135-8145）：JSON.stringify 的慢操作插桩包装 —— 保留产物中的
 * try/catch/finally（Nr/Mr）形态；失败时在 dispose 后原样重抛。
 */
export function safeJsonStringify(
  value: unknown,
  replacer?: (this: unknown, key: string, value: unknown) => unknown,
  space?: string | number,
): string {
  const stack: UsingDisposableEntry[] = [];
  // 产物用 var（函数域、成功路径上为 undefined）；此处以 void 0 初始化等价表达。
  let capturedError: unknown = void 0;
  let hasError: 0 | 1 | undefined = void 0;
  try {
    pushUsingDisposable(stack, slowOperationSpan`JSON.stringify(${describeValueForSpan(value)})`, 0);
    return JSON.stringify(value, replacer, space);
  } catch (error) {
    capturedError = error;
    hasError = 1;
  } finally {
    runDisposeStack(stack, capturedError, hasError);
  }
  throw new Error("unreachable");
}

/** `Xse`（@8147-8149）：无插桩的 JSON.stringify 直通。 */
export function plainJsonStringify(value: unknown): string {
  return JSON.stringify(value);
}

/** `OR`（@8150-8152）：无插桩的 JSON.parse 直通。 */
export function plainJsonParse(text: string): unknown {
  return JSON.parse(text);
}

/** `Us`（@8156-8169）：JSON.parse 的慢操作插桩包装（reviver 可选；失败原样重抛）。 */
export const safeJsonParse = (text: string, reviver?: (this: unknown, key: string, value: unknown) => unknown): unknown => {
  const stack: UsingDisposableEntry[] = [];
  let capturedError: unknown = void 0;
  let hasError: 0 | 1 | undefined = void 0;
  try {
    pushUsingDisposable(stack, slowOperationSpan`JSON.parse(${describeValueForSpan(text)})`, 0);
    return reviver === void 0 ? JSON.parse(text) : JSON.parse(text, reviver);
  } catch (error) {
    capturedError = error;
    hasError = 1;
  } finally {
    runDisposeStack(stack, capturedError, hasError);
  }
  throw new Error("unreachable");
};

// ============================================================================
// zn 模块：常量与装配（[7468-7507] + init [8106-8126]）
// ============================================================================

/** `YH`（init @8112）：日志级别序数表。 */
export const LOG_LEVELS = { verbose: 0, debug: 1, info: 2, warn: 3, error: 4 };

export type DebugLogLevel = keyof typeof LOG_LEVELS;

/** `tit`（@7468-7470）：字符串是否为已声明的日志级别名。 */
function isLogLevelName(value: string): value is DebugLogLevel {
  return Object.hasOwn(LOG_LEVELS, value);
}

/** `Yot`（init @8113）：控制字符正则（\t 例外；ha = Cc/Cf/Cs/Co/Cn/U+2028/U+2029/Default_Ignorable）。 */
const DEBUG_INVISIBLE_CHAR_REGEX = new RegExp(`(?!\\t)[${INVISIBLE_CLASS_SOURCE}]`, "gu");

/** `Zot`（@8092）：单文件轮转上限（10 MiB）。 */
const ROTATE_SIZE_LIMIT = 10485760;
/** `zse`（@8093）：写缓冲字节上限（1 MiB）。 */
const BACKLOG_BYTE_LIMIT = 1048576;
/** `Xot`（@8094）：缓冲满时的停摆判定窗口（10 s）。 */
const BACKLOG_STALL_MS = 1e4;
/** `Jot`（@8095）：单次分块组字节上限（256 KiB）。 */
const CHUNK_GROUP_BYTE_LIMIT = 262144;
/** `Qot`（@8096）：append 无进展的"疑似停摆"阈值（5 s）。 */
const STUCK_SUSPECT_AFTER_MS = 5000;
/** `Gse`（@8097）：疑似停摆的确认延时（100 ms）。 */
const STUCK_CONFIRM_DELAY_MS = 100;

/**
 * `nit`（init @8115）：diskless 会话的 v5-only 决策常量。
 * 产物中该对象字面量仅含 arm/target 两键（configHome/rotate/pointLatest 为
 * undefined），并以共享引用传入 groupLines 的决策位 —— 此处保持同体共享。
 */
const V5_ONLY_DECISION = { arm: "v5", target: null } as AppendDecision;

/** `oit`（init @8116）：空 origin 常量（未启用 v5 存储时复用）。 */
const EMPTY_LOG_ORIGIN: DebugLogOrigin = { sessionId: "", fromBackend: false };

/** `eit`（init @8114）：经 AsyncResource 绑定的调用器（vh((e) => e())）。 */
const boundInvoke = bindAsyncResource((operation: () => Promise<void>) => operation());

// ============================================================================
// 数据形状
// ============================================================================

/** 日志行 origin（v5 存储启用后携带会话与前后端标记）。 */
export interface DebugLogOrigin {
  sessionId: string;
  fromBackend: boolean;
}

/** 单条待写日志行。 */
export interface DebugLogLine {
  origin: DebugLogOrigin;
  content: string;
}

/** 落盘决策（target/arm/configHome/rotate/pointLatest）。 */
export interface AppendDecision {
  target: string | null;
  arm: "v5" | "raw";
  configHome: string;
  rotate: boolean;
  pointLatest: boolean;
}

/** 分组后的追加单元。 */
export interface DebugAppendGroup {
  decision: AppendDecision;
  origin: DebugLogOrigin;
  lines: DebugLogLine[];
}

/** 退出刷写队列条目。 */
interface UnflushedChunk {
  target: string | null;
  sessionId: string;
  armed: boolean;
  content: string;
  queued?: { at: number; owner: DebugLogger; decision: AppendDecision; origin: DebugLogOrigin; needMkdir: boolean };
}

/** 写积压状态（chain/stuck 状态机）。 */
interface DebugBacklog {
  chain: Promise<void>;
  length: number;
  appendSince: number;
  stuck: "no" | "suspected" | "yes";
  droppedCount: number;
  droppedTotal: number;
}

/** 启动期身份（复用构造结果，避免重复解析 argv/env）。 */
export interface DebugLaunchIdentity {
  minLevel: DebugLogLevel;
  filter: DebugFilterSpec | null;
  toStderr: boolean;
  filePath: string | null;
  debugFromLaunch: boolean;
  isAnt?: boolean;
  isTestEnvironment?: boolean;
}

/** 每日志器写入限额。 */
export interface DebugLogLimits {
  maxMessageLength: number;
  admit(length: number): { admitted: boolean; leftOutBefore: number };
  timed(operation: () => void): void;
}

/** v5 存储定位器。 */
export interface V5StorageLocator {
  namespace: string;
  sessionId: string;
  channel: string;
}

/** v5 存储操作结果（判别联合，error 仅在失败侧）。 */
export type V5StorageResult = { ok: true } | { ok: false; error: { code: string; argument?: string; telemetryCode?: string } };

/**
 * v5 存储的宿主文件句柄（轮转用）。
 * 路径参数为 mw 工厂产出的内存空间规格（VH → userNamedDebugPath）。
 */
export interface V5HostFiles {
  stat(pathSpec: MemorySpaceSpec): Promise<{ ok: true; value: { kind: string; size: number } } | { ok: false }>;
  rename(fromPath: MemorySpaceSpec, toPath: MemorySpaceSpec): V5StorageResult | Promise<V5StorageResult>;
  delete(pathSpec: MemorySpaceSpec, options: { missingOk: boolean }): V5StorageResult | Promise<V5StorageResult>;
}

/** v5 存储后端（append + 可选 hostFiles；形状按用点结构化重建）。 */
export interface V5StorageBackend {
  append(locator: V5StorageLocator, entries: Array<{ data: string }>, options?: { markLatest?: boolean }): Promise<V5StorageResult>;
  hostFiles?: V5HostFiles | undefined;
}

/** 日志器依赖（宿主注入）。 */
export interface DebugLoggerDeps {
  argv?: string[] | undefined;
  env: NodeJS.ProcessEnv;
  sessionId(): string;
  configHomeDir(): string;
  onExit(handler: () => void): void;
  registerCleanup(handler: () => unknown): unknown;
  writeToStderr(chunk: string): void;
  isAnt: boolean;
  isTestEnvironment: boolean;
  launchIdentity?: DebugLaunchIdentity | undefined;
  storageV5?: V5StorageBackend | undefined;
  syncExitDrain?: boolean | undefined;
  diskless?(): boolean | undefined;
  defaultFile?(): boolean | undefined;
  limits?(): DebugLogLimits | undefined;
}

// ============================================================================
// zn 模块体：独立函数（[7468-7507]）
// ============================================================================

/** `Wse`（@7471-7473）：--debug-file 路径解析 —— win32 歧义路径（a2）拒收，否则 resolve。 */
function resolveDebugFilePath(pathText: string): string | null {
  return isWin32UnsafePath(pathText) ? null : nodePath.resolve(pathText);
}

/** `Kse`（@7475-7476）：追加失败的吞错 catch。 */
function noopAppendCatch(): void {}

/** `rit`（@7476-7478）：停摆确认定时器回调 —— 期间 appendSince 未变则判死。 */
function confirmAppendStuck(backlog: DebugBacklog, appendSince: number): void {
  backlog.stuck = backlog.appendSince === appendSince ? "yes" : "no";
}

/**
 * `qse`（@7478-7493）：落盘决策 ——
 * 默认目标 = <configHome>/debug/<sessionId>.txt；显式 target 优先（override
 * 目录内同 sessionId 时重定向到 override）；
 * arm：非 backend 行且目标恰为默认路径 → "v5"，否则 "raw"；
 * rotate：仅 raw 且不在 <configHome>/debug/*.txt 形态时；
 * pointLatest：仅 raw 且目标 ≠ 默认路径时。
 */
function computeAppendDecision(origin: DebugLogOrigin, configHome: string, target: string | null, overrideDirectory: string | null): AppendDecision {
  const defaultDir = nodePath.join(configHome, "debug");
  const defaultTarget = nodePath.join(defaultDir, `${origin.sessionId}.txt`);
  let resolvedTarget: string;
  if (target === null) resolvedTarget = defaultTarget;
  else if (overrideDirectory !== null && target === overrideDirectory) resolvedTarget = nodePath.join(overrideDirectory, `${origin.sessionId}.txt`);
  else resolvedTarget = target;
  const arm: "v5" | "raw" = !origin.fromBackend && resolvedTarget === defaultTarget ? "v5" : "raw";
  return {
    target: resolvedTarget,
    arm,
    configHome,
    rotate: arm === "raw" && !(nodePath.dirname(resolvedTarget) === defaultDir && resolvedTarget.endsWith(".txt")),
    pointLatest: arm === "raw" && resolvedTarget !== defaultTarget,
  };
}

/** `VH`（@7494-7496）：把日志路径包成 userNamed 内存空间（绝对化后）。 */
function userNamedDebugPath(pathText: string): MemorySpaceSpec {
  return memorySpaceFactories.userNamed(nodePath.isAbsolute(pathText) ? pathText : nodePath.resolve(pathText));
}

/** `iit`（@7497-7499）：hostFiles 错误是否为"包装过的 ENOENT"。 */
function isHostFilesEnoentFailure(error: { code: string; telemetryCode?: string }): boolean {
  return error.code === "Failed" && error.telemetryCode === "ENOENT";
}

/** `sit`（@7500-7502）：仅当 async_hooks 可用时保留 storageV5。 */
function keepStorageV5WhenAsyncHooks(storage: V5StorageBackend | undefined, asyncHooksPresent: boolean = asyncHooksAvailable): V5StorageBackend | undefined {
  return asyncHooksPresent ? storage : void 0;
}

/** `Vse`（@7503-7508）：向 v5 存储追加一条 debug 行（可携带 markLatest）。 */
async function appendToV5Storage(
  storage: V5StorageBackend,
  sessionIdText: string,
  line: string,
  markLatest: boolean | undefined,
): Promise<"landed" | "refused" | "dropped"> {
  const locator: V5StorageLocator = { namespace: "log", sessionId: sessionIdText, channel: "debug" };
  const result = await processRunContext.run(true, () => storage.append(locator, [{ data: line }], markLatest ? { markLatest: true } : void 0));
  if (result.ok) return "landed";
  return markLatest && result.error.code === "InvalidArgument" && result.error.argument === "opts.markLatest" ? "refused" : "dropped";
}

// ============================================================================
// `Yse` DebugLogger（@7509-8035）
// ============================================================================

/**
 * `Yse`（@7509-8035）：调试日志器。
 * [还原省略] 类体为逐字转录的状态机：launchIdentity 直通或 argv/env 解析
 * （--debug=、--debug-to-stderr/-d2e、--debug-file[=]、DEBUG/DEBUG_SDK env）、
 * 级别过滤、stderr 直写、积压写队列（chain + appendSince 停摆检测）、v5/raw
 * 双臂落盘、10 MiB 轮转、latest symlink、退出时同步刷写 —— 全部分支与顺序
 * 与产物一致；仅把逗号表达式拆为等价语句。
 */
export class DebugLogger {
  deps: DebugLoggerDeps;
  minLevel: DebugLogLevel;
  filter: DebugFilterSpec | null;
  toStderr: boolean;
  filePath: string | null;
  runtimeDebugEnabled = false;
  hasFormattedOutput = false;
  debugFromLaunch: boolean;
  storageV5: V5StorageBackend | undefined;
  writer: BatchedWriter<DebugLogLine> | null = null;
  redirect: ((chunk: string) => void) | null = null;
  unflushedChunks: UnflushedChunk[] = [];
  backlog: DebugBacklog = { chain: Promise.resolve(), length: 0, appendSince: 0, stuck: "no", droppedCount: 0, droppedTotal: 0 };
  appendOldest = this.appendOldestChunks.bind(this);
  backendLinesLogged = 0;
  exiting = false;
  exitHandlerRegistered = false;
  successor: DebugLogger | null = null;
  writtenBytes = -1;
  rotating = false;
  resolvedLogPath: string | null = null;
  overrideDirectory: string | null = null;
  rotationTarget: string | null = null;
  latestMarked = false;
  latestRefused = false;

  constructor(deps: DebugLoggerDeps) {
    this.deps = deps;
    this.storageV5 = keepStorageV5WhenAsyncHooks(deps.storageV5);
    if (deps.launchIdentity !== void 0) {
      this.minLevel = deps.launchIdentity.minLevel;
      this.filter = deps.launchIdentity.filter;
      this.toStderr = deps.launchIdentity.toStderr;
      this.filePath = deps.launchIdentity.filePath;
      this.debugFromLaunch = deps.launchIdentity.debugFromLaunch;
      return;
    }
    const argv = Array.isArray(deps.argv) ? deps.argv : [];
    const argvReader = getDebugArgvReader();
    let filteredArgv: string[];
    if (argvReader !== void 0) filteredArgv = argvReader(argv);
    else {
      const passthroughIndex = argv.indexOf("--");
      filteredArgv = passthroughIndex === -1 ? argv : argv.slice(0, passthroughIndex);
    }
    const configuredLevel = deps.env.CLAUDE_CODE_DEBUG_LOG_LEVEL?.toLowerCase().trim();
    this.minLevel = configuredLevel && isLogLevelName(configuredLevel) ? configuredLevel : "debug";
    const filterArg = filteredArgv.find((arg) => arg.startsWith("--debug="));
    this.filter = filterArg ? getDebugFilter(filterArg.substring(8)) : null;
    this.toStderr = filteredArgv.includes("--debug-to-stderr") || filteredArgv.includes("-d2e");
    let filePath: string | null = null;
    for (let index = 0; index < filteredArgv.length; index++) {
      const arg = filteredArgv[index];
      if (arg.startsWith("--debug-file=")) {
        filePath = resolveDebugFilePath(arg.substring(13));
        break;
      }
      if (arg === "--debug-file" && index + 1 < filteredArgv.length) {
        filePath = resolveDebugFilePath(filteredArgv[index + 1]);
        break;
      }
    }
    this.filePath = filePath;
    this.debugFromLaunch =
      isTruthyEnvValue(deps.env.DEBUG) ||
      isTruthyEnvValue(deps.env.DEBUG_SDK) ||
      filteredArgv.includes("--debug") ||
      filteredArgv.includes("-d") ||
      this.toStderr ||
      filterArg !== void 0 ||
      this.filePath !== null;
  }

  isDebugMode(): boolean {
    return this.runtimeDebugEnabled || this.debugFromLaunch;
  }

  mayWrite(level: DebugLogLevel): boolean {
    return this.takesLevel(level) && (this.deps.isAnt || this.isDebugMode());
  }

  drainsSyncAtExit(): boolean {
    return !(isDebugEnabled() && this.storageV5 !== void 0 && this.deps.syncExitDrain === false);
  }

  launchIdentity(): DebugLaunchIdentity & { isAnt: boolean; isTestEnvironment: boolean } {
    return {
      minLevel: this.minLevel,
      filter: this.filter,
      toStderr: this.toStderr,
      filePath: this.filePath,
      debugFromLaunch: this.debugFromLaunch,
      isAnt: this.deps.isAnt,
      isTestEnvironment: this.deps.isTestEnvironment,
    };
  }

  enableDebugLogging(): boolean {
    const wasDebugMode = this.isDebugMode() || this.deps.isAnt;
    this.runtimeDebugEnabled = true;
    return wasDebugMode;
  }

  logPath(): string {
    return (
      this.filePath ??
      (this.overrideDirectory !== null && this.overrideDirectory === this.deps.env.CLAUDE_CODE_DEBUG_LOGS_DIR
        ? nodePath.join(this.overrideDirectory, `${this.deps.sessionId()}.txt`)
        : null) ??
      this.resolvedLogPath ??
      this.deps.env.CLAUDE_CODE_DEBUG_LOGS_DIR ??
      this.defaultLogPath()
    );
  }

  defaultLogPath(sessionIdText: string = this.deps.sessionId()): string {
    return nodePath.join(this.deps.configHomeDir(), "debug", `${sessionIdText}.txt`);
  }

  learnedOverrideDirectory(): string | null {
    return this.overrideDirectory;
  }

  isArmed(): boolean {
    return this.storageV5 !== void 0;
  }

  takesLevel(level: DebugLogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.minLevel];
  }

  log(message: string, { level }: { level: DebugLogLevel } = { level: "debug" }): void {
    if (!this.takesLevel(level)) return;
    const limits = this.deps.limits?.();
    if (limits === void 0) {
      this.emit(message, level);
      return;
    }
    const boundedMessage =
      message.length > limits.maxMessageLength
        ? `debug message not logged: it has ${message.length} characters, over this log's fixed limit of ${limits.maxMessageLength} per message`
        : message;
    const { admitted, leftOutBefore } = limits.admit(boundedMessage.length);
    if (!admitted) return;
    limits.timed(() => {
      if (leftOutBefore > 0)
        this.emit(`debug messages not logged: ${leftOutBefore} since this log's last line, over its fixed limit on how much it logs at a time`, level);
      this.emit(boundedMessage, level);
    });
  }

  emit(message: string, level: DebugLogLevel): void {
    if (!this.shouldLog(message)) return;
    let sanitized = redactSecrets(message.trim());
    sanitized = sanitized.includes(`
`)
      ? escapeInvisibleToUnicodeEscapes(safeJsonStringify(sanitized))
      : sanitized.replace(DEBUG_INVISIBLE_CHAR_REGEX, escapeAllToUnicodeEscapes);
    const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${sanitized}
`;
    if (this.toStderr) {
      this.deps.writeToStderr(line);
      return;
    }
    this.write(line);
  }

  write(line: string): void {
    const writer = this.getWriter();
    let origin: DebugLogOrigin = EMPTY_LOG_ORIGIN;
    if (this.storageV5 !== void 0) {
      origin = { sessionId: this.deps.sessionId(), fromBackend: processRunContext.getStore() === true };
      if (origin.fromBackend) this.backendLinesLogged++;
    }
    writer.write({ origin, content: line });
    if (this.exiting) writer.flush();
  }

  async flush(): Promise<void> {
    let loggedBefore = this.backendLinesLogged;
    this.writer?.flush();
    await this.drained();
    if (this.storageV5 !== void 0 && this.successor) return this.successor.flush();
    for (let attempt = 0; this.backendLinesLogged !== loggedBefore && attempt < 3; attempt++) {
      loggedBefore = this.backendLinesLogged;
      this.writer?.flush();
      await this.drained();
    }
    if (this.backlog.droppedCount > 0 && this.backlog.length === 0 && !this.successor) {
      this.write("");
      this.writer?.flush();
      await this.drained();
    }
  }

  async drained(): Promise<void> {
    if (this.isAppendStuck()) return;
    const backlogChain = this.backlog.chain.then(() => true);
    do
      if (await raceWithDeadline(backlogChain, STUCK_CONFIRM_DELAY_MS)) return;
    while (!this.isAppendStuck());
  }

  isAppendStuck(): boolean {
    const backlog = this.backlog;
    const { appendSince } = backlog;
    if (backlog.stuck === "no" && appendSince !== 0 && Date.now() - appendSince >= STUCK_SUSPECT_AFTER_MS) {
      backlog.stuck = "suspected";
      setTimeout(confirmAppendStuck, STUCK_CONFIRM_DELAY_MS, backlog, appendSince).unref();
    }
    return backlog.stuck === "yes";
  }

  dispose(redirect: ((chunk: string) => void) | null): void {
    this.redirect = redirect;
    try {
      this.writer?.dispose();
    } finally {
      this.redirect = null;
      this.writer = null;
    }
  }

  succeed(predecessor: DebugLogger): void {
    this.runtimeDebugEnabled = predecessor.runtimeDebugEnabled;
    this.hasFormattedOutput = predecessor.hasFormattedOutput;
    this.unflushedChunks = predecessor.unflushedChunks;
    this.backlog = predecessor.backlog;
    this.exitHandlerRegistered = predecessor.exitHandlerRegistered;
    predecessor.successor = this;
    predecessor.dispose((chunk) => {
      this.write(chunk);
    });
  }

  handleExit(): void {
    if (this.successor) {
      this.successor.handleExit();
      return;
    }
    this.exiting = true;
    if (this.backlog.droppedCount > 0)
      try {
        this.write("");
      } catch {}
    this.writer?.flush();
    this.drainSync();
  }

  async maybeRotate(target: string, appendedBytes: number, rotateLimit: number = ROTATE_SIZE_LIMIT): Promise<void> {
    const hostFiles = isDebugEnabled() && this.storageV5 !== void 0 ? this.storageV5.hostFiles : void 0;
    if (this.writtenBytes < 0) {
      if (hostFiles) {
        const statResult = await hostFiles.stat(userNamedDebugPath(target));
        this.writtenBytes = statResult.ok && statResult.value.kind !== "absent" ? statResult.value.size : 0;
      } else {
        this.writtenBytes = await fsp
          .stat(target)
          .then((stats) => stats.size)
          .catch(() => 0);
      }
    } else {
      this.writtenBytes += appendedBytes;
    }
    if (this.writtenBytes <= rotateLimit || this.rotating) return;
    this.rotating = true;
    try {
      const rotatedTarget = target.endsWith(".txt") ? `${target.slice(0, -4)}.1.txt` : `${target}.1`;
      if (hostFiles) {
        const fromPath = userNamedDebugPath(target);
        const toPath = userNamedDebugPath(rotatedTarget);
        const renameResult = await hostFiles.rename(fromPath, toPath);
        if (!renameResult.ok && !isHostFilesEnoentFailure(renameResult.error)) {
          await hostFiles.delete(toPath, { missingOk: true });
          if (!(await hostFiles.rename(fromPath, toPath)).ok) await hostFiles.delete(fromPath, { missingOk: true });
        }
      } else {
        try {
          await fsp.rename(target, rotatedTarget);
        } catch (error) {
          if (!isEnoentError(error)) {
            await fsp.unlink(rotatedTarget).catch(() => {});
            await fsp.rename(target, rotatedTarget).catch(() => fsp.unlink(target).catch(() => {}));
          }
        }
      }
      this.writtenBytes = 0;
    } finally {
      this.rotating = false;
    }
  }

  shouldLog(message: string): boolean {
    if (this.deps.isTestEnvironment && !this.toStderr && this.filePath === null) return false;
    if (!this.deps.isAnt && !this.isDebugMode()) return false;
    if (typeof process > "u" || typeof process.versions > "u" || typeof process.versions.node > "u") return false;
    return shouldIncludeErrorText(message, this.filter);
  }

  resolveDirToFile(target: string): string {
    this.resolvedLogPath = nodePath.join(target, `${this.deps.sessionId()}.txt`);
    return this.resolvedLogPath;
  }

  async appendGroup(decision: AppendDecision, origin: DebugLogOrigin, lines: string, needMkdir: boolean): Promise<void> {
    if (this.storageV5 !== void 0 && decision.arm === "v5") {
      await this.appendV5AndMark(this.storageV5, origin, lines);
      return;
    }
    if (decision.target === null || !this.writesFiles()) return;
    if (needMkdir) await fsp.mkdir(nodePath.dirname(decision.target as string), { recursive: true }).catch(() => {});
    let effectiveDecision = decision;
    try {
      await fsp.appendFile(decision.target, lines);
    } catch (error) {
      if (!isEisdirError(error)) throw error;
      if (this.storageV5 === void 0) {
        effectiveDecision = { ...decision, target: this.resolveDirToFile(decision.target as string) };
        await fsp.appendFile(effectiveDecision.target as string, lines);
      } else {
        this.overrideDirectory = decision.target;
        effectiveDecision = computeAppendDecision(origin, decision.configHome, decision.target, decision.target);
        if (effectiveDecision.arm === "v5") {
          await this.appendV5AndMark(this.storageV5, origin, lines);
          return;
        }
        await fsp.mkdir(nodePath.dirname(effectiveDecision.target as string), { recursive: true }).catch(() => {});
        try {
          await fsp.appendFile(effectiveDecision.target as string, lines);
        } catch {
          return;
        }
      }
    }
    if (effectiveDecision.rotate) {
      if (this.storageV5 !== void 0 && effectiveDecision.target !== this.rotationTarget) {
        this.rotationTarget = effectiveDecision.target;
        this.writtenBytes = -1;
      }
      // rotate 仅在 target 为字符串的决策上产生（qse 的 raw 臂），此处恒非 null。
      await this.maybeRotate(effectiveDecision.target as string, Buffer.byteLength(lines)).catch(noopAppendCatch);
    }
    if (effectiveDecision.pointLatest) this.markLatestSymlink();
  }

  async appendV5AndMark(storage: V5StorageBackend, origin: DebugLogOrigin, line: string): Promise<void> {
    const hostCapable = isDebugEnabled();
    const shouldMark = hostCapable && !this.latestMarked && !this.latestRefused;
    let outcome = await appendToV5Storage(storage, origin.sessionId, line, shouldMark);
    if (outcome === "refused") {
      this.latestRefused = true;
      outcome = await appendToV5Storage(storage, origin.sessionId, line, false);
      this.log("debug log: the storage backend refused markLatest; <debug folder>/latest is not pointed in this process", { level: "warn" });
    }
    if (outcome !== "landed") return;
    if (shouldMark && !this.latestRefused) this.latestMarked = true;
    else if (!hostCapable) this.markLatestSymlink();
  }

  markLatestSymlink(): void {
    if (!this.latestMarked && this.writesFiles()) {
      this.latestMarked = true;
      this.updateLatestSymlink();
    }
  }

  isSessionDiskless(): boolean {
    try {
      return this.deps.diskless?.() === true;
    } catch {
      return true;
    }
  }

  writesFiles(): boolean {
    if (this.isSessionDiskless()) return false;
    try {
      return this.deps.defaultFile?.() !== false || this.filePath !== null || this.deps.env.CLAUDE_CODE_DEBUG_LOGS_DIR !== void 0;
    } catch {
      return false;
    }
  }

  async appendOldestChunks(): Promise<void> {
    const backlog = this.backlog;
    const oldest = this.unflushedChunks[0];
    const oldestQueued = oldest?.queued;
    if (oldestQueued === void 0) return;
    let chunkCount = 0;
    let chunkBytes = 0;
    let needMkdir = false;
    for (const { content, queued } of this.unflushedChunks) {
      if (
        queued === void 0 ||
        queued.owner !== oldestQueued.owner ||
        queued.decision.arm !== oldestQueued.decision.arm ||
        queued.decision.target !== oldestQueued.decision.target ||
        queued.origin.sessionId !== oldestQueued.origin.sessionId ||
        queued.origin.fromBackend !== oldestQueued.origin.fromBackend ||
        (chunkCount > 0 && chunkBytes + content.length > CHUNK_GROUP_BYTE_LIMIT)
      )
        break;
      chunkCount++;
      chunkBytes += content.length;
      needMkdir ||= queued.needMkdir;
    }
    backlog.appendSince = Date.now();
    await oldestQueued.owner
      .appendGroup(
        oldestQueued.decision,
        oldestQueued.origin,
        this.unflushedChunks
          .slice(0, chunkCount)
          .map((chunk) => chunk.content)
          .join(""),
        needMkdir,
      )
      .catch(noopAppendCatch);
    backlog.appendSince = 0;
    backlog.stuck = "no";
    if (this.unflushedChunks[0] === oldest) {
      this.unflushedChunks.splice(0, chunkCount);
      backlog.length -= chunkBytes;
    }
  }

  drainSync(): void {
    if (this.unflushedChunks.length === 0) return;
    this.backlog.length = 0;
    if (!this.drainsSyncAtExit() || !this.writesFiles() || this.isAppendStuck()) {
      this.unflushedChunks.length = 0;
      return;
    }
    const grouped: Array<{ target: string; armed: boolean; parts: UnflushedChunk[] }> = [];
    for (const chunk of this.unflushedChunks.splice(0)) {
      if (chunk.target === null) continue;
      const last = grouped.at(-1);
      if (last !== void 0 && last.armed === chunk.armed && (!chunk.armed || last.target === chunk.target)) last.parts.push(chunk);
      else grouped.push({ target: chunk.target, armed: chunk.armed, parts: [chunk] });
    }
    for (const { target, armed, parts } of grouped) {
      const resolvedTarget = armed ? target : this.logPath();
      const payload = parts
        .map((chunk) => chunk.content)
        .join("");
      try {
        SAFE_FS.mkdirSync(nodePath.dirname(resolvedTarget));
      } catch {}
      try {
        SAFE_FS.appendFileSync(resolvedTarget, payload);
      } catch (error) {
        if (isEisdirError(error))
          try {
            if (!armed) SAFE_FS.appendFileSync(this.resolveDirToFile(resolvedTarget), payload);
            else {
              const appendSession = (sessionIdText: string, chunk: string) => {
                try {
                  SAFE_FS.appendFileSync(nodePath.join(resolvedTarget, `${sessionIdText}.txt`), chunk);
                } catch {}
              };
              let currentSession = parts[0]?.sessionId;
              let sessionBuffer = "";
              for (const part of parts) {
                if (part.sessionId !== currentSession) {
                  appendSession(currentSession, sessionBuffer);
                  currentSession = part.sessionId;
                  sessionBuffer = "";
                }
                sessionBuffer += part.content;
              }
              appendSession(currentSession, sessionBuffer);
            }
          } catch {}
      }
    }
  }

  droppedLineTotal(): number {
    return this.backlog.droppedTotal;
  }

  takeDroppedNote(): string {
    const { droppedCount } = this.backlog;
    if (droppedCount === 0) return "";
    this.backlog.droppedCount = 0;
    return `${new Date().toISOString()} [WARN] debug messages not logged: ${droppedCount} since the line above, because writes to this log were over 10 s behind, with over 1 MiB waiting
`;
  }

  groupLines(lines: DebugLogLine[]): DebugAppendGroup[] {
    const first = lines[0];
    if (first === void 0) return [];
    const explicitTarget = this.filePath ?? this.deps.env.CLAUDE_CODE_DEBUG_LOGS_DIR ?? null;
    const diskless = this.isSessionDiskless();
    if (diskless && (this.storageV5 === void 0 || explicitTarget !== null)) return [];
    if (this.storageV5 === void 0)
      return [
        {
          decision: { target: this.logPath(), arm: "raw", configHome: "", rotate: true, pointLatest: true },
          origin: first.origin,
          lines,
        },
      ];
    const grouped: DebugAppendGroup[] = [];
    for (const line of lines) {
      if (diskless && line.origin.fromBackend) continue;
      const last = grouped.at(-1);
      if (last !== void 0 && last.origin.sessionId === line.origin.sessionId && last.origin.fromBackend === line.origin.fromBackend) last.lines.push(line);
      else
        grouped.push({
          decision: diskless ? V5_ONLY_DECISION : computeAppendDecision(line.origin, this.deps.configHomeDir(), explicitTarget, this.overrideDirectory),
          origin: line.origin,
          lines: [line],
        });
    }
    return grouped;
  }

  getWriter(): BatchedWriter<DebugLogLine> {
    if (this.writer) return this.writer;
    let lastMkdirDirectory: string | null = null;
    const armed = this.storageV5 !== void 0;
    this.writer = createBatchedWriter<DebugLogLine>({
      writeBatch: (batch) => {
        if (this.redirect) {
          this.redirect(
            batch
              .map((line) => line.content)
              .join(""),
          );
          return;
        }
        if (this.exiting) {
          for (const group of this.groupLines(batch))
            this.unflushedChunks.push({
              target: group.decision.target,
              sessionId: group.origin.sessionId,
              armed,
              content: this.takeDroppedNote() + group.lines.map((line) => line.content).join(""),
            });
          this.drainSync();
          return;
        }
        const writesFiles = this.writesFiles();
        const backlog = this.backlog;
        this.isAppendStuck();
        for (const group of this.groupLines(batch)) {
          if (group.decision.arm === "raw" && !writesFiles) continue;
          if (
            backlog.droppedCount > 0
              ? backlog.length >= BACKLOG_BYTE_LIMIT / 2
              : backlog.length >= BACKLOG_BYTE_LIMIT && Date.now() - (this.unflushedChunks[0]?.queued?.at ?? 1 / 0) >= BACKLOG_STALL_MS
          ) {
            backlog.droppedCount += group.lines.length;
            backlog.droppedTotal += group.lines.length;
            continue;
          }
          const payload = this.takeDroppedNote() + group.lines.map((line) => line.content).join("");
          if (payload === "") continue;
          // arm==="raw" 的决策恒携带字符串 target（nit 为 "v5"+null）。
          const mkdirDirectory = group.decision.arm === "raw" ? nodePath.dirname(group.decision.target as string) : null;
          const needMkdir = mkdirDirectory !== null && (group.origin.fromBackend || lastMkdirDirectory !== mkdirDirectory);
          if (mkdirDirectory !== null) lastMkdirDirectory = mkdirDirectory;
          this.unflushedChunks.push({
            target: group.decision.target,
            sessionId: group.origin.sessionId,
            armed,
            content: payload,
            queued: { at: Date.now(), owner: this, decision: group.decision, origin: group.origin, needMkdir },
          });
          backlog.length += payload.length;
          backlog.chain = boundInvoke(() => backlog.chain.then(this.appendOldest));
        }
      },
      sizeOf: (line) => line.content.length,
      flushIntervalMs: 1000,
      maxBufferSize: 100,
      immediateMode: this.isDebugMode(),
    });
    this.deps.registerCleanup(async () => {
      this.writer?.dispose();
      await this.drained();
    });
    if (!this.exitHandlerRegistered) {
      this.exitHandlerRegistered = true;
      this.deps.onExit(this.handleExit.bind(this));
    }
    return this.writer;
  }

  async updateLatestSymlink(): Promise<void> {
    try {
      const logPath = this.logPath();
      const latestPath = nodePath.join(nodePath.dirname(logPath), "latest");
      await fsp.unlink(latestPath).catch(() => {});
      await fsp.symlink(logPath, latestPath);
    } catch {}
  }
}

// ============================================================================
// `Zse` 配置单例 + 装配（@8036-8105）
// ============================================================================

/** `Zse`（@8036-8052）：全局日志器配置（init/defaultFile/limits + 已建实例）。 */
export class DebugLoggerConfig {
  instance: DebugLogger | undefined = void 0;
  init: { storageV5?: V5StorageBackend; configHome?: string; syncExitDrain?: boolean } = {};
  defaultFile = true;
  limits: DebugLogLimits | undefined = void 0;

  setInstance(instance: DebugLogger): void {
    this.instance = instance;
  }

  setInit(init: { storageV5?: V5StorageBackend; configHome?: string; syncExitDrain?: boolean }): void {
    this.init = init;
  }

  disableDefaultFile(): void {
    this.defaultFile = false;
  }

  setLimits(limits: DebugLogLimits | undefined): void {
    this.limits = limits;
  }
}

/** `ait`（init @8117）：per-host 配置记忆体。 */
const debugLoggerConfigMemo = new PerObjectMemo<DebugLoggerConfig>(() => new DebugLoggerConfig());

/** `lit`（@8054-8056）：取当前 host 的日志器配置。 */
export function getDebugLoggerConfig(): DebugLoggerConfig {
  return hostStateOf(debugLoggerConfigMemo);
}

/** `cit`（@8057-8080）：以进程 argv/env + 会话上下文装配日志器。 */
export function createDebugLogger(config: DebugLoggerConfig, launchIdentity?: DebugLaunchIdentity): DebugLogger {
  return new DebugLogger({
    argv: process.argv,
    env: process.env,
    sessionId: () => sessionId(),
    configHomeDir: () => cachedConfigDir(),
    onExit: (handler) => {
      process.on("exit", handler);
    },
    registerCleanup: (handler) => {
      registerProcessCleanup(handler);
    },
    writeToStderr: (chunk) => {
      writeStderr(chunk, { mayDrop: true });
    },
    isAnt: launchIdentity?.isAnt ?? false,
    isTestEnvironment: launchIdentity?.isTestEnvironment ?? false,
    launchIdentity,
    storageV5: config.init.storageV5 !== void 0 && config.init.configHome === configDirOrDisklessNull() ? config.init.storageV5 : void 0,
    syncExitDrain: config.init.syncExitDrain,
    diskless: () => isDisklessSession(),
    defaultFile: () => config.defaultFile,
    limits: () => config.limits,
  });
}

/** `uit`（@8082-8088）：取（或建）当前 host 的日志器单例。 */
export function getDebugLogger(): DebugLogger {
  const config = getDebugLoggerConfig();
  const existing = config.instance;
  if (existing) return existing;
  const created = createDebugLogger(config);
  config.setInstance(created);
  return created;
}

/** `we`（@8089-8091）：全局调试日志入口（级别默认 debug）。 */
export function logDebug(message: string, options: { level: DebugLogLevel } = { level: "debug" }): void {
  getDebugLogger().log(message, options);
}

// ============================================================================
// 本地同体副本：错误码判定（We@136 / z0@143，基于 ge=getErrorCodeFromUnknown）
// ============================================================================

/** `We`（@136-138）：错误是否为 ENOENT。 */
function isEnoentError(error: unknown): boolean {
  return getErrorCodeFromUnknown(error) === "ENOENT";
}

/** `z0`（@143-145）：错误是否为 EISDIR。 */
function isEisdirError(error: unknown): boolean {
  return getErrorCodeFromUnknown(error) === "EISDIR";
}
