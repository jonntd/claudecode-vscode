import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { act } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import { createStores } from "../store";
import { ComposerStatsRow } from "../components/composerStats/ComposerStatsRow";

const flush = () => new Promise((r) => setTimeout(r, 0));

function disposeAllEngines(stores: ReturnType<typeof createStores>): void {
  for (const s of stores.sessions.sessions.value) {
    s.engineSurface?.dispose();
  }
}

describe("store-usage-cache", () => {
  test("assistant 流式首帧与完成帧同 message.id 去重，不稀释 cacheReadTokens", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    await flushBootSession();
    const session = (stores.sessions.activeSession.value ??
      (await stores.sessions.createSession())) as unknown as Record<string, any>;
    const ch = await (session as unknown as { __launchChannel(): Promise<string> }).__launchChannel();
    const deliverIo = (message: Record<string, unknown>): void => {
      (stores.connection as unknown as { enqueueFromHost(m: unknown): void }).enqueueFromHost({
        type: "io_message",
        channelId: ch,
        message,
      });
    };

    // 1. 流式起始快照帧（output_tokens: 0, cache_read: 0）
    deliverIo({
      type: "assistant",
      uuid: "u-1",
      message: {
        id: "msg-1",
        role: "assistant",
        content: [{ type: "text", text: "" }],
        usage: {
          input_tokens: 29977,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
          output_tokens: 0,
        },
      },
    });

    // 2. 同 message.id 完成帧（真实 input_tokens + cache_read_input_tokens）
    deliverIo({
      type: "assistant",
      uuid: "u-1",
      message: {
        id: "msg-1",
        role: "assistant",
        content: [{ type: "text", text: "ok" }],
        usage: {
          input_tokens: 8460,
          cache_read_input_tokens: 19136,
          cache_creation_input_tokens: 0,
          output_tokens: 305,
        },
      },
    });
    await flush();

    const u = session.usageData.peek();
    assert.equal(u.cacheReadTokens, 19136);
    assert.equal(u.inputTokens, 8460 + 19136);
    assert.equal(u.outputTokens, 305);

    disposeAllEngines(stores);
  });

  test("getSession 回放历史会话时恢复 usageData 中的 cacheReadTokens 与 inputTokens", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    await flushBootSession();

    const origGetSession = stores.connection.getSession.bind(stores.connection);
    (stores.connection as unknown as { getSession: (id: string) => Promise<unknown> }).getSession =
      async () => ({
        messages: [
          {
            type: "user",
            uuid: "u-user-1",
            message: { role: "user", content: [{ type: "text", text: "hi" }] },
          },
          {
            type: "assistant",
            uuid: "u-asst-1",
            message: {
              id: "msg-hist-1",
              role: "assistant",
              content: [{ type: "text", text: "" }],
              usage: { input_tokens: 29331, cache_read_input_tokens: 0, output_tokens: 0 },
            },
          },
          {
            type: "assistant",
            uuid: "u-asst-1",
            message: {
              id: "msg-hist-1",
              role: "assistant",
              content: [{ type: "text", text: "hello" }],
              usage: { input_tokens: 237, cache_read_input_tokens: 27136, output_tokens: 312 },
            },
          },
        ],
      });

    try {
      const session = (stores.sessions.activeSession.value ??
        (await stores.sessions.createSession())) as unknown as Record<string, any>;
      if (!session.sessionId.value) session.sessionId.value = "sess-hist-cache";
      (session as unknown as { __setClaudeChannelId(v: string | undefined): void }).__setClaudeChannelId("ch-hist-cache");
      await (session.loadFromServer as () => Promise<void>)();
      await flush();

      const u = session.usageData.peek();
      assert.equal(u.cacheReadTokens, 27136);
      assert.equal(u.inputTokens, 237 + 27136);
      assert.equal(u.outputTokens, 312);
    } finally {
      (stores.connection as unknown as { getSession: typeof origGetSession }).getSession = origGetSession;
      disposeAllEngines(stores);
    }
  });

  test("ComposerStatsRow 小比例非零缓存命中保留小数，不误显 0%", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          <ComposerStatsRow
            cacheReadTokens={64}
            inputTokens={28381}
            totalTokens={28609}
            contextWindow={200000}
            hasMessages={true}
          />,
        );
      });
      assert.match(container.textContent ?? "", /缓存命中 0\.2%/);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
