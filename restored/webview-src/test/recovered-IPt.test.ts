/**
 * recovered-IPt.test —— 语义钉死:IPt Output Styles 选择弹层
 * (原 IPt @ restored/webview/index.pretty.js 295042-295278;
 *  同簇 uRe/hRe/VMn/$Mn/Lt/Ay/KWt/J5/CPt/SPt/kPt/pRe/EPt @295018-295040,
 *  对勾图标 Rb=hwn=Vt(uwn) @255173-255199;样式 ru=GCcFcA @286961、
 *  Hu=G8AMvA @286937,均与 styles.ts 的 stylesGCcFcA/commandMenu 逐字一致)。
 *
 * 期望值逐字对齐原版(全部机器提取自 pretty.js 原文):
 *   1. isOpen=false → 返回 null;
 *   2. loading 态(availableStyles=undefined):listbox id=output-style-list、
 *      aria-label="Select an output style"、无 aria-labelledby/aria-owns
 *      (原 f = n!==void0 && !!s 在 loading 下为假 → build 行与 aria-owns 均不渲染)、
 *      空态选项 id=output-style-list-loading 文案 "Loading output styles…"
 *      aria-disabled=true;Enter(!shift) 仅 preventDefault;
 *   3. 空列表态(availableStyles=[]):id=output-style-list-empty、
 *      文案 "No output styles available";
 *   4. 有样式:sectionHeader id=output-style-list-label
 *      "Select an output style";选项 id=output-style-list-option-<i>;
 *      aria-selected=(currentStyle===style);checkIcon 对勾只在当前样式行;
 *      onActiveOptionChange 收 DOM id(挂载先 undefined 再 option id,
 *      卸载清 undefined);build 行只在 availableStyles 与 onBuildCustomStyle
 *      皆在时渲染(id=output-style-list-build,aria-selected=false,
 *      listbox aria-owns=build id,navRow/navChevron 类,› 箭头);
 *   5. 键盘(原版分支顺序:Escape 先于 IME 守卫,IME 守卫先于目标守卫):
 *      Escape→preventDefault+onClose;isComposing/keyCode 229 只拦截
 *      Escape 之后的键;目标在弹层外(非 body、非 contentEditable)忽略;
 *      loading 态 Enter 仅吞默认;ArrowDown 无激活→0、末尾回卷到 0;
 *      ArrowUp 无激活→最后一项、0 回卷到末项;Enter 按激活项(build 行→
 *      onBuildCustomStyle+onClose,样式→onStyleSelected+onClose,无激活→不动作);
 *   6. focusout:relatedTarget 离开弹层→onClose;在弹层内或 contentEditable
 *      →不关;
 *   7. 每次渲染:激活样式行(缺位时 build 行)scrollIntoView
 *      {behavior:"instant", block:"nearest"};
 *   8. $Mn 消毒:\t→\u{9}、NBSP→\u{a0}、U+200D→\u{200d}(Cf 类小写十六进制)、
 *      双向控制符 U+200E 走 Lt → \u200E(大写四位);首尾/连续空格→\u{20} 逐个;
 *   9. hRe 相等:null 对 null 真、null 对样式假、build 对 build 真、
 *      build 对样式假、同名样式真、异名样式假。
 *
 * 运行方式与 scripts/run-tests.mjs 第 3 步同法(esbuild jsx automatic 打包后
 * node --test);本文件为单文件范围运行,非全量门禁。
 */

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import {
  BUILD_CUSTOM_STYLE_LABEL,
  BUILD_OPTION,
  BUILD_OPTION_ID,
  EMPTY_OPTION_ID,
  IPt,
  LOADING_OPTION_ID,
  SECTION_LABEL_ID,
  STYLE_LIST_ID,
  type IPtProps,
  isSameOption,
  optionIdAt,
  sanitizeStyleDisplayName,
  type StylePopupOption,
} from "../components/recovered/IPt";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* 环境垫片(同 recovered-SessionsDialog/TeleportBranchDialog 约定,不动 setup.ts):
 * setup.ts 只注入 window/document/navigator;组件函数体内引用裸
 * HTMLElement/Node(与原 bundle 一致),事件构造器从 jsdom window 取。 */
