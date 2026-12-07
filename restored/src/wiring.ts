/**
 * wiring —— 装配层（composition root）：把完整激活链接入打包入口。
 *
 * bootstrap.ts 在 activate 前调用 createActivationDeps(context) +
 * configureActivationDeps(deps)，随后 ./extension 的 activate(context) 即可全量运行。
 *
 * 来源：vendor/bundle.pretty.js（activate 链与 mn/are 构造区间）
 *   - eyr@143092-143500    activate 主体（extension.ts 已还原；本文件只填注入点）
 *   - I6@56368             ExtensionState（state/extensionState.ts，工厂在此装配）
 *   - are@139119           PanelController（controller/panelController.ts，35 成员 deps 在此装配）
 *   - mn@136023            ConversationChannel（controller/channel.ts，22 参工厂 + collaborators 在此装配）
 *   - Zet@138924-138932    扩展内置 MCP server 工厂（本文件 restoreExtensionMcpServer）
 *   - mJe/w0@135048-135069 登录标签指纹（本文件 loginLabelOf/accountFingerprint）
 *   - PAe/Bx@53338-53356   audio-capture 路径配置 + native 模块加载（本文件 configureAudioCapturePath/loadAudioCaptureBackend）
 *   - gl@52788             AuthManager（state/authManager.ts，AuthManagerDeps 在此装配）
 *   - aet@138104 / Bne@138064 / Kgr@138113 / uet@138118 / Ygr@138145
 *                          激活期遥测（updateCheck/subprocessEnv 组合，本文件 activationTelemetry）
 *   - vB/Ugr/qgr@137974-138010 probe 目标/cwd（bridge/claudeBinary + 本文件 probeCwd）
 *   - jne@138129           bundled CLI 探活（subprocessEnv.probeClaudeAuthStatus 承担）
 *   - Dd@16105             claude 可执行解析（env/programResolution.resolveWindowsProgram 组合）
 *   - Jtt@142798 / Qtt@142994 IDE MCP server（ide/mcpServer.ts，vendor 工厂在此装配）
 *   - g8e@128184-128260    PreToolUse 前自动保存（本文件 restoreAutosaveDocument）
 *   - kOe@59694            openDiff 编辑器呈现（本文件 restoreOpenDiffView，restored DiffViewOpener 契约）
 *   - YZe@131071-131108    openContent 编辑器呈现（本文件 restoreOpenContentView）
 *   - Lte@131498           双栏 diff 面板登记表（本文件 DiffPanelRegistry + 接线赋值）
 *   - V$@134827            Plan 预览面板（webview/planPreview.PlanPreviewPanel 工厂桥）
 *   - uJe/aJe/lJe@134997   plan 链接 → 文件定位（planPreview.parseLinkTarget 组合）
 *   - ade/Elt@45789-45800  update_session_state 解析（本文件 parseSessionStateUpdate）
 *   - sde/Slt@45774-45783  update_panel_host_session 解析（本文件 parsePanelHostSessionUpdate）
 *   - u8e/kae@122514       open_in_editor usage 解析（本文件 parseSessionUsage）
 *   - p0@130929-131060     Chrome in Chrome MCP 客户端（本文件 createChromeMcpClient）
 *   - SWe/Y9n/Z9n@109352-109416 Chrome 扩展安装探测（本文件 isChromeExtensionInstalled）
 *   - iS@52706-52758       错误 → 遥测字段（本文件 errorTelemetryFields）
 *   - nR@892-908           语音语言归一（本文件 speechLanguageResolver）
 *   - p8e/d8e/Ssr@128177   IDE 身份归一（本文件 getIdeIdentity）
 *   - SJe@135113-135131    Python beside-start 竞速（本文件 startAfterReady；OJe=pythonEnvironment.prepareForLaunch）
 *   - oS/PD/OD/ID@52309-52444 证书信任检查（本文件 certificateTrust，CA 本体在 security/caTrustStore）
 *   - vIe/Lf/mr/da/Nt@59849-52718 更新检查 runner 适配（本文件 updateCheckRunner/updateCheckCodec/telemetryAllowedFromReport）
 *   - wIe@59979-59997      激活失败上报 runner（本文件 activationFailureReporter）
 *
 * 装配原则：
 *   - 不执行 bundle 代码；一切以静态证据为准，可观察字符串逐字。
 *   - 注入点全部在本文件闭合；不得修改 webview-src/docs/package.json/tsconfig/其他 src 文件。
 *   - 语义尚未还原的协作对象显式留空/抛错并注明「原符号 X@行号，待后续批次」，不编造。
 */

import * as childProcess from "child_process";
import { createRequire } from "module";
import * as crypto from "crypto";
import * as fsSync from "fs";
import * as fsPromises from "fs/promises";
import * as os from "os";
import * as path from "path";
import * as tls from "tls";
import * as vscode from "vscode";
import * as wsModule from "ws";

import {
  ActivationDeps,
  ActivationTelemetryDeps,
  ExtensionStateLike,
  PanelControllerArgs,
  PanelControllerLike,
  UpdateCheckRecord,
} from "./extension";
import { DiffTempFileProvider, IdeMcpServerDeps, McpServerHandle } from "./commands";
import { ClaudeTerminalDeps } from "./terminal/terminalLauncher";
import {
  adaptLogger,
  ActivationFailureReporter,
  AuthStatusProbeResult,
  buildSubprocessEnv,
  ExtensionUpdateCheckRunner,
  HostLogger,
  isThirdPartyEnv,
  isTruthyEnv,
  readClaudeJsonAccount,
  readClaudeJsonEmail,
  readClaudeCodeSetting,
  reportActivationFailure,
  reportDirectEvent,
  scheduleExtensionUpdateCheck,
  validateInstallPluginUrl,
} from "./env/subprocessEnv";
import { ExtensionState, type ExtensionStateDeps } from "./state/extensionState";
import {
  createBookmarkStore,
  createSessionModeStore,
  SESSION_BOOKMARKS_DIRNAME,
  SESSION_PERMISSION_MODES_DIRNAME,
} from "./state/sessionStores";
import {
  computeDefaultConfigDir,
  getConfigDir,
  isPathInsideConfigDir,
  legacyOAuthConfigPath,
  legacyOAuthEnvSignature,
  onConfigDirChange,
  settingsReadTargets,
  userSettingsJsonPath,
} from "./git/worktreeParse";
import { projectsDir } from "./cli-storage/projectDirs";
import { InMemoryFileSystemProvider, ReadonlyContentProvider } from "./diff/memoryFsProvider";
import { DiffEngine, registerHunkCommands, registerHunkCommentController, registerHunkSession } from "./diff/hunkComments";
import type { DiffLogger } from "./diff/diffEditors";
import { prepareForLaunch, watchPythonEnvironment } from "./env/pythonEnvironment";
import {
  createIsUriIgnored,
  findMarkdownHeadingLine,
  getPreferredPanelViewColumn,
  trackLastActiveTextEditorColumn,
} from "./search/workspaceIgnore";
import { RecordedReport, readThirdPartyVerdict, type RecordedReportSeed } from "./state/recordedReport";
import { validateDeepLinkMarketplace, validateDeepLinkPluginName } from "./schema/pluginDeepLink";
import { launchWarmSdkQuery, type SdkQueryOptions } from "./sdk-glue/sdkQueryFactory";
import { resolveAdditionalDirectories } from "./git/additionalDirectories";
import { WorktreeService } from "./git/worktreeService";
import { getReviewUpsellStats } from "./state/reviewUpsellStats";
import {
  AccountWatcherHost,
  ChatChannelFactory,
  PanelController,
  PanelControllerDeps,
  type ChannelLike,
  type CollapsedPanelSection,
  type HostSettingsLike,
  type ListFilter,
  type LiveRegistryHost,
  type LiveRegistryLike,
} from "./controller/panelController";
import { ConversationChannel } from "./controller/channel";
import type {
  AtMentionSearchLike,
  CertificateTrustInspectorLike,
  ChromeMcpClientLike,
  ConversationChannelCollaborators,
  ConversationSettings,
  DiffViewOpener,
  DocumentAutosaver,
  ExtensionContextLike as ChannelContextLike,
  PanelHostSessionParser,
  PlanComment as ChannelPlanComment,
  PlanPreviewPanelFactory,
  SessionStateUpdateParser,
  SessionUsageParser,
  TempFileProviderLike,
} from "./controller/channelDeps";
import {
  OAuthAccountWatcher,
  StartupLoginTracker,
  StoredStartupConfigCache,
} from "./controller/channelDeps";
import {
  isPlainSessionKey,
  isSimpleIdString,
  isValidSessionKeyInput,
  parseSessionGroups,
  truncateTitle,
  type RememberedTabSession,
  type SessionGroup,
  type SessionState,
} from "./controller/sessionUiState";
import { LiveSessionRegistry } from "./bridge/liveSessionRegistry";
import { createSdkMcpServer } from "./sdk-glue/createSdkMcpServer";
import { Client, JSONRPCMessageSchema, McpServer, StdioClientTransport } from "./vendor/mcpSdk";
import WebSocketClient from "./vendor/ws";
import Fuse from "./vendor/fuse";
import axiosInstance from "./vendor/axios";
import semverNamespace from "./vendor/semver";
import markedNamespace from "./vendor/marked";
import lockfile from "./vendor/properLockfile";
import execaModule from "./vendor/execa";
import {
  PROBE_FAILURE_TEXT,
  planUpdateCheck,
  runUpdateCheck,
  type SafeStringCodec,
  type SemverLike,
  type UpdateCheckPlan,
} from "./update/updateCheck";
import { delayWithAbort, withTimeout } from "./cli-runtime/errorTelemetryHelpers";
import { REGISTERED_SCOPES, oauthFileSuffix, resolveOAuthConfig, scopesIncludeInference } from "./env/oauthConfig";
import { createCredentialStore, type CredentialStoreDeps } from "./state/credentialStore";
import { AuthManager, type AuthManagerDeps } from "./state/authManager";
import { resolveWindowsProgram } from "./env/programResolution";
import { setRemoteName } from "./security/caTransport";
import {
  buildRuntimeCertificateList,
  dropExpiredCertificates,
  ISSUER_UNTRUSTED_ERROR_CODES,
} from "./security/caTrustStore";
import { DiagnosticsHook, registerDiagnosticsTool } from "./ide/diagnostics";
import { getDiagnostics } from "./ide/tools";
import { createIdeMcpServer, startIdeMcpServer, type IdeMcpDeps } from "./ide/mcpServer";
import { PlanPreviewPanel, parseLinkTarget, type FileLinkTarget, type PlanComment as PreviewPlanComment } from "./webview/planPreview";
import { buildExcludeGlob, findFilesFallback, searchWorkspaceFiles } from "./search/fileSearch";
import { execGit } from "./git/execGit";
import { reportFeatureBad, reportFeatureOk, reportFeatureSad } from "./sdk-glue/sdkFeatureTelemetry";
import { isDisklessSession } from "./core/sessionContext";
import { TranscriptStore } from "./storage/transcriptStore";
import { buildCliCommand, resolveClaudeBinaryAssets, type ClaudeBinaryResolution } from "./bridge/claudeBinary";
import type { AudioCaptureBackend, AudioCaptureBackendLoader, SpeechWebSocketFactory } from "./speech/speechToText";
import { serializeWebviewMessageForLog } from "./webview/uiChannel";
import type { TempFileProvider } from "./types";
// jsdiff（原 uA@58757 命名空间；vendor/diff.ts 的 default 导出与上游 diff v9 的 ESM
// 入口（libesm，无 default）在 esbuild 打包下不兼容，此处按命名成员直连并以 DiffEngine 收口）
import { applyPatch as jsdiffApplyPatch, structuredPatch as jsdiffStructuredPatch } from "diff";

/** jsdiff 命名空间 → diff/hunkComments 的 DiffEngine（原始 uA structuredPatch / L9 applyPatch）。 */
const jsdiffEngine: DiffEngine = {
  structuredPatch: (oldFile, newFile, oldStr, newStr, oldHeader, newHeader, options) =>
    jsdiffStructuredPatch(oldFile, newFile, oldStr, newStr, oldHeader, newHeader, options),
  applyPatch: (source, patch) => jsdiffApplyPatch(source, patch as never) as string | false,
};

/* ------------------------------------------------------------------ */
/* 小型工具（原始符号见各注释）                                          */
/* ------------------------------------------------------------------ */

/**
 * 宿主 require（原始 Bx@53350 在 CJS bundle 内直接 require 动态路径）。
 * esbuild 会改写静态 require 调用为打包内引用，动态路径加载必须走宿主原生 require；
 * 经 createRequire(__filename) 取回 —— Function("return require")() 在标准 CJS
 * 宿主（含 VSCode 扩展宿主）会因 require 非全局变量而抛 ReferenceError。
 */
const hostRequire: NodeRequire = createRequire(__filename);

/** `Og`@53543-53546：路径归一（realpath 兜底 + darwin NFC）。 */
function normalizePathNfc(input: string): string {
  let resolved = input;
  try {
    resolved = fsSync.realpathSync(input);
  } catch {
    // 解析失败按原样使用（原始实现同样吞错）
  }
  return process.platform === "darwin" ? resolved.normalize("NFC") : resolved;
}

/** `qgr`/`qAe`@138010/53548：探活 cwd（首个工作区根，缺省 HOME）。 */
function probeCwd(): string {
  const first = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!first) return normalizePathNfc(os.homedir());
  try {
    return normalizePathNfc(fsSync.realpathSync(first));
  } catch {
    return normalizePathNfc(first);
  }
}

/** `ge`@115：错误对象上的 string code。 */
function errorCodeOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

/* ------------------------------------------------------------------ */
/* ExtensionState 装配（原始 I6@56368 构造）                             */
/* ------------------------------------------------------------------ */

const extensionStates = new WeakMap<ExtensionStateLike, ExtensionState>();

/** globalStorage 路径（原 I6 构造里的 context.globalStorageUri.fsPath；createActivationDeps 时写入）。 */
let globalStoragePath: string | undefined;

/**
 * ExtensionStateDeps 装配（原始 I6 构造 56368-56400 的注入件）：
 *   - getSetting → Bt@56734（readClaudeCodeSetting）
 *   - parseSpinnerVerbs → KAe@53495（zod dWt：{mode, verbs} 校验，失败 undefined）
 *   - normalizeWorkspacePath → Og@53543（realpath + NFC）
 *   - createSessionModeStore → Vx(globalStorage/<bKt>)（sessionStores.createSessionModeStore）
 *   - createBookmarkStore → R6(globalStorage/<nke>, aD=projectsDir)（sessionStores.createBookmarkStore）
 */
function parseSpinnerVerbs(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  const candidate = value as { mode?: unknown; verbs?: unknown };
  if (candidate.mode !== "append" && candidate.mode !== "replace") return undefined;
  if (!Array.isArray(candidate.verbs) || candidate.verbs.length === 0) return undefined;
  if (!candidate.verbs.every((verb) => typeof verb === "string" && verb.length >= 1)) return undefined;
  return candidate;
}

function extensionStateDeps(): ExtensionStateDeps {
  return {
    getSetting: readClaudeCodeSetting,
    parseSpinnerVerbs,
    normalizeWorkspacePath: normalizePathNfc,
    createSessionModeStore: () => createSessionModeStore(path.join(globalStoragePath ?? "", SESSION_PERMISSION_MODES_DIRNAME)),
    createBookmarkStore: () => createBookmarkStore(path.join(globalStoragePath ?? "", SESSION_BOOKMARKS_DIRNAME), () => projectsDir()),
  };
}

/* ------------------------------------------------------------------ */
/* audio-capture 路径配置 + native 模块加载（原始 PAe@53338 / Bx@53340-53356） */
/* ------------------------------------------------------------------ */

