/**
 * round19-ope.test —— §4 Ope 图片/文档消息判定边界复核（第 19 轮）。
 *
 * 原体 @188384-188390（index.pretty.js；压缩原版字节偏移 3635916）：
 *   function Ope(e){return e.some((t)=>t.content.type==="image"||t.content.type==="document")
 *     &&!e.some((t)=>t.content.type==="tool_result")}
 *
 * 本轮复核结论：MessageRow.tsx:252 已与原体逐字等价（本体 + 两个调用点
 * @188395 j$ / @305674 bFt 均对齐；ChatArea isMediaOnlyContent 同语义），
 * REMAINING-GAPS §4 该条目系陈旧挂账（round 14 已核，无改动），不修复。
 * 本测试把复核结论钉成可执行回归，证明两件事：
 *   1. 当前实现对下表全部边界输入与原体一致（当前树全绿 = 对齐证据）；
 *   2. 若实现漂移成"宽松变体"（丢 tool_result 排除/丢 image||document 任一支），
 *      对应用例必红（变异探针已验证敏感性）。
 *
 * 钉法：Ope 是模块内未导出常量，判定语义经其唯一生产调用点端到端验证——
 * renderMessageRow(user 消息) → UserMessageRow 内
 *   hasContent = metas.some(text) || Ope(content)   // @305674 原体
 *   showRegular = !held && !diagnostics && hasContent && !readOnlyHidden
 *   showRegular && <h3 className={…screenReaderTurnHeading}>  // @305738-305741
 * 用例恒 held=false / readOnly=false / 无 ideDiagnostics 块 → showRegular === hasContent。
 * 每个"Ope=true"用例不含 text 块 → sticky 出现只能来自 Ope 真支；
 * 每个"Ope=false"用例不含 text 块 → sticky 缺席只能因为 Ope 假支。
 * text 用例钉 OR 组合边界（text 覆盖 Ope=false，@305674 左支）。
 */

import "./setup";
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { renderMessageRow, type ChatMessage } from "../components/MessageRow";

// 原体 @274212 screenReaderTurnHeading: "screenReaderTurnHeading_07S1Yg"
const STICKY = "screenReaderTurnHeading_07S1Yg";

const context = {
  openURL: () => {},
  host: "vscode",
  fileOpener: { open: () => {}, openContent: () => {} },
  focusViewEnabled: false,
} as never;

// UserMessageRow 渲染期读取面：engineSurface(恒 falsy→直走 UserMessageRow)、
// pastedContentId.value / cwd.value（renderMessageRow 读）、logEvent（交互期才调）
const session = {
  engineSurface: undefined,
  pastedContentId: { value: undefined },
  cwd: { value: "/tmp" },
  logEvent: () => {},
} as never;

/** 构造内容块：content.type 是 Ope 判定的唯一读取面（@188384 t.content.type） */
const block = (type: string | undefined, extra: Record<string, unknown> = {}): unknown =>
  ({ key: "k", content: type === undefined ? {} : { type, ...extra } });

const IMG = { source: { type: "base64", media_type: "image/png", data: "aGk=" } };
const user = (...blocks: unknown[]) =>
  ({ type: "user", content: blocks }) as unknown as ChatMessage;

const html = (m: ChatMessage) =>
  renderToStaticMarkup(renderMessageRow(session, m, "r", context) as never);

const hasSticky = (m: ChatMessage) => html(m).includes(STICKY);

// ── Ope 真值表（原体 @188384 逐支钉死）─────────────────────────────────

test("image-only → Ope=true（sticky header 出现 + image 胶囊渲染）", () => {
  const m = user(block("image", IMG));
  const out = html(m);
  assert.ok(hasSticky(m), "image-only 应命中 Ope → sticky header");
  assert.ok(out.includes("image.png"), "附件分支（@305685）应渲染 image 胶囊");
});

test("document-only → Ope=true", () => {
  const m = user(block("document", { title: "Spec", source: { type: "text", media_type: "text/plain", data: "hi" } }));
  const out = html(m);
  assert.ok(hasSticky(m), "document-only 应命中 Ope → sticky header");
  assert.ok(out.includes("Spec"), "附件分支应渲染 document 胶囊");
});

test("image+document → Ope=true", () => {
  const m = user(block("image", IMG), block("document", { title: "D", source: { type: "text", media_type: "text/plain", data: "x" } }));
  assert.ok(hasSticky(m), "image||document 任一支命中即 Ope=true");
});

test("text-only → Ope=false 但 hasContent=true（OR 左支 @305674）", () => {
  const m = user(block("text", { text: "hello" }));
  assert.ok(hasSticky(m), "text 块经 metas.some(type==='text') 置位，与 Ope 无关");
});

test("image+tool_result → Ope=false（★ tool_result 排除边界本体）", () => {
  const m = user(block("image", IMG), block("tool_result", { content: "ok" }));
  const out = html(m);
  assert.ok(out.length > 0, "行本身仍应渲染（排除只作用于 hasContent，不删块）");
  assert.ok(!hasSticky(m), "有 tool_result 时 media-only 不成立 → 无 sticky header");
});

test("document+tool_result → Ope=false", () => {
  const m = user(block("document", { title: "Spec", source: { type: "text", media_type: "text/plain", data: "hi" } }), block("tool_result", { content: "ok" }));
  assert.ok(!hasSticky(m), "排除支对 document 同样生效");
});

test("tool_result-only → Ope=false", () => {
  const m = user(block("tool_result", { content: "ok" }));
  const out = html(m);
  assert.ok(out.length > 0, "tool_result 行仍渲染");
  assert.ok(!hasSticky(m), "无媒体块 → Ope=false");
});

test("image+tool_result+text → hasContent=true（OR 组合：text 覆盖 Ope=false）", () => {
  const m = user(block("image", IMG), block("tool_result", { content: "ok" }), block("text", { text: "note" }));
  assert.ok(hasSticky(m), "@305674 I = w.some(text) || Ope(content) —— 左支先短路");
});

test("空 content 数组 → Ope=false（some 对空数组恒 false）", () => {
  const m = user();
  const out = html(m);
  assert.ok(out.length > 0, "空 content 行仍渲染容器");
  assert.ok(!hasSticky(m), "空数组 both some 为 false → Ope=false");
});

test("image+server_tool_use → Ope=true（排除面仅字面 'tool_result'，不含近邻类型）", () => {
  const m = user(block("image", IMG), block("server_tool_use", { name: "web_search" }));
  assert.ok(hasSticky(m), "原体排除支只比较 t.content.type === 'tool_result'");
});

test("content.type 缺失的块：不命中 image/document 也不命中 tool_result", () => {
  const withImage = user(block(undefined), block("image", IMG));
  assert.ok(hasSticky(withImage), "缺 type 块不干扰 image 支 → Ope=true");
  const alone = user(block(undefined));
  assert.ok(!hasSticky(alone), "缺 type 块三支全不命中 → Ope=false");
});

test("isPartial 块不改变 Ope 判定（Ope 只读 content.type，不读 isPartial）", () => {
  const m = user({ key: "k", isPartial: true, content: { type: "image", ...IMG } });
  assert.ok(hasSticky(m), "isPartial 与 Ope 无关（原体无此读取面）");
});
