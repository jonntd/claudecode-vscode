/**
 * cliErrorAggregator —— 内嵌 CLI 错误汇聚器（recentErrors 记忆 + sink 派发 + cliLogError）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原；实测边界与任务标注略有偏移，以实测为准）：
 *   - [75369-75370]  常量 Dtn = 100、Ltn = 1000
 *                    （Itn @75366-75368 与本区间相邻，属遥测门批次 → telemetryGate，不在本文件）
 *   - [75371-75429]  汇聚器 WFe（remember / dispatch / attachSink / isHardFailMode / reset）
 *   - [75430]        进程级单例 RDe = new WFe()
 *   - [75431-75447]  logError O7（Bedrock/Vertex/Foundry/AnthropicAWS/GoogleCloud/Mantle
 *                    或 DISABLE_ERROR_REPORTING 或 essential-traffic 时跳过）
 *   - [75448-75464]  Ntn/Mtn/KFe/P7（WSL 探测，属 platformInfo 批次，不在本文件）
 *
 * 与 src/env/errorQueue.ts 的关系：
 *   bundle.pretty.js 内存在同一错误队列实现的**两份独立拷贝**：
 *     1. 外层扩展 bundle 拷贝（sl 模块，@16995-17085，压缩名 iye/to/tw/Fre/...）——
 *        已还原为 src/env/errorQueue.ts 的 ErrorQueue / logError；
 *     2. 内嵌 CLI bundle 拷贝（@75369-75447，压缩名 WFe/O7/YS/W7t/...）——即本文件。
 *   两份逻辑逐字相同，但 RDe 单例与 iye 单例在运行时互不相干（内嵌 CLI 是
 *   独立进程/独立模块图），故此处 1:1 独立转录类体而不 re-export 外层实现；
 *   仅共享已还原一次的三行级助手（toError/isTruthyEnvValue/isEssentialTrafficOnly）。
 *
 * 原始压缩符号 → 新命名对照表（内嵌 CLI 拷贝）：
 *   Dtn  → MAX_REMEMBERED_ERRORS   （100）
 *   Ltn  → MAX_QUEUED_BEFORE_SINK  （1000）
 *   WFe  → CliErrorAggregator
 *   RDe  → globalCliErrorAggregator
 *   O7   → cliLogError（内嵌 CLI 的 logError 入口；bundle 内 4 个调用点）
 *   YS   → toError（→ src/env/errorQueue 的同名还原；tw/YS 为同一函数的两份拷贝）
 *   W7t  → composeErrorTelemetryText（本地同体副本；外层 Fre 已还原于 errorQueue.ts）
 *   er   → isTruthyEnvValue（src/core/envBooleans）
 *   Itn  → isEssentialTrafficOnly（src/env/telemetryGate）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - env：CLAUDE_CODE_USE_BEDROCK / CLAUDE_CODE_USE_VERTEX / CLAUDE_CODE_USE_FOUNDRY /
 *     CLAUDE_CODE_USE_ANTHROPIC_AWS / CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD /
 *     CLAUDE_CODE_USE_MANTLE / DISABLE_ERROR_REPORTING
 *   - argv：--hard-fail（isHardFailMode 惰性检测）
 *   - 超限占位文案："error text not remembered: it has N characters, over this
 *     process's fixed limit of L per error"
 *   - recentErrors 上限 100；sink 前队列上限 1000（满则 droppedBeforeSink++）
 */

import { isTruthyEnvValue } from "../core/envBooleans";
import { isEssentialTrafficOnly } from "../env/telemetryGate";
import { toError } from "../env/errorQueue";

/** 已记忆错误（recentErrors 元素）。 */
export interface CliRememberedError {
  error: string;
  timestamp: string;
}

/** 错误队列条目（dispatch 分派形态）。
 * bundle 内本拷贝唯一的 dispatch 生产点来自 cliLogError（{type:"error", error}）；
 * mcpError/mcpDebug 变体的生产点在内嵌 CLI 的其他模块（sink.logMCPError/logMCPDebug）。
 */
