/**
 * projectSessionState —— 无项目目录错误 / 会话根装配 / per-root 惰性容器 /
 * 启动选项会话状态袋（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [69990-70622]（只读还原）。
 *
 * 邻接补录（未还原批次 66982-67838 中被 EUe 直接实例化的三个槽位类，1:1 补录于此）：
 *   - O1e（@67489-67493）  → SessionObserversState     （observers 槽位）
 *   - P1e（@67503-67549）  → （toolsUsed 槽位）与 src/core/toolUsageTracking.ts 的
 *                            E2 → ToolUsageTracker 为同一平行副本（同正则
 *                            /^[A-Za-z0-9_.:-]{1,256}$/、同 "unreadable-tools-used-
 *                            before-summary" 回退），直接 import 复用。
 *   - I1e（@67550-67583）  → SessionConversationLatches（conversationLatches 槽位；
 *                            a8/O7t 与 toolUsageTracking 的 oR→createStickyBetasState /
 *                            b2→copyStickyBetasState 平行副本同构，import 复用）
 *   - D1e（@67584-67838）  → （costLedger 槽位）与 src/core/costTracker.ts 的
 *                            C2 → CostTracker 为同一平行副本（字段/方法一一对应），
 *                            import 复用为类别名。
 *
 * 范围归属说明：
 *   - [69991-69995] gYt/_Yt/SUe/yYt（错误上报注入）在本文件；
 *     其接线调用 `yYt(...)`/`SYt(...)`（@71809/71811）在 runtimeContext.ts。
 *   - wUe（@70156-70622）启动选项会话状态袋（#h="cli"、#y="fresh"）在本文件。
 *
 * 原始压缩符号 → 新命名对照表：
 *   gYt  → NO_PROJECT_DIRECTORY_ERROR_NAME（"NoProjectDirectoryError"）
 *   _Yt  → noProjectReporterMemo   （per-host 上报袋记忆体，默认 {}）
 *   SUe  → noProjectErrorReporter  （模块级可变上报钩子，默认 no-op）
 *   yYt  → setNoProjectErrorReporter
 *   u7   → NoProjectDirectoryError （extends Error，构造时回调 SUe）
 *   mq   → requireProject          （project 为 null 时抛 u7）
 *   bYt  → createSessionRoot       （root 形态装配入口）
 *   hq   → normalizeProjectPatch   （项目三路径补全；缺一抛 u7；bi NFC 归一）
 *   EUe  → assembleSessionRoot     （root/fork 双形态会话根工厂）
 *   hE   → PerRootLazyContainer    （WeakMap 按 root 记忆的惰性容器）
 *   vUe  → disklessReporterBackend （diskless 上报后端，默认 no-op，可注入）
 *   SYt  → setDisklessReporterBackend
 *   d7   → isDisklessBackendActive （vUe.isDiskless()；与 core/launchOptions 的
 *                                  aR 平行同构）
 *   EYt  → builtReporterMemo       （per-host built 上报袋记忆体，默认 {}）
 *   wUe  → SessionLaunchState      （启动选项会话状态袋，约 60 槽位）
 *
 * 私有字段对照（wUe，#e/#t/… → 语义名）：
 *   #e→#isInteractive            #t→#isInteractivityDecided   #n→#isNoDialogLaunch
 *   #i→#printOutputFormat        #s→#thinkingDisplayExplicit  #c→#permissionPromptToolName
 *   #o→#hasStreamingInput        #d→#singleShotPrintSession   #u→#printInputClosed
 *   #l→#modelOverrideOptOutForSession  #r→#rendererMode       #p→#strictToolResultPairing
 *   #f→#restrictedSession        #a→#workspaceRestrictionState #m→#workspaceRestrictionUnsubscribe
 *   #b→#restrictedWorkspaceRoots #h→#clientType               #y→#sessionStartType
 *   #_→#questionPreviewFormat    #g→#extendedQuestionsEnabled #E→#questionOptionDescriptionsOptional
 *   #v→#replConfigArgv           #S→#userMsgOptIn             #T→#searchToolsOptIn
 *   #w→#todoToolsOptIn           #A→#toolsOmittedByLaunchList #k→#wizardOperatorToolsEnabled
 *   #C→#runnerDeclaredNestedRepositoryDiff  #R→#runnerDeclaredNoRepositoryCheckedOut
 *   #P→#runnerDeclaredFreshMachinePerSession  #O→#pollEventIngress
 *   #L→#ownEventDeliveryRequestedFlag  #I→#ownEventDeliveryHeld
 *   #D→#sdkAgentProgressSummariesEnabled  #M→#sessionPersistenceDisabled
 *   #F→#diskless                 #$→#ccrSessionUrl            #x→#ccrDerivedSurface
 *   #N→#autoCompactWindowSurface #B→#wrapUpOffered            #U→#entrypointOnRequests
 *   #H→#coworkEnrollment         #z→#toolsMachine             #G→#sessionBypassPermissionsMode
 *   #W→#disableSlashCommands     #K→#disableFileMentions      #q→#sessionUploadsDir
 *   #V→#localUploadsRoot         #Y→#mayForwardHomeSettings   #Z→#homeSettingsHostConsent
 *   #j→#scheduledTasksEnabled    #oe→#scheduledTasksChanged   #X→#initJsonSchema
 *   #J→#cliSessionConfigCarried  #Q→#forkRestrictedLaunchConfig #ee→#forkReplayLaunchConfig
 *   #te→#projectConfigRoot       #ne→#spareClaimState         #re→#spareParkedAtMs
 *
 * 可观察契约（逐字一致）：
 *   - u7：name = "NoProjectDirectoryError"，message = "This session has no working directory."
 *   - fork 再标识抛错文案："A withProject fork cannot re-identify the session — update
 *     the root session instead"
 *   - wUe 默认值：clientType "cli"、sessionStartType "fresh"、pollEventIngress "none"、
 *     spareClaimState "none"、mayForwardHomeSettings true、restrictedWorkspaceRoots 空 Map、
 *     replConfigArgv 空 array、forkReplayLaunchConfig 空 object
 *   - hq 对 bi（darwin NFC）应用于 originalCwd/projectRoot/cwd 三值
 */

