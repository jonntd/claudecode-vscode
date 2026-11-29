// 有意添加(非原版):移植自 ZCodium packages/ui/src/settings/model-provider-section/ModelhubModelPickerDialog.tsx。
// 拉取模型选择器(zcode-patcher --modelhub 的 __mhPick 面板):搜索/全选/全不选/已在列表禁选/
// 勾选计数/确认导入。视觉探测为 ZCodium 平台面(桌面 IPC),VSCode 宿主无探测能力 →
// 按其 spec「避免可点但必失败」对齐:探测按钮不装配(仅保留名猜测值)。
import { useMemo, useState } from "react";
import { ActionButton, COLORS, OverlayDialog, TextField, Toggle } from "./ui";

export interface ModelhubModelSummary {
  readonly id: string;
  readonly visionGuess: boolean;
}

export interface ModelhubPickerSelection {
  id: string;
  vision: boolean;
}

const PROBE_CONCURRENCY = 4;

export function ModelhubModelPickerDialog(props: {
  models: readonly ModelhubModelSummary[];
  existingIds: readonly string[];
  onConfirm: (selected: ModelhubPickerSelection[]) => void;
  onClose: () => void;
}): React.ReactNode {
  const existingSet = useMemo(
    () => new Set(props.existingIds.map((id) => id.trim().toLowerCase())),
    [props.existingIds],
  );
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      props.models.map((model) => [model.id, !existingSet.has(model.id.trim().toLowerCase())]),
    ),
  );
  const [vision, setVision] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(props.models.map((model) => [model.id, model.visionGuess])),
  );
  const [probing] = useState<Record<string, boolean>>({});

  const usable = props.models.filter((model) => !existingSet.has(model.id.trim().toLowerCase()));
  const normalizedQuery = query.trim().toLowerCase();
  const visibleModels = props.models.filter(
    (model) => !normalizedQuery || model.id.toLowerCase().includes(normalizedQuery),
  );
  const selectedCount = usable.filter((model) => checked[model.id]).length;

  const confirm = () => {
    const selected = usable
      .filter((model) => checked[model.id])
      .map((model) => ({ id: model.id, vision: vision[model.id] ?? model.visionGuess }));
    if (selected.length === 0) return;
    props.onConfirm(selected);
    props.onClose();
  };

  return (
    <OverlayDialog
      title="选择要添加的模型"
      onClose={props.onClose}
      width={640}
      footer={
        <>
          <ActionButton onClick={props.onClose}>取消</ActionButton>
          <ActionButton variant="primary" disabled={selectedCount === 0} onClick={confirm}>
            {`确认添加（${selectedCount}）`}
          </ActionButton>
        </>
      }
    >
      <div style={{ fontSize: 11, color: COLORS.fgMuted, marginBottom: 8 }}>
        {`已选 ${selectedCount} / ${usable.length} 个可添加`}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 10 }}>
        <div style={{ flex: 1, minWidth: 160 }}>
          <TextField value={query} onChange={setQuery} placeholder="搜索模型…" />
        </div>
        <ActionButton
          onClick={() =>
            setChecked((current) => ({
              ...current,
              ...Object.fromEntries(
                visibleModels.map((model) => [
                  model.id,
                  existingSet.has(model.id.trim().toLowerCase()) ? (current[model.id] ?? false) : true,
                ]),
              ),
            }))
          }
        >
          全选
        </ActionButton>
        <ActionButton
          onClick={() =>
            setChecked((current) => ({
              ...current,
              ...Object.fromEntries(props.models.map((model) => [model.id, false])),
            }))
          }
        >
          全不选
        </ActionButton>
        {PROBE_CONCURRENCY > 0 && props.models.length === 0 ? null : undefined}
      </div>
      <div style={{ maxHeight: "44vh", overflowY: "auto", display: "grid", gap: 2 }}>
        {visibleModels.length === 0 ? (
          <div style={{ padding: "18px 0", textAlign: "center", fontSize: 12, color: COLORS.fgMuted }}>无匹配</div>
        ) : (
          visibleModels.map((model) => {
            const isExisting = existingSet.has(model.id.trim().toLowerCase());
            const modelVision = vision[model.id] ?? model.visionGuess;
            return (
              <div key={model.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 8px" }}>
                <Toggle
                  checked={isExisting ? false : (checked[model.id] ?? false)}
                  disabled={isExisting}
                  onChange={(value) => setChecked((current) => ({ ...current, [model.id]: value }))}
                />
                <span
                  title={model.id}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontFamily: "var(--vscode-editor-font-family, monospace)",
                    fontSize: 12,
                    color: COLORS.fg,
                  }}
                >
                  {model.id}
                </span>
                {isExisting ? (
                  <span
                    style={{
                      flexShrink: 0,
                      fontSize: 10,
                      padding: "1px 8px",
                      borderRadius: 999,
                      border: `1px solid ${COLORS.border}`,
                      color: COLORS.fgMuted,
                    }}
                  >
                    已在列表中
                  </span>
                ) : (
                  <ActionButton
                    disabled={isExisting}
                    onClick={() => setVision((current) => ({ ...current, [model.id]: !modelVision }))}
                    title={probing[model.id] ? "探测中" : undefined}
                  >
                    {modelVision ? "视觉 ✓" : "文本"}
                  </ActionButton>
                )}
              </div>
            );
          })
        )}
      </div>
    </OverlayDialog>
  );
}
