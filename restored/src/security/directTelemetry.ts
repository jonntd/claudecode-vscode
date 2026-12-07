/**
 * directTelemetry.ts — 直发遥测：api/event_logging/v2/batch、tengu_vscode_ 前缀、
 * entrypoint/client_type "claude-vscode"、x-service-name: claude-code、staging 覆盖。
 *
 * 来源：vendor/bundle.pretty.js @ 52611-52677（直发遥测 + staging 端点覆盖 @52655 与版本主干 @52674）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   DGt  → GATEWAY_ENV_NAMES          [...hwe, "CLAUDE_CODE_USE_GATEWAY"]（hwe @50267 逐字）
 *   hwe  → PROVIDER_ENV_NAMES         CLAUDE_CODE_USE_BEDROCK/FOUNDRY/ANTHROPIC_AWS/ANTHROPIC_GOOGLE_CLOUD/MANTLE/VERTEX
 *   Zd   → isGatewayEnvSet            网关/自管 provider env 任一为真
 *   Lf   → isAnalyticsEnabled         apiProvider==="firstParty" && analyticsDisabled!==true
 *   LGt  → PROXY_ENV_NAMES            ["npm_config_https_proxy","https_proxy","npm_config_proxy","all_proxy"]（逐字）
 *   NGt  → hasProxyEnv                代理 env 任一非空
 *   axe  → directTelemetryWarned      失败告警一次性 flag
 *   cxe  → sendDirectTelemetryEvent   直发遥测入口
 *   MGt  → extensionVersionBase       版本主干 `^\d+\.\d+\.\d+(?:-[a-z]+)?`
 *   xt   → isTruthyEnvValue           import src/core/envBooleans.ts
 *   MC   → getTelemetryMode           import src/env/telemetryGate.ts
 *   Ws   → axios                      import src/vendor/axios.ts
 *   ml   → createCaTransportAdapter   import src/security/caTransport.ts
 *   V5   → toEventDataProto           注入点（protobuf-ts 生成代码 49717-50242 vendor 区间，跳过）
 *   lxe  → crypto                     require("crypto")
 *
 * 注入点：
 *   - toEventDataProto（V5）：protobuf event_data 编码器。原实现为 protobuf-ts 生成的
 *     Anthropic 事件类型（vendor 区间 49717-50242，按任务要求跳过还原）；默认等体为
 *     透传对象（toJSON 返回字段本身），字段名与取值逐字保留。
 *
 * 注记：src/env/subprocessEnv.ts 已有一份粗粒度变体（postDirectTelemetryEvent，
 * postJson 注入、isTelemetryUsable 门控）；本文件为 cxe 的忠实形态
 * （axios adapter: ml(logger) + MC() 门控 + Zd 网关判定 + 401/403 退回）。
 */

import * as crypto from "node:crypto";
import type { AxiosAdapter } from "axios";
import { isTruthyEnvValue } from "../core/envBooleans";
import { getTelemetryMode } from "../env/telemetryGate";
import axios from "../vendor/axios";
import { createCaTransportAdapter, type HostWarnLogger } from "./caTransport";

/** `adapter: ml(r)`（@52662/@52668）：CA transport adapter 以 axios adapter 形态注入。 */
function caAdapterFor(logger: HostWarnLogger): AxiosAdapter {
  return createCaTransportAdapter(logger) as unknown as AxiosAdapter;
}

/** `hwe`（@50267-50274）：自管 provider env 名（逐字）。 */
export const PROVIDER_ENV_NAMES = [
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_FOUNDRY",
  "CLAUDE_CODE_USE_ANTHROPIC_AWS",
  "CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD",
  "CLAUDE_CODE_USE_MANTLE",
  "CLAUDE_CODE_USE_VERTEX",
] as const;

/** `DGt`（@52611）：网关判定 env 集。 */
export const GATEWAY_ENV_NAMES: readonly string[] = [...PROVIDER_ENV_NAMES, "CLAUDE_CODE_USE_GATEWAY"];

/** `Zd`（@52612-52614）：网关/自管 provider env 任一为真。 */
export function isGatewayEnvSet(claudeEnv: NodeJS.ProcessEnv): boolean {
  return GATEWAY_ENV_NAMES.some((name) => isTruthyEnvValue(claudeEnv[name]));
}

/** `Lf` 的入参。 */
export interface AnalyticsOptions {
  apiProvider?: string;
  analyticsDisabled?: boolean;
}

/** `Lf`（@52615-52617）：是否启用直发分析事件。 */
export function isAnalyticsEnabled(options: AnalyticsOptions): boolean {
  return options.apiProvider === "firstParty" && options.analyticsDisabled !== true;
}

/** `LGt`（@52618）：代理 env 名（逐字）。 */
export const PROXY_ENV_NAMES = ["npm_config_https_proxy", "https_proxy", "npm_config_http_proxy", "http_proxy", "npm_config_proxy", "all_proxy"] as const;

