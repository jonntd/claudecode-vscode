/**
 * recovered-wPt.test —— 语义钉死:wPt
 * (原 wPt @ restored/webview/index.pretty.js 294952-295016)。
 *
 * 期望值全部机器提取自原版(与 recovered-MilestoneToastPopover.test 同法):
 *   - t9 类名表取自原 294944-294951,与 ../styles 的 stylesk70dDA 逐字对齐
 *   - 文案 / aria / testid / logEvent 名取自 wPt 函数体(294952-295016)字面量
 *   - TPe/AC 底座文案取自其原始块(178524-178705):PWt/CPe.switched/续句/
 *     KD/BWt/hPe.cyber/pPe.firstTimeOn
 *   - 关闭图标 XMark path d 取自原 Kxn/eu(254946),与 ModalDiffDialog 的
 *     CloseIcon 交叉核对(其注释钉死"原 Lc @267214-267222")
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 *   esbuild 打包(jsx automatic)后 node --test;单独运行时需先 import ./setup
 *   (jsdom 垫片 + gh stub,ModalDiffDialog 模块顶层解构 gh.editor/gh.Uri)。
 * 全部期望值运行时机器提取,文件内无手抄的类名/文案/path 字面量。
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import {
  wPt,
  AC,
  TPe,
  type WptProps,
  type RefusalFallbackNotice,
} from "../components/recovered/wPt";
import { stylesk70dDA } from "../styles";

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

/** 机器提取:t9 类名表(原 294944-294951)key→类名 表 */
function originalT9(): Record<string, string> {
  const block = prettyLines().slice(294943, 294951).join("\n");
  assert.match(block, /^var t9 = \{/, "锚点行 294944 必须是 var t9 = {");
  const map: Record<string, string> = {};
  for (const m of block.matchAll(/(\w+): "([^"]+)"/g)) map[m[1]] = m[2];
  assert.equal(Object.keys(map).length, 6, "t9 必须恰有 6 个类名");
  return map;
}

/** 机器提取:wPt 函数体(原 294952-295016)原文 */
function originalAnchorBlock(): string {
  const block = prettyLines().slice(294951, 295016).join("\n");
  assert.match(block, /^function wPt\(\{/, "锚点行 294952 必须是 function wPt({");
  return block;
}

/** 机器提取:TPe 函数体(原 178699-178704) */
function originalTPeBlock(): string {
  const block = prettyLines().slice(178698, 178705).join("\n");
  assert.match(block, /^function TPe\(/, "锚点行 178699 必须是 function TPe(");
  return block;
}

/** 机器提取:CPe 表(原 178572-178576) */
function originalCPeBlock(): string {
  const block = prettyLines().slice(178571, 178577).join("\n");
  assert.match(block, /^var CPe = \{/, "锚点行 178572 必须是 var CPe = {");
  return block;
}

/** 机器提取:PWt 函数体(原 178527-178529) */
function originalPWtBlock(): string {
  const block = prettyLines().slice(178526, 178530).join("\n");
  assert.match(block, /^function PWt\(/, "锚点行 178527 必须是 function PWt(");
  return block;
}

/** 机器提取:BWt(178549)/KD(178653) 单行字面量 */
function originalLineLiteral(line: number, name: string): string {
  const line0 = prettyLines()[line - 1];
  const m = line0.match(new RegExp(`${name} = "([^"]+)"`));
  assert.ok(m, `原 ${line} 行未找到 ${name} 字面量:${line0}`);
  return m[1];
}

/** 机器提取:hPe.cyber 模板(原 178550-178557)与 pPe.firstTimeOn(178558-178564) */
function originalHpeCyberAndFirstTimeOn(): { cyber: string; firstTimeOn: string } {
  const block = prettyLines().slice(178549, 178564).join("\n");
  assert.match(block, /hPe = \{/, "178550 附近必须是 hPe = {");
  const cyber = block.match(/cyber: \(e, t\) =>\s*`([^`]+)`/);
  assert.ok(cyber, "hPe.cyber 模板未提取到");
  const firstTimeOn = block.match(/firstTimeOn: "([^"]+)"/);
  assert.ok(firstTimeOn, "pPe.firstTimeOn 未提取到");
  return { cyber: cyber[1], firstTimeOn: firstTimeOn[1] };
}

/** 机器提取:关闭图标 XMark path d(原 Kxn/eu,行 254946) */
function originalXMarkD(): string {
  const match = prettyLines()[254945].match(/d: "(.*)",/);
  assert.ok(match, "原版 254946 行未找到 XMark d 属性");
  return match[1];
}

const t9 = originalT9();
const anchor = originalAnchorBlock();
const tpeBlock = originalTPeBlock();
const cpeBlock = originalCPeBlock();
const pwtBlock = originalPWtBlock();
const xmarkD = originalXMarkD();

// ── 锚点块字面量(全部取自原文,不手抄) ────────────────────────────────

function literalOnce(pattern: RegExp): string {
  const hits = [...anchor.matchAll(pattern)];
  assert.equal(hits.length, 1, `锚点块内字面量匹配数应为 1:${pattern}`);
  return hits[0][1];
}

const HEADLINE = literalOnce(/children: \["([^"]+)", l\]/g); // "Switched to "
const WHY_TOGGLE = anchor.match(/children: i \? "Hide" : "Why\?"/);
assert.ok(WHY_TOGGLE, "锚点块内未找到 Why?/Hide 切换");
const WHY_BODY_ID = literalOnce(/"aria-controls": "([^"]+)"/g); // "refusal-fallback-why-body"
const TESTID = literalOnce(/"data-testid": "([^"]+)"/g); // "refusal-fallback-band"
const LOG_NAMES = [...anchor.matchAll(/logEvent\("([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(
  LOG_NAMES,
  ["refusal_fallback_band_shown", "refusal_fallback_band_why_expanded", "refusal_fallback_band_dismissed"],
  "logEvent 名序列须与原文一致",
);

// ── TPe/AC 底座字面量(机器提取自 178524-178705) ──────────────────────

const CONTINUATION = tpeBlock.match(/\?\s*"([^"]+)"\s*;\s*$/m)?.[1]
  ?? tpeBlock.match(/: "([^"]+)"/)![1]; // TPe 的 else 续句
assert.ok(CONTINUATION.includes("different model"), CONTINUATION);
/** 模板实例化:把提取到的占位(`${e.xxx}` 解构形与 `${e}`/`${t}` 单参形)按实参机械替换 */
function fillTemplate(raw: string, vars: Record<string, string>): string {
  return raw.replace(/\$\{e\.(\w+)\}|\$\{(\w+)\}/g, (_, dotted, plain) => {
    const key = dotted ?? plain;
    assert.ok(key in vars, `模板占位 ${key} 未提供实参`);
    return vars[key];
  });
}
const SWITCHED_TPL = cpeBlock.match(/switched: \(e\) =>\s*`([^`]+)`/)![1];
const GENERIC_TPL = pwtBlock.match(/`([^`]+)`/)![1];
const BWt = originalLineLiteral(178549, "BWt");
const KD = originalLineLiteral(178653, "KD");
const hpe = originalHpeCyberAndFirstTimeOn();

// ── fixture ──────────────────────────────────────────────────────────

const MODELS = [
  { value: "claude-sonnet-4-5", displayName: "Claude Sonnet 4.5" },
  { value: "claude-opus-4-5", displayName: "Claude Opus 4.5" },
];
const NOTICE: RefusalFallbackNotice = {
  fallbackModel: "claude-sonnet-4-5",
  originalModel: "claude-opus-4-5",
  apiRefusalCategory: null,
};
const FALLBACK_NAME = "Claude Sonnet 4.5"; // AC 精确匹配
const ORIGINAL_NAME = "Claude Opus 4.5";

interface LogCall {
  name: string;
  data?: Record<string, unknown>;
}

interface Mount {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  html: () => string;
  button: (sel: string) => HTMLButtonElement | null;
}

function makeSession(
  noticeValue: RefusalFallbackNotice | null,
  models: unknown = MODELS,
): WptProps["session"] & { logCalls: LogCall[]; dismissCalls: () => number } {
  const logCalls: LogCall[] = [];
  let dismissCount = 0;
  return {
    refusalFallbackNotice: { value: noticeValue },
    claudeConfig: { value: { models } },
    logEvent: (name: string, data?: Record<string, unknown>) => {
      logCalls.push({ name, data });
    },
    dismissRefusalFallbackNotice: () => {
      dismissCount += 1;
    },
    logCalls,
    dismissCalls: () => dismissCount,
  };
}

function mount(session: WptProps["session"], otherPopupVisible = false): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(wPt, { session, otherPopupVisible }));
  });
  return {
    root,
    container,
    html: () => container.innerHTML,
    button: (sel: string) => container.querySelector<HTMLButtonElement>(sel),
  };
}

function rerender(m: Mount, session: WptProps["session"], otherPopupVisible = false) {
  act(() => {
    m.root.render(createElement(wPt, { session, otherPopupVisible }));
  });
}

// ── t9 类名表逐字 ────────────────────────────────────────────────────

test("t9 六类名逐字对齐原版(294944-294951)且与 stylesk70dDA 一致", () => {
  for (const key of ["band", "row", "lead", "headline", "whyToggle", "body"] as const) {
    assert.equal(stylesk70dDA[key], t9[key], `类名 ${key} 不一致`);
  }
});

// ── 门控(原 s = n !== null && !t;294960/294966-294967) ────────────────

test("门控:notice=null 或 otherPopupVisible=true → 整棵渲染 null", () => {
  const s1 = makeSession(null);
  const m1 = mount(s1);
  assert.equal(m1.html(), "");
  assert.equal(s1.logCalls.length, 0, "不展示时不得上报 shown");

  const s2 = makeSession(NOTICE);
  const m2 = mount(s2, true);
  assert.equal(m2.html(), "");
  assert.equal(s2.logCalls.length, 0);
});

// ── 折叠态完整渲染 ───────────────────────────────────────────────────

test("折叠态:testid/首行/Why?/aria-controls/关闭按钮逐字,shown 上报一次", () => {
  const session = makeSession(NOTICE);
  const m = mount(session);
  const html = m.html();
  assert.ok(html.includes(`data-testid="${TESTID}"`), html);
  assert.ok(html.includes(`class="${t9.band}"`) && html.includes(`class="${t9.row}"`), html);
  assert.ok(html.includes(`${HEADLINE}${FALLBACK_NAME}`), html); // ["Switched to ", l]
  const why = m.button(`button.${t9.whyToggle}`);
  assert.ok(why, "Why? 按钮存在");
  assert.equal(why.textContent, "Why?");
  assert.equal(why.getAttribute("type"), "button");
  assert.equal(why.getAttribute("aria-expanded"), "false");
  assert.equal(why.getAttribute("aria-controls"), WHY_BODY_ID);
  // 关闭按钮 = Lc(IconButton + XMark):aria-label "Close" + 254946 path
  const close = m.button(`button[aria-label="Close"]`);
  assert.ok(close, "Close 按钮存在");
  assert.equal(close.getAttribute("type"), "button");
  assert.ok(close.innerHTML.includes(`d="${xmarkD}"`), "关闭图标应为 XMark");
  // 折叠态恰有两个 type="button"(Why? 切换 + Lc),正文未渲染
  assert.equal((html.match(/type="button"/g) ?? []).length, 2, html);
  assert.ok(!html.includes(`id="${WHY_BODY_ID}"`), html);
  // shown 一次性:shownGuard(原 294961-294965)——同 props 重渲与
  // 门控开合(otherPopupVisible 切走再切回)都不得二次上报
  rerender(m, session);
  act(() => {
    m.root.render(createElement(wPt, { session, otherPopupVisible: true }));
  });
  act(() => {
    m.root.render(createElement(wPt, { session, otherPopupVisible: false }));
  });
  assert.equal(session.logCalls.length, 1);
  assert.equal(session.logCalls[0].name, "refusal_fallback_band_shown");
  assert.deepEqual(session.logCalls[0].data, {});
});

// ── 展开(原 d @294971-294974)与正文(原 TPe 调用 @295012) ─────────────

test("Why? 点击 → 展开正文 + why_expanded 上报;再点收起", () => {
  const session = makeSession(NOTICE);
  const m = mount(session);
  const why = () => m.button(`button.${t9.whyToggle}`)!;
  act(() => {
    why().click();
  });
  let html = m.html();
  const whyBtn = why();
  assert.equal(whyBtn.getAttribute("aria-expanded"), "true");
  assert.equal(whyBtn.textContent, "Hide");
  // 正文 <p id=refusal-fallback-why-body>:TPe(原模型名, null, 原模型, 回退名)
  // 类别 null → kPe undefined → EPe 走 PWt 通用文;SPe false → 续句
  const expectedBody = `${fillTemplate(GENERIC_TPL, { e: ORIGINAL_NAME })} ${CONTINUATION}`;
  assert.ok(html.includes(`id="${WHY_BODY_ID}"`), html);
  assert.ok(html.includes(`class="${t9.body}"`), html);
  // createRoot 客户端渲染的 innerHTML 不转义撇号,期望串原样比对
  assert.ok(html.includes(expectedBody), html);
  assert.equal(session.logCalls.length, 2);
  assert.equal(session.logCalls[1].name, "refusal_fallback_band_why_expanded");
  assert.deepEqual(session.logCalls[1].data, {});
  // 再点 → Hide 文案消失、正文移除、折叠
  act(() => {
    why().click();
  });
  html = m.html();
  assert.equal(why().textContent, "Why?");
  assert.ok(!html.includes(`id="${WHY_BODY_ID}"`), html);
  assert.ok(!html.includes("safeguards flagged"), html);
  assert.equal(session.logCalls.length, 2, "收起不重复上报 why_expanded");
});

// ── dismiss(原 u @294975-294977) ─────────────────────────────────────

test("Close 点击 → dismissed 上报 + dismissRefusalFallbackNotice 调用一次", () => {
  const session = makeSession(NOTICE);
  const m = mount(session);
  act(() => {
    m.button(`button[aria-label="Close"]`)!.click();
  });
  assert.equal(session.logCalls.length, 2);
  assert.equal(session.logCalls[1].name, "refusal_fallback_band_dismissed");
  assert.deepEqual(session.logCalls[1].data, {});
  assert.equal(session.dismissCalls(), 1);
});

// ── notice 清空/恢复(原 Z @294956-294959:清空重置折叠态与守卫) ────────

test("notice 清空 → 渲染 null 且再恢复时折叠态重置(原 Z effect)", () => {
  const session = makeSession(NOTICE);
  const m = mount(session);
  act(() => {
    m.button(`button.${t9.whyToggle}`)!.click();
  });
  assert.ok(m.html().includes(`id="${WHY_BODY_ID}"`), "先展开");
  // 清空:refusalFallbackNotice.value → null(原 n=null → s=false → null)
  session.refusalFallbackNotice.value = null;
  rerender(m, session);
  assert.equal(m.html(), "");
  // 恢复:同 session 对象,notice 回来 → 折叠态(whyOpen 已被清空分支重置)
  session.refusalFallbackNotice.value = NOTICE;
  rerender(m, session);
  assert.equal(m.button(`button.${t9.whyToggle}`)!.getAttribute("aria-expanded"), "false");
  assert.ok(!m.html().includes(`id="${WHY_BODY_ID}"`), "恢复后不得残留展开态");
});

// ── Lc 身份:经 ../ModalDiffDialog 的 CloseButton(源级交叉核对) ────────

test("Lc 身份源级钉死:wPt.tsx import CloseButton,其 XMark path 与原 254946 一致", () => {
  const src = readFileSync(
    repoPath("webview-src/components/recovered/wPt.tsx"),
    "utf8",
  );
  assert.match(src, /import \{ CloseButton \} from "\.\.\/ModalDiffDialog";/);
  const closeSrc = readFileSync(
    repoPath("webview-src/components/ModalDiffDialog.tsx"),
    "utf8",
  );
  assert.ok(closeSrc.includes(xmarkD), "ModalDiffDialog 的 CloseIcon 应为同一 XMark path");
  assert.match(closeSrc, /原 Lc[，,]行 267214/, "CloseButton 注释须钉死原 Lc 锚点");
});

// ── AC 函数级钉死(原 178678) ─────────────────────────────────────────

test("AC:精确匹配优先;无列表走解析;未知回退 KD;非脱敏别名用列表名", () => {
  // IPe 精确匹配(原 178679-178680)
  assert.equal(AC("claude-sonnet-4-5", MODELS), "Claude Sonnet 4.5");
  // t=undefined → IPe/LPe 均空 → UWt("claude-opus-4-5") → "Opus 4.5"
  // (TWt 主形解析 family=opus/major=4/minor=5 → version "4.5",fPe 首字母
  //  大写拼接,原 178285-178296/178645-178660)
  assert.equal(AC("claude-opus-4-5", undefined), "Opus 4.5");
  // 全未知 → UWt 尾部 return KD(原 178653/178671)
  assert.equal(AC("not-a-model-at-all", undefined), KD);
  // LPe 命中但展示名非脱敏形式(xue=false)→ 用列表名(原 178686)
  const aliasList = [{ value: "opus", displayName: "Opus (legacy alias)" }];
  assert.equal(AC("claude-opus-4-5", aliasList), "Opus (legacy alias)");
});

// ── TPe 函数级钉死(原 178699) ────────────────────────────────────────

test("TPe:null 类别 → 通用文 + 续句(机器模板拼装)", () => {
  const expected = `${fillTemplate(GENERIC_TPL, { e: ORIGINAL_NAME })} ${CONTINUATION}`;
  assert.equal(TPe(ORIGINAL_NAME, null, "claude-opus-4-5", FALLBACK_NAME), expected);
});

test("TPe:cyber 首见 + switched 追加(hPe/pPe/CPe 模板机械实例化)", () => {
  // origModel=sonnet 家族 → pPe.sonnet(cyber) 命中;fallback≠model≠KD → SPe 真
  const model = FALLBACK_NAME;
  const origModel = "claude-sonnet-4-5";
  const fallback = "Claude Opus 4.5";
  const firstTime = `${model}'s safeguards flagged ${BWt}. ${fillTemplate(hpe.cyber, {
    e: model,
    t: hpe.firstTimeOn,
  })}`;
  const switched = fillTemplate(SWITCHED_TPL, { model, fallback });
  assert.equal(TPe(model, "cyber", origModel, fallback), `${firstTime} ${switched}`);
});
