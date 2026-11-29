/**
 * audit2-contentblock.test —— audit2 批次「内容块」修复钉死（先红后绿）。
 *
 * 修复项与原版锚点（restored/webview/index.pretty.js）：
 *   ① xR 错误边界失败态（高）——原体 xR @254989-255012 + ewn @255014-255030：
 *       失败时渲染 ewn 错误卡（Nw.contentError 内容区 + sH 20px 警告三角
 *       图标 @254878 + h2 aria-level=6 "Something went wrong" + p
 *       "Re-launch the extension to continue." + G_ 排障链接 @254982 +
 *       p>code ["Error rendering content: ", message || "Unknown"]）；
 *       重置条件含 prevState.hasError 检查 + Object.is(prev.resetKey,
 *       resetKey)；componentDidCatch = console.error("Error rendering
 *       content:", e, t) + props.onError?.()。缺陷版 failed→return null
 *       静默吞错，且重置条件缺 prevState 检查、用 !== 而非 Object.is。
 *   ② tool_result 嵌套递归（高）——原体 @269779-269789：数组每块
 *       m(z7, {...}, d) 经 z7 @269706 → F9n memo @269709（ju=React.memo）
 *       + 独立 xR 边界（resetKey = engineCard ?? version，嵌套块无
 *       engineCard → content.version，原体 new ca(c) 的 version getter
 *       @186770 返回 revision=0）。缺陷版直接递归 ContentBlockInner，
 *       单块崩 → 整个 tool_result 子树被顶层边界替换。
 *   ③ AEt mention 芯片 ——原体 AEt @266672-266673：
 *       m("span", { dir: "auto", children: F7n(e, t) })。F7n @266684
 *       把 @path 渲染成 mentionChip_uq5aLg 芯片（title "Open ${c}"、
 *       role=button、tabIndex=0、点击/回车 → fileOpener.open(p, f)）。
 *       缺陷版 AEt 是纯文本 span，@mention 不芯片化、不可点击。
 *   ④ pEt className ——原体 @266215-266217：两分支均带 className，
 *       着色分支 k("code", { className: e, children: [...] })。缺陷版
 *       着色分支漏 className → monaco 着色 code 丢 language-<x> 类。
 *
 * 契约参照 audit-fixes.test.ts / audit2-toolcard.test.ts：首行
 * import "./setup"（jsdom 全局 + useSignals no-op 垫片）；createRoot 真挂载
 * + flush；单文件跑法：
 *   esbuild --bundle webview-src/test/audit2-contentblock.test.ts
 *     --platform=node --format=cjs --jsx=automatic --external:jsdom
 *     --outfile=audit2-contentblock.test.cjs （outfile 落 restored/ 仓库根）
 *   node --test audit2-contentblock.test.cjs
 */

import "./setup";

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { createRoot, type Root } from "react-dom/client";
import { createElement as h, type ReactNode } from "react";

import { ContentBlock, type MessageBlock } from "../components/ContentBlock";
import { MarkdownIc, wireCodeColorizer } from "../components/MarkdownRenderer";

// overlay/Dialog 卸载清理用裸 HTMLElement instanceof（setup.ts 未注入 DOM 构造器），
// 与 audit2-toolcard.test.ts 同款：从 jsdom window 补挂，不覆盖已有值
const gGlobals = globalThis as unknown as Record<string, unknown>;
const J = window as unknown as Record<string, unknown>;
for (const ctor of ["HTMLElement", "Element", "Node", "KeyboardEvent", "MouseEvent"]) {
  if (!(ctor in gGlobals)) {
    Object.defineProperty(gGlobals, ctor, { value: J[ctor], writable: true, configurable: true });
  }
}

/** HostContext 最小形态（openURL/host/fileOpener/focusViewEnabled 为必需键） */
function makeCtx(fileOpen?: (path: string, loc: unknown) => void): never {
  return {
    openURL: () => {},
    host: "test",
    focusViewEnabled: false,
    fileOpener: { open: fileOpen ?? (() => {}) },
  } as never;
}

const flush = () => new Promise<void>((r) => setTimeout(r, 60));

/** 轮询直到断言通过或超时（着色是异步链：微任务队列 + Promise + 重渲染） */
async function until(fn: () => boolean, tries = 20): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (fn()) return;
    await flush();
  }
  if (!fn()) throw new Error("until: 条件未在超时前达成");
}

