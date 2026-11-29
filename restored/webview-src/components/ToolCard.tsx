/**
 * ToolCard —— tool_use 工具卡渲染（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   kse @269669（16L）工具卡入口：details/summary 结构
 *   M9n @269685  engine 覆盖 name/input（仅 void 0 走回退分支，显式 null 也走覆盖）
 *   P9n @269693  标题 = 注册表 .header(ctx, input)
 *   O9n @269697  内容 = 注册表 .body(ctx, input, result, progress, extras)
 *   Eg  @269634  工具渲染注册表（24 类按 name 匹配 + 3 种 fallback）：
 *
 *     WEe→AgentOutputTool  UEe→Artifact     tW→Bash        dIe→PowerShell
 *     ZEe→TaskOutput       mIe→Agent        bIe→TodoWrite  nIe→Read
 *     rW→Write             oW→Edit          oIe→Glob       rIe→Grep
 *     hIe→Search           _Ie→WebFetch     iW→ExitPlanMode
 *     JEe→ReadCoalesced    Cse→(fileOpener) pIe→SendUserFile
 *     fIe→Skill            GEe→AskUserQuestion  yIe→WebSearch
 *     vIe→ToolSearch       uIe→SandboxNetworkAccess   （+条件 tIt）
 *
 *     fallback："Task"→"Agent" 改名匹配；$Et(e)→QEe（重命名/未知工具，
 *     含 toolName+displayName）；sW(e)→cIe（MCP 工具，serverName+toolName）；
 *     否则 Sse（通用）。均继承基类 uo。
 *
 * CSS 模块：Ft（toolCard 模块，单行对象未入 styles.ts，本地内联）。
 * hooks 语义：Dt=useSignals  m/k=createElement  ju=React.memo
 */

import { Fragment, type ReactNode } from "react";
declare function useSignals(): void;
import type { HostContext } from "./MessageRow";
import { ToolRendererBase, basicToolRenderers } from "./ToolRenderersBasic";
import { QEe, Sse, cIe, createWebToolRenderers, fileOpenerOf } from "./ToolRenderersWeb";

/* 工具卡样式模块（原符号 Ft @266819 —— 单行对象未入 styles.ts，本地内联） */
const Ft = {
  root: "root_ZUQaOA",
  toolSummary: "toolSummary_ZUQaOA",
  toolNameText: "toolNameText_ZUQaOA",
  toolNameTextSecondary: "toolNameTextSecondary_ZUQaOA",
  toolNameTextSecondaryPlaintext: "toolNameTextSecondaryPlaintext_ZUQaOA",
  toolBody: "toolBody_ZUQaOA",
  toolBodyPlainText: "toolBodyPlainText_ZUQaOA",
  toolBodyGrid: "toolBodyGrid_ZUQaOA",
  toolBodyRow: "toolBodyRow_ZUQaOA",
  toolBodyRowLabel: "toolBodyRowLabel_ZUQaOA",
  toolBodyRowContent: "toolBodyRowContent_ZUQaOA",
  toolBodyRowContent_disableClipping: "toolBodyRowContent_disableClipping_ZUQaOA",
  // 注意:原模块**没有 toolName 键**(kse 的标题包装 span className=Ft.toolName=
  // undefined→无类名);此前错加 toolNameText_ZUQaOA 使标题 span 带了正文类名
  // (第二十六轮 DOM 对照发现)。
} as const;

/* 待还原子组件/辅助（调用形态 1:1，实现按行号还原） */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}

/** 工具渲染基类 uo 与 24 个注册表类的 header/body 实现 */
export interface ToolRenderer {
  name: string;
  header: (ctx: HostContext, input: unknown) => ReactNode;
  body: (
    ctx: HostContext,
    input: unknown,
    result: unknown,
    progress: unknown,
    extras: {
      interruptedByShutdown?: unknown;
      toolDenialUnanswered?: unknown;
      toolUseResult?: unknown;
      questionReplay?: unknown;
    },
  ) => ReactNode;
  /** 权限卡分派（HAn @288005）：uo 默认返回 null */
  permissionRequest?: (
    ctx: HostContext,
    input: unknown,
    onInputChange?: unknown,
    channel?: unknown,
  ) => ReactNode;
  hidden?: boolean;
}

