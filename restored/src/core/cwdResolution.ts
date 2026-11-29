/**
 * 当前工作目录（cwd）解析：darwin NFC 归一化 + realpath。
 *
 * 来源：vendor/bundle.pretty.js 205-240（cwd 模块 `ow`，含邻接符号 `Ds`/`Wp`）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   KB   → normalizeNfcOnDarwin
 *   Ent  → realpathForCwd
 *   VB   → resolveCwd
 *   qB   → fs（require("node:fs")）
 *   Hre  → processModule（require("node:process")）
 *   jre  → INITIAL_RESOLVED_CWD（模块加载时捕获一次）
 *   vnt  → INITIAL_RAW_CWD（模块加载时捕获一次）
 *   Ds   → returnFirstArg（邻接恒等透传函数，236-238）
 *   Wp   → noop（邻接空函数，239-240）
 */

import * as fs from "node:fs";
import * as processModule from "node:process";

/** KB → normalizeNfcOnDarwin：仅 darwin 平台做 Unicode NFC 归一化。 */
export function normalizeNfcOnDarwin(value: string): string {
  return process.platform === "darwin" ? value.normalize("NFC") : value;
}

/** Ent → realpathForCwd：linux 平台或根路径直接返回；其余做 realpathSync。 */
export function realpathForCwd(path: string): string {
  if (process.platform === "linux" || path === "/") return path;
  return fs.realpathSync(path);
}

/** VB → resolveCwd：安全读取 cwd，NFC + realpath；任何失败回退为空串。 */
export function resolveCwd(): string {
  let result = "";
  if (
    typeof process < "u" &&
    typeof process.cwd === "function" &&
    typeof fs.realpathSync === "function"
  )
    try {
      let raw = processModule.cwd();
      try {
        result = normalizeNfcOnDarwin(realpathForCwd(raw));
      } catch {
        result = normalizeNfcOnDarwin(raw);
      }
    } catch {}
  return result;
}

/** jre → INITIAL_RESOLVED_CWD：模块初始化时一次性捕获的解析后 cwd。 */
export const INITIAL_RESOLVED_CWD = resolveCwd();

/** vnt → INITIAL_RAW_CWD：模块初始化时一次性捕获的原始 cwd（不可用时为 null）。 */
export const INITIAL_RAW_CWD = (() => {
  if (typeof process > "u" || typeof process.cwd !== "function") return null;
  try {
    return process.cwd();
  } catch {
    return null;
  }
})();

/**
 * Ds → returnFirstArg：bundle 中 236-238 行的邻接恒等透传函数（第二参数被丢弃）。
 * [还原省略] 原始语义按字面还原；其调用点属于其他批次。
 */
export function returnFirstArg<T>(value: T, _unused?: unknown): T {
  return value;
}

/** Wp → noop：bundle 中 239-240 行的邻接空函数。 */
export function noop(): void {}
