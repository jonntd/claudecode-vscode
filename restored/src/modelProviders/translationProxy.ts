// 有意添加(非原版):本地协议翻译代理——Anthropic Messages ⇄ OpenAI chat-completions。
//
// 背景:claude CLI 原生只说 Anthropic 协议;激活 openai-* 类自定义供应商时,路由层(routingEnv)把
// ANTHROPIC_BASE_URL 指向本代理,CLI 的 /v1/messages 请求在此翻译为 OpenAI 上游调用并原路翻译回来。
// 生命周期:runtime 惰性创建、单实例常驻(127.0.0.1 随机端口)、setUpstream 热切换供应商、dispose 随宿主。
//
// 翻译器主体为纯函数(translateAnthropicRequestToChatCompletions / translateChatCompletionsResponseToAnthropic /
// createChatCompletionsStreamTranslator),与 HTTP 层解耦——单元测试直接喂 JSON/SSE 片段,无需网络。
// openai-responses 方言(批次 4):走独立翻译器,HTTP 层按 apiType 分派。
import * as http from "http";
import * as https from "https";
import * as net from "net";
import { normalizeBaseUrl } from "./routingEnv";
import {
  translateAnthropicRequestToResponses,
  translateResponsesResponseToAnthropic,
  createResponsesStreamTranslator,
} from "./translationResponses";

// ---------- 上游配置 ----------

export interface TranslationUpstreamConfig {
  readonly apiType: "openai-chat-completions" | "openai-responses";
  readonly baseUrl: string;
  readonly apiKey?: string | null;
  readonly headers?: Record<string, string> | null;
}

// ---------- 请求翻译(Anthropic Messages → OpenAI chat-completions) ----------

interface AnthropicRequestLike {
  readonly model?: unknown;
  readonly max_tokens?: unknown;
  readonly system?: unknown;
  readonly messages?: unknown;
  readonly tools?: unknown;
  readonly tool_choice?: unknown;
  readonly temperature?: unknown;
  readonly top_p?: unknown;
  readonly stop_sequences?: unknown;
  readonly stream?: unknown;
}

/** Anthropic content block → OpenAI 消息数组;一条 Anthropic 消息可展开为多条 OpenAI 消息(tool_result→role:"tool")。 */
function translateContentBlocksToChatMessages(
  role: "user" | "assistant",
  content: unknown,
): Array<Record<string, unknown>> {
  if (typeof content === "string") {
    return content.length === 0 ? [] : [{ role, content }];
  }
  if (!Array.isArray(content)) return [];
  const output: Array<Record<string, unknown>> = [];
  let textParts: string[] = [];
  const flushText = () => {
    if (textParts.length > 0) {
      output.push({ role, content: textParts.join("") });
      textParts = [];
    }
  };
  for (const block of content) {
    const item = block as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;
    const type = item.type;
    if (type === "text" && typeof item.text === "string") {
      textParts.push(item.text);
      continue;
    }
    if (role === "assistant" && type === "tool_use") {
      // 同一 assistant 消息内的 text + tool_use 合并为一条 OpenAI 消息(content + tool_calls);
      // 连续多个 tool_use 追加进最近一条 assistant 消息的 tool_calls。
      const textContent = textParts.join("");
      textParts = [];
      const call = {
        id: typeof item.id === "string" ? item.id : `call_${output.length}`,
        type: "function",
        function: {
          name: typeof item.name === "string" ? item.name : "unknown",
          arguments: JSON.stringify(item.input ?? {}),
        },
      };
      const previous = output.at(-1) as Record<string, unknown> | undefined;
      if (previous && previous.role === "assistant" && Array.isArray(previous.tool_calls)) {
        (previous.tool_calls as unknown[]).push(call);
      } else {
        output.push({ role: "assistant", content: textContent, tool_calls: [call] });
      }
      continue;
    }
    if (role === "user" && type === "tool_result") {
      flushText();
      const inner = item.content;
      const text =
        typeof inner === "string"
          ? inner
          : Array.isArray(inner)
            ? inner
                .map((entry) =>
                  entry && typeof entry === "object" && (entry as {type?: unknown}).type === "text"
                    ? String((entry as {text?: unknown}).text ?? "")
                    : "",
                )
                .join("")
            : "";
      output.push({
        role: "tool",
        tool_call_id: typeof item.tool_use_id === "string" ? item.tool_use_id : "",
        content: text,
      });
      continue;
    }
    if (type === "image") {
      const source = item.source as Record<string, unknown> | undefined;
      if (source && source.type === "base64" && typeof source.data === "string") {
        flushText();
        output.push({
          role,
          content: [
            {
              type: "image_url",
              image_url: { url: `data:${String(source.media_type ?? "image/png")};base64,${source.data}` },
            },
          ],
        });
      }
      continue;
    }
    if (type === "document") {
      const source = item.source as Record<string, unknown> | undefined;
      const title = typeof item.title === "string" && item.title.length > 0 ? item.title : "document";
      if (source && source.type === "text" && typeof source.data === "string") {
        textParts.push(`<document title="${title}">\n${source.data}\n</document>\n`);
      } else if (source && source.type === "base64" && typeof source.data === "string") {
        flushText();
        const media = String(source.media_type ?? "application/pdf");
        output.push({
          role,
          content: [
            {
              type: "file",
              file: { filename: title, file_data: `data:${media};base64,${source.data}` },
            },
          ],
        });
      }
      continue;
    }
    if (type === "thinking") {
      // OpenAI chat-completions 无 thinking 回放位;多轮中的历史思考块丢弃(当前轮推理由上游 reasoning_content 承载)。
      continue;
    }
    if (typeof item.text === "string") {
      textParts.push(item.text);
    }
  }
  flushText();
  return output;
}

