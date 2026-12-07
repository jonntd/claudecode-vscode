/**
 * recovered-fPt.test —— 语义钉死:composer chin 栏 fPt
 * (原 fPt @ restored/webview/index.pretty.js 294516-294776 及其同区依赖)。
 *
 * 期望值逐字对齐原版(全部机器提取自 pretty.js 原文,标注原行号):
 *   1. 纯函数:WMt/VNn/VMt/kAt/FW/Tae/Rae/rc/jTe/Z$/mVe/f8/PMn/F$/AWe/
 *      NWe/DWe/$Ve/Xg/ev/UC/aj/VVe/HMt(原行号见各断言);
 *   2. fPt 渲染:footer 类/发送按钮文案与禁用/停止态/模型 pill/agent pill/
 *      选区 chip/权限模式触发按钮(294516-294776 + 294777-294799);
 *   3. dPt 渲染:模式标签/描述/Shift+Tab 提示、anchorRight 主按钮类
 *      (294065-294351);
 *   4. ZTe/uPt 渲染(293489-293518、294380-294436);
 *   5. tPt 关闭 → null(293233-293488)。
 * 运行方式:单文件范围 esbuild 打包 + node --test(同 recovered-gPt.test
 * 头注),非全量门禁。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import {
  // 主组件
  fPt,
  dPt,
  tPt,
  ZTe,
  uPt,
  // 纯函数
  WMt,
  VNn,
  VMt,
  kAt,
  FW,
  Tae,
  Rae,
  rc,
  jTe,
  Z$,
  mVe,
  f8,
  PMn,
  F$,
  AWe,
  NWe,
  DWe,
  $Ve,
  Xg,
  ev,
  UC,
  aj,
  VVe,
  HMt,
  // 类型
  type FptProps,
  type FptSession,
  type FptAgentState,
  type ModelEntry,
} from "../components/recovered/fPt";
import type { ReactElement } from "react";

/* ══════════════════ fixture(session 读取面) ══════════════════ */

// tPt 内 useSyncExternalStore(原 Fg @178178)仅两参调用——客户端渲染,
// 服务器渲染(缺 getServerSnapshot)会抛错;组件渲染测试走 createRoot+act。
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

/** 客户端渲染(effects 经 act 执行;断言用 innerHTML) */
function renderClient(node: ReactElement): string {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  const html = container.innerHTML;
  root.unmount();
  container.remove();
  return html;
}

// setup.ts 只挂了 window/document/navigator;fPt 的布局 effect 用到
// DOM 构造器(instanceof HTMLElement 等),从 jsdom window 补挂(node 环境无)。
const jsdomWindow = (globalThis as unknown as { window: Window }).window;
for (const k of [
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLDivElement",
  "Element",
  "Node",
  "SVGElement",
  "MutationObserver",
] as const) {
  const w = jsdomWindow as unknown as Record<string, unknown>;
  const g = globalThis as unknown as Record<string, unknown>;
  if (g[k] === undefined && w[k] !== undefined) g[k] = w[k];
}

type Sig<T> = { value: T };

function makeSession(overrides: Partial<FptSession> = {}): FptSession {
  return {
    busy: { value: false },
    interrupt() {},
    drawnClaudeConfig: { value: { models: [], unavailable_models: [] } },
    modelSelection: { value: undefined },
    effortLevel: { value: undefined },
    setEffortLevel() {},
    effortAutoControl: { value: undefined },
    ultracodeAvailable: { value: false },
    ultracodeActive: { value: false },
    setUltracode() {},
    lastServedModel: { value: undefined },
    config: { value: {} },
    remoteControlState: { value: { status: "disconnected" } },
    remoteControlAvailable: { value: undefined },
    agentMapAgents: { value: new Map<string, FptAgentState>() },
    permissionRequests: { value: [] },
    usageData: {
      value: { totalTokens: 0, contextWindow: 0, maxOutputTokens: 0 },
    },
    setPermissionMode() {},
    logEvent() {},
    promptCacheRecord: { value: undefined },
    selection: { value: undefined },
    ...overrides,
  };
}

