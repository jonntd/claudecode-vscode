/**
 * recovered-handleTeleportBranchClose.test —— WFn @308847-308872 语义钉死。
 *
 * 原版逐条钉住:
 *   1. result!=="cancelled" 且 props 带 session+response → finalizeTeleport
 *      (注意:"skipped"/"failed" 也 finalize —— 原版字面行为,不得"顺手修好");
 *   2. result==="cancelled" 且带 session → notifyPanelTeleportAbandoned;
 *   3. 埋点 "teleport_branch_checkout_result" 五布尔互斥命中;
 *   4. checked_out → skippedBranch=undefined / branchCheckoutFailed=false,
 *      不触 updateSkippedBranch;
 *   5. skipped|could_not_check|failed → skippedBranch=branch,
 *      branchCheckoutFailed=(result==="failed"),activeSession 的
 *      sessionId 有值才 updateSkippedBranch(activeSession.sessionId,
 *      branch, failed)(fire-and-forget,不 await);
 *   6. close(null) 无条件最后调用(即使 activeSession 缺失)。
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  handleTeleportBranchClose,
  type TeleportBranchCloseController,
  type TeleportBranchDialogState,
  type TeleportResponseLike,
  type TeleportSessionLike,
} from "../components/recovered/handleTeleportBranchClose";

type Recorder = {
  finalize: Array<[TeleportSessionLike, TeleportResponseLike]>;
  abandoned: Array<unknown>;
  skipped: Array<[string, string, boolean]>;
};

const makeSession = (sessionId?: string): TeleportSessionLike => ({
  sessionId: { value: sessionId },
  skippedBranch: { value: undefined },
  branchCheckoutFailed: { value: false },
  logEvent() {},
});

const makeResponse = (): TeleportResponseLike => ({
  messages: [{ type: "user" }],
  summary: "Untitled",
  savedAt: 1234,
  localSessionId: "local-1",
  branch: "feat/x",
});

const makeRecorder = () => {
  const rec: Recorder = { finalize: [], abandoned: [], skipped: [] };
  return rec;
};

const makeHarness = (opts: {
  /** props 里被 teleport 的 session 的 sessionId(原 WFn 只透传对象,不读它) */
  propsSessionId?: string;
  /** activeSession 的 sessionId —— updateSkippedBranch 用的是它,不是 props session 的 */
  activeSessionId?: string;
  withSession?: boolean;
  withResponse?: boolean;
  active?: boolean;
}) => {
  const rec = makeRecorder();
  const session = makeSession(opts.propsSessionId);
  const props: TeleportBranchDialogState = {
    branch: "feat/x",
    ...(opts.withSession ? { session } : {}),
    ...(opts.withResponse ? { response: makeResponse() } : {}),
  };
  const logCalls: Array<[string, Record<string, unknown>]> = [];
  const activeSession =
    opts.active === false
      ? undefined
      : makeSession("activeSessionId" in opts ? opts.activeSessionId : "active-s1");
  if (activeSession) {
    const originalActiveLog = activeSession.logEvent.bind(activeSession);
    activeSession.logEvent = (name, data) => {
      logCalls.push([name, data]);
      originalActiveLog(name, data);
    };
  }
  const controller: TeleportBranchCloseController = {
    activeSession: { value: activeSession },
    finalizeTeleport: (s, r) => rec.finalize.push([s, r]),
    notifyPanelTeleportAbandoned: (s) => rec.abandoned.push(s),
    updateSkippedBranch: async (id, branch, failed) => {
      rec.skipped.push([id, branch, failed]);
    },
  };
  const closes: Array<unknown> = [];
  const close = (next: TeleportBranchDialogState | null) => closes.push(next);
  return { rec, logCalls, controller, props, closes, close, session };
};

test("WFn:checked_out(带 session+response)→ finalize + 状态清零 + 不触 updateSkippedBranch", async () => {
  const h = makeHarness({ propsSessionId: "remote-9", withSession: true, withResponse: true });
  handleTeleportBranchClose("checked_out", h.controller, h.props, h.close);
  assert.deepEqual(
    h.rec.finalize.map(([s, r]) => [s.sessionId.value, r.localSessionId]),
    [["remote-9", "local-1"]],
    "finalizeTeleport(session, response) 必须收到原 props 里的同两个对象",
  );
  assert.deepEqual(h.rec.abandoned, [], "非 cancelled 不触 notifyPanelTeleportAbandoned");
  assert.deepEqual(h.rec.skipped, [], "checked_out 不触 updateSkippedBranch");
  assert.equal(h.controller.activeSession.value?.skippedBranch.value, undefined);
  assert.equal(h.controller.activeSession.value?.branchCheckoutFailed.value, false);
  assert.deepEqual(h.closes, [null], "close(null) 恰一次");
  assert.equal(h.logCalls.length, 1);
  assert.equal(h.logCalls[0][0], "teleport_branch_checkout_result");
  assert.deepEqual(h.logCalls[0][1], {
    checked_out: true,
    skipped: false,
    could_not_check: false,
    failed: false,
    cancelled: false,
  });
});

