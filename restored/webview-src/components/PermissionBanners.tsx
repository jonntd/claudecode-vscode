/**
 * PermissionBanners —— 权限卡内的三个提示横幅（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   cDt @282052（72L）auto-mode 回退提示：
 *         "auto-mode-server-fallback-prompt" —— 分类器计费告知
 *         （GMe 文案 @177971）+ Continue/Stop；500ms 防误触延迟
 *   dDt @282124（74L）Fable 超额确认："fable-overage-consent-prompt" ——
 *         购买(P$)/切换默认(ePe)/关闭三分支 + Learn more(nPe)
 *   rFt @302380（81L）refusal 回退提示："refusal-fallback-prompt" ——
 *         "Session paused" + 原模型/回退模型名（AC）+ Switch/Edit prompt
 *   yRn @282024  段落渲染：文本含 helpUrl 时按 URL 切片，每个出现处成链
 *   Ch  @266013  外链组件（Nm 规整 @190244 + Mb 阻止默认 @265999 + openURL）
 *
 * 样式模块：rl = ONXlBg（card/header/title/body/learnMore/buttonRow，@282016）。
 * hooks 语义：G=useRef B=useState Z=useEffect At=useMemo Dt=useSignals
 *           m/k=createElement
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { SessionStore } from "./MessageRow";
import { Button } from "./SmallComponents";
import { CloseButton } from "./ModalDiffDialog";

/* 样式模块：rl（ONXlBg @282016——未入 styles.ts，本地内联） */
const rl = {
  card: "card_ONXlBg",
  header: "header_ONXlBg",
  title: "title_ONXlBg",
  body: "body_ONXlBg",
  learnMore: "learnMore_ONXlBg",
  buttonRow: "buttonRow_ONXlBg",
} as const;

/** GMe @177971 —— auto 模式分类器计费告知（原文） */
const AUTO_MODE_FALLBACK_TEXT =
  "Auto mode is using Claude Code's built-in classifier in this session, and those classifier requests are billed. Continue to keep going in auto mode, or Stop to end this turn.";
/** Fable 常量（P$ @186327 / ePe @178108） */
const FABLE_USAGE_URL = "https://claude.ai/settings/usage";
/** nPe @178155-178156 —— Fable 横幅 Learn more 外链（support 文章；dDt @282171 消费） */
const nPe = "https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans";
const SWITCH_DEFAULT_LABEL = "Switch to the default model and continue";

/* 待还原子组件/辅助（调用形态 1:1，实现按行号还原） */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}
/** Mb @265999-266001 —— 链接点击：阻止默认行为与冒泡（preventDefault + stopPropagation） */
function Mb(e: { preventDefault(): void; stopPropagation(): void }): void {
  e.preventDefault();
  e.stopPropagation();
}
/** Nm @190244-190253 —— URL 校验：可被 new URL 解析且协议为 http:/https: 时
 *  原样返回入参，否则 undefined（不补 https、不拼接改写） */
function Nm(href: string): string | undefined {
  if (!href) return undefined;
  try {
    const parsed = new URL(href);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return href;
    return undefined;
  } catch {
    return undefined;
  }
}
/** Ch @266013-266024 —— 外链：Nm 校验失败渲染惰性 span（无 href/onClick，原体 @266015）；
 *  合法时 <a>，点击走 Mb + openURL（原体 @266019-266021：(Mb(r), t(o))）。
 *  2026-11-17 起导出：placeholders.ts 以 McpExternalLink re-export 本体 */