function makeProps(
  overrides: Partial<FptProps> & { session?: FptSession } = {},
): FptProps {
  return {
    session: overrides.session ?? makeSession(),
    mode: "default",
    availablePermissionModes: ["default", "acceptEdits", "plan"],
    canSendMessage: true,
    toggleCommandMenu() {},
    onRemoveSelection() {},
    onCompact() {},
    onOpenAgentMap() {},
    onAttachFile() {},
    onInsertAtMention() {},
    modelSelector: {
      isOpen: false,
      onToggle() {},
      onClose() {},
      onModelSelected() {},
    },
    ...overrides,
  } as FptProps;
}

const render = (props: FptProps) => renderClient(createElement(fPt, props));

/* ══════════════════ 1. fit/测量纯函数 ══════════════════ */

test("VNn:装得下判定(clipped 强制 false;容差 +1)@292801-292805", () => {
  assert.equal(VNn({ containerWidth: 217, itemWidths: [100, 100], gap: 8 }), true);
  assert.equal(VNn({ containerWidth: 207, itemWidths: [100, 100], gap: 8 }), true);
  assert.equal(
    VNn({ containerWidth: 206, itemWidths: [100, 100], gap: 8 }),
    false,
  );
  assert.equal(
    VNn({ containerWidth: 9999, itemWidths: [1], gap: 0, clipped: true }),
    false,
  );
});

test("WMt:stage 推进 0→1→2→2(装得下则保持)@292829-292839", () => {
  const fits = { containerWidth: 9999, itemWidths: [1], gap: 0 };
  const tight = { containerWidth: 0, itemWidths: [50], gap: 0 };
  assert.equal(WMt(0, fits), 0);
  assert.equal(WMt(1, fits), 1);
  assert.equal(WMt(2, fits), 2);
  assert.equal(WMt(0, tight), 1);
  assert.equal(WMt(1, tight), 2);
  assert.equal(WMt(2, tight), 2);
});

test("VMt:有效窗口 = contextWindow − min(maxOutputTokens, 20000) − 13000 @292840-292845", () => {
  assert.equal(VMt(200000, 64000), 200000 - 20000 - 13000);
  assert.equal(VMt(200000, 10000), 200000 - 10000 - 13000);
  assert.equal(VMt(100000, 0), 100000 - 13000);
});

/* ══════════════════ 2. effort 纯函数 ══════════════════ */

test("kAt:不支持 effort/无等级 → undefined;已知/未知等级 → FW @280752-280756", () => {
  assert.equal(kAt(false, "high", undefined), undefined);
  assert.equal(kAt(true, undefined, undefined), undefined);
  assert.equal(kAt(true, "high", undefined), "High");
  assert.equal(kAt(true, "xhigh", undefined), "Extra high");
  assert.equal(kAt(true, "nonsense", undefined), "Auto");
});

test("FW:VTn 表逐字;未知/关 → Auto @280734-280745", () => {
  assert.equal(FW("low"), "Low");
  assert.equal(FW("medium"), "Medium");
  assert.equal(FW("high"), "High");
  assert.equal(FW("xhigh"), "Extra high");
  assert.equal(FW("max"), "Max");
  assert.equal(FW("zzz"), "Auto");
  assert.equal(FW(undefined), "Auto");
});

test("Tae:恒 false(原版字面行为)@280747-280749", () => {
  assert.equal(Tae("high", true), false);
  assert.equal(Tae(undefined, undefined), false);
});

test("Rae:仅 tengu_proud_clover===true 且 max → SAt 文案 @280749-280751", () => {
  const SAt =
    "May use excessive tokens resulting in long response times or overthinking. Use sparingly for the hardest tasks.";
  assert.equal(Rae({ tengu_proud_clover: true }, "max"), SAt);
  assert.equal(Rae({}, "max"), undefined);
  assert.equal(Rae({ tengu_proud_clover: true }, "high"), undefined);
  assert.equal(Rae(undefined, "max"), undefined);
});

/* ══════════════════ 3. agent/复数/选区纯函数 ══════════════════ */

test("rc/jTe:单复数与 agent pill 文案 @178316、293056", () => {
  assert.equal(rc(1, "agent"), "agent");
  assert.equal(rc(2, "agent"), "agents");
  assert.equal(jTe(1), "1 agent");
  assert.equal(jTe(3), "3 agents");
});

