/**
 * 供应商 URL / 云端凭据 env 声明区。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 20892-20894   EK 模块：Lye = ["us", "eu", "apac", "jp", "au", "us-gov", "global"]、
 *                   Nye = ["us", "eu", "apac", "jp", "au", "global"]。
 *   - 20895-20974   vK 导出表（ANTHROPIC_BASE_URL、ANTHROPIC_BEDROCK/VERTEX/FOUNDRY_*、
 *                   AWS_ENDPOINT_URL_*、CCR_AGENT_PROXY_* 等，键按字母序）。
 *   - 21052-21132   Mye 模块：vK 的 schema 赋值（按声明序，与导出表靠符号名配对；
 *                   其中 ANTHROPIC_BEDROCK_REGION_PREFIX 为 enum(Nye)）。
 *
 * 还原说明：同 featureFlagsCore.ts —— 导出表与 schema 赋值靠符号名双射配对，合并为单张有序声明表。
 * 压缩符号 → 新命名对照：EK/Lye → HOSTED_REGIONS；EK/Nye → GATEWAY_REGIONS；
 *   vK → PROVIDER_ENV_VARS；Mye → 并入 PROVIDER_ENV_VARS。
 */

import { bool, enumOf, int, rawStr, str, triBool, type EnvSchema } from "./featureFlagsCore";

// EK 模块（源 20892-20894）。
export const HOSTED_REGIONS: readonly string[] = ["us", "eu", "apac", "jp", "au", "us-gov", "global"];
export const GATEWAY_REGIONS: readonly string[] = ["us", "eu", "apac", "jp", "au", "global"];

// vK × Mye（源 20895-20974 导出表 + 21052-21132 Mye schema 赋值）：
// 供应商 URL env 声明表（77 条，逐条机械还原）。
export const PROVIDER_ENV_VARS: Record<string, EnvSchema> = {
  AGENT_PROXY_URL: str(),
  ANTHROPIC_AWS_BASE_URL: str(),
  ANTHROPIC_AWS_WORKSPACE_ID: str(),
  ANTHROPIC_BASE_URL: str(),
  ANTHROPIC_BEDROCK_BASE_URL: str(),
  ANTHROPIC_BEDROCK_MANTLE_BASE_URL: str(),
  ANTHROPIC_BEDROCK_REGION_PREFIX: enumOf(GATEWAY_REGIONS),
  ANTHROPIC_BEDROCK_SERVICE_TIER: str(),
  ANTHROPIC_FOUNDRY_BASE_URL: str(),
  ANTHROPIC_FOUNDRY_RESOURCE: str(),
  ANTHROPIC_GOOGLE_CLOUD_BASE_URL: str(),
  ANTHROPIC_GOOGLE_CLOUD_LOCATION: str(),
  ANTHROPIC_GOOGLE_CLOUD_PROJECT: str(),
  ANTHROPIC_GOOGLE_CLOUD_WORKSPACE_ID: str(),
  ANTHROPIC_SMALL_FAST_MODEL_AWS_REGION: str(),
  ANTHROPIC_UNIX_SOCKET: str(),
  ANTHROPIC_VERTEX_BASE_URL: str(),
  ANTHROPIC_VERTEX_PROJECT_ID: str(),
  AWS_ACCESS_KEY_ID: str(),
  AWS_CONFIG_FILE: str(),
  AWS_DEFAULT_REGION: str(),
  AWS_ENDPOINT_URL: str(),
  AWS_ENDPOINT_URL_BEDROCK: str(),
  AWS_ENDPOINT_URL_BEDROCK_RUNTIME: str(),
  AWS_ENDPOINT_URL_STS: str(),
  AWS_PROFILE: str(),
  AWS_REGION: str(),
  AWS_SECRET_ACCESS_KEY: str(),
  AWS_SESSION_TOKEN: str(),
  AWS_SHARED_CREDENTIALS_FILE: str(),
  AWS_USE_FIPS_ENDPOINT: str(),
  CACERT_UPDATES: str(),
  CCR_AGENT_PROXY_CA_CERT_B64: str(),
  CCR_AGENT_PROXY_CA_WATCH_ENABLED: bool(),
  CCR_AGENT_PROXY_ENABLED: bool(),
  CCR_AGENT_PROXY_FRAME_HOSTS: str(),
  CCR_AGENT_PROXY_INCLUDE_HOSTS: str(),
  CCR_AGENT_PROXY_JAVA_STORE_DIRECT_DISABLED: bool(),
  CCR_AGENT_PROXY_MAX_BUSY_TUNNELS: int({ min: 1, digitsOnly: true }),
  CCR_AGENT_PROXY_NO_PROXY_LOCAL_ONLY: bool(),
  CCR_AGENT_PROXY_NSS_RECORDS_DISABLED: bool(),
  CCR_AGENT_PROXY_RECEIVE_GATE_DISABLED: bool(),
  CCR_AGENT_PROXY_RELAY_MODE: str(),
  CCR_AGENT_PROXY_UPLOAD_GATE_DISABLED: bool(),
  CCR_ENABLE_BUNDLE: bool(),
  CCR_FORCE_BUNDLE: bool(),
  CCR_ON_BRANCH_DEFAULT_GUARD: enumOf(["enforce", "observe", "off"]),
  CLAUDE_CODE_AGENT_PROXY_GH_SHIM: bool(),
  CLAUDE_CODE_AGENT_PROXY_GIT_CONFIG: bool(),
  CLAUDE_CODE_AGENT_PROXY_GIT_HOSTS: str(),
  CLAUDE_CODE_API_BASE_URL: str(),
  CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: bool(),
  CLAUDE_CODE_GATEWAY_MODEL_DISCOVERY_TIMEOUT_MS: int({ min: 1, max: 2147483647, digitsOnly: true }),
  CLAUDE_CODE_GB_BASE_URL: str(),
  CLAUDE_CODE_GB_REFRESH_INTERVAL_MS: int(),
  CLAUDE_CODE_HOST_GATEWAY_LINEAGE: bool(),
  CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: bool(),
  CLAUDE_CODE_PROXY_RESOLVES_HOSTS: bool(),
  CLAUDE_CODE_SIMULATE_PROXY_USAGE: bool(),
  CLAUDE_CODE_SKIP_HFI_VERSION_CHECK: bool(),
  CLAUDE_CODE_USE_ANTHROPIC_AWS: bool(),
  CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD: bool(),
  CLAUDE_CODE_USE_BEDROCK: bool(),
  CLAUDE_CODE_USE_FOUNDRY: bool(),
  CLAUDE_CODE_USE_GATEWAY: bool(),
  CLAUDE_CODE_USE_MANTLE: bool(),
  CLAUDE_CODE_USE_VERTEX: bool(),
  CLAUDE_GATEWAY_ALLOW_LOOPBACK: bool(),
  CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS: int({ min: 1, max: 2147000000, digitsOnly: true }),
  CLAUDE_GATEWAY_LOG_LEVEL: str(),
  CLAUDE_GATEWAY_PROXY_IS_EGRESS_BOUNDARY: bool(),
  CLOUD_ML_REGION: str(),
  DPKG_ADMINDIR: rawStr(),
  DPKG_MAINTSCRIPT_PACKAGE: rawStr(),
  DPKG_ROOT: rawStr(),
  SELF_HOSTED_RUNNER_AGENT_PROXY_URL: str(),
  _CLAUDE_CODE_ASSUME_FIRST_PARTY_BASE_URL: triBool(),
};
