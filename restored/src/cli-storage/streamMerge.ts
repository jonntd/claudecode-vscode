/**
 * streamMerge.ts —— 内嵌 CLI 存储层：assistant 流合并去重（QRn）+ sidechain/sidechain
 * 错位消息重排 + 从 jsonl transcript 读增量消息（leaf 回溯 + 已投递过滤 + queued_command
 * 附件物化）（存储层后半 1/6）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   主区间 [83969-84311]，另邻接补录其紧邻依赖（均为本文件函数的直接依赖，位于
 *   83690-83968，为保持 dOn/w2e 调用链自洽一并 1:1 还原）：
 *   - [83698-83712]  _2e/VRn/g2e/YRn → hoverRestOptionsOf/joinWithCwd/
 *                    realWorkspacePathResolver/transcriptKeyAgentIdOrNull
 *   - [83706-83733]  UT/A1/FT → transcriptBackendKeyForPath/transcriptSourceFromBackend/
 *                    hoverOptionsFromSource
 *   - [83714-83730]  ZRn → readTranscriptBytes
 *   - [83741-83849]  TLe/kLe/U8/nY/b2e/y2e/S2e/E2e/XRn → delivered 计数族 + 解析缓冲
 *   - [83852-83959]  JRn/EN/v2e → resolveDeliverableChain/assistantMessageIdOf/
 *                    isUserToolResultEntry
 *   主区间：
 *   - [83960-84081]  QRn → mergeAssistantStreamDuplicates（按 message.id 归并 assistant
 *                    分片、tool_use 配对、isSidechain/agentId 维度；未投递消息按
 *                    parentUuid/tool_use_id 重排进主线）
 *   - [84082-84095]  CA → collectContentIds
 *   - [84096-84160]  eOn/tOn/nOn/rOn → classifyPromptRoles/collectCaveatTrailingIds/
 *                    annotateLocalCommandStates/deliveredFlagMapFor
 *   - [84161-84237]  oOn/iOn/sOn/aOn → materializeQueuedCommandEntry/isDeliverableEntry/
 *                    toWireIncrementalMessage/sliceWithOffset
 *   - [84238-84311]  lOn/cOn/uOn/w2e/dOn → deriveMessagesFromParsed/collectSidechainMissed/
 *                    isQueuedCommandAttachmentEntry/deriveIncrementalMessages/
 *                    readIncrementalMessagesFromTranscript
 *
 * 邻接补录的内容类辅助（来源 77205-77227、78319-78344、83093-83292）：
 *   JFe/XFe/pwn → wireOriginFrom/runIdOf/RUN_ID_RE
 *   fwn → originWithRunId        I0n/P0n → isForwardedTypedIntent/parseForwardedIntent
 *   D0n → buildQueuedCommandUserContent    JBe/QBe/e2e → queuedAttachmentField/
 *   queuedAttachmentSourceUuid/queuedAttachmentDeliveryId
 *   t2e/L0n/M0n → isMetaPermittedOrigin/normalizeOriginObject/originPermitsMeta
 *   F0n/U0n（BFe/HFe/jFe/zFe）→ promptSourceOf/PROMPT_SOURCE_MARKERS
 *   oCn/jDe → isInterruptedUserEntry/INTERRUPTED_PREFIX_MESSAGES
 *   sCn/iCn → normalizeToolDenialUnanswered/STREAM_CLOSED_REASONS
 *   $Ue → FILE_SPACE
 *
 * 原始压缩符号 → 新命名对照（主区间）：
 *   QRn → mergeAssistantStreamDuplicates   CA → collectContentIds
 *   eOn → classifyPromptRoles             tOn → collectCaveatTrailingIds
 *   nOn → annotateLocalCommandStates      rOn → deliveredFlagMapFor
 *   oOn → materializeQueuedCommandEntry   iOn → isDeliverableEntry
 *   sOn → toWireIncrementalMessage        aOn → sliceWithOffset
 *   lOn → deriveMessagesFromParsed        cOn → collectSidechainMissed
 *   uOn → isQueuedCommandAttachmentEntry  w2e → deriveIncrementalMessages
 *   dOn → readIncrementalMessagesFromTranscript
 *   JRn → resolveDeliverableChain         EN → assistantMessageIdOf
 *   v2e → isUserToolResultEntry           ZRn → readTranscriptBytes
 *   XRn → parseTranscriptBuffer           y2e → newDeliveredTracker
 *   S2e → trackDeliveredEntry             E2e → deliveredCountsFromTracker
 *   U8 → deliveryCountKey（"delivery:"）  nY → uuidCountKey（"uuid:"）
 *   b2e → entryCountKey（"entry:"）       TLe → TRANSCRIPT_PARSE_YIELD_BYTES（524288）
 *   kLe → COMPACT_REWRITE_YIELD_OPS（8192）JYt → parseJsonLine
 *   _i → isHoverRestEnabled（v7t → hoverRestFlag）
 *   _2e → hoverRestOptionsOf              VRn → joinWithCwd
 *   g2e → realWorkspacePathResolver       YRn → transcriptKeyAgentIdOrNull
 *   UT → transcriptBackendKeyForPath      A1 → transcriptSourceFromBackend
 *   FT → hoverOptionsFromSource
 *   am → parseSessionUuid（transcriptFields）y$e → resolveTranscriptFile（sessionEnumeration）
 *   l1 → readHeadTailSnapshot（transcriptReadFast）p$e → cacheBackendListEntriesProxy
 *   Zwn → LOAD_PAGE_LIMIT（compactBoundaryLoad）nCn → readTranscriptForLoad（compactBoundaryLoad）
 *
 * 外部依赖（既有批次，直接 import）：
 *   ./transcriptFields（am）、./sessionEnumeration（y$e）、./transcriptReadFast（l1/p$e）、
 *   ./compactBoundaryLoad（Zwn/nCn）、./projectDirs（Rc）、../storage/storageKeys（m_/i_/o2e）
 *
 * 注入点（原文经惰性注入的运行时依赖，此处本地还原）：
 *   1. MT.CLAUDE_CODE_DISABLE_PRECOMPACT_SKIP（readTranscriptBytes 内）——原文经 MT
 *      env 代理（惰性解析器注入），此处直接读 process.env 同名变量。
 *   2. mi/hi/Ii（parseTranscriptBuffer 的 span 埋点）——遥测 span 基础设施属其他
 *      批次，[还原省略] 埋点调用，控制流与其余逻辑逐行保留。
 *
 * [还原省略] 无（除上述 span 埋点外）。
 */

import * as fsPromises from "fs/promises";
import * as pathMod from "path";
import { LOAD_PAGE_LIMIT, readTranscriptForLoad } from "./compactBoundaryLoad";
import { projectsDir } from "./projectDirs";
import { resolveTranscriptFile } from "./sessionEnumeration";
import { readHeadTailSnapshot, cacheBackendListEntriesProxy } from "./transcriptReadFast";
import type { TranscriptHoverOptions, TranscriptSource } from "./transcriptReadFast";
import { parseSessionUuid } from "./transcriptFields";
import { isValidKeySegment, keys, validateKey } from "../storage/storageKeys";

// ---------------------------------------------------------------------------
// transcript 条目类型（动态 JSONL 行的最小结构面，其余字段经索引签名访问）
// ---------------------------------------------------------------------------

/** jsonl transcript 行的松散结构面（原文为无类型对象，字段动态访问）。 */
export interface TranscriptEntry {
  uuid: string;
  type?: string;
  subtype?: string;
  parentUuid?: string | null;
  sessionId?: string;
  timestamp?: string;
  message?: any;
  isMeta?: boolean;
  isSidechain?: boolean;
  teamName?: string;
  isCompactSummary?: boolean;
  isVisibleInTranscriptOnly?: boolean;
  isQueuedCommand?: boolean;
  isCompletedLocalCommand?: boolean;
  isApiErrorMessage?: boolean;
  sourceToolAssistantUUID?: string;
  origin?: any;
  toolDenialUnanswered?: any;
  interruptedByShutdown?: boolean;
  attachment?: any;
  compactMetadata?: any;
  [field: string]: any;
}

