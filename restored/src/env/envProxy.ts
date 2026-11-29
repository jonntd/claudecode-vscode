/**
 * 中央 env 代理（ln）：把 8 张 env 声明表合并成一张 schema 表，经 Proxy 对 process.env
 * 做「读取时动态 parse + 按原始串变化缓存」；另含消息通道表、udsInbox 形状与两个空表代理。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 21133-21134   wK 导出表（CLAUDE_CODE_MESSAGING_*）。
 *   - 21136-21139   Uye 模块：wK 的 schema 赋值。
 *   - 21140-21148   Fye 导出表 + $ye 模块：udsInboxShape = { ...wK }。
 *   - 21150-21159   vUt：按原始串变化 memo 化的 env 解析 getter。
 *   - 21161-21163   kP：表键存在性检查。
 *   - 21165-21206   zC：中央 env 代理构造器（get/set/has 陷阱 + 基准对象自有属性重绑 + set/unset 方法）。
 *   - 21208-21226   iu 模块：合并 8 张表（JW/vK/bK/gK/SK/_K/QW/yK）→ SUt；ln = zC(SUt, jC)；
 *                   wUt/XLr（空表裸代理）；CUt/JLr（udsInbox 代理）。
 *   - 21227-21229   al 模块：iu 的再导出包装（还原为 import 副作用，无独立代码）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   wK  → MESSAGING_ENV_VARS            Uye → 并入 MESSAGING_ENV_VARS
 *   Fye/$ye → udsInboxShape             yUt → udsInboxShape
 *   vUt → memoizedEnvGetter             kP  → isTableKey
 *   zC  → createEnvProxy                SUt → mergedEnvTables（内部）
 *   EUt → envProxyRegistry              ln  → envProxy
 *   wUt → emptyEnvTable（内部）          XLr → rawEnvProxy
 *   CUt → udsInboxShape（复用）          JLr → udsInboxEnvProxy
 *
 * 注入点（其他未完成批次，见下方标注）：JW、QW（认证/凭据 env 表，bundle 16349-16770）、
 * jC（宿主环境基准对象，bundle 17666-17690）。
 */

import { type EnvParsedValue, type EnvSchema, formatEnvValue, str } from "./featureFlagsCore";
import { FEATURE_FLAGS, GENERAL_ENV_VARS } from "./featureFlagsCore";
import { API_ENV_VARS, MODEL_ENV_VARS, RUNTIME_ENV_VARS } from "./featureFlagsModels";
import { PROVIDER_ENV_VARS } from "./providerEnvVars";

/* ------------------------------------------------------------------ */
/* wK × Uye（bundle 21133-21139）：消息通道 env 表                      */
/* ------------------------------------------------------------------ */

/** wK → MESSAGING_ENV_VARS：UDS 消息通道 env 声明表（2 条）。 */
export const MESSAGING_ENV_VARS: Record<string, EnvSchema> = {
  CLAUDE_CODE_MESSAGING_SOCKET: str(),
  CLAUDE_CODE_MESSAGING_TOKEN: str(),
};

/* ------------------------------------------------------------------ */
/* Fye/$ye（bundle 21140-21148）：udsInbox 形状                        */
/* ------------------------------------------------------------------ */

/** Fye/$ye（yUt）→ udsInboxShape：消息通道表的浅拷贝（$ye：`yUt = { ...wK }`）。 */
export const udsInboxShape: Record<string, EnvSchema> = { ...MESSAGING_ENV_VARS };

/* ------------------------------------------------------------------ */
/* vUt/kP/zC（bundle 21150-21206）：中央代理构造                       */
/* ------------------------------------------------------------------ */

/**
 * vUt → memoizedEnvGetter：返回一个 getter，每次调用读 process.env[name]，
 * 仅当原始串相对上次（sentinel 初始为代理对象本身，保证首读必 parse）变化时才重新 parse 并缓存。
 */
function memoizedEnvGetter(
  name: string,
  schema: EnvSchema,
  sentinel: unknown,
): () => EnvParsedValue | undefined {
  let lastRaw = sentinel;
  let cached: EnvParsedValue | undefined;
  return () => {
    const raw = process.env[name];
    if (raw !== lastRaw) {
      cached = schema.parse(raw);
      lastRaw = raw;
    }
    return cached;
  };
}

/** kP → isTableKey：key 为字符串且是声明表的自有键。 */
function isTableKey(table: Record<string, EnvSchema>, key: string | symbol): key is string {
  return typeof key === "string" && Object.hasOwn(table, key);
}

/** 中央代理对外形状：env 名称动态读取（parse 后的值），另有 set/unset 两个自有方法。 */
export interface EnvProxy {
  set(name: string, value: unknown): void;
  unset(name: string): void;
  [envName: string]: unknown;
}

