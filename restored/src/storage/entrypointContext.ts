/**
 * entrypointContext.ts —— 会话入口（entrypoint）白名单与来源上下文状态类。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [25639-25644]  remote_cowork 触发入口名        n3  → REMOTE_COWORK_TRIGGER_ENTRYPOINTS（Uwe 模块）
 *   - [25645-25675]  全量 entrypoint 白名单          Fwe → ENTRYPOINT_ALLOWLIST（$we 模块，27 条逐字还原）
 *   - [25675-25678]  装配依赖                        Bwe（al/hy，见省略清单）
 *   - [25680-25682]  remote 前缀判定                 bzt → isRemoteEntrypointPrefix
 *   - [25682-25764]  会话来源上下文状态类            Hwe → EntrypointContext（20 个字段 + 20 个 setter）
 *   - [25765-25774]  r3 模块装配                     wzr/Czr/xzr/Szt/Azr/Tzr（r3）
 *
 * 原始压缩符号 → 新命名对照：
 *   n3   → REMOTE_COWORK_TRIGGER_ENTRYPOINTS      Fwe  → ENTRYPOINT_ALLOWLIST
 *   Bwe  → （装配模块）                            bzt  → isRemoteEntrypointPrefix
 *   Hwe  → EntrypointContext                       wzr  → KNOWN_ENTRYPOINTS
 *   Czr  → REMOTE_COWORK_TRIGGER_SET               xzr  → entrypointContextMemo（lt → PerObjectMemo）
 *   Szt  → GUI_HOST_ENTRYPOINTS                    Azr  → REMOTE_GUI_HOST_ENTRYPOINTS
 *   Tzr  → HOST_TRIGGER_ENTRYPOINTS                r3   → （本模块装配，随 import 生效）
 *   lt   → PerObjectMemo（../core/noWorkingDirError）Ns  → hostStateOf（../core/sessionContext）
 *
 * [还原省略] Bwe 模块的 al()/hy()、r3 装配中的 Zt()/TP()/Qo() 为其他批次的模块
 * 依赖声明（模块加载顺序副作用），对纯数据/状态类无行为影响，不在此导入。
 */

import { PerObjectMemo } from "../core/noWorkingDirError";
import { hostStateOf } from "../core/sessionContext";

/** [25639-25644] n3：remote_cowork 的触发入口名（Uwe 模块）。 */
export const REMOTE_COWORK_TRIGGER_ENTRYPOINTS: string[] = [
  "remote_cowork",
  "remote_cowork_trigger",
];

/** [25645-25675] Fwe：entrypoint 全量白名单（$we 模块；27 条，键值恒为 true，逐字还原）。 */
export const ENTRYPOINT_ALLOWLIST: Record<string, boolean> = {
  "cli": true,
  "mcp": true,
  "sdk-cli": true,
  "sdk-ts": true,
  "sdk-py": true,
  "bench": true,
  "claude-vscode": true,
  "claude-code-github-action": true,
  "local-agent": true,
  "local_agent": true,
  "claude-desktop": true,
  "remote": true,
  "remote_baku": true,
  "remote_cowork": true,
  "remote_trigger": true,
  "remote_cowork_trigger": true,
  "remote_desktop": true,
  "remote_mobile": true,
  "remote_projects": true,
  "claude_in_slack": true,
  "claude-in-slack": true,
  "claude-in-teams": true,
  "claude-desktop-3p": true,
  "claude-security": true,
  "ssh-remote": true,
  "claude-coworker": true,
  "claude-coworker-terminal": true,
};

/** [25680-25682] bzt：入口名是否以 "remote" 开头（可选链 + 严格相等，控制流忠实）。 */
export function isRemoteEntrypointPrefix(entrypoint: string | undefined): boolean {
  return entrypoint?.startsWith("remote") === true;
}

/**
 * [25682-25764] Hwe → EntrypointContext：会话来源上下文状态类。
 * 每个字段都有对应的 setXXX 写入器；仅 setRemoteRelayMark 做 OR 累积。
 */
export class EntrypointContext {
  entrypoint: string | undefined = undefined;
  interactive = false;
  spawnedByAttendedSession: boolean | undefined = undefined;
  childSession = false;
  hasRemoteSessionOrContainerId = false;
  claudecode = false;
  hostManagedRunnerChild = false;
  coworkFrameArtifacts = false;
  hostScheduledRun = false;
  desktopSkillSwitches = false;
  desktopConnectorNames = false;
  hostUnattendedGrant: unknown = undefined;
  chromeTabGroupKey: unknown = undefined;
  hostAssignedGroup: unknown = undefined;
  hostGuest: unknown = undefined;
  hostTestVm: unknown = undefined;
  hostSkillCatalog: unknown = undefined;
  desktopSkillsPluginDir: unknown = undefined;
  remoteControlOwnerDeclared = false;
  remoteRelayMark: unknown = undefined;

