/**
 * announce.test —— 屏幕阅读器播报队列（原 _g/Ikt/Lkt/Tkt/_7e @4990xxx）。
 *
 * 覆盖：
 *   1. 入队 → 首次 pump 立即写入 live region；重复同文追加空格触发重播。
 *   2. 队列上限 5 条（超出丢最旧）。
 *   3. hold 期间不消费、release 后续泵。
 *   4. clear 清空队列。
 *   5. createErrorReporter（原 uW）：首次只建基线，此后变化才播报 "Error: …"。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  announce,
  announcementText,
  clearAnnouncements,
  holdAnnouncements,
  releaseAnnouncements,
  __announcementQueue,
} from "../announce";
import { createErrorReporter, createStateChangeReporter } from "../components/placeholders";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("announce：入队即铺播，重复同文追加空格", async () => {
  clearAnnouncements();
  announcementText.value = "";
  announce("  Hello screen reader  ");
  assert.equal(announcementText.value, "Hello screen reader");
  await sleep(450);
  announce("Hello screen reader");
  assert.equal(announcementText.value, "Hello screen reader ");
  clearAnnouncements();
  announcementText.value = "";
});

test("announce：空文本忽略，队列上限 5 条丢最旧", async () => {
  clearAnnouncements();
  announce("   ");
  assert.deepEqual([...__announcementQueue()], [""].slice(1));
  holdAnnouncements(); // 挂起避免被泵消费
  for (const text of ["a", "b", "c", "d", "e", "f", "g"]) announce(text);
  assert.deepEqual([...__announcementQueue()], ["c", "d", "e", "f", "g"]);
  releaseAnnouncements();
  clearAnnouncements();
  announcementText.value = "";
});

test("announce：hold 期间不消费，release 后续泵", async () => {
  clearAnnouncements();
  holdAnnouncements();
  announce("held");
  await sleep(500);
  assert.equal(announcementText.value, "");
  assert.deepEqual([...__announcementQueue()], ["held"]);
  releaseAnnouncements();
  await sleep(500);
  assert.equal(announcementText.value, "held");
  clearAnnouncements();
  announcementText.value = "";
});

test("uW/fIt：错误与状态变化只在变化时播报", async () => {
  clearAnnouncements();
  const reportError = createErrorReporter(announce);
  reportError("boom"); // 首次仅建基线
  assert.equal(announcementText.value, "");
  reportError("boom"); // 未变化
  assert.equal(announcementText.value, "");
  reportError("boom2");
  assert.equal(announcementText.value, "Error: boom2");

  const reportState = createStateChangeReporter(announce);
  await sleep(450);
  clearAnnouncements();
  reportState(true, "warn", "ok");
  assert.equal(announcementText.value, "warn");
  await sleep(450);
  reportState(true, "warn", "ok"); // 未变化
  assert.equal(announcementText.value, "warn");
  await sleep(450);
  reportState(false, "warn", "ok");
  assert.equal(announcementText.value, "ok");
  clearAnnouncements();
  announcementText.value = "";
});