import type { CliRuntimeContext } from "./runtimeContext";
import { normalizeDarwinNfc as bi } from "./pathTrustBox";
import { PermissionPromptQueue as yUe, PermissionStash as bUe } from "./pathTrustBox";
import { createSignalHub, PerKeyLazyContainer as mo, type CliSignalHub } from "./runtimeBasics";
import {
  AccountSyncLaneState as Q1e,
  CcrSessionState as tUe,
  CurrentValueSlot as V1e,
  LoopDeliveryState as nUe,
  MainAgentIdState as Y1e,
  PermissionGrantLatch as X1e,
  PreloadAbortHandle as eUe,
  QaExchangeHistory as rUe,
  QuestionDialogState as Z1e,
  SidecarSessionRegistry as q1e,
  TurnEndFetchState as J1e,
} from "./sidecarRegistry";
import {
  AskTaskQueue as H1e,
  ConsentFallbackState as L1e,
  InvokedSkillLedger as M1e,
  MainLoopModelOverrides as F1e,
  McpRuntimeWiring as U1e,
  MemorySectionLedger as $1e,
  MessageArrivalRegistry as z1e,
  RequestReplayJournal as B1e,
  SessionBooleanSwitches as j1e,
  SessionHookRegistration as N1e,
} from "./sessionStateClasses";
import { AttacherRuntimeState as G1e } from "./attacherState";
import { IdleInteractionTracker as W1e } from "./idleDetection";
import { CostTracker as D1e } from "../core/costTracker";
import {
  copyStickyBetasState as O7t,
  createStickyBetasState as a8,
  ToolUsageTracker as P1e,
  type StickyBetasState,
} from "../core/toolUsageTracking";

/* ------------------------------------------------------------------ */
/* 邻接补录：O1e（@67489-67493）observers 槽位                            */
/* ------------------------------------------------------------------ */

/** O1e → SessionObserversState：sidecar/主线程观察器接线状态袋。 */
export class SessionObserversState {
  spawner: unknown = undefined;
  pairings = new Map<unknown, unknown>();
  mainEnsureInFlight = false;
  mainSlotBlocked = false;
}

/* ------------------------------------------------------------------ */
/* 邻接补录：I1e（@67550-67583）conversationLatches 槽位                  */
/* ------------------------------------------------------------------ */

/** I1e → SessionConversationLatches：sticky betas + ATIS latch + toolsUsed。 */
export class SessionConversationLatches {
  #stickyBetas: StickyBetasState = a8();
  #atisLatch: unknown = undefined;
  #atisWatcher: ((latch: unknown) => void) | undefined;
  toolsUsed = new P1e();

  stickyBetas(): StickyBetasState {
    return this.#stickyBetas;
  }

  unlatchStickyBetas(): void {
    this.#stickyBetas = O7t(this.#stickyBetas);
  }

  atisLatch(): unknown {
    return this.#atisLatch;
  }

  replaceAtisLatch(latch: unknown): void {
    this.#atisLatch = latch;
    this.#atisWatcher?.(latch);
  }

  watchAtisLatch(watcher: (latch: unknown) => void): void {
    this.#atisWatcher = watcher;
  }

  reset(): void {
    this.#stickyBetas = a8();
    this.#atisLatch = undefined;
    this.toolsUsed.clear();
  }
}

/* ------------------------------------------------------------------ */
/* gYt / _Yt / SUe / yYt / u7 / mq（@69991-70016）                        */
/* ------------------------------------------------------------------ */

/** gYt（@69991）：错误名常量。 */
export const NO_PROJECT_DIRECTORY_ERROR_NAME = "NoProjectDirectoryError";

/** _Yt（@69992）：per-host 无项目错误上报袋记忆体（默认空袋）。 */
export interface NoProjectReporterBag {
  reporter?: (error: NoProjectDirectoryError) => void;
}
export const noProjectReporterMemo = new mo<NoProjectReporterBag>(() => ({}));

/** SUe（@69993）：模块级上报钩子（经 yYt 注入），默认 no-op。 */
let noProjectErrorReporter: (error: NoProjectDirectoryError) => void = () => {};

/** yYt（@69994-69995）：注入 noProjectErrorReporter。 */
export function setNoProjectErrorReporter(reporter: (error: NoProjectDirectoryError) => void): void {
  noProjectErrorReporter = reporter;
}

/**
 * u7（@69996-70005）：NoProjectDirectoryError。
 * message 逐字："This session has no working directory."；构造时回调 SUe（异常吞掉）。
 */
export class NoProjectDirectoryError extends Error {
  name = NO_PROJECT_DIRECTORY_ERROR_NAME;

  constructor() {
    super("This session has no working directory.");
    try {
      noProjectErrorReporter(this);
    } catch {}
  }
}

