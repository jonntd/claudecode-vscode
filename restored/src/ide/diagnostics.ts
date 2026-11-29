/**
 * diagnostics —— 诊断收集/等待收敛/流式广播/hook 注入（原始符号: 131167-131519 区间）。
 *
 * 组件：
 *   - `tXe` → waitForDiagnosticsSettle：诊断收敛状态机
 *     （首次 update 前等 f0=750ms；收到 update 且仍有新诊断→quiet 窗（min 150ms）续等；
 *      无 update→"no-update"；硬上限 QZe=1500（可见编辑器）/eXe=1000（不可见））
 *   - `m0`  → collectDiagnostics：{uri, linesInFile, diagnostics[]} JSON 形状
 *   - `Iv/aXe` → WSL 路径解析（wslpath -w，经 reg.exe 探测 Lxss 存在性并 memo）
 *   - `Z_`  → DiagnosticStreamManager：单例，把 onDidChangeDiagnostics 推给已注册客户端
 *   - `Dte` → DiagnosticsHook：PreToolUse 抓基线（Edit/MultiEdit/Write 的 file_path），
 *     PostToolUse 等新诊断 → `<ide_diagnostics>` additionalContext
 *   - `lXe` → registerDiagnosticsTool：向 MCP server 注册 getDiagnostics 工具（只读）
 *   - `Lte` → DiffPanelRegistry：diff 面板 pending 接受登记（token 校验防错配）
 *
 * 可观察字符串照录：getDiagnostics 工具描述、<ide_diagnostics> 标签、
 * stop 原因文案（"stopped when the editor published them" 等）。
 */

import * as childProcess from "child_process";
import * as vscode from "vscode";
import { SCHEME } from "../constants";

/** 时钟抽象（原 iw：monotonicNow + unref setTimeout） */
export interface DiagnosticsClock {
  monotonicNow(): number;
  setTimeout(fn: () => void, ms: number): NodeJS.Timeout;
}

const defaultClock: DiagnosticsClock = {
  monotonicNow: () => performance.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms).unref(),
};

/** 收敛等待常量（原始 QZe/eXe/f0/Ite） */
const CAP_VISIBLE_MS = 1500;
const CAP_HIDDEN_MS = 1000;
const INITIAL_SETTLE_MS = 750;
const QUIET_WINDOW_MS = 150;

export interface DiagnosticSnapshot {
  uri: string;
  linesInFile?: number;
  diagnostics: Array<{
    message: string;
    severity: string;
    range: { start: { line: number; character: number }; end: { line: number; character: number } };
    source?: string;
    code?: string;
  }>;
}

export type StopReason = "update" | "no-update" | "quiet" | "cap";

/** `tXe`：等待诊断收敛 */
export async function waitForDiagnosticsSettle(options: {
  uri: string;
  subscribe: (callback: (uris: string[]) => void) => vscode.Disposable;
  readNew: () => DiagnosticSnapshot[];
  capMs: number;
  clock?: DiagnosticsClock;
}): Promise<{ newDiagnostics: DiagnosticSnapshot[]; stop: StopReason; elapsedMs: number }> {
  const clock = options.clock ?? defaultClock;
  const startedAt = clock.monotonicNow();
  let resolveWait: (reason: string) => void = () => {};
  const subscription = options.subscribe((uris) => {
    if (uris.includes(options.uri)) resolveWait("update");
  });
  let capped = false;
  let capTimeout: NodeJS.Timeout | undefined;
  let quietTimeout: NodeJS.Timeout | undefined;
  try {
    capTimeout = clock.setTimeout(() => {
      capped = true;
      resolveWait("timeout");
    }, options.capMs);
    let quietDelay = INITIAL_SETTLE_MS;
    let quietStop: StopReason = "no-update";
    for (;;) {
      const reason = capped
        ? "timeout"
        : await new Promise<string>((resolve) => {
            resolveWait = resolve;
            quietTimeout = clock.setTimeout(() => resolve("timeout"), quietDelay);
          });
      clearTimeout(quietTimeout);
      const newDiagnostics = options.readNew();
      const remaining = INITIAL_SETTLE_MS - (clock.monotonicNow() - startedAt);
      if (reason === "update" && (newDiagnostics.length === 0 || remaining > 0)) {
        quietDelay = Math.max(QUIET_WINDOW_MS, remaining);
        quietStop = "quiet";
        continue;
      }
      return {
        newDiagnostics,
        stop: reason === "update" ? "update" : capped ? "cap" : quietStop,
        elapsedMs: Math.round(clock.monotonicNow() - startedAt),
      };
    }
  } finally {
    clearTimeout(quietTimeout);
    clearTimeout(capTimeout);
    subscription.dispose();
  }
}

