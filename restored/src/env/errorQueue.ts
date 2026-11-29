/**
 * 错误队列（sl 模块）：logError（to）+ ErrorQueue（iye），sink 未挂接时缓存、--hard-fail 检测。
 *
 * 来源：vendor/bundle.pretty.js 16995-17085
 *   - [16995-17053]  iye → ErrorQueue（remember/dispatch/attachSink/isHardFailMode/reset）
 *   - [17054-17073]  to → logError（Bedrock/Vertex/Foundry/AnthropicAWS/GoogleCloud/Mantle
 *                     或 DISABLE_ERROR_REPORTING / essential-traffic 时静默）
 *   - [17074-17075]  J_t = 100、Q_t = 1000
 *   - [17075-17085]  sl 模块装配（oye 实例化；init 依赖 Zt/CP/tye/rye/Qo/Fe/UC/Wi/kn，
 *                     其中 CP/rye 的标签常量见 messageTags.ts / pastedContent.ts，
 *                     Wi/kn 为跨批依赖，本模块无功能性使用）
 *   - 跨段借用：tw（@109-111）、Fre（@146-159）随本文件还原。
 *
 * 原始压缩符号 → 新命名对照表：
 *   iye  → ErrorQueue
 *   J_t  → MAX_REMEMBERED_ERRORS     （100）
 *   Q_t  → MAX_QUEUED_BEFORE_SINK    （1000）
 *   oye  → globalErrorQueue
 *   to   → logError
 *   tw   → toError
 *   Fre  → composeErrorTelemetryText
 *   xt   → isTruthyEnvValue（src/core/envBooleans）
 *   pK   → isEssentialTrafficOnly（./telemetryGate）
 */

import { isTruthyEnvValue } from "../core/envBooleans";
import { isEssentialTrafficOnly } from "./telemetryGate";

/** 已记忆错误（recentErrors 元素）。 */
export interface RememberedError {
  error: string;
  timestamp: string;
}

/** 错误队列条目（dispatch 分派形态）。
 * bundle 内唯一的 dispatch 产物来自 to()（{type:"error", error: Error 实例}）；
 * mcpError/mcpDebug 变体的生产点在别的批次（sink.logMCPError/logMCPDebug 的 serverName 参数）。
 */
export type ErrorQueueEntry =
  | { type: "error"; error: Error }
  | { type: "mcpError"; serverName: string; error: unknown }
  | { type: "mcpDebug"; serverName: string; message: string };

/** 错误 sink（由日志子系统挂接；对应 sink.logError/logMCPError/logMCPDebug）。 */
export interface ErrorQueueSink {
  logError(error: unknown): void;
  logMCPError(serverName: string, error: unknown): void;
  logMCPDebug(serverName: string, message: string): void;
}

/** J_t（@17074）：recentErrors 记忆上限。 */
const MAX_REMEMBERED_ERRORS = 100;

/** Q_t（@17075）：sink 未挂接时的队列上限。 */
const MAX_QUEUED_BEFORE_SINK = 1000;

/**
 * iye（@16995-17053）：进程级错误队列。
 * sink 未挂接时条目进 queue（满 1000 丢弃并计 droppedBeforeSink）；
 * attachSink 后一次性冲刷队列；isHardFailMode 惰性检测 --hard-fail。
 */
export class ErrorQueue {
  recentErrors: RememberedError[] = [];
  queue: ErrorQueueEntry[] = [];
  droppedBeforeSink = 0;
  sink: ErrorQueueSink | null = null;
  hardFailMode: boolean | undefined = undefined;
  maxRememberedChars: number | undefined = undefined;

  /** remember（@17007-17020）：环形记忆最近 100 条；超 maxRememberedChars 的错误以占位文案记忆。 */
  remember(entry: RememberedError): void {
    if (this.recentErrors.length >= MAX_REMEMBERED_ERRORS) this.recentErrors.shift();
    const limit = this.maxRememberedChars;
    this.recentErrors.push(
      limit === undefined || entry.error.length <= limit
        ? entry
        : {
            ...entry,
            error: `error text not remembered: it has ${entry.error.length} characters, over this process's fixed limit of ${limit} per error`,
          },
    );
  }

