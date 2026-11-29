/**
 * audit-fixes.test —— 第 40 轮审计 102 条发现修复的**全量自动验证**。
 *
 * 方法:真实 createStores 会话门面 + 出站信封捕获 + 原版宿主响应回放。
 * 每条修复验两件事:
 *   ①出站载荷与原版 wire 键名**逐字节一致**(JSON.stringify 严格相等——undefined
 *     键在真实线路同样被 JSON 丢弃,pre-JSON 严格比对即线路形状);
 *   ②响应解包与原版会话门面语义一致(dialog 解包/error 抛出/回退形状)。
 *
 * 原版锚点均出自 docs/audit-findings-full.json(102 条,含复核员字节级验证)。
 * 运行方式:已注册进 scripts/run-tests.mjs webview 测试门 entry 固定清单。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import { createStores } from "../store";

type Stores = ReturnType<typeof createStores>;

/** 出站捕获 + 原版宿主响应回放(window "message" → connection.readMessages) */
function harness(stores: Stores): {
  requests: (type: string) => Array<{ envelope: Record<string, any>; payload: Record<string, any> }>;
  raw: (type: string) => Array<Record<string, any>>;
  respond: (requestId: unknown, response: unknown) => void;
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
  const requests = (type: string) =>
    outbound
      .filter((m) => (m as { type?: string }).type === "request" && (m as { request?: { type?: string } }).request?.type === type)
      .map((m) => ({ envelope: m, payload: (m as { request: Record<string, unknown> }).request }));
  const raw = (type: string) => outbound.filter((m) => (m as { type?: string }).type === type) as Array<Record<string, any>>;
  return { requests, raw, respond };
}