// 基础工具渲染器(原 tW/dIe/nIe/rW/oW/oIe/rIe/JEe @268072-269253)——
// 此前空数组 → 一切工具落 GenericToolRenderer(仅名字、无 body)= 工具卡裸名
const BASIC_REGISTRY: Array<ToolRenderer> = [...basicToolRenderers];

/** XEe @5212881 —— Claude in Chrome 工具的 MCP 名前缀 */
const CHROME_TOOL_PREFIX = "mcp__claude-in-chrome__";

/** $Et @5212881 —— 是否 Claude in Chrome 工具（→ QEe） */
function isChromeTool(name: string): boolean {
  return name.startsWith(CHROME_TOOL_PREFIX);
}
/** sW @5228772 —— 是否 MCP 工具（→ cIe） */
function isMcpTool(name: string): boolean {
  return name.startsWith("mcp__");
}

/**
 * Eg @269634 —— 工具渲染注册表解析
 * （原实现每次调用新建 24 个实例；此处还原为静态表 + fallback）
 */
export function resolveToolRenderer(toolName: string, context: HostContext): ToolRenderer {
  // Eg @269634：fileOpener 注入的类每次调用重建实例——此处按 context 重建 web 系
  const registry: Array<ToolRenderer> = [...BASIC_REGISTRY, ...createWebToolRenderers(fileOpenerOf(context))];
  const effectiveName = toolName === "Task" ? "Agent" : toolName;
  const match = registry.find((r) => r.name === effectiveName);
  if (match) return match;
  // 原版 Eg 尾部：$Et（Chrome）→ sW（MCP）→ Sse（未知）
  if (isChromeTool(effectiveName)) return new QEe(effectiveName);
  if (isMcpTool(effectiveName)) return new cIe(effectiveName);
  return new Sse(effectiveName);
}

/* ------------------------------------------------------------------ */
/* M9n / P9n / O9n @269685-269705                                       */
/* ------------------------------------------------------------------ */

/**
 * 引擎卡片（原体 kLn @277585 useMemo 产出：{ ...DTt(@275187) shown, editedBy, frameBody }）。
 * 调用点 @282007 `engineCard: i?.card` / @305556 `engineCard: b?.card`——
 * 可选链只产 void 0 或对象，不产显式 null；frameBody @277617 无条件构造（恒为函数）。
 */
interface EngineCard {
  /** DTt @275190：name 恒为字符串（use.tool 或 block.name） */
  name: string;
  input: unknown;
  result: unknown;
  /** 原体 @277617：真实卡片恒为函数；kse @269681 直接调用，无守卫 */
  frameBody: (n: ReactNode) => ReactNode;
}

/** M9n @269685 —— engine 卡片覆盖 name/input */
function effectiveContent(
  content: ToolUseContent,
  engineCard?: EngineCard,
): { name: string; input: unknown } {
  const inner = content.content;
  // 原体 @269686: return t === void 0 ? n : { ...n, name: t.name, input: t.input }
  // ——仅 void 0 走回退分支（显式 null 也走覆盖分支：t.name 属性访问同步抛
  // TypeError）；非 void 0 即无条件覆盖 name/input（非 nullish 合并），保留 inner 其余字段
  return engineCard === void 0
    ? inner
    : { ...inner, name: engineCard.name, input: engineCard.input };
}

/** 标题文本 = 注册表 .header(ctx, input) */
function toolHeaderText(
  content: ToolUseContent,
  effective: { name: string; input: unknown },
  context: HostContext,
): ReactNode {
  return resolveToolRenderer(effective.name, context).header(context, effective.input);
}

