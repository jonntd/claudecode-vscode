/**
 * keyValidation —— 存储键校验、逐命名空间字段 schema 表与后端悬停钩子
 * （原始符号: bundle.pretty.js 83273-83724）。
 *
 * 语义要点：`bt`（invalidArgumentError）**不抛错**，返回 InvalidArgumentError 对象；
 * 校验器返回 `InvalidArgumentError | undefined`（undefined = 通过），调用方以
 * `=== undefined` 判定（原始 UT@83716 即 `o2e(i) === void 0`）。
 *
 * 内容：
 *   - `V0n/Y0n` → readOpenNoBlockFlags/noFollowReadFlags
 *   - `r2e/eeo` → HoverProbeState（per-host 惰性）
 *   - `Z0n/o2e/X0n/J0n/qRn/cRn` → 键校验入口/逐命名空间必填字段表/各命名空间专属校验
 *   - 枚举表：userConfigDir 目录 13 项 i2e、pluginRegistry 文件 5 项 s2e、marketplaceCache
 *     form 2 项 a2e、session journal 名 l2e（"world"）、globalConfig copy kind c2e
 *     （backup/corrupted）、log channel（debug/telemetry/apiDump）
 *   - 保留名族：云快照目录 u2e（memory/tiny_memory/bagel/cloud-snapshots/bridge-pointer.json/
 *     .session-aliases）、recording `.cast` _M、旁文件 p2e（.ccr-tip.json/.precompact.json/.cast）、
 *     dir-sync f2e（.dir-sync.json）、meta kRn（.meta.json）、timeline h2e（timeline.jsonl）
 *   - `g2e/_2e/YRn/UT/A1/FT` → 后端悬停（hover-rest）钩子：路径→键反解、能力宣告、来源包装
 *
 * 可观察字符串（目录名/文件名/全部错误文案）逐字一致。
 */

import * as path from "path";
import * as fsPromises from "fs/promises";
import { PerKeyLazyContainer } from "../cli-runtime/runtimeBasics";
import { invalidArgumentError, type InvalidArgumentError } from "../cli-runtime/runtimeContext";
import { isNestedSessionGateEnabled } from "../cli-runtime/nestedSessionId";
import { areKeySegments, fileNameVariants, isJsonlName, isKeySegment, keys } from "./queuedCommandIntent";
import { projectsDir } from "./projectDirs";
import type { TranscriptStorageBackend } from "../storage/transcriptRead";

// ---------------------------------------------------------------------------
// 打开标志（原始 V0n/Y0n）
// ---------------------------------------------------------------------------

/** `V0n`：非 win32 才有 O_NONBLOCK */
const O_NONBLOCK_FLAG = process.platform === "win32" ? 0 : fsPromises.constants.O_NONBLOCK;
/** `Y0n`：O_NOFOLLOW|O_NONBLOCK */
export const noFollowReadFlags = process.platform === "win32" ? 0 : fsPromises.constants.O_NOFOLLOW | O_NONBLOCK_FLAG;
export const readOpenNoBlockFlags = O_NONBLOCK_FLAG;

// ---------------------------------------------------------------------------
// 悬停探测状态（原始 r2e/eeo）
// ---------------------------------------------------------------------------

export class HoverProbeState {
  available: boolean | undefined;
  probing: boolean | undefined;
  procUnreadableLogged = false;
}
export const hoverProbeMemo = new PerKeyLazyContainer<HoverProbeState>(() => new HoverProbeState());

// ---------------------------------------------------------------------------
// 键段断言（原始 Z0n/o2e/X0n/J0n）
// ---------------------------------------------------------------------------

/** `Z0n`：段校验（返回错误对象） */
export function keySegmentError(field: string): InvalidArgumentError {
  return invalidArgumentError(
    field,
    "expected a segment that is not empty or made only of dots and spaces, with no path separator, NUL or set-aside shape",
  );
}

