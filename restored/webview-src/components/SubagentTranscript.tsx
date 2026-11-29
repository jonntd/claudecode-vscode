/**
 * SubagentTranscript —— 子代理 transcript 查看器（原版 webview 逆向还原）。
 *
 * 原始符号：jRt @278384-278573（189 行）。
 * 用途：展开 Task 工具卡时渲染子代理的完整 transcript —— 从磁盘加载
 * 子代理会话帧（getSubagentTranscript，增量续传 by {count, uuid}），
 * 与实时行合并（NLt），按折叠分组（OLe）渲染，运行中附 spinner 行。
 *
 * 第 44 轮深还原（原第 43 轮判「简化实现」两处的收口）：
 *   ① NLt @273817-273861 全闭包：DEn/NEn（uuid 前缀 + 内容键多集）去重、
 *      ILt/SLt/vLt 的 sender-less/labeled/left out/hidden/plain/notice 分类
 *      （依赖 record.mainSends 与 origin.kind）、prompt 兜底改为
 *      new Rp("user",[new ca({type:"text",text:n})],{uuid:void 0}) 消息模型实例。
 *      Rp @186609 / ca @186724 为最小转写（Le → store.StoreSignal）。
 *   ② OLE 分组计数 @278254-278390：Cae 只计 assistant 行 tool_use 且
 *      t.leavesOutHiddenRows && i.hiddenFromChat 跳过；WRt/WLn 增量组续接
 *      （options 参数通道,jRt 调用面仍为单参 OLe(q) @278508,1:1）。
 *
 * 状态字段清单（原始名 → 语义）：
 *   [o,r]  子代理 transcript 文件 {frames, built, record}
 *   [s,a]  读取失败提示（"first" | "later"）
 *   [l,c]  已展开折叠组 key 集合
 *   [d,u]  加载重试计数（uuid 失配 → g.current=true 再取）
 *   [h,p]  快照行（rowsRemoved 变化时冻结显示）
 *   f ref  {removed, drawn} 上一次快照
 *   g ref  失配标志
 *   y ref  {file, removed} 最近一次加载参数
 *
 * hooks 语义：G=useRef B=useState Z=useEffect ut/At=useMemo
 *           ni=useLayoutEffect（渲染期同步写 ref）Dt=useSignals
 *           m/k=createElement me/na=Fragment ju=React.memo
 */

import { Fragment, memo, useEffect, useMemo, useLayoutEffect, useState, useRef, type ReactNode, type Ref } from "react";

declare function useSignals(): void;
import { chatLayout as BtBase } from "../styles";
import { rowsFromFrames, StoreSignal } from "../store";
import type { ChatMessage } from "./MessageRow";
import { ac, d8, Jse, ZIe, YIe } from "./messageMeta";
import Spinner from "./Spinner";

/* 原体 kse/jRt 使用 Bt.spinner，但 07S1Yg 模块无该键（压缩期产物，运行时
   className 为 undefined）——为 1:1 保真在本地扩展并保留 undefined。 */
const Bt = { ...BtBase, spinner: undefined } as typeof BtBase & { spinner?: string };

/* 单行样式模块：DW（DfSQBw —— transcript/rows/notice） */
const DW = {
  transcript: "transcript_DfSQBw",
  rows: "rows_DfSQBw",
  notice: "notice_DfSQBw",
} as const;

/* 待还原子组件/辅助（调用形态 1:1，实现按行号还原） */
// wae → Spinner（./Spinner）已还原（动词轮换 + 翻转动画）

/** zRt @278238 —— 折叠组头样式模块（-a3Vgw；单键，styles.ts 未收录） */
const zRt = { collapsibleToolCallsHeader: "collapsibleToolCallsHeader_-a3Vgw" } as const;

/** Tb @254772 —— heroicons ChevronDown（Nxn，20×20 实心） */
function ChevronDownIcon(): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
    >
      <path
        fillRule="evenodd"
        d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}
/** j1 @254824 —— heroicons ChevronUp（Fxn，20×20 实心） */
function ChevronUpIcon(): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
    >
      <path
        fillRule="evenodd"
        d="M9.47 6.47a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 1 1-1.06 1.06L10 8.06l-3.72 3.72a.75.75 0 0 1-1.06-1.06l4.25-4.25Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** Sae @278239 —— 折叠组头（"Explored" + 工具数 + 展开/收起箭头） */
