/**
 * TeleportService（原始符号: aQ @122112-122302）——
 * 从 claude.ai 拉取远程会话列表/单会话/转录事件，并把 git origin 与本地仓库匹配。
 *
 * 来源行区间（vendor/bundle.pretty.js）：
 *   - 121957-121973  Mqe/$ir → isKnownEnvironmentKind
 *   - 121977-121997  Hir/jir → 启动失败文案（cloud environment failed to start）
 *   - 121998-122037  iQ → normalizeCcrSession（v2 裸会话 → v1 形状）
 *   - 122038-122044  Uqe → extractSessionResponse（response_shape ?? session）
 *   - 122045-122057  Fqe → deriveSessionStatus（status/worker_status 归一）
 *   - 122059-122087  uF → httpGetWithRetry（axios GET + 5xx 退避重试 2s/4s/8s/16s）
 *   - 122089-122097  sQ → authHeadersFor（Bearer/UA/anthropic-version/platform）
 *   - 122098-122099  Gir=200、Wir="ccr-byoc-2025-07-29"
 *   - 122100-122110  Bqe/Hqe → normalizeListStatus/firstGitBranch
 *   - 122112-122302  aQ 类主体（listSessionsV1/V2、teleportSession、transcript 分页）
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   aQ→TeleportService  Mqe→isKnownEnvironmentKind  $ir→KNOWN_ENVIRONMENT_KINDS
 *   Hir→environmentStartFailureText  jir→startupFailureOf  iQ→normalizeCcrSession
 *   Uqe→extractSessionResponse  Fqe→deriveSessionStatus
 *   uF→httpGetWithRetry  jqe→RETRY_BACKOFF_MS  zir→isRetryableHttpError
 *   sQ→authHeadersFor  Gir→SESSION_LIST_LIMIT  Wir→CCR_BETA_HEADER
 *   Bqe→normalizeListStatus  Hqe→firstGitBranch
 *   cF→normalizeGitOrigin（注入：git URL → "owner/name"）
 *   wa().BASE_API_URL→deps.apiBaseUrl()  uF→deps.httpClient
 */

/** 归一化后的 v1 会话（iQ 返回形状） */
export interface RemoteSessionV1 {
  type: "session";
  id: string;
  title: string | null;
  session_status: string;
  environment_id: unknown;
  environment_kind: unknown;
  created_at: unknown;
  updated_at: unknown;
  session_context: {
    sources: Array<Record<string, unknown>>;
    outcomes: unknown;
    model: unknown;
    cwd: string;
    custom_system_prompt: null;
    append_system_prompt: null;
  };
  config_read?: boolean;
  bound_device_uuid?: string;
  tags?: unknown;
  tool_host_status?: unknown;
  device_bind_posture?: unknown;
  artifacts?: unknown;
  autocompact_state?: unknown;
  agent_id?: unknown;
  self_hosted_runner_pool_id?: unknown;
  startup_failure?: string;
  pending_action?: { name: string; request_id?: string };
}

/** 已知云环境种类（原始符号: $ir/Mqe @121957） */
const KNOWN_ENVIRONMENT_KINDS = ["ec2", "bridge", "container"] as unknown[];

// 原始 $ir 的字面量集合未在还原区间内展开（121957 之前），此处按 Mqe 的
// 消费方式保留"白名单包含"语义；bridge 是 Dm 明确分支处理的一种。
function isKnownEnvironmentKind(kind: unknown): boolean {
  return typeof kind === "string" && (kind === "bridge" || KNOWN_ENVIRONMENT_KINDS.includes(kind));
}

/** 启动失败信息保鲜期（原始符号: Bir @121978 = 120000ms） */
const STARTUP_FAILURE_STALE_MS = 120000;

function isWorkerAlive(status: unknown): boolean {
  return status === "running" || status === "idle" || status === "requires_action";
}