export const Ch = ({
  href,
  openURL,
  className,
  children,
}: {
  href: string;
  openURL: (url: string) => void;
  className?: string;
  children?: ReactNode; // 原版 children 缺省即渲染空；与 ChatAreaParts.ExternalLink 同型
}): ReactNode => {
  const validated = Nm(href); // 原体 @266014
  if (!validated) return <span className={className}>{children}</span>; // 原体 @266015
  return (
    <a
      href={validated} // 原体 @266017：Nm 原样返回的入参
      className={className}
      onClick={(e) => {
        Mb(e); // 原体 @266020 前半
        openURL(validated); // 原体 @266020 后半：t(o)
      }}
    >
      {children}
    </a>
  );
}
/** yRn @282024-282051 —— 段落：文本含 helpUrl 时按 URL 切片，每个 URL 出现处
 *  都成链（split 后每段包 keyed span，o>0 段前放 Ch 链接，原体 @282032-282048） */
function Paragraph({ text, helpUrl, openURL }: { text: string; helpUrl: string | null; openURL: (u: string) => void }): ReactNode {
  if (helpUrl === null || !text.includes(helpUrl)) {
    return <p className={rl.body}>{text}</p>; // 原体 @282025-282026
  }
  return (
    <p className={rl.body}>
      {text
        .split(helpUrl) // 原体 @282030：每个出现处都切开成链
        .map((segment, o) => (
          /* 原体 @282032-282048：k("span", { children: [o > 0 ? m(Ch, {...}) : null, i] }, o) */
          <span key={o}>
            {o > 0 ? (
              <Ch className={rl.learnMore} href={helpUrl} openURL={openURL}>
                {helpUrl}
              </Ch>
            ) : null}
            {segment}
          </span>
        ))}
    </p>
  );
}

/* payload 视图解析（原 KMe/yWt @3420287-3420583） */
/** yWt —— helpUrl 仅允许 claude.com/anthropic.com 的 https 链接 */
function yWt(url: unknown): boolean {
  if (typeof url !== "string") return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && ["claude.com", "anthropic.com"].some((d) => hostname === d || hostname.endsWith(`.${d}`));
  } catch {
    return false;
  }
}
const KMe = ((payload: unknown) => {
  const { title, paragraphs, helpUrl, gatewayHost } = (payload ?? {}) as Record<string, unknown>;
  return {
    title: typeof title === "string" ? title.trim() : "",
    paragraphs: Array.isArray(paragraphs)
      ? (paragraphs as unknown[]).filter((r) => typeof r === "string" && r.trim() !== "")
      : [],
    helpUrl: yWt(helpUrl) ? (helpUrl as string) : null,
    gatewayHost: typeof gatewayHost === "string" && gatewayHost.trim() !== "" ? gatewayHost : null,
  };
}) as unknown as (payload: unknown) => {
  title: string;
  paragraphs: string[];
  helpUrl: string | null;
  gatewayHost: string | null;
};
/* CWt @178071 + hue @178072-178079 —— 已知模型家族名清单与 "<家族> <数字>" 形态判定
 * （hue 另被 JMe @178091 消费，此处一并还原本体；类型谓词成立：
 *   真分支 ⟹ typeof e === "string"——e === t 字符串全等或本体的 typeof 守卫） */
const CWt = ["Fable", "Haiku", "Mythos", "Opus", "Sonnet"];
function hue(e: unknown): e is string {
  return CWt.some((t) => {
    if (e === t) return true;
    if (typeof e !== "string" || !e.startsWith(`${t} `)) return false;
    const n = e.slice(t.length + 1);
    return n !== "" && n === n.trim() && Number.isFinite(Number(n));
  });
}
/** QMe @178081-178090 —— fable payload 归一（与 KMe 结构不同，非别名）：
 *  overagesEnabled 非 boolean → undefined（dDt @282126-282140 据此取消横幅）；
 *  modelName 过 hue 门控（不过则键不存在，tPe @178126 回退 "Fable"）；
 *  balanceCents 非有限数字 → null；currency 非字符串 → null */
