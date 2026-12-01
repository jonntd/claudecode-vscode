// 有意添加(非原版):模型供应商路由的 env 注入层——本模块是"真实接管请求"的实现核心。
// 原理:claude CLI 在 spawn 时读取 ANTHROPIC_* 环境变量决定 API 端点与鉴权;
//   - anthropic-messages 供应商:env 直注(ANTHROPIC_BASE_URL/ANTHROPIC_AUTH_TOKEN/ANTHROPIC_MODEL),零代理;
//   - openai-* 供应商:CLI 原生只说 Anthropic 协议,ANTHROPIC_BASE_URL 指向宿主内置翻译代理
//     (translationProxy,Anthropic Messages ⇄ OpenAI),由代理持上游配置转发。
// 注入点:controller/channel.ts 会话启动处 buildSubprocessEnv() 之后一行(见该文件注释)。
import type { ProviderApiType } from "./config/provider-config";

/** 一次已解析的路由决策:由 runtime 按 defaultModelSelection 经 Registry 解析产出。 */
export interface ProviderRoutingResolution {
  readonly providerId: string;
  readonly modelId: string;
  readonly apiType: ProviderApiType;
  readonly baseUrl: string;
  readonly apiKey?: string | null;
  readonly headers?: Record<string, string> | null;
  /** openai-* 供应商的本地翻译代理地址(如 http://127.0.0.1:PORT);由 runtime 启动代理后填入。 */
  readonly proxyBaseUrl?: string;
  /** 模型配置的上下文窗口大小(tokens)。 */
  readonly contextWindow?: number;
}

/**
 * 就地改写子进程 env:激活供应商路由。resolution 为 undefined 时不动 env(无路由=原生 Anthropic)。
 * 只覆盖三个决定性变量并清理与之冲突的 ANTHROPIC_API_KEY;不动 AWS_STAR、VERTEX、Bedrock 等变量
 * (对应模式由 CLAUDE_CODE_USE_* 开关驱动,本路由不设开关,残留值无效果)。
 */
export function applyProviderRoutingEnv(
  env: NodeJS.ProcessEnv,
  resolution: ProviderRoutingResolution | undefined,
): void {
  if (!resolution) return;
  const { apiType, baseUrl, apiKey, modelId, proxyBaseUrl } = resolution;

  let effectiveBaseUrl: string;
  if (apiType === "anthropic-messages") {
    effectiveBaseUrl = normalizeAnthropicBaseUrl(baseUrl);
  } else {
    // openai-* 必须经翻译代理;代理未就绪时 fail-closed(不注入,回退原生端点)并在日志面暴露。
    if (!proxyBaseUrl) {
      throw new Error(
        `Provider 路由失败: ${resolution.providerId} 的 ${apiType} 协议需要本地翻译代理,但代理未就绪`,
      );
    }
    effectiveBaseUrl = normalizeBaseUrl(proxyBaseUrl);
  }

  env.ANTHROPIC_BASE_URL = effectiveBaseUrl;
  const key = apiKey?.trim();
  if (key) {
    // AUTH_TOKEN 走 Authorization: Bearer(第三方 anthropic 兼容网关的主流形态);
    // 同时清掉 ANTHROPIC_API_KEY,避免 CLI 在两种鉴权头之间产生歧义。
    env.ANTHROPIC_AUTH_TOKEN = key;
    delete env.ANTHROPIC_API_KEY;
  }
  env.ANTHROPIC_MODEL = modelId;

  // 有意添加:把模型配置的上下文窗口转换为原生 CLI 认识的环境变量,并屏蔽未知模型 200k 警告
  if (typeof resolution.contextWindow === "number" && resolution.contextWindow > 0) {
    env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = String(resolution.contextWindow);
  }
  env.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT = "1";
}

/** 宽容归一:去尾斜杠。 */
export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

/**
 * Anthropic 专用归一:CLI/SDK 会在 ANTHROPIC_BASE_URL 后自动追加 /v1/messages。
 * 若用户多填了 /v1、/messages 或 /v1/messages 后缀,自动剥离以避免 /v1/v1/messages 404。
 */
export function normalizeAnthropicBaseUrl(value: string): string {
  let clean = normalizeBaseUrl(value);
  clean = clean.replace(/\/v1\/messages$/i, "").replace(/\/messages$/i, "");
  clean = clean.replace(/\/v1$/i, "");
  return clean.replace(/\/+$/, "");
}