/** resolveDeliverableChain 的观测出口（原文 t?.found）。 */
export interface DeliverableChainFound {
  terminal?: TranscriptEntry | undefined;
  leaf?: TranscriptEntry | undefined;
}

/** w2e/dOn 的读取选项（原文 t）。 */
export interface IncrementalReadOptions {
  dir?: string;
  includeSystemMessages?: boolean;
  offset?: number;
  limit?: number;
}

// ---------------------------------------------------------------------------
// [邻接补录 @83690-83705] hoverRest 选项与 workspace realPath 解析
// ---------------------------------------------------------------------------

/** v7t（@66965）：hoverRest 启用标志（本构建中无赋值点，恒 undefined → _i() 恒 false）。 */
let hoverRestFlag: boolean | undefined;

/** _i（@66966-66968）→ isHoverRestEnabled：hoverRest（tengu_hover_rest）是否启用。 */
export function isHoverRestEnabled(): boolean {
  return hoverRestFlag === true;
}

/** $Ue（@71842-71847）→ FILE_SPACE：文件空间描述符工厂。 */
const FILE_SPACE = {
  home: (path: string) => ({ space: "home", path }),
  workspace: (path: string) => ({ space: "workspace", path }),
  system: (path: string) => ({ space: "system", path }),
  userNamed: (path: string) => ({ space: "userNamed", path }),
};

/** VRn（@83691-83695）→ joinWithCwd：相对名拼接到 process.cwd() 之后。 */
function joinWithCwd(name: string): string {
  const cwd = process.cwd();
  return cwd.endsWith(pathMod.sep) ? cwd + name : cwd + pathMod.sep + name;
}

/** g2e（@83698-83700）→ realWorkspacePathResolver：经后端 hostFiles.realPath 解析真实工作区路径。 */
function realWorkspacePathResolver(backend: any): (pathText: string) => Promise<any> {
  return (pathText: string) =>
    backend.hostFiles.realPath(
      FILE_SPACE.workspace(pathText === "" || pathMod.isAbsolute(pathText) ? pathText : joinWithCwd(pathText)),
      { native: true },
    );
}

/** _2e（@83698-83703）→ hoverRestOptionsOf：hoverRest 激活时构造 { hoverRestOn, realPath }。 */
export function hoverRestOptionsOf(backend: any): { hoverRestOn: boolean; realPath: (pathText: string) => Promise<any> } | undefined {
  return backend === undefined ? undefined : { hoverRestOn: isHoverRestEnabled(), realPath: realWorkspacePathResolver(backend) };
}

/**
 * YRn（@83695-83698）→ transcriptKeyAgentIdOrNull：transcript 命名空间、无 journal 字段
 * 且无 agentId 的键 → null；否则 undefined。
 */
function transcriptKeyAgentIdOrNull(key: any): string | null | undefined {
  return key.namespace !== "transcript" || key.journal !== undefined || key.sessionJournal !== undefined
    ? undefined
    : (key.agentId ?? null);
}

/**
 * UT（@83706-83716）→ transcriptBackendKeyForPath：hoverRest 激活时把 `.jsonl` 文件路径
 * （或键对象）映射为后端键；路径须形如 <projects>/<projectKey>/<sessionId>.jsonl。
 */
export function transcriptBackendKeyForPath(
  filePath: string | { key: any },
  backend: any,
): { backend: any; key: any } | undefined {
  if (!isHoverRestEnabled() || backend === undefined) return;
  if (typeof filePath !== "string") return transcriptKeyAgentIdOrNull(filePath.key) === null ? { backend, key: filePath.key } : undefined;
  if (!filePath.endsWith(".jsonl")) return;
  const projectDir = pathMod.dirname(filePath);
  if (pathMod.dirname(projectDir) !== projectsDir()) return;
  const projectKey = pathMod.basename(projectDir);
  const sessionId = pathMod.basename(filePath, ".jsonl");
  if (filePath !== pathMod.join(projectsDir(), projectKey, `${sessionId}.jsonl`)) return;
  const key = keys.transcript(projectKey, sessionId);
  return validateKey(key) === undefined ? { backend, key } : undefined;
}

/**
 * A1（@83718-83721）→ transcriptSourceFromBackend：hoverRest 激活时由后端构造
 * TranscriptSource（backend/transcriptKey/isKeySegment/realWorkspacePath）。
 */
export function transcriptSourceFromBackend(backend: any): TranscriptSource | undefined {
  if (!isHoverRestEnabled() || backend === undefined) return;
  return {
    backend,
    transcriptKey: keys.transcript,
    isKeySegment: isValidKeySegment,
    realWorkspacePath: realWorkspacePathResolver(backend),
  };
}

/** FT（@83722-83724）→ hoverOptionsFromSource：源存在时包装 { source, hoverRestOn }。
 *  source 的实际形态为 TranscriptSource 或 { backend, key }（UT 的产物），均按原样透传。 */
export function hoverOptionsFromSource(
  source: TranscriptSource | { backend: any; key: any } | undefined,
): TranscriptHoverOptions | undefined {
  return source === undefined ? undefined : { source: source as TranscriptSource, hoverRestOn: isHoverRestEnabled() };
}

// ---------------------------------------------------------------------------
// [邻接补录 @83714-83730] transcript 全量字节读（超阈值走 precompact 裁剪扫描）
// ---------------------------------------------------------------------------

/**
 * ZRn（@83714-83730）→ readTranscriptBytes：读取整段 transcript 字节。
 * 大小 > LOAD_PAGE_LIMIT（5242880）且未设 CLAUDE_CODE_DISABLE_PRECOMPACT_SKIP 时改走
 * readTranscriptForLoad 取 compact 边界后内容；hoverRest 激活且有后端键时走后端读；
 * 否则 fs 读。任何失败返回 null。
 */