/** 云环境启动失败的文案（原始符号: Hir @121979） */
function environmentStartFailureText(initError: Record<string, unknown>): string {
  const message = typeof initError.message === "string" ? truncateText(initError.message, 500).trim() : "";
  if (message && message !== "<nil>") return message;
  const nameRe = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
  const typed = [initError.error_type, initError.error_kind].find(
    (value) => typeof value === "string" && nameRe.test(value as string),
  );
  return typed
    ? `the cloud environment failed to start (${typed as string})`
    : "the cloud environment failed to start";
}

/** 云会话记录的启动失败摘要（原始符号: jir @121990） */
function startupFailureOf(session: Record<string, unknown>, now: number): string | undefined {
  const initError =
    session.environment_kind === "bridge" ? null : (session.external_metadata as Record<string, unknown> | undefined)?.last_init_error as Record<string, unknown> | undefined;
  if (initError) {
    const workerAlive = isWorkerAlive(session.worker_status);
    const recoverable = String(initError.recoverable) === "true";
    const at = typeof initError.at === "string" ? Date.parse(initError.at) : NaN;
    const stale = Number.isFinite(at) && now - at > STARTUP_FAILURE_STALE_MS;
    if (initError.error_kind === "environment_deleted" || (!workerAlive && (!recoverable || stale))) {
      return environmentStartFailureText(initError);
    }
  }
  if (session.status === "failed") return "the cloud environment could not be provisioned";
  return;
}

function truncateText(text: string, limit: number): string {
  return text.length <= limit ? text : text.slice(0, limit);
}

/** v2 裸会话 → v1 形状（原始符号: iQ @121998） */
export function normalizeCcrSession(
  raw: Record<string, unknown>,
  clock: { serverNow?: number } = {},
): RemoteSessionV1 {
  const status = raw.status === "archived" ? "archived" : ((raw.worker_status as string | undefined) ?? "idle");
  const pending = status === "requires_action" ? ((raw.external_metadata as Record<string, unknown> | undefined)?.pending_action as Record<string, unknown> | undefined) : undefined;
  const config = raw.config as Record<string, unknown> | undefined;
  const externalMetadata = raw.external_metadata as Record<string, unknown> | undefined;
  return {
    type: "session",
    id: raw.id as string,
    title: (raw.title as string | undefined) || null,
    session_status: status,
    environment_id: raw.environment_id,
    environment_kind: raw.environment_kind,
    created_at: raw.created_at,
    updated_at: ("updated_at" in raw ? raw.updated_at : raw.last_event_at) ?? raw.created_at,
    session_context: {
      sources: ((config?.sources as Array<Record<string, unknown>> | undefined) ?? []),
      outcomes: config?.outcomes ?? null,
      model: config?.model ?? null,
      cwd: "",
      custom_system_prompt: null,
      append_system_prompt: null,
    },
    ...(config != null && { config_read: true }),
    bound_device_uuid: (raw.bound_device_uuid as string | undefined)?.toLowerCase(),
    ...(raw.tags !== undefined && { tags: raw.tags }),
    ...(externalMetadata?.tool_host_status != null && { tool_host_status: externalMetadata.tool_host_status }),
    ...(externalMetadata?.device_bind_posture != null && { device_bind_posture: externalMetadata.device_bind_posture }),
    ...(externalMetadata?.artifacts != null && { artifacts: externalMetadata.artifacts }),
    ...(externalMetadata?.autocompact_state != null && { autocompact_state: externalMetadata.autocompact_state }),
    ...(raw.agent_id != null && { agent_id: raw.agent_id }),
    ...(raw.self_hosted_runner_pool_id != null && { self_hosted_runner_pool_id: raw.self_hosted_runner_pool_id }),
    startup_failure: startupFailureOf(raw, clock.serverNow ?? Date.now()),
    ...(typeof pending?.tool_name === "string" && {
      pending_action: {
        name: pending.tool_name as string,
        ...(typeof pending.request_id === "string" && pending.request_id !== "" && { request_id: pending.request_id as string }),
      },
    }),
  };
}