  /** dispatch（@17021-17040）：sink 已挂接直达对应方法，否则入队（满则丢弃）。 */
  dispatch(entry: ErrorQueueEntry): void {
    if (this.sink === null) {
      if (this.queue.length >= MAX_QUEUED_BEFORE_SINK) {
        this.droppedBeforeSink++;
        return;
      }
      this.queue.push(entry);
      return;
    }
    switch (entry.type) {
      case "error":
        this.sink.logError(entry.error);
        break;
      case "mcpError":
        this.sink.logMCPError(entry.serverName, entry.error);
        break;
      case "mcpDebug":
        this.sink.logMCPDebug(entry.serverName, entry.message);
        break;
    }
  }

  /** attachSink（@17041-17048）：幂等挂接，挂接后按序冲刷缓存队列。 */
  attachSink(sink: ErrorQueueSink): void {
    if (this.sink !== null) return;
    this.sink = sink;
    const pending = this.queue;
    this.queue = [];
    for (const entry of pending) this.dispatch(entry);
  }

  /** isHardFailMode（@17049-17051）：惰性检测 process.argv 是否含 --hard-fail。 */
  isHardFailMode(): boolean {
    return ((this.hardFailMode ??= process.argv.includes("--hard-fail")), this.hardFailMode);
  }

  /** reset（@17052-17053）：全部状态归零（测试用）。 */
  reset(): void {
    ((this.recentErrors = []),
      (this.queue = []),
      (this.droppedBeforeSink = 0),
      (this.sink = null),
      (this.hardFailMode = undefined),
      (this.maxRememberedChars = undefined));
  }
}

/**
 * tw（@109-111）：归一为 Error 实例（非 Error 则以 String() 包裹）。
 */
export function toError(error: unknown): Error {
  return error instanceof Error ? error : Error(String(error));
}

/**
 * Fre（@146-159）：组装可上报的错误文本。
 * 首行 `name: message`（无 message 时仅 name）；stack 已以该首行开头则原样返回；
 * 否则剥掉 stack 首行（若其与 name 匹配）后与首行重新拼接。
 */
function composeErrorTelemetryText(error: Error): string {
  const headline = error.message ? `${error.name}: ${error.message}` : error.name;
  const stack = error.stack;
  if (!stack) return headline;
  if (stack.startsWith(headline)) return stack;
  const stackLines = stack.split("\n");
  const firstLine = stackLines[0] ?? "";
  const rest = firstLine === error.name || firstLine.startsWith(`${error.name}:`) ? stackLines.slice(1) : stackLines;
  return [headline, ...rest].join("\n");
}

/** oye（@17084，sl 装配）：进程级单例。 */
export const globalErrorQueue = new ErrorQueue();

/**
 * to（@17054-17073）：logError——进程错误上报入口（bundle 内 240+ 调用点）。
 * 六个自托管后端开关（xt 语义）或 DISABLE_ERROR_REPORTING 或 essential-traffic
 * 时直接返回；否则 Fre 消毒文本进 recentErrors、原文进队列/直达 sink。
 * 整体 try/catch 吞错。
 */
export function logError(error: unknown): void {
  const normalized = toError(error);
  try {
    if (
      isTruthyEnvValue(process.env.CLAUDE_CODE_USE_BEDROCK) ||
      isTruthyEnvValue(process.env.CLAUDE_CODE_USE_VERTEX) ||
      isTruthyEnvValue(process.env.CLAUDE_CODE_USE_FOUNDRY) ||
      isTruthyEnvValue(process.env.CLAUDE_CODE_USE_ANTHROPIC_AWS) ||
      isTruthyEnvValue(process.env.CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD) ||
      isTruthyEnvValue(process.env.CLAUDE_CODE_USE_MANTLE) ||
      process.env.DISABLE_ERROR_REPORTING ||
      isEssentialTrafficOnly()
    ) {
      return;
    }
    const remembered: RememberedError = { error: composeErrorTelemetryText(normalized), timestamp: new Date().toISOString() };
    globalErrorQueue.remember(remembered);
    globalErrorQueue.dispatch({ type: "error", error: normalized });
  } catch {}
}
