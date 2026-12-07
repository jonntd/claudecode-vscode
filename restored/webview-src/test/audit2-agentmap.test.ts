/**
 * audit2-agentmap.test —— 审计批次② Agent map 视图面钉死测试。
 *
 * 钉死点(全部先红后绿:先在未修代码上跑红,修复后同命令跑绿):
 *   ①  lv @186496-186498 —— 行归属 id 反序:sdkParentToolUseId ?? parentToolUseId
 *      (原体 lv 单行函数;还原版 SubagentTranscript.tsx rowId 与 AgentMapDialog
 *      rowToolUseId 两处转写均写反成 parentToolUseId 优先,同款锚点一起修)。
 *      观察:SubagentTranscript 实时行 eae 过滤——sdk 优先才能把行归给真实
 *      toolUseId 的子代理。
 *   ②-1 QLn @278843-278858 + tAt @278867-278869 + FLe(经 aj/Xg,原体 @189866/
 *      @189902)—— 主代理行 rowMeta = [FLe(e), tAt(e)] 两段;还原版丢 model 段。
 *   ②-2 eTn @278893-278896 —— 主代理卡 meta 三段 [Working/Idle, FLe(e), tAt(e)]。
 *   ②-3 AW @277767-277789 / zb @277792-277797 / eAt @278817-278819 / YLn
 *      @278820-278822 —— working 子代理行耗时列秒级 tick(还原版静态一次算)。
 *   ②-4a NRt @277888-277900 —— Output 分节头是 button(chevron + aria-expanded),
 *      点击折叠/展开;还原版是静态 div 恒展开。
 *   ②-4b NRt @277902-277915 —— 空态三文案:"Output is not available."(读取失败)/
 *      "No output yet."(空+运行中)/"No output."(空+已结束);还原版全缺。
 *   ②-4c NRt @277918-277925 —— 截断注 "Showing the end of {Zhe(totalBytes)} of
 *      output."(@186141-186148);还原版只把标题改成 "Output (truncated)"。
 *   ②-4d RLn @277828-277843(+jy/BKt @191735-191739、Lt/KWt @178733-178742)——
 *      输出文本预处理:ANSI 剥除、\r 取尾、截断时切掉首行 + 剥 ^U+FFFD;还原版缺失。
 *   ②-4e NRt @277921-277923 —— pre onScroll 粘底阈值 <4px(上滚 ≥4px 停止粘底);
 *      还原版 stickRef 恒 true。
 *   ②-4f KRt @278760 —— showOutput = context.host === "vscode";还原版硬编码恒 true。
 *   ③-1 XRt @278668 + Y$ @189159-189172(+Q$ @189256-189263、$pe @189247)——
 *      TranscriptDialog 的 agents 经 Y$(useMemo [agentMapAgents.value, messages.value])
 *      把无父链 agent 按消息行 sdkParentToolUseId 重挂父链;还原版直传 raw。
 *   ③-2 XRt @278677-278688 + qRt @278693-278695 —— engineSurface 分支把外层
 *      wA 合并后的行(引擎改写描述)经 qRt 建 Map 传给 Agent map;还原版传 raw。
 *
 * 契约:参照 audit2-permission.test 的组件挂载范式(createRoot+act 直挂 +
 * jsdom 全局垫片),SSR 断言走 renderToStaticMarkup(同 agentMap.test)。
 * 无出站信封,无需 MessageEvent 回注。
 *
 * 单文件跑法(restored/ 仓库根):
 *   npx esbuild --bundle webview-src/test/audit2-agentmap.test.ts \
 *     --platform=node --format=cjs --jsx=automatic --external:jsdom \
 *     --outfile=audit2-agentmap.test.cjs
 *   node --test --test-force-exit audit2-agentmap.test.cjs   # 复验后删除临时 bundle
 */

import "./setup";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import { AgentMapDialog } from "../components/AgentMapDialog";
import { SubagentTranscript } from "../components/SubagentTranscript";
import { TranscriptDialog } from "../components/TranscriptDialog";
import { todoTree as ki } from "../styles";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* 环境垫片(同 audit2-permission 约定):组件体内引用裸 HTMLElement/MouseEvent 等,
 * 事件构造器无条件取 jsdom 版(Node 全局与 jsdom 不同 realm)。 */