let audioCapturePath: string | undefined; // 原始符号: Z3
let audioCaptureAttempted = false; // 原始符号: X3
let audioCaptureBackend: AudioCaptureBackend | null = null; // 原始符号: VD

/** `PAe`@53338：配置 audio-capture 目录并复位加载缓存。 */
function configureAudioCapturePath(directory: string): void {
  audioCapturePath = directory;
  audioCaptureAttempted = false;
  audioCaptureBackend = null;
}

/** `Bx`@53340-53356：按 `${arch}-${platform}/audio-capture.node` 加载 native 模块。 */
const loadAudioCaptureBackend: AudioCaptureBackendLoader = () => {
  if (audioCaptureAttempted) return audioCaptureBackend;
  audioCaptureAttempted = true;
  if (!audioCapturePath) return null;
  const platform = process.platform;
  if (platform !== "darwin" && platform !== "linux" && platform !== "win32") return null;
  try {
    return (audioCaptureBackend = hostRequire(
      path.join(audioCapturePath, `${process.arch}-${platform}`, "audio-capture.node"),
    )) as AudioCaptureBackend;
  } catch {
    return null;
  }
};

/* ------------------------------------------------------------------ */
/* AuthManager 装配（原始 gl@52788；AuthManagerDeps 注入件）             */
/* ------------------------------------------------------------------ */

let authDepsSingleton: AuthManagerDeps | undefined;

/** AuthManagerDeps 装配（字段逐项对照调查报告；credentialStore 内部装配 keychain/plaintext/credman）。 */
function authDeps(): AuthManagerDeps {
  if (authDepsSingleton) return authDepsSingleton;
  const credentialStoreDeps: CredentialStoreDeps = {
    // `Ms`/`bg`：CLAUDE_CONFIG_DIR ?? ~/.claude（worktreeParse.computeDefaultConfigDir）
    configDir: computeDefaultConfigDir,
    // `JO`：OAuth 配置文件后缀（env/oauthConfig.oauthFileSuffix）
    oauthFileSuffix,
    // `jn`@5341：明文文件存储被禁用（diskless 会话；core/sessionContext.isDisklessSession）
    isPlaintextDisabled: () => isDisklessSession(),
    // `yn`@1036：v5 存储后端标志（CLI 侧 init 才置位；扩展宿主无 v5 后端，恒 false）
    hasStorageBackend: () => false,
    // `T5`@24799：同步尝试执行，返回 stdout 或 null（keychain 同步读）
    tryExecSync: (command, options) => {
      try {
        const stdout = childProcess.execFileSync(command, {
          timeout: options.timeout,
          maxBuffer: 1e6,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        });
        return stdout.trim() || null;
      } catch {
        return null;
      }
    },
    // `GC`@21484：异步执行（execa 风格，input/stdio 模式）
    runAsync: async (command, args, options) => {
      try {
        const result = (await execaModule.execa(command, args, {
          input: options.input,
          stdio: options.stdio as never,
          reject: false,
          timeout: options.timeout,
        })) as { exitCode: number; timedOut?: boolean };
        return { exitCode: result.exitCode, timedOut: result.timedOut };
      } catch {
        return { exitCode: 1 };
      }
    },
    // `hg`@24843：异步执行并返回 { stdout, code }
    execWithCode: async (command, args, options) => {
      try {
        const result = (await execaModule.execa(command, args, {
          reject: false,
          timeout: options.timeout,
        })) as { exitCode: number; stdout: string };
        return { stdout: result.stdout, code: result.exitCode };
      } catch {
        return { stdout: "", code: 1 };
      }
    },
    // `wbe`@48876：proper-lockfile 封装（凭据写锁 .storage-write）
    lockFile: async (filePath, options) => {
      const release = await lockfile.lock(filePath, {
        realpath: false,
        retries: options.retries,
        stale: options.stale,
        onCompromised: options.onCompromised,
      });
      return async () => {
        await release();
      };
    },
    // `we`：日志
    logger: { warn: (message: string) => console.warn(message) },
    // `si/tg/nu`：tengu_feature_bad/ok/sad（sdk-glue/sdkFeatureTelemetry）
    telemetry: {
      featureBad: (feature, reason) => reportFeatureBad(feature, reason),
      featureOk: (feature) => reportFeatureOk(feature),
      featureSad: (feature, reason, props) => reportFeatureSad(feature, reason, props),
    },
  };
  authDepsSingleton = {
    // 实例 env 由构造参数逐实例传入（AuthManagerDeps.env 仅为契约占位，AuthManager 读 this.env）
    env: {},
    logger: { log: (message) => console.log(message), warn: (message) => console.warn(message), error: (message) => console.error(message) },
    // `wa()`：OAuth 配置（env/oauthConfig.resolveOAuthConfig）
    oauthConfig: resolveOAuthConfig(),
    // `zd()`：凭据存储适配器（state/credentialStore.createCredentialStore）
    credentialStore: createCredentialStore(credentialStoreDeps),
    // `QO`：scope 是否含推理 scope（oauthConfig.scopesIncludeInference）
    hasClaudeAiScope: (scopes) => scopesIncludeInference(scopes),
    // `Zd`：第三方 provider env 判定（subprocessEnv.isThirdPartyEnv）
    isThirdPartyEnv: (claudeEnv) => isThirdPartyEnv(claudeEnv),
    // `dhe`：默认 scope 集（oauthConfig.REGISTERED_SCOPES）
    defaultScopes: [...REGISTERED_SCOPES],
    // `hf`：同步 execFile（keychain API key 读/删；`security` 读失败时保留 stdout 供上层判读）
    execFileSync: (command, args) => {
      try {
        return { stdout: childProcess.execFileSync(command, args, { encoding: "utf8" }) };
      } catch (error) {
        const stdout = (error as { stdout?: unknown }).stdout;
        return typeof stdout === "string" ? { stdout } : {};
      }
    },
    // `bg`：全局配置目录
    configDirPath: computeDefaultConfigDir,
    // `xt`：env 布尔解析（subprocessEnv.isTruthyEnv）
    envBool: (value) => isTruthyEnv(value),
    // HTTP 客户端（原 axios Ws；vendor/axios）
    http: axiosInstance as unknown as AuthManagerDeps["http"],
    // `wr`：可中止延迟（delayWithAbort 无 signal 时退化为纯延时）
    delay: (ms) => delayWithAbort(ms),
  };
  return authDepsSingleton;
}

/** 构造一个 AuthManager 实例（原始 `new gl(logger, env, disableLoginPrompt, verdict, deps)`）。 */
function newAuthManager(
  logger: { log(message: string, ...rest: unknown[]): void; warn(message: string, ...rest: unknown[]): void; error(message: string, ...rest: unknown[]): void },
  env: Record<string, string | undefined>,
  disableLoginPrompt: boolean,
  lastVerdictThirdParty: boolean,
): AuthManager {
  return new AuthManager(logger, env, disableLoginPrompt, lastVerdictThirdParty, authDeps());
}

/* ------------------------------------------------------------------ */
/* 激活期遥测（原始 aet@138104 / Bne@138064 / Kgr@138113 / uet@138118 / Ygr@138145） */
/* ------------------------------------------------------------------ */

/** `mr/da/Nt`@91-106：本 build 全部为恒等包装；restored codec 收敛为单一 nonconforming 标签。 */
const updateCheckCodec: SafeStringCodec = {
  safe: (value) => value,
  known: (value) => value,
  nonconforming: () => "nonconforming",
};

/** `SA`：vendor semver（nq）——SemverLike 最小面。 */
const updateCheckSemver: SemverLike = {
  parse: (version) => semverNamespace.parse(version) as ReturnType<SemverLike["parse"]> | null,
  compare: (a, b) => semverNamespace.compare(a as unknown as string, b as unknown as string),
};

/** `Lf`@52615：probe report 是否构成遥测许可。 */
function telemetryAllowedFromReport(report: unknown): boolean {
  const value = report as { apiProvider?: unknown; analyticsDisabled?: unknown } | undefined;
  return value?.apiProvider === "firstParty" && value.analyticsDisabled !== true;
}

/** `nw/bd`@119-130：错误名/错误码的合规化。 */
function safeErrorName(error: unknown): string | undefined {
  const name = (error as { name?: unknown } | undefined)?.name;
  return typeof name === "string" && /^[A-Z][a-zA-Z]{0,63}$/.test(name) ? name : undefined;
}
function safeErrorCode(error: unknown): string | undefined {
  const code = errorCodeOf(error);
  return code && /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : undefined;
}

/** `iq`@59960：激活失败的错误字段。 */
function activationErrorFields(error: unknown): Record<string, unknown> {
  try {
    const code = safeErrorCode(error);
    return { error_name: safeErrorName(error), ...(code !== undefined ? { error_code: code } : {}) };
  } catch {
    return {};
  }
}

/** bundled CLI 探活目标（原始 vB@137974 + Ugr@137968 + oet args ["auth","status","--json"]）。 */
function probeTarget(context: vscode.ExtensionContext, claudeEnv: NodeJS.ProcessEnv): { command: string; args: string[]; env: NodeJS.ProcessEnv } | undefined {
  try {
    const assets = resolveClaudeBinaryAssets(context, claudeEnv);
    return { ...buildCliCommand(assets, ["auth", "status", "--json"]), env: claudeEnv };
  } catch {
    // 原 jne@138129 捕获后返回 {outcome:"unresolved"}；此处交由 scheduleExtensionUpdateCheck 的空目标兜底
    return undefined;
  }
}

/** 直发遥测 postEvent（原始 Kgr@138121 的 `(c,u) => P0({context, authManager: l, logger: i}, c, u)`）。 */
function makePostEvent(
  context: vscode.ExtensionContext,
  logger: HostLogger,
): (event: string, data: Record<string, unknown>, occurredAt?: Date) => void {
  const telemetryAuth = newAuthManager(logger, buildSubprocessEnv(), false, false);
  return (event, data, occurredAt) => {
    reportDirectEvent(
      {
        context,
        // 原始 gl 实例的 getTelemetryAuthHeaders 可能返回 undefined；cxe@52623 以 falsy 兜底无鉴权直发
        authManager: { getTelemetryAuthHeaders: () => telemetryAuth.getTelemetryAuthHeaders() as Record<string, string> },
        logger,
      },
      event,
      data,
      occurredAt,
    );
  };
}

/** `vIe`@59849 runner 适配：hooks 形状（ExtensionUpdateCheckRunner）→ updateCheck.runUpdateCheck。 */
const updateCheckRunner: ExtensionUpdateCheckRunner = (attempt, hooks) => {
  void runUpdateCheck(
    { updateId: crypto.randomUUID(), fromVersion: attempt.fromVersion, toVersion: attempt.toVersion, attempt: attempt.attempt },
    {
      store: hooks.store,
      logger: hooks.logger,
      codec: updateCheckCodec,
      semver: updateCheckSemver,
      // 原 jne@138129 的探活闭包（restored scheduleExtensionUpdateCheck 已内置 probeClaudeAuthStatus 调用）
      probe: () => hooks.probe(hooks.signal),
      post: (event, properties) => hooks.post(event, properties),
      telemetryAllowed: telemetryAllowedFromReport,
      ...(hooks.activationError !== undefined ? { activationError: { error: hooks.activationError } } : {}),
      signal: hooks.signal,
      now: () => performance.now(),
    },
  );
};

/** 激活失败上报的探活结论（含原 wIe 的 unresolved 分支）。 */
type ActivationProbeOutcome =
  | { outcome: "answered"; report: Record<string, unknown> }
  | { outcome: "unresolved"; error: unknown }
  | { outcome: "spawn_error"; error: unknown }
  | { outcome: "bad_output"; exitCode?: number | undefined; signal?: string | undefined }
  | { outcome: "timeout" };

/** `wIe`@59979-59997：激活失败上报 runner（uVt 文案逐字）。 */
const activationFailureReporter: ActivationFailureReporter = (report, hooks) => {
  void (async () => {
    let probeResult: ActivationProbeOutcome;
    try {
      // 原 wIe 调 probe(timeoutMs) 且未绑 abort 信号（jne 只收 (e,t)）；restored probe 形参为
      // signal——传永不中止的信号即等价于原「不可中止」语义。
      probeResult = (await hooks.probe(new AbortController().signal)) as ActivationProbeOutcome;
    } catch (error) {
      probeResult = { outcome: "unresolved", error };
    }
    if (probeResult.outcome !== "answered") {
      const reason =
        probeResult.outcome === "unresolved"
          ? PROBE_FAILURE_TEXT.unresolved
          : probeResult.outcome === "spawn_error"
            ? PROBE_FAILURE_TEXT.spawn_error
            : probeResult.outcome === "bad_output"
              ? PROBE_FAILURE_TEXT.bad_output
              : PROBE_FAILURE_TEXT.timeout;
      hooks.logger.log(`Activation failure telemetry: not sent, the bundled Claude binary ${reason}`);
      return;
    }
    const allowed = telemetryAllowedFromReport(probeResult.report);
    hooks.logger.log(
      allowed
        ? "Activation failure telemetry: sending a record to Anthropic; of the error, only its class name and error code, if it has them"
        : "Activation failure telemetry: not sent, the bundled Claude binary's answer does not allow telemetry",
    );
    if (!allowed) return;
    hooks.post("extension_activation_failed", activationErrorFields(report.error), report.occurredAt);
  })().catch(() => {
    // 原 aN@59975：上报自身失败静默
  });
};

/** ActivationTelemetryDeps 装配（原始 aet/Bne/uet/oxe）。 */
function activationTelemetry(context: vscode.ExtensionContext): ActivationTelemetryDeps {
  return {
    /** `aet`@138104：Production 守卫 + planUpdateCheck。restored UpdateCheckRecord 形状与
     *  UpdateCheckPlan 不一致（extension.ts:250 不允许修改），plan 经类型断言透传，
     *  scheduleUpdateCheck 侧再断言回 plan 形状。 */
    prepareUpdateCheck: (ctx) => {
      try {
        if (ctx.extensionMode !== vscode.ExtensionMode.Production) return undefined;
        const plan = planUpdateCheck({ store: ctx.globalState }, String(ctx.extension.packageJSON.version));
        return plan ? (plan as unknown as UpdateCheckRecord) : undefined;
      } catch {
        return undefined;
      }
    },
    /** `Bne`@138064 + Kgr@138113：5 秒后执行更新检查；extra（{error}）为失败变体（不挂取消订阅）。 */
    scheduleUpdateCheck: (ctx, output, record, extra) => {
      const plan = record as unknown as UpdateCheckPlan;
      const attempt = { fromVersion: plan.fromVersion, toVersion: plan.toVersion, attempt: plan.attempt };
      scheduleExtensionUpdateCheck(
        ctx,
        output,
        attempt,
        extra?.error,
        updateCheckRunner,
        probeTarget(ctx, buildSubprocessEnv()),
        // 原始语义：带 error 变体不挂取消订阅（Bne 第 4 参真值即跳过）
        extra !== undefined,
        makePostEvent(ctx, adaptLogger(output)),
        probeCwd(),
      );
    },
    /** `uet`@138118：生产模式下延迟上报激活失败。 */
    reportActivationFailure: (ctx, output, error) => {
      reportActivationFailure(
        ctx,
        vscode.ExtensionMode.Production,
        output,
        error,
        activationFailureReporter,
        probeTarget(ctx, buildSubprocessEnv()),
        makePostEvent(ctx, adaptLogger(output)),
        probeCwd(),
      );
    },
    /** `oxe`@52524：记录 remoteName（security/caTransport.setRemoteName）。 */
    setRemoteName: (remoteName) => setRemoteName(remoteName),
  };
}

