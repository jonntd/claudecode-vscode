// 有意添加(非原版):模型元数据编辑弹窗 + 端点拉取模型弹窗。
// 移植自 ZCodium model-provider-section 的 ProviderModelMetadata*/ModelEditorAdvanced/ModelhubModelPickerDialog/
// ModelhubHeadersDialog 功能面;字段白名单对齐领域 manualModelConfigSchema(手动模式可编辑叶子)。
import { useState } from "react";
import { ActionButton, COLORS, FieldRow, OverlayDialog, TextArea, TextField, Toggle } from "./ui";
import { STR } from "./strings";
import type { ModelConfigWire } from "./types";

/** 常用思考强度/推理档位预设模板(免手写复杂的 CEL 表达式与档位)。 */
export const REASONING_PRESETS = [
  {
    key: "none",
    label: "无思考 (默认)",
    desc: "标准问答模式，不发送推理思考参数",
    levels: "",
    map: "",
  },
  {
    key: "claude-thinking",
    label: "Token 思考预算（budget_tokens）",
    desc: "三档预算: 4k / 16k / 32k,Claude 系端点",
    levels: "low,medium,high",
    map: "reasoningLevel == 'low' ? {'thinking': {'type': 'enabled', 'budget_tokens': 4096}} : reasoningLevel == 'medium' ? {'thinking': {'type': 'enabled', 'budget_tokens': 16384}} : {'thinking': {'type': 'enabled', 'budget_tokens': 32768}}",
  },
  {
    key: "reasoning-effort",
    label: "推理努力档位（reasoning_effort）",
    desc: "透传 low / medium / high,o 系 / DeepSeek / Qwen3 等",
    levels: "low,medium,high",
    map: "{'reasoning_effort': reasoningLevel}",
  },
  {
    key: "deepseek-r1",
    label: "思维链开关（enabled / disabled）",
    desc: "开启/关闭模型思考能力,原生思考端点",
    levels: "disabled,enabled",
    map: "{}",
  },
] as const;

function detectReasoningPreset(levels: string, map: string): string {
  const normLevels = levels.trim();
  const normMap = map.trim();
  if (!normLevels && !normMap) return "none";
  for (const preset of REASONING_PRESETS) {
    if (preset.key === "none") continue;
    if (preset.levels === normLevels && preset.map === normMap) return preset.key;
  }
  return "custom";
}

/** 从 effectiveConfig 提取可编辑草稿(空白草稿用于新建)。 */
export function draftFromModelConfig(
  providerId: string,
  modelId: string,
  config: ModelConfigWire | undefined,
  isNew: boolean,
): ModelDraft {
  const properties = config?.properties ?? {};
  const inputFormat = properties.inputFormat ?? {};
  const optionSpecs = config?.optionSpecs ?? {};
  return {
    isNew,
    providerId,
    originalModelId: modelId,
    modelId,
    enabled: config?.enabled ?? true,
    contextWindow: properties.contextWindow ? String(properties.contextWindow) : "",
    supportsToolCall: properties.supportsToolCall ?? true,
    supportsJsonSchemaOutput: properties.supportsJsonSchemaOutput ?? false,
    supportsNativeWebSearch: properties.supportsNativeWebSearch ?? false,
    supportsMidConversationSystem: properties.supportsMidConversationSystem ?? true,
    supportsImage: inputFormat.supportsImage ?? false,
    supportsVideo: inputFormat.supportsVideo ?? false,
    supportsPdf: inputFormat.supportsPdf ?? false,
    reasoningLevels: (optionSpecs.reasoningLevel?.values ?? []).join(","),
    reasoningMap: optionSpecs.reasoningLevel?.map ?? "",
    maxOutputTokensMax: optionSpecs.maxOutputTokens?.max ? String(optionSpecs.maxOutputTokens.max) : "",
    maxOutputTokensMap: optionSpecs.maxOutputTokens?.map ?? "",
    followRecommended: isNew ? true : (config as Record<string, unknown> | undefined)?.useRecommendedConfig !== false,
  };
}

