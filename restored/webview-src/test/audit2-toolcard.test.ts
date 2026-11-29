/**
 * audit2-toolcard.test —— audit2 批次「工具卡与字符」修复钉死（先红后绿）。
 *
 * 修复项与原版锚点（restored/webview/index.pretty.js）：
 *   ① ToolCard hidden 检查目标错误（高）——原体 kse @269669-269673：
 *       let i = M9n(e, n); if (Eg(i.name, t).hidden) return null;
 *     在渲染 header **之前**查注册表实例（Eg 解析结果）的 hidden。
 *     缺陷版先调 renderer.header(...) 再查 header 返回值的 .hidden——
 *     ReactNode 无 hidden 属性 → 恒不命中，ToolSearch（vIe @269522
 *     hidden=true）等隐藏工具整卡漏藏。
 *   ② M9n 无条件覆盖 ——原体 @269685-269687：
 *       function M9n(e, t) { let n = e.content;
 *         return t === void 0 ? n : { ...n, name: t.name, input: t.input }; }
 *     缺陷版对 name/input 做 nullish 合并（??），engineCard 显式 nullish
 *     字段错误回退 inner 值；原体是有 engineCard 即无条件覆盖。
 *   ③ Ip 转义字符 ——原体 @178440：
 *       return Zu(e).replace(/\n/g, "␤").replace(/\t/g, "␉");
 *     \n → ␤（U+2424 SYMBOL FOR NEWLINE）；缺陷版写成 ␀（U+2400
 *     SYMBOL FOR NULL）字符手误。SandboxDialog/SkillsDialog 两处同源副本。
 *
 * 契约参照 audit-fixes.test.ts / recovered-RepoMismatchDialog.test.ts：
 * 首行 import "./setup"（jsdom 全局 + useSignals no-op 垫片）；createRoot
 * 真挂载 + flush；单文件跑法：
 *   esbuild --bundle webview-src/test/audit2-toolcard.test.ts --platform=node
 *     --format=cjs --jsx=automatic --external:jsdom
 *     --outfile=audit2-toolcard.test.cjs   （outfile 落 restored/ 仓库根）
 *   node --test audit2-toolcard.test.cjs
 */

import "./setup";

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { ToolCard, resolveToolRenderer, type ToolUseContent } from "../components/ToolCard";
import { vIe } from "../components/ToolRenderersWeb";
import { SandboxDialog, type SandboxStatus } from "../components/SandboxDialog";
import {
  SkillsDialog,
  type CommandRegistryLike,
  type SkillsController,
} from "../components/SkillsDialog";

/* 原体 U+2424 ␤（SYMBOL FOR NEWLINE）/ U+2400 ␀（SYMBOL FOR NULL）/ U+2409 ␉ */
const NEWLINE_SYMBOL = "\u2424";
const NULL_SYMBOL = "\u2400";
const TAB_SYMBOL = "\u2409";

// overlay/Dialog 卸载清理用裸 HTMLElement instanceof（setup.ts 未注入 DOM 构造器），
// 与 recovered-RepoMismatchDialog.test.ts 同款：从 jsdom window 补挂，不覆盖已有值
const gGlobals = globalThis as unknown as Record<string, unknown>;
const J = window as unknown as Record<string, unknown>;
for (const ctor of ["HTMLElement", "Element", "Node", "KeyboardEvent", "MouseEvent"]) {
  if (!(ctor in gGlobals)) {
    Object.defineProperty(gGlobals, ctor, {
      value: J[ctor],
      writable: true,
      configurable: true,
    });
  }
}

// HostContext 最小形态：renderContent @266940（Bash renderOutput 的 OUT 行用）
const ctx = {
  fileOpener: { open() {}, openContent() {} },
  renderContent: () => null,
} as never;

const flush = () => new Promise<void>((r) => setTimeout(r, 60));

/** createRoot 真挂载（jsdom 全局由 ./setup 注入）；返回容器与卸载函数 */
async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(node);
  await flush();
  return {
    container,
    text: () => container.textContent ?? "",
    html: () => container.innerHTML,
    unmount: () => {
      root.unmount();
      container.remove();
    },
  };
}

/* ------------------------------------------------------------------ */
/* ① ToolCard hidden 注册表检查（原体 @269669-269673）                    */
/* ------------------------------------------------------------------ */

