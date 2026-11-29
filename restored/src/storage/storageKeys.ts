/**
 * storageKeys.ts —— 存储键体系：分段校验、43 个命名空间的键构造器、键/scope 校验器、
 * 路径↔sidecar key 推导、后端可用性状态、head/tail 文件读取工具与尾部小工具。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [27441-27501]  分段校验 + 键构造器        ds/mc/Ix/Jd/F3/FD/r4t/o4t + Mf（Uf 模块，43 个命名空间逐条）
 *   - [27503-27505]  空占位/装配                $3/Bxe
 *   - [27565-27573]  后端可用性状态             Hxe → BackendAvailabilityState + l6r（jxe 模块）
 *   - [27575-27938]  键校验器                   Tg/Gxe/y4t 及其全部辅助（l4t/c4t/g4t/_4t/b4t/Xxe/eAe/
 *                    E4t/rAe/oAe/x4t/T4t/R4t/P4t/BD/L4t/N4t/HD/M4t/lAe/U4t/F4t/$4t/dAe/G4t/pAe/B3/q4t）
 *   - [27941-28125]  scope 校验器               H3/Y4t/Z4t/X4t + V4t 表 + W4t（jD 模块全部常量）
 *   - [28223-28241]  路径→sidecar key           j3 → sidecarKeyFromPath（z3 模块，J4t=6）
 *   - [28254-28290]  只读打开标志 + 后端探测态  mAe/hAe/g9r/_9r（gAe 模块）
 *   - [28294-28403]  head/tail 文件读取         Lx/eWt/_Ae/W3（zD 模块；fxe 经 platformOpenFlags 复用）
 *   - [28393-28403]  尾部小工具                 Qd/fke/Ig
 *
 * 原始压缩符号 → 新命名对照：
 *   ds   → isValidKeySegment            $xe → isOnlyDotsAndSpaces           e4t → hasAsideSuffixSegment
 *   JGt  → NUL_CHAR                     QGt → ASIDE_SUFFIX_RE               mc  → areValidSegments
 *   Ix   → isJsonlName                  Jd  → platformNamesOf               UD  → platformNamesCache
 *   n4t  → PLATFORM_NAMES_CACHE_MAX     t4t → splitDriveNames               F3  → trimTrailingDotsAndSpaces
 *   FD   → withOptionalField            r4t → buildTranscriptKey            o4t → buildLogKey
 *   Mf   → keys（键构造器表）            Uf  → （装配模块）
 *   $3   → （空占位）                    Bxe → （装配模块）
 *   Hxe  → BackendAvailabilityState     l6r → backendAvailabilityMemo       jxe → （装配模块）
 *   l4t  → invalidSegmentError          Tg  → validateKey                   Gxe → validateFields
 *   c4t  → isSegmentArrayField          g4t → isSessionJournalName          _4t → isSha256Hex
 *   y4t  → validateKeySpecifics         b4t → validateFileHistoryKey        Xxe → isValidMemoryLayer
 *   eAe  → isGlobalConfigCopyKind       E4t → validateTranscriptKeySpecifics
 *   rAe  → isRecordingStamp             oAe → isTerminalRecordingRelPath    x4t → recordingStampOfSegment
 *   T4t  → hasSessionSiblingSuffix      R4t → hasDirSyncSuffix              P4t → isReservedProjectEntryName
 *   BD   → validateSessionIdLike        L4t → isMetaTaskId                  N4t → includesMetaJsonName
 *   HD   → hasJsonlSegment              M4t → isValidLayer                  lAe → isValidLogChannel
 *   U4t  → validateLogKeySpecifics      F4t → validateTaskKeySpecifics      $4t → validateJobsRootKeySpecifics
 *   dAe  → isTimelineRelPath            G4t → isValidSessionLogName         pAe → validateDateParts
 *   B3   → matchesPattern               W4t → validateSessionLogScope       q4t → requiredFieldsForNamespace
 *   H3   → validateScope                Y4t → validateScopeSpecifics        Z4t → validateAgentMemoryScope
 *   X4t  → scopeFieldsForNamespace      V4t → SCOPE_FORBIDDEN_FIELDS       jD  → （装配模块）
 *   Wxe  → USER_CONFIG_DIR_NAMES(13)    Kxe → USER_CONFIG_DIR_NAMES_SET     qxe → USER_CONFIG_DIR_ERROR
 *   Vxe  → PLUGIN_REGISTRY_FILES(5)     u4t → PLUGIN_REGISTRY_FILES_SET    d4t → PLUGIN_REGISTRY_FILES_ERROR
 *   Yxe  → MARKETPLACE_FORMS(2)         p4t → MARKETPLACE_FORMS_SET         f4t → MARKETPLACE_FORMS_ERROR
 *   Zxe  → SESSION_JOURNAL_NAMES(1)     m4t → SESSION_JOURNAL_NAMES_SET     h4t → SESSION_JOURNAL_NAMES_ERROR
 *   Jxe  → GLOBAL_CONFIG_COPY_KINDS(2)  S4t → GLOBAL_CONFIG_COPY_KINDS_SET  Qxe → GLOBAL_CONFIG_COPY_KINDS_ERROR
 *   v4t  → CLOUD_SNAPSHOTS_DIR          tAe → RESERVED_PROJECT_ENTRY_NAMES(6)
 *   w4t  → RECORDING_STAMP_RE           C4t → RECORDING_STAMP_ERROR         $D  → TERMINAL_RECORDING_SUFFIX
 *   nAe  → TERMINAL_RECORDING_RELPATH_ERROR                                 iAe → SESSION_SIBLING_SUFFIXES(3)
 *   A4t  → SESSION_SIBLING_SUFFIXES_ERROR  sAe → DIR_SYNC_SUFFIX             k4t → DIR_SYNC_SUFFIX_ERROR
 *   O4t  → RESERVED_PROJECT_ENTRIES_ERROR  I4t → META_JSON_SUFFIX            D4t → META_TASK_ID_ERROR
 *   Dx   → JSONL_STREAM_ERROR           aAe → LOG_CHANNEL_ERROR             cAe → TIMELINE_NAME
 *   uAe  → TIMELINE_RELPATH_ERROR       B4t → YEAR_RE                       zxe → TWO_DIGIT_RE
 *   H4t  → SESSION_LOG_NAME_RE          j4t → SESSION_LOG_NAME_MAX(128)     z4t → WINDOWS_DEVICE_NAME_RE
 *   K4t  → DRAFT_KEY_RE                 j3  → sidecarKeyFromPath            J4t → MAX_SIDECAR_DEPTH(6)
 *   cS   → pathMod                      z3  → （装配模块）
 *   mAe  → readOnlyOpenFlagsForPlatform hAe → BackendProbeState             g9r → MAX_INT32_DIGITS
 *   _9r  → backendProbeMemo             gAe → （装配模块）
 *   Lx   → readFileHeadOrTail           eWt → isMissingPathError            _Ae → readFullAt
 *   W3   → decodeBufferWithSniff        yAe → nodeFs   Ff → fsPromises      zD  → （装配模块）
 *   Qd   → cseSessionIdToStorageId      fke → toolPermissionRuleNames       Ig  → permissionRulePairs
 *   po   → projectsDir（transcriptRead 同体）  kD → FILE_HISTORY_BACKUP_RE（transcriptRead 同体）
 *   fxe  → sniffEncodingFromBom（platformOpenFlags 同体）
 *   lt   → PerObjectMemo（../core/noWorkingDirError）
 *
 * [还原省略] Bxe/jxe/z3/gAe/zD 装配的 init 依赖声明（Zt/fw/jd/lu/$C/Ur 等）；
 * [还原省略] 28404-28424 的 mke 技能模式变量声明（FKt/$f/mS/Dg…）归属下一批次
 * （28425-31867），本文件不还原。动态 JSON 形参按 any 还原（tsconfig noImplicitAny=false）。
 */

