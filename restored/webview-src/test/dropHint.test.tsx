import "./setup";
import { flushBootSession } from "./setup";
/**
 * dropHint.test —— 侧栏拖放提示层（dFn/pFn hook + dropInfoOverlay 渲染点）语义钉死。
 *
 * 覆盖（原版锚点 restored/webview/index.pretty.js）：
 *   1. dFn @306141-306147：types 含 Files/resourceurls/codeeditors 之一即真；
 *      其他/空/缺省 → false（includes 精确匹配，"file" 小写不命中）。
 *   2. pFn @306150-306190：window.IS_SIDEBAR=false（主面板）不安装监听 →
 *      dragenter 不改显示态（行为级证明：无监听则无状态翻转）；
 *      IS_SIDEBAR=true 时 enter(命中 types)→true，drop→false，不命中 types
 *      不置位。
 *   3. 节流：leave 距 enter <uFn=500ms（快速跨过）且距上次通知 >hFn=5000ms
 *      → showNotification("Hold Shift while dragging to drop files into
 *      Claude Code","info") 一次；5000ms 内重进不重复通知；>5000ms 再通知；
 *      间隔 ≥500ms 的慢速 leave 不通知（原 @306163 守卫）；enter=null 的
 *      leave 只清态不通知（原 @306159 守卫）。
 *   4. 渲染点 @304921-304925：ChatArea 真挂载（createRoot+act，真实 store
 *      会话）——chatContainer(Bt.chatContainer) 首子 `Gr && dropInfoOverlay`，
 *      文案 "Drop to attach as context" 逐字；主面板 IS_SIDEBAR=false 渲染点
 *      保留但 dragenter 永不显示（Gr 恒 false）。
 *
 * 运行方式与 scripts/run-tests.mjs webview 测试门一致：esbuild 打包（jsx
 * automatic）后 node --test（已注册进门 entry 固定清单）。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import type { ReactElement } from "react";


/* setup.ts 注入 window/document 但未把 DOM 构造器提到 globalThis（同
 * recovered-SessionList.test.ts / panelUsage.test.tsx 惯例补齐） */
const __domWindow = (globalThis as unknown as { window: Window }).window as unknown as Record<string, unknown>;
for (const __key of [
  "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLSpanElement",
  "HTMLButtonElement", "HTMLDivElement", "HTMLMarkElement",
  "Node", "Element", "Event", "CustomEvent",
  "KeyboardEvent", "MouseEvent", "FocusEvent", "WheelEvent", "DragEvent",
  "DataTransfer", "DataTransferItem", "DataTransferItemList", "Range", "Selection",
  "SVGElement", "Text",
]) {
  const existing = globalThis as unknown as Record<string, unknown>;
  if (existing[__key] === undefined && __domWindow[__key] !== undefined)
    existing[__key] = __domWindow[__key];
}
{
  const htmlCtor = (globalThis as unknown as { HTMLElement?: { prototype: Record<string, unknown> } }).HTMLElement;
  if (htmlCtor && typeof htmlCtor.prototype.scrollIntoView === "undefined")
    htmlCtor.prototype.scrollIntoView = () => {};
}
// ChatArea 输入区高度 effect（原 ResizeObserver @304366）——jsdom 无实现，补最小桩
{
  const g = globalThis as unknown as Record<string, unknown>;
  if (g["ResizeObserver"] === undefined) {
    g["ResizeObserver"] = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }
}

/** React 18 act 需要显式声明测试环境（effect/监听真跑） */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { hasDroppableTypes, useSidebarDropHint } from "../components/ChatArea";

/* ── 1. dFn @306141-306147 ── */

