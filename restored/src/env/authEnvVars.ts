/**
 * 认证类 env 常量集（JW / $_e 模块）——66 条，全部经 envDsl（g）创建。
 *
 * 来源：vendor/bundle.pretty.js 16341-16694
 *   - [16341-16410]  Hi(JW, {...}) 导出映射（66 条 getter，按 env 名字母序）
 *   - [16412-16479]  var 声明（aht…ygt 共 66 个）
 *   - [16484-16553]  $_e 模块装配（g.str()/g.bool()/g.int(...) 逐一赋值）
 *   - 依赖：il（本目录 envDsl.ts）。
 *
 * 原始压缩符号 → 新命名对照表（按导出映射逐条；括号内为压缩变量与解析器）：
 *   AGENT_PROXY_AUTH_TOKEN                Sht  str
 *   ANTHROPIC_API_KEY                     aht  str
 *   ANTHROPIC_AUTH_TOKEN                  lht  str
 *   ANTHROPIC_AWS_API_KEY                 dht  str
 *   ANTHROPIC_FEDERATION_RULE_ID          lgt  str
 *   ANTHROPIC_FOUNDRY_API_KEY             pht  str
 *   ANTHROPIC_FOUNDRY_AUTH_TOKEN          fht  str
 *   ANTHROPIC_ORGANIZATION_ID             ugt  str
 *   ANTHROPIC_PROFILE                     pgt  str
 *   ANTHROPIC_WORKSPACE_ID                dgt  str
 *   AWS_BEARER_TOKEN_BEDROCK              uht  str
 *   AWS_CONTAINER_CREDENTIALS_FULL_URI    _ht  str
 *   AWS_CONTAINER_CREDENTIALS_RELATIVE_URI ght str
 *   AWS_ROLE_ARN                          hht  str
 *   AWS_WEB_IDENTITY_TOKEN_FILE           mht  str
 *   CLAUDE_CODE_ACCOUNT_TAGGED_ID         mgt  str
 *   CLAUDE_CODE_ACCOUNT_UUID              fgt  str
 *   CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR   Cht  str
 *   CLAUDE_CODE_API_KEY_HELPER_TTL_MS     Xht  int()
 *   CLAUDE_CODE_AUTH_FAIL_EXIT_MS         Zht  int({min:0})
 *   CLAUDE_CODE_AWS_CHAIN_RESOLVE_TIMEOUT_MS agt int({min:1,max:2147483647})
 *   CLAUDE_CODE_CUSTOM_OAUTH_URL          Dht  str
 *   CLAUDE_CODE_DESIGN_OAUTH_CLIENT_ID    Pht  str
 *   CLAUDE_CODE_DISABLE_LAUNCHER_SIGN_IN  Uht  bool
 *   CLAUDE_CODE_ENABLE_PROXY_AUTH_HELPER  Jht  bool
 *   CLAUDE_CODE_FEDERATION_CACHE_DIR      cgt  str
 *   CLAUDE_CODE_GATEWAY_TOKEN_FILE_DESCRIPTOR Aht str
 *   CLAUDE_CODE_HFI_BEARER_TOKEN          bht  str
 *   CLAUDE_CODE_HOST_AUTH_ENV_VAR         Bht  str
 *   CLAUDE_CODE_HOST_AUTH_REFRESH_TIMEOUT_MS $ht int({min:1})
 *   CLAUDE_CODE_HOST_CREDS_FILE           Hht  str
 *   CLAUDE_CODE_OAUTH_401_WAIT_MS         Yht  int({min:0})
 *   CLAUDE_CODE_OAUTH_CLIENT_ID           Oht  str
 *   CLAUDE_CODE_OAUTH_REFRESH_TOKEN       Rht  str
 *   CLAUDE_CODE_OAUTH_SCOPES              Iht  str
 *   CLAUDE_CODE_OAUTH_TOKEN               cht  str
 *   CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR xht str
 *   CLAUDE_CODE_ORGANIZATION_UUID         hgt  str
 *   CLAUDE_CODE_PROXY_AUTH_HELPER_TTL_MS  Qht  int()
 *   CLAUDE_CODE_RATE_LIMIT_TIER           ygt  str
 *   CLAUDE_CODE_SDK_HAS_HOST_AUTH_REFRESH Fht  bool
 *   CLAUDE_CODE_SDK_HAS_OAUTH_REFRESH     Lht  bool
 *   CLAUDE_CODE_SDK_HAS_SESSIONS_OAUTH_REFRESH Nht bool
 *   CLAUDE_CODE_SESSIONS_OAUTH_TOKEN      Mht  str
 *   CLAUDE_CODE_SESSION_ACCESS_TOKEN      jht  str
 *   CLAUDE_CODE_SKIP_ANTHROPIC_AWS_AUTH   rgt  bool
 *   CLAUDE_CODE_SKIP_ANTHROPIC_GOOGLE_CLOUD_AUTH ogt bool
 *   CLAUDE_CODE_SKIP_AWS_CRED_CACHE       sgt  bool
 *   CLAUDE_CODE_SKIP_BEDROCK_AUTH         egt  bool
 *   CLAUDE_CODE_SKIP_FOUNDRY_AUTH         ngt  bool
 *   CLAUDE_CODE_SKIP_MANTLE_AUTH          igt  bool
 *   CLAUDE_CODE_SKIP_VERTEX_AUTH          tgt  bool
 *   CLAUDE_CODE_SUBSCRIPTION_TYPE         _gt  str
 *   CLAUDE_CODE_USER_EMAIL                ggt  str
 *   CLAUDE_CODE_WEBSOCKET_AUTH_FILE_DESCRIPTOR Tht str
 *   CLAUDE_LOCAL_OAUTH_API_BASE           Kht  str
 *   CLAUDE_LOCAL_OAUTH_APPS_BASE          qht  str
 *   CLAUDE_LOCAL_OAUTH_CONSOLE_BASE       Vht  str
 *   CLAUDE_SESSION_INGRESS_TOKEN_FILE     kht  str
 *   CLAUDE_TRUSTED_DEVICE_TOKEN           zht  str
 *   CLOUDSDK_AUTH_ACCESS_TOKEN            yht  str
 *   ENVIRONMENT_SERVICE_KEY               Eht  str
 *   MCP_CLIENT_SECRET                     vht  str
 *   MCP_XAA_IDP_CLIENT_SECRET             wht  str
 *   USE_LOCAL_OAUTH                       Ght  bool
 *   USE_STAGING_OAUTH                     Wht  bool
 *
 * 计数核对：导出映射 66 条 = var 声明 66 个 = $_e 赋值 66 次（本文件导出 66 个常量）。
 */

