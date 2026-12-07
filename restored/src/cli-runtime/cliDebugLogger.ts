/**
 * cliDebugLogger —— 内嵌 CLI 调试日志器（含 TranscriptMirrorBatcher 镜像批量器）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原；实测边界与任务标注略有偏移，以实测为准）：
 *   - [74139-74168]  模块常量：级别表 w8、控制字符正则 WXt、阈值常量
 *                    （10 MiB / 1 MiB / 1e4 / 262144 / 5000 / 100）、绑定调用器 ZXt
 *                    （GXt 缩写表 @74139 与本 var 声明同句，属脱敏展示批次，不在本区间）
 *   - [74169-74196]  独立函数：级别名判定 XXt、--debug-file 解析 CDe、吞错 catch xDe、
 *                    diskless v5 决策常量 JXt、停摆确认回调 QXt、空 origin eJt、
 *                    落盘决策 ADe
 *   - [74197-74211]  userNamed 路径 bq、v5 ENOENT 判定 tJt、storageV5 保留开关 nJt、
 *                    v5 后端追加 TDe（namespace "log" / channel "debug"）
 *   - [74212-74736]  调试日志器 kFe：--debug= 过滤、--debug-to-stderr/-d2e、
 *                    CLAUDE_CODE_DEBUG_LOG_LEVEL、积压/停摆检测、10 MiB 轮转、
 *                    exit drain、latest symlink
 *   - [74737-74796]  配置单例 RFe/rJt/oJt/iJt/OFe/sJt/vt（进程 argv/env 装配）
 *   - [74797-74880]  TranscriptMirrorBatcher DFe（按文件批量镜像追加；类名见于
 *                    报错串 "[TranscriptMirrorBatcher]"；尾部 74868-74880 略超出
 *                    任务标注的 74868，属同类体，一并还原）
 *
 * 与 src/core/debugLogger.ts 的关系：
 *   bundle.pretty.js 内存在同一调试日志器实现的**两份独立拷贝**：
 *     1. 外层扩展 bundle 拷贝（zn 模块，@7468-8105，压缩名 Yse/qse/Vse/...）——
 *        已还原为 src/core/debugLogger.ts 的 DebugLogger；
 *     2. 内嵌 CLI bundle 拷贝（实测 @74139-74880，任务标注 74186-74868；
 *        压缩名 kFe/ADe/TDe/...）——即本文件。
 *   两份是同一源文件经两次打包的产物：逻辑逐字相同，但模块实例、单例
 *   （CliDebugLoggerConfig 记忆体、writer、argv 解析缓存）在运行时完全独立，
 *   故此处 1:1 独立转录类体而不 re-export 外层实现。跨批次基础设施
 *   （批量写入器、脱敏引擎、字符串消毒、会话上下文等）各自只还原一份，
 *   两份拷贝共享 import（与外层还原文件同表）。
 *
 * 原始压缩符号 → 新命名对照表（内嵌 CLI 拷贝）：
 *   w8   → LOG_LEVELS                 WXt  → DEBUG_INVISIBLE_CHAR_REGEX
 *   KXt  → ROTATE_SIZE_LIMIT (10485760)  vDe → BACKLOG_BYTE_LIMIT (1048576)
 *   qXt  → BACKLOG_STALL_MS (1e4)     VXt  → CHUNK_GROUP_BYTE_LIMIT (262144)
 *   YXt  → STUCK_SUSPECT_AFTER_MS (5000)  wDe → STUCK_CONFIRM_DELAY_MS (100)
 *   ZXt  → boundInvoke（e7((e) => e())）  e7 → bindAsyncResource（batchedWriter）
 *   XXt  → isLogLevelName             CDe  → resolveDebugFilePath
 *   xDe  → noopAppendCatch            JXt  → V5_ONLY_DECISION
 *   QXt  → confirmAppendStuck         eJt  → EMPTY_LOG_ORIGIN
 *   ADe  → computeAppendDecision      bq   → userNamedDebugPath（$Ue.userNamed）
 *   tJt  → isHostFilesEnoentFailure   nJt  → keepStorageV5WhenAsyncHooks（OYt）
 *   TDe  → appendToV5Storage          kFe  → CliDebugLogger
 *   （kFe 类体 @74212-74736；RFe/vt/DFe 行号见下方来源区间）
 *   RFe  → CliDebugLoggerConfig       rJt  → cliDebugLoggerConfigMemo（mo → PerObjectMemo）
 *   oJt  → getCliDebugLoggerConfig    iJt  → createCliDebugLogger
 *   OFe  → getCliDebugLogger          sJt  → mayWriteCliDebug
 *   vt   → cliLogDebug（全局调试日志入口）
 *   PFe  → MIRROR_MAX_PENDING_ENTRIES (500)
 *   IFe  → MIRROR_MAX_PENDING_BYTES (1048576)
 *   aJt  → MIRROR_BACKOFF_MS ([200, 800])
 *   DFe  → TranscriptMirrorBatcher
 *
 * 跨批次依赖（→ 已还原位置）：
 *   ko → node:path          Si → node:fs/promises      yi/_7 → SAFE_FS（safeFs）
 *   er → isTruthyEnvValue（envBooleans）                 oYt → isWin32UnsafePath（pathSafety）
 *   b_/UIe → 基于 getErrorCodeFromUnknown 的本地同体副本（ENOENT/EISDIR）
 *   PYt → createBatchedWriter、BUe → processRunContext、OYt → asyncHooksAvailable、
 *   $Ue → memorySpaceFactories、jUe → registerProcessCleanup、
 *   _Zt → writeStderr、b7/gZt（stderr 汇聚器）→ batchedWriter
 *   _i → isDebugEnabled（perHostContext；标记 v7t 在 bundle 中无赋值点，恒 false）
 *   mo → PerObjectMemo（noWorkingDirError）、t1 → hostStateOf、
 *   xYt → sessionId、$u → isDisklessSession（sessionContext）
 *   fm → cachedConfigDir、ZUe → configDirOrDisklessNull、MYt → getDebugArgvReader、
 *   UYt → getDebugFilter、HYt → shouldIncludeErrorText（stringSanitize）
 *   Gt → safeJsonStringify（debugLogger/Wi 模块）
 *   $Xt → redactSecrets（redactionEngine；FXt=AFe 引擎单例）
 *   WZt → escapeInvisibleToUnicodeEscapes、KZt → escapeAllToUnicodeEscapes、
 *   mm → INVISIBLE_CLASS_SOURCE（networkInfoExtraction）
 *   sUe → raceWithDeadline、l_ → withTimeout、XM → delayWithAbort（abortUtils）
 *   YS → toError（env/errorQueue）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - CLI 参数："--debug="（级别/过滤器）、"--debug-to-stderr"、"-d2e"、
 *     "--debug"、"-d"、"--debug-file=" / "--debug-file <path>"、"--"
 *   - env：CLAUDE_CODE_DEBUG_LOG_LEVEL（默认 "debug"）、CLAUDE_CODE_DEBUG_LOGS_DIR、
 *     DEBUG、DEBUG_SDK
 *   - 落盘：<configHome>/debug/<sessionId>.txt；latest symlink；10 MiB 轮转为 *.1.txt
 *   - v5 locator：{ namespace: "log", sessionId, channel: "debug" }；markLatest 拒绝串
 *     "opts.markLatest"
 *   - 丢弃告警行文案（takeDroppedNote）、限额文案（log/remember）逐字保留
 *   - TranscriptMirrorBatcher：500 条 / 1 MiB 上限、[200, 800]ms 退避、60s 超时、
 *     "SessionStore.append() timed out after ${ms}ms for ${path}"、
 *     "[TranscriptMirrorBatcher] flush failed for ..." / "onError callback threw: ..."
 */

