/**
 * recovered/createGroup.tsx 语义钉死测试 —— 对齐原版 I$ @185840-185852
 * (restored/webview/index.pretty.js),及随簇依赖 VHe @185980 / hN @185829。
 *
 * 钉死点:100 组上限、1000 成员上限(> 才拒)、失败返回原始 groups 引用 +
 * groupId ""、成员从既有组移出(hN 收原始参数)、去重保序(VHe)、
 * trim + code point 截断(Mhe)、空名默认 "New group"、collapsed 恒 false。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createGroup,
  dedupeKeys,
  removeSessionsFromGroups,
} from "../components/recovered/createGroup";
import type { SessionGroup } from "../components/recovered/normalizeGroups";

function makeGroups(count: number, memberCount = 0, prefix = "g"): SessionGroup[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}${i}`,
    name: `group ${i}`,
    collapsed: false,
    sessionIds: Array.from({ length: memberCount }, (_, j) => `${prefix}${i}-s${j}`),
  }));
}

test("createGroup:正常建组 —— trim、默认名、collapsed false、选中成员移入新组", () => {
  const groups = makeGroups(2, 1);
  const result = createGroup(groups, "  朋友  ", ["g0-s0", "g1-s0"]);
  assert.notEqual(result.groupId, "", "成功时返回新组 id");
  assert.equal(result.groups.length, 3);
  const created = result.groups[2]!;
  assert.equal(created.name, "朋友", "trim 后原样");
  assert.equal(created.collapsed, false, "collapsed 恒 false(原 !1)");
  assert.deepEqual(created.sessionIds, ["g0-s0", "g1-s0"], "新组收全部选中成员");
  assert.equal(
    result.groups[0]!.sessionIds.length,
    0,
    "hN:成员从既有分组移出",
  );
  assert.match(created.id, /^[0-9a-f-]{36}$/, "crypto.randomUUID 形态");
});

test("createGroup:成员键去重保序(原 VHe),hN 收到的是原始 n", () => {
  const groups: SessionGroup[] = [
    { id: "a", name: "A", collapsed: false, sessionIds: ["s1", "s1"] },
  ];
  const result = createGroup(groups, "n", ["s1", "s2", "s1"]);
  assert.deepEqual(result.groups[1]!.sessionIds, ["s1", "s2"], "VHe 去重保序");
  // 移出语义:Set 化,重复成员只移一次
  assert.deepEqual(result.groups[0]!.sessionIds, []);
  // 成员上限按去重后计数:s1/s2 计 2,不因重复翻倍
  const filled = makeGroups(1, 999, "f");
  const rejectDup = createGroup(filled, "n", ["s1", "s2", "s1"]);
  assert.equal(rejectDup.groupId, "", "999 + 去重后 2 = 1001 > 1000 → 拒绝");
  assert.strictEqual(rejectDup.groups, filled, "拒绝时返回原始引用");
});

test("createGroup:组数上限 100(原 AHe,>= 判定)", () => {
  const groups = makeGroups(100);
  const result = createGroup(groups, "New group");
  assert.deepEqual(result, { groups, groupId: "" }, "第 101 组被拒");
  assert.strictEqual(result.groups, groups, "返回原始数组引用(原版逐字 e)");
});

test("createGroup:99 组仍可建,成员上限 1000(原 Nhe,> 才拒)", () => {
  const ok = createGroup(makeGroups(99), "edge");
  assert.notEqual(ok.groupId, "");
  const groups = makeGroups(1, 1000, "f");
  const reject = createGroup(groups, "n", ["new-member"]);
  assert.equal(reject.groupId, "", "1000 + 1 = 1001 > 1000 → 拒绝");
  assert.strictEqual(reject.groups, groups, "成员超限也返回原始引用");
  // 恰好 1000:允许(严格大于)
  const groups999 = makeGroups(1, 999, "f");
  const ok1000 = createGroup(groups999, "n", ["new-member"]);
  assert.notEqual(ok1000.groupId, "", "999 + 1 = 1000 不 > 1000 → 允许");
});

test("createGroup:成员上限判定基于移出后的总和(先移出再计数)", () => {
  // 新成员 s 已在既有组里:移出后总和 999,新组收 1 → 1000,允许
  const groups: SessionGroup[] = [
    { id: "a", name: "A", collapsed: false, sessionIds: ["s", ...Array.from({ length: 999 }, (_, i) => `f${i}`)] },
  ];
  const result = createGroup(groups, "n", ["s"]);
  assert.notEqual(result.groupId, "", "移出后 999 + 1 = 1000 → 允许");
  assert.deepEqual(result.groups[1]!.sessionIds, ["s"]);
});

test("createGroup:空成员数组 → hN 返回 null,?? 回退原数组", () => {
  const groups = makeGroups(2, 2);
  const result = createGroup(groups, "New group");
  assert.notEqual(result.groupId, "");
  assert.deepEqual(result.groups.slice(0, 2), groups, "既有组原样保留");
});

test("createGroup:空名/纯空白默认 \"New group\"(原 Mhe || 字面量)", () => {
  const blank = createGroup(makeGroups(1), "   ");
  assert.equal(blank.groups[1]!.name, "New group");
  const empty = createGroup(makeGroups(1), "");
  assert.equal(empty.groups[1]!.name, "New group");
});

test("createGroup:名称按 code point 截断到 100(原 Mhe [...e].slice)", () => {
  // "😀" 每个 emoji 是 2 个 UTF-16 code unit、1 个 code point
  const under = createGroup(makeGroups(1), "😀".repeat(60));
  assert.equal([...under.groups[1]!.name].length, 60, "60 个 code point < 100 → 不截");
  const emoji = createGroup(makeGroups(1), "😀".repeat(120));
  assert.equal([...emoji.groups[1]!.name].length, 100, "120 个 code point → 截 100");
  assert.equal(emoji.groups[1]!.name.length, 200, "UTF-16 长度为 200");
  const ascii = createGroup(makeGroups(1), "a".repeat(150));
  assert.equal(ascii.groups[1]!.name, "a".repeat(100));
});

test("removeSessionsFromGroups(原 hN):无变化返回 null,Set 入参直通", () => {
  const groups = makeGroups(2, 2);
  assert.equal(removeSessionsFromGroups(groups, []), null, "空键集 → null(原 n.size === 0)");
  assert.equal(removeSessionsFromGroups(groups, ["nope"]), null, "无命中 → changed false → null");
  const hit = removeSessionsFromGroups(groups, new Set(["g0-s0"]));
  assert.notEqual(hit, null);
  assert.deepEqual(hit![0]!.sessionIds, ["g0-s1"], "仅命中项被移出");
  assert.deepEqual(hit![1]!.sessionIds, ["g1-s0", "g1-s1"], "未命中组原样");
});

test("dedupeKeys(原 VHe):去重保序", () => {
  assert.deepEqual(dedupeKeys(["b", "a", "b", "c", "a"]), ["b", "a", "c"]);
  assert.deepEqual(dedupeKeys([]), []);
});