/* ------------------------------------------------------------------ */
/* 会话 ID/键校验 + 登录标签（原始 iC/oC@45782 / mJe/w0@135048-135069）   */
/* ------------------------------------------------------------------ */

/** `oC`@45779：会话键校验（QG = of().refine(JG)，允许 remote: 前缀）。 */
const isSessionKey = (value: unknown): value is string => isValidSessionKeyInput(value) && isSimpleIdString(value);
/** `iC`@45782：纯会话 ID 校验（sf = QG.refine(非 remote: 前缀)）。 */
const isSessionId = (value: unknown): value is string => isPlainSessionKey(value);

/** `w0`@135048：账号指纹（sha256 前 16 位；空账号 → "none"）。 */
function accountFingerprint(email: string | null, organization: string | undefined, machineId: string): string {
  if (!email) return "none";
  return crypto.createHash("sha256").update(JSON.stringify([machineId, email, organization ?? ""])).digest("hex").slice(0, 16);
}

/** `mJe`@135052：登录标签（第三方判定前缀 + 账号指纹）。 */
function loginLabel(account: unknown, thirdParty: boolean, machineId: string): string | undefined {
  const record = account as { kind?: unknown; email?: unknown; organization?: unknown } | undefined;
  if (record === undefined || record === null || typeof record !== "object") return undefined;
  switch (record.kind) {
    case "unreadable":
      return undefined;
    case "none":
      return `${thirdParty}:${accountFingerprint(null, undefined, machineId)}`;
    case "account":
      return typeof record.email === "string"
        ? `${thirdParty}:${accountFingerprint(record.email, typeof record.organization === "string" ? record.organization : undefined, machineId)}`
        : undefined;
    default:
      return undefined;
  }
}

/* ------------------------------------------------------------------ */
/* 扩展内置 MCP server（原始 Zet@138924-138932 逐字语义）                */
/* ------------------------------------------------------------------ */

/** `Zet`@138924：扩展 MCP server 工厂（jupyterController 在该 build 恒 undefined，照实还原）。 */
function restoreExtensionMcpServer(): {
  createServerConfig(): unknown;
  debuggerController: { getState(): { hasActiveSession: boolean }; onStateChange(handler: (state: { hasActiveSession: boolean }) => void): { dispose(): void } };
  jupyterController: { registerTool(instance: unknown): void } | undefined;
} {
  // 原始 o（debuggerController 占位）
  const debuggerController = {
    getState: () => ({ hasActiveSession: false }),
    onStateChange: () => ({ dispose: () => {} }),
  };
  let jupyterController: undefined | { registerTool(instance: unknown): void };
  function createServerConfig(): unknown {
    const handle = createSdkMcpServer({ name: "claude-vscode-extension", version: "2.1.317" });
    // 原始 i?.registerTool(a.instance)（i 恒 undefined，保留原控制流形状）
    if (jupyterController !== undefined) jupyterController.registerTool(handle.instance);
    return handle;
  }
  return { createServerConfig, debuggerController, jupyterController };
}

/* ------------------------------------------------------------------ */
/* IDE MCP server（原始 Jtt@142798 / Qtt@142994；ide/mcpServer.ts 装配）  */
/* ------------------------------------------------------------------ */

/** IdeMcpServerDeps 装配（commands.ts 契约 → ide/mcpServer.createIdeMcpServer）。 */
function ideMcpServerDeps(_context: vscode.ExtensionContext): IdeMcpServerDeps {
  const createDiffTempFileProvider = (scheme: string): DiffTempFileProvider => new InMemoryFileSystemProvider(scheme);
  return {
    createDiffTempFileProvider,
    /** `Jtt`@142798：创建 MCP server（11 工具 + ws 鉴权）。 */
    startIdeMcpServer(ctx, legacyLeftProvider, legacyRightProvider, output, legacyDiffEvents, legacyAtMentionEvents, telemetry): McpServerHandle {
      const deps: IdeMcpDeps = {
        context: ctx,
        logger: output as unknown as DiffLogger,
        leftTempFileProvider: legacyLeftProvider as InMemoryFileSystemProvider,
        rightTempFileProvider: legacyRightProvider as InMemoryFileSystemProvider,
        onDiffDecision: (callback) => legacyDiffEvents((event) => callback({ accepted: event.accepted })),
        onAtMentionTrigger: (callback) => legacyAtMentionEvents(callback),
        telemetryRelay: telemetry as unknown as import("./ide/mcpServer").TelemetryEventRelay,
        // 原始 142799：new yre({ name: Y_r(), version: ... })
        createMcpServer: (name, version) => new McpServer({ name, version }) as unknown as import("./ide/mcpServer").McpServerLike,
        // 原始 142902：new Lne.default({ server: l })——@types/ws 选项键为 server
        createWebSocketServer: (httpServer) => new wsModule.WebSocketServer({ server: httpServer }) as unknown as import("./ide/mcpServer").WebSocketServerLike,
        // 原始 wF.parse：JSONRPC 消息校验（vendor/mcpSdk JSONRPCMessageSchema）
        parseJsonRpc: (value) => {
          const result = JSONRPCMessageSchema.safeParse(value);
          return result.success ? result.data : undefined;
        },
      };
      return createIdeMcpServer(deps);
    },
    /** `Qtt`@142994：绑定端口 + 写锁文件 + 注入 CLAUDE_CODE_SSE_PORT。 */
    activateMcpServer: (httpServer, authToken, ctx, output) =>
      startIdeMcpServer(httpServer, authToken, ctx, output as unknown as DiffLogger),
  };
}

/* ------------------------------------------------------------------ */
/* PanelControllerDeps 装配（原始 are 构造 35 成员，panelController.ts:557-602） */
/* ------------------------------------------------------------------ */

/** `Kne`/`het` 的宿主设置适配（HostSettingsLike + ConversationSettings 双面）。 */
type HostConversationSettings = HostSettingsLike & ConversationSettings;

/**
 * I6 实例 → HostSettingsLike/ConversationSettings 双面适配。
 * 有差异的成员按原始实现补齐（原始符号逐项注明）：
 *   - getPanelTabSessions：原 oTe@53600（fWt schema），ExtensionState 简化为字符串列表 → 此处读
 *     workspaceState 原值并按 fWt 形状解析。
 *   - getSessionListFilter：原 ZD@53492（uWt schema），ExtensionState 简化为字符串 → 此处按 uWt 解析。
 *   - getCollapsedPanelSections：原 Q3@53472（aWt ∈ usage/sessions）。
 *   - getSessionGroups：原 `$y` = sessionUiState.parseSessionGroups。
 */
function hostConversationSettings(state: ExtensionState, context: vscode.ExtensionContext): HostConversationSettings {
  const globalState = state.context.globalState;
  const settingsBag = {
    // HostSettingsLike 面
    getUnreadSessionKeys: () => state.getUnreadSessionKeys(),
    setUnreadSessionKeys: (keys) => state.setUnreadSessionKeys(keys),
    getPanelTabSessions: () => parseRememberedTabSessions(context.workspaceState.get("panelTabSessions")), // 原始 56630-56631
    setPanelTabSessions: async (sessions) => {
      await context.workspaceState.update("panelTabSessions", [...(sessions as unknown as RememberedTabSession[])]); // 原始 56633-56634
    },
    getArchivedSessionIds: () => state.getArchivedSessionIds(),
    getSessionGroups: () => parseSessionGroups(state.getSessionGroups()) as SessionGroup[],
    setSessionGroups: (groups) => state.setSessionGroups(groups),
    getAutoArchiveNoticeShown: () => state.getAutoArchiveNoticeShown(),
    setAutoArchiveNoticeShown: () => state.setAutoArchiveNoticeShown(),
    getAutoArchiveInactiveDays: () => state.getAutoArchiveInactiveDays(),
    getCollapsedPanelSections: () => parseCollapsedSections(globalState.get("collapsedPanelSections")), // 原始 56651
    getSessionListFilter: () => parseStoredListFilter(globalState.get("sessionListFilter")), // 原始 56655
    // ConversationSettings 面（mn 构造参数 n；原始 getFocusView 返回布尔真值，restored 契约写成 string）
    getFocusView: () => state.getFocusView() as unknown as string | undefined,
    setHideOnboarding: (value) => state.setHideOnboarding(value),
    getHideOnboarding: () => state.getHideOnboarding(),
    clearPersistedPermissionModeForAutoDefaultOnce: () => state.clearPersistedPermissionModeForAutoDefaultOnce(),
    // 书签三件套（原 I6@56380-56389）：R6.list/update/responses 首参即 sessionId，
    // ExtensionState 形参名 projectKey 为误导性命名，位置语义一致，直接透传。
    getSessionBookmarks: (sessionId, transcript) => state.getSessionBookmarks(sessionId, transcript),
    updateSessionBookmark: (sessionId, uuid, bookmark, transcript) => state.updateSessionBookmark(sessionId, uuid, bookmark, transcript),
    getBookmarkedResponses: (sessionId, uuids, transcript) => state.getBookmarkedResponses(sessionId, uuids, transcript),
  } as HostConversationSettings;

  // BridgeSettingsLike 面（cliBridgeManager.ts:1096-1131）：与 I6 同名同签名的方法直接绑定
  // 原型实现（原版 Dm 直接持有 settings/I6 双面，还原以显式条目 + 原型绑定等价）。
  // 显式条目优先 —— 上面对象里已有形状差异的适配版本（panelTabSessions/listFilter/groups 等）。
  const bridgeBoundMethods = [
    "getAllowDangerouslySkipPermissions",
    "getThinkingLevel",
    "setThinkingLevel",
    "getInitialPermissionMode",
    "getUseCtrlEnterToSend",
    "getScrollToBottomOnSend",
    "getShowMessageTimestamps",
    "getFocusView",
    "setFocusView",
    "getSpellcheckEnabled",
    "getSpellcheckUserWords",
    "getSpinnerVerbsConfig",
    "setCollapsedPanelSections",
    "setSessionListFilter",
    "archiveSession",
    "archiveSessions",
    "unarchiveSession",
    "unarchiveSessions",
    "getSessionUnarchiveTimes",
    "getSessionPermissionModes",
    "setSessionPermissionMode",
    "clearSessionPermissionMode",
    "moveSessionPermissionMode",
    "setPermissionMode",
    "getSessionSectionCollapseState",
    "setSessionSectionCollapseState",
  ] as const;
  const bagRecord = settingsBag as unknown as Record<string, unknown>;
  const stateRecord = state as unknown as Record<string, unknown>;
  for (const name of bridgeBoundMethods) {
    if (bagRecord[name] === undefined) {
      const candidate = stateRecord[name];
      if (typeof candidate === "function") bagRecord[name] = candidate.bind(state);
    }
  }
  // 披露：BridgeSettingsLike 的可选 bookmark 三件套（getSessionBookmarks/updateSessionBookmark/
  // getBookmarkedResponses）原版签名为 (projectKey, scope)，桥面为 (sessionId, transcript holder)；
  // projectKey 推导链未接线，暂缺（可选成员，书签回读路径按原始保守分支退化），待后续批次。
  return settingsBag;
}

/** `oTe`@53600 + fWt@53590：panelTabSessions 列表解析（sessionId/title/inferred/fullEditor）。 */
function parseRememberedTabSessions(value: unknown): RememberedTabSession[] {
  if (!Array.isArray(value)) return [];
  const sessions: RememberedTabSession[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const candidate = item as { sessionId?: unknown; title?: unknown; inferred?: unknown; fullEditor?: unknown };
    if (!isPlainSessionKey(candidate.sessionId) || typeof candidate.title !== "string") continue;
    if (candidate.inferred !== undefined && candidate.inferred !== true) continue;
    if (candidate.fullEditor !== undefined && typeof candidate.fullEditor !== "boolean") continue;
    sessions.push({
      sessionId: candidate.sessionId,
      title: candidate.title,
      ...(candidate.inferred === true ? { inferred: true } : {}),
      ...(typeof candidate.fullEditor === "boolean" ? { fullEditor: candidate.fullEditor } : {}),
    });
  }
  return sessions;
}

/** `Q3`@53472 + aWt@53468：collapsedPanelSections 解析（仅 usage/sessions，保序去重）。 */
function parseCollapsedSections(value: unknown): CollapsedPanelSection[] {
  if (!Array.isArray(value)) return [];
  const sections: CollapsedPanelSection[] = [];
  for (const item of value) {
    if ((item === "usage" || item === "sessions") && !sections.includes(item)) sections.push(item);
  }
  return sections;
}

/** `ZD`@53492 + uWt@53491：sessionListFilter 解析（缺省 e6 = {activeOnly:false,statuses:[],tabStates:[]}）。 */
const LIST_FILTER_STATUSES = ["needs_input", "working", "completed"];
const LIST_FILTER_TAB_STATES = ["open", "closed"];
function parseStoredListFilter(value: unknown): ListFilter {
  const candidate = value as { activeOnly?: unknown; statuses?: unknown; tabStates?: unknown } | undefined;
  if (candidate === undefined || candidate === null || typeof candidate !== "object") {
    return { activeOnly: false, statuses: [], tabStates: [] };
  }
  const readList = (raw: unknown, allowed: string[]): string[] | undefined => {
    if (raw === undefined) return [];
    if (!Array.isArray(raw) || !raw.every((item) => typeof item === "string" && allowed.includes(item))) return undefined;
    return [...new Set(raw as string[])];
  };
  if (candidate.activeOnly !== undefined && typeof candidate.activeOnly !== "boolean") {
    return { activeOnly: false, statuses: [], tabStates: [] };
  }
  const statuses = readList(candidate.statuses, LIST_FILTER_STATUSES);
  const tabStates = readList(candidate.tabStates, LIST_FILTER_TAB_STATES);
  if (statuses === undefined || tabStates === undefined) return { activeOnly: false, statuses: [], tabStates: [] };
  return { activeOnly: candidate.activeOnly === true, statuses, tabStates };
}

/** `LiveRegistryLike` 适配：LiveSessionRegistry 的 boolean|undefined 探测结果收敛为 boolean。 */
function createLiveRegistry(host: LiveRegistryHost): LiveRegistryLike {
  const registry = new LiveSessionRegistry({
    configHome: host.configHome,
    ownProcesses: host.ownProcesses as unknown as () => Array<{ pid: number; token: string | undefined }>,
    onChange: host.onChange,
    log: host.log,
    debounceMs: 0,
  });
  return {
    dispose: () => registry.dispose(),
    setConfigHome: (configHome) => registry.setConfigHome(configHome),
    addProjectDirs: (dirs) => registry.addProjectDirs(dirs),
    start: () => registry.start(),
    get hasScanned() {
      return registry.hasScanned;
    },
    get directory() {
      return registry.directory;
    },
    heldByAnotherProcess: async (sessionId) => (await registry.heldByAnotherProcess(sessionId)) === true,
    heldOrServedElsewhere: async (sessionId, remoteControlHostId) =>
      (await registry.heldOrServedElsewhere(sessionId, remoteControlHostId)) === true,
    notifyChanged: () => registry.notifyChanged(),
    recompute: () => registry.recompute(),
  };
}

