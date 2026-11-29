/**
 * 数据目录（eye/tye 模块）：env-paths("claude-cli") + 字符串 hash。
 *
 * 来源：vendor/bundle.pretty.js 16839-16902
 *   - [16839-16849]  lK（env-paths 内联：类型检查 + -suffix + 平台分派）
 *   - [16850-16882]  K_t/q_t/V_t（darwin/win32/XDG 三分支）+ var 声明
 *   - [16883-16889]  eye 模块装配（require path/os/process + homedir/tmpdir/env）
 *   - [16891-16896]  cK（djb2 风格字符串 hash）
 *   - [16897-16902]  tye 模块装配（yDr = lK("claude-cli")；init 另含 Zt()/Fr() 依赖）
 *
 * 原始压缩符号 → 新命名对照表：
 *   lK   → envPathsForName          （env-paths 内联副本）
 *   K_t  → （darwin 分支 → vendor/envPaths 同源镜像）
 *   q_t  → （win32 分支 → vendor/envPaths 同源镜像）
 *   V_t  → （XDG 分支  → vendor/envPaths 同源镜像）
 *   Br   → path、sK → os、xP → process、mf → homedir、aK → tmpdir、ab → env
 *   cK   → stringHashInt32
 *   yDr  → CLAUDE_CLI_PATHS
 *
 * 说明：lK 的三平台分支（"Library/Application Support"、"AppData"、"XDG_*"）
 * 与 src/vendor/envPaths（原 bundle 16883-16897 与 75249-75283 的同包内联第二份）
 * 完全同源，按任务说明经 ../vendor/envPaths 委托实现，避免第三份拷贝；
 * 类型检查、"-<suffix>" 后缀拼接与 darwin/win32/XDG 分派行为与 lK 逐一等价
 * （env-paths v1 的实现即 lK 的原文）。
 */

import envPathsVendor from "../vendor/envPaths";

/** env-paths 的目录全集（env-paths v4 的 Paths 形态）。 */
export interface EnvPathsResult {
  data: string;
  config: string;
  cache: string;
  log: string;
  temp: string;
}

type EnvPathsFn = (name: string, options?: { suffix?: string }) => EnvPathsResult;

/**
 * vendor/envPaths 的默认导出在 node16 + resolution-mode import 下静态类型为模块
 * 命名空间（env-paths v4 ESM），运行时经 require 加载（esbuild 内联）后可能为
 * 命名空间或可调用体本身；此处按两种形态解析出可调用体。
 */
const envPaths: EnvPathsFn = ((envPathsVendor as unknown as { default?: EnvPathsFn }).default ??
  (envPathsVendor as unknown as EnvPathsFn));

/**
 * lK（@16839-16849）：env-paths（suffix 默认 "nodejs"）。
 * 非 string 抛 TypeError（文案逐字）；suffix 非空追加 "-<suffix>"；
 * darwin → K_t、win32 → q_t、其余 → V_t（经同源的 vendor/envPaths）。
 */
export function envPathsForName(name: string, { suffix = "nodejs" }: { suffix?: string } = {}): EnvPathsResult {
  if (typeof name !== "string") throw TypeError(`Expected a string, got ${typeof name}`);
  return envPaths(name, { suffix });
}

/**
 * cK（@16891-16896）：字符串 hash（djb2 风格：hash = ((hash << 5) - hash + char) | 0）。
 * 下游消费如 26421 行的 `Math.abs(cK(e)).toString(36)`。
 */
export function stringHashInt32(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index++) {
    hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
  }
  return hash;
}

/** yDr（@16902，tye 装配）：claude-cli 的数据目录全集（data/config/cache/log/temp）。 */
export const CLAUDE_CLI_PATHS = envPathsForName("claude-cli");
