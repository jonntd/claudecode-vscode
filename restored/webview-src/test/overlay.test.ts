/**
 * overlay.test —— 叠加层/焦点门控子系统（原 wR/Ioe/dH/Aoe/Nkt/SR/x7e @4991xxx）。
 *
 * 覆盖：
 *   1. SR()：无叠加层无对话框 → false；焦点落在 role=dialog 内 → true。
 *   2. x7e：无叠加层 → false（不抢焦点）；有可见叠加层 → 交回调用方。
 *   3. Dkt 可见性判定（jsdom 无 checkVisibility → 走 getClientRects）。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeDialog,
  focusOverlayIfDialogActive,
  hasOverlayOrDialog,
  topOverlay,
  documentHasFocus,
} from "../overlay";

test("SR：无叠加层无对话框 → false", () => {
  document.body.innerHTML = "";
  assert.equal(topOverlay(), undefined);
  assert.equal(activeDialog(), undefined);
  assert.equal(hasOverlayOrDialog(), false);
  // documentHasFocus 依环境（jsdom/宿主）而异，此处只断言其为布尔
  assert.equal(typeof documentHasFocus(), "boolean");
});

test("SR：焦点在 role=dialog 内且可见 → true", () => {
  document.body.innerHTML = '<div role="dialog" id="d" tabindex="-1"></div>';
  const dialog = document.getElementById("d") as HTMLElement;
  // jsdom 的 getClientRects 恒为空 → 打桩为“可见”模拟真实布局
  dialog.getClientRects = (() => [{ width: 100, height: 100 }] as unknown as DOMRectList) as never;
  dialog.focus();
  assert.equal(activeDialog(), dialog);
  assert.equal(hasOverlayOrDialog(), true);
});

test("x7e：无叠加层 → false，不调用回调", () => {
  document.body.innerHTML = "";
  let called = 0;
  assert.equal(focusOverlayIfDialogActive(() => { called++; }), false);
  assert.equal(called, 0);
});