export type CliErrorQueueEntry =
  | { type: "error"; error: Error }
  | { type: "mcpError"; serverName: string; error: unknown }
  | { type: "mcpDebug"; serverName: string; message: string };

/** 错误 sink（由日志子系统挂接；对应 sink.logError/logMCPError/logMCPDebug）。 */
export interface CliErrorQueueSink {
  logError(error: unknown): void;
  logMCPError(serverName: string, error: unknown): void;
  logMCPDebug(serverName: string, message: string): void;
}

/** Dtn（@75369）：recentErrors 记忆上限。 */
const MAX_REMEMBERED_ERRORS = 100;

/** Ltn（@75370）：sink 未挂接时的队列上限。 */
const MAX_QUEUED_BEFORE_SINK = 1000;

// ============================================================================
// 本地同体副本：可上报错误文本组装（W7t@75359-75368；外层 Fre 的第二份拷贝）
// ============================================================================

/**
 * W7t（@75359-75368）：组装可上报的错误文本。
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

// ============================================================================
// WFe → CliErrorAggregator（@75371-75429）
// ============================================================================

/**
 * WFe（@75371-75429）：进程级错误汇聚器。
 * sink 未挂接时条目进 queue（满 1000 丢弃并计 droppedBeforeSink）；
 * attachSink 后一次性冲刷队列；isHardFailMode 惰性检测 --hard-fail。
 */
export class CliErrorAggregator {
  recentErrors: CliRememberedError[] = [];
  queue: CliErrorQueueEntry[] = [];
  droppedBeforeSink = 0;
  sink: CliErrorQueueSink | null = null;
  hardFailMode: boolean | undefined = undefined;
  maxRememberedChars: number | undefined = undefined;

  /** remember（@75378-75389）：环形记忆最近 100 条；超 maxRememberedChars 的错误以占位文案记忆。 */
  remember(entry: CliRememberedError): void {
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

  /** dispatch（@75390-75410）：sink 已挂接直达对应方法，否则入队（满则丢弃）。 */
  dispatch(entry: CliErrorQueueEntry): void {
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

  /** attachSink（@75411-75417）：幂等挂接，挂接后按序冲刷缓存队列。 */
  attachSink(sink: CliErrorQueueSink): void {
    if (this.sink !== null) return;
    this.sink = sink;
    const pending = this.queue;
    this.queue = [];
    for (const entry of pending) this.dispatch(entry);
  }

  /** isHardFailMode（@75418-75420）：惰性检测 process.argv 是否含 --hard-fail。 */
  isHardFailMode(): boolean {
    return ((this.hardFailMode ??= process.argv.includes("--hard-fail")), this.hardFailMode);
  }

  /** reset（@75421-75427）：全部状态归零（测试用）。 */
  reset(): void {
    ((this.recentErrors = []),
      (this.queue = []),
      (this.droppedBeforeSink = 0),
      (this.sink = null),
      (this.hardFailMode = undefined),
      (this.maxRememberedChars = undefined));
  }
}

/** RDe（@75430）：内嵌 CLI 的进程级单例。 */
export const globalCliErrorAggregator = new CliErrorAggregator();

/**
 * O7（@75431-75447）：cliLogError —— 内嵌 CLI 的进程错误上报入口。
 * 六个自托管后端开关（er 语义）或 DISABLE_ERROR_REPORTING 或 essential-traffic
 * 时直接返回；否则 W7t 消毒文本进 recentErrors、原文（toError 归一）进
 * 队列/直达 sink。toError 归一在 try 外，整体 try/catch 吞错。
 */
export function cliLogError(error: unknown): void {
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
    const remembered: CliRememberedError = { error: composeErrorTelemetryText(normalized), timestamp: new Date().toISOString() };
    globalCliErrorAggregator.remember(remembered);
    globalCliErrorAggregator.dispatch({ type: "error", error: normalized });
  } catch {}
}
