/**
 * audit2-toolcard-pair.test —— ToolCard engineCard 判定与 frameBody 调用形态成对钉死（先红后绿）。
 *
 * 修复项与原版锚点（restored/webview/index.pretty.js）：
 *   ① 引擎卡判定 —— 原体仅 void 0 走回退分支，显式 null 走覆盖分支：
 *       M9n @269685-269687:
 *         function M9n(e, t) { let n = e.content;
 *           return t === void 0 ? n : { ...n, name: t.name, input: t.input }; }
 *         ——engineCard 为 null 时 `t.name` 属性访问同步抛 TypeError（缺 name 的
 *         原版 TypeError 形状，以"抛错即 null"边界语义钉住）。
 *       O9n @269697-269705: `i === void 0 ? e.toolResult.value : i.result` 同判式。
 *       缺陷版三处用 engineCard == null 判定——显式 null 错走回退分支（静默渲染）。
 *   ② kse JSX frameBody 调用 —— 原体 @269681: `n === void 0 ? r : n.frameBody(r)`
 *     直接调用、无可选链无回退。frameBody 由 kLn @277617 **无条件构造**（真实卡片
 *     恒为函数：`frameBody: (y) => f === void 0 ? y : p ? k(me,{children:[y,f(null)]}) : f(y)`），
 *     原版对象缺 frameBody 即 TypeError——无守卫，不加防御。
 *     缺陷版 `frameBody?.(body) ?? body` 静默吞缺省。
 *
 * 引擎卡真身构造链（本轮通读核实，全 1:1）：
 *   kLn @277585 useMemo 返回 { ...DTt(@275187) shown, editedBy, frameBody }；
 *   消费点 @282007 `engineCard: i?.card` / @305556 `engineCard: b?.card`
 *   ——可选链只产 void 0 或对象，不产显式 null（还原树 MessageRow 同形态）。
 *
 * 契约参照 audit2-toolcard.test.ts：首行 import "./setup"（jsdom 全局 +
 * useSignals no-op 垫片）；createRoot 真挂载 + flush；渲染期抛错用类组件
 * 错误边界（getDerivedStateFromError + componentDidCatch）捕获后断言。
 * 单文件跑法（outfile 落 restored/ 仓库根，复验后删除）：
 *   cd restored && npx esbuild --bundle webview-src/test/audit2-toolcard-pair.test.ts
 *     --platform=node --format=cjs --jsx=automatic --external:jsdom
 *     --outfile=audit2-toolcard-pair.test.cjs
 *   node --test audit2-toolcard-pair.test.cjs
 */

