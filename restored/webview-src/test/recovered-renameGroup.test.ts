/**
 * recovered/renameGroup.tsx 语义钉死测试 —— 对齐原版 MHe
 * (restored/webview/index.pretty.js @185853-185859)。
 *
 * 钉死点:空名(含纯空白)不改且返回原数组引用、id 未命中原引用、
 * 新旧名相同原引用(镜像调用点 xy @307476 的 `tc !== S`)、
 * 命中分组展开重建其余分组同引用、trim 先于截断与比较、
 * 截断按 code point 前 100 个(原 Mhe @185773-185775)。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { renameGroup } from "../components/recovered/renameGroup";
import type {
  SessionGroup,
} from "../components/recovered/normalizeGroups";

function makeGroups(): SessionGroup[] {
  return [
    { id: "a", name: "A", collapsed: false, sessionIds: ["s1", "s2"] },
    { id: "b", name: "B", collapsed: true, sessionIds: [] },
  ];
}

test("renameGroup:命中重命名,新数组且命中分组重建、其余字段保留", () => {
  const groups = makeGroups();
  const next = renameGroup(groups, "a", "Renamed");
  assert.notEqual(next, groups, "有变化时返回新数组");
  assert.deepEqual(next[0], {
    id: "a",
    name: "Renamed",
    collapsed: false,
    sessionIds: ["s1", "s2"],
  });
});

test("renameGroup:命中分组展开重建,未命中分组同一对象引用", () => {
  const groups = makeGroups();
  const next = renameGroup(groups, "a", "Renamed");
  assert.notEqual(next[0], groups[0], "命中分组是展开重建的新对象");
  assert.equal(next[1], groups[1], "未命中分组原样返回同一引用");
});

test("renameGroup:空名不改 —— 返回原数组引用", () => {
  const groups = makeGroups();
  assert.equal(renameGroup(groups, "a", ""), groups, "空串返回原引用");
  assert.deepEqual(renameGroup(groups, "a", ""), groups);
});

test("renameGroup:纯空白名不改 —— trim 后为空返回原数组引用", () => {
  const groups = makeGroups();
  assert.equal(renameGroup(groups, "a", "   "), groups, "纯空白返回原引用");
  assert.equal(renameGroup(groups, "a", "\t\n "), groups, "混合空白返回原引用");
});

test("renameGroup:id 未命中 —— 返回原数组引用", () => {
  const groups = makeGroups();
  assert.equal(renameGroup(groups, "missing", "Renamed"), groups);
  assert.deepEqual(renameGroup(groups, "missing", "Renamed"), groups);
});

test("renameGroup:新名与旧名相同 —— 返回原数组引用(镜像 tc !== S)", () => {
  const groups = makeGroups();
  assert.equal(renameGroup(groups, "a", "A"), groups, "同名字面量返回原引用");
  // 原调用点 xy @307474-307476 先 trim 预判再调 MHe,仅 tc !== S 才 setState;
  // 此处镜像:名字带空白但 trim 后与旧名相同,仍走无变化分支。
  const next = renameGroup(groups, "a", " A ");
  assert.equal(next, groups, "trim 先于比较:' A ' 与 'A' 视为相同");
});

test("renameGroup:名字先 trim 再写入", () => {
  const groups = makeGroups();
  const next = renameGroup(groups, "b", "  B2  ");
  assert.equal(next[1]!.name, "B2", "写入的是 trim 后的名字");
});

test("renameGroup:超长名按 code point 截前 100 个(原 Mhe 语义)", () => {
  const groups = makeGroups();
  const long = "x".repeat(150);
  const next = renameGroup(groups, "a", long);
  assert.equal(next[0]!.name, "x".repeat(100), "截到 100 个字符");
  // [...text] 按 code point 切:150 个 emoji 截成 100 个 emoji,
  // 其 UTF-16 长度为 200 —— 钉死"code point 而非 UTF-16 code unit"。
  const emoji = "🙂".repeat(150);
  const emojiNext = renameGroup(groups, "a", emoji);
  assert.equal(emojiNext[0]!.name, "🙂".repeat(100));
  assert.equal(emojiNext[0]!.name.length, 200);
});