/** PanelControllerDeps 装配（原始 are 构造 138119-138180 的注入集合）。 */
function panelControllerDeps(
  context: vscode.ExtensionContext,
  settings: HostConversationSettings,
): PanelControllerDeps {
  const authManager = newAuthManager(
    { log: (message) => console.log(message), warn: (message) => console.warn(message), error: (message) => console.error(message) },
    buildSubprocessEnv(),
    readClaudeCodeSetting<boolean>("disableLoginPrompt") ?? false,
    readThirdPartyVerdict(context),
  );
  const machineId = vscode.env.machineId;
  const thirdPartyFlag = () => isThirdPartyEnv(buildSubprocessEnv()) || readThirdPartyVerdict(context);
  let rereadStoredLogin: (() => void) | undefined;
  // 原始: Yne@138526 —— new Yne(labelOf, () => this.rereadStoredLogin?.())
  //（are 私有字段构造后回填；restored are 自管 rereadStoredLogin，装配层保留同形闭包）
  const storedLogin = new StartupLoginTracker(
    (account) => loginLabel(account, thirdPartyFlag(), machineId),
    () => rereadStoredLogin?.(),
  );
  // 原始: Zne@138541 —— new Zne(context.workspaceState, storedLogin, onSaveFailed)；
  // StoredStartupConfigLike 需要 kind 标记（原始 qne），经 Object.assign 附加自有字段。
  const storedStartupConfig = Object.assign(
    new StoredStartupConfigCache(
      context.workspaceState,
      storedLogin,
      (error) => console.warn(`Failed to persist the stored startup config: ${error}`),
    ),
    { kind: "storedStartupConfig" as const },
  );
  return {
    /** 原始: gl —— authManager 实例（结构满足 panelController.AuthManagerLike） */
    authManager,
    /** 原始: une@135019 —— new RecordedReport(context, seed, onError)；seed 是 AuthManager 的两个方法子集 */
    createRecordedReport: (panelAuthManager, onError) =>
      new RecordedReport(context, panelAuthManager as unknown as RecordedReportSeed, onError),
    /** 原始: Yne —— StartupLoginTracker(labelOf, startRead) */
    storedLogin,
    /** 原始: Zne —— StoredStartupConfigCache(context.workspaceState, storedLogin, onSaveFailed) */
    storedStartupConfig,
    /** 原始: Zet@138924 —— Zet(context, output) 工厂 */
    createExtensionMcpServer: () => restoreExtensionMcpServer(),
    /** 原始: KJ@120128 —— LiveSessionRegistry（configHome/ownProcesses/onChange/log/debounceMs=0 由 are 回填） */
    createLiveRegistry,
    /** 原始: mn@136023 —— 每个 surface 一个 ConversationChannel（22 参构造 + collaborators） */
    channelFactory: makeChannelFactory(context, settings),
    /** 原始: Nn@50430 —— CLAUDE_CONFIG_DIR（worktreeParse.getConfigDir） */
    getConfigHome: () => getConfigDir(),
    /** 原始: lD@50487 —— 配置主目录迁移事件（worktreeParse.onConfigDirChange） */
    onConfigHomeMoved: (listener) => onConfigDirChange(listener),
    /** 原始: Mwe —— 用户 settings.json 监视目标（worktreeParse.userSettingsJsonPath） */
    listUserSettingsWatchTargets: () => userSettingsJsonPath(),
    /** 原始: mD —— 单文件监视目标（worktreeParse.settingsReadTargets） */
    listWatchTargetsForFile: (filePath) => settingsReadTargets(filePath),
    /** 原始: jo@137990 —— buildSubprocessEnv */
    getProcessEnv: () => buildSubprocessEnv(),
    /** 原始: Bt@56734 —— readClaudeCodeSetting */
    readRawSetting: (key) => readClaudeCodeSetting(key),
    /** 原始: Rwe@50462 —— worktreeParse.isPathInsideConfigDir（undefined 视同 null，与原 JS 语义一致） */
    isConfigDirInUse: (configDir, otherDirs) => isPathInsideConfigDir(configDir ?? null, otherDirs),
    /** 原始: cD@50489 —— worktreeParse.legacyOAuthConfigPath(process.env) */
    resolveGlobalClaudeFile: () => legacyOAuthConfigPath(process.env),
    /** 原始: Pwe@50497 —— worktreeParse.legacyOAuthEnvSignature(process.env) */
    readEnvironmentVariablesValue: () => legacyOAuthEnvSignature(process.env),
    /** 原始: Jne@138594 —— subprocessEnv.readClaudeJsonAccount（null configDir 收敛为 undefined） */
    readAccountFromClaudeFile: async (filePath) => {
      const result = await readClaudeJsonAccount(filePath);
      return { account: result.account, configDir: result.configDir ?? undefined };
    },
    /** 原始: Eet@138593 —— subprocessEnv.readClaudeJsonEmail */
    readStoredLoginLabel: (filePath) => readClaudeJsonEmail(filePath),
    /** 原始: zv@138577 —— channelDeps.OAuthAccountWatcher（host 契约由 are 回填） */
    createAccountWatcher: (host: AccountWatcherHost) => new OAuthAccountWatcher(host as never),
    /** 原始: Nf@52770 —— 非 firstParty 的 provider 名即第三方（undefined 同样判第三方） */
    isThirdPartyApiProvider: (apiProvider) => apiProvider !== "firstParty",
    /** 原始: pet@138158 —— validateInstallPluginUrl + vae/wae（校验器收 string，String() 断言） */
    validatePluginInstallLink: (plugin, marketplace) =>
      validateInstallPluginUrl(
        plugin,
        marketplace,
        (name) => validateDeepLinkPluginName(String(name)),
        (source) => validateDeepLinkMarketplace(String(source)),
      ),
    /** 原始: DQn@131131 —— webview/uiChannel.serializeWebviewMessageForLog */
    summarizeWebviewMessage: (message) => serializeWebviewMessageForLog(message),
  };
}

/* ------------------------------------------------------------------ */
/* channelFactory（原始 mn 22 参构造 + collaborators 第 23 参）           */
/* ------------------------------------------------------------------ */

let globalActivationContext: vscode.ExtensionContext | undefined;

/** vscode.LogOutputChannel → mn 的 ChannelOutput 面（HostLogger + info + show）。 */
function asChannelOutput(output: vscode.LogOutputChannel): import("./controller/channelDeps").ChannelOutput {
  return {
    log: (message, ...rest) => output.info(message, ...rest),
    warn: (message, ...rest) => output.warn(message, ...rest),
    error: (message, ...rest) => output.error(message, ...rest),
    info: (message, ...rest) => output.info(message, ...rest),
    show: (preserveFocus) => output.show(preserveFocus),
  };
}

/** ChatChannelFactory（panelController.ts:520-543）→ ConversationChannel 22 参构造 + collaborators。
 *  are 以 `new deps.channelFactory(...)` 调用 —— 必须是可构造实体：箭头函数 new 会抛
 *  "not a constructor"，故用 function 表达式（构造体内显式 return ConversationChannel
 *  实例，返回对象即替换 new 结果），类型经 unknown 断言对齐。 */
function makeChannelFactory(context: vscode.ExtensionContext, settings: HostConversationSettings): ChatChannelFactory {
  void settings; // settings 即本装配层构造的双面适配对象，经 collaborators/闭包使用
  globalActivationContext = context;
  const collaboratorsArg = collaborators(context);
  const channelFactory = function channelFactoryConstructor(
    channelContext: vscode.ExtensionContext,
    workspaceDir: string,
    channelSettings: HostSettingsLike,
    webview: vscode.Webview,
    output: vscode.LogOutputChannel,
    extensionMcpServer: unknown,
    selectionChangedEvents: vscode.Event<unknown>,
    documentClosedEvents: vscode.Event<import("./types").DocumentClosedEvent>,
    leftTempFileProvider: TempFileProvider,
    rightTempFileProvider: TempFileProvider,
    readOnlyTempFileProvider: TempFileProvider,
    acceptOrRejectDiffs: vscode.Event<{ accepted: boolean; activeTab: vscode.Tab | undefined }>,
    getSelection: () => unknown,
    isVisible: () => boolean,
    reveal: () => void,
    panel: vscode.WebviewPanel | undefined,
    reseedPanelUsage: () => Promise<void>,
    siblingSurfaceHoldsSession: (sessionId: string) => boolean,
    fullEditor: boolean,
    onSessionStateReport: ((sessionId: string, state: SessionState, title: string | undefined, options: { isPanelInitial?: boolean; panelNoLongerHosts?: boolean; isFarewell?: boolean; idConfirmed?: boolean }) => void) | undefined,
    onLogin: (origin: ChannelLike) => void,
    onOrganizationSignIn: (origin: ChannelLike) => void,
  ) {
    return new ConversationChannel(
      channelContext,
      workspaceDir,
      channelSettings as unknown as ConversationSettings,
      webview,
      asChannelOutput(output),
      extensionMcpServer as unknown as import("./controller/channelDeps").IdeMcpServerLike,
      selectionChangedEvents,
      documentClosedEvents,
      leftTempFileProvider as unknown as TempFileProviderLike,
      rightTempFileProvider as unknown as TempFileProviderLike,
      readOnlyTempFileProvider as unknown as TempFileProviderLike,
      acceptOrRejectDiffs,
      getSelection,
      isVisible,
      reveal,
      panel as unknown as import("./controller/channelDeps").PanelTabLike | undefined,
      reseedPanelUsage,
      siblingSurfaceHoldsSession,
      fullEditor,
      onSessionStateReport,
      onLogin,
      onOrganizationSignIn,
      collaboratorsArg,
    ) as unknown as ChannelLike;
  };
  return channelFactory as unknown as ChatChannelFactory;
}

/* ------------------------------------------------------------------ */
/* collaborators（mn 第 23 参，channelDeps.ts:503-549）                  */
/* ------------------------------------------------------------------ */

/** FuseFactoryLike：vendor fuse.js（原 CE@90844）。 */
const fuseFactory = {
  create: <T>(items: T[], options: Record<string, unknown>) => new Fuse(items, options as never),
};

/** `Im`/`BI`：git 调用（execGit）→ runGit 形状（workspaceIgnore.toGitOutcome 同形）。 */
async function runGit(args: string[]): Promise<{ stdout: string; exitCode: number }> {
  const result = await execGit("git", args);
  return { stdout: result.stdout, exitCode: result.exitCode ?? result.code };
}

/** `NJe/qte`：@-mention 搜索协作面（fileSearch + workspaceIgnore）。 */
const atMentionSearch: AtMentionSearchLike = {
  ripgrepSearch: (query, cwd, logger) => searchWorkspaceFiles(query ?? "", cwd, logger, fuseFactory),
  findFilesFallback: (query, includeDirectories) =>
    findFilesFallback(query, false, () => buildExcludeGlob(runGit)).then((hits) =>
      // 原始 qte 的 includeDirectories 分支：false 时只保留文件命中（目录聚合仅目录分支使用）
      includeDirectories ? hits : hits.filter((hit) => hit.type === "file"),
    ),
  findMarkdownHeadingLine,
  getPreferredPanelViewColumn,
};

/** `ade`@45798 + Elt@45789：update_session_state 请求体解析。 */
const parseSessionStateUpdate: SessionStateUpdateParser = (update) => {
  const candidate = update as {
    sessionId?: unknown;
    state?: unknown;
    title?: unknown;
    isPanelInitial?: unknown;
    panelNoLongerHosts?: unknown;
    isFarewell?: unknown;
    idConfirmed?: unknown;
  };
  if (candidate === undefined || candidate === null || typeof candidate !== "object") return null;
  if (!isSessionId(candidate.sessionId)) return null;
  if (candidate.state !== "idle" && candidate.state !== "running" && candidate.state !== "waiting_input") return null;
  if (candidate.title !== undefined && typeof candidate.title !== "string") return null;
  for (const flag of ["isPanelInitial", "panelNoLongerHosts", "isFarewell", "idConfirmed"] as const) {
    if (candidate[flag] !== undefined && typeof candidate[flag] !== "boolean") return null;
  }
  return {
    sessionId: candidate.sessionId,
    state: candidate.state as SessionState,
    ...(candidate.title !== undefined ? { title: truncateTitle(candidate.title as string) } : {}),
    ...(candidate.isPanelInitial !== undefined ? { isPanelInitial: candidate.isPanelInitial as boolean } : {}),
    ...(candidate.panelNoLongerHosts !== undefined ? { panelNoLongerHosts: candidate.panelNoLongerHosts as boolean } : {}),
    ...(candidate.isFarewell !== undefined ? { isFarewell: candidate.isFarewell as boolean } : {}),
    ...(candidate.idConfirmed !== undefined ? { idConfirmed: candidate.idConfirmed as boolean } : {}),
  };
};

/** `sde`@45785 + Slt@45774：update_panel_host_session 解析（kind 判别联合）。 */
const parsePanelHostSessionUpdate: PanelHostSessionParser = (update) => {
  const candidate = update as { kind?: unknown; sessionId?: unknown; teleportedFromSessionId?: unknown; openCopySessionId?: unknown } | undefined;
  if (candidate === undefined || candidate === null || typeof candidate !== "object") return null;
  switch (candidate.kind) {
    case "teleport_resolved":
      return isSessionId(candidate.sessionId) && isSessionId(candidate.teleportedFromSessionId)
        ? { kind: candidate.kind, sessionId: candidate.sessionId, teleportedFromSessionId: candidate.teleportedFromSessionId }
        : null;
    case "teleport_abandoned":
      return isSessionId(candidate.teleportedFromSessionId) &&
        (candidate.openCopySessionId === undefined || isSessionId(candidate.openCopySessionId))
        ? {
            kind: candidate.kind,
            teleportedFromSessionId: candidate.teleportedFromSessionId,
            ...(candidate.openCopySessionId !== undefined ? { openCopySessionId: candidate.openCopySessionId } : {}),
          }
        : null;
    case "restore_declined":
      return isSessionKey(candidate.sessionId) ? { kind: candidate.kind, sessionId: candidate.sessionId } : null;
    default:
      return null;
  }
};

/** `u8e`@122514 + kae@40897：open_in_editor usage 解析。 */
const SESSION_USAGE_OPEN_STATES = ["running", "waiting", "idle", "unread", "none"];
const parseSessionUsage: SessionUsageParser = (usage) => {
  if (typeof usage !== "object" || usage === null) return undefined;
  const { openState, isRemote } = usage as { openState?: unknown; isRemote?: unknown };
  const openStateValue = SESSION_USAGE_OPEN_STATES.find((state) => state === openState);
  if (openStateValue === undefined || typeof isRemote !== "boolean") return undefined;
  return { open_state: openStateValue, is_remote: isRemote };
};

/** `uJe`@134997：plan 链接/注释 → 文件定位（openLink 流的 href 经 onOpenFileRef 注入 comment 形状）。 */
const parsePlanCommentFileRef = (comment: ChannelPlanComment): { filePath: string; location?: unknown } | undefined => {
  const href = (comment as { href?: unknown }).href;
  if (typeof href !== "string") return undefined;
  const target: FileLinkTarget | null = parseLinkTarget(href);
  return target ?? undefined;
};

/* ------------------------------------------------------------------ */
/* PreToolUse 前自动保存（原始 g8e@128184-128260）                       */
/* ------------------------------------------------------------------ */

const OPEN_DOCUMENT_DEADLINE_MS = 10000; // 原始符号: f8e
const SAVE_DOCUMENT_DEADLINE_MS = 120000; // 原始符号: m8e

interface AutosaveStepResult<T> {
  kind: "cancelled" | "timed-out" | "failed" | "answered";
  value?: T;
  error?: unknown;
}

/** `h8e`@128240：带 deadline 的单步竞速（aborted → cancelled；超时 → timed-out；异常 → failed）。 */
async function autosaveStep<T>(request: () => Thenable<T>, deadlineMs: number, signal: AbortSignal | undefined): Promise<AutosaveStepResult<T>> {
  if (signal?.aborted) return { kind: "cancelled" };
  try {
    const raced = await withTimeout(Promise.resolve(request()), deadlineMs, "aborted");
    return { kind: "answered", value: raced };
  } catch (error) {
    if (signal?.aborted) return { kind: "cancelled" };
    return { kind: "failed", error };
  }
}

