/**
 * store-openInEditor.test —— 侧栏会话点击链 + 书签宿主面出站契约。
 *
 * 真机事故(2026-11-19,磁盘日志实锤):
 *   ①侧栏(SESSION MANAGER)点会话行零反应——context.openInEditor 缺失,
 *     SessionListPanel 可选链静默空转,日志 0 条 open_in_editor 出站。原版链:
 *     qFt I @309725 → context.openInEditor @270039 → connection @179727 出站
 *     {type:"open_in_editor", sessionId, newSessionGroupId, usage}(usage 由宿主
 *     channel.ts:1470 parseSessionUsage 解析做 session_list_row_clicked 埋点)。
 *     Mh @185776:远程行 sessionId 加 "remote:" 前缀(Fk @185771)、空 id→undefined。
 *   ②书签点击 "host.getSessionBookmarks is not a function"/"host.updateSessionBookmark
 *     is not a function"——bookmarkHost 原体 @195082 返回 connection 宿主面
 *     (三方法 @179607-179630,响应解包 .bookmarks/.texts),还原面曾返回空对象 {}。
 *
 * 钉死:出站形状(含 usage 第三参/undefined 键保留)、bookmarkHost 门控与三方法
 * 解包、qFt 三入口形状(行点击 remote: 前缀在 SessionListPanel,此处钉 store 面)。
 */
import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import { createStores } from "../store";

type Stores = ReturnType<typeof createStores>;

/** 捕获出站(同 store-sessionListShape.test.ts harness) */
function harness(stores: Stores) {
  const outbound: Array<Record<string, unknown>> = [];
  (stores.connection as unknown as { api: { postMessage: (m: unknown) => void } }).api = {
    postMessage: (m: unknown) => outbound.push(m as Record<string, unknown>),
  };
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
  /** 找首个未应答的指定 type 出站 request;found 标记防重复应答 */
  const findRequest = (type: string): Record<string, unknown> => {
    const hit = outbound.find(
      (m) =>
        (m as { __answered?: boolean }).__answered !== true &&
        (m as { type?: string }).type === "request" &&
        (m as { request?: { type?: string } }).request?.type === type,
    ) as { __answered?: boolean; requestId?: unknown; request?: Record<string, unknown> } | undefined;
    assert.ok(
      hit,
      `expected outbound ${type}; saw ${JSON.stringify(
        outbound.map((m) => (m as { request?: { type?: string } }).request?.type ?? (m as { type?: string }).type),
      )}`,
    );
    hit.__answered = true;
    return { ...(hit.request as Record<string, unknown>), __requestId: hit.requestId };
  };
  return { outbound, respond, findRequest };
}

/** 真实 store(boot 自举会话,同 sessionListShape 测试);patch1 后激活异步——先消化激活链 */
async function bootSession(stores: Stores): Promise<Record<string, unknown>> {
  await flushBootSession();
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | Record<string, unknown>
    | undefined;
  assert.ok(boot, "boot session missing");
  return boot;
}

describe("context.openInEditor(原 @270039 → connection @179727)", () => {
  test("出站 {type:'open_in_editor', sessionId, newSessionGroupId, usage} —— usage 第三参透传", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { respond, findRequest } = harness(stores);
    const usage = { openState: "idle", isRemote: false };
    const p = stores.context.openInEditor("sess-1", void 0, usage);
    const req = findRequest("open_in_editor");
    assert.equal(req.type, "open_in_editor");
    assert.equal(req.sessionId, "sess-1");
    assert.equal(req.newSessionGroupId, undefined);
    assert.deepEqual(req.usage, usage);
    respond(req.__requestId, { type: "open_in_editor_response" });
    await p;
  });

  test("组内新会话(原 te @309782):仅 newSessionGroupId,sessionId undefined", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { respond, findRequest } = harness(stores);
    const p = stores.context.openInEditor(void 0, "grp-7");
    const req = findRequest("open_in_editor");
    assert.equal(req.sessionId, undefined);
    assert.equal(req.newSessionGroupId, "grp-7");
    respond(req.__requestId, { type: "open_in_editor_response" });
    await p;
  });
});

