/**
 * pythonEnvironment —— ms-python.python 扩展集成（原始符号: 135135-135357 区间）。
 *
 * 业务逻辑：会话启动前询问 Python 扩展"该工作区是否有可激活的环境"；找到则把
 * `VIRTUAL_ENV=<sysPrefix>` 与 `<sysPrefix>/bin`（win 为 Scripts）前插 PATH 注入 CLI 子进程。
 * 扩展激活/解析超时（60s）不阻塞会话（直接用系统 PATH 并给一次性警告文案 qmr）。
 * 记忆位 `pythonEnvNoneToActivate`（workspaceState）：上次确认"无环境"且扩展未激活时
 * 跳过询问、并行 beside-start；打开文档/扩展激活后触发后台重查。
 *
 * 命名对照：
 *   EJe→syncMemoryFromOutcome  pne→SequenceGate  vJe→wouldSkipLookup  wJe→watchForEnvironmentSelection
 *   fne→PythonEnvWaiter  CJe→LOOKUP_TIMEOUT_MS(60000)  qmr→LOOKUP_TIMEOUT_WARNING(原文)
 *   xJe→sysPrefixFromEnvironment  lh/Vmr→getPythonExtensionApi  RJe→sharedWaiter
 *   AJe→MEMORY_KEY("pythonEnvNoneToActivate")  mne→memoryFlag  OJe→prepareForLaunch
 *   PJe→watchPythonEnvironment  hne→pythonExtension()  gne→refreshIfEligible
 *   TJe→lookupSequence  Ymr→lookupWithMemory  Zmr→performLookup  kJe→watcherRegistered
 *   IJe→isRecentVerdict  DJe→reviewUpsellEligible(Vqe 会话统计注入)
 */

import * as path from "path";
import * as vscode from "vscode";
import { getSetting } from "../state/extensionState";

// ---------------------------------------------------------------------------
// 记忆位（原始 AJe/mne/EJe）
// ---------------------------------------------------------------------------

const MEMORY_KEY = "pythonEnvNoneToActivate";
const LOOKUP_TIMEOUT_MS = 60000; // CJe

export interface LookupMarks {
  [key: string]: unknown;
}

/** workspaceState 记忆位封装（原 mne：true=该工作区已知无可激活环境） */
class MemoryFlag {
  constructor(private context: vscode.ExtensionContext | undefined) {}

  get(): boolean {
    return this.context?.workspaceState.get<boolean>(MEMORY_KEY) === true;
  }

  set(value: boolean): void {
    this.context?.workspaceState
      .update(MEMORY_KEY, value || undefined)
      .then(
        undefined,
        (error) =>
          console.warn(
            "Could not save whether this workspace has a Python environment to activate (sessions are not affected):",
            error,
          ),
      );
  }
}

/** `EJe`：outcome → 记忆位同步（found→false；no_environment→true；error 不动） */
function syncMemoryFromOutcome(memory: MemoryFlag, outcome: string): void {
  if (outcome === "error") return;
  const noEnvironment = outcome !== "found";
  if (noEnvironment !== memory.get()) memory.set(noEnvironment);
}

// ---------------------------------------------------------------------------
// 时序闸（原始 pne/TJe）
// ---------------------------------------------------------------------------

/** `pne`：并发 lookup 的 begin/apply 序号闸（只有最新一次允许写记忆位） */
class SequenceGate {
  begun = 0;
  applied = 0;
  begin(): number {
    return ++this.begun;
  }
  apply(sequence: number): boolean {
    if (sequence < this.applied) return false;
    this.applied = sequence;
    return true;
  }
}

// ---------------------------------------------------------------------------
// 扩展 API（原始 lh/Vmr/hne）
// ---------------------------------------------------------------------------

/** ms-python.python environments API 的最小形状 */
export interface PythonEnvironmentsApi {
  environments: {
    getActiveEnvironmentPath(scope?: vscode.Uri): { path?: string } | undefined;
    resolveEnvironment(target: unknown): Promise<PythonResolvedEnvironment | undefined | null>;
    onDidChangeActiveEnvironmentPath?(listener: () => void): vscode.Disposable;
  };
}

export interface PythonResolvedEnvironment {
  environment?: { type?: string };
  executable?: { sysPrefix?: string; uri?: vscode.Uri };
}

let pythonApi: PythonEnvironmentsApi | null | undefined;

