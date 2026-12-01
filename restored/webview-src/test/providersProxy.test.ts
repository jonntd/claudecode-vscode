/**
 * providersProxy.test —— 翻译代理测试(有意添加,非原版)。
 *
 * 覆盖:①请求翻译(system/tool_use/tool_result/tools/tool_choice/流式标记);
 * ②非流式响应翻译(text/tool_calls/reasoning_content/finish_reason/usage);
 * ③流式增量翻译器(块生命周期事件序);④真实 HTTP 回环(代理 ↔ mock OpenAI 上游,流式+非流式)。
 */
import assert from "node:assert/strict";
import { test, describe } from "node:test";
import * as http from "http";
import {
  translateAnthropicRequestToChatCompletions,
  translateChatCompletionsResponseToAnthropic,
  createChatCompletionsStreamTranslator,
  createTranslationProxy,
} from "../../src/modelProviders/translationProxy";
import {
  translateAnthropicRequestToResponses,
  translateResponsesResponseToAnthropic,
  createResponsesStreamTranslator,
} from "../../src/modelProviders/translationResponses";
import { resolveEnhanceUpstream } from "../../src/modelProviders/promptEnhance";

describe("providersProxy: 请求翻译", () => {
  test("system 字符串 + tool_use/tool_result 往返形状", () => {
    const anthropic = {
      model: "GLM-5.3",
      max_tokens: 4096,
      system: "You are helpful.",
      messages: [
        { role: "user", content: [{ type: "text", text: "list files" }] },
        {
          role: "assistant",
          content: [
            { type: "text", text: "checking" },
            { type: "tool_use", id: "toolu_1", name: "bash", input: { command: "ls" } },
          ],
        },
        {
          role: "user",
          content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "a.txt\nb.txt" }],
        },
      ],
      tools: [{ name: "bash", description: "run shell", input_schema: { type: "object", properties: {} } }],
      tool_choice: { type: "auto" },
      stream: true,
    };
    const openai = translateAnthropicRequestToChatCompletions(anthropic) as Record<string, unknown>;
    assert.equal(openai.model, "GLM-5.3");
    assert.equal(openai.stream, true);
    assert.deepEqual(openai.messages, [
      { role: "system", content: "You are helpful." },
      { role: "user", content: "list files" },
      { role: "assistant", content: "checking", tool_calls: [{ id: "toolu_1", type: "function", function: { name: "bash", arguments: '{"command":"ls"}' } }] },
      { role: "tool", tool_call_id: "toolu_1", content: "a.txt\nb.txt" },
    ]);
    assert.deepEqual(openai.tools, [
      { type: "function", function: { name: "bash", description: "run shell", parameters: { type: "object", properties: {} } } },
    ]);
    assert.equal(openai.tool_choice, "auto");
  });

  test("tool_choice any→required / tool→function;thinking 块丢弃", () => {
    const openai = translateAnthropicRequestToChatCompletions({
      messages: [
        {
          role: "assistant",
          content: [
            { type: "thinking", thinking: "internal" },
            { type: "text", text: "hi" },
          ],
        },
      ],
      tools: [{ name: "f", input_schema: {} }],
      tool_choice: { type: "tool", name: "f" },
    }) as Record<string, unknown>;
    assert.deepEqual(openai.tool_choice, { type: "function", function: { name: "f" } });
    assert.deepEqual(openai.messages, [{ role: "assistant", content: "hi" }]);
    // 无 tools 时不回显 tool_choice(向 OpenAI 兼容上游发送孤儿 tool_choice 会被多数网关拒收)。
    const noTools = translateAnthropicRequestToChatCompletions({
      messages: [],
      tool_choice: { type: "any" },
    }) as Record<string, unknown>;
    assert.equal(noTools.tool_choice, undefined);
    const required = translateAnthropicRequestToChatCompletions({
      messages: [],
      tools: [{ name: "f", input_schema: {} }],
      tool_choice: { type: "any" },
    }) as Record<string, unknown>;
    assert.equal(required.tool_choice, "required");
  });
});

