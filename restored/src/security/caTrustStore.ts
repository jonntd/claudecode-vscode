/**
 * caTrustStore.ts — TLS CA 信任体系：证书错误分类、已知根 CA 表、拒绝名单、
 * 交叉证书环路剔除、自签名剔除、bundled/system 双源组装。
 *
 * 来源：vendor/bundle.pretty.js @ 50707-52330。
 * （protobuf-ts 生成代码 49717-50242 为 vendor 区间，按任务要求跳过，不属本文件。）
 *
 * 原始压缩符号 → 新命名对照表：
 *   k3/XCe/JCe → nodeFs / nodeFsPromises / nodePath        内建模块
 *   wzt        → TLS_CERT_ERROR_CODES                      15 种证书错误（逐字）
 *   jwe        → ISSUER_UNTRUSTED_ERROR_CODES              其中 5 种"签发方不可信"（逐字）
 *   zzr        → TLS_CONNECTION_ERROR_CODES                证书错误 + 3 种握手错误（逐字）
 *   Czt        → SOCKET_RESET_ERROR_CODES                  4 种（逐字）
 *   Gzr        → NETWORK_TRANSPORT_ERROR_CODES             10 种（逐字）
 *   zwe        → KNOWN_ROOT_SHA256_FINGERPRINTS            已知根 CA SHA-256 指纹（caFingerprints.ts）
 *   Gwe        → KNOWN_ROOT_SPKI_TABLE                     SPKI+过期表（caFingerprints.ts）
 *   o3         → TRUST_OVERRIDE_DENY_ENV_NAMES             NODE_TLS_REJECT_UNAUTHORIZED / BUN_TLS_REFUSE_DISTRUSTED_KEYS
 *   Vwe        → TRUST_OVERRIDE_CA_ENV_NAMES               NODE_EXTRA_CA_CERTS / SSL_CERT_FILE / SSL_CERT_DIR
 *   i3         → trustOverrideEnvSnapshot                  上述 5 个 env 的 live 快照
 *   s3         → hasTrustOverrideEnv
 *   Ywe        → CERT_STORE_CHOICES = ["bundled","system"]
 *   c3         → caTelemetryOnceSet                        dl() 去重集
 *   dl         → reportCaTelemetryOnce
 *   Zwe        → OF_BLOCK_CACHE_LIMIT = 2048
 *   Azt        → PEM_CERTIFICATE_RE                        逐字
 *   d3         → KnownRootCache                            已知根信息缓存类
 *   tCe        → HostCaState                               每 host 的 CA 状态
 *   Tzt/kzt    → hostCaStates / hostCaStateFor             按 host 的惰性缓存
 *   pGr        → refreshExtraCaCertsQueued                 NODE_EXTRA_CA_CERTS 串行刷新
 *   Rzt        → resolveCertStores                         CLAUDE_CODE_CERT_STORE 解析
 *   gD         → dropExpiredCertificates
 *   Xwe        → SKI_OID_DER                               0603551d0e（subjectKeyIdentifier）
 *   Jwe        → findSubjectKeyIdentifier
 *   a3         → reachableSetFrom                          BFS 可达集
 *   nCe        → issuesCrossCertificate
 *   Ozt        → dropLoopedCrossCertificates               交叉证书环路剔除（CLAUDE_CODE_DISABLE_LOOPED_CROSS_CERT_DROP @51629）
 *   p3/Pzt/Izt/Dzt/cu/Lzt/fGr → caFingerprints.ts（DENY_LIST 等）
 *   Vb         → extractPemBlockRanges
 *   l3         → MAX_BLOCK_NESTING = 8
 *   Qwe        → sourceScopeSuffix
 *   u3         → warnBlockedCertificateOnce                console.error 5 类消息（逐字）
 *   rCe        → pemEncodesCertificate
 *   oCe        → hashBundledRoots
 *   hD         → filterBlockedCertificates
 *   iCe        → buildCaListStrict
 *   uu         → normalizeDistinguishedName
 *   Nzt        → selfSignedByManualRsaVerify
 *   Mzt        → issuesSelfNamedCertificate
 *   sCe        → dropSelfNamedCertificates
 *   aCe        → buildRuntimeCertificateList
 *   Uzt        → assembleCaList
 *   Fzt        → refreshCertificates
 *   eCe        → clearCaCaches
 *   $zt        → knownHashesForHost
 *   Bzt        → resetHostCaCaches
 *   Hd         → memoizeFirstArg                           （@24057 h5，本地实现）
 *   lt         → createPerKeyCache                         （@1040，本地实现）
 *   Wwe        → serializeAsync                            （@25796，本地实现）
 *   zC/g.rawStr → envRaw / envBoolRaw                      env 读取（rawStr=恒等解析）
 *   ln         → envRaw / envBool                          process.env 层（另一区间 @21221）
 *   we         → logDebug                                  import src/core/debugLogger.ts
 *   si/nu/tg   → reportFeatureSad/Bad/Ok                   import src/env/telemetryQueue.ts
 *   Jo         → TelemetrySafeError                        import src/core/telemetrySafeError.ts
 *   ao/gr      → dedupe / countWhere                       本地同体副本（@3061/@3056）
 *   bH         → nodeOptionsHasFlag                        （@5655，本地实现）
 *   $t()       → nodeFs / nodeFsPromises                   require("fs") / require("fs/promises")
 *   Hn().host  → getCurrentHost()                          注入点（@5312，默认 "claude-code"）
 *
 * 注入点：
 *   - getCurrentHost：host 标识（默认 "claude-code"），经 setCaTrustStoreDeps 注入。
 *   - ln（env 层）：本文件以 process.env 直读（rawStr 恒等解析）等体实现；
 *     如需 settings.json 合并层，替换 envRaw/envBoolRaw。
 */

import * as crypto from "node:crypto";
import * as nodeFs from "node:fs";
import * as nodeFsPromises from "node:fs/promises";
import * as nodeTls from "node:tls";
import { logDebug } from "../core/debugLogger";
import { TelemetrySafeError } from "../core/telemetrySafeError";
import { reportFeatureBad, reportFeatureOk, reportFeatureSad } from "../env/telemetryQueue";
import {
  DENY_LIST,
  DENY_LIST_EXTRA_KEYS,
  KNOWN_ROOT_SHA256_FINGERPRINTS,
  KNOWN_ROOT_SPKI_TABLE,
} from "./caFingerprints";

// ============================================================================
// 证书错误分类（@50714-50745，逐字）
// ============================================================================

/** `wzt`（@50714-50730）：全部证书信任错误码。 */
export const TLS_CERT_ERROR_CODES: ReadonlySet<string> = new Set([
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "CERT_SIGNATURE_FAILURE",
  "CERT_NOT_YET_VALID",
  "CERT_HAS_EXPIRED",
  "CERT_REVOKED",
  "CERT_REJECTED",
  "CERT_UNTRUSTED",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "CERT_CHAIN_TOO_LONG",
  "PATH_LENGTH_EXCEEDED",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "HOSTNAME_MISMATCH",
]);

/** `jwe`（@50731-50737）：其中"签发方不可信"子集（代理场景提示用）。 */
export const ISSUER_UNTRUSTED_ERROR_CODES: ReadonlySet<string> = new Set([
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
]);

/** `zzr`（@50738-50743）：证书错误 + TLS/SSL 握手错误。 */
export const TLS_CONNECTION_ERROR_CODES: ReadonlySet<string> = new Set([
  ...TLS_CERT_ERROR_CODES,
  "ERR_TLS_HANDSHAKE_TIMEOUT",
  "ERR_SSL_WRONG_VERSION_NUMBER",
  "ERR_SSL_DECRYPTION_FAILED_OR_BAD_RECORD_MAC",
]);

/** `Czt`（@50744）：连接被对端重置类错误。 */
export const SOCKET_RESET_ERROR_CODES: ReadonlySet<string> = new Set([
  "ECONNRESET",
  "EPIPE",
  "ConnectionClosed",
  "ERR_SOCKET_CLOSED",
]);

/** `Gzr`（@50745）：网络传输类错误全集。 */
export const NETWORK_TRANSPORT_ERROR_CODES: ReadonlySet<string> = new Set([
  ...SOCKET_RESET_ERROR_CODES,
  "UND_ERR_SOCKET",
  "ETIMEDOUT",
  "ECONNABORTED",
  "StreamSuspended",
  "StreamTruncated",
]);

// ============================================================================
// env 读取（i3/s3/ln 等体实现）
// ============================================================================

/** `o3`（@51350）：信任覆盖相关的"拒绝"类 env 名。 */
export const TRUST_OVERRIDE_DENY_ENV_NAMES = ["NODE_TLS_REJECT_UNAUTHORIZED", "BUN_TLS_REFUSE_DISTRUSTED_KEYS"];
/** `Vwe`（@51351）：信任覆盖相关的 CA 文件 env 名。 */
export const TRUST_OVERRIDE_CA_ENV_NAMES = ["NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE", "SSL_CERT_DIR"];

