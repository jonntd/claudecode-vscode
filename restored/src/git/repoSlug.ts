/**
 * repoSlug.ts — git 远端 URL → repo slug（owner/name）解析。
 *
 * 来源：vendor/bundle.pretty.js @ 33151-33255（模块 aJ / Dqe / Lqe / Nqe / Mir / Uir / cF / H_ / oQ）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   $nr   → ALT_SSH_HOST_ALIASES            alt-ssh 主机别名映射（逐字）
 *   B_    → REPO_PATH_SEGMENT_RE_SRC        仓库路径段源文本（String.raw，逐字）
 *   rQ    → HOSTNAME_RE_SRC                 主机名源文本（String.raw，逐字）
 *   Dir   → GITLAB_MR_PATH_SRC              gitlab MR 路径源文本（逐字拼接）
 *   Lir   → GERRIT_REVIEW_HOST_SRC          googlesource review 主机源文本（逐字）
 *   j_o   → GERRIT_CHANGE_URL_RE            gerrit 变更 URL 正则（逐字构造）
 *   z_o   → GITLAB_MR_URL_RE                gitlab MR URL 正则（逐字构造）
 *   pyo   → GITLAB_MR_PREFIX_RE             gitlab MR 前缀正则（逐字构造）
 *   Nir   → GITLAB_MAX_NESTED_GROUPS = 21   gitlab 嵌套组上限
 *   Fir   → REPO_NAME_PART_RE               名称字符集正则（逐字）
 *   Mir   → parseStandardRemoteUrl          常规 ssh/https/git@ 两段式解析
 *   Uir   → parseGitlabNestedRemoteUrl      gitlab 嵌套组多段式解析
 *   cF    → parseRepoSlug                   对外入口：URL → "owner/name"
 *   H_    → isValidRepoNamePart             名称段合法性
 *   oQ    → isValidRemoteHostname           主机名合法性
 *   wo    → splitBefore                     截取首个分隔符之前（@5855）
 *   Rh    → looksLikeSpecialFormUrl         括号主机/特殊形态检测（@6138，本地忠实还原）
 *   Ry    → hasInconsistentHosts            多解析器主机一致性检测（@9791，注入点）
 *   ww    → decodePercentAscii              百分号解码为 ASCII（@6165，本地忠实还原）
 *   xd    → tryParseUrl                     new URL 包一层（@6156）
 *   UR    → normalizeGitHostToken           主机 token 归一（@9707，本地忠实还原）
 *   Mnr   → stripPortSuffix                 去掉 ":端口" 后缀（@33136）
 *   nj    → extractGitHost                  主机提取（带 memoize，此处不含缓存）
 *   j6e   → hostProviderOf                  主机 → 提供方（github/gitlab/bitbucket/other）
 *   Jl    → isKnownGitHost                  主机是否 github.com（@9729）
 *   rj    → hostEquals                      nj(host) === 常量（@9726）
 *   Fs    → GITHUB_HOST = "github.com"      （@9758）
 *   hae   → stripTrailingDots               去尾部点（@9776）
 *   Cit   → HOST_TOKEN_FORBIDDEN_RE         主机 token 禁字符（@9766，逐字）
 *   we    → logDebug                        调试日志（import src/core/debugLogger.ts）
 *
 * 注入点：
 *   - hasInconsistentHosts（Ry）：原实现依赖另一区间的多 URL 解析器链
 *     （vy/xd/_ae/Ih/gae/UR/Ey @9470-9806），此处以接口注入；默认实现返回
 *     false（视为一致）。注入请调用 setRepoSlugDeps。
 */

import { logDebug } from "../core/debugLogger";

/** `$nr`（@33153-33157）：alt-ssh 主机别名 → 提供方，逐字照录。 */
const ALT_SSH_HOST_ALIASES: Record<string, string> = {
  "ssh.github.com": "github",
  "altssh.gitlab.com": "gitlab",
  "altssh.bitbucket.org": "bitbucket",
};

/** `Unr`（@33149）：gitlab 主机常量。 */
const GITLAB_HOST = "gitlab.com";
/** `Fnr`（@33150）：bitbucket 主机常量。 */
const BITBUCKET_HOST = "bitbucket.org";
/** `Fs`（@9758）：github 主机常量。 */
const GITHUB_HOST = "github.com";

