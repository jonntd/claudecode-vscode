/**
 * audit2-mrow-engine.test —— audit2 批次「MessageRow 引擎深层四处」修复钉死（先红后绿）。
 *
 * 修复项与原版锚点（restored/webview/index.pretty.js）：
 *   ① sae @275168 —— 原体 `{ output: OTt(oae(e), TTt), isErrored }`：
 *      output 是脱敏文本（oae @275166 content→text 拼接）再经 OTt @275278 按
 *      TTt=65536 截断；缺陷版直接透传原始 result 对象。
 *   ② aae @275173 —— 原体首参即 tool_use 内容对象（{id,name,input} 解构），
 *      `input: pLe(n, {chars: cIn=262144}, 0)`（pLe @275268 逐串截断、共享预算、
 *      深度 dIn=32 封顶 null），`output: i.output`（sae 文本）；ATt @275180 同首参。
 *      缺陷版读 block.content（实参已是内层 → TypeError / 字段恒 undefined）。
 *   ③ DTt @275187 —— 原体返回 `{name: use.tool||block.name, input: rae(s)?s:{},
 *      result: uIn(t,a)}`（uIn @275229 用修剪文本重建 content）；缺陷版返回
 *      `{input, output}`——缺 name/result 键。连锁：Xw block 须传 tool_use 内层
 *      （原体 @277521 block: r = t.content；@277527 MTt(r, te)），否则 renamed
 *      永不触发 / NTt usedBy 恒附加 / MTt 恒 null。MTt @275243 的 input 修剪是
 *      qN @192953（lodash pickBy：谓词真才保留键），非逐键 map 留 undefined。
 *   ④ kLn @277584 —— 原体 frame 用 xA @277664（IRt 滚动锚 ref + own 经 uy 的
 *      yRt 上下文透传 + Yw @276977 键入上报）；缺陷版本地 EngineToolResultSite
 *      无 ref、无 own 透传、键入上报为内联 stub。连带 Yw/wLe @276972/LW @276968/
 *      SRt @276989 1:1、La @178328 接 RWt @178337、NTt @275203 收尾 w0 全量
 *      （f 非空即 w0(flatMap)，w0 @185655 = [...new Set]）。
 *
 * 契约参照 audit-fixes.test.ts / engineSite.test.tsx：首行 import "./setup"；
 * kLn 走 useMemo 需在组件 render 内调用（SSR renderToStaticMarkup 即可，effect 不跑）；
 * Xw 集成用 createRoot+act 驱动 useEngineSite 的 render 应答。
 * 单文件跑法：
 *   cd restored && npx esbuild --bundle webview-src/test/audit2-mrow-engine.test.ts
 *     --platform=node --format=cjs --jsx=automatic --external:jsdom
 *     --outfile=audit2-mrow-engine.test.cjs && node --test audit2-mrow-engine.test.cjs
 *   （outfile 落 restored/ 仓库根，复验后删）
 */

import "./setup";

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import {
  sae,
  aae,
  ATt,
  DTt,
  MTt,
  uIn,
  OTt,
  oae,
  pLe,
  kLn,
  La,
  RWt,
  xA,
  Yw,
  Xw,
  type ChatMessage,
} from "../components/MessageRow";

/* DOM 构造器 / ResizeObserver 垫片（fae effect 期用；setup.ts 未注入） */
const __domWindow = (globalThis as unknown as { window: Window }).window as unknown as Record<string, unknown>;
for (const __key of ["HTMLElement", "KeyboardEvent", "Event"]) {
  const existing = globalThis as unknown as Record<string, unknown>;
  if (existing[__key] === undefined && __domWindow[__key] !== undefined) existing[__key] = __domWindow[__key];
}
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
if (typeof (globalThis as unknown as Record<string, unknown>).ResizeObserver === "undefined") {
  (globalThis as unknown as Record<string, unknown>).ResizeObserver = ResizeObserverStub;
}
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** OTt @275279 —— 截断标记原文 */
const CUT = "\n[Cut here: plugins change how this row is shown, and see no more of it]";