import * as fsp from "fs/promises";
import * as nodePath from "path";

import { delayWithAbort, raceWithDeadline, withTimeout } from "../core/abortUtils";
import {
  asyncHooksAvailable,
  BatchedWriter,
  bindAsyncResource,
  createBatchedWriter,
  MemorySpaceSpec,
  memorySpaceFactories,
  processRunContext,
  registerProcessCleanup,
  writeStderr,
} from "../core/batchedWriter";
import { isTruthyEnvValue } from "../core/envBooleans";
import { safeJsonStringify } from "../core/debugLogger";
import { INVISIBLE_CLASS_SOURCE, escapeAllToUnicodeEscapes, escapeInvisibleToUnicodeEscapes } from "../core/networkInfoExtraction";
import { isDebugEnabled } from "../core/perHostContext";
import { PerObjectMemo } from "../core/noWorkingDirError";
import { getErrorCodeFromUnknown, isWin32UnsafePath } from "../core/pathSafety";
import { SAFE_FS } from "../core/safeFs";
import {
  cachedConfigDir,
  configDirOrDisklessNull,
  getDebugArgvReader,
  getDebugFilter,
  shouldIncludeErrorText,
} from "../core/stringSanitize";
import { hostStateOf, isDisklessSession, sessionId } from "../core/sessionContext";
import { toError } from "../env/errorQueue";
import { redactSecrets } from "../redaction/redactionEngine";

// ============================================================================
// 模块常量（[74160-74168]；GXt @74139 同句声明、属脱敏展示批次，见文件头）
// ============================================================================

