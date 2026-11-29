/**
 * store-sessionListShape.test —— 会话列表「宿主裸记录 → 信号形会话对象」形状契约。
 *
 * 真机事故(2026-11-19):还原面把 list_sessions_request / list_remote_sessions 的
 * 裸记录直接入列,而消费面(原 Tle SessionList、AppShell teleportOrActivate
 * session.isRemote.value @438、activate_session @182、SessionListPanel 行点击链)
 * 一律读 `.value` → 点历史消息即崩 "Cannot read properties of undefined (reading
 * 'value')"。本测以真实宿主回包形状(裸记录)驱动 store,钉死:
 *   - mergeServerSessions(原 doListSessions @200827-200925 + fromServer @195661 +
 *     gq @194750 + aGe 排序 @199998):信号面/自定义标题优先/lastActivity 排序
 *   - 二次列表 id 匹配复用对象身份(activeSession 引用不破)+ advanceActivityTime
 *   - renameSession(原 adoptPersistedTitle @200548-200560):写信号不换行
 *   - mergeRemoteSessions(原 fromRemoteServer @195692):isRemote/remoteRepo/remoteStatus
 *   - SessionList 消费面全信号读取零抛出(崩溃回归)
 */
import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import { createStores } from "../store";

type Stores = ReturnType<typeof createStores>;

/** 捕获出站 + 经真实入站路径驱动响应(同 store-outputStyle.test.ts harness) */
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
  /** 等指定内层 type 的出站 request 出现并应答。
   *  出站信封(connection.sendRequest @243-263):{type:"request", channelId?,
   *  requestId, request:{type,...}}。boot 自举也有 list_sessions_request
   *  (@2897 fire-and-forget),按「首个未应答匹配」顺序消化。 */
  const drain = async (type: string, response: unknown): Promise<void> => {
    for (let i = 0; i < 200; i++) {
      const target = outbound.find(
        (m) =>
          (m as { __answered?: boolean }).__answered !== true &&
          (m as { type?: string }).type === "request" &&
          (m as { request?: { type?: string } }).request?.type === type,
      ) as Record<string, unknown> | undefined;
      if (target !== undefined) {
        // 应答所有未答的同类请求(boot fire-and-forget 与显式调用并存时,漏答
        // 显式那条会让 await 卡死;宿主对每请求皆回,同构照做)
        for (let pass = 0; pass < 3; pass++) {
          for (const m of outbound) {
            const mm = m as { __answered?: boolean; type?: string; requestId?: string; request?: { type?: string } };
            if (mm.__answered === true || mm.type !== "request" || mm.request?.type !== type) continue;
            mm.__answered = true;
            respond(mm.requestId, response);
          }
          await new Promise((r) => setTimeout(r, 10));
        }
        return;
      }
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error(
      `no outbound request of type ${type}; saw ${JSON.stringify(
        outbound.map((m) => (m as { request?: { type?: string } }).request?.type ?? (m as { type?: string }).type),
      )}`,
    );
  };
  return { outbound, respond, drain };
}

/** 真实 store(boot 自举会话释放 engineSurface,同 outputStyle 测试注释) */
function freshStores(): { stores: Stores; disposeEngines: () => void } {
  const stores = createStores();
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | { engineSurface?: { dispose(): void } }
    | null;
  return {
    stores,
    disposeEngines: () => boot?.engineSurface?.dispose(),
  };
}

/** 宿主 list_sessions_request 回包的真实形状(裸记录) */
const SERVER_ROWS = [
  {
    id: "s1", summary: "First chat", lastModified: 100, isCurrentWorkspace: true,
    worktree: { path: "/w1" }, gitBranch: "main", fileSize: 42,
  },
  {
    id: "s2", customTitle: "Renamed chat", lastActivity: 200, isCurrentWorkspace: true,
    unreadable: true, teleportBranch: "feat/x",
  },
  { id: "s3", summary: "Other folder", lastModified: 999, isCurrentWorkspace: false },
];