const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = testGlobals.window as unknown as Record<string, unknown>;
for (const key of ["HTMLElement", "Element", "Node", "MouseEvent", "Event"]) {
  if (domWindow[key] !== undefined) testGlobals[key] = domWindow[key];
}

/* ── 挂载工具 ── */

type Mounted = { container: HTMLDivElement; rerender: (node: ReactNode) => void; unmount: () => void };
const mounted: Mounted[] = [];

afterEach(() => {
  for (const m of mounted.splice(0)) m.unmount();
});

function mount(node: ReactNode): Mounted {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const rerender = (next: ReactNode) => {
    act(() => {
      root.render(next);
    });
  };
  rerender(node);
  const m: Mounted = {
    container,
    rerender,
    unmount() {
      try {
        act(() => {
          root.unmount();
        });
      } catch {
        /* 卸载期容错 */
      }
      container.remove();
    },
  };
  mounted.push(m);
  return m;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** act 内条件等待(替代固定 sleep:秒级 tick/1s 轮询链在门禁满载下有 >100ms
 *  级调度延迟,固定窗口会竞态假红;每轮 act 冲刷状态更新,超时抛错变红) */
async function waitFor(check: () => boolean, timeoutMs = 3500, label = "condition"): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    let ok = false;
    let probeError: unknown = undefined;
    try {
      ok = check();
    } catch (error) {
      probeError = error;
    }
    if (ok) return;
    if (Date.now() > deadline) {
      throw new Error(`waitFor 超时(${timeoutMs}ms): ${label}${probeError === undefined ? "" : `;探测异常:${String(probeError)}`}`);
    }
    await act(async () => {
      await sleep(50);
    });
  }
}

/** jsdom Event 构造器（Node 全局 Event 与 jsdom 不同 realm，混用 dispatchEvent 会抛
 *  "not of type 'Event'"；domWindow 类型是 Record<string, unknown>，此处收窄） */
const JEvent = domWindow.Event as unknown as new (type: string, init?: { bubbles?: boolean }) => Event;

