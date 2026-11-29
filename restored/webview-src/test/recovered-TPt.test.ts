/**
 * recovered-TPt.test —— 语义钉死:用量/限流横幅(原 TPt @295330-295396)。
 *
 * 原版逐条钉住(restored/webview/index.pretty.js):
 *   1. 外层 gy 横幅(@295342-295345):data-color=color(缺省 "warning");
 *      close 按钮 aria-label+title=color==="warning"?"Dismiss warning":"Dismiss"。
 *   2. 内容 span(@295346-295347):内联样式 minWidth:0 / overflowWrap:anywhere。
 *   3. message 按换行拆分(@295341,Q9="\n"):第一行纯文本;第二行包在
 *      span.note_I-P6bg 内经 markdown 渲染(Ic,现 MarkdownIc)并后随 " ·"+空格;
 *      无换行/第二行为空 → 该段不渲染(`d &&` 短路)。
 *   4. "View usage" 按钮无条件渲染(@295379-295383),usageLink_I-P6bg;
 *      onClick=onViewUsage。
 *   5. onGetMoreUsage 在场(@295357-295377):offerPill 在场 → span.offerPill_I-P6bg;
 *      "Get more usage" 按钮 usageLink 类;各段分隔串 " ·"/" "/" "/"·"/" " 逐字
 *      (由整段 textContent 全等钉住)。
 *   6. 仅 !onGetMoreUsage && adminAsk 时渲染 GMn(@295378):adminAsk 整包展开
 *      (点 label 按钮 → onSend),后随 " ·"+空格。
 *   7. onLearnMore 在场(@295384-295392):追加 空格+"·"+空格+按钮,
 *      文案=learnMoreLabel(缺省 "Learn more")。
 *   8. adminAsk 与 onGetMoreUsage 同时在场时 adminAsk 段被压制(@295357/295378
 *      的 `!i && r`)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { TPt } from "../components/recovered/TPt";
import type { TPtProps } from "../components/recovered/TPt";
import type { GMnProps } from "../components/recovered/GMn";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 挂载句柄 */
type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  render: (props: TPtProps) => void;
  unmount: () => void;
};