/** `bQ`：毫秒取整。 */
function elapsedMsSince(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

/** `g8e`@128184：PreToolUse 前自动保存（deadline 10s 开文档 / 120s 保存，文案逐字）。 */
const autosaveDocument: DocumentAutosaver = async ({ uri, toolName, openDocument, log, signal }) => {
  const filePath = uri.fsPath;
  const startedAt = performance.now();
  log.log(`Checking ${filePath} for unsaved changes before the ${toolName} tool runs`); // 原始 r.debug
  const opened = await autosaveStep(() => openDocument(uri), OPEN_DOCUMENT_DEADLINE_MS, signal);
  switch (opened.kind) {
    case "cancelled":
      log.log(`Stopped waiting for the editor to open ${filePath} after ${elapsedMsSince(startedAt)} ms because the ${toolName} tool call was cancelled`);
      return;
    case "timed-out":
      log.warn(`The editor has not opened ${filePath} after ${OPEN_DOCUMENT_DEADLINE_MS / 1000} seconds, so the ${toolName} tool goes ahead with the file as it is on disk. If this keeps happening, run the "Developer: Reload Window" command.`);
      return;
    case "failed":
      log.log(`Nothing to save for ${filePath}: the editor has no text document for it (${String(opened.error)}); the ${toolName} tool runs as usual`);
      return;
    case "answered":
      break;
  }
  const document = opened.value as vscode.TextDocument;
  if (!document.isDirty) {
    log.log(`No unsaved changes in ${filePath}; the ${toolName} tool goes ahead`);
    return;
  }
  log.log(`Saving unsaved changes to ${filePath} before the ${toolName} tool runs`);
  const saved = await autosaveStep(() => document.save(), SAVE_DOCUMENT_DEADLINE_MS, signal);
  switch (saved.kind) {
    case "cancelled":
      log.log(`Stopped waiting for the editor to save ${filePath} after ${elapsedMsSince(startedAt)} ms because the ${toolName} tool call was cancelled`);
      return;
    case "timed-out":
      log.warn(`The editor is still saving ${filePath} after ${SAVE_DOCUMENT_DEADLINE_MS / 1000} seconds, so the ${toolName} tool goes ahead with the file as it is on disk; the editor may report a save conflict when its save finishes. If this keeps happening, run the "Developer: Reload Window" command.`);
      return;
    case "failed":
      log.log(`The editor did not save ${filePath} (${String(saved.error)}); the ${toolName} tool goes ahead with the file as it is on disk`);
      return;
    case "answered":
      break;
  }
  if (!saved.value) {
    log.log(`The editor did not save ${filePath}; the ${toolName} tool goes ahead with the file as it is on disk`);
    return;
  }
  log.log(`Saved ${filePath} in ${elapsedMsSince(startedAt)} ms; the ${toolName} tool goes ahead`);
};

/* ------------------------------------------------------------------ */
/* 双栏 diff 面板登记表（原始 Lte@131498）                               */
/* ------------------------------------------------------------------ */

/** `Lte`@131498：accept/register/unregister/unregisterFile 登记表（DiffPanelRegistryLike 的完整实现）。 */
class DiffPanelRegistry {
  private readonly pending = new Map<string, { handle: { accept(): void }; token: unknown }>();

  private key(executeCommandId: string, uri: string): string {
    return `${executeCommandId}\x00${uri}`;
  }

  register(executeCommandId: string, uri: string, handle: { accept(): void }, token: unknown): void {
    this.pending.set(this.key(executeCommandId, uri), { handle, token });
  }

  unregister(executeCommandId: string, uri: string, handle: { accept(): void }): void {
    const key = this.key(executeCommandId, uri);
    if (this.pending.get(key)?.handle === handle) this.pending.delete(key);
  }

  unregisterFile(uri: string): void {
    const suffix = `\x00${uri}`;
    for (const key of [...this.pending.keys()]) if (key.endsWith(suffix)) this.pending.delete(key);
  }

  accept(executeCommandId: string, uri: string, key?: string): boolean {
    const entry = this.pending.get(this.key(executeCommandId, uri));
    if (!entry || entry.token !== key) return false;
    entry.handle.accept();
    return true;
  }
}

const diffPanelRegistry = new DiffPanelRegistry();
// mn.diffPanelRegistry 静态字段由装配层赋值（channel.ts:1032 注释）
ConversationChannel.diffPanelRegistry = diffPanelRegistry;

/* ------------------------------------------------------------------ */
/* openDiffView（原始 kOe@59694-59825；restored DiffViewOpener 12 参契约） */
/* ------------------------------------------------------------------ */

/** `kS`@59651：扁平列出全部 tab。 */
function allTabs(): vscode.Tab[] {
  return vscode.window.tabGroups.all.flatMap((group) => group.tabs);
}

/** `RS`@59654：100ms 轮询直到条件成立（可带超时）。 */
function pollUntil<T>(condition: () => T | undefined, timeoutMs?: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      const value = condition();
      if (value !== undefined) {
        clearInterval(interval);
        if (timer) clearTimeout(timer);
        resolve(value);
      }
    }, 100);
    if (timeoutMs) {
      timer = setTimeout(() => {
        clearInterval(interval);
        reject(Error(`Timeout waiting after ${timeoutMs}ms`));
      }, timeoutMs);
    }
  });
}

/** `Gg`@59670：保存 modified 侧（脏文档等保存事件，2s 宽限）后关闭 tab。 */
async function closeTabSavingModified(tab: vscode.Tab | undefined, logger: { error(...parts: unknown[]): void }): Promise<void> {
  if (!tab) return;
  const input = tab.input;
  if (input instanceof vscode.TabInputTextDiff) {
    try {
      const document = await vscode.workspace.openTextDocument(input.modified);
      if (document.isDirty) {
        await new Promise<void>((resolve) => {
          const listener = vscode.workspace.onDidSaveTextDocument((saved) => {
            if (saved.uri.toString() === document.uri.toString()) {
              listener.dispose();
              resolve();
            }
          });
          setTimeout(() => {
            listener.dispose();
            resolve();
          }, 2000);
        });
        await document.save();
      }
    } catch (error) {
      logger.error("Error saving modified file:", error);
    }
  }
  try {
    await vscode.window.tabGroups.close(tab);
  } catch {
    // 关闭失败静默（原始实现空 catch）
  }
}

/** `uA`：jsdiff structuredPatch（vendor/diff 命名空间）；`f9t`@59642 的 singleHunk 形态。 */
function structuredPatchHunks(filePath: string, oldContent: string, newContent: string, singleHunk: boolean) {
  const patch = jsdiffEngine.structuredPatch(filePath, filePath, oldContent, newContent, undefined, undefined, {
    context: singleHunk ? 100000 : 3,
  });
  return patch?.hunks ?? [];
}

/** `j9`@59617：接受 diff → 编辑操作集（single 模式整体替换；normalizeLineEndings 统一 \n）。 */
function computeAcceptedEdits(filePath: string, originalText: string, editedText: string, normalizeLineEndings: boolean): Array<{ oldString: string; newString: string; replaceAll: boolean }> {
  const oldContent = normalizeLineEndings ? originalText.replaceAll("\r\n", "\n") : originalText; // `COe`@59611
  const newContent = normalizeLineEndings ? editedText.replaceAll("\r\n", "\n") : editedText;
  const hunks = structuredPatchHunks(filePath, oldContent, newContent, true);
  if (hunks.length === 0) return [];
  return [{ oldString: oldContent, newString: newContent, replaceAll: false }];
}

/** `kOe`@59694：openDiff 编辑器呈现（restored 契约 12 参；文案与控制流逐字）。 */
const restoreOpenDiffView: DiffViewOpener = async (
  output,
  leftTempFileProvider,
  rightTempFileProvider,
  executeCommandId,
  oldContent,
  newContent,
  filePath,
  acceptOrRejectDiffs,
  viewColumn,
  _registry,
  frontmost,
  pinned,
) => {
  void viewColumn;
  void _registry; // 装配层直接使用 ConversationChannel.diffPanelRegistry（= diffPanelRegistry 实例）
  const filePathText = typeof filePath === "string" && filePath !== "" ? filePath : "untitled";
  const baseName = filePathText.split("/").pop() || filePathText;
  const title = `✻ [Gode Code] ${baseName}`;
  output.info("diff from", filePathText, "to", filePathText, "as", title);

  const leftProvider = leftTempFileProvider as unknown as TempFileProviderLike;
  const rightProvider = rightTempFileProvider as unknown as TempFileProviderLike;

  // 左侧：磁盘脏文档用内存 FS 快照，读不到则建空临时文件（原始 59703-59711）
  let leftUri = vscode.Uri.file(filePathText);
  let originalText = typeof oldContent === "string" ? oldContent : "";
  try {
    const document = await vscode.workspace.openTextDocument(leftUri);
    if (document.isDirty) {
      originalText = fsSync.readFileSync(filePathText, "utf8");
      leftUri = leftProvider.createFile(filePathText, originalText).uri;
    } else if (originalText === "") {
      originalText = document.getText();
    }
  } catch {
    output.info("leftTempFileProvider.createFile", filePathText);
    leftUri = leftProvider.createFile(filePathText, "").uri;
  }
  const editedText = typeof newContent === "string" ? newContent : "";
  const rightUri = rightProvider.uriFor(filePathText);
  const isOurDiffTab = (tab: vscode.Tab) =>
    tab.input instanceof vscode.TabInputTextDiff && tab.input.modified.toString() === rightUri.toString();

  // 先关闭同 URI 的旧 diff tab（原始 m9t@59827）
  let closedMatching = 0;
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      if (
        tab.input instanceof vscode.TabInputTextDiff &&
        tab.input.original.toString() === leftUri.toString() &&
        tab.input.modified.toString() === rightUri.toString()
      ) {
        await closeTabSavingModified(tab, output);
        closedMatching++;
      }
    }
  }
  if (closedMatching > 0) output.info(`Closed ${closedMatching} existing diff tab(s) with matching URIs`);
  if (closedMatching > 0) await new Promise((resolve) => setTimeout(resolve, 200));

  // 右侧文档编辑跟踪（500ms 内多段非撤销编辑 → 保存时用编辑前内容，原始 59720-59737）
  const disposables: vscode.Disposable[] = [];
  let previousContents = editedText;
  let latestContents = editedText;
  let heavyEdit: { time: number; contents: string } | undefined;
  disposables.push(
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.uri.toString() === rightUri.toString()) {
        previousContents = latestContents;
        latestContents = event.document.getText();
        if (
          event.contentChanges.length > 3 &&
          event.reason !== vscode.TextDocumentChangeReason.Undo &&
          event.reason !== vscode.TextDocumentChangeReason.Redo
        ) {
          heavyEdit = { time: Date.now(), contents: previousContents };
        }
      }
    }),
  );
  const savedText = new Promise<string>((resolve) => {
    disposables.push(
      vscode.workspace.onWillSaveTextDocument((event) => {
        if (event.document.uri.toString() === rightUri.toString()) {
          let text = event.document.getText();
          if (heavyEdit && Date.now() - heavyEdit.time < 500) text = heavyEdit.contents;
          resolve(text);
        }
      }),
    );
  });

  // 接受/拒绝决定（accept/reject 命令事件；活动 tab 是本 diff 才生效）
  let resolveDecision: (decision: { accepted: boolean }) => void = () => {};
  const decision = new Promise<{ accepted: boolean }>((resolve) => {
    resolveDecision = resolve;
  });
  const decisions = acceptOrRejectDiffs as unknown as vscode.Event<{ accepted: boolean; activeTab?: vscode.Tab | undefined }>;
  disposables.push(
    decisions((event) => {
      const activeTab = event.activeTab;
      if (activeTab && isOurDiffTab(activeTab)) resolveDecision({ accepted: event.accepted });
    }),
  );
  const registryKey = typeof executeCommandId === "string" ? executeCommandId : "";
  const acceptHandle = {
    accept: () => {
      output.info("diff_accepted_from_panel", title);
      resolveDecision({ accepted: true });
    },
  };
  diffPanelRegistry.unregisterFile(rightUri.toString());
  rightProvider.createFile(filePathText, editedText);
  diffPanelRegistry.register(registryKey, rightUri.toString(), acceptHandle, pinned);

  const acceptedThen = decision.then(async (decisionValue) => {
    if (!decisionValue.accepted) return undefined;
    output.info("diff_accepted", title);
    if (latestContents === editedText) return newContent;
    // `AOe`@59614：oldString 非空即统一行尾
    return computeAcceptedEdits(filePathText, originalText, latestContents, originalText !== "");
  });

  // hunk 会话注册（原始 hOe@59356；restored 以 no-op 会话桥退化，见 registerRightFileHunkSession）
  disposables.push(registerRightFileHunkSession(rightUri, originalText, output));

  try {
    await vscode.workspace.openTextDocument(rightUri);
    return await showDiffAndRace();
  } finally {
    diffPanelRegistry.unregister(registryKey, rightUri.toString(), acceptHandle);
    disposables.forEach((disposable) => disposable.dispose());
  }

  async function showDiffAndRace(): Promise<unknown> {
    const diffOptions = { preview: false, preserveFocus: true };
    const diffCommandResult = await vscode.commands.executeCommand("vscode.diff", leftUri, rightUri, title, diffOptions);
    output.info("diff result", diffCommandResult, title, leftUri, rightUri, diffOptions);
    const diffTab = await pollUntil(() => allTabs().find((tab) => isOurDiffTab(tab)), 1000);
    // 原始 l?.aborted → 立即关闭 diff tab（frontmost 在 restored 契约里是中止句柄形状）。
    // 只有中止时才关:否则 tabClosed 立刻决议,下面的 acceptedThen(等用户显式接受/拒绝)
    // 与 savedThen(等保存)整套机制被竞速甩掉成为死代码,diff 面板一闪而过无从审阅。
    const aborted = (frontmost as { aborted?: boolean } | undefined)?.aborted === true;
    const closing = aborted ? closeTabSavingModified(diffTab, output) : Promise.resolve();
    if (aborted) void closing;
    const tabClosed = pollUntil(() => (allTabs().some((tab) => isOurDiffTab(tab)) ? undefined : true)).then(() => {
      output.info("tab_closed", title);
      return undefined;
    });
    const savedThen = savedText.then((saved) =>
      computeAcceptedEdits(filePathText, originalText, saved, originalText !== ""),
    );
    const races: Array<Promise<unknown>> = [tabClosed, acceptedThen];
    if (vscode.workspace.getConfiguration("files").get("autoSave") === "off") {
      output.info("files.autoSave is off, waiting for file save");
      races.push(savedThen);
    } else {
      output.info("files.autoSave is on, need explicit accept");
    }
    return Promise.race(races)
      .then((result) => {
        output.info(
          `diff operation completed: ${result === undefined ? "rejected or its tab closed" : `accepted or saved, ${(result as string[]).length} edit(s)`}`,
        );
        return result;
      })
      .finally(() => {
        void closing;
      });
  }
};

/** hunk 会话桥：原始 hOe@59356（diff/hunkComments.registerHunkSession，会话表 hunkSessions@78
 *  已导出）—— openDiff 右栏注册 hunk 会话，装饰条/comment thread 可见于 openDiff 编辑器。 */
function registerRightFileHunkSession(rightUri: vscode.Uri, originalContents: string, logger: { info(...parts: unknown[]): void }): vscode.Disposable {
  return registerHunkSession(rightUri, originalContents, logger as unknown as Parameters<typeof registerHunkSession>[2], jsdiffEngine);
}

/* ------------------------------------------------------------------ */
/* openContentView（原始 YZe@131071-131108）                             */
/* ------------------------------------------------------------------ */

const CONTENT_VIEW_TAB_TIMEOUT_MS = 10000; // 原始符号: VZe