/** `Vmr`：激活 ms-python.python 并取 environments API（失败 memo 为 null） */
async function getPythonExtensionApi(): Promise<PythonEnvironmentsApi | undefined | null> {
  if (pythonApi === null) return undefined;
  if (pythonApi) return pythonApi;
  const extension = vscode.extensions.getExtension("ms-python.python");
  if (!extension) {
    pythonApi = null;
    return undefined;
  }
  try {
    if (!extension.isActive) await extension.activate();
    if (!(extension.exports as PythonEnvironmentsApi | undefined)?.environments) {
      console.warn("Python extension environments API not available");
      pythonApi = null;
      return undefined;
    }
    pythonApi = extension.exports as PythonEnvironmentsApi;
    return pythonApi;
  } catch (error) {
    console.warn("Failed to get Python extension API:", error);
    pythonApi = null;
    return undefined;
  }
}

/** `hne`：扩展是否已安装/激活 */
function pythonExtension(): vscode.Extension<unknown> | undefined {
  return vscode.extensions.getExtension("ms-python.python");
}

// ---------------------------------------------------------------------------
// sysPrefix 提取（原始 xJe）
// ---------------------------------------------------------------------------

/** `xJe`：仅 VirtualEnvironment/Conda 类型；sysPrefix 或 <env>/.. */
function sysPrefixFromEnvironment(resolved: PythonResolvedEnvironment | undefined | null): string | undefined {
  if (!resolved) return undefined;
  const type = resolved.environment?.type;
  if (type !== "VirtualEnvironment" && type !== "Conda") return undefined;
  return (
    resolved.executable?.sysPrefix ||
    (resolved.executable?.uri ? path.dirname(path.dirname(resolved.executable.uri.fsPath)) : undefined)
  );
}

// ---------------------------------------------------------------------------
// 等待器（原始 fne/qmr/Xn）
// ---------------------------------------------------------------------------

/** `Xn`：竞速超时包装（超时返回 undefined） */
function bounded<T>(promise: Promise<T>, timeoutMs: number): Promise<T | undefined> {
  return new Promise<T | undefined>((resolve) => {
    const timer = setTimeout(() => resolve(undefined), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(undefined);
      },
    );
  });
}

/** `qmr`：60s 超时一次性警告（原文照录） */
const LOOKUP_TIMEOUT_WARNING = `The Python extension took more than ${LOOKUP_TIMEOUT_MS / 1000} seconds to say whether there is a Python environment to activate, so Claude Code is starting without one: commands Claude runs will use whichever python and pip are on PATH. Until the Python extension answers, Claude Code sessions in this window start right away, also without one. If new sessions keep starting without the environment, reload the window (the "Python" output channel may show why). Turning off the claudeCode.usePythonEnvironment setting removes both the wait and the activation.`;

export interface EnvironmentForLaunchResult {
  env: Record<string, string>;
  marks: LookupMarks;
}

interface PendingLookup {
  bounded: Promise<{ outcome: string; sysPrefix?: string } | undefined>;
  marks: LookupMarks;
}

export type PythonLookup = (marks: LookupMarks) => Promise<{ outcome: string; sysPrefix?: string }>;

/** `fne`：带 60s 上限与后台重查的 Python 环境等待器 */
export class PythonEnvWaiter {
  private pending: PendingLookup | undefined;
  private backgroundLookup: { again?: () => void } | undefined;

  constructor(
    private lookup: PythonLookup,
    private arm: () => void,
  ) {}

  /** `environmentForLaunch`：首个调用阻塞（≤60s）；并发调用直接复用 */
  async environmentForLaunch(options: { baseEnv: Record<string, string>; warn: (message: string) => void }): Promise<EnvironmentForLaunchResult> {
    const joined = this.pending !== undefined;
    if (this.pending === undefined) {
      const marks: LookupMarks = {};
      const running = this.lookup(marks).catch((error) => {
        console.warn("Python environment lookup failed:", error);
        return { outcome: "error" };
      });
      this.pending = { bounded: bounded(running, LOOKUP_TIMEOUT_MS), marks };
      running.then(() => {
        this.pending = undefined;
      });
    }
    const current = this.pending!;
    const outcome = await current.bounded;
    const marks: LookupMarks = { ...current.marks, pythonJoinedLookup: joined, pythonWait: outcome?.outcome ?? "timeout" };
    if (outcome === undefined && !joined) options.warn(LOOKUP_TIMEOUT_WARNING);
    if (outcome?.outcome !== "found") return { env: options.baseEnv, marks };
    // 找到环境：VIRTUAL_ENV + bin 前插 PATH
    const binDir = path.join(outcome.sysPrefix!, process.platform === "win32" ? "Scripts" : "bin");
    const existingPath = options.baseEnv.PATH || process.env.PATH || "";
    return {
      env: { ...options.baseEnv, VIRTUAL_ENV: outcome.sysPrefix!, PATH: `${binDir}${path.delimiter}${existingPath}` },
      marks,
    };
  }

