/**
 * audit2-store-tail.test —— 第 44 轮 store.ts 挂账收尾五项钉死（协议形状契约：
 * 真实 createStores + api.postMessage 捕获；契约参照 audit-fixes/bookmark-history）。
 *
 * 覆盖（原版锚点 restored/webview/index.pretty.js）：
 *   ① mainAgentCalls population 管道：
 *      - cVe @188948 登记行形状（Agent/Task → {id,tool:"agent",name}；
 *        SendMessage @186340 → {id,tool:"send",to,message,delivered:false}）
 *      - noteMainAgentCalls @198728 按 id 索引原位更新 + send 行 delivered 覆盖位保留
 *      - noteMainAgentSendsDelivered @198745（EJt @199664 tool_result 首行 JSON
 *        {success,message} 判定；is_error 拒；plugin hook 占位文案 @191734 拒）
 *      - live 喂入：processMessage user 帧 @198772-198778 / assistant 帧
 *        @198796-198797（还原树 processFrame feedMainAgentFrame）
 *      - 重放喂入：loadFromServer @195872 reset + 逐帧 processMessage
 *      - init 换 session_id 复位：@198873-198878
 *      - 消费面形状：wLt @273361（agent 行 name→id 映射 + delivered send 投递）
 *   ② activateSessionFromServer @200951-201033 服务端补拉半边：
 *      列表命中直激活（r() @200952）；未命中 → listSessions("activate") 复查
 *      （connection 级裸读 @179634）→ resolveSession @179651（.session 解包）→
 *      D0.fromServer @195661 建面入列激活；resolve 也无 → false（回退建会话由
 *      lBn 决策面负责，AppShell 本地垫片报告注明可切换）。
 *   ③ createSessionObject 原生化：pendingInput = Le(!1) @194882（D0 构造即有）+
 *      applyReportedState @195714-195719 逐字（running/待输入推进活动时间、
 *      busy=!idle、pendingInput=waiting_input）。
 *   ④ SessionsStore 原生镜像 Iue 派生信号面 @178909-178919：
 *      sessionStates（?? []）/openSessionIds/unreadSessionKeys/
 *      liveElsewhereSessions/sidebarSessionIds/activeSessionId 读 connection 信号；
 *      sessionGroupsVersion @178916（?? 0）+ session_groups_changed 推送版本化
 *      @180241-180242。
 *   ⑤ rowsFromFrames（原 vW/XIe @5318701/@5318741）state 出参：
 *      默认调用形态不变；opts.state 累加 {nextSend,promptSeen,forkFrameSeen}
 *      （SLt @273404 状态半：coordinator/KWe @186921 剥包裹、bEn @273383 prompt
 *      等价、fork 样板首帧 Xse；跨增量加载持久化）。
 *   追加（O9n 前置）：makeBlock/appendFrame 回填路径三信号盒恒在
 *      （原 ca @186724-186728 toolResultSignal=Le()/progressSignal=Le([])/
 *      questionReplaySignal=Le()——ToolCard.tsx 原体直接访问不抛）。
 *
 * 运行（单文件）：cd restored && npx esbuild --bundle
 *   webview-src/test/audit2-store-tail.test.ts --platform=node --format=cjs
 *   --jsx=automatic --external:jsdom --outfile=audit2-store-tail.test.cjs
 *   && node --test audit2-store-tail.test.cjs（outfile 落仓库根，复验后删）。
 * engine 释放：每测试结束 dispose 全部 engineSurface（20s idle 滞留防护）。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import {
  createStores,
  rowsFromFrames,
  extractMainAgentCallRows,
  isMainAgentSendDelivered,
  type RowsFromFramesState,
  type RowsFromFramesRecord,
} from "../store";

type Stores = ReturnType<typeof createStores>;

const flush = (): Promise<void> => new Promise<void>((r) => setTimeout(r, 0));

/** 出站捕获 + 经真实入站路径驱动（audit-fixes 契约） */
function harness(stores: Stores): {
  outbound: Array<Record<string, unknown>>;
  respond: (requestId: unknown, response: unknown) => void;
  push: (request: Record<string, unknown>) => void;
  requests: (type: string) => Array<Record<string, unknown>>;
  deliverIo: (channelId: string, message: Record<string, unknown>) => void;
  flush: () => Promise<void>;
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
        data: { type: "from-extension", message: { type: "request", requestId: `push-${outbound.length}`, request } },
      }),
    );
  };
  const requests = (type: string) =>
    outbound.filter(
      (m) => (m as { type?: string }).type === "request" && (m as { request?: { type?: string } }).request?.type === type,
    ) as Array<Record<string, unknown>>; // 信封形 {type,requestId,request}
  const deliverIo = (channelId: string, message: Record<string, unknown>): void => {
    (stores.connection as unknown as { enqueueFromHost(m: unknown): void }).enqueueFromHost({
      type: "io_message",
      channelId,
      message,
    });
  };
  return { outbound, respond, push, requests, deliverIo, flush };
}