/** stop 原因 → 日志文案（原文照录） */
export function stopReasonText(stop: StopReason, capMs: number): string {
  switch (stop) {
    case "update":
      return "stopped when the editor published them";
    case "no-update":
      return `stopped: the editor sent no update for the file within ${INITIAL_SETTLE_MS}ms`;
    case "quiet":
      return `stopped: no diagnostics update for the file for at least ${QUIET_WINDOW_MS}ms, and ${INITIAL_SETTLE_MS}ms had passed`;
    case "cap":
      return `stopped at the ${capMs}ms wait limit`;
  }
}

/** `nXe`：Diagnostic.code → string */
function codeToString(code: vscode.Diagnostic["code"]): string | undefined {
  if (code === undefined || code === null) return undefined;
  if (typeof code === "object") return String((code as { value: unknown }).value);
  return String(code);
}

/** `Rfr`：Diagnostic → JSON 形状 */
function serializeDiagnostics(diagnostics: readonly vscode.Diagnostic[]): DiagnosticSnapshot["diagnostics"] {
  return diagnostics.map((diagnostic) => ({
    message: diagnostic.message,
    severity: vscode.DiagnosticSeverity[diagnostic.severity],
    range: {
      start: { line: diagnostic.range.start.line, character: diagnostic.range.start.character },
      end: { line: diagnostic.range.end.line, character: diagnostic.range.end.character },
    },
    source: diagnostic.source,
    code: codeToString(diagnostic.code),
  }));
}

/** `Ofr`：文件行数（打开的文档才有） */
function linesInFile(uri: vscode.Uri): number | undefined {
  try {
    return vscode.workspace.textDocuments.find((document) => document.uri.toString() === uri.toString())?.lineCount;
  } catch {
    return undefined;
  }
}

// -- WSL 路径解析（原始 Afr/xfr/rXe/aXe/Iv） --------------------------------

const regQueryOptions = { encoding: "utf8" as const, stdio: ["ignore", "pipe", "ignore"] as ["ignore", "pipe", "ignore"], windowsHide: true, timeout: 10000 };
const LXSS_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss";
const CURRENT_VERSION_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion";
let wslPresence: "present" | "absent" | "unknown" | undefined;

function system32Binary(name: string): string {
  return `${process.env.SYSTEMROOT || "C:\\Windows"}\\System32\\${name}`;
}

function isExecCodeError(error: unknown): error is { code: string } {
  return error instanceof Error && "code" in error && typeof (error as { code: unknown }).code === "string";
}

