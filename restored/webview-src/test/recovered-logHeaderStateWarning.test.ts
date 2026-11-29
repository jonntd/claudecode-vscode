/**
 * recovered-logHeaderStateWarning.test —— 语义钉死:logHeaderStateWarning
 * (原 dA @271243-271248,restored/webview/index.pretty.js;出厂压缩真身
 * webview/index.js:`function dA(e,t,n){let[i]=B(()=>fIt(_g));Z(()=>{i(e,t,n)},[i,e,t,n])}`)。
 *
 * 钉死点(真实 React 18 createRoot+act 驱动 hook,sink 即 ../announce 共享播报队列):
 *   1. 首调 state=false 静默 —— reporter 基线原版 !1(首 false 是 no-op)。
 *   2. false→true 转换 → effect 重跑 → sink=pushErrorLog(=../announce/announce)
 *      → warn 文逐字直通队列;队列空且无定时器时立即写 live region(announcementText)。
 *   3. 同态重渲(true→true,含换文)→ effect 依赖 [report,state,warnMessage,okMessage]
 *      虽重跑,reporter 同态去重不入队;同时证明 useState 惰性初始化器只跑一次
 *      (若每次渲染新建 reporter(基线复位 !1),true 重渲会误播 warn)。
 *   4. true→false → 播 ok 文,逐字入队。
 *   5. reporter 随组件实例建立(原 let[i]=B(...) 在组件体内):两实例并发转 true
 *      各自播报 —— 若实现成模块级单例,第二实例会被第一实例的基线吞掉。
 *   6. 重挂载新实例:首调 false 重新静默(基线不跨实例残留)。
 *
 * 队列/文本为全局单例,每用例 resetAnnounce 前后归零;hold 冻结泵让后续消息积压
 * 队列里逐字断言(与 announce.test.ts 同法)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import {
  announcementText,
  clearAnnouncements,
  holdAnnouncements,
  releaseAnnouncements,
  __announcementQueue,
} from "../announce";
import { logHeaderStateWarning } from "../components/recovered/logHeaderStateWarning";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 直通字面量(逐字断言 reporter→sink→队列不加工) */
const WARN = "Header state warning 告警文 A";
const OK = "Header state recovered 恢复文 A";
const WARN2 = "Header state warning 告警文 B";
const OK2 = "Header state recovered 恢复文 B";

/** 挂 harness:logHeaderStateWarning(state, warn, ok) 按原调用点形制 statement 调用 */
type HarnessProps = { state: boolean; warn: string; ok: string };
function Harness(props: HarnessProps): null {
  logHeaderStateWarning(props.state, props.warn, props.ok);
  return null;
}

type Handle = ReturnType<typeof createRoot>;
function mountHarness(props: HarnessProps): { root: Handle; container: HTMLDivElement } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(createElement(Harness, props));
  });
  return { root, container };
}

function update(root: Handle, props: HarnessProps): void {
  act(() => {
    root.render(createElement(Harness, props));
  });
}

function teardown(root: Handle, container: HTMLDivElement): void {
  act(() => {
    root.unmount();
  });
  container.remove();
}

/** 播报全局单例归零(先解除 hold,再清队列杀泵,最后清 live region 文本) */
function resetAnnounce(): void {
  releaseAnnouncements();
  clearAnnouncements();
  announcementText.value = "";
}

test("dA:首调 false 静默;false→true 播 warn;同态重渲(含换文)静默;true→false 播 ok", () => {
  resetAnnounce();
  const a = mountHarness({ state: false, warn: WARN, ok: OK });
  try {
    // 1. 首调 false:reporter 基线 !1 → 静默(不建定时器、不入队、不写 live region)
    assert.equal(announcementText.value, "");
    assert.deepEqual([...__announcementQueue()], []);

    // 2. false→true:warn 文逐字直通,泵立即写入 live region
    update(a.root, { state: true, warn: WARN, ok: OK });
    assert.equal(announcementText.value, WARN);
    assert.deepEqual([...__announcementQueue()], []);
    holdAnnouncements(); // 冻结泵:后续播报积压队列,便于逐条断言

    // 3. 同态重渲(同文):effect 重跑但 reporter 同态去重;同时钉死 report
    //    工厂只跑一次 —— 若重建 reporter(基线复位 false)会误播 WARN
    update(a.root, { state: true, warn: WARN, ok: OK });
    assert.deepEqual([...__announcementQueue()], []);
    assert.equal(announcementText.value, WARN);

    // 同态换文(state 未变):仍静默
    update(a.root, { state: true, warn: WARN2, ok: OK2 });
    assert.deepEqual([...__announcementQueue()], []);
    assert.equal(announcementText.value, WARN);

    // 4. true→false:ok 文逐字入队;live region 仍停在被 hold 前的 WARN
    update(a.root, { state: false, warn: WARN2, ok: OK2 });
    assert.deepEqual([...__announcementQueue()], [OK2]);
    assert.equal(announcementText.value, WARN);
  } finally {
    resetAnnounce();
    teardown(a.root, a.container);
  }
});

test("dA:reporter 随组件实例建立 —— 两实例并发转 true 各自播报,不共享基线", () => {
  resetAnnounce();
  const a = mountHarness({ state: false, warn: WARN, ok: OK });
  const b = mountHarness({ state: false, warn: WARN2, ok: OK2 });
  try {
    // 两实例首调 false 各自静默
    assert.deepEqual([...__announcementQueue()], []);
    assert.equal(announcementText.value, "");

    // A 转 true(未 hold)→ 队列空无表 → WARN 立即写 live region
    update(a.root, { state: true, warn: WARN, ok: OK });
    assert.equal(announcementText.value, WARN);
    assert.deepEqual([...__announcementQueue()], []);
    holdAnnouncements(); // 冻结泵:B 的播报将积压队列

    // 5. B 转 true:B 是新实例,自身基线 !1=false → WARN2 也播(积压队列)。
    //    若 report 是模块级单例,B 会被 A 的 true 基线吞掉 → 队列为空
    update(b.root, { state: true, warn: WARN2, ok: OK2 });
    assert.deepEqual([...__announcementQueue()], [WARN2]);
    assert.equal(announcementText.value, WARN); // hold 期间 pump 不消费,live region 停在 WARN
  } finally {
    resetAnnounce();
    teardown(a.root, a.container);
    teardown(b.root, b.container);
  }
});

test("dA:重挂载新实例首调 false 重新静默(基线不跨实例残留)", () => {
  resetAnnounce();
  const a = mountHarness({ state: false, warn: WARN, ok: OK });
  update(a.root, { state: true, warn: WARN, ok: OK });
  holdAnnouncements();
  update(a.root, { state: false, warn: WARN, ok: OK }); // 基线归 false
  releaseAnnouncements();
  teardown(a.root, a.container);
  resetAnnounce();
  try {
    // 6. 全新实例:首调 false 再次静默(若基线跨实例残留为 true 会误播 ok 文)
    const b = mountHarness({ state: false, warn: WARN, ok: OK });
    teardown(b.root, b.container);
    assert.equal(announcementText.value, "");
    assert.deepEqual([...__announcementQueue()], []);
  } finally {
    resetAnnounce();
  }
});
