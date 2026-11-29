/**
 * audit2-proto.test —— 协议引导序列（boot wire sequence）1:1 钉死 + 侧栏门面四方法。
 *
 * 权威序列：真 Chrome 插桩 harness-proto.html(?bundle=orig&norun=1&seed=1，seed 空态)
 * 实测原版 15 条出站（2026-11-21 探针，OB=15）：
 *   init → webview_focused → get_claude_state → get_current_selection → get_asset_uris
 *   → list_sessions_request → get_session_groups → get_collapsed_panel_sections
 *   → get_session_list_filter → get_session_groups(2) → get_collapsed_panel_sections(2)
 *   → get_session_list_filter(2) → engine_ui_state|ch → launch_claude|ch → get_applied_settings|ch
 *
 * 原版触发者（pretty.js 锚点 + 插桩实证）：
 *   init                    uAe ctor requestInit @179153（构造即发）
 *   webview_focused         cBn boot @310841-310845（main.tsx 装配，测试不跑 main → 序列断言不含）
 *   get_claude_state        requestInit 尾 @179166 getClaudeState()（init 响应后 fire，不 await）
 *   get_current_selection   cBn a.opened.then @310834-310837（getCurrentSelection）
 *   get_asset_uris          同上 @310838-310840（getAssetUris）
 *   list_sessions_request   Jfe ctor activeConnection 效应 @200123-200134（"connection"；
 *                           panel_boot/侧栏挂载的并发调用被 listSessionsPromise 单飞守卫
 *                           @200480-200494 挡为同飞）
 *   三查询 ×2               同效应 boot 期同步双跑（插桩 TAGARR 实证：comms.open 在效应
 *                           首跑内被门面 getConnection 重入 → close/reopen 两次写 → 效应
 *                           再跑一轮；三查询无守卫各 ×2，listSessions 被单飞挡为 1 条）
 *   engine_ui_state|ch      Ufe ctor 效应 @193710-193746：channelId 置位 + served===undefined
 *                           → askWhetherServed @194209 → host.request（claudeChannelId setter
 *                           @194792-194795 信号写入批末同步冲刷 → 先于 launch_claude 出站）
 *   launch_claude|ch        activeSession 效应 @200172-200186 → preloadConnection @195756
 *                           → getConnection().then(launchClaude)（launchClaude 幂等 @196377）
 *   get_applied_settings|ch system/status+connectSnapshot 帧 → rereadAppliedSettings
 *                           @198483-198486 → queueSettingsApply(getAppliedSettings(ch))
 *                           @197814-197843（harness-proto 在 launch 后回放的真实帧 @fixture#14）
 *
 * 修复对照（还原树此前实测 14 条）：launch 抢跑位 1 + 二次位 8；engine_ui_state ×3；
 * get_current_selection / get_collapsed_panel_sections / get_session_list_filter 零发；
 * applied_settings 零发；三查询各 ×1。
 *
 * ⑤侧栏门面四方法（同文件钉死，原体锚点）：
 *   setSessionUnread @200565-200570 / unarchiveSessions @200726-200757
 *   (writeArchivedFlags @200758-200784) / updateSessionSectionCollapseState @200649-200676
 *   / noteRemoteTabShown @201013-201019（reloadRemoteSessionsInView → listRemoteSessions
 *   background @201021-201034）。SessionListPanel 消费面 F/V/z/@309905。
 *
 * 契约参照 audit-fixes.test.ts（真实 createStores + 出站捕获 + jsdom 自带 MessageEvent
 * 回注）。运行（单文件）：esbuild --bundle 本文件 --platform=node --format=cjs
 *   --external:jsdom --outfile=<仓库根>/audit2-proto.test.cjs 后 node --test。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import { createStores, StoreSignal } from "../store";

type Stores = ReturnType<typeof createStores>;

const flush = () => new Promise((r) => setTimeout(r, 0));

type OutboundMessage = Record<string, any>;

/** 引导序列 mock 宿主：init 全形状应答 + 其余 {} + engine_ui_state 可用:false
 *  + engine_surface_state 反向推送（原 harness-proto.html 同法，③的再问诱因）
 *  + launch_claude 后回放 system/status+connectSnapshot 帧（applied_settings 触发）。
 *  必须先于 createStores() 装配（init 于 PanelConnection 构造期出站）。 */
