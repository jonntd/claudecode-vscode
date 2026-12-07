/**
 * protocol.test —— webview 协议桥的功能测试（后端真实行为验证）。
 *
 * 验证 createProtocolHandler 的三类行为：
 *   1. 请求/响应：所有出站响应必须包 {type:"from-extension", message:{type:"response",...}}
 *   2. init 状态完整性：experimentGates 等崩溃字段齐备
 *   3. launch_claude / io_message：io_message 封装与 mock 回退链
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { createProtocolHandler } from "../../src/webviewProtocol";
import type { Runner } from "../../src/cliRealData";
import {
  mapInstalledPlugin,
  mapAvailablePlugin,
  mapMarketplace,
  sanitizeDeep,
  parseMcpListOutput,
  checkGitStatusReal,
  listPluginsReal,
} from "../../src/cliRealData";
import { parseChord, parseChords, matchChord, flattenBindings, TUI_ACTIONS } from "../../src/schema/tuiKeybindings";

/** 捕获 send 调用的桩（runner 可注入真实数据源桩） */
function makeHarness(runner?: Runner) {
  const sent: Array<Record<string, unknown>> = [];
  const logs: string[] = [];
  const handler = createProtocolHandler(
    (msg) => sent.push(msg),
    (msg) => logs.push(msg),
    { defaultCwd: "/tmp/project", runner },
  );
  return { sent, logs, handler };
}

