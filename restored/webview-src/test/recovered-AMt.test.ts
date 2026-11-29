/**
 * recovered-AMt.test —— 语义钉死:AMt 命令菜单弹层
 * (原 AMt @ restored/webview/index.pretty.js 292092-292383,var 链内与 nU 同段)。
 *
 * 期望值全部机器提取自原版(与 recovered-wPt.test 同法):
 *   - El 类名表取自原 292015-292033,与 ../../styles 的 keybindingDialog 对拍,
 *     并断言渲染产物携带这些类名
 *   - rle(292034)/J7(292035)/TMt(292039)字面量提取
 *   - ANn/LMt/NNn/IMt/PNn/Oae/RMt 用原函数源码 eval 后与本文件实现对拍
 *     (源码切片直接来自 bundle,零手抄)
 *   - ONn 的 Fuse 选项(292404-292413)提取钉死;排序拓扑行为级钉死
 *     (原版 ONn 依赖 bundle 内联 Fuse Y5,无法独立 eval)
 *   - 文案/aria/logEvent 名取自 AMt 函数体字面量
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 *   esbuild 打包(jsx automatic)后 node --test;单独运行时需先 import ./setup
 *   (jsdom 垫片 + gh stub)。
 * 渲染断言一律走 jsdom createRoot(client 路径):原版 AMt 的 Fg(S, C) 是
 * 两参 useSyncExternalStore(无 getServerSnapshot),renderToStaticMarkup 会
 * 触发 React 的 "Missing getServerSnapshot" 服务端分支 —— 原版本就是纯客户端
 * 组件,不为测试补第三参(那会发明原版没有的行为)。
 */

import "./setup";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import {
  AMt,
  ANn,
  CommandRow,
  IMt,
  J7,
  LMt,
  NNn,
  Oae,
  ONn,
  PNn,
  RMt,
  TMt,
  eTe,
  type AMtCommand,
  type AMtCommandRegistry,
  type AMtProps,
  type AMtSession,
} from "../components/recovered/AMt";
import { keybindingDialog as El } from "../styles";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// setup.ts 只把 window/document 提升为全局;原 bundle(与转写件)还直接引用
// 浏览器全局 Node/HTMLElement(AMt @292179 instanceof Node、@292243 instanceof
// HTMLElement)。jsdom 的 window 上都有 —— 全局提升(仅测试垫片;不改组件、
// 不改既有 setup.ts)。jsdom 会吞掉监听器内的 ReferenceError(裸 dispatch 不报错),
// 缺这些全局时捕获段路径会静默失效,故必须垫。
const testGlobals = globalThis as unknown as Record<string, unknown>;
const domWindow = window as unknown as Record<string, unknown>;
for (const cls of [
  "Node",
  "Element",
  "HTMLElement",
  "Event",
  "KeyboardEvent",
  "MouseEvent",
  "Document",
  "Window",
]) {
  if (testGlobals[cls] === undefined && domWindow[cls] !== undefined)
    testGlobals[cls] = domWindow[cls];
}

// jsdom 无 scrollIntoView(AMt 键盘导航滚动 @292218-292221 用到)
const divProto = Object.getPrototypeOf(document.createElement("div")) as Record<string, unknown>;
if (typeof divProto.scrollIntoView !== "function") {
  divProto.scrollIntoView = () => {};
}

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

/** 机器提取:El 类名表(原 292015-292033) */
function originalEl(): Record<string, string> {
  const block = prettyLines().slice(292014, 292033).join("\n");
  assert.match(block, /^var El = \{/, "锚点行 292015 必须是 var El = {");
  const map: Record<string, string> = {};
  for (const m of block.matchAll(/(\w+): "([^"]+)"/g)) map[m[1]] = m[2];
  assert.equal(Object.keys(map).length, 17, "El 必须恰有 17 个类名");
  return map;
}

/** 机器提取:rle(原 292034 单行) */
function originalRle(): Record<string, string> {
  const line = prettyLines()[292033];
  assert.match(line, /^var rle = \{ filterInput/, "锚点行 292034 必须是 var rle");
  const m = line.match(/filterInput: "([^"]+)"/);
  assert.ok(m, "rle.filterInput 未提取到");
  return { filterInput: m[1] };
}

/** 机器提取:J7(原 292035 单行) */
function originalJ7(): string {
  const line = prettyLines()[292034];
  const m = line.match(/^var J7 = "([^"]+)";$/);
  assert.ok(m, `锚点行 292035 必须是 var J7 = "…":${line}`);
  return m[1];
}

/** eval 原版函数源码(bundle 自身切片,零手抄) */
function evalOriginal(src: string, exportName: string): unknown {
  return new Function(`${src}\nreturn ${exportName};`)();
}