const siteHandlers = {
  onPress: () => {},
  onInput: () => Promise.resolve(true),
  inputsAnswered: () => ({ now: 0, whenAsked: 0 }),
  onSelect: () => {},
  onOpenUrl: () => {},
  owner: "ToolResult",
};

/** ① sae @275168 —— output 是 oae 文本 + OTt 截断；is_error→isErrored */
describe("sae @275168", () => {
  test("undefined → undefined；短文本原样；is_error 映射", () => {
    assert.equal(sae(undefined), undefined);
    assert.deepEqual(sae({ content: "hello" }), { output: "hello", isErrored: false });
    assert.equal(sae({ content: "x", is_error: true })?.isErrored, true);
    assert.equal(sae({ content: "x", is_error: false })?.isErrored, false);
  });
  test("oae：string content 直取；块数组拼接全部 text 块", () => {
    assert.equal(
      sae({ content: [{ type: "text", text: "a" }, { type: "image" }, { type: "text", text: "b" }] })?.output,
      "a\nb",
    );
    assert.equal(sae({ content: [] })?.output, "");
  });
  test("OTt：超 TTt=65536 截断且以截断标记收尾；总长恰为 65536", () => {
    const out = sae({ content: "x".repeat(70000) })?.output as string;
    assert.equal(out.length, 65536);
    assert.ok(out.endsWith(CUT));
    assert.ok(out.startsWith("x".repeat(65536 - CUT.length)));
    // 恰好 65536 → 原样（OTt: e.length <= t 直接返回）
    assert.equal(sae({ content: "x".repeat(65536) })?.output, "x".repeat(65536));
  });
});

/** ② aae @275173 / ATt @275180 —— 首参即 tool_use 内容对象 */
describe("aae @275173 / ATt @275180", () => {
  const inner = { type: "tool_use", id: "t1", name: "Bash", input: { cmd: "ls" } };
  test("基本形状：tool_use_id/tool 直取内层；output 取 resultProps.output 文本", () => {
    const r = aae(inner, { output: "text-out", isErrored: false }, true) as Record<string, unknown>;
    assert.deepEqual(r, {
      tool_use_id: "t1",
      tool: "Bash",
      input: { cmd: "ls" },
      isRunning: false, // 原体 isRunning = (i === void 0) && o —— result 已出席 → false
      isErrored: false,
      isInterrupted: false,
      output: "text-out",
    });
  });
  test("result 缺席/出席的 isRunning·isInterrupted·isErrored·output 分支", () => {
    const r2 = aae(inner, undefined, true) as Record<string, unknown>;
    assert.equal(r2.isRunning, true);
    assert.equal(r2.isInterrupted, false);
    assert.equal("output" in r2, false);
    const r3 = aae(inner, undefined, false) as Record<string, unknown>;
    assert.equal(r3.isRunning, false);
    assert.equal(r3.isInterrupted, true);
    const r4 = aae(inner, { output: "t", isErrored: true }, true) as Record<string, unknown>;
    assert.equal(r4.isRunning, false);
    assert.equal(r4.isInterrupted, false);
    assert.equal(r4.isErrored, true);
    assert.equal(r4.output, "t");
  });
  test("input 经 pLe 共享 262144 预算：前 4 串各 65536，第 5 串耗尽 → 空", () => {
    const big = {
      a: "a".repeat(70000),
      b: "b".repeat(70000),
      c: "c".repeat(70000),
      d: "d".repeat(70000),
      e: "e".repeat(70000),
    };
    const ti = (aae({ id: "t2", name: "X", input: big }, undefined, false) as { input: Record<string, string> }).input;
    assert.equal(ti.a.length, 65536);
    assert.ok(ti.a.endsWith(CUT));
    assert.equal(ti.b.length, 65536);
    assert.equal(ti.c.length, 65536);
    assert.equal(ti.d.length, 65536);
    assert.equal(ti.e, "");
  });
  test("pLe 深度封顶：第 33 层对象（深度 32）→ null", () => {
    let deep: Record<string, unknown> = { leaf: "L" };
    for (let i = 0; i < 32; i++) deep = { v: deep };
    let cur: unknown = (aae({ id: "d", name: "X", input: deep }, undefined, false) as { input: unknown }).input;
    for (let hop = 0; hop < 32; hop++) cur = (cur as { v: unknown }).v;
    assert.equal(cur, null);
  });
  test("ATt：tool_use_id/tool 直取内层并透传 resultProps（held 占位不截断）", () => {
    assert.deepEqual(ATt({ id: "t1", name: "Bash" }, { output: "o", isErrored: false }), {
      tool_use_id: "t1",
      tool: "Bash",
      output: "o",
      isErrored: false,
    });
  });
});

