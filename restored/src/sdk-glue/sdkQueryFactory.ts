/**
 * sdkQueryFactory —— @anthropic-ai/claude-agent-sdk 的 warm-query 启动链
 * （原始符号 uWe/F9n/jZ/zZ，扩展 spawnClaude 的会话启动入口）。
 *
 * 来源：vendor/bundle.pretty.js
 *   - [69333-69340]   YS（Error 归一）/ Sn（error.code 提取）
 *   - [69378-69390]   o7 单调时钟类 + i7 默认实例（InitDeadlineClock 内部 SystemClock 承担）
 *   - [72027-72051]   jYt/zYt/GYt 数字正则 + WUe + KUe（CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS 解析）
 *   - [72088-72090]   f7（Bun 探测：process.versions.bun）
 *   - [72053-72056]   VUe（env 开关读取：er = processTransport.isEnvTruthy）
 *   - [74794-74796]   vt（SDK 调试日志：queryControlChannel.debugLog）
 *   - [106329]        X4e = 600000（run-end 上限缺省；= DEFAULT_RUN_END_CEILING_MS）
 *   - [106337-106445] eWe 初始化竞速时钟 → 复用 queryControlChannel.InitDeadlineClock
 *                     （同源还原：race/note/arm/countAgain/expire + STARTUP_HOOKS_OPEN_PROP）
 *   - [108562-108575] T9n/k9n（canUseTool 被遮蔽告警，文案逐字）
 *   - [108725-108736] L9n（workspaceTrust 归一）
 *   - [108737-109010] jZ（Query+ProcessTransport 构造器：~60 选项归一/env 装配/MCP sdk 分流）
 *   - [109011-109018] zZ（query 首个 prompt 注入：string → writePrompt，Iterable → streamInput）
 *   - [109020-109035] N9n/KM（临时目录重试删除：EBUSY/EMFILE/ENFILE/ENOTEMPTY/EPERM，5 次退避）
 *   - [109092-109094] uWe（扩展入口：F9n({options}).warm）
 *   - [109096-109145] F9n（warm 装配：init 竞速 + initialize_timeout 标注 + 单次 query 工厂）
 *
 * 原始压缩符号 → 新命名对照表：
 *   uWe → launchWarmSdkQuery        F9n → prepareWarmQuery
 *   jZ  → createSdkQuery            zZ  → wireQueryInput
 *   YS  → normalizeThrown           Sn  → errorCodeOf
 *   KM  → retryRemoveDirectory      N9n → SWALLOWED_FS_CODES
 *   T9n → canUseToolShadowMessage   k9n → warnCanUseToolShadowed
 *   L9n → normalizeWorkspaceTrust   WUe/KUe → parseIntegerEnv/parseWaitCeilingMs
 *   jYt/zYt/GYt → EXPONENT_INT_PATTERN/GROUPED_INT_PATTERN/GROUP_SEP_PATTERN
 *   f7  → isBunRuntime              VUe → envSwitchEnabled（isEnvTruthy）
 *   vt  → debugLog                  Gt  → safeStringify（queryControlChannel）
 *   Y4e → ProcessTransport（sdk-glue/processTransport，同源还原）
 *   UZ  → Query（sdk-glue/queryControlChannel，同源还原；ctor 14 参逐一对应）
 *   eWe → InitDeadlineClock（queryControlChannel，同源还原）
 *   qV  → makeAbortController（processTransport）  S6n → assertDialogKindsConfigured
 *   i7/o7 → InitDeadlineClock 内部 SystemClock
 *   S9n/f9n → otel W3C propagator/context（经 vendor/otelApi 的 api 层等价注入；
 *             扩展运行时默认无注册 propagator，注入为空集）
 *   k6n/R6n → STARTUP_MARK_PROP/STARTUP_MARK_AGE_PROP（queryControlChannel）
 *   CLAUDE_AGENT_SDK_VERSION → SDK_AGENT_VERSION（"0.3.317"；constants.DIAGNOSTIC_CC_VERSION 同值）
 *
 * 如实披露：
 *   1. sessionStore 深链未还原（F9n 的 l_/lWe 会话装载、jZ 的镜像批处理器 DFe/PFe/IFe、
 *      QT/aWe 项目键推导）。扩展调用点（spawnClaude@136474 → uWe({options})）永不传
 *      sessionStore；传入即抛出带注记的错误，不编造语义。
 *   2. jZ 传给 Y4e 的 `hooks: !!J` 布尔在原 Y4e 体内无消费点（105785-106336 无 hooks
 *      读取），还原的 ProcessTransportOptions 亦无该字段 → 不传（行为一致）。
 *   3. jZ 的 pathToClaudeCodeExecutable 缺省分支（b6n 经 __EXT_BUNDLE_URL require.resolve
 *      探测 SDK 内嵌原生 CLI）依赖打包内 URL，本树不可用 → 缺省时抛原版错误文案
 *      （扩展 spawnClaude 恒传 pathToClaudeCodeExecutable，channel.ts:1656）。
 */

