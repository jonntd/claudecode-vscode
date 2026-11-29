/**
 * caTransport.ts — CA store 选择（CLAUDE_CODE_CERT_STORE）、settings.json 读取（kx）、
 * axios 自定义 transport（CA 注入 + follow-redirects）。
 *
 * 来源：vendor/bundle.pretty.js @ 52330-52611。
 *
 * 原始压缩符号 → 新命名对照表：
 *   rS        → tlsModule                        require("tls")
 *   VCe       → MAX_EXTRA_CA_FILE_MIB = 8        NODE_EXTRA_CA_CERTS 文件大小上限
 *   xGt       → EXTRA_OPEN_FLAGS                 win32 ? 0 : fs.constants.O_NONBLOCK ?? 0
 *   QCe       → isProviderManagedByHost          CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST 判定
 *   oS        → resolveCertValue                 env 优先、user settings 兜底的取值
 *   YCe       → EMPTY_CERTIFICATES               空证书数组（共享引用）
 *   AGt       → DEFAULT_CERT_STORES              ["bundled","system"]
 *   OD        → parseCertStoreList               CLAUDE_CODE_CERT_STORE 逗号解析（不遥测）
 *   R3        → getSystemCertificates            tls.getCACertificates 的缓存包装（无 API → null）
 *   ZCe       → systemCertificatesCache          WeakMap 缓存
 *   TGt       → cachedSystemCertificates
 *   nS        → caBundleCache                    已组装 CA bundle 的缓存
 *   PD        → buildCaBundle                    组装 bundle（bundled+system+file）
 *   Tx        → envLocationHint                  "在哪里设置 NODE_EXTRA_CA_CERTS" 提示
 *   ID        → describeUntrustedCertError       证书不受信错误的用户提示
 *   kGt       → readExtraCaFile                  NODE_EXTRA_CA_CERTS 文件读取
 *   mu/fl     → fsPromises / pathModule          require("fs/promises") / require("path")
 *   Ta        → isJsonObject
 *   exe       → settingsWriteQueue               设置文件写入串行队列
 *   txe       → updateSettingsJson               读-改-写设置文件
 *   kx        → readSettingsJson                 设置文件 JSON 读取（逐字错误消息）
 *   Rx        → readSettingsEnvString            读取 settings.env.<name>
 *   RGt       → writeSettingsFileAtomically      原子写（F5 注入）
 *   OGt       → DEFAULT_WARNED_SET               ml() 默认告警去重集
 *   rxe/oxe   → remoteName / setRemoteName       远程窗口名
 *   ixe       → OnceWarnLogger                   去重告警 logger 包装
 *   sxe       → CaInjectingTransport             把 CA 注入 request options 的 transport
 *   P3        → followRedirects                  follow-redirects（注入，默认 node:http/https）
 *   PGt       → loadCaBundleForSettings          读设置 → 组装 bundle → 告警
 *   O3        → caBundleLoadPromise              进行中的加载（单飞）
 *   IGt        → requestWithCaAdapter             axios adapter：CA transport + getAdapter("http")
 *   ml        → createCaTransportAdapter         对外入口：(logger, warned?, systemCerts?) → adapter
 *   Sd        → raceWithTimeout                  本地等体（@283）
 *   ge/We/Ft  → getErrorCodeFromUnknown / isEnoentError / errorMessage
 *   Za        → isFalsyEnvValue                  import src/core/envBooleans.ts
 *   A3        → vetSettingsPath                  注入点（@27044：设置文件路径审查）
 *   F5/L5     → atomicWriteFile / WRITE_STAGING_DIR 注入点（@25460/@25605）
 *   Nn        → getConfigDir                     import src/git/worktreeParse.ts
 *   gD/aCe    → dropExpiredCertificates / buildRuntimeCertificateList
 *   Ws        → axios                            import src/vendor/axios.ts（default export）
 *
 * 注入点：
 *   - vetSettingsPath（A3 @27044）：设置文件路径审查（网络路径等），默认返回 undefined（通过）。
 *   - atomicWriteFile（F5 @25460）：原子写文件，默认"临时文件 + rename"等体实现。
 *   - followRedirects（P3 = Z4 @50315/@14025）：原实现用 vendored follow-redirects 的
 *     http/https；默认等体为 node:http / node:https（axios http adapter 自带重定向语义差异已注记）。
 */

