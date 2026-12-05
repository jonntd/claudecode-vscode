/**
 * recovered-McpAddServerForm.test —— McpAddServerForm(原 MDt)语义钉死。
 *
 * 原版锚点:MDt @ restored/webview/index.pretty.js 行 284017-284284;
 *   原 pDt/fDt/Fae/Bae @282366-282416;nAn/iAn @283983-284016;
 *   样式模块 Ee(IHCQeQ)@278580-278636;KWt/Lt @178733-178742(Ay @178750-178765);
 *   原版引用点:284742 m(MDt, { onSubmit: io, onBack: () => oe(!1), onBusyChange: pe })。
 *
 * 钉死策略(期望值全部运行时机器提取,文件内无手抄字面量充当真值):
 *   1. 锚点块(pretty.js 284017-284284)内的文案/状态初值/错误模板 == 还原组件源码
 *      == SSR 输出;
 *   2. Ee 样式哈希 == 还原 stylesIHCQeQ == SSR class 输出;nAn/iAn 选项 ==
 *      还原 transportOptions/scopeOptions == SSR data-option/aria-pressed 输出;
 *   3. pDt/fDt/Fae/Bae/Lt 纯函数行为:校验/解析/转义逐例钉死(消息模板机器提取);
 *   4. jsdom + createRoot 真渲染:输入受控更新、transport/scope 切换换字段、
 *      提交校验序(name → command/env → await onSubmit)、busy 上报序
 *      onBusyChange(true)→false、Error/非 Error 兜底文案、返回/警告分支。
 *
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 * esbuild 打包(jsx automatic,cjs,external jsdom)后 node --test。
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
// setup 必须先于 react/react-dom 加载:React 模块初始化捕获全局环境引用,
// 顺序颠倒会导致 jsdom 合成事件(input/click)间歇性到不了 React(onChange 不触发、
// 重渲染停止)——2026-12-05 二分定位,原文件因此从未门禁绿(5/17 红)。
import "./setup";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import {
  mapStringsDeep,
  McpAddServerForm,
  parseEnvLines,
  parseHeaderLines,
  parseMcpServerJson,
  sanitizeBidiControlChars,
  scopeOptions,
  splitArgLines,
  stripJsonComments,
  stylesIHCQeQ,
  transportOptions,
  validateServerName,
  type McpAddServerFormProps,
} from "../components/recovered/McpAddServerForm";

/** 从 cwd 向上逐级找仓库文件(套门与独立运行均以 restored/ 或其子目录为 cwd) */
function repoPath(rel: string): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    const p = join(dir, rel);
    if (existsSync(p)) return p;
    dir = dirname(dir);
  }
  return rel; // 让 readFileSync 自己抛错并暴露 cwd
}

const prettyAll = readFileSync(repoPath("webview/index.pretty.js"), "utf8").split("\n");
/** 1 基行号闭区间切片 */
function prettySlice(start: number, end: number): string {
  return prettyAll.slice(start - 1, end).join("\n");
}
const componentSource = readFileSync(
  repoPath("webview-src/components/recovered/McpAddServerForm.tsx"),
  "utf8",
);
const mcpDialogSource = readFileSync(repoPath("webview-src/components/McpDialog.tsx"), "utf8");

/** MDt 锚点块(284017-284284,含尾部 Ae() 样板) */
const ANCHOR_START = 284017;
const ANCHOR_END = 284284;
const anchor = prettySlice(ANCHOR_START, ANCHOR_END);
/** pDt/fDt/Fae/Bae 块 */
const helpersBlock = prettySlice(282366, 282416);
/** nAn + iAn 块 */
const optionsBlock = prettySlice(283983, 284016);
/** 样式模块 Ee 块 */
const eeBlock = prettySlice(278580, 278636);
/** KWt/Lt 块 */
const ltBlock = prettySlice(178733, 178742);

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const J = window as unknown as typeof globalThis;

// ---------------------------------------------------------------- 锚点块自检

