/**
 * updateCheck —— 扩展更新遥测状态机（原始符号: 59849-59974 区间 + 59845 附近常量）。
 *
 * 业务逻辑（extension_update_activated 事件）：
 *   1. `planUpdateCheck(EIe)`：globalState "extensionUpdateCheck" 存 {version, pending?}。
 *      版本与当前一致且无 pending → 不动作；版本变化 → 生成 updateId（randomUUID），
 *      计划 from→to 的第 attempt+1 次检查（≤3 次，防止升级失败后反复上报）。
 *   2. `runUpdateCheck(vIe)`：写 pending → probe（问捆绑 CLI 是否允许遥测，默认 5 分钟上限，
 *      aborted 即弃）→ probe 无答案→只记日志；激活成功且 report 有效 → 先把存储推进到新版本
 *      再 post 事件（字段：update_id/from_version/to_version/direction/attempt/result/
 *      error_name/error_code/duration_ms）。事件在遥测授权未拿到时不发送。
 *
 * 命名对照：
 *   rq→UPDATE_CHECK_KEY  lVt→MAX_UPDATE_ATTEMPTS(3)  SIe→sanitizeStoredState  sN→persistState
 *   EIe→planUpdateCheck  cVt→directionOf(semver 注入)  oq→DEFAULT_PROBE_TIMEOUT_MS(300000)
 *   vIe→runUpdateCheck  iq→errorFields  aVt→VERSION_PATTERN  bA→bucketVersion  iN→sanitizeUpdateId
 *   uVt→PROBE_FAILURE_TEXT  SA→semver(注入)  Lf→telemetryAllowed(注入)  mr/da/Nt→安全字符串(注入)
 */

import * as crypto from "crypto";

/** `rq`：globalState 键 */
export const UPDATE_CHECK_KEY = "extensionUpdateCheck";
/** `lVt`：同一 from→to 最多尝试次数 */
export const MAX_UPDATE_ATTEMPTS = 3;
/** `oq`：捆绑 CLI 探活默认超时 */
export const DEFAULT_PROBE_TIMEOUT_MS = 300000;

export interface StoredUpdateState {
  version: string;
  pending?: { version: string; attempt: number };
}

export interface UpdateCheckPlan {
  updateId: string;
  fromVersion: string;
  toVersion: string;
  attempt: number;
}

/** 遥测安全字符串包装（原 mr/da/Nt：白名单枚举值/合规串/降级桶） */
export interface SafeStringCodec {
  safe(value: string): unknown;
  known(value: string): unknown;
  nonconforming(): unknown;
}

/** semver 最小形状（原 SA = vendor semver nq） */
export interface SemverLike {
  parse(version: string): { major: number; minor: number; patch: number; prerelease?: string[] } | null;
  compare(a: SemverLike["parse"] extends null ? never : NonNullable<ReturnType<SemverLike["parse"]>>, b: NonNullable<ReturnType<SemverLike["parse"]>>): number;
}

export interface UpdateCheckDeps {
  store: {
    get(key: string): unknown;
    update(key: string, value: unknown): Thenable<void>;
  };
  logger: { log(message: string): void; warn(message: string): void };
  codec: SafeStringCodec;
  semver: SemverLike;
  /** 捆绑 CLI 探活（原 r：`claude auth status --json` 限 64KB/5s 的调用方在此实现） */
  probe(timeoutMs: number): Promise<{ outcome: "answered" | "unresolved" | "spawn_error" | "bad_output" | "timeout"; report?: unknown; error?: unknown }>;
  /** 直发遥测（原 o：POST api/event_logging/v2/batch 的封装） */
  post(event: string, properties: Record<string, unknown>): void;
  /** report 是否构成有效遥测许可（原 Lf） */
  telemetryAllowed(report: unknown): boolean;
  /** 本次激活是否失败（原 i 参数；存在则事件 result=error 并附错误字段） */
  activationError?: { error: unknown };
  signal?: { aborted: boolean };
  now?: () => number;
}

