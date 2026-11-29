/**
 * ChatArea —— SessionView 会话主体（原版 webview 逆向还原）。
 *
 * 原始符号：_Ft @303428-305466（2039 行）。本 pass 补齐深层状态图：
 *   - 对话框状态组（MCP/Chrome/设计登录/权限规则/Sandbox/Plugins/Hooks/
 *     Skills/Memory/Transcript/OutputStyles/Rewind/Status/Export/Context）
 *     —— useState 真实现（原 303455-303462 的 16 组 B() 调用）。
 *   - 消息分组渲染：普通模式 turn 分组（原 WRt/Ppe 主路径，tool_result 行
 *     不入列表由 store 管道保证）+ He/$t 渲染器 → renderMessageRow。
 *   - 多消息回合折叠（原 Sae 头 + XAt 收起行，wp Set）。
 *   - Composer 挂载（原 FPt = ChatComposer 真身）+ 隐藏文件输入（原 Ds）。
 *   - 提交链 qe（斜杠命令注册表优先，其余 send 到 CLI；原 QLt 解析器
 *     深链裁剪——见文件尾 TODO）。
 *   - 滚动：BA 等价 + 发送侧 xe 门（原 A7t/R7t/HLt 监听器机制与主 layout
 *     effect 未还原——React onScroll/state 近似已删除，见滚动段注释）。
 *   - 拖放附件（原 pFn/uj 主路径简版：图片/文本/PDF）。
 *
 * hooks 语义：G=useRef B=useState Z=useEffect ni=useLayoutEffect
 *           Dt=useSignals（本文件经 ../store 自动订阅实现）
 */

import { Fragment, createElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { RIt, TIt, IIt, fp, VC, type DeclaredCommand, type AuthCommandRegistryWithBatch, type AuthStatusLike } from "./recovered/registerAuthCommands";
import { SN, d8 } from "./messageMeta";
import { chatLayout as Bt } from "../styles";
import { useSignals } from "../store";
import {
  renderMessageRow,
  MetaMessageRow,
  yW,
  RunInBackgroundLine,
  backgroundableCallIds,
  intersectForeground,
  backgroundLineClasses,
  isSubagentChildMessage,
  type ChatMessage,
  type SessionStore,
  type HostContext,
} from "./MessageRow";
import {
  reloadSessionBookmarks,
  openBookmarksPanel,
  openSideQuestionPanel,
  bookmarkPanelState,
  sideQuestionState,
  hideBookmarksPanel,
  hideSideQuestionPanel,
} from "./ChatAreaParts";
import { aq, FTt as FTtAttrs } from "./ChatAreaParts";
import { FilesWithChangesBar } from "./FilesWithChangesBar";
import { ModelProviderSection } from "./ModelProviderSection/ModelProviderSection";

/** 有意添加(非原版):供应商管理对话框壳(复用面板 Dialog 外壳,内容为两栏管理界面)。 */
function ModelProviderDialog(props: { context: unknown; onClose: () => void }): React.ReactNode {
  return (
    <Dialog
      title="模型设置"
      onClose={props.onClose}
      width={880}
      maxWidth={880}
      scrollInside
    >
      <ModelProviderSection context={props.context as never} onClose={props.onClose} />
    </Dialog>
  );
}

import {
  QLt,
  LIt,
  NIt,
  gp,
  ZEn,
  type AdvertisedCommand,
  type CommandAnswer,
  type QLtContext,
} from "../slashCommands";
import { EmptyStatePanel } from "./EmptyState";
import { Spinner } from "./Spinner";
import { ZRe } from "./ZRe"; // 原 ZRe @303362-303425 —— 波浪分隔条（日分隔 $u @304737-304742 + slashCommandResult 单行共用）
import { bAt as BAt } from "./recovered/bAt";
import { GRe } from "./recovered/GRe"; // GRe @303301 —— "Teleported from web" 分隔横幅 // bAt @280423 —— engineSurface 真值时的 spinner 树变体（JSX 大驼峰别名）
import type { SpinnerVerbsConfig } from "./Spinner";
import { ChatComposer, type ComposerHandle } from "./ChatComposer";
import {
  AutoModeFallbackBanner,
  FableOverageConsentBanner,
  RefusalFallbackBanner,
} from "./PermissionBanners";
import { McpDialog } from "./McpDialog";
import { HooksDialog } from "./HooksDialog";
import { MemoryDialog } from "./MemoryDialog";
import { ChromeDialog } from "./ChromeDialog";
import { DesignLoginDialog } from "./DesignLoginDialog";
import { detectMilestonesOnSend, detectMilestonesInMessages } from "./Onboarding"; // xIt @5273334 发送里程碑触发器 / yIt @5273176 消息流里程碑触发器
import { StatusDialog } from "./StatusDialog";
import { RewindDialog } from "./RewindDialog";
import { FeedbackDialog } from "./FeedbackDialog";
import { PluginsDialog, Dialog } from "./PluginsDialog";
import { PermissionRulesPanel } from "./PermissionRulesPanel";
import { SandboxDialog } from "./SandboxDialog";
import { SkillsDialog } from "./SkillsDialog";
import { TranscriptDialog } from "./TranscriptDialog";
import { ExportDialog } from "./ExportDialog";
import { CreateOutputStyleDialog } from "./Composer";
import { HostUnresponsiveMessage } from "./SmallComponents";
import { ElsewhereOpenNotice, UnreopenedNotice, SubagentRows } from "./SmallComponents";
import {
  ErrorBanner,
  AwsAuthBanner,
  PermissionPluginHeader,
  EngineScrollSync,
  EngineAskUserCard,
  EngineAbovePrompt,
  EngineDockTabs,
  ContextUsageDialog,
  AltBookmarksPanel,
  BookmarksPanel,
} from "./ChatAreaParts";
import { PermissionCard } from "./PermissionCard";
import { basicToolRenderers } from "./ToolRenderersBasic";

declare global {
  interface Window { IS_FULL_EDITOR?: boolean }
}

/* 待还原子组件：JSX 调用形态 1:1，实现按行号还原 */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}
/** props:unknown 签名的还原组件 → JSX 可调用 FC */
const anyFC = (C: unknown): (props: any) => ReactNode => C as (props: any) => ReactNode;
const kRt = EngineScrollSync;
const XLe = SubagentRows;
const yFt = MetaMessageRow;
const lTt = AwsAuthBanner;
const BTt = PermissionPluginHeader;
const xAt = EngineAskUserCard;
const lNt = PermissionCard; // 原 pc 占位 @305132 —— PermissionCard 真身接线
const DDt = ElsewhereOpenNotice;
const gAt = EngineAbovePrompt;
const NDt = UnreopenedNotice;
const mW = HostUnresponsiveMessage;
const sAt = ContextUsageDialog;
const ODt = McpDialog;
const EDt = HooksDialog;
const uNt = DesignLoginDialog;
const KDt = ChromeDialog;
const fNt = anyFC(PermissionRulesPanel);
const gNt = anyFC(SandboxDialog);
const eNt = CreateOutputStyleDialog;
const XRt = anyFC(TranscriptDialog);
const pFt = anyFC(SkillsDialog);
const jDt = MemoryDialog;
const fFt = StatusDialog;
const FDt = ExportDialog;
const sFt = RewindDialog;
const IA = FeedbackDialog;
const oFt = PluginsDialog;
const Iae = EngineDockTabs;
const lFt = BookmarksPanel;
const uAt = AltBookmarksPanel;
const FTt = FTtAttrs; // 原 FTt @275351 —— 权限容器属性器真身自 ChatAreaParts（kIe/aW/Ig/lW 连带；调用点 @305113）

/* JSX 大写别名（JSX 里小写标识符会被当作内建元素） */
const XKRt = kRt;
const XYFt = yFt;
const XLTt = lTt;
const XCDt = AutoModeFallbackBanner;
const XDDt = FableOverageConsentBanner;
const XRFt = RefusalFallbackBanner;
const XXAt = xAt;
const XLNt = lNt;
const XGAt = gAt;
const XMW = mW;
const XSAt = sAt;
const XODt = ODt;
const XEDt = EDt;
const XUNt = uNt;
const XKDt = KDt;
const XFNt = fNt;
const XGNt = gNt;
const XENt = eNt;
const XPFt = pFt;
const XJDt = jDt;
const XFFt = fFt;
const XSFt = sFt;
const XOFt = oFt;
const XUAt = uAt;
const XXLe = XLe;
const XLFt = lFt;
const XBTt = BTt;

/** 辅助占位（非组件） */
const OPe = ((msgs: ChatMessage[]) => {
  // 原 OPe @3438126 —— 新会话草稿：最后一条真人 user 消息的末段 text，非真人返回 undefined
  const t = msgs.at(-1);
  if (t?.type !== "user" || t.isSynthetic || (t as { origin?: { kind?: string } }).origin?.kind !== "human") return;
  const n = [...t.content].reverse().find((i) => i.content.type === "text")?.content;
  return n?.type === "text" ? n.text : undefined;
}) as unknown as (msgs: ChatMessage[]) => string | undefined;
const _W = ((msgs: ChatMessage[]) => {
  // 原 _W —— 真人 prompt 文本表（非合成、无 parentToolUseId），倒序 → [0]=最后一条
  const out: string[] = [];
  msgs
    .filter((n) => n.type === "user")
    .filter((n) => !n.isSynthetic)
    .filter((n) => !n.parentToolUseId)
    .forEach((n) => {
      const parts: string[] = [];
      n.content.forEach((r) => {
        const s = r.content as { type?: string; text?: string };
        if (s && s.type === "text") parts.push(s.text as string);
      });
      const joined = parts.join("").trim();
      if (joined.length > 0) out.push(joined);
    });
  return out.reverse();
}) as unknown as (msgs: ChatMessage[]) => string[];
const t0 = bookmarkPanelState as unknown as (e: SessionStore) => { value: { visible: boolean; selected: string | null } }; // 书签可见性（@305442，真身在 ChatAreaParts）
const a4 = sideQuestionState as unknown as (e: SessionStore) => { value: { visible: boolean } }; // 备选面板可见性（@305466，真身在 ChatAreaParts）
const nLe = ((surface: unknown, v: unknown) => {
  // 原 nLe @2472 —— 书签回印文本：engine 行 standing 感知
  const yWl = yW as (m: unknown) => string;
  if (surface !== undefined && surface !== null) {
    const s = surface as { rowStanding(component: string, instanceId: string): string; rowAsShown(m: unknown): unknown };
    if (v === undefined) return s.rowStanding("AssistantMessage", "") === "free" ? undefined : null;
    const shown = s.rowAsShown(v);
    return shown === undefined ? null : yWl(shown);
  }
  return v ? yWl(v) : undefined;
}) as unknown as (surface: unknown, v: unknown) => string | undefined | null; // 书签文本（@305456）
const sLe = ((el: Element, container: Element, input: Element | null) => {
  // 原 sLe @2473 —— sticky header 高度感知滚动到书签
  const Btl = Bt as unknown as Record<string, string>;
  const turnEl = el.closest(`.${Btl.turn}`);
  const sticky = turnEl?.querySelector(`.${Btl.stickyHeader}`);
  const stickyH = sticky && sticky !== el ? (sticky as Element).getBoundingClientRect().height : 0;
  const er = el.getBoundingClientRect();
  const cr = container.getBoundingClientRect();
  const oTt = (crect: DOMRect, n: Element | null): number => (n ? Math.max(0, crect.bottom - n.getBoundingClientRect().top) : 0);
  const a = oTt(cr, input);
  const l = Math.max(0, container.clientHeight - a);
  const c = cr.top + Math.min(stickyH, l);
  const d = Math.max(cr.bottom - a, c);
  if (!(er.height <= d - c) || er.top < c) (container as HTMLElement).scrollTop += er.top - c;
  else if (er.bottom > d) (container as HTMLElement).scrollTop += er.bottom - d;
}) as unknown as (el: Element, container: Element, input: Element | null) => void; // 滚动到书签（@305461）
const mA = hideBookmarksPanel as unknown as (e: SessionStore) => void; // 隐藏书签（@305463）
const sq = hideSideQuestionPanel as unknown as (e: SessionStore) => void; // 隐藏面板（@305470）
const mAt = ({ isPermissionCardShown: e, isDialogShown: t, isTypingInStack: n }: { isPermissionCardShown: boolean; isDialogShown: boolean; isTypingInStack: boolean }) => e || (t && !n); // givesWay（@5441704：e||t&&!n）
/**
 * k8e @5153686 —— 消息容器上标记「数学公式可横向滚动」的属性，原版值就是
 * `data-math-scroller`；KaTeX 渲染器用 `closest('[data-math-scroller]')` 找它，
 * 由 IntersectionObserver 决定展开/收起。名字叫 engine 是我们早期误读，已纠正。
 */
const MATH_SCROLLER_ATTR = "data-math-scroller";
/** sc @138936 —— 工具名常量（原版全局 `var sc="AskUserQuestion"`，权限卡压暗豁免） */
const ASK_USER_QUESTION_TOOL = "AskUserQuestion";
const Ek = "auto_mode_fallback"; // dialog kind 常量（@305101）
const Ik = "fable_overage_consent"; // dialog kind 常量（@305113）


/* ════════════════════════════════════════════════════════════════════
 * 滚动全机制（原体逐字 @265003-265332 / @274165-274187 / @274764-274799 /
 * @303742-303816 / @306135-306141）——43 轮后回归还原。
 * 原 A7t(scrolledAway)/R7t(settlingSince)/HLt(Home-End 跳滚)/zLt(权限待答
 * 用户未交互 ref) + L8e 追底判定 + BA/sTt/rTt 落底与重钉定。
 * 已知裁剪（本轮两文件所有权限制）：原 S8e（数学重绘门控监听注册表）与
 * ise()（数学模块加载位）在 MarkdownRenderer.tsx 模块私有且该文件本轮只读
 * → 此处 S8e 为局部空注册表（wre/Sre 对数学监听者退化 no-op，行为等价于
 * 「无数学公式」流）；主 layout effect 的 $s=ise() dep 缺失（restored 树
 * $6n 未接线、ise 恒 false——挂账）。其余数据流 1:1。
 * ════════════════════════════════════════════════════════════════════ */

/** 原 Y1 @265092 —— 落底判定阈值 px */
const Y1 = 50;
/** 原 x4n @265095 —— settling glide 窗口 ms */
const x4n = 2000;
/** 原 E8e @265003 / zR @263979 —— 数学视口邻界倍数 / 数学重绘标记 */
const E8e = 1;
const zR = "data-redrawn";
/** 原 w4n/C4n @265186-265187 —— 上滚/下滚键集；S4n @265188 手势方向新鲜窗 ms */
const w4n = new Set(["ArrowUp", "PageUp", "Home"]);
const C4n = new Set(["ArrowDown", "PageDown", "End"]);
const S4n = 300;
/** 原 k4n @265189 / BEn @274166 —— 空格键滚页与 Home/End 跳滚的可交互元素豁免选择器 */
const k4n =
  'button, [role="button"], input, textarea, [contenteditable]:not([contenteditable="false"])';
const BEn =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
/** 原 FLt @274121 / FEn @274122-274131 —— zLt 交互归位事件与键集 */
const FLt = ["wheel", "touchstart", "pointerdown", "mousedown"];
const FEn = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Enter"]);
/** 原 I8e @265191 —— 容器 → scrollTop/scrollHeight 快照（A7t 写、Sre 读） */
const I8e = new WeakMap<HTMLElement, () => void>();
/** 原 Cre @265193 —— 容器 → scrolledAway ref（A7t 写） */
const Cre = new WeakMap<HTMLElement, { current: boolean }>();
/** 原 S8e @265004 —— 数学重绘门控监听注册表（局部等价件，见段首注释） */
type MathListenerEntry = {
  observer: { unobserve(el: Element): void; observe(el: Element): void };
  listeners: Map<Element, (v: boolean) => void>;
  near: Set<Element>;
  told: Set<Element>;
};
const S8e = new WeakMap<HTMLElement, MathListenerEntry>();
/** 原 T7t @265101 —— 元素是否在容器视口（含 n 倍扩展带）内 */
function T7t(el: Element, container: Element, n: number): boolean {
  const i = el.getBoundingClientRect();
  if (i.width === 0 && i.height === 0) return false;
  const o = container.getBoundingClientRect();
  const r = o.height * n;
  return i.bottom >= o.top - r && i.top <= o.bottom + r;
}
/** 原 xg @265093 —— 距底距离 px */
function xg(el: HTMLElement): number {
  return el.scrollHeight - el.scrollTop - el.clientHeight;
}
/** 原 wre @265068 —— 滚动后重评数学重绘邻近状态（本树 S8e 局部注册表，通常 no-op） */
function wre(el: HTMLElement): void {
  const t = S8e.get(el);
  if (t === undefined) return;
  for (const n of t.listeners.keys()) {
    const i = T7t(n, el, E8e);
    if (i === t.near.has(n)) continue;
    if (i) t.near.add(n);
    else t.near.delete(n);
    t.observer.unobserve(n);
    t.observer.observe(n);
  }
}
/** 原 Sre @265192 —— 容器 scrollTop/scrollHeight 快照同步 */
function Sre(el: HTMLElement): void {
  I8e.get(el)?.();
}
/** 原 I7t @265065 —— 容器内是否有数学重绘元素（命中→instant 落底豁免平滑） */
function I7t(el: HTMLElement): boolean {
  return el.querySelector(`[${zR}]`) !== null;
}
/** 原 xre @265061 —— 滚到 top（有数学重绘元素→instant，否则 smooth） */
function xre(el: HTMLElement, top: number): void {
  if (I7t(el)) {
    el.scrollTop = top;
    wre(el);
  } else el.scrollTo?.({ top, behavior: "smooth" }); // 防护:jsdom 无 Element.scrollTo（真浏览器恒在）
}
/** 原 E7t @265056 —— 容器滚到 top（距目标 ≤1 倍视口或无数学重绘→不动） */
function E7t(el: HTMLElement, top: number): boolean {
  const { clientHeight, scrollHeight, scrollTop } = el;
  if (Math.abs(Math.min(top, scrollHeight - clientHeight) - scrollTop) <= E8e * clientHeight || !I7t(el)) return false;
  el.scrollTop = top;
  wre(el);
  return true;
}
/** 原 zH @265211 —— 事件目标是否已处于内层可滚祖先的相应侧（up=true 上侧） */
function zH(target: Element | null, container: HTMLElement, up: boolean): boolean {
  const win = container.ownerDocument.defaultView;
  if (!win) return false;
  let o: Element | null = target instanceof win.Element ? target : null;
  while (o && o !== container) {
    if (o.scrollHeight > o.clientHeight + 1) {
      const r = win.getComputedStyle(o).overflowY;
      if (
        (r === "auto" || r === "scroll") &&
        (up ? o.scrollTop > 0 : o.scrollTop + o.clientHeight < o.scrollHeight - 1)
      )
        return true;
    }
    o = o.parentElement;
  }
  return false;
}
/** 原 L8e @265096 —— 追底判定：scrolledAway→null；atBottom→instant；
 *  settling 中且未超 glide 窗→glide；超窗→instant；否则 null */
