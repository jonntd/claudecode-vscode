/**
 * recovered-subscribeMilestoneToast.test —— 语义钉死:subscribeMilestoneToast
 * (原 SIt @ restored/webview/index.pretty.js 271474-271486)。
 *
 * 钉死点(React 18 createRoot+act 驱动 hook,事件走 jsdom window,与
 * recovered-logHeaderStateWarning.test 同法):
 *   1. 事件名逐字:原 Nse @271309 = "claude-onboarding-milestone-completed"。
 *   2. 挂载即 addEventListener(271480):派发 CustomEvent → 回调收到 detail,
 *      且是同一引用(原 271477 e(n.detail) 直通,不拷贝)。
 *   3. 只监听 Nse 一个事件:其他事件名不触发。
 *   4. 卸载即 removeEventListener(271481-271483 cleanup):卸载后再派发不触发。
 *   5. 依赖 [e](271485):重渲换回调引用 → 旧监听移除、新监听生效
 *      (若误实现成 [],旧回调仍会收到 —— 行为差异钉死)。
 *   6. detail 形状端到端:经还原侧真实派发路径 Onboarding.markMilestoneComplete
 *      (原 Mse @271358 r = { milestoneId, milestone })回灌,且 milestone
 *      是 MILESTONES 原对象引用(原 271355 i = e0.find(...) 命中项)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { MILESTONES, markMilestoneComplete } from "../components/Onboarding";
import {
  EVENT_MILESTONE_COMPLETED,
  subscribeMilestoneToast,
  type MilestoneCompletedDetail,
} from "../components/recovered/subscribeMilestoneToast";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 原 AIe/DIe @271306-271307 —— markMilestoneComplete 前置判定与落盘键 */
const KEY_TOOLTIP_DISMISSED = "claude-vscode-onboarding-tooltip-dismissed";
const KEY_COMPLETED = "claude-onboarding-completed";

type HarnessProps = { onDetail: (detail: MilestoneCompletedDetail) => void };

/** 挂 harness:subscribeMilestoneToast(onDetail) 按原调用点形制(308903 SIt(I))调用 */
function Harness({ onDetail }: HarnessProps): null {
  subscribeMilestoneToast(onDetail);
  return null;
}

type Handle = ReturnType<typeof createRoot>;

function mountHarness(onDetail: HarnessProps["onDetail"]): { root: Handle; container: HTMLDivElement } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(Harness, { onDetail }));
  });
  return { root, container };
}

function teardown(root: Handle, container: HTMLDivElement): void {
  act(() => {
    root.unmount();
  });
  container.remove();
}

function dispatchMilestone(detail: MilestoneCompletedDetail): void {
  act(() => {
    window.dispatchEvent(new window.CustomEvent(EVENT_MILESTONE_COMPLETED, { detail }));
  });
}

test("事件名逐字(原 Nse @271309)", () => {
  assert.equal(EVENT_MILESTONE_COMPLETED, "claude-onboarding-milestone-completed");
});

test("挂载订阅:CustomEvent detail 同一引用回灌(271477)", () => {
  const seen: MilestoneCompletedDetail[] = [];
  const { root, container } = mountHarness((detail) => seen.push(detail));
  const detail: MilestoneCompletedDetail = { milestoneId: MILESTONES[0].id, milestone: MILESTONES[0] };
  dispatchMilestone(detail);
  assert.deepEqual(seen, [detail]);
  assert.equal(seen[0], detail); // 原版 e(n.detail) 直通同一对象
  teardown(root, container);
});

test("只监听里程碑事件:其他事件名不触发(271480 唯一 addEventListener)", () => {
  const seen: MilestoneCompletedDetail[] = [];
  const { root, container } = mountHarness((detail) => seen.push(detail));
  act(() => {
    window.dispatchEvent(
      new window.CustomEvent("claude-onboarding-state-change", {
        detail: { milestoneId: "x", milestone: MILESTONES[0] },
      }),
    );
    window.dispatchEvent(
      new window.CustomEvent("unrelated-event", {
        detail: { milestoneId: "y", milestone: MILESTONES[1] },
      }),
    );
  });
  assert.deepEqual(seen, []);
  teardown(root, container);
});

test("卸载即 removeEventListener:再派发不触发(271481-271483)", () => {
  const seen: MilestoneCompletedDetail[] = [];
  const { root, container } = mountHarness((detail) => seen.push(detail));
  teardown(root, container);
  dispatchMilestone({ milestoneId: "x", milestone: MILESTONES[0] });
  assert.deepEqual(seen, []);
});

test("依赖 [e](271485):回调换引用 → 旧监听移除,新监听生效", () => {
  const seenA: MilestoneCompletedDetail[] = [];
  const seenB: MilestoneCompletedDetail[] = [];
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(Harness, { onDetail: (d) => seenA.push(d) }));
  });
  act(() => {
    root.render(createElement(Harness, { onDetail: (d) => seenB.push(d) }));
  });
  const detail: MilestoneCompletedDetail = { milestoneId: "x", milestone: MILESTONES[0] };
  dispatchMilestone(detail);
  assert.deepEqual(seenA, []); // 旧监听已被 cleanup 移除(若依赖误为 [] 会收到)
  assert.deepEqual(seenB, [detail]); // 新监听生效
  teardown(root, container);
});

test("端到端:markMilestoneComplete(原 Mse @271358)派发的 detail 形状回灌", () => {
  // 前置判定须通过:tooltip 未被忽略、里程碑未完成(MIe/V5 读这两个键)
  window.localStorage.removeItem(KEY_TOOLTIP_DISMISSED);
  window.localStorage.removeItem(KEY_COMPLETED);
  const seen: MilestoneCompletedDetail[] = [];
  const { root, container } = mountHarness((detail) => seen.push(detail));
  let ok = false;
  act(() => {
    ok = markMilestoneComplete(MILESTONES[0].id);
  });
  assert.equal(ok, true);
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0], { milestoneId: MILESTONES[0].id, milestone: MILESTONES[0] });
  assert.equal(seen[0].milestone, MILESTONES[0]); // 原 271355 i 是 e0.find 原对象
  teardown(root, container);
  // 还原存储,避免污染同进程后续用例
  window.localStorage.removeItem(KEY_COMPLETED);
});
