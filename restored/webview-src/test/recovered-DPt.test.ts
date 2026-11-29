/**
 * recovered-DPt.test —— 语义钉死:DPt review 上行横幅
 * (原 restored/webview/index.pretty.js @295543-295816,函数头;
 *  placeholders.tsx:4120 注的 @295510 有偏,真实锚 295543)。
 *
 * 期望值全部运行时机器提取自原版(与 recovered-MilestoneToastPopover.test 同法):
 *   - rr 样式表取自 295528-295542 → 与 styles.ts 的 rateDialog 逐键比对
 *   - ZMn 取自 295501-295507 → 与 RPt() 深比对
 *   - XMn/QMn/APt/c7e/p7e 的 svg path d 逐字提取并与导出组件渲染产物比对
 *   - 评审页 URL / 各态文案 / step 取值取自 DPt 函数体(295543-295816)字面量
 * 交互断言用 jsdom + react act(与 recovered-Popover.test 同法)钉死状态机:
 *   选星 → ask/feedback;hover 填充链;Sure! → review;Write review → openURL +
 *   thanks;Give feedback → openFeedbackDialog,onSent → thanks;Close 的 step
 *   推断链(u 落点 > 当前态 > "x-dismissed");shown 埋点只发一次;500ms 过渡遮罩。
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 * esbuild 打包(jsx automatic,external jsdom)后 node --test。
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import { rateDialog } from "../styles";
import {
  APt,
  DPt,
  QMn,
  RPt,
  XMn,
  c7e,
  p7e,
  type DPtProps,
  type ReviewUpsellBannerContext,
  type ReviewUpsellBannerSession,
} from "../components/recovered/DPt";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* ---------------- 原版机器提取 ---------------- */

/** 从 cwd 向上逐级找仓库文件(套门与独立运行均以仓库根或子目录为 cwd) */
function repoPath(rel: string): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    const p = join(dir, rel);
    if (existsSync(p)) return p;
    dir = dirname(dir);
  }
  return rel; // 让 readFileSync 自己抛错并暴露 cwd
}

function prettyLines(): string[] {
  return readFileSync(repoPath("webview/index.pretty.js"), "utf8").split("\n");
}

