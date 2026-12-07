/**
 * polish-round.test.tsx —— 顶级工程打磨轮次回归测试。
 *
 * 覆盖：
 *   1. store: EngineSurfaceManager 惰性创建 + mergeServerSessions/mergeRemoteSessions 淘汰清理订阅
 *   2. store + ContentBlock + ThinkingBlock: thinkingTokenEstimate 管道 + WeakMap 真实信号安全 + busy=false 清零
 *   3. store: createSession(opts) 消费 existingWorktree / isExplicit / isSuperseded / initialPermissionMode / sessions 头插
 *   4. store: isOnboardingEnabled & forcedLoginMethod 随 init 与 update_state 实时同步
 *   5. AppShell: teleportError 后续变更经持久 createErrorReporter 播报（不再仅跑一次）
 *   6. AgentMapDialog: agentResultText 还原 yqt + Zpe（task-notification 时序择新 + hand-back/usage 剥除）
 *   7. FilesWithChangesBar: AI 忙碌且无挂起权限时禁用审阅操作防 TOCTOU，挂起权限仍可审批
 */
import "./setup";
import { installDefaultVsCodeHost } from "./setup";
import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import { createStores, StoreSignal } from "../store";
import { ContentBlock } from "../components/ContentBlock";
import { AppShell } from "../components/AppShell";
import { agentResultText, stripSubagentHandback } from "../components/AgentMapDialog";
import { FilesWithChangesBar } from "../components/FilesWithChangesBar";
import { announcementText, clearAnnouncements } from "../announce";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = testGlobals.window as unknown as Record<string, unknown>;
for (const key of ["HTMLElement", "Element", "Node", "MouseEvent", "Event"]) {
  if (domWindow[key] !== undefined) testGlobals[key] = domWindow[key];
}