/** mq（@70006-70009）：取项目快照；null 抛 u7。 */
export function requireProject(project: { originalCwd: string; projectRoot: string; cwd: string } | null): {
  originalCwd: string;
  projectRoot: string;
  cwd: string;
} {
  if (project === null) throw new NoProjectDirectoryError();
  return project;
}

/* ------------------------------------------------------------------ */
/* 项目快照类型                                                          */
/* ------------------------------------------------------------------ */

/** 项目快照（hq 归一化产物；originalCwd/projectRoot/cwd 均经 bi NFC）。 */
export interface ProjectSnapshot {
  originalCwd: string;
  projectRoot: string;
  cwd: string;
  isolationRoot?: string;
}

/** 项目补丁（withProject/update 的入参形态）。 */
export interface ProjectPatch {
  originalCwd?: string;
  projectRoot?: string;
  cwd?: string;
  isolationRoot?: string;
}

/* ------------------------------------------------------------------ */
/* bYt / hq / EUe（@70017-70127）会话根装配                               */
/* ------------------------------------------------------------------ */

/** root 装配入参（bYt）。 */
export interface SessionRootSpecInput {
  host: CliRuntimeContext;
  id?: string;
  parentId?: string;
  project: ProjectPatch | null;
}

/** EUe 的 spec 形态（root 可再标识；fork 绑定根会话）。 */
export type SessionRootSpec =
  | { kind: "root"; host: CliRuntimeContext; id?: string; parentId?: string }
  | { kind: "fork"; root: CliSessionRoot };

/** 会话项目代理面（c：getter 经 mq 抛 u7）。 */
export interface CliSessionProject {
  readonly originalCwd: string;
  readonly projectRoot: string;
  readonly cwd: string;
  readonly isolationRoot: string | undefined;
}

/** 会话更新补丁（update 入参）。 */
export interface SessionUpdatePatch {
  id?: string;
  parentId?: string;
  project?: ProjectPatch | null;
}

/** 会话根对象面（EUe 产物 u）。 */
export interface CliSessionRoot {
  readonly host: CliRuntimeContext;
  readonly id: string | undefined;
  readonly parentId: string | undefined;
  readonly root: CliSessionRoot;
  readonly project: CliSessionProject | null;
  readonly observers: SessionObserversState;
  readonly autonomousLoopPreamble: nUe;
  readonly btwHistory: rUe;
  readonly ccrRecap: J1e;
  readonly conversationLatches: SessionConversationLatches;
  readonly costLedger: D1e;
  readonly engineStore: V1e;
  readonly usageCreditsOnlyModelConsentSlots: L1e;
  readonly hookRegistry: N1e;
  readonly identity: Y1e;
  readonly invokedSkills: M1e;
  readonly mcpSessionWiring: U1e;
  readonly modelSelection: F1e;
  readonly promptAssembly: $1e;
  readonly promptSuggestion: eUe;
  readonly pendingHint: yUe;
  readonly pluginsSync: Q1e;
  readonly precompute: q1e;
  readonly requestJournal: B1e;
  readonly sessionCron: H1e;
  readonly sessionFlags: j1e;
  readonly sessionRefsGate: tUe;
  readonly sessionScratch: z1e;
  readonly surfaceCapabilities: G1e;
  readonly userPresence: W1e;
  readonly workflowUsageConsent: X1e;
  readonly outsideReadPrompt: Z1e;
  readonly writePermissionStash: bUe;
  subscribe(listener: () => void): () => void;
  setCwd(cwd: string): void;
  setIsolationRoot(root: string | undefined): void;
  withProject(patch: ProjectPatch): CliSessionRoot;
  update(patch: SessionUpdatePatch): void;
}

/**
 * bYt（@70017-70019）：root 形态装配入口 —— 以 { host, id, parentId } 为 spec，
 * 项目补丁与其 isolationRoot 透传 EUe。
 */
export function createSessionRoot(spec: SessionRootSpecInput): CliSessionRoot {
  return assembleSessionRoot(
    { kind: "root", host: spec.host, id: spec.id, parentId: spec.parentId },
    spec.project,
    spec.project?.isolationRoot,
  );
}

/**
 * hq（@70021-70029）：项目补丁归一化 —— 三路径逐项 `patch ?? prev` 补全；
 * 全 undefined → null；缺一 → 抛 u7；齐备则逐值经 bi（darwin NFC）。
 */
export function normalizeProjectPatch(prev: ProjectSnapshot | null, patch: ProjectPatch): ProjectSnapshot | null {
  const originalCwd = patch.originalCwd ?? prev?.originalCwd;
  const projectRoot = patch.projectRoot ?? prev?.projectRoot;
  const cwd = patch.cwd ?? prev?.cwd;
  if (originalCwd === undefined && projectRoot === undefined && cwd === undefined) return null;
  if (originalCwd === undefined || projectRoot === undefined || cwd === undefined) throw new NoProjectDirectoryError();
  return { originalCwd: bi(originalCwd), projectRoot: bi(projectRoot), cwd: bi(cwd) };
}

/**
 * EUe（@70031-70127）：会话根工厂。
 * - root：各槽位新建；fork：除 precompute 外全部复用 e.root 的槽位实例；
 *   precompute 在 fork 下同样复用（l 的三元在 fork 分支取 e.root.precompute）。
 * - project：t === null → null，否则 hq(null, t) 归一化。
 * - subscribe：root 直接订阅 changed 信号；fork 额外订阅根会话并在根 id/parentId
 *   变化时转发（比对旧值防重入），退订时同时撤销两路。
 * - update：fork 下再标识（id/parentId 变更意图）直接抛错；id/parentId/project/
 *   isolationRoot 任一实际变化才 emit。
 */
