/**
 * createSdkMcpServer —— 把 SDK 侧工具注册进 MCP Server 的胶水层。
 *
 * 来源：vendor/bundle.pretty.js 90593-90786
 *   - [90593]        SLn（空 JSON Schema 常量）
 *   - [90594-90603]  gHe（isZodLikeValue：parse+safeParse 双方法判别）
 *   - [90604-90606]  _He（isSchemaLike：_def/_zod/gHe）
 *   - [90607-90612]  Z8（isRawShape：无 schema 痕迹、值全为 schema 的对象）
 *   - [90613-90618]  YLe（normalizeInputSchema：裸 shape → $S；非 schema → throw）
 *   - [90619-90627]  ELn（inputSchemaToParameters：[{name,description,required}]）
 *   - [90628-90634]  Vf（requireSchemaMethodLiteral：shape.method 字面量提取）
 *   - [90635-90637]  ZLe（completionResultFromValues：截断至 100）
 *   - [90638]        AA（空 completion 常量）
 *   - [90639-90641]  yHe（normalizePositiveIntegerTimeout）
 *   - [90642]        vLn（warning code = CLAUDE_SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE）
 *   - [90643-90710]  M1（createSdkMcpServer 主体）
 *   - [90711-90745]  wLn（schema 转换失败的 zod3/zod4 混用诊断文案）
 *   - [90746-90748]  U1（isZod4Schema："_zod" in e）
 *   - [90749-90751]  CLn（isRawShapeObject）
 *   - [90752-90762]  xLn（defaultedOptionalClone：defaulted optional 克隆并置 optin="defaulted"）
 *   - [90763-90766]  ALn（isZodPreV5：version.major===4 && minor<5）
 *   - [90767-90787]  Yg（containsLazy）/ BN（containsDefault，@90788-90808）
 *
 * 原始压缩符号 → 新命名对照表：
 *   SLn → EMPTY_JSON_SCHEMA
 *   gHe → isZodLikeValue
 *   _He → isSchemaLike
 *   Z8  → isRawShape
 *   YLe → normalizeInputSchema
 *   ELn → inputSchemaToParameters
 *   Vf  → requireSchemaMethodLiteral
 *   ZLe → completionResultFromValues
 *   AA  → EMPTY_COMPLETION_RESULT
 *   yHe → normalizePositiveIntegerTimeout
 *   vLn → SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE_WARNING_CODE
 *   M1  → createSdkMcpServer
 *   wLn → schemaConversionDiagnostics
 *   U1  → isZod4Schema
 *   CLn → isRawShapeObject
 *   xLn → defaultedOptionalClone
 *   ALn → isZodPreV5
 *   Yg  → containsLazy
 *   BN  → containsDefault
 *
 * 跨段借用的符号（未在本区间，等价注入）：
 *   hHe → McpServer（vendor MCP SDK 区间 89103-90592；经 ../vendor/mcpSdk 注入，
 *         registerTool/enabled 合同以本地 SdkMcpServerLike 接口约束）
 *   Y8  → convertToJsonSchema（@89087-89090，vendor zod-to-json-schema 区间的分发器；
 *         z4 → Skn ≡ zod4.toJSONSchema；z3 → aLn ≡ npm zod-to-json-schema，本地等价实现）
 *   lLn → normalizeJsonSchemaTarget（@89081-89086，target 名归一，本地等价实现）
 *   e_  → globalThis.__zod_globalRegistry（@81030，zod 全局 meta 注册表；
 *         vendor/zod 的 globalRegistry 即挂在该全局槽上）
 *   cp  → ZOD_VERSION = {major:4, minor:6, patch:2}（@79477，vendor zod 版本常量）
 *   wZt → trimSuffix（@72982-72984，首方通用帮手，本地重实现）
 *   Tc  → errorMessage（@69336-69338，首方通用帮手，本地重实现）
 *   $S/US/$T/zPn/GPn/$2e/Uu → ./zodCompat（@87723-87826）
 */

