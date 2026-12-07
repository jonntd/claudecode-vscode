/**
 * 后端单元测试 —— revertFileChanges 逆向替换的唯一性守卫。
 *
 * 背景(2026-12-06 审计):无基线快照时走 fallbackRevertOne 的文本逆向兜底,此前用
 *   currentContent.includes(newStr) 判定后直接 String.replace(newStr, oldStr)。
 *   replace(string,string) 只换**第一处**:若 new_string 在文件中多次出现(短串/常见
 *   代码片段,或 AI 编辑点之前还有同串),就会把文件前部无关文本替换掉并写盘,
 *   且上报 reverted:true —— 静默损坏用户文件。
 *
 * 语义:只有 new_string 唯一出现时才允许文本逆向;不唯一时跳过,交给 git checkout 兜底。
 * countOccurrences 是还原自原版(CZt @72985)的现成函数,此处钉住守卫所依赖的计数语义。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { countOccurrences } from "../src/cli-runtime/cliStringUtils";

/** 复刻 fallbackRevertOne 的守卫条件。 */
function canReverseByTextually(content: string, newStr: string, oldStr: string): boolean {
  return newStr.length > 0 && countOccurrences(content, newStr) === 1;
}

test("唯一出现 → 允许逆向,且只改那一处", () => {
  const content = 'const a = 1;\nconst target = "x";\nconst b = 2;';
  assert.equal(canReverseByTextually(content, 'const target = "x";', 'const target = "old";'), true);
  const out = content.replace('const target = "x";', 'const target = "old";');
  assert.ok(out.includes('const target = "old";'));
  assert.ok(out.includes("const a = 1;") && out.includes("const b = 2;"), "其余内容不得变动");
});

test("多次出现 → 拒绝逆向(旧行为会改坏文件前部)", () => {
  const content = '"}"\nconst x = function () {\n  return 1;\n}\n"}"';
  assert.equal(countOccurrences(content, '"}"'), 2);
  assert.equal(canReverseByTextually(content, '"}"', '"}"'), false, "不唯一时不得写盘");
});

test("AI 编辑点之前存在同串 → 拒绝逆向", () => {
  const content = 'const shared = "dup";\nconst other = 1;\nconst shared = "dup";';
  assert.equal(canReverseByTextually(content, 'const shared = "dup";', 'const shared = "orig";'), false);
});

test("空串 new_string → 拒绝(保留原有 length>0 守卫)", () => {
  assert.equal(canReverseByTextually("anything", "", "x"), false);
});

test("new_string 不存在于文件 → 拒绝", () => {
  assert.equal(canReverseByTextually("const a = 1;", "const missing = 2;", "x"), false);
});