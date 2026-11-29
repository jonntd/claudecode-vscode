/**
 * 可安全上报遥测的错误类型与 errno 允许清单。
 *
 * 来源：vendor/bundle.pretty.js 176-201（TelemetrySafeError 模块 `Fe`）。
 * 注：`Snt`（isTelemetrySafeErrno）实际位于 156-158，紧邻本模块且消费 `bnt`，一并还原；
 *     其组合函数 `G0`（Snt(ge(e))）依赖跨批次的 errno 提取器 `ge`，以依赖注入形式提供。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Jo   → TelemetrySafeError（类）
 *   Ure  → attachTelemetryMessage
 *   _nt  → BUILTIN_ERROR_NAMES
 *   uyr  → BUILTIN_ERROR_NAMES_SET
 *   dyr  → TELEMETRY_CHILD_EXIT_STATUS
 *   bnt  → TELEMETRY_SAFE_ERRNOS
 *   Snt  → isTelemetrySafeErrno
 *   G0   → isTelemetrySafeError（组合；`ge` → getErrnoCode 跨批注入）
 */

/** Jo → TelemetrySafeError：可安全上报的错误，携带脱敏后的遥测文案与错误类别。 */
export class TelemetrySafeError extends Error {
  telemetryMessage: string;
  errorClass?: string;
  constructor(message: string, telemetryMessage?: string, errorClass?: string) {
    super(message);
    this.name = "TelemetrySafeError";
    this.telemetryMessage = telemetryMessage ?? message;
    this.errorClass = errorClass;
  }
}

/**
 * Ure → attachTelemetryMessage：给既有错误对象补挂 telemetryMessage（不可扩展/已存在则跳过），
 * 任一步失败静默吞掉，原对象原样返回。
 */
export function attachTelemetryMessage(error: unknown, telemetryMessage: string): unknown {
  try {
    if (
      error !== null &&
      typeof error === "object" &&
      !("telemetryMessage" in error) &&
      Object.isExtensible(error)
    ) {
      Object.assign(error, { telemetryMessage });
    }
  } catch {}
  return error;
}

/** _nt → BUILTIN_ERROR_NAMES：JS 内建错误类名清单（原 bundle 顺序逐字保留）。 */
export const BUILTIN_ERROR_NAMES = [
  "AggregateError",
  "Error",
  "EvalError",
  "RangeError",
  "ReferenceError",
  "SuppressedError",
  "SyntaxError",
  "TypeError",
  "URIError",
];

/** uyr → BUILTIN_ERROR_NAMES_SET：上表的 Set 形式。 */
export const BUILTIN_ERROR_NAMES_SET = new Set(BUILTIN_ERROR_NAMES);

/** dyr → TELEMETRY_CHILD_EXIT_STATUS：标记子进程退出状态的唯一 Symbol。 */
export const TELEMETRY_CHILD_EXIT_STATUS = Symbol("telemetryChildExitStatus");

/**
 * bnt → TELEMETRY_SAFE_ERRNOS：允许在遥测中出现的 errno 允许清单
 * （错误文案逐字与原 bundle 一致）。
 */
export const TELEMETRY_SAFE_ERRNOS = new Set([
  "ENOENT",
  "EACCES",
  "EPERM",
  "ENOTDIR",
  "ELOOP",
  "ENAMETOOLONG",
  "EROFS",
]);

/** Snt → isTelemetrySafeErrno：给定 errno 是否在允许清单内。 */
export function isTelemetrySafeErrno(errno: string | undefined): boolean {
  return errno !== void 0 && TELEMETRY_SAFE_ERRNOS.has(errno);
}

// TODO(接线): getErrnoCode 由错误工具批次产出（原 bundle 符号 `ge`，从 error 提取 code/errno）。
// 原实现为 `G0(e) = Snt(ge(e))`，此处以依赖注入组合，不改变判定逻辑。
/** G0 → isTelemetrySafeError：错误对象的 errno 是否属于可安全上报清单。 */
export function isTelemetrySafeError(
  error: unknown,
  getErrnoCode: (e: unknown) => string | undefined,
): boolean {
  return isTelemetrySafeErrno(getErrnoCode(error));
}