import * as fs from "fs";
import * as path from "path";
import * as otelApi from "../vendor/otelApi";
import {
  DEFAULT_RUN_END_CEILING_MS,
  InitDeadlineClock,
  Query,
  STARTUP_MARK_AGE_PROP,
  STARTUP_MARK_PROP,
  SdkHookMatcher,
  SdkInitConfig,
  safeStringify,
  debugLog,
} from "./queryControlChannel";
import {
  ProcessTransport,
  ProcessTransportOptions,
  assertDialogKindsConfigured,
  isEnvTruthy,
  makeAbortController,
} from "./processTransport";

/** `CLAUDE_AGENT_SDK_VERSION`（jZ 侧写，原值 "0.3.317"；与 constants.DIAGNOSTIC_CC_VERSION 同值）。 */
export const SDK_AGENT_VERSION = "0.3.317";

/** SDK query 选项（原 jZ 解构面；扩展 ClaudeSpawnOptions 为其结构子集）。 */
export interface SdkQueryOptions {
  cwd?: string;
  resume?: string | undefined;
  continue?: boolean | undefined;
  forkSession?: boolean | undefined;
  sessionId?: string | undefined;
  resumeSessionAt?: string | undefined;
  resumeDropsTurn?: boolean | undefined;
  systemPrompt?: string | string[] | { type: "custom"; prompt: unknown; snapshot?: unknown } | { type: "preset"; preset: string; append?: string; excludeDynamicSections?: unknown; snapshot?: unknown } | undefined;
  appendSubagentSystemPrompt?: unknown;
  planModeInstructions?: string | undefined;
  settings?: unknown;
  managedSettings?: unknown;
  settingSources?: ("user" | "project" | "local")[] | undefined;
  sandbox?: Record<string, unknown> | undefined;
  agent?: string | undefined;
  agents?: unknown;
  allowedTools?: string[] | undefined;
  disallowedTools?: string[] | undefined;
  tools?: string[] | "default" | undefined;
  betas?: string[] | undefined;
  canUseTool?: unknown;
  permissionMode?: string | undefined;
  allowDangerouslySkipPermissions?: boolean | undefined;
  permissionPromptToolName?: string | undefined;
  permissionPrompts?: unknown;
  model?: string | undefined;
  fallbackModel?: string | undefined;
  effort?: string | undefined;
  thinking?: string | { type: "adaptive" | "enabled" | "disabled"; budgetTokens?: unknown; display?: unknown } | undefined;
  maxThinkingTokens?: number | undefined;
  maxTurns?: number | undefined;
  maxBudgetUsd?: number | undefined;
  taskBudget?: { total: number } | undefined;
  enableFileCheckpointing?: boolean | undefined;
  toolConfig?: { askUserQuestion?: { previewFormat?: string; extendedQuestions?: unknown; optionalDescriptions?: unknown } } | undefined;
  hooks?: Record<string, SdkHookMatcher[]> | undefined;
  includeHookEvents?: boolean | undefined;
  includePartialMessages?: boolean | undefined;
  forwardSubagentText?: unknown;
  forwardNestedSubagentToolCalls?: boolean | undefined;
  verbatimPrompts?: boolean | undefined;
  perTaskStopAffordance?: boolean | undefined;
  rapidFollowupPreempt?: unknown;
  workspaceTrust?: unknown;
  persistSession?: boolean | undefined;
  sessionStore?: unknown;
  sessionStoreFlush?: unknown;
  title?: string | undefined;
  skills?: unknown;
  plugins?: unknown;
  pluginDelivery?: string | undefined;
  workload?: string | undefined;
  mcpServers?: Record<string, unknown> | undefined;
  strictMcpConfig?: boolean | undefined;
  toolAliases?: unknown;
  codeRunningMcpTools?: unknown;
  webSearchIsolationExemptMcpServers?: unknown;
  promptSuggestions?: unknown;
  agentProgressSummaries?: unknown;
  env?: Record<string, string | undefined> | undefined;
  executable?: string | undefined;
  executableArgs?: string[] | undefined;
  extraArgs?: Record<string, null | string | boolean> | undefined;
  pathToClaudeCodeExecutable?: string | undefined;
  debug?: boolean | undefined;
  debugFile?: string | undefined;
  projectConfigRoot?: string | undefined;
  additionalDirectories?: string[] | undefined;
  stderr?: ((chunk: string) => void) | undefined;
  onProcessSpawned?: ((pid: number) => void) | undefined;
  onStartupHooksRunning?: unknown;
  onElicitation?: unknown;
  onUserDialog?: unknown;
  supportedDialogKinds?: unknown;
  getOAuthToken?: unknown;
  getHostAuthToken?: unknown;
  abortController?: AbortController | undefined;
  spawnClaudeCodeProcess?: unknown;
}

