/**
 * gitHostNormalization —— git 主机归一化与同主机安全检查（原始模块 `ef`/`Oy`）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：[9702-9804]
 *   - [9702-9705]  `tj` 模块 init（依赖 ej/zn/Wi 的装配节点；本文件经 import
 *                  protocolAllowlist/debugLogger 等价覆盖该依赖边）
 *   - [9707-9762]  ef 模块体：URL 化主机归一（UR）、主机等值（rj/Jl）、
 *                  禁用字符（mae）、远端串安全性（oj）、尾点剥离（hae）、
 *                  github.com 常量与前缀表（Fs/wCr/CCr/xCr/Cit）、
 *                  LRU 记忆化归一（nj = Ow(...)，max 50）
 *   - [9781-9797]  github.com 收敛（gae）、scp 形态 host 解析（_ae）、
 *                  同 git 主机一致性检查（Ry）
 *   - [9799-9801]  `Oy` 模块 init（依赖 ef/Ay/yR）
 *
 * 依赖注入说明（跨批次边界）：
 *   - Ih（@8789，协议白名单反斜杠探测）→ 同批次 src/core/protocolAllowlist.ts
 *   - Rh/xd/vy/Ey（@6138/@6158/@6171/@6226，git URL 解析）→
 *     src/core/networkInfoExtraction.ts（hasBracketedHost / parseUrlOrNull /
 *     parseHostPath / decodePercentSequences）
 *   - yR（@6272）= git URL 解析模块的空装配节点（() => {}），无运行时代码
 *   - Ow（@9681-9699，基于 vendor lru-cache `Ki` 的记忆化）：`Ki` 属
 *     [8854-9702] vendor 区（src/vendor/lruCache.ts，未在可 import 白名单内），
 *     按任务许可以本地简版 LRU 重建（见 createLruMemoize，含 Ow 的 .cache 门面）
 *
 * 原始压缩符号 → 新命名对照表：
 *   tj   → （模块 init，仅装配）    UR   → normalizeHostViaUrl
 *   rj   → isGitHostEqualTo         Jl   → isGithubHost
 *   mae  → hasForbiddenHostChars    oj   → isUnsafeGitRemoteSpec
 *   hae  → stripTrailingDots        Fs   → GITHUB_HOST（"github.com"）
 *   wCr  → GITHUB_SSH_PREFIXES      CCr  → GITHUB_HTTPS_PREFIXES
 *   xCr  → GITHUB_NOREPLY_HOST      Cit  → FORBIDDEN_HOST_CHARS
 *   nj   → normalizeGitHost（LRU ≤50 记忆化）
 *   Ow   → createLruMemoize（本地简版，见上）
 *   gae  → normalizeGitHostOrGithub _ae  → parseScpLikeHostOrNull
 *   Ry   → isSameGitHost            ef/Oy → 模块 init（并入本文件顶层）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - GITHUB_HOST = "github.com"；
 *     GITHUB_SSH_PREFIXES = ["git@github.com:", "ssh://git@github.com/"]；
 *     GITHUB_HTTPS_PREFIXES = ["https://github.com", "https://github.com/", "github.com"]；
 *     GITHUB_NOREPLY_HOST = "users.noreply.github.com"；
 *     FORBIDDEN_HOST_CHARS = /[:/\\?#@\s]/
 *   - UR：剥 [\t\n\r]、小写、剥尾部 `.`；含 FORBIDDEN_HOST_CHARS 直接返回；
 *     否则以 `https://<host>` 试解析，凡带 userinfo/端口/路径/查询/fragment
 *     任一即原样返回，成功则取 hostname 再剥尾点
 *   - nj：归一结果按输入串 LRU 缓存（max 50，键为恒等函数）
 *   - Ry：含 "%00"/"\x00" 或反斜杠歧义（Ih）→ true；收集
 *     parseHostPath 两种模式 + URL/scp 形态的 host，经 gae（github.com 收敛）
 *     后出现不一致 → true
 */

import {
  decodePercentSequences,
  hasBracketedHost,
  parseHostPath,
  parseUrlOrNull,
} from "./networkInfoExtraction";
import { urlAuthorityHasBackslash } from "./protocolAllowlist";

// ============================================================================
// 本地简版 LRU 记忆化（Ow@9681-9699 的 Ki 依赖替代，任务许可的本地简版）
// ============================================================================

