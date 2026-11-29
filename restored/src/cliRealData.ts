/**
 * cliRealData —— 桥接宿主的真 CLI 数据源。
 *
 * webviewProtocol.ts 的静态 stub 之外，以下请求走真实 CLI / git：
 *   list_plugins / list_marketplaces —— `claude plugin …` + 原版响应映射器
 *   get_mcp_servers —— `claude mcp list` 文本输出解析（原版走 SDK query，
 *                      桥接无 query 通道，用 CLI 自带的健康检查结果代偿）
 *   check_git_status —— `git status --porcelain -uno`（changedFiles 即原始行）
 *
 * 任何失败都由调用方回退到空态 stub——绝不把异常抛给 webview。
 * 响应形状受 protocol.test.ts 契约测试保护（对应原版 $9e / buildMarketplaceSource
 * / KX / $a 等映射器，从 extension.js 逆向提取）。
 */

import { execFile } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { resolveClaudeBinary } from "./cliChannel";

/** 可注入的命令执行器（测试桩替换用） */
export type Runner = (
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
) => Promise<{ code: number; stdout: string; stderr: string }>;

const PLUGIN_TIMEOUT_MS = 30_000; // 原版 dor：local 插件命令超时
const GIT_TIMEOUT_MS = 10_000;

function defaultRunner(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        // execFile：非零退出走 error（带 stdout/stderr 附着）；超时同样走 error
        const code = error && typeof (error as { code?: unknown }).code === "number" ? ((error as { code: number }).code) : error ? 1 : 0;
        resolve({ code, stdout: String(stdout ?? ""), stderr: String(stderr ?? "") });
      },
    );
  });
}

async function runClaude(args: string[], cwd: string, runner: Runner): Promise<string> {
  const bin = resolveClaudeBinary();
  if (!bin) throw Error("claude CLI not found");
  const result = await runner(bin, args, cwd, PLUGIN_TIMEOUT_MS);
  if (result.code !== 0) {
    throw Error(`claude ${args.join(" ")} exited ${result.code}: ${result.stderr.slice(0, 200)}`);
  }
  return result.stdout;
}

// ── 原版净化器等体 ──────────────────────────────────────────────────────────

/** 原版 Rer：双向/隔离控制字符（防 CLI 输出里的 RTL 覆盖攻击面） */
const BIDI_CHARS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * 原版 $a/TX 等体：递归净化对象树内所有字符串。
 * 原版仅净化 Rer 匹配的字符（TX 本身不做控制字符转义，$a 的 t 即恒等包装
 * Rer 替换）。桥接在此之上补充 NUL/DEL 等裸控制字符的转义，避免其进入
 * webview 渲染层。
 */
export function sanitizeDeep(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(BIDI_CHARS, (n) => `\\u${n.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`)
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, (n) => `\\u${n.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`);
  }
  if (Array.isArray(value)) return value.map(sanitizeDeep);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = sanitizeDeep(v);
    return out;
  }
  return value;
}

// ── 插件/市场映射器（原版 $9e / available 映射 / buildMarketplaceSource 等体）──

const KNOWN_SCOPES = new Set(["user", "project", "local", "managed"]); // IJ

// 原版 ror（bundle:119179）的判定链：内建插件（Jrr/N9e）、marketplace 为
// "builtin"（L9e）、scope 不在 IJ、或 projectPath 不属于本次工作区 → scope 不下发。
// 此前只实现了「scope 在已知集合内」一条 → 内建插件与别的工作区的 project 作用域
// 插件会被误下发 scope，面板按 scope 分组时错位。
const BUILTIN_MARKETPLACES = new Set(["inline", "skills-dir", "synced"]); // eF / Zrr / RJ
const BUILTIN_MARKETPLACE = "builtin"; // L9e

/** 原版 OJ：插件 id 的 marketplace 段（最后一个 "@" 之后；空段视作无） */
function marketplaceOfPluginId(id: string): string | undefined {
  const at = id.lastIndexOf("@");
  if (at < 0) return undefined;
  const name = id.slice(at + 1);
  return name === "" ? undefined : name;
}