const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = testGlobals.window as unknown as Record<string, unknown>;
for (const key of ["HTMLElement", "Element", "Node", "MouseEvent", "KeyboardEvent", "FocusEvent", "UIEvent", "Event"]) {
  if (!testGlobals[key] && domWindow[key] !== undefined) testGlobals[key] = domWindow[key];
}

/* ── scrollIntoView 打桩(jsdom 未实现;记录调用与目标元素) ── */
type ScrollRecord = { options: ScrollIntoViewOptions | undefined; element: Element };
const scrollCalls: ScrollRecord[] = [];
(Element.prototype as unknown as Record<string, unknown>).scrollIntoView = function (
  this: Element,
  options?: ScrollIntoViewOptions,
) {
  scrollCalls.push({ options, element: this });
};

/* ── 挂载/事件工具 ── */

type Mount = {
  container: HTMLDivElement;
  rerender: (props: IPtProps) => void;
  unmount: () => void;
};

/** 已挂载实例登记(用例中途断言失败也不泄漏 document 级监听) */
const mounted: Mount[] = [];

afterEach(() => {
  for (const m of mounted.splice(0)) m.unmount();
});

function mount(props: IPtProps): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(IPt, props));
  });
  const m: Mount = {
    container,
    rerender(next: IPtProps) {
      act(() => {
        root.render(createElement(IPt, next));
      });
    },
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
  mounted.push(m);
  return m;
}

const makeProps = (overrides?: Partial<IPtProps>): IPtProps => ({
  isOpen: true,
  onClose: () => {},
  availableStyles: ["Main", "Secondary"],
  currentStyle: "Main",
  onStyleSelected: () => {},
  onActiveOptionChange: undefined,
  onBuildCustomStyle: undefined,
  ...overrides,
});

/**
 * 在 target 上派发 keydown,返回是否被 preventDefault。
 * DOM 语义:dispatchEvent 返回 false ⟺ canceledFlag 置位(已阻止);
 * 取反后 true ⟺ 已阻止、false ⟺ 未阻止。
 * 键名经 KeyboardEventInit.key 传入;keyCode/isComposing 在 jsdom 不支持
 * 构造透传时以实例属性钉上(组件读取的同名字段)。
 */
function keydown(
  target: Element,
  key: string,
  extra?: KeyboardEventInit & { keyCode?: number },
): boolean {
  const { keyCode, isComposing, ...init } = extra ?? {};
  const evt = new window.KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
    ...(isComposing !== undefined ? { isComposing } : {}),
  });
  if (keyCode !== undefined) Object.defineProperty(evt, "keyCode", { value: keyCode });
  if (isComposing !== undefined && evt.isComposing !== isComposing)
    Object.defineProperty(evt, "isComposing", { value: isComposing });
  return !target.dispatchEvent(evt);
}

/** act 包裹下的 keydown(组件 handler 经 document 原生监听触发,setState 需 act 冲刷) */
function keydownAct(target: Element, key: string, extra?: KeyboardEventInit & { keyCode?: number }): boolean {
  let prevented = false;
  act(() => {
    prevented = keydown(target, key, extra);
  });
  return prevented;
}

function queryOption(container: HTMLDivElement, id: string): Element {
  const el = container.querySelector(`[id="${id}"]`);
  assert.ok(el, `缺少 #${id}`);
  return el;
}

/* ── 1. 关态 ── */

test("isOpen=false → 返回 null(SSR 空串,原 @295276 前置返回)", () => {
  const html = renderToStaticMarkup(createElement(IPt, makeProps({ isOpen: false })));
  assert.equal(html, "");
});

/* ── 2. loading 态 ── */

