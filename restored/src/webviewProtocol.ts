/**
 * webviewProtocol —— 原版 webview ↔ 扩展宿主的 postMessage 协议桥。
 * 从 webview/index.pretty.js 分析提取（310,867 行逆向）。
 *
 * 协议格式：
 *   Webview → Extension: {type: "request", requestId, request: {type: "...", ...}}
 *   Extension → Webview: {type: "response", requestId, response: {...}}
 *   Extension → Webview (push): {type: "from-extension", message: {...}}
 *
 * launch_claude/io_message 走真实 claude CLI（stream-json），CLI 不可用时回退 mock。
 */

import * as os from "os";
import * as path from "path";
import {
  closeCliChannel,
  interruptCli,
  launchCliChannel,
  sendToCli,
  setLastSelectedModel,
} from "./cliChannel";
import {
  checkGitStatusReal,
  getMcpServersReal,
  getSessionReal,
  listMarketplacesReal,
  listPluginsReal,
  listSessionsReal,
  renameSessionReal,
  setSessionArchived,
} from "./cliRealData";
import { PluginCommandError, PluginCommandManager } from "./schema/pluginManager";
import {
  addPermissionRulesReal,
  claudeSettingsFromSettings,
  deleteMemoryFileReal,
  hooksListingFromSettings,
  memoryDialogFromFiles,
  permissionRulesFromSettings,
  readMemoryFileReal,
  removePermissionRuleReal,
  writeMemoryFileReal,
} from "./settingsRealData";
import { resolveClaudeBinary } from "./cliChannel";

export interface WebviewRequest {
  type: "request";
  requestId: string;
  channelId?: string;
  request: { type: string; [key: string]: unknown };
}

export type ResponseSender = (response: Record<string, unknown>) => void;

export interface ProtocolOptions {
  /** 工作区目录（init.defaultCwd / launch fallback） */
  defaultCwd?: string;
  /** 真实数据源的命令执行器（测试注入桩；缺省用 execFile 走真 CLI/git） */
  runner?: import("./cliRealData").Runner;
  /** ~/.claude 目录覆盖（测试指向 fixture；缺省用户真实目录） */
  claudeDir?: string;
}

