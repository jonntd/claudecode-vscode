/**
 * commandDenyPatterns —— git/gh 命令拒绝 glob + remote-control/bridge 状态单例
 * （原始模块 `mke` / `Ske` / `Eke`）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [28389-28424]  fke/Ig（glob → Bash()/PowerShell() 双展开配对助手）+
 *                    `$f`/`mS`/`Dg` 提示语常量声明
 *   - [28425-28644]  mke 模块体：8 组拒绝 glob（FKt/$Kt/BKt/HKt/jKt/zKt/GKt/WKt，
 *                    共 56 条，逐字保留）+ 8 条拒绝说明模板（KKt/qKt/VKt/YKt/
 *                    ZKt/XKt/JKt/QKt）+ `tVr` 拒绝映射（Object.fromEntries）
 *   - [28576-28644]  hke（入站过滤状态）/ gke（antproto peer 状态）/ _ke（已读
 *                    回执）/ yke（repo checkout 元数据）/ bke（remote-control 总
 *                    状态）五个状态单例类 + Kwe 顺序互斥锁
 *   - [28645-28648]  Ske/Eke 模块 init：`sVr = new lt(() => new bke())`
 *
 * 依赖注入说明：
 *   - `lt`（per-key 惰性单例，bundle [1040-1049]）与 `Kwe`（promise 链互斥锁，
 *     bundle [25803-25818]）按 1:1 同体重建于本文件（二者为通用基建，不属于
 *     本区间，但被本区间的单例直接消费）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   fke  → expandCommandGlobs        Ig   → pairGlobsWithMessage
 *   $f   → SKILL_ACTIVE_TEXT         mS   → RAW_TEXT_MATCH_NOTE
 *   Dg   → EXPLICIT_REQUEST_NOTE
 *   FKt  → GIT_COMMIT_DENY_GLOBS     KKt  → GIT_COMMIT_DENY_MESSAGE
 *   $Kt  → GIT_PUSH_DENY_GLOBS       qKt  → GIT_PUSH_DENY_MESSAGE
 *   BKt  → GH_PR_CREATE_DENY_GLOBS   VKt  → GH_PR_CREATE_DENY_MESSAGE
 *   HKt  → GH_PR_CREATE_BASE_DENY_GLOBS（仅 PowerShell 键）
 *                                    YKt  → GH_PR_CREATE_BASE_DENY_MESSAGE
 *   WKt  → GH_PR_EDIT_DENY_GLOBS     ZKt  → GH_PR_EDIT_DENY_MESSAGE
 *   jKt  → GIT_OUTPUT_DENY_GLOBS     XKt  → GIT_OUTPUT_DENY_MESSAGE
 *   zKt  → GIT_CHECKOUT_DENY_GLOBS   JKt  → GIT_CHECKOUT_DENY_MESSAGE
 *   GKt  → GIT_ADD_DENY_GLOBS        QKt  → GIT_ADD_DENY_MESSAGE
 *   tVr  → COMMAND_DENY_MESSAGES
 *   Kwe  → createSequentialMutex
 *   lt   → PerKeyLazy
 *   hke  → InboundFilterState        gke  → AntprotoPeerState
 *   _ke  → InboundReadReceipts       yke  → RepoCheckoutsMeta
 *   bke  → RemoteControlState        sVr  → remoteControlStateSingleton
 *   Ske/Eke → （模块 init，见文末）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 8 组 glob 数组逐字一致（56 条；HKt 仅展开为 `PowerShell(...)` 键，
 *     其余 54 条按 fke 展开为 `Bash(glob)` + `PowerShell(glob)` 两键，合计 110 键）
 *   - 8 条说明模板逐字一致（含 ${SKILL_ACTIVE_TEXT} / RAW_TEXT_MATCH_NOTE /
 *     EXPLICIT_REQUEST_NOTE 的插值位置）
 *   - bke/gke/hke/_ke/yke 全部字段名、初值与 reset 助手逐字段一致
 */

// ============================================================================
// 通用基建同体副本（lt @1040-1049、Kwe @25803-25818）
// ============================================================================

/** `lt`（@1040-1049）：按 key（WeakMap，须为对象）惰性创建并缓存单例。 */
export class PerKeyLazy<T> {
  private readonly factory: () => T;
  private readonly instances = new WeakMap<object, T>();

  constructor(factory: () => T) {
    this.factory = factory;
  }

  of(key: object): T {
    let instance = this.instances.get(key);
    if (instance !== void 0) return instance;
    let created = this.factory();
    this.instances.set(key, created, );
    return created;
  }
}