test("loading 态逐字快照:listbox aria-label + Loading output styles…(原 @295306-295317)", () => {
  const html = renderToStaticMarkup(
    createElement(IPt, makeProps({ availableStyles: undefined, onBuildCustomStyle: () => {} })),
  );
  // loading 下原 f=假 → 无 build 行、listbox 无 aria-owns
  assert.equal(
    html,
    `<div class="menuPopup_GCcFcA">` +
      `<div class="styleList_GCcFcA" role="listbox" id="output-style-list" aria-label="Select an output style">` +
      `<div class="emptyState_GCcFcA" role="option" id="output-style-list-loading" aria-disabled="true" aria-selected="false">Loading output styles…</div>` +
      `</div>` +
      `</div>`,
  );
});

test("loading 态 onActiveOptionChange=loading id;Enter 仅吞默认;ArrowDown 不动", () => {
  const activeIds: Array<string | undefined> = [];
  const m = mount(
    makeProps({
      availableStyles: undefined,
      onActiveOptionChange: (id) => activeIds.push(id),
    }),
  );
  assert.deepEqual(activeIds, [LOADING_OPTION_ID], "挂载后激活项即 loading id");
  const body = document.body;
  assert.equal(keydown(body, "Enter"), true, "Enter 应 preventDefault");
  assert.equal(keydown(body, "ArrowDown"), false, "ArrowDown 无选项,不吞事件");
  m.unmount();
});

/* ── 3. 空列表态 ── */

test("空列表态快照:No output styles available + aria-label(原 @295318-295329)", () => {
  const html = renderToStaticMarkup(createElement(IPt, makeProps({ availableStyles: [] })));
  assert.equal(
    html,
    `<div class="menuPopup_GCcFcA">` +
      `<div class="styleList_GCcFcA" role="listbox" id="output-style-list" aria-label="Select an output style">` +
      `<div class="emptyState_GCcFcA" role="option" id="output-style-list-empty" aria-disabled="true" aria-selected="false">No output styles available</div>` +
      `</div>` +
      `</div>`,
  );
  const activeIds: Array<string | undefined> = [];
  const m = mount(makeProps({ availableStyles: [], onActiveOptionChange: (id) => activeIds.push(id) }));
  assert.deepEqual(activeIds, [EMPTY_OPTION_ID]);
  m.unmount();
});

/* ── 4. 正常列表 SSR 逐字快照 ── */

test("正常列表逐字快照:header/option/aria-selected/checkIcon/build 行(原 @295332-295438)", () => {
  const html = renderToStaticMarkup(
    createElement(IPt, makeProps({ onBuildCustomStyle: () => {} })),
  );
  assert.equal(
    html,
    `<div class="menuPopup_GCcFcA">` +
      `<div class="styleList_GCcFcA" role="listbox" id="output-style-list" aria-labelledby="output-style-list-label" aria-owns="output-style-list-build">` +
      `<div class="sectionHeader_GCcFcA" id="output-style-list-label" role="presentation">Select an output style</div>` +
      `<div id="output-style-list-option-0" role="option" aria-selected="true" class="styleItem_GCcFcA ">` +
      `<span class="styleLabel_GCcFcA">Main</span>` +
      `<div class="checkIcon_GCcFcA"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" aria-hidden="true" data-slot="icon"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5"></path></svg></div>` +
      `</div>` +
      `<div id="output-style-list-option-1" role="option" aria-selected="false" class="styleItem_GCcFcA ">` +
      `<span class="styleLabel_GCcFcA">Secondary</span>` +
      `<div class="checkIcon_GCcFcA"></div>` +
      `</div>` +
      `</div>` +
      `<div class="buildRowSection_GCcFcA"><button type="button" id="output-style-list-build" role="option" aria-selected="false" class="styleItem_GCcFcA navRow_G8AMvA ">` +
      `<span class="styleLabel_GCcFcA">Build a custom style</span>` +
      `<span class="navChevron_G8AMvA" aria-hidden="true">›</span></button></div>` +
      `</div>`,
  );
});

