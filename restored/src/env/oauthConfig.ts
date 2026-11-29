/**
 * OAuth 配置与环境分支（Zh 模块）。
 *
 * 来源：vendor/bundle.pretty.js 14356-14487
 *   - [14356-14473]  环境名/配置后缀/本地 OAuth URL 集
 *   - [14439-14456]  scope 常量与 var 声明
 *   - [14457-14486]  Zh 模块装配（TOr/dhe/lhe/Kpt 赋值）
 *   - [14487]        ghe（vendor 模块起点，本文件不含）
 *
 * 原始压缩符号 → 新命名对照表：
 *   che  → currentOAuthEnvironment        （环境名：本构建恒 "prod"；local/staging 分支由 JO 的 switch 保留）
 *   JO   → oauthFileSuffix                （配置文件后缀：CLAUDE_CODE_CUSTOM_OAUTH_URL → "-custom-oauth"）
 *   QO   → scopesIncludeInference         （scope 列表是否含 uhe）
 *   Wpt  → buildLocalOAuthConfig          （本地 OAuth URL 集）
 *   qpt  → baseOAuthConfig                （按环境取基础配置）
 *   wa   → resolveOAuthConfig             （叠加 custom URL / 自定义 CLIENT_ID 的最终配置）
 *   Hpt  → TOKEN_REFRESH_PERIOD_SECONDS   （31536000）
 *   TOr  → TOKEN_REFRESH_PERIOD_DAYS      （round(Hpt/86400) = 365）
 *   uhe  → SCOPE_INFERENCE                （"user:inference"）
 *   jpt  → SCOPE_PROFILE                  （"user:profile"）
 *   zpt  → SCOPE_SESSIONS_CLAUDE_CODE     （"user:sessions:claude_code"）
 *   Yh   → OAUTH_METHOD_MCP               （"oauth-2025-04-20"）
 *   dhe  → REGISTERED_SCOPES              （[jpt, uhe, zpt, "user:mcp_servers", "user:file_upload"]）
 *   lhe  → PROD_OAUTH_CONFIG
 *   Gpt  → STAGING_OAUTH_CONFIG           （bundle 中恒 void 0，staging 分支回退 PROD_OAUTH_CONFIG）
 *   Kpt  → APPROVED_CUSTOM_OAUTH_ENDPOINTS
 *
 * 说明：Zh 模块 init 首行调用的 Qo()（env 帮手模块）已由 src/core/envBooleans、
 * src/core/stringSanitize 覆盖，此处无额外依赖。
 */

/** Hpt（@14439）：token 刷新周期（秒，一年）。 */
export const TOKEN_REFRESH_PERIOD_SECONDS = 31536000;

/** uhe（@14440）：推理 scope。 */
export const SCOPE_INFERENCE = "user:inference";

/** jpt（@14441）：profile scope。 */
export const SCOPE_PROFILE = "user:profile";

/** zpt（@14442）：Claude Code 会话 scope。 */
export const SCOPE_SESSIONS_CLAUDE_CODE = "user:sessions:claude_code";

/** Yh（@14443）：MCP OAuth 方法标识。 */
export const OAUTH_METHOD_MCP = "oauth-2025-04-20";

/** OAuth 配置（lhe/Wpt/wa 的返回形态；override 分支不覆盖 MCP_PROXY_* / DESIGN_CLIENT_ID）。 */
export interface OAuthConfig {
  BASE_API_URL: string;
  CONSOLE_AUTHORIZE_URL: string;
  CLAUDE_AI_AUTHORIZE_URL: string;
  CLAUDE_AI_ORIGIN: string;
  TOKEN_URL: string;
  API_KEY_URL: string;
  ROLES_URL: string;
  CONSOLE_SUCCESS_URL: string;
  CLAUDEAI_SUCCESS_URL: string;
  MANUAL_REDIRECT_URL: string;
  CLIENT_ID: string;
  DESIGN_CLIENT_ID: string;
  OAUTH_FILE_SUFFIX: string;
  PLUGINS_SCOPE_REGISTERED: boolean;
  PROJECTS_SCOPES_REGISTERED: boolean;
  HYBRID_SETTINGS_SCOPE_REGISTERED: boolean;
  MCP_PROXY_URL: string;
  MCP_PROXY_PATH: string;
}

/** OAuth 环境名（che 的取值域；本构建恒返回 "prod"，local/staging 分支保留）。 */
export type OAuthEnvironment = "prod" | "local" | "staging";

/**
 * che（@14360-14362）：当前 OAuth 环境。
 * 本构建仅有 prod 一条返回；local/staging 取值由下游 switch 分支保留控制流。
 */