/** createRoot 真挂载；返回可续渲容器（rerender 复用同一 root，对齐 componentDidUpdate 触发） */
async function mount(node: ReactNode): Promise<{
  container: HTMLElement;
  root: Root;
  rerender: (next: ReactNode) => Promise<void>;
  html: () => string;
  text: () => string;
  unmount: () => void;
}> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(node);
  await flush();
  return {
    container,
    root,
    rerender: async (next: ReactNode) => {
      root.render(next);
      await flush();
    },
    html: () => container.innerHTML,
    text: () => container.textContent ?? "",
    unmount: () => {
      root.unmount();
      container.remove();
    },
  };
}

const CONTENT_ERROR = "contentError_uq5aLg";
const MENTION_CHIP = "mentionChip_uq5aLg";

/* ------------------------------------------------------------------ */
/* ① xR 错误卡渲染（原体 xR @254989 + ewn @255014）                      */
/* ------------------------------------------------------------------ */

describe("audit2-① xR 失败态渲染 ewn 错误卡", () => {
  test("子树抛错 → contentError 卡：警告三角 + h2 aria-level=6 + 重启提示 + 排障链接 + code 消息", async () => {
    const boom = {
      content: {
        type: "text",
        get text(): string {
          throw new Error("boom-top");
        },
      },
      version: 1,
    } as unknown as MessageBlock;
    const view = await mount(h(ContentBlock, { content: boom, context: makeCtx(), plainText: true }));
    try {
      const card = view.container.querySelector(`.${CONTENT_ERROR}`);
      assert.ok(card, "失败态应渲染 .contentError_uq5aLg 卡而非静默 null");
      // h2 aria-level=6 "Something went wrong"
      const h2 = card!.querySelector("h2");
      assert.ok(h2, "错误卡含 h2");
      assert.equal(h2!.getAttribute("aria-level"), "6");
      assert.equal(h2!.textContent, "Something went wrong");
      // p "Re-launch the extension to continue."
      const ps = Array.from(card!.querySelectorAll("p")).map((p) => p.textContent ?? "");
      assert.ok(
        ps.includes("Re-launch the extension to continue."),
        `含重启提示，实际 p 集合: ${JSON.stringify(ps)}`,
      );
      // G_ 排障链接 @254982
      const link = card!.querySelector("a");
      assert.ok(link, "错误卡含排障链接");
      assert.equal(link!.getAttribute("href"), "https://code.claude.com/docs/en/vs-code#troubleshooting");
      assert.equal(link!.textContent, "Troubleshooting resources");
      // p>code ["Error rendering content: ", message || "Unknown"]
      const code = card!.querySelector("code");
      assert.ok(code, "错误卡含 code 消息");
      assert.equal(code!.textContent, "Error rendering content: boom-top");
    } finally {
      view.unmount();
    }
  });

  test("message 为空串 → code 回退 'Unknown'（e || 'Unknown'）", async () => {
    const boom = {
      content: {
        type: "text",
        get text(): string {
          throw new Error(); // message === ""
        },
      },
      version: 1,
    } as unknown as MessageBlock;
    const view = await mount(h(ContentBlock, { content: boom, context: makeCtx(), plainText: true }));
    try {
      const code = view.container.querySelector(`.${CONTENT_ERROR} code`);
      assert.ok(code, "错误卡存在");
      assert.equal(code!.textContent, "Error rendering content: Unknown");
    } finally {
      view.unmount();
    }
  });

  test("componentDidCatch 以 'Error rendering content:' 首参记日志（原体 @254997-254998）", async () => {
    const origError = console.error;
    const errs: unknown[][] = [];
    console.error = ((...a: unknown[]) => {
      errs.push(a);
    }) as typeof console.error;
    const boom = {
      content: {
        type: "text",
        get text(): string {
          throw new Error("logged");
        },
      },
      version: 1,
    } as unknown as MessageBlock;
    try {
      const view = await mount(h(ContentBlock, { content: boom, context: makeCtx(), plainText: true }));
      view.unmount();
    } finally {
      console.error = origError;
    }
    assert.ok(
      errs.some((a) => a[0] === "Error rendering content:"),
      `componentDidCatch 首参应为 'Error rendering content:'，实际: ${JSON.stringify(errs.map((e) => e[0]))}`,
    );
  });
});

