/**
 * recovered-GMn.test —— 语义钉死:admin request 内联操作(原 GMn @295398-295499)。
 *
 * 原版逐条钉住(restored/webview/index.pretty.js):
 *   1. 状态文本四级取值(@295427-295434):state "sent"|"pending" → doneLabel;
 *      sending 中 → "Sending request…"(…=U+2026,字节 e2 80 a6);失败且未进
 *      确认 → "Couldn't send your request · "(·=U+00B7 字节 c2 b7,ASCII 撇号,
 *      尾随空格);否则 null。
 *   2. 状态 span(@295441-295455):tabIndex=-1、role="status";类名 offerPill
 *      (sent|pending)/ askStatus(sending 中)/ 其余无 class 属性(void 0)。
 *   3. sent|pending 或 sending 态只渲染状态 span,无按钮(@295456-295457)。
 *   4. 默认分支(@295483-295498):按钮 usageLink_I-P6bg;文案 failed →
 *      "Try again",否则 label;点击先记 attemptedRef;confirm 为真 → 进确认
 *      分支 + onConfirmOpened 并 return(onSend 不调用),否则 sending + onSend。
 *   5. 确认分支(@295458-295482):confirmPrompt span + "Send request" + " · " +
 *      "Cancel";Send request 有 ref d、打开后聚焦;点击 → sending + onSend;
 *      Cancel → 关确认 + onConfirmCancelled。
 *   6. 超时(@295413-295425 + KMn @295397):sending 态挂 delay=20000 的
 *      setTimeout,回调参数直传三个 setter(b(!1),_(!0),x(!1));触发后转失败。
 *   7. 聚焦 effects(@295435-295440):确认打开聚焦 Send 按钮;状态文本非 null
 *      且尝试过发送时聚焦状态 span。
 *   8. 复位 effect(@295410-295412):state/lastFileFailed/revision 任一变化
 *      复位 sending/timedOut/confirmOpen。
 *   9. 调用点接线(@296994-297009):onSend → requestAdminLimitIncrease;
 *      onConfirmOpened/onConfirmCancelled 仅埋点,无参调用。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { GMn } from "../components/recovered/GMn";
import type { GMnOffer, GMnProps } from "../components/recovered/GMn";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 挂载句柄 */
type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  /** 重渲染(换 offer/回调) */
  render: (props: GMnProps) => void;
  /** 卸载 */
  unmount: () => void;
};

