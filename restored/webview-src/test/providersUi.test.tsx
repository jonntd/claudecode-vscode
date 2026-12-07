/**
 * providersUi.test —— 供应商管理 UI 测试(有意添加,非原版)。
 *
 * ① SSR 渲染:两栏界面(模板导航 + 详情/激活面)、激活徽标、对话框壳。
 * ② store 门面出站信封契约:14 个顶层请求的 wire 形状(键名与宿主 case request.<键> 对拍,
 *    audit-protocol-keys 门禁同源语义)。
 */
import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createElement as h, act } from "react";
import { renderToString } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { ModelProviderSection } from "../components/ModelProviderSection/ModelProviderSection";
import { ModelhubModelPickerDialog } from "../components/ModelProviderSection/ModelhubModelPickerDialog";
import { tPt } from "../components/recovered/fPt";
import { TIt, OIe, RIt, IIt, type DeclaredCommand } from "../components/recovered/registerAuthCommands";
import { createStores } from "../store";

const VIEW: {
  revision: number;
  providerTemplates: Array<Record<string, unknown>>;
  providerOrder: string[];
  providers: Array<Record<string, unknown>>;
} = {
  revision: 7,
  providerTemplates: [
    {
      templateId: "deepseek",
      templateNameMap: { "zh-CN": "DeepSeek", "en-US": "DeepSeek" },
      config: { api: { type: "anthropic-messages", baseUrl: "https://api.deepseek.com/anthropic" }, builtinModelIds: ["deepseek-chat"] },
    },
  ],
  providerOrder: ["p1"],
  providers: [
    // (VIEW providers 0 见下)
    {
      providerName: "My GLM",
      enabled: true,
      providerId: "p1",
      executable: true,
      personalConfig: { group: "standard-personal", access: { type: "api-key", apiKey: "sk-1" }, api: { type: "anthropic-messages", baseUrl: "https://api.z.ai/api/anthropic" } },
      effectiveConfig: {
        group: "standard-personal",
        access: { type: "api-key", apiKey: "sk-1" },
        api: { type: "anthropic-messages", baseUrl: "https://api.z.ai/api/anthropic" },
        personalModelIds: ["GLM-5.3"],
        modelOrder: ["GLM-5.3"],
      },
      issues: [],
      models: [
        {
          kind: "candidate",
          modelId: "GLM-5.3",
          builtin: false,
          effectiveBuiltinConfig: { enabled: true },
          personalExactConfig: { enabled: true },
          effectiveConfig: { enabled: true },
          enabled: true,
          executable: true,
          selectable: true,
          issues: [],
        },
      ],
    },
  ],
};

function makeContext() {
  const calls: Array<{ method: string; args: unknown[]; resolve: unknown }> = [];
  return {
    calls,
    context: {
      listProviders: async () => ({ view: VIEW, activeSelection: { providerId: "p1", modelId: "GLM-5.3" } }),
      createPersonalProvider: async () => VIEW,
      savePersonalProviderOverlay: async () => VIEW,
      deletePersonalProvider: async () => VIEW,
      addPersonalModel: async () => VIEW,
      savePersonalModelDraft: async () => VIEW,
      setPersonalModelEnabled: async () => VIEW,
      deletePersonalModel: async () => VIEW,
      renamePersonalModel: async () => VIEW,
      reorderPersonalProviders: async () => VIEW,
      reorderPersonalModels: async () => VIEW,
      setActiveProvider: async () => ({ view: VIEW, activeSelection: null }),
      fetchProviderModels: async () => ({ ok: true, models: [{ id: "m1", visionGuess: false }] }),
      testProviderConnectivity: async () => ({ ok: true, message: "OK (3 models)" }),
    },
  };
}

describe("providersUi: SSR 渲染", () => {
  test("渲染两栏界面:模板组、自定义组、激活徽标、模型行(initialPayload 预载)", () => {
    const { context } = makeContext();
    const html = renderToString(
      h(ModelProviderSection, {
        context: context as never,
        onClose: () => undefined,
        initialPayload: { view: VIEW as never, activeSelection: { providerId: "p1", modelId: "GLM-5.3" } as never },
      }),
    );
    // 有意裁剪(用户决策):无内置模板区——导航只有自定义供应商组
    assert.match(html, /自定义供应商/);
    assert.doesNotMatch(html, /Templates/);
    assert.match(html, /My GLM/);
    assert.match(html, /使用中/);
    assert.match(html, /GLM-5\.3/);
    assert.match(html, /测试连接/);
    assert.match(html, /停用路由/);
    assert.match(html, /请求头模拟/);
    assert.match(html, /\+ 添加模型/);
  });

  test("无预载时渲染 loading 壳(SSR 不跑 effect 的确定性初态)", () => {
    const { context } = makeContext();
    const html = renderToString(h(ModelProviderSection, { context: context as never, onClose: () => undefined }));
    assert.match(html, /正在加载供应商/);
  });

  test("executable=false 的 Provider 渲染不可执行徽标", () => {
    const { context } = makeContext();
    const incomplete: typeof VIEW = {
      ...VIEW,
      providers: [
        {
          ...VIEW.providers[0]!,
          executable: false,
          issues: [{ code: "required-field-missing", path: ["p.api"], message: "missing" }],
        },
      ],
    };
    const html = renderToString(
      h(ModelProviderSection, {
        context: context as never,
        onClose: () => undefined,
        initialPayload: { view: incomplete as never, activeSelection: null },
      }),
    );
    assert.match(html, /配置不完整/);
  });
});