/** `SIe`：存储状态形状校验（未知字段丢弃） */
export function sanitizeStoredState(value: unknown): StoredUpdateState | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const version = Reflect.get(value, "version");
  if (typeof version !== "string" || version === "") return undefined;
  const state: StoredUpdateState = { version };
  const pending = Reflect.get(value, "pending");
  if (typeof pending === "object" && pending !== null) {
    const pendingVersion = Reflect.get(pending, "version");
    const attempt = Reflect.get(pending, "attempt");
    if (typeof pendingVersion === "string" && typeof attempt === "number" && Number.isSafeInteger(attempt) && attempt >= 1) {
      state.pending = { version: pendingVersion, attempt };
    }
  }
  return state;
}

/** `sN`：持久化（吞错） */
function persistState(store: UpdateCheckDeps["store"], state: StoredUpdateState): void {
  try {
    store.update(UPDATE_CHECK_KEY, state).then(undefined, () => {});
  } catch {
    // 存储失败不影响本次会话
  }
}

/** `EIe`：计划本次更新检查；返回 undefined 表示无需上报 */
export function planUpdateCheck(
  deps: Pick<UpdateCheckDeps, "store">,
  currentVersion: string,
  randomUuid: () => string = () => crypto.randomUUID(),
): UpdateCheckPlan | undefined {
  try {
    const stored = sanitizeStoredState(deps.store.get(UPDATE_CHECK_KEY));
    if (stored === undefined) {
      // 首次见到本键：仅记录当前版本
      persistState(deps.store, { version: currentVersion });
      return undefined;
    }
    if (stored.version === currentVersion) {
      // 同版本：若有残留 pending（上次未完成）则清掉
      if (stored.pending !== undefined) persistState(deps.store, { version: currentVersion });
      return undefined;
    }
    const attempt = stored.pending?.version === currentVersion ? stored.pending.attempt : 0;
    if (attempt >= MAX_UPDATE_ATTEMPTS) return undefined;
    return { updateId: randomUuid(), fromVersion: stored.version, toVersion: currentVersion, attempt: attempt + 1 };
  } catch {
    return undefined;
  }
}

/** `cVt`：from→to 方向（semver 不可解析 → "unknown"） */
export function directionOf(deps: Pick<UpdateCheckDeps, "semver">, fromVersion: string, toVersion: string): "upgrade" | "downgrade" | "unknown" {
  const from = deps.semver.parse(fromVersion);
  const to = deps.semver.parse(toVersion);
  if (!from || !to) return "unknown";
  const compared = deps.semver.compare(to, from);
  return compared > 0 ? "upgrade" : compared < 0 ? "downgrade" : "unknown";
}

/** `aVt`：版本桶正则（dev/alpha/beta/rc/… 预发布与 .t6位/.sha 前缀） */
const VERSION_PATTERN =
  /^\d{1,8}\.\d{1,8}\.\d{1,8}(?!\d)(-(?:dev|alpha|beta|rc|test|nightly|engine|aot|byoc|gateway|ccs)(?![A-Za-z_-])\d{0,8}(?![A-Za-z0-9_-])(?:\.(?:\d{1,8}|t\d{6}|sha[0-9a-f]{1,40})(?![A-Za-z0-9_-])){0,4})?/;

/** `bA`：版本 → 桶（不合规 → "other"） */
export function bucketVersion(deps: Pick<UpdateCheckDeps, "codec">, version: string): unknown {
  const match = version.match(VERSION_PATTERN);
  return match ? deps.codec.safe(match[0]) : deps.codec.nonconforming();
}

/** `iN`：update id 合规性（1-128 位 [A-Za-z0-9_-]） */
export function sanitizeUpdateId(deps: Pick<UpdateCheckDeps, "codec">, id: string | null | undefined): unknown {
  if (id == null) return undefined;
  return /^[A-Za-z0-9_-]{1,128}$/.test(id) ? deps.codec.safe(id) : deps.codec.nonconforming();
}