/** `xfr`：注册表探测 WSL 发行版存在性（present/absent/unknown） */
function probeWslPresence(execFileSync: typeof childProcess.execFileSync): "present" | "absent" | "unknown" {
  const query = (args: string[]): { kind: "answered"; output: string } | { kind: "unanswered" } | { kind: "rejected" } => {
    try {
      return { kind: "answered", output: execFileSync(system32Binary("reg.exe"), args, regQueryOptions) as unknown as string };
    } catch (error) {
      return isExecCodeError(error) ? { kind: "unanswered" } : { kind: "rejected" };
    }
  };
  const lxss = query(["query", LXSS_KEY, "/v", "DefaultDistribution"]);
  if (lxss.kind === "answered" && lxss.output.includes("DefaultDistribution")) return "present";
  if (lxss.kind === "unanswered") return "unknown";
  const currentVersion = query(["query", CURRENT_VERSION_KEY]);
  return currentVersion.kind === "answered" && currentVersion.output.toLowerCase().includes("\\currentversion") ? "absent" : "unknown";
}

/** `Afr`：带 memo 的探测 */
function wslPresenceMemoized(execFileSync: typeof childProcess.execFileSync): "present" | "absent" | "unknown" {
  if (wslPresence === undefined) wslPresence = probeWslPresence(execFileSync);
  return wslPresence;
}

const WSL_PROBE_RETRYABLE = new Set(["ENOENT", "EACCES", "EPERM"]);

/** `aXe`：/linux/path → wslpath -w 的 Windows 路径（file:// URI 先解码） */
export function toWindowsWslPath(pathOrUri: string, execFileSync: typeof childProcess.execFileSync = childProcess.execFileSync): string {
  let target = pathOrUri;
  if (pathOrUri.startsWith("file://")) {
    target = pathOrUri.substring(7);
    target = target.replace(/^\/([a-zA-Z])%3[aA](?=\/|$)/, "/$1:");
  }
  if (!target.startsWith("/") || /^\/[a-zA-Z]:/.test(target)) return pathOrUri;
  if (target.includes("\x00")) return pathOrUri;
  if (wslPresenceMemoized(execFileSync) === "absent") return pathOrUri;
  try {
    return execFileSync(system32Binary("wsl.exe"), ["-e", "wslpath", "-w", target], {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
      timeout: 10000,
    }).trim();
  } catch (error) {
    if (isExecCodeError(error) && WSL_PROBE_RETRYABLE.has(error.code)) wslPresence = "absent";
    return pathOrUri;
  }
}

/** `Iv`：路径/file URI → 规范 vscode.Uri（win32 先过 WSL 解析） */
export function fileUriWithWsl(pathOrUri: string): vscode.Uri {
  if (process.platform === "win32") {
    const resolved = toWindowsWslPath(pathOrUri);
    return resolved.startsWith("file://") ? vscode.Uri.parse(resolved) : vscode.Uri.file(resolved);
  }
  return vscode.Uri.parse(pathOrUri);
}

/** `m0`：收集诊断（指定 uri 或全部），输出 {uri, linesInFile, diagnostics[]} */
export function collectDiagnostics(uri?: string): DiagnosticSnapshot[] {
  const entries: Array<[vscode.Uri, readonly vscode.Diagnostic[]]> = uri
    ? (() => {
        const resolved = fileUriWithWsl(uri);
        return [[resolved, vscode.languages.getDiagnostics(resolved)] as [vscode.Uri, readonly vscode.Diagnostic[]]];
      })()
    : (vscode.languages.getDiagnostics() as Array<[vscode.Uri, readonly vscode.Diagnostic[]]>);
  return entries.map(([entryUri, diagnostics]) => ({
    uri: entryUri.toString(true),
    linesInFile: linesInFile(entryUri),
    diagnostics: serializeDiagnostics(diagnostics),
  }));
}

// -- DiagnosticStreamManager（原始 Z_） --------------------------------------

/** `Z_`：诊断变化 → 已注册客户端单例广播 */
export class DiagnosticStreamManager {
  private static instance: DiagnosticStreamManager | undefined;
  private listener: vscode.Disposable | undefined;
  private clients = new Map<string, (uris: string[]) => void>();
  private clientCounter = 0;

  constructor(private output: { info(...parts: unknown[]): void; error(...parts: unknown[]): void }) {}