// `Dqe`（@33159-33173）：URL 形态正则源文本，逐字。
/** `B_`：仓库路径段（禁止 1-2 个点的独立段开头）。 */
const REPO_PATH_SEGMENT_RE_SRC = String.raw`(?!\.{1,2}(?:/|$))[A-Za-z0-9_.][\w.-]*`;
/** `rQ`：主机名（RFC 风格 label 序列）。 */
const HOSTNAME_RE_SRC = String.raw`[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*`;
/** `Dir`：gitlab MR 路径（嵌套段 + /-/merge_requests）。 */
const GITLAB_MR_PATH_SRC = `(?:${REPO_PATH_SEGMENT_RE_SRC}/)+${REPO_PATH_SEGMENT_RE_SRC}/-/merge_requests`;
/** `Lir`：googlesource code-review 主机。 */
const GERRIT_REVIEW_HOST_SRC = String.raw`[a-z0-9-]+-review\.googlesource\.com`;
/** `j_o`：gerrit 变更页 URL。 */
const GERRIT_CHANGE_URL_RE = new RegExp(
  String.raw`^https://${GERRIT_REVIEW_HOST_SRC}/c/(?:${REPO_PATH_SEGMENT_RE_SRC}/)*${REPO_PATH_SEGMENT_RE_SRC}/\+/\d{1,9}$`,
);
/** `z_o`：gitlab MR URL。 */
const GITLAB_MR_URL_RE = new RegExp(`^https?://${HOSTNAME_RE_SRC}(?::\\d{1,5})?/${GITLAB_MR_PATH_SRC}/\\d+$`);

// `Nqe`（@33239-33256）
/** `Nir`（@33239）：gitlab 嵌套组上限。 */
const GITLAB_MAX_NESTED_GROUPS = 21;
/** `pyo`（@33252）：gitlab MR 前缀（含主机），捕获组 1 为 "host/path" 前缀。 */
const GITLAB_MR_PREFIX_RE = new RegExp(
  `^(https?://${HOSTNAME_RE_SRC}(?::\\d{1,5})?/(?:${REPO_PATH_SEGMENT_RE_SRC}/)+${REPO_PATH_SEGMENT_RE_SRC})/-/merge_requests/\\d`,
);
/** `Fir`（@33253）：名称段字符集。 */
const REPO_NAME_PART_RE = /^[A-Za-z0-9._-]+$/;

/** `Cit`（@9766）：主机 token 禁字符集（逐字）。 */
const HOST_TOKEN_FORBIDDEN_RE = /[:/\\?#@\s]/;

/** 解析出的仓库标识：主机 + 属主 + 仓库名。 */
export interface RemoteRepoInfo {
  host: string;
  owner: string;
  name: string;
}

/** 远端 slug 解析依赖（Ry 注入点）。 */
export interface RepoSlugDeps {
  /** `Ry`（@9791）：多种 URL 解析器提取的主机是否互相矛盾。 */
  hasInconsistentHosts(url: string): boolean;
}

let deps: RepoSlugDeps = {
  // 默认实现：无多解析器链可用，视为一致。完整实现在另一区间（见文件头注记）。
  hasInconsistentHosts(_url: string): boolean {
    return false;
  },
};

/** 注入点：替换 `Ry` 的实现（完整实现位于另一区间）。 */
export function setRepoSlugDeps(next: Partial<RepoSlugDeps>): void {
  deps = { ...deps, ...next };
}

/** `wo`（@5855）：截取 `separator` 首次出现之前的子串。 */
function splitBefore(value: string, separator: string): string {
  const index = value.indexOf(separator);
  return index === -1 ? value : value.slice(0, index);
}

/** `xd`（@6156）：`new URL` 失败返回 null。 */
function tryParseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** `ww`（@6165-6170）：把 `%XX` 解码为对应 ASCII 字符（%00 保留原样）。 */
function decodePercentAscii(text: string): string {
  return text.replace(/%([0-9A-Fa-f]{2})/g, (whole, hex: string) => {
    const code = parseInt(hex, 16);
    return code === 0 ? whole : String.fromCharCode(code);
  });
}

/** `hae`（@9776-9779）：去掉尾部连续的点。 */
function stripTrailingDots(text: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === ".") end--;
  return text.slice(0, end);
}