import { McpServer } from "../vendor/mcpSdk";
import zod4 from "../vendor/zod";
import zodToJsonSchemaDefault from "../vendor/zodToJsonSchema";
import {
  getLiteralValue,
  getSchemaDescription,
  getSchemaShape,
  isSchemaOptional,
  isZod4,
  normalizeObjectSchema,
  objectForMixedVersions,
  type ZodDuckSchema,
} from "./zodCompat";

// ============================================================================
// 常量与 completion 帮手（@90593, @90635-90641）
// ============================================================================

/** SLn（@90593）：空 object JSON Schema。 */
export const EMPTY_JSON_SCHEMA: Record<string, unknown> = { type: "object", properties: {} };

/** completion 结果形状（ZLe/AA 公共面）。 */
export interface ResourceCompletionResponse {
  completion: { values: string[]; total?: number; hasMore: boolean };
}

/** ZLe（@90635-90637）：completion 值列表（截断至前 100 条并标记 hasMore）。 */
export function completionResultFromValues(values: string[]): ResourceCompletionResponse {
  return { completion: { values: values.slice(0, 100), total: values.length, hasMore: values.length > 100 } };
}

/** AA（@90638）：空 completion 常量。 */
export const EMPTY_COMPLETION_RESULT: ResourceCompletionResponse = { completion: { values: [], hasMore: false } };

/** yHe（@90639-90641）：正整数超时归一（非正整数 → undefined）。 */
export function normalizePositiveIntegerTimeout(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : void 0;
}

/** vLn（@90642）：schema 不可转换时的 process.emitWarning code（逐字）。 */
export const SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE_WARNING_CODE = "CLAUDE_SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE";

// ============================================================================
// schema 判别帮手（@90594-90618, @90746-90751）
// ============================================================================

/** gHe（@90594-90603）：同时具备 parse + safeParse 方法的对象（z3/z4 公共行为面）。 */
export function isZodLikeValue(value: unknown): boolean {
  return (
    value !== null &&
    typeof value === "object" &&
    "parse" in value &&
    typeof (value as Record<string, unknown>).parse === "function" &&
    "safeParse" in value &&
    typeof (value as Record<string, unknown>).safeParse === "function"
  );
}

/** _He（@90604-90606）：schema 样对象（_def / _zod / gHe 任一）。 */
export function isSchemaLike(value: unknown): boolean {
  const record = value as Record<string, unknown>;
  return "_def" in record || "_zod" in record || isZodLikeValue(value);
}

/** Z8（@90607-90612）：裸 shape 对象判别（对象、无 schema 痕迹、值至少一个像 schema）。 */
export function isRawShape(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  if (isSchemaLike(value)) return false;
  if (Object.keys(value).length === 0) return true;
  return Object.values(value).some(isZodLikeValue);
}

/** U1（@90746-90748）：zod4 schema 判别（`"_zod" in e`，与 zodCompat.isZod4 的 `!!e._zod` 判别语义并存）。 */
export function isZod4Schema(value: unknown): boolean {
  return typeof value === "object" && value !== null && "_zod" in value;
}

/** CLn（@90749-90751）：裸 shape 对象判别（无 _zod/_def/parse 的普通对象）。 */
export function isRawShapeObject(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    !("_zod" in value) &&
    !("_def" in value) &&
    typeof (value as Record<string, unknown>).parse !== "function"
  );
}

/** YLe（@90613-90618）：inputSchema 归一（裸 shape → 混版本 object；非 schema → throw）。 */
export function normalizeInputSchema(inputSchema: unknown): unknown {
  if (!inputSchema) return;
  if (isRawShape(inputSchema)) return objectForMixedVersions(inputSchema as Record<string, unknown>);
  if (!isSchemaLike(inputSchema)) {
    throw Error("inputSchema must be a Zod schema or raw shape, received an unrecognized object");
  }
  return inputSchema;
}

// ============================================================================
// shape 元信息帮手（@90619-90634）
// ============================================================================

