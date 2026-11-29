/**
 * HooksDialog —— Hooks 管理对话框（原版 webview 逆向还原）。
 *
 * 原始符号：EDt @ index.pretty.js 行 283602-283785（181 行，JSX 1:1 全量翻译）。
 * 子组件（同文件完整还原）：qRn @283794 保存被拒弹窗（refusal popup）。
 * 表单/列表/详情三视图（原体全量还原）：
 *   iTe @282778  hook 添加/编辑表单（tTe@282692 选项组 / bDt@282732 字段 / $W@282914 确认控件）
 *   VRn @283432  hook 详情视图（HRn @283178 明细表 / 移除 / 再编辑）
 *   URn @283330  hook 列表 + 策略横幅（WRn @283244 事件分组）
 * 表单支撑（原体还原）：vDt/SRn/zae/Hae/kRn @282448-282556、nTe/_Dt/ERn/mDt/gDt
 *   @282578-282691、Fae/Bae @282392-282407、FRn @283153。
 * 随文件完整还原的辅助：
 *   kDt @283596  edit_hook 错误改写；$Rn/jRn @283787  拒绝弹窗数据组装
 *   TRn/RRn @282980  settings 源徽标/描述；ARn @283024  settings→原始 hook 行
 *   DRn @283043  策略统计；wDt @283061  策略是否锁定编辑
 *   SDt/NRn/MRn @283065-283093  hook 配置 → 展示文本/类型标签
 *   CDt/jW @283097  首字母大写 / "N hooks"；Uae @283110  源 → 徽标名
 *   PRn/ORn @283120  行整形（listing 行 / settings 行）；zRn @283183  分组
 *   gp @282985  unconfirmed 原因；Lt/KWt @178733  bidi 转义
 *   Ay @178750  深遍历字符串/键改写；Zu @178397  不可见字符转义
 * 常量：xDt @282996  hooks 文档链接；LRn @282997  edit_hook 超时 45000ms
 *
 * 功能：三态视图（list/detail/add）。挂载时并行 refreshClaudeSettings +
 *       getHooksListing；list 态按 event→matcher 分组展示，策略横幅
 *       （disabledByPolicy / managedOnly / pluginOnly / allDisabled /
 *       safeMode / bareMode / policyUnreadable）；“Add hook”仅当 listing
 *       提供事件目录且策略未锁定；editHook 45s 超时兜底，成功后回 list 态
 *       （pending 显示“稍后重开”提示），unconfirmed 抛出重试提示，refusal
 *       弹出 qRn（可打开 settings 文件 / 复制原始错误）。
 *
 * CSS 模块：Ao（EAFtCg 哈希，29 类）@282417 —— 本地内联（全量）。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  ut=useCallback
 *            At=useMemo  m/k=createElement  me=Fragment
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   l/c       视图状态 {kind:"list"}|{kind:"detail",row,eventHasMatchers}|
 *             {kind:"add"}
 *   d/u       表单 busy（子组件 onBusyChange 上报）
 *   h/p       保存成功提示（string|null）
 *   f/g       拒绝弹窗数据（HookRefusal|null）
 *   y/b       refreshClaudeSettings 快照（settings|undefined）
 *   _/x       getHooksListing 快照（listing|undefined）
 * 派生值：w=y??n  合并 settings；C  行列表；S  分组；E  事件元数据 Map；
 *         I  策略；L  settings 错误；R  事件目录；D  可编辑
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import type { HostContext } from "./MessageRow";
import { Dialog, Checkbox } from "./placeholders"; // tr @272172 外壳（占位）/ B7 @269462 Checkbox（占位）

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** settings.json 中一个 matcher 分组 */
export interface HookMatcherEntry {
  matcher?: string;
  hooks?: unknown[];
  [k: string]: unknown;
}

/** settings.json 单源（source + 该源的 settings） */
export interface HookSettingsSource {
  source: string;
  settings?: {
    hooks?: Record<string, HookMatcherEntry[]>;
    allowManagedHooksOnly?: boolean;
    strictPluginOnlyCustomization?: boolean | string[];
    disableAllHooks?: boolean;
    [k: string]: unknown;
  };
  [k: string]: unknown;
}

/** claudeSettings 快照（refreshClaudeSettings 返回 / props 初值） */
export interface ClaudeSettingsSnapshot {
  sources: HookSettingsSource[];
  effective?: { disableAllHooks?: boolean; [k: string]: unknown };
  errors?: HookSettingsError[];
  [k: string]: unknown;
}

/** settings 解析失败信息（列表横幅按 file/path 去重计数） */
export interface HookSettingsError {
  file?: string;
  path?: string;
  message?: string;
  [k: string]: unknown;
}

/** 事件目录项（eventCatalog，Add hook 的 Event 下拉） */
export interface HookCatalogEvent {
  name: string;
  summary?: string;
  supportsMatcher?: boolean;
  [k: string]: unknown;
}

/** getHooksListing 返回的 listing */
export interface HooksListing {
  policy: HookPolicy;
  events: HookCatalogEvent[];
  /** 服务端整形过的行（PRn 输入），ORn 补 sourceBadge */
  hooks: HookRow[];
  errors?: HookSettingsError[];
  safeMode?: { managedHooksStillApply?: boolean; exitHint: string };
  bareMode?: { exitHint: string };
  eventCatalog?: HookCatalogEvent[];
  [k: string]: unknown;
}

/** hook 策略（DRn 统计 / listing 直供） */
export interface HookPolicy {
  managedOnly?: boolean;
  pluginOnly?: boolean;
  allDisabled?: boolean;
  disabledByPolicy?: boolean;
  policyUnreadable?: boolean;
  policyHookCount?: number;
  [k: string]: unknown;
}

/** hook 行（列表/详情共用；字段可选以容忍两类来源） */
export interface HookRow {
  event: string;
  matcher: string;
  source: string;
  sourceLabel?: string;
  sourceBadge?: string;
  type?: string;
  displayText?: string;
  commandText?: string;
  contentLabel?: string;
  condition?: unknown;
  timeout?: unknown;
  statusMessage?: string;
  runsOnce?: boolean;
  runsInBackground?: boolean;
  editable?: { matcher: string; config: unknown };
  pluginName?: string;
  disabled?: boolean;
  [k: string]: unknown;
}

/** hook 配置（command/prompt/agent/http/mcp_tool/script） */
export interface HookConfig {
  type?: string;
  command?: string;
  args?: string[];
  prompt?: string;
  url?: string;
  server?: string;
  tool?: string;
  file?: unknown;
  script?: unknown;
  if?: unknown;
  timeout?: unknown;
  statusMessage?: string;
  once?: boolean;
  async?: boolean;
  asyncRewake?: boolean;
  [k: string]: unknown;
}

/** editHook 的操作载荷 */
export interface HookEditOp {
  op: "add" | "replace" | "remove";
  source: string;
  event: string;
  matcher?: string;
  hook?: unknown;
  target?: { event: string; matcher: string; hook: unknown };
  [k: string]: unknown;
}

/** editHook 返回（宿主未运行时可能 resolve null） */
export interface HookEditReply {
  listing?: HooksListing;
  error?: string;
  pending?: boolean;
  refusal?: HookRefusalSource;
  unconfirmed?: "output" | "timeout" | "unexpected";
  [k: string]: unknown;
}

/** 拒绝来源（带 code；$Rn 加工成 HookRefusal） */
export interface HookRefusalSource {
  code: "unloadable" | "legacy" | "twins" | "not-a-list";
  file: string;
  [k: string]: unknown;
}

/** qRn 弹窗数据（$Rn 输出） */
export interface HookRefusal {
  file: string;
  message?: string;
  raw: string;
  openPath: string;
  [k: string]: unknown;
}