export function translateAnthropicRequestToChatCompletions(
  body: AnthropicRequestLike,
): Record<string, unknown> {
  const messages: Array<Record<string, unknown>> = [];
  // system: string 或 [{type:"text",text}] → 单条 system 消息
  const system = body.system;
  if (typeof system === "string" && system.length > 0) {
    messages.push({ role: "system", content: system });
  } else if (Array.isArray(system)) {
    const joined = system
      .map((entry) =>
        entry && typeof entry === "object" && (entry as {type?: unknown}).type === "text"
          ? String((entry as {text?: unknown}).text ?? "")
          : "",
      )
      .filter((entry) => entry.length > 0)
      .join("\n");
    if (joined) messages.push({ role: "system", content: joined });
  }
  for (const message of Array.isArray(body.messages) ? body.messages : []) {
    const item = message as Record<string, unknown> | null;
    if (!item || (item.role !== "user" && item.role !== "assistant")) continue;
    messages.push(...translateContentBlocksToChatMessages(item.role, item.content));
  }

  const tools = Array.isArray(body.tools)
    ? body.tools
        .map((tool): Record<string, unknown> | null => {
          const item = tool as Record<string, unknown> | null;
          if (!item || typeof item.name !== "string") return null;
          return {
            type: "function",
            function: {
              name: item.name,
              ...(item.description !== undefined ? { description: item.description } : {}),
              parameters: item.input_schema ?? { type: "object", properties: {} },
            },
          };
        })
        .filter((tool): tool is Record<string, unknown> => tool !== null)
    : undefined;

  const toolChoice = body.tool_choice as Record<string, unknown> | undefined;
  let mappedToolChoice: unknown;
  if (toolChoice && typeof toolChoice === "object") {
    if (toolChoice.type === "auto") mappedToolChoice = "auto";
    else if (toolChoice.type === "any") mappedToolChoice = "required";
    else if (toolChoice.type === "tool" && typeof toolChoice.name === "string")
      mappedToolChoice = { type: "function", function: { name: toolChoice.name } };
  }

  return {
    ...(typeof body.model === "string" ? { model: body.model } : {}),
    messages,
    ...(body.max_tokens !== undefined ? { max_tokens: body.max_tokens } : {}),
    ...(tools && tools.length > 0 ? { tools } : {}),
    ...(mappedToolChoice !== undefined && tools && tools.length > 0
      ? { tool_choice: mappedToolChoice }
      : {}),
    ...(body.temperature !== undefined ? { temperature: body.temperature } : {}),
    ...(body.top_p !== undefined ? { top_p: body.top_p } : {}),
    ...(Array.isArray(body.stop_sequences) && body.stop_sequences.length > 0
      ? { stop: body.stop_sequences }
      : {}),
    ...(body.stream === true ? { stream: true, stream_options: { include_usage: true } } : {}),
  };
}

function extractChatUsageTokens(usage: Record<string, unknown>): {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
} {
  const promptDetails = (usage.prompt_tokens_details ?? {}) as Record<string, unknown>;
  const rawPrompt = Number(usage.prompt_tokens ?? 0);
  const totalPrompt = Number.isFinite(rawPrompt) && rawPrompt > 0 ? rawPrompt : 0;
  const rawCached = Number(
    promptDetails.cached_tokens ?? usage.cache_read_input_tokens ?? usage.prompt_cache_hit_tokens ?? 0,
  );
  const cacheReadTokens = Number.isFinite(rawCached) && rawCached > 0 ? rawCached : 0;
  const rawCreation = Number(usage.cache_creation_input_tokens ?? 0);
  const cacheCreationTokens = Number.isFinite(rawCreation) && rawCreation > 0 ? rawCreation : 0;
  const rawCompletion = Number(usage.completion_tokens ?? 0);
  const outputTokens = Number.isFinite(rawCompletion) && rawCompletion > 0 ? rawCompletion : 0;
  return {
    inputTokens: Math.max(0, totalPrompt - cacheReadTokens),
    outputTokens,
    cacheReadTokens,
    cacheCreationTokens,
  };
}