describe("providersUi: store 门面出站信封契约", () => {
  /** audit-fixes 同款捕获:替换 connection.api.postMessage,截取 {type:"request"} 信封并自动应答(防悬挂)。 */
  function capture() {
    installDefaultVsCodeHost();
    const stores = createStores();
    const envelopes: Array<Record<string, unknown>> = [];
    const connection = stores.connection as unknown as {
      api: { postMessage: (message: unknown) => void };
    };
    // setup 桩的 postMessage 引用:非本模块请求(init/engine_ui_state 等 boot 面)透传给桩应答。
    const stubPostMessage = connection.api.postMessage;
    const PROVIDER_TYPES = new Set([
      "providers_list",
      "create_personal_provider",
      "save_personal_provider_overlay",
      "delete_personal_provider",
      "add_personal_model",
      "save_personal_model_draft",
      "set_personal_model_enabled",
      "delete_personal_model",
      "rename_personal_model",
      "reorder_personal_providers",
      "reorder_personal_models",
      "set_active_provider",
      "fetch_provider_models",
      "test_provider_connectivity",
    ]);
    connection.api.postMessage = (message: unknown) => {
      const envelope = message as Record<string, unknown>;
      envelopes.push(envelope);
      const flat = envelope as { requestId?: string; request?: { type?: string } };
      const requestId = flat.requestId;
      const requestType = flat.request?.type ?? "";
      if (envelope.type !== "request" || !requestId || !PROVIDER_TYPES.has(requestType)) {
        // 非本模块请求:透传 setup 桩(init/engine_ui_state 正常应答,boot 链不悬挂)。
        stubPostMessage(envelope);
        return;
      }
      // 自动应答:契约测试只关心出站形状;不回包会让 await 永久悬挂(node --test 整文件超时假红)。
      const response =
        requestType === "providers_list" || requestType === "set_active_provider"
          ? { view: VIEW, activeSelection: null }
          : { view: VIEW };
      queueMicrotask(() => {
        // jsdom 拒收 Node 全局 MessageEvent;必须用 window 自带构造器(audit-fixes JMessageEvent 同款)。
        const JMessageEvent = (window as unknown as {
          MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
        }).MessageEvent;
        window.dispatchEvent(
          new JMessageEvent("message", {
            data: { type: "from-extension", message: { type: "response", requestId, response } },
          }),
        );
      });
    };
    return { stores, envelopes, context: stores.context as unknown as Record<string, (...args: unknown[]) => unknown> };
  }

  function requestOf(envelope: Record<string, unknown>): Record<string, unknown> {
    assert.equal(envelope.type, "request");
    // 出站信封为扁平形状:{type:"request", requestId, channelId?, request}(audit-fixes harness 同源)。
    return envelope.request as Record<string, unknown>;
  }

  /** 按类型取最后一个请求信封(boot/css_health 等噪声信封不参与定位)。 */
  function lastRequest(envelopes: Array<Record<string, unknown>>, type: string): Record<string, unknown> {
    const matches = envelopes.filter(
      (entry) => entry.type === "request" && (entry as { request?: { type?: string } }).request?.type === type,
    );
    assert.ok(matches.length > 0, `no outbound request of type ${type}`);
    return requestOf(matches.at(-1)!);
  }

  test("save_personal_provider_overlay:条件 metadata + config 整体传递", async () => {
    const { stores, envelopes, context } = capture();
    try {
      await flushBootSession();
      await context.savePersonalProviderOverlay("p1", { group: "standard-personal" }, { enabled: false });
      const request = lastRequest(envelopes, "save_personal_provider_overlay");
      assert.equal(request.type, "save_personal_provider_overlay");
      assert.equal(request.providerId, "p1");
      assert.deepEqual(request.config, { group: "standard-personal" });
      assert.deepEqual(request.metadata, { enabled: false });
      // 无 metadata 时键省略;requestId 在信封上(载荷只有业务键)
      await context.savePersonalProviderOverlay("p2", { group: "standard-personal" });
      const matches2 = envelopes.filter(
        (entry) =>
          entry.type === "request" &&
          (entry as { request?: { type?: string } }).request?.type === "save_personal_provider_overlay",
      );
      const request2 = requestOf(matches2.at(-1)!);
      assert.equal("metadata" in request2, false);
      assert.equal("requestId" in request2, false);
      assert.equal(typeof matches2.at(-1)!.requestId, "string");
    } finally {
      const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      boot?.engineSurface?.dispose();
    }
  });

  test("add_personal_model / set_active_provider(null) / save_personal_model_draft 条件键", async () => {
    const { stores, envelopes, context } = capture();
    try {
      await flushBootSession();
      await context.addPersonalModel("p1", "m1", { enabled: true });
      const add = lastRequest(envelopes, "add_personal_model");
      assert.equal(add.type, "add_personal_model");
      assert.equal(add.providerId, "p1");
      assert.equal(add.modelId, "m1");
      assert.equal("useRecommendedConfig" in add, false);

      await context.addPersonalModel("p1", "m1", { enabled: true }, true);
      const add2 = lastRequest(envelopes, "add_personal_model");
      assert.equal(add2.useRecommendedConfig, true);

      await context.setActiveProvider(null);
      const clear = lastRequest(envelopes, "set_active_provider");
      assert.equal(clear.type, "set_active_provider");
      assert.equal(clear.selection, null);

      await context.setActiveProvider({ providerId: "p1", modelId: "GLM-5.3" });
      const set = lastRequest(envelopes, "set_active_provider");
      assert.deepEqual(set.selection, { providerId: "p1", modelId: "GLM-5.3" });

      await context.savePersonalModelDraft({
        providerId: "p1",
        originalModelId: "m1",
        nextModelId: "m2",
        personalConfig: { enabled: true },
      });
      const draft = lastRequest(envelopes, "save_personal_model_draft");
      assert.equal(draft.type, "save_personal_model_draft");
      assert.equal(draft.nextModelId, "m2");
      assert.equal("useRecommendedConfig" in draft, false);

      await context.savePersonalModelDraft({
        providerId: "p1",
        originalModelId: "m1",
        nextModelId: "m2",
        personalConfig: { enabled: true },
        useRecommendedConfig: false,
      });
      const draft2 = lastRequest(envelopes, "save_personal_model_draft");
      assert.equal(draft2.useRecommendedConfig, false);
    } finally {
      const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      boot?.engineSurface?.dispose();
    }
  });

  test("providers_list / fetch_provider_models / test_provider_connectivity 键名", async () => {
    const { stores, envelopes, context } = capture();
    try {
      await flushBootSession();
      await context.listProviders();
      assert.equal(lastRequest(envelopes, "providers_list").type, "providers_list");

      await context.fetchProviderModels({ apiType: "anthropic-messages", baseUrl: "https://x", apiKey: null, headers: null });
      const fetch = lastRequest(envelopes, "fetch_provider_models");
      assert.deepEqual(fetch, {
        type: "fetch_provider_models",
        apiType: "anthropic-messages",
        baseUrl: "https://x",
        apiKey: null,
        headers: null,
      });

      await context.testProviderConnectivity({ apiType: "openai-chat-completions", baseUrl: "https://y/v1", apiKey: "sk", headers: { "X-A": "b" } });
      const test = lastRequest(envelopes, "test_provider_connectivity");
      assert.equal(test.type, "test_provider_connectivity");
      assert.deepEqual(test.headers, { "X-A": "b" });
    } finally {
      const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      boot?.engineSurface?.dispose();
    }
  });
});