describe("bookmarkHost(原 @195082:支持时返回 connection 宿主面)", () => {
  test("bookmarksSupported!==true → undefined(header 书签按钮 null)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const session = await bootSession(stores);
    assert.equal((session.bookmarkHost as () => unknown)(), undefined);
  });

  test("bookmarksSupported===true → 三方法出站并解包 .bookmarks/.texts", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { outbound, respond, findRequest } = harness(stores);
    const session = await bootSession(stores);
    // config 预置须在 boot 激活拍（bootSession 内 flush）之后：激活链的 boot IIFE
    // config.set(init state) 会覆写预置值（patch1 时序前提；断言语义不变）
    (stores.context.config as unknown as { set(v: unknown): void }).set({ bookmarksSupported: true });
    const host = (session.bookmarkHost as () => Record<string, unknown> | undefined)();
    assert.ok(host, "bookmarkHost should return the connection face when supported");

    // getSessionBookmarks:响应解包 .bookmarks(消费面 reloadSessionBookmarks 期望数组)
    const p1 = (host.getSessionBookmarks as (id: string) => Promise<unknown>)("s-1");
    const req1 = findRequest("get_session_bookmarks");
    assert.equal(req1.sessionId, "s-1");
    respond(req1.__requestId, { type: "get_session_bookmarks_response", bookmarks: [{ uuid: "u1" }] });
    assert.deepEqual(await p1, [{ uuid: "u1" }]);

    // updateSessionBookmark:bookmark 仅在非 undefined 时出站(原 @179612 条件展开)
    const p2 = (host.updateSessionBookmark as (id: string, uuid: string, b?: unknown) => Promise<unknown>)("s-1", "u1", { note: "x" });
    const req2 = findRequest("update_session_bookmark");
    assert.equal(req2.uuid, "u1");
    assert.deepEqual(req2.bookmark, { note: "x" });
    respond(req2.__requestId, { type: "update_session_bookmark_response", bookmarks: [] });
    assert.deepEqual(await p2, []);

    // 清除分支:bookmark=undefined → 出站无 bookmark 键(原体 ...(n!==void 0 && {bookmark:n}))
    const p3 = (host.updateSessionBookmark as (id: string, uuid: string) => Promise<unknown>)("s-1", "u1");
    const req3 = findRequest("update_session_bookmark");
    assert.equal("bookmark" in req3, false);
    respond(req3.__requestId, { type: "update_session_bookmark_response", bookmarks: [] });
    await p3;

    // getBookmarkedResponses:响应解包 .texts
    const p4 = (host.getBookmarkedResponses as (id: string, uuids: string[]) => Promise<unknown>)("s-1", ["u1"]);
    const req4 = findRequest("get_bookmarked_responses");
    assert.deepEqual(req4.uuids, ["u1"]);
    respond(req4.__requestId, { type: "get_bookmarked_responses_response", texts: { u1: "hello" } });
    assert.deepEqual(await p4, { u1: "hello" });
    void outbound;
  });
});

