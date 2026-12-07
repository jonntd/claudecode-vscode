/**
 * authManager —— OAuth/身份管理（原始符号: gl @52788-53177 及其常量 52770-52787）。
 *
 * 职责：读取/刷新/保存 claude.ai OAuth 凭据、提供 webview 鉴权状态、组织 UUID 缓存、
 * 第三方 provider（Bedrock/Vertex/Foundry 等）判定与 webview 状态映射、登出清理。
 *
 * 命名对照：
 *   gl→AuthManager  sS→RequestNotSent  D3→StoredTokenExpired  Nf→isThirdPartyProviderName
 *   dxe→isTokenExpiring  Yh→OAUTH_BETA_HEADER  dhe→DEFAULT_OAUTH_SCOPES(注入)
 *   QO→hasClaudeAiScope(注入)  Zd→isThirdPartyEnv(注入)  wa()→OAUTH_CONFIG(注入)
 *   zd()→credentialStore(注入)  uwe→planTierBucket(见 credentialStore.ts)  wr→delay(注入)
 *
 * 可观察契约：
 *   - 刷新端点 OAUTH_CONFIG.TOKEN_URL（POST grant_type=refresh_token）
 *   - 组织 UUID 端点 `${BASE_API_URL}/api/oauth/profile`，头 `anthropic-beta: oauth-2025-04-20`
 *   - authMethod 取值：claudeai / claudeai-skip-login / console / api-key / not-specified / 3p
 *   - env：CLAUDE_CODE_SKIP_AUTH_LOGIN / CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC /
 *          ANTHROPIC_AUTH_TOKEN / CLAUDE_CODE_OAUTH_TOKEN / ANTHROPIC_API_KEY
 *   - macOS API key：`security find-generic-password -a <cc()> -w -s <lc()>`（服务名无 -credentials 后缀）
 *   - 配置文件 API key：`<configDir>/config.json` 的 primaryApiKey
 */

import * as fsSync from "fs";
import * as path from "path";
import { planTierBucket } from "./credentialStore";

/** OAuth 存储结构（credential store 中的 claudeAiOauth 字段） */
export interface ClaudeAiOauth {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  refreshTokenExpiresAt?: number;
  scopes: string[];
  subscriptionType?: string | null;
  subscriptionTypeSource?: string;
  subscriptionTypeVerifiedAt?: number;
  rateLimitTier?: string;
}

/** `Yh`：OAuth API 的 beta 头 */
export const OAUTH_BETA_HEADER = "oauth-2025-04-20";

/** `BGt`：刷新提前量（5 分钟内视为将过期） */
const REFRESH_MARGIN_MS = 300000;

/** `pxe`：第三方 provider 的 webview 状态（非组织登录） */
const THIRD_PARTY_STATUS = Object.freeze({ authMethod: "3p", email: null, subscriptionType: null });
/** `HGt`：第三方 provider + 已提供组织登录入口 */
const THIRD_PARTY_ORG_STATUS = Object.freeze({ ...THIRD_PARTY_STATUS, organizationSignIn: true });

/** webview 鉴权状态 */
export interface AuthStatus {
  authMethod: "claudeai" | "claudeai-skip-login" | "console" | "api-key" | "not-specified" | "3p" | string;
  email: string | null;
  subscriptionType: string | null;
  organizationSignIn?: boolean;
  skipLogin?: boolean;
}

/** `Nf`：非 firstParty 的 provider 名即第三方 */
export function isThirdPartyProviderName(provider: string | undefined): boolean {
  return provider !== undefined && provider !== "firstParty";
}

/** `sS`：请求未发送（如存储登录已过期） */
export class RequestNotSent extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RequestNotSent";
  }
}

/** `D3`：存储登录过期/缺失，跳过刷新 */
export class StoredTokenExpired extends RequestNotSent {
  constructor() {
    super("The stored login is expired or absent; not refreshing it");
    this.name = "StoredTokenExpired";
  }
}