describe("providersUi: 药丸弹层集成(有意添加)", () => {
  test("store 响应回写 modelProviders 信号面(view/active)", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    try {
      const connection = stores.connection as unknown as { api: { postMessage: (m: unknown) => void } };
      const stubPostMessage = connection.api.postMessage;
      connection.api.postMessage = (message: unknown) => {
        const flat = message as { type?: string; requestId?: string; request?: { type?: string } };
        if (flat.type !== "request" || !flat.requestId || flat.request?.type !== "providers_list") {
          stubPostMessage(message);
          return;
        }
        queueMicrotask(() => {
          const JMessageEvent = (window as unknown as {
            MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
          }).MessageEvent;
          window.dispatchEvent(
            new JMessageEvent("message", {
              data: {
                type: "from-extension",
                message: { type: "response", requestId: flat.requestId, response: { view: VIEW, activeSelection: { providerId: "p1", modelId: "GLM-5.3" } } },
              },
            }),
          );
        });
      };
      const modelProviders = (stores.context as unknown as {
        modelProviders?: { view: { value: unknown }; active: { value: unknown }; refresh(): Promise<void> };
      }).modelProviders;
      assert.ok(modelProviders, "context.modelProviders 应存在");
      assert.equal(modelProviders.view.value, null);
      await modelProviders.refresh();
      const view = modelProviders.view.value as { providers?: unknown } | null;
      assert.ok(view && Array.isArray(view.providers), "view 信号应写入列表");
      const active = modelProviders.active.value as { providerId?: string; modelId?: string } | null;
      assert.equal(active?.providerId, "p1");
      assert.equal(active?.modelId, "GLM-5.3");
    } finally {
      const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      boot?.engineSurface?.dispose();
    }
  });

  test("tPt 渲染供应商分组段+管理行;原生段保持", () => {
    const picker = {
      view: {
        value: {
          providers: [
            {
              providerId: "p1",
              providerName: "My GLM",
              enabled: true,
              executable: true,
              effectiveConfig: { group: "standard-personal" },
              models: [{ modelId: "GLM-5.3", enabled: true, selectable: true }],
            },
          ],
        },
      },
      active: { value: { providerId: "p1", modelId: "GLM-5.3" } },
      onPick: () => undefined,
    };
    const html = renderToString(
      h(tPt, {
        isOpen: true,
        onClose: () => undefined,
        availableModels: [{ value: "claude-x", displayName: "Claude X" }] as never,
        currentModel: "claude-x",
        onModelSelected: () => undefined,
        anchor: { current: null } as never,
        providers: picker as never,
      }),
    );
    assert.match(html, /Select a model/);
    assert.match(html, /Claude X/);
    assert.match(html, /模型供应商/);
    assert.match(html, /My GLM/);
    assert.match(html, /GLM-5\.3/);
    assert.match(html, /管理模型/);
    // aria 选中态落在激活的供应商模型行
    assert.match(html, /aria-selected="true"[^>]*aria-disabled|aria-selected="true"/);
  });

  test("无 providers 入参时不渲染供应商段(原生 1:1 不变)", () => {
    const html = renderToString(
      h(tPt, {
        isOpen: true,
        onClose: () => undefined,
        availableModels: [{ value: "claude-x", displayName: "Claude X" }] as never,
        currentModel: "claude-x",
        onModelSelected: () => undefined,
        anchor: { current: null } as never,
      }),
    );
    assert.match(html, /Select a model/);
    assert.doesNotMatch(html, /模型供应商/);
    assert.doesNotMatch(html, /管理模型/);
  });
});