/** `i3`（@51352）：`zC(Object.fromEntries([...Vwe, ...o3].map(e => [e, g.rawStr()])), null)` 的等体：live env 快照。 */
const trustOverrideEnvSnapshot: Record<string, string | undefined> = new Proxy(
  {} as Record<string, string | undefined>,
  {
    get(_target, name: string | symbol) {
      return typeof name === "string" ? process.env[name] : undefined;
    },
    has(_target, name: string | symbol) {
      return typeof name === "string" && name in process.env;
    },
  },
);

/** `s3`（@51353-51355）：环境里是否存在信任覆盖。 */
export function hasTrustOverrideEnv(): boolean {
  return (
    TRUST_OVERRIDE_CA_ENV_NAMES.some((name) => trustOverrideEnvSnapshot[name] !== undefined) ||
    TRUST_OVERRIDE_DENY_ENV_NAMES.some((name) => trustOverrideEnvSnapshot[name] !== undefined && trustOverrideEnvSnapshot[name] !== "1")
  );
}

/** `ln.X` 等体：rawStr（恒等解析）读 env。 */
function envRaw(name: string): string | undefined {
  return process.env[name];
}

/** `ln.CLAUDE_CODE_REMOTE` 等体：triBool 解析（"1"/"true" → true，"0"/"false" → false）。 */
function envBool(name: string): boolean | undefined {
  const value = process.env[name];
  if (value === undefined) return undefined;
  const lowered = value.toLowerCase().trim();
  if (["1", "true", "yes", "on"].includes(lowered)) return true;
  if (["0", "false", "no", "off"].includes(lowered)) return false;
  return undefined;
}

// ============================================================================
// 一次性遥测去重（Ywe/c3/dl）
// ============================================================================

/** `Ywe`（@51356）：CA store 选项。 */
export const CERT_STORE_CHOICES = ["bundled", "system"] as const;
export type CertStoreChoice = (typeof CERT_STORE_CHOICES)[number];

/** `c3`（@51357）：ca_certs_load 遥测去重集。 */
const caTelemetryOnceSet = new Set<string>();

/** `dl`（@51358-51361）：同 key 只上报一次；首报返回 true。 */
function reportCaTelemetryOnce(key: string): boolean {
  if (caTelemetryOnceSet.has(key)) return false;
  caTelemetryOnceSet.add(key);
  return true;
}

// ============================================================================
// 已知根缓存（Zwe/Azt/d3）
// ============================================================================

/** `Zwe`（@51362）：per-entry PEM 块哈希缓存上限。 */
export const OF_BLOCK_CACHE_LIMIT = 2048;

/** `Azt`（@51364）：PEM 证书块正则（逐字）。 */
const PEM_CERTIFICATE_RE =
  /^-----BEGIN CERTIFICATE-----\n((?:[A-Za-z0-9+/]{1,76}\n)*[A-Za-z0-9+/]{1,76}={0,2})\n-----END CERTIFICATE-----\n?$/;

/** 已知根命中信息（`#e` Map 的值）。 */
export interface KnownRootInfo {
  hashes: { certificate: string; key: string; keyReadThrew: boolean };
  expires: number;
}

/** PEM 块级哈希（`ofBlock` / hD 内部使用的形状）。 */
export interface CertificateHashes {
  certificate: string;
  key: string | undefined;
  keyReadThrew: boolean;
}

/** `d3`（@51365-51398）：已知根 CA 信息缓存（bundled/system 双源共用）。 */
export class KnownRootCache {
  /** `ofBlock`：PEM 块哈希 → 证书哈希组（上限 OF_BLOCK_CACHE_LIMIT）。 */
  ofBlock = new Map<string, CertificateHashes>();
  /** `ofBundledRoot`：bundled 根 PEM → 证书 SHA-256。 */
  ofBundledRoot = new Map<string, string>();
  #byPem = new Map<string, KnownRootInfo | undefined>();

  /** `readBundledRoots`（@51369-51372）：读取运行时内置根并登记。 */
  readBundledRoots(): readonly string[] {
    const { rootCertificates } = nodeTls;
    this.#ingest(rootCertificates);
    return rootCertificates;
  }

  /** `readSystemStore`（@51373-51377）：读取系统 CA store 并登记。 */
  readSystemStore(): string[] {
    const certs = nodeTls.getCACertificates?.("system");
    this.#ingest(certs ?? []);
    return certs ?? [];
  }

  /** `knownRootOf`（@51378-51380）：查 PEM 的已知根信息（含显式登记的 miss）。 */
  knownRootOf(pem: string): KnownRootInfo | undefined {
    return this.#byPem.get(pem);
  }

  /** `#t`（@51381-51397）：登记 PEM：SHA-256 对照 KNOWN_ROOT_SPKI_TABLE。 */
  #ingest(certs: readonly string[]): void {
    const createHash = crypto.createHash;
    for (const pem of certs) {
      if (this.#byPem.has(pem)) continue;
      this.#byPem.set(pem, undefined);
      if (pem.length > 65536) continue;
      const base64 = PEM_CERTIFICATE_RE.exec(pem)?.[1]?.replaceAll("\n", "");
      const der = Buffer.from(base64 ?? "", "base64");
      if (der.toString("base64") !== base64) continue;
      const certificateHash = createHash("sha256").update(der).digest("hex");
      const entry = KNOWN_ROOT_SPKI_TABLE.get(certificateHash);
      if (entry) this.#byPem.set(pem, { hashes: { certificate: certificateHash, key: entry.key, keyReadThrew: false }, expires: entry.expires });
    }
  }
}

// ============================================================================
// 每 host 的 CA 状态（tCe/Tzt/kzt）与本地工具（Hd/lt/Wwe/ao/gr）
// ============================================================================

/** `lt`（@1040-1053）：按 key 惰性构造的缓存（对象 key 走 WeakMap，字符串/原始 key 走 Map）。 */
function createPerKeyCache<T>(factory: () => T): { of(key: unknown): T } {
  const byObject = new WeakMap<object, T>();
  const byPrimitive = new Map<string, T>();
  return {
    of(key: unknown): T {
      if (typeof key === "object" && key !== null) {
        let value = byObject.get(key);
        if (value !== undefined) return value;
        value = factory();
        byObject.set(key, value);
        return value;
      }
      const mapKey = String(key);
      let value = byPrimitive.get(mapKey);
      if (value === undefined) {
        value = factory();
        byPrimitive.set(mapKey, value);
      }
      return value;
    },
  };
}

/** `Hd`/`h5`（@24057-24068）：按首参 memoize（带 cache.clear 句柄）。 */
function memoizeFirstArg<A, R>(fn: (arg: A) => R): ((arg: A) => R) & { cache: { clear(): void } } {
  const cache = new Map<A, R>();
  const memo = (arg: A): R => {
    const hit = cache.get(arg);
    if (hit !== undefined) return hit;
    const value = fn(arg);
    cache.set(arg, value);
    return value;
  };
  (memo as ((arg: A) => R) & { cache: { clear(): void } }).cache = {
    clear: () => cache.clear(),
  };
  return memo as ((arg: A) => R) & { cache: { clear(): void } };
}

/** `Wwe`（@25796-25805）：串行化 async 调用（前一个完成/失败后才执行下一个）。 */
function serializeAsync<A, R>(fn: (...args: A[]) => Promise<R>): (...args: A[]) => Promise<R> {
  let queue: Promise<unknown> = Promise.resolve();
  return (...args: A[]) => {
    const run = queue.then(() => fn(...args));
    queue = run.catch(() => {});
    return run;
  };
}

/** `ao`（@3061-3063）：去重。 */
function dedupe<T>(items: Iterable<T>): T[] {
  return [...new Set(items)];
}

/** `gr`（@3056-3059）：谓词计数。 */
function countWhere<T>(items: Iterable<T>, predicate: (item: T) => boolean): number {
  let count = 0;
  for (const item of items) count += Number(!!predicate(item));
  return count;
}

/** CA 来源标签。 */
export type CaSource = "bundled" | "system" | "NODE_EXTRA_CA_CERTS";

/** CA 清单条目。 */
export interface CaEntry {
  pem: string;
  source: CaSource;
}

/** `Ozt` 的判定结果。 */
export interface CrossCertificateJudgement {
  looping: Array<{ cross: crypto.X509Certificate; root: crypto.X509Certificate }>;
  dropped: Array<{ cross: crypto.X509Certificate; root: crypto.X509Certificate }>;
}

/** `Uzt` 的组装结果。 */
export interface AssembledCaList {
  list: string[];
  dropped: number;
  selfNamedDropped: number;
  storeCerts: string[];
  appendedExtraCerts: boolean;
  wantsBundled: boolean;
  wantsSystem: boolean;
  judged: CrossCertificateJudgement | undefined;
  served: crypto.X509Certificate[];
}

