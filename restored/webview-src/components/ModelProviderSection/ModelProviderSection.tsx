// 有意添加(非原版):供应商管理对话框主组件——面板内 "Customize → Model providers" 入口。
// 移植自 ZCodium packages/ui/src/settings/ModelProviderSection.tsx + model-provider-section/
// (ModelProviderSection/Detail/Navigation/SectionLayout/InlineEditableProviderCard/ProviderCardSections/
//  ProviderApiFormatSelect/ApiKeyInput/ProviderTemplatePicker/modelProviderActions/useModelProviderNavigation);
// 智谱商业化(CodingPlan/StartPlan/OrcaRouter)与账号体系在源 fork 已剥离,本移植不再包含。
// 依赖替换:设计系统原语→ui.tsx(内联样式);i18n→strings.ts;IProviderSettingsService→store 门面 ModelProviderApi。
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActionButton,
  Badge,
  COLORS,
  FieldRow,
  IconButton,
  OverlayDialog,
  PackageIcon,
  Select,
  Switch,
  TextField,
  Toggle,
} from "./ui";
import { STR } from "./strings";
import {
  draftFromModelConfig,
  draftToModelConfig,
  ModelEditorDialog,
  type ModelDraft,
} from "./ModelEditorDialog";
import { ModelhubHeadersDialog } from "./ModelhubHeadersDialog";
import { ModelhubModelPickerDialog, type ModelhubModelSummary, type ModelhubPickerSelection } from "./ModelhubModelPickerDialog";
import type {
  ModelProviderApi,
  ProviderApiType,
  ProviderSettingsViewWire,
  ProviderViewWire,
  ModelSelectionWire,
} from "./types";

declare function useSignals(): void;

type NavKey = { kind: "provider"; providerId: string };