test("无 onBuildCustomStyle → 无 build 行、listbox 无 aria-owns(原 @295439 条件)", () => {
  const html = renderToStaticMarkup(createElement(IPt, makeProps()));
  assert.equal(html.includes(BUILD_OPTION_ID), false);
  assert.equal(html.includes("aria-owns"), false);
  assert.equal(html.includes("aria-labelledby"), true);
});

/* ── 5. onActiveOptionChange 生命周期 ── */

test("挂载先报 undefined(currentStyle 未同步)再报 option id;卸载清 undefined", () => {
  const activeIds: Array<string | undefined> = [];
  const m = mount(makeProps({ onActiveOptionChange: (id) => activeIds.push(id) }));
  assert.deepEqual(activeIds, [undefined, optionIdAt(0)], "首帧 g=undefined,同步 currentStyle 后=option-0");
  m.unmount();
  assert.equal(activeIds[activeIds.length - 1], undefined, "卸载清理应回 undefined");
});

test("currentStyle 不在列表 → 挂载后激活项保持 undefined(原 h=-1 → g=undefined)", () => {
  const activeIds: Array<string | undefined> = [];
  const m = mount(makeProps({ currentStyle: undefined, onActiveOptionChange: (id) => activeIds.push(id) }));
  assert.deepEqual(activeIds, [undefined]);
  m.unmount();
});

/* ── 6. 指针悬停 → 激活项迁移 ── */

test("mousemove 迁移 activeStyleItem 类与激活 id;checkIcon 仍只跟 currentStyle", () => {
  const activeIds: Array<string | undefined> = [];
  const m = mount(makeProps({ onActiveOptionChange: (id) => activeIds.push(id) }));
  const opt0 = queryOption(m.container, optionIdAt(0));
  const opt1 = queryOption(m.container, optionIdAt(1));
  assert.equal((opt0 as HTMLElement).className, `styleItem_GCcFcA activeStyleItem_GCcFcA`, "同步 currentStyle=Main 后 option-0 激活");
  act(() => {
    opt1.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }));
  });
  assert.equal((opt0 as HTMLElement).className, "styleItem_GCcFcA ");
  assert.equal((opt1 as HTMLElement).className, "styleItem_GCcFcA activeStyleItem_GCcFcA");
  assert.equal(activeIds[activeIds.length - 1], optionIdAt(1));
  // aria-selected / checkIcon 只跟 currentStyle(Main),不随悬停迁移
  assert.equal(opt0.getAttribute("aria-selected"), "true");
  assert.equal(opt0.querySelector("svg") !== null, true, "对勾仍只在 Main 行");
  assert.equal(opt1.getAttribute("aria-selected"), "false");
  assert.equal(opt1.querySelector("svg"), null);
  m.unmount();
});

test("mousemove build 行 → 激活 id=build id,按钮加 activeStyleItem", () => {
  const activeIds: Array<string | undefined> = [];
  const m = mount(makeProps({ onActiveOptionChange: (id) => activeIds.push(id), onBuildCustomStyle: () => {} }));
  const build = queryOption(m.container, BUILD_OPTION_ID) as HTMLElement;
  act(() => {
    build.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }));
  });
  assert.equal(activeIds[activeIds.length - 1], BUILD_OPTION_ID);
  assert.equal(build.className, `styleItem_GCcFcA navRow_G8AMvA activeStyleItem_GCcFcA`);
  m.unmount();
});

test("重开(isOpen false→true)后激活项回写到 currentStyle(userNavigatedRef 重置)", () => {
  const m = mount(makeProps());
  const opt1 = queryOption(m.container, optionIdAt(1));
  act(() => {
    opt1.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }));
  });
  assert.equal((opt1 as HTMLElement).className, `styleItem_GCcFcA activeStyleItem_GCcFcA`);
  m.rerender(makeProps({ isOpen: false }));
  assert.equal(m.container.innerHTML, "", "关态渲染 null");
  m.rerender(makeProps({ isOpen: true }));
  const opt0 = queryOption(m.container, optionIdAt(0)) as HTMLElement;
  assert.equal(opt0.className, `styleItem_GCcFcA activeStyleItem_GCcFcA`, "重开后激活项回写 currentStyle");
  m.unmount();
});