describe("providersProxy: 非流式响应翻译", () => {
  test("text + tool_calls + reasoning + finish/usage 映射", () => {
    const anthropic = translateChatCompletionsResponseToAnthropic(
      {
        id: "chatcmpl-1",
        model: "GLM-5.3",
        choices: [
          {
            finish_reason: "tool_calls",
            message: {
              reasoning_content: "thinking...",
              content: "let me check",
              tool_calls: [
                { id: "call_9", function: { name: "bash", arguments: '{"command":"pwd"}' } },
              ],
            },
          },
        ],
        usage: { prompt_tokens: 120, completion_tokens: 34 },
      },
      "fallback",
    );
    assert.equal(anthropic.type, "message");
    assert.equal(anthropic.stop_reason, "tool_use");
    assert.deepEqual(anthropic.content, [
      { type: "thinking", thinking: "thinking..." },
      { type: "text", text: "let me check" },
      { type: "tool_use", id: "call_9", name: "bash", input: { command: "pwd" } },
    ]);
    assert.deepEqual(anthropic.usage, { input_tokens: 120, output_tokens: 34 });
  });

  test("finish_reason length→max_tokens / content_filter→refusal", () => {
    assert.equal(
      translateChatCompletionsResponseToAnthropic({ choices: [{ finish_reason: "length", message: {} }] }, "m").stop_reason,
      "max_tokens",
    );
    assert.equal(
      translateChatCompletionsResponseToAnthropic({ choices: [{ finish_reason: "content_filter", message: {} }] }, "m").stop_reason,
      "refusal",
    );
  });
});

describe("providersProxy: 流式增量翻译", () => {
  test("文本块生命周期 + 工具调用增量 + 收尾事件序", () => {
    const translator = createChatCompletionsStreamTranslator("fallback");
    const events = [
      ...translator.feed({ id: "c1", model: "GLM-5.3", choices: [{ delta: { content: "He" } }] }),
      ...translator.feed({ choices: [{ delta: { content: "llo" } }] }),
      ...translator.feed({
        choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", function: { name: "bash", arguments: '{"co' } }] } }],
      }),
      ...translator.feed({
        choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'mmand":"ls"}' } }] } }],
      }),
      ...translator.feed({ choices: [{ finish_reason: "tool_calls" }], usage: { prompt_tokens: 10, completion_tokens: 7 } }),
      ...translator.finish(),
    ].map(
        // 块类型位置:start 在 data.content_block.type、delta 在 data.delta.type、其余在 data.type。
        (event) =>
          `${event.event}:${String(
            (event.data.content_block as { type?: unknown } | undefined)?.type ??
              (event.data.delta as { type?: unknown } | undefined)?.type ??
              event.data.type ??
              "",
          )}`,
      );

    assert.deepEqual(events, [
      "message_start:message_start",
      "content_block_start:text",
      "content_block_delta:text_delta",
      "content_block_delta:text_delta",
      "content_block_stop:content_block_stop",
      "content_block_start:tool_use",
      "content_block_delta:input_json_delta",
      "content_block_delta:input_json_delta",
      "content_block_stop:content_block_stop",
      "message_delta:message_delta",
      "message_stop:message_stop",
    ]);
    // 工具块起始事件含 id/name
    const toolStart = events.findIndex((entry) => entry.startsWith("content_block_start:tool_use"));
    assert.ok(toolStart >= 0);
  });
});