/** `NGt`（@52619-52621）：代理 env 任一非空。 */
export function hasProxyEnv(env: NodeJS.ProcessEnv): boolean {
  return PROXY_ENV_NAMES.some((name) => !!(env[name] || env[name.toUpperCase()]));
}

/** `V5` 的 protobuf event_data 编码器接口（注入点）。 */
export interface EventDataProto {
  toJSON(): unknown;
}

/** 直发遥测依赖（注入点见文件头）。 */
export interface DirectTelemetryDeps {
  /** `V5`：event_data protobuf 编码器（vendor 区间 49717-50242，跳过还原）。 */
  toEventDataProto(fields: Record<string, unknown>): EventDataProto;
}

let directTelemetryDeps: DirectTelemetryDeps = {
  // 默认等体：透传（字段本身即可 JSON 序列化；protobuf 编码由宿主注入）。
  toEventDataProto(fields: Record<string, unknown>): EventDataProto {
    return { toJSON: () => fields };
  },
};

/** 注入点：替换 protobuf event_data 编码器。 */
export function setDirectTelemetryDeps(next: Partial<DirectTelemetryDeps>): void {
  directTelemetryDeps = { ...directTelemetryDeps, ...next };
}

/** `cxe` 的上下文参数（`n`）。 */
export interface DirectTelemetryContext {
  appName: string;
  hostVersion: string;
  extensionVersion: string;
  claudeEnv: NodeJS.ProcessEnv;
  sessionId: string;
  occurredAt: Date | undefined;
  authHeaders?: () => Record<string, string>;
  behindProxy: boolean;
}

/** `axe`（@52622）：失败告警一次性 flag。 */
let directTelemetryWarned = false;

/** `cxe`（@52623-52673）：直发遥测批量上报（消息/字段/端点逐字）。控制流忠实。 */
export function sendDirectTelemetryEvent(eventName: string, data: Record<string, unknown>, context: DirectTelemetryContext, logger: HostWarnLogger): void {
  if (getTelemetryMode() !== "default" || isGatewayEnvSet(context.claudeEnv)) return;
  const additionalMetadata = {
    ...data,
    ide: { appName: context.appName, version: context.hostVersion },
    extensionVersion: context.extensionVersion,
  };
  let authHeaders: Record<string, string> | undefined;
  if (!context.behindProxy && !hasProxyEnv(process.env)) {
    try {
      authHeaders = context.authHeaders?.();
    } catch {
      authHeaders = undefined;
    }
  }
  const body = {
    events: [
      {
        event_type: "ClaudeCodeInternalEvent",
        event_data: directTelemetryDeps.toEventDataProto({
          event_id: crypto.randomUUID(),
          event_name: `tengu_vscode_${eventName}`,
          client_timestamp: context.occurredAt ?? new Date(),
          session_id: context.sessionId,
          entrypoint: "claude-vscode",
          client_type: "claude-vscode",
          env: {
            version: context.extensionVersion,
            version_base: extensionVersionBase(context.extensionVersion),
            platform: process.platform,
            arch: process.arch,
          },
          additional_metadata: Buffer.from(JSON.stringify(additionalMetadata)).toString("base64"),
        }),
      },
    ],
  };
  // `c`（@52655）：端点与 staging 覆盖（逐字）。
  const endpoint = `${process.env.ANTHROPIC_BASE_URL === "https://api-staging.anthropic.com" ? "https://api-staging.anthropic.com" : "https://api.anthropic.com"}/api/event_logging/v2/batch`;
  const baseHeaders: Record<string, string> = { "Content-Type": "application/json", "x-service-name": "claude-code" };
  function warnOnce(error: unknown): void {
    if (directTelemetryWarned) return;
    directTelemetryWarned = true;
    logger.warn(`direct telemetry post failed (further failures silent): ${error}`);
  }
  function postWithoutAuth(): void {
    axios.post(endpoint, body, { timeout: 5000, proxy: false, headers: baseHeaders, adapter: caAdapterFor(logger) }).catch(warnOnce);
  }
  if (!authHeaders) {
    postWithoutAuth();
    return;
  }
  axios
    .post(endpoint, body, { timeout: 5000, proxy: false, headers: { ...baseHeaders, ...authHeaders }, adapter: caAdapterFor(logger) })
    .catch((error) => {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === undefined || status === 401 || status === 403) postWithoutAuth();
      else warnOnce(error);
    });
}

/** `MGt`（@52674-52677）：版本主干（主.次.补丁[-小写预发布]）。 */
export function extensionVersionBase(version: string): string | undefined {
  const match = version.match(/^\d+\.\d+\.\d+(?:-[a-z]+)?/);
  return match ? match[0] : undefined;
}