/** 原版 Jrr + N9e：内建 / skills-dir / synced 来源判定 */
function isBuiltinPluginId(id: string): boolean {
  const marketplace = marketplaceOfPluginId(id);
  if (marketplace !== undefined && BUILTIN_MARKETPLACES.has(marketplace)) return true;
  if (id.includes("@")) return false;
  return id.startsWith("inline[") || id.startsWith("synced[");
}

/** 原版 oor：resolve + NFC + 去尾斜杠（归一结果长度 ≤1 时保留）后比较同一目录 */
function sameDirectory(a: string, b: string): boolean {
  const normalize = (value: string): string => {
    const resolved = path.resolve(value).normalize("NFC");
    return resolved.length > 1 ? resolved.replace(/\/+$/, "") : resolved;
  };
  return normalize(a) === normalize(b);
}

/** 原版 ror(e, t)：e = CLI installed 条目，t = 本次 cwd */
function pluginScope(raw: Record<string, unknown>, cwd?: string): string | undefined {
  const id = typeof raw.id === "string" ? raw.id : "";
  const scope = typeof raw.scope === "string" ? raw.scope : undefined;
  if (isBuiltinPluginId(id)) return undefined;
  if (marketplaceOfPluginId(id) === BUILTIN_MARKETPLACE) return undefined;
  if (scope === undefined || !KNOWN_SCOPES.has(scope)) return undefined;
  if (raw.projectPath !== undefined && (cwd === undefined || !sameDirectory(String(raw.projectPath), cwd))) {
    return undefined;
  }
  return scope;
}

/** 原版 buildMarketplaceSource(KX(r))：市场源对象归一 */
function marketplaceSource(raw: Record<string, unknown>): Record<string, unknown> {
  switch (raw.source) {
    case "github": return { source: "github", repo: (raw.repo as string) ?? "" };
    case "git": return { source: "git", url: (raw.url as string) ?? "" };
    case "url": return { source: "url", url: (raw.url as string) ?? "" };
    case "directory": return { source: "directory", path: (raw.path as string) ?? "" };
    case "file": return { source: "file", path: (raw.path as string) ?? "" };
    case "npm": return { source: "npm", package: (raw.package as string) ?? "" };
    default: return { source: "url", url: "" };
  }
}

/** 原版 $9e 等体：CLI installed 条目 → webview 行形状（name/manifest/path/source/…） */
export function mapInstalledPlugin(raw: Record<string, unknown>, cwd?: string): Record<string, unknown> {
  const name = sanitizeDeep(raw.id) as string;
  return {
    name,
    manifest: { name, version: sanitizeDeep(raw.version) },
    path: sanitizeDeep(raw.installPath),
    source: name,
    enabled: raw.enabled,
    // 原版 ror：见上方 pluginScope（内建/builtin/未知 scope/别的工作区 → 不下发）
    scope: pluginScope(raw, cwd),
    projectPath: raw.projectPath,
    ...(raw.projectEnabled === true && { projectEnabled: true }),
    ...(raw.hasUserConfig === true && { hasUserConfig: true }),
    mcpServers: sanitizeDeep(raw.mcpServers),
    errors: sanitizeDeep(raw.errors),
    notes: sanitizeDeep(raw.notes),
  };
}

/** 原版 available 映射等体：entry{name,description} + pluginId/marketplaceName/source/installCount */
export function mapAvailablePlugin(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    entry: { name: sanitizeDeep(raw.name), description: sanitizeDeep(raw.description) },
    marketplaceName: sanitizeDeep(raw.marketplaceName),
    pluginId: sanitizeDeep(raw.pluginId),
    isInstalled: false,
    source: sanitizeDeep(raw.source),
    installCount: raw.installCount,
  };
}

/** 原版 list_marketplaces 映射等体：{name, config:{source, installLocation}, counts} */
export function mapMarketplace(raw: Record<string, unknown>): Record<string, unknown> {
  const name = sanitizeDeep(raw.name) as string;
  return {
    name,
    config: { source: marketplaceSource(raw), installLocation: sanitizeDeep(raw.installLocation) },
    pluginCount: 0,
    installedCount: 0,
  };
}

// ── 真实数据源 ──────────────────────────────────────────────────────────────

/**
 * `claude plugin list --json`（不带 --available 时 CLI 返回裸数组；
 * 带 --available 时返回 {installed, available} 信封——与原版行为一致）。
 */
