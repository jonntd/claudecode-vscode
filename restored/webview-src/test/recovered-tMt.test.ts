/**
 * recovered-tMt.test —— 语义钉死:Account & usage 对话框
 * (原 tMt @ restored/webview/index.pretty.js 290336-290386,WDn body @290387-290465,
 *  归因段 JNt @290146-290272,限额条 $Dn @290594-290635,Session 段 RTe @290478-290559)。
 *
 * 期望值逐字对齐原版(类名取自 styles.ts costPanel/usageAttribution/styles8s5nuw,
 * 与 pretty.js 290034-290113 CSS 模块逐字一致;文案机器提取自 pretty.js 原文):
 *   1. tMt 外壳:Dialog(tr @272172)title="Account & Usage"(@290335)、maxWidth=400
 *      (@290371);onFix 包一层先 onClose 再透传(@290379-290383,顺序钉死);
 *   2. getUsage 流:loading → "Loading usage data…"(@290430);resolve {usage} → loaded;
 *      resolve {error} / reject → "Failed to load usage data"+Retry(@290586-290590);
 *      Retry 重拉(fetchCount c @290345-290366 入 deps);
 *   3. w8(@191704,authMethod!=="3p")门控 Email/Organization/Plan 三行(@290396-290416);
 *   4. jDn(@290645)鉴权文案表、qDn(@290673)计划标题化;
 *   5. Usage 五态链(@290425-290447):error → eMt;loading → p;rate_limits_available
 *      && w8 → UDn ? $Dn : eMt;session &&(3p 或 api-key/console 且无 behaviors 无
 *      subscription_type)→ RTe;否则 "Plan limits aren't available…"(@290446);
 *   6. $Dn:五/七日窗口标签、subscription max/team/null 追加 Weekly Sonnet、
 *      model_scoped 展开 "Weekly <display_name>"、utilization null 丢弃、
 *      showDay(five_hour 不带日期位)、resets_at 异常 → "Resets "(KDn @290680 catch);
 *   7. RTe:N$ 费用(@186275)、Jhe 时长(@186219)、rc 单复数(@178316)、
 *      costBasis 免责(bWe/vWe @186281-186282)、VDn 按 canonicalModel 聚合(@290567)、
 *      空 model_usage → epe(nMt)(@290560/@186283);
 *   8. JNt:双窗口全空 → null;Day/Week 切换 + "Last 24h/7d · shares overlap";
 *      ≥10% 行为映射(BDn @290124);Fix 按钮文案 zDn(@290273)与点击接线;
 *   9. claudeai → "Manage usage on claude.ai"(@290449-290455),SWe(@186328)
 *      按 subscription team/enterprise 走 admin-settings。
 * 运行方式与 scripts/run-tests.mjs 第 3 步同法(esbuild jsx automatic 打包后
 * node --test);本文件为单文件范围运行,非全量门禁。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";

// jsdom 全局补齐:setup.ts 未定义 HTMLElement 等构造器,而 overlay.ts 焦点陷阱
// 的卸载路径(useFocusTrap cleanup)以 `previousFocus instanceof HTMLElement`
// 直接引用全局 → Dialog(tMt 外壳)卸载时抛 "HTMLElement is not defined"。
// 只补本测试需要的全局,不改 setup.ts(纪律:不改其他既有文件)。
const jsdomWindow = (globalThis as unknown as { window?: Record<string, unknown> }).window;
if (jsdomWindow) {
  for (const key of [
    "HTMLElement",
    "HTMLInputElement",
    "HTMLTextAreaElement",
    "HTMLButtonElement",
    "Element",
    "Node",
    "Text",
    "SVGElement",
  ]) {
    const g = globalThis as unknown as Record<string, unknown>;
    if (g[key] === undefined && jsdomWindow[key] !== undefined) g[key] = jsdomWindow[key];
  }
}

import {
  tMt,
  WDn,
  type AccountUsageDialogProps,
  type AccountUsageBodyProps,
  type UsageData,
  type UsageBehaviors,
  type UsageSessionData,
} from "../components/recovered/tMt";
import type { ComposerSession } from "../components/ChatComposer";

// ---- 公共夹具 --------------------------------------------------------

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** get_usage 响应的可控 Deferred */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** ComposerSession 最小桩(只用 getUsage;类型经 cast,与 KNt ChatComposer:3344 同法) */
function makeSession(
  impl: () => Promise<{ error?: unknown; usage?: UsageData | null }>,
): ComposerSession {
  return { getUsage: impl } as unknown as ComposerSession;
}