import * as fsSync from "node:fs";
import * as fsPromises from "node:fs/promises";
import * as httpModule from "node:http";
import * as httpsModule from "node:https";
import * as pathModule from "node:path";
import * as tlsModule from "node:tls";
import { isFalsyEnvValue } from "../core/envBooleans";
import { getErrorCodeFromUnknown } from "../core/pathSafety";
import axios from "../vendor/axios";
import { getConfigDir } from "../git/worktreeParse";
import { dropExpiredCertificates, buildRuntimeCertificateList, ISSUER_UNTRUSTED_ERROR_CODES as ISSUER_UNTRUSTED_CODES } from "./caTrustStore";

/** axios 请求选项的最小形状（transport/adapter 关心的字段）。 */
type AxiosRequestOptions = Record<string, unknown>;

/** Node http(s).request 的入参形状（原实现透传 axios 组装好的 options）。 */
type HttpRequestFn = (options: AxiosRequestOptions, callback?: unknown) => unknown;

/** `P3`（follow-redirects，注入点）。 */
export interface FollowRedirectsLike {
  http: { request: HttpRequestFn };
  https: { request: HttpRequestFn };
}

/** 跨区间依赖（注入点见文件头）。 */
export interface CaTransportDeps {
  /** `A3`（@27044）：设置文件路径审查，返回拒绝原因字符串或 undefined。 */
  vetSettingsPath(path: string): Promise<string | undefined>;
  /** `F5`（@25460）：原子写文件（exactMode/flush/followSymlinks/stagingDir 语义）。 */
  atomicWriteFile(
    path: string,
    content: string,
    options: {
      exactMode?: number;
      flush?: boolean;
      followSymlinks?: boolean;
      inPlaceOnTempCreateRefused?: boolean;
      stagingDir?: string;
    },
  ): Promise<void>;
  /** `P3`（@50315，Z4@14025）：follow-redirects 模块。 */
  followRedirects: FollowRedirectsLike;
}

/** `L5`（@25605）：设置文件写入的暂存目录名。 */
const WRITE_STAGING_DIR = ".cc-writes";

let caTransportDeps: CaTransportDeps = {
  // `A3` 默认：不审查（完整实现在另一区间 @27044）。
  async vetSettingsPath(_path: string): Promise<string | undefined> {
    return undefined;
  },
  // `F5` 默认等体：临时文件 + rename（不含原实现的 flush/exactMode 语义）。
  async atomicWriteFile(path: string, content: string): Promise<void> {
    const temp = `${path}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`;
    await fsPromises.writeFile(temp, content, "utf-8");
    await fsPromises.rename(temp, path);
  },
  // `P3` 默认等体：node 内建 http/https（原实现为 vendored follow-redirects）。
  followRedirects: { http: httpModule, https: httpsModule },
};

/** 注入点：替换跨区间依赖。 */
export function setCaTransportDeps(next: Partial<CaTransportDeps>): void {
  caTransportDeps = { ...caTransportDeps, ...next };
}

// ============================================================================
// 基础常量与取值（rS/VCe/xGt/QCe/oS）
// ============================================================================

/** `VCe`（@52303）：NODE_EXTRA_CA_CERTS 文件大小上限（MiB）。 */
export const MAX_EXTRA_CA_FILE_MIB = 8;

/** `xGt`（@52304）：打开 CA 文件的附加 flag。 */
const EXTRA_OPEN_FLAGS = process.platform === "win32" ? 0 : (fsSync.constants.O_NONBLOCK ?? 0);

/** `QCe`（@52305-52308）：provider 是否由宿主管理（默认/显式 falsy 均视为是）。 */
export function isProviderManagedByHost(): boolean {
  const value = process.env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST;
  return !value || isFalsyEnvValue(value);
}

/** 取值结果（`oS` 返回形状）。 */
export interface CertValue {
  value: string;
  source: "environment" | "user settings";
}

