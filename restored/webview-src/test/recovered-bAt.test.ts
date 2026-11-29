/**
 * recovered-bAt.test —— bAt @280423-280505（engineSurface 真值时的 Spinner 插件树变体）。
 *
 * 覆盖：
 *   1. MTn @280398 五态推导表（partial tool_use/thinking/redacted_thinking/text、
 *      非 partial tool_use 有无结果、尾条非 assistant、空数组）。
 *   2. NTn @280391：缺省 "…" 后缀追加、TTn 省略号正则（全角/半角）不双写、
 *      非缺省后缀恒追加、与 f 全等 → void 0、word 非字符串 → void 0、Gy 200 列截断。
 *   3. rowStanding("Spinner","main")==="held" 且引擎未应答 → PLe label=""（空文本 span）；
 *      "free" → label undefined → PLe 自绘（非空 span）。差分断言。
 *   4. 树已绘制（非 engine 节点）→ xA(data-engine-site="Spinner") + visuallyHidden
 *      "Claude is working"，PLe 容器被替换（w=true → own=null、C 作兄弟）。
 *   5. 树含 engine 节点 → w=false → PLe 进 xA own 槽（container_hc5dvw 仍在），
 *      且 NTn 标签生效（response.props ≠ f）。
 *
 * SSR 安全：bAt 链路（useSignals/useState/useRef/useMemo/useEffect/useEngineSite）
 * 无 useSyncExternalStore —— renderToStaticMarkup 直接可用，无 getServerSnapshot 缺口。
 * 第 4/5 条需 effect 驱动的异步引擎应答 → 用 jsdom + createRoot + 宏任务冲刷
 * （引擎 render 为 Promise，SSR 初态恒为 EMPTY_RENDER_STATE，SSR 测不到已绘制分支）。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";

import { bAt, MTn, NTn } from "../components/recovered/bAt";
import type { ChatMessage } from "../components/MessageRow";

/* ── 测试用具 ──────────────────────────────────────────────────────── */

/** 构造 ChatMessage 内容块（MTn 读取面：content.type/isPartial/toolResult.value） */
function block(
  type: string,
  opts: { isPartial?: boolean; toolResultValue?: unknown } = {},
): ChatMessage["content"][number] {
  return {
    key: "k",
    isPartial: opts.isPartial,
    toolResult: { value: opts.toolResultValue },
    progress: { value: [] },
    questionReplay: { value: undefined },
    content: { type } as { type: string; [k: string]: unknown },
  };
}

function assistant(...blocks: ChatMessage["content"]): ChatMessage {
  return { type: "assistant", content: blocks };
}

interface FakeStoreOptions {
  rowStanding?: "free" | "held" | "released";
}

/** 引擎站点 store 桩（bAt/使用面：available/mayAsk/rowStanding/epochFor/render/...） */
function makeStore(opts: FakeStoreOptions = {}): Record<string, unknown> {
  return {
    available: { value: true },
    lastMeasuredViewport: { columns: 80, rows: 24 },
    mayAsk: () => true,
    rowStanding: () => opts.rowStanding ?? "free",
    epochFor: () => "epoch-1",
    // 默认不应答 → useEngineSite 初态保持 EMPTY_RENDER_STATE（tree=null/props=undefined）
    render: async () => undefined,
    isUnhooked: () => false,
    noteShown: () => {},
    press: () => {},
    input: async () => true,
    select: () => {},
  };
}

function renderBAt(store: Record<string, unknown>, messages: ChatMessage[] = []): string {
  return renderToStaticMarkup(
    createElement(bAt, {
      store: store as never,
      messages: { value: messages },
      permissionMode: undefined,
      status: undefined,
      startupHooksRunning: 0,
      userPromptSubmitHooksRunning: false,
      spinnerVerbsConfig: undefined,
      // reduce-motion：SSR/静态渲染无动画循环，输出确定
      prefersReducedMotionSetting: true,
      onOpenUrl: () => {},
    } as never),
  );
}

/* ── 1. MTn 五态推导表 ─────────────────────────────────────────────── */

test("MTn：空数组 / 尾条非 assistant / 非 partial 文本 → requesting", () => {
  assert.equal(MTn([]), "requesting");
  assert.equal(MTn([{ type: "user", content: [block("text")] }]), "requesting");
  assert.equal(MTn([assistant(block("text"))]), "requesting");
});

test("MTn：partial → responding / tool-input / thinking / redacted_thinking", () => {
  assert.equal(MTn([assistant(block("text", { isPartial: true }))]), "responding");
  assert.equal(MTn([assistant(block("tool_use", { isPartial: true }))]), "tool-input");
  assert.equal(MTn([assistant(block("thinking", { isPartial: true }))]), "thinking");
  assert.equal(MTn([assistant(block("redacted_thinking", { isPartial: true }))]), "thinking");
});

test("MTn：非 partial tool_use 按有无结果分 tool-use / requesting", () => {
  assert.equal(
    MTn([assistant(block("tool_use", { toolResultValue: undefined }))]),
    "tool-use",
  );
  assert.equal(
    MTn([assistant(block("tool_use", { toolResultValue: "done" }))]),
    "requesting",
  );
});

test("MTn：只看尾条 assistant 的尾块（前条不影响）", () => {
  assert.equal(
    MTn([
      assistant(block("text", { isPartial: true })),
      assistant(block("text")),
    ]),
    "requesting",
  );
  assert.equal(
    MTn([
      assistant(block("text")),
      { type: "user", content: [block("text")] },
    ]),
    "requesting",
  );
});