import * as fsPromises from "fs/promises";
import * as fsNode from "fs";
import * as pathMod from "path";
import { PerObjectMemo } from "../core/noWorkingDirError";
import { sniffEncodingFromBom } from "./platformOpenFlags";
import { FILE_HISTORY_BACKUP_RE, projectsDir } from "./transcriptRead";

// ---------------------------------------------------------------------------
// 键/校验错误形态（$e @5383 同体：{ code, argument, reason? }）
// ---------------------------------------------------------------------------

export interface StorageValidationError {
  code: "InvalidArgument";
  argument: string;
  reason?: string;
}

/** $e → validationError。 */
function validationError(argument: string, reason?: string): StorageValidationError {
  return { code: "InvalidArgument", argument, ...(reason !== undefined && { reason }) };
}

// ---------------------------------------------------------------------------
// [27441-27501] Uf：分段校验 + 键构造器
// ---------------------------------------------------------------------------

const NUL_CHAR = String.fromCharCode(0);
const ASIDE_SUFFIX_RE = /^\.[0-9a-f]{16}\.aside$/;

/** e4t → hasAsideSuffixSegment：首字符为 '.' 且存在 `.xxxxxxxxxxxxxxxx.aside` 段。 */
function hasAsideSuffixSegment(name: string): boolean {
  if (name.charCodeAt(0) !== 46) return false;
  return platformNamesOf(name).some((segment) => ASIDE_SUFFIX_RE.test(segment));
}

/** $xe → isOnlyDotsAndSpaces。 */
function isOnlyDotsAndSpaces(name: string): boolean {
  return typeof name === "string" && /^[. ]+$/.test(name);
}

/** ds → isValidKeySegment：非空、非纯点空格、无路径分隔符、无 NUL、无 set-aside 形态。 */
export function isValidKeySegment(name: unknown): boolean {
  return !(
    typeof name !== "string" ||
    name.length === 0 ||
    isOnlyDotsAndSpaces(name) ||
    name.includes("/") ||
    name.includes("\\") ||
    name.includes(NUL_CHAR) ||
    hasAsideSuffixSegment(name)
  );
}

/** mc → areValidSegments：全部段合法。 */
export function areValidSegments(segments: unknown[]): boolean {
  return segments.length > 0 && segments.every(isValidKeySegment);
}

/** Ix → isJsonlName：任一平台名以 .jsonl 结尾。 */
export function isJsonlName(name: string): boolean {
  return platformNamesOf(name).some((segment) => segment.endsWith(".jsonl"));
}

const platformNamesCache = new Map<string, readonly string[]>();
const PLATFORM_NAMES_CACHE_MAX = 32768;

/** Jd → platformNamesOf：name 的平台化命名族（带缓存；容量满时整体清空）。 */
export function platformNamesOf(name: string): readonly string[] {
  const cached = platformNamesCache.get(name);
  if (cached !== undefined) return cached;
  const names = Object.freeze(splitDriveNames(name));
  if (platformNamesCache.size >= PLATFORM_NAMES_CACHE_MAX) platformNamesCache.clear();
  platformNamesCache.set(name, names);
  return names;
}

/** t4t → splitDriveNames：小写化后按 `:` 切出 [全名, 盘名]（无盘符则只有全名）。 */
function splitDriveNames(name: string): string[] {
  const lower = name.toLowerCase();
  const colon = lower.indexOf(":");
  return colon === -1 ? [trimTrailingDotsAndSpaces(lower)] : [trimTrailingDotsAndSpaces(lower), trimTrailingDotsAndSpaces(lower.slice(0, colon))];
}

/** F3 → trimTrailingDotsAndSpaces：剥尾部 '.' 与 ' '。 */
function trimTrailingDotsAndSpaces(name: string): string {
  let end = name.length;
  while (end > 0) {
    const code = name.charCodeAt(end - 1);
    if (code !== 46 && code !== 32) break;
    end -= 1;
  }
  return end === name.length ? name : name.slice(0, end);
}

/** FD → withOptionalField：字段存在时展开进键对象。 */
function withOptionalField(base: StorageKeyRecord, field: string, value: unknown): StorageKeyRecord {
  return value === undefined ? base : { ...base, [field]: value };
}

/** r4t → buildTranscriptKey。 */
function buildTranscriptKey(projectKey: string, sessionId: string, agentId?: string, agentRelPath?: string[]): StorageKeyRecord {
  const withAgent = withOptionalField(
    { namespace: "transcript", projectKey, sessionId },
    "agentId",
    agentId,
  );
  return withOptionalField(withAgent, "agentRelPath", agentRelPath);
}

/** o4t → buildLogKey。 */
function buildLogKey(
  sessionId: string,
  channel: string,
  options?: { agentId?: string; runId?: string },
): StorageKeyRecord {
  const withAgent = withOptionalField({ namespace: "log", sessionId, channel }, "agentId", options?.agentId);
  return withOptionalField(withAgent, "runId", options?.runId);
}

/** 键对象（namespace + 任意维度字段）。 */
export interface StorageKeyRecord {
  namespace: string;
  [field: string]: unknown;
}

/**
 * Mf → keys：存储键构造器表（43 个命名空间逐条，@27474-27548）。
 */