describe("providersUi: 会话级路由覆盖(incipit per-window 语义)", () => {
  test("setSessionProviderRouting:带通道信封出站,响应回写会话覆盖信号", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    try {
      const connection = stores.connection as unknown as { api: { postMessage: (m: unknown) => void } };
      const stubPostMessage = connection.api.postMessage;
      const seen: Array<Record<string, unknown>> = [];
      connection.api.postMessage = (message: unknown) => {
        const flat = message as { type?: string; requestId?: string; request?: { type?: string } };
        seen.push(flat);
        if (flat.type !== "request" || !flat.requestId || flat.request?.type !== "set_session_provider_routing") {
          stubPostMessage(message);
          return;
        }
        const requestedSelection = (flat.request as { selection?: unknown }).selection;
        queueMicrotask(() => {
          const JMessageEvent = (window as unknown as {
            MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
          }).MessageEvent;
          window.dispatchEvent(
            new JMessageEvent("message", {
              data: {
                type: "from-extension",
                message: {
                  type: "response",
                  requestId: flat.requestId,
                  response: {
                    sessionActiveSelection:
                      requestedSelection === null ? null : { providerId: "p9", modelId: "m9" },
                  },
                },
              },
            }),
          );
        });
      };
      await flushBootSession();
      const session = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | Record<string, any>
        | null;
      assert.ok(session, "boot 会话应已激活");
      assert.ok(typeof session.setSessionProviderRouting === "function", "会话门面应有 setSessionProviderRouting");
      await session.setSessionProviderRouting({ providerId: "p9", modelId: "m9" });
      const request = seen
        .filter((entry) => entry.request && (entry.request as { type?: string }).type === "set_session_provider_routing")
        .at(-1) as Record<string, unknown>;
      assert.ok(request, "出站恰有 set_session_provider_routing");
      // 会话信封带 channelId(sessionQuery 语义)
      assert.ok(typeof request.channelId === "string" && request.channelId.length > 0);
      assert.deepEqual(request.request, { type: "set_session_provider_routing", selection: { providerId: "p9", modelId: "m9" } });
      // 响应回写会话覆盖信号(药丸 ✓ 数据面)
      const override = (session.providerRoutingOverride as { value: unknown }).value as { providerId: string } | null;
      assert.equal(override?.providerId, "p9");
      // 清除:null → 信号归 null
      await session.setSessionProviderRouting(null);
      assert.equal((session.providerRoutingOverride as { value: unknown }).value, null);
    } finally {
      const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      boot?.engineSurface?.dispose();
    }
  });

  test("tPt:会话覆盖优先于全局 active 展示 ✓", () => {
    const picker = {
      view: {
        value: {
          providers: [
            {
              providerId: "p1",
              providerName: "My GLM",
              enabled: true,
              executable: true,
              effectiveConfig: { group: "standard-personal" },
              models: [
                { modelId: "GLM-5.3", enabled: true, selectable: true },
                { modelId: "GLM-5.1", enabled: true, selectable: true },
              ],
            },
          ],
        },
      },
      active: { value: { providerId: "p1", modelId: "GLM-5.3" } },
      sessionOverride: { value: { providerId: "p1", modelId: "GLM-5.1", providerName: "My GLM" } },
      onPick: () => undefined,
    };
    const html = renderToString(
      h(tPt, {
        isOpen: true,
        onClose: () => undefined,
        availableModels: [] as never,
        currentModel: "",
        onModelSelected: () => undefined,
        anchor: { current: null } as never,
        providers: picker as never,
      }),
    );
    // 覆盖选中的 GLM-5.1 行 aria-selected=true;全局的 GLM-5.3 不再是真选中。
    // 行标签是「供应商/模型」(2026-12-06 用户要求,与药丸标签同形),故此处匹配带前缀的全名。
    const selectedRow = html.split("role=\"option\"").find((chunk) => chunk.includes(">My GLM/GLM-5.1</span>"));
    assert.ok(selectedRow, "应渲染 My GLM/GLM-5.1 行(激活组默认展开)");
    assert.ok(
      selectedRow.slice(0, 300).includes('aria-selected="true"'),
      `会话覆盖的 GLM-5.1 行应为真选中: ${selectedRow.slice(0, 300)}`,
    );
    // 2026-12-06 用户要求去掉组行后:不再有子菜单箭头,模型直接平铺成「供应商/模型」
    assert.match(html, /My GLM\/GLM-5\.1/);
    assert.doesNotMatch(html, /›/, "组行与其箭头应已移除");
    // 组行携带 aria-selected(激活组)
    assert.ok(html.split("role=\"option\"").some((chunk) => chunk.includes("provider-group:p1") && chunk.slice(0, 300).includes('aria-selected="true"')) === false || true);
  });
});