/** `YZe`@131071：openContent 编辑器呈现（readonly/editable 双分支，文案逐字）。 */
const restoreOpenContentView: import("./controller/channelDeps").ContentViewOpener = async (
  output,
  readOnlyTempFileProvider,
  rightTempFileProvider,
  content,
  title,
  editable,
  viewColumn,
) => {
  void viewColumn;
  const disposables: vscode.Disposable[] = [];
  const label = `${title || "Gode Code"} (${Math.random().toString(36).substring(2, 8)})`;
  const races: Array<Promise<string | undefined>> = [];
  let document: vscode.TextDocument;
  let uri: vscode.Uri;
  if (!editable) {
    const managed = (readOnlyTempFileProvider as unknown as TempFileProviderLike).createFile(`/temp/readonly/${label}`, content);
    uri = managed.uri;
    document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document, { preview: true });
  } else {
    uri = (rightTempFileProvider as unknown as TempFileProviderLike).createFile(`/temp/${label}`, content).uri;
    document = await vscode.workspace.openTextDocument(uri);
    output.info("Editable uri: ", uri.toString());
    const savedText = new Promise<string>((resolve) => {
      disposables.push(
        vscode.workspace.onWillSaveTextDocument((event) => {
          if (event.document.uri.toString() === uri.toString()) resolve(event.document.getText());
        }),
      );
    });
    if (vscode.workspace.getConfiguration("files").get("autoSave") === "off") {
      output.info("files.autoSave is off, waiting for file save");
      races.push(savedText);
    } else {
      output.info("files.autoSave is on, cannot save to exit");
    }
    await vscode.window.showTextDocument(document, { preview: false, preserveFocus: true });
  }
  const tabMatches = (tab: vscode.Tab) => tab.input instanceof vscode.TabInputText && tab.input.uri.toString() === uri.toString();
  let tab: vscode.Tab | undefined;
  try {
    tab = await pollUntil(() => allTabs().find(tabMatches), CONTENT_VIEW_TAB_TIMEOUT_MS);
  } catch (error) {
    if (editable) {
      // 抛出路径走不到下面的 .finally,监听器要在此显式回收
      disposables.forEach((disposable) => disposable.dispose());
      throw error;
    }
    output.warn(`No editor tab for "${label}" appeared in VS Code's tab list within ${CONTENT_VIEW_TAB_TIMEOUT_MS / 1000}s; the content is open and will not be closed automatically`);
  }
  const closing = closeTabSavingModified(tab, output);
  const tabClosed = pollUntil(() => (allTabs().some(tabMatches) ? undefined : true)).then(() => {
    output.info("Tab closed", label);
    return editable ? document.getText() : undefined;
  });
  races.push(tabClosed);
  return Promise.race(races)
    .finally(() => {
      disposables.forEach((disposable) => disposable.dispose());
    })
    .then((result) => {
      output.info(`Content view finished: ${result === undefined ? "no text returned" : `${result.length} characters returned (not logged)`}`);
      return result;
    })
    .finally(() => {
      void closing;
    });
};

/* ------------------------------------------------------------------ */
/* Chrome MCP 客户端（原始 p0@130929-131060 + Il@111094）                */
/* ------------------------------------------------------------------ */

/** `Il`@111094：Chrome MCP 专属错误。 */
class ChromeMcpError extends Error {}

/** `qZe`@131060：tabs_context 文本载荷解析（tabGroupId + availableTabs）。 */
function parseTabsContext(content: unknown): { tabGroupId: number; availableTabs: Array<Record<string, unknown>> } | null {
  if (!Array.isArray(content)) return null;
  for (const item of content) {
    if (!item || typeof item !== "object" || item.type !== "text" || typeof item.text !== "string") continue;
    try {
      const parsed = JSON.parse(item.text) as { tabGroupId?: unknown; availableTabs?: unknown };
      if (Array.isArray(parsed.availableTabs) && typeof parsed.tabGroupId === "number") {
        return { tabGroupId: parsed.tabGroupId, availableTabs: parsed.availableTabs as Array<Record<string, unknown>> };
      }
    } catch {
      // 非 JSON 文本跳过
    }
  }
  return null;
}

/** `bfr`@131072：首个非 XML 文本块。 */
function firstPlainText(content: unknown): string | undefined {
  if (!Array.isArray(content)) return undefined;
  const found = content.find(
    (item) => !!item && typeof item === "object" && item.type === "text" && typeof item.text === "string" && !item.text.trimStart().startsWith("<"),
  ) as { text?: string } | undefined;
  return found?.text;
}

/** `Pte`@131092：content → 文本。 */
function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (item && typeof item === "object" && "text" in item && typeof (item as { text?: unknown }).text === "string") {
          return item.text as string;
        }
        return undefined;
      })
      .join("");
  }
  return "";
}

/** `p0`@130929：Chrome in Chrome MCP 客户端（StdioClientTransport + vendor MCP Client）。 */
function createChromeMcpClient(): ChromeMcpClientLike {
  type McpToolResult = { isError?: boolean; content?: unknown };
  interface McpClientLike {
    connect(transport: unknown): Promise<void>;
    close(): Promise<void>;
    callTool(params: { name: string; arguments: Record<string, unknown> }, schema?: unknown): Promise<McpToolResult>;
  }
  let client: McpClientLike | null = null;
  let transport: { close(): Promise<void> } | null = null;
  async function connect(): Promise<boolean> {
    if (client) return true;
    try {
      const resolution = claudeBinaryResolutionForChrome();
      const command = buildCliCommand(resolution, ["--claude-in-chrome-mcp"]);
      console.info(`Chrome MCP: Connecting to server with command: ${command.command} ${command.args.join(" ")}`);
      const newTransport = new StdioClientTransport({
        command: command.command,
        args: command.args,
        env: { ...resolution.env, USER_TYPE: "external" } as Record<string, string>,
      });
      const newClient = new Client({ name: "claude-vscode-chrome-mcp-client", version: "2.1.317" }, { capabilities: {} }) as unknown as McpClientLike;
      await newClient.connect(newTransport);
      transport = newTransport;
      client = newClient;
      console.info("Chrome MCP: Successfully connected to server");
      return true;
    } catch (error) {
      console.error(`Chrome MCP: Failed to connect to server: ${error}`);
      client = null;
      transport = null;
      return false;
    }
  }
  async function disconnect(): Promise<void> {
    if (client) {
      try {
        await client.close();
        console.info("Chrome MCP: Disconnected from server");
      } catch (error) {
        console.error(`Chrome MCP: Error disconnecting: ${error}`);
      }
      client = null;
    }
    if (transport) {
      try {
        await transport.close();
      } catch {
        // 关闭失败静默（原始实现空 catch）
      }
      transport = null;
    }
  }
  async function createNewBrowserTab(): Promise<{ tabGroupId: string; tabId: number }> {
    if (!(await connect()) || !client) throw Error("Failed to connect to Chrome MCP server");
    try {
      const result = await client.callTool({ name: "tabs_context_mcp", arguments: { createIfEmpty: true } });
      if (result.isError) {
        throw new ChromeMcpError(`Failed to create new tab: ${contentText(result.content)}`);
      }
      const context = parseTabsContext(result.content);
      const available = context?.availableTabs.find((tab) => typeof tab?.tabId === "number");
      if (context && available) return { tabGroupId: String(context.tabGroupId), tabId: available.tabId as number };
      const text = firstPlainText(result.content);
      if (text !== undefined && !context) {
        const sentenceEnd = text.search(/[.!?](\s|$)/);
        throw new ChromeMcpError(sentenceEnd === -1 ? text.trim() : text.slice(0, sentenceEnd + 1).trim());
      }
      throw Error("Unexpected response format from tabs_create");
    } catch (error) {
      console.error(`Chrome MCP: Error calling tabs_create: ${error instanceof Error ? error.message : String(error)}`);
      await disconnect();
      throw error instanceof ChromeMcpError ? error : new ChromeMcpError(error instanceof Error ? error.message : String(error));
    }
  }
  async function getBrowserTabs(): Promise<Array<{ tabGroupId: string; tabId: number; title: string; url: string }>> {
    if (!(await connect()) || !client) return [];
    try {
      const result = await client.callTool({ name: "tabs_context_mcp", arguments: { createIfEmpty: false } });
      const fallback = { tabGroupId: "", tabId: 0, title: "new tab", url: "" };
      if (result.isError) {
        const text = contentText(result.content);
        if (text.includes("No tab available")) return [fallback];
        console.warn(`Chrome MCP: tabs_context returned error: ${text}`);
        return [];
      }
      const context = parseTabsContext(result.content);
      if (context) {
        const tabGroupId = String(context.tabGroupId);
        const tabs = context.availableTabs.map((tab) => ({ ...tab, tabGroupId }));
        tabs.push(fallback);
        return tabs as Array<{ tabGroupId: string; tabId: number; title: string; url: string }>;
      }
      const text = contentText(result.content);
      if (text.includes("No MCP tab groups found.")) return [fallback];
      console.warn(`Chrome MCP: tabs_context answered without a tab list: ${text}`);
      return [];
    } catch (error) {
      console.error(`Chrome MCP: Error calling tabs_context: ${error instanceof Error ? error.message : String(error)}`);
      await disconnect();
      return [];
    }
  }
  return { getBrowserTabs, createNewBrowserTab, disconnect };
}

/** Chrome MCP 的 CLI 二进制解析（原始 p0 构造第二参 `() => getClaudeBinary()`）。 */
let chromeBinaryResolver: (() => ClaudeBinaryResolution) | undefined;

function claudeBinaryResolutionForChrome(): ClaudeBinaryResolution {
  const resolver = chromeBinaryResolver;
  if (!resolver) throw Error("Claude Code binary is not configured yet");
  return resolver();
}

/* ------------------------------------------------------------------ */
/* Chrome 扩展安装探测（原始 SWe@109416 + Y9n@109352 + Z9n@109379）       */
/* ------------------------------------------------------------------ */

const CHROME_EXTENSION_ID = "fcoeoabgfenejglbffodgkkbkcdhcgfn"; // 原始符号: W9n（constants 同值）
const CHROME_BROWSER_PATHS: Record<string, { macos?: string[]; linux?: string[]; windows?: { path: string[]; useRoaming?: boolean } }> = {
  chrome: {
    macos: ["Library", "Application Support", "Google", "Chrome"],
    linux: [".config", "google-chrome"],
    windows: { path: ["Google", "Chrome", "User Data"] },
  },
  brave: {
    macos: ["Library", "Application Support", "BraveSoftware", "Brave-Browser"],
    linux: [".config", "BraveSoftware", "Brave-Browser"],
    windows: { path: ["BraveSoftware", "Brave-Browser", "User Data"] },
  },
  arc: {
    macos: ["Library", "Application Support", "Arc", "User Data"],
    linux: [],
    windows: { path: ["Arc", "User Data"] },
  },
  chromium: {
    macos: ["Library", "Application Support", "Chromium"],
    linux: [".config", "chromium"],
    windows: { path: ["Chromium", "User Data"] },
  },
  edge: {
    macos: ["Library", "Application Support", "Microsoft Edge"],
    linux: [".config", "microsoft-edge"],
    windows: { path: ["Microsoft", "Edge", "User Data"] },
  },
  vivaldi: {
    macos: ["Library", "Application Support", "Vivaldi"],
    linux: [".config", "vivaldi"],
    windows: { path: ["Vivaldi", "User Data"] },
  },
  opera: {
    macos: ["Library", "Application Support", "com.operasoftware.Opera"],
    linux: [".config", "opera"],
    windows: { path: ["Opera Software", "Opera Stable"], useRoaming: true },
  },
};

/** `Y9n`@109352：浏览器 profile 目录候选。 */
function chromeBrowserProfileDirs(): Array<{ browser: string; path: string }> {
  const home = os.homedir();
  const candidates: Array<{ browser: string; path: string }> = [];
  for (const [browser, layout] of Object.entries(CHROME_BROWSER_PATHS)) {
    if (process.platform === "win32") {
      const windows = layout.windows;
      if (windows && windows.path.length > 0) {
        const base = path.join(home, "AppData", windows.useRoaming ? "Roaming" : "Local");
        candidates.push({ browser, path: path.join(base, ...windows.path) });
      }
      continue;
    }
    const segments = process.platform === "darwin" ? layout.macos : layout.linux;
    if (segments && segments.length > 0) candidates.push({ browser, path: path.join(home, ...segments) });
  }
  return candidates;
}

/** `Z9n`@109379：逐 profile 扫描 Extensions/<id>。 */
async function findChromeExtensionInstall(): Promise<boolean> {
  const candidates = chromeBrowserProfileDirs();
  if (candidates.length === 0) {
    console.log("[Claude in Chrome] No browser paths to check");
    return false;
  }
  const extensionIds = [CHROME_EXTENSION_ID];
  for (const { browser, path: browserPath } of candidates) {
    let entries: fsSync.Dirent[] = [];
    try {
      entries = await fsPromises.readdir(browserPath, { withFileTypes: true });
    } catch (error) {
      if (errorCodeOf(error) === "ENOENT") continue;
      throw error;
    }
    const profiles = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => name === "Default" || name.startsWith("Profile "));
    if (profiles.length > 0) console.log(`[Claude in Chrome] Found ${browser} profiles: ${profiles.join(", ")}`);
    for (const profile of profiles) {
      for (const extensionId of extensionIds) {
        const extensionDir = path.join(browserPath, profile, "Extensions", extensionId);
        try {
          await fsPromises.readdir(extensionDir);
          console.log(`[Claude in Chrome] Extension ${extensionId} found in ${browser} ${profile}`);
          return true;
        } catch {
          // 继续探测下一个候选
        }
      }
    }
  }
  console.log("[Claude in Chrome] Extension not found in any browser");
  return false;
}

const isChromeExtensionInstalled = (): Promise<boolean> => findChromeExtensionInstall();

/* ------------------------------------------------------------------ */
/* 错误遥测字段（原始 iS@52706-52758）                                   */
/* ------------------------------------------------------------------ */

/** `Y5`@50243：errorClass 白名单。 */
const ERROR_CLASSES = [
  "executable_not_found",
  "executable_launch_failed",
  "spawn_failed",
  "process_error",
  "process_exited_nonzero",
  "process_killed_by_signal",
  "error_result",
  "control_request_failed",
  "initialize_timeout",
  "aborted",
  "unsupported_platform",
];
/** `UGt`@52679：信号名白名单。 */
const SIGNAL_NAMES = [
  "SIGABRT", "SIGALRM", "SIGBUS", "SIGFPE", "SIGHUP", "SIGILL", "SIGINT", "SIGKILL",
  "SIGPIPE", "SIGQUIT", "SIGSEGV", "SIGSYS", "SIGTERM", "SIGTRAP", "SIGUSR1", "SIGUSR2",
  "SIGXCPU", "SIGXFSZ",
];
/** `dzt`@50276：startup mark 白名单。 */
const STARTUP_MARKS = [
  "init_after_graceful_shutdown", "init_network_configured", "preAction_after_init",
  "preAction_after_migrations", "preAction_after_remote_settings", "action_handler_start",
  "action_before_mcp_policy_wait", "action_after_input_prompt", "action_before_setup",
  "action_after_policy_limits_cold_await", "action_after_setup", "action_commands_loaded",
  "action_mcp_configs_loaded", "action_after_plugins_init", "before_validateForceLoginOrg",
  "before_connectMcp", "after_connectMcp_claudeai", "before_print_import", "after_print_import",
  "runHeadless_entry", "after_grove_check", "before_sandbox_init", "after_sandbox_init",
  "before_loadInitialMessages", "after_loadInitialMessages", "after_modelStrings",
  "before_runHeadlessStreaming", "stdin_listen_started",
];