/** `tCe`（@51399-51413）：每 host 的 CA 状态。 */
export class HostCaState {
  /** `extraCACerts`：NODE_EXTRA_CA_CERTS 当前内容。 */
  extraCACerts: { path: string; content: string } | null = null;
  /** `certificates`：memoize 后的最终 CA 清单。 */
  certificates = memoizeFirstArg((disableSelfNamedDrop: boolean) => refreshCertificates(this, disableSelfNamedDrop));
  /** `runtimeStoreBundles`：已冻结的 store 清单（供复用判定）。 */
  runtimeStoreBundles = new WeakSet<object>();
  /** `customerLists`：宿主提供的清单（WeakMap 缓存）。 */
  customerLists = new WeakMap<object, unknown>();
  /** `trustOverrideSeen`：环境是否出现过信任覆盖。 */
  trustOverrideSeen = false;
  /** `storeCertificates`：store 来源（未追加 extra）的清单。 */
  storeCertificates: string[] | undefined = undefined;
  /** `tenantLists`：租户清单（WeakMap 缓存）。 */
  tenantLists = new WeakMap<object, unknown>();
  /** `fromHost`：宿主接管标志（接管时跳过本地刷新）。 */
  fromHost: unknown = null;
  /** `warnedExtraCerts`：已警告过的 blocked 指纹。 */
  warnedExtraCerts = new Set<string>();
  /** `refusesBundledFallback`：显式 system-only 且拒绝回退 bundled。 */
  refusesBundledFallback = false;
  /** `servedCertificates`：服务器侧提供的交叉证书（活跃的）。 */
  servedCertificates: crypto.X509Certificate[] = [];
  /** `droppedCrossCertificates`：被判环路剔除的交叉证书。 */
  droppedCrossCertificates: Array<{ cross: crypto.X509Certificate; root: crypto.X509Certificate }> = [];
  /** `knownHashes`：已知根缓存（远端模式才有值）。 */
  knownHashes = new KnownRootCache();
}

/** `Tzt`（@51414）：按 host 的 HostCaState 缓存（`lt`）。 */
const hostCaStates = createPerKeyCache<HostCaState>(() => new HostCaState());

/** `kzt`（@51415-51417）：当前 host 的 CA 状态。 */
export function hostCaStateFor(): HostCaState {
  return hostCaStates.of(getCurrentHost());
}

// ---------------------------------------------------------------------------
// 注入点：host 标识
// ---------------------------------------------------------------------------

/** CA 信任体系依赖（注入点见文件头）。 */
export interface CaTrustStoreDeps {
  /** `Hn().host`（@5312）：当前 host 标识。 */
  getCurrentHost(): string;
}

let caTrustDeps: CaTrustStoreDeps = {
  getCurrentHost: () => "claude-code",
};

/** 注入点：替换 host 标识等依赖。 */
export function setCaTrustStoreDeps(next: Partial<CaTrustStoreDeps>): void {
  caTrustDeps = { ...caTrustDeps, ...next };
}
function getCurrentHost(): string {
  return caTrustDeps.getCurrentHost();
}

// ============================================================================
// NODE_EXTRA_CA_CERTS 刷新（pGr）
// ============================================================================

/** `pGr`（@51418-51437）：串行刷新 NODE_EXTRA_CA_CERTS 读取结果。 */
export const refreshExtraCaCertsQueued = serializeAsync(async (): Promise<boolean> => {
  const state = hostCaStateFor();
  state.trustOverrideSeen ||= hasTrustOverrideEnv();
  if (state.fromHost) return false;
  const extraPath = envRaw("NODE_EXTRA_CA_CERTS");
  if (!extraPath) {
    if (state.extraCACerts !== null) {
      state.extraCACerts = null;
      clearCaCaches(state);
      return true;
    }
    return false;
  }
  try {
    const content = await nodeFsPromises.readFile(extraPath, { encoding: "utf8" });
    if (state.extraCACerts?.path === extraPath && state.extraCACerts.content === content) return false;
    state.extraCACerts = { path: extraPath, content };
  } catch (error) {
    logDebug(`CA certs: Failed to read NODE_EXTRA_CA_CERTS file (${extraPath}): ${error}`, { level: "error" });
    if (reportCaTelemetryOnce("read_failed")) reportFeatureBad("ca_certs_load", "read_failed");
    if (state.extraCACerts === null) return false;
    state.extraCACerts = null;
  }
  clearCaCaches(state);
  return true;
});

// ============================================================================
// CLAUDE_CODE_CERT_STORE 解析（Rzt）
// ============================================================================

/** `bH`（@5655-5659）：NODE_OPTIONS 是否含指定旗标。 */
function nodeOptionsHasFlag(flag: string): boolean {
  const nodeOptions = process.env.NODE_OPTIONS;
  if (!nodeOptions) return false;
  return nodeOptions.split(/\s+/).includes(flag);
}

/** `Rzt`（@51438-51459）：解析 CLAUDE_CODE_CERT_STORE（逐字消息）。 */
export function resolveCertStores(): string[] {
  const raw = envRaw("CLAUDE_CODE_CERT_STORE");
  if (raw) {
    const stores: string[] = [];
    for (const part of raw.split(",")) {
      const choice = part.trim().toLowerCase();
      if (choice === "bundled" || choice === "system") {
        if (!stores.includes(choice)) stores.push(choice);
      } else if (choice) {
        logDebug(`CA certs: unrecognized CLAUDE_CODE_CERT_STORE source '${choice}', ignoring`, { level: "warn" });
        if (reportCaTelemetryOnce("parse_skip")) reportFeatureSad("ca_certs_load", "parse_skip");
      }
    }
    if (stores.length === 0 && reportCaTelemetryOnce("parse_all_invalid")) reportFeatureSad("ca_certs_load", "parse_all_invalid");
    return stores.length > 0 ? stores : [...CERT_STORE_CHOICES];
  }
  if (nodeOptionsHasFlag("--use-system-ca") || nodeOptionsHasFlag("--use-openssl-ca")) return ["system"];
  return [...CERT_STORE_CHOICES];
}

// ============================================================================
// 过期剔除（gD）
// ============================================================================

/** `gD`（@51460-51486）：剔除过期证书；非自签发的收集到 `collectedForCross`。 */
export function dropExpiredCertificates(
  certs: readonly string[],
  now: number = Date.now(),
  collectedForCross?: Map<string, crypto.X509Certificate>,
  known?: KnownRootCache,
): string[] {
  const X509Certificate = crypto.X509Certificate;
  let expiredCount = 0;
  const kept = certs.filter((pem) => {
    const knownRoot = known?.knownRootOf(pem);
    if (knownRoot) {
      if (knownRoot.expires > now) return true;
      expiredCount++;
      return false;
    }
    try {
      const cert = new X509Certificate(pem);
      const validTo = new Date(cert.validTo).getTime();
      if (Number.isNaN(validTo) || validTo > now) {
        if (collectedForCross && !cert.checkIssued(cert) && !(cert.subject === cert.issuer && cert.verify(cert.publicKey))) {
          collectedForCross.set(pem, cert);
        }
        return true;
      }
      expiredCount++;
      return false;
    } catch {
      return true;
    }
  });
  if (expiredCount > 0) {
    logDebug(`CA certs: Dropped ${expiredCount} expired certificate(s) from system store`);
    if (reportCaTelemetryOnce("expired_dropped")) reportFeatureSad("ca_certs_load", "expired_dropped", { dropped_count: expiredCount });
  }
  return kept;
}

// ============================================================================
// 交叉证书环路剔除（Xwe/Jwe/a3/nCe/Ozt）
// ============================================================================

/** `Xwe`（@51487）：subjectKeyIdentifier OID 的 DER 头（0603551d0e）。 */
const SKI_OID_DER = Buffer.from("0603551d0e", "hex");

/** `Jwe`（@51488-51495）：在 DER 中找第二个 SKI 扩展并提取其值字节。 */
export function findSubjectKeyIdentifier(der: Buffer, spkiDer: Buffer): Buffer | undefined {
  const first = der.indexOf(spkiDer);
  const second = der.indexOf(SKI_OID_DER, first === -1 ? 0 : first + spkiDer.length);
  if (second === -1) return;
  const valueStart = second + SKI_OID_DER.length;
  const skip = der[valueStart] === 1 ? valueStart + 3 : valueStart;
  return der.subarray(valueStart, skip + 2 + (der[skip + 1] ?? 0));
}

/** `a3`（@51496-51504）：从 `node` 出发沿 `edges` BFS 的可达集合（含自身）。 */
export function reachableSetFrom<T>(node: T, edges: Map<T, T[]>): Set<T> {
  const seen = new Set<T>();
  const stack = [...(edges.get(node) ?? [])];
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next && !seen.has(next)) {
      seen.add(next);
      stack.push(...(edges.get(next) ?? []));
    }
  }
  return seen;
}

/** `nCe`（@51505-51511）：`cert` 是否由 `issuer` 签发且不指向 `exclude`。 */
export function issuesCrossCertificate(cert: crypto.X509Certificate, issuer: crypto.X509Certificate, exclude: crypto.X509Certificate): boolean {
  try {
    return (
      normalizeDistinguishedName(cert.issuer ?? "") === normalizeDistinguishedName(issuer.subject) &&
      cert.checkIssued(issuer) &&
      !cert.checkIssued(exclude) &&
      cert.verify(issuer.publicKey)
    );
  } catch {
    return false;
  }
}

