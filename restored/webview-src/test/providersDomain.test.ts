/**
 * providersDomain.test —— 自定义模型供应商领域层纯函数测试(有意添加,非原版)。
 *
 * 覆盖:_routingEnv 注入语义 / resolveOwnedOrder 排序归一 / ProviderConfig overlay+parse 往返 /
 * ModelConfigRules 精确规则族 / codec+repository 落盘往返 / ProviderHostRuntime 全链
 * (创建→保存→加模型→Registry→激活选择→路由解析→env 注入)。
 * 全程临时目录 + pollingIntervalMs:false,dispose 收尾,不留定时器句柄。
 */
import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "path";
import {
  applyProviderRoutingEnv,
  buildProviderRoutingSettingsJson,
  resolveOwnedOrder,
  parseProviderConfig,
  parseModelConfig,
  parsePersonalModelConfigRules,
  ModelConfig,
  ModelConfigRules,
  ProviderConfig,
  ProviderConfigMap,
  ProviderApiConfig,
  ApiKeyAccessConfig,
  encodeProviderConfigFile,
  decodeProviderConfigFile,
  type ProviderRoutingResolution,
} from "../../src/modelProviders";
import {
  resolveEndpointUrl,
  resolveEnhanceUpstream,
  extractMarkedResponse,
  sanitizeEnhancedPrompt,
  enhancePromptText,
  type EnhanceRegistryProvider,
} from "../../src/modelProviders/promptEnhance";
import { validateModelSelectionOptions } from "../../src/modelProviders/registry";
// runtime 不进桶导出(宿主装配层),测试直接引。
import { ProviderHostRuntime } from "../../src/modelProviders/runtime";

/** 完整 ModelConfig 的裸数据形状(facade/parse 边界用);Overlay 实例用 ModelConfig.fromData 包装。 */
function completeModelConfigData() {
  return {
    enabled: true,
    properties: {
      requiresMfjsToolSchema: false,
      contextWindow: 200000,
      inputFormat: {
        supportsText: true,
        supportsImage: true,
        supportsVideo: false,
        supportsAudio: false,
        supportsPdf: false,
      },
      outputFormat: { supportsText: true },
      supportsToolCall: true,
      supportsJsonSchemaOutput: false,
      supportsNativeWebSearch: false,
      supportsMidConversationSystem: true,
    },
    optionSpecs: {
      reasoningLevel: {
        values: ["low", "high"],
        map: "reasoningLevel == 'low' ? {'budget': 4096} : {'budget': 16384}",
      },
      maxOutputTokens: {
        max: 16384,
        map: "maxOutputTokens <= 4096 ? {'max_tokens': maxOutputTokens} : {'max_tokens': 16384}",
      },
    },
  } as const;
}

function completeModelConfig(): ModelConfig {
  return ModelConfig.fromData(completeModelConfigData());
}

