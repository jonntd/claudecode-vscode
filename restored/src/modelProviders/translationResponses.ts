// 有意添加(非原版):openai-responses 方言翻译器——Anthropic Messages ⇄ OpenAI Responses API。
// 与 translationProxy.ts 的 chat-completions 翻译器同构(纯函数 + 增量流翻译器,HTTP 层按上游 apiType 分派)。
// 形状依据 OpenAI Responses API:v1 POST {base}/responses;输入 input items(system→instructions、
// function_call/function_call_output 历史回放)、输出 output items(reasoning/message/function_call)、
// 流式事件 response.*(created/output_item.added/output_text.delta/function_call_arguments.delta/
// completed/failed)。
interface ResponsesRequestLike {
  readonly model?: unknown;
  readonly max_tokens?: unknown;
  readonly system?: unknown;
  readonly messages?: unknown;
  readonly tools?: unknown;
  readonly tool_choice?: unknown;
  readonly temperature?: unknown;
  readonly top_p?: unknown;
  readonly stream?: unknown;
}

type InputItem = Record<string, unknown>;

/** Anthropic 消息数组 → Responses input items(system 抽离为 instructions;tool 历史转 function_call/output)。 */
export function translateAnthropicRequestToResponses(
  body: ResponsesRequestLike,
): { request: Record<string, unknown>; instructions?: string } {
  const input: InputItem[] = [];
  let instructions: string | undefined;
  const system = body.system;
  if (typeof system === "string" && system.length > 0) {
    instructions = system;
  } else if (Array.isArray(system)) {
    const joined = system
      .map((entry) =>
        entry && typeof entry === "object" && (entry as { type?: unknown }).type === "text"
          ? String((entry as { text?: unknown }).text ?? "")
          : "",
      )
      .filter((entry) => entry.length > 0)
      .join("\n");
    if (joined) instructions = joined;
  }

  for (const message of Array.isArray(body.messages) ? body.messages : []) {
    const item = message as Record<string, unknown> | null;
    if (!item || (item.role !== "user" && item.role !== "assistant")) continue;
    const role = item.role;
    if (typeof item.content === "string") {
      if (item.content.length > 0) {
        input.push(
          role === "user"
            ? { role: "user", content: [{ type: "input_text", text: item.content }] }
            : { role: "assistant", content: [{ type: "output_text", text: item.content }] },
        );
      }
      continue;
    }
    for (const block of Array.isArray(item.content) ? item.content : []) {
      const entry = block as Record<string, unknown> | null;
      if (!entry || typeof entry !== "object") continue;
      const type = entry.type;
      if (type === "text" && typeof entry.text === "string") {
        input.push(
          role === "user"
            ? { role: "user", content: [{ type: "input_text", text: entry.text }] }
            : { role: "assistant", content: [{ type: "output_text", text: entry.text }] },
        );
        continue;
      }
      if (role === "assistant" && type === "tool_use") {
        input.push({
          type: "function_call",
          call_id: typeof entry.id === "string" ? entry.id : `call_${input.length}`,
          name: typeof entry.name === "string" ? entry.name : "unknown",
          arguments: JSON.stringify(entry.input ?? {}),
        });
        continue;
      }
      if (role === "user" && type === "tool_result") {
        const inner = entry.content;
        const text =
          typeof inner === "string"
            ? inner
            : Array.isArray(inner)
              ? inner
                  .map((part) =>
                    part && typeof part === "object" && (part as { type?: unknown }).type === "text"
                      ? String((part as { text?: unknown }).text ?? "")
                      : "",
                  )
                  .join("")
              : "";
        input.push({
          type: "function_call_output",
          call_id: typeof entry.tool_use_id === "string" ? entry.tool_use_id : "",
          output: text,
        });
        continue;
      }
      if (type === "image") {
        const source = entry.source as Record<string, unknown> | undefined;
        if (source && source.type === "base64" && typeof source.data === "string") {
          input.push({
            role: "user",
            content: [{ type: "input_image", image_url: `data:${String(source.media_type ?? "image/png")};base64,${source.data}` }],
          });
        }
        continue;
      }
      if (type === "document") {
        const source = entry.source as Record<string, unknown> | undefined;
        const title = typeof entry.title === "string" && entry.title.length > 0 ? entry.title : "document";
        if (source && source.type === "text" && typeof source.data === "string") {
          input.push({
            role: "user",
            content: [{ type: "input_text", text: `<document title="${title}">\n${source.data}\n</document>` }],
          });
        } else if (source && source.type === "base64" && typeof source.data === "string") {
          const media = String(source.media_type ?? "application/pdf");
          input.push({
            role: "user",
            content: [{ type: "input_file", filename: title, file_data: `data:${media};base64,${source.data}` }],
          });
        }
        continue;
      }
      // thinking 块无 Responses 回放位,丢弃(当前轮推理由 reasoning output item 承载)。
    }
  }

  const tools = Array.isArray(body.tools)
    ? body.tools
        .map((tool): Record<string, unknown> | null => {
          const entry = tool as Record<string, unknown> | null;
          if (!entry || typeof entry.name !== "string") return null;
          return {
            type: "function",
            name: entry.name,
            ...(entry.description !== undefined ? { description: entry.description } : {}),
            parameters: entry.input_schema ?? { type: "object", properties: {} },
          };
        })
        .filter((tool): tool is Record<string, unknown> => tool !== null)
    : undefined;
  const hasTools = tools !== undefined && tools.length > 0;

  const toolChoice = body.tool_choice as Record<string, unknown> | undefined;
  let mappedToolChoice: unknown;
  if (toolChoice && typeof toolChoice === "object") {
    if (toolChoice.type === "auto") mappedToolChoice = "auto";
    else if (toolChoice.type === "any") mappedToolChoice = "required";
    else if (toolChoice.type === "tool" && typeof toolChoice.name === "string")
      mappedToolChoice = { type: "function", name: toolChoice.name };
  }

  return {
    instructions,
    request: {
      ...(typeof body.model === "string" ? { model: body.model } : {}),
      input,
      ...(instructions !== undefined ? { instructions } : {}),
      ...(hasTools ? { tools } : {}),
      ...(mappedToolChoice !== undefined && hasTools ? { tool_choice: mappedToolChoice } : {}),
      // max_tokens → Responses 的 max_output_tokens。
      ...(body.max_tokens !== undefined ? { max_output_tokens: body.max_tokens } : {}),
      ...(body.temperature !== undefined ? { temperature: body.temperature } : {}),
      ...(body.top_p !== undefined ? { top_p: body.top_p } : {}),
      ...(body.stream === true ? { stream: true } : {}),
      // 无状态直通:不依赖服务端 conversation 状态。
      store: false,
    },
  };
}

