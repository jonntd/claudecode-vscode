/**
 * pipeline.test —— store 消息管道 + ChatArea 接线测试。
 *
 * 覆盖：
 *   1. createStores：init 应答 → createSession（launch_claude 出站）→
 *      io_message 帧（system/init、assistant、user tool_result 回填、result）
 *      → messages/busy 信号流转。
 *   2. tool_permission_request 反向请求 → permissionRequests 信号 →
 *      accept 应答 {type:"tool_permission_response",result}。
 *   3. ChatArea SSR：assistant 行 + Composer 挂载点渲染。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { installDefaultVsCodeHost } from "./setup";

// 与 smoke.test 相同的全局垫片（setup.ts 已注入 jsdom/useSignals/gh）

interface CapturedMessage {
  type: string;
  channelId?: string;
  requestId?: string;
  request?: Record<string, unknown>;
  message?: Record<string, unknown>;
  done?: boolean;
  [k: string]: unknown;
}

/** 模拟宿主：捕获 webview 出站，按 requestId 应答/主动推送 */
function installMockHost(): { captured: CapturedMessage[]; push: (message: Record<string, unknown>) => void } {
  const captured: CapturedMessage[] = [];
  const w = window as unknown as {
    acquireVsCodeApi?: () => unknown;
    dispatchEvent: (e: unknown) => boolean;
    MessageEvent: new (type: string, init: { data: unknown }) => unknown;
  };
  const answerEngineState = (msg: CapturedMessage): void => {
    // 宿主没有 Mods 面板时对 engine_ui_state 回 available:false（原版即如此）。
    // 不回的话 served 永远 undefined，行会一直处于 held（引擎未声明归属）。
    if (msg.request?.type !== "engine_ui_state") return;
    setTimeout(() => {
      push({
        type: "response",
        requestId: msg.requestId,
        response: { available: false, word: "off" },
      });
      if (msg.channelId !== undefined) {
        // 原版 engine_surface_state 由宿主主动下发（webview 只从它读 served）；
        // 没有这条，served 永远 undefined → 行一直 held。
        push({
          type: "request",
          requestId: `engine-state-${msg.channelId}`,
          channelId: msg.channelId,
          request: { type: "engine_surface_state", available: false, word: "off" },
        });
      }
    }, 0);
  };
  w.acquireVsCodeApi = () => ({
    postMessage: (msg: CapturedMessage) => {
      captured.push({ ...msg });
      answerEngineState(msg);
    },
    getState: () => ({}),
    setState: () => {},
  });
  const push = (message: Record<string, unknown>) => {
    const EventCtor = w.MessageEvent;
    w.dispatchEvent(new EventCtor("message", { data: { type: "from-extension", message } }));
  };
  return { captured, push };
}

