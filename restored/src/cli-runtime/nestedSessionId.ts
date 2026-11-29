/**
 * 内嵌 CLI bundle —— 嵌套/远程会话 ID（sha1 派生确定性 UUID、远程会话读取、
 * 子会话判定、可见性解析、模块级闩锁）。
 *
 * 来源：vendor/bundle.pretty.js 66936-66972（其内的 _7t@66933-66935 与 mo@66969-66981
 * 按任务归属还原于 ./runtimeBasics.ts）。
 * 前置区间 60189-65619 为内嵌 CLI bundle 的 ajv vendor，跳过（由 src/vendor/ajv.ts 批次负责）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   E1e（@66936）→ SESSION_ID_LABEL_CHAR_CLASS（ID 标签字符类片段 "[\\w-]{1,63}"）
 *   tQr（@66937）→ SESSION_ID_LABEL_PATTERN（^E1e$；bundle 内无其他消费点，照录）
 *   nQr（@66938）→ AGENT_SESSION_ID_PATTERN（^a(?:E1e-)?[0-9a-f]{16}$；bundle 内无其他消费点，照录）
 *   y7t（@66939-66945）→ deriveDeterministicSessionUuid（sha1(命名空间字节 ‖ 名称) → RFC 4122
 *       命名空间 UUID；version 位经 `| 80`（0x50）置 5、variant 位经 `| 128`（0x80）置 10xx。
 *       注：任务描述称 "version 8"，源码字节级语义实为 version 5，按源码忠实还原）
 *   b7t（@66946）→ REMOTE_SESSION_NAMESPACE_UUID（派生命名空间常量）
 *   v1e（@66947-66950）→ getRemoteSessionUuid（读 CLAUDE_CODE_REMOTE_SESSION_ID → 派生 UUID | null）
 *   S7t（@66951-66961）→ isNestedCliChildSession（子会话判定：CHILD_SESSION 真值 && 有远程会话 ID
 *       && argv 无 --sdk-url 且非 `mcp serve`）
 *   E7t（@66962-66964）→ resolveVisibleRemoteSessionUuid（嵌套子会话且未禁用时隐藏 → null）
 *   v7t（@66965）→ nestedSessionGate（模块级闩锁变量）
 *   _i（@66966-66968）→ isNestedSessionGateEnabled（v7t === true 判定；bundle 内无任何赋值点，
 *       本构建恒为 false——疑似构建期裁剪的开关，照录）
 *
 * 依赖：er（→ isTruthyCliEnv，runtimeBasics.ts）、a_=require("crypto")（→ node:crypto）。
 */

import * as crypto from "node:crypto";
import { isTruthyCliEnv } from "./runtimeBasics";

// ============================================================================
// E1e / tQr / nQr（@66936-66938）：ID 形态正则
// ============================================================================

/** E1e（@66936）：ID 标签字符类片段（1-63 个 \w 或 -）。 */
const SESSION_ID_LABEL_CHAR_CLASS = "[\\w-]{1,63}";

/** tQr（@66937）：`^${E1e}$`（bundle 内无其他消费点，照录）。 */
const SESSION_ID_LABEL_PATTERN = new RegExp(`^${SESSION_ID_LABEL_CHAR_CLASS}$`);

/** nQr（@66938）：`^a(?:${E1e}-)?[0-9a-f]{16}$`（bundle 内无其他消费点，照录）。 */
const AGENT_SESSION_ID_PATTERN = new RegExp(`^a(?:${SESSION_ID_LABEL_CHAR_CLASS}-)?[0-9a-f]{16}$`);

// ============================================================================
// y7t / b7t / v1e（@66939-66950）：sha1 派生确定性 UUID（RFC 4122 version 5 位型）
// ============================================================================

