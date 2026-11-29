/**
 * store-outputStyle.test —— Output Styles 四步向导的 store 链路语义钉死。
 *
 * 覆盖(原版锚点 restored/webview/index.pretty.js):
 *   - session.getOutputStyleLocations @197972-197976:无通道 throw Error("No active
 *     Claude channel");有通道委托连接层(@179955,channelId 走 sendRequest 第二参)
 *     → {project, user}
 *   - session.createOutputStyle @197978-197987:connection.createOutputStyle
 *     (@179959,payload draft/level/replace);kind==="saved" 且 availableStyles 存在
 *     → 写 outputStyleList(@197986-197987);kind==="exists"(宿主
 *     cliBridgeManager.ts:6428 EEXIST)原样透传且不写列表
 *   - 冒烟:CreateOutputStyleDialog(Composer.tsx:182)以真实 store session 对象
 *     挂载——挂载 useEffect(Composer.tsx:232)真跑 getOutputStyleLocations,
 *     无通道/有通道两分支均不再抛 "not a function"
 *
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:esbuild 打包(jsx
 * automatic)后 node --test。独立运行(未在门 entry 固定清单内,与 recovered-*
 * 测试同惯例,如 recovered-tMt.test.ts 同为 act+createRoot 对话框测试)。
 * 注意:act+createRoot 的对话框真实挂载会让 React 18 调度器打开 MessageChannel
 * 端口(端口在 Node 下持有事件循环)——独立复跑请加 --test-force-exit,测试本身
 * 全部通过、与被还原代码无关;门禁 entry 不含本文件不受影响。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { createStores } from "../store";
import { CreateOutputStyleDialog } from "../components/Composer";

// jsdom 全局补齐:setup.ts 未定义 HTMLElement 等构造器,而 overlay.ts 焦点陷阱
// 的卸载路径(useFocusTrap cleanup,overlay.ts:206)以 `previousFocus instanceof
// HTMLElement` 直接引用全局 → Dialog 卸载时抛 "HTMLElement is not defined"。
// 与 recovered-tMt.test.ts 同法:只补本测试需要的全局,不改 setup.ts。
const jsdomWindow = (globalThis as unknown as { window?: Record<string, unknown> }).window;
if (jsdomWindow) {
  for (const key of [
    "HTMLElement",
    "HTMLInputElement",
    "HTMLTextAreaElement",
    "HTMLButtonElement",
    "Element",
    "Node",
    "Text",
    "SVGElement",
  ]) {
    const g = globalThis as unknown as Record<string, unknown>;
    if (g[key] === undefined && jsdomWindow[key] !== undefined) g[key] = jsdomWindow[key];
  }
}

/** React 18 act 需要显式声明测试环境(effect 真跑) */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 被测 session 面(真实 createSessionObject 产物,按用到的成员声明) */
type SessionUnderTest = {
  getOutputStyleLocations(): Promise<{ project?: string; user?: string }>;
  createOutputStyle(
    draft: unknown,
    level: unknown,
    replace: boolean,
  ): Promise<{ kind: "exists" | "saved"; availableStyles?: string[] }>;
  outputStyleList: { value: unknown };
  claudeChannelIdGetter(): string | undefined;
  __setClaudeChannelId(v: string | undefined): void;
};

type Stores = ReturnType<typeof createStores>;

/** 捕获出站 + 经真实入站路径(window "from-extension" → readMessages)驱动响应 */
function harness(stores: Stores): {
  outbound: Array<Record<string, unknown>>;
  lastRequest: () => Record<string, unknown> | undefined;
  respond: (requestId: unknown, response: unknown) => void;
} {
  const outbound: Array<Record<string, unknown>> = [];
  (stores.connection as unknown as { api: { postMessage: (m: unknown) => void } }).api = {
    postMessage: (m: unknown) => outbound.push(m as Record<string, unknown>),
  };
  // jsdom 的 Event 必须用 jsdom window 自带的 MessageEvent 构造器(Node 全局
  // MessageEvent 是 undici 的,dispatchEvent 会拒收)
  const JMessageEvent = (window as unknown as {
    MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
  }).MessageEvent;
  const respond = (requestId: unknown, response: unknown): void => {
    window.dispatchEvent(
      new JMessageEvent("message", {
        data: { type: "from-extension", message: { type: "response", requestId, response } },
      }),
    );
  };
  const lastRequest = () =>
    outbound.find((m) => (m as { type?: string }).type === "request") as
      | Record<string, unknown>
      | undefined;
  return { outbound, lastRequest, respond };
}

