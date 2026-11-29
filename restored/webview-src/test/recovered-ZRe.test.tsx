/**
 * recovered-ZRe.test —— 语义钉死:ZRe 波浪分隔条(原 ZRe @
 * restored/webview/index.pretty.js 303362-303425)。
 *
 * 期望值全部机器提取自原版(与 recovered-MilestoneToastPopover.test 同法):
 *   - 类名取自 rC 样式块(303352-303360)→ 哈希 VBlAgQ(7 键全 _VBlAgQ 后缀)
 *   - matchMedia 查询串取自 oFn(303361)
 *   - ZRe 函数体原文取自 303362-303425,钉死 props 解构/key 字面量/
 *     template className 形状
 *   - stylesVBlAgQ(restored/webview-src/styles.ts)与提取表 deep-equal
 * 运行方式与 scripts/run-tests.mjs 的 webview 测试门一致:
 * esbuild 打包(jsx automatic)后 node --test。
 * 全部期望值运行时机器提取,文件内无手抄的类名/查询串字面量。
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import "./setup";
import { ZRe } from "../components/ZRe";
import { stylesVBlAgQ } from "../styles";

/** React 18 act 需要显式声明测试环境(effect 副作用钉死用) */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 从 cwd 向上逐级找仓库文件(独立运行与套门均以仓库根或子目录为 cwd) */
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

/** 机器提取:rC 样式块(原 303352-303360)key→类名 表 */
function originalRC(): Record<string, string> {
  const block = prettyLines().slice(303351, 303360).join("\n");
  assert.match(block, /^var rC = \{/, "锚点行 303352 必须是 var rC = {");
  const map: Record<string, string> = {};
  for (const m of block.matchAll(/(\w+): "([^"]+)"/g)) map[m[1]] = m[2];
  assert.equal(
    Object.keys(map).length,
    7,
    "rC 必须恰有 7 个类名(divider/label/short/openable/open/full/wave)",
  );
  for (const v of Object.values(map)) assert.match(v, /_VBlAgQ$/, "rC 7 键全 _VBlAgQ 后缀");
  return map;
}

/** 机器提取:oFn(原 303361)matchMedia 查询串 */
function originalOFn(): string {
  const line = prettyLines()[303360];
  assert.match(
    line,
    /^var oFn = "\(max-width: 330px\)";$/,
    "锚点行 303361 必须是 var oFn = \"(max-width: 330px)\";",
  );
  return line.match(/"([^"]+)"/)![1];
}