/** 注入依赖（bundle 中为模块级单例/全局环境） */
export interface AuthManagerDeps {
  logger: { log(message: string): void; warn(message: string): void; error(message: string): void };
  /** 进程环境快照（原 this.env） */
  env: Record<string, string | undefined>;
  /** `wa()`：OAuth 配置（BASE_API_URL / TOKEN_URL / CLIENT_ID / OAUTH_FILE_SUFFIX） */
  oauthConfig: { BASE_API_URL: string; TOKEN_URL: string; CLIENT_ID: string; OAUTH_FILE_SUFFIX: string };
  /** `zd()`：凭据存储适配器 */
  credentialStore: {
    read(): Record<string, unknown> | null;
    readAsync(): Promise<Record<string, unknown> | null>;
    mutate(apply: (current: Record<string, unknown>) => Record<string, unknown>): Promise<{ success: boolean }>;
    delete(): Promise<boolean>;
    invalidateCache?(): void;
  };
  /** `QO`：是否具有 claude.ai OAuth scope */
  hasClaudeAiScope(scopes: string[]): boolean;
  /** `Zd`：env 是否为第三方 provider 部署 */
  isThirdPartyEnv(env: Record<string, string | undefined>): boolean;
  /** `dhe`：无 scope 记录时的默认 scope 集 */
  defaultScopes: string[];
  /** `hf`：同步 execFile（keychain API key 读/删） */
  execFileSync(command: string, args: string[]): { stdout?: string };
  /** `bg`：全局配置目录路径 */
  configDirPath(): string;
  /** `xt`：env 布尔解析（1/true） */
  envBool(value: string | undefined): boolean;
  /** HTTP 客户端（原 axios Ws；GET/POST JSON） */
  http: {
    get(
      url: string,
      options: { headers: Record<string, string>; timeout: number },
    ): Promise<{ status: number; statusText?: string; data?: any }>;
    post(
      url: string,
      body: unknown,
      options: { headers: Record<string, string>; timeout: number },
    ): Promise<{ status: number; statusText?: string; data?: any }>;
  };
  /** `wr`：可中止延迟 */
  delay(ms: number): Promise<void>;
}

export class AuthManager {
  logger: AuthManagerDeps["logger"];
  env: Record<string, string | undefined>;
  disableAuthLogin: boolean;
  cachedOrgUUID: string | null = null;
  /** 登录态世代号：refresh/save 期间发生登录切换则失效缓存 */
  loginEpoch = 0;
  pendingRefresh: Promise<StoredTokens | null> | null = null;
  cliReportedThirdPartyProvider = false;
  organizationSignInOffered = false;
  cliApiProviderWaiter: (() => Promise<void>) | undefined;
  lastVerdictThirdParty: boolean;
  planTier: ReturnType<typeof planTierBucket> | undefined;

  constructor(logger: AuthManagerDeps["logger"], env: Record<string, string | undefined>, disableAuthLogin = false, lastVerdictThirdParty = false, deps?: AuthManagerDeps) {
    this.logger = logger;
    this.env = env;
    this.disableAuthLogin = disableAuthLogin;
    this.lastVerdictThirdParty = lastVerdictThirdParty;
    this.deps = deps!;
    this.logger.log("AuthManager initialized");
  }

  private deps: AuthManagerDeps;

  /** `noteRecordedApiProvider`：记录持久化的 provider 判定；返回判定是否翻转 */
  noteRecordedApiProvider(provider: string | undefined): boolean {
    const before = this.readsAsThirdParty();
    this.lastVerdictThirdParty = isThirdPartyProviderName(provider);
    return before !== this.readsAsThirdParty();
  }

  /** `retireRecordedReport`：CLI 尚未上报第三方但记录在案时撤回 */
  retireRecordedReport(): boolean {
    if (this.cliReportedThirdPartyProvider || !this.lastVerdictThirdParty) return false;
    this.lastVerdictThirdParty = false;
    return !this.isThirdPartyProviderEnv();
  }