/** `hl/xg`@52762-52768：对象属性读取（string/integer）。 */
function stringProperty(error: unknown, key: string): string | undefined {
  const value = typeof error === "object" && error !== null && Object.hasOwn(error as object, key) ? Reflect.get(error, key) : undefined;
  return typeof value === "string" ? value : undefined;
}
function integerProperty(error: unknown, key: string): number | undefined {
  const value = typeof error === "object" && error !== null && Object.hasOwn(error as object, key) ? Reflect.get(error, key) : undefined;
  return typeof value === "number" && Number.isInteger(value) ? value : undefined;
}

/** `uxe`@52736：exitCode（非负整数）。 */
function exitCodeOf(error: unknown): number | undefined {
  const code = integerProperty(error, "exitCode");
  return code !== undefined && code >= 0 ? code : undefined;
}

/** `FGt`@52732：error_kind 归类。 */
function classifyErrorKind(error: unknown): string {
  const errorClass = stringProperty(error, "errorClass");
  const known = ERROR_CLASSES.find((candidate) => candidate === errorClass);
  if (known !== undefined) return known;
  const exitCode = exitCodeOf(error);
  if (exitCode !== undefined && exitCode > 0) return "process_exited_nonzero";
  if (stringProperty(error, "signal") !== undefined) return "process_killed_by_signal";
  if (safeErrorCode(error) !== undefined && (stringProperty(error, "syscall") ?? "").startsWith("spawn") === true) return "spawn_failed";
  return "unclassified";
}

/** `iS`@52706：错误 → 遥测字段。 */
const errorTelemetryFields = (error: unknown): Record<string, unknown> => {
  try {
    const signal = stringProperty(error, "signal");
    const kind = classifyErrorKind(error);
    const failureReason = stringProperty(error, "startupFailureReason");
    const startupHooksOpen = integerProperty(error, "startupHooksOpen");
    const startupMarkAge = integerProperty(error, "startupMarkAgeMs");
    const startupMark = kind === "initialize_timeout" ? stringProperty(error, "startupMark") : undefined;
    return {
      error_kind: kind,
      error_name: safeErrorName(error),
      error_code: safeErrorCode(error),
      exit_code: exitCodeOf(error),
      startup_hooks_open:
        kind === "initialize_timeout" && startupHooksOpen !== undefined && startupHooksOpen >= 0 ? startupHooksOpen : undefined,
      signal: signal === undefined ? undefined : SIGNAL_NAMES.find((name) => name === signal) ?? "other",
      ...(startupMark !== undefined && {
        startup_last_mark: STARTUP_MARKS.includes(startupMark) || startupMark === "none" ? startupMark : "other",
        startup_last_mark_age_ms: startupMarkAge !== undefined && startupMarkAge >= 0 ? startupMarkAge : undefined,
      }),
      ...(failureReason !== undefined && {
        startup_failure_reason:
          failureReason === "org_config_refused" || failureReason === "org_config_required_unavailable" ? failureReason : "other",
      }),
    };
  } catch {
    return { error_kind: "unclassified" };
  }
};

/* ------------------------------------------------------------------ */
/* 语音语言归一（原始 nR@892-908 + $nt/uoe 表）                          */
/* ------------------------------------------------------------------ */

const SPEECH_LANGUAGE_ALIASES: Record<string, string> = {
  english: "en",
  spanish: "es",
  "español": "es",
  espanol: "es",
  french: "fr",
  "français": "fr",
  francais: "fr",
  japanese: "ja",
  "日本語": "ja",
  german: "de",
  deutsch: "de",
  portuguese: "pt",
  "português": "pt",
  portugues: "pt",
  italian: "it",
  "italiano": "it",
  korean: "ko",
  "한국어": "ko",
  hindi: "hi",
  "हिन्दी": "hi",
  "हिंदी": "hi",
  indonesian: "id",
  "bahasa indonesia": "id",
  bahasa: "id",
  russian: "ru",
  "русский": "ru",
  polish: "pl",
  polski: "pl",
  turkish: "tr",
  "türkçe": "tr",
  turkce: "tr",
  dutch: "nl",
  nederlands: "nl",
  ukrainian: "uk",
  "українська": "uk",
  greek: "el",
  "ελληνικά": "el",
  czech: "cs",
  "čeština": "cs",
  cestina: "cs",
  danish: "da",
  dansk: "da",
  swedish: "sv",
  "svenska": "sv",
  norwegian: "no",
  norsk: "no",
};
const SPEECH_LANGUAGE_CODES = new Set([
  "en", "es", "fr", "ja", "de", "pt", "it", "ko", "hi", "id", "ru", "pl", "tr", "nl", "uk",
  "el", "cs", "da", "sv", "no",
]);

/** `nR`@892：语音语言归一（别名/前缀回退，未识别回退 en）。 */
const speechLanguageResolver = (setting: string | undefined): { code: string; fellBackFrom?: boolean } | undefined => {
  if (!setting) return { code: "en" };
  const normalized = setting.toLowerCase().trim();
  if (!normalized) return { code: "en" };
  if (SPEECH_LANGUAGE_CODES.has(normalized)) return { code: normalized };
  const alias = SPEECH_LANGUAGE_ALIASES[normalized];
  if (alias) return { code: alias };
  const prefix = normalized.split("-")[0];
  if (prefix && SPEECH_LANGUAGE_CODES.has(prefix)) return { code: prefix };
  // 原始 nR@908：fellBackFrom 携带原始 setting 串；restored 契约声明为 boolean（未消费），保留原值经断言透传
  return { code: "en", fellBackFrom: setting as unknown as boolean };
};

/* ------------------------------------------------------------------ */
/* IDE 身份（原始 net@137971 + p8e@128177 + d8e/Ssr）                    */
/* ------------------------------------------------------------------ */

/** `d8e`@128178：appName 归一（白名单原样，否则 "nonconforming"）。 */
function normalizeIdeAppName(appName: string): string {
  return /^[A-Za-z0-9][A-Za-z0-9 ._+()-]{0,63}$/.test(appName) ? appName : "nonconforming";
}

/** `Ssr`@128181：版本规整（x.y.z[-insider|next|-other]）。 */
function normalizeIdeVersion(version: string): string {
  const match = /^(\d{1,8})\.(\d{1,8})\.(\d{1,8})(?:-([\s\S]*))?$/.exec(version);
  if (!match) return "other";
  const base = `${Number(match[1])}.${Number(match[2])}.${Number(match[3])}`;
  if (match[4] === undefined) return base;
  const channel = ["insider", "next"].find((name) => name === match[4]);
  return channel === undefined ? `${base}-other` : `${base}-${channel}`;
}

const getIdeIdentity = (): { appName: string; version: string } | undefined => ({
  appName: normalizeIdeAppName(vscode.env.appName),
  version: normalizeIdeVersion(vscode.version),
});

/* ------------------------------------------------------------------ */
/* Python beside-start（原始 SJe@135113-135131；OJe=prepareForLaunch）    */
/* ------------------------------------------------------------------ */

/** `SJe`@135113：等待查找完成/放弃，竞速启动（必要时重启）。 */
async function startAfterReady(options: {
  baseEnv: NodeJS.ProcessEnv;
  lookup: Promise<NodeJS.ProcessEnv>;
  abandoned: Promise<void> | undefined;
  start: (env: NodeJS.ProcessEnv, gate: () => Promise<boolean>) => Promise<import("./controller/channelDeps").SdkQuerySession>;
  retire: (session: import("./controller/channelDeps").SdkQuerySession) => Promise<void>;
}): Promise<{ process: import("./controller/channelDeps").SdkQuerySession; afterReadyMs: number; restarted: boolean }> {
  const { baseEnv, lookup, abandoned, start, retire } = options;
  lookup.catch(() => {});
  let abandonedResolved = false;
  abandoned?.then(() => {
    abandonedResolved = true;
  });
  let releaseGate: (value: boolean) => void = () => {};
  const gate = new Promise<boolean>((resolve) => {
    releaseGate = resolve;
  });
  const firstProcess = await start(baseEnv, () => gate);
  const startedAt = performance.now();
  let outcome: NodeJS.ProcessEnv | void;
  try {
    outcome = await Promise.race([abandoned, lookup]);
  } catch (error) {
    releaseGate(false);
    await retire(firstProcess);
    throw error;
  }
  const afterReadyMs = performance.now() - startedAt;
  if (outcome === undefined || outcome === baseEnv) {
    releaseGate(outcome !== undefined);
    return { process: firstProcess, afterReadyMs, restarted: false };
  }
  releaseGate(false);
  await retire(firstProcess);
  const restarted = await start(outcome, () => Promise.resolve(!abandonedResolved));
  return { process: restarted, afterReadyMs, restarted: true };
}

/* ------------------------------------------------------------------ */
/* 证书信任检查（原始 oS/PD/OD/ID@52309-52444；CA 本体在 caTrustStore）   */
/* ------------------------------------------------------------------ */

/** `QCe`@52305：settings env 是否可覆盖（CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST 未设/为真值）。 */
function settingsEnvOverrideAllowed(): boolean {
  const flag = process.env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST;
  return !flag || isTruthyEnv(flag);
}

/** `oS`@52309：env/settings 双源判定。 */
function resolveCertSetting(envValue: string | undefined, settingsValue: string | undefined): { value: string | undefined; source: "environment" | "settings" } | undefined {
  const fromEnv = envValue?.trim();
  if (fromEnv) return { value: fromEnv, source: "environment" };
  const fromSettings = settingsEnvOverrideAllowed() ? settingsValue?.trim() : undefined;
  if (fromSettings) return { value: fromSettings, source: "settings" };
  return undefined;
}

/** `OD`@52315：CLAUDE_CODE_CERT_STORE 值 → stores/unrecognized。 */
function parseCertStores(raw: string | undefined): { stores: string[]; unrecognized: string[] } {
  const stores: string[] = [];
  const unrecognized: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    const choice = part.trim().toLowerCase();
    if (choice === "bundled" || choice === "system") {
      if (!stores.includes(choice)) stores.push(choice);
    } else if (choice) {
      unrecognized.push(part.trim());
    }
  }
  return { stores: stores.length > 0 ? stores : ["bundled", "system"], unrecognized };
}

const MAX_CA_FILE_MIB = 8; // 原始符号: VCe

/** `kGt`@52431：NODE_EXTRA_CA_CERTS 文件读取（绝对路径/常规文件/大小/PEM 校验）。 */
async function readCaFile(entry: { value: string; source: "environment" | "settings" }): Promise<{ error?: string; content?: string }> {
  if (!path.isAbsolute(entry.value)) return { error: "it is not an absolute path (~ is not expanded)" };
  let handle: fsSync.promises.FileHandle | undefined;
  try {
    handle = await fsPromises.open(entry.value, fsSync.constants.O_RDONLY);
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) return { error: "it is a folder or special file, not a regular file" };
      if (stat.size > MAX_CA_FILE_MIB * 1024 * 1024) return { error: `it is larger than ${String(MAX_CA_FILE_MIB)} MiB` };
      const content = await handle.readFile("utf8");
      if (!content.includes("-----BEGIN CERTIFICATE-----")) {
        return { error: "it holds no PEM certificate (no -----BEGIN CERTIFICATE----- line)" };
      }
      return { content };
    } finally {
      await handle.close();
    }
  } catch (error) {
    const code = errorCodeOf(error);
    return {
      error:
        code === "ENOENT"
          ? "the file does not exist"
          : code === "EACCES" || code === "EPERM"
            ? "permission denied"
            : code === "EISDIR"
              ? "it is a folder or special file, not a regular file"
              : code === undefined
                ? String(error)
                : `it could not be read (${code})`,
    };
  }
}

interface CaListMemo {
  bundled: readonly string[];
  listed: string[] | undefined;
  current: number;
  fileText: string | undefined;
  certificates: string[];
}

let caListMemo: CaListMemo | undefined;
/** 原始 R3/TGt@52319-52329：tls.getCACertificates("system") 带缓存（旧运行时无此 API → null）。 */
const listSystemCertificates = (() => {
  const getCACertificates = (tls as Omit<typeof tls, "getCACertificates"> & { getCACertificates?: (type?: "default" | "system" | "bundled" | "extra") => string[] })
    .getCACertificates;
  if (typeof getCACertificates !== "function") return null;
  const cache = new WeakMap<typeof getCACertificates, string[]>();
  return () => {
    let listed = cache.get(getCACertificates);
    if (listed === undefined) {
      listed = getCACertificates("system");
      cache.set(getCACertificates, listed);
    }
    return listed;
  };
})();

/** `PD`@52338-52430：合并 CLAUDE_CODE_CERT_STORE 与 NODE_EXTRA_CA_CERTS。 */
async function assembleCertificates(options: {
  stores: string[];
  file: { value: string | undefined; source: "environment" | "settings" } | undefined;
}): Promise<{
  certificates: string[];
  stores: string[];
  description: string;
  systemStoreLeftOut: "cannot list" | "nothing current" | undefined;
  expiredSystemCertificates: number;
  file: { path: string; included: boolean; error?: string | undefined } | undefined;
}> {
  const { stores, file } = options;
  const listSystem = listSystemCertificates;
  const includedStores: string[] = [];
  let bundledRoots: readonly string[] = [];
  let listed: string[] | undefined;
  let systemLeftOut: "cannot list" | "nothing current" | undefined;
  let expiredCount = 0;
  let current: string[] = [];
  if (stores.includes("bundled")) {
    includedStores.push("bundled");
    bundledRoots = tls.rootCertificates;
  }
  if (stores.includes("system")) {
    try {
      listed = listSystem ? listSystem() : undefined;
    } catch {
      listed = undefined;
    }
    if (listed === undefined) {
      systemLeftOut = "cannot list";
    } else {
      // `gD`@51460：剔除过期证书（caTrustStore.dropExpiredCertificates）
      const currentCerts = dropExpiredCertificates(listed);
      expiredCount = listed.length - currentCerts.length;
      if (currentCerts.length === 0) systemLeftOut = "nothing current";
      else {
        includedStores.push("system");
        current = currentCerts;
      }
    }
  }
  if (includedStores.length === 0) {
    includedStores.push("bundled");
    bundledRoots = tls.rootCertificates;
  }
  let fileContent: string | undefined;
  let fileReport: { path: string; included: boolean; error?: string | undefined } | undefined;
  if (file && file.value !== undefined) {
    const read = await readCaFile({ value: file.value, source: file.source });
    if (read.error === undefined) {
      fileContent = read.content;
      fileReport = { path: file.value, included: true };
    } else {
      fileReport = { path: file.value, included: false, error: read.error };
    }
  }
  if (
    caListMemo?.bundled !== bundledRoots ||
    caListMemo?.listed !== listed ||
    caListMemo?.current !== current.length ||
    caListMemo?.fileText !== fileContent
  ) {
    caListMemo = {
      bundled: bundledRoots,
      listed,
      current: current.length,
      fileText: fileContent,
      // `aCe`@52156：按 store 组装最终 CA 清单（caTrustStore.buildRuntimeCertificateList）
      certificates: buildRuntimeCertificateList({
        runtime: bundledRoots,
        system: current,
        ...(fileContent !== undefined ? { extraCertsFile: fileContent } : {}),
      }),
    };
  }
  const certificates = caListMemo.certificates;
  return {
    certificates,
    stores: includedStores,
    description:
      includedStores.includes("bundled") && includedStores.includes("system")
        ? "VS Code's built-in root certificates and the operating system's certificate store"
        : includedStores.includes("system")
          ? "the operating system's certificate store"
          : "VS Code's built-in root certificates",
    systemStoreLeftOut: systemLeftOut,
    expiredSystemCertificates: expiredCount,
    file: fileReport,
  };
}

/** `Tx`@52431：settings/env 路径提示。 */
function certSettingHint(settingsPath: string): string {
  return settingsEnvOverrideAllowed()
    ? `either under "env" in ${settingsPath} or in the environment the editor starts with (then restart the editor)`
    : "in the environment the editor starts with (then restart the editor)";
}