/* ------------------------------------------------------------------ */
/* ①b xR 重置条件：prevState.hasError 检查 + Object.is（原体 @255000-255006） */
/* ------------------------------------------------------------------ */

describe("audit2-①b xR 重置条件（prevState 检查 + Object.is）", () => {
  test("resetKey 变化 → 边界重置，子树恢复渲染", async () => {
    let armed = false;
    const makeBlock = (version: number): MessageBlock =>
      ({
        content: {
          type: "text",
          get text(): string {
            if (armed) throw new Error("reset-boom");
            return "recovered-text";
          },
        },
        version,
      }) as unknown as MessageBlock;
    const view = await mount(h(ContentBlock, { content: makeBlock(1), context: makeCtx(), plainText: true }));
    try {
      assert.equal(view.text(), "recovered-text");
      // version 1→2 且子树开始抛错：首次出错，prevState.hasError=false → 不重置，错误卡直接呈现
      armed = true;
      await view.rerender(h(ContentBlock, { content: makeBlock(2), context: makeCtx(), plainText: true }));
      assert.ok(view.container.querySelector(`.${CONTENT_ERROR}`), "抛错后呈错误卡");
      // version 2→3 且子树恢复：hasError && prevState.hasError && !Object.is(2,3) → 重置
      armed = false;
      await view.rerender(h(ContentBlock, { content: makeBlock(3), context: makeCtx(), plainText: true }));
      assert.ok(!view.container.querySelector(`.${CONTENT_ERROR}`), "resetKey 变化后重置");
      assert.equal(view.text(), "recovered-text", "重置后子树恢复渲染");
    } finally {
      view.unmount();
    }
  });

  test("prevState.hasError=false 的首次出错提交不触发重置（缺失该检查会多抛一轮）", async () => {
    // React 出错时会整轮重试渲染：一个错误周期 = 固定次数的子树渲染尝试。
    // 基线 = 单次挂载只经历一个周期；"首次出错与 resetKey 变化同批"若被
    // 缺失 prevState 检查的版本重置，会多经历一整轮周期 → 读数 ≥ 2×基线。
    const cycle = (counter: { reads: number }) => ({
      content: {
        type: "text",
        get text(): string {
          counter.reads++;
          throw new Error("ps-boom");
        },
      },
    });
    const mkCalm = (version: number, counter: { reads: number }): MessageBlock =>
      ({
        content: {
          type: "text",
          get text(): string {
            counter.reads++;
            return "calm";
          },
        },
        version,
      }) as unknown as MessageBlock;
    const mkBoom = (version: number, counter: { reads: number }): MessageBlock =>
      ({ ...cycle(counter), version }) as unknown as MessageBlock;
    // 基线：挂载即抛错 → 恰一个错误周期
    const base = { reads: 0 };
    const baseView = await mount(h(ContentBlock, { content: mkBoom(1, base), context: makeCtx(), plainText: true }));
    baseView.unmount();
    assert.ok(base.reads >= 1, `基线周期应至少抛一次，实际 ${base.reads}`);
    // 场景：mount calm(v1) → rerender boom(v2)：首次出错与 key 变化同批
    const b = { reads: 0 };
    const view = await mount(h(ContentBlock, { content: mkCalm(1, b), context: makeCtx(), plainText: true }));
    try {
      assert.equal(view.text(), "calm");
      await view.rerender(h(ContentBlock, { content: mkBoom(2, b), context: makeCtx(), plainText: true }));
      assert.ok(view.container.querySelector(`.${CONTENT_ERROR}`), "呈错误卡");
      // b.reads = calm 挂载的 1 次读 + boom 重渲的恰一个错误周期（base.reads）；
      // 缺 prevState 检查的版本会在该提交里重置 → 多一整轮周期（实测 9 vs 5）
      assert.equal(
        b.reads,
        base.reads + 1,
        `首次出错提交不应重置重抛（原体含 prevState 检查）：期望 1 次 calm 读 + 1 轮周期(${base.reads})，实际 ${b.reads}`,
      );
    } finally {
      view.unmount();
    }
  });

  test("Object.is(NaN, NaN) === true → 同 NaN resetKey 不重置（用 !== 会误重置）", async () => {
    let armed = true;
    const makeBlock = (ok: boolean): MessageBlock =>
      ({
        content: {
          type: "text",
          get text(): string {
            if (armed) throw new Error("nan-boom");
            return "nan-ok";
          },
        },
      }) as unknown as MessageBlock;
    // engineCard=NaN 作 resetKey（嵌套 z7 无 engineCard，这里直接给顶层）
    const view = await mount(
      h(ContentBlock, { content: makeBlock(false), context: makeCtx(), plainText: true, engineCard: NaN }),
    );
    try {
      assert.ok(view.container.querySelector(`.${CONTENT_ERROR}`), "初始抛错 → 错误卡");
      armed = false;
      // context 换新对象强制 memo 重渲；engineCard 仍为 NaN —— Object.is(NaN,NaN)=true → 不重置
      await view.rerender(
        h(ContentBlock, { content: makeBlock(false), context: makeCtx(), plainText: true, engineCard: NaN }),
      );
      assert.ok(view.container.querySelector(`.${CONTENT_ERROR}`), "NaN===NaN(Object.is) 不重置，错误卡仍在");
      assert.ok(!view.text().includes("nan-ok"), "不应恢复渲染子树");
    } finally {
      view.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ② tool_result 嵌套：每块独立 memo + 边界（原体 @269779-269789）        */
/* ------------------------------------------------------------------ */

describe("audit2-② tool_result 数组逐块走 z7→F9n memo + 独立 xR 边界", () => {
  test("单块崩溃只替换该块为错误卡，兄弟块与 tool_result 容器存活", async () => {
    const blocks = [
      { type: "text", text: "ok-block" },
      {
        type: "text",
        get text(): string {
          throw new Error("block2-boom");
        },
      },
    ];
    const content = {
      content: { type: "tool_result", content: blocks },
      version: 1,
    } as unknown as MessageBlock;
    const view = await mount(h(ContentBlock, { content, context: makeCtx() }));
    try {
      const tr = view.container.querySelector(".toolResult_uq5aLg");
      assert.ok(tr, "tool_result 容器存活（未被顶层边界整体替换）");
      // 兄弟块存活
      assert.ok(view.text().includes("ok-block"), `兄弟块应存活，实际: ${view.text()}`);
      // 崩溃块 → 恰好一张错误卡，且在 tool_result 容器内部
      const cards = view.container.querySelectorAll(`.${CONTENT_ERROR}`);
      assert.equal(cards.length, 1, `恰好一张错误卡，实际 ${cards.length}`);
      assert.ok(view.container.querySelector(".toolResult_uq5aLg .contentError_uq5aLg"), "错误卡位于 tool_result 内");
      assert.ok(
        cards[0]!.querySelector("code")!.textContent!.includes("Error rendering content: block2-boom"),
        "错误卡携带该块的崩溃消息",
      );
    } finally {
      view.unmount();
    }
  });

  test("嵌套块经 z7 透传 content.version 作 resetKey（new ca(c) revision=0 → resetKey 0）", async () => {
    // 原体嵌套 z7 @269706: m(F9n, { ...e, version: e.content.version })；
    // new ca(c) 的 version getter @186770 返回 revision=0 —— 嵌套边界 resetKey=0。
    // 可观测面：嵌套块渲染正常 + 崩溃块错误卡 resetKey 无碍呈现。
    const blocks = [
      { type: "text", text: "nested-ok" },
      {
        type: "text",
        get text(): string {
          throw new Error("nested-boom");
        },
      },
    ];
    const content = {
      content: { type: "tool_result", content: blocks },
      version: 7,
    } as unknown as MessageBlock;
    const view = await mount(h(ContentBlock, { content: content, context: makeCtx(), plainText: true }));
    try {
      assert.ok(view.text().includes("nested-ok"), "首块正常");
      const card = view.container.querySelector(".toolResult_uq5aLg .contentError_uq5aLg");
      assert.ok(card, "第二块独立边界替换为错误卡");
    } finally {
      view.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ③ AEt @mention 芯片（原体 @266672 + F7n @266684 复用）                */
/* ------------------------------------------------------------------ */

describe("audit2-③ AEt 纯文本经 F7n 芯片化 @mention", () => {
  test("@path → span[dir=auto] 内 mentionChip 芯片，点击/回车 → fileOpener.open(path, undefined)", async () => {
    const calls: Array<[string, unknown]> = [];
    const ctx = makeCtx((path, loc) => calls.push([path, loc]));
    const content = {
      content: { type: "text", text: "see @src/app.ts for details" },
      version: 1,
    } as unknown as MessageBlock;
    const view = await mount(h(ContentBlock, { content, context: ctx, plainText: true }));
    try {
      const auto = view.container.querySelector("span[dir='auto']");
      assert.ok(auto, "AEt 渲染 span[dir=auto]");
      const chip = auto!.querySelector(`.${MENTION_CHIP}`);
      assert.ok(chip, "@mention 应芯片化（原体 F7n）");
      assert.equal(chip!.getAttribute("title"), "Open src/app.ts", 'title = "Open " + 去主体路径');
      assert.equal(chip!.getAttribute("role"), "button");
      assert.equal(chip!.getAttribute("tabindex"), "0");
      assert.equal(chip!.textContent, "@src/app.ts");
      // 芯片外的正文保留
      assert.ok(view.text().includes("see ") && view.text().includes(" for details"), "前后正文保留");
      // 点击 → fileOpener.open("src/app.ts", undefined)
      chip!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
      await flush();
      assert.deepEqual(calls, [["src/app.ts", undefined]]);
      // 回车 → 同样打开
      chip!.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await flush();
      assert.equal(calls.length, 2, "回车同样触发 open");
    } finally {
      view.unmount();
    }
  });

  test("非路径 @token（无 / . ~）不芯片化（原体 O7n @266675）", async () => {
    const content = {
      content: { type: "text", text: "@justword plain" },
      version: 1,
    } as unknown as MessageBlock;
    const view = await mount(h(ContentBlock, { content: content, context: makeCtx(), plainText: true }));
    try {
      assert.ok(!view.container.querySelector(`.${MENTION_CHIP}`), "非路径 @token 不芯片化");
      assert.equal(view.text(), "@justword plain");
    } finally {
      view.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ④ pEt 着色分支补 className（原体 @266215-266217）                     */
/* ------------------------------------------------------------------ */

describe("audit2-④ pEt 着色分支 code 带 className", () => {
  test("monaco 着色结果的 <code> 保留 language-<x> className", async () => {
    // 伪 monaco：colorize 返回 mtk2 类 token（渲染为 span.mtk2，证明走进了着色分支）
    (globalThis as unknown as Record<string, unknown>).gh = {
      editor: {
        // rEt @265795 解析形状：非空行 → <span><span class="mtkN">text</span></span><br/>，
        // 空行 → J8t "<span><span></span></span><br/>"；按真实 source 构造（fence 值尾随 \n 有无皆可解析）
        colorize: (source: string, _lang: string) =>
          Promise.resolve(
            source
              .split("\n")
              .map((line) =>
                line === ""
                  ? "<span><span></span></span><br/>"
                  : `<span><span class="mtk2">${line}</span></span><br/>`,
              )
              .join(""),
          ),
        setTheme: () => {},
      },
      languages: { getLanguages: () => [{ id: "javascript" }] },
    };
    // f7n @266308 —— isCodeColored 需 host==="vscode" + codeColorsEnabled + monaco 接线
    const vscodeCtx = {
      openURL: () => {},
      host: "vscode",
      focusViewEnabled: false,
      fileOpener: { open: () => {} },
      codeColorsEnabled: true,
    } as never;
    try {
      wireCodeColorizer();
      const content = "```javascript\nabc\n```";
      const view = await mount(h(MarkdownIc, { content, context: vscodeCtx }));
      try {
        let coloredSpan: Element | null = null;
        await until(() => {
          coloredSpan = view.container.querySelector("code span.mtk2");
          return coloredSpan !== null;
        });
        assert.ok(coloredSpan, "着色分支已触发（span.mtk2 来自 rEt 解析的 token）");
        const codeEl = (coloredSpan as Element).closest("code");
        assert.ok(codeEl, "token 位于 code 内");
        assert.equal(
          codeEl!.className,
          "language-javascript",
          `着色分支 code 应带 className（原体 @266216），实际: "${codeEl!.className}"`,
        );
      } finally {
        view.unmount();
      }
    } finally {
      delete (globalThis as unknown as Record<string, unknown>).gh;
    }
  });
});