/** ELn（@90619-90627）：shape → [{name, description, required}]（required = 非 optional）。 */
export function inputSchemaToParameters(
  schema: unknown,
): Array<{ name: string; description: unknown; required: boolean }> {
  const shape = getSchemaShape(schema);
  if (!shape) return [];
  return Object.entries(shape as Record<string, unknown>).map(([name, fieldSchema]) => {
    const description = getSchemaDescription(fieldSchema);
    const optional = isSchemaOptional(fieldSchema);
    return { name, description, required: !optional };
  });
}

/** Vf（@90628-90634）：从 shape.method 字面量提取方法名（缺失/非字符串 → throw）。 */
export function requireSchemaMethodLiteral(schema: unknown): string {
  const shape = getSchemaShape(schema) as Record<string, unknown> | undefined;
  const method = shape?.method;
  if (!method) throw Error("Schema is missing a method literal");
  const literal = getLiteralValue(method);
  if (typeof literal === "string") return literal;
  throw Error("Schema method literal must be a string");
}

// ============================================================================
// JSON Schema 转换分发（Y8/lLn @89087/@89081 的本地等价实现）
// ============================================================================

export interface JsonSchemaConvertOptions {
  target?: string;
  strictUnions?: boolean;
  pipeStrategy?: "input" | "output";
}

/** lLn（@89081-89086，本地等价实现）：target 名归一（默认 draft-7）。 */
function normalizeJsonSchemaTarget(target: unknown): string {
  if (!target) return "draft-7";
  if (target === "jsonSchema7" || target === "draft-7") return "draft-7";
  if (target === "jsonSchema2019-09" || target === "draft-2020-12") return "draft-2020-12";
  return "draft-7";
}

/**
 * Y8（@89087-89090，本地等价实现）：schema → JSON Schema 分发。
 * z4 → Skn（@82158，zod4 内置转换 ≡ vendor/zod 的 toJSONSchema）；
 * z3 → aLn（@89033，zod-to-json-schema；SDK fork 附加 pipeStrategy 透传）。
 */
export function convertToJsonSchema(schema: unknown, options?: JsonSchemaConvertOptions): Record<string, unknown> {
  if (isZod4(schema)) {
    const convertZod4 = zod4.toJSONSchema as unknown as (
      schema: unknown,
      params: { target: string; io: "input" | "output" },
    ) => Record<string, unknown>;
    return convertZod4(schema, {
      target: normalizeJsonSchemaTarget(options?.target),
      io: options?.pipeStrategy ?? "input",
    });
  }
  const convertZod3 = zodToJsonSchemaDefault as unknown as (
    schema: unknown,
    options: Record<string, unknown>,
  ) => Record<string, unknown>;
  return convertZod3(schema, {
    strictUnions: options?.strictUnions ?? true,
    pipeStrategy: options?.pipeStrategy ?? "input",
  });
}

// ============================================================================
// zod4 内部遍历帮手（@90752-90808）
// ============================================================================

/** cp（@79477，vendor zod 版本常量）。 */
const ZOD_VERSION = { major: 4, minor: 6, patch: 2 } as const;

/** ALn（@90763-90766）：zod4 且 minor < 5（旧版 z.record 单参等行为差异分界）。 */
export function isZodPreV5(schema: ZodDuckSchema): boolean {
  const version = schema._zod?.version;
  return version?.major === 4 && version.minor < 5;
}

/**
 * Yg（@90767-90787）：schema 子树是否含 lazy。
 * strict=true 时 optional 不下钻（@90770 只对 strict=false 递归 innerType）。
 */
export function containsLazy(schema: unknown, strict: boolean, visited: Set<unknown> = new Set()): boolean {
  if (!isZod4Schema(schema) || visited.has(schema)) return false;
  visited.add(schema);
  const def = (schema as ZodDuckSchema)._zod!.def!;
  switch (def.type) {
    case "lazy":
      return true;
    case "optional":
      return !strict && containsLazy(def.innerType, strict, visited);
    case "nullable":
    case "catch":
    case "readonly":
      return containsLazy(def.innerType, strict, visited);
    case "pipe":
      return containsLazy(def.in, strict, visited) || containsLazy(def.out, strict, visited);
    case "union":
      return def.options?.some((option) => containsLazy(option, strict, visited)) ?? false;
    default:
      return false;
  }
}