/** `UR`（@9707-9724）：主机 token 归一：去空白字符、小写、去尾点；可解析为纯主机时取 hostname。 */
function normalizeGitHostToken(text: string): string {
  const lowered = stripTrailingDots(text.replace(/[\t\n\r]/g, "").toLowerCase());
  if (lowered === "" || HOST_TOKEN_FORBIDDEN_RE.test(lowered)) return lowered;
  try {
    const url = new URL(`https://${lowered}`);
    if (url.username !== "" || url.password !== "" || url.port !== "" || url.pathname !== "/" || url.search !== "" || url.hash !== "") {
      return lowered;
    }
    return stripTrailingDots(url.hostname);
  } catch {
    return lowered;
  }
}

/** `nj` 的主体（@9771-9776）：UR + 去 www. 前缀（原实现带 50 条 memoize，此处省略缓存）。 */
function extractGitHost(text: string): string {
  let host = normalizeGitHostToken(text);
  while (host.startsWith("www.")) host = host.slice(4);
  return host;
}

/** `Mnr`（@33136-33138）：去掉主机尾部 `:端口`。 */
function stripPortSuffix(host: string): string {
  return host.replace(/:\d+$/, "");
}

/** `rj`（@9726-9728）：主机归一后是否等于指定主机。 */
function hostEquals(host: string, expected: string): boolean {
  return extractGitHost(host) === expected;
}

/** `Jl`（@9729-9731）：是否 github.com。 */
function isKnownGitHost(host: string): boolean {
  return hostEquals(host, GITHUB_HOST);
}

/** `j6e`（@33141-33148）：主机 → 提供方名（github/gitlab/bitbucket/other）。 */
function hostProviderOf(rawHost: string): string {
  const host = stripPortSuffix(rawHost);
  if (isKnownGitHost(host)) return "github";
  const token = extractGitHost(host);
  const aliased = ALT_SSH_HOST_ALIASES[token];
  if (aliased) return aliased;
  if (token === GITLAB_HOST) return "gitlab";
  if (token === BITBUCKET_HOST) return "bitbucket";
  return "other";
}