function mount(props: TPtProps): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (p: TPtProps) => {
    act(() => {
      root.render(createElement(TPt, p));
    });
  };
  render(props);
  return {
    root,
    container,
    render,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

/** 内容区全部按钮(按文档序;不含 gy 关闭钮——它在 banner 直下,不在内容 span 内) */
function buttons(m: Mount): HTMLButtonElement[] {
  return Array.from(contentSpan(m).querySelectorAll("button"));
}

/** 横幅根 div(gy 的 banner) */
function banner(m: Mount): HTMLDivElement {
  const el = m.container.querySelector("div");
  assert.ok(el, "应有横幅根 div");
  return el as HTMLDivElement;
}

/** 内容 span(gy children 的直接 span) */
function contentSpan(m: Mount): HTMLSpanElement {
  const el = banner(m).querySelector(":scope > span");
  assert.ok(el, "应有内容 span");
  return el as HTMLSpanElement;
}

/** note span(第二行 markdown 注释) */
function noteSpan(m: Mount): HTMLSpanElement | null {
  return m.container.querySelector("span.note_I-P6bg");
}

function fireClick(target: Element): void {
  act(() => {
    target.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

function makeCalls(): { view: number; more: number; learn: number; send: number } {
  return { view: 0, more: 0, learn: 0, send: 0 };
}

function adminAsk(calls: { send: number }): GMnProps {
  return {
    offer: { state: "can_ask", label: "Request more usage" },
    onSend: () => { calls.send++; },
    onConfirmOpened: () => {},
    onConfirmCancelled: () => {},
  };
}

test("缺省:banner_88YE4g + data-color=warning;文案与 View usage 分隔串逐字;' ·'+' ' 结构钉死", () => {
  const calls = makeCalls();
  const m = mount({
    message: "5 hour limit reached",
    onViewUsage: () => { calls.view++; },
  });
  try {
    const b = banner(m);
    assert.equal(b.className, "banner_88YE4g");
    assert.equal(b.getAttribute("data-color"), "warning");
    const span = contentSpan(m);
    // 整段 textContent 全等:c + " ·" + " " + "View usage"
    assert.equal(
      span.textContent,
      "5 hour limit reached · View usage",
      "分隔 ' ·'(U+00B7)与空格逐字(children: [c,' ·',' ',button])",
    );
    const btns = buttons(m);
    assert.equal(btns.length, 1, "仅有 View usage 按钮");
    assert.equal(btns[0].className, "usageLink_I-P6bg");
    assert.equal(btns[0].textContent, "View usage");
    fireClick(btns[0]);
    assert.equal(calls.view, 1);
  } finally {
    m.unmount();
  }
});

test("内联样式钉死:minWidth:0 / overflowWrap:anywhere(@295347)", () => {
  const m = mount({ message: "x", onViewUsage: () => {} });
  try {
    const span = contentSpan(m);
    assert.equal(span.style.getPropertyValue("overflow-wrap"), "anywhere");
    assert.equal(span.style.getPropertyValue("min-width"), "0px");
  } finally {
    m.unmount();
  }
});

test("closeTooltip 三元:缺省 warning → 'Dismiss warning';normal → 'Dismiss'(aria-label+title)", () => {
  const m1 = mount({ message: "x", onViewUsage: () => {} });
  try {
    const close1 = banner(m1).querySelector("button.closeButton_88YE4g");
    assert.ok(close1, "gy 关闭钮(closeButton_88YE4g)");
    assert.equal(close1.getAttribute("aria-label"), "Dismiss warning");
    assert.equal(close1.getAttribute("title"), "Dismiss warning");
  } finally {
    m1.unmount();
  }
  const m2 = mount({ message: "x", color: "normal", onViewUsage: () => {} });
  try {
    assert.equal(banner(m2).getAttribute("data-color"), "normal");
    const close2 = banner(m2).querySelector("button.closeButton_88YE4g");
    assert.ok(close2);
    assert.equal(close2.getAttribute("aria-label"), "Dismiss");
    assert.equal(close2.getAttribute("title"), "Dismiss");
  } finally {
    m2.unmount();
  }
});

test("两行 message:第二行走 markdown 包在 span.note_I-P6bg,后随 ' · ';第一行在 note 之外", () => {
  const m = mount({ message: "5 hour limit reached\n/resets at 3pm", onViewUsage: () => {} });
  try {
    const note = noteSpan(m);
    assert.ok(note, "第二行应渲染 note span");
    assert.ok(note.textContent!.includes("/resets at 3pm"), "note 内容为第二行(markdown 渲染)");
    assert.ok(note.textContent!.endsWith(" · "), "note 尾随 ' ·'+空格(children: [Ic,' ·',' '])");
    const span = contentSpan(m);
    assert.ok(
      span.textContent!.startsWith("5 hour limit reached · "),
      "第一行为纯文本,直接作为 span 子节点",
    );
    assert.equal(buttons(m).length, 1);
  } finally {
    m.unmount();
  }
});

test("第二行为空(message 以换行结尾):`d &&` 短路 → 不渲染 note span(原版语义)", () => {
  const m = mount({ message: "5 hour limit reached\n", onViewUsage: () => {} });
  try {
    assert.equal(noteSpan(m), null, "d='' 为假,note 段不渲染");
    assert.equal(contentSpan(m).textContent, "5 hour limit reached · View usage");
  } finally {
    m.unmount();
  }
});

test("onGetMoreUsage + offerPill:offerPill_I-P6bg pill + 'Get more usage';整段 textContent 全等钉死分隔串", () => {
  const calls = makeCalls();
  const m = mount({
    message: "limit reached",
    onViewUsage: () => { calls.view++; },
    onGetMoreUsage: () => { calls.more++; },
    offerPill: "CRED5",
  });
  try {
    const pill = m.container.querySelector("span.offerPill_I-P6bg");
    assert.ok(pill, "offerPill 在场应渲染 pill span");
    assert.equal(pill.textContent, "CRED5");
    const btns = buttons(m);
    assert.equal(btns.length, 2);
    assert.equal(btns[0].textContent, "Get more usage");
    assert.equal(btns[0].className, "usageLink_I-P6bg");
    assert.equal(btns[1].textContent, "View usage");
    // c, " ·", " ", pill, " ·", " ", "Get more usage", " ", "·", " ", "View usage"
    assert.equal(
      contentSpan(m).textContent,
      "limit reached · CRED5 · Get more usage · View usage",
      "' ·'/空格/' ·'/空格 + 空格·空格 分隔逐字(@295349-295375)",
    );
    fireClick(btns[0]);
    assert.equal(calls.more, 1);
    assert.equal(calls.view, 0);
  } finally {
    m.unmount();
  }
});

test("onGetMoreUsage 在场但 offerPill 缺省:只有 'Get more usage' 段,pill 不渲染", () => {
  const m = mount({
    message: "limit reached",
    onViewUsage: () => {},
    onGetMoreUsage: () => {},
  });
  try {
    assert.equal(m.container.querySelector("span.offerPill_I-P6bg"), null);
    assert.equal(
      contentSpan(m).textContent,
      "limit reached · Get more usage · View usage",
    );
  } finally {
    m.unmount();
  }
});

test("!onGetMoreUsage && adminAsk:GMn 整包展开透传(点 label → onSend),后随 ' · '", () => {
  const calls = makeCalls();
  const m = mount({
    message: "limit reached",
    onViewUsage: () => { calls.view++; },
    adminAsk: adminAsk(calls),
  });
  try {
    const btns = buttons(m);
    assert.equal(btns.length, 2, "GMn label 按钮 + View usage");
    assert.equal(btns[0].textContent, "Request more usage", "adminAsk.offer.label 透传");
    assert.equal(btns[1].textContent, "View usage");
    assert.equal(
      contentSpan(m).textContent,
      "limit reached · Request more usage · View usage",
      "GMn 后随 ' ·'+空格(@295378)",
    );
    fireClick(btns[0]);
    assert.equal(calls.send, 1, "adminAsk.onSend 整包展开生效");
  } finally {
    m.unmount();
  }
});

test("adminAsk 与 onGetMoreUsage 同时在场:`!i && r` 压制 adminAsk 段,GMn 不渲染", () => {
  const calls = makeCalls();
  const m = mount({
    message: "limit reached",
    onViewUsage: () => {},
    onGetMoreUsage: () => {},
    adminAsk: adminAsk(calls),
  });
  try {
    const texts = buttons(m).map((b) => b.textContent);
    assert.deepEqual(texts, ["Get more usage", "View usage"]);
    assert.equal(calls.send, 0);
  } finally {
    m.unmount();
  }
});

test("onLearnMore:追加 空格+'·'+空格+按钮;缺省文案 'Learn more',可自定义;点击生效", () => {
  const calls = makeCalls();
  const m1 = mount({ message: "x", onViewUsage: () => {}, onLearnMore: () => { calls.learn++; } });
  try {
    assert.equal(buttons(m1).length, 2);
    assert.equal(buttons(m1)[1].textContent, "Learn more", "缺省 'Learn more'(@295338)");
    assert.equal(
      contentSpan(m1).textContent,
      "x · View usage · Learn more",
      "' '+'·'+' ' 分隔(@295386-295389)",
    );
    fireClick(buttons(m1)[1]);
    assert.equal(calls.learn, 1);
  } finally {
    m1.unmount();
  }
  const m2 = mount({
    message: "x",
    onViewUsage: () => {},
    onLearnMore: () => {},
    learnMoreLabel: "More info",
  });
  try {
    assert.equal(buttons(m2)[1].textContent, "More info");
    assert.equal(contentSpan(m2).textContent, "x · View usage · More info");
  } finally {
    m2.unmount();
  }
});

test("onViewUsage 未传:'View usage' 按钮仍无条件渲染(原版无守卫),点击无副作用", () => {
  const m = mount({ message: "x" });
  try {
    const btns = buttons(m);
    assert.equal(btns.length, 1);
    assert.equal(btns[0].textContent, "View usage");
    fireClick(btns[0]); // onClick=undefined,不应抛错
  } finally {
    m.unmount();
  }
});