/** `oS`（@52309-52315）：env 优先，宿主托管时回退 user settings。 */
export function resolveCertValue(envValue: string | undefined, settingsValue: string | undefined): CertValue | undefined {
  const fromEnv = envValue?.trim();
  if (fromEnv) return { value: fromEnv, source: "environment" };
  const fromSettings = isProviderManagedByHost() ? settingsValue?.trim() : undefined;
  if (fromSettings) return { value: fromSettings, source: "user settings" };
  return undefined;
}

// ============================================================================
// CLAUDE_CODE_CERT_STORE 解析（YCe/AGt/OD）
// ============================================================================

/** `YCe`（@52316）：共享空数组（保持引用相等性）。 */
const EMPTY_CERTIFICATES: string[] = [];
/** `AGt`（@52317）：缺省 store 顺序。 */
const DEFAULT_CERT_STORES = ["bundled", "system"];

/** `OD`（@52318-52328）：逗号分隔 store 解析；无法识别项收集到 unrecognized。 */
export function parseCertStoreList(raw: string | undefined): { stores: string[]; unrecognized: string[] } {
  const stores: string[] = [];
  const unrecognized: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    const choice = part.trim().toLowerCase();
    if (choice === "bundled" || choice === "system") {
      if (!stores.includes(choice)) stores.push(choice);
    } else if (choice) {
      unrecognized.push(part.trim());
    }
  }
  return { stores: stores.length > 0 ? stores : [...DEFAULT_CERT_STORES], unrecognized };
}

// ============================================================================
// 系统 CA 列表（R3/ZCe/TGt）
// ============================================================================

/** `ZCe`（@52330）：getCACertificates 结果缓存。 */
const systemCertificatesCache = new WeakMap<(type?: "default" | "system" | "bundled" | "extra") => string[], string[]>();

/** `TGt`（@52331-52336）：缓存 tls.getCACertificates("system") 结果。 */
function cachedSystemCertificates(getCerts: (type?: "default" | "system" | "bundled" | "extra") => string[]): string[] {
  let cached = systemCertificatesCache.get(getCerts);
  if (cached === undefined) {
    cached = getCerts("system");
    systemCertificatesCache.set(getCerts, cached);
  }
  return cached;
}

/** `R3`（@52329）：tls.getCACertificates 可用时返回缓存包装，否则 null。 */
export const getSystemCertificates: ((type?: "default" | "system" | "bundled" | "extra") => string[]) | null =
  typeof tlsModule.getCACertificates === "function" ? () => cachedSystemCertificates(tlsModule.getCACertificates) : null;

// ============================================================================
// CA bundle 组装（nS/PD）
// ============================================================================

/** 已组装 bundle 缓存（`nS`）。 */
interface CaBundleCache {
  bundled: readonly string[];
  listed: readonly string[] | undefined;
  current: number;
  fileText: string | undefined;
  certificates: string[];
}
let caBundleCache: CaBundleCache | undefined;

/** `PD` 的入参。 */
export interface CaBundleRequest {
  stores: string[];
  now?: number;
  file?: CertValue;
  systemCertificates?: ((type?: "default" | "system" | "bundled" | "extra") => string[]) | null;
}

/** `PD` 的返回。 */
export interface CaBundleResult {
  certificates: string[];
  stores: string[];
  description: string;
  systemStoreLeftOut: "cannot list" | "nothing current" | undefined;
  expiredSystemCertificates: number;
  file: { path: string; included: boolean; error?: string } | undefined;
}