describe("dFn types 判定（原 @306141-306147）", () => {
  test("Files / resourceurls / codeeditors 各自与组合 → true", () => {
    assert.equal(hasDroppableTypes(["Files"]), true);
    assert.equal(hasDroppableTypes(["resourceurls"]), true);
    assert.equal(hasDroppableTypes(["codeeditors"]), true);
    assert.equal(hasDroppableTypes(["text/plain", "Files"]), true);
    assert.equal(hasDroppableTypes(["codeeditors", "resourceurls"]), true);
  });

  test("其他 types / 空 / 缺省 → false（includes 精确匹配）", () => {
    assert.equal(hasDroppableTypes(["text/plain"]), false);
    assert.equal(hasDroppableTypes(["file"]), false, "小写不命中");
    assert.equal(hasDroppableTypes(["application/json"]), false);
    assert.equal(hasDroppableTypes([]), false);
    assert.equal(hasDroppableTypes(undefined), false);
    assert.equal(hasDroppableTypes(null), false);
  });
});

/* ── 公共道具/挂载 ── */

/** showNotification 记录器（session 面；store.ts:1464 真身同形） */
type NotificationTarget = {
  showNotification: (message: string, severity?: "info" | "warning" | "error") => Promise<string | undefined>;
};

function makeTarget(): NotificationTarget & { calls: Array<{ message: string; severity?: string }> } {
  const calls: Array<{ message: string; severity?: string }> = [];
  return {
    calls,
    showNotification: (message, severity) => {
      calls.push({ message, severity });
      return Promise.resolve(undefined);
    },
  };
}

/** 派生监听事件（jsdom 无 DragEvent.dataTransfer 支持，以 Event+挂载属性模拟，
 *  监听器只读 e.dataTransfer?.types。Event 构造器显式取 jsdom window 的——
 *  Node 全局自带 undici Event，dispatchEvent 拒收非 jsdom 事件） */
function fireDrag(type: "dragenter" | "dragleave" | "drop", types?: string[]): void {
  const JEvent = (window as unknown as {
    Event: new (type: string, init?: { bubbles?: boolean }) => Event;
  }).Event;
  const ev = new JEvent(type, { bubbles: true });
  (ev as unknown as { dataTransfer?: { types: string[] } }).dataTransfer = { types: types ?? [] };
  document.dispatchEvent(ev);
}

const w = window as unknown as { IS_SIDEBAR?: boolean };

/** hook 探针：渲染显示态（show → 非空 div） */
function Probe({ target }: { target: NotificationTarget }): ReactElement {
  const show = useSidebarDropHint(target);
  return createElement("div", { "data-show": show ? "1" : "0" });
}

async function mountProbe(target: NotificationTarget): Promise<{ container: HTMLElement; unmount: () => Promise<void>; show: () => boolean }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(Probe, { target }));
  });
  return {
    container,
    show: () => container.querySelector('[data-show="1"]') !== null,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

/* ── 2. IS_SIDEBAR 开关（pFn @306156 gate） ── */

describe("pFn IS_SIDEBAR 门控（原 @306156）", () => {
  test("IS_SIDEBAR=false（主面板）：不安装监听 → dragenter 不置显示态", async () => {
    w.IS_SIDEBAR = false;
    const target = makeTarget();
    const probe = await mountProbe(target);
    try {
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
      });
      assert.equal(probe.show(), false, "无监听 → 显示态恒 false");
      assert.equal(target.calls.length, 0, "无通知");
      await act(async () => {
        fireDrag("dragleave");
        fireDrag("drop");
      });
      assert.equal(probe.show(), false);
    } finally {
      await probe.unmount();
    }
  });

  test("IS_SIDEBAR=true：enter(Files)→true；drop→false；不命中 types 不置位", async () => {
    w.IS_SIDEBAR = true;
    const target = makeTarget();
    const probe = await mountProbe(target);
    try {
      await act(async () => {
        fireDrag("dragenter", ["text/plain"]);
      });
      assert.equal(probe.show(), false, "不命中 types → 不置位（原 @306157-306159）");
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
      });
      assert.equal(probe.show(), true, "命中 types → 置位");
      await act(async () => {
        fireDrag("drop");
      });
      assert.equal(probe.show(), false, "drop 清态（原 @306186-306188）");
      await act(async () => {
        fireDrag("dragenter", ["resourceurls"]);
        fireDrag("dragleave");
      });
      assert.equal(probe.show(), false, "leave 清态（原 @306184-306185）");
    } finally {
      await probe.unmount();
    }
  });
});