export async function listPluginsReal(
  cwd: string,
  includeAvailable: boolean,
  runner: Runner = defaultRunner,
): Promise<{ available: unknown[]; installed: unknown[] }> {
  const args = includeAvailable ? ["plugin", "list", "--available", "--json"] : ["plugin", "list", "--json"];
  const parsed = JSON.parse(await runClaude(args, cwd, runner)) as unknown;
  if (includeAvailable) {
    const envelope = (parsed ?? {}) as { installed?: unknown[]; available?: unknown[] };
    return {
      installed: (Array.isArray(envelope.installed) ? envelope.installed : []).map((i) => mapInstalledPlugin(i as Record<string, unknown>, cwd)),
      available: (Array.isArray(envelope.available) ? envelope.available : []).map((a) => mapAvailablePlugin(a as Record<string, unknown>)),
    };
  }
  const list = Array.isArray(parsed) ? parsed : [];
  return {
    installed: list.map((i) => mapInstalledPlugin(i as Record<string, unknown>, cwd)),
    available: [],
  };
}

/** `claude plugin marketplace list --json` → 原版 {name, config, …} 行形状 */
export async function listMarketplacesReal(
  cwd: string,
  runner: Runner = defaultRunner,
): Promise<Array<Record<string, unknown>>> {
  const parsed = JSON.parse(await runClaude(["plugin", "marketplace", "list", "--json"], cwd, runner)) as unknown;
  const list = Array.isArray(parsed) ? parsed : [];
  return list.map((m) => mapMarketplace(m as Record<string, unknown>));
}

/**
 * `claude mcp list` 文本输出解析：
 *   "name: <cmd> (TYPE) - ✔ Connected" / "name: <cmd> (TYPE) - ✘ Failed to connect — …"
 * 不匹配的行跳过；解析不出任何条目时返回空数组。
 */
export function parseMcpListOutput(stdout: string): Array<Record<string, unknown>> {
  const servers: Array<Record<string, unknown>> = [];
  for (const line of stdout.split("\n")) {
    const m = /^([^\s:]+):\s+.*?\s+-\s+(✔|✘)\s+(.*)$/.exec(line.trim());
    if (!m) continue;
    const type = /\((\w+)\)\s+-/.exec(line)?.[1]?.toLowerCase() ?? "stdio";
    servers.push({
      name: m[1],
      type,
      status: m[2] === "✔" ? "connected" : "failed",
      enabled: true,
    });
  }
  return servers;
}

export async function getMcpServersReal(
  cwd: string,
  runner: Runner = defaultRunner,
): Promise<Array<Record<string, unknown>>> {
  return parseMcpListOutput(await runClaude(["mcp", "list"], cwd, runner));
}

/**
 * `git status --porcelain -uno`（与原版一致：不列未跟踪文件）。
 * changedFiles 即原始 porcelain 行——webview 按 substring(0,2)/substring(3) 切分。
 */
export async function checkGitStatusReal(
  cwd: string,
  runner: Runner = defaultRunner,
): Promise<{ couldNotCheck?: boolean; reason?: string; isClean?: boolean; changedFiles?: string[] }> {
  const probe = await runner("git", ["rev-parse", "--is-inside-work-tree"], cwd, GIT_TIMEOUT_MS);
  if (probe.code !== 0) {
    return { couldNotCheck: true, reason: "Not a git repository" };
  }
  const status = await runner("git", ["status", "--porcelain", "-uno"], cwd, GIT_TIMEOUT_MS);
  if (status.code !== 0) {
    return { couldNotCheck: true, reason: status.stderr.split("\n")[0]?.slice(0, 200) || "git status failed" };
  }
  const changedFiles = status.stdout.split("\n").filter((l) => l.length > 0);
  return { isClean: changedFiles.length === 0, changedFiles };
}

// ── 会话列表（~/.claude/projects/<encoded-cwd>/*.jsonl）──────────────────────

/**
 * CLI 项目目录编码：realpath 后 [/.] → "-"。
 * 例：/tmp/x（macOS 上 /tmp 符号链接 /private/tmp）→ "-private-tmp-x"；
 *    /Users/u/a.b/c → "-Users-u-a-b-c"。
 */
