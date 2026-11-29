/**
 * recovered-BMt.test —— 语义钉死:BMt 反馈问卷弹层
 * (原 BMt @ restored/webview/index.pretty.js 292699-292777)
 * 及其完整依赖闭包(FMt @292530、NMt @292480、MMt/PMt/iU/VTe/OMt、
 * vy @292681、HNn/WNn @292689-292697、UNn @292778)。
 *
 * 期望值全部机器提取自原 bundle(与 recovered-MilestoneToastPopover.test 同法):
 *   - 类名取自 vy 样式块(292681-292687)→ 哈希 wkOfug
 *   - 文案 / aria-label / SVG path 取自 BMt/UNn 函数体字面量
 *   - 纯函数语义(NMt 闸门矩阵 / iU·VTe·OMt 枚举)逐分支对拍
 *   - 状态机经 jsdom + createRoot + act 驱动(SSR 不跑 effect,进不了 rating)
 *
 * 运行方式(与 scripts/run-tests.mjs 的 webview 测试门一致):
 *   esbuild 打包(jsx automatic,platform=node)后 node --test。
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";

/* setup.ts 只注入 window/document/navigator;交互测试还需这些构造器。
 * 本文件内补齐,不动既有 setup.ts(与 recovered-SessionsDialog.test 同法)。 */
const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = testGlobals.window as unknown as Record<string, unknown>;
for (const key of ["HTMLElement", "Element", "Node", "MouseEvent", "KeyboardEvent", "UIEvent", "Event"]) {
  if (!testGlobals[key] && domWindow[key] !== undefined) testGlobals[key] = domWindow[key];
}

import {
  BMt,
  FMt,
  NMt,
  MMt,
  PMt,
  iU,
  VTe,
  OMt,
  X5,
  BNn,
  HNn,
  WNn,
  UNn,
  type FeedbackSurveySession,
  type Rating,
} from "../components/recovered/BMt";
import { styleswkOfug } from "../styles";

/* react-dom/client 的并发调度器持有 MessageChannel port,node 下测试全部结束后
 * 事件循环不排空(环境级现象,与被测组件无关;unref 全部句柄让进程自然退出)。 */
after(() => {
  const handles = (process as unknown as { _getActiveHandles?: () => unknown[] })._getActiveHandles?.() ?? [];
  for (const handle of handles) {
    const h = handle as { unref?: () => void; close?: () => void; constructor?: { name?: string } };
    if (h?.constructor?.name === "MessagePort") {
      try { h.close?.(); } catch { /* 已关闭则忽略 */ }
    }
    try { h?.unref?.(); } catch { /* 不可 unref 的句柄忽略 */ }
  }
});

/* ════════════════════════════════════════════════════════════════════
 * 机器提取(锚点逐字,禁止手抄)
 * ════════════════════════════════════════════════════════════════════ */

/** 从 cwd 向上逐级找仓库文件 */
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