function mapResponsesStopReason(status: unknown, incompleteDetails: unknown, hasFunctionCalls: boolean): string {
  if (incompleteDetails && typeof incompleteDetails === "object") {
    if ((incompleteDetails as { reason?: unknown }).reason === "max_output_tokens") return "max_tokens";
  }
  if (hasFunctionCalls) return "tool_use";
  if (status === "completed" || status === "incomplete") return "end_turn";
  return "end_turn";
}

function extractResponsesUsageTokens(usage: Record<string, unknown>): {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
} {
  const inputDetails = (usage.input_tokens_details ?? {}) as Record<string, unknown>;
  const rawInput = Number(usage.input_tokens ?? 0);
  const totalInput = Number.isFinite(rawInput) && rawInput > 0 ? rawInput : 0;
  const rawCached = Number(inputDetails.cached_tokens ?? usage.cache_read_input_tokens ?? 0);
  const cacheReadTokens = Number.isFinite(rawCached) && rawCached > 0 ? rawCached : 0;
  const rawOutput = Number(usage.output_tokens ?? 0);
  const outputTokens = Number.isFinite(rawOutput) && rawOutput > 0 ? rawOutput : 0;
  return {
    inputTokens: Math.max(0, totalInput - cacheReadTokens),
    outputTokens,
    cacheReadTokens,
  };
}