describe("providersDomain: routingEnv", () => {
  test("anthropic-messages 直注:BASE_URL/AUTH_TOKEN/MODEL,清 API_KEY", () => {
    const env: NodeJS.ProcessEnv = { ANTHROPIC_API_KEY: "stale", PATH: "/bin" };
    const routing: ProviderRoutingResolution = {
      providerId: "p1",
      modelId: "GLM-5.3",
      apiType: "anthropic-messages",
      baseUrl: "https://api.z.ai/api/anthropic/",
      apiKey: "sk-test",
    };
    applyProviderRoutingEnv(env, routing);
    assert.equal(env.ANTHROPIC_BASE_URL, "https://api.z.ai/api/anthropic");
    assert.equal(env.ANTHROPIC_AUTH_TOKEN, "sk-test");
    assert.equal(env.ANTHROPIC_MODEL, "GLM-5.3");
    assert.equal(env.ANTHROPIC_API_KEY, undefined);
    // 未给 contextWindow:必须留空,否则 CLI 窗口源从 unknown-model 掉到 auto,本地会话跳过压缩
    assert.equal(env.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT, undefined);
    assert.equal(env.CLAUDE_CODE_MAX_CONTEXT_TOKENS, undefined);
    assert.equal(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW, undefined);
    assert.equal(env.PATH, "/bin");

    // contextWindow 正值时注入 CLAUDE_CODE_MAX_CONTEXT_TOKENS
    const envWithWindow: NodeJS.ProcessEnv = {};
    applyProviderRoutingEnv(envWithWindow, { ...routing, contextWindow: 128000 });
    assert.equal(envWithWindow.CLAUDE_CODE_MAX_CONTEXT_TOKENS, "128000");
    // 显式窗口已钉死 env 源,此时才屏蔽未知模型告警(无副作用)
    assert.equal(envWithWindow.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT, "1");
    // 主动压缩窗口 = 窗口 − 32000 输出预留
    assert.equal(envWithWindow.CLAUDE_CODE_AUTO_COMPACT_WINDOW, "96000");

    // anthropic-messages 智能剥离多余的 /v1、/messages、/v1/messages 后缀
    for (const rawUrl of [
      "https://api.example.com/v1",
      "https://api.example.com/v1/",
      "https://api.example.com/v1/messages",
      "https://api.example.com/messages/",
    ]) {
      const normalizedEnv: NodeJS.ProcessEnv = {};
      applyProviderRoutingEnv(normalizedEnv, { ...routing, baseUrl: rawUrl });
      assert.equal(normalizedEnv.ANTHROPIC_BASE_URL, "https://api.example.com");
    }
  });

  test("resolution 缺失 → env 零改动;openai 无代理 → fail-closed 抛错", () => {
    const env: NodeJS.ProcessEnv = {};
    applyProviderRoutingEnv(env, undefined);
    assert.equal(env.ANTHROPIC_BASE_URL, undefined);
    const openai: ProviderRoutingResolution = {
      providerId: "p2",
      modelId: "deepseek-chat",
      apiType: "openai-chat-completions",
      baseUrl: "https://api.deepseek.com/v1",
      apiKey: "sk-x",
    };
    assert.throws(() => applyProviderRoutingEnv({} as NodeJS.ProcessEnv, openai), /翻译代理/);
    // 有代理地址时 openai 也注入(指向代理)
    applyProviderRoutingEnv(env, { ...openai, proxyBaseUrl: "http://127.0.0.1:9/" });
    assert.equal(env.ANTHROPIC_BASE_URL, "http://127.0.0.1:9");
    assert.equal(env.ANTHROPIC_MODEL, "deepseek-chat");
  });

  test("buildProviderRoutingSettingsJson: 仅在激活路由时生成 --settings 覆盖 JSON", () => {
    assert.equal(buildProviderRoutingSettingsJson(undefined), undefined);

    const jsonText = buildProviderRoutingSettingsJson({
      providerId: "p1",
      modelId: "nv-glm-5.3-flash",
      apiType: "anthropic-messages",
      baseUrl: "https://api.example.com/v1/",
      apiKey: "sk-third",
      contextWindow: 200000,
    });
    assert.ok(jsonText);
    const parsed = JSON.parse(jsonText) as { env: Record<string, string> };
    assert.equal(parsed.env.ANTHROPIC_BASE_URL, "https://api.example.com");
    assert.equal(parsed.env.ANTHROPIC_AUTH_TOKEN, "sk-third");
    assert.equal(parsed.env.ANTHROPIC_API_KEY, "");
    assert.equal(parsed.env.ANTHROPIC_MODEL, "nv-glm-5.3-flash");
    assert.equal(parsed.env.ANTHROPIC_DEFAULT_HAIKU_MODEL, "nv-glm-5.3-flash");
    assert.equal(parsed.env.ANTHROPIC_DEFAULT_SONNET_MODEL, "nv-glm-5.3-flash");
    assert.equal(parsed.env.ANTHROPIC_DEFAULT_OPUS_MODEL, "nv-glm-5.3-flash");
    assert.equal(parsed.env.CLAUDE_CODE_SUBAGENT_MODEL, "nv-glm-5.3-flash");
    assert.equal(parsed.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS, "200000");
    assert.equal(parsed.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW, "168000");
    assert.equal(parsed.env.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT, "1");

    // 未配置 contextWindow:不得带任何窗口相关键——让 CLI 走 unknown-model 分支按默认 200000 压缩
    const noWindowText = buildProviderRoutingSettingsJson({
      providerId: "p1",
      modelId: "amd-DeepSeek-V4-Flash",
      apiType: "anthropic-messages",
      baseUrl: "https://api.example.com",
      apiKey: "sk-third",
    });
    assert.ok(noWindowText);
    const noWindow = (JSON.parse(noWindowText) as { env: Record<string, string> }).env;
    assert.equal(noWindow.CLAUDE_CODE_MAX_CONTEXT_TOKENS, undefined);
    assert.equal(noWindow.CLAUDE_CODE_AUTO_COMPACT_WINDOW, undefined);
    assert.equal(noWindow.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT, undefined);
    assert.equal(noWindow.ANTHROPIC_MODEL, "amd-DeepSeek-V4-Flash");

    assert.throws(
      () =>
        buildProviderRoutingSettingsJson({
          providerId: "p2",
          modelId: "deepseek-chat",
          apiType: "openai-chat-completions",
          baseUrl: "https://api.deepseek.com/v1",
          apiKey: "sk-x",
        }),
      /翻译代理/,
    );
  });
});

