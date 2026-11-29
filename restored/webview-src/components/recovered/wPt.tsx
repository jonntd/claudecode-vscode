/**
 * wPt —— refusal fallback 提示条(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   wPt @294952-295016(锚点 295017 行尾的 Ae() 是 jsx runtime 懒初始化,
 *   打包基础设施,不属于组件语义,不转写)
 *   t9 @294944-294951 —— 类名表 → ../../styles 的 stylesk70dDA(逐字一致)
 *
 * 用途:safeguard/模型回退通知条(composer 上方)。session.refusalFallbackNotice
 * 有值且 otherPopupVisible 为假时渲染:
 *   - 首行 "Switched to <fallbackName>" + Why?/Hide 展开(aria-controls
 *     refusal-fallback-why-body)
 *   - 展开后 <p> 正文由 TPe(原模型名/类别) 生成
 *   - 右侧关闭按钮(原 Lc)→ logEvent("refusal_fallback_band_dismissed")
 *     + session.dismissRefusalFallbackNotice()
 *   - 展示一次性 logEvent("refusal_fallback_band_shown")(shownGuard ref 防重)
 *
 * 注意:任务描述称"composer 顶部通用弹层挂载点",与原版真身不符——
 * 原文即上述 refusal fallback 提示条,otherPopupVisible 仅作显示门控之一。
 *
 * 原版引用点(pretty.js,同批兄弟调用):297423 附近的 composer 区
 *   m(wPt, { session: …, otherPopupVisible: … })(未逐行核对,以锚点为准)
 *
 * hooks 语义(全树约定,已核对别名声明):
 *   B=useState(181-183)  G=useRef(178-180)  Z=useEffect(160-162)
 *   Dt=useSignals(VMe @177777 → store.ts:79;渲染期捕获自动订阅)
 *   k/m=同一 createElement 工厂 kkt(254980-254981)——react-jsx automatic
 *   runtime,JSX 产物与原版两参 createElement 等价
 *
 * 依赖(既有实现,直接 import):
 *   t9  @294944  → ../../styles 的 stylesk70dDA(band/row/lead/headline/
 *                  whyToggle/body 六类逐字一致)
 *   Lc  @267214  → ../ModalDiffDialog 的 CloseButton(IconButton+XMark,
 *                  ariaLabel "Close",注释原文钉死"原 Lc")
 *   Dt  @177858  → ../../store 的 useSignals(SessionList/SessionStatusChip
 *                  同约定)
 *
 * 依赖(尚未存在于 recovered/,完整定义随本文件转写并 export,集成时去重):
 *   AC  @178678  —— 模型名 → 展示名(与 ChatComposer.tsx:2677 / placeholders.tsx:2682
 *                  / PermissionBanners.tsx:307 的同名局部实现等价,但那些未 export)
 *   TPe @178699  —— Why? 正文组装(safeguard 文案树;PermissionBanners.tsx 的
 *                  DPe 是同树的 paused 变体)
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSignals } from "../../store";
import { stylesk70dDA as t9 } from "../../styles";
import { CloseButton } from "../ModalDiffDialog";
import { type ModelEntry } from "./fPt";

/* ════════════════════════════════════════════════════════════════════
 * 类型(转写自 wPt 对 session / notice 的读取面)
 * ════════════════════════════════════════════════════════════════════ */

/* ModelEntry —— 集成去重(2026-11-17):主定义 recovered/fPt.tsx(超集视图,含
 * description/resolvedModel/promoListPrice/supportsEffort 等;本文件的窄读取面
 * 为其子集,结构兼容),顶部 import+re-export。 */
export type { ModelEntry };

/**
 * 模型回退通知(wPt 消费面:fallbackModel/originalModel/apiRefusalCategory)。
 * 上游产出为 wire 侧 bPe @178451 的 snake_case(model_refusal_fallback 系统块),
 * 此处是原版组件读取的驼峰视图;本还原树 store.ts:1247 尚为 sig(null) 占位,
 * 故字段集按锚点读取面钉死,不再臆造其余字段。
 */
export interface RefusalFallbackNotice {
  fallbackModel: string;
  originalModel: string;
  apiRefusalCategory: string | null;
  [k: string]: unknown;
}

