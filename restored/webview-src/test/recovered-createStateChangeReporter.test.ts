/**
 * recovered-createStateChangeReporter.test —— createStateChangeReporter 语义钉死(原 fIt @271055-271061)。
 *
 * 钉死点(逐字对齐原版 `let t=!1;return function(i,o,r){if(i===t)return;t=i,e(i?o:r)}`):
 *   1. 初值 previous = !1:首次以 false 调用是静默 no-op(原版特性;还原产物 build@241893
 *      的 `let previous;`(undefined)首调 false 会播 ok 文,属失真)。
 *   2. true 首调 → sink(warnMessage);false→true 转换 → 再播 warn。
 *   3. true→false 转换 → sink(okMessage)。
 *   4. 同态重调(true→true / false→false)不播报。
 *   5. sink 收到逐字字符串(不 trim —— trim 在 _g/announce,不在本工厂)。
 *   6. 真实调用点 dA(Q, fW, Wse)@309169 的文案直通:warn 文=原 fW @272081、ok 文=
 *      原 Wse @272086。两串以字面量钉死(机器核对自 index.pretty.js:272079-272087,
 *      与 SmallComponents.tsx HOST_UNRESPONSIVE_MESSAGE/HOST_RECOVERED_MESSAGE 同源);
 *      不 import SmallComponents,以免把 placeholders 在途补齐期的不完整图拖进本测试。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createStateChangeReporter } from "../components/recovered/createStateChangeReporter";

/** 原 fW @272081(GIt + " Your most recent…" + ZIt 拼接后的整串) */
const WARN_TEXT =
  "Claude Code stopped responding in this tab, usually because the editor restarted its extensions. Your most recent messages may not have reached Claude. If this notice is still here after a minute, close this tab and reopen the conversation from the session list in the Claude Code sidebar.";
/** 原 Wse @272086 */
const OK_TEXT = "Claude Code is responding again in this tab, and the message box is back.";

function recorder() {
  const calls: string[] = [];
  return {
    sink: (message: string) => {
      calls.push(message);
    },
    calls,
  };
}

test("createStateChangeReporter:首次 true → 播 warn 文", () => {
  const { sink, calls } = recorder();
  const report = createStateChangeReporter(sink);
  report(true, "WARN_TEXT", "OK_TEXT");
  assert.deepEqual(calls, ["WARN_TEXT"]);
});

test("createStateChangeReporter:初值 !1,首次 false 调用静默 no-op(原版特性)", () => {
  const { sink, calls } = recorder();
  const report = createStateChangeReporter(sink);
  report(false, "WARN_TEXT", "OK_TEXT");
  assert.deepEqual(calls, []);
});

test("createStateChangeReporter:同态重调不播报", () => {
  const { sink, calls } = recorder();
  const report = createStateChangeReporter(sink);
  report(true, "WARN1", "OK1");
  report(true, "WARN2", "OK2"); // true→true:静默
  assert.deepEqual(calls, ["WARN1"]);
  const { sink: sink2, calls: calls2 } = recorder();
  const report2 = createStateChangeReporter(sink2);
  report2(false, "WARN1", "OK1"); // 首调 false:no-op
  report2(false, "WARN2", "OK2"); // false→false:静默
  assert.deepEqual(calls2, []);
});

test("createStateChangeReporter:true→false 转换 → 播 ok 文;false→true 再播 warn", () => {
  const { sink, calls } = recorder();
  const report = createStateChangeReporter(sink);
  report(true, "WARN", "OK");
  report(false, "WARN", "OK");
  report(false, "WARN", "OK"); // 同态:静默
  report(true, "WARN", "OK");
  assert.deepEqual(calls, ["WARN", "OK", "WARN"]);
});

test("createStateChangeReporter:sink 收到逐字字符串,不 trim(去重在 _g)", () => {
  const { sink, calls } = recorder();
  const report = createStateChangeReporter(sink);
  report(true, "  WARN  ", "  OK  ");
  assert.deepEqual(calls, ["  WARN  "]);
});

test("createStateChangeReporter:真实调用点 dA(Q, fW, Wse) 文案直通", () => {
  const { sink, calls } = recorder();
  const report = createStateChangeReporter(sink);
  report(true, WARN_TEXT, OK_TEXT);
  assert.deepEqual(calls, [WARN_TEXT]);
  report(false, WARN_TEXT, OK_TEXT);
  assert.deepEqual(calls, [WARN_TEXT, OK_TEXT]);
});