/** 机器提取:rr 样式块(原 295528-295542)key→类名(含 key 顺序) */
function originalRr(): [string, string][] {
  const block = prettyLines().slice(295527, 295542).join("\n");
  assert.match(block, /^var rr = \{/, "锚点行 295528 必须是 var rr = {");
  return [...block.matchAll(/(\w+): "(\w+_\w+)"/g)].map(([, k, v]) => [k, v]);
}

/** 机器提取:ZMn(原 295501-295507)全部数值字段 */
function originalZmn(): Record<string, number> {
  const block = prettyLines().slice(295500, 295507).join("\n");
  assert.match(block, /var ZMn = \{/, "锚点行 295501 必须是 var ZMn = {");
  const out: Record<string, number> = {};
  for (const [, k, v] of block.matchAll(/(\w+): (\d+)/g)) out[k] = Number(v);
  return out;
}

/** 机器提取:某行区间内第一个 svg path d 属性值 */
function originalSvgD(startLine: number, endLine: number, label: string): string {
  const lines = prettyLines();
  for (let j = startLine - 1; j < endLine; j++) {
    const m = lines[j].match(/d: "([^"]+)"/);
    if (m) return m[1];
  }
  assert.fail(`${label}(${startLine}-${endLine}) 内未找到 d: 属性`);
}

/** 机器提取:DPt 函数体(295543-295816) */
function dptBody(): string {
  const body = prettyLines().slice(295542, 295816).join("\n");
  assert.match(body, /^function DPt\(/, "锚点行 295543 必须是 function DPt(");
  return body;
}

/** 机器提取:函数体内出现过的字符串字面量(去引号;无则 fail) */
function literalInBody(pattern: string): string {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = dptBody().match(new RegExp('"' + escaped + '"'));
  assert.ok(m, `原版函数体内未找到字面量 ${JSON.stringify(pattern)}`);
  return m[0].slice(1, -1);
}

/* ---------------- 测试桩(记录数组挂在桩对象上,便于断言) ---------------- */

type Dismissal = { stars?: number; lastModified: number; step: string };
type FeedbackCall = { source: string; options: { onSent: () => void } };
type EventRecord = { name: string; data?: Record<string, unknown> };

type StubSession = ReviewUpsellBannerSession & {
  __events: EventRecord[];
  __feedbacks: FeedbackCall[];
};

type StubContext = ReviewUpsellBannerContext & {
  __dismissals: Dismissal[];
  __urls: (string | undefined)[];
};

function makeSession(): StubSession {
  const session: StubSession = {
    __events: [],
    __feedbacks: [],
    logEvent: (name, data) => session.__events.push({ name, data }),
    openFeedbackDialog: (source, options) => session.__feedbacks.push({ source, options }),
  };
  return session;
}

function makeContext(marketplaceType = "vscode"): StubContext {
  const ctx: StubContext = {
    __dismissals: [],
    __urls: [],
    marketplaceType,
    dismissReviewUpsellBanner: (options) => ctx.__dismissals.push(options),
    openURL: (url) => ctx.__urls.push(url),
  };
  return ctx;
}

/* ---------------- 挂载工具 ---------------- */

type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  /** 根 div(rating/ask/review/feedback/thanks 的外层) */
  banner: () => HTMLElement | null;
  text: () => string;
  query: (sel: string) => Element | null;
  click: (el: Element) => void;
  hover: (el: Element) => void;
  unhover: (el: Element) => void;
  starButtons: () => HTMLButtonElement[];
  buttonWithText: (text: string) => HTMLButtonElement;
  /** 等过 500ms 过渡(须包在 act 内,避免 act 环境告警) */
  settleTransitions: () => Promise<void>;
};

function mountDPt(props: Partial<DPtProps> = {}): Mount & { stubs: { session: StubSession; context: StubContext } } {
  const session = (props.session as StubSession | undefined) ?? makeSession();
  const context = (props.context as StubContext | undefined) ?? makeContext(props.context ? undefined : "vscode");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(DPt, {
        context,
        session,
        otherPopupsVisible: false,
        ...props,
      }),
    );
  });
  return {
    root,
    container,
    stubs: { session, context },
    banner: () => container.firstElementChild as HTMLElement | null,
    text: () => (container.firstElementChild as HTMLElement | null)?.textContent ?? "",
    query: (sel) => container.querySelector(sel),
    click: (el) =>
      act(() => {
        el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
      }),
    hover: (el) =>
      act(() => {
        el.dispatchEvent(new window.MouseEvent("mouseover", { bubbles: true }));
      }),
    unhover: (el) =>
      act(() => {
        el.dispatchEvent(new window.MouseEvent("mouseout", { bubbles: true }));
      }),
    starButtons: () =>
      [...container.querySelectorAll(`.${rateDialog.starButton}`)] as HTMLButtonElement[],
    buttonWithText: (text) => {
      const found = ([...container.querySelectorAll("button")] as HTMLButtonElement[]).find((b) =>
        (b.textContent ?? "").includes(text),
      );
      assert.ok(found, `未找到文案为 ${JSON.stringify(text)} 的按钮`);
      return found;
    },
    settleTransitions: async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 600));
      });
    },
  };
}

function starByLabel(ui: Mount, n: number): HTMLButtonElement {
  const found = ui.starButtons().find((b) => b.getAttribute("aria-label") === `Rate ${n} stars`);
  assert.ok(found, `未找到 aria-label "Rate ${n} stars" 的星钮`);
  return found;
}

/** 星形 path 的 fill 序列(第 1..5 颗) */
function starFills(ui: Mount): (string | null)[] {
  return ui.starButtons().map((b) => b.querySelector("path")?.getAttribute("fill") ?? null);
}

