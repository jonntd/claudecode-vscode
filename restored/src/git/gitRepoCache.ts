/**
 * gitRepoCache —— git 仓库定位/缓存/refs 读取层（原始模块 `_L` / `W6` / `Dke` /
 * `$6` / `_S` 的 git 部分）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [28919-28937]  Tke（git 读守卫单例类）+ `$6` init（F6 = lt(...)）
 *   - [28938-28984]  Ike（packed-refs 二分查找）+ Dke init
 *   - [28985-29012]  Lke（repo 缓存类：root/remote/monorepo/worktree/… 全部 Map）
 *   - [29013-29020]  Nke（cachedCompute）+ Ng（cache accessor）
 *   - [29021-29024]  _L init（gL/d5t 哨兵 Symbol、p5t = lt(Lke)）
 *   - [29025-29051]  SL（getGitDir）+ h5t（locateGitDir：.git 文件 gitdir: 解析）
 *   - [29052-29254]  H6/hS/eA/g5t/_u/_5t/Jx/Mke/j6/Mg/z6 路径行走器 +
 *                    Uke/Qx/Fke/EL/E5t/bL/vL/G6/$ke refs 读取
 *   - [29255-29653]  jke（GitHeadWatcher：HEAD/config/branch ref 监视 + 缓存 +
 *                    丢失检测重试）+ k5t accessor + B6/tA 小助手 + W6 init 常量
 *   - [29654-29697]  Gke/R5t/K6（findGitRoot 及缓存）+ Ug/P5t（git.exe 探测）+
 *                    _S init（O5t = ["mingw64","ucrt64"]、F7r = Zc）
 *   - [29844-29937]  【vendor 跳过】lodash 内部（c3t/S0e/d3t/v0e/g3t/x0e/y3t/
 *                    k0e/b3t/O0e/E3t/I0e/v3t/o9）—— 非 git 层，未还原
 *   - [29939-29969]  N0e（limitConcurrency 信号量）+ i9（defaultHostEnv）+
 *                    xL（realpathRootForEnv）+ AL init —— anchor 层公共依赖，
 *                    随 anchorFs 文件还原；此处不重复
 *
 * 依赖注入说明：
 *   - `so`（pathIsUnsafeAgainstBase @413-424）属 `Ln` 模块（已还原于
 *     src/core/pathSafety.ts 的谓词族），此处按同体重建，谓词 import 自
 *     pathSafety/safeFs；darwin 隐藏挂载祖先探测（Jre @426+，跨模块）以
 *     macOsHiddenMountAncestryUnsafe 注入点呈现，默认 false（[还原省略]）。
 *   - `Lx`（readSmallFile @28294+，含嗅探/尾部读等分支）不在本区间：以
 *     readSmallTextFile 注入点呈现，默认实现为 nofollow 打开 + 尺寸上限读取
 *     （[还原省略] 尾部读/句柄路径校验分支——本区间调用方只用 sniffEncoding/
 *     withBytes 语义）。
 *   - `uc`/`hg`（git 子进程执行层 @24843-24890）、`yr`（subprocess env 构建
 *     @24444+）、`FC`（PATH 查找）、`wd`（cleanup 注册）、`pie`（滚动空闲等待）
 *     均为外部模块：以 GitExecLayer 注入点呈现，默认 node 直连/直译
 *     （[还原省略] 进程组/管道管理）。
 *   - `Ki`（lru-cache 类 @8901+）以本地 LruCache 同语义重建（get/set/clear/has，
 *     max + ttl）；`lt`（per-key 惰性）import 自 ./commandDenyPatterns。
 *   - `Hn().host`（host 身份键）、`fb`（remote-control 激活判定）、`Ah`/`XC`
 *     （project root / cwd）、`jn`（diskless，src/core/launchOptions.ts 的
 *     isDisklessBackendActive）以 HostHooks 注入。
 *   - `we`/`to`/`Xd` 日志（bundle [8089]/[17054]/[27356]）以 LogSink 注入。
 *
 * 原始压缩符号 → 新命名对照表：
 *   gL  → GIT_ROOT_NEGATIVE（Symbol "git-repo-negative-result"）
 *   d5t → GIT_ROOT_UNREADABLE（Symbol "git-repo-unreadable-result"）
 *   p5t → repoCacheSingleton（lt → RepoCache）     Ng   → getRepoCache
 *   gS  → MAX_SMALL_FILE（65536）   Hke → INVALID_HEAD_REF（"refs/heads/.invalid"）
 *   v5t → GIT_REF_TIMEOUT（5000）   w5t → RETRIES_AFTER_NO_ANSWER（3）
 *   yL  → WATCH_POLL_MS（1000）     C5t → HEAD_SAFETY_POLL_MS（60000）
 *   x5t → HEAD_SETTLE_MS（200）     A5t → FILE_CHECK_TIMEOUT_MS（100）
 *   zke → RESERVED_SCALE（1e6，仅声明）
 *   y5t → PATH_SPLIT_RE   b5t → TRAILING_SEP_RE   Bke → ABSOLUTE_PATH_RE
 *   S5t → ROOT_PREFIX_RE
 *   Ike → findRefInPackedRefs  kke → PACKED_REFS_CHUNK（65536）
 *   a5t → PACKED_REFS_BACKTRACK（4096）  Lg → LF_BYTE（10）
 *   l5t → SPACE_BYTE（32）  Rke → CARET_BYTE（94）  c5t → HASH_BYTE（35）
 *   u5t → HEX_SHA_RE  Oke/Pke → fsPromises/path
 *   Lke → RepoCache  Nke → cachedCompute  Tke → GitReadGuards
 *   F6 → gitReadGuardsSingleton（$6）  bL → isGitReadBlocked
 *   SL → getGitDir  h5t → locateGitDir
 *   H6 → kindOfPath  hS → readlinkUtf8  eA → entryIsUnsafeKind
 *   g5t → isPathInsideLexical  _u → pathUnusableAgainstBase  _5t → linkTextEscapesDir
 *   Jx → walkPathComponents  Mke → cachedLookup  j6 → pathEscapesBase
 *   Mg → pathEscapesBaseViaLinks  z6 → isFullSha
 *   Uke → readHeadState  Qx → resolveRefSha  Fke → readRefLooseOrPacked
 *   EL → readCommonDir  E5t → symbolicRefTargetUnderPrefix
 *   vL → isReftableHead  G6 → runAnchoredGit  $ke → fileIdentityKey
 *   jke → GitHeadWatcher  k5t → getGitHeadWatcher  T5t → gitHeadWatcherSingleton
 *   B6 → realpathOrNull  tA → readSmallFileSync
 *   Gke → probeGitPath  R5t → findGitRoot  K6 → getCachedGitRoot
 *   Ug → getGitExecutable  P5t → probeGitBehindLauncher
 *   O5t → GIT_MINGW_DIRS（["mingw64","ucrt64"]）  F7r → perRootMemoSingleton（Zc）
 *   li/ps/jt → fs/fsPromises/path
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 哨兵 Symbol 描述串："git-repo-negative-result"/"git-repo-unreadable-result"
 *   - 常量：refs/heads/.invalid、["mingw64","ucrt64"]、各毫秒值
 *   - 遥测事件名：find_git_root_started/find_git_root_completed（字段
 *     duration_ms/stat_count/found）；jke 无遥测事件但日志经由注入点
 *   - jke 缓存键："defaultBranchIfKnown"、"repo:<cwd>"
 *   - P5t 日志/版本判定：git version >= 2.26（\.windows\.N 补丁版）
 */

import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as nodeOs from "os";
import * as pathMod from "path";

import {
  findNfsMountPrefix,
  getErrorCodeFromUnknown,
  isMacOsHiddenMountPath,
  isNfsMountPath,
  isUncPathUnsafeAgainst,
  isUnsafePath,
  normalizeNfcOnDarwin,
} from "../core/pathSafety";
import { isNetworkMountCached } from "../core/safeFs";
import { PerKeyLazy } from "./commandDenyPatterns";
import { RobustFileWatcher, watchFileReportingErrors, usesConfigWatchEvents } from "./robustFileWatcher";

// ============================================================================
// 依赖注入面
// ============================================================================

/** `we`/`to` 日志注入面。 */
export interface GitLogSink {
  logDebug(message: string, options?: { level?: string }): void;
  logError(error: unknown): void;
  logTelemetryEvent(level: string, event: string, fields?: Record<string, unknown>): void;
}

const defaultGitLogSink: GitLogSink = {
  logDebug() {},
  logError() {},
  logTelemetryEvent() {},
};

export let gitLog: GitLogSink = defaultGitLogSink;
export function setGitLogSink(sink: GitLogSink): void {
  gitLog = sink;
}

/** `so`（@413-424）消费的 darwin 隐藏挂载祖先探测（`Jre`，跨模块）注入点。 */
export let macOsHiddenMountAncestryUnsafe: (pathText: string, against: string) => boolean = () => false;
export function setMacOsHiddenMountAncestryProbe(probe: (pathText: string, against: string) => boolean): void {
  macOsHiddenMountAncestryUnsafe = probe;
}

