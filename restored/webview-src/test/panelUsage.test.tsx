import "./setup";
/**
 * panelUsage.test —— 侧栏 Account & usage 页脚（qFt @309619-309937）语义钉死。
 *
 * 覆盖（原版锚点 restored/webview/index.pretty.js）：
 *   1. YFn @309963-309971 门控四分支：meter 命中（w8 @191704 = authMethod!=="3p"，
 *      故 api-key 亦可见）/ UD 总量命中 / claudeai|claudeai-skip-login 且
 *      subscriptionType!==null / 3p 无数据 → false（GFn @309942 渲染 null）。
 *   2. active_session_totals_update @180214-180215 → UD（sessionTotals）信号。
 *   3. panel_usage_update @180211-180212 → BV @180211 → iPe @178160 合并语义
 *      （无 resetsAt 的新值保留旧 resetsAt；null 删键；全空 → null；无变化原引用）。
 *   4. collapsedPanelSections @200033 驱动 usage 区折叠：qFt tt=includes("usage")
 *      @309813 → GFn collapsed；折叠仅剩 header（QFn @309995），展开含
 *      `${Ir.container} ${la.accountUsageBody}` @309993。
 *   5. listCollapsedPanelSections @200572（Tue @180390 校验：非法名过滤+去重）
 *      与 setPanelSectionCollapsed @200590（ZPe @180403 乐观切换 + persist）。
 *   6. z9 @178182 / Lk @178195 鉴权身份观察器（undefined 不记录不触发）。
 *
 * 运行方式与 scripts/run-tests.mjs webview 测试门一致：esbuild 打包（jsx
 * automatic）后 node --test（已注册进门 entry 固定清单）。
 * act+createRoot 真挂载会开 MessageChannel 端口——独立复跑请加 --test-force-exit。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";


/* setup.ts 注入 window/document 但未把 DOM 构造器提到 globalThis；
 * SessionList(Tle) 函数体内引用裸 HTMLElement/Node/事件构造器，
 * 这里从 jsdom window 补齐（与 recovered-SessionList.test.ts 同惯例）。 */
const __domWindow = (globalThis as unknown as { window: Window }).window as unknown as Record<string, unknown>;
for (const __key of [
  "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLSpanElement",
  "HTMLButtonElement", "HTMLDivElement", "HTMLMarkElement",
  "Node", "Element", "Event", "CustomEvent",
  "KeyboardEvent", "MouseEvent", "FocusEvent", "WheelEvent", "DragEvent",
  "DataTransfer", "DataTransferItem", "DataTransferItemList", "Range", "Selection",
  "SVGElement", "Text",
]) {
  const existing = globalThis as unknown as Record<string, unknown>;
  if (existing[__key] === undefined && __domWindow[__key] !== undefined)
    existing[__key] = __domWindow[__key];
}
// jsdom 未实现 scrollIntoView（SessionList 锚定 effect @2680/@2689 直接调用）
{
  const htmlCtor = (globalThis as unknown as { HTMLElement?: { prototype: Record<string, unknown> } }).HTMLElement;
  if (htmlCtor && typeof htmlCtor.prototype.scrollIntoView === "undefined")
    htmlCtor.prototype.scrollIntoView = () => {};
}

/** React 18 act 需要显式声明测试环境（effect 真跑） */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { createStores, panelUsage, sessionTotals, clearPanelUsageSignals, authUsageIdentity, AuthUsageIdentityObserver } from "../store";
import type { Stores } from "../store";
import {
  AccountUsageSection,
  AccountUsageSectionBody,
  SessionListPanel,
  shouldShowAccountUsage,
  emailWithWordBreak,
} from "../components/SessionListPanel";
import { w8 } from "../components/recovered/tMt";