/** 机器提取:ZRe 函数体原文(原 303362-303425) */
function originalZReBlock(): string {
  const block = prettyLines().slice(303361, 303425).join("\n");
  assert.match(
    block,
    /^function ZRe\(\{ children: e, shortLabel: t, openable: n = !1 \}\) \{/,
    "锚点行 303362 必须是 function ZRe({ children: e, shortLabel: t, openable: n = !1 }) {",
  );
  return block;
}

const rC = originalRC();
const oFn = originalOFn();
const zReBlock = originalZReBlock();

test("rC 样式模块 7 键与 styles.ts stylesVBlAgQ 逐字一致", () => {
  assert.deepEqual(stylesVBlAgQ, rC);
});

test("原版锚点形状:oFn 查询串与 ZRe 函数体关键行为字面量", () => {
  assert.equal(oFn, "(max-width: 330px)");
  assert.ok(zReBlock.includes("window.matchMedia(oFn)"), "effect 内用 oFn 建 MediaQueryList");
  assert.ok(zReBlock.includes("new ResizeObserver(h)"), "溢出检测挂 ResizeObserver");
  assert.ok(
    zReBlock.includes('d.key === "Enter" || d.key === " "'),
    "键盘 Enter|Space 翻转",
  );
  assert.ok(
    zReBlock.includes("window.getSelection()?.isCollapsed === !1"),
    "文本选区非空时点击不翻转(c)",
  );
});

/** 原版折叠态 template className 的求值(原 303391:label + 空 + 空) */
const collapsedLabelClass = `${rC.label} ${""} ${""}`;

test("折叠态:div.divider 内两个 span.wave 夹 span.label,无 openable/open/full/short", () => {
  const html = renderToStaticMarkup(createElement(ZRe, { children: "正文" }));
  const expected =
    `<div class="${rC.divider}">` +
    `<span class="${rC.wave}"></span>` +
    `<span class="${collapsedLabelClass}">正文</span>` +
    `<span class="${rC.wave}"></span>` +
    `</div>`;
  assert.equal(html, expected);
});

test("openable 但未展开(静态首帧):仍折叠态,不挂 role=button/tabIndex", () => {
  // 原版调用点 @305852 即此形状(slashCommandResult 单行非 error);
  // 溢出检测在 effect 中(renderToStaticMarkup 不执行),首帧必为折叠态
  const html = renderToStaticMarkup(
    createElement(ZRe, { openable: true, children: "Switched to opusplan" }),
  );
  assert.ok(html.includes(`class="${collapsedLabelClass}"`), "首帧无 openable_VBlAgQ");
  assert.ok(!html.includes("role="), "未溢出前 label 不升级按钮");
  assert.ok(html.includes("Switched to opusplan"), "children 原文直出");
});

test("shortLabel 且未展开:children 分裂为 span.full(原文)+span.short(短文案)", () => {
  const html = renderToStaticMarkup(
    createElement(ZRe, { shortLabel: "Switched model", children: "Switched to opusplan" }),
  );
  const expected =
    `<span class="${collapsedLabelClass}">` +
    `<span class="${rC.full}">Switched to opusplan</span>` +
    `<span class="${rC.short}">Switched model</span>` +
    `</span>`;
  assert.ok(html.includes(expected), "full_VBlAgQ(原文)在前 + short_VBlAgQ(短文案)在后");
  assert.ok(html.includes(`class="${rC.divider}"`), "根仍为 divider");
});

/* ------------------------------------------------------------------ */
/* effect 副作用钉死(原 303377-303389)——createRoot+act 真跑 effect,      */
/* 防止"对拍原版原文全绿但还原组件缺副作用"的回归(复审实曾发生:          */
/* p.observe(d)/u.addEventListener("change",h) 丢失)                     */
/* ------------------------------------------------------------------ */

/** jsdom 无 ResizeObserver/matchMedia 可控性,测试内装桩并在 finally 还原 */
function installStubs(): {
  roInstances: Array<{ observed: Element[]; disconnected: boolean; fire: () => void }>;
  mqlListeners: Array<() => void>;
  setMatches: (v: boolean) => void;
  restore: () => void;
} {
  const roInstances: Array<{ observed: Element[]; disconnected: boolean; fire: () => void }> = [];
  class ROStub {
    cb: () => void;
    observed: Element[] = [];
    disconnected = false;
    constructor(cb: () => void) {
      this.cb = cb;
      roInstances.push(this);
    }
    fire(): void {
      this.cb();
    }
    observe(el: Element): void {
      this.observed.push(el);
    }
    unobserve(_el: Element): void {}
    disconnect(): void {
      this.disconnected = true;
    }
  }
  const mqlListeners: Array<() => void> = [];
  const mqlStub = {
    media: oFn,
    matches: false,
    addEventListener(type: string, cb: () => void): void {
      assert.equal(type, "change", "MQL 监听的事件类型必须是 change");
      mqlListeners.push(cb);
    },
    removeEventListener(type: string, cb: () => void): void {
      const i = mqlListeners.indexOf(cb);
      if (i >= 0) mqlListeners.splice(i, 1);
    },
  };
  const win = window as unknown as { matchMedia: unknown };
  const prevMM = win.matchMedia;
  const prevRO = (globalThis as Record<string, unknown>).ResizeObserver;
  win.matchMedia = (q: string) => {
    assert.equal(q, oFn, "matchMedia 用的正是原 oFn 查询串(303361)");
    return mqlStub as unknown as MediaQueryList;
  };
  (globalThis as Record<string, unknown>).ResizeObserver = ROStub;
  // jsdom 的 Range 不实现 getBoundingClientRect(真浏览器有);桩为 0 宽 →
  // 宽度判定恒 false,翻转只走 l&&matches 路径,与本组件 jsdom 测试无关
  const doc = document as unknown as { createRange: () => unknown };
  const prevCreateRange = doc.createRange;
  doc.createRange = () => ({
    selectNodeContents: () => {},
    getBoundingClientRect: () => ({ width: 0 }),
  });
  return {
    roInstances,
    mqlListeners,
    setMatches: (v: boolean) => (mqlStub.matches = v),
    restore: () => {
      win.matchMedia = prevMM;
      (globalThis as Record<string, unknown>).ResizeObserver = prevRO;
      doc.createRange = prevCreateRange;
    },
  };
}

function mountZRe(props: { children: string; shortLabel?: string; openable?: boolean }): {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
} {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(ZRe, props));
  });
  return { root, container };
}