// ---------- 响应翻译(OpenAI chat-completions → Anthropic Messages) ----------

const STOP_REASON_BY_FINISH: Record<string, string> = {
  stop: "end_turn",
  length: "max_tokens",
  tool_calls: "tool_use",
  function_call: "tool_use",
  content_filter: "refusal",
};

function mapFinishReason(finishReason: unknown): string {
  return (typeof finishReason === "string" && STOP_REASON_BY_FINISH[finishReason]) || "end_turn";
}

/** OpenAI 非流式响应 → Anthropic message 信封。 */
export function translateChatCompletionsResponseToAnthropic(
  payload: Record<string, unknown>,
  fallbackModel: string,
): Record<string, unknown> {
  const choice = (Array.isArray(payload.choices) ? payload.choices[0] : undefined) as
    | Record<string, unknown>
    | undefined;
  const message = (choice?.message ?? {}) as Record<string, unknown>;
  const content: Array<Record<string, unknown>> = [];
  if (typeof message.reasoning_content === "string" && message.reasoning_content.length > 0) {
    content.push({ type: "thinking", thinking: message.reasoning_content });
  }
  if (typeof message.content === "string" && message.content.length > 0) {
    content.push({ type: "text", text: message.content });
  } else if (Array.isArray(message.content)) {
    for (const part of message.content) {
      const item = part as Record<string, unknown> | null;
      if (item && item.type === "text" && typeof item.text === "string") {
        content.push({ type: "text", text: item.text });
      }
    }
  }
  for (const call of Array.isArray(message.tool_calls) ? message.tool_calls : []) {
    const item = call as Record<string, unknown> | null;
    const fn = (item?.function ?? {}) as Record<string, unknown>;
    if (typeof fn.name !== "string") continue;
    let input: unknown = {};
    if (typeof fn.arguments === "string" && fn.arguments.length > 0) {
      try {
        input = JSON.parse(fn.arguments);
      } catch {
        input = {};
      }
    }
    content.push({
      type: "tool_use",
      id: typeof item?.id === "string" ? item.id : `toolu_${content.length}`,
      name: fn.name,
      input,
    });
  }
  const usage = extractChatUsageTokens((payload.usage ?? {}) as Record<string, unknown>);
  return {
    id: typeof payload.id === "string" ? payload.id : "msg_translated",
    type: "message",
    role: "assistant",
    model: typeof payload.model === "string" ? payload.model : fallbackModel,
    content,
    stop_reason: mapFinishReason(choice?.finish_reason),
    stop_sequence: null,
    usage: {
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      ...(usage.cacheReadTokens > 0 ? { cache_read_input_tokens: usage.cacheReadTokens } : {}),
      ...(usage.cacheCreationTokens > 0 ? { cache_creation_input_tokens: usage.cacheCreationTokens } : {}),
    },
  };
}

// ---------- 流式翻译(OpenAI SSE chunks → Anthropic SSE events) ----------

export interface AnthropicStreamEvent {
  readonly event: string;
  readonly data: Record<string, unknown>;
}

interface ToolCallAccumulator {
  readonly index: number;
  id: string;
  name: string;
  blockIndex: number;
  started: boolean;
}

/**
 * 增量流式翻译器:feed 一个 OpenAI chunk(已 JSON.parse),吐出零或多条 Anthropic SSE 事件。
 * 块生命周期:text/thinking/tool_use 各自 content_block_start→(delta)*→content_block_stop;
 * 结束时 finish() 补 message_delta(带 stop_reason/用量)+ message_stop。
 */