/** `PD`（@52338-52386）：组装 CA bundle（bundled + system + NODE_EXTRA_CA_CERTS）。控制流忠实。 */
export async function buildCaBundle(request: CaBundleRequest): Promise<CaBundleResult> {
  const listSystemCertificates = request.systemCertificates === undefined ? getSystemCertificates : request.systemCertificates;
  const stores: string[] = [];
  let bundledRoots: readonly string[] = EMPTY_CERTIFICATES;
  let systemCerts: readonly string[] = EMPTY_CERTIFICATES;
  let listed: string[] | undefined;
  let systemStoreLeftOut: "cannot list" | "nothing current" | undefined;
  let expiredCount = 0;
  if (request.stores.includes("bundled")) {
    stores.push("bundled");
    bundledRoots = tlsModule.rootCertificates;
  }
  if (request.stores.includes("system")) {
    try {
      listed = listSystemCertificates?.();
    } catch {
      // [还原省略] 原 try/catch 空体：列出系统证书失败按 undefined 处理。
    }
    if (listed === undefined) {
      systemStoreLeftOut = "cannot list";
    } else {
      const current = dropExpiredCertificates(listed, request.now);
      expiredCount = listed.length - current.length;
      if (current.length === 0) {
        systemStoreLeftOut = "nothing current";
      } else {
        stores.push("system");
        systemCerts = current;
      }
    }
  }
  if (stores.length === 0) {
    stores.push("bundled");
    bundledRoots = tlsModule.rootCertificates;
  }
  let fileText: string | undefined;
  let fileInfo: CaBundleResult["file"];
  if (request.file) {
    const read = await readExtraCaFile(request.file);
    if (read.error === undefined) {
      fileText = read.content;
      fileInfo = { path: request.file.value, included: true };
    } else {
      fileInfo = { path: request.file.value, included: false, error: read.error };
    }
  }
  if (caBundleCache?.bundled !== bundledRoots || caBundleCache.listed !== listed || caBundleCache.current !== systemCerts.length || caBundleCache.fileText !== fileText) {
    caBundleCache = {
      bundled: bundledRoots,
      listed,
      current: systemCerts.length,
      fileText,
      certificates: buildRuntimeCertificateList({ runtime: bundledRoots, system: systemCerts, extraCertsFile: fileText }),
    };
  }
  return {
    certificates: caBundleCache.certificates,
    stores,
    description:
      stores.includes("bundled") && stores.includes("system")
        ? "VS Code's built-in root certificates and the operating system's certificate store"
        : stores.includes("system")
          ? "the operating system's certificate store"
          : "VS Code's built-in root certificates",
    systemStoreLeftOut,
    expiredSystemCertificates: expiredCount,
    file: fileInfo,
  };
}

// ============================================================================
// 用户提示（Tx/ID/kGt）
// ============================================================================

/** `Tx`（@52387-52391）：NODE_EXTRA_CA_CERTS 设置位置提示。 */
export function envLocationHint(settingsPath: string): string {
  return isProviderManagedByHost()
    ? `either under "env" in ${settingsPath} or in the environment the editor starts with (then restart the editor)`
    : "in the environment the editor starts with (then restart the editor)";
}

/** `ID` 的入参。 */
export interface UntrustedCertErrorInput {
  code: string | undefined;
  what: string;
  settingsPath: string;
  file?: { path: string; included: boolean; error?: string };
  fileNamedIn?: string;
  remoteName?: string;
}

/** `ID`（@52392-52404）：jwe 类错误的用户提示组装（消息逐字）。 */
export function describeUntrustedCertError(input: UntrustedCertErrorInput): string | undefined {
  const { code } = input;
  if (code === undefined || !ISSUER_UNTRUSTED_CODES.has(code)) return;
  const remoteSuffix = input.remoteName
    ? ` This is a remote window (${input.remoteName}): Claude Code runs on the remote side, so the certificate store that it reads, and the files and the environment named above, are those of the remote side, not of your local computer.`
    : "";
  const fileAdvice = !input.file
    ? `save it as a PEM file, and set NODE_EXTRA_CA_CERTS to that file's full path, ${envLocationHint(input.settingsPath)}.`
    : input.file.included
      ? `and add it to ${input.file.path}, the PEM file named by NODE_EXTRA_CA_CERTS (set in ${input.fileNamedIn}).`
      : `and put it in a PEM file that NODE_EXTRA_CA_CERTS names. The file it names now, ${input.file.path} (set in ${input.fileNamedIn}), cannot be used: ${input.file.error}.`;
  return `${input.what}: the server's certificate was issued by an authority that Claude Code does not trust (${code}). The usual cause is a TLS-inspecting proxy on your organization's network. If your organization runs one, get its root certificate from whoever runs it, ${fileAdvice} If there is no such proxy, change nothing: the connection may have been intercepted.${remoteSuffix}`;
}