/* ── 2. NTn 后缀 / 省略号 / 截断 ───────────────────────────────────── */

test("NTn：缺省 \"…\" 后缀追加（message 优先于 word）", () => {
  assert.equal(
    NTn({ word: "Thinking", message: null, suffix: "…" }, { word: "其它" }),
    "Thinking…",
  );
  assert.equal(
    NTn({ word: "w", message: "Compacting", suffix: "…" }, { word: "x" }),
    "Compacting…",
  );
});

test("NTn：TTn 省略号正则（全角 … 与半角 ...）已结尾则不双写", () => {
  assert.equal(
    NTn({ word: "w", message: "Working…", suffix: "…" }, { word: "x" }),
    "Working…",
  );
  assert.equal(
    NTn({ word: "w", message: "Working...", suffix: "…" }, { word: "x" }),
    "Working...",
  );
});

test("NTn：非缺省后缀恒追加（即便已以省略号结尾）", () => {
  assert.equal(NTn({ word: "w", message: "abc…", suffix: "!" }, { word: "x" }), "abc…!");
});

test("NTn：与 f 全等（word/message/suffix）→ void 0", () => {
  const f = { word: "w", message: null, suffix: "…" };
  assert.equal(NTn(f, f), undefined);
});

test("NTn：word 非字符串 → void 0", () => {
  assert.equal(NTn({ message: null, suffix: "…" }, { word: "x" }), undefined);
});

test("NTn：Gy 列宽截断 RTn=200（300 列输入 → 199 列 + …）", () => {
  const out = NTn({ word: "w", message: "x".repeat(300), suffix: "…" }, { word: "x" });
  assert.ok(out !== undefined);
  assert.equal(out.length, 200);
  assert.ok(out.endsWith("…"));
  assert.ok(out.startsWith("x".repeat(50)));
});

/* ── 3. held → 空标签（SSR）───────────────────────────────────────── */

test("bAt：rowStanding(\"Spinner\",\"main\")===\"held\" 且引擎未应答 → PLe label=\"\"", () => {
  const html = renderBAt(makeStore({ rowStanding: "held" }));
  assert.ok(html.includes("container_hc5dvw"), "未绘制 → PLe 路径");
  assert.ok(html.includes('text_hc5dvw"></span>'), "label=\"\" → 空文本 span");
});

test("bAt：rowStanding=\"free\" 且引擎未应答 → label undefined → PLe 自绘非空", () => {
  const html = renderBAt(makeStore({ rowStanding: "free" }));
  assert.ok(html.includes("container_hc5dvw"));
  assert.ok(!html.includes('text_hc5dvw"></span>'), "free → label undefined → 自绘文本");
});

test("bAt：站点未挂（engineSurface 缺位语义）→ 根 div display:contents 渲染", () => {
  // available=false → u=false → f=ATn={} → 仍走 PLe 路径（引擎未接管）
  const store = makeStore({ rowStanding: "held" });
  (store as { available: { value: boolean } }).available = { value: false };
  const html = renderBAt(store, []);
  assert.ok(html.includes("container_hc5dvw"));
});

/* ── 4/5. 已绘制分支（jsdom + createRoot：effect 驱动的异步应答）──── */

async function mountBAt(store: Record<string, unknown>): Promise<string> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(
    createElement(bAt, {
      store: store as never,
      messages: { value: [] },
      permissionMode: undefined,
      status: undefined,
      startupHooksRunning: 0,
      userPromptSubmitHooksRunning: false,
      spinnerVerbsConfig: undefined,
      prefersReducedMotionSetting: true,
      onOpenUrl: () => {},
    } as never),
  );
  // 冲刷：mount effect → store.render（已 resolve 的 Promise）→ setState → 重渲
  await new Promise((r) => setTimeout(r, 80));
  const html = container.innerHTML;
  root.unmount();
  container.remove();
  return html;
}

test("bAt：树已绘制（非 engine 节点）→ xA + visuallyHidden，PLe 容器被替换", async () => {
  const store = makeStore();
  (store as { render: unknown }).render = async () => ({
    hooked: true,
    tree: { type: "Text", props: {}, children: ["engine-drawn spinner"] },
    props: { word: "Forging", message: null, suffix: "…", mode: "requesting" },
    drawnBy: ["engine"],
  });
  const html = await mountBAt(store);
  assert.ok(html.includes('data-engine-site="Spinner"'), "已绘制 → xA 渲染");
  assert.ok(html.includes("engine-drawn spinner"), "引擎树内容落地");
  assert.ok(html.includes("Claude is working"), "w=true → visuallyHidden 兜底文案");
  assert.ok(!html.includes("container_hc5dvw"), "PLe 容器被引擎树替换");
});

test("bAt：树含 engine 节点 → w=false → PLe 进 xA own 槽，NTn 标签生效", async () => {
  const store = makeStore();
  (store as { render: unknown }).render = async () => ({
    hooked: true,
    tree: {
      type: "Box",
      props: {},
      children: [
        { type: "Text", props: {}, children: ["visible"] },
        { type: "engine", ref: 1 },
      ],
    },
    props: { word: "Forging", message: null, suffix: "…", mode: "requesting" },
    drawnBy: ["engine"],
  });
  const html = await mountBAt(store);
  assert.ok(html.includes('data-engine-site="Spinner"'), "已绘制 → xA 渲染");
  assert.ok(html.includes("container_hc5dvw"), "w=false → PLe 进 own 槽");
  assert.ok(html.includes("Forging…"), "NTn(y,f) 标签生效（response.props ≠ f）");
});