describe("audit2-① ToolCard hidden 注册表检查先于 header 渲染", () => {
  // 原体 ca @186724：tool_use 内容块恒带三信号盒（toolResult/progress/questionReplay，
  // 构造缺省 value: undefined/[]/undefined）——O9n @269699-269704 直接访问，夹具按原体补齐
  const hiddenToolContent = {
    content: { type: "tool_use", name: "ToolSearch", input: { query: "select:foo" } },
    toolResult: { value: { content: "" } },
    progress: { value: [] },
    questionReplay: { value: undefined },
  } as unknown as ToolUseContent;

  test("注册表实例标记 hidden 的工具整卡 return null，且 header/body 均不调用", async () => {
    // vIe @269522 —— ToolSearch 在注册表里 hidden=true（整卡隐藏）
    const renderer = resolveToolRenderer("ToolSearch", ctx);
    assert.equal(renderer.name, "ToolSearch");
    assert.equal(renderer.hidden, true);

    // 原体顺序：Eg(i.name, t).hidden 为真 → return null（早于 P9n header / O9n body）
    const calls: string[] = [];
    const proto = vIe.prototype as unknown as {
      header: (...a: unknown[]) => unknown;
      body: (...a: unknown[]) => unknown;
    };
    const origHeader = proto.header;
    const origBody = proto.body;
    try {
      proto.header = function (this: unknown, ...a: unknown[]) {
        calls.push("header");
        return origHeader.apply(this, a);
      };
      proto.body = function (this: unknown, ...a: unknown[]) {
        calls.push("body");
        return origBody.apply(this, a);
      };
      const m = await mount(
        createElement(ToolCard, { content: hiddenToolContent, context: ctx } as never),
      );
      try {
        assert.equal(m.html(), "", "hidden 工具整卡必须 return null（原体 @269670）");
        assert.deepEqual(calls, [], "hidden 工具不得调用 header/body（检查须先于渲染）");
      } finally {
        m.unmount();
      }
    } finally {
      proto.header = origHeader;
      proto.body = origBody;
    }
  });

  test("对照：非 hidden 工具（Bash）仍正常渲染 header（防过修）", async () => {
    const content = {
      content: { type: "tool_use", name: "Bash", input: { command: "echo hi" } },
      toolResult: { value: { content: "hi" } },
      progress: { value: [] }, // 原体 ca @186724 构造缺省
      questionReplay: { value: undefined }, // 原体 ca @186724 构造缺省
    } as unknown as ToolUseContent;
    const m = await mount(createElement(ToolCard, { content, context: ctx } as never));
    try {
      assert.equal(resolveToolRenderer("Bash", ctx).hidden ?? false, false);
      assert.match(m.text(), /Bash/);
    } finally {
      m.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ② M9n engineCard 无条件覆盖（原体 @269685-269687）                     */
/* ------------------------------------------------------------------ */

describe("audit2-② M9n engineCard name/input 无条件覆盖", () => {
  test("engineCard.input 显式 undefined 不得回退 inner.input", async () => {
    // 未知工具 → Sse 兜底（基类 header/body 对 nullish input 安全），
    // 使 input: undefined 的覆盖语义可观测而不崩溃。
    const content = {
      content: { type: "tool_use", name: "TotallyNewTool", input: { inner_marker: "FROM-INNER" } },
      toolResult: { value: { content: "out" } },
      progress: { value: [] }, // 原体 ca @186724 构造缺省
      questionReplay: { value: undefined }, // 原体 ca @186724 构造缺省
    } as unknown as ToolUseContent;
    // frameBody 必备:原体 kLn 产卡恒带 frameBody(@277617),kse JSX @269681 为直接调用——
    // 夹具须镜像真实卡片形态(ToolCard 成对修复后的原体语义,缺 frameBody 即抛)。
    const engineCard = { name: "TotallyNewTool", input: undefined, result: undefined, frameBody: (n: unknown) => n };
    const m = await mount(
      createElement(ToolCard, { content, context: ctx, engineCard } as never),
    );
    try {
      const text = m.text();
      assert.equal(
        text.includes("FROM-INNER"),
        false,
        "原体 @269686 input: t.input 无条件覆盖——engineCard.input=undefined 时不得回退 inner.input",
      );
    } finally {
      m.unmount();
    }
  });

  test("对照：engineCard 非空 name/input 照常覆盖 inner（防过修）", async () => {
    const content = {
      content: { type: "tool_use", name: "Bash", input: { command: "echo INNER" } },
      toolResult: { value: { content: "out" } },
      progress: { value: [] }, // 原体 ca @186724 构造缺省
      questionReplay: { value: undefined }, // 原体 ca @186724 构造缺省
    } as unknown as ToolUseContent;
    const engineCard = { name: "Bash", input: { command: "echo ENGINE" }, result: undefined, frameBody: (n: unknown) => n };
    const m = await mount(
      createElement(ToolCard, { content, context: ctx, engineCard } as never),
    );
    try {
      const text = m.text();
      assert.match(text, /echo ENGINE/, "engineCard.input 非空时覆盖 inner.input");
      assert.equal(text.includes("echo INNER"), false, "被覆盖的 inner.input 不得出现");
    } finally {
      m.unmount();
    }
  });
});

/* ------------------------------------------------------------------ */
/* ③ Ip 换行转义符 ␤（原体 @178440）                                     */
/* ------------------------------------------------------------------ */

describe("audit2-③ Ip 换行转义为 ␤(U+2424) 而非 ␀(U+2400)", () => {
  const sandboxStatus = {
    supported: true,
    enabled: true,
    enabled_in_settings: true,
    overrides_locked: false,
    unsandboxed_fallback: false,
    auto_allow_available: false,
    no_sandbox_allowed: false,
    mode: "regular",
    locked: false,
    dependencies: { errors: [], warnings: [] },
    excluded_commands: ["claude alpha\nbeta", "claude gamma\tdelta"],
    restrictions: {
      fs_deny_read: [],
      fs_allow_read: [],
      fs_allow_write: [],
      fs_deny_write: [],
      network_managed: false,
      network_allowed_domains: [],
      network_denied_domains: [],
      unix_sockets: [],
      ignored_glob_patterns: [],
    },
  } as unknown as SandboxStatus;

  test("SandboxDialog excluded_commands：\\n → ␤、\\t → ␉，全页无 ␀", async () => {
    const m = await mount(
      createElement(SandboxDialog, {
        load: async () => sandboxStatus,
        onEdit: async () => ({ dialog: sandboxStatus }),
        onClose: () => {},
      } as never),
    );
    try {
      const text = m.text();
      assert.match(
        text,
        new RegExp(`alpha${NEWLINE_SYMBOL}beta`),
        "原体 @178440：\\n 转义为 ␤(U+2424 SYMBOL FOR NEWLINE)",
      );
      assert.match(
        text,
        new RegExp(`gamma${TAB_SYMBOL}delta`),
        "\\t → ␉(U+2409)（原体一致，固定对照）",
      );
      assert.equal(
        text.includes(NULL_SYMBOL),
        false,
        "缺陷版把 \\n 写成 ␀(U+2400 SYMBOL FOR NULL)——修复后不得再出现",
      );
    } finally {
      m.unmount();
    }
  });

  test("SkillsDialog load 失败文案（hFt→Ip）：\\n → ␤ 而非 ␀", async () => {
    const registry = {
      version: 0,
      subscribe: () => () => {},
      getCommandsBySection: () => ({}),
    } as unknown as CommandRegistryLike;
    const skills = {
      load: () => Promise.reject(new Error("skills load\nboom")),
      onSetState: async () => ({ dialog: {} }),
    } as unknown as SkillsController;
    const m = await mount(
      createElement(SkillsDialog, {
        commandRegistry: registry,
        skills,
        onSelect: () => {},
        onClose: () => {},
      } as never),
    );
    try {
      const alert = m.container.querySelector('[role="alert"]');
      const text = alert?.textContent ?? m.text();
      assert.match(
        text,
        new RegExp(`skills load${NEWLINE_SYMBOL}boom`),
        "SkillsDialog 的 Ip 同源副本：\\n 转义为 ␤(U+2424)",
      );
      assert.equal(text.includes(NULL_SYMBOL), false, "不得再出现 ␀(U+2400)");
    } finally {
      m.unmount();
    }
  });
});