/** `Ozt`（@51512-51684）：剔除与自带根同名的环路交叉证书。控制流忠实，消息逐字。 */
export function dropLoopedCrossCertificates(
  list: string[],
  expiredCollected: Map<string, crypto.X509Certificate>,
  extraPems: string[],
  servedCertificates: crypto.X509Certificate[],
): { list: string[]; alone: string[]; judged: CrossCertificateJudgement | undefined } {
  const untouched = { list, alone: list, judged: undefined as CrossCertificateJudgement | undefined };
  try {
    // 与自带根同名且自签发的清单成员（"单独根"）。
    const standalone = new Map<string, crypto.X509Certificate>();
    const bySubject = new Map<string, crypto.X509Certificate[]>();
    for (const pem of list) {
      const parsed = expiredCollected.get(pem);
      if (parsed && extractPemBlockRanges(pem).length === 1) {
        standalone.set(pem, parsed);
        const subjectKey = normalizeDistinguishedName(parsed.subject ?? "");
        bySubject.set(subjectKey, [...(bySubject.get(subjectKey) ?? []), parsed]);
      }
    }
    const now = Date.now();
    const issuerGraph = new Map<crypto.X509Certificate, crypto.X509Certificate[]>();
    for (const cert of standalone.values()) {
      issuerGraph.set(
        cert,
        (bySubject.get(normalizeDistinguishedName(cert.issuer ?? "")) ?? []).filter(
          (other) =>
            other !== cert && !(new Date(other.validTo).getTime() <= now) && cert.checkIssued(other),
        ),
      );
    }
    const loopRoots = [...standalone.values()].filter((cert) => Boolean(cert.subject) && reachableSetFrom(cert, issuerGraph).has(cert));
    if (loopRoots.length === 0) return { ...untouched, judged: { looping: [], dropped: [] } };
    const X509Certificate = crypto.X509Certificate;
    let unparseable = false;
    // 清单中非 standalone 的项 + NODE_EXTRA_CA_CERTS 追加的 PEM → 全部 X509 解析。
    const [others, extraParsed] = [list.filter((pem) => !standalone.has(pem)), extraPems].map((group) =>
      group.flatMap((pem) =>
        extractPemBlockRanges(pem).flatMap(([start, end]) => {
          try {
            return [new X509Certificate(pem.slice(start, end))];
          } catch {
            unparseable = true;
            return [];
          }
        }),
      ),
    );
    if (unparseable) {
      logDebug("CA certs: Left cross-certificates that loop in the system store: a certificate in the CA list does not parse");
      return untouched;
    }
    const everything = [...others, ...extraParsed, ...standalone.values()];
    const loopPairs: Array<{ cross: crypto.X509Certificate; root: crypto.X509Certificate }> = [];
    const dropSet = new Set<crypto.X509Certificate>();
    const keepForServerSet = new Set<crypto.X509Certificate>();
    for (const loopRoot of loopRoots) {
      try {
        const loopRootValidTo = new Date(loopRoot.validTo).getTime();
        const loopRootSpki = loopRoot.publicKey.export({ type: "spki", format: "der" });
        const loopRootSki = findSubjectKeyIdentifier(loopRoot.raw, loopRootSpki);
        const replacementRoot = others.find((candidate) => {
          if (
            candidate.subject !== loopRoot.subject ||
            !candidate.ca ||
            !(new Date(candidate.validFrom).getTime() <= now) ||
            !(new Date(candidate.validTo).getTime() > now) ||
            !(new Date(candidate.validTo).getTime() >= loopRootValidTo)
          ) {
            return false;
          }
          const candidateSpki = candidate.publicKey.export({ type: "spki", format: "der" });
          const candidateSki = findSubjectKeyIdentifier(candidate.raw, candidateSpki);
          return (
            candidateSpki.equals(loopRootSpki) &&
            (candidateSki === undefined || (loopRootSki !== undefined && candidateSki.equals(loopRootSki))) &&
            candidate.checkIssued(candidate) &&
            candidate.verify(candidate.publicKey)
          );
        });
        if (replacementRoot !== undefined) {
          loopPairs.push({ cross: loopRoot, root: replacementRoot });
          const subjectKey = normalizeDistinguishedName(loopRoot.subject);
          if (!everything.some((other) => other !== loopRoot && normalizeDistinguishedName(other.issuer ?? "") === subjectKey && other.checkIssued(loopRoot) && !other.checkIssued(replacementRoot))) {
            if (servedCertificates.some((servedCert) => issuesCrossCertificate(servedCert, loopRoot, replacementRoot))) {
              keepForServerSet.add(loopRoot);
            } else {
              dropSet.add(loopRoot);
            }
          }
        }
      } catch (error) {
        logDebug(
          `CA certs: Left a cross-certificate that loops in the system store (${`${loopRoot.subject}`.replaceAll("\n", ", ")}): ${error}`,
          { level: "error" },
        );
      }
    }
    // 追加 PEM 解析出的证书指纹集合（`v`，既用于"extra 也列出"豁免也用于成员筛选）。
    const extraParsedFingerprints = new Set(extraParsed.map((cert) => cert.fingerprint256));
    let keptForServer = 0;
    let droppedForLoop = 0;
    if (keepForServerSet.size > 0) {
      // keepForServerSet 成员与其签发者构成环路 → 判定"服务器链真的需要"。
      const members = [
        ...[...standalone.values()].filter((cert) => !keepForServerSet.has(cert) && (!dropSet.has(cert) || extraParsedFingerprints.has(cert.fingerprint256))),
        ...extraParsed.filter((cert) => !cert.checkIssued(cert)),
        ...keepForServerSet,
      ];
      const issuerMap = new Map<crypto.X509Certificate, crypto.X509Certificate[]>();
      for (const cert of members) {
        issuerMap.set(
          cert,
          members.filter(
            (other) =>
              other !== cert &&
              !(new Date(other.validTo).getTime() <= now) &&
              normalizeDistinguishedName(other.subject ?? "") === normalizeDistinguishedName(cert.issuer ?? "") &&
              cert.checkIssued(other),
          ),
        );
      }
      for (const cert of keepForServerSet) {
        const reachable = reachableSetFrom(cert, issuerMap);
        if (members.some((other) => other !== cert && reachable.has(other) && reachableSetFrom(other, issuerMap).has(cert))) {
          droppedForLoop++;
          dropSet.add(cert);
        } else {
          keptForServer++;
        }
      }
    }
    if (droppedForLoop > 0) {
      logDebug(
        `CA certs: Did not keep ${droppedForLoop} cross-certificate(s) for a server's certificate chain that needs them: another member of the same loop stays in the list or is also named by a server's certificate, and keeping both would bring the loop back. CLAUDE_CODE_DISABLE_LOOPED_CROSS_CERT_DROP=1 keeps them all.`,
      );
    }
    if (keptForServer > 0) {
      logDebug(
        `CA certs: Kept ${keptForServer} cross-certificate(s) that loop in the system store: a server's certificate chain needs them (the root with the same name and key is not the issuer it names)`,
      );
      if (reportCaTelemetryOnce("cross_loop_server_kept")) reportFeatureSad("ca_certs_load", "cross_loop_server_kept", { kept_count: keptForServer });
    }
    const finalDropSet = new Set([...dropSet].filter((cert) => !extraParsedFingerprints.has(cert.fingerprint256)));
    const judged: CrossCertificateJudgement = { looping: loopPairs, dropped: loopPairs.filter(({ cross }) => finalDropSet.has(cross)) };
    if (dropSet.size === 0) return { list, alone: list, judged };
    if (finalDropSet.size < dropSet.size) {
      logDebug(
        `CA certs: Kept ${dropSet.size - finalDropSet.size} cross-certificate(s) that certify each other in a loop in the system store: NODE_EXTRA_CA_CERTS lists them too`,
      );
    }
    if (finalDropSet.size > 0) {
      logDebug(
        `CA certs: Dropped ${finalDropSet.size} cross-certificate(s) from system store that certify each other in a loop beside their root: ${[...finalDropSet]
          .map((cert) => `${cert.subject}`.replaceAll("\n", ", "))
          .join("; ")}`,
      );
      if (reportCaTelemetryOnce("cross_loop_dropped")) reportFeatureSad("ca_certs_load", "cross_loop_dropped", { dropped_count: finalDropSet.size });
    }
    const withoutAll = list.filter((pem) => {
      const parsed = standalone.get(pem);
      return !parsed || !dropSet.has(parsed);
    });
    return {
      list:
        finalDropSet.size === dropSet.size
          ? withoutAll
          : list.filter((pem) => {
              const parsed = standalone.get(pem);
              return !parsed || !finalDropSet.has(parsed);
            }),
      alone: withoutAll,
      judged,
    };
  } catch (error) {
    logDebug(`CA certs: Left the system store's certificates as they are: ${error}`, { level: "error" });
    return untouched;
  }
}

