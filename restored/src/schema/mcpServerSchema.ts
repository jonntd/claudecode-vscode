/**
 * mcpServerSchema —— MCP 服务器 zod schema 全家（9 种 transport 类型）
 * （原始符号: bundle.pretty.js 96660-96980）。
 *
 * 9 种 transport：
 *   stdio / sse / sse-ide / ws-ide / http(streamable-http) / ws / sdk / claudeai-proxy
 *
 * 可观察字符串（错误文案、字段描述、transport 名）逐字一致。
 */

import { z } from "zod";
import { hasEnvVarRef } from "./permissionRules";

// ---------------------------------------------------------------------------
// `mcp__server__tool` 解析（原始 Fzn/tZ/$zn/Bzn/Hzn/pze/yze）
// ---------------------------------------------------------------------------

const MCP_PREFIX = "mcp__"; // Fzn

/** `tZ`：`mcp__server__tool` → { serverName, toolName? } 或 null */
export function parseMcpToolName(name: string): { serverName: string; toolName?: string } | null {
  const parts = name.split("__");
  const [prefix, server, ...rest] = parts;
  if (prefix !== "mcp" || !server) return null;
  const toolName = rest.length > 0 ? rest.join("__") : undefined;
  return { serverName: server, toolName };
}

/** `pze`：服务器名错误文案 */
export const MCP_SERVER_NAME_ERROR =
  "server names may only contain letters, numbers, hyphens and underscores, and may not be constructor, prototype, __proto__, __defineGetter__, __defineSetter__, __lookupGetter__ or __lookupSetter__";

function isPrototypePolluting(serverName: string): boolean {
  return serverName in Object.prototype && buildProbeKey(serverName) === null;
}

function buildProbeKey(serverName: string): string {
  return `${MCP_PREFIX}${sanitizeServerId(serverName)}__`;
}

function sanitizeServerId(name: string): string {
  let sanitized = name.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (name.startsWith("claude.ai ")) sanitized = sanitized.replace(/_+/g, "_").replace(/^_|_$/g, "");
  return sanitized;
}

function buildProbeKeyIsNull(serverName: string): boolean {
  return parseMcpToolName(`${buildProbeKey(serverName)}t`) === null;
}

/** `yze`：合法服务器名判定 */
export function isValidMcpServerName(name: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(name) && !isPrototypePolluting(name) && name !== "constructor" && name !== "prototype";
}

// ---------------------------------------------------------------------------
// 共享子 schema
// ---------------------------------------------------------------------------

const REQUEST_TIMEOUT_CAP = 300000; // zzn

function foldRequestTimeout({ request_timeout_ms: requestTimeoutMs, ...rest }: Record<string, unknown>): Record<string, unknown> {
  return {
    ...rest,
    ...(rest.timeout === undefined && requestTimeoutMs !== undefined && { timeout: Math.min(requestTimeoutMs as number, REQUEST_TIMEOUT_CAP) }),
  };
}

const urlSchema = () => z.string().refine((url) => url.length <= 65536, { abort: true, message: "url is too long" });

const oauthSchema = () =>
  z.object({
    clientId: z.string().optional(),
    callbackPort: z.number().int().positive().optional(),
    authServerMetadataUrl: z
      .string()
      .refine((url) => url.length <= 4096, { abort: true, message: "authServerMetadataUrl is too long" })
      .url()
      .startsWith("https://", { message: "authServerMetadataUrl must use https://" })
      .optional(),
    scopes: z.string().min(1).optional(),
    xaa: z.boolean().optional(),
  });

const toolPermissionEntry = () =>
  z.object({ name: z.string(), permission_policy: z.enum(["always_allow", "always_ask", "always_deny"]).optional() });

const toolPermissionLevel = () => z.enum(["allow", "ask", "blocked"]);

const timeoutField = () => z.number().int().positive().optional();
const alwaysLoadField = () => z.boolean().optional();
const bareElicitationField = () => z.boolean().optional();
const roleField = () => z.string().optional().catch(undefined);
const ccrWireHint = () =>
  z.number().int().positive().optional().catch(undefined).describe("@internal CCR backend wire hint; folded into timeout at parse.");

// ---------------------------------------------------------------------------
// 9 种 transport schema（直接 zod 调用，无泛型包装）
// ---------------------------------------------------------------------------

/** `Gzn`：stdio */
export const stdioServerSchema = () =>
  z.object({
    type: z.literal("stdio").optional(),
    command: z.string().min(1, "Command cannot be empty"),
    args: z.array(z.string()).default([]),
    env: z.record(z.string(), z.string()).optional(),
    timeout: timeoutField(),
    alwaysLoad: alwaysLoadField(),
    bareElicitationCapability: bareElicitationField(),
    role: roleField(),
  });

