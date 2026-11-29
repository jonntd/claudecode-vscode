/**
 * timePattern.test —— `%pattern` 时间格式展开（原 y$e @3680369）。
 *
 * 期望值是用原 bundle 里那段函数直接跑出来的（3 个日期 × 14 条 pattern × 4 个时区
 * 共 168 组全等价），所以这里的字符串是原样快照，而不是「看着对」。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { expandPattern } from "../timePattern";

const AT = new Date("2026-03-05T07:08:09Z");
const SH = { locale: "en-US", timeZone: "Asia/Shanghai" };

test("基本日期时间：%Y-%m-%d %H:%M:%S 与 %F %T 等价", () => {
  assert.equal(expandPattern("%Y-%m-%d %H:%M:%S", AT, SH), "2026-03-05 15:08:09");
  assert.equal(expandPattern("%F %T", AT, SH), "2026-03-05 15:08:09");
});

test("`-` 修饰符去掉补零", () => {
  assert.equal(expandPattern("%-m/%-d/%y", AT, SH), "3/5/26");
});

test("名称类：%a/%A/%b/%B 走 locales", () => {
  assert.equal(expandPattern("%a %A %b %B", AT, SH), "Thu Thursday Mar March");
});

test("日序与周序：%j/%u/%w，12 小时制 %I/%l/%p/%P", () => {
  assert.equal(expandPattern("%j %u %w %I %l %p %P", AT, SH), "064 4 4 03  3 PM pm");
});

test("%e/%k 用空格补齐，%C/%y 是世纪与两位年", () => {
  assert.equal(expandPattern("%C %y %e %k", AT, SH), "20 26  5 15");
});

test("%s 是 epoch 秒；%z 是 ±HHMM；%Z 取时区名", () => {
  assert.equal(expandPattern("%s", AT, SH), "1772694489");
  assert.equal(expandPattern("%z", AT, SH), "+0800");
  assert.equal(expandPattern("%Z", AT, SH), "GMT+8");
});

test("%D/%R/%r/%% 组合指令", () => {
  assert.equal(expandPattern("%D %R %r %%", AT, SH), "03/05/26 15:08 03:08:09 PM %");
});

test("未知指令原样保留（不吞字符）", () => {
  assert.equal(expandPattern("%q unknown", AT, SH), "%q unknown");
});

test("时区缺省时用运行环境本地时区（不炸）", () => {
  assert.match(expandPattern("%F %T", AT, { locale: "en-US" }), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
});
