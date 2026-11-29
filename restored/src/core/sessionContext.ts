/**
 * sessionContext —— host 状态袋组装 + 会话上下文工厂 + 会话单例（核心聚合点）。
 *
 * 来源（bundle.pretty.js，只读还原）：
 *   - [242-256]    系统时钟              W0 → SessionClock（sw 模块级 iw 单例见省略清单）
 *   - [212-232]    默认工作目录          VB → defaultWorkingDirectory（KB/Ent 归一并入；
 *                  ow 模块的 jre 捕获 → INITIAL_CWD，vnt 省略）
 *   - [331-334]    darwin NFC 归一化     pr → normalizePathDarwin（KB@205 同体，共用本实现）
 *   - [844-852]    env 真值判定          xt → envTruthy
 *   - [995-1010]   命名空间会话 ID       f2 → namespaceSessionName（znt 命名空间常量）
 *   - [1012-1026]  远程会话 ID/子会话判定 foe/Gnt → remoteSessionId/isChildCliSession
 *   - [1027-1029]  嵌套会话 ID           moe → nestedSessionId
 *   - [3484-3486]  根会话工厂            qoe → rootSessionContext
 *   - [3486-3494]  项目覆写归一化        iR → normalizeProjectOverride
 *   - [3495-3602]  会话上下文工厂        Voe → buildSessionContext（字段清单完整还原；
 *                  28 个槽位类属其他 Phase-1 批次 → SessionSlotFactories 注入 + TODO(接线)）
 *   - [5244-5255]  后台家务一次性认领    cH → BackgroundHousekeeping
 *   - [5256-5285]  host 状态袋           uH → HostState（13 槽位）
 *   - [5286-5302]  host 状态袋工厂       aie → createHostState（lie 模块）
 *   - [5309-5311]  根会话构造            irt → createRootSessionContext
 *   - [5313-5358]  会话访问器族          Hn/Zl/Ns/pH/_y/xh/Ah/die/pie/jn/fie/Th/mie/hie
 *   - [5365-5381]  Zt 模块装配           rootSession 单例 + 错误报告/diskless 后端接线 +
 *                  per-host 信号记忆体 LEr/NEr/MEr/UEr（Zc）与 FEr（lt）
 *
 * 原始压缩符号 → 新命名对照：
 *   W0   → SessionClock          VB   → defaultWorkingDirectory   jre  → INITIAL_CWD
 *   pr   → normalizePathDarwin   xt   → envTruthy                 znt  → NESTED_SESSION_NAMESPACE
 *   f2   → namespaceSessionName  foe  → remoteSessionId           Gnt  → isChildCliSession
 *   moe  → nestedSessionId       vd   → node:crypto               qoe  → rootSessionContext
 *   iR   → normalizeProjectOverride                   Voe  → buildSessionContext
 *   cH   → BackgroundHousekeeping                     uH   → HostState（构造参数 → HostStateSpec）
 *   aie  → createHostState       lie  → （host 状态袋装配模块）
 *   irt  → createRootSessionContext                   dH   → rootSession（模块内单例）
 *   Hn   → getSessionContext     Zl   → currentSessionContext     Ns   → hostStateOf
 *   uie  → sessionContextOverride（可变钩子 → setSessionContextOverride）
 *   pH   → overridableLaunchContext                   _y   → sessionId
 *   xh   → sessionOriginalCwd    Ah   → sessionOriginalCwdOrNull  die  → sessionCwd
 *   pie  → waitForUserScrollIdle jn   → isDisklessSession         fie  → currentSessionDiskless
 *   Th   → isDisklessProcess     mie  → surfaceCaps               hie  → isRemoteWorkspace
 *   S2   → SessionObserversSlot  K2   → SessionAutonomousLoopPreambleSlot   U2 → SessionPrecomputeSlot
 *   q2   → SessionBtwHistorySlot j2   → SessionCcrRecapSlot       v2   → SessionConversationLatchesSlot
 *   C2   → SessionCostLedgerSlot F2   → SessionEngineStoreSlot    x2   → SessionUsageCreditsOnlyModelConsentSlotsSlot
 *   A2   → SessionHookRegistrySlot $2 → SessionIdentitySlot       T2   → SessionInvokedSkillsSlot
 *   k2   → SessionMcpSessionWiringSlot R2 → SessionModelSelectionSlot O2 → SessionPromptAssemblySlot
 *   G2   → SessionPromptSuggestionSlot V2 → SessionPendingHintSlot  z2   → SessionPluginsSyncSlot
 *   P2   → SessionRequestJournalSlot I2 → SessionSessionCronSlot  D2   → SessionFlagsSlot
 *   W2   → SessionRefsGateSlot   L2   → SessionScratchSlot        N2   → SurfaceCapabilitiesSlot
 *   M2   → UserPresenceSlot      H2   → SessionWorkflowUsageConsentSlot B2 → SessionOutsideReadPromptSlot
 *   Z2   → SessionWritePermissionStashSlot
 *   LEr/NEr/MEr/UEr → hostSignalMemoA/B/C/D（Zc per-host 信号）；FEr → sessionSignalMemo（lt per-object 信号）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - fork 重复标识错误消息 "A withProject fork cannot re-identify the session — update the root session instead"
 *   - 远程工作区判定 caps().workspace === "remote"
 *   - 环境变量：CLAUDE_CODE_REMOTE_SESSION_ID / CLAUDE_CODE_CHILD_SESSION /
 *     CLAUDE_CODE_DISABLE_NESTED_SESSION_ID；"--sdk-url"、argv "mcp serve" 检测
 *   - 命名空间 UUID "3ab19d7e-9f35-45c2-926e-75e271cc60b3"（sha1 v5 形状，version 半字节 0x50）
 */