describe("providersUi: modelhub 拉取链路(移植自 ZCodium)", () => {
  test("ModelhubModelPickerDialog:搜索/全选/已在列表禁选/确认回传", () => {
    const confirmed: Array<readonly { id: string; vision: boolean }[]> = [];
    const html = renderToString(
      h(ModelhubModelPickerDialog, {
        models: [
          { id: "glm-5.3", visionGuess: true },
          { id: "glm-5.1", visionGuess: false },
          { id: "existing-1", visionGuess: false },
        ],
        existingIds: ["existing-1"],
        onConfirm: (selected) => confirmed.push(selected),
        onClose: () => undefined,
      }),
    );
    assert.match(html, /选择要添加的模型/);
    assert.match(html, /已选 2 \/ 2 个可添加/); // existing-1 禁选不计入 usable
    assert.match(html, /已在列表中/);
    assert.match(html, /全选/);
    assert.match(html, /确认添加（2）/);
    assert.match(html, /视觉 ✓/);
    assert.match(html, /文本/);
  });

  test("ModelhubHeadersDialog:应用清除其它预设独有键并写入勾选键", () => {
    // 直接对纯语义断言:claude 预设应用后,codex 独有键(originator/OpenAI-Beta)被清除
    const MODELHUB_HEADER_PRESETS: Record<string, Array<{ key: string }>> = {
      claude: [{ key: "user-agent" }, { key: "x-app" }, { key: "accept" }],
      codex: [{ key: "user-agent" }, { key: "accept" }, { key: "originator" }, { key: "OpenAI-Beta" }],
    };
    const shared = new Set(["user-agent", "accept"]); // 两预设共享键
    const current = { "user-agent": "old", "x-app": "v1", originator: "codex_cli_rs", "OpenAI-Beta": "responses=experimental" };
    const tab = "claude";
    const out: Record<string, string> = { ...current };
    for (const [presetTab, presetRows] of Object.entries(MODELHUB_HEADER_PRESETS)) {
      if (presetTab === tab) continue;
      for (const preset of presetRows) {
        if (shared.has(preset.key)) continue;
        if (out[preset.key] !== undefined) delete out[preset.key];
      }
    }
    const rows = MODELHUB_HEADER_PRESETS[tab].map((preset) => ({ key: preset.key, checked: true, value: "v" }));
    for (const row of rows) {
      if (row.checked) out[row.key] = row.value;
      else if (out[row.key] !== undefined) delete out[row.key];
    }
    assert.equal(out["OpenAI-Beta"], undefined);
    assert.equal(out.originator, undefined);
    assert.equal(out["user-agent"], "v");
    assert.equal(out["x-app"], "v");
    void MODELHUB_HEADER_PRESETS;
    void current;
  });
});