/* ── 3. 节流（uFn=500 @306148 / hFn=5000 @306149） ── */

describe("pFn 节流通知（原 @306163-306172）", () => {
  test("快速跨过(<500ms)首距>5000ms 通知一次；5s 内重进不重复；>5s 再通知；慢速 leave 不通知", async (t) => {
    const timers = (t as unknown as {
      mock: { timers: { enable(o: object): void; tick(ms: number): void; setTime(ms: number): void; reset(): void } };
    }).mock.timers;
    w.IS_SIDEBAR = true;
    const target = makeTarget();
    const probe = await mountProbe(target);
    timers.enable({ apis: ["Date"] }); // Date.now 可控；setTimeout 保持真实
    timers.setTime(1_700_000_000_000); // mock 起点为 epoch 0 → 钉到真实量级(epoch ms)，
    // 否则 o.current=0 与 c 同量级 → c-o > hFn 恒假（原版运行期 Date.now() ≈ 1.7e12）
    try {
      // 首次快速跨过：o.current=0 → c-o ≈ 1.7e12 > 5000 → 通知
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
        fireDrag("dragleave");
      });
      assert.equal(target.calls.length, 1, "首次快速跨过通知一次");
      assert.equal(target.calls[0].message, "Hold Shift while dragging to drop files into Claude Code");
      assert.equal(target.calls[0].severity, "info");
      // 1s 后重进（距上次通知 1000ms < 5000ms）→ 不重复
      timers.tick(1000);
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
        fireDrag("dragleave");
      });
      assert.equal(target.calls.length, 1, "5s 内不重复通知");
      // 6s 后再快速跨过 → 再通知（6000 > 5000）
      timers.tick(6000);
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
        fireDrag("dragleave");
      });
      assert.equal(target.calls.length, 2, ">5s 再通知一次");
      // 慢速 leave（间隔 600ms ≥ uFn）→ 不通知（即使节流窗口已过）
      timers.tick(1000);
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
      });
      timers.tick(600);
      await act(async () => {
        fireDrag("dragleave");
      });
      assert.equal(target.calls.length, 2, "间隔 ≥500ms 非快速跨过 → 不通知");
      // enter=null 的 leave：只清态不通知（原 @306159 if (i.current !== null) 守卫）
      await act(async () => {
        fireDrag("dragleave");
      });
      assert.equal(target.calls.length, 2, "无 enter 记录 → 不通知");
    } finally {
      timers.reset();
      await probe.unmount();
    }
  });
});

/* ── 3.5 boot 会话创建门控（原 @310593 仅 IS_SESSION_LIST_ONLY 早退）──
 * 侧栏（IS_SIDEBAR=true、IS_SESSION_LIST_ONLY=false）与主面板同路：YFt @310156
 * 为真即无条件 createSession({isExplicit:!1})（@310779-310785），非 list-only
 * 一律渲染 VFt（@310856）→ 侧栏启动即建会话挂载 ChatArea，pFn 拖放提示 hook
 * 的生效环境即由此而来。IS_SIDEBAR 全 bundle 仅 @306156（本 hook 守卫）与
 * @310547（watchHostLiveness）两处引用，均不参与 boot。 */

