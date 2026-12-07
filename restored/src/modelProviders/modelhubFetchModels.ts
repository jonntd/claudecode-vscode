// 有意添加(非原版):移植自 ZCodium packages/services/src/model-provider/modelhubFetchModels.ts(zcode-patcher --modelhub 原生版)。
// 逐字移植(含三方言候选 URL/视觉名猜测/自然排序);桌面 IPC 与探测链路属 ZCodium 平台面,本宿主走 VSCode 扩展 RPC 直调。
// `apiKey` 只在本次请求内使用:不写日志、不落盘。
//
// ModelhubFetchModelsRequest = { baseUrl, apiKey?, headers?, dialect? }
// ModelhubFetchModelsResult  = { ok: true, models: [{id, visionGuess}] } | { ok: false, error }

export interface ModelhubFetchModelsRequest {
  readonly baseUrl: string;
  readonly apiKey?: string;
  readonly headers?: Record<string, string>;
  readonly dialect?: string;
}

export interface ModelhubModelSummary {
  readonly id: string;
  readonly visionGuess: boolean;
}

export type ModelhubFetchModelsResult =
  | { readonly ok: true; readonly models: readonly ModelhubModelSummary[] }
  | { readonly ok: false; readonly error: string };

/** 兼容 anthropic / gemini / openai-compatible 三种渠道方言的 `/models` 端点（按顺序尝试）。 */
export function candidateModelListUrls(baseUrl: string, dialect: string): string[] {
  const clean = baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/v1\/(messages|chat\/completions|responses)$/i, "/v1")
    .replace(/\/(messages|chat\/completions|responses)$/i, "");
  if (dialect === "anthropic") {
    const root = clean.replace(/\/v1$/i, "");
    return [`${root}/v1/models`, `${root}/models`];
  }
  if (dialect === "gemini") {
    const root = clean.replace(/\/v1beta$/i, "");
    return [`${root}/v1beta/models`, `${root}/models`];
  }
  if (/\/v\d+[a-z]*$/i.test(clean)) {
    return [`${clean}/models`];
  }
  return [`${clean}/v1/models`, `${clean}/models`];
}

/** 与官方「平均缓存命中率」无关；此处按模型名猜测视觉能力（探测器不可用时的兜底）。 */
const VISION_ID_PATTERN =
  /(vision|vl-|gpt-4o|gpt-4\.1|gpt-5|claude|gemini|qwen.*vl|glm-4v|glm-5|internvl|llava|pixtral|o4-|omni|doubao.*vision|step-1v|deepseek-vision)/i;

/** 按渠道方言拼请求头；视觉探测（probeVision）复用同一份，避免两种实现漂移。 */
export function buildModelhubHeaders(
  baseUrl: string,
  apiKey: string | undefined,
  headers: Record<string, string> | undefined,
  dialect: string,
): Record<string, string> {
  void baseUrl;
  const merged: Record<string, string> = { "Content-Type": "application/json" };
  Object.assign(merged, headers && typeof headers === "object" ? headers : {});
  if (apiKey) {
    merged.Authorization = `Bearer ${apiKey}`;
    if (dialect === "anthropic") merged["x-api-key"] = apiKey;
    if (dialect === "gemini") {
      merged["x-goog-api-key"] = apiKey;
      delete merged.Authorization;
    }
  }
  return merged;
}

function normalizeBaseUrl(value: string | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/\/+$/, "");
}

/**
 * 拉取渠道的模型列表。逐个候选 URL 尝试，命中第一个可用响应即返回；
 * 全部失败时返回**最后一个**原因（便于设置页直接展示，如 404 / 非 JSON / 网络错误）。
 */
export async function fetchModelhubModels(
  payload: ModelhubFetchModelsRequest,
): Promise<ModelhubFetchModelsResult> {
  try {
    const baseUrl = normalizeBaseUrl(payload.baseUrl);
    if (!baseUrl) return { ok: false, error: "baseUrl is empty" };
    const dialect = String(payload.dialect ?? "openai-compatible");
    const headers = buildModelhubHeaders(baseUrl, payload.apiKey, payload.headers, dialect);
    let lastError: string | null = null;
    for (const url of candidateModelListUrls(baseUrl, dialect)) {
      let response: Response;
      try {
        response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(15_000) });
      } catch (error) {
        const cause = (error as { cause?: { code?: string } })?.cause?.code;
        lastError = String(cause || (error as Error)?.message || error);
        continue;
      }
      if (response.status === 404) {
        lastError = `404 at ${url}`;
        continue;
      }
      const contentLength = Number(response.headers.get("content-length") ?? "0");
      if (Number.isFinite(contentLength) && contentLength > 4 * 1024 * 1024) {
        lastError = `response too large (${contentLength} bytes) at ${url}`;
        continue;
      }
      const text = await response.text();
      if (text.length > 4 * 1024 * 1024) {
        lastError = `response too large (${text.length} chars) at ${url}`;
        continue;
      }
      if (!response.ok) {
        lastError = `HTTP ${response.status}: ${text.slice(0, 300)}`;
        continue;
      }
      let json: unknown;
      try {
        json = JSON.parse(text) as unknown;
      } catch {
        lastError = `response is not JSON (HTML page?) at ${url}`;
        continue;
      }
      const raw = Array.isArray(json)
        ? json
        : ((json as { data?: unknown[] })?.data ?? (json as { models?: unknown[] })?.models ?? []);
      const ids = (raw as unknown[])
        .map((item) =>
          typeof item === "string"
            ? item
            : String((item as { id?: string })?.id ?? (item as { name?: string })?.name ?? ""),
        )
        .filter(Boolean);
      const naturalOrder = (a: string, b: string) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
      return {
        ok: true,
        models: [...new Set(ids)].sort(naturalOrder).map((id) => ({
          id,
          visionGuess: VISION_ID_PATTERN.test(id),
        })),
      };
    }
    return { ok: false, error: lastError ?? "404: no /models endpoint found" };
  } catch (error) {
    return { ok: false, error: String((error as Error)?.message || error) };
  }
}