/** warm.query 的 prompt（原 zZ 的 t：字符串或消息 AsyncIterable）。 */
export type SdkQueryPrompt = string | AsyncIterable<Record<string, unknown>>;

/** query 返回的会话面（原 UZ 实例 p；结构满足 controller/channelDeps.SdkQuerySession）。 */
export interface SdkQueryHandle {
  initializationResult(): Promise<{ pid?: number | undefined } & Record<string, unknown>>;
  return(value: undefined): Promise<unknown>;
  [key: string]: unknown;
}

/** `uWe` 返回的 warm 工厂（原 F9n 的 warm 对象）。 */
export interface WarmQuery {
  /** 原始 `query(h)`：注入首个 prompt 并返回 query 实例（只能调用一次）。 */
  query(prompt: SdkQueryPrompt): SdkQueryHandle;
  /** 原始 `close`：幂等关闭（未消费 prompt 时）。 */
  close(): void;
  [Symbol.asyncDispose](): Promise<void>;
}

// ============================================================================
// 小工具（YS/Sn/KM/T9n/k9n/L9n/WUe/KUe/f7 @69333-72090）
// ============================================================================

/** `YS`（@69333）：非 Error 抛出物归一。 */
function normalizeThrown(value: unknown): Error {
  return value instanceof Error ? value : Error(String(value));
}

/** `Sn`（@69336）：Node 风格 error.code。 */
function errorCodeOf(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return;
}

/** `N9n`（@109020）：删除目录时可重试的 fs 错误码。 */
const SWALLOWED_FS_CODES = new Set(["EBUSY", "EMFILE", "ENFILE", "ENOTEMPTY", "EPERM"]);

/** `KM`（@109027-109035）：递归强删目录，瞬时 fs 错误按 (次数)×100ms 退避重试至 5 次。 */
async function retryRemoveDirectory(directory: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fs.promises.rm(directory, { recursive: true, force: true });
    } catch (error) {
      if (attempt >= 4 || !SWALLOWED_FS_CODES.has(errorCodeOf(error) ?? "")) return;
      await new Promise<void>((resolve) => setTimeout(resolve, (attempt + 1) * 100));
    }
  }
}

/** `T9n`（@108562-108568）：canUseTool 被遮蔽的具体说明（文案逐字）。 */
function canUseToolShadowMessage(permissionMode: string, allowedTools: string[]): string | undefined {
  if (permissionMode === "bypassPermissions") {
    return "canUseTool will not be invoked: permissionMode 'bypassPermissions' auto-approves every tool call (except explicit deny rules) before the callback is consulted. To gate every tool call, use a PreToolUse hook instead.";
  }
  const bare = allowedTools.filter((tool) => tool.length > 0 && !tool.includes("("));
  if (bare.length === 0) return;
  return `canUseTool will not be invoked for: ${bare.join(", ")}. Bare allowedTools entries auto-approve the whole tool before the callback is consulted. To gate every tool call, use a PreToolUse hook; or remove the bare names from allowedTools so they fall through to canUseTool. Allow rules from settings files can also shadow the callback but are not visible here.`;
}

/** `k9n`（@108569-108575）：canUseTool 生效面告警（process.emitWarning）。 */
function warnCanUseToolShadowed(hasCanUseTool: boolean, permissionMode: string, allowedTools: string[]): void {
  if (!hasCanUseTool) return;
  const message = canUseToolShadowMessage(permissionMode, allowedTools);
  if (message === undefined) return;
  process.emitWarning(message, { code: "CLAUDE_SDK_CAN_USE_TOOL_SHADOWED" });
}