export interface ModelDraft {
  isNew: boolean;
  /** 草稿归属的 Provider(防跨供应商陈旧草稿:切供应商后旧编辑器提交会报「Personal Model 不存在」)。 */
  providerId: string;
  originalModelId: string;
  modelId: string;
  enabled: boolean;
  contextWindow: string;
  supportsToolCall: boolean;
  supportsJsonSchemaOutput: boolean;
  supportsNativeWebSearch: boolean;
  supportsMidConversationSystem: boolean;
  supportsImage: boolean;
  supportsVideo: boolean;
  supportsPdf: boolean;
  reasoningLevels: string;
  reasoningMap: string;
  maxOutputTokensMax: string;
  maxOutputTokensMap: string;
  followRecommended?: boolean;
}

/** 草稿 → wire 形状(仅携带用户显式编辑过的叶子;空串字段省略=继承推荐)。 */
export function draftToModelConfig(draft: ModelDraft): { config: ModelConfigWire; useRecommendedConfig: boolean } {
  const nonEmpty = (value: string) => value.trim().length > 0;
  const parsePositiveInt = (raw: string): number | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const n = Number(trimmed);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  const parsedContextWindow = parsePositiveInt(draft.contextWindow);
  const parsedMaxOutputTokens = parsePositiveInt(draft.maxOutputTokensMax);
  const hasProperties =
    parsedContextWindow !== undefined ||
    draft.supportsImage !== false ||
    draft.supportsVideo !== false ||
    draft.supportsPdf !== false ||
    draft.supportsToolCall !== true ||
    draft.supportsJsonSchemaOutput !== false ||
    draft.supportsNativeWebSearch !== false ||
    draft.supportsMidConversationSystem !== true;
  const hasOptionSpecs =
    nonEmpty(draft.reasoningLevels) ||
    nonEmpty(draft.reasoningMap) ||
    parsedMaxOutputTokens !== undefined ||
    nonEmpty(draft.maxOutputTokensMap);
  const useRecommendedConfig = draft.followRecommended ?? (!hasProperties && !hasOptionSpecs);
  const config: ModelConfigWire = {
    enabled: draft.enabled,
    ...(hasProperties
      ? {
          properties: {
            ...(parsedContextWindow !== undefined ? { contextWindow: parsedContextWindow } : {}),
            inputFormat: {
              supportsText: true,
              supportsImage: draft.supportsImage,
              supportsVideo: draft.supportsVideo,
              supportsAudio: false,
              supportsPdf: draft.supportsPdf,
            },
            outputFormat: { supportsText: true },
            supportsToolCall: draft.supportsToolCall,
            supportsJsonSchemaOutput: draft.supportsJsonSchemaOutput,
            supportsNativeWebSearch: draft.supportsNativeWebSearch,
            supportsMidConversationSystem: draft.supportsMidConversationSystem,
          },
        }
      : {}),
    ...(hasOptionSpecs
      ? {
          optionSpecs: {
            ...(nonEmpty(draft.reasoningLevels) || nonEmpty(draft.reasoningMap)
              ? {
                  reasoningLevel: {
                    ...(nonEmpty(draft.reasoningLevels)
                      ? { values: draft.reasoningLevels.split(",").map((entry) => entry.trim()).filter(Boolean) }
                      : {}),
                    ...(nonEmpty(draft.reasoningMap) ? { map: draft.reasoningMap.trim() } : {}),
                  },
                }
              : {}),
            ...(parsedMaxOutputTokens !== undefined || nonEmpty(draft.maxOutputTokensMap)
              ? {
                  maxOutputTokens: {
                    ...(parsedMaxOutputTokens !== undefined ? { max: parsedMaxOutputTokens } : {}),
                    ...(nonEmpty(draft.maxOutputTokensMap) ? { map: draft.maxOutputTokensMap.trim() } : {}),
                  },
                }
              : {}),
          },
        }
      : {}),
  };
  return { config, useRecommendedConfig };
}

