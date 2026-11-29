/**
 * subscribeMilestoneToast —— 里程碑 toast 事件订阅（1:1 转写）。
 *
 * 原版符号（压缩名，行号为 restored/webview/index.pretty.js 行号）：
 *   SIt @271474-271486（锚点）   订阅 hook 本体
 *   Nse @271309                 事件名字面量 "claude-onboarding-milestone-completed"
 *   Z  @160-162                 = useEffect（Og.current.useEffect）
 *
 * 原文逐字（271474-271486）：
 *   function SIt(e) {
 *     Z(() => {
 *       function t(n) {
 *         e(n.detail);
 *       }
 *       return (
 *         window.addEventListener(Nse, t),
 *         () => {
 *           window.removeEventListener(Nse, t);
 *         }
 *       );
 *     }, [e]);
 *   }
 *
 * 用途：里程碑 toast 事件订阅 —— window addEventListener / removeEventListener。
 * 唯一调用点（原 308903）：SIt(I)，I 为 useCallback 稳定回调，读 detail 的
 * milestoneId / milestone 弹 MilestoneToastPopover（AppShell.tsx:235 已按此形制接线，
 * 回调参数命名 event）。
 * detail 形状机器提取自唯一派发点 Mse @271349-271361：
 *   271355  let i = e0.find((s) => s.id === e);   → Milestone（e0 → ../Onboarding 的 MILESTONES）
 *   271358  let r = { milestoneId: e, milestone: i };
 *   271359  window.dispatchEvent(new CustomEvent(Nse, { detail: r }))
 * 还原侧 Onboarding.tsx:173 dispatchWindowEvent(EVENT_MILESTONE_COMPLETED,
 * { milestoneId: id, milestone }) 与之逐字一致。
 *
 * 依赖说明：Nse 未还原成独立符号；Onboarding.tsx:94 有同值私有 const
 * EVENT_MILESTONE_COMPLETED（未导出、不可 import，且不得改既有文件），
 * 故把该定义转写进本文件并导出：
 *   // 与 Onboarding.tsx EVENT_MILESTONE_COMPLETED 可能重复，集成时去重
 * 另注：Onboarding.tsx:292-299 的 useMilestoneCompleted 是同一原符号（SIt）的
 * 转写副本（其头注释亦列 SIt），参数类型较宽（detail: unknown）——集成时二选一。
 */

import { useEffect } from "react";
import type { Milestone } from "../Onboarding";

/** 原 Nse @271309 —— "claude-onboarding-milestone-completed"
 *  （与 Onboarding.tsx:94 私有 const EVENT_MILESTONE_COMPLETED 同值；
 *   // 与 Onboarding.tsx EVENT_MILESTONE_COMPLETED 可能重复，集成时去重） */
export const EVENT_MILESTONE_COMPLETED = "claude-onboarding-milestone-completed";

/** 事件 detail（形状机器提取自原 Mse @271358 字面量；接口名为还原侧命名，原版无此类型名） */
export interface MilestoneCompletedDetail {
  /** 完成的里程碑 id（原 271358 r.milestoneId = e） */
  milestoneId: string;
  /** e0（→ MILESTONES）中命中的里程碑对象（原 271355 i） */
  milestone: Milestone;
}

/** SIt @271474-271486 —— 订阅里程碑完成事件，把 detail 回灌给调用方 */
export function subscribeMilestoneToast(
  /** 原 e @271474 —— detail 回调；原调用点（308896-308902）传 useCallback([]) 稳定引用 */
  onMilestoneCompleted: (detail: MilestoneCompletedDetail) => void,
): void {
  useEffect(() => {
    /** 原 t @271476 —— 取 CustomEvent.detail 回灌给 e（原 271477） */
    function handler(event: Event): void {
      onMilestoneCompleted((event as CustomEvent<MilestoneCompletedDetail>).detail);
    }
    window.addEventListener(EVENT_MILESTONE_COMPLETED, handler); // 原 271480
    // 原 271479-271484 是逗号表达式 return (addEventListener, cleanup);
    // 语义等价拆为“先注册，返回清理函数”
    return () => {
      window.removeEventListener(EVENT_MILESTONE_COMPLETED, handler); // 原 271482
    };
  }, [onMilestoneCompleted]); // 原 [e] @271485
}