test("f8/Z$/mVe:请求 agentId 集、running 计数、dot 状态 @189060-189118", () => {
  const agents = (entries: FptAgentState[]) =>
    new Map(entries.map((a, i) => [`${i}`, a]));
  const requests = [{ agentId: "a" }, {}, { agentId: "b" }];
  assert.deepEqual([...f8(requests)], ["a", "b"]);

  assert.equal(
    Z$(
      agents([
        { status: "working", taskId: "t1" },
        { status: "failed" },
        { status: "working", taskId: "t2" },
      ]),
    ),
    2,
  );

  const waiting = agents([
    { status: "working", taskId: "t1" },
    { status: "failed" },
  ]);
  assert.equal(mVe(waiting, new Set(["t1"])), "waiting");
  assert.equal(mVe(waiting, new Set()), "running");
  assert.equal(mVe(agents([{ status: "failed" }]), new Set()), "failed");
  assert.equal(mVe(agents([{ status: "finished" }]), new Set()), "idle");
});

test("PMn:选中文案(行数)与文件名兜底 @294777-294785", () => {
  assert.equal(
    PMn({ filePath: "/a/b/c.ts", startLine: 1, endLine: 3, selectedText: "x" }),
    "3 lines selected",
  );
  assert.equal(
    PMn({ filePath: "/a/b/c.ts", startLine: 2, endLine: 2, selectedText: "y" }),
    "1 line selected",
  );
  assert.equal(PMn({ filePath: "/a/b/c.ts", startLine: 1, endLine: 1 }), "c.ts");
  assert.equal(PMn({ filePath: "C:\\a\\b\\c.ts", startLine: 1, endLine: 1 }), "c.ts");
});

/* ══════════════════ 4. prompt cache 纯函数 ══════════════════ */

test("F$/AWe:窗口三态与时长格式 @186431-186468", () => {
  const t = 1_000_000;
  assert.deepEqual(F$({ anchorAt: t - 60000, ttl: "5m" }, t), {
    kind: "warm",
    ttl: "5m",
    msLeft: 240000,
    minutesLeft: 4,
  });
  assert.deepEqual(F$({ compactedAt: t - 5000 }, t), {
    kind: "cold",
    reason: "compacted",
    idleMs: 5000,
    recacheTokens: undefined,
  });
  const expired = F$({ anchorAt: t - 400000, ttl: "5m", recacheTokens: 1234 }, t);
  assert.equal(expired.kind, "cold");
  assert.equal((expired as { reason: string }).reason, "expired");
  assert.equal((expired as { idleMs: number }).idleMs, 400000);
  assert.equal(F$(undefined, t).kind, "unknown");
  assert.equal(AWe(400000), "6m");
  assert.equal(AWe(7200000), "2h 0m");
});

test("NWe/DWe:文案逐字 @186469-186486", () => {
  assert.equal(DWe({ kind: "warm", ttl: "5m", msLeft: 1, minutesLeft: 5 }), "5m");
  assert.equal(DWe({ kind: "unknown" }), undefined);
  assert.equal(
    NWe({ kind: "warm", ttl: "5m", msLeft: 1, minutesLeft: 5 }),
    "Prompt cache warm, about 5 min left.",
  );
  assert.equal(
    NWe({ kind: "cold", reason: "compacted", idleMs: 0, recacheTokens: undefined }),
    "Prompt cache does not cover the compacted conversation.",
  );
});

/* ══════════════════ 5. 模型名纯函数 ══════════════════ */

test("ev:models + unavailable_models 合并 @177871-177873", () => {
  const a: ModelEntry = { value: "a" };
  const b: ModelEntry = { value: "b" };
  assert.deepEqual(ev({ models: [a], unavailable_models: [b] }), [a, b]);
  assert.deepEqual(ev(undefined), []);
  assert.deepEqual(ev({}), []);
});