describe("openSession → launch resume(原版 @196392-196405 九参)", () => {
  test("openSession 后 launch_claude 携带 resume=sessionId + freshStartIfUnresumable", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { outbound, respond } = harness(stores);
    // openSession(裸记录入参,宿主回包形状)——sessionId 写入 sessionIdSig,
    // resolve 应答后 __launchChannel 发 resume
    void stores.sessions.openSession({ id: "sess-hist-1", summary: "old chat" } as unknown as Record<string, unknown>);
    // 应答所有 resolve_session_request(openSession 内 await;boot 不发该类型)
    for (let i = 0; i < 100; i++) {
      const pending = outbound.filter(
        (m) => (m as { __answered?: boolean }).__answered !== true &&
          (m as { type?: string }).type === "request" &&
          (m as { request?: { type?: string } }).request?.type === "resolve_session_request",
      );
      if (pending.length === 0) break;
      for (const m of pending) {
        (m as { __answered?: boolean }).__answered = true;
        respond((m as { requestId?: unknown }).requestId, { cwd: "/tmp/x", summary: "old chat" });
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    // 新链(第 39 轮):launch 由 watcher→loadFromServer 尾部发出,先应答
    // get_session_request(空 messages 亦可——契约只验出站形状)
    for (let i = 0; i < 100; i++) {
      const pendingGs = outbound.filter(
        (m) => (m as { __answered?: boolean }).__answered !== true &&
          (m as { type?: string }).type === "request" &&
          (m as { request?: { type?: string } }).request?.type === "get_session_request",
      );
      const launchCount = outbound.filter((m) => (m as { type?: string }).type === "launch_claude").length;
      if (pendingGs.length === 0 && launchCount >= 2) break;
      for (const m of pendingGs) {
        (m as { __answered?: boolean }).__answered = true;
        respond((m as { requestId?: unknown }).requestId, { type: "get_session_response", messages: [] });
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    // launch_claude 是裸消息(非 request 信封)——取 openSession 之后的最后一条
    const launches = outbound.filter((m) => (m as { type?: string }).type === "launch_claude") as Array<Record<string, unknown>>;
    assert.ok(launches.length >= 1, "expected launch_claude outbound");
    const last = launches[launches.length - 1];
    assert.equal(last.resume, "sess-hist-1");
    // 本地无 assistant 回复 + sessionId 有值 + 非 remote → freshStartIfUnresumable=true
    assert.equal(last.freshStartIfUnresumable, true);
    assert.equal(last.permissionMode, "auto");
  });

  // 注:jsdom boot 会话不立即 launch(等 init/config),boot 无 resume 的契约由
  // sessionIdSig.peek()(undefined)平凡保证,不设独立用例。
});

describe("openSession → loadFromServer(原 @195844 + watcher @200172)", () => {
  test("watcher 触发 get_session_request(transcript_open),应答后 messages 渲染 + resume launch 单发", async () => {
        // patch1 隔离：本用例的 openSession 流程自带应答排空（resolve/get_session），
    // setup 默认桩的 init 应答会引入 boot 激活/launch 并发流。装静默桩还原
    // pre-patch1 等价环境（openSession 不依赖 opened 决议；watcher 时序同旧）。
    (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
      postMessage: () => {},
      getState: () => ({}),
      setState: () => {},
    });
  const stores = createStores();
    const { outbound, respond } = harness(stores);
    void stores.sessions.openSession({ id: "sess-hist-9", summary: "old chat" });
    // 应答 resolve_session_request(openSession IIFE)
    for (let i = 0; i < 100; i++) {
      const pending = outbound.filter(
        (m) => (m as { __answered?: boolean }).__answered !== true &&
          (m as { type?: string }).type === "request" &&
          (m as { request?: { type?: string } }).request?.type === "resolve_session_request",
      );
      if (pending.length === 0) break;
      for (const m of pending) {
        (m as { __answered?: boolean }).__answered = true;
        respond((m as { requestId?: unknown }).requestId, { cwd: "/tmp/hist" });
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    // watcher → loadFromServer → get_session_request(purpose=transcript_open)
    let gsr: Record<string, unknown> | undefined;
    for (let i = 0; i < 100; i++) {
      gsr = outbound.find(
        (m) => (m as { __answered?: boolean }).__answered !== true &&
          (m as { type?: string }).type === "request" &&
          (m as { request?: { type?: string } }).request?.type === "get_session_request",
      ) as Record<string, unknown> | undefined;
      if (gsr !== undefined) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.ok(gsr, "expected get_session_request outbound (watcher → loadFromServer)");
    const req = (gsr as { request?: Record<string, unknown> }).request as Record<string, unknown>;
    assert.equal(req.sessionId, "sess-hist-9");
    assert.equal(req.purpose, "transcript_open");
    (gsr as { __answered?: boolean }).__answered = true;
    respond((gsr as { requestId?: unknown }).requestId, {
      type: "get_session_response",
      messages: [
        { type: "user", uuid: "u1", session_id: "sess-hist-9", parent_tool_use_id: null, message: { role: "user", content: "旧问题" } },
        { type: "assistant", uuid: "a1", session_id: "sess-hist-9", parent_tool_use_id: null, message: { role: "assistant", content: [{ type: "text", text: "旧回答" }] } },
      ],
    });
    await new Promise((r) => setTimeout(r, 40));
    // messages 渲染(原 loadFromServer 主产出)
    const session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as { messages?: { value?: unknown[] } } | null;
    assert.ok(session, "active session missing");
    const rows = (session.messages?.value ?? []) as Array<{ type?: string; content?: unknown }>;
    assert.ok(rows.length >= 2, `expected >=2 rows, got ${rows.length}`);
    // 尾部 launch:resume 单发(jsdom boot 会话不 launch,见前注;恰一条且带 resume)
    const launches = outbound.filter((m) => (m as { type?: string }).type === "launch_claude") as Array<Record<string, unknown>>;
    assert.equal(launches.length, 1, `expected openSession launch only, got ${launches.length}`);
    const last = launches[launches.length - 1];
    assert.equal(last.resume, "sess-hist-9");
    // 原体 @196437 语义:load 后 messages 已含 assistant 回复 → freshStart=false
    // (已有可见历史时,resume 失败不得清空换新)
    assert.equal(last.freshStartIfUnresumable, false);
  });

  test("isOffline 语义(原 @195635):load 失败后(无通道+有 id+无消息+不在加载)→ true", async () => {
        // patch1 隔离：本用例的 openSession 流程自带应答排空（resolve/get_session），
    // setup 默认桩的 init 应答会引入 boot 激活/launch 并发流。装静默桩还原
    // pre-patch1 等价环境（openSession 不依赖 opened 决议；watcher 时序同旧）。
    (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
      postMessage: () => {},
      getState: () => ({}),
      setState: () => {},
    });
  const stores = createStores();
    const { outbound, respond } = harness(stores);
    void stores.sessions.openSession({ id: "sess-io", summary: "io" });
    const drainType = (type: string, response: unknown, markError = false) => {
      for (let i = 0; i < 100; i++) {
        const pending = outbound.filter(
          (m) => (m as { __answered?: boolean }).__answered !== true &&
            (m as { type?: string }).type === "request" &&
            (m as { request?: { type?: string } }).request?.type === type,
        );
        if (pending.length === 0) return;
        for (const m of pending) {
          (m as { __answered?: boolean }).__answered = true;
          respond((m as { requestId?: unknown }).requestId, markError ? { type: "error", error: "boom" } : response);
        }
        void Promise.resolve().then(() => {});
      }
    };
    drainType("resolve_session_request", { cwd: "/tmp/io" });
    // get_session 以错误应答 → loadFromServer catch → loadFailed=true、loadingPromise 清空
    drainType("get_session_request", undefined, true);
    await new Promise((r) => setTimeout(r, 30));
    const session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as Record<string, any>;
    assert.equal(session.loadFailed.value, true, "loadFailed should be true after error response");
    // 四条件:无通道(claudeChannelId undefined)+有 id+无消息+不在加载
    assert.equal((session.isOffline as () => boolean)(), true);
  });
});