function mount(props: GMnProps): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (p: GMnProps) => {
    act(() => {
      root.render(createElement(GMn, p));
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

/** 组件内全部按钮(按文档序) */
function buttons(m: Mount): HTMLButtonElement[] {
  return Array.from(m.container.querySelectorAll("button"));
}

/** 状态 span(状态态时为根元素) */
function statusSpan(m: Mount): HTMLSpanElement | null {
  return m.container.querySelector("span[role='status']");
}

/** 透明劫持 setTimeout:记录 (delay, callback, args) 并原样透传(不改变调度行为) */
type TimerRecord = { delay: number | undefined; callback: (...args: unknown[]) => void; args: unknown[] };

function captureTimers(): { records: TimerRecord[]; restore: () => void } {
  const records: TimerRecord[] = [];
  const original = globalThis.setTimeout.bind(globalThis) as (...callArgs: unknown[]) => unknown;
  const wrapped = ((...callArgs: unknown[]) => {
    records.push({
      delay: callArgs[1] as number | undefined,
      callback: callArgs[0] as (...args: unknown[]) => void,
      args: callArgs.slice(2),
    });
    return original(...callArgs);
  }) as typeof setTimeout;
  const previous = globalThis.setTimeout;
  globalThis.setTimeout = wrapped;
  return { records, restore: () => { globalThis.setTimeout = previous; } };
}

/** 免确认直接发送的默认 offer(调用点:非 rejected 态时 adminAsk 为 null,
 *  rejected 态 offer 来自后端;state 其余取值观察为 "can_ask" @189997-190006) */
function baseOffer(overrides: Partial<GMnOffer> = {}): GMnOffer {
  return { state: "can_ask", label: "Request more usage", ...overrides };
}

function baseProps(offer: GMnOffer, calls: Record<string, number> = {}): GMnProps & { calls: Record<string, number> } {
  const counter = { onSend: 0, onConfirmOpened: 0, onConfirmCancelled: 0, ...calls };
  return {
    offer,
    onSend: () => { counter.onSend++; },
    onConfirmOpened: () => { counter.onConfirmOpened++; },
    onConfirmCancelled: () => { counter.onConfirmCancelled++; },
    calls: counter,
  } as GMnProps & { calls: Record<string, number> };
}

function fireClick(target: Element): void {
  act(() => {
    target.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

test("state=sent:只渲染状态 span,offerPill 类,文本=doneLabel,无按钮", () => {
  const m = mount(baseProps(baseOffer({ state: "sent", doneLabel: "Limit increase requested" })));
  try {
    const span = statusSpan(m);
    assert.ok(span, "应有状态 span");
    assert.equal(span.className, "offerPill_I-P6bg");
    assert.equal(span.getAttribute("tabindex"), "-1");
    assert.equal(span.getAttribute("role"), "status");
    assert.equal(span.textContent, "Limit increase requested");
    assert.equal(buttons(m).length, 0, "sent 态不应有按钮");
  } finally {
    m.unmount();
  }
});

test("state=pending:同 offerPill 类,文本=doneLabel", () => {
  const m = mount(baseProps(baseOffer({ state: "pending", doneLabel: "Request pending" })));
  try {
    const span = statusSpan(m);
    assert.ok(span);
    assert.equal(span.className, "offerPill_I-P6bg");
    assert.equal(span.textContent, "Request pending");
  } finally {
    m.unmount();
  }
});

test("state=sending(后端态):askStatus 类,文本=Sending request…(U+2026),无按钮", () => {
  const m = mount(baseProps(baseOffer({ state: "sending", label: "x" })));
  try {
    const span = statusSpan(m);
    assert.ok(span);
    assert.equal(span.className, "askStatus_I-P6bg");
    assert.equal(span.textContent, "Sending request…");
    assert.equal(buttons(m).length, 0);
  } finally {
    m.unmount();
  }
});

test("默认分支:label 按钮 usageLink 类;confirm=false 点击 → onSend 无参调用 + 进 sending 态", () => {
  const p = baseProps(baseOffer());
  const m = mount(p);
  try {
    assert.equal(statusSpan(m), null, "初始无状态 span");
    const btn = buttons(m)[0];
    assert.ok(btn);
    assert.equal(btn.className, "usageLink_I-P6bg");
    assert.equal(btn.textContent, "Request more usage");
    fireClick(btn);
    assert.equal(p.calls.onSend, 1);
    const span = statusSpan(m);
    assert.ok(span);
    assert.equal(span.className, "askStatus_I-P6bg");
    assert.equal(span.textContent, "Sending request…");
    assert.equal(p.calls.onConfirmOpened, 0);
    assert.equal(p.calls.onConfirmCancelled, 0);
  } finally {
    m.unmount();
  }
});

test("超时钉死:点击后挂 delay=20000 的 setTimeout 且回调参数为三个 setter;触发 → 失败文案 + Try again", () => {
  const p = baseProps(baseOffer());
  const { records, restore } = captureTimers();
  try {
    const m = mount(p);
    try {
      records.length = 0; // 只看挂载后的记录
      fireClick(buttons(m)[0]);
      const timer = records.find((r) => r.delay === 20000);
      assert.ok(timer, "应有 delay=20000(KMn)的 setTimeout 记录");
      assert.equal(timer.args.length, 3, "原版 setTimeout(cb, KMn, a, c, r) 直传三个 setter");
      for (const arg of timer.args) assert.equal(typeof arg, "function");
      // 原回调体 b(!1), _(!0), x(!1):模拟 20s 到点
      act(() => { timer.callback(...(timer.args as [])); });
      const span = statusSpan(m);
      assert.ok(span);
      assert.equal(span.textContent, "Couldn't send your request · ", "失败文案,U+00B7,尾随空格");
      assert.equal(span.className, "", "失败态无类名(原 void 0)");
      const btn = buttons(m)[0];
      assert.ok(btn);
      assert.equal(btn.textContent, "Try again", "失败后按钮文案");
    } finally {
      m.unmount();
    }
  } finally {
    restore();
  }
});

test("confirm=true:点击 → 进确认分支 + onConfirmOpened,onSend 不调用;Send request 自动聚焦", () => {
  const p = baseProps(baseOffer({ confirm: true, confirmPrompt: "Ask your admin for more usage?" }));
  const m = mount(p);
  try {
    fireClick(buttons(m)[0]);
    assert.equal(p.calls.onConfirmOpened, 1);
    assert.equal(p.calls.onSend, 0, "确认分支打开时 onSend 未调用");
    const btns = buttons(m);
    assert.equal(btns.length, 2);
    assert.equal(btns[0].textContent, "Send request");
    assert.equal(btns[1].textContent, "Cancel");
    for (const b of btns) assert.equal(b.className, "usageLink_I-P6bg");
    const span = m.container.querySelector("span:not([role])");
    assert.ok(span);
    assert.equal(span.textContent, "Ask your admin for more usage?");
    assert.equal(
      m.container.textContent,
      "Ask your admin for more usage? Send request · Cancel",
      "分隔 ' ' 与 '·' 原样(children: [span,' ',button,' ','·',' ',button])",
    );
    assert.equal(document.activeElement, btns[0], "确认打开后聚焦 Send 按钮(@295435-295437)");
  } finally {
    m.unmount();
  }
});

test("确认分支 Cancel:关确认 + onConfirmCancelled,onSend 仍未调用,回到 label 按钮", () => {
  const p = baseProps(baseOffer({ confirm: true, confirmPrompt: "Confirm?" }));
  const m = mount(p);
  try {
    fireClick(buttons(m)[0]);
    fireClick(buttons(m)[1]); // Cancel
    assert.equal(p.calls.onConfirmCancelled, 1);
    assert.equal(p.calls.onSend, 0);
    assert.equal(buttons(m).length, 1);
    assert.equal(buttons(m)[0].textContent, "Request more usage");
    assert.equal(statusSpan(m), null);
    // 重新进入并发送:Send request → onSend 1 次 + sending 态
    fireClick(buttons(m)[0]);
    fireClick(buttons(m)[0]); // Send request
    assert.equal(p.calls.onSend, 1);
    const span = statusSpan(m);
    assert.ok(span);
    assert.equal(span.textContent, "Sending request…");
  } finally {
    m.unmount();
  }
});

test("确认分支 Send request:发送后状态 span 获得焦点(attemptedRef → 聚焦 effect)", () => {
  const p = baseProps(baseOffer({ confirm: true, confirmPrompt: "Confirm?" }));
  const m = mount(p);
  try {
    fireClick(buttons(m)[0]);
    fireClick(buttons(m)[0]); // Send request
    const span = statusSpan(m);
    assert.ok(span);
    assert.equal(document.activeElement, span, "状态文本出现且尝试过发送时聚焦状态 span(@295438-295440)");
    assert.equal(document.activeElement.getAttribute("tabindex"), "-1");
  } finally {
    m.unmount();
  }
});

test("lastFileFailed===true:按钮文案 Try again;点击仍按 confirm 分支走", () => {
  const p = baseProps(baseOffer({ lastFileFailed: true, confirm: true, confirmPrompt: "Retry?" }));
  const m = mount(p);
  try {
    assert.equal(buttons(m)[0].textContent, "Try again");
    fireClick(buttons(m)[0]);
    assert.equal(p.calls.onConfirmOpened, 1);
    assert.equal(p.calls.onSend, 0);
    assert.equal(buttons(m)[0].textContent, "Send request");
  } finally {
    m.unmount();
  }
});

test("复位 effect:失败(超时)态下 revision 变化 → 复位三态,回默认分支,失败文案消失", () => {
  const p = baseProps(baseOffer());
  const m = mount(p);
  try {
    fireClick(buttons(m)[0]);
    const span1 = statusSpan(m);
    assert.ok(span1);
    // revision 变化触发复位 effect(此处 revision 未传 → undefined→2 变化)
    m.render(baseProps(baseOffer({ revision: 2 })));
    assert.equal(statusSpan(m), null, "复位后状态 span 消失");
    assert.equal(buttons(m)[0].textContent, "Request more usage", "timedOut 复位后恢复 label");
  } finally {
    m.unmount();
  }
});

test("默认分支点击也标记 attemptedRef:免确认发送后状态 span 立即聚焦", () => {
  const p = baseProps(baseOffer());
  const m = mount(p);
  try {
    fireClick(buttons(m)[0]);
    const span = statusSpan(m);
    assert.ok(span);
    assert.equal(document.activeElement, span);
  } finally {
    m.unmount();
  }
});

test("sent 态 doneLabel 缺省:f 为 undefined 而非 null,span 仍渲染(保持原版 f===null 判定语义)", () => {
  const m = mount(baseProps(baseOffer({ state: "sent" })));
  try {
    const span = statusSpan(m);
    assert.ok(span, "原版 f !== null 时 g 照常渲染(295441-295443)");
    assert.equal(span.textContent, "");
    assert.equal(span.className, "offerPill_I-P6bg");
  } finally {
    m.unmount();
  }
});
