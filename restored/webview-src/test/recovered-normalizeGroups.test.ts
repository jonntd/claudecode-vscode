/**
 * recovered/normalizeGroups.tsx 语义钉死测试 —— 对齐原版 NHe/i$t/n$t/DHe/o$t/Mhe
 * (restored/webview/index.pretty.js @185768-185828)。
 *
 * 钉死点:zod 校验分支、name 截断的 code point 语义、组 id/成员去重、
 * 100 组 / 1000 成员双上限、"at most 200 UTF-16 code units" 原文文案、
 * 非数组输入返回 []。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  groupIdSchema,
  normalizeGroups,
  truncateGroupName,
  type SessionGroup,
} from "../components/recovered/normalizeGroups";

function makeGroups(count: number, prefix: string): unknown[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}${i}`,
    name: `group ${i}`,
    collapsed: false,
    sessionIds: [],
  }));
}

test("normalizeGroups:有效组直通,未知键剥离,成员逐项校验+去重", () => {
  const groups = normalizeGroups([
    {
      id: "a",
      name: "A",
      collapsed: true,
      sessionIds: ["s1", "s1", "s2", "", 123, null],
      extra: "must be stripped",
    },
    { id: "a", name: "dup-same-id" }, // 组 id 去重:只收第一组
    { id: "e", name: "E", collapsed: 1, sessionIds: "not-array" }, // catch 兜底
    { id: "f", name: "F" }, // sessionIds 缺省 → []
  ]);
  const expected: SessionGroup[] = [
    { id: "a", name: "A", collapsed: true, sessionIds: ["s1", "s2"] },
    { id: "e", name: "E", collapsed: false, sessionIds: [] },
    { id: "f", name: "F", collapsed: false, sessionIds: [] },
  ];
  assert.deepEqual(groups, expected, "输出只含 id/name/collapsed/sessionIds 四键");
});

test("normalizeGroups:非法组逐分支过滤", () => {
  const groups = normalizeGroups([
    { name: "no-id" }, // 缺 id
    { id: "", name: "empty-id" }, // id min(1)
    { id: "x".repeat(201), name: "long-id" }, // id > 200 UTF-16 units
    { id: "no-name" }, // 缺 name
    { id: "num-name", name: 123 }, // name 非字符串
    { id: "blank-name", name: "   " }, // trim 后为空 → pipe min(1) 拒整组
    null, // 非对象项静默跳过
    42,
    "str",
    { id: "ok", name: "OK" }, // 合法项不受前面垃圾影响
  ]);
  assert.deepEqual(
    groups.map((g) => g.id),
    ["ok"],
  );
});

test("normalizeGroups:解析失败不占用组 id,同 id 后续有效项仍被收", () => {
  const groups = normalizeGroups([
    { id: "a", name: "   " }, // 解析失败
    { id: "a", name: "A" }, // 同 id 但前者未入组 → 收
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0]!.name, "A");
});

test("normalizeGroups:name 截断按 code point(原 Mhe [...e].slice)", () => {
  const ascii = normalizeGroups([{ id: "a", name: "a".repeat(150) }]);
  assert.equal(ascii[0]!.name, "a".repeat(100), "ASCII 150 → 100");
  // 🙂 占 2 个 UTF-16 unit;120 个 emoji = 240 units / 120 code points
  // → 截到 100 个 code point = 100 个 emoji(200 UTF-16 units),
  // 证明截断按 code point 而非 UTF-16 unit。
  const emoji = normalizeGroups([{ id: "b", name: "\u{1F642}".repeat(120) }]);
  assert.equal(emoji[0]!.name, "\u{1F642}".repeat(100));
  assert.equal(emoji[0]!.name.length, 200);
  const exact = normalizeGroups([{ id: "c", name: "b".repeat(100) }]);
  assert.equal(exact[0]!.name, "b".repeat(100), "恰好 100 code point 原样直通");
});

test("truncateGroupName(原 Mhe):截前 100 个 code point", () => {
  assert.equal(truncateGroupName("a".repeat(150)), "a".repeat(100));
  assert.equal(truncateGroupName("ab"), "ab");
  assert.equal(truncateGroupName("\u{1F642}".repeat(60)), "\u{1F642}".repeat(60));
});

test("normalizeGroups:组数上限 100(原 AHe,收满即 break)", () => {
  const groups = normalizeGroups(makeGroups(150, "g"));
  assert.equal(groups.length, 100);
  assert.equal(groups[99]!.id, "g99", "按输入顺序保留前 100 组");
});

test("normalizeGroups:全局成员上限 1000(原 Nhe),到量后后续组成员为空", () => {
  const entries = Array.from({ length: 100 }, (_, gi) => ({
    id: `g${gi}`,
    name: `group ${gi}`,
    sessionIds: Array.from({ length: 30 }, (_, si) => `s${gi}_${si}`),
  }));
  const groups = normalizeGroups(entries);
  assert.equal(groups.length, 100, "组数不超上限");
  const total = groups.reduce((sum, g) => sum + g.sessionIds.length, 0);
  assert.equal(total, 1000, "全局成员恰 1000");
  assert.deepEqual(
    groups.map((g) => g.sessionIds.length).slice(30, 36),
    [30, 30, 30, 10, 0, 0],
    "组 0-32 各 30 个,组 33 收尾 10 个,组 34 起为空",
  );
});

test("normalizeGroups:成员跨组去重(原 i\$t 的 i Set 全局去重)", () => {
  const groups = normalizeGroups([
    { id: "a", name: "A", sessionIds: ["s1", "s2"] },
    { id: "b", name: "B", sessionIds: ["s2", "s3"] },
  ]);
  assert.deepEqual(groups[0]!.sessionIds, ["s1", "s2"]);
  assert.deepEqual(groups[1]!.sessionIds, ["s3"], "s2 已被组 a 占用");
});

test("normalizeGroups:整体输入非数组 → [](原 o\$t 数组校验失败)", () => {
  assert.deepEqual(normalizeGroups(null), []);
  assert.deepEqual(normalizeGroups(undefined), []);
  assert.deepEqual(normalizeGroups("groups"), []);
  assert.deepEqual(normalizeGroups(123), []);
  assert.deepEqual(normalizeGroups({ 0: { id: "a", name: "A" } }), []);
});

test("groupIdSchema(原 DHe):超长文案原文钉死,空串 too_small", () => {
  const long = groupIdSchema.safeParse("a".repeat(201));
  assert.equal(long.success, false);
  assert.equal(
    long.success ? "" : long.error.issues[0]!.message,
    "at most 200 UTF-16 code units",
    "refine message 逐字对齐原版",
  );
  const empty = groupIdSchema.safeParse("");
  assert.equal(empty.success, false);
  assert.equal(empty.success ? "" : empty.error.issues[0]!.code, "too_small");
});