/** v2 响应解包（原始符号: Uqe @122038：response_shape ?? session） */
export function extractSessionResponse(payload: unknown): Record<string, unknown> | undefined {
  if (payload === null || typeof payload !== "object") return;
  const container = payload as Record<string, unknown>;
  const session = (container.response_shape ?? container.session) as Record<string, unknown> | undefined;
  if (session === null || typeof session !== "object" || typeof session.id !== "string") return;
  return session;
}

/** v2 状态归一（原始符号: Fqe @122045） */
export function deriveSessionStatus(raw: Record<string, unknown>): string {
  switch (raw.status) {
    case "archived":
      return "archived";
    case "failed":
      return "failed";
    case "paused":
      return raw.worker_status === "requires_action" ? "requires_action" : "idle";
    default:
      switch (raw.worker_status) {
        case undefined:
        case "":
        case "WORKER_STATUS_UNSPECIFIED":
          return "pending";
        case "running":
          return raw.connection_status === "disconnected" ? "idle" : "running";
        case "requires_action":
          return "requires_action";
        default:
          return "idle";
      }
  }
}

/* ------------------------------------------------------------------ */
/* HTTP（原始 uF/sQ @122059-122097）                                    */
/* ------------------------------------------------------------------ */

/** 退避序列（原始符号: jqe @122059） */
const RETRY_BACKOFF_MS = [2000, 4000, 8000, 16000];

/** 单次 HTTP 响应的最小面 */
export interface HttpResponseLike<T = unknown> {
  status: number;
  statusText?: string;
  data: T;
}

/** HTTP 请求配置的最小面（原 axios config 的子集） */
export interface HttpRequestConfig {
  headers?: Record<string, string>;
  params?: Record<string, unknown>;
  timeout?: number;
  validateStatus?: (status: number) => boolean;
}

/** HTTP GET 客户端（注入；原为 axios.Ws.get） */
export type HttpGetClient = <T = unknown>(url: string, config?: HttpRequestConfig) => Promise<HttpResponseLike<T>>;

function isRetryableHttpError(error: unknown): boolean {
  // 原始 zir：非 axios 错误不可重试；无响应（网络层）可重试；5xx 可重试。
  const status = (error as { response?: { status?: number } } | undefined)?.response?.status;
  if (status === undefined) return true;
  return status >= 500;
}

/** GET + 5xx 退避重试（原始符号: uF @122076） */
export async function httpGetWithRetry<T = unknown>(
  client: HttpGetClient,
  url: string,
  config?: HttpRequestConfig,
): Promise<HttpResponseLike<T>> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_BACKOFF_MS.length; attempt++) {
    try {
      return (await client<T>(url, config)) as HttpResponseLike<T>;
    } catch (error) {
      lastError = error;
      if (!isRetryableHttpError(error)) throw error;
      if (attempt >= RETRY_BACKOFF_MS.length) throw error;
      const backoff = RETRY_BACKOFF_MS[attempt] ?? 2000;
      await new Promise((resolve) => setTimeout(resolve, backoff));
    }
  }
  throw lastError;
}

/** API 鉴权头（原始符号: sQ @122089） */
export function authHeadersFor(accessToken: string, client: { userAgent: string; platform?: string }): Record<string, string> {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    "User-Agent": client.userAgent,
    "anthropic-version": "2023-06-01",
    ...(client.platform && { "anthropic-client-platform": client.platform }),
  };
}

/** 会话列表上限（原始符号: Gir @122098 = 200） */
export const SESSION_LIST_LIMIT = 200;
/** CCR v2 beta 头（原始符号: Wir @122099 = "ccr-byoc-2025-07-29"） */
export const CCR_BETA_HEADER = "ccr-byoc-2025-07-29";

/** 列表状态归一（原始符号: Bqe @122100） */
export function normalizeListStatus(status: string): string {
  switch (status) {
    case "running":
    case "requires_action":
      return status;
    default:
      return "idle";
  }
}