/** `Lx`（readSmallFile，@28294+）注入面：仅本区间消费的语义。 */
export type SmallFileRead = { content: string; truncated: boolean } | null;
export let readSmallTextFile: (file: string, maxSize: number) => Promise<SmallFileRead> = async (file, maxSize) => {
  try {
    let noFollow = process.platform === "win32" ? 0 : fsSync.constants.O_NOFOLLOW;
    let handle = await fsPromises.open(file, fsSync.constants.O_RDONLY | noFollow);
    try {
      let stat = await handle.stat();
      if (!stat.isFile()) return null;
      if (stat.size > maxSize) return { content: "", truncated: true };
      let buffer = Buffer.alloc(stat.size);
      let read = 0;
      while (read < buffer.length) {
        let { bytesRead } = await handle.read(buffer, read, buffer.length - read, read);
        if (bytesRead === 0) break;
        read += bytesRead;
      }
      return { content: buffer.toString("utf-8", 0, read), truncated: false };
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
};
export function setSmallFileReader(reader: (file: string, maxSize: number) => Promise<SmallFileRead>): void {
  readSmallTextFile = reader;
}

/** `uc`/`hg` git 子进程执行层注入面（结果含 exitCode 缺省 = 未运行/超时）。 */
export interface GitCommandResult {
  code: number;
  stdout: string;
  stderr?: string;
  exitCode?: number;
}
export interface GitRunOptions {
  cwd?: string;
  timeout?: number;
  env?: Record<string, string | undefined>;
  preserveOutputOnError?: boolean;
}
export let runGitCommand: (program: string, args: string[], options?: GitRunOptions) => Promise<GitCommandResult> = async (
  program,
  args,
  options,
) => {
  // [还原省略] 原始经 Uve/Nve 的进程组/管道/超时管理（bundle @24843-24890，本区间外）；
  // 默认实现用 child_process 直连，保留 code/stdout 语义与 timeout。
  let { execFile } = await import("child_process");
  let timeoutMs = options?.timeout ?? 10000;
  return await new Promise<GitCommandResult>((resolve) => {
    let child = execFile(
      program,
      args,
      { cwd: options?.cwd, timeout: timeoutMs, env: options?.env as NodeJS.ProcessEnv | undefined },
      (error, stdout, stderr) => {
        if (error != null && (error as NodeJS.ErrnoException).code === undefined && stdout === "") {
          resolve({ code: 127, stdout: "", stderr: String(stderr ?? ""), exitCode: undefined });
          return;
        }
        let code = typeof (error as { code?: unknown } | null)?.code === "number" ? ((error as unknown as { code: number }).code) : 0;
        resolve({ code, stdout: String(stdout ?? ""), stderr: String(stderr ?? ""), exitCode: code });
      },
    );
    child.on("error", () => {});
  });
};
export function setGitCommandRunner(runner: (program: string, args: string[], options?: GitRunOptions) => Promise<GitCommandResult>): void {
  runGitCommand = runner;
}

/** `yr(void 0, { repository })` subprocess env 构建注入点（@24444+，外部模块）。 */
export let buildGitSubprocessEnv: (extra: { repository: { gitDir: string; commonDir: string; workTree: string | null } }) => Record<string, string | undefined> = () => ({ ...process.env });
export function setGitSubprocessEnvBuilder(builder: (extra: { repository: { gitDir: string; commonDir: string; workTree: string | null } }) => Record<string, string | undefined>): void {
  buildGitSubprocessEnv = builder;
}

/** `FC`（PATH 可执行查找）注入点；默认 which 语义的 PATH 扫描。 */
export let findExecutableOnPath: (name: string) => string | null = (name) => {
  let dirs = (process.env.PATH ?? "").split(pathMod.delimiter).filter(Boolean);
  for (let dir of dirs) {
    let candidate = pathMod.join(dir, name);
    try {
      fsSync.accessSync(candidate, fsSync.constants.X_OK);
      return candidate;
    } catch {
      // 继续查找
    }
  }
  return null;
};
export function setExecutableFinder(finder: (name: string) => string | null): void {
  findExecutableOnPath = finder;
}

/** `wd`（cleanup 注册，@5487-5488）注入点。 */
export let registerCleanup: (fn: () => void | Promise<void>) => () => void = (fn) => {
  void fn;
  return () => {};
};
export function setCleanupRegistrar(registrar: (fn: () => void | Promise<void>) => () => void): void {
  registerCleanup = registrar;
}

/** `pie`（滚动空闲等待，@5338-5339）注入点。 */
export let waitForUserPresenceIdle: () => Promise<void> = async () => {};
export function setUserPresenceIdleWaiter(waiter: () => Promise<void>): void {
  waitForUserPresenceIdle = waiter;
}

/** host 钩子注入面：Hn().host 键、fb/Ah/XC/jn。 */
export interface GitHostHooks {
  getHostKey(): object;
  isRemoteControlActive(): boolean;
  getProjectRoot(): string | null;
  getCurrentCwd(): string | null;
  isDiskless(): boolean;
}

const hostKeyToken: object = { gitHostKey: true };
const defaultGitHostHooks: GitHostHooks = {
  getHostKey: () => hostKeyToken,
  // [还原省略] `fb`（@22736-22737：hie() || xFt() !== null，remote-control/会话判定，本区间外）
  isRemoteControlActive: () => false,
  // [还原省略] `Ah`（project root，@5331-5333）与 `XC`（cwd，@22749-22751），本区间外
  getProjectRoot: () => null,
  getCurrentCwd: () => {
    try {
      return process.cwd();
    } catch {
      return null;
    }
  },
  // `jn`（@5340-5342）→ src/core/launchOptions.ts 的 diskless 判定（1:1 还原处）
  isDiskless: () => false,
};

export let gitHostHooks: GitHostHooks = defaultGitHostHooks;
export function setGitHostHooks(hooks: Partial<GitHostHooks>): void {
  gitHostHooks = { ...defaultGitHostHooks, ...hooks };
}

// ============================================================================
// 通用小助手同体副本（Vp @830-833、Ls @856-860、sn @862-881、Xn @292-297）
// ============================================================================

/** `Vp`（@830-833）：ino 是否为占位/伪值（0、-1、2^64-1、2^64）。 */
function isFakeIno(ino: bigint | number): boolean {
  let value = BigInt(ino);
  return value === 0n || value === -1n || value === 0xffffffffffffffffn || value === 1n << 64n;
}

/** `Ls`（@856-860）：合法 git ref 名判定。 */
function isValidRefName(name: string): boolean {
  if (!name || name.startsWith("-") || name.startsWith("/")) return false;
  if (name.includes("..")) return false;
  if (name.split("/").some((segment) => segment === "." || segment === "")) return false;
  return /^[a-zA-Z0-9/._+@-]+$/.test(name);
}

/** `sn`（@862-881）：监听器集合信号（emit 异常聚合抛出）。 */
function createSignal(): {
  subscribe(listener: (...args: unknown[]) => void): () => void;
  emit(...args: unknown[]): void;
  clear(): void;
} {
  let listeners = new Set<(...args: unknown[]) => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(...args) {
      let firstError: unknown[] | undefined;
      for (let listener of listeners) {
        try {
          listener(...args);
        } catch (error) {
          (firstError ??= []).push(error);
        }
      }
      if (firstError) throw firstError.length === 1 ? firstError[0] : new AggregateError(firstError, "Signal listener(s) threw");
    },
    clear() {
      listeners.clear();
    },
  };
}

/** `Xn`（@292-297）：promise 与超时的竞速（超时 resolve undefined）。 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let cancel: () => void = () => {};
  let timeout = new Promise<undefined>((resolve) => {
    let timer = setTimeout(() => resolve(undefined), ms);
    cancel = () => clearTimeout(timer);
  });
  return Promise.race([promise, timeout]).finally(cancel) as Promise<T | undefined>;
}

// ============================================================================
// `Ki`（lru-cache）最小同语义重建（原类 @8901+，vendor 体）
// ============================================================================

/** `Ki` 用面的最小 LRU（max + ttl，get 刷新使用序）。 */
class LruCache<V> {
  private readonly max: number;
  private readonly ttl: number | undefined;
  private readonly entries = new Map<string, { value: V; storedAt: number }>();

  constructor(options: { max: number; ttl?: number }) {
    this.max = options.max;
    this.ttl = options.ttl;
  }

  get(key: string): V | undefined {
    let entry = this.entries.get(key);
    if (entry === void 0) return void 0;
    if (this.ttl !== void 0 && Date.now() - entry.storedAt > this.ttl) {
      this.entries.delete(key);
      return void 0;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  has(key: string): boolean {
    return this.get(key) !== void 0 || (this.entries.has(key) && this.ttl === void 0);
  }

  set(key: string, value: V): void {
    if (this.entries.size >= this.max && !this.entries.has(key)) {
      let oldest = this.entries.keys().next().value;
      if (oldest !== void 0) this.entries.delete(oldest);
    }
    this.entries.set(key, { value, storedAt: Date.now() });
  }

  clear(): void {
    this.entries.clear();
  }
}

// ============================================================================
// `Zc`（per-root 惰性 memo，@3629-3642）同体副本
// ============================================================================

/** `Zc`（@3629-3642）：按 `.root` 对象键惰性 memo（peek/of/drop）。 */
class PerRootLazy<T> {
  private readonly factory: () => T;
  private readonly instances = new WeakMap<object, T>();

  constructor(factory: () => T) {
    this.factory = factory;
  }

  peek(root: { root: object }): T | undefined {
    return this.instances.get(root.root);
  }

  of(root: { root: object }): T {
    let existing = this.instances.get(root.root);
    if (existing !== void 0) return existing;
    let created = this.factory();
    this.instances.set(root.root, created);
    return created;
  }

  drop(root: { root: object }): void {
    this.instances.delete(root.root);
  }
}

// ============================================================================
// 平台路径正则与常量（W6 init @29655-29692）
// ============================================================================

/** `gS`：小文件读取上限（65536）。 */
export const MAX_SMALL_FILE = 65536;
/** `Hke`：reftable 仓库的无效 HEAD 符号引用名。 */
export const INVALID_HEAD_REF = "refs/heads/.invalid";
/** `v5t`：anchored git 命令超时（毫秒）。 */
export const GIT_REF_TIMEOUT = 5000;
/** `w5t`：无答案读取的重试次数。 */
export const RETRIES_AFTER_NO_ANSWER = 3;
/** `yL`：config/HEAD 轮询间隔（毫秒）。 */
export const WATCH_POLL_MS = 1000;
/** `C5t`：HEAD 安全轮询间隔（毫秒）。 */
export const HEAD_SAFETY_POLL_MS = 60000;
/** `x5t`：HEAD settle 去抖（毫秒）。 */
export const HEAD_SETTLE_MS = 200;
/** `A5t`：文件检查超时（毫秒）。 */
export const FILE_CHECK_TIMEOUT_MS = 100;
/** `zke`：保留常量（1e6，本区间内仅声明）。 */
export const RESERVED_SCALE = 1e6;

/** `y5t`/`b5t`/`Bke`/`S5t`：平台化路径切分/结尾/绝对/根前缀正则。 */
const PATH_SPLIT_RE = process.platform === "win32" ? /[/\\]+/ : /\/+/;
const TRAILING_SEP_RE = process.platform === "win32" ? /[\\/]$/ : /\/$/;
const ABSOLUTE_PATH_RE = process.platform === "win32" ? /^(?:[/\\]|[A-Za-z]:[/\\])/ : /^\//;
const ROOT_PREFIX_RE =
  process.platform === "win32"
    ? /^(?:[/\\]{2}[^/\\]+[/\\][^/\\]+[/\\]?|[A-Za-z]:[/\\]|[/\\])/
    : /^\//;

// ============================================================================
// `so`（pathIsUnsafeAgainstBase @413-424）同体重建
// ============================================================================

/** `qp`（@525-537）：单段 "net" 根（/net）。 */
function isNetRootPath(pathText: string): boolean {
  if (!pathText.startsWith("/")) return false;
  let segments: string[] = [];
  for (let segment of pathText.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments.length === 1 && segments[0].toLowerCase() === "net";
}

/** `so`（@413-424）：路径相对基准是否不安全（UNC/NFS/隐藏挂载/设备段）。 */
function pathIsUnsafeAgainstBase(pathText: string, base: string): boolean {
  let resolved = pathMod.resolve(base, pathText);
  if (isUncPathUnsafeAgainst(pathText, base) || isUncPathUnsafeAgainst(resolved, base)) return true;
  let baseNfsRoot = findNfsMountPrefix(base);
  for (let candidate of [pathText, resolved]) {
    if (isNfsMountPath(candidate)) {
      let candidateRoot = findNfsMountPrefix(candidate);
      if (candidateRoot === null || candidateRoot !== baseNfsRoot) return true;
    }
    if (isNetworkMountCached(candidate) || isNetRootPath(candidate) || isMacOsHiddenMountPath(candidate) || macOsHiddenMountAncestryUnsafe(candidate, base))
      return true;
  }
  return false;
}

// `Sh`（@383-397）= src/core/pathSafety.ts 导出的 findNfsMountPrefix（顶部 import 复用）

// ============================================================================
// Tke / $6（@28919-28937）：git 读守卫
// ============================================================================

/** `Tke`（@28919-28931）：git 读操作守卫（trust probe 未就绪即阻断）。 */
export class GitReadGuards {
  guards: { trustProbe(): boolean } | null = null;

  /** `setGuards`（@28921-28923） */
  setGuards(guards: { trustProbe(): boolean }): void {
    this.guards = guards;
  }

  /** `blocked`（@28924-28931）：无守卫或探针抛错/为假都视为阻断。 */
  blocked(): boolean {
    if (!this.guards) return true;
    try {
      return !this.guards.trustProbe();
    } catch {
      return true;
    }
  }
}

/** `F6`（@28934-28934）：按 host 惰性的 GitReadGuards 单例。 */
export const gitReadGuardsSingleton = new PerKeyLazy<GitReadGuards>(() => new GitReadGuards());

/** `bL`（@29324-29324）：当前 host 的 git 读是否被守卫阻断。 */
function isGitReadBlocked(): boolean {
  return gitReadGuardsSingleton.of(gitHostHooks.getHostKey()).blocked();
}

// ============================================================================
// Ike / Dke（@28938-28984）：packed-refs 二分查找
// ============================================================================

/** `kke`：packed-refs 读块大小（65536）。 */
const PACKED_REFS_CHUNK = 65536;
/** `a5t`：向前回溯窗口（4096）。 */
const PACKED_REFS_BACKTRACK = 4096;
/** `Lg`/`l5t`/`Rke`/`c5t`：LF/空格/^/# 字节。 */
const LF_BYTE = 10;
const SPACE_BYTE = 32;
const CARET_BYTE = 94;
const HASH_BYTE = 35;
/** `u5t`：SHA 十六进制校验。 */
const HEX_SHA_RE = /^[0-9a-f]+$/;

/**
 * `Ike`（@28938-28981）：在 packed-refs 中按 SHA 二分查找 ref 名。
 * 返回 ref 名（hex 校验通过）或 null；任何 IO 错误返回 null。
 */
async function findRefInPackedRefs(gitDir: string, refName: string): Promise<string | null> {
  let target = Buffer.from(refName, "utf-8");
  let targetLength = target.length;
  let chunk = Buffer.allocUnsafe(PACKED_REFS_CHUNK + 1);
  let handle: fsPromises.FileHandle | undefined;
  let low = 0;
  let high = 0;
  let readLength = 0;
  let readAt = 0;
  let bytesRead = 0;
  let offsetInBuffer = 0;
  let lineStart = 0;
  let mode = 0;
  let compareAt = 0;
  let compareResult = 0;
  let foundSha: string | undefined;
  try {
    handle = await fsPromises.open(pathMod.join(gitDir, "packed-refs"), "r");
    let size = (await handle.stat()).size;
    low = size;
    while (readAt < low) {
      let mid = readAt + Math.floor((low - readAt) / 2);
      let windowStart = Math.max(readAt, mid - PACKED_REFS_BACKTRACK);
      bytesRead = (await handle.read(chunk, 0, Math.min(PACKED_REFS_CHUNK, size - windowStart), windowStart)).bytesRead;
      offsetInBuffer = mid - windowStart;
      if (offsetInBuffer >= bytesRead) return null;
      chunk[bytesRead] = LF_BYTE;
      lineStart = offsetInBuffer > 0 ? chunk.lastIndexOf(LF_BYTE, offsetInBuffer - 1) + 1 : 0;
      if (lineStart > 1 && chunk[lineStart] === CARET_BYTE) lineStart = chunk.lastIndexOf(LF_BYTE, lineStart - 2) + 1;
      if (chunk[lineStart] === HASH_BYTE) {
        let hashEnd = chunk.indexOf(LF_BYTE, lineStart);
        readAt = windowStart + (hashEnd < 0 || hashEnd >= bytesRead ? bytesRead : hashEnd + 1);
        continue;
      }
      if (mode === 0) mode = lineStart + 40 < bytesRead && chunk[lineStart + 40] === SPACE_BYTE ? 40 : 64;
      compareAt = lineStart + mode + 1;
      if (compareAt >= bytesRead) return null;
      compareResult = chunk.compare(target, 0, targetLength, compareAt, Math.min(compareAt + targetLength, bytesRead));
      if (compareResult === 0) {
        if (compareAt + targetLength < bytesRead && chunk[compareAt + targetLength] !== LF_BYTE) {
          low = windowStart + lineStart;
          continue;
        }
        foundSha = chunk.toString("ascii", lineStart, lineStart + mode);
        return HEX_SHA_RE.test(foundSha) ? foundSha : null;
      }
      if (compareResult < 0) {
        let nextLineEnd = chunk.indexOf(LF_BYTE, offsetInBuffer);
        if (nextLineEnd < 0 || nextLineEnd >= bytesRead) nextLineEnd = bytesRead - 1;
        if (nextLineEnd + 1 < bytesRead && chunk[nextLineEnd + 1] === CARET_BYTE) {
          nextLineEnd = chunk.indexOf(LF_BYTE, nextLineEnd + 1);
          if (nextLineEnd < 0 || nextLineEnd >= bytesRead) nextLineEnd = bytesRead - 1;
        }
        readAt = windowStart + nextLineEnd + 1;
      } else {
        low = windowStart + lineStart;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    await handle?.close();
  }
}

// ============================================================================
// Lke / Nke / Ng / _L init（@28985-29024）
// ============================================================================

/** `Lke`（@28985-29012）：repo 查询缓存（root/remote/monorepo/worktree/…）。 */
export class RepoCache {
  rootByPath = new LruCache<string | typeof GIT_ROOT_NEGATIVE | typeof GIT_ROOT_UNREADABLE>({ max: 50 });
  canonicalRootByRoot = new LruCache<unknown>({ max: 50 });
  remoteSlugByRoot = new LruCache<unknown>({ max: 50 });
  monorepoRuledOutByRoot = new LruCache<unknown>({ max: 50 });
  monorepoVerdictByDir = new LruCache<unknown>({ max: 50 });
  gitDirByCwd = new Map<string, string | null>();
  linkedFromRootByPin = new LruCache<unknown>({ max: 64 });
  hostWorktreeReport: unknown = void 0;
  lastRemoteHash: unknown = void 0;
  markersByRoot = new LruCache<unknown>({ max: 50 });
  repositoryByCwd = new Map<string, unknown>();
  remoteHostByCwd = new Map<string, unknown>();
  repoClassByCanonicalRoot = new Map<string, unknown>();
  linguistGeneratedByPath = new Map<string, unknown>();
  wcRootByPath = new LruCache<unknown>({ max: 50 });
  wcTrunkByRoot = new Map<string, unknown>();
  wcWorktreesByRoot = new LruCache<unknown>({ max: 50, ttl: 60000 });
  wcRemoteHashByRoot = new LruCache<unknown>({ max: 50 });
  wcHeadByRoot = new Map<string, unknown>();
  sessionRepoNameByCwd = new LruCache<unknown>({ max: 50 });
  diffCheckoutIsRepo = new Map<string, unknown>();
  gitExecutable: string | null = null;
  gitBehindLauncher: { launcher: string; program: string } | null = null;
  gitLauncherProbe: Promise<void> | null = null;
  reportedHookInstallSkips = new Set<string>();

  /** `clear`（@28999-29011）：全部缓存/位/探针复位。 */
  clear(): void {
    this.rootByPath.clear();
    this.canonicalRootByRoot.clear();
    this.remoteSlugByRoot.clear();
    this.monorepoRuledOutByRoot.clear();
    this.monorepoVerdictByDir.clear();
    this.gitDirByCwd.clear();
    this.linkedFromRootByPin.clear();
    this.hostWorktreeReport = void 0;
    this.lastRemoteHash = void 0;
    this.markersByRoot.clear();
    this.repositoryByCwd.clear();
    this.remoteHostByCwd.clear();
    this.repoClassByCanonicalRoot.clear();
    this.linguistGeneratedByPath.clear();
    this.wcRootByPath.clear();
    this.wcTrunkByRoot.clear();
    this.wcWorktreesByRoot.clear();
    this.wcRemoteHashByRoot.clear();
    this.wcHeadByRoot.clear();
    this.sessionRepoNameByCwd.clear();
    this.diffCheckoutIsRepo.clear();
    this.gitExecutable = null;
    this.gitBehindLauncher = null;
    this.gitLauncherProbe = null;
    this.reportedHookInstallSkips.clear();
  }
}

/** `Nke`（@29013-29017）：Map 缓存的 get-or-compute（get/set 最小面）。 */
function cachedCompute<K, V>(cache: { get(key: K): V | undefined; set(key: K, value: V): void }, key: K, compute: (key: K) => V): V {
  let existing = cache.get(key);
  if (existing !== void 0) return existing;
  let value = compute(key);
  cache.set(key, value);
  return value;
}

/** `gL`/`d5t`：git root 查找的负结果哨兵。 */
export const GIT_ROOT_NEGATIVE = Symbol("git-repo-negative-result");
export const GIT_ROOT_UNREADABLE = Symbol("git-repo-unreadable-result");

/** `p5t`（@29023）：按 host 惰性的 RepoCache 单例。 */
const repoCacheSingleton = new PerKeyLazy<RepoCache>(() => new RepoCache());

/** `Ng`（@29019-29019）：取当前 host 的 RepoCache。 */
export function getRepoCache(): RepoCache {
  return repoCacheSingleton.of(gitHostHooks.getHostKey());
}

// ============================================================================
// SL / h5t（@29025-29051）：gitDir 定位
// ============================================================================

/** `SL`（@29025-29031）：cwd → .git 目录（缓存于 RepoCache.gitDirByCwd）。 */
export async function getGitDir(cwd?: string | null): Promise<string | null> {
  let base = cwd ?? (gitHostHooks.isRemoteControlActive() ? gitHostHooks.getProjectRoot() : gitHostHooks.getCurrentCwd());
  if (base === null) return null;
  let resolved = pathMod.resolve(base);
  let cached = getRepoCache().gitDirByCwd.get(resolved);
  if (cached !== void 0) return cached;
  return locateGitDir(resolved, getCachedGitRoot(resolved));
}

/** `h5t`（@29033-29051）：解析 cwd 的 gitDir（.git 文件的 gitdir: 指针）。 */
async function locateGitDir(cwd: string, root: string | null): Promise<string | null> {
  let cache = getRepoCache().gitDirByCwd;
  if (!root) {
    cache.set(cwd, null);
    return null;
  }
  let gitPath = pathMod.join(root, ".git");
  try {
    if ((await fsPromises.stat(gitPath)).isFile()) {
      let small = await readSmallTextFile(gitPath, MAX_SMALL_FILE);
      if (small === null || small.truncated) {
        cache.set(cwd, null);
        return null;
      }
      let content = small.content.trim();
      if (content.startsWith("gitdir:")) {
        let gitDirText = content.slice(7).trim();
        if (pathIsUnsafeAgainstBase(gitDirText, root)) {
          cache.set(cwd, null);
          return null;
        }
        let resolvedGitDir = pathMod.resolve(root, gitDirText);
        if (pathEscapesBase(gitDirText, root)) {
          cache.set(cwd, null);
          return null;
        }
        cache.set(cwd, resolvedGitDir);
        return resolvedGitDir;
      }
    }
    cache.set(cwd, gitPath);
    return gitPath;
  } catch {
    cache.set(cwd, null);
    return null;
  }
}

// ============================================================================
// 路径行走器（H6/hS/eA/g5t/_u/_5t/Jx/Mke/j6/Mg @29052-29213）
// ============================================================================

/** `H6`（@29052-29062）：路径种类（symlink/file/dir/special/absent/other）。 */
function kindOfPath(pathText: string): "symlink" | "file" | "dir" | "special" | "absent" | "other" {
  try {
    let stat = fsSync.lstatSync(pathText);
    if (stat.isSymbolicLink()) return "symlink";
    return stat.isFile() ? "file" : stat.isDirectory() ? "dir" : "special";
  } catch (error) {
    let code = getErrorCodeFromUnknown(error);
    return code === "ENOENT" || code === "ENOTDIR" ? "absent" : "other";
  }
}

/** `hS`（@29064-29074）：读 symlink 文本（UTF-8 往返一致且不含 NUL 才有效）。 */
function readlinkUtf8(pathText: string): string | null {
  try {
    let raw = fsSync.readlinkSync(pathText, { encoding: "buffer" });
    let text = raw.toString("utf-8");
    if (text.includes("\x00") || !Buffer.from(text, "utf-8").equals(raw)) return null;
    return text;
  } catch {
    return null;
  }
}

/** `eA`（@29076-29080）：入口是否不可直接使用（不安全或 link/special/other）。 */
function entryIsUnsafeKind(pathText: string, base: string): boolean {
  if (!walkPathComponents(pathText, base)) return true;
  let kind = kindOfPath(pathText);
  return kind === "symlink" || kind === "special" || kind === "other";
}

/** `g5t`（@29081-29085）：词法包含判定。 */
function isPathInsideLexical(pathText: string, base: string): boolean {
  let relative = pathMod.relative(base, pathText);
  return !(relative === "" || relative.startsWith("..") || pathMod.isAbsolute(relative));
}

/** `_u`（@29087-29090）：路径不可用于读取（不在基内或不安全行走）。 */
function pathUnusableAgainstBase(pathText: string, base: string): boolean {
  if (!isPathInsideLexical(pathText, base)) return true;
  return !walkPathComponents(pathText, base);
}

/** `_5t`（@29091-29093）：link 文本相对所在目录是否出逃。 */
function linkTextEscapesDir(linkText: string, directory: string): boolean {
  return pathIsUnsafeAgainstBase(linkText, directory);
}

/** `Jx`（@29095-29136）：逐段安全行走（跟随 symlink，最多 hops 跳）。 */
function walkPathComponents(
  pathText: string,
  base: string,
  hops = 40,
  against: string = base,
  allowSpecial = false,
  trace?: { stoppedAt?: { path: string; kind: string }; missingTail?: number | null; throughLink?: boolean },
  tailLimit = Number.POSITIVE_INFINITY,
  caches?: { kinds?: Map<string, string>; linkTexts?: Map<string, string | null> },
): boolean {
  if (hops <= 0) return false;
  let rootMatch = ROOT_PREFIX_RE.exec(pathText);
  let current = rootMatch ? rootMatch[0] : "";
  let components = pathText.slice(current.length).split(PATH_SPLIT_RE);
  let tailBound = Math.min(tailLimit, components.length);
  for (let index = 0; index < components.length; index++) {
    let segment = components[index];
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      current = pathMod.dirname(current);
      if (trace && index >= components.length - tailBound) trace.missingTail = null;
      continue;
    }
    current = pathMod.join(current, segment);
    if (isUnsafePath(current, against) || isNetworkMountCached(current)) return false;
    let kind = caches ? cachedLookup(caches.kinds, current, kindOfPath) : kindOfPath(current);
    if (trace && trace.stoppedAt === void 0 && (kind === "absent" || kind === "other" || (kind === "special" && !allowSpecial)))
      trace.stoppedAt = { path: current, kind };
    if (kind === "other" || (kind === "special" && !allowSpecial)) return false;
    if (kind === "absent" && trace && trace.missingTail === void 0)
      trace.missingTail = index >= components.length - tailBound ? components.length - index : null;
    if (kind === "symlink") {
      if (trace) trace.throughLink = true;
      let linkText = caches ? cachedLookup(caches.linkTexts, current, readlinkUtf8) : readlinkUtf8(current);
      if (linkText === null) return false;
      if (linkTextEscapesDir(linkText, pathMod.dirname(current))) return false;
      let joined = ABSOLUTE_PATH_RE.test(linkText) ? linkText : pathMod.dirname(current) + pathMod.sep + linkText;
      let remaining = components.slice(index + 1).join(pathMod.sep);
      let next = remaining ? (TRAILING_SEP_RE.test(joined) ? joined + remaining : joined + pathMod.sep + remaining) : joined;
      return walkPathComponents(next, base, hops - 1, against, allowSpecial, trace, Math.min(tailBound, components.length - index - 1), caches);
    }
  }
  if (trace && trace.missingTail === void 0) trace.missingTail = 0;
  return true;
}

/** `Mke`（@29137-29141）：可选缓存的 get-or-compute（cache 缺省时直算）。 */
function cachedLookup<V>(cache: Map<string, V> | undefined, key: string, compute: (key: string) => V): V {
  if (cache === void 0) return compute(key);
  let existing = cache.get(key);
  if (existing === void 0 && !cache.has(key)) {
    existing = compute(key);
    cache.set(key, existing);
  }
  return existing as V;
}

/** `j6`（@29143-29158）：路径（或其 symlink 解析目标）是否出逃基。 */
function pathEscapesBase(
  pathText: string,
  base: string,
  against: string = base,
  allowSpecial = false,
  trace?: { throughLink?: boolean; missingTail?: number | null },
  caches?: { kinds?: Map<string, string>; linkTexts?: Map<string, string | null> },
): boolean {
  let literal = ABSOLUTE_PATH_RE.test(pathText) ? pathText : base + pathMod.sep + pathText;
  let resolved = pathMod.resolve(base, pathText);
  let resolvedTrace = resolved === literal ? trace : void 0;
  if (trace && !resolvedTrace) trace.throughLink = true;
  if (!walkPathComponents(literal, base, void 0 as unknown as number, against, allowSpecial, resolvedTrace, void 0, caches)) {
    if (trace) trace.missingTail = null;
    return true;
  }
  if (resolved === literal) return false;
  if (trace) trace.missingTail = null;
  return !walkPathComponents(resolved, base, void 0 as unknown as number, against, allowSpecial, void 0, void 0, caches);
}

/** `Mg`（@29160-29162）：pathEscapesBase 的默认参别名。 */
function pathEscapesBaseViaLinks(
  pathText: string,
  base: string,
  against: string = base,
): boolean {
  return pathEscapesBase(pathText, base, against);
}

/** `z6`（@29164-29166）：40/64 位十六进制全 SHA。 */
function isFullSha(text: string): boolean {
  return /^[0-9a-f]{40}$/.test(text) || /^[0-9a-f]{64}$/.test(text);
}

// ============================================================================
// refs 读取（Uke/Qx/Fke/EL/E5t/vL/G6/$ke @29168-29307）
// ============================================================================

/** `Uke`（@29168-29198）：读 HEAD 状态（branch / detached sha）。 */
async function readHeadState(gitDir: string): Promise<{ type: "branch"; name: string } | { type: "detached"; sha: string } | null> {
  try {
    if (pathUnusableAgainstBase(pathMod.join(gitDir, "HEAD"), gitDir)) return null;
    let headText = (await fsPromises.readFile(pathMod.join(gitDir, "HEAD"), "utf-8")).trim();
    if (headText.startsWith("ref:")) {
      let refName = headText.slice(4).trim();
      if (refName === INVALID_HEAD_REF) {
        let result = await runAnchoredGit(gitDir, ["symbolic-ref", "-q", "--no-recurse", "HEAD"]);
        if (result?.exitCode === 1) {
          let sha = await resolveRefSha(gitDir, "HEAD");
          return sha ? { type: "detached", sha } : null;
        }
        if (result === null || result.code !== 0) return null;
        refName = result.stdout.trim();
      }
      if (refName.startsWith("refs/heads/")) {
        let branch = refName.slice(11);
        if (!isValidRefName(branch)) return null;
        return { type: "branch", name: branch };
      }
      if (!isValidRefName(refName)) return null;
      let sha = await resolveRefSha(gitDir, refName);
      return sha ? { type: "detached", sha } : { type: "detached", sha: "" };
    }
    if (!isFullSha(headText)) return null;
    return { type: "detached", sha: headText };
  } catch {
    return null;
  }
}

/** `Qx`（@29200-29214）：解析 ref 名到 SHA（reftable 走 git，否则文件/packed）。 */
async function resolveRefSha(gitDir: string, refName: string, hops = 5): Promise<string | null> {
  if (hops <= 0) return null;
  if (await isReftableHead(gitDir)) {
    if (refName !== "HEAD" && (!refName.startsWith("refs/") || !isValidRefName(refName))) return null;
    let result = await runAnchoredGit(gitDir, ["show-ref", "--verify", "--hash", "--end-of-options", refName]);
    let sha = result?.code === 0 ? result.stdout.trim() : null;
    return sha !== null && isFullSha(sha) ? sha : null;
  }
  let direct = await readRefLooseOrPacked(gitDir, refName, hops);
  if (direct) return direct;
  let commonDir = await readCommonDir(gitDir);
  if (commonDir && commonDir !== gitDir) return readRefLooseOrPacked(commonDir, refName, hops);
  return null;
}

/** `Fke`（@29216-29234）：读松散 ref 文件，失败回退 packed-refs。 */
async function readRefLooseOrPacked(gitDir: string, refName: string, hops: number): Promise<string | null> {
  try {
    if (pathUnusableAgainstBase(pathMod.join(gitDir, refName), gitDir)) return null;
    let refText = (await fsPromises.readFile(pathMod.join(gitDir, refName), "utf-8")).trim();
    if (refText.startsWith("ref:")) {
      let target = refText.slice(4).trim();
      if (!isValidRefName(target)) return null;
      return resolveRefSha(gitDir, target, hops - 1);
    }
    if (!isFullSha(refText)) return null;
    return refText;
  } catch {}
  if (pathUnusableAgainstBase(pathMod.join(gitDir, "packed-refs"), gitDir)) return null;
  return findRefInPackedRefs(gitDir, refName);
}

/** `EL`（@29236-29252）：读 commondir（worktree 场景的公共 gitDir）。 */
async function readCommonDir(gitDir: string): Promise<string | null> {
  try {
    if (entryIsUnsafeKind(pathMod.join(gitDir, "commondir"), gitDir)) return null;
    let small = await readSmallTextFile(pathMod.join(gitDir, "commondir"), MAX_SMALL_FILE);
    if (small === null || small.truncated) return null;
    let content = small.content.trim();
    if (pathIsUnsafeAgainstBase(content, gitDir)) return null;
    if (pathEscapesBase(content, gitDir)) return null;
    return pathMod.resolve(gitDir, content);
  } catch {
    return null;
  }
}

/** `E5t`（@29254-29275）：符号 ref 指向给定前缀之下的目标名。 */
async function symbolicRefTargetUnderPrefix(gitDir: string, refName: string, prefix: string): Promise<string | null> {
  if (await isReftableHead(gitDir)) {
    if (!refName.startsWith("refs/") || !isValidRefName(refName)) return null;
    let result = await runAnchoredGit(gitDir, ["symbolic-ref", "-q", "--no-recurse", "--end-of-options", refName]);
    let target = result?.code === 0 ? result.stdout.trim() : "";
    if (!target.startsWith(prefix)) return null;
    let under = target.slice(prefix.length);
    return isValidRefName(under) ? under : null;
  }
  try {
    if (pathUnusableAgainstBase(pathMod.join(gitDir, refName), gitDir)) return null;
    let refText = (await fsPromises.readFile(pathMod.join(gitDir, refName), "utf-8")).trim();
    if (refText.startsWith("ref:")) {
      let target = refText.slice(4).trim();
      if (target.startsWith(prefix)) {
        let under = target.slice(prefix.length);
        if (!isValidRefName(under)) return null;
        return under;
      }
    }
  } catch {}
  return null;
}

/** `vL`（@29328-29338）：HEAD 是否指向 reftable 的无效引用。 */
async function isReftableHead(gitDir: string): Promise<boolean> {
  if (pathUnusableAgainstBase(pathMod.join(gitDir, "HEAD"), gitDir)) return false;
  try {
    let headText = (await fsPromises.readFile(pathMod.join(gitDir, "HEAD"), "utf-8")).trim();
    return headText.startsWith("ref:") && headText.slice(4).trim() === INVALID_HEAD_REF;
  } catch {
    return false;
  }
}

/** `G6`（@29340-29377）：以 anchored cwd 运行只读 git 命令（句柄/身份校验）。 */
async function runAnchoredGit(gitDir: string, args: string[]): Promise<GitCommandResult | null> {
  if (isGitReadBlocked()) return null;
  let commonDir = (await readCommonDir(gitDir)) ?? gitDir;
  let root = gitHostHooks.getProjectRoot();
  let rootGitDir = root === null ? null : await getGitDir(root);
  if (rootGitDir === null) return null;
  let [gitDirReal, commonReal, rootCommonReal] = await Promise.all([
    realpathOrNull(gitDir),
    realpathOrNull(commonDir),
    realpathOrNull((await readCommonDir(rootGitDir)) ?? rootGitDir),
  ]);
  if (gitDirReal === null || commonReal === null || rootCommonReal === null) return null;
  let isWorktree =
    gitDirReal !== commonReal && pathMod.dirname(gitDirReal) === pathMod.join(commonReal, "worktrees");
  if (!isWorktree) return null;
  let [commonStat, rootCommonStat, worktreesStat] = await Promise.all([
    fsPromises.stat(commonReal, { bigint: true }).catch(() => null),
    fsPromises.stat(rootCommonReal, { bigint: true }).catch(() => null),
    fsPromises.stat(pathMod.dirname(commonReal), { bigint: true }).catch(() => null),
  ]);
  if (commonStat === null || !commonStat.isDirectory()) return null;
  let identityMatches =
    worktreesStat !== null &&
    commonStat.dev !== 0n &&
    !isFakeIno(commonStat.ino) &&
    !(commonStat.dev === worktreesStat.dev && commonStat.ino === worktreesStat.ino)
      ? rootCommonStat !== null && commonStat.dev === rootCommonStat.dev && commonStat.ino === rootCommonStat.ino
      : commonReal === rootCommonReal;
  if (!identityMatches) return null;
  let result = await runGitCommand(getGitExecutable(), [...GIT_COMMON_ARGS, ...args], {
    cwd: gitDirReal,
    timeout: GIT_REF_TIMEOUT,
    preserveOutputOnError: false,
    env: buildGitSubprocessEnv({ repository: { gitDir: gitDirReal, commonDir: commonReal, workTree: null } }),
  });
  if (result.exitCode === void 0) getGitHeadWatcher().noteInconclusiveRefRead();
  return result;
}

/** `ki`（@24500-24500）：git 公共参数（逐字冻结数组）。 */
export const GIT_COMMON_ARGS: readonly string[] = Object.freeze([
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "core.fsmonitor=",
]);

/** `$ke`（@29379-29386）：文件身份键（dev:ino:size:三个时间戳纳秒）。 */
async function fileIdentityKey(pathText: string): Promise<string> {
  try {
    let { dev, ino, size, mtimeNs, ctimeNs, birthtimeNs } = await fsPromises.stat(pathText, { bigint: true });
    return `${dev}:${ino}:${size}:${mtimeNs}:${ctimeNs}:${birthtimeNs}`;
  } catch {
    return "absent";
  }
}

// ============================================================================
// jke（GitHeadWatcher @29275 附近类体 — 实际区间 [29388-29653]）
// ============================================================================

/** jke 缓存项形状。 */
interface CacheEntry {
  value: unknown;
  dirty: boolean;
}

/** computing 表项形状。 */
interface ComputingEntry {
  generation: number;
  awaitedTrust: boolean;
  value: Promise<unknown>;
}

/** watchFile 注册项形状（linux 事件模式）。 */
interface CheckedFile {
  path: string;
  onChange: () => void;
  seen: Promise<string>;
}

/**
 * `jke`（@29388-29653）：HEAD/config/branch ref 监视 + 通用缓存。
 * reftable 仓库的读取受信任守卫（awaitedTrust）约束。
 */
export class GitHeadWatcher {
  gitDir: string | null = null;
  commonDir: string | null = null;
  initialized = false;
  initPromise: Promise<void> | null = null;
  watchedFiles: { path: string; stop: () => void }[] = [];
  filesCheckedOnRead = new Set<CheckedFile>();
  lastCheckMs = Number.NEGATIVE_INFINITY;
  checkUnderWay: Promise<unknown> | undefined = void 0;
  mustCheckAgain = false;
  checkFilesNow = () => {
    this.checkFiles("now");
  };
  repoHeadWatches = new Map<string, RobustFileWatcher>();
  stateChangeTimers = new Set<ReturnType<typeof setInterval>>();
  branchRefPath: string | null = null;
  reftable = false;
  generation = 0;
  cache = new Map<string, CacheEntry>();
  computing = new Map<string, ComputingEntry>();
  inconclusiveRefReads = 0;
  retriesLeft = new Map<string, number>();
  stateChanged = createSignal();
  repoBranches = new Map<string, string | null>();
  repoWatchers = new Map<string, { gitDir: string; headPath: string; stop: () => void; reftable: boolean }>();
  repoBranchListeners: (() => void)[] = [];
  cleanupHandle: (() => void) | null = null;

  /** `ensureStarted`（@29411-29416） */
  async ensureStarted(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    return (this.initPromise = this.start());
  }

  /** `start`（@29418-29453）：定位 gitDir、挂 HEAD/config/origin HEAD/reftable 监视。 */
  async start(): Promise<void> {
    let generation = this.generation;
    if (gitHostHooks.isRemoteControlActive()) {
      this.gitDir = null;
      this.initialized = true;
      return;
    }
    let gitDir = await getGitDir();
    let reftable = gitDir !== null && (await isReftableHead(gitDir));
    if (generation !== this.generation) return;
    this.gitDir = gitDir;
    this.reftable = reftable;
    this.initialized = true;
    if (!this.cleanupHandle)
      this.cleanupHandle = registerCleanup(async () => {
        this.stopWatching();
      });
    if (!this.gitDir) return;
    let commonDir = await readCommonDir(this.gitDir);
    if (generation !== this.generation) return;
    this.commonDir = commonDir;
    this.watchPath(pathMod.join(this.gitDir, "HEAD"), this.gitDir, () => {
      void this.onHeadChanged();
    });
    this.watchPath(pathMod.join(this.commonDir ?? this.gitDir, "config"), this.commonDir ?? this.gitDir, () => {
      this.invalidate();
    });
    this.watchPath(pathMod.join(this.commonDir ?? this.gitDir, "refs", "remotes", "origin", "HEAD"), this.commonDir ?? this.gitDir, () => {
      this.invalidate();
    });
    if (this.reftable) {
      this.watchPath(pathMod.join(this.gitDir, "reftable", "tables.list"), this.gitDir, () => {
        void this.onHeadChanged();
      });
      if (this.commonDir && this.commonDir !== this.gitDir) {
        this.watchPath(pathMod.join(this.commonDir, "reftable", "tables.list"), this.commonDir, () => {
          this.invalidate();
        });
      }
    }
    await this.watchCurrentBranchRef();
  }

  /** `watchPath`（@29454-29458） */
  watchPath(pathText: string, base: string, onChange: () => void): void {
    if (pathUnusableAgainstBase(pathText, base)) return;
    this.watchedFiles.push({ path: pathText, stop: this.watchFile(pathText, onChange) });
  }

  /** `watchFile`（@29459-29467）：linux 事件模式走 dev:ino 对账，否则 fs.watchFile。 */
  watchFile(pathText: string, onChange: () => void): () => void {
    if (usesConfigWatchEvents()) {
      let checked: CheckedFile = { path: pathText, onChange, seen: fileIdentityKey(pathText) };
      this.filesCheckedOnRead.add(checked);
      return () => this.filesCheckedOnRead.delete(checked);
    }
    let listener = watchFileReportingErrors(pathText, { interval: WATCH_POLL_MS, persistent: false }, () => onChange());
    return () => fsSync.unwatchFile(pathText, listener);
  }

  /** `checkFiles`（@29469-29482）：linux 事件模式下的周期性身份对账。 */
  checkFiles(mode: "now" | "ifDue"): Promise<unknown> | undefined {
    if (this.checkUnderWay) {
      this.mustCheckAgain ||= mode === "now";
      return this.checkUnderWay;
    }
    if (this.filesCheckedOnRead.size === 0 || (mode === "ifDue" && performance.now() - this.lastCheckMs < WATCH_POLL_MS))
      return void 0;
    this.lastCheckMs = performance.now();
    let identities = new Map<string, Promise<string>>();
    for (let { path: pathText } of this.filesCheckedOnRead)
      if (!identities.has(pathText)) identities.set(pathText, fileIdentityKey(pathText));
    let pending = Promise.all(
      Array.from(this.filesCheckedOnRead, (checked) => this.reportIfChanged(checked, identities.get(checked.path) as Promise<string>)),
    ).then(() => {
      this.checkUnderWay = void 0;
      if (this.mustCheckAgain) {
        this.mustCheckAgain = false;
        this.checkFilesNow();
      }
    });
    this.checkUnderWay = withTimeout(pending, FILE_CHECK_TIMEOUT_MS);
    return this.checkUnderWay;
  }

  /** `reportIfChanged`（@29484-29496） */
  async reportIfChanged(checked: CheckedFile, now: Promise<string>): Promise<void> {
    let [seen, current] = await Promise.all([checked.seen, now]);
    if (current === seen || !this.filesCheckedOnRead.has(checked)) return;
    checked.seen = now;
    try {
      checked.onChange();
    } catch (error) {
      gitLog.logError(error);
    }
  }

  /** `watchCurrentBranchRef`（@29498-29519） */
  async watchCurrentBranchRef(): Promise<void> {
    if (!this.gitDir) return;
    let generation = this.generation;
    let head = this.reftable ? null : await readHeadState(this.gitDir);
    if (generation !== this.generation) return;
    let base = this.commonDir ?? this.gitDir;
    let branchRefPath = head?.type === "branch" ? pathMod.join(base, "refs", "heads", head.name) : null;
    if (branchRefPath === this.branchRefPath) return;
    if (this.branchRefPath) {
      for (let { path: pathText, stop } of this.watchedFiles)
        if (pathText === this.branchRefPath) stop();
      this.watchedFiles = this.watchedFiles.filter((entry) => entry.path !== this.branchRefPath);
    }
    this.branchRefPath = branchRefPath;
    if (!branchRefPath) return;
    this.watchPath(branchRefPath, base, () => {
      this.invalidate();
    });
  }

  /** `onHeadChanged`（@29521-29528） */
  async onHeadChanged(): Promise<void> {
    this.invalidate();
    await waitForUserPresenceIdle();
    let previousBranchRefPath = this.branchRefPath;
    await this.watchCurrentBranchRef();
    if (this.branchRefPath !== previousBranchRefPath && this.filesCheckedOnRead.size > 0) {
      await Promise.all(Array.from(this.filesCheckedOnRead, (checked) => checked.seen));
      this.invalidate();
    }
  }

  /** `invalidate`（@29529-29535） */
  invalidate(): void {
    for (let entry of this.cache.values()) entry.dirty = true;
    this.computing.clear();
    this.retriesLeft.clear();
    this.stateChanged.emit();
  }

  /** `onStateChange`（@29536-29546） */
  onStateChange(listener: () => void): () => void {
    let unsubscribe = this.stateChanged.subscribe(listener);
    if (!usesConfigWatchEvents()) return unsubscribe;
    let timer = setInterval(this.checkFilesNow, WATCH_POLL_MS);
    timer.unref();
    this.stateChangeTimers.add(timer);
    return () => {
      clearInterval(timer);
      this.stateChangeTimers.delete(timer);
      unsubscribe();
    };
  }

  /** `stopWatching`（@29547-29555） */
  stopWatching(): void {
    for (let { stop } of this.watchedFiles) stop();
    for (let { stop } of this.repoWatchers.values()) stop();
    for (let watcher of this.repoHeadWatches.values()) watcher.close();
    this.repoHeadWatches.clear();
    this.watchedFiles = [];
    this.branchRefPath = null;
  }

  /** `get`（@29557-29599）：带 generation/awaitedTrust/重试语义的通用缓存读取。 */
  async get(key: string, compute: () => Promise<unknown>): Promise<unknown> {
    for (;;) {
      let generation = this.generation;
      await this.ensureStarted();
      let check = this.checkFiles("ifDue");
      if (check) await check;
      let cached = this.cache.get(key);
      if (cached && !cached.dirty) return cached.value;
      let computing = cached ? void 0 : this.computing.get(key);
      if (computing?.generation === generation && !(computing.awaitedTrust && !(this.reftable && isGitReadBlocked()))) {
        let value = await computing.value;
        if (generation !== this.generation) continue;
        return value;
      }
      if (cached) cached.dirty = false;
      let awaitedTrust = this.reftable && isGitReadBlocked();
      let inconclusiveCount = this.inconclusiveRefReads;
      let pending = compute();
      let entry: ComputingEntry = { generation, awaitedTrust, value: pending };
      this.computing.set(key, entry);
      let value: unknown;
      try {
        value = await pending;
      } finally {
        if (this.computing.get(key) === entry) this.computing.delete(key);
      }
      if (generation !== this.generation) continue;
      let dirty = awaitedTrust || this.retryAfterNoAnswer(key, inconclusiveCount);
      let existing = this.cache.get(key);
      if (existing && !existing.dirty) {
        existing.value = value;
        existing.dirty = dirty;
      }
      if (!existing) this.cache.set(key, { value, dirty });
      return value;
    }
  }

  /** `getDefaultBranchIfKnownAnchored`（@29601-29609） */
  async getDefaultBranchIfKnownAnchored(): Promise<string | null> {
    let branch = (await this.get("defaultBranchIfKnown", this.computeDefaultBranchIfKnownAnchored)) as string | null;
    if (branch === null) return branch;
    let base = this.commonDir ?? this.gitDir;
    if (base && (await resolveRefSha(base, `refs/remotes/origin/${branch}`))) return branch;
    let cached = this.cache.get("defaultBranchIfKnown");
    if (cached) cached.dirty = true;
    return (await this.get("defaultBranchIfKnown", this.computeDefaultBranchIfKnownAnchored)) as string | null;
  }

  /** `computeDefaultBranchIfKnownAnchored`（@29610-29618） */
  computeDefaultBranchIfKnownAnchored = async (): Promise<string | null> => {
    let gitDir = this.gitDir;
    if (!gitDir) return null;
    let base = this.commonDir ?? gitDir;
    let target = await symbolicRefTargetUnderPrefix(base, "refs/remotes/origin/HEAD", "refs/remotes/origin/");
    if (target && (await resolveRefSha(base, `refs/remotes/origin/${target}`))) return target;
    return null;
  };

  /** `addRepo`（@29620-29644）：为额外 repo 挂 HEAD（或 tables.list）监视。 */
  async addRepo(cwd: string): Promise<void> {
    if (this.repoWatchers.has(cwd)) return;
    let gitDir = await getGitDir(cwd);
    if (!gitDir) return;
    let reftable = await isReftableHead(gitDir);
    if (this.repoWatchers.has(cwd)) return;
    let headPath = reftable ? pathMod.join(gitDir, "reftable", "tables.list") : pathMod.join(gitDir, "HEAD");
    if (pathUnusableAgainstBase(headPath, gitDir)) return;
    let stop = this.watchFile(headPath, () => {
      this.repoBranches.delete(cwd);
      this.retriesLeft.delete(`repo:${cwd}`);
      for (let listener of this.repoBranchListeners) listener();
    });
    if (usesConfigWatchEvents() && !this.repoHeadWatches.has(headPath)) {
      // RobustFileWatcher（U6）位于 ./robustFileWatcher（Ake 模块还原）；
      // 原始 W6 依赖 Ake，此处为静态 import（无环）。
      this.repoHeadWatches.set(
        headPath,
        new RobustFileWatcher(
          headPath,
          { fallbackPollMs: WATCH_POLL_MS, safetyPollMs: HEAD_SAFETY_POLL_MS, settleMs: HEAD_SETTLE_MS, label: "git_head" },
          this.checkFilesNow,
        ),
      );
    }
    this.repoWatchers.set(cwd, { gitDir, headPath, stop, reftable });
  }

  /** `removeRepo`（@29646-29651） */
  removeRepo(cwd: string): void {
    let watcher = this.repoWatchers.get(cwd);
    if (!watcher) return;
    watcher.stop();
    this.repoWatchers.delete(cwd);
    this.repoBranches.delete(cwd);
    this.retriesLeft.delete(`repo:${cwd}`);
  }

  /** `onRepoBranchChange`（@29653-29661） */
  onRepoBranchChange(listener: () => void): () => void {
    this.repoBranchListeners.push(listener);
    return () => {
      let index = this.repoBranchListeners.indexOf(listener);
      if (index !== -1) this.repoBranchListeners.splice(index, 1);
    };
  }

  /** `getBranchForRepo`（@29663-29678） */
  async getBranchForRepo(cwd: string): Promise<string | null | undefined> {
    let check = this.checkFiles("ifDue");
    if (check) await check;
    if (this.repoBranches.has(cwd)) return this.repoBranches.get(cwd);
    let watcher = this.repoWatchers.get(cwd);
    if (!watcher) return void 0;
    let awaitedTrust = watcher.reftable && isGitReadBlocked();
    let inconclusiveCount = this.inconclusiveRefReads;
    let head = await readHeadState(watcher.gitDir);
    let branch = head?.type === "branch" ? head.name : null;
    if (!awaitedTrust && !this.retryAfterNoAnswer(`repo:${cwd}`, inconclusiveCount)) this.repoBranches.set(cwd, branch);
    return branch;
  }

  /** `noteInconclusiveRefRead`（@29680-29682） */
  noteInconclusiveRefRead(): void {
    this.inconclusiveRefReads++;
  }

  /** `retryAfterNoAnswer`（@29684-29691）：出现无答案读取后允许有限次重算。 */
  retryAfterNoAnswer(key: string, previousCount: number): boolean {
    if (this.inconclusiveRefReads === previousCount) return false;
    let left = this.retriesLeft.get(key) ?? RETRIES_AFTER_NO_ANSWER;
    if (left === 0) return false;
    this.retriesLeft.set(key, left - 1);
    return true;
  }

  /** `reset`（@29693-29714）：全部状态复位并重置 generation。 */
  reset(): void {
    this.generation++;
    this.stopWatching();
    this.cleanupHandle?.();
    this.cleanupHandle = null;
    this.cache.clear();
    this.computing.clear();
    this.retriesLeft.clear();
    this.stateChanged.clear();
    for (let timer of this.stateChangeTimers) clearInterval(timer);
    this.stateChangeTimers.clear();
    this.lastCheckMs = Number.NEGATIVE_INFINITY;
    this.checkUnderWay = void 0;
    this.mustCheckAgain = false;
    this.repoBranches.clear();
    this.repoWatchers.clear();
    this.repoBranchListeners = [];
    this.initialized = false;
    this.initPromise = null;
    this.gitDir = null;
    this.commonDir = null;
    this.reftable = false;
  }

  /** `reanchor`（@29716-29731）：重新锚定（保留 repo 监视，重挂自身监视）。 */
  reanchor(): void {
    this.generation++;
    for (let { stop } of this.watchedFiles) stop();
    this.watchedFiles = [];
    this.branchRefPath = null;
    this.cache.clear();
    this.computing.clear();
    this.retriesLeft.clear();
    this.initialized = false;
    this.initPromise = null;
    this.gitDir = null;
    this.commonDir = null;
    this.reftable = false;
  }
}

/** `k5t`（@29655 附近 — T5t accessor，实际 @29655-29655）：取当前 host 的 GitHeadWatcher。 */
export function getGitHeadWatcher(): GitHeadWatcher {
  return gitHeadWatcherSingleton.of(gitHostHooks.getHostKey());
}

/** `T5t`（@29692）：按 host 惰性的 GitHeadWatcher 单例。 */
const gitHeadWatcherSingleton = new PerKeyLazy<GitHeadWatcher>(() => new GitHeadWatcher());

// ============================================================================
// B6 / tA（@29657-29677 区段内）
// ============================================================================

/** `B6`（@29657-29663）：realpath，失败返回 null。 */
async function realpathOrNull(pathText: string): Promise<string | null> {
  try {
    return await fsPromises.realpath(pathText);
  } catch {
    return null;
  }
}

/** `tA`（@29665-29685）：同步读小文件（O_NONBLOCK 开门、限长）。 */
function readSmallFileSync(pathText: string, maxSize: number): string | undefined {
  let fd: number | undefined;
  try {
    fd = fsSync.openSync(pathText, fsSync.constants.O_RDONLY | (process.platform === "win32" ? 0 : fsSync.constants.O_NONBLOCK));
    let stat = fsSync.fstatSync(fd);
    if (!stat.isFile() || stat.size > maxSize) return void 0;
    let buffer = Buffer.allocUnsafe(maxSize + 1);
    let read = 0;
    while (read < buffer.length) {
      let bytesRead = fsSync.readSync(fd, buffer, read, buffer.length - read, read);
      if (bytesRead === 0) break;
      read += bytesRead;
    }
    return read > maxSize ? void 0 : buffer.toString("utf-8", 0, read);
  } catch {
    return void 0;
  } finally {
    if (fd !== void 0) fsSync.closeSync(fd);
  }
}

// ============================================================================
// Gke / R5t / K6（@29699-29740）：findGitRoot
// ============================================================================

/** `Gke`（@29699-29712）：候选 .git 路径探测（目录或指向内部目录的 gitfile）。 */
function probeGitPath(gitPath: string, base: string): boolean {
  try {
    let stat = fsSync.lstatSync(gitPath);
    if (stat.isSymbolicLink()) {
      let linkText = readlinkUtf8(gitPath);
      if (linkText === null) return false;
      if (pathIsUnsafeAgainstBase(linkText, base)) return false;
      if (pathEscapesBaseViaLinks(linkText, base)) return false;
      let resolved = fsSync.statSync(gitPath);
      return resolved.isDirectory() || resolved.isFile();
    }
    return stat.isDirectory() || stat.isFile();
  } catch {
    return false;
  }
}

/** `R5t`（@29714-29733）：逐级向上找 .git（含根目录），遥测计数。 */
function findGitRoot(startPath: string): string | typeof GIT_ROOT_NEGATIVE {
  if (gitHostHooks.isDiskless()) return GIT_ROOT_NEGATIVE;
  let startedAt = Date.now();
  gitLog.logTelemetryEvent("info", "find_git_root_started");
  let current = pathMod.resolve(startPath);
  let root = current.substring(0, current.indexOf(pathMod.sep) + 1) || pathMod.sep;
  let statCount = 0;
  while (current !== root) {
    let gitPath = pathMod.join(current, ".git");
    statCount++;
    if (probeGitPath(gitPath, current)) {
      gitLog.logTelemetryEvent("info", "find_git_root_completed", {
        duration_ms: Date.now() - startedAt,
        stat_count: statCount,
        found: true,
      });
      return normalizeNfcOnDarwin(current);
    }
    let parent = pathMod.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  statCount++;
  if (probeGitPath(pathMod.join(root, ".git"), root)) {
    gitLog.logTelemetryEvent("info", "find_git_root_completed", {
      duration_ms: Date.now() - startedAt,
      stat_count: statCount,
      found: true,
    });
    return normalizeNfcOnDarwin(root);
  }
  gitLog.logTelemetryEvent("info", "find_git_root_completed", {
    duration_ms: Date.now() - startedAt,
    stat_count: statCount,
    found: false,
  });
  return GIT_ROOT_NEGATIVE;
}

/** `K6`（@29735-29739）：缓存的 findGitRoot（哨兵 → null）。 */
export function getCachedGitRoot(startPath: string): string | null {
  let result = cachedCompute(getRepoCache().rootByPath, startPath, findGitRoot) as string | typeof GIT_ROOT_NEGATIVE;
  return result === GIT_ROOT_NEGATIVE ? null : result;
}

// ============================================================================
// Ug / P5t（@29741-29841）：git 可执行解析与 Git for Windows 探测
// ============================================================================

/** `l2`（@662-663）：原生绝对路径（win32 盘符 / posix 且非 UNC）。 */
function isNativeAbsolutePath(pathText: string): boolean {
  return process.platform === "win32"
    ? /^[A-Za-z]:[\\/](?![\\/])/.test(pathText)
    : pathText.startsWith("/") && !/^[\\/]{2}/.test(pathText);
}

/** `Pnt`（@795-806）：启动器目录的可疑段集合（逐字）。 */
const LAUNCHER_UNSAFE_SEGMENTS = new Set([
  "node_modules",
  ".venv",
  "venv",
  "env",
  ".env",
  "virtualenv",
  ".tox",
  ".nox",
  ".direnv",
  "__pypackages__",
]);

/** `JB`（@664-668 附近）：候选是否落在别名目录之一内。 */
function isInsideAnyDirectory(candidate: string, directories: string[]): boolean {
  for (let directory of directories) {
    if (!(candidate === directory || candidate.startsWith(directory + pathMod.sep))) continue;
    return true;
  }
  return false;
}

/** `Vre`（@625-630）：候选位于 base 之下且含可疑段。 */
function isSuspiciousSubdirectory(candidate: string, base: string): boolean {
  if (!candidate.startsWith(trimSep(base) + pathMod.sep)) return false;
  return candidate.split(pathMod.sep).some((segment) => LAUNCHER_UNSAFE_SEGMENTS.has(segment));
}

/** `X0`（@632-634）：去尾分隔符。 */
function trimSep(directory: string): string {
  return directory.endsWith(pathMod.sep) ? directory.slice(0, -1) : directory;
}

/** `Eh`（@612-614）：规范实路径（本地以 realpathSync 呈现；原始为设备级 Q0 解析）。 */
function canonicalRealPath(directory: string): string | null {
  try {
    return fsSync.realpathSync(directory);
  } catch {
    return null;
  }
}

/** `Zre`（@652-660）：WindowsApps 别名目录候选（homedir/AppData 与 LOCALAPPDATA）。 */
function windowsAppsAliasDirs(home: string, localAppData: string, normalize: (value: string) => string): string[] {
  let directories: string[] = [];
  if (home) directories.push(trimSep(normalize(home)) + pathMod.sep + ["appdata", "local", "microsoft", "windowsapps"].join(pathMod.sep));
  if (localAppData) {
    let secondary = trimSep(normalize(localAppData)) + pathMod.sep + ["microsoft", "windowsapps"].join(pathMod.sep);
    if (!directories.includes(secondary)) directories.push(secondary);
  }
  return directories;
}

/** `JB`（@664-673）：base 之下的别名目录里是否装着候选。 */
function isCandidateInAliasDir(candidate: string, base: string, directories: string[]): boolean {
  let trimmedBase = trimSep(base);
  for (let directory of directories) {
    if (!(directory === trimmedBase || directory.startsWith(trimmedBase + pathMod.sep))) continue;
    if (candidate === directory || candidate.startsWith(directory + pathMod.sep)) return true;
  }
  return false;
}

/** `XB`（@641-648 附近）：canonical 分支的别名目录缓存。 */
let aliasDirCache: { key: string; aliasDirs: string[] } | undefined;

/** `Yre`（@636-650）：候选是否在 windowsApps 别名目录内（lexical/canonical 两态）。 */
function isWindowsAppsAliasDir(candidate: string, base: string, mode: "lexical" | "canonical"): boolean {
  let home = nodeOs.homedir();
  let localAppData = (process.env.LOCALAPPDATA ?? "").trim();
  if (mode === "lexical")
    return isCandidateInAliasDir(candidate, base, windowsAppsAliasDirs(home, localAppData, (value) => pathMod.resolve(value).toLowerCase()));
  let cacheKey = home + "\x00" + localAppData;
  if (aliasDirCache?.key === cacheKey) return isCandidateInAliasDir(candidate, base, aliasDirCache.aliasDirs);
  let allCanonical = true;
  let directories = windowsAppsAliasDirs(home, localAppData, (value) => {
    if (!isNativeAbsolutePath(value)) return pathMod.resolve(value).toLowerCase();
    let real = canonicalRealPath(value)?.toLowerCase();
    if (real == null) {
      allCanonical = false;
      return pathMod.resolve(value).toLowerCase();
    }
    return real;
  });
  if (allCanonical) aliasDirCache = { key: cacheKey, aliasDirs: directories };
  return isCandidateInAliasDir(candidate, base, directories);
}

/** `fy`（@615-624）：可执行目录是否为别名/可疑目录（P5t 的拒绝门）。 */
function isInsideWindowsAliasDir(executable: string, cwd: string): boolean {
  let base = pathMod.resolve(cwd).toLowerCase();
  let executableDir = pathMod.dirname(pathMod.resolve(executable)).toLowerCase();
  if (executableDir === base || isSuspiciousSubdirectory(executableDir, base) || isWindowsAppsAliasDir(executableDir, base, "lexical"))
    return true;
  let canonicalBase = canonicalRealPath(cwd)?.toLowerCase();
  if (canonicalBase == null) return false;
  let canonicalExecutableDir = canonicalRealPath(pathMod.dirname(pathMod.resolve(executable)))?.toLowerCase();
  if (canonicalExecutableDir == null) return true;
  return (
    canonicalExecutableDir === canonicalBase ||
    isSuspiciousSubdirectory(canonicalExecutableDir, canonicalBase) ||
    isWindowsAppsAliasDir(canonicalExecutableDir, canonicalBase, "canonical")
  );
}

/** `O5t`（@29841）：Git for Windows 的 mingw 目录名（逐字）。 */
export const GIT_MINGW_DIRS = ["mingw64", "ucrt64"];

/** `F7r`（@29843）：per-root memo（Zc）——本区间仅构造。 */
export const perRootMemoSingleton = new PerRootLazy<Map<string, unknown>>(() => new Map());

/** `Ug`（@29741-29753）：git 可执行解析（缓存 + cmd/git.exe → bin/git.exe 探测）。 */
export function getGitExecutable(): string {
  if (gitHostHooks.isDiskless()) return "git";
  let cache = getRepoCache();
  cache.gitExecutable ??= findExecutableOnPath("git") || "git";
  if (cache.gitLauncherProbe === null) {
    let launcher = cache.gitExecutable;
    let probe = probeGitBehindLauncher(launcher).then(
      (program) => {
        if (program !== null && cache.gitLauncherProbe === probe) cache.gitBehindLauncher = { launcher, program };
      },
      (error) => gitLog.logError(error),
    );
    cache.gitLauncherProbe = probe;
  }
  let behind = cache.gitBehindLauncher;
  return behind?.launcher === cache.gitExecutable && process.env.MSYSTEM === void 0 ? behind.program : cache.gitExecutable;
}

/** `P5t`（@29756-29841）：Git for Windows cmd/git.exe → mingw64/ucrt64 bin/git.exe 探测。 */
export async function probeGitBehindLauncher(launcher: string): Promise<string | null> {
  if (
    process.platform !== "win32" ||
    !isNativeAbsolutePath(launcher) ||
    pathMod.basename(launcher).toLowerCase() !== "git.exe" ||
    pathMod.basename(pathMod.dirname(launcher)).toLowerCase() !== "cmd"
  )
    return null;
  let installRoot = pathMod.join(launcher, "..", "..");
  let env: Record<string, string | undefined> = { ...process.env, GIT_EXEC_PATH: void 0 };
  for (let key of Object.keys(env)) if (key.toUpperCase() === "GIT_EXEC_PATH") env[key] = void 0;
  let options: GitRunOptions = { cwd: installRoot, env, timeout: 10000 };
  let execPath = await runGitCommand(launcher, [...GIT_COMMON_ARGS, "--exec-path"], options);
  let normalized = pathMod
    .normalize(execPath.stdout.trim())
    .replace(/[\\/]+$/, "")
    .toLowerCase();
  let mingwDir = GIT_MINGW_DIRS.find((dir) => pathMod.join(installRoot, dir, "libexec", "git-core").toLowerCase() === normalized);
  if (execPath.code !== 0 || mingwDir === void 0) return null;
  let binGit = pathMod.join(installRoot, mingwDir, "bin", "git.exe");
  if (isInsideWindowsAliasDir(binGit, process.cwd())) return null;
  try {
    if (!(await fsPromises.stat(binGit)).isFile()) return null;
  } catch {
    return null;
  }
  let version = await runGitCommand(binGit, [...GIT_COMMON_ARGS, "version"], options);
  let match = /^git version (\d+)\.(\d+)\.\d+\S*\.windows\.\d+/.exec(version.stdout.trim());
  let major = Number(match?.[1]);
  let minor = Number(match?.[2]);
  return version.code === 0 && (major > 2 || (major === 2 && minor >= 26)) ? binGit : null;
}