/* ── 模拟宿主：捕获出站请求并应答；push 走真实入站路径
 *    （PanelConnection.readMessages → onReverseRequest 注册的
 *     panel_usage_update / active_session_totals_update）。投递经 attach 后的
 *     本 harness connection（enqueueFromHost 与 window "from-extension" 监听
 *     喂同一队列）——曾用 window 广播派发，全进程所有存活 connection 都收到
 *     彼此的响应，非属主连接逐条打出 "No handler" 噪声淹没门禁失败窗
 *     （2026-11-19 修） ── */

interface CapturedRequest {
  type: "request";
  requestId: string;
  channelId?: string;
  request: Record<string, unknown>;
}

type RoutedConn = { enqueueFromHost(m: Record<string, unknown>): void };

function installMockHost(
  responders: Record<string, (request: Record<string, unknown>) => unknown> = {},
): {
  outbound: CapturedRequest[];
  push: (message: Record<string, unknown>) => void;
  attach: (conn: unknown) => void;
} {
  const outbound: CapturedRequest[] = [];
  const attached: RoutedConn[] = [];
  const deliver = (message: Record<string, unknown>): void => {
    if (attached.length > 0) for (const c of attached) c.enqueueFromHost(message);
    else
      window.dispatchEvent(
        new ((window as unknown as {
          MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
        }).MessageEvent)("message", { data: { type: "from-extension", message } }),
      );
  };
  (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
    postMessage: (msg: Record<string, unknown>) => {
      if ((msg as { type?: string }).type === "request") {
        outbound.push(msg as unknown as CapturedRequest);
        // 按 request.type 应答；无定制 responder 的请求回通用 {}（boot /
        // setPanelSectionCollapsed 持久化等待中）
        setTimeout(() => {
          const requestType = ((msg as { request?: Record<string, unknown> }).request?.type as string) ?? "";
          const respond = responders[requestType];
          const response = respond
            ? respond((msg as { request: Record<string, unknown> }).request)
            : // 宿主无 Mods 面板语义（pipeline.test answerEngineState 同法）：
              // engine_ui_state → available:false，否则 served 恒 undefined，
              // engineSurface awaitEngine 会武装 20s 空闲计时 → node --test 滞留
              requestType === "engine_ui_state"
              ? { available: false, word: "off" }
              : {};
          deliver({ type: "response", requestId: msg.requestId, response });
          if (requestType === "engine_ui_state" && msg.channelId !== undefined) {
            // 反向 engine_surface_state 推送 → connection 落 served=false（原 @3470192）
            deliver({
              type: "request",
              requestId: `engine-state-${msg.channelId}`,
              channelId: msg.channelId,
              request: { type: "engine_surface_state", available: false, word: "off" },
            });
          }
        }, 0);
      }
    },
  });
  const push = (message: Record<string, unknown>): void => {
    deliver(message);
  };
  const attach = (conn: unknown): void => {
    attached.push(conn as RoutedConn);
  };
  return { outbound, push, attach };
}

/** 微任务/宏任务双 tick：readMessages 的 for-await 消费入站队列 */
async function flushHost(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  });
}

type StoresUnderTest = Stores;

/** 建 store + 模拟宿主 + 释放 boot 引擎面（ENGINE_IDLE_TIMEOUT 20s 滞留防护，
 *  与 store-outputStyle.test.ts:101-120 同法） */
function makeStores(
  responders: Record<string, (request: Record<string, unknown>) => unknown> = {},
): { stores: StoresUnderTest; outbound: CapturedRequest[]; push: (message: Record<string, unknown>) => void } {
  clearPanelUsageSignals(); // 模块级 tv/UD 跨测试残留清空
  const { outbound, push, attach } = installMockHost(responders);
  const stores = createStores();
  attach(stores.connection); // 响应/推送定向进本 connection（消跨连接 No handler 噪声）
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | { engineSurface?: { dispose(): void } }
    | null;
  boot?.engineSurface?.dispose();
  return { stores, outbound, push };
}

/* ── 公共渲染道具 ── */
const noop = (): void => {};