/** `L9n`（@108725-108736）：workspaceTrust 归一 —— accepted 必须配绝对 directory。 */
function normalizeWorkspaceTrust(trust: unknown): unknown {
  const candidate = trust as { accepted?: unknown; directory?: unknown } | undefined;
  const valid =
    candidate?.accepted === true &&
    !(typeof candidate.directory === "string" && (path.posix.isAbsolute(candidate.directory) || path.win32.isAbsolute(candidate.directory)))
      ? undefined
      : candidate;
  if (candidate !== undefined && valid === undefined) {
    debugLog("workspaceTrust ignored: accepted requires an absolute directory, as it exists where Claude Code runs", { level: "warn" });
  }
  return valid;
}

/** `jYt/zYt/GYt`（@72027-72029）：数字解析正则（科学计数 / 分组千分位 / 分隔符）。 */
const EXPONENT_INT_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)[eE][+-]?\d+$/;
const GROUPED_INT_PATTERN = /^[+-]?\d{1,3}([_,\u00A0\u202F ])\d{3}(?:\1\d{3})*$/;
const GROUP_SEP_PATTERN = /[_,\u00A0\u202F ]/g;

/** `WUe`（@72040-72050）：≤32 字符的整数串解析（科学计数取整 / 分组剥分隔符）。 */
function parseIntegerEnv(raw: string): number | undefined {
  if (raw.length <= 32) {
    if (EXPONENT_INT_PATTERN.test(raw)) {
      const value = Number(raw);
      return Number.isInteger(value) ? value : NaN;
    }
    if (GROUPED_INT_PATTERN.test(raw)) return parseInt(raw.replace(GROUP_SEP_PATTERN, ""), 10);
  }
  return;
}

/** `KUe`（@72051-72054）：env 数值解析（trim → WUe ?? parseInt，失败 NaN）。 */
function parseWaitCeilingMs(raw: unknown): number {
  const text = String(raw).trim();
  return parseIntegerEnv(text) ?? parseInt(text, 10);
}

/** `f7`（@72088）：Bun 运行时探测。 */
function isBunRuntime(): boolean {
  return process.versions.bun !== undefined;
}

/** `X4e`（@106329）：run-end 上限缺省（600000）。 */
const DEFAULT_WAIT_CEILING_MS = DEFAULT_RUN_END_CEILING_MS;

// ============================================================================
// jZ —— Query + ProcessTransport 构造器（@108737-109010）
// ============================================================================

/** `jZ` 返回形状。 */
interface SdkQueryAssembly {
  queryInstance: Query;
  transport: ProcessTransport;
  abortController: AbortController;
  processEnv: Record<string, string | undefined>;
  verbatimPrompts: boolean;
}

/** `jZ` 的第二参（F9n 固定传 isSingleUserTurn:!1 + readsStartupMarks:!0）。 */
interface CreateSdkQueryFlags {
  isSingleUserTurn: boolean;
  resumeConfigDir?: string | undefined;
  deferSpawn?: boolean | undefined;
  readsStartupMarks?: boolean | undefined;
}

/**
 * `jZ`（@108737-109010）：归一 ~60 个 SDK 选项，装配 env、MCP sdk 分流、
 * thinkingConfig，构造 ProcessTransport（Y4e）与 Query（UZ）。
 */