export interface HooksDialogProps {
  isOpen: boolean;
  context: HostContext;
  /**
   * 类型放宽 for ChatArea wiring：ChatArea 的 config.claudeSettings /
   * refreshClaudeSettingsIfRunning / getHooksListingIfRunning 均为 unknown 形状，
   * editHook 调用方以 (hook: never) => ... 传入（unknown 参数签名下也不可赋值），
   * 故四个数据源字段整体放宽为 unknown；组件入口再窄化回精确形状
   * （仅类型层，运行时逻辑不变）。
   */
  claudeSettings?: unknown;
  refreshClaudeSettings: () => Promise<unknown>;
  getHooksListing: () => Promise<unknown>;
  editHook: unknown;
  openFile: (path: string) => void;
  onClose: () => void;
  /** 有意添加:初始打开时是否直接进入添加模式 */
  initialAdd?: boolean;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/** l/c 视图状态联合 */
export type HooksViewState =
  | { kind: "list" }
  | { kind: "detail"; row: HookRow; eventHasMatchers: boolean }
  | { kind: "add" };

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联：var Ao @282417（EAFtCg，29 类，styles.ts 未收录）
 * ════════════════════════════════════════════════════════════════════ */
const Ao = {
  loadingText: "loadingText_EAFtCg",
  warningBanner: "warningBanner_EAFtCg",
  hint: "hint_EAFtCg",
  countLine: "countLine_EAFtCg",
  emptyState: "emptyState_EAFtCg",
  eventGroup: "eventGroup_EAFtCg",
  eventHeading: "eventHeading_EAFtCg",
  eventName: "eventName_EAFtCg",
  eventSummary: "eventSummary_EAFtCg",
  eventCount: "eventCount_EAFtCg",
  matcherHeading: "matcherHeading_EAFtCg",
  matcherValue: "matcherValue_EAFtCg",
  hookRow: "hookRow_EAFtCg",
  typeBadge: "typeBadge_EAFtCg",
  commandText: "commandText_EAFtCg",
  sourceBadge: "sourceBadge_EAFtCg",
  disabledBadge: "disabledBadge_EAFtCg",
  detail: "detail_EAFtCg",
  detailTable: "detailTable_EAFtCg",
  mono: "mono_EAFtCg",
  contentLabel: "contentLabel_EAFtCg",
  contentBlock: "contentBlock_EAFtCg",
  footer: "footer_EAFtCg",
  link: "link_EAFtCg",
  checkRow: "checkRow_EAFtCg",
  popupMessage: "popupMessage_EAFtCg",
  popupFile: "popupFile_EAFtCg",
  popupStatus: "popupStatus_EAFtCg",
  popupReason: "popupReason_EAFtCg",
};

/* ════════════════════════════════════════════════════════════════════
 * 表单/列表/详情三视图（原体全量还原，行号注明）
 * ════════════════════════════════════════════════════════════════════ */

/** Ee @278580 —— 表单/按钮样式模块（IHCQeQ；HooksDialog 用到的全量键） */
const Ee = {
  successMessage: "successMessage_IHCQeQ",
  errorMessage: "errorMessage_IHCQeQ",
  loadingText: "loadingText_IHCQeQ",
  emptyState: "emptyState_IHCQeQ",
  hint: "hint_IHCQeQ",
  serverDetail: "serverDetail_IHCQeQ",
  backButton: "backButton_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
  primaryButton: "primaryButton_IHCQeQ",
  dangerButton: "dangerButton_IHCQeQ",
  formTitle: "formTitle_IHCQeQ",
  formField: "formField_IHCQeQ",
  formLabel: "formLabel_IHCQeQ",
  formInput: "formInput_IHCQeQ",
  formTextarea: "formTextarea_IHCQeQ",
  optionGroup: "optionGroup_IHCQeQ",
  scopeOption: "scopeOption_IHCQeQ",
  scopeOptionSelected: "scopeOptionSelected_IHCQeQ",
  scopeOptionText: "scopeOptionText_IHCQeQ",
  scopeOptionLabel: "scopeOptionLabel_IHCQeQ",
  scopeOptionDescription: "scopeOptionDescription_IHCQeQ",
  formActions: "formActions_IHCQeQ",
  confirmRemoveRow: "confirmRemoveRow_IHCQeQ",
  confirmRemoveText: "confirmRemoveText_IHCQeQ",
} as const;

/** vDt @282448 —— hook 类型选项 */
const vDt: Array<{ value: string; label: string; description: string }> = [
  { value: "command", label: "Command", description: "Runs a shell command" },
  { value: "prompt", label: "Prompt", description: "Asks a model to evaluate a prompt" },
  { value: "agent", label: "Agent", description: "Runs an agent to verify something" },
  { value: "http", label: "HTTP", description: "Posts the hook input to a URL" },
  { value: "mcp_tool", label: "MCP tool", description: "Calls a tool on a configured MCP server" },
];
/** SRn @282460 —— 保存来源选项（本地/用户/项目） */
const SRn: Array<{ value: string; label: string; description: string }> = [
  {
    value: "localSettings",
    label: "Local",
    description: "Private to you in this project (.claude/settings.local.json)",
  },
  {
    value: "userSettings",
    label: "User",
    description: "Available in all your projects (~/.claude/settings.json)",
  },
  {
    value: "projectSettings",
    label: "Project",
    description: "Shared via .claude/settings.json in this project",
  },
];
/** 字段 spec（zae/Hae 项） */
interface HookFieldSpec {
  key: string;
  label: string;
  kind: "text" | "textarea" | "json" | "check" | "number" | "lines" | "headerLines";
  required?: boolean;
  placeholder?: string;
  json?: "array" | "object";
  choices?: Array<{ value: string; label: string; description?: string }>;
}
/** zae @282464 —— 类型 → 字段 spec 表 */
const zae: Record<string, HookFieldSpec[]> = {
  command: [
    { key: "command", label: "Command", kind: "textarea", required: true },
    { key: "args", label: "Arguments (JSON array, optional; no shell when set)", kind: "json", json: "array" },
    {
      key: "shell",
      label: "Shell",
      kind: "text",
      choices: [
        {
          value: "",
          label: "Default",
          description: "bash where available, PowerShell on Windows without Git Bash",
        },
        { value: "bash", label: "bash" },
        { value: "powershell", label: "PowerShell" },
      ],
    },
    { key: "async", label: "Run in background", kind: "check" },
  ],
  prompt: [
    { key: "prompt", label: "Prompt", kind: "textarea", required: true },
    { key: "model", label: "Model (optional)", kind: "text" },
    { key: "continueOnBlock", label: "Keep going when this prompt blocks, instead of ending the turn", kind: "check" },
  ],
  agent: [
    { key: "prompt", label: "Prompt", kind: "textarea", required: true },
    { key: "model", label: "Model (optional)", kind: "text" },
  ],
  http: [
    { key: "url", label: "URL", kind: "text", required: true, placeholder: "https://example.com/hook" },
    {
      key: "headers",
      label: "Headers (Header-Name: value, one per line; stored values are kept unless you retype them)",
      kind: "headerLines",
    },
    { key: "allowedEnvVars", label: "Environment variables allowed in headers (one per line)", kind: "lines" },
  ],
  mcp_tool: [
    { key: "server", label: "MCP server", kind: "text", required: true },
    { key: "tool", label: "Tool", kind: "text", required: true },
    { key: "input", label: "Input (JSON object, optional)", kind: "json", json: "object" },
  ],
};
/** Hae @282540 —— 全类型附加字段 */
const Hae: HookFieldSpec[] = [
  { key: "if", label: "Only when the tool call matches (optional)", kind: "text", placeholder: "Bash(git *)" },
  { key: "timeout", label: "Timeout in seconds (optional)", kind: "number" },
  { key: "statusMessage", label: "Status message while running (optional)", kind: "text" },
];
/** kRn @282556 —— 已知配置键（其余键在编辑时保留原值） */
const kRn = new Set<string>([
  "type",
  ...Object.values(zae).flatMap((specs) => specs.map((spec) => spec.key)),
  ...Hae.map((spec) => spec.key),
]);

/** nTe @282578 —— 是否已知 hook 类型（可编辑前提） */
function nTe(type: string): boolean {
  return vDt.some((option) => option.value === type);
}
/** _Dt @282581 —— 配置值 → 表单字符串（按字段 kind） */
function _Dt(spec: HookFieldSpec, value: unknown): string {
  switch (spec.kind) {
    case "check":
      return value === true ? "true" : "";
    case "number":
      return typeof value === "number" ? String(value) : "";
    case "lines":
      return Array.isArray(value)
        ? value.filter((entry) => typeof entry === "string").join("\n")
        : "";
    case "headerLines":
      return value && typeof value === "object" && !Array.isArray(value)
        ? Object.keys(value as Record<string, unknown>)
            .map((key) => `${key}: `)
            .join("\n")
        : "";
    case "json":
      return value !== undefined && value !== null && typeof value === "object"
        ? JSON.stringify(value, null, spec.json === "object" ? 2 : 0)
        : "";
    default:
      return typeof value === "string" ? value : "";
  }
}
/** Bae @282408 —— 多行文本 → 行数组（去空行） */
function Bae(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
/** Fae @282392 —— headerLines 解析（"Name: value" 逐行；非法即报错） */
function Fae(text: string): { ok: true; values: string[] } | { ok: false; error: string } {
  const values: string[] = [];
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]?.trim() ?? "";
    if (line === "") continue;
    if (line.indexOf(":") <= 0)
      return { ok: false, error: `Headers must be "Header-Name: value" (line ${index + 1}).` };
    values.push(line);
  }
  return { ok: true, values };
}
/** ERn @282600 —— 表单字符串 → 配置值（按字段 kind 校验） */
function ERn(
  spec: HookFieldSpec,
  raw: string,
): { ok: true; value?: unknown } | { ok: false; error: string } {
  if (spec.kind === "check") return { ok: true, value: raw === "true" ? true : undefined };
  if (raw.trim() === "")
    return spec.required ? { ok: false, error: `${spec.label} is required.` } : { ok: true, value: undefined };
  switch (spec.kind) {
    case "number": {
      const number = Number(raw);
      return Number.isFinite(number) && number > 0
        ? { ok: true, value: number }
        : { ok: false, error: `${spec.label.replace(/ \(.*\)$/, "")} must be a number above 0.` };
    }
    case "lines":
      return { ok: true, value: Bae(raw) };
    case "headerLines": {
      const parsed = Fae(raw);
      if (!parsed.ok) return parsed;
      const headers: Record<string, string> = {};
      for (const entry of parsed.values) {
        const colon = entry.indexOf(":");
        const name = entry.slice(0, colon).trim();
        if (["__proto__", "constructor", "prototype"].includes(name))
          return { ok: false, error: `Header name ${name} is not allowed.` };
        headers[name] = entry.slice(colon + 1).trim();
      }
      return { ok: true, value: headers };
    }
    case "json": {
      const failure = {
        ok: false as const,
        error: `${spec.label.replace(/ \(.*\)$/, "")} must be a JSON ${spec.json}.`,
      };
      try {
        const parsed = JSON.parse(raw);
        return spec.json === "array"
          ? Array.isArray(parsed) && parsed.every((entry) => typeof entry === "string")
            ? { ok: true, value: parsed }
            : failure
          : parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
            ? { ok: true, value: parsed }
            : failure;
      } catch {
        return failure;
      }
    }
    default:
      return { ok: true, value: raw };
  }
}
/** mDt @282658 —— 编辑初值 → 表单状态（未知类型回退 command） */
function mDt(
  initial: { source: string; event: string; matcher: string; config: unknown } | undefined,
  catalog: HookCatalogEvent[],
): { source: string; event: string; matcher: string; type: string; fields: Record<string, string> } {
  const config = (initial?.config ?? {}) as HookConfig;
  const type = nTe(config.type ?? "") ? (config.type as string) : "command";
  const fields: Record<string, string> = {};
  for (const spec of [...zae[type], ...Hae]) fields[spec.key] = _Dt(spec, config[spec.key]);
  return {
    source: initial?.source ?? "localSettings",
    event: initial?.event ?? catalog[0]?.name ?? "PreToolUse",
    matcher: initial?.matcher ?? "",
    type,
    fields,
  };
}
/** gDt @282671 —— 表单状态 → hook 配置（未知键保留 + 逐字段校验） */
function gDt(
  form: { type: string; fields: Record<string, string> },
  previous: unknown,
): { ok: true; hook: Record<string, unknown> } | { ok: false; error: string } {
  const hook: Record<string, unknown> = {};
  const prevConfig = previous as Record<string, unknown> | undefined;
  if (prevConfig && prevConfig.type === form.type) {
    for (const [key, value] of Object.entries(prevConfig)) if (!kRn.has(key)) hook[key] = value;
  }
  hook.type = form.type;
  for (const spec of [...zae[form.type], ...Hae]) {
    const raw = form.fields[spec.key] ?? "";
    if (spec.kind === "headerLines" && prevConfig?.type === form.type) {
      if (raw === _Dt(spec, prevConfig[spec.key])) continue;
      if (raw.trim() === "") {
        hook[spec.key] = {};
        continue;
      }
    }
    const parsed = ERn(spec, raw);
    if (!parsed.ok) return parsed;
    if (parsed.value !== undefined) hook[spec.key] = parsed.value;
  }
  return { ok: true, hook };
}

