/**
 * components/recovered/fPt.tsx —— composer chin 栏(V2 footer,1:1 转写)。
 *
 * 主符号(restored/webview/index.pretty.js 行号):
 *   fPt @294516-294776 —— function fPt({ session, mode, availablePermissionModes,
 *     currentSelection, canSendMessage, toggleCommandMenu, onRemoveSelection,
 *     onCompact, onOpenAgentMap, onAttachFile, onInsertAtMention,
 *     browserIntegrationSupported, onTerminalCollaborator, modelSelector })
 *     即 fPt/FPt 大小写错配里的 fPt(FPt @296031 是另一符号,Vt(memo) 包装,
 *     不属于本锚点)。
 *
 * 用途:composer 底部(footer V2)横条,`data-fit-stage` 三段式收纳:
 *   stage0 全量(附件菜单/命令菜单/用量/缓存指示/远控/agent map/模型 pill/
 *   模型选择弹层/选区 chip/spacer/权限模式/发送),stage1/2 依宽度递减
 *   (WMt),stage2 时模型 pill 换行到独立 modelPillRow。焦点保护:
 *   容器重排时若焦点曾在本容器内且已丢失,则回焦模型 pill 按钮(f/x)。
 *
 * 调用点(pretty.js:297334-297381):
 *   m(fPt, { session: t, modelSelector: { isOpen: te && !q, onToggle, onClose: fi,
 *     onModelSelected: c, commandRegistry: i.commandRegistry },
 *     mode: t.permissionMode.value ?? "default", availablePermissionModes: qe(),
 *     currentSelection: t.selection.value, canSendMessage: Xk(_, r),
 *     toggleCommandMenu: Xi, onRemoveSelection, onCompact: Je,
 *     onOpenAgentMap: g, onAttachFile, onInsertAtMention,
 *     browserIntegrationSupported: t.config.value?.browserIntegrationSupported,
 *     onTerminalCollaborator: void 0 })
 *
 * hooks 对应(机器核对 pretty.js:145-184 react 派发表):
 *   B=useState(@181) G=useRef(@177) ut=useCallback(@153) Z=useEffect(@160)
 *   ni=useLayoutEffect(@171) At=useMemo(@172) Fg=useSyncExternalStore(@184)
 *   Dt=useSignals(store.ts:79,渲染期捕获自动订阅);
 *   m/k=同一 jsx 工厂 kkt(@254980-254981,react-jsx automatic runtime,JSX 等价),
 *   me=Fragment(@254979);Ke/Vt=classic createElement/forwardRef(@145-149)。
 *   _0 @7534 = RV @6433(react-dom unstable_batchedUpdates,离散优先级批处理)。
 *
 * 依赖(既有实现,直接 import,集成时如有重复以彼处为准):
 *   Dt  @177858  → ../../store useSignals
 *   ea  @293055  → ../../styles stylesgGYT1w(19 键逐字一致)
 *   Q5  @292846  → ../../styles stylesLu5mZA(7 键逐字一致)
 *   oU  @293015  → ../../styles stylesEGyesg(4 键逐字一致)
 *   cle @293095  → ../../styles stylesiRsA(3 键逐字一致)
 *   Wb  @286709  → ../../styles stylesv41KHw(5 键逐字一致)
 *   cRe @294456  → ../SmallComponents stylesP2QnnQ(usage/pie)
 *   e9  @294352  → ../../styles stylesjamplw(pill/pillOn/pillLink)
 *   K5  @278637  → ../../styles stylesBIoFGQ(7 键逐字一致)
 *   Zw  @274544  → ../../styles styles0c4GDA(8 键逐字一致)
 *   Hu  @286937  → ../../styles commandMenu(12 键 G8AMvA 逐字一致)
 *   El  @292015  → ../../styles keybindingDialog(17 键 G_S7FQ 逐字一致)
 *   ta  @293987  → ../../styles menuPopup(30 键 8RAulQ 逐字一致)
 *   pPt/NMn/hPt/cRe @294412-294488、TA/hTe/kAn @286716-286747 →
 *                 ../SmallComponents 已有同名 1:1 实现(UsageIndicator/
 *                 UsageButton/PieIcon/FooterTooltip);因该文件当前经由
 *                 ./placeholders 的重导出尚在并行接线(esbuild 打包会断),
 *                 本文件按 recovered 文件惯例内联逐字副本,集成时去重
 *   nU  @292045  → ./AMt CommandRow(forerwRef 命令行,已转写并 export)
 *   za  @267213  → ../ModalDiffDialog IconButton(=PEt,逐字一致)
 *   eu  @254934  → ./gy eu(XMark;OMn 关闭钮)
 *
 * 依赖(尚未存在于 recovered/,完整定义随本文件转写并 export,集成时去重):
 *   与 recovered/<名>.tsx 可能重复,集成时去重 —— 下述全部 inline 符号:
 *   fit/测量:zMt/VNn/$Te/HMt/WMt/UMt/$Nn/VMt/MMn @292800-294515
 *   左侧菜单:KMt + $Mt/jMt/ale/qMt 图标 @292855-292989
 *   agent map:lle/jTe/GMt/GNn/ZNn + f8/RN/Z$/mVe + ff/GLn @189060-278661
 *   缓存指示:ZMt/XNn/QNn + Hse/YMt + AW/zb + F$/A$t/LWe/TWe/AWe/DWe/NWe
 *             @186370-293140
 *   模型选择:tPt + GTe/dle/QMt/qTe/JMt/KTe/rU/sU/aU/ePt/JNn/eMn + Rb
 *             @254722-293488;ZTe 模型 pill @293489-293518
 *   权限模式:dPt @294065-294351 + 16px 图标(pMn/fMn→tRe、xMn/wMn→ple、
 *             _Mn/yMn→iRe、aMn/lMn→ule)+ 20px 图标(nPt/iPt/oPt/rPt/sPt/
 *             sRe/aRe/lPt/cPt/BW/aPt)+ Aae 滑杆/EA + Sh 开关 + g5
 *             @254722-280840
 *   远控 pill:uPt + lRe + KV/$r/Nm @180365-294379
 *   选区 chip:PMn/OMn @294777-294800
 *   发送/停止:a7e(=Vt(jxn),heroicons mini stop)@254905-254927、
 *             Eae @279541-279556
 *   effort:kAt/FW/Tae/Rae/SAt/VTn/kA/Lae/EA @280732-280765
 *   模型名:oPe/Tk/TWt/IWt/Ak/_ue/IPe/LPe/HWt/WWt/fPe/KD/UWt/VWt/xue/AC/H9/VV
 *          @178239-178691;rj/WVe/Aqt/UC/UVe/Dqt/tfe/aj/VVe/sj/$Ve/Xg/jVe
 *          @189846-189911;ev @177871
 *   弹层杂项:fEt/mm/mEt @266242-266246(外点忽略标记,与 ChatComposer/
 *            ModalDiffDialog 同名局部实现可能重复)
 *
 * 已知语义钉子(原版字面行为,勿"修复"):
 *   - tPt 的 `b` 从未赋值 → effort-auto 行恒不渲染(原版如此,1:1 保留);
 *   - Tae 恒返回 false → dPt 的 effort 行总是显示 "(等级)" 内联标签,
 *     Aae 滑杆恒 unmarked=false;
 *   - kAt 忽略第三参(effortAuto);
 *   - fPt dPt 调用里有一字面空展开 `...{}`(原样保留);
 *   - 原版对 displayName 缺省的模型条目会在 aj/VVe 抛 TypeError(潜在缺陷,
 *     1:1 保留语义;TS 侧以非空断言表达该前提,标注处见 aj/VVe)。
 */

import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
  type SVGAttributes,
} from "react";

import { unstable_batchedUpdates as _0 } from "react-dom";

import { useSignals as Dt } from "../../store";
import {
  commandMenu as Hu,
  keybindingDialog as El,
  menuPopup as ta,
  styles0c4GDA as Zw,
  stylesBIoFGQ as K5,
  stylesEGyesg as oU,
  stylesgGYT1w as ea,
  stylesiRsA as cle,
  stylesjamplw as e9,
  stylesLu5mZA as Q5,
  stylesv41KHw as Wb,
} from "../../styles";
import { IconButton as za } from "../ModalDiffDialog";
import type { PermissionMode } from "../placeholders";
import { CommandRow as nU, type AMtCommand } from "./AMt";
import { eu } from "./gy";
import { HistoryIcon as Hse } from "./HistoryIcon";
import { Rb } from "./IPt";
import { ComposerEnhanceButton, ComposerContinueButton } from "../composerStats";

/* 集成去重(2026-11-17):Hse 主定义 recovered/HistoryIcon.tsx(Hse @272064-272077);
 * Rb 主定义 recovered/IPt.tsx(原 uwn @255173-255197,Rb @255198;路径逐字一致)。
 * 下方原内联副本删除,导出面以 re-export 保持。 */
export { Hse, Rb };

/** JSX 标签别名(小写开头会被 esbuild/tsc 当作字符串标签;原 gPt.tsx Eu=eu 同法) */
const Nu = nU;
const Za = za;

/* ════════════════════════════════════════════════════════════════════
 * esbuild/Babel 规则:小写字母开头的 JSX 标签被当作字符串元素,故凡
 * 小写开头的压缩名组件一律以大写首字母别名引用(原 recovered/gPt.tsx
 * `const Eu = eu` 同法)。$ 开头($Mt)不在小写字母之列,可直接用作标签。
 * ════════════════════════════════════════════════════════════════════ */

/* ════════════════════════════════════════════════════════════════════
 * 共享类型(fPt 及其子树的读取面;字段集按锚点逐字钉死)
 * ════════════════════════════════════════════════════════════════════ */

/** 模型列表条目(ev/Xg/aj/UC/tPt/eMn 的读取面) */
export interface ModelEntry {
  value: string;
  displayName?: string;
  description?: string;
  resolvedModel?: string;
  promoListPrice?: string;
  /** Xg 分派读取(effort 能力);dPt 不读 */
  supportsEffort?: boolean;
  supportedEffortLevels?: string[];
  [k: string]: unknown;
}

/** 选区信息(PMn/OMn 的读取面) */
export interface FptSelection {
  filePath: string;
  startLine: number;
  endLine: number;
  selectedText?: string;
  [k: string]: unknown;
}

/** 子代理状态(f8/RN/Z$/mVe 的读取面) */
export interface FptAgentState {
  status: string;
  taskId?: string;
  agentId?: string;
  [k: string]: unknown;
}

/** 权限请求条目(f8 的读取面:只取 agentId) */
export interface FptPermissionRequest {
  agentId?: string;
  [k: string]: unknown;
}

/** prompt cache 记录(F$ 的读取面) */
export interface FptPromptCacheRecord {
  messageId?: string;
  anchorAt?: number;
  ttl?: "5m" | "1h";
  recacheTokens?: number;
  compactedAt?: number;
  [k: string]: unknown;
}

/** prompt cache 窗口(F$ @186431 的返回联合) */
export type FptPromptCacheWindow =
  | { kind: "unknown" }
  | { kind: "warm"; ttl: "5m" | "1h"; msLeft: number; minutesLeft: number }
  | {
      kind: "cold";
      reason: "compacted" | "expired";
      idleMs: number;
      recacheTokens: number | undefined;
    };

/** 远控状态(uPt/fPt 的读取面) */
export type FptRemoteControlState =
  | { status: "disconnected" }
  | { status: "connecting" }
  | { status: "connected"; sessionUrl?: string }
  | { status: "error"; error: string };

/** 用量数据(fPt → pPt 的读取面) */
export interface FptUsageData {
  totalTokens: number;
  contextWindow: number;
  maxOutputTokens: number;
  [k: string]: unknown;
}

/** config(fPt 的读取面:experimentGates/modelSetting) */
export interface FptConfig {
  experimentGates?: Record<string, unknown> | null;
  modelSetting?: string;
  [k: string]: unknown;
}

/** drawnClaudeConfig(ev/Xg/tPt 的读取面) */
export interface FptClaudeConfig {
  models?: ModelEntry[];
  unavailable_models?: ModelEntry[];
  [k: string]: unknown;
}

/** fPt 对 session 的读取面(调用方传原版 SessionStore;结构子集) */
export interface FptSession {
  busy: { value: boolean };
  interrupt(): void;
  drawnClaudeConfig: { value?: FptClaudeConfig | null };
  modelSelection: { value: string | undefined };
  effortLevel: { value: string | undefined };
  setEffortLevel(level: string): void;
  /** store.ts 尚无此信号;类型按消费面钉死(Tae 仅作真值判定) */
  effortAutoControl: { value: unknown };
  ultracodeAvailable: { value: boolean };
  ultracodeActive: { value: boolean };
  setUltracode(on: boolean): void;
  lastServedModel: { value: string | null | undefined };
  config: { value?: FptConfig | null };
  remoteControlState: { value: FptRemoteControlState };
  remoteControlAvailable: { value: boolean | undefined };
  agentMapAgents: { value: Map<string, FptAgentState> };
  permissionRequests: { value: Iterable<FptPermissionRequest> };
  usageData: { value: FptUsageData };
  setPermissionMode(mode: PermissionMode, announce: boolean): void;
  logEvent(name: string, data?: Record<string, unknown>): void;
  promptCacheRecord: { value?: FptPromptCacheRecord | null };
  selection: { value: FptSelection | undefined };
}

/** 模型选择器子弹层的命令形状(tPt → nU 的读取面;AMtCommand 兼容) */
export interface FptModelCommand {
  id: string;
  label: string;
  description?: string;
  origin?: string;
  lockedReason?: string;
  notice?: string;
}

/** tPt 对 commandRegistry 的读取面(getCommand/executeCommand/subscribe/version) */
export interface FptModelSelectorRegistry {
  version: number;
  subscribe(listener: () => void): () => void;
  getCommand(id: string): FptModelCommand | undefined;
  executeCommand(id: string): void;
}

/** 有意添加(非原版):药丸弹层的供应商模型分组数据面(store context.modelProviders 直传)。 */
export interface FptModelProvidersPicker {
  view: {
    value:
      | {
          providers?: Array<{
            providerId: string;
            providerName?: string | null;
            enabled: boolean;
            executable: boolean;
            effectiveConfig: { group?: string | null };
            models?: Array<{ modelId: string; enabled: boolean; selectable: boolean }>;
          }>;
        }
      | null;
  };
  active: { value: { providerId: string; modelId: string } | null };
  /** 有意添加(非原版):会话级覆盖(incipit per-window 隔离);优先于全局 active 展示 ✓ 与药丸标签前缀。 */
  sessionOverride?: { value: { providerId: string; modelId: string; providerName?: string } | null };
  /** onPick(providerId, providerName, modelId)——调用方写会话路由+settings model(照 ZCodium 选型即生效)。 */
  onPick(providerId: string, providerName: string, modelId: string): void;
}

/** fPt 的 modelSelector 入参(调用点 @297339-297353 逐字;providers 为有意添加可选字段) */
export interface FptModelSelectorState {
  isOpen: boolean;
  onToggle(): void;
  onClose(): void;
  onModelSelected(model: ModelEntry): void;
  commandRegistry?: FptModelSelectorRegistry;
  providers?: FptModelProvidersPicker;
}

/** fPt 入参(锚点解构 @294516-294531 + 调用点类型) */
export interface FptProps {
  session: FptSession;
  mode: PermissionMode;
  availablePermissionModes: PermissionMode[];
  currentSelection?: FptSelection;
  canSendMessage: boolean;
  toggleCommandMenu(): void;
  onRemoveSelection(): void;
  onCompact(): void;
  onOpenAgentMap(): void;
  onAttachFile(): void;
  onInsertAtMention(query: string): void;
  browserIntegrationSupported?: boolean;
  /** 锚点透传给 KMt 且 KMt 不读(调用点恒传 void 0),无行为钉死 */
  onTerminalCollaborator?: unknown;
  modelSelector: FptModelSelectorState;
  draftText?: string;
  onReplaceDraft?: (text: string) => void;
  onEnhancePrompt?: (text: string) => Promise<string | null | undefined>;
  onQuickContinue?: (text?: string) => void;
}

/* ════════════════════════════════════════════════════════════════════
 * 小工具(与其他文件的私有副本可能重复,集成时去重)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 fEt @266242 —— 外点忽略事件标记集(与 recovered/fPt 外同名实现可能重复) */
const fEt = new WeakSet<object>();
/** 原 mm @266243 */
export function mm(e: object): void {
  fEt.add(e);
}
/** 原 mEt @266246 */
export function mEt(e: unknown): boolean {
  return e != null && fEt.has(e);
}

/** 原 rc @178316 —— 单复数(count===1 → 单数形) */
export function rc(e: number, t: string, n: string = `${t}s`): string {
  return e === 1 ? t : n;
}

/** 原 KV @180365 —— 恒等(状态透传) */
export function KV(e: string): string {
  return e;
}
/** 原 $r @180371 —— 远控状态 → 埋点值(恒等) */
export function $r(e: string): string {
  return KV(e);
}

/** 原 Nm @190244 —— 仅放行 http(s) URL */
export function Nm(e: string | undefined): string | undefined {
  if (!e) return;
  try {
    const t = new URL(e);
    if (t.protocol === "http:" || t.protocol === "https:") return e;
    return;
  } catch {
    return;
  }
}