function createSdkQuery(options: SdkQueryOptions | undefined, flags: CreateSdkQueryFlags): SdkQueryAssembly {
  const { isSingleUserTurn, resumeConfigDir, deferSpawn, readsStartupMarks } = flags;
  const {
    systemPrompt,
    settings,
    managedSettings,
    settingSources,
    sandbox,
    ...rest
  } = options ?? ({} as SdkQueryOptions);

  // 系统提示归一（custom/preset 分支；string/array 原样）
  let systemPromptValue: string | string[] | undefined;
  let appendSystemPrompt: string | undefined;
  let excludeDynamicSections: unknown;
  let systemPromptSnapshot: unknown;
  if (systemPrompt === undefined) systemPromptValue = "";
  else if (typeof systemPrompt === "string") systemPromptValue = systemPrompt;
  else if (Array.isArray(systemPrompt)) systemPromptValue = systemPrompt;
  else if ((systemPrompt as { type: string }).type === "custom") {
    systemPromptValue = (systemPrompt as { prompt: string | string[] }).prompt as string;
    systemPromptSnapshot = (systemPrompt as { snapshot?: unknown }).snapshot;
  } else if ((systemPrompt as { type: string }).type === "preset") {
    appendSystemPrompt = (systemPrompt as { append?: string }).append;
    excludeDynamicSections = (systemPrompt as { excludeDynamicSections?: unknown }).excludeDynamicSections;
    systemPromptSnapshot = (systemPrompt as { snapshot?: unknown }).snapshot;
  }
  process.env.CLAUDE_AGENT_SDK_VERSION = SDK_AGENT_VERSION;

  const {
    abortController = makeAbortController(),
    additionalDirectories = [],
    projectConfigRoot,
    agent,
    agents,
    allowedTools = [],
    betas,
    canUseTool,
    continue: continueConversation,
    cwd,
    debug,
    debugFile,
    disallowedTools = [],
    tools,
    env,
    executable = isBunRuntime() ? "bun" : "node",
    executableArgs = [],
    extraArgs = {},
    fallbackModel,
    enableFileCheckpointing,
    toolConfig,
    forkSession,
    hooks,
    includeHookEvents,
    includePartialMessages,
    forwardSubagentText,
    verbatimPrompts = false,
    onElicitation,
    onUserDialog,
    supportedDialogKinds,
    perTaskStopAffordance,
    rapidFollowupPreempt,
    workspaceTrust,
    persistSession,
    sessionStore,
    sessionStoreFlush,
    thinking,
    effort,
    maxThinkingTokens,
    maxTurns,
    maxBudgetUsd,
    taskBudget,
    mcpServers,
    model,
    outputFormat,
    permissionMode,
    allowDangerouslySkipPermissions = false,
    permissionPromptToolName,
    permissionPrompts,
    plugins,
    pluginDelivery = "argv",
    getOAuthToken,
    getHostAuthToken,
    workload,
    resume,
    resumeSessionAt,
    resumeDropsTurn,
    sessionId,
    skills,
    stderr,
    strictMcpConfig,
  } = rest as SdkQueryOptions & { outputFormat?: { type: string; schema?: unknown } };
  const effectivePermissionMode = permissionMode;

  // sessionStore 组合校验（文案逐字；镜像深链见文件头披露 1）
  if (sessionStore && persistSession === false)
    throw Error(
      "sessionStore cannot be used with persistSession: false -- the storage adapter requires local writes to mirror from. To avoid keeping a local copy, pass env: { ...process.env, CLAUDE_CONFIG_DIR: dir }, where dir is a new private directory such as fs.mkdtempSync(path.join(os.tmpdir(), 'claude-')), and delete dir when the query ends.",
    );
  assertDialogKindsConfigured({ supportedDialogKinds: supportedDialogKinds as string[] | undefined, onUserDialog });
  const workspaceTrustNormalized = normalizeWorkspaceTrust(workspaceTrust);
  if (sessionStore && continueConversation && !resume && !(sessionStore as { listSessions?: unknown }).listSessions)
    throw Error("Options.continue with sessionStore requires store.listSessions to be implemented");
  if (sessionStore && enableFileCheckpointing)
    throw Error(
      "enableFileCheckpointing is not yet supported with sessionStore (backup blobs are not mirrored, so rewindFiles() fails after a store-backed resume).",
    );
  if (sessionStore && (rest as { spawnClaudeCodeProcess?: unknown }).spawnClaudeCodeProcess) {
    debugLog(
      "sessionStore with custom spawnClaudeCodeProcess: ensure the subprocess CLAUDE_CONFIG_DIR matches the parent (same path, same separators) or transcript_mirror frames will be dropped.",
      { level: "warn" },
    );
  }
  if (pluginDelivery !== "argv" && pluginDelivery !== "initialize")
    throw Error("Invalid pluginDelivery. Expected 'argv' or 'initialize'.");
  const pluginsViaInitialize = pluginDelivery === "initialize" && plugins !== undefined && (plugins as unknown[]).length > 0;

  // CLI 可执行文件：扩展恒传 pathToClaudeCodeExecutable（channel.ts:1656）；缺省分支不可用（披露 3）
  let pathToClaudeCodeExecutable = (rest as { pathToClaudeCodeExecutable?: string }).pathToClaudeCodeExecutable;
  if (!pathToClaudeCodeExecutable) {
    throw Error(
      `Native CLI binary for ${process.platform}-${process.arch} not found. Reinstall @anthropic-ai/claude-agent-sdk without --omit=optional, or set options.pathToClaudeCodeExecutable.`,
    );
  }

  const jsonSchema = outputFormat?.type === "json_schema" ? outputFormat.schema : undefined;
  const processEnv: Record<string, string | undefined> = env ? { ...env } : { ...process.env };
  if (!processEnv.CLAUDE_CODE_ENTRYPOINT) processEnv.CLAUDE_CODE_ENTRYPOINT = "sdk-ts";
  if (!processEnv.CLAUDE_AGENT_SDK_VERSION) processEnv.CLAUDE_AGENT_SDK_VERSION = SDK_AGENT_VERSION;
  if (enableFileCheckpointing) processEnv.CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING = "true";
  if (!Object.keys(processEnv).some((key) => key.toUpperCase() === "CLAUDE_CODE_SDK_READS_SESSION_STATE"))
    processEnv.CLAUDE_CODE_SDK_READS_SESSION_STATE = "1";
  if (readsStartupMarks && !Object.keys(processEnv).some((key) => key.toUpperCase() === "CLAUDE_CODE_SDK_READS_STARTUP_MARKS"))
    processEnv.CLAUDE_CODE_SDK_READS_STARTUP_MARKS = "1";
  const waitCeiling = parseWaitCeilingMs(processEnv.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS);
  const runEndCeilingMs = Number.isFinite(waitCeiling) && waitCeiling >= 0 ? waitCeiling : DEFAULT_WAIT_CEILING_MS;
  if (getOAuthToken) processEnv.CLAUDE_CODE_SDK_HAS_OAUTH_REFRESH = "1";
  if (getHostAuthToken) processEnv.CLAUDE_CODE_SDK_HAS_HOST_AUTH_REFRESH = "1";
  if (toolConfig?.askUserQuestion?.previewFormat) processEnv.CLAUDE_CODE_QUESTION_PREVIEW_FORMAT = toolConfig.askUserQuestion.previewFormat;
  for (const [value, envName] of [
    [toolConfig?.askUserQuestion?.extendedQuestions, "CLAUDE_CODE_QUESTION_EXTENDED"],
    [toolConfig?.askUserQuestion?.optionalDescriptions, "CLAUDE_CODE_QUESTION_OPTIONAL_DESCRIPTIONS"],
    [false, "CLAUDE_CODE_AGENT_PROGRESS_SUMMARIES"],
  ] as const) {
    if (value) processEnv[envName] = "1";
    else if (!env) {
      for (const key of Object.keys(processEnv)) if (key.toUpperCase() === envName) delete processEnv[key];
    }
  }

  // otel 上下文注入（原 S9n.inject(f9n.active(), $B)；api 层等价，见文件头对照表）
  const traceContext: Record<string, string> = {};
  try {
    otelApi.propagation.inject(otelApi.context.active(), traceContext);
  } catch {
    // otel api 不可用时按空上下文处理
  }
  if ("traceparent" in traceContext) {
    for (const key of ["TRACEPARENT", "TRACESTATE"]) if (!(key in (env ?? {}))) delete processEnv[key];
  }
  for (const [key, value] of Object.entries(traceContext)) {
    const upper = key.toUpperCase();
    if (!(upper in (env ?? {}))) processEnv[upper] = value;
  }

  // MCP 分流：sdk 型（带 instance）走 Query 内桥接，其余进 CLI argv
  const nonSdkMcpServers: Record<string, unknown> = {};
  const sdkMcpServers = new Map<string, unknown>();
  if (mcpServers) {
    for (const [name, server] of Object.entries(mcpServers)) {
      const record = server as { type?: string; instance?: unknown } | undefined;
      if (record?.type === "sdk" && record.instance) sdkMcpServers.set(name, server);
      else nonSdkMcpServers[name] = server;
    }
  }

  // thinking 归一（对象分支；字符串在原版同样不命中任何 case → undefined）
  let thinkingConfig: ProcessTransportOptions["thinkingConfig"];
  if (thinking) {
    const record = thinking as { type?: string; budgetTokens?: number; display?: boolean };
    switch (record.type) {
      case "adaptive":
        thinkingConfig = { type: "adaptive", display: record.display };
        break;
      case "enabled":
        thinkingConfig = { type: "enabled", budgetTokens: record.budgetTokens, display: record.display };
        break;
      case "disabled":
        thinkingConfig = { type: "disabled" };
        break;
    }
  } else if (maxThinkingTokens !== undefined) {
    thinkingConfig = maxThinkingTokens === 0 ? { type: "disabled" } : { type: "enabled", budgetTokens: maxThinkingTokens };
  }

  if (resumeConfigDir) {
    processEnv.CLAUDE_CONFIG_DIR = resumeConfigDir;
    if (process.platform === "win32") {
      processEnv.CLAUDE_SECURESTORAGE_CONFIG_DIR =
        env?.CLAUDE_SECURESTORAGE_CONFIG_DIR ??
        process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR ??
        env?.CLAUDE_CONFIG_DIR ??
        process.env.CLAUDE_CONFIG_DIR ??
        "";
    }
  }

  const transport = new ProcessTransport({
    abortController,
    additionalDirectories,
    projectConfigRoot,
    agent,
    betas,
    cwd,
    debug,
    debugFile,
    executable,
    executableArgs,
    extraArgs: workload ? { ...extraArgs, workload } : extraArgs,
    pathToClaudeCodeExecutable,
    env: processEnv,
    forkSession,
    stderr,
    thinkingConfig,
    effort,
    maxTurns,
    maxBudgetUsd,
    taskBudget,
    model,
    fallbackModel,
    jsonSchema,
    permissionMode: effectivePermissionMode,
    allowDangerouslySkipPermissions,
    permissionPromptToolName,
    permissionPrompts: permissionPrompts as string | undefined,
    continueConversation: sessionStore ? undefined : continueConversation,
    resume,
    resumeSessionAt,
    resumeDropsTurn,
    sessionId,
    settings: typeof settings === "object" ? safeStringify(settings) : (settings as string | undefined),
    managedSettings: managedSettings ? safeStringify(managedSettings) : undefined,
    settingSources,
    skills: skills as ProcessTransportOptions["skills"],
    allowedTools,
    disallowedTools,
    tools: tools as ProcessTransportOptions["tools"],
    mcpServers: nonSdkMcpServers,
    strictMcpConfig,
    canUseTool: !!canUseTool,
    includeHookEvents,
    includePartialMessages,
    persistSession,
    sessionMirror: !!sessionStore,
    plugins: plugins as ProcessTransportOptions["plugins"],
    pluginsViaInitialize,
    sandbox,
    spawnClaudeCodeProcess: (rest as { spawnClaudeCodeProcess?: ProcessTransportOptions["spawnClaudeCodeProcess"] }).spawnClaudeCodeProcess,
    onProcessSpawned: options?.onProcessSpawned,
    deferSpawn,
  });

  const initConfig: SdkInitConfig = {
    systemPrompt: systemPromptValue,
    appendSystemPrompt,
    planModeInstructions: (rest as { planModeInstructions?: string }).planModeInstructions,
    systemPromptSnapshot: systemPromptSnapshot as string | undefined,
    appendSubagentSystemPrompt: (rest as { appendSubagentSystemPrompt?: string | undefined }).appendSubagentSystemPrompt,
    toolAliases: (rest as { toolAliases?: Record<string, string> | undefined }).toolAliases,
    codeRunningMcpTools: (rest as { codeRunningMcpTools?: unknown }).codeRunningMcpTools,
    excludeDynamicSections,
    agents,
    title: (rest as { title?: string }).title,
    skills: skills as SdkInitConfig["skills"],
    webSearchIsolationExemptMcpServers: (rest as { webSearchIsolationExemptMcpServers?: string[] }).webSearchIsolationExemptMcpServers,
    promptSuggestions: (rest as { promptSuggestions?: unknown }).promptSuggestions,
    agentProgressSummaries: (rest as { agentProgressSummaries?: unknown }).agentProgressSummaries,
    forwardSubagentText,
    supportedDialogKinds: supportedDialogKinds as string[] | undefined,
    perTaskStopAffordance,
    rapidFollowupPreempt,
    forwardNestedSubagentToolCalls: options?.forwardNestedSubagentToolCalls,
    workspaceTrust: workspaceTrustNormalized,
    plugins: pluginsViaInitialize ? (plugins as SdkInitConfig["plugins"]) : undefined,
    captureSdkMcpManifests: !isEnvTruthy(process.env.CLAUDE_AGENT_SDK_DISABLE_MCP_MANIFESTS),
  };

  // 披露 1：sessionStore 镜像批处理器（原 DFe/PFe/IFe @74797-74830 区）未还原；
  // 扩展调用点不传 sessionStore，此处直接不装配。
  const query = new Query(
    transport,
    isSingleUserTurn,
    canUseTool as ConstructorParameters<typeof Query>[2],
    hooks,
    abortController,
    sdkMcpServers as ConstructorParameters<typeof Query>[5],
    jsonSchema,
    initConfig,
    onElicitation as ConstructorParameters<typeof Query>[8],
    getOAuthToken as ConstructorParameters<typeof Query>[9],
    getHostAuthToken as ConstructorParameters<typeof Query>[10],
    onUserDialog as ConstructorParameters<typeof Query>[11],
    verbatimPrompts,
    runEndCeilingMs,
  );
  return { queryInstance: query, transport, abortController, processEnv, verbatimPrompts };
}

