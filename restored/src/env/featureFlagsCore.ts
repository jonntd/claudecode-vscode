/**
 * 特性开关 env 声明区（核心部分）：env schema 基础设施 + CLAUDE_CODE_* 特性开关声明表 + 通用 env 名称声明表。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 16288-16346   il 模块：env schema 构建器 g（ng/eht/tht/U_e/F_e + g.str/rawStr/bool/triBool/int/names/enum）。
 *                    该模块位于本批次区间之前、归属前置批次；此处按源逐字还原以供声明表编译，
 *                    前置批次完成后应改为从其文件 import（见文件头「注入还原」标注）。
 *   - 5601-5620     yH 模块：数字解析辅助 gH/_H（同上，注入还原）。
 *   - 17692-17694   kye 模块：hK = ["5m", "1h"]。
 *   - 17695-18061   gK 导出表（Hi(gK, { NAME: () => SYM, ... })，键按字母序）。
 *   - 18426-18802   Rye 模块：SYM = g.TYPE(...) schema 赋值（按声明序，与导出表靠符号名配对）。
 *   - 18803-19001   _K 导出表。
 *   - 19198-19396   Oye 模块：_K 的 schema 赋值。
 *
 * 还原说明：压缩产物把「导出表（env 名称 → 符号 getter，字母序）」与「schema 赋值（符号 → 类型，声明序）」
 * 拆成两处、靠符号名双射配对；还原后合并为单张有序声明表（env 名称 → schema 构造调用），
 * 每条逐字保留 名称/类型/约束。个别压缩符号 → 新命名对照：
 *   kye/hK → PROMPT_CACHE_TTL_VALUES；gK → FEATURE_FLAGS；_K → GENERAL_ENV_VARS；
 *   Rye/Oye（schema 赋值模块）→ 并入对应声明表；il/g → envSchema；ng → wrapParse；
 *   eht → parseTrimmed；tht → parseStringify；U_e → formatEnvValue；F_e → createIntParser；
 *   gH → parseIntStrict；_H → parseLooseNumber。
 */

import { isFalsyEnvValue, isTruthyEnvValue } from "../core/envBooleans";

/** env 解析后的值类型。 */
export type EnvParsedValue = string | number | boolean | readonly string[];

/** 单个 env 的解析 schema（原始 g.*() 返回的 { parse } 单例对象）。 */
export interface EnvSchema<T = EnvParsedValue> {
  parse(raw: string | undefined): T | undefined;
}

/** ng → wrapParse：把裸解析函数包装成 schema 对象（源 16289-16291；内含 tht 字符串化步骤）。 */
function wrapParse<T>(parse: (raw: string | undefined) => T | undefined): EnvSchema<T> {
  return { parse: (raw) => parse(parseStringify(raw)) };
}

/** tht → parseStringify：非 undefined 原值统一转字符串（源 16299-16301）。 */
function parseStringify(value: unknown): string | undefined {
  return value === undefined ? undefined : String(value);
}

/** eht → parseTrimmed：去空白字符串，空串 → undefined（源 16296-16298）。 */
function parseTrimmed(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

// [注入还原] gH → parseIntStrict：数字严格解析（科学计数法/分组数字），源 5601-5609（yH 模块）。
const SCIENTIFIC_NUMBER_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)[eE][+-]?\d+$/;
const GROUPED_NUMBER_RE = /^[+-]?\d{1,3}([_,\u00A0\u202F ])\d{3}(?:\1\d{3})*$/;
const GROUP_SEPARATOR_RE = /[_,\u00A0\u202F ]/g;

function parseIntStrict(raw: string): number | undefined {
  if (raw.length <= 32) {
    if (SCIENTIFIC_NUMBER_RE.test(raw)) {
      const value = Number(raw);
      return Number.isInteger(value) ? value : NaN;
    }
    if (GROUPED_NUMBER_RE.test(raw)) return parseInt(raw.replace(GROUP_SEPARATOR_RE, ""), 10);
  }
  return undefined;
}

// [注入还原] _H → parseLooseNumber：先严格解析，再退回 parseInt（源 5611-5614，yH 模块）。
function parseLooseNumber(raw: unknown): number {
  const text = String(raw).trim();
  return parseIntStrict(text) ?? parseInt(text, 10);
}

/** int 选项（F_e 的约束字段；源 16303-16321）。 */
export interface EnvIntOptions {
  min?: number;
  max?: number;
  digitsOnly?: boolean;
  wholeValue?: boolean;
}

/** F_e → createIntParser：带约束的整数解析（源 16303-16321）。 */
function createIntParser(options?: EnvIntOptions): EnvSchema<number> {
  return wrapParse((raw) => {
    if (raw === undefined) return undefined;
    if (options?.digitsOnly && !/^[+-]?\d+$/.test(raw.trim())) return undefined;
    if (options?.wholeValue && !/^[+-]?\d+$/.test(raw.trim()) && parseIntStrict(raw.trim()) === undefined) return undefined;
    const value = parseLooseNumber(raw);
    if (!Number.isFinite(value)) return undefined;
    if (options?.min !== undefined && value < options.min) return undefined;
    if (options?.max !== undefined && value > options.max) return undefined;
    return value;
  });
}

/** U_e → formatEnvValue：写回 env 的值格式化（boolean → "1"/"0"，其余 String()；源 16297-16299）。 */
export function formatEnvValue(value: unknown): string {
  if (typeof value === "boolean") return value ? "1" : "0";
  return String(value);
}

// il 模块（源 16322-16345）：g → envSchema 单例构建器（str/rawStr/bool/triBool 共享单例，int 无参时共享）。
const strParser = wrapParse(parseTrimmed);
const rawStrParser = wrapParse((raw) => raw);
const boolParser = wrapParse((raw) => isTruthyEnvValue(raw));
const triBoolParser = wrapParse((raw) => {
  if (isTruthyEnvValue(raw)) return true;
  if (isFalsyEnvValue(raw)) return false;
  return undefined;
});
const intNoOptions = createIntParser();