describe("providersDomain: resolveOwnedOrder", () => {
  test("未排序 builtin 在前、已排序居中、未排序 personal 在后,去重保序", () => {
    // 语义:requested 去重∩成员后按请求序原位排;未排序 builtin 前置、未排序 personal 后置(ghost 剔除)。
    assert.deepEqual(
      resolveOwnedOrder(["b2", "b1", "b2"], ["p1", "b1", "p2"], ["p2", "b1", "ghost"]),
      ["b2", "p2", "b1", "p1"],
    );
  });
});

describe("providersDomain: ProviderConfig overlay + parse", () => {
  test("字段级覆盖与完整校验", () => {
    const base = parseProviderConfig({
      group: "standard-personal",
      access: { type: "api-key", apiKey: "sk-a" },
      api: { type: "anthropic-messages", baseUrl: "https://a.example.com" },
    });
    const next = new ProviderConfig({ api: new ProviderApiConfig({ type: "openai-chat-completions" }) });
    const merged = base.overlay(next);
    assert.equal(merged.access?.toJSON().apiKey, "sk-a");
    assert.equal(merged.api?.toJSON().type, "openai-chat-completions");
    assert.equal(merged.api?.toJSON().baseUrl, "https://a.example.com");
    const issues = merged.validateComplete(["p"]);
    assert.deepEqual(issues, []);
    const incomplete = new ProviderConfig({ access: new ApiKeyAccessConfig({}) });
    assert.ok(incomplete.validateComplete(["p"]).some((issue) => issue.code === "required-field-missing"));
  });
});

describe("providersDomain: ModelConfigRules", () => {
  test("setExact/getExact/rename/delete + personalJSON 往返", () => {
    const model = completeModelConfig();
    let rules = new ModelConfigRules();
    rules = rules.setExact("prov", "m1", model);
    assert.ok(rules.getExact("prov", "m1"));
    rules = rules.setExact("prov", "m2", model, true);
    rules = rules.renameExactModel("prov", "m2", "m3");
    // rename 保身份换 modelId:精确规则连同 config 一起迁移。
    assert.ok(rules.getExact("prov", "m3"));
    assert.equal(rules.getExact("prov", "m2"), undefined);
    assert.ok(rules.getExactRule("prov", "m3"));
    const json = rules.toPersonalJSON();
    const back = parsePersonalModelConfigRules(json);
    assert.deepEqual(back.getExact("prov", "m1")?.toJSON(), model.toJSON());
    rules = rules.deleteExact("prov", "m1");
    assert.equal(rules.getExact("prov", "m1"), undefined);
    assert.ok(parseModelConfig(model.toJSON()));
  });
});

describe("providersDomain: codec 往返", () => {
  test("encode→decode 同构,规范形态稳定", () => {
    const layer = {
      providers: new ProviderConfigMap([["p1", new ProviderConfig({ group: "standard-personal" })]]),
      models: new ModelConfigRules(),
      providerOrder: ["p1"],
    };
    const encoded = encodeProviderConfigFile(layer);
    assert.equal(encoded.schemaVersion, 1);
    const decoded = decodeProviderConfigFile(JSON.parse(JSON.stringify(encoded)));
    assert.deepEqual(decoded.providers.toJSON(), layer.providers.toJSON());
    assert.deepEqual(decoded.providerOrder, ["p1"]);
    const encoded2 = encodeProviderConfigFile(decoded);
    assert.equal(JSON.stringify(encoded), JSON.stringify(encoded2));
  });
});