function click(target: Element): void {
  act(() => {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

/* ── 会话/agent 桩 ── */

interface SessionOverrides {
  [k: string]: unknown;
}

function sessionStub(overrides: SessionOverrides = {}): Record<string, unknown> {
  return {
    messages: { value: [] },
    agentMapAgents: { value: new Map() },
    permissionRequests: { value: [] },
    backgroundTasks: { value: new Map() },
    backgroundTaskOutcomes: { value: new Map() },
    subagentTasks: { value: new Map() },
    usageData: { value: { totalTokens: 1234 } },
    summary: { value: "Fix the thing" },
    visiblyBusy: { value: true },
    busy: { value: true },
    ...overrides,
  };
}

/** 模型条目:aj @189866 全链可解析 → "Sonnet 4.5" */
const MODEL_MODELS = [
  { value: "claude-sonnet-4-5", displayName: "Sonnet 4.5", resolvedModel: "claude-sonnet-4-5" },
];
const modelSession = () =>
  sessionStub({
    claudeConfig: { value: { models: MODEL_MODELS } },
    modelSelection: { value: "claude-sonnet-4-5" },
  });

function agent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { taskId: "t1", toolUseId: "tu1", description: "agent one", status: "working", startTime: 1000, ...overrides };
}

/* ================================================================== */
/* ①  lv @186496-186498 —— rowId 反序                                   */
/* ================================================================== */

test("① lv rowId 反序:sdkParentToolUseId 优先 → 实时行归给真实 toolUseId 的子代理", async () => {
  const row = {
    type: "assistant",
    uuid: "u1",
    parentToolUseId: "tu-a",
    sdkParentToolUseId: "tu-b",
    content: [{ content: { type: "text", text: "SDK-ROW-TEXT" } }],
  };
  const session = {
    messages: { value: [row] },
    mainAgentCalls: { value: [] },
    permissionMode: { value: "default" },
    status: { value: "idle" },
    config: { value: {} },
    busy: { value: false },
    getSubagentTranscript: async () => ({ frames: [], from: undefined }),
  };
  const m = mount(
    createElement(SubagentTranscript as never, {
      session,
      agent: { taskId: "sa1", toolUseId: "tu-b", prompt: undefined, rowsRemoved: 0, subagentType: "explore" },
      running: false,
      renderRow: (msg: unknown) =>
        createElement(
          "div",
          { key: "r" },
          String(
            (msg as { content?: Array<{ content?: { text?: string } }> }).content?.[0]?.content?.text ?? "",
          ),
        ),
    }),
  );
  await waitFor(() => (m.container.textContent ?? "").includes("SDK-ROW-TEXT"), 3000, "SDK-ROW-TEXT 落地");
  assert.ok(
    m.container.textContent?.includes("SDK-ROW-TEXT"),
    `sdkParentToolUseId="tu-b" 的行应归给 toolUseId="tu-b" 的子代理(实际:${m.container.textContent})`,
  );
});

/* ================================================================== */
/* ②-1 / ②-2  FLe/tAt —— model 段                                      */
/* ================================================================== */

test("②-1 QLn 主代理行 rowMeta = [FLe, tAt]:含模型展示名段", () => {
  const html = renderToStaticMarkup(
    createElement(AgentMapDialog as never, {
      session: modelSession(),
      context: {},
      agents: new Map(),
      tasks: [],
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  assert.match(html, /Sonnet 4\.5 · 1\.2k tokens in context/);
});

test("②-1 FLe:选区 default/列表空 → model 段缺省,只剩 tokens 段", () => {
  const html = renderToStaticMarkup(
    createElement(AgentMapDialog as never, {
      session: sessionStub({ claudeConfig: { value: { models: [] } }, modelSelection: { value: "default" } }),
      context: {},
      agents: new Map(),
      tasks: [],
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  assert.ok(!html.includes("Sonnet"), "无模型解析时不应出现 model 段");
  assert.match(html, /1\.2k tokens in context/);
});

test("②-2 eTn 主代理卡 meta 三段 = [Working/Idle, FLe, tAt]", () => {
  const m = mount(
    createElement(AgentMapDialog as never, {
      session: modelSession(),
      context: {},
      agents: new Map(),
      tasks: [],
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  const mainRow = Array.from(m.container.querySelectorAll("button")).find((b) => (b.textContent ?? "").includes("Fix the thing"));
  assert.ok(mainRow, "主代理行应可点");
  click(mainRow!);
  assert.match(
    m.container.textContent ?? "",
    /Working · Sonnet 4\.5 · 1\.2k tokens in context/,
  );
});

/* ================================================================== */
/* ②-3  zb/YLn —— working 子代理耗时秒级 tick                            */
/* ================================================================== */

test("②-3 zb/YLn:working 子代理行耗时列每秒重算", async () => {
  const agents = new Map<string, never>([
    ["t1", agent({ taskId: "t1", toolUseId: "tu1", description: "agent one", status: "working", startTime: Date.now() - 1000 }) as never],
  ]);
  const m = mount(
    createElement(AgentMapDialog as never, {
      session: sessionStub(),
      context: {},
      agents,
      tasks: [],
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  const readMeta = (): string | undefined =>
    m.container.querySelector(`button[data-agent-status="working"] .${ki.rowMeta}`)?.textContent ?? undefined;
  const first = readMeta();
  assert.ok(first !== undefined && /^\d+(s|m \d+s)$/.test(first), `行 meta 应是原版 q7 的整秒时长(实际:${first})`);
  // zb tick 首拍在挂载后 ~1000ms;首个 tick 渲染可能落在同一秒文本不变,等到文本变化为止
  let second: string | undefined;
  await waitFor(() => {
    second = readMeta();
    return second !== undefined && /^\d+(s|m \d+s)$/.test(second) && second !== first;
  }, 4000, `working 行耗时随秒变化(首读 ${first})`);
  const delta = Number(second!.slice(0, -1)) - Number(first!.slice(0, -1));
  assert.ok(delta > 0.9, `working 行耗时应随秒重算(首读 ${first},tick 后 ${second},Δ=${delta})`);
});

/* ================================================================== */
/* ②-4  NRt TaskOutput 五项                                             */
/* ================================================================== */

const TASKS: unknown[] = [
  { taskId: "bg1", taskType: "local_bash", description: "run the tests", startTime: Date.now() - 3000 },
];

type OutputResult = { output: string; totalBytes?: number; truncated?: boolean };
interface OutputStub {
  current: OutputResult | { error: true };
  getTaskOutput: () => Promise<OutputResult>;
}

function outputStub(initial: OutputResult): OutputStub {
  const stub: OutputStub = {
    current: initial,
    getTaskOutput: () => {
      const cur = stub.current;
      return "error" in cur && cur.error ? Promise.reject(new Error("no output channel")) : Promise.resolve(cur as OutputResult);
    },
  };
  return stub;
}

/** 挂到任务卡(点任务行进入 aTn);返回容器与桩 */
function mountTaskCard(stub: OutputStub, host: string | undefined, tasks: unknown[] = TASKS): Mounted & { session: Record<string, unknown> } {
  const session = sessionStub({ getTaskOutput: stub.getTaskOutput });
  const m = mount(
    createElement(AgentMapDialog as never, {
      session,
      context: host === undefined ? {} : { host },
      agents: new Map(),
      tasks,
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  const row = m.container.querySelector(`.${ki.tasks} button`);
  assert.ok(row, "任务行应渲染");
  click(row!);
  return Object.assign(m, { session });
}

test("②-4a Output 分节头是 button(chevron+aria-expanded),点击可折叠", () => {
  const stub = outputStub({ output: "line one\nline two", totalBytes: 20, truncated: false });
  const m = mountTaskCard(stub, "vscode");
  const header = Array.from(m.container.querySelectorAll("button")).find((b) => b.getAttribute("aria-expanded") !== null && (b.textContent ?? "").includes("Output"));
  assert.ok(header, `Output 分节头应是可折叠 button(实际按钮:${Array.from(m.container.querySelectorAll("button")).map((b) => b.textContent).join(" | ")})`);
  assert.equal(header!.getAttribute("aria-expanded"), "true");
  assert.ok(header!.querySelector("svg"), "分节头应带 chevron 图标");
  click(header!);
  const collapsed = Array.from(m.container.querySelectorAll("button")).find((b) => b.getAttribute("aria-expanded") !== null && (b.textContent ?? "").includes("Output"));
  assert.equal(collapsed?.getAttribute("aria-expanded"), "false", "点击后应折叠");
  assert.equal(m.container.querySelector("pre"), null, "折叠后不应渲染输出 pre");
});

test("②-4b1 空态:读取失败 → Output is not available.", async () => {
  const stub = outputStub({ error: true } as never);
  stub.current = { error: true } as never;
  const m = mountTaskCard(stub, "vscode");
  await waitFor(() => (m.container.textContent ?? "").includes("Output is not available."), 3000, "Output is not available.");
  assert.match(m.container.textContent ?? "", /Output is not available\./);
});

test("②-4b2 空态:输出为空且运行中 → No output yet.", async () => {
  const stub = outputStub({ output: "", totalBytes: 0, truncated: false });
  const m = mountTaskCard(stub, "vscode");
  await waitFor(() => (m.container.textContent ?? "").includes("No output yet."), 3000, "No output yet.");
  assert.match(m.container.textContent ?? "", /No output yet\./);
});

test("②-4b3 空态:输出为空且已结束 → No output.", async () => {
  const stub = outputStub({ output: "", totalBytes: 0, truncated: false });
  const m = mountTaskCard(stub, "vscode");
  await waitFor(() => (m.container.textContent ?? "").includes("No output yet."), 3000, "No output yet.(前置运行态)");
  // 结束态:tasks 清空 → live undefined → running=false(原体 n !== void 0)
  m.rerender(
    createElement(AgentMapDialog as never, {
      session: m.session,
      context: { host: "vscode" },
      agents: new Map(),
      tasks: [],
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  await waitFor(() => (m.container.textContent ?? "").includes("No output."), 3000, "No output.");
  assert.match(m.container.textContent ?? "", /No output\./);
  assert.ok(!(m.container.textContent ?? "").includes("No output yet."), "已结束时空态应切换为 No output.");
});

test("②-4c 截断注 Showing the end of 4.9KB of output.;标题保持 Output", async () => {
  const stub = outputStub({ output: "the tail", totalBytes: 5000, truncated: true });
  const m = mountTaskCard(stub, "vscode");
  await waitFor(() => (m.container.textContent ?? "").includes("Showing the end of 4.9KB of output."), 3000, "Showing the end of …");
  const text = m.container.textContent ?? "";
  assert.match(text, /Showing the end of 4\.9KB of output\./);
  assert.ok(!text.includes("Output (truncated)"), `标题应为 Output 而非 Output (truncated)(实际:${text.slice(0, 200)})`);
  assert.ok(m.container.querySelector("pre")?.textContent === "the tail");
});

test("②-4d1 RLn:ANSI 剥除 + \\r 取尾", async () => {
  const stub = outputStub({ output: "\x1b[31mERR\x1b[0m\r\ndone\rpartial", totalBytes: 26, truncated: false });
  const m = mountTaskCard(stub, "vscode");
  await waitFor(() => m.container.querySelector("pre")?.textContent === "ERR\npartial", 3000, "RLn ERR\npartial");
  assert.equal(m.container.querySelector("pre")?.textContent, "ERR\npartial");
});

test("②-4d2 RLn:截断切首行 + ^U+FFFD 剥除", async () => {
  const stub = outputStub({ output: "\uFFFD\uFFFD[truncated head]\nKEEP-TAIL", totalBytes: 30, truncated: true });
  const m = mountTaskCard(stub, "vscode");
  await waitFor(() => m.container.querySelector("pre")?.textContent === "KEEP-TAIL", 3000, "RLn KEEP-TAIL");
  assert.equal(m.container.querySelector("pre")?.textContent, "KEEP-TAIL");
});

test("②-4e 滚动粘底阈值 <4px:上滚 ≥4px 停止粘底,接近底部恢复", async () => {
  const stub = outputStub({ output: "chunk-one" });
  const m = mountTaskCard(stub, "vscode");
  await waitFor(() => m.container.querySelector("pre") !== null, 3000, "首拍输出 pre 渲染");
  const pre = m.container.querySelector("pre");
  assert.ok(pre, "输出 pre 应渲染");
  const sets: number[] = [];
  let scrollTop = 0;
  Object.defineProperty(pre, "scrollTop", {
    get: () => scrollTop,
    set: (v: number) => {
      sets.push(v);
      scrollTop = v;
    },
    configurable: true,
  });
  Object.defineProperty(pre, "scrollHeight", { get: () => 1000, configurable: true });
  Object.defineProperty(pre, "clientHeight", { get: () => 100, configurable: true });
  // 相位 A:上滚到 100(距底 800 ≥ 4)→ 停止粘底;新输出不再强制滚底
  scrollTop = 100;
  act(() => {
    pre.dispatchEvent(new JEvent("scroll", { bubbles: true }));
  });
  stub.current = { output: "chunk-one\nchunk-two-longer-output" };
  // 等到新输出确实落地(poll2),再断言此间没有任何粘底赋值——避免固定 1100ms 与 1s 轮询链竞态
  await waitFor(() => (pre.textContent ?? "").includes("chunk-two-longer-output"), 4000, "相位 A 新输出落地");
  assert.equal(sets.length, 0, `上滚后新输出不应强制滚底(实际 set 调用:${JSON.stringify(sets)})`);
  // 相位 B:回到近底(距底 3 < 4)→ 恢复粘底;新输出滚到 scrollHeight
  scrollTop = 897;
  act(() => {
    pre.dispatchEvent(new JEvent("scroll", { bubbles: true }));
  });
  stub.current = { output: "chunk-one\nchunk-two-longer-output\nchunk-three" };
  await waitFor(() => sets.length > 0, 4000, "相位 B 粘底赋值发生");
  assert.deepEqual(sets, [1000], `近底时新输出应粘底 scrollTop=scrollHeight(实际:${JSON.stringify(sets)})`);
});

test("②-4f showOutput 门控:context.host === 'vscode' 才渲染 Output 分节", () => {
  // TaskCard 只在点选任务行后挂出,SSR 初态 selection=null 不可达 → 挂载后点行断言
  const hasOutputHeader = (host: string | undefined): boolean => {
    const stub = outputStub({ output: "x", totalBytes: 1, truncated: false });
    const m = mountTaskCard(stub, host);
    return Array.from(m.container.querySelectorAll("button,div")).some((el) => (el.textContent ?? "").trim() === "Output");
  };
  assert.equal(hasOutputHeader(undefined), false, "非 vscode 宿主不应渲染 Output 分节");
  assert.equal(hasOutputHeader("vscode"), true, "vscode 宿主应渲染 Output 分节");
});

/* ================================================================== */
/* ③  TranscriptDialog:Y$ 派生 + engineSurface 合并行                    */
/* ================================================================== */

test("③-1 Y$:无父链 agent 按消息行 sdkParentToolUseId 重挂父链(树嵌套)", () => {
  const agents = new Map<string, never>([
    ["p", agent({ taskId: "p", toolUseId: "tu-parent", description: "PARENT-AGENT", status: "working", startTime: 100 }) as never],
    ["k", agent({ taskId: "k", toolUseId: "tu-wake", description: "WAKE-AGENT", status: "working", startTime: 200 }) as never],
  ]);
  const session = sessionStub({
    agentMapAgents: { value: agents },
    messages: {
      value: [
        {
          type: "assistant",
          uuid: "m1",
          sdkParentToolUseId: "tu-parent",
          content: [{ content: { type: "tool_use", id: "tu-wake" } }],
        },
      ],
    },
  });
  const html = renderToStaticMarkup(
    createElement(TranscriptDialog as never, {
      session,
      context: {},
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  const pi = html.indexOf("PARENT-AGENT");
  const wi = html.indexOf("WAKE-AGENT");
  const ci = html.indexOf(`class="${ki.children}"`, pi);
  assert.ok(pi !== -1 && wi !== -1, "两个 agent 行都应渲染");
  assert.ok(ci !== -1 && ci < wi, `tu-wake 的 agent 应经 Y$ 重挂到 tu-parent 节点的 children 里(实际父/子相对位置:${pi}/${ci}/${wi})`);
});

test("③-2 qRt:engineSurface 分支 agents 用引擎合并后的行(描述被引擎改写)", () => {
  const engineStore = {
    available: { value: false },
    epochFor: () => "0:0",
    render: () => Promise.resolve(undefined),
    isUnhooked: () => false,
    noteShown: () => {},
    press: () => {},
    input: () => Promise.resolve(true),
    select: () => {},
    rowStanding: () => "held",
    isHooked: () => true,
    noteUnoffered: () => {},
    shownCallOf: () => ({ input: { prompt: "engine-drawn" } }),
  };
  const agents = new Map<string, never>([
    ["a1", agent({ taskId: "a1", toolUseId: "tu1", description: "raw agent", status: "working", startTime: 1 }) as never],
  ]);
  const session = sessionStub({
    agentMapAgents: { value: agents },
    engineSurface: engineStore,
    busy: { value: false },
    messages: {
      value: [
        {
          type: "assistant",
          uuid: "m1",
          content: [{ content: { type: "tool_use", id: "tu1", name: "Task", input: { prompt: "raw agent" } } }],
        },
      ],
    },
  });
  const html = renderToStaticMarkup(
    createElement(TranscriptDialog as never, {
      session,
      context: {},
      renderTranscriptRow: () => null,
      onClose: () => {},
    }),
  );
  assert.match(html, /engine-drawn/, "agents 应取引擎合并后的行(wA children 回调 + qRt)");
  assert.ok(!html.includes("raw agent"), "不应再出现 raw 描述");
});
