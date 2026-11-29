/**
 * queuedCommandIntent —— queued_command 转发意图 schema、inbox 类型判定、
 * 存储键构造器与文件名变体缓存（原始符号: bundle.pretty.js 83095-83272 + 邻接补录 77206-77225）。
 *
 * 内容：
 *   - `ce/O0n/P0n` → registerLazySchema/QUEUED_INTENT_SCHEMA/parseQueuedForwardedIntent
 *     （z.lazy(() => z.object({ lineage: z.string().min(1), source: z.unknown().optional() }))，
 *      source 收敛为 typed|relay|owner|unattributed）
 *   - `I0n/D0n` → isQueuedCommandWithIntent/queuedCommandToEntry
 *   - `JBe/QBe/e2e` → attachmentField/queuedCommandSourceUuid/queuedCommandDeliveryId
 *   - `t2e/L0n/N0n/M0n` → isInboxEntry/isInboxKind/inboxEntryCheck
 *     （channel/observer/observer-activity/slack-ping 恒真；peer 需 senderTaskId 或 udsInboxEnabled）
 *   - `U0n/F0n` → 消息前缀来源标记（<command-name>=record 等）+ detectEntryOriginTag
 *   - `$0n/B0n/H0n/j0n/i_/z0n/J7/gm/G0n/SN/W0n/Tq` → 键段校验原语
 *     （i_ isKeySegment：非空/非纯点空格/无分隔符/NUL/.aside 形态；gm 文件名变体 32768 缓存）
 *   - `gM/K0n/q0n/m_` → 键构造器族（43 个命名空间，全部逐条）
 *   - `Q7` → sha256Hex
 *   - 邻接补录（77206-77225，位于 cliSystemInfo 与本区间的边界空隙）：
 *     `pwn/XFe/JFe/fwn` → RUN_ID_PATTERN/sanitizeRunId/normalizeTaskNotificationOrigin/resolveEntryOrigin
 *
 * 可观察字符串（命名空间名、标记前缀、错误文案）逐字一致。
 */

import * as crypto from "crypto";
import { registerLazySchema, cliObject, cliString, cliUnknown } from "./cliZod";

// ---------------------------------------------------------------------------
// zod 简写（原 Q/O/Dt，经 cliZod 映射）
// ---------------------------------------------------------------------------

const Q = cliObject;
const O = cliString;
const Dt = cliUnknown;

// ---------------------------------------------------------------------------
// queued_command 转发意图（原始 ce/O0n/P0n）
// ---------------------------------------------------------------------------

/** `ce/O0n`：z.lazy(() => z.object({ lineage, source })) */
const QUEUED_INTENT_SCHEMA = registerLazySchema(() =>
  Q({
    lineage: O().min(1),
    source: Dt().optional(),
  }),
);

export interface QueuedForwardedIntent {
  lineage: string;
  source: "typed" | "relay" | "owner" | "unattributed";
}

/** `P0n`：解析并收敛 source 枚举（typed/relay/owner 之外 → unattributed） */
export function parseQueuedForwardedIntent(value: unknown): QueuedForwardedIntent | undefined {
  const parsed = QUEUED_INTENT_SCHEMA().safeParse(value);
  if (!parsed.success) return undefined;
  const { lineage, source } = parsed.data as { lineage: string; source?: unknown };
  return {
    lineage,
    source:
      source === "typed" || source === "relay" || source === "owner" ? source : "unattributed",
  };
}

/** `I0n`：queued_command 且带合法 forwardedIntent */
export function isQueuedCommandWithIntent(entry: {
  type?: string;
  forwardedIntent?: unknown;
}): boolean {
  return entry.type === "queued_command" && parseQueuedForwardedIntent(entry.forwardedIntent) !== undefined;
}

/** `D0n`：queued_command → 队列条目（带意图的不在此处理） */
export function queuedCommandToEntry(
  entry: { type?: string; source_uuid?: unknown; prompt?: unknown; isMeta?: unknown; origin?: unknown; commandMode?: unknown; runId?: unknown },
  fallbackUuid: string,
): { uuid: string; content: unknown; isMeta: boolean; origin: unknown } | undefined {
  if (isQueuedCommandWithIntent(entry)) return undefined;
  return {
    uuid: typeof entry.source_uuid === "string" && entry.source_uuid ? entry.source_uuid : fallbackUuid,
    content: entry.prompt,
    isMeta: Boolean(entry.isMeta),
    origin: resolveEntryOrigin(entry.origin, entry.commandMode, entry.runId),
  };
}

// ---------------------------------------------------------------------------
// attachment 字段读取（原始 JBe/QBe/e2e）
// ---------------------------------------------------------------------------