/** 第一个 git 分支（原始符号: Hqe @122109） */
export function firstGitBranch(session: RemoteSessionV1): string | undefined {
  const outcomes = session.session_context.outcomes as Array<Record<string, unknown>> | undefined;
  return (outcomes?.find((outcome) => outcome.type === "git_repository") as { git_info?: { branches?: string[] } } | undefined)
    ?.git_info?.branches?.[0];
}

/* ------------------------------------------------------------------ */
/* 错误类型（原始 sS/D3 @52776-52785，引用区）                          */
/* ------------------------------------------------------------------ */

/** 请求未发送（原始符号: sS @52776） */
export class RequestNotSent extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RequestNotSent";
  }
}

/** 存储登录已过期（原始符号: D3 @52782） */
export class StoredTokenExpired extends RequestNotSent {
  constructor() {
    super("The stored login is expired or absent; not refreshing it");
    this.name = "StoredTokenExpired";
  }
}

/* ------------------------------------------------------------------ */
/* TeleportService（原始 aQ @122112-122302）                            */
/* ------------------------------------------------------------------ */

/** 远程会话列表项（fetchRemoteSessions 的映射产物） */
export interface RemoteSessionListItem {
  id: string;
  lastModified: number;
  summary: string;
  isRemote: boolean;
  remoteRepo?: { owner: string; name: string; branch?: string };
  status: string;
}

/** 单会话元信息（fetchTeleportSession 的产物） */
export interface TeleportSessionInfo {
  branch?: string;
  title?: string;
  environmentKind?: string;
}

/** TeleportService 的外部协作面（原 aQ 构造 6 参中非本域的部分） */
export interface TeleportServiceDeps {
  authManager: {
    getAuthHeaders(): Promise<Record<string, string> | undefined> | Record<string, string> | undefined;
    getAuthHeadersWithoutRefresh?(): Promise<Record<string, string> | "expired" | undefined>;
    getOrganizationUUID?(): string | undefined;
    fetchOrganizationUUID(): Promise<string | undefined>;
    isNonessentialTrafficDisabled?(): boolean;
  };
  logger: { log(m: string, ...r: unknown[]): void; warn(m: string, ...r: unknown[]): void; error(m: string, ...r: unknown[]): void };
  httpClient: HttpGetClient;
  /** API 基址（原 wa().BASE_API_URL） */
  apiBaseUrl(): string;
  /** git URL → "owner/name"（原始符号: cF @33207） */
  normalizeGitOrigin(url: string): string | null;
  /** 跑 git 命令（原始 Yi(() => Pn("git", …))，由宿主注入） */
  runGit(args: string[]): Promise<{ exitCode: number; stdout: string } | null | undefined>;
  /** 工作区是否拒绝 git 操作（返回拒绝原因文案） */
  workspaceGitRefusal(): Promise<string | undefined>;
  /** 宿主客户端标识（原始 this.client，供 authHeadersFor 的 UA/platform） */
  client: { userAgent: string; platform?: string };
}

/** 请求超时（原始 listSessionsV1/V2 与 fetchTeleportSession 均为 15000ms） */
const API_TIMEOUT_MS = 15000;
/** 转录分页超时（原始 fetchLogsViaCCR = 20000ms） */
const TRANSCRIPT_TIMEOUT_MS = 20000;
/** 转录分页上限（原始 for 循环 100 页） */
const TRANSCRIPT_MAX_PAGES = 100;

/**
 * 远程会话传送服务（原始符号: aQ @122112）。
 * - useCcrV2SessionApi 为真走 /v1/code/sessions（v2），否则 /v1/sessions（v1）；
 * - 转录一律走 /v1/code/sessions/<id>/teleport-events 的 cursor 分页。
 */
export class TeleportService {
  private authManager: TeleportServiceDeps["authManager"];
  private logger: TeleportServiceDeps["logger"];
  private cwd: string;
  private client: TeleportServiceDeps["client"];
  private useCcrV2SessionApi: () => boolean;
  private workspaceGitRefusal: () => Promise<string | undefined>;
  private deps: Omit<TeleportServiceDeps, "authManager" | "logger" | "client">;
  private currentRepoCache: string | null | undefined = undefined;