function L8e(o: { atBottom: boolean; scrolledAway: boolean; settlingSince: number | null; now: number }): "instant" | "glide" | null {
  if (o.scrolledAway) return null;
  if (o.atBottom) return "instant";
  if (o.settlingSince !== null) return o.now - o.settlingSince < x4n ? "glide" : "instant";
  return null;
}
/** 原 BA @306135 —— 落底：smooth=true 走 xre（平滑/数学即时），否则 scrollTop 直跳 */
function BA(s: React.RefObject<HTMLElement | null>, smooth = false): void {
  const n = s.current;
  if (!n) return;
  if (smooth) xre(n, n.scrollHeight);
  else n.scrollTop = n.scrollHeight;
}
/** 原 sTt @274798 —— 重钉定（scrollTo 当前位，instant——折叠展开后行高重排保视口） */
function sTt(el: HTMLElement): void {
  el.scrollTo?.({ top: el.scrollTop, behavior: "instant" }); // 防护:jsdom 无 Element.scrollTo
}
/** 原 oTt @274764 —— 容器底与遮挡元素（inputContainer）顶的重叠高度 */
function oTtFn(s: DOMRect, n: Element | null): number {
  return n ? Math.max(0, s.bottom - n.getBoundingClientRect().top) : 0;
}
/** 原 rTt @274773 —— 聚焦行并校正 scrollTop（吸顶条高度感知） */
function rTt(el: HTMLElement, container: HTMLElement, input: Element | null): void {
  const i = el.closest(`.${Bt.turn}`)?.querySelector(`.${Bt.stickyHeader}`);
  const o = i ? i.getBoundingClientRect().height : 0;
  const r = el.getBoundingClientRect();
  const s = container.getBoundingClientRect();
  const a = oTtFn(s, input);
  const l = container.clientHeight - a;
  const c = Math.max(0, Math.min(o, l - r.height));
  const d = s.top + c;
  const u = Math.max(s.bottom - a, d + r.height);
  if (r.top < d) container.scrollTop -= d - r.top;
  else if (r.bottom > u) container.scrollTop += r.bottom - u;
}
/** 原 A7t @265183 —— scrolledAway ref：wheel/touch/key/scroll 原生监听维护上滚判定 */
function A7t(e: React.RefObject<HTMLElement | null>, t: boolean): { current: boolean } {
  const n = useRef(false);
  useLayoutEffect(() => {
    const i = e.current;
    if (!t || !i) {
      n.current = false;
      return;
    }
    Cre.set(i, n);
    const o = i.ownerDocument.defaultView;
    let { scrollTop: r, scrollHeight: s } = i;
    I8e.set(i, () => {
      r = i.scrollTop;
      s = i.scrollHeight;
    });
    let a: "up" | "down" | null = null;
    let l = 0;
    let c: number | null = null;
    const d = (): boolean => xg(i) < Y1;
    const u = (): void => {
      if (i.scrollTop > 0) {
        n.current = true;
        a = "up";
        l = Date.now();
      }
    };
    const h = (): void => {
      a = "down";
      l = Date.now();
      if (d()) n.current = false;
    };
    const p = (_: Event): void => {
      const evt = _ as WheelEvent;
      if (evt.ctrlKey || evt.shiftKey || Math.abs(evt.deltaY) <= Math.abs(evt.deltaX)) return;
      const x = evt.deltaY < 0;
      if (zH(evt.target as Element | null, i, x)) return;
      if (x) u();
      else h();
    };
    const f = (_: Event): void => {
      const evt = _ as TouchEvent;
      c = evt.touches[0]?.clientY ?? null;
    };
    const g = (_: Event): void => {
      const evt = _ as TouchEvent;
      const x = evt.touches[0]?.clientY;
      if (x === undefined || c === null || x === c) return;
      const w = x > c;
      c = x;
      if (zH(evt.target as Element | null, i, w)) return;
      if (w) u();
      else h();
    };
    const y = (_: Event): void => {
      const evt = _ as KeyboardEvent;
      if (evt.defaultPrevented) return;
      let x: boolean;
      if (evt.key === " ") {
        const w = evt.target;
        if (o && w instanceof o.Element && w.closest(k4n)) return;
        x = evt.shiftKey;
      } else if (w4n.has(evt.key)) x = true;
      else if (C4n.has(evt.key)) x = false;
      else return;
      if (zH(evt.target as Element | null, i, x)) return;
      if (x) u();
      else h();
    };
    const b = (): void => {
      const { scrollTop: _ } = i;
      const x = xg(i);
      const w = _ < r;
      const C = _ > r;
      const S = Date.now() - l < S4n ? a : null;
      const E = i.scrollHeight - s;
      const I = S === null && E > 0 && Math.abs(_ - r - E) <= 1;
      const L = x <= 1;
      r = _;
      s = i.scrollHeight;
      a = null;
      if (w) {
        if (E < 0 && !L && S !== "up") return;
        n.current = !L || S === "up";
      } else if (C && d() && S !== "up" && !I) n.current = false;
    };
    i.addEventListener("wheel", p, { passive: true });
    i.addEventListener("touchstart", f, { passive: true });
    i.addEventListener("touchmove", g, { passive: true });
    i.addEventListener("keydown", y);
    i.addEventListener("scroll", b, { passive: true });
    return () => {
      n.current = false;
      Cre.delete(i);
      I8e.delete(i);
      i.removeEventListener("wheel", p);
      i.removeEventListener("touchstart", f);
      i.removeEventListener("touchmove", g);
      i.removeEventListener("keydown", y);
      i.removeEventListener("scroll", b);
    };
  }, [e, t]);
  return n;
}
/** 原 R7t @265114 —— settlingSince ref：scrollend 后按 L8e 续滚（glide 平滑/instant 直跳） */
function R7t(e: React.RefObject<HTMLElement | null>, t: boolean, n: { current: boolean }): { current: number | null } {
  const i = useRef<number | null>(null);
  useLayoutEffect(() => {
    const o = e.current;
    if (!t || !o) {
      i.current = null;
      return;
    }
    const r = (): void => {
      if (i.current === null) return;
      const s = xg(o) < Y1;
      const a = L8e({ atBottom: s, scrolledAway: n.current, settlingSince: i.current, now: Date.now() });
      if (a !== "glide") i.current = null;
      if (a === "glide") {
        i.current = Date.now();
        xre(o, o.scrollHeight);
      } else if (a === "instant" && !s) o.scrollTop = o.scrollHeight;
    };
    o.addEventListener("scrollend", r, { passive: true });
    return () => {
      i.current = null;
      o.removeEventListener("scrollend", r);
    };
  }, [e, t, n]);
  return i;
}
/** 原 HLt @274165 —— Home/End（⌘↑/⌘↓）跳滚；End 落底并复位 scrolledAway */
function HLt(e: React.RefObject<HTMLElement | null>, t: boolean, n: { current: boolean }): void {
  useLayoutEffect(() => {
    const i = e.current;
    if (!t || !i) return;
    const o = i.ownerDocument.defaultView;
    const r = (s: Event): void => {
      const evt = s as KeyboardEvent;
      const a = evt.key === (evt.metaKey ? "ArrowUp" : "Home");
      const l = evt.key === (evt.metaKey ? "ArrowDown" : "End");
      const c = evt.target;
      if (
        (!a && !l) ||
        evt.defaultPrevented ||
        evt.altKey ||
        evt.shiftKey ||
        (o && c instanceof o.Element && c.closest(BEn)) ||
        zH(c as Element | null, i, a) ||
        !E7t(i, a ? 0 : i.scrollHeight)
      )
        return;
      evt.preventDefault();
      if (l) n.current = false;
    };
    i.addEventListener("keydown", r);
    return () => {
      i.removeEventListener("keydown", r);
    };
  }, [e, t, n]);
}
/** 原 zLt @274133 —— 权限待答期间用户未交互 ref（wheel/touch/pointer/mousedown/键归 false） */
function zLt(e: React.RefObject<HTMLElement | null>, t: unknown): { current: boolean } {
  const n = useRef(false);
  useLayoutEffect(() => {
    const i = e.current;
    if (!t || !i) {
      n.current = false;
      return;
    }
    n.current = true;
    const o = (): void => {
      n.current = false;
    };
    const r = (s: Event): void => {
      if (FEn.has((s as KeyboardEvent).key)) n.current = false;
    };
    for (const s of FLt) i.addEventListener(s, o, { passive: true });
    i.addEventListener("keydown", r);
    return () => {
      n.current = false;
      for (const s of FLt) i.removeEventListener(s, o);
      i.removeEventListener("keydown", r);
    };
  }, [e, t]);
  return n;
}

/* ── Composer ambient 焦点（原 @190692/@274716/@255618/@280664/@303909-303915）──
 * 43 轮回归新增：空态挂载红聚焦环的原图景 = ChatArea 挂载 effect（deps [t]）
 * activeElement 非可编辑 && ambientFocusAllowed() → l.current.focus()。
 * 此前 ChatComposer 的 50ms setTimeout mount-focus 为非原版近似物，43 轮已删。 */
/** 原 L0 @190692 —— activeElement 是否可编辑（INPUT/TEXTAREA/contentEditable） */
function L0(e: Element | null): boolean {
  if (!e) return false;
  if (e.tagName === "INPUT" || e.tagName === "TEXTAREA") return true;
  return (e as HTMLElement).isContentEditable === true;
}
/** 原 xW @274716 —— ambient 焦点门：t() 允许才执行 e() */
function xW(e: () => void, t: () => boolean): boolean {
  if (!t()) return false;
  e();
  return true;
}
/** 原 SR @255618 简版 —— Aoe 弹层注册表（wR/Ioe）与 Dkt 白名单未还原（挂账）：
 *  仅保留 Nkt @255614 的 role=dialog 判定（activeElement 处于对话框 → true） */
function SRs(): boolean {
  return (document.activeElement?.closest('[role="dialog"]') ?? null) !== null;
}
/** 原 wAt @280664 —— engine 可用性 true→false 时（activeElement=body 且无对话框）
 *  ambient 回焦 Composer（available 信号在 restored engineSurface 面为真值） */
function wAt(
  e: unknown,
  t: React.RefObject<{ focus(): void } | null>,
  n: { ambientFocusAllowed?: () => boolean },
): void {
  const i = ((e as { available?: { value?: boolean } } | undefined)?.available?.value) === true;
  const o = useRef(false);
  useEffect(() => {
    if (o.current && !i && document.activeElement === document.body && !SRs())
      xW(
        () => t.current?.focus(),
        () => n.ambientFocusAllowed?.() === true,
      );
    o.current = i;
  }, [i, t, n]);
}


/* ════════════════════════════════════════════════════════════════════
 * Focus-view 消息分组（原 zpe @188480-188680 及其辅助树 / sDt @281974 /
 * rVe @188880 / He 渲染器 @304988-305060 / fold 小件 @281643-282010）
 *
 * 已知裁剪：SN/CN/d8（对端/系统通知文本解析器 @187415-187741）未转写——
 * KUe/GUe/LN 对无法确认的通知文本保守返回 false（此类行按普通消息渲染，
 * 折叠边界略宽于原版；不产生可见错误）。
 * ════════════════════════════════════════════════════════════════════ */

const TODO_TOOL = "TodoWrite"; // 原 bN @8913
const SEND_USER_FILE_TOOL = "SendUserFile"; // 原 B$ @8915
const AGENT_TOOL = "Agent"; // 原 E0 @186342
const TASK_TOOL = "Task"; // 原 zy @186347
const SKILL_TOOL = "Skill"; // 原 zWe
const SKILL_PREFIX = "skill__"; // 原 HWe
/**
 * 引擎（engine 树）工具在 permission/fold 帧里的占位工具名。
 * 注意：原版全局 `sc` @138936 的值是 `"AskUserQuestion"`，与本常量无关。
 */
const ENGINE_TOOL = "engine";
const ENGINE_TOOLS_EMPTY: ReadonlySet<string> = new Set(); // 原 hqt

type ToolUseBlock = ChatMessage["content"][number];

const blockToolName = (b: ToolUseBlock): string | undefined =>
  b.content.type === "tool_use" ? (b.content as { name?: string }).name : undefined;
const blockToolId = (b: ToolUseBlock): string | undefined =>
  b.content.type === "tool_use" ? (b.content as { id?: string }).id : undefined;
const blockIsPartial = (b: ToolUseBlock): boolean => b.isPartial === true;
const blockToolResult = (b: ToolUseBlock): unknown => (b.toolResult as { value?: unknown } | undefined)?.value;
/** 原 Dm @186901 —— 是否子代理帧 */
const isSubagentFrame = (m: ChatMessage): boolean =>
  !!(m as ChatMessage & Record<string, unknown>).parentToolUseId ||
  !!(m as ChatMessage & Record<string, unknown>).sdkParentToolUseId;
const blockText = (b: ToolUseBlock): string | undefined =>
  b.content.type === "text" ? (b.content as { text: string }).text : undefined;
const blockIsEmptyText = (b: ToolUseBlock): boolean => {
  const t = blockText(b);
  return t === undefined || !t.trim();
};
const blockHasMedia = (b: ToolUseBlock): boolean =>
  b.content.type === "image" || b.content.type === "document";
/** 原 Ope —— 纯媒体内容（图/文档且无 tool_result） */
const isMediaOnlyContent = (blocks: ToolUseBlock[]): boolean =>
  blocks.some(blockHasMedia) && !blocks.some((b) => b.content.type === "tool_result");
const hasThinkingBlock = (b: ToolUseBlock): boolean =>
  b.content.type === "thinking" || b.content.type === "redacted_thinking";
/** 原 h8 —— 子代理族工具名 */
const isSubagentTool = (name: string): boolean =>
  name === AGENT_TOOL || name === TASK_TOOL || name === SKILL_TOOL || name.startsWith(SKILL_PREFIX);

/** 原 Mpe/sqt/rqt/$$ @188348-188390 —— 稳定消息键（重复键 # 序号消歧） */
function messageIdentity(m: ChatMessage): { kind: string; id: string } | undefined {
  const rec = m as ChatMessage & Record<string, unknown>;
  const first = m.content[0]?.content as { type?: string; id?: string } | undefined;
  if ((first?.type === "tool_use" || first?.type === "server_tool_use") && first.id) return { kind: "tool", id: first.id };
  if (rec.betaMessageId && rec.blockIndex !== undefined) return { kind: "response", id: `${rec.betaMessageId}:${rec.blockIndex}` };
  if (m.uuid) return { kind: "message", id: ((rec.splitBlockUuid as string | undefined) ?? (m.uuid as string)) };
  if (rec.betaMessageId) return { kind: "response", id: `${rec.betaMessageId}:${first?.type ?? ""}` };
  return undefined;
}
function messageBaseKey(m: ChatMessage): string {
  const id = messageIdentity(m);
  if (id === undefined) return `n${m.type}`;
  if (id.kind === "tool") return `t${id.id}`;
  if (id.kind === "response") return `b${id.id}`;
  return `u${id.id}`;
}
function messageKeys(messages: ChatMessage[]): string[] {
  const counts = new Map<string, number>();
  const used = new Set<string>();
  return messages.map((m) => {
    const base = `${messageBaseKey(m)}${(m as ChatMessage & Record<string, unknown>).isEmpty ? "~" : ""}`;
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);
    let key = n === 1 ? base : `${base}#${n}`;
    while (used.has(key)) key += "#";
    used.add(key);
    return key;
  });
}

/* ── 行分类辅助（j$ 树 @188391-188479）── */
/** WC @3618xxx —— origin 是带 task-notification 的宿主行（subkind 为空） */
function isTaskNotificationOrigin(origin: unknown): boolean {
  if (origin === undefined) return true;
  const o = origin as { kind?: string; subkind?: string };
  return o.kind === "task-notification" && o.subkind === undefined;
}
/** VUe @3632586 —— 单文本通知行判定缓存 */
const noticeOnlyCache = new WeakMap<object, boolean>();
/** aqt @3632596 —— 只有 task-notification 摘要、无额外内容的用户行 */
function isBareNotificationRow(m: ChatMessage): boolean {
  if (m.type !== "user") return false;
  if (!isTaskNotificationOrigin(m.origin)) return false;
  const first = m.content[0]?.content;
  if (first?.type !== "text") return false;
  const parsed = SN(first.text);
  return parsed !== null && parsed.summary !== "" && !parsed.hasTrailingContent;
}
/** KUe @3632588 —— 带 WeakMap 缓存的通知行判定（j$ 树折叠用） */
function isNoticeOnlyUserRow(m: ChatMessage): boolean {
  const key = m as unknown as object;
  const cached = noticeOnlyCache.get(key);
  if (cached !== undefined) return cached;
  const result = isBareNotificationRow(m);
  noticeOnlyCache.set(key, result);
  return result;
}
/** $Ue @3632896 —— 对端消息行判定缓存 */
const peerNoticeCache = new WeakMap<object, boolean>();
/** cqt @3633002 —— 对端消息单文本行（d8 解析成功且 origin 与之匹配；c8 = origin 缺失） */
function isBarePeerRow(m: ChatMessage): boolean {
  if (m.type !== "user" || (m as ChatMessage & Record<string, unknown>).parentToolUseId !== undefined) return false;
  if (m.content.length !== 1) return false;
  const first = m.content[0]?.content;
  if (first?.type !== "text") return false;
  const parsed = d8(first.text);
  if (parsed === null) return false;
  const origin = m.origin as { kind?: string; senderTaskId?: string } | undefined;
  return matchesPeerOrigin(origin, parsed) || origin === undefined;
}
/** l8 @3618993 —— origin 与解析出的 peer message 是否匹配（channel 对 channel，其余按 senderTaskId） */
function matchesPeerOrigin(
  origin: { kind?: string; senderTaskId?: string } | undefined,
  peerMessage: { kind?: string; tail?: string },
): boolean {
  if (peerMessage.kind === "channel") return origin?.kind === "channel";
  if (origin?.kind !== "peer") return false;
  const hasSenderTaskId = origin.senderTaskId !== undefined;
  if (peerMessage.kind === "agent" ? !hasSenderTaskId : hasSenderTaskId) return false;
  return peerMessage.tail !== "descendant" || hasSenderTaskId;
}
/** LN @3632898 —— 带缓存的对端消息行判定 */
function isPeerNoticeRow(m: ChatMessage): boolean {
  const key = m as unknown as object;
  const cached = peerNoticeCache.get(key);
  if (cached !== undefined) return cached;
  const result = isBarePeerRow(m);
  peerNoticeCache.set(key, result);
  return result;
}
/** 原 Fpe/lqt —— 本地命令回显单文本行 */
function isLocalCommandRow(m: ChatMessage): boolean {
  if (m.type !== "user" || (m as ChatMessage & Record<string, unknown>).parentToolUseId !== undefined) return false;
  if (m.content.length !== 1) return false;
  const first = m.content[0]?.content;
  if (first?.type !== "text") return false;
  return false; // d8 文本解析裁剪
}
/** 原 dqt —— meta/compact/refusal 行 */
const isSyntheticRow = (m: ChatMessage): boolean =>
  m.type === "meta" || m.type === "compact" || m.type === "refusal_fallback";
/** 原 Bpe/kN —— 是否非人来源行 */
function isNonHumanRow(m: ChatMessage): boolean {
  const rec = m as ChatMessage & Record<string, unknown>;
  if (m.isSynthetic === true) return true;
  const origin = m.origin as { kind?: string } | undefined;
  if (origin !== undefined) return origin.kind !== "human";
  if (m.content.some((b) => b.content.type !== "text")) return false;
  return !isMediaOnlyContent(m.content);
}
/** 原 IN —— 可见用户行 */
const isRenderableUserRow = (m: ChatMessage): boolean =>
  !(m as ChatMessage & Record<string, unknown>).isEmpty &&
  (m as ChatMessage & Record<string, unknown>).parentToolUseId === undefined &&
  m.isSynthetic !== true &&
  !isNoticeOnlyUserRow(m) &&
  !isPeerNoticeRow(m) &&
  !isLocalCommandRow(m);
/** 原 u8 —— 有可见文本 */
const hasRenderableText = (m: ChatMessage): boolean => m.content.some((b) => b.content.type === "text" && !blockIsEmptyText(b));
/** 原 q$ —— SendUserFile 调用 */
const hasSendUserFile = (m: ChatMessage): boolean => m.content.some((b) => blockToolName(b) === SEND_USER_FILE_TOOL);
/** 原 j$ @188391 —— 回合起始（用户提示）行；export 供语义钉死测试（audit2-shell） */
export function isTurnStartMessage(m: ChatMessage | undefined): boolean {
  if (m === undefined || m.type !== "user") return false;
  const rec = m as ChatMessage & Record<string, unknown>;
  // 原体 @188392：if (e.isEmpty || e.parentToolUseId || e.isSynthetic) return !1
  // —— 真值判定链；parentToolUseId 空串（falsy）不挡回合起始
  if (rec.isEmpty || rec.parentToolUseId || m.isSynthetic) return false;
  if (rec.foldedIntoTurn) return false;
  let t = isMediaOnlyContent(m.content);
  for (const b of m.content) {
    const inner = b.content as { type?: string };
    if (inner.type === "ideDiagnostics") return false;
    if (inner.type === "text") t = true;
  }
  return t;
}

/* ── 回合组日期分隔辅助树（原 Hd @186494 / afe @190952 / e4 @190965 /
 *    k0 @186163 / av @186160 / cKt/E$e @191006 / mj @191009 / bj @191017 /
 *    L$e @190999。MessageRow.tsx:3981/3990 同源未导出——树内按模块局部副本
 *    惯例在此转写，供 $u @304737-304742 的 d0 链使用） ── */
type TimeDisplayLike = { timeZone?: string };
const KHe = "(no content)"; // 原 @186009
/** 原 Hd @186494 —— 文本块是否为脱敏占位 */
function HdDate(c: { text?: string }): boolean {
  return !c.text?.trim() || c.text.trim() === KHe;
}
/** 原 afe @190952 —— 行是否值得显示时间戳 */
function afeDate(message: ChatMessage): boolean {
  if (message.type === "user") {
    return message.content.some(
      (b) => b.content.type === "text" || b.content.type === "image" || b.content.type === "document",
    );
  }
  return (
    message.type === "assistant" &&
    message.content.some((b) => b.content.type === "text" && !HdDate(b.content as { text?: string }))
  );
}
/** 原 e4 @190965 —— 行的创建时间（流式/无时间 → undefined） */
function e4Date(message: ChatMessage): number | undefined {
  if (
    !afeDate(message) ||
    message.content.some((b) => b.isPartial) ||
    !Number.isFinite(message.createdAt as number)
  ) {
    return;
  }
  return message.createdAt;
}
/** 原 k0 @186163 —— Intl.DateTimeFormat 缓存 */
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
/** 原 av @186160 —— 时区合并 */
function av(options: Intl.DateTimeFormatOptions, timeZone: string | undefined): Intl.DateTimeFormatOptions {
  return timeZone ? { ...options, timeZone } : options;
}
/** 原 cKt/E$e @191006 —— 日期档 options */
const cKt: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
const E$e: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
/** 原 mj @191009 —— YYYY-MM-DD（日界键） */
function mj(e: TimeDisplayLike, t: number): string {
  const n = k0("en-US", av(cKt, e.timeZone)).formatToParts(new Date(t));
  const i = (o: string) => n.find((r) => r.type === o)?.value ?? "";
  return `${i("year")}-${i("month")}-${i("day")}`;
}
/** 原 bj @191017 —— 同年省年份的日期文案 */
function bj(e: TimeDisplayLike, t: number, n: number = Date.now()): string {
  const i = mj(e, t).slice(0, 4) === mj(e, n).slice(0, 4);
  return k0("en-US", av(i ? E$e : { ...E$e, year: "numeric" }, e.timeZone)).format(new Date(t));
}
/** 原 L$e @190999 —— 首个时间戳与每个日界处放行，其余 undefined */
function L$e(e: TimeDisplayLike, t: Array<number | undefined>): Array<number | undefined> {
  let n: number | undefined;
  return t.map((i) => {
    if (i === undefined) return;
    const o = n === undefined || mj(e, n) !== mj(e, i);
    n = i;
    return o ? i : undefined;
  });
}