import * as crypto from "crypto";
import * as fs from "fs";

import { AccountCreditLatches, ApiCapabilityLatches, CredentialSlots, McpProcessWiring, Proactivity } from "./apiCapabilityLatches";
import { Diagnostics, ExtensionsConfig, FlagSettingsSource, ModelStringsCache } from "./flagSettingsSource";
import { builtReporterMemo, LaunchOptions, setDisklessBackend } from "./launchOptions";
import {
  createSignal,
  errorReporterBagMemo,
  HostKeyedMemo,
  NoWorkingDirError,
  PerObjectMemo,
  projectOf,
  setNoProjectErrorReporter,
  type ProjectPaths,
  type Signal,
} from "./noWorkingDirError";
import { TelemetryHandles } from "./telemetryHandles";

// ============================================================================
// 时钟（W0@242-256）
// ============================================================================

/** 定时器选项（`W0.setTimeout` 第三参，目前仅 unref）。 */
export interface SessionTimeoutOptions {
  unref?: boolean;
}

/**
 * `W0`（@242-256）：进程时钟。
 */
export class SessionClock {
  now(): number {
    return Date.now();
  }

  monotonicNow(): number {
    return performance.now();
  }

  setTimeout(callback: () => void, ms: number, options?: SessionTimeoutOptions): () => void {
    const handle = setTimeout(callback, ms);
    if (options?.unref) handle.unref();
    return () => clearTimeout(handle);
  }
}

// ============================================================================
// 默认工作目录（VB@212-232；pr@331-334；KB@205-208；Ent@218-222）
// ============================================================================

/**
 * `pr`/`KB`（@331-334 与 @205-208 同体）：darwin 上 NFC 归一化，其余平台原样。
 */
export function normalizePathDarwin(path: string): string {
  return process.platform === "darwin" ? path.normalize("NFC") : path;
}

/** `Ent`（@218-222）：linux 或根目录原样返回，否则 realpathSync。 */
function realpathNormalized(path: string): string {
  if (process.platform === "linux" || path === "/") return path;
  return fs.realpathSync(path);
}

/**
 * `VB`（@212-232）：启动时的默认工作目录（realpath + NFC；任何失败退回空串）。
 */
export function defaultWorkingDirectory(): string {
  let cwd = "";
  if (typeof process !== "undefined" && typeof process.cwd === "function" && typeof fs.realpathSync === "function") {
    try {
      const raw = process.cwd();
      try {
        cwd = normalizePathDarwin(realpathNormalized(raw));
      } catch {
        cwd = normalizePathDarwin(raw);
      }
    } catch {}
  }
  return cwd;
}

/** `jre`（ow 模块@269）：模块装载时捕获的默认工作目录。 */
const INITIAL_CWD = defaultWorkingDirectory();

// ============================================================================
// 嵌套/远程会话 ID（xt@844；f2@995；foe@1012；Gnt@1016；moe@1027）
// ============================================================================

/** env 真值判定（`xt`@844-852）。 */
function envTruthy(value: string | boolean | undefined): boolean {
  if (!value) return false;
  if (typeof value === "boolean") return value;
  const normalized = String(value).toLowerCase().trim();
  return ["1", "true", "yes", "on"].includes(normalized);
}

/** `znt`（@1030）：远程会话 ID 的命名空间 UUID。 */
export const NESTED_SESSION_NAMESPACE = "3ab19d7e-9f35-45c2-926e-75e271cc60b3";

/**
 * `f2`（@995-1010）：sha1(命名空间 || 名称) 的 UUID v5 形状
 * （原始代码为十进制 `| 80`（0x50，v5）与 `| 128`（0x80，variant））。
 */
