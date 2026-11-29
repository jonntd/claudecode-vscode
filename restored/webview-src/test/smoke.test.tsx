/**
 * smoke.test —— 还原组件的渲染烟雾测试。
 *
 * 策略：esbuild 打包本文件（tsx/jsx automatic）后用 node --test 运行。
 * useSignals 为全局 no-op（测试入口预先注入 globalThis）。
 * renderToStaticMarkup 下 effect 不执行，document 访问安全的组件均可渲染。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

// useSignals 运行时垫片（组件内 declare function 的全局解析目标）
(globalThis as Record<string, unknown>).useSignals = () => {};

import { Spinner } from "../components/Spinner";
import { ThinkingBlock } from "../components/ThinkingBlock";
import { ContentBlock } from "../components/ContentBlock";
import { EmptyState, MascotLogo } from "../components/EmptyState";
import { AutoModeFallbackBanner } from "../components/PermissionBanners";
import { SubagentTranscript } from "../components/SubagentTranscript";
import { ToolCard } from "../components/ToolCard";
import { renderMessageRow } from "../components/MessageRow";
import { ModalDiffProvider } from "../components/ModalDiffDialog";
import { basicToolRenderers } from "../components/ToolRenderersBasic";
import { webToolRenderers } from "../components/ToolRenderersWeb";

const render = (node: React.ReactNode) => renderToStaticMarkup(node as never);

const baseContext = {
  openURL: () => {},
  host: "vscode",
  fileOpener: { open: () => {}, openContent: () => {} },
  focusViewEnabled: false,
};

test("Spinner 渲染默认动词与图标", () => {
  const html = render(<Spinner permissionMode="default" status="running" />);
  assert.ok(html.includes("container_hc5dvw"), "container 类名");
  assert.ok(html.includes("·"), "动画模式初始图标 BRt[0]");
  assert.ok(html.includes("Claude is working"), "aria 隐藏说明");
});

test("Spinner 接受自定义动词词典", () => {
  const html = render(
    <Spinner spinnerVerbsConfig={{ mode: "replace", verbs: ["Testing"] }} status="running" />,
  );
  assert.ok(html.includes("container_hc5dvw"));
});

test("ThinkingBlock 空正文渲染静态摘要行", () => {
  const html = render(
    <ThinkingBlock
      thinkingBlock={{ thinking: "", signature: undefined }}
      context={baseContext}
      durationMillis={null}
    />,
  );
  assert.ok(html.includes("thinking_aHyQPQ"));
  assert.ok(html.includes("Thinking"));
  assert.ok(!html.includes("<details"), "空正文不可折叠");
});

test("ThinkingBlock 有正文渲染 details 手风琴", () => {
  const html = render(
    <ThinkingBlock
      thinkingBlock={{ thinking: "Let me analyze this." }}
      context={baseContext}
      durationMillis={2500}
    />,
  );
  assert.ok(html.includes("<details"));
  assert.ok(html.includes("Thought for 3s"), "2500ms → 3s 取整");
  assert.ok(html.includes("Let me analyze this."));
});

test("ContentBlock text 块渲染", () => {
  const html = render(
    <ContentBlock
      content={{ content: { type: "text", text: "**hello** world" } } as never}
      context={baseContext as never}
    />,
  );
  assert.ok(html.length > 0);
  assert.ok(/hello/.test(html));
});

test("ContentBlock tool_reference 徽标", () => {
  const html = render(
    <ContentBlock
      content={{ content: { type: "tool_reference", tool_name: "Bash" } } as never}
      context={baseContext as never}
    />,
  );
  assert.ok(html.includes("toolReference_uq5aLg"));
  assert.ok(html.includes("<code>Bash</code>"));
});

test("ContentBlock 未知类型渲染 unsupported 提示", () => {
  const html = render(
    <ContentBlock
      content={{ content: { type: "mystery" } } as never}
      context={baseContext as never}
    />,
  );
  assert.ok(html.includes("Unsupported content type"));
  assert.ok(html.includes("mystery"));
});

test("ContentBlock thinking 块走手风琴分支（签名空 → 不可见 → details）", () => {
  const html = render(
    <ContentBlock
      content={{ content: { type: "thinking", thinking: "step 1", signature: "" } } as never}
      context={baseContext as never}
    />,
  );
  assert.ok(html.includes("thinking_aHyQPQ"), "DEt 手风琴样式类");
  assert.ok(html.includes("<details"), "可折叠");
});

test("ContentBlock thinking 签名解码为 narration → 内联展示分支", () => {
  // 真实 protobuf 签名：field2{ field1{ field8="narration" } } 的 base64（原 CEt 解码链）
  const html = render(
    <ContentBlock
      content={{ content: { type: "thinking", thinking: "step 1", signature: "Eg0KC0IJbmFycmF0aW9u" } } as never}
      context={baseContext as never}
    />,
  );
  assert.ok(html.includes("narrationSummary_o3SSrg"), "SEt narration 样式类");
});

test("ContentBlock thinking 签名解码失败/非 narration → 折叠分支", () => {
  const html = render(
    <ContentBlock
      content={{ content: { type: "thinking", thinking: "step 1", signature: "s" } } as never}
      context={baseContext as never}
    />,
  );
  assert.ok(html.includes("<details"), "无效签名回退手风琴");
});

test("EmptyState 渲染默认提示与吉祥物", () => {
  const html = render(<EmptyState context={baseContext as never} />);
  assert.ok(html.includes("What to do first? Ask about this codebase"));
  assert.ok(html.includes("#D97757"), "吉祥物品牌色");
});

test("AutoModeFallbackBanner 渲染 GMe 文案与 Continue/Stop", () => {
  const html = render(
    <AutoModeFallbackBanner
      session={{ logEvent: () => {} } as never}
      request={{ payload: {}, complete: () => {} }}
      openURL={() => {}}
    />,
  );
  assert.ok(html.includes("auto-mode-server-fallback-prompt"));
  assert.ok(html.includes("Continue to keep going in auto mode"));
  assert.ok(html.includes("Continue"));
  assert.ok(html.includes("Stop"));
});

test("SubagentTranscript 加载态渲染 Loading", () => {
  const session = {
    busy: { value: false },
    messages: { value: [] },
    mainAgentCalls: { value: [] },
    getSubagentTranscript: async () => ({ frames: [] }),
    permissionMode: { value: "default" },
    status: { value: "idle" },
    config: { value: { claudeSettings: { effective: { prefersReducedMotion: true } }, spinnerVerbsConfig: undefined } },
  };
  const html = render(
    <SubagentTranscript
      session={session as never}
      agent={{ taskId: "t1", prompt: "" } as never}
      running={false}
      renderRow={() => null}
    />,
  );
  assert.ok(html.includes("Loading…"));
  assert.ok(html.includes("notice_DfSQBw"), "加载分支仅渲染 notice");
});

test("ToolCard Bash 工具卡渲染（接线后的注册表）", () => {
  const bash = basicToolRenderers.find((r) => r.name === "Bash");
  assert.ok(bash, "注册表含 Bash");
  const header = bash!.header(baseContext as never, { command: "ls -la" });
  const headerText = typeof header === "string" ? header : JSON.stringify(header);
  assert.ok(headerText.includes("Bash"), `Bash header 显示工具名: ${headerText.slice(0, 120)}`);
  const body = bash!.body(baseContext as never, { command: "ls -la" }, undefined, undefined, {});
  const bodyText = typeof body === "string" ? body : JSON.stringify(body);
  assert.ok(bodyText.includes("ls -la"), `Bash body 展示命令: ${bodyText.slice(0, 160)}`);
  const html = render(
    <ToolCard
      // 原体 ca @186724：tool_use 内容块恒带三信号盒（O9n @269699-269704 直接访问）——
      // 夹具按原体补齐构造缺省（toolResult/questionReplay value undefined、progress value []）
      content={
        {
          content: { type: "tool_use", name: "Bash", input: { command: "ls -la" } },
          toolResult: { value: undefined },
          progress: { value: [] },
          questionReplay: { value: undefined },
        } as never
      }
      context={baseContext as never}
    />,
  );
  assert.ok(html.includes("root_ZUQaOA"), "工具卡根类名");
});

test("Edit 工具 body 挂载真身 DiffEditorInline（Monaco 装配接线）", () => {
  const edit = basicToolRenderers.find((r) => r.name === "Edit");
  assert.ok(edit, "注册表含 Edit");
  // 直接调 body（ToolCard 默认折叠不渲染 body；与 Bash 用例同模式）
  const body = edit!.body(baseContext as never, { file_path: "/proj/a.ts", old_string: "const a = 1;", new_string: "const a = 2;" }, undefined, undefined, {});
  // DiffEditorInline 消费 xse()（useModalDiff）——须在 Provider 内渲染（原版同语义）
  const html = render(<ModalDiffProvider>{body as never}</ModalDiffProvider>);
  assert.ok(html.includes("diffEditorWrapper_s6OFow"), "DiffEditorInline 包装类（DiffView 已接线，不再是 null 占位）");
  assert.ok(html.includes("clickOverlay_s6OFow"), "展开为模态的点击层");
});

test("renderMessageRow assistant 行渲染", () => {
  const session = {
    busy: { value: false },
    runningAgentCalls: { value: [] },
    messages: { value: [] },
    pastedContentId: { value: undefined },
    cwd: { value: "/tmp" },
    logEvent: () => {},
  };
  const message = {
    type: "assistant" as const,
    uuid: "u1",
    content: [{ key: "k1", content: { type: "text", text: "回答内容" } }],
  };
  const html = render(
    renderMessageRow(session as never, message as never, "row1", baseContext as never) as never,
  );
  assert.ok(html.includes("assistant-message"));
  assert.ok(html.includes("回答内容"));
  assert.ok(html.includes("Copy response"));
});

test("renderMessageRow meta 行渲染", () => {
  const session = { busy: { value: false }, runningAgentCalls: { value: [] }, messages: { value: [] }, pastedContentId: { value: undefined }, cwd: { value: "/tmp" }, logEvent: () => {} };
  const message = { type: "meta" as const, content: [{ key: "k", content: { type: "text", text: "上下文已压缩" } }] };
  const html = render(
    renderMessageRow(session as never, message as never, "m1", baseContext as never) as never,
  );
  assert.ok(html.includes("上下文已压缩"));
});

test("renderMessageRow slashCommandResult 单行走 ZRe 波浪分隔条（不再 ReferenceError）", () => {
  // 此前 MessageRow 仅 declare const ZRe 裸全局（构建产物无定义），本用例渲染即抛
  // ReferenceError 被 xR 错误边界（ContentBlock.tsx:350-366 failed→null）静默吞掉。
  const session = { busy: { value: false }, runningAgentCalls: { value: [] }, messages: { value: [] }, pastedContentId: { value: undefined }, cwd: { value: "/tmp" }, logEvent: () => {} };
  const message = {
    type: "user" as const,
    uuid: "u-slash",
    content: [{ key: "k", content: { type: "text", text: "<local-command-stdout>Set model to opusplan</local-command-stdout>" } }],
  };
  // ac(@187458)/Xjt(@188010) 把 <local-command-stdout> 文本解析为
  // {type:"slashCommandResult", result, isError:false}；result 无换行走 ZRe 分支。
  // "Set model to "（Kse @273308）前缀 → label="Switched to …" 且 shortLabel="Switched model"。
  const html = render(
    renderMessageRow(session as never, message as never, "m2", baseContext as never) as never,
  );
  assert.ok(html.includes("divider_VBlAgQ"), "ZRe 分隔条容器已渲染（引用不再缺失）");
  assert.ok(html.includes("Switched to opusplan"), "label 原文");
  assert.ok(html.includes("short_VBlAgQ") && html.includes("Switched model"), "model switch 前缀走 shortLabel 分支");
  assert.ok(html.includes("full_VBlAgQ"), "原文进 span.full_VBlAgQ");
});

test("工具注册表：basic 8 类 + web 14 类名称齐备", () => {
  const names = [...basicToolRenderers, ...webToolRenderers].map((r) => r.name);
  for (const expected of [
    "Bash", "PowerShell", "Read", "Write", "Edit", "Glob", "Grep", "ReadCoalesced",
    "AgentOutputTool", "Artifact", "Agent", "TodoWrite", "TaskOutput", "WebFetch",
    "WebSearch", "ToolSearch", "Skill", "AskUserQuestion", "ExitPlanMode", "Search",
    "SendUserFile", "SandboxNetworkAccess",
  ]) {
    assert.ok(names.includes(expected), `注册表缺少 ${expected}`);
  }
});

test("每个 renderer 的 header 返回非空内容", () => {
  for (const r of [...basicToolRenderers, ...webToolRenderers]) {
    const header = r.header(baseContext as never, {});
    assert.ok(header !== undefined && header !== null && header !== "", `${r.name} header 为空`);
  }
});