  static getInstance(output: DiagnosticStreamManager["output"]): DiagnosticStreamManager {
    if (!DiagnosticStreamManager.instance) DiagnosticStreamManager.instance = new DiagnosticStreamManager(output);
    return DiagnosticStreamManager.instance;
  }

  registerClient(notify: (uris: string[]) => void): string {
    const id = `client_${this.clientCounter++}`;
    this.clients.set(id, notify);
    this.startStreaming();
    return id;
  }

  unregisterClient(id: string): void {
    if (this.clients.delete(id)) {
      this.output.info(`[DiagnosticStreamManager] Unregistered client ${id}. Total clients: ${this.clients.size}`);
      if (this.clients.size === 0) this.stopStreaming();
    }
  }

  private startStreaming(): void {
    if (!this.listener) {
      this.listener = vscode.languages.onDidChangeDiagnostics((event) => {
        this.notifyDiagnosticsChanged(event.uris);
      });
      this.output.info("[DiagnosticStreamManager] Started streaming diagnostics");
    }
  }

  private stopStreaming(): void {
    if (this.listener) {
      this.listener.dispose();
      this.listener = undefined;
      this.output.info("[DiagnosticStreamManager] Stopped streaming diagnostics");
    }
  }

  private notifyDiagnosticsChanged(uris: readonly vscode.Uri[]): void {
    if (this.clients.size === 0) return;
    const uriStrings = uris.map((uri) => uri.toString());
    this.output.info(
      `[DiagnosticStreamManager] Notifying ${this.clients.size} clients about diagnostics change for ${uris.length} files`,
    );
    this.clients.forEach((notify, id) => {
      try {
        notify(uriStrings);
      } catch (error) {
        this.output.error(`[DiagnosticStreamManager] Error notifying client ${id}: ${error}`);
      }
    });
  }

  dispose(): void {
    this.clients.clear();
    this.stopStreaming();
  }
}

// -- DiagnosticsHook（原始 Dte） ---------------------------------------------

interface HookEvent {
  hook_event_name: string;
  tool_name?: string;
  tool_input?: { file_path?: string };
}

export interface HookResult {
  continue: boolean;
  hookSpecificOutput?: { hookEventName: string; additionalContext: string };
}

/** `Dte`：PreToolUse 基线 / PostToolUse 新诊断注入 */
export class DiagnosticsHook {
  private baselineDiagnostics = new Map<string, DiagnosticSnapshot[]>();

  constructor(private logger: { log(message: string): void; error(message: string): void }) {}

  /** PreToolUse：抓取基线（返回 {continue:true} 放行） */
  async captureBaseline(event: HookEvent): Promise<HookResult> {
    try {
      if (event.hook_event_name !== "PreToolUse") return { continue: true };
      const filePath = this.extractFilePath(event);
      if (filePath && typeof filePath === "string") {
        const baseline = collectDiagnostics(filePath);
        this.baselineDiagnostics.set(filePath, baseline);
        this.logger.log(`[DiagnosticTracking] Captured baseline diagnostics for ${filePath}: ${baseline.length} files`);
      }
    } catch (error) {
      this.logger.error(`[DiagnosticTracking] Error capturing baseline diagnostics: ${error}`);
    }
    return { continue: true };
  }