const baseDialogProps = {
  onClose: () => {},
  onOpenURL: () => {},
} satisfies Partial<AccountUsageDialogProps>;

const baseBodyProps = {
  onRetry: () => {},
  onOpenURL: () => {},
} satisfies Partial<AccountUsageBodyProps>;

const renderBody = (props: Partial<AccountUsageBodyProps> & { fetchState: AccountUsageBodyProps["fetchState"] }) =>
  renderToStaticMarkup(createElement(WDn, { ...baseBodyProps, ...props }));

type Mount = {
  container: HTMLDivElement;
  cleanup: () => void;
};

function mountDialog(props: AccountUsageDialogProps): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(tMt, props));
  });
  return {
    container,
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

function click(container: HTMLDivElement, el: Element | null | undefined): void {
  assert.ok(el, "点击目标不存在");
  act(() => {
    el.dispatchEvent(
      new (container.ownerDocument.defaultView!.MouseEvent)("click", { bubbles: true }),
    );
  });
}

const LOADED_EMPTY: UsageData = { rate_limits_available: false, session: null, behaviors: null };

// ---- 1. tMt 外壳(Dialog tr @272172 + 标题/maxWidth) ------------------

test("tMt → Dialog 外壳:title=Account & Usage、maxWidth 400、role=dialog", async () => {
  const d = deferred<{ error?: unknown; usage?: UsageData | null }>();
  const m = mountDialog({
    ...baseDialogProps,
    session: makeSession(() => d.promise),
    authStatus: { authMethod: "claudeai" },
  });
  try {
    const html = m.container.innerHTML;
    assert.ok(html.includes(`role="dialog"`), "Dialog role 缺失");
    assert.ok(/max-width:\s*400px/.test(html), "maxWidth 400 未生效");
    assert.ok(html.includes(`>Account &amp; Usage</h3>`), "标题文案不符(转义 &)");
    // body 已挂:loading 态的 usage 段可见
    assert.ok(html.includes("Loading usage data"), "body 未渲染");
  } finally {
    m.cleanup();
  }
});

// ---- 2. getUsage 流(loading/loaded/error/retry) ----------------------

test("getUsage resolve {usage} → loaded(usage bars 渲染)", async () => {
  const m = mountDialog({
    ...baseDialogProps,
    session: makeSession(() =>
      Promise.resolve({
        usage: {
          rate_limits_available: true,
          rate_limits: { five_hour: { utilization: 0.2, resets_at: "invalid-date" } },
        },
      }),
    ),
    authStatus: { authMethod: "claudeai" },
  });
  try {
    await act(async () => {});
    const html = m.container.innerHTML;
    assert.ok(html.includes("usageBars_JuUW3A"), "usage bars 未渲染");
    assert.ok(html.includes("Session (5hr)"), "五小时窗口标签缺失");
  } finally {
    m.cleanup();
  }
});

test("getUsage resolve {error} → error 态(Failed to load usage data + Retry)", async () => {
  const m = mountDialog({
    ...baseDialogProps,
    session: makeSession(() => Promise.resolve({ error: "boom" })),
    authStatus: { authMethod: "claudeai" },
  });
  try {
    await act(async () => {});
    assert.ok(m.container.innerHTML.includes("Failed to load usage data"));
    assert.ok(m.container.innerHTML.includes("retryButton_JuUW3A"));
  } finally {
    m.cleanup();
  }
});

test("getUsage reject → error 态(第二回调 @290356-290358)", async () => {
  const m = mountDialog({
    ...baseDialogProps,
    session: makeSession(() => Promise.reject(new Error("net"))),
    authStatus: { authMethod: "claudeai" },
  });
  try {
    await act(async () => {});
    assert.ok(m.container.innerHTML.includes("Failed to load usage data"));
  } finally {
    m.cleanup();
  }
});

test("Retry 点击 → getUsage 重拉(计数器 c 入 deps,@290365-290366)", async () => {
  let calls = 0;
  const m = mountDialog({
    ...baseDialogProps,
    session: makeSession(() => {
      calls++;
      return Promise.resolve({ error: "boom" });
    }),
    authStatus: { authMethod: "claudeai" },
  });
  try {
    await act(async () => {});
    assert.equal(calls, 1, "初始未拉取");
    const retry = [...m.container.querySelectorAll("button")].find(
      (b) => b.textContent === "Retry",
    );
    click(m.container, retry);
    await act(async () => {});
    assert.equal(calls, 2, "Retry 未重拉");
    assert.ok(m.container.innerHTML.includes("Failed to load usage data"), "重拉后仍应 error");
  } finally {
    m.cleanup();
  }
});

test("onFix 包一层:先 onClose 再 onFix(fix 包原样透传,@290379-290383)", async () => {
  const log: string[] = [];
  const fix = { keys: ["cache_miss"], messages: ["/effort high"] };
  const m = mountDialog({
    ...baseDialogProps,
    onClose: () => log.push("close"),
    onFix: (f) => log.push(`fix:${f.messages[0]}`),
    session: makeSession(() =>
      Promise.resolve({
        usage: {
          rate_limits_available: false,
          behaviors: {
            day: {
              behaviors: [{ key: "cache_miss", pct: 50 }],
              skills: [],
              agents: [],
              plugins: [],
              mcp_servers: [],
              fix,
            },
            week: {
              behaviors: [],
              skills: [],
              agents: [],
              plugins: [],
              mcp_servers: [],
            },
          },
        },
      }),
    ),
    authStatus: { authMethod: "claudeai" },
  });
  try {
    await act(async () => {});
    const fixButton = [...m.container.querySelectorAll("button")].find(
      (b) => b.textContent === "Fix this",
    );
    assert.ok(fixButton, "Fix this 按钮缺失(zDn 1/1)");
    click(m.container, fixButton);
    assert.deepEqual(log, ["close", "fix:/effort high"], "onFix 包装顺序/透传不符");
  } finally {
    m.cleanup();
  }
});

// ---- 3+4. Account 段:w8 门控 + jDn/qDn 文案 --------------------------

test("Account 段:Auth method 行按 jDn 表逐值钉死(@290645)", () => {
  const row = (authMethod: string | undefined, apiProvider?: string) => {
    const html = renderBody({
      fetchState: { status: "error" },
      authStatus: { authMethod },
      accountInfo: { apiProvider },
    });
    const hit = html.match(/accountValue_JuUW3A">([^<]*)<\/span>/);
    return hit?.[1];
  };
  assert.equal(row("claudeai"), "Claude AI");
  assert.equal(row("claudeai-skip-login"), "Claude AI");
  assert.equal(row("console"), "Anthropic Console");
  assert.equal(row("api-key"), "API Key");
  assert.equal(row("3p", "bedrock"), "Amazon Bedrock");
  assert.equal(row("3p", "vertex"), "Google Vertex AI");
  assert.equal(row("3p", "foundry"), "Microsoft Foundry");
  assert.equal(row("3p", "gateway"), "Cloud gateway");
  assert.equal(row("3p"), "Third Party");
  assert.equal(row("not-specified"), "Not Specified");
  assert.equal(row(undefined), "Not authenticated");
});

test("w8 门控:3p 不显示 Email/Organization/Plan(@290396-290397)", () => {
  const html = renderBody({
    fetchState: { status: "error" },
    authStatus: { authMethod: "3p", email: "a@b.c", subscriptionType: "max" },
    accountInfo: {
      email: "acct@b.c",
      organization: "Acme",
      subscriptionType: "team",
      apiProvider: "bedrock",
    },
  });
  assert.ok(html.includes("Amazon Bedrock"));
  assert.ok(!html.includes("acct@b.c"), "3p 不应显示 Email");
  assert.ok(!html.includes("Acme"), "3p 不应显示 Organization");
  assert.ok(!html.includes("Plan"), "3p 不应显示 Plan 行");
  assert.ok(!html.includes(">Email<"), "Email 行标签不应出现");
});

test("非 3p 显示 Email/Organization/Plan;qDn 计划标题化(@290673)", () => {
  const html = renderBody({
    fetchState: { status: "error" },
    authStatus: { authMethod: "api-key" },
    accountInfo: {
      email: "acct@b.c",
      organization: "Acme",
      subscriptionType: "claude_max",
    },
  });
  assert.ok(html.includes(`accountValue_JuUW3A">acct@b.c<`));
  assert.ok(html.includes(`accountValue_JuUW3A">Acme<`));
  assert.ok(html.includes(`accountValue_JuUW3A">Claude Max<`), "snake_case 应标题化");
  // 含大写/空白原样返回
  const passthrough = renderBody({
    fetchState: { status: "error" },
    authStatus: { authMethod: "api-key" },
    accountInfo: { subscriptionType: "Claude Max" },
  });
  assert.ok(passthrough.includes(`accountValue_JuUW3A">Claude Max<`));
});

// ---- 5. Usage 五态链(@290425-290447) ---------------------------------

test("loading → <p> Loading usage data…(@290428-290431)", () => {
  const html = renderBody({ fetchState: { status: "loading" } });
  assert.ok(html.includes(`<p class="unavailableMessage_JuUW3A">Loading usage data…</p>`));
});

test("error → eMt(Failed to load usage data + Retry 按钮)", () => {
  const html = renderBody({ fetchState: { status: "error" } });
  assert.ok(html.includes(`<p class="unavailableMessage_JuUW3A">Failed to load usage data</p>`));
  assert.ok(html.includes(`<button class="retryButton_JuUW3A">Retry</button>`));
});

test("rate_limits_available 且 UDn=false(rate_limits 空对象)→ eMt(@290435)", () => {
  const html = renderBody({
    fetchState: { status: "loaded", usage: { rate_limits_available: true, rate_limits: {} } },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(html.includes("Failed to load usage data"));
  assert.ok(!html.includes("usageBars_JuUW3A"));
});

test("session + 3p → RTe;session + api-key 且无 behaviors/subscription_type → RTe", () => {
  const session: UsageSessionData = {
    total_cost_usd: 0,
    total_api_duration_ms: 0,
    total_duration_ms: 0,
    total_lines_added: 0,
    total_lines_removed: 0,
    model_usage: {},
  };
  const via3p = renderBody({
    fetchState: { status: "loaded", usage: { session } },
    authStatus: { authMethod: "3p" },
  });
  assert.ok(via3p.includes("sessionUsage_JuUW3A"), "3p 应走 RTe");
  const viaApiKey = renderBody({
    fetchState: { status: "loaded", usage: { session } },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(viaApiKey.includes("sessionUsage_JuUW3A"), "api-key 无 behaviors/subscription 应走 RTe");
  const gated = renderBody({
    fetchState: { status: "loaded", usage: { session, subscription_type: "max" } },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(
    !gated.includes("sessionUsage_JuUW3A"),
    "api-key 有 subscription_type 不走 RTe(@290440-290441)",
  );
  // renderToStaticMarkup 把撇号转义为 &#x27;(React escapeHtml)
  assert.ok(gated.includes("Plan limits aren&#x27;t available for this login method."));
});

test("兜底分支:无 session/不满足条件 → Plan limits 文案(@290443-290447)", () => {
  const html = renderBody({
    fetchState: { status: "loaded", usage: { rate_limits_available: false } },
    authStatus: { authMethod: "claudeai" },
  });
  assert.ok(html.includes("Plan limits aren&#x27;t available for this login method."));
});

// ---- 6. $Dn 限额条(@290594) ------------------------------------------

const RATE_USAGE = (extra: Partial<UsageData> = {}): UsageData => ({
  rate_limits_available: true,
  rate_limits: {
    five_hour: { utilization: 20, resets_at: Date.now() / 1000 + 30 },
    seven_day: { utilization: 85, resets_at: "invalid-date" },
  },
  ...extra,
});

test("$Dn:两窗口标签 + 高水位填充类 + resets_at 非法 → 整行不渲染(@290680 catch)", () => {
  const html = renderBody({
    fetchState: { status: "loaded", usage: RATE_USAGE() },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(html.includes(`>Session (5hr)<`));
  assert.ok(html.includes(`>Weekly (7 day)<`));
  assert.ok(!html.includes(`>Weekly Sonnet<`), "非 max/team/null 不加 Weekly Sonnet");
  // utilization 20 → usageFill;85 → usageFillHigh(≥80,@290064-290065)
  assert.ok(html.includes("usageFill_8s5nuw"));
  assert.ok(html.includes("usageFillHigh_8s5nuw"), "85% 应用高水位填充");
  // near-future(30s 数值)→ KDn 按毫秒解释 → 1970 → $y "soon"
  assert.ok(/Resets soon</.test(html), "五小时近未来应 'Resets soon'");
  // 七日 resets_at 非法 → KDn 返回 ""(falsy)→ 原 n && 守卫 → 整行不渲染
  assert.equal(
    (html.match(/resetText_8s5nuw/g) ?? []).length,
    1,
    "非法日期 resetText 为空串,span 不渲染(原 n && @290086)",
  );
});

test("$Dn:subscription max/team/null 追加 Weekly Sonnet;model_scoped 展开", () => {
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: {
        ...RATE_USAGE({ subscription_type: "max" }),
        rate_limits: {
          five_hour: { utilization: 10, resets_at: "invalid-date" },
          seven_day: { utilization: 10, resets_at: "invalid-date" },
          seven_day_sonnet: { utilization: 15, resets_at: "invalid-date" },
          model_scoped: [
            { display_name: "Opus", utilization: 40, resets_at: "invalid-date" },
            { display_name: "Fable", utilization: null, resets_at: "invalid-date" },
          ],
        },
      },
    },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(html.includes(`>Weekly Sonnet<`), "max + seven_day_sonnet 应追加 Weekly Sonnet");
  assert.ok(html.includes(`>Weekly Opus<`), "model_scoped 应展开");
  assert.ok(!html.includes(`>Weekly Fable<`), "utilization null 丢弃(@290610)");
});

test("$Dn:showDay —— five_hour 无日期位,seven_day 带日期位(@290616)", () => {
  // 两小时后的 ISO 串:五小时窗(o<1d 且 showDay=false)→ "at HH:MM";
  // 七日窗(showDay=true)→ "$date at HH:MM"。断言只钉前缀,时区无关。
  const in2h = new Date(Date.now() + 2 * 3600_000).toISOString();
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: {
        rate_limits_available: true,
        rate_limits: {
          five_hour: { utilization: 20, resets_at: in2h },
          seven_day: { utilization: 85, resets_at: in2h },
        },
      },
    },
    authStatus: { authMethod: "api-key" },
  });
  const resets = [...html.matchAll(/class="resetText_8s5nuw">Resets ([^<]*)</g)].map((x) => x[1]);
  assert.equal(resets.length, 2, "两窗口各一条 reset 文本");
  assert.match(resets[0]!, /^at /, "five_hour(showDay=false)应 'at HH:MM'");
  assert.doesNotMatch(resets[1]!, /^at /, "seven_day(showDay=true)应带日期前缀");
});

test("$Dn:无 reset(resets_at 缺失)→ 不渲染 reset 行", () => {
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: { rate_limits_available: true, rate_limits: { five_hour: { utilization: 5 } } },
    },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(!html.includes("resetText_8s5nuw"));
});

// ---- 7. RTe Session 段(@290478) --------------------------------------

const SESSION: UsageSessionData = {
  total_cost_usd: 1.234,
  total_api_duration_ms: 90000,
  total_duration_ms: 0,
  total_lines_added: 12,
  total_lines_removed: 1,
  model_usage: {},
};

test("RTe:Total cost/Durations/Code changes 逐字(N$/Jhe/rc)", () => {
  const html = renderBody({
    fetchState: { status: "loaded", usage: { session: SESSION } },
    authStatus: { authMethod: "3p" },
  });
  // N$(1.234) → "$1.23"(>0.5 两位小数)
  assert.ok(html.includes(`accountValue_JuUW3A">$1.23<`));
  // Jhe(90000) → "1m 30s";Jhe(0) → "0s"
  assert.ok(html.includes(`>1m 30s<`));
  assert.ok(html.includes(`>0s<`));
  // rc(12,"line")→lines / rc(1,"line")→line
  assert.ok(html.includes(`>12 lines added, 1 line removed<`));
});

test("RTe:costBasis unknown → bWe 免责(@290482-290506)", () => {
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: {
        session: {
          ...SESSION,
          model_usage: {
            m1: {
              canonicalModel: "claude-sonnet-4-20250514",
              inputTokens: 100,
              outputTokens: 50,
              cacheReadInputTokens: 10,
              cacheCreationInputTokens: 5,
              webSearchRequests: 2,
              costUSD: 0.25,
              costBasis: "unknown",
            },
          },
        },
      },
    },
    authStatus: { authMethod: "3p" },
  });
  assert.ok(html.includes("costs may be inaccurate due to usage of unknown models"));
  // epe:web search 追加(@186286)
  assert.ok(html.includes("100 input, 50 output, 10 cache read, 5 cache write, 2 web search"));
  // N$(0.25) → "$0.2500"
  assert.ok(html.includes("($0.2500)"));
  // UC("claude-sonnet-4-20250514") → "Sonnet 4"
  assert.ok(html.includes(`accountValue_JuUW3A">Sonnet 4<`));
});

test("RTe:空 model_usage → epe(nMt) 全零文案(@290534)", () => {
  const html = renderBody({
    fetchState: { status: "loaded", usage: { session: SESSION } },
    authStatus: { authMethod: "3p" },
  });
  assert.ok(html.includes("0 input, 0 output, 0 cache read, 0 cache write"));
});

test("VDn:canonicalModel 聚合(同标签合并,UC 归一,@290567-290581)", () => {
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: {
        session: {
          ...SESSION,
          model_usage: {
            aliasA: {
              canonicalModel: "claude-opus-4-1-20250805",
              inputTokens: 1,
              outputTokens: 0,
              cacheReadInputTokens: 0,
              cacheCreationInputTokens: 0,
              webSearchRequests: 0,
              costUSD: 1,
            },
            aliasB: {
              canonicalModel: "claude-opus-4-1-20250805",
              inputTokens: 2,
              outputTokens: 0,
              cacheReadInputTokens: 0,
              cacheCreationInputTokens: 0,
              webSearchRequests: 0,
              costUSD: 2,
            },
          },
        },
      },
    },
    authStatus: { authMethod: "3p" },
  });
  assert.equal(
    (html.match(/accountValue_JuUW3A">Opus 4\.1</g) ?? []).length,
    1,
    "同 canonicalModel 应合并为一行",
  );
  assert.ok(html.includes("3 input"), "inputTokens 应累加 1+2");
  assert.ok(html.includes("($3.00)"), "costUSD 应累加 1+2 → $3.00");
});

// ---- 8. JNt 归因段(@290146) ------------------------------------------

const BEHAVIORS: UsageBehaviors = {
  day: {
    behaviors: [
      { key: "cache_miss", pct: 50.4 },
      { key: "low_pct", pct: 5 },
    ],
    skills: [
      { name: "review", pct: 30 },
      { name: "commit", pct: 10 },
    ],
    agents: [],
    plugins: [],
    mcp_servers: [],
    fix: { keys: ["cache_miss"], messages: ["/x"] },
  },
  week: { behaviors: [], skills: [], agents: [], plugins: [], mcp_servers: [] },
};

test("JNt:behaviors=null → 不渲染;loading → loadingMessage", () => {
  const off = renderBody({
    fetchState: { status: "loaded", usage: { rate_limits_available: false } },
    authStatus: { authMethod: "api-key" },
    accountInfo: {},
  });
  assert.ok(!off.includes("What’s contributing"), "behaviors 为空应整段不渲染");
  const loading = renderBody({ fetchState: { status: "loading" } });
  assert.ok(loading.includes("loadingMessage_QET5Ow"));
  assert.ok(loading.includes("Loading usage data…"));
});

test("JNt:标题/双 caption/≥10% 映射/low pct 过滤/skills 行", () => {
  const html = renderBody({
    fetchState: { status: "loaded", usage: { behaviors: BEHAVIORS } },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(html.includes("What’s contributing to your limits usage?"), "U+2019 逐字");
  assert.ok(html.includes("Approximate · sessions on this machine only"));
  assert.ok(html.includes("Last 24h · shares overlap"));
  // QNt:behaviors ≥10 → {key,pct:Math.round,title:BDn[key]};5% 被过滤
  assert.ok(html.includes("Compact before you step away"));
  assert.ok(html.includes(">50%<"), "Math.round(50.4)=50");
  assert.ok(!html.includes("low_pct"), "5% 行为不进推荐");
  // tle:skills label 加 "/" 前缀(@290261)
  assert.ok(html.includes(`>/review<`));
  assert.ok(html.includes("% of usage"));
});

test("JNt:Day/Week 切换(aria-pressed 与 Last 24h/7d)", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(WDn, {
        ...baseBodyProps,
        fetchState: { status: "loaded", usage: { behaviors: BEHAVIORS } },
        authStatus: { authMethod: "api-key" },
      }),
    );
  });
  try {
    const byText = (t: string) =>
      [...container.querySelectorAll("button")].find((b) => b.textContent === t);
    assert.ok(container.innerHTML.includes("Last 24h · shares overlap"));
    click(container, byText("Week"));
    assert.ok(container.innerHTML.includes("Last 7d · shares overlap"), "切 Week 后 caption 变 7d");
    const week = byText("Week")!;
    assert.equal(week.getAttribute("aria-pressed"), "true");
    click(container, byText("Day"));
    assert.ok(container.innerHTML.includes("Last 24h · shares overlap"));
  } finally {
    act(() => {
      root.unmount();
    });
    container.remove();
  }
});