/* ---------------- 测试 ---------------- */

test("rr 样式表:styles.rateDialog 与原版 295528-295542 逐键全等(含 key 顺序)", () => {
  const orig = originalRr();
  const mine = Object.entries(rateDialog) as [string, string][];
  assert.deepEqual(
    mine.map(([k, v]) => [k, v]),
    orig,
    "styles.rateDialog 与原版 rr 必须键序/值完全一致",
  );
});

test("RPt():返回常量统计,与原版 ZMn(295501-295507)深比对全等", () => {
  assert.deepEqual({ ...RPt() }, originalZmn());
});

test("XMn:aria-label/svg/path 逐字钉死;isHovered 控制 fill none→currentColor", () => {
  const starD = originalSvgD(295817, 295840, "XMn");
  const off = renderToStaticMarkup(
    createElement(XMn, {
      rating: 3,
      onClick: () => {},
      onMouseEnter: () => {},
      onMouseLeave: () => {},
      isHovered: false,
    }),
  );
  const on = renderToStaticMarkup(
    createElement(XMn, {
      rating: 3,
      onClick: () => {},
      onMouseEnter: () => {},
      onMouseLeave: () => {},
      isHovered: true,
    }),
  );
  assert.ok(off.includes('aria-label="Rate 3 stars"'), "aria-label 必须是 Rate {n} stars");
  assert.ok(off.includes(`class="${rateDialog.starButton}"`), "星钮类名");
  assert.ok(off.includes('viewBox="0 0 20 20"'), "星形 viewBox");
  assert.ok(off.includes(`d="${starD}"`), "星形 path d 与原版逐字一致");
  assert.ok(off.includes('fill="none"'), "未 hover:fill none");
  assert.ok(on.includes('fill="currentColor"'), "hover:fill currentColor");
  assert.ok(off.includes('stroke-width="1.5"'), "描边宽 1.5");
  assert.ok(off.includes(`class="${rateDialog.star}"`), "星形 svg 类名");
});

test("QMn:8×8 关闭钮,aria-label Close banner,path d 逐字一致", () => {
  const closeD = originalSvgD(295847, 295865, "QMn");
  const html = renderToStaticMarkup(createElement(QMn, { onClick: () => {} }));
  assert.ok(html.includes('aria-label="Close banner"'), "aria-label");
  assert.ok(html.includes(`class="${rateDialog.closeButton}"`), "类名");
  assert.ok(html.includes('viewBox="0 0 14 14"'), "viewBox 14");
  assert.ok(html.includes('width="8"'), "8×8");
  assert.ok(html.includes(`d="${closeD}"`), "X 形 path d 与原版逐字一致");
  assert.ok(html.includes('stroke-linecap="round"'), "圆头描边");
});

test("APt:32×26 像素风吉祥物,path/rect 与原版 295511-295527 逐字一致", () => {
  const logoD = originalSvgD(295511, 295527, "APt");
  const html = renderToStaticMarkup(createElement(APt, {}));
  assert.ok(html.includes('viewBox="0 0 32 26"'), "viewBox");
  assert.ok(html.includes(`d="${logoD}"`), "path d 与原版逐字一致");
  assert.ok(html.includes('fill="#D97757"'), "主色 #D97757");
  assert.ok(html.includes('fill="#1F1F1F"'), "瞳色 #1F1F1F");
  const rects = html.match(/<rect/g) ?? [];
  assert.equal(rects.length, 3, "3 个 rect(1 个 22×5 + 2 个 3×2)");
});