export function createChatCompletionsStreamTranslator(fallbackModel: string): {
  feed(chunk: Record<string, unknown>): AnthropicStreamEvent[];
  finish(usage?: Record<string, unknown> | undefined): AnthropicStreamEvent[];
} {
  const events: AnthropicStreamEvent[] = [];
  let messageId = "msg_translated";
  let model = fallbackModel;
  let emittedStart = false;
  let failed = false;
  let nextBlockIndex = 0;
  let openTextBlock: number | null = null;
  let openThinkingBlock: number | null = null;
  const toolCalls = new Map<number, ToolCallAccumulator>();
  let stopReason = "end_turn";
  let inputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;
  let cacheCreationTokens = 0;

  const emit = (event: string, data: Record<string, unknown>) => events.push({ event, data });

  const applyUsage = (usageObj: Record<string, unknown> | undefined) => {
    if (!usageObj) return;
    const parsed = extractChatUsageTokens(usageObj);
    if (usageObj.prompt_tokens !== undefined) inputTokens = parsed.inputTokens;
    if (usageObj.completion_tokens !== undefined) outputTokens = parsed.outputTokens;
    if (
      (usageObj.prompt_tokens_details as Record<string, unknown> | undefined)?.cached_tokens !== undefined ||
      usageObj.cache_read_input_tokens !== undefined ||
      usageObj.prompt_cache_hit_tokens !== undefined
    ) {
      cacheReadTokens = parsed.cacheReadTokens;
    }
    if (usageObj.cache_creation_input_tokens !== undefined) {
      cacheCreationTokens = parsed.cacheCreationTokens;
    }
  };

  const ensureStart = (chunkModel: unknown, chunkId: unknown) => {
    if (emittedStart) return;
    emittedStart = true;
    if (typeof chunkId === "string") messageId = chunkId;
    if (typeof chunkModel === "string") model = chunkModel;
    emit("message_start", {
      type: "message_start",
      message: {
        id: messageId,
        type: "message",
        role: "assistant",
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: {
          input_tokens: inputTokens,
          output_tokens: 0,
          ...(cacheReadTokens > 0 ? { cache_read_input_tokens: cacheReadTokens } : {}),
          ...(cacheCreationTokens > 0 ? { cache_creation_input_tokens: cacheCreationTokens } : {}),
        },
      },
    });
  };

  const closeTextBlock = () => {
    if (openTextBlock === null) return;
    emit("content_block_stop", { type: "content_block_stop", index: openTextBlock });
    openTextBlock = null;
  };
  const closeThinkingBlock = () => {
    if (openThinkingBlock === null) return;
    emit("content_block_stop", { type: "content_block_stop", index: openThinkingBlock });
    openThinkingBlock = null;
  };

  return {
    feed(chunk) {
      // 只返回本次新增事件:调用方按增量写出,重放累积数组会重复 message_start(HTTP 路径实测踩过)。
      const emittedFrom = events.length;
      const usage = chunk.usage as Record<string, unknown> | undefined;
      const choice = (Array.isArray(chunk.choices) ? chunk.choices[0] : undefined) as
        | Record<string, unknown>
        | undefined;
      const delta = (choice?.delta ?? {}) as Record<string, unknown>;
      applyUsage(usage);
      ensureStart(chunk.model, chunk.id);

      // 上游在 200+SSE 里回 {"error":…} 时,chat 方言此前无任何分支:零事件喂进去,
      // 随后 finish() 照常补 message_start+delta+stop → CLI 判定本轮正常完成、消息空白。
      // 与 translationResponses 的 response.failed 分支对齐(那边一直是正确的)。
      if (chunk.error !== undefined) {
        failed = true;
        const error = chunk.error as Record<string, unknown>;
        emit("error", {
          type: "error",
          error: {
            type: "api_error",
            message: typeof error.message === "string" ? error.message : "Upstream response failed",
          },
        });
        return events.slice(emittedFrom);
      }

      if (typeof delta.reasoning_content === "string" && delta.reasoning_content.length > 0) {
        if (openThinkingBlock === null) {
          closeTextBlock();
          openThinkingBlock = nextBlockIndex++;
          emit("content_block_start", {
            type: "content_block_start",
            index: openThinkingBlock,
            content_block: { type: "thinking", thinking: "" },
          });
        }
        emit("content_block_delta", {
          type: "content_block_delta",
          index: openThinkingBlock,
          delta: { type: "thinking_delta", thinking: delta.reasoning_content },
        });
      }

      if (typeof delta.content === "string" && delta.content.length > 0) {
        if (openTextBlock === null) {
          closeThinkingBlock();
          openTextBlock = nextBlockIndex++;
          emit("content_block_start", {
            type: "content_block_start",
            index: openTextBlock,
            content_block: { type: "text", text: "" },
          });
        }
        emit("content_block_delta", {
          type: "content_block_delta",
          index: openTextBlock,
          delta: { type: "text_delta", text: delta.content },
        });
      }

      for (const call of Array.isArray(delta.tool_calls) ? delta.tool_calls : []) {
        const item = call as Record<string, unknown> | null;
        if (!item || typeof item.index !== "number") continue;
        let accumulator = toolCalls.get(item.index);
        const fn = (item.function ?? {}) as Record<string, unknown>;
        if (!accumulator) {
          closeTextBlock();
          closeThinkingBlock();
          accumulator = {
            index: item.index,
            id: typeof item.id === "string" ? item.id : `toolu_${item.index}`,
            name: typeof fn.name === "string" ? fn.name : "",
            blockIndex: nextBlockIndex++,
            started: false,
          };
          toolCalls.set(item.index, accumulator);
        }
        if (typeof item.id === "string" && item.id) accumulator.id = item.id;
        if (typeof fn.name === "string" && fn.name && !accumulator.started) accumulator.name = fn.name;
        if (!accumulator.started) {
          accumulator.started = true;
          emit("content_block_start", {
            type: "content_block_start",
            index: accumulator.blockIndex,
            content_block: { type: "tool_use", id: accumulator.id, name: accumulator.name, input: {} },
          });
        }
        if (typeof fn.arguments === "string" && fn.arguments.length > 0) {
          emit("content_block_delta", {
            type: "content_block_delta",
            index: accumulator.blockIndex,
            delta: { type: "input_json_delta", partial_json: fn.arguments },
          });
        }
      }

      const finishReason = choice?.finish_reason;
      if (typeof finishReason === "string") stopReason = mapFinishReason(finishReason);
      return events.slice(emittedFrom);
    },
    finish(finalUsage) {
      // 已失败的流不再补收尾事件(CLI 侧据 message_stop 判定"正常完成")。
      if (failed) return [];
      const emittedFrom = events.length;
      if (!emittedStart) {
        ensureStart(undefined, undefined);
      }
      closeTextBlock();
      closeThinkingBlock();
      for (const [, accumulator] of [...toolCalls.entries()].sort((a, b) => a[0] - b[0])) {
        if (accumulator.started) {
          emit("content_block_stop", { type: "content_block_stop", index: accumulator.blockIndex });
        }
      }
      applyUsage(finalUsage);
      emit("message_delta", {
        type: "message_delta",
        delta: { stop_reason: stopReason, stop_sequence: null },
        usage: {
          ...(inputTokens > 0 || cacheReadTokens > 0 ? { input_tokens: inputTokens } : {}),
          output_tokens: outputTokens,
          ...(cacheReadTokens > 0 ? { cache_read_input_tokens: cacheReadTokens } : {}),
          ...(cacheCreationTokens > 0 ? { cache_creation_input_tokens: cacheCreationTokens } : {}),
        },
      });
      emit("message_stop", { type: "message_stop" });
      return events.slice(emittedFrom);
    },
  };
}