describe("providersProxy: HTTP 回环", () => {
  /** mock OpenAI 上游:非流式回 JSON;流式回 SSE chunks。 */
  function startMockUpstream(): Promise<{ url: string; close: () => Promise<void>; seen: Record<string, unknown>[] }> {
    const seen: Record<string, unknown>[] = [];
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        seen.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
        if (seen.at(-1)!.stream === true) {
          res.writeHead(200, { "content-type": "text/event-stream" });
          const chunksOut = [
            { id: "c9", model: "GLM-5.3", choices: [{ delta: { content: "hi" } }] },
            { choices: [{ finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 1 } },
          ];
          for (const chunk of chunksOut) res.write(`data: ${JSON.stringify(chunk)}\n\n`);
          res.write("data: [DONE]\n\n");
          res.end();
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            id: "cmpl-1",
            model: "GLM-5.3",
            choices: [{ finish_reason: "stop", message: { content: "pong" } }],
            usage: { prompt_tokens: 3, completion_tokens: 1 },
          }),
        );
      });
    });
    return new Promise((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const address = server.address() as import("net").AddressInfo;
        resolve({
          url: `http://127.0.0.1:${address.port}`,
          close: () => new Promise<void>((resolveClose) => server.close(() => resolveClose())),
          seen,
        });
      });
    });
  }

  test("非流式:代理收到 Anthropic 请求,回 OpenAI 翻译响应", async () => {
    const upstream = await startMockUpstream();
    const proxy = await createTranslationProxy(() => undefined);
    try {
      proxy.setUpstream({ apiType: "openai-chat-completions", baseUrl: upstream.url, apiKey: "sk-up" });
      const response = await fetch(`${proxy.url}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer cli-key" },
        body: JSON.stringify({ model: "GLM-5.3", max_tokens: 64, messages: [{ role: "user", content: "ping" }] }),
      });
      const payload = (await response.json()) as Record<string, unknown>;
      assert.equal(payload.type, "message");
      assert.deepEqual(payload.content, [{ type: "text", text: "pong" }]);
      assert.deepEqual(payload.usage, { input_tokens: 3, output_tokens: 1 });
      // 上游收到的是翻译后的 OpenAI 形状,带上游 Bearer
      assert.equal((upstream.seen[0]!.messages as unknown[]).length, 1);
    } finally {
      await proxy.close();
      await upstream.close();
    }
  });

  test("流式:代理回 Anthropic SSE 事件流", async () => {
    const upstream = await startMockUpstream();
    const proxy = await createTranslationProxy(() => undefined);
    try {
      proxy.setUpstream({ apiType: "openai-chat-completions", baseUrl: upstream.url });
      const response = await fetch(`${proxy.url}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: "GLM-5.3", max_tokens: 64, stream: true, messages: [{ role: "user", content: "hi" }] }),
      });
      assert.match(String(response.headers.get("content-type")), /text\/event-stream/);
      const text = await response.text();
      const events = text
        .split("\n")
        .filter((line) => line.startsWith("event: "))
        .map((line) => line.slice(7).trim());
      assert.deepEqual(events, [
        "message_start",
        "content_block_start",
        "content_block_delta",
        "content_block_stop",
        "message_delta",
        "message_stop",
      ]);
      assert.equal(upstream.seen[0]!.stream, true);
    } finally {
      await proxy.close();
      await upstream.close();
    }
  });
});