/** `gze`：sse */
export const sseServerSchema = () =>
  z.object({
    type: z.literal("sse"),
    url: urlSchema(),
    headers: z.record(z.string(), z.string()).optional(),
    headersHelper: z.string().optional(),
    oauth: oauthSchema().optional(),
    timeout: timeoutField(),
    request_timeout_ms: ccrWireHint(),
    tools: z.array(toolPermissionEntry()).optional(),
    alwaysLoad: alwaysLoadField(),
    displayName: z.string().optional().catch(undefined),
    bareElicitationCapability: bareElicitationField(),
    discoveryCache: z.boolean().optional(),
    role: roleField(),
    toolPermissions: z.record(z.string(), toolPermissionLevel()).optional(),
  }).transform((data) => foldRequestTimeout(data as Record<string, unknown>));

/** `Vzn`：sse-ide */
export const sseIdeServerSchema = () =>
  z.object({
    type: z.literal("sse-ide"),
    url: urlSchema(),
    ideName: z.string(),
    ideRunningInWindows: z.boolean().optional(),
    timeout: timeoutField(),
    alwaysLoad: alwaysLoadField(),
    role: roleField(),
  });

/** `Yzn`：ws-ide */
export const wsIdeServerSchema = () =>
  z.object({
    type: z.literal("ws-ide"),
    url: urlSchema(),
    ideName: z.string(),
    authToken: z.string().optional(),
    ideRunningInWindows: z.boolean().optional(),
    timeout: timeoutField(),
    alwaysLoad: alwaysLoadField(),
    role: roleField(),
  });

/** `_ze`：http / streamable-http */
export const httpServerSchema = () =>
  z.object({
    type: z.enum(["http", "streamable-http"]).transform(() => "http" as const),
    url: urlSchema(),
    headers: z.record(z.string(), z.string()).optional(),
    headersHelper: z.string().optional(),
    oauth: oauthSchema().optional(),
    timeout: timeoutField(),
    request_timeout_ms: ccrWireHint(),
    tools: z.array(toolPermissionEntry()).optional(),
    alwaysLoad: alwaysLoadField(),
    displayName: z.string().optional().catch(undefined),
    bareElicitationCapability: bareElicitationField(),
    discoveryCache: z.boolean().optional(),
    role: roleField(),
    toolPermissions: z.record(z.string(), toolPermissionLevel()).optional(),
  }).transform((data) => foldRequestTimeout(data as Record<string, unknown>));

/** `tGn`：ws */
export const wsServerSchema = () =>
  z.object({
    type: z.literal("ws"),
    url: urlSchema(),
    headers: z.record(z.string(), z.string()).optional(),
    headersHelper: z.string().optional(),
    timeout: timeoutField(),
    alwaysLoad: alwaysLoadField(),
    bareElicitationCapability: bareElicitationField(),
    role: roleField(),
  });

/** `nGn`：sdk */
export const sdkServerSchema = () =>
  z.object({
    type: z.literal("sdk"),
    name: z.string(),
    timeout: timeoutField(),
    alwaysLoad: alwaysLoadField(),
    disableAutoBackground: z.boolean().optional().catch(undefined),
    tools: z.array(toolPermissionEntry()).optional().catch(undefined),
    connectorId: z.string().min(1).optional().catch(undefined),
  });

/** `rGn`：claudeai-proxy */
export const claudeaiProxySchema = () =>
  z.object({
    type: z.literal("claudeai-proxy"),
    url: urlSchema(),
    id: z.string().regex(/^[A-Za-z0-9_-]+$/),
    displayName: z.string().optional(),
    iconUrl: z.string().optional(),
    timeout: timeoutField(),
    alwaysLoad: alwaysLoadField(),
    toolPermissions: z.record(z.string(), toolPermissionLevel()).optional(),
    stateless: z.boolean().optional(),
    cachedInitResponse: z.record(z.string(), z.unknown()).nullish(),
    discoverSupport: z.enum(["supported", "legacy", "unknown"]).optional().catch(undefined),
    cachedDiscoverResponse: z.record(z.string(), z.unknown()).nullish(),
    eligible: z.boolean().nullish(),
    ineligibleReason: z.string().nullish(),
    enterpriseManaged: z.boolean().optional(),
  });

/** `vV`：MCP 服务器 union（9 种） */
export const mcpServerSchema = () =>
  z.union([
    stdioServerSchema(),
    sseServerSchema(),
    sseIdeServerSchema(),
    wsIdeServerSchema(),
    httpServerSchema(),
    wsServerSchema(),
    sdkServerSchema(),
    claudeaiProxySchema(),
  ] as never) as z.ZodTypeAny;

/** `Dto`：.mcp.json shape */
export const mcpJsonSchema = () => z.object({ mcpServers: z.record(z.string(), mcpServerSchema()) });

// ---------------------------------------------------------------------------
// managed MCP 白名单（原始 Sze/Eze/vze/eGn/bze）
// ---------------------------------------------------------------------------