/** `JBe`：attachment.type==="queued_command" 上的字符串字段（调用方传完整条目） */
function attachmentField(entry: { type?: unknown; attachment?: unknown; uuid?: unknown }, field: string): string | undefined {
  const attachment = entry.type === "attachment" ? entry.attachment : undefined;
  if (typeof attachment !== "object" || attachment === null || !("type" in attachment) || attachment.type !== "queued_command") return undefined;
  const value = Reflect.get(attachment, field);
  return typeof value === "string" && value ? value : undefined;
}

/** `QBe`：attachment 的 source_uuid */
export function queuedCommandSourceUuid(entry: { type?: unknown; attachment?: unknown; uuid?: unknown }): string | undefined {
  return attachmentField(entry, "source_uuid");
}

/** `e2e`：attachment 的 delivery_id */
export function queuedCommandDeliveryId(entry: { type?: unknown; attachment?: unknown; uuid?: unknown }): string | undefined {
  return attachmentField(entry, "delivery_id");
}

// ---------------------------------------------------------------------------
// inbox 判定（原始 t2e/L0n/N0n/M0n）
// ---------------------------------------------------------------------------

/** `t2e`：默认 udsInboxEnabled=true 的判定 */
export function isInboxEntry(entry: unknown): boolean {
  return inboxEntryCheck(entry, { udsInboxEnabled: true });
}

/** `L0n`：kind 形状合法则原样返回 */
export function inboxKindOrUndefined<T>(entry: T): T | undefined {
  return isInboxKind(entry) ? entry : undefined;
}

/** `N0n`：{kind: string} 形状判定 */
export function isInboxKind(entry: unknown): entry is { kind: string } {
  return typeof entry === "object" && entry !== null && "kind" in entry && typeof entry.kind === "string";
}