/** wPt 入参(原 { session: e, otherPopupVisible: t }) */
export interface WptProps {
  session: {
    /** 模型回退通知信号(null 无通知) */
    refusalFallbackNotice: { value: RefusalFallbackNotice | null };
    /** 配置信号(value.models 供 AC 解析展示名) */
    claudeConfig: { value?: { models?: unknown } | null };
    logEvent: (name: string, data?: Record<string, unknown>) => void;
    dismissRefusalFallbackNotice: () => void;
    [k: string]: unknown;
  };
  /** 有其他弹层在前台时本条不显示(原 s = n !== null && !t 的一半) */
  otherPopupVisible: boolean;
}

/* ════════════════════════════════════════════════════════════════════
 * 模型名解析链(原 oPe/Tk/IWt/TWt/$D/_ue/IPe/LPe/HWt/WWt/fPe/Ak/KD/
 * UWt/VWt/xue/AC @178239-178687)—— AC/TPe 共用底座
 * ════════════════════════════════════════════════════════════════════ */

/** oPe @178239 —— anthropic. 区域前缀白名单 */
const oPe = ["us", "eu", "apac", "jp", "au", "us-gov", "global"];

/** TWt @178285 —— claude-<family>-<major>[-<minor>] 解析(含 legacy 版本前置形态) */
function TWt(e: string): {
  family: string;
  major: number;
  minor?: number;
  legacyVersionFirst: boolean;
  base: string;
} | null {
  const t = /^claude-([a-z]+)-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?/.exec(e);
  if (t) {
    const [, family = "", majorStr = "", minorStr] = t;
    return {
      family,
      major: Number(majorStr),
      minor: minorStr === undefined ? undefined : Number(minorStr),
      legacyVersionFirst: false,
      base: t[0],
    };
  }
  const n = /^claude-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?-([a-z]+)/.exec(e);
  if (n) {
    const [, majorStr = "", minorStr, family = ""] = n;
    return {
      family,
      major: Number(majorStr),
      minor: minorStr === undefined ? undefined : Number(minorStr),
      legacyVersionFirst: true,
      base: n[0],
    };
  }
  return null;
}

/** IWt @178270 —— trailer 是否为纯版本/日期尾巴 */
function IWt(e: string): boolean {
  return /^(?:-fast|-latest)?(?:-v\d{1,3}@\d{8}|[-@]\d{8})?(?:-v\d{1,3}(?::\d{1,3})?)?$/.test(e);
}

/** Tk @178240 —— 规整 + 区域/路径剥离 + trailer 摘出(TWt 之上) */
function Tk(e: string): {
  family: string;
  major: number;
  minor?: number;
  legacyVersionFirst: boolean;
  base: string;
  trailer?: string;
  date?: string;
} | null {
  let t = e.trim().toLowerCase();
  if (t === "" || /\s/.test(t)) return null;
  t = t.replace(/\[[12]m\]$/, "");
  const slash = t.lastIndexOf("/");
  if (slash !== -1) t = t.slice(slash + 1);
  const region = /^(?:([a-z-]+)\.)?anthropic\.(claude-.*)$/.exec(t);
  if (region) {
    const [, regionPart, rest = ""] = region;
    if (regionPart !== undefined && !oPe.includes(regionPart)) return null;
    t = rest;
  }
  const o = TWt(t);
  if (!o) return null;
  const r = t.slice(o.base.length);
  if (r !== "" && !/^[-@]/.test(r)) return null;
  const s: {
    family: string;
    major: number;
    minor?: number;
    legacyVersionFirst: boolean;
    base: string;
    trailer?: string;
    date?: string;
  } = {
    family: o.family,
    major: o.major,
    legacyVersionFirst: o.legacyVersionFirst,
    base: o.base,
  };
  if (o.minor !== undefined) s.minor = o.minor;
  if (!IWt(r)) s.trailer = r;
  else {
    const date = /(?:-v\d+@|[-@])(\d{8})/.exec(r)?.[1];
    if (date !== undefined) s.date = date;
  }
  return s;
}

/** $D @178310 —— 星号掩码重复 */
function $D(e: string, t: number): string {
  return e.repeat(Number.isFinite(t) && t > 0 ? t : 0);
}

/** _ue @178607 —— 模型家族白名单 */
const _ue = ["opus", "sonnet", "haiku", "fable"];

/** IPe @178611 —— models 列表精确匹配 value */
function IPe(e: string, t: unknown): ModelEntry | undefined {
  return (t as ModelEntry[] | undefined)?.find((n) => n.value === e);
}