/**
 * `Ow`（@9681-9699）：以 vendor lru-cache（`Ki`，max=n）做键控记忆化，并挂
 * `.cache` 门面（clear/size/delete/get=peek/has/set）。原实现 Ki 为完整 LRU
 * （get 命中会刷新新近度、容量满时逐出最旧项）；此处以 Map 重排 + 首键逐出
 * 重建同等语义（键空间为字符串主机名，键数 ≤ 50，行为等价）。
 */
export function createLruMemoize<Args extends unknown[], Result>(
  compute: (...args: Args) => Result,
  keyOf: (...args: Args) => unknown,
  max = 100,
): ((...args: Args) => Result) & {
  cache: {
    clear(): void;
    size(): number;
    delete(key: unknown): boolean;
    get(key: unknown): Result | undefined;
    has(key: unknown): boolean;
    set(key: unknown, value: Result): void;
  };
} {
  const store = new Map<unknown, Result>();
  const memoized = (...args: Args): Result => {
    const key = keyOf(...args);
    const hit = store.get(key);
    if (hit !== void 0) {
      // 刷新新近度（对齐 lru-cache 的 updateAgeOnGet 语义）。
      store.delete(key);
      store.set(key, hit);
      return hit;
    }
    const value = compute(...args);
    store.set(key, value);
    if (store.size > max) {
      const oldest = store.keys().next().value;
      if (oldest !== void 0) store.delete(oldest);
    }
    return value;
  };
  return Object.assign(memoized, {
    cache: {
      clear: () => store.clear(),
      size: () => store.size,
      delete: (key: unknown) => store.delete(key),
      get: (key: unknown) => {
        const value = store.get(key);
        if (value !== void 0) {
          store.delete(key);
          store.set(key, value);
        }
        return value;
      },
      has: (key: unknown) => store.has(key),
      set: (key: unknown, value: Result) => {
        void store.set(key, value);
      },
    },
  });
}

// ============================================================================
// 主机归一（UR/hae @9707-9762）
// ============================================================================

/** `hae`（@9753-9757）：剥掉尾部连续 `.`。 */
function stripTrailingDots(hostText: string): string {
  let length = hostText.length;
  while (length > 0 && hostText[length - 1] === ".") length--;
  return hostText.slice(0, length);
}

/**
 * `UR`（@9707-9725）：URL 化主机归一 ——
 * 剥 [\t\n\r] → 小写 → 剥尾点；空串或含 FORBIDDEN_HOST_CHARS 原样返回；
 * 否则以 `https://<host>` 解析，仅当无 userinfo/端口/路径/查询/fragment 时
 * 取 hostname 再剥尾点（否则原样返回，避免把 8443 之类误当主机）。
 */
export function normalizeHostViaUrl(hostText: string): string {
  const cleaned = stripTrailingDots(hostText.replace(/[\t\n\r]/g, "").toLowerCase());
  if (cleaned === "" || FORBIDDEN_HOST_CHARS.test(cleaned)) return cleaned;
  try {
    const url = new URL(`https://${cleaned}`);
    if (url.username !== "" || url.password !== "" || url.port !== "" || url.pathname !== "/" || url.search !== "" || url.hash !== "")
      return cleaned;
    return stripTrailingDots(url.hostname);
  } catch {
    return cleaned;
  }
}

// ============================================================================
// github.com 常量与判定（Fs/wCr/CCr/xCr/Cit/rj/Jl @9726-9763）
// ============================================================================

/** `Fs`（@9758）：GitHub 主机字面量。 */
export const GITHUB_HOST = "github.com";

/** `wCr`（@9766）：GitHub SSH 形态前缀表。 */
export const GITHUB_SSH_PREFIXES = [`git@${GITHUB_HOST}:`, `ssh://git@${GITHUB_HOST}/`];

/** `CCr`（@9767）：GitHub HTTPS/裸形态前缀表。 */
export const GITHUB_HTTPS_PREFIXES = [`https://${GITHUB_HOST}`, `https://${GITHUB_HOST}/`, GITHUB_HOST];

/** `xCr`（@9768）：GitHub noreply 邮箱主机。 */
export const GITHUB_NOREPLY_HOST = `users.noreply.${GITHUB_HOST}`;