/** 取/建测试会话 + 固定通道 + 全量 engine 释放句柄（bookmark-history 同法） */
async function testSession(stores: Stores, sessionId?: string): Promise<{
  session: Record<string, any>;
  disposeEngines: () => void;
}> {
  // patch1（createSession await opened @200352）：先消化 boot 激活链再 peek
  await flushBootSession();
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | { engineSurface?: { dispose(): void } }
    | null;
  let session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as Record<string, any> | null;
  if (!session) {
    session = (stores.sessions as unknown as { createSession(): unknown }).createSession() as Record<string, any>;
  }
  if (sessionId && !session.sessionId.value) session.sessionId.value = sessionId;
  const disposeEngines = (): void => {
    boot?.engineSurface?.dispose();
    (session as unknown as { engineSurface?: { dispose(): void } } | undefined)?.engineSurface?.dispose();
    for (const row of (stores.sessions.sessions as unknown as { peek(): unknown[] }).peek() ?? []) {
      (row as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
    const active = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    active?.engineSurface?.dispose();
  };
  return { session, disposeEngines };
}

/** 原体形状帧构造器（parent_tool_use_id 缺省 = 主循环帧） */
const agentToolUseFrame = (id: string, name: string): Record<string, unknown> => ({
  type: "assistant",
  message: { id: `msg-${id}`, model: "claude-x", content: [{ type: "tool_use", id, name: "Agent", input: { name, prompt: "go" } }] },
});
const sendToolUseFrame = (id: string, to: string, message: string): Record<string, unknown> => ({
  type: "assistant",
  message: { id: `msg-${id}`, model: "claude-x", content: [{ type: "tool_use", id, name: "SendMessage", input: { to, message } }] },
});
const deliveredToolResultFrame = (toolUseId: string): Record<string, unknown> => ({
  type: "user",
  message: {
    content: [
      {
        type: "tool_result",
        tool_use_id: toolUseId,
        content: [{ type: "text", text: JSON.stringify({ success: true, message: "delivered" }) }],
      },
    ],
  },
});

describe("audit2-store-tail:① mainAgentCalls 提取/判定纯函数（原 cVe/EJt）", () => {
  test("cVe 登记行形状:Agent/Task → agent 行(name 可缺);SendMessage → send 行 delivered:false", () => {
    assert.deepEqual(extractMainAgentCallRows([{ type: "tool_use", id: "c1", name: "Agent", input: { name: "fixer" } }]), [
      { id: "c1", tool: "agent", name: "fixer" },
    ]);
    assert.deepEqual(extractMainAgentCallRows([{ type: "tool_use", id: "c2", name: "Task", input: {} }]), [
      { id: "c2", tool: "agent", name: undefined },
    ]);
    assert.deepEqual(extractMainAgentCallRows([{ type: "tool_use", id: "c3", name: "SendMessage", input: { to: "fixer", message: "hi" } }]), [
      { id: "c3", tool: "send", to: "fixer", message: "hi", delivered: false },
    ]);
    // 非本族工具/缺 id/input 非对象 → 空
    assert.deepEqual(extractMainAgentCallRows([{ type: "tool_use", id: "c4", name: "Bash", input: {} }]), []);
    assert.deepEqual(extractMainAgentCallRows([{ type: "tool_use", name: "Agent", input: {} }]), []);
    assert.deepEqual(extractMainAgentCallRows("not-array"), []);
  });

  test("EJt 投递判定:success:true 过;is_error/plugin hook 占位/解析失败拒", () => {
    const ok = { type: "tool_result", tool_use_id: "c3", content: [{ type: "text", text: '{"success":true,"message":"ok"}' }] };
    assert.equal(isMainAgentSendDelivered(ok), true);
    assert.equal(
      isMainAgentSendDelivered({ type: "tool_result", tool_use_id: "c3", is_error: true, content: [{ type: "text", text: '{"success":true}' }] }),
      false,
      "is_error 拒",
    );
    assert.equal(
      isMainAgentSendDelivered({
        type: "tool_result",
        tool_use_id: "c3",
        content: [{ type: "text", text: '{"success":true,"message":"Delivered by a plugin hook; nothing else was sent."}' }],
      }),
      false,
      "plugin hook 占位文案拒（原 aje @191734）",
    );
    assert.equal(isMainAgentSendDelivered({ type: "tool_result", tool_use_id: "c3", content: [{ type: "text", text: "not json" }] }), false);
    // 串形 content + 首行截取（原 t.content string 分支）
    assert.equal(isMainAgentSendDelivered({ type: "tool_result", tool_use_id: "c3", content: '{"success":true}\nrest' }), true);
  });
});

describe("audit2-store-tail:① mainAgentCalls live 帧喂入 + init 复位 + 重放", () => {
  test("live:assistant 登记行/user 投递确认/重复登记保 delivered/init 换 id 复位", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { outbound, requests, respond, deliverIo, flush } = harness(stores);
    const { session, disposeEngines } = await testSession(stores);
    try {
      const ch = await (session as unknown as { __launchChannel(): Promise<string> }).__launchChannel();
      // init 帧（session_id 未定 → 落定，不复位）
      deliverIo(ch, { type: "system", subtype: "init", session_id: "sess-A" });
      await flush();
      assert.equal(session.sessionId.value, "sess-A");
      // assistant 帧:agent 登记 + send 登记（wLt @273361 name→id 映射形状）
      deliverIo(ch, agentToolUseFrame("call-1", "fixer"));
      deliverIo(ch, sendToolUseFrame("call-2", "fixer", "please fix"));
      await flush();
      await flush();
      assert.deepEqual(session.mainAgentCalls.value, [
        { id: "call-1", tool: "agent", name: "fixer" },
        { id: "call-2", tool: "send", to: "fixer", message: "please fix", delivered: false },
      ]);
      // user 帧 tool_result → delivered:true（原 @198778）
      deliverIo(ch, deliveredToolResultFrame("call-2"));
      await flush();
      assert.equal((session.mainAgentCalls.value as Array<Record<string, unknown>>)[1].delivered, true);
      // 重复 assistant 登记（同 id）→ 原位更新且保留 delivered 覆盖位（原 @198737-198741）
      deliverIo(ch, sendToolUseFrame("call-2", "fixer", "please fix"));
      await flush();
      assert.deepEqual(session.mainAgentCalls.value, [
        { id: "call-1", tool: "agent", name: "fixer" },
        { id: "call-2", tool: "send", to: "fixer", message: "please fix", delivered: true },
      ]);
      // init 换 session_id（sess-A 已落定）→ 全量复位含 mainAgentCalls（原 @198878）
      deliverIo(ch, { type: "system", subtype: "init", session_id: "sess-B" });
      await flush();
      assert.equal(session.sessionId.value, "sess-B");
      assert.deepEqual(session.mainAgentCalls.value, []);
      assert.ok(
        outbound.filter((m) => (m as { type?: string }).type === "launch_claude").length >= 1,
        "__launchChannel 走 launch（流接线前提）",
      );
    } finally {
      disposeEngines();
    }
  });

  test("重放:loadFromServer 先复位再逐帧喂入（原 @195872/@195888 processMessage）", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond, flush } = harness(stores);
    const { session, disposeEngines } = await testSession(stores, "sess-replay");
    try {
      (session as unknown as { __setClaudeChannelId(v: string | undefined): void }).__setClaudeChannelId("replay-ch");
      // 预置陈旧行 → 重放必须先复位（原 resetMainAgentCalls @195872）
      (session.noteMainAgentCalls as (rows: Array<Record<string, unknown>>) => void)([{ id: "stale", tool: "agent", name: undefined }]);
      const p = (session.loadFromServer as (o?: { retry?: boolean }) => Promise<void>)();
      await flush();
      const getReq = requests("get_session_request")[0] as Record<string, unknown> | undefined;
      assert.ok(getReq, "get_session_request 出站");
      respond(getReq?.requestId, {
        messages: [agentToolUseFrame("call-1", "fixer"), sendToolUseFrame("call-2", "fixer", "please fix"), deliveredToolResultFrame("call-2")],
      });
      await p;
      assert.deepEqual(session.mainAgentCalls.value, [
        { id: "call-1", tool: "agent", name: "fixer" },
        { id: "call-2", tool: "send", to: "fixer", message: "please fix", delivered: true },
      ]);
      assert.ok((session.messages.value as unknown[]).length >= 3, "重放行同步入列");
    } finally {
      disposeEngines();
    }
  });

  test("wLt 消费面形状:agent 行 name→id + delivered send 行按 to 投递（原 @273361）", () => {
    const rows = [
      { id: "call-1", tool: "agent", name: "fixer" },
      { id: "call-2", tool: "send", to: "fixer", message: "m1", delivered: true },
      { id: "call-3", tool: "send", to: "fixer", message: "m2", delivered: false },
    ];
    // 还原树消费面在 SubagentTranscript（不可触碰）——此处按原体 wLt 逐字复制其
    // 归约语义钉死行形状契约:agent 行建 name→id;delivered send 行按
    // to===taskId 或 to 映射 toolUseId 投递 message。
    const nameToId = new Map<string, string>();
    const delivered: string[] = [];
    for (const row of rows as Array<{ id: string; tool: string; name?: string; to?: string; message?: string; delivered?: boolean }>) {
      if (row.tool === "agent") {
        if (row.name !== undefined) nameToId.set(row.name, row.id);
      } else if (row.delivered === true) delivered.push(row.message as string);
    }
    assert.deepEqual([...nameToId.entries()], [["fixer", "call-1"]]);
    assert.deepEqual(delivered, ["m1"], "未 delivered 的 send 行不投递");
  });
});