  /** PostToolUse：等新诊断 → `<ide_diagnostics>` 上下文注入 */
  async findDiagnosticsProblems(event: HookEvent): Promise<HookResult> {
    try {
      if (event.hook_event_name !== "PostToolUse") return { continue: true };
      const filePath = this.extractFilePath(event);
      if (filePath && typeof filePath === "string") {
        const uri = vscode.Uri.file(filePath);
        const isVisible = vscode.window.visibleTextEditors.some((editor) => editor.document.uri.toString() === uri.toString());
        const baseline = this.baselineDiagnostics.get(filePath) || [];
        const capMs = isVisible ? CAP_VISIBLE_MS : CAP_HIDDEN_MS;
        const { newDiagnostics, stop, elapsedMs } = await waitForDiagnosticsSettle({
          uri: fileUriWithWsl(filePath).toString(),
          subscribe: (callback) =>
            vscode.languages.onDidChangeDiagnostics((change) => callback(change.uris.map((item) => item.toString()))),
          readNew: () => this.findNewDiagnostics(baseline, collectDiagnostics(filePath)).filter((snapshot) => snapshot.diagnostics.length > 0),
          capMs,
        });
        this.baselineDiagnostics.delete(filePath);
        const reason = stopReasonText(stop, capMs);
        if (newDiagnostics.length > 0) {
          const count = newDiagnostics.flatMap((snapshot) => snapshot.diagnostics).length;
          this.logger.log(`[DiagnosticTracking] Found ${count} new diagnostics for ${filePath} after ${elapsedMs}ms (${reason})`);
          return {
            continue: true,
            hookSpecificOutput: {
              hookEventName: "PostToolUse",
              additionalContext: `<ide_diagnostics>${this.formatDiagnosticsSummary(newDiagnostics)}</ide_diagnostics>`,
            },
          };
        }
        this.logger.log(`[DiagnosticTracking] No new diagnostics found for ${filePath} after ${elapsedMs}ms (${reason})`);
      }
    } catch (error) {
      this.logger.error(`[DiagnosticTracking] Error tracking post-tool diagnostics: ${error}`);
    }
    return { continue: true };
  }

  /** 仅 Edit/MultiEdit/Write 的 file_path */
  private extractFilePath(event: HookEvent): string | undefined {
    if (event.hook_event_name === "PreToolUse" || event.hook_event_name === "PostToolUse") {
      if (event.tool_name === "Edit" || event.tool_name === "MultiEdit" || event.tool_name === "Write") {
        return event.tool_input?.file_path;
      }
    }
    return undefined;
  }

  /** 基线对比：新文件或行数漂移容忍内的全新诊断 */
  private findNewDiagnostics(baseline: DiagnosticSnapshot[], current: DiagnosticSnapshot[]): DiagnosticSnapshot[] {
    const added: DiagnosticSnapshot[] = [];
    for (const snapshot of current) {
      const before = baseline.find((item) => item.uri === snapshot.uri);
      if (!before) {
        added.push(snapshot);
      } else {
        const lineDrift =
          before.linesInFile !== undefined && snapshot.linesInFile !== undefined
            ? Math.abs(before.linesInFile - snapshot.linesInFile)
            : 0;
        const newOnes = snapshot.diagnostics.filter(
          (diagnostic) => !before.diagnostics.some((existing) => this.areDiagnosticsEqual(diagnostic, existing, lineDrift)),
        );
        if (newOnes.length > 0) added.push({ uri: snapshot.uri, linesInFile: snapshot.linesInFile, diagnostics: newOnes });
      }
    }
    return added;
  }

  /** 行号漂移容忍内的同一条诊断 */
  private areDiagnosticsEqual(a: DiagnosticSnapshot["diagnostics"][number], b: DiagnosticSnapshot["diagnostics"][number], drift: number): boolean {
    const startDrift = Math.abs((a.range?.start?.line ?? 0) - (b.range?.start?.line ?? 0));
    const endDrift = Math.abs((a.range?.end?.line ?? 0) - (b.range?.end?.line ?? 0));
    return (
      a.message === b.message &&
      a.severity === b.severity &&
      a.source === b.source &&
      a.code === b.code &&
      startDrift <= drift &&
      endDrift <= drift &&
      a.range?.start?.character === b.range?.start?.character &&
      a.range?.end?.character === b.range?.end?.character
    );
  }