// ============================================================================
// PEM 块 / 拒绝名单匹配（Vb/l3/Qwe/u3/rCe/oCe）
// ============================================================================

/** `Vb`（@51786-51811）：提取文本中全部 PEM 块的 [start, end) 区间。 */
export function extractPemBlockRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  let beginIndex = text.indexOf("-----BEGIN ");
  let endIndex = text.indexOf("-----END ");
  let openStart = -1;
  while (endIndex !== -1) {
    if (beginIndex !== -1 && beginIndex < endIndex) {
      openStart = beginIndex;
      beginIndex = text.indexOf("-----BEGIN ", beginIndex + 1);
      continue;
    }
    const tail = text.slice(endIndex, endIndex + 80);
    const dashEnd = tail.indexOf("-----", 9);
    if (dashEnd === -1 || tail.slice(0, dashEnd).includes("\n")) {
      endIndex = text.indexOf("-----END ", endIndex + 1);
      continue;
    }
    const blockEnd = endIndex + dashEnd + 5;
    if (openStart !== -1) {
      ranges.push([openStart, blockEnd]);
      openStart = -1;
    }
    endIndex = text.indexOf("-----END ", blockEnd);
  }
  return ranges;
}

/** `l3`（@51812）：嵌套剥离最大深度。 */
export const MAX_BLOCK_NESTING = 8;

/** `Qwe`（@51813-51815）：来源为 NODE_EXTRA_CA_CERTS 时告警追加 "(the whole file)"。 */
function sourceScopeSuffix(source: string): string {
  return source === "NODE_EXTRA_CA_CERTS" ? " (the whole file)" : "";
}

/** `u3`（@51816-51831）：blocked 证书一次性 console.error 告警（5 类消息逐字）。 */
function warnBlockedCertificateOnce(kind: "block" | "file" | "damaged" | "nested" | "selfNamed", fingerprint: string, warned: Set<string>): void {
  const key = `${kind}:${fingerprint}`;
  if (warned.has(key)) return;
  warned.add(key);
  const message = {
    block:
      "Claude Code ignored a block in the NODE_EXTRA_CA_CERTS file: the block holds a root certificate on the CLI's deny list, in a form Claude Code could not read. The other certificates in the file are still used.",
    file: "Claude Code ignored all of the NODE_EXTRA_CA_CERTS file: it holds a root certificate on the CLI's deny list, in a form Claude Code could not read. Run Claude Code with --debug to write its SHA-256 fingerprint to the debug log, then remove that certificate from the file.",
    damaged:
      "Claude Code used only the plain certificates it could read in full from the NODE_EXTRA_CA_CERTS file: the file holds a damaged copy of a root certificate on the CLI's deny list, such as one missing its END line. Run Claude Code with --debug to write its SHA-256 fingerprint to the debug log, then remove that copy from the file.",
    nested:
      "Claude Code ignored all of the NODE_EXTRA_CA_CERTS file: it holds root certificates on the CLI's deny list nested too deeply to cut out. Remove them so the rest of the file is used.",
    selfNamed: `Claude Code ignored the certificate with SHA-256 fingerprint ${fingerprint} in the NODE_EXTRA_CA_CERTS file: it names itself as its issuer, but Claude Code could not confirm that its own key signed it. Run Claude Code with --debug to write the cause to the debug log. If you trust that certificate, set CLAUDE_CODE_DISABLE_SELF_NAMED_CERT_DROP=1, which keeps every such certificate.`,
  }[kind];
  console.error(message);
}

/** `rCe`（@51832-51837）：PEM 文本去掉头尾与空白后是否逐字节编码同一 DER。 */
function pemEncodesCertificate(pem: string, cert: crypto.X509Certificate): boolean {
  if (!pem.includes("-----BEGIN TRUSTED CERTIFICATE-----")) return false;
  const body = pem.slice(pem.indexOf("-----", 5) + 5, pem.lastIndexOf("-----END"));
  const der = Buffer.from(body.replace(/[^A-Za-z0-9+/]/g, ""), "base64");
  const raw = cert.raw;
  return der.length > raw.length && der.subarray(0, raw.length).equals(raw);
}

/** `oCe`（@51838-51853）：bundled 根 → [{ base64(裁到 3 的倍数), hash }]（跳过拒绝名单）。 */
export function hashBundledRoots(roots: readonly string[], known?: KnownRootCache): Array<{ base64: string; hash: string }> {
  const X509Certificate = crypto.X509Certificate;
  const createHash = crypto.createHash;
  return roots.flatMap((pem) => {
    const knownHash = known?.knownRootOf(pem)?.hashes.certificate ?? known?.ofBundledRoot.get(pem);
    if (knownHash !== undefined && !DENY_LIST.certificates.has(knownHash)) return [];
    let raw: Buffer;
    try {
      raw = new X509Certificate(pem).raw;
    } catch (error) {
      logDebug(`CA certs: A bundled root does not parse: ${error}`, { level: "error" });
      return [];
    }
    const hash = createHash("sha256").update(raw).digest("hex");
    known?.ofBundledRoot.set(pem, hash);
    if (!DENY_LIST.certificates.has(hash)) return [];
    return [{ base64: raw.subarray(0, raw.length - (raw.length % 3)).toString("base64"), hash }];
  });
}

// ============================================================================
// blocked 证书过滤（hD）
// ============================================================================

