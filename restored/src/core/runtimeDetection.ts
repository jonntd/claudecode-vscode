/**
 * 运行时/文件系统健全性检查工具。
 *
 * 来源：vendor/bundle.pretty.js 827-839（aoe、Vp、Fnt 与模块 init `tR`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   aoe  → isBunRuntime
 *   Vp   → isInvalidInoValue
 *   Fnt  → UINT64_MAX（0xffffffffffffffffn）
 *   vd   → nodeCrypto（require("crypto")；tR 模块 init 的全部内容）
 *   tR   → （模块 init：加载 node:crypto；本文件不使用 crypto，需要它的批次
 *           自行 `import crypto from "crypto"` 即可，此处仅记录接线）
 */

/**
 * aoe → isBunRuntime：当前运行时是否为 Bun（process.versions.bun 存在）。
 * 产物中该函数在本 bundle 内无调用点（可能仅供其他构建形态使用），按原样保留。
 */
export function isBunRuntime(): boolean {
  return (process.versions as NodeJS.ProcessVersions & { bun?: string }).bun !== undefined;
}

/** Fnt → UINT64_MAX：无符号 64 位上限。 */
const UINT64_MAX = 0xffffffffffffffffn;

/**
 * Vp → isInvalidInoValue：bigint inode 是否为"占位/无效"值。
 * 命中 0n、-1n、2^64-1（UINT64_MAX）或 2^64 之一即视为无效
 * （后两者是部分文件系统/虚拟化层对 inode 的哨兵输出）。
 * 产物中与 bigint:true 的 stat 结果联用（去重/同文件判定前先排除无效 ino）。
 */
export function isInvalidInoValue(ino: bigint): boolean {
  return ino === 0n || ino === -1n || ino === UINT64_MAX || ino === 1n << 64n;
}