  constructor(
    authManager: TeleportServiceDeps["authManager"],
    logger: TeleportServiceDeps["logger"],
    cwd: string,
    client: TeleportServiceDeps["client"],
    useCcrV2SessionApi: () => boolean,
    workspaceGitRefusal: () => Promise<string | undefined>,
    deps: Omit<TeleportServiceDeps, "authManager" | "logger" | "cwd" | "client">,
  ) {
    this.authManager = authManager;
    this.logger = logger;
    this.cwd = cwd;
    this.client = client;
    this.useCcrV2SessionApi = useCcrV2SessionApi;
    this.workspaceGitRefusal = workspaceGitRefusal;
    this.deps = deps;
  }

  /** v1 + beta 头（原始符号: compatHeaders @122135） */
  private compatHeaders(accessToken: string, orgUUID: string): Record<string, string> {
    return { ...authHeadersFor(accessToken, this.client), "anthropic-beta": CCR_BETA_HEADER, "x-organization-uuid": orgUUID };
  }

  /** 当前仓库（原始符号: detectCurrentRepository @122137；缓存） */
  async detectCurrentRepository(): Promise<string | null> {
    if (this.currentRepoCache !== undefined) return this.currentRepoCache;
    if ((await this.workspaceGitRefusal()) !== undefined) return null;
    const result = await this.deps.runGit(["remote", "get-url", "origin"]).catch(() => undefined);
    if (result === undefined) {
      this.currentRepoCache = null;
      return null;
    }
    if (result === null || result.exitCode === -1) return null;
    const origin = result.exitCode === 0 ? this.deps.normalizeGitOrigin(result.stdout.trim()) : null;
    this.currentRepoCache = origin;
    return origin;
  }

  private async prepareApiRequest(): Promise<{ accessToken: string; orgUUID: string } | null> {
    return this.apiRequestFor(await this.authManager.getAuthHeaders());
  }

  /** 从鉴权头里取 token + 组织 id（原始符号: apiRequestFor @122152） */
  private async apiRequestFor(headers: Record<string, string> | undefined | "expired"): Promise<{ accessToken: string; orgUUID: string } | null> {
    if (!headers || headers === "expired" || !(headers as Record<string, string>).Authorization) {
      this.logger.warn("No OAuth token available for teleport");
      return null;
    }
    const accessToken = (headers as Record<string, string>).Authorization.replace("Bearer ", "");
    let orgUUID = this.authManager.getOrganizationUUID?.();
    if (!orgUUID) orgUUID = await this.authManager.fetchOrganizationUUID();
    if (!orgUUID) {
      this.logger.error("No organization UUID available");
      return null;
    }
    return { accessToken, orgUUID };
  }