  /** 遥测直发用的鉴权头（第三方/过期时返回 undefined） */
  getTelemetryAuthHeaders(): Record<string, string> | undefined {
    if (this.isThirdPartyProvider()) return undefined;
    const tokens = this.getOAuthTokens();
    if (!tokens?.accessToken || isTokenExpiring(tokens.expiresAt)) return undefined;
    return { Authorization: `Bearer ${tokens.accessToken}`, "anthropic-beta": OAUTH_BETA_HEADER };
  }

  /** `getOrganizationUUID`：读缓存 → 读凭据 organizationUuid */
  getOrganizationUUID(): string | null {
    if (this.isThirdPartyProvider()) return null;
    if (this.cachedOrgUUID) return this.cachedOrgUUID;
    const stored = this.deps.credentialStore.read() || {};
    if (stored.organizationUuid) {
      this.cachedOrgUUID = stored.organizationUuid as string;
      return this.cachedOrgUUID;
    }
    return null;
  }

  /** `fetchOrganizationUUID`：GET /api/oauth/profile，最多 2 轮（登录切换重试） */
  async fetchOrganizationUUID(): Promise<string | null> {
    if (await this.residencyGateClosed()) {
      this.logger.log("Third-party provider deployment: not fetching the organization UUID");
      return null;
    }
    if (this.cachedOrgUUID) return this.cachedOrgUUID;
    try {
      const url = `${this.deps.oauthConfig.BASE_API_URL}/api/oauth/profile`;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0 && (await this.residencyGateClosed())) return null;
        const epoch = this.loginEpoch;
        const tokens = this.getOAuthTokens();
        if (!tokens?.accessToken) return null;
        const response = await this.deps.http.get(url, {
          headers: { Authorization: `Bearer ${tokens.accessToken}`, "anthropic-beta": OAUTH_BETA_HEADER },
          timeout: 10000,
        });
        const uuid: string | undefined = response.data?.organization?.uuid;
        if (!uuid) return null;
        const outcome = await this.storeOrganizationUUID(uuid, tokens.accessToken);
        if (outcome === "login_changed") continue;
        if (outcome === "stored" && epoch === this.loginEpoch) this.cachedOrgUUID = uuid;
        return uuid;
      }
    } catch (error) {
      this.logger.error(`Failed to fetch organization UUID: ${error}`);
    }
    return null;
  }

  isAuthLoginDisabled(): boolean {
    return this.disableAuthLogin || this.skipsAuthLogin();
  }

  /** `skipsAuthLogin`：CLAUDE_CODE_SKIP_AUTH_LOGIN */
  skipsAuthLogin(): boolean {
    return this.deps.envBool(this.env.CLAUDE_CODE_SKIP_AUTH_LOGIN);
  }

  isNonessentialTrafficDisabled(): boolean {
    return !!this.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC;
  }

  isThirdPartyProviderEnv(): boolean {
    return this.deps.isThirdPartyEnv(this.env);
  }

  isThirdPartyProvider(): boolean {
    return this.isThirdPartyProviderEnv() || this.cliReportedThirdPartyProvider;
  }

  /** `statusForWebview`：把内部状态映射为 webview 鉴权状态 */
  statusForWebview(status: AuthStatus | undefined): AuthStatus {
    if (this.readsAsThirdParty()) {
      return this.organizationSignInOffered && !this.skipsAuthLogin() ? (THIRD_PARTY_ORG_STATUS as AuthStatus) : (THIRD_PARTY_STATUS as AuthStatus);
    }
    if (!this.skipsAuthLogin()) return status as AuthStatus;
    if (status === undefined) {
      return { authMethod: "not-specified", email: null, subscriptionType: null, skipLogin: true };
    }
    return {
      ...status,
      authMethod: status.authMethod === "claudeai" ? "claudeai-skip-login" : status.authMethod,
      skipLogin: true,
    };
  }

  readsAsThirdParty(): boolean {
    return this.isThirdPartyProvider() || this.lastVerdictThirdParty;
  }

  /** `residencyGateClosed`：等待 CLI 上报 provider 后再判一次（避免竞态直发） */
  async residencyGateClosed(): Promise<boolean> {
    if (this.isThirdPartyProvider()) return true;
    await this.cliApiProviderWaiter?.();
    return this.isThirdPartyProvider();
  }

  /** `noteCliApiProvider`：CLI 上报的 provider 判定；返回是否翻转 */
  noteCliApiProvider(provider: string | undefined, updateVerdict = true): boolean {
    if (provider === undefined) return updateVerdict ? this.retireRecordedReport() : false;
    const before = this.readsAsThirdParty();
    const thirdParty = isThirdPartyProviderName(provider);
    if (thirdParty) this.cliReportedThirdPartyProvider = true;
    if (updateVerdict) this.lastVerdictThirdParty = thirdParty;
    return before !== this.readsAsThirdParty();
  }

  noteCliOrganizationSignIn(offered: boolean): boolean {
    const changed = offered !== this.organizationSignInOffered && this.readsAsThirdParty();
    this.organizationSignInOffered = offered;
    return changed;
  }

  /** `clearCliApiProvider`：登出/换号时复位全部派生状态 */
  clearCliApiProvider(): void {
    this.loginEpoch++;
    this.cliReportedThirdPartyProvider = false;
    this.cachedOrgUUID = null;
    this.planTier = undefined;
    this.deps.credentialStore.invalidateCache?.();
  }

  setCliApiProviderWaiter(waiter: (() => Promise<void>) | undefined): void {
    this.cliApiProviderWaiter = waiter;
  }

  hasClaudeAiOAuthBearer(): boolean {
    return this.mayOfferClaudeAiFeatures() && this.hasStoredClaudeAiLogin();
  }

  /** `cliOnStoredClaudeAiLogin`：CLI 是否应按 claude.ai 登录处理（env token 优先） */
  cliOnStoredClaudeAiLogin(answered: { answered?: boolean; status?: { authMethod?: string } }): boolean {
    if (!this.hasClaudeAiOAuthBearer() || this.env.CLAUDE_CODE_OAUTH_TOKEN) return false;
    return !answered.answered || answered.status?.authMethod === "claudeai";
  }

  cliStatusNamesClaudeAiLogin(status?: { authMethod?: string }): boolean {
    return (
      status?.authMethod === "claudeai" ||
      (status?.authMethod === "console" && !!this.env.CLAUDE_CODE_OAUTH_TOKEN && !this.env.ANTHROPIC_AUTH_TOKEN)
    );
  }

  mayOfferClaudeAiFeatures(): boolean {
    return !this.disableAuthLogin && !this.readsAsThirdParty() && !this.skipsAuthLogin() && !this.env.ANTHROPIC_AUTH_TOKEN;
  }

  hasStoredClaudeAiLogin(): boolean {
    const tokens = this.getOAuthTokens();
    return !!tokens?.accessToken && this.deps.hasClaudeAiScope(tokens.scopes);
  }

  /** `getAuthStatus`：webview 鉴权状态入口 */
  getAuthStatus(): AuthStatus {
    this.logger.log("Getting authentication status");
    return this.statusForWebview(
      this.disableAuthLogin
        ? { authMethod: "not-specified", email: null, subscriptionType: null }
        : this.readAuthStatus(),
    );
  }

  /** `readAuthStatus`：env token → OAuth → api-key → 无认证 的判定链 */
  readAuthStatus(): AuthStatus | undefined {
    if (this.isThirdPartyProvider()) return undefined;
    if (this.env.ANTHROPIC_AUTH_TOKEN || this.env.CLAUDE_CODE_OAUTH_TOKEN) {
      return { authMethod: "console", email: null, subscriptionType: null };
    }
    const tokens = this.getOAuthTokens();
    if (tokens) {
      return {
        authMethod: this.deps.hasClaudeAiScope(tokens.scopes) ? "claudeai" : "console",
        email: null,
        subscriptionType: tokens.subscriptionType || null,
      };
    }
    if (this.env.ANTHROPIC_API_KEY) return { authMethod: "api-key", email: null, subscriptionType: null };
    if (!this.getKeychainApiKey() && !this.getConfigFileApiKey()) {
      this.logger.log("No authentication found");
      return undefined;
    }
    return { authMethod: "api-key", email: null, subscriptionType: null };
  }

  planTierForTelemetry(): ReturnType<typeof planTierBucket> {
    if (this.disableAuthLogin || this.isThirdPartyProvider() || this.env.ANTHROPIC_AUTH_TOKEN || this.env.CLAUDE_CODE_OAUTH_TOKEN) {
      return "other";
    }
    if (this.planTier === undefined) this.getOAuthTokens();
    return this.planTier ?? "other";
  }

  /** `getAuthHeaders`：带刷新的鉴权头（OAuth → 刷新 → 存量 → api-key） */
  async getAuthHeaders(): Promise<Record<string, string> | undefined> {
    if (await this.residencyGateClosed()) {
      this.logger.log("Third-party provider deployment: no claude.ai credential for side requests");
      return undefined;
    }
    const tokens = this.getOAuthTokens();
    if (tokens?.accessToken) {
      if (isTokenExpiring(tokens.expiresAt)) {
        this.logger.log("OAuth token expired or expiring soon, refreshing");
        const refreshed = await this.refreshOAuthToken(asOauth(tokens));
        if (this.isThirdPartyProvider()) return undefined;
        if (refreshed) return { Authorization: `Bearer ${refreshed.accessToken}`, "anthropic-beta": OAUTH_BETA_HEADER };
        // 刷新失败：回退到存储中的（可能已过期的）token
        const store = this.deps.credentialStore;
        store.invalidateCache?.();
        const stored = (await store.readAsync())?.claudeAiOauth as ClaudeAiOauth | undefined;
        if (this.isThirdPartyProvider()) return undefined;
        if (stored?.accessToken) {
          if (stored.refreshToken !== tokens.refreshToken) this.cachedOrgUUID = null;
          this.logger.warn("OAuth token refresh failed, using the stored token, which may be expired");
          return { Authorization: `Bearer ${stored.accessToken}`, "anthropic-beta": OAUTH_BETA_HEADER };
        }
        this.logger.log("No stored login to use after the token refresh");
      } else {
        return { Authorization: `Bearer ${tokens.accessToken}`, "anthropic-beta": OAUTH_BETA_HEADER };
      }
    }
    const apiKey = this.getApiKey();
    if (apiKey) return { "x-api-key": apiKey };
    return undefined;
  }

  /** `NO_REFRESH_EXPIRY_MARGIN_MS`（原始静态字段：10000） */
  static NO_REFRESH_EXPIRY_MARGIN_MS = 10000;

  /**
   * `getAuthHeadersWithoutRefresh`：不触发刷新；快过期返回 "expired" 哨兵，
   * 无登录返回 undefined（调用方以此区分"未登录"与"登录已过期"）。
   */
  async getAuthHeadersWithoutRefresh(): Promise<Record<string, string> | "expired" | undefined> {
    if (await this.residencyGateClosed()) return undefined;
    const deadline = Date.now() + AuthManager.NO_REFRESH_EXPIRY_MARGIN_MS;
    const store = this.deps.credentialStore;
    let stored = (await store.readAsync())?.claudeAiOauth as ClaudeAiOauth | undefined;
    if (stored?.expiresAt && stored.expiresAt <= deadline) {
      store.invalidateCache?.();
      stored = (await store.readAsync())?.claudeAiOauth as ClaudeAiOauth | undefined;
    }
    if (this.isThirdPartyProvider()) return undefined;
    if (!stored?.accessToken) return undefined;
    if (stored.expiresAt && stored.expiresAt <= deadline) return stored.refreshToken ? "expired" : undefined;
    return { Authorization: `Bearer ${stored.accessToken}`, "anthropic-beta": OAUTH_BETA_HEADER };
  }

  /** `refreshOAuthToken`：并发刷新去重（pendingRefresh） */
  async refreshOAuthToken(tokens: ClaudeAiOauth): Promise<StoredTokens | null> {
    if (!tokens.refreshToken) {
      this.logger.warn("No refresh token available");
      return null;
    }
    if (this.pendingRefresh) return this.pendingRefresh;
    this.pendingRefresh = this.doRefreshOAuthToken(tokens);
    try {
      return await this.pendingRefresh;
    } finally {
      this.pendingRefresh = null;
    }
  }

  private async doRefreshOAuthToken(tokens: ClaudeAiOauth): Promise<StoredTokens | null> {
    const refreshToken = tokens.refreshToken;
    if (!refreshToken) return null;
    try {
      const config = this.deps.oauthConfig;
      const scopes = tokens.scopes.length > 0 ? tokens.scopes : this.deps.defaultScopes;
      const response = await this.deps.http.post(
        config.TOKEN_URL,
        { grant_type: "refresh_token", refresh_token: refreshToken, client_id: config.CLIENT_ID, scope: scopes.join(" ") },
        { headers: { "Content-Type": "application/json" }, timeout: 10000 },
      );
      if (response.status !== 200) {
        this.logger.error(`Token refresh failed: ${response.statusText}`);
        return null;
      }
      const body = response.data;
      const refreshed: StoredTokens = {
        accessToken: body.access_token,
        refreshToken: body.refresh_token || refreshToken,
        expiresAt: Date.now() + body.expires_in * 1000,
        ...(typeof body.refresh_token_expires_in === "number" && {
          refreshTokenExpiresAt: Date.now() + body.refresh_token_expires_in * 1000,
        }),
        scopes: body.scope ? body.scope.split(" ") : [...scopes],
        subscriptionType: tokens.subscriptionType,
        rateLimitTier: tokens.rateLimitTier,
      };
      const outcome = await this.saveOAuthTokens(refreshed, refreshToken);
      if (outcome === "superseded") {
        // 刷新期间登录被替换：以当前存储为准
        this.cachedOrgUUID = null;
        this.logger.log("The stored login changed during the token refresh; using what is stored now");
        const current = this.getOAuthTokens();
        return current?.accessToken ? current : null;
      }
      if (outcome === "saved") this.logger.log("OAuth token refreshed successfully");
      return refreshed;
    } catch (error) {
      this.logger.error(`Failed to refresh OAuth token: ${error}`);
      return null;
    }
  }

  /** `getOAuthTokens`：读凭据里的 claudeAiOauth；顺带维护 planTier 遥测桶 */
  getOAuthTokens(): StoredTokens | null {
    const stored = (this.deps.credentialStore.read() || {})?.claudeAiOauth as ClaudeAiOauth | undefined;
    if (!stored) {
      this.planTier = "other";
      return null;
    }
    this.logger.log("OAuth tokens found in secure storage");
    this.planTier = this.deps.hasClaudeAiScope(stored.scopes)
      ? planTierBucket(stored.subscriptionType ?? "", stored.rateLimitTier)
      : "other";
    return {
      accessToken: stored.accessToken,
      refreshToken: stored.refreshToken || null,
      expiresAt: stored.expiresAt || null,
      scopes: stored.scopes,
      subscriptionType: stored.subscriptionType,
      rateLimitTier: stored.rateLimitTier,
    };
  }

  /** `getApiKey`：keychain 优先，config.json 兜底 */
  getApiKey(): string | null {
    return this.getKeychainApiKey() ?? this.getConfigFileApiKey();
  }

  /** `getKeychainApiKey`：仅 darwin；服务名 lc()（无 -credentials 后缀） */
  getKeychainApiKey(): string | null {
    if (process.platform !== "darwin") return null;
    try {
      const result = this.deps.execFileSync("security", ["find-generic-password", "-a", keychainAccount(), "-w", "-s", keychainService()]);
      if (result.stdout) {
        this.logger.log("API key found in macOS keychain");
        return result.stdout.trim();
      }
    } catch {
      this.logger.log("Keychain read failed, trying file fallback");
    }
    return null;
  }

  /** `getConfigFileApiKey`：`<configDir>/config.json` 的 primaryApiKey */
  getConfigFileApiKey(): string | null {
    const configPath = path.join(this.getConfigPath(), "config.json");
    try {
      const parsed = JSON.parse(fsSync.readFileSync(configPath, "utf8")) as { primaryApiKey?: string };
      if (parsed.primaryApiKey) {
        this.logger.log("API key found in config file");
        return parsed.primaryApiKey;
      }
    } catch (error) {
      if ((error as { code?: string }).code !== "ENOENT") this.logger.warn("Failed to read config file");
    }
    return null;
  }

  /**
   * `saveOAuthTokens`：3 次尝试（间隔 100ms 递增）；mutate 内校验 refreshToken
   * 仍与保存前一致，否则返回 "superseded"（登录已被替换）。
   */
  async saveOAuthTokens(tokens: StoredTokens, previousRefreshToken: string): Promise<"saved" | "superseded" | "failed"> {
    this.logger.log("Saving OAuth tokens to secure storage");
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await this.deps.delay(100 * attempt);
      let superseded = false;
      try {
        const result = await this.deps.credentialStore.mutate((current) => {
          const existing = current.claudeAiOauth as ClaudeAiOauth | undefined;
          if (!(existing !== undefined && existing !== null && (existing.refreshToken === previousRefreshToken || existing.refreshToken === ""))) {
            superseded = true;
            return current;
          }
          const refreshTokenExpiresAt = tokens.refreshTokenExpiresAt ?? existing.refreshTokenExpiresAt;
          return {
            ...current,
            claudeAiOauth: {
              accessToken: tokens.accessToken,
              refreshToken: tokens.refreshToken || "",
              expiresAt: tokens.expiresAt || Date.now() + 3600000,
              ...(refreshTokenExpiresAt !== undefined && { refreshTokenExpiresAt }),
              scopes: tokens.scopes,
              subscriptionType: existing.subscriptionType,
              ...(existing.subscriptionTypeSource !== undefined && {
                subscriptionTypeSource: existing.subscriptionTypeSource,
                ...(existing.subscriptionTypeSource === "profile" && {
                  subscriptionTypeVerifiedAt: existing.subscriptionTypeVerifiedAt,
                }),
              }),
              rateLimitTier: existing.rateLimitTier,
            },
          };
        });
        if (superseded) return "superseded";
        if (result.success) return "saved";
      } catch (error) {
        this.logger.error(`Failed to save OAuth tokens: ${error}`);
      }
    }
    this.logger.error(
      "OAuth tokens were refreshed but could not be saved; the next refresh may fail and ask you to sign in again",
    );
    return "failed";
  }

  /** `storeOrganizationUUID`：mutate 内校验 accessToken 未变，防登录切换竞态 */
  async storeOrganizationUUID(uuid: string, accessToken: string): Promise<"stored" | "login_changed" | "unknown"> {
    let loginChanged = false;
    try {
      const result = await this.deps.credentialStore.mutate((current) => {
        if ((current.claudeAiOauth as ClaudeAiOauth | undefined)?.accessToken !== accessToken) {
          loginChanged = true;
          return current;
        }
        return current.organizationUuid === uuid ? current : { ...current, organizationUuid: uuid };
      });
      if (loginChanged) return "login_changed";
      return result.success ? "stored" : "unknown";
    } catch (error) {
      this.logger.error(`Failed to store the organization UUID: ${error}`);
      return "unknown";
    }
  }

  /** `logout`：清缓存 → darwin 清 keychain API key → 删凭据 → 从 config.json 移除 primaryApiKey */
  async logout(): Promise<boolean> {
    this.logger.log("Logging out - clearing stored credentials");
    let success = true;
    this.cachedOrgUUID = null;
    if (process.platform === "darwin") this.maybeRemoveApiKeyFromMacOSKeychain();
    await this.deps.credentialStore.delete();
    this.planTier = "other";
    const configPath = path.join(this.getConfigPath(), "config.json");
    try {
      const parsed = JSON.parse(fsSync.readFileSync(configPath, "utf8"));
      delete parsed.primaryApiKey;
      const tmpPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
      fsSync.writeFileSync(tmpPath, JSON.stringify(parsed, null, 2), "utf8");
      fsSync.renameSync(tmpPath, configPath);
    } catch (error) {
      if ((error as { code?: string }).code !== "ENOENT") success = false;
    }
    this.logger.log(`Logout ${success ? "successful" : "failed"}`);
    return success;
  }

  /** `getConfigPath`（原始 bg） */
  getConfigPath(): string {
    return this.deps.configDirPath();
  }

  /** `maybeRemoveApiKeyFromMacOSKeychain`：登出时顺手清掉 API key 条目 */
  maybeRemoveApiKeyFromMacOSKeychain(): void {
    if (process.platform !== "darwin") return;
    try {
      this.deps.execFileSync("security", ["delete-generic-password", "-a", keychainAccount(), "-s", keychainService()]);
    } catch (error) {
      this.logger.error(`Failed to remove API key from keychain: ${error}`);
    }
  }
}