/** `o2e`：键对象校验入口（先专属校验，再字段表）；undefined = 通过 */
export function validateStorageKey(key: object): InvalidArgumentError | undefined {
  if (typeof key !== "object" || key === null) {
    return invalidArgumentError("key", "expected a key object");
  }
  const specificError = validateNamespaceSpecifics(key as Record<string, unknown>);
  if (specificError !== undefined) return specificError;
  const fieldTable = namespaceFieldTable(key as { namespace: string } & Record<string, unknown>);
  if (fieldTable === undefined) {
    return invalidArgumentError("key", `${(key as { namespace: unknown }).namespace} is not a storage namespace`);
  }
  return validateFieldTable("key", fieldTable);
}

/** `X0n`：字段表逐项校验（relPath/agentRelPath 走段数组规则） */
function validateFieldTable(prefix: string, table: Array<[string, unknown, "optional"?]>): InvalidArgumentError | undefined {
  for (const [field, value, mode] of table) {
    const fieldPath = `${prefix}.${field}`;
    if (value === undefined) {
      if (mode !== "optional") return invalidArgumentError(fieldPath, "required");
    } else if (isRelPathField(field)) {
      if (
        !(
          prefix === "scope" &&
          field === "agentRelPath" &&
          Array.isArray(value) &&
          value.length === 0
        ) &&
        (!Array.isArray(value) || !areKeySegments(value))
      ) {
        return invalidArgumentError(
          fieldPath,
          "expected a non-empty array of segments, none empty or made only of dots and spaces, with no path separator, NUL or set-aside shape",
        );
      }
    } else if (typeof value !== "string" || !isKeySegment(value)) {
      return keySegmentError(fieldPath);
    }
  }
  return undefined;
}

/** `J0n`：relPath 形字段 */
function isRelPathField(field: string): boolean {
  return field === "relPath" || field === "agentRelPath";
}

// ---------------------------------------------------------------------------
// 命名空间专属校验（原始 cRn 及其辅助）
// ---------------------------------------------------------------------------

/** `i2e`：userConfigDir 目录名（13 项） */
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
const USER_CONFIG_DIR_SET = new Set(USER_CONFIG_DIR_NAMES);
const USER_CONFIG_DIR_ERROR = `must be one of the userConfigDir directory names (${USER_CONFIG_DIR_NAMES.join(", ")})`; // eRn

/** `s2e`：pluginRegistry 文件（5 项） */
const PLUGIN_REGISTRY_FILES = ["installed", "marketplaces", "flagged", "catalog", "inUseSweep"];
const PLUGIN_REGISTRY_FILE_SET = new Set(PLUGIN_REGISTRY_FILES);
const PLUGIN_REGISTRY_FILE_ERROR = `must be one of the pluginRegistry files (${PLUGIN_REGISTRY_FILES.join(", ")})`; // nRn

/** `a2e`：marketplaceCache form（2 项） */
const MARKETPLACE_CACHE_FORMS = ["manifest", "catalog"];
const MARKETPLACE_CACHE_FORM_SET = new Set(MARKETPLACE_CACHE_FORMS);
const MARKETPLACE_FORM_ERROR = `must be one of the marketplaceCache forms (${MARKETPLACE_CACHE_FORMS.join(", ")})`; // oRn

/** `l2e`：session journal 名 */
const SESSION_JOURNAL_NAMES = ["world"];
const SESSION_JOURNAL_NAME_SET = new Set(SESSION_JOURNAL_NAMES);
const SESSION_JOURNAL_NAME_ERROR = `must be one of the session journal names (${SESSION_JOURNAL_NAMES.join(", ")})`; // sRn

/** `aRn`：session journal 名判定 */
function isSessionJournalName(value: string): boolean {
  return SESSION_JOURNAL_NAME_SET.has(value);
}