describe("audit2-store-tail:② activateSessionFromServer 服务端补拉半边（原 @200951-201033）", () => {
  test("列表命中直激活(不出站 activate/resolve;initialPrompt 写入)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond, flush } = harness(stores);
    try {
      const pList = (stores.sessions.listSessions as (m?: string) => Promise<void>)("manual");
      await flush();
      const listReq = requests("list_sessions_request").at(-1) as Record<string, unknown> | undefined;
      respond(listReq?.requestId, {
        sessions: [{ id: "listed-sess", summary: "Listed", isCurrentWorkspace: true }],
      });
      await pList;
      const beforeActivate = requests("resolve_session_request").length;
      const hit = await (stores.sessions as unknown as {
        activateSessionFromServer(
          sessionId: string,
          initialPrompt?: string,
        ): Promise<boolean>;
      }).activateSessionFromServer("listed-sess", "hello prompt");
      assert.equal(hit, true, "列表命中 → true");
      const active = (stores.sessions.activeSession as unknown as { peek(): Record<string, any> }).peek();
      assert.equal(active.sessionId.value, "listed-sess");
      assert.equal(active.initialPrompt.value, "hello prompt");
      assert.equal(requests("resolve_session_request").length, beforeActivate, "命中路径零 resolve 出站");
    } finally {
      const active = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as { engineSurface?: { dispose(): void } } | undefined;
      active?.engineSurface?.dispose();
    }
  });

  test("列表未命中 → resolveSession 补拉 → fromServer 建面入列激活(原 @200976-201000)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond, flush } = harness(stores);
    try {
      const result = (stores.sessions as unknown as {
        activateSessionFromServer(sessionId: string, initialPrompt?: string): Promise<boolean>;
      }).activateSessionFromServer("unlisted-sess", "resolved prompt");
      await flush();
      // 第一步:activate 复查裸读（connection 级,entryPoint:"activate"）
      const activateReq = requests("list_sessions_request").filter((r) => (r.request as { entryPoint?: string }).entryPoint === "activate").at(-1) as
        Record<string, unknown> | undefined;
      assert.ok(activateReq, "list_sessions_request(entryPoint=activate) 出站");
      respond(activateReq?.requestId, { sessions: [{ id: "other-sess", isCurrentWorkspace: true }] });
      await flush();
      // 第二步:resolveSession 补拉（宿主 resolve_session_response 形状 .session 解包）
      const resolveReq = requests("resolve_session_request").at(-1) as Record<string, unknown> | undefined;
      assert.ok(resolveReq, "未命中走 resolve_session_request");
      assert.equal((resolveReq?.request as { sessionId?: string }).sessionId, "unlisted-sess");
      respond(resolveReq?.requestId, {
        type: "resolve_session_response",
        session: { id: "unlisted-sess", summary: "Resolved", customTitle: "Resolved Title", permissionMode: "acceptEdits" },
      });
      assert.equal(await result, true);
      await flush();
      const active = (stores.sessions.activeSession as unknown as { peek(): Record<string, any> }).peek();
      assert.equal(active.sessionId.value, "unlisted-sess");
      assert.equal(active.initialPrompt.value, "resolved prompt");
      assert.equal(active.summary.value, "Resolved Title", "customTitle 采纳（applyServerRow）");
      assert.equal(active.permissionMode.value, "acceptEdits", "restorableSessionMode 采纳（原 @200715/200988）");
      assert.equal(active.transcriptOnDisk, true, "fromServer transcriptOnDisk=true（原 @195665）");
      const list = (stores.sessions.sessions as unknown as { peek(): Array<{ sessionId: { value: string } }> }).peek();
      assert.equal(list[0]?.sessionId.value, "unlisted-sess", "头插入列（原 @200996）");
    } finally {
      for (const row of (stores.sessions.sessions as unknown as { peek(): unknown[] }).peek() ?? []) {
        (row as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
      }
      const active = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as { engineSurface?: { dispose(): void } } | undefined;
      active?.engineSurface?.dispose();
    }
  });

  test("列表/resolve 双未命中 → false(不建会话;回退由 lBn 决策面负责)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond, flush } = harness(stores);
    // patch1 时序前提：boot 激活在 init 应答后的微任务级联内——快照须在激活拍
    // 之后（否则激活本身会让 activeSession 从 null 变 boot 会话，误触「不动」断言）
    await flushBootSession();
    const activeBefore = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek();
    try {
      const result = (stores.sessions as unknown as {
        activateSessionFromServer(sessionId: string): Promise<boolean>;
      }).activateSessionFromServer("ghost-sess");
      await flush();
      const activateReq = requests("list_sessions_request").filter((r) => (r.request as { entryPoint?: string }).entryPoint === "activate").at(-1) as
        Record<string, unknown> | undefined;
      respond(activateReq?.requestId, { sessions: [] });
      await flush();
      const resolveReq = requests("resolve_session_request").at(-1) as Record<string, unknown> | undefined;
      assert.ok(resolveReq, "resolve 兜底仍出站");
      respond(resolveReq?.requestId, { type: "resolve_session_response" });
      assert.equal(await result, false, "双未命中 → false（原 @200981）");
      assert.equal((stores.sessions.activeSession as unknown as { peek(): unknown }).peek(), activeBefore, "activeSession 不动");
    } finally {
      for (const row of (stores.sessions.sessions as unknown as { peek(): unknown[] }).peek() ?? []) {
        (row as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
      }
    }
  });
});