const MANAGED_FORBIDDEN_KEYS = ["command", "args", "env", "headersHelper"]; // Zzn
const MANAGED_ALLOWED_TYPES = new Set(["http", "streamable-http", "sse"]); // Xzn
const CONTROL_CHAR_RE = /[\p{Cc}\p{Cf}\u2028\u2029]/u; // Jzn
const CONTROL_CHAR_GLOBAL_RE = /[\p{Cc}\p{Cf}\u2028\u2029]/gu; // Qzn
/** `Eze`：managedMcpServers 错误文案（原文） */
export const MANAGED_MCP_ERROR =
  `"managedMcpServers" must be an object keyed by server name (the .mcp.json mcpServers shape; Claude Desktop's array form of its same-named key is not accepted here: use the server name as the key and "type" instead of "transport"). No managed MCP servers are installed from it until it is fixed.`;

/** `eGn`：https URL 判定 */
function isHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname !== "";
  } catch {
    return false;
  }
}

/** `bze`：递归展开键值对（深度 ≤4，控制字符转义） */
function flattenEntries(value: unknown, prefix: string, depth: number): Array<[string, string, boolean]> {
  if (typeof value === "string") return [[prefix, value, false]];
  if (depth > 4 || value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, val]) => {
    const safeKey = key.replace(CONTROL_CHAR_GLOBAL_RE, (char) => `\\u${char.codePointAt(0)!.toString(16).padStart(4, "0")}`);
    const fullKey = prefix ? `${prefix}.${safeKey}` : safeKey;
    return [[fullKey, key, true] as [string, string, boolean], ...flattenEntries(val, fullKey, depth + 1)];
  });
}

/** `Sze`：managed MCP server schema（仅 http/sse + https + 禁 env 展开） */
export const managedMcpServerSchema = () =>
  z.record(z.string(), z.unknown()).check((ctx) => {
    const addIssue = (path: string, message: string) => {
      ctx.issues.push({ code: "custom", path: [path], message, input: ctx.value });
    };
    for (const forbidden of MANAGED_FORBIDDEN_KEYS) {
      if (Object.hasOwn(ctx.value as object, forbidden)) {
        addIssue(
          forbidden,
          `"${forbidden}" is not allowed in managed settings: only http/sse URL servers can be delivered this way, and a managed settings document must not name a program to run`,
        );
      }
    }
    if (!MANAGED_ALLOWED_TYPES.has((ctx.value as { type?: string }).type ?? "")) {
      addIssue("type", 'managed settings can only deliver "http" or "sse" servers');
    }
    const url = (ctx.value as { url?: unknown }).url;
    if (typeof url === "string" && !isHttpsUrl(url)) {
      addIssue("url", "managed settings servers must use a valid https:// url");
    }
    for (const [path, raw, isKey] of flattenEntries(ctx.value, "", 0)) {
      if (CONTROL_CHAR_RE.test(raw)) {
        addIssue(
          path,
          "contains control or invisible format characters (in a key or a value); a managed settings document must not be able to print escape sequences",
        );
      } else if (!isKey && hasEnvVarRef(raw)) {
        addIssue(path, "${VAR} references are not expanded in managed settings; use a literal value (a managed settings document must not read the user's environment)");
      }
    }
  }).pipe(z.union([httpServerSchema(), sseServerSchema()]) as never) as z.ZodTypeAny;

/** `vze`：managedMcpServers 白名单校验 */
export function validateManagedMcpServers(
  value: unknown,
  reportError: (key: string, message: string) => void,
): Record<string, unknown> | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    reportError("", MANAGED_MCP_ERROR);
    return undefined;
  }
  const validated = Object.create(null);
  for (const [name, serverValue] of Object.entries(value)) {
    if (!isValidMcpServerName(name)) {
      reportError("<invalid name>", MCP_SERVER_NAME_ERROR);
      continue;
    }
    const parsed = managedMcpServerSchema().safeParse(serverValue);
    if (parsed.success) {
      validated[name] = parsed.data;
      continue;
    }
    const firstIssue = (parsed.error as { issues: Array<{ path: (string | number)[]; message: string }> }).issues[0];
    reportError(name, firstIssue ? [firstIssue.path.join("."), firstIssue.message].filter(Boolean).join(": ") : "failed validation");
  }
  return validated;
}

// ---------------------------------------------------------------------------
// API provider 白名单（原始 oZ/oGn/iGn/wze/sGn）
// ---------------------------------------------------------------------------

export const API_PROVIDERS = ["anthropic", "customEndpoint", "bedrock", "vertex", "foundry", "anthropicAws", "mantle", "gateway"]; // oZ
const DYNAMIC_PROVIDER_RE = /^anthropic[A-Z][A-Za-z0-9]*$/; // oGn
const KNOWN_PROVIDERS = new Set(API_PROVIDERS); // iGn

/** `wze`：是否为已知 provider */
export function isKnownProvider(provider: unknown): boolean {
  return typeof provider === "string" && KNOWN_PROVIDERS.has(provider);
}

/** `sGn`：是否为合法 provider（已知或 anthropic<Custom> 动态形式） */
export function isProviderName(provider: unknown): boolean {
  return isKnownProvider(provider) || (typeof provider === "string" && DYNAMIC_PROVIDER_RE.test(provider));
}