/* ════════════════════════════════════════════════════════════════════
 * heroicons(forwardRef,Ke/Vt 写法 → JSX;title/titleId 透传)
 * ════════════════════════════════════════════════════════════════════ */

interface HeroIconProps extends SVGAttributes<SVGSVGElement> {
  title?: string;
  titleId?: string;
}

/** 原 jxn @254905-254924,a7e = Vt(jxn) @254926 —— heroicons mini stop(方块) */
export const a7e = forwardRef<SVGSVGElement, HeroIconProps>(
  function a7e({ title, titleId, ...n }, i) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={i}
        aria-labelledby={titleId}
        {...n}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path d="M5.25 3A2.25 2.25 0 0 0 3 5.25v9.5A2.25 2.25 0 0 0 5.25 17h9.5A2.25 2.25 0 0 0 17 14.75v-9.5A2.25 2.25 0 0 0 14.75 3h-9.5Z" />
      </svg>
    );
  },
);
const A7e = a7e;

/** 原 Eae @279541-279556 —— 发送(向上箭头,20px) */
export function Eae({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
    >
      <path
        d="M10 3C10.1326 3.00003 10.2598 3.05274 10.3535 3.14648L15.3536 8.14648C15.5486 8.34174 15.5487 8.6583 15.3536 8.85352C15.1583 9.04873 14.8418 9.04863 14.6465 8.85352L10.5 4.70703V16.5C10.5 16.7761 10.2761 16.9999 10 17C9.72389 17 9.50003 16.7761 9.50003 16.5V4.70703L5.35353 8.85352C5.15827 9.04862 4.84172 9.04868 4.6465 8.85352C4.45128 8.6583 4.45138 8.34176 4.6465 8.14648L9.64651 3.14648L9.72268 3.08398C9.8042 3.02967 9.90062 3 10 3Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** 原 $Mt @292855 —— 加号(20px,display:block) */
export function $Mt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M10 5C10.2761 5 10.5 5.22386 10.5 5.5V9.5H14.5C14.7761 9.5 15 9.72386 15 10C15 10.2417 14.8286 10.4437 14.6006 10.4902L14.5 10.5H10.5V14.5C10.5 14.7761 10.2761 15 10 15C9.72386 15 9.5 14.7761 9.5 14.5V10.5H5.5L5.39941 10.4902C5.17145 10.4437 5 10.2417 5 10C5 9.75829 5.17145 9.55629 5.39941 9.50977L5.5 9.5H9.5V5.5C9.5 5.22386 9.72386 5 10 5Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** 原 jMt @292870 —— 文件/上下文图标(20px;别名 JMtIcon:JMt 已被常量占用) */
export function jMt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
    >
      <path
        d="M11.5859 2C11.9837 2.00004 12.3652 2.15818 12.6465 2.43945L15.5605 5.35352C15.8418 5.63478 16 6.01629 16 6.41406V16.5C16 17.3284 15.3284 18 14.5 18H5.5C4.72334 18 4.08461 17.4097 4.00781 16.6533L4 16.5V3.5C4 2.67157 4.67157 2 5.5 2H11.5859ZM5.5 3C5.22386 3 5 3.22386 5 3.5V16.5C5 16.7761 5.22386 17 5.5 17H14.5C14.7761 17 15 16.7761 15 16.5V7H12.5C11.6716 7 11 6.32843 11 5.5V3H5.5ZM12.54 13.3037C12.6486 13.05 12.9425 12.9317 13.1963 13.04C13.45 13.1486 13.5683 13.4425 13.46 13.6963C13.1651 14.3853 12.589 15 11.7998 15C11.3132 14.9999 10.908 14.7663 10.5996 14.4258C10.2913 14.7661 9.88667 14.9999 9.40039 15C8.91365 15 8.50769 14.7665 8.19922 14.4258C7.89083 14.7661 7.48636 15 7 15C6.72386 15 6.5 14.7761 6.5 14.5C6.5 14.2239 6.72386 14 7 14C7.21245 14 7.51918 13.8199 7.74023 13.3037L7.77441 13.2373C7.86451 13.0913 8.02513 13 8.2002 13C8.40022 13.0001 8.58145 13.1198 8.66016 13.3037C8.88121 13.8198 9.18796 14 9.40039 14C9.61284 13.9998 9.9197 13.8197 10.1406 13.3037L10.1748 13.2373C10.2649 13.0915 10.4248 13.0001 10.5996 13C10.7997 13 10.9808 13.1198 11.0596 13.3037C11.2806 13.8198 11.5874 13.9999 11.7998 14C12.0122 14 12.319 13.8198 12.54 13.3037ZM12.54 9.30371C12.6486 9.05001 12.9425 8.93174 13.1963 9.04004C13.45 9.14863 13.5683 9.44253 13.46 9.69629C13.1651 10.3853 12.589 11 11.7998 11C11.3132 10.9999 10.908 10.7663 10.5996 10.4258C10.2913 10.7661 9.88667 10.9999 9.40039 11C8.91365 11 8.50769 10.7665 8.19922 10.4258C7.89083 10.7661 7.48636 11 7 11C6.72386 11 6.5 10.7761 6.5 10.5C6.5 10.2239 6.72386 10 7 10C7.21245 10 7.51918 9.8199 7.74023 9.30371L7.77441 9.2373C7.86451 9.09126 8.02513 9 8.2002 9C8.40022 9.00008 8.58145 9.11981 8.66016 9.30371C8.88121 9.8198 9.18796 10 9.40039 10C9.61284 9.99978 9.9197 9.81969 10.1406 9.30371L10.1748 9.2373C10.2649 9.09147 10.4248 9.00014 10.5996 9C10.7997 9 10.9808 9.11975 11.0596 9.30371C11.2806 9.8198 11.5874 9.99989 11.7998 10C12.0122 10 12.319 9.81985 12.54 9.30371ZM12 5.5C12 5.77614 12.2239 6 12.5 6H14.793L12 3.20703V5.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
const JMtIcon = jMt;

/** 原 ale @292884 —— 浏览器(地球,20px) */
export function ale({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
    >
      <path
        d="M7.27056 3.0498C11.1055 1.5437 15.4369 3.42942 16.9473 7.26367C18.4585 11.1003 16.573 15.4359 12.7364 16.9473C8.89988 18.4583 4.56422 16.5736 3.05278 12.7373C1.54295 8.90435 3.42288 4.57201 7.252 3.05663C7.25553 3.05522 7.2592 3.05413 7.26275 3.05273C7.26529 3.05172 7.26801 3.05079 7.27056 3.0498ZM8.64165 14.5283C8.0577 14.958 7.56424 15.4198 7.17779 15.8896C8.21362 16.3858 9.37639 16.6096 10.5508 16.5098C10.2225 16.2862 9.8976 16.0029 9.58208 15.6748C9.26318 15.3432 8.9475 14.9583 8.64165 14.5283ZM13.1573 12.5351C12.5306 12.6659 11.8819 12.8585 11.2276 13.1162C10.573 13.3741 9.96673 13.6758 9.419 14.0078C9.69466 14.3937 9.97392 14.7371 10.254 15.0283C10.7036 15.4959 11.1333 15.8156 11.5118 15.9863C11.8879 16.1559 12.1766 16.1643 12.3936 16.0791C12.6107 15.9936 12.8179 15.7903 12.9776 15.4092C13.138 15.0262 13.2342 14.4991 13.2442 13.8506C13.2504 13.4466 13.2188 13.0053 13.1573 12.5351ZM3.63775 8.51855C3.346 9.76629 3.41676 11.1121 3.92193 12.3945C4.42681 13.6762 5.29209 14.7083 6.35552 15.4219C6.82015 14.8304 7.42016 14.2628 8.127 13.748C7.66916 12.9972 7.24587 12.1466 6.88384 11.2275C6.52169 10.3082 6.25061 9.397 6.07329 8.53515C5.20572 8.64053 4.38061 8.63422 3.63775 8.51855ZM16.0811 12.3828C15.4778 12.3027 14.8016 12.3016 14.0811 12.3857C14.1507 12.9087 14.1839 13.4053 14.1768 13.8652C14.1698 14.3208 14.124 14.75 14.0362 15.1377C14.9636 14.4096 15.6617 13.4524 16.0811 12.3828ZM11.0948 6.7705C10.4885 7.14026 9.824 7.47239 9.11431 7.75195C8.40443 8.03157 7.69183 8.2418 6.99614 8.38476C7.16153 9.17591 7.41295 10.0225 7.75298 10.8857C8.09278 11.7483 8.48607 12.5376 8.90435 13.2285C9.51063 12.8587 10.1761 12.5276 10.8858 12.248C11.5954 11.9685 12.3075 11.7572 13.003 11.6143C12.8377 10.8236 12.5869 9.97794 12.2471 9.11523C11.9071 8.25206 11.5134 7.46188 11.0948 6.7705ZM13.6426 4.57714C13.178 5.16855 12.5789 5.73625 11.8721 6.25097C12.3302 7.00222 12.7541 7.85307 13.1163 8.77245C13.4783 9.69152 13.7486 10.6024 13.9258 11.4639C14.7933 11.3584 15.6186 11.3649 16.3614 11.4805C16.6528 10.233 16.5841 8.88752 16.0792 7.60546C15.5739 6.32297 14.7071 5.29067 13.6426 4.57714ZM5.96196 4.86327C5.03553 5.59096 4.33718 6.54756 3.91802 7.6162C4.52112 7.69641 5.19683 7.69821 5.91704 7.61425C5.84742 7.09104 5.81623 6.59385 5.82329 6.13378C5.83032 5.679 5.87424 5.25038 5.96196 4.86327ZM8.48833 4.01367C8.1118 3.8439 7.82262 3.83644 7.60552 3.92187C7.38855 4.0075 7.18206 4.20998 7.02251 4.59081C6.86218 4.97369 6.76591 5.50006 6.75591 6.14843C6.74971 6.55226 6.78033 6.99382 6.84185 7.46386C7.46869 7.33317 8.11809 7.14252 8.77251 6.88476C9.42681 6.62702 10.0316 6.32305 10.5792 5.9912C10.3037 5.6057 10.026 5.26167 9.74615 4.9707C9.29657 4.50322 8.86676 4.18435 8.48833 4.01367ZM12.8223 4.10937C11.7866 3.61351 10.6235 3.3904 9.44927 3.49023C9.7775 3.71355 10.1027 3.99633 10.418 4.32421C10.7369 4.65579 11.0526 5.04068 11.3585 5.4707C11.9424 5.04095 12.4359 4.57931 12.8223 4.10937Z"
        fill="currentColor"
      />
    </svg>
  );
}
const Ale = ale;

/** 原 qMt @292898 —— 上传(向上托盘,20px) */
export function qMt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
    >
      <path
        d="M16.5 13C16.7761 13 17 13.2239 17 13.5V15.5C17 16.3284 16.3284 17 15.5 17H4.5C3.67157 17 3 16.3284 3 15.5V13.5C3 13.2239 3.22386 13 3.5 13C3.77614 13 4 13.2239 4 13.5V15.5C4 15.7761 4.22386 16 4.5 16H15.5C15.7761 16 16 15.7761 16 15.5V13.5C16 13.2239 16.2239 13 16.5 13ZM10 3C10.1428 3 10.2791 3.06122 10.374 3.16797L14.374 7.66797L14.4326 7.75C14.5492 7.95128 14.5127 8.21347 14.332 8.37402C14.1515 8.53433 13.8873 8.53961 13.7012 8.40039L13.626 8.33203L10.5 4.81445V13.5C10.5 13.7761 10.2761 14 10 14C9.72386 14 9.5 13.7761 9.5 13.5V4.81445L6.37402 8.33203C6.19064 8.53834 5.87437 8.55725 5.66797 8.37402C5.46166 8.19064 5.44275 7.87437 5.62598 7.66797L9.62598 3.16797L9.70508 3.09668C9.79001 3.03458 9.89298 3 10 3Z"
        fill="currentColor"
      />
    </svg>
  );
}
const QMti = qMt;

/** 原 lle @293021 —— agent 流程图标(20px,display:block) */
export function lle({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M6.42857 4.64286C7.09408 4.64286 7.65168 5.09834 7.81041 5.71429H12.6786C13.9607 5.71429 15 6.75362 15 8.03571C15 9.3178 13.9607 10.3571 12.6786 10.3571H11.9336L10.2525 12.0382C10.113 12.1777 9.88696 12.1777 9.74749 12.0382L8.06641 10.3571H7.32143C6.43383 10.3571 5.71429 11.0767 5.71429 11.9643C5.71429 12.8519 6.43383 13.5714 7.32143 13.5714H12.1896C12.3483 12.9555 12.9059 12.5 13.5714 12.5C14.3604 12.5 15 13.1396 15 13.9286C15 14.7175 14.3604 15.3571 13.5714 15.3571C12.9059 15.3571 12.3483 14.9017 12.1896 14.2857H7.32143C6.03934 14.2857 5 13.2464 5 11.9643C5 10.6822 6.03934 9.64286 7.32143 9.64286H8.06641L9.74749 7.96177L9.80329 7.91574C9.94192 7.82419 10.1305 7.83973 10.2525 7.96177L11.9336 9.64286H12.6786C13.5662 9.64286 14.2857 8.92331 14.2857 8.03571C14.2857 7.14811 13.5662 6.42857 12.6786 6.42857H7.81041C7.65168 7.04451 7.09408 7.5 6.42857 7.5C5.63959 7.5 5 6.86041 5 6.07143C5 5.28245 5.63959 4.64286 6.42857 4.64286ZM13.5714 13.2143C13.1769 13.2143 12.8571 13.5341 12.8571 13.9286C12.8571 14.3231 13.1769 14.6429 13.5714 14.6429C13.9659 14.6429 14.2857 14.3231 14.2857 13.9286C14.2857 13.5341 13.9659 13.2143 13.5714 13.2143ZM8.71931 10L10 11.2807L11.2807 10L10 8.71931L8.71931 10ZM6.42857 5.35714C6.03408 5.35714 5.71429 5.67694 5.71429 6.07143C5.71429 6.46592 6.03408 6.78571 6.42857 6.78571C6.82306 6.78571 7.14286 6.46592 7.14286 6.07143C7.14286 5.67694 6.82306 5.35714 6.42857 5.35714Z"
        fill="currentColor"
      />
    </svg>
  );
}
const Lle = lle;

/* Hse —— 集成去重(2026-11-17):主定义 recovered/HistoryIcon.tsx,顶部 import+re-export。 */

/** 原 YMt @293142 —— 文档图标(20px,display:block;选区 chip 用) */
export function YMt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M11.1768 5.03125C11.5017 5.03139 11.8139 5.15936 12.046 5.38672L13.7891 7.09473C14.0274 7.32826 14.1621 7.64782 14.1622 7.98145V13.7891C14.1621 14.475 13.6059 15.0311 12.92 15.0312H7.26764C6.58173 15.0311 6.02555 14.475 6.02545 13.7891V6.27344C6.02557 5.58755 6.58175 5.03137 7.26764 5.03125H11.1768ZM7.26764 6.02539C7.1306 6.02551 7.01971 6.1364 7.01959 6.27344V13.7891C7.01969 13.9261 7.13059 14.038 7.26764 14.0381H12.92C13.057 14.038 13.1679 13.9261 13.168 13.7891V8.38574H11.6153C10.9295 8.38562 10.3734 7.82932 10.3731 7.14355V6.02539H7.26764ZM11.3672 7.14355C11.3675 7.28046 11.4784 7.39148 11.6153 7.3916H12.6719L11.3672 6.1123V7.14355Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** 原 XMt @293157 —— 命令菜单图标(20px,display:block) */
export function XMt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M14 4.5C14.8284 4.5 15.5 5.17157 15.5 6V14C15.5 14.8284 14.8284 15.5 14 15.5H6C5.17157 15.5 4.5 14.8284 4.5 14V6C4.5 5.17157 5.17157 4.5 6 4.5H14ZM6 5.5C5.72386 5.5 5.5 5.72386 5.5 6V14L5.50977 14.1006C5.55629 14.3286 5.75829 14.5 6 14.5H14L14.1006 14.4902C14.2961 14.4503 14.4503 14.2961 14.4902 14.1006L14.5 14V6C14.5 5.75829 14.3286 5.55629 14.1006 5.50977L14 5.5H6ZM11.0527 6.77734C11.1762 6.53042 11.4767 6.4294 11.7236 6.55273C11.9704 6.67627 12.0706 6.97676 11.9473 7.22363L8.94727 13.2236C8.82381 13.4701 8.52409 13.5701 8.27734 13.4473C8.03042 13.3238 7.9294 13.0233 8.05273 12.7764L11.0527 6.77734Z"
        fill="currentColor"
      />
    </svg>
  );
}

/* —— dPt 的 16px heroicons(Ke/Vt 写法 → JSX;原 aMn/lMn/pMn/fMn/_Mn/yMn/xMn/wMn) —— */