describe("audit2-store-tail:③ pendingInput + applyReportedState（原 @194882/@195714）", () => {
  test("pendingInput 构造即有(初值 false);applyReportedState 逐字语义", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { session, disposeEngines } = await testSession(stores);
    try {
      const pendingInput = session.pendingInput as { value: boolean };
      assert.ok(pendingInput, "pendingInput 信号盒存在（D0 构造即有）");
      assert.equal(pendingInput.value, false);
      assert.equal(typeof session.applyReportedState, "function");
      const t0 = 1700000000000;
      (session.lastModifiedTime as { value: number }).value = t0;
      session.applyReportedState("running", t0 + 5000);
      assert.equal((session.lastModifiedTime as { value: number }).value, t0 + 5000, "running → advanceActivityTime");
      assert.equal((session.busy as { value: boolean }).value, true);
      assert.equal(pendingInput.value, false);
      session.applyReportedState("waiting_input", t0 + 6000);
      assert.equal((session.lastModifiedTime as { value: number }).value, t0 + 6000, "busy&&!pendingInput → advance 也触发");
      assert.equal((session.busy as { value: boolean }).value, true, "waiting_input → busy 仍 true");
      assert.equal(pendingInput.value, true, "waiting_input → pendingInput true");
      session.applyReportedState("idle", t0 + 7000);
      assert.equal((session.busy as { value: boolean }).value, false, "idle → busy false");
      assert.equal(pendingInput.value, false);
      assert.equal((session.lastModifiedTime as { value: number }).value, t0 + 6000, "非 running 且不 busy-running → 不 advance");
      session.applyReportedState("idle", t0 + 9000);
      assert.equal((session.lastModifiedTime as { value: number }).value, t0 + 6000, "已 idle → 不再 advance");
    } finally {
      disposeEngines();
    }
  });
});