test("锚点行号定位:284017 为 function MDt({,块含尾部 Ae() 样板,props 解构逐字", () => {
  const lines = anchor.split("\n");
  assert.match(
    lines[0],
    /^function MDt\(\{ onSubmit: e, onBack: t, onBusyChange: n \}\) \{$/,
    `行 284017 应为 MDt 函数头,实际:${lines[0]}`,
  );
  assert.match(lines[lines.length - 1].trim(), /^Ae\(\);$/, "块尾(284284)应为 Ae() 样板");
  assert.ok(lines.length === ANCHOR_END - ANCHOR_START + 1);
});

test("原版引用点 284742 + 还原侧 McpDialog.tsx:749 同构挂载", () => {
  assert.ok(
    prettyAll[284742 - 1].includes("m(MDt, { onSubmit: io, onBack: () => oe(!1), onBusyChange: pe })"),
    `行 284742 应为 MDt 挂载点,实际:${prettyAll[284742 - 1]}`,
  );
  assert.ok(mcpDialogSource.includes("<McpAddServerForm"), "McpDialog 应挂载 McpAddServerForm");
  assert.ok(mcpDialogSource.includes("onSubmit={io}"), "McpDialog 挂载应传 onSubmit={io}");
  assert.ok(mcpDialogSource.includes('onBusyChange={pe}'), "McpDialog 挂载应传 onBusyChange={pe}");
});

// ---------------------------------------------------------------- 状态初值钉死

test("10 个 useState 初值顺序与字面逐字(B(…) 提取)", () => {
  const initials = [...anchor.matchAll(/B\((!1|!0|null|"(?:[^"]*)")\)/g)].map((m) =>
    m[1].replace(/^"|"$/g, ""),
  );
  assert.deepEqual(
    initials,
    ["", "stdio", "local", "", "", "", "", "", "!1", "null"],
    "状态序:i(名)/r(transport)/a(scope)/c(command)/u(args)/p(env)/g(url)/b(headers)/x(busy=!1)/C(error=null)",
  );
  // 还原侧初值一一对应(顺序同上)
  const srcInitials = [
    'useState("")',
    'useState<McpAddServerTransport>("stdio")',
    'useState<McpAddServerScope>("local")',
    'useState("")',
    'useState("")',
    'useState("")',
    'useState("")',
    'useState("")',
    "useState(false)",
    "useState<string | null>(null)",
  ];
  for (const call of srcInitials) {
    assert.ok(componentSource.includes(call), `还原组件缺状态初值 ${call}`);
  }
});

// ---------------------------------------------------------------- SSR 结构钉死

test("SSR:文案/结构逐字钉死(文案字面量机器提取自锚点块)", () => {
  const grab = (pattern: RegExp, what: string): string => {
    const m = anchor.match(pattern);
    assert.ok(m, `锚点块内未找到${what}`);
    return m[1];
  };
  const backText = grab(
    /backButton,\s*\n\s*onClick: t,\s*\n\s*disabled: x,\s*\n\s*children: "([^"]+)"/,
    "返回按钮文案",
  );
  const title = grab(/formTitle, children: "([^"]+)"/, "表单标题");
  const forPairs = [...anchor.matchAll(/htmlFor: "([^"]+)",\s*\n\s*children: "([^"]+)"/g)].map(
    (m) => [m[1], m[2]] as const,
  );
  const placeholders = [...anchor.matchAll(/placeholder: "([^"]+)"/g)].map((m) => m[1]);
  const ariaLabels = [...anchor.matchAll(/"aria-label": "([^"]+)"/g)].map((m) => m[1]);
  const warning = grab(/scopeWarning,\s*\n\s*children:\s*\n\s*"([^"]+)"/, "scope 警告文案");
  const busyMatch = anchor.match(/children: x \? "([^"]+)" : "([^"]+)"/);
  assert.ok(busyMatch, "锚点块内未找到 busy 按钮文案对");

  assert.equal(backText, "← Back to list");
  assert.equal(title, "Add MCP server");
  assert.deepEqual(
    forPairs.map(([id]) => id),
    ["mcp-add-name", "mcp-add-command", "mcp-add-args", "mcp-add-env", "mcp-add-url", "mcp-add-headers"],
  );
  assert.deepEqual(
    forPairs.map(([, label]) => label),
    ["Name", "Command", "Arguments (one per line)", "Environment variables (KEY=value, one per line)", "URL", "Headers (Header-Name: value, one per line)"],
  );
  assert.deepEqual(placeholders, ["example-tools", "npx", "https://example.com/mcp"]);
  assert.deepEqual(ariaLabels, ["Transport", "Scope"]);
  assert.equal(busyMatch![1], "Adding…");
  assert.equal(busyMatch![2], "Add server");
  assert.equal(
    (anchor.match(/role: "group"/g) ?? []).length,
    2,
    "两个 optionGroup 均 role: group",
  );
  assert.ok(anchor.includes('"data-option": I.value'), "选项按钮 data-option 取 option.value");
  assert.ok(anchor.includes("aria-pressed"), "选项按钮 aria-pressed");

  const html = renderToStaticMarkup(
    createElement(McpAddServerForm, {
      onSubmit: () => Promise.resolve(),
      onBack: () => {},
      onBusyChange: () => {},
    }),
  );
  // 初始 scope=local,scope 警告条不渲染(渲染中验证见"返回按钮与 scope=project 警告条")
  for (const text of [backText, title, busyMatch![2]]) {
    assert.ok(html.includes(text), `SSR 输出缺文案:${text}`);
  }
  // 初始 transport=stdio,远程字段(url/headers)及其标签不渲染(见 http 切换行为测试)
  for (const [, label] of forPairs.slice(0, 4)) {
    assert.ok(html.includes(label), `SSR 输出缺字段标签:${label}`);
  }
  // url placeholder 属远程分支,初始不渲染(见 http 切换行为测试)
  for (const ph of placeholders.slice(0, 2)) {
    assert.ok(html.includes(`placeholder="${ph}"`), `SSR 缺 placeholder:${ph}`);
  }
  for (const [id] of forPairs.slice(0, 4)) {
    assert.ok(html.includes(`id="${id}"`), `stdio 初始态应含字段 ${id}`);
  }
  for (const [id] of forPairs.slice(4)) {
    assert.ok(!html.includes(`id="${id}"`), `stdio 初始态不应含远程字段 ${id}`);
  }
  assert.ok(html.includes('aria-label="Transport"') && html.includes('aria-label="Scope"'));
  // 还原组件源码应含同文案(警告多行 JSX 折叠,按空白归一比对)
  assert.ok(componentSource.includes(backText) && componentSource.includes(title));
  assert.ok(
    componentSource.replace(/\s+/g, " ").includes(warning),
    "还原组件源码缺 scope 警告文案",
  );
});