test("Xg/$Ve:value 与 resolvedModel 解析 @189902-189908、189888-189901", () => {
  const models: ModelEntry[] = [
    { value: "default" },
    { value: "a", resolvedModel: "claude-opus-4-1" },
  ];
  assert.equal(Xg(models, "a")?.value, "a");
  assert.equal(Xg(models, "claude-opus-4-1")?.value, "a");
  assert.equal(Xg(models, undefined)?.value, "default");
  assert.equal($Ve(models, "claude-opus-4-1"), "a");
  assert.equal($Ve(models, undefined), "default");
  assert.equal($Ve(models, "zzz"), "zzz");
});

test("UC/aj/VVe:展示名 @189851-189884", () => {
  assert.equal(UC("claude-opus-4-1", "Model"), "Opus 4.1");
  assert.equal(UC("claude-haiku-4-5[1m]", "Model"), "Haiku 4.5 (1M)");
  assert.equal(UC(undefined, "Model"), "Model");

  const entry: ModelEntry = {
    value: "claude-opus-4-1",
    resolvedModel: "claude-opus-4-1",
    displayName: "Opus 4.1",
  };
  assert.equal(aj(entry, undefined), "Opus 4.1");
  assert.equal(VVe(entry), false);

  const custom: ModelEntry = {
    value: "x",
    resolvedModel: "claude-opus-4-1",
    displayName: "My Opus",
  };
  assert.equal(VVe(custom), true);
});

/* ══════════════════ 6. HMt(重算闸门) ══════════════════ */

test("HMt:弹层内变更忽略;模型 pill/常规节点变更触发 @292809-292828", () => {
  const popup = document.createElement("div");
  popup.id = "model-selector-popup";
  document.body.appendChild(popup);
  const footer = document.createElement("div");
  document.body.appendChild(footer);
  const pill = document.createElement("span");
  pill.className = "modelPill_gGYT1w";

  const rec = (target: Node, added: Node[]): MutationRecord[] =>
    [
      {
        target,
        addedNodes: added,
        removedNodes: [],
        type: "childList",
      },
    ] as unknown as MutationRecord[];

  // 增删节点全为 pill/popup → 忽略(原版 n 判定,every → 不触发)
  assert.equal(HMt(rec(footer, [pill]), { pillClass: "modelPill_gGYT1w", popupId: "model-selector-popup" }), false);
  // 弹层内部变更 → 忽略
  assert.equal(HMt(rec(popup, [pill]), { pillClass: "modelPill_gGYT1w", popupId: "model-selector-popup" }), false);
  // 非 pill 节点 → 触发
  assert.equal(
    HMt(rec(footer, [document.createTextNode("x")]), {
      pillClass: "modelPill_gGYT1w",
      popupId: "model-selector-popup",
    }),
    true,
  );
  // characterData 变更(无增删节点)→ 非固定宽目标 → 触发
  assert.equal(HMt(rec(footer, []), { pillClass: "modelPill_gGYT1w", popupId: "model-selector-popup" }), true);
  popup.remove();
  footer.remove();
});

/* ══════════════════ 7. fPt 渲染 ══════════════════ */

test("fPt:footer 骨架类/data-fit-stage/命令菜单按钮/发送按钮逐字", () => {
  const html = render(makeProps());
  assert.match(html, /class="inputFooter_gGYT1w inputFooterV2_gGYT1w"/);
  assert.match(html, /data-fit-stage="0"/);
  assert.match(html, /title="Show command menu \(\/\)"/);
  assert.match(
    html,
    /class="sendButton_gGYT1w" data-permission-mode="default" aria-label="Send message"/,
  );
  // canSendMessage=true → 不禁用
  assert.doesNotMatch(html, /disabled=""/);
  // spacer/divider 结构
  assert.match(html, /class="spacer_gGYT1w"/);
  // 权限模式触发按钮(default → "Manual")
  assert.match(html, /Manual/);
  assert.match(
    html,
    /title="Claude will ask for approval before making each edit\. Click to change, or press Shift\+Tab to cycle\."/,
  );
  // 模型 pill 缺省文案
  assert.match(html, /class="modelPillLabel_gGYT1w">Model</);
  // 用量按钮:contextWindow=0 → UsageIndicator null
  assert.doesNotMatch(html, /context used/);
});

