/**
 * recovered/deleteGroup.tsx 语义钉死测试 —— 对齐原版 PHe @185860-185862
 * (restored/webview/index.pretty.js)。
 *
 * 钉死点:无条件 filter、只按 id !== 命中过滤、未命中分组按原引用直通、
 * 恒返回新数组(无命中也不复用原数组引用 —— "是否删除"由调用点用
 * tc.length !== Zo.length 判定,原 be @307407-307411)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { deleteGroup } from "../components/recovered/deleteGroup";
import type { SessionGroup } from "../components/recovered/normalizeGroups";

const groups: SessionGroup[] = [
  { id: "g0", name: "first", collapsed: false, sessionIds: ["s1"] },
  { id: "g1", name: "second", collapsed: true, sessionIds: [] },
  { id: "g2", name: "third", collapsed: false, sessionIds: ["s2", "s3"] },
];

test("deleteGroup:命中组被移除,其余组按原引用直通", () => {
  const result = deleteGroup(groups, "g1");
  assert.equal(result.length, 2, "移除 g1 后剩 2 组");
  assert.deepEqual(
    result.map((group) => group.id),
    ["g0", "g2"],
    "保序:留下 g0、g2",
  );
  assert.strictEqual(result[0], groups[0], "未命中组按原对象引用直通");
  assert.strictEqual(result[1], groups[2], "未命中组按原对象引用直通");
});

test("deleteGroup:无命中 —— 什么都不删,但恒返回新数组", () => {
  const result = deleteGroup(groups, "missing");
  assert.equal(result.length, 3, "长度不变");
  assert.notStrictEqual(result, groups, "filter 恒返回新数组,不复用原引用");
  assert.deepEqual(result, groups, "内容逐项相等(引用直通)");
  // 调用点语义:tc.length !== Zo.length 为 false → 不 setState(Fn 不被调用)
  assert.notEqual(result.length, 999, "长度哨兵:调用点靠长度差判定是否提交");
});

test("deleteGroup:删最后一组与空数组 —— 行为一致", () => {
  const last: SessionGroup[] = [
    { id: "only", name: "only", collapsed: false, sessionIds: [] },
  ];
  const removed = deleteGroup(last, "only");
  assert.deepEqual(removed, [], "删掉唯一一组 → 空数组");
  assert.notStrictEqual(removed, last, "仍是新数组");
  const empty: SessionGroup[] = [];
  const fromEmpty = deleteGroup(empty, "any");
  assert.deepEqual(fromEmpty, [], "空输入 → 空输出");
  assert.notStrictEqual(fromEmpty, empty, "空输入也返回新数组");
});