// ---------------------------------------------------------------------------
// 辅助类型与函数
// ---------------------------------------------------------------------------

export interface StoredTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number | null;
  scopes: string[];
  subscriptionType?: string | null;
  rateLimitTier?: string;
  refreshTokenExpiresAt?: number;
}

/** StoredTokens → ClaudeAiOauth（用于 refreshOAuthToken 入参等窄化场景） */
function asOauth(tokens: StoredTokens): ClaudeAiOauth {
  return {
    ...tokens,
    refreshToken: tokens.refreshToken ?? undefined,
    expiresAt: tokens.expiresAt === null ? undefined : tokens.expiresAt,
  };
}

/** `dxe`：5 分钟内到期视为将过期（null=不过期） */
export function isTokenExpiring(expiresAt: number | null | undefined): boolean {
  if (expiresAt === null || expiresAt === undefined) return false;
  return Date.now() + REFRESH_MARGIN_MS >= expiresAt;
}

// keychain 服务名/账号名在此文件经注入复用 credentialStore 的派生逻辑：
// 原始调用 lc()（无 extra 后缀）与 cc()。这里用轻量本地实现（与 credentialStore.keychainServiceName
// 共享同一命名规则），避免 AuthManager 与凭据适配器的循环依赖。
function keychainService(): string {
  const suffix = process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR !== undefined ? "" : keychainDirTag();
  return `Claude Code${process.env.CLAUDE_CODE_CUSTOM_OAUTH_URL ? "-custom-oauth" : ""}${suffix}`;
}
function keychainDirTag(): string {
  if (!process.env.CLAUDE_CONFIG_DIR) return "";
  const configDir = process.env.CLAUDE_CONFIG_DIR.normalize("NFC");
  return `-${require("crypto").createHash("sha256").update(configDir).digest("hex").substring(0, 8)}`;
}
function keychainAccount(): string {
  if (process.platform === "win32") return "claude-code-user";
  const os = require("os") as typeof import("os");
  let user: string;
  try {
    user = process.env.USER || os.userInfo().username;
  } catch {
    user = "claude-code-user";
  }
  return /^[a-zA-Z0-9._-]+$/.test(user) ? user : "claude-code-user";
}
