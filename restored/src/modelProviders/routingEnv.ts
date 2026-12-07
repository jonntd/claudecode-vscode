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

function resolveEffectiveBaseUrl(resolution: ProviderRoutingResolution): string {
  const { apiType, baseUrl, proxyBaseUrl } = resolution;
  if (apiType === "anthropic-messages") {
    return normalizeAnthropicBaseUrl(baseUrl);
  }
  // openai-* 必须经翻译代理;代理未就绪时 fail-closed(不注入,回退原生端点)并在日志面暴露。
  if (!proxyBaseUrl) {
    throw new Error(
      `Provider 路由失败: ${resolution.providerId} 的 ${apiType} 协议需要本地翻译代理,但代理未就绪`,
    );
  }
  return normalizeBaseUrl(proxyBaseUrl);
}

/**
 * 有意添加:由模型配置窗口推导 CLI 主动自动压缩窗口。
 * 原理(CLI 2.1.301 二进制实证):resolveAutoCompactWindow 中 CLAUDE_CODE_AUTO_COMPACT_WINDOW 优先级最高
 * (source:"env",先于 settings/模型默认/未知模型分支),显式源下阈值压缩必触发;
 * 而 CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT=1 会把未知模型切回"等 API 报错"的响应式模式
 * (二进制原文:"restores the previous wait-for-the-API behavior")——第三方网关的 400 话术
 * (非 Anthropic "prompt is too long")CLI 认不出,响应式模式等于不设防,上下文一路顶穿到 400。
 * 取值 = 窗口 − 32000(输出预留):CLI 单次请求 max_tokens≈32k,须保证 触发时输入+max_tokens ≤ 窗口。
 */
function resolveAutoCompactWindowValue(contextWindow: number): string | undefined {
  const value = Math.floor(contextWindow - 32000);
  if (value < 8192) return undefined;
  return String(Math.min(value, 1000000));
}

const OFFICIAL_ANTHROPIC_HOST = "api.anthropic.com";

/**
 * 解析出的端点是否指向官方 Anthropic。指向官方时继承 process.env 的凭据是正确的
 * (用户就是拿自己的 key/OAuth 打官方),不能清;指向第三方时必须清掉继承凭据——
 * 那是发给别的主机的钥匙,既泄漏又必然 401。
 */
function isOfficialAnthropicEndpoint(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).hostname === OFFICIAL_ANTHROPIC_HOST;
  } catch {
    return false;
  }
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
  const { apiKey, modelId } = resolution;
  const baseUrl = resolveEffectiveBaseUrl(resolution);
  env.ANTHROPIC_BASE_URL = baseUrl;
  const key = apiKey?.trim();
  if (key) {
    // AUTH_TOKEN 走 Authorization: Bearer(第三方 anthropic 兼容网关的主流形态);
    // 同时清掉 ANTHROPIC_API_KEY,避免 CLI 在两种鉴权头之间产生歧义。
    env.ANTHROPIC_AUTH_TOKEN = key;
    delete env.ANTHROPIC_API_KEY;
  } else if (!isOfficialAnthropicEndpoint(baseUrl)) {
    // fail-closed:供应商未配 key 且端点是第三方时,继承自 process.env / settings.json
    // environmentVariables 的凭据属于官方端点,绝不能随请求发过去。留空让请求以 401
    // 明确失败,而不是把用户的真实 Anthropic key 交给第三方网关。
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
  }
  env.ANTHROPIC_MODEL = modelId;

  // 有意添加:把模型配置的上下文窗口转换为原生 CLI 认识的环境变量,并屏蔽未知模型 200k 警告
  if (typeof resolution.contextWindow === "number" && resolution.contextWindow > 0) {
    env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = String(resolution.contextWindow);
    // 有意添加:同时钉死主动自动压缩窗口,让 CLI 在触及窗口前主动 /compact,而不是等网关 400
    const autoCompactWindow = resolveAutoCompactWindowValue(resolution.contextWindow);
    if (autoCompactWindow) {
      env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = autoCompactWindow;
    }
    // 仅在显式窗口已钉死(env 源优先级最高)时屏蔽未知模型窗口告警——此时该开关无副作用。
    // 未给出窗口时必须留空:置 1 会把 CLI 的窗口源从 unknown-model 切到 auto,而 auto 源在
    // 本地会话被 Vhr() 守卫直接跳过,等于「不压缩、只等网关 400」。留空则回落到 unknown-model
    // 分支,按默认 200000 窗口正常主动压缩(产品语义:未配置即按 200k 压)。
    env.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT = "1";
  }
}