/** 原 aMn @293612-293637,ule = Vt(aMn) @293638 —— 双右 chevron(16px) */
export const ule = forwardRef<SVGSVGElement, HeroIconProps>(
  function ule({ title, titleId, ...n }, i) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={i}
        aria-labelledby={titleId}
        {...n}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path
          fillRule="evenodd"
          d="M12.78 7.595a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06-1.06l2.72-2.72-2.72-2.72a.75.75 0 0 1 1.06-1.06l3.25 3.25Zm-8.25-3.25 3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06-1.06l2.72-2.72-2.72-2.72a.75.75 0 0 1 1.06-1.06Z"
          clipRule="evenodd"
        />
      </svg>
    );
  },
);
const Ule = ule;

/** 原 pMn @293690-293711,fMn→tRe @293712 —— 快进(16px) */
export const tRe = forwardRef<SVGSVGElement, HeroIconProps>(
  function tRe({ title, titleId, ...n }, i) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={i}
        aria-labelledby={titleId}
        {...n}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path d="M2.53 3.956A1 1 0 0 0 1 4.804v6.392a1 1 0 0 0 1.53.848l5.113-3.196c.16-.1.279-.233.357-.383v2.73a1 1 0 0 0 1.53.849l5.113-3.196a1 1 0 0 0 0-1.696L9.53 3.956A1 1 0 0 0 8 4.804v2.731a.992.992 0 0 0-.357-.383L2.53 3.956Z" />
      </svg>
    );
  },
);
const TRe = tRe;

/** 原 _Mn @293764-293787,iRe = Vt(_Mn) @293788 —— 暂停(16px) */
export const iRe = forwardRef<SVGSVGElement, HeroIconProps>(
  function iRe({ title, titleId, ...n }, i) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={i}
        aria-labelledby={titleId}
        {...n}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path d="M4.5 2a.5.5 0 0 0-.5.5v11a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-11a.5.5 0 0 0-.5-.5h-1ZM10.5 2a.5.5 0 0 0-.5.5v11a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-11a.5.5 0 0 0-.5-.5h-1Z" />
      </svg>
    );
  },
);
const IRe = iRe;

/** 原 xMn @293788-293811,ple = Vt(xMn) @293812 —— 铅笔(16px) */
export const ple = forwardRef<SVGSVGElement, HeroIconProps>(
  function ple({ title, titleId, ...n }, i) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={i}
        aria-labelledby={titleId}
        {...n}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path
          fillRule="evenodd"
          d="M11.013 2.513a1.75 1.75 0 0 1 2.475 2.474L6.226 12.25a2.751 2.751 0 0 1-.892.596l-2.047.848a.75.75 0 0 1-.98-.98l.848-2.047a2.75 2.75 0 0 1 .596-.892l7.262-7.261Z"
          clipRule="evenodd"
        />
      </svg>
    );
  },
);
const Ple = ple;

/* —— dPt 的 20px 图标 —— */

/** 原 nPt @293862 —— bypass(20px,display:block) */
export function nPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M5 2.5C5.93171 2.5 6.71235 3.13768 6.93457 4H13.75C15.5449 4 17 5.45507 17 7.25C17 9.04493 15.5449 10.5 13.75 10.5H12.707L10.3535 12.8535C10.1583 13.0488 9.84175 13.0488 9.64648 12.8535L7.29297 10.5H6.25C5.00736 10.5 4 11.5074 4 12.75C4 13.9926 5.00736 15 6.25 15H13.0654C13.2877 14.1377 14.0683 13.5 15 13.5C16.1046 13.5 17 14.3954 17 15.5C17 16.6046 16.1046 17.5 15 17.5C14.0683 17.5 13.2877 16.8623 13.0654 16H6.25C4.45507 16 3 14.5449 3 12.75C3 10.9551 4.45507 9.5 6.25 9.5H7.29297L9.64648 7.14648L9.72461 7.08203C9.91869 6.95387 10.1827 6.97562 10.3535 7.14648L12.707 9.5H13.75C14.9926 9.5 16 8.49264 16 7.25C16 6.00736 14.9926 5 13.75 5H6.93457C6.71235 5.86232 5.93171 6.5 5 6.5C3.89543 6.5 3 5.60457 3 4.5C3 3.39543 3.89543 2.5 5 2.5ZM15 14.5C14.4477 14.5 14 14.9477 14 15.5C14 16.0523 14.4477 16.5 15 16.5C15.5523 16.5 16 16.0523 16 15.5C16 14.9477 15.5523 14.5 15 14.5ZM8.20703 10L10 11.793L11.793 10L10 8.20703L8.20703 10ZM5 3.5C4.44772 3.5 4 3.94772 4 4.5C4 5.05228 4.44772 5.5 5 5.5C5.55228 5.5 6 5.05228 6 4.5C6 3.94772 5.55228 3.5 5 3.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
const NPt = nPt;

/** 原 iPt @293877 —— effort 滑杆图标(256 viewBox,display:block) */
export function iPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 256 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M248,120h-8V88a16,16,0,0,0-16-16H208V64a16,16,0,0,0-16-16H168a16,16,0,0,0-16,16v56H104V64A16,16,0,0,0,88,48H64A16,16,0,0,0,48,64v8H32A16,16,0,0,0,16,88v32H8a8,8,0,0,0,0,16h8v32a16,16,0,0,0,16,16H48v8a16,16,0,0,0,16,16H88a16,16,0,0,0,16-16V136h48v56a16,16,0,0,0,16,16h24a16,16,0,0,0,16-16v-8h16a16,16,0,0,0,16-16V136h8a8,8,0,0,0,0-16ZM32,168V88H48v80Zm56,24H64V64H88V192Zm104,0H168V64h24V175.82c0,.06,0,.12,0,.18s0,.12,0,.18V192Zm32-24H208V88h16Z"
        fill="currentColor"
      />
    </svg>
  );
}
const IPt = iPt;

/** 原 oPt @293892 —— auto 小图标(20px,display:block) */
export function oPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M9.3488 5.39354C9.95664 4.5744 11.25025 5.17788 11.01325 6.16991L10.39619 8.74991H13.133C13.90325 8.74991 14.34494 9.62726 13.88619 10.24587L10.65131 14.60631C10.0435 15.42569 8.74959 14.82212 8.98686 13.82994L9.60393 11.24994H6.86709C6.09684 11.24994 5.65504 10.37256 6.11391 9.75395L9.3488 5.39354ZM10.40531 6.02465C10.48425 5.69407 10.05313 5.49296 9.85052 5.76586L6.61562 10.12625C6.46281 10.3325 6.61039 10.62494 6.86709 10.62494H10.00006C10.09569 10.62494 10.18613 10.66894 10.24544 10.74394C10.30456 10.819 10.32613 10.91712 10.304 11.01006L9.59478 13.97519C9.51565 14.30594 9.94697 14.50713 10.14956 14.234L13.3845 9.87358C13.53712 9.66738 13.38969 9.37492 13.133 9.37492H10.00006C9.90439 9.37491 9.81395 9.33101 9.75469 9.2559C9.69557 9.18083 9.67389 9.08272 9.69609 8.98978L10.40531 6.02465Z"
        fill="currentColor"
      />
    </svg>
  );
}
const OPt = oPt;

/** 原 rPt @293907 —— acceptEdits V2(20px,display:block) */
export function rPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M11.6318 4.01755C11.898 4.0903 12.055 4.36553 11.9824 4.63181L8.98242 15.6318C8.90966 15.8981 8.63449 16.0551 8.36816 15.9824C8.10193 15.9096 7.94495 15.6345 8.01758 15.3682L11.0176 4.36814C11.0904 4.10198 11.3656 3.94496 11.6318 4.01755ZM13.124 6.17088C13.3059 5.96324 13.6213 5.94229 13.8291 6.124L17.8291 9.62401L17.9014 9.70213C17.9647 9.78753 18 9.8918 18 9.99999C18 10.1441 17.9375 10.281 17.8291 10.376L13.8291 13.876L13.7471 13.9346C13.5449 14.0498 13.2833 14.011 13.124 13.8291C12.9649 13.6472 12.9606 13.3824 13.1016 13.1973L13.1709 13.124L16.7412 9.99999L13.1709 6.87596C12.9632 6.69409 12.9422 6.37865 13.124 6.17088ZM6.25293 6.06541C6.45509 5.95024 6.71675 5.98907 6.87598 6.17088C7.03513 6.35277 7.03933 6.61758 6.89844 6.80271L6.8291 6.87596L3.25879 9.99999L6.8291 13.124C7.03682 13.3058 7.05771 13.6213 6.87598 13.8291C6.69413 14.0368 6.37869 14.0578 6.1709 13.876L2.1709 10.376L2.09863 10.2978C2.03528 10.2124 2 10.1082 2 9.99999C2.00005 9.8559 2.06247 9.71891 2.1709 9.62401L6.1709 6.124L6.25293 6.06541Z"
        fill="currentColor"
      />
    </svg>
  );
}
const RPt = rPt;

/** 原 sPt @293922 —— acceptEdits V2 小(20px,display:block) */
export function sPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M11.01987 6.26097C11.18625 6.30644 11.28438 6.47846 11.239 6.64488L9.36401 13.51988C9.31854 13.68631 9.14656 13.78444 8.9801 13.739C8.81371 13.6935 8.71559 13.52156 8.76099 13.35512L10.636 6.48009C10.6815 6.31374 10.8535 6.2156 11.01987 6.26097ZM11.9525 7.6068C12.06619 7.47702 12.26331 7.46393 12.39319 7.5775L14.89319 9.76501L14.93837 9.81383C14.97794 9.86721 15 9.93238 15 9.99999C15 10.09006 14.96094 10.17563 14.89319 10.235L12.39319 12.4225L12.34194 12.45913C12.21556 12.53112 12.05206 12.50687 11.9525 12.39319C11.85306 12.2795 11.85037 12.114 11.9385 11.99831L11.98181 11.9525L14.21325 9.99999L11.98181 8.04748C11.852 7.93381 11.83887 7.73666 11.9525 7.6068ZM7.65808 7.54088C7.78443 7.4689 7.94797 7.49317 8.04749 7.6068C8.14696 7.72048 8.14958 7.88599 8.06152 8.00169L8.01819 8.04748L5.78674 9.99999L8.01819 11.9525C8.14801 12.06612 8.16107 12.26331 8.04749 12.39319C7.93383 12.523 7.73668 12.53613 7.60681 12.4225L5.10681 10.235L5.06164 10.18613C5.02205 10.13275 5 10.06762 5 9.99999C5.00003 9.90994 5.03904 9.82432 5.10681 9.76501L7.60681 7.5775L7.65808 7.54088Z"
        fill="currentColor"
      />
    </svg>
  );
}
const SPt = sPt;

/** 原 sRe @293937 —— dontAsk/default V2 手势(20px,display:block) */
export function sRe({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M10.25 2C11.0283 2 11.6867 2.50842 11.9141 3.21094C12.1623 3.07581 12.4475 3 12.75 3C13.7165 3 14.5 3.7835 14.5 4.75V6.16992C14.7275 6.06176 14.9814 6 15.25 6C16.2165 6 17 6.7835 17 7.75V11.25C17 14.9779 13.9779 18 10.25 18C6.52208 18 3.5 14.9779 3.5 11.25V8C3.5 7.44772 3.94772 7 4.5 7H5C5.36464 7 5.70563 7.09906 6 7.26953V4.75C6 3.7835 6.7835 3 7.75 3C8.05224 3 8.33688 3.07606 8.58496 3.21094C8.81229 2.50827 9.47163 2 10.25 2ZM10.25 3C9.83579 3 9.5 3.33579 9.5 3.75V9.5C9.5 9.77614 9.27614 10 9 10C8.72386 10 8.5 9.77614 8.5 9.5V4.75C8.5 4.33579 8.16421 4 7.75 4C7.33579 4 7 4.33579 7 4.75V11.002C8.32553 11.0277 9.48461 11.8814 9.90918 13.1221L9.98535 13.3789L10 13.4785C10.0102 13.711 9.85565 13.9267 9.62109 13.9854C9.38677 14.0438 9.1493 13.9264 9.04883 13.7168L9.01465 13.6211L8.96289 13.4463C8.66901 12.5877 7.85929 12 6.93848 12H6.5C6.22386 12 6 11.7761 6 11.5V9C6 8.44772 5.55228 8 5 8H4.5V11.25C4.5 14.4256 7.07436 17 10.25 17C13.4256 17 16 14.4256 16 11.25V7.75C16 7.33579 15.6642 7 15.25 7C14.8358 7 14.5 7.33579 14.5 7.75V10.5C14.5 10.7761 14.2761 11 14 11C13.7239 11 13.5 10.7761 13.5 10.5V4.75C13.5 4.33579 13.1642 4 12.75 4C12.3358 4 12 4.33579 12 4.75V9.5C12 9.77614 11.7761 10 11.5 10C11.2239 10 11 9.77614 11 9.5V3.75C11 3.33579 10.6642 3 10.25 3Z"
        fill="currentColor"
      />
    </svg>
  );
}
const SRe = sRe;

/** 原 aRe @293952 —— dontAsk/default V2 小(20px,display:block) */
export function aRe({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M10.2188 5C10.7052 5 11.1167 5.31776 11.2588 5.75684C11.414 5.67238 11.5922 5.625 11.7812 5.625C12.3853 5.625 12.875 6.11469 12.875 6.71875V7.6062C13.0172 7.5386 13.1759 7.5 13.3438 7.5C13.9478 7.5 14.4375 7.98969 14.4375 8.59375V10.7812C14.4375 13.1112 12.5487 15 10.2188 15C7.8888 15 6 13.1112 6 10.7812V8.75C6 8.40482 6.27982 8.125 6.625 8.125H6.9375C7.1654 8.125 7.37852 8.18691 7.5625 8.29346V6.71875C7.5625 6.11469 8.05219 5.625 8.65625 5.625C8.84515 5.625 9.02305 5.67254 9.1781 5.75684C9.32018 5.31767 9.73227 5 10.2188 5ZM10.2188 5.625C9.95987 5.625 9.75 5.83487 9.75 6.09375V9.6875C9.75 9.86009 9.61009 10 9.4375 10C9.26491 10 9.125 9.86009 9.125 9.6875V6.71875C9.125 6.45987 8.91513 6.25 8.65625 6.25C8.39737 6.25 8.1875 6.45987 8.1875 6.71875V10.6262C9.01596 10.6423 9.74038 11.1758 10.0057 11.9513L10.0533 12.1118L10.0625 12.1741C10.0689 12.3194 9.97228 12.4542 9.82568 12.4908C9.67923 12.5274 9.53081 12.454 9.46802 12.323L9.44666 12.2632L9.41431 12.1539C9.23063 11.6173 8.72455 11.25 8.14905 11.25H7.875C7.70241 11.25 7.5625 11.1101 7.5625 10.9375V9.375C7.5625 9.02982 7.28268 8.75 6.9375 8.75H6.625V10.7812C6.625 12.766 8.23398 14.375 10.2188 14.375C12.2035 14.375 13.8125 12.766 13.8125 10.7812V8.59375C13.8125 8.33487 13.6026 8.125 13.3438 8.125C13.0849 8.125 12.875 8.33487 12.875 8.59375V10.3125C12.875 10.4851 12.7351 10.625 12.5625 10.625C12.3899 10.625 12.25 10.4851 12.25 10.3125V6.71875C12.25 6.45987 12.0401 6.25 11.7812 6.25C11.5224 6.25 11.3125 6.45987 11.3125 6.71875V9.6875C11.3125 9.86009 11.1726 10 11 10C10.8274 10 10.6875 9.86009 10.6875 9.6875V6.09375C10.6875 5.83487 10.4776 5.625 10.2188 5.625Z"
        fill="currentColor"
      />
    </svg>
  );
}
const ARe = aRe;

/** 原 aPt @293967 —— ultracode(24px stroke,display:block) */
export function aPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={e}
      style={{ display: "block" }}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.59 14.37a6 6 0 0 1-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 0 0 6.16-12.12A14.98 14.98 0 0 0 9.631 8.41m5.96 5.96a14.926 14.926 0 0 1-5.841 2.58m-.119-8.54a6 6 0 0 0-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 0 0-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 0 1-2.448-2.448 14.9 14.9 0 0 1 .06-.312m-2.24 2.39a4.493 4.493 0 0 0-1.757 4.306 4.493 4.493 0 0 0 4.306-1.758M16.5 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z"
      />
    </svg>
  );
}
const APt = aPt;

