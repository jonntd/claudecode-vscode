/**
 * Onboarding 里程碑推进 —— 原 vIt @5272328(restored/webview/index.pretty.js 271361-271371,
 * 字符偏移对 restored/webview/index.original.js)。
 *
 * 语义(逐字对齐原版):
 *   读已完成列表(V5 → readCompletedMilestones),用传入的当前里程碑 id 在
 *   e0(→ MILESTONES)里定位;定位不到(-1)直接 null。先从当前位置往后扫,
 *   返回第一个未完成的里程碑;再从头扫一遍兜底(覆盖当前之后全部完成、
 *   前面还有漏网的情形);全部完成则 null。
 *
 * 依赖说明:V5/e0 的英文名版已在 ../components/Onboarding.tsx 导出
 * (readCompletedMilestones / MILESTONES),此处直接 import,不重复转写。
 * 唯一调用点(原 308896):里程碑完成事件回调里 vIt(de.milestoneId),
 * 结果作为 nextMilestone 用于完成提示。
 */

import { MILESTONES, readCompletedMilestones, type Milestone } from "../Onboarding";

/** vIt @5272328 —— 里程碑推进:当前 id → 下一个未完成里程碑(跳过已完成);无则 null */
export function getNextMilestone(currentId: string): Milestone | null {
  const completed = readCompletedMilestones();
  const currentIndex = MILESTONES.findIndex((m) => m.id === currentId);
  if (currentIndex === -1) return null;
  for (let i = currentIndex + 1; i < MILESTONES.length; i++) {
    const candidate = MILESTONES[i];
    if (candidate && !completed.includes(candidate.id)) return candidate;
  }
  for (const m of MILESTONES) if (!completed.includes(m.id)) return m;
  return null;
}