test("c7e/p7e:heroicons 骨架(24 viewBox,strokeWidth 1.5,data-slot icon),path d 逐字一致", () => {
  const arrowD = originalSvgD(255089, 255112, "rwn");
  const heartD = originalSvgD(255290, 255313, "_wn");
  const arrow = renderToStaticMarkup(createElement(c7e, { width: 16, height: 16 }));
  const heart = renderToStaticMarkup(createElement(p7e, { width: 20, height: 20 }));
  for (const [name, html] of [["c7e", arrow], ["p7e", heart]] as const) {
    assert.ok(html.includes('viewBox="0 0 24 24"'), `${name} viewBox`);
    assert.ok(html.includes('stroke-width="1.5"'), `${name} strokeWidth`);
    assert.ok(html.includes('data-slot="icon"'), `${name} data-slot`);
    assert.ok(html.includes('stroke="currentColor"'), `${name} stroke`);
  }
  assert.ok(arrow.includes(`d="${arrowD}"`), "c7e 箭头 path d 与原版逐字一致");
  assert.ok(heart.includes(`d="${heartD}"`), "p7e 心形 path d 与原版逐字一致");
});

test("otherPopupsVisible=true:原版裸 return,渲染为空且不发 shown 埋点", () => {
  const ui = mountDPt({ otherPopupsVisible: true });
  assert.equal(ui.container.childElementCount, 0, "应不渲染任何节点");
  assert.equal(ui.stubs.session.__events.length, 0, "shown 埋点也不发");
});

test("rating 分支(vscode):文案、5 星按钮、关闭钮、无过渡遮罩;shown 埋点一次", () => {
  const ui = mountDPt();
  const session = ui.stubs.session;
  assert.ok(ui.banner()?.className.includes(rateDialog.banner), "横幅类名");
  assert.equal(ui.query(`.${rateDialog.transitionOverlay}`), null, "首帧无过渡遮罩");
  assert.ok(ui.text().includes(literalInBody("Rate Claude Code")), "主文案");
  assert.ok(ui.text().includes(literalInBody(" for VS Code")), "vscode 后缀");
  assert.equal(ui.starButtons().length, 5, "5 个星钮");
  for (let n = 1; n <= 5; n++) assert.ok(starByLabel(ui, n), `第 ${n} 颗星 aria-label`);
  assert.ok(ui.query('[aria-label="Close banner"]'), "rating 分支有关闭钮");
  const shownName = literalInBody("review_upsell_shown");
  const shown = session.__events.filter((e) => e.name === shownName);
  assert.equal(shown.length, 1, "shown 埋点恰好一次");
  const zmn = originalZmn();
  assert.deepEqual(
    shown[0]!.data,
    { totalSessions: zmn.totalSessions, recentSessions: zmn.recentSessions },
    "shown 载荷只含两项统计(RPt() 占位值)",
  );
});

test("rating 分支(openvsx):文案用 extension 后缀,不出现 for VS Code", () => {
  const ui = mountDPt({ context: makeContext("openvsx") });
  assert.ok(ui.text().includes(literalInBody(" extension")), "openvsx 后缀");
  assert.ok(!ui.text().includes(literalInBody(" for VS Code")), "不得出现 for VS Code");
});

test("hover 第 4 颗星 → 1-4 星填充 currentColor,第 5 颗空;mouseleave 复原", () => {
  const ui = mountDPt();
  assert.deepEqual(starFills(ui), ["none", "none", "none", "none", "none"], "初始全空心");
  const fourth = starByLabel(ui, 4);
  ui.hover(fourth);
  assert.deepEqual(
    starFills(ui),
    ["currentColor", "currentColor", "currentColor", "currentColor", "none"],
    "isHovered = hoveredStar!==null && star<=hoveredStar",
  );
  ui.unhover(fourth);
  assert.deepEqual(starFills(ui), ["none", "none", "none", "none", "none"], "mouseleave 复原");
});