/** `Cit`（@9769）：主机名中不允许出现的字符（含空白）。 */
const FORBIDDEN_HOST_CHARS = /[:/\\?#@\s]/;

/** `rj`（@9726-9728）：host 经 LRU 归一后是否等于给定主机名。 */
export function isGitHostEqualTo(hostText: string, hostName: string): boolean {
  return normalizeGitHost(hostText) === hostName;
}

/** `Jl`（@9729-9731）：host 是否为 github.com。 */
export function isGithubHost(hostText: string): boolean {
  return isGitHostEqualTo(hostText, GITHUB_HOST);
}

/** `mae`（@9732-9734）：主机名是否含 %、控制字符或一切非 ASCII（同形字防御）。 */
export function hasForbiddenHostChars(hostText: string): boolean {
  return /[%\x00-\x1f\x7f-\u{10FFFF}]/u.test(hostText);
}

/**
 * `oj`（@9735-9751）：git 远端串是否含不可信形态 ——
 * 方括号 host（Rh）→ true；带 "://"：反斜杠歧义（Ih）→ true；URL 解析失败 →
 * true；http/https → false；其余 scheme 检查 hostname 禁用字符；
 * scp 形态：":" 在 "@" 之后 → true（userinfo 混淆）；否则取 `^(?:[^@]+@)?([^:]+):`
 * 的 host 段查禁用字符。
 */
export function isUnsafeGitRemoteSpec(remoteSpec: string): boolean {
  if (hasBracketedHost(remoteSpec)) return true;
  if (remoteSpec.includes("://")) {
    if (urlAuthorityHasBackslash(remoteSpec)) return true;
    try {
      const url = new URL(remoteSpec);
      if (url.protocol === "http:" || url.protocol === "https:") return false;
      return hasForbiddenHostChars(url.hostname);
    } catch {
      return true;
    }
  }
  const colonIndex = remoteSpec.indexOf(":");
  const atIndex = remoteSpec.indexOf("@");
  if (colonIndex >= 0 && atIndex > colonIndex) return true;
  const hostPart = remoteSpec.match(/^(?:[^@]+@)?([^:]+):/)?.[1];
  return hostPart ? hasForbiddenHostChars(hostPart) : false;
}

// ============================================================================
// LRU 记忆化的主机归一（nj @9771-9779，ef 模块 init @9764-9780）
// ============================================================================

/**
 * `nj`（@9771-9779）：主机归一（www. 剥离 + UR），按输入串 LRU 缓存 ≤50 条。
 */
export const normalizeGitHost = createLruMemoize(
  function (hostText: string): string {
    let normalized = normalizeHostViaUrl(hostText);
    while (normalized.startsWith("www.")) normalized = normalized.slice(4);
    return normalized;
  },
  (hostText: string) => hostText,
  50,
);

// ============================================================================
// github.com 收敛与同主机检查（gae/_ae/Ry @9781-9797，Oy 模块 init @9799-9801）
// ============================================================================

/** `gae`（@9781-9784）：主机归一；github.com（含 www/大小写变体）收敛为字面量 GITHUB_HOST。 */
export function normalizeGitHostOrGithub(hostText: string): string {
  const normalized = normalizeHostViaUrl(hostText);
  return isGithubHost(normalized) ? GITHUB_HOST : normalized;
}

/** `_ae`（@9785-9790）：从 URL/scp 形态串提取 host —— http(s) 直接 URL 解析；其余 scheme 先解码前缀段再解析。 */
function parseScpLikeHostOrNull(remoteSpec: string): URL | null {
  const trimmed = remoteSpec.trimStart();
  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(trimmed);
  if (schemeMatch === null || /^https?$/i.test(schemeMatch[1] ?? "")) return parseUrlOrNull(trimmed);
  return parseUrlOrNull(schemeMatch[0] + decodePercentSequences(trimmed.slice(schemeMatch[0].length)));
}

/**
 * `Ry`（@9791-9797）：同一 URL 的多种 host 提取结果是否自洽 ——
 * 含 "%00"/NUL 或反斜杠歧义 → true；收集 parseHostPath（原样/asRewritten）的
 * host，URL 形态再补 URL hostname 与 scp 形态解析的 hostname；各自经 gae
 * （github.com 收敛）后出现不一致 → true。
 */
export function isSameGitHost(urlText: string): boolean {
  if (urlText.includes("%00") || urlText.includes("\x00")) return true;
  if (urlAuthorityHasBackslash(urlText)) return true;
  const candidates = [parseHostPath(urlText)?.host, parseHostPath(urlText, { asRewritten: true })?.host];
  if (urlText.includes("://"))
    candidates.push(parseUrlOrNull(urlText.trimStart())?.hostname || void 0, parseScpLikeHostOrNull(urlText)?.hostname || void 0);
  const normalized = candidates.map((host) => (host === void 0 ? null : normalizeGitHostOrGithub(host)));
  return normalized.some((host) => host !== normalized[0]);
}