/** DOM 容器（act 挂载用） */
function makeContainer(): HTMLElement {
  const el = document.createElement("div");
  document.body.appendChild(el);
  return el;
}

/* ════════════════ 1. YFn 门控（@309963-309971） ════════════════ */

describe("YFn 门控四分支（原 @309963-309971）", () => {
  test("w8 @191704：authMethod!=='3p' 即真（api-key 命中）", () => {
    assert.equal(w8({ authMethod: "api-key" }), true);
    assert.equal(w8({ authMethod: "claudeai" }), true);
    assert.equal(w8({ authMethod: "3p" }), false);
    assert.equal(w8(undefined), true);
  });

  test("分支① meter 命中 → 显示（3p 之外的任意 authMethod）", () => {
    assert.equal(shouldShowAccountUsage({ authMethod: "api-key" }, true, false), true);
  });

  test("分支② UD 总量命中 → 显示", () => {
    assert.equal(shouldShowAccountUsage(undefined, false, true), true);
    assert.equal(shouldShowAccountUsage({ authMethod: "3p" }, false, true), true);
  });

  test("分支③ claudeai/claudeai-skip-login 且 subscriptionType!==null → 显示", () => {
    assert.equal(shouldShowAccountUsage({ authMethod: "claudeai", subscriptionType: "pro" }, false, false), true);
    assert.equal(shouldShowAccountUsage({ authMethod: "claudeai-skip-login", subscriptionType: "max" }, false, false), true);
  });

  test("分支④ 3p 无 meter 无 UD → false（GFn 渲染 null）；claudeai 无订阅 → false", () => {
    assert.equal(shouldShowAccountUsage({ authMethod: "3p", subscriptionType: "pro" }, false, false), false);
    assert.equal(shouldShowAccountUsage({ authMethod: "claudeai", subscriptionType: null as unknown as string }, false, false), false);
    assert.equal(shouldShowAccountUsage({ authMethod: "claudeai-skip-login", subscriptionType: null as unknown as string }, false, false), false);
  });
});

/* ════════════════ 2. active_session_totals_update → UD（@180214-180215） ════════════════ */

describe("active_session_totals_update → sessionTotals（原 UD）", () => {
  test("宿主推送 request.session 直写 UD 信号", async () => {
    const { stores, push } = makeStores();
    const totals = {
      total_cost_usd: 0.25,
      total_api_duration_ms: 1500,
      total_duration_ms: 9000,
      total_lines_added: 10,
      total_lines_removed: 2,
      model_usage: {},
    };
    push({
      type: "request",
      channelId: "",
      requestId: "totals-1",
      request: { type: "active_session_totals_update", session: totals },
    });
    await flushHost();
    assert.equal(sessionTotals.value, totals as never);
    // 后续 null 推送（未计量鉴权回退，cliBridgeManager.onSessionTotals(sessionId,null)）→ UD 置 null
    push({
      type: "request",
      channelId: "",
      requestId: "totals-2",
      request: { type: "active_session_totals_update", session: null },
    });
    await flushHost();
    assert.equal(sessionTotals.value, null);
    void stores;
  });
});

/* ════════════════ 3. panel_usage_update → BV/iPe 合并语义（@180211/@178160） ════════════════ */

