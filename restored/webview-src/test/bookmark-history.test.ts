/**
 * bookmark-history.test —— 第 38 轮收藏夹/历史记录七缺陷修复的语义钉死。
 *
 * 覆盖(原版锚点 restored/webview/index.pretty.js):
 *   1. $It @271952 删除书签:出站信封**不含 bookmark 键**(原版
 *      ...n!==void 0&&{bookmark:n};宿主守卫 vTe 逐字,a=null 必拒
 *      "malformed bookmark" → 修复前 null 删除永不生效)
 *   2. $It 成功回调:用宿主回传的全量列表 settle(原版 c(d) @5289700 读
 *      response.bookmarks);修复前 settle([]) 把列表清空 → 星标熄灭
 *   3. t0 @271973 面板状态是真信号:写入后订阅者被通知(修复前普通
 *      {value} 对象写入全哑 → 面板冻结)
 *   4. session_archive_changed/session_store_changed 推送 → 出站
 *      list_sessions_request(entryPoint="archive_sync"/"store_sync")
 *      (原版 store 效应 @3884946/@3884962;修复前推送被静默丢弃)
 *   5. archiveSession 归档激活会话 → activeSession 切换到新会话
 *      (原版 replaceActiveSessionIfArchived @3899845)
 *
 * 运行方式:已注册进 scripts/run-tests.mjs webview 测试门 entry 固定清单。
 * engine 释放:每个测试结束 dispose boot/create 两个 session 的
 * EngineSurfaceManager(store-outputStyle.test.ts 同法,防 20s idle 计时器
 * 滞留 node --test 进程)。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import { createStores } from "../store";
import {
  toggleBookmarkForMessage,
  bookmarkListForSession,
  bookmarkPanelState,
  openBookmarksPanel,
} from "../components/ChatAreaParts";

type Stores = ReturnType<typeof createStores>;

/** 捕获出站 + 经真实入站路径(window "message" → connection.readMessages)驱动 */
function harness(stores: Stores): {
  requests: (type: string) => Array<Record<string, unknown>>;
  respond: (requestId: unknown, response: unknown) => void;
  push: (request: Record<string, unknown>) => void;
} {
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
  const push = (request: Record<string, unknown>): void => {
    window.dispatchEvent(
      new JMessageEvent("message", {
        data: {
          type: "from-extension",
          message: { type: "request", requestId: "push-1", request },
        },
      }),
    );
  };
  const requests = (type: string) =>
    outbound.filter(
      (m) =>
        (m as { type?: string }).type === "request" &&
        (m as { request?: { type?: string } }).request?.type === type,
    ) as Array<Record<string, unknown>>;
  return { requests, respond, push };
}

/** 打开书签支持(context.config.bookmarksSupported=true)→ bookmarkHost() 命中 */
function enableBookmarks(stores: Stores): void {
  const config = (stores.context as unknown as {
    config: { value: Record<string, unknown> };
  }).config;
  config.value = { ...(config.value ?? {}), bookmarksSupported: true };
}