/** 真实 store 会话(createSession → __launchChannel → claudeChannelId 就位)。
 *  disposeEngines:释放 boot/create 两个 session 的 EngineSurfaceManager
 *  (dispose @engineSurface.ts)——createStores 自举会话即设通道,engine wiring 在
 *  served===undefined 时武装 ENGINE_IDLE_TIMEOUT=20000(engineSurface.ts:1154,
 *  经 :518-527 通道 watch effect 的 reset()→awaitEngine()),不释放则 node --test
 *  进程在测试通过后仍滞留 ~20s+ 才退出。 */
async function makeSession(): Promise<{
  stores: Stores;
  session: SessionUnderTest;
  disposeEngines: () => void;
}> {
  const stores = createStores();
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | { engineSurface?: { dispose(): void } }
    | null;
  const session = (await stores.sessions.createSession()) as never as SessionUnderTest;
  const disposeEngines = (): void => {
    boot?.engineSurface?.dispose();
    (session as unknown as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
  };
  return { stores, session, disposeEngines };
}

describe("outputStyle store 链路(原 @197972/@197978)", () => {
  test("无通道:getOutputStyleLocations/createOutputStyle throw Error('No active Claude channel')(原 @197973/@197979)", async () => {
    const { session, disposeEngines } = await makeSession();
    (session.__setClaudeChannelId as (v: string | undefined) => void)(undefined);
    await assert.rejects(
      () => session.getOutputStyleLocations(),
      { name: "Error", message: "No active Claude channel" },
    );
    await assert.rejects(
      () => session.createOutputStyle({ name: "x" }, "project", false),
      { name: "Error", message: "No active Claude channel" },
    );
    disposeEngines();
  });

  test("getOutputStyleLocations:发 {type:'get_output_style_locations'}(channelId 走 sendRequest 第二参,原 @179955)→ {project,user}", async () => {
    const { stores, session, disposeEngines } = await makeSession();
    const { lastRequest, respond } = harness(stores);
    assert.ok(session.claudeChannelIdGetter(), "createSession 已设通道");
    const promise = session.getOutputStyleLocations();
    const sent = lastRequest();
    assert.ok(sent, "出站 request 信封");
    assert.deepEqual(sent.request, { type: "get_output_style_locations" });
    assert.equal(sent.channelId, session.claudeChannelIdGetter(), "channelId 即会话通道");
    // 宿主 cliBridgeManager.ts:5157-5160 get_output_style_locations_response 形状
    respond(sent.requestId, {
      type: "get_output_style_locations_response",
      project: ".claude/output-styles",
      user: "/home/u/.claude/output-styles",
    });
    assert.deepEqual(await promise, {
      project: ".claude/output-styles",
      user: "/home/u/.claude/output-styles",
    });
    disposeEngines();
  });

  test("createOutputStyle:发 {type:'create_output_style', draft, level, replace};kind==='saved' 且 availableStyles 非空 → outputStyleList 更新(原 @197986)", async () => {
    const { stores, session, disposeEngines } = await makeSession();
    const { lastRequest, respond } = harness(stores);
    assert.equal(session.outputStyleList.value, undefined, "初始未设列表");
    const draft = { name: "My Style", description: "", instructions: "", keepCodingInstructions: true };
    const promise = session.createOutputStyle(draft, "project", false);
    const sent = lastRequest();
    assert.ok(sent, "出站 request 信封");
    assert.deepEqual(sent.request, {
      type: "create_output_style",
      draft,
      level: "project",
      replace: false,
    });
    // 宿主 cliBridgeManager.ts:6445-6448 create_output_style_response.saved 形状
    respond(sent.requestId, {
      type: "create_output_style_response",
      result: { kind: "saved", filePath: "/p/.claude/output-styles/my-style.md", availableStyles: ["default", "My Style"] },
    });
    const result = await promise;
    assert.deepEqual(result, {
      kind: "saved",
      filePath: "/p/.claude/output-styles/my-style.md",
      availableStyles: ["default", "My Style"],
    });
    assert.deepEqual(session.outputStyleList.value, ["default", "My Style"], "outputStyleList 已写(原 @197986)");
    disposeEngines();
  });

  test("kind==='exists'(宿主 :6428 EEXIST)原样透传,outputStyleList 不动", async () => {
    const { stores, session, disposeEngines } = await makeSession();
    const { lastRequest, respond } = harness(stores);
    const before = session.outputStyleList.value;
    const promise = session.createOutputStyle({ name: "My Style" }, "user", false);
    const sent = lastRequest();
    assert.ok(sent, "出站 request 信封");
    assert.deepEqual(sent.request, {
      type: "create_output_style",
      draft: { name: "My Style" },
      level: "user",
      replace: false,
    });
    respond(sent.requestId, { type: "create_output_style_response", result: { kind: "exists" } });
    assert.deepEqual(await promise, { kind: "exists" }, "透传,无 availableStyles");
    assert.equal(session.outputStyleList.value, before, "exists 分支不写列表");
    disposeEngines();
  });

  test("existingStyles 回退数据面(原 @305281-305283 修复):session.drawnClaudeConfig.available_output_styles 可达——曾误读 e.config 回退恒 undefined → 重名校验永不触发", () => {
    // ChatArea.stylesOpen 挂载点:existingStyles = outputStyleList.value ??
    // drawnClaudeConfig.value?.available_output_styles(原 @305282-305283)。
    // 第二支的数据源是会话对象上的 drawnClaudeConfig 信号(store.ts:1113 = 原
    // @195094 claudeConfig ?? storedClaudeConfig),宿主 update_state 的 state
    // 不携带该键 → 曾误写的 e.config 回退恒 undefined。
    const stores = createStores();
    const session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as never as {
      outputStyleList: { value: unknown };
      drawnClaudeConfig: { value?: { available_output_styles?: string[] } };
      engineSurface?: { dispose(): void };
    };
    const fallbackOf = (): unknown =>
      session.outputStyleList.value ?? session.drawnClaudeConfig.value?.available_output_styles;
    // 首次保存前 outputStyleList 未设(refreshOutputStyleForPicker 为桩)→ 走回退
    assert.equal(session.outputStyleList.value, undefined);
    assert.equal(fallbackOf(), undefined, "claudeConfig 未推送前回退为 undefined(与原版一致)");
    // 宿主推送 claudeConfig(update_state.request.config → pushedClaudeConfig →
    // claudeConfig,store.ts:2394-2403)→ 回退可达
    (stores.connection.pushedClaudeConfig as unknown as { set(v: unknown): void }).set({
      available_output_styles: ["default", "Explanatory"],
    });
    assert.deepEqual(
      fallbackOf(),
      ["default", "Explanatory"],
      "回退支从 drawnClaudeConfig.available_output_styles 取值",
    );
    // 首支优先:outputStyleList 一旦由 createOutputStyle 写入(测试 3 已覆盖)即压过回退
    session.outputStyleList.value = ["default", "My Style"];
    assert.deepEqual(fallbackOf(), ["default", "My Style"], "outputStyleList 优先(?? 首支)");
    session.engineSurface?.dispose();
  });
});

describe("CreateOutputStyleDialog 冒烟(真实 store session 挂载)", () => {
  const mount = (session: SessionUnderTest): { unmount: () => void } => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        createElement(CreateOutputStyleDialog, {
          session: session as never,
          existingStyles: ["default"],
          onClose: () => {},
          onSaved: () => {},
        }),
      );
    });
    return {
      // 对话框经 createPortal 渲染进 document.body(原 Jb)——断言打 body;
      // unmount 必须始终执行(失败路径泄漏 portal root 会占住 React 调度器句柄,
      // node --test 进程不退出)
      unmount: () => {
        act(() => {
          root.unmount();
        });
        container.remove();
      },
    };
  };

  test("无通道:挂载 useEffect 调 getOutputStyleLocations → rejection 被组件吞掉,不再抛 'not a function'", async () => {
    const { stores, session, disposeEngines } = await makeSession();
    harness(stores);
    (session.__setClaudeChannelId as (v: string | undefined) => void)(undefined);
    const m = mount(session);
    try {
      assert.ok(
        document.body.innerHTML.includes("Build a custom style"),
        "向导挂载(createPortal → body,Composer.tsx:82 title)",
      );
    } finally {
      m.unmount();
      disposeEngines();
    }
  });

  test("有通道:挂载 useEffect 发 get_output_style_locations 并消化响应(此前方法缺失即 TypeError)", async () => {
    const { stores, session, disposeEngines } = await makeSession();
    const { lastRequest, respond } = harness(stores);
    const m = mount(session);
    try {
      const sent = lastRequest();
      assert.ok(sent, "挂载即发 get_output_style_locations(Composer.tsx:232)");
      assert.deepEqual(sent.request, { type: "get_output_style_locations" });
      // respond 收进 act 作用域:setState 落在 act 内由 act 同步冲刷,
      // 避免 React 调度器为并发更新打开 MessageChannel 端口(端口在 Node 下
      // 持有事件循环,node --test 进程不退出)
      await act(async () => {
        respond(sent.requestId, {
          type: "get_output_style_locations_response",
          project: ".claude/output-styles",
          user: "/home/u/.claude/output-styles",
        });
      });
      assert.ok(
        document.body.innerHTML.includes("Build a custom style"),
        "消化响应后向导仍渲染",
      );
    } finally {
      m.unmount();
      disposeEngines();
    }
  });
});