describe("panel_usage_update → panelUsage（原 tv）iPe 合并", () => {
  test("首推设键；缺 resetsAt 的新值保留旧 resetsAt；null 删键；全空 → null", async () => {
    const { push } = makeStores();
    // (a) 设 five_hour
    push({
      type: "request",
      channelId: "",
      requestId: "pu-1",
      request: { type: "panel_usage_update", unifiedWindows: { five_hour: { utilization: 0.5, resetsAt: 4102444800 } } },
    });
    await flushHost();
    assert.deepEqual(panelUsage.value, { five_hour: { utilization: 0.5, resetsAt: 4102444800 } });
    const before = panelUsage.value;
    // (b) 新值缺 resetsAt 而旧值有 → 整条跳过保留旧值（原 @178171
    //     `r.resetsAt === void 0 && n[o]?.resetsAt !== void 0` → continue），
    //     且无键变化 → iPe 返回原引用（BV 不写信号）
    push({
      type: "request",
      channelId: "",
      requestId: "pu-2",
      request: { type: "panel_usage_update", unifiedWindows: { five_hour: { utilization: 0.6 } } },
    });
    await flushHost();
    assert.equal(panelUsage.value, before as never, "缺 resetsAt 新值整条跳过 → 原引用");
    // (b2) 带 resetsAt 的新值 → 覆盖（utilization/resetsAt 同步更新）
    push({
      type: "request",
      channelId: "",
      requestId: "pu-2b",
      request: { type: "panel_usage_update", unifiedWindows: { five_hour: { utilization: 0.6, resetsAt: 4102444800 } } },
    });
    await flushHost();
    assert.deepEqual(panelUsage.value, { five_hour: { utilization: 0.6, resetsAt: 4102444800 } });
    // (c) null → 删已有键；仅剩键集为空 → null（原 @178174-178176）
    push({
      type: "request",
      channelId: "",
      requestId: "pu-3",
      request: { type: "panel_usage_update", unifiedWindows: { five_hour: null } },
    });
    await flushHost();
    assert.equal(panelUsage.value, null);
  });

  test("无变化返回原引用（原 @178177 if (!i) return e）；七日/overage 三键均可进", async () => {
    const { push } = makeStores();
    push({
      type: "request",
      channelId: "",
      requestId: "pu-4",
      request: {
        type: "panel_usage_update",
        unifiedWindows: {
          five_hour: { utilization: 0.1, resetsAt: 4102444800 },
          seven_day: { utilization: 0.2, resetsAt: 4102444801 },
          seven_day_overage_included: { utilization: 0.3, resetsAt: 4102444802 },
        },
      },
    });
    await flushHost();
    const merged = panelUsage.value;
    assert.deepEqual(merged, {
      five_hour: { utilization: 0.1, resetsAt: 4102444800 },
      seven_day: { utilization: 0.2, resetsAt: 4102444801 },
      seven_day_overage_included: { utilization: 0.3, resetsAt: 4102444802 },
    });
    // 空载荷 → 无键变化 → 原引用（BV @180211 `t !== tv.value` 不写信号）
    push({
      type: "request",
      channelId: "",
      requestId: "pu-5",
      request: { type: "panel_usage_update", unifiedWindows: {} },
    });
    await flushHost();
    assert.equal(panelUsage.value, merged);
  });
});

/* ════════════════ 4. collapsedPanelSections 驱动 usage 区折叠（qFt @309812-309835） ════════════════ */

