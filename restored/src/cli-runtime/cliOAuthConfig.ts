/**
 * cliOAuthConfig —— 内嵌 CLI 的 OAuth/部署配置（prod URL 表、local 表、白名单端点、
 * 环境选择与 env 覆盖）（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [75069-75181]
 *   - [75069-75071]  FFe  → 当前 OAuth 部署环境（构建期折叠为 "prod"）
 *   - [75072]        zen  → 文件后缀表
 *   - [75073-75083]  Gen  → 由 CLAUDE_CODE_CUSTOM_OAUTH_URL / FFe 推导 OAUTH_FILE_SUFFIX
 *   - [75084-75105]  Wen/NQr/kDe → token 刷新周期 + prod 配置表
 *   - [75106]        Ken  → staging 配置（未随包提供，恒 undefined）
 *   - [75107-75130]  qen  → local 配置工厂（CLAUDE_LOCAL_OAUTH_*_BASE 覆盖）
 *   - [75131-75135]  Ven  → 自定义 OAuth 白名单端点
 *   - [75136-75143]  Yen  → 按环境取配置
 *   - [75144-75181]  Zen  → CLAUDE_CODE_CUSTOM_OAUTH_URL / CLAUDE_CODE_OAUTH_CLIENT_ID 覆盖
 *
 * 与外层 src/env/oauthConfig.ts（同族外层副本，来源 3180-3471 区段）为两份独立实现：
 * 本文件不 import 外层同族，1:1 独立还原 CLI 内嵌副本。
 *
 * 原始压缩符号 → 新命名对照表：
 *   FFe  → currentCliOAuthEnvironment（返回 "prod"；staging/local 分支为构建期变体）
 *   zen  → CLI_OAUTH_FILE_SUFFIXES（["", "-staging-oauth", "-local-oauth", "-custom-oauth"]）
 *   Gen  → getOAuthFileSuffix（qtn/ODe 全局配置文件名用）
 *   Wen  → TOKEN_REFRESH_PERIOD_SECONDS（31536000）
 *   NQr  → TOKEN_REFRESH_PERIOD_DAYS（Math.round(31536000/86400) = 365）
 *   kDe  → PROD_CLI_OAUTH_CONFIG
 *   Ken  → STAGING_CLI_OAUTH_CONFIG（undefined）
 *   qen  → buildLocalCliOAuthConfig
 *   Ven  → APPROVED_CUSTOM_OAUTH_ENDPOINTS
 *   Yen  → resolveCliOAuthConfigBase
 *   Zen  → finalizeCliOAuthConfig（env 覆盖入口，等价外层 resolveOAuthConfig）
 */

/** OAuth 配置表形态（kDe/qen 产物与 Zen 覆盖结果同形）。 */
export interface CliOAuthConfig {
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

/** OAuth 部署环境三档（Gen/Yen 的 switch 分支面；FFe 源码级返回类型）。 */
export type CliOAuthEnvironment = "prod" | "local" | "staging";

/** FFe（@75069-75071）：当前 OAuth 部署环境（bundle 内构建期常量折叠为 "prod"——
 *  运行时值恒为 "prod"；返回类型按 Gen/Yen 的 switch 分支面保留三档）。 */
export function currentCliOAuthEnvironment(): CliOAuthEnvironment {
  return "prod";
}

/** zen（@75072）：OAuth 配置文件后缀全表。 */
export const CLI_OAUTH_FILE_SUFFIXES = ["", "-staging-oauth", "-local-oauth", "-custom-oauth"];

/**
 * Gen（@75073-75083）：由 CLAUDE_CODE_CUSTOM_OAUTH_URL / 当前环境推导配置文件后缀。
 * cliSystemInfo 的 ODe（默认全局配置文件名 `.claude<后缀>.json`）使用。
 */
export function getOAuthFileSuffix(): string {
  if (process.env.CLAUDE_CODE_CUSTOM_OAUTH_URL) return "-custom-oauth";
  switch (currentCliOAuthEnvironment()) {
    case "local":
      return "-local-oauth";
    case "staging":
      return "-staging-oauth";
    case "prod":
      return "";
  }
}

/** Wen（@75084）：token 刷新周期（秒）。 */
export const TOKEN_REFRESH_PERIOD_SECONDS = 31536000;

/** NQr（@75085）：token 刷新周期（天）。 */
export const TOKEN_REFRESH_PERIOD_DAYS = Math.round(TOKEN_REFRESH_PERIOD_SECONDS / 86400);

/** kDe（@75086-75104）：prod OAuth 配置表（URL/CLIENT_ID 逐字照录）。 */
export const PROD_CLI_OAUTH_CONFIG: CliOAuthConfig = {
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

/** Ken（@75105）：staging 配置——未随包提供（恒 undefined）。 */
export const STAGING_CLI_OAUTH_CONFIG: CliOAuthConfig | undefined = undefined;

/** qen（@75107-75130）：local OAuth 配置工厂（CLAUDE_LOCAL_OAUTH_*_BASE 覆盖，逐字照录）。 */
export function buildLocalCliOAuthConfig(): CliOAuthConfig {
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

/** Ven（@75131-75135）：CLAUDE_CODE_CUSTOM_OAUTH_URL 白名单端点（逐字照录）。 */
export const APPROVED_CUSTOM_OAUTH_ENDPOINTS = [
  "https://beacon.claude-ai.staging.ant.dev",
  "https://claude.fedstart.com",
  "https://claude-staging.fedstart.com",
];

/** Yen（@75136-75143）：按当前环境取基础配置表。 */
export function resolveCliOAuthConfigBase(): CliOAuthConfig {
  switch (currentCliOAuthEnvironment()) {
    case "local":
      return buildLocalCliOAuthConfig();
    case "staging":
      return STAGING_CLI_OAUTH_CONFIG ?? PROD_CLI_OAUTH_CONFIG;
    case "prod":
      return PROD_CLI_OAUTH_CONFIG;
  }
}

/**
 * Zen（@75144-75181）：env 覆盖入口。
 * CLAUDE_CODE_CUSTOM_OAUTH_URL → 整表替换为白名单端点（非白名单抛错）；
 * CLAUDE_CODE_OAUTH_CLIENT_ID → 仅替换 CLIENT_ID；两者都把三张 scope 注册标记置 false。
 */
export function finalizeCliOAuthConfig(): CliOAuthConfig {
  let config = resolveCliOAuthConfigBase();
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
  const customClientId = process.env.CLAUDE_CODE_OAUTH_CLIENT_ID;
  if (customClientId) {
    config = {
      ...config,
      CLIENT_ID: customClientId,
      PLUGINS_SCOPE_REGISTERED: false,
      PROJECTS_SCOPES_REGISTERED: false,
      HYBRID_SETTINGS_SCOPE_REGISTERED: false,
    };
  }
  return config;
}
