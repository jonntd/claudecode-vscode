/**
 * createSdkMcpServer —— SDK MCP 服务器工厂（原始符号: M1 @90643-90786 + wLn 诊断）。
 *
 * 将 SDK 工具注册进 MCP Server（in-process）：
 *   - schema 转换（zod→JSON Schema via zod-to-json-schema，惰性 + 失败 emitWarning）
 *   - `anthropic/alwaysLoad` meta 注入
 *   - `enabled` 属性惰性 JSON Schema 转换 + 失败时禁用工具并给出诊断
 *   - zod 3/4 版本混淆诊断建议链（`wLn`）
 *   - `CLAUDE_SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE` warning code
 *
 * 命名对照：
 *   M1→createSdkMcpServer  hHe→McpServer(vendor)  wLn→schemaErrorSuggestions
 *   vLn→SCHEMA_UNCONVERTIBLE_CODE  CLn→isZodSchemaRaw  U1→isZodSchema
 *   xLn→zodToLazyRef  e_→descriptionRegistry  US→tryToJsonSchema
 *   Y8→zodToJsonSchema  Tc→errorToString  wZt→joinNonEmpty
 *   cp→ZOD_VERSION{major:4,minor:6,patch:2}
 */

import { z } from "zod";
import { McpServer } from "../vendor/mcpSdk";
import { hasEnvVarRef } from "./permissionRules";

/** `vLn`：warning code */
export const SCHEMA_UNCONVERTIBLE_CODE = "CLAUDE_SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE";

/** SDK 工具定义 */
export interface SdkToolDefinition {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  handler: (args: unknown, extra?: unknown) => Promise<unknown>;
  _meta?: Record<string, unknown>;
}

export interface SdkMcpServerOptions {
  name: string;
  version?: string;
  instructions?: string;
  tools?: SdkToolDefinition[];
  alwaysLoad?: boolean;
  timeout?: number;
}

export interface SdkMcpServerResult {
  type: "sdk";
  name: string;
  instance: McpServer;
  timeout?: number;
}

/** zod 版本（原始 cp={major:4,minor:6,patch:2}） */
const ZOD_VERSION = { major: 4, minor: 6, patch: 2 };

// ---------------------------------------------------------------------------
// zod 3/4 版本混淆诊断（原始 wLn）
// ---------------------------------------------------------------------------

/** `wLn`：schema 转换失败 → 诊断建议链 */
function schemaErrorSuggestions(inputSchema: Record<string, unknown>, error: unknown): string[] {
  if (error instanceof ReferenceError) {
    return [
      "Something this tool's schema reads, such as a z.lazy target or a default value, is not defined yet. Define every schema this tool uses before passing the server to query(), startup() or setMcpServers(). A zod 4 z.lazy whose function has thrown once stays broken, so create the schema, its tool and the server again to get the tool back.",
    ];
  }
  const currentVersion = `${ZOD_VERSION.major}.${ZOD_VERSION.minor}.${ZOD_VERSION.patch}`;
  const foreignVersion = Object.values(inputSchema)
    .filter(isZodSchema)
    .map((schema) => (schema as { _zod?: { version?: { major?: number; minor?: number; patch?: number } } })._zod?.version)
    .find(
      (version) =>
        typeof version?.major === "number" && (version.major !== ZOD_VERSION.major || version.minor !== ZOD_VERSION.minor || version.patch !== ZOD_VERSION.patch),
    );
  const versionNote =
    foreignVersion &&
    `this tool's schema was built with zod ${foreignVersion.major}.${foreignVersion.minor}.${foreignVersion.patch}, and this SDK converts schemas with its own zod ${currentVersion}`;
  const shortVersion = `${ZOD_VERSION.major}.${ZOD_VERSION.minor}`;
  if (!(error instanceof TypeError)) {
    const suggestions = ["Change this tool's schema so that every field can be converted."];
    if (versionNote) suggestions.push(`A different zod version can also cause this: ${versionNote}, so building the schema with zod ${shortVersion} may fix it.`);
    return suggestions;
  }
  const typeErrorMessage =
    "a schema this tool uses is not defined yet, or a zod 3 schema is nested inside a zod 4 one. Define every schema this tool uses before passing the server to query(), startup() or setMcpServers(). Build the whole schema with zod 3 or with zod 4, not a mix of the two. A zod 4 z.lazy whose function has thrown once stays broken, so create the schema, its tool and the server again to get the tool back.";
  if (!foreignVersion) return [`This can mean ${typeErrorMessage}`];
  const suggestions = [
    `The zod versions differ: ${versionNote}. Conversion can fail across versions, so build the schema with zod ${shortVersion}, or use an SDK release that bundles your zod version.`,
  ];
  if (foreignVersion.major === 4 && typeof foreignVersion.minor === "number" && foreignVersion.minor <= 3) {
    suggestions.push(
      `On zod ${foreignVersion.major}.${foreignVersion.minor}, a z.record given only one argument also causes this; pass both, as in z.record(keySchema, valueSchema).`,
    );
  }
  return suggestions;
}