/** `lRn`：64 位小写十六进制（pluginAssetCache digest） */
function isSha256Digest(value: unknown): boolean {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

// fileHistory 备份名正则（外层同体 @27035；uRn 引用）
const FILE_HISTORY_BACKUP_RE = /^[0-9a-f]{16}(?:[0-9a-f]{48})?@v\d+$/; // rCn

/** `cRn`：各命名空间专属校验（undefined = 通过） */
function validateNamespaceSpecifics(key: Record<string, unknown>): InvalidArgumentError | undefined {
  if (key.namespace === "transcript") return transcriptKeyError(key);
  if (key.namespace === "pluginAssetCache" && !isSha256Digest(key.digest)) {
    return invalidArgumentError("key.digest", "must be a SHA-256 digest: 64 lowercase hexadecimal characters");
  }
  if (key.namespace === "globalConfig" && "kind" in key) {
    if (!isGlobalConfigCopyKind(key.kind)) return invalidArgumentError("key.kind", GLOBAL_CONFIG_COPY_KIND_ERROR);
    if (typeof key.stamp !== "string") {
      return invalidArgumentError("key.stamp", "a recovery copy key carries its stamp");
    }
  }
  if (key.namespace === "task") return taskKeyError(key);
  if (key.namespace === "sidecar") {
    const sessionError = reservedSessionNameError("key.sessionId", key.sessionId);
    if (sessionError !== undefined) return sessionError;
    if (isJsonlSegments(key.relPath)) return invalidArgumentError("key.relPath", JSONL_STREAM_ERROR);
    return isCastRecordingRelPath(key.relPath) ? invalidArgumentError("key.relPath", CAST_RECORDING_ERROR) : undefined;
  }
  if (key.namespace === "recording") {
    const sessionError = reservedSessionNameError("key.sessionId", key.sessionId);
    if (sessionError !== undefined) return sessionError;
    return isRecordingStamp(key.stamp) ? undefined : invalidArgumentError("key.stamp", RECORDING_STAMP_ERROR);
  }
  if (key.namespace === "jobsRoot") return jobsRootKeyError(key);
  if (key.namespace === "userConfigDir" && !USER_CONFIG_DIR_SET.has(key.dir as string)) {
    return invalidArgumentError("key.dir", USER_CONFIG_DIR_ERROR);
  }
  if (key.namespace === "fileHistory") return fileHistoryKeyError(key);
  if (key.namespace === "settings" && !isSettingsLayer(key.layer)) {
    return invalidArgumentError("key.layer", "must be user, project or local");
  }
  if (key.namespace === "log") return logKeyError(key);
  if (key.namespace === "job" && isTimelineRelPath(key.relPath)) {
    return invalidArgumentError("key.relPath", TIMELINE_ERROR);
  }
  if (key.namespace === "sessionLog") {
    return (
      sessionLogDateError("key", key) ??
      (isSessionLogStem(key.logName)
        ? undefined
        : invalidArgumentError(
            "key.logName",
            "must be the session-log stem <sessionId8>[-<title-slug>]: up to eight word characters, then lower-case a-z / 0-9 runs joined by single hyphens; not a bare device name",
          ))
    );
  }
  if (key.namespace === "pluginRegistry" && !PLUGIN_REGISTRY_FILE_SET.has(key.file as string)) {
    return invalidArgumentError("key.file", PLUGIN_REGISTRY_FILE_ERROR);
  }
  if (key.namespace === "marketplaceCache") {
    if (!("relPath" in key)) {
      return MARKETPLACE_CACHE_FORM_SET.has(key.form as string) ? undefined : invalidArgumentError("key.form", MARKETPLACE_FORM_ERROR);
    }
    return key.form === undefined ? undefined : invalidArgumentError("key.form", "a tree file key carries relPath, not form");
  }
  if (key.namespace !== "agentMemory") return undefined;
  if (!isSettingsLayer(key.layer)) return invalidArgumentError("key.layer", "must be user, project or local");
  if (key.layer === "user" && "projectKey" in key) {
    return invalidArgumentError("key.projectKey", "the user layer is not keyed by project");
  }
  if (key.layer !== "user" && typeof key.projectKey !== "string") {
    return invalidArgumentError("key.projectKey", "required for the project and local layers");
  }
  return typeof key.agentType === "string" ? undefined : invalidArgumentError("key.agentType", "an agent memory key names its agent");
}

/** `uRn`：fileHistory 备份名校验 */
function fileHistoryKeyError(key: Record<string, unknown>): InvalidArgumentError | undefined {
  return typeof key.backupFileName !== "string" || !FILE_HISTORY_BACKUP_RE.test(key.backupFileName)
    ? invalidArgumentError("key.backupFileName", "must be a backup file name the engine has ever written (hex hash @v version)")
    : undefined;
}

/** `dRn`：user/project/local 层 */
function isSettingsLayer(layer: unknown): boolean {
  return layer === "user" || layer === "project" || layer === "local";
}

/** `c2e`：globalConfig copy kind（2 项） */
const GLOBAL_CONFIG_COPY_KINDS = ["backup", "corrupted"];
const GLOBAL_CONFIG_COPY_KIND_SET = new Set(GLOBAL_CONFIG_COPY_KINDS);
const GLOBAL_CONFIG_COPY_KIND_ERROR = `must be one of the global-config copy kinds (${GLOBAL_CONFIG_COPY_KINDS.join(", ")})`; // fRn
function isGlobalConfigCopyKind(kind: unknown): boolean {
  return GLOBAL_CONFIG_COPY_KIND_SET.has(kind as string);
}

/** `hRn`：transcript 键专属校验（journal/sessionJournal/agent 互斥） */
function transcriptKeyError(key: Record<string, unknown>): InvalidArgumentError | undefined {
  const sessionError = reservedSessionNameError("key.sessionId", key.sessionId);
  if (sessionError !== undefined) return sessionError;
  if (isJsonlSegments(key.agentRelPath)) return invalidArgumentError("key.agentRelPath", JSONL_STREAM_ERROR);
  if ("sessionJournal" in key) {
    if (typeof key.sessionJournal !== "string" || !isSessionJournalName(key.sessionJournal)) {
      return invalidArgumentError("key.sessionJournal", SESSION_JOURNAL_NAME_ERROR);
    }
    return key.agentId === undefined && key.agentRelPath === undefined && !("journal" in key)
      ? undefined
      : invalidArgumentError(
          "key.sessionJournal",
          "a session journal key names the session's own journal: no agentId, agentRelPath or run journal",
        );
  }
  if ("journal" in key) {
    if (key.journal !== true) return invalidArgumentError("key.journal", "must be true");
    if (!Array.isArray(key.agentRelPath)) {
      return invalidArgumentError("key.agentRelPath", "a run journal key carries its run directory");
    }
    return key.agentId === undefined
      ? undefined
      : invalidArgumentError("key.agentId", "a transcript key names an agent transcript or the run journal, never both");
  }
  return key.agentRelPath !== undefined && key.agentId === undefined
    ? invalidArgumentError("key.agentRelPath", "requires agentId or journal")
    : undefined;
}

/** `gRn`/`u2e`：云快照目录等保留名 */
const CLOUD_SNAPSHOTS_DIR = "cloud-snapshots"; // gRn
const RESERVED_PROJECT_NAMES = new Set(["memory", "tiny_memory", "bagel", CLOUD_SNAPSHOTS_DIR, "bridge-pointer.json", ".session-aliases"]); // u2e
const RECORDING_STAMP_RE = /^[0-9]{1,16}$/; // _Rn
const RECORDING_STAMP_ERROR = "must be the recording stamp: 1 to 16 decimal digits (epoch milliseconds)"; // yRn
const CAST_SUFFIX = ".cast"; // _M
/** `bRn`：会话目录内的 .cast 属 terminal recording stream */
const CAST_RECORDING_ERROR = `<stamp>${CAST_SUFFIX} inside a session's folder is that session's terminal recording stream: address it as keys.recording(projectKey, sessionId, stamp)`;

/** `d2e`：recording stamp（1-16 位十进制） */
function isRecordingStamp(stamp: unknown): boolean {
  return typeof stamp === "string" && RECORDING_STAMP_RE.test(stamp);
}

/** `SRn`：relPath 首段是 <stamp>.cast */
function isCastRecordingRelPath(relPath: unknown): boolean {
  return Array.isArray(relPath) && typeof relPath[0] === "string" && fileNameVariants(relPath[0]).some((variant) => castStampOf(variant) !== undefined);
}

/** `ERn`：变体 → cast stamp */
function castStampOf(variant: string): string | undefined {
  if (!variant.endsWith(CAST_SUFFIX)) return undefined;
  const stamp = variant.slice(0, -CAST_SUFFIX.length);
  return isRecordingStamp(stamp) ? stamp : undefined;
}

/** `p2e`/`vRn`：会话项目级旁文件保留名 */
const SIDECAR_RESERVED_SUFFIXES = [".ccr-tip.json", ".precompact.json", CAST_SUFFIX];
const SIDECAR_RESERVED_ERROR = `must not end with ${SIDECAR_RESERVED_SUFFIXES.join(", ")}: those name a session's project-level sibling files`;
function hasReservedSidecarSuffix(name: string): boolean {
  return fileNameVariants(name).some((variant) => SIDECAR_RESERVED_SUFFIXES.some((suffix) => variant.endsWith(suffix)));
}

/** `f2e`/`CRn`/`xRn`：.dir-sync.json 保留名 */
const DIR_SYNC_SUFFIX = ".dir-sync.json";
const DIR_SYNC_ERROR = `must not end with ${DIR_SYNC_SUFFIX}: that name is reserved for a cloud session's record at the project level`;
function hasDirSyncSuffix(name: string): boolean {
  return fileNameVariants(name).some((variant) => variant.endsWith(DIR_SYNC_SUFFIX));
}

/** `ARn`/`TRn`：项目级保留名（不是会话） */
const RESERVED_PROJECT_NAMES_ERROR = `${[...RESERVED_PROJECT_NAMES].join(", ")} are reserved: they name project-level entries, not sessions`;
function isReservedProjectName(name: string): boolean {
  return fileNameVariants(name).some((variant) => RESERVED_PROJECT_NAMES.has(variant));
}

/** `M8`：sessionId/项目名保留名族校验 */
function reservedSessionNameError(field: string, value: unknown): InvalidArgumentError | undefined {
  if (typeof value !== "string") return undefined;
  if (isReservedProjectName(value)) return invalidArgumentError(field, RESERVED_PROJECT_NAMES_ERROR);
  if (hasReservedSidecarSuffix(value)) return invalidArgumentError(field, SIDECAR_RESERVED_ERROR);
  if (hasDirSyncSuffix(value)) return invalidArgumentError(field, DIR_SYNC_ERROR);
  return isJsonlName(value) ? invalidArgumentError(field, JSONL_STREAM_ERROR) : undefined;
}

/** `kRn`/`RRn`：.meta.json 保留 */
const META_SUFFIX = ".meta.json"; // kRn
const META_RESERVED_ERROR = ".meta is reserved for the list metadata key, under every spelling that opens its file"; // RRn
function hasMetaVariant(name: string): boolean {
  return metaVariantOf(`${name}.json`); // ORn
}
function metaVariantOf(name: string): boolean {
  return fileNameVariants(name).includes(META_SUFFIX); // PRn
}

/** `tY`：.jsonl 流错误文案 */
const JSONL_STREAM_ERROR = "names a .jsonl stream, which only a transcript key addresses";
/** `m2e`：段数组中有 .jsonl 名 */
function isJsonlSegments(relPath: unknown): boolean {
  return Array.isArray(relPath) && relPath.some((segment) => typeof segment === "string" && isJsonlName(segment));
}

/** `IRn`：settings layer */
function isLayer(layer: unknown): boolean {
  return layer === "user" || layer === "project" || layer === "local";
}

/** `DRn`/`LRn`/`NRn`：log channel（debug/telemetry/apiDump） */
const LOG_CHANNEL_ERROR = "must be debug, telemetry or apiDump"; // DRn
function isLogChannel(channel: unknown): boolean {
  return channel === "debug" || channel === "telemetry" || channel === "apiDump"; // LRn
}
function logKeyError(key: Record<string, unknown>): InvalidArgumentError | undefined {
  if (!isLogChannel(key.channel)) return invalidArgumentError("key.channel", LOG_CHANNEL_ERROR);
  if (key.channel !== "apiDump") return undefined;
  for (const field of ["agentId", "runId"]) {
    if (field in key && key[field] !== undefined) {
      return invalidArgumentError(
        `key.${field}`,
        "an apiDump key names its dump by one id — the agent's for a subagent's requests, else the session's (today's dump-prompts/<id>.jsonl); agentId and runId nest nothing on this channel",
      );
    }
  }
  return undefined;
}

/** `MRn`：task 键专属（item/meta/highWaterMark 互斥） */
function taskKeyError(key: Record<string, unknown>): InvalidArgumentError | undefined {
  if ("taskId" in key && ("meta" in key || "highWaterMark" in key)) {
    return invalidArgumentError(
      "key.taskId",
      "a task key names an item, the list metadata or the list high-water mark, never more than one",
    );
  }
  if ("meta" in key && "highWaterMark" in key) {
    return invalidArgumentError(
      "key.highWaterMark",
      "a task key names an item, the list metadata or the list high-water mark, never more than one",
    );
  }
  if ("meta" in key && key.meta !== true) return invalidArgumentError("key.meta", "must be true");
  if ("highWaterMark" in key && key.highWaterMark !== true) return invalidArgumentError("key.highWaterMark", "must be true");
  if (typeof key.listId !== "string") return invalidArgumentError("key.listId", "a task key carries its listId");
  if ("meta" in key || "highWaterMark" in key) return undefined;
  if (typeof key.taskId !== "string") return invalidArgumentError("key.taskId", "a task item key carries its taskId");
  if (hasMetaVariant(key.taskId)) return invalidArgumentError("key.taskId", META_RESERVED_ERROR);
  return undefined;
}

/** `URn`：jobsRoot 键专属（pins/draftKey 互斥） */
function jobsRootKeyError(key: Record<string, unknown>): InvalidArgumentError | undefined {
  if ("file" in key && "draftKey" in key) {
    return invalidArgumentError("key.draftKey", "a jobs-root key names the pins file or one draft, never both");
  }
  if ("file" in key) return key.file === "pins" ? undefined : invalidArgumentError("key.file", "must be pins");
  if (typeof key.draftKey !== "string") {
    return invalidArgumentError("key.draftKey", "a jobs-root draft key carries its draftKey");
  }
  return DRAFT_KEY_RE.test(key.draftKey) ? undefined : invalidArgumentError("key.draftKey", "must be 8 lowercase hex characters");
}

/** `h2e`/`FRn`/`$Rn`：timeline.jsonl 保留 */
const TIMELINE_NAME = "timeline.jsonl"; // h2e
const TIMELINE_ERROR = `${TIMELINE_NAME} is the job's timeline stream: address it as keys.jobTimeline(jobId)`; // FRn
function isTimelineRelPath(relPath: unknown): boolean {
  return Array.isArray(relPath) && typeof relPath[0] === "string" && fileNameVariants(relPath[0]).includes(TIMELINE_NAME);
}

// ---------------------------------------------------------------------------
// sessionLog 形校验（原始 BRn/ALe/HRn/jRn/zRn/GRn/WRn/kq/KRn）
// ---------------------------------------------------------------------------

const YEAR_RE = /^\d{4}$/; // BRn
const TWO_DIGIT_RE = /^\d{2}$/; // ALe
const SESSION_LOG_STEM_RE = /^[A-Za-z0-9_-]{1,8}(?:-[a-z0-9]+)*$/; // HRn
const SESSION_LOG_STEM_MAX = 128; // jRn
const WINDOWS_DEVICE_NAME_RE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i; // zRn
const DRAFT_KEY_RE = /^[0-9a-f]{8}$/; // KRn

/** `GRn`：session-log stem */
function isSessionLogStem(value: unknown): boolean {
  return typeof value === "string" && value.length <= SESSION_LOG_STEM_MAX && SESSION_LOG_STEM_RE.test(value) && !WINDOWS_DEVICE_NAME_RE.test(value);
}

/** `WRn`：年月日形校验 */
function sessionLogDateError(prefix: string, key: Record<string, unknown>): InvalidArgumentError | undefined {
  if (key.year !== undefined && !matches(YEAR_RE, key.year)) return invalidArgumentError(`${prefix}.year`, "must be four digits (YYYY)");
  if (key.month !== undefined && !matches(TWO_DIGIT_RE, key.month)) return invalidArgumentError(`${prefix}.month`, "must be two digits (MM)");
  if (key.day !== undefined && !matches(TWO_DIGIT_RE, key.day)) return invalidArgumentError(`${prefix}.day`, "must be two digits (DD)");
  return undefined;
}
/** `kq` */
function matches(re: RegExp, value: unknown): boolean {
  return typeof value === "string" && re.test(value);
}

// ---------------------------------------------------------------------------
// 逐命名空间字段表（原始 qRn，全部逐条）
// ---------------------------------------------------------------------------

/** `qRn`：命名空间 → 必填/可选字段表 */
function namespaceFieldTable(key: { namespace: string } & Record<string, unknown>): Array<[string, unknown, "optional"?]> | undefined {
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
    case "agentMemory": {
      const table: Array<[string, unknown, "optional"?]> = [];
      if (key.layer !== "user") table.push(["projectKey", key.projectKey]);
      table.push(["agentType", key.agentType], ["relPath", key.relPath]);
      return table;
    }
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
  return undefined;
}

// ---------------------------------------------------------------------------
// 后端悬停钩子（原始 VRn/g2e/_2e/YRn/UT/A1/FT）
// ---------------------------------------------------------------------------

/** `VRn`：相对路径拼到 cwd */
function joinWithCwd(relative: string): string {
  const cwd = process.cwd();
  return cwd.endsWith(path.sep) ? cwd + relative : cwd + path.sep + relative;
}

/**
 * 内嵌 CLI 侧存储后端：TranscriptStorageBackend（src/storage/transcriptRead 的契约面）
 * 加 hostFiles 实路径解析器（原始 g2e 的 `e.hostFiles.realPath`）。
 */
export type CliStorageBackend = TranscriptStorageBackend & {
  hostFiles: { realPath(target: string, options?: { native?: boolean }): Promise<string> };
};

/** `g2e`：相对路径 → 经 hostFiles.realPath 的解析器 */
function realWorkspacePathResolver(backend: CliStorageBackend): (relative: string) => Promise<string> {
  return (target: string) =>
    backend.hostFiles.realPath(target === "" || path.isAbsolute(target) ? target : joinWithCwd(target), { native: true });
}

/** `_2e`：hoverRestOn（=嵌套会话门 _i）+ realPath 组装 */
export function hoverOptionsOrUndefined(backend: CliStorageBackend | undefined): { hoverRestOn: boolean; realPath: (relative: string) => Promise<string> } | undefined {
  return backend === undefined ? undefined : { hoverRestOn: isNestedSessionGateEnabled(), realPath: realWorkspacePathResolver(backend) };
}

/** `YRn`：无 journal 的 transcript 键 → agentId ?? null */
function transcriptAgentIdOrNull(key: Record<string, unknown>): string | null | undefined {
  return key.namespace !== "transcript" || key.journal !== undefined || key.sessionJournal !== undefined
    ? undefined
    : ((key.agentId as string | undefined) ?? null);
}

/** `UT`：把文件路径反解为 transcript 键（v5 门开启时） */
export function pathToTranscriptKey(
  target: string | Record<string, unknown>,
  backend: CliStorageBackend | undefined,
): { backend: CliStorageBackend; key: Record<string, unknown> } | undefined {
  if (!isNestedSessionGateEnabled() || backend === undefined) return undefined;
  if (typeof target !== "string") {
    return transcriptAgentIdOrNull(target as Record<string, unknown>) === null ? { backend, key: target as Record<string, unknown> } : undefined;
  }
  if (!target.endsWith(".jsonl")) return undefined;
  const dir = path.dirname(target);
  if (path.dirname(dir) !== projectsDir()) return undefined;
  const projectKey = path.basename(dir);
  const sessionId = path.basename(target, ".jsonl");
  if (target !== path.join(projectsDir(), projectKey, `${sessionId}.jsonl`)) return undefined;
  const key = keys.transcript(projectKey, sessionId) as unknown as Record<string, unknown>;
  return validateStorageKey(key) === undefined ? { backend, key } : undefined;
}

/** `A1`：后端能力宣告（transcriptKey 构造器 + 键段校验 + realPath） */
export function backendCapabilities(backend: CliStorageBackend | undefined) {
  if (backend === undefined) return undefined;
  return {
    backend,
    transcriptKey: keys.transcript,
    isKeySegment,
    realWorkspacePath: realWorkspacePathResolver(backend),
  };
}

/** `FT`：来源包装（hoverRestOn 门） */
export function sourceWithHoverGate<T>(source: T | undefined) {
  return source === undefined ? undefined : { source, hoverRestOn: isNestedSessionGateEnabled() };
}

// isLayer 供外部命名空间校验复用（与 isSettingsLayer 同体）
export { isLayer as isStorageLayer };
