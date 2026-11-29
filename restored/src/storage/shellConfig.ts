/**
 * shellConfig.ts —— Shell 配置状态单例与 Windows/POSIX 路径互转（带 LRU memoize）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [25910-25923]  Shell 配置状态类          mCe → ShellConfigState
 *   - [25924-25928]  per-host 记忆体           hCe → shellConfigStateMemo（o4r）
 *   - [25929-26005]  路径互转                  gCe 模块：m4r（Win→POSIX）、Hzt（POSIX→Win），
 *                    均经 Ow（@9681，LRUCache memoize，max=500）
 *
 * 原始压缩符号 → 新命名对照：
 *   mCe  → ShellConfigState          o4r  → shellConfigStateMemo      hCe → （装配模块）
 *   gCe  → （装配模块）               m4r  → toPosixPathMemoized       Hzt → toWindowsPathMemoized
 *   Ow   → memoizeLru（本文件本地还原 @9681；Ki → LRUCache，vendor/lruCache）
 *   lt   → PerObjectMemo（../core/noWorkingDirError）
 *
 * [还原省略] hCe/gCe 装配中的 Zt()/zn()/al()/Fr()/tj()/Ar()/ob() 为其他批次模块
 * 依赖声明；本文件仅还原其行为产物（状态类 + 两个 memoize 函数）。
 */

import { PerObjectMemo } from "../core/noWorkingDirError";
import LRUCache from "../vendor/lruCache";

// ---------------------------------------------------------------------------
// Ow（@9681-9699）→ memoizeLru：LRUCache 记忆化工厂（本区间实际使用点 @25931/25946）。
// 原实现：new Ki({ max })，get 命中即返回；未命中则计算并 set。
// ---------------------------------------------------------------------------

interface MemoCache<K, V> {
  clear(): void;
  size(): number;
  delete(key: K): boolean;
  get(key: K): V | undefined;
  has(key: K): boolean;
  set(key: K, value: V): void;
}

function memoizeLru<V extends {}>(fn: (input: string) => V, keyOf: (input: string) => string, max = 100) {
  const cache = new LRUCache<string, V>({ max });
  const memoized = (input: string): V => {
    const key = keyOf(input);
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const value = fn(input);
    cache.set(key, value);
    return value;
  };
  (memoized as unknown as { cache: MemoCache<string, V> }).cache = {
    clear: () => cache.clear(),
    size: () => cache.size,
    delete: (key: string) => cache.delete(key),
    get: (key: string) => cache.peek(key),
    has: (key: string) => cache.has(key),
    set: (key: string, value: V) => void cache.set(key, value),
  };
  return memoized as unknown as ((input: string) => V) & { cache: MemoCache<string, V> };
}

// ---------------------------------------------------------------------------
// [25910-25928] mCe → ShellConfigState + hCe → shellConfigStateMemo。
// ---------------------------------------------------------------------------

export class ShellConfigState {
  /** 缓存的 shell 配置（结构由使用方批次定义）。 */
  shellConfig: unknown = null;
  /** bash 工具使用的 shell 路径（未解析）。 */
  bashToolShellPath: string | null = null;
  /** 已解析的 bash shell 路径。 */
  resolvedBashToolShellPath: string | undefined = undefined;
  /** PowerShell provider 描述（未解析）。 */
  powerShellProvider: unknown = null;
  /** PowerShell 插件 bin 路径列表。 */
  powerShellPluginBinPaths: unknown = null;
  /** PowerShell 可执行路径。 */
  powerShellPath: string | null = null;
  /** 已解析的 PowerShell 路径。 */
  resolvedPowerShellPath: string | undefined = undefined;
  /** 组织指定的 PowerShell 路径。 */
  organizationsPowerShellPath: string | null = null;
  /** Git Bash 路径。 */
  gitBashPath: string | undefined = undefined;
  /** Windows shell 启动器是否可用（三态）。 */
  windowsShellLauncherUsable: boolean | null = null;
  /** 是否已告警过短临时目录。 */
  warnedShortTmpDir = false;
}

/** o4r：per-host ShellConfigState 记忆体（lt → PerObjectMemo，键为根会话 host）。 */
export const shellConfigStateMemo = new PerObjectMemo<ShellConfigState>(() => new ShellConfigState());

// ---------------------------------------------------------------------------
// [25929-26005] gCe：Windows ↔ POSIX 路径互转（LRU 500 条）。
// ---------------------------------------------------------------------------

/**
 * m4r → toPosixPathMemoized：Windows 路径 → POSIX 路径。
 *   - `\\server\share`（UNC）→ 全部反斜杠换正斜杠；
 *   - `C:\x\y` → `/c/x/y`（盘符小写）；
 *   - 其余仅替换反斜杠。
 */
export const toPosixPathMemoized = memoizeLru(
  (input: string): string => {
    if (input.startsWith("\\\\")) return input.replaceAll("\\", "/");
    const drive = input.match(/^([A-Za-z]):[/\\]/);
    if (drive) {
      return "/" + drive[1].toLowerCase() + input.slice(2).replaceAll("\\", "/");
    }
    return input.replaceAll("\\", "/");
  },
  (input: string) => input,
  500,
);

/**
 * Hzt → toWindowsPathMemoized：POSIX 路径 → Windows 路径。
 *   - `//server/share`（UNC）→ 全部正斜杠换反斜杠；
 *   - `/cygdrive/c/rest` → `C:rest`（rest 为空时取 `\`）；
 *   - `/c/rest` → `C:rest`（同上，POSIX 根下的单字母盘符）；
 *   - 其余仅替换正斜杠。
 */
export const toWindowsPathMemoized = memoizeLru(
  (input: string): string => {
    if (input.startsWith("//")) return input.replaceAll("/", "\\");
    const cygdrive = input.match(/^\/cygdrive\/([A-Za-z])(\/|$)/);
    if (cygdrive) {
      const drive = cygdrive[1].toUpperCase();
      const rest = input.slice(("/cygdrive/" + cygdrive[1]).length);
      return drive + ":" + (rest || "\\").replaceAll("/", "\\");
    }
    const rooted = input.match(/^\/([A-Za-z])(\/|$)/);
    if (rooted) {
      const drive = rooted[1].toUpperCase();
      const rest = input.slice(2);
      return drive + ":" + (rest || "\\").replaceAll("/", "\\");
    }
    return input.replaceAll("/", "\\");
  },
  (input: string) => input,
  500,
);