/** 原 lPt @294019 —— plan V2(20px,双 path,display:block) */
export function lPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M13.04 7.30371C13.1486 7.05001 13.4425 6.93174 13.6963 7.04004C13.95 7.14863 14.0683 7.44253 13.96 7.69629C13.6651 8.38527 13.089 9 12.2998 9C11.8132 8.99994 11.408 8.76633 11.0996 8.42578C10.7913 8.76607 10.3867 8.99987 9.90039 9C9.41365 9 9.00769 8.76648 8.69922 8.42578C8.39083 8.76606 7.98636 9 7.5 9C7.22386 9 7 8.77614 7 8.5C7 8.22386 7.22386 8 7.5 8C7.71245 8 8.01918 7.8199 8.24023 7.30371C8.31897 7.11975 8.50009 7 8.7002 7C8.90022 7.00008 9.08145 7.11981 9.16016 7.30371C9.38121 7.8198 9.68796 8 9.90039 8C10.1128 7.99978 10.4197 7.81969 10.6406 7.30371L10.6748 7.2373C10.7649 7.09147 10.9248 7.00014 11.0996 7C11.2997 7 11.4808 7.11975 11.5596 7.30371C11.7806 7.8198 12.0874 7.99989 12.2998 8C12.5122 8 12.819 7.81985 13.04 7.30371Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M14 3C15.1046 3 16 3.89543 16 5V13H17.5C17.7761 13 18 13.2239 18 13.5V15C18 16.1046 17.1046 17 16 17H7C5.89543 17 5 16.1046 5 15V4H4C3.44772 4 3 4.44772 3 5C3 5.25644 3.09624 5.48974 3.25488 5.66699C3.43863 5.87277 3.42144 6.18901 3.21582 6.37305C3.01006 6.5572 2.69393 6.53877 2.50977 6.33301C2.1934 5.97951 2 5.51189 2 5C2 3.89543 2.89543 3 4 3H14ZM6 15C6 15.5523 6.44772 16 7 16C7.55228 16 8 15.5523 8 15V13.5C8 13.2239 8.22386 13 8.5 13H15V5C15 4.44772 14.5523 4 14 4H6V15ZM9 15C9 15.3646 8.90094 15.7056 8.73047 16H16C16.5523 16 17 15.5523 17 15V14H9V15Z"
        fill="currentColor"
      />
    </svg>
  );
}
const LPt = lPt;

/** 原 cPt @294042 —— plan V2 小(20px,双 path,display:block) */
export function cPt({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M11.9 8.31482C11.9679 8.15625 12.1516 8.08234 12.3102 8.15002C12.4687 8.21789 12.5427 8.40158 12.475 8.56018C12.2907 8.9908 11.9307 9.375 11.4374 9.375C11.1333 9.37496 10.88 9.22896 10.6873 9.01611C10.4946 9.2288 10.2417 9.37492 9.93774 9.375C9.63353 9.375 9.37981 9.22905 9.18701 9.01611C8.99427 9.22879 8.74148 9.375 8.4375 9.375C8.26491 9.375 8.125 9.23509 8.125 9.0625C8.125 8.88991 8.26491 8.75 8.4375 8.75C8.57028 8.75 8.76199 8.63744 8.90015 8.31482C8.94936 8.19984 9.06256 8.125 9.18762 8.125C9.31264 8.12505 9.4259 8.19988 9.4751 8.31482C9.61326 8.63737 9.80498 8.75 9.93774 8.75C10.0705 8.74986 10.2623 8.63731 10.4004 8.31482L10.4218 8.27332C10.478 8.18217 10.578 8.12509 10.6873 8.125C10.8123 8.125 10.9255 8.19984 10.9747 8.31482C11.1129 8.63738 11.3046 8.74993 11.4374 8.75C11.5702 8.75 11.7619 8.6374 11.9 8.31482Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.5 5.625C13.1904 5.625 13.75 6.18464 13.75 6.875V11.875H14.6875C14.8601 11.875 15 12.0149 15 12.1875V13.125C15 13.8154 14.4404 14.375 13.75 14.375H8.125C7.43464 14.375 6.875 13.8154 6.875 13.125V6.25H6.25C5.90482 6.25 5.625 6.52982 5.625 6.875C5.625 7.03527 5.68515 7.18109 5.7843 7.29187C5.89915 7.42048 5.8884 7.61813 5.75989 7.73315C5.63129 7.84825 5.4337 7.83673 5.3186 7.70813C5.12088 7.48719 5 7.19493 5 6.875C5 6.18464 5.55964 5.625 6.25 5.625H12.5ZM7.5 13.125C7.5 13.4702 7.77982 13.75 8.125 13.75C8.47018 13.75 8.75 13.4702 8.75 13.125V12.1875C8.75 12.0149 8.88991 11.875 9.0625 11.875H13.125V6.875C13.125 6.52982 12.8452 6.25 12.5 6.25H7.5V13.125ZM9.375 13.125C9.375 13.3529 9.31309 13.566 9.20654 13.75H13.75C14.0952 13.75 14.375 13.4702 14.375 13.125V12.5H9.375V13.125Z"
        fill="currentColor"
      />
    </svg>
  );
}
const CPt = cPt;

/** 原 BW @280840 —— auto V2 闪电(20px,display:block) */
export function BW({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
      style={{ display: "block" }}
    >
      <path
        d="M8.95808 2.62966C9.93062 1.31904 12.0004 2.28461 11.6212 3.87186L10.6339 7.99985H15.0128C16.2452 7.99985 16.9519 9.40362 16.2179 10.3934L11.0421 17.3701C10.0696 18.6811 7.99935 17.7154 8.37898 16.1279L9.36629 11.9999H4.98734C3.75494 11.9999 3.04807 10.5961 3.78225 9.60632L8.95808 2.62966ZM10.6485 3.63944C10.7748 3.11051 10.085 2.78874 9.76083 3.22537L4.58499 10.202C4.3405 10.532 4.57663 10.9999 4.98734 10.9999H10.0001C10.1531 10.9999 10.2978 11.0703 10.3927 11.1903C10.4873 11.3104 10.5218 11.4674 10.4864 11.6161L9.35164 16.3603C9.22504 16.8895 9.91515 17.2114 10.2393 16.7744L15.4152 9.79773C15.6594 9.46781 15.4235 8.99987 15.0128 8.99987H10.0001C9.84702 8.99986 9.70232 8.92961 9.6075 8.80944C9.51291 8.68933 9.47822 8.53235 9.51375 8.38365L10.6485 3.63944Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** 原 Axn @254722-254744,g5 = Vt(Axn) @254745 —— heroicons mini check(20px) */
export const g5 = forwardRef<SVGSVGElement, HeroIconProps>(
  function g5({ title, titleId, ...n }, i) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={i}
        aria-labelledby={titleId}
        {...n}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path
          fillRule="evenodd"
          d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
          clipRule="evenodd"
        />
      </svg>
    );
  },
);
const G5 = g5;

/* Rb —— 集成去重(2026-11-17):主定义 recovered/IPt.tsx(原 uwn @255173-255197、
 * Rb @255198,路径逐字一致),顶部 import+re-export。 */

/* —— uPt 的远控手机图标 —— */

/** 原 lRe @294353-294379 —— 远控(手机,20px,双 path) */
export function lRe({ className: e }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={e}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.5 5C7.67157 5 7 5.67157 7 6.5V13.5C7 14.3284 7.67157 15 8.5 15H11.5C12.3284 15 13 14.3284 13 13.5V6.5C13 5.67157 12.3284 5 11.5 5H8.5ZM8.5 6C8.22386 6 8 6.22386 8 6.5V13.5C8 13.7761 8.22386 14 8.5 14H11.5C11.7761 14 12 13.7761 12 13.5V6.5C12 6.22386 11.7761 6 11.5 6H8.5Z"
        fill="currentColor"
      />
      <path
        d="M9.25 12.75C9.25 12.4739 9.47386 12.25 9.75 12.25H10.25C10.5261 12.25 10.75 12.4739 10.75 12.75C10.75 13.0261 10.5261 13.25 10.25 13.25H9.75C9.47386 13.25 9.25 13.0261 9.25 12.75Z"
        fill="currentColor"
      />
    </svg>
  );
}
const LRe = lRe;

/** 原 eu(XMark,gy.tsx)——OMn 关闭钮;小写开头别名供 JSX 使用 */
const Eu = eu;

/* ════════════════════════════════════════════════════════════════════
 * effort 常量与标签(@280732-280765)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 SAt @280732 —— max effort 通知文案 */
export const SAt =
  "May use excessive tokens resulting in long response times or overthinking. Use sparingly for the hardest tasks.";

/** 原 VTn @280734 —— effort 等级 → 标签 */
export const VTn: Record<string, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

/** 原 kA @280741 */
export const kA = "Ultracode";
/** 原 Lae @280741 */
export const Lae = "Run dynamic workflows on every task (this session only)";

/** 原 FW @280743 —— effort 等级标签(未知等级/关 → "Auto") */
export function FW(e: string | undefined): string {
  return e ? (VTn[e] ?? "Auto") : "Auto";
}

/** 原 Tae @280747 —— 恒 false(原版字面行为) */
export function Tae(e: string | undefined, t: unknown): false {
  return !1;
}

/** 原 Rae @280749 —— max effort 实验通知 */
export function Rae(
  e: Record<string, unknown> | null | undefined,
  t: string | undefined,
): string | undefined {
  return e?.tengu_proud_clover === !0 && t === "max" ? SAt : void 0;
}

/** 原 kAt @280752 —— 模型 pill 的 effort 标签(忽略第三参,原版字面) */
export function kAt(
  e: boolean,
  t: string | undefined,
  n: unknown,
): string | undefined {
  if (!e) return;
  return t === void 0 ? void 0 : FW(t);
}

/** 原 EA @280757 —— effort 滑杆类映射(styles.ts 未收录,本文件内联) */
export const EA = {
  toggle: "toggle_P1HaRA",
  fill: "fill_P1HaRA",
  notch: "notch_P1HaRA",
  thumb: "thumb_P1HaRA",
} as const;

/* ════════════════════════════════════════════════════════════════════
 * 模型名助手(@178239-178691 与 189846-189911)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 oPe @178239 —— Tk 的区域子域白名单 */
export const oPe = ["us", "eu", "apac", "jp", "au", "us-gov", "global"];

/** 原 Tk 解析产物(@178255-178268 的形状) */
export interface TkParsed {
  family: string;
  major: number;
  minor?: number;
  legacyVersionFirst: boolean;
  base: string;
  trailer?: string;
  date?: string;
}

/** 原 TWt @178285-178309 —— claude-<family>-<major>[-<minor>] 双序解析 */
export function TWt(
  e: string,
): {
  family: string;
  major: number;
  minor: number | undefined;
  legacyVersionFirst: boolean;
  base: string;
} | null {
  const t = /^claude-([a-z]+)-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?/.exec(e);
  if (t) {
    const [i, o = "", r = "", s] = t;
    return {
      family: o,
      major: Number(r),
      minor: s === void 0 ? void 0 : Number(s),
      legacyVersionFirst: !1,
      base: i,
    };
  }
  const n = /^claude-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?-([a-z]+)/.exec(e);
  if (n) {
    const [i, o = "", r, s = ""] = n;
    return {
      family: s,
      major: Number(o),
      minor: r === void 0 ? void 0 : Number(r),
      legacyVersionFirst: !0,
      base: i,
    };
  }
  return null;
}

/** 原 IWt @178270-178277 —— 尾部形态判定 */
export function IWt(e: string): boolean {
  return /^(?:-fast|-latest)?(?:-v\d{1,3}@\d{8}|[-@]\d{8})?(?:-v\d{1,3}(?::\d{1,3})?)?$/.test(
    e,
  );
}

/** 原 Tk @178240-178268 —— 模型 id 解析(可能带区域子域/[12]m 后缀) */
export function Tk(e: string): TkParsed | null {
  let t = e.trim().toLowerCase();
  if (t === "" || /\s/.test(t)) return null;
  t = t.replace(/\[[12]m\]$/, "");
  const n = t.lastIndexOf("/");
  if (n !== -1) t = t.slice(n + 1);
  const i = /^(?:([a-z-]+)\.)?anthropic\.(claude-.*)$/.exec(t);
  if (i) {
    const [, a, l = ""] = i;
    if (a !== void 0 && !oPe.includes(a)) return null;
    t = l;
  }
  const o = TWt(t);
  if (!o) return null;
  const r = t.slice(o.base.length);
  if (r !== "" && !/^[-@]/.test(r)) return null;
  const s: TkParsed = {
    family: o.family,
    major: o.major,
    legacyVersionFirst: o.legacyVersionFirst,
    base: o.base,
  };
  if (o.minor !== void 0) s.minor = o.minor;
  if (!IWt(r)) s.trailer = r;
  else {
    const a = /(?:-v\d+@|[-@])(\d{8})/.exec(r)?.[1];
    if (a !== void 0) s.date = a;
  }
  return s;
}

/** 原 $D @178310 —— 字符重复(0/负/非有限 → 空串) */
export function $D(e: string, t: number): string {
  return e.repeat(Number.isFinite(t) && t > 0 ? t : 0);
}

/** 原 _ue @178607 —— 家族名单 */
export const _ue = ["opus", "sonnet", "haiku", "fable"];

/** 原 IPe @178611 —— 按 value 精确匹配(原版参数不设防,null 亦可比较) */
export function IPe(e: string | null | undefined, t: ModelEntry[] | undefined): ModelEntry | undefined {
  return t?.find((n) => n.value === e);
}

/** 原 LPe @178614 —— 按家族子串匹配(null 会如原版一样在 includes 处抛) */
export function LPe(e: string | null | undefined, t: ModelEntry[] | undefined): ModelEntry | undefined {
  const n = _ue.find((i) => e!.includes(i));
  return n ? t?.find((i) => i.value === n) : void 0;
}

/** 原 HWt @178618 —— 旧式 claude-<x>-v<n> 形态 */
export const HWt = /^(?:claude-)?([a-z]+)-v(\d+)((?:-[a-z]+)*)/;

/** 原 fPe @178624 —— 首字母大写 */
export function fPe(e: string): string {
  return e.charAt(0).toUpperCase() + e.slice(1);
}

/** 原 Ak @178627-178651 —— 解析为 {family, version, fast} */
export interface AkParsed {
  family: string;
  version: string;
  fast: boolean;
}
export function Ak(e: string): AkParsed | undefined {
  const t = e.trim().toLowerCase();
  if (/\s/.test(t)) return;
  let n = t;
  const i = Tk(n);
  if (!i) {
    const r = t.indexOf("claude-");
    if (r <= 0 || /[a-z0-9]/.test(t[r - 1] ?? "")) return;
    n = t.slice(r);
    // 原版:((n = t.slice(r)), (i = Tk(n)));
    const i2 = Tk(n);
    if (!i2) return undefined;
    return finishAk(n, i2);
  }
  return finishAk(n, i);
}
/** Ak 的共用后半(原 178640-178651,拆出仅为避免重复代码块) */
function finishAk(n: string, i: TkParsed): AkParsed | undefined {
  const o = i.trailer !== void 0 && /^[-@]\d{8}-fast$/.test(i.trailer);
  if (
    !i ||
    (i.trailer !== void 0 && !o) ||
    i.legacyVersionFirst ||
    !_ue.includes(i.family)
  )
    return;
  return {
    family: i.family,
    version: i.minor !== void 0 ? `${i.major}.${i.minor}` : `${i.major}`,
    fast:
      o ||
      /-fast(?![a-z0-9])/.test(n.slice(n.lastIndexOf(i.base) + i.base.length)),
  };
}

/** 原 KD @178653 */
export const KD = "The previous model";

/** 原 WWt @178619-178623 —— 旧式家族名缩写 */
export function WWt(e: string): string {
  const t = e.charAt(0).toUpperCase() + e.slice(1);
  const n = e.length <= 3 ? 1 : 3;
  return t.length <= n ? t : t.slice(0, n) + $D("*", e.length - n);
}

/** 原 UWt @178654-178672 —— 模型 id → 展示名(解析失败 → KD) */
export function UWt(e: string): string {
  const t = /\[1m\]/i.test(e) ? "1M" : void 0;
  const n = Ak(e);
  if (n)
    return [`${fPe(n.family)} ${n.version}`, n.fast ? "Fast" : void 0, t]
      .filter(Boolean)
      .join(" ");
  const i = e.match(HWt);
  if (i) {
    const [, o = "", r = "", s = ""] = i;
    const a = s
      .split("-")
      .filter((l) => l && l !== "prod")
      .map(fPe)
      .join(" ");
    return [`${WWt(o)} ${r}`, a || void 0, t].filter(Boolean).join(" ");
  }
  return KD;
}

/** 原 VWt @178673 —— 展示名后半的可接受词 */
export const VWt = /^(?:[\d.]+|1m|fast)$/i;

/** 原 xue @178674-178677 —— 展示名与 value 等价判定 */
export function xue(e: string, t: string): boolean {
  const n = e.split(/\s+/);
  return n[0]?.toLowerCase() === t && n.slice(1).every((i) => VWt.test(i));
}

/** 原 AC @178678-178687 —— 列表优先 → 解析名 → 家族兜底 */
export function AC(e: string | null | undefined, t: ModelEntry[] | undefined): string | undefined {
  const n = IPe(e, t)?.displayName;
  if (n !== void 0) return n;
  const i = UWt(e!);
  const o = LPe(e, t);
  // 原版 o?.displayName.trim():displayName 缺省时原样抛 TypeError
  const r = o?.displayName!.trim();
  if (o === void 0 || !r) return i;
  if (i === KD) return r;
  return xue(r, o.value) ? i : r;
}

/** 原 H9 @178688-178690 —— 字符串含家族名(null/undefined → undefined) */
export function H9(e: string | null | undefined): string | undefined {
  return e ? _ue.find((t) => e!.includes(t)) : void 0;
}

