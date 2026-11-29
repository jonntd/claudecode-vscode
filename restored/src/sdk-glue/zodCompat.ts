/**
 * zod3/zod4 双版本兼容胶水（SDK 侧）。
 *
 * 来源：vendor/bundle.pretty.js 87723-87826
 *   - [87723-87726]  FLe（zod4 object 工厂，new jPn(ZodMiniObject)）
 *   - [87727-87729]  Uu（isZod4：!!e._zod）
 *   - [87730-87739]  $S（objectForMixedVersions：全 z4 → FLe / 全 z3 → BPn / 混用 → throw）
 *   - [87740-87742]  ZA（safeParse 分发）
 *   - [87743-87745]  Iq（safeParseAsync 分发）
 *   - [87746-87758]  $T（shape 提取：_zod.def.shape / .shape / 函数形 shape 兜底）
 *   - [87759-87777]  US（归一为 object schema：裸 shape → $S；z4 object / 带 .shape 者原样）
 *   - [87778-87792]  Dq（safeParse 结果/错误对象 → 可读 message）
 *   - [87793-87795]  zPn（description 透传）
 *   - [87796-87803]  GPn（optional 判别：z4 def.type / v3 isOptional() / v3 _def.typeName）
 *   - [87804-87826]  $2e（字面量缺省值提取：def.value / def.values[0] / .value）
 *
 * 原始压缩符号 → 新命名对照表：
 *   FLe → createZod4Object
 *   Uu  → isZod4
 *   $S  → objectForMixedVersions
 *   ZA  → safeParseCompat
 *   Iq  → safeParseAsyncCompat
 *   $T  → getSchemaShape
 *   US  → normalizeObjectSchema
 *   Dq  → extractSchemaErrorMessage
 *   zPn → getSchemaDescription
 *   GPn → isSchemaOptional
 *   $2e → getLiteralValue
 *
 * 跨段借用的符号（未在本区间，等价注入）：
 *   jPn → ZodMiniObject（@87720，vendor zod 子树）。bundle 用 `new jPn({type:"object",shape,...rt(t)})`；
 *         本文件经 vendor/zod（z 命名空间）的经典工厂 z.object 构造 —— Q（@82814）内部即
 *         `new ZodObject({type:"object", shape: e ?? {}, ...rt(t)})`，两类的 _zod/def.shape/
 *         safeParse 面对本文件全部消费方（ZA/Y8/$T/US）无观测差异。
 *   BPn → To.create（@87647，zod v3 子树 ZodObject.create）；经 vendor/zodV3 的 z.object 等价构造。
 *   rt  → zod 内部参数归一（@78499-78509）：由 z.object 工厂内部完成（Q @82814 即
 *         `{type:"object", shape: e ?? {}, ...rt(t)}`），本文件不再单独重实现。
 *   D$e/N$e → zod4 内部 safeParse/safeParseAsync（b1(h1)/S1(h1)，@79007/@79027）；
 *         本文件经 vendor/zod 顶层 z.safeParse / z.safeParseAsync(schema, data) 等价调用
 *         （ZodMiniType.safeParse @87686-87689 即转调 D$e/N$e，语义一致）。
 */

import zod4 from "../vendor/zod";
import zodV3ns from "../vendor/zodV3";

/** zod 版本三元组（_zod.version / 混版本诊断用）。 */
export interface ZodVersionTag {
  major: number;
  minor: number;
  patch: number;
}

/** safeParse / safeParseAsync 的判别结果（z3/z4 公共形状）。 */
export interface ZodSafeParseResult<Out = unknown> {
  success: boolean;
  data?: Out;
  error?: { message?: string; issues?: unknown[] } & Record<string, unknown>;
}

/**
 * z3/z4 schema 的鸭子类型视图（本胶水只触碰下列面）。
 * `_zod` 覆盖 z4 内部 def 的 lazy/optional/nullable/catch/readonly/pipe/union 递归字段，
 * 供 createSdkMcpServer.ts 的 Yg/BN 遍历复用。
 */