// ---------- HTTP 层 ----------

export interface TranslationProxy {
  readonly url: string;
  readonly port: number;
  setUpstream(config: TranslationUpstreamConfig): void;
  /** 当前正在转发的请求数（用于运行时安全淘汰未引用代理，避免打断在途请求） */
  inFlightCount(): number;
  /** 最近一次入站请求/响应活动时间戳 */
  lastActivityAt(): number;
  close(): Promise<void>;
}

const MAX_PROXY_REQUEST_BYTES = 32 * 1024 * 1024;
const UPSTREAM_REQUEST_TIMEOUT_MS = 120_000;
const CONTEXT_LIMIT_HINT_PATTERN =
  /(?:input\s*\(\d+\s*tokens?\)\s*is\s*longer\s*than\s*the\s*model['’]?s\s*context\s*length\s*\((\d+)\s*tokens?\)|maximum\s*context\s*length\s*is\s*(\d+)\s*tokens)/i;

interface UpstreamState {
  config: TranslationUpstreamConfig;
}

function estimateInputTokens(body: Record<string, unknown>): number {
  let characters = 0;
  const walk = (value: unknown): void => {
    if (typeof value === "string") characters += value.length;
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(body);
  return Math.ceil(characters / 4);
}

function writeSse(res: http.ServerResponse, event: AnthropicStreamEvent): void {
  res.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
}

/**
 * 智能生成 OpenAI 上游候选端点:
 * - 已含 /chat/completions 或 /responses 后缀: 原样使用
 * - 路径末尾已带版本号(如 /v1、/v3、/v4、/v1beta): 直接追加端点
 * - 根路径缺版本号: 优先尝试 /v1/<endpoint>，404/405 时自动回退 <base>/<endpoint>
 */
export function candidateOpenAiUrls(baseUrl: string, isResponses: boolean): string[] {
  const normalized = normalizeBaseUrl(baseUrl);
  const suffix = isResponses ? "/responses" : "/chat/completions";
  if (normalized.toLowerCase().endsWith(suffix)) {
    return [normalized];
  }
  const clean = normalized
    .replace(/\/v1\/(chat\/completions|responses)$/i, "/v1")
    .replace(/\/(chat\/completions|responses)$/i, "")
    .replace(/\/+$/, "");
  if (/\/v\d+[a-z]*$/i.test(clean)) {
    return [`${clean}${suffix}`];
  }
  return [`${clean}/v1${suffix}`, `${clean}${suffix}`];
}

export function createTranslationProxy(log: (message: string) => void): Promise<TranslationProxy> {
  const state: UpstreamState = { config: { apiType: "openai-chat-completions", baseUrl: "" } };
  const resolvedUrlCache = new Map<string, string>();
  let inFlight = 0;
  let lastActive = Date.now();
  const server = http.createServer((req, res) => {
    inFlight += 1;
    lastActive = Date.now();
    let settledFlight = false;
    const settleFlight = () => {
      if (settledFlight) return;
      settledFlight = true;
      inFlight = Math.max(0, inFlight - 1);
      lastActive = Date.now();
    };
    res.once("close", settleFlight);
    res.once("finish", settleFlight);

    const hostHeader = req.headers.host;
    if (hostHeader !== undefined && !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(hostHeader)) {
      settleFlight();
      if (!res.headersSent && !res.destroyed) res.writeHead(403, { "content-type": "application/json" });
      if (!res.writableEnded && !res.destroyed) res.end(JSON.stringify({ type: "error", error: { type: "permission_error", message: "Invalid Host header" } }));
      req.destroy();
      return;
    }
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let payloadTooLarge = false;
    req.on("error", (error) => {
      settleFlight();
      log(`翻译代理入站请求错误: ${String(error)}`);
      if (!res.writableEnded && !res.destroyed) res.destroy();
    });
    req.on("data", (chunk: Buffer) => {
      if (payloadTooLarge) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_PROXY_REQUEST_BYTES) {
        payloadTooLarge = true;
        chunks.length = 0;
        if (!res.headersSent && !res.destroyed) {
          res.writeHead(413, { "content-type": "application/json" });
        }
        if (!res.writableEnded && !res.destroyed) {
          res.end(
            JSON.stringify({
              type: "error",
              error: { type: "invalid_request_error", message: "Request body exceeds translation proxy limit" },
            }),
          );
        }
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", async () => {
      if (payloadTooLarge) return;
      const raw = Buffer.concat(chunks).toString("utf8");
      const url = req.url ?? "";
      try {
        // count_tokens:CLI 上下文管理调用;代理侧以 4 字符/token 估算,不转发上游。
        if (url.includes("/messages/count_tokens")) {
          let estimate = 0;
          try {
            estimate = estimateInputTokens(JSON.parse(raw) as Record<string, unknown>);
          } catch {
            estimate = 0;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ input_tokens: estimate }));
          return;
        }
        if (!url.includes("/v1/messages") && !url.includes("/messages")) {
          res.writeHead(404, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: { type: "not_found_error", message: `Unknown path ${url}` } }));
          return;
        }
        if (!state.config.baseUrl) {
          res.writeHead(503, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              type: "error",
              error: { type: "api_error", message: "Translation proxy has no active upstream provider" },
            }),
          );
          return;
        }
        await handleMessagesRequest(raw, req, res, state.config, log, resolvedUrlCache);
      } catch (error) {
        log(`翻译代理请求处理失败: ${String(error)}`);
        if (!res.headersSent) {
          res.writeHead(500, { "content-type": "application/json" });
        }
        try {
          res.end(
            JSON.stringify({
              type: "error",
              error: { type: "api_error", message: `Translation proxy error: ${String(error)}` },
            }),
          );
        } catch {
          // 客户端已断开
        }
      }
    });
  });
  // 本地回环 + 随机端口;仅本进程的 CLI 子进程访问。
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address() as net.AddressInfo;
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        port: address.port,
        setUpstream(config: TranslationUpstreamConfig) {
          state.config = config;
        },
        inFlightCount: () => inFlight,
        lastActivityAt: () => lastActive,
        close: () =>
          new Promise<void>((resolveClose) => {
            server.close(() => resolveClose());
          }),
      });
    });
  });
}