/* ── zpe 主体（@188480-188680）── */
interface SubagentSpan {
  use: number;
  end: number | undefined;
}
function collectSubagentSpans(messages: ChatMessage[]): { subagentSpans: SubagentSpan[] } {
  const ends = new Map<string, number>();
  const starts: Array<{ id: string; pos: number }> = [];
  for (let o = 0; o < messages.length; o++) {
    const m = messages[o];
    for (const b of m.content) {
      if (m.type === "assistant" && b.content.type === "tool_use" && isSubagentTool(blockToolName(b) ?? "")) {
        starts.push({ id: blockToolId(b) ?? "", pos: o });
      }
      if (m.type === "user" && b.content.type === "tool_result") {
        ends.set((b.content as { tool_use_id?: string }).tool_use_id ?? "", o);
      }
    }
  }
  return { subagentSpans: starts.map(({ id, pos }) => ({ use: pos, end: ends.get(id) })) };
}
function isInsideSubagentSpan(spans: { subagentSpans: SubagentSpan[] }, idx: number): boolean {
  return spans.subagentSpans.some((s) => s.use < idx && (s.end === undefined || s.end > idx));
}
function isEngineSurfaceSubagent(m: ChatMessage, spans: { subagentSpans: SubagentSpan[] }, idx: number, total: number): boolean {
  const rec = m as ChatMessage & Record<string, unknown>;
  return (rec.sdkParentToolUseId === undefined || idx < total) && isInsideSubagentSpan(spans, idx);
}
export interface FocusFold {
  key: string;
  memberKeys: Set<string>;
  messages: Array<{ idx: number; msg: ChatMessage }>;
  toolCallCount: number;
  errorCount: number;
  agentCallRunning: boolean;
  hiddenRenderableCount: number;
  thinkingOnly: boolean;
  thinkingMillis: number | null;
  thinkingStreaming: boolean;
  pendingToolName: string | undefined;
  progress: "live" | "provisionallySettled" | "settled";
  firstIdx: number;
  keyRows: [number, number];
}
export type FocusItem =
  | { kind: "message"; idx: number; msg: ChatMessage }
  | { kind: "fold"; fold: FocusFold }
  | { kind: "todo"; idx: number; content: ToolUseBlock };