export interface ZodDuckSchema {
  _zod?: {
    def?: {
      type?: string;
      shape?: unknown;
      value?: unknown;
      values?: unknown[];
      innerType?: unknown;
      in?: unknown;
      out?: unknown;
      options?: unknown[];
    };
    version?: ZodVersionTag;
    optin?: string;
    optout?: string;
  };
  _def?: { typeName?: string; value?: unknown; values?: unknown[] };
  shape?: unknown;
  description?: unknown;
  value?: unknown;
  parse?: (data: unknown) => unknown;
  safeParse?: (data: unknown) => ZodSafeParseResult;
  safeParseAsync?: (data: unknown) => Promise<ZodSafeParseResult>;
  isOptional?: () => boolean;
  clone?: () => ZodDuckSchema;
}

/** 仅要求 safeParse/safeParseAsync 可调用的窄视图（ZA/Iq 调用点断言）。 */
export interface ZodParseable {
  safeParse(data: unknown): ZodSafeParseResult;
}
export interface ZodParseableAsync {
  safeParseAsync(data: unknown): Promise<ZodSafeParseResult>;
}

/** zod4 z.object 的 params 参数面（rt 归一前的原始形态；归一由工厂内部完成）。 */
export type ZodObjectParams = string | Record<string, unknown>;

/**
 * FLe（@87723-87726）：以 zod4 构造 object schema。
 * 原 bundle：`new jPn({ type: "object", shape: e ?? {}, ...rt(t) })`（jPn = ZodMiniObject @87720）。
 * 经 vendor/zod 经典工厂 z.object 等价构造（见文件头说明），rt 归一由工厂内部完成。
 */
export function createZod4Object(shape?: Record<string, unknown>, params?: ZodObjectParams): ZodDuckSchema {
  const objectFactory = zod4.object as unknown as (
    shape: Record<string, unknown>,
    params?: ZodObjectParams,
  ) => unknown;
  return objectFactory(shape ?? {}, params) as ZodDuckSchema;
}

/** Uu（@87727-87729）：zod4 判别 —— 仅看 `_zod` 内部槽位。 */
export function isZod4(schema: unknown): boolean {
  return !!(schema as ZodDuckSchema)._zod;
}

/**
 * $S（@87730-87739）：把裸 shape 归一为单版本 object schema。
 * 全 z4 → zod4 object；全非 z4（z3）→ zod3 object；混用 → throw。
 */
export function objectForMixedVersions(shape: Record<string, unknown>): ZodDuckSchema {
  const values = Object.values(shape);
  if (values.length === 0) return createZod4Object({});
  const allZod4 = values.every(isZod4);
  const allZod3 = values.every((value) => !isZod4(value));
  if (allZod4) return createZod4Object(shape);
  if (allZod3) {
    // BPn（@87647）= To.create：zod v3 ZodObject.create(shape)
    const objectFactoryV3 = zodV3ns.object as unknown as (shape: Record<string, unknown>) => unknown;
    return objectFactoryV3(shape) as ZodDuckSchema;
  }
  throw Error("Mixed Zod versions detected in object shape.");
}

/**
 * ZA（@87740-87742）：safeParse 分发。
 * z4 → D$e（经 vendor/zod 顶层 safeParse）；z3 → 实例 safeParse。
 */
export function safeParseCompat(schema: unknown, data: unknown): ZodSafeParseResult {
  if (isZod4(schema)) {
    const zod4SafeParse = zod4.safeParse as unknown as (schema: unknown, data: unknown) => ZodSafeParseResult;
    return zod4SafeParse(schema, data);
  }
  return (schema as ZodParseable).safeParse(data);
}

/**
 * Iq（@87743-87745）：safeParseAsync 分发。
 * z4 → N$e（经 vendor/zod 顶层 safeParseAsync）；z3 → 实例 safeParseAsync。
 */
export async function safeParseAsyncCompat(schema: unknown, data: unknown): Promise<ZodSafeParseResult> {
  if (isZod4(schema)) {
    const zod4SafeParseAsync = zod4.safeParseAsync as unknown as (
      schema: unknown,
      data: unknown,
    ) => Promise<ZodSafeParseResult>;
    return await zod4SafeParseAsync(schema, data);
  }
  return await (schema as ZodParseableAsync).safeParseAsync(data);
}

/**
 * $T（@87746-87758）：提取 object shape。
 * z4 → `_zod.def.shape`；否则 `.shape`；函数形 shape 以调用结果兜底（抛错吞掉 → undefined）。
 */