  private formatDiagnosticsSummary(snapshots: DiagnosticSnapshot[]): string {
    const items = snapshots.flatMap((snapshot) =>
      snapshot.diagnostics.map((diagnostic) => ({
        filePath: this.normalizeFileUri(snapshot.uri),
        line: diagnostic.range?.start?.line !== undefined ? diagnostic.range.start.line + 1 : 0,
        column: diagnostic.range?.start?.character !== undefined ? diagnostic.range.start.character + 1 : 0,
        message: diagnostic.message,
        code: diagnostic.code || "",
        severity: diagnostic.severity || "",
      })),
    );
    return JSON.stringify(items, null, 2);
  }

  /** 剥掉 file:// 与本扩展虚拟 scheme 前缀 */
  private normalizeFileUri(uri: string): string {
    const prefixes = ["file://", `${SCHEME.FS_LEFT}:`, `${SCHEME.FS_RIGHT}:`];
    for (const prefix of prefixes) {
      if (uri.startsWith(prefix)) return uri.slice(prefix.length);
    }
    return uri;
  }
}

// -- getDiagnostics 工具注册（原始 Pfr/Ifr/lXe） -------------------------------

export const GET_DIAGNOSTICS_TOOL_NAME = "getDiagnostics";
export const GET_DIAGNOSTICS_TOOL_DESCRIPTION =
  "Get the errors, warnings and other diagnostics VS Code currently shows in its Problems panel, including those for unsaved changes in open editors. Returns a JSON array with one entry per file. Pass `uri` to check one file, or omit it to get every file VS Code currently has diagnostics for. Many language extensions only analyze open files, so a missing file or an empty list can mean the file has not been checked, not that it is clean.";

/** MCP server 注册器的最小形状（真实实现来自 vendor @modelcontextprotocol/sdk） */
export interface McpServerRegisterLike {
  registerTool(
    name: string,
    definition: {
      description: string;
      inputSchema: Record<string, unknown>;
      annotations?: { title?: string; readOnlyHint?: boolean };
    },
    handler: (args: unknown, extra: unknown) => Promise<unknown>,
  ): void;
}

/** `lXe`：注册只读 getDiagnostics 工具 */
export function registerDiagnosticsTool(server: McpServerRegisterLike, handler: (args: { uri?: string }) => Promise<unknown>): void {
  server.registerTool(
    GET_DIAGNOSTICS_TOOL_NAME,
    {
      description: GET_DIAGNOSTICS_TOOL_DESCRIPTION,
      inputSchema: {
        uri: { type: "string", optional: true },
      },
      annotations: { title: "Get diagnostics", readOnlyHint: true },
    },
    handler as (args: unknown, extra: unknown) => Promise<unknown>,
  );
}

// -- DiffPanelRegistry（原始 Lte） --------------------------------------------

export interface PendingDiffHandle {
  accept(): void;
}

/** `Lte`：diff 面板 pending 接受登记（accept 命令带 token 防错配） */
export class DiffPanelRegistry {
  private pending = new Map<string, { handle: PendingDiffHandle; token: string }>();

  private key(sessionId: string, filePath: string): string {
    return `${sessionId}\x00${filePath}`;
  }

  register(sessionId: string, filePath: string, handle: PendingDiffHandle, token: string): void {
    this.pending.set(this.key(sessionId, filePath), { handle, token });
  }

  unregister(sessionId: string, filePath: string, handle: PendingDiffHandle): void {
    const key = this.key(sessionId, filePath);
    if (this.pending.get(key)?.handle === handle) this.pending.delete(key);
  }

  /** 清掉某文件的全部登记（文件被外部改动时） */
  unregisterFile(filePath: string): void {
    const suffix = "\x00" + filePath;
    for (const key of [...this.pending.keys()]) {
      if (key.endsWith(suffix)) this.pending.delete(key);
    }
  }

  accept(sessionId: string, filePath: string, token: string): boolean {
    const entry = this.pending.get(this.key(sessionId, filePath));
    if (!entry || entry.token !== token) return false;
    entry.handle.accept();
    return true;
  }
}