function assembleSessionRoot(spec: SessionRootSpec, project: ProjectPatch | null, isolationRoot: string | undefined): CliSessionRoot {
  const state = { project: project === null ? null : normalizeProjectPatch(null, project) };
  let isoRoot = isolationRoot;
  const changed = createSignalHub();
  const observers = spec.kind === "fork" ? spec.root.observers : new SessionObserversState();
  const autonomousLoopPreamble = spec.kind === "fork" ? spec.root.autonomousLoopPreamble : new nUe();
  const precompute = spec.kind === "fork" ? spec.root.precompute : new q1e();
  const projectProxy = {
    get originalCwd(): string {
      return requireProject(state.project).originalCwd;
    },
    get projectRoot(): string {
      return requireProject(state.project).projectRoot;
    },
    get cwd(): string {
      return requireProject(state.project).cwd;
    },
    get isolationRoot(): string | undefined {
      return isoRoot;
    },
  };
  const session: CliSessionRoot = {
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
      return state.project === null ? null : projectProxy;
    },
    observers,
    autonomousLoopPreamble,
    btwHistory: spec.kind === "fork" ? spec.root.btwHistory : new rUe(),
    ccrRecap: spec.kind === "fork" ? spec.root.ccrRecap : new J1e(),
    conversationLatches: spec.kind === "fork" ? spec.root.conversationLatches : new SessionConversationLatches(),
    costLedger: spec.kind === "fork" ? spec.root.costLedger : new D1e(),
    engineStore: spec.kind === "fork" ? spec.root.engineStore : new V1e(),
    usageCreditsOnlyModelConsentSlots: spec.kind === "fork" ? spec.root.usageCreditsOnlyModelConsentSlots : new L1e(),
    hookRegistry: spec.kind === "fork" ? spec.root.hookRegistry : new N1e(),
    identity: spec.kind === "fork" ? spec.root.identity : new Y1e(),
    invokedSkills: spec.kind === "fork" ? spec.root.invokedSkills : new M1e(),
    mcpSessionWiring: spec.kind === "fork" ? spec.root.mcpSessionWiring : new U1e(),
    modelSelection: spec.kind === "fork" ? spec.root.modelSelection : new F1e(),
    promptAssembly: spec.kind === "fork" ? spec.root.promptAssembly : new $1e(),
    promptSuggestion: spec.kind === "fork" ? spec.root.promptSuggestion : new eUe(),
    pendingHint: spec.kind === "fork" ? spec.root.pendingHint : new yUe(),
    pluginsSync: spec.kind === "fork" ? spec.root.pluginsSync : new Q1e(),
    precompute,
    requestJournal: spec.kind === "fork" ? spec.root.requestJournal : new B1e(),
    sessionCron: spec.kind === "fork" ? spec.root.sessionCron : new H1e(),
    sessionFlags: spec.kind === "fork" ? spec.root.sessionFlags : new j1e(),
    sessionRefsGate: spec.kind === "fork" ? spec.root.sessionRefsGate : new tUe(),
    sessionScratch: spec.kind === "fork" ? spec.root.sessionScratch : new z1e(),
    surfaceCapabilities: spec.kind === "fork" ? spec.root.surfaceCapabilities : new G1e(),
    userPresence: spec.kind === "fork" ? spec.root.userPresence : new W1e(),
    workflowUsageConsent: spec.kind === "fork" ? spec.root.workflowUsageConsent : new X1e(),
    outsideReadPrompt: spec.kind === "fork" ? spec.root.outsideReadPrompt : new Z1e(),
    writePermissionStash: spec.kind === "fork" ? spec.root.writePermissionStash : new bUe(),
    subscribe(listener: () => void): () => void {
      const unsubscribe = changed.subscribe(listener);
      if (spec.kind !== "fork") return unsubscribe;
      const rootSession = spec.root;
      let { id: rootId, parentId: rootParentId } = rootSession;
      const rootUnsubscribe = rootSession.subscribe(() => {
        if (rootSession.id === rootId && rootSession.parentId === rootParentId) return;
        rootId = rootSession.id;
        rootParentId = rootSession.parentId;
        listener();
      });
      return () => {
        unsubscribe();
        rootUnsubscribe();
      };
    },
    setCwd(cwd: string): void {
      session.update({ project: { cwd } });
    },
    setIsolationRoot(next: string | undefined): void {
      if (next !== isoRoot) {
        isoRoot = next;
        changed.emit();
      }
    },
    withProject(patch: ProjectPatch): CliSessionRoot {
      return assembleSessionRoot({ kind: "fork", root: session.root }, normalizeProjectPatch(state.project, patch), patch.isolationRoot ?? isoRoot);
    },
    update(patch: SessionUpdatePatch): void {
      const nextProject =
        patch.project === undefined ? state.project : patch.project === null ? null : normalizeProjectPatch(state.project, patch.project);
      let changedAny = false;
      if (patch.id !== undefined || "parentId" in patch) {
        if (spec.kind === "fork")
          throw Error("A withProject fork cannot re-identify the session — update the root session instead");
        if (patch.id !== undefined && patch.id !== spec.id) {
          spec.id = patch.id;
          changedAny = true;
        }
        if ("parentId" in patch && patch.parentId !== spec.parentId) {
          spec.parentId = patch.parentId;
          changedAny = true;
        }
      }
      if (
        nextProject?.originalCwd !== state.project?.originalCwd ||
        nextProject?.projectRoot !== state.project?.projectRoot ||
        nextProject?.cwd !== state.project?.cwd
      ) {
        state.project = nextProject;
        changedAny = true;
      }
      const patchIsoRoot = patch.project?.isolationRoot;
      if (patchIsoRoot !== undefined && patchIsoRoot !== isoRoot) {
        isoRoot = patchIsoRoot;
        changedAny = true;
      }
      if (changedAny) changed.emit();
    },
  };
  return session;
}