/** BN（@90788-90808）：schema 子树是否含 default/prefault（经由 optional/nullable/catch/readonly/pipe/union 下钻）。 */
export function containsDefault(schema: unknown, visited: Set<unknown> = new Set()): boolean {
  if (!isZod4Schema(schema) || visited.has(schema)) return false;
  visited.add(schema);
  const def = (schema as ZodDuckSchema)._zod!.def!;
  switch (def.type) {
    case "default":
    case "prefault":
      return true;
    case "optional":
    case "nullable":
    case "catch":
    case "readonly":
      return containsDefault(def.innerType, visited);
    case "pipe":
      return containsDefault(def.in, visited);
    case "union":
      return def.options?.some((option) => containsDefault(option, visited)) ?? false;
    default:
      return false;
  }
}

/**
 * xLn（@90752-90762）：defaulted optional 克隆。
 * 旧 zod4（<4.5）要求子树无 lazy（strict 视角）；新 zod4 要求含 default 且无 lazy（非 strict 视角）。
 * 命中且 optin/optout 均为 "optional" 且可 clone → 克隆并把 optin 置为 "defaulted"。
 */
export function defaultedOptionalClone(schema: ZodDuckSchema): ZodDuckSchema {
  if (
    !(isZodPreV5(schema) ? !containsLazy(schema, true) : containsDefault(schema) && !containsLazy(schema, false)) ||
    schema._zod?.optin !== "optional" ||
    schema._zod?.optout !== "optional" ||
    typeof schema.clone !== "function"
  ) {
    return schema;
  }
  const cloned = schema.clone();
  cloned._zod!.optin = "defaulted";
  return cloned;
}

// ============================================================================
// e_（zod 全局 meta 注册表）注入面（@81030）
// ============================================================================

/** e_（@81030）：vendor/zod 的 globalRegistry（挂载于 globalThis.__zod_globalRegistry）。 */
const zodGlobalRegistry = zod4.globalRegistry as unknown as {
  has(schema: unknown): boolean;
  add(schema: unknown, meta: Record<string, unknown>): unknown;
};

// ============================================================================
// 转换失败诊断文案（wLn @90711-90745）—— 字符串逐字
// ============================================================================

/**
 * wLn（@90711-90745）：schema 转换失败时的补充诊断。
 * - ReferenceError → 未定义引用（z.lazy 目标/缺省值）；
 * - TypeError → 未定义 schema 或 zod3/zod4 嵌套混用；结合工具 shape 内实际版本给出对版建议。
 */