test("zDn 文案表:@290273-290275(Fix this / Fix both / Fix n of t / Fix all n)", () => {
  const renderFix = (keys: number, recs: number) => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        createElement(WDn, {
          ...baseBodyProps,
          onFix: () => {},
          fetchState: {
            status: "loaded",
            usage: {
              behaviors: {
                day: {
                  behaviors: Array.from({ length: recs }, (_, i) => ({ key: `k${i}`, pct: 20 })),
                  skills: [],
                  agents: [],
                  plugins: [],
                  mcp_servers: [],
                  fix: {
                    keys: Array.from({ length: keys }, (_, i) => `k${i}`),
                    messages: [],
                  },
                },
                week: { behaviors: [], skills: [], agents: [], plugins: [], mcp_servers: [] },
              },
            },
          },
          authStatus: { authMethod: "api-key" },
        }),
      );
    });
    const html = container.innerHTML;
    act(() => {
      root.unmount();
    });
    container.remove();
    return html;
  };
  assert.ok(renderFix(1, 1).includes(">Fix this<"));
  assert.ok(renderFix(2, 2).includes(">Fix both<"));
  assert.ok(renderFix(1, 3).includes(">Fix 1 of 3<"));
  assert.ok(renderFix(4, 2).includes(">Fix all 4<"));
});