/** `Kwe`（@25803-25818）：promise 链顺序互斥锁 —— acquire() 返回释放函数。 */
export function createSequentialMutex(): { acquire(): Promise<() => void> } {
  let tail = Promise.resolve();
  return {
    acquire() {
      let release: () => void = () => {};
      let gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let previous = tail;
      tail = gate;
      return previous.then(() => release);
    },
  };
}

// ============================================================================
// glob → 命令键展开助手（fke @28389-28391、Ig @28400-28402）
// ============================================================================

/** `fke`（@28389-28391）：每条 glob 展开为 `Bash(glob)` 与 `PowerShell(glob)` 两键。 */
function expandCommandGlobs(globs: readonly string[]): string[] {
  return globs.flatMap((glob) => [`Bash(${glob})`, `PowerShell(${glob})`]);
}

/** `Ig`（@28400-28402）：glob 组与拒绝说明配对成 [键, 说明] 对。 */
function pairGlobsWithMessage(globs: readonly string[], message: string): [string, string][] {
  return expandCommandGlobs(globs).map((key) => [key, message]);
}

// ============================================================================
// 提示语常量（$f/mS/Dg @28411-28414，逐字）
// ============================================================================

/** `$f`（@28411） */
export const SKILL_ACTIVE_TEXT = "A skill active in this turn";
/** `mS`（@28412-28413） */
export const RAW_TEXT_MATCH_NOTE =
  "The match is on the raw command text (case-insensitive in PowerShell, so a lowercase short flag can trip an uppercase one), so message, body or path text that merely contains one of these fragments trips it too; reword that text if so.";
/** `Dg`（@28414） */
export const EXPLICIT_REQUEST_NOTE =
  "If the user explicitly asked for the refused form, say it cannot run inside this skill instead of substituting something else or routing it through another tool.";

// ============================================================================
// 拒绝 glob（mke @28425-28496，逐字）
// ============================================================================

/** `FKt`：git commit 拒绝（11 条） */
export const GIT_COMMIT_DENY_GLOBS: readonly string[] = [
  "git commit *--fil*",
  "git commit * -F*",
  "git commit *--te*",
  "git commit * -t*",
  "git commit *--pathspec-fr*",
  "git commit *--no-veri*",
  "git commit *--no-g*",
  "git commit *--am*",
  "git commit *--allow-empty*",
  "git commit *--reu*",
  "git commit *--ree*",
];

/** `$Kt`：git push 拒绝（17 条） */
export const GIT_PUSH_DENY_GLOBS: readonly string[] = [
  "git push *--force*",
  "git push * -f*",
  "git push *--de*",
  "git push * -d*",
  "git push * :**",
  'git push *":**',
  "git push *':**",
  "git push * +*",
  'git push *"+*',
  "git push *'+*",
  "git push *--pu*",
  "git push * -o*",
  "git push *--m*",
  "git push *--pru*",
  "git push *--no-veri*",
  "git push *--rece*",
  "git push *--e*",
];

/** `BKt`：gh pr create 拒绝（7 条） */
export const GH_PR_CREATE_DENY_GLOBS: readonly string[] = [
  "gh pr create *--repo*",
  "gh pr create * -R*",
  "gh pr create *--body-file*",
  "gh pr create * -F*",
  "gh pr create *--head*",
  "gh pr create * -H*",
  "gh pr create *--recover*",
];

/** `HKt`：gh pr create --base 拒绝（2 条；仅注册为 PowerShell 键） */
export const GH_PR_CREATE_BASE_DENY_GLOBS: readonly string[] = [
  "gh pr create *--base*",
  "gh pr create * -B*",
];

/** `jKt`：git 任意子命令 --output 拒绝（1 条） */
export const GIT_OUTPUT_DENY_GLOBS: readonly string[] = ["git *--output*"];

/** `zKt`：git checkout --force 拒绝（2 条） */
export const GIT_CHECKOUT_DENY_GLOBS: readonly string[] = ["git checkout *--f*", "git checkout * -f*"];

/** `GKt`：git add --force/--chmod 拒绝（6 条） */
export const GIT_ADD_DENY_GLOBS: readonly string[] = [
  "git add --f*",
  "git add * --f*",
  "git add -f*",
  "git add * -f*",
  "git add --c*",
  "git add * --c*",
];

/** `WKt`：gh pr edit 拒绝（10 条） */
export const GH_PR_EDIT_DENY_GLOBS: readonly string[] = [
  "gh pr edit *--repo*",
  "gh pr edit -R*",
  "gh pr edit * -R*",
  "gh pr edit *--body-file*",
  "gh pr edit -F*",
  "gh pr edit * -F*",
  "gh pr edit *--base*",
  "gh pr edit -B*",
  "gh pr edit * -B*",
  "gh pr edit http*",
];