/** `hD`（@51854-51999）：从 CA 文本中剥离/拒绝名单化 blocked 证书（嵌套剥离 ≤8 层）。控制流忠实。 */
export function filterBlockedCertificates(
  entries: Array<{ pem: string; source: CaSource }>,
  servedRoots: Array<{ base64: string; hash: string }>,
  denyList: { certificates: ReadonlySet<string>; keys: ReadonlySet<string> } = DENY_LIST,
  warnedFingerprints: Set<string> = new Set(),
  known?: KnownRootCache,
): string[] {
  const X509Certificate = crypto.X509Certificate;
  const createHash = crypto.createHash;
  const createPublicKey = crypto.createPublicKey;
  const sha256Hex = (data: Buffer | string): string => createHash("sha256").update(data).digest("hex");
  const parseCert = (pem: string): crypto.X509Certificate | undefined => {
    try {
      return new X509Certificate(pem);
    } catch {
      return undefined;
    }
  };
  // `u`：块文本中含 served root 的 base64 即命中（返回 {hash}）。
  const findServedRootInText = (blockText: string, roots = servedRoots): { hash: string } | undefined => {
    const compact = blockText.replace(/\s+/g, "");
    return roots.find(({ base64 }) => compact.includes(base64));
  };
  // `d`：证书 → {certificate, key, keyReadThrew}（key 经 JWK 往返稳定化）。
  const hashesFor = (cert: crypto.X509Certificate): CertificateHashes => {
    const certificateHash = sha256Hex(cert.raw);
    let keyReadThrew = false;
    try {
      let publicKey = cert.publicKey;
      try {
        publicKey = createPublicKey({ key: publicKey.export({ format: "jwk" }), format: "jwk" });
      } catch {
        keyReadThrew = true;
      }
      return { certificate: certificateHash, key: sha256Hex(publicKey.export({ type: "spki", format: "der" })), keyReadThrew };
    } catch {
      return { certificate: certificateHash, key: undefined, keyReadThrew: true };
    }
  };
  // `p`：hashes 是否命中拒绝名单。
  const denyHashes = (hashes: CertificateHashes, list: { certificates: ReadonlySet<string>; keys: ReadonlySet<string> }): string | undefined =>
    list.certificates.has(hashes.certificate) || (hashes.key !== undefined && (list.keys.has(hashes.key) || DENY_LIST_EXTRA_KEYS.has(hashes.key)))
      ? hashes.certificate
      : undefined;
  const denyPem = (pem: string, list: { certificates: ReadonlySet<string>; keys: ReadonlySet<string> }): string | undefined => {
    const parsed = parseCert(pem);
    return parsed ? denyHashes(hashesFor(parsed), list) : undefined;
  };
  // `m`：在"不可读块"中按 DER 长度前缀裁剪，找被拒绝的证书。
  const findBlockedInUnreadable = (blockText: string): string | undefined => {
    const body = blockText.slice(blockText.indexOf("-----", 5) + 5, blockText.lastIndexOf("-----END"));
    const der = Buffer.from(body.replace(/[^A-Za-z0-9+/]/g, ""), "base64");
    if (der[0] !== 48 || der.length < 2) return undefined;
    const longForm = (der[1] & 128) !== 0;
    const lengthBytes = longForm ? der[1] & 127 : 0;
    if ((longForm && (lengthBytes === 0 || lengthBytes > 4)) || der.length < 2 + lengthBytes) return undefined;
    const contentLength = longForm ? der.readUIntBE(2, lengthBytes) : der[1];
    if (2 + lengthBytes + contentLength > der.length) return undefined;
    const candidate = der.subarray(0, 2 + lengthBytes + contentLength);
    const hash = sha256Hex(candidate);
    if (DENY_LIST.certificates.has(hash)) return hash;
    let parsed: crypto.X509Certificate;
    try {
      parsed = new X509Certificate(candidate);
    } catch {
      return undefined;
    }
    return denyHashes(hashesFor(parsed), DENY_LIST);
  };
  const kept: string[] = [];
  for (const { pem, source } of entries) {
    const isExtraCaFile = source === "NODE_EXTRA_CA_CERTS" && denyList === DENY_LIST;
    const entryKnownRoot = known?.knownRootOf(pem);
    let text = pem;
    let iteration = 0;
    let hadDamaged = false;
    const reEncoded = new Set<string>();
    for (; iteration <= MAX_BLOCK_NESTING; iteration++) {
      const removals: string[] = [];
      let cutStart = 0;
      let prevEnd = 0;
      let changed = false;
      for (const [blockStart, blockEnd] of extractPemBlockRanges(text)) {
        const blockText = text.slice(blockStart, blockEnd);
        const blockHash = known && sha256Hex(blockText);
        const knownHashes = entryKnownRoot?.hashes ?? (blockHash === undefined ? undefined : known?.ofBlock.get(blockHash));
        const blockDenied = knownHashes !== undefined && !denyHashes(knownHashes, DENY_LIST);
        if (blockDenied && entryKnownRoot && known && blockHash !== undefined && known.ofBlock.size < OF_BLOCK_CACHE_LIMIT) {
          known.ofBlock.set(blockHash, entryKnownRoot.hashes);
        }
        const parsed = blockDenied ? undefined : parseCert(blockText);
        let note: string | undefined;
        if (parsed) {
          const hashes = hashesFor(parsed);
          if (known && blockHash !== undefined && !hashes.keyReadThrew && known.ofBlock.size < OF_BLOCK_CACHE_LIMIT) {
            known.ofBlock.set(blockHash, hashes);
          }
          const denied = denyHashes(hashes, DENY_LIST);
          if (denied && !denyHashes(hashes, denyList)) {
            const isTrustedBlock = blockText.startsWith("-----BEGIN TRUSTED");
            if (!isTrustedBlock) reEncoded.add(parsed.toString());
            note = isTrustedBlock
              ? `Left certificate ${denied} from ${source} out of the list for hosts that aren't ours: it is in a TRUSTED CERTIFICATE block, which the runtime does not load`
              : `Re-encoded certificate ${denied} from ${source}: the list for hosts that aren't ours trusts it, and its original text could stop that list from loading`;
          } else if (denied) {
            note = `Dropped blocked certificate ${denied} from ${source}`;
          }
        } else if (!blockDenied) {
          const blockedHash = findServedRootInText(blockText)?.hash ?? findBlockedInUnreadable(blockText);
          if (blockedHash) {
            hadDamaged = true;
            note = `Dropped an unreadable block from ${source}: the block contains blocked certificate ${blockedHash}`;
          }
        }
        const removeEnd = Math.max(blockStart, prevEnd);
        prevEnd = blockEnd;
        if (note && removeEnd >= cutStart) {
          logDebug(`CA certs: ${note}`);
          removals.push(text.slice(cutStart, removeEnd));
          cutStart = blockEnd;
          changed = true;
        }
      }
      if (!changed) break;
      removals.push(text.slice(cutStart));
      text = removals.join("");
    }
    if (iteration > MAX_BLOCK_NESTING) {
      logDebug(`CA certs: Ignored an entry from ${source}${sourceScopeSuffix(source)}: blocked certificates are nested in it more than ${MAX_BLOCK_NESTING} deep`);
      if (isExtraCaFile) warnBlockedCertificateOnce("nested", sha256Hex(pem), warnedFingerprints);
      continue;
    }
    const outsideBlocked = findServedRootInText(text);
    const reencodedPlain = outsideBlocked
      ? [
          ...reEncoded,
          ...(text.includes("\x00")
            ? []
            : extractPemBlockRanges(text).flatMap(([blockStart, blockEnd], index, all) => {
                const blockText = text.slice(blockStart, blockEnd);
                const parsed =
                  blockStart >= (all[index - 1]?.[1] ?? 0) &&
                  (blockStart === 0 || text[blockStart - 1] === "\n") &&
                  /^(\r?\n|$)/.test(text.slice(blockEnd, blockEnd + 2)) &&
                  !blockText.startsWith("-----BEGIN TRUSTED")
                    ? parseCert(blockText)
                    : undefined;
                return parsed && !pemEncodesCertificate(blockText, parsed) && !denyPem(blockText, denyList) ? [parsed.toString().trim()] : [];
              })),
        ]
      : [];
    const hasAnyReadableBlock = (): boolean => extractPemBlockRanges(text).some(([blockStart, blockEnd]) => parseCert(text.slice(blockStart, blockEnd)) !== undefined);
    const keep = outsideBlocked ? reencodedPlain.length > 0 : iteration === 0 || reEncoded.size > 0 || hasAnyReadableBlock();
    if (outsideBlocked) {
      logDebug(
        `CA certs: ${source}${sourceScopeSuffix(source)} holds blocked certificate ${outsideBlocked.hash} outside any block; ${
          keep ? `kept only the ${reencodedPlain.length} certificate(s) in it that parse, re-encoded` : "ignored it"
        }`,
      );
    }
    if (isExtraCaFile && (outsideBlocked || hadDamaged)) {
      warnBlockedCertificateOnce(keep ? (outsideBlocked ? "damaged" : "block") : "file", sha256Hex(pem), warnedFingerprints);
    }
    if (keep) {
      kept.push(
        outsideBlocked
          ? reencodedPlain.join("\n")
          : reEncoded.size > 0
            ? [...reEncoded, ...(hasAnyReadableBlock() ? [text.trim()] : [])].join("\n")
            : text,
      );
    }
  }
  return kept;
}

// ============================================================================
// 严格组装（iCe）与 DN 归一（uu）
// ============================================================================

/** `iCe`（@52000-52018）：严格组装 CA 清单（bundled 回退 + 三类抛错，消息逐字）。 */
export function buildCaListStrict(
  entries: Array<{ pem: string; source: CaSource }>,
  runtimeRoots: readonly string[],
  denyList: { certificates: ReadonlySet<string>; keys: ReadonlySet<string> } = DENY_LIST,
  precomputedServedRoots?: Array<{ base64: string; hash: string }>,
  warnedFingerprints: Set<string> = new Set(),
  known?: KnownRootCache,
): string[] {
  const servedRoots = precomputedServedRoots ?? hashBundledRoots(runtimeRoots, known);
  const filtered = filterBlockedCertificates(entries, servedRoots, denyList, warnedFingerprints, known);
  if (filtered.length > 0) return filtered;
  const bundledEntries = runtimeRoots.map((pem): CaEntry => ({ pem, source: "bundled" }));
  const fromBundled = filterBlockedCertificates(bundledEntries, servedRoots, denyList, undefined, known);
  if (fromBundled.length > 0) return fromBundled;
  if (runtimeRoots.length === 0 && entries.length === 0) {
    throw Error(
      "No certificate authority to trust: no usable CA certificate was found (none could be read, every one had expired, or the claude-code-server host handed none), and this runtime has no built-in root certificates. Check the CA files this process reads (SSL_CERT_FILE, SSL_CERT_DIR) and CLAUDE_CODE_CERT_STORE; NODE_EXTRA_CA_CERTS only adds to those and does not count on its own.",
    );
  }
  if (runtimeRoots.length === 0) {
    throw Error(
      "No certificate authority to trust: every CA certificate found is on the CLI's deny list, and this runtime has no built-in root certificates. Add a certificate authority that is not on the deny list to the CA files (SSL_CERT_FILE, SSL_CERT_DIR).",
    );
  }
  throw Error("No root certificates are left to trust: every root built into this runtime is on the CLI's deny list. Update Claude Code.");
}

/** `uu`（@52019-52033）：DN 字符串归一（行内多值排序拼接）。 */
export function normalizeDistinguishedName(dn: string): string {
  return dn
    .split("\n")
    .map((line) =>
      line
        .split(" + ")
        .map((token) => token.replace(/\\0[9a-d]|[\s\\]/gi, "").toLowerCase())
        .sort()
        .join("+"),
    )
    .join("");
}

// ============================================================================
// 自签名剔除（Nzt/Mzt/sCe）
// ============================================================================