describe("collapsedPanelSections 驱动 usage 区折叠", () => {
  test("GFn：3p 且无数据 → null；api-key + tv 有值 → 完整区块（View details → openAccountUsage）", async () => {
    const { push } = makeStores();
    const html3p = renderToStaticMarkup(
      createElement(AccountUsageSection, {
        collapsed: false,
        authStatus: { authMethod: "3p" },
        resetTimeDisplay: undefined,
        onToggle: noop,
        onViewUsage: noop,
      }),
    );
    assert.equal(html3p, "");
    // api-key + panel_usage_update 推送 → meter 命中（分支①）
    push({
      type: "request",
      channelId: "",
      requestId: "pu-gfn",
      request: { type: "panel_usage_update", unifiedWindows: { five_hour: { utilization: 0.42, resetsAt: 4102444800 } } },
    });
    await flushHost();
    const html = renderToStaticMarkup(
      createElement(AccountUsageSection, {
        collapsed: false,
        authStatus: { authMethod: "api-key" },
        resetTimeDisplay: undefined,
        onToggle: noop,
        onViewUsage: noop,
      }),
    );
    assert.ok(html.includes("Account &amp; usage"), "sectionLabel 字面量");
    assert.ok(html.includes("View details"), "sectionLink 字面量");
    assert.ok(html.includes("container_JuUW3A"), "Ir.container（原 costPanel）");
    assert.ok(html.includes("accountUsageBody_djirOA"), "la.accountUsageBody");
    assert.ok(html.includes("Session (5hr)"), "jFn 五小时行标签");
  });

  test("GFn 折叠态仅剩 header（QFn @309995 !e 短路展开体）", () => {
    clearPanelUsageSignals();
    panelUsage.value = { five_hour: { utilization: 0.42, resetsAt: 4102444800 } };
    const html = renderToStaticMarkup(
      createElement(AccountUsageSection, {
        collapsed: true,
        authStatus: { authMethod: "claudeai", email: "user@example.com", subscriptionType: "pro" },
        resetTimeDisplay: undefined,
        onToggle: noop,
        onViewUsage: noop,
      }),
    );
    assert.ok(html.includes("Account &amp; usage"));
    assert.ok(html.includes("View details"));
    assert.ok(!html.includes("accountUsageBody_djirOA"), "折叠不渲染展开体");
    assert.ok(!html.includes("Email"), "折叠不渲染 Account 段");
    assert.ok(html.includes("Expand account &amp; usage"), "折叠态 title");
  });

  test("XFn @309972：email @ 处插 <wbr>", () => {
    assert.equal(emailWithWordBreak("plain"), "plain");
    const html = renderToStaticMarkup(
      createElement(AccountUsageSectionBody, {
        collapsed: false,
        email: "user@example.com",
        meter: null,
        onToggle: noop,
        onViewUsage: noop,
      }),
    );
    assert.ok(html.includes("user@<wbr/>example.com"), "@ 断点插入");
    assert.ok(html.includes("Account"), "Account 段标题");
    assert.ok(html.includes("accountRows_djirOA"), "la.accountRows");
    assert.ok(!html.includes(">Usage</h4>"), "meter=null 时 Usage 段不渲染（h4 标题级断言）");
    assert.ok(html.includes("Collapse account &amp; usage"), "展开态 title");
  });

  test("端到端：store 分区信号 → SessionListPanel 渲染（真挂载 act）", async () => {
    // 宿主 settings 镜像：get/update_collapsed_panel_sections 有状态应答
    // （真实宿主 cliBridgeManager.ts:5043-5049 持久化往返；挂载 effect 的
    // listCollapsedPanelSections @309644 回读宿主态——无状态 {} 应答会把
    // 乐观折叠清空，那不是还原缺陷而是 mock 语义错）
    const persisted: string[] = [];
    const { stores, push, outbound } = makeStores({
      get_collapsed_panel_sections: () => ({ sections: [...persisted] }),
      update_collapsed_panel_sections: (request) => {
        const t = request.toggle as { section: string; collapsed: boolean };
        if (t.collapsed) {
          if (!persisted.includes(t.section)) persisted.push(t.section);
        } else {
          const i = persisted.indexOf(t.section);
          if (i >= 0) persisted.splice(i, 1);
        }
        return {};
      },
    });
    (stores.sessions.authStatus as { value: unknown }).value = { authMethod: "api-key" };
    push({
      type: "request",
      channelId: "",
      requestId: "pu-e2e",
      request: { type: "panel_usage_update", unifiedWindows: { five_hour: { utilization: 0.42, resetsAt: 4102444800 } } },
    });
    await flushHost();
    // 折叠 usage（乐观切换 + update_collapsed_panel_sections 持久化出站）
    await act(async () => {
      await stores.sessions.setPanelSectionCollapsed("usage", true);
    });
    assert.deepEqual(stores.sessions.collapsedPanelSections.value, ["usage"]);
    assert.deepEqual(persisted, ["usage"]);
    const persist = outbound.find((m) => m.request.type === "update_collapsed_panel_sections");
    assert.ok(persist, "persist 请求出站");
    assert.deepEqual(persist.request.toggle, { section: "usage", collapsed: true });

    const container = makeContainer();
    const root = createRoot(container);
    try {
      let html = "";
      await act(async () => {
        root.render(createElement(SessionListPanel, { sessions: stores.sessions, context: stores.context }));
      });
      html = container.innerHTML;
      assert.ok(html.includes("Account &amp; usage"));
      assert.ok(!html.includes("accountUsageBody_djirOA"), "usage 折叠 → 无展开体");
      assert.ok(html.includes("Session manager"), "Session manager 区仍在");
      // 展开 usage
      await act(async () => {
        await stores.sessions.setPanelSectionCollapsed("usage", false);
      });
      await act(async () => {});
      html = container.innerHTML;
      assert.ok(html.includes("accountUsageBody_djirOA"), "usage 展开 → 展开体回来");
      assert.ok(html.includes("Session (5hr)"), "meter 条随展开渲染");
      // View details 点击 → openAccountUsage（原 mt @309819-309821 →
      // connection.open_account_usage @200635）；title=TTe="Account & Usage"
      const details = container.querySelector('button[title="Account & Usage"]') as HTMLButtonElement | null;
      assert.ok(details, "View details 按钮在树中（title=TTe）");
      const outboundBefore = outbound.filter((m) => m.request.type === "open_account_usage").length;
      await act(async () => {
        details!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      });
      await flushHost();
      assert.equal(
        outbound.filter((m) => m.request.type === "open_account_usage").length,
        outboundBefore + 1,
        "View details onClick → open_account_usage 出站",
      );
      // 区块 toggle 点击（DOM 首个 sectionToggle = usage 区）→ setPanelSectionCollapsed
      // → persisted 翻转（原 onToggle: () => je("usage", !tt) @309832-309834）
      const usageToggle = container.querySelector('button[class*="sectionToggle"]') as HTMLButtonElement | null;
      assert.ok(usageToggle, "usage 区 toggle 按钮在树中（usage 区先于 Session manager 渲染）");
      await act(async () => {
        usageToggle!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      });
      await flushHost();
      // 此前已展开（usageCollapsed=false）→ 点击 toggle 折叠（!tt=true）
      assert.deepEqual(persisted, ["usage"], "toggle 点击 → usage 折叠 → 宿主 persisted 记录");
      assert.ok(!container.innerHTML.includes("accountUsageBody_djirOA"), "toggle 点击后折叠");
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});

/* ════════════════ 5. listCollapsedPanelSections / setPanelSectionCollapsed（@200572/@200590） ════════════════ */

describe("listCollapsedPanelSections / setPanelSectionCollapsed 语义", () => {
  test("Tue @180390 校验：非法名过滤 + 去重 + 非数组 → []", async () => {
    const { stores } = makeStores({
      get_collapsed_panel_sections: () => ({ sections: ["usage", "sessions", "bogus", "usage"] }),
    });
    await act(async () => {
      await stores.sessions.listCollapsedPanelSections();
    });
    assert.deepEqual(stores.sessions.collapsedPanelSections.value, ["usage", "sessions"]);
    // 非数组 sections → []
    const stores2 = makeStores({
      get_collapsed_panel_sections: () => ({ sections: "garbage" }),
    });
    await act(async () => {
      await stores2.stores.sessions.listCollapsedPanelSections();
    });
    assert.deepEqual(stores2.stores.sessions.collapsedPanelSections.value, []);
  });

  test("ZPe @180403：折叠追加（重复折叠保引用）/ 展开剔除", async () => {
    // 桩建模折叠持久化(此前 get 回 {} = 宿主说空,settle 后 setter 重拉把乐观值合法覆盖成
    // [],表现为负载相关的偶发假红——settle 沉降两拍使其 3/3 稳定复现后定性)。
    const persisted: { sections: string[] } = { sections: [] };
    const { stores } = makeStores({
      update_collapsed_panel_sections: (request) => {
        const toggle = (request as { toggle?: { section: string; collapsed: boolean } }).toggle;
        if (toggle) {
          persisted.sections = toggle.collapsed
            ? persisted.sections.includes(toggle.section)
              ? persisted.sections
              : [...persisted.sections, toggle.section]
            : persisted.sections.filter((section) => section !== toggle.section);
        }
        return {};
      },
      get_collapsed_panel_sections: () => ({ sections: [...persisted.sections] }),
    });
    // 确定性硬化:桩应答走 setTimeout(0) 宏任务,断言前沉降两拍(回包定时器+解析微任务),
    // 消除引导期列表读/桩回包与断言窗口的竞态。
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    await act(async () => {
      await stores.sessions.setPanelSectionCollapsed("usage", true);
    });
    await settle();
    assert.deepEqual(stores.sessions.collapsedPanelSections.value, ["usage"]);
    const sameRef = stores.sessions.collapsedPanelSections.value;
    await act(async () => {
      await stores.sessions.setPanelSectionCollapsed("usage", true);
    });
    await settle();
    assert.equal(stores.sessions.collapsedPanelSections.value, sameRef as never, "已折叠 → 原引用");
    await act(async () => {
      await stores.sessions.setPanelSectionCollapsed("sessions", true);
    });
    await settle();
    assert.deepEqual(stores.sessions.collapsedPanelSections.value, ["usage", "sessions"]);
    await act(async () => {
      await stores.sessions.setPanelSectionCollapsed("usage", false);
    });
    await settle();
    assert.deepEqual(stores.sessions.collapsedPanelSections.value, ["sessions"]);
  });
});

/* ════════════════ 6. z9/Lk 鉴权身份（@178182/@178195） ════════════════ */

describe("z9/Lk 鉴权用量身份", () => {
  test("z9 @178182：undefined 透传 / null → null / 3p → '3p' / 否则 email ?? undefined", () => {
    assert.equal(authUsageIdentity(undefined), undefined);
    assert.equal(authUsageIdentity(null), null);
    assert.equal(authUsageIdentity({ authMethod: "3p" }), "3p");
    assert.equal(authUsageIdentity({ authMethod: "claudeai", email: "a@b.c" }), "a@b.c");
    assert.equal(authUsageIdentity({ authMethod: "claudeai" }), undefined);
  });

  test("Lk @178195：undefined 不记录不触发；首个定义值不触发；变化触发", () => {
    const obs = new AuthUsageIdentityObserver();
    assert.equal(obs.observe(undefined), false); // undefined：不触发、last 不变
    assert.equal(obs.observe("a@b.c"), false); // 首值：last 原为 undefined → 不触发
    assert.equal(obs.observe("a@b.c"), false);
    assert.equal(obs.observe("d@e.f"), true); // 变化
    assert.equal(obs.observe(null), true); // → null（登出）也是变化
    assert.equal(obs.observe(null), false);
    assert.equal(obs.observe(undefined), false); // undefined 不触发
    assert.equal(obs.observe("x"), false); // last=null（undefined 不覆盖）→ kWt(null,"x")=false，last 更新为 "x"
    assert.equal(obs.observe("y"), true);
  });

  test("FV @178175：clearPanelUsageSignals 清空 tv/UD", () => {
    panelUsage.value = { five_hour: { utilization: 0.1 } };
    sessionTotals.value = {
      total_cost_usd: 0,
      total_api_duration_ms: 0,
      total_duration_ms: 0,
      total_lines_added: 0,
      total_lines_removed: 0,
      model_usage: {},
    };
    clearPanelUsageSignals();
    assert.equal(panelUsage.value, null);
    assert.equal(sessionTotals.value, null);
  });
});