test("SSR:元素计数与初始选中态(busy 对/错误条/警告条初始缺席)", () => {
  const html = renderToStaticMarkup(
    createElement(McpAddServerForm, {
      onSubmit: () => Promise.resolve(),
      onBack: () => {},
      onBusyChange: () => {},
    }),
  );
  assert.equal((html.match(/<button/g) ?? []).length, 8, "返回1 + transport3 + scope3 + 提交1");
  assert.equal((html.match(/<input/g) ?? []).length, 2, "stdio 初始:name/command 两个 input");
  assert.equal((html.match(/<textarea/g) ?? []).length, 2, "stdio 初始:args/env 两个 textarea");
  assert.equal((html.match(/role="group"/g) ?? []).length, 2);
  // 初始 transport=stdio、scope=local:各恰好一个 aria-pressed=true
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 2);
  assert.equal((html.match(/aria-pressed="false"/g) ?? []).length, 4);
  // 初始无错误条、无 scope 警告
  assert.ok(!html.includes(stylesIHCQeQ.errorMessage), "初始无 errorMessage");
  assert.ok(!html.includes(stylesIHCQeQ.scopeWarning), "初始无 scopeWarning");
});

test("SSR/样式:Ee 哈希 == 还原 stylesIHCQeQ == SSR class 输出", () => {
  assert.match(eeBlock, /^var Ee = \{/, "行 278580 应为 var Ee = {");
  const parsed = Object.fromEntries(
    [...eeBlock.matchAll(/"?([\w-]+)"?: "([^"]+)"/g)].map((m) => [m[1], m[2]]),
  );
  assert.deepEqual({ ...stylesIHCQeQ }, parsed, "stylesIHCQeQ 与原 Ee 键值不一致");
  for (const value of Object.values(parsed)) {
    assert.ok(value.endsWith("_IHCQeQ"), `Ee 值应带 IHCQeQ 哈希:${value}`);
  }
  const html = renderToStaticMarkup(
    createElement(McpAddServerForm, {
      onSubmit: () => Promise.resolve(),
      onBack: () => {},
      onBusyChange: () => {},
    }),
  );
  for (const key of [
    "serverDetail",
    "backButton",
    "formTitle",
    "formField",
    "formLabel",
    "formInput",
    "formTextarea",
    "optionGroup",
    "scopeOption",
    "scopeOptionSelected",
    "scopeOptionText",
    "scopeOptionLabel",
    "scopeOptionDescription",
    "formActions",
    "actionButton",
    "primaryButton",
  ] as const) {
    assert.ok(html.includes(parsed[key]), `SSR 缺 class ${parsed[key]}`);
  }
  // 未选中选项按钮的模板串以空格结尾(原版字面行为)
  assert.ok(
    html.includes(`class="${parsed.scopeOption} "`),
    "未选中按钮 className 应以空格结尾",
  );
});

test("选项数组:nAn/iAn == 还原 transportOptions/scopeOptions == SSR data-option", () => {
  const triples = [...optionsBlock.matchAll(/\{\s*value: "([^"]+)",\s*label: "([^"]+)",\s*description: "([^"]+)",?\s*\}/g)].map(
    (m) => ({ value: m[1], label: m[2], description: m[3] }),
  );
  assert.equal(triples.length, 6, "nAn 3 项 + iAn 3 项");
  assert.deepEqual([...transportOptions], triples.slice(0, 3), "transportOptions 与原 nAn 不一致");
  assert.deepEqual([...scopeOptions], triples.slice(3), "scopeOptions 与原 iAn 不一致");

  const html = renderToStaticMarkup(
    createElement(McpAddServerForm, {
      onSubmit: () => Promise.resolve(),
      onBack: () => {},
      onBusyChange: () => {},
    }),
  );
  for (const t of triples) {
    assert.ok(html.includes(`data-option="${t.value}"`), `SSR 缺 data-option ${t.value}`);
    assert.ok(html.includes(t.label) && html.includes(t.description));
  }
});

// ---------------------------------------------------------------- 纯函数钉死

test("pDt 校验:空名/非法字符/保留名/合法名(消息机器提取)", () => {
  const msgs = [...helpersBlock.matchAll(/return "([^"]+)";/g)].map((m) => m[1]);
  const tpl = helpersBlock.match(/return `([^`]+)`;/)?.[1];
  assert.ok(tpl, "pDt 应含模板串错误");
  assert.deepEqual(msgs, [
    "Server name is required.",
    "claude-vscode is reserved for the extension itself.",
  ]);
  const invalidTpl = tpl!.replace("${e}", "a b");
  assert.equal(validateServerName(""), msgs[0]);
  assert.equal(validateServerName("a b"), invalidTpl);
  assert.equal(validateServerName("claude-vscode"), msgs[1]);
  assert.equal(validateServerName("ok-name_1"), null);
  // 模板串语义:非法字符集合恰为 ^[a-zA-Z0-9_-]
  assert.ok(
    helpersBlock.includes("/[^a-zA-Z0-9_-]/.test(e)") &&
      componentSource.includes("/[^a-zA-Z0-9_-]/.test(name)"),
    "非法字符正则应逐字一致",
  );
});

test("fDt/Fae/Bae:env/headers 解析与 args 拆分(错误模板机器提取)", () => {
  const errTpls = [...helpersBlock.matchAll(/error: `([^`]+)`/g)].map((m) => m[1]);
  assert.equal(errTpls.length, 2, "fDt/Fae 各一条错误模板");
  const envTpl = errTpls[0];
  const headerTpl = errTpls[1];

  assert.deepEqual(parseEnvLines("A = 1 \nB=2\n\n"), { ok: true, values: ["A=1", "B=2"] });
  assert.deepEqual(parseEnvLines(""), { ok: true, values: [] });
  assert.equal(
    parseEnvLines("A=1\nbad").ok ? null : (parseEnvLines("A=1\nbad") as { error: string }).error,
    envTpl.replace("${i + 1}", "2"),
  );
  assert.deepEqual(parseHeaderLines("X-A: 1\n X-B: 2 \n\n"), {
    ok: true,
    values: ["X-A: 1", "X-B: 2"],
  });
  assert.equal(
    parseHeaderLines(":x").ok ? null : (parseHeaderLines(":x") as { error: string }).error,
    headerTpl.replace("${i + 1}", "1"),
  );
  // 冒号位置 0 视为无键名(indexOf(":") <= 0)
  assert.equal(parseHeaderLines("a:b").ok, true);
  assert.equal(parseHeaderLines("nocolon").ok, false);
  assert.deepEqual(splitArgLines(" -y \n pkg \n\n "), ["-y", "pkg"]);
  assert.deepEqual(splitArgLines(""), []);
});