// ============================================================================
// zZ —— 首个 prompt 注入（@109011-109018）
// ============================================================================

/** `zZ`（@109011-109018）：string → writePrompt(JSON 行)；Iterable → streamInput。
 *  原函数为同步体（异步失败经 .catch → abort；同步抛出由调用方 try/catch 捕获）。 */
function wireQueryInput(
  query: Query,
  prompt: SdkQueryPrompt,
  abortController: AbortController,
  verbatimPrompts: boolean,
): void {
  if (typeof prompt === "string") {
    const frame = `${safeStringify({
      type: "user",
      session_id: "",
      message: { role: "user", content: [{ type: "text", text: prompt }] },
      parent_tool_use_id: null,
      ...(verbatimPrompts && { client_composed: true }),
    })}\n`;
    query.writePrompt(frame).catch((error: unknown) => abortController.abort(error));
  } else {
    query.streamInput(prompt).catch((error: unknown) => abortController.abort(error));
  }
}

// ============================================================================
// F9n / uWe —— warm 装配（@109092-109145）
// ============================================================================

/** `uWe` 的实参（原 F9n 解构 {options, initializeTimeoutMs}；扩展调用只传 options）。 */
export interface LaunchWarmSdkQueryArgs {
  options?: SdkQueryOptions;
  initializeTimeoutMs?: number | undefined;
}