/** `Rh`（@6138-6155）：URL 是否为"特殊形态"（裸方括号主机 / 括号泄漏）。控制流忠实。 */
function looksLikeSpecialFormUrl(input: string): boolean {
  let start = 0;
  while (start < input.length && input.charCodeAt(start) <= 32) start++;
  const trimmed = input.slice(start);
  const schemeMatch = /^([A-Za-z0-9][A-Za-z0-9+.-]*):\/\//.exec(trimmed);
  const scheme = schemeMatch?.[1]?.toLowerCase();
  const rest = schemeMatch ? trimmed.slice(schemeMatch[0].length) : trimmed;
  const firstColon = rest.indexOf(":");
  const firstSlash = rest.indexOf("/");
  const isFileLike = scheme !== undefined ? scheme !== "file" : firstColon !== -1 && (firstSlash === -1 || firstColon < firstSlash) && !/^[A-Za-z]:/.test(rest);
  if (!isFileLike) {
    const decoded = schemeMatch ? decodePercentAscii(rest) : rest;
    return decoded.includes("@[") || decoded.startsWith("[");
  }
  const decoded = decodePercentAscii(rest);
  const bracketMatch = schemeMatch
    ? /^(?:[^@/?#[\]]+@)?(\[[0-9A-Fa-f:.]+\])(?::\d*)?(?=\/|$)/.exec(decoded)
    : /^[^@:/[\]]+@(\[[0-9A-Fa-f:.]+\])(?=:)/.exec(decoded);
  const bracketIsHost = bracketMatch !== null && tryParseUrl(`ssh://${bracketMatch[1]}/`)?.hostname !== undefined;
  return /[[\]]/.test(decoded.slice(bracketIsHost ? bracketMatch![0].length : 0));
}

/** `H_`（@33217-33219）：仓库/属主名称段合法性。 */
function isValidRepoNamePart(part: string): boolean {
  return REPO_NAME_PART_RE.test(part) && !part.startsWith("-") && part !== "." && part !== "..";
}

/** `oQ`（@33221-33228）：远端主机名合法性（仅字母数字点、不以 - 开头、必须含点且 TLD 为纯字母）。 */
function isValidRemoteHostname(host: string): boolean {
  if (!/^[A-Za-z0-9.-]+$/.test(host) || host.startsWith("-") || !host.includes(".")) return false;
  const tld = host.split(".").pop();
  if (!tld) return false;
  return /^[a-zA-Z]+$/.test(tld);
}

/** `Mir`（@33175-33196）：常规两段式（git@ 与 https?/ssh/git://）远端解析。控制流忠实。 */
function parseStandardRemoteUrl(input: string): RemoteRepoInfo | null {
  const trimmed = input.trim();
  if (looksLikeSpecialFormUrl(trimmed) || deps.hasInconsistentHosts(trimmed)) return null;

  const scp = trimmed.match(/^git@([^:/@]+):([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  if (scp?.[1] && scp[2] && scp[3]) {
    if (!isValidRemoteHostname(scp[1])) return null;
    if (!isValidRepoNamePart(scp[2]) || !isValidRepoNamePart(scp[3])) return null;
    return { host: scp[1], owner: scp[2], name: scp[3] };
  }

  const url = trimmed.match(/^(https?|ssh|git):\/\/(?:[^@/?#]*@)?([^/:?#@]+(?::\d+)?)\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  if (url?.[1] && url[2] && url[3] && url[4]) {
    const scheme = url[1];
    const authority = url[2];
    const bareHost = splitBefore(authority, ":");
    if (!isValidRemoteHostname(bareHost)) return null;
    const host = scheme === "https" || scheme === "http" ? authority : bareHost;
    if (!isValidRepoNamePart(url[3]) || !isValidRepoNamePart(url[4])) return null;
    return { host, owner: url[3], name: url[4] };
  }
  return parseGitlabNestedRemoteUrl(trimmed);
}

/** `Uir`（@33198-33215）：gitlab 嵌套组多段式远端解析。控制流忠实。 */
function parseGitlabNestedRemoteUrl(input: string): RemoteRepoInfo | null {
  let scheme: string | undefined;
  let host: string;
  let path: string;
  const scp = input.match(/^git@([^:/@]+):(.+?)(?:\.git)?\/?$/);
  if (scp?.[1] && scp[2]) {
    host = scp[1];
    path = scp[2];
  } else {
    const url = input.match(/^(https?|ssh|git):\/\/(?:[^@/?#]*@)?([^/:?#@]+(?::\d+)?)\/(.+?)(?:\.git)?\/?$/);
    if (!url?.[1] || !url[2] || !url[3]) return null;
    scheme = url[1];
    host = url[2];
    path = url[3];
  }
  const bareHost = splitBefore(host, ":");
  if (!isValidRemoteHostname(bareHost) || hostProviderOf(bareHost) !== "gitlab") return null;
  const segments = path.split("/");
  if (segments.length < 3 || segments.length > GITLAB_MAX_NESTED_GROUPS + 1 || !segments.every(isValidRepoNamePart)) return null;
  return {
    host: scheme === "https" || scheme === "http" ? host : bareHost,
    owner: segments.slice(0, -1).join("/"),
    name: segments.at(-1)!,
  };
}

/** `cF`（@33228-33247）：远端 URL → "owner/name" slug；失败时打日志并返回 null。 */
export function parseRepoSlug(remoteUrl: string): string | null {
  const trimmed = remoteUrl.trim();
  const parsed = parseStandardRemoteUrl(trimmed);
  if (parsed) {
    if (!isKnownGitHost(parsed.host)) return null;
    return `${parsed.owner}/${parsed.name}`;
  }
  if (!trimmed.includes("://") && !trimmed.includes("@") && trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length === 2 && parts[0] && parts[1]) {
      const name = parts[1].replace(/\.git$/, "");
      if (!isValidRepoNamePart(parts[0]) || !isValidRepoNamePart(name)) return null;
      return `${parts[0]}/${name}`;
    }
  }
  logDebug(`Could not parse repository from: ${trimmed}`);
  return null;
}

/** `pyo`（@33252）暴露：gitlab MR 前缀正则（保持原始构造）。 */
export const GITLAB_MR_PREFIX_PATTERN: RegExp = GITLAB_MR_PREFIX_RE;
/** `j_o`（@33169）暴露：gerrit 变更 URL 正则。 */
export const GERRIT_CHANGE_URL_PATTERN: RegExp = GERRIT_CHANGE_URL_RE;
/** `z_o`（@33171）暴露：gitlab MR URL 正则。 */
export const GITLAB_MR_URL_PATTERN: RegExp = GITLAB_MR_URL_RE;
