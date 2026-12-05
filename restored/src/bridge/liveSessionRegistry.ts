/**
 * LiveSessionRegistry —— 活跃会话锁文件登记表。
 *
 * 还原自 vendor/bundle.pretty.js：
 *   - 120070-120084  Lk → readProcessStartToken（/bin/ps -o lstart= 或 Linux /proc/<pid>/stat）
 *   - 120086-120097  jor → holderOf（kind/entrypoint → "terminal"/"vscode"/"desktop"/"other"）
 *   - 120098         GJ → normalizeProjectDir（NFC + 路径分隔符归一 + 可选大小写折叠）
 *   - 120099-120106  zor → activityOf（status → "running"/"waiting"/"idle"）
 *   - 120107-120123  nqe/Gor/Wor/rqe/Kor → procStartTimeOf/bootTimeMs/startedAtSanity/
 *                     ACTIVITY_RANK/platformName
 *   - 120128-120449  KJ → LiveSessionRegistry 类主体
 *   - 110841-110908  rX/n5e/t5e/r5e/Sm/o5e/mU/i5e → registryDir/parsePidFileName/
 *                     MAX_RECORD_BYTES/parseCoreRecord/isProcessRunning/readLinuxProcStartTime/
 *                     tokensOverlap/ownPidDomain
 *   - 110909-110928  tqe → readFileLimited（大小上限 + ENOENT 静默）
 *   - 120450-120474  Xu → waitForPredicate（同区间供 precheck 用，导出）
 *   - 26100/26102    cn（session id 校验，复用 cliFrames 的 isSessionId）
 *   - 28393-28395    Qd → ccrSessionIdToSessionId（cse_ 前缀改写）
 *   - 26431-26468    Df/wg → normalizePathForCompare/caseInsensitivePaths
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   Lk→readProcessStartToken  jor→holderOf  GJ→normalizeProjectDir
 *   zor→activityOf  nqe→procStartTimeOf  Gor→bootTimeMs  Wor→startedAtIsSanity
 *   rqe→ACTIVITY_RANK  Kor→platformName  KJ→LiveSessionRegistry
 *   rX→registryDir  t5e→MAX_RECORD_BYTES  n5e→parsePidFileName
 *   r5e→parseCoreRecord  Sm→isProcessRunning  o5e→readLinuxProcStartTime
 *   mU→tokensOverlap  i5e→resolveOwnPidDomain  tqe→readFileLimited
 *   Xu→waitForPredicate  $_→DEFAULT_POLL_TIMEOUT_MS  qor→DEFAULT_POLL_INTERVAL_MS
 *   qJ→HELD_CHECK_BRIEF_MS  wr→sleep  We→isEnoent  CK→procStatStartTimeField
 *   Hor→BRIDGE_SESSION_ID_SCHEMA（zod 校验由调用方注入，此处仅类型）
 *   vQn/CQn/wQn/xQn/AQn/TQn/kQn→HOLDER_KINDS/STATUSES/normalizeHolderKind/
 *                     normalizeStatus/MAX_STARTED_AT/isValidStartedAt/normalizeStartedAt
 */

import * as fsPromises from "fs/promises";
import * as os from "os";
import * as path from "path";
import { execFile } from "child_process";
import { isSessionId } from "./cliFrames";

/** 会话 id（uuid）校验的再导出（原始符号: cn） */
export const sessionIdOrNull = isSessionId;

/** ccr 会话 id → 会话 id（原始符号: Qd @28393：cse_xxx → session_xxx） */
export function ccrSessionIdToSessionId(id: string): string {
  if (!id.startsWith("cse_")) return id;
  return "session_" + id.slice(4);
}

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