/** uIn @275229 —— DTt 的 result 重建依赖 */
describe("uIn @275229", () => {
  test("文本与结果一致 → 原样返回；否则重建 content", () => {
    const same = { content: "abc" };
    assert.equal(uIn(same, "abc"), same);
    assert.deepEqual(uIn({ content: "abc" }, "xyz"), { content: "xyz" });
  });
  test("非 text 块保留且修剪 text 前置（原体 filter(type!=='text') 后 text 恒前置）；content 无块 → 直接为文本", () => {
    const r2 = uIn({ content: [{ type: "text", text: "a" }, { type: "image", id: 1 }] }, "new");
    assert.deepEqual(r2.content, [{ type: "text", text: "new" }, { type: "image", id: 1 }]);
    assert.deepEqual(uIn({ content: undefined }, "t"), { content: "t" });
    // 无 text 块但有非 text 块：text 仍前置、非 text 保留
    assert.deepEqual(uIn({ content: [{ type: "image" }] }, "t"), {
      content: [{ type: "text", text: "t" }, { type: "image" }],
    });
  });
});

/** ③ DTt @275187 —— {name, input, result} 三键 */
describe("DTt @275187", () => {
  const block = { type: "tool_use", id: "t1", name: "Bash", input: { cmd: "ls" } };
  test("use 缺失：name=block.name，input=block.input（block 须为 tool_use 内容对象）", () => {
    const c0 = DTt({ block, result: undefined, askedInput: undefined, askedOutput: undefined, use: undefined, drawn: undefined });
    assert.equal(c0.name, "Bash");
    assert.deepEqual(c0.input, { cmd: "ls" });
    assert.equal(c0.result, undefined);
  });
  test("input：use.input 纯对象直取；非纯对象回落 askedInput；再非纯对象 → {}", () => {
    const c1 = DTt({ block, result: undefined, askedInput: { cmd: "asked" }, askedOutput: undefined, use: { tool: "Bash", input: [1, 2] }, drawn: undefined });
    assert.deepEqual(c1.input, { cmd: "asked" });
    const c2 = DTt({ block, result: undefined, askedInput: [1], askedOutput: undefined, use: { tool: "Bash", input: [1] }, drawn: undefined });
    assert.deepEqual(c2.input, {});
  });
  test("name：use.tool 非空字符串优先", () => {
    const c3 = DTt({ block, result: undefined, askedInput: undefined, askedOutput: undefined, use: { tool: "Renamed", input: { a: 1 } }, drawn: undefined });
    assert.equal(c3.name, "Renamed");
  });
  test("result：drawn.output（字符串且≠askedOutput）优先于 use.output → uIn 重建", () => {
    const result = { content: "raw" };
    // 原 content 为 string → uIn 的非 text 块清单为空 → content 直接为修剪文本
    const c4 = DTt({ block, result, askedInput: undefined, askedOutput: "asked", use: { tool: "Bash", output: "use-out" }, drawn: { output: "drawn-out" } });
    assert.deepEqual(c4.result, { content: "drawn-out" });
    // 无合格输出且 askedOutput === oae(result) → 原样
    const c5 = DTt({ block, result, askedInput: undefined, askedOutput: "raw", use: { tool: "Bash" }, drawn: undefined });
    assert.equal(c5.result, result);
    // 输出非字符串 → result 原样
    const c6 = DTt({ block, result, askedInput: undefined, askedOutput: undefined, use: undefined, drawn: undefined });
    assert.equal(c6.result, result);
    // askedOutput 为任意字符串 → uIn 用它重建（原 content 为 string → content 直接为重建文本）
    const c7 = DTt({ block, result, askedInput: undefined, askedOutput: "asked", use: { tool: "Bash" }, drawn: undefined });
    assert.deepEqual(c7.result, { content: "asked" });
  });
});