import { envDsl } from "./envDsl";

/** bundle 消费方惯用名：g = envDsl（$_e 模块直接以 g.str()/g.bool()/g.int() 取解析器）。 */
const g = envDsl;

// str（46 条）
export const AGENT_PROXY_AUTH_TOKEN = g.str();
export const ANTHROPIC_API_KEY = g.str();
export const ANTHROPIC_AUTH_TOKEN = g.str();
export const ANTHROPIC_AWS_API_KEY = g.str();
export const ANTHROPIC_FEDERATION_RULE_ID = g.str();
export const ANTHROPIC_FOUNDRY_API_KEY = g.str();
export const ANTHROPIC_FOUNDRY_AUTH_TOKEN = g.str();
export const ANTHROPIC_ORGANIZATION_ID = g.str();
export const ANTHROPIC_PROFILE = g.str();
export const ANTHROPIC_WORKSPACE_ID = g.str();
export const AWS_BEARER_TOKEN_BEDROCK = g.str();
export const AWS_CONTAINER_CREDENTIALS_FULL_URI = g.str();
export const AWS_CONTAINER_CREDENTIALS_RELATIVE_URI = g.str();
export const AWS_ROLE_ARN = g.str();
export const AWS_WEB_IDENTITY_TOKEN_FILE = g.str();
export const CLAUDE_CODE_ACCOUNT_TAGGED_ID = g.str();
export const CLAUDE_CODE_ACCOUNT_UUID = g.str();
export const CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR = g.str();
export const CLAUDE_CODE_CUSTOM_OAUTH_URL = g.str();
export const CLAUDE_CODE_DESIGN_OAUTH_CLIENT_ID = g.str();
export const CLAUDE_CODE_FEDERATION_CACHE_DIR = g.str();
export const CLAUDE_CODE_GATEWAY_TOKEN_FILE_DESCRIPTOR = g.str();
export const CLAUDE_CODE_HFI_BEARER_TOKEN = g.str();
export const CLAUDE_CODE_HOST_AUTH_ENV_VAR = g.str();
export const CLAUDE_CODE_HOST_CREDS_FILE = g.str();
export const CLAUDE_CODE_OAUTH_CLIENT_ID = g.str();
export const CLAUDE_CODE_OAUTH_REFRESH_TOKEN = g.str();
export const CLAUDE_CODE_OAUTH_SCOPES = g.str();
export const CLAUDE_CODE_OAUTH_TOKEN = g.str();
export const CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR = g.str();
export const CLAUDE_CODE_ORGANIZATION_UUID = g.str();
export const CLAUDE_CODE_RATE_LIMIT_TIER = g.str();
export const CLAUDE_CODE_SESSIONS_OAUTH_TOKEN = g.str();
export const CLAUDE_CODE_SESSION_ACCESS_TOKEN = g.str();
export const CLAUDE_CODE_SUBSCRIPTION_TYPE = g.str();
export const CLAUDE_CODE_USER_EMAIL = g.str();
export const CLAUDE_CODE_WEBSOCKET_AUTH_FILE_DESCRIPTOR = g.str();
export const CLAUDE_LOCAL_OAUTH_API_BASE = g.str();
export const CLAUDE_LOCAL_OAUTH_APPS_BASE = g.str();
export const CLAUDE_LOCAL_OAUTH_CONSOLE_BASE = g.str();
export const CLAUDE_SESSION_INGRESS_TOKEN_FILE = g.str();
export const CLAUDE_TRUSTED_DEVICE_TOKEN = g.str();
export const CLOUDSDK_AUTH_ACCESS_TOKEN = g.str();
export const ENVIRONMENT_SERVICE_KEY = g.str();
export const MCP_CLIENT_SECRET = g.str();
export const MCP_XAA_IDP_CLIENT_SECRET = g.str();