export function schemaConversionDiagnostics(inputSchema: unknown, error: unknown): string[] {
  if (error instanceof ReferenceError) {
    return [
      "Something this tool's schema reads, such as a z.lazy target or a default value, is not defined yet. Define every schema this tool uses before passing the server to query(), startup() or setMcpServers(). A zod 4 z.lazy whose function has thrown once stays broken, so create the schema, its tool and the server again to get the tool back.",
    ];
  }
  const sdkZodVersion = `${ZOD_VERSION.major}.${ZOD_VERSION.minor}.${ZOD_VERSION.patch}`;
  const mismatched = Object.values(inputSchema as Record<string, unknown>)
    .filter(isZod4Schema)
    .map((value) => (value as ZodDuckSchema)._zod?.version)
    .find(
      (version) =>
        typeof version?.major === "number" &&
        (version.major !== ZOD_VERSION.major || version.minor !== ZOD_VERSION.minor || version.patch !== ZOD_VERSION.patch),
    );
  const mismatchNote =
    mismatched &&
    `this tool's schema was built with zod ${mismatched.major}.${mismatched.minor}.${mismatched.patch}, and this SDK converts schemas with its own zod ${sdkZodVersion}`;
  const recommendedVersion = `${ZOD_VERSION.major}.${ZOD_VERSION.minor}`;
  if (!(error instanceof TypeError)) {
    const advice = ["Change this tool's schema so that every field can be converted."];
    if (mismatchNote) {
      advice.push(`A different zod version can also cause this: ${mismatchNote}, so building the schema with zod ${recommendedVersion} may fix it.`);
    }
    return advice;
  }
  const generalCause =
    "a schema this tool uses is not defined yet, or a zod 3 schema is nested inside a zod 4 one. Define every schema this tool uses before passing the server to query(), startup() or setMcpServers(). Build the whole schema with zod 3 or with zod 4, not a mix of the two. A zod 4 z.lazy whose function has thrown once stays broken, so create the schema, its tool and the server again to get the tool back.";
  if (!mismatched) return [`This can mean ${generalCause}`];
  const causes = [
    `The zod versions differ: ${mismatchNote}. Conversion can fail across versions, so build the schema with zod ${recommendedVersion}, or use an SDK release that bundles your zod version.`,
  ];
  const legacyRecordCase = mismatched.major === 4 && mismatched.minor <= 3;
  if (legacyRecordCase) {
    causes.push(
      `On zod ${mismatched.major}.${mismatched.minor}, a z.record given only one argument also causes this; pass both, as in z.record(keySchema, valueSchema).`,
    );
  }
  causes.push(`If ${legacyRecordCase ? "neither is the cause" : "the version difference is not the cause"}, it can mean ${generalCause}`);
  return causes;
}

// ============================================================================
// 跨段借用帮手（wZt/Tc @72982/@69336，本地重实现）
// ============================================================================

/** wZt（@72982-72984，本地重实现）：去掉一个后缀。 */
function trimSuffix(text: string, suffix: string): string {
  return text.endsWith(suffix) ? text.slice(0, text.length - suffix.length) : text;
}

/** Tc（@69336-69338，本地重实现）：Error → message，其余 String()。 */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ============================================================================
// SDK MCP Server 类型（注入面）
// ============================================================================

/** SDK MCP 工具 handler（原样透传给 McpServer.registerTool）。 */
export type SdkMcpToolHandler = (args: unknown, extra: unknown) => unknown;

/** SDK MCP 工具定义（M1 入参面）。 */
export interface SdkMcpToolDefinition {
  name: string;
  description?: string;
  /** zod schema（z3/z4）或裸 shape。 */
  inputSchema: unknown;
  annotations?: Record<string, unknown>;
  _meta?: Record<string, unknown>;
  handler: SdkMcpToolHandler;
}

/** M1 入参面。 */
export interface SdkMcpServerOptions {
  name: string;
  version?: string;
  instructions?: string;
  tools?: SdkMcpToolDefinition[];
  timeout?: number;
  /** 工具 meta 加注 "anthropic/alwaysLoad": true。 */
  alwaysLoad?: boolean;
}

/** registerTool 返回的工具句柄视图（enabled 会被 defineProperty 重写）。 */
export interface SdkMcpRegisteredTool {
  enabled: boolean;
  inputSchema?: unknown;
}

/**
 * MCP Server 注入面（本地接口注入）。
 * 默认实现为 ../vendor/mcpSdk 的 McpServer（hHe @90138）；仅约束本胶水触碰的
 * registerTool / connect / close 三个面。
 */
export interface SdkMcpServerLike {
  registerTool(
    name: string,
    config: {
      description?: string;
      inputSchema?: unknown;
      annotations?: Record<string, unknown>;
      _meta?: Record<string, unknown>;
    },
    handler: SdkMcpToolHandler,
  ): SdkMcpRegisteredTool;
  connect(transport: unknown): Promise<void>;
  close(): Promise<void>;
}

/** M1 返回句柄（{ type:"sdk", name, instance, timeout? }）。 */
export interface SdkMcpServerHandle {
  type: "sdk";
  name: string;
  instance: SdkMcpServerLike;
  timeout?: number;
}