/** ③ 连锁 MTt @275243 —— qN（pickBy）修剪，非逐键 map 留 undefined */
describe("MTt @275243", () => {
  test("editedBy 未定义 → 原卡返回；name 变化 → null；否则按原 input 修剪键", () => {
    const block = { name: "Bash", input: { cmd: "ls", keep: 1 } };
    const untouched = { name: "Bash", input: { cmd: "ls" } };
    assert.equal(MTt(block, untouched), untouched);
    const card = { name: "Bash", input: { cmd: "ls", keep: 1, added: "x" }, editedBy: ["p1"], result: { content: "r" } };
    assert.deepEqual(MTt(block, card), { name: "Bash", input: { cmd: "ls", keep: 1 }, result: undefined });
    assert.equal(MTt(block, { ...card, name: "Other" }), null);
  });
});

/** 依赖符号钉死：OTt/La/RWt/oae/pLe */
describe("依赖符号 OTt @275278 / La @178328 / oae @275166 / pLe @275268", () => {
  test("OTt：预算内原样；超预算截断+标记", () => {
    assert.equal(OTt("hello", 100), "hello");
    assert.equal(OTt("x".repeat(65536), 65536), "x".repeat(65536));
    const out = OTt("x".repeat(70000), 65536);
    assert.equal(out.length, 65536);
    assert.ok(out.endsWith(CUT));
  });
  test("La：UTF-16 码点边界不切半代理对；截断结果经 RWt（原体 @178334 转写——utf16le 往返）", () => {
    const text = "a".repeat(5) + "\uD800" + "b".repeat(10);
    assert.equal(La(text, 6), "aaaaa"); // 切点落在高位代理上 → 回退一位
    assert.equal(La("abc", 100), "abc");
    // RWt = Buffer（Node）/AWt 分块（无 Buffer）utf16le 往返——本机 Node 实测孤代理原样保留
    const expectedRoundtrip = Buffer.from("\uD800ab", "utf16le").toString("utf16le");
    assert.equal(RWt("\uD800ab"), expectedRoundtrip);
    assert.equal(La("\uD800abc", 3), expectedRoundtrip);
    assert.equal(La("\uD800abc", 3), RWt("\uD800ab")); // La 截断路径恒经 RWt
  });
  test("oae：string 直取 / text 块拼接 / 空 content → 空", () => {
    assert.equal(oae({ content: "s" }), "s");
    assert.equal(oae({ content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }), "a\nb");
    assert.equal(oae({ content: [] }), "");
    assert.equal(oae({ content: undefined }), "");
  });
  test("pLe：字符串按 min(TTt, 预算) 截断并扣减预算；数组逐项；对象逐键", () => {
    const budget = { chars: 100000 };
    assert.equal(pLe("x".repeat(200), budget, 0), "x".repeat(200));
    assert.equal(budget.chars, 99800);
    const budget2 = { chars: 100 };
    const arr = pLe(["a", "b"], budget2, 0) as unknown[];
    assert.deepEqual(arr, ["a", "b"]);
    assert.equal(budget2.chars, 98);
    const budget3 = { chars: 100 };
    const obj = pLe({ k: "v" }, budget3, 0) as Record<string, unknown>;
    assert.deepEqual(obj, { k: "v" });
    assert.equal(budget3.chars, 99);
    // 非字符串/对象原样
    assert.equal(pLe(42, budget3, 0), 42);
    assert.equal(pLe(null, budget3, 0), null);
  });
});