/** LPe @178614 —— 按家族名回退匹配(原版假设命中项 displayName 为字符串) */
function LPe(
  e: string,
  t: unknown,
): { value: string; displayName: string } | undefined {
  const n = _ue.find((i) => e.includes(i));
  return n
    ? (t as Array<{ value: string; displayName: string }> | undefined)?.find(
        (i) => i.value === n,
      )
    : undefined;
}

/** HWt @178618 —— 旧版别名 claude-<family>-v<N>(-tail) */
const HWt = /^(?:claude-)?([a-z]+)-v(\d+)((?:-[a-z]+)*)/;

/** WWt @178619 —— 旧式名字掩码(首段截断+星号) */
function WWt(e: string): string {
  const t = e.charAt(0).toUpperCase() + e.slice(1),
    n = e.length <= 3 ? 1 : 3;
  return t.length <= n ? t : t.slice(0, n) + $D("*", e.length - n);
}

/** fPe @178624 —— 家族名首字母大写 */
function fPe(e: string): string {
  return e.charAt(0).toUpperCase() + e.slice(1);
}

/** Ak @178627 —— 家族白名单过滤 + fast 判定的解析 */
function Ak(e: string): { family: string; version: string; fast: boolean } | undefined {
  const t = e.trim().toLowerCase();
  if (/\s/.test(t)) return;
  let n = t;
  let i = Tk(n);
  if (!i) {
    // 未识别时尝试从首个 claude- 起重新解析
    const r = t.indexOf("claude-");
    if (r <= 0 || /[a-z0-9]/.test(t[r - 1] ?? "")) return;
    n = t.slice(r);
    i = Tk(n);
  }
  const o = i?.trailer !== undefined && /^[-@]\d{8}-fast$/.test(i.trailer);
  if (
    !i ||
    (i.trailer !== undefined && !o) ||
    i.legacyVersionFirst ||
    !_ue.includes(i.family)
  )
    return;
  return {
    family: i.family,
    version: i.minor !== undefined ? `${i.major}.${i.minor}` : `${i.major}`,
    fast:
      o ||
      /-fast(?![a-z0-9])/.test(n.slice(n.lastIndexOf(i.base) + i.base.length)),
  };
}

/** KD @178653 —— 未知模型占位文案 */
const KD = "The previous model";

/** UWt @178654 —— 从模型名推导展示名(解析失败回退掩码/KD) */
function UWt(e: string): string {
  const t = /\[1m\]/i.test(e) ? "1M" : undefined,
    n = Ak(e);
  if (n)
    return [`${fPe(n.family)} ${n.version}`, n.fast ? "Fast" : undefined, t]
      .filter(Boolean)
      .join(" ");
  const i = e.match(HWt);
  if (i) {
    const [, o = "", r = "", s = ""] = i,
      a = s
        .split("-")
        .filter((l) => l && l !== "prod")
        .map(fPe)
        .join(" ");
    return [`${WWt(o)} ${r}`, a || undefined, t].filter(Boolean).join(" ");
  }
  return KD;
}

/** VWt @178673 —— 限定词校验 */
const VWt = /^(?:[\d.]+|1m|fast)$/i;

/** xue @178674 —— 别名展示名是否为 value 的脱敏形式 */
function xue(e: string, t: string): boolean {
  const n = e.split(/\s+/);
  return n[0]?.toLowerCase() === t && n.slice(1).every((i) => VWt.test(i));
}

/**
 * AC @178678 —— 模型名 → 展示名(列表名优先,其次解析,别名脱敏判定)。
 * 与 recovered/<名>.tsx 可能重复,集成时去重
 * (同体实现另见 ChatComposer.tsx:2677 / placeholders.tsx:2682 / PermissionBanners.tsx:307,均未 export)
 */
export function AC(e: string, t: unknown): string {
  const n = IPe(e, t)?.displayName;
  if (n !== undefined) return n;
  const i = UWt(e),
    o = LPe(e, t),
    r = o?.displayName.trim(); // 原样:可选链仅在 o 上(178683)
  if (o === undefined || !r) return i;
  if (i === KD) return r;
  return xue(r, o.value) ? i : r;
}

/* ════════════════════════════════════════════════════════════════════
 * safeguard 文案树(原 MWt/PWt/OWt/FWt/wPe/bue/BWt/hPe/pPe/vue/zWt/
 * CPe/SPe/kPe/EPe/TPe @178524-178705)
 * ════════════════════════════════════════════════════════════════════ */

