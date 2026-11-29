/**
 * audit2-permission.test —— 审计批次②权限卡钉死测试(lNt @287535-288005)。
 *
 * 钉死点(全部先红后绿:先在未修代码上跑红,修复后同命令跑绿):
 *   ① HAn 第三参是 setState(原体 @287927 HAn(t,e,b,{…}),b=@287555 [y,b]=B(null)
 *      的 setter;@288006 HAn 把第三参原样传给 Eg(...).permissionRequest 第三参;
 *      @267588 AskUserQuestion permissionRequest 第三参语义=onInputChange,
 *      渲染器挂载 effect 即按函数调用(u9n @267743 n({questions,answers}) /
 *      ToolRenderersWeb.tsx:663、ToolRenderersBasic.tsx:657 同)——传值
 *      (初值 null)时挂载即 TypeError,答完提交也拿不到编辑后的 inputs。
 *   ② Yes+建议:setMode 建议在 hasDiff 时不得立即切模式(原体 @287662
 *      pi = tt() !== void 0 → if (ei && ei.type === "setMode" && !pi)),
 *      改为 resolve(allow) 后由 onResolved 回调切(原体 @287667-287679)。
 *   ③ 容器 focus 三条件 AND(原体 @287876-287880:u && document.activeElement
 *      !== Tn && !Re.currentTarget.contains(Re.relatedTarget))——activeElement
 *      已是焦点目标时不得再经 _se 把焦点抢到选项行。
 *   ④ L0 @190692:INPUT/TEXTAREA 标签名 → true;其余 e.isContentEditable === !0
 *      ——contentEditable 活动元素聚焦时,500ms 延迟聚焦让位不抢焦点。
 *   ⑤1e ui.primary(qlaBag @267231-267251 恰 19 类、无 primary 导出=undefined):
 *      原版按钮类名字面渲染 "undefined" token(@287947 ${ui.button} ${ui.primary}),
 *      1:1 保留,不做 ?? "" 归一。
 *   ⑤1f lNt 原版无 useSignals() 调用(287535-288005 全程无 Dt())——还原版多出的
 *      订阅删除。
 *
 * 契约:参照 recovered-IPt.test 的组件挂载范式(createRoot+act 直挂组件 +
 * jsdom 全局垫片 + ResizeObserver/scrollIntoView 桩)。PermissionCard 不发出站
 * 信封(accept/reject/onPermissionModeChange 均为回调),无需 MessageEvent 回注。
 * 另挂 TestBoundary:React 18 将 passive effect 错误路由到错误边界,无边界时
 * ① 的挂载 TypeError 异步逃逸成 uncaught 并终止整个 node --test——由边界捕获
 * 记录、以断言变红。jsdom 无 ResizeObserver($Ee @267266 用)、isContentEditable
 * 恒 undefined,分别以最小桩/实例属性钉 true 补齐真实浏览器语义;DOM 构造器
 * 无条件取 jsdom 版(Node 26 全局 Event 与 jsdom 不同 realm,混用 dispatchEvent
 * 会抛 "not of type 'Event'")。
 *
 * 单文件跑法(restored/ 仓库根):
 *   npx esbuild --bundle webview-src/test/audit2-permission.test.ts \
 *     --platform=node --format=cjs --jsx=automatic --external:jsdom \
 *     --outfile=audit2-permission.test.cjs
 *   node --test audit2-permission.test.cjs   # 复验后删除临时 bundle
 */