/** `Nzt`（@52034-52050）：自签发校验（标准 verify 失败时手工 RSA 验签）。 */
function selfSignedByManualRsaVerify(cert: crypto.X509Certificate): boolean {
  const publicKey = cert.publicKey;
  if (cert.verify(publicKey)) return true;
  const raw = cert.raw;
  const modulusBytes = Math.ceil((publicKey.asymmetricKeyDetails?.modulusLength ?? 0) / 8);
  if (!modulusBytes || raw[1] !== 130 || raw[5] !== 130) return false;
  const tbsEnd = 8 + raw.readUInt16BE(6);
  const lengthFieldSize = modulusBytes < 127 ? 3 : modulusBytes < 255 ? 4 : 5;
  if (raw[tbsEnd + 1] > 127 || tbsEnd + 2 + raw[tbsEnd + 1] + lengthFieldSize + modulusBytes !== raw.length) return false;
  const { constants, verify } = crypto;
  const tbs = raw.subarray(4, tbsEnd);
  const signature = raw.subarray(-modulusBytes);
  return ["md5", "sha1", "sha256", "sha384", "sha512"].some(
    (algorithm) =>
      verify(algorithm, tbs, publicKey, signature) ||
      verify(algorithm, tbs, { key: publicKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_AUTO }, signature),
  );
}

/** 自签名剔除的块内条目（`sCe` 内部 `a` 产物的 listed 形状）。 */
interface ListedCertificate {
  certificate: crypto.X509Certificate;
  subject: string;
  issuer: string;
  anchor: boolean;
  kept: boolean;
  unconfirmed: string | undefined;
}

/** `Mzt`（@52051-52060）：`issuer` 是否为 `target`（自名证书）的签发方。 */
function issuesSelfNamedCertificate(issuer: ListedCertificate, target: ListedCertificate): boolean {
  const selfNamed = target.subject === target.issuer;
  try {
    return (
      issuer !== target &&
      issuer.subject === target.issuer &&
      (!selfNamed || issuer.certificate.ca) &&
      target.certificate.verify(issuer.certificate.publicKey)
    );
  } catch {
    return false;
  }
}

/** `sCe`（@52061-52146）：剔除"自名 issuer 但无法确证自签"的证书。控制流忠实，消息逐字。 */
export function dropSelfNamedCertificates(
  pems: string[],
  onDrop?: (pem: string, fingerprint: string) => void,
  known?: KnownRootCache,
): { kept: string[]; dropped: number } {
  const X509Certificate = crypto.X509Certificate;
  const disableSelfNamedDrop = Boolean(envBool("CLAUDE_CODE_DISABLE_SELF_NAMED_CERT_DROP"));
  if (disableSelfNamedDrop) {
    logDebug("CA certs: CLAUDE_CODE_DISABLE_SELF_NAMED_CERT_DROP is set: a certificate whose subject and issuer names match stays, whoever signed it", {
      level: "warn",
    });
  }
  const runtimeRootBodies = new Set(nodeTls.rootCertificates.map((pem) => pem.replace(/-----[A-Z ]+-----|\s/g, "")));
  const listBlocks = (pem: string): Array<{ start: number; end: number; listed?: ListedCertificate; trustData: boolean }> =>
    extractPemBlockRanges(pem).map(([start, end]) => {
      const blockText = pem.slice(start, end);
      try {
        const cert = new X509Certificate(blockText);
        const subject = normalizeDistinguishedName(cert.subject ?? "");
        const issuer = normalizeDistinguishedName(cert.issuer ?? "");
        const trustedEncoding = pemEncodesCertificate(blockText, cert);
        const knownFingerprint = KNOWN_ROOT_SHA256_FINGERPRINTS.has(cert.fingerprint256);
        const anchored = trustedEncoding || knownFingerprint;
        let unconfirmed: string | undefined;
        if (!anchored && subject === issuer) {
          try {
            const confirmed = disableSelfNamedDrop || runtimeRootBodies.has(cert.raw.toString("base64")) || selfSignedByManualRsaVerify(cert);
            unconfirmed = confirmed ? undefined : "its own key did not sign it, or signed it in a form that Claude Code cannot check";
            return { start, end, listed: { certificate: cert, subject, issuer, anchor: confirmed, kept: confirmed, unconfirmed }, trustData: trustedEncoding };
          } catch (error) {
            unconfirmed = `whether its own key signed it could not be checked (${error}), most likely because the runtime cannot read that key, and then TLS can verify nothing under it either`;
            return { start, end, listed: { certificate: cert, subject, issuer, anchor: false, kept: false, unconfirmed }, trustData: trustedEncoding };
          }
        }
        return { start, end, listed: { certificate: cert, subject, issuer, anchor: anchored, kept: anchored, unconfirmed }, trustData: trustedEncoding };
      } catch {
        return { start, end, listed: undefined, trustData: false };
      }
    });
  const perEntry = pems.map((pem) => (known?.knownRootOf(pem) ? undefined : listBlocks(pem)));
  if (!perEntry.some((blocks) => blocks?.some((block) => block.listed?.anchor === false))) {
    return { kept: [...pems], dropped: 0 };
  }
  const allBlocks = perEntry.map((blocks, index) => blocks ?? listBlocks(pems[index]));
  const listed = allBlocks.flat().flatMap((block) => block.listed ?? []);
  const issuersOf = new Map<ListedCertificate, ListedCertificate[]>(listed.filter((item) => !item.anchor).map((item) => [item, listed.filter((other) => issuesSelfNamedCertificate(other, item))]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [item, issuers] of issuersOf) {
      if (!item.kept && issuers.some((issuer) => issuer.kept)) {
        item.kept = true;
        changed = true;
      }
    }
  }
  const droppedCount = countWhere(listed, (item) => !item.kept);
  if (droppedCount === 0 || droppedCount === listed.length) return { kept: [...pems], dropped: 0 };
  const kept = pems.flatMap((pem, index) => {
    const blocks = allBlocks[index];
    if (blocks.every((block) => block.listed?.kept !== false)) return [pem];
    if (!blocks.some((block) => block.listed?.kept)) return blocks.some((block) => block.listed) ? [] : [pem];
    const gaps = blocks.map((block, position) => pem.slice(blocks[position - 1]?.end ?? 0, block.start));
    if (
      !(
        blocks.every(
          (block, position) =>
            block.start >= (blocks[position - 1]?.end ?? 0) && /(^|\n)$/.test(gaps[position]) && /^(\r?\n|$)/.test(pem.slice(block.end, block.end + 2)),
        ) &&
        blocks.every((block) => block.listed && !block.trustData) &&
        !pem.includes("\x00") &&
        [...gaps, pem.slice(blocks.at(-1)!.end)].every((segment) => /^[\t\r\n\x20-\x7e]*$/.test(segment) && !segment.includes("-----"))
      )
    ) {
      for (const block of blocks) if (block.listed) block.listed.kept = true;
      return [pem];
    }
    return [blocks.filter((block) => block.listed?.kept !== false).map((block) => pem.slice(block.start, block.end)).join("\n")];
  });
  allBlocks.forEach((blocks, index) => {
    for (const { listed: item } of blocks) {
      if (item?.unconfirmed && !item.kept) {
        const { fingerprint256, subject } = item.certificate;
        logDebug(
          `CA certs: Dropped the certificate with SHA-256 fingerprint ${fingerprint256} and subject ${JSON.stringify(subject ?? "")}: it names itself as its issuer, but ${item.unconfirmed}, and no CA that chains to a root in the list signed it. CLAUDE_CODE_DISABLE_SELF_NAMED_CERT_DROP=1 keeps every such certificate.`,
          { level: "error" },
        );
        onDrop?.(pems[index], fingerprint256);
      }
    }
  });
  return { kept, dropped: countWhere(listed, (item) => !item.kept) };
}

// ============================================================================
// 组装（aCe/Uzt/Fzt/eCe/$zt/Bzt）
// ============================================================================

/** `aCe`（@52147-52155）：bundled + system（+extra）条目 → 严格组装 + 自签名剔除。 */
export function buildRuntimeCertificateList(input: {
  runtime: readonly string[];
  system: readonly string[];
  extraCertsFile?: string;
}): string[] {
  const entries: CaEntry[] = [
    ...input.runtime.map((pem): CaEntry => ({ pem, source: "bundled" })),
    ...dropExpiredCertificates(input.system).map((pem): CaEntry => ({ pem, source: "system" })),
  ];
  if (input.extraCertsFile !== undefined) entries.push({ pem: input.extraCertsFile, source: "NODE_EXTRA_CA_CERTS" });
  return dropSelfNamedCertificates(dedupe(buildCaListStrict(entries, nodeTls.rootCertificates))).kept;
}

