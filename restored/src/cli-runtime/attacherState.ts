/**
 * attacherState —— 会话附加器状态（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [68804-68931]（只读还原）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   NIe  → DEFAULT_ATTACHER_CAPS  （默认 caps 常量，注意 reset() 复用同一引用而非克隆）
 *   G1e  → AttacherRuntimeState   （附加器能力/链路/主循环状态）
 *
 * 私有字段对照：
 *   #e→#sdkDialogHostActive          #t→#sdkSupportedDialogKinds
 *   #n→#sdkSupportedDialogKindsSource #i→#sdkPerTaskStopAffordance
 *   #s→#sdkRapidFollowupPreempt      #c→#sdkForwardNestedSubagentToolCalls
 *   #o→#hostRendersChromeSetupOffer  #d→#attacherCaps
 *   #u→#rvSupervisorLinkLive         #l→#sdkBetas
 *   #r→#caps                         #p→#replBridgeActive
 *   #f→#mainLoopStatus               #a→#cloudCwd
 *
 * 可观察字符串（逐字一致）：
 *   - 默认 caps：renderTarget:"ink"、workspace:"local"、canDrive:true、
 *     transcriptSource:"local-jsonl"、remote:null
 *   - markRemote 写入 workspace: "remote" | "local"
 *   - 主循环状态初值 "idle"；mainLoopBusy = !=="idle"；mainQueryRunning = ==="running"
 *
 * 变更信号（fo() → createSignal，来自 src/core/signals.ts）：attacherCaps /
 * rvSupervisorLink / cloudCwd 三个变更信号；reset() 对三者 clear()。
 */

import { createSignal } from "../core/signals";

/** 附加器 caps（形状由 NIe 默认值逐字自证）。 */
export interface AttacherCaps {
  renderTarget: string;
  workspace: string;
  canDrive: boolean;
  transcriptSource: string;
  remote: unknown;
}

/** NIe → DEFAULT_ATTACHER_CAPS：默认 caps（reset() 直接复用该引用，与原实现一致）。 */
export const DEFAULT_ATTACHER_CAPS: AttacherCaps = {
  renderTarget: "ink",
  workspace: "local",
  canDrive: true,
  transcriptSource: "local-jsonl",
  remote: null,
};

/** 云端会话 cwd（形状由 cloudCwdOfSession 的 sessionId/cwd 读取自证）。 */
export interface CloudCwdEntry {
  sessionId: string;
  cwd: string;
}

export class AttacherRuntimeState {
  #sdkDialogHostActive = false;
  #sdkSupportedDialogKinds: unknown = void 0;
  #sdkSupportedDialogKindsSource: unknown = void 0;
  #sdkPerTaskStopAffordance: unknown = void 0;
  #sdkRapidFollowupPreempt: unknown = void 0;
  #sdkForwardNestedSubagentToolCalls: unknown = void 0;
  #hostRendersChromeSetupOffer: unknown = void 0;
  #attacherCaps: unknown = null;
  #rvSupervisorLinkLive = false;
  #sdkBetas: unknown = void 0;
  #caps: AttacherCaps = DEFAULT_ATTACHER_CAPS;
  #replBridgeActive = false;
  #mainLoopStatus = "idle";
  #cloudCwd: CloudCwdEntry | null = null;

  attacherCapsChanged = createSignal();
  rvSupervisorLinkChanged = createSignal();
  cloudCwdChanged = createSignal();

  sdkDialogHostActive(): boolean {
    return this.#sdkDialogHostActive;
  }

  markSdkDialogHostActive(active: boolean): void {
    this.#sdkDialogHostActive = active;
  }

  sdkSupportedDialogKinds(): unknown {
    return this.#sdkSupportedDialogKinds;
  }

  sdkSupportedDialogKindsSource(): unknown {
    return this.#sdkSupportedDialogKindsSource;
  }