export function encodeClaudeProjectDir(cwd: string): string {
  let real = cwd;
  try { real = fs.realpathSync(cwd); } catch { /* 目录不存在时用原路径 */ }
  return path.resolve(real).replace(/[\/.]/g, "-");
}

/** 会话行形状（D0.fromServer 直接读取的字段；缺省项由 webview 兜底） */
export interface SessionListItem {
  id: string;
  isCurrentWorkspace: boolean;
  archived: boolean;
  unreadable?: true;
  summary?: string;
  customTitle?: string;
  lastActivity: number;
  fileSize: number;
}

const SESSION_HEAD_SCAN_BYTES = 64 * 1024;
const SESSION_SUMMARY_CAP = 2000;

/** 扫描 jsonl 头部：CLI 写入的 summary 行优先，否则取首条 user 消息文本 */
function scanSessionHead(file: string): { summary?: string; unreadable?: boolean } {
  let head: string;
  try {
    const fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(SESSION_HEAD_SCAN_BYTES);
    const bytes = fs.readSync(fd, buf, 0, SESSION_HEAD_SCAN_BYTES, 0);
    fs.closeSync(fd);
    head = buf.subarray(0, bytes).toString("utf8");
  } catch {
    return { unreadable: true };
  }
  let summary: string | undefined;
  let firstUser: string | undefined;
  let sawValidLine = false;
  for (const line of head.split("\n")) {
    if (!line.trim()) continue;
    let entry: Record<string, unknown>;
    try { entry = JSON.parse(line) as Record<string, unknown>; } catch { continue; }
    sawValidLine = true;
    if (entry.type === "summary" && typeof entry.summary === "string" && summary === undefined) {
      summary = entry.summary;
      continue;
    }
    if (entry.type === "user" && firstUser === undefined) {
      const message = entry.message as { content?: unknown } | undefined;
      const content = message?.content;
      if (typeof content === "string") firstUser = content;
      else if (Array.isArray(content)) {
        const text = content.find((b) => (b as { type?: string })?.type === "text");
        if (text && typeof (text as { text?: unknown }).text === "string") firstUser = (text as { text: string }).text;
      }
    }
    if (summary !== undefined) break; // summary 行最权威，拿到即止
  }
  if (!sawValidLine) return { unreadable: true };
  if (summary === undefined && firstUser !== undefined) {
    summary = firstUser.length > SESSION_SUMMARY_CAP ? firstUser.slice(0, SESSION_SUMMARY_CAP) : firstUser;
  }
  return { summary };
}

/**
 * 真实会话列表：~/.claude/projects/<encoded-cwd>/*.jsonl，按 mtime 倒序。
 * 只列当前工作区（folderKey 语义与原版一致）；空目录/无 .claude → 空数组。
 */
export async function listSessionsReal(
  cwd: string,
  claudeDir = path.join(os.homedir(), ".claude"),
): Promise<{ sessions: SessionListItem[]; folderKey: string }> {
  const dir = path.join(claudeDir, "projects", encodeClaudeProjectDir(cwd));
  let names: string[];
  try { names = fs.readdirSync(dir); } catch { return { sessions: [], folderKey: cwd }; }
  // 元数据（rename/archive 持久化）
  const meta = loadSessionMeta(claudeDir, cwd);
  const archivedSet = new Set(meta.archived);
  const sessions: SessionListItem[] = [];
  for (const name of names) {
    if (!name.endsWith(".jsonl")) continue;
    const full = path.join(dir, name);
    let stat: fs.Stats;
    try { stat = fs.statSync(full); } catch { continue; }
    if (!stat.isFile()) continue;
    const id = name.slice(0, -".jsonl".length);
    const head = scanSessionHead(full);
    const customTitle = meta.titles[id];
    sessions.push({
      id,
      isCurrentWorkspace: true,
      archived: archivedSet.has(id),
      ...(head.unreadable && { unreadable: true as const }),
      ...(head.summary !== undefined && { summary: head.summary }),
      ...(customTitle !== undefined && { customTitle }),
      lastActivity: stat.mtimeMs,
      fileSize: stat.size,
    });
  }
  sessions.sort((a, b) => b.lastActivity - a.lastActivity);
  return { sessions, folderKey: cwd };
}