function teardown(
  m: ReturnType<typeof mountZRe> | undefined,
  s: ReturnType<typeof installStubs>,
): void {
  if (m) {
    act(() => {
      m.root.unmount();
    });
    m.container.remove();
  }
  s.restore();
}

test("effect 副作用 1:1(原 303382-303384):openable 时 p.observe(label) 且 MQL change 监听已挂", () => {
  const s = installStubs();
  let m: ReturnType<typeof mountZRe> | undefined;
  try {
    m = mountZRe({ children: "正文", openable: true });
    assert.equal(s.roInstances.length, 1, "恰挂一个 ResizeObserver");
    const label = m.container.querySelector(`span[class^="${rC.label}"]`);
    assert.ok(label, "label span 存在");
    assert.equal(
      s.roInstances[0].observed[0],
      label,
      "observe 的正是 label span(缺此副作用则溢出检测只跑挂载时一次)",
    );
    assert.equal(s.mqlListeners.length, 1, "MQL change 监听已挂");
    // matches=false 且初始未溢出 → 仍折叠态
    assert.ok(!m.container.innerHTML.includes(`class="${rC.openable}`), "未翻转前仍折叠");
  } finally {
    teardown(m, s);
  }
});

test("非 openable 时 effect 早退(原 303379):不挂 ResizeObserver/不监听 change", () => {
  const s = installStubs();
  let m: ReturnType<typeof mountZRe> | undefined;
  try {
    m = mountZRe({ children: "正文" });
    assert.equal(s.roInstances.length, 0, "非 openable 不建 ResizeObserver");
    assert.equal(s.mqlListeners.length, 0, "非 openable 不挂 change 监听");
  } finally {
    teardown(m, s);
  }
});

test("effect 清理 1:1(原 303385-303388):unmount 后 p.disconnect() 且 change 监听摘除", () => {
  const s = installStubs();
  const m = mountZRe({ children: "正文", openable: true });
  assert.equal(s.roInstances.length, 1);
  assert.equal(s.mqlListeners.length, 1);
  act(() => {
    m.root.unmount();
  });
  m.container.remove();
  assert.equal(s.roInstances[0].disconnected, true, "清理调用 p.disconnect()");
  assert.equal(s.mqlListeners.length, 0, "清理调用 u.removeEventListener('change',h)");
  s.restore();
});

test("回归钉死:MQL change 触发重评(缺 observe/addEventListener 副作用时此链路断裂)", () => {
  const s = installStubs();
  let m: ReturnType<typeof mountZRe> | undefined;
  try {
    // l = shortLabel !== void 0 → true;matches=false 时 h() 不翻转
    m = mountZRe({ children: "Switched to opusplan", shortLabel: "Switched model", openable: true });
    const labelBefore = m.container.querySelector('span[role="button"]');
    assert.equal(labelBefore, null, "matches=false:折叠态,无 role=button");
    assert.ok(m.container.innerHTML.includes(`class="${rC.full}"`), "full/short 分裂仍在");
    // 跨 330px 断点(u.matches=true)→ change 触发 h() → l&&matches → r(true) → o 翻转
    s.setMatches(true);
    act(() => {
      s.mqlListeners[0]();
    });
    const label = m.container.querySelector('span[role="button"]');
    assert.ok(label, "翻转后 label 升级 role=button(addEventListener 缺失时永不到达)");
    assert.ok(
      (label as Element).className.includes(rC.openable),
      "className 追加 openable_VBlAgQ",
    );
    assert.ok(!(label as Element).className.includes(rC.open), "s 仍 false → 无 open 类");
    assert.equal((label as Element).getAttribute("aria-expanded"), "false", "s 仍 false → aria-expanded=false");
    // o 翻转不影响 s:full/short 分裂仍在(t && !s 控制分裂,o 只升级按钮)
    assert.ok(m.container.innerHTML.includes(`class="${rC.full}"`), "o 翻转后分裂仍在");
    assert.ok(m.container.innerHTML.includes(`class="${rC.short}"`), "短文案仍在");
  } finally {
    teardown(m, s);
  }
});