  /** `refresh`：后台重查；期间新请求标记 again 串行化 */
  refresh(again: () => void): void {
    if (this.backgroundLookup) {
      this.backgroundLookup.again = again;
      return;
    }
    const handle: { again?: () => void } = {};
    this.backgroundLookup = handle;
    this.lookup({})
      .catch((error) => console.warn("Python environment lookup failed:", error))
      .then(() => {
        this.backgroundLookup = undefined;
        handle.again?.();
      })
      .catch((error) => console.warn("Python environment lookup could not be repeated:", error));
  }
}

// ---------------------------------------------------------------------------
// lookup 实现（原始 Zmr/Ymr/kJe）
// ---------------------------------------------------------------------------

let watcherRegistered = false; // kJe
const lookupSequence = new SequenceGate(); // TJe

export interface PythonLookupOutcome {
  outcome: "found" | "no_environment" | "no_extension" | "no_workspace" | "error";
  sysPrefix?: string;
}

export interface PythonLookupContext {
  context: vscode.ExtensionContext;
  logger: { warn(...parts: unknown[]): void };
}

/** `Zmr`：单次 lookup（激活计时/变更监听/按首个工作区解析） */
async function performLookup(marks: LookupMarks, deps: PythonLookupContext, onSequenceBegin?: () => void): Promise<PythonLookupOutcome> {
  const installed = pythonExtension();
  marks.pythonExtensionActive = installed?.isActive;
  const activateStarted = performance.now();
  const api = await getPythonExtensionApi();
  marks.pythonActivateMs = performance.now() - activateStarted;
  onSequenceBegin?.();
  if (!api) return { outcome: installed ? "error" : "no_extension" };
  try {
    // 变更监听只注册一次（extension 变更事件 → refreshIfEligible）
    if (!watcherRegistered) {
      const listener = api.environments.onDidChangeActiveEnvironmentPath?.(refreshIfEligible);
      if (listener) {
        watcherRegistered = true;
        deps.context.subscriptions.push(listener);
      }
    }
  } catch (error) {
    console.warn("Could not watch for Python interpreter changes in this workspace (sessions are not affected):", error);
  }
  const workspace = vscode.workspace.workspaceFolders?.[0];
  if (!workspace) return { outcome: "no_workspace" };
  try {
    const active = api.environments.getActiveEnvironmentPath(workspace.uri);
    if (!active?.path) return { outcome: "no_environment" };
    const resolveStarted = performance.now();
    const resolved = await api.environments.resolveEnvironment(active);
    marks.pythonResolveMs = performance.now() - resolveStarted;
    const sysPrefix = sysPrefixFromEnvironment(resolved);
    if (!sysPrefix) {
      console.log(`No Python environment to activate (environment type: ${resolved?.environment?.type ?? "(none)"})`);
      return { outcome: "no_environment" };
    }
    console.log(`Python environment found: VIRTUAL_ENV=${sysPrefix}`);
    return { outcome: "found", sysPrefix };
  } catch (error) {
    deps.logger.warn("Failed to get Python environment variables:", error);
    return { outcome: "error" };
  }
}

/** `Ymr`：lookup + 记忆位同步（序号闸防旧结果覆盖） */
async function lookupWithMemory(marks: LookupMarks, deps: PythonLookupContext): Promise<PythonLookupOutcome> {
  let sequence: number | undefined;
  const outcome = await performLookup(marks, deps, () => {
    sequence = lookupSequence.begin();
  });
  try {
    if (sequence !== undefined && outcome.outcome !== "error" && lookupSequence.apply(sequence)) {
      syncMemoryFromOutcome(memoryFlagFor(deps), outcome.outcome);
    }
  } catch (error) {
    console.warn(
      "Could not save whether this workspace has a Python environment to activate (sessions are not affected):",
      error,
    );
  }
  return outcome;
}

// ---------------------------------------------------------------------------
// 记忆位/等待器单例与接线（原始 mne/RJe/OJe/PJe/gne/vJe/wJe）
// ---------------------------------------------------------------------------

let extensionContext: vscode.ExtensionContext | undefined; // X$
let memoryFlag: MemoryFlag | undefined;
let sharedWaiter: PythonEnvWaiter | undefined;