/* ── 7. 键盘矩阵 ── */

test("ArrowDown 环:无激活→0→1→build→0(回卷,原 R+1|0)", () => {
  const activeIds: Array<string | undefined> = [];
  const m = mount(
    makeProps({ currentStyle: undefined, onActiveOptionChange: (id) => activeIds.push(id), onBuildCustomStyle: () => {} }),
  );
  const opt0 = queryOption(m.container, optionIdAt(0));
  const seq = [optionIdAt(0), optionIdAt(1), BUILD_OPTION_ID, optionIdAt(0)];
  for (const expected of seq) {
    const prevented = keydownAct(opt0, "ArrowDown");
    assert.equal(prevented, true, "ArrowDown 应 preventDefault");
    assert.equal(activeIds[activeIds.length - 1], expected);
  }
  m.unmount();
});

test("ArrowUp 环:无激活→末项(build)→1→0→build(回卷,原 R-1|末项)", () => {
  const activeIds: Array<string | undefined> = [];
  const m = mount(
    makeProps({ currentStyle: undefined, onActiveOptionChange: (id) => activeIds.push(id), onBuildCustomStyle: () => {} }),
  );
  const opt0 = queryOption(m.container, optionIdAt(0));
  const seq = [BUILD_OPTION_ID, optionIdAt(1), optionIdAt(0), BUILD_OPTION_ID];
  for (const expected of seq) {
    const prevented = keydownAct(opt0, "ArrowUp");
    assert.equal(prevented, true, "ArrowUp 应 preventDefault");
    assert.equal(activeIds[activeIds.length - 1], expected);
  }
  m.unmount();
});

test("Enter 选中激活样式 → onStyleSelected + onClose(原 @295372-295376)", () => {
  const selected: string[] = [];
  let closed = 0;
  const m = mount(
    makeProps({ currentStyle: undefined, onStyleSelected: (s) => selected.push(s), onClose: () => (closed += 1) }),
  );
  const opt0 = queryOption(m.container, optionIdAt(0));
  keydownAct(opt0, "ArrowDown");
  keydownAct(opt0, "Enter");
  assert.deepEqual(selected, ["Main"]);
  assert.equal(closed, 1);
  m.unmount();
});

test("Enter 在 build 行 → onBuildCustomStyle + onClose,不触发 onStyleSelected(原 @295369-295371)", () => {
  const selected: string[] = [];
  let built = 0;
  let closed = 0;
  const m = mount(
    makeProps({
      currentStyle: undefined,
      onStyleSelected: (s) => selected.push(s),
      onBuildCustomStyle: () => (built += 1),
      onClose: () => (closed += 1),
    }),
  );
  const opt0 = queryOption(m.container, optionIdAt(0));
  keydownAct(opt0, "ArrowUp"); // 无激活 → 末项 = build 行
  keydownAct(opt0, "Enter");
  assert.equal(built, 1);
  assert.equal(closed, 1);
  assert.deepEqual(selected, []);
  m.unmount();
});

test("Enter 无激活样式 → 仅 preventDefault,无选择(原 find(D===null) 不命中)", () => {
  const selected: string[] = [];
  let closed = 0;
  const m = mount(
    makeProps({ currentStyle: undefined, onStyleSelected: (s) => selected.push(s), onClose: () => (closed += 1) }),
  );
  assert.equal(keydownAct(queryOption(m.container, optionIdAt(0)), "Enter"), true, "Enter 应 preventDefault");
  assert.deepEqual(selected, []);
  assert.equal(closed, 0);
  m.unmount();
});

test("Escape → preventDefault + onClose(原 @295071-295074)", () => {
  let closed = 0;
  const m = mount(makeProps({ onClose: () => (closed += 1) }));
  assert.equal(keydownAct(queryOption(m.container, optionIdAt(0)), "Escape"), true, "Escape 应 preventDefault");
  assert.equal(closed, 1);
  m.unmount();
});

