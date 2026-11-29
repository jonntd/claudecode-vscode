/**
 * modelCatalog —— model-catalog 域：烤入模型目录 + 模型 id 解析族 + 能力查询 + 叙述签名探测。
 *
 * 为 src/bridge/cliBridgeManager.ts resolveDeps 的 `stampNarrationHints` 缺省还原
 * （原始 Iqe，bundle.pretty.js @121957-121970）。消费链与行号：
 *   cliBridgeManager.stampReplayedFrames（原 @126873-126875，gate=stampReplayedNarrationHints，
 *   基类缺省 false @122595、面板 surface 置 true @136047，见 src/controller/channel.ts:997）
 *     → Iqe（@121957-121970）
 *         → Pqe（@121925-121933）：定位 narration thinking 块下标
 *             → Rir（@121913-121924）：signature protobuf 探测
 *                 → Oqe/tQ/xir/lF/kqe（@121833-121911）+ Air/Tir/kir/Rqe 常量（@121893-121896）
 *         → Oir（@121934-121938）："hidden vs faint" 判定
 *             → QJ（@121724-121726）→ yir/bir（@121733-121755，env 覆盖 CLAUDE_CODE_MODEL_CAPABILITIES）
 *               → gir/_ir/hir（@121727-121732、121721-121723，烤入能力成员判定）
 *             → Iir（@121944-121956）/ Pir（@121939-121943）：模型 id 解析
 *                 → sF/vir/Sir/aF/xqe/Eir（@121760-121809）+ Lye（@20893）
 *                 → Cqe/wqe/JJ/mir（@121695-121723）+ Eqe 数据表（@120796-121574）
 *
 * 原始压缩符号 → 新命名对照表：
 *   Eqe→BAKED_MODEL_CATALOG（数据表逐字转录；提取方法见该常量上方注记）
 *   uir→createCatalogState  XJ→getCatalogState（ZJ→catalogStateSingleton）
 *   mir→buildCatalogIndex  JJ→getCatalogIndex  wqe→getCatalog
 *   Cqe→catalogIdForProviderId  hir→catalogEntryForId
 *   QJ→modelCapability  gir→lookupCapability  _ir→bakedHasCapability
 *   yir→envCapabilityOverride  bir→parseCapabilityEnvSpec  eQ→stripAnsiBold
 *   Lye→PROVIDER_REGION_PREFIXES（Nye 未还原：本消费链不消费，见"还原省略"）
 *   sF→parseModelId  Sir→isCanonicalSuffix  aF→hasNoTrailer  Eir→compareParsedVersions
 *   xqe→sameParsedVersion  vir→matchModelBase
 *   Cir→NARRATION_UTF8_DECODER  tQ→readVarint  xir→walkProtobufFields
 *   lF→findProtobufField  kqe→decodeProtobufUtf8
 *   Air/Tir/kir→SIGNATURE_FIELD_OUTER/SIGNATURE_FIELD_INNER/NARRATION_TEXT_FIELD
 *   Rqe→NARRATION_MARKER  Oqe→decodeNarrationSignature  nQ→signatureDecodeMemo
 *   Rir→isNarrationThinkingBlock（Aqe/wir/Tqe→claimNarrationError，见"还原省略"）
 *   Pqe→narrationBlockIndexes  Oir→narrationHintForModel
 *   Pir→stripModelTrailer  Iir→resolveCanonicalModelId  Iqe→stampNarrationHints
 *
 * 还原省略（消费面之外）：
 *   - dir/vqe/pir/fir/C_o（@121590-121694）zod schema：Eqe 已是字面量数据，
 *     mir/JJ 装配不经 zod 解析，本域运行时无消费；
 *   - Nye（@20893，EK 模块的另一区域前缀表）：本消费链仅用 Lye；
 *   - XJ 状态的 canonicalNameMemo/mainLoopCanonical/modelKnowledge 消费方
 *     （canonical-name 等其余域）：字段按 uir（@121576-121584）原样保留恒缺省，
 *     servedCapabilityLookup 由其他域注入、本域缺省 undefined → gir 直接走 _ir 烤入判定；
 *   - Tqe 的宿主级 claim 容器（lt/Hn 注入域，@121828-121831）：本域仅消费
 *     "narration_classifier_error" 一个 claim 键，以模块级 Set 等价实现 claim-once 语义；
 *     上报用 logError（原始 to @17054，已在 src/env/errorQueue.ts 还原）。
 */

import { envProxy } from "../env/envProxy";
import { logError } from "../env/errorQueue";

/* ------------------------------------------------------------------ */
/* 类型：目录数据形状（对应 dir/vqe/pir/fir/C_o @121590-121694 的数据面） */
/* ------------------------------------------------------------------ */

/** dir（@121590-121601）：per-provider 模型 id 键集合。 */
export type ProviderIdKey =
  | "first_party"
  | "bedrock"
  | "vertex"
  | "foundry"
  | "anthropic_aws"
  | "anthropic_google_cloud"
  | "mantle"
  | "gateway";

/** vqe（@121602-121621）：定价档形状。 */
export interface ModelPricingTier {
  input: number;
  output: number;
  cache_write_5m?: number;
  cache_write_1h?: number;
  cache_read?: number;
  web_search?: number;
  long_prompt?: {
    above_prompt_tokens: number;
    input: number;
    output: number;
    cache_write_5m?: number;
    cache_write_1h?: number;
    cache_read?: number;
  };
}

/** pir（@121622-121681）：单模型条目形状。 */
export interface ModelEntry {
  id: string;
  family: string;
  display_name: string;
  slogan?: string;
  knowledge_cutoff?: string;
  provider_ids: Partial<Record<ProviderIdKey, string | null>>;
  eager_input_streaming?: { bedrock?: boolean; vertex?: boolean };
  vertex_region_env_var?: string;
  fallback_3p?: string;
  context?: {
    window: number;
    maximum_window?: number;
    native_1m?: boolean;
    supports_1m_beta?: boolean;
    clamp_long_context_without_beta?: boolean;
    supports_1m_suffix?: boolean;
  };
  max_output_tokens?: { default: number; upper: number };
  pricing?: string | ModelPricingTier;
  capabilities: string[];
  default_effort?: "low" | "medium" | "high" | "xhigh" | "max";
  effort_cost_index?: { low?: number; medium?: number; high?: number; xhigh?: number; max?: number };
  image_limits?: { maxWidth?: number; maxHeight?: number; maxImageTokens?: number; maxBase64Size?: number };
  advisor_rank?: number;
  fallback_chain?: string[];
  picker?: { section?: "main" | "overflow" | "deprecated"; badge?: string; disabled_reason?: string; tiers?: string[] };
  deprecation?: { retirement_dates?: Record<string, string>; remapped_to?: string };
  min_cli_version?: string;
}