async function handleMessagesRequest(
  raw: string,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  upstream: TranslationUpstreamConfig,
  log: (message: string) => void,
  resolvedUrlCache: Map<string, string>,
): Promise<void> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "Invalid JSON" } }));
    return;
  }
  const stream = parsed.stream === true;
  const isResponses = upstream.apiType === "openai-responses";
  const translated = isResponses
    ? (translateAnthropicRequestToResponses(parsed).request as Record<string, unknown>)
    : translateAnthropicRequestToChatCompletions(parsed);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...(upstream.apiKey ? { Authorization: `Bearer ${upstream.apiKey}` } : {}),
    ...(upstream.headers ?? {}),
  };
  const candidates = candidateOpenAiUrls(upstream.baseUrl, isResponses);
  const cacheKey = `${upstream.apiType}:${normalizeBaseUrl(upstream.baseUrl)}`;
  const cachedTarget = resolvedUrlCache.get(cacheKey);
  const orderedTargets =
    cachedTarget && candidates.includes(cachedTarget)
      ? [cachedTarget, ...candidates.filter((item) => item !== cachedTarget)]
      : candidates;
  const body = JSON.stringify(translated);
  const sendErrorJson = (statusCode: number, message: string): void => {
    if (!res.headersSent && !res.destroyed) {
      res.writeHead(statusCode, { "content-type": "application/json" });
    }
    if (!res.writableEnded && !res.destroyed) {
      try {
        res.end(JSON.stringify({ type: "error", error: { type: "api_error", message } }));
      } catch {
        // 客户端已断开
      }
    }
  };
  let activeUpstreamReq: http.ClientRequest | undefined;
  res.on("close", () => {
    if (!res.writableEnded && activeUpstreamReq && !activeUpstreamReq.destroyed) {
      activeUpstreamReq.destroy();
    }
  });
  const dispatchUpstream = (attemptIndex: number): void => {
    const target = orderedTargets[attemptIndex];
    log(`翻译代理 → 上游 ${target} (stream=${stream})`);
    const transport = target.startsWith("https:") ? https : http;
    const upstreamReq = transport.request(
      target,
      { method: "POST", headers: { ...headers, "content-length": Buffer.byteLength(body) } },
      (upstreamRes) => {
        const status = upstreamRes.statusCode ?? 502;
        if ((status === 404 || status === 405) && attemptIndex + 1 < orderedTargets.length) {
          resolvedUrlCache.delete(cacheKey);
          let settled = false;
          const retryNext = () => {
            if (settled) return;
            settled = true;
            if (!res.destroyed && !res.writableEnded) {
              dispatchUpstream(attemptIndex + 1);
            }
          };
          upstreamRes.on("error", (error) => {
            log(`上游 ${status} 回退排空失败(${target}): ${String(error)}`);
            retryNext();
          });
          upstreamRes.on("end", retryNext);
          upstreamRes.resume();
          return;
        }
        if (status >= 400) {
          // 上游错误 → Anthropic error 信封
          const errorChunks: Buffer[] = [];
          let errorBytes = 0;
          let errorOversized = false;
          upstreamRes.on("data", (chunk: Buffer) => {
            if (errorOversized) return;
            errorBytes += chunk.length;
            if (errorBytes > 16 * 1024 * 1024) {
              errorOversized = true;
              errorChunks.length = 0;
              upstreamRes.destroy();
              sendErrorJson(502, "Upstream error response exceeded limit");
              return;
            }
            errorChunks.push(chunk);
          });
          upstreamRes.on("error", (error) => {
            log(`上游错误响应读取失败: ${String(error)}`);
            sendErrorJson(502, `Upstream error response failed: ${String(error)}`);
          });
          upstreamRes.on("end", () => {
            const text = Buffer.concat(errorChunks).toString("utf8");
            let message = text.slice(0, 2000);
            try {
              const parsedError = JSON.parse(text) as Record<string, unknown>;
              const inner = (parsedError.error ?? parsedError) as Record<string, unknown>;
              if (inner && typeof inner.message === "string") message = inner.message;
            } catch {
              // 保留原文
            }
            const ctxMatch = CONTEXT_LIMIT_HINT_PATTERN.exec(message);
            if (ctxMatch) {
              const limit = ctxMatch[1] ?? ctxMatch[2];
              log(`上游拒绝超长上下文(真实上限约 ${limit} tokens): 若自定义模型配置了更大的 contextWindow，请调低至 <= ${limit} 并留足输出余量`);
            }
            sendErrorJson(status, message);
          });
          return;
        }
        resolvedUrlCache.set(cacheKey, target);
        if (!stream) {
          const responseChunks: Buffer[] = [];
          let responseBytes = 0;
          let responseOversized = false;
          upstreamRes.on("data", (chunk: Buffer) => {
            if (responseOversized) return;
            responseBytes += chunk.length;
            if (responseBytes > 64 * 1024 * 1024) {
              responseOversized = true;
              responseChunks.length = 0;
              upstreamRes.destroy();
              sendErrorJson(502, "Upstream response exceeded 64 MiB limit");
              return;
            }
            responseChunks.push(chunk);
          });
          upstreamRes.on("error", (error) => {
            log(`上游非流式响应读取失败: ${String(error)}`);
            sendErrorJson(502, `Upstream response failed: ${String(error)}`);
          });
          upstreamRes.on("end", () => {
            try {
              const payload = JSON.parse(Buffer.concat(responseChunks).toString("utf8")) as Record<string, unknown>;
              const translatedResponse = isResponses
                ? translateResponsesResponseToAnthropic(payload, "")
                : translateChatCompletionsResponseToAnthropic(payload, "");
              if (!res.headersSent && !res.destroyed) {
                res.writeHead(200, { "content-type": "application/json" });
              }
              if (!res.writableEnded && !res.destroyed) {
                res.end(JSON.stringify(translatedResponse));
              }
            } catch (error) {
              sendErrorJson(502, `上游响应解析失败: ${String(error)}`);
            }
          });
          return;
        }
        // 流式:SSE 行解析(chunk 边界安全)→ 增量翻译器 → Anthropic SSE
        if (!res.headersSent && !res.destroyed) {
          res.writeHead(200, {
            "content-type": "text/event-stream",
            "cache-control": "no-cache",
            connection: "keep-alive",
          });
        }
        const translator = isResponses
          ? createResponsesStreamTranslator("")
          : createChatCompletionsStreamTranslator("");
        // 是否见过真正的 SSE data: 行。上游忽略 stream:true 直接回一段 JSON 时,
        // 下面所有行都因无 data: 前缀被丢弃,而 finish() 仍会补出 message_start+delta+stop
        // —— CLI 据此认为"本轮正常完成但内容为空",用户只看到空白回复且无任何错误信号。
        let sawSseData = false;
        const processSseLine = (line: string) => {
          if (!line.startsWith("data:")) return;
          sawSseData = true;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") return;
          try {
            const chunk = JSON.parse(payload) as Record<string, unknown>;
            for (const event of translator.feed(chunk)) writeSse(res, event);
          } catch (error) {
            log(`SSE chunk 解析失败(忽略): ${String(error)}`);
          }
        };
        let buffer = "";
        upstreamRes.setEncoding("utf8");
        upstreamRes.on("data", (fragment: string) => {
          if (res.destroyed || res.writableEnded) return;
          buffer += fragment;
          if (buffer.length > 16 * 1024 * 1024) {
            buffer = "";
            upstreamRes.destroy();
            res.end();
            return;
          }
          let index = buffer.indexOf("\n");
          while (index >= 0) {
            const line = buffer.slice(0, index).trimEnd();
            buffer = buffer.slice(index + 1);
            index = buffer.indexOf("\n");
            processSseLine(line);
          }
        });
        upstreamRes.on("end", () => {
          if (!res.destroyed && !res.writableEnded) {
            if (buffer.trim().length > 0) {
              processSseLine(buffer.trimEnd());
              buffer = "";
            }
            // 有响应体却一行 SSE 都没有 → 上游没按流式返回。此时若照常 finish(),
            // CLI 会收到一条格式完好但空内容的"正常完成"消息(空白回复、零错误信号)。
            // 改为发 Anthropic error 事件让 CLI 侧显式报错。
            if (!sawSseData) {
              log("上游未按 SSE 流式返回(忽略 stream 请求),回 error 事件");
              writeSse(res, {
                event: "error",
                data: {
                  type: "error",
                  error: {
                    type: "api_error",
                    message: "Upstream did not return a Server-Sent Events stream (streaming was requested but the response was not SSE).",
                  },
                },
              });
              res.end();
              return;
            }
            for (const event of translator.finish()) writeSse(res, event);
            res.end();
          }
        });
        upstreamRes.on("error", (error) => {
          log(`上游流错误: ${String(error)}`);
          // Anthropic SSE 要求以 message_stop(或 error 事件)收尾。只 res.end() 会让
          // CLI 侧解析器收到截断的流 —— 挂起或报不可辨识的错。这里补发 error 事件。
          if (!res.destroyed && !res.writableEnded) {
            writeSse(res, {
              event: "error",
              data: {
                type: "error",
                error: { type: "api_error", message: `Upstream stream failed: ${String(error)}` },
              },
            });
            res.end();
          }
        });
      },
    );
    activeUpstreamReq = upstreamReq;
    upstreamReq.setTimeout(UPSTREAM_REQUEST_TIMEOUT_MS, () => {
      if (!upstreamReq.destroyed) {
        log(`上游请求超时(${UPSTREAM_REQUEST_TIMEOUT_MS}ms): ${target}`);
        upstreamReq.destroy(new Error(`Upstream request timed out after ${UPSTREAM_REQUEST_TIMEOUT_MS}ms`));
      }
    });
    upstreamReq.on("error", (error) => {
      log(`上游请求失败: ${String(error)}`);
      sendErrorJson(502, `Upstream request failed: ${String(error)}`);
    });
    upstreamReq.end(body);
  };
  void req;
  dispatchUpstream(0);
}