/* ------------------------------------------------------------------ */
/* hE（@70128-70142）per-root 惰性容器                                    */
/* ------------------------------------------------------------------ */

/**
 * hE（@70128-70142）：按会话根（e.root）记忆的惰性容器。
 * peek：只读查询；of：命中缓存或创建；drop：删除。
 */
export class PerRootLazyContainer<T> {
  #factory: () => T;
  #cache = new WeakMap<object, T>();

  constructor(factory: () => T) {
    this.#factory = factory;
  }

  peek(rootHost: { root: object }): T | undefined {
    return this.#cache.get(rootHost.root);
  }

  of(rootHost: { root: object }): T {
    const root = rootHost.root;
    const cached = this.#cache.get(root);
    if (cached !== undefined) return cached;
    const created = this.#factory();
    this.#cache.set(root, created);
    return created;
  }

  drop(rootHost: { root: object }): void {
    this.#cache.delete(rootHost.root);
  }
}

/* ------------------------------------------------------------------ */
/* vUe / SYt / d7 / EYt（@70144-70154）diskless 上报后端                   */
/* ------------------------------------------------------------------ */

/** diskless/built 上报后端面（vUe/EYt 袋形）。 */
export interface DisklessReporterBackend {
  isDiskless(): boolean;
  isDisklessProcess(): boolean;
  reportBuilt(report: unknown): void;
}

/** vUe（@70148）：可注入后端，默认全 no-op。 */
let disklessReporterBackend: DisklessReporterBackend = { isDiskless: () => false, isDisklessProcess: () => false, reportBuilt: () => {} };

/** SYt（@70149-70151）：注入后端。 */
export function setDisklessReporterBackend(backend: DisklessReporterBackend): void {
  disklessReporterBackend = backend;
}

/** d7（@70152-70154）：经后端查询 diskless。 */
export function isDisklessBackendActive(): boolean {
  return disklessReporterBackend.isDiskless();
}

/** EYt（@70153）：per-host built 上报袋记忆体（默认空袋）。 */
export interface BuiltReporterBag {
  reporter?: (report: unknown) => void;
}
export const builtReporterMemo = new mo<BuiltReporterBag>(() => ({}));

/* ------------------------------------------------------------------ */
/* wUe（@70156-70622）启动选项会话状态袋                                   */
/* ------------------------------------------------------------------ */

/** 打印输出格式（printOutputFormat 载荷；bundle 中类型已擦除）。 */
export type PrintOutputFormat = unknown;
/** 渲染器模式（rendererMode 载荷）。 */
export type RendererMode = unknown;
/** 工作区限制状态（workspaceRestrictionState 载荷）。 */
export type WorkspaceRestrictionState = unknown;
/** 问题预览格式（questionPreviewFormat 载荷）。 */
export type QuestionPreviewFormat = unknown;
/** 会话上传目录/本地根（sessionUploadsDir/localUploadsRoot 载荷）。 */
export type SessionUploadsDir = unknown;
/** 工具机（toolsMachine 载荷）。 */
export type ToolsMachine = unknown;

/**
 * wUe → SessionLaunchState（@70156-70622）：启动选项会话状态袋。
 * 默认值逐字：clientType "cli"、sessionStartType "fresh"、pollEventIngress "none"、
 * spareClaimState "none"、mayForwardHomeSettings true、forkReplayLaunchConfig {}。
 * 访问器顺序与 bundle 源一致。
 */
export class SessionLaunchState {
  #isInteractive = false;
  #isInteractivityDecided = false;
  #isNoDialogLaunch = false;
  #printOutputFormat: PrintOutputFormat | null = null;
  #thinkingDisplayExplicit = false;
  #permissionPromptToolName: string | undefined = undefined;
  #hasStreamingInput = false;
  #singleShotPrintSession = false;
  #printInputClosed = false;
  #modelOverrideOptOutForSession = false;
  #rendererMode: RendererMode = undefined;
  #strictToolResultPairing = false;
  #restrictedSession = false;
  #workspaceRestrictionState: WorkspaceRestrictionState | null = null;
  #workspaceRestrictionUnsubscribe: (() => void) | null = null;
  #restrictedWorkspaceRoots = new Map<unknown, unknown>();
  #clientType = "cli";
  #sessionStartType = "fresh";
  #questionPreviewFormat: QuestionPreviewFormat = undefined;
  #extendedQuestionsEnabled = false;
  #questionOptionDescriptionsOptional = false;
  #replConfigArgv: string[] = [];
  #userMsgOptIn = false;
  #searchToolsOptIn = false;
  #todoToolsOptIn = false;
  #toolsOmittedByLaunchList = new Set<unknown>();
  #wizardOperatorToolsEnabled = false;
  #runnerDeclaredNestedRepositoryDiff = false;
  #runnerDeclaredNoRepositoryCheckedOut = false;
  #runnerDeclaredFreshMachinePerSession = false;
  #pollEventIngress = "none";
  #ownEventDeliveryRequestedFlag = false;
  #ownEventDeliveryHeld = false;
  #sdkAgentProgressSummariesEnabled = false;
  #sessionPersistenceDisabled = false;
  #diskless = false;
  #ccrSessionUrl: string | undefined = undefined;
  #ccrDerivedSurface: unknown = undefined;
  #autoCompactWindowSurface: unknown = undefined;
  #wrapUpOffered = false;
  #entrypointOnRequests: unknown = undefined;
  #coworkEnrollment: unknown = undefined;
  #toolsMachine: ToolsMachine = undefined;
  #sessionBypassPermissionsMode = false;
  #disableSlashCommands = false;
  #disableFileMentions = false;
  #sessionUploadsDir: SessionUploadsDir | null = null;
  #localUploadsRoot: SessionUploadsDir | null = null;
  #mayForwardHomeSettings = true;
  #homeSettingsHostConsent: unknown = null;
  #scheduledTasksEnabled = false;
  #scheduledTasksChanged: CliSignalHub = createSignalHub();
  #initJsonSchema: unknown = null;
  #cliSessionConfigCarried = false;
  #forkRestrictedLaunchConfig = false;
  #forkReplayLaunchConfig: Record<string, unknown> = {};
  #projectConfigRoot: unknown = null;
  #spareClaimState = "none";
  #spareParkedAtMs: number | undefined = undefined;