/** 原 VV @178691-178699 —— 计入 lastServedModel 的展示名 */
export function VV(
  e: string | undefined,
  t: string | null | undefined,
  n: ModelEntry[],
): string | undefined {
  const i = n.find((a) => a.value === e);
  const o = H9(t);
  const r = H9(e);
  if (t && o && !(i && e !== "default" && r === void 0) && o !== r)
    return AC(t, n);
  return i?.displayName ?? (t ? AC(t, n) : void 0);
}

/** 原 rj @189846 —— [1m] 后缀 */
export const rj = /\[1m\]$/i;
/** 原 WVe @189847 —— (1M context) 后缀 */
export const WVe = /\s*\(1M context\)$/i;

/** 原 Aqt @189848 —— 首字母大写 */
export function Aqt(e: string): string {
  return e.charAt(0).toUpperCase() + e.slice(1);
}

/** 原 UC @189851-189857 —— 解析名兜底展示(e 为 falsy → 直接回退 t) */
export function UC(
  e: string | null | undefined,
  t: string,
  n: { oneMillion?: boolean } = {},
): string {
  if (!e) return t;
  const i = n.oneMillion || rj.test(e);
  const o = Ak(e.replace(rj, ""));
  if (!o) return t;
  return `${Aqt(o.family)} ${o.version}${o.fast ? " Fast" : ""}${i ? " (1M)" : ""}`;
}

/** 原 UVe @189858 —— 展示名 ↔ value 等价(剥离 (1M context) 后缀)。
 *  原版对 displayName 缺省条目会在此抛 TypeError;非空断言即该前提。 */
export function UVe(e: string, t: string): boolean {
  return xue(e.replace(WVe, ""), t);
}

/** 原 Dqt @189861 —— alias(es) 词 */
export const Dqt = /\balias(?:es)?\b/i;

/** 原 tfe @189862-189864 —— 非别名在前、别名在后稳定分区 */
export function tfe(e: ModelEntry[]): ModelEntry[] {
  const t = (n: ModelEntry) => Dqt.test(`${n.displayName} ${n.description}`);
  return [...e.filter((n) => !t(n)), ...e.filter(t)];
}

/** 原 jVe @189909-189911 —— 条目的家族名 */
export function jVe(e: ModelEntry): string | undefined {
  return H9(e.resolvedModel) ?? H9(e.value);
}

/** 原 aj @189866-189880 —— 条目展示名(自解析/服务模型兜底) */
export function aj(e: ModelEntry, t: string | null | undefined): string {
  const n = jVe(e);
  if (e.value !== "default" && (n === void 0 || !UVe(e.displayName!, n)))
    return e.displayName!;
  if (
    t !== void 0 &&
    n !== void 0 &&
    H9(t) === n &&
    sj(t) !== sj(e.resolvedModel ?? "")
  )
    return UC(t, e.displayName!);
  return UC(e.resolvedModel, e.displayName!, {
    oneMillion: WVe.test(e.displayName!),
  });
}

/** 原 VVe @189881-189884 —— 展示名非 value 等价(自定义名判定) */
export function VVe(e: ModelEntry): boolean {
  const t = jVe(e);
  return t !== void 0 && !UVe(e.displayName!, t);
}

/** 原 sj @189885 —— 剥离 [1m] */
export function sj(e: string | null | undefined): string {
  // 原版对 null 会在此抛 TypeError(1:1 保留);断言仅为类型表达
  return e!.replace(rj, "");
}

/** 原 $Ve @189888-189901 —— 当前选中 value 归一(含 resolvedModel 别名) */
export function $Ve(e: ModelEntry[], t: string | undefined): string {
  if (!t || t === "default") return "default";
  const n = t.replace(rj, "");
  const i = (o: string) =>
    tfe(e.filter((r) => r.value !== "default" && r.resolvedModel === o))[0];
  return (
    (
      e.find((o) => o.value === t) ??
      e.find((o) => o.value === n) ??
      i(t) ??
      i(n)
    )?.value ?? t
  );
}

/** 原 Xg @189902-189908 —— value/resolvedModel 查条目 */
export function Xg(e: ModelEntry[], t: string | undefined): ModelEntry | undefined {
  const n = !t || t === "default" ? "default" : t;
  return (
    e.find((i) => i.value === n) ??
    e.find((i) => i.value !== "default" && i.resolvedModel === n)
  );
}

/** 原 ev @177871-177873 —— models + unavailable_models 合并 */
export function ev(e: FptClaudeConfig | null | undefined): ModelEntry[] {
  return [...(e?.models ?? []), ...(e?.unavailable_models ?? [])];
}

/* ════════════════════════════════════════════════════════════════════
 * 用量饼图 + footer tooltip(../SmallComponents 的 UsageIndicator/
 * UsageButton/PieIcon/FooterTooltip 的逐字副本;集成时去重)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 TMn/RMn @294412-294425 —— 饼图内外弧 path(按档位)。
 *  注意:../SmallComponents 的 PIE_ARC_PATHS[50] 漏了原版的
 *  "13.5355 13.5355C13.0712 13.9998 12.52 14.3681" 段;本副本以原版
 *  pretty.js 为准,集成去重时应以原版修正彼处。 */
const TMn = {
  50: "M10 5C10.6566 5 11.3068 5.12933 11.9134 5.3806C12.52 5.63188 13.0712 6.00017 13.5355 6.46447C13.9998 6.92876 14.3681 7.47995 14.6194 8.08658C14.8707 8.69321 15 9.34339 15 10C15 10.6566 14.8707 11.3068 14.6194 11.9134C14.3681 12.52 13.9998 13.0712 13.5355 13.5355C13.0712 13.9998 12.52 14.3681 11.9134 14.6194C11.3068 14.8707 10.6566 15 10 15",
  75: "M10 5C10.9239 5 11.8298 5.256 12.617 5.73959C13.4043 6.22317 14.0422 6.91544 14.4599 7.73955C14.8776 8.56367 15.0587 9.4874 14.9833 10.4082C14.9079 11.3291 14.5788 12.211 14.0325 12.9562C13.4863 13.7013 12.7442 14.2805 11.8888 14.6295C11.0333 14.9785 10.0979 15.0837 9.18625 14.9333C8.27465 14.783 7.42253 14.383 6.72447 13.7777C6.02641 13.1724 5.50971 12.3856 5.23171 11.5045",
  99: "M10 5C11.1568 5 12.2778 5.4011 13.172 6.13495C14.0662 6.8688 14.6783 7.89 14.9039 9.02455C15.1296 10.1591 14.9549 11.3368 14.4096 12.357C13.8643 13.3772 12.9821 14.1767 11.9134 14.6194C10.8447 15.0621 9.65554 15.1205 8.54858 14.7847C7.44161 14.4489 6.48532 13.7397 5.84265 12.7779C5.19998 11.816 4.91069 10.6611 5.02408 9.50991C5.13746 8.35871 5.6465 7.28243 6.46447 6.46447",
} as const;
const RMn: Partial<Record<50 | 75 | 99, string | null>> = {
  50: "M7.25907 5.81822C6.54939 6.28337 5.96977 6.92149 5.57477 7.67248C5.17978 8.42347 4.9824 9.26263 5.00123 10.111C5.02006 10.9593 5.25448 11.7889 5.6824 12.5216C6.11033 13.2543 6.7177 13.8661 7.44732 14.2993",
  75: "M7.25907 5.81822C6.22763 6.49427 5.48242 7.52767 5.16666 8.71982",
  99: null,
};

/** 原 AMn @294422-294425 —— 用量 → 档位 */
function AMn(e: number): 50 | 75 | 99 {
  if (e < 62.5) return 50;
  if (e < 87) return 75;
  return 99;
}

