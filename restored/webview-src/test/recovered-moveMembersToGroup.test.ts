/**
 * recovered/moveMembersToGroup.tsx 语义钉死测试 —— 对齐原版 r$t
 * (restored/webview/index.pretty.js @185866-185883;依赖 VHe @185980、Nhe @185772)。
 *
 * 钉死点:目标分组不存在幂等返回原引用、成员跨组搬移与去重、目标组已有
 * 成员不重复追加、无实际变化返回原数组引用、只有变化的组才换新对象、
 * 总成员上限 Nhe=1000(超出放弃、恰好 1000 放行)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  dedupeSessionIds,
  moveMembersToGroup,
} from "../components/recovered/moveMembersToGroup";
import type { SessionGroup } from "../components/recovered/normalizeGroups";

function group(id: string, sessionIds: string[]): SessionGroup {
  return { id, name: `group ${id}`, collapsed: false, sessionIds };
}

test("moveMembersToGroup:目标分组不存在 → 幂等,返回原数组引用", () => {
  const groups = [group("a", ["s1"]), group("b", ["s2"])];
  const result = moveMembersToGroup(groups, "missing", ["s2"]);
  assert.equal(result, groups, "必须返回原数组引用,不是等值新数组");
});

test("moveMembersToGroup:正常移动 → 目标组追加,其余组移除", () => {
  const groups = [group("a", ["s1", "s2"]), group("b", ["s2", "s3"])];
  const result = moveMembersToGroup(groups, "a", ["s2", "s3"]);
  assert.notEqual(result, groups);
  assert.deepEqual(result, [
    { id: "a", name: "group a", collapsed: false, sessionIds: ["s1", "s2", "s3"] },
    { id: "b", name: "group b", collapsed: false, sessionIds: [] },
  ]);
});

test("moveMembersToGroup:重复成员按首次出现顺序去重(VHe 语义)", () => {
  const groups = [group("a", []), group("b", ["s9"])];
  const result = moveMembersToGroup(groups, "a", ["s9", "s7", "s9", "s7"]);
  assert.deepEqual(result[0].sessionIds, ["s9", "s7"]);
  assert.deepEqual(result[1].sessionIds, []);
  // dedupeSessionIds(原 VHe)独立钉死
  assert.deepEqual(dedupeSessionIds(["x", "y", "x", "z", "y"]), ["x", "y", "z"]);
});

test("moveMembersToGroup:目标组已有成员不重复追加,但仍从其余组移除", () => {
  const groups = [group("a", ["s1"]), group("b", ["s1", "s2"])];
  const result = moveMembersToGroup(groups, "a", ["s1", "s2"]);
  assert.deepEqual(result[0].sessionIds, ["s1", "s2"], "s1 已在目标组,只追加 s2");
  assert.deepEqual(result[1].sessionIds, [], "s1/s2 都从 b 移除");
});

test("moveMembersToGroup:无实际变化 → 返回原数组引用(落点可达性依赖此判定)", () => {
  // 待移动成员已在目标组、其余组也没有它们 → toAdd 为空且无组被移除成员
  const groups = [group("a", ["s1", "s2"]), group("b", [])];
  const result = moveMembersToGroup(groups, "a", ["s1", "s2"]);
  assert.equal(result, groups, "changed 未置位必须返回原引用");
});

test("moveMembersToGroup:只有实际变化的组换新对象,未变化组保持原引用", () => {
  const ga = group("a", ["s1"]);
  const gb = group("b", ["s2"]);
  // 移动 s9:目标组 a 追加 s9;b 组不含 s9、不被移除任何成员 → 保持原对象
  const result = moveMembersToGroup([ga, gb], "a", ["s9"]);
  assert.notEqual(result[0], ga, "目标组被追加了成员 → 新对象");
  assert.equal(result[1], gb, "b 组未实际变化 → 原对象引用");
});

test("moveMembersToGroup:移动后总成员数 > 1000(原 Nhe)→ 放弃,返回原数组引用", () => {
  const groups = [
    group("a", Array.from({ length: 999 }, (_, i) => `a${i}`)),
    group("b", ["b0", "b1"]),
  ];
  const result = moveMembersToGroup(groups, "a", ["b0", "b1"]);
  // 999 + 2 = 1001 > 1000
  assert.equal(result, groups, "超限必须放弃并返回原引用");
});

test("moveMembersToGroup:移动后总成员数恰好 1000 → 正常应用", () => {
  // 总数按「移动后所有组 sessionIds 之和」计:b0 移出 b 同时计入 a,
  // a=998→999,b=["b0","b1"]→["b1"],合计 999+1=1000,不 > 1000 → 放行
  const groups = [
    group("a", Array.from({ length: 998 }, (_, i) => `a${i}`)),
    group("b", ["b0", "b1"]),
  ];
  const result = moveMembersToGroup(groups, "a", ["b0"]);
  assert.notEqual(result, groups);
  assert.deepEqual(result[0].sessionIds.length, 999);
  assert.deepEqual(result[1].sessionIds, ["b1"]);
});

test("moveMembersToGroup:多组成员同时从多个组移除", () => {
  const groups = [
    group("a", []),
    group("b", ["s1"]),
    group("c", ["s2", "s3"]),
    group("d", ["s1", "s2", "s3"]),
  ];
  const result = moveMembersToGroup(groups, "a", ["s1", "s2", "s3"]);
  assert.deepEqual(
    result.map((g) => g.sessionIds),
    [["s1", "s2", "s3"], [], [], []],
  );
});