export function currentOAuthEnvironment(): OAuthEnvironment {
  return "prod";
}

/**
 * JO（@14363-14373）：OAuth 配置文件后缀。
 * CLAUDE_CODE_CUSTOM_OAUTH_URL 优先 → "-custom-oauth"；否则按环境返回后缀。
 */
export function oauthFileSuffix(): string {
  if (process.env.CLAUDE_CODE_CUSTOM_OAUTH_URL) return "-custom-oauth";
  switch (currentOAuthEnvironment()) {
    case "local":
      return "-local-oauth";
    case "staging":
      return "-staging-oauth";
    case "prod":
      return "";
  }
}

/**
 * QO（@14374-14376）：scope 列表是否包含推理 scope（uhe）。
 */
export function scopesIncludeInference(scopes: unknown): boolean {
  return Array.isArray(scopes) && scopes.includes(SCOPE_INFERENCE);
}

/**
 * Wpt（@14377-14401）：本地 OAuth URL 集。
 * 三个基址均可由 CLAUDE_LOCAL_OAUTH_* 覆盖，去尾部 "/" 后拼接。
 */
export function buildLocalOAuthConfig(): OAuthConfig {
  const apiBase = process.env.CLAUDE_LOCAL_OAUTH_API_BASE?.replace(/\/$/, "") ?? "http://localhost:8000";
  const appsBase = process.env.CLAUDE_LOCAL_OAUTH_APPS_BASE?.replace(/\/$/, "") ?? "http://localhost:4000";
  const consoleBase = process.env.CLAUDE_LOCAL_OAUTH_CONSOLE_BASE?.replace(/\/$/, "") ?? "http://localhost:3000";
  return {
    BASE_API_URL: apiBase,
    CONSOLE_AUTHORIZE_URL: `${consoleBase}/oauth/authorize`,
    CLAUDE_AI_AUTHORIZE_URL: `${appsBase}/oauth/authorize`,
    CLAUDE_AI_ORIGIN: appsBase,
    TOKEN_URL: `${apiBase}/v1/oauth/token`,
    API_KEY_URL: `${apiBase}/api/oauth/claude_cli/create_api_key`,
    ROLES_URL: `${apiBase}/api/oauth/claude_cli/roles`,
    CONSOLE_SUCCESS_URL: `${consoleBase}/buy_credits?returnUrl=/oauth/code/success%3Fapp%3Dclaude-code`,
    CLAUDEAI_SUCCESS_URL: `${consoleBase}/oauth/code/success?app=claude-code`,
    MANUAL_REDIRECT_URL: `${consoleBase}/oauth/code/callback`,
    CLIENT_ID: "22422756-60c9-4084-8eb7-27705fd5cf9a",
    DESIGN_CLIENT_ID: "00000000-0000-4000-8000-000000000000",
    OAUTH_FILE_SUFFIX: "-local-oauth",
    PLUGINS_SCOPE_REGISTERED: true,
    PROJECTS_SCOPES_REGISTERED: true,
    HYBRID_SETTINGS_SCOPE_REGISTERED: true,
    MCP_PROXY_URL: "http://localhost:8205",
    MCP_PROXY_PATH: "/v1/toolbox/shttp/mcp/{server_id}",
  };
}

/**
 * qpt（@14402-14411）：按环境取基础配置；staging 取 Gpt ?? lhe。
 */
export function baseOAuthConfig(): OAuthConfig {
  switch (currentOAuthEnvironment()) {
    case "local":
      return buildLocalOAuthConfig();
    case "staging":
      return STAGING_OAUTH_CONFIG ?? PROD_OAUTH_CONFIG;
    case "prod":
      return PROD_OAUTH_CONFIG;
  }
}

/**
 * wa（@14412-14438）：最终 OAuth 配置。
 * CLAUDE_CODE_CUSTOM_OAUTH_URL（限 Kpt 白名单）整体重写 URL 并关闭 scope 注册标记；
 * CLAUDE_CODE_OAUTH_CLIENT_ID 仅替换 CLIENT_ID 并同样关闭注册标记。
 */