/** 原 hPt @294427-294455 —— 上下文用量饼图(别名 HPt 供 JSX) */
export function hPt({ percentage: e, className: t }: { percentage: number; className?: string }) {
  const n = AMn(e);
  const i = RMn[n];
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={t}
      style={{ display: "block" }}
    >
      {i && (
        <path
          d={i}
          stroke="currentColor"
          strokeOpacity="0.15"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
      <path
        d={TMn[n]}
        stroke="var(--app-claude-clay-button-orange)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

const HPt = hPt;

/** 原 cRe @294456 —— 用量按钮类映射 */
const cRe = { usage: "usage_P2QnnQ", pie: "pie_P2QnnQ" } as const;

/** 原 pPt @294457-294467 —— 用量入口闸门(剩余 <50% 才显示;0 窗口隐藏) */
export function pPt({
  usedTokens: e,
  contextWindow: t,
  onCompact: n,
  buttonClassName: i,
}: {
  usedTokens: number;
  contextWindow: number;
  onCompact: () => void;
  buttonClassName?: string;
}) {
  const o = t > 0 ? Math.min((e / t) * 100, 100) : 0;
  const r = 100 - o;
  if (t === 0) return null;
  if (r >= 50) return null;
  return <NMn percentageUsed={o} onCompact={n} buttonClassName={i} />;
}
const PPt = pPt;

/** 原 NMn @294469-294488 —— 用量按钮 + 悬停 tooltip */
function NMn({
  percentageUsed: e,
  onCompact: t,
  buttonClassName: n,
}: {
  percentageUsed: number;
  onCompact: () => void;
  buttonClassName?: string;
}) {
  const [i, o] = useState(!1);
  const r = 100 - e;
  return (
    <div className={Wb.host}>
      <button
        type="button"
        className={`${cRe.usage} ${n ?? ""}`}
        aria-label={`${Math.round(e)}% context used — click to compact`}
        onClick={t}
        onMouseEnter={() => o(!0)}
        onMouseLeave={() => o(!1)}
      >
        <HPt percentage={e} className={cRe.pie} />
      </button>
      {i && (
        <TA
          text={`${Math.round(r)}% of context remaining until auto-compact.`}
          hint="Click to compact now."
        />
      )}
    </div>
  );
}

/** 原 hTe @286716 —— tooltip 间距 */
const hTe = 8;

/** 原 kAn @286717-286724 —— 向上找第一个非 visible 滚动容器的上下边界 */
function kAn(e: HTMLElement) {
  for (let t = e.parentElement; t; t = t.parentElement)
    if (getComputedStyle(t).overflowY !== "visible") {
      const i = t.getBoundingClientRect();
      return { top: i.top, bottom: i.bottom };
    }
  return { top: 0, bottom: window.innerHeight };
}

/** 原 TA @286725-286747 —— footer tooltip(超出上边界时翻到下方) */
export function TA({ text: e, hint: t }: { text: string; hint?: string }) {
  const n = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const i = n.current;
    const o = i?.offsetParent as HTMLElement | null;
    if (!i || !o) return;
    const r = o.getBoundingClientRect();
    if (i.getBoundingClientRect().left < 0) {
      i.style.right = "auto";
      i.style.left = `${-r.left}px`;
    }
    const s = i.offsetHeight;
    const a = kAn(o);
    if (r.top - hTe - s < a.top && r.bottom + hTe + s <= a.bottom) {
      i.style.bottom = "auto";
      i.style.top = "100%";
      i.style.marginBottom = "0";
      i.style.marginTop = `${hTe}px`;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={Wb.popup} ref={n} data-footer-overlay="">
      <div className={Wb.content}>
        <div className={Wb.text}>{e}</div>
        {t !== void 0 && <div className={Wb.hint}>{t}</div>}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * fit/测量(@292800-292845、294492-294515)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 zMt @292800 */
export const zMt = "data-footer-overlay";

export interface FitMeasure {
  containerWidth: number;
  itemWidths: number[];
  gap: number;
  clipped?: boolean;
}

/** 原 VNn @292801-292805 —— 当前 stage 是否仍装得下 */
export function VNn(t: FitMeasure): boolean {
  if (t.clipped) return !1;
  const o = Math.max(0, t.itemWidths.length - 1) * t.gap;
  return (
    t.itemWidths.reduce((s, a) => s + a, 0) + o <= t.containerWidth + 1
  );
}

/** 原 $Te @292806 —— Element 判定(nodeType===1) */
export function $Te(e: Node): e is Element {
  return e.nodeType === 1;
}

/** 原 HMt @292809-292828 —— 变更是否需要重算 stage(弹层自身/固定宽除外) */
export function HMt(
  e: MutationRecord[],
  t: { pillClass: string; popupId: string },
): boolean {
  const n = (r: Node) =>
    $Te(r) &&
    (r.classList.contains(t.pillClass) ||
      r.id === t.popupId ||
      r.hasAttribute("data-footer-overlay"));
  const i = (r: Node) =>
    ($Te(r) ? r : r.parentElement)?.closest(
      `#${t.popupId}, [data-footer-overlay]`,
    ) != null;
  const o = (r: Node) =>
    ($Te(r) ? r : r.parentElement)?.closest("[data-footer-fixed-width]") !=
    null;
  return e.some((r) => {
    if (i(r.target)) return !1;
    const s = [...r.addedNodes, ...r.removedNodes];
    if (s.length === 0) return !o(r.target);
    return !s.every(n);
  });
}

/** 原 WMt @292829-292839 —— stage 推进(0→1→2;装得下则保持) */
export type FitStage = 0 | 1 | 2;
export function WMt(e: FitStage, t: FitMeasure): FitStage {
  if (VNn(t)) return e;
  switch (e) {
    case 0:
      return 1;
    case 1:
      return 2;
    case 2:
      return 2;
  }
}

/** 原 UMt @292840 —— 固定预留 token 数 */
export const UMt = 13000;
/** 原 $Nn @292841 —— maxOutputTokens 计入上限 */
export const $Nn = 20000;

/** 原 VMt @292842-292845 —— 有效上下文窗口 */
export function VMt(e: number, t: number): number {
  return e - Math.min(t, $Nn) - UMt;
}

/** 原 MMn @294492-294515 —— 横向溢出量(弹层/固定宽除外) */
export function MMn(e: HTMLElement, t: { getComputedStyle(el: Element): CSSStyleDeclaration }): number {
  let n = 0;
  const i = [e, ...Array.from(e.querySelectorAll("*"))];
  for (const o of i) {
    if (!(o instanceof HTMLElement)) continue;
    const r = t.getComputedStyle(o);
    if (r.position === "absolute" || r.position === "fixed") continue;
    let s = !1;
    for (let d = o.parentElement; d && d !== e; d = d.parentElement) {
      const u = t.getComputedStyle(d).position;
      if (u === "absolute" || u === "fixed") {
        s = !0;
        break;
      }
    }
    if (s) continue;
    if (o.querySelector(`:scope > [${zMt}]`)) continue;
    const a = o.scrollWidth - o.clientWidth;
    if (a <= 1) continue;
    const l = parseFloat(r.maxWidth);
    if (!(Number.isFinite(l) && o.clientWidth >= l - 1)) n = Math.max(n, a);
  }
  return n;
}

/* ════════════════════════════════════════════════════════════════════
 * agent map pill(@189060-189118、293056-293099、278653-278661)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 f8 @189060-189064 —— 有 agentId 的请求 id 集 */
export function f8(e: Iterable<FptPermissionRequest>): Set<string> {
  const t = new Set<string>();
  for (const n of e) if (n.agentId !== void 0) t.add(n.agentId);
  return t;
}

/** 原 RN @189088 —— working 判定 */
export function RN(e: FptAgentState): boolean {
  return e.status === "working";
}

/** 原 Z$ @189101-189105 —— running 数 */
export function Z$(e: Map<string, FptAgentState>): number {
  let t = 0;
  for (const n of e.values()) if (RN(n)) t++;
  return t;
}

/** 原 mVe @189106-189118 —— dot 状态(waiting/running/failed/idle) */
export function mVe(
  e: Map<string, FptAgentState>,
  t: Set<string>,
): "waiting" | "running" | "failed" | "idle" {
  let n = !1;
  let i = !1;
  for (const o of e.values()) {
    if (!RN(o)) {
      i ||= o.status === "failed";
      continue;
    }
    if (t.has(o.taskId!)) return "waiting";
    n = !0;
  }
  return n ? "running" : i ? "failed" : "idle";
}

/** 原 jTe @293056 —— agent pill 文案 */
export function jTe(e: number): string {
  return `${e} ${rc(e, "agent")}`;
}

/** 原 ZNn @293082-293094 —— dot → title */
export function ZNn(e: "waiting" | "running" | "failed" | "idle"): string {
  switch (e) {
    case "waiting":
      return "An agent is waiting for your permission · Click to open the agent map";
    case "running":
      return "Agents are working · Click to open the agent map";
    case "failed":
      return "An agent failed · Click to open the agent map";
    case "idle":
      return "Click to open the agent map";
  }
}

/** 原 GLn @278646-278652 —— 状态点类映射(K5) */
export const GLn: Record<string, string> = {
  running: K5.statusDotRunning ?? "",
  waiting: K5.statusDotWaiting ?? "",
  idle: K5.statusDotIdle ?? "",
  unread: K5.statusDotUnread ?? "",
  failed: K5.statusDotFailed ?? "",
};

/** 原 ff @278653-278660 —— 状态点(别名 Ff 供 JSX) */
export function ff({
  state: e,
  ring: t = !1,
  title: n,
  className: i,
}: {
  state: string;
  ring?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <span
      className={`${K5.statusDot} ${GLn[e]}${t ? ` ${K5.statusDotElsewhere}` : ""}${i ? ` ${i}` : ""}`}
      data-status-dot={e}
      title={n}
    />
  );
}
const Ff = ff;

/** 原 GMt @293059-293064 —— agent map pill(带 useSignals) */
export function GMt({ session: e, onOpen: t }: { session: FptSession; onOpen: () => void }) {
  Dt();
  const n = e.agentMapAgents.value;
  const i = f8(e.permissionRequests.value);
  return <GNn count={Z$(n)} dot={mVe(n, i)} onOpen={t} />;
}

/** 原 GNn @293065-293081 —— agent pill 按钮 */
export function GNn({
  count: e,
  dot: t,
  onOpen: n,
}: {
  count: number;
  dot: "waiting" | "running" | "failed" | "idle";
  onOpen: () => void;
}) {
  const i = jTe(e);
  const o = ZNn(t);
  return (
    <button
      type="button"
      className={`${ea.modelPill} ${oU.agentsPill}`}
      onClick={n}
      title={o}
      data-agents-dot={t}
      aria-label={`${i} · ${o}`}
    >
      <span className={oU.icon}>
        <Lle />
      </span>
      <Ff state={t} className={oU.dot} />
      <span className={oU.label}>{i}</span>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * prompt cache 指示(@186370-186486、277767-277796、293095-293140)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 LWe/TWe @186370 —— TTL 毫秒 */
export const LWe = 300000;
export const TWe = 3600000;
/** 原 A$t @186372 */
export const A$t: Record<string, number> = { "5m": LWe, "1h": TWe };

/** 原 F$ @186431-186456 —— 记录 + 当前时刻 → 窗口。
 *  原版对 null 记录会在 e.anchorAt 处抛 TypeError(第二道守卫只挡
 *  undefined,不挡 null,1:1 保留);TS 侧以局部断言表达该前提。 */
export function F$(e: FptPromptCacheRecord | null | undefined, t: number): FptPromptCacheWindow {
  if (e?.compactedAt !== void 0)
    return {
      kind: "cold",
      reason: "compacted",
      idleMs: Math.max(0, t - e!.compactedAt),
      recacheTokens: void 0,
    };
  const rec = e!;
  if (rec === void 0 || rec.anchorAt === void 0 || rec.ttl === void 0)
    return { kind: "unknown" };
  const n = A$t[rec.ttl];
  const i = Math.min(n, rec.anchorAt + n - t);
  if (i > 0)
    return {
      kind: "warm",
      ttl: rec.ttl,
      msLeft: i,
      minutesLeft: Math.ceil(i / 60000),
    };
  return {
    kind: "cold",
    reason: "expired",
    idleMs: t - rec.anchorAt,
    recacheTokens: rec.recacheTokens,
  };
}

/** 原 AWe @186457-186468 —— 时长 → "Xm"/"Xh Ym"/"Xd Yh" */
export function AWe(e: number): string {
  const t = Math.max(0, Math.floor(e / 60000));
  if (t < 60) return `${t}m`;
  const n = Math.floor(t / 60);
  if (n < 24) return `${n}h ${t % 60}m`;
  return `${Math.floor(n / 24)}d ${n % 24}h`;
}

/** 原 DWe @186469-186471 —— warm 窗口的固定宽副标签 */
export function DWe(e: FptPromptCacheWindow): string | undefined {
  return e.kind === "warm" ? `${e.minutesLeft}m` : void 0;
}

/** 原 NWe @186472-186486 —— aria/title 文案 */
export function NWe(e: FptPromptCacheWindow): string {
  switch (e.kind) {
    case "unknown":
      return "";
    case "warm":
      return `Prompt cache warm, about ${e.minutesLeft} min left.`;
    case "cold":
      return e.reason === "compacted"
        ? "Prompt cache does not cover the compacted conversation."
        : `Prompt cache likely expired (idle ${AWe(e.idleMs)}).`;
  }
}

/** 原 AW @277767-277791 —— 自定义步长轮询 hook */
export function AW(e: () => void, t: (n: number) => number | null): void {
  const n = useRef(e);
  const i = useRef(t);
  const o = useRef(0);
  const r = useRef<ReturnType<typeof setTimeout> | undefined>(void 0);
  useEffect(() => {
    n.current = e;
  }, [e]);
  useEffect(() => {
    i.current = t;
  }, [t]);
  useEffect(() => {
    o.current = 0;
    function s() {
      n.current();
      const l = i.current(o.current);
      if (l !== null) r.current = setTimeout(s, l);
    }
    const a = i.current(0);
    o.current = 1;
    if (a !== null) r.current = setTimeout(s, a);
    return () => {
      if (r.current !== void 0) clearTimeout(r.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** 原 zb @277792-277796 —— 每秒自增计数(强制重渲染) */
export function zb(): void {
  const [, e] = useState(0);
  AW(
    () => e((t) => t + 1),
    () => 1000,
  );
}

/** 原 ZMt @293100-293105 —— prompt cache 指示(带 useSignals/秒级重渲染) */
export function ZMt({ session: e }: { session: FptSession }) {
  Dt();
  zb();
  return <XNn window={F$(e.promptCacheRecord.value, Date.now())} />;
}

/** 原 XNn @293107-293110 —— unknown → null */
export function XNn({ window: e }: { window: FptPromptCacheWindow }) {
  if (e.kind === "unknown") return null;
  return <QNn window={e} />;
}

/** 原 QNn @293111-293140 —— 指示胶囊 */
export function QNn({ window: e }: { window: FptPromptCacheWindow }) {
  const [t, n] = useState(!1);
  const i = DWe(e);
  const o = NWe(e);
  const r = [
    ea.footerButton,
    ea.footerButtonPrimary,
    cle.indicator,
    e.kind === "cold" ? cle.cold : "",
  ];
  return (
    <div className={`${Wb.host} ${cle.host}`}>
      <span
        className={r.filter(Boolean).join(" ")}
        role="status"
        aria-live="off"
        aria-label={o}
        data-cache-window={e.kind}
        onMouseEnter={() => n(!0)}
        onMouseLeave={() => n(!1)}
      >
        <Hse />
        {i !== void 0 && (
          <span key={i.length} data-footer-fixed-width="">
            {i}
          </span>
        )}
      </span>
      {t && <TA text={o} />}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 左侧 "+" 菜单(@292912-292989)
 * ════════════════════════════════════════════════════════════════════ */

interface KmtMenuItem {
  id: string;
  label: string;
  title: string;
  icon: ReactNode;
  onSelect: () => void;
}

/** 原 KMt @292912-292989 —— 附件/上下文 "+" 菜单 */
export function KMt({
  onInsertAtMention: e,
  onAttachFile: t,
  browserIntegrationSupported: n,
  onTerminalCollaborator: i,
}: {
  onInsertAtMention?: (query: string) => void;
  onAttachFile?: () => void;
  browserIntegrationSupported?: boolean;
  onTerminalCollaborator?: unknown;
}) {
  const [o, r] = useState(!1);
  const s = useRef<HTMLDivElement>(null);
  const a = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!o) return;
    function d(h: MouseEvent) {
      if (
        s.current &&
        !s.current.contains(h.target as Node) &&
        a.current &&
        !a.current.contains(h.target as Node)
      ) {
        mm(h);
        r(!1);
      }
    }
    function u(h: KeyboardEvent) {
      if (h.key === "Escape") r(!1);
    }
    document.addEventListener("mousedown", d);
    document.addEventListener("keydown", u);
    return () => {
      document.removeEventListener("mousedown", d);
      document.removeEventListener("keydown", u);
    };
  }, [o]);
  const l: KmtMenuItem[] = [];
  if (t)
    l.push({
      id: "upload",
      label: "Upload from computer",
      title: "Attach files from your computer",
      icon: <QMti />,
      onSelect: () => {
        t();
        r(!1);
      },
    });
  if (e) {
    l.push({
      id: "files",
      label: "Add context",
      title: "Add files or folders to the conversation",
      icon: <JMtIcon />,
      onSelect: () => {
        e("@");
        r(!1);
      },
    });
    if (n)
      l.push({
        id: "browser",
        label: "Browse the web",
        title: "Add browser tabs to the conversation",
        icon: <Ale />,
        onSelect: () => {
          e("@browser:");
          r(!1);
        },
      });
  }
  if (l.length === 0) return null;
  const c = `${Q5.addButton} ${Q5.addButtonSquare}`;
  return (
    <div className={Q5.addButtonContainer}>
      <button
        ref={a}
        type="button"
        className={c}
        title="Add"
        onClick={() => r(!o)}
      >
        <$Mt />
      </button>
      {o && (
        <div ref={s} className={Q5.menuPopup}>
          {l.map((d) => (
            <button
              key={d.id}
              type="button"
              className={Q5.menuItem}
              title={d.title}
              onClick={d.onSelect}
            >
              <span className={Q5.menuItemIcon}>{d.icon}</span>
              <span className={Q5.menuItemLabel}>{d.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 模型选择弹层(@293173-293488)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 GTe/dle/QMt @293173-293175 —— id 常量 */
export const GTe = "model-selector-popup";
export const dle = "model-selector-list";
export const QMt = "model-selector-label";
/** 原 qTe/JMt/KTe @293176-293178 —— effort 命令 id */
export const qTe = "effort-level";
export const JMt = "effort-auto";
export const KTe = "ultracode";
/** 原 rU/sU/aU @293179-293181 —— 键盘选项哨兵 id */
export const rU = "\x00effort";
export const sU = "\x00effort-auto";
export const aU = "\x00ultracode";

/** 原 ePt @293182-293184 —— 选项 id */
export function ePt(e: number): string {
  return `${dle}-option-${e}`;
}

/** 原 JNn @293185-293199 —— 划线促销价描述 */
export function JNn(e: ModelEntry): ReactNode {
  const { description: t, promoListPrice: n } = e;
  if (!n) return t;
  const i = /\$[\d.]+\/\$[\d.]+ per Mtok/.exec(t ?? "");
  if (i === null || i.index === void 0) return t;
  return (
    <>
      {t!.slice(0, i.index)}
      <s style={{ opacity: 0.7 }}>{n}</s>
      {" "}
      {i[0]}
      {t!.slice(i.index + i[0].length)}
    </>
  );
}

interface eMnProps {
  model: ModelEntry;
  id: string;
  isUnavailable: boolean;
  isActive: boolean;
  isCurrent: boolean;
  activeItemRef: RefObject<HTMLDivElement>;
  onHover: () => void;
  onPick: () => void;
  check: ReactNode;
}

/** 原 eMn @293200-293232 —— 模型行(别名 EMn 供 JSX) */
export function eMn({
  model: e,
  id: t,
  isUnavailable: n,
  isActive: i,
  isCurrent: o,
  activeItemRef: r,
  onHover: s,
  onPick: a,
  check: l,
}: eMnProps) {
  return (
    <div
      id={t}
      ref={i ? r : null}
      className={`${Hu.modelItem} ${n ? Hu.unavailableModelItem : ""} ${i ? Hu.activeModelItem : ""}`}
      role="option"
      aria-selected={o}
      aria-disabled={n ? "true" : void 0}
      onMouseMove={s}
      onClick={n ? void 0 : a}
    >
      <div className={Hu.modelContent}>
        <span className={Hu.modelLabel}>{e.displayName}</span>
        {e.description && (
          <span className={Hu.modelDescription}>{JNn(e)}</span>
        )}
      </div>
      <div className={Hu.checkIcon}>{o && l}</div>
    </div>
  );
}
const EMn = eMn;

export interface FptModelSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  availableModels?: ModelEntry[];
  unavailableModels?: ModelEntry[];
  currentModel: string;
  onModelSelected: (model: ModelEntry) => void;
  anchor: RefObject<HTMLButtonElement>;
  commandRegistry?: FptModelSelectorRegistry;
  onActiveOptionChange?: (activeDescendant: string | undefined) => void;
  check?: ReactNode;
  /** 有意添加(非原版):供应商模型分组(存在才渲染分组段);onPick 激活路由。 */
  providers?: FptModelProvidersPicker;
}

/** 原 tPt @293233-293488 —— 模型选择弹层(别名 TPt 供 JSX) */
export function tPt({
  isOpen: e,
  onClose: t,
  availableModels: n,
  unavailableModels: i,
  currentModel: o,
  onModelSelected: r,
  anchor: s,
  commandRegistry: a,
  onActiveOptionChange: l,
  check: c = <Rb />,
  providers: pv,
}: FptModelSelectorProps) {
  const [d, u] = useState<string | null>(null);
  const h = useMemo(() => [...tfe(n ?? []), ...(i ?? [])], [n, i]);
  const p = useCallback((te: () => void) => a?.subscribe(te) ?? (() => {}), [a]);
  const f = useCallback(() => a?.version ?? 0, [a]);
  useSyncExternalStore(p, f, f); // getServerSnapshot（SSR 门；快照为纯 version 数字）
  const g = a?.getCommand(qTe);
  const y = g !== void 0;
  // 原 b 声明后从未赋值 → _ 恒 false,effort-auto 行恒不渲染(1:1 保留)
  let b: FptModelCommand | undefined;
  const _ = b !== void 0;
  const x = a?.getCommand(KTe);
  const w = y && x !== void 0;
  // 有意添加(非原版):供应商模型分组(读 pv.view 信号,在本组件 useSignals 订阅域内);管理行固定尾位。
  // 有效激活 = 会话覆盖 ?? 全局激活(incipit per-window 语义)。
  const activeRouting = pv ? (pv.sessionOverride?.value ?? pv.active.value) : null;
  const PROVIDER_MANAGE_VALUE = "provider-manage";
  const providerGroups = useMemo(() => {
    const view = pv?.view.value;
    if (!view) return [];
    const groups: Array<{ providerId: string; name: string; rows: Array<{ value: string; modelId: string }> }> = [];
    // 照 ZCodium:显示全部启用的自定义供应商(不要求 executable);无可选模型的供应商给禁用占位行。
    for (const row of view.providers ?? []) {
      if (row.effectiveConfig?.group !== "standard-personal") continue;
      if (!row.enabled) continue;
      const models = (row.models ?? []).filter((model) => model.enabled && model.selectable);
      groups.push({
        providerId: row.providerId,
        name: row.providerName?.trim() || row.providerId,
        rows: models.map((model) => ({ value: `provider:${row.providerId}:${model.modelId}`, modelId: model.modelId })),
      });
    }
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pv?.view.value]);
  // 分组手风琴(ZCodium 子菜单语义):组行常驻,模型行仅展开组可见;激活路由所在组默认展开。
  // 注意:本组件常驻挂载(popup 关闭仅 return null),且供应商视图是打开弹层后才异步单飞刷新的
  // → useState 挂载快照拿到的是"尚未加载"的 null,激活组展开从未生效(2026-11-22 真机截图实锤:
  //   api 组有 ✓ 却折叠)。改为派生状态:手动意图(expanded/collapsed 两集合)优先,激活组就绪后补种。
  const [manualGroups, setManualGroups] = useState<{ expanded: ReadonlySet<string>; collapsed: ReadonlySet<string> }>(() => ({ expanded: new Set(), collapsed: new Set() }));
  const activeProviderId = activeRouting?.providerId;
  const expandedGroups = useMemo(() => {
    const next = new Set(manualGroups.expanded);
    if (activeProviderId !== undefined && !manualGroups.collapsed.has(activeProviderId)) next.add(activeProviderId);
    return next;
  }, [manualGroups, activeProviderId]);
  const toggleGroup = useCallback((providerId: string) => {
    const isExpanded = expandedGroups.has(providerId);
    setManualGroups((current) => {
      const expanded = new Set(current.expanded);
      const collapsed = new Set(current.collapsed);
      if (isExpanded) {
        expanded.delete(providerId);
        collapsed.add(providerId);
      } else {
        collapsed.delete(providerId);
        expanded.add(providerId);
      }
      return { expanded, collapsed };
    });
  }, [expandedGroups]);
  const providerRows = useMemo(() => {
    const rows: string[] = [];
    for (const group of providerGroups) {
      rows.push(`provider-group:${group.providerId}`);
      if (expandedGroups.has(group.providerId)) rows.push(...group.rows.map((row) => row.value));
    }
    return rows;
  }, [providerGroups, expandedGroups]);
  const hasProviderSection = pv !== undefined && (providerGroups.length > 0 || (pv.view.value?.providers?.length ?? 0) > 0);
  const C = useMemo(
    () => [
      ...h.map((te) => te.value),
      ...(y ? [rU] : []),
      ...(_ ? [sU] : []),
      ...(w ? [aU] : []),
      ...(hasProviderSection ? [...providerRows, PROVIDER_MANAGE_VALUE] : []),
    ],
    [h, y, _, w, hasProviderSection, providerRows],
  );
  const S = useRef<HTMLDivElement>(null);
  const E = useRef<HTMLDivElement>(null);
  const I = useRef<HTMLDivElement>(null);
  const L = useRef({ rows: h, currentModel: o });
  L.current = { rows: h, currentModel: o };
  useEffect(() => {
    if (!e) return;
    const { rows: te, currentModel: pe } = L.current;
    u(te.find((X) => X.value === pe)?.value ?? null);
    // 原依赖 [e, n !== void 0](布尔化依赖,原样保留)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e, n !== void 0]);
  const D = useCallback(() => {
    const te = document.activeElement;
    if (te === document.body || S.current?.contains(te)) s.current?.focus();
    t();
  }, [s, t]);
  const V = useCallback(
    (te: EventTarget | null) =>
      te instanceof Node &&
      (S.current?.contains(te) === !0 || s.current?.contains(te) === !0),
    [s],
  );
  const q = useCallback(
    (te: ModelEntry) => {
      r(te);
      D();
    },
    [r, D],
  );
  const F = useCallback(
    (te: KeyboardEvent) => {
      if (!e) return;
      if (te.key === "Escape") {
        te.preventDefault();
        D();
        return;
      }
      if (n === void 0) return;
      // 原版 "nativeEvent" in te ? te.nativeEvent : te —— document 级监听
      // 收到的是 DOM KeyboardEvent,无 nativeEvent → pe 恒为 te;断言只为
      // 满足合成事件兜底分支,运行时不变。
      const pe = "nativeEvent" in te ? (te.nativeEvent as KeyboardEvent) : te;
      if (pe.isComposing || pe.keyCode === 229) return;
      const X = te.target;
      if (
        X instanceof Node &&
        S.current?.contains(X) &&
        I.current?.contains(X)
      )
        return;
      const O = X instanceof HTMLElement && X.isContentEditable;
      if (X !== document.body && !O && !V(X)) return;
      if (te.key === "ArrowDown" && C.length > 0) {
        te.preventDefault();
        const U = C.indexOf(d ?? "");
        const We = U < C.length - 1 ? U + 1 : 0;
        u(C[We] ?? null);
        return;
      }
      if (te.key === "ArrowUp" && C.length > 0) {
        te.preventDefault();
        const U = C.indexOf(d ?? "");
        const We = U > 0 ? U - 1 : C.length - 1;
        u(C[We] ?? null);
        return;
      }
      const Q =
        te.key === " " &&
        !te.shiftKey &&
        !te.ctrlKey &&
        !te.altKey &&
        !te.metaKey;
      if ((te.key === "Enter" && !te.shiftKey) || (Q && !O)) {
        te.preventDefault();
        if (d === null || !C.includes(d)) {
          D();
          return;
        }
        if (d === rU) {
          a?.executeCommand(qTe);
          return;
        }
        if (d === sU) {
          a?.executeCommand(JMt);
          return;
        }
        if (d === aU) {
          a?.executeCommand(KTe);
          return;
        }
        // 有意添加(非原版):供应商管理行(复用 ChatArea reg("model-providers") 命令,打开管理对话框)
        // 与供应商模型行(激活路由,下次会话生效)。
        if (d === PROVIDER_MANAGE_VALUE) {
          a?.executeCommand("model-providers");
          D();
          return;
        }
        if (d !== null && d.startsWith("provider-group:")) {
          toggleGroup(d.slice("provider-group:".length));
          return;
        }
        if (d !== null && d.startsWith("provider:")) {
          const parts = d.slice("provider:".length);
          const sep = parts.indexOf(":");
          if (sep > 0) {
            const providerId = parts.slice(0, sep);
            const modelId = parts.slice(sep + 1);
            const group = providerGroups.find((entry) => entry.providerId === providerId);
            pv?.onPick(providerId, group?.name ?? providerId, modelId);
          }
          D();
          return;
        }
        const U = n.find((We) => We.value === d);
        if (U) q(U);
        return;
      }
    },
    [e, d, n, C, a, V, D, q],
  );
  useEffect(() => {
    if (!e) {
      document.removeEventListener("keydown", F);
      return;
    }
    document.addEventListener("keydown", F);
    return () => {
      document.removeEventListener("keydown", F);
    };
  }, [e, F]);
  useEffect(() => {
    if (!e) return;
    function te(X: MouseEvent) {
      if (X.target instanceof Node && !V(X.target)) {
        mm(X);
        t();
      }
    }
    function pe(X: FocusEvent) {
      const O = X.relatedTarget;
      const Q = O instanceof HTMLElement && O.isContentEditable;
      if (O instanceof Node && !Q && !V(O)) t();
    }
    document.addEventListener("mousedown", te);
    document.addEventListener("focusout", pe);
    return () => {
      document.removeEventListener("mousedown", te);
      document.removeEventListener("focusout", pe);
    };
  }, [e, V, t]);
  useEffect(() => {
    if (!l) return;
    const te = e ? h.findIndex((pe) => pe.value === d) : -1;
    l(te >= 0 ? ePt(te) : void 0);
  }, [e, d, h, l]);
  useEffect(() => {
    if (E.current)
      E.current.scrollIntoView({ behavior: "instant", block: "nearest" });
  });
  if (!e) return null;
  const z = (n !== void 0 && n.length > 0) || (i !== void 0 && i.length > 0);
  const oe = new Set((i ?? []).map((te) => te.value));
  return (
    <>
      <div ref={S} id={GTe} className={El.menuPopup}>
        <div className={El.commandList}>
          {n === void 0 && (
            <div className={Hu.emptyState}>Loading models…</div>
          )}
          {n !== void 0 && !z && (
            <div className={Hu.emptyState}>No models available</div>
          )}
          {z && (
            <div className={El.sectionHeader} id={QMt}>
              Select a model
            </div>
          )}
          <div
            role="listbox"
            id={dle}
            aria-labelledby={z ? QMt : void 0}
            aria-label={z ? void 0 : "Select a model"}
            className={Hu.listbox}
          >
            {z &&
              h.map((te, pe) => (
                <EMn
                  key={te.value}
                  model={te}
                  id={ePt(pe)}
                  isUnavailable={oe.has(te.value)}
                  isActive={te.value === d}
                  isCurrent={o === te.value}
                  activeItemRef={E}
                  onHover={() => u(te.value)}
                  onPick={() => q(te)}
                  check={c}
                />
              ))}
          </div>
          {hasProviderSection && (
            <>
              <div className={El.sectionHeader}>模型供应商</div>
              {providerGroups.map((group) => {
                const expanded = expandedGroups.has(group.providerId);
                const groupActive = activeRouting?.providerId === group.providerId;
                return (
                  <div key={group.providerId} role="listbox" aria-label={group.name} className={Hu.listbox}>
                    <EMn
                      model={{ value: `provider-group:${group.providerId}`, displayName: group.name } as ModelEntry}
                      id={`provider-group:${group.providerId}`}
                      isUnavailable={false}
                      isActive={d === `provider-group:${group.providerId}`}
                      isCurrent={groupActive}
                      activeItemRef={E}
                      onHover={() => u(`provider-group:${group.providerId}`)}
                      onPick={() => toggleGroup(group.providerId)}
                      check={
                        <span aria-hidden style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          {groupActive ? c : null}
                          <span
                            aria-hidden
                            style={{ display: "inline-block", transform: expanded ? "rotate(90deg)" : "none", transition: "transform .1s" }}
                          >
                            ›
                          </span>
                        </span>
                      }
                    />
                    {expanded
                      ? group.rows.map((row) => {
                          const isCurrentProviderModel =
                            activeRouting?.providerId === group.providerId && activeRouting?.modelId === row.modelId;
                          return (
                            <EMn
                              key={row.value}
                              model={{ value: row.value, displayName: row.modelId } as ModelEntry}
                              id={row.value}
                              isUnavailable={false}
                              isActive={d === row.value}
                              isCurrent={isCurrentProviderModel}
                              activeItemRef={E}
                              onHover={() => u(row.value)}
                              onPick={() => {
                                pv!.onPick(group.providerId, group.name, row.modelId);
                                D();
                              }}
                              check={c}
                            />
                          );
                        })
                      : group.rows.length === 0
                        ? (
                          <div
                            role="option"
                            aria-selected={false}
                            aria-disabled="true"
                            className={`${Hu.modelItem} ${Hu.unavailableModelItem}`}
                            style={{ fontStyle: "italic", opacity: 0.7 }}
                          >
                            <div className={Hu.modelContent}>
                              <span className={Hu.modelLabel}>无可用模型</span>
                            </div>
                          </div>
                        )
                        : undefined}
                  </div>
                );
              })}
              {(pv!.view.value?.providers?.length ?? 0) === 0 ? (
                <div className={Hu.emptyState}>未配置供应商</div>
              ) : undefined}
              <div role="listbox" aria-label="管理模型" className={Hu.listbox}>
                <EMn
                  model={{ value: PROVIDER_MANAGE_VALUE, displayName: "管理模型" } as ModelEntry}
                  id={PROVIDER_MANAGE_VALUE}
                  isUnavailable={false}
                  isActive={d === PROVIDER_MANAGE_VALUE}
                  isCurrent={false}
                  activeItemRef={E}
                  onHover={() => u(PROVIDER_MANAGE_VALUE)}
                  onPick={() => {
                    a?.executeCommand("model-providers");
                    D();
                  }}
                  check={c}
                />
              </div>
            </>
          )}
        </div>
        {y && (
          <div ref={I} className={Hu.effortSection}>
            <Nu
              ref={d === rU ? E : null}
              command={g!}
              active={d === rU}
              onMouseMove={() => u(rU)}
              onClick={() => a?.executeCommand(qTe)}
            />
            {_ && (
              <Nu
                ref={d === sU ? E : null}
                command={b!}
                active={d === sU}
                onMouseMove={() => u(sU)}
                onClick={() => a?.executeCommand(JMt)}
              />
            )}
            {w && (
              <Nu
                ref={d === aU ? E : null}
                command={x!}
                active={d === aU}
                onMouseMove={() => u(aU)}
                onClick={() => a?.executeCommand(KTe)}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}
const TPt = tPt;

/* ════════════════════════════════════════════════════════════════════
 * 模型 pill(@293489-293518)
 * ════════════════════════════════════════════════════════════════════ */

export interface ZTeProps {
  label: string | undefined;
  effort?: string | undefined;
  ultracode?: boolean;
  isOpen: boolean;
  onToggle: () => void;
  buttonRef: RefObject<HTMLButtonElement>;
  activeOptionId?: string | undefined;
  ownRow?: boolean;
}

/** 原 ZTe @293489-293518 —— 模型 pill(combobox) */
export function ZTe({
  label: e,
  effort: t,
  ultracode: n = !1,
  isOpen: i,
  onToggle: o,
  buttonRef: r,
  activeOptionId: s,
  ownRow: a = !1,
}: ZTeProps) {
  return (
    <button
      ref={r}
      type="button"
      className={ea.modelPill}
      onClick={o}
      title={a && e ? `Switch model (${e})` : "Switch model"}
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={i}
      aria-controls={i ? dle : void 0}
      aria-activedescendant={i ? s : void 0}
    >
      <span className={ea.modelPillLabel}>{e ?? "Model"}</span>
      {t !== void 0 && (
        <>
          {" "}
          <span className={ea.modelPillEffort}>{t}</span>
        </>
      )}
      {n && (
        <>
          {" "}
          <span className={ea.modelPillUltracode}>{"· "}{kA}</span>
        </>
      )}
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * effort 滑杆与开关(@280763-280838、274554-274563)
 * ════════════════════════════════════════════════════════════════════ */

interface AaeProps {
  level: string | undefined;
  levels: string[];
  onSelect?: (level: string) => void;
  unmarked?: boolean;
}

/** 原 Aae @280763-280838 —— effort 分段滑杆 */
export function Aae({ level: e, levels: t, onSelect: n, unmarked: i }: AaeProps) {
  const o = useRef<number | undefined>(void 0);
  const r = t.length;
  const s = Math.max(0, e ? t.indexOf(e) : 0);
  const a = r > 1 ? s / (r - 1) : 0;
  const l = "(100% - var(--thumb-size) - 2 * var(--thumb-inset))";
  const c = `calc(var(--thumb-inset) + ${a} * (100% - var(--thumb-size) - 2 * var(--thumb-inset)))`;
  const d = `calc(var(--thumb-inset) + ${a} * (100% - var(--thumb-size) - 2 * var(--thumb-inset)) + var(--thumb-size) + var(--thumb-inset))`;
  const u = (x: number) =>
    `calc(var(--thumb-inset) + ${x} * (100% - var(--thumb-size) - 2 * var(--thumb-inset)) + var(--thumb-size) / 2)`;
  function h(x: React.MouseEvent<HTMLButtonElement>) {
    if (r <= 1) return 0;
    const w = x.currentTarget.getBoundingClientRect();
    const C = x.clientX - w.left;
    const S = Math.max(0, Math.min(1, C / w.width));
    return Math.round(S * (r - 1));
  }
  function p(x: number) {
    const w = t[x];
    if (w) n?.(w);
  }
  function f(x: React.PointerEvent<HTMLButtonElement>) {
    if (x.button !== 0) return;
    x.currentTarget.setPointerCapture(x.pointerId);
    const w = h(x);
    o.current = w;
    p(w);
  }
  function g(x: React.PointerEvent<HTMLButtonElement>) {
    if (o.current === void 0) return;
    const w = h(x);
    if (w === o.current) return;
    o.current = w;
    p(w);
  }
  function y() {
    o.current = void 0;
  }
  const b = !0;
  const _ = (
    <>
      {b && <div className={EA.fill} style={{ width: d }} />}
      {Array.from({ length: r }, (x, w) => {
        const C = r > 1 ? w / (r - 1) : 0;
        return <div key={w} className={EA.notch} style={{ left: u(C) }} />;
      })}
      {b && <div className={EA.thumb} style={{ left: c }} />}
    </>
  );
  if (!n) return <div className={EA.toggle}>{_}</div>;
  return (
    <button
      type="button"
      className={EA.toggle}
      onMouseDown={(x) => x.preventDefault()}
      onPointerDown={f}
      onPointerMove={g}
      onPointerUp={y}
      onPointerCancel={y}
      onLostPointerCapture={y}
      onClick={(x) => x.stopPropagation()}
      title="Click or drag to set effort level"
    >
      {_}
    </button>
  );
}

interface ShProps {
  isOn: boolean;
  label?: string;
  isLocked?: boolean;
  tone?: "accent" | "ultracode";
}

/** 原 Sh @274554-274563 —— 开关(SandboxDialog.tsx:130 有同名局部实现,去重时以彼处为准) */
export function Sh({ isOn: e, label: t, isLocked: n, tone: i = "accent" }: ShProps) {
  const o = i === "ultracode" ? Zw.trackOnUltracode : Zw.trackOn;
  return (
    <div className={`${Zw.toggle} ${n ? Zw.locked : ""}`}>
      {t && <span className={Zw.label}>{t}</span>}
      <div className={`${Zw.track} ${e ? o : ""}`}>
        <div className={`${Zw.thumb} ${e ? Zw.thumbOn : ""}`} />
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 权限模式选择器(@294065-294351)
 * ════════════════════════════════════════════════════════════════════ */

interface dPtModeDescriptor {
  icon: ReactNode;
  iconV2: ReactNode;
  iconV2Small: ReactNode;
  label: string;
  description: string;
}

export interface FptPermissionSelectorProps {
  mode: PermissionMode;
  availableModes: PermissionMode[];
  onSelect: (mode: PermissionMode) => void;
  anchorRight: boolean;
  effortLevel?: string | undefined;
  supportedEffortLevels?: string[] | undefined;
  onSetEffort?: ((level: string) => void) | undefined;
  ultracodeAvailable?: boolean | undefined;
  ultracodeOn?: boolean;
  onSetUltracode?: ((on: boolean) => void) | undefined;
  effortNotice?: string | undefined;
  effortAuto?: unknown;
  /** 锚点解构后未读取(h/p/f,原样保留于接口) */
  levelInfo?: unknown;
  onSelectLevel?: unknown;
  levelAnnouncement?: unknown;
}

/** 原 dPt @294065-294351 —— 权限模式 + effort + ultracode(别名 DPt 供 JSX) */
export function dPt({
  mode: e,
  availableModes: t,
  onSelect: n,
  anchorRight: i,
  effortLevel: o,
  supportedEffortLevels: r,
  onSetEffort: s,
  ultracodeAvailable: a,
  ultracodeOn: l = !1,
  onSetUltracode: c,
  effortNotice: d,
  effortAuto: u,
  levelInfo: h,
  onSelectLevel: p,
  levelAnnouncement: f,
}: FptPermissionSelectorProps) {
  const g: Record<PermissionMode, dPtModeDescriptor> = {
    dontAsk: {
      icon: <Ple />,
      iconV2: <SRe />,
      iconV2Small: <ARe />,
      label: "Don't ask",
      description:
        "Claude will deny actions that need approval instead of asking",
    },
    default: {
      icon: <Ple />,
      iconV2: <SRe />,
      iconV2Small: <ARe />,
      label: "Manual",
      description: "Claude will ask for approval before making each edit",
    },
    acceptEdits: {
      icon: <TRe />,
      iconV2: <RPt />,
      iconV2Small: <SPt />,
      label: "Edit automatically",
      description: "Claude will edit your selected text or the whole file",
    },
    plan: {
      icon: <IRe />,
      iconV2: <LPt />,
      iconV2Small: <CPt />,
      label: "Plan",
      description:
        "Claude will explore the code and present a plan before editing",
    },
    auto: {
      icon: <Ule />,
      iconV2: <BW />,
      iconV2Small: <OPt />,
      label: "Auto",
      description:
        "Claude will approve actions that pass a safety check and pause for anything risky",
    },
    bypassPermissions: {
      icon: <Ule />,
      iconV2: <NPt />,
      iconV2Small: <Lle />,
      label: "Bypass permissions",
      description:
        "Claude will not ask for approval before running potentially dangerous commands",
    },
  };
  const [y, b] = useState(!1);
  const _ = useRef<HTMLDivElement>(null);
  const x = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!y) return;
    function F(oe: MouseEvent) {
      if (
        _.current &&
        !_.current.contains(oe.target as Node) &&
        x.current &&
        !x.current.contains(oe.target as Node)
      ) {
        mm(oe);
        b(!1);
      }
    }
    function z(oe: KeyboardEvent) {
      if (oe.key === "Escape") b(!1);
    }
    document.addEventListener("mousedown", F);
    document.addEventListener("keydown", z);
    return () => {
      document.removeEventListener("mousedown", F);
      document.removeEventListener("keydown", z);
    };
  }, [y]);
  const w = g[e] ?? g.default;
  // 原 C/S 声明为 void 0 且后续未变(1:1 保留)
  const C = void 0;
  const S = void 0;
  const E = (
    <span className={ta.menuHeaderHint}>
      <kbd>⇧</kbd>
      {" + "}
      <kbd>tab</kbd>
      {" to switch"}
    </span>
  );
  function I() {
    b(!1);
    x.current?.focus();
  }
  const L: null = null;
  const R = L ? [] : t;
  const D = Tae(o, u);
  const V = ta.effortRow;
  const q: null = null;
  return (
    <div className={ta.container}>
      <button
        ref={x}
        type="button"
        className={`${ea.footerButton} ${i ? ea.footerButtonPrimary : ""}`}
        onClick={() => b(!y)}
        title={`${w.description}. Click to change, or press Shift+Tab to cycle.`}
      >
        <>
          {i ? w.iconV2Small : w.icon}
          <span>{w.label}</span>
        </>
      </button>
      {null}
      {y &&
        i && (
          <div
            ref={_}
            className={`${ta.menuPopup} ${ta.menuPopupRight} ${ta.menuPopupV2}`}
          >
            {L ?? (
              <div className={ta.menuHeader}>
                <span className={ta.menuHeaderTitle}>Modes</span>
                {E}
              </div>
            )}
            {R.map((F) => {
              const z = g[F];
              if (!z) return null;
              const oe = F === e;
              return (
                <button
                  key={F}
                  type="button"
                  className={`${ta.menuItemV2} ${oe ? ta.menuItemSelected : ""}`}
                  onClick={() => {
                    n(F);
                    b(!1);
                  }}
                >
                  <span className={ta.menuItemIcon}>{z.iconV2}</span>
                  <span className={ta.menuItemText}>
                    <span className={ta.menuItemLabel}>{z.label}</span>
                    <span className={ta.menuItemDescription}>
                      {z.description}
                    </span>
                  </span>
                  <span className={ta.menuItemCheckRight}>
                    {oe && <G5 />}
                  </span>
                </button>
              );
            })}
            {r &&
              r.length > 0 &&
              s && (
                <>
                  <div className={ta.menuDivider} />
                  <button
                    type="button"
                    className={V}
                    onClick={() => {
                      const F = o ? r.indexOf(o) : -1;
                      const z = D && F !== -1 ? F : (F + 1) % r.length;
                      s(r[z]);
                    }}
                    title="Click to cycle effort level"
                  >
                    <span className={ta.effortLabel}>
                      <IPt />
                      {"Effort"}
                      {!D && (
                        <span className={ta.effortLevelInline}>
                          {"("}
                          {FW(o)}
                          {")"}
                        </span>
                      )}
                    </span>
                    <Aae level={o} levels={r} onSelect={s} unmarked={D} />
                  </button>
                  {d !== void 0 && (
                    <div className={ta.effortNotice}>
                      {"⚠"}{" "}
                      {d}
                    </div>
                  )}
                  {q}
                  {a &&
                    c && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={l}
                        className={ta.effortRow}
                        onClick={() => c(!l)}
                        title={Lae}
                      >
                        <span className={ta.effortLabel}>
                          <APt />
                          {kA}
                        </span>
                        <Sh isOn={l} tone="ultracode" />
                      </button>
                    )}
                </>
              )}
          </div>
        )}
      {y &&
        !i && (
          <div ref={_} className={ta.menuPopup}>
            {L}
            {R.map((F) => {
              const z = g[F];
              if (!z) return null;
              return (
                <button
                  key={F}
                  type="button"
                  className={ta.menuItem}
                  onClick={() => {
                    n(F);
                    b(!1);
                  }}
                >
                  <span className={ta.menuItemCheck}>
                    {F === e && <G5 />}
                  </span>
                  <span className={ta.menuItemText}>
                    <span className={ta.menuItemLabel}>{z.label}</span>
                    <span className={ta.menuItemDescription}>
                      {z.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
    </div>
  );
}
const DPt = dPt;

/* ════════════════════════════════════════════════════════════════════
 * 远控 pill(@294380-294437)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 uPt @294380-294436 —— 远控 pill(别名 UPt 供 JSX) */
export function uPt({ session: e }: { session: FptSession }) {
  Dt();
  const t = e.remoteControlState.value;
  if (t.status === "disconnected") return null;
  const n = () =>
    e.logEvent("remote_control_pill_clicked", { status: $r(t.status) });
  if (t.status === "connected")
    return (
      <a
        className={`${e9.pill} ${e9.pillOn} ${e9.pillLink}`}
        onClick={n}
        href={Nm(t.sessionUrl)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Remote Control"
        title="Remote Control is active · Click to open claude.ai/code · Run /remote-control to turn off"
      >
        <LRe />
        <span>Remote Control</span>
      </a>
    );
  const i = t.status === "connecting";
  const o = i
    ? "Connecting to claude.ai/code…"
    : `Remote Control error: ${t.error} · Run /remote-control to dismiss`;
  return (
    <span
      className={i ? `${e9.pill} ${e9.pillOn}` : e9.pill}
      role="status"
      aria-label={o}
      title={o}
      onClick={n}
    >
      <LRe />
      <span>Remote Control</span>
    </span>
  );
}
const UPt = uPt;

/* ════════════════════════════════════════════════════════════════════
 * 选区 chip(@294777-294800)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 PMn @294777-294785 —— 选区文案(行数或文件名) */
export function PMn(e: FptSelection): string {
  if (e.selectedText) {
    const t = e.endLine - e.startLine + 1;
    return `${t} ${t === 1 ? "line" : "lines"} selected`;
  } else {
    const t = e.filePath.split(/[/\\]/);
    return t[t.length - 1];
  }
}

/** 原 OMn @294786-294799 —— 选区 chip */
export function OMn({
  currentSelection: e,
  onRemove: t,
}: {
  currentSelection: FptSelection;
  onRemove: () => void;
}) {
  const n = PMn(e);
  return (
    <span className={ea.selectionChip}>
      <span
        className={`${ea.footerButton} ${ea.footerButtonStatic}`}
        title={`Showing Claude your current file selection (${n})`}
      >
        <YMt />
        <span>{n}</span>
      </span>
      <Za onClick={t} ariaLabel="Remove from message" iconSize={16}>
        <Eu />
      </Za>
    </span>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * 主组件:原 fPt @294516-294776
 * ════════════════════════════════════════════════════════════════════ */

interface FptFitState {
  stage: FitStage;
  tick: number;
}

export function fPt({
  session: e,
  mode: t,
  availablePermissionModes: n,
  currentSelection: i,
  canSendMessage: o,
  toggleCommandMenu: r,
  onRemoveSelection: s,
  onCompact: a,
  onOpenAgentMap: l,
  onAttachFile: c,
  onInsertAtMention: d,
  browserIntegrationSupported: u,
  onTerminalCollaborator: h,
  modelSelector: p,
  draftText,
  onReplaceDraft,
  onEnhancePrompt,
  onQuickContinue,
}: FptProps) {
  Dt();
  const f = useRef<HTMLButtonElement>(null);
  const g = useRef<HTMLDivElement>(null);
  const [y, b] = useState<FptFitState>({ stage: 0, tick: 0 });
  const _ = y.stage;
  const x = useRef(!1);
  const w = useCallback(() => {
    const mt = f.current;
    x.current ||= mt !== null && mt.ownerDocument.activeElement === mt;
  }, []);
  const C = useCallback(() => {
    w();
    b((mt) => ({ stage: 0, tick: mt.tick + 1 }));
  }, [w]);
  useEffect(() => {
    const mt = g.current;
    if (!mt) return;
    const wt: (ResizeObserver | MutationObserver)[] = [];
    if (typeof ResizeObserver < "u") {
      let Cn: number | undefined;
      const si = new ResizeObserver((yi) => {
        const $n = yi[0]?.contentRect.width;
        if ($n === void 0 || $n === Cn) return;
        const ji = Cn === void 0;
        Cn = $n;
        if (!ji) C();
      });
      si.observe(mt);
      wt.push(si);
    }
    if (typeof MutationObserver > "u")
      return () => {
        for (const Cn of wt) Cn.disconnect();
      };
    const Ot = new MutationObserver((Cn) => {
      if (HMt(Cn, { pillClass: ea.modelPill ?? "", popupId: GTe })) _0(C);
    });
    Ot.observe(mt, { childList: !0, characterData: !0, subtree: !0 });
    wt.push(Ot);
    return () => {
      for (const Cn of wt) Cn.disconnect();
    };
  }, [C]);
  const [S, E] = useState<string | undefined>(void 0);
  let I: ReactNode;
  let L: string;
  if (e.busy.value && !o) {
    I = <A7e className={ea.stopIcon} />;
    L = "Stop";
  } else {
    I = <Eae className={ea.sendIcon} />;
    L = "Send message";
  }
  let R: string | undefined;
  let D: string[] | undefined;
  let V: ((mt: string) => void) | undefined;
  let q: unknown;
  let F = !1;
  let z = !1;
  let oe: ((mt: boolean) => void) | undefined;
  const te = ev(e.drawnClaudeConfig.value);
  const pe = e.modelSelection.value;
  const X = Xg(te, pe);
  if (X?.supportsEffort) {
    R = e.effortLevel.value;
    D = X.supportedEffortLevels ?? ["low", "medium", "high"];
    V = (mt: string) => {
      e.setEffortLevel(mt);
    };
    q = e.effortAutoControl.value;
    F = e.ultracodeAvailable.value;
    z = e.ultracodeActive.value;
    oe = (mt: boolean) => {
      e.setUltracode(mt);
    };
  }
  const O = kAt(X?.supportsEffort === !0, R, q);
  const Q = VV(X?.value ?? pe, e.lastServedModel.value, te);
  const de = X !== void 0 && X.value !== "default" && VVe(X);
  const U =
    Q === void 0
      ? void 0
      : X?.displayName === Q
        ? X
        : te.find((mt) => mt.displayName === Q);
  const We = de
    ? X!.displayName!
    : U
      ? aj(U, e.lastServedModel.value)
      : (Q ?? (pe && te.length > 0 ? UC(pe, "Model") : void 0));
  // 有意添加(非原版):路由覆盖激活时,药丸标签照 ZCodium triggerLabel 形态=「供应商名/模型」
  // (如 work/agnes-2.5-flash);providerName 从弹层数据面解析,pick 时随覆盖载荷回传兜底。
  const routingOverride = p?.providers?.sessionOverride?.value ?? null;
  const routingLabel = (() => {
    if (!routingOverride) return undefined;
    const provider = p.providers?.view.value?.providers?.find(
      (row) => row.providerId === routingOverride.providerId,
    );
    const name = provider?.providerName?.trim() || routingOverride.providerName || routingOverride.providerId;
    return `${name}/${routingOverride.modelId}`;
  })();
  const WeRouting = routingLabel ?? We;
  const Ue = $Ve(te, pe || e.config.value?.modelSetting);
  const Be = e.remoteControlState.value.status !== "disconnected";
  const De = e.agentMapAgents.value;
  const tt = l !== void 0 && De.size > 0;
  const at = tt ? jTe(Z$(De)) : void 0;
  useLayoutEffect(() => {
    C();
  }, [We, O, z, Be, at, C]);
  useLayoutEffect(() => {
    const mt = g.current;
    if (!mt) return;
    const wt = mt.ownerDocument.defaultView;
    if (!wt) return;
    const Ot: number[] = [];
    let Cn = !1;
    for (const $n of Array.from(mt.children)) {
      if (!($n instanceof HTMLElement)) continue;
      const ji = wt.getComputedStyle($n);
      if (ji.position === "absolute") continue;
      const io = MMn($n, wt);
      Cn ||= io > 0;
      const Re = $n.classList.contains(ea.spacer ?? "")
        ? 0
        : $n.getBoundingClientRect().width +
          io +
          (parseFloat(ji.marginLeft) || 0) +
          (parseFloat(ji.marginRight) || 0);
      Ot.push(Re);
    }
    const si = wt.getComputedStyle(mt);
    const yi = WMt(y.stage, {
      containerWidth:
        mt.clientWidth -
        (parseFloat(si.paddingLeft) || 0) -
        (parseFloat(si.paddingRight) || 0),
      itemWidths: Ot,
      gap: parseFloat(si.columnGap) || 0,
      clipped: Cn,
    });
    if (yi !== y.stage) {
      w();
      b(($n) => ({ stage: yi, tick: $n.tick }));
      return;
    }
    if (x.current) {
      x.current = !1;
      const $n = f.current;
      const ji = mt.ownerDocument.activeElement;
      if ($n && (ji === null || ji === mt.ownerDocument.body))
        $n.focus({ preventScroll: !0 });
    }
  }, [y, w]);
  const je = {
    label: WeRouting,
    effort: O,
    ultracode: z,
    isOpen: p.isOpen,
    onToggle: () => {
      e.logEvent("model_pill_clicked", {
        opened: !p.isOpen,
        shows_effort: O !== void 0,
      });
      p.onToggle();
    },
    buttonRef: f,
    activeOptionId: S,
  };
  return (
    <>
      <div
        ref={g}
        className={`${ea.inputFooter} ${ea.inputFooterV2}`}
        data-fit-stage={_}
      >
        <KMt
          onInsertAtMention={d}
          onAttachFile={c}
          browserIntegrationSupported={u}
          onTerminalCollaborator={void 0}
        />
        <button
          type="button"
          className={ea.menuButton}
          title="Show command menu (/)"
          onClick={r}
        >
          <XMt />
        </button>
        <PPt
          usedTokens={e.usageData.value.totalTokens}
          contextWindow={VMt(
            e.usageData.value.contextWindow,
            e.usageData.value.maxOutputTokens,
          )}
          onCompact={a}
          buttonClassName={ea.usageButtonV2}
        />
        <ZMt session={e} />
        {e.remoteControlState.value.status !== "disconnected" &&
          (e.remoteControlState.value.status === "connected" ||
            e.remoteControlAvailable.value !== !1) && <UPt session={e} />}
        {tt && <GMt session={e} onOpen={l} />}
        {_ !== 2 && <ZTe {...je} />}
        <TPt
          isOpen={p.isOpen}
          providers={p.providers}
          onClose={p.onClose}
          availableModels={e.drawnClaudeConfig.value?.models}
          unavailableModels={e.drawnClaudeConfig.value?.unavailable_models}
          currentModel={Ue}
          onActiveOptionChange={E}
          onModelSelected={(mt: ModelEntry) => {
            p.onModelSelected(
              mt.value !== "default" &&
                mt.value === Ue &&
                pe &&
                pe !== mt.value
                ? { ...mt, value: pe }
                : mt,
            );
          }}
          anchor={f}
          commandRegistry={p.commandRegistry}
        />
        {i && <div className={ea.divider} />}
        {i && <OMn currentSelection={i} onRemove={s} />}
        <div className={ea.spacer} />
        <DPt
          mode={t}
          availableModes={n}
          onSelect={(mt: PermissionMode) => void e.setPermissionMode(mt, !0)}
          {...{}}
          anchorRight={!0}
          effortLevel={R}
          supportedEffortLevels={D}
          onSetEffort={V}
          ultracodeAvailable={F}
          ultracodeOn={z}
          onSetUltracode={oe}
          effortNotice={Rae(e.config.value?.experimentGates, R)}
          effortAuto={q}
        />
        {onEnhancePrompt && (
          <ComposerEnhanceButton
            draftText={draftText}
            onReplaceDraft={onReplaceDraft}
            onEnhance={onEnhancePrompt}
            disabled={e.busy.value}
          />
        )}
        <ComposerContinueButton
          draftText={draftText}
          onReplaceDraft={onReplaceDraft}
          onSubmit={onQuickContinue}
          disabled={e.busy.value}
        />
        <button
          type="submit"
          disabled={!e.busy.value && !o}
          className={ea.sendButton}
          data-permission-mode={t}
          aria-label={L}
          onClick={(mt: React.MouseEvent<HTMLButtonElement>) => {
            if (e.busy.value && !o) {
              mt.preventDefault();
              e.interrupt();
            }
          }}
        >
          {I}
        </button>
      </div>
      {_ === 2 && (
        <div className={ea.modelPillRow}>
          <ZTe {...je} ownRow={!0} />
        </div>
      )}
    </>
  );
}