test("IME 守卫:Enter 的 isComposing/keyCode 229 被忽略;Escape 分支先于 IME 守卫(原分支顺序)", () => {
  const selected: string[] = [];
  let closed = 0;
  const m = mount(
    makeProps({ currentStyle: undefined, onStyleSelected: (s) => selected.push(s), onClose: () => (closed += 1) }),
  );
  const opt0 = queryOption(m.container, optionIdAt(0));
  assert.equal(keydownAct(opt0, "Enter", { isComposing: true }), false, "isComposing Enter 不吞事件");
  assert.equal(keydownAct(opt0, "Enter", { keyCode: 229 }), false, "keyCode 229 Enter 不吞事件");
  assert.deepEqual(selected, []);
  assert.equal(closed, 0);
  assert.equal(keydownAct(opt0, "Escape", { isComposing: true }), true, "Escape 分支在 IME 守卫之前,仍吞默认并关闭");
  assert.equal(closed, 1);
  m.unmount();
});

test("目标守卫:弹层外普通元素忽略;body 直通;Escape 分支先于目标守卫(原 @295071-295084)", () => {
  const selected: string[] = [];
  let closed = 0;
  const m = mount(
    makeProps({ currentStyle: undefined, onStyleSelected: (s) => selected.push(s), onClose: () => (closed += 1) }),
  );
  const outside = document.createElement("div");
  document.body.appendChild(outside);
  assert.equal(keydown(outside, "Enter"), false, "弹层外普通目标被忽略(事件未吞)");
  assert.deepEqual(selected, []);
  assert.equal(closed, 0);
  // 原版分支顺序:Escape 分支在目标守卫之前 → 弹层外的 Escape 同样吞默认并关闭
  assert.equal(keydown(outside, "Escape"), true, "Escape 分支先于目标守卫,弹层外仍吞并关闭");
  assert.equal(closed, 1);
  // document.body 显式放行(原 I !== document.body 条件)
  assert.equal(keydown(document.body, "Enter"), true, "body 目标直通(吞默认,无激活样式不选择)");
  assert.deepEqual(selected, []);
  assert.equal(closed, 1);
  // contentEditable 直通分支:jsdom 未实现 isContentEditable(恒 undefined),
  // 该分支在本环境不可表达,不钉(代码路径见 recovered/IPt.tsx 的 editable 判定)。
  outside.remove();
  m.unmount();
});

/* ── 8. focusout 关闭门 ── */

test("focusout:relatedTarget 离开弹层 → onClose;弹层内不关(原 @295390-295403)", () => {
  let closed = 0;
  const m = mount(makeProps({ onClose: () => (closed += 1) }));
  const opt0 = queryOption(m.container, optionIdAt(0));
  const outside = document.createElement("div");
  document.body.appendChild(outside);
  act(() => {
    opt0.dispatchEvent(new window.FocusEvent("focusout", { relatedTarget: outside, bubbles: true }));
  });
  assert.equal(closed, 1, "焦点离开弹层应关闭");
  // 弹层自身不因 onClose 自关(isOpen 由外部持有),后续派发仍可达监听
  const opt1 = queryOption(m.container, optionIdAt(1));
  act(() => {
    opt0.dispatchEvent(new window.FocusEvent("focusout", { relatedTarget: opt1, bubbles: true }));
  });
  assert.equal(closed, 1, "relatedTarget 在弹层内不关");
  // contentEditable relatedTarget 分支:jsdom 未实现 isContentEditable(恒 undefined),
  // 该分支在本环境不可表达,不钉(代码路径见 recovered/IPt.tsx 的 editable 判定)。
  m.unmount();
  outside.remove();
});

/* ── 9. scrollIntoView(每次渲染,无依赖数组) ── */