/** 机器提取:ANn(原 292040-292044) */
function originalANn(): (q: string) => string {
  const block = prettyLines().slice(292039, 292044).join("\n");
  assert.match(block, /^function ANn\(/, "锚点行 292040 必须是 function ANn");
  return evalOriginal(block, "ANn") as (q: string) => string;
}

/** 机器提取:LMt(原 292036-292038;体内引用 J7,eval 时注入) */
function originalLMt(): (q: string, i: number) => string {
  const block = prettyLines().slice(292035, 292038).join("\n");
  assert.match(block, /^function LMt\(/, "锚点行 292036 必须是 function LMt");
  return new Function("J7", `${block}\nreturn LMt;`)(origJ7) as (q: string, i: number) => string;
}

/** 机器提取:DNn(原 292387)+ NNn(原 292388-292393) */
function originalNNn(): (
  s: Record<string, unknown>,
  t: boolean,
  n: string,
) => Record<string, unknown> {
  const block = prettyLines().slice(292386, 292393).join("\n");
  assert.match(block, /^var DNn = new Set/, "锚点行 292387 必须是 var DNn");
  return evalOriginal(block, "NNn") as (
    s: Record<string, unknown>,
    t: boolean,
    n: string,
  ) => Record<string, unknown>;
}

/** 机器提取:EMt(原 292006)+ IMt(原 292007-292014) */
function originalIMt(): (q: string, cands: string[], sep?: RegExp) => boolean {
  const block = prettyLines().slice(292005, 292014).join("\n");
  assert.match(block, /^var EMt = /, "锚点行 292006 必须是 var EMt");
  return evalOriginal(block, "IMt") as (q: string, cands: string[], sep?: RegExp) => boolean;
}

/** 机器提取:MNn(原 292394)+ PNn(原 292395-292398;体内引用 IMt,eval 时注入) */
function originalPNn(): (q: string, cmd: { label: string; aliases?: string[] }) => boolean {
  const block = prettyLines().slice(292393, 292398).join("\n");
  assert.match(block, /^var MNn = /, "锚点行 292394 必须是 var MNn");
  return new Function("IMt", `${block}\nreturn PNn;`)(origIMt) as (q: string, cmd: { label: string; aliases?: string[] }) => boolean;
}

/** 机器提取:eTe(原 282308 var 链内)+ Oae(原 282312-282314) */
function originalOae(): { eTe: string; Oae: (cmd: { id: string }) => boolean } {
  const eTeLine = prettyLines()[282307];
  const eTeMatch = eTeLine.match(/eTe = "([^"]+)"/);
  assert.ok(eTeMatch, `锚点行 282308 必须含 eTe = "…":${eTeLine}`);
  const block = prettyLines().slice(282311, 282314).join("\n");
  assert.match(block, /^function Oae\(/, "锚点行 282312 必须是 function Oae");
  const Oae = new Function(
    `const eTe = ${JSON.stringify(eTeMatch[1])};\n${block}\nreturn Oae;`,
  )() as (cmd: { id: string }) => boolean;
  return { eTe: eTeMatch[1], Oae };
}

/** 机器提取:ONn 的 Fuse 选项(原 292399-292446 内 292404-292413) */
function originalFuseOptions(): {
  includeScore: boolean;
  threshold: number;
  location: number;
  distance: number;
  keys: Array<{ name: string; weight: number }>;
} {
  const block = prettyLines().slice(292398, 292446).join("\n");
  assert.match(block, /^function ONn\(/, "锚点行 292399 必须是 function ONn");
  assert.ok(block.includes("includeScore: !0"), "includeScore 选项未找到");
  assert.ok(block.includes("threshold: 0.3"), "threshold 选项未找到");
  assert.ok(block.includes("location: 0"), "location 选项未找到");
  assert.ok(block.includes("distance: 100"), "distance 选项未找到");
  const keys = [...block.matchAll(/\{ name: "([\w.]+)", weight: ([\d.]+) \}/g)].map(
    (m) => ({ name: m[1], weight: Number(m[2]) }),
  );
  assert.equal(keys.length, 4, "Fuse keys 必须恰有 4 条");
  return { includeScore: true, threshold: 0.3, location: 0, distance: 100, keys };
}

/** 机器提取:AMt 锚点函数体(292092-292383),用于字面量钉死 */
function originalAMtBlock(): string {
  const block = prettyLines().slice(292091, 292383).join("\n");
  assert.match(block, /AMt = \(\{/, "锚点行 292092 必须是 AMt = ({");
  assert.match(block, /"Filter actions…"/, "Filter actions… 占位文案必须在原块内");
  assert.match(block, /"No matching commands"/, "空态文案必须在原块内");
  assert.match(block, /"Report a problem"/, "Report a problem 文案必须在原块内");
  assert.match(block, /"command_menu_customize_selected"/, "logEvent 名必须在原块内");
  return block;
}

const origEl = originalEl();
const origRle = originalRle();
const origJ7 = originalJ7();
const origANn = originalANn();
const origLMt = originalLMt();
const origNNn = originalNNn();
const origIMt = originalIMt();
const origPNn = originalPNn();
const origOae = originalOae();
const origFuseOptions = originalFuseOptions();
const amtBlock = originalAMtBlock();

/* ------------------------------------------------------------------ */
/* 测试用 registry/session                                             */
/* ------------------------------------------------------------------ */

function makeCommand(
  overrides: Partial<AMtCommand> & { id: string; label: string },
): AMtCommand {
  return { ...overrides };
}

/** q6e @253086 同形 mock(getCommandsBySection 按 hasQuery 过滤 filterOnly) */
function makeRegistry(
  sections: Record<string, AMtCommand[]>,
  spy?: { calls: boolean[] },
): AMtCommandRegistry {
  let version = 1;
  const listeners = new Set<() => void>();
  return {
    get version() {
      return version;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getCommandsBySection(hasQuery?: boolean) {
      if (spy) spy.calls.push(hasQuery ?? false);
      if (!hasQuery) {
        const out: Record<string, AMtCommand[]> = {};
        for (const [k, v] of Object.entries(sections)) {
          const kept = v.filter((c) => !c.filterOnly);
          if (kept.length > 0) out[k] = kept;
        }
        return out;
      }
      return sections;
    },
  };
}

interface RecordedEvent {
  name: string;
  data?: Record<string, unknown>;
}

function makeSession(opts?: {
  productFeedbackDisabled?: boolean;
  logEvents?: RecordedEvent[];
  feedbackDialogs?: string[];
}): AMtSession {
  return {
    logEvent(name: string, data?: Record<string, unknown>) {
      opts?.logEvents?.push({ name, data });
    },
    productFeedbackDisabled: { value: opts?.productFeedbackDisabled ?? false },
    openFeedbackDialog(source: string) {
      opts?.feedbackDialogs?.push(source);
    },
  };
}

/** jsdom 挂载辅助(client 路径;原版为纯客户端组件,不走 SSR) */
function mountAMt(props: AMtProps): {
  container: HTMLElement;
  html: () => string;
  rerender: (next: AMtProps) => void;
  unmount: () => void;
} {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (next: AMtProps) =>
    act(() => {
      root.render(createElement(AMt, next));
    });
  render(props);
  return {
    container,
    html: () => container.innerHTML,
    rerender: render,
    unmount: () => act(() => root.unmount()),
  };
}

const baseProps: AMtProps = {
  isOpen: true,
  onClose: () => {},
  onCommandSelect: () => {},
  commandRegistry: makeRegistry({
    Actions: [makeCommand({ id: "a1", label: "Alpha", description: "Do alpha" })],
    "Slash Commands": [makeCommand({ id: "help", label: "/help", aliases: ["h"] })],
  }),
  session: makeSession(),
};

/* ------------------------------------------------------------------ */
/* 1. 样式表对拍                                                       */
/* ------------------------------------------------------------------ */

test("El @292015 与 styles.ts keybindingDialog 逐字全等(17 键)", () => {
  assert.equal(Object.keys(El).length, 17);
  assert.deepEqual(El, origEl);
});

test("rle @292034 / J7 @292035 / TMt @292039 字面量对拍", () => {
  // rle 为 AMt.tsx 私有副本(与 SmallComponents.styles90gk3A、
  // recovered/SessionsDialog.tsx 的 filterInputStyles 重复,集成去重),
  // 经渲染产物间接钉死(见 2 号测试);此处钉死提取值本身。
  assert.equal(origRle.filterInput, "filterInput_90gk3A");
  assert.equal(J7, origJ7);
  assert.equal(origJ7, "command-menu-list");
  assert.equal(TMt, `${origJ7}-empty`);
});

test("渲染产物携带 El/rle 原类名(过滤输入 + listbox + 版本行)", () => {
  const view = mountAMt(baseProps);
  const html = view.html();
  for (const key of [
    "menuPopup",
    "commandList",
    "listbox",
    "sectionHeader",
    "commandItem",
    "commandContent",
    "commandLabel",
    "versionRow",
    "reportProblemButton",
    "versionText",
  ] as const) {
    assert.ok(html.includes(origEl[key]), `渲染缺失 El.${key}=${origEl[key]}`);
  }
  assert.ok(html.includes(origRle.filterInput), "渲染缺失 rle.filterInput");
  assert.ok(html.includes('placeholder="Filter actions…"'), "缺失 Filter actions… 占位");
  assert.ok(html.includes(`id="${origJ7}"`), "缺失 listbox id=J7");
  assert.ok(html.includes('aria-label="Actions"'), "缺失 aria-label=Actions");
  assert.ok(html.includes('role="combobox"'), "缺失 input role=combobox");
  assert.ok(html.includes('aria-autocomplete="list"'), "缺失 aria-autocomplete");
  assert.ok(html.includes('aria-expanded="true"'), "缺失 aria-expanded");
  view.unmount();
});

/* ------------------------------------------------------------------ */
/* 2. id 常量与助手对拍(eval 原版)                                      */
/* ------------------------------------------------------------------ */

test("ANn/LMt 与原版行为全等(eval 原函数)", () => {
  for (const q of ["", "a b", "x_y", "  ", "/cmd", "你好 y", "a-b_c d"]) {
    assert.equal(ANn(q), origANn(q), `ANn(${JSON.stringify(q)})`);
  }
  assert.equal(ANn("a b_c"), "a_32.b__c");
  assert.equal(LMt("he", 3), origLMt("he", 3));
  assert.equal(LMt("he", 3), `${origJ7}-option-he-3`);
  assert.equal(TMt, `${origJ7}-empty`);
});

test("NNn 与原版行为全等(eval 原函数)", () => {
  const sections = {
    Actions: [makeCommand({ id: "a", label: "A" })],
    "Slash Commands": [makeCommand({ id: "h", label: "/H" })],
    Customize: [makeCommand({ id: "c", label: "C" })],
  };
  // hideSlashCommands=false:过滤掉 Slash Commands
  assert.deepEqual(Object.keys(NNn(sections, false, "")), ["Actions", "Customize"]);
  assert.deepEqual(Object.keys(origNNn(sections, false, "")).sort(), ["Actions", "Customize"]);
  // hideSlashCommands=true 或 query 以 / 开头:原样返回
  assert.deepEqual(NNn(sections, true, ""), sections);
  assert.deepEqual(NNn(sections, false, "/he"), sections);
  assert.deepEqual(origNNn(sections, true, ""), sections);
  assert.deepEqual(origNNn(sections, false, "/he"), sections);
});

test("IMt/PNn 与原版行为全等(eval 原函数)", () => {
  const cases: Array<[string, string[]]> = [
    ["he", ["help"]],
    ["he", ["he"]],
    ["", ["help"]],
    ["help", ["help"]],
    ["hel-p", ["help"]],
    ["h", ["get-help", "help-alias"]],
    ["zz", ["help"]],
    ["HELP", ["help"]],
  ];
  for (const [q, cands] of cases) {
    assert.equal(IMt(q, cands), origIMt(q, cands), `IMt(${q}, [${cands}])`);
  }
  // PNn:label 带 / 前缀剥离 + aliases 参与匹配
  const cmd = makeCommand({ id: "pn", label: "/get-help", aliases: ["gh"] });
  for (const q of ["get", "gethelp", "gh", "zz", ""]) {
    assert.equal(PNn(q, cmd), origPNn(q, cmd), `PNn(${q})`);
  }
  assert.equal(PNn("gethelp", cmd), true, "PNn 分隔符归一化匹配");
});

test("Oae/eTe 与原版行为全等(eval 原函数)", () => {
  assert.equal(eTe, origOae.eTe);
  assert.equal(eTe, "mcp-server-");
  assert.equal(Oae(makeCommand({ id: "mcp-server-foo", label: "x" })), origOae.Oae({ id: "mcp-server-foo" }));
  assert.equal(Oae(makeCommand({ id: "other", label: "x" })), false);
});

test("RMt @292384:hasFocus 时 preventDefault", () => {
  const origHasFocus = document.hasFocus.bind(document);
  const fakeEvent = (mark: () => void) => ({ preventDefault: mark }) as unknown as Parameters<typeof RMt>[0];
  try {
    document.hasFocus = () => true;
    let prevented = 0;
    RMt(fakeEvent(() => (prevented += 1)));
    assert.equal(prevented, 1);
    document.hasFocus = () => false;
    RMt(fakeEvent(() => (prevented += 1)));
    assert.equal(prevented, 1, "无焦点时不 preventDefault");
  } finally {
    document.hasFocus = origHasFocus;
  }
});

/* ------------------------------------------------------------------ */
/* 3. ONn 排序拓扑(Fuse 选项钉死 + 行为钉死)                            */
/* ------------------------------------------------------------------ */

test("ONn Fuse 选项与原版 292404-292413 逐字一致(机器提取)", () => {
  assert.deepEqual(origFuseOptions, {
    includeScore: true,
    threshold: 0.3,
    location: 0,
    distance: 100,
    keys: [
      { name: "cmd.label", weight: 3 },
      { name: "cmd.aliases", weight: 2 },
      { name: "cmd.id", weight: 2 },
      { name: "cmd.description", weight: 0.5 },
    ],
  });
});

test("ONn 排序拓扑:精确(0)→前缀(1)→其他(2);组内 sortPriority 降序", () => {
  const sections = {
    General: [
      makeCommand({ id: "zz-match", label: "match" }), // 精确命中 → tier 0
      makeCommand({ id: "mm-pref", label: "matcher" }), // 前缀 → tier 1
      makeCommand({ id: "nn-other", label: "nomatch" }), // 其他 → tier 2
    ],
    Tools: [
      makeCommand({ id: "t-low", label: "match-tools", sortPriority: 1 }),
      makeCommand({ id: "t-high", label: "match-tools", sortPriority: 9 }),
    ],
  };
  const grouped = ONn(sections, "match");
  const general = grouped.General.map((c) => c.id);
  assert.equal(general.indexOf("zz-match"), 0, "精确命中必须在首位");
  assert.ok(
    general.indexOf("mm-pref") < general.indexOf("nn-other"),
    "前缀命中必须排在弱命中之前",
  );
  const tools = grouped.Tools.map((c) => c.id);
  assert.deepEqual(tools, ["t-high", "t-low"], "同 tier 内 sortPriority 降序");
  // section 出现顺序 = 排序后的命中顺序(General 的精确命中在 Tools 之前)
  assert.deepEqual(Object.keys(grouped), ["General", "Tools"]);
});

test("ONn 别名精确命中也进 tier 0,点路径 key(cmd.label)生效", () => {
  const sections = {
    General: [
      makeCommand({ id: "a", label: "Other", aliases: ["quit"] }),
      makeCommand({ id: "b", label: "Exit" }),
    ],
  };
  const grouped = ONn(sections, "quit");
  assert.equal(grouped.General[0]?.id, "a", "别名精确命中(tier 0)必须在前");
});

/* ------------------------------------------------------------------ */
/* 4. 渲染行为                                                         */
/* ------------------------------------------------------------------ */

test("关闭态:isOpen=false 渲染 null", () => {
  const view = mountAMt({ ...baseProps, isOpen: false });
  assert.equal(view.html(), "");
  view.unmount();
});

test("空态:'No matching commands' + id=TMt + aria-disabled/aria-selected=false", () => {
  const registry = makeRegistry({
    Actions: [makeCommand({ id: "only", label: "Only", filterOnly: true })],
  });
  const view = mountAMt({ ...baseProps, commandRegistry: registry });
  const html = view.html();
  assert.ok(html.includes("No matching commands"), "缺失空态文案");
  assert.ok(amtBlock.includes('"No matching commands"'), "文案必须存在于原块(防锚点漂移)");
  assert.ok(html.includes(`id="${TMt}"`), `缺失 id=${TMt}`);
  assert.ok(html.includes('aria-disabled="true"'), "缺失 aria-disabled");
  assert.ok(html.includes('aria-selected="false"'), "缺失 aria-selected=false");
  view.unmount();
});

test("getCommandsBySection 调用参数:无 query=false,有 query=true", () => {
  const spy = { calls: [] as boolean[] };
  const registrySections = baseProps.commandRegistry.getCommandsBySection();
  const view = mountAMt({
    ...baseProps,
    commandRegistry: makeRegistry(registrySections, spy),
  });
  assert.deepEqual(spy.calls, [false], "无 query 时必须传 false(过滤 filterOnly)");
  // 非 suppress 模式下 filterText prop 不参与过滤(E = internalFilter),
  // 有 query 只能经输入框进入 —— 输入 "/he" 后必须以 true 重查
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )!.set!;
  const input = view.container.querySelector("input") as HTMLInputElement;
  act(() => {
    nativeSetter.call(input, "/he");
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  // 两次 true:输入产生 query 的渲染 + 默认高亮 effect(原 292151-292153
  // setHighlight)引发的再次渲染,每次渲染各查一次 —— 原版即如此
  assert.deepEqual(spy.calls, [false, true, true], "有 query 时必须传 true");
  view.unmount();
});

test("分组渲染:role=group/aria-labelledby/sectionHeader/option id=LMt(queryKey, 跨组行号)", () => {
  const registry = makeRegistry({
    Actions: [makeCommand({ id: "a1", label: "Alpha" }), makeCommand({ id: "a2", label: "Beta" })],
    Tools: [makeCommand({ id: "t1", label: "Gamma" })],
  });
  const view = mountAMt({ ...baseProps, commandRegistry: registry });
  const html = view.html();
  assert.ok(html.includes('role="group"'), "缺失 role=group");
  assert.ok(html.includes(`aria-labelledby="${origJ7}-section-0"`), "缺失 section header id 绑定");
  assert.ok(html.includes(`id="${origJ7}-section-0"`), "缺失 section header id");
  assert.ok(html.includes('role="presentation"'), "缺失 sectionHeader role=presentation");
  assert.ok(html.includes(">Actions<"), "缺失分组标题 Actions");
  // queryKey=ANn("")="" → option id = `${J7}-option--0` …;行号跨组累计
  assert.ok(html.includes(`id="${LMt(ANn(""), 0)}"`), "缺失行 option id(第 0 行)");
  assert.ok(html.includes(`id="${LMt(ANn(""), 2)}"`), "缺失行 option id(跨组累计行号 2)");
  assert.ok(html.includes('role="option"'), "缺失行 role=option");
  assert.ok(html.includes(origEl.sectionDivider), "第二组前缺失分隔条");
  view.unmount();
});

test("版本行:无 query 时含 Report a problem + v2.1.317;有 query 时整行消失", () => {
  const view = mountAMt(baseProps);
  let html = view.html();
  assert.ok(html.includes("Report a problem"), "缺失 Report a problem");
  const version = amtBlock.match(/"v", "([^"]+)"/)?.[1];
  assert.equal(version, "2.1.317", "原块版本号必须为 2.1.317(机器提取)");
  assert.ok(html.includes(version), "渲染缺失版本号");
  // 非 suppress 模式经输入框产生 query(原版 E = !s ? internalFilter : filterText)
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )!.set!;
  const input = view.container.querySelector("input") as HTMLInputElement;
  act(() => {
    nativeSetter.call(input, "alp");
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  html = view.html();
  assert.ok(!html.includes(origEl.versionRow), "有 query 时必须隐藏版本行(类名消失)");
  assert.ok(!html.includes("Report a problem"), "有 query 时无 Report a problem");
  view.unmount();
});

test("productFeedbackDisabled=true 时无 Report a problem 按钮", () => {
  const view = mountAMt({
    ...baseProps,
    session: makeSession({ productFeedbackDisabled: true }),
  });
  assert.ok(!view.html().includes("Report a problem"));
  view.unmount();
});

test("Report a problem 点击:openFeedbackDialog('command_menu') 后 onClose", () => {
  const dialogs: string[] = [];
  const closes: number[] = [];
  const view = mountAMt({
    ...baseProps,
    session: makeSession({ feedbackDialogs: dialogs }),
    onClose: () => closes.push(1),
  });
  const button = [...view.container.querySelectorAll("button")].find(
    (b) => b.textContent === "Report a problem",
  );
  assert.ok(button, "未找到 Report a problem 按钮");
  act(() => {
    button!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  });
  assert.deepEqual(dialogs, ["command_menu"]);
  assert.equal(closes.length, 1, "必须随后 onClose");
  view.unmount();
});

/* ------------------------------------------------------------------ */
/* 5. 键盘导航与选择                                                   */
/* ------------------------------------------------------------------ */

function pressKey(el: Element, key: string, init?: KeyboardEventInit): void {
  act(() => {
    el.dispatchEvent(
      new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }),
    );
  });
}

test("ArrowDown/ArrowUp 推进高亮并上报 aria-activedescendant(回绕)", () => {
  const reported: Array<string | undefined> = [];
  const view = mountAMt({
    ...baseProps,
    commandRegistry: makeRegistry({
      Actions: [makeCommand({ id: "a1", label: "Alpha" }), makeCommand({ id: "a2", label: "Beta" })],
    }),
    onActiveOptionChange: (id) => reported.push(id),
  });
  const input = view.container.querySelector("input");
  assert.ok(input, "非 suppress 模式必须有过滤输入框");
  assert.equal(reported.at(-1), undefined, "初始无活动行");
  pressKey(input!, "ArrowDown");
  assert.equal(reported.at(-1), LMt(ANn(""), 0), "ArrowDown → 第 0 行");
  pressKey(input!, "ArrowDown");
  assert.equal(reported.at(-1), LMt(ANn(""), 1), "ArrowDown → 第 1 行");
  pressKey(input!, "ArrowDown");
  assert.equal(reported.at(-1), LMt(ANn(""), 0), "到底回绕第 0 行");
  pressKey(input!, "ArrowUp");
  assert.equal(reported.at(-1), LMt(ANn(""), 1), "ArrowUp 回绕末行");
  view.unmount();
});

test("Escape(经 input 合成事件):preventDefault + onClose", () => {
  const closes: number[] = [];
  const view = mountAMt({ ...baseProps, onClose: () => closes.push(1) });
  const input = view.container.querySelector("input")!;
  pressKey(input, "Escape");
  assert.equal(closes.length, 1);
  view.unmount();
});

test("Enter/Tab 选中活动行:viaTab=false/true;Customize 分组上报 logEvent(id 的 - → _)", () => {
  const selected: Array<{ id: string; viaTab: boolean }> = [];
  const events: RecordedEvent[] = [];
  const view = mountAMt({
    ...baseProps,
    commandRegistry: makeRegistry({
      Customize: [makeCommand({ id: "custom-1", label: "Custom One" })],
    }),
    onCommandSelect: (cmd, viaTab) => selected.push({ id: cmd.id, viaTab }),
    session: makeSession({ logEvents: events }),
  });
  const input = view.container.querySelector("input")!;
  pressKey(input, "ArrowDown"); // 高亮第 0 行(custom-1)
  pressKey(input, "Enter");
  assert.deepEqual(selected, [{ id: "custom-1", viaTab: false }]);
  assert.deepEqual(
    events,
    [{ name: "command_menu_customize_selected", data: { custom_1: true } }],
    "Customize 分组必须上报 id 中 - → _",
  );
  pressKey(input, "Tab");
  assert.deepEqual(selected[1], { id: "custom-1", viaTab: true });
  view.unmount();
});

test("受控输入:value 初始空 + onChange 驱动重查(空态→命中,版本行消失)", () => {
  const view = mountAMt(baseProps);
  const input = view.container.querySelector("input") as HTMLInputElement;
  assert.equal(input.value, "", "初始受控值为空");
  // React 受控 input 的 value 跟踪:须用原生 setter 绕过 React 的去重
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )!.set!;
  act(() => {
    nativeSetter.call(input, "alp");
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  const after = view.container.querySelector("input") as HTMLInputElement;
  assert.equal(after.value, "alp", "重渲后受控值必须为输入值");
  assert.ok(view.container.textContent!.includes("Alpha"), "过滤后命中 Alpha");
  assert.ok(!view.html().includes(origEl.versionRow), "有 query 时无版本行");
  // 回绕:清空过滤恢复全量 + 版本行
  act(() => {
    nativeSetter.call(after, "");
    after.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.ok(view.html().includes(origEl.versionRow), "清空后版本行回归");
  view.unmount();
});

/* ------------------------------------------------------------------ */
/* 6. suppressFilter 模式(composer 内嵌)                               */
/* ------------------------------------------------------------------ */

test("suppressFilter:无 input、4px 垫片;Escape 经捕获段只关一次(代理段去重)", () => {
  const closes: number[] = [];
  const view = mountAMt({
    ...baseProps,
    suppressFilter: true,
    filterText: "",
    onClose: () => closes.push(1),
  });
  assert.equal(view.container.querySelector("input"), null, "suppress 模式无过滤输入");
  const spacer = view.container.querySelector('div[style*="height: 4px"]');
  assert.ok(spacer, "缺失 4px 垫片");
  assert.ok(amtBlock.includes("style: { height: 4 }"), "原块必须含 style: { height: 4 }");
  const raw = new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  act(() => {
    document.body.dispatchEvent(raw);
  });
  assert.equal(closes.length, 1, "Escape 恰好关闭一次(捕获段关闭,代理段去重)");
  view.unmount();
});

test("suppressFilter Tab 补全:精确命中自动高亮,Tab → onCommandSelect(cmd, true)", () => {
  const selected: Array<{ id: string; viaTab: boolean }> = [];
  const view = mountAMt({
    ...baseProps,
    suppressFilter: true,
    filterText: "/he",
    commandRegistry: makeRegistry({
      "Slash Commands": [makeCommand({ id: "help", label: "/help" })],
    }),
    onCommandSelect: (cmd, viaTab) => selected.push({ id: cmd.id, viaTab }),
  });
  const raw = new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
  act(() => {
    document.body.dispatchEvent(raw);
  });
  assert.deepEqual(selected, [{ id: "help", viaTab: true }]);
  view.unmount();
});

test("suppressFilter 无 typingTarget:Enter 走正常选中(viaTab=false),不触发 onEnterWithoutRow", () => {
  const selected: Array<{ id: string; viaTab: boolean }> = [];
  const entered: number[] = [];
  const view = mountAMt({
    ...baseProps,
    suppressFilter: true,
    filterText: "/he",
    commandRegistry: makeRegistry({
      "Slash Commands": [makeCommand({ id: "help", label: "/help" })],
    }),
    onCommandSelect: (cmd, viaTab) => selected.push({ id: cmd.id, viaTab }),
    onEnterWithoutRow: () => entered.push(1),
  });
  const raw = new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  act(() => {
    document.body.dispatchEvent(raw);
  });
  // typingTarget 未传 → d != null 为假 → 走正常选中路径
  assert.equal(entered.length, 0);
  assert.deepEqual(selected, [{ id: "help", viaTab: false }]);
  view.unmount();
});

test("suppressFilter + typingTarget + 无活动行 Enter → onEnterWithoutRow(原生事件透传)", () => {
  const entered: Array<Event> = [];
  const target = document.createElement("div");
  document.body.appendChild(target); // 事件必须可达 document(挂载后才传播)
  const view = mountAMt({
    ...baseProps,
    suppressFilter: true,
    filterText: "/zz", // 不命中任何命令
    typingTarget: target,
    commandRegistry: makeRegistry({
      "Slash Commands": [makeCommand({ id: "help", label: "/help" })],
    }),
    onEnterWithoutRow: (e) => entered.push(e),
  });
  const raw = new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(raw);
  });
  assert.equal(entered.length, 1, "无活动行 Enter 必须透传原生事件");
  assert.equal(entered[0], raw as unknown as Event);
  target.remove();
  view.unmount();
});

test("非 suppress 模式不开 document 键盘代理(普通 keydown 不触发选择)", () => {
  const selected: Array<{ id: string; viaTab: boolean }> = [];
  const view = mountAMt({
    ...baseProps,
    onCommandSelect: (cmd, viaTab) => selected.push({ id: cmd.id, viaTab }),
  });
  const raw = new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
  act(() => {
    document.body.dispatchEvent(raw);
  });
  assert.deepEqual(selected, [], "非 suppress 模式不得代理 document 键盘事件");
  view.unmount();
});

/* ------------------------------------------------------------------ */
/* 7. nU(CommandRow)                                                   */
/* ------------------------------------------------------------------ */

test("CommandRow(原 nU):title/aria/类名与原块逐字对齐", () => {
  const html = renderRow({
    command: makeCommand({
      id: "x",
      label: "Label",
      description: "Desc",
      origin: "built-in",
      notice: "Watch out",
    }),
    active: true,
    option: { id: "opt-1", selected: true },
  });
  assert.ok(html.includes('id="opt-1"'), "缺失 option.id");
  assert.ok(html.includes('role="option"'), "缺失 role=option");
  assert.ok(html.includes('aria-selected="true"'), "缺失 aria-selected");
  assert.ok(html.includes(origEl.commandItem), "缺失 commandItem 类名");
  assert.ok(html.includes(origEl.activeCommandItem), "active 时缺失 activeCommandItem 类名");
  assert.ok(html.includes('title="Desc"'), "无 lockedReason 时 title=description");
  assert.ok(html.includes(origEl.commandOrigin), "缺失 origin 类名");
  assert.ok(html.includes("built-in"), "缺失 origin 文本");
  assert.ok(html.includes(origEl.commandNotice), "缺失 notice 类名");
  assert.ok(html.includes("Watch out"), "缺失 notice 文本");

  const locked = renderRow({
    command: makeCommand({
      id: "x",
      label: "Label",
      description: "Desc",
      lockedReason: "Locked",
    }),
    active: false,
    option: { id: "opt-2", selected: false },
  });
  assert.ok(!locked.includes("title="), "有 lockedReason 时不得有 title");
  assert.ok(locked.includes('aria-disabled="true"'), "有 lockedReason 时 aria-disabled");
  assert.ok(locked.includes("Locked"), "缺失 lockedReason 文本");
  assert.ok(!locked.includes(origEl.activeCommandItem), "非 active 不得有 activeCommandItem");
});

function renderRow(props: {
  command: AMtCommand;
  active: boolean;
  option?: { id: string; selected: boolean };
}): string {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(CommandRow, {
        onMouseMove: () => {},
        onClick: () => {},
        ...props,
      }),
    );
  });
  const html = container.innerHTML;
  act(() => root.unmount());
  container.remove();
  return html;
}

/* ------------------------------------------------------------------ */
/* 8. 锚点原块字面量最终核对(防锚点漂移)                                 */
/* ------------------------------------------------------------------ */

test("锚点行数与原块字面量最终核对", () => {
  for (const lit of [
    '"command_menu_customize_selected"',
    '"Customize"',
    '"Filter actions…"',
    '"No matching commands"',
    '"Report a problem"',
    '"command_menu"',
    '"v", "2.1.317"',
    '"ArrowDown"',
    '"ArrowUp"',
    '"Escape"',
    '"isComposing"',
    'scrollIntoView({ behavior: "instant", block: "nearest" })',
    "style: { height: 4 }",
    'placeholder: "Filter actions…"',
  ]) {
    assert.ok(amtBlock.includes(lit), `原 AMt 块缺失字面量:${lit}`);
  }
  // Oae 本体在 282312;AMt 块内是 Tab 补全分支的调用点
  assert.ok(amtBlock.includes("Oae(F)"), "Tab 补全分支必须调用 Oae(F)");
  // suppress 精确命中分支必须调用 PNn(L, F)
  assert.ok(amtBlock.includes("PNn(L, F)"), "suppress 精确命中分支必须调用 PNn(L, F)");
});