/** MWt @178524 —— bio/cyber 两类有专文 */
function MWt(e: string | null): boolean {
  return e === "cyber" || e === "bio";
}

/** PWt @178527 —— 通用正文 */
function PWt(e: string): string {
  return `${e}'s safeguards flagged this message. This sometimes happens with safe, normal conversations.`;
}

/** OWt @178530 —— bio/cyber 专文补充句 */
const OWt: Record<string, string> = {
  bio: "Our intentionally broad safeguards allow us to deliver more capabilities faster, but can sometimes flag legitimate biology tasks.",
  cyber:
    "Our intentionally broad safeguards allow us to deliver more capabilities faster, but can sometimes flag legitimate coding and cybersecurity tasks.",
};

/** FWt @178535 —— bio/cyber 正文(调用点已由 MWt 收窄,按原版直接索引) */
function FWt(e: string, t: string | null): string {
  return `${e}'s safeguards flagged this message. ${OWt[t as string]}`;
}

/** wPe @178538 —— 是否 opus 5.5 */
function wPe(e: string): boolean {
  const t = e.toLowerCase().replace(/\[1m\]$/, ""),
    n = Ak(t);
  return n
    ? n.family === "opus" && n.version === "5.5"
    : t.includes("claude-opus-5-5");
}

/** bue @178545 —— 是否 fable 系 */
function bue(e: string): boolean {
  const t = e.toLowerCase().replace(/\[1m\]$/, "");
  return t === "fable" || t.includes("claude-fable-") || t.includes("fable-v");
}

/** BWt @178549 —— safeguard 指代宾语 */
const BWt = "this session";

/** hPe @178550 —— 分类别首次文案(e=模型展示名,t=firstTimeOn 后缀) */
const hPe: Record<string, (e: string, t: string) => string> = {
  cyber: (e, t) =>
    `You may be seeing this for the first time${t}: ${e} is more capable and has stronger safeguards as a result, which can sometimes flag non-cybersecurity work. We're improving these safeguards to reduce the amount of incorrectly flagged messages.`,
  bio: (e, t) =>
    `You may be seeing this for the first time${t}: ${e} is more capable and has stronger safeguards as a result, which can sometimes flag biology-research-adjacent work. We're improving these safeguards to reduce the amount of incorrectly flagged messages.`,
  frontier_llm: (e, t) =>
    `You may be seeing this for the first time${t}: ${e} is more capable and has stronger safeguards as a result. We're improving these safeguards to reduce the amount of incorrectly flagged messages.`,
};

/** pPe @178558 —— 按家族的 safeguard 元数据(本版仅 sonnet) */
const pPe: Record<
  string,
  { categories: string[]; recoveryAfterGeneralLead: string[]; firstTimeOn: string }
> = {
  sonnet: {
    categories: ["cyber"],
    recoveryAfterGeneralLead: ["frontier_llm"],
    firstTimeOn: " on a Sonnet model",
  },
};

/** vue @178565 —— 模型家族的 safeguard 元数据(Ak 白名单失败再退 Tk 裸解析) */
function vue(e: string): (typeof pPe)[string] | undefined {
  const t = (Ak(e) ?? Tk(e))?.family;
  return t !== undefined && Object.hasOwn(pPe, t) ? pPe[t] : undefined;
}

/** zWt @178569 —— 该模型是否带 safeguard(opus5.5 或有元数据的家族) */
function zWt(e: string): boolean {
  return wPe(e) || vue(e) !== undefined;
}

/** CPe @178572 —— 切换/暂停模板 */
const CPe = {
  switched: (e: { model: string; fallback: string }) =>
    `${e.fallback} is answering instead, or you can edit and retry with ${e.model}.`,
  paused: (e: { fallback: string }) => `Edit and retry, or continue with ${e.fallback}.`,
};

/** SPe @178577 —— 是否追加 switched 提示(回退名有效且类别可恢复) */
function SPe(e: string, t: string, n: string | null, i: string): boolean {
  return (
    i !== KD &&
    i !== e &&
    (kPe(e, t, n) !== undefined ||
      (e !== KD &&
        typeof n === "string" &&
        !bue(t) &&
        vue(t)?.recoveryAfterGeneralLead.includes(n) === true))
  );
}