describe("audit2-store-tail:④ Iue 派生信号面（原 @178909-178919）+ session_groups_changed 版本化", () => {
  test("session_states_update 推送 → 七面落值 + 订阅通知;兜底形状 ?? []/?? 0", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { push, flush } = harness(stores);
    const sessions = stores.sessions as unknown as Record<string, { value: unknown; peek?: () => unknown; subscribe: (fn: () => void) => () => void }>;
    try {
      assert.deepEqual(sessions.sessionStates.value, [], "sessionStates 兜底 []（原 @178909）");
      assert.equal(sessions.sessionGroupsVersion.value, 0, "sessionGroupsVersion 兜底 0（原 @178916）");
      assert.equal(sessions.openSessionIds.value, undefined);
      let notified = 0;
      const off = sessions.sessionStates.subscribe(() => {
        notified += 1;
      });
      push({
        type: "session_states_update",
        sessions: [{ sessionId: "s1", state: "running" }],
        activeSessionId: "s1",
        openSessionIds: ["s1"],
      });
      await flush();
      assert.deepEqual(sessions.sessionStates.value, [{ sessionId: "s1", state: "running" }]);
      assert.equal(sessions.activeSessionId.value, "s1");
      assert.deepEqual(sessions.openSessionIds.value, ["s1"]);
      assert.equal(sessions.unreadSessionKeys.value, undefined, "未推字段保持 undefined（原 @3472773 仅 !==void 0 才写）");
      assert.equal(notified, 1, "派生面订阅通知");
      off();
      // connection 面未动（镜像源一致——Iue 原语义即透传 connection 信号）
      const conn = stores.connection as unknown as { sessionStates: { value: unknown } };
      assert.deepEqual(conn.sessionStates.value, [{ sessionId: "s1", state: "running" }]);
    } finally {
      const active = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as { engineSurface?: { dispose(): void } } | undefined;
      active?.engineSurface?.dispose();
    }
  });

  test("session_groups_changed 推送 → sessionGroupsVersion++ 且组读仍出站(原 @180241)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { push, requests, flush } = harness(stores);
    const sessions = stores.sessions as unknown as { sessionGroupsVersion: { value: number } };
    try {
      const before = requests("get_session_groups").length;
      push({ type: "session_groups_changed" });
      await flush();
      assert.equal(sessions.sessionGroupsVersion.value, 1, "版本化 ++（原 case @180241-180242）");
      assert.ok(requests("get_session_groups").length > before, "组读重拉仍出站（还原树既有直拉保留）");
    } finally {
      const active = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as { engineSurface?: { dispose(): void } } | undefined;
      active?.engineSurface?.dispose();
    }
  });
});

describe("audit2-store-tail:⑤ rowsFromFrames state 出参（原 XIe @273644-273682）", () => {
  test("默认调用形态不变(rows=appendFrame 折叠;不触碰 state)", () => {
    const frames = [
      { type: "user", message: { content: [{ type: "text", text: "What is 2+2?" }] } },
      agentToolUseFrame("call-1", "fixer"),
    ];
    const rows = rowsFromFrames(frames);
    assert.ok(rows.length === 2, "折叠行数与旧签名一致");
    const base = rowsFromFrames([frames[0]]);
    const extended = rowsFromFrames([frames[1]], base);
    assert.equal(extended.length, 2, "base 增量续传保持");
  });

  test("state 累加:fork 首帧 → prompt 等价 → coordinator nextSend 推进(跨增量持久化)", () => {
    const record: RowsFromFramesRecord = { mainSends: ["hi", "yo", "third"], prompt: "What is 2+2?", forked: true };
    const state: RowsFromFramesState = {};
    // 第一段增量:fork 样板首帧（startsWith <fork-boilerplate>）+ prompt 帧
    rowsFromFrames(
      [
        { type: "user", message: { content: [{ type: "text", text: "<fork-boilerplate>\ntranscript" }] } },
        { type: "user", message: { content: [{ type: "text", text: "What is 2+2?" }] } },
      ],
      [],
      { state, record },
    );
    assert.equal(state.forkFrameSeen, true, "fork 首帧置位（原 @273441-273443）");
    assert.equal(state.promptSeen, true, "bEn prompt 等价置位（原 @273434-273438）");
    // 第二段增量:同一 state 持久化——coordinator 包裹剥离后按 mainSends 顺序匹配
    const wrap = (body: string): string =>
      `The coordinator sent a message while you were working:\n${body}\n\nAddress this before completing your current task.`;
    rowsFromFrames(
      [
        { type: "user", origin: { kind: "coordinator" }, message: { content: [{ type: "text", text: wrap("hi") }] } },
        { type: "user", origin: { kind: "coordinator" }, message: { content: [{ type: "text", text: wrap("yo") }] } },
      ],
      [],
      { state, record },
    );
    assert.equal(state.nextSend, 2, "coordinator 命中按序推进（原 @273415-273421）");
    // 未命中 → sender-less,nextSend 不动
    rowsFromFrames([{ type: "user", origin: { kind: "coordinator" }, message: { content: [{ type: "text", text: wrap("other") }] } }], [], {
      state,
      record,
    });
    assert.equal(state.nextSend, 2, "未命中不推进");
    // stamped(is_meta) 帧 → hidden,无状态副作用（原 @273424-273426）
    rowsFromFrames([{ type: "user", is_meta: true, message: { content: [{ type: "text", text: "What is 2+2?" }] } }], [], { state, record });
    assert.equal(state.nextSend, 2);
    // queued coordinator:原文直匹配（不剥包裹,原 @273413 `i ? a : KWe(a)`）
    rowsFromFrames(
      [{ type: "user", origin: { kind: "coordinator" }, isQueuedCommand: true, message: { content: [{ type: "text", text: "third" }] } }],
      [],
      { state, record },
    );
    assert.equal(state.nextSend, 3, "queued 分支原文匹配推进");
  });

  test("human origin 帧跳过 prompt 等价与 fork 判定（原 l @273423 短路）", () => {
    const record: RowsFromFramesRecord = { mainSends: [], prompt: "What is 2+2?", forked: true };
    const state: RowsFromFramesState = {};
    rowsFromFrames(
      [
        { type: "user", origin: { kind: "human" }, message: { content: [{ type: "text", text: "What is 2+2?" }] } },
        { type: "user", origin: { kind: "human" }, message: { content: [{ type: "text", text: "<fork-boilerplate>x" }] } },
      ],
      [],
      { state, record },
    );
    assert.equal(state.promptSeen, undefined, "human 帧不触发 promptSeen");
    assert.equal(state.forkFrameSeen, undefined, "human 帧不触发 forkFrameSeen");
  });
});

