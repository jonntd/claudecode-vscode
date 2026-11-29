/**
 * pluginDeepLink —— 插件/marketplace deep-link 校验器（原始符号 vae/wae@40834-40860）。
 *
 * 来源：vendor/bundle.pretty.js [40793-40860]
 *   - [40793]  `ij` owner/repo 形态正则
 *   - [40794-40812]  `Pw`：marketplace 源串 → 规范化 owner/repo（URL/scp 双形态）
 *   - [40813]  `Sae` = "anthropics"
 *   - [40814]  `sj`：marketplace 是否为 Anthropic 官方（anthropics/*）
 *   - [40815-40816]  `xit`/`Ait`：URL 协议白名单 / SSH 系协议集
 *   - [40817-40819]  `yae`：scp 形态 host 是否可信（github.com 或 ssh.github.com）
 *   - [40829-40831]  `kit` 插件名正则 / `Rit` URL-or-SSH 正则 / `Oit` git ref 正则 / `Eae` = 256
 *   - [40834-40839]  `vae`：deep-link 插件名校验（抛错文案逐字）
 *   - [40841-40860]  `wae`：deep-link marketplace 校验（六道检查，文案逐字）
 *
 * 原始压缩符号 → 新命名对照表：
 *   Pw  → marketplaceOwnerRepo   oj → isUnsafeGitRemoteSpec（core/gitHostNormalization）
 *   Ry  → isSameGitHost（core/gitHostNormalization）  rj → isGitHostEqualTo
 *   Jl  → isGithubHost            yae → isTrustedScpHost
 *   xit → ALLOWED_URL_PROTOCOLS   Ait → SSH_PROTOCOLS
 *   ij  → OWNER_REPO_PATTERN      kit → PLUGIN_NAME_PATTERN
 *   Rit → MARKETPLACE_URL_PATTERN Oit → GIT_REF_PATTERN
 *   Eae → MARKETPLACE_MAX_CHARS   Sae → ANTHROPIC_MARKETPLACE_OWNER
 *   sj  → isAnthropicMarketplace  vae → validateDeepLinkPluginName
 *   wae → validateDeepLinkMarketplace
 *   Jo  → TelemetrySafeError（core/telemetrySafeError）
 *
 * 消费点：env/subprocessEnv.ts validateInstallPluginUrl（pet@138158）注入的第 3/4 参。
 */

import {
  isGitHostEqualTo,
  isGithubHost,
  isSameGitHost,
  isUnsafeGitRemoteSpec,
} from "../core/gitHostNormalization";
import { TelemetrySafeError } from "../core/telemetrySafeError";

/** `ij`（@40793）：owner/repo 形态。 */
const OWNER_REPO_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\/[A-Za-z0-9._-]+$/;

/** `xit`（@40815）：URL 形态 marketplace 允许的协议。 */
const ALLOWED_URL_PROTOCOLS = new Set(["https:", "http:", "git:", "git+https:", "git+http:", "git+ssh:", "ssh:"]);

/** `Ait`（@40816）：其中按 SSH host 规则（github.com 或 ssh.github.com）判定的协议。 */
const SSH_PROTOCOLS = new Set(["ssh:", "git+ssh:"]);

/** `yae`（@40817-40819）：scp 形态 host 是否可信。 */
function isTrustedScpHost(host: string): boolean {
  return isGithubHost(host) || isGitHostEqualTo(host, "ssh.github.com");
}

/**
 * `Pw`（@40794-40812）：marketplace 源串 → 规范化 owner/repo。
 * 不可信串（oj/Ry）→ null；URL 形态校验协议白名单与 host 可信度后取路径段；
 * scp 形态（含 ":"、前缀无 "/"）校验 host 后取路径；其余原样。
 * 尾部 "/" 与 ".git" 剥离后须命中 OWNER_REPO_PATTERN 且无 ".." 尾段；结果小写。
 */
