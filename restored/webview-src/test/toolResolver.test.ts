/**
 * toolResolver.test —— 工具渲染器解析链（原 `Eg` @5212000 尾部）。
 *
 * 解析顺序是照抄原版的：
 *   注册表按 name 命中（`Task` 视作 `Agent`）
 *   → `$Et`（`mcp__claude-in-chrome__` 前缀）→ `QEe`
 *   → `sW`（`mcp__` 前缀）→ `cIe`
 *   → 兜底 `Sse`（只显示工具名）。
 *
 * 这里钉住三件容易做错的事：Chrome 工具不能落进 MCP 分支、MCP 标题必须是
 * 「humanized 服务器名 [tool]」、未知工具不能凭空造 header。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { QEe, Sse, cIe } from "../components/ToolRenderersWeb";
import { resolveToolRenderer } from "../components/ToolCard";

const ctx = { fileOpener: { open() {}, openContent() {} } } as never;

function headerOf(name: string, input: Record<string, unknown> = {}): string {
  const renderer = resolveToolRenderer(name, ctx);
  return renderToStaticMarkup(createElement("span", null, renderer.header(ctx, input as never) as never));
}

test("Chrome 工具 → QEe，标题是 Claude in Chrome [展示名]", () => {
  const renderer = resolveToolRenderer("mcp__claude-in-chrome__read_page", ctx);
  assert.ok(renderer instanceof QEe);
  assert.equal((renderer as QEe).toolName, "read_page");
  const html = headerOf("mcp__claude-in-chrome__read_page");
  assert.match(html, /Claude in Chrome \[/);
});

test("Chrome 工具不会被当成 MCP 工具（前缀优先级）", () => {
  assert.ok(!(resolveToolRenderer("mcp__claude-in-chrome__computer", ctx) instanceof cIe));
});

test("MCP 工具 → cIe，标题是 humanized 服务器名 [tool]", () => {
  const renderer = resolveToolRenderer("mcp__ida_pro__get_function", ctx);
  assert.ok(renderer instanceof cIe);
  const html = headerOf("mcp__ida_pro__get_function", {});
  assert.match(html, /\[get_function\]/);
});

test("注册表命中优先于前缀判定", () => {
  assert.equal(resolveToolRenderer("Bash", ctx).name, "Bash");
  assert.equal(resolveToolRenderer("PowerShell", ctx).name, "PowerShell");
  assert.equal(resolveToolRenderer("NotebookEdit", ctx).name, "NotebookEdit");
});

test("Task 视作 Agent（注册表内的 Agent 渲染器）", () => {
  assert.equal(resolveToolRenderer("Task", ctx).name, "Agent");
});

test("未知工具 → Sse 兜底，header 只有工具名", () => {
  const renderer = resolveToolRenderer("TotallyNewTool", ctx);
  assert.ok(renderer instanceof Sse);
  assert.equal(
    headerOf("TotallyNewTool"),
    '<span><span class="toolNameText_ZUQaOA">TotallyNewTool</span></span>',
  );
});

test("NotebookEdit body：三态文案 + 整段 new_source", () => {
  const renderer = resolveToolRenderer("NotebookEdit", ctx);
  const ok = renderToStaticMarkup(
    createElement("div", null, renderer.body(ctx, { notebook_path: "/a/b.ipynb", new_source: "print(1)" } as never, {} as never, undefined as never, undefined as never) as never),
  );
  assert.match(ok, /Success/);
  assert.match(ok, /print\(1\)/);

  const failed = renderToStaticMarkup(
    createElement("div", null, renderer.body(ctx, { new_source: "x" } as never, { is_error: true } as never, undefined as never, undefined as never) as never),
  );
  assert.match(failed, /Failed/);

  const pending = renderToStaticMarkup(
    createElement("div", null, renderer.body(ctx, {} as never, undefined as never, undefined as never, undefined as never) as never),
  );
  assert.match(pending, /Pending/);
  assert.match(pending, /\[No content\]/);
});