  isInteractive(): boolean {
    return this.#isInteractive;
  }
  isInteractivityDecided(): boolean {
    return this.#isInteractivityDecided;
  }
  isNoDialogLaunch(): boolean {
    return this.#isNoDialogLaunch;
  }
  markNoDialogLaunch(): void {
    this.#isNoDialogLaunch = true;
  }
  replaceIsInteractive(value: boolean): void {
    this.#isInteractive = value;
    this.#isInteractivityDecided = true;
  }
  printOutputFormat(): PrintOutputFormat | null {
    return this.#printOutputFormat;
  }
  replacePrintOutputFormat(value: PrintOutputFormat | null): void {
    this.#printOutputFormat = value;
  }
  thinkingDisplayExplicit(): boolean {
    return this.#thinkingDisplayExplicit;
  }
  replaceThinkingDisplayExplicit(value: boolean): void {
    this.#thinkingDisplayExplicit = value;
  }
  permissionPromptToolName(): string | undefined {
    return this.#permissionPromptToolName;
  }
  replacePermissionPromptToolName(value: string | undefined): void {
    this.#permissionPromptToolName = value;
  }
  hasStreamingInput(): boolean {
    return this.#hasStreamingInput;
  }
  replaceHasStreamingInput(value: boolean): void {
    this.#hasStreamingInput = value;
  }
  singleShotPrintSession(): boolean {
    return this.#singleShotPrintSession;
  }
  replaceSingleShotPrintSession(value: boolean): void {
    this.#singleShotPrintSession = value;
  }
  printInputClosed(): boolean {
    return this.#printInputClosed;
  }
  markPrintInputClosed(): void {
    this.#printInputClosed = true;
  }
  modelOverrideOptOutForSession(): boolean {
    return this.#modelOverrideOptOutForSession;
  }
  replaceModelOverrideOptOutForSession(value: boolean): void {
    this.#modelOverrideOptOutForSession = value;
  }
  rendererMode(): RendererMode {
    return this.#rendererMode;
  }
  replaceRendererMode(value: RendererMode): void {
    this.#rendererMode = value;
  }
  strictToolResultPairing(): boolean {
    return this.#strictToolResultPairing;
  }
  replaceStrictToolResultPairing(value: boolean): void {
    this.#strictToolResultPairing = value;
  }
  restrictedSession(): boolean {
    return this.#restrictedSession;
  }
  replaceRestrictedSession(value: boolean): void {
    this.#restrictedSession = value;
  }
  workspaceRestrictionState(): WorkspaceRestrictionState | null {
    return this.#workspaceRestrictionState;
  }
  replaceWorkspaceRestrictionState(value: WorkspaceRestrictionState | null): void {
    this.#workspaceRestrictionState = value;
  }
  replaceWorkspaceRestrictionUnsubscribe(unsubscribe: (() => void) | null): void {
    this.#workspaceRestrictionUnsubscribe?.();
    this.#workspaceRestrictionUnsubscribe = unsubscribe;
  }
  restrictedWorkspaceRoots(): Map<unknown, unknown> {
    return this.#restrictedWorkspaceRoots;
  }
  addRestrictedWorkspaceRoot(root: unknown, meta: unknown): void {
    this.#restrictedWorkspaceRoots.set(root, meta);
  }
  clearRestrictedWorkspaceRoots(): void {
    this.#restrictedWorkspaceRoots = new Map();
  }
  clientType(): string {
    return this.#clientType;
  }
  replaceClientType(value: string): void {
    this.#clientType = value;
  }
  sessionStartType(): string {
    return this.#sessionStartType;
  }
  replaceSessionStartType(value: string): void {
    this.#sessionStartType = value;
  }
  questionPreviewFormat(): QuestionPreviewFormat {
    return this.#questionPreviewFormat;
  }
  replaceQuestionPreviewFormat(value: QuestionPreviewFormat): void {
    this.#questionPreviewFormat = value;
  }
  extendedQuestionsEnabled(): boolean {
    return this.#extendedQuestionsEnabled;
  }
  replaceExtendedQuestionsEnabled(value: boolean): void {
    this.#extendedQuestionsEnabled = value;
  }
  questionOptionDescriptionsOptional(): boolean {
    return this.#questionOptionDescriptionsOptional;
  }
  replaceQuestionOptionDescriptionsOptional(value: boolean): void {
    this.#questionOptionDescriptionsOptional = value;
  }
  replConfigArgv(): string[] {
    return this.#replConfigArgv;
  }
  replaceReplConfigArgv(value: string[]): void {
    this.#replConfigArgv = value;
  }
  userMsgOptIn(): boolean {
    return this.#userMsgOptIn;
  }
  replaceUserMsgOptIn(value: boolean): void {
    this.#userMsgOptIn = value;
  }
  searchToolsOptIn(): boolean {
    return this.#searchToolsOptIn;
  }
  replaceSearchToolsOptIn(value: boolean): void {
    this.#searchToolsOptIn = value;
  }
  todoToolsOptIn(): boolean {
    return this.#todoToolsOptIn;
  }
  replaceTodoToolsOptIn(value: boolean): void {
    this.#todoToolsOptIn = value;
  }
  toolsOmittedByLaunchList(): Set<unknown> {
    return this.#toolsOmittedByLaunchList;
  }
  replaceToolsOmittedByLaunchList(value: Set<unknown>): void {
    this.#toolsOmittedByLaunchList = value;
  }
  wizardOperatorToolsEnabled(): boolean {
    return this.#wizardOperatorToolsEnabled;
  }
  replaceWizardOperatorToolsEnabled(value: boolean): void {
    this.#wizardOperatorToolsEnabled = value;
  }
  runnerDeclaredNestedRepositoryDiff(): boolean {
    return this.#runnerDeclaredNestedRepositoryDiff;
  }
  replaceRunnerDeclaredNestedRepositoryDiff(value: boolean): void {
    this.#runnerDeclaredNestedRepositoryDiff = value;
  }
  runnerDeclaredNoRepositoryCheckedOut(): boolean {
    return this.#runnerDeclaredNoRepositoryCheckedOut;
  }
  replaceRunnerDeclaredNoRepositoryCheckedOut(value: boolean): void {
    this.#runnerDeclaredNoRepositoryCheckedOut = value;
  }
  runnerDeclaredFreshMachinePerSession(): boolean {
    return this.#runnerDeclaredFreshMachinePerSession;
  }
  replaceRunnerDeclaredFreshMachinePerSession(value: boolean): void {
    this.#runnerDeclaredFreshMachinePerSession = value;
  }
  pollEventIngress(): string {
    return this.#pollEventIngress;
  }
  markPollEventIngress(value: string): void {
    this.#pollEventIngress = value;
  }
  ownEventDeliveryRequested(): boolean {
    return this.#ownEventDeliveryRequestedFlag && !this.#ownEventDeliveryHeld;
  }
  replaceOwnEventDeliveryHeld(held: boolean): void {
    this.#ownEventDeliveryHeld = held;
  }
  markOwnEventDeliveryRequested(): void {
    this.#ownEventDeliveryRequestedFlag = true;
  }
  sdkAgentProgressSummariesEnabled(): boolean {
    return this.#sdkAgentProgressSummariesEnabled;
  }
  replaceSdkAgentProgressSummariesEnabled(value: boolean): void {
    this.#sdkAgentProgressSummariesEnabled = value;
  }
  sessionPersistenceDisabled(): boolean {
    return this.#sessionPersistenceDisabled;
  }
  replaceSessionPersistenceDisabled(value: boolean): void {
    this.#sessionPersistenceDisabled = value;
  }
  diskless(): boolean {
    return this.#diskless;
  }
  replaceDiskless(value: boolean): void {
    this.#diskless = value;
  }
  ccrSessionUrl(): string | undefined {
    return this.#ccrSessionUrl;
  }
  replaceCcrSessionUrl(value: string | undefined): void {
    this.#ccrSessionUrl = value;
  }
  ccrDerivedSurface(): unknown {
    return this.#ccrDerivedSurface;
  }
  replaceCcrDerivedSurface(value: unknown): void {
    this.#ccrDerivedSurface = value;
  }
  autoCompactWindowSurface(): unknown {
    return this.#autoCompactWindowSurface;
  }
  replaceAutoCompactWindowSurface(value: unknown): void {
    this.#autoCompactWindowSurface = value;
  }
  wrapUpOffered(): boolean {
    return this.#wrapUpOffered;
  }
  replaceWrapUpOffered(value: boolean): void {
    this.#wrapUpOffered = value;
  }
  entrypointOnRequests(): unknown {
    return this.#entrypointOnRequests;
  }
  replaceEntrypointOnRequests(value: unknown): void {
    this.#entrypointOnRequests = value;
  }
  coworkEnrollment(): unknown {
    return this.#coworkEnrollment;
  }
  replaceCoworkEnrollment(value: unknown): void {
    this.#coworkEnrollment = value;
  }
  toolsMachine(): ToolsMachine {
    return this.#toolsMachine;
  }
  replaceToolsMachine(value: ToolsMachine): void {
    this.#toolsMachine = value;
  }
  sessionBypassPermissionsMode(): boolean {
    return this.#sessionBypassPermissionsMode;
  }
  replaceSessionBypassPermissionsMode(value: boolean): void {
    this.#sessionBypassPermissionsMode = value;
  }
  disableSlashCommands(): boolean {
    return this.#disableSlashCommands;
  }
  replaceDisableSlashCommands(value: boolean): void {
    this.#disableSlashCommands = value;
  }
  disableFileMentions(): boolean {
    return this.#disableFileMentions;
  }
  replaceDisableFileMentions(value: boolean): void {
    this.#disableFileMentions = value;
  }
  sessionUploadsDir(): SessionUploadsDir | null {
    return this.#sessionUploadsDir;
  }
  replaceSessionUploadsDir(value: SessionUploadsDir | null): void {
    this.#sessionUploadsDir = value;
  }
  localUploadsRoot(): SessionUploadsDir | null {
    return this.#localUploadsRoot;
  }
  replaceLocalUploadsRoot(value: SessionUploadsDir | null): void {
    this.#localUploadsRoot = value;
  }
  mayForwardHomeSettings(): boolean {
    return this.#mayForwardHomeSettings;
  }
  replaceMayForwardHomeSettings(value: boolean): void {
    this.#mayForwardHomeSettings = value;
  }
  homeSettingsHostConsent(): unknown {
    return this.#homeSettingsHostConsent;
  }
  replaceHomeSettingsHostConsent(value: unknown): void {
    this.#homeSettingsHostConsent = value;
  }
  scheduledTasksEnabled(): boolean {
    return this.#scheduledTasksEnabled;
  }
  replaceScheduledTasksEnabled(value: boolean): void {
    const firstEnable = value && !this.#scheduledTasksEnabled;
    this.#scheduledTasksEnabled = value;
    if (firstEnable) this.#scheduledTasksChanged.emit();
  }
  onScheduledTasksEnabled(listener: (...args: unknown[]) => void): () => void {
    return this.#scheduledTasksChanged.subscribe(listener);
  }
  initJsonSchema(): unknown {
    return this.#initJsonSchema;
  }
  replaceInitJsonSchema(value: unknown): void {
    this.#initJsonSchema = value;
  }
  cliSessionConfigCarried(): boolean {
    return this.#cliSessionConfigCarried;
  }
  replaceCliSessionConfigCarried(value: boolean): void {
    this.#cliSessionConfigCarried = value;
  }
  forkRestrictedLaunchConfig(): boolean {
    return this.#forkRestrictedLaunchConfig;
  }
  replaceForkRestrictedLaunchConfig(value: boolean): void {
    this.#forkRestrictedLaunchConfig = value;
  }
  forkReplayLaunchConfig(): Record<string, unknown> {
    return this.#forkReplayLaunchConfig;
  }
  spareClaimState(): string {
    return this.#spareClaimState;
  }
  replaceSpareClaimState(value: string): void {
    this.#spareClaimState = value;
  }
  spareParkedAtMs(): number | undefined {
    return this.#spareParkedAtMs;
  }
  replaceSpareParkedAtMs(value: number | undefined): void {
    this.#spareParkedAtMs = value;
  }
  replaceForkReplayLaunchConfig(value: Record<string, unknown>): void {
    this.#forkReplayLaunchConfig = value;
  }
  projectConfigRoot(): unknown {
    return this.#projectConfigRoot;
  }
  replaceProjectConfigRoot(value: unknown): void {
    this.#projectConfigRoot = value;
  }