// ============================================================================
// M1 主体（@90643-90710）
// ============================================================================

/**
 * M1（@90643-90710）：创建 SDK MCP Server 并注册工具。
 * - 裸 shape 内的 z4 schema：先 defaultedOptionalClone 克隆（description 记入 zod 全局注册表）；
 * - `alwaysLoad` → meta 前置 "anthropic/alwaysLoad": true；
 * - 注册后重写工具句柄的 `enabled` getter：首次读取时尝试把 inputSchema 转成 JSON Schema，
 *   成功 → 缓存命中（转换结果按 inputSchema 对象同一性缓存）返回 true；失败 → 按 schema
 *   对象同一性只告警一次（emitWarning code=CLAUDE_SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE）并返回 false。
 */
export function createSdkMcpServer(options: SdkMcpServerOptions): SdkMcpServerHandle {
  const server = new McpServer(
    { name: options.name, version: options.version ?? "1.0.0" },
    { capabilities: { tools: options.tools ? {} : void 0 }, instructions: options.instructions },
  ) as unknown as SdkMcpServerLike;
  if (options.tools) {
    options.tools.forEach((tool) => {
      let inputSchema: unknown = tool.inputSchema;
      if (isRawShapeObject(tool.inputSchema)) {
        const converted: Array<[string, unknown]> = [];
        for (const [key, value] of Object.entries(tool.inputSchema as Record<string, unknown>)) {
          if (!isZod4Schema(value)) {
            converted.push([key, value]);
            continue;
          }
          const cloned = defaultedOptionalClone(value as ZodDuckSchema);
          const description = (value as ZodDuckSchema).description;
          if (description && !zodGlobalRegistry.has(cloned)) zodGlobalRegistry.add(cloned, { description: description });
          converted.push([key, cloned]);
        }
        inputSchema = Object.fromEntries(converted);
      }
      const registered = server.registerTool(
        tool.name,
        {
          description: tool.description,
          inputSchema,
          annotations: tool.annotations,
          _meta: options.alwaysLoad ? { "anthropic/alwaysLoad": true, ...tool._meta } : tool._meta,
        },
        tool.handler,
      );
      if (!Object.getOwnPropertyDescriptor(registered, "enabled")?.configurable || !Object.isExtensible(registered)) return;
      let enabled = registered.enabled;
      let convertedSchema: unknown;
      let warnedSchema: unknown;
      Object.defineProperty(registered, "enabled", {
        configurable: true,
        enumerable: true,
        get() {
          if (!enabled || convertedSchema === registered.inputSchema) return enabled;
          try {
            const normalized = normalizeObjectSchema(registered.inputSchema);
            if (normalized) convertToJsonSchema(normalized, { strictUnions: true, pipeStrategy: "input" });
            convertedSchema = registered.inputSchema;
            return true;
          } catch (error) {
            if (warnedSchema !== registered.inputSchema) {
              warnedSchema = registered.inputSchema;
              const trimmedMessage = trimSuffix(errorMessage(error), ".");
              const warningText = [
                `Tool "${tool.name}" on SDK MCP server "${options.name}" was left out of the server's tool list, because its input schema cannot be converted to JSON Schema${trimmedMessage ? `: ${trimmedMessage}` : ""}. The server's other tools are unaffected.`,
                ...schemaConversionDiagnostics(tool.inputSchema, error),
              ].join(" ");
              if (typeof process < "u" && typeof process.emitWarning === "function") {
                process.emitWarning(warningText, { code: SDK_MCP_TOOL_SCHEMA_UNCONVERTIBLE_WARNING_CODE });
              } else {
                console.warn(warningText);
              }
            }
            return false;
          }
        },
        set(value) {
          enabled = value;
        },
      });
    });
  }
  const timeout = normalizePositiveIntegerTimeout(options.timeout);
  return { type: "sdk", name: options.name, instance: server, ...(timeout !== void 0 && { timeout }) };
}