export const envSchema = {
  /** g.str()：去空白字符串，空串 → undefined。 */
  str: (): EnvSchema<string> => strParser,
  /** g.rawStr()：原样字符串。 */
  rawStr: (): EnvSchema<string> => rawStrParser,
  /** g.bool()：真值解析（falsy/未设 → false）。 */
  bool: (): EnvSchema<boolean> => boolParser,
  /** g.triBool()：三态布尔（未设/无法解析 → undefined）。 */
  triBool: (): EnvSchema<boolean> => triBoolParser,
  /** g.int(opts)：整数解析，带 min/max/digitsOnly/wholeValue 约束。 */
  int: (options?: EnvIntOptions): EnvSchema<number> => (options ? createIntParser(options) : intNoOptions),
  /** g.names(n)：逗号分隔名称集合（trim、最多 n 个、冻结）。 */
  names: (max: number): EnvSchema<readonly string[]> =>
    wrapParse((raw) => {
      const collected = new Set<string>();
      for (const part of raw?.split(",") ?? []) {
        const name = part.trim();
        if (name.length > 0) collected.add(name);
        if (collected.size === max) break;
      }
      return collected.size > 0 ? Object.freeze([...collected]) : undefined;
    }),
  /** g.enum(values)：白名单枚举（trim 后必须命中）。 */
  enumOf: (values: readonly string[]): EnvSchema<string> =>
    wrapParse((raw) => (raw !== undefined && values.includes(raw.trim()) ? raw.trim() : undefined)),
};

// g.str()/g.rawStr()/… 的直接解构别名：声明表内按原始调用形式逐字出现（并供本批次其他文件 import）。
export const { str, rawStr, bool, triBool, int, names, enumOf } = envSchema;

// kye 模块（源 17692-17694）：hK → PROMPT_CACHE_TTL_VALUES。
export const PROMPT_CACHE_TTL_VALUES: readonly string[] = ["5m", "1h"];


