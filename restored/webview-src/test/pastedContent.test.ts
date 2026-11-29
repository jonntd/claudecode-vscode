/**
 * pastedContent.test —— `<pasted_content>` 分词与重写（原 _8 / A$e / D$e / VN）。
 *
 * 期望值全部来自原版函数的实测输出（把原 bundle 里的 `_8/D$e/A$e/VN` 抠出来
 * 直接跑，再与本实现逐字对比），所以这些字符串不是「看起来合理」，而是原样。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  closingTag,
  endsSentence,
  isBlockId,
  rewrite,
  stripWrappers,
  tokenize,
  withPastedRewrite,
} from "../pastedContent";

const TWO_BLOCKS =
  '看这段：\n<pasted_content id="aaaa">\nfirst body\n</pasted_content id="aaaa">\n' +
  '然后这个\n<pasted_content id="bbbb">\nsecond body\n</pasted_content id="bbbb">\n结束';

test("pKt/hKt：id 必须是 4 位小写十六进制；结束标签带 id 与换行", () => {
  assert.equal(isBlockId("aaaa"), true);
  assert.equal(isBlockId("0f9a"), true);
  assert.equal(isBlockId("ZzZz"), false, "大写不是合法 id");
  assert.equal(isBlockId("aaa"), false, "长度不足");
  assert.equal(isBlockId("aaaag"), false, "超长");
  assert.equal(closingTag("a1b2"), '</pasted_content id="a1b2">\n');
});

test("gKt：只看紧跟其后的标点——「标点打头 + 空白/收尾」才算句子结束", () => {
  assert.equal(endsSentence('") next'), true, "以右括号起头 → 句子已在括号前结束");
  assert.equal(endsSentence(" . "), true);
  assert.equal(endsSentence("…end."), false, "标点在句尾而非开头，不算（原版只看 index 0）");
  assert.equal(endsSentence("continues"), false, "后面还有词");
});

test("_8：文本与块交替切分，块两侧最多吃掉两个换行", () => {
  assert.deepEqual(tokenize(TWO_BLOCKS), [
    { kind: "text", text: "看这段：" },
    {
      kind: "block",
      id: "aaaa",
      body: "first body",
      raw: '\n<pasted_content id="aaaa">\nfirst body\n</pasted_content id="aaaa">\n',
    },
    { kind: "text", text: "然后这个" },
    {
      kind: "block",
      id: "bbbb",
      body: "second body",
      raw: '\n<pasted_content id="bbbb">\nsecond body\n</pasted_content id="bbbb">\n',
    },
    { kind: "text", text: "结束" },
  ]);
});

test("_8：非法 id 的标记当普通文本，不切块", () => {
  const text = 'x <pasted_content id="ZzZz">\nbody\n</pasted_content id="ZzZz"> y';
  assert.deepEqual(tokenize(text), [{ kind: "text", text }]);
});

test("A$e：剥掉包裹体只留正文（相邻正文直接相邻，不补分隔）", () => {
  assert.equal(stripWrappers(TWO_BLOCKS), "看这段：first body然后这个second body结束");
  assert.equal(stripWrappers("no wrapper at all"), "no wrapper at all");
});

test("D$e：只留指定块，其它块降级成正文", () => {
  assert.equal(
    rewrite(TWO_BLOCKS, "aaaa"),
    '看这段：\nfirst body\n然后这个\n<pasted_content id="bbbb">\nsecond body\n</pasted_content id="bbbb">\n结束',
  );
  assert.equal(
    rewrite(TWO_BLOCKS, "bbbb"),
    '看这段：\n<pasted_content id="aaaa">\nfirst body\n</pasted_content id="aaaa">\n然后这个\nsecond body\n结束',
  );
});

test("D$e：id 不在文本里 → 原样返回（不剥也不拼）", () => {
  assert.equal(rewrite(TWO_BLOCKS, "cccc"), TWO_BLOCKS);
});

test("D$e：行尾是开括号时补换行，句末标点收尾时不补", () => {
  const text = 'call(\n<pasted_content id="a1b2">\nargs here\n</pasted_content id="a1b2">\n);';
  assert.equal(rewrite(text, "a1b2"), "call(\nargs here);");
});

test("VN：仅「人类 origin + 显式 id」才重写", () => {
  assert.equal(withPastedRewrite(TWO_BLOCKS, { kind: "human" }, "aaaa"), rewrite(TWO_BLOCKS, "aaaa"));
  assert.equal(withPastedRewrite(TWO_BLOCKS, { kind: "human" }, undefined), TWO_BLOCKS, "无 id 不重写");
  assert.equal(withPastedRewrite(TWO_BLOCKS, { kind: "assistant" }, "aaaa"), TWO_BLOCKS, "非人类 origin 不重写");
  assert.equal(withPastedRewrite(TWO_BLOCKS, undefined, "aaaa"), TWO_BLOCKS, "无 origin 不重写");
});