/** w8（@74160）：日志级别序数表（verbose < debug < info < warn < error）。 */
const LOG_LEVELS = { verbose: 0, debug: 1, info: 2, warn: 3, error: 4 };

type DebugLogLevel = keyof typeof LOG_LEVELS;

/** WXt（@74161）：emit 单行路径的控制字符正则（\t 例外；mm = INVISIBLE_CLASS_SOURCE）。 */
const DEBUG_INVISIBLE_CHAR_REGEX = new RegExp(`(?!\\t)[${INVISIBLE_CLASS_SOURCE}]`, "gu");

/** KXt（@74162）：单文件轮转上限（10 MiB）。 */
const ROTATE_SIZE_LIMIT = 10485760;
/** vDe（@74163）：写积压字节上限（1 MiB）。 */
const BACKLOG_BYTE_LIMIT = 1048576;
/** qXt（@74164）：积压满时的停摆判定窗口（10 s）。 */
const BACKLOG_STALL_MS = 1e4;
/** VXt（@74165）：单次分块组字节上限（256 KiB）。 */
const CHUNK_GROUP_BYTE_LIMIT = 262144;
/** YXt（@74166）：append 无进展的"疑似停摆"阈值（5 s）。 */
const STUCK_SUSPECT_AFTER_MS = 5000;
/** wDe（@74167）：疑似停摆的确认延时（100 ms）。 */
const STUCK_CONFIRM_DELAY_MS = 100;

/** ZXt（@74168）：经 AsyncResource 绑定的调用器（e7((e) => e())）。 */
const boundInvoke = bindAsyncResource((operation: () => Promise<void>) => operation());

// ============================================================================
// 数据形状（按用点结构化重建，与外层拷贝同名类型一致）
// ============================================================================

/** 日志行 origin（v5 存储启用后携带会话与前后端标记）。 */
interface DebugLogOrigin {
  sessionId: string;
  fromBackend: boolean;
}

/** 单条待写日志行。 */
interface DebugLogLine {
  origin: DebugLogOrigin;
  content: string;
}

/** 落盘决策（target/arm/configHome/rotate/pointLatest）。 */
interface AppendDecision {
  target: string | null;
  arm: "v5" | "raw";
  configHome: string;
  rotate: boolean;
  pointLatest: boolean;
}

/** 分组后的追加单元。 */
interface DebugAppendGroup {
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
  queued?: {
    at: number;
    owner: CliDebugLogger;
    decision: AppendDecision;
    origin: DebugLogOrigin;
    needMkdir: boolean;
  };
}

/** 写积压状态（chain + stuck 状态机）。 */
interface DebugBacklog {
  chain: Promise<void>;
  length: number;
  appendSince: number;
  stuck: "no" | "suspected" | "yes";
  droppedCount: number;
  droppedTotal: number;
}

/** 启动期身份（复用构造结果，避免重复解析 argv/env）。 */
export interface CliDebugLaunchIdentity {
  minLevel: DebugLogLevel;
  filter: DebugFilterSpec | null;
  toStderr: boolean;
  filePath: string | null;
  debugFromLaunch: boolean;
  isAnt?: boolean;
  isTestEnvironment?: boolean;
}