  /** 远程会话列表（原始符号: fetchRemoteSessions @122163） */
  async fetchRemoteSessions(options: { refreshLogin: boolean }): Promise<RemoteSessionListItem[]> {
    const { refreshLogin } = options;
    if (!refreshLogin && this.authManager.isNonessentialTrafficDisabled?.()) {
      throw new RequestNotSent("Nonessential traffic is disabled; no background session list is sent");
    }
    const headers = refreshLogin
      ? await this.authManager.getAuthHeaders()
      : this.authManager.getAuthHeadersWithoutRefresh
        ? await this.authManager.getAuthHeadersWithoutRefresh()
        : await this.authManager.getAuthHeaders();
    if (headers === "expired" || (!refreshLogin && !(headers as Record<string, string> | undefined)?.Authorization)) {
      throw new StoredTokenExpired();
    }
    const creds = await this.apiRequestFor(headers as Record<string, string>);
    if (!creds) throw Error("Failed to connect to remote server");
    const { accessToken, orgUUID } = creds;
    try {
      const sessions = this.useCcrV2SessionApi()
        ? await this.listSessionsV2(accessToken)
        : await this.listSessionsV1(accessToken, orgUUID);
      const repo = await this.detectCurrentRepository();
      let filtered: RemoteSessionV1[];
      if (repo) {
        filtered = sessions.filter((session) => {
          const source = session.session_context.sources.find((s) => s.type === "git_repository") as { url?: string } | undefined;
          if (!source?.url) return false;
          return this.deps.normalizeGitOrigin(source.url) === repo;
        });
      } else filtered = sessions;
      const items = filtered.map((session) => {
        const source = session.session_context.sources.find((s) => s.type === "git_repository") as { url?: string } | undefined;
        let remoteRepo: { owner: string; name: string; branch?: string } | undefined;
        if (source?.url) {
          const origin = this.deps.normalizeGitOrigin(source.url);
          if (origin) {
            const [owner, name] = origin.split("/");
            if (owner && name) {
              const branch = firstGitBranch(session);
              remoteRepo = { owner, name, branch: branch || undefined };
            }
          }
        }
        return {
          id: session.id,
          lastModified: new Date(session.updated_at as string).getTime(),
          summary: session.title || "Untitled",
          isRemote: true,
          remoteRepo,
          status: normalizeListStatus(session.session_status),
        };
      });
      this.logger.log(`Fetched ${items.length} remote sessions`);
      return items;
    } catch (error) {
      this.logger.error(`Error fetching remote sessions: ${error}`);
      throw error;
    }
  }

  /** v1 会话列表（原始符号: listSessionsV1 @122200） */
  private async listSessionsV1(accessToken: string, orgUUID: string): Promise<RemoteSessionV1[]> {
    const url = `${this.deps.apiBaseUrl()}/v1/sessions`;
    const response = await httpGetWithRetry<Record<string, unknown>>(this.deps.httpClient, url, {
      headers: this.compatHeaders(accessToken, orgUUID),
      timeout: API_TIMEOUT_MS,
    });
    if (response.status !== 200) throw Error(`Failed to fetch remote sessions: ${response.status} ${response.statusText ?? ""}`);
    return (response.data as { data: RemoteSessionV1[] }).data;
  }

  /** v2 会话列表（原始符号: listSessionsV2 @122208） */
  private async listSessionsV2(accessToken: string): Promise<RemoteSessionV1[]> {
    const url = `${this.deps.apiBaseUrl()}/v1/code/sessions`;
    const response = await httpGetWithRetry<Record<string, unknown>>(this.deps.httpClient, url, {
      headers: authHeadersFor(accessToken, this.client),
      params: { limit: SESSION_LIST_LIMIT },
      timeout: API_TIMEOUT_MS,
    });
    if (response.status !== 200) throw Error(`Failed to fetch remote sessions: ${response.status} ${response.statusText ?? ""}`);
    return (response.data as { data: Array<Record<string, unknown>> }).data.map((raw) => ({
      ...normalizeCcrSession(raw),
      id: raw.id as string,
      session_status: deriveSessionStatus(raw),
    }));
  }

  /** 会话 + 转录（原始符号: teleportSession @122224） */
  async teleportSession(sessionId: string): Promise<(TeleportSessionInfo & { messages: unknown[] }) | null> {
    const info = await this.fetchTeleportSession(sessionId);
    if (!info) return null;
    const messages = await this.fetchTeleportTranscript(sessionId);
    return messages === null ? null : { ...info, messages };
  }