// gK × Rye（源 17695-18061 导出表 + 18426-18802 Rye schema 赋值）：
// CLAUDE_CODE_* 特性开关声明表（364 条，逐条机械还原：名称/类型/约束）。
export const FEATURE_FLAGS: Record<string, EnvSchema> = {
  CLAUDE_AX_ANNOUNCEMENT_HOLD_MS: int({ min: 0 }),
  CLAUDE_AX_PREPARK_MS: int({ min: 0 }),
  CLAUDE_AX_REWRITE_HELD_ANNOUNCEMENT: triBool(),
  CLAUDE_AX_SCREEN_READER: triBool(),
  CLAUDE_AX_STARTUP_QUIET_MS: int({ min: 0 }),
  CLAUDE_CHROME_CLASSIFIER_FLOOR: triBool(),
  CLAUDE_CODE_ACCESSIBILITY: bool(),
  CLAUDE_CODE_ACT_DONT_REDERIVE: triBool(),
  CLAUDE_CODE_ALT_SCREEN_FULL_REPAINT: bool(),
  CLAUDE_CODE_AMBER_ASTROLABE: bool(),
  CLAUDE_CODE_ARTIFACT_ASK_FIRST: triBool(),
  CLAUDE_CODE_ARTIFACT_ASSETS: triBool(),
  CLAUDE_CODE_ARTIFACT_COMMENTS: triBool(),
  CLAUDE_CODE_ARTIFACT_COMMENTS_AUTOREACT: triBool(),
  CLAUDE_CODE_ARTIFACT_COMMENT_FAST_ACK: triBool(),
  CLAUDE_CODE_ARTIFACT_COMMENT_FAST_ACK_FIXED: triBool(),
  CLAUDE_CODE_ARTIFACT_COMMENT_RESPONDER: triBool(),
  CLAUDE_CODE_ARTIFACT_DB: triBool(),
  CLAUDE_CODE_ARTIFACT_DB_STR_REPLACE: triBool(),
  CLAUDE_CODE_ARTIFACT_DELETE: triBool(),
  CLAUDE_CODE_ARTIFACT_FRESH_READ: triBool(),
  CLAUDE_CODE_ARTIFACT_HOT: triBool(),
  CLAUDE_CODE_ARTIFACT_MULTI_FILE: triBool(),
  CLAUDE_CODE_ARTIFACT_OPENING_PREFETCH: triBool(),
  CLAUDE_CODE_ARTIFACT_OPEN_ACTION: triBool(),
  CLAUDE_CODE_ARTIFACT_PATH_PIN: triBool(),
  CLAUDE_CODE_ARTIFACT_PIN: triBool(),
  CLAUDE_CODE_ARTIFACT_PRESENCE: triBool(),
  CLAUDE_CODE_ARTIFACT_PREVIEW: triBool(),
  CLAUDE_CODE_ARTIFACT_PREVIEW_EMULATOR: triBool(),
  CLAUDE_CODE_ARTIFACT_PUBLISH_EDITS: triBool(),
  CLAUDE_CODE_ARTIFACT_QUICKSTART: triBool(),
  CLAUDE_CODE_ARTIFACT_REPL: triBool(),
  CLAUDE_CODE_ARTIFACT_ROOM: triBool(),
  CLAUDE_CODE_ARTIFACT_SHARE: triBool(),
  CLAUDE_CODE_ARTIFACT_SHARE_PROBE_REUSE_MS: int({ min: 0 }),
  CLAUDE_CODE_ARTIFACT_START_KIT: triBool(),
  CLAUDE_CODE_ARTIFACT_TOOLSET: triBool(),
  CLAUDE_CODE_ARTIFACT_TYPES: triBool(),
  CLAUDE_CODE_ARTIFACT_TYPE_CATALOG: triBool(),
  CLAUDE_CODE_ARTIFACT_TYPE_CLOUD_CREATE: triBool(),
  CLAUDE_CODE_ARTIFACT_VERIFY: triBool(),
  CLAUDE_CODE_ARTIFACT_VERSIONS: bool(),
  CLAUDE_CODE_ATTACHMENTS_IN_USER_DATA: bool(),
  CLAUDE_CODE_ATTRIBUTION_ANNOUNCEMENT: triBool(),
  CLAUDE_CODE_AUTOUPDATER_DISABLED_BY_HOST: bool(),
  CLAUDE_CODE_AUTO_CONNECT_IDE: triBool(),
  CLAUDE_CODE_AUTO_MODE_FULL_CONTEXT: bool(),
  CLAUDE_CODE_AUTO_MODE_SERVER: str(),
  CLAUDE_CODE_BASALT_COVE: bool(),
  CLAUDE_CODE_BASH_EDIT_DIFF: triBool(),
  CLAUDE_CODE_BASH_OUTPUT_AUDIENCE_NOTE: triBool(),
  CLAUDE_CODE_BASH_SANDBOX_SHOW_INDICATOR: bool(),
  CLAUDE_CODE_BG_TASKS_REPORT_RUNNING: triBool(),
  CLAUDE_CODE_BISON_CAIRN: triBool(),
  CLAUDE_CODE_BREEZY_HORIZON: str(),
  CLAUDE_CODE_BUBBLEWRAP: bool(),
  CLAUDE_CODE_CALM_MOCHI: str(),
  CLAUDE_CODE_CCR_EARLY_HYDRATE_PREFETCH: bool(),
  CLAUDE_CODE_CCR_EARLY_PLUGINS_SYNC: bool(),
  CLAUDE_CODE_CCR_EARLY_REMOTE_CONNECT: bool(),
  CLAUDE_CODE_CCR_EARLY_SKILLS_SYNC: bool(),
  CLAUDE_CODE_CCR_EARLY_SYNC_AFTER_SETTINGS_REFUSAL: bool(),
  CLAUDE_CODE_CCR_FOLD_FIRST_TURN_RESCAN: bool(),
  CLAUDE_CODE_CCR_LONG_POLL: triBool(),
  CLAUDE_CODE_CCR_ONE_PLUGIN_LOAD_PER_RELOAD: bool(),
  CLAUDE_CODE_CCR_OWN_CONNECTION_POOL: bool(),
  CLAUDE_CODE_CCR_SKIP_FRESH_MIGRATIONS: bool(),
  CLAUDE_CODE_CCR_SLOW_SKILLS_WATCH: bool(),
  CLAUDE_CODE_CCR_WORKER_SOCKET: str(),
  CLAUDE_CODE_CHILD_SESSION: bool(),
  CLAUDE_CODE_CHROME_MCP_ORG_DENIED: bool(),
  CLAUDE_CODE_COLD_COMPACT: bool(),
  CLAUDE_CODE_CONSENT_POINTERLESS: bool(),
  CLAUDE_CODE_COORDINATOR_FORCE_WORKER_INHERIT_MODEL: bool(),
  CLAUDE_CODE_COWORK_FRAME_ARTIFACTS: bool(),
  CLAUDE_CODE_COZY_TEAPOT: enumOf(["strict", "relaxed"]),
  CLAUDE_CODE_CURRIED_TRINKET: enumOf([
      "control",
      "no_scratchpad",
      "no_scratchpad_capped",
      "no_scratchpad_keep_asks",
      "lean",
      "short",
      "short_v2",
      "capped",
    ]),
  CLAUDE_CODE_DAPPER_CUPCAKE: triBool(),
  CLAUDE_CODE_DEEP_TWILIGHT: triBool(),
  CLAUDE_CODE_DESKTOP_CONNECTOR_NAMES: bool(),
  CLAUDE_CODE_DESKTOP_SKILL_SWITCHES: bool(),
  CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING: bool(),
  CLAUDE_CODE_DISABLE_ADMIN_ENV_UNION: bool(),
  CLAUDE_CODE_DISABLE_ADVISOR_TOOL: bool(),
  CLAUDE_CODE_DISABLE_AGENT_VIEW: bool(),
  CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN: bool(),
  CLAUDE_CODE_DISABLE_ARTIFACT: bool(),
  CLAUDE_CODE_DISABLE_ATTACHMENTS: bool(),
  CLAUDE_CODE_DISABLE_ATTRIBUTION_CROSS_REPO: bool(),
  CLAUDE_CODE_DISABLE_AUTH_REFRESH_LOCK: bool(),
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: bool(),
  CLAUDE_CODE_DISABLE_AWAITING_USER_IDLE: bool(),
  CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: bool(),
  CLAUDE_CODE_DISABLE_BEDROCK_CONTENT_TYPE_DEFAULT: bool(),
  CLAUDE_CODE_DISABLE_BEDROCK_CONTENT_TYPE_GUARD: bool(),
  CLAUDE_CODE_DISABLE_BG_EXIT_HANDOFF: bool(),
  CLAUDE_CODE_DISABLE_BG_STABLE_PATH: bool(),
  CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: bool(),
  CLAUDE_CODE_DISABLE_CFC_PROMPT: bool(),
  CLAUDE_CODE_DISABLE_CLAUDE_API_SKILL: bool(),
  CLAUDE_CODE_DISABLE_CLAUDE_CODE_SKILL: bool(),
  CLAUDE_CODE_DISABLE_CLAUDE_MDS: bool(),
  CLAUDE_CODE_DISABLE_CRON: bool(),
  CLAUDE_CODE_DISABLE_DANGEROUS_RM_TIMEOUT: bool(),
  CLAUDE_CODE_DISABLE_EMPTY_CLASSIC_DISPATCH_SKIP: bool(),
  CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS: bool(),
  CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS: bool(),
  CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY: bool(),
  CLAUDE_CODE_DISABLE_FILE_CHECKPOINTING: bool(),
  CLAUDE_CODE_DISABLE_FILE_MENTIONS: bool(),
  CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS: triBool(),
  CLAUDE_CODE_DISABLE_INLINE_SHELL_RM_PROMPT: bool(),
  CLAUDE_CODE_DISABLE_LAUNCH_COMPOSER: bool(),
  CLAUDE_CODE_DISABLE_LONE_SEC_DEFAULT_SHORTCUT: bool(),
  CLAUDE_CODE_DISABLE_MCP_TASKS: bool(),
  CLAUDE_CODE_DISABLE_MCP_TASK_BACKGROUND: bool(),
  CLAUDE_CODE_DISABLE_MEMORY_BULK_INFLATE: bool(),
  CLAUDE_CODE_DISABLE_MEMORY_MASS_DELETE_HOLD: bool(),
  CLAUDE_CODE_DISABLE_MEMORY_PERIODIC_RESYNC: bool(),
  CLAUDE_CODE_DISABLE_MEMORY_RO_UNSAVED_NOTICE: bool(),
  CLAUDE_CODE_DISABLE_MEMORY_STREAM_LIST: bool(),
  CLAUDE_CODE_DISABLE_MOUNTED_DRIVE_RM_PROMPT: bool(),
  CLAUDE_CODE_DISABLE_MOUSE: triBool(),
  CLAUDE_CODE_DISABLE_MOUSE_CLICKS: triBool(),
  CLAUDE_CODE_DISABLE_NESTED_CHAIN_IDLE: bool(),
  CLAUDE_CODE_DISABLE_NESTED_SESSION_ID: bool(),
  CLAUDE_CODE_DISABLE_NESTED_USER_REPAIR: bool(),
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: bool(),
  CLAUDE_CODE_DISABLE_NONSTREAMING_FALLBACK: bool(),
  CLAUDE_CODE_DISABLE_NOTIFICATION_PRESENCE_CHECK: bool(),
  CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: bool(),
  CLAUDE_CODE_DISABLE_ORG_MEMORY: bool(),
  CLAUDE_CODE_DISABLE_OTEL_EVENT_SKIP: bool(),
  CLAUDE_CODE_DISABLE_PERMISSION_PROMPT_NOTIFY_HOOKS: bool(),
  CLAUDE_CODE_DISABLE_POLICY_SKILLS: bool(),
  CLAUDE_CODE_DISABLE_POWERSHELL_CMD_RM_DENY: bool(),
  CLAUDE_CODE_DISABLE_PRECOMPACT_SKIP: bool(),
  CLAUDE_CODE_DISABLE_PROACTIVITY: bool(),
  CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK: bool(),
  CLAUDE_CODE_DISABLE_REFUSAL_RETRY: bool(),
  CLAUDE_CODE_DISABLE_RESPONSE_COMPARISON: bool(),
  CLAUDE_CODE_DISABLE_STARTUP_WORK_GATE: bool(),
  CLAUDE_CODE_DISABLE_STRUCTURED_OUTPUTS: bool(),
  CLAUDE_CODE_DISABLE_SUBAGENT_HANDBACK: bool(),
  CLAUDE_CODE_DISABLE_SUBSTITUTION_RM_PROMPT: bool(),
  CLAUDE_CODE_DISABLE_TERMINAL_TITLE: bool(),
  CLAUDE_CODE_DISABLE_THINKING: bool(),
  CLAUDE_CODE_DISABLE_ULTRAREVIEW_TRUST_CHECK: bool(),
  CLAUDE_CODE_DISABLE_ULTRATHINK: bool(),
  CLAUDE_CODE_DISABLE_VIRTUAL_SCROLL: bool(),
  CLAUDE_CODE_DISABLE_WEB_FETCH: bool(),
  CLAUDE_CODE_DISABLE_WINDOWS_SHELL_LAUNCHER: bool(),
  CLAUDE_CODE_DISABLE_WORKFLOWS: bool(),
  CLAUDE_CODE_EDITOR_CODELIVERY: bool(),
  CLAUDE_CODE_ELEGANT_MEADOW: triBool(),
  CLAUDE_CODE_ENABLE_APPEND_SUBAGENT_PROMPT: bool(),
  CLAUDE_CODE_ENABLE_AWAY_SUMMARY: bool(),
  CLAUDE_CODE_ENABLE_BACKGROUND_PLUGIN_REFRESH: bool(),
  CLAUDE_CODE_ENABLE_CFC: triBool(),
  CLAUDE_CODE_ENABLE_CONFIG_MISSING_READ_GUARD: bool(),
  CLAUDE_CODE_ENABLE_DESIGN_SYNC: bool(),
  CLAUDE_CODE_ENABLE_EXPERIMENTAL_ADVISOR_TOOL: bool(),
  CLAUDE_CODE_ENABLE_FEEDBACK_SURVEY_FOR_OTEL: bool(),
  CLAUDE_CODE_ENABLE_FINE_GRAINED_TOOL_STREAMING: triBool(),
  CLAUDE_CODE_ENABLE_LAUNCH_COMPOSER: bool(),
  CLAUDE_CODE_ENABLE_MENU_KIND_LANES: bool(),
  CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION: triBool(),
  CLAUDE_CODE_ENABLE_REFRESH_MCP_TOOLS: bool(),
  CLAUDE_CODE_ENABLE_REMOTE_RECAP: triBool(),
  CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING: bool(),
  CLAUDE_CODE_ENABLE_SHARE_BUNDLE: bool(),
  CLAUDE_CODE_ENABLE_TASKS: triBool(),
  CLAUDE_CODE_ENABLE_TODO_TOOLS: bool(),
  CLAUDE_CODE_ENABLE_TOKEN_USAGE_ATTACHMENT: bool(),
  CLAUDE_CODE_ENABLE_WRAP_UP: triBool(),
  CLAUDE_CODE_ENABLE_XAA: bool(),
  CLAUDE_CODE_EVAL_INTERVIEW_SESSION: bool(),
  CLAUDE_CODE_EVEN_MORE_DANGEROUSLY_SKIP_PERMISSIONS: bool(),
  CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: bool(),
  CLAUDE_CODE_EXPERIMENTAL_OBSERVER_AGENTS: bool(),
  CLAUDE_CODE_FIZZY_GROVE: triBool(),
  CLAUDE_CODE_FLEETVIEW_SIMPLE: bool(),
  CLAUDE_CODE_FORCE_MID_CONVERSATION_SYSTEM: bool(),
  CLAUDE_CODE_FORCE_SESSION_PERSISTENCE: bool(),
  CLAUDE_CODE_FORCE_STRIKETHROUGH: bool(),
  CLAUDE_CODE_FORCE_TERMINAL_IMAGES: bool(),
  CLAUDE_CODE_FORCE_WINDOWS_CREDMAN: str(),
  CLAUDE_CODE_FORK_SUBAGENT: triBool(),
  CLAUDE_CODE_FORWARD_SUBAGENT_TEXT: bool(),
  CLAUDE_CODE_FORWARD_USER_INTENT: bool(),
  CLAUDE_CODE_GATEWAY_HINT_HEADERS: triBool(),
  CLAUDE_CODE_GB_DISK_CACHE_WHEN_TELEMETRY_OFF: bool(),
  CLAUDE_CODE_GENTLE_PARASOL: str(),
  CLAUDE_CODE_GLOB_HIDDEN: bool(),
  CLAUDE_CODE_GLOB_NO_IGNORE: bool(),
  CLAUDE_CODE_GORSE_PLOVER: bool(),
  CLAUDE_CODE_GROWTHBOOK_KICK_FROM_INIT: bool(),
  CLAUDE_CODE_GROWTHBOOK_KICK_ON_WARM_CACHE: bool(),
  CLAUDE_CODE_HARBOR_KITE: str(),
  CLAUDE_CODE_HARBOR_KITE_CLOUD: bool(),
  CLAUDE_CODE_HARBOR_KITE_PACING_OFF: bool(),
  CLAUDE_CODE_HARMONIC_RIDDLE: str(),
  CLAUDE_CODE_HIDE_CWD: bool(),
  CLAUDE_CODE_HOOKS_SAME_THREAD: bool(),
  CLAUDE_CODE_HOST_GUARDS_ARTIFACTS_MCP: bool(),
  CLAUDE_CODE_HOST_SCHEDULED_RUN: bool(),
  CLAUDE_CODE_HOVER_REST: triBool(),
  CLAUDE_CODE_HUMBLE_HAMMOCK: triBool(),
  CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL: bool(),
  CLAUDE_CODE_IDE_SKIP_VALID_CHECK: bool(),
  CLAUDE_CODE_INCLUDE_PARTIAL_MESSAGES: bool(),
  CLAUDE_CODE_INLINE_TOOLS: triBool(),
  CLAUDE_CODE_JUNIPER_SUNDIAL: int({ min: 1, digitsOnly: true }),
  CLAUDE_CODE_KB_COHESION_FIXES: bool(),
  CLAUDE_CODE_LANTERN_PRISM: bool(),
  CLAUDE_CODE_LARCH_CISTERN: bool(),
  CLAUDE_CODE_MANAGED_CONFIG_PREFETCH: triBool(),
  CLAUDE_CODE_MCP_REGISTRY_FETCH_AT_STARTUP: bool(),
  CLAUDE_CODE_MEMORY_PUSH_DELETE_MODE: enumOf(["corroborate", "immediate", "never"]),
  CLAUDE_CODE_MESSAGES_PROMPT_CACHE_TTL: enumOf(["5m"]),
  CLAUDE_CODE_MODEL_CAPABILITIES: str(),
  CLAUDE_CODE_NANKEEN_KESTREL: bool(),
  CLAUDE_CODE_NATIVE_CURSOR: bool(),
  CLAUDE_CODE_NEW_INIT: bool(),
  CLAUDE_CODE_NONBLOCKING_STDOUT: triBool(),
  CLAUDE_CODE_NO_FLICKER: triBool(),
  CLAUDE_CODE_PACKAGE_MANAGER_AUTO_UPDATE: bool(),
  CLAUDE_CODE_PARSED_WILLOW: triBool(),
  CLAUDE_CODE_PEWTER_OWL: triBool(),
  CLAUDE_CODE_PEWTER_OWL_TOOL: triBool(),
  CLAUDE_CODE_PLAN_MODE_REQUIRED: bool(),
  CLAUDE_CODE_PLUGIN_BINARY_ASSETS: bool(),
  CLAUDE_CODE_PLUGIN_DIRS: str(),
  CLAUDE_CODE_PLUGIN_DIR_WATCH: triBool(),
  CLAUDE_CODE_PLUGIN_KEEP_MARKETPLACE_ON_FAILURE: bool(),
  CLAUDE_CODE_PLUGIN_PREFER_HTTPS: bool(),
  CLAUDE_CODE_PLUGIN_USE_ZIP_CACHE: bool(),
  CLAUDE_CODE_POLISHED_DEWDROP: enumOf(["drop", "block", "off"]),
  CLAUDE_CODE_POLL_EVENTS: bool(),
  CLAUDE_CODE_POLL_EVENT_DECLARATIONS: str(),
  CLAUDE_CODE_POWERSHELL_RESPECT_EXECUTION_POLICY: bool(),
  CLAUDE_CODE_PROACTIVE: bool(),
  CLAUDE_CODE_PROJECTS_SESSION: bool(),
  CLAUDE_CODE_PROMPT_CACHE_TTL: enumOf(PROMPT_CACHE_TTL_VALUES),
  CLAUDE_CODE_PROPAGATE_TRACEPARENT: bool(),
  CLAUDE_CODE_REFUSAL_FALLBACK_CATCH_ALL: triBool(),
  CLAUDE_CODE_REMOTE_TOOLS_FORWARD: bool(),
  CLAUDE_CODE_REMOTE_TOOLS_HOST_ALLOWS_UNATTENDED: str(),
  CLAUDE_CODE_REMOTE_TOOLS_HOST_IDLE_RELEASE_MINUTES: int({ min: 1, max: 10080, digitsOnly: true }),
  CLAUDE_CODE_REMOTE_TOOLS_PIN_STORED_LOGIN: bool(),
  CLAUDE_CODE_REMOVE_PROMPT_STRINGS: str(),
  CLAUDE_CODE_REPORT_FINDINGS: bool(),
  CLAUDE_CODE_RIPPLING_TULIP: str(),
  CLAUDE_CODE_RUSTLING_PIXEL: str(),
  CLAUDE_CODE_SANDBOX_LEAVE_DENIES_TO_SRT_WIN: bool(),
  CLAUDE_CODE_SANDBOX_LEAVE_PARENT_FOLDERS_ALONE: bool(),
  CLAUDE_CODE_SEND_FEEDBACK: triBool(),
  CLAUDE_CODE_SESSION_ATTENDED: triBool(),
  CLAUDE_CODE_SILENT_TURN_REMINDER: triBool(),
  CLAUDE_CODE_SILENT_TURN_REMINDER_SECONDS: int({ min: 1, wholeValue: true }),
  CLAUDE_CODE_SILENT_TURN_REMINDER_TEXT: str(),
  CLAUDE_CODE_SILENT_TURN_REMINDER_TURNS: int({ min: 1 }),
  CLAUDE_CODE_SKILL_PROPOSALS: bool(),
  CLAUDE_CODE_SKIP_PLUGIN_LOCAL_MCP_SERVERS: bool(),
  CLAUDE_CODE_SKIP_PLUGIN_MCP_BUNDLES: bool(),
  CLAUDE_CODE_SKIP_PLUGIN_MCP_SERVERS: bool(),
  CLAUDE_CODE_SKIP_PLUGIN_MCP_SERVERS_EXCEPT: str(),
  CLAUDE_CODE_SKIP_PROJECT_BACKFILL: bool(),
  CLAUDE_CODE_SKIP_PROMPT_HISTORY: bool(),
  CLAUDE_CODE_SKIP_REPO_UPLOAD: bool(),
  CLAUDE_CODE_SNAPPY_PELICAN: triBool(),
  CLAUDE_CODE_SORTED_OTTER: triBool(),
  CLAUDE_CODE_STELLAR_DRIFT: triBool(),
  CLAUDE_CODE_STREAMED_BUMBLEBEE: triBool(),
  CLAUDE_CODE_STREAMED_BUMBLEBEE_TEXT: str(),
  CLAUDE_CODE_STRICT_INLINE_SHELL_RM_PROMPT: bool(),
  CLAUDE_CODE_SUBAGENT_CACHE_EVICT: bool(),
  CLAUDE_CODE_SUBAGENT_CONFIG_WARNING: triBool(),
  CLAUDE_CODE_SUBAGENT_HISTORY: triBool(),
  CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL: enumOf(PROMPT_CACHE_TTL_VALUES),
  CLAUDE_CODE_SUBAGENT_PROMPT_SNAPSHOT: bool(),
  CLAUDE_CODE_SUPPRESS_SESSION_ATTRIBUTION: bool(),
  CLAUDE_CODE_SYNC_PLUGINS: bool(),
  CLAUDE_CODE_SYNC_PLUGIN_INSTALL: bool(),
  CLAUDE_CODE_SYNC_SKILLS: bool(),
  CLAUDE_CODE_TAG_ISMETA_MESSAGES: bool(),
  CLAUDE_CODE_THINKING_DISPLAY_UPDATES: triBool(),
  CLAUDE_CODE_THISTLE_GREBE: str(),
  CLAUDE_CODE_THRIFTY_SONIC: triBool(),
  CLAUDE_CODE_TOASTY_THIMBLE: str(),
  CLAUDE_CODE_TODO_REMINDER_MODE: enumOf(["baseline", "off"]),
  CLAUDE_CODE_TOTAL_TOKENS_REMINDER: str(),
  CLAUDE_CODE_TOTAL_TOKENS_REMINDER_AFTER_USER_TURN: triBool(),
  CLAUDE_CODE_TOTAL_TOKENS_REMINDER_BUDGET: int(),
  CLAUDE_CODE_TRANSCRIPT_LOCAL_GC: triBool(),
  CLAUDE_CODE_TURN_UPDATES: triBool(),
  CLAUDE_CODE_TWO_STAGE_CLASSIFIER: bool(),
  CLAUDE_CODE_USE_COWORK_PLUGINS: bool(),
  CLAUDE_CODE_USE_NATIVE_FILE_SEARCH: bool(),
  CLAUDE_CODE_USE_POWERSHELL_TOOL: triBool(),
  CLAUDE_CODE_WEBFETCH_CACHE_TTL_MS: int({ min: 1, digitsOnly: true }),
  CLAUDE_CODE_WEBFETCH_DEADLINE_MS: int({ min: 0, digitsOnly: true }),
  CLAUDE_CODE_WEBFETCH_USE_CCR_PROXY: bool(),
  CLAUDE_CODE_WEBSEARCH_CITATIONS: bool(),
  CLAUDE_CODE_WEBSEARCH_USE_CCR_PROXY: bool(),
  CLAUDE_CODE_WEB_FETCH_AGENT: triBool(),
  CLAUDE_CODE_WEB_SEARCH_FAST_ARG: triBool(),
  CLAUDE_CODE_WHIMSICAL_ELEPHANT: triBool(),
  CLAUDE_CODE_WILLOW_TERN: bool(),
  CLAUDE_CODE_WISE_COMET: triBool(),
  CLAUDE_CODE_WITTY_DEWDROP: bool(),
  CLAUDE_CODE_WORKFLOWS: triBool(),
  CLAUDE_CODE_WORKFLOW_MAX_CONCURRENT_AGENTS: int({ min: 1, max: 256, digitsOnly: true }),
  CLAUDE_CODE_WORKFLOW_PREFIX_STAGGER_MS: int({ min: 0 }),
  CLAUDE_CODE_WORKFLOW_SIZE_WARNING_AGENTS: int({ min: 1 }),
  CLAUDE_CODE_WORKFLOW_SIZE_WARNING_TOKENS: int({ min: 1 }),
  CLAUDE_DISABLE_ADOPT: bool(),
  CLAUDE_IMPORT_CONVERSATIONS: bool(),
  CLAUDE_RUNNER_DISABLE_AWAITING_ACTION_OVERRIDE: bool(),
  CLAUDE_RUNNER_DISABLE_TURN_BEGAN_BEFORE_INIT: bool(),
  CLAUDE_WORKFLOW_NAME_ONLY: bool(),
  DISABLE_AUTOUPDATER: bool(),
  DISABLE_AUTO_COMPACT: bool(),
  DISABLE_BRIEF_MODE_STOP_HOOK: bool(),
  DISABLE_BUG_COMMAND: bool(),
  DISABLE_COST_WARNINGS: bool(),
  DISABLE_DOCTOR_COMMAND: bool(),
  DISABLE_ERROR_REPORTING: bool(),
  DISABLE_EXTRA_USAGE_COMMAND: bool(),
  DISABLE_FEEDBACK_COMMAND: bool(),
  DISABLE_GROWTHBOOK: bool(),
  DISABLE_INSTALL_GITHUB_APP_COMMAND: bool(),
  DISABLE_INTERLEAVED_THINKING: bool(),
  DISABLE_LOGIN_COMMAND: bool(),
  DISABLE_LOGOUT_COMMAND: bool(),
  DISABLE_PROMPT_CACHING: bool(),
  DISABLE_PROMPT_CACHING_FABLE: bool(),
  DISABLE_PROMPT_CACHING_HAIKU: bool(),
  DISABLE_PROMPT_CACHING_MYTHOS: bool(),
  DISABLE_PROMPT_CACHING_OPUS: bool(),
  DISABLE_PROMPT_CACHING_SONNET: bool(),
  DISABLE_TELEMETRY: bool(),
  DISABLE_UPDATES: bool(),
  DISABLE_UPGRADE_COMMAND: bool(),
  EMBEDDED_SEARCH_TOOLS: bool(),
  ENABLE_BETA_TRACING_DETAILED: bool(),
  ENABLE_CLAUDEAI_MCP_SERVERS: triBool(),
  ENABLE_ENHANCED_TELEMETRY_BETA: bool(),
  ENABLE_LOCKLESS_UPDATES: bool(),
  ENABLE_LSP_TOOL: bool(),
  ENABLE_MCP_LARGE_OUTPUT_FILES: triBool(),
  ENABLE_PID_BASED_VERSION_LOCKING: triBool(),
  ENABLE_PROMPT_CACHING_1H: bool(),
  ENABLE_PROMPT_CACHING_1H_BEDROCK: bool(),
  ENABLE_SESSION_BACKGROUNDING: bool(),
  ENABLE_SESSION_PERSISTENCE: bool(),
  ENABLE_TOOL_SEARCH: str(),
  FORCE_AUTOUPDATE_PLUGINS: bool(),
  FORCE_CODE_TERMINAL: bool(),
  FORCE_PROMPT_CACHING_5M: bool(),
  FORCE_VCR: bool(),
  INK_SCREEN_READER: bool(),
  USE_API_CONTEXT_MANAGEMENT: bool(),
};