// ============================================================================
// 拒绝说明模板（KKt..QKt @28497-28506，逐字）
// ============================================================================

/** `KKt` */
export const GIT_COMMIT_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} refuses \`git commit\` options that read the message from a file or template, skip hooks, amend, reuse a message or allow an empty commit (tokens starting \`--fil\`, \`--te\`, \`--pathspec-fr\`, \`--no-veri\`, \`--no-g\`, \`--am\`, \`--allow-empty\`, \`--reu\`, \`--ree\`, \` -F\`, \` -t\`). The option is refused, not the commit: pass the message inline with \`-m\` as the skill's example shows. ${RAW_TEXT_MATCH_NOTE} ${EXPLICIT_REQUEST_NOTE}`;

/** `qKt` */
export const GIT_PUSH_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} refuses \`git push\` forms that force, delete, mirror or prune refs, set push options, skip the pre-push hook or name a receive-pack (tokens starting \`--force\`, \` -f\`, \` +\`, \`--de\`, \` -d\`, \` :\`, \`--m\`, \`--pru\`, \`--pu\`, \` -o\`, \`--no-veri\`, \`--rece\`, \`--e\`). A plain push of the branch to the configured remote is fine. The match is on the raw command text, so a ref name containing one of these fragments trips it too; tell the user rather than rewriting the command to slip past. ${EXPLICIT_REQUEST_NOTE}`;

/** `VKt` */
export const GH_PR_CREATE_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} runs \`gh pr create\` only in its instructed form and refuses \`--repo\`/\`-R\`, \`--head\`/\`-H\`, \`--body-file\`/\`-F\` and \`--recover\` on it. The option is refused, not opening the pull request: re-run it with the title and body passed inline as the skill's example shows; that retry is the intended fix, not a workaround. ${RAW_TEXT_MATCH_NOTE} ${EXPLICIT_REQUEST_NOTE}`;

/** `YKt`（仅 PowerShell 键） */
export const GH_PR_CREATE_BASE_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} refuses \`--base\`/\`-B\` on \`gh pr create\` in PowerShell, where the \`-b\` short form of \`--body\` trips it too: spell it \`--body\`. The option is refused, not opening the pull request: if the default branch is the intended target, re-run it without \`--base\`, with the title and body passed inline as the skill's example shows, and the pull request opens against it. ${RAW_TEXT_MATCH_NOTE} ${EXPLICIT_REQUEST_NOTE}`;

/** `ZKt` */
export const GH_PR_EDIT_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} refuses \`gh pr edit\` with \`--repo\`/\`-R\`, \`--body-file\`/\`-F\`, \`--base\`/\`-B\` or a URL selector: edit the current branch's PR with the title and body passed inline and no selector. ${RAW_TEXT_MATCH_NOTE} ${EXPLICIT_REQUEST_NOTE}`;

/** `XKt` */
export const GIT_OUTPUT_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} refuses \`--output\` on git commands (it writes to an arbitrary path): drop it and read stdout. ${RAW_TEXT_MATCH_NOTE}`;

/** `JKt` */
export const GIT_CHECKOUT_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} refuses \`git checkout\` with \`--force\`/\`-f\` (tokens starting \`--f\` or \` -f\`): create the branch with a plain \`git checkout -b\`. The match is on the raw command text, so a branch name containing \`--f\` trips it too. ${EXPLICIT_REQUEST_NOTE}`;

/** `QKt` */
export const GIT_ADD_DENY_MESSAGE = `${SKILL_ACTIVE_TEXT} refuses \`git add\` with \`--force\`/\`-f\` (it stages ignored files such as \`.env\`) or \`--chmod\` (tokens starting \`--f\`, \`-f\`, \`--c\`): stage the paths by name without the option. ${RAW_TEXT_MATCH_NOTE} ${EXPLICIT_REQUEST_NOTE}`;

// ============================================================================
// 拒绝映射（tVr @28507-28517）
// ============================================================================