/** `iq`：激活失败的错误字段 */
function errorFields(error: unknown): Record<string, unknown> {
  try {
    const name = error instanceof Error ? error.name : String(error);
    const code = (error as { code?: unknown })?.code;
    return {
      error_name: name,
      ...(code !== undefined ? { error_code: code } : {}),
    };
  } catch {
    return {};
  }
}

/** `uVt`：probe 失败原因文案（wIe 激活遥测报告器使用） */
export const PROBE_FAILURE_TEXT: Record<string, string> = {
  unresolved: "could not be found or asked whether telemetry is allowed",
  spawn_error: "could not be started",
  bad_output: "gave no answer that could be read",
  timeout: "did not answer in time",
};

/** `vIe`：执行一次更新检查（probe → 存储推进 → 事件上报） */
const inFlightUpdateChecks = new Set<string>();

export async function runUpdateCheck(plan: UpdateCheckPlan, deps: UpdateCheckDeps): Promise<void> {
  const { store, probe, post, activationError, logger, signal, now } = {
    ...deps,
    timeoutMs: DEFAULT_PROBE_TIMEOUT_MS,
    now: deps.now ?? (() => performance.now()),
  } as UpdateCheckDeps & { timeoutMs: number; now: () => number };
  const flightKey = `${plan.toVersion}:${plan.attempt}`;
  if (inFlightUpdateChecks.has(flightKey)) return;
  inFlightUpdateChecks.add(flightKey);
  try {
    const stored = sanitizeStoredState(store.get(UPDATE_CHECK_KEY));
    // 幂等：目标版本已记录（或同等 attempt 的 pending 已在飞）→ 不重复
    if (
      stored?.version === plan.toVersion ||
      (stored?.pending?.version === plan.toVersion && stored.pending.attempt >= plan.attempt)
    ) {
      return;
    }
    persistState(store, { version: plan.fromVersion, pending: { version: plan.toVersion, attempt: plan.attempt } });
    const startedAt = now();
    let probeResult: Awaited<ReturnType<UpdateCheckDeps["probe"]>>;
    try {
      probeResult = await probe(DEFAULT_PROBE_TIMEOUT_MS);
    } catch (error) {
      probeResult = { outcome: "unresolved", error };
    }
    const durationMs = Math.round(now() - startedAt);
    if (signal?.aborted) return;
    const summary = `${plan.fromVersion} -> ${plan.toVersion} (attempt ${plan.attempt})`;
    if (probeResult.outcome !== "answered") {
      logger.log(`Extension update check: ${summary}: the bundled binary gave no answer (${probeResult.outcome}); nothing posted`);
      return;
    }
    // 激活成功与否决定 result；成功时先把存储推进到新版本（下个周期不再报同一跳变）
    const activatedOk = !activationError;
    if (activatedOk) persistState(store, { version: plan.toVersion });
    const allowed = deps.telemetryAllowed(probeResult.report);
    logger.log(
      `Extension update check: ${summary}: ${activatedOk ? "ok" : "activation failed"}, telemetry ${allowed ? "posted" : "not posted"}`,
    );
    if (!allowed) return;
    post("extension_update_activated", {
      update_id: sanitizeUpdateId(deps, plan.updateId),
      from_version: bucketVersion(deps, plan.fromVersion),
      to_version: bucketVersion(deps, plan.toVersion),
      direction: deps.codec.known(directionOf(deps, plan.fromVersion, plan.toVersion)),
      attempt: plan.attempt,
      result: deps.codec.known(activatedOk ? "ok" : "error"),
      ...(activationError ? errorFields(activationError.error) : {}),
      duration_ms: durationMs,
    });
  } catch (error) {
    logger.warn(`extension update check failed: ${error}`);
  } finally {
    inFlightUpdateChecks.delete(flightKey);
  }
}