/** Responses 非流式响应 → Anthropic message 信封。 */
export function translateResponsesResponseToAnthropic(
  payload: Record<string, unknown>,
  fallbackModel: string,
): Record<string, unknown> {
  const content: Array<Record<string, unknown>> = [];
  let hasFunctionCalls = false;
  for (const output of Array.isArray(payload.output) ? payload.output : []) {
    const item = output as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;
    if (item.type === "reasoning") {
      const summary = Array.isArray(item.summary)
        ? item.summary
            .map((entry) =>
              entry && typeof entry === "object" && typeof (entry as { text?: unknown }).text === "string"
                ? (entry as { text: string }).text
                : "",
            )
            .join("")
        : "";
      const reasoningText = Array.isArray(item.content)
        ? item.content
            .map((entry) =>
              entry && typeof entry === "object" && typeof (entry as { text?: unknown }).text === "string"
                ? (entry as { text: string }).text
                : "",
            )
            .join("")
        : "";
      const thinking = [summary, reasoningText].filter((entry) => entry.length > 0).join("\n");
      if (thinking) content.push({ type: "thinking", thinking });
      continue;
    }
    if (item.type === "message" && Array.isArray(item.content)) {
      for (const part of item.content) {
        const entry = part as Record<string, unknown> | null;
        if (entry && entry.type === "output_text" && typeof entry.text === "string" && entry.text.length > 0) {
          content.push({ type: "text", text: entry.text });
        }
      }
      continue;
    }
    if (item.type === "function_call") {
      hasFunctionCalls = true;
      let parsedInput: unknown = {};
      if (typeof item.arguments === "string" && item.arguments.length > 0) {
        try {
          parsedInput = JSON.parse(item.arguments);
        } catch {
          parsedInput = {};
        }
      }
      content.push({
        type: "tool_use",
        id: typeof item.call_id === "string" ? item.call_id : `toolu_${content.length}`,
        name: typeof item.name === "string" ? item.name : "unknown",
        input: parsedInput,
      });
    }
  }
  const usage = extractResponsesUsageTokens((payload.usage ?? {}) as Record<string, unknown>);
  return {
    id: typeof payload.id === "string" ? payload.id : "msg_translated",
    type: "message",
    role: "assistant",
    model: typeof payload.model === "string" ? payload.model : fallbackModel,
    content,
    stop_reason: mapResponsesStopReason(payload.status, payload.incomplete_details, hasFunctionCalls),
    stop_sequence: null,
    usage: {
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      ...(usage.cacheReadTokens > 0 ? { cache_read_input_tokens: usage.cacheReadTokens } : {}),
    },
  };
}

export interface AnthropicStreamEvent {
  readonly event: string;
  readonly data: Record<string, unknown>;
}