  declareDialogKinds(kinds: unknown, source: unknown): void {
    ((this.#sdkSupportedDialogKinds = kinds), (this.#sdkSupportedDialogKindsSource = kinds === void 0 ? void 0 : source));
  }

  sdkPerTaskStopAffordance(): unknown {
    return this.#sdkPerTaskStopAffordance;
  }

  declarePerTaskStopAffordance(affordance: unknown): void {
    this.#sdkPerTaskStopAffordance = affordance;
  }

  sdkRapidFollowupPreempt(): unknown {
    return this.#sdkRapidFollowupPreempt;
  }

  declareRapidFollowupPreempt(preempt: unknown): void {
    this.#sdkRapidFollowupPreempt = preempt;
  }

  sdkForwardNestedSubagentToolCalls(): unknown {
    return this.#sdkForwardNestedSubagentToolCalls;
  }

  declareForwardNestedSubagentToolCalls(forward: unknown): void {
    this.#sdkForwardNestedSubagentToolCalls = forward;
  }

  hostRendersChromeSetupOffer(): unknown {
    return this.#hostRendersChromeSetupOffer;
  }

  declareHostRendersChromeSetupOffer(renders: unknown): void {
    this.#hostRendersChromeSetupOffer = renders;
  }

  attacherCaps(): unknown {
    return this.#attacherCaps;
  }

  replaceAttacherCaps(caps: unknown): void {
    ((this.#attacherCaps = caps), this.attacherCapsChanged.emit());
  }

  rvSupervisorLinkLive(): boolean {
    return this.#rvSupervisorLinkLive;
  }

  replaceRvSupervisorLinkLive(live: boolean): void {
    if (this.#rvSupervisorLinkLive === live) return;
    ((this.#rvSupervisorLinkLive = live), this.rvSupervisorLinkChanged.emit());
  }

  sdkBetas(): unknown {
    return this.#sdkBetas;
  }

  replaceSdkBetas(betas: unknown): void {
    this.#sdkBetas = betas;
  }

  caps(): AttacherCaps {
    return this.#caps;
  }

  replaceCaps(caps: AttacherCaps): void {
    this.#caps = caps;
  }

  markRemote(remote: boolean): void {
    this.#caps = { ...this.#caps, workspace: remote ? "remote" : "local" };
  }

  cloudCwdOfSession(sessionId: string): string | null {
    return this.#caps.workspace === "remote" && this.#cloudCwd?.sessionId === sessionId ? this.#cloudCwd.cwd : null;
  }

  replaceCloudCwd(entry: CloudCwdEntry | null): void {
    ((this.#cloudCwd = entry), this.cloudCwdChanged.emit());
  }

  replBridgeActive(): boolean {
    return this.#replBridgeActive;
  }

  replaceReplBridgeActive(active: boolean): void {
    if (this.#replBridgeActive === active) return;
    this.#replBridgeActive = active;
  }

  mainLoopBusy(): boolean {
    return this.#mainLoopStatus !== "idle";
  }

  mainQueryRunning(): boolean {
    return this.#mainLoopStatus === "running";
  }

  replaceMainLoopStatus(status: string): void {
    this.#mainLoopStatus = status;
  }

  reset(): void {
    ((this.#sdkDialogHostActive = false),
      (this.#sdkSupportedDialogKinds = void 0),
      (this.#sdkSupportedDialogKindsSource = void 0),
      (this.#sdkPerTaskStopAffordance = void 0),
      (this.#sdkRapidFollowupPreempt = void 0),
      (this.#sdkForwardNestedSubagentToolCalls = void 0),
      (this.#hostRendersChromeSetupOffer = void 0),
      (this.#attacherCaps = null),
      (this.#sdkBetas = void 0),
      (this.#caps = DEFAULT_ATTACHER_CAPS),
      (this.#replBridgeActive = false),
      (this.#mainLoopStatus = "idle"),
      (this.#rvSupervisorLinkLive = false),
      (this.#cloudCwd = null),
      this.attacherCapsChanged.clear(),
      this.rvSupervisorLinkChanged.clear(),
      this.cloudCwdChanged.clear());
  }
}
