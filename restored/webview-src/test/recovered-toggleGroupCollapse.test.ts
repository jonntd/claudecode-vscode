/**
 * recovered/toggleGroupCollapse.tsx 语义钉死测试 —— 对齐原版 OHe
 * (restored/webview/index.pretty.js @185863-185865)。
 *
 * 钉死点:collapsed 布尔直通(不取反,取反在调用方原 ok @307452)、
 * 未命中分组同一对象引用、命中分组展开重建(其余字段保留)、
 * 无论命中与否都返回新数组引用。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  toggleGroupCollapse,
} from "../components/recovered/toggleGroupCollapse";
import type {
  SessionGroup,
} from "../components/recovered/normalizeGroups";

function makeGroups(): SessionGroup[] {
  return [
    { id: "a", name: "A", collapsed: false, sessionIds: ["s1", "s2"] },
    { id: "b", name: "B", collapsed: true, sessionIds: [] },
  ];
}

test("toggleGroupCollapse:命中分组 collapsed 直通 true,未命中不动", () => {
  const groups = makeGroups();
  const next = toggleGroupCollapse(groups, "a", true);
  assert.equal(next.length, 2);
  assert.deepEqual(next[0], {
    id: "a",
    name: "A",
    collapsed: true,
    sessionIds: ["s1", "s2"],
  });
  assert.equal(next[1]!.collapsed, true);
});

test("toggleGroupCollapse:false 同样直通,函数内部不取反", () => {
  const groups = makeGroups();
  const next = toggleGroupCollapse(groups, "b", false);
  assert.equal(next[1]!.collapsed, false);
  // 原 ok @307452 在调用方做 !ue.collapsed:镜像该调用形态验证联合行为
  const flipped = toggleGroupCollapse(groups, "b", !groups[1]!.collapsed);
  assert.equal(flipped[1]!.collapsed, false);
});

test("toggleGroupCollapse:命中分组重建,其余分组同一引用", () => {
  const groups = makeGroups();
  const next = toggleGroupCollapse(groups, "a", true);
  assert.notEqual(next[0], groups[0], "命中分组是展开重建的新对象");
  assert.equal(next[1], groups[1], "未命中分组原样返回同一引用");
});

test("toggleGroupCollapse:始终返回新数组,即使 id 不存在", () => {
  const groups = makeGroups();
  const next = toggleGroupCollapse(groups, "missing", true);
  assert.notEqual(next, groups, "map 总是产生新数组");
  assert.deepEqual(next, groups, "但内容逐项相等");
  // 与原版一致:未命中项按同一引用返回(next[1] === groups[1],见上一测试),
  // 数组新引用不等于项被拷贝 —— 不得断言项级写隔离。
});