/** 睡眠（原始符号: wr @259 的无 abort 子集） */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** ENOENT 判定（原始符号: We @136） */
export function isEnoent(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

/** 错误码读取（原始符号: ge @115） */
export function errorCodeOf(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return undefined;
}

/** 进程存活（原始符号: Sm @110883） */
export function isProcessRunning(pid: number): boolean {
  if (pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* 进程启动时间（原始 Lk @120070 与 o5e @110891）                       */
/* ------------------------------------------------------------------ */

/** Linux：/proc/<pid>/stat 第 22 字段（原始符号: CK @21242） */
function procStatStartTimeField(stat: string): string | undefined {
  return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
}

/** Linux 进程启动 token（原始符号: o5e @110891） */
async function readLinuxProcStartTime(pid: number): Promise<string | undefined> {
  if (pid <= 1 || process.platform !== "linux") return Promise.resolve(undefined);
  return fsPromises
    .readFile(`/proc/${pid}/stat`, "utf8")
    .then(
      (stat) => {
        const field = procStatStartTimeField(stat);
        return field !== undefined && field.length > 0 ? field : undefined;
      },
      () => undefined,
    );
}

/**
 * 进程启动 token：macOS/Linux 用它识别"同一进程"（防止 PID 复用）
 * （原始符号: Lk @120070）。win32 永远 undefined。
 */
export function readProcessStartToken(
  pid: number,
  overrides: { platform?: NodeJS.Platform; execFile?: typeof execFile } = {},
): Promise<string | undefined> {
  const platform = overrides.platform ?? process.platform;
  if (pid <= 1 || platform === "win32") return Promise.resolve(undefined);
  if (platform === "linux") return readLinuxProcStartTime(pid);
  const run = overrides.execFile ?? execFile;
  return new Promise((resolve) => {
    try {
      run(
        "/bin/ps",
        ["-o", "lstart=", "-p", String(pid)],
        { cwd: undefined, timeout: 1000, env: { ...process.env, LC_ALL: "C", TZ: "UTC" }, windowsHide: true },
        (error, stdout) => {
          const text = typeof stdout === "string" ? stdout.trim() : "";
          resolve(error === null && text.length > 0 ? text : undefined);
        },
      );
    } catch {
      // spawn 失败（EPERM/ENOENT/EAGAIN 等）在受限沙箱、硬化内核、
      // 或 /bin/ps 被移除时同步抛出。本函数的契约是"尽力而为，失败即
      // undefined"——绝不能让调用方（进程存活判定）因拿不到 token 而崩溃。
      // 2026-12-05 修复：此前同步抛出会让 Promise 变 rejected，调用链
      // readOwnProcessToken 无 catch → unhandled rejection（Node 下致命，
      // 扩展宿主下整条 spawn 处理链中断）。
      resolve(undefined);
    }
  });
}

/* ------------------------------------------------------------------ */
/* 记录解析（原始 110845-110882 与 120086-120123）                      */
/* ------------------------------------------------------------------ */

/** 登记目录：<configHome>/sessions（原始符号: rX @110844） */
export function registryDir(configHome: string): string {
  return path.join(configHome, "sessions");
}

/** 记录文件大小上限（原始符号: t5e @110848 = 262144） */
export const MAX_RECORD_BYTES = 262144;

/** <pid>.json → {pid, canonical}（原始符号: n5e @110848） */
export function parsePidFileName(name: string): { pid: number; canonical: boolean } | null {
  const stem = name.replace(/\.json$/, "");
  const pid = parseInt(stem, 10);
  if (isNaN(pid)) return null;
  return { pid, canonical: String(pid) === stem };
}

/** holder 种类白名单（原始符号: vQn/wQn @110852-110853） */
const HOLDER_KINDS = ["interactive", "bg", "daemon", "daemon-worker"];
function normalizeHolderKind(value: unknown): string | undefined {
  return HOLDER_KINDS.includes(value as string) ? (value as string) : undefined;
}

/** 状态白名单（原始符号: CQn/xQn @110855-110856） */
const STATUSES = ["busy", "shell", "idle", "waiting"];
function normalizeStatus(value: unknown): string | undefined {
  return STATUSES.includes(value as string) ? (value as string) : undefined;
}

/** startedAt 合理上限（原始符号: AQn/TQn/kQn @110858-110861） */
const MAX_STARTED_AT = 4000000000000000;
function normalizeStartedAt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_STARTED_AT ? value : undefined;
}

/** 会话锁文件核心记录（原始符号: r5e @110869） */
export interface CoreRecord {
  cwd: string;
  startedAt: number;
  procStart: string | undefined;
  procStartFt?: string;
  kind: string | undefined;
  sessionId: string | undefined;
  status: string | undefined;
  entrypoint: string | undefined;
  pidDomain?: string;
}

export function parseCoreRecord(raw: unknown): CoreRecord {
  const rawObject = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    cwd: typeof rawObject.cwd === "string" ? rawObject.cwd : "?",
    startedAt: normalizeStartedAt(rawObject.startedAt) ?? 0,
    procStart: typeof rawObject.procStart === "string" ? rawObject.procStart : undefined,
    ...(typeof rawObject.procStartFt === "string" && { procStartFt: rawObject.procStartFt as string }),
    kind: normalizeHolderKind(rawObject.kind),
    sessionId: typeof rawObject.sessionId === "string" ? rawObject.sessionId : undefined,
    status: normalizeStatus(rawObject.status),
    entrypoint: typeof rawObject.entrypoint === "string" ? rawObject.entrypoint : undefined,
    ...(typeof rawObject.pidDomain === "string" && { pidDomain: rawObject.pidDomain as string }),
  };
}

/** 大小受限的整文件读取（原始符号: tqe @120065；ENOT 编外错误回调由调用方处理） */
export async function readFileLimited(
  filePath: string,
  maxBytes: number,
  onUnreadable?: () => void,
): Promise<string | null> {
  try {
    const stat = await fsPromises.lstat(filePath);
    if (!stat.isFile() || stat.size > maxBytes) {
      onUnreadable?.();
      return null;
    }
    return await fsPromises.readFile(filePath, "utf8");
  } catch (error) {
    if (!isEnoent(error)) onUnreadable?.();
    return null;
  }
}

/** holder 归类（原始符号: jor @120086） */
export function holderOf(record: { kind?: string; entrypoint?: string }): "terminal" | "vscode" | "desktop" | "other" {
  if (record.kind !== undefined && record.kind !== "interactive") return "other";
  switch (record.entrypoint) {
    case "cli":
      return "terminal";
    case "claude-vscode":
      return "vscode";
    case "claude-desktop":
    case "claude-desktop-3p":
      return "desktop";
    default:
      return "other";
  }
}

/** 活动归类（原始符号: zor @120099） */
export function activityOf(record: { status?: string }): "running" | "waiting" | "idle" {
  switch (record.status) {
    case "busy":
      return "running";
    case "waiting":
      return "waiting";
    default:
      return "idle";
  }
}

/** 进程启动时间字段（procStartFt 优先，原始符号: nqe @120107） */
export function procStartTimeOf(record: Pick<CoreRecord, "procStartFt" | "procStart">): string | undefined {
  return record.procStartFt ?? record.procStart;
}

/** 本机启动时刻（ms，粗略，原始符号: Gor @120108） */
export function bootTimeMs(): number {
  return Date.now() - os.uptime() * 1000;
}

/** startedAt 是否落在系统启动之后（原始符号: Wor @120109，Bor=120000） */
const BOOT_GRACE_MS = 120000;
export function startedAtIsSanity(startedAt: number, bootMs: number): boolean {
  return startedAt > 0 && startedAt < bootMs - BOOT_GRACE_MS;
}

/** 活动优先级（原始符号: rqe @120110） */
export const ACTIVITY_RANK: Record<"idle" | "running" | "waiting", number> = { idle: 0, running: 1, waiting: 2 };

/** 平台名（原始符号: Kor @120111） */
export function platformName(): "windows" | "linux" | NodeJS.Platform {
  return process.platform === "win32" ? "windows" : process.platform === "linux" ? "linux" : process.platform;
}

/** 两个启动 token 视为相同（未知即视为相同，原始符号: mU @110903） */
export function tokensOverlap(a: string | undefined, b: string | undefined): boolean {
  return a === undefined || b === undefined || a === b;
}

/** 本窗口的 pid 域（原始符号: i5e @110906） */
export async function resolveOwnPidDomain(platform: string): Promise<string> {
  if (platform === "windows") return `${process.platform}:${os.hostname().toLowerCase()}`;
  if (platform !== "linux" && platform !== "wsl") return process.platform;
  const [machineId, pidNs] = await Promise.all([
    fsPromises
      .readFile("/etc/machine-id", "utf8")
      .then((text) => text.trim(), () => ""),
    fsPromises.readlink("/proc/self/ns/pid").catch(() => ""),
  ]);
  return `${process.platform}:${machineId}:${pidNs}`;
}

/* ------------------------------------------------------------------ */
/* 路径归一                                                            */
/* ------------------------------------------------------------------ */

/** 比较用路径归一（原始符号: Df @26431） */
export function normalizePathForCompare(value: string, caseInsensitive: boolean): string {
  const withSlashes = value.replaceAll("\\", "/");
  return caseInsensitive ? withSlashes.toLowerCase() : withSlashes;
}

/** 大小写不敏感平台（原始符号: wg @26467） */
export function caseInsensitivePaths(): boolean {
  return process.platform === "win32" || process.platform === "darwin";
}

/** 项目目录归一（原始符号: GJ @120098：NFC + 分隔符归一，根路径去尾斜杠） */
export function normalizeProjectDir(value: string, caseInsensitive: boolean): string {
  const normalized = normalizePathForCompare(value.normalize("NFC"), caseInsensitive);
  return normalized.length > 1 ? normalized.replace(/\/+$/, "") : normalized;
}

/* ------------------------------------------------------------------ */
/* 轮询等待（原始 Xu @120451）                                          */
/* ------------------------------------------------------------------ */

/** 默认轮询超时（原始符号: $_ = 10000ms） */
export const DEFAULT_POLL_TIMEOUT_MS = 10000;
/** 默认轮询间隔（原始符号: qor = 250ms） */
export const DEFAULT_POLL_INTERVAL_MS = 250;

/**
 * 轮询等待谓词（原始符号: Xu @120451；默认超时 10s、间隔 250ms）。
 * 谓词返回 false 继续轮询；true 走人；超时返回 false。
 */
export async function waitForPredicate(
  predicate: () => boolean | Promise<boolean>,
  options: { timeoutMs?: number; pollMs?: number; sleep?: (ms: number) => Promise<void>; now?: () => number } = {},
): Promise<boolean> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_POLL_TIMEOUT_MS;
  const pollMs = options.pollMs ?? DEFAULT_POLL_INTERVAL_MS;
  const doSleep = options.sleep ?? sleep;
  const now = options.now ?? Date.now;
  const deadline = now() + timeoutMs;
  while ((await predicate()) !== false) {
    if (now() >= deadline) return false;
    await doSleep(pollMs);
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* LiveSessionRegistry（原始 KJ @120128-120449）                        */
/* ------------------------------------------------------------------ */

/** 登记表可调参数（原始 KJ 构造参数 e；未提供的字段用内置缺省） */
export interface LiveSessionRegistryOptions {
  isProcessRunning?(pid: number): boolean;
  readProcessStartToken?(pid: number): Promise<string | undefined>;
  bootTimeMs?(): number;
  caseInsensitivePaths?: boolean;
  debounceMs?: number;
  livenessTickMs?: number;
  rescanMs?: number;
  ownPidDomain?: () => Promise<string>;
  ownProcesses?: () => Array<{ pid: number; token: string | undefined }>;
  onChange(sessions: LiveSessionInfo[]): void;
  log?(message: string): void;
  configHome: string;
  projectDirs?: string[];
}

/** 解析后的完整参数（原始 this.opts） */
export interface ResolvedLiveSessionRegistryOptions {
  isProcessRunning(pid: number): boolean;
  readProcessStartToken(pid: number): Promise<string | undefined>;
  bootTimeMs(): number;
  caseInsensitivePaths: boolean;
  debounceMs: number;
  livenessTickMs: number;
  rescanMs: number;
  ownPidDomain?: () => Promise<string>;
  ownProcesses?: () => Array<{ pid: number; token: string | undefined }>;
  onChange(sessions: LiveSessionInfo[]): void;
  log?(message: string): void;
  configHome: string;
  projectDirs?: string[];
}

/** 对外发布的活跃会话信息（原始 derive() 里的 s 对象） */
export interface LiveSessionInfo {
  sessionId: string;
  holder: "terminal" | "vscode" | "desktop" | "other";
  activity: "running" | "waiting" | "idle";
  sameProject: boolean;
}

/** 扫描到的持锁记录（原始 readRecord 返回形状） */
interface HeldRecord {
  pid: number;
  core: CoreRecord & { sessionId: string };
  currentToken: string | undefined;
  bridgeSessionId?: string;
}

/** 调节常量（原始 Lor/Nor/Mor/For/Uor/$or） */
const DEBOUNCE_MS = 150;
const LIVENESS_TICK_MS = 5000;
const RESCAN_MS = 30000;
const FRESH_READ_PAUSE_MS = 50;
const TOKEN_TTL_MS = 60000;
const HELD_FRESH_WINDOW_MS = 30000;

/**
 * <pid>.json 锁文件登记表（原始符号: KJ @120128）。
 * - start() 后每 rescanMs 全量重扫，notifyChanged() 防抖触发；
 * - isFresh 限定 token 年龄（防旧文件误判）；
 * - ownPidDomain 防跨机/跨容器的 PID 复用误判；
 * - derive() 按 sessionId 去重并保留活动优先级更高/同项目的条目。
 */
export class LiveSessionRegistry {
  private dir: string;
  private opts: ResolvedLiveSessionRegistryOptions;
  private held: HeldRecord[] = [];
  private unreadablePids: number[] = [];
  private listFailed = false;
  private projectDirs = new Set<string>();
  private tokens = new Map<number, { at: number; token: Promise<string | undefined> }>();
  private current: LiveSessionInfo[] = [];
  private currentKey = "[]";
  private ownDomain: string | undefined;
  private ownDomainResolved: Promise<void> | undefined;
  private started = false;
  private scanned = false;
  private disposed = false;
  private scanning = false;
  private rescanQueued = false;
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;
  private livenessTimer: ReturnType<typeof setInterval> | undefined;
  private rescanTimer: ReturnType<typeof setInterval> | undefined;
  private scanSettled: Promise<void> = Promise.resolve();

  constructor(options: LiveSessionRegistryOptions) {
    this.opts = {
      isProcessRunning: options.isProcessRunning ?? isProcessRunning,
      readProcessStartToken: options.readProcessStartToken ?? readProcessStartToken,
      bootTimeMs: options.bootTimeMs ?? bootTimeMs,
      caseInsensitivePaths: options.caseInsensitivePaths ?? caseInsensitivePaths(),
      debounceMs: options.debounceMs ?? DEBOUNCE_MS,
      livenessTickMs: options.livenessTickMs ?? LIVENESS_TICK_MS,
      rescanMs: options.rescanMs ?? RESCAN_MS,
      ownPidDomain: options.ownPidDomain,
      ownProcesses: options.ownProcesses,
      onChange: options.onChange,
      log: options.log,
      configHome: options.configHome,
      projectDirs: options.projectDirs,
    };
    this.dir = registryDir(options.configHome);
    for (const dir of options.projectDirs ?? []) {
      this.projectDirs.add(normalizeProjectDir(dir, this.opts.caseInsensitivePaths));
    }
  }

  addProjectDirs(dirs: string[]): void {
    let changed = false;
    for (const dir of dirs) {
      const normalized = normalizeProjectDir(dir, this.opts.caseInsensitivePaths);
      if (!this.projectDirs.has(normalized)) {
        this.projectDirs.add(normalized);
        changed = true;
      }
    }
    if (changed) this.recompute();
  }

  get directory(): string {
    return this.dir;
  }

  setConfigHome(value: string): void {
    const dir = registryDir(value);
    if (this.disposed || dir === this.dir) return;
    this.dir = dir;
    this.scanned = false;
    if (this.started) this.requestScan();
  }

  get sessions(): LiveSessionInfo[] {
    return this.current;
  }

  get hasScanned(): boolean {
    return this.scanned;
  }

  start(): void {
    if (this.started || this.disposed) return;
    this.started = true;
    this.resolveOwnDomain().then(() => this.requestScan());
    this.rescanTimer = setInterval(() => this.requestScan(), this.opts.rescanMs);
    this.rescanTimer.unref?.();
  }

  notifyChanged(): void {
    if (!this.started || this.disposed) return;
    if (this.debounceTimer !== undefined) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = undefined;
      this.requestScan();
    }, this.opts.debounceMs);
    this.debounceTimer.unref?.();
  }

  recompute(): void {
    if (!this.started || this.disposed) return;
    this.derive();
  }

  dispose(): void {
    this.disposed = true;
    if (this.debounceTimer !== undefined) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
    }
    this.stopLivenessTick();
    if (this.rescanTimer !== undefined) {
      clearInterval(this.rescanTimer);
      this.rescanTimer = undefined;
    }
  }

  /** 会话是否被另一个进程持有（原始符号: heldByAnotherProcess @120200） */
  heldByAnotherProcess(sessionId: string): Promise<boolean | undefined> {
    return this.heldByLiveRecord(
      (record) => record.core.sessionId === sessionId,
      (record, ownTokens) => !this.isOwnRecord(record, ownTokens),
      HELD_FRESH_WINDOW_MS,
    );
  }

  /** 会话被别处持有，或 bridge 会话被别处服务（原始符号: heldOrServedElsewhere @120205） */
  heldOrServedElsewhere(sessionId: string, bridgeSessionId: string): Promise<boolean | undefined> {
    const normalized = ccrSessionIdToSessionId(bridgeSessionId);
    return this.heldByLiveRecord(
      (record) => record.core.sessionId === sessionId || record.bridgeSessionId === normalized,
      (record, ownTokens) =>
        !this.isOwnRecord(record, ownTokens) || (record.bridgeSessionId === normalized && record.core.sessionId !== sessionId),
    );
  }

  /**
   * 两轮新鲜读取中判断"是否别处持有"（原始符号: heldByLiveRecord @120210）。
   * 返回 true=被别处持有；false=没有；undefined=说不准（本窗口进程列表读不到，
   * 或第一轮看到有嫌疑但已过期、需要第二轮再确认）。
   */
  private async heldByLiveRecord(
    matches: (record: HeldRecord) => boolean,
    isForeign: (record: HeldRecord, ownTokens: Map<number, string | undefined>) => boolean,
    freshWindowMs?: number,
  ): Promise<boolean | undefined> {
    await this.resolveOwnDomain();
    for (let round = 0; round < 2; round++) {
      if (this.disposed) return;
      if (round > 0) await sleep(FRESH_READ_PAUSE_MS);
      await this.readFresh();
      if (this.disposed) return;
      const { dir, held, unreadablePids, listFailed } = this;
      let ownTokens: Map<number, string | undefined>;
      try {
        ownTokens = this.ownProcessTokens();
      } catch (error) {
        this.opts.log?.(
          `live session registry: could not list this window's Claude processes (${String(error)}); cannot tell whether the session is open elsewhere`,
        );
        return;
      }
      let needsSecondLook = false;
      for (const record of held) {
        if (!matches(record)) continue;
        // 域外（别的机器/容器）或本窗口域未知：只能靠文件新鲜度判断嫌疑。
        if (this.ownDomain === undefined ? record.core.pidDomain !== undefined : !this.inOwnDomain(record)) {
          needsSecondLook ||= this.ownDomain === undefined || (await this.isFresh(dir, record.pid, freshWindowMs));
          continue;
        }
        if (isForeign(record, ownTokens) && (await this.isLiveNow(record))) return true;
      }
      if (listFailed || needsSecondLook) return;
      // 本窗口列表里没有、但文件目录里有读不透的 pid：若它还活着，就要再看一轮。
      let suspect = false;
      for (const pid of this.unreadablePids) {
        if (
          !ownTokens.has(pid) &&
          this.opts.isProcessRunning(pid) &&
          (round === 0 || (await this.isFresh(dir, pid, freshWindowMs)))
        ) {
          suspect = true;
          break;
        }
      }
      if (!suspect) return false;
    }
    return;
  }

  /** 锁文件 mtime 是否在窗口内（原始符号: isFresh @120249） */
  private async isFresh(dir: string, pid: number, freshWindowMs: number | undefined): Promise<boolean> {
    if (freshWindowMs === undefined) return true;
    try {
      const { mtimeMs } = await fsPromises.lstat(path.join(dir, `${pid}.json`));
      return Math.abs(Date.now() - mtimeMs) < freshWindowMs;
    } catch (error) {
      return !isEnoent(error);
    }
  }

  private resolveOwnDomain(): Promise<void> {
    return (this.ownDomainResolved ??= (
      this.opts.ownPidDomain ?? (() => resolveOwnPidDomain(platformName()))
    )().then(
      (domain) => {
        this.ownDomain = domain;
      },
      (error) => {
        this.ownDomainResolved = undefined;
        this.opts.log?.(`live session registry: pid domain unavailable (${String(error)})`);
      },
    ));
  }

  private async readFresh(): Promise<void> {
    if (this.scanning) this.rescanQueued = true;
    else this.scan();
    await this.scanSettled;
  }

  private requestScan(): void {
    if (this.scanning) {
      this.rescanQueued = true;
      return;
    }
    this.scan();
  }

  private scan(): Promise<void> {
    const scan = this.scanOnce();
    this.scanSettled = scan;
    return scan;
  }

  private async scanOnce(): Promise<void> {
    if (this.disposed) return;
    this.scanning = true;
    const dir = this.dir;
    try {
      const { held, unreadablePids, listFailed } = await this.readDirectory(dir);
      if (this.disposed || dir !== this.dir) return;
      this.held = held;
      this.unreadablePids = unreadablePids;
      this.listFailed = listFailed;
      for (const pid of [...this.tokens.keys()]) {
        if (!held.some((record) => record.pid === pid)) this.tokens.delete(pid);
      }
      this.derive();
    } catch (error) {
      this.opts.log?.(`live session registry: scan failed (${String(error)})`);
    } finally {
      if (dir === this.dir) this.scanned = true;
      else this.rescanQueued = true;
      this.scanning = false;
      if (this.rescanQueued && !this.disposed) {
        this.rescanQueued = false;
        await this.scan();
      }
    }
  }

  private async readDirectory(dir: string): Promise<{
    held: HeldRecord[];
    unreadablePids: number[];
    listFailed: boolean;
  }> {
    let entries: string[];
    try {
      entries = await fsPromises.readdir(dir);
    } catch (error) {
      return { held: [], unreadablePids: [], listFailed: !isEnoent(error) };
    }
    const records = await Promise.all(
      entries.filter((name) => /^\d+\.json$/.test(name)).map((name) => this.readRecord(dir, name)),
    );
    const held: HeldRecord[] = [];
    const unreadablePids: number[] = [];
    for (const record of records) {
      if (record === null) continue;
      if ("unreadablePid" in record) unreadablePids.push(record.unreadablePid);
      else held.push(record);
    }
    return { held, unreadablePids, listFailed: false };
  }

  /** 进程启动 token 的 60 秒内缓存（原始符号: startToken @120342） */
  private startToken(pid: number): Promise<string | undefined> {
    const now = Date.now();
    const cached = this.tokens.get(pid);
    if (cached !== undefined && now - cached.at < TOKEN_TTL_MS) return cached.token;
    const token = this.opts.readProcessStartToken(pid).catch(() => undefined);
    this.tokens.set(pid, { at: now, token });
    return token;
  }

  private async readRecord(dir: string, name: string): Promise<HeldRecord | { unreadablePid: number } | null> {
    const parsed = parsePidFileName(name);
    if (parsed === null || !parsed.canonical) return null;
    const contents = await readFileLimited(path.join(dir, name), MAX_RECORD_BYTES);
    if (contents === null) return { unreadablePid: parsed.pid };
    let raw: unknown;
    try {
      raw = JSON.parse(contents);
    } catch {
      return { unreadablePid: parsed.pid };
    }
    const core = parseCoreRecord(raw);
    const sessionId = isSessionId(core.sessionId);
    if (sessionId === null) return null;
    const processRunning =
      this.opts.isProcessRunning(parsed.pid) &&
      (this.ownDomain === undefined || core.pidDomain === undefined || core.pidDomain === this.ownDomain);
    const bridgeSessionIdRaw =
      typeof (raw as Record<string, unknown>).bridgeSessionId === "string"
        ? ((raw as Record<string, unknown>).bridgeSessionId as string)
        : undefined;
    return {
      pid: parsed.pid,
      core: { ...core, sessionId },
      currentToken: processRunning ? await this.startToken(parsed.pid) : undefined,
      ...(bridgeSessionIdRaw !== undefined && { bridgeSessionId: ccrSessionIdToSessionId(bridgeSessionIdRaw) }),
    };
  }

  /** 本窗口 Claude 进程 pid → 启动 token（原始符号: ownProcessTokens @120374） */
  private ownProcessTokens(): Map<number, string | undefined> {
    const map = new Map<number, string | undefined>();
    for (const { pid, token } of this.opts.ownProcesses?.() ?? []) map.set(pid, token);
    return map;
  }

  private isOwnRecord(record: HeldRecord, ownTokens: Map<number, string | undefined>): boolean {
    return ownTokens.has(record.pid) && tokensOverlap(procStartTimeOf(record.core), ownTokens.get(record.pid));
  }

  private isLive(record: HeldRecord): boolean {
    return this.opts.isProcessRunning(record.pid) && !this.writerGone(record, record.currentToken);
  }

  private async isLiveNow(record: HeldRecord): Promise<boolean> {
    if (!this.opts.isProcessRunning(record.pid)) return false;
    const token = await this.opts.readProcessStartToken(record.pid).catch(() => undefined);
    return !this.writerGone(record, token);
  }

  /** 写入者是否已不是当年那个进程（原始符号: writerGone @120387） */
  private writerGone(record: HeldRecord, token: string | undefined): boolean {
    const procStart = procStartTimeOf(record.core);
    if (procStart !== undefined && token !== undefined) return procStart !== token;
    return startedAtIsSanity(record.core.startedAt, this.opts.bootTimeMs());
  }

  private inOwnDomain(record: HeldRecord): boolean {
    const { pidDomain } = record.core;
    return this.ownDomain === undefined || pidDomain === undefined || pidDomain === this.ownDomain;
  }

  private isElsewhere(record: HeldRecord, ownTokens: Map<number, string | undefined>): boolean {
    return !this.isOwnRecord(record, ownTokens) && this.inOwnDomain(record) && this.isLive(record);
  }

  /** 汇总当前活跃会话（原始符号: derive @120397） */
  private derive(): void {
    let ownTokens: Map<number, string | undefined>;
    try {
      ownTokens = this.ownProcessTokens();
    } catch (error) {
      this.opts.log?.(`live session registry: own pids unavailable (${String(error)})`);
      return;
    }
    const bySession = new Map<string, LiveSessionInfo>();
    for (const record of this.held) {
      const { core } = record;
      if (!this.isElsewhere(record, ownTokens)) continue;
      const info: LiveSessionInfo = {
        sessionId: core.sessionId,
        holder: holderOf(core),
        activity: activityOf(core),
        sameProject: this.projectDirs.has(normalizeProjectDir(core.cwd, this.opts.caseInsensitivePaths)),
      };
      const existing = bySession.get(core.sessionId);
      if (existing === undefined) bySession.set(core.sessionId, info);
      else if (ACTIVITY_RANK[info.activity] > ACTIVITY_RANK[existing.activity]) {
        bySession.set(core.sessionId, { ...info, sameProject: info.sameProject || existing.sameProject });
      } else if (info.sameProject && !existing.sameProject) {
        bySession.set(core.sessionId, { ...existing, sameProject: true });
      }
    }
    const sorted = [...bySession.values()].sort((a, b) => (a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
    if (sorted.length > 0) this.startLivenessTick();
    else this.stopLivenessTick();
    const key = JSON.stringify(sorted);
    if (key === this.currentKey) return;
    this.currentKey = key;
    this.current = sorted;
    try {
      this.opts.onChange(sorted);
    } catch (error) {
      this.opts.log?.(`live session registry: onChange failed (${String(error)})`);
    }
  }

  private startLivenessTick(): void {
    if (this.livenessTimer !== undefined || this.disposed) return;
    this.livenessTimer = setInterval(() => this.derive(), this.opts.livenessTickMs);
    this.livenessTimer.unref?.();
  }

  private stopLivenessTick(): void {
    if (this.livenessTimer !== undefined) {
      clearInterval(this.livenessTimer);
      this.livenessTimer = undefined;
    }
  }
}