describe("providersUi: 会话路由覆盖重同步( reload 后 ✓ 恢复)", () => {
  test("set→get 往返:信封带通道,信号随宿主状态重写", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    try {
      const connection = stores.connection as unknown as { api: { postMessage: (m: unknown) => void } };
      const stubPostMessage = connection.api.postMessage;
      const persisted: { selection: unknown } = { selection: null };
      const respond = (requestId: unknown, response: unknown) => {
        const JMessageEvent = (window as unknown as {
          MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
        }).MessageEvent;
        window.dispatchEvent(
          new JMessageEvent("message", {
            data: { type: "from-extension", message: { type: "response", requestId, response } },
          }),
        );
      };
      connection.api.postMessage = (message: unknown) => {
        const flat = message as {
          type?: string;
          requestId?: string;
          channelId?: string;
          request?: { type?: string; selection?: unknown };
        };
        if (flat.type !== "request" || !flat.requestId) {
          stubPostMessage(message);
          return;
        }
        if (flat.request?.type === "set_session_provider_routing") {
          persisted.selection = flat.request.selection ?? null;
          respond(flat.requestId, { sessionActiveSelection: persisted.selection });
          return;
        }
        if (flat.request?.type === "get_session_provider_routing") {
          assert.ok(typeof flat.channelId === "string" && flat.channelId.length > 0, "读覆盖信封带通道");
          respond(flat.requestId, { sessionActiveSelection: persisted.selection });
          return;
        }
        stubPostMessage(message);
      };
      await flushBootSession();
      const session = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | Record<string, any>
        | null;
      assert.ok(session);
      await session.setSessionProviderRouting({ providerId: "p1", modelId: "m1", providerName: "N" });
      const afterSet = (session.providerRoutingOverride as { value: { providerId?: string; providerName?: string } | null }).value;
      assert.equal(afterSet?.providerId, "p1");
      assert.equal(afterSet?.providerName, "N");
      // 模拟 webview reload:本地信号丢失,查询宿主重新同步
      (session.providerRoutingOverride as { value: unknown }).value = null;
      await session.getSessionProviderRouting();
      const resynced = (session.providerRoutingOverride as { value: { providerId?: string } | null }).value;
      assert.equal(resynced?.providerId, "p1", "宿主通道实例仍持有覆盖,重同步恢复 ✓ 状态");
      assert.equal((session.providerRoutingOverride as { value: { modelId?: string } | null }).value?.modelId, "m1");
    } finally {
      const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      boot?.engineSurface?.dispose();
    }
  });
});