/** Responses 流式增量翻译器:feed 一个 SSE JSON 事件(response.*),吐出零或多条 Anthropic SSE 事件。 */
export function createResponsesStreamTranslator(fallbackModel: string): {
  feed(event: Record<string, unknown>): AnthropicStreamEvent[];
  finish(): AnthropicStreamEvent[];
} {
  const events: AnthropicStreamEvent[] = [];
  let emittedStart = false;
  let failed = false;
  let nextBlockIndex = 0;
  let openTextBlock: number | null = null;
  let openThinkingBlock: number | null = null;
  let messageId = "msg_translated";
  let model = fallbackModel;
  let stopReason = "end_turn";
  let hasFunctionCalls = false;
  let inputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;
  const outputIndexToBlock = new Map<number, number>();

  const emit = (event: string, data: Record<string, unknown>) => events.push({ event, data });

  const ensureStart = (response: Record<string, unknown> | undefined) => {
    if (emittedStart) return;
    emittedStart = true;
    if (response && typeof response.id === "string") messageId = response.id;
    if (response && typeof response.model === "string") model = response.model;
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
        usage: { input_tokens: 0, output_tokens: 0 },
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
  const closeAllOpen = () => {
    closeTextBlock();
    closeThinkingBlock();
  };

  return {
    feed(event) {
      // 只返回本次新增事件(chat 翻译器同款教训:重放累积数组会在 HTTP 路径重复 message_start)。
      const emittedFrom = events.length;
      const type = event.type as string | undefined;
      const response = event.response as Record<string, unknown> | undefined;
      switch (type) {
        case "response.created":
        case "response.in_progress": {
          ensureStart(response);
          break;
        }
        case "response.output_item.added": {
          ensureStart(undefined);
          const item = event.item as Record<string, unknown> | undefined;
          const outputIndex = typeof event.output_index === "number" ? event.output_index : -1;
          if (item && item.type === "reasoning") {
            closeTextBlock();
            openThinkingBlock = nextBlockIndex++;
            outputIndexToBlock.set(outputIndex, openThinkingBlock);
            emit("content_block_start", {
              type: "content_block_start",
              index: openThinkingBlock,
              content_block: { type: "thinking", thinking: "" },
            });
          } else if (item && item.type === "function_call") {
            hasFunctionCalls = true;
            closeAllOpen();
            const blockIndex = nextBlockIndex++;
            outputIndexToBlock.set(outputIndex, blockIndex);
            emit("content_block_start", {
              type: "content_block_start",
              index: blockIndex,
              content_block: {
                type: "tool_use",
                id: typeof item.call_id === "string" ? item.call_id : `toolu_${blockIndex}`,
                name: typeof item.name === "string" ? item.name : "unknown",
                input: {},
              },
            });
          }
          // message item:等 content_part/text delta 再开块。
          break;
        }
        case "response.reasoning_summary_text.delta":
        case "response.reasoning_text.delta": {
          ensureStart(undefined);
          if (openThinkingBlock === null) {
            closeTextBlock();
            openThinkingBlock = nextBlockIndex++;
            emit("content_block_start", {
              type: "content_block_start",
              index: openThinkingBlock,
              content_block: { type: "thinking", thinking: "" },
            });
          }
          if (typeof event.delta === "string") {
            emit("content_block_delta", {
              type: "content_block_delta",
              index: openThinkingBlock,
              delta: { type: "thinking_delta", thinking: event.delta },
            });
          }
          break;
        }
        case "response.output_text.delta": {
          ensureStart(undefined);
          if (typeof event.delta !== "string") break;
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
            delta: { type: "text_delta", text: event.delta },
          });
          break;
        }
        case "response.function_call_arguments.delta": {
          ensureStart(undefined);
          const outputIndex = typeof event.output_index === "number" ? event.output_index : -1;
          const blockIndex = outputIndexToBlock.get(outputIndex);
          if (blockIndex !== undefined && typeof event.delta === "string") {
            emit("content_block_delta", {
              type: "content_block_delta",
              index: blockIndex,
              delta: { type: "input_json_delta", partial_json: event.delta },
            });
          }
          break;
        }
        case "response.output_item.done": {
          const outputIndex = typeof event.output_index === "number" ? event.output_index : -1;
          const blockIndex = outputIndexToBlock.get(outputIndex);
          if (blockIndex !== undefined) {
            emit("content_block_stop", { type: "content_block_stop", index: blockIndex });
            outputIndexToBlock.delete(outputIndex);
            if (openTextBlock === blockIndex) openTextBlock = null;
            if (openThinkingBlock === blockIndex) openThinkingBlock = null;
          }
          break;
        }
        case "response.completed": {
          ensureStart(response);
          closeAllOpen();
          for (const [, blockIndex] of [...outputIndexToBlock.entries()].sort((a, b) => a[0] - b[0])) {
            emit("content_block_stop", { type: "content_block_stop", index: blockIndex });
          }
          outputIndexToBlock.clear();
          if (response) {
            stopReason = mapResponsesStopReason(response.status, response.incomplete_details, hasFunctionCalls);
            const usage = response.usage as Record<string, unknown> | undefined;
            if (usage) {
              const parsed = extractResponsesUsageTokens(usage);
              if (usage.input_tokens !== undefined) inputTokens = parsed.inputTokens;
              if (usage.output_tokens !== undefined) outputTokens = parsed.outputTokens;
              if (
                (usage.input_tokens_details as Record<string, unknown> | undefined)?.cached_tokens !== undefined ||
                usage.cache_read_input_tokens !== undefined
              ) {
                cacheReadTokens = parsed.cacheReadTokens;
              }
            }
          }
          emit("message_delta", {
            type: "message_delta",
            delta: { stop_reason: stopReason, stop_sequence: null },
            usage: {
              ...(inputTokens > 0 || cacheReadTokens > 0 ? { input_tokens: inputTokens } : {}),
              output_tokens: outputTokens,
              ...(cacheReadTokens > 0 ? { cache_read_input_tokens: cacheReadTokens } : {}),
            },
          });
          emit("message_stop", { type: "message_stop" });
          break;
        }
        case "response.failed": {
          // 上游失败:Anthropic 协议的 error 事件(CLI 侧可见报错),随后的 completed 不再来。
          failed = true;
          const error = (response?.error ?? {}) as Record<string, unknown>;
          emit("error", {
            type: "error",
            error: {
              type: "api_error",
              message: typeof error.message === "string" ? error.message : "Upstream response failed",
            },
          });
          break;
        }
        default:
          // response.content_part.added/done、output_text.done、annotation 事件等:对 Anthropic 面无操作。
          break;
      }
      return events.slice(emittedFrom);
    },
    finish() {
      // 正常流以 response.completed 收尾(finish 是断流兜底:半开块补 close + 收尾事件);已失败流不再补收尾。
      if (failed) return [];
      const emittedFrom = events.length;
      if (events.every((entry) => entry.event !== "message_stop")) {
        ensureStart(undefined);
        closeAllOpen();
        for (const [, blockIndex] of [...outputIndexToBlock.entries()].sort((a, b) => a[0] - b[0])) {
          emit("content_block_stop", { type: "content_block_stop", index: blockIndex });
        }
        emit("message_delta", {
          type: "message_delta",
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: {
            ...(inputTokens > 0 || cacheReadTokens > 0 ? { input_tokens: inputTokens } : {}),
            output_tokens: outputTokens,
            ...(cacheReadTokens > 0 ? { cache_read_input_tokens: cacheReadTokens } : {}),
          },
        });
        emit("message_stop", { type: "message_stop" });
      }
      return events.slice(emittedFrom);
    },
  };
}