  setEntrypoint(entrypoint: unknown): void {
    this.entrypoint = entrypoint as string | undefined;
  }

  setInteractive(interactive: boolean): void {
    this.interactive = interactive;
  }

  setSpawnedByAttendedSession(value: unknown): void {
    this.spawnedByAttendedSession = value as boolean | undefined;
  }

  setChildSession(value: boolean): void {
    this.childSession = value;
  }

  setHasRemoteSessionOrContainerId(value: boolean): void {
    this.hasRemoteSessionOrContainerId = value;
  }

  setClaudecode(value: boolean): void {
    this.claudecode = value;
  }

  setHostManagedRunnerChild(value: boolean): void {
    this.hostManagedRunnerChild = value;
  }

  setCoworkFrameArtifacts(value: boolean): void {
    this.coworkFrameArtifacts = value;
  }

  setHostScheduledRun(value: boolean): void {
    this.hostScheduledRun = value;
  }

  setDesktopSkillSwitches(value: boolean): void {
    this.desktopSkillSwitches = value;
  }

  setDesktopConnectorNames(value: boolean): void {
    this.desktopConnectorNames = value;
  }

  setHostUnattendedGrant(value: unknown): void {
    this.hostUnattendedGrant = value;
  }

  setChromeTabGroupKey(value: unknown): void {
    this.chromeTabGroupKey = value;
  }

  setHostSkillCatalog(value: unknown): void {
    this.hostSkillCatalog = value;
  }

  setDesktopSkillsPluginDir(value: unknown): void {
    this.desktopSkillsPluginDir = value;
  }

  setRemoteControlOwnerDeclared(value: boolean): void {
    this.remoteControlOwnerDeclared = value;
  }

  /** [25755-25757] OR 累积：一旦为真保持为真。 */
  setRemoteRelayMark(value: unknown): void {
    this.remoteRelayMark = this.remoteRelayMark === true || value;
  }

  setHostGuest(value: unknown): void {
    this.hostGuest = value;
  }

  setHostTestVm(value: unknown): void {
    this.hostTestVm = value;
  }

  setHostAssignedGroup(value: unknown): void {
    this.hostAssignedGroup = value;
  }
}

// ---------------------------------------------------------------------------
// [25765-25774] r3 模块装配（wzr/Czr/xzr/Szt/Azr/Tzr）
// ---------------------------------------------------------------------------

/** wzr：白名单键集合。 */
export const KNOWN_ENTRYPOINTS: Set<string> = new Set(Object.keys(ENTRYPOINT_ALLOWLIST));

/** Czr：remote_cowork 触发入口集合。 */
export const REMOTE_COWORK_TRIGGER_SET: Set<string> = new Set(REMOTE_COWORK_TRIGGER_ENTRYPOINTS);

/** Szt：GUI/宿主类入口白名单（16 条，逐字还原）。 */
export const GUI_HOST_ENTRYPOINTS: Set<string> = new Set([
  "claude-vscode",
  "claude-desktop",
  "claude-desktop-3p",
  "local-agent",
  "local_agent",
  "remote",
  "remote_desktop",
  "remote_mobile",
  "remote_projects",
  "remote_cowork",
  "ssh-remote",
  "claude-in-slack",
  "claude_in_slack",
  "claude-in-teams",
  "claude-coworker",
  "claude-coworker-terminal",
]);

/** Azr：Szt 中以 "remote" 开头的子集。 */
export const REMOTE_GUI_HOST_ENTRYPOINTS: Set<string> = new Set(
  [...GUI_HOST_ENTRYPOINTS].filter(isRemoteEntrypointPrefix),
);

/** Tzr：宿主触发入口集合（n3 + remote/remote_desktop/remote_mobile/remote_projects/remote_trigger）。 */
export const HOST_TRIGGER_ENTRYPOINTS: Set<string> = new Set([
  ...REMOTE_COWORK_TRIGGER_ENTRYPOINTS,
  "remote",
  "remote_desktop",
  "remote_mobile",
  "remote_projects",
  "remote_trigger",
]);

/** xzr：per-host EntrypointContext 记忆体（lt → PerObjectMemo，键为根会话 host）。 */
export const entrypointContextMemo = new PerObjectMemo<EntrypointContext>(() => new EntrypointContext());

/**
 * 当前 host 的会话来源上下文（bundle 中经 Ns(xzr)/hostStateOf 访问，此处给出同语义访问器）。
 */
export function getEntrypointContext(): EntrypointContext {
  return hostStateOf(entrypointContextMemo);
}
