/**
 * connection.test —— 连接层（P1）契约测试。
 *
 * 验证：
 *   1. 请求/响应往返（信封 channelId、outstandingRequests 解析）
 *   2. io_message → 按通道流（PushStream async-iterable）
 *   3. 宿主反向请求 → 处理器注册表（tool_permission_request/update_state）
 *   4. close_channel → 流终止
 *   5. PushStream done/error 语义
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { PanelConnection, PushStream } from "../connection";
import { createStores } from "../store";

/** 捕获出站消息的 mock vscode api */
function makeHarness() {
  const outbound: Array<Record<string, unknown>> = [];
  let inboundHandler: ((m: unknown) => void) | null = null;
  // patch1（createSession await opened @200352）适配：安装**仅捕获**桩吞掉
  // window.acquireVsCodeApi（setup 默认桩会对 init 应答 → requestInit 的
  // config.set(undefined) 在用例断言后到达并覆盖 update_state 落值）。本文件
  // 不依赖 boot 激活，静默捕获即可（原 pre-patch1 等价环境）。
  const prevApi = (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi;
  (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
    postMessage: () => {},
    getState: () => ({}),
    setState: () => {},
  });
  const conn = new PanelConnection();
  // 覆盖 postMessage 与窗口监听：出站记录、入站直驱
  (conn as unknown as { api: VsCodeApiLike }).api = {
    postMessage: (msg: unknown) => { outbound.push(msg as Record<string, unknown>); },
    getState: () => ({}),
    setState: (s: unknown) => s,
  };
  (conn as unknown as { deliverFromHost: (m: unknown) => void }).deliverFromHost = (m: unknown) => {
    (conn as unknown as { enqueueFromHost: (m: unknown) => void }).enqueueFromHost(m as Record<string, unknown>);
  };
  // 还原 setup 默认桩（本文件在 entry 最前，泄漏会吞掉后续文件的 init 应答）
  (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = prevApi;
  return { conn, outbound, setInbound: () => {} };
}

interface VsCodeApiLike {
  postMessage(msg: unknown): void;
  getState(): unknown;
  setState(state: unknown): unknown;
}

describe("connection 请求/响应", () => {
  test("sendRequest 出站信封含 channelId/requestId；响应按 requestId 路由", async () => {
    const { conn, outbound } = makeHarness();
    const promise = conn.sendRequest({ type: "get_claude_state" }, "ch-1");
    // 出站信封
    const sent = outbound.find((m) => (m as { type?: string }).type === "request") as Record<string, unknown>;
    assert.ok(sent, "出站 request 信封");
    assert.equal(sent.channelId, "ch-1");
    assert.equal((sent.request as Record<string, unknown>).type, "get_claude_state");
    // 模拟宿主响应（经 fromHost 队列）
    (conn as unknown as { enqueueFromHost: (m: unknown) => void }).enqueueFromHost({
      type: "response",
      requestId: sent.requestId,
      response: { type: "get_claude_state_response", config: { ok: 1 } },
    });
    const response = (await promise) as { config: { ok: number } };
    assert.equal(response.config.ok, 1);
  });

  test("error 响应 → promise reject；同通道 interrupt 触发", async () => {
    const { conn, outbound } = makeHarness();
    const promise = conn.sendRequest({ type: "init" }, "ch-err");
    const sent = outbound.find((m) => (m as { type?: string }).type === "request") as Record<string, unknown>;
    (conn as unknown as { enqueueFromHost: (m: unknown) => void }).enqueueFromHost({
      type: "response",
      requestId: sent.requestId,
      response: { type: "error", error: "boom" },
    });
    await assert.rejects(promise, /boom/);
  });

  test("io_message → 按通道流路由；close_channel → 流终止", async () => {
    const { conn } = makeHarness();
    const stream = conn.launchClaude("ch-io", "/tmp/project");
    const collected: unknown[] = [];
    void (async () => {
      for await (const m of stream) collected.push(m);
    })();
    const deliver = (m: unknown) => (conn as unknown as { enqueueFromHost: (m: unknown) => void }).enqueueFromHost.call(conn, m);
    deliver({ type: "io_message", channelId: "ch-io", message: { type: "system", subtype: "init" } });
    deliver({ type: "io_message", channelId: "ch-io", message: { type: "assistant", message: { content: [] } } });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(collected.length, 2);
    deliver({ type: "close_channel", channelId: "ch-io" });
    await new Promise((r) => setTimeout(r, 30));
    // 流已终止：close 后不再累积
    const before = collected.length;
    deliver({ type: "io_message", channelId: "ch-io", message: { type: "user" } });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(collected.length, before);
  });
});

describe("connection 反向请求", () => {
  test("注册处理器 → 宿主反向请求得到响应（tool_permission_request）", async () => {
    const { conn, outbound } = makeHarness();
    conn.onReverseRequest("tool_permission_request", async (request) => {
      return { type: "tool_permission_response", decision: "allow", request };
    });
    conn.processRequest({ requestId: "rv1", request: { type: "tool_permission_request", tool: "Bash" } });
    await new Promise((r) => setTimeout(r, 30));
    const sent = outbound.find((m) => (m as { type?: string; requestId?: string }).type === "response" && (m as { requestId?: string }).requestId === "rv1") as { response: Record<string, unknown> };
    assert.ok(sent, "rv1 响应未出站");
    assert.equal(sent.response.type, "tool_permission_response");
    assert.equal((sent.response as Record<string, unknown>).decision, "allow");
  });

  test("未注册的反向请求 → 不回 response 信封（原体 @180024-180294 应答仅 4 类；处理不崩溃）", async () => {
    const { conn, outbound } = makeHarness();
    conn.processRequest({ requestId: "rv2", request: { type: "focus_input" } });
    await new Promise((r) => setTimeout(r, 30));
    const sent = outbound.find((m) => (m as { type?: string; requestId?: string }).type === "response" && (m as { requestId?: string }).requestId === "rv2");
    // focus_input 属 fire-and-forget 族（原体 case 无 response send @180074-180077）——
    // 应答语义对齐后不回信封（第 44 轮；宿主 send 路径无 outstanding 簿记）。
    assert.equal(sent, undefined, "fire-and-forget 族不回 response 信封");
  });

  test("update_state → config/authStatus 信号落值", async () => {
    const { conn } = makeHarness();
    conn.processRequest({ requestId: "rv3", request: { type: "update_state", state: { authStatus: { isLoggedIn: true }, modelSetting: "opus" } } });
    await new Promise((r) => setTimeout(r, 30));
    const cfg = conn.config.peek() ?? {};
    assert.deepEqual(cfg.authStatus, { isLoggedIn: true });
    assert.equal(cfg.modelSetting, "opus");
    assert.deepEqual(conn.authStatus.peek(), { isLoggedIn: true });
  });
});

describe("PushStream 语义", () => {
  test("enqueue → async 迭代消费；done → 迭代结束", async () => {
    const stream = new PushStream<number>();
    const out: number[] = [];
    void (async () => {
      for await (const v of stream) out.push(v);
    })();
    stream.enqueue(1);
    stream.enqueue(2);
    stream.done();
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(out, [1, 2]);
  });

  test("error → 迭代抛出", async () => {
    const stream = new PushStream<number>();
    void (async () => {
      for await (const v of stream) void v;
    })().catch((e) => {
      assert.match(e.message, /broken/);
    });
    stream.error(Error("broken"));
    await new Promise((r) => setTimeout(r, 30));
  });
});

/* ── openContent 全链路（store→connection→open_content；原 @270027/@179551）── */

describe("openContent(fileOpener 全链路)", () => {
  test("PanelConnection.openContent(原 @179551-179557):出站 {type:\"open_content\", content, fileName, editable} → 响应取 .updatedContent", async () => {
    const { conn, outbound } = makeHarness();
    const promise = conn.openContent("<diag>err</diag>", "Diagnostics: VSCode Problems", false);
    const sent = outbound.find((m) => (m as { type?: string }).type === "request") as Record<string, unknown>;
    assert.ok(sent, "出站 request 信封");
    // 三参语义以 editable 为准:editable 进 payload(原 @179552)
    assert.deepEqual(sent.request, {
      type: "open_content",
      content: "<diag>err</diag>",
      fileName: "Diagnostics: VSCode Problems",
      editable: false,
    });
    (conn as unknown as { enqueueFromHost: (m: unknown) => void }).enqueueFromHost({
      type: "response",
      requestId: sent.requestId,
      response: { type: "open_content_response", updatedContent: "<diag>err EDITED</diag>" },
    });
    assert.equal(await promise, "<diag>err EDITED</diag>");
  });

  test("rowContext.fileOpener.openContent 无连接 resolve undefined(原 @270027,不出站)", async () => {
    const stores = createStores();
    // 构造即 connected(原 @310445)→ 先显式断开,钉死无连接分支
    stores.connection.state.set("disconnected");
    const outbound: Array<Record<string, unknown>> = [];
    (stores.connection as unknown as { api: { postMessage: (m: unknown) => void } }).api = {
      postMessage: (m: unknown) => outbound.push(m as Record<string, unknown>),
    };
    const opener = stores.rowContext.fileOpener as unknown as {
      openContent: (content: string, fileName: string, editable: boolean) => Promise<string | undefined>;
    };
    const result = await opener.openContent("x", "y", false);
    assert.equal(result, undefined, "无连接路径 resolve void(原 @270030)");
    assert.equal(
      outbound.some((m) => (m as { request?: { type?: string } }).request?.type === "open_content"),
      false,
      "无连接不下发 open_content",
    );
  });

  test("rowContext.fileOpener.openContent 连接在:委托 connection.openContent 走真实信封", async () => {
    const stores = createStores();
    const outbound: Array<Record<string, unknown>> = [];
    (stores.connection as unknown as { api: { postMessage: (m: unknown) => void } }).api = {
      postMessage: (m: unknown) => outbound.push(m as Record<string, unknown>),
    };
    assert.equal(stores.connection.state.peek(), "connected", "构造即 connected(原 @310445)");
    const opener = stores.rowContext.fileOpener as unknown as {
      openContent: (content: string, fileName: string, editable: boolean) => Promise<string | undefined>;
    };
    const promise = opener.openContent("body", "Write a.ts", false);
    const sent = outbound.find((m) => (m as { type?: string }).type === "request") as Record<string, unknown>;
    assert.ok(sent, "连接在下发 open_content");
    assert.deepEqual(sent.request, { type: "open_content", content: "body", fileName: "Write a.ts", editable: false });
    // 经真实入站路径(readMessages ← window "from-extension")驱动响应
    // (jsdom 的 Event 必须用 jsdom window 自带的 MessageEvent 构造器——Node 全局
    // MessageEvent 是 undici 的,dispatchEvent 会拒收)
    const JMessageEvent = (window as unknown as { MessageEvent: new (type: string, init?: { data?: unknown }) => Event }).MessageEvent;
    const deliver = (requestId: unknown, response: unknown): void => {
      window.dispatchEvent(
        new JMessageEvent("message", {
          data: { type: "from-extension", message: { type: "response", requestId, response } },
        }),
      );
    };
    deliver(sent.requestId, { type: "open_content_response", updatedContent: "body2" });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(await promise, "body2", "store→connection→open_content→.updatedContent 全链路");
  });
});