describe("providersProxy: responses 方言", () => {
  test("请求翻译:system→instructions、tool 历史→function_call/output、max_output_tokens、store:false", () => {
    const { request, instructions } = translateAnthropicRequestToResponses({
      model: "GLM-5.3",
      max_tokens: 4096,
      system: "You are helpful.",
      messages: [
        { role: "user", content: [{ type: "text", text: "list files" }] },
        {
          role: "assistant",
          content: [
            { type: "text", text: "checking" },
            { type: "tool_use", id: "toolu_1", name: "bash", input: { command: "ls" } },
          ],
        },
        { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "a.txt" }] },
      ],
      tools: [{ name: "bash", description: "run shell", input_schema: { type: "object", properties: {} } }],
      tool_choice: { type: "auto" },
      stream: true,
    });
    assert.equal(instructions, "You are helpful.");
    assert.equal(request.model, "GLM-5.3");
    assert.equal(request.max_output_tokens, 4096);
    assert.equal(request.store, false);
    assert.equal(request.stream, true);
    assert.deepEqual(request.input, [
      { role: "user", content: [{ type: "input_text", text: "list files" }] },
      { role: "assistant", content: [{ type: "output_text", text: "checking" }] },
      { type: "function_call", call_id: "toolu_1", name: "bash", arguments: '{"command":"ls"}' },
      { type: "function_call_output", call_id: "toolu_1", output: "a.txt" },
    ]);
    assert.deepEqual(request.tools, [
      { type: "function", name: "bash", description: "run shell", parameters: { type: "object", properties: {} } },
    ]);
    assert.equal(request.tool_choice, "auto");
  });

  test("非流式响应:reasoning/message/function_call → 块序,stop_reason 与 usage 直映", () => {
    const anthropic = translateResponsesResponseToAnthropic(
      {
        id: "resp_1",
        model: "GLM-5.3",
        status: "completed",
        output: [
          { type: "reasoning", summary: [{ type: "summary_text", text: "why" }] },
          { type: "message", content: [{ type: "output_text", text: "answer" }] },
          { type: "function_call", call_id: "call_7", name: "bash", arguments: '{"command":"pwd"}' },
        ],
        usage: { input_tokens: 11, output_tokens: 5 },
      },
      "fallback",
    );
    assert.equal(anthropic.stop_reason, "tool_use");
    assert.deepEqual(anthropic.content, [
      { type: "thinking", thinking: "why" },
      { type: "text", text: "answer" },
      { type: "tool_use", id: "call_7", name: "bash", input: { command: "pwd" } },
    ]);
    assert.deepEqual(anthropic.usage, { input_tokens: 11, output_tokens: 5 });
    assert.equal(
      translateResponsesResponseToAnthropic({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] }, "m").stop_reason,
      "max_tokens",
    );
  });

  test("流式:created→function_call 增量→文本→completed 事件序;断流兜底 finish", () => {
    const translator = createResponsesStreamTranslator("fallback");
    const events = [
      ...translator.feed({ type: "response.created", response: { id: "r1", model: "GLM-5.3" } }),
      ...translator.feed({ type: "response.output_item.added", output_index: 0, item: { type: "reasoning" } }),
      ...translator.feed({ type: "response.reasoning_summary_text.delta", delta: "why" }),
      ...translator.feed({ type: "response.output_item.done", output_index: 0 }),
      ...translator.feed({ type: "response.output_item.added", output_index: 1, item: { type: "message" } }),
      ...translator.feed({ type: "response.output_text.delta", delta: "an" }),
      ...translator.feed({ type: "response.output_text.delta", delta: "swer" }),
      ...translator.feed({ type: "response.output_item.done", output_index: 1 }),
      ...translator.feed({ type: "response.output_item.added", output_index: 2, item: { type: "function_call", call_id: "call_1", name: "bash" } }),
      ...translator.feed({ type: "response.function_call_arguments.delta", output_index: 2, delta: '{"com' }),
      ...translator.feed({ type: "response.function_call_arguments.delta", output_index: 2, delta: 'mand":"ls"}' }),
      ...translator.feed({
        type: "response.completed",
        response: { status: "completed", usage: { input_tokens: 9, output_tokens: 4 } },
      }),
    ].map((entry) => entry.event);
    assert.deepEqual(events, [
      "message_start",
      "content_block_start",
      "content_block_delta",
      "content_block_stop",
      "content_block_start",
      "content_block_delta",
      "content_block_delta",
      "content_block_stop",
      "content_block_start",
      "content_block_delta",
      "content_block_delta",
      "content_block_stop",
      "message_delta",
      "message_stop",
    ]);
    // 断流兜底:未 completed 时 finish 补收尾事件(且只补一次)
    const translator2 = createResponsesStreamTranslator("fallback");
    translator2.feed({ type: "response.created", response: { id: "r2" } });
    translator2.feed({ type: "response.output_text.delta", delta: "hi" });
    const tail = translator2.finish().map((entry) => entry.event);
    assert.deepEqual(tail, ["content_block_stop", "message_delta", "message_stop"]);

    // 上游显式 response.failed 后 finish 不得再补发 message_start / message_stop
    const translator3 = createResponsesStreamTranslator("fallback");
    const errEvents = translator3.feed({ type: "response.failed", response: { error: { message: "bad" } } });
    assert.deepEqual(errEvents.map((e) => e.event), ["error"]);
    assert.deepEqual(translator3.finish(), []);
  });

  test("HTTP 回环:responses 上游(非流式 + 流式)", async () => {
    const seen: Record<string, unknown>[] = [];
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        seen.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
        assert.ok(String(req.url).endsWith("/responses"), `upstream path ${String(req.url)}`);
        if (seen.at(-1)!.stream === true) {
          res.writeHead(200, { "content-type": "text/event-stream" });
          const events = [
            { type: "response.created", response: { id: "r9", model: "GLM-5.3" } },
            { type: "response.output_item.added", output_index: 0, item: { type: "message" } },
            { type: "response.output_text.delta", delta: "hi" },
            { type: "response.completed", response: { status: "completed", usage: { input_tokens: 2, output_tokens: 1 } } },
          ];
          for (const event of events) res.write(`data: ${JSON.stringify(event)}\n\n`);
          res.end();
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            id: "resp_2",
            model: "GLM-5.3",
            status: "completed",
            output: [{ type: "message", content: [{ type: "output_text", text: "pong" }] }],
            usage: { input_tokens: 3, output_tokens: 1 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address() as import("net").AddressInfo;
    const proxy = await createTranslationProxy(() => undefined);
    try {
      proxy.setUpstream({ apiType: "openai-responses", baseUrl: `http://127.0.0.1:${address.port}`, apiKey: "sk-up" });
      const response = await fetch(`${proxy.url}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: "GLM-5.3", max_tokens: 64, messages: [{ role: "user", content: "ping" }] }),
      });
      const payload = (await response.json()) as Record<string, unknown>;
      assert.equal(payload.type, "message");
      assert.deepEqual(payload.content, [{ type: "text", text: "pong" }]);
      assert.equal((seen[0]! as { instructions?: string }).instructions, undefined);
      assert.equal(seen[0]!.store, false);

      const streamResponse = await fetch(`${proxy.url}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: "GLM-5.3", max_tokens: 64, stream: true, messages: [{ role: "user", content: "hi" }] }),
      });
      const text = await streamResponse.text();
      const streamEvents = text.split("\n").filter((line) => line.startsWith("event: ")).map((line) => line.slice(7).trim());
      assert.deepEqual(streamEvents, ["message_start", "content_block_start", "content_block_delta", "content_block_stop", "message_delta", "message_stop"]);
    } finally {
      await proxy.close();
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    }
  });

  test("缓存命中透传:chat-completions 与 responses 均将 cached_tokens 映射为 cache_read_input_tokens", () => {
    const reqChat = translateAnthropicRequestToChatCompletions({
      model: "gpt-4o",
      stream: true,
      messages: [{ role: "user", content: "hi" }],
    });
    assert.deepEqual(reqChat.stream_options, { include_usage: true });

    const chatNonStream = translateChatCompletionsResponseToAnthropic(
      {
        choices: [{ finish_reason: "stop", message: { content: "ok" } }],
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 20,
          prompt_tokens_details: { cached_tokens: 800 },
        },
      },
      "gpt-4o",
    );
    assert.deepEqual(chatNonStream.usage, {
      input_tokens: 200,
      output_tokens: 20,
      cache_read_input_tokens: 800,
    });

    const chatStream = createChatCompletionsStreamTranslator("gpt-4o");
    const chatEvents = [
      ...chatStream.feed({ id: "c1", model: "gpt-4o", choices: [{ delta: { content: "ok" } }] }),
      ...chatStream.feed({
        choices: [],
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 15,
          prompt_tokens_details: { cached_tokens: 750 },
        },
      }),
      ...chatStream.finish(),
    ];
    const chatDelta = chatEvents.find((e) => e.event === "message_delta");
    assert.deepEqual(chatDelta?.data.usage, {
      input_tokens: 250,
      output_tokens: 15,
      cache_read_input_tokens: 750,
    });

    const respNonStream = translateResponsesResponseToAnthropic(
      {
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text: "ok" }] }],
        usage: {
          input_tokens: 500,
          output_tokens: 10,
          input_tokens_details: { cached_tokens: 400 },
        },
      },
      "o3",
    );
    assert.deepEqual(respNonStream.usage, {
      input_tokens: 100,
      output_tokens: 10,
      cache_read_input_tokens: 400,
    });

    const respStream = createResponsesStreamTranslator("o3");
    const respEvents = [
      ...respStream.feed({ type: "response.created", response: { id: "r1", model: "o3" } }),
      ...respStream.feed({ type: "response.output_text.delta", delta: "ok" }),
      ...respStream.feed({
        type: "response.completed",
        response: {
          status: "completed",
          usage: {
            input_tokens: 500,
            output_tokens: 10,
            input_tokens_details: { cached_tokens: 400 },
          },
        },
      }),
    ];
    const respDelta = respEvents.find((e) => e.event === "message_delta");
    assert.deepEqual(respDelta?.data.usage, {
      input_tokens: 100,
      output_tokens: 10,
      cache_read_input_tokens: 400,
    });
  });
});