test("Lt/Ay:bidi 控制字符转义(正则与变换机器提取)", () => {
  const kwMatch = ltBlock.match(/KWt = (\/\[[^\]]+\]\/g);/);
  assert.ok(kwMatch, "行 178733 应为 var KWt = /[\\u061C…]/g;");
  assert.ok(
    componentSource.includes(kwMatch![1]),
    "还原组件应含同字面 bidi 正则",
  );
  const toEsc = (cp: number): string =>
    `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`;
  for (const cp of [0x061c, 0x200e, 0x200f, 0x202a, 0x202e, 0x2066, 0x2069]) {
    const input = `a${String.fromCodePoint(cp)}b`;
    assert.equal(sanitizeBidiControlChars(input), `a${toEsc(cp)}b`);
  }
  assert.equal(sanitizeBidiControlChars("plain"), "plain");
  // Ay 的数组/对象/键名/标量分支
  assert.deepEqual(
    mapStringsDeep([`x${String.fromCodePoint(0x202e)}`, { k: `y${String.fromCodePoint(0x202d)}` }], (s) =>
      s.replace(String.fromCodePoint(0x202e), "!").replace(String.fromCodePoint(0x202d), "?"),
    ),
    ["x!", { k: "y?" }],
  );
  assert.deepEqual(mapStringsDeep({ a: "v" }, (s) => `${s}!`, true), { "a!": "v!" });
  assert.equal(mapStringsDeep(5, (s) => `${s}!`), 5);
});