function createCapturer() {
  const outbound: Array<Record<string, unknown>> = [];
  const state: Record<string, unknown> = {};
  const api = {
    postMessage: (m: unknown) => outbound.push(m as Record<string, unknown>),
    getState: () => state,
    setState: (s: Record<string, unknown>) => Object.assign(state, s),
  };
  const prevWin = (window as unknown as Record<string, unknown>).acquireVsCodeApi;
  const prevGlob = (globalThis as Record<string, unknown>).acquireVsCodeApi;
  const factory = () => api;
  (window as unknown as Record<string, unknown>).acquireVsCodeApi = factory;
  (globalThis as Record<string, unknown>).acquireVsCodeApi = factory;

  const JMessageEvent = (window as unknown as {
    MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
  }).MessageEvent;
  const respond = (requestId: unknown, response: unknown): void => {
    window.dispatchEvent(
      new JMessageEvent("message", {
        data: { type: "from-extension", message: { type: "response", requestId, response } },
      }),
    );
  };
  const push = (message: Record<string, unknown>): void => {
    window.dispatchEvent(new JMessageEvent("message", { data: { type: "from-extension", message } }));
  };
  const drain = async (type: string, response: unknown): Promise<void> => {
    for (let i = 0; i < 200; i++) {
      const hits = outbound.filter(
        (m) =>
          (m as { __answered?: boolean }).__answered !== true &&
          (m as { type?: string }).type === "request" &&
          (m as { request?: { type?: string } }).request?.type === type,
      );
      if (hits.length > 0) {
        for (const m of hits) {
          (m as { __answered?: boolean }).__answered = true;
          respond(m.requestId, response);
        }
        await new Promise((r) => setTimeout(r, 10));
        return;
      }
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error(`timeout waiting for outbound ${type}`);
  };
  const restore = () => {
    (window as unknown as Record<string, unknown>).acquireVsCodeApi = prevWin;
    (globalThis as Record<string, unknown>).acquireVsCodeApi = prevGlob;
    installDefaultVsCodeHost();
  };
  return { outbound, respond, push, drain, restore };
}

function disposeAllEngines(stores: ReturnType<typeof createStores>): void {
  const actSess = (stores.sessions.activeSession as unknown as { peek(): any }).peek();
  actSess?.dispose?.();
  for (const row of (stores.sessions.sessions as unknown as { peek(): any[] }).peek() ?? []) {
    row?.dispose?.();
  }
  for (const row of (stores.sessions.remoteSessions as unknown as { peek(): any[] }).peek() ?? []) {
    row?.dispose?.();
  }
}

describe("polish-round: store 会话生命周期与订阅清理", () => {
  test("listSessions 列表行不泄露 connection.*ByChannel 订阅，淘汰时 dispose 清理干净", async () => {
    const cap = createCapturer();
    const stores = createStores();
    try {
      const chromeSig = stores.connection.chromeMcpStateByChannel as unknown as {
        listeners: Set<() => void>;
      };
      const baseListenerCount = chromeSig.listeners.size;

      // 故意不回复 init → boot 空白会话不提前进入列表，专注验证列表行本身
      const p1 = stores.sessions.listSessions();
      await cap.drain("list_sessions_request", {
        sessions: [
          { id: "row-1", summary: "R1", lastModified: 100, isCurrentWorkspace: true },
          { id: "row-2", summary: "R2", lastModified: 90, isCurrentWorkspace: true },
          { id: "row-3", summary: "R3", lastModified: 80, isCurrentWorkspace: true },
        ],
      });
      await p1;

      assert.equal((stores.sessions.sessions.value as unknown[]).length, 3);
      assert.equal(
        chromeSig.listeners.size,
        baseListenerCount,
        "未启动通道的列表行不应向 connection.chromeMcpStateByChannel 挂永久订阅",
      );

      // 模拟第二轮刷新淘汰 row-2 与 row-3
      const p2 = stores.sessions.listSessions();
      await cap.drain("list_sessions_request", {
        sessions: [{ id: "row-1", summary: "R1", lastModified: 100, isCurrentWorkspace: true }],
      });
      await p2;

      assert.equal((stores.sessions.sessions.value as unknown[]).length, 1);
      assert.equal(chromeSig.listeners.size, baseListenerCount, "淘汰后订阅数不增长");
    } finally {
      disposeAllEngines(stores);
      cap.restore();
    }
  });
});

describe("polish-round: thinkingTokenEstimate 管道", () => {
  test("system/thinking_tokens 写入真实信号 → ContentBlock/ThinkingBlock 无 WeakMap 崩溃 → result 清零", async () => {
    const cap = createCapturer();
    const stores = createStores();
    try {
      const initReq = cap.outbound.find((m) => m.type === "request" && (m.request as { type?: string })?.type === "init");
      assert.ok(initReq);
      cap.respond(initReq.requestId, { state: { defaultCwd: "/proj" } });

      const session = (await stores.sessions.createSession()) as Record<string, any>;
      await new Promise((r) => setTimeout(r, 0));
      const ch = session.claudeChannelId as string;

      assert.ok(session.thinkingTokenEstimate instanceof StoreSignal, "thinkingTokenEstimate 必须是 StoreSignal 实例");
      assert.equal(session.thinkingTokenEstimate.value, undefined);

      cap.push({ type: "io_message", channelId: ch, message: { type: "system", subtype: "init", session_id: "s-think" }, done: false });
      cap.push({ type: "io_message", channelId: ch, message: { type: "system", subtype: "thinking_tokens", estimated_tokens: 1500 }, done: false });
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(session.thinkingTokenEstimate.value, 1500);

      // 传给 ContentBlock → ThinkingBlock（内部 WeakMap<object, ...> 在 Chromium 遇裸 number 必崩）
      const html = renderToStaticMarkup(
        createElement(ContentBlock, {
          content: {
            key: "th-1",
            version: 1,
            isPartial: true,
            toolResult: { value: undefined },
            progress: { value: undefined },
            questionReplay: { value: undefined },
            content: { type: "thinking", thinking: "analyzing..." },
          },
          context: stores.context as never,
          liveThinkingTokenEstimate: session.thinkingTokenEstimate,
        }),
      );
      assert.ok(html.includes("Thinking"), "ThinkingBlock 正常渲染");

      cap.push({ type: "io_message", channelId: ch, message: { type: "result", subtype: "success", is_error: false }, done: false });
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(session.busy.value, false);
      assert.equal(session.thinkingTokenEstimate.value, undefined, "busy 转 false 后清零 thinkingTokenEstimate");
    } finally {
      disposeAllEngines(stores);
      cap.restore();
    }
  });
});

describe("polish-round: createSession(opts) 与 config 派生信号", () => {
  test("createSession 消费 existingWorktree / isExplicit / initialPermissionMode / sessions 头插 / isSuperseded", async () => {
    const cap = createCapturer();
    const stores = createStores();
    try {
      const initReq = cap.outbound.find((m) => m.type === "request" && (m.request as { type?: string })?.type === "init");
      assert.ok(initReq);
      cap.respond(initReq.requestId, {
        state: {
          defaultCwd: "/proj",
          initialPermissionMode: "acceptEdits",
          isOnboardingEnabled: true,
          forcedLoginMethod: "console",
        },
      });
      await new Promise((r) => setTimeout(r, 20));

      assert.equal(stores.context.isOnboardingEnabled.value, true, "init 同步 isOnboardingEnabled");
      assert.equal(stores.context.forcedLoginMethod.value, "console", "init 同步 forcedLoginMethod");

      // update_state 推送覆盖上述两项（真实宿主推全量 state，保留 initialPermissionMode）
      cap.push({
        type: "request",
        requestId: "upd-cfg",
        request: {
          type: "update_state",
          state: {
            initialPermissionMode: "acceptEdits",
            isOnboardingEnabled: false,
            forcedLoginMethod: "gateway",
          },
        },
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(stores.context.isOnboardingEnabled.value, false, "update_state 刷新 isOnboardingEnabled");
      assert.equal(stores.context.forcedLoginMethod.value, "gateway", "update_state 刷新 forcedLoginMethod");

      const wtSession = (await (stores.sessions.createSession as (o?: Record<string, unknown>) => Promise<Record<string, any>>)({
        existingWorktree: { name: "wt-feat", path: "/repo/.worktrees/wt-feat" },
      })) as Record<string, any>;
      assert.equal(wtSession.isExplicit.value, true, "默认 isExplicit=true");
      assert.equal(wtSession.permissionMode.value, "acceptEdits", "继承 config.initialPermissionMode");
      assert.equal(wtSession.cwd.value, "/repo/.worktrees/wt-feat", "worktree 路径写入 cwd");
      assert.equal((stores.sessions.sessions.value as unknown[])[0], wtSession, "新会话头插进 sessions 列表");

      const superseded = (await (stores.sessions.createSession as (o?: Record<string, unknown>) => Promise<Record<string, any>>)({
        isExplicit: false,
        isSuperseded: () => true,
      })) as Record<string, any>;
      assert.equal(superseded.isExplicit.value, false);
      assert.equal(stores.sessions.activeSession.value, wtSession, "isSuperseded 为真时不抢占 activeSession");
    } finally {
      disposeAllEngines(stores);
      cap.restore();
    }
  });
});

describe("polish-round: AppShell teleportError 订阅", () => {
  afterEach(() => {
    clearAnnouncements();
  });

  test("teleportError 在挂载后发生变更时，经持久 reporter 播报 Error", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const cap = createCapturer();
    const stores = createStores();
    try {
      const initReq = cap.outbound.find((m) => m.type === "request" && (m.request as { type?: string })?.type === "init");
      if (initReq) cap.respond(initReq.requestId, { state: { defaultCwd: "/proj" } });

      await act(async () => {
        root.render(createElement(AppShell, { sessions: stores.sessions as never, context: stores.context as never }));
      });

      // 挂载后触发第一次 teleportError（立即出队泵出）
      await act(async () => {
        stores.sessions.teleportError.value = "branch not found";
      });
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(announcementText.value, "Error: branch not found");

      // DWELL_MS=400ms 后触发第二次 teleportError，确认连续播报均生效
      await new Promise((r) => setTimeout(r, 430));
      await act(async () => {
        stores.sessions.teleportError.value = "network timeout";
      });
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(announcementText.value, "Error: network timeout");
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      disposeAllEngines(stores);
      cap.restore();
    }
  });
});

describe("polish-round: AgentMapDialog yqt 与 Zpe 还原", () => {
  test("stripSubagentHandback 剥除 [Subagent hand-back] 包装与 <usage> 尾标", () => {
    const raw =
      "[Subagent hand-back] extra note\nThe report follows:\n  Line 1\n  Line 2\nagentId: a1b2c3 (for resuming)\n<usage>total_tokens: 42</usage>\n";
    assert.equal(stripSubagentHandback(raw), "Line 1\nLine 2");
    assert.equal(
      stripSubagentHandback("(Subagent completed but returned no output.)"),
      undefined,
    );
    assert.equal(
      stripSubagentHandback("Async agent launched successfully. (This tool result is internal metadata)\nagentId: x1 "),
      undefined,
    );
  });

  test("agentResultText 经 task-notification 择新并回退 Zpe(tool_result)", () => {
    const sessionRows = [
      {
        type: "user",
        createdAt: 200,
        origin: { kind: "task-notification" },
        content: [
          {
            content: {
              type: "text",
              text: "<task-notification><task-id>t-9</task-id><result>Fresh &amp; Clean</result></task-notification>",
            },
          },
        ],
      },
    ];
    assert.equal(
      agentResultText({ taskId: "t-9", result: "stale", resultAt: 100 }, sessionRows),
      "Fresh & Clean",
    );
    assert.equal(
      agentResultText({ taskId: "t-9", result: "newer", resultAt: 300 }, sessionRows),
      "newer",
    );
    assert.equal(
      agentResultText({ taskId: "t-other", summary: "fallback-sum" }, [], undefined, {
        content: "[Subagent hand-back]\nThe report follows:\n  Extracted report\nagentId: abc\n<usage>1</usage>",
      }),
      "Extracted report",
    );
  });
});

describe("polish-round: FilesWithChangesBar 忙碌门控", () => {
  test("busy 且无挂起权限时禁用 Reject all / Accept all / Revert / Undo", () => {
    const html = renderToStaticMarkup(
      createElement(FilesWithChangesBar, {
        session: {
          sessionId: "s-busy",
          busy: { value: true },
          permissionRequests: { value: [] },
          messages: {
            value: [
              {
                type: "assistant",
                content: [{ content: { type: "tool_use", id: "c1", name: "Write", input: { file_path: "/a.ts", content: "x" } } }],
              },
            ],
          },
        },
        context: {} as never,
      }),
    );
    assert.ok(html.includes("disabled"), "busy 且无挂起权限时操作按钮应为 disabled");
  });

  test("存在挂起权限请求时即使 busy=true 也不禁用 Reject all / Accept all", () => {
    const html = renderToStaticMarkup(
      createElement(FilesWithChangesBar, {
        session: {
          sessionId: "s-perm",
          busy: { value: true },
          permissionRequests: {
            value: [
              {
                id: "p1",
                toolName: "Edit",
                inputs: { file_path: "/a.ts", old_string: "a", new_string: "b" },
              },
            ],
          },
          messages: { value: [] },
        },
        context: {} as never,
      }),
    );
    assert.equal(html.includes('disabled=""'), false, "挂起权限等待审批时不禁用按钮");
  });
});