describe("boot 会话创建门控（原 @310593 仅门控 IS_SESSION_LIST_ONLY）", () => {
  const wBoot = window as unknown as { IS_SIDEBAR?: boolean; IS_SESSION_LIST_ONLY?: boolean };

  /** 定向路由 mock 宿主（响应只进本 connection，消跨连接 "No handler" 广播噪声） */
  function installRoutedBootHost(): (conn: unknown) => void {
    const attached: Array<{ enqueueFromHost(m: Record<string, unknown>): void }> = [];
    (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
      postMessage: (msg: Record<string, unknown>) => {
        if ((msg as { type?: string }).type === "request") {
          setTimeout(() => {
            for (const c of attached)
              c.enqueueFromHost({ type: "response", requestId: msg.requestId, response: {} });
          }, 0);
        }
      },
    });
    return (conn: unknown) => {
      attached.push(conn as { enqueueFromHost(m: Record<string, unknown>): void });
    };
  }

  test("IS_SIDEBAR=true 且 IS_SESSION_LIST_ONLY=false（侧栏）→ createStores 即建 boot 会话", async () => {
    const prevSide = wBoot.IS_SIDEBAR;
    const prevList = wBoot.IS_SESSION_LIST_ONLY;
    wBoot.IS_SIDEBAR = true;
    wBoot.IS_SESSION_LIST_ONLY = false;
    try {
      const { createStores } = await import("../store");
      const attach = installRoutedBootHost();
      const stores = createStores();
      attach(stores.connection);
      // patch1（createSession await opened @200352）：boot 激活在 init 应答后的
      // 微任务级联内——先消化激活链再断言（断言语义不变）
      await flushBootSession();
      const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
        | { engineSurface?: { dispose(): void } }
        | null;
      assert.ok(boot, "侧栏 boot 建会话（原版 @310779-310785 无 IS_SIDEBAR 门控）");
      boot?.engineSurface?.dispose();
    } finally {
      wBoot.IS_SIDEBAR = prevSide;
      wBoot.IS_SESSION_LIST_ONLY = prevList;
    }
  });

  test("IS_SESSION_LIST_ONLY=true（会话列表 webview）→ 不建 boot 会话（原 @310593 早退）", async () => {
    const prevSide = wBoot.IS_SIDEBAR;
    const prevList = wBoot.IS_SESSION_LIST_ONLY;
    wBoot.IS_SESSION_LIST_ONLY = true;
    wBoot.IS_SIDEBAR = true; // IS_SIDEBAR 不参与：早退仅看 IS_SESSION_LIST_ONLY
    try {
      const { createStores } = await import("../store");
      const attach = installRoutedBootHost();
      const stores = createStores();
      attach(stores.connection);
      assert.equal(
        (stores.sessions.activeSession as unknown as { peek(): unknown }).peek(),
        null,
        "list-only 早退 → activeSession 恒 null（AppShell/SessionListPanel 由 main.tsx 分流）",
      );
    } finally {
      wBoot.IS_SIDEBAR = prevSide;
      wBoot.IS_SESSION_LIST_ONLY = prevList;
    }
  });
});


/* ── 4. 渲染点（@304921-304925，ChatArea 真挂载） ── */

