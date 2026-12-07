/**
 * MessageRow —— 消息行渲染（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   rFn  @305467  查找 tool_use 对应的行 key（重定向/重试定位用）
 *   sFn  @305503  助手行 + engine surface 包装（memo, 比较器 WLe）
 *   YRe  @305511  助手消息行（data-testid="assistant-message"）
 *   aFn  @305618  用户行 + engine surface 包装（memo）
 *   bFt  @305625  用户消息行（userMessage 容器 + 内容分派 switch）
 *   vFt  @305980  提取消息全文（prompt 文本）
 *   lFn  @305988  通知横幅（notices）
 *   zA   @305994  消息行分发器（user/assistant/meta/compact/refusal_fallback）
 *   yFt  @306096  meta 消息行（metaMessageLines）
 *   WLe  @280385  memo 比较器（isPartial 强制重渲，否则浅比较白名单字段）
 *
 * 本轮还原的 17 个子组件（原 pc() 占位 → 真实实现）：
 *   pTe  @286757  消息 meta 行（placement=response|prompt，时间戳 + tooltip）
 *   Xw   @277446  engine tool_use/tool_result 表面（外壳 1:1；深层 kLn/DTt 等已实装，见下）
 *   ILe  @277133  engine 消息行状态容器（同上）
 *   TRt  @277413  engine reads 折叠组外壳
 *   $Le  @280523  engine tool group 折叠组外壳
 *   yAt  @280630  engine prompt 来源标签
 *   oDt  @281900  tool_use 行操作（Run in background 行 / 后台子代理状态行）
 *   aFt  @302706  assistant 书签按钮（Bookmark response）
 *   GDt  @286803  消息评分条（data-message-rating，positive/negative + feedback 弹窗）
 *   HRe  @302889  文件引用胶囊（ideSelection/ideOpenedFile → Soe pill）
 *   vA   @274943  通知行（details/summary 可展开；id=WQZQUQ 模块）
 *   CAt  @280680  IDE diagnostics 面板（HTn 汇总 + openContent）
 *   uTe  @286507  用户行操作（fork/rewind 弹出菜单 + qae 确认弹窗）
 *   bTt  @274989  peer 消息卡（details/summary + preview）
 *   gTt  @274939  通知横幅组（hidden 时不渲染）
 *   cTt  @274844  compact 边界行（bA=DGhSIw 模块，chevron 切换）
 *   YDt  @286892  refusal_fallback 行（一次 shown 埋点）
 * 连带还原：EAn/qae @286331、jae/LA/mm、mRn/gRn/iDt/nDt/hRn/fRn/pRn/JAt、
 *   lLe/mTt/vTt/_Tt/fpe/wW/jy/hpe/ppe/tUe/La、TW/fae/i0/RW/CLn/py/hy/gae/TLe/LRt/
 *   IRt/ERt/xg/D7/kre/_At/BTn/Ise/kIe/aW/Ig/HTn、afe/e4/gj/I$e/S$e/k$e/fj/av/k0/sKt/C$e、
 *   r8/ype/CUe/Epe、图标 Fe/SIe/CIe/j1/Tb/ly/$5/aH/sH/d7e/h7e/m7e/f7e、Soe/ff、
 *   m8/g8/f8/I0/CVe/wVe/jpe/h8/SVe/kVe/BVe/Qpe/zV/tDt/eDt、zIe/UIt 占位。
 * 引擎树渲染链（本轮还原）：_A @275364（Edited by 插件清单）、n0 @277241（插件标记
 *   容器）、uy @276700（引擎树渲染器：CW 错误边界 + yRt 上下文 + xRt 节点分派 +
 *   vLn Input/_Ln Select；zTt Markdown @275439、lRt Svg @276283 深层保持占位）、
 *   LLe @277263（held 占位锚点）、连带 ss=HKVJBw 模块、CW @275395、dRt/sLn 色表、
 *   pRt/fRt/mLn 样式规整、IW/yLn/wRt/CRt/bLn/_Rt/gLn/Mb、mRt/xLe/gRt/bRt/vRt 输入态、
 *   Bn @177608（computed signal 最小运行时等价）。
 * 引擎深层保持占位并注明行号（与 ChatAreaParts 引擎骨架策略一致）：
 *   zTt/lRt（引擎 Markdown/Svg）、DUe @187580（通知解析）、Hd、ty @265280。
 * 引擎深层已 1:1 实装（audit2 批次，原体锚点见各定义处；钉死测试
 *   test/audit2-mrow-engine.test.ts）：
 *   kLn @277572（卡片合成：frame 走 xA @277664）、DTt @275187 / NTt @275203 /
 *   MTt @275243 / uIn @275229 / sae @275168（OTt@275278×oae@275166×TTt）/
 *   aae @275173（pLe@275268×cIn）·ATt @275180、oae、Yw @276977（wLe @276972 /
 *   LW @276968 / SRt @276989）。Xw 的 block=tool_use 内容对象内层（原体 @277521/@277527）。
 *
 * CSS 模块：Bt = chatLayout（07S1Yg）；q1 = visuallyHidden（ZQjaqw）；
 *   gf=FISVxg / zu=n2luCQ / Wb=v41KHw / id=WQZQUQ / $i=mLbNFw(abovePrompt) 从 ../styles 导入；
 *   bA=DGhSIw / mf=v2CdxQ / Kae=qaaThQ / OW=1z-gnA / Mae=Ahxk3Q / hU=tS4bCQ /
 *   b5=lcdCYQ / Gae=tqa0Tg / K5=BIoFGQ / ss=HKVJBw 本地内联（styles.ts 未收录）。
 * hooks 语义：G=useRef  B=useState  ut=useCallback  At=useMemo  Z=useEffect
 *           ni=useLayoutEffect  lk=useReducer  Dt=useSignals  ju=React.memo(自定义比较)
 *           me/na=Fragment  sk=createContext  ak=useContext
 */

import { sanitizeVisibleText } from "../textSanitize"; // 原 Yg @3602998 文本消毒真身
import {
  Component,
  Fragment,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect as ni,
  useMemo,
  useReducer as lk,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createContext as sk } from "react";

declare function useSignals(): void;
// ZRe：折叠标签行（原 @303362-303425 逐字转写真身 ./ZRe；裸全局 declare 已替换为 import）
import { ZRe } from "./ZRe";
import { chatLayout as Bt } from "../styles";
import {
  stylesFISVxg as gf,
  stylesn2luCQ as zu,
  stylesv41KHw as Wb,
  stylesWQZQUQ as id,
  abovePrompt as $i,
} from "../styles";
import { ContentBlock, IC as MarkdownIc } from "./ContentBlock";
import { bookmarkListForSession as zIeReal, toggleBookmarkForMessage as UItReal } from "./ChatAreaParts";
import { useEngineSite, type SiteHandlers } from "./engineSite"; // pf @5384627 引擎站点编排 hook
import { EngineSvgImage } from "./EngineTreeView"; // lRt @276283 的绘制体（见 engineSvg.ts）
import type { ParsedSvg } from "../engineSvg"; // jTt/qTt 净化产物形状
import { DH } from "./MarkdownRenderer"; // @261514 react-markdown 等价入口（zTt 富分支复用）
import { resolveToolRenderer } from "./ToolCard"; // Eg @269634 注册表真身
import { expandPattern } from "../timePattern"; // y$e @3680369 strftime 展开器
import { withPastedRewrite } from "../pastedContent"; // VN @305631 / D$e / _8 真身
// Er @266865 —— 次级行（secondaryLine_mLrg7g）；TA @286725 —— footer tooltip（已在 SmallComponents 还原）
import { SecondaryLine as Er, FooterTooltip as TA, CopyButton } from "./SmallComponents";
// IA @282198 —— 反馈对话框（评分条 negative 分支打开）
import { FeedbackDialog as IA } from "./FeedbackDialog";
// tr @272172 —— 通用对话框外壳（占位；qae 弹窗使用）
import { Dialog as TRD } from "./placeholders";

/* ------------------------------------------------------------------ */
/* 待还原辅助（保留原符号名，来源见注释；后续 pass 逐个还原）            */
/* ------------------------------------------------------------------ */

/** 非组件辅助函数占位：调用形态 1:1；真实现见下方各 const 定义 */
function hp<T>(symbol: string, _line: number): T {
  return undefined as unknown as T;
}

/** 子组件占位：JSX 调用形态 1:1，实现待还原 */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}

const dIt = ((message: ChatMessage, hiddenFn: (c: unknown) => { hidden: boolean }) => { let toolName: string | undefined; for (const block of message.content) { const inner = block.content; if (inner.type === "text") return cA; if (inner.type === "tool_use" && toolName === undefined) { toolName = (inner as { name: string }).name; } } return toolName ?? cA; }) as unknown as (m: unknown, f: (c: unknown) => unknown) => string;
/**
 * Eg @269634 —— 工具渲染注册表解析。
 * 真身就在 ToolCard（24 类 + QEe/cIe/Sse 三种 fallback），这里直接转发，
 * 不再维护「已知工具名白名单」——白名单会让真正的渲染器整卡被误隐藏。
 */
const Eg = ((toolName: string, ctx: HostContext) => resolveToolRenderer(toolName, ctx)) as unknown as (
  name: unknown,
  ctx: unknown,
) => { hidden: boolean };
const cA = "Claude"; // @270280 原文
const LIe = ((name: string) => `${cA}, ${name}`) as unknown as (r: unknown) => string;
export const yW = ((message: ChatMessage) => message.content.filter((b) => b.content.type === "text").map((b) => (b.content as { type: "text"; text: string }).text).join("")) as unknown as (m: unknown) => string;
/** iLe @305557 —— 是否显示 assistantActions（原文语义：有可渲染文本回复） */
const iLe = ((message: ChatMessage) =>
  message.content.some((b) => b.content.type === "text")) as unknown as (m: unknown) => boolean;
const Dm = ((m: { parentToolUseId?: string; sdkParentToolUseId?: string }) => !!m.parentToolUseId || !!m.sdkParentToolUseId) as unknown as (m: unknown) => boolean;
/** Hd @1900xx —— 文本块是否为脱敏占位（引擎过滤；占位恒 false） */
const Hd = ((c: { text?: string }) => !c.text?.trim() || c.text.trim() === "") as unknown as (c: unknown) => boolean;
/** VN @305631 —— pasted-content 重写（真身见 ../pastedContent 的 withPastedRewrite） */
const VN = withPastedRewrite as unknown as (text: string, origin: unknown, id: unknown) => string;
/**
 * ca @3596392 —— 内容块模型类（content/partial/narrationHint/key + 全部响应式信号）。
 * 语义要点：
 *   - partial 构造时起算 startTime；updated() 在距上次修改 >30s 时清 startTime
 *     （流式中断后重新计时的原版行为）；
 *   - setToolResult/clearToolResult/setQuestionReplay/complete/adoptTiming 均递增
 *     revision 并刷新 lastModifiedTime，供 UI 判断重绘；
 *   - durationMillis：有 endTime 用区间，否则按 now-startTime 实时算；无 startTime → null。
 */
class ContentBlockModel {
  content: unknown;
  partial: boolean;
  narrationHint: unknown;
  key: unknown;
  toolResultSignal = new StoreSignal<unknown>(undefined);
  progressSignal = new StoreSignal<unknown[]>([]);
  questionReplaySignal = new StoreSignal<unknown>(undefined);
  resultInterruptedByShutdown = false;
  resultToolDenialUnanswered: unknown = undefined;
  resultToolUseResult: unknown = undefined;
  revision = 0;
  endTime: number | null = null;
  startTime: number | null = null;
  lastModifiedTime = Date.now();

  constructor(content: unknown, partial = false, narrationHint?: unknown, key: unknown = Math.random()) {
    this.content = content;
    this.partial = partial;
    this.narrationHint = narrationHint;
    this.key = key;
    if (this.partial) this.startTime = Date.now();
  }

  get toolResult() {
    return this.toolResultSignal;
  }
  get toolResultInterruptedByShutdown() {
    return this.resultInterruptedByShutdown;
  }
  get toolResultDenialUnanswered() {
    return this.resultToolDenialUnanswered;
  }
  get toolUseResult() {
    return this.resultToolUseResult;
  }
  get questionReplay() {
    return this.questionReplaySignal;
  }
  setQuestionReplay(value: unknown): void {
    this.questionReplaySignal.value = value;
    this.lastModifiedTime = Date.now();
    this.revision++;
  }
  get progress() {
    return this.progressSignal;
  }
  addProgress(_entry: unknown): void {}
  get version() {
    return this.revision;
  }
  get isPartial() {
    return this.partial;
  }
  updated(): void {
    if (this.lastModifiedTime && Date.now() - this.lastModifiedTime > 30000) this.startTime = null;
    this.lastModifiedTime = Date.now();
    this.revision++;
  }
  complete(): void {
    this.partial = false;
    this.lastModifiedTime = Date.now();
    this.revision++;
    this.endTime = Date.now();
  }
  adoptingFrom(other: { startTime: number | null; endTime: number | null; lastModifiedTime: number }): void {
    this.startTime = other.startTime;
    this.endTime = other.endTime ?? (other.startTime !== null ? other.lastModifiedTime : null);
  }
  get durationMillis(): number | null {
    if (!this.startTime) return null;
    if (this.endTime) return this.endTime - this.startTime;
    return Date.now() - this.startTime;
  }
  setToolResult(
    value: unknown,
    {
      interruptedByShutdown = false,
      toolDenialUnanswered = undefined as unknown,
      toolUseResult = undefined as unknown,
    }: { interruptedByShutdown?: boolean; toolDenialUnanswered?: unknown; toolUseResult?: unknown } = {},
  ): void {
    this.resultInterruptedByShutdown = interruptedByShutdown;
    this.resultToolDenialUnanswered = toolDenialUnanswered;
    this.resultToolUseResult = toolUseResult;
    this.toolResultSignal.value = value;
    this.lastModifiedTime = Date.now();
    this.revision++;
  }
  clearToolResult(): void {
    this.resultInterruptedByShutdown = false;
    this.resultToolUseResult = undefined;
    this.toolResultSignal.value = undefined;
    this.lastModifiedTime = Date.now();
    this.revision++;
  }
}
const ca = ContentBlockModel as unknown as new (content: unknown, partial?: boolean, narrationHint?: unknown, key?: unknown) => ContentBlockModel;
// ac/DLt/PUe/LLt —— 用户消息 meta 检测闭包(原版逐字提取,见 messageMeta.ts
// 生成器 tools/extract-message-meta.mjs)。此前占位 ac 对普通 text 恒 null →
// hasContent 恒假 → stickyHeader 缺失 → 用户消息条塌缩(第二十六轮事故)。
import { ac, DLt, PUe, LLt, d8 } from "./messageMeta";
import { StoreSignal } from "../store";
const Ope = ((content: Array<{ content: { type: string } }>) => content.some((b) => b.content.type === "image" || b.content.type === "document") && !content.some((b) => b.content.type === "tool_result")) as unknown as (content: unknown) => boolean;
const VLt = ((sticky: boolean) => sticky ? { "data-sticky": "" } : {}) as unknown as (sticky: boolean) => Record<string, unknown>;
const uIt = ((_m: unknown, held: boolean, _ro: boolean) => held ? "You, queued" : "You") as unknown as (m: unknown, held: boolean, ro: boolean) => string | undefined;
const TIe = ((origin: unknown, ro: boolean) => (!ro && origin !== undefined && (origin as { kind?: string }).kind !== "human" ? "summarized" : "")) as unknown as (origin: unknown, ro: boolean) => string;
const cIt = ((text: string, originLabel: string, label: unknown) => { const clean = text.replace(/\s+/g, " ").trim(); if (!clean) return originLabel ? "Your message" : ((label as string) ?? "Message"); return originLabel ? `You: ${clean.slice(0, 100)}` : clean.slice(0, 100); }) as unknown as (text: string, origin: string, label: unknown) => string;
const WC = ((origin: { kind?: string; subkind?: string } | undefined) => { if (origin === undefined) return true; return origin.kind === "task-notification" && origin.subkind === undefined; }) as unknown as (origin: unknown) => boolean;
/** l8 @3618993 —— peer/channel 消息与 origin 是否匹配（tail=descendant 需 senderTaskId） */
const l8 = ((origin: unknown, peerMessage: unknown) => {
  const msg = peerMessage as { kind?: string; tail?: string };
  const o = origin as { kind?: string; senderTaskId?: unknown } | undefined;
  if (msg.kind === "channel") return o?.kind === "channel";
  if (o?.kind !== "peer") return false;
  const hasSenderTaskId = o.senderTaskId !== undefined;
  if (msg.kind === "agent" ? !hasSenderTaskId : hasSenderTaskId) return false;
  return msg.tail !== "descendant" || hasSenderTaskId;
}) as unknown as (a: unknown, b: unknown) => boolean;
/** c8 @3619184 —— 无 origin 的 peer 消息（系统提示行） */
const c8 = ((origin: unknown) => origin === undefined) as unknown as (a: unknown, b?: unknown) => boolean;
const $r = ((v: unknown) => String(v)) as unknown as (k: unknown) => string;
const a8 = ((origin: unknown) => origin === undefined) as unknown as (a: unknown, b: unknown) => boolean;
const aLt = ((text: string) => text.trim()) as unknown as (s: string) => string; // hEn(text, identity) 等价
const Kse = "Set model to "; // @273308 原文 // "Switched to " 前缀
/** lv @3595185 —— 消息的父 tool_use id:sdkParentToolUseId ?? parentToolUseId */
const lv = ((m: unknown) => {
  const row = m as { sdkParentToolUseId?: string; parentToolUseId?: string };
  return row.sdkParentToolUseId ?? row.parentToolUseId;
}) as unknown as (m: unknown) => string | undefined;
/** Ipe @3630241 —— 父 tool_use id ∈ runningAgentCalls（原为 Set,fVe @3648893 从
 *  subagentTasks(status==="running" 的 toolUseId+wakeToolUseIds)+agentMapAgents
 *  派生;store.ts:1296 信号占位,写面归 store.ts 所有者）。Map/Set 均有 .has。 */
const Ipe = ((message: unknown, agents: unknown) => {
  const id = lv(message);
  return !!id && (agents as { has?(id: string): boolean } | undefined)?.has?.(id) === true;
}) as unknown as (message: unknown, agents: unknown) => boolean;
const OUe = ((message: ChatMessage, busy: boolean, agents: unknown) => {
  // 原体 @188088-188099 逐字：非 assistant → null；无 tool_use 块 → null
  // （YRe p 三元仅 success/failure/progress 上点类，null → ""——43 轮后回归：
  //  此前两处兜底分别返回 "idle"/"success"，致纯文本 assistant 行误染
  //  dotSuccess_07S1Yg 绿点，真 Chrome 像素对照过标记）。
  if ((message as { type: string }).type !== "assistant") return null;
  for (const block of (message as { content: Array<{ content: { type: string }; toolResult?: { value?: unknown } }> }).content) {
    if (block.content.type === "tool_use") {
      const result = block.toolResult?.value;
      // 原体 @188093:!o 时 if(!t&&!0&&!Ipe(e,n))return"failure";return"progress"
      // —— busy=false 且父 agent 已不在运行集才 "failure";后台 agent 仍在运行
      // 时其 pending 工具卡保持 "progress"（调用点 @5940990 status:OUe(t,c?.busy??e.busy.value,e.runningAgentCalls.value)）。
      // 此前丢弃 Ipe 分支 busy=false 一律 "failure"（审计 2026-11-21 批次 W）。
      if (!result) {
        if (!busy && !Ipe(message, agents)) return "failure";
        return "progress";
      }
      return (result as { is_error?: boolean }).is_error ? "failure" : "success";
    }
  }
  return null;
}) as unknown as (m: unknown, busy: boolean, agents: unknown) => string | null;
const ij = ((message: ChatMessage) => {
  const first = message.content[0]?.content;
  if (!first || (first as { type: string; name?: string }).type !== "tool_use" || (first as { name?: string }).name !== "ReadCoalesced") return undefined;
  const input = (first as { input?: { fileReads?: unknown[]; toolUseIds?: string[] } }).input ?? {};
  const fileReads = input.fileReads ?? [];
  const toolUseIds = input.toolUseIds ?? [];
  return fileReads.map((r: unknown, i: number) => {
    const id = toolUseIds[i] ?? `${(first as { id?: string }).id}:${i}`;
    // 原体 ca @186724 构造缺省:progress/questionReplay 信号盒恒存在(O9n @269699-269704 直接访问依赖)
    return { content: { type: "tool_use", id, name: "Read", input: r }, toolResult: { value: { type: "tool_result", tool_use_id: id, content: "" } }, progress: { value: [] }, questionReplay: { value: undefined } };
  });
}) as unknown as (m: unknown) => unknown[] | undefined;
const HLe = ((o: { store: unknown; message: ChatMessage; messages: unknown[]; rowKey: string }) => {
  if (o.message.type !== "user" && o.message.type !== "assistant") return;
  return {
    engineRowKey: o.rowKey,
    isEngineRowAskable: false,
    isEngineFirstOfReply: o.message.type === "assistant",
  };
}) as unknown as (o: object) => Record<string, unknown>;
const LTn = ["session", "message", "context", "isHighlighted", "areThinkingBlocksExpanded", "status", "readOnly"] as const; // memo 白名单字段
const xre = ((el: HTMLElement, top: number) => { el.scrollTop = top; }) as unknown as (el: HTMLElement, top: number) => void;
const _Ve = ((rows: unknown[], idx: number) => {
  let current: number | undefined = idx;
  const visited = new Set<number>();
  while (current !== undefined && !visited.has(current)) {
    const row = rows[current] as { hiddenFromChat?: boolean } | undefined;
    if (!row || !row.hiddenFromChat) return current;
    visited.add(current);
    current = undefined;
  }
  return undefined;
}) as unknown as (rows: unknown[], idx: number) => number;
/** $Ue @3632896 —— 合成 peer 通知判定缓存（WeakMap，按消息对象） */
const syntheticNoticeCache = new WeakMap<object, boolean>();
/**
 * cqt @3633002 —— 合成消息是否为「对端通知」：user / 无 parentToolUseId / 单 text 块，
 *   文本能被 d8 解析成 peer message 且 origin 与解析结果匹配（l8 对端，c8 无 origin）。
 */
function isPeerNoticeMessage(message: {
  type?: string;
  parentToolUseId?: unknown;
  content?: Array<{ content?: { type?: string; text?: string } }>;
  origin?: unknown;
}): boolean {
  if (message.type !== "user" || message.parentToolUseId) return false;
  if (message.content?.length !== 1) return false;
  const block = message.content[0]?.content;
  if (block?.type !== "text") return false;
  const parsed = d8(block.text ?? "");
  return parsed !== null && (l8(message.origin, parsed) || c8(message.origin, parsed));
}
/** LN @3632898 —— 合成 peer 通知（带缓存；合成分支据此决定是否隐藏行） */
const LN = ((message: unknown): boolean => {
  const key = message as object;
  const cached = syntheticNoticeCache.get(key);
  if (cached !== undefined) return cached;
  const result = isPeerNoticeMessage(message as never);
  syntheticNoticeCache.set(key, result);
  return result;
}) as unknown as (m: unknown) => boolean;
/** KN @194445 —— plugin 名规整（Gy @194434 清洗，64 上限；空则 "unnamed"；kIe 用） */
function KN(name: string): string {
  return Gy(name, 64) || "unnamed";
}
/** BQt/zQt @193661-193662 —— ZWJ / variation selector-16 码点（Gy 转义豁免） */
const BQt = 8205;
const zQt = 65039;
/** t4 @191197 —— 不安全字符判定（控制符/零宽/变体选择符/私有区等） */
function t4(point: number): boolean {
  if (point < 160) return (point < 32 && point !== 9 && point !== 10) || point >= 127;
  if (point < 8192)
    return (
      point === 173 ||
      point === 847 ||
      point === 1564 ||
      point === 4447 ||
      point === 4448 ||
      point === 6068 ||
      point === 6069 ||
      (point >= 6155 && point <= 6159)
    );
  if (point < 65536)
    return (
      (point >= 8203 && point <= 8207) ||
      (point >= 8232 && point <= 8238) ||
      (point >= 8288 && point <= 8303) ||
      point === 12644 ||
      (point >= 65024 && point <= 65039) ||
      point === 65279 ||
      point === 65440 ||
      (point >= 65520 && point <= 65531)
    );
  return (
    point === 69759 ||
    (point >= 78896 && point <= 78911) ||
    point === 94180 ||
    (point >= 113824 && point <= 113827) ||
    (point >= 119155 && point <= 119162) ||
    (point >= 917504 && point <= 921599)
  );
}
/** RWt @178337 —— utf16le 往返规整（无半截代理对；Buffer 等价于 ChatComposer 同名实现） */
function RWt(text: string): string {
  if (typeof Buffer < "u") return Buffer.from(text, "utf16le").toString("utf16le");
  return AWt(text);
}
/** AWt @178349 —— 无 Buffer 时按 8192 码元分块重建字符串 */
function AWt(text: string): string {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += 8192) {
    const end = Math.min(i + 8192, text.length);
    const units = new Uint16Array(end - i);
    for (let j = i; j < end; j++) units[j - i] = text.charCodeAt(j);
    chunks.push(String.fromCharCode(...units));
  }
  return chunks.join("");
}
/** Gy @194434 —— 名字清洗：截断 4x → 空白折叠 → 不安全字符 \u 转义 → 超 max 加省略号 */
function Gy(text: string, max: number): string {
  let out = "";
  for (const ch of La(text, max * 4).replace(/\s+/g, " ").trim()) {
    const point = ch.codePointAt(0) ?? 0;
    const exempt = point === BQt || point === zQt;
    out += t4(point) && !exempt ? `\\u${point.toString(16).toUpperCase().padStart(4, "0")}` : ch;
  }
  return out.length > max ? `${La(out, max - 1)}…` : out;
}
/** LW @276968 —— 组合输入中（isComposing 或 IME keyCode 229） */
function LW(ev: { isComposing?: unknown; keyCode?: unknown }): unknown {
  return ev.isComposing || ev.keyCode === 229;
}
/** xLn @276971 —— 键入上报忽略的修饰键 */
const xLn = new Set(["Shift", "Control", "Alt", "Meta"]);
/** wLe @276972 —— 引擎键盘事件派发：Escape 仅在持卡时 preventDefault（不派发），
 *  其余非修饰键 → 派发 noteInput 上报 */
