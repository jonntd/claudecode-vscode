/**
 * ThinkingBlock —— 思考块渲染（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   SEt @266612（19L）narration 内联展示（narrationSummary + hint 后缀）
 *   DEt @266759（52L）thinking details 手风琴：
 *         空正文 → 静态摘要行（thinkingStatic）；否则 details 可折叠
 *         标题 = "Thinking..."（进行中）| "Thought for Ns"（有时长）| "Thinking"
 *         正文 markdown streaming = 进行中 ? "allText" : undefined
 *   z7n @266770  实时 token 估算徽标（" · 1.2k tokens"）
 *   fKe @266790  估算格式化（<1000 原值；否则 (e/1000).toFixed(1)k）
 *   mKe @266773  估算信号 → 每秒轮询（interval 100ms 传参形式为原体）
 *   hQt @266795  滑动窗口估算器（300/3000/1200 常量 @266794）
 *   D7n @266633  hint 映射：hidden→null faint→"summary" 其他→"summarized"
 *   F5  @266601  可见性：thinking 正文非空 + 签名解码 === yEt("narration")
 *   ly  @266734  右箭头 chevron（SVG path 原样保留）
 *
 * CSS 模块：J1 = aHyQPQ（thinking 全家）；BEe = o3SSrg（narration/hint）。
 * hooks 语义：B=useState Z=useEffect m/k=createElement
 */

import { CEt } from "./ContentBlock"; // 签名 protobuf 解码（原 CEt @5181853）
import { useEffect, useState, type ReactNode } from "react";
import type { HostContext } from "./MessageRow";
import { IC as Markdown } from "./ContentBlock";

/* 样式模块（单行对象未入 styles.ts，本地内联） */
const J1 = {
  thinking: "thinking_aHyQPQ",
  thinkingSummary: "thinkingSummary_aHyQPQ",
  thinkingStatic: "thinkingStatic_aHyQPQ",
  thinkingToggle: "thinkingToggle_aHyQPQ",
  thinkingContent: "thinkingContent_aHyQPQ",
  thinkingV2: "thinkingV2_aHyQPQ",
  thinkingToggleOpen: "thinkingToggleOpen_aHyQPQ",
  thinkingTokenCount: "thinkingTokenCount_aHyQPQ",
} as const;

const BEe = { narrationSummary: "narrationSummary_o3SSrg", hint: "hint_o3SSrg" } as const;

/* 签名解码哨兵（@266581） */
const yEt = "narration";

/* 待还原子组件 */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}
// Ic → 真实 markdown 渲染器（./ContentBlock 导出 IC）

/* ------------------------------------------------------------------ */
/* ly @266734 —— 右箭头 chevron（SVG 原样）                              */
/* ------------------------------------------------------------------ */