/** `tVr`：命令键 → 拒绝说明。 */
export const COMMAND_DENY_MESSAGES: Readonly<Record<string, string>> = Object.fromEntries([
  ...pairGlobsWithMessage(GIT_COMMIT_DENY_GLOBS, GIT_COMMIT_DENY_MESSAGE),
  ...pairGlobsWithMessage(GIT_PUSH_DENY_GLOBS, GIT_PUSH_DENY_MESSAGE),
  ...pairGlobsWithMessage(GH_PR_CREATE_DENY_GLOBS, GH_PR_CREATE_DENY_MESSAGE),
  ...GH_PR_CREATE_BASE_DENY_GLOBS.map((glob) => [`PowerShell(${glob})`, GH_PR_CREATE_BASE_DENY_MESSAGE]),
  ...pairGlobsWithMessage(GH_PR_EDIT_DENY_GLOBS, GH_PR_EDIT_DENY_MESSAGE),
  ...pairGlobsWithMessage(GIT_OUTPUT_DENY_GLOBS, GIT_OUTPUT_DENY_MESSAGE),
  ...pairGlobsWithMessage(GIT_CHECKOUT_DENY_GLOBS, GIT_CHECKOUT_DENY_MESSAGE),
  ...pairGlobsWithMessage(GIT_ADD_DENY_GLOBS, GIT_ADD_DENY_MESSAGE),
]);

// ============================================================================
// 入站消息过滤状态（hke @28576-28600）
// ============================================================================

/** 通知窗口计数（`commandDropNoticeWindow` / `messageDropNoticeWindow` 的形状）。 */
interface DropNoticeWindow {
  start: number;
  count: number;
}

/** `hke`（@28576-28600）：入站请求 id 去重/丢包上报的瞬态窗口状态。 */
export class InboundFilterState {
  filterPolicy: unknown = void 0;
  dropNotifier: unknown = void 0;
  senderDropWriter: unknown = void 0;
  malformedConfigReported = false;
  knownInboundRequestIds = new Set<string>();
  knownOutboundRequestIds = new Set<string>();
  automatedOutboundRequestIds = new Set<string>();
  deviceOutboundRequestIds = new Set<string>();
  elicitationOutboundRequestIds = new Set<string>();
  hostAskOutboundRequestIds = new Set<string>();
  resolvedPromptRequestIds = new Set<string>();
  recentDropEventIds = new Set<string>();
  commandDropNoticeWindow: DropNoticeWindow = { start: 0, count: 0 };
  messageDropNoticeWindow: DropNoticeWindow = { start: 0, count: 0 };
  reportedStrayDropCodes = new Set<string>();
  reportedCloudWorkerCodes = new Set<string>();

  /** `clearWindowsForTesting`（@28590-28599）：清空全部窗口集合与计数。 */
  clearWindowsForTesting(): void {
    this.knownInboundRequestIds.clear();
    this.knownOutboundRequestIds.clear();
    this.automatedOutboundRequestIds.clear();
    this.deviceOutboundRequestIds.clear();
    this.elicitationOutboundRequestIds.clear();
    this.hostAskOutboundRequestIds.clear();
    this.resolvedPromptRequestIds.clear();
    this.recentDropEventIds.clear();
    this.commandDropNoticeWindow.start = 0;
    this.commandDropNoticeWindow.count = 0;
    this.messageDropNoticeWindow.start = 0;
    this.messageDropNoticeWindow.count = 0;
  }

  /** `resetForTesting`（@28601-28607）：连同策略/通知器/上报位一并复位。 */
  resetForTesting(): void {
    this.filterPolicy = void 0;
    this.dropNotifier = void 0;
    this.senderDropWriter = void 0;
    this.malformedConfigReported = false;
    this.clearWindowsForTesting();
    this.reportedStrayDropCodes.clear();
    this.reportedCloudWorkerCodes.clear();
  }
}

// ============================================================================
// antproto peer 状态（gke @28608-28631）
// ============================================================================

/** `gke`（@28608-28631）：remote-control antproto 订阅/身份/游标的全部瞬态槽位。 */
export class AntprotoPeerState {
  outboundPeers = new Set<string>();
  outboundPosts = new Set<string>();
  subscriberStarted = false;
  subscriberStopping = false;
  liveSocket: unknown = null;
  enqueuePeerMessage: unknown = null;
  getCurrentMode: unknown = null;
  enqueueReceiveNotice: unknown = null;
  connectFailureStreak: unknown = null;
  outageWakeSent = false;
  identity: unknown = null;
  identityResolved: unknown = null;
  identityFailedClosed: unknown = null;
  stagedReceiveState: unknown = null;
  inboundRefused: unknown = null;
  restoredPeers = new Map<string, unknown>();
  repliesAwaitingConsent = new Map<string, unknown>();
  resumeCursor: unknown = null;
  resumeSeedUs: unknown = null;
  lastCursor: unknown = null;
  entriesInFlight = 0;
  replyAwaitsPublish = false;
  lastArmedSendAtMs: number | null = null;
  onReceiveStateChanged: unknown = null;
}