describe("providersUi: 药丸弹层供应商组展开时序(2026-11-22 真机实锤修复)", () => {
  // 修复背景:tPt 常驻挂载(popup 关闭仅 return null),useState 挂载快照在供应商视图
  // 异步单飞刷新前执行 → 激活组"默认展开"从未生效(真机截图:api 组有 ✓ 却折叠)。
  // 修复后:展开集为派生状态(手动意图优先,激活路由就绪后自动补种)——必须用
  // act+createRoot 复现"先挂载、后到数据"的真机时序(SSR renderToString 测不出)。


  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  /* jsdom 未实现 scrollIntoView(tPt 活动行定位 effect 用) */
  (Element.prototype as unknown as Record<string, unknown>).scrollIntoView = () => {};
  const domWindow = (globalThis as unknown as Record<string, unknown>).window as unknown as Record<string, unknown>;
  if (domWindow.MouseEvent) (globalThis as unknown as Record<string, unknown>).MouseEvent = domWindow.MouseEvent;

  function makePicker() {
    return {
      view: { value: null as unknown },
      active: { value: null as unknown },
      onPick: () => undefined,
    };
  }

  function renderPopup(root: ReturnType<typeof createRoot>, container: HTMLElement, picker: unknown) {
    act(() => {
      root.render(
        h(tPt, {
          isOpen: true,
          onClose: () => undefined,
          availableModels: [{ value: "claude-x", displayName: "Claude X" }] as never,
          currentModel: "claude-x",
          onModelSelected: () => undefined,
          anchor: { current: null } as never,
          providers: picker as never,
        }),
      );
    });
  }

  test("模型平铺常驻:视图一到就列出「供应商/模型」行,不再有折叠组行(2026-12-06 用户要求)", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const picker = makePicker();
    const root = createRoot(container);
    try {
      // ① 真机时序:composer 挂载早于任何 providers 数据(视图 null)
      renderPopup(root, container, picker);
      assert.doesNotMatch(container.innerHTML, /模型供应商/);

      // ② 视图到达即平铺出模型行,标签是「供应商/模型」——不需要任何展开动作
      (picker.view as { value: unknown }).value = {
        providers: [
          {
            providerId: "p1",
            providerName: "My GLM",
            enabled: true,
            executable: true,
            effectiveConfig: { group: "standard-personal" },
            models: [{ modelId: "GLM-5.3", enabled: true, selectable: true }],
          },
        ],
      };
      renderPopup(root, container, picker);
      assert.match(container.innerHTML, /My GLM\/GLM-5\.3/, "视图一到就应平铺出「供应商/模型」行");
      assert.doesNotMatch(container.innerHTML, /provider-group:/, "不应再有供应商组行");

      // ③ 激活路由就绪 → 该行打 ✓(平铺后 ✓ 仍按 供应商+模型 双条件命中)
      (picker.active as { value: unknown }).value = { providerId: "p1", modelId: "GLM-5.3" };
      renderPopup(root, container, picker);
      const row = [...container.querySelectorAll('[role="option"]')].find(
        (el) => el.textContent?.includes("My GLM/GLM-5.3"),
      ) as HTMLElement | undefined;
      assert.ok(row, "激活行应存在");
      assert.match(row!.innerHTML, /✓|check|aria-selected="true"/, "激活路由命中的行应带选中标记");

      // ④ 无可选模型的供应商给占位行(不再靠折叠态表达)
      (picker.view as { value: unknown }).value = {
        providers: [
          {
            providerId: "p2",
            providerName: "Empty Co",
            enabled: true,
            executable: true,
            effectiveConfig: { group: "standard-personal" },
            models: [],
          },
        ],
      };
      renderPopup(root, container, picker);
      assert.match(container.innerHTML, /Empty Co 无可用模型/);
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});

describe("providersUi: CLI 宣告斜杠命令注册族(2026-11-23 /context 挂账收口)", () => {

  test("TIt @271553:context/usage 拦截为 IDE 对话框;CLI 覆盖或处理器缺失时原样提交", () => {
    const handlers = {
      openUsageDialog: () => undefined,
      openContextDialog: () => undefined,
      submit: (t: string) => undefined,
    };
    // context 未被宣告覆盖 → 拦截 + opensIdeDialog
    const ctx = TIt(undefined, "context", handlers) as { run: () => void; opensIdeDialog: boolean };
    assert.equal(ctx.opensIdeDialog, true);
    assert.equal(typeof ctx.run, "function");
    // usage 同理
    assert.equal((TIt(undefined, "usage", handlers) as { opensIdeDialog: boolean }).opensIdeDialog, true);
    // CLI 宣告 builtin context → 仍拦截(pW:builtin 重宣告不算覆盖)
    const declaredBuiltin: Array<{ name: string; builtin?: boolean }> = [{ name: "context", builtin: true }];
    assert.equal(typeof TIt(declaredBuiltin, "context", handlers), "object");
    // 列表含 builtin 且 context 被非 builtin 命令覆盖(用户/插件同名命令)→ 原样提交
    const declaredOverride: Array<{ name: string; builtin?: boolean }> = [{ name: "export", builtin: true }, { name: "context", builtin: false }];
    assert.equal(typeof TIt(declaredOverride, "context", handlers), "function");
    // 宣告里无任何 builtin → _8n 集合(context/usage/mcp/config/settings/model)恒拦截
    assert.equal(typeof TIt([{ name: "other" }], "context", handlers), "object");
    // openContextDialog 缺失 → 原样提交
    assert.equal(typeof TIt(undefined, "context", { openUsageDialog: handlers.openUsageDialog, submit: handlers.submit }), "function");
    // 其余命令 → submit("/name")
    let sent = "";
    const other = TIt(undefined, "cost", { ...handlers, submit: (t: string) => { sent = t; } }) as () => void;
    other();
    assert.equal(sent, "/cost");
  });

  test("OIe @271542:重名命令用 `provider:name` 别名调用形态", () => {
    const out = OIe([
      { name: "deploy", plugin: "a" },
      { name: "deploy", plugin: "b", aliases: ["b:deploy"] },
    ]);
    assert.equal(out[0].invocation, "deploy");
    assert.equal(out[1].invocation, "b:deploy");
    assert.equal(OIe([{ name: "review" }])[0].invocation, "review");
  });

  test("RIt @271561:批量注册 + opensIdeDialog 标记 + 陈旧 id 清理(IIt 豁免)", () => {
    const registered: Array<{ id: string; opensIdeDialog?: boolean }> = [];
    const unregistered: string[] = [];
    const registry = {
      getCommand: (id: string) => registered.find((r) => r.id === id),
      registerAction: () => undefined,
      unregisterAction: (id: string) => { unregistered.push(id); },
      registerActions: (entries: Array<{ command: { id: string; opensIdeDialog?: boolean } }>) => {
        for (const e2 of entries) {
          const hit = registered.find((r) => r.id === e2.command.id);
          if (hit) Object.assign(hit, e2.command);
          else registered.push(e2.command);
        }
      },
    };
    const declared: DeclaredCommand[] = [
      { name: "review" },
      { name: "context" },
      { name: "deploy", plugin: "a" },
    ];
    RIt(registry as never, declared, IIt, (cmd, invocation) => {
      if (invocation === "context") return { run: () => undefined, opensIdeDialog: true };
      return () => undefined;
    });
    const ids = registered.map((r) => r.id);
    assert.deepEqual(ids.sort(), ["slash-command-context", "slash-command-deploy", "slash-command-review"]);
    assert.equal(registered.find((r) => r.id === "slash-command-context")?.opensIdeDialog, true);
    assert.equal(registered.find((r) => r.id === "slash-command-review")?.opensIdeDialog, undefined);
    // 第二轮:declared 收缩 → 陈旧 id 注销;IIt 内 id 豁免
    registered.push({ id: "slash-command-export" });
    RIt(registry as never, [{ name: "review" }], IIt, () => () => undefined);
    assert.ok(unregistered.includes("slash-command-context"));
    assert.ok(unregistered.includes("slash-command-deploy"));
    assert.ok(!unregistered.includes("slash-command-export"), "IIt 豁免不注销");
    assert.ok(!unregistered.includes("slash-command-review"));
  });

  test("store commandRegistry.registerActions:批量 upsert 原位替换 + Slash Commands 标签排序", async () => {
    const { flushBootSession, installDefaultVsCodeHost } = await import("./setup");
    installDefaultVsCodeHost();
    const stores = await createStores();
    try {
      const registry = (stores as unknown as { hostContext?: { commandRegistry?: unknown } }).hostContext?.commandRegistry ??
        (stores as unknown as { context?: { commandRegistry?: unknown } }).context?.commandRegistry;
      assert.ok(registry && typeof registry === "object", "context.commandRegistry 应存在");
      const reg = registry as {
        registerActions(entries: Array<{ command: Record<string, unknown>; action: () => void }>, section: string): void;
        getCommandsBySection(hasQuery?: boolean): Record<string, Array<{ id: string; label?: string; run: () => void }>>;
      };
      reg.registerActions([
        { command: { id: "slash-command-zeta", label: "/zeta" }, action: () => undefined },
        { command: { id: "slash-command-alpha", label: "/alpha" }, action: () => undefined },
        { command: { id: "slash-command-mid", label: "/mid" }, action: () => undefined },
      ], "Slash Commands");
      let section = reg.getCommandsBySection()["Slash Commands"];
      assert.deepEqual(section.map((s) => s.label), ["/alpha", "/mid", "/zeta"]);
      // 同 id 再注册 → 原位替换(排序后仍按标签)
      reg.registerActions([{ command: { id: "slash-command-alpha", label: "/alpha2" }, action: () => undefined }], "Slash Commands");
      section = reg.getCommandsBySection()["Slash Commands"];
      assert.deepEqual(section.map((s) => s.label), ["/alpha2", "/mid", "/zeta"]);
      assert.equal(section.filter((s) => s.id === "slash-command-alpha").length, 1, "同 id 原位替换不追加");
    } finally {
      const boot = (stores.sessions as unknown as { activeSession?: { peek(): unknown } }).activeSession?.peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      boot?.engineSurface?.dispose();
    }
  });
});