export function ModelEditorDialog(props: {
  draft: ModelDraft;
  onClose: () => void;
  onSubmit: (draft: ModelDraft) => Promise<void>;
}): React.ReactNode {
  const [draft, setDraft] = useState<ModelDraft>(props.draft);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const patch = (updates: Partial<ModelDraft>) => setDraft((current) => ({ ...current, ...updates }));

  const currentPresetKey = detectReasoningPreset(draft.reasoningLevels, draft.reasoningMap);

  const applyPreset = (key: string) => {
    const preset = REASONING_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    patch({
      reasoningLevels: preset.levels,
      reasoningMap: preset.map,
    });
  };

  const submit = async () => {
    if (!draft.modelId.trim()) {
      setError("Model ID is required");
      return;
    }
    if (draft.reasoningMap.trim() && !draft.reasoningLevels.trim()) {
      setError("Reasoning map requires reasoning levels");
      return;
    }
    if (draft.contextWindow.trim()) {
      const cw = Number(draft.contextWindow.trim());
      if (!Number.isInteger(cw) || cw <= 0) {
        setError("Context window must be a positive integer");
        return;
      }
    }
    if (draft.maxOutputTokensMax.trim()) {
      const mot = Number(draft.maxOutputTokensMax.trim());
      if (!Number.isInteger(mot) || mot <= 0) {
        setError("Max output tokens must be a positive integer");
        return;
      }
    }
    setBusy(true);
    try {
      await props.onSubmit(draft);
      props.onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OverlayDialog
      title={draft.isNew ? STR.modelEditorNew : STR.modelEditorTitle}
      onClose={props.onClose}
      width={600}
      footer={
        <>
          <ActionButton onClick={props.onClose}>{STR.cancel}</ActionButton>
          <ActionButton variant="primary" onClick={() => void submit()} disabled={busy}>
            {busy ? STR.saving : STR.save}
          </ActionButton>
        </>
      }
    >
      <FieldRow label={STR.modelId}>
        <TextField
          value={draft.modelId}
          onChange={(value) => {
            patch({ modelId: value });
            // 如果是新建模型且当前未手动定制思考，根据模型名智能联想预设
            if (draft.isNew && currentPresetKey === "none") {
              const lower = value.toLowerCase();
              // 按名称联想思考档位风格:关键词族覆盖新旧型号(glm/qwen/kimi 走 effort 透传)
              if (lower.includes("claude") || lower.includes("thinking")) {
                applyPreset("claude-thinking");
              } else if (
                lower.includes("deepseek") ||
                lower.includes("reasoner") ||
                lower.includes("o1") ||
                lower.includes("o3") ||
                lower.includes("qwen3") ||
                lower.includes("glm-5") ||
                lower.includes("kimi")
              ) {
                applyPreset("reasoning-effort");
              }
            }
          }}
          placeholder="例如：claude-sonnet-4-5 或 glm-5.3 或 deepseek-v4"
        />
      </FieldRow>

      {/* 推荐配置开关与说明 */}
      <div
        style={{
          marginBottom: 14,
          padding: "8px 12px",
          borderRadius: 6,
          background: "var(--app-secondary-background, var(--vscode-sideBar-background, rgba(128,128,128,.1)))",
          border: `1px solid ${COLORS.border}`,
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.fg }}>使用内置推荐配置</span>
          <Toggle
            checked={draft.followRecommended ?? true}
            onChange={(checked) => patch({ followRecommended: checked })}
          />
        </div>
        <div style={{ fontSize: 11, color: COLORS.fgMuted, lineHeight: 1.4 }}>
          {draft.followRecommended ?? true
            ? "已开启：内置规则按模型名称自动匹配上下文窗口、模态与思考档位（Claude / GLM / DeepSeek / Qwen / Gemini 及私有网关别名均支持），无需手填。"
            : "已关闭：完全使用下方自定义配置覆盖系统推荐规则。"}
        </div>
      </div>

      <FieldRow label={STR.enabled}>
        <Toggle checked={draft.enabled} onChange={(checked) => patch({ enabled: checked })} label={draft.enabled ? "已启用" : "已停用"} />
      </FieldRow>

      <FieldRow label={STR.contextWindow} hint="留空则按模型名称自动解析">
        <TextField
          value={draft.contextWindow}
          onChange={(value) => patch({ contextWindow: value.replace(/[^0-9]/g, "") })}
          placeholder="例如：200000（留空自动解析）"
        />
      </FieldRow>

      {/* 思考强度/推理档位预设(重点优化:免手填) */}
      <FieldRow label="思考强度 / 推理档位（快捷预设，点击即生效）">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, marginBottom: 6 }}>
          {REASONING_PRESETS.map((preset) => {
            const isSelected = currentPresetKey === preset.key;
            return (
              <button className="cds-inline-btn"
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.key)}
                style={{
                  padding: "8px 10px",
                  fontSize: 11,
                  textAlign: "left",
                  borderRadius: 4,
                  cursor: "pointer",
                  border: isSelected ? "1px solid var(--app-input-active-border, var(--vscode-focusBorder, #007acc))" : `1px solid ${COLORS.border}`,
                  background: isSelected ? "color-mix(in srgb, var(--app-accent-color, var(--vscode-list-activeSelectionBackground)) 20%, transparent)" : COLORS.inputBg,
                  color: isSelected ? COLORS.fg : COLORS.fgMuted,
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                  transition: "border .1s, background .1s",
                }}
              >
                <div style={{ fontWeight: 600, color: isSelected ? COLORS.fg : undefined, display: "flex", alignItems: "center", gap: 4 }}>
                  {isSelected ? "●" : "○"} {preset.label}
                </div>
                <div style={{ fontSize: 10, opacity: 0.75, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {preset.desc}
                </div>
              </button>
            );
          })}
        </div>
        {currentPresetKey === "custom" ? (
          <div style={{ fontSize: 11, color: COLORS.warning, marginTop: 4 }}>
            当前为自定义推理档位与表达式（可在下方高级设置中查看与修改）
          </div>
        ) : undefined}
      </FieldRow>

      <FieldRow label={STR.inputModalities}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Toggle checked label={STR.text} disabled />
          <Toggle checked={draft.supportsImage} onChange={(checked) => patch({ supportsImage: checked })} label={STR.image} />
          <Toggle checked={draft.supportsVideo} onChange={(checked) => patch({ supportsVideo: checked })} label={STR.video} />
          <Toggle checked={draft.supportsPdf} onChange={(checked) => patch({ supportsPdf: checked })} label={STR.pdf} />
        </div>
      </FieldRow>

      <FieldRow label="模型能力支持">
        <div style={{ display: "grid", gap: 6 }}>
          <Toggle checked={draft.supportsToolCall} onChange={(checked) => patch({ supportsToolCall: checked })} label={STR.supportsToolCall} />
          <Toggle
            checked={draft.supportsJsonSchemaOutput}
            onChange={(checked) => patch({ supportsJsonSchemaOutput: checked })}
            label={STR.supportsJsonSchemaOutput}
          />
          <Toggle
            checked={draft.supportsNativeWebSearch}
            onChange={(checked) => patch({ supportsNativeWebSearch: checked })}
            label={STR.supportsNativeWebSearch}
          />
          <Toggle
            checked={draft.supportsMidConversationSystem}
            onChange={(checked) => patch({ supportsMidConversationSystem: checked })}
            label={STR.supportsMidConversationSystem}
          />
        </div>
      </FieldRow>

      {/* 高级配置折叠区 */}
      <div style={{ marginTop: 12, borderTop: `1px solid ${COLORS.border}`, paddingTop: 10 }}>
        <button className="cds-inline-btn"
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          style={{
            background: "none",
            border: "none",
            color: "var(--app-link-foreground, var(--vscode-textLink-foreground, #3794ff))",
            fontSize: 12,
            cursor: "pointer",
            padding: "4px 0",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <span>{showAdvanced ? "▼ 收起高级协议配置" : "▶ 展开高级协议配置（手动修改 CEL 表达式与 Token 映射）"}</span>
        </button>

        {showAdvanced ? (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 12 }}>
            <FieldRow label={STR.reasoningLevels} hint={STR.reasoningLevelsHint}>
              <TextField value={draft.reasoningLevels} onChange={(value) => patch({ reasoningLevels: value })} placeholder="low,high" />
            </FieldRow>
            <FieldRow label={STR.reasoningMap} hint={STR.optionMapHint}>
              <TextArea value={draft.reasoningMap} onChange={(value) => patch({ reasoningMap: value })} rows={2} />
            </FieldRow>
            <FieldRow label={STR.maxOutputTokens}>
              <div style={{ display: "grid", gap: 6 }}>
                <TextField
                  value={draft.maxOutputTokensMax}
                  onChange={(value) => patch({ maxOutputTokensMax: value.replace(/[^0-9]/g, "") })}
                  placeholder="最大输出 Token (如 16384)"
                />
                <TextArea
                  value={draft.maxOutputTokensMap}
                  onChange={(value) => patch({ maxOutputTokensMap: value })}
                  rows={2}
                  placeholder={STR.optionMapHint}
                />
              </div>
            </FieldRow>
          </div>
        ) : undefined}
      </div>

      {error ? <div style={{ fontSize: 11, color: COLORS.error, marginTop: 8 }}>{error}</div> : undefined}
    </OverlayDialog>
  );
}