describe("audit2-store-tail:追加(O9n 前置)块三信号盒恒在（原 ca @186724-186728）", () => {
  test("makeBlock 缺省 + appendFrame 回填路径三属性存在(ToolCard 直接访问不抛)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { deliverIo, flush } = harness(stores);
    const { session, disposeEngines } = await testSession(stores);
    try {
      const ch = await (session as unknown as { __launchChannel(): Promise<string> }).__launchChannel();
      // tool_use 行经 appendFrame 构造 → 每块三属性
      deliverIo(ch, { type: "system", subtype: "init", session_id: "sess-boxes" });
      deliverIo(ch, {
        type: "assistant",
        message: { id: "m-box", content: [{ type: "tool_use", id: "u1", name: "Bash", input: { command: "ls" } }] },
      });
      // 回填前:makeBlock 缺省三盒（原 ca 构造即有 @186724-186728 —— O9n 线
      // ToolCard 在 progress 轮询/渲染期直接访问,回填前就须存在）
      await flush();
      await flush();
      const preRows = session.messages.value as Array<{ content: Array<Record<string, unknown>> }>;
      const preBlock = preRows.flatMap((row) => row.content).find((b) => (b.content as { type: string }).type === "tool_use");
      assert.ok(preBlock, "tool_use 块在列（回填前）");
      assert.equal((preBlock.toolResult as { value: unknown }).value, undefined, "回填前 toolResult={value:undefined}");
      assert.deepEqual(preBlock.progress, { value: [] }, "回填前 progress={value:[]}");
      assert.equal((preBlock.questionReplay as { value: unknown }).value, undefined, "回填前 questionReplay={value:undefined}");
      // tool_result 回填（原 setToolResult 等价路径）
      deliverIo(ch, {
        type: "user",
        message: { content: [{ type: "tool_result", tool_use_id: "u1", content: [{ type: "text", text: "out" }] }] },
      });
      // progress 块（原 addProgress 面）——经 user tool_result 回填后块仍在
      await flush();
      await flush();
      const rows = session.messages.value as Array<{ content: Array<Record<string, unknown>> }>;
      const blocks = rows.flatMap((row) => row.content);
      assert.ok(blocks.length >= 1);
      for (const block of blocks) {
        assert.ok("toolResult" in block, `toolResult 恒在（${(block.content as { type: string }).type}）`);
        assert.ok("progress" in block, `progress 恒在（${(block.content as { type: string }).type}）`);
        assert.ok("questionReplay" in block, `questionReplay 恒在（${(block.content as { type: string }).type}）`);
        // 原体缺省形状:toolResult/questionReplay = {value:undefined},progress = {value:[]}
        assert.deepEqual(block.progress, { value: [] });
        assert.equal((block.questionReplay as { value: unknown }).value, undefined);
        // ToolCard 原体直接访问链（无可选链）不抛
        assert.doesNotThrow(() => {
          void (block.toolResult as { value: unknown }).value;
          void (block.progress as { value: unknown }).value;
          void (block.questionReplay as { value: unknown }).value;
        });
      }
      // 回填后的 tool_result 块保留三属性
      const backfilled = blocks.find((b) => (b.content as { type: string }).type === "tool_use" && (b.content as { id?: string }).id === "u1");
      assert.ok(backfilled, "tool_use 块在列");
      assert.ok(backfilled && (backfilled.toolResult as { value: unknown }).value !== undefined, "回填落 {value:块}");
      assert.deepEqual(backfilled?.progress, { value: [] }, "回填后 progress 缺省保留");
      assert.equal((backfilled?.questionReplay as { value: unknown }).value, undefined, "回填后 questionReplay 缺省保留");
    } finally {
      disposeEngines();
    }
  });

  test("appendFrame：用户消息去重（CLI 回传同 uuid 或同内容 user 帧不出现重复气泡）", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    const { session, disposeEngines } = await testSession(stores);
    try {
      // 1. 本地乐观添加一条消息（模拟 send("分析一下")）
      const promptText = "分析一下";
      await session.send(promptText);
      await flush();
      const initialMessages = session.messages.value;
      assert.equal(initialMessages.length, 1, "send 后初始仅 1 条消息");
      const localRow = initialMessages[0];
      assert.equal(localRow.type, "user");

      // 2. CLI 回传相同 uuid 的 user 帧（模拟 CLI 回显）
      const ch = (session as { claudeChannelId?: string }).claudeChannelId || "ch";
      const h = harness(stores);
      h.deliverIo(ch, {
        type: "user",
        uuid: localRow.uuid,
        message: { role: "user", content: promptText },
        timestamp: new Date().toISOString(),
      });
      await flush();
      assert.equal(session.messages.value.length, 1, "CLI 回传同 uuid 帧原位更新，绝不重复生成双气泡");

      // 3. CLI 回传不同 uuid 的同一文本普通用户帧
      h.deliverIo(ch, {
        type: "user",
        uuid: "cli-auto-uuid-456",
        message: { role: "user", content: promptText },
        timestamp: new Date().toISOString(),
      });
      await flush();
      assert.equal(session.messages.value.length, 1, "CLI 回传同内容未回复普通用户帧命中去重，仍保持单气泡");

      // 4. 当 assistant 回复帧已先行到达（例如流式开始或生成回复中），CLI 后续才回传 user 帧，绝不产生双气泡
      h.deliverIo(ch, {
        type: "assistant",
        uuid: "asst-uuid-789",
        message: { role: "assistant", content: [{ type: "text", text: "正在分析..." }] },
        timestamp: new Date().toISOString(),
      });
      await flush();
      assert.equal(session.messages.value.length, 2, "此时包含 1 条用户消息 + 1 条助手段落");

      // CLI 再次或延迟回传 user 帧（模拟真实 CLI 进程在 turn 开始后回发 user 帧）
      h.deliverIo(ch, {
        type: "user",
        uuid: "cli-delayed-uuid-999",
        message: { role: "user", content: promptText },
        timestamp: new Date().toISOString(),
      });
      await flush();
      assert.equal(session.messages.value.length, 2, "即便 assistant 帧已先行到达，CLI 回传 user 帧仍能准确去重，用户气泡绝不翻倍为 2 个");
    } finally {
      disposeEngines();
    }
  });
});