test("激活项变化后 scrollIntoView({behavior:'instant', block:'nearest'})(原 @295404-295408)", () => {
  scrollCalls.length = 0;
  const m = mount(makeProps({ currentStyle: undefined, onBuildCustomStyle: () => {} }));
  assert.equal(scrollCalls.length, 0, "无激活项时不滚动");
  const opt1 = queryOption(m.container, optionIdAt(1));
  keydownAct(opt1, "ArrowDown");
  assert.equal(scrollCalls.length, 1);
  assert.deepEqual(scrollCalls[0].options, { behavior: "instant", block: "nearest" });
  assert.equal(scrollCalls[0].element, queryOption(m.container, optionIdAt(0)), "滚动目标=激活样式行");
  const build = queryOption(m.container, BUILD_OPTION_ID);
  act(() => {
    build.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }));
  });
  assert.equal(scrollCalls.length, 2);
  assert.equal(scrollCalls[1].element, build, "build 行激活时兜底滚动到 build 行");
  m.unmount();
});

/* ── 10. $Mn 消毒(原 $Mn @295027,依赖 Lt/KWt @178733-178738) ── */

test("sanitizeStyleDisplayName:控制符/格式符 → \\u{hex} 小写;双向符走 Lt → \\uXXXX 大写四位", () => {
  assert.equal(sanitizeStyleDisplayName("Main"), "Main", "普通名原样");
  assert.equal(sanitizeStyleDisplayName("\tx"), "\\u{9}x", "\\t=\\p{Cc} → \\u{9}");
  assert.equal(sanitizeStyleDisplayName("a\u00a0b"), "a\\u{a0}b", "NBSP → \\u{a0}");
  assert.equal(sanitizeStyleDisplayName("a\u200db"), "a\\u{200d}b", "ZWJ(Cf) → \\u{200d}");
  assert.equal(sanitizeStyleDisplayName("a\u200eb"), "a\\u200Eb", "U+200E 先走 Lt → \\u200E(大写)");
  assert.equal(sanitizeStyleDisplayName("a\u202eb"), "a\\u202Eb", "U+202E(RLO) → \\u202E");
});

test("sanitizeStyleDisplayName:首尾/连续空格逐个转 \\u{20}(原 /^ +| +$| {2,}/g)", () => {
  assert.equal(sanitizeStyleDisplayName(" a  b "), "\\u{20}a\\u{20}\\u{20}b\\u{20}");
  assert.equal(sanitizeStyleDisplayName("a b"), "a b", "单词间单个空格原样");
});

/* ── 11. hRe / 常量(原 @295018-295040) ── */

test("isSameOption(原 hRe):null/build/style 六种矩阵", () => {
  const styleA: StylePopupOption = { kind: "style", name: "A" };
  const styleB: StylePopupOption = { kind: "style", name: "B" };
  assert.equal(isSameOption(null, null), true);
  assert.equal(isSameOption(null, styleA), false);
  assert.equal(isSameOption(styleA, null), false);
  assert.equal(isSameOption(BUILD_OPTION, BUILD_OPTION), true);
  assert.equal(isSameOption(BUILD_OPTION, styleA), false);
  assert.equal(isSameOption(styleA, BUILD_OPTION), false);
  assert.equal(isSameOption(styleA, { kind: "style", name: "A" }), true);
  assert.equal(isSameOption(styleA, styleB), false);
});

test("id 常量与 optionIdAt(原 J5/CPt/SPt/kPt/pRe/EPt)", () => {
  assert.equal(STYLE_LIST_ID, "output-style-list");
  assert.equal(SECTION_LABEL_ID, "output-style-list-label");
  assert.equal(LOADING_OPTION_ID, "output-style-list-loading");
  assert.equal(EMPTY_OPTION_ID, "output-style-list-empty");
  assert.equal(BUILD_OPTION_ID, "output-style-list-build");
  assert.equal(optionIdAt(0), "output-style-list-option-0");
  assert.equal(optionIdAt(7), "output-style-list-option-7");
  assert.deepEqual(BUILD_OPTION, { kind: "build" });
  assert.equal(BUILD_CUSTOM_STYLE_LABEL, "Build a custom style");
});