/** `Uzt`（@52156-52251）：按 store 选择组装最终 CA 清单。控制流忠实，消息逐字。 */
function assembleCaList(state: HostCaState, disableSelfNamedDrop: boolean, denyList: { certificates: ReadonlySet<string>; keys: ReadonlySet<string> }): AssembledCaList {
  const stores = resolveCertStores();
  const extraPath = envRaw("NODE_EXTRA_CA_CERTS");
  const wantsBundled = stores.includes("bundled");
  const wantsSystem = stores.includes("system");
  const refusesBundledFallback = !wantsBundled && state.refusesBundledFallback;
  logDebug(`CA certs: stores=${stores.join(",")}, extraCertsPath=${extraPath}`);
  const tls = nodeTls;
  const known = knownHashesForHost(state);
  const bundledRoots: readonly string[] = known?.readBundledRoots() ?? tls.rootCertificates;
  // 旧运行时可能没有 getCACertificates（原实现同样做存在性判定）。
  const getCACertificates = (tls as Omit<typeof tls, "getCACertificates"> & { getCACertificates?: (type?: "default" | "system" | "bundled" | "extra") => string[] }).getCACertificates;
  if (!wantsBundled && wantsSystem && !getCACertificates) {
    logDebug(`CA certs: stores=system but system CA API unavailable${refusesBundledFallback ? "" : ", using bundled roots"}`);
    if (reportCaTelemetryOnce("system_api_unavailable")) reportFeatureSad("ca_certs_load", "system_api_unavailable");
  }
  const entries: CaEntry[] = [];
  let systemUnavailableReason = "every certificate in the system CA store is expired or on the deny list";
  const pushEntries = (source: CaSource, pems: readonly string[]): void => {
    for (const pem of pems) entries.push({ pem, source });
  };
  let extraCertificates: string[] = [];
  let appendedExtraCerts = false;
  let appendedExtraPems: string[] = [];
  const expiredCollected = new Map<string, crypto.X509Certificate>();
  if (wantsBundled) {
    pushEntries("bundled", bundledRoots);
    logDebug(`CA certs: Loaded ${bundledRoots.length} bundled root certificates`);
  }
  if (wantsSystem) {
    try {
      const systemCerts = known ? known.readSystemStore() : getCACertificates?.("system");
      if (systemCerts && systemCerts.length > 0) {
        const current = dropExpiredCertificates(systemCerts, Date.now(), expiredCollected, known);
        pushEntries("system", current);
        logDebug(`CA certs: Loaded ${current.length} system CA certificates`);
      } else {
        logDebug(`CA certs: system store ${getCACertificates ? "returned empty" : "unavailable"}`);
        systemUnavailableReason = getCACertificates
          ? "the system CA store is empty: check that this process can read its CA files (SSL_CERT_FILE, SSL_CERT_DIR, or the system's default paths)"
          : "the runtime has no system CA store";
        if (!wantsBundled && !refusesBundledFallback) pushEntries("bundled", bundledRoots);
      }
    } catch (error) {
      logDebug(`CA certs: Failed to load system CA certificates: ${error}`, { level: "error" });
      if (reportCaTelemetryOnce("system_store_failed")) reportFeatureSad("ca_certs_load", "system_store_failed");
      systemUnavailableReason = "reading the system CA store failed";
      if (!wantsBundled && !refusesBundledFallback) pushEntries("bundled", bundledRoots);
    }
  }
  const servedRoots = hashBundledRoots(bundledRoots, known);
  const storeList = refusesBundledFallback
    ? filterBlockedCertificates(entries, servedRoots, denyList, state.warnedExtraCerts, known)
    : buildCaListStrict(entries, bundledRoots, denyList, servedRoots, state.warnedExtraCerts, known);
  if (storeList.length === 0) {
    throw new TelemetrySafeError(
      `No certificate authority to trust: CLAUDE_CODE_CERT_STORE=system (or NODE_OPTIONS --use-system-ca or --use-openssl-ca) leaves out the runtime's bundled roots, and ${systemUnavailableReason}. NODE_EXTRA_CA_CERTS only adds to the store; it does not count on its own.`,
      "No certificate authority to trust",
    );
  }
  if (extraPath && state.extraCACerts?.path === extraPath) {
    const extraContent = state.extraCACerts.content;
    const trustedSet = new Set(storeList.map((pem) => pem.trim()));
    const alreadyTrusted = extraContent
      .replace(/^\n{1,2}|\n{1,2}$/g, "")
      .split(/\n{1,2}(?=-----BEGIN CERTIFICATE-----)/)
      .every((block) => trustedSet.has(block));
    extraCertificates = alreadyTrusted
      ? []
      : filterBlockedCertificates([{ pem: extraContent, source: "NODE_EXTRA_CA_CERTS" }], servedRoots, denyList, state.warnedExtraCerts, known);
    appendedExtraPems = alreadyTrusted ? [extraContent] : extraCertificates;
    appendedExtraCerts = alreadyTrusted || extraCertificates.length > 0;
    logDebug(
      appendedExtraCerts
        ? `CA certs: Appended extra certificates from NODE_EXTRA_CA_CERTS (${extraPath})${alreadyTrusted ? ": all of them were already trusted from the CA store, so each is listed once" : ""}`
        : `CA certs: Nothing from NODE_EXTRA_CA_CERTS (${extraPath}) is left to append`,
    );
  }
  const now = Date.now();
  const served = state.servedCertificates.filter((cert) => !(new Date(cert.validFrom).getTime() > now) && new Date(cert.validTo).getTime() > now);
  const judged =
    disableSelfNamedDrop || envBool("CLAUDE_CODE_DISABLE_LOOPED_CROSS_CERT_DROP") === true
      ? { list: storeList, alone: storeList, judged: undefined }
      : dropLoopedCrossCertificates(storeList, expiredCollected, appendedExtraPems, served);
  const combined = dedupe([...judged.list, ...extraCertificates]);
  let selfNamedDropped = 0;
  const selfNamedResult = disableSelfNamedDrop
    ? { kept: combined, dropped: 0 }
    : dropSelfNamedCertificates(
        combined,
        (pem, fingerprint) => {
          selfNamedDropped++;
          if (appendedExtraPems.some((extra) => extra.includes(pem.trim()))) {
            warnBlockedCertificateOnce("selfNamed", fingerprint, state.warnedExtraCerts);
          }
        },
        known,
      );
  return {
    list: selfNamedResult.kept,
    dropped: selfNamedResult.dropped,
    selfNamedDropped,
    storeCerts: judged.alone,
    appendedExtraCerts,
    wantsBundled,
    wantsSystem,
    judged: judged.judged,
    served,
  };
}

/** `Fzt`（@52252-52290）：刷新（memoize 主体）。控制流忠实。 */
function refreshCertificates(state: HostCaState, disableSelfNamedDrop: boolean): string[] {
  state.trustOverrideSeen ||= hasTrustOverrideEnv();
  state.storeCertificates = undefined;
  const extraPath = envRaw("NODE_EXTRA_CA_CERTS");
  if (extraPath && state.extraCACerts?.path !== extraPath) {
    try {
      const content = nodeFs.readFileSync(extraPath, { encoding: "utf8" });
      state.extraCACerts = { path: extraPath, content };
    } catch (error) {
      logDebug(`CA certs: Failed to read NODE_EXTRA_CA_CERTS file (${extraPath}): ${error}`, { level: "error" });
      if (reportCaTelemetryOnce("read_failed")) reportFeatureBad("ca_certs_load", "read_failed");
    }
  }
  const assembled = assembleCaList(state, disableSelfNamedDrop, DENY_LIST);
  const { list, dropped, selfNamedDropped, storeCerts, appendedExtraCerts, wantsBundled, wantsSystem, judged, served } = assembled;
  if (judged !== undefined) {
    state.droppedCrossCertificates = judged.dropped;
    state.servedCertificates = served.filter((cert) => judged.looping.some(({ cross, root }) => issuesCrossCertificate(cert, cross, root)));
  } else {
    state.droppedCrossCertificates = [];
  }
  if (dropped > 0) {
    logDebug(`CA certs: Dropped ${dropped} certificate(s) that do not chain to a root in the CA list`);
    if (selfNamedDropped > 0 && reportCaTelemetryOnce("self_named_dropped")) {
      reportFeatureSad("ca_certs_load", "self_named_dropped", { dropped_count: selfNamedDropped });
    }
    if (dropped > selfNamedDropped && reportCaTelemetryOnce("issuer_missing_dropped")) {
      reportFeatureSad("ca_certs_load", "issuer_missing_dropped", { dropped_count: dropped - selfNamedDropped });
    }
  }
  state.storeCertificates = appendedExtraCerts ? dedupe(storeCerts) : list;
  if (!appendedExtraCerts) state.runtimeStoreBundles.add(Object.freeze(list));
  if (caTelemetryOnceSet.size === 0 && reportCaTelemetryOnce("ok")) {
    reportFeatureOk("ca_certs_load", {
      cert_count: list.length,
      store_bundled: wantsBundled,
      store_system: wantsSystem,
      extra_configured: Boolean(extraPath),
    });
  }
  return list;
}

/** `eCe`（@52291-52293）：清空 CA 缓存。 */
function clearCaCaches(state: HostCaState): void {
  resetHostCaCaches(state);
  logDebug("Cleared CA certificates cache");
}

/** `$zt`（@52294-52296）：远端模式才启用已知根缓存。 */
function knownHashesForHost(state: HostCaState): KnownRootCache | undefined {
  return envBool("CLAUDE_CODE_REMOTE") === true ? state.knownHashes : undefined;
}

/** `Bzt`（@52297-52299）：重置 memoize 与已知根缓存。 */
function resetHostCaCaches(state: HostCaState): void {
  state.certificates.cache.clear();
  state.knownHashes = new KnownRootCache();
}