export function namespaceSessionName(name: string, namespace: string): string {
  const namespaceBytes = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const digest = crypto.createHash("sha1").update(namespaceBytes).update(Buffer.from(name, "utf8")).digest();
  digest[6] = (digest[6] & 15) | 80;
  digest[8] = (digest[8] & 63) | 128;
  const hex = digest.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** `foe`（@1012-1015）：CLAUDE_CODE_REMOTE_SESSION_ID → 命名空间化会话 ID。 */
export function remoteSessionId(): string | null {
  const raw = process.env.CLAUDE_CODE_REMOTE_SESSION_ID?.trim();
  return raw ? namespaceSessionName(raw, NESTED_SESSION_NAMESPACE) : null;
}

/** `Gnt`（@1016-1026）：子 CLI 会话判定（env + argv 的 --sdk-url / mcp serve 检查）。 */
export function isChildCliSession(): boolean {
  if (!envTruthy(process.env.CLAUDE_CODE_CHILD_SESSION) || remoteSessionId() === null) return false;
  const argv = process.argv ?? [];
  const separatorIndex = argv.indexOf("--");
  const preSeparator = argv.slice(0, separatorIndex === -1 ? undefined : separatorIndex);
  const hasExplicitSdkUrl = preSeparator.some((arg, index) =>
    arg === "--sdk-url" ? Boolean(argv[index + 1]) : arg.startsWith("--sdk-url=") && arg !== "--sdk-url=",
  );
  return !hasExplicitSdkUrl && !(argv[2] === "mcp" && argv[3] === "serve");
}

/** `moe`（@1027-1029）：子会话（未带 sdk-url）返回 null，否则用远程会话 ID。 */
export function nestedSessionId(): string | null {
  return isChildCliSession() && !envTruthy(process.env.CLAUDE_CODE_DISABLE_NESTED_SESSION_ID)
    ? null
    : remoteSessionId();
}

// ============================================================================
// 会话槽位（其他 Phase-1 批次的类 → 本地接口 + 工厂注入）
// ============================================================================

/** 品牌槽位基形：跨批次槽位类以品牌对象占位，接线时由原批次工厂替换。 */
// TODO(接线): 各槽位类的完整实现见其原始行号（对照表见文件头）。
export interface SessionSlotBrand<Brand extends string> {
  readonly __slotBrand: Brand;
}

/** `S2`@1526 —— MCP spawner 配对状态。 */
export interface SessionObserversSlot extends SessionSlotBrand<"S2.observers"> {}
/** `K2`@3273 —— 自主循环前言投递状态。 */
export interface SessionAutonomousLoopPreambleSlot extends SessionSlotBrand<"K2.autonomousLoopPreamble"> {}
/** `q2`@3280 —— btw 问答历史。 */
export interface SessionBtwHistorySlot extends SessionSlotBrand<"q2.btwHistory"> {}
/** `j2`@3202 —— CCR recap。 */
export interface SessionCcrRecapSlot extends SessionSlotBrand<"j2.ccrRecap"> {}
/** `v2`@1590 —— 会话级对话闩。 */
export interface SessionConversationLatchesSlot extends SessionSlotBrand<"v2.conversationLatches"> {}
/** `C2`@1626 —— 成本台账。 */
export interface SessionCostLedgerSlot extends SessionSlotBrand<"C2.costLedger"> {}
/** `F2`@3149 —— 引擎存储。 */
export interface SessionEngineStoreSlot extends SessionSlotBrand<"F2.engineStore"> {}
/** `x2`@1886 —— usage-credits-only 模型同意槽。 */
export interface SessionUsageCreditsOnlyModelConsentSlotsSlot extends SessionSlotBrand<"x2.usageCreditsOnlyModelConsentSlots"> {}
/** `A2`@1907 —— hook 注册表。 */
export interface SessionHookRegistrySlot extends SessionSlotBrand<"A2.hookRegistry"> {}
/** `$2` —— 身份槽。 */
export interface SessionIdentitySlot extends SessionSlotBrand<"$2.identity"> {}
/** `T2`@1930 —— 已调用技能。 */
export interface SessionInvokedSkillsSlot extends SessionSlotBrand<"T2.invokedSkills"> {}
/** `k2`@1951 —— 会话级 MCP 接线。 */
export interface SessionMcpSessionWiringSlot extends SessionSlotBrand<"k2.mcpSessionWiring"> {}
/** `R2`@2027 —— 模型选择。 */
export interface SessionModelSelectionSlot extends SessionSlotBrand<"R2.modelSelection"> {}
/** `O2`@2137 —— 提示词组装。 */
export interface SessionPromptAssemblySlot extends SessionSlotBrand<"O2.promptAssembly"> {}
/** `G2`@3242 —— 提示建议。 */
export interface SessionPromptSuggestionSlot extends SessionSlotBrand<"G2.promptSuggestion"> {}
/** `V2`@3338 —— 待投递提示。 */
export interface SessionPendingHintSlot extends SessionSlotBrand<"V2.pendingHint"> {}
/** `z2`@3209 —— 插件同步。 */
export interface SessionPluginsSyncSlot extends SessionSlotBrand<"z2.pluginsSync"> {}
/** `P2`@2163 —— 请求日志。 */
export interface SessionRequestJournalSlot extends SessionSlotBrand<"P2.requestJournal"> {}
/** `I2`@2341 —— 会话 cron。 */
export interface SessionSessionCronSlot extends SessionSlotBrand<"I2.sessionCron"> {}
/** `D2`@2412 —— 会话标志。 */
export interface SessionFlagsSlot extends SessionSlotBrand<"D2.sessionFlags"> {}
/** `W2`@3257 —— 会话引用门。 */
export interface SessionRefsGateSlot extends SessionSlotBrand<"W2.sessionRefsGate"> {}
/** `L2`@2689 —— 会话暂存。 */
export interface SessionScratchSlot extends SessionSlotBrand<"L2.sessionScratch"> {}
/** `H2`@3193 —— workflow 用量同意。 */
export interface SessionWorkflowUsageConsentSlot extends SessionSlotBrand<"H2.workflowUsageConsent"> {}
/** `B2`@3174 —— 外部读取提示。 */
export interface SessionOutsideReadPromptSlot extends SessionSlotBrand<"B2.outsideReadPrompt"> {}
/** `Z2`@3371 —— 写权限暂存。 */
export interface SessionWritePermissionStashSlot extends SessionSlotBrand<"Z2.writePermissionStash"> {}
/** `U2`@3065 —— 每 agent 预计算。 */
export interface SessionPrecomputeSlot extends SessionSlotBrand<"U2.precompute"> {}

/** 表面能力快照（`N2.caps()` 的返回；workspace 字段为远端判定契约）。 */
export interface SurfaceCaps {
  workspace: string;
  // [还原省略] 其余能力字段（dialog、streaming 等）由原批次提供。
  [key: string]: unknown;
}

/** `N2`@2854 —— 表面能力（caps() 为 mie/hie 的读取面）。 */
export interface SurfaceCapabilitiesSlot {
  caps(): SurfaceCaps;
}

/** `M2`@2986 —— 用户在场状态（waitForScrollIdle 为 pie 的读取面）。 */
export interface UserPresenceSlot {
  waitForScrollIdle(): Promise<void>;
}

/** 28 个槽位的工厂集合（Voe 根会话路径逐一调用；fork 路径复用 root 的槽位）。 */
export interface SessionSlotFactories {
  observers: () => SessionObserversSlot;
  autonomousLoopPreamble: () => SessionAutonomousLoopPreambleSlot;
  precompute: () => SessionPrecomputeSlot;
  btwHistory: () => SessionBtwHistorySlot;
  ccrRecap: () => SessionCcrRecapSlot;
  conversationLatches: () => SessionConversationLatchesSlot;
  costLedger: () => SessionCostLedgerSlot;
  engineStore: () => SessionEngineStoreSlot;
  usageCreditsOnlyModelConsentSlots: () => SessionUsageCreditsOnlyModelConsentSlotsSlot;
  hookRegistry: () => SessionHookRegistrySlot;
  identity: () => SessionIdentitySlot;
  invokedSkills: () => SessionInvokedSkillsSlot;
  mcpSessionWiring: () => SessionMcpSessionWiringSlot;
  modelSelection: () => SessionModelSelectionSlot;
  promptAssembly: () => SessionPromptAssemblySlot;
  promptSuggestion: () => SessionPromptSuggestionSlot;
  pendingHint: () => SessionPendingHintSlot;
  pluginsSync: () => SessionPluginsSyncSlot;
  requestJournal: () => SessionRequestJournalSlot;
  sessionCron: () => SessionSessionCronSlot;
  sessionFlags: () => SessionFlagsSlot;
  sessionRefsGate: () => SessionRefsGateSlot;
  sessionScratch: () => SessionScratchSlot;
  surfaceCapabilities: () => SurfaceCapabilitiesSlot;
  userPresence: () => UserPresenceSlot;
  workflowUsageConsent: () => SessionWorkflowUsageConsentSlot;
  outsideReadPrompt: () => SessionOutsideReadPromptSlot;
  writePermissionStash: () => SessionWritePermissionStashSlot;
}

const unwired = (slot: string): Error =>
  new Error(`TODO(接线): 会话槽位 ${slot} 尚未接线（其他 Phase-1 批次）`);

/**
 * 默认槽位工厂：品牌占位对象；caps()/waitForScrollIdle() 被调用时抛未接线错误。
 */
export const defaultSessionSlotFactories: SessionSlotFactories = {
  observers: () => ({ __slotBrand: "S2.observers" }),
  autonomousLoopPreamble: () => ({ __slotBrand: "K2.autonomousLoopPreamble" }),
  precompute: () => ({ __slotBrand: "U2.precompute" }),
  btwHistory: () => ({ __slotBrand: "q2.btwHistory" }),
  ccrRecap: () => ({ __slotBrand: "j2.ccrRecap" }),
  conversationLatches: () => ({ __slotBrand: "v2.conversationLatches" }),
  costLedger: () => ({ __slotBrand: "C2.costLedger" }),
  engineStore: () => ({ __slotBrand: "F2.engineStore" }),
  usageCreditsOnlyModelConsentSlots: () => ({ __slotBrand: "x2.usageCreditsOnlyModelConsentSlots" }),
  hookRegistry: () => ({ __slotBrand: "A2.hookRegistry" }),
  identity: () => ({ __slotBrand: "$2.identity" }),
  invokedSkills: () => ({ __slotBrand: "T2.invokedSkills" }),
  mcpSessionWiring: () => ({ __slotBrand: "k2.mcpSessionWiring" }),
  modelSelection: () => ({ __slotBrand: "R2.modelSelection" }),
  promptAssembly: () => ({ __slotBrand: "O2.promptAssembly" }),
  promptSuggestion: () => ({ __slotBrand: "G2.promptSuggestion" }),
  pendingHint: () => ({ __slotBrand: "V2.pendingHint" }),
  pluginsSync: () => ({ __slotBrand: "z2.pluginsSync" }),
  requestJournal: () => ({ __slotBrand: "P2.requestJournal" }),
  sessionCron: () => ({ __slotBrand: "I2.sessionCron" }),
  sessionFlags: () => ({ __slotBrand: "D2.sessionFlags" }),
  sessionRefsGate: () => ({ __slotBrand: "W2.sessionRefsGate" }),
  sessionScratch: () => ({ __slotBrand: "L2.sessionScratch" }),
  surfaceCapabilities: () => ({
    caps(): SurfaceCaps {
      throw unwired("N2.surfaceCapabilities");
    },
  }),
  userPresence: () => ({
    waitForScrollIdle(): Promise<void> {
      return Promise.reject(unwired("M2.userPresence"));
    },
  }),
  workflowUsageConsent: () => ({ __slotBrand: "H2.workflowUsageConsent" }),
  outsideReadPrompt: () => ({ __slotBrand: "B2.outsideReadPrompt" }),
  writePermissionStash: () => ({ __slotBrand: "Z2.writePermissionStash" }),
};

let slotFactories: SessionSlotFactories = defaultSessionSlotFactories;

/** TODO(接线): 装配层注入真实槽位工厂（对应原 bundle 各槽位类的模块 init）。 */
export function setSessionSlotFactories(factories: SessionSlotFactories): void {
  slotFactories = factories;
}

// ============================================================================
// 会话上下文工厂（qoe@3484；iR@3486；Voe@3495-3602）
// ============================================================================

/** 项目覆写（部分三元组 + 可选隔离根）。 */
export interface SessionProjectSpec {
  originalCwd?: string;
  projectRoot?: string;
  cwd?: string;
  isolationRoot?: string;
}

/** 项目视图（`Voe` 的 `c` 对象：归一化三元组 + 当前隔离根）。 */
export interface SessionProjectView {
  readonly originalCwd: string;
  readonly projectRoot: string;
  readonly cwd: string;
  readonly isolationRoot: string | undefined;
}

/** `u.update` 的载荷。 */
export interface SessionUpdateSpec {
  id?: string;
  parentId?: string;
  project?: SessionProjectSpec | null;
}

/**
 * `iR`（@3486-3494）：项目覆写归一化。
 * 与既有三元组合并；三者全缺省 → null（无项目）；部分缺省 → 抛 NoWorkingDirError。
 */
export function normalizeProjectOverride(
  previous: ProjectPaths | null,
  override: SessionProjectSpec,
): ProjectPaths | null {
  const originalCwd = override.originalCwd ?? previous?.originalCwd;
  const projectRoot = override.projectRoot ?? previous?.projectRoot;
  const cwd = override.cwd ?? previous?.cwd;
  if (originalCwd === undefined && projectRoot === undefined && cwd === undefined) return null;
  if (originalCwd === undefined || projectRoot === undefined || cwd === undefined) throw new NoWorkingDirError();
  return {
    originalCwd: normalizePathDarwin(originalCwd),
    projectRoot: normalizePathDarwin(projectRoot),
    cwd: normalizePathDarwin(cwd),
  };
}

/**
 * `Voe` 的 spec：root（带 host/id/parentId）或 fork（引用 root 会话）。
 */
export type SessionContextSpec =
  | { kind: "root"; host: HostState; id: string; parentId?: string }
  | { kind: "fork"; root: SessionContext };

/**
 * 会话上下文（`Voe` 的 `u` 对象）：host 状态袋 + 项目视图 + 28 个槽位 + 变更订阅。
 */
export interface SessionContext {
  readonly host: HostState;
  readonly id: string;
  readonly parentId: string | undefined;
  readonly root: SessionContext;
  readonly project: SessionProjectView | null;
  readonly observers: SessionObserversSlot;
  readonly autonomousLoopPreamble: SessionAutonomousLoopPreambleSlot;
  readonly btwHistory: SessionBtwHistorySlot;
  readonly ccrRecap: SessionCcrRecapSlot;
  readonly conversationLatches: SessionConversationLatchesSlot;
  readonly costLedger: SessionCostLedgerSlot;
  readonly engineStore: SessionEngineStoreSlot;
  readonly usageCreditsOnlyModelConsentSlots: SessionUsageCreditsOnlyModelConsentSlotsSlot;
  readonly hookRegistry: SessionHookRegistrySlot;
  readonly identity: SessionIdentitySlot;
  readonly invokedSkills: SessionInvokedSkillsSlot;
  readonly mcpSessionWiring: SessionMcpSessionWiringSlot;
  readonly modelSelection: SessionModelSelectionSlot;
  readonly promptAssembly: SessionPromptAssemblySlot;
  readonly promptSuggestion: SessionPromptSuggestionSlot;
  readonly pendingHint: SessionPendingHintSlot;
  readonly pluginsSync: SessionPluginsSyncSlot;
  readonly precompute: SessionPrecomputeSlot;
  readonly requestJournal: SessionRequestJournalSlot;
  readonly sessionCron: SessionSessionCronSlot;
  readonly sessionFlags: SessionFlagsSlot;
  readonly sessionRefsGate: SessionRefsGateSlot;
  readonly sessionScratch: SessionScratchSlot;
  readonly surfaceCapabilities: SurfaceCapabilitiesSlot;
  readonly userPresence: UserPresenceSlot;
  readonly workflowUsageConsent: SessionWorkflowUsageConsentSlot;
  readonly outsideReadPrompt: SessionOutsideReadPromptSlot;
  readonly writePermissionStash: SessionWritePermissionStashSlot;
  /** 项目/id 变更信号；fork 上还会跟随 root 的 id/parentId 变更。 */
  subscribe(listener: () => void): () => void;
  setCwd(cwd: string): void;
  setIsolationRoot(isolationRoot: string): void;
  withProject(project: SessionProjectSpec): SessionContext;
  update(spec: SessionUpdateSpec): void;
}

/**
 * `Voe`（@3495-3602）：会话上下文工厂（root 新建槽位；fork 复用 root 的槽位与 host）。
 */
export function buildSessionContext(
  spec: SessionContextSpec,
  project: SessionProjectSpec | null,
  isolationRoot: string | undefined,
): SessionContext {
  let projectState = { project: project === null ? null : normalizeProjectOverride(null, project) };
  let activeIsolationRoot = isolationRoot;
  const changeSignal = createSignal();
  const observers = spec.kind === "fork" ? spec.root.observers : slotFactories.observers();
  const autonomousLoopPreamble =
    spec.kind === "fork" ? spec.root.autonomousLoopPreamble : slotFactories.autonomousLoopPreamble();
  const precompute = spec.kind === "fork" ? spec.root.precompute : slotFactories.precompute();
  const projectView: SessionProjectView = {
    get originalCwd() {
      return projectOf(projectState).originalCwd;
    },
    get projectRoot() {
      return projectOf(projectState).projectRoot;
    },
    get cwd() {
      return projectOf(projectState).cwd;
    },
    get isolationRoot() {
      return activeIsolationRoot;
    },
  };
  const session: SessionContext = {
    host: spec.kind === "fork" ? spec.root.host : spec.host,
    get id() {
      return spec.kind === "fork" ? spec.root.id : spec.id;
    },
    get parentId() {
      return spec.kind === "fork" ? spec.root.parentId : spec.parentId;
    },
    get root() {
      return spec.kind === "fork" ? spec.root : session;
    },
    get project() {
      return projectState.project === null ? null : projectView;
    },
    observers,
    autonomousLoopPreamble,
    btwHistory: spec.kind === "fork" ? spec.root.btwHistory : slotFactories.btwHistory(),
    ccrRecap: spec.kind === "fork" ? spec.root.ccrRecap : slotFactories.ccrRecap(),
    conversationLatches: spec.kind === "fork" ? spec.root.conversationLatches : slotFactories.conversationLatches(),
    costLedger: spec.kind === "fork" ? spec.root.costLedger : slotFactories.costLedger(),
    engineStore: spec.kind === "fork" ? spec.root.engineStore : slotFactories.engineStore(),
    usageCreditsOnlyModelConsentSlots:
      spec.kind === "fork"
        ? spec.root.usageCreditsOnlyModelConsentSlots
        : slotFactories.usageCreditsOnlyModelConsentSlots(),
    hookRegistry: spec.kind === "fork" ? spec.root.hookRegistry : slotFactories.hookRegistry(),
    identity: spec.kind === "fork" ? spec.root.identity : slotFactories.identity(),
    invokedSkills: spec.kind === "fork" ? spec.root.invokedSkills : slotFactories.invokedSkills(),
    mcpSessionWiring: spec.kind === "fork" ? spec.root.mcpSessionWiring : slotFactories.mcpSessionWiring(),
    modelSelection: spec.kind === "fork" ? spec.root.modelSelection : slotFactories.modelSelection(),
    promptAssembly: spec.kind === "fork" ? spec.root.promptAssembly : slotFactories.promptAssembly(),
    promptSuggestion: spec.kind === "fork" ? spec.root.promptSuggestion : slotFactories.promptSuggestion(),
    pendingHint: spec.kind === "fork" ? spec.root.pendingHint : slotFactories.pendingHint(),
    pluginsSync: spec.kind === "fork" ? spec.root.pluginsSync : slotFactories.pluginsSync(),
    precompute,
    requestJournal: spec.kind === "fork" ? spec.root.requestJournal : slotFactories.requestJournal(),
    sessionCron: spec.kind === "fork" ? spec.root.sessionCron : slotFactories.sessionCron(),
    sessionFlags: spec.kind === "fork" ? spec.root.sessionFlags : slotFactories.sessionFlags(),
    sessionRefsGate: spec.kind === "fork" ? spec.root.sessionRefsGate : slotFactories.sessionRefsGate(),
    sessionScratch: spec.kind === "fork" ? spec.root.sessionScratch : slotFactories.sessionScratch(),
    surfaceCapabilities:
      spec.kind === "fork" ? spec.root.surfaceCapabilities : slotFactories.surfaceCapabilities(),
    userPresence: spec.kind === "fork" ? spec.root.userPresence : slotFactories.userPresence(),
    workflowUsageConsent:
      spec.kind === "fork" ? spec.root.workflowUsageConsent : slotFactories.workflowUsageConsent(),
    outsideReadPrompt: spec.kind === "fork" ? spec.root.outsideReadPrompt : slotFactories.outsideReadPrompt(),
    writePermissionStash:
      spec.kind === "fork" ? spec.root.writePermissionStash : slotFactories.writePermissionStash(),
    subscribe(listener) {
      const unsubscribe = changeSignal.subscribe(listener);
      if (spec.kind !== "fork") return unsubscribe;
      const root = spec.root;
      let { id: rootId, parentId: rootParentId } = root;
      const rootUnsubscribe = root.subscribe(() => {
        if (root.id === rootId && root.parentId === rootParentId) return;
        rootId = root.id;
        rootParentId = root.parentId;
        listener();
      });
      return () => {
        unsubscribe();
        rootUnsubscribe();
      };
    },
    setCwd(cwd) {
      session.update({ project: { cwd } });
    },
    setIsolationRoot(value) {
      if (value !== activeIsolationRoot) {
        activeIsolationRoot = value;
        changeSignal.emit();
      }
    },
    withProject(projectSpec) {
      return buildSessionContext(
        { kind: "fork", root: session.root },
        normalizeProjectOverride(projectState.project, projectSpec),
        projectSpec.isolationRoot ?? activeIsolationRoot,
      );
    },
    update(d) {
      const nextProject =
        d.project === undefined
          ? projectState.project
          : d.project === null
            ? null
            : normalizeProjectOverride(projectState.project, d.project);
      let changed = false;
      if (d.id !== undefined || "parentId" in d) {
        if (spec.kind === "fork")
          throw Error("A withProject fork cannot re-identify the session — update the root session instead");
        if (d.id !== undefined && d.id !== spec.id) {
          spec.id = d.id;
          changed = true;
        }
        if ("parentId" in d && d.parentId !== spec.parentId) {
          spec.parentId = d.parentId;
          changed = true;
        }
      }
      if (
        nextProject?.originalCwd !== projectState.project?.originalCwd ||
        nextProject?.projectRoot !== projectState.project?.projectRoot ||
        nextProject?.cwd !== projectState.project?.cwd
      ) {
        projectState.project = nextProject;
        changed = true;
      }
      const nextIsolationRoot = d.project?.isolationRoot;
      if (nextIsolationRoot !== undefined && nextIsolationRoot !== activeIsolationRoot) {
        activeIsolationRoot = nextIsolationRoot;
        changed = true;
      }
      if (changed) changeSignal.emit();
    },
  };
  return session;
}

/** `qoe` 的入参形状。 */
export interface RootSessionContextSpec {
  host: HostState;
  id: string;
  parentId?: string;
  project: SessionProjectSpec | null;
}

/**
 * `qoe`（@3484-3486）：根会话上下文入口（隔离根取自 project.isolationRoot）。
 */
export function rootSessionContext(spec: RootSessionContextSpec): SessionContext {
  return buildSessionContext(
    { kind: "root", host: spec.host, id: spec.id, parentId: spec.parentId },
    spec.project,
    spec.project?.isolationRoot,
  );
}

// ============================================================================
// host 状态袋（cH@5244；uH@5256；aie@5286）
// ============================================================================

/**
 * `cH`（@5244-5255）：后台家务一次性认领（主循环/暂存回收各一次）。
 */
export class BackgroundHousekeeping {
  started = false;
  stagingReaped = false;

  claim(): boolean {
    if (this.started) return false;
    this.started = true;
    return true;
  }

  claimStagingReap(): boolean {
    if (this.stagingReaped) return false;
    this.stagingReaped = true;
    return true;
  }
}

/** `uH` 构造参数（字段名与原 bundle 完全一致）。 */
export interface HostStateSpec {
  clock: SessionClock;
  backgroundHousekeeping: BackgroundHousekeeping;
  launchOptions: LaunchOptions;
  settingsSource: FlagSettingsSource;
  extensionsConfig: ExtensionsConfig;
  modelStringsCache: ModelStringsCache;
  diagnostics: Diagnostics;
  telemetryHandles: TelemetryHandles;
  credentialSlots: CredentialSlots;
  mcpProcessWiring: McpProcessWiring;
  requestLatches: ApiCapabilityLatches;
  accountCreditLatches: AccountCreditLatches;
  proactivity: Proactivity;
}

/**
 * `uH`（@5256-5285）：host 状态袋 —— 13 个槽位的纯装配容器。
 */
export class HostState {
  clock: SessionClock;
  backgroundHousekeeping: BackgroundHousekeeping;
  launchOptions: LaunchOptions;
  settingsSource: FlagSettingsSource;
  extensionsConfig: ExtensionsConfig;
  modelStringsCache: ModelStringsCache;
  diagnostics: Diagnostics;
  telemetryHandles: TelemetryHandles;
  credentialSlots: CredentialSlots;
  mcpProcessWiring: McpProcessWiring;
  requestLatches: ApiCapabilityLatches;
  accountCreditLatches: AccountCreditLatches;
  proactivity: Proactivity;

  constructor(spec: HostStateSpec) {
    this.clock = spec.clock;
    this.backgroundHousekeeping = spec.backgroundHousekeeping;
    this.launchOptions = spec.launchOptions;
    this.settingsSource = spec.settingsSource;
    this.extensionsConfig = spec.extensionsConfig;
    this.modelStringsCache = spec.modelStringsCache;
    this.diagnostics = spec.diagnostics;
    this.telemetryHandles = spec.telemetryHandles;
    this.credentialSlots = spec.credentialSlots;
    this.mcpProcessWiring = spec.mcpProcessWiring;
    this.requestLatches = spec.requestLatches;
    this.accountCreditLatches = spec.accountCreditLatches;
    this.proactivity = spec.proactivity;
  }
}

/**
 * `aie`（@5286-5302）：全新 host 状态袋（lie 模块工厂）。
 */
export function createHostState(): HostState {
  return new HostState({
    clock: new SessionClock(),
    backgroundHousekeeping: new BackgroundHousekeeping(),
    launchOptions: new LaunchOptions(),
    settingsSource: new FlagSettingsSource(),
    extensionsConfig: new ExtensionsConfig(),
    modelStringsCache: new ModelStringsCache(),
    diagnostics: new Diagnostics(),
    telemetryHandles: new TelemetryHandles(),
    credentialSlots: new CredentialSlots(),
    mcpProcessWiring: new McpProcessWiring(),
    requestLatches: new ApiCapabilityLatches(),
    accountCreditLatches: new AccountCreditLatches(),
    proactivity: new Proactivity(),
  });
}

// ============================================================================
// 根会话构造与会话访问器（irt@5309；Hn/Zl/Ns/pH/_y/xh/Ah/die/pie/jn/fie/Th/mie/hie）
// ============================================================================

/** `irt`（@5309-5311）：新根会话（host 状态袋 + 会话 ID + 项目三元组）。 */
export function createRootSessionContext(cwd: string = defaultWorkingDirectory()): SessionContext {
  return rootSessionContext({
    host: createHostState(),
    id: nestedSessionId() ?? crypto.randomUUID(),
    project: { originalCwd: cwd, projectRoot: cwd, cwd },
  });
}

/**
 * `uie`（@5360）：当前会话覆盖钩子（原 bundle 为模块级可变 var，测试/fork 装配替换）。
 * TODO(接线): 原 bundle 中由 fork/测试装配路径直接赋值，此处以 setter 等价暴露。
 */
export interface SessionContextOverride {
  session?: SessionContext;
  sessionId?: string;
  originalCwd?: string;
}

let sessionContextOverride: () => SessionContextOverride | undefined = () => undefined;

export function setSessionContextOverride(override: () => SessionContextOverride | undefined): void {
  sessionContextOverride = override;
}

/** `Hn`（@5313）：getSessionContext（Zl 的别名）。 */
export function getSessionContext(): SessionContext {
  return currentSessionContext();
}

/** `Zl`（@5315-5317）：当前会话上下文（覆盖钩子优先，否则根会话单例）。 */
export function currentSessionContext(): SessionContext {
  return sessionContextOverride()?.session ?? rootSession;
}

/** `Ns`（@5321）：把 per-host 记忆体解析到根会话的 host 上。 */
export function hostStateOf<T>(memo: PerObjectMemo<T>): T {
  return memo.of(rootSession.host);
}

/** `pH`（@5323-5325）：仅当覆盖上下文未携带 session 时返回它（裸覆盖）。 */
export function overridableLaunchContext(): SessionContextOverride | undefined {
  const override = sessionContextOverride();
  return override?.session ? undefined : override;
}

/** `_y`（@5326-5328）：会话 ID（裸覆盖的 sessionId 优先）。 */
export function sessionId(): string {
  return overridableLaunchContext()?.sessionId ?? currentSessionContext().id;
}

/** `xh`（@5328-5330）：原始工作目录（裸覆盖优先；无项目时抛 NoWorkingDirError）。 */
export function sessionOriginalCwd(): string {
  return overridableLaunchContext()?.originalCwd ?? projectOf(currentSessionContext()).originalCwd;
}

/** `Ah`（@5331-5335）：可空原始工作目录（覆盖无值且会话无项目 → null）。 */
export function sessionOriginalCwdOrNull(): string | null {
  if (overridableLaunchContext()?.originalCwd === undefined && currentSessionContext().project === null) {
    return null;
  }
  return sessionOriginalCwd();
}

/** `die`（@5336-5337）：当前工作目录（无项目时抛 NoWorkingDirError）。 */
export function sessionCwd(): string {
  return projectOf(currentSessionContext()).cwd;
}

/** `pie`（@5338-5340）：等待用户滚动空闲。 */
export async function waitForUserScrollIdle(): Promise<void> {
  return currentSessionContext().userPresence.waitForScrollIdle();
}

/** `fie`（@5345-5347）：当前会话的 diskless 标志。 */
function currentSessionDiskless(): boolean {
  return currentSessionContext().host.launchOptions.diskless();
}

/** `jn`（@5343-5344）：isDiskless（经 fie）。 */
export function isDisklessSession(): boolean {
  return currentSessionDiskless();
}

/** `Th`（@5347-5349）：进程级 diskless 标志（始终读根会话单例）。 */
export function isDisklessProcess(): boolean {
  return rootSession.host.launchOptions.diskless();
}

/** `mie`（@5349-5351）：当前会话表面能力。 */
export function surfaceCaps(): SurfaceCaps {
  return currentSessionContext().surfaceCapabilities.caps();
}

/** `hie`（@5351-5353）：远端工作区判定。 */
export function isRemoteWorkspace(): boolean {
  return currentSessionContext().surfaceCapabilities.caps().workspace === "remote";
}

// ============================================================================
// Zt 模块装配（@5365-5381）：根会话单例 + 报告/后端接线 + per-host 信号记忆体
// ============================================================================

/** `dH`（@5370）：根会话单例（模块装载即以 INITIAL_CWD 构造）。 */
const rootSession: SessionContext = createRootSessionContext(INITIAL_CWD);

// Zt 模块开头的 tR()/hoe()/Coe()/Xa()/ow()/my() 为依赖模块 init（crypto/env/路径/命名等），
// 已由本文件的 node:crypto、envTruthy、defaultWorkingDirectory 等价承载。
// TODO(接线): 其余依赖模块（tR/hoe/Coe/Xa/my）的装配在其他批次补齐。

/** 无工作目录错误报告接线：路由到当前会话 host 的错误报告袋（`Woe(... zoe.of(Zl().host) ...)`）。 */
setNoProjectErrorReporter((error) => {
  errorReporterBagMemo.of(currentSessionContext().host).reporter?.(error);
});

/** diskless 后端接线（`Zoe({ isDiskless: () => jn(), isDisklessProcess: () => Th(), reportBuilt: ... })`）。 */
setDisklessBackend({
  isDiskless: () => isDisklessSession(),
  isDisklessProcess: () => isDisklessProcess(),
  reportBuilt: (built) => {
    builtReporterMemo.of(currentSessionContext().host).reporter?.(built);
  },
});

/**
 * `LEr`（@5376）：per-host 信号记忆体 A（`new Zc(() => sn())`）。
 * TODO(接线): 消费方模块在原 bundle 中按名引用（本副本内未见调用点）。
 */
export const hostSignalMemoA = new HostKeyedMemo<Signal<[]>>(() => createSignal());
/** `NEr`（@5377）：per-host 信号记忆体 B。 */
export const hostSignalMemoB = new HostKeyedMemo<Signal<[]>>(() => createSignal());
/** `MEr`/`UEr`（@5379）：per-host 信号记忆体 C/D。 */
export const hostSignalMemoC = new HostKeyedMemo<Signal<[]>>(() => createSignal());
export const hostSignalMemoD = new HostKeyedMemo<Signal<[]>>(() => createSignal());
/** `FEr`（@5380）：per-object 信号记忆体（`new lt(() => sn())`）。 */
export const sessionSignalMemo = new PerObjectMemo<Signal<[]>>(() => createSignal());