test("fPt:!busy && !canSendMessage → 发送按钮禁用;busy && !canSendMessage → Stop", () => {
  const disabled = render(makeProps({ canSendMessage: false }));
  assert.match(disabled, /disabled=""/);
  assert.match(disabled, /aria-label="Send message"/);

  const stopping = render(
    makeProps({
      canSendMessage: false,
      session: makeSession({ busy: { value: true } }),
    }),
  );
  assert.match(stopping, /aria-label="Stop"/);
  assert.doesNotMatch(stopping, /aria-label="Send message"/);
});

test("fPt:data-permission-mode 透传 mode @294760", () => {
  const html = render(makeProps({ mode: "plan" }));
  assert.match(html, /data-permission-mode="plan"/);
});

test("fPt:模型 pill 标签 + effort 标签(supportsEffort)@294589-294602", () => {
  const models: ModelEntry[] = [
    {
      value: "claude-opus-4-1",
      resolvedModel: "claude-opus-4-1",
      displayName: "Opus 4.1",
      supportsEffort: true,
      supportedEffortLevels: ["low", "high"],
    },
  ];
  const html = render(
    makeProps({
      session: makeSession({
        drawnClaudeConfig: { value: { models } },
        modelSelection: { value: "claude-opus-4-1" },
        effortLevel: { value: "high" },
      }),
    }),
  );
  assert.match(html, /class="modelPillLabel_gGYT1w">Opus 4\.1</);
  assert.match(html, /class="modelPillEffort_gGYT1w">High</);
});

// 有意添加(非原版)回归钉死:会话级覆盖被宿主 clearActiveSessionRouting 清掉后
// (set_session_provider_routing 存完覆盖即 restartSessionChannel → closeChannel),
// 药丸标签必须回落全局 active —— 与弹层 ✓ 判定(tPt 内 sessionOverride ?? active)同语义。
// 否则标签退回裸 modelId,用户选「home/qwen4…」看到的却是无供应商归属的同一串字符
// (真机 2026-12-06:表现为"切 home 的模型一直跳回系统的同名模型")。
test("fPt:会话覆盖为 null 时回落全局激活 → pill 标签保留供应商前缀", () => {
  const html = render(
    makeProps({
      session: makeSession({
        modelSelection: { value: "qwen4-35b-a3b-ud-q4_k_xl" },
        lastServedModel: { value: "qwen4-35b-a3b-ud-q4_k_xl" },
      }),
      modelSelector: {
        isOpen: false,
        onToggle() {},
        onClose() {},
        onModelSelected() {},
        providers: {
          view: {
            value: {
              providers: [
                {
                  providerId: "new-provider-2",
                  providerName: "home",
                  enabled: true,
                  executable: true,
                  effectiveConfig: { group: "standard-personal" },
                  models: [{ modelId: "qwen4-35b-a3b-ud-q4_k_xl", enabled: true, selectable: true }],
                },
              ],
            },
          },
          active: { value: { providerId: "new-provider-2", modelId: "qwen4-35b-a3b-ud-q4_k_xl" } },
          sessionOverride: { value: null },
          onPick() {},
        },
      },
    }),
  );
  assert.match(html, /class="modelPillLabel_gGYT1w">home\/qwen4-35b-a3b-ud-q4_k_xl</);
});

test("fPt:会话覆盖存在时优先于全局激活 → pill 标签用覆盖的供应商", () => {
  const html = render(
    makeProps({
      session: makeSession({
        modelSelection: { value: "agnes-2.5-flash" },
      }),
      modelSelector: {
        isOpen: false,
        onToggle() {},
        onClose() {},
        onModelSelected() {},
        providers: {
          view: {
            value: {
              providers: [
                {
                  providerId: "new-provider-2",
                  providerName: "home",
                  enabled: true,
                  executable: true,
                  effectiveConfig: { group: "standard-personal" },
                  models: [],
                },
                {
                  providerId: "new-provider",
                  providerName: "api",
                  enabled: true,
                  executable: true,
                  effectiveConfig: { group: "standard-personal" },
                  models: [{ modelId: "agnes-2.5-flash", enabled: true, selectable: true }],
                },
              ],
            },
          },
          active: { value: { providerId: "new-provider-2", modelId: "qwen4-35b-a3b-ud-q4_k_xl" } },
          sessionOverride: { value: { providerId: "new-provider", modelId: "agnes-2.5-flash", providerName: "api" } },
          onPick() {},
        },
      },
    }),
  );
  assert.match(html, /class="modelPillLabel_gGYT1w">api\/agnes-2\.5-flash</);
});