/** `kGt`（@52405-52438）：读取 NODE_EXTRA_CA_CERTS 文件（错误消息逐字）。 */
export async function readExtraCaFile(file: CertValue): Promise<{ content?: string; error?: string }> {
  const { value: filePath, source } = file;
  if (!pathModule.isAbsolute(filePath)) return { error: "it is not an absolute path (~ is not expanded)" };
  const settingsVeto = source === "user settings" ? await caTransportDeps.vetSettingsPath(filePath) : undefined;
  if (settingsVeto !== undefined) return { error: `it ${settingsVeto}` };
  let content: string;
  try {
    const handle = await fsPromises.open(filePath, fsSync.constants.O_RDONLY | EXTRA_OPEN_FLAGS);
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) return { error: "it is a folder or special file, not a regular file" };
      if (stat.size > MAX_EXTRA_CA_FILE_MIB * 1024 * 1024) return { error: `it is larger than ${String(MAX_EXTRA_CA_FILE_MIB)} MiB` };
      content = await handle.readFile("utf8");
    } finally {
      await handle.close();
    }
  } catch (error) {
    const code = getErrorCodeFromUnknown(error);
    return {
      error:
        code === "ENOENT"
          ? "the file does not exist"
          : code === "EACCES" || code === "EPERM"
            ? "permission denied"
            : code === "EISDIR"
              ? "it is a folder or special file, not a regular file"
              : code === undefined
                ? errorMessage(error)
                : `it could not be read (${code})`,
    };
  }
  if (!content.includes("-----BEGIN CERTIFICATE-----")) {
    return { error: "it holds no PEM certificate (no -----BEGIN CERTIFICATE----- line)" };
  }
  return { content };
}

// ============================================================================
// settings.json（Ta/exe/txe/kx/Rx/RGt）
// ============================================================================

/** `Ta`（@52443-52445）：普通对象判定。 */
function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `exe`（@52446）：设置文件写入串行队列。 */
let settingsWriteQueue: Promise<unknown> = Promise.resolve();

/** `kx` 的读取器选项（txe 可注入自定义读取）。 */
type SettingsReader = (path: string, fallback?: string) => Promise<Record<string, unknown>>;

/** `txe`（@52447-52477）：串行读-改-写设置文件。控制流忠实。 */
export function updateSettingsJson(
  path: string,
  mutations: Record<string, unknown>,
  options: { read?: SettingsReader; stillWanted?: () => boolean } = {},
): Promise<Record<string, unknown> | undefined> {
  const { read = readSettingsJson, stillWanted = () => true } = options;
  const write = settingsWriteQueue.then(async () => {
    const settings = await read(path);
    if (!stillWanted()) return;
    for (const [key, value] of Object.entries(mutations)) {
      if (value === null) delete settings[key];
      else settings[key] = value;
    }
    await fsPromises.mkdir(pathModule.dirname(path), { recursive: true });
    if (!stillWanted()) return;
    await writeSettingsFileAtomically(path, `${JSON.stringify(settings, null, 2)}\n`);
    return settings;
  });
  settingsWriteQueue = write.then(
    () => {},
    () => {},
  );
  return write;
}

/** `kx`（@52478-52494）：设置文件 JSON 读取（错误消息逐字）。 */
export async function readSettingsJson(path: string, missing: "empty" | "throw" = "empty"): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await fsPromises.readFile(path, "utf-8");
  } catch (error) {
    if (getErrorCodeFromUnknown(error) === "ENOENT" && missing === "empty") return {};
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Error(`Settings file is not valid JSON: ${path}`);
  }
  if (!isJsonObject(parsed)) throw Error(`Settings file is not a JSON object: ${path}`);
  return parsed;
}

/** `Rx`（@52495-52500）：读取 settings.env.<name>（仅字符串）。 */
export function readSettingsEnvString(settings: Record<string, unknown>, name: string): string | undefined {
  const env = settings.env;
  if (typeof env !== "object" || env === null) return;
  const value = Reflect.get(env, name);
  return typeof value === "string" ? value : undefined;
}