test("WFn:cancelled(带 session)→ notifyPanelTeleportAbandoned,不 finalize,不改 skipped 状态", async () => {
  const h = makeHarness({ propsSessionId: "remote-9", withSession: true, withResponse: true });
  const active = h.controller.activeSession.value!;
  active.skippedBranch.value = "old-branch";
  active.branchCheckoutFailed.value = true;
  handleTeleportBranchClose("cancelled", h.controller, h.props, h.close);
  assert.deepEqual(h.rec.abandoned, [h.session], "notify 收到原 session 对象");
  assert.deepEqual(h.rec.finalize, [], "cancelled 不 finalize");
  assert.deepEqual(h.rec.skipped, []);
  assert.equal(active.skippedBranch.value, "old-branch", "cancelled 分支不写 skippedBranch");
  assert.equal(active.branchCheckoutFailed.value, true);
  assert.equal(h.logCalls[0][1].cancelled, true, "仍记埋点且 cancelled=true");
  assert.deepEqual(h.closes, [null]);
});

test("WFn:cancelled 但 props 无 session → finalize/notify 都不调用,close 仍执行", async () => {
  const h = makeHarness({ active: true });
  handleTeleportBranchClose("cancelled", h.controller, h.props, h.close);
  assert.deepEqual(h.rec.finalize, []);
  assert.deepEqual(h.rec.abandoned, []);
  assert.equal(h.logCalls.length, 1, "activeSession 存在时埋点照记");
  assert.deepEqual(h.closes, [null]);
});

test("WFn:非 cancelled 但缺 response → finalize 的 r&&s 双守卫生效", async () => {
  const h = makeHarness({ propsSessionId: "remote-9", withSession: true, withResponse: false });
  handleTeleportBranchClose("checked_out", h.controller, h.props, h.close);
  assert.deepEqual(h.rec.finalize, [], "缺 response 不得 finalize(原版 r && s)");
  assert.deepEqual(h.rec.skipped, [], "无 response 时仍走 checked_out 清零,但不触 updateSkippedBranch");
  assert.equal(h.controller.activeSession.value?.skippedBranch.value, undefined);
});

test("WFn:skipped(带 session+response)→ 原版字面:仍 finalize + skippedBranch=branch + updateSkippedBranch(failed=false)", async () => {
  const h = makeHarness({ propsSessionId: "remote-9", activeSessionId: "active-s1", withSession: true, withResponse: true });
  handleTeleportBranchClose("skipped", h.controller, h.props, h.close);
  assert.equal(h.rec.finalize.length, 1, "e!=='cancelled' 即 finalize —— 原版字面行为,勿修");
  assert.equal(h.controller.activeSession.value?.skippedBranch.value, "feat/x");
  assert.equal(h.controller.activeSession.value?.branchCheckoutFailed.value, false);
  // updateSkippedBranch 收的是 activeSession 的 sessionId(原版 let l = a.sessionId.value)
  assert.deepEqual(h.rec.skipped, [["active-s1", "feat/x", false]]);
  assert.equal(h.logCalls[0][1].skipped, true);
});

test("WFn:failed → branchCheckoutFailed=true + updateSkippedBranch(activeSessionId, failed=true)", async () => {
  const h = makeHarness({ propsSessionId: "remote-9", activeSessionId: "active-s1", withSession: true, withResponse: true });
  handleTeleportBranchClose("failed", h.controller, h.props, h.close);
  assert.equal(h.controller.activeSession.value?.branchCheckoutFailed.value, true);
  assert.equal(h.controller.activeSession.value?.skippedBranch.value, "feat/x");
  assert.deepEqual(h.rec.skipped, [["active-s1", "feat/x", true]]);
  assert.equal(h.logCalls[0][1].failed, true);
  assert.equal(h.logCalls[0][1].cancelled, false);
});

test("WFn:could_not_check → branchCheckoutFailed=false + updateSkippedBranch(failed=false)", async () => {
  const h = makeHarness({ propsSessionId: "remote-9", activeSessionId: "active-s1", withSession: true, withResponse: true });
  handleTeleportBranchClose("could_not_check", h.controller, h.props, h.close);
  assert.equal(h.controller.activeSession.value?.branchCheckoutFailed.value, false);
  assert.deepEqual(h.rec.skipped, [["active-s1", "feat/x", false]]);
  assert.equal(h.logCalls[0][1].could_not_check, true);
});

test("WFn:无 activeSession → 无埋点无状态写,close(null) 照调", async () => {
  const h = makeHarness({ active: false, propsSessionId: "remote-9", withSession: true, withResponse: true });
  handleTeleportBranchClose("skipped", h.controller, h.props, h.close);
  assert.equal(h.logCalls.length, 0);
  assert.deepEqual(h.rec.skipped, []);
  assert.deepEqual(h.closes, [null], "close 无条件执行");
});

test("WFn:activeSession 无 sessionId → updateSkippedBranch 不调,状态写照做", async () => {
  const h = makeHarness({ propsSessionId: "remote-9", activeSessionId: undefined, withSession: true, withResponse: true });
  handleTeleportBranchClose("failed", h.controller, h.props, h.close);
  assert.deepEqual(h.rec.skipped, [], "sessionId 缺失时守卫住 updateSkippedBranch");
  assert.equal(h.controller.activeSession.value?.skippedBranch.value, "feat/x");
  assert.equal(h.controller.activeSession.value?.branchCheckoutFailed.value, true);
});