/** fir（@121682）：别名条目形状。 */
export interface ModelAliasEntry {
  default: string;
  per_provider?: Record<string, string>;
}

/** C_o（@121683-121694）：目录顶层形状。 */
export interface ModelCatalogData {
  "//"?: string;
  schema_version: number;
  pricing_tiers: Record<string, ModelPricingTier>;
  models: ModelEntry[];
  aliases: Record<string, ModelAliasEntry>;
  defaults: Record<string, string>;
  best?: string;
  latest_per_family: Record<string, string>;
  alias_migration: Record<string, string>;
}
// [数据表] Eqe → BAKED_MODEL_CATALOG（bundle.pretty.js @120796-121574，779 行逐字转录；
// 提取方法：脚本按行区间截取 → "!0/!1"→true/false 布尔字面量还原（37 处，区间内无字符串
// 含该记号，已验证）→ node 解析校验（22 models / 11 pricing_tiers / 4 aliases）→
// 首条 claude-3-5-haiku 与末条 claude-mythos-5-1 人工比对原文。
export const BAKED_MODEL_CATALOG: ModelCatalogData = {
  "//": "Hand-maintained baked-in model catalog — the source of truth for per-model provider IDs and metadata. On model launch add one entry to `models` below; `bun run generate:model-catalog` validates this file against the schema and formats it.",
  schema_version: 1,
  pricing_tiers: {
    tier_2_10: { input: 2, output: 10, cache_write_5m: 2.5, cache_write_1h: 4, cache_read: 0.2, web_search: 0.01 },
    tier_2_10_cache_read_0_10: {
      input: 2,
      output: 10,
      cache_write_5m: 2.5,
      cache_write_1h: 4,
      cache_read: 0.1,
      web_search: 0.01,
    },
    tier_3_15: { input: 3, output: 15, cache_write_5m: 3.75, cache_write_1h: 6, cache_read: 0.3, web_search: 0.01 },
    tier_5_25: { input: 5, output: 25, cache_write_5m: 6.25, cache_write_1h: 10, cache_read: 0.5, web_search: 0.01 },
    tier_15_75: { input: 15, output: 75, cache_write_5m: 18.75, cache_write_1h: 30, cache_read: 1.5, web_search: 0.01 },
    tier_10_50: { input: 10, output: 50, cache_write_5m: 12.5, cache_write_1h: 20, cache_read: 1, web_search: 0.01 },
    tier_10_50_cache_read_0_25: {
      input: 10,
      output: 50,
      cache_write_5m: 12.5,
      cache_write_1h: 20,
      cache_read: 0.25,
      web_search: 0.01,
    },
    tier_4_20_cache_read_0_20: {
      input: 4,
      output: 20,
      cache_write_5m: 5,
      cache_write_1h: 8,
      cache_read: 0.2,
      web_search: 0.01,
    },
    haiku_35: { input: 0.8, output: 4, cache_write_5m: 1, cache_write_1h: 1.6, cache_read: 0.08, web_search: 0.01 },
    haiku_45: { input: 1, output: 5, cache_write_5m: 1.25, cache_write_1h: 2, cache_read: 0.1, web_search: 0.01 },
    haiku_55: {
      input: 0.1,
      output: 0.5,
      cache_write_5m: 0.125,
      cache_write_1h: 0.2,
      cache_read: 0.01,
      web_search: 0.01,
      long_prompt: {
        above_prompt_tokens: 1e5,
        input: 0.5,
        output: 2.5,
        cache_write_5m: 0.625,
        cache_write_1h: 1,
        cache_read: 0.05,
      },
    },
  },
  models: [
    {
      id: "claude-3-5-haiku",
      family: "haiku",
      display_name: "Haiku 3.5",
      provider_ids: {
        first_party: "claude-3-5-haiku-20241022",
        bedrock: "us.anthropic.claude-3-5-haiku-20241022-v1:0",
        vertex: "claude-3-5-haiku@20241022",
        foundry: "claude-3-5-haiku",
        anthropic_aws: "claude-3-5-haiku-20241022",
        anthropic_google_cloud: null,
        mantle: null,
        gateway: "claude-3-5-haiku-20241022",
      },
      eager_input_streaming: { vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_3_5_HAIKU",
      max_output_tokens: { default: 8192, upper: 8192 },
      pricing: "haiku_35",
      capabilities: ["total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-haiku-4-5",
      family: "haiku",
      display_name: "Haiku 4.5",
      knowledge_cutoff: "February 2025",
      provider_ids: {
        first_party: "claude-haiku-4-5-20251001",
        bedrock: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
        vertex: "claude-haiku-4-5@20251001",
        foundry: "claude-haiku-4-5",
        anthropic_aws: "claude-haiku-4-5-20251001",
        anthropic_google_cloud: "claude-haiku-4-5-20251001",
        mantle: "anthropic.claude-haiku-4-5",
        gateway: "claude-haiku-4-5-20251001",
      },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_HAIKU_4_5",
      context: { window: 200000, supports_1m_suffix: true },
      max_output_tokens: { default: 32000, upper: 64000 },
      pricing: "haiku_45",
      capabilities: ["context_management", "total_tokens_reminder", "tool_loaded_text"],
      advisor_rank: 1,
    },
    {
      id: "claude-haiku-5-5",
      family: "haiku",
      display_name: "Haiku 5.5",
      knowledge_cutoff: "June 2026",
      provider_ids: {
        first_party: "claude-haiku-5-5",
        bedrock: "us.anthropic.claude-haiku-5-5",
        vertex: "claude-haiku-5-5",
        foundry: "claude-haiku-5-5",
        anthropic_aws: "claude-haiku-5-5",
        anthropic_google_cloud: "claude-haiku-5-5",
        mantle: "anthropic.claude-haiku-5-5",
      },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_HAIKU_5_5",
      fallback_3p: "claude-haiku-4-5",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true },
      max_output_tokens: { default: 128000, upper: 128000 },
      pricing: "haiku_55",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "mid_conv_tool_change",
        "context_management",
        "rejects_disabled_thinking",
        "per_turn_effort",
        "lean_prompt",
        "org_locked_thinking",
        "haiku_5_5_early_stopping_guidance",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "medium",
      effort_cost_index: { low: 0.38, medium: 0.52, high: 1, xhigh: 2.03, max: 4.34 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 4,
    },
    {
      id: "claude-3-5-sonnet",
      family: "sonnet",
      display_name: "Sonnet 3.5",
      provider_ids: {
        first_party: "claude-3-5-sonnet-20241022",
        bedrock: "us.anthropic.claude-3-5-sonnet-20241022-v2:0",
        vertex: "claude-3-5-sonnet-v2@20241022",
        foundry: "claude-3-5-sonnet",
        anthropic_aws: "claude-3-5-sonnet-20241022",
        anthropic_google_cloud: null,
        mantle: null,
        gateway: "claude-3-5-sonnet-20241022",
      },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_3_5_SONNET",
      max_output_tokens: { default: 8192, upper: 8192 },
      pricing: "tier_3_15",
      capabilities: ["total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-3-7-sonnet",
      family: "sonnet",
      display_name: "Sonnet 3.7",
      provider_ids: {
        first_party: "claude-3-7-sonnet-20250219",
        bedrock: "us.anthropic.claude-3-7-sonnet-20250219-v1:0",
        vertex: "claude-3-7-sonnet@20250219",
        foundry: "claude-3-7-sonnet",
        anthropic_aws: "claude-3-7-sonnet-20250219",
        anthropic_google_cloud: null,
        mantle: null,
        gateway: "claude-3-7-sonnet-20250219",
      },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_3_7_SONNET",
      max_output_tokens: { default: 32000, upper: 64000 },
      pricing: "tier_3_15",
      capabilities: ["total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-sonnet-4-0",
      family: "sonnet",
      display_name: "Sonnet 4",
      knowledge_cutoff: "January 2025",
      provider_ids: {
        first_party: "claude-sonnet-4-20250514",
        bedrock: "us.anthropic.claude-sonnet-4-20250514-v1:0",
        vertex: "claude-sonnet-4@20250514",
        foundry: "claude-sonnet-4",
        anthropic_aws: "claude-sonnet-4-20250514",
        anthropic_google_cloud: null,
        mantle: null,
        gateway: "claude-sonnet-4-20250514",
      },
      eager_input_streaming: { vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_0_SONNET",
      context: {
        window: 200000,
        maximum_window: 1e6,
        supports_1m_beta: true,
        clamp_long_context_without_beta: true,
        supports_1m_suffix: true,
      },
      max_output_tokens: { default: 32000, upper: 64000 },
      pricing: "tier_3_15",
      capabilities: ["context_management", "total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-sonnet-4-5",
      family: "sonnet",
      display_name: "Sonnet 4.5",
      knowledge_cutoff: "January 2025",
      provider_ids: {
        first_party: "claude-sonnet-4-5-20250929",
        bedrock: "us.anthropic.claude-sonnet-4-5-20250929-v1:0",
        vertex: "claude-sonnet-4-5@20250929",
        foundry: "claude-sonnet-4-5",
        anthropic_aws: "claude-sonnet-4-5-20250929",
        anthropic_google_cloud: "claude-sonnet-4-5-20250929",
        mantle: null,
        gateway: "claude-sonnet-4-5-20250929",
      },
      eager_input_streaming: { vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_5_SONNET",
      fallback_3p: "claude-sonnet-4-0",
      context: {
        window: 200000,
        maximum_window: 1e6,
        supports_1m_beta: true,
        clamp_long_context_without_beta: true,
        supports_1m_suffix: true,
      },
      max_output_tokens: { default: 32000, upper: 64000 },
      pricing: "tier_3_15",
      capabilities: ["context_management", "total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-sonnet-4-6",
      family: "sonnet",
      display_name: "Sonnet 4.6",
      knowledge_cutoff: "August 2025",
      provider_ids: {
        first_party: "claude-sonnet-4-6",
        bedrock: "us.anthropic.claude-sonnet-4-6",
        vertex: "claude-sonnet-4-6",
        foundry: "claude-sonnet-4-6",
        anthropic_aws: "claude-sonnet-4-6",
        anthropic_google_cloud: "claude-sonnet-4-6",
        mantle: null,
        gateway: "claude-sonnet-4-6",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_6_SONNET",
      fallback_3p: "claude-sonnet-4-5",
      context: { window: 200000, maximum_window: 1e6, supports_1m_beta: true, supports_1m_suffix: true },
      max_output_tokens: { default: 32000, upper: 128000 },
      pricing: "tier_3_15",
      capabilities: [
        "effort",
        "max_effort",
        "adaptive_thinking",
        "context_management",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      advisor_rank: 2,
    },
    {
      id: "claude-sonnet-5",
      family: "sonnet",
      display_name: "Sonnet 5",
      knowledge_cutoff: "January 2026",
      provider_ids: {
        first_party: "claude-sonnet-5",
        bedrock: "us.anthropic.claude-sonnet-5",
        vertex: "claude-sonnet-5",
        foundry: "claude-sonnet-5",
        anthropic_aws: "claude-sonnet-5",
        anthropic_google_cloud: "claude-sonnet-5",
        mantle: "anthropic.claude-sonnet-5",
        gateway: "claude-sonnet-5",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_5_SONNET",
      fallback_3p: "claude-sonnet-4-6",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_2_10",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "context_management",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "high",
      effort_cost_index: { low: 0.47, medium: 0.74, high: 1, xhigh: 2.41, max: 5.59 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 4,
    },
    {
      id: "claude-sonnet-5-5",
      family: "sonnet",
      display_name: "Sonnet 5.5",
      knowledge_cutoff: "June 2026",
      provider_ids: {
        first_party: "claude-sonnet-5-5",
        bedrock: "us.anthropic.claude-sonnet-5-5",
        vertex: "claude-sonnet-5-5",
        foundry: "claude-sonnet-5-5",
        anthropic_aws: "claude-sonnet-5-5",
        anthropic_google_cloud: "claude-sonnet-5-5",
        mantle: "anthropic.claude-sonnet-5-5",
        gateway: "claude-sonnet-5-5",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_5_5_SONNET",
      fallback_3p: "claude-sonnet-5",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true },
      max_output_tokens: { default: 128000, upper: 128000 },
      pricing: "tier_2_10_cache_read_0_10",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "mid_conv_tool_change",
        "context_management",
        "rejects_disabled_thinking",
        "per_turn_effort",
        "per_turn_timing",
        "lean_prompt",
        "refusal_fallback",
        "silent_turn_reminder",
        "org_locked_thinking",
        "tool_loaded_text",
      ],
      default_effort: "medium",
      effort_cost_index: { low: 0.49, medium: 0.54, high: 1, xhigh: 1.87, max: 5.5 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 6,
    },
    {
      id: "claude-opus-4-0",
      family: "opus",
      display_name: "Opus 4",
      knowledge_cutoff: "January 2025",
      provider_ids: {
        first_party: "claude-opus-4-20250514",
        bedrock: "us.anthropic.claude-opus-4-20250514-v1:0",
        vertex: "claude-opus-4@20250514",
        foundry: "claude-opus-4",
        anthropic_aws: "claude-opus-4-20250514",
        anthropic_google_cloud: null,
        mantle: null,
        gateway: "claude-opus-4-20250514",
      },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_0_OPUS",
      context: { window: 200000, supports_1m_suffix: true },
      max_output_tokens: { default: 32000, upper: 32000 },
      pricing: "tier_15_75",
      capabilities: ["context_management", "total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-opus-4-1",
      family: "opus",
      display_name: "Opus 4.1",
      knowledge_cutoff: "January 2025",
      provider_ids: {
        first_party: "claude-opus-4-1-20250805",
        bedrock: "us.anthropic.claude-opus-4-1-20250805-v1:0",
        vertex: "claude-opus-4-1@20250805",
        foundry: "claude-opus-4-1",
        anthropic_aws: "claude-opus-4-1-20250805",
        anthropic_google_cloud: null,
        mantle: null,
        gateway: "claude-opus-4-1-20250805",
      },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_1_OPUS",
      context: { window: 200000, supports_1m_suffix: true },
      max_output_tokens: { default: 32000, upper: 32000 },
      pricing: "tier_15_75",
      capabilities: ["context_management", "total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-opus-4-5",
      family: "opus",
      display_name: "Opus 4.5",
      knowledge_cutoff: "May 2025",
      provider_ids: {
        first_party: "claude-opus-4-5-20251101",
        bedrock: "us.anthropic.claude-opus-4-5-20251101-v1:0",
        vertex: "claude-opus-4-5@20251101",
        foundry: "claude-opus-4-5",
        anthropic_aws: "claude-opus-4-5-20251101",
        anthropic_google_cloud: "claude-opus-4-5-20251101",
        mantle: null,
        gateway: "claude-opus-4-5-20251101",
      },
      eager_input_streaming: { vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_5_OPUS",
      fallback_3p: "claude-opus-4-1",
      context: { window: 200000, supports_1m_suffix: true },
      max_output_tokens: { default: 32000, upper: 64000 },
      pricing: "tier_5_25",
      capabilities: ["context_management", "total_tokens_reminder", "tool_loaded_text"],
    },
    {
      id: "claude-opus-4-6",
      family: "opus",
      display_name: "Opus 4.6",
      knowledge_cutoff: "May 2025",
      provider_ids: {
        first_party: "claude-opus-4-6",
        bedrock: "us.anthropic.claude-opus-4-6-v1",
        vertex: "claude-opus-4-6",
        foundry: "claude-opus-4-6",
        anthropic_aws: "claude-opus-4-6",
        anthropic_google_cloud: "claude-opus-4-6",
        mantle: null,
        gateway: "claude-opus-4-6",
      },
      eager_input_streaming: { vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_6_OPUS",
      fallback_3p: "claude-opus-4-5",
      context: { window: 200000, maximum_window: 1e6, supports_1m_beta: true, supports_1m_suffix: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_5_25",
      capabilities: [
        "effort",
        "max_effort",
        "adaptive_thinking",
        "context_management",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      advisor_rank: 3,
    },
    {
      id: "claude-opus-4-7",
      family: "opus",
      display_name: "Opus 4.7",
      knowledge_cutoff: "January 2026",
      provider_ids: {
        first_party: "claude-opus-4-7",
        bedrock: "us.anthropic.claude-opus-4-7",
        vertex: "claude-opus-4-7",
        foundry: "claude-opus-4-7",
        anthropic_aws: "claude-opus-4-7",
        anthropic_google_cloud: "claude-opus-4-7",
        mantle: "anthropic.claude-opus-4-7",
        gateway: "claude-opus-4-7",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_7_OPUS",
      fallback_3p: "claude-opus-4-6",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true, supports_1m_suffix: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_5_25",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "context_management",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "xhigh",
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 5,
    },
    {
      id: "claude-opus-4-8",
      family: "opus",
      display_name: "Opus 4.8",
      knowledge_cutoff: "January 2026",
      provider_ids: {
        first_party: "claude-opus-4-8",
        bedrock: "us.anthropic.claude-opus-4-8",
        vertex: "claude-opus-4-8",
        foundry: "claude-opus-4-8",
        anthropic_aws: "claude-opus-4-8",
        anthropic_google_cloud: "claude-opus-4-8",
        mantle: "anthropic.claude-opus-4-8",
        gateway: "claude-opus-4-8",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_4_8_OPUS",
      fallback_3p: "claude-opus-4-7",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true, supports_1m_suffix: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_5_25",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "mid_conv_tool_change",
        "context_management",
        "fast_mode",
        "lean_prompt",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "high",
      effort_cost_index: { low: 0.72, medium: 0.9, high: 1, xhigh: 1.65, max: 1.88 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 5,
    },
    {
      id: "claude-opus-5",
      family: "opus",
      display_name: "Opus 5",
      knowledge_cutoff: "May 2026",
      provider_ids: {
        first_party: "claude-opus-5",
        bedrock: "us.anthropic.claude-opus-5",
        vertex: "claude-opus-5",
        foundry: "claude-opus-5",
        anthropic_aws: "claude-opus-5",
        anthropic_google_cloud: "claude-opus-5",
        mantle: "anthropic.claude-opus-5",
        gateway: "claude-opus-5",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_5_OPUS",
      fallback_3p: "claude-opus-4-8",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true, supports_1m_suffix: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_5_25",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "mid_conv_tool_change",
        "context_management",
        "thinking_disabled_effort_cap",
        "fast_mode",
        "lean_prompt",
        "refusal_fallback",
        "opus_5_prompt_bundle",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "high",
      effort_cost_index: { low: 0.67, medium: 0.76, high: 1, xhigh: 1.6, max: 1.7 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 7,
    },
    {
      id: "claude-opus-5-5",
      family: "opus",
      display_name: "Opus 5.5",
      knowledge_cutoff: "June 2026",
      provider_ids: {
        first_party: "claude-opus-5-5",
        bedrock: "us.anthropic.claude-opus-5-5",
        vertex: "claude-opus-5-5",
        foundry: "claude-opus-5-5",
        anthropic_aws: "claude-opus-5-5",
        anthropic_google_cloud: "claude-opus-5-5",
        mantle: "anthropic.claude-opus-5-5",
        gateway: "claude-opus-5-5",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_5_5_OPUS",
      fallback_3p: "claude-opus-5",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true, supports_1m_suffix: true },
      max_output_tokens: { default: 128000, upper: 128000 },
      pricing: "tier_4_20_cache_read_0_20",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "rejects_disabled_thinking",
        "mid_conv_tool_change",
        "per_turn_effort",
        "per_turn_timing",
        "context_management",
        "fast_mode",
        "lean_prompt",
        "refusal_fallback",
        "opus_5_5_prompt_bundle",
        "tool_loaded_text",
      ],
      default_effort: "medium",
      effort_cost_index: { low: 0.48, medium: 0.66, high: 1, xhigh: 1.66, max: 3.44 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 7,
    },
    {
      id: "claude-fable-5",
      family: "fable",
      display_name: "Fable 5",
      knowledge_cutoff: "January 2026",
      provider_ids: {
        first_party: "claude-fable-5",
        bedrock: "us.anthropic.claude-fable-5",
        vertex: "claude-fable-5",
        foundry: "claude-fable-5",
        anthropic_aws: "claude-fable-5",
        anthropic_google_cloud: "claude-fable-5",
        mantle: "anthropic.claude-fable-5",
        gateway: "claude-fable-5",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_FABLE_5",
      fallback_3p: "claude-opus-5-5",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_10_50",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "rejects_disabled_thinking",
        "mid_conv_tool_change",
        "context_management",
        "lean_prompt",
        "fable_5_mitigations",
        "refusal_fallback",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "high",
      effort_cost_index: { low: 0.6, medium: 0.77, high: 1, xhigh: 1.74, max: 1.91 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 8,
    },
    {
      id: "claude-fable-5-1",
      family: "fable",
      display_name: "Fable 5.1",
      knowledge_cutoff: "June 2026",
      provider_ids: {
        first_party: "claude-fable-5-1",
        bedrock: "us.anthropic.claude-fable-5-1",
        vertex: "claude-fable-5-1",
        foundry: "claude-fable-5-1",
        anthropic_aws: "claude-fable-5-1",
        anthropic_google_cloud: "claude-fable-5-1",
        mantle: "anthropic.claude-fable-5-1",
        gateway: "claude-fable-5-1",
      },
      eager_input_streaming: { bedrock: true, vertex: true },
      vertex_region_env_var: "VERTEX_REGION_CLAUDE_FABLE_5_1",
      fallback_3p: "claude-fable-5",
      context: { window: 1e6, native_1m: true, supports_1m_beta: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_10_50_cache_read_0_25",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "rejects_disabled_thinking",
        "mid_conv_tool_change",
        "per_turn_effort",
        "per_turn_timing",
        "context_management",
        "lean_prompt",
        "fable_5_mitigations",
        "refusal_fallback",
        "fable_5_1_prompt_bundle",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "high",
      effort_cost_index: { low: 0.75, medium: 0.86, high: 1, xhigh: 1.38, max: 1.74 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 9,
    },
    {
      id: "claude-mythos-5",
      family: "mythos",
      display_name: "Mythos 5",
      knowledge_cutoff: "January 2026",
      provider_ids: {
        first_party: "claude-mythos-5",
        bedrock: null,
        vertex: null,
        foundry: null,
        anthropic_aws: null,
        anthropic_google_cloud: null,
        mantle: null,
        gateway: null,
      },
      context: { window: 1e6, native_1m: true, supports_1m_beta: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_10_50",
      capabilities: ["total_tokens_reminder", "tool_loaded_text"],
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 8,
    },
    {
      id: "claude-mythos-5-1",
      family: "mythos",
      display_name: "Mythos 5.1",
      knowledge_cutoff: "June 2026",
      provider_ids: {
        first_party: "claude-mythos-5-1",
        bedrock: null,
        vertex: null,
        foundry: null,
        anthropic_aws: null,
        anthropic_google_cloud: null,
        mantle: null,
        gateway: null,
      },
      context: { window: 1e6, native_1m: true, supports_1m_beta: true },
      max_output_tokens: { default: 64000, upper: 128000 },
      pricing: "tier_10_50_cache_read_0_25",
      capabilities: [
        "effort",
        "max_effort",
        "xhigh_effort",
        "adaptive_thinking",
        "rejects_disabled_thinking",
        "mid_conv_tool_change",
        "per_turn_timing",
        "context_management",
        "lean_prompt",
        "fable_5_mitigations",
        "fable_5_1_prompt_bundle",
        "total_tokens_reminder",
        "tool_loaded_text",
      ],
      default_effort: "high",
      effort_cost_index: { low: 0.75, medium: 0.86, high: 1, xhigh: 1.38, max: 1.74 },
      image_limits: { maxWidth: 2576, maxHeight: 2576, maxImageTokens: 4784 },
      advisor_rank: 9,
    },
  ],
  aliases: {
    opus: {
      default: "claude-opus-5-5",
      per_provider: {
        bedrock: "claude-opus-5-5",
        vertex: "claude-opus-5-5",
        foundry: "claude-opus-4-6",
        mantle: "claude-opus-5-5",
        anthropic_aws: "claude-opus-5-5",
        gateway: "claude-opus-4-7",
      },
    },
    sonnet: {
      default: "claude-sonnet-5-5",
      per_provider: {
        bedrock: "claude-sonnet-4-5",
        vertex: "claude-sonnet-4-5",
        foundry: "claude-sonnet-4-5",
        mantle: "claude-sonnet-4-5",
        anthropic_aws: "claude-sonnet-4-6",
        gateway: "claude-sonnet-4-6",
      },
    },
    haiku: {
      default: "claude-haiku-5-5",
      per_provider: {
        bedrock: "claude-haiku-4-5",
        vertex: "claude-haiku-4-5",
        foundry: "claude-haiku-4-5",
        mantle: "claude-haiku-4-5",
        anthropic_aws: "claude-haiku-4-5",
        anthropic_google_cloud: "claude-haiku-4-5",
        gateway: "claude-haiku-4-5",
      },
    },
    fable: { default: "claude-fable-5-1", per_provider: { gateway: "claude-fable-5" } },
  },
  defaults: {},
  best: "fable",
  latest_per_family: {
    fable: "claude-fable-5-1",
    opus: "claude-opus-5-5",
    sonnet: "claude-sonnet-5-5",
    haiku: "claude-haiku-5-5",
  },
  alias_migration: {},
};

/* ------------------------------------------------------------------ */
/* uir/XJ（bundle 121576-121589）：目录域共享状态（惰性模块级单例）      */
/* ------------------------------------------------------------------ */

/** servedCapabilityLookup 的注入形态（gir @121728 的调用形态：
 *  (capability, [rawModel, canonicalId]) → boolean | undefined）。 */
type ServedCapabilityLookup = (capability: string, context: readonly unknown[]) => boolean | undefined;

/** uir（@121576-121584）：目录域共享状态初始形状。 */
interface CatalogState {
  bakedCatalog: CatalogIndex | undefined;
  canonicalNameMemo: Map<string, string>;
  mainLoopCanonical: unknown;
  servedCapabilityLookup: ServedCapabilityLookup | undefined;
  modelKnowledge: unknown;
}

/** ZJ（@121585）：XJ 的惰性单例槽位。 */
let catalogStateSingleton: CatalogState | undefined;

/** uir（@121576-121584）。 */
function createCatalogState(): CatalogState {
  return {
    bakedCatalog: undefined,
    canonicalNameMemo: new Map<string, string>(),
    mainLoopCanonical: undefined,
    servedCapabilityLookup: undefined,
    modelKnowledge: undefined,
  };
}

/** XJ（@121586-121589）。 */
function getCatalogState(): CatalogState {
  if (catalogStateSingleton === undefined) catalogStateSingleton = createCatalogState();
  return catalogStateSingleton;
}

/** mir 的返回索引（@121708）。 */
interface CatalogIndex {
  catalog: ModelCatalogData;
  entriesById: Map<string, ModelEntry>;
  catalogIdByProviderId: Map<string, string>;
}

/* ------------------------------------------------------------------ */
/* mir/JJ/wqe/Cqe/hir（bundle 121695-121723）：烤入目录装配与查询        */
/* ------------------------------------------------------------------ */

/** mir（@121695-121709）：由目录数据构建 id/provider-id 索引
 *  （跨条目的 provider id 冲突直接抛错，原文文案逐字一致）。 */
function buildCatalogIndex(catalog: ModelCatalogData): CatalogIndex {
  const entriesById = new Map<string, ModelEntry>();
  const catalogIdByProviderId = new Map<string, string>();
  for (const entry of catalog.models) {
    entriesById.set(entry.id, entry);
    for (const providerId of Object.values(entry.provider_ids)) {
      if (typeof providerId !== "string") continue;
      const normalized = providerId.toLowerCase();
      const existing = catalogIdByProviderId.get(normalized);
      if (existing !== undefined && existing !== entry.id) {
        throw new Error("model catalog: provider id collision across distinct entries");
      }
      catalogIdByProviderId.set(normalized, entry.id);
    }
  }
  return { catalog, entriesById, catalogIdByProviderId };
}

/** JJ（@121710-121714）：烤入目录索引（惰性装配一次）。 */
function getCatalogIndex(): CatalogIndex {
  const state = getCatalogState();
  if (state.bakedCatalog === undefined) state.bakedCatalog = buildCatalogIndex(BAKED_MODEL_CATALOG);
  return state.bakedCatalog;
}

/** wqe（@121715-121717）：烤入目录数据本体。 */
function getCatalog(): ModelCatalogData {
  return getCatalogIndex().catalog;
}

/** Cqe（@121718-121720）：provider id → 目录模型 id（大小写不敏感）。 */
function catalogIdForProviderId(providerId: string): string | undefined {
  return getCatalogIndex().catalogIdByProviderId.get(providerId.toLowerCase());
}

/** hir（@121721-121723）：目录模型 id → 目录条目。 */
function catalogEntryForId(modelId: string): ModelEntry | undefined {
  return getCatalogIndex().entriesById.get(modelId);
}

/* ------------------------------------------------------------------ */
/* QJ 族（bundle 121724-121758）：模型能力查询（env 覆盖优先，缺省烤入）  */
/* ------------------------------------------------------------------ */

/** eQ（@121756-121758）：剥离模型串中的 ANSI 加粗标记 [1m]。 */
function stripAnsiBold(modelId: string): string {
  return modelId.replace(/\[1m\]/gi, "");
}

/** bir（@121736-121755）：解析 CLAUDE_CODE_MODEL_CAPABILITIES（ln 代理 str 读）。
 *  分号段：可选 `模型=cap,cap` 前缀选择器（`*` 后缀为前缀匹配，选择器作用于
 *  去 ANSI 后的规范 id），无选择器段全局生效；`-cap` 为撤销。 */
function parseCapabilityEnvSpec(modelId: string): Map<string, boolean> {
  const overrides = new Map<string, boolean>();
  const raw = envProxy.CLAUDE_CODE_MODEL_CAPABILITIES as string | undefined;
  if (raw === undefined) return overrides;
  const canonicalId = stripAnsiBold(modelId);
  for (const segment of raw.split(";")) {
    const eq = segment.indexOf("=");
    if (eq !== -1) {
      const selector = segment.slice(0, eq).trim();
      if (selector === "") continue;
      const matches = selector.endsWith("*")
        ? canonicalId.startsWith(selector.slice(0, -1))
        : canonicalId === selector;
      if (!matches) continue;
    }
    for (const item of (eq === -1 ? segment : segment.slice(eq + 1)).split(",")) {
      const name = item.trim();
      const enabled = !name.startsWith("-");
      overrides.set(enabled ? name : name.slice(1), enabled);
    }
  }
  return overrides;
}

/** yir（@121733-121735）：env 覆盖查询。 */
function envCapabilityOverride(capability: string, modelId: string): boolean | undefined {
  return parseCapabilityEnvSpec(modelId).get(capability);
}

/** _ir（@121730-121732）：烤入目录能力成员判定。 */
function bakedHasCapability(modelId: string, capability: string): boolean | undefined {
  return catalogEntryForId(stripAnsiBold(modelId))?.capabilities.includes(capability);
}

/** gir（@121727-121729）：served 注入查询优先，缺省回落烤入判定
 *  （回落恒返回 boolean | undefined：命中 !0，未命中 void 0）。 */
function lookupCapability(modelId: string, capability: string, rawModel?: string): boolean | undefined {
  return (
    getCatalogState().servedCapabilityLookup?.(capability, [rawModel, stripAnsiBold(modelId)]) ??
    (bakedHasCapability(modelId, capability) ? true : undefined)
  );
}

/** QJ（@121724-121726）：能力查询总入口（env 覆盖优先于 served/烤入）。 */
function modelCapability(modelId: string, capability: string, rawModel?: string): boolean | undefined {
  return envCapabilityOverride(capability, modelId) ?? lookupCapability(modelId, capability, rawModel);
}

/* ------------------------------------------------------------------ */
/* Lye/sF/Sir/aF/Eir/xqe/vir（bundle 20891-20894、121760-121809）：
   模型 id 解析族 */
/* ------------------------------------------------------------------ */

/** Lye（@20893）：bedrock 风格 `<region>.anthropic.<model>` 的合法区域前缀。 */
const PROVIDER_REGION_PREFIXES: readonly string[] = ["us", "eu", "apac", "jp", "au", "us-gov", "global"];

/** vir 的基名解析结果（@121801/@121806 的对象形状）。 */
interface ModelBaseMatch {
  family: string;
  major: number;
  minor: number | undefined;
  legacyVersionFirst: boolean;
  base: string;
}

/** sF 的解析结果（@121776-121783 的对象形状）。 */
export interface ParsedModelId {
  family: string;
  major: number;
  minor?: number;
  legacyVersionFirst: boolean;
  base: string;
  trailer?: string;
  date?: string;
}

/** vir（@121797-121809）：`claude-<family>-<major>[-<minor>]`（新版序在前）或
 *  `claude-<major>[-<minor>]-<family>`（旧版序在前）基名匹配；base 为完整匹配前缀。 */
function matchModelBase(modelId: string): ModelBaseMatch | null {
  const modern = /^claude-([a-z]+)-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?/.exec(modelId);
  if (modern) {
    const [base = "", family = "", majorText = "", minorText] = modern;
    return {
      family,
      major: Number(majorText),
      minor: minorText === undefined ? undefined : Number(minorText),
      legacyVersionFirst: false,
      base,
    };
  }
  const legacy = /^claude-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?-([a-z]+)/.exec(modelId);
  if (legacy) {
    const [base = "", majorText = "", minorText, familyText = ""] = legacy;
    return {
      family: familyText,
      major: Number(majorText),
      minor: minorText === undefined ? undefined : Number(minorText),
      legacyVersionFirst: true,
      base,
    };
  }
  return null;
}

/** Sir（@121785-121787）：余段是否为规范版本/日期后缀形态。 */
function isCanonicalSuffix(trailer: string): boolean {
  return /^(?:-fast|-latest)?(?:-v\d{1,3}@\d{8}|[-@]\d{8})?(?:-v\d{1,3}(?::\d{1,3})?)?$/.test(trailer);
}

/** aF（@121788-121790）：解析结果无 trailer（即规范 id）；null 恒 false。 */
function hasNoTrailer(parsed: ParsedModelId | null): parsed is ParsedModelId {
  return parsed !== null && parsed.trailer === undefined;
}

/** Eir（@121791-121793）：解析结果版本比较（major 优先，minor 缺省按 0）。 */
function compareParsedVersions(a: ParsedModelId, b: ParsedModelId): number {
  return a.major - b.major || (a.minor ?? 0) - (b.minor ?? 0);
}

/** xqe（@121794-121796）：同族同版本序且版本相等。 */
function sameParsedVersion(a: ParsedModelId, b: ParsedModelId): boolean {
  return a.family === b.family && a.legacyVersionFirst === b.legacyVersionFirst && compareParsedVersions(a, b) === 0;
}

/** sF（@121760-121784）：模型 id 解析：trim/小写 → 去尾 [1m]/[2m] → 取 `/` 后段 →
 *  可选 `<region>.anthropic.` 前缀（区域须在 Lye 内）→ vir 基名 → 余段须以 -/@ 开头
 *  → Sir 判定余段：规范后缀提取 date，否则记 trailer。 */
function parseModelId(modelId: string): ParsedModelId | null {
  let text = modelId.trim().toLowerCase();
  if (text === "" || /\s/.test(text)) return null;
  text = text.replace(/\[[12]m\]$/, "");
  const slash = text.lastIndexOf("/");
  if (slash !== -1) text = text.slice(slash + 1);
  const providerMatch = /^(?:([a-z-]+)\.)?anthropic\.(claude-.*)$/.exec(text);
  if (providerMatch) {
    const [, region, remainder = ""] = providerMatch;
    if (region !== undefined && !PROVIDER_REGION_PREFIXES.includes(region)) return null;
    text = remainder;
  }
  const baseMatch = matchModelBase(text);
  if (!baseMatch) return null;
  const trailerText = text.slice(baseMatch.base.length);
  if (trailerText !== "" && !/^[-@]/.test(trailerText)) return null;
  const parsed: ParsedModelId = {
    family: baseMatch.family,
    major: baseMatch.major,
    legacyVersionFirst: baseMatch.legacyVersionFirst,
    base: baseMatch.base,
  };
  if (baseMatch.minor !== undefined) parsed.minor = baseMatch.minor;
  if (!isCanonicalSuffix(trailerText)) {
    parsed.trailer = trailerText;
  } else {
    const date = /(?:-v\d+@|[-@])(\d{8})/.exec(trailerText)?.[1];
    if (date !== undefined) parsed.date = date;
  }
  return parsed;
}

/* ------------------------------------------------------------------ */
/* 签名 protobuf 探测（bundle 121832-121924）：narration thinking 块判定 */
/* ------------------------------------------------------------------ */

/** Cir（@121832）：签名内 protobuf bytes 字段的 UTF-8 解码器。 */
const NARRATION_UTF8_DECODER = new TextDecoder("utf-8", { ignoreBOM: true });

/** tQ（@121833-121844）：自 offset 读一个 varint（≤10 字节），返回 {value,next}。 */
function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number } | undefined {
  let value = 0;
  let multiplier = 1;
  for (let i = 0; i < 10; i++) {
    const pos = offset + i;
    if (pos >= bytes.length) return undefined;
    const byte = bytes[pos];
    value += (byte & 127) * multiplier;
    if ((byte & 128) === 0) return { value, next: pos + 1 };
    multiplier *= 128;
  }
  return undefined;
}

/** xir（@121845-121878）：顺序遍历 protobuf 字段（wire type 0/1/2/5），
 *  经 handlers.onVarint/onBytes 回调；非法结构返回 false。 */
function walkProtobufFields(
  bytes: Uint8Array,
  handlers: {
    onVarint?: (fieldNumber: number, value: number) => void;
    onBytes?: (fieldNumber: number, value: Uint8Array) => void;
  },
): boolean {
  let offset = 0;
  while (offset < bytes.length) {
    const header = readVarint(bytes, offset);
    if (header === undefined) return false;
    const wireType = header.value & 7;
    const fieldNumber = Math.floor(header.value / 8);
    offset = header.next;
    switch (wireType) {
      case 0: {
        const payload = readVarint(bytes, offset);
        if (payload === undefined) return false;
        offset = payload.next;
        handlers.onVarint?.(fieldNumber, payload.value);
        break;
      }
      case 1:
        if (offset + 8 > bytes.length) return false;
        offset += 8;
        break;
      case 2: {
        const payload = readVarint(bytes, offset);
        if (payload === undefined || payload.value > bytes.length - payload.next) return false;
        offset = payload.next + payload.value;
        handlers.onBytes?.(fieldNumber, bytes.subarray(payload.next, offset));
        break;
      }
      case 5:
        if (offset + 4 > bytes.length) return false;
        offset += 4;
        break;
      default:
        return false;
    }
  }
  return true;
}

/** lF（@121879-121888）：取指定字段号的 bytes 载荷（后出现的同号字段覆盖前者）；
 *  遍历失败或无该字段 → undefined。 */
function findProtobufField(bytes: Uint8Array, fieldNumber: number): Uint8Array | undefined {
  let found: Uint8Array | undefined;
  return walkProtobufFields(bytes, {
    onBytes(field, value) {
      if (field === fieldNumber) found = value;
    },
  })
    ? found
    : undefined;
}

/** kqe（@121889-121892）：取指定字段号 bytes 并按 UTF-8 解码为文本。 */
function decodeProtobufUtf8(bytes: Uint8Array, fieldNumber: number): string | undefined {
  const payload = findProtobufField(bytes, fieldNumber);
  return payload === undefined ? undefined : NARRATION_UTF8_DECODER.decode(payload);
}

/** Air/Tir/kir/Rqe（@121893-121896）：签名外层 field 2 → 内层 field 1 → 文本 field 8；
 *  叙述签名标记文本为 "narration"。 */
const SIGNATURE_FIELD_OUTER = 2;
const SIGNATURE_FIELD_INNER = 1;
const NARRATION_TEXT_FIELD = 8;
const NARRATION_MARKER = "narration";

/** Oqe（@121897-121911）：base64 签名 → 字节 → protobuf（field2 → field1 → field8 文本）。 */
function decodeNarrationSignature(signature: string): string | undefined {
  let binary: string;
  try {
    binary = atob(signature);
  } catch {
    return undefined;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const outer = findProtobufField(bytes, SIGNATURE_FIELD_OUTER);
  if (outer === undefined) return undefined;
  const inner = findProtobufField(outer, SIGNATURE_FIELD_INNER);
  if (inner === undefined) return undefined;
  return decodeProtobufUtf8(inner, NARRATION_TEXT_FIELD);
}

/** Aqe.claim（@121816-121819）+ wir/Tqe（@121828-121831）的等价实现：
 *  本域仅消费 "narration_classifier_error" 一个 claim 键，claim-once 语义用模块级 Set。 */
const narrationErrorClaims = new Set<string>();

function claimNarrationError(key: string): boolean {
  if (narrationErrorClaims.has(key)) return false;
  narrationErrorClaims.add(key);
  return true;
}

/** nQ（@121912）：块对象 → 签名解码结果（含 undefined）的记忆表。 */
const signatureDecodeMemo = new WeakMap<object, string | undefined>();

/** Rir（@121913-121924）：thinking 块的签名解码为 "narration" 即叙述块；
 *  解码异常时 claim 一次 narration_classifier_error 并经 logError 上报（原始 to），
 *  返回值不受上报影响。 */
function isNarrationThinkingBlock(block: unknown): boolean {
  try {
    const candidate = block as { type?: unknown; signature?: unknown };
    if (candidate.type !== "thinking" || !candidate.signature) return false;
    let decoded: string | undefined;
    if (signatureDecodeMemo.has(candidate)) {
      decoded = signatureDecodeMemo.get(candidate);
    } else {
      decoded = decodeNarrationSignature(candidate.signature as string);
      signatureDecodeMemo.set(candidate, decoded);
    }
    return decoded === NARRATION_MARKER;
  } catch (error) {
    if (claimNarrationError("narration_classifier_error")) logError(error);
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Oir/Pir/Iir/Pqe（bundle 121925-121956）：叙述提示与规范 id 解析       */
/* ------------------------------------------------------------------ */

/** Pqe（@121925-121933）：content 块序列中叙述块的下标列表。 */
function narrationBlockIndexes(blocks: unknown[]): number[] {
  const indexes: number[] = [];
  blocks.forEach((block, index) => {
    if (isNarrationThinkingBlock(block)) indexes.push(index);
  });
  return indexes;
}

/** Pir（@121939-121943）：小写化后取解析基名；解析失败（或带 trailer）退化为
 *  去 `-\d{8}` 日期尾。 */
function stripModelTrailer(modelId: string): string {
  const lower = modelId.toLowerCase();
  const parsed = parseModelId(lower);
  return hasNoTrailer(parsed) ? parsed.base : lower.replace(/-\d{8}$/, "");
}

/** Iir（@121944-121956）：模型串 → 目录规范 id。
 *  优先 provider id 反查（Cqe）；再按解析形态（同族同版本且无 trailer）匹配目录 id；
 *  末路取「目录 id 是模型串子串」的最长者（sort 就地作用于 map 产生的新数组）。 */
function resolveCanonicalModelId(modelId: string): string | undefined {
  const lower = modelId.toLowerCase();
  const byProvider = catalogIdForProviderId(lower);
  if (byProvider !== undefined) return byProvider;
  const catalogIds = getCatalog().models.map((entry) => entry.id);
  const parsed = parseModelId(lower);
  if (hasNoTrailer(parsed)) {
    return catalogIds.find((catalogId) => {
      const catalogParsed = parseModelId(catalogId);
      return hasNoTrailer(catalogParsed) && sameParsedVersion(catalogParsed, parsed);
    });
  }
  return catalogIds.sort((a, b) => b.length - a.length).find((catalogId) => lower.includes(catalogId));
}

/** Oir（@121934-121938）：模型 → 叙述提示。规范 id 解析（Iir ?? Pir）后：
 *  quizzical_shore 能力有解 ?? opus_5_5_prompt_bundle 能力严格为真 → "hidden"，否则 "faint"；
 *  非字符串模型 id 恒 "faint"。 */
function narrationHintForModel(model: unknown): "hidden" | "faint" {
  if (typeof model !== "string") return "faint";
  const canonicalId = resolveCanonicalModelId(model) ?? stripModelTrailer(model);
  const quizzicalShore = modelCapability(canonicalId, "quizzical_shore", model);
  const opusPromptBundle = modelCapability(canonicalId, "opus_5_5_prompt_bundle") === true;
  return (quizzicalShore ?? opusPromptBundle) ? "hidden" : "faint";
}

/* ------------------------------------------------------------------ */
/* Iqe（bundle 121957-121970）：重放 assistant 帧的叙述打点（导出入口）   */
/* ------------------------------------------------------------------ */

/** Iqe → stampNarrationHints：为缺 narration_hint 的 assistant 帧补
 *  narration_block_indexes（叙述 thinking 块下标，经 Pqe）与 narration_hint
 *  （hidden/faint，经 Oir）。写时复制：无帧可打点时原数组原样返回。 */
export function stampNarrationHints(frames: unknown[]): unknown[] {
  let stamped: unknown[] | undefined;
  frames.forEach((frame, index) => {
    const candidate = frame as {
      type?: unknown;
      narration_hint?: unknown;
      message?: { content?: unknown; model?: unknown };
    };
    if (candidate.type !== "assistant" || "narration_hint" in candidate) return;
    const content = candidate.message?.content;
    if (!Array.isArray(content)) return;
    const blockIndexes = narrationBlockIndexes(content);
    if (blockIndexes.length === 0) return;
    stamped ??= frames.slice();
    stamped[index] = {
      ...candidate,
      narration_block_indexes: blockIndexes,
      narration_hint: narrationHintForModel(candidate.message?.model),
    };
  });
  return stamped ?? frames;
}