export function marketplaceOwnerRepo(source: string): string | null {
  if (isUnsafeGitRemoteSpec(source) || isSameGitHost(source)) return null;
  let candidate = source;
  const schemeIndex = source.indexOf("://");
  if (schemeIndex !== -1) {
    let url: URL | null;
    try {
      url = new URL(source);
    } catch {
      url = null;
    }
    const pathStart = source.slice(schemeIndex + 3).search(/[/?#]/) + schemeIndex + 3;
    const protocolOk = url !== null && ALLOWED_URL_PROTOCOLS.has(url.protocol);
    const hostOk =
      url !== null &&
      (SSH_PROTOCOLS.has(url.protocol) ? isTrustedScpHost(url.hostname) : isGithubHost(url.hostname));
    if (url === null || !protocolOk || !hostOk || source[pathStart] !== "/") return null;
    candidate = source.slice(pathStart + 1).split(/[?#]/)[0] ?? "";
  } else if (source.includes(":")) {
    const colonIndex = source.indexOf(":");
    if (source.slice(0, colonIndex).includes("/") || !isTrustedScpHost(source.slice(source.indexOf("@") + 1, colonIndex)))
      return null;
    candidate = source.slice(colonIndex + 1).replace(/^\//, "");
  }
  const normalized = candidate.replace(/\/$/, "").replace(/\.git$/i, "");
  if (!OWNER_REPO_PATTERN.test(normalized) || /\/\.\.?$/.test(normalized)) return null;
  return normalized.toLowerCase();
}

/** `Sae`（@40813）：Anthropic marketplace owner 前缀。 */
const ANTHROPIC_MARKETPLACE_OWNER = "anthropics";

/** `sj`（@40814）：marketplace 是否解析到 anthropics/* 官方源。 */
function isAnthropicMarketplace(source: string): boolean {
  return marketplaceOwnerRepo(source)?.startsWith(`${ANTHROPIC_MARKETPLACE_OWNER}/`) === true;
}

/** `kit`（@40829）：deep-link 插件名（ASCII 字母开头，字母/数字/./_/-，≤100）。 */
const PLUGIN_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/** `Rit`（@40830）：https:// URL 或 `user@host:path` SSH 形态。 */
const MARKETPLACE_URL_PATTERN =
  /^(?:https:\/\/\w[\w.-]*(?::\d{1,5})?(?:\/[\w.~:/+-]*)?|\w[\w-]{0,63}@\w[\w.-]*:[\w.~:/+-]+)$/;

/** `Oit`（@40831）：`#`/`@` 后的 git ref。 */
const GIT_REF_PATTERN = /^\w[\w./-]{0,127}$/;

/** `Eae`（@40832）：marketplace 源串长度上限。 */
export const MARKETPLACE_MAX_CHARS = 256;

/**
 * `vae`（@40834-40839）：deep-link 插件名校验，不合法直接抛错（文案逐字）。
 */
export function validateDeepLinkPluginName(name: string): void {
  if (!PLUGIN_NAME_PATTERN.test(name))
    throw Error(
      'Invalid plugin in deep link: expected a plugin name of ASCII letters, digits, ".", "_" and "-" (at most 100 characters)',
    );
}

/**
 * `wae`（@40841-40860）：deep-link marketplace 校验（文案逐字）：
 * 长度 ≤256（超限抛 TelemetrySafeError）→ `#` 拆 ref、`@` 改写 → 禁 `%` →
 * owner/repo、https URL、SSH URL 三选一 → 禁 "."/".."/空段/`//` →
 * ref 正则 → Anthropic 官方源禁 pin ref。
 */
export function validateDeepLinkMarketplace(source: string): void {
  if (source.length > MARKETPLACE_MAX_CHARS)
    throw new TelemetrySafeError(
      `Deep link marketplace exceeds ${MARKETPLACE_MAX_CHARS} characters (got ${source.length})`,
      "Deep link marketplace exceeds the length limit",
    );
  let hashIndex = source.indexOf("#");
  let repoPart = hashIndex === -1 ? source : source.slice(0, hashIndex);
  let refPart = hashIndex === -1 ? undefined : source.slice(hashIndex + 1);
  const atIndex = repoPart.indexOf("@");
  if (refPart === undefined && atIndex !== -1 && !repoPart.includes(":")) {
    refPart = repoPart.slice(atIndex + 1);
    repoPart = repoPart.slice(0, atIndex);
  }
  if (repoPart.includes("%"))
    throw Error("Invalid marketplace in deep link: percent-encoded characters are not allowed in the source");
  if (!OWNER_REPO_PATTERN.test(repoPart) && !MARKETPLACE_URL_PATTERN.test(repoPart))
    throw Error(
      'Invalid marketplace in deep link: expected a GitHub "owner/repo", an https:// URL, or a git SSH URL like git@host:owner/repo.git',
    );
  if (/(?:^|[/:])\.\.?(?=[/:]|$)/.test(repoPart) || repoPart.replace(/^https:\/\//, "").includes("//"))
    throw Error('Invalid marketplace in deep link: ".", ".." and empty path segments are not allowed');
  if (refPart !== undefined && !GIT_REF_PATTERN.test(refPart))
    throw Error(
      'Invalid marketplace in deep link: the git ref after "#" or "@" may only contain letters, digits, ".", "_", "-" and "/"',
    );
  if (refPart !== undefined && isAnthropicMarketplace(repoPart))
    throw Error("Invalid marketplace in deep link: an Anthropic marketplace can't be pinned to a git ref");
}