function QMe(e: unknown): {
  overagesEnabled: boolean;
  modelName?: string;
  balanceCents: number | null;
  currency: string | null;
} | undefined {
  const { overagesEnabled: t, modelName: n, balanceCents: i, currency: o } = e as Record<string, unknown>;
  if (typeof t !== "boolean") return undefined;
  return {
    overagesEnabled: t,
    ...(hue(n) && { modelName: n }), // 原体 @178086
    balanceCents: typeof i === "number" && Number.isFinite(i) ? i : null, // 原体 @178087
    currency: typeof o === "string" ? o : null, // 原体 @178088
  };
}
/** GD —— uuid 列表去重过滤（@3431145） */
function GD(list: unknown): string[] {
  return Array.isArray(list) ? [...new Set((list as unknown[]).filter((t) => typeof t === "string"))] : [];
}
/** APe —— refusal payload 归一（@3436730；original/fallback 非字符串 → undefined） */
const APe = ((payload: unknown) => {
  const { originalModel, fallbackModel, apiRefusalCategory, retractedMessageUuids } = (payload ?? {}) as Record<string, unknown>;
  if (typeof originalModel !== "string" || typeof fallbackModel !== "string") return;
  return {
    originalModel,
    fallbackModel,
    apiRefusalCategory: typeof apiRefusalCategory === "string" ? apiRefusalCategory : null,
    retractedMessageUuids: GD(retractedMessageUuids),
  };
}) as unknown as (payload: unknown) => {
  originalModel: string;
  fallbackModel: string;
  apiRefusalCategory: string | null;
  retractedMessageUuids: string[];
} | undefined;
/** XMe/SWt/ZMe/YMe —— 余额格式化（@3423550-3423900） */
const XMe = "Buy usage credits on claude.ai";
const SWt = new Set(["JPY", "KRW", "VND"]);
const ZMe = new Map<string, Intl.NumberFormat>();
function YMe(cents: number, currency: string | undefined): string {
  const code = (currency ?? "USD").toUpperCase();
  const amount = SWt.has(code) ? cents : cents / 100;
  let fmt = ZMe.get(code);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: code });
    } catch {
      return `$${amount.toFixed(2)}`;
    }
    ZMe.set(code, fmt);
  }
  return fmt.format(amount);
}
/** tPe —— fable 用量提示视图（@3423903） */
const tPe = ((v: unknown) => {
  const { overagesEnabled, currency } = (v ?? {}) as Record<string, unknown>;
  const balanceCents = (v as Record<string, unknown> | undefined)?.balanceCents as number | null | undefined;
  const name = ((v as Record<string, unknown>)?.modelName as string | undefined) ?? "Fable";
  const r = `${name} requires usage credits`;
  if (!overagesEnabled)
    return { title: r, body: `${name} runs on usage credits, billed separately from your plan. You don't have usage credits yet.`, primaryLabel: XMe, blocked: true };
  if (balanceCents !== null && balanceCents !== undefined && balanceCents <= 0)
    return { title: r, body: `${name} runs on usage credits — you have ${YMe(0, currency as string)} in credits.`, primaryLabel: XMe, blocked: true };
  const suffix = balanceCents !== null && balanceCents !== undefined ? ` — you have ${YMe(balanceCents, currency as string)} in credits` : ", billed separately from your plan";
  return { title: `Continue on ${name} with usage credits?`, body: `${name} runs on usage credits${suffix}. Your other models remain included in your plan.`, primaryLabel: `Continue with ${name}`, blocked: false };
}) as unknown as (v: unknown) => { title: string; body: string; primaryLabel: string; blocked: boolean };
/* ── 模型名解析链（原 TWt/IWt/oPe/_ue/Tk/Ak @3431xxx-3432xxx） ── */
const _ue = ["opus", "sonnet", "haiku", "fable"];
const oPe = ["us", "eu", "apac", "jp", "au", "us-gov", "global"];
/** TWt —— claude-<family>-<major>[-<minor>] 解析（含 legacy 版本前置形态） */
function TWt(name: string): { family: string; major: number; minor?: number; legacyVersionFirst: boolean; base: string; trailer?: string; date?: string } | null {
  let t = name.trim().toLowerCase();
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
  const m = /^claude-([a-z]+)-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?/.exec(t);
  let parsed: { family: string; major: number; minor?: number; legacyVersionFirst: boolean; base: string } | null;
  if (m) {
    const [full, family = "", majorStr = "", minorStr] = m;
    parsed = { family, major: Number(majorStr), minor: minorStr === undefined ? undefined : Number(minorStr), legacyVersionFirst: false, base: full };
  } else {
    const legacy = /^claude-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?-([a-z]+)/.exec(t);
    if (!legacy) return null;
    const [full, majorStr = "", minorStr, family] = legacy;
    parsed = { family, major: Number(majorStr), minor: minorStr === undefined ? undefined : Number(minorStr), legacyVersionFirst: true, base: full };
  }
  const rest = t.slice(parsed.base.length);
  if (rest !== "" && !/^[-@]/.test(rest)) return null;
  const out: { family: string; major: number; minor?: number; legacyVersionFirst: boolean; base: string; trailer?: string; date?: string } = { ...parsed };
  if (!IWt(rest)) out.trailer = rest;
  else {
    const date = /(?:-v\d+@|[-@])(\d{8})/.exec(rest)?.[1];
    if (date !== undefined) out.date = date;
  }
  return out;
}
/** IWt —— trailer 是否为纯版本/日期尾巴 */
function IWt(tail: string): boolean {
  return /^(?:-fast|-latest)?(?:-v\d{1,3}@\d{8}|[-@]\d{8})?(?:-v\d{1,3}(?::\d{1,3})?)?$/.test(tail);
}
/** Tk —— 含 region 前缀/路径剥离的模型解析 */
function Tk(name: string): ReturnType<typeof TWt> {
  return TWt(name);
}
/** Ak —— 家族白名单过滤 + fast 判定 */
function Ak(name: string): { family: string; version: string; fast: boolean } | undefined {
  const t = name.trim().toLowerCase();
  if (/\s/.test(t)) return;
  let n = t;
  let parsed = Tk(n);
  if (!parsed) {
    const idx = t.indexOf("claude-");
    if (idx <= 0 || /[a-z0-9]/.test(t[idx - 1] ?? "")) return;
    n = t.slice(idx);
    parsed = Tk(n);
  }
  const fastTrailer = parsed?.trailer !== undefined && /^[-@]\d{8}-fast$/.test(parsed.trailer);
  if (!parsed || (parsed.trailer !== undefined && !fastTrailer) || parsed.legacyVersionFirst || !_ue.includes(parsed.family)) return;
  return {
    family: parsed.family,
    version: parsed.minor !== undefined ? `${parsed.major}.${parsed.minor}` : `${parsed.major}`,
    fast: fastTrailer || /-fast(?![a-z0-9])/.test(n.slice(n.lastIndexOf(parsed.base) + parsed.base.length)),
  };
}
/** wPe —— 是否 opus 5.5（@3432434） */
function wPe(model: string): boolean {
  const t = model.toLowerCase().replace(/\[1m\]$/, "");
  const parsed = Ak(t);
  return parsed ? parsed.family === "opus" && parsed.version === "5.5" : t.includes("claude-opus-5-5");
}
/** bue —— 是否 fable 系（@3432578） */
function bue(model: string): boolean {
  const t = model.toLowerCase().replace(/\[1m\]$/, "");
  return t === "fable" || t.includes("claude-fable-") || t.includes("fable-v");
}
/** RPe —— 原模型文档 URL（@3436597；$Wt=opus5非5.5，jWt=fable，qWt=默认） */
const $Wt = "https://support.claude.com/en/articles/16049681";
const jWt = "https://support.claude.com/en/articles/15363606";
const qWt = "https://support.claude.com/en/articles/8106465";
const RPe = ((model: string) => {
  const t = model.toLowerCase().replace(/\[1m\]$/, "");
  if (t.includes("claude-opus-5") && !wPe(t)) return $Wt;
  return bue(t) ? jWt : qWt;
}) as unknown as (model: string) => string;
/* ── 模型显示名（原 IPe/LPe/HWt/WWt/fPe/UWt/VWt/xue/AC @3434xxx-3435xxx） ── */
/** IPe —— models 列表精确匹配 value */
function IPe(model: string, models: unknown): { value: string; displayName?: string } | undefined {
  return (models as Array<{ value: string; displayName?: string }> | undefined)?.find((m) => m.value === model);
}
/** LPe —— 按家族名回退匹配 */
function LPe(model: string, models: unknown): { value: string; displayName?: string } | undefined {
  const family = _ue.find((f) => model.includes(f));
  return family ? (models as Array<{ value: string; displayName?: string }> | undefined)?.find((m) => m.value === family) : undefined;
}
const KD = "The previous model";
const HWt = /^(?:claude-)?([a-z]+)-v(\d+)((?:-[a-z]+)*)/;
function $D(text: string, count: number): string {
  return text.repeat(Number.isFinite(count) && count > 0 ? count : 0);
}
function fPe(family: string): string {
  return family.charAt(0).toUpperCase() + family.slice(1);
}
/** WWt —— 旧式名字掩码（首段截断+星号） */
function WWt(part: string): string {
  const t = part.charAt(0).toUpperCase() + part.slice(1);
  const keep = part.length <= 3 ? 1 : 3;
  return t.length <= keep ? t : t.slice(0, keep) + $D("*", part.length - keep);
}
/** UWt —— 从模型名推导显示名（解析失败回退掩码/KD） */
function UWt(model: string): string {
  const context1m = /\[1m\]/i.test(model) ? "1M" : undefined;
  const parsed = Ak(model);
  if (parsed) return [`${fPe(parsed.family)} ${parsed.version}`, parsed.fast ? "Fast" : undefined, context1m].filter(Boolean).join(" ");
  const legacy = model.match(HWt);
  if (legacy) {
    const [, family = "", version = "", extras = ""] = legacy;
    const extraText = extras.split("-").filter((p) => p && p !== "prod").map(fPe).join(" ");
    return [`${WWt(family)} ${version}`, extraText || undefined, context1m].filter(Boolean).join(" ");
  }
  return KD;
}
const VWt = /^(?:[\d.]+|1m|fast)$/i;
/** xue —— displayName 是否为 "<family> <version tokens>" 形态 */
function xue(displayName: string, value: string): boolean {
  const parts = displayName.split(/\s+/);
  return parts[0]?.toLowerCase() === value && parts.slice(1).every((p) => VWt.test(p));
}
/** AC —— 模型显示名（@3435863） */
const AC = ((model: string, models: unknown) => {
  const exact = IPe(model, models)?.displayName;
  if (exact !== undefined) return exact;
  const derived = UWt(model);
  const fallback = LPe(model, models);
  const fallbackName = fallback?.displayName?.trim();
  if (fallback === undefined || !fallbackName) return derived;
  if (derived === KD) return fallbackName;
  return xue(fallbackName, fallback.value) ? derived : fallbackName;
}) as unknown as (model: string, models: unknown) => string;
/* ── DPe 树（@3431891-3434349）：safeguard 暂停正文逐字还原 ── */
const BWt = "this session";
/** hPe @3432732 —— 分类别首次文案（e=模型显示名，t=firstTimeOn 后缀） */
const hPe: Record<string, (e: string, t: string) => string> = {
  cyber: (e, t) =>
    `You may be seeing this for the first time${t}: ${e} is more capable and has stronger safeguards as a result, which can sometimes flag non-cybersecurity work. We're improving these safeguards to reduce the amount of incorrectly flagged messages.`,
  bio: (e, t) =>
    `You may be seeing this for the first time${t}: ${e} is more capable and has stronger safeguards as a result, which can sometimes flag biology-research-adjacent work. We're improving these safeguards to reduce the amount of incorrectly flagged messages.`,
  frontier_llm: (e, t) =>
    `You may be seeing this for the first time${t}: ${e} is more capable and has stronger safeguards as a result. We're improving these safeguards to reduce the amount of incorrectly flagged messages.`,
};
/** pPe @3433xxx —— 按家族的 safeguard 元数据（v2.1.317 仅 sonnet） */
const pPe: Record<string, { categories: string[]; recoveryAfterGeneralLead: string[]; firstTimeOn: string }> = {
  sonnet: { categories: ["cyber"], recoveryAfterGeneralLead: ["frontier_llm"], firstTimeOn: " on a Sonnet model" },
};
/** vue —— 模型家族的 safeguard 元数据（Ak 白名单失败再退 Tk 裸解析） */
function vue(model: string): (typeof pPe)[string] | undefined {
  const family = (Ak(model) ?? Tk(model))?.family;
  return family !== undefined && Object.hasOwn(pPe, family) ? pPe[family] : undefined;
}
/** zWt —— 该模型是否带 safeguard（opus5.5 或有元数据的家族） */
function zWt(model: string): boolean {
  return wPe(model) || vue(model) !== undefined;
}
/** MWt —— bio/cyber 两类有专文 */
function MWt(category: string | null): boolean {
  return category === "cyber" || category === "bio";
}
/** OWt @3431906 —— bio/cyber 专文补充句 */
const OWt: Record<string, string> = {
  bio: "Our intentionally broad safeguards allow us to deliver more capabilities faster, but can sometimes flag legitimate biology tasks.",
  cyber:
    "Our intentionally broad safeguards allow us to deliver more capabilities faster, but can sometimes flag legitimate coding and cybersecurity tasks.",
};
function FWt(model: string, category: string | null): string {
  // 调用点已由 MWt 收窄为 bio/cyber；TS 无法跨函数收窄，这里按原版直接索引
  return `${model}'s safeguards flagged this message. ${OWt[category as string]}`;
}
function PWt(model: string): string {
  return `${model}'s safeguards flagged this message. This sometimes happens with safe, normal conversations.`;
}
/** kPe @3433993 —— 分类别首次文案选择器（原模型非 fable、带 safeguard、类别在表内） */
function kPe(model: string, origModel: string, category: string | null): ((s: string) => string) | undefined {
  // 注意原版条件链里 n 即 category（typeof n==="string" 已把 null 滤掉）
  const meta = vue(origModel);
  const handler =
    model !== KD &&
    typeof category === "string" &&
    !bue(origModel) &&
    zWt(origModel) &&
    (meta === undefined || meta.categories.includes(category)) &&
    Object.hasOwn(hPe, category)
      ? hPe[category]
      : undefined;
  const firstTimeOn = meta?.firstTimeOn ?? "";
  return handler ? ((s: string) => handler(s, firstTimeOn)) : undefined;
}
/** EPe @3434262 —— 正文：类别首见文案，否则 bio/cyber 专文，否则通用文 */
function EPe(model: string, origModel: string, category: string | null): string {
  const handler = kPe(model, origModel, category);
  if (handler !== undefined) return `${model}'s safeguards flagged ${BWt}. ${handler(model)}`;
  return MWt(category) ? FWt(model, category) : PWt(model);
}
/** CPe @3433743 —— 切换/暂停模板 */
const CPe = {
  switched: (e: { fallback: string; model: string }) => `${e.fallback} is answering instead, or you can edit and retry with ${e.model}.`,
  paused: (e: { fallback: string }) => `Edit and retry, or continue with ${e.fallback}.`,
};
/** SPe @3433906 —— 是否追加 paused 提示（回退名有效且类别可恢复） */
function SPe(model: string, origModel: string, category: string | null, fallback: string): boolean {
  return (
    fallback !== KD &&
    fallback !== model &&
    (kPe(model, origModel, category) !== undefined ||
      (model !== KD && typeof category === "string" && !bue(origModel) && vue(origModel)?.recoveryAfterGeneralLead.includes(category) === true))
  );
}
/** DPe @3436995 —— refusal 正文组装 */
export const DPe = ((model: string, category: string | null, origModel: string, fallback: string) => {
  const body = EPe(model, origModel, category);
  return SPe(model, origModel, category, fallback) ? `${body} ${CPe.paused({ fallback })}` : body;
}) as unknown as (model: string, category: string | null, origModel: string, fallback: string) => string;
/** $r @3472750 —— 原版就是恒等（KV/XD/$r/DC/KPe 全是 identity 的类型别名） */
const $r = ((v: unknown) => v) as unknown as (v: unknown) => string;