export function resolveOAuthConfig(): OAuthConfig {
  let config = baseOAuthConfig();
  const customUrl = process.env.CLAUDE_CODE_CUSTOM_OAUTH_URL;
  if (customUrl) {
    const base = customUrl.replace(/\/$/, "");
    if (!APPROVED_CUSTOM_OAUTH_ENDPOINTS.includes(base)) {
      throw Error("CLAUDE_CODE_CUSTOM_OAUTH_URL is not an approved endpoint.");
    }
    config = {
      ...config,
      BASE_API_URL: base,
      CONSOLE_AUTHORIZE_URL: `${base}/oauth/authorize`,
      CLAUDE_AI_AUTHORIZE_URL: `${base}/oauth/authorize`,
      CLAUDE_AI_ORIGIN: base,
      TOKEN_URL: `${base}/v1/oauth/token`,
      API_KEY_URL: `${base}/api/oauth/claude_cli/create_api_key`,
      ROLES_URL: `${base}/api/oauth/claude_cli/roles`,
      CONSOLE_SUCCESS_URL: `${base}/oauth/code/success?app=claude-code`,
      CLAUDEAI_SUCCESS_URL: `${base}/oauth/code/success?app=claude-code`,
      MANUAL_REDIRECT_URL: `${base}/oauth/code/callback`,
      OAUTH_FILE_SUFFIX: "-custom-oauth",
      PLUGINS_SCOPE_REGISTERED: false,
      PROJECTS_SCOPES_REGISTERED: false,
      HYBRID_SETTINGS_SCOPE_REGISTERED: false,
    };
  }
  const clientId = process.env.CLAUDE_CODE_OAUTH_CLIENT_ID;
  if (clientId) {
    config = {
      ...config,
      CLIENT_ID: clientId,
      PLUGINS_SCOPE_REGISTERED: false,
      PROJECTS_SCOPES_REGISTERED: false,
      HYBRID_SETTINGS_SCOPE_REGISTERED: false,
    };
  }
  return config;
}

// ============================================================================
// Zh 模块装配（@14457-14486）
// ============================================================================

/** TOr（@14458）：token 刷新周期换算为天。 */
export const TOKEN_REFRESH_PERIOD_DAYS = Math.round(TOKEN_REFRESH_PERIOD_SECONDS / 86400);

/** dhe（@14461）：已注册的 scope 全集（顺序忠实）。 */
export const REGISTERED_SCOPES: readonly string[] = [
  SCOPE_PROFILE,
  SCOPE_INFERENCE,
  SCOPE_SESSIONS_CLAUDE_CODE,
  "user:mcp_servers",
  "user:file_upload",
];

/** lhe（@14462-14479）：prod OAuth 配置（全部逐字）。 */
export const PROD_OAUTH_CONFIG: OAuthConfig = {
  BASE_API_URL: "https://api.anthropic.com",
  CONSOLE_AUTHORIZE_URL: "https://platform.claude.com/oauth/authorize",
  CLAUDE_AI_AUTHORIZE_URL: "https://claude.com/cai/oauth/authorize",
  CLAUDE_AI_ORIGIN: "https://claude.ai",
  TOKEN_URL: "https://platform.claude.com/v1/oauth/token",
  API_KEY_URL: "https://api.anthropic.com/api/oauth/claude_cli/create_api_key",
  ROLES_URL: "https://api.anthropic.com/api/oauth/claude_cli/roles",
  CONSOLE_SUCCESS_URL: "https://platform.claude.com/buy_credits?returnUrl=/oauth/code/success%3Fapp%3Dclaude-code",
  CLAUDEAI_SUCCESS_URL: "https://platform.claude.com/oauth/code/success?app=claude-code",
  MANUAL_REDIRECT_URL: "https://platform.claude.com/oauth/code/callback",
  CLIENT_ID: "9d1c250a-e61b-44d9-88ed-5944d1962f5e",
  DESIGN_CLIENT_ID: "59637612-477b-4836-a601-b0589eda7704",
  OAUTH_FILE_SUFFIX: "",
  PLUGINS_SCOPE_REGISTERED: true,
  PROJECTS_SCOPES_REGISTERED: true,
  HYBRID_SETTINGS_SCOPE_REGISTERED: true,
  MCP_PROXY_URL: "https://mcp-proxy.anthropic.com",
  MCP_PROXY_PATH: "/v1/mcp/{server_id}",
};

/**
 * Kpt（@14480-14484）：CLAUDE_CODE_CUSTOM_OAUTH_URL 白名单。
 */
export const APPROVED_CUSTOM_OAUTH_ENDPOINTS: readonly string[] = [
  "https://beacon.claude-ai.staging.ant.dev",
  "https://claude.fedstart.com",
  "https://claude-staging.fedstart.com",
];

/**
 * Gpt（@14454）：staging OAuth 配置——bundle 中声明为 void 0，无赋值点；
 * staging 环境经 `Gpt ?? lhe` 回退到 PROD_OAUTH_CONFIG。
 */
export const STAGING_OAUTH_CONFIG: OAuthConfig | undefined = undefined;