/** 卡片主体 = 注册表 .body(ctx, input, result, progress, extras) */
function toolCardBody(
  content: ToolUseContent,
  effective: { name: string; input: unknown },
  context: HostContext,
  engineCard?: EngineCard,
): ReactNode {
  // 原体 @269699-269704（压缩原版 webview/index.js 字节偏移 5242044 同形核实）:
  //   i === void 0 ? e.toolResult.value : i.result, e.progress.value,
  //   { ..., questionReplay: e.questionReplay.value }
  // ——三属性**直接访问、无可选链**。ca @186724 的 tool_use 内容块恒带三信号
  // getter（toolResultSignal=Le()/progressSignal=Le([])/questionReplaySignal=Le()），
  // 真实链不抛；缺属性的对象非 ca 形状，按原体在属性访问处同步抛 TypeError。
  // 此前可选链 `?.` 静默吞（缺属性回退 undefined）——「可选链静默吞」缺陷类清除，
  // 无守卫、不加防御；构造点（store/夹具）须按原体 ca 缺省产出三属性。
  return resolveToolRenderer(effective.name, context).body(
    context,
    effective.input,
    engineCard === void 0 ? content.toolResult.value : engineCard.result, // 原体 @269699
    content.progress.value, // 原体 @269700
    {
      interruptedByShutdown: content.toolResultInterruptedByShutdown,
      toolDenialUnanswered: content.toolResultDenialUnanswered,
      toolUseResult: content.toolUseResult,
      questionReplay: content.questionReplay.value, // 原体 @269704
    },
  );
}

/* ------------------------------------------------------------------ */
/* 工具 use 内容类型                                                     */
/* ------------------------------------------------------------------ */

export interface ToolUseContent {
  content: { type: "tool_use"; name: string; input: unknown; [k: string]: unknown };
  /** 原体 ca @186724 toolResultSignal=Le()——信号盒恒存在（value 缺省 undefined），必选 */
  toolResult: { value?: unknown };
  /** 原体 ca @186724 progressSignal=Le([])——信号盒恒存在（value 缺省 []），必选 */
  progress: { value?: unknown };
  toolResultInterruptedByShutdown?: unknown;
  toolResultDenialUnanswered?: unknown;
  toolUseResult?: unknown;
  /** 原体 ca @186724 questionReplaySignal=Le()——信号盒恒存在（value 缺省 undefined），必选 */
  questionReplay: { value?: unknown };
  version?: unknown;
  [k: string]: unknown;
}

/* ------------------------------------------------------------------ */
/* kse @269669 —— 工具卡入口                                            */
/* ------------------------------------------------------------------ */

export function ToolCard({
  content,
  context,
  engineCard,
}: {
  content: ToolUseContent;
  context: HostContext;
  engineCard?: EngineCard;
}): ReactNode {
  useSignals();
  const effective = effectiveContent(content, engineCard);
  // 注册表标记 hidden 的工具整卡隐藏（原版仅 vIe/ToolSearch @269524 hidden=!0）
  const renderer = resolveToolRenderer(effective.name, context);
  // 原体 @269670: if (Eg(i.name, t).hidden) return null; —— 渲染 header 之前查注册表实例的 hidden
  if (renderer.hidden) return null;
  const header = renderer.header(context, effective.input);
  const body = toolCardBody(content, effective, context, engineCard);
  return (
    <div className={Ft.root}>
      <summary className={Ft.toolSummary}>
        <span className={(Ft as unknown as { toolName?: string }).toolName}>{header}</span>
      </summary>
      {/* 原体 @269681: n === void 0 ? r : n.frameBody(r) —— 仅 void 0 走自有 body；
          否则直接调用 frameBody（kLn @277617 无条件构造恒存在，缺省即 TypeError，不加守卫） */}
      {engineCard === void 0 ? body : engineCard.frameBody(body)}
    </div>
  );
}

export default ToolCard;