/**
 * 构造 CLI `--settings <json>` 覆盖载荷(仅激活第三方路由时生成;无路由返回 undefined)。
 * Claude CLI 启动后会用 `~/.claude/settings.json` 的 `env` 覆盖子进程 `process.env`,
 * 通过 `--settings` 传入最高优先级 `env` 可在不改动用户官方配置的前提下保证第三方路由生效,
 * 同时保留 `~/.claude/settings.json` 中的 hooks / plugins / attribution 等其余配置。
 */
export function buildProviderRoutingSettingsJson(
  resolution: ProviderRoutingResolution | undefined,
): string | undefined {
  if (!resolution) return undefined;
  const { apiKey, modelId, contextWindow } = resolution;
  const baseUrl = resolveEffectiveBaseUrl(resolution);
  const env: Record<string, string> = {
    ANTHROPIC_BASE_URL: baseUrl,
    ANTHROPIC_MODEL: modelId,
    ANTHROPIC_DEFAULT_HAIKU_MODEL: modelId,
    ANTHROPIC_DEFAULT_HAIKU_MODEL_NAME: modelId,
    ANTHROPIC_DEFAULT_SONNET_MODEL: modelId,
    ANTHROPIC_DEFAULT_SONNET_MODEL_NAME: modelId,
    ANTHROPIC_DEFAULT_OPUS_MODEL: modelId,
    ANTHROPIC_DEFAULT_OPUS_MODEL_NAME: modelId,
    CLAUDE_CODE_SUBAGENT_MODEL: modelId,
  };
  const key = apiKey?.trim();
  if (key) {
    env.ANTHROPIC_AUTH_TOKEN = key;
    env.ANTHROPIC_API_KEY = "";
  } else if (!isOfficialAnthropicEndpoint(baseUrl)) {
    // 同 applyProviderRoutingEnv:第三方端点 + 无 key → 显式清空继承凭据
    // (--settings 的 env 优先级最高,空串即抑制 ~/.claude/settings.json 与 process.env 的值)。
    env.ANTHROPIC_AUTH_TOKEN = "";
    env.ANTHROPIC_API_KEY = "";
  }
  if (typeof contextWindow === "number" && contextWindow > 0) {
    env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = String(contextWindow);
    // 有意添加:与 env 注入同源——CLI 主动自动压缩窗口(优先级最高的 env 源),防上下文顶穿第三方网关上限
    const autoCompactWindow = resolveAutoCompactWindowValue(contextWindow);
    if (autoCompactWindow) {
      env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = autoCompactWindow;
    }
    // 同 applyProviderRoutingEnv:显式窗口存在时才屏蔽未知模型告警;缺失时留空,让 CLI 按
    // unknown-model 分支用默认 200000 窗口压缩,而不是掉进不压缩的 auto 源。
    env.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT = "1";
  }
  return JSON.stringify({ env });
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

/**
 * 有意添加(非原版):全局路由切换请求成功后,是否让空闲会话在 turn 边界自动重连。
 *
 * 背景:CLI 仅在 spawn 时读取 ANTHROPIC_BASE_URL/MODEL(经 applyProviderRoutingEnv 与
 * CLI `--settings` 注入),已常驻的会话拿不到新路由——原生行为要用户手动 reload window。
 * set_active_provider 写的是持久化的 defaultModelSelection,重启后新会话经
 * getActiveProviderSettingsJsonSync 重新读到新路由,故可安全重连。
 *
 * 不纳入 set_session_provider_routing:会话级覆盖以通道实例(entry.query)为键,
 * closeChannel 会 clearActiveSessionRouting,重启后覆盖即失效(回退全局),与用户意图不符。
 */
export function shouldRestartSessionsAfterRoutingChange(requestType: unknown): boolean {
  return requestType === "set_active_provider";
}
