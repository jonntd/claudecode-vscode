/**
 * audit2-o9n.test —— O9n 三属性直接访问钉死（先红后绿）。
 *
 * 原体锚点（restored/webview/index.pretty.js；压缩原版 webview/index.js 字节偏移
 * 5242044 处同形核实，无可选链）：
 *   O9n @269695-269704:
 *     function O9n(e, t, n, i) {
 *       return Eg(t.name, n).body(
 *         n, t.input,
 *         i === void 0 ? e.toolResult.value : i.result,   // @269699 仅 void 0 走自有结果
 *         e.progress.value,                                // @269700 直接访问
 *         { interruptedByShutdown: e.toolResultInterruptedByShutdown,
 *           toolDenialUnanswered: e.toolResultDenialUnanswered,
 *           toolUseResult: e.toolUseResult,
 *           questionReplay: e.questionReplay.value });     // @269704 直接访问
 *     }
 *   ca @186724：tool_use 内容块恒带三信号 getter（toolResultSignal=Le() /
 *   progressSignal=Le([]) / questionReplaySignal=Le()，构造缺省 value 为
 *   undefined / [] / undefined）——真实链不抛；缺属性的对象非 ca 形状，按原体
 *   形状在属性访问处同步抛 TypeError（原体没有守卫就是没有守卫，不加防御）。
 *
 * 缺陷版（修复前）：content.toolResult?.value / content.progress?.value /
 * content.questionReplay?.value ——可选链静默吞：缺属性不抛、语义漂移为
 * undefined 回退，属「可选链静默吞」缺陷类。
 *
 * 契约参照 audit2-toolcard-pair.test.ts：首行 import "./setup"（jsdom 全局 +
 * useSignals no-op 垫片）；createRoot 真挂载 + flush；渲染期抛错用类组件错误
 * 边界捕获后断言形状。单文件跑法（outfile 落 restored/ 仓库根，复验后删除）：
 *   cd restored && npx esbuild --bundle webview-src/test/audit2-o9n.test.ts
 *     --platform=node --format=cjs --jsx=automatic --external:jsdom
 *     --outfile=audit2-o9n.test.cjs
 *   node --test audit2-o9n.test.cjs
 */

import "./setup";

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { Component, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { ToolCard, type ToolUseContent } from "../components/ToolCard";
import { Sse } from "../components/ToolRenderersWeb";

// overlay/Dialog 卸载清理用裸 HTMLElement instanceof（setup.ts 未注入 DOM 构造器），
// 与 audit2-toolcard-pair.test.ts 同款：从 jsdom window 补挂，不覆盖已有值
const gGlobals = globalThis as unknown as Record<string, unknown>;
const J = window as unknown as Record<string, unknown>;
for (const ctor of ["HTMLElement", "Element", "Node", "KeyboardEvent", "MouseEvent"]) {
  if (!(ctor in gGlobals)) {
    Object.defineProperty(gGlobals, ctor, {
      value: J[ctor],
      writable: true,
      configurable: true,
    });
  }
}

// HostContext 最小形态（同 audit2-toolcard-pair.test.ts）
const ctx = {
  fileOpener: { open() {}, openContent() {} },
  renderContent: () => null,
} as never;

const flush = () => new Promise<void>((r) => setTimeout(r, 60));

/** 渲染期抛错的捕获边界（同 audit2-toolcard-pair.test.ts Boundary） */
class Boundary extends Component<{ children?: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error): void {
    caught.push(error);
  }
  render(): ReactNode {
    return this.state.error ? null : (this.props.children ?? null);
  }
}

/** 每个用例独立的捕获槽 */
let caught: Error[] = [];

async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(node);
  await flush();
  return {
    container,
    text: () => container.textContent ?? "",
    html: () => container.innerHTML,
    unmount: () => {
      root.unmount();
      container.remove();
    },
  };
}

/** 原体 ca @186724 形状的三信号盒缺省值（toolResult/questionReplay 缺省 undefined、progress 缺省 []） */
const progressDefault: unknown[] = [];