/**
 * zC → createEnvProxy：以 table（env 名称 → schema）为解析面、base（如 jC 宿主对象）为原型基底，
 * 构造中央 env 代理：
 *   - get：表内键 → memoizedEnvGetter（receiver 为最终对象时把 getter 安装为其自有属性做快路径）；
 *     其余键透传 Reflect.get。
 *   - set：表内键拒绝（返回 false，严格模式下赋值抛 TypeError）；其余键 Reflect.set。
 *   - has：表内键恒真；其余 Reflect.has。
 *   - base 的自有属性复制到代理与最终对象之间的原型层（表内键跳过；函数值属性重绑 this 到调用方）。
 *   - 最终对象登记进 WeakMap（EUt），并安装 set/unset（写/删 process.env，值经 U_e 格式化）。
 */
export function createEnvProxy(table: Record<string, EnvSchema>, base: object | null): EnvProxy {
  const proxyTarget: object = Object.create(base && Object.getPrototypeOf(base));
  let envProxyObject!: EnvProxy;
  const proxy = new Proxy(proxyTarget, {
    get: (target, key, receiver) => {
      if (!isTableKey(table, key)) return Reflect.get(target, key, receiver);
      const getter = memoizedEnvGetter(key, table[key], envProxyObject);
      if (receiver === envProxyObject) {
        Object.defineProperty(envProxyObject, key, { get: getter, configurable: true });
      }
      return getter();
    },
    set: (target, key, value, receiver) => !isTableKey(table, key) && Reflect.set(target, key, value, receiver),
    has: (_target, key) => isTableKey(table, key) || Reflect.has(proxyTarget, key),
  });
  const intermediate = Object.create(proxy) as object;
  const baseDescriptors: Record<string, PropertyDescriptor> =
    base === null ? {} : Object.getOwnPropertyDescriptors(base);
  for (const [key, descriptor] of Object.entries(baseDescriptors)) {
    if (isTableKey(table, key)) continue;
    Object.defineProperty(
      intermediate,
      key,
      typeof descriptor.value === "function"
        ? {
            ...descriptor,
            value: {
              [key](this: unknown, ...args: unknown[]): unknown {
                return Reflect.apply(Reflect.get(base as object, key), this, args);
              },
            }[key],
          }
        : descriptor,
    );
  }
  envProxyObject = Object.create(intermediate) as EnvProxy;
  envProxyRegistry.set(envProxyObject, table);
  Object.defineProperties(envProxyObject, {
    set: {
      value: (name: string, value: unknown) => {
        process.env[name] = formatEnvValue(value);
      },
    },
    unset: {
      value: (name: string) => {
        delete process.env[name];
      },
    },
  });
  return envProxyObject;
}

/* ------------------------------------------------------------------ */
/* iu 模块（bundle 21208-21226）：合并表 + 中央代理实例                */
/* ------------------------------------------------------------------ */

/** env 声明表（env 名称 → schema）。 */
export type EnvTable = Record<string, EnvSchema>;

// [注入点] JW / QW：认证与凭据 env 声明表（bundle 16349-16770 前后，认证批次所有物）。
// TODO(接线): 批次完成后删除占位并改为 `import { JW, QW } from "<认证批次文件>"`。
// 占位为空表——除认证类 env（ANTHROPIC_API_KEY/ANTHROPIC_AUTH_TOKEN/CLAUDE_CODE_OAUTH_* 等）外行为不变。
const JW: EnvTable = {};
const QW: EnvTable = {};

// [注入点] jC：宿主环境基准对象（bundle 17666-17690，宿主信息批次所有物：
// probeInternalNetworkAccess/isCI/platform/arch/terminal/isSSH/getPackageManagers/getRuntimes/
// isRunningWithBun/isWslEnvironment/isNpmFromWindowsPath/isConductor/detectDeploymentEnvironment）。
// TODO(接线): 批次完成后替换为对应 import。占位为空对象——代理的原型基底退化为 Object.prototype。
const jC: object = {};

// SUt：8 张 env 声明表按原始展开顺序合并（bundle 21220）。
const mergedEnvTables: EnvTable = {
  ...JW,
  ...PROVIDER_ENV_VARS, // vK
  ...MODEL_ENV_VARS, // bK
  ...FEATURE_FLAGS, // gK
  ...API_ENV_VARS, // SK
  ...GENERAL_ENV_VARS, // _K
  ...QW,
  ...RUNTIME_ENV_VARS, // yK
};

// EUt：代理对象 → 声明表 的登记 WeakMap（bundle 21220）。
const envProxyRegistry = new WeakMap<object, EnvTable>();
void envProxyRegistry;

// ln：中央 env 代理（bundle 21221）。
export const envProxy: EnvProxy = createEnvProxy(mergedEnvTables, jC);

// wUt/XLr：空表 + 无 schema 的裸代理（bundle 21221；base 为 null，无原型链属性）。
const emptyEnvTable: EnvTable = {};
export const rawEnvProxy: EnvProxy = createEnvProxy(emptyEnvTable, null);

// CUt/JLr：udsInbox 形状代理（bundle 21221-21222；`($ye(), Mre(Fye)).udsInboxShape` 即上面的 udsInboxShape）。
export const udsInboxEnvProxy: EnvProxy = createEnvProxy(udsInboxShape, null);