/** tTe @282692 —— 选项组（label + scopeOption 按钮组） */
function OptionGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: string; label: string; description?: string }>;
  value: string;
  onChange: (value: string) => void;
}): ReactNode {
  const isThree = options.length <= 3;
  return (
    <div className={Ee.formField}>
      <span className={Ee.formLabel}>{label}</span>
      <div
        className={Ee.optionGroup}
        role="group"
        aria-label={label}
        style={{
          display: "grid",
          gridTemplateColumns: isThree ? "repeat(3, 1fr)" : "repeat(auto-fit, minmax(90px, 1fr))",
          gap: "6px",
        }}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            data-option={option.value}
            className={`${Ee.scopeOption} ${value === option.value ? Ee.scopeOptionSelected : ""}`}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            style={{
              padding: "6px 8px",
              minHeight: "44px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              textAlign: "left",
            }}
          >
            <div className={Ee.scopeOptionText}>
              <span className={Ee.scopeOptionLabel} style={{ fontWeight: 600 }}>{option.label}</span>
              {option.description !== undefined && (
                <span
                  className={Ee.scopeOptionDescription}
                  style={{
                    fontSize: "11px",
                    opacity: 0.75,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                    lineHeight: "1.25",
                  }}
                >
                  {option.description}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/** bDt @282732 —— 字段控件（check/text/number/textarea/json/lines/headerLines/choices） */
function HookField({
  spec,
  value,
  onChange,
}: {
  spec: HookFieldSpec;
  value: string;
  onChange: (value: string) => void;
}): ReactNode {
  const id = `hook-field-${spec.key}`;
  if (spec.kind === "check")
    return (
      <label className={Ao.checkRow}>
        <Checkbox
          checked={value === "true"}
          onChange={(event: { target: { checked: boolean } }) =>
            onChange(event.target.checked ? "true" : "")
          }
        />
        {spec.label}
      </label>
    );
  // choices → 复用选项组
  if (spec.choices)
    return <OptionGroup label={spec.label} options={spec.choices} value={value} onChange={onChange} />;
  let control: ReactNode;
  if (spec.kind === "text" || spec.kind === "number")
    control = (
      <input
        id={id}
        type="text"
        inputMode={spec.kind === "number" ? "numeric" : undefined}
        className={Ee.formInput}
        placeholder={spec.placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  else
    control = (
      <textarea
        id={id}
        className={Ee.formTextarea}
        style={{ minHeight: "56px", height: "60px", resize: "vertical" }}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  return (
    <div className={Ee.formField}>
      <label className={Ee.formLabel} htmlFor={id}>
        {spec.label}
      </label>
      {control}
    </div>
  );
}

/** $W @282914 —— 移除确认控件（两段式） */
function ConfirmRemove({
  confirmText,
  disabled,
  removing,
  onRemove,
  label = "Remove",
  confirmLabel = "Confirm remove",
  busyLabel = "Removing…",
}: {
  confirmText: string;
  disabled?: boolean;
  removing?: boolean;
  onRemove: () => void;
  label?: string;
  confirmLabel?: string;
  busyLabel?: string;
}): ReactNode {
  const [confirming, setConfirming] = useState(false);
  if (!confirming)
    return (
      <button
        className={`${Ee.actionButton} ${Ee.dangerButton}`}
        onClick={() => setConfirming(true)}
        disabled={disabled}
      >
        {label}
      </button>
    );
  return (
    <div className={Ee.confirmRemoveRow}>
      <span className={Ee.confirmRemoveText}>{confirmText}</span>
      <button
        className={`${Ee.actionButton} ${Ee.dangerButton}`}
        onClick={onRemove}
        disabled={disabled}
      >
        {removing ? busyLabel : confirmLabel}
      </button>
      <button className={Ee.actionButton} onClick={() => setConfirming(false)} disabled={disabled}>
        Cancel
      </button>
    </div>
  );
}

/** iTe @282778 —— hook 添加/编辑表单（catalog + 字段表 + gDt 校验 + editHook 提交） */
function HookEditForm({
  catalog,
  initial,
  onSubmit,
  onBack,
  onBusyChange,
  disabled = false,
}: {
  catalog: HookCatalogEvent[];
  initial?: { source: string; event: string; matcher: string; config: unknown };
  onSubmit: (op: HookEditOp) => Promise<void>;
  onBack: () => void;
  onBusyChange: (busy: boolean) => void;
  disabled?: boolean;
}): ReactNode {
  const [form, setForm] = useState(() => mDt(initial, catalog));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setField = (key: string, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const setSubField = (key: string, value: string) =>
    setForm((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }));
  const catalogEvent = catalog.find((event) => event.name === form.event);
  const hasMatcher = catalogEvent?.supportsMatcher === true || (initial?.matcher ?? "") !== "";
  // 隐形字符检测（Wae=Ay+Zu 深遍历改写；改写前后不一致 → 警示横幅，y/b 比对 @282795）
  const hasHidden =
    initial !== undefined &&
    JSON.stringify([initial.config, initial.matcher]) !==
      JSON.stringify(WaeTree([initial.config, initial.matcher]));
  async function submit() {
    const validated = gDt(form, initial?.config);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    // matcher 语义：类型支持 matcher 或事件未变 → 用表单值，否则清空
    const matcher =
      catalogEvent?.supportsMatcher === true || form.event === initial?.event ? form.matcher : "";
    if (initial !== undefined) {
      const unchanged = gDt(mDt(initial, catalog), initial.config);
      if (
        form.event === initial.event &&
        matcher === initial.matcher &&
        unchanged.ok &&
        JSON.stringify(unchanged.hook) === JSON.stringify(validated.hook)
      ) {
        onBack();
        return;
      }
    }
    const op: HookEditOp = initial
      ? {
          op: "replace",
          source: initial.source,
          event: form.event,
          matcher,
          hook: validated.hook,
          target: { event: initial.event, matcher: initial.matcher, hook: initial.config },
        }
      : {
          op: "add",
          source: form.source,
          event: form.event,
          matcher,
          hook: validated.hook,
        };
    setError(null);
    setSaving(true);
    onBusyChange(true);
    try {
      await onSubmit(op);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to save hook");
    } finally {
      setSaving(false);
      onBusyChange(false);
    }
  }
  return (
    <div>
      <button className={Ee.backButton} onClick={onBack} disabled={saving || disabled} autoFocus={true}>
        {"← Back to list"}
      </button>
      <h3 className={Ee.formTitle}>{initial ? "Edit hook" : "Add hook"}</h3>
      {error && <div className={Ee.errorMessage}>{Lt(error)}</div>}
      {hasHidden && (
        <div className={Ao.warningBanner}>
          This hook contains hidden characters. They are invisible in these fields; the list shows them as codes.
        </div>
      )}
      {!initial && (
        <div style={{ marginBottom: "14px", padding: "8px 10px", background: "var(--app-tool-background, var(--vscode-editor-inactiveSelectionBackground, rgba(255,255,255,0.04)))", borderRadius: "6px", border: "1px solid var(--app-primary-border-color, rgba(255,255,255,0.08))" }}>
          <div style={{ fontSize: "11px", opacity: 0.8, marginBottom: "6px", fontWeight: 500 }}>
            ⚡ 常用自动化 Hook 快捷填入（点击快速填入模板）：
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {[
              {
                title: "🛡️ 高危命令拦截",
                event: "PreToolUse",
                matcher: "Bash",
                type: "command",
                command: 'echo "$CLAUDE_TOOL_INPUT" | grep -Eq "rm -rf /|mkfs|dd if=" && { echo "Blocked dangerous command" >&2; exit 1; } || exit 0',
              },
              {
                title: "🎨 自动代码格式化",
                event: "PostToolUse",
                matcher: "FileEdit",
                type: "command",
                command: 'npx --yes prettier --write "$CLAUDE_FILE_PATH" 2>/dev/null || true',
              },
              {
                title: "🔔 任务完成通知",
                event: "Stop",
                matcher: "",
                type: "command",
                command: 'osascript -e \'display notification "Claude Code 任务已完成" with title "Claude"\' 2>/dev/null || true',
              },
            ].map((preset) => (
              <span
                key={preset.title}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setForm((prev) => ({
                    ...prev,
                    event: preset.event,
                    matcher: preset.matcher,
                    type: preset.type,
                    fields: { ...prev.fields, command: preset.command },
                  }));
                  setError(null);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    if (!ev.repeat) {
                      setForm((prev) => ({
                        ...prev,
                        event: preset.event,
                        matcher: preset.matcher,
                        type: preset.type,
                        fields: { ...prev.fields, command: preset.command },
                      }));
                      setError(null);
                    }
                  }
                }}
                className="cds-chip"
                style={{
                  fontSize: "11px",
                  padding: "3px 8px",
                }}
                title={`一键填入 ${preset.title}`}
              >
                {preset.title}
              </span>
            ))}
          </div>
        </div>
      )}
      {!initial && (
        <OptionGroup label="Save to" options={SRn} value={form.source} onChange={(value) => setField("source", value)} />
      )}
      <div className={Ee.formField}>
        <label className={Ee.formLabel} htmlFor="hook-event">
          Event
        </label>
        <select
          id="hook-event"
          className={Ee.formInput}
          value={form.event}
          onChange={(event) => setField("event", event.target.value)}
        >
          {catalog.map((event) => (
            <option key={event.name} value={event.name}>
              {event.name} ({event.summary})
            </option>
          ))}
        </select>
      </div>
      {hasMatcher && (
        <HookField
          spec={{ key: "matcher", label: "Matcher (leave empty to match everything)", kind: "text", placeholder: "Bash" }}
          value={form.matcher}
          onChange={(value) => setField("matcher", value)}
        />
      )}
      <OptionGroup
        label="Type"
        options={vDt}
        value={form.type}
        onChange={(value) => {
          // 切类型：按新类型重建字段表（保留同名键现值）
          setForm((prev) => {
            const next: Record<string, string> = {};
            for (const spec of [...zae[value], ...Hae]) next[spec.key] = prev.fields[spec.key] ?? "";
            return { ...prev, type: value, fields: next };
          });
        }}
      />
      {[...zae[form.type], ...Hae].map((spec) => (
        <HookField key={spec.key} spec={spec} value={form.fields[spec.key] ?? ""} onChange={(value) => setSubField(spec.key, value)} />
      ))}
      <div className={Ee.formActions}>
        <button
          className={`${Ee.actionButton} ${Ee.primaryButton}`}
          onClick={submit}
          disabled={saving || disabled}
        >
          {saving ? "Saving…" : initial ? "Save hook" : "Add hook"}
        </button>
      </div>
    </div>
  );
}

/** WaeTree —— Ay+Zu 深遍历改写树（Wae @282995 等价，返回新树用于隐形字符比对） */
function WaeTree<T>(value: T): T {
  return Ay(value, Zu, true);
}

/** FRn @283153 —— 源 → 锁定原因 */
const FRn: Record<string, string> = {
  policySettings: "Set by your organization in managed settings.",
  flagSettings: "Set for this session by the --settings startup option.",
  pluginHook: "Defined by a plugin; change it in the plugin.",
  sessionHook: "Registered for this session by a skill, an agent, or a goal.",
  builtinHook: "Built into Claude Code.",
};
/** BRn @283160 —— 行不可编辑原因（可编辑行 → null） */
function BRn(row: HookRow): string | null {
  if (row.editable) return null;
  if (row.source === "pluginHook" && row.pluginName)
    return `Defined by the ${row.pluginName} plugin; change it in the plugin.`;
  return FRn[row.source] ?? null;
}

/** HRn @283178 —— hook 明细表（event/matcher/type/source/... + content 块） */
function HookDetailTable({ row, eventHasMatchers }: { row: HookRow; eventHasMatchers: boolean }): ReactNode {
  const flags: string[] = [];
  if (row.runsOnce) flags.push("runs once");
  if (row.runsInBackground) flags.push("runs in background");
  return (
    <div className={Ao.detail}>
      <dl className={Ao.detailTable}>
        <dt>Event</dt>
        <dd>{row.event}</dd>
        {eventHasMatchers && (
          <>
            <dt>Matcher</dt>
            <dd className={Ao.mono}>{row.matcher || "(all)"}</dd>
          </>
        )}
        <dt>Type</dt>
        <dd>{row.type}</dd>
        <dt>Source</dt>
        <dd>{row.sourceLabel}</dd>
        {row.pluginName !== undefined && (
          <>
            <dt>Plugin</dt>
            <dd>{row.pluginName}</dd>
          </>
        )}
        {row.condition !== undefined && (
          <>
            <dt>If</dt>
            <dd className={Ao.mono}>{String(row.condition)}</dd>
          </>
        )}
        {row.timeout !== undefined && (
          <>
            <dt>Timeout</dt>
            <dd>{String(row.timeout)}s</dd>
          </>
        )}
        {row.statusMessage !== undefined && row.statusMessage !== "" && (
          <>
            <dt>Status message</dt>
            <dd>{row.statusMessage}</dd>
          </>
        )}
        {flags.length > 0 && (
          <>
            <dt>Flags</dt>
            <dd>{flags.join(", ")}</dd>
          </>
        )}
      </dl>
      <div className={Ao.contentLabel}>{row.contentLabel}</div>
      <div className={Ao.contentBlock}>{row.commandText}</div>
    </div>
  );
}

/** 友好的 Hook 事件场景中文化映射（降低认知负担） */
function formatHookEventLabel(event: string): string {
  const map: Record<string, string> = {
    PreToolUse: "🛠️ 工具执行前 (PreToolUse)",
    PostToolUse: "✅ 工具执行后 (PostToolUse)",
    SessionStart: "🚀 会话启动时 (SessionStart)",
    UserPromptSubmit: "💬 提问提交时 (UserPromptSubmit)",
    Stop: "⏹️ 任务结束时 (Stop)",
    SubagentStart: "🤖 子代理启动时 (SubagentStart)",
    SubagentStop: "🛑 子代理停止时 (SubagentStop)",
    PermissionRequest: "🔐 权限请求时 (PermissionRequest)",
    Notification: "🔔 系统通知时 (Notification)",
  };
  return map[event] || event;
}

/** WRn @283244 —— 单事件分组（heading + matcher 行组 + hook 行按钮） */
function HookEventGroup({
  event,
  summary,
  supportsMatcher,
  matchers,
  onSelect,
}: {
  event: string;
  summary?: string;
  supportsMatcher?: boolean;
  matchers: Map<string, HookRow[]>;
  onSelect: (row: HookRow, hasMatchers: boolean) => void;
}): ReactNode {
  const count = [...matchers.values()].reduce((total, rows) => total + rows.length, 0);
  const hasMatchers = supportsMatcher ?? [...matchers.keys()].some((matcher) => matcher !== "");
  return (
    <div className={Ao.eventGroup}>
      <div className={Ao.eventHeading}>
        <span className={Ao.eventName}>{formatHookEventLabel(event)}</span>
        {summary !== undefined && <span className={Ao.eventSummary}>{summary}</span>}
        <span className={Ao.eventCount}>{jW(count)}</span>
      </div>
      {[...matchers.entries()].map(([matcher, rows]) => (
        <div key={`m:${matcher}`}>
          {hasMatchers && (
            <div className={Ao.matcherHeading}>
              {"Matcher: "}
              <span className={Ao.matcherValue}>{matcher || "(all)"}</span>
            </div>
          )}
          {rows.map((row, index) => (
            <button
              key={`${row.source}:${row.event}:${row.matcher}:${index}`}
              className={Ao.hookRow}
              onClick={() => onSelect(row, hasMatchers)}
            >
              <span className={Ao.typeBadge}>{row.type}</span>
              <span className={Ao.commandText}>{row.displayText}</span>
              {row.disabled && <span className={Ao.disabledBadge}>Disabled</span>}
              <span className={Ao.sourceBadge}>{row.sourceBadge}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** URn @283330 —— hook 列表视图（策略横幅矩阵 + 分组 + Add hook） */
function HookListView({
  policy,
  rows,
  grouped,
  errors,
  safeMode,
  bareMode,
  eventMetadata,
  hasListing,
  canEdit,
  onSelect,
  onAdd,
}: {
  policy?: HookPolicy;
  rows: HookRow[];
  grouped: [string, Map<string, HookRow[]>][];
  errors: HookSettingsError[];
  safeMode?: { managedHooksStillApply?: boolean; exitHint: string };
  bareMode?: { exitHint: string };
  eventMetadata?: Map<string, { summary?: string; supportsMatcher?: boolean }>;
  hasListing: boolean;
  canEdit: boolean;
  onSelect: (row: HookRow, hasMatchers: boolean) => void;
  onAdd: () => void;
}): ReactNode {
  if (!policy)
    return <div className={Ao.loadingText}>Waiting for settings from Claude Code…</div>;
  const parseErrorFiles = new Set(errors.map((error) => error.file ?? error.path)).size;
  const parseBanner =
    parseErrorFiles > 0 ? (
      <div className={Ao.warningBanner}>
        {parseErrorFiles === 1 ? "A settings file" : `${parseErrorFiles} settings files`} could not be parsed, so
        hooks defined there are not shown and will not run.
      </div>
    ) : null;
  const safeModeBanner = safeMode ? (
    <div className={Ao.warningBanner}>
      {`Safe mode: hooks from settings files are suspended and will not run this session${
        safeMode.managedHooksStillApply ? " (managed policy hooks still apply)" : ""
      }; session hooks created by /goal, agents, and skills still run. Settings edits save but don't load until safe mode is off. `}
      {CDt(safeMode.exitHint)}
      {" to re-enable."}
    </div>
  ) : null;
  const policyUnreadableBanner = policy.policyUnreadable ? (
    <div className={Ao.warningBanner}>
      Your organization's managed settings could not be read, so hooks cannot be edited here.
    </div>
  ) : null;
  const bareModeBanner = bareMode ? (
    <div className={Ao.warningBanner}>
      {`Bare mode: hooks from settings files, plugins, and managed policies are disabled and will not run this session; session hooks created by /goal, agents, and skills still run. `}
      {CDt(bareMode.exitHint)}
      {" to re-enable."}
    </div>
  ) : null;
  const addButton = canEdit ? (
    <button className={Ee.actionButton} onClick={onAdd}>
      Add hook
    </button>
  ) : null;
  const groups = (
    <>
      {grouped.map(([event, matchers]) => (
        <HookEventGroup
          key={event}
          event={event}
          summary={eventMetadata?.get(event)?.summary}
          supportsMatcher={eventMetadata?.get(event)?.supportsMatcher}
          matchers={matchers}
          onSelect={onSelect}
        />
      ))}
    </>
  );
  const count = hasListing
    ? rows.reduce((total, row) => total + (row.disabled ? 1 : 0), 0)
    : rows.length - (policy.disabledByPolicy ? 0 : (policy.policyHookCount ?? 0));
  // 全禁（managed disableAllHooks）
  if (policy.disabledByPolicy)
    return (
      <>
        {parseBanner}
        <div className={Ao.warningBanner}>
          {`All hooks are currently disabled by a managed settings file. You have ${jW(count)} configured that will not run.`}
        </div>
        {hasListing && groups}
      </>
    );
  // 仅 managed / managed+plugin
  if (policy.managedOnly || policy.pluginOnly) {
    const showGroups = hasListing && rows.length > 0;
    return (
      <>
        {parseBanner}
        {safeModeBanner}
        {bareModeBanner}
        <div className={Ao.warningBanner}>
          {policy.managedOnly
            ? "Only hooks from managed settings can run. Hooks from user, project, local, and flag settings are blocked, and managed hooks are not shown here."
            : "Your organization restricts hooks to managed and plugin sources. Hooks from user, project, local, and flag settings will not run, and managed hooks are not shown here."}
        </div>
        {showGroups && groups}
      </>
    );
  }
  // disableAllHooks（本地设置）
  if (policy.allDisabled)
    return (
      <>
        {parseBanner}
        {policyUnreadableBanner}
        <div className={Ao.warningBanner}>
          {`All hooks are currently disabled by the `}
          <code>disableAllHooks</code>
          {` setting. You have ${jW(count)} configured that will not run.`}
          {(policy.policyHookCount ?? 0) > 0 && !bareMode && (
            <>
              {` Hooks from managed settings still run — ${jW(policy.policyHookCount ?? 0)}.`}
            </>
          )}
        </div>
        {hasListing && groups}
        {addButton}
      </>
    );
  const guideCard = (
    <div style={{
      margin: "0 0 16px 0",
      padding: "12px 14px",
      background: "var(--app-tool-background, var(--vscode-editorWidget-background, rgba(128,128,128,0.06)))",
      border: "1px solid var(--app-primary-border-color, rgba(128,128,128,0.15))",
      borderRadius: "8px",
      fontSize: "12px",
      lineHeight: "1.5",
    }}>
      <div style={{ fontWeight: 600, fontSize: "13px", marginBottom: "4px" }}>
        🪝 什么是 Hook（自动化生命周期钩子）？
      </div>
      <p style={{ margin: "0 0 10px 0", color: "var(--vscode-descriptionForeground, #aaa)" }}>
        Hook 类似于 Git Hook，可在 Claude 执行工具前、提问提交时或任务结束时自动触发你的脚本，用于安全检查、代码格式化或工作流自动化。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        <div style={{
          padding: "8px 10px",
          background: "var(--app-code-background, var(--vscode-editor-background, rgba(0,0,0,0.2)))",
          border: "1px solid var(--app-primary-border-color, rgba(128,128,128,0.2))",
          borderRadius: "6px",
        }}>
          <div style={{ fontWeight: 500 }}>🛡️ 前置防护 (PreToolUse)</div>
          <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground, #888)", marginTop: "2px" }}>
            在执行 Bash 或编辑前运行校验，阻断高危命令
          </div>
        </div>
        <div style={{
          padding: "8px 10px",
          background: "var(--app-code-background, var(--vscode-editor-background, rgba(0,0,0,0.2)))",
          border: "1px solid var(--app-primary-border-color, rgba(128,128,128,0.2))",
          borderRadius: "6px",
        }}>
          <div style={{ fontWeight: 500 }}>🎨 自动格式化 (PostToolUse)</div>
          <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground, #888)", marginTop: "2px" }}>
            Claude 修改代码后，自动执行 prettier 或 eslint
          </div>
        </div>
        <div style={{
          padding: "8px 10px",
          background: "var(--app-code-background, var(--vscode-editor-background, rgba(0,0,0,0.2)))",
          border: "1px solid var(--app-primary-border-color, rgba(128,128,128,0.2))",
          borderRadius: "6px",
        }}>
          <div style={{ fontWeight: 500 }}>🚀 初始环境 (SessionStart)</div>
          <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground, #888)", marginTop: "2px" }}>
            在新对话开启时，自动检测依赖并加载项目配置
          </div>
        </div>
        <div style={{
          padding: "8px 10px",
          background: "var(--app-code-background, var(--vscode-editor-background, rgba(0,0,0,0.2)))",
          border: "1px solid var(--app-primary-border-color, rgba(128,128,128,0.2))",
          borderRadius: "6px",
        }}>
          <div style={{ fontWeight: 500 }}>🔔 完成提醒 (Stop)</div>
          <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground, #888)", marginTop: "2px" }}>
            在长耗时任务结束时触发系统提示音或通知
          </div>
        </div>
      </div>
    </div>
  );

  // 无 hook
  if (rows.length === 0)
    return (
      <>
        {parseBanner}
        {policyUnreadableBanner}
        {safeModeBanner}
        {bareModeBanner}
        {guideCard}
        <div className={Ao.emptyState}>
          <p>No hooks configured</p>
          <p className={Ao.hint}>
            {`Hooks run your commands, prompts, or HTTP calls in response to Claude Code events like tool calls and prompt submission.`}
            {canEdit ? "" : " Configure them in "}
            {canEdit ? null : <code>settings.json</code>}
            {canEdit ? "" : "."}
          </p>
          {addButton}
        </div>
      </>
    );
  // 常规列表
  return (
    <>
      {parseBanner}
      {policyUnreadableBanner}
      {safeModeBanner}
      {bareModeBanner}
      {guideCard}
      <div className={Ao.countLine}>{`${jW(rows.length)} configured`}</div>
      {groups}
      {addButton}
    </>
  );
}

/** VRn @283432 —— hook 详情视图（明细表 / 再编辑 / 移除确认） */
function HookDetailView({
  row,
  eventHasMatchers,
  catalog,
  busy,
  onBack,
  onEdit,
  onBusyChange,
}: {
  row: HookRow;
  eventHasMatchers: boolean;
  catalog: HookCatalogEvent[] | undefined;
  busy: boolean;
  onBack: () => void;
  onEdit: (op: HookEditOp) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}): ReactNode {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = row.editable;
  // 锁定原因：行级判定优先；否则 editable/catalog 缺失说明
  const lockReason =
    BRn(row) ??
    (editable
      ? catalog === undefined
        ? "Hooks are locked by a managed settings file, so this one cannot be edited here."
        : "This hook type cannot be edited here."
      : null);
  const disabledBanner =
    row.disabled && (
      <div className={Ao.warningBanner}>Disabled: this hook will not run this session.</div>
    );
  const canEdit = editable !== undefined && catalog !== undefined && nTe(row.type ?? "");
  async function remove() {
    if (!editable) return;
    setRemoving(true);
    onBusyChange(true);
    try {
      await onEdit({
        op: "remove",
        source: row.source,
        event: row.event,
        target: { event: row.event, matcher: editable.matcher, hook: editable.config },
      });
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Failed to remove hook");
    } finally {
      setRemoving(false);
      onBusyChange(false);
    }
  }
  // 类型不可编辑 → 只读明细视图
  if (!canEdit)
    return (
      <div>
        <button className={Ee.backButton} onClick={onBack} autoFocus={true}>
          {"← Back to list"}
        </button>
        <h3 className={Ee.formTitle}>{row.event}</h3>
        {disabledBanner}
        {lockReason !== null && <div className={Ao.countLine}>{lockReason}</div>}
        <HookDetailTable row={row} eventHasMatchers={eventHasMatchers} />
      </div>
    );
  return (
    <>
      {disabledBanner}
      <HookEditForm
        catalog={catalog}
        initial={{
          source: row.source,
          event: row.event,
          matcher: editable.matcher,
          config: editable.config,
        }}
        onSubmit={onEdit}
        onBack={onBack}
        onBusyChange={onBusyChange}
        disabled={removing}
      />
      <div className={Ee.formActions}>
        {error && <div className={Ee.errorMessage}>{Lt(error)}</div>}
        <ConfirmRemove
          confirmText={`Remove this hook from ${(row.sourceBadge ?? row.source).toLowerCase()} settings?`}
          disabled={busy}
          removing={removing}
          onRemove={remove}
        />
      </div>
    </>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// Zu @178397 —— 不可见字符转义为可见符号（Wae 深遍历用）
function Zu(e: string): string {
  const t = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
  if (!t.test(e)) return e;
  let n = "";
  for (const { segment: i } of new Intl.Segmenter(void 0, {
    granularity: "grapheme",
  }).segment(e)) {
    const o =
      /\p{Extended_Pictographic}|\p{Regional_Indicator}|^[#*0-9]\uFE0F?\u20E3$/u.test(
        i,
      );
    const r =
      /^\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{1,6}\u{E007F}$/u.test(
        i,
      );
    t.lastIndex = 0;
    n += i.replace(t, (s, a) => {
      if (s === "\n" || s === "\t") return s;
      const l = s.codePointAt(0) ?? 0;
      if (
        o &&
        (s === "\uFE0F" ||
          s === "\uFE0E" ||
          s === "\u20E3" ||
          (s === "\u200D" && a + s.length < i.length) ||
          (r && l >= 917536 && l <= 917631))
      )
        return s;
      if (l === 27) return "\u241B"; // ␛
      if (l < 32) return String.fromCodePoint(9216 + l);
      if (l === 127) return "\u2421"; // ␡
      return `\\u{${l.toString(16).toUpperCase()}}`;
    });
  }
  return n;
}

// Ay @178750 —— 深遍历：字符串与（n=true 时的）对象键应用 t
function Ay<T>(e: T, t: (s: string) => string, n = false): T {
  if (typeof e === "string") return t(e) as unknown as T;
  if (Array.isArray(e)) return e.map((i) => Ay(i, t, n)) as unknown as T;
  if (e !== null && typeof e === "object") {
    const i: Record<string, unknown> = {};
    for (const [o, r] of Object.entries(e as Record<string, unknown>))
      Object.defineProperty(i, n ? t(o) : o, {
        value: Ay(r, t, n),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return i as unknown as T;
  }
  return e;
}

// KWt @178733 —— bidi 控制字符（Lt 的替换目标）
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

// Lt @178734 —— 深遍历 bidi 控制字符转义为 \uXXXX
function Lt<T>(e: T): T {
  return Ay(e, (t) =>
    t.replace(
      KWt,
      (n) => `\\u${(n.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`,
    ),
  );
}

// Wae @282995 —— 深遍历不可见字符转义（含对象键）
function Wae<T>(e: T): T {
  return Ay(e, Zu, true);
}

// xDt @282996 —— hooks 文档链接
const xDt = "https://code.claude.com/docs/en/hooks";
// LRn @282997 —— editHook 应答超时（毫秒）
const LRn = 45000;

// TRn @282980 —— settings 源 → 徽标/描述
const TRn: Record<string, { badge: string; description: string }> = {
  userSettings: {
    badge: "User",
    description: "User settings (~/.claude/settings.json)",
  },
  projectSettings: {
    badge: "Project",
    description: "Project settings (.claude/settings.json)",
  },
  localSettings: {
    badge: "Local",
    description: "Local settings (.claude/settings.local.json)",
  },
  flagSettings: {
    badge: "Flag",
    description: "Startup settings (--settings option)",
  },
  policySettings: {
    badge: "Managed",
    description: "Managed settings (set by your organization)",
  },
};

// RRn @283022 —— 未知源回退（badge/description 均为源名）
function RRn(e: string): { badge: string; description: string } {
  return TRn[e] ?? { badge: e, description: e };
}

// ARn @283024 —— claudeSettings → 原始 hook 行（每 matcher 分组每 hook 一行）
function ARn(e: ClaudeSettingsSnapshot): HookRow[] {
  const t: HookRow[] = [];
  for (const { source: n, settings: i } of e.sources) {
    const o = i?.hooks;
    if (!o) continue;
    for (const [r, s] of Object.entries(o)) {
      if (!Array.isArray(s)) continue;
      for (const a of s)
        for (const l of a.hooks ?? [])
          t.push(
            Wae({ event: r, matcher: a.matcher ?? "", config: l, source: n }),
          );
    }
  }
  return t;
}

// DRn @283043 —— settings → 策略统计（policySettings 源）
function DRn(e: ClaudeSettingsSnapshot): HookPolicy {
  const t = e.sources.find((o) => o.source === "policySettings")?.settings;
  let n = 0;
  for (const o of Object.values(t?.hooks ?? {})) {
    if (!Array.isArray(o)) continue;
    for (const r of o) n += r.hooks?.length ?? 0;
  }
  const i = t?.strictPluginOnlyCustomization;
  return {
    managedOnly: t?.allowManagedHooksOnly === true,
    pluginOnly: i === true || (Array.isArray(i) && i.includes("hooks")),
    allDisabled: e.effective?.disableAllHooks === true,
    disabledByPolicy: t?.disableAllHooks === true,
    policyHookCount: n,
  };
}

// wDt @283061 —— 策略是否锁定编辑（managed/plugin/policyUnreadable）
function wDt(e: HookPolicy): boolean {
  return (
    e.disabledByPolicy === true ||
    e.managedOnly === true ||
    e.pluginOnly === true ||
    e.policyUnreadable === true
  );
}

// SDt @283065 —— script 型配置识别（file/script 字段）
function SDt(e: HookConfig): { isScript: boolean; file?: string; source?: string } {
  const t = e;
  if (t.type !== "script") return { isScript: false };
  return {
    isScript: true,
    ...(typeof t.file === "string" && { file: t.file }),
    ...(typeof t.script === "string" && { source: t.script }),
  };
}

// NRn @283075 —— hook 配置 → 单行展示文本
function NRn(e: HookConfig): string | undefined {
  switch (e.type) {
    case "command":
      return e.args ? [e.command, ...e.args].join(" ") : e.command;
    case "prompt":
    case "agent":
      return e.prompt;
    case "http":
      return e.url;
    case "mcp_tool":
      return `${e.server}/${e.tool}`;
  }
  const t = SDt(e);
  if (t.isScript) return Wae(t.file ?? t.source ?? "");
  return Wae(JSON.stringify(e));
}

// MRn @283091 —— hook 配置 → 类型标签
function MRn(e: HookConfig): string {
  switch (e.type) {
    case "command":
      return "Command";
    case "prompt":
    case "agent":
      return "Prompt";
    case "http":
      return "URL";
    case "mcp_tool":
      return "MCP tool";
  }
  const t = SDt(e);
  if (t.isScript) return t.file !== void 0 ? "Script file" : "Script";
  return "Definition";
}

// jW @283096 —— "N hook/hooks"
function jW(e: number): string {
  return `${e} ${e === 1 ? "hook" : "hooks"}`;
}

// CDt @283097 —— 首字母大写
function CDt(e: string): string {
  return e.charAt(0).toUpperCase() + e.slice(1);
}

// Uae @283110 —— settings 源/会话源 → 展示名
const Uae: Record<string, string> = {
  userSettings: "User",
  projectSettings: "Project",
  localSettings: "Local",
  flagSettings: "Flag",
  policySettings: "Managed",
  sessionHook: "Session",
  pluginHook: "Plugin",
  builtinHook: "Built-in",
};

// PRn @283120 —— settings 行 → 展示行（sourceLabel/sourceBadge/文本字段）
function PRn(e: HookRow): HookRow {
  const t = e.config as HookConfig;
  const n = RRn(e.source);
  const i = NRn(t);
  return {
    event: e.event,
    matcher: e.matcher,
    source: e.source,
    sourceLabel: n.description,
    sourceBadge: n.badge,
    type: t.type,
    displayText:
      t.statusMessage !== void 0 && t.statusMessage !== ""
        ? t.statusMessage
        : i,
    commandText: i,
    contentLabel: MRn(t),
    ...(t.if !== void 0 && { condition: t.if }),
    ...(t.timeout !== void 0 && { timeout: t.timeout }),
    ...(t.statusMessage !== void 0 &&
      t.statusMessage !== "" && { statusMessage: t.statusMessage }),
    ...(t.once === true && { runsOnce: true }),
    ...(t.type === "command" &&
      (t.async === true || t.asyncRewake === true) && { runsInBackground: true }),
  };
}

// ORn @283148 —— listing 行 → 展示行（剥 editable 后补 sourceBadge）
function ORn(e: HookRow): HookRow {
  const { editable: t, ...n } = e;
  return {
    ...Wae({ ...n, sourceBadge: Uae[e.source] ?? e.source }),
    ...(t && { editable: t }),
  };
}

// zRn @283183 —— 行 → [event, [matcher, rows]] 分组（无 listing 时按 event 排序）
function zRn(e: HookRow[], t: boolean): [string, Map<string, HookRow[]>][] {
  const n = new Map<string, Map<string, HookRow[]>>();
  for (const o of e) {
    let r = n.get(o.event);
    if (!r) {
      r = new Map();
      n.set(o.event, r);
    }
    const s = r.get(o.matcher);
    if (s) s.push(o);
    else r.set(o.matcher, [o]);
  }
  const i = [...n.entries()];
  return t ? i.sort(([o], [r]) => o.localeCompare(r)) : i;
}

// gp @282985 —— unconfirmed 原因 → 文案
function gp(e: "output" | "timeout" | "unexpected", t: string): string {
  switch (e) {
    case "output":
      return `Claude Code's reply was too large to confirm ${t}`;
    case "timeout":
      return `Claude Code took too long to confirm ${t}`;
    case "unexpected":
      return `Claude Code stopped unexpectedly before it could confirm ${t}`;
  }
}

// kDt @283596 —— edit_hook 错误 → 可读文案（undefined 兜底）
function kDt(e: string | undefined): string {
  if (e === void 0) return "Failed to save hook";
  let t = e.replace(/^edit_hook(: | )/, "");
  for (const [n, i] of Object.entries(Uae))
    t = t.replaceAll(n, `${i.toLowerCase()} settings`);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// jRn @283787 —— 拒绝 code → 文案（源码无 default 分支；未知 code 返回 undefined）
function jRn(
  e: HookRefusalSource,
  t: HookEditOp,
): string | undefined {
  const n = `the ${Uae[t.source]?.toLowerCase() ?? t.source} settings file`;
  switch (e.code) {
    case "unloadable":
      return `${n.charAt(0).toUpperCase()}${n.slice(1)} could not be loaded, so the hook could not be saved.`;
    case "legacy":
      return "This hook lives in this folder's own settings.local.json, which the dialog cannot edit.";
    case "twins":
      return `More than one identical hook is in ${n}, so the dialog cannot tell which one to change.`;
    case "not-a-list":
      return `The ${t.event} entry in ${n} is not a list, so the hook could not be saved.`;
  }
  return void 0;
}

// $Rn @283787 —— 拒绝数据 → 弹窗行（file/message/raw/openPath，全经 Lt 清洗）
function $Rn(e: HookRefusalSource, t: HookEditOp, n?: string): HookRefusal {
  return {
    ...Lt({ file: e.file, message: jRn(e, t), raw: n ?? "" }),
    openPath: e.file,
  };
}

/* ════════════════════════════════════════════════════════════════════
 * qRn → HookRefusalDialog —— 保存被拒弹窗（@283794，1:1）
 * ════════════════════════════════════════════════════════════════════ */
function HookRefusalDialog({
  refusal: e,
  onOpenFile: t,
  onClose: n,
}: {
  refusal: HookRefusal;
  onOpenFile: () => void;
  onClose: () => void;
}) {
  const [i, o] = useState<"copied" | "failed" | null>(null); // 复制状态
  const r = useRef<HTMLDivElement | null>(null); // 弹窗容器 ref
  // 打开前焦点（document.activeElement 为 Element|null；后续按 HTMLElement 使用）
  const [s] = useState<HTMLElement | null>(
    () => document.activeElement as HTMLElement | null,
  );

  // 卸载时归还焦点：优先还原打开前的元素（仍在弹窗链内），否则所属对话框
  useEffect(() => {
    // closest 目标即 tr 渲染的 role=dialog 容器（HTMLElement）
    const c = (r.current?.closest('[role="dialog"]') as HTMLElement | null) ?? null;
    return () => {
      const d =
        s instanceof HTMLElement &&
        s.isConnected &&
        (c === null || c.contains(s))
          ? s
          : c;
      if ((d?.focus(), d !== c && document.activeElement !== d)) c?.focus();
    };
  }, [s]);

  // a —— 按钮回调镜像（useMemo 空依赖，经 ref 读最新值）
  const a = useRef({ refusal: e, onOpenFile: t, onClose: n });
  a.current = { refusal: e, onOpenFile: t, onClose: n };
  const l = useMemo(
    () => [
      {
        label: "Open settings file",
        onClick: () => a.current.onOpenFile(),
        primary: true,
      },
      {
        label: "Copy error",
        onClick: () => {
          Promise.resolve()
            .then(() => navigator.clipboard.writeText(a.current.refusal.raw))
            .then(
              () => o("copied"),
              () => o("failed"),
            );
        },
      },
      { label: "Close", onClick: () => a.current.onClose() },
    ],
    [],
  );

  // 键盘事件不冒泡到外层对话框
  return (
    <div ref={r} onKeyDown={(c) => c.stopPropagation()}>
      <Dialog
        title="Hooks"
        onClose={n}
        buttons={l}
        showCloseButton={false}
        maxWidth={440}
      >
        <p className={Ao.popupMessage}>{e.message}</p>
        <p className={Ao.popupFile}>{e.file}</p>
        <p className={Ao.popupStatus} role="status">
          {i === "copied" ? "Copied" : i === "failed" ? "Copy failed" : ""}
        </p>
        {i === "failed" && (
          <p className={`${Ao.popupFile} ${Ao.popupReason}`}>{kDt(e.raw)}</p>
        )}
      </Dialog>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * EDt → HooksDialog
 * ════════════════════════════════════════════════════════════════════ */
export function HooksDialog({
  isOpen: e,
  context: t,
  claudeSettings: nUnknown,
  refreshClaudeSettings: iUnknown,
  getHooksListing: oUnknown,
  editHook: rUnknown,
  openFile: s,
  onClose: a,
  initialAdd = false,
}: HooksDialogProps) {
  // 类型放宽 for ChatArea wiring：内部窄化回精确形状（仅类型断言，运行时逻辑不变）
  const n = nUnknown as ClaudeSettingsSnapshot | null | undefined;
  const i = iUnknown as () => Promise<ClaudeSettingsSnapshot | null | undefined>;
  const o = oUnknown as () => Promise<HooksListing | null | undefined>;
  const r = rUnknown as (op: HookEditOp) => Promise<HookEditReply | null>;
  const [l, c] = useState<HooksViewState>(initialAdd ? { kind: "add" } : { kind: "list" }); // 视图状态
  const [d, u] = useState(false); // 表单 busy
  const [h, p] = useState<string | null>(null); // 保存成功提示
  const [f, g] = useState<HookRefusal | null>(null); // 拒绝弹窗
  const [y, b] = useState<ClaudeSettingsSnapshot | undefined>(void 0); // settings 快照
  const [_, x] = useState<HooksListing | undefined>(void 0); // listing 快照

  useEffect(() => {
    if (initialAdd) {
      c({ kind: "add" });
    }
  }, [initialAdd]);

  // 挂载：并行刷新 settings 与 listing（卸载后丢弃）
  useEffect(() => {
    let z = false;
    return (
      i()
        .then((oe) => {
          if (!z && oe) b(oe);
        })
        .catch(() => {}),
      o()
        .then((oe) => {
          if (!z && oe) x(oe);
        })
        .catch(() => {}),
      () => {
        z = true;
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const w = y ?? n; // 合并 settings（刷新结果优先）
  // C —— 行列表：listing 行（ORn 补徽标）或 settings 推导行（PRn）
  const C = useMemo<HookRow[]>(
    () => (_ ? _.hooks.map(ORn) : w ? ARn(w).map(PRn) : []),
    [_, w],
  );
  // S —— event→matcher 分组（无 listing 时按 event 名排序）
  const S = useMemo(() => zRn(C, _ === void 0), [C, _]);
  // E —— 事件元数据（summary / supportsMatcher）
  const E = useMemo(() => {
    return _
      ? new Map<string, { summary?: string; supportsMatcher?: boolean }>(
          _.events.map(
            (z) =>
              [
                z.name,
                { summary: z.summary, supportsMatcher: z.supportsMatcher },
              ] as [string, { summary?: string; supportsMatcher?: boolean }],
          ),
        )
      : void 0;
  }, [_]);

  if (!e) return null;

  const I = _ ? _.policy : w ? DRn(w) : void 0; // 策略
  const L = _ ? (_.errors ?? []) : (w?.errors ?? []); // settings 解析错误
  // R —— 事件目录：仅 listing 可用且策略未锁定时提供（可编辑前提）
  const R =
    _ !== void 0 && I !== void 0 && !wDt(I) ? _.eventCatalog : void 0;
  const D = R !== void 0; // 是否可编辑

  // V —— 重新拉取 listing（策略锁定时强制回 list 态）
  function V() {
    o()
      .then((z) => {
        if (z) {
          if ((x(z), wDt(z.policy))) c({ kind: "list" });
        }
      })
      .catch(() => {});
  }

  // q —— 保存 hook：45s 超时兜底（超时以 Error resolve → 落入 !listing 分支
  //      抛 "Failed to save hook"）；成功写 listing、pending 提示并回 list 态
  async function q(z: HookEditOp) {
    let oe: HookEditReply | null;
    try {
      oe = (await Promise.race([
        r(z),
        // LRn 超时兜底：以 Error resolve（非 reject）→ 落入下方 !listing 分支
        new Promise((_te, pe) =>
          setTimeout((X) => X(Error("Claude Code did not answer in time.")), LRn, pe),
        ),
      ])) as HookEditReply | null;
    } catch (te) {
      throw (V(), te);
    }
    if (oe === null)
      throw Error("Claude Code is not running, so the hook cannot be saved.");
    if (oe.error !== void 0 || !oe.listing) {
      if ((V(), oe.refusal !== void 0)) {
        g($Rn(oe.refusal, z, oe.error));
        return;
      }
      throw Error(kDt(oe.error));
    }
    if ((x(oe.listing), oe.unconfirmed))
      throw (
        p(null),
        Error(
          z.op === "remove"
            ? `${gp(oe.unconfirmed, "the removal")}. Try again, or go back to the list to see whether the hook was removed.`
            : `${gp(oe.unconfirmed, "the save")}. Try again, or go back to the list to see whether the hook was saved.`,
        )
      );
    p(
      oe.pending
        ? `Saved to ${Uae[z.source]?.toLowerCase() ?? z.source} settings. If the change is not shown yet, Claude Code is still re-reading its settings; reopen this dialog to check.`
        : null,
    );
    c({ kind: "list" });
  }

  // F —— 文档链接：拦截默认跳转，改走宿主 openURL
  function F(z: ReactMouseEvent<HTMLAnchorElement>) {
    z.preventDefault();
    t.openURL(xDt);
  }

  return (
    <Dialog
      title="Hooks"
      onClose={d ? () => {} : a}
      maxWidth={640}
    >
      {/* 添加表单（需要事件目录） */}
      {l.kind === "add" && R !== void 0 && (
        <HookEditForm
          catalog={R}
          onSubmit={q}
          onBack={() => c({ kind: "list" })}
          onBusyChange={u}
        />
      )}
      {/* 详情视图 */}
      {l.kind === "detail" && (
        <HookDetailView
          row={l.row}
          eventHasMatchers={l.eventHasMatchers}
          catalog={R}
          busy={d}
          onBack={() => c({ kind: "list" })}
          onEdit={q}
          onBusyChange={u}
        />
      )}
      {l.kind === "list" && h !== null && (
        <div className={Ao.warningBanner}>{h}</div>
      )}
      {/* 列表视图（策略横幅在 URn 内部） */}
      {l.kind === "list" && (
        <HookListView
          policy={I}
          rows={C}
          grouped={S}
          errors={L}
          safeMode={_?.safeMode}
          bareMode={_?.bareMode}
          eventMetadata={E}
          hasListing={_ !== void 0}
          canEdit={D}
          onSelect={(z: HookRow, oe: boolean) =>
            c({ kind: "detail", row: z, eventHasMatchers: oe })
          }
          onAdd={() => c({ kind: "add" })}
        />
      )}
      {/* 页脚：操作提示 + 文档链接 */}
      {l.kind === "list" && (
        <div className={Ao.footer}>
          <div className={Ao.hint}>
            {D
              ? "Click a hook to view, edit, or remove it. Managed, plugin, session, and built-in hooks are read-only."
              : "To add or modify hooks, edit "}
            {D ? null : <code>settings.json</code>}
            {D ? null : " directly or ask Claude."}
          </div>
          <a href={xDt} className={Ao.link} onClick={F}>
            Learn more about hooks
          </a>
        </div>
      )}
      {/* 保存被拒弹窗 */}
      {f !== null && (
        <HookRefusalDialog
          refusal={f}
          onOpenFile={() => {
            s(f.openPath);
            g(null);
          }}
          onClose={() => g(null)}
        />
      )}
    </Dialog>
  );
}