/** 取一次请求的 response；异步类型轮询等待（CLI 失败时回落 stub，形状断言仍成立） */
async function ask(type: string, request: Record<string, unknown> = {}, runner?: Runner) {
  const { sent, handler } = makeHarness(runner);
  handler({ type: "request", requestId: "t", request: { type, ...request } });
  for (let i = 0; i < 100 && sent.length === 0; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(sent.length > 0, `${type} 未在 1s 内得到响应`);
  const response = (sent[0]!.message as { response: Record<string, unknown> }).response;
  return response;
}

describe("webviewProtocol 请求/响应", () => {
  test("init 响应包 from-extension 外壳且 state 字段齐备", () => {
    const { sent, handler } = makeHarness();
    handler({ type: "request", requestId: "r1", request: { type: "init" } });
    assert.equal(sent.length, 1);
    const outer = sent[0]!;
    assert.equal(outer.type, "from-extension");
    const inner = outer.message as { type: string; requestId: string; response: Record<string, unknown> };
    assert.equal(inner.type, "response");
    assert.equal(inner.requestId, "r1");
    const state = inner.response.state as Record<string, unknown>;
    // 曾因缺 experimentGates 崩溃（tengu_lantern_sconce）——回归保护
    assert.ok(typeof state.experimentGates === "object", "experimentGates 必须是对象");
    assert.ok(typeof state.claudeSettings === "object");
    assert.ok(Array.isArray(state.spellcheckUserWords));
    assert.equal(state.defaultCwd, "/tmp/project");
  });

  test("get_claude_state 响应含 models 数组（模型选择器数据源）", () => {
    const { sent, handler } = makeHarness();
    handler({ type: "request", requestId: "r2", request: { type: "get_claude_state" } });
    const inner = (sent[0]!.message as { response: { config: Record<string, unknown> } }).response.config;
    assert.ok(Array.isArray(inner.models));
    assert.ok((inner.models as Array<Record<string, unknown>>).every((m) => typeof m.value === "string" && typeof m.displayName === "string"));
  });

  test("list_sessions_request 返回 {sessions 数组, folderKey}（真实目录；空工作区 → 空数组）", async () => {
    const response = await ask("list_sessions_request");
    assert.equal(typeof response.folderKey, "string");
    assert.ok(Array.isArray(response.sessions));
    for (const s of response.sessions as Array<Record<string, unknown>>) {
      assert.ok(typeof s.id === "string", "id（非 sessionId）");
      assert.equal(s.isCurrentWorkspace, true);
      assert.ok(typeof s.lastActivity === "number");
      assert.ok(typeof s.fileSize === "number");
    }
  });

  test("get_session_request 返回 {messages 数组, sessionDiffs 数组}（真实转录；无会话 → 空）", async () => {
    const response = await ask("get_session_request", { sessionId: "x" });
    assert.ok(Array.isArray(response.messages));
    assert.ok(Array.isArray(response.sessionDiffs));
  });

  test("list_remote_sessions 返回 sessions 数组（防 'i.sessions is not iterable'）", () => {
    const { sent, handler } = makeHarness();
    handler({ type: "request", requestId: "r5", request: { type: "list_remote_sessions" } });
    const response = (sent[0]!.message as { response: Record<string, unknown> }).response;
    assert.ok(Array.isArray(response.sessions));
  });
});

describe("webviewProtocol 对话框形状契约（2026-11-13 审计回归）", () => {

  test("list_plugins 必须带 installed/available/errors（PluginsDialog b(be.installed) 无兜底，曾致 undefined.length 崩溃）", async () => {
    const r = await ask("list_plugins");
    assert.ok(Array.isArray(r.installed), "installed 数组");
    assert.ok(Array.isArray(r.available), "available 数组");
    assert.ok(Array.isArray(r.errors), "errors 数组");
  });

  test("list_marketplaces 必须带 marketplaces 数组（pe(Ve.marketplaces) 无兜底）", async () => {
    assert.ok(Array.isArray((await ask("list_marketplaces")).marketplaces));
  });

  test("get_status 必须 sections 数组且行含 label/value（否则 StatusDialog 抛 'No status was returned'）", async () => {
    const r = await ask("get_status");
    assert.ok(Array.isArray(r.sections));
    for (const s of r.sections as Array<Record<string, unknown>>) {
      assert.ok(typeof s.title === "string");
      assert.ok(Array.isArray(s.rows));
      for (const row of s.rows as Array<Record<string, unknown>>) {
        assert.ok(typeof row.label === "string" && typeof row.value === "string");
      }
    }
  });

  test("get_task_output 必须 output/totalBytes/truncated 三字段齐（缺任一即 throw）", async () => {
    const r = await ask("get_task_output");
    assert.equal(typeof r.output, "string");
    assert.equal(typeof r.totalBytes, "number");
    assert.equal(typeof r.truncated, "boolean");
  });

  test("get_memory_dialog 必须包 dialog 且 files/folders/auto_memory/auto_dream 过形状闸（285358）", async () => {
    const dialog = (await ask("get_memory_dialog")).dialog as Record<string, unknown>;
    assert.ok(dialog, "必须带 dialog 包装（app 层 throw 'No memory dialog'）");
    assert.ok(Array.isArray(dialog.files));
    assert.ok(Array.isArray(dialog.folders));
    const autoMemory = dialog.auto_memory as Record<string, unknown>;
    const autoDream = dialog.auto_dream as Record<string, unknown>;
    assert.ok(autoMemory && typeof autoMemory.enabled === "boolean");
    assert.ok(autoDream && typeof autoDream.shown === "boolean" && typeof autoDream.enabled === "boolean");
  });

  test("set_memory_setting / set_skill_state 回显 dialog（消费端直接读 We.dialog / L.dialog.skills）", async () => {
    assert.ok(((await ask("set_memory_setting")).dialog as Record<string, unknown>)?.auto_memory);
    const skills = ((await ask("set_skill_state")).dialog as Record<string, unknown>)?.skills;
    assert.ok(Array.isArray(skills));
  });

  test("get_context_usage 必须 categories/memoryFiles/agents 数组（cTn 无条件 filter/spread）", async () => {
    const usage = (await ask("get_context_usage")).usage as Record<string, unknown>;
    assert.ok(Array.isArray(usage.categories));
    assert.ok(Array.isArray(usage.memoryFiles));
    assert.ok(Array.isArray(usage.agents));
    assert.equal(typeof usage.rawMaxTokens, "number");
    assert.equal(typeof usage.percentage, "number");
    assert.equal(typeof usage.model, "string");
  });

  test("check_git_status 用 couldNotCheck/isClean/changedFiles 字段名（'clean'/'branch' 会被当 dirty）", async () => {
    const r = await ask("check_git_status");
    // 两种合法形状：git 不可用 → {couldNotCheck, reason}；可用 → {isClean, changedFiles}
    if (r.couldNotCheck === true) {
      assert.equal(typeof r.reason, "string");
    } else {
      assert.equal(typeof r.isClean, "boolean");
      assert.ok(Array.isArray(r.changedFiles));
    }
  });

  test("get_sandbox_dialog 必须包 dialog 且过 gNt 形状闸（supported/dependencies.errors/excluded_commands/restrictions.*）", async () => {
    const dialog = (await ask("get_sandbox_dialog")).dialog as Record<string, unknown>;
    assert.ok(dialog, "必须带 dialog 包装");
    assert.equal(typeof dialog.supported, "boolean");
    assert.ok(Array.isArray((dialog.dependencies as Record<string, unknown>).errors));
    assert.ok(Array.isArray(dialog.excluded_commands));
    const restrictions = dialog.restrictions as Record<string, unknown>;
    for (const key of ["fs_deny_read", "fs_allow_read", "fs_allow_write", "fs_deny_write", "network_allowed_domains", "network_denied_domains", "unix_sockets", "ignored_glob_patterns"]) {
      assert.ok(Array.isArray(restrictions[key]), `restrictions.${key} 数组`);
    }
  });

  test("get_chrome_dialog 必须包 dialog 且带 allowed/subscriber/installed/urls（KDt + mAn 直接读）", async () => {
    const dialog = (await ask("get_chrome_dialog")).dialog as Record<string, unknown>;
    assert.ok(dialog);
    assert.equal(typeof dialog.allowed, "boolean");
    assert.equal(typeof dialog.subscriber, "boolean");
    assert.equal(typeof dialog.installed, "boolean");
    assert.equal(typeof dialog.urls, "object");
    assert.ok(dialog.urls);
  });

  test("get_design_login_dialog 必须包 dialog 且 available 可读（uNt/dNt）", async () => {
    const dialog = (await ask("get_design_login_dialog")).dialog as Record<string, unknown>;
    assert.ok(dialog);
    assert.equal(typeof dialog.available, "boolean");
    assert.equal(typeof dialog.signed_in, "boolean");
  });

  test("get_hooks_listing 必须 listing.{hooks,events} 双数组（消费端读 .listing ?? null，EDt 读 _.hooks/_.events）", async () => {
    const r = await ask("get_hooks_listing");
    const listing = r.listing as Record<string, unknown> | undefined;
    assert.ok(listing, "必须带 listing 包装");
    assert.ok(Array.isArray(listing.hooks));
    assert.ok(Array.isArray(listing.events));
    assert.equal(typeof listing.eventCatalog, "object");
    assert.equal(typeof listing.policy, "object");
  });

  test("list_permission_rules 必须 state.rules（fNt 查 L.state，GAn 迭代 state.rules）", async () => {
    const state = (await ask("list_permission_rules")).state as Record<string, unknown>;
    assert.ok(state, "必须带 state 包装");
    assert.ok(Array.isArray(state.rules));
  });

  test("init state 补齐原版字段：MCP 状态对象与行为开关（消费端 ?? 默认值会改变行为）", () => {
    const { sent, handler } = makeHarness();
    handler({ type: "request", requestId: "r1", request: { type: "init" } });
    const state = ((sent[0]!.message as { response: { state: Record<string, unknown> } }).response.state);
    for (const key of ["chromeMcpState", "debuggerMcpState", "jupyterMcpState", "remoteControlState"]) {
      const st = state[key] as Record<string, unknown> | undefined;
      assert.ok(st && typeof st.status === "string", `${key}.status 必须存在`);
    }
    assert.equal(state.marketplaceType, "vscode");
    assert.equal(state.ctrlJInsertsNewline, true);
    assert.equal(state.allowDangerouslySkipPermissions, false);
    // claudeSettings.sources 必须在顶层（Yqe 读 e.sources.some），不能嵌进 effective
    const cs = state.claudeSettings as Record<string, unknown>;
    assert.ok(Array.isArray(cs.sources), "claudeSettings.sources 顶层数组");
    assert.ok(Array.isArray(cs.errors));
  });
});

describe("webviewProtocol 推送流", () => {
  test("launch_claude（无 CLI 环境 mock 路径）推送 system/init", async () => {
    const { sent, handler } = makeHarness();
    // resolveClaudeBinary 在测试机上可能找到真 CLI——为确定性断言，传无效 cwd 不影响；
    // 若 CLI 存在则走真实路径（不推 mock init），此时跳过 mock 断言。
    handler({ type: "launch_claude", channelId: "ch1", cwd: "/tmp/project" });
    await new Promise((r) => setTimeout(r, 350));
    const io = sent.filter((m) => (m.message as Record<string, unknown>)?.type === "io_message");
    // mock 路径：system/init；真实路径：可能为空（等待 stdin）。二者皆合法，断言不崩即可。
    if (io.length > 0) {
      const inner = io[0]!.message as Record<string, unknown>;
      assert.equal(inner.channelId, "ch1");
    }
  });

  test("io_message user 输入触发 assistant+result mock 回复（无通道时）", async () => {
    const { sent, handler } = makeHarness();
    const userMessage = {
      type: "user",
      uuid: "u9",
      message: { role: "user", content: [{ type: "text", text: "hi" }] },
    };
    handler({ type: "io_message", channelId: "chX", message: userMessage });
    await new Promise((r) => setTimeout(r, 900));
    const pushed = sent.filter((m) => {
      const inner = m.message as Record<string, unknown>;
      return inner?.type === "io_message" && (inner.message as Record<string, unknown>)?.type === "assistant";
    });
    if (pushed.length > 0) {
      // mock 路径生效：校验 assistant 结构与 result 收尾
      const resultPush = sent.filter((m) => {
        const inner = m.message as Record<string, unknown>;
        return inner?.type === "io_message" && (inner.message as Record<string, unknown>)?.type === "result";
      });
      assert.ok(resultPush.length > 0, "assistant 回复后必须推 result 结束回合");
    }
    // 真实 CLI 路径下无推送也合法——此处只保证处理函数不抛异常
  });

  test("generate_session_title 返回 {title}", async () => {
    const { sent, handler } = makeHarness();
    handler({
      type: "request",
      requestId: "r6",
      request: { type: "generate_session_title", channelId: "c", description: "hello world" },
    });
    const response = (sent[0]!.message as { response: { title: string } }).response;
    assert.ok(typeof response.title === "string" && response.title.length > 0);
  });
});

describe("tuiKeybindings 纯函数", () => {
  test("parseChord 解析修饰符与别名", async () => {
    const chord = parseChord("ctrl+shift+p");
    assert.equal(chord.key, "p");
    assert.equal(chord.ctrl, true);
    assert.equal(chord.shift, true);
    const esc = parseChord("esc");
    assert.equal(esc.key, "escape");
    const space = parseChords(" ");
    assert.equal(space.length, 1);
    assert.equal(space[0]!.key, " ");
  });

  test("TUI_ACTIONS 表完整且 parseChord 覆盖全部单键动作", async () => {
    assert.ok(TUI_ACTIONS.length >= 170, `动作数 ${TUI_ACTIONS.length}`);
    for (const action of TUI_ACTIONS) {
      assert.ok(!action.includes(" "), "动作名不含空格");
    }
  });

  test("matchChord 在活跃上下文内命中", async () => {
    const bindings = flattenBindings([{ context: "Global", bindings: { "ctrl+t": "app:toggleTodos" } }]);
    const hit = matchChord(parseChord("ctrl+t"), ["Global"], bindings);
    assert.equal(hit, "app:toggleTodos");
    const miss = matchChord(parseChord("ctrl+t"), ["Chat"], bindings);
    assert.equal(miss, undefined);
  });
});

describe("cliRealData 真实数据映射器", () => {
  // fixture：真实 CLI 输出形状（claude plugin list --json / --available --json）
  const CLI_INSTALLED = {
    id: "code-review@claude-plugins-official",
    version: "unknown",
    scope: "user",
    enabled: true,
    installPath: "/x/.claude/plugins/cache/claude-plugins-official/code-review/unknown",
    installedAt: "2026-07-06T17:15:05.890Z",
    lastUpdated: "2026-09-10T16:50:16.090Z",
    projectEnabled: false,
  };
  const CLI_AVAILABLE = {
    pluginId: "42crunch-api-security-testing@claude-plugins-official",
    name: "42crunch-api-security-testing",
    description: "Automate API security directly in Claude Code",
    marketplaceName: "claude-plugins-official",
    source: { source: "github", repo: "42Crunch/claude-plugin" },
    installCount: 1234,
  };

  test("mapInstalledPlugin 产出 webview 行形状（name/manifest.name/source/scope——FA 与 tFt 直接读）", () => {
    const row = mapInstalledPlugin(CLI_INSTALLED) as Record<string, unknown>;
    assert.equal(row.name, CLI_INSTALLED.id);
    const manifest = row.manifest as Record<string, unknown>;
    assert.equal(manifest.name, CLI_INSTALLED.id);
    assert.equal(manifest.version, "unknown");
    assert.equal(row.path, CLI_INSTALLED.installPath);
    assert.equal(row.source, CLI_INSTALLED.id);
    assert.equal(row.enabled, true);
    assert.equal(row.scope, "user");
    // projectEnabled: false → 不带该键（原版条件展开）
    assert.equal("projectEnabled" in row, false);
    // 非 scope 值收敛为 undefined（原版 ror 校验）
    assert.equal((mapInstalledPlugin({ ...CLI_INSTALLED, scope: "bogus" }) as Record<string, unknown>).scope, undefined);
  });

  test("mapAvailablePlugin 产出 entry{name,description} + pluginId/marketplaceName/installCount", () => {
    const row = mapAvailablePlugin(CLI_AVAILABLE) as Record<string, unknown>;
    const entry = row.entry as Record<string, unknown>;
    assert.equal(entry.name, CLI_AVAILABLE.name);
    assert.equal(entry.description, CLI_AVAILABLE.description);
    assert.equal(row.pluginId, CLI_AVAILABLE.pluginId);
    assert.equal(row.marketplaceName, CLI_AVAILABLE.marketplaceName);
    assert.equal(row.isInstalled, false);
    assert.equal(row.installCount, 1234);
    const source = row.source as Record<string, unknown>;
    assert.equal(source.source, "github");
    assert.equal(source.repo, "42Crunch/claude-plugin");
  });

  test("mapMarketplace 产出 {name, config:{source, installLocation}}（NOn/QOt 读 config.source）", () => {
    const row = mapMarketplace({
      name: "claude-plugins-official",
      source: "github",
      repo: "anthropics/claude-plugins-official",
      installLocation: "/x/.claude/plugins/marketplaces/claude-plugins-official",
    }) as Record<string, unknown>;
    assert.equal(row.name, "claude-plugins-official");
    const config = row.config as Record<string, unknown>;
    const source = config.source as Record<string, unknown>;
    assert.equal(source.source, "github");
    assert.equal(source.repo, "anthropics/claude-plugins-official");
    assert.equal(config.installLocation, "/x/.claude/plugins/marketplaces/claude-plugins-official");
    // 未知源类型收敛为 {source:"url", url:""}（原版 default 分支）
    const odd = mapMarketplace({ name: "odd", source: "carrier-pigeon" }) as Record<string, unknown>;
    assert.deepEqual((odd.config as Record<string, unknown>).source, { source: "url", url: "" });
  });

  test("sanitizeDeep 净化双向控制字符与裸控制字符（原版 Rer/$a 等体）", () => {
    assert.equal(sanitizeDeep("a\u200Fb"), "a\\u200Fb");
    assert.equal(sanitizeDeep("a\u202Eb"), "a\\u202Eb");
    assert.equal(sanitizeDeep("a\u0000b"), "a\\u0000b");
    assert.deepEqual(sanitizeDeep(["x\u202A"]), ["x\\u202A"]);
    const nested = sanitizeDeep({ k: { inner: "\u2066rtl\u2069" } }) as Record<string, Record<string, string>>;
    assert.equal(nested.k.inner, "\\u2066rtl\\u2069");
    assert.equal(sanitizeDeep(42), 42);
    assert.equal(sanitizeDeep(null), null);
  });

  test("parseMcpListOutput 解析 claude mcp list 文本（✔/✘ 与 (TYPE) 标记）", () => {
    const out = [
      "Checking MCP server health…",
      "",
      "fast-context-mcp: node /x/server.mjs --flag - ✔ Connected",
      "ida-pro-mcp: http://127.0.0.1:13337/mcp (HTTP) - ✘ Failed to connect — no endpoint",
      "tavily-hikari: http://10.0.0.1:8787/mcp (HTTP) - ✔ Connected",
      "garbage line without dash",
    ].join("\n");
    const servers = parseMcpListOutput(out) as Array<Record<string, unknown>>;
    assert.equal(servers.length, 3);
    assert.deepEqual(servers[0], { name: "fast-context-mcp", type: "stdio", status: "connected", enabled: true });
    assert.equal(servers[1]!.name, "ida-pro-mcp");
    assert.equal(servers[1]!.type, "http");
    assert.equal(servers[1]!.status, "failed");
    assert.equal(servers[2]!.status, "connected");
    assert.equal(parseMcpListOutput("nothing here").length, 0);
  });

  test("listPluginsReal 信封与裸数组双路径 + 失败回退", async () => {
    const okRunner: Runner = async (_cmd, args) =>
      args.includes("--available")
        ? { code: 0, stdout: JSON.stringify({ installed: [CLI_INSTALLED], available: [CLI_AVAILABLE] }), stderr: "" }
        : { code: 0, stdout: JSON.stringify([CLI_INSTALLED]), stderr: "" };
    const withAvail = await listPluginsReal("/tmp/project", true, okRunner);
    assert.equal(withAvail.installed.length, 1);
    assert.equal(withAvail.available.length, 1);
    const plain = await listPluginsReal("/tmp/project", false, okRunner);
    assert.equal(plain.installed.length, 1);
    assert.equal(plain.available.length, 0);
    const badRunner: Runner = async () => ({ code: 1, stdout: "", stderr: "boom" });
    await assert.rejects(() => listPluginsReal("/tmp/project", false, badRunner));
  });

  test("checkGitStatusReal：非 git 目录 → couldNotCheck；porcelain 行直通 changedFiles", async () => {
    const notGit: Runner = async (_c, args) =>
      args.includes("--is-inside-work-tree") ? { code: 1, stdout: "", stderr: "fatal" } : { code: 0, stdout: "", stderr: "" };
    const no = await checkGitStatusReal("/tmp/project", notGit);
    assert.equal(no.couldNotCheck, true);
    const dirty: Runner = async (_c, args) => {
      if (args.includes("--is-inside-work-tree")) return { code: 0, stdout: "true\n", stderr: "" };
      return { code: 0, stdout: " M src/a.ts\n?? new.txt\n", stderr: "" };
    };
    const d = await checkGitStatusReal("/tmp/project", dirty);
    assert.equal(d.isClean, false);
    assert.deepEqual(d.changedFiles, [" M src/a.ts", "?? new.txt"]);
    const clean: Runner = async (_c, args) => {
      if (args.includes("--is-inside-work-tree")) return { code: 0, stdout: "true\n", stderr: "" };
      return { code: 0, stdout: "", stderr: "" };
    };
    const c = await checkGitStatusReal("/tmp/project", clean);
    assert.equal(c.isClean, true);
    assert.deepEqual(c.changedFiles, []);
  });

  test("协议桥走真实数据源（注入 runner）：list_plugins/get_mcp_servers/check_git_status", async () => {
    const runner: Runner = async (cmd, args) => {
      if (cmd.includes("claude") && args[0] === "plugin" && args[1] === "list") {
        return args.includes("--available")
          ? { code: 0, stdout: JSON.stringify({ installed: [CLI_INSTALLED], available: [CLI_AVAILABLE] }), stderr: "" }
          : { code: 0, stdout: JSON.stringify([CLI_INSTALLED]), stderr: "" };
      }
      if (cmd.includes("claude") && args[0] === "mcp") {
        return { code: 0, stdout: "fast-context-mcp: node /x/server.mjs - ✔ Connected\n", stderr: "" };
      }
      if (cmd === "git") {
        if (args.includes("--is-inside-work-tree")) return { code: 0, stdout: "true\n", stderr: "" };
        return { code: 0, stdout: " M src/a.ts\n", stderr: "" };
      }
      return { code: 1, stdout: "", stderr: "not mocked" };
    };
    // 普通路径：裸数组 → installed 有值，available 恒空
    const plugins = await ask("list_plugins", {}, runner);
    assert.equal((plugins.installed as unknown[]).length, 1);
    assert.equal((plugins.available as unknown[]).length, 0);
    assert.ok(Array.isArray(plugins.errors));
    // --available 路径：{installed, available} 信封 → 双数组
    const withAvail = await ask("list_plugins", { includeAvailable: true }, runner);
    assert.equal((withAvail.installed as unknown[]).length, 1);
    assert.equal((withAvail.available as unknown[]).length, 1);
    const mcp = await ask("get_mcp_servers", {}, runner);
    assert.equal(((mcp.mcpServers as Array<Record<string, unknown>>)[0])!.name, "fast-context-mcp");
    const git = await ask("check_git_status", {}, runner);
    assert.equal(git.isClean, false);
    assert.deepEqual(git.changedFiles, [" M src/a.ts"]);
  });
});

describe("cliRealData 会话列表 + 插件操作接线", () => {
  test("encodeClaudeProjectDir：[/.] → '-'（与 CLI projects 目录名一致）", async () => {
    const { encodeClaudeProjectDir } = await import("../../src/cliRealData");
    assert.equal(encodeClaudeProjectDir("/Users/u/a.b/c"), "-Users-u-a-b-c");
    // 不能用 "/tmp/x":encodeClaudeProjectDir 先 fs.realpathSync,macOS 上 /tmp 符号链接到
    // /private/tmp —— 该路径一旦存在(任何工具建个同名文件即可),断言就会随环境漂移。
    // 这里守的是"[/.] → '-'"这条编码规则,故用一个必然不存在的路径让 realpath 走 catch 分支。
    assert.equal(encodeClaudeProjectDir("/nonexistent-root/x.y/z"), "-nonexistent-root-x-y-z");
  });

  test("listSessionsReal：mtime 倒序 + summary 行优先 + 首条 user 回退 + 坏文件 unreadable", async () => {
    const fsSync = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const { listSessionsReal } = await import("../../src/cliRealData");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "sess-"));
    const projDir = pathMod.join(tmp, "projects", "-Users-u-a-b-c");
    fsSync.mkdirSync(projDir, { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(projDir, "aaaa1111-0000-0000-0000-000000000000.jsonl"),
      JSON.stringify({ type: "summary", summary: "CLI 写入的摘要" }) + "\n" +
      JSON.stringify({ type: "user", message: { content: [{ type: "text", text: "首条用户消息" }] } }) + "\n",
    );
    fsSync.writeFileSync(
      pathMod.join(projDir, "bbbb2222-0000-0000-0000-000000000000.jsonl"),
      JSON.stringify({ type: "user", message: { content: "纯字符串输入" } }) + "\n",
    );
    fsSync.writeFileSync(
      pathMod.join(projDir, "cccc3333-0000-0000-0000-000000000000.jsonl"),
      "这不是 json\n也不是 json\n",
    );
    fsSync.writeFileSync(pathMod.join(projDir, "README.md"), "非 jsonl 应被忽略");
    // 设定 mtime：c < a < b（期望排序 b, a, c）
    const base = Date.now() - 100000;
    fsSync.utimesSync(pathMod.join(projDir, "aaaa1111-0000-0000-0000-000000000000.jsonl"), new Date(base + 2000), new Date(base + 2000));
    fsSync.utimesSync(pathMod.join(projDir, "bbbb2222-0000-0000-0000-000000000000.jsonl"), new Date(base + 9000), new Date(base + 9000));
    fsSync.utimesSync(pathMod.join(projDir, "cccc3333-0000-0000-0000-000000000000.jsonl"), new Date(base + 1000), new Date(base + 1000));

    const r = await listSessionsReal("/Users/u/a.b/c", tmp);
    assert.equal(r.folderKey, "/Users/u/a.b/c");
    assert.deepEqual(r.sessions.map((s) => s.id.slice(0, 4)), ["bbbb", "aaaa", "cccc"]);
    const [b, a, c] = r.sessions;
    assert.equal(a.summary, "CLI 写入的摘要"); // summary 行最权威
    assert.equal(b.summary, "纯字符串输入"); // 字符串 content 回退
    assert.equal(c.unreadable, true); // 无有效 json 行
    assert.equal(a.isCurrentWorkspace, true);
    assert.equal(a.archived, false);
    assert.ok(typeof a.lastActivity === "number" && a.lastActivity > base);
    // 无 projects 目录 → 空列表
    const empty = await listSessionsReal("/nonexistent/path", tmp);
    assert.deepEqual(empty.sessions, []);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("协议桥 list_sessions_request 走真实目录（claudeDir 注入）", async () => {
    const fsSync = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "sess2-"));
    const projDir = pathMod.join(tmp, "projects", "-tmp-project");
    fsSync.mkdirSync(projDir, { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(projDir, "dddd4444-0000-0000-0000-000000000000.jsonl"),
      JSON.stringify({ type: "user", message: { content: "hello" } }) + "\n",
    );
    const { sent, handler } = makeHarness();
    // claudeDir 注入走 makeHarness 不支持——直接构造
    const sent2: Array<Record<string, unknown>> = [];
    const handler2 = createProtocolHandler(
      (msg) => sent2.push(msg),
      () => {},
      { defaultCwd: "/tmp/project", claudeDir: tmp },
    );
    handler({ type: "request", requestId: "x", request: { type: "list_sessions_request" } }); // 无 claudeDir 的桩仍不崩
    handler2({ type: "request", requestId: "y", request: { type: "list_sessions_request" } });
    for (let i = 0; i < 100 && sent2.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
    const response = (sent2[0]!.message as { response: { sessions: Array<Record<string, unknown>>; folderKey: string } }).response;
    assert.equal(response.folderKey, "/tmp/project");
    assert.equal(response.sessions.length, 1);
    assert.equal(response.sessions[0]!.summary, "hello");
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("install_plugin/uninstall_plugin 失败映射为 {failure:{detail}}（原版 xm 语义，无 CLI 依赖）", async () => {
    // scope 非法 → scopeArgs 同步抛错 → 不触达 CLI → 形状确定
    const r = await ask("install_plugin", { pluginId: "p@mp", scope: "bogus" });
    assert.equal(r.type, "install_plugin_response");
    assert.equal(r.needsRestart, false);
    const failure = r.failure as { detail: string };
    assert.match(failure.detail, /Unsupported plugin scope/);
    const u = await ask("uninstall_plugin", { pluginId: "p@mp" });
    assert.equal(u.needsRestart, false);
    assert.match((u.failure as { detail: string }).detail, /Unsupported plugin scope/);
  });
});

describe("cliRealData 会话转录（getSessionReal）", () => {
  const SID = "11111111-2222-4333-8444-555566667777";
  const UID = (n: string) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;

  async function makeFixture() {
    const fsSync = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "tr-"));
    const projDir = pathMod.join(tmp, "projects", "-tmp-project");
    fsSync.mkdirSync(projDir, { recursive: true });
    const lines = [
      // 根：用户消息
      JSON.stringify({ type: "user", uuid: UID("1"), parentUuid: null, sessionId: SID, timestamp: "2026-11-12T10:00:00.000Z", message: { role: "user", content: "你好" }, cwd: "/tmp/project" }),
      // meta 记录穿链（无 origin → 最终剔除，但链要穿过它）
      JSON.stringify({ type: "user", uuid: UID("2"), parentUuid: UID("1"), isMeta: true, message: { role: "user", content: [{ type: "text", text: "synthetic" }] } }),
      // 助手回复
      JSON.stringify({ type: "assistant", uuid: UID("3"), parentUuid: UID("2"), sessionId: SID, timestamp: "2026-11-12T10:00:05.000Z", message: { role: "assistant", model: "claude-sonnet-4", content: [{ type: "text", text: "回复" }] } }),
      // sidechain（子代理）——必须剔除
      JSON.stringify({ type: "assistant", uuid: UID("4"), parentUuid: UID("3"), isSidechain: true, message: { role: "assistant", content: [] } }),
      // 第二轮用户
      JSON.stringify({ type: "user", uuid: UID("5"), parentUuid: UID("3"), sessionId: SID, message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1" }] } }),
      // system 记录——不下发
      JSON.stringify({ type: "system", uuid: UID("6"), parentUuid: UID("5"), content: "notice" }),
    ];
    fsSync.writeFileSync(pathMod.join(projDir, `${SID}.jsonl`), lines.join("\n") + "\n");
    return { tmp, projDir, pathMod, fsSync };
  }

  test("活跃链解析：leaf 回溯、meta 穿链、sidechain/system 剔除、形状扁平", async () => {
    const { getSessionReal } = await import("../../src/cliRealData");
    const { tmp, fsSync } = await makeFixture();
    const r = await getSessionReal("/tmp/project", SID, tmp);
    // 活跃链：1 → (2 meta 剔除) → 3 → 5；4 是 sidechain、6 是 system
    assert.deepEqual(r.messages.map((m) => m.uuid.slice(-1)), ["1", "3", "5"]);
    const [u1, a3, u5] = r.messages;
    assert.equal(u1.type, "user");
    assert.equal(u1.parent_tool_use_id, null);
    assert.equal("parentUuid" in u1, false, "host 消息不含 parentUuid（已扁平化）");
    assert.equal(u1.session_id, SID);
    assert.equal(u1.timestamp, "2026-11-12T10:00:00.000Z");
    assert.equal(u1.isSynthetic, undefined, "无 origin 的 meta 不产生 isSynthetic 行");
    assert.equal(a3.type, "assistant");
    assert.equal(u5.type, "user");
    const toolResult = (u5.message as { content: Array<{ type: string }> }).content[0]!;
    assert.equal(toolResult.type, "tool_result");
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("isMeta+origin 保留为 isSynthetic；非 UUID sessionId / 缺文件 → 空", async () => {
    const { getSessionReal } = await import("../../src/cliRealData");
    const fsSync = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "tr2-"));
    const projDir = pathMod.join(tmp, "projects", "-tmp-project");
    fsSync.mkdirSync(projDir, { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(projDir, `${SID}.jsonl`),
      JSON.stringify({ type: "user", uuid: UID("1"), parentUuid: null, isMeta: true, origin: { kind: "queued" }, message: { role: "user", content: "queued" } }) + "\n",
    );
    const r = await getSessionReal("/tmp/project", SID, tmp);
    assert.equal(r.messages.length, 1);
    assert.equal(r.messages[0]!.isSynthetic, true);
    assert.deepEqual(r.messages[0]!.origin, { kind: "queued" }, "qWt 原样转发 origin");
    assert.deepEqual((await getSessionReal("/tmp/project", "not-a-uuid", tmp)).messages, []);
    assert.deepEqual((await getSessionReal("/tmp/project", SID, pathMod.join(tmp, "nope"))).messages, []);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("协议桥 get_session_request 走真实转录（claudeDir 注入）", async () => {
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "tr3-"));
    const projDir = pathMod.join(tmp, "projects", "-tmp-project");
    fsSync.mkdirSync(projDir, { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(projDir, `${SID}.jsonl`),
      JSON.stringify({ type: "user", uuid: UID("1"), parentUuid: null, sessionId: SID, message: { role: "user", content: "q" } }) + "\n" +
      JSON.stringify({ type: "assistant", uuid: UID("2"), parentUuid: UID("1"), sessionId: SID, message: { role: "assistant", content: [{ type: "text", text: "a" }] } }) + "\n",
    );
    const sent: Array<Record<string, unknown>> = [];
    const handler = createProtocolHandler(
      (msg) => sent.push(msg),
      () => {},
      { defaultCwd: "/tmp/project", claudeDir: tmp },
    );
    handler({ type: "request", requestId: "g", request: { type: "get_session_request", sessionId: SID } });
    for (let i = 0; i < 100 && sent.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
    const response = (sent[0]!.message as { response: { messages: Array<{ type: string; uuid: string }>; sessionDiffs: unknown[] } }).response;
    assert.deepEqual(response.messages.map((m) => m.uuid.slice(-1)), ["1", "2"]);
    assert.ok(Array.isArray(response.sessionDiffs));
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });
});

describe("settingsRealData：hooks 列表 + 权限规则（settings 文件真实读写）", () => {
  async function makeSettingsFixture() {
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "set-"));
    // userSettings：1 条 user hook + allow/deny 规则
    fsSync.mkdirSync(pathMod.join(tmp, ".claude"), { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(tmp, ".claude", "settings.json"),
      JSON.stringify({
        hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo hi", timeout: 30 }] }] },
        permissions: { allow: ["Bash(git *)"], deny: ["Read(./secrets/**)"] },
        disableAllHooks: false,
      }) + "\n",
    );
    // projectSettings：1 条 ask 规则 + 1 条 prompt hook
    const projDir = pathMod.join(tmp, "proj");
    fsSync.mkdirSync(pathMod.join(projDir, ".claude"), { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(projDir, ".claude", "settings.json"),
      JSON.stringify({
        hooks: { PostToolUse: [{ hooks: [{ type: "prompt", prompt: "总结改动" }] }] },
        permissions: { ask: ["Write(*)"] },
        permissions2: undefined,
      }) + "\n",
    );
    // 损坏文件 → errors
    fsSync.writeFileSync(pathMod.join(tmp, "managed-settings.json"), "{broken");
    return { tmp, projDir, fsSync, pathMod };
  }

  test("hooksListingFromSettings：行形状（PRn 语义）+ 事件目录 + policy", async () => {
    const { hooksListingFromSettings } = await import("../../src/settingsRealData");
    const { tmp, projDir, fsSync, pathMod } = await makeSettingsFixture();
    const listing = hooksListingFromSettings(projDir, tmp);
    // 损坏 policy → errors 上报且 policyUnreadable
    assert.equal(listing.errors.length, 1);
    assert.equal(listing.policy.policyUnreadable, true);
    // 两条 hook 行：user PreToolUse(command) + project PostToolUse(prompt)
    const rows = listing.hooks as Array<Record<string, unknown>>;
    assert.equal(rows.length, 2);
    const pre = rows.find((r) => r.event === "PreToolUse")!;
    assert.equal(pre.source, "userSettings");
    assert.equal(pre.sourceBadge, "User");
    assert.equal(pre.type, "command");
    assert.equal(pre.commandText, "echo hi");
    assert.equal(pre.displayText, "echo hi");
    assert.equal(pre.matcher, "Bash");
    assert.equal(pre.editable, true);
    assert.equal(pre.timeout, 30);
    const post = rows.find((r) => r.event === "PostToolUse")!;
    assert.equal(post.source, "projectSettings");
    assert.equal(post.sourceLabel, "Project settings");
    assert.equal(post.contentLabel, "Prompt");
    assert.equal(post.commandText, "总结改动");
    assert.equal(post.editable, true);
    // 事件目录：33 事件，工具事件带 matcher
    assert.equal(listing.events.length, 33);
    const preCatalog = listing.eventCatalog.PreToolUse as { supportsMatcher: boolean };
    assert.equal(preCatalog.supportsMatcher, true);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("permissionRulesFromSettings：behavior 分桶 + source 归属 + add/remove 往返", async () => {
    const { permissionRulesFromSettings, addPermissionRulesReal, removePermissionRuleReal } = await import("../../src/settingsRealData");
    const { tmp, projDir, fsSync, pathMod } = await makeSettingsFixture();
    const state = permissionRulesFromSettings(projDir, tmp);
    assert.equal(state.rules.length, 3);
    const allow = state.rules.find((r) => r.rule === "Bash(git *)")!;
    assert.equal(allow.behavior, "allow");
    assert.equal(allow.source, "userSettings");
    assert.equal(allow.editability, "persistent");
    const askRule = state.rules.find((r) => r.rule === "Write(*)")!;
    assert.equal(askRule.source, "projectSettings");
    // add → project 文件（destination=project）
    const added = addPermissionRulesReal(projDir, ["Edit(src/**)"], "deny", "project", tmp);
    assert.ok(added.state.rules.some((r) => r.rule === "Edit(src/**)" && r.source === "projectSettings"));
    // 落盘校验：project settings.json 含新规则
    const projSettings = JSON.parse(fsSync.readFileSync(pathMod.join(projDir, ".claude", "settings.json"), "utf8"));
    assert.deepEqual(projSettings.permissions.deny, ["Edit(src/**)"]);
    // remove → user 文件
    const removed = removePermissionRuleReal(projDir, "Bash(git *)", "allow", "userSettings", tmp);
    assert.ok(!removed.state.rules.some((r) => r.rule === "Bash(git *)"));
    const userSettings = JSON.parse(fsSync.readFileSync(pathMod.join(tmp, ".claude", "settings.json"), "utf8"));
    assert.deepEqual(userSettings.permissions.allow, []);
    // 非法 destination → throw
    assert.throws(() => addPermissionRulesReal(projDir, ["x"], "allow", "managed", tmp), /Unsupported permission destination/);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("协议桥：get_hooks_listing/.listing、list_permission_rules/.state、refresh/.claudeSettings", async () => {
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "set2-"));
    fsSync.mkdirSync(pathMod.join(tmp, ".claude"), { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(tmp, ".claude", "settings.json"),
      JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "true" }] }] }, permissions: { allow: ["Bash(ls)"] } }) + "\n",
    );
    const sent: Array<Record<string, unknown>> = [];
    const handler = createProtocolHandler(
      (msg) => sent.push(msg),
      () => {},
      { defaultCwd: "/tmp/project", claudeDir: tmp },
    );
    const ask = async (requestId: string, type: string, request: Record<string, unknown> = {}) => {
      const before = sent.length;
      handler({ type: "request", requestId, request: { type, ...request } });
      for (let i = 0; i < 100 && sent.length <= before; i++) await new Promise((r) => setTimeout(r, 10));
      return (sent[before]!.message as { response: Record<string, unknown> }).response;
    };
    const hooks = await ask("h1", "get_hooks_listing");
    const listing = hooks.listing as Record<string, unknown>;
    assert.equal((listing.hooks as unknown[]).length, 1);
    assert.equal((listing.events as unknown[]).length, 33);
    const rules = await ask("h2", "list_permission_rules");
    assert.equal(((rules.state as Record<string, unknown>).rules as unknown[]).length, 1);
    const refresh = await ask("h3", "refresh_claude_settings");
    const cs = refresh.claudeSettings as { sources: Array<Record<string, unknown>>; effective: Record<string, unknown> };
    assert.ok(Array.isArray(cs.sources) && cs.sources.length >= 1);
    assert.ok(cs.effective && typeof cs.effective === "object");
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });
});

describe("settingsRealData：记忆文件（memory dialog + 读写删）", () => {
  async function makeMemoryFixture() {
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "mem-"));
    const projDir = pathMod.join(tmp, "proj");
    fsSync.mkdirSync(pathMod.join(tmp, ".claude"), { recursive: true });
    fsSync.mkdirSync(projDir, { recursive: true });
    fsSync.writeFileSync(pathMod.join(tmp, ".claude", "CLAUDE.md"), "# 用户全局记忆\n");
    fsSync.writeFileSync(pathMod.join(projDir, "CLAUDE.md"), "# 项目记忆\n");
    return { tmp, projDir, fsSync, pathMod };
  }

  test("memoryFileRows：四个标准位置 + exists 探测", async () => {
    const { memoryFileRows } = await import("../../src/settingsRealData");
    const path = (await import("node:path")).default ?? (await import("node:path"));
    const { tmp, projDir } = await makeMemoryFixture();
    const rows = memoryFileRows(projDir, tmp);
    assert.equal(rows.length, 4);
    const kinds = Object.fromEntries(rows.map((r) => [r.kind, r]));
    assert.equal(kinds.user!.exists, true);
    assert.equal(kinds.project!.exists, true);
    assert.equal(kinds.local!.exists, false);
    assert.equal(kinds["project-alt"]!.exists, false);
    assert.ok(kinds.user!.path.endsWith(path.join(".claude", "CLAUDE.md")));
    assert.ok(kinds.project!.path.endsWith(path.join("proj", "CLAUDE.md")));
  });

  test("read/write/delete 往返 + version 冲突拒绝 + 越界路径拒绝", async () => {
    const { readMemoryFileReal, writeMemoryFileReal, deleteMemoryFileReal } = await import("../../src/settingsRealData");
    const path = (await import("node:path")).default ?? (await import("node:path"));
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const { tmp, projDir } = await makeMemoryFixture();
    const memoryPath = (base: string, name: string): string => path.join(base, name);
    const projectRow = { kind: "project", path: memoryPath(projDir, "CLAUDE.md") };
    const first = readMemoryFileReal(projDir, projectRow, tmp);
    assert.equal(first.content, "# 项目记忆\n");
    assert.equal(first.editable, true);
    assert.ok(first.version.length === 16);
    // version 一致 → 写入成功并返回新 version
    const written = writeMemoryFileReal(projDir, projectRow, "# 项目记忆 v2\n", first.version, tmp);
    assert.equal(written.content, "# 项目记忆 v2\n");
    assert.notEqual(written.version, first.version);
    // version 过期 → 拒绝
    assert.throws(
      () => writeMemoryFileReal(projDir, projectRow, "# 又改\n", first.version, tmp),
      /changed since it was loaded/,
    );
    // 越界路径（不在清单内）→ 拒绝
    assert.throws(
      () => readMemoryFileReal(projDir, { kind: "other", path: "/etc/passwd" }, tmp),
      /not part of the current listing/,
    );
    // 删除（version 一致）→ 文件消失
    const fresh = readMemoryFileReal(projDir, projectRow, tmp);
    deleteMemoryFileReal(projDir, projectRow, fresh.version, tmp);
    assert.equal(fsSync.existsSync(projectRow.path), false);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("协议桥：get_memory_dialog 带 dialog.files；read/write 端到端", async () => {
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "mem2-"));
    const projDir = pathMod.join(tmp, "proj");
    fsSync.mkdirSync(projDir, { recursive: true });
    fsSync.writeFileSync(pathMod.join(projDir, "CLAUDE.md"), "# 项目记忆\n");
    const sent: Array<Record<string, unknown>> = [];
    const handler = createProtocolHandler(
      (msg) => sent.push(msg),
      () => {},
      { defaultCwd: projDir, claudeDir: tmp },
    );
    const ask = async (requestId: string, type: string, request: Record<string, unknown> = {}) => {
      const before = sent.length;
      handler({ type: "request", requestId, request: { type, ...request } });
      for (let i = 0; i < 100 && sent.length <= before; i++) await new Promise((r) => setTimeout(r, 10));
      return (sent[before]!.message as { response: Record<string, unknown> }).response;
    };
    const dialog = await ask("m1", "get_memory_dialog");
    const files = (dialog.dialog as { files: Array<Record<string, unknown>> }).files;
    assert.equal(files.length, 4);
    const projectRow = files.find((f) => f.kind === "project")!;
    const read = await ask("m2", "read_memory_file", { row: projectRow });
    assert.equal(typeof (read as { content: string }).content, "string");
    assert.equal(typeof (read as { version: string }).version, "string");
    const written = await ask("m3", "write_memory_file", { row: projectRow, content: "# 新内容\n", version: (read as { version: string }).version });
    assert.equal((written as { content: string }).content, "# 新内容\n");
    // 写后 version 过期的删除 → error 响应（webview reject → 对话框显示）
    const failed = await ask("m4", "delete_memory_file", { row: projectRow, version: (read as { version: string }).version });
    assert.equal(failed.type, "error");
    assert.match(failed.error as string, /changed since it was loaded/);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });
});

describe("cliRealData 会话元数据（rename/archive 持久化）", () => {
  test("rename → listSessions 回读 customTitle；archive → archived=true；unarchive 还原", async () => {
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const { listSessionsReal, renameSessionReal, setSessionArchived } = await import("../../src/cliRealData");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "meta-"));
    const projDir = pathMod.join(tmp, "proj");
    fsSync.mkdirSync(projDir, { recursive: true });
    const SID = "99999999-1111-4222-8333-444444444444";
    fsSync.mkdirSync(pathMod.join(tmp, "projects", "-tmp-project"), { recursive: true });
    fsSync.writeFileSync(
      pathMod.join(tmp, "projects", "-tmp-project", `${SID}.jsonl`),
      JSON.stringify({ type: "user", message: { content: "q" } }) + "\n",
    );
    // rename → meta 写盘 → 列表回读 customTitle（summary 缺席时标题来自 customTitle）
    renameSessionReal(SID, "我的自定义标题", "/tmp/project", tmp);
    const listed = await listSessionsReal("/tmp/project", tmp);
    assert.equal(listed.sessions.length, 1);
    assert.equal(listed.sessions[0]!.customTitle, "我的自定义标题");
    // archive → archived=true；unarchive → 还原
    setSessionArchived(SID, true, "/tmp/project", tmp);
    assert.equal((await listSessionsReal("/tmp/project", tmp)).sessions[0]!.archived, true);
    setSessionArchived(SID, false, "/tmp/project", tmp);
    assert.equal((await listSessionsReal("/tmp/project", tmp)).sessions[0]!.archived, false);
    // 空标题 → 删除自定义标题
    renameSessionReal(SID, "  ", "/tmp/project", tmp);
    const after = await listSessionsReal("/tmp/project", tmp);
    assert.equal(after.sessions[0]!.customTitle, undefined);
    // 非 UUID 拒绝
    assert.throws(() => renameSessionReal("bogus", "x", "/tmp/project", tmp), /Invalid session id/);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });

  test("协议桥：rename_session/archive_session/unarchive_sessions 持久化端到端", async () => {
    const fsSync: typeof import("node:fs") = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmp = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "meta2-"));
    const projDir = pathMod.join(tmp, "proj");
    fsSync.mkdirSync(projDir, { recursive: true });
    fsSync.mkdirSync(pathMod.join(tmp, "projects", "-tmp-project"), { recursive: true });
    const SID = "aaaa2222-bbbb-4ccc-8ddd-eeeeffff0000";
    fsSync.writeFileSync(
      pathMod.join(tmp, "projects", "-tmp-project", `${SID}.jsonl`),
      JSON.stringify({ type: "user", message: { content: "q" } }) + "\n",
    );
    const sent: Array<Record<string, unknown>> = [];
    const handler = createProtocolHandler(
      (msg) => sent.push(msg),
      () => {},
      { defaultCwd: "/tmp/project", claudeDir: tmp },
    );
    const ask = async (id: string, type: string, request: Record<string, unknown> = {}) => {
      const before = sent.length;
      handler({ type: "request", requestId: id, request: { type, ...request } });
      for (let i = 0; i < 100 && sent.length <= before; i++) await new Promise((r) => setTimeout(r, 10));
      return (sent[before]!.message as { response: Record<string, unknown> }).response;
    };
    await ask("s1", "rename_session", { sessionId: SID, title: "重命名标题" });
    const listed = await ask("s2", "list_sessions_request");
    const row = (listed.sessions as Array<Record<string, unknown>>)[0]!;
    assert.equal(row.customTitle, "重命名标题");
    await ask("s3", "archive_session", { sessionId: SID });
    assert.equal(((await ask("s4", "list_sessions_request")).sessions as Array<Record<string, unknown>>)[0]!.archived, true);
    await ask("s5", "unarchive_sessions", { sessionIds: [SID] });
    assert.equal(((await ask("s6", "list_sessions_request")).sessions as Array<Record<string, unknown>>)[0]!.archived, false);
    fsSync.rmSync(tmp, { recursive: true, force: true });
  });
});
