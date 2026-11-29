/**
 * bAt —— engineSurface 真值时的 Spinner 插件树变体（挂账 B；当前唯一仍缺的 spinner 分支）。
 *
 * 原始符号（webview/index.pretty.js 行号）：
 *   bAt @280423-280505  props {store,messages,permissionMode,status,startupHooksRunning=0,
 *                       userPromptSubmitHooksRunning=!1,spinnerVerbsConfig,
 *                       prefersReducedMotionSetting,onOpenUrl}；Dt()；
 *                       {word:c,maxLen:d}=MLe(s)；u=available.value&&mayAsk("Spinner",ULe)；
 *                       h=u?MTn(t.value):void 0；p=i==="compacting"?"Compacting":r?NW:null；
 *                       f=At(()=>u?{word:c,message:p,suffix:VLe,mode:h}:ATn,[u,c,p,h])；
 *                       {tree:g,props:y,drawnBy:b,handlers:_}=pf({store,component:"Spinner",
 *                       instanceId:ULe,props:f,viewport:u?lastMeasuredViewport:void 0,onOpenUrl:l})；
 *                       x=i0(At(()=>y===void 0?void 0:{label:NTn(y,f),by:b},[y,f,b]),u)；
 *                       w=g!==null&&!py(g)；w→C=span.visuallyHidden "Claude is working"，
 *                       否则 C=PLe(label：o>0→void 0／x===void 0&&rowStanding==="held"→""／
 *                       x?.label===void 0→void 0／否则 (x.by??[void 0]).map(K7)+x.label 拼接)；
 *                       S=G(null)；ty(S,u?g:void 0)；根 div ref=S style=DTn；
 *                       g===null||!hy(g)→C，否则 fragment[xA(...own:w?null:C...),w?C:null]
 *   MTn @280398         模式推导：messages 尾条 assistant content 尾块——
 *                       partial tool_use→"tool-input"/partial thinking|redacted_thinking→
 *                       "thinking"/partial→"responding"/tool_use 无结果→"tool-use"/否则"requesting"
 *   NTn @280391         标签：word/message/suffix 守卫（与 f 全等→void 0）；r=message??word；
 *                       suffix 缺省 "…" 且 r 已以省略号结尾（TTn）→原样，否则 r+suffix；
 *                       Gy 截断 RTn=200
 *   ULe/ATn/DTn/VLe/TTn/RTn @280388-280397 常量："main"/{}/{display:"contents"}/"…"/
 *                       /(…|\.\.\.)$/ /200
 *
 * 依赖（全部复用既有还原，本轮仅补 export）：
 *   Dt=useSignals（store.ts）；MLe=useSpinnerWord/PLe=SpinnerDisplay/NW=SUBMIT_HOOKS_TEXT
 *   （Spinner.tsx @201/@239/@278025）；useEngineSite=pf（engineSite.ts，EngineSiteResult 含
 *   props）；i0/py/hy/ty/xA（MessageRow.tsx @1948/@1974/@1985/@1943/@2097）；
 *   Gy/PluginBadge=K7（ChatAreaParts.tsx @374/@481）；q1.visuallyHidden（内联副本，
 *   同 Spinner.tsx/MessageRow.tsx）。
 *
 * hooks 语义：Dt=useSignals G=useRef At=useMemo m/k=createElement me=Fragment
 */

import { createElement as m, Fragment as me, useMemo as At, useRef as G } from "react";
import type { ReactNode } from "react";
import { useSignals } from "../../store";
import { useEngineSite, type EngineSiteStore } from "../engineSite";
import { Gy, PluginBadge as K7 } from "../ChatAreaParts";
import { xA, i0, py, hy, ty } from "../MessageRow";
import type { ChatMessage } from "../MessageRow";
import {
  SUBMIT_HOOKS_TEXT as NW,
  useSpinnerWord as MLe,
  SpinnerDisplay as PLe,
  type SpinnerVerbsConfig,
} from "../Spinner";

/* 原符号 → hooks 对齐（k=createElement 双别名；Dt=useSignals） */
const k = m;
const Dt = useSignals;

/** ULe @280388 —— Spinner 站点实例 id */
const ULe = "main";
/** VLe @280389 —— 缺省后缀 */
const VLe = "…";
/** TTn @280390 —— 省略号结尾（全角/半角） */
const TTn = /(…|\.\.\.)$/;
/** RTn @280391 —— 标签列宽上限 */
const RTn = 200;
/** ATn @280392 —— 站点不可用时的空 props（恒同一引用） */
const ATn = {};
/** DTn @280393 —— 根节点样式 */
const DTn = { display: "contents" };
/** q1.visuallyHidden —— a11y 隐藏类（与 MessageRow/Spinner 内联副本同值） */
const q1 = { visuallyHidden: "visuallyHidden_ZQjaqw" } as const;

