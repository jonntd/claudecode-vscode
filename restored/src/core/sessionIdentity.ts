/**
 * 远程 / 嵌套会话 ID 解析。
 *
 * 来源：vendor/bundle.pretty.js 995-1047（会话身份模块 `hoe`；
 * 依赖 `tR` = node:crypto require（835-838）、`hy` = uuid 校验（1041-1047）、
 * 以及环境布尔帮手 `xt`（844-850，原属工具模块 `coe`/`ji`，此处内联副本））。
 *
 * 原始压缩符号 → 新命名对照表：
 *   vd   → crypto（require("crypto")）
 *   xt   → isTruthyEnv（内联副本，跨批依赖）
 *   f2   → uuidV5FromName
 *   dw   → validateUuid
 *   jnt  → UUID_PATTERN
 *   znt  → REMOTE_SESSION_NAMESPACE
 *   foe  → resolveRemoteSessionId
 *   Gnt  → isNestedChildSession
 *   moe  → resolveSessionIdentity
 */

import * as crypto from "node:crypto";

/**
 * xt → isTruthyEnv：环境变量布尔解析（"1"/"true"/"yes"/"on" 视为真，大小写不敏感）。
 * TODO(接线): 与 src/env/subprocessEnv.ts 的 isTruthyEnv 为同一 bundle 符号（844-850），
 * 后续统一接线时合并。
 */
function isTruthyEnv(value: string | boolean | undefined): boolean {
  if (!value) return false;
  if (typeof value === "boolean") return value;
  const normalized = String(value).toLowerCase().trim();
  return ["1", "true", "yes", "on"].includes(normalized);
}

/**
 * znt → REMOTE_SESSION_NAMESPACE：uuidv5 命名空间（与原 bundle 逐字一致）。
 */
const REMOTE_SESSION_NAMESPACE = "3ab19d7e-9f35-45c2-926e-75e271cc60b3";

/**
 * f2 → uuidV5FromName：sha1 版 UUIDv5 派生（namespace 字节在前，name 字节在后）。
 * 手工设置 version=5（0x50）与 RFC4122 variant 位（0x80）。
 */
export function uuidV5FromName(name: string, namespace: string): string {
  const namespaceBytes = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const digest = crypto
    .createHash("sha1")
    .update(namespaceBytes)
    .update(Buffer.from(name, "utf8"))
    .digest();
  digest[6] = (digest[6] & 15) | 80;
  digest[8] = (digest[8] & 63) | 128;
  const hex = digest.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** jnt → UUID_PATTERN：uuid 校验正则（不区分大小写）。 */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** dw → validateUuid：字符串且匹配 uuid 形状则原样返回，否则 null。 */
export function validateUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return UUID_PATTERN.test(value) ? value : null;
}

/**
 * foe → resolveRemoteSessionId：读取 CLAUDE_CODE_REMOTE_SESSION_ID，
 * trim 后非空则派生为确定性 uuidv5，否则 null。
 */
function resolveRemoteSessionId(): string | null {
  const raw = process.env.CLAUDE_CODE_REMOTE_SESSION_ID?.trim();
  return raw ? uuidV5FromName(raw, REMOTE_SESSION_NAMESPACE) : null;
}

/**
 * Gnt → isNestedChildSession：判定“嵌套子会话”：
 * 1) CLAUDE_CODE_CHILD_SESSION 为真值且远程会话 ID 可派生；
 * 2) "--" 分隔符之前的 argv 中没有有效的 --sdk-url（`--sdk-url x` 或 `--sdk-url=x`）；
 * 3) argv[2]/argv[3] 不是 "mcp serve"。
 */
function isNestedChildSession(): boolean {
  if (!isTruthyEnv(process.env.CLAUDE_CODE_CHILD_SESSION) || resolveRemoteSessionId() === null)
    return false;
  const args = process.argv ?? [];
  const separatorIndex = args.indexOf("--");
  return (
    !args
      .slice(0, separatorIndex === -1 ? void 0 : separatorIndex)
      .some((arg, index) =>
        arg === "--sdk-url" ? Boolean(args[index + 1]) : arg.startsWith("--sdk-url=") && arg !== "--sdk-url=",
      ) &&
    !(args[2] === "mcp" && args[3] === "serve")
  );
}

/**
 * moe → resolveSessionIdentity：嵌套子会话且未设置
 * CLAUDE_CODE_DISABLE_NESTED_SESSION_ID 时不派生身份（返回 null），
 * 其余返回远程会话 ID 的 uuidv5。
 */
export function resolveSessionIdentity(): string | null {
  return isNestedChildSession() && !isTruthyEnv(process.env.CLAUDE_CODE_DISABLE_NESTED_SESSION_ID)
    ? null
    : resolveRemoteSessionId();
}