describe("dropInfoOverlay 渲染点（原 chatContainer 首子 @304921-304925）", () => {
  /** 真实 store 会话 + ChatArea 真挂载（esbuild 门同构打包路径） */
  async function mountChatArea(): Promise<{
    container: HTMLElement;
    unmount: () => Promise<void>;
    disposeEngines: () => void;
  }> {
    const { createStores } = await import("../store");
    type Stores = ReturnType<typeof createStores>;
    // 定向投递（同 panelUsage.test.tsx harness 注）：响应只进本 connection 的
    // fromHost 队列，消跨连接 "No handler" 广播噪声（2026-11-19）
    const attached: Array<{ enqueueFromHost(m: Record<string, unknown>): void }> = [];
    const deliver = (message: Record<string, unknown>): void => {
      for (const c of attached) c.enqueueFromHost(message);
    };
    (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
      postMessage: (msg: Record<string, unknown>) => {
        if ((msg as { type?: string }).type === "request") {
          setTimeout(() => {
            const requestType = ((msg as { request?: Record<string, unknown> }).request?.type as string) ?? "";
            // 宿主无 Mods 面板语义（pipeline.test answerEngineState 同法）——否则
            // served 恒 undefined，engineSurface awaitEngine 武装 20s 空闲计时
            const response =
              requestType === "engine_ui_state" ? { available: false, word: "off" } : {};
            deliver({ type: "response", requestId: msg.requestId, response });
            if (requestType === "engine_ui_state" && msg.channelId !== undefined) {
              deliver({
                type: "request",
                requestId: `engine-state-${msg.channelId}`,
                channelId: msg.channelId,
                request: { type: "engine_surface_state", available: false, word: "off" },
              });
            }
          }, 0);
        }
      },
    });
    const stores = createStores() as Stores;
    attached.push(stores.connection as unknown as { enqueueFromHost(m: Record<string, unknown>): void });
    const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    boot?.engineSurface?.dispose();
    const session = (await stores.sessions.createSession()) as unknown as { engineSurface?: { dispose(): void } };
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const { ChatArea } = await import("../components/ChatArea");
    await act(async () => {
      root.render(
        createElement(ChatArea, {
          session,
          context: stores.context,
          onCreateNewSession: () => {},
          onReplaceWithNewSession: () => {},
          onTeleportCheckout: () => {},
        } as never),
      );
    });
    return {
      container,
      disposeEngines: () => {
        session.engineSurface?.dispose();
      },
      unmount: async () => {
        await act(async () => {
          root.unmount();
        });
        container.remove();
      },
    };
  }

  test("IS_SIDEBAR=true：dragenter(Files) → chatContainer 首子 dropInfoOverlay + 文案逐字；drop 后消失", async () => {
    w.IS_SIDEBAR = true;
    const chat = await mountChatArea();
    try {
      const chatContainer = chat.container.querySelector('[class*="chatContainer"]');
      assert.ok(chatContainer, "chatContainer 渲染容器（原 @304919）");
      assert.equal(
        chatContainer!.querySelector('[class*="dropInfoOverlay"]'),
        null,
        "初态 Gr=false → 无 overlay",
      );
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
      });
      const overlay = chatContainer!.querySelector('[class*="dropInfoOverlay"]');
      assert.ok(overlay, "enter 命中 → overlay 渲染（原 @304921-304925）");
      assert.equal(overlay!.getAttribute("class"), "dropInfoOverlay_07S1Yg", "Bt.dropInfoOverlay 类名逐字");
      assert.equal(chatContainer!.firstElementChild, overlay, "chatContainer 首子位");
      const span = overlay!.querySelector("span");
      assert.ok(span, "span 包裹（原 children: m('span', ...)）");
      assert.equal(span!.textContent, "Drop to attach as context", "文案逐字");
      await act(async () => {
        fireDrag("drop");
      });
      assert.equal(
        chatContainer!.querySelector('[class*="dropInfoOverlay"]'),
        null,
        "drop → Gr=false → overlay 卸下",
      );
    } finally {
      chat.disposeEngines();
      await chat.unmount();
    }
  });

  test("IS_SIDEBAR=false（主面板）：渲染点保留但 dragenter 永不显示（Gr 恒 false）", async () => {
    w.IS_SIDEBAR = false;
    const chat = await mountChatArea();
    try {
      assert.ok(chat.container.querySelector('[class*="chatContainer"]'), "chatContainer 渲染点保留");
      await act(async () => {
        fireDrag("dragenter", ["Files"]);
        fireDrag("dragleave");
      });
      assert.equal(
        chat.container.querySelector('[class*="dropInfoOverlay"]'),
        null,
        "主面板 hook 不挂监听 → 永不显示（1:1 条件渲染）",
      );
    } finally {
      chat.disposeEngines();
      await chat.unmount();
    }
  });
});