export function createProtocolHandler(
  send: (msg: Record<string, unknown>) => void,
  log: (msg: string) => void,
  options?: ProtocolOptions,
): (message: unknown) => void {
  const defaultCwd = options?.defaultCwd || process.env.HOME || "/tmp";
  /** 推一条 CLI/webview 消息（io_message 封装 + from-extension 外壳） */
  // ── 插件/市场操作：真实 CLI（原版 F_ PluginCommandManager 等体）────────────
  // 每连接一个实例：offers Map（--accept-command 确认往返）必须跨消息存活。
  // 原版 xm @*：PluginCommandError → t(error.failure)（failure 必须是含 .detail
  // 的对象，webview 的 _fe/Lt(Ve.detail) 直接读）；其余错误也落 failure 形状，
  // 避免 webview promise 静默拒绝。
  const pluginManager = new PluginCommandManager(
    { log: (m) => log(m), error: (m) => log(m) },
    () => {
      const bin = resolveClaudeBinary();
      return { command: bin ?? "", args: [], env: process.env, pathToClaudeCodeExecutable: bin };
    },
  );

  const pushIo = (channelId: string, message: Record<string, unknown>) => {
    send({
      type: "from-extension",
      message: { type: "io_message", channelId, message },
    });
  };
  return (message: unknown) => {
    try {
      const raw = message as Record<string, unknown>;
      const msg = raw as unknown as WebviewRequest & { channelId?: string };

      // Handle io_message (sent via send(), not sendRequest)
      if (raw.type === "io_message") {
        const ioMessage = raw.message as Record<string, unknown> | undefined;
        const chId = (raw.channelId as string) || "default";
        const msgType = ioMessage?.type as string | undefined;
        const msgRole = ioMessage?.role as string | undefined;
        const innerRole = (ioMessage?.message as Record<string, unknown> | undefined)?.role;
        log(`← io_message channel=${chId} type=${msgType} role=${msgRole ?? innerRole}`);
        // User input arrives as CLI-style {type:"user", message:{role:"user",...}}
        if (msgType === "user" || msgRole === "user" || innerRole === "user") {
          if (ioMessage && sendToCli(chId, ioMessage)) return; // real CLI path
          // mock fallback: assistant reply + result (end turn)
          pushIo(chId, {
            type: "assistant",
            uuid: `mock-${Math.random().toString(36).slice(2)}`,
            session_id: chId,
            message: {
              id: `msg_mock_${Math.random().toString(36).slice(2)}`,
              type: "message",
              role: "assistant",
              model: "claude-sonnet-4-20250514",
              content: [
                {
                  type: "text",
                  text: "Mock response — claude CLI not found on this machine. The restored extension host (115,586 lines) is serving this reply from the webview protocol bridge.",
                },
              ],
              stop_reason: "end_turn",
              usage: { input_tokens: 12, output_tokens: 48 },
            },
          });
          pushIo(chId, {
            type: "result",
            subtype: "success",
            uuid: `result-${Math.random().toString(36).slice(2)}`,
            session_id: chId,
            duration_ms: 600,
            num_turns: 1,
            usage: { input_tokens: 12, output_tokens: 48 },
          });
        }
        return;
      }

      // Handle launch_claude (also sent via send())
      if (raw.type === "launch_claude") {
        const chId = (raw.channelId as string) || "default";
        const launchCwd = (raw.cwd as string) || defaultCwd;
        const resume = raw.resume as string | undefined;
        log(`← launch_claude channel=${chId} cwd=${launchCwd} resume=${resume ?? "-"}`);
        const launched = launchCliChannel({
          channelId: chId,
          cwd: launchCwd,
          resume,
          permissionMode: raw.permissionMode as string | undefined,
          pushIo,
          log,
        });
        if (launched.cli) return; // real CLI emits system/init on stdout
        // mock fallback: synthesize system init so the webview marks ready
        log(`  → CLI unavailable (${launched.reason}), using mock init`);
        setTimeout(() => {
          pushIo(chId, {
            type: "system",
            subtype: "init",
            session_id: chId,
            model: "claude-sonnet-4-20250514",
            permissionMode: (raw.permissionMode as string) || "default",
            cwd: launchCwd,
            tools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep", "Task", "TodoWrite"],
            mcp_servers: [],
            apiKeySource: "none",
            slash_commands: [],
          });
        }, 200);
        return;
      }

      // interrupt_claude / close_channel: webview-initiated teardown
      if (raw.type === "interrupt_claude") {
        const chId = (raw.channelId as string) || "default";
        interruptCli(chId, pushIo);
        return;
      }
      if (raw.type === "close_channel") {
        closeCliChannel((raw.channelId as string) || "default");
        return;
      }

      // Webview console forwarding (debug aid from bootstrap error script)
      if (raw.type === "webview_console") {
        const kind = (raw.kind as string) || "log";
        const text = (raw.text as string) || "";
        if (kind === "error" || kind === "uncaught" || kind === "rejection") {
          log(`[webview ${kind}] ${text}`);
        } else {
          log(`[webview ${kind}] ${text}`);
        }
        return;
      }

      if (msg.type !== "request" || !msg.requestId) return;
      const requestType = msg.request?.type;
      const requestId = msg.requestId;
      log(`← ${requestType} (${requestId})`);

      const respond = (response: Record<string, unknown>) => {
        // All host→webview messages MUST be wrapped: the webview's outer
        // listener only enqueues messages with type "from-extension".
        send({ type: "from-extension", message: { type: "response", requestId, response } });
      };
      const respondError = (error: string) => {
        send({ type: "from-extension", message: { type: "response", requestId, response: { type: "error", error } } });
      };

      const respondPluginFailure = (type: string, error: unknown) => {
        const failure = error instanceof PluginCommandError
          ? error.failure
          : { detail: error instanceof Error ? error.message : String(error) };
        log(`${type} failed: ${failure.detail}`);
        respond({ type, needsRestart: false, failure });
      };

      // Dialog stubs whose shapes the original webview reads without fallbacks.
      // Sandbox: gNt gate requires supported:boolean + dependencies.errors +
      // excluded_commands + restrictions arrays (289096-289103); $Dt-equivalent
      // render reads restrictions.* arrays.
      const SANDBOX_DIALOG = {
        supported: false,
        enabled_in_settings: false,
        overrides_locked: false,
        mode: "regular",
        no_sandbox_allowed: false,
        dependencies: { errors: [] },
        excluded_commands: [],
        restrictions: {
          fs_deny_read: [],
          fs_allow_read: [],
          fs_allow_write: [],
          fs_deny_write: [],
          network_managed: false,
          network_allowed_domains: [],
          network_denied_domains: [],
          unix_sockets: [],
          ignored_glob_patterns: [],
        },
      };
      // Chrome: KDt reads installed/connected/enabled_by_default/paired_browser/
      // urls.install|permissions|reconnect and mAn reads allowed/wsl/subscriber.
      const CHROME_DIALOG = {
        allowed: true,
        subscriber: true,
        wsl: false,
        installed: false,
        connected: false,
        enabled_by_default: false,
        urls: {},
      };
      // Permission rules: GAn(state) iterates state.rules (288501).
      const PERMISSION_RULES_STATE = { rules: [] };

      switch (requestType) {
        case "init":
          respond({
            state: {
              sweptStaleChannels: false,
              authStatus: { authMethod: "claudeai", email: "user@example.com", subscriptionType: "pro", isLoggedIn: true },
              useTerminal: false,
              preferredLocation: "sidebar",
              hasSelectedTool: false,
              defaultCwd,
              currentRepo: { name: defaultCwd.split("/").pop() || "project", rootPath: defaultCwd },
              speechToTextEnabled: false,
              speechToTextMicDenied: false,
              thinkingLevel: "medium",
              extensionVersion: "2.1.317",
              // experimentGates: webview reads .tengu_* directly — must be an
              // object (empty = all gates off) or it throws TypeError.
              experimentGates: {},
              // Yqe() reads e.effective.cleanupPeriodDays, e.sources.some(...) and
              // e.errors — sources/errors live at the TOP level of claudeSettings.
              claudeSettings: { applied: {}, effective: {}, sources: [], errors: [] },
              initialPermissionMode: "default",
              spinnerVerbsConfig: { mode: "append", verbs: [] },
              openNewInTab: false,
              browserIntegrationSupported: false,
              modelSetting: "claude-sonnet-4-20250514",
              bookmarksSupported: false,
              useCtrlEnterToSend: false,
              spellcheckUserWords: [],
              spellcheckEnabled: false,
              showTerminalBanner: false,
              showReviewUpsellBanner: false,
              showMessageTimestamps: false,
              scrollToBottomOnSend: true,
              remoteControlAvailable: false,
              remoteControlAutoEnableDefault: false,
              remoteControlAutoConnectDefault: false,
              platform: "darwin",
              loginPromptDisabled: false,
              isOnboardingEnabled: false,
              isOnboardingDismissed: true,
              gatewaySignIns: [],
              // Fields the original init carries; consumers read them with ?./?? so
              // they were crash-safe to omit, but their defaults change behavior
              // (artifactAutoOpen !== false → auto-open, etc.). Values match the
              // original host's getInitial*State() / settings defaults.
              allowDangerouslySkipPermissions: false,
              artifactAutoOpen: false,
              marketplaceType: "vscode",
              ctrlJInsertsNewline: true,
              focusViewEnabled: false,
              chromeMcpState: { status: "disconnected" },
              debuggerMcpState: { status: "inactive" },
              jupyterMcpState: { status: "inactive" },
              remoteControlState: { status: "disconnected" },
            },
          });
          break;
        case "get_claude_state":
          respond({
            config: {
              model: "claude-sonnet-4-20250514",
              modelSetting: "claude-sonnet-4-20250514",
              thinkingLevel: "medium",
              permissionMode: "default",
              // Model selector reads config.models / config.unavailable_models;
              // rows render value + displayName + description.
              models: [
                { value: "claude-opus-4-6", displayName: "Opus 4.6", description: "Most capable model for complex work" },
                { value: "claude-sonnet-4-5", displayName: "Sonnet 4.5", description: "Balanced speed and capability" },
                { value: "claude-sonnet-4-20250514", displayName: "Sonnet 4", description: "Previous Sonnet generation" },
                { value: "claude-haiku-4-5", displayName: "Haiku 4.5", description: "Fastest model for quick tasks" },
              ],
              unavailable_models: [],
            },
            stored: false,
            cached: false,
          });
          break;
        case "list_sessions_request":
          // 真实数据：~/.claude/projects/<encoded-cwd>/*.jsonl（mtime 倒序）。
          // 原来固定返回 5 条假会话——侧栏永远显示假内容。失败回退空列表。
          void listSessionsReal(defaultCwd, options?.claudeDir).then(
            ({ sessions, folderKey }) => respond({ sessions, folderKey }),
            (error) => { log(`list_sessions real source failed: ${error instanceof Error ? error.message : String(error)}`); respond({ sessions: [], folderKey: defaultCwd }); },
          );
          break;
        case "get_auth_status":
          respond({ authStatus: { authMethod: "claudeai", email: "user@example.com", subscriptionType: "pro", isLoggedIn: true } });
          break;
        case "get_mcp_servers":
          // 真实数据：CLI 自带健康检查（claude mcp list）。解析失败回退空数组
          // ——绝不返回虚构服务器（曾返回 3 个假条目，MCP 面板显示假状态）。
          void getMcpServersReal(defaultCwd, options?.runner).then(
            (mcpServers) => respond({ mcpServers }),
            (error) => { log(`get_mcp_servers real source failed: ${error instanceof Error ? error.message : String(error)}`); respond({ mcpServers: [] }); },
          );
          break;
        case "get_status":
          // getStatus() consumer requires n.sections (throws "No status was
          // returned" otherwise); StatusDialog renders sections[].rows[].
          respond({ sections: [
            {
              title: "Status",
              rows: [
                { label: "Model", value: "claude-sonnet-4-20250514" },
                { label: "Permission mode", value: "default" },
                { label: "Auth", value: "Logged in via Claude.ai (Pro)" },
              ],
            },
          ] });
          break;
        case "get_session_groups":
          respond({ groups: [], sectionCollapseState: {} });
          break;
        case "get_session_list_filter":
          respond({ filter: {} });
          break;
        case "get_collapsed_panel_sections":
          respond({ sections: [] });
          break;
        case "list_remote_sessions":
          // doListRemoteSessions iterates response.sessions
          respond({ sessions: [] });
          break;
        case "get_hooks_listing":
          // 真实数据：settings 文件 hooks → {listing:{hooks,events,eventCatalog,
          // policy,errors}}（消费端读 .listing ?? null，ARn 回退读 claudeSettings
          // .sources）。失败回退空行形状（保留事件目录，编辑表单仍有事件定义）。
          void Promise.resolve().then(() => hooksListingFromSettings(defaultCwd, options?.claudeDir)).then(
            (listing) => respond({ listing }),
            (error) => { log(`get_hooks_listing real source failed: ${error instanceof Error ? error.message : String(error)}`); respond({ listing: { hooks: [], events: [], eventCatalog: {}, policy: { allDisabled: false }, errors: [] } }); },
          );
          break;
        case "get_memory_dialog":
          // 真实数据：标准记忆文件（user/project/local/.claude/CLAUDE.md）+
          // exists 探测；memories（自动记忆）来自 CLI session query——不虚构，恒空。
          // jDt 形状闸：files/folders 数组 + auto_memory/auto_dream 对象。
          void Promise.resolve().then(() => memoryDialogFromFiles(defaultCwd, options?.claudeDir)).then(
            (dialog) => respond(dialog),
            (error) => { log(`get_memory_dialog failed: ${error instanceof Error ? error.message : String(error)}`); respond({ dialog: { files: [], folders: [], memories: [], auto_memory: { enabled: false, toggleable: false, status: "Off" }, auto_dream: { shown: false, enabled: false, toggleable: false, status: "Off", detail: "" } } }); },
          );
          break;
        case "set_memory_setting":
          // Consumer reads We.dialog (285389) and feeds it back into $Dt.
          respond({ dialog: {
            files: [],
            folders: [],
            memories: [],
            auto_memory: { enabled: false, toggleable: false, status: "Off" },
            auto_dream: { shown: false, enabled: false, toggleable: false, status: "Off", detail: "" },
          } });
          break;
        case "set_skill_state":
          // pFt reads L.dialog.skills after onSetState.
          respond({ dialog: { skills: [] } });
          break;
        case "get_skills_dialog":
          respond({ skills: [] });
          break;
        case "read_memory_file":
          void Promise.resolve().then(() => readMemoryFileReal(defaultCwd, (msg.request as unknown as { row: unknown }).row, options?.claudeDir)).then(
            (r) => respond(r),
            (error) => respondError(error instanceof Error ? error.message : String(error)),
          );
          break;
        case "write_memory_file": {
          const req = msg.request as unknown as { row: unknown; content: string; version?: string };
          void Promise.resolve().then(() => writeMemoryFileReal(defaultCwd, req.row, req.content, req.version, options?.claudeDir)).then(
            (r) => respond(r),
            (error) => respondError(error instanceof Error ? error.message : String(error)),
          );
          break;
        }
        case "delete_memory_file": {
          const req = msg.request as unknown as { row: unknown; version?: string };
          void Promise.resolve().then(() => deleteMemoryFileReal(defaultCwd, req.row, req.version, options?.claudeDir)).then(
            (r) => respond(r),
            (error) => respondError(error instanceof Error ? error.message : String(error)),
          );
          break;
        }
        case "open_memory_file":
        case "open_memory_folder":
          // 原版在宿主编辑器打开（workspace.openTextDocument）——桥接宿主无 vscode
          // 通道，保持 no-op；读取/编辑走 read/write_memory_file。
          respond({});
          break;
        case "get_sandbox_dialog":
        case "set_sandbox_setting":
          // getSandboxDialog()/setSandboxSetting consumers require n.dialog.
          respond({ dialog: SANDBOX_DIALOG });
          break;
        case "get_chrome_dialog":
        case "set_chrome_setting":
          // getChromeDialog() requires n.dialog ("No Claude in Chrome state…").
          respond({ dialog: CHROME_DIALOG });
          break;
        case "get_chrome_browsers":
          respond({ browsers: [] });
          break;
        case "get_design_login_dialog":
          // uNt requires n.dialog; dNt reads .available/.can_sign_in_here/.signed_in.
          respond({ dialog: { signed_in: false, available: false } });
          break;
        case "get_plugin_options":
          respond({ options: {} });
          break;
        case "list_permission_rules":
          // 真实数据：settings 文件 permissions.{allow,deny,ask} → {state:{rules,
          // workspaceDirectories, errors}}（fNt 查 L.state，GAn 迭代 state.rules）。
          void Promise.resolve().then(() => permissionRulesFromSettings(defaultCwd, options?.claudeDir)).then(
            (state) => respond({ state }),
            (error) => { log(`list_permission_rules failed: ${error instanceof Error ? error.message : String(error)}`); respond({ state: { rules: [], workspaceDirectories: [], errors: [] } }); },
          );
          break;
        case "add_permission_rules": {
          const { rules, behavior, destination } = msg.request as unknown as { rules: string[]; behavior: "allow" | "deny" | "ask"; destination: string };
          void Promise.resolve().then(() => addPermissionRulesReal(defaultCwd, rules, behavior, destination, options?.claudeDir)).then(
            ({ state }) => respond({ state }),
            (error) => respond({ state: { rules: [], workspaceDirectories: [], errors: [] }, failure: { detail: error instanceof Error ? error.message : String(error) } }),
          );
          break;
        }
        case "remove_permission_rule": {
          const { rule, behavior, source } = msg.request as unknown as { rule: string; behavior: "allow" | "deny" | "ask"; source: string };
          void Promise.resolve().then(() => removePermissionRuleReal(defaultCwd, rule, behavior, source, options?.claudeDir)).then(
            ({ state }) => respond({ state }),
            (error) => respond({ state: { rules: [], workspaceDirectories: [], errors: [] }, failure: { detail: error instanceof Error ? error.message : String(error) } }),
          );
          break;
        }
        case "list_marketplaces":
          // 真实数据：claude plugin marketplace list --json + 原版 {name, config} 映射。
          void listMarketplacesReal(defaultCwd, options?.runner).then(
            (marketplaces) => respond({ marketplaces }),
            (error) => { log(`list_marketplaces real source failed: ${error instanceof Error ? error.message : String(error)}`); respond({ marketplaces: [] }); },
          );
          break;
        case "list_plugins":
          // list_plugins_response contract: PluginsDialog loads _n()/Mt()/yn() and
          // reads response.installed / response.available without fallbacks
          // (b(be.installed) → plugins tab renders y.length). A missing array
          // crashes the webview with "Cannot read properties of undefined
          // (reading 'length')".
          // 真实数据：claude plugin list --json [--available] + 原版 $9e/available
          // 映射器（cliRealData.ts）；CLI 失败回退空态 stub。
          void listPluginsReal(defaultCwd, (msg.request as { includeAvailable?: boolean }).includeAvailable === true, options?.runner).then(
            ({ available, installed }) => respond({ available, installed, errors: [] }),
            (error) => { log(`list_plugins real source failed: ${error instanceof Error ? error.message : String(error)}`); respond({ available: [], installed: [], errors: [] }); },
          );
          break;
        // ── 插件/市场操作：真实 CLI（原来是 default {} 静默 no-op）────────────
        // 成功响应由 PluginCommandManager 构造（needsRestart 等字段与原版一致）；
        // 失败经 respondPluginFailure 落 {failure:{detail}}（原版 xm 语义）。
        case "install_plugin": {
          const { pluginId, scope, acceptId } = msg.request as unknown as { pluginId: string; scope: string; acceptId?: string };
          void pluginManager.installPlugin(pluginId, scope, defaultCwd, acceptId).then(respond, (e) => respondPluginFailure("install_plugin_response", e));
          break;
        }
        case "uninstall_plugin": {
          const { pluginId, scope, keepData } = msg.request as unknown as { pluginId: string; scope?: string; keepData?: boolean };
          void pluginManager.uninstallPlugin(pluginId, defaultCwd, scope, { keepData }).then(respond, (e) => respondPluginFailure("uninstall_plugin_response", e));
          break;
        }
        case "update_plugin": {
          const { pluginId, scope, acceptId } = msg.request as unknown as { pluginId: string; scope: string; acceptId?: string };
          void pluginManager.updatePlugin(pluginId, scope, defaultCwd, acceptId).then(respond, (e) => respondPluginFailure("update_plugin_response", e));
          break;
        }
        case "set_plugin_enabled": {
          const { pluginId, enabled, scope } = msg.request as unknown as { pluginId: string; enabled: boolean; scope?: string };
          void pluginManager.setPluginEnabled(pluginId, enabled, defaultCwd, scope).then(respond, (e) => respondPluginFailure("set_plugin_enabled_response", e));
          break;
        }
        case "add_marketplace": {
          const { source, typedByUser } = msg.request as unknown as { source: string; typedByUser?: boolean };
          void pluginManager.addMarketplace(source, defaultCwd, { typedByUser }).then(respond, (e) => respondPluginFailure("add_marketplace_response", e));
          break;
        }
        case "remove_marketplace": {
          const { name } = msg.request as unknown as { name: string };
          void pluginManager.removeMarketplace(name, defaultCwd).then(respond, (e) => respondPluginFailure("remove_marketplace_response", e));
          break;
        }
        case "refresh_marketplace": {
          const { name } = msg.request as unknown as { name: string };
          void pluginManager.refreshMarketplace(name, defaultCwd).then(respond, (e) => respondPluginFailure("refresh_marketplace_response", e));
          break;
        }
        case "find_link_marketplace": {
          const { source } = msg.request as unknown as { source: string };
          void pluginManager.findLinkMarketplace(source, defaultCwd).then(respond, (e) => respondPluginFailure("find_link_marketplace_response", e));
          break;
        }
        case "get_usage":
          respond({ usage: { five_hour: null, seven_day: null, totalCostUsd: 0, totalTokensIn: 0, totalTokensOut: 0 } });
          break;
        case "get_context_usage":
          // cTn({usage}) reads categories/memoryFiles/agents unconditionally
          // (filter/spread) plus model/totalTokens/rawMaxTokens/percentage.
          respond({ usage: {
            model: "claude-sonnet-4-20250514",
            totalTokens: 0,
            maxTokens: 200000,
            rawMaxTokens: 200000,
            percentage: 0,
            categories: [],
            memoryFiles: [],
            agents: [],
          } });
          break;
        case "get_output_style":
          // consumer reads {outputStyle, availableStyles}
          respond({ outputStyle: "default", availableStyles: ["default", "Explanatory", "Learning"] });
          break;
        case "get_output_style_locations":
          // consumer reads {project, user}
          respond({ project: undefined, user: undefined });
          break;
        case "get_applied_settings":
          // consumer reads response.applied; hooks 遍历需要 sources 数组
          respond({ applied: { sources: [] }, effective: { sources: [] } });
          break;
        case "set_model": {
          // set_model(model) on a channel; model may be a string or an
          // option object ({value, displayName, ...}) — normalize to string.
          const rawModel = (msg.request as Record<string, unknown>).model;
          let modelStr: string | undefined;
          if (typeof rawModel === "string") modelStr = rawModel;
          else if (rawModel && typeof rawModel === "object") {
            const obj = rawModel as Record<string, unknown>;
            const candidate = obj.value ?? obj.model ?? obj.id ?? obj.name;
            if (typeof candidate === "string") modelStr = candidate;
          }
          setLastSelectedModel(modelStr);
          respond({ model: modelStr });
          break;
        }
        case "export_conversation":
          // consumer throws unless text + defaultFilename present
          respond({ text: "# Mock conversation export\n\n(mock export from restored host)", defaultFilename: "conversation.md", saveAvailable: true });
          break;
        case "run_in_background":
          // consumer compares outcome against "failed"
          respond("succeeded" as unknown as Record<string, unknown>);
          break;
        case "message_rated":
        case "set_level":
        case "set_thinking_level":
        case "dismiss_onboarding":
        case "dismiss_terminal_banner":
        case "update_session_groups":
        case "update_session_list_filter":
          respond({});
          break;
        // ── 会话元数据：持久化到项目级 .session-meta.json（原走 CLI session
        // store——桥接无 SDK 通道，等效实现让标题/归档跨重启存活）────────────
        case "rename_session": {
          const { sessionId, title } = msg.request as unknown as { sessionId: string; title: string };
          void Promise.resolve().then(() => renameSessionReal(sessionId, title, defaultCwd, options?.claudeDir)).then(
            (r) => respond(r),
            (error) => respondError(error instanceof Error ? error.message : String(error)),
          );
          break;
        }
        case "archive_session": {
          const { sessionId } = msg.request as unknown as { sessionId: string };
          void Promise.resolve().then(() => setSessionArchived(sessionId, true, defaultCwd, options?.claudeDir)).then(
            (r) => respond(r),
            (error) => respondError(error instanceof Error ? error.message : String(error)),
          );
          break;
        }
        case "unarchive_session": {
          const { sessionId } = msg.request as unknown as { sessionId: string };
          void Promise.resolve().then(() => setSessionArchived(sessionId, false, defaultCwd, options?.claudeDir)).then(
            (r) => respond(r),
            (error) => respondError(error instanceof Error ? error.message : String(error)),
          );
          break;
        }
        case "unarchive_sessions": {
          const { sessionIds } = msg.request as unknown as { sessionIds: string[] };
          void Promise.resolve().then(() => {
            if (!Array.isArray(sessionIds)) throw Error("sessionIds must be an array");
            for (const id of sessionIds) setSessionArchived(id, false, defaultCwd, options?.claudeDir);
            return {};
          }).then(
            (r) => respond(r),
            (error) => respondError(error instanceof Error ? error.message : String(error)),
          );
          break;
        }
        case "get_session_bookmarks":
          respond({ bookmarks: [] });
          break;
        case "get_task_output":
          // getTaskOutput() destructures {error, output, totalBytes, truncated}
          // and throws unless output/totalBytes/truncated are all defined.
          respond({ output: "", totalBytes: 0, truncated: false });
          break;
        case "get_terminal_contents":
          respond({ contents: "" });
          break;
        case "get_current_selection":
          respond({ selection: undefined });
          break;
        case "get_asset_uris":
          respond({ uris: {} });
          break;
        case "list_files_request":
          respond({ files: [] });
          break;
        case "resolve_session_request":
          respond({ session: undefined });
          break;
        case "check_git_status":
          // Consumer reads D.couldNotCheck / D.isClean / D.changedFiles
          // (308375-308379); "clean"/"branch" are not the webview's field names.
          // 真实数据：git status --porcelain -uno（changedFiles 即原始行，
          // webview 按 substring(0,2)/substring(3) 切分渲染）；git 不可用回退。
          void checkGitStatusReal(defaultCwd, options?.runner).then(
            (status) => respond(status),
            (error) => { log(`check_git_status real source failed: ${error instanceof Error ? error.message : String(error)}`); respond({ couldNotCheck: true, reason: "git status failed" }); },
          );
          break;
        case "await_config_home_request":
          respond({ configHome: path.join(os.homedir(), ".claude") });
          break;
        case "webview_focused":
          respond({});
          break;

        case "refresh_claude_settings":
          // 真实数据：{claudeSettings:{applied,effective,sources,errors}}——
          // EDt 的 ARn 回退路径迭代 .sources 的 settings.hooks。
          void Promise.resolve().then(() => claudeSettingsFromSettings(defaultCwd, options?.claudeDir)).then(
            (claudeSettings) => respond({ claudeSettings }),
            (error) => { log(`refresh_claude_settings failed: ${error instanceof Error ? error.message : String(error)}`); respond({ claudeSettings: { applied: {}, effective: {}, sources: [], errors: [] } }); },
          );
          break;
        case "generate_session_title": {
          const desc = (msg.request as Record<string, unknown>).description as string | undefined;
          const title = (desc || "New conversation").slice(0, 50);
          respond({ title });
          break;
        }
        case "log_event":
        case "update_session_state":
        case "update_panel_host_session":
        case "engine_ui_state":
        case "engine_ui_detach":
          respond({});
          break;
        case "get_session_request":
          // 真实数据：jsonl → 活跃链 → host 消息形状（原版 qWt/HWt/FTe 语义子集）。
          // loadFromServer 逐条 try/catch，未知行计为 skip 不会崩。失败回退空
          // transcript（原行为）。
          void getSessionReal(defaultCwd, (msg.request as unknown as { sessionId?: string }).sessionId ?? "", options?.claudeDir).then(
            ({ messages }) => respond({ messages, sessionDiffs: [] }),
            (error) => { log(`get_session real source failed: ${error instanceof Error ? error.message : String(error)}`); respond({ messages: [], sessionDiffs: [] }); },
          );
          break;
        default:
          log(`  → unhandled: ${requestType}, empty response`);
          respond({});
          break;
      }
    } catch (e) {
      // Silent catch to prevent extension host crash
    }
  };
}