// ---------------------------------------------------------------- 行为钉死(jsdom)

/** 提交回调记录器:onSubmit 可挂起(deferred)以便断言 busy 中间态 */
function makeRecorder() {
  const calls: Array<{ name: string; scope: string; config: unknown }> = [];
  const busyLog: boolean[] = [];
  const backLog: number[] = [];
  let deferred: { promise: Promise<void>; resolve: () => void; reject: (e: unknown) => void } | null =
    null;
  const props: McpAddServerFormProps = {
    onSubmit: (name, scope, config) => {
      calls.push({ name, scope, config });
      if (!deferred) return Promise.resolve();
      return deferred.promise;
    },
    onBack: () => void backLog.push(backLog.length),
    onBusyChange: (busy) => void busyLog.push(busy),
  };
  return {
    calls,
    busyLog,
    backLog,
    props,
    hang(): { promise: Promise<void>; resolve: () => void; reject: (e: unknown) => void } {
      let resolve!: () => void;
      let reject!: (e: unknown) => void;
      const promise = new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      deferred = { promise, resolve, reject };
      return deferred;
    },
  };
}

type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  recorder: ReturnType<typeof makeRecorder>;
};

function mountForm(recorder: ReturnType<typeof makeRecorder>): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(McpAddServerForm, recorder.props));
  });
  return { root, container, recorder };
}

function teardown(m: Mount): void {
  act(() => {
    m.root.unmount();
  });
  m.container.remove();
}