function installBootHost(): {
  stores: Stores;
  outbound: OutboundMessage[];
  wireTypes: () => string[];
} {
  const outbound: OutboundMessage[] = [];
  // 入站直投所属连接（enqueueFromHost——audit2-sidebar installMockHost 同法）：
  // 经 window 广播会打到进程内全部历史 connection（每条响应 × ~150 陈旧连接的
  // "No handler" console.warn）→ 测试套 stdout 破 spawnSync 1MB maxBuffer → 门禁
  // 假红（2026-11-21）。窗口监听同时是 watchdog 复位面——直投后 watchdog 15s
  // 探针定时器在用例尾部自然过期（仅末尾一次性 +15s 退出延迟，门禁预算内）。
  let route: ((message: Record<string, unknown>) => void) | undefined;
  const push = (message: Record<string, unknown>): void => {
    if (route !== undefined) route(message);
    else
      window.dispatchEvent(
        new ((window as unknown as {
          MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
        }).MessageEvent)("message", { data: { type: "from-extension", message } }),
      );
  };
  (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
    postMessage: (raw: unknown) => {
      const msg = raw as Record<string, any>;
      outbound.push(msg);
      if (msg.type === "request") {
        const requestType = msg.request?.type as string;
        setTimeout(() => {
          if (requestType === "init") {
            push({
              type: "response",
              requestId: msg.requestId,
              response: {
                state: {
                  defaultCwd: "/tmp/boot-proj",
                  authStatus: { authenticated: true, authMethod: "apikey" },
                  spellcheckEnabled: true,
                },
              },
            });
          } else if (requestType === "get_claude_state") {
            push({ type: "response", requestId: msg.requestId, response: { cached: false, stored: false, config: { models: [] } } });
          } else if (requestType === "engine_ui_state") {
            push({ type: "response", requestId: msg.requestId, response: { available: false } });
            // 反向推送：宿主按通道通告引擎面不可用（③的再问诱因；原 harness 同法）
            if (msg.channelId !== undefined) {
              push({
                type: "request",
                requestId: `es-${msg.channelId}`,
                channelId: msg.channelId,
                request: { type: "engine_surface_state", available: false },
              });
            }
          } else {
            push({ type: "response", requestId: msg.requestId, response: {} });
          }
        }, 0);
      } else if (msg.type === "launch_claude") {
        // launch 后宿主回放的 status+connectSnapshot 帧（fixture real-host-capture#14 同形状）
        setTimeout(() => {
          push({
            type: "io_message",
            channelId: msg.channelId,
            message: { type: "system", subtype: "status", permissionMode: "auto", connectSnapshot: true },
            done: false,
          });
        }, 0);
      }
    },
    getState: () => ({}),
    setState: (s: unknown) => s,
  });
  const stores = createStores();
  route = (message: Record<string, unknown>) =>
    (stores.connection as unknown as { enqueueFromHost(m: Record<string, unknown>): void }).enqueueFromHost(message);
  // webview→host 的 response 回执（反向请求应答）属预期差异（任务口径：response 类
  // 与 webview_css_health 除外），序列断言过滤。
  const wireTypes = (): string[] =>
    outbound
      .map((m) => (m.type === "request" ? (m.request?.type as string) : (m.type as string)))
      .filter((t) => t !== "response");
  return { stores, outbound, wireTypes };
}

/** 引擎面释放（ENGINE_IDLE_TIMEOUT 20s 滞留 node --test 防护；audit2-sidebar 同法） */
function disposeEngines(stores: Stores): void {
  const rows = [
    ...((stores.sessions.sessions as unknown as { peek(): unknown[] }).peek() ?? []),
    (stores.sessions.activeSession as unknown as { peek(): unknown }).peek(),
  ];
  for (const row of rows) {
    const surface = (row as { engineSurface?: { dispose(): void } } | null)?.engineSurface;
    surface?.dispose();
  }
}