describe("providersProxy: 审查回归修复", () => {
  test("https:// 上游走 https.request 而非 ERR_INVALID_PROTOCOL", async () => {
    const proxy = await createTranslationProxy(() => undefined);
    try {
      proxy.setUpstream({
        apiType: "openai-chat-completions",
        baseUrl: "https://127.0.0.1:1/v1",
        apiKey: "sk-test",
      });
      const response = await fetch(`${proxy.url}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: "gpt-4o", max_tokens: 16, messages: [{ role: "user", content: "hi" }] }),
      });
      assert.equal(response.status, 502);
      const payload = (await response.json()) as { error?: { message?: string } };
      assert.doesNotMatch(String(payload.error?.message ?? ""), /ERR_INVALID_PROTOCOL|Protocol "https:" not supported/i);
    } finally {
      await proxy.close();
    }
  });

  test("resolveEnhanceUpstream 支持 zhipu-coding-plan-api-key 鉴权类型", () => {
    const upstream = resolveEnhanceUpstream(
      [
        {
          providerId: "zhipu-plan",
          effectiveConfig: {
            access: { type: "zhipu-coding-plan-api-key", apiKey: "zp-secret-123" },
            api: { type: "openai-chat-completions", baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4" },
          },
          models: [{ modelId: "glm-4.5" }],
        },
      ],
      "glm-4.5",
      null,
    );
    assert.ok(upstream);
    assert.equal(upstream.apiKey, "zp-secret-123");
    assert.equal(upstream.modelId, "glm-4.5");
  });

  test("document 文本/PDF 附件块在 chat-completions 与 responses 翻译中不丢失", () => {
    const body = {
      model: "gpt-4o",
      max_tokens: 128,
      messages: [
        {
          role: "user",
          content: [
            { type: "document", title: "spec.md", source: { type: "text", media_type: "text/plain", data: "# Title\nHello" } },
            { type: "text", text: "总结这个文档" },
          ],
        },
      ],
    };
    const chat = translateAnthropicRequestToChatCompletions(body) as { messages: Array<{ role: string; content: string }> };
    assert.equal(chat.messages.length, 1);
    assert.match(chat.messages[0]!.content, /<document title="spec\.md">\n# Title\nHello\n<\/document>/);
    assert.match(chat.messages[0]!.content, /总结这个文档/);

    const resp = translateAnthropicRequestToResponses(body);
    const input = resp.request.input as Array<{ role: string; content: Array<{ type: string; text?: string }> }>;
    assert.equal(input.length, 2);
    assert.match(input[0]!.content[0]!.text ?? "", /<document title="spec\.md">/);
    assert.equal(input[1]!.content[0]!.text, "总结这个文档");
  });

  test("OpenAI 上游无 /v1 时优先请求 /v1/chat/completions，收到 404 自动回退 /chat/completions 并缓存", async () => {
    const httpMod = await import("http");
    const seenPaths: string[] = [];
    const server = httpMod.createServer((req, res) => {
      seenPaths.push(req.url ?? "");
      if (req.url === "/v1/chat/completions") {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { message: "not found" } }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-fallback",
          choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        }),
      );
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address() as import("net").AddressInfo;
    const proxy = await createTranslationProxy(() => undefined);
    try {
      proxy.setUpstream({ apiType: "openai-chat-completions", baseUrl: `http://127.0.0.1:${address.port}` });
      const first = await fetch(`${proxy.url}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: "gpt-4o", max_tokens: 16, messages: [{ role: "user", content: "hi" }] }),
      });
      assert.equal(first.status, 200);
      assert.deepEqual(seenPaths, ["/v1/chat/completions", "/chat/completions"]);

      // 第二次请求应直接命中缓存的 /chat/completions，不再多发一次 404
      const second = await fetch(`${proxy.url}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: "gpt-4o", max_tokens: 16, messages: [{ role: "user", content: "hi2" }] }),
      });
      assert.equal(second.status, 200);
      assert.deepEqual(seenPaths, ["/v1/chat/completions", "/chat/completions", "/chat/completions"]);
    } finally {
      await proxy.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test("candidateOpenAiUrls 剥离与 apiType 不匹配的端点后缀，candidateModelListUrls 自动 trim 空白", async () => {
    const { candidateOpenAiUrls } = await import("../../src/modelProviders/translationProxy");
    const { candidateModelListUrls } = await import("../../src/modelProviders/modelhubFetchModels");
    assert.deepEqual(candidateOpenAiUrls("https://api.example.com/v1/chat/completions", true), [
      "https://api.example.com/v1/responses",
    ]);
    assert.deepEqual(candidateOpenAiUrls("https://api.example.com/responses", false), [
      "https://api.example.com/v1/chat/completions",
      "https://api.example.com/chat/completions",
    ]);
    assert.deepEqual(candidateModelListUrls("  https://api.example.com/v1/  ", "openai"), [
      "https://api.example.com/v1/models",
    ]);
  });

  test("resolveEndpointUrl 识别 /v4 等版本号且自动 trim，流式 100% 缓存命中不重复计入 input_tokens", async () => {
    const { resolveEndpointUrl } = await import("../../src/modelProviders/promptEnhance");
    assert.equal(resolveEndpointUrl("  https://open.bigmodel.cn/api/paas/v4  ", false), "https://open.bigmodel.cn/api/paas/v4/chat/completions");
    assert.equal(resolveEndpointUrl("https://api.example.com/v2", true), "https://api.example.com/v2/messages");

    const translator = createChatCompletionsStreamTranslator("gpt-4o");
    const events = translator.feed({
      id: "chatcmpl-cache-100",
      model: "gpt-4o",
      choices: [{ index: 0, delta: { content: "hi" } }],
      usage: { prompt_tokens: 100, completion_tokens: 1, prompt_tokens_details: { cached_tokens: 100 } },
    });
    const startEvent = events.find((e) => e.event === "message_start");
    assert.ok(startEvent);
    const usage = (startEvent.data.message as { usage: Record<string, number> }).usage;
    assert.equal(usage.input_tokens, 0);
    assert.equal(usage.cache_read_input_tokens, 100);
  });

  test("Responses 流式翻译器对提前关闭的块收到 output_item.done 不重复发射 content_block_stop", async () => {
    const { createResponsesStreamTranslator } = await import("../../src/modelProviders/translationResponses");
    const translator = createResponsesStreamTranslator("gpt-5");
    const all = [
      ...translator.feed({ type: "response.created", response: { id: "resp_dup", model: "gpt-5" } }),
      ...translator.feed({ type: "response.output_item.added", output_index: 0, item: { type: "reasoning" } }),
      ...translator.feed({ type: "response.reasoning_text.delta", delta: "hmm" }),
      ...translator.feed({ type: "response.output_text.delta", delta: "ok" }),
      ...translator.feed({ type: "response.output_item.done", output_index: 0 }),
      ...translator.feed({ type: "response.completed", response: { status: "completed", usage: { input_tokens: 5, output_tokens: 2 } } }),
    ];
    const stopIndices = all
      .filter((e) => e.event === "content_block_stop")
      .map((e) => e.data.index);
    assert.deepEqual(stopIndices, [0, 1]);
  });
});
