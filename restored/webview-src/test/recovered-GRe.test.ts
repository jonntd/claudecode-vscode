/**
 * recovered-GRe.test —— GRe @303301-303355（"Teleported from web" 分隔横幅）
 * 及 store 三信号落地链（teleport 家族收尾件；新缺口 5）。
 *
 * 覆盖：
 *   1. GRe 渲染形态：无 skippedBranch → 仅 divider + "Teleported from web"；
 *      branch 药丸条件渲染；类名逐一为 *_LBSAWQ 11 键。
 *   2. skippedBranch + onCheckout → warningBanner 文案 "Branch checkout skipped: "
 *      + code.warningBranchPill + button.checkoutButton "Checkout"。
 *   3. branchCheckoutFailed → "Branch checkout failed: " 且无按钮。
 *   4. store 单测：finalizeTeleport 按 response.skippedBranch/branchCheckoutFailed/
 *      teleportBranch 落三信号（1:1 @195684-195691）；handleTeleportBranchClose
 *      写入后信号可响应（信号即 sig）；updateSkippedBranch 通道保持
 *      type "update_skipped_branch"（原体 @179671-179678）。
 *
 * SSR 安全：GRe 为无 hook 纯函数（原体即无 Dt/G/At）——renderToStaticMarkup 直接可用。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { GRe } from "../components/recovered/GRe";
import { handleTeleportBranchClose } from "../components/recovered/handleTeleportBranchClose";

/* ── GRe 渲染形态 ──────────────────────────────────────────────────── */

function renderGRe(props: {
  branch?: string;
  skippedBranch?: string;
  branchCheckoutFailed?: boolean;
  onCheckout?: () => void;
}): string {
  // GRe 契约为 required-nullable（原体解构无缺省）——四键显式透传
  return renderToStaticMarkup(
    createElement(GRe, {
      branch: props.branch,
      skippedBranch: props.skippedBranch,
      branchCheckoutFailed: props.branchCheckoutFailed,
      onCheckout: props.onCheckout,
    }),
  );
}

test("GRe：无 skippedBranch → 仅 divider + \"Teleported from web\"，无警告条", () => {
  const html = renderGRe({ branch: undefined });
  assert.ok(html.includes("container_LBSAWQ"), "根容器");
  assert.ok(html.includes("divider_LBSAWQ"), "divider");
  assert.ok(html.includes("line_LBSAWQ"), "line ×2");
  assert.ok(html.includes("pill_LBSAWQ"), "pill");
  assert.ok(html.includes("Teleported from web"), "pill 文案逐字");
  assert.ok(!html.includes("warningBanner_LBSAWQ"), "无 skippedBranch → 无警告条");
  assert.ok(!html.includes("Checkout"), "无按钮");
});

test("GRe：branch 药丸条件渲染", () => {
  const withBranch = renderGRe({ branch: "feat/origin-web" });
  assert.ok(withBranch.includes("branchPill_LBSAWQ"));
  assert.ok(withBranch.includes("feat/origin-web"));
  const noBranch = renderGRe({ branch: undefined });
  assert.ok(!noBranch.includes("branchPill_LBSAWQ"));
});

test("GRe：skipped + onCheckout → skipped 文案 + branchPill + Checkout 按钮", () => {
  const html = renderGRe({
    skippedBranch: "feat/origin-web",
    branchCheckoutFailed: false,
    onCheckout: () => {},
  });
  assert.ok(html.includes("warningBanner_LBSAWQ"));
  assert.ok(html.includes("warningIcon_LBSAWQ"), "⚠ 图标 span");
  assert.ok(html.includes("Branch checkout skipped: "), "skipped 文案逐字");
  assert.ok(html.includes("warningBranchPill_LBSAWQ"), "code.warningBranchPill");
  assert.ok(html.includes("feat/origin-web"), "分支名");
  assert.ok(html.includes("checkoutButton_LBSAWQ"), "Checkout 按钮");
  assert.ok(html.includes(">Checkout</button>"), "按钮文案");
});

test("GRe：failed → failed 文案且无 Checkout 按钮", () => {
  const html = renderGRe({
    skippedBranch: "feat/origin-web",
    branchCheckoutFailed: true,
    onCheckout: () => {},
  });
  assert.ok(html.includes("Branch checkout failed: "), "failed 文案逐字");
  assert.ok(!html.includes("Branch checkout skipped: "));
  assert.ok(!html.includes("checkoutButton_LBSAWQ"), "failed → 无按钮");
});

test("GRe：11 个 *_LBSAWQ 类键全部落到 DOM（满 props）", () => {
  const html = renderGRe({
    branch: "b",
    skippedBranch: "s",
    branchCheckoutFailed: false,
    onCheckout: () => {},
  });
  for (const key of [
    "container_LBSAWQ",
    "divider_LBSAWQ",
    "line_LBSAWQ",
    "pill_LBSAWQ",
    "pillText_LBSAWQ",
    "branchPill_LBSAWQ",
    "warningBanner_LBSAWQ",
    "warningIcon_LBSAWQ",
    "warningText_LBSAWQ",
    "warningBranchPill_LBSAWQ",
    "checkoutButton_LBSAWQ",
  ]) {
    assert.ok(html.includes(key), `类名缺失: ${key}`);
  }
});

test("GRe：Fragment 尾随空格 —— 徽标与横幅间以空格分隔（原体 @275349 同构）", () => {
  // GRe 本体无徽标；此处钉 bAt 拼接路径所依赖的 K7 契约由 ChatAreaParts 侧覆盖，
  // 这里断言 GRe 的 warningText 结构（文案 + code 药丸为兄弟节点）
  const html = renderGRe({
    skippedBranch: "feat/origin-web",
    branchCheckoutFailed: false,
    onCheckout: () => {},
  });
  assert.ok(/Branch checkout skipped: <code/.test(html), "文案与 code 药丸为兄弟节点");
});