// ============================================================================
// 入站已读回执（_ke @28632-28638）
// ============================================================================

/** `_ke`（@28632-28638）：按 peer 暂存的已读回执与结算记录。 */
export class InboundReadReceipts {
  held = new Map<string, unknown>();
  settled: unknown[] = [];
  reporter: unknown = void 0;
  sessionId: unknown = void 0;

  /** `resetForTesting`（@28637-28638） */
  resetForTesting(): void {
    this.held.clear();
    this.settled.length = 0;
    this.reporter = void 0;
    this.sessionId = void 0;
  }
}

// ============================================================================
// repo checkout 元数据（yke @28639-28644）
// ============================================================================

/** `yke`（@28639-28644）：checkout/基线分支元数据镜像（bridged 会话侧）。 */
export class RepoCheckoutsMeta {
  checkouts: unknown = null;
  baseRefs: unknown = null;
  onMetadataChanged: unknown = null;
  lastEmittedBranches: Record<string, unknown> = {};

  /** `reset`（@28643-28644） */
  reset(): void {
    this.checkouts = null;
    this.baseRefs = null;
    this.onMetadataChanged = null;
    this.lastEmittedBranches = {};
  }
}

// ============================================================================
// remote-control 总状态（bke @28646-28645 → 类体 @28575 起的字段清单）
// ============================================================================

/**
 * `bke`（@28646-28645 区段，即 28646 前的类定义 @28575-28644 之后半段）：
 * remote-control/bridge 的全部共享可变状态。每个 host 一个实例
 * （见 remoteControlStateSingleton）。
 */
export class RemoteControlState {
  attestation = new InboundFilterState();
  replHandle: unknown = null;
  sdkHostedHandle: unknown = null;
  projectFilesDoor: unknown = null;
  supervisedBridgeSession: unknown = null;
  peerIdentityKey: unknown = null;
  walkCredentialKey: unknown = null;
  retiredHandles = new WeakSet<object>();
  lastReportedPermissionMode: unknown = void 0;
  lastKnownPermissionMode: unknown = void 0;
  lastReportedEffort: unknown = void 0;
  lastKnownEffort: unknown = void 0;
  lastReportedUltracodeActive: unknown = void 0;
  lastKnownUltracodeActive: unknown = void 0;
  lastKnownEffortRequestId: unknown = void 0;
  lastReportedModel: unknown = void 0;
  lastKnownModel: unknown = void 0;
  contextUsageMirror: unknown = void 0;
  tokenUsageMirror: unknown = void 0;
  lastReportedArtifacts: unknown = void 0;
  lastKnownArtifacts: unknown = void 0;
  artifactsEgressSuppressed: unknown = void 0;
  lastReportedCrossSessionInbound: unknown = void 0;
  lastKnownCrossSessionInbound: unknown = void 0;
  lastKnownPostTurnSummary: unknown = void 0;
  remoteEgressSuppressed: unknown = null;
  lastRateLimitMirror: unknown = void 0;
  dropSenderWriterByHandle = new WeakMap<object, unknown>();
  livePreviewByHandle = new WeakMap<object, unknown>();
  isLivePreviewOffByPerson = false;
  livePreviewEndedShares: unknown[] = [];
  antproto = new AntprotoPeerState();
  bridgeStateFramesGate: unknown = void 0;
  cseShimGate: unknown = void 0;
  placeholderWriteChain: Promise<void> = Promise.resolve();
  placeholderSweepStarted = false;
  rcActiveImpressionRecorded = false;
  verboseRcActive: unknown = void 0;
  teleportedSessionIds = new Set<string>();
  nameTagWriteChain: Promise<void> = Promise.resolve();
  latestAppliedName = new Map<string, unknown>();
  connectTimeName = new Map<string, unknown>();
  diagnosticPolicyKick: unknown = void 0;
  bearerPlanFetch: unknown = void 0;
  remoteControlLockReason: unknown = void 0;
  uploadLimitTold: unknown = void 0;
  sessionUploadRoute: unknown = void 0;
  uploadResends: { underWay: number; lastFailedAtMs: number | undefined } = {
    underWay: 0,
    lastFailedAtMs: void 0,
  };
  imageScaleLock = createSequentialMutex();
  historySpoolDir: unknown = null;
  historyPrefetchEntries = new Map<string, unknown>();
  repoCheckouts = new RepoCheckoutsMeta();
  inboundReadReceipts = new InboundReadReceipts();
}

/** `sVr`（@28647-28647）：按 host 惰性的 RemoteControlState 单例。 */
export const remoteControlStateSingleton = new PerKeyLazy<RemoteControlState>(() => new RemoteControlState());