describe("providersDomain: ProviderHostRuntime 全链", () => {
  test("创建→保存→加模型→Registry 可执行→激活→路由解析→env 注入→落盘文件", async () => {
    const dir = mkdtempSync(join(tmpdir(), "providers-test-"));
    const configPath = join(dir, "provider_config.json");
    const runtime = new ProviderHostRuntime({ configPath, pollingIntervalMs: false });
    const sessionKeyA = { channelId: "st-test-a" };
    try {
      await runtime.start();
      const creation = await runtime.settingsFacade.createPersonalProvider({
        providerName: "My GLM",
      });
      assert.ok(creation.providerId);
      const providerId = creation.providerId;
      await runtime.settingsFacade.savePersonalProviderOverlay(
        providerId,
        {
          group: "standard-personal",
          access: { type: "api-key", apiKey: "sk-test-1" },
          api: { type: "anthropic-messages", baseUrl: "https://api.z.ai/api/anthropic" },
        },
        { providerName: "My GLM" },
      );
      await runtime.settingsFacade.addPersonalModel(providerId, "GLM-5.3", completeModelConfig().toJSON());

      const view = runtime.settingsFacade.getView();
      const row = view.providers.find((provider) => provider.providerId === providerId);
      assert.ok(row, "设置视图应包含新 Provider");
      assert.equal(row.executable, true, "完整配置应可执行");
      const model = row.models.find((entry) => entry.modelId === "GLM-5.3");
      assert.ok(model);
      assert.equal(model.enabled, true);

      await runtime.setActiveModelSelection({ providerId, modelId: "GLM-5.3" });
      const routing = await runtime.resolveActiveRouting();
      assert.ok(routing);
      assert.equal(routing.apiType, "anthropic-messages");
      assert.equal(routing.baseUrl, "https://api.z.ai/api/anthropic");
      assert.equal(routing.apiKey, "sk-test-1");
      assert.equal(routing.modelId, "GLM-5.3");

      const env: NodeJS.ProcessEnv = { ANTHROPIC_API_KEY: "stale" };
      runtime.applyRoutingEnvSync(env);
      assert.equal(env.ANTHROPIC_BASE_URL, "https://api.z.ai/api/anthropic");
      assert.equal(env.ANTHROPIC_AUTH_TOKEN, "sk-test-1");
      assert.equal(env.ANTHROPIC_MODEL, "GLM-5.3");
      assert.equal(env.ANTHROPIC_API_KEY, undefined);

      // 失效选择 → 无路由
      await runtime.setActiveModelSelection({ providerId, modelId: "nope" });
      assert.equal(await runtime.resolveActiveRouting(), undefined);
      const cleanEnv: NodeJS.ProcessEnv = {};
      runtime.applyRoutingEnvSync(cleanEnv);
      assert.equal(cleanEnv.ANTHROPIC_BASE_URL, undefined);

      // 会话级覆盖(incipit per-window 语义):会话键优先于全局;其他键/无键回落全局缓存
      const globalSelection = { providerId, modelId: "GLM-5.3" };
      await runtime.setActiveModelSelection(globalSelection);
      // 照 ZCodium completeNewModelSelection:不带档位的选择自动补最高档(真机实证:药丸 pick
      // 不带 options 会被 reasoning-level-missing 拒收=「选择不了」的线上根因)
      await runtime.setSessionRouting(sessionKeyA, { providerId, modelId: "GLM-5.3" });
      const completedSnapshot = runtime.getActiveRoutingSnapshot(sessionKeyA);
      assert.ok(completedSnapshot);
      await runtime.setSessionRouting(sessionKeyA, { providerId, modelId: "GLM-5.3", options: { reasoningLevel: "high" } });
      const sessionEnv: NodeJS.ProcessEnv = {};
      runtime.applyRoutingEnvSync(sessionEnv, sessionKeyA);
      assert.equal(sessionEnv.ANTHROPIC_MODEL, "GLM-5.3");
      assert.equal(runtime.getActiveRoutingSnapshot(sessionKeyA)?.modelId, "GLM-5.3");
      // 无键回落全局
      const globalEnv2: NodeJS.ProcessEnv = {};
      runtime.applyRoutingEnvSync(globalEnv2);
      assert.equal(globalEnv2.ANTHROPIC_MODEL, "GLM-5.3");
      // 清除会话覆盖 → 回落全局
      await runtime.setSessionRouting(sessionKeyA, null);
      const afterClear: NodeJS.ProcessEnv = {};
      runtime.applyRoutingEnvSync(afterClear, sessionKeyA);
      assert.equal(afterClear.ANTHROPIC_MODEL, "GLM-5.3");
      void globalSelection;

      // 落盘形状:schemaVersion 1 信封 + defaultModelSelection 被清除语义保留为未写
      assert.ok(existsSync(configPath));
      const onDisk = JSON.parse(readFileSync(configPath, "utf8"));
      assert.equal(onDisk.schemaVersion, 1);
      assert.ok(Array.isArray(onDisk.config.providerConfigRules.providerRules));
    } finally {
      runtime.dispose();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("promptEnhance：端点 URL 规范化与响应标记抽取清洗", async () => {
    // 1. Anthropic 路径规范化
    assert.equal(resolveEndpointUrl("https://api.unreal.dpdns.org", true), "https://api.unreal.dpdns.org/v1/messages");
    assert.equal(resolveEndpointUrl("https://api.unreal.dpdns.org/v1", true), "https://api.unreal.dpdns.org/v1/messages");
    assert.equal(resolveEndpointUrl("https://api.unreal.dpdns.org/v1/messages", true), "https://api.unreal.dpdns.org/v1/messages");

    // 2. OpenAI 路径规范化
    assert.equal(resolveEndpointUrl("https://api.openai.com", false), "https://api.openai.com/v1/chat/completions");
    assert.equal(resolveEndpointUrl("https://api.openai.com/v1", false), "https://api.openai.com/v1/chat/completions");
    assert.equal(resolveEndpointUrl("https://api.openai.com/chat/completions", false), "https://api.openai.com/chat/completions");

    // 2b. OpenAI Responses 方言(openai-responses 供应商必须打 /v1/responses,
    //     走 chat/completions 对只提供 Responses API 的网关必然 404 → 增强静默返回原文)
    assert.equal(resolveEndpointUrl("https://gw.example.com", false, true), "https://gw.example.com/v1/responses");
    assert.equal(resolveEndpointUrl("https://gw.example.com/v1", false, true), "https://gw.example.com/v1/responses");
    assert.equal(resolveEndpointUrl("https://gw.example.com/responses", false, true), "https://gw.example.com/responses");
    // 第三参默认 false → 不传时仍是 chat/completions(不破坏既有调用)
    assert.equal(resolveEndpointUrl("https://gw.example.com", false), "https://gw.example.com/v1/chat/completions");

    // 3. BEGIN/END RESPONSE 标记抽取
    const marked = `思考过程...\n### BEGIN RESPONSE ###\n优化后的清晰提示词\n### END RESPONSE ###\n其他多余文字`;
    assert.equal(extractMarkedResponse(marked), "优化后的清晰提示词");

    // 4. sanitize 剥离引导语
    const sanitized = sanitizeEnhancedPrompt("Here is an enhanced version of the original instruction: 实现快速排序", "实现快速排序");
    assert.equal(sanitized, "实现快速排序");

    // 5. 短文本不变返回
    const shortRes = await enhancePromptText("a", null);
    assert.equal(shortRes.unchanged, true);

    // 6. 无上游时保持原文 unchanged（不塞入死模板）
    const fallbackRes = await enhancePromptText("分析日志并找出内存泄漏点", null);
    assert.equal(fallbackRes.unchanged, true);
    assert.equal(fallbackRes.text, "分析日志并找出内存泄漏点");
  });

  test("resolveEnhanceUpstream：Registry/view 两形状上游解析（修复 2026-11-22）", () => {
    // settings view 形状(ProviderSettingsProviderView):配置键是 effectiveConfig,model 键是 modelId
    const viewProvider: EnhanceRegistryProvider = {
      providerId: "new-provider",
      effectiveConfig: {
        access: { type: "api-key", apiKey: "sk-test-123" },
        api: { type: "openai-chat-completions", baseUrl: "https://api.example.com/v1", headers: { "X-Mock-Header": "sim" } },
      },
      models: [{ modelId: "KY-deepseek-v4-flash-1017" }, { modelId: "sensenova-glm-5.2" }],
    };
    // ① 会话透传裸 modelId 精确匹配
    const hit = resolveEnhanceUpstream([viewProvider], "KY-deepseek-v4-flash-1017", null);
    assert.deepEqual(hit, {
      baseUrl: "https://api.example.com/v1",
      apiKey: "sk-test-123",
      modelId: "KY-deepseek-v4-flash-1017",
      apiType: "openai-chat-completions",
      headers: { "X-Mock-Header": "sim" },
    });
    // ①' 带前缀复合 id 剥前缀匹配
    const composite = resolveEnhanceUpstream([viewProvider], "new-provider/sensenova-glm-5.2", null);
    assert.equal(composite?.modelId, "sensenova-glm-5.2");
    assert.equal(composite?.baseUrl, "https://api.example.com/v1");

    // ② Registry Provider 形状(配置键是 config)
    const registryProvider: EnhanceRegistryProvider = {
      providerId: "p2",
      config: { access: { type: "api-key", apiKey: "k2" }, api: { type: "anthropic-messages", baseUrl: "https://gw.example.com" } },
      models: [{ modelId: "glm-5.3" }],
    };
    const hit2 = resolveEnhanceUpstream([registryProvider], "glm-5.3", null);
    assert.equal(hit2?.apiType, "anthropic-messages");

    // ③ 会话模型未命中 → 回落 activeSelection 所在 provider
    const miss = resolveEnhanceUpstream([viewProvider], "claude-sonnet-4-5", { providerId: "new-provider", modelId: "sensenova-glm-5.2" });
    assert.equal(miss?.modelId, "sensenova-glm-5.2");

    // ④ 都没有 → null(enhancePromptText 无上游保持原文)
    assert.equal(resolveEnhanceUpstream([viewProvider], "claude-sonnet-4-5", null), null);
    assert.equal(resolveEnhanceUpstream([], "glm-5.3", null), null);
    assert.equal(resolveEnhanceUpstream([viewProvider], undefined, null), null);

    // ⑤ 命中模型但 provider 无 baseUrl → 该 provider 跳过,回落 activeSelection/其余
    const noBase: EnhanceRegistryProvider = { providerId: "p3", effectiveConfig: { access: { type: "api-key" }, api: { type: "openai-chat-completions" } }, models: [{ modelId: "m1" }] };
    assert.equal(resolveEnhanceUpstream([noBase], "m1", null), null);
  });

  test("validateModelSelectionOptions：空档位表放行（修复 reasoning-level-missing 挡激活）", () => {
    const selection = { providerId: "new-provider", modelId: "KY-deepseek-v4-flash-1017" };
    // 空档位表(手动模型未配置 reasoning)→ ok,不再挂 reasoning-level-missing
    assert.deepEqual(
      validateModelSelectionOptions(
        { config: { optionSpecs: { reasoningLevel: { values: [] } } } },
        selection,
      ),
      { ok: true },
    );
    // 非空档位表 + 缺 options → 仍拒绝(原语义保留)
    assert.equal(
      validateModelSelectionOptions(
        { config: { optionSpecs: { reasoningLevel: { values: ["standard", "thinking"] } } } },
        selection,
      ).ok,
      false,
    );
    // 非空档位表 + 合法档位 → ok(原语义保留)
    assert.deepEqual(
      validateModelSelectionOptions(
        { config: { optionSpecs: { reasoningLevel: { values: ["standard", "thinking"] } } } },
        { ...selection, options: { reasoningLevel: "thinking" } },
      ),
      { ok: true },
    );
  });

  test("promptEnhance：本地 HTTP 上游端到端(headers 转发 + openai 方言 + 标记抽取)", async () => {
    const { createServer } = await import("node:http");
    const seen: { auth?: string; mockHeader?: string; model?: string } = {};
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", () => {
        seen.auth = String(req.headers.authorization ?? "");
        seen.mockHeader = String(req.headers["x-mock-header"] ?? "");
        try { seen.model = String(JSON.parse(body).model ?? ""); } catch { /* ignore */ }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({
          choices: [{ message: { content: "### BEGIN RESPONSE ###\n增强后的提示词正文\n### END RESPONSE ###" } }],
        }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    try {
      const res = await enhancePromptText("实现快速排序", {
        baseUrl: `http://127.0.0.1:${port}`,
        apiKey: "sk-local-1",
        modelId: "mock-model",
        apiType: "openai-chat-completions",
        headers: { "X-Mock-Header": "sim" },
      });
      assert.equal(res.unchanged, undefined);
      assert.equal(res.text, "增强后的提示词正文");
      assert.equal(seen.auth, "Bearer sk-local-1");
      assert.equal(seen.mockHeader, "sim"); // provider 模拟头被转发(ZCodium 请求头模拟)
      assert.equal(seen.model, "mock-model");
      assert.ok(seen.model !== undefined);
    } finally {
      server.close();
    }
  });
});