/* ------------------------------------------------------------------ */
/* cDt @282052 —— auto 模式回退提示                                     */
/* ------------------------------------------------------------------ */

export function AutoModeFallbackBanner({
  session,
  request,
  openURL,
}: {
  session: SessionStore & { logEvent: (n: string, d?: Record<string, unknown>) => void };
  request: { payload: unknown; complete: (choice: string) => void };
  openURL: (u: string) => void;
}): ReactNode {
  useSignals();
  const view = useMemo(() => KMe(request.payload), [request]);
  const lastRequest = useRef<{ payload: unknown } | undefined>(undefined);
  useEffect(() => {
    if (lastRequest.current === request) return;
    lastRequest.current = request;
    session.logEvent("auto_mode_server_fallback_prompt_shown", {
      gateway_named: view.gatewayHost !== null,
    });
  }, [view, request, session]);
  // 500ms 防误触（刚弹出时按钮禁用）
  const [buttonsEnabled, setButtonsEnabled] = useState(true);
  useEffect(() => {
    setButtonsEnabled(true);
    const timer = setTimeout(() => setButtonsEnabled(false), 500);
    return () => clearTimeout(timer);
  }, [request]);
  const answer = (choice: string) => {
    session.logEvent("auto_mode_server_fallback_prompt_answered", {
      choice: $r(choice),
      gateway_named: view.gatewayHost !== null,
    });
    request.complete(choice);
  };
  const helpUrl = view.helpUrl;
  const hasContent = view.title !== "" || view.paragraphs.length > 0;
  const urlAlreadyShown = helpUrl !== null && view.paragraphs.some((p) => p.includes(helpUrl));
  return (
    <div className={rl.card} data-testid="auto-mode-server-fallback-prompt">
      {view.title !== "" ? (
        <div className={rl.header}>
          <span className={rl.title}>{view.title}</span>
        </div>
      ) : null}
      {hasContent ? null : <p className={rl.body}>{AUTO_MODE_FALLBACK_TEXT}</p>}
      {view.paragraphs.map((p, i) => (
        <Paragraph key={i} text={p} helpUrl={helpUrl} openURL={openURL} />
      ))}
      {helpUrl !== null && !urlAlreadyShown ? (
        <p className={rl.body}>
          <Ch className={rl.learnMore} href={helpUrl} openURL={openURL}>
            Learn more
          </Ch>
        </p>
      ) : null}
      <div className={rl.buttonRow}>
        <Button variant="primary" disabled={buttonsEnabled} onClick={() => answer("continue")}>
          Continue
        </Button>
        <Button disabled={buttonsEnabled} onClick={() => answer("interrupt")}>
          Stop
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* dDt @282124 —— Fable 超额确认                                        */
/* ------------------------------------------------------------------ */

export function FableOverageConsentBanner({
  session,
  request,
  openURL,
}: {
  session: SessionStore & { logEvent: (n: string, d?: Record<string, unknown>) => void };
  request: { payload: unknown; complete: (choice: string) => void; cancel: () => void };
  openURL: (u: string) => void;
}): ReactNode {
  useSignals();
  const view = useMemo(() => QMe(request.payload), [request]);
  // payload 无效时直接取消
  useEffect(() => {
    if (!view) request.cancel();
  }, [view, request]);
  const lastRequest = useRef<{ payload: unknown } | undefined>(undefined);
  useEffect(() => {
    if (!view || lastRequest.current === request) return;
    lastRequest.current = request;
    session.logEvent("fable_overage_consent_prompt_shown", {});
  }, [view, request, session]);
  if (!view) return null;
  const prompt = tPe(view);
  const handlePrimary = () => {
    if (prompt.blocked) {
      session.logEvent("fable_overage_consent_prompt_buy_opened", {});
      openURL(FABLE_USAGE_URL);
    } else {
      session.logEvent("fable_overage_consent_prompt_consented", {});
    }
    request.complete("consent");
  };
  const handleSwitch = () => {
    session.logEvent("fable_overage_consent_prompt_switched", {});
    request.complete("switch_default");
  };
  const handleDismiss = () => {
    session.logEvent("fable_overage_consent_prompt_dismissed", {});
    request.cancel();
  };
  return (
    <div className={rl.card} data-testid="fable-overage-consent-prompt">
      <div className={rl.header}>
        <span className={rl.title}>{prompt.title}</span>
        <CloseButton onClick={handleDismiss} />
      </div>
      <p className={rl.body}>
        {prompt.body}{" "}
        {/* 原体 @282171：href: nPe（购买分支 @282147 仍 openURL(P$)——两 URL 不同） */}
        <Ch className={rl.learnMore} href={nPe} openURL={openURL}>
          Learn more
        </Ch>
      </p>
      <div className={rl.buttonRow}>
        <Button variant="primary" onClick={handlePrimary}>
          {prompt.primaryLabel}
        </Button>
        <Button onClick={handleSwitch}>{SWITCH_DEFAULT_LABEL}</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* rFt @302380 —— refusal 回退提示                                      */
/* ------------------------------------------------------------------ */

export function RefusalFallbackBanner({
  session,
  request,
  openURL,
  onEditPrompt,
}: {
  session: SessionStore & { logEvent: (n: string, d?: Record<string, unknown>) => void; claudeConfig?: { value?: { models?: unknown } } };
  request: { payload: unknown; complete: (choice: string) => void; cancel: () => void };
  openURL: (u: string) => void;
  onEditPrompt: () => void;
}): ReactNode {
  useSignals();
  const view = useMemo(() => APe(request.payload), [request]);
  useEffect(() => {
    if (!view) request.cancel();
  }, [view, request]);
  const lastRequest = useRef<{ payload: unknown } | undefined>(undefined);
  useEffect(() => {
    if (!view || lastRequest.current === request) return;
    lastRequest.current = request;
    session.logEvent("refusal_fallback_prompt_shown", {});
  }, [view, request, session]);
  if (!view) return null;
  const models = session.claudeConfig?.value?.models;
  const originalName = AC(view.originalModel, models);
  const fallbackName = AC(view.fallbackModel, models);
  const handleSwitch = () => {
    session.logEvent("refusal_fallback_prompt_switched", {});
    request.complete("retry_fallback");
  };
  const handleEdit = () => {
    session.logEvent("refusal_fallback_prompt_edit_prompt", {});
    onEditPrompt();
    request.complete("edit_prompt");
  };
  const handleDismiss = () => {
    session.logEvent("refusal_fallback_prompt_dismissed", {});
    request.cancel();
  };
  return (
    <div className={rl.card} data-testid="refusal-fallback-prompt">
      <div className={rl.header}>
        <span className={rl.title}>Session paused</span>
        <CloseButton onClick={handleDismiss} />
      </div>
      <p className={rl.body}>
        {DPe(originalName, view.apiRefusalCategory, view.originalModel, fallbackName)}{" "}
        <Ch className={rl.learnMore} href={RPe(view.originalModel)} openURL={openURL}>
          Learn more
        </Ch>
      </p>
      <div className={rl.buttonRow}>
        <Button variant="primary" onClick={handleSwitch}>
          Switch to {fallbackName}
        </Button>
        <Button onClick={handleEdit}>Edit prompt and retry with {originalName}</Button>
      </div>
    </div>
  );
}

declare function useSignals(): void;