describe("audit2 协议引导序列（seed 空态出站 1:1）", () => {
  test("引导出站序列类型+相对顺序与原版一致", async () => {
    const { stores, wireTypes } = installBootHost();
    try {
      await flush();
      await flush();
      await flush();
      // 原版实测 15 条；webview_focused 由 main.tsx boot 装配发出（测试不跑 main.tsx）
      // → 本断言含其余 14 条，顺序 1:1。
      assert.deepEqual(wireTypes(), [
        "init",
        "get_claude_state",
        "get_current_selection",
        "get_asset_uris",
        "list_sessions_request",
        "get_session_groups",
        "get_collapsed_panel_sections",
        "get_session_list_filter",
        "get_session_groups",
        "get_collapsed_panel_sections",
        "get_session_list_filter",
        "engine_ui_state",
        "launch_claude",
        "get_applied_settings",
      ]);
    } finally {
      disposeEngines(stores);
    }
  });

  test("launch_claude 单发且在全部引导查询之后（②双发+抢跑消除）", async () => {
    const { stores, outbound, wireTypes } = installBootHost();
    try {
      await flush();
      await flush();
      await flush();
      const types = wireTypes();
      const launches = types.filter((t) => t === "launch_claude");
      assert.equal(launches.length, 1, `launch_claude 恰一次（实测 ${launches.length}）`);
      const launchIdx = types.indexOf("launch_claude");
      for (const mustPrecede of [
        "get_claude_state",
        "get_current_selection",
        "get_asset_uris",
        "list_sessions_request",
        "get_session_groups",
        "get_collapsed_panel_sections",
        "get_session_list_filter",
        "engine_ui_state",
      ]) {
        const idx = types.indexOf(mustPrecede);
        assert.ok(idx >= 0 && idx < launchIdx, `${mustPrecede} 必须先于 launch_claude`);
      }
      // 单通道：launch 的 channelId 上只建一条流（双 channel = 双 io_message 流副作用）
      const launch = outbound.find((m) => m.type === "launch_claude");
      assert.ok(launch !== undefined, "launch_claude 已出站");
      const channelIds = outbound
        .filter((m) => m.channelId !== undefined)
        .map((m) => m.channelId as string);
      assert.ok(
        channelIds.every((id) => id === launch.channelId),
        "全部通道级出站共用同一条 channel",
      );
    } finally {
      disposeEngines(stores);
    }
  });

  test("engine_ui_state 恰一次（③三发→一发；engine_surface_state 推送不再触发再问）", async () => {
    const { stores, wireTypes } = installBootHost();
    try {
      await flush();
      await flush();
      await flush();
      // engine_surface_state 反向推送已在 mock 宿主内随 engine_ui_state 应答注入
      const count = wireTypes().filter((t) => t === "engine_ui_state").length;
      assert.equal(count, 1, `engine_ui_state 恰一次（实测 ${count}）`);
    } finally {
      disposeEngines(stores);
    }
  });

  test("get_applied_settings 恰一次且带 launch 通道信封", async () => {
    const { stores, outbound } = installBootHost();
    try {
      await flush();
      await flush();
      await flush();
      const applied = outbound.filter(
        (m) => m.type === "request" && m.request?.type === "get_applied_settings",
      );
      assert.equal(applied.length, 1, "get_applied_settings 恰一次");
      const launch = outbound.find((m) => m.type === "launch_claude");
      assert.ok(launch !== undefined, "launch_claude 已出站");
      assert.equal(applied[0].channelId, launch.channelId, "通道信封 = launch channelId");
    } finally {
      disposeEngines(stores);
    }
  });

  test("listSessions 并发单飞（原 @200480-200494 listSessionsPromise 守卫）", async () => {
    const { stores, outbound } = installBootHost();
    try {
      await flush();
      await flush();
      const before = outbound.filter(
        (m) => m.type === "request" && m.request?.type === "list_sessions_request",
      ).length;
      // boot 已发一条（"connection"）；并发两条并发调用 → 只应新增一条 wire
      void (stores.sessions as any).listSessions("manual-a");
      void (stores.sessions as any).listSessions("manual-b");
      await flush();
      const after = outbound.filter(
        (m) => m.type === "request" && m.request?.type === "list_sessions_request",
      ).length;
      assert.equal(after - before, 1, `并发 listSessions 只发一条 wire（实测 +${after - before}）`);
    } finally {
      disposeEngines(stores);
    }
  });
});

describe("audit2 spellcheckEnabled getter（原体 @269944-269947）", () => {
  test("Ese()===null → 恒 false（config.spellcheckEnabled=true 也不打开）", async () => {
    const { stores, outbound } = installBootHost();
    try {
      await flush();
      await flush();
      assert.equal((stores.context as any).spellcheckEnabled, false);
      // init state 已携带 spellcheckEnabled:true（mock 宿主）——getter 前半 Ese()===null
      // 直接短路 false，不读 config（原 z9n 全 bundle 仅声明处 null 赋值 @5244598）
      const initState = (outbound.find((m) => m.type === "request" && m.request?.type === "init") as any) !== undefined;
      assert.ok(initState);
    } finally {
      disposeEngines(stores);
    }
  });
});

/* ════════════════════════════════════════════════════════════════════
 * ⑤ 侧栏门面四方法 wire 钉死（setSessionUnread / unarchiveSessions /
 *    updateSessionSectionCollapseState / noteRemoteTabShown）
 * ════════════════════════════════════════════════════════════════════ */