/** ④ kLn @277584 —— frame 走 xA @277664（own 经 uy 透传） */
describe("kLn frame @277584", () => {
  function KLnProbe({ o, own }: { o: Record<string, unknown>; own: ReactNode }): ReactNode {
    const card = kLn(o as never) as { frameBody?: (n: ReactNode) => ReactNode } | undefined;
    return createElement(Fragment, null, card === undefined ? null : (card.frameBody?.(own) ?? null));
  }
  const kLnBase = {
    store: { noteInput: () => {}, isHoldingCards: () => false },
    block: { type: "tool_use", id: "t1", name: "Bash", input: {} },
    result: undefined,
    isResultHeld: false,
    askedInput: undefined,
    askedOutput: undefined,
    use: undefined,
    drawn: undefined,
    usedBy: undefined,
    drawnBy: undefined,
    treeBy: ["p1"],
    handlers: siteHandlers,
  };
  test("树含 engine 引用：data-engine-site=ToolResult + 树文本渲染 + own 透传（data-engine-own）", () => {
    const tree = { type: "fragment", children: ["engine text", { type: "engine" }] };
    const html = renderToStaticMarkup(
      createElement(KLnProbe, {
        o: { ...kLnBase, tree },
        own: createElement("b", null, "own-here"),
      }),
    );
    assert.match(html, /data-engine-site="ToolResult"/);
    assert.match(html, /engine text/);
    assert.match(html, /data-engine-own=""/); // own 经 yRt 上下文透传进引擎树
    assert.match(html, />own-here</);
  });
  test("use/drawn/tree 皆空且结果未持有 → undefined（走自有渲染）", () => {
    const html = renderToStaticMarkup(
      createElement(KLnProbe, {
        o: { ...kLnBase, tree: null },
        own: createElement("b", null, "own-here"),
      }),
    );
    assert.equal(html, "");
  });
  test("树被截断（cut+hasLeftOut）：frameBody 并列保留自有体与引擎帧", () => {
    const cutTree = { type: "cut", limit: "2000 elements", hasLeftOut: true };
    const html = renderToStaticMarkup(
      createElement(KLnProbe, {
        o: { ...kLnBase, tree: cutTree },
        own: createElement("b", null, "own-here"),
      }),
    );
    assert.match(html, />own-here</); // own 先于引擎帧
    assert.match(html, /data-engine-site="ToolResult"/);
    assert.match(html, /Drawing cut at this panel/);
  });
});