/* ════════════════════════════════════════════════════════════════════
 * 续十三 2026-11-23 —— activateSessionFromServer 三键收口钉死:
 *   ① YKe @194576-194746 意图簿记(seedMirror/mirror、deliberateCycle→tryCommit
 *     launchApplied 即交、pushResolved/PushUnsettled、permissionRequestCycle 守卫、
 *     convertDyingObligationCarrierToClear)
 *   ② adoptPersistedSessionMode @197324 三件套(置值+seedMirror+RestoreSeed 旗标)
 *   ③ flushSessionModePersist @197536 → persist_session_permission_mode 出站
 *   ④ seedSelectionIfUnset @200390(选区未置+面板可见 → 种 currentSelection)
 * ════════════════════════════════════════════════════════════════════ */
test("YKe @194576:seedMirror/mirror + deliberateCycle→tryCommit launchApplied 即交 + 拒绝回收", async () => {
  const { YKe } = await import("../store");
  const persists: Array<{ sessionId: string; mode: string; previousSessionId?: string; carriedFromStore?: boolean }> = [];
  const conn = {
    persistSessionPermissionMode: async (sessionId: string, mode: string, previousSessionId?: string, carriedFromStore?: boolean) => {
      persists.push({ sessionId, mode, previousSessionId, carriedFromStore });
    },
  };
  const mp = new YKe(() => {});
  // 镜像种子(adoptPersistedSessionMode 的核心写面)
  mp.seedMirror("plan");
  assert.equal(mp.mirror, "plan");
  // deliberateCycle:pushDeliverable=false → outcome=launchApplied → intentNeedsCommit
  const token = mp.deliberateCycle("acceptEdits", { exitingMode: "plan" });
  assert.equal(token, mp.currentToken);
  assert.equal(mp.hasPendingDeliberateChoice(), true);
  // tryCommit 即交(mirror 更新为 PV 内模式;persist 出站带 sessionId)
  assert.equal(mp.tryCommit(conn as never, "sess-1"), true);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(persists, [{ sessionId: "sess-1", mode: "acceptEdits", previousSessionId: undefined, carriedFromStore: undefined }]);
  assert.equal(mp.mirror, "acceptEdits");
  assert.equal(mp.hasPendingDeliberateChoice(), false);
  // pushUnsettled token 不匹配 → no-op
  mp.pushUnsettled(9999);
  // 拒绝路径:refused + owedReductionFromSupersession → convertDying → mode=plan
  const mp2 = new YKe(() => {});
  mp2.seedMirror("plan");
  mp2.permissionRequestCycle("default", "plan"); // default 退出 plan → cycle 守卫放行
  assert.equal(mp2.hasPendingDeliberateChoice(), true);
  const t2 = mp2.currentToken;
  mp2.pushResolved(t2, false);
  assert.equal(mp2.hasPendingDeliberateChoice(), false, "refused 后不再 pending");
});

test("YKe @194638 permissionRequestCycle 守卫:非 default 退出或镜内同值 → 不记意图", async () => {
  const { YKe } = await import("../store");
  const mp = new YKe(() => {});
  // mirror undefined + intent 无 + mode=default 且 exiting!=dontAsk → o=true → 放行?原体:o = e==="default" && t!=="dontAsk" → true;但 r=true(mirror undefined) → if (!o && r && s) return 不成立 → 记。若 exitingMode=dontAsk → o=false,r=true,s=true → return。
  mp.permissionRequestCycle("default", "dontAsk");
  assert.equal(mp.hasPendingDeliberateChoice(), false, "dontAsk 退出不记 default 收缩");
  // 真场景:mirror=bypassPermissions(restore-seed),请求拒绝回落 default →
  // o=true(default 且 exiting!=dontAsk) → 守卫不放行 → 记收缩意图
  mp.seedMirror("bypassPermissions");
  mp.permissionRequestCycle("default", "bypassPermissions");
  assert.equal(mp.hasPendingDeliberateChoice(), true);
  // 同值恢复(mirror===mode) → r=true 且 o=false → no-op
  const mp3 = new YKe(() => {});
  mp3.seedMirror("acceptEdits");
  mp3.permissionRequestCycle("acceptEdits", "default");
  assert.equal(mp3.hasPendingDeliberateChoice(), false);
});