function Chevron({ className }: { className?: string }) {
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
/* 签名解码（F5 @266601 / CEt）                                         */
/* ------------------------------------------------------------------ */

const zEe = new WeakMap<object, string>();

/**
 * CEt @5181853 —— 签名解码：base64 → protobuf（字段 2 → 字段 1 → 字段 8 文本）。
 * 解出来是 "narration" 才算这句 thinking 该显示成 — 其余（含解不出）一律不显示。
 * 真身在 ./ContentBlock（与消息块共用同一份解码器）。
 */
function decodeSignature(signature: string): string {
  return CEt(signature) ?? "";
}

/** F5 @266601 —— thinking 块可见性（解码结果缓存于 zEe） */
function thinkingVisible(block: { thinking?: string; signature?: string }): boolean {
  if (!block.thinking?.trim() || !block.signature) return false;
  let decoded: string;
  if (zEe.has(block)) decoded = zEe.get(block)!;
  else {
    decoded = decodeSignature(block.signature);
    zEe.set(block, decoded);
  }
  return decoded === yEt;
}

/* ------------------------------------------------------------------ */
/* hint 映射（D7n @266633）与常量（@266581-266583）                      */
/* ------------------------------------------------------------------ */

const xEt = "summarized";
const wEt = "summary";

function hintText(hint: string | undefined): string | null {
  if (hint === "hidden") return null;
  return hint === "faint" ? wEt : xEt;
}

/* ------------------------------------------------------------------ */
/* token 估算（z7n @266770 / mKe @266773 / hQt @266795）                */
/* ------------------------------------------------------------------ */

const EST_MIN_MS = 300; // @266794 dQt
const EST_WINDOW_MS = 3000; // @266794 uKe
const EST_STEP_MS = 1200; // @266794 uQt

/**
 * hQt @3721708 —— 平滑估算器。
 *
 *   状态：`target`（最近一次上报值 `e`）、`from`（这次过渡的起点 `t`）、
 *        `fromAt`（过渡起点时间 `n`）、`span`（过渡时长 `i`）、`reportedAt`（`o`）。
 *   valueAt(a)：没有值 → undefined；span<=0 → 直接给 target；
 *               否则 `min(1,(a-fromAt)/span)` 线性插值后**向下取整**。
 *   update(a, at)：
 *     - undefined  → 清空 target/span，但保留 from/fromAt（原版如此）；
 *     - 与当前值相同 → 完全不动（连时间戳都不更新，避免拖长过渡）；
 *     - 首次有值  → from=0、fromAt=at、span=1200(EST_STEP_MS)、target=a；
 *     - 值变小    → 直接跳到新值（span=0，不插值）；
 *     - 值变大    → from=当前插值、fromAt=at、span=clamp(采样间隔, 300, 3000)。
 */
export function createEstimator() {
  let target: number | undefined;
  let from = 0;
  let fromAt = 0;
  let span = 0;
  let reportedAt: number | undefined;

  function valueAt(at: number): number | undefined {
    if (target === undefined) return undefined;
    if (span <= 0) return target;
    const progress = Math.min(1, (at - fromAt) / span);
    return Math.floor(from + (target - from) * progress);
  }

  function update(value: number | undefined, at: number): void {
    if (value === undefined) {
      target = undefined;
      span = 0;
      reportedAt = undefined;
      return;
    }
    if (value === target) return;
    if (target === undefined) {
      from = 0;
      fromAt = at;
      span = EST_STEP_MS;
      target = value;
      reportedAt = at;
      return;
    }
    if (value < target) {
      target = value;
      span = 0;
      reportedAt = at;
      return;
    }
    const gap = reportedAt === undefined ? EST_WINDOW_MS : at - reportedAt;
    from = valueAt(at) ?? value;
    fromAt = at;
    span = Math.min(EST_WINDOW_MS, Math.max(EST_MIN_MS, gap));
    target = value;
    reportedAt = at;
  }

  return { update, valueAt };
}

const estimatorCache = new WeakMap<object, ReturnType<typeof createEstimator>>();

/** mKe @266773 —— 估算信号 → 本地状态（100ms 轮询原体） */
function useLiveEstimate(signal: { value?: number }): number | undefined {
  let estimator = estimatorCache.get(signal);
  if (!estimator) {
    estimator = createEstimator();
    estimatorCache.set(signal, estimator);
  }
  const current = signal.value;
  const [estimate, setEstimate] = useState(() => estimator.valueAt(Date.now()));
  useEffect(() => {
    estimator!.update(current, Date.now());
    setEstimate(estimator!.valueAt(Date.now()));
    if (current === undefined) return;
    const timer = setInterval(() => setEstimate(estimator!.valueAt(Date.now())), 100);
    return () => clearInterval(timer);
  }, [estimator, current]);
  return estimate;
}

/** fKe @266790 —— 估算格式化 */
function formatEstimate(value: number | undefined): string | null {
  if (value === undefined || value <= 0) return null;
  return `${value < 1000 ? String(value) : `${(value / 1000).toFixed(1)}k`} tokens`;
}

/** z7n @266770 —— 徽标 */
function ThinkingTokenCount({ estimate }: { estimate: { value?: number } }): ReactNode {
  const live = useLiveEstimate(estimate);
  const formatted = formatEstimate(live);
  if (formatted === null) return null;
  return <span className={`${J1.thinkingTokenCount} cds-num-tabular`}>{" · "}{formatted}</span>;
}

/* ------------------------------------------------------------------ */
/* SEt @266612 —— narration 内联展示                                     */
/* ------------------------------------------------------------------ */

export function ThinkingNarration({
  thinking,
  hint,
  context,
}: {
  thinking: string;
  hint?: string;
  context: HostContext;
}): ReactNode {
  const hintSuffix = hintText(hint);
  return (
    <div className={BEe.narrationSummary}>
      <Markdown content={thinking.trim()} context={context} />
      {hintSuffix !== null && (
        <span className={BEe.hint}>{" · "}{hintSuffix}</span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* DEt @266759 —— thinking 手风琴                                       */
/* ------------------------------------------------------------------ */

export interface ThinkingBlockProps {
  thinkingBlock: { thinking: string; signature?: string };
  context: HostContext;
  /** 受控展开；undefined 时内部自持状态 */
  isExpanded?: boolean;
  onToggle?: (open: boolean) => void;
  isCurrentlyThinking?: boolean;
  durationMillis?: number | null;
  liveThinkingTokenEstimate?: { value?: number };
}

export function ThinkingBlock({
  thinkingBlock,
  context,
  isExpanded,
  onToggle,
  isCurrentlyThinking,
  durationMillis,
  liveThinkingTokenEstimate,
}: ThinkingBlockProps): ReactNode {
  const [internalOpen, setInternalOpen] = useState(false);
  const expanded = isExpanded !== undefined ? isExpanded : internalOpen;
  const toggle = onToggle !== undefined ? onToggle : setInternalOpen;
  // 标题：进行中 → Thinking...；有时长 → Thought for Ns；否则 Thinking
  const title = isCurrentlyThinking
    ? "Thinking..."
    : durationMillis !== null && durationMillis !== undefined
      ? `Thought for ${Math.round(durationMillis / 1000)}s`
      : "Thinking";
  const tokenBadge =
    isCurrentlyThinking && liveThinkingTokenEstimate ? (
      <ThinkingTokenCount estimate={liveThinkingTokenEstimate} />
    ) : null;

  const liveDots = isCurrentlyThinking ? (
    <span className="cds-thinking-dots" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  ) : null;

  // 空正文 → 静态摘要行（不可折叠）
  if (!thinkingBlock.thinking || !thinkingBlock.thinking.trim()) {
    return (
      <div className={`${J1.thinking} ${J1.thinkingV2}`} data-thinking-live={isCurrentlyThinking ? "true" : undefined}>
        <div className={`${J1.thinkingSummary} ${J1.thinkingStatic}`}>
          {liveDots}
          <span>{title}</span>
          {tokenBadge}
        </div>
      </div>
    );
  }

  return (
    <details
      className={`${J1.thinking} ${J1.thinkingV2}`}
      data-thinking-live={isCurrentlyThinking ? "true" : undefined}
      open={expanded}
      onToggle={(e) => toggle((e.target as HTMLDetailsElement).open)}
    >
      <summary className={J1.thinkingSummary}>
        {liveDots}
        <span>{title}</span>
        {tokenBadge}
        <Chevron className={`${J1.thinkingToggle} ${expanded ? J1.thinkingToggleOpen : ""}`} />
      </summary>
      <div className={J1.thinkingContent}>
        <Markdown
          content={thinkingBlock.thinking}
          context={context}
          streaming={isCurrentlyThinking ? "allText" : undefined}
        />
      </div>
    </details>
  );
}