  reset(): void {
    this.#isInteractive = false;
    this.#isInteractivityDecided = false;
    this.#isNoDialogLaunch = false;
    this.#printOutputFormat = null;
    this.#spareClaimState = "none";
    this.#spareParkedAtMs = undefined;
    this.#thinkingDisplayExplicit = false;
    this.#permissionPromptToolName = undefined;
    this.#hasStreamingInput = false;
    this.#singleShotPrintSession = false;
    this.#printInputClosed = false;
    this.#modelOverrideOptOutForSession = false;
    this.#rendererMode = undefined;
    this.#strictToolResultPairing = false;
    this.#restrictedSession = false;
    this.#workspaceRestrictionState = null;
    this.replaceWorkspaceRestrictionUnsubscribe(null);
    this.#restrictedWorkspaceRoots = new Map();
    this.#clientType = "cli";
    this.#sessionStartType = "fresh";
    this.#questionPreviewFormat = undefined;
    this.#extendedQuestionsEnabled = false;
    this.#questionOptionDescriptionsOptional = false;
    this.#replConfigArgv = [];
    this.#userMsgOptIn = false;
    this.#searchToolsOptIn = false;
    this.#todoToolsOptIn = false;
    this.#toolsOmittedByLaunchList = new Set();
    this.#wizardOperatorToolsEnabled = false;
    this.#runnerDeclaredNestedRepositoryDiff = false;
    this.#runnerDeclaredNoRepositoryCheckedOut = false;
    this.#runnerDeclaredFreshMachinePerSession = false;
    this.#pollEventIngress = "none";
    this.#ownEventDeliveryRequestedFlag = false;
    this.#ownEventDeliveryHeld = false;
    this.#sdkAgentProgressSummariesEnabled = false;
    this.#sessionPersistenceDisabled = false;
    this.#diskless = false;
    this.#ccrSessionUrl = undefined;
    this.#ccrDerivedSurface = undefined;
    this.#autoCompactWindowSurface = undefined;
    this.#wrapUpOffered = false;
    this.#entrypointOnRequests = undefined;
    this.#coworkEnrollment = undefined;
    this.#toolsMachine = undefined;
    this.#sessionBypassPermissionsMode = false;
    this.#disableSlashCommands = false;
    this.#disableFileMentions = false;
    this.#sessionUploadsDir = null;
    this.#localUploadsRoot = null;
    this.#mayForwardHomeSettings = true;
    this.#homeSettingsHostConsent = null;
    this.#scheduledTasksEnabled = false;
    this.#initJsonSchema = null;
    this.#cliSessionConfigCarried = false;
    this.#forkRestrictedLaunchConfig = false;
    this.#forkReplayLaunchConfig = {};
    this.#projectConfigRoot = null;
  }
}
