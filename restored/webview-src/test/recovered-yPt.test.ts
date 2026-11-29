/**
 * recovered-yPt.test —— 语义钉死:yPt 占位(原 yPt @ restored/webview/
 * index.pretty.js 294888-294913;294914-294915 为其后的 Ae() @188 /
 * jg() @8900,打包基础设施不转写)。
 *
 * ⚠️ 麦克风组件,双层禁用纪律(同 xPt):组件本体是占位(level 恒按 0,
 * 不还原响应式电平显示)。本测试钉死占位契约本身:
 *   1. svg 外壳逐字:width/height=20, viewBox="0 0 20 20",
 *      class=bars_ggD7EQ(原 bPt @294879), aria-hidden="true";
 *   2. 禁用态三柱:height=4(vPt 下限)、y=8(垂直居中)、x=0/8/16
 *      (fle+_Pt=8 步进,WMn=0 起点)、rx=2(fle/2)、fill=currentColor
 *      —— 与原版 level=0 渲染逐字一致(原公式 o = vPt+(zMn-vPt)*t*n,
 *      t=0 → o=vPt=4 恒成立,与 dRe=[0.6,1,0.75] 无关);
 *   3. level 不被消费:.value 以抛错 getter 证明从未读取;
 *      {value:0} / {value:0.87} / 抛错 getter 三者输出逐字一致(无响应式);
 *   4. useSignals(原 Dt @294889)在渲染体首行无条件调用(hook 顺序保持)
 *      —— act 内挂载成功即覆盖。
 *
 * 运行方式与 scripts/run-tests.mjs 第 3 步同法(esbuild jsx automatic 打包后
 * node --test);本文件为单文件范围运行,非全量门禁。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { yPt } from "../components/recovered/yPt";

// act() 环境旗标(与 recovered-DMt/GMn/Popover 等测试同法,消 act 告警)
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

type YPtProps = Parameters<typeof yPt>[0];

/** 抛错 getter —— 证明 level.value 在禁用纪律下从未被读取 */
function hostileLevel(): YPtProps["level"] {
  return {
    get value(): number {
      throw new Error("level.value must not be read under disable discipline");
    },
  };
}

function mount(props: YPtProps): string {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(yPt, props));
  });
  const html = container.innerHTML;
  act(() => {
    root.unmount();
  });
  container.remove();
  return html;
}

/** 原版 level=0 分支的逐字期望(公式手工展开:三柱均 o=4,y=8,x=0/8/16) */
const EXPECTED =
  `<svg width="20" height="20" viewBox="0 0 20 20" class="bars_ggD7EQ" aria-hidden="true">` +
  `<rect x="0" y="8" width="4" height="4" rx="2" fill="currentColor"></rect>` +
  `<rect x="8" y="8" width="4" height="4" rx="2" fill="currentColor"></rect>` +
  `<rect x="16" y="8" width="4" height="4" rx="2" fill="currentColor"></rect>` +
  `</svg>`;

test("禁用态精确快照:level={value:0} 渲染与原版 level=0 逐字一致", () => {
  const html = mount({ level: { value: 0 } });
  assert.equal(html, EXPECTED);
});

test("level 不被消费:{value:0.87} 与 {value:0} 输出逐字一致(无响应式电平)", () => {
  const html = mount({ level: { value: 0.87 } });
  assert.equal(html, EXPECTED);
});

test("level 不被消费:.value 抛错 getter 从未被读取,渲染照常", () => {
  const html = mount({ level: hostileLevel() });
  assert.equal(html, EXPECTED);
});

test("svg 外壳属性逐字:20×20、viewBox 0 0 20 20、bars_ggD7EQ、aria-hidden", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(yPt, { level: { value: 0 } }));
  });
  const svg = container.querySelector("svg");
  assert.ok(svg, "应渲染 svg 根");
  assert.equal(svg.getAttribute("width"), "20"); // 原 AA=20
  assert.equal(svg.getAttribute("height"), "20"); // 原 AA=20
  assert.equal(svg.getAttribute("viewBox"), "0 0 20 20"); // 原 `0 0 ${AA} ${AA}`
  assert.equal(svg.getAttribute("class"), "bars_ggD7EQ"); // 原 bPt.bars
  assert.equal(svg.getAttribute("aria-hidden"), "true");
  act(() => {
    root.unmount();
  });
  container.remove();
});

test("三柱几何:vPt 下限 4、垂直居中 y=8、fle+_Pt 步进 x=0/8/16、rx=2", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(yPt, { level: { value: 0 } }));
  });
  const rects = container.querySelectorAll("rect");
  assert.equal(rects.length, 3); // 原 dRe.length
  assert.deepEqual(
    [...rects].map((r) => r.getAttribute("x")),
    ["0", "8", "16"], // 原 WMn + i*(fle+_Pt),WMn=0、fle+_Pt=8
  );
  for (const r of [...rects]) {
    assert.equal(r.getAttribute("width"), "4"); // 原 fle
    assert.equal(r.getAttribute("height"), "4"); // 原 o = vPt + (zMn-vPt)*0*n = vPt
    assert.equal(r.getAttribute("y"), "8"); // 原 (AA-o)/2 = 8
    assert.equal(r.getAttribute("rx"), "2"); // 原 fle/2
    assert.equal(r.getAttribute("fill"), "currentColor");
  }
  act(() => {
    root.unmount();
  });
  container.remove();
});
