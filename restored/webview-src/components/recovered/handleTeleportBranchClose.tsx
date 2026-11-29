/**
 * handleTeleportBranchClose —— teleport 分支面板关闭处理(1:1 还原)。
 *
 * 原始符号(pretty.js 行号):
 *   WFn @308847-308872  分支 checkout 结果收尾:finalizeTeleport /
 *                       notifyPanelTeleportAbandoned / 埋点 /
 *                       skippedBranch·branchCheckoutFailed 状态落盘 / 关弹层
 *
 * 唯一调用点 @309445(teleport 分支对话框 WFt 的 onClose):
 *   onClose: (de) => {
 *     if (de === "cancelled" && y.showSkipOption && w.current)
 *       e.activeSession.value = w.current;
 *     ((w.current = void 0), WFn(de, e, y, b));
 *   }
 *   —— 外层恢复 activeSession 与清 ref 属调用点职责,不在 WFn 本体内。
 *
 * 结果串来源:WFt @308421-308425 五种 onClose 调用
 *   ("checked_out"|"skipped"|"cancelled"|"could_not_check"|"failed")。
 *
 * 依赖的控制器面(原版 Jfe 类实例,类定义 @200019):
 *   finalizeTeleport          @201168(消费 response.messages/summary/savedAt/
 *                                       localSessionId/branch)
 *   notifyPanelTeleportAbandoned @200457(session 或 sessionId 字符串)
 *   updateSkippedBranch       @201216(async,fire-and-forget:原版不 await
 *                                       不 catch,拒绝为 unhandled rejection)
 *   activeSession             信号(.value)
 *
 * 会话面(原 Session 类字段 @194918-194919 / logEvent @198229):
 *   sessionId/skippedBranch/branchCheckoutFailed 信号 + logEvent(name, data)。
 */

/** 结构化信号面(原版为 Le() 创建的信号,只需 .value 可读可写)。 */
export interface TeleportSignalLike<T> {
  value: T;
}

/** teleport 会话结构面(原版 Session 类,本函数只触碰这些成员)。 */
export interface TeleportSessionLike {
  sessionId: TeleportSignalLike<string | undefined>;
  skippedBranch: TeleportSignalLike<string | undefined>;
  branchCheckoutFailed: TeleportSignalLike<boolean>;
  logEvent(eventName: string, eventData: Record<string, unknown>): void;
}

/** fetchTeleportData 成功返回的 response(原版 Jfe.finalizeTeleport 消费面)。 */
export interface TeleportResponseLike {
  messages: unknown[];
  summary?: string;
  savedAt?: number;
  localSessionId?: string;
  branch?: string;
}

/**
 * 控制器面(原版 Jfe 类实例的结构子集;原类为 class @200019,此处只声明
 * WFn 实际调用的成员,集成时由真实控制器满足)。
 */
export interface TeleportBranchCloseController {
  activeSession: TeleportSignalLike<TeleportSessionLike | undefined>;
  finalizeTeleport(session: TeleportSessionLike, response: TeleportResponseLike): void;
  notifyPanelTeleportAbandoned(session: TeleportSessionLike | string, openCopySessionId?: string): void;
  updateSkippedBranch(sessionId: string, branch: string, failed: boolean): Promise<void>;
}

/**
 * teleport 分支对话框状态(原版调用点传入的 y 对象;WFn 只解构
 * branch/session/response,showSkipOption 被外层 onClose 消费,此处保留可选)。
 */
export interface TeleportBranchDialogState {
  branch: string;
  showSkipOption?: boolean;
  session?: TeleportSessionLike;
  response?: TeleportResponseLike;
}

/** 分支 checkout 结果(WFt onClose 的五种取值)。 */
export type TeleportBranchCheckoutResult =
  | "checked_out"
  | "skipped"
  | "could_not_check"
  | "failed"
  | "cancelled";

/**
 * WFn @308847-308872 逐字对齐:
 *   e=result  t=controller  n=props{branch,session,response}  i=close(setState)
 */
export function handleTeleportBranchClose(
  result: TeleportBranchCheckoutResult,
  controller: TeleportBranchCloseController,
  props: TeleportBranchDialogState,
  close: (next: TeleportBranchDialogState | null) => void,
): void {
  /** 原解构 let { branch: o, session: r, response: s } = n; */
  const { branch, session, response } = props;
  if (result !== "cancelled" && session && response)
    controller.finalizeTeleport(session, response);
  if (result === "cancelled" && session)
    controller.notifyPanelTeleportAbandoned(session);
  const active = controller.activeSession.value;
  if (active) {
    active.logEvent("teleport_branch_checkout_result", {
      checked_out: result === "checked_out",
      skipped: result === "skipped",
      could_not_check: result === "could_not_check",
      failed: result === "failed",
      cancelled: result === "cancelled",
    });
    if (result === "checked_out") {
      active.skippedBranch.value = undefined;
      active.branchCheckoutFailed.value = false;
    } else if (
      result === "skipped" ||
      result === "could_not_check" ||
      result === "failed"
    ) {
      active.skippedBranch.value = branch;
      active.branchCheckoutFailed.value = result === "failed";
      const sessionId = active.sessionId.value;
      // 原版不 await、不 catch(updateSkippedBranch 为 async)
      if (sessionId) controller.updateSkippedBranch(sessionId, branch, result === "failed");
    }
  }
  close(null);
}