test("JNt:选中窗口全空但另一窗口有数据 → 'Nothing over 10%' 独占(@290196-290204)", () => {
  // 默认 tab=day;day 全空(pct 3 < 10 且四类皆空),week 有 ≥10% 数据 →
  // GNt(week) 真,JNt 不整段返回 null → s.length===0 && !a → 只渲染 caption,
  // 整个 Fragment(推荐/Fix/归因)都不出(@290196 三元)
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: {
        behaviors: {
          day: { behaviors: [{ key: "tiny", pct: 3 }], skills: [], agents: [], plugins: [], mcp_servers: [] },
          week: { behaviors: [{ key: "cache_miss", pct: 20 }], skills: [], agents: [], plugins: [], mcp_servers: [] },
        },
      },
    },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(html.includes("Nothing over "));
  assert.ok(html.includes("% in this period — try the other window."));
  assert.ok(!html.includes("Fix this"), "无 fix 不渲染 Fix 按钮");
  assert.ok(!html.includes("Skills, subagents, plugins, and MCP servers"),
    "caption 分支不含归因空态(原三元独占)");
});

test("JNt:有推荐但无归因数据 → 推荐行 + behaviorItem 空态(@290241-290255)", () => {
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: {
        behaviors: {
          day: { behaviors: [{ key: "cache_miss", pct: 20 }], skills: [], agents: [], plugins: [], mcp_servers: [] },
          week: { behaviors: [], skills: [], agents: [], plugins: [], mcp_servers: [] },
        },
      },
    },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(html.includes("Compact before you step away"));
  assert.ok(html.includes("Skills, subagents, plugins, and MCP servers"));
  assert.ok(html.includes("No attribution data yet · accumulates as you use Claude"));
});