/**
 * y7t（@66939-66945）：由 (名称, 命名空间 UUID) 派生确定性 UUID。
 * 控制流：命名空间去连字符 → hex 解码；sha1(命名空间字节 ‖ 名称 UTF-8 字节)；
 * 置 version 位（r[6] & 15 | 80，十进制 80 = 0x50 → 高半字节 0b0101，version 5）与
 * variant 位（r[8] & 63 | 128，0x80 → 0b10xx，RFC 4122 变体）；取前 16 字节 hex
 * 按 8-4-4-4-12 拼接。即标准 UUIDv5（SHA-1 命名空间）构造。
 */
export function deriveDeterministicSessionUuid(name: string, namespaceUuid: string): string {
  const namespaceBytes = Buffer.from(namespaceUuid.replace(/-/g, ""), "hex");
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

/** b7t（@66946）：远程会话 ID 派生命名空间常量。 */
const REMOTE_SESSION_NAMESPACE_UUID = "3ab19d7e-9f35-45c2-926e-75e271cc60b3";

/**
 * v1e（@66947-66950）：读 CLAUDE_CODE_REMOTE_SESSION_ID（trim 后非空才有效），
 * 经 b7t 命名空间派生确定性 UUID；未设置 → null。
 */
export function getRemoteSessionUuid(): string | null {
  const raw = process.env.CLAUDE_CODE_REMOTE_SESSION_ID?.trim();
  return raw ? deriveDeterministicSessionUuid(raw, REMOTE_SESSION_NAMESPACE_UUID) : null;
}

// ============================================================================
// S7t / E7t（@66951-66964）：子会话判定与可见性解析
// ============================================================================

/**
 * S7t（@66951-66961）：子会话判定。
 * 前置：CLAUDE_CODE_CHILD_SESSION 经 er 为真，且 v1e() 非 null；
 * argv 检查（仅看 `--` 分隔符之前的参数）：
 *   - 不得出现 `--sdk-url`（且其后有值）或 `--sdk-url=<非空值>`（即 "--sdk-url=" 本身不算）；
 *   - 且 argv[2]/argv[3] 不得为 `mcp serve`。
 * 源：`!argv.slice(0, sep === -1 ? void 0 : sep).some(...)` 与 `!(argv[2]==="mcp" && argv[3]==="serve")`。
 */
export function isNestedCliChildSession(): boolean {
  if (!isTruthyCliEnv(process.env.CLAUDE_CODE_CHILD_SESSION) || getRemoteSessionUuid() === null) return false;
  const argv = process.argv ?? [];
  const separatorIndex = argv.indexOf("--");
  const beforeSeparator = argv.slice(0, separatorIndex === -1 ? undefined : separatorIndex);
  const hasSdkUrlArg = beforeSeparator.some((arg, index) =>
    arg === "--sdk-url" ? Boolean(argv[index + 1]) : arg.startsWith("--sdk-url=") && arg !== "--sdk-url=",
  );
  return !hasSdkUrlArg && !(argv[2] === "mcp" && argv[3] === "serve");
}

/**
 * E7t（@66962-66964）：嵌套子会话且未禁用（CLAUDE_CODE_DISABLE_NESTED_SESSION_ID 经 er 为假）时
 * 返回 null（隐藏真实 ID），否则返回远程会话派生 UUID。
 */
export function resolveVisibleRemoteSessionUuid(): string | null {
  return isNestedCliChildSession() && !isTruthyCliEnv(process.env.CLAUDE_CODE_DISABLE_NESTED_SESSION_ID)
    ? null
    : getRemoteSessionUuid();
}

// ============================================================================
// v7t / _i（@66965-66968）：模块级闩锁
// ============================================================================

/** v7t（@66965）：闩锁变量。bundle 内无任何赋值点（疑似构建期裁剪的开关），本构建恒为 false。 */
let nestedSessionGate: boolean | undefined;

/** _i（@66966-66968）：`v7t === !0` 判定；供后续批次（storage V5/设置层等消费点）导入。 */
export function isNestedSessionGateEnabled(): boolean {
  return nestedSessionGate === true;
}