test("fPt:ultracode 激活 → pill 附加 · Ultracode @294598-294600", () => {
  const models: ModelEntry[] = [
    {
      value: "claude-opus-4-1",
      resolvedModel: "claude-opus-4-1",
      displayName: "Opus 4.1",
      supportsEffort: true,
    },
  ];
  const html = render(
    makeProps({
      session: makeSession({
        drawnClaudeConfig: { value: { models } },
        modelSelection: { value: "claude-opus-4-1" },
        effortLevel: { value: "high" },
        ultracodeActive: { value: true },
      }),
    }),
  );
  assert.match(html, /class="modelPillUltracode_gGYT1w">· Ultracode</);
});

test("fPt:agent map pill(onOpenAgentMap + agents)→ N agents 文案 @294616-294620", () => {
  const html = render(
    makeProps({
      onOpenAgentMap() {},
      session: makeSession({
        agentMapAgents: {
          value: new Map(
            ["a", "b"].map((k) => [k, { status: "working", taskId: k }]),
          ),
        },
      }),
    }),
  );
  assert.match(html, /class="modelPill_gGYT1w agentsPill_EGyesg"/);
  assert.match(html, /class="label_EGyesg">2 agents</);
  // 2 个 working、无等待权限者 → dot=running → title 走 running 分支
  assert.match(html, /data-agents-dot="running"/);
  assert.match(
    html,
    /aria-label="2 agents · Agents are working · Click to open the agent map"/,
  );
  assert.match(html, /class="statusDot_BIoFGQ statusDotRunning_BIoFGQ dot_EGyesg"/);
});

test("fPt:选区 chip → 行数文案 + 移除按钮 @294738-294739", () => {
  const html = render(
    makeProps({
      currentSelection: {
        filePath: "/a/b/c.ts",
        startLine: 1,
        endLine: 3,
        selectedText: "x",
      },
    }),
  );
  assert.match(html, /class="selectionChip_gGYT1w"/);
  assert.match(html, /3 lines selected/);
  assert.match(
    html,
    /title="Showing Claude your current file selection \(3 lines selected\)"/,
  );
  assert.match(html, /aria-label="Remove from message"/);
  assert.match(html, /class="iconButton_YKLzCw iconButton16_YKLzCw"/);
  // 有选区才渲染 divider
  assert.match(html, /class="divider_gGYT1w"/);
});

test("fPt:KMt——无任何回调 → null;有回调 → Add 菜单按钮 @292989-292991", () => {
  const empty = render(makeProps({ onAttachFile: undefined, onInsertAtMention: undefined }));
  assert.doesNotMatch(empty, /addButtonContainer_Lu5mZA/);
  const withHandlers = render(makeProps({}));
  assert.match(withHandlers, /class="addButtonContainer_Lu5mZA"/);
  assert.match(withHandlers, /title="Add"/);
});

/* ══════════════════ 8. dPt / ZTe / uPt / tPt 渲染 ══════════════════ */

const dPtRender = (props: Parameters<typeof dPt>[0]) =>
  renderToStaticMarkup(createElement(dPt, props));

test("dPt:六模式标签/描述逐字;触发按钮 title 拼接 @294072-294100", () => {
  const base = {
    availableModes: ["default", "acceptEdits", "plan"] as Parameters<
      typeof dPt
    >[0]["availableModes"],
    onSelect() {},
    effortLevel: undefined,
    supportedEffortLevels: undefined,
    onSetEffort: undefined,
    ultracodeAvailable: false,
    onSetUltracode: undefined,
    effortNotice: undefined,
    effortAuto: undefined,
  };
  const expect = (mode: string, label: string, description: string) => {
    const html = dPtRender({ ...base, mode: mode as "default", anchorRight: true });
    assert.match(html, new RegExp(`>${label}</span>`));
    assert.match(
      html,
      new RegExp(
        `title="${description.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\. Click to change, or press Shift\\+Tab to cycle\\."`,
      ),
    );
  };
  expect("default", "Manual", "Claude will ask for approval before making each edit");
  expect("acceptEdits", "Edit automatically", "Claude will edit your selected text or the whole file");
  expect("plan", "Plan", "Claude will explore the code and present a plan before editing");
  expect("dontAsk", "Don&#x27;t ask", "Claude will deny actions that need approval instead of asking");
  expect("auto", "Auto", "Claude will approve actions that pass a safety check and pause for anything risky");
  expect(
    "bypassPermissions",
    "Bypass permissions",
    "Claude will not ask for approval before running potentially dangerous commands",
  );
});