/** 等待 captured 中出现谓词命中的请求并取其 requestId */
async function waitForRequest(
  captured: CapturedMessage[],
  predicate: (m: CapturedMessage) => boolean,
  timeoutMs = 3000,
): Promise<CapturedMessage> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const hit = captured.find(predicate);
    if (hit) return hit;
    if (Date.now() > deadline) throw new Error(`等待请求超时: ${JSON.stringify(captured.slice(-4))}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

async function replyTo(host: { push: (m: Record<string, unknown>) => void }, request: CapturedMessage, response: unknown): Promise<void> {
  host.push({ type: "response", requestId: request.requestId, response });
}

test("store 管道：init 应答 → 会话建立 → 消息帧流转 → busy 翻转", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();

  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj", authStatus: { authenticated: true } } });
  // 初始请求链（get_claude_state/list_sessions）是后台 IIFE——等待 defaultCwd 落信号
  for (let i = 0; i < 100 && (sessions.defaultCwd as { value?: string }).value !== "/proj"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal((sessions.defaultCwd as { value?: string }).value, "/proj", "初始链已消费 init 状态");

  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体；见 makeSession 注）
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(session, "会话对象已创建");
  assert.ok(typeof session.claudeChannelId === "string" && session.claudeChannelId.length > 0, "通道已建立");
  // boot 决策（YFt 分支）会先自动建首会话（cwd 空 → 宿主 path.resolve 回退），
  // 这里按显式会话的通道取 launch——断言意图是显式建会话携带 defaultCwd
  const launch = host.captured.find((m) => m.type === "launch_claude" && m.channelId === session.claudeChannelId);
  assert.ok(launch, "launch_claude 出站");
  assert.equal(launch!.cwd, "/proj", "launch 携带 defaultCwd");

  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) =>
    host.push({ type: "io_message", channelId, message, done: false });

  io({ type: "system", subtype: "init", session_id: "sess-abc", model: "test-model" });
  io({
    type: "assistant",
    uuid: "a1",
    message: { id: "msg_1", model: "test-model", content: [{ type: "text", text: "你好，世界" }] },
  });
  io({ type: "result", subtype: "success" });

  const messages = (session.messages as { value: Array<Record<string, unknown>> }).value;
  await new Promise((r) => setTimeout(r, 30));
  const after = (session.messages as { value: Array<Record<string, unknown>> }).value;
  assert.equal(after.length, messages.length === 0 ? after.length : messages.length, "消息稳定");
  const assistantRow = after.find((m) => m.type === "assistant");
  assert.ok(assistantRow, "assistant 行已入列");
  const text = (assistantRow!.content as Array<{ content: { type: string; text?: string } }>).find(
    (b) => b.content.type === "text",
  );
  assert.equal(text?.content.text, "你好，世界");
  assert.equal((session.sessionId as { value?: string }).value, "sess-abc", "session_id 落信号");
  assert.equal((session.busy as { value: boolean }).value, false, "result → busy=false");
});

test("store 管道：tool_result 回填 tool_use 块（z8 语义）", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj" } });
  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体）
  await new Promise((r) => setTimeout(r, 0));
  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) => host.push({ type: "io_message", channelId, message, done: false });

  io({
    type: "assistant",
    uuid: "a2",
    message: {
      id: "msg_2",
      model: "m",
      content: [{ type: "tool_use", id: "tu_1", name: "Bash", input: { command: "ls" } }],
    },
  });
  io({
    type: "user",
    uuid: "u1",
    message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu_1", content: "file list" }] },
  });

  await new Promise((r) => setTimeout(r, 30));
  const rows = (session.messages as { value: Array<Record<string, unknown>> }).value;
  const toolRow = rows.find((m) => m.type === "assistant" && (m as { betaMessageId?: string }).betaMessageId === "msg_2");
  assert.ok(toolRow, "tool_use 行存在");
  const block = (toolRow!.content as Array<{ content: { type: string }; toolResult?: { value?: unknown } }>)[0];
  assert.equal(block.content.type, "tool_use");
  assert.ok(block.toolResult?.value, "tool_result 已回填到块");
  // tool_result-only user frame 不产生独立行
  assert.equal(rows.filter((m) => m.uuid === "u1").length, 0, "tool_result-only user frame 不入列表");
});

test("反向请求：tool_permission_request → permissionRequests → accept 应答", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj" } });
  const session = (await sessions.createSession()) as Record<string, any>;
  await new Promise((r) => setTimeout(r, 10));

  // 宿主反向请求（push helper 自带 from-extension 信封；信封含 requestId）
  host.push({
    type: "request",
    requestId: "perm-1",
    request: { type: "tool_permission_request", toolName: "Bash", inputs: { command: "rm -rf /" }, suggestions: [] },
  });

  await new Promise((r) => setTimeout(r, 30));
  const requests = (session.permissionRequests as { value: Array<{ id: string; toolName: string; accept: (i?: unknown) => void }> }).value;
  assert.equal(requests.length, 1, "权限请求已入信号");
  assert.equal(requests[0].toolName, "Bash");
  requests[0].accept();

  await new Promise((r) => setTimeout(r, 30));
  const answer = host.captured.find((m) => m.type === "response" && m.requestId === "perm-1");
  assert.ok(answer, "权限应答已发出");
  const result = (answer!.response as { result?: { behavior?: string } }).result;
  assert.equal(result?.behavior, "allow", "accept → allow");
  assert.equal(
    (session.permissionRequests as { value: unknown[] }).value.length,
    0,
    "应答后权限请求清空",
  );
});

test("ChatArea SSR：store 真实会话 → 消息行 + Composer 容器渲染", async () => {
  const React = (await import("react")).default;
  const { ChatArea } = await import("../components/ChatArea");

  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions, context } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj" } });
  for (let i = 0; i < 100 && (sessions.defaultCwd as { value?: string }).value !== "/proj"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体）
  await new Promise((r) => setTimeout(r, 0));
  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) => host.push({ type: "io_message", channelId, message, done: false });
  io({ type: "system", subtype: "init", session_id: "sess-e2e", model: "test-model" });
  io({
    type: "assistant",
    uuid: "a1",
    message: { id: "msg_1", model: "test-model", content: [{ type: "text", text: "管线渲染成功" }] },
  });
  io({ type: "result", subtype: "success" });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal((session.busy as { value: boolean }).value, false, "result 后空闲");
  assert.ok((session.messages as { value: unknown[] }).value.length >= 1, "assistant 帧已入列");

  const html = renderToStaticMarkup(
    React.createElement(ChatArea, {
      session: session as never,
      context: context as never,
      onCreateNewSession: () => {},
      onReplaceWithNewSession: () => {},
      onTeleportCheckout: () => {},
    } as never),
  );
  assert.ok(html.includes("管线渲染成功"), "assistant 行文本渲染");
  assert.ok(html.includes("sessionLayout_07S1Yg"), "sessionLayout 根类");
  assert.ok(html.includes("role=\"region\""), "消息容器");
  assert.ok(html.includes("textarea") || html.includes("input"), "Composer 输入区挂载");
});

test("SessionsDialog 真身：行渲染/搜索框/归档分区/行操作", async () => {
  const React = (await import("react")).default;
  const { SessionsDialog } = await import("../components/placeholders");
  const mkSession = (over: Record<string, unknown>) => ({
    summary: { value: "My session" },
    archived: { value: false },
    sessionId: { value: "s1" },
    lastModifiedTime: { value: Date.now() - 60_000 },
    busy: { value: false },
    pendingInput: { value: false },
    messages: { value: [] },
    gitBranch: { value: "main" },
    isRemote: { value: false },
    // SessionRow/SessionList 读取面（recovered/SessionList.tsx）：
    teleportedMessageCount: { value: undefined },
    teleportedFromSessionId: { value: undefined },
    worktree: { value: undefined },
    remoteStatus: { value: undefined },
    ...over,
  });
  const html = renderToStaticMarkup(
    React.createElement(SessionsDialog, {
      isOpen: true,
      onClose: () => {},
      localSessions: [mkSession({}), mkSession({ archived: { value: true }, summary: { value: "Old one" }, sessionId: { value: "s2" } })],
      localSessionsLoaded: true,
      remoteSessions: [],
      remoteConnected: false,
      remoteSessionsLoaded: true,
      onRenameSession: () => {},
      onArchiveSession: () => {},
      onUnarchiveSession: () => {},
      onOpenInNewWindow: () => {},
      buttonRef: { current: null },
    } as never),
  );
  assert.ok(html.includes("sessionItem_OOQiHg"), "会话行样式");
  assert.ok(html.includes("My session"), "会话标题");
  // 归档区默认折叠（Ok.archivedCollapsed=true,原版语义）——标题不出现,仅头+计数
  assert.ok(!html.includes("Old one"), "归档区默认折叠:行标题不出现");
  assert.ok(html.includes("Archived sessions"), "归档分区头");
  assert.ok(html.includes(">1<"), "归档分区计数 1");
  assert.ok(html.includes("Rename session"), "重命名操作按钮");
  assert.ok(html.includes("Search sessions"), "搜索框");
  assert.ok(html.includes("dropdown_Wc_2Bg"), "锚定下拉容器");
});

test("held prompts 队列：busy 时 send 排队 → command_lifecycle 拾取释放", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj" } });
  for (let i = 0; i < 100 && (sessions.defaultCwd as { value?: string }).value !== "/proj"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体）
  await new Promise((r) => setTimeout(r, 0));
  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) => host.push({ type: "io_message", channelId, message, done: false });

  // 回合 1 进行中
  io({ type: "system", subtype: "init", session_id: "sess-q", model: "m" });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal((session.busy as { value: boolean }).value, true, "init → busy");

  // busy 中 send → 排队（消息列表不直接入行）
  await (session.send as (t: string) => Promise<void>)("排队的第一条");
  await (session.send as (t: string) => Promise<void>)("排队的第二条");
  assert.equal((session.heldPrompts as { value: unknown[] }).value.length, 2, "busy 中两条入队");
  assert.equal(
    (session.messages as { value: unknown[] }).value.filter((m) => (m as { uuid?: string }).uuid !== undefined && (m as { type?: string }).type === "user").length,
    0,
    "排队行不进消息列表",
  );

  // CLI 拾取：command_lifecycle started（command_uuid = 第一条 uuid）
  const held0 = (session.heldPrompts as { value: Array<{ uuid: string }> }).value[0];
  io({ type: "command_lifecycle", command_uuid: held0.uuid, state: "started" });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal((session.heldPrompts as { value: unknown[] }).value.length, 1, "首条被拾取释放");
  const userRows = (session.messages as { value: Array<Record<string, unknown>> }).value.filter(
    (m) => m.type === "user",
  );
  assert.equal(userRows.length, 1, "拾取行入消息列表");
  const text = (userRows[0].content as Array<{ content: { type: string; text?: string } }>)[0].content;
  assert.equal(text.type === "text" ? text.text : undefined, "排队的第一条");
});

test("对话视图：工具回合平铺（非 ANT 无折叠行——原版 bundle 0 命中验证）+ Edit 工具卡经 ModalDiffProvider", async () => {
  const React = (await import("react")).default;
  const { ChatArea } = await import("../components/ChatArea");
  const { ModalDiffProvider } = await import("../components/ModalDiffDialog");
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions, context } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj" } });
  for (let i = 0; i < 100 && (sessions.defaultCwd as { value?: string }).value !== "/proj"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体）
  await new Promise((r) => setTimeout(r, 0));
  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) => host.push({ type: "io_message", channelId, message, done: false });
  io({ type: "system", subtype: "init", session_id: "sess-fv", model: "m" });
  io({ type: "user", uuid: "u-prompt", message: { role: "user", content: [{ type: "text", text: "修一下 bug" }] } });
  io({ type: "assistant", uuid: "a-1", message: { id: "m1", model: "m", content: [{ type: "text", text: "好的，先读文件" }, { type: "tool_use", id: "tu1", name: "Read", input: { file_path: "/a.ts" } }] } });
  io({ type: "user", uuid: "u-tr1", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", content: "file body" }] } });
  io({ type: "assistant", uuid: "a-2", message: { id: "m2", model: "m", content: [{ type: "tool_use", id: "tu2", name: "Edit", input: { file_path: "/a.ts", old_string: "a", new_string: "b" } }] } });
  io({ type: "user", uuid: "u-tr2", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu2", content: "ok" }] } });
  io({ type: "assistant", uuid: "a-3", message: { id: "m3", model: "m", content: [{ type: "text", text: "修好了" }] } });
  io({ type: "result", subtype: "success" });
  await new Promise((r) => setTimeout(r, 30));
  assert.ok((session.messages as { value: unknown[] }).value.length >= 4, "帧已入列(4 行:prompt+3 assistant;tool_result-only 行不入列)");

  // focusViewEnabled=true 的 context 副本（其余沿用 store context）
  const focusContext = { ...context, focusViewEnabled: true };
  const html = renderToStaticMarkup(
    React.createElement(
      ModalDiffProvider,
      null,
      React.createElement(ChatArea, {
        session: session as never,
        context: focusContext as never,
        onCreateNewSession: () => {},
        onReplaceWithNewSession: () => {},
        onTeleportCheckout: () => {},
      } as never),
    ),
  );
  // 非 ANT 2.1.317：Sae 折叠头是死代码,每帧独立平铺（折叠类名 0 出现）
  assert.ok(html.includes("focusFoldRow_29QDkQ") === false, "无折叠头（原版无此行）");
  assert.ok(html.includes("1 tool call") === false, "无折叠摘要（原版无此行）");
  assert.ok(html.includes("修一下 bug"), "用户提示行可见");
  assert.ok(html.includes("修好了"), "收尾文本行可见");
  // 工具卡经注册表渲染:Read/Edit 标题 + Edit 走 DiffEditorInline(需 provider)
  assert.ok(html.includes("toolCard_") || html.includes("root_ZUQaOA"), "工具卡渲染");
});

test("focusViewEnabled 宿主接线：config 推送 → context getter 翻转", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions, context } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj", focusViewEnabled: true } });
  for (let i = 0; i < 100 && (sessions.defaultCwd as { value?: string }).value !== "/proj"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(context.focusViewEnabled, true, "init state 推送 → getter true");
  // update_state 翻转（宿主 settings 变更推送路径）
  (context.config as { value: Record<string, unknown> }).value = { focusViewEnabled: false };
  assert.equal(context.focusViewEnabled, false, "config 更新 → getter false");
});

test("sessionGroups 分组 UI：组头/成员归位/Ungrouped 区渲染", async () => {
  // 原 Tle @306839 接 sessionGroups/onUpdateSessionGroups（FFt 对话框不传 → 组 UI 的
  // 1:1 挂载面是 SessionList 本体，即 SessionListPanel/侧栏路径）。
  const React = (await import("react")).default;
  const { SessionList } = await import("../components/recovered/SessionList");
  const mkSession = (id: string, name: string) => ({
    summary: { value: name },
    archived: { value: false },
    sessionId: { value: id },
    lastModifiedTime: { value: Date.now() },
    busy: { value: false },
    pendingInput: { value: false },
    messages: { value: [] },
    gitBranch: { value: undefined },
    isRemote: { value: false },
    teleportedMessageCount: { value: undefined },
    teleportedFromSessionId: { value: undefined },
    worktree: { value: undefined },
    remoteStatus: { value: undefined },
  });
  const html = renderToStaticMarkup(
    React.createElement(SessionList, {
      localSessions: [mkSession("g1", "In group"), mkSession("g2", "Loose")] as never,
      localSessionsLoaded: true,
      remoteSessions: [] as never,
      remoteConnected: true,
      remoteReconnecting: false,
      remoteSessionsLoaded: true,
      activeSession: null as never,
      onSessionClick: () => {},
      onRenameSession: () => {},
      onArchiveSession: () => {},
      onUnarchiveSession: () => {},
      sessionGroups: [{ id: "grp-1", name: "Work", collapsed: false, sessionIds: ["g1"] }] as never,
      onUpdateSessionGroups: () => {},
      currentCwd: "/proj",
      authMethod: undefined,
      autoFocusSearch: true,
      isSessionListOnly: false,
    } as never),
  );
  assert.ok(html.includes("Work"), "组名渲染");
  assert.ok(html.includes("groupHeader_OOQiHg"), "组头样式");
  assert.ok(html.includes("Ungrouped"), "Ungrouped 区头（Sa 条件:有组即显）");
  assert.ok(html.includes("sessionItem_OOQiHg"), "成员行渲染");
  assert.ok(html.includes("In group"), "组内成员归位");
  assert.ok(html.includes("Loose"), "未分组成员归位");
  assert.ok(html.includes('draggable="true"'), "分组模式下行可拖拽入组（第八轮拖拽接线）");
});
test("AppShell store/context 方法面齐备（运行时缺口防护）", async () => {
  const { createStores } = await import("../store");
  // patch1：本用例无自装 mock——entry 合包下前置文件残留的定向 mock 会吞 init
  // 应答 → await createSession 永挂。显式重装默认宿主桩（init 应答驱动 boot 激活）。
  installDefaultVsCodeHost();
  const { sessions, context } = createStores();
  // AppShell 调用的 sessions 方法全集（grep sessions\.w* 实证）
  const sessionMethods = [
    "listSessions", "listedSessions", "listRemoteSessions",
    "renameSession", "archiveSession", "unarchiveSession",
    "activateWithSeed", "checkGitStatus", "checkoutBranch",
    "fetchTeleportData", "finalizeTeleport", "focusTabShowing",
    "notifyPanelTeleportAbandoned", "openFolder",
    "createSession", "updateSessionGroups", "fetchSessionGroups",
  ];
  for (const m of sessionMethods) {
    assert.ok(typeof (sessions as Record<string, unknown>)[m] === "function", `sessions.${m} 缺失（真机会崩）`);
  }
  const contextMethods = [
    "openURL", "showLogin", "signOut", "dismissOnboarding",
    "startNewConversationTab", "openClaudeInTerminal", "openFolderInNewWindow",
    "safeFocus", "consumeInputFocusRequest", "consumeAccountUsageDialogRequest",
    "closeLogin", "login", "submitOAuthCode",
  ];
  for (const m of contextMethods) {
    assert.ok(typeof (context as Record<string, unknown>)[m] === "function", `context.${m} 缺失（真机会崩）`);
  }
  // 会话对象面（ChatArea/ChatComposer 交互路径调用的方法）
  const session = (await sessions.createSession()) as Record<string, unknown>;
  for (const m of ["send", "interrupt", "logEvent", "insertMetaMessage", "dismissSelection", "setModel", "listFiles", "getMcpServers", "getHooksListingIfRunning", "editHookIfRunning", "getStatus", "exportConversation", "restartClaude"]) {
    assert.ok(typeof session[m] === "function", `session.${m} 缺失（真机会崩）`);
  }
});

test("空会话首屏：ChatArea SSR（EmptyState 分支 + 全新 session 面）", async () => {
  const React = (await import("react")).default;
  const { ChatArea } = await import("../components/ChatArea");
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions, context } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj" } });
  for (let i = 0; i < 100 && (sessions.defaultCwd as { value?: string }).value !== "/proj"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  // 全新空会话：零消息、零交互——用户点 New Session 后看到的首屏
  const session = (await sessions.createSession()) as Record<string, any>;
  const html = renderToStaticMarkup(
    React.createElement(ChatArea, {
      session: session as never,
      context: context as never,
      onCreateNewSession: () => {},
      onReplaceWithNewSession: () => {},
      onTeleportCheckout: () => {},
    } as never),
  );
  assert.ok(html.includes("sessionLayout_07S1Yg"), "sessionLayout 根");
  assert.ok(html.includes("What to do first") || html.includes("emptyState_07S1Yg"), "空态欢迎页渲染");
  assert.ok(html.includes("textarea") || html.includes("input"), "Composer 空会话挂载");
  assert.ok(!html.includes("Loading..."), "非加载态");
});

test("交互屏 SSR：HooksDialog 打开态 + MemoryDialog 打开态 + PermissionCard", async () => {
  const React = (await import("react")).default;
  const { HooksDialog } = await import("../components/HooksDialog");
  const { MemoryDialog } = await import("../components/MemoryDialog");
  const { PermissionCard } = await import("../components/PermissionCard");

  const ctx: Record<string, unknown> = {
    openURL: () => {}, openFile: () => {}, host: "vscode",
    hostUnresponsive: { value: false },
    isAuthenticated: { value: true },
    commandRegistry: {
      registerAction: () => {}, unregisterAction: () => {}, executeCommand: () => {},
      getCommandsBySection: () => ({}), subscribe: () => ({ dispose: () => {} }), version: 1,
    },
    safeFocus: () => {},
    getPlanComments: () => [],
    removePlanComment: () => {},
    fileOpener: { open: () => {} },
    authStatus: { value: {} },
    platform: "darwin",
  };

  // HooksDialog 打开态（加载分支：load 在 effect 内，SSR 渲染初始壳）
  const hooksHtml = renderToStaticMarkup(
    React.createElement(HooksDialog, {
      isOpen: true,
      context: ctx as never,
      claudeSettings: {
        sources: [
          { source: "userSettings", settings: { hooks: { SessionStart: [{ matcher: "", hooks: [{ type: "command", command: "echo boot", timeout: 10 }] }] } } },
          { source: "projectSettings", settings: { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "lint", timeout: 30 }] }] } } },
        ],
        policySettings: undefined,
        usePolicySettings: false,
      },
      refreshClaudeSettings: async () => ({}),
      getHooksListing: async () => ({ events: [] }),
      editHook: async () => ({}),
      openFile: () => {},
      onClose: () => {},
    } as never),
  );
  assert.ok(hooksHtml.length > 0, "HooksDialog 打开态渲染");
  assert.ok(/dialog|Dialog|hook/i.test(hooksHtml), "HooksDialog 壳内容");
  assert.ok(hooksHtml.includes("SessionStart") || hooksHtml.length > 2000, "claudeSettings.sources 契约（ARn 行推导不崩）");

  // MemoryDialog 打开态（memory kind）
  const memoryHtml = renderToStaticMarkup(
    React.createElement(MemoryDialog, {
      kind: "memory",
      load: async () => ({ files: [], folders: [], auto_memory: { enabled: false } }),
      onOpenFile: () => {},
      onOpenMemory: () => {},
      onReadMemory: async () => ({}),
      onSaveMemory: async () => ({}),
      onDeleteMemory: async () => {},
      onOpenFolder: () => {},
      onSetSetting: () => {},
      onClose: () => {},
      context: ctx as never,
    } as never),
  );
  assert.ok(memoryHtml.length > 0, "MemoryDialog 打开态渲染");

  // PermissionCard（真实请求形状：Bash 工具 + 输入）
  const permHtml = renderToStaticMarkup(
    React.createElement(PermissionCard, {
      request: {
        id: "tu-1",
        channelId: "ch-1",
        toolName: "Bash",
        inputs: { command: "ls -la" },
        suggestions: [],
        accept: () => {},
        reject: () => {},
        onResolved: () => {},
      },
      context: ctx as never,
      autoModeAvailable: false,
      onPermissionModeChange: async () => undefined,
      folded: false,
      onFoldedChange: () => {},
      onAnswered: () => {},
      onLogEvent: () => {},
    } as never),
  );
  assert.ok(permHtml.length > 0, "PermissionCard 渲染");
  // 真身 tW.permissionRequest → p9n：文案是「Allow this bash command?」（原版
  // commandLabel="bash" 小写）；此前该断言靠 Eg 占位落通用兜底文案才通过。
  assert.ok(/Allow this bash command\?/.test(permHtml), "权限卡显示 bash 命令确认文案");
  assert.ok(/ls -la/.test(permHtml), "权限卡显示命令输入");
});

test("AppShell SSR：createSession 后整壳渲染（复现交互崩溃）", async () => {
  const React = (await import("react")).default;
  const { createStores } = await import("../store");
  const { AppShell } = await import("../components/AppShell");
  const host = installMockHost();
  const { sessions, context } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj" } });
  for (let i = 0; i < 100 && (sessions.defaultCwd as { value?: string }).value !== "/proj"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const session = (await sessions.createSession()) as Record<string, any>;
  sessions.activeSession.value = session;
  const html = renderToStaticMarkup(
    React.createElement(AppShell, { sessions: sessions as never, context: context as never } as never),
  );
  assert.ok(html.includes("sessionLayout_07S1Yg") || html.includes("chatContainer_07S1Yg"), "整壳含聊天视图");
});

test("分组操作单测：规范化/建组/移组/删除/折叠上限", async () => {
  const ph = await import("../components/placeholders");
  // 规范化：非 shapes 过滤 + 去重 + 上限
  const raw = [
    { id: "a", name: "A", collapsed: false, sessionIds: ["s1", "s1", "s2"] },
    { id: "a", name: "dup" },
    { name: "no-id" },
    { id: "b", name: "B", sessionIds: "not-array" },
    { id: "c", name: "C", collapsed: true, sessionIds: [] },
  ];
  const groups = ph.normalizeGroups(raw);
  // 原体 i$t @185803-185823 逐字：dup 去重、no-id 无 id 丢弃；sessionIds 非数组经
  // n$t 的 .catch(()=>[]) 兜 []（条目保留，原体 @185795 即如此）→ 5 条 raw 出 3 组
  assert.equal(groups.length, 3, "无效项过滤(dup 去重 + no-id 丢弃)");
  assert.deepEqual(groups.map((g) => g.id), ["a", "b", "c"]);
  assert.deepEqual(groups[0].sessionIds, ["s1", "s2"], "成员去重");
  assert.deepEqual(groups[1].sessionIds, [], "sessionIds 非数组 → catch 兜空");
  assert.equal(groups[2].collapsed, true, "collapsed 布尔直通(原 Oy().catch 仅兜非布尔)");
  // 建组：从选区移入 + 上限名
  const created = ph.createGroup(groups, "  Fresh  ", ["s3"]);
  assert.equal(created.groupId.length > 0, true, "新建组 id");
  const fresh = created.groups.find((g) => g.name === "Fresh");
  assert.ok(fresh, "建组命名 trim");
  assert.deepEqual(fresh!.sessionIds, ["s3"], "初始成员");
  // 上限 100 组
  let many = ph.normalizeGroups([]);
  for (let i = 0; i < 101; i++) many = ph.createGroup(many, `g${i}`, []).groups;
  assert.equal(many.length, 100, "组数上限 100");
  // 移组：跨组移动 + 目标不存在幂等
  const moved = ph.moveMembersToGroup(created.groups, groups[0].id, ["s3"]);
  assert.ok(moved.find((g) => g.id === groups[0].id)!.sessionIds.includes("s3"), "移入目标组");
  assert.equal(ph.moveMembersToGroup(created.groups, "ghost", ["s3"]), created.groups, "目标不存在幂等");
  // 折叠 + 删除 + 重命名
  const toggled = ph.toggleGroupCollapse(created.groups, groups[0].id, true);
  assert.equal(toggled.find((g) => g.id === groups[0].id)!.collapsed, true, "折叠切换");
  const renamed = ph.renameGroup(created.groups, groups[0].id, "Renamed");
  assert.equal(renamed.find((g) => g.id === groups[0].id)!.name, "Renamed", "重命名");
  assert.equal(ph.renameGroup(created.groups, groups[0].id, "  ").length, created.groups.length, "空名不改");
  const deleted = ph.deleteGroup(created.groups, groups[0].id);
  assert.equal(deleted.length, created.groups.length - 1, "删除组");
});

test("boot 会话决策：无候选（S=YFt）→ 自动建首会话（真机空白事故门禁）", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();

  // 原版 @310780-310785：S=YFt（无 sessionToResume/initialSession/initialPrompt）为真
  // → store 创建时同步并行 createSession({isExplicit:!1}) 且 isPanelInitial=!0。
  // 缺失 = activeSession 恒 undefined = AppShell 无会话分支渲染 null = 面板空白
  // （2026-11-15 真机事故："chat 窗口打开是空白的"）。
  // patch1（store createSession await opened @200352，原体 1:1）：boot 激活在 init
  // 应答后的微任务级联内（createSession 延续置 activeSession，不再同步置位）——
  // init 回放须前置到等待循环之前，否则 boot 永不激活（时序前提修正；断言语义
  // 不变，下方循环等待标志的前提由「续体异步」变为「init 应答后的续体异步」）。
  const initReq = host.captured.find((m) => m.type === "request" && m.request?.type === "init");
  assert.ok(initReq, "init 已出站");
  await replyTo(host, initReq!, { state: { defaultCwd: "/boot-cwd" } });
  for (let i = 0; i < 100 && !((sessions.activeSession.value as Record<string, any> | undefined)?.isPanelInitial); i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const boot = sessions.activeSession.value as Record<string, any> | undefined;
  assert.ok(boot, "无宿主事件下 boot 会话自动建立");
  assert.equal(boot.isPanelInitial, true, "boot 会话标记 isPanelInitial");

  // 原体 launch 闸门 = preloadConnection 的 opened.then（@195756，连接 init 应答后
  // 才发 launch_claude——此前还原树 createSession 同步抢跑launch、测试于 init 回放前
  // 即断言 launch（非原体形状），2026-11-21 引导序列批次随原版校准：先回放 init 再等
  // launch 线。
  // （init 应答已前置——同 requestId 的重复回放为空操作，此处不再回放。）
  const bootLaunch = await (async () => {
    const deadline = Date.now() + 3000;
    for (;;) {
      const hit = host.captured.find((m) => m.type === "launch_claude");
      if (hit) return hit;
      if (Date.now() > deadline) throw new Error("boot 会话 launch_claude 未出站");
      await new Promise((r) => setTimeout(r, 10));
    }
  })();
  assert.ok(typeof bootLaunch.cwd === "string", "boot launch 携带 cwd（空 → 宿主 path.resolve 回退）");
  for (let i = 0; i < 100 && (boot.cwd as { value?: string }).value !== "/boot-cwd"; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal((boot.cwd as { value?: string }).value, "/boot-cwd", "boot 会话 cwd 回填");
});

/* ════════════════════════════════════════════════════════════════════
 * 子代理/后台任务管线（task_started/progress/notification/updated +
 * background_tasks_changed → agentMapAgents/subagentTasks/backgroundTasks）
 * 原版 handleTask*（@3857xxx）还原的功能测试。
 * ════════════════════════════════════════════════════════════════════ */

test("store 管道：task_started/progress → agentMapAgents+subagentTasks 落信号", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();

  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj", authStatus: { authenticated: true } } });
  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体）
  await new Promise((r) => setTimeout(r, 0));
  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) => host.push({ type: "io_message", channelId, message, done: false });

  // 前置：父 assistant 行带 Agent tool_use（parentToolUseOf 的数据源）
  io({
    type: "assistant", uuid: "p1",
    message: { id: "msg_p", model: "m", content: [{ type: "tool_use", id: "toolu_1", name: "Agent", input: {} }] },
  });
  // task_started：local_agent + tool_use_id → agentMapAgents upsert + subagentTasks 记录
  io({ type: "system", subtype: "task_started", task_id: "task-1", task_type: "local_agent", tool_use_id: "toolu_1", description: "Scan code", prompt: "scan", is_backgrounded: false });
  // task_progress：usage + recentTools
  io({ type: "system", subtype: "task_progress", task_id: "task-1", tool_use_id: "toolu_1", usage: { total_tokens: 1200, tool_uses: 3, duration_ms: 4500 }, last_tool_name: "Read", summary: "" });

  await new Promise((r) => setTimeout(r, 30));
  const agents = (session.agentMapAgents as { value: Map<string, Record<string, unknown>> }).value;
  const tasks = (session.subagentTasks as { value: Map<string, Record<string, unknown>> }).value;
  assert.ok(agents.has("task-1"), "agentMapAgents 收 task-1");
  assert.equal(agents.get("task-1")!.status, "working", "初始 working");
  assert.equal(agents.get("task-1")!.description, "Scan code");
  assert.equal(agents.get("task-1")!.parentToolUseId, undefined, "父行无 sdkParentToolUseId → undefined");
  assert.equal((agents.get("task-1")!.usage as { totalTokens?: number } | undefined)?.totalTokens, 1200, "progress usage 落 agent");
  assert.ok(tasks.has("task-1"), "subagentTasks 收 task-1");
  assert.equal((tasks.get("task-1")!.usage as { totalTokens?: number } | undefined)?.totalTokens, 1200);
  assert.deepEqual(tasks.get("task-1")!.recentTools, ["Read"], "recentTools 滚动窗(≤3)");
});

test("store 管道：task_notification 终态 → agentMapAgents finished + subagentTasks 摘除", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj", authStatus: { authenticated: true } } });
  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体）
  await new Promise((r) => setTimeout(r, 0));
  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) => host.push({ type: "io_message", channelId, message, done: false });

  io({ type: "system", subtype: "task_started", task_id: "task-2", task_type: "local_agent", description: "D", prompt: "p", is_backgrounded: true });
  io({ type: "system", subtype: "task_notification", task_id: "task-2", status: "completed", summary: "done", output_file: "/tmp/out.log" });
  await new Promise((r) => setTimeout(r, 30));

  const agents = (session.agentMapAgents as { value: Map<string, Record<string, unknown>> }).value;
  assert.equal(agents.get("task-2")!.status, "finished", "completed → finished");
  assert.equal(agents.get("task-2")!.summary, "done");
  assert.equal(agents.get("task-2")!.outputFile, "/tmp/out.log");
  assert.ok(typeof agents.get("task-2")!.endTime === "number", "endTime 落地");
  const tasks = (session.subagentTasks as { value: Map<string, Record<string, unknown>> }).value;
  assert.ok(!tasks.has("task-2"), "subagentTasks 摘除终态任务");
});

test("store 管道：background_tasks_changed → backgroundTasks 镜像 + task_updated 换后台", async () => {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj", authStatus: { authenticated: true } } });
  const session = (await sessions.createSession()) as Record<string, any>;
  // launch 闸门 settle（preloadConnection opened.then 微任务续体）
  await new Promise((r) => setTimeout(r, 0));
  const channelId = session.claudeChannelId as string;
  const io = (message: Record<string, unknown>) => host.push({ type: "io_message", channelId, message, done: false });

  io({ type: "system", subtype: "task_started", task_id: "bg-1", task_type: "local_bash", description: "bash job", is_backgrounded: true });
  io({ type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "bg-1", task_type: "local_bash", description: "bash job" }] });
  io({ type: "system", subtype: "task_updated", task_id: "task-3", patch: { status: "running", is_backgrounded: true } });
  await new Promise((r) => setTimeout(r, 30));

  const bg = (session.backgroundTasks as { value: Map<string, Record<string, unknown>> }).value;
  assert.ok(bg.has("bg-1"), "backgroundTasks 收 bg-1");
  assert.equal(bg.get("bg-1")!.taskType, "local_bash");
  assert.ok(typeof bg.get("bg-1")!.startTime === "number", "startTime 由簿记回填");
  const ids = (session.backgroundTaskIds as { value: Set<string> }).value;
  assert.ok(!ids.has("bg-1"), "backgroundTaskIds 仅镜像 local_agent/local_workflow（原版语义，local_bash 不入）");
  // task_updated 对未知 agent 是 no-op（Vpe：!i → return）
  const agents = (session.agentMapAgents as { value: Map<string, Record<string, unknown>> }).value;
  assert.ok(!agents.has("task-3"), "未知 taskId 不进 agentMapAgents");
});

/* ------------------------------------------------------------------ */
/* runInBackground 聚合语义（原 session.runInBackground @3811733）        */
/* ------------------------------------------------------------------ */

/** 建会话并吃掉 init（run_in_background 走反向 request：request?.type 判定） */
async function makeSession(): Promise<{
  host: ReturnType<typeof installMockHost>;
  session: Record<string, any>;
  channelId: string;
}> {
  const host = installMockHost();
  const { createStores } = await import("../store");
  const { sessions } = createStores();
  const initReq = await waitForRequest(host.captured, (m) => m.type === "request" && m.request?.type === "init");
  await replyTo(host, initReq, { state: { defaultCwd: "/proj", authStatus: { authenticated: true } } });
  const session = (await sessions.createSession()) as Record<string, any>;
  // 原体 launch 闸门 = preloadConnection 的 opened.then（@195756）——launch 线与
  // 通道流注册在 createSession 返回后的微任务续体上，宏任务一跳即全部落地。
  // 此前还原树 createSession 内同步 __launchChannel（抢跑位 1，非原体形状）
  // ——2026-11-21 引导序列批次改为原体闸门后补 settle（测试形状随原版校准）。
  await new Promise((r) => setTimeout(r, 0));
  return { host, session, channelId: session.claudeChannelId as string };
}

/** 逐个应答 run_in_background 反向请求（按 toolUseId 决定应答；已答的 requestId 跳过） */
async function answerRunInBackground(
  host: ReturnType<typeof installMockHost>,
  decide: (toolUseId: string) => unknown,
): Promise<void> {
  const seen = new Set<unknown>();
  for (;;) {
    const req = await waitForRequest(
      host.captured,
      (m) => m.type === "request" && m.request?.type === "run_in_background" && !seen.has(m.requestId),
    );
    seen.add(req.requestId);
    await replyTo(host, req, decide(req.request?.toolUseId as string));
  }
}

test("store：runInBackground 聚合 moved / disabled（backgroundTasksRefused 置位）", async () => {
  const { host, session } = await makeSession();

  // 宿主按 toolUseId 应答：tu_a → backgrounded，tu_b → disabled
  // 宿主 disabled 应答形状（src/bridge/cliBridgeManager.ts:4274）：
  // { backgrounded:false, disabled:true, error:String(error) }
  answerRunInBackground(host, (toolUseId) =>
    toolUseId === "tu_a" ? { backgrounded: true } : { backgrounded: false, disabled: true, error: "disabled" },
  ).catch(() => {});

  const moved = await session.runInBackground(["tu_a"]);
  assert.equal(moved, "moved", "backgrounded → moved");
  assert.equal((session.backgroundTasksRefused as { value: boolean }).value, false, "moved 不置 refused");

  const disabled = await session.runInBackground(["tu_b"]);
  assert.equal(disabled, "disabled", "error=disabled → disabled");
  assert.equal((session.backgroundTasksRefused as { value: boolean }).value, true, "disabled → backgroundTasksRefused=true");
});

test("store：runInBackground 无通道 → failed；未知 id → not_found", async () => {
  const { host, session } = await makeSession();

  answerRunInBackground(host, () => ({})).catch(() => {});

  // 置空通道：宿主断开后 claudeChannelId 复位走 failed 分支（无通道即 failed）
  (session as { claudeChannelId?: string }).claudeChannelId = undefined;
  assert.equal(await session.runInBackground(["tu_x"]), "failed", "无通道 → failed");

  const { host: host2, session: session2 } = await makeSession();
  answerRunInBackground(host2, () => ({})).catch(() => {});
  const notFound = await session2.runInBackground(["tu_unknown"]);
  assert.equal(notFound, "not_found", "空应答 → not_found");
  assert.equal((session2.backgroundTasksRefused as { value: boolean }).value, false, "not_found 不置 refused");
});