test("点 3 星 → feedback 分支(遮罩出现);Give feedback → openFeedbackDialog(review_banner) → onSent → thanks;Close 落 feedback-given", async () => {
  const ui = mountDPt();
  const { session, context } = ui.stubs;
  ui.click(starByLabel(ui, 3));
  assert.ok(ui.query(`.${rateDialog.transitionOverlay}`), "切态后 500ms 内有遮罩");
  assert.ok(
    ui.text().includes(literalInBody("How can I do better? We would love to hear your feedback!")),
    "feedback 文案",
  );
  assert.ok(ui.banner()?.className.includes(rateDialog.bannerVertical), "feedback 用竖排横幅");
  const last = session.__events.at(-1)!;
  assert.equal(last.name, literalInBody("review_upsell_stars_selected"), "选星埋点");
  assert.deepEqual(last.data, { stars: 3 }, "选星埋点载荷");
  assert.equal(ui.query('[aria-label="Close banner"]'), null, "feedback 分支无 Close banner 钮");

  ui.click(ui.buttonWithText(literalInBody("Give feedback")));
  assert.equal(session.__feedbacks.length, 1, "openFeedbackDialog 恰一次");
  assert.equal(session.__feedbacks[0]!.source, literalInBody("review_banner"), "feedback source");
  act(() => {
    session.__feedbacks[0]!.options.onSent();
  });
  assert.ok(ui.text().includes(literalInBody("Thank you very much for the feedback!")), "thanks 文案");
  assert.ok(ui.query(`.${rateDialog.heartIcon}`), "thanks 有心形图标");
  ui.click(ui.buttonWithText("Close"));
  assert.equal(context.__dismissals.length, 1, "dismiss 一次");
  assert.equal(context.__dismissals[0]!.step, literalInBody("feedback-given"), "step 取致谢落点 feedback-given");
  assert.equal(context.__dismissals[0]!.stars, 3, "stars 跟随选星");
  assert.equal(typeof context.__dismissals[0]!.lastModified, "number", "lastModified 为时间戳");
  const dismissed = session.__events.at(-1)!;
  assert.equal(dismissed.name, literalInBody("review_upsell_dismissed"), "dismissed 埋点");
  assert.deepEqual(dismissed.data, { stars: 3, step: literalInBody("feedback-given") }, "dismissed 载荷");
  await ui.settleTransitions();
  assert.equal(ui.query(`.${rateDialog.transitionOverlay}`), null, "500ms 后遮罩消失");
});

test("点 5 星 → ask 分支;What? No! → dismiss(step favor-no)且埋点载荷为空对象", () => {
  const ui = mountDPt();
  const { session, context } = ui.stubs;
  ui.click(starByLabel(ui, 5));
  assert.ok(ui.text().includes(literalInBody("Can I ask for a favor?")), "ask 文案");
  assert.ok(ui.banner()?.className.includes(rateDialog.banner), "ask 不加 bannerVertical");
  ui.click(ui.buttonWithText(literalInBody("What? No!")));
  assert.equal(context.__dismissals.length, 1, "dismiss 一次");
  assert.equal(context.__dismissals[0]!.step, literalInBody("favor-no"), "favor-no step");
  assert.equal(context.__dismissals[0]!.stars, 5, "stars 5");
  const last = session.__events.at(-1)!;
  assert.equal(last.name, literalInBody("review_upsell_favor_no"), "favor_no 埋点");
  assert.deepEqual(last.data, {}, "favor_no 载荷为空对象");
});