// ── 会话转录（get_session_request → 真实 jsonl → host 消息形状）──────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** host 消息形状（原版 qWt/y6 等体：扁平链，parentUuid 已解析掉） */
export interface HostTranscriptMessage {
  type: "user" | "assistant";
  uuid: string;
  session_id?: string;
  message?: unknown;
  parent_tool_use_id: null;
  timestamp?: string;
  isSynthetic?: true;
  isCompactSummary?: true;
  isQueuedCommand?: true;
  queuedCommandEntry?: { uuid: string; attachment: unknown };
  isCompletedLocalCommand?: true;
  interruptedByShutdown?: true;
  toolDenialUnanswered?: unknown;
  origin?: unknown;
}

interface SessionRecord {
  type?: string;
  uuid?: string;
  parentUuid?: string;
  sessionId?: string;
  timestamp?: string;
  message?: unknown;
  isMeta?: boolean;
  isSidechain?: boolean;
  teamName?: unknown;
  origin?: unknown;
  isCompactSummary?: boolean;
  isQueuedCommand?: boolean;
  attachment?: unknown;
  isCompletedLocalCommand?: boolean;
  interruptedByShutdown?: boolean;
  toolDenialUnanswered?: unknown;
  [key: string]: unknown;
}

/** 原版 qWt 等体：单条 jsonl 记录 → host 消息（user/assistant 之外返回 null） */
function mapTranscriptRecord(e: SessionRecord): HostTranscriptMessage | null {
  if (e.type === "user") {
    const out: HostTranscriptMessage = {
      type: "user",
      message: e.message,
      uuid: e.uuid as string,
      session_id: e.sessionId,
      parent_tool_use_id: null,
    };
    if (typeof e.timestamp === "string") out.timestamp = e.timestamp;
    if (e.origin != null) out.origin = e.origin;
    if (e.interruptedByShutdown === true) out.interruptedByShutdown = true;
    if (e.toolDenialUnanswered !== undefined) out.toolDenialUnanswered = sanitizeDeep(e.toolDenialUnanswered);
    if (e.isMeta === true) out.isSynthetic = true;
    if (e.isCompactSummary === true) out.isCompactSummary = true;
    // 原版把 isQueuedCommand 的 user 记录与其源 attachment 记录配对；桥接简化为
    // 同记录内嵌的 attachment 字段（排队命令属边角，缺失只影响该行的排队徽标）
    if (e.isQueuedCommand === true) {
      out.isQueuedCommand = true;
      out.queuedCommandEntry = { uuid: e.uuid as string, attachment: e.attachment };
    }
    if (e.isCompletedLocalCommand === true) out.isCompletedLocalCommand = true;
    return out;
  }
  if (e.type === "assistant") {
    const out: HostTranscriptMessage = {
      type: "assistant",
      message: e.message,
      uuid: e.uuid as string,
      session_id: e.sessionId,
      parent_tool_use_id: null,
    };
    if (typeof e.timestamp === "string") out.timestamp = e.timestamp;
    return out;
  }
  return null;
}

/** 原版 HWt 等体：出链后的行级过滤（system 不下发、无 origin 的 meta 剔除等） */
function keepTranscriptRecord(e: SessionRecord): boolean {
  if (e.type !== "user" && e.type !== "assistant") return false;
  if (e.isMeta === true && e.origin == null) return false;
  if (e.isSidechain === true) return false;
  if (e.teamName != null) return false;
  return true;
}

/**
 * 真实会话转录：<projects>/<encoded-cwd>/<sessionId>.jsonl → 活跃链（leaf 沿
 * parentUuid 回溯到根，反转成时序）→ qWt 映射。原版 HWt/qx/FTe 语义的忠实子集：
 * sidechain 剔除、parentUuid 扁平化、meta 剔除。sessionId 必须 UUID 形（原版 cn）。
 */