/** 完整内容（原体 ca 形状：三信号盒恒在）——未知工具名走 Sse 兜底（基类 body 可 spy） */
const fullContent = {
  content: { type: "tool_use", name: "TotallyNewTool", input: { q: 1 } },
  toolResult: { value: { content: "RESULT-VALUE" } },
  progress: { value: ["PROGRESS-VALUE"] },
  questionReplay: { value: "REPLAY-VALUE" },
  toolResultInterruptedByShutdown: true,
  toolResultDenialUnanswered: false,
  toolUseResult: "USE-RESULT",
} as unknown as ToolUseContent;

interface BodyArgs {
  ctx: unknown;
  input: unknown;
  result: unknown;
  progress: unknown;
  extras: Record<string, unknown>;
}

/** spy 兜底渲染器 body（未知工具名 → resolveToolRenderer 每次 new Sse；
 *  Sse 无 body 覆写、继承本地基类 uo @1728，故在 Sse.prototype 打 own 属性拦截，
 *  用后删除还原继承链），捕获 body 五参以断言 O9n 逐参透传形状 */
async function withBodySpy(fn: (args: BodyArgs[]) => Promise<void>): Promise<void> {
  const calls: BodyArgs[] = [];
  const proto = Sse.prototype as unknown as {
    body?: (...a: unknown[]) => unknown;
  };
  const orig = proto.body;
  try {
    proto.body = function (this: unknown, ...a: unknown[]) {
      calls.push({
        ctx: a[0],
        input: a[1],
        result: a[2],
        progress: a[3],
        extras: a[4] as Record<string, unknown>,
      });
      return undefined;
    };
    await fn(calls);
  } finally {
    if (orig === undefined) delete proto.body;
    else proto.body = orig;
  }
}

/* ------------------------------------------------------------------ */
/* ① 缺 toolResult 的内容：按原体形状在属性访问处抛 TypeError            */
/* ------------------------------------------------------------------ */

