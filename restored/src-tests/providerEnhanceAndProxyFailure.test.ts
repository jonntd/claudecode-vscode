/**
 * 后端单元测试 —— 提示词增强的上游名单对齐 + 翻译代理 chat 方言的失败分支。
 *
 * 发现 1(名单不同源):resolveEnhanceUpstream 遍历的是 settings view 的 providers,
 *   而那份视图只按 visibility 过滤;真正决定路由的 Registry 名单在 resolver 里已经
 *   按 executable 过滤过(models.filter(m => m.executable) + 非 ok 的 provider 直接 continue)。
 *   不对齐 → 增强把提示词发往 Router 根本不会使用的(被禁用的)供应商网关。
 *
 * 发现 2(chat 方言缺 error 分支):上游在 200+SSE 里回 {"error":…} 时,
 *   createChatCompletionsStreamTranslator 此前无任何分支 → 零事件,随后 finish()
 *   照常补 message_start+message_delta+message_stop → CLI 判定"本轮正常完成但内容空白"。
 *   translationResponses 的 response.failed 一直是对的,chat 方言补齐对称性。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { resolveEnhanceUpstream, type EnhanceRegistryProvider } from "../src/modelProviders/promptEnhance";
import { createChatCompletionsStreamTranslator } from "../src/modelProviders/translationProxy";

const provider = (overrides: Partial<EnhanceRegistryProvider> & { providerId: string }): EnhanceRegistryProvider => ({
  config: {
    access: { type: "api-key", apiKey: "sk-test" },
    api: { type: "openai-chat-completions", baseUrl: "https://example.test/v1" },
  },
  models: [{ modelId: "shared-model" }],
  ...overrides,
});

test("被禁用的供应商(executable:false)不进增强上游名单", () => {
  const upstream = resolveEnhanceUpstream([provider({ providerId: "disabled-one", executable: false })], "shared-model", null);
  assert.equal(upstream, null);
});

test("被禁用的模型不进增强上游名单,同名可用模型仍命中", () => {
  const providers = [
    provider({ providerId: "one", models: [{ modelId: "shared-model", executable: false }] }),
    provider({ providerId: "two", models: [{ modelId: "shared-model", executable: true }] }),
  ];
  const upstream = resolveEnhanceUpstream(providers, "shared-model", null);
  assert.equal(upstream?.modelId, "shared-model");
  assert.equal(upstream?.baseUrl, "https://example.test/v1");
});

test("activeSelection 指向被禁用的供应商 → 无上游(保持原文而非外发)", () => {
  const providers = [provider({ providerId: "off", executable: false })];
  const upstream = resolveEnhanceUpstream(providers, undefined, { providerId: "off", modelId: "shared-model" });
  assert.equal(upstream, null);
});

test("executable 缺省(Registry 形状)仍按可用处理", () => {
  const upstream = resolveEnhanceUpstream([provider({ providerId: "plain" })], "shared-model", null);
  assert.notEqual(upstream, null);
});

test("上游回 {error} → 发 error 事件且 finish 不再补 message_stop", () => {
  const translator = createChatCompletionsStreamTranslator("claude-x");
  const fed = translator.feed({ error: { message: "rate limited" }, id: "resp_1", model: "gpt-x" });
  assert.equal(fed.some((event) => event.event === "error"), true);
  const errorEvent = fed.find((event) => event.event === "error");
  assert.equal((errorEvent?.data as { error?: { message?: string } }).error?.message, "rate limited");
  assert.deepEqual(translator.finish(), [], "已失败的流不得补收尾事件,否则 CLI 判定正常完成");
});

test("上游 {error} 无 message → 用兜底文案", () => {
  const translator = createChatCompletionsStreamTranslator("claude-x");
  const fed = translator.feed({ error: {} });
  const errorEvent = fed.find((event) => event.event === "error");
  assert.equal((errorEvent?.data as { error?: { message?: string } }).error?.message, "Upstream response failed");
});

test("正常 chunk 不受 error 分支影响(finish 照常收尾)", () => {
  const translator = createChatCompletionsStreamTranslator("claude-x");
  translator.feed({ choices: [{ delta: { content: "hi" }, finish_reason: "stop" }], usage: { prompt_tokens: 3, completion_tokens: 1 } });
  const finished = translator.finish();
  assert.equal(finished.some((event) => event.event === "error"), false);
  assert.equal(finished.some((event) => event.event === "message_stop"), true);
});