export const keys = {
  transcript: buildTranscriptKey,
  journal: (projectKey: string, sessionId: string, agentRelPath: string[]) => ({
    namespace: "transcript",
    projectKey,
    sessionId,
    agentRelPath,
    journal: true,
  }),
  sessionJournal: (projectKey: string, sessionId: string, sessionJournal: string) => ({
    namespace: "transcript",
    projectKey,
    sessionId,
    sessionJournal,
  }),
  history: () => ({ namespace: "history" }),
  log: buildLogKey,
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
  pluginCache: (marketplace: string, plugin: string, version: string, relPath: string[]) => ({
    namespace: "pluginCache",
    marketplace,
    plugin,
    version,
    relPath,
  }),
  cache: (store: string, id: string) => ({ namespace: "cache", store, id }),
  paste: (id: string) => ({ namespace: "paste", id }),
  state: (id: string) => ({ namespace: "state", id }),
  pluginAssetCache: (digest: string) => ({ namespace: "pluginAssetCache", digest }),
  plan: (name: string) => ({ namespace: "plan", name }),
  daemon: (relPath: string[]) => ({ namespace: "daemon", relPath }),
  feedbackDraft: (draftId: string) => ({ namespace: "feedbackDraft", draftId }),
  agentMemory: (agentType: string, relPath: string[]) => ({
    namespace: "agentMemory",
    layer: "user",
    agentType,
    relPath,
  }),
  identity: () => ({ namespace: "identity" }),
  team: (team: string) => ({ namespace: "team", team }),
  sidecar: (projectKey: string, sessionId: string, relPath: string[]) => ({
    namespace: "sidecar",
    projectKey,
    sessionId,
    relPath,
  }),
  mailbox: (team: string, teammate: string) => ({ namespace: "mailbox", team, teammate }),
  scratch: (sessionId: string, relPath: string[]) => ({ namespace: "scratch", sessionId, relPath }),
  userConfigDir: (dir: string, relPath: string[]) => ({ namespace: "userConfigDir", dir, relPath }),
  fileHistory: (sessionId: string, backupFileName: string) => ({ namespace: "fileHistory", sessionId, backupFileName }),
  job: (jobId: string, relPath: string[]) => ({ namespace: "job", jobId, relPath }),
  jobTimeline: (jobId: string) => ({ namespace: "jobTimeline", jobId }),
  recording: (projectKey: string, sessionId: string, stamp: string) => ({
    namespace: "recording",
    projectKey,
    sessionId,
    stamp,
  }),
  sessionLog: (projectKey: string, date: { year?: string; month?: string; day?: string }, logName: string) => ({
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
};

// [还原省略] $3 空占位与 Bxe 装配（@27503-27505，仅 init 依赖声明）。

// ---------------------------------------------------------------------------
// [27565-27573] jxe：后端可用性状态
// ---------------------------------------------------------------------------

/** Hxe → BackendAvailabilityState：available/probing 双态 + proc 不可读告警闩。 */
export class BackendAvailabilityState {
  available: boolean | undefined = undefined;
  probing: unknown = undefined;
  procUnreadableLogged = false;
}

/** l6r：per-host BackendAvailabilityState 记忆体。 */
export const backendAvailabilityMemo = new PerObjectMemo<BackendAvailabilityState>(
  () => new BackendAvailabilityState(),
);

// ---------------------------------------------------------------------------
// [27575-27938] 键校验器
// ---------------------------------------------------------------------------

/** l4t → invalidSegmentError。 */
function invalidSegmentError(argument: string): StorageValidationError {
  return validationError(
    argument,
    "expected a segment that is not empty or made only of dots and spaces, with no path separator, NUL or set-aside shape",
  );
}

/** 校验字段三元组：[字段名, 值, "optional"?]。 */
type KeyFieldSpec = [string, any] | [string, any, "optional"];

/**
 * Tg → validateKey：键对象整体校验；返回错误对象或 undefined。
 */
export function validateKey(key: any): StorageValidationError | undefined {
  if (typeof key !== "object" || key === null) return validationError("key", "expected a key object");
  const specific = validateKeySpecifics(key);
  if (specific !== undefined) return specific;
  const fields = requiredFieldsForNamespace(key);
  if (fields === undefined) return validationError("key", `${key.namespace} is not a storage namespace`);
  return validateFields("key", fields);
}

/** Gxe → validateFields：逐字段必填/段数组/段名校验。 */
export function validateFields(prefix: string, fields: KeyFieldSpec[]): StorageValidationError | undefined {
  for (const [field, value, mode] of fields) {
    const argument = `${prefix}.${field}`;
    if (value === undefined) {
      if (mode !== "optional") return validationError(argument, "required");
    } else if (isSegmentArrayField(field)) {
      if (
        !(
          prefix === "scope" &&
          field === "agentRelPath" &&
          Array.isArray(value) &&
          value.length === 0
        ) &&
        (!Array.isArray(value) || !areValidSegments(value))
      ) {
        return validationError(
          argument,
          "expected a non-empty array of segments, none empty or made only of dots and spaces, with no path separator, NUL or set-aside shape",
        );
      }
    } else if (typeof value !== "string" || !isValidKeySegment(value)) {
      return invalidSegmentError(argument);
    }
  }
  return;
}

/** c4t → isSegmentArrayField：relPath / agentRelPath 是段数组字段。 */
function isSegmentArrayField(field: string): boolean {
  return field === "relPath" || field === "agentRelPath";
}

/** g4t → isSessionJournalName。 */
function isSessionJournalName(name: string): boolean {
  return SESSION_JOURNAL_NAMES_SET.has(name);
}

/** _4t → isSha256Hex。 */
function isSha256Hex(value: unknown): boolean {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/** y4t → validateKeySpecifics：按命名空间的专属校验（@27615-27688）。 */
function validateKeySpecifics(key: any): StorageValidationError | undefined {
  if (key.namespace === "transcript") return validateTranscriptKeySpecifics(key);
  if (key.namespace === "pluginAssetCache" && !isSha256Hex(key.digest)) {
    return validationError("key.digest", "must be a SHA-256 digest: 64 lowercase hexadecimal characters");
  }
  if (key.namespace === "globalConfig" && "kind" in key) {
    if (!isGlobalConfigCopyKind(key.kind)) return validationError("key.kind", GLOBAL_CONFIG_COPY_KINDS_ERROR);
    if (typeof key.stamp !== "string") return validationError("key.stamp", "a recovery copy key carries its stamp");
  }
  if (key.namespace === "task") return validateTaskKeySpecifics(key);
  if (key.namespace === "sidecar") {
    const sessionIdError = validateSessionIdLike("key.sessionId", key.sessionId);
    if (sessionIdError !== undefined) return sessionIdError;
    if (hasJsonlSegment(key.relPath)) return validationError("key.relPath", JSONL_STREAM_ERROR);
    return isTerminalRecordingRelPath(key.relPath) ? validationError("key.relPath", TERMINAL_RECORDING_RELPATH_ERROR) : undefined;
  }
  if (key.namespace === "recording") {
    return (
      validateSessionIdLike("key.sessionId", key.sessionId) ??
      (isRecordingStamp(key.stamp) ? undefined : validationError("key.stamp", RECORDING_STAMP_ERROR))
    );
  }
  if (key.namespace === "jobsRoot") return validateJobsRootKeySpecifics(key);
  if (key.namespace === "userConfigDir" && !USER_CONFIG_DIR_NAMES_SET.has(key.dir)) {
    return validationError("key.dir", USER_CONFIG_DIR_ERROR);
  }
  if (key.namespace === "fileHistory") return validateFileHistoryKey(key);
  if (key.namespace === "settings" && !isValidLayer(key.layer)) {
    return validationError("key.layer", "must be user, project or local");
  }
  if (key.namespace === "log") return validateLogKeySpecifics(key);
  if (key.namespace === "job" && isTimelineRelPath(key.relPath)) {
    return validationError("key.relPath", TIMELINE_RELPATH_ERROR);
  }
  if (key.namespace === "sessionLog") {
    return (
      validateDateParts("key", key) ??
      (isValidSessionLogName(key.logName)
        ? undefined
        : validationError(
            "key.logName",
            "must be the session-log stem <sessionId8>[-<title-slug>]: up to eight word characters, then lower-case a-z / 0-9 runs joined by single hyphens; not a bare device name",
          ))
    );
  }
  if (key.namespace === "pluginRegistry" && !PLUGIN_REGISTRY_FILES_SET.has(key.file)) {
    return validationError("key.file", PLUGIN_REGISTRY_FILES_ERROR);
  }
  if (key.namespace === "marketplaceCache") {
    if (!("relPath" in key)) return MARKETPLACE_FORMS_SET.has(key.form) ? undefined : validationError("key.form", MARKETPLACE_FORMS_ERROR);
    return key.form === undefined ? undefined : validationError("key.form", "a tree file key carries relPath, not form");
  }
  if (key.namespace !== "agentMemory") return;
  if (!isValidMemoryLayer(key.layer)) return validationError("key.layer", "must be user, project or local");
  if (key.layer === "user" && "projectKey" in key) {
    return validationError("key.projectKey", "the user layer is not keyed by project");
  }
  if (key.layer !== "user" && typeof key.projectKey !== "string") {
    return validationError("key.projectKey", "required for the project and local layers");
  }
  return typeof key.agentType === "string" ? undefined : validationError("key.agentType", "an agent memory key names its agent");
}

/** b4t → validateFileHistoryKey。 */
function validateFileHistoryKey(key: any): StorageValidationError | undefined {
  return typeof key.backupFileName !== "string" || !FILE_HISTORY_BACKUP_RE.test(key.backupFileName)
    ? validationError("key.backupFileName", "must be a backup file name the engine has ever written (hex hash @v version)")
    : undefined;
}

/** Xxe → isValidMemoryLayer。 */
function isValidMemoryLayer(layer: unknown): boolean {
  return layer === "user" || layer === "project" || layer === "local";
}

/** eAe → isGlobalConfigCopyKind。 */
function isGlobalConfigCopyKind(kind: unknown): boolean {
  return GLOBAL_CONFIG_COPY_KINDS_SET.has(kind as string);
}

/** E4t → validateTranscriptKeySpecifics（@27656-27675）。 */
function validateTranscriptKeySpecifics(key: any): StorageValidationError | undefined {
  const sessionIdError = validateSessionIdLike("key.sessionId", key.sessionId);
  if (sessionIdError !== undefined) return sessionIdError;
  if (hasJsonlSegment(key.agentRelPath)) return validationError("key.agentRelPath", JSONL_STREAM_ERROR);
  if ("sessionJournal" in key) {
    if (typeof key.sessionJournal !== "string" || !isSessionJournalName(key.sessionJournal)) {
      return validationError("key.sessionJournal", SESSION_JOURNAL_NAMES_ERROR);
    }
    return key.agentId === undefined && key.agentRelPath === undefined && !("journal" in key)
      ? undefined
      : validationError(
          "key.sessionJournal",
          "a session journal key names the session's own journal: no agentId, agentRelPath or run journal",
        );
  }
  if ("journal" in key) {
    if (key.journal !== true) return validationError("key.journal", "must be true");
    if (!Array.isArray(key.agentRelPath)) return validationError("key.agentRelPath", "a run journal key carries its run directory");
    return key.agentId === undefined
      ? undefined
      : validationError("key.agentId", "a transcript key names an agent transcript or the run journal, never both");
  }
  return key.agentRelPath !== undefined && key.agentId === undefined
    ? validationError("key.agentRelPath", "requires agentId or journal")
    : undefined;
}

/** rAe → isRecordingStamp：1-16 位十进制数字。 */
function isRecordingStamp(value: unknown): boolean {
  return typeof value === "string" && RECORDING_STAMP_RE.test(value);
}

/** oAe → isTerminalRecordingRelPath：relPath 首段某平台名带 `<stamp>.cast` 尾。 */
function isTerminalRecordingRelPath(relPath: unknown): boolean {
  return Array.isArray(relPath) && typeof relPath[0] === "string" && platformNamesOf(relPath[0]).some((segment) => recordingStampOfSegment(segment) !== undefined);
}

/** x4t → recordingStampOfSegment：剥 `.cast` 尾后应为 1-16 位数字，返回 stamp。 */
function recordingStampOfSegment(segment: string): string | undefined {
  if (!segment.endsWith(TERMINAL_RECORDING_SUFFIX)) return;
  const stamp = segment.slice(0, -TERMINAL_RECORDING_SUFFIX.length);
  return isRecordingStamp(stamp) ? stamp : undefined;
}

/** T4t → hasSessionSiblingSuffix。 */
function hasSessionSiblingSuffix(name: string): boolean {
  return platformNamesOf(name).some((segment) => SESSION_SIBLING_SUFFIXES.some((suffix) => segment.endsWith(suffix)));
}

/** R4t → hasDirSyncSuffix。 */
function hasDirSyncSuffix(name: string): boolean {
  return platformNamesOf(name).some((segment) => segment.endsWith(DIR_SYNC_SUFFIX));
}

/** P4t → isReservedProjectEntryName。 */
function isReservedProjectEntryName(name: string): boolean {
  return platformNamesOf(name).some((segment) => RESERVED_PROJECT_ENTRY_NAMES.has(segment));
}

/** BD → validateSessionIdLike：sessionId 形态字段的保留名/保留尾/.jsonl 检查。 */
function validateSessionIdLike(argument: string, value: unknown): StorageValidationError | undefined {
  if (typeof value !== "string") return;
  if (isReservedProjectEntryName(value)) return validationError(argument, RESERVED_PROJECT_ENTRIES_ERROR);
  if (hasSessionSiblingSuffix(value)) return validationError(argument, SESSION_SIBLING_SUFFIXES_ERROR);
  if (hasDirSyncSuffix(value)) return validationError(argument, DIR_SYNC_SUFFIX_ERROR);
  return isJsonlName(value) ? validationError(argument, JSONL_STREAM_ERROR) : undefined;
}

/** L4t → isMetaTaskId：`<taskId>.json` 的平台名含 ".meta.json"。 */
function isMetaTaskId(taskId: string): boolean {
  return includesMetaJsonName(`${taskId}.json`);
}

/** N4t → includesMetaJsonName。 */
function includesMetaJsonName(name: string): boolean {
  return platformNamesOf(name).includes(META_JSON_SUFFIX);
}

/** HD → hasJsonlSegment：段数组中存在 .jsonl 段。 */
function hasJsonlSegment(relPath: unknown): boolean {
  return Array.isArray(relPath) && relPath.some((segment) => typeof segment === "string" && isJsonlName(segment));
}

/** M4t → isValidLayer。 */
function isValidLayer(layer: unknown): boolean {
  return layer === "user" || layer === "project" || layer === "local";
}

/** lAe → isValidLogChannel：debug | telemetry | apiDump。 */
function isValidLogChannel(channel: unknown): boolean {
  return channel === "debug" || channel === "telemetry" || channel === "apiDump";
}

/** U4t → validateLogKeySpecifics（@27730-27741）。 */
function validateLogKeySpecifics(key: any): StorageValidationError | undefined {
  if (!isValidLogChannel(key.channel)) return validationError("key.channel", LOG_CHANNEL_ERROR);
  if (key.channel !== "apiDump") return;
  for (const field of ["agentId", "runId"]) {
    if (field in key && key[field] !== undefined) {
      return validationError(
        `key.${field}`,
        "an apiDump key names its dump by one id — the agent's for a subagent's requests, else the session's (today's dump-prompts/<id>.jsonl); agentId and runId nest nothing on this channel",
      );
    }
  }
  return;
}

/** F4t → validateTaskKeySpecifics（@27742-27762）。 */
function validateTaskKeySpecifics(key: any): StorageValidationError | undefined {
  if ("taskId" in key && ("meta" in key || "highWaterMark" in key)) {
    return validationError(
      "key.taskId",
      "a task key names an item, the list metadata or the list high-water mark, never more than one",
    );
  }
  if ("meta" in key && "highWaterMark" in key) {
    return validationError(
      "key.highWaterMark",
      "a task key names an item, the list metadata or the list high-water mark, never more than one",
    );
  }
  if ("meta" in key && key.meta !== true) return validationError("key.meta", "must be true");
  if ("highWaterMark" in key && key.highWaterMark !== true) return validationError("key.highWaterMark", "must be true");
  if (typeof key.listId !== "string") return validationError("key.listId", "a task key carries its listId");
  if ("meta" in key || "highWaterMark" in key) return;
  if (typeof key.taskId !== "string") return validationError("key.taskId", "a task item key carries its taskId");
  return isMetaTaskId(key.taskId) ? validationError("key.taskId", META_TASK_ID_ERROR) : undefined;
}

/** $4t → validateJobsRootKeySpecifics（@27763-27771）。 */
function validateJobsRootKeySpecifics(key: any): StorageValidationError | undefined {
  if ("file" in key && "draftKey" in key) {
    return validationError("key.draftKey", "a jobs-root key names the pins file or one draft, never both");
  }
  if ("file" in key) return key.file === "pins" ? undefined : validationError("key.file", "must be pins");
  if (typeof key.draftKey !== "string") return validationError("key.draftKey", "a jobs-root draft key carries its draftKey");
  return DRAFT_KEY_RE.test(key.draftKey) ? undefined : validationError("key.draftKey", "must be 8 lowercase hex characters");
}

/** dAe → isTimelineRelPath：relPath 首段某平台名为 timeline.jsonl。 */
function isTimelineRelPath(relPath: unknown): boolean {
  return Array.isArray(relPath) && typeof relPath[0] === "string" && platformNamesOf(relPath[0]).includes(TIMELINE_NAME);
}

/** G4t → isValidSessionLogName（长度 ≤128，白名单形，非 Windows 设备名）。 */
function isValidSessionLogName(name: unknown): boolean {
  return typeof name === "string" && name.length <= SESSION_LOG_NAME_MAX && SESSION_LOG_NAME_RE.test(name) && !WINDOWS_DEVICE_NAME_RE.test(name);
}

/** pAe → validateDateParts：year/month/day 形状校验（前缀 "key" 或 "scope"）。 */
function validateDateParts(prefix: string, container: any): StorageValidationError | undefined {
  if (container.year !== undefined && !matchesPattern(YEAR_RE, container.year)) {
    return validationError(`${prefix}.year`, "must be four digits (YYYY)");
  }
  if (container.month !== undefined && !matchesPattern(TWO_DIGIT_RE, container.month)) {
    return validationError(`${prefix}.month`, "must be two digits (MM)");
  }
  if (container.day !== undefined && !matchesPattern(TWO_DIGIT_RE, container.day)) {
    return validationError(`${prefix}.day`, "must be two digits (DD)");
  }
  return;
}

/** B3 → matchesPattern。 */
function matchesPattern(pattern: RegExp, value: unknown): boolean {
  return typeof value === "string" && pattern.test(value);
}

/** W4t → validateSessionLogScope：年月日逐级依赖（@27803-27808）。 */
function validateSessionLogScope(scope: any): StorageValidationError | undefined {
  if (scope.year !== undefined && scope.projectKey === undefined) {
    return validationError("scope.projectKey", "required when year is given");
  }
  if (scope.month !== undefined && scope.year === undefined) {
    return validationError("scope.year", "required when month is given");
  }
  if (scope.day !== undefined && scope.month === undefined) {
    return validationError("scope.month", "required when day is given");
  }
  return validateDateParts("scope", scope);
}

/** q4t → requiredFieldsForNamespace：每命名空间的必填字段表（@27811-27920）。 */
function requiredFieldsForNamespace(key: any): KeyFieldSpec[] | undefined {
  switch (key.namespace) {
    case "transcript":
      return [
        ["projectKey", key.projectKey],
        ["sessionId", key.sessionId],
        ["agentId", key.agentId, "optional"],
        ["agentRelPath", key.agentRelPath, "optional"],
      ];
    case "history":
    case "identity":
      return [];
    case "globalConfig":
      return "kind" in key ? [["stamp", key.stamp]] : [];
    case "settings":
      return key.layer === "user"
        ? []
        : key.layer === "project"
          ? [["projectKey", key.projectKey]]
          : [["consentRootKey", key.consentRootKey]];
    case "task":
      return "taskId" in key
        ? [
            ["listId", key.listId],
            ["taskId", key.taskId],
          ]
        : [["listId", key.listId]];
    case "memory":
      return [
        ["projectKey", key.projectKey],
        ["relPath", key.relPath],
      ];
    case "pluginRegistry":
      return [];
    case "marketplaceCache":
      return "relPath" in key
        ? [
            ["marketplace", key.marketplace],
            ["relPath", key.relPath],
          ]
        : [["marketplace", key.marketplace]];
    case "pluginCache":
      return [
        ["marketplace", key.marketplace],
        ["plugin", key.plugin],
        ["version", key.version],
        ["relPath", key.relPath],
      ];
    case "cache":
      return [
        ["store", key.store],
        ["id", key.id],
      ];
    case "paste":
      return [["id", key.id]];
    case "pluginAssetCache":
      return [["digest", key.digest]];
    case "state":
      return [["id", key.id]];
    case "plan":
      return [["name", key.name]];
    case "feedbackDraft":
      return [["draftId", key.draftId]];
    case "agentMemory":
      return [
        ...(key.layer === "user" ? ([] as KeyFieldSpec[]) : ([["projectKey", key.projectKey]] as KeyFieldSpec[])),
        ["agentType", key.agentType],
        ["relPath", key.relPath],
      ];
    case "team":
      return [["team", key.team]];
    case "sidecar":
      return [
        ["projectKey", key.projectKey],
        ["sessionId", key.sessionId],
        ["relPath", key.relPath],
      ];
    case "scratch":
      return [
        ["sessionId", key.sessionId],
        ["relPath", key.relPath],
      ];
    case "userConfigDir":
      return [["relPath", key.relPath]];
    case "fileHistory":
      return [
        ["sessionId", key.sessionId],
        ["backupFileName", key.backupFileName],
      ];
    case "job":
      return [
        ["jobId", key.jobId],
        ["relPath", key.relPath],
      ];
    case "daemon":
      return [["relPath", key.relPath]];
    case "jobsRoot":
      return "file" in key ? [] : [["draftKey", key.draftKey]];
    case "session":
      return [["file", key.file]];
    case "bridgePointer":
    case "sessionAliases":
      return [["projectKey", key.projectKey]];
    case "dirSyncRecord":
      return [
        ["projectKey", key.projectKey],
        ["sessionId", key.sessionId],
      ];
    case "mailbox":
      return [
        ["team", key.team],
        ["teammate", key.teammate],
      ];
    case "log":
      return [
        ["sessionId", key.sessionId],
        ["agentId", key.agentId, "optional"],
        ["runId", key.runId, "optional"],
      ];
    case "jobTimeline":
      return [["jobId", key.jobId]];
    case "recording":
      return [
        ["projectKey", key.projectKey],
        ["sessionId", key.sessionId],
        ["stamp", key.stamp],
      ];
    case "sessionLog":
      return [
        ["projectKey", key.projectKey],
        ["year", key.year],
        ["month", key.month],
        ["day", key.day],
        ["logName", key.logName],
      ];
  }
  return;
}

// ---------------------------------------------------------------------------
// [27941-28125] scope 校验器
// ---------------------------------------------------------------------------

/**
 * H3 → validateScope：scope 对象整体校验（@27941-27946）。
 */
export function validateScope(scope: any): StorageValidationError | undefined {
  if (typeof scope !== "object" || scope === null) return validationError("scope", "expected a scope object");
  const fields = scopeFieldsForNamespace(scope);
  if (fields === undefined) return validationError("scope", `${String(scope.namespace)} is not a listable namespace`);
  return validateScopeSpecifics(scope) ?? validateFields("scope", fields);
}

/** Y4t → validateScopeSpecifics（@27948-27996）。 */
function validateScopeSpecifics(scope: any): StorageValidationError | undefined {
  const agentMemoryError = scope.namespace === "agentMemory" ? validateAgentMemoryScope(scope) : undefined;
  if (agentMemoryError !== undefined) return agentMemoryError;
  if (scope.namespace === "transcript" || scope.namespace === "sidecar") {
    const sessionIdError = validateSessionIdLike("scope.sessionId", scope.sessionId);
    if (sessionIdError !== undefined) return sessionIdError;
  }
  for (const [field, message] of SCOPE_FORBIDDEN_FIELDS[scope.namespace] ?? []) {
    if (field in scope && scope[field] !== undefined) return validationError(`scope.${field}`, message);
  }
  if (scope.namespace === "sidecar" && hasJsonlSegment(scope.relPath)) return validationError("scope.relPath", JSONL_STREAM_ERROR);
  if (scope.namespace === "sidecar" && isTerminalRecordingRelPath(scope.relPath)) {
    return validationError("scope.relPath", TERMINAL_RECORDING_RELPATH_ERROR);
  }
  if (scope.namespace === "log" && scope.channel !== undefined && !isValidLogChannel(scope.channel)) {
    return validationError("scope.channel", LOG_CHANNEL_ERROR);
  }
  if (scope.namespace === "job" && isTimelineRelPath(scope.relPath)) return validationError("scope.relPath", TIMELINE_RELPATH_ERROR);
  const sessionLogError = scope.namespace === "sessionLog" ? validateSessionLogScope(scope) : undefined;
  if (sessionLogError !== undefined) return sessionLogError;
  if (scope.namespace === "scratch" && scope.sessionId === undefined && scope.relPath !== undefined) {
    return validationError(
      "scope.relPath",
      "requires scope.sessionId: a scratch relPath narrows one session directory, and no cross-session prefix filter exists",
    );
  }
  if (scope.namespace === "userConfigDir" && !USER_CONFIG_DIR_NAMES_SET.has(scope.dir)) {
    return validationError("scope.dir", USER_CONFIG_DIR_ERROR);
  }
  if (scope.namespace === "transcript" && scope.agentRelPath !== undefined && (scope.projectKey === undefined || scope.sessionId === undefined)) {
    return validationError(
      "scope.agentRelPath",
      "requires scope.projectKey and scope.sessionId: an agentRelPath narrows the subagents/ tree of one session directory",
    );
  }
  if (scope.namespace === "transcript" && hasJsonlSegment(scope.agentRelPath)) {
    return validationError("scope.agentRelPath", JSONL_STREAM_ERROR);
  }
  if (scope.namespace === "pluginCache") {
    if (scope.marketplace === undefined && scope.plugin !== undefined) {
      return validationError("scope.plugin", "requires scope.marketplace: a plugin narrows one marketplace folder");
    }
    if (scope.plugin === undefined && scope.version !== undefined) {
      return validationError("scope.version", "requires scope.plugin: a version narrows one plugin folder");
    }
    if (scope.version === undefined && scope.relPath !== undefined) {
      return validationError("scope.relPath", "requires scope.version: a relPath narrows one version folder");
    }
  }
  if (scope.namespace === "job" && scope.jobId === undefined && scope.relPath !== undefined) {
    return validationError(
      "scope.relPath",
      "requires scope.jobId: a job relPath narrows one job directory, and no cross-job prefix filter exists",
    );
  }
  if (scope.namespace === "transcript" && scope.projectKey === undefined && scope.sessionId !== undefined) {
    return validationError(
      "scope.sessionId",
      "requires scope.projectKey: a session narrows one project folder, and no cross-project session filter exists",
    );
  }
  if (scope.namespace === "globalConfig" && scope.kind !== undefined && !isGlobalConfigCopyKind(scope.kind)) {
    return validationError("scope.kind", GLOBAL_CONFIG_COPY_KINDS_ERROR);
  }
  return;
}

/** Z4t → validateAgentMemoryScope（@27998-28005）。 */
function validateAgentMemoryScope(scope: any): StorageValidationError | undefined {
  if (!isValidMemoryLayer(scope.layer)) return validationError("scope.layer", "must be user, project or local");
  if (scope.layer === "user" && "projectKey" in scope) {
    return validationError("scope.projectKey", "the user layer is not keyed by project");
  }
  if (scope.layer !== "user" && typeof scope.projectKey !== "string") {
    return validationError("scope.projectKey", "required for the project and local layers");
  }
  return scope.agentType === undefined && scope.relPath !== undefined
    ? validationError("scope.relPath", "requires scope.agentType: an agent-memory relPath narrows one agent directory")
    : undefined;
}

/** X4t → scopeFieldsForNamespace（@28007-28100）。 */
function scopeFieldsForNamespace(scope: any): KeyFieldSpec[] | undefined {
  switch (scope.namespace) {
    case "transcript":
      return [
        ["projectKey", scope.projectKey, "optional"],
        ["sessionId", scope.sessionId, "optional"],
        ["agentRelPath", scope.agentRelPath, "optional"],
      ];
    case "task":
      return [["listId", scope.listId, "optional"]];
    case "mailbox":
      return [["team", scope.team, "optional"]];
    case "memory":
      return [
        ["projectKey", scope.projectKey],
        ["relPath", scope.relPath, "optional"],
      ];
    case "pluginCache":
      return [
        ["marketplace", scope.marketplace, "optional"],
        ["plugin", scope.plugin, "optional"],
        ["version", scope.version, "optional"],
        ["relPath", scope.relPath, "optional"],
      ];
    case "marketplaceCache":
      return [
        ["marketplace", scope.marketplace],
        ["relPath", scope.relPath, "optional"],
      ];
    case "cache":
      return [["store", scope.store]];
    case "state":
    case "plan":
    case "paste":
    case "pluginAssetCache":
    case "feedbackDraft":
      return [];
    case "sidecar":
      return [
        ["projectKey", scope.projectKey],
        ["sessionId", scope.sessionId],
        ["relPath", scope.relPath, "optional"],
      ];
    case "agentMemory":
      return [
        ["projectKey", scope.layer === "user" ? undefined : scope.projectKey, "optional"],
        ["agentType", scope.agentType, "optional"],
        ["relPath", scope.relPath, "optional"],
      ];
    case "scratch":
      return [
        ["sessionId", scope.sessionId, "optional"],
        ["relPath", scope.relPath, "optional"],
      ];
    case "userConfigDir":
      return [["relPath", scope.relPath, "optional"]];
    case "fileHistory":
      return [["sessionId", scope.sessionId, "optional"]];
    case "job":
      return [
        ["jobId", scope.jobId, "optional"],
        ["relPath", scope.relPath, "optional"],
      ];
    case "daemon":
      return [["relPath", scope.relPath, "optional"]];
    case "jobsRoot":
    case "session":
      return [];
    case "bridgeSpawn":
      return [["dir", scope.dir, "optional"]];
    case "globalConfig":
      return [["kind", scope.kind, "optional"]];
    case "log":
      return [["sessionId", scope.sessionId, "optional"]];
    case "sessionLog":
      return [
        ["projectKey", scope.projectKey, "optional"],
        ["year", scope.year, "optional"],
        ["month", scope.month, "optional"],
        ["day", scope.day, "optional"],
      ];
  }
  return;
}

// ---------------------------------------------------------------------------
// jD 模块常量（@28101-28221，全部逐字）
// ---------------------------------------------------------------------------

/** Wxe：userConfigDir 目录名清单（13 个）。 */
export const USER_CONFIG_DIR_NAMES = [
  "commands",
  "agents",
  "output-styles",
  "skills",
  "workflows",
  "routines",
  "themes",
  "rules",
  "session-env",
  "uploads",
  "mcp-skill-archives",
  "usage-data",
  "mcp-discovery-cache",
];
const USER_CONFIG_DIR_NAMES_SET = new Set(USER_CONFIG_DIR_NAMES);
const USER_CONFIG_DIR_ERROR = `must be one of the userConfigDir directory names (${USER_CONFIG_DIR_NAMES.join(", ")})`;

/** Vxe：pluginRegistry 文件名（5 个）。 */
const PLUGIN_REGISTRY_FILES = ["installed", "marketplaces", "flagged", "catalog", "inUseSweep"];
const PLUGIN_REGISTRY_FILES_SET = new Set(PLUGIN_REGISTRY_FILES);
const PLUGIN_REGISTRY_FILES_ERROR = `must be one of the pluginRegistry files (${PLUGIN_REGISTRY_FILES.join(", ")})`;

/** Yxe：marketplaceCache 引擎文件形态（2 个）。 */
const MARKETPLACE_FORMS = ["manifest", "catalog"];
const MARKETPLACE_FORMS_SET = new Set(MARKETPLACE_FORMS);
const MARKETPLACE_FORMS_ERROR = `must be one of the marketplaceCache forms (${MARKETPLACE_FORMS.join(", ")})`;

/** Zxe：会话日志名（1 个）。 */
const SESSION_JOURNAL_NAMES = ["world"];
const SESSION_JOURNAL_NAMES_SET = new Set(SESSION_JOURNAL_NAMES);
const SESSION_JOURNAL_NAMES_ERROR = `must be one of the session journal names (${SESSION_JOURNAL_NAMES.join(", ")})`;

/** Jxe：global-config 恢复副本类型（2 个）。 */
const GLOBAL_CONFIG_COPY_KINDS = ["backup", "corrupted"];
const GLOBAL_CONFIG_COPY_KINDS_SET = new Set(GLOBAL_CONFIG_COPY_KINDS);
const GLOBAL_CONFIG_COPY_KINDS_ERROR = `must be one of the global-config copy kinds (${GLOBAL_CONFIG_COPY_KINDS.join(", ")})`;

/** v4t：云快照目录名。 */
const CLOUD_SNAPSHOTS_DIR = "cloud-snapshots";
/** tAe：项目级保留条目名（6 个）。 */
const RESERVED_PROJECT_ENTRY_NAMES = new Set([
  "memory",
  "tiny_memory",
  "bagel",
  CLOUD_SNAPSHOTS_DIR,
  "bridge-pointer.json",
  ".session-aliases",
]);
/** w4t：recording stamp 正则。 */
const RECORDING_STAMP_RE = /^[0-9]{1,16}$/;
/** C4t。 */
const RECORDING_STAMP_ERROR = "must be the recording stamp: 1 to 16 decimal digits (epoch milliseconds)";
/** $D：终端录制流后缀。 */
const TERMINAL_RECORDING_SUFFIX = ".cast";
/** nAe。 */
const TERMINAL_RECORDING_RELPATH_ERROR = `<stamp>${TERMINAL_RECORDING_SUFFIX} inside a session's folder is that session's terminal recording stream: address it as keys.recording(projectKey, sessionId, stamp)`;
/** iAe：会话项目级兄弟文件后缀（3 个）。 */
const SESSION_SIBLING_SUFFIXES = [".ccr-tip.json", ".precompact.json", TERMINAL_RECORDING_SUFFIX];
/** A4t。 */
const SESSION_SIBLING_SUFFIXES_ERROR = `must not end with ${SESSION_SIBLING_SUFFIXES.join(", ")}: those name a session's project-level sibling files`;
/** sAe：云会话项目级记录后缀。 */
const DIR_SYNC_SUFFIX = ".dir-sync.json";
/** k4t。 */
const DIR_SYNC_SUFFIX_ERROR = `must not end with ${DIR_SYNC_SUFFIX}: that name is reserved for a cloud session's record at the project level`;
/** O4t。 */
const RESERVED_PROJECT_ENTRIES_ERROR = `${[...RESERVED_PROJECT_ENTRY_NAMES].join(", ")} are reserved: they name project-level entries, not sessions`;
/** I4t：列表元数据文件后缀。 */
const META_JSON_SUFFIX = ".meta.json";
/** D4t。 */
const META_TASK_ID_ERROR = ".meta is reserved for the list metadata key, under every spelling that opens its file";
/** Dx。 */
const JSONL_STREAM_ERROR = "names a .jsonl stream, which only a transcript key addresses";
/** aAe。 */
const LOG_CHANNEL_ERROR = "must be debug, telemetry or apiDump";
/** cAe：job 时间线流文件名。 */
const TIMELINE_NAME = "timeline.jsonl";
/** uAe。 */
const TIMELINE_RELPATH_ERROR = `${TIMELINE_NAME} is the job's timeline stream: address it as keys.jobTimeline(jobId)`;
/** B4t / zxe：日期正则。 */
const YEAR_RE = /^\d{4}$/;
const TWO_DIGIT_RE = /^\d{2}$/;
/** H4t / j4t / z4t：session log 名。 */
const SESSION_LOG_NAME_RE = /^[A-Za-z0-9_-]{1,8}(?:-[a-z0-9]+)*$/;
const SESSION_LOG_NAME_MAX = 128;
const WINDOWS_DEVICE_NAME_RE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;
/** K4t：jobsRoot draftKey。 */
const DRAFT_KEY_RE = /^[0-9a-f]{8}$/;

/** V4t → SCOPE_FORBIDDEN_FIELDS：各命名空间 scope 上禁止出现的键级字段及文案（逐字）。 */
const SCOPE_FORBIDDEN_FIELDS: Record<string, [string, string][]> = {
  transcript: [
    ["agentId", "names one agent transcript, a stream key, not a scope: narrow a scope with agentRelPath"],
    ["journal", "names a run journal, a stream key, not a scope: narrow a scope with agentRelPath"],
    ["sessionJournal", "names a session's own journal, a stream key, not a scope: the session scope lists it"],
  ],
  log: [
    ["agentId", "names one log stream, a stream key, not a scope"],
    ["runId", "names one log stream, a stream key, not a scope"],
  ],
  sessionLog: [["logName", "names one session's log, a stream key, not a scope: a day scope lists its logs"]],
  task: [
    ["taskId", "names one task value, a key, not a scope: a list scope narrows with listId only"],
    ["meta", "names one task value, a key, not a scope: a list scope narrows with listId only"],
    ["highWaterMark", "names one task value, a key, not a scope: a list scope narrows with listId only"],
  ],
  mailbox: [["teammate", "names one inbox, a key, not a scope"]],
  cache: [["id", "names one cached value, a key, not a scope: a cache scope narrows with store only"]],
  pluginAssetCache: [["digest", "names one cached asset, a key, not a scope"]],
  fileHistory: [
    ["backupFileName", "names one backup, a key, not a scope: a file-history scope narrows with sessionId only"],
  ],
  state: [["id", "names one value, a key, not a scope"]],
  feedbackDraft: [["draftId", "names one draft, a key, not a scope"]],
  jobsRoot: [
    ["file", "names one value, a key, not a scope"],
    ["draftKey", "names one value, a key, not a scope"],
  ],
  plan: [["name", "names one plan, a key, not a scope"]],
  paste: [["id", "names one paste, a key, not a scope"]],
  session: [["file", "names one value, a key, not a scope"]],
  globalConfig: [["stamp", "names one recovery copy, a key, not a scope: the scope narrows with kind only"]],
  marketplaceCache: [
    [
      "form",
      "names one of the marketplace's two engine-written files, a key, not a scope: the tree narrows with relPath only",
    ],
  ],
  memory: [],
  pluginCache: [],
  daemon: [],
  sidecar: [],
  agentMemory: [],
  scratch: [],
  userConfigDir: [],
  job: [],
  bridgeSpawn: [],
};

// ---------------------------------------------------------------------------
// [28223-28241] z3：路径→sidecar key 推导
// ---------------------------------------------------------------------------

/** J4t：sidecar 相对路径的最大段数 - 1（循环上界 +1）。 */
const MAX_SIDECAR_DEPTH = 6;

/**
 * j3 → sidecarKeyFromPath：把 `<projects>/<projectKey>/<sessionId>/<relPath…>`
 * 形态的文件路径还原为 sidecar 键（.jsonl 与段校验失败均返回 undefined）。
 */
export function sidecarKeyFromPath(filePath: string): StorageKeyRecord | undefined {
  const base = pathMod.basename(filePath);
  if (isJsonlName(base)) return;
  const projects = projectsDir();
  const segments = [base];
  let dir = pathMod.dirname(filePath);
  while (dir !== projects && segments.length <= MAX_SIDECAR_DEPTH + 1) {
    const parent = pathMod.dirname(dir);
    if (parent === dir) return;
    segments.unshift(pathMod.basename(dir));
    dir = parent;
  }
  if (dir !== projects || segments.length < 3) return;
  const [projectKey, sessionId, ...relPath] = segments;
  if (!isValidKeySegment(projectKey) || !isValidKeySegment(sessionId) || relPath.length === 0 || !relPath.every(isValidKeySegment)) {
    return;
  }
  const key = keys.sidecar(projectKey, sessionId, relPath);
  return validateKey(key) === undefined ? key : undefined;
}

// ---------------------------------------------------------------------------
// [28254-28290] gAe：只读打开标志 + 后端探测态
// ---------------------------------------------------------------------------

/** mAe → readOnlyOpenFlagsForPlatform：O_RDONLY |（非 win32 的 O_NONBLOCK）。 */
export function readOnlyOpenFlagsForPlatform(platform: NodeJS.Platform): number {
  const nonblock = platform === "win32" ? 0 : (fsNode.constants.O_NONBLOCK ?? 0);
  return fsNode.constants.O_RDONLY | nonblock;
}

/** hAe → BackendProbeState：available 三态。 */
export class BackendProbeState {
  available: boolean | undefined = undefined;

  markAvailable(): void {
    this.available = true;
  }

  reset(): void {
    this.available = undefined;
  }
}

/** g9r：INT32 最大值的十进制位数（10）。 */
export const MAX_INT32_DIGITS = String(2147483647).length;

/** _9r：per-host BackendProbeState 记忆体。 */
export const backendProbeMemo = new PerObjectMemo<BackendProbeState>(() => new BackendProbeState());

// ---------------------------------------------------------------------------
// [28294-28403] zD：head/tail 文件读取（fxe → sniffEncodingFromBom 复用）
// ---------------------------------------------------------------------------

/** Lx 的结果形态（字符串 / null / "unreadable" / tail 对象 / head+bytes 对象）。 */
export type ReadFileHeadOrTailResult =
  | string
  | null
  | "unreadable"
  | { content: string; truncated: boolean; end: number }
  | { content: string; bytes: Uint8Array; truncated: boolean };

/** Lx 的选项。 */
export interface ReadFileHeadOrTailOptions {
  fromTail?: boolean;
  noFollow?: boolean;
  requireNlink1?: boolean;
  verifyHandlePath?: (resolvedPath: string) => boolean;
  sniffEncoding?: boolean;
  withBytes?: boolean;
}

/** eWt → isMissingPathError：ENOENT / ENOTDIR。 */
function isMissingPathError(error: unknown): boolean {
  const code = error !== null && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : undefined;
  return code === "ENOENT" || code === "ENOTDIR";
}

/** _Ae → readFullAt：自 position 循环读满 buffer，返回实际字节数。 */
async function readFullAt(handle: fsPromises.FileHandle, buffer: Buffer, position: number): Promise<number> {
  let total = 0;
  while (total < buffer.length) {
    const { bytesRead } = await handle.read(buffer, total, buffer.length - total, position + total);
    if (bytesRead === 0) break;
    total += bytesRead;
  }
  return total;
}

/**
 * W3 → decodeBufferWithSniff：非嗅探直接 utf8；嗅探时按 BOM/零字节分布推断
 * utf16le（含奇偶偏移），并剥 BOM（U+FEFF）。
 */
export function decodeBufferWithSniff(bytes: Buffer, sniff: boolean | undefined): string {
  if (sniff !== true) return bytes.toString("utf8");
  let encoding = sniffEncodingFromBom(bytes);
  let skip = 0;
  if (encoding === "utf8") {
    const probe = bytes.subarray(0, Math.min(bytes.length, 512));
    let evenZeros = 0;
    let oddZeros = 0;
    for (let index = 0; index < probe.length; index++) {
      if (probe[index] === 0) {
        if (index % 2 === 0) evenZeros++;
        else oddZeros++;
      }
    }
    if (probe.length >= 8 && (evenZeros + oddZeros) * 4 > probe.length) {
      encoding = "utf16le";
      skip = evenZeros > oddZeros ? 1 : 0;
    }
  }
  const decoded = bytes.subarray(skip).toString(encoding);
  return decoded.charCodeAt(0) === 65279 ? decoded.slice(1) : decoded;
}

/**
 * Lx → readFileHeadOrTail：安全读文件头/尾 t 字节。
 * fromTail 时返回 { content, truncated, end }（截断后从首个换行起）；
 * 头读时 sniffEncoding 可切换 utf16le；withBytes 附带原始字节；
 * 非 sniff 头读超长按字符截断（文案逐字）。
 */
export async function readFileHeadOrTail(
  filePath: string,
  maxBytes: number,
  options?: ReadFileHeadOrTailOptions,
): Promise<ReadFileHeadOrTailResult> {
  const failure = options?.fromTail === true ? "unreadable" : null;
  let handle: fsPromises.FileHandle | undefined;
  try {
    const noFollow = options?.noFollow && process.platform !== "win32" ? (fsNode.constants.O_NOFOLLOW ?? 0) : 0;
    handle = await fsPromises.open(filePath, readOnlyOpenFlagsForPlatform(process.platform) | noFollow);
    const stats = await handle.stat();
    if (!stats.isFile()) return failure;
    if (options?.requireNlink1 && stats.nlink !== 1) return failure;
    if (options?.verifyHandlePath) {
      let resolved: string | null = null;
      if (process.platform === "linux") {
        resolved = await fsPromises.readlink(`/proc/self/fd/${handle.fd}`).catch(() => null);
        if (resolved !== null && resolved.endsWith(" (deleted)")) return failure;
      }
      if (resolved === null) {
        resolved = await fsPromises.realpath(filePath);
        const realStats = await fsPromises.stat(resolved);
        if (realStats.dev !== stats.dev || realStats.ino !== stats.ino) return failure;
      }
      if (!options.verifyHandlePath(resolved)) return failure;
    }
    if (options?.fromTail === true) {
      const tailStart = stats.size > maxBytes ? stats.size - maxBytes : 0;
      const tailBuf = Buffer.alloc(stats.size - tailStart);
      const read = await readFullAt(handle, tailBuf, tailStart);
      const content = decodeBufferWithSniff(tailBuf.subarray(0, read), options.sniffEncoding);
      const end = tailStart + read;
      if (tailStart === 0) return { content, truncated: false, end };
      const firstBreak = content.indexOf(`
`);
      return { content: firstBreak === -1 ? "" : content.slice(firstBreak + 1), truncated: true, end };
    }
    const allocSize = Math.min(stats.size, maxBytes + 1);
    const headBuf = Buffer.alloc(allocSize);
    const read = await readFullAt(handle, headBuf, 0);
    if (options?.sniffEncoding === true) {
      const headLength = stats.size > maxBytes ? Math.min(read, maxBytes) : read;
      const headBytes = headBuf.subarray(0, headLength);
      const decoded = decodeBufferWithSniff(headBytes, true);
      const truncated = stats.size > maxBytes;
      const content = truncated
        ? `${decoded}
…[truncated at ${maxBytes} bytes of ${stats.size} bytes]`
        : decoded;
      return options.withBytes === true ? { content, bytes: headBytes, truncated } : content;
    }
    const decoded = decodeBufferWithSniff(headBuf.subarray(0, read), false);
    return decoded.length > maxBytes
      ? `${decoded.slice(0, maxBytes)}
…[truncated at ${maxBytes} chars of ${stats.size} bytes]`
      : decoded;
  } catch (error) {
    return isMissingPathError(error) ? null : failure;
  } finally {
    await handle?.close().catch(() => {
      return;
    });
  }
}

// ---------------------------------------------------------------------------
// [28393-28403] 尾部小工具
// ---------------------------------------------------------------------------

/** Qd → cseSessionIdToStorageId：`cse_` 前缀 → `session_` 前缀（其余原样）。 */
export function cseSessionIdToStorageId(sessionId: string): string {
  if (!sessionId.startsWith("cse_")) return sessionId;
  return "session_" + sessionId.slice(4);
}

/** fke → toolPermissionRuleNames：每个命令片段展开为 Bash()/PowerShell() 规则名。 */
export function toolPermissionRuleNames(fragments: string[]): string[] {
  return fragments.flatMap((fragment) => [`Bash(${fragment})`, `PowerShell(${fragment})`]);
}

/** Ig → permissionRulePairs：规则名与同一配置值组成 [name, value] 对。 */
export function permissionRulePairs(fragments: string[], value: unknown): [string, unknown][] {
  return toolPermissionRuleNames(fragments).map((name) => [name, value]);
}