/** 受控输入:原生 setter 绕过 React 值跟踪后派发 input 事件 */
function typeInto(m: Mount, id: string, value: string): void {
  const el = m.container.querySelector(`#${id}`) as HTMLInputElement | HTMLTextAreaElement;
  assert.ok(el, `缺输入控件 #${id}`);
  const proto =
    el instanceof window.HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

function clickOption(m: Mount, option: string): void {
  const btn = m.container.querySelector(`[data-option="${option}"]`);
  assert.ok(btn, `缺选项按钮 data-option=${option}`);
  act(() => {
    btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

/** 提交点击:同步 act(校验/setBusy 都在 handleSubmit 首个 await 之前同步发生)。
 *  勿改成 async act——本环境 async act 会毒化同一挂载上后续所有状态更新(2026-12-05
 *  消融审计实证:全同步 act 链 17 项行为全对,首个 async act 之后的更新一律不提交)。 */
function clickSubmit(m: Mount): void {
  const btn = m.container.querySelector(`.${stylesIHCQeQ.primaryButton}`);
  assert.ok(btn, "缺提交按钮");
  act(() => {
    btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

function errorText(m: Mount): string | null {
  const el = m.container.querySelector(`.${stylesIHCQeQ.errorMessage}`);
  return el ? (el.textContent ?? "") : null;
}

function submitButton(m: Mount): HTMLButtonElement {
  return m.container.querySelector(`.${stylesIHCQeQ.primaryButton}`) as HTMLButtonElement;
}

const NOOP_PROPS: McpAddServerFormProps = {
  onSubmit: () => Promise.resolve(),
  onBack: () => {},
  onBusyChange: () => {},
};

test("校验序:空名 → 非法名 → 保留名 → 空 command → 坏 env 行,均不触发 onSubmit/busy", async () => {
  const rec = makeRecorder();
  const m = mountForm(rec);
  try {
    // 空名
    clickSubmit(m);
    assert.equal(errorText(m), "Server name is required.");
    assert.equal(rec.calls.length, 0);
    assert.deepEqual(rec.busyLog, []);
    assert.equal(errorText(m), validateServerName(""));

    // 非法名
    typeInto(m, "mcp-add-name", "a b");
    clickSubmit(m);
    assert.equal(
      errorText(m),
      "Invalid name a b. Names can only contain letters, numbers, hyphens, and underscores.",
    );
    assert.equal(rec.calls.length, 0);

    // 保留名
    typeInto(m, "mcp-add-name", "claude-vscode");
    clickSubmit(m);
    assert.equal(errorText(m), "claude-vscode is reserved for the extension itself.");
    assert.equal(rec.calls.length, 0);

    // 合法名 + 空 command(stdio 初始 transport)
    typeInto(m, "mcp-add-name", "my-server");
    clickSubmit(m);
    assert.equal(errorText(m), "Command is required.");
    assert.equal(rec.calls.length, 0);
    assert.deepEqual(rec.busyLog, []);

    // 坏 env 行:第 2 行无 KEY=value
    typeInto(m, "mcp-add-command", "node");
    typeInto(m, "mcp-add-env", "A=1\nbad");
    clickSubmit(m);
    assert.equal(
      errorText(m),
      "Environment variables must be KEY=value (line 2).",
    );
    assert.equal(rec.calls.length, 0);
    assert.deepEqual(rec.busyLog, []);
  } finally {
    teardown(m);
  }
});

test("stdio 提交:trim/args/env 解析入 config;busy 期间按钮禁用文案 Adding…;完成复位", async () => {
  const rec = makeRecorder();
  const m = mountForm(rec);
  try {
    const d = rec.hang();
    typeInto(m, "mcp-add-name", "  my-server  ");
    typeInto(m, "mcp-add-command", " node ");
    typeInto(m, "mcp-add-args", " -y \n pkg \n\n ");
    typeInto(m, "mcp-add-env", " A = 1 \nB=2\n ");
    clickSubmit(m);

    // 挂起中:busy 上报 true、按钮禁用、文案 Adding…、返回按钮禁用
    assert.deepEqual(rec.busyLog, [true]);
    assert.equal(submitButton(m).textContent, "Adding…");
    assert.equal(submitButton(m).disabled, true);
    const backBtn = m.container.querySelector(`.${stylesIHCQeQ.backButton}`) as HTMLButtonElement;
    assert.equal(backBtn.disabled, true);
    assert.equal(rec.calls.length, 1);
    assert.deepEqual(rec.calls[0], {
      name: "my-server",
      scope: "local",
      config: { transport: "stdio", command: "node", args: ["-y", "pkg"], env: ["A=1", "B=2"] },
    });

    await act(async () => {
      d.resolve();
      await d.promise;
    });
    assert.deepEqual(rec.busyLog, [true, false]);
    assert.equal(submitButton(m).textContent, "Add server");
    assert.equal(submitButton(m).disabled, false);
    assert.equal(backBtn.disabled, false);
    assert.equal(errorText(m), null, "成功不应落错误条");
    assert.deepEqual(rec.backLog, [], "成功路径不应回调 onBack");
  } finally {
    teardown(m);
  }
});

test("transport/scope 切换:http 分支换字段、headers 整行保留、scope=user 入参", async () => {
  const rec = makeRecorder();
  const m = mountForm(rec);
  try {
    clickOption(m, "http");
    // stdio 字段退场,远程字段进场(组件源码/锚点均有条件渲染)
    assert.ok(anchor.includes('r === "stdio"'), "锚点应有 transport 条件渲染");
    assert.ok(!m.container.querySelector("#mcp-add-command"), "http 下不应有 command");
    assert.ok(m.container.querySelector("#mcp-add-url"), "http 下应有 url");
    // url 输入框 placeholder(远程分支)
    const urlPlaceholder = [...anchor.matchAll(/placeholder: "([^"]+)"/g)].map((mm) => mm[1])[2];
    assert.equal(
      (m.container.querySelector("#mcp-add-url") as HTMLInputElement).placeholder,
      urlPlaceholder,
    );
    // 远程字段标签(锚点机器提取:htmlFor 与 children 成对;取捕获组 [1]/[2])
    const remotePairs = [
      ...anchor.matchAll(/htmlFor: "([^"]+)",\s*\n\s*children: "([^"]+)"/g),
    ]
      .slice(4)
      .map((m) => [m[1], m[2]] as const);
    for (const [id, label] of remotePairs) {
      const labelEl = m.container.querySelector(`label[for="${id}"]`);
      assert.ok(labelEl, `http 下缺 label[for=${id}]`);
      assert.equal(labelEl!.textContent, label);
    }

    // 空 url 校验
    typeInto(m, "mcp-add-name", "srv");
    clickSubmit(m);
    assert.equal(errorText(m), "URL is required.");
    assert.equal(rec.calls.length, 0);

    // 坏 headers 行:冒号位置 0
    typeInto(m, "mcp-add-url", " https://example.com/mcp ");
    typeInto(m, "mcp-add-headers", ":bad");
    clickSubmit(m);
    assert.equal(errorText(m), 'Headers must be "Header-Name: value" (line 1).');
    assert.equal(rec.calls.length, 0);

    // 合法提交,scope 切 user
    typeInto(m, "mcp-add-headers", "X-A: 1\n X-B: 2 \n\n");
    clickOption(m, "user");
    clickSubmit(m);
    assert.equal(rec.calls.length, 1);
    assert.deepEqual(rec.calls[0], {
      name: "srv",
      scope: "user",
      config: {
        transport: "http",
        url: "https://example.com/mcp",
        headers: ["X-A: 1", "X-B: 2"],
      },
    });
  } finally {
    teardown(m);
  }
});

test("提交失败:Error 落 message;非 Error 落固定文案(锚点提取);busy 复位", async () => {
  const fallback = anchor.match(/instanceof Error \? D\.message : "([^"]+)"/)?.[1];
  assert.equal(fallback, "Failed to add server");

  // 两个失败周期拆成独立挂载:每挂载只允许一次 async act(async act 会毒化后续更新,见 clickSubmit 注释)
  async function rejectCycle(mountErr: unknown, expectMsg: string): Promise<void> {
    const rec = makeRecorder();
    const m = mountForm(rec);
    try {
      const d = rec.hang();
      typeInto(m, "mcp-add-name", "srv");
      typeInto(m, "mcp-add-command", "node");
      clickSubmit(m);
      assert.deepEqual(rec.busyLog, [true], "提交后应立即置 busy");
      // 注意:勿 await d.promise——d 被 reject 时测试会直接吃下同一个 rejection(原实现踩坑)
      await act(async () => {
        d.reject(mountErr);
        await new Promise((r) => setTimeout(r, 0));
      });
      assert.equal(errorText(m), expectMsg);
      assert.deepEqual(rec.busyLog, [true, false]);
      assert.equal(submitButton(m).textContent, "Add server");
      assert.equal(rec.calls.length, 1);
    } finally {
      teardown(m);
    }
  }

  // Error 兜底:落 message
  await rejectCycle(new Error("boom"), "boom");
  // 非 Error 兜底:落固定文案(原版 catch D instanceof Error ? D.message : 兜底文案)
  await rejectCycle("not-an-error", "Failed to add server");
});

test("返回按钮与 scope=project 警告条", async () => {
  const rec = makeRecorder();
  const m = mountForm(rec);
  try {
    const backBtn = m.container.querySelector(`.${stylesIHCQeQ.backButton}`) as HTMLButtonElement;
    act(() => {
      backBtn.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    assert.deepEqual(rec.backLog, [0], "返回按钮应回调 onBack");

    assert.ok(!m.container.querySelector(`.${stylesIHCQeQ.scopeWarning}`), "local 初始无警告条");
    clickOption(m, "project");
    const warn = m.container.querySelector(`.${stylesIHCQeQ.scopeWarning}`);
    assert.ok(warn, "project 应挂警告条");
    const warningText = anchor.match(/scopeWarning,\s*\n\s*children:\s*\n\s*"([^"]+)"/)?.[1];
    assert.ok(warningText && (warn!.textContent ?? "").includes(warningText));
  } finally {
    teardown(m);
  }
});

test("错误文案经 Lt 清洗后渲染(纯 ASCII 恒等,还原侧直接调用 sanitizeBidiControlChars)", () => {
  // 还原组件源码在错误条处调用 Lt 等价物
  assert.ok(
    componentSource.includes("sanitizeBidiControlChars(error)"),
    "错误条应经 sanitizeBidiControlChars(原 Lt(C))",
  );
  assert.ok(anchor.includes("children: Lt(C)"), "锚点错误条应为 children: Lt(C)");
  // NOOP_PROPS 只为类型完整性留底,无行为
  assert.equal(typeof NOOP_PROPS.onSubmit, "function");
});

test("stripJsonComments 与 parseMcpServerJson：保护字符串内部斜杠、识别 type:sse、CLI 与 URL", () => {
  const raw = `
    // 顶部注释
    {
      /* 块级注释 */
      "mcpServers": {
        "my-sse": {
          "type": "sse",
          "url": "https://example.com/path//keep/*ok*/",
          "headers": { "Authorization": "Bearer abc==123" }
        }
      }
    }
  `;
  const clean = stripJsonComments(raw);
  assert.ok(!clean.includes("顶部注释") && !clean.includes("块级注释"), "应剥离外部注释");
  assert.ok(clean.includes("https://example.com/path//keep/*ok*/"), "应保护字符串内部的 // 与 /* */");

  const parsedSse = parseMcpServerJson(raw);
  assert.equal(parsedSse.ok, true);
  if (parsedSse.ok) {
    assert.equal(parsedSse.name, "my-sse");
    assert.equal(parsedSse.transport, "sse");
    assert.equal(parsedSse.url, "https://example.com/path//keep/*ok*/");
    assert.deepEqual(parsedSse.headers, ["Authorization: Bearer abc==123"]);
  }

  const parsedCli = parseMcpServerJson("npx -y @modelcontextprotocol/server-fetch");
  assert.equal(parsedCli.ok, true);
  if (parsedCli.ok) {
    assert.equal(parsedCli.name, "fetch");
    assert.equal(parsedCli.transport, "stdio");
    assert.equal(parsedCli.command, "npx");
    assert.deepEqual(parsedCli.args, ["-y", "@modelcontextprotocol/server-fetch"]);
  }

  const parsedUrl = parseMcpServerJson("https://mcp.example.com/sse");
  assert.equal(parsedUrl.ok, true);
  if (parsedUrl.ok) {
    assert.equal(parsedUrl.transport, "http");
    assert.equal(parsedUrl.url, "https://mcp.example.com/sse");
  }

  // 边界防崩溃：JSON 根节点为数组或单键值为 null 时返回结构化错误而非 TypeError
  assert.equal(parseMcpServerJson("[]").ok, false);
  assert.equal(parseMcpServerJson('{"foo": null}').ok, false);
  assert.equal(parseMcpServerJson('{"mcpServers": {"foo": null}}').ok, false);
});