export function getSchemaShape(schema: unknown): unknown {
  if (!schema) return;
  let shape: unknown;
  if (isZod4(schema)) shape = (schema as ZodDuckSchema)._zod?.def?.shape;
  else shape = (schema as ZodDuckSchema).shape;
  if (!shape) return;
  if (typeof shape === "function") {
    try {
      return (shape as () => unknown)();
    } catch {
      return;
    }
  }
  return shape;
}

/**
 * US（@87759-87777）：把输入归一为 object schema（供 JSON Schema 转换消费）。
 * 1) 空 → undefined；
 * 2) 无 _def/_zod 且值全像 schema 的裸 shape → $S 包一层；
 * 3) z4 且 def.type === "object" 或 def.shape 存在 → 原样；
 * 4) 非 z4 但带 .shape（z3 object）→ 原样；
 * 5) 其余 → undefined。
 */
export function normalizeObjectSchema(schema: unknown): ZodDuckSchema | undefined {
  if (!schema) return;
  if (typeof schema === "object") {
    const asDef = schema as ZodDuckSchema;
    const asZod = schema as ZodDuckSchema;
    if (!asDef._def && !asZod._zod) {
      const values = Object.values(schema as Record<string, unknown>);
      if (
        values.length > 0 &&
        values.every(
          (value) =>
            typeof value === "object" &&
            value !== null &&
            ((value as ZodDuckSchema)._def !== void 0 ||
              (value as ZodDuckSchema)._zod !== void 0 ||
              typeof (value as ZodDuckSchema).parse === "function"),
        )
      ) {
        return objectForMixedVersions(schema as Record<string, unknown>);
      }
    }
  }
  if (isZod4(schema)) {
    const def = (schema as ZodDuckSchema)._zod?.def;
    if (def && (def.type === "object" || def.shape !== void 0)) return schema as ZodDuckSchema;
  } else if ((schema as ZodDuckSchema).shape !== void 0) {
    return schema as ZodDuckSchema;
  }
  return;
}

/**
 * Dq（@87778-87792）：错误对象 → 可读字符串。
 * 优先 `message`；其次首个 `issues[0].message`；再 JSON.stringify；兜底 String()。
 */
export function extractSchemaErrorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if ("message" in record && typeof record.message === "string") return record.message;
    if ("issues" in record && Array.isArray(record.issues) && record.issues.length > 0) {
      const first = record.issues[0];
      if (first && typeof first === "object" && "message" in first) return String((first as Record<string, unknown>).message);
    }
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
}

/** zPn（@87793-87795）：description 透传。 */
export function getSchemaDescription(schema: unknown): unknown {
  return (schema as ZodDuckSchema).description;
}

/**
 * GPn（@87796-87803）：optional 判别。
 * z4 → def.type === "optional"；否则 v3 `isOptional()`（可调用时）；兜底 v3 `_def.typeName === "ZodOptional"`。
 */
export function isSchemaOptional(schema: unknown): boolean {
  if (isZod4(schema)) return (schema as ZodDuckSchema)._zod?.def?.type === "optional";
  const duck = schema as ZodDuckSchema;
  if (typeof (schema as ZodDuckSchema).isOptional === "function") return duck.isOptional!();
  return duck._def?.typeName === "ZodOptional";
}

/**
 * $2e（@87804-87826）：字面量缺省值提取。
 * 顺序：z4 def.value → z4 def.values[0] → z3 _def.value → z3 _def.values[0] → 顶层 .value → undefined。
 */
export function getLiteralValue(schema: unknown): unknown {
  if (isZod4(schema)) {
    const def = (schema as ZodDuckSchema)._zod?.def;
    if (def) {
      if (def.value !== void 0) return def.value;
      if (Array.isArray(def.values) && def.values.length > 0) return def.values[0];
    }
  }
  const v3Def = (schema as ZodDuckSchema)._def;
  if (v3Def) {
    if (v3Def.value !== void 0) return v3Def.value;
    if (Array.isArray(v3Def.values) && v3Def.values.length > 0) return v3Def.values[0];
  }
  const direct = (schema as ZodDuckSchema).value;
  if (direct !== void 0) return direct;
  return;
}