function memoryFlagFor(deps: PythonLookupContext): MemoryFlag {
  extensionContext = deps.context;
  memoryFlag ??= new MemoryFlag(deps.context);
  return memoryFlag;
}

function getSharedWaiter(deps: PythonLookupContext): PythonEnvWaiter {
  memoryFlagFor(deps);
  sharedWaiter ??= new PythonEnvWaiter((marks) => lookupWithMemory(marks, deps), () => refreshIfEligible());
  return sharedWaiter;
}

/** `vJe`：记忆位=无环境 且 扩展未激活 → 可跳过询问并行启动 */
function wouldSkipLookup(memory: MemoryFlag, pythonExtensionActive: boolean | undefined): boolean {
  return memory.get() && !pythonExtensionActive;
}

/** `wJe`：扩展未激活时挂文档打开监听，激活即重查 */
function watchForEnvironmentSelection(options: {
  memory: MemoryFlag;
  isPythonExtensionActive: () => boolean | undefined;
  refresh: () => void;
  onDidOpenDocument: (listener: (document: vscode.TextDocument) => void) => vscode.Disposable;
}): vscode.Disposable | undefined {
  if (!options.memory.get()) return undefined;
  if (options.isPythonExtensionActive()) {
    options.refresh();
    return undefined;
  }
  const listener = options.onDidOpenDocument(() => {
    if (options.isPythonExtensionActive()) {
      listener.dispose();
      options.refresh();
    }
  });
  return listener;
}

/** `OJe`：启动前询问（返回等待 promise + beside-start 判定） */
export function prepareForLaunch(
  deps: PythonLookupContext,
  baseEnv: Record<string, string>,
  warn: (message: string) => void,
): { waited: Promise<EnvironmentForLaunchResult>; skipRule: { pythonWouldSkip: boolean | undefined }; worthStartingBeside: boolean } {
  let pythonWouldSkip: boolean | undefined;
  let extension: vscode.Extension<unknown> | undefined;
  try {
    extension = pythonExtension();
    pythonWouldSkip = wouldSkipLookup(memoryFlagFor(deps), extension?.isActive === true);
  } catch (error) {
    console.warn(
      "Could not read whether this session can start while the Python extension is asked (it starts after):",
      error,
    );
  }
  return {
    waited: getSharedWaiter(deps).environmentForLaunch({ baseEnv, warn }),
    skipRule: { pythonWouldSkip },
    worthStartingBeside: pythonWouldSkip === true && extension !== undefined,
  };
}

/** `PJe`：activate 时挂监听（对 extension.ts 的 watchPythonEnvironment 注入点） */
export function watchPythonEnvironment(deps: PythonLookupContext): void {
  try {
    extensionContext = deps.context;
    const listener = watchForEnvironmentSelection({
      memory: memoryFlagFor(deps),
      isPythonExtensionActive: () => pythonExtension()?.isActive === true,
      refresh: refreshIfEligible,
      onDidOpenDocument: vscode.workspace.onDidOpenTextDocument,
    });
    if (listener) deps.context.subscriptions.push(listener);
  } catch (error) {
    console.warn(
      "Could not start watching for a Python environment being selected in this workspace (sessions are not affected):",
      error,
    );
  }
}

/** `gne`：扩展激活且设置开启（默认 true）才重查 */
export function refreshIfEligible(): void {
  if (pythonExtension()?.isActive === true && (getSetting<boolean>("usePythonEnvironment") ?? true)) {
    sharedWaiter?.refresh(refreshIfEligible);
  }
}

// ---------------------------------------------------------------------------
// review-upsell 资格（原始 IJe/DJe；Vqe 会话统计注入）
// ---------------------------------------------------------------------------

export interface SessionUsageTotals {
  totalSessions: number;
  recentSessions: number;
  editsAccepted: number;
  editsAutoAccepted: number;
  editsDeclined: number;
}

/** `IJe`：时间戳在 24h 内 */
export function isRecentVerdict(timestamp: number | undefined): boolean {
  if (timestamp !== undefined) {
    if (Date.now() - timestamp < 86400000) return true;
  }
  return false;
}

/** `DJe`：review-upsell 资格（重度活跃用户判定，阈值照录） */
export function reviewUpsellEligible(totals: SessionUsageTotals): boolean {
  if (totals.totalSessions <= 12) return false;
  if (totals.recentSessions <= 4) return false;
  if (totals.editsAccepted < 4 && totals.editsAutoAccepted < 10) return false;
  if (totals.editsDeclined > 1) return false;
  return true;
}