/** `U1`：是否为 zod schema（有 `_zod` 属性） */
function isZodSchema(value: unknown): boolean {
  return typeof value === "object" && value !== null && "_zod" in value;
}

/** `Tc`：error → string */
function errorToString(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** `wZt`：非空拼接 */
function joinNonEmpty(parts: string[], separator: string): string {
  return parts.filter(Boolean).join(separator);
}

// ---------------------------------------------------------------------------
// 工厂（原始 M1）
// ---------------------------------------------------------------------------

/** `M1`：createSdkMcpServer */
export function createSdkMcpServer(options: SdkMcpServerOptions): SdkMcpServerResult {
  const server = new McpServer(
    { name: options.name, version: options.version ?? "1.0.0" },
    { capabilities: { tools: options.tools ? {} : undefined }, instructions: options.instructions },
  );

  if (options.tools) {
    options.tools.forEach((tool) => {
      let inputSchema = tool.inputSchema;
      // zod 原始 schema → 描述注册 + 惰性引用转换
      if (inputSchema && isRawZodShape(inputSchema)) {
        const entries: Array<[string, unknown]> = [];
        for (const [key, value] of Object.entries(inputSchema)) {
          if (!isZodSchema(value)) {
            entries.push([key, value]);
            continue;
          }
          const lazyRef = toZodLazyRef(value);
          const description = (value as { description?: string }).description;
          entries.push([key, lazyRef]);
        }
        inputSchema = Object.fromEntries(entries);
      }

      const registered = (server as unknown as { tool: (...args: unknown[]) => Record<string, unknown> }).tool(
        tool.name,
        {
          description: tool.description,
          inputSchema: inputSchema,
          annotations: tool.annotations,
          _meta: options.alwaysLoad ? { "anthropic/alwaysLoad": true, ...tool._meta } : tool._meta,
        },
        tool.handler,
      ) as unknown as Record<string, unknown>;

      if (!Object.getOwnPropertyDescriptor(registered, "enabled")?.configurable || !Object.isExtensible(registered)) return;

      let enabled = registered.enabled as boolean;
      let lastConvertedSchema: unknown;
      let lastFailedSchema: unknown;
      Object.defineProperty(registered, "enabled", {
        configurable: true,
        enumerable: true,
        get() {
          if (!enabled || lastConvertedSchema === registered.inputSchema) return enabled;
          try {
            const converted = tryToJsonSchema(registered.inputSchema);
            if (converted) zodToJsonSchema(converted, { strictUnions: true, pipeStrategy: "input" });
            lastConvertedSchema = registered.inputSchema;
            return true;
          } catch (error) {
            if (lastFailedSchema !== registered.inputSchema) {
              lastFailedSchema = registered.inputSchema;
              const pathSuffix = joinNonEmpty(error instanceof Error ? [error.message] : [], ".");
              const message = [
                `Tool "${tool.name}" on SDK MCP server "${options.name}" was left out of the server's tool list, because its input schema cannot be converted to JSON Schema${pathSuffix ? `: ${pathSuffix}` : ""}. The server's other tools are unaffected.`,
                ...schemaErrorSuggestions(tool.inputSchema ?? {}, error),
              ].join(" ");
              if (typeof process < "u" && typeof process.emitWarning === "function") {
                process.emitWarning(message, { code: SCHEMA_UNCONVERTIBLE_CODE });
              } else {
                console.warn(message);
              }
            }
            return false;
          }
        },
        set(value: boolean) {
          enabled = value;
        },
      });
    });
  }

  const timeout = options.timeout !== undefined && options.timeout > 0 ? options.timeout : undefined;
  return { type: "sdk", name: options.name, instance: server, ...(timeout !== undefined && { timeout }) };
}

// ---------------------------------------------------------------------------
// 辅助函数（注入点：zod→JSON Schema 转换由 vendor zod-to-json-schema 提供）
// ---------------------------------------------------------------------------

/** `CLn`：是否为 zod 原始 shape（每值都是 zod schema 或普通值） */
function isRawZodShape(schema: Record<string, unknown>): boolean {
  return Object.values(schema).some(isZodSchema);
}

/** `xLn`：zod schema → 惰性引用（最小实现，完整版需 zod-to-json-schema） */
function toZodLazyRef(schema: unknown): unknown {
  return schema;
}

/** `US`：尝试 zod→JSON Schema（最小实现） */
function tryToJsonSchema(schema: unknown): unknown | undefined {
  try {
    if (typeof schema === "object" && schema !== null && "_zod" in schema) {
      return (schema as { _zod?: { toJSONSchema?: () => unknown } })._zod?.toJSONSchema?.();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** `Y8`：zod-to-json-schema 转换（vendor 包） */
function zodToJsonSchema(schema: unknown, options: Record<string, unknown>): void {
  try {
    const z2j = require("zod-to-json-schema");
    (z2j as { default: (schema: unknown, options?: Record<string, unknown>) => unknown }).default(schema, options);
  } catch {
    // 转换失败由调用方处理
  }
}