describe("sessionListShape(裸记录→信号对象,真机点历史消息崩溃回归)", () => {
  test("listSessions:裸记录映射为信号形对象 + customTitle 优先 + lastActivity 排序 + isCurrentWorkspace 过滤", async () => {
    const { stores, disposeEngines } = freshStores();
    try {
      const h = harness(stores);
      const p = stores.sessions.listSessions();
      await h.drain("list_sessions_request", { sessions: SERVER_ROWS });
      await p;
      const list = stores.sessions.sessions.value as any[];
      assert.equal(list.length, 2, "isCurrentWorkspace:false 行被过滤");
      // aGe 语义:lastModifiedTime desc → s2(lastActivity 200)在 s1(100)前
      assert.equal(list[0].sessionId.value, "s2");
      assert.equal(list[1].sessionId.value, "s1");
      // fromServer 信号面 @195661
      const [s2, s1] = list;
      assert.equal(s2.summary.value, "Renamed chat", "customTitle 覆盖 summary(adoptPersistedTitle 并集)");
      assert.equal(s2.hasPersistedTitle.value, true);
      assert.equal(s2.unreadable.value, true);
      assert.equal(s2.remoteRepo.value.branch, "feat/x", "teleportBranch→remoteRepo");
      assert.equal(s2.lastModifiedTime.value, 200);
      assert.equal(s1.transcriptOnDisk, true);
      assert.equal(s1.cwd.value, "/w1", "worktree.path→cwd");
      assert.equal(s1.gitBranch.value, "main");
      assert.equal(s1.fileSize.value, 42);
      assert.equal(s1.archived.value, false);
      assert.equal(s1.isRemote.value, false);
      assert.equal(typeof s1.advanceActivityTime, "function");
    } finally {
      disposeEngines();
    }
  });

  test("二次 listSessions:id 匹配复用对象身份(activeSession 引用不破)+ advanceActivityTime 刷新", async () => {
    const { stores, disposeEngines } = freshStores();
    try {
      const h = harness(stores);
      let p = stores.sessions.listSessions();
      await h.drain("list_sessions_request", { sessions: SERVER_ROWS });
      await p;
      const first = stores.sessions.sessions.value as any[];
      const s1 = first.find((s) => s.sessionId.value === "s1");
      assert.ok(s1);
      p = stores.sessions.listSessions();
      await h.drain("list_sessions_request", {
        sessions: [{ ...SERVER_ROWS[0], lastActivity: 300 }, SERVER_ROWS[1]],
      });
      await p;
      const second = stores.sessions.sessions.value as any[];
      const s1b = second.find((s) => s.sessionId.value === "s1");
      assert.equal(s1b, s1, "同 id 复用同一信号对象");
      assert.equal(s1.lastModifiedTime.value, 300, "advanceActivityTime(lastActivity)");
      assert.equal(second[0], s1, "刷新后按 300 排首");
    } finally {
      disposeEngines();
    }
  });

  test("二次 listSessions:复用会话 lastActivity 变小/缺失时时间戳不回退(点击后列表来回跳回归)", async () => {
    // 原版 doListSessions @200861 对已存在会话只 advanceActivityTime(只增不减):
    // 宿主回包 lastActivity 缺失或小值时,时间戳保持原值,行不重排。
    // 还原缺陷:applyServerRow 无条件 lastModifiedTime.value = gq(e),回包无
    // lastActivity → gq 回落 lastModified/0 → 时间戳被覆盖成旧值/0 → UI 层
    // vqSortedByLastModified 重排 → 点击激活会话后整行上下跳。
    const { stores, disposeEngines } = freshStores();
    try {
      const h = harness(stores);
      let p = stores.sessions.listSessions();
      await h.drain("list_sessions_request", { sessions: SERVER_ROWS });
      await p;
      const first = stores.sessions.sessions.value as any[];
      const s2 = first.find((s) => s.sessionId.value === "s2"); // lastActivity=200
      const s1 = first.find((s) => s.sessionId.value === "s1"); // lastModified=100
      assert.equal(s2.lastModifiedTime.value, 200);
      assert.equal(s1.lastModifiedTime.value, 100);

      // 第二轮:两行都不带 lastActivity(宿主激活回包常见形状),只带 lastModified
      // s2 的 lastModified 缺失 → gq=0,旧实现会把 s2 时间戳从 200 覆盖成 0
      p = stores.sessions.listSessions();
      await h.drain("list_sessions_request", {
        sessions: [
          { id: "s2", summary: "Renamed chat", isCurrentWorkspace: true },
          { id: "s1", summary: "First chat", lastModified: 100, isCurrentWorkspace: true },
        ],
      });
      await p;
      const second = stores.sessions.sessions.value as any[];
      const s2b = second.find((s) => s.sessionId.value === "s2");
      assert.equal(s2b, s2, "同 id 复用同一信号对象");
      assert.equal(s2.lastModifiedTime.value, 200, "lastActivity 缺失时时间戳不回退(原 advanceActivityTime 语义)");
      assert.equal(s1.lastModifiedTime.value, 100, "lastActivity 缺失时时间戳不回退");
      assert.equal(second[0], s2, "时间戳不回退 → 行序不跳(s2 仍在 s1 前)");
    } finally {
      disposeEngines();
    }
  });

  test("renameSession:adoptPersistedTitle 语义——写信号不换对象身份", async () => {
    const { stores, disposeEngines } = freshStores();
    try {
      const h = harness(stores);
      const p = stores.sessions.listSessions();
      await h.drain("list_sessions_request", { sessions: SERVER_ROWS });
      await p;
      const s1 = (stores.sessions.sessions.value as any[]).find((s) => s.sessionId.value === "s1");
      const p2 = stores.sessions.renameSession("s1", "New title");
      await h.drain("rename_session", {});
      await p2;
      assert.equal(s1.summary.value, "New title");
      assert.equal(s1.hasPersistedTitle.value, true);
      assert.equal(
        (stores.sessions.sessions.value as any[]).find((s) => s.sessionId.value === "s1"),
        s1,
        "rename 不换行对象",
      );
    } finally {
      disposeEngines();
    }
  });

  test("listRemoteSessions:fromRemoteServer 面(isRemote/remoteRepo/remoteStatus)", async () => {
    const { stores, disposeEngines } = freshStores();
    try {
      const h = harness(stores);
      const p = stores.sessions.listRemoteSessions();
      await h.drain("list_remote_sessions", {
        sessions: [
          {
            id: "r1", summary: "Remote chat", lastActivity: 5,
            worktree: { path: "/rw" }, remoteRepo: { owner: "o", name: "n", branch: "b" },
            remoteStatus: { state: "running" },
          },
        ],
      });
      await p;
      const list = stores.sessions.remoteSessions.value as any[];
      assert.equal(list.length, 1);
      const r1 = list[0];
      assert.equal(r1.sessionId.value, "r1"); // AppShell:508 消费面
      assert.equal(r1.isRemote.value, true); // teleportOrActivate(AppShell:438)崩溃点
      assert.equal(r1.remoteRepo.value.branch, "b");
      assert.deepEqual(r1.remoteStatus.value, { state: "running" });
      assert.equal(r1.lastModifiedTime.value, 5);
      // 身份复用(再拉一次)
      const p2 = stores.sessions.listRemoteSessions();
      await h.drain("list_remote_sessions", {
        sessions: [{ id: "r1", summary: "Remote chat 2", lastActivity: 7 }],
      });
      await p2;
      assert.equal((stores.sessions.remoteSessions.value as any[])[0], r1);
      assert.equal(r1.summary.value, "Remote chat 2");
    } finally {
      disposeEngines();
    }
  });

  test("SessionList 消费面全信号读取零抛出(真机崩溃行回归)", async () => {
    const { stores, disposeEngines } = freshStores();
    try {
      const h = harness(stores);
      const p = stores.sessions.listSessions();
      await h.drain("list_sessions_request", { sessions: SERVER_ROWS });
      await p;
      const p2 = stores.sessions.listRemoteSessions();
      await h.drain("list_remote_sessions", {
        sessions: [{ id: "r1", summary: "R", remoteRepo: { owner: "o", name: "n", branch: "b" } }],
      });
      await p2;
      // components/recovered/SessionList.tsx(原 Tle)+ AppShell teleportOrActivate 的读取面
      for (const s of [...(stores.sessions.sessions.value as any[]), ...(stores.sessions.remoteSessions.value as any[])]) {
        void s.sessionId.value;
        void s.summary.value;
        void s.archived.value;
        void s.messages.value;
        void s.lastModifiedTime.value;
        void s.worktree.value;
        void s.isRemote.value;
        void s.busy.value;
        void s.remoteStatus.value;
        s.advanceActivityTime(1);
      }
    } finally {
      disposeEngines();
    }
  });
});
