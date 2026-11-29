// 有意添加(非原版):移植自 ZCodium packages/ui/src/settings/model-provider-section/ModelhubHeadersDialog.tsx。
// 请求头模拟面板(1:1 移植自 zcode-patcher --modelhub 的 __mhHeaders):两个官方客户端指纹预设
// (Claude claude-cli / Codex codex_cli_rs),勾选=生效、取消勾选=移除;session_id 为 auto 键。
// 应用语义与补丁一致:写入当前预设勾选的键,移除当前预设未勾选的键,并清除其它预设的独有键;
// 「清除全部模拟」移除所有预设键,渠道自定义的其它请求头不受影响。
import { useMemo, useState } from "react";
import { ActionButton, COLORS, OverlayDialog, TextField, Toggle } from "./ui";
import { MODELHUB_HEADER_PRESETS, generateHeaderUuid, sharedPresetKeys } from "./modelhubHeaderPresets";

type PresetTab = keyof typeof MODELHUB_HEADER_PRESETS;

interface HeaderRowState {
  key: string;
  auto?: "uuid";
  checked: boolean;
  value: string;
}

/** 按补丁 loadTab 语义初始化某预设的行状态(shared 键不取渠道现值)。 */
function buildRows(tab: PresetTab, current: Record<string, string>, shared: Set<string>): HeaderRowState[] {
  return MODELHUB_HEADER_PRESETS[tab].map((preset) => {
    const inChannel = current[preset.key] !== undefined;
    const value = shared.has(preset.key)
      ? preset.auto === "uuid"
        ? generateHeaderUuid()
        : preset.value
      : inChannel
        ? current[preset.key]!
        : preset.auto === "uuid"
          ? generateHeaderUuid()
          : preset.value;
    return {
      key: preset.key,
      ...(preset.auto ? { auto: preset.auto } : {}),
      checked: inChannel,
      value,
    };
  });
}

export function ModelhubHeadersDialog(props: {
  onClose: () => void;
  currentHeaders: Record<string, string>;
  onApply: (headers: Record<string, string>) => void;
}): React.ReactNode {
  const shared = useMemo(() => sharedPresetKeys(), []);
  const [tab, setTab] = useState<PresetTab>("claude");
  const [rows, setRows] = useState<HeaderRowState[]>(() => buildRows("claude", props.currentHeaders, shared));

  const loadTab = (next: PresetTab) => {
    setTab(next);
    setRows(buildRows(next, props.currentHeaders, shared));
  };

  const apply = () => {
    const out: Record<string, string> = { ...props.currentHeaders };
    // 其它预设的独有键从渠道里清除(切换预设即替换模拟指纹;shared 键保留)。
    for (const [presetTab, presetRows] of Object.entries(MODELHUB_HEADER_PRESETS)) {
      if (presetTab === tab) continue;
      for (const preset of presetRows) {
        if (shared.has(preset.key)) continue;
        if (out[preset.key] !== undefined) delete out[preset.key];
      }
    }
    for (const row of rows) {
      if (row.checked) out[row.key] = row.value;
      else if (out[row.key] !== undefined) delete out[row.key];
    }
    props.onApply(out);
    props.onClose();
  };

  const clearAll = () => {
    const out: Record<string, string> = { ...props.currentHeaders };
    for (const presetRows of Object.values(MODELHUB_HEADER_PRESETS)) {
      for (const preset of presetRows) delete out[preset.key];
    }
    props.onApply(out);
    props.onClose();
  };

  const checkedCount = rows.filter((row) => row.checked).length;
  const tabs: ReadonlyArray<{ id: PresetTab; label: string }> = [
    { id: "claude", label: "Claude (claude-cli)" },
    { id: "codex", label: "Codex (codex_cli_rs)" },
  ];

  return (
    <OverlayDialog
      title="请求头模拟"
      onClose={props.onClose}
      width={600}
      footer={
        <>
          <ActionButton onClick={clearAll}>清除全部模拟</ActionButton>
          <ActionButton onClick={props.onClose}>取消</ActionButton>
          <ActionButton variant="primary" onClick={apply}>
            应用
          </ActionButton>
        </>
      }
    >
      <div style={{ fontSize: 11, color: COLORS.fgMuted, marginBottom: 10 }}>
        勾选=生效 · 取消勾选=移除 · 仅影响当前渠道
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {tabs.map((entry) => (
          <ActionButton
            key={entry.id}
            variant={tab === entry.id ? "primary" : "secondary"}
            onClick={() => loadTab(entry.id)}
          >
            {entry.label}
          </ActionButton>
        ))}
        <span style={{ marginLeft: "auto", fontSize: 11, color: COLORS.fgMuted, alignSelf: "center" }}>
          勾选 {checkedCount} / {rows.length}
        </span>
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        {rows.map((row, index) => (
          <div key={row.key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Toggle
              checked={row.checked}
              onChange={(checked) => setRows((current) => current.map((entry, i) => (i === index ? { ...entry, checked } : entry)))}
            />
            <code style={{ fontSize: 11, color: COLORS.fg, width: 200, flexShrink: 0 }}>{row.key}</code>
            {row.auto === "uuid" ? (
              <>
                <code style={{ fontSize: 11, color: COLORS.fgMuted, flex: 1, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {row.value}
                </code>
                <ActionButton
                  onClick={() =>
                    setRows((current) => current.map((entry, i) => (i === index ? { ...entry, value: generateHeaderUuid() } : entry)))
                  }
                >
                  换一个
                </ActionButton>
              </>
            ) : (
              <div style={{ flex: 1 }}>
                <TextField
                  value={row.value}
                  onChange={(value) => setRows((current) => current.map((entry, i) => (i === index ? { ...entry, value } : entry)))}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </OverlayDialog>
  );
}