export async function getSessionReal(
  cwd: string,
  sessionId: string,
  claudeDir = path.join(os.homedir(), ".claude"),
): Promise<{ messages: HostTranscriptMessage[] }> {
  if (!UUID_RE.test(sessionId)) return { messages: [] };
  const file = path.join(claudeDir, "projects", encodeClaudeProjectDir(cwd), `${sessionId}.jsonl`);
  let head: string;
  try { head = fs.readFileSync(file, "utf8"); } catch { return { messages: [] }; }
  const records: SessionRecord[] = [];
  for (const line of head.split("\n")) {
    if (!line.trim()) continue;
    try { records.push(JSON.parse(line) as SessionRecord); } catch { continue; }
  }
  // 链上游会穿过被过滤类型的记录（meta/attachment 等）——遍历沿 parentUuid
  // 一路回溯到根（不过滤），行级过滤在映射前按 HWt 语义执行。
  const byUuid = new Map<string, SessionRecord>();
  for (const r of records) if (typeof r.uuid === "string") byUuid.set(r.uuid, r);
  const kept = records.filter((r) => keepTranscriptRecord(r) && typeof r.uuid === "string");
  if (kept.length === 0) return { messages: [] };
  const chain: SessionRecord[] = [];
  const seen = new Set<string>();
  let cursor: SessionRecord | undefined = kept[kept.length - 1];
  while (cursor && typeof cursor.uuid === "string" && !seen.has(cursor.uuid)) {
    seen.add(cursor.uuid);
    chain.push(cursor);
    const parentUuid: string | null = typeof cursor.parentUuid === "string" ? cursor.parentUuid : null;
    cursor = parentUuid ? byUuid.get(parentUuid) : undefined;
  }
  chain.reverse();
  const messages = chain
    .filter((r) => keepTranscriptRecord(r))
    .map(mapTranscriptRecord)
    .filter((m): m is HostTranscriptMessage => m !== null);
  return { messages };
}

// ── 会话元数据（rename/archive 持久化）──────────────────────────────────────

/**
 * 会话标题/归档的持久化。原版走 CLI session store（SDK request），桥接用项目
 * 级元数据文件等效：<projects>/<encoded>/.session-meta.json。
 * （.jsonl 过滤不受影响——listSessionsReal 只认 .jsonl 后缀。）
 */
export interface SessionMeta {
  titles: Record<string, string>;
  archived: string[];
}

function sessionMetaPath(claudeDir: string | undefined, cwd: string): string {
  return path.join(claudeDir ?? path.join(os.homedir(), ".claude"), "projects", encodeClaudeProjectDir(cwd), ".session-meta.json");
}

export function loadSessionMeta(claudeDir: string | undefined, cwd: string): SessionMeta {
  try {
    const parsed = JSON.parse(fs.readFileSync(sessionMetaPath(claudeDir, cwd), "utf8")) as Partial<SessionMeta>;
    return {
      titles: isPlainRecord(parsed.titles) ? parsed.titles : {},
      archived: Array.isArray(parsed.archived) ? parsed.archived.filter((id): id is string => typeof id === "string") : [],
    };
  } catch {
    return { titles: {}, archived: [] };
  }
}

function isPlainRecord(value: unknown): value is Record<string, string> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function saveSessionMeta(claudeDir: string | undefined, cwd: string, meta: SessionMeta): void {
  const file = sessionMetaPath(claudeDir, cwd);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(meta, null, 2) + "\n");
  fs.renameSync(tmp, file);
}

const SESSION_TITLE_CAP = 200;

export function renameSessionReal(sessionId: string, title: string, cwd: string, claudeDir?: string): Record<string, unknown> {
  if (!UUID_RE.test(sessionId)) throw Error("Invalid session id");
  if (typeof title !== "string") throw Error("Title must be a string");
  const meta = loadSessionMeta(claudeDir, cwd);
  const trimmed = title.trim();
  if (trimmed === "") delete meta.titles[sessionId];
  else meta.titles[sessionId] = trimmed.length > SESSION_TITLE_CAP ? trimmed.slice(0, SESSION_TITLE_CAP) : trimmed;
  saveSessionMeta(claudeDir, cwd, meta);
  return {};
}

export function setSessionArchived(sessionId: string, archived: boolean, cwd: string, claudeDir?: string): Record<string, unknown> {
  if (!UUID_RE.test(sessionId)) throw Error("Invalid session id");
  const meta = loadSessionMeta(claudeDir, cwd);
  const next = meta.archived.filter((id) => id !== sessionId);
  if (archived) next.push(sessionId);
  meta.archived = next;
  saveSessionMeta(claudeDir, cwd, meta);
  return {};
}