describe("audit2-o9n-① 缺属性内容按原体直接访问形状抛 TypeError", () => {
  test("构造缺 toolResult 的内容 → 渲染期抛（原体 e.toolResult.value 无守卫）", async () => {
    // 原体 @269699: i === void 0 ? e.toolResult.value : i.result ——直接访问。
    // 缺陷版 content.toolResult?.value 静默吞（undefined 回退），本用例先红后绿。
    caught = [];
    const content = {
      content: { type: "tool_use", name: "TotallyNewTool", input: { q: 1 } },
      progress: { value: [] },
      questionReplay: { value: undefined },
    } as unknown as ToolUseContent;
    const m = await mount(
      createElement(
        Boundary,
        null,
        createElement(ToolCard, { content, context: ctx } as never),
      ),
    );
    try {
      assert.equal(caught.length, 1, "缺 toolResult 必须在属性访问处抛（原体 @269699 直接访问）");
      assert.ok(caught[0] instanceof TypeError, "抛错形状为 TypeError（undefined.value 属性访问）");
      assert.match(
        caught[0].message,
        /Cannot read properties of undefined \(reading 'value'\)/,
        "原体形状：e.toolResult 为 undefined 时在 .value 处抛",
      );
      assert.equal(m.html(), "", "抛错后整卡不产出 DOM（错误边界兜底）");
    } finally {
      m.unmount();
    }
  });

  test("构造缺 progress 的内容 → 同机制抛（原体 e.progress.value 无守卫）", async () => {
    caught = [];
    const content = {
      content: { type: "tool_use", name: "TotallyNewTool", input: { q: 1 } },
      toolResult: { value: undefined },
      questionReplay: { value: undefined },
    } as unknown as ToolUseContent;
    const m = await mount(
      createElement(
        Boundary,
        null,
        createElement(ToolCard, { content, context: ctx } as never),
      ),
    );
    try {
      assert.equal(caught.length, 1, "缺 progress 必须在属性访问处抛（原体 @269700 直接访问）");
      assert.ok(caught[0] instanceof TypeError);
      assert.match(caught[0].message, /reading 'value'/);
    } finally {
      m.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ② 完整内容：三值以恒等引用正确读出（原体逐参透传）                     */
/* ------------------------------------------------------------------ */

describe("audit2-o9n-② 完整内容三值正确读出", () => {
  test("body 实参 = content 三信号盒的 value（恒等引用）+ extras 透传", async () => {
    await withBodySpy(async (calls) => {
      const m = await mount(createElement(ToolCard, { content: fullContent, context: ctx } as never));
      try {
        assert.equal(calls.length, 1, "body 恰被调用一次");
        const a = calls[0]!;
        // 原体 @269699: engineCard === void 0 → result = e.toolResult.value（恒等）
        assert.equal(a.result, (fullContent.toolResult as { value: unknown }).value, "result = toolResult.value");
        // 原体 @269700: progress = e.progress.value（恒等）
        assert.equal(a.progress, (fullContent.progress as { value: unknown }).value, "progress = progress.value");
        // 原体 @269704: extras.questionReplay = e.questionReplay.value（恒等）
        assert.equal(
          a.extras.questionReplay,
          (fullContent.questionReplay as { value: unknown }).value,
          "extras.questionReplay = questionReplay.value",
        );
        assert.equal(a.extras.interruptedByShutdown, true, "interruptedByShutdown 透传");
        assert.equal(a.extras.toolUseResult, "USE-RESULT", "toolUseResult 透传");
        assert.equal(a.extras.toolDenialUnanswered, false, "toolDenialUnanswered 透传");
        assert.equal(
          m.html().includes("toolBody_ZUQaOA"),
          false,
          "spy body 返回 undefined → 无卡体 DOM（header 不经 body,照常渲染）",
        );
      } finally {
        m.unmount();
      }
    });
  });

  test("原体缺省信号盒值可直接读出：toolResult/questionReplay=undefined、progress=[]", async () => {
    // ca @186724 构造缺省：toolResultSignal=Le()（value undefined）、
    // progressSignal=Le([])（value []）、questionReplaySignal=Le()（value undefined）
    const content = {
      content: { type: "tool_use", name: "TotallyNewTool", input: { q: 1 } },
      toolResult: { value: undefined },
      progress: { value: progressDefault },
      questionReplay: { value: undefined },
    } as unknown as ToolUseContent;
    await withBodySpy(async (calls) => {
      const m = await mount(createElement(ToolCard, { content, context: ctx } as never));
      try {
        assert.equal(calls.length, 1);
        const a = calls[0]!;
        assert.equal(a.result, undefined, "toolResult 缺省 value=undefined 照读");
        assert.equal(a.progress, progressDefault, "progress 缺省 value=[] 照读（恒等）");
        assert.equal(a.extras.questionReplay, undefined, "questionReplay 缺省 value=undefined 照读");
        assert.equal(m.html().includes("toolBody_ZUQaOA"), false, "spy 拦截后无卡体 DOM");
      } finally {
        m.unmount();
      }
    });
  });
});

/* ------------------------------------------------------------------ */
/* ③ engineCard 分支：仅 void 0 走自有结果（@269699 判式保持）            */
/* ------------------------------------------------------------------ */

describe("audit2-o9n-③ engineCard 非 void 0 走 i.result，progress/questionReplay 仍取自 content", () => {
  test("result 实参 = engineCard.result；input 被覆盖；三信号盒读取不受 engineCard 影响", async () => {
    caught = []; // 每用例独立捕获槽（① 的抛错不得串场）
    const card = {
      name: "TotallyNewTool",
      input: { engine: 1 },
      result: "ENGINE-RESULT",
      frameBody: (own: ReactNode) => own,
    };
    await withBodySpy(async (calls) => {
      const m = await mount(
        createElement(ToolCard, { content: fullContent, context: ctx, engineCard: card } as never),
      );
      try {
        assert.equal(calls.length, 1);
        const a = calls[0]!;
        assert.equal(a.result, "ENGINE-RESULT", "原体 @269699: i !== void 0 → result = i.result");
        assert.equal(a.input, card.input, "原体 @269686: engineCard.input 无条件覆盖");
        assert.equal(a.progress, (fullContent.progress as { value: unknown }).value, "progress 恒取自 content");
        assert.equal(
          a.extras.questionReplay,
          (fullContent.questionReplay as { value: unknown }).value,
          "questionReplay 恒取自 content",
        );
        assert.equal(caught.length, 0, "完整卡片不抛错");
      } finally {
        m.unmount();
      }
    });
  });
});