import "./setup";

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { Component, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { ToolCard, type ToolUseContent } from "../components/ToolCard";

// overlay/Dialog 卸载清理用裸 HTMLElement instanceof（setup.ts 未注入 DOM 构造器），
// 与 audit2-toolcard.test.ts 同款：从 jsdom window 补挂，不覆盖已有值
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

// HostContext 最小形态（同 audit2-toolcard.test.ts）
const ctx = {
  fileOpener: { open() {}, openContent() {} },
  renderContent: () => null,
} as never;

const flush = () => new Promise<void>((r) => setTimeout(r, 60));

/** 渲染期抛错的捕获边界：ToolCard 原体语义中 null 引擎卡 / 缺 frameBody
 *  都是在渲染期同步抛 TypeError——用错误边界接住后断言形状。 */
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

/** 每个用例独立的捕获槽（componentDidCatch 闭包引用模块级 caught） */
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

// 原体 ca @186724：tool_use 内容块恒带三信号盒（O9n @269699-269704 直接访问）
// ——夹具按原体补齐 progress/questionReplay（构造缺省 value: []/undefined）
const bashContent = {
  content: { type: "tool_use", name: "Bash", input: { command: "echo hi" } },
  toolResult: { value: { content: "hi" } },
  progress: { value: [] },
  questionReplay: { value: undefined },
} as unknown as ToolUseContent;

/* ------------------------------------------------------------------ */
/* ① 显式 null engineCard：原体走覆盖分支并抛 TypeError（@269686）        */
/* ------------------------------------------------------------------ */

describe("audit2-pair-① 显式 null engineCard 走覆盖分支抛 TypeError", () => {
  test("engineCard=null 不再静默渲染——M9n 覆盖分支 t.name 属性访问同步抛", async () => {
    // 原体 @269686: `t === void 0 ? n : { ...n, name: t.name, ... }`——
    // null !== void 0 → 覆盖分支 → `t.name` 在缺 name 处抛 TypeError。
    // 缺陷版 `engineCard == null` 判定让 null 错走回退分支（静默渲染整卡）。
    caught = [];
    const m = await mount(
      createElement(
        Boundary,
        null,
        createElement(ToolCard, { content: bashContent, context: ctx, engineCard: null } as never),
      ),
    );
    try {
      assert.equal(caught.length, 1, "null engineCard 必须在渲染期抛错（原体 @269686 覆盖分支）");
      assert.ok(caught[0] instanceof TypeError, "抛错形状为 TypeError（属性访问 null.name）");
      assert.match(
        caught[0].message,
        /Cannot read properties of null \(reading 'name'\)/,
        "原版 TypeError 形状：缺 name 的属性访问处抛",
      );
      assert.equal(m.html(), "", "抛错后整卡不产出 DOM（错误边界兜底）");
    } finally {
      m.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ② 对象引擎卡缺 frameBody：原体直接调用抛 TypeError（@269681 无守卫）   */
/* ------------------------------------------------------------------ */

describe("audit2-pair-② 缺 frameBody 按原体直接调用形态抛 TypeError", () => {
  test("对象引擎卡无 frameBody 时不再 ?? 回退——n.frameBody(r) 直接调用", async () => {
    // 原体 @269681: `n === void 0 ? r : n.frameBody(r)`——直接调用，
    // 无 `?.` 无 `?? body` 守卫；frameBody 由 kLn @277617 无条件构造，
    // 真实卡片恒存在，缺省即 TypeError（不加防御）。
    // 缺陷版 `frameBody?.(body) ?? body` 静默吞缺省回退自有 body。
    caught = [];
    const card = { name: "Bash", input: { command: "echo hi" }, result: { content: "hi" } };
    const m = await mount(
      createElement(
        Boundary,
        null,
        createElement(ToolCard, { content: bashContent, context: ctx, engineCard: card } as never),
      ),
    );
    try {
      assert.equal(caught.length, 1, "缺 frameBody 必须抛错（原体 @269681 直接调用无守卫）");
      assert.ok(caught[0] instanceof TypeError, "抛错形状为 TypeError");
      assert.match(
        caught[0].message,
        /frameBody is not a function/,
        "TypeError 形状：n.frameBody 非函数被调用",
      );
    } finally {
      m.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ③ 防过修对照：void 0 回退分支与 frameBody 正常包裹保持原状             */
/* ------------------------------------------------------------------ */

describe("audit2-pair-③ 防过修对照", () => {
  test("engineCard===void 0 走回退分支正常渲染自有 body（不抛错）", async () => {
    caught = [];
    const m = await mount(
      createElement(ToolCard, { content: bashContent, context: ctx } as never),
    );
    try {
      assert.ok(m.text().includes("Bash"), "无引擎卡时自有渲染不受影响");
      assert.equal(caught.length, 0, "void 0 回退分支不抛错");
    } finally {
      m.unmount();
    }
  });

  test("完整引擎卡的 frameBody 以原体形态被调用：收 body 节点、返回值被采用", async () => {
    caught = [];
    const frameArgs: unknown[] = [];
    const card = {
      name: "Bash",
      input: { command: "echo hi" },
      result: { content: "hi" },
      frameBody: (own: ReactNode) => {
        frameArgs.push(own);
        return createElement("div", { "data-frame": "wrapped", children: own });
      },
    };
    const m = await mount(
      createElement(ToolCard, { content: bashContent, context: ctx, engineCard: card } as never),
    );
    try {
      assert.equal(frameArgs.length, 1, "frameBody 恰被调用一次（n.frameBody(r)）");
      assert.equal(
        typeof frameArgs[0],
        "object",
        "frameBody 实参为 body 节点（O9n 产物 r）",
      );
      assert.ok(
        frameArgs[0] !== null && frameArgs[0] !== undefined,
        "body 节点非空",
      );
      assert.match(
        m.html(),
        /data-frame="wrapped"/,
        "frameBody 返回值被直接采用（无 ?? 回退改写）",
      );
      assert.equal(caught.length, 0, "完整卡片不抛错");
    } finally {
      m.unmount();
    }
  });

  test("承接 audit2-toolcard ②：engineCard.input 无条件覆盖 inner.input（真实卡片形态）", async () => {
    // audit2-toolcard.test.ts ② 对照的卡片夹具缺 frameBody——原体 kLn @277617
    // 无条件构造 frameBody，缺省在原体语义下抛 TypeError（本文件 ② 已钉），
    // 故该覆盖语义在此以真实卡片形态（frameBody 直通 f===void 0 → y，@277617）承接。
    caught = [];
    const content = {
      content: { type: "tool_use", name: "Bash", input: { command: "echo INNER" } },
      toolResult: { value: { content: "out" } },
      progress: { value: [] }, // 原体 ca @186724 构造缺省
      questionReplay: { value: undefined }, // 原体 ca @186724 构造缺省
    } as unknown as ToolUseContent;
    const card = {
      name: "Bash",
      input: { command: "echo ENGINE" },
      result: undefined,
      frameBody: (own: ReactNode) => own,
    };
    const m = await mount(
      createElement(ToolCard, { content, context: ctx, engineCard: card } as never),
    );
    try {
      assert.match(m.text(), /echo ENGINE/, "原体 @269686 engineCard.input 无条件覆盖");
      assert.equal(m.text().includes("echo INNER"), false, "被覆盖的 inner.input 不得出现");
      assert.equal(caught.length, 0, "真实卡片形态（含 frameBody）不抛错");
    } finally {
      m.unmount();
    }
  });

  test("承接 audit2-toolcard ②：engineCard.input=undefined 不回退 inner.input（真实卡片形态）", async () => {
    caught = [];
    const content = {
      content: { type: "tool_use", name: "TotallyNewTool", input: { inner_marker: "FROM-INNER" } },
      toolResult: { value: { content: "out" } },
      progress: { value: [] }, // 原体 ca @186724 构造缺省
      questionReplay: { value: undefined }, // 原体 ca @186724 构造缺省
    } as unknown as ToolUseContent;
    const card = {
      name: "TotallyNewTool",
      input: undefined,
      result: undefined,
      frameBody: (own: ReactNode) => own,
    };
    const m = await mount(
      createElement(ToolCard, { content, context: ctx, engineCard: card } as never),
    );
    try {
      assert.equal(
        m.text().includes("FROM-INNER"),
        false,
        "原体 @269686 input: t.input 无条件覆盖——不回退 inner.input",
      );
      assert.equal(caught.length, 0, "真实卡片形态（含 frameBody）不抛错");
    } finally {
      m.unmount();
    }
  });
});