function Sae({
  isExpanded,
  onToggleExpanded,
  nToolCalls,
  rowRef,
}: {
  isExpanded: boolean;
  onToggleExpanded: () => void;
  nToolCalls: number;
  rowRef?: Ref<HTMLDivElement>;
}): ReactNode {
  return (
    <div
      ref={rowRef}
      className={`${zRt.collapsibleToolCallsHeader} ${Bt.timelineMessage} ${Bt.dotSuccess}`}
      onClick={onToggleExpanded}
    >
      <label>Explored</label>
      <span>{nToolCalls}</span>
      {isExpanded ? <ChevronUpIcon /> : <ChevronDownIcon />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 帧流水线（原 vW / XIe / NLt / OLe / $$ / MW / $Rt / wLt）            */
/*                                                                     */
/* 子代理 transcript 的磁盘帧与主会话帧同构，行构建复用 store 的        */
/* rowsFromFrames（= 原 z8 折叠；XIe 的逐帧 SLt 分类管线在 store.ts,     */
/* 第 44 轮被另一代理占用 → state 回传挂账）。本文件深还原第 43 轮判     */
/* 「简化实现」的两处：                                                 */
/*   ① NLt @273817-273861 —— DEn/NEn 去重 + ILt/SLt/vLt 四分类 +        */
/*      Rp/ca 消息模型 prompt 兜底（连带其依赖闭包逐符号转写）；        */
/*   ② OLE 分组计数 @278254-278390 —— Cae 只计 assistant 行 +            */
/*      leavesOutHiddenRows/hiddenFromChat 跳过 + WRt/WLn 增量组续接    */
/*      （options 参数通道，原体逐字）。                                */
/* 原版 `window.IS_ANT` 分支在发布版恒 false，走 URt 的「逐行成组」      */
/* 路径；ANT 分支代码为 1:1 保真照抄（运行时不可达）。                  */
/* ------------------------------------------------------------------ */

interface BuiltRows {
  rows: NRow[];
  state?: NLtState;
}

type RowLike = {
  type?: string;
  content?: Array<{ content?: { type?: string; id?: string; text?: string } }>;
  uuid?: string;
  parentToolUseId?: string;
  sdkParentToolUseId?: string;
  [k: string]: unknown;
};

/* NLt/OLE 管线的行/块结构（ca 实例与 store 纯对象行都满足） */
interface NBlock {
  type: string;
  text?: unknown;
  thinking?: string;
  id?: string;
  name?: string;
  tool_use_id?: string;
  [k: string]: unknown;
}
interface NRowBlock {
  content: NBlock;
  version?: unknown;
  isPartial?: unknown;
  key?: unknown;
  toolResult?: { value?: unknown };
  [k: string]: unknown;
}
interface NRow {
  type?: unknown;
  uuid?: unknown;
  isSynthetic?: unknown;
  origin?: unknown;
  agentSender?: unknown;
  hiddenFromChat?: unknown;
  timestamp?: unknown;
  createdAt?: unknown;
  content: readonly NRowBlock[];
  [k: string]: unknown;
}
/** 原体 SLt 第三参（XIe 累加器 @273676 {nextSend:0,promptSeen:!1}） */
interface NLtState {
  nextSend?: number;
  promptSeen?: boolean;
  forkFrameSeen?: boolean;
}
/** 原体 NLt record 参（jRt @278486 L = {mainSends, prompt, forked}） */
interface NLtRecord {
  mainSends: unknown[];
  prompt: unknown;
  forked: boolean;
}
/** 原体 OLe options 通道 @278264（WRt 调用面 @304657 {leavesOutHiddenRows:!0}） */
interface OLeOptions {
  leavesOutHiddenRows?: boolean;
}
type OLeGroup = { messages: Array<{ idx: number; msg: NRow }>; toolCallCount: number };

/** @5318701 vW —— 帧序列 → 行（原体 vW = XIe(void 0, frames, record) @273652）。
 * state = XIe 累加器初值 {nextSend:0,promptSeen:!1} @273676；完整 XIe 逐帧
 * SLt 分类（SLt/VIe/fLt/wEn/ALt）在 store 管线内（本代理不可触碰 store.ts）
 * → 此处只保底给 NLt 的 SLt 一个干净累加器。空 mainSends 下与原版逐字等价。 */
function vW(frames: readonly unknown[], record: unknown): BuiltRows {
  return { rows: rowsFromFrames(frames) as unknown as NRow[], state: { nextSend: 0, promptSeen: false } };
}

/** @5318741 XIe —— 增量：在已建好的行后追加新帧（state 沿 @273676 摊开） */
function XIe(built: BuiltRows | undefined, newFrames: readonly unknown[], record: unknown): BuiltRows {
  const base = (built?.rows ?? []) as unknown as ChatMessage[];
  const state: NLtState =
    built === undefined ? { nextSend: 0, promptSeen: false } : { ...(built.state as NLtState | undefined) };
  return { rows: rowsFromFrames(newFrames, base) as unknown as NRow[], state };
}

/* ════════════════════════════════════════════════════════════════════
 * 消息模型（原体 Rp @186609-186723 / ca @186724-186830 最小转写；
 * Le → store.StoreSignal。还原树 store/MessageRow 无类对应物。）
 * ════════════════════════════════════════════════════════════════════ */

/** 原体 Rp 构造 options 解构形参 @186630-186649 */
interface RpOptions {
  uuid?: unknown;
  betaMessageId?: unknown;
  blockIndex?: unknown;
  timestamp?: number;
  createdAt?: unknown;
  parentToolUseId?: unknown;
  isSynthetic?: unknown;
  compactMetadata?: unknown;
  refusalFallbackMetadata?: unknown;
  sdkParentToolUseId?: unknown;
  hiddenFromChat?: boolean;
  origin?: unknown;
  interruptedByShutdown?: boolean;
  notAPrompt?: boolean;
  foldedIntoTurn?: boolean;
  isSynthesizedByLoop?: boolean;
  model?: unknown;
  agentSender?: unknown;
  statusAwayFromPrompt?: boolean;
  commandPlugin?: unknown;
}

/* 原体 Rp @186609-186723 */
class Rp {
  type: string;
  content: ca[];
  parentToolUseId: unknown;
  sdkParentToolUseId: unknown;
  hiddenFromChat: boolean;
  timestamp: number;
  createdAt: unknown;
  uuid: unknown;
  betaMessageId: unknown;
  blockIndex: unknown;
  splitBlockUuid: unknown = void 0;
  isSynthetic: unknown;
  isSynthesizedByLoop: unknown;
  model: unknown;
  origin: unknown;
  interruptedByShutdown: unknown;
  notAPrompt: unknown;
  foldedIntoTurn: unknown;
  agentSender: unknown;
  statusAwayFromPrompt: unknown;
  commandPlugin: unknown;
  compactMetadata: unknown;
  refusalFallbackMetadata: unknown;
  compactSummary: StoreSignal<unknown> = new StoreSignal<unknown>(undefined);
  constructor(
    e: string,
    t: ca[],
    {
      uuid: n,
      betaMessageId: i,
      blockIndex: o,
      timestamp: r = Date.now(),
      createdAt: s,
      parentToolUseId: a,
      isSynthetic: l,
      compactMetadata: c,
      refusalFallbackMetadata: d,
      sdkParentToolUseId: u,
      hiddenFromChat: h = false,
      origin: p,
      interruptedByShutdown: f = false,
      notAPrompt: g = false,
      foldedIntoTurn: y = false,
      isSynthesizedByLoop: b = false,
      model: _,
      agentSender: x,
      statusAwayFromPrompt: w = false,
      commandPlugin: C,
    }: RpOptions,
  ) {
    this.type = e;
    this.uuid = n;
    this.betaMessageId = i;
    this.blockIndex = o;
    this.content = t;
    this.timestamp = r;
    this.createdAt = s;
    this.parentToolUseId = a;
    this.sdkParentToolUseId = u;
    this.hiddenFromChat = h;
    this.isSynthetic = l;
    this.origin = p;
    this.interruptedByShutdown = f;
    this.notAPrompt = g;
    this.foldedIntoTurn = y;
    this.isSynthesizedByLoop = b;
    this.model = _;
    this.agentSender = x;
    this.statusAwayFromPrompt = w;
    this.commandPlugin = C;
    this.compactMetadata = c;
    this.refusalFallbackMetadata = d;
  }
  withCreatedAt(e: unknown): Rp {
    return this.copyWith({ createdAt: e });
  }
  withBlockIndex(e: unknown): Rp {
    return this.copyWith({ blockIndex: e });
  }
  withSplitBlockUuid(e: unknown): Rp {
    return this.copyWith({ splitBlockUuid: e });
  }
  withContent(e: ca[]): Rp {
    return this.copyWith({ content: e });
  }
  copyWith(e: Partial<RpOptions> & { splitBlockUuid?: unknown; content?: ca[] }): Rp {
    return Object.assign(Object.create(Rp.prototype), this, {
      ...e,
      compactSummary: new StoreSignal<unknown>(this.compactSummary.value),
    });
  }
  get isEmpty(): boolean {
    return (
      this.type !== "system" &&
      this.type !== "meta" &&
      this.type !== "compact" &&
      this.type !== "refusal_fallback" &&
      (this.content.length === 0 ||
        this.content.every((e) => e.content.type === "tool_result") ||
        this.content.every((e) => e.content.type === "tool_use" && (e as unknown as { isPartial: boolean }).isPartial) ||
        this.content.every((e) => e.content.type === "text" && Hd(e.content as { text: string })))
    );
  }
}

/* 原体 ca @186724-186830 */
class ca {
  content: NBlock;
  partial: boolean;
  narrationHint: unknown;
  key: unknown;
  toolResultSignal: StoreSignal<unknown> = new StoreSignal<unknown>(undefined);
  progressSignal: StoreSignal<unknown[]> = new StoreSignal<unknown[]>([]);
  questionReplaySignal: StoreSignal<unknown> = new StoreSignal<unknown>(undefined);
  resultInterruptedByShutdown = false;
  resultToolDenialUnanswered: unknown = void 0;
  resultToolUseResult: unknown = void 0;
  revision = 0;
  endTime: number | null = null;
  startTime: number | null = null;
  lastModifiedTime = Date.now();
  constructor(e: NBlock, t = false, n?: unknown, i = Math.random()) {
    this.content = e;
    this.partial = t;
    this.narrationHint = n;
    this.key = i;
    if (this.partial) this.startTime = Date.now();
  }
  get toolResult(): StoreSignal<unknown> {
    return this.toolResultSignal;
  }
  get toolResultInterruptedByShutdown(): boolean {
    return this.resultInterruptedByShutdown;
  }
  get toolResultDenialUnanswered(): unknown {
    return this.resultToolDenialUnanswered;
  }
  get toolUseResult(): unknown {
    return this.resultToolUseResult;
  }
  get questionReplay(): StoreSignal<unknown> {
    return this.questionReplaySignal;
  }
  setQuestionReplay(e: unknown): void {
    this.questionReplaySignal.value = e;
    this.lastModifiedTime = Date.now();
    this.revision++;
  }
  get progress(): StoreSignal<unknown[]> {
    return this.progressSignal;
  }
  addProgress(_e: unknown): void {}
  get version(): number {
    return this.revision;
  }
  get isPartial(): boolean {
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
  adoptTimingFrom(e: { startTime: number | null; endTime: number | null; lastModifiedTime: number }): void {
    this.startTime = e.startTime;
    this.endTime = e.endTime ?? (e.startTime !== null ? e.lastModifiedTime : null);
  }
  get durationMillis(): number | null {
    if (!this.startTime) return null;
    if (this.endTime) return this.endTime - this.startTime;
    return Date.now() - this.startTime;
  }
  setToolResult(
    e: unknown,
    {
      interruptedByShutdown: t = false,
      toolDenialUnanswered: n = void 0,
      toolUseResult: i = void 0,
    }: { interruptedByShutdown?: boolean; toolDenialUnanswered?: unknown; toolUseResult?: unknown } = {},
  ): void {
    this.resultInterruptedByShutdown = t;
    this.resultToolDenialUnanswered = n;
    this.resultToolUseResult = i;
    this.toolResultSignal.value = e;
    this.lastModifiedTime = Date.now();
    this.revision++;
  }
  clearToolResult(): void {
    this.resultInterruptedByShutdown = false;
    this.resultToolUseResult = void 0;
    this.toolResultSignal.value = void 0;
    this.lastModifiedTime = Date.now();
    this.revision++;
  }
}

/* ════════════════════════════════════════════════════════════════════
 * NLt 依赖闭包（原体逐符号转写；锚点逐一标注）
 * ════════════════════════════════════════════════════════════════════ */

/* 原体常量（各锚点见行注） */
var KHe = "(no content)"; // @186009
var KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g; // @178733
var Ghe = "Your directive: "; // @186103
var Uk = "fork-boilerplate"; // @186102
var E0 = "Agent"; // @186342
var dj = ["image/jpeg", "image/png", "image/gif", "image/webp"]; // @190355
var xLt = 24; // @273366
var KIe = "the main agent",
  CLt = KIe, // @273377-273378
  GIe = new WeakSet<object>(), // @273379（ALt 写入位在 store 管线内,本文件只读）
  hLt = null as { FORK_WORKFLOW_EXCEPTION: string } | null, // @273380
  gEn = ["", ...(hLt === null ? [] : [hLt.FORK_WORKFLOW_EXCEPTION])]; // @273381
var q$t = "The coordinator sent a message", // @186917
  ape = `${q$t} while you were working:
`, // @186918
  lpe = `

Address this before completing your current task.`; // @186920
/* 原体 Kk @187454-187457（messageMeta.ts 内有同体副本但未导出） */
var Kk = {
  "[Request interrupted by user]": "Interrupted",
  "[Request interrupted by user for tool use]": "Tool interrupted",
};
/* 原体 Xse @273513（messageMeta 有副本未导出） */
var Xse = `<${Uk}>`;
/* 原体 cc-memory 正则 @273321-273347（bW 依赖；pEn/n1s 不在本闭包,未转写） */
var lLt = [
    "cc-memory",
    "cc_memory",
    "ccmemory",
    "CC-MEMORY",
    "CC_MEMORY",
    "CCMEMORY",
  ],
  cLt = `(?:${lLt.join("|")})`,
  dLt = "[^>]{0,1024}",
  fEn = new RegExp(`</?${cLt}(?=[\\s/>])${dLt}>`, "g");
var LEn = 64, // @273627
  TEn = '"[nested too deeply to show]"'; // @273628
var bLt = new WeakMap<object, { key: string; row: Rp }>(); // @273863
var RLt = new WeakMap<object, object>(); // @273637（ALt 写入位在 store 管线内）
var _Lt = new WeakMap<object, { versions: unknown[]; keys: unknown[] }>(); // @273965
var qIe = new WeakMap<object, unknown[]>(); // @273991
var yLt = 0; // @274010

/** 原体 Hd @186494-186496 —— 空文本判定（KHe="(no content)"） */
function Hd(e: { text: string }): boolean {
  return !e.text?.trim() || e.text.trim() === KHe;
}
/** 原体 bW @273349-273352 —— 剥离 cc-memory 伪标签 */
function bW(e: string): string {
  return e.replace(fEn, "");
}
/** 原体 Ay @178750-178767 —— 结构遍历做字符串替换 */
function Ay(e: unknown, t: (s: string) => string, n = false): unknown {
  if (typeof e === "string") return t(e);
  if (Array.isArray(e)) return e.map((i) => Ay(i, t, n));
  if (e !== null && typeof e === "object") {
    const i: Record<string, unknown> = {};
    for (const [o, r] of Object.entries(e))
      Object.defineProperty(i, n ? t(o) : o, {
        value: Ay(r, t, n),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return i;
  }
  return e;
}
/** 原体 Lt @178734-178742 —— 清除 bidi 控制符（\\u 转义） */
function Lt(e: unknown): unknown {
  return Ay(e, (t) =>
    t.replace(KWt, (n) => `\\u${(n.codePointAt(0) as number).toString(16).toUpperCase().padStart(4, "0")}`),
  );
}
/** 原体 KWe @186921-186928 —— 剥离 coordinator 包裹语 */
function KWe(e: string): string | undefined {
  return e.length >= ape.length + lpe.length && e.startsWith(ape) && e.endsWith(lpe)
    ? e.slice(ape.length, e.length - lpe.length)
    : void 0;
}
/** 原体 mEn @273337-273366 —— fork 样板全文（E0="Agent"、Ghe 前缀） */
function mEn(e: string, t: string): string {
  return `<${Uk}>
You are a worker fork. The transcript above is the parent's history — inherited reference, not your situation. You are NOT a continuation of that agent. Execute ONE directive, then stop.

Hard rules:
- Do NOT spawn subagents with the ${E0} tool. The "default to forking" guidance is for the parent; you ARE the fork, execute directly.${t}
- One shot: report once and stop. No follow-up questions, no proposed next steps, no waiting for the user.

Guidelines (your directive may override any of these):
- Stay in scope. Other forks may be handling adjacent work; if you spot something outside your directive, note it in a sentence and move on.
- Open with one line restating your task, so the parent can spot scope drift at a glance.
- Be concise — as short as the answer allows, no shorter. Plain text, no preamble, no meta-commentary.
- If you committed changes, list the paths and commit hashes in your report.
</${Uk}>

${Ghe}${e}`;
}
/** 原体 uLt @273368-273375 —— 按样板变体回提 directive */
function uLt(e: unknown, t: readonly string[]): string | undefined {
  const n = `</${Uk}>

${Ghe}`,
    i = (e as string).indexOf(n);
  if (i === -1) return;
  const o = (e as string).slice(i + n.length);
  return t.some((r) => e === mEn(o, r)) ? o : void 0;
}
/** 原体 bEn @273392-273402 —— prompt 等价/fork directive 回提 */
function bEn(e: string, t: { prompt: unknown; forked: boolean }): string | undefined {
  const n = Lt(e),
    i = Lt(t.prompt);
  if (n === i) return e;
  return t.forked && uLt(n, gEn) === i ? (t.prompt as string) : void 0;
}
/** 原体 V7 @273629-273635 —— JSON 字符串化（循环结构兜底 jIe） */
function V7(e: unknown): string {
  try {
    return JSON.stringify(e) ?? String(e);
  } catch {
    return jIe(e, 0);
  }
}
/** 原体 jIe @273637-273647 —— 手写深度序列化（深度上限 LEn=64） */
function jIe(e: unknown, t: number): string {
  if (typeof e !== "object" || e === null) return JSON.stringify(e) ?? "null";
  if (t >= LEn) return TEn;
  if (Array.isArray(e)) return `[${e.map((i) => jIe(i, t + 1)).join(",")}]`;
  return `{${Object.entries(e)
    .map(([i, o]) => `${JSON.stringify(i)}:${jIe(o, t + 1)}`)
    .join(",")}}`;
}
/** 原体 _En @273464-273471 */
function _En(e: unknown): e is NBlock {
  return (
    typeof e === "object" &&
    e !== null &&
    "type" in e &&
    (e as NBlock).type === "text" &&
    "text" in e &&
    typeof (e as NBlock).text === "string"
  );
}
/** 原体 yEn @273472-273494 —— base64 图片块判定（ELt 媒体类型集） */
var ELt = new Set(dj); // @273495
function yEn(e: unknown): e is NBlock {
  if (
    typeof e !== "object" ||
    e === null ||
    !("type" in e) ||
    (e as NBlock).type !== "image" ||
    !("source" in e) ||
    typeof (e as { source?: unknown }).source !== "object" ||
    (e as { source?: unknown }).source === null
  )
    return false;
  const { source: t } = e as { source: unknown };
  return (
    "type" in (t as object) &&
    (t as NBlock).type === "base64" &&
    "media_type" in (t as object) &&
    typeof (t as { media_type?: unknown }).media_type === "string" &&
    ELt.has((t as { media_type: string }).media_type) &&
    "data" in (t as object) &&
    typeof (t as { data?: unknown }).data === "string"
  );
}
/** 原体 kLt @273450-273463 —— blocks → (line, images) */
function kLt(e: readonly NBlock[]): { line: string; images: NBlock[] } {
  const t: string[] = [],
    n: NBlock[] = [];
  for (const i of e)
    if (_En(i)) t.push(i.text as string);
    else if (yEn(i)) n.push(i);
    else t.push(V7(i));
  return {
    line: t.join(`
`),
    images: n,
  };
}
/** 原体 ILt @273496-273500 —— 滤 tool_result/空文本 */
function ILt(e: readonly NBlock[]): NBlock[] {
  return e.filter(
    (t) =>
      t.type !== "tool_result" &&
      !(
        t.type === "text" &&
        (typeof t.text !== "string" || (t.text as string).trim() === "")
      ),
  );
}
/** 原体 JIe @274003-274009 —— 键序归一 JSON key（yLt 冲突计数） */
function JIe(e: unknown): unknown {
  try {
    return JSON.stringify(e, (t, n) =>
      typeof n === "object" && n !== null && !Array.isArray(n)
        ? Object.fromEntries(
            Object.entries(n).sort(([i], [o]) => (i < o ? -1 : i > o ? 1 : 0)),
          )
        : n,
    );
  } catch {
    return ((yLt += 1), `\x00unkeyable ${yLt}`);
  }
}
/** 原体 MEn @273995-274001 —— assistant 键：text/thinking 先剥 cc-memory */
function MEn(e: NBlock): unknown {
  const t = e,
    n =
      t?.type === "text" && typeof t.text === "string"
        ? { ...t, text: bW(t.text) }
        : t?.type === "thinking" && typeof t.thinking === "string"
          ? { ...t, thinking: bW(t.thinking) }
          : e;
  return JIe(n);
}
/** 原体 PLt @273977-273981 —— 非 Hd 空文本的裸块序列 */
function PLt(e: NRow): NBlock[] {
  return e.content
    .map((t) => t.content)
    .filter((t) => t.type !== "text" || (typeof t.text === "string" && !Hd(t as { text: string })));
}
/** 原体 QIe @273984-273990 —— 行内容键序列（assistant 走 MEn） */
function QIe(e: NRow): unknown[] {
  let t = qIe.get(e);
  if (t === void 0) {
    const n = e.type === "assistant" ? MEn : JIe;
    t = PLt(e).map((i) => n(i));
    qIe.set(e, t);
  }
  return t;
}
/** 原体 MLt @273953-273964 —— 行内容键（按 versions 缓存） */
function MLt(e: NRow): unknown[] {
  const t = e.content.map((o) => o.version),
    n = _Lt.get(e);
  if (n && n.versions.length === t.length && n.versions.every((o, r) => o === t[r])) return n.keys;
  const i = PLt(e).map((o) => JIe(o));
  _Lt.set(e, { versions: t, keys: i });
  return i;
}
/** 原体 DEn @273918-273947 —— live 行对 built 行的 uuid 前缀+内容多集去重 */
function DEn(e: readonly NRow[], t: NRow, n: Set<NRow>, i: Map<object, Map<unknown, number>>): NRow[] {
  const o = t.uuid;
  if (typeof o !== "string" || GIe.has(t)) return [];
  const r = o.slice(0, xLt),
    s = RLt.get(t) ?? t;
  let a = i.get(s);
  return e.filter((l) => {
    if (
      n.has(l) ||
      l.type !== t.type ||
      (t.isSynthetic === true && l.isSynthetic !== true) ||
      typeof l.uuid !== "string" ||
      (l.uuid !== o && !l.uuid.startsWith(r))
    )
      return false;
    const c = MLt(l);
    if (a === void 0) {
      a = new Map();
      for (const u of QIe(t)) a.set(u, (a.get(u) ?? 0) + 1);
    }
    const d = new Map(a);
    for (const u of c) {
      const h = d.get(u) ?? 0;
      if (h === 0) return false;
      d.set(u, h - 1);
    }
    if (c.length === 0) return false;
    a = d;
    i.set(s, d);
    return true;
  });
}
/** 原体 NEn @273948-273952 —— 匹配行键序列与 built 行完全一致 */
function NEn(e: NRow, t: readonly NRow[]): boolean {
  const n = t.flatMap(MLt),
    i = QIe(e);
  return n.length === i.length && n.every((o, r) => o === i[r]);
}
/** 原体 Zse @273904-273909 —— bLt WeakMap 行重建缓存 */
function Zse(e: object, t: string, n: () => Rp): Rp {
  const i = bLt.get(e);
  if (i?.key === t) return i.row;
  const o = n();
  bLt.set(e, { key: t, row: o });
  return o;
}
/** 原体 Yse @273910-273917 —— user 行重建工厂 */
function Yse(e: NRow, t: ca[], n: Partial<RpOptions> = {}): Rp {
  return new Rp("user", t, {
    uuid: e.uuid,
    timestamp: e.timestamp as number | undefined,
    createdAt: e.createdAt,
    ...n,
  });
}
/** 原体 SLt 判定返回形（@273404-273449 switch 消费面） */
type SLtResult =
  | { kind: "sender-less"; blocks: NBlock[]; forkFrame?: boolean }
  | { kind: "labeled"; text: string }
  | { kind: "left out" }
  | { kind: "hidden" }
  | { kind: "plain"; blocks: NBlock[] }
  | { kind: "notice"; blocks: NBlock[] };
/** 原体 SLt @273404-273449 —— sender-less/labeled/left out/hidden/plain/notice 分类 */
function SLt(
  e: { queued: boolean; stamped: boolean; origin: unknown; rest: NBlock[] },
  t: NLtRecord,
  n: NLtState,
): SLtResult {
  const { queued: i, stamped: o, origin: r, rest: s } = e,
    a = s.length === 1 && s[0]?.type === "text" ? (s[0].text as string) : void 0;
  if (s.some((h) => h.type === "text" && d8(h.text as string) !== null))
    return { kind: "sender-less", blocks: s };
  const rObj = r as { kind?: string; plugin?: unknown } | undefined;
  if (rObj?.kind === "coordinator" && !("plugin" in rObj && rObj.plugin !== void 0)) {
    const h = a === void 0 ? void 0 : i ? a : KWe(a),
      p = h === void 0 ? -1 : t.mainSends.indexOf(h, n.nextSend);
    if (h !== void 0 && p !== -1) {
      n.nextSend = p + 1;
      return { kind: "labeled", text: h };
    }
    return {
      kind: "sender-less",
      blocks: h === void 0 ? s : [{ type: "text", text: h }],
    };
  }
  const l = rObj?.kind === "human";
  if (o && !l) return i ? { kind: "left out" } : { kind: "hidden" };
  if (!l && a !== void 0 && Object.hasOwn(Kk, a)) return { kind: "plain", blocks: s };
  const c = l || a === void 0 ? null : ac({ type: "text", text: a });
  if (c?.type === "taskNotification" && (c as { notification: { summary: string } }).notification.summary !== "")
    return { kind: "notice", blocks: s };
  const d =
    !l && !n.promptSeen && t.prompt !== void 0 && a !== void 0
      ? bEn(a, { prompt: t.prompt, forked: t.forked })
      : void 0;
  if (d !== void 0) {
    n.promptSeen = true;
    return { kind: "plain", blocks: [{ type: "text", text: d }] };
  }
  const u =
    t.forked && !l && !n.promptSeen && n.forkFrameSeen !== true && a?.startsWith(Xse) === true;
  if (u) n.forkFrameSeen = true;
  return { kind: "sender-less", blocks: s, forkFrame: u };
}
/** 原体 vLt @273864-273902 —— 分类 → 行重建（left out 丢弃/hidden 原样） */
function vLt(e: NRow, t: SLtResult): Rp | NRow | undefined {
  switch (t.kind) {
    case "left out":
      return;
    case "hidden":
      return e;
    case "labeled":
      return Zse(e, `labeled:${t.text}`, () =>
        Yse(e, [new ca({ type: "text", text: t.text })], {
          agentSender: CLt,
          origin: e.origin,
        }),
      );
    case "sender-less":
      return Zse(e, t.forkFrame === true ? "sender-less:fork" : t.kind, () => {
        const { line: n, images: i } = kLt(t.blocks),
          o = Yse(e, [
            new ca({ type: "text", text: n }),
            ...i.map((r) => new ca(r)),
          ]);
        Jse.add(o);
        if (t.forkFrame === true) ZIe.add(o);
        return o;
      });
    case "plain":
      return Zse(e, t.kind, () =>
        Yse(
          e,
          t.blocks.map((n) => new ca(n)),
        ),
      );
    case "notice":
      return Zse(e, t.kind, () => {
        const n = Yse(
          e,
          t.blocks.map((i) => new ca(i)),
        );
        YIe.add(n);
        return n;
      });
    default:
      return;
  }
}
/** 原体 NLt @273817-273861 —— 磁盘行 + 实时行合并（DEn/NEn 去重、ILt/SLt/vLt
 * 四分类、Rp("user",[ca(text)],{uuid:void 0}) prompt 兜底） */
function NLt({
  built: e,
  live: t,
  prompt: n,
  record: i,
  state: o,
}: {
  built: readonly NRow[];
  live: readonly NRow[];
  prompt: unknown;
  record: NLtRecord;
  state: NLtState | undefined;
}): Array<NRow | Rp> {
  const r = new Set<NRow>(),
    s = new Map<object, Map<unknown, number>>(),
    a: Array<NRow | Rp> = [];
  for (const c of e) {
    const d = DEn(t, c, r, s);
    for (const u of d) r.add(u);
    if (c.type === "assistant" && d.length > 0 && NEn(c, d)) a.push(...d);
    else a.push(c);
  }
  const l: NLtState = { ...o };
  for (const c of t) {
    if (r.has(c)) continue;
    if (c.type !== "user") {
      a.push(c);
      continue;
    }
    const d = c.content.map(({ content: f }) => f),
      u = ILt(d);
    if (u.length === 0) {
      const f = d.filter((g) => g.type === "tool_result");
      if (f.length === d.length) a.push(c);
      else if (f.length > 0) {
        const p = vLt(c, { kind: "plain", blocks: f });
        if (p !== void 0) a.push(p);
      }
      continue;
    }
    const h = SLt(
        {
          queued: false,
          stamped: c.isSynthetic === true,
          origin: c.origin,
          rest: u,
        },
        i,
        l,
      ),
      p = vLt(c, h);
    if (p) a.push(p);
  }
  if (a.length === 0 && n !== void 0 && n !== "")
    a.push(
      new Rp("user", [new ca({ type: "text", text: n as string })], { uuid: void 0 }),
    );
  return a;
}

/* ════════════════════════════════════════════════════════════════════
 * OLE 分组管线（原体 WRt/OLe/WLn/URt @278254-278318、VRt/ULn/VLn @278320-278349、
 * $Ln/jLn @278351-278357、HRt @278359-278378、Cae @278380-278390；ANT 分支依赖
 * F5 @266601 及其 CEt/dse/I7n/FEe/E7n @266516-266598 一并转写）
 * ════════════════════════════════════════════════════════════════════ */

/** window.IS_ANT —— 发布版恒 false（1:1 保留分支,运行时走非 ANT 路径） */
function isAntWindow(): boolean {
  return (window as unknown as { IS_ANT?: boolean }).IS_ANT === true;
}

/** 原体 sW @269119-269121 */
function sW(e: string): boolean {
  return e.startsWith("mcp__");
}
/** 原体 $Ln @278351 + jLn @278353-278357 —— mcp 工具名 read 族判定 */
var $Ln = ["read", "get", "list", "search", "fetch"];
function jLn(e: string): boolean {
  if (!sW(e)) return false;
  const t = e.toLowerCase();
  return $Ln.some((n) => t.includes(n));
}
/** 原体 HRt @278359-278378 —— ANT 分组的「可折叠块」判定 */
function HRt(e: NRowBlock): boolean {
  const c = e.content;
  if (c.type === "thinking" || c.type === "text" || c.type === "redacted_thinking") return true;
  if (c.type === "tool_use") {
    const t = c.name as string;
    if (
      new Set(["Read", "Grep", "Search", "TodoWrite", "Glob", "ReadCoalesced"]).has(t)
    )
      return true;
    if (jLn(t)) return true;
    return false;
  }
  if (c.type === "tool_result") {
    if ((e.toolResult as { value?: { is_error?: unknown } } | undefined)?.value?.is_error)
      return false;
    return true;
  }
  return false;
}
/* 原体 E7n @266516 / FEe @266518 / I7n @266530 / dse @266564 / _Et @266572 /
   L7n,T7n,R7n,yEt @266578-266581 / CEt @266584 / zEe @266600 —— F5 依赖链 */
var E7n = new TextDecoder("utf-8", { ignoreBOM: true });
function FEe(e: Uint8Array, t: number): { value: number; next: number } | undefined {
  let n = 0,
    i = 1;
  for (let o = 0; o < 10; o++) {
    const r = t + o;
    if (r >= e.length) return;
    const s = e[r];
    n += (s & 127) * i;
    if ((s & 128) === 0) return { value: n, next: r + 1 };
    i *= 128;
  }
  return;
}
function I7n(
  e: Uint8Array,
  t: { onVarint?: (field: number, value: number) => void; onBytes?: (field: number, bytes: Uint8Array) => void },
): boolean {
  let n = 0;
  while (n < e.length) {
    const i = FEe(e, n);
    if (i === void 0) return false;
    const o = i.value & 7,
      r = Math.floor(i.value / 8);
    n = i.next;
    switch (o) {
      case 0: {
        const s = FEe(e, n);
        if (s === void 0) return false;
        n = s.next;
        t.onVarint?.(r, s.value);
        break;
      }
      case 1:
        if (n + 8 > e.length) return false;
        n += 8;
        break;
      case 2: {
        const s = FEe(e, n);
        if (s === void 0 || s.value > e.length - s.next) return false;
        n = s.next + s.value;
        t.onBytes?.(r, e.subarray(s.next, n));
        break;
      }
      case 5:
        if (n + 4 > e.length) return false;
        n += 4;
        break;
      default:
        return false;
    }
  }
  return true;
}
function dse(e: Uint8Array, t: number): Uint8Array | undefined {
  let n: Uint8Array | undefined;
  return I7n(e, {
    onBytes(o, r) {
      if (o === t) n = r;
    },
  })
    ? n
    : void 0;
}
function _Et(e: Uint8Array, t: number): string | undefined {
  const n = dse(e, t);
  return n === void 0 ? void 0 : E7n.decode(n);
}
var L7n = 2,
  T7n = 1,
  R7n = 8,
  yEt = "narration";
function CEt(e: string): string | undefined {
  let t: string;
  try {
    t = atob(e);
  } catch {
    return;
  }
  const n = new Uint8Array(t.length);
  for (let r = 0; r < t.length; r++) n[r] = t.charCodeAt(r);
  const i = dse(n, L7n);
  if (i === void 0) return;
  const o = dse(i, T7n);
  if (o === void 0) return;
  return _Et(o, R7n);
}
var zEe = new WeakMap<object, string | undefined>();
/** 原体 F5 @266601-266610 —— thinking 签名 → narration 判定 */
function F5(e: { thinking?: string; signature?: string }): boolean {
  if (!e.thinking?.trim() || !e.signature) return false;
  let t: string | undefined;
  if (zEe.has(e)) t = zEe.get(e);
  else {
    t = CEt(e.signature);
    zEe.set(e, t);
  }
  return t === yEt;
}
/** 原体 VLn @278347-278349 */
function VLn(e: NRowBlock): boolean {
  return e.content.type === "thinking" && F5(e.content as { thinking?: string; signature?: string });
}
/** 原体 VRt @278320-278327 —— 非纯 tool_result 的 user 行 */
function VRt(e: unknown): boolean {
  if (!e) return false;
  if ((e as NRow).type !== "user") return false;
  return !(e as NRow).content.every((n) => n.content.type === "tool_result");
}
/** 原体 ULn @278329-278345 —— ANT 分组可折叠判定 */
function ULn(e: NRow, t: OLeOptions): boolean {
  if (VRt(e)) return false;
  if (t.leavesOutHiddenRows && e.hiddenFromChat) return true;
  if (e.type === "assistant") {
    if ((e.content as readonly NRowBlock[]).some((i) => i.content.type === "text" || VLn(i)))
      return false;
    return (e.content as readonly NRowBlock[]).every(HRt);
  }
  if (e.type === "user") return (e.content as readonly NRowBlock[]).every(HRt);
  return false;
}
/** 原体 Cae @278380-278390 —— 分组计数：只计 assistant 行的 tool_use,
 * 且 t.leavesOutHiddenRows && i.hiddenFromChat 跳过 */
function Cae(e: readonly NRow[], t: OLeOptions): number {
  let n = 0;
  for (const i of e) {
    if (t.leavesOutHiddenRows && i.hiddenFromChat) continue;
    if (i.type === "assistant") {
      for (const o of i.content) if (o.content.type === "tool_use") n++;
    }
  }
  return n;
}
/** 原体 URt @278289-278318 —— 区间成组（ANT 分支含组内计数分拆规则） */
function URt(e: readonly NRow[], t: number, n: number, i: OLeOptions): OLeGroup[] {
  if (!isAntWindow()) {
    const s: OLeGroup[] = [];
    for (let a = t; a < n; a++) {
      const l = e[a];
      s.push({ messages: [{ idx: a, msg: l }], toolCallCount: Cae([l], i) });
    }
    return s;
  }
  const o: Array<{ messages: Array<{ idx: number; msg: NRow }> }> = [];
  let r: { messages: Array<{ idx: number; msg: NRow }> } | null = null;
  for (let s = t; s < n; s++) {
    const a = e[s];
    if (ULn(a, i)) {
      if (!r) {
        r = { messages: [] };
        o.push(r);
      }
      r.messages.push({ idx: s, msg: a });
    } else {
      r = null;
      o.push({ messages: [{ idx: s, msg: a }] });
    }
  }
  return o.flatMap((s) => {
    if (s.messages.length === 0) return [];
    const a = Cae(
      s.messages.map((l) => l.msg),
      i,
    );
    if (s.messages.length > 1 && a <= 1)
      return s.messages.map((l) => ({
        messages: [l],
        toolCallCount: Cae([l.msg], i),
      }));
    return [{ messages: s.messages, toolCallCount: a }];
  });
}
/** 原体 OLe @278264-278266 —— 全量成组（options 通道） */
function OLe(e: readonly NRow[], t: OLeOptions = {}): OLeGroup[] {
  return URt(e, 0, e.length, t);
}
/** 原体 WLn @278268-278287 —— 增量组续接（ANT 分支按 VRt 回扫截断） */
function WLn(e: readonly NRow[], t: readonly OLeGroup[], n: OLeOptions): OLeGroup[] {
  if (e.length === 0) return [];
  if (!isAntWindow()) {
    const a = t.length > 0 ? t[t.length - 1].messages[0].idx + 1 : 0,
      l: OLeGroup[] = [];
    for (let c = a; c < e.length; c++) {
      const d = e[c];
      l.push({ messages: [{ idx: c, msg: d }], toolCallCount: Cae([d], n) });
    }
    return [...t, ...l];
  }
  const i = t.at(-1)?.messages.at(-1)?.idx ?? -1;
  let o = 0;
  for (let a = i; a >= 0; a--)
    if (VRt(e[a])) {
      o = a + 1;
      break;
    }
  const r: OLeGroup[] = [];
  for (const a of t)
    if (a.messages[a.messages.length - 1].idx < o) r.push(a);
    else break;
  const s = URt(e, o, e.length, n);
  return [...r, ...s];
}
/** 原体 WRt @278254-278262 —— 前缀一致则增量续接,否则全量重算 */
function WRt(
  e: readonly NRow[],
  t: { messages: readonly NRow[]; groups: readonly OLeGroup[] },
  n: OLeOptions = {},
): OLeGroup[] {
  return t.messages.length > 0 &&
    e.length > t.messages.length &&
    t.messages.every((o, r) => e[r] === o)
    ? WLn(e, t.groups, n)
    : OLe(e, n);
}

/** @3631050 $$ —— 行 uuid 索引（重复则加 #n，仍冲突则追加 #） */
function $$(rows: readonly RowLike[]): string[] {
  const counts = new Map<string, number>();
  const used = new Set<string>();
  return rows.map((row) => {
    const base = String(row.uuid ?? row.type ?? "row");
    const seen = (counts.get(base) ?? 0) + 1;
    counts.set(base, seen);
    let key = seen === 1 ? base : `${base}#${seen}`;
    while (used.has(key)) key += "#";
    used.add(key);
    return key;
  });
}

/** @5404081 MW —— 折叠组 key */
function MW(group: { messages: Array<{ idx: number }> }, keys: readonly string[]): string {
  return `${group.messages.length > 1 ? "group" : "single"}-${keys[group.messages[0]?.idx ?? 0]}`;
}

/** @5409748 $Rt —— 帧去重 key */
function $Rt(frame: unknown): string {
  try {
    return JSON.stringify(frame);
  } catch {
    return "";
  }
}

/** @5313572 wLt —— 主代理投递给该子代理的消息 */
function wLt(calls: readonly unknown[], target: { taskId: string; toolUseId?: string }): unknown[] {
  const delivered: unknown[] = [];
  const nameToId = new Map<string, string>();
  for (const call of calls as Array<{ tool?: string; name?: string; id?: string; delivered?: boolean; to?: string; message?: unknown }>) {
    if (call.tool === "agent") {
      if (call.name !== undefined && call.id !== undefined) nameToId.set(call.name, call.id);
      continue;
    }
    if (call.delivered === true && (call.to === target.taskId || (target.toolUseId !== undefined && nameToId.get(call.to ?? "") === target.toolUseId))) {
      delivered.push(call.message);
    }
  }
  return delivered;
}

/** @5312347 I0 —— 该子代理占据的行归属 id 集 */
function I0(agent: { toolUseId?: string; wakeToolUseIds?: string[] }): string[] {
  return agent.toolUseId === undefined ? (agent.wakeToolUseIds ?? []) : [agent.toolUseId, ...(agent.wakeToolUseIds ?? [])];
}

/** @5325131 eae —— 只留属于这些 tool_use 的行 */
function eae(messages: readonly RowLike[], ids: readonly string[]): RowLike[] {
  if (ids.length === 0) return [];
  return messages.filter((row) => {
    const id = rowId(row);
    return id !== undefined && ids.includes(id);
  });
}

function rowId(row: RowLike): string | undefined {
  // 原体 lv @186496-186498:return e.sdkParentToolUseId ?? e.parentToolUseId —— sdk 优先
  const parent = row.sdkParentToolUseId ?? row.parentToolUseId;
  if (typeof parent === "string") return parent;
  for (const block of row.content ?? []) if (block.content?.type === "tool_use" && block.content.id !== undefined) return block.content.id;
  return undefined;
}

/** @5399410 MRt —— subagent 类型名归一（判 fork 用） */
function MRt(type: string): string {
  return type.normalize("NFKC").toLowerCase().replace(/[\p{White_Space}\p{Pd}_]+/gu, "");
}

/** 原常量 tpe：fork 型子代理的类型名归一值 */
const tpe = "fork";

/* ------------------------------------------------------------------ */
/* 类型                                                                 */
/* ------------------------------------------------------------------ */

interface SubagentSessionLike {
  messages: { value: unknown };
  mainAgentCalls: { value: unknown };
  permissionMode: { value: string };
  status: { value: string };
  config: { value?: { spinnerVerbsConfig?: unknown; claudeSettings?: { effective?: { prefersReducedMotion?: boolean } } } };
  busy: { value: boolean };
  getSubagentTranscript: (
    taskId: string,
    since?: { count: number; uuid: string },
  ) => Promise<{ frames: unknown[]; from?: number }>;
  [k: string]: unknown;
}

interface AgentInfo {
  taskId: string;
  toolUseId?: string;
  subagentType?: string;
  prompt: unknown;
  rowsRemoved?: number;
  [k: string]: unknown;
}

export interface SubagentTranscriptProps {
  session: SubagentSessionLike;
  agent: AgentInfo;
  running: boolean;
  /** 行渲染回调：原为 _Ft 传入的 renderRow（msg, extras, {readOnly, busy}） */
  renderRow: (msg: unknown, extras: unknown, opts: { readOnly: boolean; busy: boolean }) => ReactNode;
}

/* ------------------------------------------------------------------ */
/* jRt @278384 —— 子代理 transcript                                     */
/* ------------------------------------------------------------------ */

export function SubagentTranscript({ session, agent, running, renderRow }: SubagentTranscriptProps) {
  useSignals();
  const [file, setFile] = useState<{ frames: unknown[]; built: unknown; record: unknown } | undefined>(undefined);
  const [loadError, setLoadError] = useState<"first" | "later" | undefined>(undefined);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [reloadTick, setReloadTick] = useState(0);
  const [snapshot, setSnapshot] = useState<unknown>(undefined);
  const snapshotRef = useRef({ removed: agent.rowsRemoved ?? 0, drawn: undefined as unknown });
  const mismatchRef = useRef(false);
  const lastLoadRef = useRef<{ file: { frames: unknown[]; built: unknown; record: unknown } | undefined; record: unknown; removed: number }>({ file: undefined, record: undefined, removed: agent.rowsRemoved ?? 0 });

  // 子代理 transcript 加载：增量续传；uuid 失配触发一次性重取
  useEffect(() => {
    let cancelled = false;
    const frames = lastLoadRef.current.file?.frames as Array<{ uuid?: string }> | undefined;
    const lastFrame = frames?.at(-1);
    const since =
      reloadTick > 0 && !mismatchRef.current && frames !== undefined && typeof lastFrame?.uuid === "string"
        ? { count: frames.length, uuid: lastFrame.uuid }
        : undefined;
    const prevRemoved = lastLoadRef.current.removed;
    const dispose = session
      .getSubagentTranscript(agent.taskId, since)
      .then(
        ({ frames: newFrames, from }) => {
          if (cancelled) return;
          const { file: prevFile, record: prevRecord } = lastLoadRef.current;
          if (
            from !== undefined &&
            since !== undefined &&
            prevFile !== undefined &&
            from !== prevFile.frames.length
          ) {
            // 服务端帧数与本地不符 → 失配，重取
            mismatchRef.current = true;
            setReloadTick((t) => t + 1);
            return;
          }
          if (prevFile === undefined) {
            setFile({ frames: newFrames, built: vW(newFrames, prevRecord), record: prevRecord });
          } else {
            const existing = new Set(prevFile.frames.map((f) => $Rt(f)));
            const fresh =
              from !== undefined && since !== undefined
                ? newFrames
                : newFrames.filter((f) => !existing.has($Rt(f)));
            setFile({
              frames: [...prevFile.frames, ...fresh],
              built: XIe((prevFile.record === prevRecord ? prevFile.built : vW(prevFile.frames, prevRecord)) as BuiltRows, fresh, prevRecord),
              record: prevRecord,
            });
          }
          mismatchRef.current = false;
          setLoadError(undefined);
          setSnapshot(undefined);
          if (reloadTick === 0 && lastLoadRef.current.removed !== prevRemoved) {
            snapshotRef.current = { ...snapshotRef.current, removed: lastLoadRef.current.removed };
            setReloadTick((t) => t + 1);
          }
        },
        () => {
          if (cancelled) return;
          if (reloadTick === 0) {
            const record = lastLoadRef.current.record;
            setFile({ frames: [], built: vW([], record), record });
          }
          snapshotRef.current = { ...snapshotRef.current, removed: lastLoadRef.current.removed };
          setLoadError((lastLoadRef.current.file?.frames.length ?? 0) > 0 ? "later" : "first");
          setSnapshot(undefined);
        },
      );
    return () => {
      cancelled = true;
      void dispose;
    };
  }, [session, agent.taskId, reloadTick]);

  const liveMessages = session.messages.value;
  const mainAgentCalls = session.mainAgentCalls.value;
  const agentIndexes = I0(agent);
  const liveRows = useMemo(
    () => eae(liveMessages as RowLike[], agentIndexes),
    [liveMessages, agentIndexes.join(" ")],
  );
  const recordBase = useMemo(
    () => wLt(mainAgentCalls as readonly unknown[], { taskId: agent.taskId, toolUseId: agent.toolUseId }),
    [mainAgentCalls, agent.taskId, agent.toolUseId],
  );
  const recordKey = JSON.stringify(recordBase);
  const record = useMemo(() => JSON.parse(recordKey), [recordKey]);
  const forked = agent.subagentType !== undefined && MRt(agent.subagentType) === tpe;
  const loadRecord = useMemo(
    () => ({ mainSends: record, prompt: agent.prompt, forked }),
    [record, agent.prompt, forked],
  );
  // 渲染期同步 ref（原 ni useLayoutEffect 语义）
  useLayoutEffect(() => {
    lastLoadRef.current = { file, record: loadRecord, removed: agent.rowsRemoved ?? 0 };
  });
  const built = useMemo(
    () => (file === undefined ? undefined : file.record === loadRecord ? file.built : vW(file.frames, loadRecord)),
    [file, loadRecord],
  );
  // 原体 @278484-278493:NLt({built: R.rows, live: w, prompt: t.prompt, record: L, state: R.state})
  const merged = useMemo(
    () =>
      built === undefined
        ? undefined
        : NLt({
            built: (built as BuiltRows).rows,
            live: liveRows as unknown as readonly NRow[],
            prompt: agent.prompt,
            record: loadRecord as NLtRecord,
            state: (built as { state: NLtState | undefined }).state,
          }),
    [built, liveRows, agent.prompt, loadRecord],
  );
  const rowsRemoved = agent.rowsRemoved ?? 0;
  // rowsRemoved 变化 → 冻结当前显示并重载
  useLayoutEffect(() => {
    const snap = snapshotRef.current;
    const fresh = snapshot !== undefined || snap.drawn === undefined;
    if (!fresh && rowsRemoved !== snap.removed) {
      setSnapshot(snap.drawn);
      setReloadTick((t) => t + 1);
    }
    snapshotRef.current = { removed: fresh ? snap.removed : rowsRemoved, drawn: snapshot ?? merged };
  }, [rowsRemoved, snapshot, merged]);

  const rows = snapshot ?? merged;
  // 原体 @278508:F = At(() => (q === void 0 ? [] : OLe(q)), [q]) —— 单参调用(options 缺省 {})
  const groups = useMemo(() => (rows === undefined ? [] : OLe(rows as unknown as readonly NRow[])), [rows]);

  if (rows === undefined) {
    return <div className={DW.notice}>Loading…</div>;
  }
  const rowIndex = $$(rows as unknown as RowLike[]);
  const rowOpts = { readOnly: true, busy: running };

  return (
    <div className={DW.transcript}>
      {loadError !== undefined && (
        <div className={DW.notice}>
          {loadError === "first"
            ? "The agent's earlier messages could not be read; showing what has arrived in this window."
            : "Some of this agent's newer messages could not be read again, so a few may be missing."}
        </div>
      )}
      <div className={`${Bt.messagesContainer} ${DW.rows}`}>
        <div className={Bt.turn}>
          {groups.map((group) => {
            const rendered = group.messages.map(({ msg, idx }) => renderRow(msg, rowIndex[idx], rowOpts));
            if (group.messages.length <= 1) return rendered[0];
            const groupKey = MW(group, rowIndex);
            const isExpanded = expandedGroups.has(groupKey);
            return (
              <Fragment key={groupKey}>
                <Sae
                  isExpanded={isExpanded}
                  onToggleExpanded={() =>
                    setExpandedGroups((prev) => {
                      const next = new Set(prev);
                      if (next.has(groupKey)) next.delete(groupKey);
                      else next.add(groupKey);
                      return next;
                    })
                  }
                  nToolCalls={group.toolCallCount}
                />
                {isExpanded ? rendered : null}
              </Fragment>
            );
          })}
          {running && (
            <div className={Bt.spinnerRow}>
              <div className={Bt.spinner}>
                <Spinner
                  permissionMode={session.permissionMode.value}
                  status={session.status.value}
                  spinnerVerbsConfig={session.config.value?.spinnerVerbsConfig as { mode?: string; verbs?: string[] }}
                  prefersReducedMotionSetting={
                  (session.config.value?.claudeSettings?.effective as { prefersReducedMotion?: boolean } | undefined)
                    ?.prefersReducedMotion === true
                }
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* memo 包装（原为直接导出的函数组件；如需 memo 加比较器在此处包） */
export default memo(SubagentTranscript);

/* 测试面导出（第 44 轮 NLt/OLE 深还原钉死用;原体模块私有,导出仅为测试通道,
 * 与 AgentMapDialog 导出 agentKey/agentTree 的先例一致） */
export { NLt, OLe, WRt, Cae, Rp, ca };