test("点 5 星 → Sure! → review;Write review → openURL(vscode 评审页) → thanks;Close 落 review-written(覆盖 thanks-closed)", async () => {
  const ui = mountDPt();
  const { session, context } = ui.stubs;
  ui.click(starByLabel(ui, 5));
  ui.click(ui.buttonWithText(literalInBody("Sure!")));
  assert.ok(ui.text().includes(literalInBody("If I've been helpful to you, I'd love a review on the")), "review 文案前半");
  assert.ok(ui.text().includes(literalInBody("VS Code")), "VS Code 字样");
  assert.ok(ui.text().includes(literalInBody("marketplace!")), "marketplace! 字样");
  assert.ok(ui.banner()?.className.includes(rateDialog.bannerVertical), "review 用竖排横幅");
  const vscodeUrl = dptBody().match(/"(https:\/\/marketplace\.visualstudio\.com[^"]+)"/)![1]!;
  ui.click(ui.buttonWithText(literalInBody("Write review")));
  assert.deepEqual(context.__urls, [vscodeUrl], "openURL 收到原版 vscode 评审页 URL");
  const last = session.__events.at(-1)!;
  assert.equal(last.name, literalInBody("review_upsell_write_review"), "write_review 埋点");
  assert.deepEqual(last.data, { stars: 5, marketplace: "vscode" }, "write_review 载荷");
  assert.ok(ui.text().includes(literalInBody("Thank you very much for the feedback!")), "thanks 文案");
  ui.click(ui.buttonWithText("Close"));
  assert.equal(
    context.__dismissals[0]!.step,
    literalInBody("review-written"),
    "u 落点 review-written 优先于 thanks-closed",
  );
  await ui.settleTransitions();
});

test("review 分支(openvsx):文案含 OpenVSX;Write review → openURL(open-vsx 评审页)", async () => {
  const ui = mountDPt({ context: makeContext("openvsx") });
  const { context } = ui.stubs;
  ui.click(starByLabel(ui, 5));
  ui.click(ui.buttonWithText(literalInBody("Sure!")));
  assert.ok(ui.text().includes(literalInBody("OpenVSX")), "OpenVSX 字样");
  assert.ok(!ui.text().includes(literalInBody(" for VS Code")), "不得出现 for VS Code");
  const openvsxUrl = dptBody().match(/"(https:\/\/open-vsx\.org[^"]+)"/)![1]!;
  ui.click(ui.buttonWithText(literalInBody("Write review")));
  assert.deepEqual(context.__urls, [openvsxUrl], "openURL 收到原版 open-vsx 评审页 URL");
  await ui.settleTransitions();
});

test("rating 分支直接点关闭钮 → dismiss step x-dismissed、未选星 stars 为 undefined", () => {
  const ui = mountDPt();
  const { session, context } = ui.stubs;
  ui.click(ui.query('[aria-label="Close banner"]')!);
  assert.equal(context.__dismissals.length, 1, "dismiss 一次");
  const d = context.__dismissals[0]!;
  assert.equal(d.step, literalInBody("x-dismissed"), "x-dismissed step");
  assert.equal(d.stars, undefined, "未选星 stars 为 undefined(原 stars || void 0)");
  const last = session.__events.at(-1)!;
  assert.equal(last.name, literalInBody("review_upsell_dismissed"), "dismissed 埋点");
  assert.deepEqual(last.data, { stars: undefined, step: literalInBody("x-dismissed") }, "dismissed 载荷");
});

test("shown 埋点跨 otherPopupsVisible 抖动只发一次(f ref 门)", () => {
  const session = makeSession();
  const context = makeContext();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const renderWith = (visible: boolean) => {
    act(() => {
      root.render(createElement(DPt, { context, session, otherPopupsVisible: visible }));
    });
  };
  renderWith(false);
  renderWith(true);
  renderWith(false);
  const shownName = literalInBody("review_upsell_shown");
  assert.equal(session.__events.filter((e) => e.name === shownName).length, 1, "shown 只发一次");
  act(() => {
    root.unmount();
  });
});

test("feedback 态直接 Close(不经 Give feedback)→ step feedback-closed、stars 同步埋点", async () => {
  const ui = mountDPt();
  const { session, context } = ui.stubs;
  ui.click(starByLabel(ui, 3));
  ui.click(ui.buttonWithText("Close"));
  assert.equal(context.__dismissals[0]!.step, literalInBody("feedback-closed"), "feedback-closed step");
  assert.equal(context.__dismissals[0]!.stars, 3, "stars 3");
  assert.deepEqual(session.__events.at(-1)!.data, { stars: 3, step: literalInBody("feedback-closed") }, "埋点同步 step");
  await ui.settleTransitions();
});