export function ModelProviderSection(props: {
  context: ModelProviderApi;
  onClose: () => void;
  /** 预载载荷(SSR/测试面):提供时跳过挂载拉取,直接以该快照初始化。 */
  initialPayload?: { view: ProviderSettingsViewWire; activeSelection: ModelSelectionWire | null };
}): React.ReactNode {
  useSignals();
  const api = props.context;
  const [view, setView] = useState<ProviderSettingsViewWire | null>(props.initialPayload?.view ?? null);
  const [activeSelection, setActiveSelection] = useState<ModelSelectionWire | null>(props.initialPayload?.activeSelection ?? null);
  const [selected, setSelected] = useState<NavKey | null>(() => {
    // 初始选中首个自定义 Provider(initialPayload 路径不经 consumeView,此处同语义初始化)
    const first = props.initialPayload?.view.providers.find(
      (row) => row.effectiveConfig.group === "standard-personal",
    );
    return first ? { kind: "provider", providerId: first.providerId } : null;
  });
  const [loading, setLoading] = useState(props.initialPayload === undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // 有意裁剪(用户决策):不提供内置模板区——供应商只走第三方自定义通道(直接建空白 Provider)。
  // 领域层模板与 builtin 模型规则保留(推荐配置按模型名 regex 命中仍生效)。
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [modelEditorDraft, setModelEditorDraft] = useState<ModelDraft | null>(null);
  // 有意添加(非原版):modelhub 拉取流(照 ZCodium ProviderCardSections handleFetchModels)。
  const [fetchedModels, setFetchedModels] = useState<readonly ModelhubModelSummary[] | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [headersDialogOpen, setHeadersDialogOpen] = useState(false);
  const revisionRef = useRef(-1);

  // —— 数据装载(facade mutation 自带回程视图;此处统一消费) ——
  const consumeView = useCallback((nextView: ProviderSettingsViewWire) => {
    revisionRef.current = nextView.revision;
    setView(nextView);
    // 选中项失效时(删除)回落;无选中时自动选中首个自定义 Provider(ZCodium 导航语义)
    setSelected((current) => {
      if (!current) {
        const first = nextView.providers.find((row) => row.effectiveConfig.group === "standard-personal");
        if (first) return { kind: "provider", providerId: first.providerId };
        return current;
      }
      if (current.kind === "provider" && !nextView.providers.some((row) => row.providerId === current.providerId))
        return null;
      return current;
    });
  }, []);

  const run = useCallback(
    async (operation: () => Promise<ProviderSettingsViewWire>) => {
      setBusy(true);
      setNotice(null);
      try {
        consumeView(await operation());
      } catch (error) {
        setNotice(error instanceof Error ? error.message : String(error));
      } finally {
        setBusy(false);
      }
    },
    [consumeView],
  );

  const refresh = useCallback(async (opts?: { silent?: boolean }) => {
    // 静默刷新(手动 ⟳):不抹掉当前视图,避免整面跳到 loading(用户反馈的"乱跳"源之一)。
    if (!opts?.silent) setLoading(true);
    setLoadError(null);
    try {
      const payload = await api.listProviders();
      consumeView(payload.view);
      setActiveSelection(payload.activeSelection);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, [api, consumeView]);

  // 挂载拉取( SkillsDialog load 模式的自足变体)
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useMemo(() => {
    if (props.initialPayload === undefined) void refreshRef.current();
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // —— 派生导航 ——
  const customProviders = useMemo(
    () => (view ? view.providers.filter((row) => row.effectiveConfig.group !== "zai-family" && row.effectiveConfig.group !== "bigmodel-family") : []),
    [view],
  );
  const selectedProvider = useMemo(() => {
    if (!view || selected?.kind !== "provider") return null;
    return view.providers.find((row) => row.providerId === selected.providerId) ?? null;
  }, [view, selected]);
  const isActiveProvider = (providerId: string): boolean => activeSelection?.providerId === providerId;

  // —— 操作 ——
  const createBlankProvider = async () => {
    setBusy(true);
    try {
      const previousIds = new Set((view?.providers ?? []).map((row) => row.providerId));
      const creation = await api.createPersonalProvider({ providerName: "New provider" });
      consumeView(creation);
      const created = creation.providers.find((row) => !previousIds.has(row.providerId));
      if (created) setSelected({ kind: "provider", providerId: created.providerId });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const saveProviderDraft = async (provider: ProviderViewWire, draft: { name: string; apiType: ProviderApiType; baseUrl: string; apiKey: string; headers: Record<string, string> | null; enabled: boolean }) => {
    await run(() =>
      api.savePersonalProviderOverlay(
        provider.providerId,
        {
          group: "standard-personal",
          access: (draft.apiKey ?? "").trim() ? { type: "api-key", apiKey: (draft.apiKey ?? "").trim() } : null,
          api: { type: draft.apiType, baseUrl: (draft.baseUrl ?? "").trim() || null, headers: draft.headers },
        },
        { providerName: (draft.name ?? "").trim() || null, enabled: draft.enabled },
      ),
    );
  };

  const activateProvider = async (provider: ProviderViewWire, modelId: string) => {
    setBusy(true);
    try {
      const payload = await api.setActiveProvider({ providerId: provider.providerId, modelId });
      consumeView(payload.view);
      setActiveSelection(payload.activeSelection);
      setNotice(STR.nextSessionHint);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const deactivateRouting = async () => {
    setBusy(true);
    try {
      const payload = await api.setActiveProvider(null);
      consumeView(payload.view);
      setActiveSelection(payload.activeSelection);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const deleteProvider = async (providerId: string) => {
    await run(() => api.deletePersonalProvider(providerId));
    if (activeSelection?.providerId === providerId) setActiveSelection(null);
    setDeleteConfirmOpen(false);
  };

  const reorderModels = async (providerId: string, modelIds: readonly string[]) => {
    await run(() => api.reorderPersonalModels(providerId, modelIds));
  };

  /** 宿主拉取(ZCodium handleFetchModels):成功 → onFetched 打开选择器;失败/空 → notice。 */
  const selectedProviderFetch = async (provider: ProviderViewWire): Promise<void> => {
    setBusy(true);
    try {
      const result = await api.fetchProviderModels({
        apiType: (provider.effectiveConfig.api?.type ?? "anthropic-messages") as ProviderApiType,
        baseUrl: provider.effectiveConfig.api?.baseUrl ?? "",
        apiKey:
          provider.effectiveConfig.access?.type === "api-key" ||
            provider.effectiveConfig.access?.type === "zhipu-coding-plan-api-key"
            ? provider.effectiveConfig.access.apiKey ?? null
            : null,
        headers: provider.effectiveConfig.api?.headers ?? null,
      });
      if (!result.ok) {
        setNotice(`拉取失败：${result.error ?? ""}`);
        return;
      }
      if (!result.models || result.models.length === 0) {
        setNotice("端点未返回模型");
        return;
      }
      setFetchedModels(result.models);
      setPickerOpen(true);
    } catch (error) {
      setNotice(`拉取失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  /** 确认导入(ZCodium handleConfirmFetchedModels):逐个 addPersonalModel(推荐配置),
   *  成功后合并自然排序;失败逐条上报但不中断。 */
  const importModels = async (provider: ProviderViewWire, selected: readonly ModelhubPickerSelection[]) => {
    setBusy(true);
    let added = 0;
    const addedIds: string[] = [];
    try {
      let latest: ProviderSettingsViewWire | null = null;
      const existing = new Set(provider.models.map((model) => (model.modelId ?? "").trim().toLowerCase()));
      for (const item of selected) {
        if (existing.has((item.id ?? "").trim().toLowerCase())) continue;
        try {
          latest = await api.addPersonalModel(provider.providerId, item.id, { enabled: true }, true);
          added += 1;
          addedIds.push(item.id);
          existing.add((item.id ?? "").trim().toLowerCase());
        } catch (addError) {
          setNotice(`添加失败：${item.id}，${addError instanceof Error ? addError.message : String(addError)}`);
        }
      }
      if (latest) consumeView(latest);
      if (added > 0) {
        const merged = [...provider.models.map((model) => model.modelId), ...addedIds];
        const natural = [...new Set(merged)].sort((a, b) =>
          String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" }),
        );
        await run(() => api.reorderPersonalModels(provider.providerId, natural));
        setNotice(`已添加 ${added} 个模型`);
      }
    } finally {
      setBusy(false);
    }
  };

  const body = loading ? (
    <div style={{ fontSize: 12, color: COLORS.fgMuted, padding: 24 }}>{STR.loading}</div>
  ) : loadError ? (
    <div style={{ padding: 24 }}>
      <div style={{ fontSize: 12, color: COLORS.error, marginBottom: 10 }}>{loadError}</div>
      <ActionButton onClick={() => void refresh()}>{STR.retry}</ActionButton>
    </div>
  ) : (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(140px, 180px) 1fr", minHeight: 0, flex: 1 }}>
      <nav
        aria-label={STR.title}
        style={{
          borderRight: `1px solid ${COLORS.border}`,
          overflowY: "auto",
          padding: "8px 6px",
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <NavGroupLabel>{STR.navCustom}</NavGroupLabel>
        {customProviders.map((provider) => (
          <NavItem
            key={provider.providerId}
            label={provider.providerName?.trim() || provider.providerId}
            selected={selected?.kind === "provider" && selected.providerId === provider.providerId}
            badge={isActiveProvider(provider.providerId) ? <Badge tone="active">{STR.activeBadge}</Badge> : undefined}
            executable={provider.executable}
            onClick={() => setSelected({ kind: "provider", providerId: provider.providerId })}
          />
        ))}
      </nav>
      <section style={{ overflowY: "auto", padding: "14px 16px", minWidth: 0 }}>
        {selectedProvider ? (
          <ProviderDetail
            key={selectedProvider.providerId}
            api={api}
            provider={selectedProvider}
            active={isActiveProvider(selectedProvider.providerId)}
            activeSelection={activeSelection}
            busy={busy}
            notice={notice}
            onClearNotice={() => setNotice(null)}
            onSave={saveProviderDraft}
            onActivate={activateProvider}
            onDeactivate={deactivateRouting}
            onDelete={() => setDeleteConfirmOpen(true)}
            onEditModel={(draft) => setModelEditorDraft({ ...draft, providerId: selectedProvider.providerId })}
            onAddModel={() =>
              setModelEditorDraft({
                isNew: true,
                providerId: selectedProvider.providerId,
                originalModelId: "",
                modelId: "",
                enabled: true,
              } as ModelDraft)
            }
            onFetchModels={() => void selectedProviderFetch(selectedProvider)}
            onFetchNotice={(message) => setNotice(message)}
            onFetched={(models) => {
              setFetchedModels(models);
              setPickerOpen(true);
            }}
            onOpenHeadersDialog={() => setHeadersDialogOpen(true)}
            onReorderModels={reorderModels}
            onDeleteModel={async (modelId) => {
              await run(() => api.deletePersonalModel(selectedProvider.providerId, modelId));
              if (activeSelection?.providerId === selectedProvider.providerId && activeSelection.modelId === modelId) {
                setActiveSelection(null);
              }
            }}
          />
        ) : (
          <div style={{ fontSize: 12, color: COLORS.fgMuted }}>{STR.emptyHint}</div>
        )}
      </section>
    </div>
  );

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 4px 10px" }}>
        <div style={{ flex: 1, fontSize: 12, color: COLORS.fgMuted }}>{STR.description}</div>
        <ActionButton
          onClick={() => {
            void refresh({ silent: true });
          }}
          title="刷新"
        >
          ⟳
        </ActionButton>
        <ActionButton variant="primary" disabled={busy} onClick={() => void createBlankProvider()}>
          {STR.newProvider}
        </ActionButton>
      </div>
      {body}
      {deleteConfirmOpen && selectedProvider ? (
        <OverlayDialog
          title={STR.deleteProvider}
          onClose={() => setDeleteConfirmOpen(false)}
          footer={
            <>
              <ActionButton onClick={() => setDeleteConfirmOpen(false)}>{STR.cancel}</ActionButton>
              <ActionButton
                variant="danger"
                disabled={busy}
                onClick={() => void deleteProvider(selectedProvider.providerId)}
              >
                {STR.deleteProvider}
              </ActionButton>
            </>
          }
        >
          <div style={{ fontSize: 12 }}>{STR.deleteConfirm(selectedProvider.providerName?.trim() || selectedProvider.providerId)}</div>
        </OverlayDialog>
      ) : undefined}
      {modelEditorDraft && selectedProvider && modelEditorDraft.providerId === selectedProvider.providerId ? (
        <ModelEditorDialog
          draft={modelEditorDraft}
          onClose={() => setModelEditorDraft(null)}
          onSubmit={async (draft) => {
            const { config, useRecommendedConfig } = draftToModelConfig(draft);
            if (draft.isNew) {
              await run(() =>
                api.addPersonalModel(draft.providerId, (draft.modelId ?? "").trim(), config, useRecommendedConfig),
              );
            } else {
              await run(() =>
                api.savePersonalModelDraft({
                  providerId: draft.providerId,
                  originalModelId: draft.originalModelId,
                  nextModelId: (draft.modelId ?? "").trim(),
                  personalConfig: config,
                  useRecommendedConfig,
                }),
              );
            }
            setModelEditorDraft(null);
          }}
        />
      ) : undefined}
      {/* 有意添加(非原版):modelhub 拉取选择器 + 请求头模拟面板(移植自 ZCodium) */}
      {pickerOpen && selectedProvider && fetchedModels ? (
        <ModelhubModelPickerDialog
          models={fetchedModels}
          existingIds={selectedProvider.models.map((model) => model.modelId)}
          onClose={() => setPickerOpen(false)}
          onConfirm={(selected) => void importModels(selectedProvider, selected)}
        />
      ) : undefined}
      {headersDialogOpen && selectedProvider ? (
        <ModelhubHeadersDialog
          currentHeaders={Object.fromEntries(headerRowsOf(selectedProvider))}
          onClose={() => setHeadersDialogOpen(false)}
          onApply={(headers) => {
            // 应用后立即落盘(ZCodium onSaveProviderHeaders 语义):走保存通道并消费回程视图。
            void (async () => {
              setBusy(true);
              try {
                consumeView(
                  await api.savePersonalProviderOverlay(
                    selectedProvider.providerId,
                    {
                      group: "standard-personal",
                      access:
                        selectedProvider.effectiveConfig.access?.type === "api-key" ||
                          selectedProvider.effectiveConfig.access?.type === "zhipu-coding-plan-api-key"
                          ? selectedProvider.effectiveConfig.access
                          : null,
                      api: {
                        type: (selectedProvider.effectiveConfig.api?.type ?? "anthropic-messages") as ProviderApiType,
                        baseUrl: selectedProvider.effectiveConfig.api?.baseUrl ?? null,
                        headers,
                      },
                    },
                    { providerName: selectedProvider.providerName ?? null, enabled: selectedProvider.enabled },
                  ),
                );
                setNotice("请求头已保存");
              } catch (error) {
                setNotice(`请求头保存失败：${error instanceof Error ? error.message : String(error)}`);
              } finally {
                setBusy(false);
              }
            })();
          }}
        />
      ) : undefined}
    </>
  );
}

function headerRowsOf(provider: ProviderViewWire): Array<[string, string]> {
  return Object.entries(provider.effectiveConfig.api?.headers ?? {});
}

function NavGroupLabel(props: { children: React.ReactNode }): React.ReactNode {
  return (
    <div style={{ fontSize: 10, letterSpacing: ".06em", color: COLORS.fgMuted, textTransform: "uppercase", padding: "8px 8px 4px" }}>
      {props.children}
    </div>
  );
}

function NavItem(props: {
  label: string;
  selected: boolean;
  badge?: React.ReactNode;
  executable?: boolean;
  onClick: () => void;
}): React.ReactNode {
  // 状态圆点(照 ZCodium):绿=配置完整可执行,橙=配置不完整。
  const dotColor = props.executable === false ? "var(--app-warning-accent, var(--vscode-charts-orange, #cca700))" : "var(--app-success-foreground, var(--vscode-charts-green, #4ec9b0))";
  return (
    <div
      role="button"
      tabIndex={0}
      className="cds-inline-btn"
      onClick={props.onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") props.onClick();
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "5px 8px",
        fontSize: 12,
        borderRadius: 3,
        cursor: "pointer",
        background: props.selected
          ? "var(--app-nav-active-background, var(--vscode-list-activeSelectionBackground, rgba(255,255,255,0.1)))"
          : "transparent",
        color: props.selected
          ? "var(--app-nav-active-foreground, var(--vscode-foreground, #fff))"
          : COLORS.fg,
      }}
    >
      <PackageIcon size={15} />
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{props.label}</span>
      <span
        aria-hidden
        style={{
          width: 8,
          height: 8,
          borderRadius: 999,
          background: dotColor,
          flexShrink: 0,
        }}
      />
      {props.badge}
    </div>
  );
}

/** 自定义 Provider 详情:草稿编辑 + 模型列表 + 路由激活。 */
function ProviderDetail(props: {
  api: ModelProviderApi;
  provider: ProviderViewWire;
  active: boolean;
  activeSelection: ModelSelectionWire | null;
  busy: boolean;
  notice: string | null;
  onClearNotice: () => void;
  onSave: (provider: ProviderViewWire, draft: { name: string; apiType: ProviderApiType; baseUrl: string; apiKey: string; headers: Record<string, string> | null; enabled: boolean }) => Promise<void>;
  onActivate: (provider: ProviderViewWire, modelId: string) => Promise<void>;
  onDeactivate: () => Promise<void>;
  onDelete: () => void;
  onEditModel: (draft: ModelDraft) => void;
  onAddModel: () => void;
  onFetchModels: () => void;
  onFetchNotice: (message: string) => void;
  onFetched: (models: readonly { id: string; visionGuess: boolean }[]) => void;
  onOpenHeadersDialog: () => void;
  onReorderModels: (providerId: string, modelIds: readonly string[]) => Promise<void>;
  onDeleteModel: (modelId: string) => Promise<void>;
}): React.ReactNode {
  const provider = props.provider;
  const config = provider.effectiveConfig;
  const personalApiType = (config.api?.type ?? "anthropic-messages") as ProviderApiType;
  const [name, setName] = useState(provider.providerName?.trim() || provider.providerId);
  const [enabled, setEnabled] = useState(provider.enabled);
  const [apiType, setApiType] = useState<ProviderApiType>(personalApiType);
  const [baseUrl, setBaseUrl] = useState(config.api?.baseUrl ?? "");
  const apiKeyInitial =
    config.access?.type === "api-key" || config.access?.type === "zhipu-coding-plan-api-key"
      ? config.access.apiKey ?? ""
      : "";
  const [apiKey, setApiKey] = useState(apiKeyInitial);
  const [showApiKey, setShowApiKey] = useState(false);
  const [headerRows, setHeaderRows] = useState<Array<{ name: string; value: string }>>(() =>
    Object.entries(config.api?.headers ?? {}).map(([headerName, value]) => ({ name: headerName, value })),
  );
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  // 有意添加(非原版):拉取模型流(照 ZCodium handleFetchModels;失败/空态经 notice 展示)。
  const [fetching, setFetching] = useState(false);
  const handleFetchModels = async () => {
    if (!baseUrl.trim()) {
      setTestResult({ ok: false, message: "先填写 Base URL 再拉取模型" });
      return;
    }
    setFetching(true);
    setTestResult(null);
    try {
      const result = await props.api.fetchProviderModels({
        apiType,
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() || null,
        headers: buildHeaders(),
      });
      if (!result.ok) {
        props.onFetchNotice(`拉取失败：${result.error ?? ""}`);
        return;
      }
      if (!result.models || result.models.length === 0) {
        props.onFetchNotice("端点未返回模型");
        return;
      }
      props.onFetched(result.models);
    } catch (error) {
      props.onFetchNotice(`拉取失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setFetching(false);
    }
  };

  const buildHeaders = (): Record<string, string> | null => {
    const cleaned = headerRows.filter((row) => row.name.trim());
    return cleaned.length > 0 ? Object.fromEntries(cleaned.map((row) => [row.name.trim(), row.value])) : null;
  };

  const saveDraft = async () => {
    setTestResult(null);
    await props.onSave(provider, {
      name,
      apiType,
      baseUrl,
      apiKey,
      headers: buildHeaders(),
      enabled,
    });
  };

  const runConnectivity = async () => {
    setTestResult(null);
    try {
      const result = await props.api.testProviderConnectivity({
        apiType,
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() || null,
        headers: buildHeaders(),
      });
      setTestResult(result);
    } catch (error) {
      setTestResult({ ok: false, message: error instanceof Error ? error.message : String(error) });
    }
  };

  const orderedModels = provider.models;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <span
          aria-hidden
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: "var(--app-secondary-background, var(--vscode-sideBar-background, rgba(128,128,128,.12)))",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: COLORS.fg,
          }}
        >
          <PackageIcon size={18} />
        </span>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0, color: COLORS.fg, flex: 1 }}>{name}</h2>
        {!provider.executable ? <Badge tone="error">{STR.executableNo}</Badge> : undefined}
        <Switch checked={enabled} onChange={setEnabled} ariaLabel={STR.enabled} />
      </div>

      <FieldRow label={STR.providerName}>
        <TextField value={name} onChange={setName} />
      </FieldRow>
      <FieldRow label={STR.apiFormat}>
        <Select
          value={apiType}
          onChange={(value) => setApiType(value as ProviderApiType)}
          options={[
            { value: "anthropic-messages", label: STR.apiFormatAnthropic },
            { value: "openai-chat-completions", label: STR.apiFormatChat },
            { value: "openai-responses", label: STR.apiFormatResponses },
          ]}
        />
      </FieldRow>
      <FieldRow label={STR.baseUrl}>
        <TextField value={baseUrl} onChange={setBaseUrl} placeholder="https://…（自动识别 /v1）" />
      </FieldRow>
      <FieldRow label={STR.apiKey} hint={apiKey ? undefined : STR.noApiKeyWarning}>
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          <TextField value={apiKey} onChange={setApiKey} type={showApiKey ? "text" : "password"} placeholder={STR.apiKeyPlaceholder} />
          <ActionButton onClick={() => setShowApiKey((current) => !current)} title="Show/Hide">
            {showApiKey ? "🙈" : "👁"}
          </ActionButton>
        </div>
      </FieldRow>
      {(() => {
        const rawUrl = config.access?.apiKeyManagementUrl;
        if (!rawUrl) return undefined;
        try {
          const parsed = new URL(rawUrl);
          if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return undefined;
        } catch {
          return undefined;
        }
        return (
          <FieldRow label="">
            <a href={rawUrl} style={{ fontSize: 12, color: "var(--app-link-foreground, var(--vscode-textLink-foreground))" }}>
              {STR.apiKeyManagementUrl}
            </a>
          </FieldRow>
        );
      })()}
      <FieldRow label={STR.headers}>
        <div style={{ display: "grid", gap: 4 }}>
          {headerRows.map((row, index) => (
            <div key={index} style={{ display: "flex", gap: 4 }}>
              <TextField
                value={row.name}
                onChange={(value) => setHeaderRows((rows) => rows.map((entry, i) => (i === index ? { ...entry, name: value } : entry)))}
                placeholder="Header-Name"
              />
              <TextField
                value={row.value}
                onChange={(value) => setHeaderRows((rows) => rows.map((entry, i) => (i === index ? { ...entry, value } : entry)))}
                placeholder="value"
              />
              <ActionButton onClick={() => setHeaderRows((rows) => rows.filter((_, i) => i !== index))} title="Remove">
                ✕
              </ActionButton>
            </div>
          ))}
          <div>
            <ActionButton onClick={() => setHeaderRows((rows) => [...rows, { name: "", value: "" }])}>{STR.addHeader}</ActionButton>
          </div>
        </div>
      </FieldRow>

      <div style={{ display: "flex", gap: 8, margin: "10px 0 16px", flexWrap: "wrap", alignItems: "center" }}>
        <ActionButton variant="primary" disabled={props.busy} onClick={() => void saveDraft()}>
          {props.busy ? STR.saving : STR.save}
        </ActionButton>
        <ActionButton disabled={!baseUrl.trim()} onClick={() => void runConnectivity()}>
          {STR.testConnection}
        </ActionButton>
        {props.active ? (
          <ActionButton onClick={() => void props.onDeactivate()}>{STR.deactivate}</ActionButton>
        ) : undefined}
        <ActionButton variant="danger" onClick={props.onDelete}>
          {STR.deleteProvider}
        </ActionButton>
      </div>
      {testResult ? (
        <div style={{ fontSize: 11, marginBottom: 12, color: testResult.ok ? COLORS.ok : COLORS.error }}>
          {testResult.ok ? `${STR.testOk} — ${testResult.message}` : `${STR.testFailed} — ${testResult.message}`}
        </div>
      ) : undefined}
      {props.notice ? (
        <div style={{ fontSize: 11, color: COLORS.warning, marginBottom: 12, display: "flex", gap: 8, alignItems: "center" }}>
          {props.notice}
          <ActionButton onClick={props.onClearNotice}>✕</ActionButton>
        </div>
      ) : undefined}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "6px 0 10px", flexWrap: "wrap", gap: 6 }}>
        <h3 style={{ fontSize: 13, margin: 0, color: COLORS.fg, whiteSpace: "nowrap" }}>{STR.models}</h3>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {/* 照 ZCodium ProviderCardSections:请求头模拟 + 拉取模型(modelhubUsable=有 baseUrl)
              + 添加模型 三按钮并存 */}
          <ActionButton onClick={props.onOpenHeadersDialog}>{STR.fetchModels}</ActionButton>
          <ActionButton disabled={fetching || !baseUrl.trim()} onClick={() => void handleFetchModels()}>
            {fetching ? "拉取中…" : "拉取模型"}
          </ActionButton>
          <ActionButton variant="primary" onClick={props.onAddModel}>{STR.addModel}</ActionButton>
        </div>
      </div>
      <ModelListRows
        provider={provider}
        activeSelection={props.activeSelection}
        onActivate={(modelId) => void props.onActivate(provider, modelId)}
        onEdit={(model) => props.onEditModel(draftFromModelConfig(props.provider.providerId, model.modelId, model.personalExactConfig ?? model.effectiveConfig, false))}
        onDelete={(modelId) => void props.onDeleteModel(modelId)}
        onReorder={(fromIndex, toIndex) => {
          const ids = orderedModels.map((entry) => entry.modelId);
          const [moved] = ids.splice(fromIndex, 1);
          if (moved === undefined) return;
          ids.splice(toIndex, 0, moved);
          void props.onReorderModels(provider.providerId, ids);
        }}
      />
    </div>
  );
}

function ModelListRows(props: {
  provider: ProviderViewWire;
  activeSelection: ModelSelectionWire | null;
  onActivate: (modelId: string) => void;
  onEdit: (model: ProviderViewWire["models"][number]) => void;
  onDelete: (modelId: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
}): React.ReactNode {
  const models = props.provider.models;
  return (
    <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 6, overflow: "hidden" }}>
      {models.map((model, index) => {
        const activeModel =
          props.activeSelection?.providerId === props.provider.providerId &&
          props.activeSelection?.modelId === model.modelId;
        return (
          <div
            key={model.modelId}
            style={{
              padding: "8px 10px",
              borderTop: index === 0 ? "none" : `1px solid ${COLORS.border}`,
              background: activeModel
                ? "color-mix(in srgb, var(--app-accent-color, var(--vscode-list-activeSelectionBackground)) 18%, transparent)"
                : "transparent",
              borderLeft: activeModel
                ? "3px solid var(--app-input-active-border, var(--vscode-focusBorder, #007acc))"
                : "3px solid transparent",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              transition: "background .12s",
            }}
          >
            {/* 上层: 模型 ID (单行截断 + 全名提示) 与 状态/来源徽标 */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minWidth: 0 }}>
              <span
                title={model.modelId}
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  fontFamily: "var(--vscode-editor-font-family, monospace)",
                  color: COLORS.fg,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {model.modelId}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                {activeModel ? <Badge tone="active">{STR.activeBadge}</Badge> : undefined}
                <Badge tone={model.builtin ? "muted" : "default"}>
                  {model.builtin ? STR.builtinModelTag : STR.personalModelTag}
                </Badge>
                {!model.enabled ? <Badge tone="error">off</Badge> : undefined}
              </div>
            </div>

            {/* 下层: 激活状态/操作按钮 + 紧凑操作图标组 */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
                {activeModel ? (
                  <span
                    style={{
                      fontSize: 11,
                      color: COLORS.ok,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      whiteSpace: "nowrap",
                      fontWeight: 500,
                    }}
                  >
                    ✓ 当前使用中
                  </span>
                ) : (
                  <ActionButton
                    title={STR.activate}
                    disabled={!model.selectable}
                    onClick={() => props.onActivate(model.modelId)}
                  >
                    激活
                  </ActionButton>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
                <IconButton onClick={() => props.onEdit(model)} title={STR.editModel}>
                  ✎
                </IconButton>
                <IconButton disabled={index === 0} onClick={() => props.onReorder(index, index - 1)} title={STR.moveUp}>
                  ↑
                </IconButton>
                <IconButton disabled={index === models.length - 1} onClick={() => props.onReorder(index, index + 1)} title={STR.moveDown}>
                  ↓
                </IconButton>
                <IconButton variant="danger" disabled={model.builtin} onClick={() => props.onDelete(model.modelId)} title={STR.deleteModel}>
                  🗑
                </IconButton>
              </div>
            </div>
          </div>
        );
      })}
      {models.length === 0 ? (
        <div
          style={{
            padding: "14px 12px",
            fontSize: 12,
            color: COLORS.fgMuted,
            border: `1px dashed ${COLORS.border}`,
            borderRadius: 4,
            textAlign: "center",
          }}
        >
          {STR.modelsEmpty}
        </div>
      ) : undefined}
    </div>
  );
}
