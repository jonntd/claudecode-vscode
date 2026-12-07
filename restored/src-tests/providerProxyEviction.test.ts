/**
 * 后端单元测试 —— 翻译代理淘汰(端口/旧密钥防泄漏) + 上下文上限 400 诊断日志。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { ProviderHostRuntime } from "../src/modelProviders/runtime";
import { createTranslationProxy } from "../src/modelProviders/translationProxy";
import { ModelConfig } from "../src/modelProviders";

function completeModelData() {
  return ModelConfig.fromData({
    enabled: true,
    properties: {
      requiresMfjsToolSchema: false,
      contextWindow: 128000,
      inputFormat: {
        supportsText: true,
        supportsImage: false,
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
    },
  }).toJSON();
}

function listenMockUpstream(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void,
): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer(handler);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${addr.port}/v1`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

function httpPost(
  url: string,
  body: string,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      url,
      { method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

test("切换/编辑供应商后未引用的旧代理被淘汰释放端口，且活跃代理继续可用", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "proxy-evict-"));
  const configPath = path.join(dir, "provider_config.json");
  const runtime = new ProviderHostRuntime({ configPath, pollingIntervalMs: false });
  try {
    await runtime.start();
    const created1 = await runtime.settingsFacade.createPersonalProvider({ providerName: "P1" });
    const p1 = created1.providerId;
    await runtime.settingsFacade.savePersonalProviderOverlay(
      p1,
      {
        group: "standard-personal",
        api: { type: "openai-chat-completions", baseUrl: "https://one.example.test/v1" },
        access: { type: "api-key", apiKey: "sk-secret-one" },
      },
      { providerName: "P1" },
    );
    await runtime.settingsFacade.addPersonalModel(p1, "m1", completeModelData());
    await runtime.setActiveModelSelection({ providerId: p1, modelId: "m1" });
    const firstSnap = runtime.getActiveRoutingSnapshot();
    assert.ok(firstSnap?.proxyBaseUrl, "首个 OpenAI 供应商分配本地代理");
    const firstUrl = firstSnap.proxyBaseUrl!;

    // 修改 API key → 生成新代理，旧代理成为未引用候选
    await runtime.settingsFacade.savePersonalProviderOverlay(
      p1,
      {
        group: "standard-personal",
        api: { type: "openai-chat-completions", baseUrl: "https://one.example.test/v1" },
        access: { type: "api-key", apiKey: "sk-secret-two" },
      },
      { providerName: "P1" },
    );
    await runtime.setActiveModelSelection({ providerId: p1, modelId: "m1" });
    const secondSnap = runtime.getActiveRoutingSnapshot();
    assert.ok(secondSnap?.proxyBaseUrl);
    assert.notEqual(secondSnap!.proxyBaseUrl, firstUrl, "密钥变更后换用新代理实例");

    // 宽限期到期淘汰：旧代理关闭，新代理保持存活
    const closed = await runtime.pruneUnusedTranslationProxies(0);
    assert.equal(closed, 1, "旧的未引用代理应被关闭 1 个");
    const activeCheck = await httpPost(`${secondSnap!.proxyBaseUrl}/v1/messages/count_tokens`, '{"messages":[]}');
    assert.equal(activeCheck.status, 200, "当前激活代理仍正常服务");
    await assert.rejects(
      () => httpPost(`${firstUrl}/v1/messages/count_tokens`, '{"messages":[]}'),
      "已淘汰旧代理端口应拒绝连接",
    );
  } finally {
    runtime.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("在途请求期间绝不关闭代理（即使未被当前路由引用）", async () => {
  const upstream = await listenMockUpstream((_req, res) => {
    // 故意挂起响应，等测试释放
    setTimeout(() => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "1", choices: [{ finish_reason: "stop", message: { content: "ok" } }] }));
    }, 120);
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "proxy-inflight-"));
  const configPath = path.join(dir, "provider_config.json");
  const runtime = new ProviderHostRuntime({ configPath, pollingIntervalMs: false });
  try {
    await runtime.start();
    const { providerId } = await runtime.settingsFacade.createPersonalProvider({ providerName: "P" });
    await runtime.settingsFacade.savePersonalProviderOverlay(
      providerId,
      {
        group: "standard-personal",
        api: { type: "openai-chat-completions", baseUrl: upstream.url },
        access: { type: "api-key", apiKey: "sk-1" },
      },
      { providerName: "P" },
    );
    await runtime.settingsFacade.addPersonalModel(providerId, "m1", completeModelData());
    await runtime.setActiveModelSelection({ providerId, modelId: "m1" });
    const oldUrl = runtime.getActiveRoutingSnapshot()!.proxyBaseUrl!;

    // 发起一个在途请求，在其返回前切换供应商
    const inFlightReq = httpPost(
      `${oldUrl}/v1/messages`,
      JSON.stringify({ model: "m1", messages: [{ role: "user", content: "hi" }] }),
    );
    await new Promise((r) => setTimeout(r, 20));
    await runtime.setActiveModelSelection(null);
    const closedDuringFlight = await runtime.pruneUnusedTranslationProxies(0);
    assert.equal(closedDuringFlight, 0, "有在途请求的代理不得提前关闭");

    const resp = await inFlightReq;
    assert.equal(resp.status, 200, "在途请求完整收到 200 响应");

    const closedAfterFlight = await runtime.pruneUnusedTranslationProxies(0);
    assert.equal(closedAfterFlight, 1, "请求结束后再次裁剪可安全关闭");
  } finally {
    runtime.dispose();
    await upstream.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("上游 400 超长上下文错误在代理日志面暴露真实上限 token 数", async () => {
  const upstream = await listenMockUpstream((_req, res) => {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        error: {
          message: "The input (277575 tokens) is longer than the model's context length (262144 tokens).",
        },
      }),
    );
  });
  const logs: string[] = [];
  const proxy = await createTranslationProxy((m) => logs.push(m));
  try {
    proxy.setUpstream({ apiType: "openai-chat-completions", baseUrl: upstream.url, apiKey: "sk-test" });
    const resp = await httpPost(
      `${proxy.url}/v1/messages`,
      JSON.stringify({ model: "qwen", messages: [{ role: "user", content: "hi" }] }),
    );
    assert.equal(resp.status, 400);
    assert.ok(
      logs.some((l) => l.includes("262144") && l.includes("contextWindow")),
      `日志应提示真实上限 262144 与 contextWindow 建议，实际: ${JSON.stringify(logs)}`,
    );
  } finally {
    await proxy.close();
    await upstream.close();
  }
});