/** 每日志器写入限额。 */
export interface CliDebugLogLimits {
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
export type V5StorageResult =
  | { ok: true }
  | { ok: false; error: { code: string; argument?: string; telemetryCode?: string } };

/**
 * v5 存储的宿主文件句柄（轮转用）。
 * 路径参数为 $Ue 工厂产出的内存空间规格（bq → userNamedDebugPath）。
 */
export interface V5HostFiles {
  stat(pathSpec: MemorySpaceSpec): Promise<{ ok: true; value: { kind: string; size: number } } | { ok: false }>;
  rename(fromPath: MemorySpaceSpec, toPath: MemorySpaceSpec): V5StorageResult | Promise<V5StorageResult>;
  delete(pathSpec: MemorySpaceSpec, options: { missingOk: boolean }): V5StorageResult | Promise<V5StorageResult>;
}

/** v5 存储后端（append + 可选 hostFiles；形状按用点结构化重建）。 */
export interface V5StorageBackend {
  append(
    locator: V5StorageLocator,
    entries: Array<{ data: string }>,
    options?: { markLatest?: boolean },
  ): Promise<V5StorageResult>;
  hostFiles?: V5HostFiles | undefined;
}

/** 日志器依赖（宿主注入）。 */
export interface CliDebugLoggerDeps {
  argv?: string[] | undefined;
  env: NodeJS.ProcessEnv;
  sessionId(): string;
  configHomeDir(): string;
  onExit(handler: () => void): void;
  registerCleanup(handler: () => unknown): unknown;
  writeToStderr(chunk: string): void;
  isAnt: boolean;
  isTestEnvironment: boolean;
  launchIdentity?: CliDebugLaunchIdentity | undefined;
  storageV5?: V5StorageBackend | undefined;
  syncExitDrain?: boolean | undefined;
  diskless?(): boolean | undefined;
  defaultFile?(): boolean | undefined;
  limits?(): CliDebugLogLimits | undefined;
}

/** getDebugFilter 的返回形态（kie/UYt；定义见 src/core/stringSanitize.ts）。 */
type DebugFilterSpec = ReturnType<typeof getDebugFilter> extends infer T ? (T extends null ? Exclude<T, null> : T) : never;

// ============================================================================
// 独立函数（[74169-74211]）
// ============================================================================

/** XXt（@74169-74171）：字符串是否为已声明的日志级别名。 */
function isLogLevelName(value: string): value is DebugLogLevel {
  return Object.hasOwn(LOG_LEVELS, value);
}

/** CDe（@74172-74174）：--debug-file 路径解析 —— win32 歧义路径（oYt）拒收，否则 resolve。 */
function resolveDebugFilePath(pathText: string): string | null {
  return isWin32UnsafePath(pathText) ? null : nodePath.resolve(pathText);
}

/** xDe（@74175）：追加失败的吞错 catch。 */
function noopAppendCatch(): void {}

/**
 * JXt（@74144）：diskless 会话的 v5-only 决策常量。
 * 产物中该对象字面量仅含 arm/target 两键，并以共享引用传入 groupLines 的决策位。
 */
const V5_ONLY_DECISION = { arm: "v5", target: null } as AppendDecision;

/** QXt（@74177-74179）：停摆确认定时器回调 —— 期间 appendSince 未变则判死。 */
function confirmAppendStuck(backlog: DebugBacklog, appendSince: number): void {
  backlog.stuck = backlog.appendSince === appendSince ? "yes" : "no";
}

/** eJt（@74180）：空 origin 常量（未启用 v5 存储时复用）。 */
const EMPTY_LOG_ORIGIN: DebugLogOrigin = { sessionId: "", fromBackend: false };

/**
 * ADe（@74149-74198）：落盘决策 ——
 * 默认目标 = <configHome>/debug/<sessionId>.txt；显式 target 优先（override
 * 目录内同 sessionId 时重定向到 override）；
 * arm：非 backend 行且目标恰为默认路径 → "v5"，否则 "raw"；
 * rotate：仅 raw 且不在 <configHome>/debug/*.txt 形态时；
 * pointLatest：仅 raw 且目标 ≠ 默认路径时。
 */
function computeAppendDecision(
  origin: DebugLogOrigin,
  configHome: string,
  target: string | null,
  overrideDirectory: string | null,
): AppendDecision {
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

/** bq（@74197-74199）：把日志路径包成 userNamed 内存空间（绝对化后；$Ue.userNamed）。 */
function userNamedDebugPath(pathText: string): MemorySpaceSpec {
  return memorySpaceFactories.userNamed(nodePath.isAbsolute(pathText) ? pathText : nodePath.resolve(pathText));
}

/** tJt（@74200-74202）：hostFiles 错误是否为"包装过的 ENOENT"。 */
function isHostFilesEnoentFailure(error: { code: string; telemetryCode?: string }): boolean {
  return error.code === "Failed" && error.telemetryCode === "ENOENT";
}

/** nJt（@74203-74205）：仅当 async_hooks 可用（OYt）时保留 storageV5。 */
function keepStorageV5WhenAsyncHooks(
  storage: V5StorageBackend | undefined,
  asyncHooksPresent: boolean = asyncHooksAvailable,
): V5StorageBackend | undefined {
  return asyncHooksPresent ? storage : void 0;
}

/**
 * TDe（@74208-74211）：向 v5 存储追加一条 debug 行（可携带 markLatest）。
 * locator 固定 namespace "log" / channel "debug"。
 */
async function appendToV5Storage(
  storage: V5StorageBackend,
  sessionIdText: string,
  line: string,
  markLatest: boolean | undefined,
): Promise<"landed" | "refused" | "dropped"> {
  const locator: V5StorageLocator = { namespace: "log", sessionId: sessionIdText, channel: "debug" };
  const result = await processRunContext.run(true, () =>
    storage.append(locator, [{ data: line }], markLatest ? { markLatest: true } : void 0),
  );
  if (result.ok) return "landed";
  return markLatest && result.error.code === "InvalidArgument" && result.error.argument === "opts.markLatest" ? "refused" : "dropped";
}

// ============================================================================
// 本地同体副本：错误码判定（b_@69353 / UIe@69356，基于 ge=getErrorCodeFromUnknown）
// ============================================================================

/** b_：错误是否为 ENOENT。 */
function isEnoentError(error: unknown): boolean {
  return getErrorCodeFromUnknown(error) === "ENOENT";
}

/** UIe：错误是否为 EISDIR。 */
function isEisdirError(error: unknown): boolean {
  return getErrorCodeFromUnknown(error) === "EISDIR";
}

// ============================================================================
// kFe → CliDebugLogger（@74212-74736）
// ============================================================================

/**
 * kFe（@74212-74736）：调试日志器。
 * [还原省略] 类体为逐字转录的状态机：launchIdentity 直通或 argv/env 解析
 * （--debug=、--debug-to-stderr/-d2e、--debug-file[=]、DEBUG/DEBUG_SDK env）、
 * 级别过滤、stderr 直写、积压写队列（chain + appendSince 停摆检测）、v5/raw
 * 双臂落盘、10 MiB 轮转、latest symlink、退出时同步刷写 —— 全部分支与顺序
 * 与产物一致；仅把逗号表达式拆为等价语句。
 */
export class CliDebugLogger {
  deps: CliDebugLoggerDeps;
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
  successor: CliDebugLogger | null = null;
  writtenBytes = -1;
  rotating = false;
  resolvedLogPath: string | null = null;
  overrideDirectory: string | null = null;
  rotationTarget: string | null = null;
  latestMarked = false;
  latestRefused = false;

  constructor(deps: CliDebugLoggerDeps) {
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

  launchIdentity(): CliDebugLaunchIdentity & { isAnt: boolean; isTestEnvironment: boolean } {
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
        this.emit(
          `debug messages not logged: ${leftOutBefore} since this log's last line, over its fixed limit on how much it logs at a time`,
          level,
        );
      this.emit(boundedMessage, level);
    });
  }

  emit(message: string, level: DebugLogLevel): void {
    if (!this.shouldLog(message)) return;
    let sanitized = redactSecrets(message.trim());
    sanitized = sanitized.includes("\n")
      ? escapeInvisibleToUnicodeEscapes(safeJsonStringify(sanitized))
      : sanitized.replace(DEBUG_INVISIBLE_CHAR_REGEX, escapeAllToUnicodeEscapes);
    const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${sanitized}\n`;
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
    const chained = this.backlog.chain.then(() => true);
    do
      if (await raceWithDeadline(chained, STUCK_CONFIRM_DELAY_MS)) return;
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

  dispose(redirect: (chunk: string) => void): void {
    this.redirect = redirect;
    try {
      this.writer?.dispose();
    } finally {
      this.redirect = null;
      this.writer = null;
    }
  }

  succeed(predecessor: CliDebugLogger): void {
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
    if (this.backlog.droppedCount > 0) {
      try {
        this.write("");
      } catch {}
    }
    this.writer?.flush();
    this.drainSync();
  }

  async maybeRotate(target: string, appendedBytes: number, limitBytes: number = ROTATE_SIZE_LIMIT): Promise<void> {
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
    if (this.writtenBytes <= limitBytes || this.rotating) return;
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

  resolveDirToFile(directory: string): string {
    this.resolvedLogPath = nodePath.join(directory, `${this.deps.sessionId()}.txt`);
    return this.resolvedLogPath;
  }

  async appendGroup(decision: AppendDecision, origin: DebugLogOrigin, payload: string, needMkdir: boolean): Promise<void> {
    if (this.storageV5 !== void 0 && decision.arm === "v5") {
      await this.appendV5AndMark(this.storageV5, origin, payload);
      return;
    }
    if (decision.target === null || !this.writesFiles()) return;
    if (needMkdir) await fsp.mkdir(nodePath.dirname(decision.target), { recursive: true }).catch(() => {});
    let effective = decision;
    try {
      await fsp.appendFile(decision.target, payload);
    } catch (error) {
      if (!isEisdirError(error)) throw error;
      if (this.storageV5 === void 0) {
        // 展开字面量的 target 已收窄为 string；以局部变量保留该收窄（仅类型层面）。
        const recovered = { ...decision, target: this.resolveDirToFile(decision.target) };
        effective = recovered;
        await fsp.appendFile(recovered.target, payload);
      } else {
        this.overrideDirectory = decision.target;
        effective = computeAppendDecision(origin, decision.configHome, decision.target, decision.target);
        if (effective.arm === "v5") {
          await this.appendV5AndMark(this.storageV5, origin, payload);
          return;
        }
        // 非 v5 臂的 target 在此处静态非空（target/overrideDirectory 同值且非空）。
        const recoveredTarget = effective.target as string;
        await fsp.mkdir(nodePath.dirname(recoveredTarget), { recursive: true }).catch(() => {});
        try {
          await fsp.appendFile(recoveredTarget, payload);
        } catch {
          return;
        }
      }
    }
    if (effective.rotate) {
      if (this.storageV5 !== void 0 && effective.target !== this.rotationTarget) {
        this.rotationTarget = effective.target;
        this.writtenBytes = -1;
      }
      // effective.target 在此处静态非空（上方 decision.target === null 已早退；
      // EISDIR 分支的重赋值均为 string）。
      await this.maybeRotate(effective.target as string, Buffer.byteLength(payload)).catch(noopAppendCatch);
    }
    if (effective.pointLatest) this.markLatestSymlink();
  }

  async appendV5AndMark(storage: V5StorageBackend, origin: DebugLogOrigin, payload: string): Promise<void> {
    const hosted = isDebugEnabled();
    const shouldMark = hosted && !this.latestMarked && !this.latestRefused;
    let result = await appendToV5Storage(storage, origin.sessionId, payload, shouldMark);
    if (result === "refused") {
      this.latestRefused = true;
      result = await appendToV5Storage(storage, origin.sessionId, payload, false);
      this.log("debug log: the storage backend refused markLatest; <debug folder>/latest is not pointed in this process", { level: "warn" });
    }
    if (result !== "landed") return;
    if (shouldMark && !this.latestRefused) this.latestMarked = true;
    else if (!hosted) this.markLatestSymlink();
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
      return (
        this.deps.defaultFile?.() !== false ||
        this.filePath !== null ||
        this.deps.env.CLAUDE_CODE_DEBUG_LOGS_DIR !== void 0
      );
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
              const appendSession = (sessionIdText: string | undefined, chunk: string) => {
                try {
                  SAFE_FS.appendFileSync(nodePath.join(resolvedTarget, `${sessionIdText}.txt`), chunk);
                } catch {}
              };
              let firstSessionId = parts[0]?.sessionId;
              let accumulated = "";
              for (const chunk of parts) {
                if (chunk.sessionId !== firstSessionId) {
                  appendSession(firstSessionId, accumulated);
                  firstSessionId = chunk.sessionId;
                  accumulated = "";
                }
                accumulated += chunk.content;
              }
              appendSession(firstSessionId, accumulated);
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
    return `${new Date().toISOString()} [WARN] debug messages not logged: ${droppedCount} since the line above, because writes to this log were over 10 s behind, with over 1 MiB waiting\n`;
  }

  groupLines(lines: DebugLogLine[]): DebugAppendGroup[] {
    const first = lines[0];
    if (first === void 0) return [];
    const explicitTarget = this.filePath ?? this.deps.env.CLAUDE_CODE_DEBUG_LOGS_DIR ?? null;
    const diskless = this.isSessionDiskless();
    if (diskless && (this.storageV5 === void 0 || explicitTarget !== null)) return [];
    if (this.storageV5 === void 0) {
      return [
        {
          decision: { target: this.logPath(), arm: "raw", configHome: "", rotate: true, pointLatest: true },
          origin: first.origin,
          lines,
        },
      ];
    }
    const groups: DebugAppendGroup[] = [];
    for (const line of lines) {
      if (diskless && line.origin.fromBackend) continue;
      const last = groups.at(-1);
      if (last !== void 0 && last.origin.sessionId === line.origin.sessionId && last.origin.fromBackend === line.origin.fromBackend)
        last.lines.push(line);
      else
        groups.push({
          decision: diskless ? V5_ONLY_DECISION : computeAppendDecision(line.origin, this.deps.configHomeDir(), explicitTarget, this.overrideDirectory),
          origin: line.origin,
          lines: [line],
        });
    }
    return groups;
  }

  getWriter(): BatchedWriter<DebugLogLine> {
    if (this.writer) return this.writer;
    let lastMkdirDir: string | null = null;
    const armed = this.storageV5 !== void 0;
    this.writer = createBatchedWriter<DebugLogLine>({
      writeBatch: (items) => {
        if (this.redirect) {
          this.redirect(items.map((item) => item.content).join(""));
          return;
        }
        if (this.exiting) {
          for (const group of this.groupLines(items))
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
        for (const group of this.groupLines(items)) {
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
          const content = this.takeDroppedNote() + group.lines.map((line) => line.content).join("");
          if (content === "") continue;
          // arm "raw" 时 decision.target 静态非空（v5-only 决策常量才为 null + "v5"）。
          const mkdirDir = group.decision.arm === "raw" ? nodePath.dirname(group.decision.target as string) : null;
          const needMkdir = mkdirDir !== null && (group.origin.fromBackend || lastMkdirDir !== mkdirDir);
          if (mkdirDir !== null) lastMkdirDir = mkdirDir;
          this.unflushedChunks.push({
            target: group.decision.target,
            sessionId: group.origin.sessionId,
            armed,
            content,
            queued: { at: Date.now(), owner: this, decision: group.decision, origin: group.origin, needMkdir },
          });
          backlog.length += content.length;
          backlog.chain = boundInvoke(() => backlog.chain.then(this.appendOldest));
        }
      },
      sizeOf: (item) => item.content.length,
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
      const target = this.logPath();
      const latestPath = nodePath.join(nodePath.dirname(target), "latest");
      await fsp.unlink(latestPath).catch(() => {});
      await fsp.symlink(target, latestPath);
    } catch {}
  }
}

// ============================================================================
// 配置单例与进程装配（RFe/rJt/oJt/iJt/OFe/sJt/vt，@74737-74796）
// ============================================================================

/** RFe（@74737-74754）：per-host 日志器配置（instance/init/defaultFile/limits）。 */
export class CliDebugLoggerConfig {
  instance: CliDebugLogger | undefined = void 0;
  init: { storageV5?: V5StorageBackend; configHome?: string; syncExitDrain?: boolean } = {};
  defaultFile = true;
  limits: CliDebugLogLimits | undefined = void 0;

  setInstance(instance: CliDebugLogger): void {
    this.instance = instance;
  }

  setInit(init: { storageV5?: V5StorageBackend; configHome?: string; syncExitDrain?: boolean }): void {
    this.init = init;
  }

  disableDefaultFile(): void {
    this.defaultFile = false;
  }

  setLimits(limits: CliDebugLogLimits | undefined): void {
    this.limits = limits;
  }
}

/** rJt（@74755）：per-host 配置记忆体（mo → PerObjectMemo）。 */
const cliDebugLoggerConfigMemo = new PerObjectMemo<CliDebugLoggerConfig>(() => new CliDebugLoggerConfig());

/** oJt（@74756-74758）：取当前 host 的日志器配置。 */
function getCliDebugLoggerConfig(): CliDebugLoggerConfig {
  return hostStateOf(cliDebugLoggerConfigMemo);
}

/** iJt（@74759-74783）：以进程 argv/env + 会话上下文装配日志器。 */
function createCliDebugLogger(config: CliDebugLoggerConfig, launchIdentity?: CliDebugLaunchIdentity): CliDebugLogger {
  return new CliDebugLogger({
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
    storageV5:
      config.init.storageV5 !== void 0 && config.init.configHome === configDirOrDisklessNull() ? config.init.storageV5 : void 0,
    syncExitDrain: config.init.syncExitDrain,
    diskless: () => isDisklessSession(),
    defaultFile: () => config.defaultFile,
    limits: () => config.limits,
  });
}

/** OFe（@74784-74790）：取（或建）当前 host 的日志器单例。 */
function getCliDebugLogger(): CliDebugLogger {
  const config = getCliDebugLoggerConfig();
  const existing = config.instance;
  if (existing) return existing;
  const created = createCliDebugLogger(config);
  config.setInstance(created);
  return created;
}

/** sJt（@74791-74793）：当前进程是否允许写 debug 级日志。 */
export function mayWriteCliDebug(): boolean {
  return getCliDebugLogger().mayWrite("debug");
}

/** vt（@74794-74796）：全局调试日志入口（级别默认 debug）。 */
export function cliLogDebug(message: string, options: { level: DebugLogLevel } = { level: "debug" }): void {
  getCliDebugLogger().log(message, options);
}

// ============================================================================
// DFe → TranscriptMirrorBatcher（@74797-74880）
// ============================================================================

/** PFe（@74797）：pending 条目上限。 */
const MIRROR_MAX_PENDING_ENTRIES = 500;
/** IFe（@74798）：pending 字节上限（1 MiB）。 */
const MIRROR_MAX_PENDING_BYTES = 1048576;
/** aJt（@74799）：发送失败退避序列（ms）。 */
const MIRROR_BACKOFF_MS = [200, 800];

/** transcript_mirror 控制消息携带的镜像条目（transcript JSONL 帧，形状由使用方决定）。 */
export type TranscriptMirrorEntry = unknown;

/** 发送回调（SessionStore.append 的镜像路径）。 */
export type TranscriptMirrorSend = (filePath: string, entries: TranscriptMirrorEntry[]) => Promise<void>;

/** 发送最终失败回调（入口处用于 reportMirrorError）。 */
export type TranscriptMirrorErrorHandler = (filePath: string, error: Error) => void;

/** DFe 构造选项。 */
export interface TranscriptMirrorBatcherOptions {
  sendTimeoutMs?: number;
  onError?: TranscriptMirrorErrorHandler | undefined;
  maxPendingEntries?: number;
  maxPendingBytes?: number;
  backoffMs?: number[];
}

/** 单条 pending 批次。 */
interface PendingMirrorBatch {
  filePath: string;
  entries: TranscriptMirrorEntry[];
  bytes: number;
}

/**
 * DFe → TranscriptMirrorBatcher：按文件批量镜像追加。
 * - enqueue：累积 pending（bytes 以 safeJsonStringify 计量）；条目/字节超限时
 *   触发 fire-and-forget drain；
 * - flush/drain：取走 pending，先等前一轮 in-flight，再按文件聚合逐个
 *   sendWithRetry；
 * - sendWithRetry：至多 backoffMs.length + 1 次尝试，单次 60s 超时；超时串
 *   （SessionStore.append() timed out after ...）匹配时立即放弃；最终失败经
 *   cliLogDebug 记 error 并回调 onError（回调抛错亦记 error）。
 */
export class TranscriptMirrorBatcher {
  send: TranscriptMirrorSend;
  pending: PendingMirrorBatch[] = [];
  pendingEntries = 0;
  pendingBytes = 0;
  flushPromise: Promise<void> | null = null;
  sendTimeoutMs: number;
  onError: TranscriptMirrorErrorHandler | undefined;
  maxPendingEntries: number;
  maxPendingBytes: number;
  backoffMs: number[];

  constructor(send: TranscriptMirrorSend, options?: TranscriptMirrorBatcherOptions | undefined) {
    this.send = send;
    const {
      sendTimeoutMs = 60000,
      onError,
      maxPendingEntries = MIRROR_MAX_PENDING_ENTRIES,
      maxPendingBytes = MIRROR_MAX_PENDING_BYTES,
      backoffMs = MIRROR_BACKOFF_MS,
    } = options ?? {};
    this.sendTimeoutMs = sendTimeoutMs;
    this.onError = onError;
    this.maxPendingEntries = maxPendingEntries;
    this.maxPendingBytes = maxPendingBytes;
    this.backoffMs = backoffMs;
  }

  enqueue(filePath: string, entries: TranscriptMirrorEntry[]): void {
    const bytes = safeJsonStringify(entries).length;
    this.pending.push({ filePath, entries, bytes });
    this.pendingEntries += entries.length;
    this.pendingBytes += bytes;
    if (this.pendingEntries > this.maxPendingEntries || this.pendingBytes > this.maxPendingBytes) {
      this.flushPromise = this.drain();
      this.flushPromise.catch(() => {});
    }
  }

  async flush(): Promise<void> {
    const drainPromise = this.drain();
    this.flushPromise = drainPromise;
    await drainPromise;
    if (this.flushPromise === drainPromise) this.flushPromise = null;
  }

  async drain(): Promise<void> {
    const inFlight = this.flushPromise;
    if (inFlight) await inFlight;
    const batch = this.pending.splice(0);
    this.pendingEntries = 0;
    this.pendingBytes = 0;
    if (batch.length === 0) return;
    await this.doFlush(batch);
  }

  async doFlush(batch: PendingMirrorBatch[]): Promise<void> {
    const byPath = new Map<string, TranscriptMirrorEntry[]>();
    for (const item of batch) {
      const existing = byPath.get(item.filePath);
      if (existing) existing.push(...item.entries);
      else byPath.set(item.filePath, item.entries.slice());
    }
    for (const [filePath, entries] of byPath) await this.sendWithRetry(filePath, entries);
  }

  async sendWithRetry(filePath: string, entries: TranscriptMirrorEntry[]): Promise<void> {
    const maxAttempts = this.backoffMs.length + 1;
    const timeoutMessage = `SessionStore.append() timed out after ${this.sendTimeoutMs}ms for ${filePath}`;
    let lastError: Error | undefined;
    let attempt = 1;
    for (; attempt <= maxAttempts; attempt++) {
      try {
        await withTimeout(this.send(filePath, entries), this.sendTimeoutMs, timeoutMessage);
        lastError = void 0;
        break;
      } catch (error) {
        lastError = toError(error);
        if (lastError.message === timeoutMessage) break;
        const backoff = this.backoffMs[attempt - 1];
        if (backoff === void 0) break;
        await delayWithAbort(backoff);
      }
    }
    if (lastError) {
      cliLogDebug(`[TranscriptMirrorBatcher] flush failed for ${filePath} after ${attempt} attempt(s): ${lastError}`, { level: "error" });
      try {
        this.onError?.(filePath, lastError);
      } catch (callbackError) {
        cliLogDebug(`[TranscriptMirrorBatcher] onError callback threw: ${callbackError}`, { level: "error" });
      }
    }
  }
}