// _K × Oye（源 18803-19001 导出表 + 19198-19396 Oye schema 赋值）：
// 通用环境变量名称声明表（196 条，逐条机械还原）。
export const GENERAL_ENV_VARS: Record<string, EnvSchema> = {
  ALACRITTY_LOG: str(),
  ALACRITTY_WINDOW_ID: str(),
  ALLUSERSPROFILE: str(),
  ANDROID_HOME: str(),
  ANDROID_SDK_ROOT: str(),
  APPDATA: str(),
  APP_URL: str(),
  AWS_CA_BUNDLE: str(),
  AWS_EXECUTION_ENV: str(),
  AWS_LAMBDA_FUNCTION_NAME: str(),
  AZURE_FUNCTIONS_ENVIRONMENT: str(),
  BAT_THEME: str(),
  BROWSER: str(),
  BUILDKITE: str(),
  BUN_CHROME_PATH: str(),
  BUN_INSTALL: str(),
  CARGO_HTTP_CAINFO: str(),
  CDPATH: str(),
  CF_PAGES: str(),
  CIRCLECI: str(),
  CLOUDSDK_ACTIVE_CONFIG_NAME: str(),
  CLOUDSDK_CONFIG: str(),
  CLOUDSDK_CORE_CUSTOM_CA_CERTS_FILE: str(),
  CODER: str(),
  CODER_WORKSPACE_NAME: str(),
  CODESPACES: str(),
  COLORFGBG: str(),
  COLORTERM: str(),
  COMPUTERNAME: str(),
  COMSPEC: str(),
  CONTAINER_SANDBOX_MOUNT_POINT: str(),
  CURL_CA_BUNDLE: str(),
  CURSOR_TRACE_ID: rawStr(),
  ComSpec: str(),
  ConEmuANSI: str(),
  ConEmuPID: str(),
  ConEmuTask: str(),
  DAYTONA_WS_ID: str(),
  DEMO_VERSION: str(),
  DENO_CERT: str(),
  DENO_DEPLOYMENT_ID: str(),
  DISPLAY: str(),
  DO_NOT_TRACK: str(),
  DYNO: str(),
  EDITOR: str(),
  FORCE_COLOR: rawStr(),
  GCLOUD_PROJECT: str(),
  GCM_INTERACTIVE: str(),
  GH_CONFIG_DIR: str(),
  GH_ENTERPRISE_TOKEN: str(),
  GH_HOST: str(),
  GH_REPO: str(),
  GH_TOKEN: str(),
  GITHUB_ACTIONS: str(),
  GITHUB_ACTION_INPUTS: rawStr(),
  GITHUB_ACTION_PATH: str(),
  GITHUB_ACTOR: str(),
  GITHUB_ACTOR_ID: str(),
  GITHUB_ENTERPRISE_TOKEN: str(),
  GITHUB_ENV: str(),
  GITHUB_EVENT_NAME: str(),
  GITHUB_EVENT_PATH: str(),
  GITHUB_REPOSITORY: str(),
  GITHUB_REPOSITORY_ID: str(),
  GITHUB_REPOSITORY_OWNER: str(),
  GITHUB_REPOSITORY_OWNER_ID: str(),
  GITHUB_TOKEN: str(),
  GITHUB_WORKSPACE: str(),
  GITLAB_CI: str(),
  GITPOD_WORKSPACE_ID: str(),
  GIT_ASKPASS: str(),
  GIT_CONFIG_COUNT: str(),
  GIT_CONFIG_GLOBAL: str(),
  GIT_CONFIG_NOSYSTEM: str(),
  GIT_DIR: str(),
  GIT_SSH_COMMAND: str(),
  GIT_SSL_CAINFO: str(),
  GIT_SSL_CAPATH: str(),
  GIT_TERMINAL_PROMPT: str(),
  GNOME_TERMINAL_SERVICE: str(),
  GOOGLE_APPLICATION_CREDENTIALS: str(),
  GOOGLE_CLOUD_PROJECT: str(),
  GOOGLE_CLOUD_WORKSTATIONS: str(),
  GRPC_DEFAULT_SSL_ROOTS_FILE_PATH: str(),
  HEX_CACERTS_PATH: str(),
  HISTFILE: str(),
  HOME: str(),
  HOMEDRIVE: str(),
  HOMEPATH: str(),
  HOMESHARE: str(),
  HTTPLIB2_CA_CERTS: str(),
  HUB_CONFIG: str(),
  INTELLIJ_TERMINAL_COMMAND_BLOCKS: str(),
  INTELLIJ_TERMINAL_COMMAND_BLOCKS_REWORKED: str(),
  IS_DEMO: str(),
  IS_SANDBOX: str(),
  ITERM_SESSION_ID: str(),
  JAVA_HOME: str(),
  JAVA_TOOL_OPTIONS: str(),
  KITTY_WINDOW_ID: str(),
  KONSOLE_VERSION: str(),
  KUBERNETES_SERVICE_HOST: str(),
  K_SERVICE: str(),
  LANG: str(),
  LC_ALL: str(),
  LC_TERMINAL: str(),
  LC_TIME: str(),
  LOCALAPPDATA: str(),
  MSYSTEM: str(),
  NETLIFY: str(),
  NIX_SSL_CERT_FILE: str(),
  NODE_EXTRA_CA_CERTS: str(),
  NODE_OPTIONS: str(),
  NODE_PATH: str(),
  NO_COLOR: rawStr(),
  NoDefaultCurrentDirectoryInExePath: str(),
  OneDrive: str(),
  OneDriveCommercial: str(),
  OneDriveConsumer: str(),
  P4PORT: str(),
  PATH: str(),
  PATHEXT: str(),
  PIP_CERT: str(),
  PLAYWRIGHT_BROWSERS_PATH: str(),
  PREFIX: str(),
  PROGRAMDATA: str(),
  PROJECT_DOMAIN: str(),
  PWD: str(),
  ProgramData: str(),
  ProgramFiles: str(),
  RENDER: str(),
  REPL_ID: str(),
  REPL_SLUG: str(),
  REQUESTS_CA_BUNDLE: str(),
  RUNNER_ENVIRONMENT: str(),
  RUNNER_OS: str(),
  SAFEUSER: str(),
  SESSIONNAME: str(),
  SHELL: str(),
  SPACE_CREATOR_USER_ID: str(),
  SSH_AUTH_SOCK: str(),
  SSH_CLIENT: str(),
  SSH_CONNECTION: str(),
  SSH_TTY: str(),
  SSL_CERT_DIR: str(),
  SSL_CERT_FILE: str(),
  STY: str(),
  SUDO_GID: int({ min: 0, digitsOnly: true }),
  SUDO_UID: int({ min: 0, digitsOnly: true }),
  SUDO_USER: str(),
  SYSTEMROOT: str(),
  SystemRoot: str(),
  TEMP: str(),
  TERM: str(),
  TERMINAL: str(),
  TERMINAL_EMULATOR: str(),
  TERMINATOR_UUID: str(),
  TERMUX_VERSION: str(),
  TERM_PROGRAM: str(),
  TERM_PROGRAM_VERSION: str(),
  TILIX_ID: str(),
  TMP: str(),
  TMPDIR: str(),
  TMUX: str(),
  TMUX_PANE: str(),
  TRACEPARENT: str(),
  TRACESTATE: str(),
  USER: str(),
  USERNAME: str(),
  USERPROFILE: str(),
  USE_BUILTIN_RIPGREP: str(),
  UV_THREADPOOL_SIZE: str(),
  VERCEL: str(),
  VISUAL: str(),
  VSCODE_GIT_ASKPASS_MAIN: str(),
  VTE_VERSION: str(),
  WAYLAND_DISPLAY: str(),
  WEBSITE_SITE_NAME: str(),
  WEBSITE_SKU: str(),
  WEZTERM_PANE: str(),
  WSL_DISTRO_NAME: str(),
  WSL_INTEROP: str(),
  WT_SESSION: str(),
  XDG_CACHE_HOME: str(),
  XDG_CONFIG_HOME: str(),
  XDG_DATA_HOME: str(),
  XDG_RUNTIME_DIR: str(),
  XDG_STATE_HOME: str(),
  XTERM_VERSION: str(),
  ZDOTDIR: str(),
  ZED_TERM: str(),
  ZELLIJ: str(),
  __CFBundleIdentifier: str(),
  gcloud_project: str(),
  google_application_credentials: str(),
  google_cloud_project: str(),
};