/** `RGt`（@52501-52521）：设置文件原子写（跟随 symlink；F5 注入）。 */
async function writeSettingsFileAtomically(path: string, content: string): Promise<void> {
  let linkTarget: string | undefined;
  try {
    linkTarget = await fsPromises.readlink(path);
  } catch {
    // [还原省略] 原 try/catch 空体：非 symlink 时按原路径写。
  }
  const target = linkTarget === undefined ? path : pathModule.isAbsolute(linkTarget) ? linkTarget : pathModule.resolve(await fsPromises.realpath(pathModule.dirname(path)), linkTarget);
  let exactMode: number | undefined;
  try {
    const stat = await fsPromises.stat(target);
    if (stat.isFile()) exactMode = stat.mode & 4095;
  } catch (error) {
    if (getErrorCodeFromUnknown(error) !== "ENOENT") throw error;
  }
  await caTransportDeps.atomicWriteFile(target, content, {
    exactMode,
    flush: true,
    followSymlinks: true,
    inPlaceOnTempCreateRefused: true,
    stagingDir: pathModule.dirname(target) === pathModule.dirname(path) ? pathModule.join(pathModule.dirname(path), WRITE_STAGING_DIR) : undefined,
  });
}

// ============================================================================
// axios CA transport（OGt/rxe/ixe/sxe/PGt/O3/IGt/ml）
// ============================================================================

/** `OGt`（@52522）：ml() 默认的告警去重集。 */
const DEFAULT_WARNED_SET = new Set<string>();

/** `rxe`（@52523）：当前远程窗口名。 */
let remoteName: string | undefined;

/** `oxe`（@52524-52526）：设置远程窗口名。 */
export function setRemoteName(name: string | undefined): void {
  remoteName = name;
}

/** 宿主 logger（VS Code LogOutputChannel 的 warn 子集）。 */
export interface HostWarnLogger {
  warn(message: string): void;
}

/** `ixe`（@52527-52537）：去重告警 logger。 */
class OnceWarnLogger {
  logger: HostWarnLogger;
  warned: Set<string>;
  constructor(logger: HostWarnLogger, warned: Set<string>) {
    this.logger = logger;
    this.warned = warned;
  }
  warn(message: string): void {
    if (!this.warned.has(message)) {
      this.warned.add(message);
      this.logger.warn(message);
    }
  }
}

/** `sxe`（@52538-52546）：把 CA 注入 request options 的 transport（follow-redirects）。 */
class CaInjectingTransport {
  #certificates: string[];
  constructor(certificates: string[]) {
    this.#certificates = certificates;
  }
  request(options: AxiosRequestOptions, callback?: unknown): unknown {
    options.ca = this.#certificates;
    return options.protocol === "https:" ? caTransportDeps.followRedirects.https.request(options, callback) : caTransportDeps.followRedirects.http.request(options, callback);
  }
}