test("dPt:anchorRight → footerButtonPrimary 类;缺省不带 @294204-294208", () => {
  const html = dPtRender({
    mode: "default",
    availableModes: ["default"],
    onSelect() {},
    anchorRight: true,
  });
  assert.match(html, /class="footerButton_gGYT1w footerButtonPrimary_gGYT1w"/);
  const left = dPtRender({
    mode: "default",
    availableModes: ["default"],
    onSelect() {},
    anchorRight: false,
  });
  assert.match(left, /class="footerButton_gGYT1w "/);
  assert.doesNotMatch(left, /footerButtonPrimary_gGYT1w/);
});

test("ZTe:缺省 label → Model;effort/ultracode 追加;ownRow title @293489-293518", () => {
  const pill = (props: Parameters<typeof ZTe>[0]) =>
    renderToStaticMarkup(createElement(ZTe, props));
  const mk = (overrides: Partial<Parameters<typeof ZTe>[0]>) => ({
    label: undefined,
    isOpen: false,
    onToggle() {},
    buttonRef: { current: null },
    ...overrides,
  });
  assert.match(pill(mk({})), /aria-haspopup="listbox"/);
  assert.match(pill(mk({})), />Model</);
  assert.match(pill(mk({})), /title="Switch model"/);
  assert.match(
    pill(mk({ label: "Opus 4.1", effort: "High", ownRow: true, isOpen: true })),
    /title="Switch model \(Opus 4\.1\)"/,
  );
  assert.match(
    pill(mk({ label: "Opus 4.1", effort: "High", isOpen: false })),
    /class="modelPillEffort_gGYT1w">High</,
  );
  assert.match(
    pill(mk({ label: "Opus 4.1", ultracode: true, isOpen: false })),
    /· Ultracode/,
  );
  // 关闭态不指向弹层(aria-controls 仅展开时渲染)
  assert.doesNotMatch(pill(mk({ isOpen: false })), /aria-controls=/);
  // 展开态指向模型列表
  assert.match(
    pill(mk({ isOpen: true })),
    /aria-controls="model-selector-list"/,
  );
});

test("uPt:connected → 外链 pill;error → 状态条文案 @294380-294436", () => {
  const link = renderClient(
    createElement(uPt, {
      session: makeSession({
        remoteControlState: {
          value: { status: "connected", sessionUrl: "https://claude.ai/code/x" },
        },
      }),
    }),
  );
  assert.match(
    link,
    /class="pill_jamplw pillOn_jamplw pillLink_jamplw" href="https:\/\/claude\.ai\/code\/x"/,
  );
  assert.match(link, /aria-label="Remote Control"/);
  assert.match(link, />Remote Control</);

  const errored = renderClient(
    createElement(uPt, {
      session: makeSession({
        remoteControlState: { value: { status: "error", error: "boom" } },
      }),
    }),
  );
  assert.match(
    errored,
    /Remote Control error: boom · Run \/remote-control to dismiss/,
  );
  assert.match(errored, /class="pill_jamplw"/);

  const disconnected = renderClient(
    createElement(uPt, { session: makeSession() }),
  );
  assert.equal(disconnected, "");
});

test("tPt:isOpen=false → null(关闭早退 @293397 附近)", () => {
  const html = renderClient(
    createElement(tPt, {
      isOpen: false,
      onClose() {},
      currentModel: "default",
      onModelSelected() {},
      anchor: { current: null },
    }),
  );
  assert.equal(html, "");
});