function wLe(store: EngineStore, ev: { key: string; isComposing?: unknown; keyCode?: unknown; preventDefault: () => void }, note: () => void): void {
  if (ev.key === "Escape") {
    if (!LW(ev) && store.isHoldingCards()) ev.preventDefault();
  } else if (!xLn.has(ev.key)) note();
}
/** SRt @276989 —— 事件是否落在引擎自绘区（[data-engine-own] 内 → 不上报） */
function SRt(ev: { target?: unknown; currentTarget?: unknown }): boolean {
  const target = ev.target instanceof HTMLElement ? ev.target : null;
  const own = target !== null ? target.closest("[data-engine-own]") : null;
  return own !== null && (ev.currentTarget as HTMLElement).contains(own);
}
/* ── DUe @187580 —— task-notification 通知解析器（原 @3612xxx-3621xxx 全链） ── */
const svN = "task-notification";
const HkN = "task-id", T$N = "tool-use-id", VheN = "task-type", $heN = "output-file", R$N = "status", Y9N = "summary", JHeN = "note";
const eWeN = "event", jheN = "worktree", qheN = "worktreePath", tWeN = "worktreeBranch";
const CjtN = "Other text";
const SjtN = "After the notification";
const IUeN = /<([A-Za-z_-]+)>/y;
const EUeN = /[^\S ]| {2}/;
const NUeN = new Set([HkN, T$N, VheN, $heN, R$N, qheN, "subagent_tokens", "tool_uses", "duration_ms"]);
const CpeN = new Map<string, string>([
  [HkN, "Task ID"], [T$N, "Tool use ID"], [VheN, "Task type"], [$heN, "Output file"], [R$N, "Status"], [Y9N, "Summary"], [JHeN, "Note"], [eWeN, "Event"],
  ["result", "Result"], ["usage", "Usage"], [jheN, "Worktree"],
]);
const kjtN = new Map<string, Map<string, string>>([
  ["usage", new Map([["subagent_tokens", "Tokens"], ["tool_uses", "Tool uses"], ["duration_ms", "Duration (ms)"]])],
  [jheN, new Map([[qheN, "Path"], [tWeN, "Branch"]])],
]);
/** jk —— &amp;/&lt;/&gt; 实体解码 */
function jkDecode(text: string): string {
  return text.replace(/&(?:amp|lt|gt);/g, (t) => (t === "&amp;" ? "&" : t === "&lt;" ? "<" : ">"));
}
/** Gk —— 子串计数 */
function GkCount(haystack: string, needle: string): number {
  let n = 0, i = 0;
  for (;;) {
    const o = haystack.indexOf(needle, i);
    if (o === -1) return n;
    n++;
    i = o + needle.length;
  }
}
/** kUe —— 文本洁净（无非空格控制符、无连续双空格；raw 与清洗后双检） */
function kUeCheck(text: string): boolean {
  const stripped = text.replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "");
  return !EUeN.test(text) && !EUeN.test(stripped);
}
/** SUe —— verbatim 名单外做实体解码 */
function SUeDecode(name: string, text: string): string {
  return NUeN.has(name) ? text : jkDecode(text);
}
/** LUe —— <name>…</name> 分段（未知名/重复名/缺闭合 → null） */
function LUeParse(text: string, allowed: Set<string> | Map<string, unknown>): Array<{ name?: string; text: string }> | null {
  const out: Array<{ name?: string; text: string }> = [];
  const seen = new Set<string>();
  let pos = 0;
  while (pos < text.length) {
    const lt = text.indexOf("<", pos);
    const plain = text.slice(pos, lt === -1 ? text.length : lt);
    if (plain.trim() !== "") out.push({ text: plain.trim() });
    if (lt === -1) break;
    IUeN.lastIndex = lt;
    const name = IUeN.exec(text)?.[1];
    if (name === undefined || !allowed.has(name) || seen.has(name)) return null;
    seen.add(name);
    const valueStart = lt + name.length + 2;
    const close = text.indexOf(`</${name}>`, valueStart);
    if (close === -1) return null;
    out.push({ name, text: text.slice(valueStart, close) });
    pos = close + name.length + 3;
  }
  return out;
}
function DUe(text: string): NoticeSection[] | null {
  const t = text.trimStart();
  const open = `<${svN}>`, close = `</${svN}>`;
  if (!t.startsWith(open) || GkCount(t, close) !== 1) return null;
  const closeIdx = t.indexOf(close);
  const inner = LUeParse(t.slice(open.length, closeIdx), CpeN);
  if (inner === null) return null;
  const sections: NoticeSection[] = [];
  for (const part of inner) {
    if (part.name === undefined) {
      sections.push({ label: CjtN, text: part.text });
      continue;
    }
    const nested = kjtN.get(part.name);
    if (nested === undefined) {
      if (part.text.includes("<") || (NUeN.has(part.name) && !kUeCheck(part.text))) return null;
      sections.push({ label: CpeN.get(part.name), text: SUeDecode(part.name, part.text).trim() });
      continue;
    }
    const children = LUeParse(part.text, nested);
    if (children === null || children.some((h) => h.name === undefined || h.text.includes("<") || !kUeCheck(h.text) || (part.name === "usage" && !/^\d+$/.test(h.text))))
      return null;
    const lines = children.map((h) => ({ label: nested.get(h.name as string), text: SUeDecode(h.name as string, h.text) }));
    sections.push({ label: CpeN.get(part.name), text: lines.map((h) => `${h.label}: ${h.text}`).join("\n"), lines });
  }
  const tail = t.slice(closeIdx + close.length).trim();
  if (tail !== "") sections.push({ label: SjtN, text: tail });
  return sections;
}
/** zIe @271896 —— 会话书签清单（真身在 ChatAreaParts：BIe/fA store） */
const zIe = ((session: unknown) => zIeReal(session as never)) as unknown as (
  session: SessionStore,
) => Array<{ uuid: string; writtenAt?: number }>;
/** UIt @271951 —— 切换书签（真身在 ChatAreaParts：$It 乐观更新+宿主回写） */
const UIt = ((session: unknown, message: ChatMessage) => {
  UItReal(session as never, message);
}) as unknown as (session: SessionStore, message: ChatMessage) => void;

/** 非组件占位对象 */
const hpObj = (symbol: string, line: number) => ({ __symbol: symbol, __line: line });
const DW = hpObj("DW (rows 样式，虚拟列表)", 278520);

/* ------------------------------------------------------------------ */
/* 引擎插件标记 / held 锚点 / 树渲染器（1:1 还原）                       */
/* ------------------------------------------------------------------ */

/** _A @275364 —— "Edited by …" 插件清单容器（lead="From" 时 aria-hidden，插件名走 bdi） */
function _A({ plugins, lead = "From" }: { plugins: string[]; lead?: string }): ReactNode {
  return (
    <div
      className={lead === "From" ? $i.mark : $i.edited}
      aria-hidden={lead === "From" ? true : undefined}
      data-engine-mark=""
    >
      {`${lead} `}
      {kIe(plugins).map((part, index) => (index % 2 === 1 ? <bdi key={index}>{part}</bdi> : part))}
    </div>
  );
}

/** n0 @277241 —— 引擎插件标记容器（plugins 空数组→unmarked；否则包 marked + _A 清单） */
function n0({
  plugins,
  className = "",
  isNamedOutside = false,
  children,
}: {
  plugins?: string[];
  className?: string;
  isNamedOutside?: boolean;
  children?: ReactNode;
}): ReactNode {
  const unmarked = plugins !== undefined && plugins.length === 0;
  return (
    <div
      className={unmarked ? $i.unmarked : `${className} ${$i.marked}`}
      {...(unmarked || isNamedOutside ? {} : { role: "group", "aria-label": Ig(plugins ?? []) })}
    >
      {unmarked ? null : <_A plugins={plugins ?? []} />}
      {children}
    </div>
  );
}
const N0 = n0;

/** Bn @177608 —— computed signal（最小运行时等价；正式运行时由 @preact/signals 提供） */
function Bn<T>(compute: () => T): { value: T } {
  return { get value(): T { return compute(); } };
}

/** LLe @277263 —— held 占位锚点：holdUnpainted 挂靠 + heldNotePlace 命中时渲染等待文案 */
function LLe({
  store,
  placeRef,
  standsAs,
}: {
  store: EngineStore;
  placeRef: React.RefObject<HTMLElement | null>;
  standsAs: "row" | "header" | "column";
}): ReactNode {
  useSignals(); // Dt() —— signals 订阅（heldNotePlace 变化触发重渲）
  const isHeader = standsAs === "header";
  useEffect(() => {
    const el = placeRef.current;
    return el === null ? undefined : store.holdUnpainted(el, isHeader);
  }, [store, placeRef, isHeader]);
  const heldComputed = useMemo(
    () =>
      Bn(() => {
        const place = store.heldNotePlace.value;
        return place !== null && place === placeRef.current;
      }),
    [store, placeRef],
  );
  const held = heldComputed.value;
  fae(placeRef, held && standsAs !== "column");
  return held ? (
    <div
      className={$i.heldNoteAnchor}
      data-engine-held-note={standsAs === "column" ? "column" : "row"}
    >
      <div className={$i.heldNote} role="note">
        {kLe}
      </div>
    </div>
  ) : null;
}
const LLEC = LLe;

/* ------------------------------------------------------------------ */
/* uy @276700 —— 引擎树渲染器（ss=HKVJBw 模块；调用点 @277249 等）        */
/* ------------------------------------------------------------------ */

/** ss @275412 —— 引擎树样式模块（HKVJBw；单行对象本地内联） */
const ss = {
  root: "root_HKVJBw",
  cellProbe: "cellProbe_HKVJBw",
  cellProbeRoom: "cellProbeRoom_HKVJBw",
  box: "box_HKVJBw",
  text: "text_HKVJBw",
  own: "own_HKVJBw",
  cut: "cut_HKVJBw",
  link: "link_HKVJBw",
  linkButton: "linkButton_HKVJBw",
  code: "code_HKVJBw",
  button: "button_HKVJBw",
  buttonDim: "buttonDim_HKVJBw",
  dim: "dim_HKVJBw",
  markdownPlain: "markdownPlain_HKVJBw",
  field: "field_HKVJBw",
  input: "input_HKVJBw",
  select: "select_HKVJBw",
  svg: "svg_HKVJBw",
  svgFilm: "svgFilm_HKVJBw",
  svgWaiting: "svgWaiting_HKVJBw",
} as const;

/** CW @275395 —— 引擎树错误边界（resetKey 变化时重试，失败回退 fallback） */
class CW extends Component<{ resetKey?: unknown; fallback?: ReactNode; children?: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };
  static getDerivedStateFromError() {
    return { hasFailed: true };
  }
  componentDidUpdate(prev: { resetKey?: unknown }, prevState: { hasFailed: boolean }) {
    if (this.state.hasFailed && prevState.hasFailed && !Object.is(prev.resetKey, this.props.resetKey)) {
      this.setState({ hasFailed: false });
    }
  }
  render() {
    return this.state.hasFailed ? (this.props.fallback ?? null) : (this.props.children ?? null);
  }
}

/** yRt @276695 —— 引擎自有内容上下文（CRt 读；null=无自有内容） */
const yRt = sk<ReactNode | null>(null);

/** 引擎树回调形状（uy 的 handlers；由 pf @277157 编排产出） */
interface EngineTreeHandlers {
  onPress: (press: unknown) => void;
  onInput: (press: unknown, kind: "change" | "submit", value: string) => Promise<unknown>;
  inputsAnswered: () => { now?: unknown; whenAsked?: unknown };
  onSelect: (press: unknown, value: string) => void;
  onOpenUrl: (href: string) => void;
  owner: ReactNode | null;
}

/** 引擎树节点宽松形状（判定见 py/hy） */
interface EngineNodeBase {
  type: string;
  key?: string;
  children?: unknown[];
  props?: Record<string, unknown>;
  [k: string]: unknown;
}

/* ---- 样式规整（@276517-276660） ---- */

/** dRt @276517 —— 命名色 → app CSS 变量映射 */
const dRt: Record<string, string> = {
  text: "var(--app-primary-foreground)",
  inverseText: "var(--app-primary-background)",
  inactive: "var(--app-secondary-foreground)",
  subtle: "var(--app-disabled-foreground)",
  secondaryText: "var(--app-secondary-foreground)",
  background: "var(--app-primary-background)",
  promptBorder: "var(--app-input-border)",
  error: "var(--app-error-foreground)",
  success: "var(--app-success-foreground)",
  warning: "var(--app-warning-foreground)",
  claude: "var(--app-claude-orange)",
  permission: "var(--app-accent-color)",
  suggestion: "var(--app-accent-color)",
  ide: "var(--app-accent-color)",
  diffAdded: "var(--app-diff-addition-foreground)",
  diffRemoved: "var(--app-diff-deletion-foreground)",
  userMessageBackground: "var(--app-secondary-background)",
  bashMessageBackgroundColor: "var(--app-code-background)",
};
/** sLn —— ansi 基础色集合 */
const sLn = new Set([
  "black",
  "red",
  "green",
  "yellow",
  "blue",
  "magenta",
  "cyan",
  "white",
  "gray",
  "grey",
]);
const aLn = /^#[0-9a-fA-F]{3,8}$/;
const lLn = /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/;
const cLn = /^\d+(\.\d+)?%$/;
const dLn = ["row", "column", "row-reverse", "column-reverse"];
const uLn = ["wrap", "nowrap", "wrap-reverse"];
const hLn = ["flex-start", "center", "flex-end", "stretch"];
const pLn = ["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"];

/** EW @276563 —— 命名色/ansi/字面色 → CSS 值 */
function EW(color: unknown): string | undefined {
  if (typeof color !== "string" || color === "") return undefined;
  const named = Object.hasOwn(dRt, color) ? dRt[color] : undefined;
  const bare = color.replace(/^ansi:/, "");
  const base = bare === "blackBright" ? "gray" : bare.replace(/Bright$/, "");
  const ansi = sLn.has(base) ? `var(--app-ansi-${base.replace("grey", "gray")})` : undefined;
  const literal = aLn.test(color) || lLn.test(color) ? color : undefined;
  return named ?? ansi ?? literal;
}