/** kPe @178588 —— 分类别首次文案选择器(原模型非 KD、带 safeguard、类别在表内) */
function kPe(
  e: string,
  t: string,
  n: string | null,
): ((s: string) => string) | undefined {
  // 原版条件链里 n 即 category(typeof n==="string" 已把 null 滤掉)
  const i = vue(t),
    o =
      e !== KD &&
      typeof n === "string" &&
      !bue(t) &&
      zWt(t) &&
      (i === undefined || i.categories.includes(n)) &&
      Object.hasOwn(hPe, n)
        ? hPe[n]
        : undefined,
    r = i?.firstTimeOn ?? "";
  return o ? (s) => o(s, r) : undefined;
}

/** EPe @178602 —— 正文:类别首见文案,否则 bio/cyber 专文,否则通用文 */
function EPe(e: string, t: string, n: string | null): string {
  const i = kPe(e, t, n);
  if (i !== undefined) return `${e}'s safeguards flagged ${BWt}. ${i(e)}`;
  return MWt(n) ? FWt(e, n) : PWt(e);
}

/**
 * TPe @178699 —— Why? 正文组装(EPe 正文 + 可选 switched 追加句)。
 * 与 recovered/<名>.tsx 可能重复,集成时去重
 * (同树 paused 变体即 PermissionBanners.tsx:395 的 DPe,未 export)
 */
export function TPe(
  e: string,
  t: string | null,
  n: string,
  i: string,
): string {
  const o = EPe(e, n, t),
    r = SPe(e, n, t, i)
      ? CPe.switched({ model: e, fallback: i })
      : "You can continue with a different model.";
  return `${o} ${r}`;
}

/* ════════════════════════════════════════════════════════════════════
 * wPt @294952-295016
 * ════════════════════════════════════════════════════════════════════ */

/** wPt @294952 —— refusal fallback 提示条 */
export function wPt({ session, otherPopupVisible }: WptProps): ReactNode {
  useSignals(); // 原 Dt() @294953 —— 信号自动订阅(hook 顺序保持)
  const notice = session.refusalFallbackNotice.value; // 原 n @294954
  const [whyOpen, setWhyOpen] = useState(false); // 原 [i, o] = B(!1) @294954
  const shownGuard = useRef(false); // 原 r = G(!1) @294955
  useEffect(() => {
    // 原 294956-294959:有通知收起正文,无通知重置 shown 守卫
    if (notice) setWhyOpen(false);
    else shownGuard.current = false;
  }, [notice]);
  const shouldShow = notice !== null && !otherPopupVisible; // 原 s @294960
  useEffect(() => {
    // 原 294961-294965:首次展示上报 shown(shownGuard 防重)
    if (!shouldShow || !notice || shownGuard.current) return;
    shownGuard.current = true;
    session.logEvent("refusal_fallback_band_shown", {});
  }, [shouldShow, notice, session]);
  if (!shouldShow || !notice) return null; // 原 294966-294967 逗号表达式后半
  const models = session.claudeConfig.value?.models; // 原 a @294968
  const fallbackName = AC(notice.fallbackModel, models); // 原 l @294969
  const originalName = AC(notice.originalModel, models); // 原 c @294970
  const toggleWhy = () => {
    // 原 d @294971-294974
    const next = !whyOpen;
    setWhyOpen(next);
    if (next) session.logEvent("refusal_fallback_band_why_expanded", {});
  };
  const dismiss = () => {
    // 原 u @294975-294977
    session.logEvent("refusal_fallback_band_dismissed", {});
    session.dismissRefusalFallbackNotice();
  };
  return (
    <div className={t9.band} data-testid="refusal-fallback-band">
      <div className={t9.row}>
        <span className={t9.lead}>
          <span className={t9.headline}>Switched to {fallbackName}</span>
          <button
            type="button"
            className={t9.whyToggle}
            aria-expanded={whyOpen}
            aria-controls="refusal-fallback-why-body"
            onClick={toggleWhy}
          >
            {whyOpen ? "Hide" : "Why?"}
          </button>
        </span>
        <CloseButton onClick={dismiss} />
      </div>
      {whyOpen && (
        <p className={t9.body} id="refusal-fallback-why-body">
          {TPe(originalName, notice.apiRefusalCategory, notice.originalModel, fallbackName)}
        </p>
      )}
    </div>
  );
}