/**
 * `F9n`（@109096-109145）：构造 jZ → init 竞速（eWe/InitDeadlineClock，超时产出
 * `initialize_timeout` 错误并标注 startupMark/开放 hook 数）→ 返回单次 warm 工厂。
 *
 * sessionStore 分支（原 109100-109113 的 l_/lWe 会话装载）未还原（披露 1）：
 * options.sessionStore 存在时抛出注记错误（扩展调用点永不触发）。
 */
async function prepareWarmQuery(args: LaunchWarmSdkQueryArgs): Promise<{ warm: WarmQuery; query: Query; transport: ProcessTransport }> {
  if (args.options?.sessionStore !== undefined) {
    throw Error(
      "sessionStore options are not supported by this restoration batch (original helpers l_/lWe@109100-109113 omitted; the extension call site never passes sessionStore)",
    );
  }
  let query: Query | undefined;
  try {
    const assembled = createSdkQuery(args.options, { isSingleUserTurn: false, readsStartupMarks: true });
    query = assembled.queryInstance;
    const { transport, abortController, verbatimPrompts } = assembled;
    const deadline = new InitDeadlineClock(args.initializeTimeoutMs, args.options?.onStartupHooksRunning as ((openCount: number) => void) | undefined);
    query.setFrameObserver((frame) => {
      deadline.note(frame);
      if (frame.type === "system" && frame.subtype === "hook_progress") query!.dropUnreadHookProgress(frame.hook_id as string);
    });
    let consumed = false;
    try {
      await deadline.race(query.initializationResult());
    } catch (error) {
      if (error instanceof Error && "errorClass" in error && (error as { errorClass?: string }).errorClass === "initialize_timeout" && Object.isExtensible(error)) {
        const mark = query.startupMarkReached();
        Object.assign(error, {
          [STARTUP_MARK_PROP]: mark?.mark ?? "none",
          ...(mark && { [STARTUP_MARK_AGE_PROP]: mark.ageMs }),
        });
      }
      throw error;
    } finally {
      query.setFrameObserver(undefined);
    }
    const openError = (): Error => Error("WarmQuery.query() can only be called once");
    return {
      warm: {
        query(prompt: SdkQueryPrompt): SdkQueryHandle {
          if (consumed) throw openError();
          consumed = true;
          try {
            wireQueryInput(query!, prompt, abortController, verbatimPrompts);
          } catch (error) {
            query!.close();
            throw error;
          }
          if (typeof prompt === "string") query!.setIsSingleUserTurn(true);
          return query! as unknown as SdkQueryHandle;
        },
        close(): void {
          if (consumed) return;
          consumed = true;
          query!.close();
        },
        async [Symbol.asyncDispose](): Promise<void> {
          consumed = true;
          query!.close();
        },
      },
      query: query,
      transport: transport,
    };
  } catch (error) {
    query?.close();
    throw error;
  }
}

/** `uWe`（@109092-109094）：扩展 spawnClaude 的会话启动入口。 */
export async function launchWarmSdkQuery(args: LaunchWarmSdkQueryArgs = {}): Promise<WarmQuery> {
  return (await prepareWarmQuery(args)).warm;
}