/** `M0n`：inbox 类型判定（peer 需要 senderTaskId 或 UDS 收件箱开启） */
export function inboxEntryCheck(entry: unknown, options: { udsInboxEnabled: boolean }): boolean {
  const candidate = entry as { kind?: string; senderTaskId?: unknown } | null | undefined;
  if (candidate?.kind === "channel") return true;
  if (candidate?.kind === "observer") return true;
  if (candidate?.kind === "observer-activity") return true;
  if (candidate?.kind === "slack-ping") return true;
  if (candidate?.kind === "peer") {
    if (candidate.senderTaskId !== undefined) return true;
    if (options.udsInboxEnabled) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 消息前缀来源标记（原始 U0n/F0n；BFe/HFe/jFe/zFe 为消息标签常量）
// ---------------------------------------------------------------------------

/** `U0n`：消息文本前缀 → 来源标记（BFe/HFe/jFe/zFe = command-name/local-command-stdout/local-command-stderr/local-command-caveat @75193-75202） */
const ORIGIN_TAG_PREFIXES: Array<[string, string]> = [
  [`<command-name>`, "record"],
  [`<local-command-stdout>`, "output"],
  [`<local-command-stderr>`, "output"],
  [`<local-command-caveat>`, "caveat"],
];

/** `F0n`：从 entry.message.content 的最后 text 块按前缀判定来源 */
export function detectEntryOriginTag(entry: { message?: { content?: unknown } }): string | undefined {
  const content = entry.message?.content;
  const text = Array.isArray(content)
    ? (content.findLast((block: { type?: string }) => block?.type === "text") as { text?: string } | undefined)?.text
    : typeof content === "string"
      ? content
      : undefined;
  if (typeof text !== "string") return undefined;
  return ORIGIN_TAG_PREFIXES.find(([prefix]) => text.startsWith(prefix))?.[1];
}

// ---------------------------------------------------------------------------
// 键段校验原语（原始 $0n/B0n/H0n/j0n/i_/z0n/J7/gm/G0n/SN/W0n/Tq）
// ---------------------------------------------------------------------------

const NUL = String.fromCharCode(0); // $0n
/** `B0n`：`.16hex.aside` 旁文件形态 */
const ASIDE_SUFFIX_RE = /^\.[0-9a-f]{16}\.aside$/;

/** `H0n`：任一变体命中 .aside 形态 */
function hasAsideSegment(name: string): boolean {
  if (name.charCodeAt(0) !== 46) return false;
  return fileNameVariants(name).some((variant) => ASIDE_SUFFIX_RE.test(variant));
}

/** `j0n`：纯点/空格段 */
function isDotsAndSpacesOnly(value: string): boolean {
  return typeof value === "string" && /^[. ]+$/.test(value);
}

/** `i_`：合法键段（非空/非纯点空格/无 / \\ NUL/非 .aside 形态） */
export function isKeySegment(value: unknown): boolean {
  return !(
    typeof value !== "string" ||
    value.length === 0 ||
    isDotsAndSpacesOnly(value) ||
    value.includes("/") ||
    value.includes("\\") ||
    value.includes(NUL) ||
    hasAsideSegment(value)
  );
}

/** `z0n`：全部段合法且非空数组 */
export function areKeySegments(segments: unknown[]): boolean {
  return segments.length > 0 && segments.every(isKeySegment);
}

/** `J7`：任一变体以 .jsonl 结尾 */
export function isJsonlName(name: string): boolean {
  return fileNameVariants(name).some((variant) => variant.endsWith(".jsonl"));
}

const variantCache = new Map<string, readonly string[]>(); // SN
const VARIANT_CACHE_LIMIT = 32768; // W0n

/** `gm`：文件名变体（小写 + 冒号前截断两形态，带 32768 上限缓存） */
export function fileNameVariants(name: string): readonly string[] {
  const cached = variantCache.get(name);
  if (cached !== undefined) return cached;
  const variants = Object.freeze(computeNameVariants(name));
  if (variantCache.size >= VARIANT_CACHE_LIMIT) variantCache.clear();
  variantCache.set(name, variants);
  return variants;
}

/** `G0n`：小写 → [整体, 冒号前] 两形态 */
function computeNameVariants(name: string): string[] {
  const lowered = name.toLowerCase();
  const colon = lowered.indexOf(":");
  return colon === -1 ? [trimTrailingDotsSpaces(lowered)] : [trimTrailingDotsSpaces(lowered), trimTrailingDotsSpaces(lowered.slice(0, colon))];
}

/** `Tq`：剥掉尾部的 `.` 与空格 */
function trimTrailingDotsSpaces(value: string): string {
  let length = value.length;
  while (length > 0) {
    const code = value.charCodeAt(length - 1);
    if (code !== 46 && code !== 32) break;
    length -= 1;
  }
  return length === value.length ? value : value.slice(0, length);
}

// ---------------------------------------------------------------------------
// 键构造器族（原始 gM/K0n/q0n/m_，43 个命名空间全部逐条）
// ---------------------------------------------------------------------------

/** `gM`：字段存在则覆盖 */
function withField<K>(key: K, field: string, value: unknown): K {
  return value === undefined ? key : ({ ...key, [field]: value } as K);
}

/** `K0n`：transcript 键 */
function transcriptKey(projectKey: string, sessionId: string, agentId?: string[], agentRelPath?: string[]) {
  const base = withField({ namespace: "transcript", projectKey, sessionId }, "agentId", agentId);
  return withField(base, "agentRelPath", agentRelPath);
}

/** `q0n`：log 键 */
function logKey(sessionId: string, channel: string, extra?: { agentId?: string; runId?: string }) {
  const base = withField({ namespace: "log", sessionId, channel }, "agentId", extra?.agentId);
  return withField(base, "runId", extra?.runId);
}

/** `m_`：全部命名空间的键构造器（逐条照录） */
export const keys = {
  transcript: transcriptKey,
  journal: (projectKey: string, sessionId: string, agentRelPath: string[]) => ({ namespace: "transcript", projectKey, sessionId, agentRelPath, journal: true }),
  sessionJournal: (projectKey: string, sessionId: string, sessionJournal: string) => ({ namespace: "transcript", projectKey, sessionId, sessionJournal }),
  history: () => ({ namespace: "history" }),
  log: logKey,
  globalConfig: () => ({ namespace: "globalConfig" }),
  globalConfigCopy: (kind: string, stamp: string) => ({ namespace: "globalConfig", kind, stamp }),
  userSettings: () => ({ namespace: "settings", layer: "user" }),
  projectSettings: (projectKey: string) => ({ namespace: "settings", layer: "project", projectKey }),
  localSettings: (consentRootKey: string) => ({ namespace: "settings", layer: "local", consentRootKey }),
  task: (listId: string, taskId: string) => ({ namespace: "task", listId, taskId }),
  taskListMeta: (listId: string) => ({ namespace: "task", listId, meta: true }),
  taskListHighWaterMark: (listId: string) => ({ namespace: "task", listId, highWaterMark: true }),
  memory: (projectKey: string, relPath: string[]) => ({ namespace: "memory", projectKey, relPath }),
  pluginRegistry: (file: string) => ({ namespace: "pluginRegistry", file }),
  marketplaceCache: (marketplace: string, form: string) => ({ namespace: "marketplaceCache", marketplace, form }),
  marketplaceTree: (marketplace: string, relPath: string[]) => ({ namespace: "marketplaceCache", marketplace, relPath }),
  pluginCache: (marketplace: string, plugin: string, version: string, relPath: string[]) => ({ namespace: "pluginCache", marketplace, plugin, version, relPath }),
  cache: (store: string, id: string) => ({ namespace: "cache", store, id }),
  paste: (id: string) => ({ namespace: "paste", id }),
  state: (id: string) => ({ namespace: "state", id }),
  pluginAssetCache: (digest: string) => ({ namespace: "pluginAssetCache", digest }),
  plan: (name: string) => ({ namespace: "plan", name }),
  daemon: (relPath: string[]) => ({ namespace: "daemon", relPath }),
  feedbackDraft: (draftId: string) => ({ namespace: "feedbackDraft", draftId }),
  agentMemory: (agentType: string, relPath: string[]) => ({ namespace: "agentMemory", layer: "user", agentType, relPath }),
  identity: () => ({ namespace: "identity" }),
  team: (team: string) => ({ namespace: "team", team }),
  sidecar: (projectKey: string, sessionId: string, relPath: string[]) => ({ namespace: "sidecar", projectKey, sessionId, relPath }),
  mailbox: (team: string, teammate: string) => ({ namespace: "mailbox", team, teammate }),
  scratch: (sessionId: string, relPath: string[]) => ({ namespace: "scratch", sessionId, relPath }),
  userConfigDir: (dir: string, relPath: string[]) => ({ namespace: "userConfigDir", dir, relPath }),
  fileHistory: (sessionId: string, backupFileName: string) => ({ namespace: "fileHistory", sessionId, backupFileName }),
  job: (jobId: string, relPath: string[]) => ({ namespace: "job", jobId, relPath }),
  jobTimeline: (jobId: string) => ({ namespace: "jobTimeline", jobId }),
  recording: (projectKey: string, sessionId: string, stamp: string) => ({ namespace: "recording", projectKey, sessionId, stamp }),
  sessionLog: (projectKey: string, date: { year: string; month: string; day: string }, logName: string) => ({
    namespace: "sessionLog",
    projectKey,
    year: date.year,
    month: date.month,
    day: date.day,
    logName,
  }),
  jobPins: () => ({ namespace: "jobsRoot", file: "pins" }),
  jobDraft: (draftKey: string) => ({ namespace: "jobsRoot", draftKey }),
  session: (file: string) => ({ namespace: "session", file }),
  bridgePointer: (projectKey: string) => ({ namespace: "bridgePointer", projectKey }),
  sessionAliases: (projectKey: string) => ({ namespace: "sessionAliases", projectKey }),
  dirSyncRecord: (projectKey: string, sessionId: string) => ({ namespace: "dirSyncRecord", projectKey, sessionId }),
} as const;

/** `Q7`：sha256 十六进制（文本或字节视图） */
export function sha256Hex(data: string | ArrayBufferView): string {
  if (typeof data !== "string" && !ArrayBuffer.isView(data)) {
    throw Object.assign(TypeError("sha256Hex: the data is neither text nor bytes"), { code: "ERR_INVALID_ARG_TYPE" });
  }
  return crypto.createHash("sha256").update(data as never).digest("hex");
}

// ---------------------------------------------------------------------------
// 邻接补录（77206-77225）：runId 清洗与任务通知 origin 规范化
// ---------------------------------------------------------------------------

/** `pwn`：runId 合法字符（1-128 位） */
const RUN_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;

/** `XFe`：清洗 runId */
export function sanitizeRunId(runId: unknown): string | undefined {
  return typeof runId === "string" && RUN_ID_PATTERN.test(runId) ? runId : undefined;
}

/** `JFe`：task-notification origin 规范化（保留已知字段） */
export function normalizeTaskNotificationOrigin(origin: { kind?: string; subkind?: unknown; fireReason?: unknown; producer?: unknown; runId?: unknown; taskKind?: string } | null | undefined): Record<string, unknown> | typeof origin {
  if (origin?.kind !== "task-notification") return origin;
  const runId = sanitizeRunId(origin.runId);
  return {
    kind: "task-notification",
    ...(origin.subkind !== undefined && { subkind: origin.subkind }),
    ...(origin.fireReason !== undefined && { fireReason: origin.fireReason }),
    ...(origin.producer !== undefined && { producer: origin.producer }),
    ...(runId !== undefined && { runId }),
    ...(origin.taskKind === "mcp-task" && { taskKind: origin.taskKind }),
  };
}

/** `fwn`：条目 origin 解析（commandMode=task-notification 兜底 + runId 回填） */
export function resolveEntryOrigin(origin: unknown, commandMode: unknown, runId: unknown): Record<string, unknown> | undefined {
  const normalized = normalizeTaskNotificationOrigin(origin as never) ??
    (commandMode === "task-notification" ? { kind: "task-notification" } : undefined);
  const sanitizedRunId = sanitizeRunId(runId);
  const candidate = normalized as { kind?: string; runId?: string } | undefined;
  return sanitizedRunId !== undefined && candidate?.kind === "task-notification" && candidate.runId === undefined
    ? { ...candidate, runId: sanitizedRunId }
    : candidate;
}