/** 取/建测试会话并固定通道(通道由 __setClaudeChannelId 直设,ensureChannel 复用) */
async function withSession(stores: Stores, sessionId: string): Promise<Record<string, any>> {
  // patch1（createSession await opened @200352）：boot 会话激活在 init 应答后的
  // 微任务级联内——先消化激活链再 peek（时序前提；取会话语义不变）
  await flushBootSession();
  let session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as Record<string, any> | null;
  if (!session) session = (stores.sessions as unknown as { createSession(): unknown }).createSession() as Record<string, any>;
  session.sessionId.value = sessionId;
  (session as unknown as { __setClaudeChannelId(v: string | undefined): void }).__setClaudeChannelId("test-ch");
  return session;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** 1:1 断言:出站载荷 JSON 严格等于期望(键集合+值,undefined 键按线路丢弃语义) */
function assertWire(payload: Record<string, unknown>, expected: Record<string, unknown>, label: string): void {
  assert.equal(JSON.stringify(payload), JSON.stringify({ ...expected, type: payload.type }), label);
}

describe("审计修复自动验证:出站载荷 = 原版 wire(逐字节)", () => {
  const CASES: Array<{ label: string; call: (s: Record<string, any>) => Promise<unknown> | void; payload: Record<string, unknown>; extraCheck?: string }> = [
    // ── 插件族(原 @3457052-3458188)──
    { label: "install_plugin(+acceptId)", call: (s) => s.installPlugin("p1", "local", "acc1"), payload: { type: "install_plugin", pluginId: "p1", scope: "local", acceptId: "acc1" } },
    { label: "install_plugin(-acceptId)", call: (s) => s.installPlugin("p1", "local"), payload: { type: "install_plugin", pluginId: "p1", scope: "local" } },
    { label: "uninstall_plugin(keepData 无条件)", call: (s) => s.uninstallPlugin("p1", "local", true), payload: { type: "uninstall_plugin", pluginId: "p1", scope: "local", keepData: true } },
    { label: "update_plugin", call: (s) => s.updatePlugin("p1", "local", "acc2"), payload: { type: "update_plugin", pluginId: "p1", scope: "local", acceptId: "acc2" } },
    { label: "get_plugin_options", call: (s) => s.getPluginOptions("p1"), payload: { type: "get_plugin_options", pluginId: "p1" } },
    { label: "save_plugin_options", call: (s) => s.savePluginOptions("p1", { a: 1 }), payload: { type: "save_plugin_options", pluginId: "p1", values: { a: 1 } } },
    { label: "set_plugin_enabled", call: (s) => s.setPluginEnabled("p1", true, "local"), payload: { type: "set_plugin_enabled", pluginId: "p1", enabled: true, scope: "local" } },
    { label: "add_marketplace(手输 typedByUser)", call: (s) => s.addMarketplace("src1", { typedByUser: true }), payload: { type: "add_marketplace", source: "src1", typedByUser: true } },
    { label: "add_marketplace(链接 typedByUser 缺省)", call: (s) => s.addMarketplace("src1", {}), payload: { type: "add_marketplace", source: "src1" } },
    { label: "remove_marketplace", call: (s) => s.removeMarketplace("mkt1"), payload: { type: "remove_marketplace", marketplaceId: "mkt1" } },
    { label: "refresh_marketplace", call: (s) => s.refreshMarketplace("mkt1"), payload: { type: "refresh_marketplace", marketplaceId: "mkt1" } },
    { label: "list_plugins(includeAvailable)", call: (s) => s.listPlugins({ includeAvailable: true }), payload: { type: "list_plugins", includeAvailable: true } },
    { label: "list_plugins(空)", call: (s) => s.listPlugins(), payload: { type: "list_plugins" } },
    // ── MCP 族(原 @3455780-3456479)──
    { label: "set_mcp_server_enabled", call: (s) => s.setMcpServerEnabled("srv1", true), payload: { type: "set_mcp_server_enabled", serverName: "srv1", enabled: true } },
    { label: "reconnect_mcp_server", call: (s) => s.reconnectMcpServer("srv1"), payload: { type: "reconnect_mcp_server", serverName: "srv1" } },
    { label: "authenticate_mcp_server", call: (s) => s.authenticateMcpServer("srv1"), payload: { type: "authenticate_mcp_server", serverName: "srv1" } },
    { label: "clear_mcp_server_auth", call: (s) => s.clearMcpServerAuth("srv1"), payload: { type: "clear_mcp_server_auth", serverName: "srv1" } },
    { label: "submit_mcp_oauth_callback_url", call: (s) => s.submitMcpOAuthCallbackUrl("srv1", "http://x"), payload: { type: "submit_mcp_oauth_callback_url", serverName: "srv1", callbackUrl: "http://x" } },
    { label: "add_mcp_server(scope/config/cwd)", call: (s) => s.addMcpServer("srv1", "project", { command: "x" }), payload: { type: "add_mcp_server", name: "srv1", scope: "project", config: { command: "x" }, cwd: "/tmp/proj" } },
    { label: "remove_mcp_server(scope/cwd)", call: (s) => s.removeMcpServer("srv1", "project"), payload: { type: "remove_mcp_server", name: "srv1", scope: "project", cwd: "/tmp/proj" } },
    // ── memory 族(原 @3454432-3454632;cwd 恒携带)──
    { label: "read_memory_file", call: (s) => s.readMemoryFile("row1"), payload: { type: "read_memory_file", row: "row1", cwd: "/tmp/proj" } },
    { label: "write_memory_file", call: (s) => s.writeMemoryFile("row1", "text", "v1"), payload: { type: "write_memory_file", row: "row1", cwd: "/tmp/proj", content: "text", version: "v1" } },
    { label: "delete_memory_file", call: (s) => s.deleteMemoryFile("row1", "v1"), payload: { type: "delete_memory_file", row: "row1", cwd: "/tmp/proj", version: "v1" } },
    { label: "open_memory_file(原空桩)", call: (s) => s.openMemoryFile("row1"), payload: { type: "open_memory_file", row: "row1", cwd: "/tmp/proj" } },
    { label: "save_opened_memory_files(原空桩)", call: (s) => s.saveOpenedMemoryFiles(), payload: { type: "save_opened_memory_files" } },
    // ── 行为分支族 ──
    { label: "set_sandbox_setting(edit 嵌套)", call: (s) => s.setSandboxSetting({ mode: "x" }), payload: { type: "set_sandbox_setting", edit: { mode: "x" } } },
    { label: "set_permission_mode(userInitiated 默认 true)", call: (s) => s.setPermissionMode("plan", true), payload: { type: "set_permission_mode", mode: "plan", userInitiated: true } },
    { label: "set_model(整个 ModelEntry)", call: (s) => s.setModel({ value: "m1", displayName: "M1" }), payload: { type: "set_model", model: { value: "m1", displayName: "M1" } } },
    { label: "submit_feedback(channelId 进载荷)", call: (s) => s.submitFeedback("text"), payload: { type: "submit_feedback", description: "text", saveLocally: false }, extraCheck: "feedbackChannelId" },
    { label: "get_skills_dialog(裸请求,startClaude 不上线)", call: (s) => s.getSkillsDialog(), payload: { type: "get_skills_dialog" } },
    { label: "get_status", call: (s) => s.getStatus(), payload: { type: "get_status" } },
    { label: "get_chrome_dialog", call: (s) => s.getChromeDialog(), payload: { type: "get_chrome_dialog" } },
    { label: "get_memory_dialog", call: (s) => s.getMemoryDialog(), payload: { type: "get_memory_dialog" } },
    { label: "get_sandbox_dialog", call: (s) => s.getSandboxDialog(), payload: { type: "get_sandbox_dialog" } },
    { label: "get_design_login_dialog", call: (s) => s.getDesignLoginDialog(), payload: { type: "get_design_login_dialog" } },
    { label: "get_chrome_browsers", call: (s) => s.getChromeBrowsers(), payload: { type: "get_chrome_browsers" } },
    // ── 子代理/侧问(门面缺失族)──
    { label: "get_subagent_transcript(after 游标对象)", call: (s) => s.getSubagentTranscript("agent1", { count: 2, uuid: "u1" }), payload: { type: "get_subagent_transcript", sessionId: "sess-audit", agentId: "agent1", after: { count: 2, uuid: "u1" } } },
    { label: "side_question(空 history 无键)", call: (s) => s.askSideQuestion("q1", []), payload: { type: "side_question", question: "q1" } },
  ];

  for (const c of CASES) {
    test(`出站=${c.label}`, async () => {
      installDefaultVsCodeHost();
  const stores = createStores();
      const { requests, respond } = harness(stores);
      const session = await withSession(stores, "sess-audit");
      session.cwd.value = "/tmp/proj";
      try {
        const maybePromise = c.call(session);
        await flush();
        const reqs = requests(c.payload.type as string);
        assert.equal(reqs.length, 1, `${c.label}:出站恰一次`);
        if (c.extraCheck === "feedbackChannelId") {
          // 原体 channelId 进载荷且与信封一致(ensureChannel 真启动的通道);动态断言
          assert.equal(reqs[0]!.payload.channelId, reqs[0]!.envelope.channelId, `${c.label}:载荷 channelId=信封 channelId`);
          const { channelId: _omit, ...rest } = reqs[0]!.payload;
          assertWire(rest, c.payload, c.label);
        } else {
          assertWire(reqs[0]!.payload, c.payload, c.label);
        }
        if (typeof maybePromise?.then === "function") {
          // 统一回一个通用响应防悬挂;解包语义在专用用例里单独回放
          respond(reqs[0]!.envelope.requestId, {});
          await maybePromise.catch(() => {});
        }
      } finally {
        (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
        const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
          | { engineSurface?: { dispose(): void } }
          | null;
        if (boot && boot !== session) boot.engineSurface?.dispose();
      }
    });
  }
});

describe("审计修复自动验证:响应解包 = 原版会话门面语义", () => {
  test("getSkillsDialog:解包 .dialog;Unsupported 回退 {skills:[]};其它错误抛出", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-skills");
    try {
      let p = session.getSkillsDialog();
      respond(requests("get_skills_dialog")[0]!.envelope.requestId, { dialog: { skills: ["a"] } });
      await flush();
      assert.deepEqual(await p, { skills: ["a"] });

      p = session.getSkillsDialog();
      respond(requests("get_skills_dialog")[1]!.envelope.requestId, { error: "Unsupported control request subtype" });
      await flush();
      assert.deepEqual(await p, { skills: [] });

      await assert.rejects(
        () => {
          const q = session.getSkillsDialog();
          respond(requests("get_skills_dialog")[2]!.envelope.requestId, { error: "boom" });
          return q;
        },
        { message: "boom" },
      );
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("getMemoryDialog/getChromeDialog/getSandboxDialog/getDesignLoginDialog/getChromeBrowsers:getStatus 解包;缺 dialog/sections/browsers 抛原版文案", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-dlg");
    try {
      const cases: Array<[string, (s: Record<string, any>) => Promise<unknown>, unknown, string, string]> = [
        ["get_memory_dialog", (s) => s.getMemoryDialog(), { files: [], folders: [] }, "dialog", "No memory dialog was returned"],
        ["get_chrome_dialog", (s) => s.getChromeDialog(), { installed: true }, "dialog", "No Claude in Chrome state was returned"],
        ["get_sandbox_dialog", (s) => s.getSandboxDialog(), { supported: true }, "dialog", "No sandbox dialog was returned"],
        ["get_design_login_dialog", (s) => s.getDesignLoginDialog(), { signed_in: true }, "dialog", "The sign-in returned no state"],
        ["get_chrome_browsers", (s) => s.getChromeBrowsers(), { length: 0 }, "browsers", "No browsers were returned"],
        ["get_status", (s) => s.getStatus(), { length: 1 }, "sections", "No status was returned"],
      ];
      for (const [type, call, dialog, key, message] of cases) {
        const p = call(session);
        await flush();
        const req = requests(type as string).slice(-1)[0]!;
        respond(req.envelope.requestId, { [key]: dialog });
        assert.deepEqual(await p, dialog, `${type} 解包 .${key}`);
        const q = call(session);
        await flush();
        const req2 = requests(type as string).slice(-1)[0]!;
        respond(req2.envelope.requestId, {});
        await assert.rejects(() => q, { message }, `${type} 缺 ${key} 抛 "${message}"`);
      }
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("setMemorySetting/setChromeSetting/setSandboxSetting:queue + 返回 {dialog,pending,unconfirmed}", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-set");
    try {
      for (const [type, call, payload] of [
        ["set_memory_setting", (s: Record<string, any>) => s.setMemorySetting("auto_memory", true), { type: "set_memory_setting", setting: "auto_memory", enabled: true }],
        ["set_chrome_setting", (s: Record<string, any>) => s.setChromeSetting(true), { type: "set_chrome_setting", enabledByDefault: true }],
        ["set_sandbox_setting", (s: Record<string, any>) => s.setSandboxSetting({ mode: "x" }), { type: "set_sandbox_setting", edit: { mode: "x" } }],
      ] as const) {
        const p = call(session);
        await flush();
        const req = requests(type).slice(-1)[0]!;
        assertWire(req.payload, payload as Record<string, unknown>, type);
        respond(req.envelope.requestId, { dialog: { ok: 1 }, pending: true, unconfirmed: false });
        const result = (await p) as { dialog?: unknown; pending?: boolean; unconfirmed?: boolean };
        assert.deepEqual(result, { dialog: { ok: 1 }, pending: true, unconfirmed: false });
      }
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("designLoginCode:读内联 error 并抛出(此前被当成功)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-dlc");
    try {
      const p = session.designLoginCode("bad-code");
      await flush();
      respond(requests("design_login_code")[0]!.envelope.requestId, { error: "That is not an authorization code." });
      await assert.rejects(() => p, { message: "That is not an authorization code." });
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("exportConversation:text/defaultFilename 缺失 throw(ExportDialog failed 态依赖)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-exp");
    try {
      const p = session.exportConversation();
      await flush();
      respond(requests("export_conversation")[0]!.envelope.requestId, { error: "nothing to export" });
      await assert.rejects(() => p, { message: "nothing to export" });
      const p2 = session.exportConversation();
      await flush();
      respond(requests("export_conversation")[1]!.envelope.requestId, {});
      await assert.rejects(() => p2, { message: "No export was returned" });
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("submitFeedback:error → false + 不抛;feedbackId → true", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-fb");
    try {
      const p1 = session.submitFeedback("报告");
      await flush();
      respond(requests("submit_feedback")[0]!.envelope.requestId, { error: "boom" });
      assert.equal(await p1, false, "error → false(不抛,横幅由门面通知)");
      const p2 = session.submitFeedback("报告", { confirmSent: true });
      await flush();
      respond(requests("submit_feedback")[1]!.envelope.requestId, { feedbackId: "f1" });
      assert.equal(await p2, true);
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });
});

describe("审计修复自动验证:行为分支", () => {
  test("showLogin/closeLogin:本地信号翻转,零出站(原版无 show_login 类型)", () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, raw } = harness(stores);
    const before = requests("show_login").length + raw("show_login").length;
    stores.context.showLogin();
    assert.equal((stores.context.isAuthenticated as { value: boolean }).value, false);
    assert.equal((stores.context.canCloseLogin as { value: boolean }).value, true);
    stores.context.closeLogin();
    assert.equal((stores.context.isAuthenticated as { value: boolean }).value, true);
    assert.equal((stores.context.canCloseLogin as { value: boolean }).value, false);
    assert.equal(requests("show_login").length + raw("show_login").length, before, "零出站");
  });

  test("startNewConversationTab:openNewInTab 为真发出站并返回 true", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests } = harness(stores);
    (stores.context.config as unknown as { value: Record<string, unknown> }).value = { openNewInTab: true };
    assert.equal(stores.context.startNewConversationTab("hi", "s9"), true);
    const req = requests("new_conversation_tab").slice(-1)[0]!;
    assert.deepEqual(req.payload, { type: "new_conversation_tab", initialPrompt: "hi", sessionId: "s9" });
    (stores.context.config as unknown as { value: Record<string, unknown> }).value = {};
    assert.equal(stores.context.startNewConversationTab("hi"), false);
  });

  test("forkConversation:openNewInTab=false → openSession 激活新会话;true → 出站新标签", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    (stores.context.config as unknown as { value: Record<string, unknown> }).value = {};
    const p = stores.context.forkConversation("sess-src", "继续", "msg-9");
    await flush();
    const forkReqs = requests("fork_conversation");
    assert.equal(forkReqs.length, 1);
    assert.deepEqual(forkReqs[0]!.payload, { type: "fork_conversation", forkedFromSession: "sess-src", resumeSessionAt: "msg-9" });
    respond(forkReqs[0]!.envelope.requestId, { sessionId: "sess-new" });
    await flush();
    await p;
    const active = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as { sessionId: { value: string }; initialPrompt: { value: string } };
    assert.equal(active.sessionId.value, "sess-new", "侧栏激活 fork 出的会话");
    assert.equal(active.initialPrompt.value, "继续", "initialPrompt 注入");

    (stores.context.config as unknown as { value: Record<string, unknown> }).value = { openNewInTab: true };
    const r2 = stores.context.forkConversation("sess-src", "标签页");
    await flush();
    const fork2 = requests("fork_conversation").slice(-1)[0]!;
    respond(fork2.envelope.requestId, { sessionId: "sess-new2" });
    await r2;
    assert.ok(requests("new_conversation_tab").some((m) => (m as { payload?: { sessionId?: string } }).payload?.sessionId === "sess-new2"), "新标签出站");
  });

  test("rewindCode:无通道抛 No active session;有通道发 {userMessageId,dryRun}", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-rw");
    try {
      (session as unknown as { __setClaudeChannelId(v: string | undefined): void }).__setClaudeChannelId(undefined);
      await assert.rejects(() => session.rewindCode("u1"), { message: "No active session" });
      (session as unknown as { __setClaudeChannelId(v: string | undefined): void }).__setClaudeChannelId("test-ch");
      const p = session.rewindCode("u1", { dryRun: true });
      const req = requests("rewind_code")[0]!;
      assert.deepEqual(req.payload, { type: "rewind_code", userMessageId: "u1", dryRun: true });
      respond(req.envelope.requestId, { ok: 1 });
      assert.deepEqual(await p, { ok: 1 });
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("忙时 send:入队 heldPrompts 且 io_message 仍发出(CLI 缓冲;此前提前 return 丢消息)", async () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { raw } = harness(stores);
    const session = await withSession(stores, "sess-held");
    try {
      session.busy.value = true; // 原 turnRunningOrQueued 条件之一
      await session.send("排队消息", [], true, { kind: "human" });
      await flush();
      const held = (session.heldPrompts as { value: Array<{ message: { content: Array<{ content: { text?: string } }> } }> }).value;
      assert.equal(held.length, 1, "消息入 held 队列(UI 显示 queued)");
      const io = raw("io_message");
      assert.equal(io.length, 1, "io_message 仍出站(CLI 缓冲;修复前提前 return 零出站)");
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("connection.webviewFocused:request 信封 {type:'webview_focused'}(main.tsx focus 接线消费)", () => {
    installDefaultVsCodeHost();
  const stores = createStores();
    const { requests } = harness(stores);
    stores.connection.webviewFocused();
    const reqs = requests("webview_focused");
    assert.equal(reqs.length, 1);
    assert.deepEqual(reqs[0]!.payload, { type: "webview_focused" });
  });

  test("send 选区与打开文件上下文:无 selectedText 发送 <ide_opened_file>,有 selectedText 发送 <ide_selection> 且连续同选区去重", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    const { raw } = harness(stores);
    const session = await withSession(stores, "sess-sel");
    try {
      session.selection.value = { filePath: "/repo/ddos_protection.sh", selectedText: "" };
      await session.send("检查这个脚本", [], true, { kind: "human" });
      await flush();
      const io1 = raw("io_message");
      assert.equal(io1.length, 1);
      const msg1 = (io1[0] as { message: { message: { content: Array<{ type: string; text: string }> } } }).message.message;
      assert.ok(Array.isArray(msg1.content));
      assert.equal(
        msg1.content[0]!.text,
        "<ide_opened_file>The user opened the file /repo/ddos_protection.sh in the IDE. This may or may not be related to the current task.</ide_opened_file>",
      );
      assert.equal(msg1.content[1]!.text, "检查这个脚本");

      // 同文件未变 → 不重复附带
      await session.send("继续", [], true, { kind: "human" });
      await flush();
      const io2 = raw("io_message");
      const msg2 = (io2[1] as { message: { message: { content: unknown } } }).message.message;
      assert.equal(msg2.content, "继续");

      // 清空选区后再重新打开同一文件 → 必须重新附带 <ide_opened_file>
      session.selection.value = undefined;
      await session.send("现在呢", [], true, { kind: "human" });
      await flush();
      session.selection.value = { filePath: "/repo/ddos_protection.sh", selectedText: "" };
      await session.send("重新打开了", [], true, { kind: "human" });
      await flush();
      const ioReopen = raw("io_message");
      const msgReopen = (ioReopen[3] as { message: { message: { content: Array<{ type: string; text: string }> } } }).message.message;
      assert.ok(Array.isArray(msgReopen.content));
      assert.match(msgReopen.content[0]!.text, /^<ide_opened_file>The user opened the file \/repo\/ddos_protection\.sh/);

      // 新增行选区 → 发送 <ide_selection>
      session.selection.value = {
        filePath: "/repo/ddos_protection.sh",
        startLine: 10,
        endLine: 12,
        selectedText: "iptables -A INPUT -j DROP",
      };
      await session.send("看这几行", [], true, { kind: "human" });
      await flush();
      const io3 = raw("io_message");
      const msg3 = (io3[4] as { message: { message: { content: Array<{ type: string; text: string }> } } }).message.message;
      assert.ok(Array.isArray(msg3.content));
      assert.match(msg3.content[0]!.text, /^<ide_selection>The user selected the lines 10 to 12 from \/repo\/ddos_protection\.sh:/);
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });

  test("send 附件与 @terminal 展开 + selection_changed 遵循 dismissSelection 抑制", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    const { raw, requests, respond } = harness(stores);
    const session = await withSession(stores, "sess-att");
    try {
      // 1. 附件 {file, dataUrl} 正确转为 Anthropic image/document 块，而非裸 File 对象
      const b64Text = Buffer.from("hello world", "utf8").toString("base64");
      const b64Img = "iVBORw0KGgo=";
      const sendP = session.send(
        "看附件和 @terminal:zsh",
        [
          { file: { name: "note.txt", type: "text/plain" }, dataUrl: `data:text/plain;base64,${b64Text}` },
          { file: { name: "shot.png", type: "image/png" }, dataUrl: `data:image/png;base64,${b64Img}` },
        ],
        true,
        { kind: "human" },
      );
      await flush();
      const termReqs = requests("get_terminal_contents");
      assert.equal(termReqs.length, 1);
      assert.deepEqual(termReqs[0]!.payload, { type: "get_terminal_contents", terminalName: "zsh" });
      respond(termReqs[0]!.envelope.requestId, { content: "$ ls\nREADME.md" });
      await sendP;
      await flush();
      const io = raw("io_message");
      assert.equal(io.length, 1);
      const blocks = (io[0] as { message: { message: { content: Array<Record<string, unknown>> } } }).message.message.content;
      assert.equal(blocks[0]!.type, "document");
      assert.deepEqual(blocks[0]!.source, { type: "text", media_type: "text/plain", data: "hello world" });
      assert.equal(blocks[1]!.type, "image");
      assert.deepEqual(blocks[1]!.source, { type: "base64", media_type: "image/png", data: b64Img });
      assert.equal(blocks[2]!.text, '<terminal name="zsh">\n$ ls\nREADME.md\n</terminal>');

      // 2. selection_changed 走 applySelectionUpdate，dismissSelection 后同文件不复活、切文件才更新
      const JMessageEvent = (window as unknown as {
        MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
      }).MessageEvent;
      window.dispatchEvent(
        new JMessageEvent("message", {
          data: { type: "from-extension", message: { type: "request", requestId: "rv-1", request: { type: "selection_changed", selection: { filePath: "/repo/a.ts", selectedText: "" } } } },
        }),
      );
      await flush();
      assert.deepEqual(session.selection.value, { filePath: "/repo/a.ts", selectedText: "" });
      (session.dismissSelection as () => void)();
      assert.equal(session.selection.value, undefined);
      window.dispatchEvent(
        new JMessageEvent("message", {
          data: { type: "from-extension", message: { type: "request", requestId: "rv-2", request: { type: "selection_changed", selection: { filePath: "/repo/a.ts", selectedText: "" } } } },
        }),
      );
      await flush();
      assert.equal(session.selection.value, undefined, "dismissSelection 后同文件 selection_changed 不可复活");
      window.dispatchEvent(
        new JMessageEvent("message", {
          data: { type: "from-extension", message: { type: "request", requestId: "rv-3", request: { type: "selection_changed", selection: { filePath: "/repo/b.ts", selectedText: "" } } } },
        }),
      );
      await flush();
      assert.deepEqual(session.selection.value, { filePath: "/repo/b.ts", selectedText: "" }, "切换新文件应更新选区");
    } finally {
      (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });
});