/** ④ 连带 xA/Yw @277664/@276977 —— 键入上报语义 */
describe("xA/Yw @277664/@276977", () => {
  test("修饰键不上报；普通键上报 noteInput(false)；Escape 持卡时 preventDefault；own 区内事件不上报", () => {
    const notes: boolean[] = [];
    const store = {
      noteInput: (isOwn: boolean) => notes.push(isOwn),
      isHoldingCards: () => true,
    };
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const tree = { type: "fragment", children: ["t", { type: "engine" }] };
    act(() => {
      root.render(
        createElement(xA, {
          store: store as never,
          component: "ToolResult",
          plugins: ["p1"],
          tree,
          own: createElement("div", { "data-own-content": "" }, "own"),
          handlers: siteHandlers,
        }) as ReactNode,
      );
    });
    const site = container.querySelector('[data-engine-site="ToolResult"]') as HTMLElement;
    assert.ok(site, "站点容器存在");
    const KeyboardEventCtor = (globalThis as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent;
    // 修饰键 Shift → 不上报
    site.dispatchEvent(new KeyboardEventCtor("keydown", { key: "Shift", bubbles: true, cancelable: true }));
    assert.equal(notes.length, 0);
    // 普通键 → 上报 noteInput(false)
    site.dispatchEvent(new KeyboardEventCtor("keydown", { key: "a", bubbles: true, cancelable: true }));
    assert.deepEqual(notes, [false]);
    // Escape + 持卡 → preventDefault 且不上报
    const esc = new KeyboardEventCtor("keydown", { key: "Escape", bubbles: true, cancelable: true });
    site.dispatchEvent(esc);
    assert.equal(notes.length, 1);
    assert.equal(esc.defaultPrevented, true);
    // own 区内（[data-engine-own]）键入 → 不上报
    const ownZone = container.querySelector("[data-engine-own]") as HTMLElement;
    assert.ok(ownZone, "own 槽存在");
    ownZone.dispatchEvent(new KeyboardEventCtor("keydown", { key: "a", bubbles: true, cancelable: true }));
    assert.equal(notes.length, 1);
    root.unmount();
    container.remove();
  });
});

/** ③ 端到端：Xw 把 tool_use 内容对象传给 kLn/MTt → card.name 生效 → renamed 触发 */
describe("Xw block=tool_use 内层（原体 @277521/@277527）", () => {
  function makeStore(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
    return {
      available: { value: true },
      lastMeasuredViewport: { columns: 80, rows: 24 },
      mayAsk: () => true,
      rowStanding: () => "free",
      epochFor: () => "e1",
      render: (req: { component: string; props: unknown }) => {
        if (req.component === "ToolUse") {
          const asked = req.props as { input: unknown };
          return Promise.resolve({ hooked: true, tree: null, props: { tool: "Xed-Bash", input: asked.input }, drawnBy: ["p1"] });
        }
        return Promise.resolve({ hooked: true, tree: null, props: { output: "plugin text" }, drawnBy: ["p2"] });
      },
      isUnhooked: () => false,
      noteShown: () => {},
      press: () => {},
      input: () => Promise.resolve(true),
      select: () => {},
      noteInput: () => {},
      isHoldingCards: () => false,
      noteUnoffered: () => {},
      noteShownCall: () => {},
      shownCallOf: () => undefined,
      ...overrides,
    };
  }
  test("引擎应答改写 tool 名 → card.name=Xed-Bash → renamed 触发", async () => {
    const flights: Array<Promise<unknown>> = [];
    const store = makeStore({
      render: (req: { component: string; props: unknown }) => {
        const response =
          req.component === "ToolUse"
            ? { hooked: true, tree: null, props: { tool: "Xed-Bash", input: (req.props as { input: unknown }).input }, drawnBy: ["p1"] }
            : { hooked: true, tree: null, props: { output: "plugin text" }, drawnBy: ["p2"] };
        const flight = Promise.resolve(response);
        flights.push(flight);
        return flight;
      },
    });
    const content = {
      content: { type: "tool_use", id: "t1", name: "Bash", input: { cmd: "ls" } },
      toolResult: { value: { content: "raw result" } },
    };
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const Probe = ({ info }: { info: Record<string, unknown> }): ReactNode =>
      createElement("div", {
        "data-renamed": String(info.renamed),
        "data-cardname": String((info.card as { name?: string } | undefined)?.name),
      });
    let captured: Record<string, unknown> | undefined;
    await act(async () => {
      root.render(
        createElement(Xw as never, {
          store: store as never,
          content: content as never,
          isRunning: false,
          onOpenUrl: () => {},
          children: (info: Record<string, unknown>) => {
            captured = info;
            return createElement(Probe, { info }) as ReactNode;
          },
        }),
      );
    });
    // render 应答（store.render promise）在 effect 中落定 → setState 在 act 内冲刷完毕
    for (let i = 0; i < 6 && (captured as { card?: { name?: string } } | undefined)?.card?.name !== "Xed-Bash"; i++) {
      await act(async () => {
        await Promise.all(flights).catch(() => {});
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        await Promise.resolve();
      });
    }
    const info = captured as { renamed?: string; card?: { name?: string } } | undefined;
    assert.ok(info, "children 回调被调用");
    assert.equal(info.card?.name, "Xed-Bash");
    assert.equal(info.renamed, "Xed-Bash");
    root.unmount();
    container.remove();
  });
});

/* ChatMessage 仅作编译期引用（保持与被测模块的类型耦合） */
void (0 as unknown as ChatMessage | undefined);