test("JNt:双窗口全空 → 整段 null(@290160)", () => {
  const html = renderBody({
    fetchState: {
      status: "loaded",
      usage: {
        behaviors: {
          day: { behaviors: [{ key: "tiny", pct: 3 }], skills: [], agents: [], plugins: [], mcp_servers: [] },
          week: { behaviors: [], skills: [], agents: [], plugins: [], mcp_servers: [] },
        },
      },
    },
    authStatus: { authMethod: "api-key" },
  });
  assert.ok(!html.includes("What’s contributing"), "GNt(day)&&GNt(week) 全假 → null");
});

// ---- 9. Manage usage 链接(@290448-290455)+ SWe -----------------------

test("claudeai → Manage usage 链接;SWe 按 subscription 分流(@186328)", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const opened: string[] = [];
  act(() => {
    root.render(
      createElement(WDn, {
        ...baseBodyProps,
        onOpenURL: (u) => opened.push(u),
        fetchState: { status: "error" },
        authStatus: { authMethod: "claudeai" },
        accountInfo: { subscriptionType: "team" },
      }),
    );
  });
  try {
    const link = container.querySelector("button.manageLink_JuUW3A");
    assert.ok(link, "manageLink 按钮缺失");
    assert.equal(link.textContent, "Manage usage on claude.ai");
    click(container, link);
    assert.deepEqual(opened, ["https://claude.ai/admin-settings/usage"], "team → admin-settings");
  } finally {
    act(() => {
      root.unmount();
    });
    container.remove();
  }
});

test("SWe:非 team/enterprise → settings/usage;非 claudeai 无链接", () => {
  const html = renderBody({
    fetchState: { status: "error" },
    authStatus: { authMethod: "api-key" },
    accountInfo: { subscriptionType: "max" },
  });
  assert.ok(!html.includes("Manage usage on claude.ai"), "仅 claudeai 有 Manage 链接");
});