/** uRt @276588 —— 有限数值属性 */
function uRt(props: Record<string, unknown>, key: string): number | undefined {
  const value = props[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Bb @276592 —— 0..10000 数值/百分比 → 带单位尺寸 */
function Bb(props: Record<string, unknown>, key: string, unit: string): string | undefined {
  const value = props[key];
  const numeric =
    typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e4 ? `${value}${unit}` : undefined;
  const percent = typeof value === "string" && cLn.test(value);
  return numeric ?? (percent ? value : undefined);
}

/** pae @276601 —— 枚举白名单属性 */
function pae(props: Record<string, unknown>, key: string, allowed: readonly string[]): string | undefined {
  const value = props[key];
  return typeof value === "string" && allowed.includes(value) ? value : undefined;
}

/** q5 @276604 —— 三键回退尺寸（marginX→margin 等） */
const q5 = (props: Record<string, unknown>, keys: string[], unit: string): string | undefined =>
  Bb(props, keys[0]!, unit) ?? Bb(props, keys[1]!, unit) ?? Bb(props, keys[2]!, unit);

/** fLn @276606 —— borderStyle 字符串 → 1px solid 边框 */
function fLn(props: Record<string, unknown>): string | undefined {
  const has = typeof props.borderStyle === "string";
  const color = EW(props.borderColor) ?? "var(--app-widget-border)";
  return has ? `1px solid ${color}` : undefined;
}

/** pRt @276611 —— Box props → CSS flex 布局 */
function pRt(props: Record<string, unknown>): React.CSSProperties {
  const dir = pae(props, "flexDirection", dLn) ?? "row";
  const wrap = pae(props, "flexWrap", uLn) ?? (dir.startsWith("row") ? "wrap" : undefined);
  return {
    display: props.display === "none" ? "none" : "flex",
    flexDirection: dir as React.CSSProperties["flexDirection"],
    flexGrow: uRt(props, "flexGrow"),
    flexShrink: uRt(props, "flexShrink"),
    flexWrap: wrap as React.CSSProperties["flexWrap"],
    alignItems: pae(props, "alignItems", hLn) as React.CSSProperties["alignItems"],
    justifyContent: pae(props, "justifyContent", pLn) as React.CSSProperties["justifyContent"],
    rowGap: Bb(props, "rowGap", "lh") ?? Bb(props, "gap", "lh"),
    columnGap: Bb(props, "columnGap", "ch") ?? Bb(props, "gap", "ch"),
    width: Bb(props, "width", "ch"),
    height: Bb(props, "height", "lh"),
    minWidth: Bb(props, "minWidth", "ch"),
    minHeight: Bb(props, "minHeight", "lh"),
    marginTop: q5(props, ["marginTop", "marginY", "margin"], "lh"),
    marginBottom: q5(props, ["marginBottom", "marginY", "margin"], "lh"),
    marginLeft: q5(props, ["marginLeft", "marginX", "margin"], "ch"),
    marginRight: q5(props, ["marginRight", "marginX", "margin"], "ch"),
    paddingTop: q5(props, ["paddingTop", "paddingY", "padding"], "lh"),
    paddingBottom: q5(props, ["paddingBottom", "paddingY", "padding"], "lh"),
    paddingLeft: q5(props, ["paddingLeft", "paddingX", "padding"], "ch"),
    paddingRight: q5(props, ["paddingRight", "paddingX", "padding"], "ch"),
    border: fLn(props),
    borderRadius: props.borderStyle === "round" ? "6px" : undefined,
    backgroundColor: EW(props.backgroundColor),
    overflow: props.overflow === "hidden" ? "hidden" : undefined,
  };
}

/** mLn @276642 —— underline/strikethrough → textDecoration */
function mLn(props: Record<string, unknown>): string | undefined {
  const parts = [
    props.underline === true ? "underline" : "",
    props.strikethrough === true ? "line-through" : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : undefined;
}

/** fRt @276649 —— Text props → 文本样式（inverse 翻转色、dim 0.65、truncate 省略） */
function fRt(props: Record<string, unknown>): React.CSSProperties {
  const color = EW(props.color);
  const bg = EW(props.backgroundColor);
  const inverse = props.inverse === true;
  const wrap = props.wrap === undefined || props.wrap === "wrap";
  const truncate = typeof props.wrap === "string" && props.wrap.startsWith("truncate");
  return {
    color: inverse ? (bg ?? "var(--app-primary-background)") : color,
    backgroundColor: inverse ? (color ?? "var(--app-primary-foreground)") : bg,
    opacity: props.dimColor === true ? 0.65 : undefined,
    fontWeight: props.bold === true ? 700 : undefined,
    fontStyle: props.italic === true ? "italic" : undefined,
    textDecoration: mLn(props),
    whiteSpace: wrap ? "pre-wrap" : "pre",
    overflow: wrap ? undefined : "hidden",
    textOverflow: truncate ? "ellipsis" : undefined,
  };
}

/** Mb @265999 —— 阻止默认 + 冒泡（Link/按钮共用） */
function Mb(e: { preventDefault(): void; stopPropagation(): void }): void {
  e.preventDefault();
  e.stopPropagation();
}

/** yLn @276951 —— 稳定节点 key（press.plugin:key；无则由 IW 落 at:index） */
function yLn(node: unknown): string | undefined {
  if (typeof node === "string") return undefined;
  const e = node as EngineNodeBase;
  switch (e.type) {
    case "Button":
    case "Input":
    case "Select":
      return `key:${(e.press as { plugin?: string } | undefined)?.plugin}:${e.key}`;
    case "Markdown":
      return e.key === undefined ? undefined : `key:${(e.press as { plugin?: string } | undefined)?.plugin ?? ""}:${e.key}`;
    case "engine":
      return "engine";
    default:
      return undefined;
  }
}

/** _Rt @276716 —— 聚焦离开可见区时把最近可滚动祖先滚回目标 */
function _Rt(container: HTMLElement, target: Element): void {
  if (target === container || !container.contains(target)) return;
  let scroller: HTMLElement | null = target.parentElement;
  while (scroller !== null && !gLn(scroller)) {
    scroller = scroller === container.parentElement ? null : scroller.parentElement;
  }
  if (scroller === null) return;
  const box = scroller.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  if (rect.top < box.top) scroller.scrollTop -= box.top - rect.top;
  else if (rect.bottom > box.bottom) scroller.scrollTop += Math.min(rect.bottom - box.bottom, rect.top - box.top);
}

/** gLn @276729 —— 元素是否为可滚动祖先（auto/scroll 且溢出） */
function gLn(el: HTMLElement): boolean {
  const overflowY = el.ownerDocument.defaultView?.getComputedStyle(el).overflowY;
  return (overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight;
}

/* ---- 输入态规整（vLn 依赖，@276674-276694） ---- */

interface EngineToldEntry {
  text: string;
  sent: number | undefined;
  answered: unknown;
}
interface EngineInputState {
  text: string;
  drawn: unknown;
  told: EngineToldEntry[];
}

/** mRt @276674 —— 输入初态 */
function mRt(value: unknown): EngineInputState {
  return { text: (value as string) ?? "", drawn: value, told: [] };
}
/** xLe @276680 —— 记录本地输入（told 环形 256 条） */
function xLe(state: EngineInputState, text: string, sent: number | undefined): EngineInputState {
  return {
    ...state,
    text,
    told:
      sent === undefined
        ? state.told
        : [...state.told, { text, sent, answered: undefined }].slice(-256),
  };
}
/** gRt @276690 —— 回填服务端应答时间 */
function gRt(state: EngineInputState, sent: number, answered: unknown): EngineInputState {
  return { ...state, told: state.told.map((t) => (t.sent === sent ? { ...t, answered } : t)) };
}
/** bRt @276695 —— 树值同步：命中已画/已说则裁剪 told，否则按应答态重置 */
function bRt(state: EngineInputState, value: unknown, composed: boolean, whenAsked: unknown): EngineInputState {
  const firstPending = state.told.findIndex((t) => t.answered === undefined || (t.answered as number) > (whenAsked as number));
  const kept = firstPending < 0 ? [] : state.told.slice(Math.max(0, firstPending - 1));
  if (value === state.drawn) return { ...state, told: kept };
  const said = kept.findIndex(({ text }) => text === value);
  if (said >= 0) return { ...state, drawn: value, told: kept.slice(said + 1) };
  return composed ? { ...state, drawn: value, told: kept } : mRt(value);
}
/** vRt @276694 —— 提交成功后清空已消费文本 */
function vRt(state: EngineInputState, text: string): EngineInputState {
  return state.text === text ? { ...state, text: "" } : state;
}

/** xKe @193334 —— Input 最大长度 */
const xKe = 16384;

/** vLn @276866 —— Input 节点（受控文本 + 提交按钮；change/submit 走 handlers.onInput） */
function vLn({ node, handlers }: { node: EngineNodeBase; handlers: EngineTreeHandlers }): ReactNode {
  const e = node as {
    value?: unknown;
    key?: string;
    press?: Record<string, unknown>;
    label?: string;
    placeholder?: string;
    submitLabel?: string;
  };
  const [state, setState] = useState<EngineInputState>(() => mRt(e.value));
  const composing = useRef(false);
  const submitting = useRef(false);
  const counter = useRef(0);
  useEffect(() => {
    const { whenAsked } = handlers.inputsAnswered();
    setState((prev) => bRt(prev, e.value, composing.current, whenAsked));
  }, [e.value, handlers]);
  const press = { ...e.press, key: e.key };
  const change = (value: string) => {
    const sent = (counter.current += 1);
    setState((prev) => xLe(prev, value, sent));
    handlers.onInput(press, "change", value).then(() => {
      const { now } = handlers.inputsAnswered();
      setState((prev) => gRt(prev, sent, now));
    });
  };
  return (
    <form
      className={ss.field}
      onSubmit={(ev) => {
        ev.preventDefault();
        if (submitting.current) return;
        submitting.current = true;
        const text = state.text;
        handlers.onInput(press, "submit", text).then((keep) => {
          submitting.current = false;
          if (keep) setState((prev) => vRt(prev, text));
        });
      }}
    >
      {e.label ? <span>{e.label}</span> : null}
      <input
        className={ss.input}
        placeholder={e.placeholder}
        aria-label={e.label ?? e.placeholder ?? "Plugin field"}
        maxLength={xKe}
        value={state.text}
        data-press-key={e.key}
        onChange={(ev) => {
          const value = ev.target.value;
          // 中文输入法组字中：只更新文本，不计数
          if (composing.current) setState((prev) => xLe(prev, value, undefined));
          else change(value);
        }}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(ev) => {
          composing.current = false;
          change(ev.currentTarget.value);
        }}
      />
      {e.submitLabel ? (
        <button type="submit" className={ss.button}>
          {e.submitLabel}
        </button>
      ) : null}
    </form>
  );
}

/** _Ln @276922 —— Select 节点（受控下拉；onSelect 上报） */
function _Ln({ node, handlers }: { node: EngineNodeBase; handlers: EngineTreeHandlers }): ReactNode {
  const e = node as unknown as {
    value?: string;
    key?: string;
    press?: Record<string, unknown>;
    label?: string;
    options: Array<{ value: string; label: string }>;
  };
  const [value, setValue] = useState(e.value ?? e.options[0]?.value);
  const seen = useRef(e.value);
  useEffect(() => {
    if (e.value !== seen.current) {
      seen.current = e.value;
      setValue(e.value ?? e.options[0]?.value);
    }
  }, [e.value, e.options]);
  return (
    <label className={ss.field}>
      {e.label ? <span>{e.label}</span> : null}
      <select
        className={ss.select}
        aria-label={e.label ?? "Plugin choice"}
        value={value}
        data-press-key={e.key}
        onChange={(ev) => {
          setValue(ev.target.value);
          handlers.onSelect({ ...e.press, key: e.key }, ev.target.value);
        }}
      >
        {e.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ---- 引擎树叶子渲染器（zTt @275439 全量 + lRt @276283 外壳） ---- */

/** ay @266282 —— markdown 模块（-a7MRw；zTt 富分支仅用 root） */
const ay = { root: "root_-a7MRw" } as const;

/** yA @275427 —— 富文本预算（超出 → 纯文本降级）；mIn —— 允许的协议 */
const yA = {
  chars: 16384,
  emphasisMarks: 1024,
  linkBrackets: 128,
  run: 32,
  indent: 32,
  quoteDepth: 16,
} as const;
const mIn = new Set(["https:", "http:", "file:"]);
/** lq @193332 —— URL 长度上限 */
const lq = 2048;

/** lae @275352 —— URL 放行判定（https / http+localhost；禁凭据） */
function lae(url: string): string | undefined {
  if (!(
    typeof url === "string" &&
    url.length <= lq &&
    pIn.test(url) &&
    URL.canParse(url)
  ))
    return;
  const parsed = new URL(url);
  const allowedProtocol =
    parsed.protocol === "https:" ||
    (parsed.protocol === "http:" && parsed.hostname === "localhost");
  const hasCredentials = parsed.username !== "" || parsed.password !== "";
  return allowedProtocol && !hasCredentials ? parsed.href : undefined;
}
const pIn = /^[!-~]+$/;

/** bIn @275478 —— 富文本预算守卫（强调/链接/连续记号/缩进/引用深度） */
function bIn(text: string): boolean {
  if (text.length > yA.chars) return false;
  let marks = 0;
  let brackets = 0;
  let run = 0;
  let prev = "";
  for (const ch of text) {
    marks += "*_~".includes(ch) ? 1 : 0;
    brackets += ch === "[" ? 1 : 0;
    run = ch === prev && "*_~[>".includes(ch) ? run + 1 : 1;
    prev = ch;
    if (run > yA.run || marks > yA.emphasisMarks || brackets > yA.linkBrackets)
      return false;
  }
  return text.split("\n").every((line) => {
    const indent = /^[ \t]*/.exec(line)![0].length;
    const quotes = (/^[\s>]*/.exec(line)![0].match(/>/g) ?? []).length;
    return indent <= yA.indent && quotes <= yA.quoteDepth;
  });
}

/** gIn @275475 —— decodeURI 安全包装 */
function gIn(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}

/** vIn @275499 —— 链接分类（press=插件可按压 / open=放行外链；否则不渲染） */
function vIn(
  url: string | undefined,
  handles: { pressableLinks?: unknown[] } | undefined,
): { kind: "press"; href: string } | { kind: "open"; href: string } | undefined {
  if (
    url === undefined ||
    url.length > lq ||
    !URL.canParse(url) ||
    !mIn.has(new URL(url).protocol)
  )
    return;
  if (handles !== undefined) {
    const decoded = gIn(url);
    const pressable = handles.pressableLinks;
    const match =
      pressable === undefined
        ? decoded
        : pressable.find((link) => link === url || link === decoded);
    if (match !== undefined) return { kind: "press", href: match as string };
  }
  const openable = lae(url);
  return openable === undefined ? undefined : { kind: "open", href: openable };
}

/** A7 @263966 —— remark-gfm 装配（原体为 micromark 扩展族 @263xxx；
 *  DH 等价实现的解析器已内置 GFM 语法，此处仅按 attacher 语义记录进
 *  processor data，保持管线形状 1:1） */
function A7(this: { data(): Record<string, unknown[]> } | undefined, _options?: object): void {
  const data = this?.data();
  if (data === undefined) return;
  (data.micromarkExtensions ??= []).push({ gfm: true });
  (data.fromMarkdownExtensions ??= []).push({ gfm: true });
  (data.toMarkdownExtensions ??= []).push({ gfm: true });
}

/** zTt @275439 —— 引擎 Markdown 渲染器（plain 直排 + 富分支 error-boundary 包裹） */
function zTt({
  text: rawText,
  isDim: rawDim,
  handlesLinks: rawHandles,
  onLink,
}: {
  text: unknown;
  isDim: unknown;
  handlesLinks?: { pressableLinks?: unknown };
  onLink: (link: { kind: "press" | "open"; href: string }) => void;
}): ReactNode {
  // 节点字段宽松进入（EngineNodeBase 索引签名），内部窄化
  const text = typeof rawText === "string" ? rawText : "";
  const isDim = rawDim === true;
  const handlesLinks =
    rawHandles === undefined
      ? undefined
      : { pressableLinks: Array.isArray(rawHandles.pressableLinks) ? rawHandles.pressableLinks : [] };
  const plain = (
    <div className={`${ss.markdownPlain} ${isDim ? ss.dim : ""}`} data-engine-markdown="plain">
      {text}
    </div>
  );
  // 预算超限 → 纯文本直排
  if (!bIn(text)) return plain;
  return (
    <CW resetKey={text} fallback={plain}>
      <div className={`${ay.root} ${isDim ? ss.dim : ""}`} data-engine-markdown="">
        <DH
          remarkPlugins={[A7]}
          skipHtml={true}
          urlTransform={(url: string) => url}
          components={{
            a: ({ href, children }: { href?: string; children?: ReactNode }) => {
              const link = vIn(href, handlesLinks);
              if (link === undefined) return <span>{children}</span>;
              if (link.kind === "press")
                return (
                  <button
                    type="button"
                    className={ss.linkButton}
                    title={link.href}
                    onClick={(event) => {
                      event.stopPropagation();
                      onLink(link);
                    }}
                  >
                    {children}
                  </button>
                );
              return (
                <a
                  className={ss.link}
                  href={link.href}
                  title={link.href}
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    Mb(event);
                    onLink(link);
                  }}
                >
                  {children}
                </a>
              );
            },
            img: ({ alt }: { alt?: string }) => <span>{alt}</span>,
          }}
        >
          {text}
        </DH>
      </div>
    </CW>
  );
}

/* lRt @276283 —— 引擎 Svg 渲染器。
 * 原体绘制走 cRt 画布子系统（@276345-276571 —— worker 调度 oRt @276230、主题
 * MutationObserver、可见性 IntersectionObserver、锚点定位 film 节点），该子系统已由
 * `webview-src/engineSvg.ts` + `EngineTreeView` 的 `EngineSvgImage` 完整落地；
 * 这里直接复用同一实现，避免两套等价渲染器漂移。
 *   - `svg` 缺失（净化没过）→ 纯文本 alt；
 *   - 否则交给 `EngineSvgImage`：量盒子 → 拼 data URI → 注入主题色/字体。
 */
const iLn = {
  heavy: "Picture too heavy to draw",
  failed: "Picture cannot be drawn",
  blind: "Picture not shown in this editor",
  crowded: "Drawing cut: too many pictures in this panel",
  late: "Picture not drawn yet",
} as const;
void iLn;

function lRt({ node, owner }: { node: EngineNodeBase; owner: unknown }): ReactNode {
  void owner;
  const parsed = node.svg as ParsedSvg | undefined;
  const alt = typeof node.alt === "string" ? node.alt : "";
  const width = typeof node.width === "number" ? node.width : undefined;
  const height = typeof node.height === "number" ? node.height : undefined;
  if (parsed === undefined) return <span className={ss.text}>{alt}</span>;
  return <EngineSvgImage parsed={parsed} alt={alt} width={width} height={height} />;
}

/* JSX 大写别名（小写起始名会被当作宿主标签） */
const ZTt = zTt;
const LRT = lRt;
const VLn = vLn;

/** IW @276731 —— 节点列表渲染（稳定 key 去重，冲突落 at:index） */
function IW({ nodes, handlers }: { nodes: unknown[]; handlers: EngineTreeHandlers }): ReactNode {
  const seen = new Set<string>();
  return nodes.map((n, index) => {
    const key = yLn(n);
    const stable = key !== undefined && !seen.has(key) ? key : `at:${index}`;
    seen.add(stable);
    return <XRt key={stable} node={n} handlers={handlers} />;
  });
}

/** xRt @276739 —— 引擎树节点分派（fragment/engine/cut/Box/Text/Link/Code/Button/Input/Select/Markdown/Svg） */
const xRt = memo(function EngineNodeView({ node, handlers }: { node: unknown; handlers: EngineTreeHandlers }): ReactNode {
  if (typeof node === "string") return node;
  const t = node as EngineNodeBase;
  switch (t.type) {
    case "fragment":
      return <IW nodes={t.children ?? []} handlers={handlers} />;
    case "engine":
      return <CRt />;
    case "cut":
      return (
        <div className={ss.cut} role="note">
          {`Drawing cut at this panel's limit of ${t.limit}`}
        </div>
      );
    case "Box":
      return (
        <div className={ss.box} style={pRt(t.props ?? {})}>
          <IW nodes={t.children ?? []} handlers={handlers} />
        </div>
      );
    case "Text":
      return (
        <span className={ss.text} style={fRt(t.props ?? {})}>
          <IW nodes={t.children ?? []} handlers={handlers} />
        </span>
      );
    case "Link": {
      const href = t.href as string | undefined;
      const content =
        (t.children as unknown[] | undefined)?.length ? (
          <IW nodes={t.children as unknown[]} handlers={handlers} />
        ) : (
          ((t.label as string | undefined) ?? href ?? null)
        );
      if (href === undefined) return <span className={ss.text}>{content}</span>;
      return (
        <a
          className={ss.link}
          href={href}
          title={href}
          rel="noopener noreferrer"
          onClick={(ev) => {
            Mb(ev);
            handlers.onOpenUrl(href);
          }}
        >
          {content}
        </a>
      );
    }
    case "Code":
      return (
        <pre className={ss.code}>
          <code>{t.source as string}</code>
        </pre>
      );
    case "Button":
      return (
        <button
          type="button"
          className={t.isDim ? ss.buttonDim : ss.button}
          data-press-key={t.key}
          onClick={(ev) => {
            ev.stopPropagation();
            handlers.onPress({ ...(t.press as object), key: t.key });
          }}
        >
          {(t.label as string | undefined) ?? <IW nodes={t.children ?? []} handlers={handlers} />}
        </button>
      );
    case "Input":
      return <VLn node={t} handlers={handlers} />;
    case "Select":
      return <_Ln node={t} handlers={handlers} />;
    case "Markdown":
      return (
        <ZTt
          text={t.text}
          isDim={t.isDim}
          handlesLinks={t.press === undefined ? undefined : { pressableLinks: t.pressableLinks }}
          onLink={(link: { kind: string; href: string }) => {
            if (link.kind === "open") handlers.onOpenUrl(link.href);
            else if (t.press !== undefined)
              handlers.onPress({
                ...(t.press as object),
                ...(t.key !== undefined && { key: t.key }),
                href: link.href,
              });
          }}
        />
      );
    case "Svg":
      return <LRT node={t} owner={handlers.owner} />;
  }
  return null;
});

/** bLn @276851 —— 引擎自有内容槽（树中无 engine 节点时挂 CRt） */
const bLn = memo(function EngineOwnSlot({ tree }: { tree: unknown }): ReactNode {
  return wRt(tree) ? null : <CRt />;
});
/* JSX 大写别名（xRt/bLn 为小写起始的 memo 常量） */
const XRt = xRt;
const BLn = bLn;

/** wRt @276855 —— 树中是否含 engine 节点 */
function wRt(tree: unknown): boolean {
  return (
    typeof tree !== "string" &&
    ((tree as EngineNodeBase).type === "engine" ||
      ("children" in (tree as object) && ((tree as EngineNodeBase).children ?? []).some(wRt)))
  );
}

/** CRt @276859 —— 引擎自有内容（yRt 上下文 → data-engine-own 容器） */
function CRt(): ReactNode {
  const own = useContext(yRt);
  return own === null ? null : (
    <div className={ss.own} data-engine-own="">
      {own}
    </div>
  );
}

/** uy @276700 —— 引擎树渲染器（handlers 备忘录 + 树变化后滚回焦点 + CW 边界 + 自有内容槽） */
function uy({
  tree,
  own = null,
  onPress,
  onInput,
  inputsAnswered,
  onSelect,
  onOpenUrl,
  owner,
}: {
  tree: unknown;
  own?: ReactNode | null;
  onPress?: unknown;
  onInput?: unknown;
  inputsAnswered?: unknown;
  onSelect?: unknown;
  onOpenUrl?: unknown;
  owner?: unknown;
}): ReactNode {
  const handlers = useMemo(
    () => ({ onPress, onInput, inputsAnswered, onSelect, onOpenUrl, owner }) as unknown as EngineTreeHandlers,
    [onPress, onInput, inputsAnswered, onSelect, onOpenUrl, owner],
  );
  const rootRef = useRef<HTMLDivElement | null>(null);
  ni(() => {
    // 树重绘后：把焦点元素滚回可见区（虚拟列表换页保焦点）
    const active = document.activeElement;
    if (rootRef.current !== null && active !== null) _Rt(rootRef.current, active);
  }, [tree]);
  return (
    <CW resetKey={tree} fallback={own}>
      <div
        ref={rootRef}
        className={ss.root}
        onFocus={(ev) => _Rt(ev.currentTarget, ev.target)}
      >
        <yRt.Provider value={own}>
          <XRt node={tree} handlers={handlers} />
          <BLn tree={tree} />
        </yRt.Provider>
      </div>
    </CW>
  );
}
const UY = uy;

/* ------------------------------------------------------------------ */
/* 类型（宽松，TODO 精确化）                                            */
/* ------------------------------------------------------------------ */

export interface ChatMessage {
  type: "user" | "assistant" | "meta" | "compact" | "refusal_fallback";
  uuid?: string;
  origin?: unknown;
  agentSender?: string;
  hiddenFromChat?: boolean;
  isSynthetic?: boolean;
  parentToolUseId?: string;
  createdAt?: number;
  content: Array<{
    key: string;
    isPartial?: boolean;
    /** 原体 ca @186724 三信号盒恒存在——块统一经 ca 构造,O9n @269699-269704/B9n @269756 直接访问依赖 */
    toolResult: { value?: unknown };
    progress: { value?: unknown };
    questionReplay: { value?: unknown };
    content:
      | { type: "text"; text: string }
      | { type: "tool_use"; id?: string; name: string }
      | { type: "image" | "document" }
      | { type: string; [k: string]: unknown };
  }>;
  [k: string]: unknown;
}

export interface SessionStore {
  busy: { value: boolean };
  runningAgentCalls: { value: unknown };
  messages: { value: ChatMessage[] };
  pastedContentId: { value: unknown };
  cwd: { value: string };
  engineSurface?: unknown;
  logEvent: (name: string, data?: Record<string, unknown>) => void;
  [k: string]: unknown;
}

export interface HostContext {
  openURL: (url: string) => void;
  host: string;
  fileOpener: { open: (path: string, loc: unknown) => void };
  focusViewEnabled: boolean;
  showMessageTimestamps?: boolean;
  messageTimeDisplay?: unknown;
  isAuthenticated?: { value: boolean };
  loginPromptDisabled?: boolean;
  authStatus?: { value: unknown };
  signOut?: () => void;
  showLogin?: () => void;
  commandRegistry?: { executeCommand: (cmd: string) => void };
  pendingPluginInstall?: { value?: unknown };
  [k: string]: unknown;
}

export interface RowExtras {
  readOnly?: boolean;
  held?: boolean;
  busy?: boolean;
  thinkingTokenEstimate?: { readonly value?: number } | number;
}

/* 单类样式模块：q1（ZQjaqw） */
const q1 = { visuallyHidden: "visuallyHidden_ZQjaqw" } as const;

/* ------------------------------------------------------------------ */
/* WLe @280385 —— 行 memo 比较器                                       */
/* ------------------------------------------------------------------ */

function rowPropsEqual(prev: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const msg = next.message as ChatMessage;
  if (msg.content.some((b) => b.isPartial)) return false; // 流式块强制重渲
  return (LTn as unknown as string[]).every((k) => prev[k] === next[k]);
}

/* ------------------------------------------------------------------ */
/* 引擎表面共享基建（外壳 1:1；深层叶子占位注明行号）                    */
/* ------------------------------------------------------------------ */

/** 引擎 store 的宽松形状（本文件内用到的成员） */
interface EngineStore {
  available: { value: boolean };
  lastMeasuredViewport?: unknown;
  mayAsk: (component: string, instanceId: string) => boolean;
  rowStanding: (component: string, instanceId: string) => "free" | "held" | "released";
  rowAnswerOf: (message: unknown) => EngineAnswer | undefined;
  noteRow: (message: unknown, answer: unknown, text: unknown, extra: unknown) => void;
  isHooked: (component: string) => boolean;
  noteUnoffered: (what: string) => void;
  noteShownCall: (id: string, call: unknown) => void;
  shownCallOf: (id: string) => unknown;
  noteInput: (isOwn: boolean) => void;
  isHoldingCards: () => boolean; // engineSurface.ts 同名成员（wLe @276974 Escape 持卡判定用）
  holdUnpainted: (el: unknown, isHeader: boolean) => void | (() => void);
  heldNotePlace: { value: unknown };
  watchHeldPlaces: (scroller: unknown) => void;
  runInBackground: (ids: string[]) => Promise<string>;
  backgroundTasksRefused: { value: boolean };
  foregroundCalls: { value: Set<string> | Map<unknown, string> };
  agentMapAgents: { value: Map<unknown, AgentState> };
  subagentTasks: { value: Map<string, { summary?: string; recentTools?: string[]; description?: string }> };
  permissionRequests: { value: Array<{ agentId?: string; taskId: string }> };
  sessionId: { value: string | null };
  sessionIdIsHeuristic?: boolean;
  cwd: { value: string };
  bookmarkHost?: () => {
    getSessionBookmarks: (id: string) => Promise<unknown>;
    updateSessionBookmark: (id: string, uuid: string, entry: unknown) => Promise<unknown>;
  } | undefined;
  config: { value?: { experimentGates?: Record<string, unknown> } };
  analyticsDisabled: { value: boolean };
  productFeedbackDisabled: { value: boolean };
  feedbackDisabled: boolean;
  feedbackSavedLocally: boolean;
  rateMessage: (uuid: string, dir: "positive" | "negative", meta: { surface: string; cleared: boolean }) => void;
  submitFeedback: (text: string) => Promise<unknown>;
  rewindCode: (uuid: string, opts?: unknown) => Promise<RewindCodeResult>;
  insertMetaMessage: (message: unknown) => void;
  // 字段名对齐宿主 channel.ts:1525（severity/buttons/onlyIfNotVisible），返回 buttonValue
  showNotification: (
    message: string,
    severity?: "info" | "warning" | "error",
    buttons?: readonly string[],
    onlyIfNotVisible?: boolean,
  ) => unknown;
  [k: string]: unknown;
}

const asEngine = (session: SessionStore): EngineStore => session as unknown as EngineStore;

/** ILe 内的 answer 形状（asked.text / tree / props.text / drawnBy） */
interface EngineAnswer {
  asked: { text: string };
  tree?: unknown;
  props?: { text?: unknown };
  drawnBy?: string[];
}

/** pf 返回形状（tree/handlers/drawnBy/props + answered） */
interface EngineUseResult {
  answered?: EngineAnswer;
  tree: unknown;
  drawnBy?: string[];
  handlers: Record<string, unknown>;
  props?: Record<string, unknown> | null;
}

type EngineTree = unknown;

/** 引擎卡片（kLn 产出；Xw 的 renamed/frame/card 消费方） */
interface EngineCard {
  name?: string;
  editedBy?: string[];
  result?: unknown;
  frameBody?: (n: ReactNode) => ReactNode;
  [k: string]: unknown;
}

/** 内容块（引擎判定用；content 放宽为 any 以兼容 ChatMessage 的联合块） */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface EngineContentBlock {
  key: string;
  isPartial?: boolean;
  toolResult?: { value?: unknown };
  content: any;
}

/** pf @5384627 —— 引擎站点编排 hook（真身见 components/engineSite.ts） */
const pf = useEngineSite as unknown as (opts: {
  store: EngineStore;
  component: string;
  instanceId: string;
  props: unknown;
  viewport?: unknown;
  distance?: () => number;
  onOpenUrl?: (url: string) => void;
}) => EngineUseResult;

/** 引擎 tool_use 内容对象（原体 kLn/DTt/NTt/MTt 的 block 实参 = Xw 的 r = t.content 内层） */
interface EngineToolUseInner {
  type?: string;
  id?: string;
  name?: string;
  input?: unknown;
  [k: string]: unknown;
}

/**
 * kLn @277572 —— 工具卡合成：把 store/block/result/use/drawn/tree 组合成引擎卡片
 *   {name?, input, result, editedBy?, frameBody?}；use/drawn/tree 皆空且结果未持有时返回
 *   undefined（走自有渲染）。frameBody 把自有渲染体嵌入引擎树；树被截断（cut）时并列保留。
 *   frame 用原体 xA @277664 形态（IRt 滚动锚 ref + own 经 uy 的 yRt 上下文透传 + Yw 键入上报）。
 */
const kLn = ((o: {
  store: EngineStore;
  block: EngineToolUseInner;
  result: unknown;
  isResultHeld: boolean;
  askedInput: unknown;
  askedOutput: unknown;
  use: unknown;
  drawn: unknown;
  usedBy?: string[];
  drawnBy?: string[];
  tree: unknown;
  treeBy?: string[];
  handlers: EngineTreeHandlers;
}) =>
  useMemo(() => {
    const { store, block, result, isResultHeld, askedInput, askedOutput, use, drawn, usedBy, drawnBy, tree, treeBy, handlers } =
      o;
    if (use === undefined && drawn === undefined && tree === null && !isResultHeld) return undefined;
    // 原体 @277586：`p = d !== null && !py(d)` —— 树里**没有**引擎引用时才由树接管结果
    const cut = tree !== null && !py(tree);
    // 原体 @277587-277598：`f = d === null || !hy(d) ? void 0 : (y) => m(xA, {store, component:"ToolResult", plugins:u, tree:d, own:y, handlers:h})`
    const frame =
      tree === null || !hy(tree)
        ? undefined
        : (own: ReactNode) => (
            <XA
              store={store}
              component="ToolResult"
              plugins={treeBy}
              tree={tree}
              own={own}
              handlers={handlers as unknown as Record<string, unknown>}
            />
          );
    const shown = DTt({
      block,
      result: cut || isResultHeld ? undefined : result,
      askedInput,
      askedOutput,
      use,
      drawn,
    }) as Record<string, unknown>;
    return {
      ...shown,
      editedBy: NTt({
        block,
        result,
        isResultHidden: cut && frame === undefined && !isResultHeld && result !== undefined,
        shown,
        askedInput,
        askedOutput,
        use,
        drawn,
        usedBy,
        drawnBy,
      }),
      // 原体 @277617：`frameBody: (y) => (f === void 0 ? y : p ? k(me, {children:[y, f(null)]}) : f(y))`
      frameBody: (own: ReactNode) => (frame === undefined ? own : cut ? <>{own}{frame(null)}</> : frame(own)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    o.store,
    o.block,
    o.result,
    o.isResultHeld,
    o.askedInput,
    o.askedOutput,
    o.use,
    o.drawn,
    o.usedBy,
    o.drawnBy,
    o.tree,
    o.treeBy,
    o.handlers,
  ])) as unknown as (o: {
  store: EngineStore;
  block: EngineToolUseInner;
  result: unknown;
  isResultHeld: boolean;
  askedInput: unknown;
  askedOutput: unknown;
  use: unknown;
  drawn: unknown;
  usedBy?: string[];
  drawnBy?: string[];
  tree: unknown;
  treeBy?: string[];
  handlers: EngineTreeHandlers;
}) => EngineCard | undefined;

/** sae @275168 —— 结果 → 引擎询问载荷：output 为 oae 脱敏文本经 OTt(TTt=65536) 截断 */
const sae = ((result: unknown) => {
  if (result === undefined) return undefined;
  const r = result as { content?: unknown; is_error?: boolean };
  return { output: OTt(oae(r), TTt), isErrored: r.is_error === true };
}) as unknown as (result: unknown) => { output?: unknown; isErrored?: boolean } | undefined;
/** aae @275173 —— tool_use 内容对象（{id,name,input} 直取）→ 引擎询问载荷：input 经
 *  pLe(input,{chars:cIn=262144},0) 截断，output 取 sae 产出的文本（i.output） */
const aae = ((
  inner: { id?: string; name?: string; input?: unknown },
  result: { isErrored?: boolean; output?: unknown } | undefined,
  isRunning: boolean,
) => ({
  tool_use_id: inner.id,
  tool: inner.name,
  input: pLe(inner.input, { chars: cIn }, 0),
  isRunning: result === undefined && isRunning,
  isErrored: result?.isErrored === true,
  isInterrupted: result === undefined && !isRunning,
  ...(result !== undefined && { output: result.output }),
})) as unknown as (inner: unknown, result: unknown, isRunning: boolean) => Record<string, unknown>;
/** ATt @275180 —— held 占位询问载荷：tool_use_id/tool 直取内层（input 不截断——原体无 pLe） */
const ATt = ((inner: { id?: string; name?: string }, result: unknown) => ({
  tool_use_id: inner.id,
  tool: inner.name,
  ...(result as Record<string, unknown>),
})) as unknown as (inner: unknown, result: unknown) => Record<string, unknown>;
/** j5 @5347xxx —— JSON 深比较（编辑痕迹判定） */
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
/** rae @5348xxx —— 纯对象（排除 null/数组） */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** Tfe @192864 —— lodash mapValues 等价（pLe 逐值递归用） */
function Tfe(input: unknown, fn: (value: unknown, key: string) => unknown): unknown {
  if (!isPlainObject(input)) return input;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input)) out[key] = fn(input[key], key);
  return out;
}
/** qN @192953 —— lodash pickBy 等价（谓词为真的键才保留；MTt 修剪用） */
function pickBy(input: unknown, predicate: (value: unknown, key: string) => boolean): Record<string, unknown> {
  if (!isPlainObject(input)) return {};
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input)) if (predicate(input[key], key)) out[key] = input[key];
  return out;
}
/** MTt @275243 —— 插件改写卡片：被编辑过则回退 name/input、清空 result；name 变化 → null
 *  （input 修剪 = qN(t.input, (i,o) => j5(i, n[o]))：与原始 input 一致的键才保留） */
const MTt = ((block: { name?: string; input?: unknown }, shown: Record<string, unknown>) => {
  if (shown.editedBy === undefined) return shown;
  if (shown.name !== block.name) return null;
  const originalInput = isPlainObject(block.input) ? block.input : {};
  return {
    name: shown.name,
    input: pickBy(shown.input, (value: unknown, key: string) => sameJson(value, originalInput[key])),
    result: undefined,
  };
}) as unknown as (block: unknown, card: unknown) => unknown;
/** RTt @5347611 —— 结果里含非 text 块（引擎卡片无法平铺渲染 → 记为 unoffered） */
const RTt = ((result: unknown): boolean => {
  const content = (result as { content?: Array<{ type?: string }> } | undefined)?.content;
  return Array.isArray(content) && content.some((part) => part.type !== "text");
}) as unknown as (result: unknown) => boolean;
/** DTt @275187 —— 合成 shown 卡 {name, input, result}；block 即 tool_use 内容对象（原体 e.input/e.name 直取）：
 *  input = use 缺失 → block.input；use.input 纯对象 → use.input；否则 askedInput；再非纯对象 → {}。
 *  result = drawn.output/use.output 中首个「字符串且 ≠ askedOutput」→ uIn 用它重建；否则原样透传。 */
const DTt = ((o: {
  block?: { name?: string; input?: unknown };
  result?: unknown;
  askedInput?: unknown;
  askedOutput?: unknown;
  use?: { tool?: string; input?: unknown; output?: unknown } | undefined;
  drawn?: { output?: unknown } | undefined;
}) => {
  const chosenInput =
    o.use === undefined ? o.block?.input : isPlainObject(o.use.input) ? o.use.input : o.askedInput;
  const chosenOutput = [
    (o.drawn as { output?: unknown } | undefined)?.output,
    (o.use as { output?: unknown } | undefined)?.output,
  ].find((v: unknown) => typeof v === "string" && v !== o.askedOutput) ?? o.askedOutput;
  return {
    name: typeof o.use?.tool === "string" && o.use.tool !== "" ? o.use.tool : o.block?.name,
    input: isPlainObject(chosenInput) ? chosenInput : {},
    result:
      o.result === undefined || typeof chosenOutput !== "string"
        ? o.result
        : uIn(o.result as { content?: unknown }, chosenOutput),
  };
}) as unknown as (o: object) => Record<string, unknown>;
/** oae @275166 —— 结果文本（string content 直取；否则拼接全部 text 块；sae/uIn/NTt 共用） */
function oae(result: { content?: unknown } | undefined): string {
  if (typeof result?.content === "string") return result.content;
  const parts = (result?.content ?? []) as Array<{ type?: string; text?: string }>;
  return parts.flatMap((part) => (part.type === "text" ? [part.text ?? ""] : [])).join("\n");
}
/** TTt @275162 —— 结果文本截断预算（chars）；cIn @275163 —— 输入截断预算；dIn @275164 —— pLe 递归深度上限 */
const TTt = 65536;
const cIn = 262144;
const dIn = 32;
/** OTt @275278 —— 按预算截断，超限时以截断标记收尾（La 走 UTF-16 码点边界） */
function OTt(text: string, budget: number): string {
  if (text.length <= budget) return text;
  const cutNote = "\n[Cut here: plugins change how this row is shown, and see no more of it]";
  const head = La(text, Math.max(0, budget - cutNote.length));
  return head + cutNote.slice(0, Math.max(0, budget - head.length));
}
/** pLe @275268 —— 输入树逐串截断（共享 {chars} 预算；深度 dIn 封顶返回 null） */
function pLe(value: unknown, budget: { chars: number }, depth: number): unknown {
  if (typeof value === "string") {
    const kept = OTt(value, Math.min(TTt, budget.chars));
    budget.chars -= kept.length;
    return kept;
  }
  if (typeof value !== "object" || value === null) return value;
  if (depth >= dIn) return null;
  if (Array.isArray(value)) return value.map((item) => pLe(item, budget, depth + 1));
  return Tfe(value as Record<string, unknown>, (item) => pLe(item, budget, depth + 1));
}
/** uIn @275229 —— 用修剪文本重建 result（保留非 text 块；文本无差异时原样返回） */
function uIn(result: { content?: unknown }, text: string): { content?: unknown } {
  if (text === oae(result)) return result;
  const nonText =
    typeof result.content === "string" || result.content === undefined
      ? []
      : (result.content as Array<{ type?: string }>).filter((part) => part.type !== "text");
  return {
    ...result,
    content: nonText.length === 0 ? text : [{ type: "text", text }, ...nonText],
  };
}
/** w0 @5347xxx —— 去重（保持首次出现顺序） */
function uniq(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}
/** NTt @275203 —— 卡片归属名（名字/输入/输出任一变化 → 附 usedBy；被改写/隐藏 → 附 drawnBy） */
const NTt = ((o: {
  block: { name?: string };
  result?: { content?: unknown };
  isResultHidden?: boolean;
  shown: { name?: string; input?: unknown; result?: { content?: unknown } };
  askedInput?: unknown;
  askedOutput?: string;
  use?: { tool?: string; input?: unknown; output?: string };
  drawn?: { output?: string };
  usedBy?: string[];
  drawnBy?: string[];
}) => {
  const askedOutput = o.askedOutput ?? (o.result ? oae(o.result as { content?: unknown }) : undefined);
  const shownText = o.shown.result === undefined ? askedOutput : oae(o.shown.result as { content?: unknown });
  const rewritten = shownText !== askedOutput && shownText === o.drawn?.output;
  const groups: Array<string[] | undefined> = [];
  const changed =
    o.shown.name !== o.block.name ||
    (o.use !== undefined && !sameJson(o.shown.input, o.askedInput)) ||
    (shownText !== askedOutput && !rewritten);
  if (changed) groups.push(o.usedBy);
  if (rewritten || o.isResultHidden) groups.push(o.drawnBy);
  const kept = groups.filter((group) => group === undefined || group.length > 0);
  // 原体 @275211：`f.length === 0 ? void 0 : w0(f.flatMap((g) => g ?? []))` —— w0 = [...new Set]，
  // f 非空但全为 undefined 组时扁平为 []（editedBy = []，与 undefined 语义有别）
  if (kept.length === 0) return undefined;
  return uniq(kept.flatMap((group) => group ?? []));
}) as unknown as (o: object) => string[] | undefined;
/** 脱敏标记词表（原 SKe @3727xxx） */
const REDACTION_WORDS = "secret|key|token|password|email|phone|pii|censored|filtered";
/** bQt @3727xxx —— 脱敏占位：[secret] / [token_x] / [████] / ●●● 等 */
const REDACTION_MARK = new RegExp(`\\[(?:(?:${REDACTION_WORDS})(?:[_:-](?:${REDACTION_WORDS}))?|[█■●•x*]+)\\]|[█■●•x]{3,}`, "iu");
/** IKe / Ofe / vQt —— 可见字符集（空白 + 控制符 + 默认可忽略符 + 盲文空白视为不可见） */
const INVISIBLE_CHARS = "\\s\\p{C}\\p{Default_Ignorable_Code_Point}\\u2800";
const VISIBLE_RUN = new RegExp(`[^${INVISIBLE_CHARS}]`, "gu");
const VISIBLE_TOKEN = new RegExp(`[^${INVISIBLE_CHARS}]+`, "gu");
const MEANINGFUL_CHAR = /(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}]/u;
/** kKe @3727xxx —— 从 from 起找首个可见字符位置 */
function firstVisibleFrom(text: string, from: number): number {
  VISIBLE_RUN.lastIndex = from;
  return VISIBLE_RUN.test(text) ? VISIBLE_RUN.lastIndex : -1;
}
/** Ffe @3727xxx —— 可见字符段数 */
function visibleRunCount(text: string): number {
  return text.match(VISIBLE_TOKEN)?.length ?? 0;
}
/**
 * LKe @3727837 —— 脱敏比对：original 能否由 redacted（含 [secret]/[████] 占位）抹除得到。
 *   规则：shown 被脱敏标记切成若干段；每段须在 current 中按序出现（含非空标记段需
 *   真正出现词元）；首段是前缀、尾段是后缀；且被抹除部分的可见字符数不超过总长的一半。
 */
const LKe = ((original: string, redacted: string): boolean => {
  const current = original;
  const shown = redacted;
  const [head = "", ...middles] = shown.split(REDACTION_MARK);
  const tail = middles.pop();
  if (tail === undefined || !current.startsWith(head)) return false;
  let cursor = head.length;
  let removed = 0;
  for (const middle of middles) {
    const visibleAt = firstVisibleFrom(current, cursor);
    const hit = visibleAt !== -1 && MEANINGFUL_CHAR.test(middle) ? current.indexOf(middle, visibleAt) : -1;
    if (hit === -1) return false;
    removed += visibleRunCount(current.slice(cursor, hit));
    cursor = hit + middle.length;
  }
  const tailAt = firstVisibleFrom(current, cursor);
  const tailStart = current.length - tail.length;
  return (
    tailAt !== -1 &&
    tailStart >= tailAt &&
    current.endsWith(tail) &&
    2 * (removed + visibleRunCount(current.slice(cursor, tailStart))) <= visibleRunCount(current)
  );
}) as unknown as (original: string, redacted: string) => boolean;
const dq = ((text: string, plugin: string) => text.startsWith(`${plugin}: `) ? text.slice(plugin.length + 2) : text) as unknown as (text: string, plugin: string | string[]) => string | undefined;
/** Hfe @193570 —— 引擎改写后的消息克隆（withContent 深层 → 占位透传原消息） */
const Hfe = ((message: ChatMessage) => message) as unknown as (
  message: ChatMessage,
  text?: string,
  isPartial?: boolean,
) => ChatMessage;
/** F8 @193561 —— 引擎 props 文本（assistant 拼正文 / user 走 VN 重写） */
function F8(message: ChatMessage, pastedContentId: unknown): string {
  if (message.type === "assistant") {
    return message.content
      .flatMap((b) =>
        b.content.type === "text" && !Hd(b.content) ? [(b.content as { type: "text"; text: string }).text] : [],
      )
      .join("\n\n");
  }
  // TKe @193614 —— user 文本聚合（EKe WeakMap 缓存优化省略，语义一致）
  let text = "";
  for (const b of message.content) {
    const c = ac(b.content);
    if (c?.type === "text") text += (c as { type: "text"; text: string }).text;
  }
  return VN(text, message.origin, pastedContentId) as string;
}
/** Yw @276977 —— 引擎站点键入捕获：keydown/input 双 capture；own 自绘区内事件不上报 */
function Yw(store: EngineStore, isOwn: boolean): Record<string, unknown> {
  return {
    onKeyDownCapture: (ev: React.KeyboardEvent) => {
      if (!SRt(ev))
        wLe(
          store,
          {
            key: ev.key,
            isComposing: ev.nativeEvent.isComposing,
            keyCode: ev.nativeEvent.keyCode,
            preventDefault: () => ev.preventDefault(),
          },
          () => store.noteInput(isOwn),
        );
    },
    onInputCapture: (ev: React.FormEvent) => {
      if (!SRt(ev)) store.noteInput(isOwn);
    },
  };
}
const SLe = ((drawnBy: string[] | undefined, component: string) => drawnBy?.join("+") || component) as unknown as (
  drawnBy: string[] | undefined,
  component: string,
) => string;
/** aW @270227 / kIe @270215 —— 插件名清单文案 */
function kIe(names: string[]): string[] {
  if (names.length === 0) return ["a plugin"];
  const parts: string[] = ["the "];
  for (const [n, name] of names.entries()) {
    const joiner =
      n < names.length - 2 ? ", " : n === names.length - 2 ? " and " : names.length === 1 ? " plugin" : " plugins";
    parts.push(KN(name), joiner);
  }
  return parts;
}
function aW(names: string[]): string {
  return kIe(names).join("");
}
function Ig(names: string[], prefix = "From"): string {
  return `${prefix} ${aW(names)}`;
}
/** wLn/kLe/ELe @277129-277131 —— 引擎占位样式/文案常量 */
const wLn: React.CSSProperties = { visibility: "hidden" };
const kLe = "Waiting for your plugins…";
const ELe =
  "This was shown before your plugins checked it. Text they would hide may have been visible.";

/* 基础小件（真实还原） */

/** mae @277401 —— 共享空 props 哨兵对象 */
const mae: Record<string, unknown> = {};
/** TW @277302 —— 元素到视口的距离（供引擎 mayAsk 距离排序） */
function TW(el: HTMLElement | null): number {
  if (el === null) return 1 / 0;
  const rect = el.getBoundingClientRect();
  const innerH = el.ownerDocument.defaultView?.innerHeight ?? 0;
  return Math.max(0, rect.top - innerH, -rect.bottom);
}
/** fae @277308 —— 引擎标记与上一行 sticky 的 --engine-mark-top 同步 */
function fae(ref: React.RefObject<HTMLElement | null>, enabled: boolean | undefined | null): void {
  ni(() => {
    const el = ref.current;
    const prev = el?.parentElement?.firstElementChild;
    if (!enabled || !el || !prev || prev === el) return;
    const ro = new ResizeObserver(() =>
      el.style.setProperty(
        "--engine-mark-top",
        prev.ownerDocument.defaultView?.getComputedStyle(prev).position === "sticky"
          ? `${prev.getBoundingClientRect().height}px`
          : "0px",
      ),
    );
    ro.observe(prev);
    return () => ro.disconnect();
  }, [ref, enabled]);
}
/** ty @265280 —— 行渲染后滚动锚定（深层滚动子系统 @265280-265340；占位 no-op） */
export function ty(ref: React.RefObject<HTMLElement | null>, pin: unknown): void { // 原 ty（bAt 复用）
  void ref;
  void pin;
}
/** i0 @277396 —— 引擎待定值：非 pending 期间冻结上次值 */
export function i0<T>(value: T, pending: boolean): T | undefined { // 原 i0 @277396（bAt 复用）
  const ref = useRef<T>(value);
  if (value !== undefined || !pending) ref.current = value;
  return ref.current;
}
/** RW @277641 —— once 标志：条件首次为真时返回 true，此后锁定 */
function RW(condition: boolean, reset = true): boolean {
  const ref = useRef(false);
  const hit = reset && condition && !ref.current;
  if (reset && !hit) ref.current = true;
  return hit;
}
/** CLn @277324 —— 引擎树追加改写文本（assistant→Markdown / 其余→Text） */
function CLn(tree: EngineTree, text: string, isAssistant: boolean): EngineTree {
  return {
    type: "Box",
    props: { flexDirection: "column" },
    children: [
      ...(tree === null ? [] : [tree]),
      isAssistant
        ? { type: "Markdown", key: undefined, text, isDim: false, press: undefined, pressableLinks: undefined }
        : { type: "Text", props: {}, children: [text] },
    ],
  };
}
/** py @277343 —— 树中是否含引擎节点/被截断分支 */
export function py(tree: EngineTree): boolean { // 原 py @277343（bAt 复用）
  return (
    typeof tree !== "string" &&
    ((tree as { type?: string }).type === "engine" ||
      ((tree as { type?: string; hasLeftOut?: boolean }).type === "cut" &&
        (tree as { hasLeftOut?: boolean }).hasLeftOut === true) ||
      ("children" in (tree as object) &&
        ((tree as { children?: unknown[] }).children ?? []).some((child) => py(child))))
  );
}
/** hy @277351 —— 树中是否有可见内容 */
export function hy(tree: EngineTree): boolean { // 原 hy @277351（bAt 复用）
  if (typeof tree === "string") return tree.trim() !== "";
  const t = tree as {
    type?: string;
    props?: { borderStyle?: unknown; backgroundColor?: unknown; children?: unknown[] };
    children?: unknown[];
    text?: string;
    source?: string;
  };
  switch (t.type) {
    case "engine":
      return false;
    case "fragment":
      return (t.children ?? []).some((child) => hy(child));
    case "Box":
    case "Text":
      return (
        typeof t.props?.borderStyle === "string" ||
        t.props?.backgroundColor !== undefined ||
        ((t.props?.children ?? t.children ?? []) as unknown[]).some((child) => hy(child))
      );
    case "Markdown":
      return (t.text ?? "").trim() !== "";
    case "Code":
      return (t.source ?? "").trim() !== "";
    default:
      return true;
  }
}
/** Uy @8916 —— 引擎不接管的聚合读工具 */
const Uy = "ReadCoalesced";
/** TLe @277406 —— 块是否由引擎表面渲染 */
function TLe(block: EngineContentBlock): boolean {
  return (
    block.content.type === "tool_use" &&
    block.content.name !== Uy &&
    !(block.isPartial === true && block.toolResult?.value === undefined)
  );
}
/** gae @277402 —— 单块消息的引擎 tool 行内容 */
function gae(message: ChatMessage): EngineContentBlock | undefined {
  const [first] = message.content;
  return message.content.length === 1 && first !== undefined && TLe(first as unknown as EngineContentBlock)
    ? (first as unknown as EngineContentBlock)
    : undefined;
}
/* 滚动锚定小件（@265103-265162，供 IRt 使用） */
const Y1 = 50;
function xg(el: HTMLElement): number {
  return el.scrollHeight - el.scrollTop - el.clientHeight;
}
const Cre = new WeakMap<HTMLElement, { current: boolean }>();
function D7(el: HTMLElement): boolean {
  return Cre.get(el)?.current ?? false;
}
function kre(el: HTMLElement): HTMLElement | undefined {
  let cur = el.parentElement;
  while (cur && !Cre.has(cur)) cur = cur.parentElement;
  return cur ?? undefined;
}
/** IRt @277374 —— 引擎行自绘区域高度变化的自动滚底 */
function IRt(ref: React.RefObject<HTMLElement | null>): void {
  ni(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let own = ERt(el);
    const ro = new ResizeObserver(() => {
      const delta = ERt(el) - own;
      own += delta;
      const scroller = kre(el);
      if (delta > 0 && scroller && !D7(scroller) && xg(scroller) - delta < Y1) scroller.scrollTop = scroller.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
}
/** ERt @277389 —— 容器与 [data-engine-own] 的高度差 */
function ERt(el: HTMLElement): number {
  const own = el.querySelector("[data-engine-own]");
  return el.getBoundingClientRect().height - (own?.getBoundingClientRect().height ?? 0);
}
/** LRt @277629 —— 引擎行 standing + released 时 props 变化强制重渲 */
function LRt(store: EngineStore, component: string, instanceId: string, props: unknown): "free" | "held" | "released" {
  const prev = useRef<unknown>(mae);
  const [, force] = lk((c: number) => c + 1, 0);
  const standing = store.rowStanding(component, instanceId);
  const released = standing === "released" && props !== mae && prev.current !== props;
  useEffect(() => {
    prev.current = props;
    if (released) force();
  }, [props, released]);
  return released ? "held" : standing;
}
/** bae @277647 —— 引擎 held 行占位（待插件判定） */
function bae({ store, heldRef, isRowWide }: { store: EngineStore; heldRef?: React.RefObject<HTMLElement | null>; isRowWide: boolean }): ReactNode {
  const inner = useRef<HTMLElement | null>(null);
  const ref = heldRef ?? inner;
  return (
    <div ref={ref as React.RefObject<HTMLDivElement>} className={$i.toolRowHeld} data-engine-held="">
      <LLEC store={store} placeRef={ref} standsAs={isRowWide ? "row" : "column"} />
    </div>
  );
}
/** vae @277657 —— released 说明行 */
function vae(): ReactNode {
  return (
    <div className={$i.rowReleasedNote} role="note">
      {ELe}
    </div>
  );
}
/** xA @277664 —— 引擎自绘树 + 自有内容的组合行 */
export function xA({ // 原 xA —— 引擎已绘制树 + own 槽（bAt 复用）
  store,
  component,
  plugins,
  tree,
  own,
  handlers,
}: {
  store: EngineStore;
  component: string;
  plugins?: string[];
  tree: EngineTree;
  own: ReactNode | null;
  handlers: SiteHandlers | Record<string, unknown>; // 原体 bAt 传 pf 的 SiteHandlers（bAt 复用）
}): ReactNode {
  const ownRef = useRef<HTMLDivElement | null>(null);
  IRt(ownRef);
  return (
    <N0 plugins={plugins} className={$i.rowMark}>
      <div
        ref={ownRef}
        className={`${$i.row} ${$i.rowAlone}`}
        data-engine-site={component}
        {...(Yw(store, false) as object)}
      >
        <UY tree={tree} own={own} {...handlers} />
      </div>
    </N0>
  );
}
/** SLn @277443 / ARt @277761 / DRt @277764 —— 折叠 reads 的空渲染/no-op */
function SLn(): null {
  return null;
}
function ARt(): null {
  return null;
}
function DRt(): void {}
void ARt;
void DRt;

/* ------------------------------------------------------------------ */
/* TRt @277413 —— engine reads 折叠组外壳                               */
/* ------------------------------------------------------------------ */

function TRt({
  store,
  reads,
  isExpanded,
  onOpenUrl,
  renderRead,
  children,
}: {
  store: EngineStore;
  reads: ChatMessage[];
  isExpanded: boolean;
  onOpenUrl: (url: string) => void;
  renderRead: (message: ChatMessage, index: number) => ReactNode;
  children?: ReactNode;
}) {
  useSignals();
  const first = reads[0]?.content[0] as EngineContentBlock | undefined;
  const standing = store.rowStanding("ToolUse", first === undefined ? "" : (first.content.id ?? ""));
  // i0：hooked 标记在 standing 非空闲期间冻结
  const hooked = i0(store.isHooked("ToolUse") || undefined, standing !== "free");
  const expanded = isExpanded || hooked === true || first === undefined;
  const held = RW(standing === "held", !expanded);
  // 展开（或无首块）→ 全部行内联渲染
  if (expanded) return <>{reads.map((read, index) => renderRead(read, index))}</>;
  return (
    <ME>
      <Xw store={store} content={first!} isRunning={false} onOpenUrl={onOpenUrl}>
        {SLn}
      </Xw>
      {held ? <BAE store={store} isRowWide={true} /> : null}
      {standing === "released" ? <VAE /> : null}
      {held ? null : children}
    </ME>
  );
}

/* ------------------------------------------------------------------ */
/* Xw @277446 —— engine tool_use / tool_result 表面（外壳 1:1）          */
/* ------------------------------------------------------------------ */

/** Xw children 回调收到的卡片信息（rowRef/isUnpainted/card/renamed/frame） */
interface EngineCardInfo {
  rowRef: React.RefObject<HTMLElement | null>;
  isUnpainted: boolean;
  card: EngineCard | undefined;
  renamed: string | null | undefined;
  frame: (own: ReactNode) => ReactNode;
}

function Xw({
  store,
  content,
  isRunning,
  onOpenUrl,
  children,
}: {
  store: EngineStore;
  content: EngineContentBlock;
  isRunning: boolean;
  onOpenUrl: (url: string) => void;
  children: (card: EngineCardInfo) => ReactNode;
}) {
  useSignals();
  const input = content.content;
  const result = content.toolResult?.value;
  const available = store.available.value;
  const mayAskUse = available && store.mayAsk("ToolUse", input.id ?? "");
  const mayAskResult = available && result !== undefined && store.mayAsk("ToolResult", input.id ?? "");
  const resultProps = useMemo(() => (mayAskUse || mayAskResult ? sae(result) : undefined), [mayAskUse, mayAskResult, result]);
  const useProps = useMemo(() => (mayAskUse ? aae(input, resultProps, isRunning) : mae), [mayAskUse, input, resultProps, isRunning]);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const distance = useCallback(() => (rowRef.current === null ? 0 : TW(rowRef.current)), []);
  const useAsk = pf({
    store,
    component: "ToolUse",
    instanceId: input.id ?? "",
    props: useProps,
    viewport: mayAskUse ? store.lastMeasuredViewport : undefined,
    distance,
    onOpenUrl,
  });
  const treeHasOwn = useAsk.tree !== null && !py(useAsk.tree);
  const heldResult = mayAskResult && resultProps !== undefined && !treeHasOwn;
  const heldProps = useMemo(() => (heldResult && resultProps !== undefined ? ATt(input, resultProps) : mae), [heldResult, input, resultProps]);
  const resultAsk = pf({
    store,
    component: "ToolResult",
    instanceId: input.id ?? "",
    props: heldProps,
    viewport: heldResult ? store.lastMeasuredViewport : undefined,
    distance,
    onOpenUrl,
  });
  const useStanding = LRt(store, "ToolUse", input.id ?? "", useProps);
  const resultStanding = LRt(store, "ToolResult", input.id ?? "", heldProps);
  const resultMode = result === undefined || treeHasOwn ? "free" : resultStanding;
  const frozenUse = i0(useAsk.props, useStanding !== "free");
  const frozenResult = i0(resultAsk.props, resultMode !== "free");
  const usedBy = i0(useAsk.props && { names: useAsk.drawnBy }, useStanding !== "free") as
    | { names?: string[] }
    | undefined;
  const drawnByInfo = i0(resultAsk.props && { names: resultAsk.drawnBy }, resultMode !== "free") as
    | { names?: string[] }
    | undefined;
  const askedInput = i0((useProps as { input?: unknown })?.input, useStanding !== "free");
  const askedOutput = i0(
    (resultProps as { output?: unknown } | undefined)?.output,
    useStanding !== "free" || resultMode !== "free",
  );
  const unpainted = RW(useStanding === "held" && frozenUse === undefined);
  const standings = [
    useAsk.props !== undefined || (frozenUse != null && "output" in frozenUse) ? "free" : useStanding,
    frozenResult !== undefined ? "free" : resultMode,
  ];
  const resultHeld = RW(standings.includes("held"), result !== undefined);
  const releasedRef = useRef(false);
  releasedRef.current =
    (useStanding !== "free" || resultMode !== "free") &&
    (releasedRef.current ||
      (useStanding === "released" && frozenUse === undefined) ||
      (result !== undefined && !resultHeld && standings.includes("released")));
  const released = releasedRef.current;
  // kLn @277572：合成引擎卡片（use/drawn/tree 皆空且结果未持有时 → undefined 走自有渲染）。
  // 原体 @277521 `block: r`（r = t.content，tool_use 内容对象内层）——DTt/NTt 取 e.name/e.input。
  const card = kLn({
    store,
    block: input as EngineToolUseInner,
    result,
    isResultHeld: resultHeld,
    askedInput,
    askedOutput,
    use: frozenUse,
    drawn: frozenResult,
    usedBy: usedBy?.names,
    drawnBy: drawnByInfo?.names,
    tree: resultAsk.tree,
    treeBy: resultAsk.drawnBy,
    handlers: resultAsk.handlers as unknown as EngineTreeHandlers,
  });
  const unoffered =
    card === undefined
      ? undefined
      : RTt(card.result)
        ? "a block of its result that is not text"
        : (content as { questionReplay?: { value?: { status?: string } } }).questionReplay?.value?.status === "answered"
          ? "the answers given to it after a resume"
          : undefined;
  useEffect(() => {
    if (unoffered !== undefined) store.noteUnoffered(`${unoffered} (a tool call's row)`);
  }, [store, unoffered]);
  // 原体 @277527：`MTt(r, te)` —— block 同为 tool_use 内容对象内层
  const shownCall = useMemo(
    () => (treeHasOwn ? null : unpainted || card === undefined ? undefined : MTt(input as EngineToolUseInner, card)),
    [treeHasOwn, unpainted, input, card],
  );
  useEffect(() => {
    if (shownCall !== undefined) store.noteShownCall(input.id ?? "", shownCall);
  }, [store, input.id, shownCall]);
  const useTreeVisible = useAsk.tree !== null && hy(useAsk.tree);
  const info: EngineCardInfo = useMemo(
    () => ({
      rowRef,
      isUnpainted: unpainted,
      card,
      renamed: unpainted ? null : card?.name === input.name ? undefined : card?.name,
      frame: (own: ReactNode) => {
        if (unpainted) return <BAE store={store} isRowWide={false} />;
        const withEdited =
          card?.editedBy === undefined ? null : <_A plugins={card.editedBy} lead="Edited by" />;
        const framed = (
          <ME>
            {withEdited}
            {own}
          </ME>
        );
        const framedTree =
          useAsk.tree === null || !useTreeVisible
            ? framed
            : (
                <XA
                  store={store}
                  component="ToolUse"
                  plugins={useAsk.drawnBy}
                  tree={useAsk.tree}
                  own={treeHasOwn ? null : framed}
                  handlers={useAsk.handlers}
                />
              );
        return released ? <ME><VAE />{framedTree}</ME> : framedTree;
      },
    }),
    [card, input, unpainted, released, useAsk.tree, useAsk.drawnBy, useAsk.handlers, useTreeVisible, treeHasOwn, store],
  );
  fae(rowRef, useTreeVisible || resultAsk.tree !== null || card?.editedBy !== undefined);
  ty(rowRef, mayAskUse || mayAskResult || useStanding !== "free" || resultMode !== "free" ? info : undefined);
  return treeHasOwn && !useTreeVisible ? null : children(info);
}

/* ------------------------------------------------------------------ */
/* ILe @277133 —— engine 消息行状态容器（外壳 1:1）                      */
/* ------------------------------------------------------------------ */

/** ILe children 回调收到的行信息（message/engineRow） */
interface EngineRowInfo {
  message: ChatMessage;
  rowRef: React.RefObject<HTMLElement | null>;
  style?: React.CSSProperties;
  standIn?: Record<string, unknown>;
  ink: (isCompact: boolean) => ReactNode;
}

function ILe({
  store,
  message,
  instanceId,
  isFirstOfReply,
  pastedContentId,
  isAskable,
  onOpenUrl,
  children,
}: {
  store: EngineStore;
  message: ChatMessage;
  instanceId: string;
  isFirstOfReply: boolean;
  pastedContentId: unknown;
  isAskable: boolean;
  onOpenUrl: (url: string) => void;
  children: (engineRow: EngineRowInfo) => ReactNode;
}) {
  useSignals();
  const component = message.type === "user" ? "UserMessage" : "AssistantMessage";
  const askable = isAskable && store.available.value && store.mayAsk(component, instanceId);
  const standing = isAskable ? store.rowStanding(component, instanceId) : "free";
  const text = F8(message, pastedContentId);
  const props = useMemo(
    () =>
      component === "UserMessage"
        ? { text, origin: { kind: "sdk" }, isExpanded: true }
        : { text, isFirstOfReply },
    [component, text, isFirstOfReply],
  );
  const rowRef = useRef<HTMLDivElement | null>(null);
  const distance = useCallback(() => TW(rowRef.current), []);
  const { answered, handlers } = pf({
    store,
    component,
    instanceId,
    props,
    viewport: askable ? store.lastMeasuredViewport : undefined,
    distance,
    onOpenUrl,
  });
  const [localAnswer, setLocalAnswer] = useState<EngineAnswer | undefined>(() => store.rowAnswerOf(message));
  const answer = standing === "free" ? undefined : (answered ?? localAnswer);
  if (answer !== localAnswer) setLocalAnswer(answer);
  const textMatches = answer?.asked.text === text;
  const drawn = textMatches || standing === "held" ? answer : undefined;
  const firstSeen = useRef(false);
  const waiting = standing === "held" && drawn === undefined && !firstSeen.current;
  if (drawn === undefined && !waiting) firstSeen.current = true;
  const answerTree = (drawn?.tree ?? null) as EngineTree;
  const treeHasOwn = answerTree !== null && !py(answerTree);
  const askedText = drawn?.asked.text;
  const propsText = typeof drawn?.props?.text === "string" ? (drawn.props.text as string) : askedText;
  const hasPartial = message.content.some((b) => b.isPartial);
  const overrideText = typeof propsText === "string" && (propsText !== text || hasPartial) ? propsText : undefined;
  const commandPlugin = store.available.value ? (message.commandPlugin as string | undefined) : undefined;
  const drawnByNames = drawn?.drawnBy;
  const pluginNames = useMemo(() => (commandPlugin === undefined ? drawnByNames : [commandPlugin]), [commandPlugin, drawnByNames]);
  const hasPlugins = pluginNames === undefined || pluginNames.length > 0;
  const edited = typeof propsText === "string" && propsText !== askedText;
  const rewrittenText =
    commandPlugin !== undefined
      ? dq(text, commandPlugin)
      : edited && hasPlugins && !treeHasOwn && !(typeof askedText === "string" && LKe(askedText, propsText))
        ? propsText
        : undefined;
  const rewritten = treeHasOwn || rewrittenText !== undefined;
  const shown = useMemo(
    () =>
      rewritten
        ? Hfe(message, undefined)
        : overrideText !== undefined
          ? Hfe(message, overrideText, hasPartial)
          : message,
    [message, rewritten, overrideText, hasPartial],
  );
  const answerTreeShaped = useMemo(
    () => (rewrittenText === undefined ? answerTree : CLn(answerTree, rewrittenText, component === "AssistantMessage")),
    [answerTree, rewrittenText, component],
  );
  const treeVisible = answerTreeShaped !== null && hy(answerTreeShaped);
  const pluginInfo = useMemo(
    () => (hasPlugins && rewritten && treeVisible ? { plugins: pluginNames ?? [], words: rewrittenText } : undefined),
    [hasPlugins, rewritten, treeVisible, pluginNames, rewrittenText],
  );
  const noteEligible = textMatches || standing !== "held";
  useEffect(() => {
    if (isAskable) store.noteRow(message, answer, noteEligible ? shown : undefined, noteEligible ? pluginInfo : undefined);
  }, [store, message, isAskable, answer, noteEligible, shown, pluginInfo]);
  const markMissing = hasPlugins && (rewritten ? !treeVisible : edited);
  const emptyStandIn = hasPlugins && rewritten && treeVisible && shown.isEmpty;
  const releasedRef = useRef(false);
  releasedRef.current = standing !== "free" && (releasedRef.current || (standing === "released" && drawn === undefined));
  const wasReleased = releasedRef.current;
  const info: EngineRowInfo = useMemo(
    () => ({
      message: shown,
      rowRef,
      style: waiting ? wLn : undefined,
      standIn: emptyStandIn ? { role: "article", "aria-label": Ig(pluginNames ?? []) } : undefined,
      ink: (isCompact: boolean) => (
        <ME>
          {waiting ? <LLEC store={store} placeRef={rowRef} standsAs={isCompact ? "header" : "row"} /> : null}
          {wasReleased && !waiting ? (
            <div className={$i.rowReleasedNote} role="note">
              {ELe}
            </div>
          ) : null}
          {markMissing ? <_A plugins={pluginNames ?? []} lead="Edited by" /> : null}
          {!treeVisible ? null : (
            <N0 plugins={pluginNames} className={$i.rowMark} isNamedOutside={emptyStandIn as boolean}>
              <div
                className={`${$i.row} ${isCompact ? $i.rowCompact : rewritten ? $i.rowAlone : ""}`}
                data-engine-site={component}
                {...(Yw(store, false) as object)}
              >
                <UY tree={answerTreeShaped} {...handlers} owner={SLe(drawnByNames, component)} />
              </div>
            </N0>
          )}
        </ME>
      ),
    }),
    [shown, waiting, wasReleased, answerTreeShaped, drawnByNames, pluginNames, treeVisible, rewritten, markMissing, emptyStandIn, handlers, store, component],
  );
  fae(rowRef, hasPlugins && (treeVisible || markMissing));
  ty(rowRef, askable || standing !== "free" ? info : undefined);
  return shown !== message && shown.isEmpty && !treeVisible ? null : children(info);
}

/** me —— Fragment 别名（原符号）；ME 供 JSX 使用 */
const me = Fragment;
const ME = Fragment;
const na = Fragment;

/* ------------------------------------------------------------------ */
/* $Le @280523 —— engine tool group 折叠组外壳                          */
/* ------------------------------------------------------------------ */

/** PTn @280519 —— 组调用 props 的 JSON 预算（字节） */
const PTn = 196608;
const OTn: Record<string, unknown> = {};
const FTn: unknown[] = [];
/** vAt @280522 —— 组内信号（Provider 置 true 表示已处于分组渲染内） */
const vAt = sk(false);

function $Le({
  store,
  rows,
  isBusy,
  isExpanded,
  onOpenUrl,
  children,
}: {
  store: EngineStore;
  rows: ChatMessage[];
  isBusy: boolean;
  isExpanded: boolean;
  onOpenUrl: (url: string) => void;
  children: (isExpanded: boolean, heldRef: React.RefObject<HTMLElement | null>) => ReactNode;
}) {
  useSignals();
  // 汇总所有可见行 → 引擎行 → 引擎块
  const blocks = _At(
    rows.flatMap((row) =>
      row.hiddenFromChat ? [] : ((ij(row) ?? [row]) as ChatMessage[]).flatMap((m) => gae(m) ?? []),
    ),
  );
  const groupId = `group:${blocks[0]?.content.type === "tool_use" ? (blocks[0]!.content.id ?? "") : ""}`;
  const inGroup = useContext(vAt);
  const askable = !inGroup && store.available.value && blocks.length > 0 && store.mayAsk("ToolGroup", groupId);
  const results = _At(askable ? blocks.map((b) => b.toolResult?.value) : FTn);
  const groupProps = useMemo(() => {
    if (!askable) return OTn;
    const pending = isBusy && results.includes(undefined);
    return {
      calls: BTn(blocks.map((b, i) => aae(b.content, sae(results[i]), pending))),
      isActive: pending,
      isExpanded,
    };
  }, [askable, blocks, results, isBusy, isExpanded]);
  const heldRef = useRef<HTMLDivElement | null>(null);
  const distance = useCallback(() => TW(heldRef.current), []);
  const { tree, props, drawnBy, handlers } = pf({
    store,
    component: "ToolGroup",
    instanceId: groupId,
    props: groupProps,
    viewport: askable ? store.lastMeasuredViewport : undefined,
    distance,
    onOpenUrl,
  });
  const standing = inGroup || blocks.length === 0 ? "free" : store.rowStanding("ToolGroup", groupId);
  const frozen = i0(
    useMemo(
      () =>
        props === undefined
          ? undefined
          : {
              isExpanded:
                typeof (props as { isExpanded?: unknown }).isExpanded === "boolean" &&
                (props as { isExpanded?: unknown }).isExpanded !== (groupProps as { isExpanded?: unknown }).isExpanded
                  ? (props as { isExpanded?: boolean }).isExpanded
                  : undefined,
              isLeftOut: tree !== null && !py(tree),
            },
      [props, groupProps, tree],
    ),
    standing !== "free",
  );
  const effectiveExpanded = frozen?.isExpanded ?? isExpanded;
  const held = RW(frozen === undefined && standing === "held", !inGroup && blocks.length > 0);
  const released = standing === "released" && (frozen === undefined || frozen.isLeftOut);
  const pin = useMemo(() => ({ tree, isUnfolded: effectiveExpanded }), [tree, effectiveExpanded]);
  if ((ty(heldRef, askable ? pin : undefined), held)) {
    return <BAE store={store} heldRef={heldRef} isRowWide={true} />;
  }
  const own =
    tree !== null && !py(tree) ? null : (
      <vAt.Provider value={true}>
        {released ? <VAE /> : null}
        {children(effectiveExpanded, heldRef)}
      </vAt.Provider>
    );
  return tree === null || !hy(tree) ? own : (
      <XA store={store} component="ToolGroup" plugins={drawnBy} tree={tree} own={own} handlers={handlers} />
    );
}

/** _At @280624 —— 数组 useMemo（逐元素比较，不等才换引用） */
function _At<T>(values: T[]): T[] {
  const ref = useRef<T[]>(values);
  if (!(ref.current.length === values.length && ref.current.every((v, i) => v === values[i]))) ref.current = values;
  return ref.current;
}
/** BTn @280608 —— 组调用按 JSON 尺寸倒序装入预算 */
function BTn(calls: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const kept: Array<Record<string, unknown>> = [];
  let budget = 0;
  for (let i = calls.length - 1; i >= 0; i--) {
    const call = calls[i]!;
    const { output, ...rest } = call;
    for (const candidate of "output" in call ? [call, rest] : [call]) {
      const size = JSON.stringify(candidate).length;
      if (budget + size <= PTn) {
        kept.unshift(candidate);
        budget += size;
        break;
      }
    }
  }
  return kept;
}

/* ------------------------------------------------------------------ */
/* yAt @280630 —— engine prompt 来源标签                                */
/* ------------------------------------------------------------------ */

/** Ise @270236 —— plugin 来源的提示文案 */
function Ise(origin: unknown): string | undefined {
  const o = origin as { kind?: string; name?: string } | undefined;
  return o?.kind === "plugin" ? `Prompt from ${aW([o.name as string])}` : undefined;
}

function yAt({ origin }: { origin: unknown }): ReactNode {
  const label = Ise(origin);
  return label === undefined ? null : <div className={$i.promptLabel}>{label}</div>;
}

/* ------------------------------------------------------------------ */
/* CAt @280680 —— IDE diagnostics 面板                                  */
/* ------------------------------------------------------------------ */

/** OW @280675 —— diagnostics 模块（1z-gnA） */
const OW: {
  diagnosticContainer: string;
  diagnosticTitle: string;
  diagnosticSubtitle: string;
  // 原模块无 diagnosticHeader 键（JSX 读取 → 运行时 undefined，className 缺省）
  diagnosticHeader?: string;
} = {
  diagnosticContainer: "diagnosticContainer_1z-gnA",
  diagnosticTitle: "diagnosticTitle_1z-gnA",
  diagnosticSubtitle: "diagnosticSubtitle_1z-gnA",
};

interface DiagnosticEntry {
  filePath: string;
  line: number;
  column: number;
  message: string;
  code?: string;
  severity: string;
}

function CAt({ diagnostics, context }: { diagnostics: DiagnosticEntry[]; context: HostContext }): ReactNode {
  // 打开为虚拟文档（VSCode Problems 汇总）
  function openDiagnostics(): void {
    const text = HTn(diagnostics);
    (context.fileOpener as unknown as { openContent: (text: string, title: string, preview: boolean) => void }).openContent(
      text,
      "Diagnostics: VSCode Problems",
      false,
    );
  }
  return (
    <div className={OW.diagnosticContainer}>
      <div className={OW.diagnosticHeader}>
        <span className={OW.diagnosticTitle}>Diagnostics</span>
        <span className={OW.diagnosticSubtitle}>VSCode Problems</span>
      </div>
      <Er onClick={openDiagnostics}>
        {`Found ${diagnostics.length} new problem${diagnostics.length !== 1 ? "s" : ""}`}
      </Er>
    </div>
  );
}

/** HTn @280710 —— diagnostics → 纯文本（按文件分组） */
function HTn(entries: DiagnosticEntry[]): string {
  const byFile = new Map<string, DiagnosticEntry[]>();
  for (const entry of entries) {
    const list = byFile.get(entry.filePath) ?? [];
    list.push(entry);
    byFile.set(entry.filePath, list);
  }
  const lines: string[] = [];
  for (const [filePath, list] of byFile.entries()) {
    lines.push(`${filePath}:`);
    for (const entry of list) {
      const marker = WTn[entry.severity.toLowerCase()] ?? "•";
      const code = entry.code ? ` [${entry.code}]` : "";
      lines.push(`  ${marker} [Line ${entry.line}:${entry.column}] ${entry.message}${code} (${entry.severity})`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

/** WTn @280731 —— severity → 符号 */
const WTn: Record<string, string> = { error: "✖", warning: "⚠", info: "ℹ", hint: "•" };

/* ------------------------------------------------------------------ */
/* oDt @281900 —— tool_use 行操作（后台运行行 / 子代理状态行）           */
/* ------------------------------------------------------------------ */

/** Mae @281778 —— 后台行模块（Ahxk3Q） */
const Mae = { cardLine: "cardLine_Ahxk3Q", focusRow: "focusRow_Ahxk3Q" } as const;
/** uRn @281779 —— 操作文案 */
const uRn = "Run in background";
/** hRn @281780 —— 移后台失败原因文案 */
function hRn(outcome: string): string {
  switch (outcome) {
    case "not_found":
      return "Could not move this to the background. It may have just finished or already be running in the background.";
    case "disabled":
      return "Moving to the background is turned off for this session.";
    case "failed":
      return "Could not move this to the background. Try again.";
  }
  return "";
}
/** zV @178371 —— 取首行 */
function zV(text: string): string {
  const idx = text.indexOf("\n");
  return idx === -1 ? text : text.slice(0, idx);
}
/** JAt @281790 —— 活动文案截断（首行 120 字素） */
function JAt(text: string): string {
  const chars = Array.from(zV(text.trim()));
  return chars.length > 120 ? `${chars.slice(0, 119).join("")}…` : chars.join("");
}
/** m8 @189068 / g8 @189075 —— 任务状态文案/状态点映射 */
const m8: Record<string, string> = {
  working: "Working",
  waiting: "Waiting for your permission",
  finished: "Finished",
  failed: "Failed",
  stopped: "Stopped",
};
function g8(status: string): string {
  switch (status) {
    case "working":
      return "running";
    case "waiting":
      return "waiting";
    case "finished":
      return "idle";
    case "failed":
    case "stopped":
      return "failed";
  }
  return "idle";
}
/** 子代理状态（agentMapAgents 值的宽松形状） */
interface AgentState {
  taskId: string;
  toolUseId?: string;
  parentToolUseId?: string;
  status: string;
  error?: string;
  isBackgrounded?: boolean;
  description?: string;
  [k: string]: unknown;
}
interface AgentLineState {
  status: string;
  waiting: boolean;
  activity?: string;
  error?: string;
  nested: { waiting: boolean; working: boolean; failed: boolean; stopped: boolean };
}
/** pRn @281794 —— 子代理状态行文案 */
function pRn(state: AgentLineState): string {
  const activity = JAt(state.activity ?? "");
  const errorText = JAt(state.error ?? "");
  const statusText = state.waiting
    ? state.nested.waiting
      ? "Waiting for your permission, and so is an agent it started: see the request below"
      : "Waiting for your permission: see the request below"
    : state.status === "working"
      ? activity
        ? `Working in the background: ${activity}`
        : "Working in the background"
      : state.status === "failed" && errorText
        ? `Failed: ${errorText}`
        : m8[state.status] ?? "";
  const nestedWaiting = state.waiting
    ? ""
    : state.nested.waiting
      ? " · an agent it started is waiting for your permission: see the request below"
      : state.nested.working && state.status !== "working"
        ? " · an agent it started is still working"
        : "";
  const nestedFailed = state.nested.failed ? " · an agent it started failed" : "";
  const nestedStopped = state.nested.stopped && state.status !== "stopped" ? " · an agent it started was stopped" : "";
  return `${statusText}${nestedWaiting}${nestedFailed}${nestedStopped} · type /tasks to see its transcript`;
}
/** fRn @281822 —— 状态点状态归并 */
function fRn(state: AgentLineState): string {
  if (state.waiting || state.nested.waiting) return "waiting";
  if (state.status !== "working" && state.status !== "finished") return g8(state.status);
  if (state.nested.failed || state.nested.stopped) return "failed";
  return state.status === "working" || state.nested.working ? "running" : "idle";
}
/** f8 @189060 —— 权限请求中的 agentId 集合 */
function f8(requests: Array<{ agentId?: string }>): Set<string> {
  const waiting = new Set<string>();
  for (const request of requests) if (request.agentId !== undefined) waiting.add(request.agentId);
  return waiting;
}
/** I0 @1890xx —— 任务的工具链（占位：仅自身 toolUseId） */
const I0 = ((task: AgentState) => (task.toolUseId !== undefined ? [task.toolUseId] : [])) as unknown as (
  task: AgentState,
) => string[];
/** CVe @189308 —— 任务叶端 toolUseId */
function CVe(task: AgentState): string | undefined {
  return I0(task).at(-1);
}
/** wVe @189303 —— 由 parentToolUseId 找父任务 */
function wVe(agents: Map<unknown, AgentState>, task: AgentState): AgentState | undefined {
  if (!task.parentToolUseId) return;
  for (const candidate of agents.values()) if (I0(candidate).includes(task.parentToolUseId)) return candidate;
  return;
}
/** By/E0/zy/zWe/HWe @186340-186821 —— 工具名常量 */
const By = "SendMessage";
const E0 = "Agent";
const zy = "Task";
const zWe = "Skill";
const HWe = "skill__";
/** h8 @188498 —— 是否代理/任务类工具 */
function h8(name: string): boolean {
  return name === E0 || name === zy || name === zWe || name.startsWith(HWe);
}
/** jpe @189311 —— 是否后台代理类工具 */
function jpe(name: string): boolean {
  return h8(name) || name === By;
}
/** SVe @189328 —— 按 toolUseId 找后台化的代理 */
function SVe(agents: Map<unknown, AgentState>, toolUseId: string): AgentState | undefined {
  for (const agent of agents.values()) if (agent.isBackgrounded === true && CVe(agent) === toolUseId) return agent;
  return;
}
/** kVe @189333 —— 目标代理是否处于过滤集合的祖先链 */
function kVe(agents: Map<unknown, AgentState>, target: AgentState, filter: (agent: AgentState) => boolean): boolean {
  for (const agent of agents.values()) {
    if (!filter(agent)) continue;
    const seen = new Set<string>();
    let cursor: AgentState | undefined = agent;
    while (cursor !== undefined && !seen.has(cursor.taskId)) {
      if (cursor.taskId === target.taskId) return true;
      seen.add(cursor.taskId);
      cursor = wVe(agents, cursor);
    }
  }
  return false;
}
/** OVe/FVe @189699 —— 可后台化的顶层工具名 */
const OVe = "Bash";
const FVe = "PowerShell";
/** BVe @189704 —— 工具是否可移后台 */
function BVe(name: string): boolean {
  return new Set([OVe, FVe, E0, zy]).has(name);
}
/** Qpe @189732 —— 前台运行中的 toolUseId 与候选求交 */
function Qpe(foreground: Set<string> | Map<unknown, string>, candidates: string[]): string[] {
  if (foreground.size === 0) return [];
  const ids = new Set(Array.from(foreground.values()) as string[]);
  return candidates.filter((candidateId) => ids.has(candidateId));
}
/** nDt @281831 —— 块集合中可移后台的未完成 tool_use id */
function nDt(blocks: EngineContentBlock[]): string[] {
  const ids: string[] = [];
  for (const block of blocks) {
    const input = block.content;
    if (input.type === "tool_use" && BVe(input.name ?? "") && block.toolResult?.value === undefined) ids.push(input.id ?? "");
  }
  return ids;
}
/** tDt @281840 —— 卸载/移动后把焦点还给消息区 */
function tDt(previous: HTMLElement | null, fallback: React.RefObject<HTMLElement | null> | undefined): void {
  if (previous === null || !previous.contains(document.activeElement) || !document.hasFocus()) return;
  (
    (fallback?.current ?? previous.closest('[role="region"][tabindex]') ?? undefined) as HTMLElement | undefined
  )?.focus({ preventScroll: true });
}
/** eDt @281828 —— id 序列相等 */
function eDt(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
/** iDt @281847 —— Run in background 行（点击 → session.runInBackground） */
function iDt({
  session,
  toolUseIds,
  className,
  testId,
  focusFallback,
}: {
  session: EngineStore;
  toolUseIds: string[];
  className: string;
  testId: string;
  focusFallback?: React.RefObject<HTMLElement | null>;
}): ReactNode {
  useSignals();
  const currentRef = useRef<HTMLDivElement | null>(null);
  const lastRef = useRef<HTMLDivElement | null>(null);
  const setRef = (el: HTMLDivElement | null) => {
    currentRef.current = el;
    if (el !== null) lastRef.current = el;
  };
  const idsRef = useRef(toolUseIds);
  idsRef.current = toolUseIds;
  const [busy, setBusy] = useState(false);
  const [outcomeState, setOutcome] = useState<{ ids: string[]; outcome: string } | undefined>(undefined);
  const matchedOutcome = outcomeState !== undefined && eDt(outcomeState.ids, toolUseIds) ? outcomeState.outcome : undefined;
  const failure = matchedOutcome === "moved" ? undefined : matchedOutcome;
  useEffect(() => {
    const last = lastRef;
    return () => tDt(last.current, focusFallback);
  }, [focusFallback]);
  const move = () => {
    if (busy) return;
    const ids = toolUseIds;
    setBusy(true);
    setOutcome(undefined);
    session.runInBackground(ids).then(
      (outcome) => {
        if (outcome !== "failed" && eDt(ids, idsRef.current)) tDt(currentRef.current, focusFallback);
        setBusy(false);
        setOutcome({ ids, outcome });
      },
      () => {
        setBusy(false);
        setOutcome({ ids, outcome: "failed" });
      },
    );
  };
  if (matchedOutcome === "moved" || (failure === undefined && session.backgroundTasksRefused.value)) return null;
  return (
    <div ref={setRef} className={className} data-testid={testId}>
      <div role="status">{failure !== undefined && <Er>{hRn(failure)}</Er>}</div>
      {(failure === undefined || failure === "failed") && <Er onClick={move}>{uRn}</Er>}
    </div>
  );
}
/** gRn @281936 —— 状态点 + 文案行 */
function gRn({ state }: { state: AgentLineState }): ReactNode {
  return (
    <div className={Mae.cardLine ?? ""} data-testid="background-agent-line">
      <Er>
        {<FF state={fRn(state)} />} {` ${pRn(state)}`}
      </Er>
    </div>
  );
}
/** mRn @281911 —— 后台子代理状态行（无移后台候选时） */
function mRn(session: EngineStore, block: EngineContentBlock): ReactNode {
  const input = block.content;
  if (input.type !== "tool_use" || !jpe(input.name ?? "")) return null;
  const agents = session.agentMapAgents.value;
  const agent = SVe(agents, input.id ?? "");
  if (agent === undefined) return null;
  const waiting = f8(session.permissionRequests.value);
  const hasNested = (filter: (agent: AgentState) => boolean) => kVe(agents, agent, (a) => a !== agent && filter(a));
  const task = agent.status === "working" ? session.subagentTasks.value.get(agent.taskId) : undefined;
  const activity = task?.summary ?? task?.recentTools?.at(-1);
  return (
    <GRN
      state={{
        status: agent.status,
        waiting: agent.status === "working" && waiting.has(agent.taskId),
        activity: activity === agent.description ? undefined : activity,
        error: agent.error,
        nested: {
          waiting: hasNested((a) => waiting.has(a.taskId)),
          working: hasNested((a) => a.status === "working"),
          failed: hasNested((a) => a.status === "failed"),
          stopped: hasNested((a) => a.status === "stopped"),
        },
      }}
    />
  );
}
/** ff @278653 —— 状态点（K5 模块 BIoFGQ） */
const K5 = {
  statusDot: "statusDot_BIoFGQ",
  statusDotRunning: "statusDotRunning_BIoFGQ",
  statusDotWaiting: "statusDotWaiting_BIoFGQ",
  statusDotIdle: "statusDotIdle_BIoFGQ",
  statusDotUnread: "statusDotUnread_BIoFGQ",
  statusDotFailed: "statusDotFailed_BIoFGQ",
  statusDotElsewhere: "statusDotElsewhere_BIoFGQ",
} as const;
const GLn: Record<string, string> = {
  running: K5.statusDotRunning,
  waiting: K5.statusDotWaiting,
  idle: K5.statusDotIdle,
  unread: K5.statusDotUnread,
  failed: K5.statusDotFailed,
};
function ff({ state, ring = false, title, className }: { state: string; ring?: boolean; title?: string; className?: string }): ReactNode {
  return (
    <span
      className={`${K5.statusDot} ${GLn[state] ?? ""}${ring ? ` ${K5.statusDotElsewhere}` : ""}${className ? ` ${className}` : ""}`}
      data-status-dot={state}
      title={title}
    />
  );
}

function oDt({ session, content, canMove }: { session: SessionStore; content: EngineContentBlock; canMove: boolean }): ReactNode {
  useSignals();
  // canMove（vscode 宿主且非子代理行）且工具在前台运行 → 移后台行；否则展示后台代理状态行
  const ids = canMove ? Qpe(asEngine(session).foregroundCalls.value, nDt([content])) : [];
  if (ids.length === 0) return mRn(asEngine(session), content);
  return <IDT session={asEngine(session)} toolUseIds={ids} className={Mae.cardLine ?? ""} testId="run-in-background-line" />;
}

/* ------------------------------------------------------------------ */
/* aFt @302706 —— assistant 书签按钮                                    */
/* ------------------------------------------------------------------ */

/** hU @302701 —— 书签按钮模块（tS4bCQ） */
const hU = {
  bookmarkButton: "bookmarkButton_tS4bCQ",
  bookmarked: "bookmarked_tS4bCQ",
  icon: "icon_tS4bCQ",
} as const;

function aFt({ session, message, className }: { session: SessionStore; message: ChatMessage; className?: string }): ReactNode {
  return null;
}

/* ------------------------------------------------------------------ */
/* HRe @302889 —— 文件引用胶囊                                          */
/* ------------------------------------------------------------------ */

/** r8 @187379 —— 相对 cwd 的路径规整（含 win32 大小写不敏感前缀） */
const xpe = /^[A-Za-z]:[\\/]/;
const wpe = /^[\\/]{2}/;
function r8(path: string, cwd: string | undefined): string {
  if (!cwd) return path;
  const isAbsolute = xpe.test(path) || wpe.test(path);
  let i = cwd.length;
  while (i > 0 && ype(cwd[i - 1]!, isAbsolute)) i--;
  const prefix = cwd.slice(0, i);
  if (prefix === "" && isAbsolute) return path;
  const head = path.slice(0, prefix.length);
  const same = isAbsolute ? CUe(head) === CUe(prefix) : head === prefix;
  if (!same || !ype(path[prefix.length]!, isAbsolute)) return path;
  let start = prefix.length;
  while (ype(path[start]!, isAbsolute)) start++;
  return start === path.length ? path : path.slice(start);
}
function ype(ch: string | undefined, isWin: boolean): boolean {
  return ch === "/" || (isWin && ch === "\\");
}
function CUe(path: string): string {
  return path.replace(/\//g, "\\").toLowerCase();
}
/** Epe @187832 —— 行号后缀 title */
function Epe(path: string, startLine: number | undefined, endLine: number | undefined): string {
  return startLine === undefined || endLine === undefined ? path : `${path}#${startLine}-${endLine}`;
}
/** Soe @255438 —— 附件胶囊（b5 模块 lcdCYQ；image/document/selection 图标） */
const b5 = {
  pill: "pill_lcdCYQ",
  icon: "icon_lcdCYQ",
  thumbIcon: "thumbIcon_lcdCYQ",
  label: "label_lcdCYQ",
  meta: "meta_lcdCYQ",
  removeButton: "removeButton_lcdCYQ",
  removeIcon: "removeIcon_lcdCYQ",
} as const;
function Soe({
  kind,
  label,
  meta,
  thumbnailUrl,
  title,
  onClick,
  onRemove,
}: {
  kind: "image" | "document" | "selection";
  label: string;
  meta?: string;
  thumbnailUrl?: string;
  title?: string;
  onClick?: () => void;
  onRemove?: () => void;
}): ReactNode {
  const Icon = { image: m7e, document: h7e, selection: d7e }[kind];
  return (
    <div
      className={b5.pill}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {thumbnailUrl ? <img src={thumbnailUrl} alt="" className={b5.thumbIcon} /> : <Icon className={b5.icon} />}
      <span className={b5.label} title={title ?? label}>
        {label}
      </span>
      {meta && <span className={b5.meta}>{meta}</span>}
      {onRemove && (
        <button
          type="button"
          className={b5.removeButton}
          title="Remove attachment"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <CloseIconSmall className={b5.removeIcon} />
        </button>
      )}
    </div>
  );
}
/** 胶囊移除按钮小叉（原体 @255470 之后 children 为 CloseIcon 形态） */
function CloseIconSmall({ className }: { className?: string }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  );
}

function HRe({
  label,
  filePath,
  startLine,
  endLine,
  cwd,
  onClick,
}: {
  label: string;
  filePath: string;
  startLine?: number;
  endLine?: number;
  cwd?: string;
  onClick: (path: string, loc: unknown) => void;
}): ReactNode {
  const open = () => {
    onClick(filePath, { startLine, endLine });
  };
  return <Soe kind="selection" label={label} title={Epe(r8(filePath, cwd), startLine, endLine)} onClick={open} />;
}

/* ------------------------------------------------------------------ */
/* 通知/peer 卡基建（id=WQZQUQ 模块；vA/bTt/gTt 依赖）                   */
/* ------------------------------------------------------------------ */

/** fTt @274906 —— 通知缺发送者文案 */
const fTt = "Sender not recorded";
/** 通知正文/列的形状 */
interface NoticeSection {
  label?: string;
  text: string;
  lines?: NoticeSection[];
}
interface NoticeItem {
  tag?: string;
  label?: string;
  attrs?: string;
  sections: NoticeSection[];
  columns?: boolean;
}
/** vA 接收的通知形状 */
type NoticeLike = NoticeItem;
/** peer/通知消息体的宽松形状 */
interface NoticeBody {
  kind?: string;
  fromName?: string;
  body: string;
  lead?: string;
  trailer?: string;
  meta?: string;
  attrs?: string;
  parts?: NoticeSection[];
}

/** BKt @191736 —— ANSI 转义序列清洗 */
const BKt = new RegExp(
  "(?:\\u001B\\[|\\u009B)[0-9:;<=>?]*[ -/]*[@-~]|\\u001B\\][^\\u0007\\u001B]*(?:\\u0007|\\u001B\\\\)|\\u001B[()*+][0-~]|\\u001B[@-Z\\\\^_0-9=>c]",
  "g",
);
function jy(text: string): string {
  return text.replace(BKt, "");
}
/** cv @187098 —— 不可见/控制字符集（hTt 用） */
const cv = "\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Cn}\\u2028\\u2029\\p{Default_Ignorable_Code_Point}\\u2800";
/** dTt/uTt/hTt/pTt @274877-274880 —— OSC 残段/代理对/ZWJ 段清洗 */
const dTt = /\u001B\][^\u0007\u009C\u001B]*(?:\u009C|$)/g;
const uTt = /\p{Cs}/gu;
const hTt = new RegExp(`(?:(?![\u200d\uFE0E\uFE0F])[${cv}])+`, "gu");
const pTt = /(?<!\S)[\u200d\uFE0E\uFE0F]+/gu;
/** wW @274881 —— 通知预览清洗（代理对→U+200B 后剥离） */
function wW(text: string): string {
  return jy(text.replace(uTt, "\u200B").replace(dTt, ""))
    .replace(hTt, " ")
    .replace(pTt, "");
}
/** aLe @274886 —— 同上（不留空隙；备用还原） */
function aLe(text: string): string {
  return jy(text.replace(uTt, "").replace(dTt, ""))
    .replace(hTt, "")
    .replace(pTt, "");
}
void aLe;
/** La @178328 —— 按 UTF-16 码点边界截断 */
function La(text: string, max: number): string {
  if (max <= 0) return "";
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const tail = head.charCodeAt(max - 1);
  // 原体 @178334：截断结果经 RWt（utf16le 往返规整孤代理）——Gy/fpe/OTt 共用同一 La
  return RWt(tail >= 55296 && tail <= 56319 ? head.slice(0, -1) : head);
}
/** fpe @187013 —— 通知预览：逐行截断取首个非空（512 上限，2048/行） */
function fpe(body: string, clean: (s: string) => string): string {
  const nUe = 512;
  const upe = 4 * nUe;
  let start = 0;
  while (start <= body.length) {
    const nl = body.indexOf("\n", start);
    const lineEnd = nl === -1 ? body.length : nl;
    const shortLine = lineEnd - start <= upe;
    const chunk = La(body.slice(start, Math.min(lineEnd, start + upe)), upe);
    const cleaned = clean(chunk).replace(/\s+/g, " ").trim();
    if (cleaned !== "" || !shortLine) {
      const clipped = La(cleaned, nUe);
      return !shortLine || clipped.length < cleaned.length ? `${clipped}…` : clipped;
    }
    if (nl === -1) break;
    start = nl + 1;
  }
  return "";
}
/** X$t/Q$t/J$t/ejt @186993-186996 —— 转 slug 字符集 */
const X$t = /[^\p{L}\p{N}._-]+/gu;
const Q$t = /^[._-]+|[._-]+$/gu;
const J$t = /[\p{L}\p{N}]/u;
const ejt = 20;
/** hpe @186997 / ppe @187002 / tUe @187005 —— 发送者 slug */
function hpe(name: string): string {
  const cleaned = ppe(name).trim();
  const chars = [...cleaned];
  return chars.length > 64 ? `${chars.slice(0, 64).join("")}…` : cleaned;
}
function ppe(name: string): string {
  return name.replace(/[\p{Cf}\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/gu, "");
}
function tUe(name: string, max = ejt): string {
  const slug = hpe(name).replace(X$t, "-").replace(Q$t, "");
  if (!J$t.test(slug)) return "";
  const clipped = La(slug, max);
  return clipped === slug ? slug : `${clipped}…`;
}
/** lLe @274907 —— peer 消息 → 通知对象 */
function lLe(message: NoticeBody): NoticeItem {
  const single = (text: string) => ({ label: undefined, text });
  const preview = fpe(message.body, wW);
  return {
    tag: message.kind,
    label: preview === "" ? fTt : `${fTt}: ${preview}`,
    attrs: message.attrs === "" ? undefined : message.attrs,
    sections:
      message.parts ?? [
        ...(message.lead === "" ? [] : [single((message.lead ?? "").trim())]),
        single(message.body),
        ...(message.trailer === "" ? [] : [single((message.trailer ?? "").trim())]),
      ],
    ...(message.parts !== undefined && { columns: true }),
  };
}
/** mTt @274922 —— task-notification 通知对象（DUe 深层解析占位 → 纯文本分支） */
function mTt(summary: string, originalText: string): NoticeItem {
  const parsed = DUe(originalText);
  return {
    ...lLe({
      kind: "cross-session",
      fromName: undefined,
      body: summary,
      // tail: "none"（原文取值，lLe 不消费该字段）
    } as NoticeBody),
    sections: parsed ?? [{ label: undefined, text: originalText }],
    ...(parsed !== null && { columns: true }),
  };
}
/** vTt @275020 —— 空白正文显示 (none) */
function vTt(text: string): ReactNode {
  return text.trim() === "" ? "(none)" : Yg(text);
}
/** _Tt @275023 —— 通知列（dl/dt/dd 递归） */
function _Tt({ sections }: { sections: NoticeSection[] }): ReactNode {
  return (
    <dl className={id.columns}>
      {sections.flatMap((section, i) => [
        <dt className={id.columnName} key={`${i}-name`}>
          {section.label === undefined ? "" : `${section.label}:`}
        </dt>,
        <dd className={id.columnValue} key={`${i}-value`}>
          {section.lines !== undefined && section.lines.length > 0 ? <_Tt sections={section.lines} /> : vTt(section.text)}
        </dd>,
      ])}
    </dl>
  );
}

/* ------------------------------------------------------------------ */
/* gTt @274939 —— 通知横幅组                                            */
/* ------------------------------------------------------------------ */

function gTt({ notices, hidden, onToggle }: { notices: unknown[]; hidden: boolean; onToggle: (v: boolean) => void }): ReactNode {
  if (hidden) return null;
  return <>{notices.map((notice, i) => <VA notice={notice as NoticeLike} onToggle={onToggle} key={i} />)}</>;
}

/* ------------------------------------------------------------------ */
/* vA @274943 —— 通知行（details 可展开）                               */
/* ------------------------------------------------------------------ */

function vA({ notice, onToggle }: { notice: NoticeLike; onToggle: (v: boolean) => void }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <details
      className={id.row}
      open={open}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        onToggle(e.currentTarget.open);
      }}
    >
      <summary className={id.summary}>
        <span className={id.noticeLabel}>{Yg(notice.label ?? "")}</span>
        <LY className={`${id.toggle} ${open ? id.toggleOpen : ""}`} />
      </summary>
      {notice.attrs !== undefined && notice.columns !== true && <div className={id.sender}>{Yg(notice.attrs)}</div>}
      {notice.columns === true ? (
        <_Tt
          sections={[
            ...(notice.attrs === undefined ? [] : [{ label: undefined, text: notice.attrs }]),
            ...notice.sections,
          ]}
        />
      ) : (
        notice.sections.map((section, i) => (
          <div className={id.body} key={i}>
            {section.label !== undefined && <span className={id.sectionLabel}>{`${section.label}: `}</span>}
            {vTt(section.text)}
          </div>
        ))
      )}
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* bTt @274989 —— peer 消息卡                                           */
/* ------------------------------------------------------------------ */

function bTt({ message, originName, senderLabel, onToggle }: { message: NoticeBody; originName?: string; senderLabel?: string; onToggle: (v: boolean) => void }): ReactNode {
  const [open, setOpen] = useState(false);
  const kind = message.kind === "agent" ? "agent" : "peer";
  const sender = originName ?? message.fromName ?? "";
  const slug = tUe(sender) || kind;
  const realName = ppe(sender).trim();
  const hasRealName = realName !== "" && realName !== slug;
  const preview = fpe(message.body, wW);
  const title = `Message from ${senderLabel ?? (message.kind === "channel" ? `channel @${slug}` : `@${slug}`)}${preview === "" ? "" : ":"}`;
  return (
    <details
      className={id.row}
      open={open}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        onToggle(e.currentTarget.open);
      }}
    >
      <summary className={id.summary}>
        <span className={id.label}>{title}</span>
        {preview !== "" && <span className={id.preview}>{preview}</span>}
        <LY className={`${id.toggle} ${open ? id.toggleOpen : ""}`} />
      </summary>
      {hasRealName && <div className={id.sender}>{`From ${realName}`}</div>}
      {message.meta !== undefined && <div className={id.sender}>{Yg(message.meta)}</div>}
      <div className={id.body}>{Yg(message.body)}</div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* ly @266734 —— 右向小箭头（通知/peer 折叠开关）                        */
/* ------------------------------------------------------------------ */

function ly({ className }: { className?: string }): ReactNode {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M7.12771 5.16489C7.28926 4.98544 7.55225 4.95072 7.75273 5.0682L7.83477 5.12778L12.835 9.62788C12.9402 9.72264 12.9999 9.85833 13 9.99995C13 10.1063 12.9667 10.2093 12.9053 10.2939L12.835 10.372L7.83477 14.8721C7.62952 15.0567 7.31242 15.0402 7.12771 14.835C6.94336 14.6298 6.95983 14.3126 7.16482 14.128L11.7519 9.99995L7.16482 5.87193L7.09744 5.79674C6.95939 5.60969 6.96617 5.34444 7.12771 5.16489Z"
        fill="currentColor"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* cTt @274844 —— compact 边界行                                        */
/* ------------------------------------------------------------------ */

/** bA @274838 —— compact 模块（DGhSIw） */
const bA = {
  compact: "compact_DGhSIw",
  compactSummary: "compactSummary_DGhSIw",
  chevron: "chevron_DGhSIw",
  compactContent: "compactContent_DGhSIw",
} as const;

interface CompactMessage extends ChatMessage {
  compactMetadata?: { preTokens?: number; trigger?: string };
  compactSummary: { value: unknown };
}

function cTt({ message, context }: { message: ChatMessage; context: HostContext }): ReactNode {
  useSignals();
  const [open, setOpen] = useState(false);
  const msg = message as CompactMessage;
  const meta = msg.compactMetadata;
  const summary = msg.compactSummary.value;
  const freedK = meta ? Math.round((meta.preTokens ?? 0) / 1000) : 0;
  const trigger = meta?.trigger === "manual" ? "manual" : "auto";
  return (
    <details className={bA.compact} open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className={bA.compactSummary}>
        <span>{`Compacted chat · ${trigger} · ${freedK}k tokens freed`}</span>
        {open ? <J1 className={bA.chevron} /> : <Tb className={bA.chevron} />}
      </summary>
      <div className={bA.compactContent}>
        {summary ? <IC content={summary as unknown as string} context={context} /> : "Conversation was compacted to free up context."}
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* j1 @254824 / Tb @254772 —— heroicon 上下箭头（compact 展开/收起）     */
/* ------------------------------------------------------------------ */

function j1({ className, title }: { className?: string; title?: string }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon" className={className}>
      {title ? <title>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M9.47 6.47a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 1 1-1.06 1.06L10 8.06l-3.72 3.72a.75.75 0 0 1-1.06-1.06l4.25-4.25Z"
        clipRule="evenodd"
      />
    </svg>
  );
}
function Tb({ className, title }: { className?: string; title?: string }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon" className={className}>
      {title ? <title>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* uTe @286507 —— 用户行操作（fork/rewind 弹出菜单）                     */
/* ------------------------------------------------------------------ */

/** mf @286268 —— 行内操作模块（v2CdxQ） */
const mf: {
  container: string;
  actionButton: string;
  subtleVisible: string;
  visible: string;
  popup: string;
  popupVisible: string;
  popupAbove: string;
  popupOption: string;
  optionText: string;
  // 原模块无 messageHovered 键（JSX 读取 → 运行时 undefined，className 缺省）
  messageHovered?: string;
} = {
  container: "container_v2CdxQ",
  actionButton: "actionButton_v2CdxQ",
  subtleVisible: "subtleVisible_v2CdxQ",
  visible: "visible_v2CdxQ",
  popup: "popup_v2CdxQ",
  popupVisible: "popupVisible_v2CdxQ",
  popupAbove: "popupAbove_v2CdxQ",
  popupOption: "popupOption_v2CdxQ",
  optionText: "optionText_v2CdxQ",
} as const;
/** GHe @186011 —— LA 的 skipped 原因文案 */
const GHe =
  "the tracked path is (or became) a link or other non-regular file, its directory changed since the checkpoint, or its backup could not be safely read";
/** LA @286251 —— rewind 结果文案 */
function LA(skipped: number | undefined): string {
  if (!skipped) return "Code rewind successful";
  return `Code rewind completed, but ${skipped} ${skipped === 1 ? "file was" : "files were"} skipped: ${GHe}`;
}
/** jae @286256 —— 从指定消息向前找 fork 锚点（最后一条非子代理 user/assistant 的 uuid） */
function jae(messages: ChatMessage[], from: number): string | undefined {
  for (let i = from - 1; i >= 0; i--) {
    const message = messages[i];
    if (
      message?.uuid &&
      ((message.type === "assistant" && !message.isSynthetic) || message.type === "user") &&
      !Dm(message)
    ) {
      return message.uuid;
    }
  }
  return;
}
/** mm @266243 —— 事件标记（fEt WeakSet；内部用于外点关闭路径） */
const mmSet = new WeakSet<object>();
const mm = ((event: unknown) => {
  mmSet.add(event as object);
}) as unknown as (event: unknown) => void;
/** rewindCode 返回（与 RewindDialog 的形状一致） */
interface RewindCodeResult {
  canRewind: boolean;
  skippedLinks?: number;
  filesChanged?: string[];
  deletions?: number;
  insertions?: number;
  [k: string]: unknown;
}
/** dTe @286299 —— dryRun 探测 */
async function dTe(
  session: EngineStore,
  userMessageId: string,
): Promise<{ ok: true; result: RewindCodeResult } | { ok: false; error: string }> {
  try {
    return { ok: true, result: await session.rewindCode(userMessageId, { dryRun: true }) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
/** xAn @286306 —— 恢复选项可用性（both/conversation/code） */
function xAn(check: { ok: true; result: RewindCodeResult } | { ok: false; error: string } | null): Record<"both" | "conversation" | "code", boolean> {
  const both = check !== null && check.ok && check.result.canRewind === true && (check.result.filesChanged?.length ?? 0) > 0;
  return { both, conversation: true, code: both };
}
/** wAn @286314 —— 恢复选项文案 */
const wAn = [
  { value: "both", label: "Restore code and conversation", description: "The conversation will be forked." },
  { value: "conversation", label: "Restore conversation", description: "The conversation will be forked. The code will be unchanged." },
  { value: "code", label: "Restore code", description: "The conversation will be unchanged." },
] as const;
/** ZHe @186013 —— 警示文案 */
const ZHe =
  "Restored files go back whole, losing later changes by anyone. Bash changes to other files are not undone.";

/** qae @286331 —— rewind 确认弹窗（三选 + diff 摘要） */
function qae({
  session,
  userMessageId,
  willForkAfter,
  onClose,
  onConfirm,
  onConfirmChoice,
  check,
}: {
  session: EngineStore;
  userMessageId: string;
  willForkAfter: boolean;
  onClose: () => void;
  onConfirm?: () => void;
  onConfirmChoice?: (choice: string) => void;
  check?: { ok: true; result: RewindCodeResult } | { ok: false; error: string };
}): ReactNode {
  const [probe, setProbe] = useState<{ ok: true; result: RewindCodeResult } | { ok: false; error: string } | null>(null);
  const [choice, setChoice] = useState("both");
  const cwd = session.cwd.value;
  const hasOnConfirmChoice = onConfirmChoice !== undefined;
  useEffect(() => {
    if (check) return;
    setProbe(null);
    let cancelled = false;
    dTe(session, userMessageId).then((result) => {
      if (!cancelled) setProbe(result);
    });
    return () => {
      cancelled = true;
    };
  }, [session, userMessageId, check]);
  const effective = check ?? probe;
  const loading = effective === null;
  const result = effective?.ok ? effective.result : null;
  const error = effective && !effective.ok ? effective.error : null;
  const hasFileChanges = result?.filesChanged !== undefined && result.filesChanged.length > 0;
  const availability = xAn(effective);
  const selected = availability[choice as "both" | "conversation" | "code"] ? choice : "conversation";
  const confirmEnabled = hasOnConfirmChoice || (result?.canRewind === true && !loading && (hasFileChanges || willForkAfter));
  const options = wAn.filter((option) => availability[option.value]);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;
  const onConfirmChoiceRef = useRef(onConfirmChoice);
  onConfirmChoiceRef.current = onConfirmChoice;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const buttons = useMemo(
    () => [
      {
        label: hasOnConfirmChoice ? "Restore" : willForkAfter ? "Continue" : "Rewind",
        shortcut: "1",
        onClick: () => {
          if (hasOnConfirmChoice) onConfirmChoiceRef.current?.(selectedRef.current);
          else onConfirmRef.current?.();
        },
        disabled: !confirmEnabled,
        primary: true,
      },
      { label: "Never mind", shortcut: "2", onClick: () => onCloseRef.current() },
    ],
    [hasOnConfirmChoice, willForkAfter, confirmEnabled],
  );
  return (
    <TRD
      title={hasOnConfirmChoice ? "Rewind" : willForkAfter ? "Fork and rewind" : "Rewind code"}
      onClose={onClose}
      buttons={buttons as never}
      showCloseButton={false}
      closeOnClickOutside={false}
    >
      {!hasOnConfirmChoice && willForkAfter && (
        <p className={zu.forkNote}>A new forked conversation will be created after rewinding.</p>
      )}
      {hasOnConfirmChoice && (
        <div className={zu.choiceGroup} role="group" aria-label="What to restore">
          {options.map((option) => (
            <button
              type="button"
              key={option.value}
              className={`${zu.choiceOption} ${selected === option.value ? zu.choiceOptionSelected : ""}`}
              aria-pressed={selected === option.value}
              onClick={() => setChoice(option.value)}
            >
              <div className={zu.choiceOptionText}>
                <span className={zu.choiceOptionLabel}>{option.label}</span>
                <span className={zu.choiceOptionDescription}>{option.description}</span>
              </div>
            </button>
          ))}
        </div>
      )}
      {loading && <p className={zu.loading}>{"Checking code changes…"}</p>}
      {!loading && error && (
        <div className={zu.error}>
          <p>{error}</p>
        </div>
      )}
      {!loading && result?.canRewind === true && (!hasOnConfirmChoice || selected !== "conversation") && (
        <>
          {hasFileChanges ? (
            <>
              <p className={zu.summary}>
                <span className={zu.deletions}>{`${result.deletions ?? 0} line${result.deletions !== 1 ? "s" : ""}`}</span>
                {" will be removed and "}
                <span className={zu.additions}>{`${result.insertions ?? 0} line${result.insertions !== 1 ? "s" : ""}`}</span>
                {" will be added across "}
                {result.filesChanged!.length}
                {` file${result.filesChanged!.length !== 1 ? "s" : ""}:`}
              </p>
              <ul className={zu.fileList}>
                {result.filesChanged!.map((file) => (
                  <li className={zu.fileItem} key={file}>
                    {r8(file, cwd)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className={zu.noChanges}>
              {"The code "}
              <strong>has not changed</strong>
              {", so no code will be restored."}
            </p>
          )}
          <p className={zu.warning}>
            {<F7E className={zu.warningIcon} />}
            {ZHe}
          </p>
        </>
      )}
    </TRD>
  );
}

/** f7e @255344 —— 警示图标（wwn=Vt(xwn)，24x24 描边） */
function f7e({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"
      />
    </svg>
  );
}

function uTe({
  context,
  session,
  message,
  containerRef,
  promptText,
  onCreateNewSession,
  onRewindError,
  onStartEdit,
}: {
  context: HostContext;
  session: SessionStore;
  message: ChatMessage;
  containerRef?: React.RefObject<HTMLElement | null>;
  promptText: string;
  onCreateNewSession?: (promptText: string) => void;
  onRewindError?: (message: string) => void;
  onStartEdit?: () => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [popupLeft, setPopupLeft] = useState(0);
  const [popupAbove, setPopupAbove] = useState(false);
  const [popupVisible, setPopupVisible] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [willRewind, setWillRewind] = useState(false);
  const [copied, setCopied] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  const handleCopy = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };
  // 行 hover → 按钮浮现
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;
    const enter = () => setHovered(true);
    const leave = () => setHovered(false);
    container.addEventListener("mouseenter", enter);
    container.addEventListener("mouseleave", leave);
    return () => {
      container.removeEventListener("mouseenter", enter);
      container.removeEventListener("mouseleave", leave);
    };
  }, [containerRef]);
  // 外点关闭
  useEffect(() => {
    function onOutside(event: MouseEvent) {
      if (
        popupRef.current &&
        !popupRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        mm(event);
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", onOutside);
      return () => document.removeEventListener("mousedown", onOutside);
    }
  }, [open]);
  // 弹出时测量：左越界修正 + 视口下方空间不足则向上弹
  useEffect(() => {
    if (open && popupRef.current && buttonRef.current) {
      const buttonRect = buttonRef.current.getBoundingClientRect();
      const popupRect = popupRef.current.getBoundingClientRect();
      setPopupLeft(buttonRect.left < 0 ? -buttonRect.left + 8 : 0);
      setPopupAbove(popupRect.bottom > window.innerHeight - 260);
      setPopupVisible(true);
    } else if (!open) {
      setPopupLeft(0);
      setPopupAbove(false);
      setPopupVisible(false);
    }
  }, [open]);
  const sessionId = asEngine(session).sessionId?.value;
  if (!sessionId) return null;
  const messages = session.messages.value;
  const anchorUuid = jae(messages, messages.indexOf(message));
  const isLatest = !anchorUuid;
  const hasUuid = message.uuid;
  // 代码回滚（可选先行 fork）
  async function rewindCode(): Promise<boolean> {
    if (!message.uuid) {
      onRewindError?.("Failed to rewind code: No file checkpoint found");
      return false;
    }
    let result: RewindCodeResult;
    try {
      result = await asEngine(session).rewindCode(message.uuid);
    } catch (error) {
      onRewindError?.(`Failed to rewind code: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
    if (!result.canRewind) {
      onRewindError?.("Failed to rewind code");
      return false;
    }
    asEngine(session).insertMetaMessage(LA(result.skippedLinks));
    if (result.skippedLinks && willRewind) asEngine(session).showNotification(LA(result.skippedLinks), "warning");
    return true;
  }
  function forkFromHere(): void {
    if (isLatest) {
      onCreateNewSession?.(promptText);
      return;
    }
    if (!sessionId) {
      asEngine(session).showNotification("Failed to fork conversation: Unknown session id", "error");
      return;
    }
    const forker = context as unknown as {
      forkConversation: (id: string, prompt: string, resumeAt: string) => Promise<unknown>;
    };
    forker
      .forkConversation(sessionId, promptText, anchorUuid!)
      .catch((error: unknown) => {
        asEngine(session).showNotification(
          `Failed to fork conversation: ${error instanceof Error ? error.message : String(error)}`,
          "error",
        );
      });
  }
  // 弹出菜单三项：fork / rewind / fork+rewind（后两项需 checkpoint）
  function openRewind(): void {
    setOpen(false);
    setWillRewind(false);
    setConfirmOpen(true);
  }
  function closeAndFork(): void {
    setOpen(false);
    forkFromHere();
  }
  function openForkAndRewind(): void {
    setOpen(false);
    setWillRewind(true);
    setConfirmOpen(true);
  }
  async function confirmRewind(): Promise<void> {
    setConfirmOpen(false);
    if ((await rewindCode()) && willRewind) forkFromHere();
    setWillRewind(false);
  }
  function cancelRewind(): void {
    setConfirmOpen(false);
    setWillRewind(false);
  }
  return (
    <ME>
      <div className={`${mf.container} ${hovered ? mf.messageHovered : ""}`}>
        <button
          type="button"
          className={`${mf.actionButton} ${hovered ? mf.subtleVisible : ""}`}
          onClick={handleCopy}
          title={copied ? "Copied!" : "Copy text"}
        >
          {copied ? (
            <svg
              style={{ transform: "scale(0.85)", color: "var(--app-success-foreground, #89d185)" }}
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2.5"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
            </svg>
          ) : (
            <svg
              style={{ transform: "scale(0.85)" }}
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0 0 13.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 0 1-.75.75H9a.75.75 0 0 1-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 0 1-2.25 2.25H6.75A2.25 2.25 0 0 1 4.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 0 1 1.927-.184" />
            </svg>
          )}
        </button>
        {onStartEdit && (
          <button
            type="button"
            className={`${mf.actionButton} ${hovered ? mf.subtleVisible : ""}`}
            onClick={onStartEdit}
            title="Edit message"
          >
            <svg
              style={{ transform: "scale(0.85)" }}
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2.5"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
            </svg>
          </button>
        )}
        <button
          ref={buttonRef}
          className={`${mf.actionButton} ${open ? mf.visible : ""} ${hovered ? mf.subtleVisible : ""}`}
          onClick={() => setOpen(!open)}
          title="Message actions"
          aria-expanded={open}
        >
          <svg
            style={{ transform: "scale(0.9)" }}
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="3"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
          </svg>
        </button>
        {open && (
          <div
            ref={popupRef}
            className={`${mf.popup} ${popupVisible ? mf.popupVisible : ""} ${popupAbove ? mf.popupAbove : ""}`}
            style={{ transform: popupLeft !== 0 ? `translateX(${popupLeft}px)` : undefined }}
          >
            {onStartEdit && (
              <button
                type="button"
                className={mf.popupOption}
                onClick={() => {
                  setOpen(false);
                  onStartEdit();
                }}
              >
                <span className={mf.optionText}>Edit message</span>
              </button>
            )}
            <button
              type="button"
              className={mf.popupOption}
              onClick={() => {
                setOpen(false);
                handleCopy();
              }}
            >
              <span className={mf.optionText}>Copy text</span>
            </button>
            <button className={mf.popupOption} onClick={closeAndFork}>
              <span className={mf.optionText}>Fork conversation from here</span>
            </button>
            {hasUuid && (
              <ME>
                <button className={mf.popupOption} onClick={openRewind}>
                  <span className={mf.optionText}>Rewind code to here</span>
                </button>
                <button className={mf.popupOption} onClick={openForkAndRewind}>
                  <span className={mf.optionText}>Fork conversation and rewind code</span>
                </button>
              </ME>
            )}
          </div>
        )}
      </div>
      {message.uuid && confirmOpen && (
        <QAE
          session={asEngine(session)}
          userMessageId={message.uuid}
          willForkAfter={willRewind}
          onClose={cancelRewind}
          onConfirm={() => void confirmRewind()}
        />
      )}
    </ME>
  );
}

/* ------------------------------------------------------------------ */
/* pTe @286757 —— 消息 meta 行（时间戳）                                */
/* ------------------------------------------------------------------ */

/** Kae @286703 —— 时间戳行模块（qaaThQ） */
const Kae = {
  line: "line_qaaThQ",
  inPadding: "inPadding_qaaThQ",
  stamp: "stamp_qaaThQ",
} as const;
/** afe @190952 —— 行是否值得显示时间戳 */
function afe(message: ChatMessage): boolean {
  if (message.type === "user") {
    return message.content.some(
      (b) => b.content.type === "text" || b.content.type === "image" || b.content.type === "document",
    );
  }
  return message.type === "assistant" && message.content.some((b) => b.content.type === "text" && !Hd(b.content));
}
/** e4 @190965 —— 行的创建时间（流式/无时间 → undefined） */
function e4(message: ChatMessage): number | undefined {
  if (
    !afe(message) ||
    message.content.some((b) => b.isPartial) ||
    !Number.isFinite(message.createdAt as number)
  ) {
    return;
  }
  return message.createdAt;
}
/** k0 @186163 / av @186160 —— Intl.DateTimeFormat 缓存与时区合并 */
const cWe = new Map<string, Intl.DateTimeFormat>();
function k0(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  const cached = cWe.get(key);
  if (!cached) {
    const formatter = new Intl.DateTimeFormat(locale, options);
    cWe.set(key, formatter);
    return formatter;
  }
  return cached;
}
function av(options: Intl.DateTimeFormatOptions, timeZone: string | undefined): Intl.DateTimeFormatOptions {
  return timeZone ? { ...options, timeZone } : options;
}
/** aKt @190920 / lKt @190929 —— 预设格式 */
const aKt = {
  "2-digit": { hour: "2-digit", minute: "2-digit", hourCycle: "h12" },
  numeric: { hour: "numeric", minute: "2-digit", hourCycle: "h12" },
} as const;
const lKt: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
};
/** 时间显示配置（fj 解析结果） */
interface TimeDisplay {
  kind: "preset" | "pattern";
  preset?: "auto" | "12-hour" | "24-hour" | "24-hour-utc";
  pattern?: string;
  timeZone?: string;
}
/** fj @190880 —— messageTimeDisplay → 预设/模式 */
const _$e = ["auto", "12-hour", "24-hour", "24-hour-utc"];
function rKt(timeZone: string | undefined): string | undefined {
  if (!timeZone) return;
  try {
    k0("en-US", { timeZone });
    return timeZone;
  } catch {
    return;
  }
}
function fj(display: unknown, timeZoneHint: string | undefined): TimeDisplay {
  const raw = typeof display === "string" ? display : "auto";
  if (raw === "24-hour-utc") return { kind: "preset", preset: raw, timeZone: "UTC" };
  const timeZone = rKt(timeZoneHint);
  if ((_$e as string[]).includes(raw)) return { kind: "preset", preset: raw as TimeDisplay["preset"], timeZone };
  // oKt @190877（%pattern 规整的深层剥离占位：透传）
  return raw.includes("%") ? { kind: "pattern", pattern: raw, timeZone } : { kind: "preset", preset: "auto", timeZone };
}
/** sKt @190910 —— 预设格式化（24-hour-utc 追加 Z） */
function sKt(display: TimeDisplay, options: Intl.DateTimeFormatOptions, locale: string, date: Date): string {
  const formatter = k0(locale, av(options, display.timeZone));
  if (display.preset !== "24-hour-utc") return formatter.format(date);
  const parts = formatter.formatToParts(date);
  let last = -1;
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]!;
    if (part.type === "minute" || part.type === "second") {
      last = i;
      break;
    }
  }
  return parts.map((part, i) => (i === last ? `${part.value}Z` : part.value)).join("");
}
/** C$e @190917 —— %pattern 格式化（走 y$e；格式化失败回落原 pattern） */
function C$e(pattern: string, timeZone: string | undefined, date: Date, locale?: string): string {
  try {
    return expandPattern(pattern, date, { locale, timeZone });
  } catch {
    return pattern;
  }
}
/** S$e @190924 —— 时间戳正文 */
function S$e(display: TimeDisplay, date: Date, locale?: string, precision: "2-digit" | "numeric" = "2-digit"): string {
  return display.kind === "pattern"
    ? C$e(display.pattern!, display.timeZone, date, locale)
    : sKt(display, aKt[precision], "en-US", date);
}
/** k$e @190939 —— tooltip 全量时间 */
function k$e(display: TimeDisplay, date: Date, locale?: string, timeZoneHint?: string): string {
  const timeZone = display.timeZone ?? timeZoneHint;
  if (display.kind === "pattern") return C$e(display.pattern!, timeZone, date, locale);
  const formatter = k0("en-US", av(lKt, display.preset === "24-hour-utc" ? "UTC" : timeZone));
  const parts = formatter.formatToParts(date);
  const byType: Record<string, string> = {};
  for (const part of parts) byType[part.type] = part.value;
  const dayPeriod = byType.dayPeriod ? ` ${byType.dayPeriod}` : "";
  let suffix = "";
  if (display.preset === "24-hour-utc") suffix = "Z";
  else if (byType.timeZoneName) suffix = ` ${byType.timeZoneName}`;
  return `${byType.year}-${byType.month}-${byType.day} ${byType.hour}:${byType.minute}:${byType.second}${dayPeriod}${suffix}`;
}
/** gj @190974 / I$e @190977 —— 行内时间 / tooltip 文本 */
function gj(display: unknown, at: number): string {
  return S$e(fj(display, undefined), new Date(at), undefined, "numeric");
}
function I$e(display: unknown, at: number): string {
  return k$e(fj(display, undefined), new Date(at), undefined);
}

function pTe({ message, context, placement, busy }: { message: ChatMessage; context: HostContext; placement: "response" | "prompt"; busy?: { value: boolean } }): ReactNode {
  useSignals();
  if (!context.showMessageTimestamps || !afe(message)) return null;
  const at = e4(message);
  if (at === undefined && (placement !== "response" || message.uuid !== undefined || busy?.value !== true)) {
    return null;
  }
  return <EAn at={at} display={context.messageTimeDisplay} placement={placement} />;
}

/** EAn @286767 —— 时间戳行（hover → TA tooltip） */
function EAn({ at, display, placement }: { at: number | undefined; display: unknown; placement: "response" | "prompt" }): ReactNode {
  const [hover, setHover] = useState(false);
  return (
    <div className={`${Kae.line} ${placement === "response" ? Kae.inPadding : ""}`} data-message-stamp="">
      {at !== undefined && (
        <span className={Wb.host}>
          <time
            className={Kae.stamp}
            dateTime={new Date(at).toISOString()}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
          >
            {gj(display, at)}
          </time>
          {hover && <TA text={I$e(display, at)} />}
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* GDt @286803 —— 消息评分条（data-message-rating）                     */
/* ------------------------------------------------------------------ */

/** Pae @282197 —— 数据使用文档 */
const Pae = "https://code.claude.com/docs/en/data-usage";
/** Xfe @194474 —— 反馈被禁用提示 */
const Xfe = "Feedback is turned off by your organization's policy or this environment's settings.";

function GDt({ session, messageUuid, surface, openURL }: { session: SessionStore; messageUuid: string; surface: string; openURL: (url: string) => void }): ReactNode {
  useSignals();
  const [rating, setRating] = useState<"positive" | "negative" | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // 实验门 + 遥测开关（宽松 session 下安全降级为 null）
  const vellumSiding = asEngine(session).config?.value?.experimentGates?.tengu_vellum_siding === true;
  if (asEngine(session).analyticsDisabled?.value || asEngine(session).productFeedbackDisabled?.value || !vellumSiding) {
    return null;
  }
  function rate(direction: "positive" | "negative"): void {
    const clearing = rating === direction;
    setRating(clearing ? null : direction);
    asEngine(session).rateMessage(messageUuid, direction, { surface, cleared: clearing });
    if (direction === "negative" && !clearing) {
      if (asEngine(session).feedbackDisabled) {
        asEngine(session).showNotification(Xfe, "info");
        return;
      }
      setFeedbackOpen(true);
    }
  }
  return (
    <div data-message-rating={true} className={`${gf.container} ${rating ? gf.rated : ""}`}>
      <button
        className={`${gf.thumb} ${rating === "positive" ? gf.positive : ""}`}
        onClick={() => rate("positive")}
        aria-label="Good response"
        aria-pressed={rating === "positive"}
        title="Good response"
      >
        {<SIe size={14} />}
      </button>
      <button
        className={`${gf.thumb} ${rating === "negative" ? gf.negative : ""}`}
        onClick={() => rate("negative")}
        aria-label="Bad response"
        aria-pressed={rating === "negative"}
        title="Bad response"
      >
        {<CIe size={14} />}
      </button>
      <span className={`${gf.notice} ${rating ? gf.noticeRated : ""}`}>
        <span className={`${gf.noticeState} ${gf.noticePrompt}`} aria-hidden={!!rating}>
          <button type="button" className={gf.noticeLink} onClick={() => openURL(Pae)} tabIndex={rating ? -1 : 0}>
            Learn how we use your feedback
          </button>
        </span>
        <span className={`${gf.noticeState} ${gf.noticeThanks}`} aria-hidden={!rating}>
          {"Thanks for your feedback"}
          {" · "}
          <button type="button" className={gf.noticeLink} onClick={() => openURL(Pae)} tabIndex={rating ? 0 : -1}>
            Learn how we use it
          </button>
        </span>
      </span>
      <IA
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        onSubmit={(text: string) => void asEngine(session).submitFeedback(text)}
        openURL={openURL}
        savedLocally={asEngine(session).feedbackSavedLocally}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fe @270153 —— 图标壳（size→vector 映射，flex 居中容器）               */
/* ------------------------------------------------------------------ */

const H9n: Record<number, number> = { 12: 16, 14: 16, 16: 20, 20: 20, 24: 24, 28: 28, 32: 32 };
function Fe({
  size = 20,
  vectorSizeOverride,
  className,
  alt,
  viewBox = "0 0 20 20",
  children,
}: {
  size?: number;
  vectorSizeOverride?: number;
  className?: string;
  alt?: string;
  viewBox?: string;
  children?: ReactNode;
}): ReactNode {
  const vectorSize = vectorSizeOverride ? vectorSizeOverride : H9n[size];
  const svg = (
    <svg
      width={vectorSize}
      height={vectorSize}
      viewBox={viewBox}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0 }}
      className={className}
      aria-label={alt}
      aria-hidden={!alt}
    >
      {children}
    </svg>
  );
  if (vectorSizeOverride) return svg;
  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {svg}
    </div>
  );
}
/** CIe @270195 / SIe @270202 —— 倒赞/点赞图标（Fe 壳 + 原始 path） */
function CIe(props: { size?: number; className?: string }): ReactNode {
  return (
    <Fe {...props}>
      <path d="M12.6699 3C14.2586 3 15.6148 4.14871 15.876 5.71582L16.5566 9.79785C16.836 11.4741 15.5431 13 13.8438 13H11.6094L12.0117 15.0098C12.3211 16.5567 11.1381 17.9999 9.56055 18H9.32324C8.97898 18 8.66235 17.8236 8.48047 17.5391L8.41113 17.4102L6.89746 14.0459C6.59327 13.3699 6.02983 12.847 5.33789 12.5928L5.19824 12.5459L4.05859 12.1953C3.4294 12.0016 3.00013 11.42 3 10.7617V4.5C3 3.67157 3.67157 3 4.5 3H12.6699ZM4.5 4C4.22386 4 4 4.22386 4 4.5V10.7617C4.00013 10.981 4.14305 11.1746 4.35254 11.2393L5.49219 11.5898L5.68359 11.6543C6.62674 12.001 7.39486 12.7133 7.80957 13.6348L9.32324 17H9.56055C10.507 16.9999 11.2167 16.1341 11.0312 15.2061L10.5098 12.5977C10.4805 12.4509 10.5184 12.2984 10.6133 12.1826C10.7083 12.0669 10.8503 12 11 12H13.8438C14.9251 12 15.7481 11.0286 15.5703 9.96191L14.8896 5.87988C14.7087 4.79508 13.7697 4 12.6699 4H4.5Z" />
    </Fe>
  );
}
function SIe(props: { size?: number; className?: string }): ReactNode {
  return (
    <Fe {...props}>
      <path d="M9.56055 2C11.1381 2.00009 12.3211 3.44332 12.0117 4.99023L11.6094 7H13.8438C15.5431 7 16.836 8.52594 16.5566 10.2021L15.876 14.2842C15.6148 15.8513 14.2586 17 12.6699 17H4.5C3.67157 17 3 16.3284 3 15.5V9.23828C3.00013 8.57996 3.4294 7.99838 4.05859 7.80469L5.19824 7.4541L5.33789 7.40723C6.02983 7.15302 6.59327 6.63008 6.89746 5.9541L8.41113 2.58984L8.48047 2.46094C8.66235 2.17643 8.97898 2.00002 9.32324 2H9.56055ZM7.80957 6.36523C7.39486 7.2867 6.62674 7.99897 5.68359 8.3457L5.49219 8.41016L4.35254 8.76074C4.14305 8.82539 4.00013 9.01904 4 9.23828V15.5C4 15.7761 4.22386 16 4.5 16H12.6699C13.7697 16 14.7087 15.2049 14.8896 14.1201L15.5703 10.0381C15.7481 8.97141 14.9251 8 13.8438 8H11C10.8503 8 10.7083 7.9331 10.6133 7.81738C10.5184 7.70164 10.4805 7.54912 10.5098 7.40234L11.0312 4.79395C11.2167 3.86589 10.507 3.00009 9.56055 3H9.32324L7.80957 6.36523Z" />
    </Fe>
  );
}

/* ------------------------------------------------------------------ */
/* YDt @286892 —— refusal_fallback 行                                   */
/* ------------------------------------------------------------------ */

/** Gae @286886 —— 卡片模块（tqa0Tg） */
const Gae = {
  card: "card_tqa0Tg",
  icon: "icon_tqa0Tg",
  content: "content_tqa0Tg",
} as const;
/** ZDt @286891 —— 已上报去重集合 */
const ZDt = new Set<string>();
/** sH @254879 —— heroicon 警示三角（20x20 实心） */
function sH({ className }: { className?: string }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon" className={className}>
      <path
        fillRule="evenodd"
        d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function YDt({ message, session }: { message: ChatMessage; session: SessionStore }): ReactNode {
  const { refusalFallbackMetadata: meta, uuid } = message as { refusalFallbackMetadata?: { content: string }; uuid?: string };
  useEffect(() => {
    if (!meta || !uuid || ZDt.has(uuid)) return;
    ZDt.add(uuid);
    session.logEvent("refusal_fallback_card_shown", {});
  }, [meta, uuid, session]);
  if (!meta) return null;
  return (
    <div className={Gae.card} data-testid="refusal-fallback-card">
      {<SH className={Gae.icon} />}
      <span className={Gae.content}>{meta.content}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* $5 @271814 / aH @255171 —— 书签实心/描边图标                          */
/* ------------------------------------------------------------------ */

function $5({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M6.32 2.577a49.255 49.255 0 0 1 11.36 0c1.497.174 2.57 1.46 2.57 2.93V21a.75.75 0 0 1-1.085.67L12 18.089l-7.165 3.583A.75.75 0 0 1 3.75 21V5.507c0-1.47 1.073-2.756 2.57-2.93Z"
        clipRule="evenodd"
      />
    </svg>
  );
}
function aH({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* d7e @255227 / h7e @255288 / m7e @255372 —— 胶囊 kind 图标             */
/* ------------------------------------------------------------------ */

function d7e({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5" />
    </svg>
  );
}
function h7e({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
      />
    </svg>
  );
}
function m7e({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* YRe @305511 —— 助手消息行（memo）                                    */
/* ------------------------------------------------------------------ */

interface RowProps {
  session: SessionStore;
  message: ChatMessage;
  context: HostContext;
  isHighlighted?: boolean;
  areThinkingBlocksExpanded?: boolean;
  setAreThinkingBlocksExpanded?: (v: boolean) => void;
  status?: "success" | "failure" | "progress" | string | null; // 原 YRe status: a（@188088 可为 null → dotClass ""）
  readOnly?: boolean;
  engineRow?: { rowRef?: unknown; style?: unknown; standIn?: unknown; ink?: (v: boolean) => void; renamed?: unknown; isUnpainted?: boolean } | null;
  engineToolRow?: { rowRef?: unknown; style?: unknown; standIn?: unknown; ink?: (v: boolean) => void; renamed?: unknown; isUnpainted?: boolean; card?: unknown } | null;
  engineRowKey?: string;
  isEngineRowAskable?: boolean;
  isEngineFirstOfReply?: boolean;
  setInputError?: (e: string) => void;
  onCreateNewSession?: (promptText?: string) => void;
  held?: boolean;
  pastedContentId?: unknown;
  cwd?: string;
}

const AssistantMessageRow = memo(function AssistantMessageRow({
  session,
  message,
  context,
  isHighlighted = false,
  areThinkingBlocksExpanded,
  setAreThinkingBlocksExpanded,
  status,
  readOnly = false,
  engineRow,
  engineToolRow,
}: RowProps) {
  const ownRef = useRef<HTMLDivElement | null>(null);
  const rowRef = (engineToolRow?.rowRef ?? engineRow?.rowRef ?? ownRef) as React.RefObject<HTMLDivElement | null>;
  // 状态点：成功/失败/进行中
  const dotClass =
    status === "success"
      ? Bt.dotSuccess
      : status === "failure"
        ? Bt.dotFailure
        : status === "progress"
          ? Bt.dotProgress
          : "";
  const hasText = message.content.some((b) => b.content.type === "text");

  return (
    <div
      ref={rowRef as React.RefObject<HTMLDivElement>}
      data-testid="assistant-message"
      role="article"
      aria-label={dIt(message, (c) => Eg(c, context).hidden)}
      {...(engineToolRow?.renamed !== undefined ? ({
        "aria-label": engineToolRow.renamed === null ? cA : LIe(engineToolRow.renamed),
      } as Record<string, string>) : {})}
      data-transcript-message=""
      data-bookmark-uuid={message.uuid}
      style={engineRow?.style as React.CSSProperties | undefined}
      className={`${Bt.message} ${engineRow?.standIn === undefined ? Bt.timelineMessage : ""} ${dotClass} ${isHighlighted ? Bt.highlightedMessage : ""} ${engineToolRow?.isUnpainted ? Bt.marksUnpainted : ""}`}
      {...(engineRow?.standIn as object | undefined)}
    >
      {/* 消息 meta 行（时间戳/模型标注） */}
      <PTe message={message} context={context} placement="response" busy={session.busy} />
      {(() => { engineRow?.ink?.(false); return null; })()}
      {message.content.map((block) => {
        const renderBlock = (card?: { card?: unknown; frame?: (n: ReactNode) => ReactNode } | null) => {
          const node = (
            <ZSeven
              content={block}
              context={context}
              areThinkingBlocksExpanded={areThinkingBlocksExpanded}
              setAreThinkingBlocksExpanded={setAreThinkingBlocksExpanded}
              liveThinkingTokenEstimate={session.thinkingTokenEstimate as { readonly value?: number } | undefined}
              engineCard={card?.card}
            />
          );
          return card == null ? node : card.frame!(node);
        };
        return (
          <Fragment key={block.key}>
            {session.engineSurface && engineRow !== undefined && TLe(block as unknown as EngineContentBlock) ? (
              <XWX store={session.engineSurface as unknown as EngineStore} content={block as unknown as EngineContentBlock} isRunning={status === "progress"} onOpenUrl={context.openURL}>
                {(card: unknown) => renderBlock(card as { card?: unknown; frame?: (n: ReactNode) => ReactNode })}
              </XWX>
            ) : (
              renderBlock(engineToolRow ?? undefined)
            )}
            {!readOnly && block.content.type === "tool_use" && (
              <ODt session={session} content={block as unknown as EngineContentBlock} canMove={context.host === "vscode" && !Dm(message)} />
            )}
          </Fragment>
        );
      })}
      {/* 结束回合后的操作条：复制 / 书签 / 评分 */}
      {hasText && !readOnly && status !== "progress" && iLe(message) && (
        <div className={Bt.assistantActions} data-message-actions="">
          <O5C
            getText={() => yW(message)}
            label="Copy response"
            className={Bt.copyResponseButton}
            onCopied={(copied: unknown) =>
              session.logEvent("copy_response", { source_slash: false, copied })
            }
          />
          {message.uuid && (
            <GDT
              key={message.uuid}
              session={session}
              messageUuid={message.uuid}
              surface="assistant_text"
              openURL={context.openURL}
            />
          )}
        </div>
      )}
    </div>
  );
}, rowPropsEqual as never);
AssistantMessageRow.displayName = "AssistantMessageRow(YRe)";

/* ------------------------------------------------------------------ */
/* sFn @305503 —— 助手行 engine 包装                                    */
/* ------------------------------------------------------------------ */

export const AssistantRowWithEngine = memo(function AssistantRowWithEngine(props: RowProps) {
  const { session, message, context, engineRowKey } = props;
  const engineRowKeyMeta = (message as unknown as { engineRowKey?: string }).engineRowKey !== undefined
    ? gae(message)
    : undefined;
  if (session.engineSurface && engineRowKeyMeta !== undefined) {
    return (
      <XWX store={session.engineSurface as unknown as EngineStore} content={engineRowKeyMeta} isRunning={props.status === "progress"} onOpenUrl={context.openURL}>
        {(engineToolRow: unknown) => <AssistantMessageRow {...props} engineToolRow={engineToolRow as never} />}
      </XWX>
    );
  }
  if (session.engineSurface && engineRowKey !== undefined) {
    return (
      <ILE
        store={session.engineSurface as unknown as EngineStore}
        message={message}
        instanceId={engineRowKey}
        isFirstOfReply={props.isEngineFirstOfReply ?? false}
        pastedContentId={undefined}
        isAskable={props.isEngineRowAskable ?? false}
        onOpenUrl={context.openURL}
      >
        {(r: EngineRowInfo) => (
          <AssistantMessageRow {...props} message={r.message} engineRow={r as never} />
        )}
      </ILE>
    );
  }
  return <AssistantMessageRow {...props} />;
}, rowPropsEqual as never);
AssistantRowWithEngine.displayName = "AssistantRowWithEngine(sFn)";

/* ------------------------------------------------------------------ */
/* vFt @305980 —— 提取消息全文（prompt 文本）                           */
/* ------------------------------------------------------------------ */

function promptTextOf(message: ChatMessage): string {
  let text = "";
  for (const block of message.content) {
    const c = ac(block.content);
    if (c?.type === "text") text += (c as { type: "text"; text: string }).text;
  }
  return text;
}

/* ------------------------------------------------------------------ */
/* lFn @305988 —— 通知横幅                                              */
/* ------------------------------------------------------------------ */

function NoticesBand(props: { notices: unknown[]; context: HostContext; onToggle: (v: boolean) => void }) {
  useSignals();
  return <GTT notices={props.notices} hidden={props.context.focusViewEnabled} onToggle={props.onToggle} />;
}

/* ------------------------------------------------------------------ */
/* bFt @305625 —— 用户消息行（memo）                                    */
/* ------------------------------------------------------------------ */

const UserMessageRow = memo(function UserMessageRow({
  session,
  message,
  sentMessage = message,
  context,
  isHighlighted = false,
  areThinkingBlocksExpanded,
  setAreThinkingBlocksExpanded,
  setInputError,
  onCreateNewSession,
  readOnly = false,
  held = false,
  pastedContentId,
  cwd,
  engineRow,
}: RowProps & { sentMessage?: ChatMessage }) {
  const ownRef = useRef<HTMLDivElement | null>(null);
  const rowRef = (engineRow?.rowRef ?? ownRef) as React.RefObject<HTMLDivElement | null>;
  const reversed = [...message.content].reverse();
  const toggleWrappedNotice = (expanded: boolean) =>
    session.logEvent("wrapped_notice_row_toggled", { expanded });
  // pasted-content 引用还原后的正文（倒序映射）
  const rewritten = useMemo(
    () =>
      [...message.content].reverse().map((block) => {
        if (block.content.type !== "text") return block;
        const text = (block.content as { type: "text"; text: string }).text;
        const next = VN(text, message.origin, pastedContentId) as string;
        return next === text ? block : (new ca({ ...block.content, text: next }) as ChatMessage["content"][number]);
      }),
    [message, pastedContentId],
  );
  const metaOf = (b: (typeof reversed)[number]): { type?: string; [k: string]: any } | undefined =>
    (readOnly ? DLt(message, b.content) : ac(b.content)) as { type?: string; [k: string]: any } | undefined;
  const metas: Array<{ type?: string; [k: string]: any } | undefined> = reversed.map((b) => metaOf(b));
  const promptOf = promptTextOf(message);
  const sentPrompt = message === sentMessage ? promptOf : promptTextOf(sentMessage);
  const diagnostics = metas.find((m) => m?.type === "ideDiagnostics");
  const hasContent = metas.some((m) => m?.type === "text") || Ope(message.content);
  const readOnlyHidden = readOnly && LLt(message);
  const showRegular = !held && !diagnostics && hasContent && !readOnlyHidden;
  const stickyAttrs = VLt(showRegular);
  const containerClass = diagnostics ? Bt.timelineMessage : Bt.userMessageContainer;
  const dotClass = diagnostics ? Bt.dotWarning : "";
  const articleLabel = uIt(message, held, readOnly);
  const visibleContent = PUe(readOnly ? [] : message.content.map((b) => b.content), message.origin);

  // —— 行内编辑能力（方案 A：就地修改 / 原地重跑 / 填入输入框）——
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [overrideText, setOverrideText] = useState<string | null>(null);

  const getTargetMessageAndIndex = (): { targetMsg: ChatMessage; idx: number } => {
    const all = session.messages.value;
    const targetUuid = (sentMessage as any)?.uuid || (message as any)?.uuid;

    let idx = -1;
    // 1. 优先查 sentMessage
    if (sentMessage) idx = all.indexOf(sentMessage);
    // 2. 查 message
    if (idx < 0 && message) idx = all.indexOf(message);
    // 3. 按 uuid 精确匹配
    if (idx < 0 && targetUuid) {
      idx = all.findIndex((m) => m?.uuid === targetUuid);
    }
    // 4. 按 promptText 倒序查找最匹配的一条
    if (idx < 0 && sentPrompt) {
      for (let j = all.length - 1; j >= 0; j--) {
        const m = all[j];
        if (m?.type === "user" && promptTextOf(m) === sentPrompt) {
          idx = j;
          break;
        }
      }
    }

    const targetMsg = (idx >= 0 ? all[idx] : undefined) ?? sentMessage ?? message;
    return { targetMsg, idx };
  };

  const handleStartEdit = () => {
    setEditText(overrideText ?? sentPrompt);
    setIsEditing(true);
  };

  const handleSaveInPlace = () => {
    if (!editText.trim()) return;
    setOverrideText(editText);
    setIsEditing(false);

    const { targetMsg, idx } = getTargetMessageAndIndex();
    const all = session.messages.value;

    const replaceText = (msg: ChatMessage | undefined) => {
      if (!msg?.content) return;
      for (const b of msg.content) {
        const raw = b?.content as any;
        if (raw && (raw.type === "text" || typeof raw.text === "string")) {
          raw.text = editText;
          break;
        }
      }
    };

    replaceText(targetMsg);
    if (message !== targetMsg) replaceText(message);
    if (sentMessage && sentMessage !== targetMsg) replaceText(sentMessage);

    if (idx >= 0) {
      // 产生新对象引用，穿透 React.memo 和 rowPropsEqual
      const updated = Object.assign(Object.create(Object.getPrototypeOf(targetMsg)), targetMsg, {
        content: [...targetMsg.content],
        _editTime: Date.now(),
      });
      const nextList = [...all];
      nextList[idx] = updated;
      session.messages.value = nextList;
    } else {
      session.messages.value = [...all];
    }

    try {
      (session as unknown as { lastModifiedTime?: { value: number } }).lastModifiedTime!.value = Date.now();
    } catch (_) {}
  };

  const handleSaveAndRerunInPlace = async () => {
    if (!editText.trim()) return;
    setIsEditing(false);
    setOverrideText(editText);

    // 1. 获取会话 ID 与截断定位点
    const sessionId = asEngine(session).sessionId?.value;
    const messages = session.messages.value;
    const { idx } = getTargetMessageAndIndex();
    const effectiveIdx = idx >= 0 ? idx : messages.indexOf(message);
    const anchorUuid = jae(messages, effectiveIdx);

    if (!anchorUuid) {
      // 首条消息（无前置锚点）仍在当前面板窗口内重建并重跑，绝不调用 onCreateNewSession 打开新标签/新窗口
      const sessionsStore = (
        context as {
          sessions?: {
            createSession?: (opts?: Record<string, unknown>) => Promise<{ send?: (text: string) => Promise<void> }>;
            activeSession?: { value: unknown };
          };
        }
      ).sessions;
      if (sessionsStore && typeof sessionsStore.createSession === "function") {
        try {
          const existingWorktree = (session as { worktree?: { value?: unknown } }).worktree?.value;
          const created = await sessionsStore.createSession(
            existingWorktree ? { existingWorktree } : undefined,
          );
          if (created) {
            const oldS = session as Record<string, { value?: unknown } | undefined>;
            const newS = created as unknown as Record<string, { value?: unknown } | undefined>;
            if (oldS.modelSelection?.value !== undefined && newS.modelSelection) {
              newS.modelSelection.value = oldS.modelSelection.value;
            }
            if (oldS.permissionMode?.value !== undefined && newS.permissionMode) {
              newS.permissionMode.value = oldS.permissionMode.value;
            }
            if (oldS.effortLevel?.value !== undefined && newS.effortLevel) {
              newS.effortLevel.value = oldS.effortLevel.value;
            }
            if (sessionsStore.activeSession) {
              sessionsStore.activeSession.value = created;
            }
            void (created.send as ((t: string, a?: unknown[], s?: boolean, o?: { kind: string }) => Promise<void>) | undefined)?.(
              editText,
              [],
              true,
              { kind: "human" },
            );
            return;
          }
        } catch (error) {
          asEngine(session).showNotification(
            `Failed to rerun prompt: ${error instanceof Error ? error.message : String(error)}`,
            "error",
          );
          return;
        }
      }
      void (session as { send?: (text: string) => void }).send?.(editText);
      return;
    }
    if (!sessionId) {
      void (session as any).send?.(editText);
      return;
    }

    try {
      // 2. 核心：通过 forkConversationInPlace 从 anchorUuid 处在后端物理截断会话历史，
      // 并强制在当前 Tab 内就地打开新会话直接发送生成（丢弃当前消息及下游所有内容，零新建 Tab，零旧气泡残留）
      const forker = (context as any).forkConversationInPlace;
      if (typeof forker === "function") {
        await forker(sessionId, editText, anchorUuid);
      } else {
        const conn = (session as any).connection ?? (context as any).connection;
        const res = (await conn.forkConversation(sessionId, anchorUuid)) as { sessionId?: string };
        const newSessionId = res?.sessionId;
        if (newSessionId) {
          const sessionsStore = (context as any).sessions;
          if (sessionsStore && typeof sessionsStore.openSession === "function") {
            const created = await sessionsStore.openSession({ id: newSessionId });
            if (created) void created.send(editText);
          }
        }
      }
    } catch (error) {
      asEngine(session).showNotification(
        `Failed to rerun prompt: ${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handlePutInComposer = () => {
    setIsEditing(false);
    const inputEl = document.querySelector('[contenteditable="true"]') as HTMLElement | null;
    if (inputEl) {
      inputEl.focus();
      inputEl.textContent = editText;
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    }
    try {
      (session as unknown as { composerDraft: string }).composerDraft = editText;
    } catch (_) {}
  };
  const attachments: ReactNode[] = [];
  reversed.forEach((block, i) => {
    const meta = metas[i];
    if (block.content.type === "image" || block.content.type === "document") {
      attachments.push(
        <ZSeven
          key={`att-${i}`}
          content={block}
          context={context}
          areThinkingBlocksExpanded={areThinkingBlocksExpanded}
          setAreThinkingBlocksExpanded={setAreThinkingBlocksExpanded}
        />,
      );
    } else if (meta?.type === "ideSelection" && visibleContent.has(block.content)) {
      const sel = (meta as { selection: { label: string; filePath: string; startLine: number; endLine: number } }).selection;
      attachments.push(
        <HRE
          key={`att-${i}`}
          label={sel.label}
          filePath={sel.filePath}
          startLine={sel.startLine}
          endLine={sel.endLine}
          cwd={cwd}
          onClick={(p: string, loc: unknown) => context.fileOpener.open(p, loc)}
        />,
      );
    } else if (meta?.type === "ideOpenedFile") {
      const file = (meta as { file: { label: string; filePath: string } }).file;
      attachments.push(
        <HRE
          key={`att-${i}`}
          label={file.label}
          filePath={file.filePath}
          cwd={cwd}
          onClick={(p: string, loc: unknown) => context.fileOpener.open(p, loc)}
        />,
      );
    }
  });
  let hasAttachments = attachments.length > 0;

  const row = (
    <div
      role={articleLabel !== undefined ? "article" : undefined}
      aria-label={articleLabel}
      data-transcript-message={held ? undefined : ""}
      style={engineRow?.style as React.CSSProperties | undefined}
      className={`${Bt.message} ${containerClass} ${showRegular ? Bt.stickyHeader : ""} ${dotClass} ${isHighlighted ? Bt.highlightedMessage : ""}`}
      ref={rowRef as React.RefObject<HTMLDivElement>}
      {...(stickyAttrs as object)}
      {...(engineRow?.standIn as object | undefined)}
    >
      {showRegular && (
        <h3 className={`${q1.visuallyHidden} ${Bt.screenReaderTurnHeading}`}>
          {cIt(VN(promptOf, message.origin, pastedContentId), TIe(message.origin, readOnly), articleLabel)}
        </h3>
      )}
      {hasContent && !held && <PTe message={message} context={context} placement="prompt" />}
      {session.engineSurface && (hasContent || message !== sentMessage) && !readOnly ? (
        <YAt origin={message.origin} />
      ) : null}
      {(() => { engineRow?.ink?.(showRegular); return null; })()}
      {reversed.map((block, i) => {
        const meta = metas[i];
        if (block.content.type === "image" || block.content.type === "document") return null;
        if (meta)
          switch (meta.type) {
            case "browser":
            case "browserInstruction":
            case "terminal":
            case "ideSelection":
              if (visibleContent.has(block.content)) return null;
              break;
            case "toolUseHook":
              return null;
            case "interrupt":
              return (
                <div key={i} className={Bt.interruptedMessage}>
                  {(meta as { friendlyMessage: string }).friendlyMessage}
                </div>
              );
            case "taskNotification": {
              const n = meta as { notification: { summary: string }; originalText: string };
              if (readOnly && n.notification.summary !== "") {
                return <VA key={i} notice={mTt(n.notification.summary, n.originalText)} onToggle={toggleWrappedNotice} />;
              }
              if (!WC(message.origin) || n.notification.summary === "") break;
              return (
                <div key={i} className={Bt.metaMessage}>
                  {n.notification.summary}
                </div>
              );
            }
            case "peerMessage": {
              const pm = meta as { message: unknown };
              if (message.agentSender === undefined && !l8(message.origin, pm.message)) {
                if (c8(message.origin, pm.message)) {
                  let atts = readOnly && hasAttachments ? attachments : null;
                  if (atts) hasAttachments = false;
                  return (
                    <Fragment key={i}>
                      <VA notice={lLe(pm.message as NoticeBody)} onToggle={toggleWrappedNotice} />
                      {atts && <div className={Bt.userMessageAttachments}>{atts}</div>}
                    </Fragment>
                  );
                }
                break;
              }
              return (
                <BTT
                  key={i}
                  message={pm.message as unknown as NoticeBody}
                  originName={message.origin && (message.origin as { kind?: string }).kind === "peer" ? (message.origin as { name?: string }).name : undefined}
                  senderLabel={message.agentSender}
                  onToggle={(expanded: boolean) =>
                    session.logEvent("peer_message_row_toggled", {
                      expanded,
                      kind: $r((pm.message as { kind?: unknown }).kind),
                    })
                  }
                />
              );
            }
            case "wrappedNotice":
              if (!a8(message.origin, (meta as { notice: unknown }).notice)) break;
              return <VA key={i} notice={(meta as { notice: unknown }).notice as NoticeLike} onToggle={toggleWrappedNotice} />;
            case "ideOpenedFile":
              return null;
            case "ideDiagnostics":
              return (
                <div key={i}>
                  <CAT diagnostics={(meta as { diagnostics: unknown }).diagnostics as DiagnosticEntry[]} context={context} />
                </div>
              );
            case "slashCommandResult": {
              const result = (meta as { result: string; isError?: boolean }).result;
              if (!(meta as { isError?: boolean }).isError && !result.includes("\n")) {
                const mapped = aLt(result);
                const isModelSwitch = mapped.startsWith(Kse as string);
                const label = isModelSwitch ? `Switched to ${mapped.slice((Kse as string).length)}` : mapped;
                return (
                  <ZRe key={i} shortLabel={isModelSwitch ? "Switched model" : undefined} openable>
                    {Yg(label)}
                  </ZRe>
                );
              }
              return (
                <div key={i} className={Bt.slashCommandResultMessage}>
                  <IC content={Yg(result) as unknown as string} context={context} />
                </div>
              );
            }
            case "text": {
              const t = meta as { isSlashCommand?: boolean; recordDetail?: string; text?: string };
              if (t.isSlashCommand && t.recordDetail) {
                return <VA key={i} notice={t.recordDetail as unknown as NoticeLike} onToggle={toggleWrappedNotice} />;
              }
              if (t.isSlashCommand) {
                const atts = hasAttachments ? (
                  <div className={Bt.userMessageAttachments}>{attachments}</div>
                ) : null;
                hasAttachments = false;
                return (
                  <div key={i} className={Bt.userMessage}>
                    {atts}
                    <GLE maxHeight={60}>
                      <div className={Bt.slashCommandMessage}>{Yg(t.text!)}</div>
                    </GLE>
                  </div>
                );
              }
              break;
            }
          }
        // 默认分支：普通文本/附件容器
        const atts = hasAttachments ? (
          <div className={Bt.userMessageAttachments}>{attachments}</div>
        ) : null;
        hasAttachments = false;
        if (isEditing) {
          return (
            <div key={i} className={`${Bt.userMessageContainer} userMessageEditContainer`}>
              <div className="userMessageEditShell">
                <textarea
                  className="userMessageEditTextarea"
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  placeholder="Edit your message..."
                  autoFocus
                  rows={Math.min(10, Math.max(2, editText.split("\n").length))}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setIsEditing(false);
                    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      void handleSaveAndRerunInPlace();
                    }
                  }}
                />
                <div className="userMessageEditActions">
                  <div className="userMessageEditLeftActions">
                    <span className="userMessageEditHint">Ctrl+Enter to save & rerun</span>
                  </div>
                  <div className="userMessageEditRightActions">
                    <button
                      type="button"
                      className="userMessageEditBtn secondary"
                      onClick={() => setIsEditing(false)}
                      title="Cancel editing (Esc)"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="userMessageEditBtn secondary"
                      onClick={handlePutInComposer}
                      title="Copy text to composer input box"
                    >
                      To input box
                    </button>
                    <button
                      type="button"
                      className="userMessageEditBtn primary"
                      onClick={handleSaveInPlace}
                      title="Save modifications in this session"
                    >
                      Save in-place
                    </button>
                    <button
                      type="button"
                      className="userMessageEditBtn action"
                      onClick={() => void handleSaveAndRerunInPlace()}
                      title="Rerun from this point in current session (in-place)"
                    >
                      Save & Rerun
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        }
        return (
          <div key={i} className={Bt.userMessageContainer}>
            {!readOnly && !held && (
              <UTe
                session={session}
                message={sentMessage}
                context={context}
                containerRef={rowRef}
                promptText={overrideText ?? sentPrompt}
                onCreateNewSession={onCreateNewSession}
                onRewindError={setInputError}
                onStartEdit={handleStartEdit}
              />
            )}
            <div className={Bt.userMessage}>
              {atts}
              <GLE maxHeight={60}>
                {overrideText ? (
                  <span style={{ whiteSpace: "pre-wrap" }}>{overrideText}</span>
                ) : (
                  <ZSeven content={rewritten[i] ?? block} context={context} plainText />
                )}
              </GLE>
            </div>
          </div>
        );
      })}
      {hasAttachments && (
        <div className={Bt.userMessageContainer}>
          {!readOnly && !held && (
            <UTe
              session={session}
              message={sentMessage}
              context={context}
              containerRef={rowRef}
              promptText={overrideText ?? sentPrompt}
              onCreateNewSession={onCreateNewSession}
              onRewindError={setInputError}
              onStartEdit={handleStartEdit}
            />
          )}
          <div className={Bt.userMessage}>
            <div className={Bt.userMessageAttachments}>{attachments}</div>
          </div>
        </div>
      )}
    </div>
  );
  if (visibleContent.size === 0) return row;
  return (
    <>
      {row}
      <NoticesBand notices={[...visibleContent.values()]} context={context} onToggle={toggleWrappedNotice} />
    </>
  );
}, rowPropsEqual as never);
UserMessageRow.displayName = "UserMessageRow(bFt)";

/* ------------------------------------------------------------------ */
/* aFn @305618 —— 用户行 engine 包装                                    */
/* ------------------------------------------------------------------ */

export const UserRowWithEngine = memo(function UserRowWithEngine(props: RowProps & { sentMessage?: ChatMessage }) {
  const { session, engineRowKey } = props;
  if (session.engineSurface && engineRowKey !== undefined) {
    return (
      <ILE
        store={session.engineSurface as unknown as EngineStore}
        message={props.message}
        instanceId={engineRowKey}
        isFirstOfReply={false}
        pastedContentId={props.pastedContentId}
        isAskable={props.isEngineRowAskable ?? false}
        onOpenUrl={props.context.openURL}
      >
        {(r: EngineRowInfo) => (
          <UserMessageRow {...props} message={r.message} sentMessage={props.message} engineRow={r as never} />
        )}
      </ILE>
    );
  }
  return <UserMessageRow {...props} />;
});
UserRowWithEngine.displayName = "UserRowWithEngine(aFn)";

/* ------------------------------------------------------------------ */
/* yFt @306096 —— meta 消息行                                           */
/* ------------------------------------------------------------------ */

export function MetaMessageRow({ message }: { message: ChatMessage }) {
  const c = message.content[0]?.content;
  const text = c && "text" in c ? (c as { text: string }).text : "";
  if (!text) return null;
  return <div className={`${Bt.metaMessage} ${Bt.metaMessageLines}`}>{text}</div>;
}

/* ------------------------------------------------------------------ */
/* zA @305994 —— 消息行分发器                                           */
/* ------------------------------------------------------------------ */

export function renderMessageRow(
  session: SessionStore,
  message: ChatMessage,
  rowKey: string,
  context: HostContext,
  isHighlighted = false,
  areThinkingBlocksExpanded?: boolean,
  setAreThinkingBlocksExpanded?: (v: boolean) => void,
  setInputError?: (e: string) => void,
  onCreateNewSession?: () => void,
  extras?: RowExtras,
): ReactNode {
  const readOnly = extras?.readOnly ?? false;
  if (message.isEmpty) return null;

  if (message.type === "user") {
    // 子代理工具行在只读态无文本时隐藏
    if (message.parentToolUseId && (!readOnly || !message.content.some((b) => b.content.type === "text"))) return null;
    if (message.isSynthetic && (readOnly || !LN(message))) return null;
    return (
      <UserRowWithEngine
        key={rowKey}
        session={session}
        message={message}
        context={context}
        isHighlighted={isHighlighted}
        areThinkingBlocksExpanded={areThinkingBlocksExpanded}
        setAreThinkingBlocksExpanded={setAreThinkingBlocksExpanded}
        setInputError={setInputError}
        onCreateNewSession={onCreateNewSession}
        readOnly={readOnly}
        held={extras?.held ?? false}
        pastedContentId={readOnly ? undefined : session.pastedContentId.value}
        cwd={session.cwd.value}
        {...(session.engineSurface && !readOnly
          ? (HLe({
              store: session.engineSurface,
              message,
              messages: session.messages.value,
              rowKey,
            }) as object)
          : undefined)}
      />
    );
  }

  if (message.type === "assistant") {
    if (message.hiddenFromChat && !readOnly) return null;
    // 全部是隐藏 tool_use 时整行不渲染
    if (
      message.content.every(
        (b) => b.content.type === "tool_use" && Eg((b.content as { name: unknown }).name, context).hidden,
      )
    )
      return null;
    const engineRows = session.engineSurface && !readOnly ? ij(message) : undefined;
    const row = (
      <AssistantRowWithEngine
        key={rowKey}
        session={session}
        message={message}
        context={context}
        isHighlighted={isHighlighted}
        areThinkingBlocksExpanded={areThinkingBlocksExpanded}
        setAreThinkingBlocksExpanded={setAreThinkingBlocksExpanded}
        status={OUe(message, extras?.busy ?? session.busy.value, session.runningAgentCalls.value) as string | null}
        readOnly={readOnly}
        {...(session.engineSurface && !readOnly
          ? (HLe({
              store: session.engineSurface,
              message,
              messages: session.messages.value,
              rowKey,
            }) as object)
          : undefined)}
      />
    );
    if (session.engineSurface && engineRows !== undefined) {
      return (
        <LEEX
          key={rowKey}
          store={session.engineSurface as unknown as EngineStore}
          rows={engineRows as ChatMessage[]}
          isBusy={false}
          isExpanded={false}
          onOpenUrl={context.openURL}
        >
          {(expanded: boolean, heldRef: unknown) => (
            <TRTEX
              store={session.engineSurface as unknown as EngineStore}
              reads={engineRows as ChatMessage[]}
              isExpanded={expanded}
              onOpenUrl={context.openURL}
              renderRead={(m: ChatMessage, i: number) =>
                renderMessageRow(session, m, `${rowKey}:${i}`, context, false, areThinkingBlocksExpanded, setAreThinkingBlocksExpanded, setInputError, onCreateNewSession, extras)
              }
            >
              {row}
            </TRTEX>
          )}
        </LEEX>
      );
    }
    return row;
  }

  if (message.type === "meta") return <MetaMessageRow key={rowKey} message={message} />;
  if (message.type === "compact") return <CTT key={rowKey} message={message} context={context} />;
  if (message.type === "refusal_fallback") return <YDT key={rowKey} message={message} session={session} />;
  return null;
}

/* ------------------------------------------------------------------ */
/* 文本消毒（Yg @3602998 真身：ESC/C0/Cf/孤立代理项 → 见 ../textSanitize） */
/* ------------------------------------------------------------------ */

const Yg = sanitizeVisibleText;

/* JSX 用大写别名（JSX 中小写标识符会被当作内建元素） */
const PTe = pTe, ZSeven = ContentBlock, IC = MarkdownIc, ODt = oDt, AFt = aFt, GDT = GDt, YAt = yAt, HRE = HRe, VA = vA, CAT = CAt, UTe = uTe, BTT = bTt, GTT = gTt, CTT = cTt, YDT = YDt, XWX = Xw, ILE = ILe, TRTEX = TRt, LEEX = $Le;
const LY = ly, J1 = j1, AH = aH, SH = sH, FF = ff, GRN = gRn, IDT = iDt, QAE = qae, F7E = f7e, XA = xA, BAE = bae, VAE = vae;
/** 供 ChatArea 的 rDt（focus 折叠组「Run in background」行，原 @5485118）复用同一实现 */
export {
  iDt as RunInBackgroundLine,
  nDt as backgroundableCallIds,
  Qpe as intersectForeground,
  Mae as backgroundLineClasses,
  Dm as isSubagentChildMessage,
  type EngineContentBlock,
};
/** 引擎深层内部符号导出（audit2 钉死测试用；纯导出无行为变化） */
export { sae, aae, ATt, DTt, MTt, uIn, OTt, oae, pLe, kLn, La, RWt, Yw, Xw };
void ME; void na; void TRD;

/** O5 @305559 —— 复制按钮(图标 + clipboard 写入;此前为文本占位 → 真机"Copy response"裸字) */
const O5 = ({ getText, label, className, onCopied: _onCopied }: { getText: () => string; label: string; className?: string; onCopied?: (copied: unknown) => void }): ReactNode => (
  <CopyButton getText={getText} label={label} className={className} onCopied={(ok) => _onCopied?.(ok === true)} />
);
const O5C = O5;
/** GLe @281480 —— Show more 折叠器（expandableContainer_xGDvVg 全族;此前占位透传
 *  → 用户消息缺 expandableContainer/stickyHeader 包装 → 高度塌缩真机"错乱"） */
const fyGLe = {
  expandableContainer: "expandableContainer_xGDvVg",
  content: "content_xGDvVg",
  collapsed: "collapsed_xGDvVg",
  truncationGradient: "truncationGradient_xGDvVg",
  expandButton: "expandButton_xGDvVg",
  buttonContainer: "buttonContainer_xGDvVg",
  collapseButton: "collapseButton_xGDvVg",
};
const GLE = ({ children, maxHeight = 250 }: { children?: ReactNode; maxHeight?: number }): ReactNode => {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hover, setHover] = useState(false);
  const [focusVisible, setFocusVisible] = useState(false);
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    setOverflows(el.scrollHeight > maxHeight);
    const ro = new ResizeObserver(() => setOverflows(el.scrollHeight > maxHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxHeight, children]);
  const collapsed = overflows && !expanded;
  return (
    <div className={fyGLe.expandableContainer}>
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        <div
          className={`${fyGLe.content} ${!expanded && overflows ? fyGLe.collapsed : ""}`}
          style={!expanded && overflows ? { maxHeight: `${maxHeight}px` } : undefined}
        >
          <div ref={contentRef}>{children}</div>
          {!expanded && overflows && <div className={fyGLe.truncationGradient} />}
        </div>
        {!expanded && overflows && (
          <div className={hover || focusVisible ? fyGLe.buttonContainer : q1.visuallyHidden}>
            <button
              type="button"
              className={fyGLe.expandButton}
              onClick={() => setExpanded(true)}
              onKeyDown={(e) => {
                if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
              }}
              onFocus={(e) => setFocusVisible(e.currentTarget.matches(":focus-visible"))}
              onBlur={() => setFocusVisible(false)}
            >
              Show more
            </button>
          </div>
        )}
        {expanded && overflows && (
          <div className={fyGLe.buttonContainer}>
            <button
              type="button"
              className={fyGLe.collapseButton}
              onClick={() => setExpanded(false)}
              onKeyDown={(e) => {
                if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
              }}
            >
              Show less
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