async function readTranscriptBytes(
  filePath: string,
  fileSize: number,
  backend: any,
): Promise<Buffer | null> {
  try {
    const hover = hoverOptionsFromSource(transcriptBackendKeyForPath(filePath, backend));
    if (fileSize > LOAD_PAGE_LIMIT && !process.env.CLAUDE_CODE_DISABLE_PRECOMPACT_SKIP)
      return (await readTranscriptForLoad(filePath, fileSize, hover as any)).postBoundaryBuf;
    if (hover !== undefined && hover.hoverRestOn) {
      const read = await (hover.source as any).backend.read([(hover.source as any).key]);
      if (!read.ok) return null;
      const item = read.value.items[0];
      if (!item.found) return null;
      return Buffer.from(item.value.buffer, item.value.byteOffset, item.value.byteLength);
    }
    return await fsPromises.readFile(filePath);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// [邻接补录 @83741-83849] delivered 计数族
// ---------------------------------------------------------------------------

/** TLe（@83741）：解析缓冲的让步（setImmediate）粒度（字节）。 */
const TRANSCRIPT_PARSE_YIELD_BYTES = 524288;

/** kLe（@83742）：compact 重写循环的让步粒度（操作次数）。 */
const COMPACT_REWRITE_YIELD_OPS = 8192;

/** U8（@83743-83745）→ deliveryCountKey：投递计数键（"delivery:<id>"）。 */
function deliveryCountKey(deliveryId: string): string {
  return `delivery:${deliveryId}`;
}

/** nY（@83746-83748）→ uuidCountKey：uuid 计数键（"uuid:<uuid>"）。 */
function uuidCountKey(uuid: string): string {
  return `uuid:${uuid}`;
}

/** b2e（@83758-83760）→ entryCountKey：条目计数键（"entry:<uuid>"）。 */
function entryCountKey(uuid: string): string {
  return `entry:${uuid}`;
}

/** y2e（@83749-83757）→ newDeliveredTracker：delivered 计数器的可变状态。 */
function newDeliveredTracker() {
  return {
    counts: new Map<string, number>(),
    copies: new Map<string, unknown>(),
    mixed: new Set<string>(),
    deliveryCopies: new Map<string, string[]>(),
    deliveryCopyUuids: new Set<string>(),
  };
}

type DeliveredTracker = ReturnType<typeof newDeliveredTracker>;

/**
 * S2e（@83761-83803）→ trackDeliveredEntry：对一条已解析条目登记投递/复制计数。
 * queue-operation(remove/absorbed_mid_turn) 直接累加 delivery/commandUuid 计数；
 * 带 delivery_id 附件的条目登记 deliveryCopies（记录条目 uuid）；带 source_uuid 附件的
 * 条目按 source_uuid 登记 copies（内容不一致 → mixed）。
 */
function trackDeliveredEntry(entry: any, tracker: DeliveredTracker): void {
  if (
    entry.type === "queue-operation" &&
    entry.operation === "remove" &&
    entry.reason === "absorbed_mid_turn" &&
    (typeof entry.deliveryId === "string" || typeof entry.commandUuid === "string")
  ) {
    const countKey =
      typeof entry.deliveryId === "string" && entry.deliveryId !== ""
        ? deliveryCountKey(entry.deliveryId)
        : typeof entry.commandUuid === "string"
          ? uuidCountKey(entry.commandUuid)
          : undefined;
    if (countKey !== undefined) tracker.counts.set(countKey, (tracker.counts.get(countKey) ?? 0) + 1);
    return;
  }
  const deliveryKey =
    typeof entry.type === "string" && typeof entry.uuid === "string"
      ? queuedAttachmentDeliveryId({ type: entry.type, uuid: entry.uuid, attachment: entry.attachment })
      : undefined;
  if (deliveryKey !== undefined) {
    if (typeof entry.uuid === "string" && !tracker.deliveryCopyUuids.has(entry.uuid)) {
      tracker.deliveryCopyUuids.add(entry.uuid);
      const copies = tracker.deliveryCopies.get(deliveryCountKey(deliveryKey));
      if (copies) copies.push(entry.uuid);
      else tracker.deliveryCopies.set(deliveryCountKey(deliveryKey), [entry.uuid]);
    }
    return;
  }
  const sourceKey =
    typeof entry.type === "string" && typeof entry.uuid === "string"
      ? queuedAttachmentSourceUuid({ type: entry.type, uuid: entry.uuid, attachment: entry.attachment })
      : undefined;
  if (sourceKey === undefined) return;
  let serialized: unknown;
  try {
    serialized = JSON.stringify(entry.attachment);
  } catch {
    tracker.mixed.add(sourceKey);
    return;
  }
  const known = tracker.copies.get(sourceKey);
  if (known === undefined) tracker.copies.set(sourceKey, serialized);
  else if (known !== serialized) tracker.mixed.add(sourceKey);
}

/**
 * E2e（@83805-83812）→ deliveredCountsFromTracker：由计数器合成 delivered 键集。
 * mixed 的 uuid 计数删除；每个 delivery 键按其已登记条目数取尾部 N 条置 entry 键。
 */
function deliveredCountsFromTracker(tracker: DeliveredTracker): Map<string, number> {
  for (const uuid of tracker.mixed) tracker.counts.delete(uuidCountKey(uuid));
  for (const [deliveryKey, uuids] of tracker.deliveryCopies) {
    const count = tracker.counts.get(deliveryKey) ?? 0;
    for (const uuid of uuids.slice(Math.max(0, uuids.length - count))) tracker.counts.set(entryCountKey(uuid), 1);
  }
  return tracker.counts;
}

/** JYt（@72128-72130）→ parseJsonLine：JSON.parse 直通。 */
function parseJsonLine(text: string): any {
  return JSON.parse(text);
}

/**
 * XRn（@83814-83849）→ parseTranscriptBuffer：把整段 transcript 缓冲按行解析为条目 +
 * delivered 键集。跳过前导空白行；仅收 type ∈ {user,assistant,progress,system,attachment}
 * 且 uuid 为 string 的行；每 512 KiB 让步一次。
 * [还原省略] 原文 mi/hi/Ii 的 span 埋点（遥测基础设施属其他批次），控制流保留。
 */
async function parseTranscriptBuffer(buffer: Buffer): Promise<{ entries: TranscriptEntry[]; delivered: Map<string, number> }> {
  const entries: TranscriptEntry[] = [];
  const tracker = newDeliveredTracker();
  const LF = 10;
  const total = buffer.length;
  let offset = 0;
  let yieldAt = TRANSCRIPT_PARSE_YIELD_BYTES;
  while (offset < total) {
    if (offset >= yieldAt) {
      await new Promise((resolve) => setImmediate(resolve));
      yieldAt = offset + TRANSCRIPT_PARSE_YIELD_BYTES;
    }
    let lineEnd = buffer.indexOf(LF, offset);
    if (lineEnd === -1) lineEnd = total;
    let lineStart = offset;
    while (lineStart < lineEnd && buffer[lineStart] <= 32) lineStart++;
    offset = lineEnd + 1;
    if (lineStart >= lineEnd) continue;
    const line = buffer.toString("utf-8", lineStart, lineEnd);
    try {
      const parsed = parseJsonLine(line);
      const type = parsed.type;
      if (
        (type === "user" || type === "assistant" || type === "progress" || type === "system" || type === "attachment") &&
        typeof parsed.uuid === "string"
      )
        entries.push(parsed);
      trackDeliveredEntry(parsed, tracker);
    } catch {}
  }
  return { entries, delivered: deliveredCountsFromTracker(tracker) };
}

// ---------------------------------------------------------------------------
// [邻接补录 @77205-77227、83093-83292] 内容/origin 类辅助
// ---------------------------------------------------------------------------

/** pwn（@77205）→ RUN_ID_RE：runId 形态（1-128 位 [A-Za-z0-9_.:-]）。 */
const RUN_ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/;

/** XFe（@77206-77208）→ runIdOf：合法 runId 原样返回，否则 undefined。 */
function runIdOf(value: unknown): string | undefined {
  return typeof value === "string" && RUN_ID_RE.test(value) ? value : undefined;
}

/**
 * JFe（@77209-77220）→ wireOriginFrom：task-notification origin 的线上形态（白名单字段
 * 展开；runId 经合法化）。
 */
export function wireOriginFrom(origin: any): any {
  if (origin?.kind !== "task-notification") return origin;
  const runId = runIdOf(origin.runId);
  return {
    kind: "task-notification",
    ...(origin.subkind !== undefined && { subkind: origin.subkind }),
    ...(origin.fireReason !== undefined && { fireReason: origin.fireReason }),
    ...(origin.producer !== undefined && { producer: origin.producer }),
    ...(runId !== undefined && { runId }),
    ...(origin.taskKind === "mcp-task" && { taskKind: origin.taskKind }),
  };
}

/**
 * P0n（@83099-83104）→ parseForwardedIntent：forwardedIntent 的 lineage/source 校验。
 * 原文经 zod（O0n = ce(() => Q({ lineage: O().min(1), source: Dt().optional() }))），
 * 此处按同语义手写：lineage 须为非空 string；source 可缺省。
 * [还原省略] zod schema 本体（vendor 区间 78344-83093 跳过）。
 */
function parseForwardedIntent(value: unknown): { lineage: string; source?: string } | undefined {
  if (typeof value !== "object" || value === null) return;
  const lineage = (value as any).lineage;
  const source = (value as any).source;
  if (typeof lineage !== "string" || lineage.length < 1) return;
  return { lineage, source: source === undefined ? undefined : source };
}

/** I0n（@83105-83107）→ isForwardedTypedIntent：queued_command 且 forwardedIntent 可解析。 */
function isForwardedTypedIntent(attachment: any): boolean {
  return attachment.type === "queued_command" && parseForwardedIntent(attachment.forwardedIntent) !== undefined;
}

/**
 * fwn（@77221-77226）→ originWithRunId：origin 规范化 + commandMode="task-notification"
 * 兜底 + runId 回填。
 */
function originWithRunId(origin: unknown, commandMode: unknown, runId: unknown): any {
  const base = wireOriginFrom(origin) ?? (commandMode === "task-notification" ? { kind: "task-notification" } : undefined);
  const normalizedRunId = runIdOf(runId);
  return normalizedRunId !== undefined && base?.kind === "task-notification" && base.runId === undefined
    ? { ...base, runId: normalizedRunId }
    : base;
}

/**
 * D0n（@83108-83122）→ buildQueuedCommandUserContent：queued_command 附件 → 用户消息
 * 内容载荷；forwarded typed intent（I0n）不物化（返回 undefined）。
 */
function buildQueuedCommandUserContent(attachment: any, fallbackUuid: string): { uuid: string; content: any; isMeta: boolean; origin: any } | undefined {
  if (isForwardedTypedIntent(attachment)) return;
  return {
    uuid: typeof attachment.source_uuid === "string" && attachment.source_uuid ? attachment.source_uuid : fallbackUuid,
    content: attachment.prompt,
    isMeta: Boolean(attachment.isMeta),
    origin: originWithRunId(attachment.origin, attachment.commandMode, attachment.runId),
  };
}

/** JBe（@83124-83130）→ queuedAttachmentField：queued_command 附件上的非空 string 字段。 */
function queuedAttachmentField(entry: any, field: string): string | undefined {
  const attachment = entry.type === "attachment" ? entry.attachment : undefined;
  if (typeof attachment !== "object" || attachment === null || !("type" in attachment) || attachment.type !== "queued_command")
    return;
  const value = Reflect.get(attachment, field);
  return typeof value === "string" && value ? value : undefined;
}

/** QBe（@83123-83125）→ queuedAttachmentSourceUuid：附件的 source_uuid。 */
function queuedAttachmentSourceUuid(entry: any): string | undefined {
  return queuedAttachmentField(entry, "source_uuid");
}

/** e2e（@83126-83128）→ queuedAttachmentDeliveryId：附件的 delivery_id。 */
function queuedAttachmentDeliveryId(entry: any): string | undefined {
  return queuedAttachmentField(entry, "delivery_id");
}

/** M0n（@83132-83147）→ originPermitsMeta：允许 isMeta 条目投递的 origin 种类。 */
function originPermitsMeta(origin: any, { udsInboxEnabled }: { udsInboxEnabled: boolean }): boolean {
  if (origin?.kind === "channel") return true;
  if (origin?.kind === "observer") return true;
  if (origin?.kind === "observer-activity") return true;
  if (origin?.kind === "slack-ping") return true;
  if (origin?.kind === "peer") {
    if (origin.senderTaskId !== undefined) return true;
    if (udsInboxEnabled) return true;
  }
  return false;
}

/** t2e（@83129-83131）→ isMetaPermittedOrigin：udsInboxEnabled 恒 true 的判定包装。 */
function isMetaPermittedOrigin(origin: unknown): boolean {
  return originPermitsMeta(origin, { udsInboxEnabled: true });
}

/** N0n（@83148-83150）→ originKindObject：{ kind: string } 形态判定。 */
function originKindObject(value: unknown): boolean {
  return typeof value === "object" && value !== null && "kind" in value && typeof (value as any).kind === "string";
}

/** L0n（@83132 → 见 83148-83154）→ normalizeOriginObject：仅保留 { kind: string } 形态。 */
function normalizeOriginObject(origin: unknown): any {
  return originKindObject(origin) ? origin : undefined;
}

/** BFe/HFe/jFe/zFe（@75193-75202）→ 提示来源标记词元。 */
const COMMAND_NAME_TAG = "command-name";
const LOCAL_COMMAND_STDOUT_TAG = "local-command-stdout";
const LOCAL_COMMAND_STDERR_TAG = "local-command-stderr";
const LOCAL_COMMAND_CAVEAT_TAG = "local-command-caveat";

/** U0n（@83149-83154）→ PROMPT_SOURCE_MARKERS：文本前缀 → 提示来源。 */
const PROMPT_SOURCE_MARKERS: [string, string][] = [
  [`<${COMMAND_NAME_TAG}>`, "record"],
  [`<${LOCAL_COMMAND_STDOUT_TAG}>`, "output"],
  [`<${LOCAL_COMMAND_STDERR_TAG}>`, "output"],
  [`<${LOCAL_COMMAND_CAVEAT_TAG}>`, "caveat"],
];

/** F0n（@83155-83168）→ promptSourceOf：user 消息末位 text 的前缀来源分类。 */
function promptSourceOf(entry: any): string | undefined {
  const content = entry.message?.content;
  const lastText =
    Array.isArray(content)
      ? (() => {
          for (let index = content.length - 1; index >= 0; index--) if (content[index]?.type === "text") return content[index];
          return;
        })()
      : undefined;
  const text = Array.isArray(content) ? lastText?.text : typeof content === "string" ? content : undefined;
  if (typeof text !== "string") return;
  return PROMPT_SOURCE_MARKERS.find(([marker]) => text.startsWith(marker))?.[1];
}

// ---------------------------------------------------------------------------
// [邻接补录 @78297-78344] 中断/工具拒绝文案
// ---------------------------------------------------------------------------

/** jDe（@78299-78312）→ INTERRUPTED_PREFIX_MESSAGES：中断类用户消息前缀（逐字）。 */
const INTERRUPTED_PREFIX_MESSAGES: string[] = [
  "[Request interrupted by user]",
  "[Request interrupted: the session ended before this agent finished. Nobody asked it to stop.]",
  "[Agent call interrupted: the process running this conversation stopped before this agent finished, so it returned no result. Nobody asked it to stop.]",
  "[Request interrupted by user for tool use]",
  "[Tool call did not complete: the turn was ended to deliver the message that follows. Nothing refused it; re-run it if still needed.]",
  "[Tool call interrupted: the session ended before this call's result was recorded, so its outcome is unknown. Check whether it took effect before relying on it or running it again.]",
  "[Tool call result not in this copy: this session was copied from another session before that session recorded this call's result. The call may have finished there, may still be running there, or may never have run. Check whether it took effect before relying on it or running it again.]",
  "The user doesn't want to take this action right now. STOP what you are doing and wait for the user to tell you how to proceed.",
  "[Tool call skipped: the turn was stopped before this call ran, by the check whose denial is on another call in this batch. Nothing refused this call and it had no effects; re-run it if still needed.]",
  "[Tool call skipped: the turn ended to deliver the message that follows before this call ran. Nothing refused it; re-run it if still needed.]",
];

/** oCn（@78319-78343）→ isInterruptedUserEntry：user 条目是否为中断/被打断类消息。 */
function isInterruptedUserEntry(entry: any): boolean {
  if (entry.type !== "user") return false;
  const content = entry.message?.content;
  if (typeof content === "string") return INTERRUPTED_PREFIX_MESSAGES.some((prefix) => content.startsWith(prefix));
  if (!Array.isArray(content)) return false;
  return (
    content.length > 0 &&
    content.every((part: any) => {
      const text = part?.type === "text" ? part.text : part?.type === "tool_result" && part.is_error === true ? part.content : undefined;
      return typeof text === "string" && INTERRUPTED_PREFIX_MESSAGES.some((prefix) => text.startsWith(prefix));
    })
  );
}

/** iCn（@78345）→ STREAM_CLOSED_REASONS：工具拒绝未答复原因（逐字）。 */
const STREAM_CLOSED_REASONS: string[] = ["stream-closed"];

/** sCn（@78346-78348）→ normalizeToolDenialUnanswered：白名单原因原样返回。 */
function normalizeToolDenialUnanswered(reason: unknown): string | undefined {
  return STREAM_CLOSED_REASONS.find((reason0) => reason0 === reason);
}

// ---------------------------------------------------------------------------
// [83852-83943] JRn：从条目 Map 沿 parentUuid 树回溯可投递主线（leaf 回溯）
// ---------------------------------------------------------------------------

/**
 * JRn（@83852-83943）→ resolveDeliverableChain：读增量消息的 leaf 回溯核心。
 * 1) compact_boundary 元数据重链（preservedMessages 重建 parentUuid 链 / preservedSegment
 *    改挂 anchor）；2) 从"最深的可投递根"回溯至 user/assistant 叶，得主线与已访问集；
 *    回溯失败则回退到各链首条 user/assistant 中最新者；3) 交 QRn 做流合并去重。
 * 每 kLe（8192）次迭代让步一次。
 */
async function resolveDeliverableChain(
  entries: TranscriptEntry[],
  found?: { found?: DeliverableChainFound },
): Promise<TranscriptEntry[]> {
  const byUuid = new Map<string, TranscriptEntry>();
  for (const entry of entries) byUuid.set(entry.uuid, entry);
  let yieldCounter = 0;
  for (const entry of byUuid.values()) {
    if (entry.type !== "system" || entry.subtype !== "compact_boundary") continue;
    const preserved = entry.compactMetadata?.preservedMessages;
    const preservedSegment = entry.compactMetadata?.preservedSegment;
    if (preserved) {
      if (preserved.uuids.length === 0 || preserved.uuids.some((uuid: string) => !byUuid.has(uuid))) continue;
      let anchorUuid = preserved.anchorUuid;
      for (const uuid of preserved.uuids) {
        const preservedEntry = byUuid.get(uuid)!; // 上方已校验 uuids 全部命中 byUuid
        byUuid.set(uuid, { ...preservedEntry, parentUuid: anchorUuid });
        anchorUuid = uuid;
      }
      const firstUuid = preserved.uuids[0];
      const lastUuid = preserved.uuids.at(-1);
      for (const [uuid, mapped] of byUuid) {
        if (++yieldCounter % COMPACT_REWRITE_YIELD_OPS === 0) await new Promise((resolve) => setImmediate(resolve));
        if (mapped.parentUuid === preserved.anchorUuid && uuid !== firstUuid) byUuid.set(uuid, { ...mapped, parentUuid: lastUuid });
      }
    } else if (preservedSegment) {
      const head = byUuid.get(preservedSegment.headUuid);
      if (head) byUuid.set(preservedSegment.headUuid, { ...head, parentUuid: preservedSegment.anchorUuid });
      for (const [uuid, mapped] of byUuid) {
        if (++yieldCounter % COMPACT_REWRITE_YIELD_OPS === 0) await new Promise((resolve) => setImmediate(resolve));
        if (mapped.parentUuid === preservedSegment.anchorUuid && uuid !== preservedSegment.headUuid)
          byUuid.set(uuid, { ...mapped, parentUuid: preservedSegment.tailUuid });
      }
    }
  }
  const orderIndex = new Map<string, number>();
  for (let index = 0; index < entries.length; index++) orderIndex.set(entries[index].uuid, index);
  const parented = new Set<string>();
  for (const entry of byUuid.values()) if (entry.parentUuid) parented.add(entry.parentUuid);
  const roots = [...byUuid.values()].filter((entry) => !parented.has(entry.uuid));
  const isDeliverableRoot = (entry: TranscriptEntry) =>
    !entry.isSidechain &&
    !entry.teamName &&
    entry.type !== "progress" &&
    !(entry.type === "attachment" && entry.attachment?.type === "fork_briefing");
  const deliverableParents = new Set<string>();
  for (const entry of byUuid.values()) if (entry.parentUuid && isDeliverableRoot(entry)) deliverableParents.add(entry.parentUuid);
  const deliverableRoots = [...byUuid.values()]
    .filter((entry) => isDeliverableRoot(entry) && !deliverableParents.has(entry.uuid))
    .sort((a, b) => (orderIndex.get(b.uuid) ?? -1) - (orderIndex.get(a.uuid) ?? -1));
  const consumed = new Set<string>();
  let terminal: TranscriptEntry | undefined;
  let terminalRoot: TranscriptEntry | undefined;
  for (const root of deliverableRoots) {
    const walked: string[] = [];
    const walkedSeen = new Set<string>();
    let cursor: TranscriptEntry | undefined = root;
    while (cursor && !consumed.has(cursor.uuid) && !walkedSeen.has(cursor.uuid)) {
      if (cursor.type === "user" || cursor.type === "assistant") {
        terminal = cursor;
        terminalRoot = root;
        break;
      }
      walkedSeen.add(cursor.uuid);
      walked.push(cursor.uuid);
      cursor = cursor.parentUuid ? byUuid.get(cursor.parentUuid) : undefined;
    }
    if (terminal) break;
    for (const uuid of walked) consumed.add(uuid);
  }
  let leaf = terminal;
  if (!leaf) {
    const chainHeads: TranscriptEntry[] = [];
    for (const root of roots) {
      let cursor: TranscriptEntry | undefined = root;
      const seen = new Set<string>();
      while (cursor) {
        if (seen.has(cursor.uuid)) break;
        seen.add(cursor.uuid);
        if (cursor.type === "user" || cursor.type === "assistant") {
          chainHeads.push(cursor);
          break;
        }
        cursor = cursor.parentUuid ? byUuid.get(cursor.parentUuid) : undefined;
      }
    }
    if (chainHeads.length === 0) return [];
    const plainHeads = chainHeads.filter((entry) => !entry.isSidechain && !entry.teamName && !entry.isMeta);
    const latestOf = (candidates: TranscriptEntry[]) =>
      candidates.reduce((best, candidate) => ((orderIndex.get(candidate.uuid) ?? -1) > (orderIndex.get(best.uuid) ?? -1) ? candidate : best));
    leaf = plainHeads.length > 0 ? latestOf(plainHeads) : latestOf(chainHeads);
  }
  const chain: TranscriptEntry[] = [];
  const chainSeen = new Set<string>();
  let cursor = byUuid.get(leaf.uuid);
  while (cursor) {
    if (chainSeen.has(cursor.uuid)) break;
    chainSeen.add(cursor.uuid);
    chain.push(cursor);
    cursor = cursor.parentUuid ? byUuid.get(cursor.parentUuid) : undefined;
  }
  chain.reverse();
  await new Promise((resolve) => setImmediate(resolve));
  if (found?.found) {
    found.found.terminal = leaf === terminal ? terminalRoot : undefined;
    found.found.leaf = leaf;
  }
  return mergeAssistantStreamDuplicates(byUuid, chain, chainSeen);
}

// ---------------------------------------------------------------------------
// [83945-83959] assistant 消息 id 与 user tool_result 判定
// ---------------------------------------------------------------------------

/** EN（@83945-83951）→ assistantMessageIdOf：assistant 条目的 message.id。 */
function assistantMessageIdOf(entry: TranscriptEntry): string | undefined {
  if (entry.type !== "assistant") return;
  const message = entry.message;
  if (typeof message !== "object" || message === null) return;
  const id = message.id;
  return typeof id === "string" ? id : undefined;
}

/** v2e（@83952-83959）→ isUserToolResultEntry：带 parentUuid 且 content 含 tool_result 的 user 条目。 */
function isUserToolResultEntry(entry: TranscriptEntry): boolean {
  if (entry.type !== "user" || !entry.parentUuid) return false;
  const message = entry.message;
  if (typeof message !== "object" || message === null) return false;
  const content = message.content;
  if (!Array.isArray(content)) return false;
  return content.some((part: any) => typeof part === "object" && part !== null && part.type === "tool_result");
}

// ---------------------------------------------------------------------------
// [83960-84081] QRn：assistant 流合并去重 + 未投递消息重排
// ---------------------------------------------------------------------------

/**
 * QRn（@83960-84081）→ mergeAssistantStreamDuplicates。
 * 参数：e=全条目 Map（uuid→entry），t=主线链（回溯所得），n=主线 uuid 集。
 * 返回：合并去重后的主线序列（同 message.id 的 assistant 分片归并为首个 uuid 的条目，
 * 其余分片 uuid 加入已投递集；未投递的 user/attachment 经 tool_use 配对重排进主线）。
 */
function mergeAssistantStreamDuplicates(
  entriesById: Map<string, TranscriptEntry>,
  chain: TranscriptEntry[],
  delivered: Set<string>,
): TranscriptEntry[] {
  const chainAssistant = chain.filter((entry) => entry.type === "assistant");
  if (chainAssistant.length === 0) return chain;
  const firstByMessageId = new Map<string, TranscriptEntry>();
  for (const entry of chainAssistant) {
    const messageId = assistantMessageIdOf(entry);
    if (messageId) firstByMessageId.set(messageId, entry);
  }
  const byMessageId = new Map<string, TranscriptEntry[]>();
  const toolUseOwner = new Map<string, TranscriptEntry | null>();
  const missed: TranscriptEntry[] = [];
  for (const entry of entriesById.values()) {
    const messageId = assistantMessageIdOf(entry);
    if (messageId) {
      const bucket = byMessageId.get(messageId);
      if (bucket) bucket.push(entry);
      else byMessageId.set(messageId, [entry]);
      for (const toolUseId of collectContentIds(entry, "tool_use", "id")) {
        const owner = toolUseOwner.get(toolUseId);
        toolUseOwner.set(toolUseId, owner === undefined || (owner !== null && assistantMessageIdOf(owner) === messageId) ? entry : null);
      }
    } else if (isUserToolResultEntry(entry)) missed.push(entry);
  }
  const placements = new Map<string | null | undefined, TranscriptEntry[]>();
  const seenPlacement = new Set<string>();
  const place = (anchorUuid: string | null | undefined, entry: TranscriptEntry) => {
    const placementKey = anchorUuid + "\n" + entry.uuid;
    if (seenPlacement.has(placementKey)) return;
    seenPlacement.add(placementKey);
    const bucket = placements.get(anchorUuid);
    if (bucket) bucket.push(entry);
    else placements.set(anchorUuid, [entry]);
  };
  const sameSidechain = (a: TranscriptEntry, b: TranscriptEntry) =>
    (a.isSidechain ?? false) === (b.isSidechain ?? false) && a.agentId === b.agentId;
  for (const entry of missed) {
    place(entry.parentUuid, entry);
    const sourceEntry =
      typeof entry.sourceToolAssistantUUID === "string" && entry.sourceToolAssistantUUID !== entry.parentUuid
        ? entriesById.get(entry.sourceToolAssistantUUID)
        : undefined;
    if (sourceEntry && sameSidechain(entry, sourceEntry)) place(sourceEntry.uuid, entry); // sourceEntry 出自 entriesById（键即 uuid）
    for (const toolUseId of collectContentIds(entry, "tool_result", "tool_use_id")) {
      const owner = toolUseOwner.get(toolUseId);
      if (owner && sameSidechain(entry, owner)) place(owner.uuid!, entry); // owner 出自 entriesById（键即 uuid）
    }
  }
  const chainToolResults = new Set<string>();
  for (const entry of chain) for (const toolUseId of collectContentIds(entry, "tool_result", "tool_use_id")) chainToolResults.add(toolUseId);
  let orderIndex: Map<string, number> | undefined;
  const orderOf = (entry: TranscriptEntry) => {
    if (orderIndex === undefined) {
      orderIndex = new Map();
      let index = 0;
      for (const uuid of entriesById.keys()) orderIndex.set(uuid, index++);
    }
    return orderIndex.get(entry.uuid!) ?? Number.MAX_SAFE_INTEGER; // 主线/条目键恒带 uuid
  };
  const seenMissed = new Set<string>();
  const appended = new Map<string, TranscriptEntry[]>();
  let appendedCount = 0;
  for (const entry of chainAssistant) {
    const messageId = assistantMessageIdOf(entry);
    if (!messageId || seenMissed.has(messageId)) continue;
    seenMissed.add(messageId);
    const group = byMessageId.get(messageId) ?? [entry];
    const groupUuids = new Set<string | undefined>(group.map((member) => member.uuid)); // 值恒为 string；键面放宽以容 parentUuid 透传
    const undelivered = group.filter((member) => !delivered.has(member.uuid!));
    const direct: TranscriptEntry[] = [];
    const deferred: TranscriptEntry[] = [];
    const seenDeferred = new Set<string>();
    for (const member of group)
      for (const missedEntry of placements.get(member.uuid) ?? []) {
        if (delivered.has(missedEntry.uuid!) || seenDeferred.has(missedEntry.uuid!)) continue;
        if ((seenDeferred.add(missedEntry.uuid!), groupUuids.has(missedEntry.parentUuid ?? undefined))) direct.push(missedEntry);
        else deferred.push(missedEntry);
      }
    if (deferred.length > 0) {
      const coveredToolResults = new Set(chainToolResults);
      for (const directEntry of direct)
        for (const toolUseId of collectContentIds(directEntry, "tool_result", "tool_use_id")) coveredToolResults.add(toolUseId);
      deferred.sort((a, b) => orderOf(a) - orderOf(b));
      for (const missedEntry of deferred) {
        const toolUseIds = collectContentIds(missedEntry, "tool_result", "tool_use_id");
        if (
          !toolUseIds.some((toolUseId) => {
            const owner = toolUseOwner.get(toolUseId);
            return !coveredToolResults.has(toolUseId) && !!owner && groupUuids.has(owner.uuid);
          })
        )
          continue;
        for (const toolUseId of toolUseIds) coveredToolResults.add(toolUseId);
        direct.push(missedEntry);
      }
    }
    if (undelivered.length === 0 && direct.length === 0) continue;
    const byTimestamp = (a: TranscriptEntry, b: TranscriptEntry) => (a.timestamp ?? "").localeCompare(b.timestamp ?? "");
    undelivered.sort(byTimestamp);
    direct.sort(byTimestamp);
    const anchor = firstByMessageId.get(messageId)!; // 原文保证：messageId 均来自 chainAssistant，必在 firstByMessageId 中
    const toAppend = [...undelivered, ...direct];
    for (const appendEntry of toAppend) delivered.add(appendEntry.uuid!); // 待追加条目恒带 uuid
    appendedCount += toAppend.length;
    appended.set(anchor.uuid, toAppend);
  }
  if (appendedCount === 0) return chain;
  const merged: TranscriptEntry[] = [];
  for (const entry of chain) {
    merged.push(entry);
    const toAppend = appended.get(entry.uuid);
    if (toAppend) merged.push(...toAppend);
  }
  return merged;
}

/** CA（@84082-84095）→ collectContentIds：message.content 中指定 type 块的指定 id 字段收集。 */
function collectContentIds(entry: TranscriptEntry, blockType: string, idField: string): string[] {
  const message = entry.message;
  if (typeof message !== "object" || message === null) return [];
  const content = message.content;
  if (!Array.isArray(content)) return [];
  const ids: string[] = [];
  for (const part of content) {
    if (typeof part !== "object" || part === null) continue;
    if (part.type !== blockType) continue;
    const id = part[idField];
    if (typeof id === "string") ids.push(id);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// [84096-84160] 提示角色分类与 local command 标注
// ---------------------------------------------------------------------------

/**
 * eOn（@84096-84106）→ classifyPromptRoles：自尾向首扫描，标记每条位置是否处于
 * "reply"（assistant/tool_result/中断类 system 消息之后）或 "prompt"（非 meta user）。
 */
function classifyPromptRoles(entries: TranscriptEntry[], caveatIds: Set<number>): boolean[] {
  // 原文 n[o] = r === "reply"（布尔：true=处于 reply 后、false=prompt 位）
  const roles: boolean[] = [];
  let role: "reply" | "prompt" | undefined;
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    roles[index] = role === "reply";
    if (entry.type === "assistant" || isUserToolResultEntry(entry) || isInterruptedUserEntry({ type: entry.type, message: entry.message }))
      role = "reply";
    else if (entry.type === "user" && !entry.isMeta && !entry.isCompactSummary && !caveatIds.has(index)) role = "prompt";
  }
  return roles;
}

/**
 * tOn（@84107-84126）→ collectCaveatTrailingIds：紧跟 caveat meta user 之后、连续的
 * record→output 序列（含首个 record）在附录中的位置集。
 */
function collectCaveatTrailingIds(entries: TranscriptEntry[]): Set<number> {
  const trailingIds = new Set<number>();
  const sourceOf = (entry: any) => (entry.promptSource === undefined ? promptSourceOf(entry) : undefined);
  entries.forEach((entry, index) => {
    if (entry.type !== "user" || !entry.isMeta || sourceOf(entry) !== "caveat") return;
    let sawRecord = false;
    for (let scan = index + 1; scan < entries.length; scan++) {
      const next = entries[scan];
      if (next.type === "assistant") break;
      if (next.type !== "user" || next.isMeta) continue;
      const source = sourceOf(next);
      if (source === "record" && !sawRecord) sawRecord = true;
      else if (source !== "output" || !sawRecord) break;
      trailingIds.add(scan);
    }
  });
  return trailingIds;
}

/** nOn（@84127-84135）→ annotateLocalCommandStates：对 caveat 尾部条目标注本地命令完成态。 */
function annotateLocalCommandStates(
  entries: TranscriptEntry[],
  { keepMeta, trailingIds, delivered }: { keepMeta: any; trailingIds?: Set<string>; delivered: Map<string, number> | undefined },
): TranscriptEntry[] {
  const caveatIds = collectCaveatTrailingIds(entries);
  const roles = classifyPromptRoles(entries, caveatIds);
  const deliveredFlags = deliveredFlagMapFor(entries, delivered);
  const allUuids = new Set(entries.map((entry) => entry.uuid));
  return entries.map((entry, index) =>
    caveatIds.has(index)
      ? { ...entry, isCompletedLocalCommand: true }
      : materializeQueuedCommandEntry(
          entry,
          deliveredFlags.get(index) ?? (roles[index] || (trailingIds?.has(entry.uuid) ?? false)),
          allUuids,
          keepMeta,
        ),
  );
}

/**
 * rOn（@84136-84160）→ deliveredFlagMapFor：按附件 delivery_id/source_uuid 分组，对照
 * delivered 计数集给出"该位置是否已投递"的标志表。
 */
function deliveredFlagMapFor(entries: TranscriptEntry[], delivered: Map<string, number> | undefined): Map<number, boolean> {
  const flags = new Map<number, boolean>();
  if (delivered === undefined || delivered.size === 0) return flags;
  const grouped = new Map<string, number[]>();
  entries.forEach((entry, index) => {
    const deliveryId = queuedAttachmentDeliveryId(entry);
    const sourceUuid = queuedAttachmentSourceUuid(entry);
    const countKey = deliveryId !== undefined ? deliveryCountKey(deliveryId) : sourceUuid !== undefined ? uuidCountKey(sourceUuid) : undefined;
    if (countKey === undefined || !delivered.has(countKey)) return;
    const bucket = grouped.get(countKey);
    if (bucket) bucket.push(index);
    else grouped.set(countKey, [index]);
  });
  for (const [countKey, indexes] of grouped) {
    if (countKey.startsWith("delivery:")) {
      for (const index of indexes) flags.set(index, delivered.has(entryCountKey(entries[index].uuid!))); // 已解析条目恒带 uuid
      continue;
    }
    const count = delivered.get(countKey);
    indexes.forEach((index, position) => {
      flags.set(index, position >= indexes.length - count!); // 分组键必存在于 delivered
    });
  }
  return flags;
}

// ---------------------------------------------------------------------------
// [84161-84237] queued_command 物化、可投递判定、线上消息构造、分页
// ---------------------------------------------------------------------------

/**
 * oOn（@84161-84202）→ materializeQueuedCommandEntry：把 attachment(queued_command) 条目
 * 物化为 user 条目（uuid 可被 source_uuid 替换；占用 uuid 已存在则放弃）。
 */
function materializeQueuedCommandEntry(
  entry: TranscriptEntry,
  deliver: boolean,
  usedUuids: Set<string>,
  keepMeta: any,
): TranscriptEntry {
  if (!deliver || entry.type !== "attachment" || typeof entry.attachment !== "object" || entry.attachment === null) return entry;
  const attachment = entry.attachment;
  const prompt = attachment.prompt;
  const origin = normalizeOriginObject(attachment.origin);
  if (
    attachment.type !== "queued_command" ||
    (Boolean(attachment.isMeta) && !keepMeta && !isMetaPermittedOrigin(origin)) ||
    (typeof prompt !== "string" && !Array.isArray(prompt))
  )
    return entry;
  const content = buildQueuedCommandUserContent(
    {
      type: "queued_command",
      prompt,
      source_uuid: typeof attachment.source_uuid === "string" ? attachment.source_uuid : undefined,
      isMeta: attachment.isMeta,
      forwardedIntent: attachment.forwardedIntent,
      commandMode: typeof attachment.commandMode === "string" ? attachment.commandMode : undefined,
      origin,
      runId: attachment.runId,
    },
    entry.uuid,
  );
  if (content === undefined || (content.uuid !== entry.uuid && usedUuids.has(content.uuid))) return entry;
  usedUuids.add(content.uuid);
  return {
    type: "user",
    uuid: content.uuid,
    parentUuid: entry.parentUuid,
    sessionId: entry.sessionId,
    timestamp: entry.timestamp,
    message: { role: "user", content: content.content },
    isMeta: content.isMeta,
    ...(content.origin !== undefined && { origin: content.origin }),
    isQueuedCommand: true,
    isSidechain: entry.isSidechain,
    teamName: entry.teamName,
  };
}

/** iOn（@84203-84211）→ isDeliverableEntry：可投递的 user/assistant（system 须显式开启）。 */
function isDeliverableEntry(entry: TranscriptEntry, includeSystemMessages: boolean): boolean {
  // 原文为空语句 if 链（user/assistant 恒过；system 须显式开启）——TS 禁空语句体，等价合并
  if (!(entry.type === "user" || entry.type === "assistant" || (entry.type === "system" && includeSystemMessages))) return false;
  if (entry.isMeta && !isMetaPermittedOrigin(entry.origin ?? undefined)) return false;
  if (entry.isSidechain) return false;
  if (entry.teamName) return false;
  return true;
}

/** sOn（@84212-84231）→ toWireIncrementalMessage：条目 → 线上增量消息形态。 */
function toWireIncrementalMessage(entry: TranscriptEntry, parentToolUseId?: string | null, parentAgentId?: string | null) {
  const origin = entry.origin != null ? wireOriginFrom(entry.origin) : undefined;
  const toolDenialUnanswered = normalizeToolDenialUnanswered(entry.toolDenialUnanswered);
  return {
    type: entry.type,
    uuid: entry.uuid,
    session_id: entry.sessionId,
    message: entry.message,
    parent_tool_use_id: parentToolUseId ?? null,
    parent_agent_id: parentAgentId ?? null,
    ...(entry.interruptedByShutdown === true && { interruptedByShutdown: true }),
    ...(toolDenialUnanswered !== undefined && { toolDenialUnanswered }),
    ...(entry.isCompactSummary === true && { isCompactSummary: true }),
    ...((entry.isMeta === true || entry.isCompactSummary === true || entry.isVisibleInTranscriptOnly === true) && { is_meta: true }),
    ...(entry.isQueuedCommand === true && { isQueuedCommand: true }),
    ...(entry.isCompletedLocalCommand === true && { isCompletedLocalCommand: true }),
    timestamp: entry.timestamp,
    ...(origin && { origin }),
  };
}

/** aOn（@84232-84237）→ sliceWithOffset：offset/limit 分页切片。 */
function sliceWithOffset<T>(items: T[], options?: { offset?: number; limit?: number }): T[] {
  const offset = options?.offset ?? 0;
  if (options?.limit !== undefined && options.limit > 0) return items.slice(offset, offset + options.limit);
  if (offset > 0) return items.slice(offset);
  return items;
}

// ---------------------------------------------------------------------------
// [84238-84311] 增量消息主链
// ---------------------------------------------------------------------------

/** lOn（@84238-84253）→ deriveMessagesFromParsed：已解析条目 → 增量消息（w2e 包装）。 */
async function deriveMessagesFromParsed(entries: unknown[], options?: IncrementalReadOptions): Promise<any[]> {
  const deliverable: TranscriptEntry[] = [];
  const tracker = newDeliveredTracker();
  for (const entry of entries) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as TranscriptEntry;
    trackDeliveredEntry(record, tracker);
    const type = record.type;
    if (
      (type === "user" || type === "assistant" || type === "progress" || type === "system" || type === "attachment") &&
      typeof record.uuid === "string"
    )
      deliverable.push(record);
  }
  return deriveIncrementalMessages(deliverable, options, deliveredCountsFromTracker(tracker));
}

/**
 * cOn（@84254-84286）→ collectSidechainMissed：按 parentUuid 树把未投递的 sidechain/
 * 错位消息（非 user/assistant 的附件行）重排进主线（时间序 DFS）。
 */
function collectSidechainMissed(entries: TranscriptEntry[], mainChain: TranscriptEntry[], leaf: TranscriptEntry): TranscriptEntry[] {
  const childrenByParent = new Map<string, TranscriptEntry[]>();
  for (const entry of entries)
    if (entry.parentUuid && entry.type !== "user" && entry.type !== "assistant") {
      const bucket = childrenByParent.get(entry.parentUuid);
      if (bucket) bucket.push(entry);
      else childrenByParent.set(entry.parentUuid, [entry]);
    }
  const byTimestamp = (a: TranscriptEntry, b: TranscriptEntry) =>
    (a.timestamp ?? "") < (b.timestamp ?? "") ? -1 : (a.timestamp ?? "") > (b.timestamp ?? "") ? 1 : 0;
  const chainUuids = new Set<string>(mainChain.map((entry) => entry.uuid));
  const entryByUuid = new Map<string, TranscriptEntry>(entries.map((entry) => [entry.uuid, entry] as const));
  const visited = new Set<string>();
  for (const entry of entries)
    if ((entry.type === "user" || entry.type === "assistant") && !entry.isSidechain && !entry.teamName && !chainUuids.has(entry.uuid)) {
      let parent = entry.parentUuid ? entryByUuid.get(entry.parentUuid) : undefined;
      while (parent && !chainUuids.has(parent.uuid) && !visited.has(parent.uuid))
        (visited.add(parent.uuid), (parent = parent.parentUuid ? entryByUuid.get(parent.parentUuid) : undefined));
    }
  const missed: TranscriptEntry[] = [];
  const stack: TranscriptEntry[] = [leaf];
  while (stack.length > 0) {
    const entry = stack.pop() as TranscriptEntry;
    if (entry !== leaf) {
      if (chainUuids.has(entry.uuid)) continue;
      if ((chainUuids.add(entry.uuid), isQueuedCommandAttachmentEntry(entry) && !visited.has(entry.uuid))) missed.push(entry);
    }
    const children = childrenByParent.get(entry.uuid) ?? [];
    const ordered = children.length > 1 ? [...children].sort(byTimestamp) : children;
    for (let index = ordered.length - 1; index >= 0; index--) if (!chainUuids.has(ordered[index].uuid!)) stack.push(ordered[index]);
  }
  return missed;
}

/** uOn（@84287-84290）→ isQueuedCommandAttachmentEntry：attachment(queued_command) 条目。 */
function isQueuedCommandAttachmentEntry(entry: TranscriptEntry): boolean {
  const attachment = entry.attachment;
  return entry.type === "attachment" && typeof attachment === "object" && attachment !== null && "type" in attachment && attachment.type === "queued_command";
}

/**
 * w2e（@84291-84300）→ deriveIncrementalMessages：全条目 → 增量消息序列。
 * leaf 回溯（resolveDeliverableChain）→ sidechain 错位收集 → 本地命令标注 →
 * 可投递过滤 → 线上形态 → 分页。
 */
async function deriveIncrementalMessages(
  entries: TranscriptEntry[],
  options?: IncrementalReadOptions,
  delivered?: Map<string, number>,
): Promise<any[]> {
  const found: DeliverableChainFound = {};
  const chain = await resolveDeliverableChain(entries, { found });
  const includeSystemMessages = options?.includeSystemMessages ?? false;
  const missed = collectSidechainMissed(entries, chain, found.leaf as TranscriptEntry);
  const messages = annotateLocalCommandStates(chain.concat(missed), {
    keepMeta: false,
    trailingIds: new Set(missed.map((entry) => entry.uuid!)), // queued_command 附件条目恒带 uuid
    delivered,
  })
    .filter((entry) => isDeliverableEntry(entry, includeSystemMessages))
    .map((entry) => toWireIncrementalMessage(entry));
  return sliceWithOffset(messages, options);
}

/**
 * dOn（@84301-84311）→ readIncrementalMessagesFromTranscript：给定 sessionId 从
 * transcript 读增量消息（sessionId 非法 → []）。
 */
export async function readIncrementalMessagesFromTranscript(
  sessionId: string,
  options?: IncrementalReadOptions,
  backend?: any,
  baseDir?: string,
): Promise<any[]> {
  if (!parseSessionUuid(sessionId)) return [];
  const hoverRestOn = isHoverRestEnabled();
  const hoverBackend = hoverRestOn ? backend : undefined;
  const resolved = await resolveTranscriptFile(sessionId, options?.dir, transcriptSourceFromBackend(hoverBackend), hoverRestOn, baseDir);
  if (!resolved) return [];
  const buffer = await readTranscriptBytes(resolved.filePath, resolved.fileSize, hoverBackend);
  if (!buffer) return [];
  const { entries, delivered } = await parseTranscriptBuffer(buffer);
  return deriveIncrementalMessages(entries, options, delivered);
}