/** 引擎站点 store 面（EngineSurfaceManager 的结构子集；EngineSiteStore 供 useEngineSite） */
type BAtStore = EngineSiteStore & {
  mayAsk(component: string, instanceId: string): boolean;
  rowStanding(component: string, instanceId: string): "free" | "held" | "released";
};

/** NTn @280391 —— 1:1 转写 */
export function NTn(
  e: { word?: unknown; message?: unknown; suffix?: unknown },
  t: { word?: unknown; message?: unknown; suffix?: unknown },
): string | undefined {
  const { word: n, message: i, suffix: o = VLe } = e;
  if (
    typeof n !== "string" ||
    (i !== null && typeof i !== "string") ||
    typeof o !== "string" ||
    (n === t.word && i === t.message && o === t.suffix)
  )
    return;
  const r = i ?? n;
  return Gy(o === VLe && TTn.test(r) ? r : r + o, RTn);
}

/** MTn @280398 —— 1:1 转写 */
export function MTn(
  messages: ChatMessage[],
): "tool-input" | "thinking" | "responding" | "tool-use" | "requesting" {
  const t = messages.at(-1);
  const n = t?.type === "assistant" ? t.content.at(-1) : undefined;
  if (n === undefined) return "requesting";
  const { type: i } = n.content;
  if (n.isPartial)
    return i === "tool_use"
      ? "tool-input"
      : i === "thinking" || i === "redacted_thinking"
        ? "thinking"
        : "responding";
  return i === "tool_use" && n.toolResult?.value === undefined
    ? "tool-use"
    : "requesting";
}

/** bAt @280423-280505 —— 1:1 转写（JSX 等价的 m/k createElement 形态原样保留） */
export function bAt({
  store,
  messages,
  permissionMode: n,
  status: i,
  startupHooksRunning: o = 0,
  userPromptSubmitHooksRunning: r = false,
  spinnerVerbsConfig: s,
  prefersReducedMotionSetting: a,
  onOpenUrl: l,
}: {
  store: BAtStore;
  messages: { value: ChatMessage[] };
  permissionMode: string | undefined;
  status: string | undefined;
  startupHooksRunning?: number;
  userPromptSubmitHooksRunning?: boolean;
  spinnerVerbsConfig?: SpinnerVerbsConfig;
  prefersReducedMotionSetting?: boolean;
  onOpenUrl: (u: string) => void;
}): ReactNode {
  Dt();
  const { word: c, maxLen: d } = MLe(s);
  const u = store.available.value && store.mayAsk("Spinner", ULe);
  const h = u ? MTn(messages.value) : undefined;
  const p = i === "compacting" ? "Compacting" : r ? NW : null;
  const f = At(
    () => (u ? { word: c, message: p, suffix: VLe, mode: h } : ATn),
    [u, c, p, h],
  );
  const {
    tree: g,
    props: y,
    drawnBy: b,
    handlers: _,
  } = useEngineSite({
    store,
    component: "Spinner",
    instanceId: ULe,
    props: f,
    viewport: u ? store.lastMeasuredViewport : undefined,
    onOpenUrl: l,
  });
  const x = i0(
    At(
      () => (y === undefined ? undefined : { label: NTn(y, f), by: b }),
      [y, f, b],
    ),
    u,
  );
  const w = g !== null && !py(g);
  const C = w
    ? m("span", {
        className: q1.visuallyHidden,
        children: "Claude is working",
      })
    : m(PLe, {
        permissionMode: n,
        status: i,
        startupHooksRunning: o,
        userPromptSubmitHooksRunning: r,
        prefersReducedMotionSetting: a,
        word: c,
        maxLen: d,
        label:
          o > 0
            ? undefined
            : x === undefined && store.rowStanding("Spinner", ULe) === "held"
              ? ""
              : x?.label === undefined
                ? undefined
                : k(me, {
                    children: [
                      (x.by ?? [undefined]).map((E) =>
                        m(K7, { plugin: E }, E ?? ""),
                      ),
                      x.label,
                    ],
                  }),
      });
  const S = G(null);
  return (
    ty(S, u ? g : undefined),
    m("div", {
      ref: S,
      style: DTn,
      children:
        g === null || !hy(g)
          ? C
          : k(me, {
              children: [
                m(xA, {
                  store: store as never,
                  component: "Spinner",
                  plugins: b,
                  tree: g,
                  own: w ? null : C,
                  handlers: _,
                }),
                w ? C : null,
              ],
            }),
    })
  );
}