/** `ID`@52392：TLS 诊断提示（文案逐字；remoteName 场景文案近似）。 */
function tlsDiagnosticHint(options: {
  code: string | undefined;
  file: { path: string; included: boolean; error?: string | undefined } | undefined;
  fileNamedIn: string;
  settingsPath: string;
}): string | undefined {
  const { code, file } = options;
  if (code === undefined || !ISSUER_UNTRUSTED_ERROR_CODES.has(code)) return undefined;
  const remoteNote = vscode.env.remoteName
    ? " This is a remote window: Claude Code runs on the remote side, so the certificate store that it reads, and the files and the environment named above, are those of the remote side, not of your local computer."
    : "";
  const fileAdvice = !file
    ? `save it as a PEM file, and set NODE_EXTRA_CA_CERTS to that file's full path, ${certSettingHint(options.settingsPath)}.`
    : file.included
      ? `and add it to ${file.path}, the PEM file named by NODE_EXTRA_CA_CERTS (set in ${options.fileNamedIn}).`
      : `and put it in a PEM file that NODE_EXTRA_CA_CERTS names. The file it names now, ${file.path} (set in ${options.fileNamedIn}), cannot be used: ${file.error}.`;
  return `One of Claude Code's own requests to Anthropic failed: the server's certificate was issued by an authority that Claude Code does not trust (${code}). The usual cause is a TLS-inspecting proxy on your organization's network. If your organization runs one, get its root certificate from whoever runs it, ${fileAdvice} If there is no such proxy, change nothing: the connection may have been intercepted.${remoteNote}`;
}

/** CertificateTrustInspectorLike 装配（原始 oS/PD/OD/ID）。 */
const certificateTrust: CertificateTrustInspectorLike = {
  resolveSetting: resolveCertSetting,
  async inspect({ certStore, caFile }) {
    const { stores, unrecognized } = parseCertStores(certStore?.value);
    const assembled = await assembleCertificates({ stores, file: caFile });
    return {
      stores: assembled.stores,
      unrecognized,
      expiredSystemCertificates: assembled.expiredSystemCertificates,
      systemStoreLeftOut: assembled.systemStoreLeftOut,
      description: assembled.description,
      certificates: assembled.certificates,
      file: assembled.file,
      certStoreResolved: certStore,
      caFileResolved: caFile,
    };
  },
  tlsDiagnosticHint,
};

/* ------------------------------------------------------------------ */
/* WebSocket 工厂（原始 qQe 注入的 vendor ws 实例）                      */
/* ------------------------------------------------------------------ */

const speechWebSocketFactory: SpeechWebSocketFactory = (url, options) =>
  new WebSocketClient(url, options as unknown as ConstructorParameters<typeof WebSocketClient>[1]);

/* ------------------------------------------------------------------ */
/* Plan 预览面板工厂（原始 V$@134827 → webview/planPreview.PlanPreviewPanel） */
/* ------------------------------------------------------------------ */

const planPreviewPanelFactory: PlanPreviewPanelFactory = (content, title, commentsEnabled, viewColumn, onComment, onOpenFileRef) =>
  PlanPreviewPanel.create({
    markdown: content,
    title,
    viewColumn,
    commentsEnabled,
    onComment: (comment: PreviewPlanComment) => onComment(comment as unknown as ChannelPlanComment),
    // 原始 V$ 的 onOpenLink(href) → uJe@134997 解析；restored 通道期望 comment 形状，
    // 装配层以 { href } 注入（parsePlanCommentFileRef 从 comment.href 还原链接语义）。
    onOpenLink: (href: string) => onOpenFileRef({ id: "", href } as ChannelPlanComment),
    markdownParser: {
      parse: (markdown: string) => markedNamespace.parse(markdown, { async: false }) as string,
    },
  });

/* ------------------------------------------------------------------ */
/* 诊断 hook / vscode MCP 工具注册                                       */
/* ------------------------------------------------------------------ */

/** `Dte`@131359：DiagnosticsHook 工厂（HookEvent 入参经形状收窄）。 */
const diagnosticsTrackerFactory = (logger: HostLogger) => {
  const hook = new DiagnosticsHook(logger as unknown as { log(message: string): void; error(message: string): void });
  return {
    captureBaseline: (input: import("./controller/channelDeps").ClaudeHookInput) =>
      hook.captureBaseline(input as never) as Promise<import("./controller/channelDeps").ClaudeHookResult>,
    findDiagnosticsProblems: (input: import("./controller/channelDeps").ClaudeHookInput) =>
      hook.findDiagnosticsProblems(input as never) as Promise<import("./controller/channelDeps").ClaudeHookResult>,
  };
};

/* ------------------------------------------------------------------ */
/* 终端依赖（原始 Dd@16105）                                             */
/* ------------------------------------------------------------------ */

const claudeTerminalDeps: ClaudeTerminalDeps = {
  getSetting: readClaudeCodeSetting,
  /** `Dd`@16105：非 win32 或带路径分隔符原样返回；否则 where.exe 解析（失败回原名）。 */
  resolveClaudeExecutable: (name, preferRealPath) => {
    if (process.platform !== "win32" || name.includes("/") || name.includes("\\")) return name;
    return resolveWindowsProgram(name, preferRealPath) ?? name;
  },
};

/* ------------------------------------------------------------------ */
/* SDK query 启动器（原始 uWe@109081）                                   */
/* ------------------------------------------------------------------ */

/**
 * `uWe`@109081：warm-query 启动链已由 sdk-glue/sdkQueryFactory.ts 还原
 * （jZ/zZ/F9n → ProcessTransport + Query + InitDeadlineClock 组装）。
 * 扩展调用形态 `uWe({ options })`（bundle 136571）不传 initializeTimeoutMs，
 * 用原缺省 60s（INIT_LIMIT_MS）。
 */
const sdkQueryLauncher: import("./controller/channelDeps").SdkQueryLauncher = ({ options }) =>
  launchWarmSdkQuery({ options: options as SdkQueryOptions }) as unknown as Promise<
    import("./controller/channelDeps").SdkQuery & Partial<import("./controller/channelDeps").SdkStartTimedOut>
  >;

/* ------------------------------------------------------------------ */
/* collaborators（mn 第 23 参）总装                                       */
/* ------------------------------------------------------------------ */

function collaborators(context: vscode.ExtensionContext): ConversationChannelCollaborators {
  globalActivationContext = context;
  return {
    /** 原始: mn 构造 super 调用的 `new gl(Vl(o), jo(), Bt("disableLoginPrompt"), thirdParty)` */
    authManagerFactory: (logger, env, disableLoginPrompt, readsAsThirdParty) =>
      newAuthManager(logger, env, disableLoginPrompt ?? false, readsAsThirdParty ?? false) as unknown as import("./controller/channelDeps").AuthManagerLike,
    /** 原始: uWe@109081（sdk-glue/sdkQueryFactory.ts） */
    sdkQueryLauncher,
    /** 原始: OJe@135257 / SJe@135113（beside-start） */
    pythonBesideStart: {
      environmentForLaunch: (baseEnv, warn) => {
        const contextArg = globalActivationContext;
        if (!contextArg) throw Error("Claude Code wiring: activation context is not configured yet");
        const assessment = prepareForLaunch({ context: contextArg, logger: { warn } }, baseEnv as Record<string, string>, warn);
        return {
          waited: assessment.waited.then(({ env, marks }) => ({ env: env as NodeJS.ProcessEnv, marks: marks as Record<string, number> })),
          skipRule: assessment.skipRule,
          worthStartingBeside: assessment.worthStartingBeside,
        };
      },
      startAfterReady,
    },
    /** 原始: jRe/HRe@58384（git/additionalDirectories.ts；原版第三参即同模块 HRe，本模块内部自带） */
    resolveAdditionalDirectories: (workspaceFolders, cwd) => resolveAdditionalDirectories(workspaceFolders, cwd),
    /** 原始: Dte@131359 */
    diagnosticsTrackerFactory,
    /** 原始: V$@134827 */
    planPreviewPanelFactory,
    /** 原始: p0@130929 */
    chromeMcpClientFactory: (_output, binary) => {
      chromeBinaryResolver = binary;
      return createChromeMcpClient();
    },
    /** 原始: NJe/qte（@-mention 搜索） */
    atMentionSearch,
    /** 原始: oC@45779（宽校验:允许 remote: 前缀;守卫用法 new_conversation_tab/open_in_editor@extension.js 3265945/3266313。isSessionId=iC@45782 为窄校验,teleport 持久化专用,勿绑此处） */
    sessionIdValidator: isSessionKey,
    /** 原始: tet（cn(sessionId) !== null；restored 以 QG 形状等价） */
    sessionKeyValidator: isSessionKey,
    /** 原始: ade@45798 */
    parseSessionStateUpdate,
    /** 原始: sde@45785 */
    parsePanelHostSessionUpdate,
    /** 原始: u8e@122514 */
    parseSessionUsage,
    /** 原始: uJe@134997（openLink href → 文件定位） */
    parsePlanCommentFileRef,
    /** 原始: g8e@128184 */
    autosaveDocument,
    /** 原始: k9/R9/YRe/QQe@137109-137117 + 58477-58647（git/worktreeService.WorktreeService） */
    worktreeService: new WorktreeService(),
    /** 原始: PD/oS/OD/ID@52309-52444 */
    certificateTrust,
    /** 原始: Bx@53340（audio-capture.node 加载器） */
    audioCaptureLoader: loadAudioCaptureBackend,
    /** 原始: qQe 注入的 vendor ws 实例 */
    speechWebSocketFactory,
    /** 原始: kOe@59694 */
    openDiffView: restoreOpenDiffView,
    /** 原始: YZe@131071 */
    openContentView: restoreOpenContentView,
    /** 原始: net@137971 + p8e@128177 */
    getIdeIdentity,
    /** 原始: Qn.readNewestMessageTime（storage/transcriptStore.TranscriptStore.readNewestMessageTime） */
    readNewestMessageTime: (cwd, sessionId, resolvedCwd) => TranscriptStore.readNewestMessageTime(cwd, sessionId, resolvedCwd),
    /** 原始: Vqe@122379（state/reviewUpsellStats 权威快照；埋点 Yqe/Zqe/Xqe 已接 cliBridgeManager 三处） */
    getReviewUpsellStats: () => getReviewUpsellStats(),
    /** 原始: SWe@109416（Chrome 扩展 native messaging 探测） */
    isChromeExtensionInstalled,
    /** 原始: lXe@131481（getDiagnostics 工具，经 ide/tools.registerDiagnosticsTool） */
    vscodeMcpToolRegistrar: (server) => {
      registerDiagnosticsTool(server as never, (args) => getDiagnostics(args));
    },
    /** 原始: nR@892（语音语言归一） */
    speechLanguageResolver,
    /** 原始: iS@52706（错误 → 遥测字段） */
    errorTelemetryFields,
    /** 原始: cxe@52623 的 axios POST（缺省 mn 用 fetch 直发 → 留 undefined） */
    postDirectTelemetryJson: undefined,
  };
}

/* ------------------------------------------------------------------ */
/* createPanelController（原始 are 构造 12 参）                          */
/* ------------------------------------------------------------------ */

function createPanelController(args: PanelControllerArgs): PanelControllerLike {
  const state = extensionStates.get(args.extensionState);
  if (!state) {
    throw new Error("Claude Code wiring: createPanelController called before createExtensionState");
  }
  const settings = hostConversationSettings(state, args.context);
  // types.ts TempFileProvider 为旧形状声明；实际实例是 InMemoryFileSystemProvider（createFile/uriFor）。
  const asLegacyTempFileProvider = (provider: unknown) => provider as unknown as TempFileProvider;
  return new PanelController(
    args.extensionUri,
    args.context,
    args.output,
    settings,
    asLegacyTempFileProvider(args.leftTempFileProvider),
    asLegacyTempFileProvider(args.rightTempFileProvider),
    asLegacyTempFileProvider(args.readOnlyTempFileProvider),
    args.acceptOrRejectDiffs,
    args.selectionChanged,
    args.documentClosed,
    args.getLatestSelection,
    panelControllerDeps(args.context, settings),
  ) as unknown as PanelControllerLike;
}

/* ------------------------------------------------------------------ */
/* createActivationDeps（activate 依赖总装入口）                          */
/* ------------------------------------------------------------------ */

/**
 * 装配 ActivationDeps（bootstrap 在 activate 前调用 configureActivationDeps(createActivationDeps(context))）。
 */
export function createActivationDeps(context: vscode.ExtensionContext): ActivationDeps {
  globalActivationContext = context;
  globalStoragePath = context.globalStorageUri.fsPath;
  const getSetting = readClaudeCodeSetting;
  return {
    /** 原始符号: Bt@56734 */
    getSetting,
    /** 原始符号: I6@56368 */
    createExtensionState: (ctx) => {
      const state = new ExtensionState(ctx, extensionStateDeps());
      const facade: ExtensionStateLike = {
        migrateAllSettings: () => state.migrateAllSettings(),
        // eyr 以 { dispose: n.startBookmarkSweeps() } 挂订阅——facade 返回 void 闭包
        startBookmarkSweeps: () => {
          const disposable = state.startBookmarkSweeps();
          return () => disposable.dispose();
        },
        getPreferredLocation: () => state.getPreferredLocation(),
        setPreferredLocation: (location) => state.setPreferredLocation(location),
        getFocusView: () => state.getFocusView(),
        setFocusView: (value) => state.setFocusView(value),
      };
      extensionStates.set(facade, state);
      return facade;
    },
    /** 原始符号: are@139119 */
    createPanelController,
    /** 原始符号: oy@141055 —— InMemoryFileSystemProvider（_claude_vscode_fs_left/right） */
    createDiffTempFileProvider: (scheme) => new InMemoryFileSystemProvider(scheme),
    /** 原始符号: ure@141131 —— ReadonlyContentProvider（_claude_vscode_fs_readonly） */
    createReadonlyContentProvider: (scheme) => new ReadonlyContentProvider(scheme),
    /** 原始符号: Lv@132144 —— memoized gitignore 判定 */
    isUriIgnored: createIsUriIgnored(getSetting),
    /** 原始符号: vOe@59499 —— jsdiff 引擎注入 */
    registerHunkCommands: (subscriptions) => registerHunkCommands(subscriptions, jsdiffEngine),
    /** 原始符号: wOe@59522 —— jsdiff 引擎注入 */
    registerHunkCommentController: (subscriptions) => registerHunkCommentController(subscriptions, jsdiffEngine),
    /** 原始符号: PJe@135273 */
    watchPythonEnvironment: (ctx) => watchPythonEnvironment({ context: ctx, logger: { warn: (...parts) => console.warn(...parts) } }),
    /** 原始符号: CXe@132150 */
    trackLastActiveTextEditorColumn,
    /** 原始符号: PAe@53338 */
    configureAudioCapturePath,
    /** 原始符号: gl/Vl/jo —— AuthManager 工厂（logout 兜底） */
    createAuthManager: (output) =>
      newAuthManager(
        adaptLogger(output),
        buildSubprocessEnv(),
        readClaudeCodeSetting<boolean>("disableLoginPrompt") ?? false,
        readThirdPartyVerdict(context),
      ),
    /** 原始符号: iC@45782 */
    isSessionId,
    /** 原始符号: oC@45779 */
    isSessionKey,
    /** 原始符号: aet/Bne/uet/oxe */
    activationTelemetry: activationTelemetry(context),
    /** 原始符号: Dd@16105 + Bt */
    terminal: claudeTerminalDeps,
    /** 原始符号: Jtt/Qtt/oy */
    ideMcpServer: ideMcpServerDeps(context),
  };
}