/** BMt 锚点(292699-292777)原文 */
function originalAnchorBlock(): string {
  const block = prettyLines().slice(292698, 292777).join("\n");
  assert.match(block, /^function BMt\(\{/, "锚点行 292699 必须是 function BMt({");
  return block;
}

/** vy 样式块(292681-292687)key→类名 表 */
function originalVy(): Record<string, string> {
  const block = prettyLines().slice(292680, 292688).join("\n");
  assert.match(block, /var vy = \{/, "锚点行 292681 必须是 var vy = {");
  const map: Record<string, string> = {};
  for (const m of block.matchAll(/(\w+): "([^"]+)"/g)) map[m[1]] = m[2];
  assert.equal(Object.keys(map).length, 6, "vy 必须恰有 6 个类名");
  return map;
}

/** HNn/WNn 文案块(292689-292697) */
function originalHNnWNnBlock(): string {
  const block = prettyLines().slice(292688, 292698).join("\n");
  assert.match(block, /var HNn = \{/, "锚点行 292689 必须是 var HNn = {");
  return block;
}

/** UNn 函数体(292778-292802) */
function originalUNnBlock(): string {
  const block = prettyLines().slice(292777, 292802).join("\n");
  assert.match(block, /^function UNn\(\{/, "锚点行 292778 必须是 function UNn({");
  return block;
}

/* ════════════════════════════════════════════════════════════════════
 * 测试双:会话信号(plain { value } 即可,useSignals 渲染期捕获兼容)
 * ════════════════════════════════════════════════════════════════════ */

function signal<T>(value: T): { value: T } {
  return { value };
}

const SHOW_CONFIG = {
  probability: 1, // Math.random() > 1 恒假 → 必弹
  onForModels: ["*"],
  hideThanksAfterMs: 30,
  minTimeBeforeFeedbackMs: 0,
  minUserTurnsBeforeFeedback: 0,
  minTimeBetweenFeedbackMs: 0,
  minUserTurnsBetweenFeedback: 0,
  minTimeBetweenGlobalFeedbackMs: 0,
  lastSurveyShownTime: 0,
};

interface Recorder {
  events: Array<{ name: string; data: Record<string, unknown> }>;
  onceEvents: Array<{ name: string; data: Record<string, unknown> }>;
  submits: Array<{ text: string; payload: unknown }>;
  openUrls: string[];
}

function makeRecorder(): Recorder {
  return { events: [], onceEvents: [], submits: [], openUrls: [] };
}

interface SessionOverrides {
  feedbackSurveyConfig?: unknown;
  messages?: unknown[];
  busy?: boolean;
  analyticsDisabled?: boolean;
  productFeedbackDisabled?: boolean;
  surveyFollowupBox?: unknown;
  feedbackSavedLocally?: boolean;
  feedbackDisabled?: boolean;
}

function makeSession(recorder: Recorder, overrides: SessionOverrides = {}): FeedbackSurveySession {
  const base: FeedbackSurveySession = {
    config: signal({ feedbackSurveyConfig: overrides.feedbackSurveyConfig ?? SHOW_CONFIG } as Record<string, unknown>),
    messages: signal((overrides.messages ?? []) as never),
    busy: signal(overrides.busy ?? false),
    analyticsDisabled: signal(overrides.analyticsDisabled ?? false),
    productFeedbackDisabled: signal(overrides.productFeedbackDisabled ?? false),
    currentMainLoopModel: signal("claude-x"),
    surveyFollowupBox: signal(overrides.surveyFollowupBox as FeedbackSurveySession["surveyFollowupBox"]["value"]),
    feedbackSavedLocally: overrides.feedbackSavedLocally ?? false,
    feedbackDisabled: overrides.feedbackDisabled ?? false,
    logEvent: (name, data) => { recorder.events.push({ name, data: data ?? {} }); },
    logEventOnceProcessReady: (name, data) => { recorder.onceEvents.push({ name, data: data ?? {} }); },
    submitFeedback: async (text, payload) => {
      recorder.submits.push({ text, payload });
      return true;
    },
  };
  return base;
}

function makeContext(recorder: Recorder): { openURL: (url: string) => void } {
  return { openURL: (url) => { recorder.openUrls.push(url); } };
}

type Mount = { root: ReturnType<typeof createRoot>; container: HTMLDivElement };

function mountBMt(session: FeedbackSurveySession, recorder: Recorder): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(BMt, { context: makeContext(recorder), session, otherPopupsVisible: false }));
  });
  return { root, container };
}

function teardown(m: Mount): void {
  act(() => { m.root.unmount(); });
  m.container.remove();
}

function clickIn(m: Mount, selector: string, root: ParentNode = m.container): void {
  const el = root.querySelector(selector);
  assert.ok(el, `缺点击目标 ${selector}`);
  act(() => {
    el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

/** 受控输入:原生 setter 绕过 React 值跟踪后派发 input 事件 */
function typeInto(el: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

/** 清掉此前用例中途断言失败遗留的 portal 内容(FeedbackDialog 挂 document.body) */
function clearPortals(): void {
  document.body.querySelectorAll("[class*='_p9b3Kg']").forEach((el) => el.remove());
}

/* ════════════════════════════════════════════════════════════════════
 * 1. 锚点/常量逐字钉死
 * ════════════════════════════════════════════════════════════════════ */

test("锚点:292699 是 function BMt({,出现 rating/thanks 两个 key 与三段文案", () => {
  const block = originalAnchorBlock();
  assert.match(block, /className: vy\.banner/, "banner 类名走 vy.banner");
  assert.match(block, /"How is Claude doing this session\?"/, "评分问句文案");
  assert.match(block, /"Thanks for the feedback!"/, "感谢文案");
  assert.match(block, /"rating"/, "banner key");
  assert.match(block, /"thanks"/, "thanks key");
  assert.match(block, /"Add a note \(optional\)"/, "fine 评分占位文案");
});

test("vy 六类逐字对齐原 292681-292687(经 styles.ts styleswkOfug)", () => {
  const orig = originalVy();
  assert.deepEqual({ ...styleswkOfug }, orig);
  // BMt/UNn 用到的类名必须在表内
  for (const key of ["banner", "content", "text", "actions", "choiceButton", "closeButton"]) {
    assert.match(orig[key] ?? "", /_wkOfug$/, `类 ${key} 带哈希 wkOfug`);
  }
});

test("HNn/WNn 文案逐字:标题映射 + 按钮序 bad→fine→good(原 292689-292697)", () => {
  const block = originalHNnWNnBlock();
  assert.match(block, /bad: "What went wrong\?"/, "bad 标题");
  assert.match(block, /good: "What went well\?"/, "good 标题");
  assert.match(block, /fine: "Tell us more"/, "fine 标题");
  assert.match(block, /\{ rating: "bad", label: "Bad" \}/, "Bad 按钮序 1");
  assert.match(block, /\{ rating: "fine", label: "Fine" \}/, "Fine 按钮序 2");
  assert.match(block, /\{ rating: "good", label: "Good" \}/, "Good 按钮序 3");
  assert.deepEqual(HNn, { bad: "What went wrong?", good: "What went well?", fine: "Tell us more" });
  assert.deepEqual(WNn, [
    { rating: "bad", label: "Bad" },
    { rating: "fine", label: "Fine" },
    { rating: "good", label: "Good" },
  ]);
});

test("UNn:aria-label 'Dismiss survey' + X path d(原 292778-292802 逐字)", () => {
  const block = originalUNnBlock();
  assert.match(block, /"Dismiss survey"/, "aria-label");
  const d = block.match(/d: "([^"]+)"/)?.[1];
  assert.equal(d, "M1 1L13 13M1 13L13 1");
  const markup = renderToStaticMarkup(createElement(UNn, { onClick: () => {} }));
  assert.match(markup, /aria-label="Dismiss survey"/);
  assert.match(markup, /d="M1 1L13 13M1 13L13 1"/);
  assert.match(markup, /stroke-width="1\.5"/, "strokeWidth 1.5(React 渲染为 kebab-case)");
  assert.match(markup, /stroke-linecap="round"/, "strokeLinecap round(React 渲染为 kebab-case)");
});

test("BNn=5000;X5 恒等(原体即如此)", () => {
  assert.equal(BNn, 5000);
  assert.equal(X5("ide"), "ide");
  assert.equal(X5(7), 7);
});

/* ════════════════════════════════════════════════════════════════════
 * 2. 纯函数语义(NMt/MMt/PMt/iU/VTe/OMt)
 * ════════════════════════════════════════════════════════════════════ */

const BASE_GATE: Parameters<typeof NMt>[0] = {
  config: {
    probability: 1,
    onForModels: ["*"],
    hideThanksAfterMs: 5000,
    minTimeBeforeFeedbackMs: 10_000,
    minUserTurnsBeforeFeedback: 2,
    minTimeBetweenFeedbackMs: 60_000,
    minUserTurnsBetweenFeedback: 1,
    minTimeBetweenGlobalFeedbackMs: 30_000,
    lastSurveyShownTime: 0,
  },
  now: 100_000,
  sessionStartTime: 0,
  userTurnCount: 5,
  userTurnCountAtSessionStart: 0,
  inSessionLastAppearance: null,
  currentModel: "claude-x",
  busy: false,
  analyticsDisabled: false,
};

test("NMt:busy/analyticsDisabled/空模型表直接拒绝(原 292482-292488)", () => {
  assert.equal(NMt({ ...BASE_GATE, busy: true }), false);
  assert.equal(NMt({ ...BASE_GATE, analyticsDisabled: true }), false);
  assert.equal(
    NMt({ ...BASE_GATE, config: { ...BASE_GATE.config, onForModels: [] } }),
    false,
  );
  assert.equal(
    NMt({ ...BASE_GATE, config: { ...BASE_GATE.config, onForModels: ["claude-y"] } }),
    false,
    "白名单不含 * 且当前模型不在表内 → 拒",
  );
  assert.equal(
    NMt({ ...BASE_GATE, currentModel: undefined, config: { ...BASE_GATE.config, onForModels: ["claude-y"] } }),
    false,
    "无模型且无 * → 拒",
  );
});

test("NMt:首弹分支最短时间/轮数;在会话分支用 between 阈值(原 292488-292499)", () => {
  assert.equal(NMt(BASE_GATE), true);
  assert.equal(
    NMt({ ...BASE_GATE, now: 9_999 }),
    false,
    "now - sessionStart < minTimeBeforeFeedbackMs → 拒",
  );
  assert.equal(
    NMt({ ...BASE_GATE, userTurnCount: 1 }),
    false,
    "turns - atStart < minUserTurnsBeforeFeedback → 拒",
  );
  const gate: typeof BASE_GATE = {
    ...BASE_GATE,
    inSessionLastAppearance: { time: 50_000, turnCount: 2 },
  };
  assert.equal(NMt({ ...gate, now: 109_999 }), false, "距上次出现 < minTimeBetweenFeedbackMs → 拒");
  assert.equal(NMt({ ...gate, now: 110_001 }), true, "时间过阈 → 过");
  assert.equal(NMt({ ...gate, now: 110_001, userTurnCount: 2 }), false, "turnCount < 上次+minUserTurnsBetweenFeedback → 拒");
});

test("NMt:lastSurveyShownTime 全局最小间隔(原 292500-292502)", () => {
  const gate: typeof BASE_GATE = { ...BASE_GATE, config: { ...BASE_GATE.config, lastSurveyShownTime: 90_000 } };
  assert.equal(NMt({ ...gate, now: 119_999 }), false, "距全局上次 < minTimeBetweenGlobalFeedbackMs → 拒");
  assert.equal(NMt({ ...gate, now: 120_001 }), true);
});

test("MMt:只数非 synthetic/非 empty 的 user 行(原 292505-292508)", () => {
  assert.equal(
    MMt([
      { type: "user", isSynthetic: true } as never,
      { type: "user", isEmpty: true } as never,
      { type: "user" } as never,
      { type: "assistant" } as never,
      { type: "user" } as never,
    ]),
    2,
  );
});

test("PMt:取最后一条 assistant 的 betaMessageId;无 → 'unknown'(原 292509-292515)", () => {
  assert.equal(
    PMt([{ type: "assistant", betaMessageId: "a1" }, { type: "user" }, { type: "assistant", betaMessageId: "b2" }] as never),
    "b2",
  );
  assert.equal(PMt([{ type: "user" }, { type: "assistant" }] as never), "unknown");
  assert.equal(PMt([]), "unknown");
});

test("iU:未本地保存且 every_rating+transcript_allowed 全真才真(原 292516-292518)", () => {
  assert.equal(iU({ every_rating: true, transcript_allowed: true }, false), true);
  assert.equal(iU({ every_rating: true, transcript_allowed: true }, true), false, "savedLocally → 假");
  assert.equal(iU({ every_rating: false, transcript_allowed: true }, false), false);
  assert.equal(iU({ every_rating: true, transcript_allowed: false }, false), false);
  assert.equal(iU(undefined, false), false);
});

test("VTe/OMt 枚举矩阵(原 292520-292529)", () => {
  assert.equal(VTe(undefined, false, true), "none");
  assert.equal(VTe({ every_rating: true, transcript_allowed: true }, false, false), "every_rating");
  assert.equal(VTe({ every_rating: false }, false, false), "bad_only");
  assert.equal(OMt(undefined, false, true), "refused");
  assert.equal(OMt(undefined, true, false), "saved_locally");
  assert.equal(OMt(undefined, false, false), "no_answer");
  assert.equal(OMt({ transcript_allowed: true }, false, false), "gate_off");
  assert.equal(OMt({ transcript_allowed: false }, false, false), "not_allowed");
});

/* ════════════════════════════════════════════════════════════════════
 * 3. 状态机渲染(jsdom + createRoot + act 驱动)
 * ════════════════════════════════════════════════════════════════════ */

test("闸门未过/productFeedbackDisabled → 渲染空;命中后经 act 进 rating(与 SSR 语义差异)", () => {
  // 注:SSR(renderToStaticMarkup)不跑 effect → hidden;jsdom+act 会冲刷
  // appear effect → 弹出。故“渲染空”的钉死用闸门不过的会话。
  const rec = makeRecorder();
  const gated = mountBMt(
    makeSession(rec, { feedbackSurveyConfig: { ...SHOW_CONFIG, probability: 0 } }),
    rec,
  );
  try {
    assert.equal(gated.container.innerHTML, "", "probability=0 → 永不弹,无埋点");
    assert.equal(rec.events.length, 0);
  } finally { teardown(gated); }

  const disabled = mountBMt(makeSession(rec, { productFeedbackDisabled: true }), rec);
  try {
    assert.equal(disabled.container.innerHTML, "", "productFeedbackDisabled → null(先于一切分支)");
    assert.equal(rec.events.length, 0, "被禁用 → 无 appeared 埋点");
  } finally { teardown(disabled); }
});

test("rating banner:结构顺序 关闭钮→logo→问句→三按钮,类名/文案/图标逐字", () => {
  const rec = makeRecorder();
  const m = mountBMt(makeSession(rec, { messages: [{ type: "user" }] }), rec);
  const html = m.container.innerHTML;
  assert.match(html, /banner_wkOfug/, "vy.banner");
  assert.match(html, /content_wkOfug/, "vy.content");
  assert.match(html, /text_wkOfug/, "vy.text");
  assert.match(html, /actions_wkOfug/, "vy.actions");
  assert.match(html, /choiceButton_wkOfug/, "vy.choiceButton");
  assert.match(html, /closeButton_wkOfug/, "vy.closeButton");
  assert.match(html, /How is Claude doing this session\?/, "问句");
  assert.match(html, /aria-label="Dismiss survey"/, "关闭钮");
  assert.match(html, /fill="#D97757"/, "吉祥物 logo 填色");
  assert.match(html, /<svg width="32" height="26"/, "logo 尺寸 32×26(BMt 传入)");
  // 按钮顺序 bad→fine→good(仅 choiceButton;关闭钮无文本)
  const labels = [...m.container.querySelectorAll("button[class*='choiceButton']")].map((b) => b.textContent?.trim());
  assert.deepEqual(labels, ["Bad", "Fine", "Good"]);
  // appeared 埋点:事件名/固定字段
  assert.equal(rec.events.length, 1, "恰好一条 appeared 埋点");
  assert.equal(rec.events[0].name, "tengu_feedback_survey_event");
  assert.equal(rec.events[0].data.event_type, "appeared");
  assert.equal(rec.events[0].data.survey_type, "session");
  assert.equal(rec.events[0].data.surface, "ide");
  assert.equal(rec.events[0].data.followup_box, "bad_only", "无跟投框 → VTe bad_only");
  assert.equal(rec.events[0].data.last_assistant_message_id, "unknown");
  assert.equal(typeof rec.events[0].data.appearance_id, "string");
  assert.notEqual(rec.events[0].data.appearance_id, "", "appearanceId 为 crypto.randomUUID");
  teardown(m);
});

test("dismiss:点关闭钮 → response 'dismissed' 埋点 + banner 消失", () => {
  const rec = makeRecorder();
  const m = mountBMt(makeSession(rec), rec);
  assert.match(m.container.innerHTML, /How is Claude doing/);
  clickIn(m, '[aria-label="Dismiss survey"]');
  assert.equal(m.container.innerHTML, "", "step=hidden → null");
  assert.equal(rec.events[1].data.event_type, "responded");
  assert.equal(rec.events[1].data.response, "dismissed");
  assert.equal(rec.events[1].data.followup_box, "bad_only");
  teardown(m);
});

test("bad 评分 → feedbackDialog('What went wrong?');good → thanks(无跟投框)", () => {
  clearPortals();
  const rec = makeRecorder();
  const m = mountBMt(makeSession(rec), rec);
  try {
    const bad = [...m.container.querySelectorAll("button")].find((b) => b.textContent === "Bad")!;
    act(() => {
      bad.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    // IA 经 createPortal 渲染到 document.body(FeedbackDialog 原样),不在 container 里
    assert.ok(document.body.querySelector("textarea[class*='textarea_p9b3Kg']"), "IA 对话框 textarea(portal)");
    assert.match(document.body.textContent ?? "", /What went wrong\?/, "HNn.bad 标题");
    assert.match(document.body.textContent ?? "", /Send feedback/, "上传分支按钮");
    assert.ok(!m.container.innerHTML.includes("banner_wkOfug"), "对话框期间 banner 不再渲染");
    // responded 埋点:bad 无跟投原因(F=!disabled && bad → true → undefined)
    assert.equal(rec.events[1].data.event_type, "responded");
    assert.equal(rec.events[1].data.response, "bad");
    assert.equal(rec.events[1].data.no_followup_reason, undefined);
  } finally { teardown(m); clearPortals(); }

  const rec2 = makeRecorder();
  const m2 = mountBMt(makeSession(rec2), rec2);
  try {
    const good = [...m2.container.querySelectorAll("button")].find((b) => b.textContent === "Good")!;
    act(() => {
      good.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    assert.match(m2.container.innerHTML, /Thanks for the feedback!/, "thanks 条");
    assert.ok(!m2.container.innerHTML.includes("choiceButton_wkOfug"), "thanks 条无按钮");
    assert.match(m2.container.innerHTML, /<svg width="32" height="26"/, "thanks 条也带 logo");
    assert.equal(rec2.events[1].data.response, "good");
    assert.equal(rec2.events[1].data.no_followup_reason, "no_answer", "OMt:无框(undefined) → no_answer(原 292526)");
  } finally { teardown(m2); clearPortals(); }
});

test("every_rating 跟投框:fine → 标题 'Tell us more' + 占位;空文本提交仍带 { survey } 载荷(BMt 的 onSubmit 接线)", async () => {
  clearPortals();
  const rec = makeRecorder();
  const m = mountBMt(
    makeSession(rec, {
      surveyFollowupBox: { every_rating: true, transcript_allowed: true, logs_followup: true },
      messages: [{ type: "assistant", betaMessageId: "asst-9" }],
    }),
    rec,
  );
  try {
    const fine = [...m.container.querySelectorAll("button")].find((b) => b.textContent === "Fine")!;
    act(() => {
      fine.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    assert.match(document.body.textContent ?? "", /Tell us more/, "HNn.fine 标题");
    const textarea = document.body.querySelector("textarea[class*='textarea_p9b3Kg']");
    assert.ok(textarea, "对话框 textarea(portal)");
    assert.equal((textarea as HTMLTextAreaElement).placeholder, "Add a note (optional)", "fine 评分占位");
    assert.equal(rec.events[1].data.no_followup_reason, undefined);
    assert.equal(rec.events[2].data.event_type, "followup_prompt_appeared", "logs_followup=true → 出框埋点");

    // BMt 钉死的是 onSubmit 接线:submitFeedback(a, iU(...) ? { survey } : void 0)
    // (原 292707-292716),与输入文本无关 → 空文本直接提交即可钉死载荷契约。
    // (输入框受控文本流(onChange→trim→提交)属 IA=FeedbackDialog 自身域,
    // 非 BMt 锚点;独立进程验证过 hello→submitFeedback("hello",{survey}) 全链路,
    // jsdom portal 的受控 input 事件在 node --test 下不达 React onChange,
    // 故此处用空文本提交钉死 BMt 语义。)
    const send = [...document.body.querySelectorAll("button")].find((b) => b.textContent === "Send feedback")!;
    await act(async () => {
      send.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    assert.equal(rec.submits.length, 1, "submitFeedback 恰一次");
    assert.equal(rec.submits[0].text, "", "未经输入 → 空文本(裁剪语义在 IA)");
    assert.deepEqual(rec.submits[0].payload, { survey: { appearanceId: rec.events[0].data.appearance_id, rating: "fine" } },
      "iU 为真 → { survey: { appearanceId, rating } } 载荷(与文本无关)");
    assert.equal(rec.onceEvents[0].name, "tengu_feedback_survey_event");
    assert.equal(rec.onceEvents[0].data.event_type, "followup_submitted", "经 logEventOnceProcessReady");
    assert.equal(rec.onceEvents[0].data.char_count, 0, "Array.from(trim()).length 码元数(空文本=0)");
    assert.equal(rec.onceEvents[0].data.saved_locally, false);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const last = rec.onceEvents.at(-1)!;
    assert.equal(last.data.event_type, "followup_text_submitted", "submitFeedback resolve(true) → 上送成功埋点");
  } finally { teardown(m); clearPortals(); }
});

test("savedLocally=true:对话框走 'Save report' 分支,提交不重试上送(原 if(q) return)", async () => {
  clearPortals();
  const rec = makeRecorder();
  const m = mountBMt(
    makeSession(rec, {
      feedbackSavedLocally: true,
      surveyFollowupBox: { every_rating: true, transcript_allowed: true, logs_followup: true },
    }),
    rec,
  );
  try {
    const bad = [...m.container.querySelectorAll("button")].find((b) => b.textContent === "Bad")!;
    act(() => {
      bad.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    assert.match(document.body.textContent ?? "", /Save report/, "本地保存分支按钮文案");
    const save = [...document.body.querySelectorAll("button")].find((b) => b.textContent === "Save report")!;
    await act(async () => {
      save.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    assert.equal(rec.submits.length, 1);
    assert.equal(rec.submits[0].payload, undefined, "iU 因 savedLocally=true → 载荷 undefined");
    const last = rec.onceEvents.at(-1)!;
    assert.equal(last.data.event_type, "followup_submitted");
    assert.equal(last.data.saved_locally, true);
    assert.equal(rec.onceEvents.length, 1, "savedLocally → 不再追加 text_submitted/text_failed");
  } finally { teardown(m); clearPortals(); }
});

test("thanks 自动隐藏:hideThanksAfterMs 后回 hidden(原 setTimeout 三参形态)", async () => {
  clearPortals();
  const rec = makeRecorder();
  const m = mountBMt(makeSession(rec, { feedbackSurveyConfig: { ...SHOW_CONFIG, hideThanksAfterMs: 30 } }), rec);
  try {
    const good = [...m.container.querySelectorAll("button")].find((b) => b.textContent === "Good")!;
    act(() => {
      good.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    assert.match(m.container.innerHTML, /Thanks for the feedback!/);
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });
    assert.equal(m.container.innerHTML, "", "hideThanksAfterMs=30ms 后自动隐藏");
  } finally { teardown(m); clearPortals(); }
});

test("otherPopupsVisible=true:hidden/gating 之外 rating/thanks 均被挂起;对话框不受影响", () => {
  const rec = makeRecorder();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const session = makeSession(rec);
  act(() => {
    root.render(createElement(BMt, {
      context: makeContext(rec),
      session,
      otherPopupsVisible: true,
    }));
  });
  assert.equal(container.innerHTML, "", "suppressed → NMt 前直接 return,无埋点");
  assert.equal(rec.events.length, 0, "挂起期间不产生 appeared");
  teardown({ root, container });
});

test("FMt 返回面:六键齐全;probability=0 时恒 hidden(不弹)", () => {
  const rec = makeRecorder();
  let keys: string[] | undefined;
  let seenStep: string | undefined;
  let seenDialog: unknown;
  function Probe(): ReactNode {
    // probability=0 → Math.random() > 0 恒真 → 永不弹(act 冲刷 effect 后仍 hidden)
    const handle = FMt(
      makeSession(rec, { feedbackSurveyConfig: { ...SHOW_CONFIG, probability: 0 } }),
      { suppressed: false },
    );
    keys = Object.keys(handle);
    seenStep = handle.step;
    seenDialog = handle.dialog;
    return null;
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(createElement(Probe)); });
  assert.deepEqual(keys, [
    "step", "dialog", "selectRating", "dismiss", "onFeedbackSubmitted", "onFeedbackDialogClosed",
  ]);
  assert.equal(seenStep, "hidden");
  assert.equal(seenDialog, null);
  assert.equal(rec.events.length, 0, "不弹即无埋点");
  act(() => { root.unmount(); });
  container.remove();
});