// int（6 条）
export const CLAUDE_CODE_API_KEY_HELPER_TTL_MS = g.int();
export const CLAUDE_CODE_AUTH_FAIL_EXIT_MS = g.int({ min: 0 });
export const CLAUDE_CODE_AWS_CHAIN_RESOLVE_TIMEOUT_MS = g.int({ min: 1, max: 2147483647 });
export const CLAUDE_CODE_HOST_AUTH_REFRESH_TIMEOUT_MS = g.int({ min: 1 });
export const CLAUDE_CODE_OAUTH_401_WAIT_MS = g.int({ min: 0 });
export const CLAUDE_CODE_PROXY_AUTH_HELPER_TTL_MS = g.int();

// bool（14 条）
export const CLAUDE_CODE_DISABLE_LAUNCHER_SIGN_IN = g.bool();
export const CLAUDE_CODE_ENABLE_PROXY_AUTH_HELPER = g.bool();
export const CLAUDE_CODE_SDK_HAS_HOST_AUTH_REFRESH = g.bool();
export const CLAUDE_CODE_SDK_HAS_OAUTH_REFRESH = g.bool();
export const CLAUDE_CODE_SDK_HAS_SESSIONS_OAUTH_REFRESH = g.bool();
export const CLAUDE_CODE_SKIP_ANTHROPIC_AWS_AUTH = g.bool();
export const CLAUDE_CODE_SKIP_ANTHROPIC_GOOGLE_CLOUD_AUTH = g.bool();
export const CLAUDE_CODE_SKIP_AWS_CRED_CACHE = g.bool();
export const CLAUDE_CODE_SKIP_BEDROCK_AUTH = g.bool();
export const CLAUDE_CODE_SKIP_FOUNDRY_AUTH = g.bool();
export const CLAUDE_CODE_SKIP_MANTLE_AUTH = g.bool();
export const CLAUDE_CODE_SKIP_VERTEX_AUTH = g.bool();
export const USE_LOCAL_OAUTH = g.bool();
export const USE_STAGING_OAUTH = g.bool();
