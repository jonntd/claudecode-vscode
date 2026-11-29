/**
 * 引擎树管线单测（engineTree.ts）—— 对齐原 webview/index.js @5351xxx-5359xxx 的语义：
 * 预算裁剪、深度上限、链接白名单、节点类型校验、树复用。
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ENGINE_TREE_BUDGET,
  EMPTY_RENDER_STATE,
  childText,
  deepEqual,
  hasEngineNode,
  hasVisibleContent,
  isEngineTree,
  mergeTrees,
  parseEngineTree,
  safeHref,
  type EngineTreeNode,
} from "../engineTree";

test("safeHref：只放行 https 与本机 http，拒绝凭据/空白/超长", () => {
  assert.equal(safeHref("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(safeHref("http://localhost:3000/x"), "http://localhost:3000/x");
  assert.equal(safeHref("http://example.com/x"), undefined, "公网 http 不放行");
  assert.equal(safeHref("https://user:pw@example.com/"), undefined, "带凭据不放行");
  assert.equal(safeHref("javascript:alert(1)"), undefined);
  assert.equal(safeHref("https://example.com/a b"), undefined, "含空格不放行");
  assert.equal(safeHref("https://example.com/" + "a".repeat(2048)), undefined, "超长不放行");
  assert.equal(safeHref(42), undefined);
});

test("parseEngineTree：Box/Text/b 归一，字符串与数字子节点都收", () => {
  const tree = parseEngineTree({
    type: "Box",
    props: { flexDirection: "column" },
    children: [
      { type: "Text", children: ["hello ", 7] },
      { type: "b", children: ["bold"] },
    ],
  });
  assert.ok(tree !== null && typeof tree !== "string");
  assert.equal(tree.type, "Box");
  const box = tree as Extract<EngineTreeNode, { type: "Box" }>;
  assert.equal(box.children.length, 2);
  const text = box.children[0] as Extract<EngineTreeNode, { type: "Text" }>;
  assert.deepEqual(text.children, ["hello ", "7"]);
  const bold = box.children[1] as Extract<EngineTreeNode, { type: "Text" }>;
  assert.equal(bold.props.bold, true);
});

test("parseEngineTree：未知类型折叠成 fragment，Client 直接丢弃", () => {
  const tree = parseEngineTree({
    type: "Mystery",
    children: [{ type: "Client" }, { type: "Code", props: { source: "x = 1" } }],
  });
  assert.ok(tree !== null && typeof tree !== "string");
  assert.equal(tree.type, "fragment");
  const fragment = tree as Extract<EngineTreeNode, { type: "fragment" }>;
  assert.equal(fragment.children.length, 1, "Client 被丢弃");
  assert.equal((fragment.children[0] as { type: string }).type, "Code");
});

test("parseEngineTree：Button/Input/Select 缺 press 或 props 不合规即丢弃", () => {
  assert.equal(parseEngineTree({ type: "Button", props: { key: "ok" } }), null);
  const bare = parseEngineTree({
    type: "Button",
    props: { key: "ok" },
    press: { plugin: "p", handle: 1 },
  });
  assert.deepEqual(
    bare,
    {
      type: "Button",
      key: "ok",
      label: undefined,
      isDim: false,
      press: { plugin: "p", handle: 1 },
      children: [],
    },
    "label/children 都可空",
  );
  const button = parseEngineTree({
    type: "Button",
    props: { key: "ok", label: "Go", dimColor: true },
    press: { plugin: "plugin-a", handle: 3 },
    children: ["Go"],
  });
  assert.deepEqual(button, {
    type: "Button",
    key: "ok",
    label: "Go",
    isDim: true,
    press: { plugin: "plugin-a", handle: 3 },
    children: ["Go"],
  });
  const select = parseEngineTree({
    type: "Select",
    props: {
      key: "pick",
      options: [
        { value: "a" },
        { value: "a", label: "dup" },
        { value: "b", label: "Bee" },
      ],
    },
    press: { plugin: "p", handle: 0 },
  });
  assert.ok(select !== null && typeof select !== "string");
  const parsedSelect = select as Extract<EngineTreeNode, { type: "Select" }>;
  assert.deepEqual(parsedSelect.options, [
    { value: "a", label: "a" },
    { value: "b", label: "Bee" },
  ], "重复 value 去重，label 缺省用 value");
  assert.equal(
    parseEngineTree({ type: "Select", props: { key: "k", options: [] }, press: { plugin: "p", handle: 0 } }),
    null,
    "options 至少一条",
  );
});

test("parseEngineTree：Markdown 的 press 可选，press 不合法时只丢 press", () => {
  const md = parseEngineTree({ type: "Markdown", props: { text: "hi", dimColor: true } });
  assert.ok(md !== null && typeof md !== "string");
  const parsed = md as Extract<EngineTreeNode, { type: "Markdown" }>;
  assert.equal(parsed.isDim, true);
  assert.equal(parsed.press, undefined);
  assert.equal(parseEngineTree({ type: "Markdown", props: { text: 1 } }), null);
});

test("parseEngineTree：engine 引用只允许一次且必须是整数", () => {
  const one = parseEngineTree({ type: "engine", ref: 2 });
  assert.deepEqual(one, { type: "engine", ref: 2 });
  assert.equal(isEngineTree(one), true);
  const twice = parseEngineTree({
    type: "fragment",
    children: [{ type: "engine", ref: 1 }, { type: "engine", ref: 2 }],
  });
  assert.ok(twice !== null && typeof twice !== "string");
  const twiceFragment = twice as Extract<EngineTreeNode, { type: "fragment" }>;
  assert.deepEqual(twiceFragment.children, [{ type: "engine", ref: 1 }], "第二个 engine 被静默丢弃");
  assert.equal(parseEngineTree({ type: "engine", ref: 1.5 }), null);
  assert.equal(parseEngineTree({ type: "engine", ref: "2" }), null);
  assert.equal(hasEngineNode(one), true);
  assert.equal(hasEngineNode("text"), false);
});

test("parseEngineTree：节点预算触发 cut 提示并保留已解析部分", () => {
  const raw = {
    type: "Box",
    children: Array.from({ length: 12 }, (_, i) => ({ type: "Text", children: [String(i)] })),
  };
  const tree = parseEngineTree(raw, 4);
  assert.ok(tree !== null && typeof tree !== "string");
  const fragment = tree as Extract<EngineTreeNode, { type: "fragment" }>;
  assert.equal(fragment.children.length, 2, "主体 + cut 提示");
  const cut = fragment.children[1] as Extract<EngineTreeNode, { type: "cut" }>;
  assert.equal(cut.limit, "4 elements");
  assert.equal(cut.hasLeftOut, true);
  const box = fragment.children[0] as Extract<EngineTreeNode, { type: "Box" }>;
  assert.ok(box.children.length < 12, "超出预算的部分被裁");
});

test("parseEngineTree：深度超过 32 层即停并给 cut 提示", () => {
  let node: Record<string, unknown> = { type: "Text", children: ["deep"] };
  for (let i = 0; i < ENGINE_TREE_BUDGET.depth + 4; i += 1) {
    node = { type: "Box", children: [node] };
  }
  const tree = parseEngineTree(node);
  const flatten = (n: EngineTreeNode | null, out: string[] = []): string[] => {
    if (n === null) return out;
    if (typeof n === "string") return out;
    out.push(n.type);
    if ("children" in n) for (const child of n.children) flatten(child, out);
    return out;
  };
  const types = flatten(tree);
  assert.ok(types.includes("cut"), "深度超限要有提示节点");
});

test("parseEngineTree：文本预算按字符串长度扣，超了同样裁剪", () => {
  const big = "x".repeat(ENGINE_TREE_BUDGET.stringChars + 10);
  const tree = parseEngineTree({ type: "Text", children: [big] });
  assert.ok(tree !== null && typeof tree !== "string");
  const fragment = tree as Extract<EngineTreeNode, { type: "fragment" }>;
  const last = fragment.children.at(-1);
  assert.ok(last !== undefined && typeof last !== "string");
  assert.equal(last.type, "cut");
  const cut = fragment.children.at(-1) as Extract<EngineTreeNode, { type: "cut" }>;
  assert.equal(cut.limit, "256 KB of text");
});

test("parseEngineTree：Svg 计入图片预算，源码经 jTt 净化后随节点下发", () => {
  const svg = parseEngineTree({
    type: "Svg",
    props: { source: "<svg/>", alt: "logo", width: 24, height: 0 },
  });
  assert.ok(svg !== null && typeof svg !== "string");
  const parsed = svg as Extract<EngineTreeNode, { type: "Svg" }>;
  assert.equal(parsed.alt, "logo");
  // 净化产物（engineSvg.parseSvg）随节点走，渲染层据此量盒子重绘
  assert.ok(parsed.svg !== undefined);
  assert.equal(parsed.svg?.source, "<svg/>");
  assert.ok(parsed.svg?.head.startsWith("<svg"));
  assert.equal(parsed.width, 24);
  assert.equal(parsed.height, undefined, "0 视为无效尺寸");
});

test("parseEngineTree：净化失败的 Svg 只留 alt（不画破图）", () => {
  const svg = parseEngineTree({
    type: "Svg",
    props: { source: "<div>not an svg</div>", alt: "broken" },
  });
  assert.ok(svg !== null && typeof svg !== "string");
  const parsed = svg as Extract<EngineTreeNode, { type: "Svg" }>;
  assert.equal(parsed.svg, undefined);
  assert.equal(parsed.alt, "broken");
});

test("mergeTrees：同构树复用旧对象，异构/内容变更才换新", () => {
  const first = parseEngineTree({ type: "Box", children: [{ type: "Text", children: ["a"] }] });
  const again = parseEngineTree({ type: "Box", children: [{ type: "Text", children: ["a"] }] });
  assert.ok(first !== null && typeof first !== "string");
  assert.ok(again !== null && typeof again !== "string");
  assert.equal(mergeTrees(first, again), first, "完全同构复用旧树");

  const changed = parseEngineTree({ type: "Box", children: [{ type: "Text", children: ["b"] }] });
  assert.ok(changed !== null && typeof changed !== "string");
  const merged = mergeTrees(first, changed);
  assert.notEqual(merged, first);
  assert.equal(
    (merged as Extract<EngineTreeNode, { type: "Box" }>).children.length,
    1,
  );

  assert.equal(mergeTrees(null, again), again, "没有旧树直接用新树");
  assert.equal(mergeTrees("old", "new"), "new");
});

test("childText：递归抽叶子文字（Button/Link 的 label 兜底）", () => {
  const nodes = parseEngineTree({
    type: "Box",
    children: [{ type: "Box", children: [{ type: "b", children: ["x"] }, "y"] }, "z"],
  });
  assert.ok(nodes !== null && typeof nodes !== "string");
  assert.deepEqual(childText([nodes]), ["x", "y", "z"]);
});

test("hasVisibleContent：空 Box/纯 engine 视为没画", () => {
  assert.equal(hasVisibleContent("  "), false);
  assert.equal(hasVisibleContent("x"), true);
  assert.equal(hasVisibleContent({ type: "engine", ref: 0 }), false);
  assert.equal(hasVisibleContent({ type: "Box", props: {}, children: [] }), false);
  assert.equal(hasVisibleContent({ type: "Box", props: {}, children: ["x"] }), true);
  assert.equal(
    hasVisibleContent({ type: "Box", props: { borderStyle: "round" }, children: [] }),
    true,
    "有边框就算看得见",
  );
  assert.equal(hasVisibleContent({ type: "Markdown", key: undefined, text: "  ", isDim: false, press: undefined, pressableLinks: undefined }), false);
  assert.equal(hasVisibleContent({ type: "Code", source: " " }), false);
});

test("deepEqual / EMPTY_RENDER_STATE：与原型 Al 语义一致", () => {
  assert.equal(deepEqual({ a: [1, 2] }, { a: [1, 2] }), true);
  assert.equal(deepEqual({ a: [1, 2] }, { a: [2, 1] }), false);
  assert.deepEqual(EMPTY_RENDER_STATE, {
    tree: null,
    props: undefined,
    drawnBy: undefined,
    askedKey: undefined,
    asked: undefined,
  });
});