  /** 单会话元信息（原始符号: fetchTeleportSession @122231） */
  async fetchTeleportSession(sessionId: string): Promise<TeleportSessionInfo | null> {
    const creds = await this.prepareApiRequest();
    if (!creds) return null;
    const { accessToken, orgUUID } = creds;
    try {
      const v2 = this.useCcrV2SessionApi();
      const compatHeaders = this.compatHeaders(accessToken, orgUUID);
      const url = v2
        ? `${this.deps.apiBaseUrl()}/v1/code/sessions/${sessionId}`
        : `${this.deps.apiBaseUrl()}/v1/sessions/${sessionId}`;
      const response = await httpGetWithRetry<Record<string, unknown>>(this.deps.httpClient, url, {
        headers: v2 ? authHeadersFor(accessToken, this.client) : compatHeaders,
        timeout: API_TIMEOUT_MS,
        validateStatus: (status) => status < 500,
      });
      if (response.status !== 200) {
        if (response.status === 404) {
          this.logger.error(`Session not found: ${sessionId}`);
          return null;
        }
        if (response.status === 401) {
          this.logger.error("Session expired, please login again");
          return null;
        }
        this.logger.error(`Failed to fetch session: ${response.status}`);
        return null;
      }
      let normalized: Record<string, unknown>;
      if (v2) {
        const session = extractSessionResponse(response.data);
        if (!session) {
          this.logger.error(`Session not owned by this account: ${sessionId}`);
          return null;
        }
        normalized = normalizeCcrSession(session) as unknown as Record<string, unknown>;
      } else normalized = response.data as Record<string, unknown>;
      return {
        branch: firstGitBranch(normalized as unknown as RemoteSessionV1),
        title: (normalized.title as string | undefined) || undefined,
        ...(isKnownEnvironmentKind(normalized.environment_kind) && { environmentKind: normalized.environment_kind as string }),
      };
    } catch (error) {
      this.logger.error(`Error reading session ${sessionId}: ${error}`);
      return null;
    }
  }

  /** 转录事件（原始符号: fetchTeleportTranscript @122266） */
  async fetchTeleportTranscript(sessionId: string): Promise<unknown[] | null> {
    const creds = await this.prepareApiRequest();
    if (!creds) return null;
    try {
      const payloads = await this.fetchLogsViaCCR(sessionId, this.compatHeaders(creds.accessToken, creds.orgUUID));
      if (payloads === null) {
        this.logger.error(`Failed to fetch session logs for ${sessionId}`);
        return null;
      }
      this.logger.log(`Fetched ${payloads.length} log entries for session ${sessionId}`);
      return payloads;
    } catch (error) {
      this.logger.error(`Error reading the transcript of session ${sessionId}: ${error}`);
      return null;
    }
  }

  /** teleport-events cursor 分页（原始符号: fetchLogsViaCCR @122276） */
  private async fetchLogsViaCCR(sessionId: string, headers: Record<string, string>): Promise<unknown[] | null> {
    const url = `${this.deps.apiBaseUrl()}/v1/code/sessions/${sessionId}/teleport-events`;
    const payloads: unknown[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < TRANSCRIPT_MAX_PAGES; page++) {
      const params: Record<string, unknown> = { limit: 1000 };
      if (cursor !== undefined) params.cursor = cursor;
      let response: HttpResponseLike<Record<string, unknown>>;
      try {
        response = await httpGetWithRetry<Record<string, unknown>>(this.deps.httpClient, url, {
          headers,
          params,
          timeout: TRANSCRIPT_TIMEOUT_MS,
          validateStatus: (status) => status < 500,
        });
      } catch (error) {
        this.logger.warn(`CCR teleport-events fetch failed on page ${page + 1} for ${sessionId}: ${error}`);
        return null;
      }
      if (response.status !== 200) {
        this.logger.warn(`CCR teleport-events returned ${response.status} on page ${page + 1} for ${sessionId}`);
        return null;
      }
      const events = (response.data as { data?: unknown } | undefined)?.data;
      if (!Array.isArray(events)) {
        this.logger.warn(
          `CCR teleport-events returned 200 with a body that holds no event list on page ${page + 1} for ${sessionId}`,
        );
        return null;
      }
      for (const event of events as Array<Record<string, unknown>>) {
        if (event.payload) payloads.push(event.payload);
      }
      cursor = response.data.next_cursor as string | undefined;
      if (!cursor) return payloads;
    }
    this.logger.warn(`CCR teleport-events hit ${TRANSCRIPT_MAX_PAGES}-page cap for ${sessionId}`);
    return payloads;
  }
}