/* ── store 落地链 ──────────────────────────────────────────────────── */

function installMockHost(): { captured: Array<Record<string, unknown>> } {
  const captured: Array<Record<string, unknown>> = [];
  const w = window as unknown as { acquireVsCodeApi?: () => unknown };
  w.acquireVsCodeApi = () => ({
    postMessage: (msg: Record<string, unknown>) => {
      captured.push({ ...msg });
      // patch1（createSession await opened @200352）适配：init 应答驱动 opened 决议
      // （boot 激活/await createSession 依赖它）；其余请求通用 {}。engine_ui_state
      // 特例回 available:false 防 engineSurface 20s 空闲滞留 node --test
      // （panelUsage installMockHost 同法）。
      setTimeout(() => {
        const requestType = (((msg as { request?: Record<string, unknown> }).request?.type) as string) ?? "";
        const response = requestType === "engine_ui_state" ? { available: false, word: "off" } : {};
        const JMessageEvent = (window as unknown as {
          MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
        }).MessageEvent;
        window.dispatchEvent(
          new JMessageEvent("message", {
            data: { type: "from-extension", message: { type: "response", requestId: msg.requestId, response } },
          }),
        );
      }, 0);
    },
    getState: () => ({}),
    setState: () => {},
  });
  return { captured };
}

test("store：finalizeTeleport 1:1（原体 @201168-201200：无 skippedBranch/remoteRepo 写入）", async () => {
  installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const session = (await sessions.createSession()) as Record<string, any>;

  sessions.finalizeTeleport(session, {
    messages: [{ type: "user", content: [{ key: "k", content: { type: "text", text: "hi" } }] }],
    summary: "teleported session",
    savedAt: 1234,
    localSessionId: "local-1",
    branch: "web/feat", // 原体 t.branch 仅进埋点 has_branch（@201199），不落 remoteRepo
  });

  assert.equal(session.isRemote.value, false);
  assert.equal(session.teleportedFromSessionId.value, undefined);
  assert.deepEqual(
    (session.messages as { value: unknown[] }).value.map((m) => (m as { type: string }).type),
    ["user"],
  );
  assert.equal(session.summary.value, "teleported session");
  assert.equal(session.teleportedMessageCount.value, 1);
  assert.equal(session.teleportSavedAt.value, 1234);
  assert.equal(session.sessionId.value, "local-1");
  // 三信号保持初值（落地属 D0.fromServer 记录映射 → openSession，见下）
  assert.equal(session.skippedBranch.value, undefined);
  assert.equal(session.branchCheckoutFailed.value, false);
  assert.equal(session.remoteRepo.value, undefined);
});

test("store：openSession（原 D0.fromServer 等价装载路径）按记录字段落三信号 @195684-195691", async () => {
  installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();

  const created = (await sessions.openSession({
    id: "persisted-1",
    summary: "persisted session",
    skippedBranch: "feat/origin-web",
    branchCheckoutFailed: false,
    teleportBranch: "web/feat",
  })) as Record<string, any>;

  assert.equal(created.skippedBranch.value, "feat/origin-web");
  assert.equal(created.branchCheckoutFailed.value, false);
  assert.deepEqual(created.remoteRepo.value, { owner: "", name: "", branch: "web/feat" });
});

test("store：openSession 无记录字段 → 三信号保持初值", async () => {
  installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const created = (await sessions.openSession({ id: "persisted-2", summary: "plain" })) as Record<string, any>;
  assert.equal(created.skippedBranch.value, undefined);
  assert.equal(created.branchCheckoutFailed.value, false);
  assert.equal(created.remoteRepo.value, undefined);
});

test("handleTeleportBranchClose：skipped 写入 skippedBranch/branchCheckoutFailed 并走 update_skipped_branch 通道", async () => {
  const { captured } = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const session = (await sessions.createSession()) as Record<string, any>;
  session.sessionId.value = "sess-1";

  // 前置：fromServer/openSession 落地过的 skipped 态（此处直写信号模拟该落地结果）
  session.skippedBranch.value = "feat/origin-web";
  session.branchCheckoutFailed.value = false;
  session.remoteRepo.value = { owner: "", name: "", branch: "web/feat" };

  handleTeleportBranchClose("skipped", sessions as never, { branch: "feat/new-branch", session, response: { messages: [] } } as never, () => {});

  // WFn @308864-308869：skipped → a.skippedBranch.value = o + branchCheckoutFailed = (e === "failed")
  assert.equal(session.skippedBranch.value, "feat/new-branch");
  assert.equal(session.branchCheckoutFailed.value, false);
  // 原体 @308868 t.updateSkippedBranch(l, o, e === "failed") —— 通道 type 保持。
  // PanelConnection.sendRequest 的信封为 {type:"request", channelId, requestId,
  // request:{type:"update_skipped_branch", ...}}（connection.ts:239-247）——内层断言。
  const envelope = captured.find(
    (m) => (m.request as Record<string, unknown> | undefined)?.type === "update_skipped_branch",
  );
  assert.ok(envelope !== undefined, "update_skipped_branch 请求已发出");
  const inner = envelope.request as Record<string, unknown>;
  assert.deepEqual(
    { type: inner.type, sessionId: inner.sessionId, branch: inner.branch, failed: inner.failed },
    { type: "update_skipped_branch", sessionId: "sess-1", branch: "feat/new-branch", failed: false },
  );
});