/** 取/建带 sessionId 的测试会话 + engine 释放句柄 */
async function testSession(stores: Stores, sessionId: string): Promise<{
  session: Record<string, any>;
  disposeEngines: () => void;
}> {
  // patch1（createSession await opened @200352）：先消化 boot 激活链再 peek
  await flushBootSession();
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as {
    engineSurface?: { dispose(): void };
  } | null;
  let session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | Record<string, any>
    | null;
  if (!session) {
    session = (stores.sessions as unknown as { createSession(): unknown }).createSession() as Record<string, any>;
  }
  if (!session.sessionId.value) session.sessionId.value = sessionId;
  const disposeEngines = (): void => {
    boot?.engineSurface?.dispose();
    (session as unknown as { engineSurface?: { dispose(): void } })?.engineSurface?.dispose();
  };
  return { session, disposeEngines };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("第 38 轮:收藏夹/历史记录语义钉死", () => {
  test("删除书签出站信封不含 bookmark 键;成功 settle 采用宿主回传全量列表(原 @271952/@5289700)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const { session, disposeEngines } = await testSession(stores, "test-session-bm");
    // enableBookmarks 在 testSession（含 boot 激活拍）之后：激活链的 boot IIFE
    // config.set(init state) 会覆写预置的 bookmarksSupported（patch1 时序前提）。
    enableBookmarks(stores);
    try {
      assert.equal(typeof session.bookmarkHost, "function", "bookmarksSupported 后 bookmarkHost 应命中");

      // 新增:乐观置入 + 出站带 bookmark 条目
      toggleBookmarkForMessage(session as never, { uuid: "msg-1", createdAt: 1700000000000 });
      const addReqs = requests("update_session_bookmark");
      assert.equal(addReqs.length, 1);
      const addReq = addReqs[0]!.request as Record<string, any>;
      assert.equal(addReq.sessionId, "test-session-bm");
      assert.equal(addReq.uuid, "msg-1");
      assert.ok("bookmark" in addReq, "新增必须携带 bookmark 条目");

      // 响应宿主全量列表(权威) → 本地列表用宿主回传 settle(缺陷 ② 钉死)
      respond(
        addReqs[0]!.requestId,
        { type: "update_session_bookmark_response", bookmarks: [{ uuid: "msg-1", addedAt: 1700000000000 }] },
      );
      await flush();
      assert.deepEqual(
        bookmarkListForSession(session as never).map((b) => b.uuid),
        ["msg-1"],
        "成功 settle 必须采用宿主回传全量列表(非清空)",
      );

      // 删除:出站信封**不得**携带 bookmark 键(缺陷 ① 钉死)
      toggleBookmarkForMessage(session as never, { uuid: "msg-1", createdAt: 1700000000000 });
      const rmReqs = requests("update_session_bookmark");
      assert.equal(rmReqs.length, 2);
      assert.equal("bookmark" in (rmReqs[1]!.request as object), false, "删除信封省略 bookmark 键(null 会被宿主 vTe 守卫拒绝)");

      // 删除成功响应 → 列表为宿主回传空集
      respond(rmReqs[1]!.requestId, { type: "update_session_bookmark_response", bookmarks: [] });
      await flush();
      assert.deepEqual(bookmarkListForSession(session as never), [], "删除后列表为宿主回传空集");
    } finally {
      disposeEngines();
    }
  });

  test("t0 面板状态写入通知订阅者(真信号,原 @271973)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    harness(stores);
    enableBookmarks(stores);
    const { session, disposeEngines } = await testSession(stores, "test-session-panel");
    try {
      const state = bookmarkPanelState(session as never);
      let notified = 0;
      const off = (state as unknown as { subscribe(fn: () => void): () => void }).subscribe(() => {
        notified++;
      });
      openBookmarksPanel(session as never, "header");
      assert.equal(state.value.visible, true, "openBookmarksPanel 置 visible");
      assert.equal(state.value.selected, null);
      assert.ok(notified > 0, "写入必须通知订阅者(普通 {value} 对象不通知 → 面板冻结缺陷)");
      off();
    } finally {
      disposeEngines();
    }
  });

  test("session_archive_changed/store_changed 推送触发 archive_sync/store_sync 重拉(原 @3884946/@3884962)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond, push } = harness(stores);
    const { disposeEngines } = await testSession(stores, "test-session-push");
    try {
      const before = requests("list_sessions_request").length;
      // patch1 时序前提：boot 的 panel_boot 列表读此刻在飞（原体单飞语义
      // @200493-200497——未应答在飞读会延后 archive_sync 重拉）。先应答它，
      // 再推 archive 变更（与下方 store_changed 段同法；断言语义不变）。
      for (const m of requests("list_sessions_request")) {
        respond((m as { requestId?: unknown }).requestId, { type: "list_sessions_response", sessions: [] });
      }
      await flush();
      push({ type: "session_archive_changed", sessionId: "s1", archived: true });
      await flush();
      assert.ok(
        requests("list_sessions_request").some(
          (m) => (m as { request?: { entryPoint?: string } }).request?.entryPoint === "archive_sync",
        ),
        "archive 推送 → listSessions(archive_sync)",
      );
      assert.ok(requests("get_session_groups").length > 0, "archive 推送 → listSessionGroups");
      // 原体 archive/store 推送走 listSessionsAfterInFlight（@200493-200497：在飞读毕
      // 必重读）——真实宿主总会应答在飞读；此处先应答 archive_sync 在飞列表读，
      // 再推 store_changed（2026-11-21 引导序列批次：单飞守卫随原版语义入树后，
      // 未应答的在飞读会按原体语义延后重拉）。
      for (const m of requests("list_sessions_request")) {
        respond((m as { requestId?: unknown }).requestId, { type: "list_sessions_response", sessions: [] });
      }
      await flush();
      push({ type: "session_store_changed" });
      await flush();
      assert.ok(
        requests("list_sessions_request").some(
          (m) => (m as { request?: { entryPoint?: string } }).request?.entryPoint === "store_sync",
        ),
        "store 推送 → listSessions(store_sync)",
      );
      assert.ok(requests("list_sessions_request").length > before);
    } finally {
      disposeEngines();
    }
  });

  test("归档激活会话 → activeSession 切换到新会话(原 replaceActiveSessionIfArchived @3899845)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const sessions = stores.sessions as unknown as {
      activeSession: { value: Record<string, any> | null };
      archiveSession(id: string): Promise<void>;
      createSession(): unknown;
    };
    const { session, disposeEngines } = await testSession(stores, "test-session-arch");
    try {
      const active = sessions.activeSession.value;
      assert.ok(active, "自举会话已激活");
      const activeId = session.sessionId.value as string;

      const p = sessions.archiveSession(activeId);
      await flush();
      const archReqs = requests("archive_session");
      assert.equal(archReqs.length, 1);
      respond(archReqs[0]!.requestId, { type: "archive_session_response" });
      await p;
      await flush();
      const next = sessions.activeSession.value;
      assert.ok(next, "归档激活会话后自动创建并激活新会话");
      assert.notEqual(next, active, "activeSession 已切换为新的会话对象");
    } finally {
      disposeEngines();
    }
  });
});