/** `PGt`（@52547-52580）：读设置 → 组装 bundle → 告警（消息逐字）。 */
async function loadCaBundleForSettings(logger: OnceWarnLogger, systemCertificates: ((type?: "default" | "system" | "bundled" | "extra") => string[]) | null) {
  const settingsPath = pathModule.join(getConfigDir(), "settings.json");
  let settings: Record<string, unknown> = {};
  try {
    settings = await readSettingsJson(settingsPath);
  } catch (error) {
    logger.warn(
      `Cannot read ${settingsPath}: ${errorMessage(error)}. Until it is fixed, Claude Code's own requests to Anthropic ignore any CLAUDE_CODE_CERT_STORE and NODE_EXTRA_CA_CERTS that it sets.`,
    );
  }
  const certStore = resolveCertValue(process.env.CLAUDE_CODE_CERT_STORE, readSettingsEnvString(settings, "CLAUDE_CODE_CERT_STORE"));
  const extraCaCerts = resolveCertValue(process.env.NODE_EXTRA_CA_CERTS, readSettingsEnvString(settings, "NODE_EXTRA_CA_CERTS"));
  const bundle = await buildCaBundle({ stores: parseCertStoreList(certStore?.value).stores, file: extraCaCerts, systemCertificates });
  const proxyRisk =
    "Claude Code's own requests to Anthropic (token refresh, Web sessions, usage events) may fail behind a TLS-inspecting proxy.";
  const [fileNamedIn, restartHint] =
    extraCaCerts?.source === "environment" ? ["the environment the editor was started with", ", then restart it"] : [settingsPath, ""];
  if (bundle.file?.included === false) {
    logger.warn(
      `Cannot use the CA certificates file ${bundle.file.path} (NODE_EXTRA_CA_CERTS from ${fileNamedIn}): ${bundle.file.error}. Without it, ${proxyRisk} Set it there to the full path of a readable PEM certificates file${restartHint}.`,
    );
  } else if (bundle.systemStoreLeftOut !== undefined && !bundle.file) {
    const reason =
      bundle.systemStoreLeftOut === "nothing current"
        ? "it lists no unexpired certificate"
        : systemCertificates === null
          ? `this editor runs Node.js ${process.versions.node}, and listing the store needs 22.15 or later (VS Code has it from 1.101)`
          : "listing it failed";
    logger.warn(
      `Claude Code gets no certificates from the operating system's store: ${reason}. ${proxyRisk} If they fail, save the proxy's root certificate as a PEM file and set NODE_EXTRA_CA_CERTS to its full path, ${envLocationHint(settingsPath)}.`,
    );
  }
  return { certificates: bundle.certificates, file: bundle.file, fileNamedIn, settingsPath };
}

/** `O3`（@52581）：进行中的设置/bundle 加载（单飞）。 */
let caBundleLoadPromise: Promise<unknown> | undefined;

/** `Sd`（@283-291）等体：Promise 超时竞速（超时以 Error 拒绝）。 */
function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/** `IGt`（@52582-52607）：axios adapter：CA transport + getAdapter("http")（消息逐字）。 */
async function requestWithCaAdapter(logger: OnceWarnLogger, systemCertificates: ((type?: "default" | "system" | "bundled" | "extra") => string[]) | null, config: AxiosRequestOptions & { timeout?: number }): Promise<unknown> {
  caBundleLoadPromise ??= loadCaBundleForSettings(logger, systemCertificates).finally(() => {
    caBundleLoadPromise = undefined;
  });
  const loadPromise = caBundleLoadPromise as Promise<{ certificates: string[]; file?: { path: string; included: boolean; error?: string }; fileNamedIn: string; settingsPath: string }>;
  const { certificates, ...errorContext } = config.timeout
    ? await raceWithTimeout(
        loadPromise,
        config.timeout,
        `Not sent: reading Claude Code's user settings file and the NODE_EXTRA_CA_CERTS file took longer than this request's limit of ${String(config.timeout)} ms. Keep both on a local disk. If this goes on, reload the window.`,
      )
    : await loadPromise;
  config.transport = new CaInjectingTransport(certificates);
  config.httpAgent = undefined;
  config.httpsAgent = undefined;
  try {
    return await (axios.getAdapter("http") as unknown as (config: AxiosRequestOptions) => Promise<unknown>)(config);
  } catch (error) {
    const advice = describeUntrustedCertError({
      code: getErrorCodeFromUnknown(error),
      what: "One of Claude Code's own requests to Anthropic (token refresh, Web sessions, usage events) failed",
      remoteName,
      ...errorContext,
    });
    if (advice !== undefined) logger.warn(advice);
    throw error;
  }
}

/** `ml`（@52608-52610）：创建 axios adapter（logger + 告警去重集 + 系统证书源绑定）。 */
export function createCaTransportAdapter(
  logger: HostWarnLogger,
  warned: Set<string> = DEFAULT_WARNED_SET,
  systemCertificates: ((type?: "default" | "system" | "bundled" | "extra") => string[]) | null = getSystemCertificates,
): (config: AxiosRequestOptions) => Promise<unknown> {
  return requestWithCaAdapter.bind(undefined, new OnceWarnLogger(logger, warned), systemCertificates) as (config: AxiosRequestOptions) => Promise<unknown>;
}

/** `Ft`（@112-114）：错误消息。 */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