import "./setup";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { act, createElement, Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import {
  PermissionCard,
  type PermissionCardProps,
  type PermissionRequest,
  type PermissionSuggestion,
} from "../components/PermissionCard";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* 环境垫片(同 recovered-IPt 约定,不动 setup.ts):组件函数体内引用裸
 * HTMLElement/Node/HTMLInputElement 等(与原 bundle 一致),事件构造器从
 * jsdom window 取。 */
const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = testGlobals.window as unknown as Record<string, unknown>;
for (const key of [
  "HTMLElement", "Element", "Node", "MouseEvent", "KeyboardEvent", "FocusEvent",
  "UIEvent", "Event", "HTMLTextAreaElement", "HTMLInputElement", "HTMLButtonElement",
  "InputEvent",
]) {
  // 无条件取 jsdom 版本:Node 26 自带全局 Event(与 jsdom 不同 realm),
  // 混用会让 element.dispatchEvent(new Event(...)) 抛 "not of type 'Event'"。
  if (domWindow[key] !== undefined) testGlobals[key] = domWindow[key];
}

/* jsdom 无 ResizeObserver($Ee @267266 溢出检测用)——最小桩(同 dropHint.test 约定) */
if (testGlobals["ResizeObserver"] === undefined) {
  testGlobals["ResizeObserver"] = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

/* jsdom 未实现 scrollIntoView */
(Element.prototype as unknown as Record<string, unknown>).scrollIntoView =
  function (this: Element) {};

/* ── 挂载/事件工具 ── */

type Mounted = { container: HTMLDivElement; unmount: () => void };
const mounted: Mounted[] = [];

afterEach(() => {
  for (const m of mounted.splice(0)) m.unmount();
});

/** 测试边界:React 18 把 passive effect 错误路由到最近错误边界;无边界时错误
 *  异步逃逸成 uncaught 并终止整个 node --test。此边界只捕获记录,让① 的挂载
 *  TypeError 以断言形式变红(树不卸载,后续用例不受污染)。 */
class TestBoundary extends Component<{ children: ReactNode }, { err: unknown }> {
  caught: unknown[] = [];
  state = { err: null as unknown };
  componentDidCatch(error: unknown): void {
    this.caught.push(error);
    this.setState({ err: error });
  }
  render(): ReactNode {
    return this.state.err ? null : this.props.children;
  }
}

type MountCard = { container: HTMLDivElement; boundaryErrors: unknown[]; unmount: () => void };

/** act 挂载(PermissionCard 外包 TestBoundary);返回边界捕获的错误 */
function mountCard(props: PermissionCardProps): MountCard {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const holder: { boundary: TestBoundary | null } = { boundary: null };
  act(() => {
    root.render(
      createElement(TestBoundary, {
        ref: (inst: TestBoundary | null) => {
          holder.boundary = inst;
        },
        children: createElement(PermissionCard, props),
      }),
    );
  });
  const m: Mounted = {
    container,
    unmount() {
      try {
        act(() => {
          root.unmount();
        });
      } catch {
        /* 边界兜底,正常不应发生 */
      }
      container.remove();
    },
  };
  mounted.push(m);
  return { container, boundaryErrors: holder.boundary?.caught ?? [], unmount: m.unmount };
}

/** 真实定时器等待(500ms 延迟聚焦/settling),act 包裹冲刷状态更新 */
async function settle(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
  act(() => {}); // 同步冲刷挂起的状态更新(避免 async act 嵌套互锁)
}

function findButton(container: HTMLElement, labelSubstr: string): HTMLButtonElement {
  const buttons = Array.from(container.querySelectorAll("button"));
  const hit = buttons.find((b) => (b.textContent ?? "").includes(labelSubstr));
  assert.ok(
    hit,
    `找不到含 "${labelSubstr}" 的按钮(实际:${buttons.map((b) => b.textContent).join(" | ")})`,
  );
  return hit;
}

function click(target: Element): void {
  act(() => {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

/* ── 请求/上下文桩 ── */

interface RequestStub extends PermissionRequest {
  acceptCalls: unknown[];
  rejectCalls: Array<{ message: string; withoutReason: boolean }>;
  resolvedCbs: Array<(result: { behavior: string }) => void>;
}

function makeRequest(overrides?: Partial<PermissionRequest>): RequestStub {
  const req: RequestStub = {
    id: "req-1",
    channelId: "ch-1",
    toolName: "Read",
    inputs: {},
    suggestions: [],
    acceptCalls: [],
    rejectCalls: [],
    resolvedCbs: [],
    accept: (inputs?: unknown) => {
      req.acceptCalls.push(inputs);
    },
    reject: (message: string, withoutReason: boolean) => {
      req.rejectCalls.push({ message, withoutReason });
    },
    onResolved: (cb: (result: { behavior: string }) => void) => {
      req.resolvedCbs.push(cb);
    },
    ...overrides,
  };
  return req;
}

function makeContext(overrides?: Record<string, unknown>): PermissionCardProps["context"] {
  return {
    getPlanComments: () => [],
    removePlanComment: () => {},
    acceptDiff: undefined,
    safeFocus: (el: HTMLElement | null) => el?.focus(),
    ...overrides,
  } as unknown as PermissionCardProps["context"];
}

function makeProps(request: RequestStub, overrides?: Partial<PermissionCardProps>): PermissionCardProps {
  return {
    request,
    context: makeContext(),
    autoModeAvailable: false,
    onPermissionModeChange: async () => undefined,
    folded: false,
    onFoldedChange: () => {},
    onAnswered: () => {},
    onLogEvent: () => {},
    ...overrides,
  } as PermissionCardProps;
}

const ONE_QUESTION = [
  { question: "q1", options: [{ label: "A" }, { label: "B" }], multiSelect: false },
];

/* ── ① HAn 第三参 = setState(原体 @287927) ── */

test("①a AskUserQuestion:渲染器挂载即经 setter 回写,答完提交 accept 收到编辑后的 answers", async () => {
  const req = makeRequest({ toolName: "AskUserQuestion", inputs: { questions: ONE_QUESTION, answers: {} } });
  const { container, boundaryErrors } = mountCard(makeProps(req));
  // 传值(初值 null)时:u9n 挂载 effect 调 onInputChange({…}) → TypeError
  // ("onInputChange is not a function"),由 TestBoundary 捕获记录;
  // 传 setter 时:挂载即回写 {questions, answers:{}},零错误。
  assert.deepEqual(
    boundaryErrors,
    [],
    `挂载期不得抛错(第三参被当值传,渲染器 mount effect 调 onInputChange 报 TypeError): ${String(boundaryErrors[0])}`,
  );
  await settle(620); // 500ms 延迟聚焦后 resolving=false,Yes 才可点
  const row = container.querySelector('[role="radio"]');
  assert.ok(row, "缺 AskUserQuestion 选项行(挂载失败被 React 卸载也会在此红)");
  click(row);
  await settle(30);
  const submit = findButton(container, "Submit answers");
  click(submit);
  assert.deepEqual(
    req.acceptCalls,
    [{ questions: ONE_QUESTION, answers: { q1: "A" } }],
    "accept 应收到渲染器经 onInputChange(setter)回写后的 answers",
  );
});

test("①b Bash:contentEditable 输入经 setter 回写,Yes 提交编辑后的 command", async () => {
  const req = makeRequest({ toolName: "Bash", inputs: { command: "ls" } });
  const { container } = mountCard(makeProps(req));
  await settle(620);
  const box = container.querySelector('[class*="permissionRequestContent"] [role="textbox"]');
  assert.ok(box, "缺 Bash contentEditable 权限输入");
  act(() => {
    (box as HTMLElement).textContent = "ls -la";
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const yes = findButton(container, "Yes");
  click(yes);
  assert.deepEqual(
    req.acceptCalls,
    [{ command: "ls -la" }],
    "accept 应收到 sync() 经 setter 回写的 { …input, command } —— 第三参为值时恒为原 inputs",
  );
});

/* ── ② setMode 建议:hasDiff 门控(原体 @287662) ── */

test("② Edit+setMode 建议:有 diff 时点击不立即切模式,resolve(allow) 后切", async () => {
  const modeCalls: Array<[string, boolean]> = [];
  const acceptDiffCalls: Array<[string, string, string | undefined]> = [];
  const req = makeRequest({
    toolName: "Edit",
    inputs: { file_path: "a.ts" },
    suggestions: [{ type: "setMode", mode: "acceptEdits", destination: "session" }] as PermissionSuggestion[],
    diffToken: "tok-1",
  });
  const { container } = mountCard(
    makeProps(req, {
      context: makeContext({
        acceptDiff: async (channelId: string, path: string, token?: string) => {
          acceptDiffCalls.push([channelId, path, token]);
          return true;
        },
      }),
      onPermissionModeChange: async (mode: string, persist: boolean) => {
        modeCalls.push([mode, persist]);
        return "accepted";
      },
    } as Partial<PermissionCardProps>),
  );
  await settle(620);
  const yesSuggestion = findButton(container, "allow all edits"); // UAn setMode acceptEdits 文案
  click(yesSuggestion);
  assert.deepEqual(
    modeCalls,
    [],
    "原体 @287662 pi = tt() !== void 0 → !pi 门控:有 diff 时不得立即 i(mode,!1)",
  );
  await settle(30);
  assert.deepEqual(acceptDiffCalls, [["ch-1", "a.ts", "tok-1"]], "应走 acceptDiff(channelId, path, diffToken)");
  assert.deepEqual(req.acceptCalls, [], "diff 已接受(true)→ 不回退直接 accept");
  for (const cb of req.resolvedCbs.splice(0)) cb({ behavior: "allow" });
  await settle(10);
  assert.deepEqual(modeCalls, [["acceptEdits", false]], "resolve(allow) 后经 onResolved 回调切模式");
});

/* ── ③ 容器 focus 三条件 AND(原体 @287876-287880) ── */

test("③ AskUserQuestion 容器 focus:activeElement 已是焦点目标时不再抢焦点到选项行", async () => {
  const req = makeRequest({ toolName: "AskUserQuestion", inputs: { questions: ONE_QUESTION, answers: {} } });
  const { container } = mountCard(makeProps(req));
  await settle(620);
  // 未答时 Submit answers 处于 disabled(focus() 落不上)——先答一题使其可聚焦,
  // 再在容器上派发 focusin(relatedTarget 在容器外),走 handleContainerFocus
  // 第二分支:blur + safeFocus(焦点目标),再看三条件是否再经 _se 抢焦点。
  const row = container.querySelector('[role="radio"]');
  assert.ok(row, "缺 AskUserQuestion 选项行");
  click(row);
  await settle(30);
  const yes = findButton(container, "Submit answers");
  // 原版语义:用户 Tab 到卡片容器(permissionRequestContainer,tabIndex=0)时
  // 原生 focus 落在它自己 → target === currentTarget。React 18 事件委托要求
  // target 是带 fiber 的后代,故派发点取卡片容器元素(createRoot 容器无 fiber,
  // 在其上派发会被 React 忽略)。
  const card = container.firstElementChild as HTMLElement;
  assert.ok(card, "缺卡片容器元素");
  // 一次派发即见分晓:handleContainerFocus 内部先 safeFocus(焦点目标),
  // 随后三条件判定——误写为 `(A&&B&&C) || D` 时,relatedTarget 在容器外
  // 即触发 _se 把焦点抢到首个选项行;原体三条件 AND 则停在焦点目标上。
  act(() => {
    card.dispatchEvent(new FocusEvent("focusin", { relatedTarget: document.body, bubbles: true }));
  });
  assert.ok(
    Object.is(document.activeElement, yes),
    "三条件 AND(原体 @287876-287880):activeElement===Tn 时不得经 _se 抢焦点",
  );
});

/* ── ④ L0 isContentEditable 分支(原体 @190692) ── */

test("④ 500ms 延迟聚焦让位 contentEditable 活动元素", async () => {
  const req = makeRequest({ toolName: "Bash", inputs: { command: "ls" } });
  const { container } = mountCard(makeProps(req));
  const ce = document.createElement("div");
  ce.tabIndex = 0;
  document.body.appendChild(ce);
  // jsdom 未实现 isContentEditable(恒 undefined)——按真实浏览器语义钉 true
  Object.defineProperty(ce, "isContentEditable", { value: true, configurable: true });
  ce.focus();
  assert.ok(Object.is(document.activeElement, ce), "焦点先落在 contentEditable 元素");
  try {
    await settle(620);
    assert.ok(
      Object.is(document.activeElement, ce),
      "L0(原体 @190692)应识别 contentEditable,延迟聚焦不得抢走焦点",
    );
  } finally {
    ce.remove();
  }
});

/* ── ⑤1e ui.primary 渲染 "undefined" token(原体 @287947) ── */

test("⑤1e Yes 按钮类名 1:1:qlaBag 无 primary 导出 → 原版渲染 undefined token", async () => {
  const req = makeRequest({ toolName: "Bash", inputs: { command: "ls" } });
  const { container } = mountCard(makeProps(req));
  const yes = findButton(container, "Yes");
  assert.ok(
    yes.className === "button_qlaBag undefined",
    `原体 @287947 className=\`\${ui.button} \${ui.primary}\`(ui.primary=undefined)——不归一为空串;实际:${JSON.stringify(yes.className)}`,
  );
});

/* ── ⑤1f lNt 无 useSignals 调用(原体 @287535-288005 无 Dt()) ── */

test("⑤1f lNt 不订阅 signals:挂载零 useSignals 调用", async () => {
  const calls: number[] = [];
  const prev = testGlobals["useSignals"];
  testGlobals["useSignals"] = () => {
    calls.push(1);
  };
  try {
    const req = makeRequest({ toolName: "Read", inputs: { file_path: "x.txt" } });
    mountCard(makeProps(req));
    await settle(10);
    assert.deepEqual(
      calls,
      [],
      "原版 lNt(287535-288005)无 Dt()/useSignals 调用——还原版不应多挂订阅",
    );
  } finally {
    if (prev === undefined) delete testGlobals["useSignals"];
    else testGlobals["useSignals"] = prev;
  }
});