test("adoptPersistedSessionMode @197324 三件套 + flushSessionModePersist @197536 出站链", async () => {
  const { flushBootSession, installDefaultVsCodeHost } = await import("./setup");
  installDefaultVsCodeHost();
  const stores = await createStores();
  try {
    await flushBootSession();
    const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
      | Record<string, any>
      | null;
    assert.ok(boot, "boot 会话应存在");
    // 三件套:置值 + 镜像 + RestoreSeed 旗标(旗标经行为可见:显式 pick 复位)
    (boot.adoptPersistedSessionMode as (m: string) => void)("plan");
    assert.equal((boot.permissionMode as { value: string }).value, "plan");
    assert.equal(((boot.modePersist as { mirror?: string }).mirror), "plan");
    (boot.sessionId as { value?: string }).value = "sess-yke-1";
    const sent: Array<Record<string, unknown>> = [];
    const conn = (stores as unknown as { connection?: { api?: { postMessage?: (m: unknown) => void } } }).connection
      ?? (stores.context as unknown as { connection?: { api?: { postMessage?: (m: unknown) => void } } });
    const api = (conn as { api?: { postMessage?: (m: unknown) => void } } | undefined)?.api;
    assert.ok(api?.postMessage, "connection.api.postMessage 应存在");
    const orig = api.postMessage!;
    (api as { postMessage: (m: unknown) => void }).postMessage = (m: unknown) => { sent.push(m as Record<string, unknown>); orig.call(api, m); };
    // adopt 只种镜像(原体语义:restore-seed 不出站) → flush 无 intent → tryCommit no-op
    (boot.flushSessionModePersist as () => void)();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(sent.filter((m) => (m as { request?: { type?: string } }).request?.type === "persist_session_permission_mode").length, 0,
      "adopt 路径无 intent → 不出站(restore-seed 语义)");
    // 真链:setPermissionModeFromPermissionRequest → permissionRequestCycle(收缩意图
    // launchApplied)→ flush → tryCommit → persist_session_permission_mode 出站
    // (特权收缩安全网,persist falsy 也要走——原 @197330-197333)
    const verdict = await (boot.setPermissionModeFromPermissionRequest as (m: string, p: boolean) => Promise<string>)("default", false);
    assert.equal(verdict, "noPush", "persist falsy → noPush(set_permission_mode 不出站)");
    await new Promise((r) => setTimeout(r, 0));
    const persistReq = sent.find((m) => (m as { request?: { type?: string } }).request?.type === "persist_session_permission_mode");
    assert.ok(persistReq, "收缩意图经 flush→tryCommit 出站 persist_session_permission_mode");
    const reqBody = ((persistReq as { request?: Record<string, unknown> }).request ?? persistReq) as Record<string, unknown>;
    assert.equal(reqBody.mode, "default");
    assert.equal(reqBody.sessionId, "sess-yke-1");
    // 提交后镜像落 PV 内模式 + intent 清账
    assert.equal((boot.modePersist as { mirror?: string }).mirror, "default");
    assert.equal((boot.modePersist as { hasPendingDeliberateChoice(): boolean }).hasPendingDeliberateChoice(), false);
    // 显式 pick 复位 RestoreSeed 旗标(原 @197404;行为面:setPermissionMode 后 mirror 不变但旗标语义由后继 reconcile 消费)
    (boot.setPermissionMode as (m: string) => void)("default");
    assert.equal((boot.permissionMode as { value: string }).value, "default");
  } finally {
    const b = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    b?.engineSurface?.dispose();
  }
});

test("seedSelectionIfUnset @200390:选区未置+面板可见 → 种 currentSelection;已置不动", async () => {
  const { flushBootSession, installDefaultVsCodeHost } = await import("./setup");
  installDefaultVsCodeHost();
  const stores = await createStores();
  try {
    await flushBootSession();
    const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
      | Record<string, any>
      | null;
    assert.ok(boot);
    // 种 context.currentSelection
    (stores.context.currentSelection as { value: unknown }).value = { filePath: "/tmp/x.ts", startColumn: 3, selectedText: "abc" };
    assert.equal((boot.selection as { value: unknown }).value, undefined);
    (stores.sessions as unknown as { seedSelectionIfUnset: (s: unknown) => void }).seedSelectionIfUnset(boot);
    assert.deepEqual((boot.selection as { value: unknown }).value, { filePath: "/tmp/x.ts", startColumn: 3, selectedText: "abc" });
    // 已置 → 不覆盖
    (stores.context.currentSelection as { value: unknown }).value = { filePath: "/tmp/y.ts" };
    (stores.sessions as unknown as { seedSelectionIfUnset: (s: unknown) => void }).seedSelectionIfUnset(boot);
    assert.equal(((boot.selection as { value: unknown }).value as { filePath: string }).filePath, "/tmp/x.ts");
  } finally {
    const b = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    b?.engineSurface?.dispose();
  }
});