function todoListFromInput(input: unknown): unknown[] | undefined {
  return typeof input === "object" && input !== null && "todos" in (input as Record<string, unknown>)
    ? ((input as Record<string, unknown>).todos as unknown[])
    : undefined;
}
/** 原 fqt/QUe —— 最新完成的 TodoWrite 块（w） */
function findTodoBlock(messages: ChatMessage[], spans: { subagentSpans: SubagentSpan[] }, total: number): { idx: number; content: ToolUseBlock } | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.type !== "assistant" || isSubagentFrame(m) || isEngineSurfaceSubagent(m, spans, i, total)) continue;
    const b = [...m.content].reverse().find(
      (b2) =>
        b2.content.type === "tool_use" &&
        blockToolName(b2) === TODO_TOOL &&
        !blockIsPartial(b2) &&
        (blockToolResult(b2) as { is_error?: boolean } | undefined)?.is_error !== true &&
        todoListFromInput((b2.content as { input?: unknown }).input) !== undefined,
    );
    if (b === undefined) continue;
    const todos = todoListFromInput((b.content as { input?: unknown }).input);
    return todos !== undefined && todos.length > 0 ? { idx: i, content: b } : undefined;
  }
  return undefined;
}
/** 原 qUe —— 组键尾段 */
function foldKeyTail(m: ChatMessage): string {
  const id = messageIdentity(m);
  if (id === undefined) return `ts${(m as ChatMessage & Record<string, unknown>).timestamp ?? ""}`;
  return id.kind === "tool" ? `t${id.id}` : id.id;
}
/** 原 pqt —— 单回合内折叠分组构建 */
function buildFoldGroups(
  out: FocusItem[],
  messages: ChatMessage[],
  start: number,
  end: number,
  busy: boolean,
  lastAssistantIdx: number,
  hiddenFn: (name: string) => boolean,
  spans: { subagentSpans: SubagentSpan[] },
  todo: { idx: number; content: ToolUseBlock } | undefined,
  teleportedCount: number,
  engineTools: ReadonlySet<string>,
): void {
  let streaming = busy && (end === messages.length || (lastAssistantIdx >= start && lastAssistantIdx < end));
  let pendingAssistantIdx = -1;
  if (streaming) {
    for (let L = end - 1; L >= start; L--) {
      const m = messages[L];
      if (m.type === "assistant" && !m.isSynthetic && !isSubagentFrame(m) && hasRenderableText(m) && !isInsideSubagentSpan(spans, L)) {
        pendingAssistantIdx = L;
        break;
      }
    }
  }
  const pendingBetaId = pendingAssistantIdx === -1 ? undefined : (messages[pendingAssistantIdx] as ChatMessage & Record<string, unknown>).betaMessageId as string | undefined;
  const isBeforePending = (m: ChatMessage, idx: number): boolean => idx < pendingAssistantIdx && !isSubagentFrame(m);
  const isNewerThanPending = (m: ChatMessage, idx: number): boolean =>
    isBeforePending(m, idx) && pendingBetaId !== undefined && (m as ChatMessage & Record<string, unknown>).betaMessageId !== undefined && (m as ChatMessage & Record<string, unknown>).betaMessageId !== pendingBetaId;
  let provisionallySettled = false;
  if (streaming && end < messages.length) {
    let unsettled = false;
    for (let R = start; R < end && !unsettled; R++) {
      const m = messages[R];
      if (m.type !== "assistant") continue;
      for (const b of m.content) {
        if (b.content.type === "tool_use") {
          if (blockToolResult(b) === undefined && !isNewerThanPending(m, R)) {
            unsettled = true;
            break;
          }
        } else if (blockIsPartial(b) && !isBeforePending(m, R)) {
          unsettled = true;
          break;
        }
      }
    }
    if (!unsettled) {
      streaming = false;
      provisionallySettled = true;
    }
  }
  if ((streaming || provisionallySettled) && lastAssistantIdx >= start && lastAssistantIdx < end) {
    for (let L = lastAssistantIdx + 1; L < end; L++) {
      const m = messages[L];
      if (m.type === "user" && isRenderableUserRow(m) && !isNoticeOnlyUserRow(m)) {
        streaming = false;
        provisionallySettled = false;
        break;
      }
    }
  }
  const inEngineSubagent = (m: ChatMessage, idx: number): boolean => {
    const rec = m as ChatMessage & Record<string, unknown>;
    if ((rec.sdkParentToolUseId !== undefined || rec.parentToolUseId !== undefined) && idx >= teleportedCount) return false;
    return spans.subagentSpans.some((s) => s.use < idx && (s.end === undefined ? streaming && s.use >= start : s.end > idx));
  };
  const foldable: Array<{ idx: number; msg: ChatMessage }> = [];
  const visible: boolean[] = [];
  for (let L = start; L < end; L++) {
    const m = messages[L];
    const D =
      m.type === "user"
        ? isRenderableUserRow(m)
        : isSyntheticRow(m) ||
          (m.type === "assistant" &&
            (m.isSynthetic ? hasRenderableText(m) : !isSubagentFrame(m) && (hasRenderableText(m) || hasSendUserFile(m)) && !inEngineSubagent(m, L)));
    visible.push(D);
    if (!D) foldable.push({ idx: L, msg: m });
  }
  if (foldable.length === 0) {
    for (let L = start; L < end; L++) out.push({ kind: "message", idx: L, msg: messages[L] });
    return;
  }
  const todoBlock = todo !== undefined && todo.idx >= start && todo.idx < end && !visible[todo.idx - start] ? todo : undefined;
  const runs: Array<Array<{ idx: number; msg: ChatMessage }>> = [];
  for (const item of foldable) {
    const last = runs.at(-1);
    if (last !== undefined && last.at(-1)!.idx === item.idx - 1) last.push(item);
    else runs.push([item]);
  }
  const turnKey = messages[start].uuid ?? start;
  const seenKeys = new Set<string>();
  const byFirstIdx = new Map<number, FocusFold>();
  runs.forEach((run) => {
    let toolCallCount = 0;
    let errorCount = 0;
    let agentCallRunning = false;
    let hiddenRenderableCount = 0;
    let thinkingMillis: number | null = null;
    let pendingToolName: string | undefined = undefined;
    let hasPending = false;
    let hasErrorBlock = false;
    let hasRenderableBlock = false;
    for (const { idx, msg } of run) {
      if (msg.type !== "assistant") {
        if (msg.type === "user" && isPeerNoticeRow(msg)) hiddenRenderableCount++;
        continue;
      }
      if (msg.hiddenFromChat) continue;
      const renderable = !(msg as ChatMessage & Record<string, unknown>).isEmpty;
      for (const b of msg.content) {
        if (todoBlock !== undefined && b === todoBlock.content) continue;
        if (b.content.type !== "tool_use") {
          if (hasThinkingBlock(b)) {
            hasRenderableBlock = true;
            if (renderable) {
              if (blockIsPartial(b)) {
                if (!isBeforePending(msg, idx)) thinkingStreamingFlag = true;
              } else {
                const dur = (b.content as { durationMillis?: number | null }).durationMillis;
                if (dur !== null && dur !== undefined) thinkingMillis = (thinkingMillis ?? 0) + dur;
              }
            }
          } else if (b.content.type !== "text" || !blockIsEmptyText(b)) {
            hasRenderableBlock = true;
            if (renderable) hasErrorBlock = true;
          }
          continue;
        }
        if (hiddenFn(blockToolName(b) ?? "")) continue;
        const result = blockToolResult(b);
        if (streaming && result === undefined && !isNewerThanPending(msg, idx)) {
          hasPending = false;
          pendingToolName = hasPending ? undefined : blockToolName(b);
        }
        if (!renderable) continue;
        hasRenderableBlock = true;
        toolCallCount++;
        // 原 Ipe @188084：父工具 id ∈ engineTools（运行中的引擎调用集合）
        const parentToolUseId =
          ((msg as ChatMessage & Record<string, unknown>).sdkParentToolUseId as string | undefined) ??
          ((msg as ChatMessage & Record<string, unknown>).parentToolUseId as string | undefined);
        const isAgentPending = result === undefined && parentToolUseId !== undefined && engineTools.has(parentToolUseId);
        if (isAgentPending) agentCallRunning = true;
        if (
          (result as { is_error?: boolean } | undefined)?.is_error ||
          (result === undefined && !isAgentPending && ((!streaming && !isAgentPending) || isNewerThanPending(msg, idx)))
        ) {
          errorCount++;
        }
        if (result === undefined && isAgentPending) hasErrorBlock = true;
      }
      if (renderable && hasRenderableBlock) hiddenRenderableCount++;
    }
    if (!(hiddenRenderableCount > 0 || toolCallCount > 0 || (streaming && pendingToolName !== undefined))) return;
    const renderableRun = run.filter(({ msg }) => !isNoticeOnlyUserRow(msg));
    const stripped = todoBlock === undefined
      ? renderableRun
      : renderableRun.flatMap(({ idx, msg }) => {
          if (!msg.content.includes(todoBlock.content)) return [{ idx, msg }];
          const rest = msg.content.filter((b) => b !== todoBlock.content);
          return rest.length === 0 ? [] : [{ idx, msg: { ...msg, content: rest } as ChatMessage }];
        });
    const firstOfRun = renderableRun[0] ?? run[0];
    let key = `focus-fold-${turnKey}-${foldKeyTail(firstOfRun.msg)}`;
    if (seenKeys.has(key)) key = `${key}-i${firstOfRun.idx - start}`;
    seenKeys.add(key);
    byFirstIdx.set(run[0].idx, {
      key,
      memberKeys: new Set(renderableRun.map(({ msg }) => `${turnKey}:${foldKeyTail(msg)}`)),
      messages: stripped,
      toolCallCount,
      errorCount,
      agentCallRunning,
      hiddenRenderableCount,
      thinkingOnly: toolCallCount === 0 && hiddenRenderableCount > 0 && !hasErrorBlock,
      thinkingMillis,
      thinkingStreaming: streaming && thinkingStreamingFlag,
      pendingToolName: streaming ? pendingToolName : undefined,
      progress: streaming ? "live" : provisionallySettled ? "provisionallySettled" : "settled",
      firstIdx: (stripped[0] ?? run[0]).idx,
      keyRows: [start, firstOfRun.idx],
    });
  });
  for (let L = start; L < end; L++) {
    if (visible[L - start]) {
      out.push({ kind: "message", idx: L, msg: messages[L] });
      continue;
    }
    const fold = byFirstIdx.get(L);
    if (fold !== undefined) out.push({ kind: "fold", fold });
    if (todoBlock !== undefined && L === todoBlock.idx) out.push({ kind: "todo", idx: L, content: todoBlock.content });
  }
}
let thinkingStreamingFlag = false;
/** 原 zpe @188480 —— focus-view 分组主入口 */
export function groupFocusItems(
  messages: ChatMessage[],
  busy: boolean,
  hiddenFn: (name: string) => boolean,
  teleportedCount = 0,
  engineTools: ReadonlySet<string> = ENGINE_TOOLS_EMPTY,
): FocusItem[] {
  thinkingStreamingFlag = false;
  const spans = collectSubagentSpans(messages);
  const todo = findTodoBlock(messages, spans, teleportedCount);
  const items: FocusItem[] = [];
  let cursor = 0;
  while (cursor < messages.length) {
    let end = cursor + 1;
    while (end < messages.length && !isTurnStartMessage(messages[end])) end++;
    buildFoldGroups(items, messages, cursor, end, busy, lastAssistantIdxOf(messages), hiddenFn, spans, todo, teleportedCount, engineTools);
    cursor = end;
  }
  // 非 ANT 构建(官方 2.1.317,原 URt @278318:!window.IS_ANT → 每帧独立分组;
  // Sae 折叠头为死代码——bundle 内零调用):每条消息独立渲染,无折叠行。
  // 工具卡内联、pending 工具块内嵌权限卡(MessageRow)。此前 fold 逻辑为过度
  // 实现 → 单工具调用被折叠成 "1 tool call" 行,与原版对话视图不符。
  const flat: FocusItem[] = [];
  for (const item of items) {
    if (item.kind === "fold") {
      for (const { idx, msg } of item.fold.messages) flat.push({ kind: "message", idx, msg });
    } else {
      flat.push(item);
    }
  }
  return flat;
}
function lastAssistantIdxOf(messages: ChatMessage[]): number {
  for (let d = messages.length - 1; d >= 0; d--) {
    if (messages[d].type === "assistant" && !messages[d].isSynthetic) return d;
  }
  return -1;
}
/** 原 Ppe @1883xx —— focus 项按回合起始再分组 */
export function groupItemsIntoTurns(
  items: FocusItem[],
  isTurnStart: (item: FocusItem) => boolean,
  keyOf: (item: FocusItem) => string,
): Array<{ key: string; globalStart: number; items: FocusItem[] }> {
  const groups: Array<{ key: string; globalStart: number; items: FocusItem[] }> = [];
  items.forEach((item, r) => {
    if (isTurnStart(item)) groups.push({ items: [item], globalStart: r, key: `turn-${keyOf(item)}` });
    else if (groups.length === 0) groups.push({ items: [item], globalStart: r, key: "turn-lead" });
    else groups.at(-1)!.items.push(item);
  });
  return groups;
}
/* ── sDt @281974 —— 折叠展开键调谐 ── */
interface FoldMembership {
  members: Map<string, Set<string>>;
  liveKeys: Set<string>;
  latchedKeys: Set<string>;
}
function foldMembershipOf(items: FocusItem[] | null, latched: Set<string>): FoldMembership {
  const members = new Map<string, Set<string>>();
  const liveKeys = new Set<string>();
  const latchedKeys = new Set<string>();
  if (!items) return { members, liveKeys, latchedKeys };
  for (const item of items) {
    if (item.kind !== "fold") continue;
    members.set(item.fold.key, item.fold.memberKeys);
    switch (item.fold.progress) {
      case "settled":
        for (const k of item.fold.memberKeys) latched.add(k);
        break;
      case "live":
      case "provisionallySettled": {
        let latchedNow = false;
        for (const k of item.fold.memberKeys) {
          if (latched.has(k)) {
            latchedNow = true;
            break;
          }
        }
        if (latchedNow) latchedKeys.add(item.fold.key);
        else liveKeys.add(item.fold.key);
        break;
      }
    }
  }
  return { members, liveKeys, latchedKeys };
}
function reconcileExpansionKeys(keys: Set<string>, flipped: boolean, prev: FoldMembership, next: FoldMembership): Set<string> {
  if (flipped) return keys.size > 0 ? new Set() : keys;
  if (keys.size === 0) return keys;
  let result: Set<string> | undefined;
  const unattached: string[] = [];
  const collapsedLive: string[] = [];
  for (const key of keys) {
    if (!next.members.has(key)) unattached.push(key);
    else if (!next.liveKeys.has(key) && prev.liveKeys.has(key)) collapsedLive.push(key);
  }
  if (collapsedLive.length > 0) {
    result = new Set(keys);
    for (const key of collapsedLive) result.delete(key);
  }
  if (unattached.length === 0) return result ?? keys;
  const ownerOf = new Map<string, { key: string; kind: "live" | "settled" | "latched" } | null>();
  for (const [foldKey, members] of next.members) {
    const kind = next.latchedKeys.has(foldKey) ? "latched" : next.liveKeys.has(foldKey) ? "live" : "settled";
    for (const member of members) ownerOf.set(member, ownerOf.has(member) ? null : { key: foldKey, kind });
  }
  for (const key of unattached) {
    const prevMembers = prev.members.get(key);
    if (prevMembers === undefined) continue;
    let liveOwner: string | undefined;
    let settledOwner: string | undefined;
    let latchedOwner: string | undefined;
    for (const member of prevMembers) {
      const owner = ownerOf.get(member);
      if (!owner) continue;
      if (owner.kind === "live") {
        liveOwner = owner.key;
        break;
      }
      if (owner.kind === "settled") settledOwner ??= owner.key;
      else latchedOwner ??= owner.key;
    }
    let target = liveOwner;
    if (target === undefined && settledOwner !== undefined) target = prev.liveKeys.has(key) ? undefined : settledOwner;
    else if (target === undefined && latchedOwner !== undefined) {
      if (prev.members.has(latchedOwner)) continue;
      target = latchedOwner;
    }
    if (target === undefined) {
      result ??= new Set(keys);
      result.delete(key);
      continue;
    }
    if (collapsedLive.includes(target)) {
      result ??= new Set(keys);
      result.delete(key);
      continue;
    }
    result ??= new Set(keys);
    result.delete(key);
    result.add(target);
  }
  return result ?? keys;
}
function pruneLatchedKeys(latched: Set<string>, items: FocusItem[] | null): void {
  if (!items) return;
  const attached = new Set<string>();
  for (const item of items) {
    if (item.kind === "fold") for (const k of item.fold.memberKeys) attached.add(k);
  }
  for (const key of [...latched]) if (!attached.has(key)) latched.delete(key);
}
/** 原 sDt —— 折叠键调谐 hook（G/At/Z → useRef/useMemo/useEffect） */
export function useFoldExpansion(
  keys: Set<string>,
  setKeys: (updater: (prev: Set<string>) => Set<string>) => void,
  items: FocusItem[] | null,
  focusViewEnabled: boolean,
): { reconciled: Set<string>; update: (fn: (prev: Set<string>) => Set<string>) => void } {
  const latchedRef = useRef(new Set<string>());
  const membership = useMemo(() => foldMembershipOf(items, latchedRef.current), [items]);
  const flipsRef = useRef(0);
  const enabledRef = useRef(focusViewEnabled);
  const flips = flipsRef.current + (focusViewEnabled === enabledRef.current ? 0 : 1);
  const snapshot = useMemo(() => ({ membership, flips }), [membership, flips]);
  const historyRef = useRef(new WeakMap<Set<string>, typeof snapshot>()).current;
  if (!historyRef.has(keys)) historyRef.set(keys, snapshot);
  const prevSnapshot = historyRef.get(keys) ?? snapshot;
  const reconciled =
    prevSnapshot.membership === snapshot.membership && prevSnapshot.flips === snapshot.flips
      ? keys
      : reconcileExpansionKeys(keys, prevSnapshot.flips !== snapshot.flips, prevSnapshot.membership, snapshot.membership);
  useEffect(() => {
    enabledRef.current = focusViewEnabled;
    flipsRef.current = snapshot.flips;
    setKeys((prev) => {
      const next = reconcileExpansionKeys(prev, false, prevSnapshot.membership, snapshot.membership);
      historyRef.set(next, snapshot);
      return next;
    });
    pruneLatchedKeys(latchedRef.current, items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, focusViewEnabled]);
  return { reconciled, update: (fn) => setKeys((prev) => fn(reconcileExpansionKeys(prev, false, snapshot.membership, snapshot.membership))) };
}
/* ── rVe @188880 —— 子代理任务映射（按折叠键归组 + 尾部）── */
export function mapSubagentTasksToGroups(
  items: FocusItem[],
  tasks: Iterable<Record<string, unknown>>,
): { byFoldKey: Map<string, Array<Record<string, unknown>>>; tail: Array<Record<string, unknown>> } {
  const byFoldKey = new Map<string, Array<Record<string, unknown>>>();
  const all: Array<Record<string, unknown>> = [];
  const byToolUseId = new Map<string, Record<string, unknown>>();
  for (const task of tasks) {
    all.push(task);
    if (task.toolUseId !== undefined) byToolUseId.set(task.toolUseId as string, task);
  }
  if (all.length === 0) return { byFoldKey, tail: [] };
  const assigned = new Set<string>();
  let lastFoldWithTools: string | undefined;
  for (const item of items) {
    if (item.kind !== "fold") continue;
    if (item.fold.toolCallCount > 0) lastFoldWithTools = item.fold.key;
    if (byToolUseId.size === 0) continue;
    let matched: Array<Record<string, unknown>> | undefined;
    for (const { msg } of item.fold.messages) {
      for (const b of msg.content) {
        if (b.content.type !== "tool_use") continue;
        const task = byToolUseId.get(blockToolId(b) ?? "");
        if (task === undefined || assigned.has(task.taskId as string)) continue;
        assigned.add(task.taskId as string);
        matched ??= [];
        matched.push(task);
      }
    }
    if (matched !== undefined) byFoldKey.set(item.fold.key, matched);
  }
  const tail = all.filter((task) => !assigned.has(task.taskId as string));
  if (tail.length === 0) return { byFoldKey, tail: [] };
  tail.sort((a, b) => Number(a.startTime ?? 0) - Number(b.startTime ?? 0));
  if (lastFoldWithTools === undefined) return { byFoldKey, tail };
  const existing = byFoldKey.get(lastFoldWithTools);
  if (existing === undefined) byFoldKey.set(lastFoldWithTools, tail);
  else existing.push(...tail);
  return { byFoldKey, tail: [] };
}
/* ── fold 小件（@281571-282010）── */
const focusFoldStyles = {
  focusFoldRow: "focusFoldRow_29QDkQ",
  runningLabel: "runningLabel_29QDkQ",
};
function pluralize(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
/** 原 ZLe —— 折叠摘要文本 */
function foldSummaryText(fold: FocusFold): string {
  if (fold.toolCallCount > 0) {
    const n = pluralize(fold.toolCallCount, "tool call");
    return fold.errorCount > 0 ? `${n} · ${fold.errorCount} failed` : n;
  }
  if (fold.thinkingOnly) {
    if (fold.thinkingStreaming) return "Thinking…";
    return fold.thinkingMillis !== null ? `Thought for ${Math.max(1, Math.round(fold.thinkingMillis / 1000))}s` : "Thinking";
  }
  const t = Math.max(fold.hiddenRenderableCount, 1);
  return pluralize(t, "hidden step");
}
/** 原 jAt —— 运行中标签 */
function foldRunningLabel(fold: FocusFold, permissionPending: boolean): string | null {
  if (fold.progress !== "live") return null;
  if (fold.pendingToolName !== undefined) {
    if (permissionPending) return "Waiting for permission…";
    if (fold.pendingToolName === ENGINE_TOOL) return "Waiting for your answer…";
    return `Running ${fold.pendingToolName}…`;
  }
  return fold.thinkingStreaming ? "Thinking…" : null;
}
/** 原 rRn/KAt —— 状态点类 */
function foldDotClass(fold: FocusFold, permissionPending: boolean): string {
  const running = foldRunningLabel(fold, permissionPending) !== null || fold.thinkingStreaming || fold.agentCallRunning;
  if (running) return "dotProgress_07S1Yg";
  if (fold.errorCount > 0) return "dotFailure_07S1Yg";
  return "dotSuccess_07S1Yg";
}
/** 原 qAt —— todo 行状态点 */
function todoDotClass(result: unknown, busy: boolean): string {
  if (result !== undefined) {
    return (result as { is_error?: boolean }).is_error ? "dotFailure_07S1Yg" : "dotSuccess_07S1Yg";
  }
  return busy ? "dotProgress_07S1Yg" : "dotFailure_07S1Yg";
}
/** 原 GAt —— 卸载时焦点回落 */
function useFocusFallbackOnUnmount(ref: React.RefObject<HTMLElement | null>, fallback: React.RefObject<HTMLElement | null> | undefined): void {
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el !== null && el.contains(document.activeElement) && document.hasFocus()) {
        fallback?.current?.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
/** 原 YAt —— 折叠头 */
function FocusFoldRow({
  fold,
  isExpanded,
  onToggleExpanded,
  permissionPending = false,
  rowRef,
  focusFallbackRef,
}: {
  fold: FocusFold;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  permissionPending?: boolean;
  rowRef?: (el: HTMLDivElement | null) => void;
  focusFallbackRef?: React.RefObject<HTMLElement | null> | undefined;
}) {
  const selfRef = useRef<HTMLDivElement | null>(null);
  useFocusFallbackOnUnmount(selfRef, focusFallbackRef);
  const runningLabel = foldRunningLabel(fold, permissionPending);
  const dotClass = foldDotClass(fold, permissionPending);
  return (
    <div
      ref={(el) => {
        selfRef.current = el;
        rowRef?.(el);
      }}
      className={`${focusFoldStyles.focusFoldRow} ${Bt.timelineMessage} ${dotClass}`}
      onClick={onToggleExpanded}
      onKeyDown={(c) => {
        if (c.key === "Enter" || c.key === " ") {
          c.preventDefault();
          onToggleExpanded();
        }
      }}
      role="button"
      tabIndex={0}
      aria-expanded={isExpanded}
      data-testid="focus-fold-row"
    >
      {runningLabel !== null ? (
        <>
          <label className={focusFoldStyles.runningLabel}>{runningLabel}</label>
          {fold.toolCallCount > 0 && <span>{foldSummaryText(fold)}</span>}
        </>
      ) : (
        <label>{foldSummaryText(fold)}</label>
      )}
      {isExpanded ? <span aria-hidden="true">▾</span> : <span aria-hidden="true">▸</span>}
    </div>
  );
}
/** 原 XAt —— 折叠尾（收起） */
function FocusFoldEndRow({
  fold,
  onCollapse,
  permissionPending = false,
  rowRef,
}: {
  fold: FocusFold;
  onCollapse: () => void;
  permissionPending?: boolean;
  rowRef?: (el: HTMLDivElement | null) => void;
}) {
  const dotClass = foldDotClass(fold, permissionPending);
  return (
    <div
      ref={rowRef}
      className={`${focusFoldStyles.focusFoldRow} ${Bt.timelineMessage} ${dotClass}`}
      onClick={onCollapse}
      onKeyDown={(s) => {
        if (s.key === "Enter" || s.key === " ") {
          s.preventDefault();
          onCollapse();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Collapse ${foldSummaryText(fold)}`}
      aria-expanded
      data-testid="focus-fold-end-row"
    >
      <label>Collapse</label>
      <span aria-hidden="true">▾</span>
    </div>
  );
}
/** 原 ZAt —— 折叠卸载焦点重置标记 */
function FoldFocusReset({
  foldKey,
  headerEls,
  endRowEls,
  focusFallbackRef,
}: {
  foldKey: string;
  headerEls: React.RefObject<Map<string, HTMLElement>>;
  endRowEls: React.RefObject<Map<string, HTMLElement>>;
  focusFallbackRef: React.RefObject<HTMLElement | null>;
}) {
  useLayoutEffect(() => {
    return () => {
      if (!document.hasFocus()) return;
      const header = headerEls.current?.get(foldKey);
      const end = endRowEls.current?.get(foldKey);
      if (header === undefined || end === undefined || !header.isConnected || !end.isConnected) return;
      for (let i = header.nextElementSibling; i !== null && i !== end; i = i.nextElementSibling) {
        if (i.contains(document.activeElement)) {
          focusFallbackRef.current?.focus({ preventScroll: true });
          return;
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foldKey]);
  return null;
}
/** 原 lDt —— todo 行（TodoWrite 卡体 + 状态点） */
function TodoRow({ content, context, session }: { content: ToolUseBlock; context: HostContext; session: SessionStore }) {
  const busy = (session.busy as { value: boolean }).value;
  const result = blockToolResult(content);
  const dotClass = todoDotClass(result, busy);
  const todoRenderer = basicToolRenderers.find((r) => r.name === TODO_TOOL);
  const body = todoRenderer
    ? todoRenderer.body(context as never, (content.content as { input?: unknown }).input as never, (result ?? undefined) as never, undefined, {} as never)
    : null;
  return (
    <div className={`${Bt.message} ${Bt.timelineMessage} ${dotClass}`}>
      {body}
    </div>
  );
}
/**
 * rDt @5485118 —— focus 折叠组下的「Run in background」行。
 * 候选 = 折叠组消息（剔除子代理行）里可移后台且尚未完成的 tool_use id，
 * 再与 foregroundCalls（原 Qpe）求交；非空才渲染（原 iDt，MessageRow 同一实现）。
 */
function RunInBackgroundRow({
  session,
  calls,
  focusFallback,
}: {
  session: SessionStore;
  calls: Array<Record<string, unknown>>;
  focusFallback?: React.RefObject<HTMLElement | null>;
}): ReactNode {
  const foreground = (session as unknown as { foregroundCalls?: { value: Map<unknown, string> | Set<string> } })
    .foregroundCalls?.value;
  const ids = intersectForeground(foreground ?? new Map(), backgroundableCallIds(calls as never));
  if (ids.length === 0) return null;
  return (
    <RunInBackgroundLine
      session={session as never}
      toolUseIds={ids}
      className={`${Bt.timelineMessage} ${backgroundLineClasses.focusRow}`}
      testId="focus-run-in-background-row"
      focusFallback={focusFallback}
    />
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 消息分组（原 WRt/Ppe 主路径简版）
 * ════════════════════════════════════════════════════════════════════ */

interface TurnGroup {
  key: string;
  messages: Array<{ idx: number; msg: ChatMessage }>;
  toolCallCount: number;
}

/** 回合边界 = 用户提示行（非 meta/非 synthetic/无 parentToolUseId/非 notAPrompt）；
 *  export 供语义钉死测试（同 isTurnStartMessage 惯例） */
export function isTurnStart(msg: ChatMessage): boolean {
  return (
    msg.type === "user" &&
    msg.notAPrompt !== true &&
    // 原体 @188392（j$ 同型，AGENTS.md §8 在案的 groupTurns 同型判定）：
    // if (e.isEmpty || e.parentToolUseId || e.isSynthetic) return !1 —— 真值判定链，
    // parentToolUseId 空串（falsy）不挡回合起始。此前 === undefined 严格判定为同型偏差。
    !((msg as ChatMessage & Record<string, unknown>).parentToolUseId) &&
    msg.isSynthetic !== true &&
    (msg as ChatMessage & Record<string, unknown>).hiddenFromChat !== true
  );
}

function groupTurns(messages: ChatMessage[]): TurnGroup[] {
  const groups: TurnGroup[] = [];
  let current: TurnGroup | null = null;
  messages.forEach((msg, idx) => {
    if (msg.hiddenFromChat === true) return;
    if (current === null || isTurnStart(msg)) {
      current = { key: msg.uuid ?? `turn-${groups.length}`, messages: [], toolCallCount: 0 };
      groups.push(current);
    }
    current.messages.push({ idx, msg });
    for (const block of msg.content) {
      if (block.content.type === "tool_use") current.toolCallCount++;
    }
  });
  return groups;
}

function messageKey(msg: ChatMessage, idx: number): string {
  return msg.uuid ?? `${msg.type}-${idx}`;
}

function countToolCalls(msgs: ChatMessage[]): number {
  let n = 0;
  for (const m of msgs) for (const b of m.content) if (b.content.type === "tool_use") n++;
  return n;
}

/* ════════════════════════════════════════════════════════════════════
 * 折叠回合小件（原 Sae 头 @303900 / XAt 收起行 —— 本 pass 简版真实现）
 * ════════════════════════════════════════════════════════════════════ */

const turnFoldStyles = {
  header: "turnHeader_UYAjqQ",
  chevron: "turnHeaderChevron_UYAjqQ",
  count: "turnHeaderCount_UYAjqQ",
  collapseRow: "turnCollapseRow_UYAjqQ",
};

function TurnHeader({
  isExpanded,
  onToggleExpanded,
  nToolCalls,
  rowRef,
}: {
  isExpanded: boolean;
  onToggleExpanded: () => void;
  nToolCalls: number;
  rowRef?: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div ref={rowRef} className={turnFoldStyles.header}>
      <button
        type="button"
        onClick={onToggleExpanded}
        aria-expanded={isExpanded}
        className={turnFoldStyles.chevron}
      >
        {isExpanded ? "▾" : "▸"}
      </button>
      <span className={turnFoldStyles.count}>
        {isExpanded
          ? nToolCalls > 0
            ? `${nToolCalls} tool ${nToolCalls === 1 ? "call" : "calls"}`
            : ""
          : `${nToolCalls} tool ${nToolCalls === 1 ? "call" : "calls"}`}
      </span>
    </div>
  );
}

function CollapseRow({
  onCollapse,
  rowRef,
}: {
  onCollapse: () => void;
  rowRef?: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div ref={rowRef} className={turnFoldStyles.collapseRow}>
      <button type="button" onClick={onCollapse}>
        Collapse
      </button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 附件解析（原 uj @190537 / f$e / Vqt / $qt / jqt 1:1 还原：图片/文本/PDF → { file, dataUrl }）
 * ════════════════════════════════════════════════════════════════════ */

const SUPPORTED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const TEXT_APP_MIMES = new Set([
  "application/json",
  "application/xml",
  "application/javascript",
  "application/typescript",
  "application/x-javascript",
  "application/x-typescript",
  "application/x-yaml",
  "application/yaml",
  "application/x-sh",
  "application/x-shellscript",
  "application/sql",
  "application/graphql",
  "application/toml",
  "application/x-toml",
]);
const TEXT_FILE_EXTS = new Set([
  "json", "yaml", "yml", "toml", "ini", "cfg", "conf", "config", "env", "properties",
  "js", "jsx", "ts", "tsx", "mjs", "cjs", "mts", "cts", "py", "pyw", "rb", "go", "rs",
  "java", "kt", "kts", "scala", "c", "h", "cpp", "hpp", "cc", "cxx", "cs", "fs", "fsx",
  "swift", "php", "pl", "pm", "lua", "r", "jl", "ex", "exs", "erl", "hrl", "clj", "cljs",
  "cljc", "elm", "hs", "ml", "mli", "v", "sv", "vhd", "vhdl", "asm", "s", "html", "htm",
  "xhtml", "xml", "svg", "css", "scss", "sass", "less", "vue", "svelte", "astro", "sh",
  "bash", "zsh", "fish", "ps1", "psm1", "psd1", "bat", "cmd", "csv", "tsv", "sql",
  "graphql", "gql", "prisma", "md", "mdx", "markdown", "rst", "txt", "text", "rtf",
  "tex", "latex", "org", "adoc", "asciidoc", "makefile", "cmake", "gradle", "dockerfile",
  "containerfile", "vagrantfile", "rakefile", "gemfile", "podfile", "fastfile", "brewfile",
  "procfile", "lock", "sum", "log", "diff", "patch", "gitignore", "gitattributes",
  "editorconfig", "prettierrc", "eslintrc", "babelrc", "npmrc", "nvmrc", "yarnrc",
]);
const TEXT_SPECIAL_NAMES = new Set(["license", "readme", "changelog", "authors", "contributors", "copying"]);

function classifyAttachmentFile(mime: string, name: string): "image" | "pdf" | "text" | "unsupported" {
  const m = mime.toLowerCase();
  if (SUPPORTED_IMAGE_MIMES.has(m)) return "image";
  if (m === "application/pdf") return "pdf";
  if (m.startsWith("text/") || TEXT_APP_MIMES.has(m)) return "text";
  const lower = name.toLowerCase();
  const ext = lower.split(".").pop();
  if ((ext && TEXT_FILE_EXTS.has(ext)) || TEXT_FILE_EXTS.has(lower) || TEXT_SPECIAL_NAMES.has(lower)) {
    return "text";
  }
  return "unsupported";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => resolve(String(ev.target?.result ?? ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function filesToAttachments(files: ArrayLike<File>): Promise<{ attachments: unknown[]; unsupportedFiles: string[] }> {
  const attachments: unknown[] = [];
  const unsupportedFiles: string[] = [];
  for (const file of Array.from(files)) {
    if (classifyAttachmentFile(file.type, file.name) === "unsupported") {
      unsupportedFiles.push(file.name);
      continue;
    }
    if (file.size === 0) {
      console.error("Empty file skipped:", file.name);
      continue;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      attachments.push({ file, dataUrl });
    } catch (err) {
      console.error("Error processing file:", err);
    }
  }
  return { attachments, unsupportedFiles };
}

function unsupportedNotice(names: string[]): string {
  if (names.length === 0) return "";
  const list =
    names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
  return `Unsupported file type${names.length > 1 ? "s" : ""}: ${list}. Supported types: images (PNG, JPG, GIF, WebP), text files, and PDFs. To reference unsupported files, please include its absolute file path in your prompt (using @ for paths inside your working directory, and entering the path for files outside).`;
}

/* ════════════════════════════════════════════════════════════════════
 * ChatArea 主体
 * ════════════════════════════════════════════════════════════════════ */

export interface ChatAreaProps {
  session: SessionStore & Record<string, any> & {
    isLoading: { value: boolean };
    error: { value: unknown };
    startupFailureReason: { value: unknown };
    loadFailed: { value: boolean };
    loadFromServer: (o?: { retry?: boolean }) => void;
    restartClaude: () => void;
    openHereAnyway: () => void;
    permissionRequests: { value: Array<{ id: string; toolName: string; toolUseId?: string; plugin?: unknown; inputs?: unknown }> };
    heldPrompts: { value: Array<{ uuid: string; message: ChatMessage; notice?: { type: string } }> };
    proactiveSuggestions: { value: unknown };
    awsAuthInProgress: { value?: { output: unknown; error: unknown } | null };
    autoModeAvailability: { value: string };
    stackInputActive: { value: boolean };
    chromeMcpState: { value: { status: string } };
    outputStyleList: { value?: unknown };
    config: { value?: { claudeSettings?: unknown } };
    feedbackDialog: { value?: { report: string; onSent?: () => void } | null };
    feedbackSavedLocally: unknown;
    pendingPluginInstall?: { value?: unknown };
    pluginReloadFailed: unknown;
    engineSurface?: unknown;
    // 会话操作（对话框数据源）
    getMcpServers: (a?: unknown) => Promise<unknown>;
    setMcpServerEnabled: (n: string, e: boolean) => Promise<void>;
    reconnectMcpServer: (n: string) => Promise<void>;
    authenticateMcpServer: (n: string) => Promise<void>;
    clearMcpServerAuth: (n: string) => Promise<void>;
    submitMcpOAuthCallbackUrl: (n: string, u: string) => Promise<void>;
    addMcpServer: (n: string, t: string, a: unknown) => Promise<void>;
    removeMcpServer: (n: string, s?: unknown) => Promise<void>;
    refreshClaudeSettingsIfRunning: () => Promise<unknown>;
    getHooksListingIfRunning: () => Promise<unknown>;
    editHookIfRunning: (h: unknown) => Promise<unknown>;
    openFile: (p: string) => void;
    getDesignLoginDialog: () => Promise<unknown>;
    designLogin: (o: unknown) => void;
    designLoginCode: (c: string) => void;
    designLoginCancel: () => Promise<void>;
    getChromeDialog: () => Promise<unknown>;
    setChromeSetting: (v: boolean) => void;
    openUrl: (u: string) => void;
    getChromeBrowsers: () => Promise<unknown>;
    selectChromeBrowser: (b: string) => void;
    getSandboxDialog: () => Promise<unknown>;
    setSandboxSetting: (s: unknown) => void;
    getSkillsDialog: (o?: unknown) => Promise<unknown>;
    setSkillState: (n: string, s: unknown) => void;
    getMemoryDialog: () => Promise<unknown>;
    openMemoryFile: (f: unknown) => Promise<void>;
    readMemoryFile: (f: string) => Promise<unknown>;
    writeMemoryFile: (f: string, c: string, a: unknown) => Promise<unknown>;
    deleteMemoryFile: (f: string, k: unknown) => Promise<void>;
    openMemoryFolder: (f: string) => void;
    setMemorySetting: (k: string, v: unknown) => void;
    getStatus: () => Promise<unknown>;
    exportConversation: () => Promise<unknown>;
    openExportDocument: (filename?: string) => Promise<void>;
    submitFeedback: (t: string, o?: unknown) => Promise<unknown>;
    listPlugins: (m?: unknown) => Promise<unknown>;
    listMarketplaces: () => Promise<unknown>;
    installPlugin: (n: string, m: string, s?: unknown) => Promise<unknown>;
    uninstallPlugin: (n: string, m: string, s?: unknown) => Promise<unknown>;
    updatePlugin: (n: string, m: string, s?: unknown) => Promise<unknown>;
    getPluginOptions: (n: string) => Promise<unknown>;
    savePluginOptions: (n: string, o: unknown) => Promise<unknown>;
    setPluginEnabled: (n: string, e: boolean, s?: unknown) => Promise<unknown>;
    addMarketplace: (n: string, s: string) => Promise<unknown>;
    findLinkMarketplace: (s: string) => Promise<unknown>;
    removeMarketplace: (n: string) => Promise<unknown>;
    refreshMarketplace: (n: string) => Promise<unknown>;
    reloadPlugins: () => Promise<void>;
    setPermissionModeFromPermissionRequest: (m: string, r: unknown) => void;
    logEvent: (name: string, data?: Record<string, unknown>) => void;
  };
  context: HostContext;
  onCreateNewSession: (prompt?: string) => void;
  onReplaceWithNewSession: (prompt?: string) => void;
  onTeleportCheckout: (branch?: unknown) => void;
}

/* ════════════════════════════════════════════════════════════════════
 * 侧栏拖放提示层（原 dFn/uFn/hFn/pFn @306141-306190 —— 模块级，
 * _Ft(ChatArea)@303479 以 Gr=pFn(e) 挂载、@304921-304925 渲染 overlay）
 * ════════════════════════════════════════════════════════════════════ */

/** dFn @306141-306147 —— dataTransfer.types 含 Files/resourceurls/codeeditors
 *  之一即真（可拖放判定；export 供语义钉死测试） */
export function hasDroppableTypes(e: readonly string[] | null | undefined): boolean {
  return Boolean(
    e?.includes("Files") ||
      e?.includes("resourceurls") ||
      e?.includes("codeeditors"),
  );
}

/** uFn @306148 —— leave 距 enter 的快速跨过阈值 */
const uFn = 500;
/** hFn @306149 —— 通知节流窗口 */
const hFn = 5000;

/** pFn @306150-306190 —— 侧栏拖放提示 hook：仅 window.IS_SIDEBAR 为真时挂
 *  document 捕获级 dragenter/dragleave/drop 三监听（deps [e]，cleanup 三对移除）：
 *  enter→dFn(types) 命中记时间戳并置显示态；leave→距 enter <uFn（快速跨过）
 *  且距上次通知 >hFn → e.showNotification(...,"info") 并记节流时间戳，随后
 *  清 enter 态；drop→清态；返回显示态。IS_SIDEBAR=false 的主面板不装监听、
 *  恒 false（渲染点保留但永不显示，与原 1:1）。
 *  e 为 session（原 _Ft 首参，会话对象；还原面 store.ts:1464 showNotification
 *  真身，非 store.ts:2415 警告的 undefined 坑面）。export 供语义钉死测试。 */
export function useSidebarDropHint(e: {
  showNotification: (
    message: string,
    severity?: "info" | "warning" | "error",
    buttons?: readonly string[],
    onlyIfNotVisible?: boolean,
  ) => unknown;
}): boolean {
  const [t, n] = useState(false); // 显示态（原 t/n）
  const i = useRef<number | null>(null); // dragenter 时间戳（原 i，G(null)）
  const o = useRef(0); // 上次通知时间戳（原 o，G(0)）
  useEffect(() => {
    if (!(window as unknown as { IS_SIDEBAR?: boolean }).IS_SIDEBAR) return;
    function r(l: DragEvent) {
      if (hasDroppableTypes(l.dataTransfer?.types)) {
        i.current = Date.now();
        n(true);
      }
    }
    function s() {
      if (i.current !== null) {
        if (Date.now() - i.current < uFn) {
          const c = Date.now();
          if (c - o.current > hFn) {
            o.current = c;
            e.showNotification("Hold Shift while dragging to drop files into Claude Code", "info");
          }
        }
      }
      i.current = null;
      n(false);
    }
    function a() {
      i.current = null;
      n(false);
    }
    document.addEventListener("dragenter", r, true);
    document.addEventListener("dragleave", s, true);
    document.addEventListener("drop", a, true);
    return () => {
      document.removeEventListener("dragenter", r, true);
      document.removeEventListener("dragleave", s, true);
      document.removeEventListener("drop", a, true);
    };
  }, [e]);
  return t;
}

export function ChatArea(props: ChatAreaProps) {
  useSignals();
  const { session: e, context: t, onCreateNewSession: n, onReplaceWithNewSession: i, onTeleportCheckout: o } = props;

  /* ── refs（原 303433-303437） ── */
  const s = useRef<HTMLDivElement | null>(null); // 消息容器
  const r = useRef<HTMLDivElement | null>(null); // 底部滚动锚
  const a = useRef<HTMLDivElement | null>(null); // 输入容器
  const l = useRef<ComposerHandle | null>(null); // Composer 控制器
  const c = useRef<HTMLDivElement | null>(null); // 权限卡容器
  const y = useRef<HTMLInputElement | null>(null); // 隐藏文件输入

  /* ── 状态（原 303438-303462 的 B() 组） ── */
  const [d, u] = useState(0); // 输入区高度（ResizeObserver）
  const [f, g] = useState<string | undefined>(undefined); // composer 错误提示
  /* ── 滚动状态组（原 303439-303453 逐位）——43 轮后回归还原：
   *  h=G(0) 上一帧消息数 @303439；b=G(!0) 落底判定 ref（A7t 监听器 +
   *  渲染期 xg 同步 @303742-303743 维护）；_=A7t(s,hasConversationContent)
   *  scrolledAway @303449；x=R7t(s,hasConversationContent,_) settlingSince
   *  @303450；HLt Home/End 跳滚 @303451。 */
  const h = useRef(0);
  const b = useRef(true);
  const _ = A7t(s, e.hasConversationContent.value);
  const x = R7t(s, e.hasConversationContent.value, _);
  HLt(s, e.hasConversationContent.value, _);
  const [mcpOpen, R] = useState(false);
  const [mcpJsonMode, setMcpJsonMode] = useState(false);
  const [chromeOpen, V] = useState(false);
  const [designLogin, F] = useState<{ startAtOnce: boolean } | null>(null);
  const [rulesOpen, oe] = useState(false);
  const [sandboxOpen, pe] = useState(false);
  const [mcpInitial, O] = useState<string | null>(null);
  const [pluginsOpen, de] = useState(false);
  // 有意添加(非原版):自定义模型供应商对话框开关(src/modelProviders 批次)。
  const [modelProvidersOpen, mpe] = useState(false);
  const [hooksOpen, We] = useState(false);
  const [skillsOpen, Be] = useState(false);
  const [skillsStartClaude, tt] = useState(false);
  const [memoryKind, je] = useState<"memory" | "instructions" | null>(null);
  const [transcriptOpen, wt] = useState(false);
  const [stylesOpen, Cn] = useState(false);
  // 原 I = G(void 0) @303454 —— 最近已答权限请求标记（onAnswered 写入，
  // 滚动钉定效果消费 @303760-303765）
  const answeredRequestRef = useRef<unknown>(undefined);
  // 原 pt=G(!1) @303478 / Rn=G(null) @303480 —— fold 切换标记（Vu @304810 写、
  // 主 layout effect @303751 消费后清零）与折叠后重聚焦 key（@304813 写）；
  // Xt=G(yt) @303479 移至 yt state 声明处以同实例初始化（原 G(yt) 形）
  const pt = useRef(false);
  const Rn = useRef<string | null>(null);
  const [rewindOpen, yi] = useState(false);
  const [statusOpen, ji] = useState(false);
  const [exportOpen, Re] = useState(false);
  const [contextOpen, ei] = useState(false);
  const [pi, Pn] = useState(false); // thinking 展开状态
  const [wp, yy] = useState<Set<string>>(new Set()); // 折叠回合键集
  // 移植自 open-claude-ui useClaudeScrollPinning：离开底部 > 120px 显示「↓ 回到底部」胶囊 + 拖拽文件浮层
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragDepthRef = useRef(0);

  // Gr = pFn(e) @303479 —— 侧栏拖放提示（IS_SIDEBAR=false 恒 false；e=session，
  // showNotification 为还原面 store.ts:1464 真身。cast 仅为编译期窄化——
  // SessionStore 的 index 签名不合成 showNotification 属性，运行期恒在）
  const Gr = useSidebarDropHint(
    e as unknown as {
      showNotification: (
        message: string,
        severity?: "info" | "warning" | "error",
        buttons?: readonly string[],
        onlyIfNotVisible?: boolean,
      ) => unknown;
    },
  );

  /* ── 派生（原 304700-304712） ── */
  const w = (e.permissionRequests.value as Array<Record<string, unknown>>)[0] as
    | { id: string; toolName: string; toolUseId?: string; plugin?: unknown; inputs?: unknown }
    | undefined;
  // 原 E = zLt(s, w) @303453 —— 权限待答期间用户未交互 ref（主 layout effect
  // @303767 消费：未交互则落底钉定）
  const E = zLt(s, w);
  // 原 Jk(e) @190744-190747 1:1 —— 权限请求待答且用户未在输入（composer 活跃时
  // 隐藏权限卡、显示 "Waiting for permission…" 提示，fr 同时驱动 :2413 容器与
  // composer display 门——此前仅 w!==undefined，缺两个输入活跃取反）
  // 原 Jk(e) @190744-190747 1:1 —— 权限请求待答且用户未在输入（composer 活跃时
  // 隐藏权限卡、显示 "Waiting for permission…" 提示，fr 同时驱动 :2413 容器与
  // composer display 门——此前仅 w!==undefined，缺两个输入活跃取反）
  const fr =
    (e.permissionRequests.value as unknown[]).length > 0 &&
    (e.promptInputActive as { value?: boolean })?.value !== true &&
    (e.modInputActive as { value?: boolean })?.value !== true;
  /**
   * BLt @5327054 —— 权限卡折叠状态：以「当前请求对象」为键，
   * 换请求自动展开（同请求再折叠回来仍保持），null 表示展开。
   */
  const [foldTarget, setFoldTarget] = useState<unknown>(null);
  const permFolded = w !== undefined && foldTarget === w;
  const setPermFolded = (next: boolean) => setFoldTarget(next && w ? w : null);
  const Ks = (t.hostUnresponsive as { value?: boolean } | undefined)?.value === true;
  const Sa = (e.heldElsewhere as { value?: boolean })?.value === true;
  const _n = e.hasConversationContent.value;
  const Mt = e.error.value;
  const yn = (e.permissionRequests.value as unknown[]).length > 0;
  const Qi = ((e.userDialogRequests as { value?: Array<Record<string, unknown>> })?.value ?? []).find(
    (x) => x.dialogKind === Ek,
  ) ?? ((e.userDialogRequests as { value?: Array<Record<string, unknown>> })?.value ?? [])[0];
  const Go = fr || Qi !== undefined; // 原 Go：权限忙组合（@5922xxx）
  const Lr = (e.hasPromptOrReply as { value?: boolean })?.value
    ? undefined
    : (e.reopenSkipped as { value?: { title: string; unfinishedOpens: number; openAnyway: () => void } })?.value;
  const Ce = undefined; // 高亮消息（书签跳转/错误定位未还原）

  /* ── 消息分组：focus-view（ec，原 zpe/sDt/He 主路径）/ 普通模式（qb） ── */
  const focusViewEnabled = (t as unknown as { focusViewEnabled?: boolean })?.focusViewEnabled === true;
  const hiddenFn = (_name: string) => false; // Eg(toolName).hidden 深链未接线——桥接模式无隐藏渲染器
  const engineTools = (e.runningAgentCallIds as ReadonlySet<string> | undefined) ?? ENGINE_TOOLS_EMPTY;
  const teleportedCount = (e.teleportedMessageCount as { value?: number } | undefined)?.value ?? 0;
  const ec: FocusItem[] | null = focusViewEnabled
    ? groupFocusItems(e.messages.value, (e.busy as { value: boolean }).value, hiddenFn, teleportedCount, engineTools)
    : null;
  const [yt, we] = useState<Set<string>>(new Set()); // focus 折叠展开键集（原 yt/we）
  const Xt = useRef<Set<string>>(yt); // 原 Xt=G(yt) @303479 —— yt 前帧快照（同实例初始化）
  const { reconciled: ypReconciled, update: xpUpdate } = useFoldExpansion(yt, we, ec, focusViewEnabled);
  const subagentTasksValue = (e.subagentTasks as { value?: Map<string, unknown> } | undefined)?.value;
  const _p = ec !== null && subagentTasksValue !== undefined
    ? mapSubagentTasksToGroups(ec, subagentTasksValue.values() as never)
    : undefined;
  const odKeys = useMemo(() => messageKeys(e.messages.value), [e.messages.value]);
  const _m = ec
    ? groupItemsIntoTurns(
        ec,
        (item) => item.kind === "message" && isTurnStartMessage(item.msg),
        (item) => (item.kind === "message" ? ((odKeys[item.idx] as string | undefined) ?? String(item.idx)) : String((item as { idx?: number }).idx ?? 0)),
      )
    : [];
  const foldHeaderEls = useRef(new Map<string, HTMLElement>());
  const foldEndRowEls = useRef(new Map<string, HTMLElement>());
  const messagesContainerRefForFolds = useRef<HTMLElement | null>(null);
  /* ── 原体 @304743-304749：teleport 边界项位（focus 视图）——
     xm = ec 中最后一个「首行 idx < teleportedMessageCount」的项位；
     He(item, idx) 的 idx 即该项在扁平序列中的位次 → idx === xm 处追加 GRe ── */
  let xm = -1;
  if (ec) {
    if (teleportedCount > 0)
      ec.forEach((item, ft) => {
        if ((item.kind === "fold" ? item.fold.firstIdx : item.idx) < teleportedCount) xm = ft;
      });
  }
  const remoteRepoValue = (e.remoteRepo as { value?: { branch?: string } } | undefined)?.value?.branch;
  const skippedBranchValue = (e.skippedBranch as { value?: string } | undefined)?.value;
  const branchCheckoutFailedValue = (e.branchCheckoutFailed as { value?: boolean } | undefined)?.value;
  const teleportGreOnCheckout = skippedBranchValue && o ? () => o(skippedBranchValue) : undefined;
  /** 原 Vu @304810 —— 折叠展开切换（pt.current=!0 喂主 layout effect
   *  @303751 重钉定路径；埋点条件 !Ne||yp.has(ft) @304701） */
  const Vu = (fold: FocusFold, isExpanded: boolean) => {
    const ft = fold.key;
    pt.current = true;
    if (!isExpanded || ypReconciled.has(ft))
      (e.logEvent as (n: string, d?: unknown) => void)("focus_fold_toggled", {
        expanded: !isExpanded,
        tool_call_count: fold.toolCallCount,
        hidden_step_count: fold.hiddenRenderableCount,
        error_count: fold.errorCount,
      });
    xpUpdate((prev) => {
      const next = new Set(prev);
      if (isExpanded) next.delete(ft);
      else next.add(ft);
      return next;
    });
  };
  /** 原 He @304988 —— focus 项渲染器 */
  const He = (item: FocusItem, idx: number): ReactNode => {
    let node: ReactNode;
    let key: string;
    if (item.kind === "todo") {
      key = `focus-todo-${odKeys[item.idx] ?? item.idx}`;
      node = <TodoRow content={item.content} context={t as never} session={e as never} />;
    } else if (item.kind === "message") {
      key = odKeys[item.idx] ?? String(item.idx);
      node = renderMessageRow(e as never, item.msg, key, t as never, Ce === item.idx, pi, Pn, g, n);
    } else {
      const fold = item.fold;
      key = fold.key;
      const permissionPending =
        (e.permissionRequests.value as Array<Record<string, unknown>>).length > 0 &&
        (e.permissionRequests.value as Array<Record<string, unknown>>)[0].toolName !== ENGINE_TOOL &&
        Ce !== undefined &&
        fold.messages.some((kn) => kn.idx === Ce);
      const expanded = ypReconciled.has(fold.key) || permissionPending;
      node = (
        <>
          <FocusFoldRow
            fold={fold}
            isExpanded={expanded}
            onToggleExpanded={() => Vu(fold, expanded)}
            permissionPending={permissionPending}
            rowRef={(el) => {
              if (el) foldHeaderEls.current.set(fold.key, el);
              else foldHeaderEls.current.delete(fold.key);
            }}
            focusFallbackRef={messagesContainerRefForFolds}
          />
          <XXLe session={e as never} tasks={_p?.byFoldKey.get(fold.key) as never} />
          {!expanded &&
            (t as unknown as { host?: string }).host === "vscode" &&
            createElement(RunInBackgroundRow, {
              session: e as never,
              calls: fold.messages.flatMap(({ msg }) =>
                isSubagentChildMessage(msg) ? [] : (msg.content as unknown as Array<Record<string, unknown>>),
              ),
              focusFallback: messagesContainerRefForFolds as React.RefObject<HTMLElement | null>,
            })}
          {expanded ? (
            <>
              <FoldFocusReset
                foldKey={fold.key}
                headerEls={foldHeaderEls as never}
                endRowEls={foldEndRowEls as never}
                focusFallbackRef={messagesContainerRefForFolds as never}
              />
              {fold.messages.map(({ idx: kn, msg }) =>
                renderMessageRow(e as never, msg, odKeys[kn] ?? String(kn), t as never, Ce === kn, pi, Pn, g, n),
              )}
              {fold.toolCallCount + fold.hiddenRenderableCount > 0 ? (
                <FocusFoldEndRow
                  fold={fold}
                  permissionPending={permissionPending}
                  onCollapse={() => {
                    Rn.current = fold.key; // 原 @304813 —— 折叠后重聚焦 fold 行
                    Vu(fold, true);
                  }}
                  rowRef={(el) => {
                    if (el) foldEndRowEls.current.set(fold.key, el);
                    else foldEndRowEls.current.delete(fold.key);
                  }}
                />
              ) : null}
            </>
          ) : null}
        </>
      );
    }
    if (idx === xm)
      return (
        <Fragment key={`${key}-tm`}>
          {node}
          <GRe
            branch={remoteRepoValue}
            skippedBranch={skippedBranchValue}
            branchCheckoutFailed={branchCheckoutFailedValue}
            onCheckout={teleportGreOnCheckout}
          />
        </Fragment>
      );
    return <Fragment key={key}>{node}</Fragment>;
  };
  const qb = groupTurns(e.messages.value);

  /* ── 原 @304723-304744 —— 回合组日期分隔：每组一个 ZRe 波浪条（日界处），
   *    showMessageTimestamps 关闭时 $u 返回 []（分支出站元素为 null，不渲染） ── */
  const { showMessageTimestamps: c0, messageTimeDisplay: Dg } = t as unknown as {
    showMessageTimestamps?: boolean;
    messageTimeDisplay?: TimeDisplayLike;
  };
  /** 原 d0 @304724-304736 —— 组内首个可见消息时间戳（e4 链；fold/todo 项跳过） */
  function d0(ie: TurnGroup | { key: string; globalStart: number; items: FocusItem[] }): number | undefined {
    if ("items" in ie) {
      for (const Ne of ie.items) {
        if (Ne.kind === "message") {
          const vt = e4Date(Ne.msg);
          if (vt !== undefined) return vt;
        }
      }
      return;
    }
    for (const { msg: ft } of (ie as TurnGroup).messages) {
      const vt = e4Date(ft);
      if (vt !== undefined) return vt;
    }
    return;
  }
  /** 原 $u @304737-304742 —— L$e(Dg, 组时间戳表) → 每组 ZRe 或 null（key "day"）。
   *  原 m/k 为 kkt @254959 自造元素工厂（第三参 = key、children 仅取 props.children），
   *  React createElement 第三参是 children → key 改经 props.key 传递，元素形状等价。 */
  function $u(ie: Array<TurnGroup | { key: string; globalStart: number; items: FocusItem[] }>): Array<ReactNode> {
    if (!c0) return [];
    return L$e(Dg as TimeDisplayLike, ie.map(d0)).map((Ne) =>
      Ne === undefined ? null : createElement(ZRe, { children: bj(Dg as TimeDisplayLike, Ne), key: "day" }),
    );
  }
  const ym = $u(_m);
  const ik = $u(qb);

  /* ── 折叠切换（原 Vu @304810） ── */
  const rd = (key: string) => {
    yy((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  /* ── 滚动（原 A7t/R7t/HLt/BA 主路径——43 轮后回归还原） ──
   * 原体滚动逻辑 = A7t/R7t/HLt 事件监听器 effects（@265183/@265114/@274165，
   * scroll/scrollend/keydown 原生监听维护落底判定 ref b/scrolledAway _/settlingSince x）
   * + kRt watchHeldPlaces（@5389224，messagesContainer 首子）+ 主 layout effect
   * （@303742-303808）+ logRows.cuts effect（@303809-303816）。原版
   * messagesContainer div（@304970-304977）无 React 滚动 prop。监听器与主
   * effect 实装见文件头「滚动全机制」段；发送侧 xe @304000 见 scrollToBottomOnSend。
   * 已知裁剪：主 effect 的 $s=ise() dep（原 @303744，数学模块加载位）缺失——
   * MarkdownRenderer 模块私有且本轮只读，restored 树 $6n 未接线 ise 恒 false。 */
  // 原 @303928-303930 —— h 游标在容器缺席（layout effect 早退）时也同步
  useEffect(() => {
    h.current = (e.messages.value as unknown[]).length;
  }, [(e.messages.value as unknown[]).length]);

  // 监听消息滚动容器距底距离：超过 120px 时弹出「↓ 回到底部」快捷按钮（open-claude-ui 40/120px 阈值）
  useEffect(() => {
    const el = s.current;
    if (!el) return;
    const syncJumpButton = () => {
      const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowJumpToBottom(dist > 120);
    };
    syncJumpButton();
    el.addEventListener("scroll", syncJumpButton, { passive: true });
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(syncJumpButton) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", syncJumpButton);
      ro?.disconnect();
    };
  }, [(e.messages.value as unknown[]).length, _n]);

  /* ── 输入区高度（原 ResizeObserver @304366） ── */
  useLayoutEffect(() => {
    if (!a.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) u(entry.contentRect.height);
    });
    observer.observe(a.current);
    return () => observer.disconnect();
  }, []);

  /* ── 主 layout effect（原 @303742-303808 逐字） ──
   * 分支序：fold 切换重钉定（sTt）→ 已筈权限复位+回底（Ve）→ 权限待答
   * 未交互 settling 平滑回底（w && E.current）→ 首批消息落底（le）→ 折叠
   * 重聚焦（rTt）→ L8e 追底（instant/gl）。$s=ise() dep 已知裁剪（见上）。 */
  const ls = s.current;
  if (ls) b.current = xg(ls) < Y1; // 原 @303742-303743 —— 渲染期落底同步
  useLayoutEffect(() => {
    const ie = Xt.current !== yt;
    Xt.current = yt;
    let Ne = false;
    let ft: string | null = null;
    if (ie) {
      Ne = pt.current;
      pt.current = false;
      ft = Rn.current;
      Rn.current = null;
    }
    if (!r.current || !s.current) return;
    if (Ne) {
      sTt(s.current);
      x.current = null;
    }
    const vt = (e.messages.value as unknown[]).length;
    const le = h.current === 0 && vt > 0;
    h.current = vt;
    const be = answeredRequestRef.current;
    const Ve = be !== undefined && be !== w;
    if (Ve) answeredRequestRef.current = undefined;
    if (Ve && !Ne) {
      _.current = false;
      x.current = null;
      BA(s);
      return;
    }
    if (w && E.current && !Ne) {
      _.current = false;
      if (x.current === null && xg(s.current) >= Y1) {
        x.current = Date.now();
        BA(s, true);
        return;
      }
    }
    if (le) {
      _.current = false;
      x.current = null;
      BA(s);
      if (s.current) wre(s.current);
      b.current = true;
      return;
    }
    if (ft !== null) {
      const hn = foldHeaderEls.current.get(ft);
      if (hn) {
        hn.focus({ preventScroll: true });
        rTt(hn, s.current, a.current);
      }
      return;
    }
    if (Ne) return;
    const $e = L8e({
      atBottom: b.current,
      scrolledAway: _.current,
      settlingSince: x.current,
      now: Date.now(),
    });
    if ($e !== "glide") x.current = null;
    if ($e === "instant") BA(s);
    // 原 deps @303795-303808：[messages, heldPrompts, permissionRequests, w, E, _, x, pi, yt,
    // t.focusViewEnabled, d, $s(已知裁剪)]
  }, [
    e.messages.value,
    e.heldPrompts.value,
    e.permissionRequests.value,
    w,
    E,
    _,
    x,
    pi,
    yt,
    (t as unknown as { focusViewEnabled?: boolean }).focusViewEnabled,
    d,
  ]);

  /* ── logRows.cuts 追底 effect（原 @303809-303816 逐字；cuts 为数值计数，
   *    消息流渲染触发重渲时比较变化） ── */
  const Uu = ((e as unknown as { engineSurface?: { logRows?: { cuts?: number } } }).engineSurface)?.logRows?.cuts;
  useLayoutEffect(() => {
    if (!Uu || !s.current) return;
    if (!_.current) {
      x.current = null;
      BA(s);
    }
    Sre(s.current);
  }, [Uu, _, x]);

  /* ── 发送到底部（原 xe @304000-304008 逐字） ── */
  const scrollToBottomOnSend = () => {
    if (!t.scrollToBottomOnSend) return;
    _.current = false;
    const ie = s.current;
    if (ie && xg(ie) >= Y1) x.current = Date.now();
    BA(s, true);
  };

  /* ── 原 YEn —— busy 排空等待（订阅式） ── */
  const busyDrain = (session: SessionStore): Promise<void> => {
    const busy = (session as unknown as { busy: { value: boolean; subscribe?: (fn: () => void) => () => void } }).busy;
    if (!busy.value) return Promise.resolve();
    return new Promise<void>((resolve) => {
      if (typeof busy.subscribe === "function") {
        const off = busy.subscribe(() => {
          if (!busy.value) { off(); resolve(); }
        });
      } else {
        // 无订阅通道时的兜底轮询（原 xn 语义等价）
        const timer = setInterval(() => {
          if (!busy.value) { clearInterval(timer); resolve(); }
        }, 100);
      }
    });
  };

  /* ── 原 qLt @5333280 —— /copy（busy 提示 → 排空 → 取文 → 写剪贴板 → 埋点） ── */
  const qLtCopy = async (session: SessionStore, args: string): Promise<void> => {
    const s = session as unknown as {
      busy: { value: boolean };
      insertMetaMessage: (text2: string) => void;
      messages: { value: unknown[] };
      engineSurface?: unknown;
      logEvent: (n: string, d?: unknown) => void;
    };
    if (s.busy.value) {
      s.insertMetaMessage("Copying once the reply finishes");
      await busyDrain(session);
      if (typeof document !== "undefined" && !document.hasFocus()) {
        s.insertMetaMessage("The reply is ready; run /copy to copy it");
        return;
      }
    }
    const n = ZEn(args, s.messages.value, s.engineSurface as Parameters<typeof ZEn>[2]);
    let notice = n.notice;
    let copied = false;
    if (n.text !== undefined)
      try {
        await navigator.clipboard.writeText(n.text);
        copied = true;
      } catch {
        notice = "Could not copy to clipboard";
      }
    s.logEvent("copy_response", { source_slash: true, copied });
    s.insertMetaMessage(notice);
  };

  /* ── 原 KLt @5333846 —— /plan（切模式 → 重提交 → 打开计划 → 提示） ── */
  const KLtPlan = async (session: SessionStore, args: string, resubmit: (text2: string) => Promise<void>): Promise<void> => {
    const s = session as unknown as {
      permissionMode: { value: string };
      setPermissionMode: (mode: string, persist: boolean) => Promise<void>;
      openPlan: (inEditor: boolean) => Promise<string>;
      insertMetaMessage: (text2: string) => void;
    };
    const i = args.trim();
    const o = i.split(/\s+/)[0] ?? "";
    const r = s.permissionMode.value !== "plan";
    if (r) {
      try {
        await s.setPermissionMode("plan", true);
      } catch {
        s.insertMetaMessage(i ? `Couldn't switch to plan mode; not sent: ${i}` : "Couldn't switch to plan mode");
        return;
      }
      if (i && i !== "open" && i !== "share") {
        await resubmit(i);
        return;
      }
    }
    let st: string;
    try {
      st = await s.openPlan(o === "open");
    } catch {
      st = "unavailable";
    }
    if (r) return;
    if (st === "unavailable") s.insertMetaMessage("Couldn't show the plan");
    else if (st === "none") s.insertMetaMessage("Already in plan mode. No plan written yet.");
  };

  /* ── 原 Je @5902381 —— /tasks：打开代理图 + 埋点（$r=恒等） ── */
  const Je = (source: string): void => {
    wt(true);
    (e.logEvent as (n: string, d?: unknown) => void)("agent_map_opened", {
      source,
      agent_count: (e.agentMapAgents as { value: Map<string, unknown> }).value.size,
      background_task_count: (e.backgroundTasks as { value: Map<string, unknown> }).value.size,
    });
  };

  /* ── 原 J$e @3694407 —— 大粘贴判定（>800 字符或 >2 行） ── */
  const J$e = (o: string): boolean => o.length > 800 || (o.match(/\n/g) ?? []).length > 2;

  /* ── 原 eje @3694427 —— inlinePastes 过滤：附件已出现在文本中的不再重复发送 ── */
  const ejeFilter = (text: string, pastes: unknown[]): unknown[] => {
    const n = text.trimStart();
    const i = n.startsWith("/");
    return pastes.filter(
      (o): o is string => typeof o === "string" && text.includes(o) && !(i && n.startsWith(o) && !J$e(o)),
    );
  };

  /* ── 提交链（原 qe @5902540：QLt 解析 → 15 类分发 → send；逐行对齐） ── */
  const onSubmit = async (text: string, pastes: unknown[]) => {
    // 原 KLe —— 首次提交置 localStorage 哨兵（claude-vscode-first-run-bypassed）
    if (typeof globalThis.localStorage === "object" && globalThis.localStorage !== null)
      globalThis.localStorage.setItem("claude-vscode-first-run-bypassed", "true");
    const ft = text.trim().startsWith("/");
    let pendingAttachments: unknown[] = [];
    try {
      if (ft) {
        const be = text.trim();
        const ctx: QLtContext = {
          advertised: (e as unknown as { drawnClaudeConfig?: { value?: { commands?: AdvertisedCommand[] } } }).drawnClaudeConfig?.value?.commands,
          advertisedIsKept: (e as unknown as { claudeConfig?: { value?: unknown } }).claudeConfig?.value === undefined,
          registry: (t as unknown as { commandRegistry?: { getCommand?: (id: string) => unknown; executeCommand?: (id: string) => void } }).commandRegistry,
          permissionRequestPending: (e.permissionRequests as { value: unknown[] }).value.length > 0,
          remoteControlOffered:
            (e.remoteControlAvailable as { value?: boolean }).value !== false,
          loginActionsOffered: (t as unknown as { authStatus?: { value?: Record<string, unknown> } }).authStatus?.value !== undefined
            ? ((t as unknown as { authStatus: { value: Record<string, unknown> } }).authStatus.value.authMethod !== "3p" &&
              (t as unknown as { authStatus: { value: Record<string, unknown> } }).authStatus.value.skipLogin !== true)
            : false,
          signInOffered: ((t as unknown as { authStatus?: { value?: Record<string, unknown> } }).authStatus?.value?.authMethod !== "3p" &&
            (t as unknown as { authStatus?: { value?: Record<string, unknown> } }).authStatus?.value?.skipLogin !== true) ||
            (t as unknown as { gatewaySignInOffered?: { value?: boolean } }).gatewaySignInOffered?.value === true,
          chromeOffered: (t as unknown as { config?: { value?: { browserIntegrationSupported?: boolean } } }).config?.value?.browserIntegrationSupported === true,
        };
        const Ve = QLt(be, ctx);
        if (Ve !== undefined) {
          const done = (): void => scrollToBottomOnSend();
          switch (Ve.kind) {
            case "status":
              ji(true);
              return;
            case "copy":
              await qLtCopy(e as never, Ve.args);
              done();
              return;
            case "remote-control":
              (e as unknown as { toggleRemoteControl: () => void }).toggleRemoteControl();
              done();
              return;
            case "skills":
              tt(true);
              Be(true);
              return;
            case "account":
              if (!Ve.offered)
                (e as unknown as { insertMetaMessage: (text2: string) => void }).insertMetaMessage(NIt(Ve.name));
              else if (Ve.name === "logout")
                (t as unknown as { signOut: () => void }).signOut();
              else (t as unknown as { showLogin: () => void }).showLogin();
              done();
              return;
            case "tasks":
              Je("slash_command");
              return;
            case "design-login":
              F({ startAtOnce: true });
              return;
            case "chrome":
              V(true);
              return;
            case "sandbox":
              if (Ve.action.kind === "open") {
                pe(true);
              } else {
                const { pattern } = Ve.action;
                void (e as unknown as { setSandboxSetting: (edit: unknown) => Promise<{ unconfirmed?: string; pending?: boolean }> })
                  .setSandboxSetting({ excludeCommand: pattern })
                  .then(
                    (hn) => {
                      (e as unknown as { insertMetaMessage: (text2: string) => void }).insertMetaMessage(
                        hn.unconfirmed
                          ? `${gp(hn.unconfirmed as "output" | "timeout" | "unexpected", `that "${pattern}" was added to the excluded commands`)}; check the Sandbox dialog`
                          : hn.pending
                            ? `Added "${pattern}" to the excluded commands; this session has not picked the change up yet`
                            : `Added "${pattern}" to the excluded commands`,
                      );
                    },
                    (hn) => {
                      (e as unknown as { insertMetaMessage: (text2: string) => void }).insertMetaMessage(
                        `Couldn't exclude "${pattern}": ${hn instanceof Error ? hn.message : String(hn)}`,
                      );
                    },
                  )
                  .then(done);
              }
              return;
            case "side-question":
              mA(e as never);
              if (Ve.question) aq(e as never, Ve.question);
              else openSideQuestionPanel(e as never);
              return;
            case "export":
              if (Ve.args === "") Re(true);
              else {
                let exported = false;
                try {
                  await (e as unknown as { openExportDocument: (filename?: string) => Promise<void> }).openExportDocument(Ve.args);
                  exported = true;
                  (e as unknown as { insertMetaMessage: (text2: string) => void }).insertMetaMessage(
                    "Conversation opened in the editor; choose where to save it",
                  );
                } catch (err2) {
                  const msg = err2 instanceof Error ? err2.message : String(err2);
                  (e as unknown as { insertMetaMessage: (text2: string) => void }).insertMetaMessage(
                    msg === "Saving a file is not available here"
                      ? "Saving a file is not available here; Export conversation copies it instead"
                      : `Failed to export conversation: ${msg}`,
                  );
                }
                (e as unknown as { logEvent: (n: string, d?: unknown) => void }).logEvent("conversation_exported", {
                  from_dialog: false,
                  to_file: true,
                  done: exported,
                });
                done();
              }
              return;
            case "plan":
              await KLtPlan(e as never, Ve.args, (next) => onSubmit(next, pastes));
              return;
            case "feedback":
              (e as unknown as { openFeedbackDialog: (source: string, payload: object) => void }).openFeedbackDialog("slash_command", {
                report: Ve.report,
              });
              return;
            case "dialog":
              (t as unknown as { commandRegistry?: { executeCommand?: (id: string) => void } }).commandRegistry?.executeCommand?.(Ve.id);
              return;
            default:
              return;
          }
        }
      }
      // 原 vt —— 斜杠未命中本地表时：宣告里有 builtin 覆盖 → 仍允许原文发送
      const allowSlash = !ft || LIt(
        (e as unknown as { drawnClaudeConfig?: { value?: { commands?: AdvertisedCommand[] } } }).drawnClaudeConfig?.value?.commands,
        text,
      );
      // 原 xIt —— 里程碑触发器（带选区 → highlight-code；acceptEdits → auto-accept）
      detectMilestonesOnSend(
        (e.selection as { value?: { selectedText?: string } }).value,
        allowSlash,
        (e.permissionMode as { value?: string }).value,
        (t as unknown as { isOnboardingEnabled?: { value?: boolean } }).isOnboardingEnabled?.value === true,
        (payload) => {
          (e as unknown as { logEvent: (n: string, d?: unknown) => void }).logEvent("onboarding_milestone_completed", payload);
        },
      );
      pendingAttachments = [...((e.composerAttachments as { value: unknown[] }).value ?? [])];
      (e.composerAttachments as { value: unknown[] }).value = [];
      // 原 eje —— 内联粘贴过滤：附件里已出现在文本中的不再重复发送
      const inlinePastes = ejeFilter(text, pastes);
      await (e.send as (text2: string, attachments?: unknown[], allowSlash?: boolean, origin?: { kind: string }, opts?: object) => Promise<void>)(
        text,
        pendingAttachments,
        allowSlash,
        { kind: "human" },
        { inlinePastes },
      );
      scrollToBottomOnSend();
    } catch (err) {
      if ((e.composerAttachments as { value: unknown[] }).value.length === 0 && typeof pendingAttachments !== "undefined") {
        (e.composerAttachments as { value: unknown[] }).value = pendingAttachments;
      }
    }
  };

  /* ── 文件输入（原 Ds @304516）+ onAddFiles(FileList)（粘贴截图/拖放共用） ── */
  const addAttachmentFiles = async (files: FileList | null | undefined) => {
    if (!files || files.length === 0) return;
    const { attachments, unsupportedFiles } = await filesToAttachments(files);
    if (attachments.length > 0) {
      (e.composerAttachments as { value: unknown[] }).value = [
        ...(e.composerAttachments as { value: unknown[] }).value,
        ...attachments,
      ];
    }
    const notice = unsupportedNotice(unsupportedFiles);
    if (notice) g(notice);
  };

  const onFileInputChange = async (ie: React.ChangeEvent<HTMLInputElement> | FileList) => {
    if (typeof FileList !== "undefined" && ie instanceof FileList) {
      await addAttachmentFiles(ie);
      return;
    }
    const target = (ie as React.ChangeEvent<HTMLInputElement> | null | undefined)?.target;
    const files = target?.files;
    if (!files) return;
    await addAttachmentFiles(files);
    if (target) target.value = "";
  };

  /* ── 拖放（支持 Finder 文件 + IDE 资源管理器 resourceurls / uri-list / codeeditors） ── */
  const extractDroppedPaths = (dt: DataTransfer | null): string[] => {
    if (!dt) return [];
    const rawUris: string[] = [];
    try {
      const rUrls = dt.getData("resourceurls");
      if (rUrls) {
        const parsed = JSON.parse(rUrls);
        if (Array.isArray(parsed)) {
          for (const u of parsed) if (typeof u === "string") rawUris.push(u);
        }
      }
    } catch {}
    try {
      const editors = dt.getData("codeeditors");
      if (editors) {
        const parsed = JSON.parse(editors);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const u = item?.resource ?? item?.uri;
            if (typeof u === "string") rawUris.push(u);
          }
        }
      }
    } catch {}
    try {
      const uriList = dt.getData("text/uri-list");
      if (uriList) {
        for (const line of uriList.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed && !trimmed.startsWith("#")) rawUris.push(trimmed);
        }
      }
    } catch {}

    const rawCwd = (e as unknown as { cwd?: unknown }).cwd;
    const cwd = typeof rawCwd === "string" ? rawCwd : "";
    const out: string[] = [];
    const seen = new Set<string>();
    for (const u of rawUris) {
      let p = u;
      if (p.startsWith("file://")) {
        try {
          p = decodeURIComponent(p.replace(/^file:\/\//, ""));
        } catch {
          p = p.replace(/^file:\/\//, "");
        }
      }
      if (cwd && p.startsWith(cwd + "/")) {
        p = p.slice(cwd.length + 1);
      }
      if (p && !seen.has(p)) {
        seen.add(p);
        out.push(p);
      }
    }
    return out;
  };

  const onDragEnter = (ie: React.DragEvent) => {
    if (hasDroppableTypes(ie.dataTransfer?.types)) {
      dragDepthRef.current += 1;
      setIsDraggingFile(true);
    }
  };
  const onDragLeave = () => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFile(false);
  };
  const onDragOver = (ie: React.DragEvent) => {
    ie.preventDefault();
    if (ie.dataTransfer) ie.dataTransfer.dropEffect = "copy";
    if (!isDraggingFile && hasDroppableTypes(ie.dataTransfer?.types)) {
      setIsDraggingFile(true);
    }
  };
  const onDrop = async (ie: React.DragEvent) => {
    ie.preventDefault();
    ie.stopPropagation();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    if ((e.isLoading as { value: boolean }).value || yn || mcpOpen) return;
    const droppedPaths = extractDroppedPaths(ie.dataTransfer);
    if (droppedPaths.length > 0) {
      for (const p of droppedPaths) {
        l.current?.insertAtMention(p, false);
      }
      l.current?.focus();
      return;
    }
    const files = ie.dataTransfer?.files;
    if (files && files.length > 0) {
      const { attachments, unsupportedFiles } = await filesToAttachments(files);
      if (attachments.length > 0) {
        (e.composerAttachments as { value: unknown[] }).value = [
          ...(e.composerAttachments as { value: unknown[] }).value,
          ...attachments,
        ];
      }
      const notice = unsupportedNotice(unsupportedFiles);
      if (notice) g(notice);
    }
    l.current?.focus();
  };

  /* ── 键盘（原 gs @303456：ctrl+o 切换 thinking 展开） ── */
  const onKeyDown = (ie: React.KeyboardEvent) => {
    if (ie.ctrlKey && ie.key === "o") {
      ie.preventDefault();
      Pn((prev) => !prev);
    }
  };

  /* ── 命令注册（原 Z 命令块 @303489-303569 + 303829-304065 主路径） ── */
  useLayoutEffect(() => {
    const registry = (t as unknown as {
      commandRegistry?: {
        registerAction: (spec: Record<string, unknown>, section: string, fn: () => void) => void;
      };
    }).commandRegistry;
    if (!registry) return;
    const reg = (id: string, label: string, section: string, fn: () => void, description?: string) =>
      registry.registerAction({ id, label, ...(description ? { description } : {}) }, section, fn);
    reg("attach-file", "Attach file…", "Context", () => y.current?.click(), "Upload a file to include in conversation");
    reg("mention-file", "Mention file from this project…", "Context", () => {
      l.current?.focus();
      l.current?.insertAtMention("@", true);
    }, "Reference a project file with @mention");
    reg("mcp-config", "MCP servers", "Customize", () => {
      O(null);
      setMcpJsonMode(false);
      R(true);
    }, "Configure Model Context Protocol servers");
    reg("hooks-config", "Hooks", "Customize", () => We(true), "View and edit hooks");
    reg("permission-rules", "Permissions", "Customize", () => oe(true), "View and edit permission rules");
    reg("status", "Status", "Customize", () => ji(true), "Version, session, account, model and server details");
    reg("sandbox", "Sandbox", "Customize", () => pe(true), "View and change how commands are sandboxed");
    reg("browse-slash-commands", "Slash commands", "Customize", () => Be(true), "Browse slash commands");
    reg("memory", "Memory", "Customize", () => je("memory"), "View and manage what Claude remembers about this project");
    reg("instructions", "Instructions", "Customize", () => je("instructions"), "Edit CLAUDE.md files");
    reg("plugins", "Manage plugins", "Customize", () => de(true), "Install, enable, or disable plugins");
    // 有意添加(非原版):供应商管理入口(对应 ZCodium composer「管理模型」深链语义)。
    reg("model-providers", "Model providers", "Customize", () => mpe(true), "Manage custom model providers and routing");
    reg("rewind", "Rewind", "Context", () => yi(true), "Restore code and conversation to an earlier point");
    reg("export-conversation", "Export conversation", "Context", () => Re(true), "Copy the conversation as plain text or save it to a file");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  /* ── webview 侧静态斜杠命令注册(原 Z 系列块 @304111-304304;/context 轮补齐的尾巴)。
      无门控八条:/tasks /status /feedback /copy /bug(filterOnly) /export /plan /skills;
      三条门控卫星:design-login(Ut=VC(authStatus))/chrome(sn=browserIntegrationSupported)/
      bookmarks(On=bookmarksSupported,Context 组)。
      动作=把斜杠文本走正常 send(经 nIn/QLt 表分派到各对话框/行为,与键入行为同路);
      chrome-settings→chromeOpen(V),bookmarks→openBookmarksPanel(e,"menu")。 ── */
  const authOkForDesign = VC((t.authStatus as { value?: AuthStatusLike | null }).value ?? null);
  const browserIntegration = (t.config as { value?: { browserIntegrationSupported?: boolean } } | undefined)?.value?.browserIntegrationSupported === true;
  const bookmarksSupported = (t.config as { value?: { bookmarksSupported?: boolean } } | undefined)?.value?.bookmarksSupported === true;
  useLayoutEffect(() => {
    const registry = (t as unknown as {
      commandRegistry?: {
        registerAction: (spec: Record<string, unknown>, section: string, fn: () => void) => void;
        unregisterAction: (id: string, section?: string) => void;
      };
    }).commandRegistry;
    if (!registry) return;
    const send = (text: string) => void onSubmitRef.current(text, []);
    const slash = (id: string, label: string, description: string, extra?: Record<string, unknown>) =>
      registry.registerAction({ id, label, description, ...extra }, "Slash Commands", () => send(label));
    slash(fp.tasks, "/tasks", "View and manage everything running in the background", { aliases: ["bashes"] });
    slash(fp.status, "/status", "Show Claude Code status including version, model, account, API connectivity, and tool statuses");
    slash(fp.feedback, "/feedback", "Send feedback to Anthropic or report a bug", { argumentHint: "[report]" });
    slash(fp.copy, "/copy", "Copy Claude's last response to clipboard (or /copy N for the Nth-latest)", { argumentHint: "[N]" });
    slash(fp.bug, "/bug", "Send feedback to Anthropic or report a bug", { argumentHint: "[report]", filterOnly: true });
    slash(fp.export, "/export", "Export the current conversation to a file or clipboard", { argumentHint: "[filename]" });
    slash(fp.plan, "/plan", "Enable plan mode or view the current session plan", { argumentHint: "[open|<description>]" });
    slash(fp.skills, "/skills", "List available skills");
  }, [t]);
  useLayoutEffect(() => {
    const registry = (t as unknown as {
      commandRegistry?: {
        registerAction: (spec: Record<string, unknown>, section: string, fn: () => void) => void;
        unregisterAction: (id: string, section?: string) => void;
      };
    }).commandRegistry;
    if (!registry) return;
    if (authOkForDesign) {
      registry.registerAction(
        { id: "design-login", label: "Claude Design", description: "Authorize design-system access with your claude.ai account" },
        "Customize",
        () => { F({ startAtOnce: false }); },
      );
      registry.registerAction(
        { id: fp.designLogin, label: "/design-login", description: "Authorize design-system access with your claude.ai account" },
        "Slash Commands",
        () => onSubmitRef.current("/design-login", []),
      );
    } else {
      registry.unregisterAction("design-login", "Customize");
      registry.unregisterAction(fp.designLogin, "Slash Commands");
    }
    if (browserIntegration) {
      registry.registerAction(
        { id: "chrome-settings", label: "Claude in Chrome", description: "Open Claude in Chrome settings" },
        "Customize",
        () => { V(true); },
      );
      registry.registerAction(
        { id: fp.chrome, label: "/chrome", description: "Open Claude in Chrome settings" },
        "Slash Commands",
        () => onSubmitRef.current("/chrome", []),
      );
    } else {
      registry.unregisterAction("chrome-settings", "Customize");
      registry.unregisterAction(fp.chrome, "Slash Commands");
    }
    if (bookmarksSupported) {
      registry.registerAction(
        { id: "bookmarks", label: "Bookmarks", description: "Show your bookmarked responses beside the conversation" },
        "Context",
        () => openBookmarksPanel(e as never, "menu", (e as unknown as { logEvent?: (name: string, data?: unknown) => void }).logEvent),
      );
    } else {
      registry.unregisterAction("bookmarks", "Context");
    }
  }, [t, e, authOkForDesign, browserIntegration, bookmarksSupported]);

  /* ── CLI 宣告斜杠命令注册(原 Z @304293-304304:RIt + TIt;2026-11-23 还原,
      /context 挂账收口——ContextUsageDialog 此前是死代码,get_context_usage 永不出站)。
      usage→account-usage 命令、context→contextOpen 置位开 ContextUsageDialog;
      其余宣告命令经 submit 原样回 CLI。原版 xn(tracked)效果此处以 React 等价物
      表达:commands 数组在 render 读出(drawnClaudeConfig 信号,useSignals 追踪),
      引用变化即重注册;RIt 内部 upsert+陈旧清理,幂等。 ── */
  const declaredCommands = ((e as unknown as { drawnClaudeConfig?: { value?: { commands?: unknown } } }).drawnClaudeConfig?.value?.commands ?? []) as DeclaredCommand[];
  useLayoutEffect(() => {
    const registry = (t as unknown as { commandRegistry?: AuthCommandRegistryWithBatch & { executeCommand?: (id: string) => void } }).commandRegistry;
    if (!registry) return;
    RIt(registry, declaredCommands, IIt, (_cmd, invocation) =>
      TIt(declaredCommands, invocation, {
        openUsageDialog: () => registry.executeCommand?.("account-usage"),
        openContextDialog: () => ei(true),
        submit: (vt: string) => void onSubmitRef.current(vt, []),
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e, t, declaredCommands]);

  /* ── initialPrompt 注入（原 @304282） ── */
  const initialPromptValue = (e.initialPrompt as { value?: string } | undefined)?.value;
  useLayoutEffect(() => {
    if (initialPromptValue) {
      l.current?.setInputText(initialPromptValue);
      (e.initialPrompt as { value: string | undefined }).value = undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPromptValue]);

  /* ── 原 @303931-303954 —— 里程碑消息流扫描（yIt @5273176）：
   *    ee=G(0) 游标记上次扫到位次，消息变短（新会话/清空）回 0；Ur=埋点回调
   *    （ut 回调 + [e] deps）。ChatArea 按会话 internalId 重挂 → 游标自然归零。 ── */
  const Ur = useCallback(
    (ie: { milestoneId: string; completedCount: number; remainingCount: number }) => {
      (e.logEvent as (name: string, data?: Record<string, unknown>) => void)("onboarding_milestone_completed", {
        milestoneId: ie.milestoneId,
        completedCount: ie.completedCount,
        remainingCount: ie.remainingCount,
      });
    },
    [e],
  );
  const ee = useRef(0);
  useEffect(() => {
    const ie = e.messages.value;
    const Ne = ee.current > ie.length ? 0 : ee.current;
    detectMilestonesInMessages(ie as never, Ne, (t.isOnboardingEnabled as { value?: boolean }).value === true, Ur as never);
    ee.current = ie.length;
  }, [e.messages.value, (t.isOnboardingEnabled as { value?: boolean }).value, Ur]);

  /* ── 权限请求清空后焦点回 Composer（原 qo @304262 简版） ── */
  const permissionCount = (e.permissionRequests.value as unknown[]).length;
  const prevPermissionRef = useRef(0);
  useLayoutEffect(() => {
    const prev = prevPermissionRef.current;
    prevPermissionRef.current = permissionCount;
    if (permissionCount === 0 && prev > 0) {
      const timer = setTimeout(() => {
        l.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [permissionCount]);

  /* ── 挂载 ambient 焦点（原 @303909-303915 逐字；原 ambientFocusAllowed =
   *  document.hasFocus() @270123，restored 面 = ambientFocusWindowRef
   *  @store.ts:3303/3943）——空态挂载 Composer 红聚焦环的原图景；43 轮误删
   *  的 ChatComposer 50ms setTimeout 近似物以此原版机制为准 ── */
  useEffect(() => {
    if (L0(document.activeElement)) return;
    xW(
      () => l.current?.focus(),
      () => ((t as unknown as { ambientFocusAllowed: () => boolean }).ambientFocusAllowed)(),
    );
  }, [t]);

  /* ── engine 可用性回焦（原 wAt(e.engineSurface, l, t) @303916 → 280664；
   *  SR 弹层注册表简版见 SRs 注释） ── */
  wAt(
    (e as unknown as { engineSurface?: unknown }).engineSurface,
    l as React.RefObject<{ focus(): void } | null>,
    t as unknown as { ambientFocusAllowed?: () => boolean },
  );

  /* ── 输入焦点请求（原 _r @304288） ── */
  const inputFocusRequests = (t as unknown as { inputFocusRequests?: { value: number } })?.inputFocusRequests;
  useLayoutEffect(() => {
    const consume = (t as unknown as { consumeInputFocusRequest?: () => boolean })?.consumeInputFocusRequest;
    if (inputFocusRequests !== undefined && consume?.()) {
      l.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputFocusRequests?.value]);

  /* ── 渲染器（原 He/$t @304988-305060）── 普通模式主路径 $t ── */
  const renderTurn = (group: TurnGroup): ReactNode => {
    const rows = group.messages.map(({ msg, idx }) =>
      renderMessageRow(e as never, msg, messageKey(msg, idx), t as never, Ce === idx, pi, Pn, g, n),
    );
    // 原版 2.1.317 bundle 无回合头/折叠行("turnHeader/Show less/Explored" 均 0 命中)
    // ——每条消息独立渲染(URt 非 ANT 路径)。此前 TurnHeader("N tool calls")/
    // CollapseRow 为过度实现,真机呈现为非原版 UI("1 tool call" 行)。
    void wp;
    void rd;
    return (
      <Fragment key={group.messages[0]?.msg.uuid ?? group.key}>{rows}</Fragment>
    );
  };

  /* ── spinner 行（原 js @304527） ── */
  const Ca = (e.visiblyBusy as { value?: boolean })?.value === true && !yn;
  const js =
    (e.visiblyBusy as { value?: boolean } | undefined) !== undefined ? (
      <div className={Bt.spinnerRow}>
        {/* 原版内层 className=Bt.spinner,但 07S1Yg 模块无该键(压缩期产物,运行时
            undefined)→ 空闲时 <div/> 零高度;此前写死 spinner_ULYGFA 使空闲行占
            18px → scrollHeight +18 → 首段被吸顶条盖住(第二十六轮像素事故)。
            转圈圈/动效由 Spinner(wae/PLe 对应物)自身根节点渲染。 */}
        <div className={(Bt as unknown as { spinner?: string }).spinner}>
          {Ca ? (
            e.engineSurface ? (
              /* 原体 @304553-304573：engineSurface 真值 → bAt（引擎绘制 spinner 树）；
                 否则 → wae（本地 Spinner）。 */
              <BAt
                store={e.engineSurface as never}
                messages={e.messages as never}
                permissionMode={(e.permissionMode as { value?: string })?.value}
                status={e.status.value}
                startupHooksRunning={(e.startupHooksRunning as { value?: number } | undefined)?.value}
                userPromptSubmitHooksRunning={(e.userPromptSubmitHooksRunning as { value?: boolean } | undefined)?.value}
                spinnerVerbsConfig={
                  (e.config as { value?: { spinnerVerbsConfig?: SpinnerVerbsConfig } } | undefined)?.value
                    ?.spinnerVerbsConfig
                }
                prefersReducedMotionSetting={
                  ((e.config as { value?: { claudeSettings?: { effective?: { prefersReducedMotion?: boolean } } } } | undefined)?.value
                    ?.claudeSettings?.effective?.prefersReducedMotion) === true
                }
                onOpenUrl={t.openURL}
              />
            ) : (
              <Spinner
                permissionMode={(e.permissionMode as { value?: string })?.value}
                status={e.status.value}
                startupHooksRunning={(e.startupHooksRunning as { value?: number } | undefined)?.value}
                userPromptSubmitHooksRunning={(e.userPromptSubmitHooksRunning as { value?: boolean } | undefined)?.value}
                spinnerVerbsConfig={
                  (e.config as { value?: { spinnerVerbsConfig?: SpinnerVerbsConfig } } | undefined)?.value
                    ?.spinnerVerbsConfig
                }
                prefersReducedMotionSetting={
                  ((e.config as { value?: { claudeSettings?: { effective?: { prefersReducedMotion?: boolean } } } } | undefined)?.value
                    ?.claudeSettings?.effective?.prefersReducedMotion) === true
                }
              />
            )
          ) : null}
        </div>
      </div>
    ) : null;

  /* ── Composer 容器（原 Ac @304721-304806） ── */
  const qs = yn && ((e.promptInputActive as { value?: boolean })?.value === true || (e.modInputActive as { value?: boolean })?.value === true);
  let Ac: ReactNode = null;
  if ((t.isAuthenticated as { value?: boolean } | undefined)?.value !== false) {
    Ac = (
      <div style={{ display: fr || Ks || Sa ? "none" : "block" }}>
        {/* 原 Bt.promptInputContainer 在发布 bundle 中即 undefined——保持无类名 */}
        {qs && <div className={Bt.suppressedPermissionHint}>Waiting for permission…</div>}
        <ChatComposer
          session={e as never}
          ref={l}
          onSubmit={onSubmit as never}
          onListFiles={async (query: string) => {
            const result = (await (e.listFiles as (q: string) => Promise<{ files?: unknown[] } | undefined>)(query)) as
              | { files?: unknown[] }
              | undefined;
            return (result?.files ?? []) as never;
          }}
          context={t as never}
          attachedFiles={(e.composerAttachments as { value: unknown[] }).value as never}
          onRemoveFile={(index: number) => {
            (e.composerAttachments as { value: unknown[] }).value = (e.composerAttachments as { value: unknown[] }).value.filter(
              (_x, i2) => i2 !== index,
            );
          }}
          onAddFiles={(files) => void addAttachmentFiles(files)}
          onRemoveSelection={() => (e.dismissSelection as () => void)()}
          onModelSelected={async (model) => {
            // 切回官方模型时,联动停用自定义供应商路由
            const providers = (t as { modelProviders?: { active?: { value: unknown }; setActive?: (s: null) => Promise<unknown> } }).modelProviders;
            if (providers?.active?.value) {
              try {
                await providers.setActive?.(null);
              } catch {}
            }
            if ((e as { setSessionProviderRouting?: (s: null) => Promise<unknown> }).setSessionProviderRouting) {
              try {
                await (e as { setSessionProviderRouting?: (s: null) => Promise<unknown> }).setSessionProviderRouting?.(null);
              } catch {}
            }
            // 原版 @5918000 onModelSelected:async(ie)=>await e.setModel(ie) —— 整个
            // ModelEntry 直传;store.setModel 存 .value 且发整个对象(宿主校验 t.value)
            await (e.setModel as (m: { value: string; [k: string]: unknown }) => Promise<void>)(model);
          }}
          errorMessage={f}
          onDismissError={() => g(undefined)}
          onShowRewindPicker={() => yi(true)}
          onBuildOutputStyle={() => Cn(true)}
          onOpenAgentMap={() => Je("footer_pill")}
        />
        <input ref={y} type="file" accept="*/*" multiple style={{ display: "none" }} onChange={onFileInputChange} />
      </div>
    );
  }

  /* ── Reload Claude 流（原 jo @5897621 / Wr @5897653-5897902 / lTe @5544956 /
   *    GW @5543937 / wo @5898068 / oo @5898118）──
   * jo=async(ie,Ne)=>{await e.openMemoryFile(ie),await Wr(Ne,"After editing, reload")}
   * Wr=async(ie,Ne)=>{let ft;try{ft=await e.showNotification(
   *   `Claude reads ${ie} when a session starts. ${Ne} to apply changes to the current session.`,
   *   "info",["Reload Claude"])}catch{return}
   *   if(ft==="Reload Claude"){try{await e.saveOpenedMemoryFiles()}
   *     catch(vt){g(`${Hb(vt)}, so Claude reloaded with the file as last saved.`)}
   *     try{await e.restartClaude()}catch(vt){g(`Failed to restart Claude: ${Hb(vt)}`)}}}
   * lTe(row)={kind:"other",path:row.path,label:row.name,description:row.description??"",exists:!0}
   * GW(row)=row.name==="MEMORY.md" → 记忆索引行走 jo(lTe(row),"its memory index")，
   * 其余记忆行走 e.openMemoryFile(lTe(row))（均 .catch(oo)）。wo()=关对话框+回焦 composer。
   * Hb(err)=err instanceof Error?err.message:String(err) 后空白归一（@5544509，还原侧
   * inline 判型，与既有 .catch 写法一致）。门面（store.ts:2508 showNotification /
   * :2518 saveOpenedMemoryFiles / :2523 openMemoryFile）失败会抛错，均已 catch。
   * 此前 onOpenFile/onOpenMemory 只调 openMemoryFile 空桩并 toast，无通知/保存/重载
   * 流（审计 2026-11-21 批次 W）。 */
  const lTe = (row: { path: string; name: string; description?: string | null }) =>
    ({ kind: "other", path: row.path, label: row.name, description: row.description ?? "", exists: true });
  const oo = (err: unknown) => {
    g(`Failed to open the file: ${err instanceof Error ? err.message : String(err)}`);
  };
  const Wr = async (what: string, action: string) => {
    let ft: string | undefined;
    try {
      ft = await (e.showNotification as unknown as (
        m: string,
        s?: "info" | "warning" | "error",
        b?: readonly string[],
      ) => Promise<string | undefined>)(
        `Claude reads ${what} when a session starts. ${action} to apply changes to the current session.`,
        "info",
        ["Reload Claude"],
      );
    } catch {
      return;
    }
    if (ft === "Reload Claude") {
      try {
        await (e.saveOpenedMemoryFiles as unknown as () => Promise<void>)();
      } catch (vt) {
        g(`${vt instanceof Error ? vt.message : String(vt)}, so Claude reloaded with the file as last saved.`);
      }
      try {
        await (e.restartClaude as unknown as () => Promise<void> | void)();
      } catch (vt) {
        g(`Failed to restart Claude: ${vt instanceof Error ? vt.message : String(vt)}`);
      }
    }
  };
  const jo = async (row: unknown, what: string) => {
    await (e.openMemoryFile as unknown as (f: unknown) => Promise<void>)(row);
    await Wr(what, "After editing, reload");
  };

  return (
    <div
      className={Bt.sessionLayout}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onKeyDown={onKeyDown}
    >
      <div className={Bt.chatContainer}>
        {/* Gr && dropInfoOverlay @304921-304925 —— chatContainer 首子；主面板
            (IS_SIDEBAR=false) Gr 恒 false，渲染点保留但永不显示（1:1） */}
        {Gr && (
          <div className={Bt.dropInfoOverlay}>
            <span>Drop to attach as context</span>
          </div>
        )}
        {!Gr && isDraggingFile && (
          <div
            style={{
              position: "absolute",
              inset: "8px",
              zIndex: 50,
              pointerEvents: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "12px",
              border: "1.5px dashed rgba(212, 175, 55, 0.75)",
              background: "rgba(13, 14, 17, 0.72)",
              boxShadow: "inset 0 0 28px rgba(212, 175, 55, 0.18)",
              backdropFilter: "blur(6px)",
              color: "#f0cf7b",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            释放以 @引用文件或添加附件
          </div>
        )}
        {/* 错误对话框：重试加载 / 重开会话 / 重新登录 / 重启 */}
        {Mt && (
          <ErrorBanner
            error={Mt}
            startupFailureReason={e.startupFailureReason.value}
            context={t as never}
            onRetryLoad={(e.loadFailed as { value: boolean }).value ? () => { (e.loadFromServer as (o?: { retry?: boolean }) => void)({ retry: true }); } : undefined}
            onStartNewConversation={() => i(OPe(e.messages.value) as never)}
            onSignInAgain={(() => {
              const authed = (t.isAuthenticated as { value?: boolean } | undefined)?.value !== false;
              return authed
                ? () => {
                    (e.error as { value: unknown }).value = undefined;
                    (e.startupFailureReason as { value: unknown }).value = undefined;
                    (t as unknown as { signOut: () => void }).signOut();
                    (t as unknown as { showLogin: () => void }).showLogin();
                  }
                : undefined;
            })()}
            onRestart={() => { (e.restartClaude as () => void)(); }}
            onDismiss={() => {
              (e.error as { value: unknown }).value = undefined;
              (e.startupFailureReason as { value: unknown }).value = undefined;
            }}
          />
        )}
        {/* 加载态 */}
        {(e.isLoading as { value: boolean }).value && <div className={Bt.loadingState}>Loading...</div>}
        {/* 空态欢迎页 */}
        {!(e.isLoading as { value: boolean }).value && !_n && (
          <div className={Bt.emptyState}>
            <EmptyStatePanel
              context={t as never}
              session={e as never}
              inputContainerHeight={d}
              proactiveSuggestions={e.proactiveSuggestions.value as unknown[] | undefined}
              onSuggestionSelect={(suggestion: string) => {
                l.current?.setInputText(suggestion);
                l.current?.focus();
              }}
            />
          </div>
        )}
        {/* 消息容器（sticky 模式；权限卡显示时压暗） */}
        {/* 原体 @304970-304977：messagesContainer 无 React onScroll prop（滚动逻辑走
            A7t/R7t/HLt 监听器 effects + kRt watchHeldPlaces；此前还原自加的 onScroll 已删） */}
        {_n && (
          <div
            ref={s}
            role="region"
            aria-label="Claude Code conversation"
            tabIndex={0}
            {...{ [MATH_SCROLLER_ATTR]: "" }}
            className={`${Bt.messagesContainer} ${Bt.stickyMode} ${window.IS_FULL_EDITOR ? Bt.fullEditor : ""} ${!Ks && fr && !permFolded && w?.toolName !== ASK_USER_QUESTION_TOOL ? Bt.dimmed : ""}`}
          >
            {/* kRt @5389224 —— engine 面板的滚动同步（组件本身渲染 null，只把滚动容器
                交给 store.watchHeldPlaces 以维持「held place」测量）；原版作为容器首个子节点 */}
            {(e as unknown as { engineSurface?: unknown }).engineSurface !== undefined &&
              createElement(kRt, {
                store: (e as unknown as { engineSurface: unknown }).engineSurface,
                scrollerRef: s,
              })}
            {/* 回合分组渲染：focus-view（ec 分组 + He）/ 普通模式（qb）双分支 */}
            {ec
              ? _m.map((group, gi) => {
                  const highlighted =
                    Ce !== undefined &&
                    group.items.some((item) =>
                      item.kind === "fold"
                        ? item.fold.messages.some((m2) => m2.idx === Ce)
                        : item.kind === "message"
                          ? item.idx === Ce
                          : false,
                    );
                  return (
                    <Fragment key={group.key}>
                      {/* 原体 @304994-304995：每组 Fragment 首子 = ym[Ne]（$u 日分隔，关闭时 null） */}
                      {ym[gi]}
                      <div className={`${Bt.turn} ${highlighted ? Bt.highlightedMessage : ""}`}>
                        {group.items.map((item, ii) => He(item, group.globalStart + ii))}
                      </div>
                    </Fragment>
                  );
                })
              : qb.map((group, gi) => {
                  // 原体 @305013-305022：turn div 内逐条目 $t(item, globalStart + itemIdx)；
                  // $e @304855-304859 条目级判定（条目末位 idx 与下一条目首 idx）；
                  // 命中 → 条目之后、turn div 之内插 GRe，Fragment key=MW @278251（single-<od>）。
                  // 还原树普通模式无 fold 项（每条消息独立渲染）→ 条目 = 单消息条目。
                  const vt = (e.teleportedMessageCount as { value?: number } | undefined)?.value;
                  const totalMessages = (e.messages.value as unknown[]).length;
                  const itemElements = group.messages.map(({ idx: ai, msg }) => {
                    const row = renderMessageRow(
                      e as never,
                      msg,
                      messageKey(msg, ai),
                      t as never,
                      Ce === ai,
                      pi,
                      Pn,
                      g,
                      n,
                    );
                    const le = ai; // 条目 messages 末位 idx（单消息条目）
                    const be = ai + 1 < totalMessages; // Od[Ne+1] —— 下一条目（条目连续覆盖消息序列）
                    const Ve = ai + 1;
                    const boundaryHit = vt !== undefined && vt > 0 && le < vt && (Ve >= vt || !be);
                    if (boundaryHit)
                      return (
                        <Fragment key={`single-${odKeys[ai]}`}>
                          {row}
                          <GRe
                            branch={remoteRepoValue}
                            skippedBranch={skippedBranchValue}
                            branchCheckoutFailed={branchCheckoutFailedValue}
                            onCheckout={teleportGreOnCheckout}
                          />
                        </Fragment>
                      );
                    return row;
                  });
                  return (
                    <Fragment key={group.key}>
                      {/* 原体 @305016-305017：每组 Fragment 首子 = ik[Ne]（$u 日分隔，关闭时 null） */}
                      {ik[gi]}
                      <div className={Bt.turn}>{itemElements}</div>
                    </Fragment>
                  );
                })}
            {/* 子代理任务尾（原 _p.tail → XLe） */}
            {_p !== undefined && _p.tail.length > 0 && (
              <div className={Bt.turn}>
                <XXLe session={e as never} tasks={_p.tail as never} />
              </div>
            )}
            {/* 原体 @305035：spinner 行 js —— maps/tail 之后的独立兄弟节点（非末组 Fragment 内） */}
            {js}
            {/* 被持有（未投递）的提示行 */}
            {(e.heldPrompts.value as Array<{ uuid: string; message: ChatMessage; notice?: { type: string } }>).map(({ uuid, message, notice }) => (
              <Fragment key={uuid}>
                {renderMessageRow(e as never, message, `held-${uuid}`, t as never, false, pi, Pn, g, n, {
                  readOnly: false,
                  busy: (e.busy as { value: boolean }).value,
                  held: true,
                })}
                {notice?.type === "meta" ? <XYFt message={notice as never} /> : null}
              </Fragment>
            ))}
            {/* 底部滚动锚（高度 = 输入区高度） */}
            <div ref={r} style={{ height: `${d}px`, minHeight: `${d}px` }} />
          </div>
        )}
        <div className={`${Bt.messageGradient} ${window.IS_FULL_EDITOR ? Bt.fullEditor : ""}`} />
        <div ref={a} className={`${Bt.inputContainer} ${Ks || Sa ? Bt.hostUnresponsive : ""}`}>
          {showJumpToBottom && _n && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                marginBottom: "8px",
                pointerEvents: "none",
              }}
            >
              <button className="cds-inline-btn"
                type="button"
                aria-label="回到底部最新消息"
                onClick={() => {
                  _.current = false;
                  x.current = null;
                  BA(s, true);
                  setShowJumpToBottom(false);
                }}
                style={{
                  pointerEvents: "auto",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "4px 12px",
                  borderRadius: "999px",
                  border: "1px solid rgba(212, 175, 55, 0.32)",
                  background: "rgba(20, 22, 27, 0.92)",
                  color: "#f0cf7b",
                  fontSize: "11.5px",
                  fontWeight: 500,
                  cursor: "pointer",
                  boxShadow: "0 4px 14px rgba(0, 0, 0, 0.42)",
                  backdropFilter: "blur(8px)",
                }}
              >
                <span>↓ 回到底部</span>
              </button>
            </div>
          )}
          {(e.awsAuthInProgress as { value?: { output: unknown; error: unknown } | null })?.value && (
            <div className={Bt.authStatusContainer}>
              <XLTt
                output={(e.awsAuthInProgress as { value: { output: unknown; error: unknown } }).value.output}
                error={(e.awsAuthInProgress as { value: { output: unknown; error: unknown } }).value.error}
              />
            </div>
          )}
          {/* auto-mode fallback 权限卡 */}
          {Qi?.dialogKind === Ek && (
            <div className={Bt.permissionsContainer}>
              <XCDt session={e as never} request={Qi as never} openURL={t.openURL} />
            </div>
          )}
          {/* fable 超额确认卡 */}
          {Qi?.dialogKind === Ik && (
            <div className={Bt.permissionsContainer}>
              <XDDt session={e as never} request={Qi as never} openURL={t.openURL} />
            </div>
          )}
          {/* refusal fallback 编辑提示卡 */}
          {Qi?.dialogKind === "refusal_fallback_prompt" && (
            <div className={Bt.permissionsContainer}>
              <XRFt
                session={e as never}
                request={Qi as never}
                openURL={t.openURL}
                onEditPrompt={() => {
                  const first = (_W(e.messages.value) as string[])[0];
                  if (first) l.current?.recallSentPrompt(first);
                  l.current?.focus();
                }}
              />
            </div>
          )}
          {/* 工具权限卡（原 @305110-305152：三子 BTt/条件 xAt/lNt） */}
          {fr && w && (
            <div ref={c} className={Bt.permissionsContainer} {...(FTt(w.plugin, Bt.permissionsContainer) as Record<string, unknown>)}>
              <XBTt plugin={w.plugin} />
              {/* 原 @305117-305130 —— 条件子：引擎面板在册且 AskUserQuestion
                  （sc @8912）→ xAt(EngineAskUserCard) 树卡，key=toolUseId */}
              {((e as unknown as { engineSurface?: unknown }).engineSurface) &&
              w.toolName === "AskUserQuestion" &&
              w.toolUseId !== undefined ? (
                <XXAt
                  store={(e as unknown as { engineSurface: unknown }).engineSurface}
                  toolUseId={w.toolUseId}
                  inputs={w.inputs}
                  onOpenUrl={(u: string) => (t.openURL as (u: string) => void)(u)}
                  key={w.toolUseId}
                />
              ) : null}
              <XLNt
                key={w.id}
                request={w as never}
                context={t as never}
                autoModeAvailable={(e.autoModeAvailability as { value?: string })?.value === "available"}
                folded={permFolded}
                onFoldedChange={setPermFolded}
                onAnswered={() => {
                  answeredRequestRef.current = w; // 原 @305139-305141 I.current = w（读面 = 主 layout effect Ve 已答回底分支 @303760-303765，43 轮后已还原）
                }}
                onLogEvent={(name: string, data: unknown) => (e.logEvent as (n: string, d?: unknown) => void)(name, data)}
                onPermissionModeChange={(mode: string, persist: boolean) =>
                  // 原 @305144-305148 —— 直传返回值（lNt 内 await i(c,!0) 读
                  // accepted/refused 决定 auto 被拒回落 acceptEdits @287613）
                  (e.setPermissionModeFromPermissionRequest as (mode: string, persist: boolean) => Promise<string>)(
                    mode,
                    persist,
                  )
                }
              />
            </div>
          )}
          {/* 会话在他处打开提示 */}
          {Sa && !Ks && (t.isAuthenticated as { value?: boolean })?.value === true && (
            <DDt onOpenHere={() => (e.openHereAnyway as () => void)()} />
          )}
          {/* 原体 @305149-305171 —— gAt(EngineAbovePrompt)：inputContainer 子列表内、
              DDt 之后 NDt 之前（engineSurface && !Ks && !Sa 门控） */}
          {(e as unknown as { engineSurface?: unknown }).engineSurface !== undefined && !Ks && !Sa ? (
            <EngineAbovePrompt
              store={(e as unknown as { engineSurface: unknown }).engineSurface as never}
              isWorking={(e.busy as { value?: boolean }).value ?? false}
              isIdle={!(e.busy as { value?: boolean }).value && !Go}
              givesWay={mAt({ isPermissionCardShown: fr, isDialogShown: Qi !== undefined, isTypingInStack: (e.stackInputActive as { value?: boolean })?.value ?? false })}
              keepsHeight={Qi !== undefined && !fr && ((e.stackInputActive as { value?: boolean })?.value ?? false)}
              isComposerShown={!fr}
              composer={l as React.RefObject<unknown>}
              onOpenUrl={t.openURL}
            />
          ) : null}
          {/* reopen skipped 卡 */}
          {Lr !== undefined && !Ks && !Sa && (t.isAuthenticated as { value?: boolean })?.value === true && (
            <NDt title={Lr.title} unfinishedOpens={Lr.unfinishedOpens} onOpenAnyway={Lr.openAnyway} />
          )}
          {Ks && (t.isAuthenticated as { value?: boolean })?.value === true && <XMW />}
          {/* Antigravity 风格 Files With Changes 变更审查栏 */}
          <FilesWithChangesBar session={e as never} context={t as never} />
          {Ac}
        </div>
        {/* ===== 对话框群（每个关闭后焦点回 Composer） ===== */}
        {contextOpen && (
          <XSAt session={e as never} onClose={() => { ei(false); l.current?.focus(); }} />
        )}
        {mcpOpen && (
          <XODt
            isOpen={mcpOpen}
            initialServer={mcpInitial ?? undefined}
            initialJsonMode={mcpJsonMode}
            operations={{
              getMcpServers: () => (e.getMcpServers as () => Promise<unknown>)(),
              setMcpServerEnabled: (name: string, enabled: boolean) => (e.setMcpServerEnabled as (n: string, v: boolean) => Promise<void>)(name, enabled),
              reconnectMcpServer: (name: string) => (e.reconnectMcpServer as (n: string) => Promise<void>)(name),
              authenticateMcpServer: (name: string) => (e.authenticateMcpServer as (n: string) => Promise<void>)(name),
              clearMcpServerAuth: (name: string) => (e.clearMcpServerAuth as (n: string) => Promise<void>)(name),
              submitMcpOAuthCallbackUrl: (name: string, url: string) => (e.submitMcpOAuthCallbackUrl as (n: string, u: string) => Promise<void>)(name, url),
              addMcpServer: (name: string, transport: string, args: unknown) => (e.addMcpServer as (n: string, tr: string, a: unknown) => Promise<void>)(name, transport, args),
              removeMcpServer: (name: string, src?: unknown) => (e.removeMcpServer as (n: string, s?: unknown) => Promise<void>)(name, src),
            }}
            onClose={() => { R(false); O(null); setMcpJsonMode(false); l.current?.focus(); }}
            context={t as never}
          />
        )}
        {hooksOpen && (
          <XEDt
            isOpen={hooksOpen}
            claudeSettings={(e.config as { value?: { claudeSettings?: unknown } })?.value?.claudeSettings as never}
            refreshClaudeSettings={async () => (((await (e.refreshClaudeSettingsIfRunning as () => Promise<unknown>)()) as { claudeSettings?: unknown } | undefined)?.claudeSettings ?? null) as never}
            getHooksListing={async () => (((await (e.getHooksListingIfRunning as () => Promise<unknown>)()) as { listing?: unknown } | undefined)?.listing ?? null) as never}
            editHook={async (hook: never) => {
              const result = (await (e.editHookIfRunning as (h: unknown) => Promise<unknown>)(hook)) as { listing?: unknown; error?: unknown; pending?: unknown; refusal?: unknown; unconfirmed?: unknown } | null;
              return result ? { listing: result.listing, error: result.error, pending: result.pending, refusal: result.refusal, unconfirmed: result.unconfirmed } : null;
            }}
            openFile={(fp: string) => (e.openFile as (p: string) => void)(fp)}
            context={t as never}
            onClose={() => { We(false); l.current?.focus(); }}
          />
        )}
        {designLogin && (
          <XUNt
            load={() => (e.getDesignLoginDialog as () => Promise<unknown>)()}
            onSignIn={(opt: unknown) => (e.designLogin as (o: unknown) => void)(opt)}
            onSubmitCode={(code: string) => (e.designLoginCode as (c: string) => void)(code)}
            onCancel={() => void (e.designLoginCancel as () => Promise<void>)()}
            onOpenUrl={(url: string) => t.openURL(url)}
            startAtOnce={designLogin.startAtOnce}
            onClose={() => { F(null); l.current?.focus(); }}
          />
        )}
        {chromeOpen && (
          <XKDt
            chromeStatus={(e.chromeMcpState as { value?: { status?: string } })?.value?.status ?? "disconnected"}
            load={() => (e.getChromeDialog as () => Promise<unknown>)()}
            onSetEnabledByDefault={(v: boolean) => (e.setChromeSetting as (v: boolean) => void)(v)}
            onOpenUrl={(url: string) => (e.openUrl as (u: string) => void)(url)}
            loadBrowsers={() => (e.getChromeBrowsers as () => Promise<unknown>)()}
            onSelectBrowser={(b: string) => (e.selectChromeBrowser as (b: string) => void)(b)}
            onClose={() => { V(false); l.current?.focus(); }}
          />
        )}
        {rulesOpen && (
          <XFNt session={e as never} onClose={() => { oe(false); l.current?.focus(); }} />
        )}
        {sandboxOpen && (
          <XGNt
            load={() => (e.getSandboxDialog as () => Promise<unknown>)()}
            onEdit={(s2: unknown) => (e.setSandboxSetting as (s: unknown) => void)(s2)}
            onClose={() => { pe(false); l.current?.focus(); }}
          />
        )}
        {modelProvidersOpen && (
          // 有意添加(非原版):供应商管理对话框(顶层管理面,不走会话通道)。
          <ModelProviderDialog context={t as never} onClose={() => { mpe(false); l.current?.focus(); }} />
        )}
        {stylesOpen && (
          <XENt
            session={e as never}
            existingStyles={
              // 原 @305281-305283:outputStyleList ?? drawnClaudeConfig.available_output_styles
              // (drawnClaudeConfig 是会话对象上的信号,原 @195094 claudeConfig ??
              // storedClaudeConfig,store.ts:1113;宿主 update_state 的 state 不携带
              // 该键 → e.config 回退恒 undefined,曾致重名校验永不触发)
              (e.outputStyleList as { value?: unknown })?.value ??
              (e.drawnClaudeConfig as { value?: { available_output_styles?: unknown } } | undefined)?.value?.available_output_styles
            }
            onClose={() => { Cn(false); l.current?.focus(); }}
            onSaved={() => {
              Cn(false);
              l.current?.focus();
              (t as unknown as { commandRegistry: { executeCommand: (c: string) => void } }).commandRegistry.executeCommand("output-style");
            }}
          />
        )}
        {transcriptOpen && (
          <XRt
            session={e as never}
            context={t as never}
            renderTranscriptRow={(m: ChatMessage, key: string, x: unknown) =>
              renderMessageRow(e as never, m, key, t as never, false, pi, Pn, g, n, x as never)
            }
            onClose={() => { wt(false); l.current?.focus(); }}
          />
        )}
        {skillsOpen && (
          <XPFt
            commandRegistry={(t as unknown as { commandRegistry: unknown }).commandRegistry}
            skills={{
              load: () => (e.getSkillsDialog as (o?: unknown) => Promise<unknown>)({ startClaude: skillsStartClaude }),
              onSetState: (name: string, state: unknown) => {
                // SkillsDialog 的 onSetState 第一个实参是完整 SkillRow（S）而非 name——
                // 原版接线 `onSetState(i,e.name,t,e.handles)` 把 e.handles 一并上送
                // （宿主 setSkillState 要求 handles 为合法 memory row，缺失即返回
                // "Not a skill state edit."）。此处按 SkillRow 形态转发。
                const row = name as unknown as { name: string; handles?: unknown };
                (e.setSkillState as unknown as (n: string, s: unknown, h?: unknown) => void)(row.name, state, row.handles);
              },
            }}
            onSelect={(cmd: { id: string }) => {
              Be(false);
              tt(false);
              l.current?.focus();
              (t as unknown as { commandRegistry: { executeCommand: (c: string) => void } }).commandRegistry.executeCommand(cmd.id);
            }}
            onClose={() => { Be(false); tt(false); l.current?.focus(); }}
          />
        )}
        {memoryKind && (
          <XJDt
            kind={memoryKind}
            load={() => (e.getMemoryDialog as () => Promise<unknown>)()}
            onOpenFile={(fp: unknown) => {
              // 原体 @5929557 wo()+jo(ie,"instruction files").catch(oo)
              je(null);
              l.current?.focus();
              void jo(fp, "instruction files").catch(oo);
            }}
            onOpenMemory={(fp: unknown) => {
              // 原体 @5929557 wo()+(GW(ie)?jo(lTe(ie),"its memory index"):e.openMemoryFile(lTe(ie))).catch(oo)
              je(null);
              l.current?.focus();
              void ((fp as { name?: string }).name === "MEMORY.md"
                ? jo(lTe(fp as { path: string; name: string; description?: string | null }), "its memory index")
                : (e.openMemoryFile as unknown as (f: unknown) => Promise<void>)(
                    lTe(fp as { path: string; name: string; description?: string | null }),
                  )).catch(oo);
            }}
            onReadMemory={(fp: string) => (e.readMemoryFile as (f: string) => Promise<unknown>)(fp)}
            onSaveMemory={async (fp: string, content: string, v: unknown) => {
              // 原体 @5929690:let vt=await e.writeMemoryFile(ie,Ne,ft);if(GW(ie))Wr("its memory index","Reload");return vt
              const vt = await (e.writeMemoryFile as (f: string, c: string, a: unknown) => Promise<unknown>)(fp, content, v);
              if ((fp as unknown as { name?: string }).name === "MEMORY.md") void Wr("its memory index", "Reload");
              return vt;
            }}
            onDeleteMemory={(fp: string, k: unknown) => (e.deleteMemoryFile as (f: string, k: unknown) => Promise<void>)(fp, k)}
            onOpenFolder={(fp: string) => (e.openMemoryFolder as (f: string) => void)(fp)}
            onSetSetting={(k: string, v: unknown) => (e.setMemorySetting as (k: string, v: unknown) => void)(k, v)}
            onClose={() => { je(null); l.current?.focus(); }}
          />
        )}
        {statusOpen && (
          <XFFt load={() => (e.getStatus as () => Promise<unknown>)()} onClose={() => { ji(false); l.current?.focus(); }} />
        )}
        {exportOpen && (
          <FDt
            load={() => (e.exportConversation as () => Promise<unknown>)() as never}
            onSave={async () => { (e.openExportDocument as () => void)(); }}
            onExported={(target: string, done: boolean) =>
              (e.logEvent as (n: string, d?: unknown) => void)("conversation_exported", { from_dialog: true, to_file: target === "file", done })
            }
            onClose={() => { Re(false); l.current?.focus(); }}
          />
        )}
        {rewindOpen && (
          <RewindDialog
            session={e as never}
            context={t as never}
            onCreateNewSession={n as never}
            onRewindError={(msg: string) => g(msg)}
            onClose={() => { yi(false); l.current?.focus(); }}
          />
        )}
        {(() => {
          const feedbackState = e.feedbackDialog.value;
          return feedbackState ? (
          <IA
            isOpen
            initialText={feedbackState.report}
            onSubmit={(text: string) => {
              const onSent = feedbackState.onSent;
              (e.submitFeedback as (t: string, o?: unknown) => Promise<unknown>)(text, { confirmSent: !onSent }).then((ok) => {
                if (ok) onSent?.();
              });
            }}
            onClose={() => {
              e.feedbackDialog.value = undefined;
              l.current?.focus();
            }}
            openURL={t.openURL}
            savedLocally={e.feedbackSavedLocally as boolean | undefined}
          />
          ) : null;
        })()}
        {pluginsOpen && (
          <XOFt
            isOpen={pluginsOpen}
            operations={{
              listPlugins: (mode: unknown) => (e.listPlugins as (m?: unknown) => Promise<unknown>)(mode),
              listMarketplaces: () => (e.listMarketplaces as () => Promise<unknown>)(),
              getMcpServers: () => (e.getMcpServers as () => Promise<unknown>)(),
              installPlugin: (name: string, marketplace: string, source?: unknown) => (e.installPlugin as unknown as (...a: unknown[]) => Promise<unknown>)(name, marketplace, source),
              uninstallPlugin: (name: string, marketplace: string, source?: unknown) => (e.uninstallPlugin as unknown as (...a: unknown[]) => Promise<unknown>)(name, marketplace, source),
              updatePlugin: (name: string, marketplace: string, source?: unknown) => (e.updatePlugin as unknown as (...a: unknown[]) => Promise<unknown>)(name, marketplace, source),
              getPluginOptions: (name: string) => (e.getPluginOptions as (n: string) => Promise<unknown>)(name),
              savePluginOptions: (name: string, options: unknown) => (e.savePluginOptions as (n: string, o: unknown) => Promise<unknown>)(name, options),
              setPluginEnabled: (name: string, enabled: boolean, source?: unknown) => (e.setPluginEnabled as unknown as (...a: unknown[]) => Promise<unknown>)(name, enabled, source),
              addMarketplace: (source: string, name?: string) => (e.addMarketplace as unknown as (...a: unknown[]) => Promise<unknown>)(source, name),
              findLinkMarketplace: (source: string) => (e.findLinkMarketplace as (s: string) => Promise<unknown>)(source),
              removeMarketplace: (name: string) => (e.removeMarketplace as (n: string) => Promise<unknown>)(name),
              refreshMarketplace: (name: string) => (e.refreshMarketplace as (n: string) => Promise<unknown>)(name),
              reloadPlugins: () => (e.reloadPlugins as () => Promise<void>)(),
              pluginReloadFailed: e.pluginReloadFailed,
            }}
            onClose={() => {
              const pending = e.pendingPluginInstall as { value?: unknown } | undefined;
              if (pending) pending.value = undefined;
              de(false);
            }}
            onRestartNeeded={() => (e.restartClaude as () => void)()}
            context={t as never}
          />
        )}
      </div>
      {/* ── dock 门控 + 书签/副问题面板（原 @5927xxx ChatArea 主 return 尾部） ── */}
      {(e as unknown as { engineSurface?: unknown }).engineSurface !== undefined &&
      !Ks &&
      !Sa &&
      !a4(e).value.visible ? (
        <Iae
          store={(e as unknown as { engineSurface: unknown }).engineSurface as never}
          placement="dock"
          isIdle={!(e.busy as { value?: boolean }).value && !fr && Qi === undefined}
          onOpenUrl={t.openURL}
        />
      ) : null}
      {a4(e).value.visible ? (
        <XUAt
          session={e as never}
          context={t as never}
          onHide={() => {
            sq(e as never);
            l.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}