/** 门面四方法测试宿主（audit-fixes harness 同法：请求手动回放） */
function facadeHarness(): {
  stores: Stores;
  outbound: OutboundMessage[];
  requests: (type: string) => Array<{ envelope: OutboundMessage; payload: Record<string, any> }>;
  respond: (requestId: unknown, response: unknown) => void;
} {
  const stores = createStores();
  const outbound: OutboundMessage[] = [];
  (stores.connection as unknown as { api: { postMessage: (m: unknown) => void } }).api = {
    postMessage: (m: unknown) => outbound.push(m as OutboundMessage),
  };
  // 入站直投所属连接（同 installBootHost——防跨测试 No-handler 洪泛破 maxBuffer）
  const respond = (requestId: unknown, response: unknown): void => {
    (stores.connection as unknown as { enqueueFromHost(m: Record<string, unknown>): void }).enqueueFromHost({
      type: "response",
      requestId,
      response,
    });
  };
  const requests = (type: string) =>
    outbound
      .filter((m) => m.type === "request" && m.request?.type === type)
      .map((m) => ({ envelope: m, payload: m.request as Record<string, any> }));
  return { stores, outbound, requests, respond };
}

describe("audit2 侧栏门面四方法（⑤）", () => {
  test("setSessionUnread → set_session_unread(sessionKey/unread) @200565-200570 + wire @179843", async () => {
    const { stores, requests, respond } = facadeHarness();
    void (stores.sessions as any).setSessionUnread("sess-1", true);
    await flush();
    const reqs = requests("set_session_unread");
    assert.equal(reqs.length, 1);
    assert.equal(JSON.stringify(reqs[0].payload), JSON.stringify({ type: "set_session_unread", sessionKey: "sess-1", unread: true }));
    respond(reqs[0].envelope.requestId, {});
    await flush();
  });

  test("unarchiveSessions → unarchive_sessions(sessionIds) + 乐观归档旗标回滚 + 组剪枝 + 尾拉 @200726-200784", async () => {
    const { stores, requests, respond } = facadeHarness();
    const sessions = stores.sessions as any;
    const rowA = { sessionId: new StoreSignal<string>("id-a"), archived: new StoreSignal<boolean>(true) };
    const rowB = { sessionId: new StoreSignal<string>("id-b"), archived: new StoreSignal<boolean>(true) };
    sessions.sessionGroups.value = [
      { id: "g1", name: "G", collapsed: false, sessionIds: ["id-a", "id-b", "id-c"] },
    ];
    const p = sessions.unarchiveSessions([rowA, rowB]);
    await flush();
    // 乐观：archived 旗标落 false + 组剪枝（hN @185829 只滤命中 id）
    assert.equal(rowA.archived.value, false);
    assert.equal(rowB.archived.value, false);
    assert.deepEqual(sessions.sessionGroups.value, [
      { id: "g1", name: "G", collapsed: false, sessionIds: ["id-c"] },
    ]);
    const reqs = requests("unarchive_sessions");
    assert.equal(reqs.length, 1);
    assert.equal(
      JSON.stringify(reqs[0].payload),
      JSON.stringify({ type: "unarchive_sessions", sessionIds: ["id-a", "id-b"] }),
    );
    respond(reqs[0].envelope.requestId, {});
    await p;
    await flush();
    // 尾拉（restoreArchivedSessions finally 后 listSessionGroups @200756）
    assert.ok(requests("get_session_groups").length >= 1, "尾拉 get_session_groups");
  });

  test("unarchiveSessions 失败回滚 archived 旗标 @200775-200782", async () => {
    const { stores, requests, respond } = facadeHarness();
    const sessions = stores.sessions as any;
    const rowA = { sessionId: new StoreSignal<string>("id-a"), archived: new StoreSignal<boolean>(true) };
    const p = sessions.unarchiveSessions([rowA]);
    await flush();
    const reqs = requests("unarchive_sessions");
    respond(reqs[0].envelope.requestId, { type: "error", error: "boom" });
    await p.catch(() => {});
    await flush();
    assert.equal(rowA.archived.value, true, "失败 → archived 回滚 true");
  });

  test("updateSessionSectionCollapseState → 布尔归一 patch wire @200649-200676 + wire @179824", async () => {
    const { stores, requests, respond } = facadeHarness();
    const sessions = stores.sessions as any;
    // 非布尔字段丢弃（RHe @185750）
    void sessions.updateSessionSectionCollapseState({ ungroupedCollapsed: true, archivedCollapsed: "x" });
    await flush();
    const reqs = requests("update_session_section_collapse_state");
    assert.equal(reqs.length, 1);
    assert.equal(
      JSON.stringify(reqs[0].payload),
      JSON.stringify({ type: "update_session_section_collapse_state", patch: { ungroupedCollapsed: true } }),
    );
    assert.deepEqual(sessions.sessionSectionCollapseState.value, { ungroupedCollapsed: true });
    respond(reqs[0].envelope.requestId, {});
    await flush();
    // 空补丁零出站（@200651 Object.keys(t).length===0 return）
    const before = requests("update_session_section_collapse_state").length;
    void sessions.updateSessionSectionCollapseState({ ungroupedCollapsed: "nope" });
    await flush();
    assert.equal(requests("update_session_section_collapse_state").length, before, "空补丁不出站");
  });

  test("updateSessionSectionCollapseState 写在途时组读跳读、写毕尾拉（竞控 @200513-200519/@200669-200675）", async () => {
    const { stores, requests, respond } = facadeHarness();
    const sessions = stores.sessions as any;
    // 先让组读落一个归一值
    void sessions.listSessionGroups();
    await flush();
    const groupReqs = requests("get_session_groups");
    respond(groupReqs[groupReqs.length - 1].envelope.requestId, {
      groups: [],
      sectionCollapseState: { ungroupedCollapsed: false },
    });
    await flush();
    // THe 归一补缺省键（Ok @185741：archivedCollapsed 缺省 true）
    assert.deepEqual(sessions.sessionSectionCollapseState.value, { ungroupedCollapsed: false, archivedCollapsed: true });
    // 写在途：本地合并 + wire 出站
    const writePromise = sessions.updateSessionSectionCollapseState({ ungroupedCollapsed: true });
    await flush();
    const writeReqs = requests("update_session_section_collapse_state");
    assert.equal(writeReqs.length, 1);
    // 写在途时的组读：出站但被跳（sessionSectionReadSkipped）——不采纳回包
    const groupsBefore = requests("get_session_groups").length;
    void sessions.listSessionGroups();
    await flush();
    const skippedReqs = requests("get_session_groups");
    assert.ok(skippedReqs.length > groupsBefore, "写在途时组读仍出站");
    respond(skippedReqs[skippedReqs.length - 1].envelope.requestId, {
      groups: [],
      sectionCollapseState: { ungroupedCollapsed: false },
    });
    await flush();
    // 读在途被跳 → 本读不采纳（保持写入合并值 {true, true}）
    assert.deepEqual(sessions.sessionSectionCollapseState.value, { ungroupedCollapsed: true, archivedCollapsed: true });
    // 写失败收尾 → 复位读被跳标记 → 尾拉组（@200669-200675）
    respond(writeReqs[0].envelope.requestId, { type: "error", error: "boom" });
    await writePromise.catch(() => {});
    await flush();
    const tailReqs = requests("get_session_groups");
    assert.ok(tailReqs.length > skippedReqs.length, "写失败 → 尾拉 get_session_groups");
    respond(tailReqs[tailReqs.length - 1].envelope.requestId, {
      groups: [],
      sectionCollapseState: { ungroupedCollapsed: true },
    });
    await flush();
    assert.deepEqual(sessions.sessionSectionCollapseState.value, { ungroupedCollapsed: true, archivedCollapsed: true });
  });

  test("noteRemoteTabShown(true) → 后台 list_remote_sessions(background) @201013-201034 + wire @179647", async () => {
    const { stores, requests, respond } = facadeHarness();
    const sessions = stores.sessions as any;
    sessions.noteRemoteTabShown(false);
    await flush();
    assert.equal(requests("list_remote_sessions").length, 0, "false 只落标记不拉取");
    sessions.noteRemoteTabShown(true);
    await flush();
    const reqs = requests("list_remote_sessions");
    assert.equal(reqs.length, 1);
    assert.equal(JSON.stringify(reqs[0].payload), JSON.stringify({ type: "list_remote_sessions", background: true }));
    respond(reqs[0].envelope.requestId, { sessions: [] });
    await flush();
    // 后台单飞：在飞期间重复触发并入在飞读（listRemoteSessions @201021-201028）
    const before2 = requests("list_remote_sessions").length;
    sessions.noteRemoteTabShown(true);
    void sessions.listRemoteSessions({ background: true });
    await flush();
    const again = requests("list_remote_sessions");
    respond(again[again.length - 1].envelope.requestId, { sessions: [] });
    await flush();
    assert.equal(again.length - before2, 1, "在飞期间后台重触发并入在飞读（+1 而非 +2）");
  });
});
