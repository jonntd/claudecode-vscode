/**
 * components/recovered/tMt.tsx —— Account & usage 对话框(1:1 转写)。
 *
 * 原始符号(restored/webview/index.pretty.js 行号,机器提取):
 *   tMt @290336-290386  锚点本体 —— Account & usage 对话框外壳:挂载时
 *                       session.getUsage() 拉用量,onFix 包一层先关对话框
 *                       再回调,重试用计数器强制 effect 重跑。
 *                       挂载点 @297382-297392:
 *                         m(tMt, { session: t, resetTimeDisplay: i.messageTimeDisplay,
 *                           authStatus: t.config.value?.authStatus,
 *                           accountInfo: t.claudeConfig.value?.account,
 *                           onClose/onOpenURL/onFix: (He) => void KNt(t, He) })
 *   WDn @290387-290465  对话框 body(Account/Usage/归因三段;本文件完整转写
 *                       并 export —— 原版为 tMt 唯一子组件,未在丢失名单
 *                       单列,与并行转写可能重复,集成时去重)。
 *   闭包族 @290034-290686(全部本文件内联):
 *     Ir @290034-290052    costPanel CSS 模块 —— styles.ts:583 逐字一致,直接 import
 *     Jw @290053-290062    usageBar CSS 模块 —— styles.ts:906 styles8s5nuw 逐字一致,直接 import
 *     ele @290063-290089   UsageBar 用量进度条(label/utilization/resetText)
 *     Ae() @290090/290687  esbuild react 模块懒初始化调用,非组件行为,不转写
 *     Vs @290091-290113    usageAttribution CSS 模块 —— styles.ts:402 逐字一致,直接 import
 *     YNt/FDn @290114-290115  推荐阈值 10% / 归因截断 8 条
 *     XNt @290116-290123   有无归因数据(skills/agents/plugins/mcp_servers 任一非空)
 *     BDn @290124-290134   行为 key → 推荐文案(9 条,逐字)
 *     QNt @290135-290142   推荐列表(recommendations 优先,否则 ≥10% 行为映射)
 *     GNt @290143-290145   该窗口是否值得渲染
 *     JNt @290146-290272   "What's contributing to your limits usage?" 归因段
 *                         (Day/Week 切换 + 推荐列表 + Fix 按钮 + 四组归因)
 *     zDn @290273-290276   Fix 按钮文案(1→Fix this / 2→Fix both / n<t→Fix n of t / 否则 Fix all n)
 *     ZNt @290277-290282   归因段标题 h4
 *     tle @290283-290331   归因分组表(按 pct 降序取 8 条 + "… n more")
 *     HDn @290332-290334   按 pct 降序拷贝排序
 *     TTe @290335          "Account & Usage" 对话框标题
 *     UDn @290466-290477   rate_limits 是否含七个限额窗口键之一
 *     RTe @290478-290559   Session 用量段(compact/rowsClassName 参数保留:
 *                         @309960 另一调用点以 compact:!0 使用)
 *     nMt @290560-290566   全零 token 计数器(空 model_usage 文案)
 *     VDn @290567-290582  model_usage 按 canonicalModel 聚合(UC 归一标签)
 *     eMt @290583-290593  "Failed to load usage data" + Retry
 *     $Dn @290594-290635  限额进度条组(subscription max/team/null 加 Weekly Sonnet;
 *                         model_scoped 展开为 "Weekly <name>";utilization null 丢弃)
 *     my @290636-290644   Account 行(label/value 两列)
 *     jDn @290645-290672  authMethod(+3p apiProvider) → 鉴权方式文案
 *     qDn @290673-290679  订阅类型 → 标题化(含大写/空白原样返回)
 *     KDn @290680-290686  resets_at → $y 相对时间(秒;异常返回 "")
 *   跨区共享辅助(全部本文件内联,与并行转写可能重复,集成时去重):
 *     SWe @186328-186332  订阅 → usage/admin-settings 页 URL
 *     N$ @186275-186277   费用格式化($x.xx / $0.0000;S$t @186278 百分位取整)
 *     bWe @186281/vWe @186282  costBasis unknown/managed 免责文案
 *     epe @186283-186288  token 计数摘要(input/output/cache read/cache write[/web search])
 *     Jhe @186219-186254  时长格式化(<60s 秒级;天/时/分/秒进位与 hideTrailingZeros)
 *     w8 @191704-191706   authMethod !== "3p"(非第三方才显示账户字段)
 *     UC @189851-189857  模型 → "Family version[/Fast][/ (1M)]" 标签
 *                         (Aqt @189848 首字母大写;rj @189846 [1m] 后缀正则)
 *     Ak @178627-178652  模型名解析(family/version/fast;Tk @178240-178269 →
 *                         TWt @178285-178309 正则解析 + IWt @178270-178274
 *                         trailer 白名单;oPe @178239 区域子域;_ue @178607 家族白名单)
 *     ol @272913-272924  通用按钮(button_GujgUQ;UIe @272908-272912 类映射,
 *                         styles.ts 未收录,本地逐字;index.original.css 有对应规则)
 *   直接 import(真身已在他文件,行内校验逐字一致):
 *     tr @272172-272277 → Dialog(PluginsDialog.tsx:148)
 *     rc @178316 → ToolRenderersWeb.tsx:968(单复数)
 *     J9 @186265 → SkillsDialog.tsx:220(数字 compact 格式化;SkillsDialog 版
 *                  内联了 Intl.NumberFormat,行为与 hWe 缓存版一致)
 *     $y @191002 → ChatComposer.tsx:3042(相对重置时间;与 placeholders.tsx:3047
 *                  同源副本,集成时三处去重)
 *
 * hooks 语义(原 142-182):B=useState、Z=useEffect、me=Fragment、m/k=createElement
 * (react automatic runtime;JSX 渲染产物与原版两参 createElement 等价,三参
 * createElement 的 key 落到 JSX key 属性)。
 *
 * 类型说明:原版为 JS,以下类型按 webview 实际读取字段钉死(数据由 CLI
 * get_usage 响应驱动,src/bridge/cliBridgeManager.ts:4331-4346 只透传);
 * 字段缺省时与原版同样产生 undefined/NaN/不渲染,不加守卫。
 */

import { Fragment, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { costPanel as Ir, usageAttribution as Vs, styles8s5nuw as Jw } from "../../styles";
import { Dialog } from "../PluginsDialog"; // 原 tr @272172
import { rc } from "../ToolRenderersWeb";
import { J9 } from "../SkillsDialog";
import { $y } from "../ChatComposer";
import type { ComposerSession } from "../ChatComposer";

/* JSX 用大写别名(JSX 中小写开头标识符会被当作内建元素;与 gy.tsx 同法)。
 * 被别名符号均为本文件内 function 声明(提升),注释保留原压缩名。 */
export const AccountRow = my; // 原 my @290636（SessionListPanel QFn @309999 Email 行复用）
export const UsageBar = ele; // 原 ele @290063（SessionListPanel jFn @309588 用量条复用）
const UsageErrorView = eMt; // 原 eMt @290583
const RateLimitBars = $Dn; // 原 $Dn @290594
export const SessionUsageView = RTe; // 原 RTe @290478（SessionListPanel ZFn @309960 compact 复用）
const UsageAttribution = JNt; // 原 JNt @290146
const AttributionGroup = tle; // 原 tle @290283
const AttributionHeading = ZNt; // 原 ZNt @290277
const UiButton = ol; // 原 ol @272913

/* ══════════════════════════════════════════════════════════════════
 * 类型(按 webview 读取面钉死;数据由 CLI get_usage 响应驱动)
 * ══════════════════════════════════════════════════════════════════ */

/** 限额窗口(原 $Dn 读 utilization/resets_at;UDn 按键名探测) */
export interface UsageRateWindow {
  utilization: number | null;
  resets_at?: string | number | null;
}

/** model_scoped 限额(原 $Dn @290605) */
export interface UsageModelScopedWindow {
  display_name: string;
  utilization: number | null;
  resets_at?: string | number | null;
}

/** rate_limits(UDn 探测的七个窗口键 + $Dn 读取面) */
export interface UsageRateLimits {
  five_hour?: UsageRateWindow | null;
  seven_day?: UsageRateWindow | null;
  seven_day_sonnet?: UsageRateWindow | null;
  seven_day_opus?: UsageRateWindow | null;
  seven_day_oauth_apps?: UsageRateWindow | null;
  extra_usage?: UsageRateWindow | null;
  cinder_cove?: UsageRateWindow | null;
  model_scoped?: UsageModelScopedWindow[] | null;
}

/** 单模型用量(RTe/VDn/epe 读取面;nMt 字段名与之对应) */
export interface UsageModelUsageEntry {
  canonicalModel?: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  costUSD: number;
  costBasis?: string;
}

/** epe/VDn 聚合的 token 计数面(nMt 全零计数器与 UsageModelUsageEntry 均满足) */
interface UsageTokenCounters {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
}

/** session 用量(RTe 读取面) */
export interface UsageSessionData {
  total_cost_usd: number;
  total_api_duration_ms: number;
  total_duration_ms: number;
  total_lines_added: number;
  total_lines_removed: number;
  model_usage: Record<string, UsageModelUsageEntry>;
}

/** fix 行为包(JNt 读 keys 计数;onFix 透传给 KNt 读 messages) */
export interface UsageFix {
  keys: string[];
  messages: string[];
}

/** 归因条目(tle/JNt 读取面) */
export interface UsageAttributionItem {
  name: string;
  pct: number;
}

/** 推荐条目(QNt 输出形态;recommendations 直带 detail) */
export interface UsageRecommendation {
  key: string;
  pct: number;
  title: string;
  detail?: string;
}

/** 单窗口归因(JNt 的 e.day/e.week 读取面) */
export interface UsageBehaviorsWindow {
  recommendations?: UsageRecommendation[];
  behaviors: { key: string; pct: number }[];
  fix?: UsageFix | null;
  skills: UsageAttributionItem[];
  agents: UsageAttributionItem[];
  plugins: UsageAttributionItem[];
  mcp_servers: UsageAttributionItem[];
}

/** behaviors(JNt 入参;KNt 读 day.fix/week.fix) */
export interface UsageBehaviors {
  day: UsageBehaviorsWindow;
  week: UsageBehaviorsWindow;
}

/** get_usage usage 顶面(WDn 读取面) */
export interface UsageData {
  rate_limits_available?: boolean;
  rate_limits?: UsageRateLimits | null;
  session?: UsageSessionData | null;
  behaviors?: UsageBehaviors | null;
  subscription_type?: string | null;
}

/** 拉取状态(原 a;B({ status: "loading" }) 起) */
export type AccountUsageFetchState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; usage: UsageData };

/** 鉴权状态(原 n/i;读 authMethod/email/subscriptionType;
 *  与 placeholders.tsx AuthStatusInfo 同形加 email) */
export interface AccountUsageAuthStatus {
  authMethod?: string;
  email?: string;
  subscriptionType?: string;
  [k: string]: unknown;
}

/** 账户信息(原 o/i;读 email/organization/subscriptionType/apiProvider) */
export interface AccountUsageAccountInfo {
  email?: string;
  organization?: string;
  subscriptionType?: string;
  apiProvider?: string;
  [k: string]: unknown;
}

/** 时间显示配置($y 入参;与 ChatComposer/Placeholders 内部 TimeDisplay 同形) */
type TimeDisplayLike =
  | { kind: "preset"; preset: "auto" | "12-hour" | "24-hour" | "24-hour-utc"; timeZone?: string }
  | { kind: "pattern"; pattern: string; timeZone?: string };

/** WDn 入参(fetchState/onRetry 由 tMt 提供) */
export interface AccountUsageBodyProps {
  /** 拉取状态(原 e) */
  fetchState: AccountUsageFetchState;
  /** 时间显示配置(原 t;宿主 messageTimeDisplay,按 iGe 同法 unknown 透传) */
  resetTimeDisplay?: unknown;
  /** 重试回调(原 n;tMt 的 u) */
  onRetry: () => void;
  /** 鉴权状态(原 i) */
  authStatus?: AccountUsageAuthStatus | null;
  /** 账户信息(原 o) */
  accountInfo?: AccountUsageAccountInfo | null;
  /** 打开 URL(原 r;host openURL) */
  onOpenURL: (url: string) => void;
  /** 用量修复(原 s;JNt 透传 fix 包) */
  onFix?: (fix: UsageFix) => void;
}

/** tMt 入参(挂载点 @297382-297392 逐字段) */
export interface AccountUsageDialogProps {
  /** 会话对象(原 e;getUsage() 由 store.ts:1231 提供) */
  session: ComposerSession;
  /** 时间显示配置(原 t;i.messageTimeDisplay) */
  resetTimeDisplay?: unknown;
  /** 鉴权状态(原 n;t.config.value?.authStatus) */
  authStatus?: AccountUsageAuthStatus | null;
  /** 账户信息(原 i;t.claudeConfig.value?.account) */
  accountInfo?: AccountUsageAccountInfo | null;
  /** 关闭回调(原 o) */
  onClose: () => void;
  /** 打开 URL(原 r;i.openURL) */
  onOpenURL: (url: string) => void;
  /** 用量修复(原 s;先关对话框再透传 fix 包给 KNt) */
  onFix?: (fix: UsageFix) => void;
}

/* ══════════════════════════════════════════════════════════════════
 * 跨区共享辅助(逐字转写)
 * ══════════════════════════════════════════════════════════════════ */

/** w8 @191704 —— authMethod 非 3p(第三方不显示账户字段)
 *  export 供 SessionListPanel(GFn @309940)侧栏 meter 门控复用 */
export function w8(e: AccountUsageAuthStatus | null | undefined): boolean {
  return e?.authMethod !== "3p";
}

/** SWe @186328 —— 订阅 → usage 管理页(team/enterprise 走 admin-settings) */
function SWe(e: string | null | undefined): string {
  return e === "team" || e === "enterprise"
    ? "https://claude.ai/admin-settings/usage"
    : "https://claude.ai/settings/usage";
}

/** Jhe @186219 —— 时长格式化(ms → "0s"/"1.5s"/"3s"/"2h 5m 10s"/"1d 3h 0m";进位 60→60) */
function Jhe(e: number, t?: { hideTrailingZeros?: boolean; mostSignificantOnly?: boolean }): string {
  if (e < 60000) {
    if (e === 0) return "0s";
    if (e < 1) return `${(e / 1000).toFixed(1)}s`;
    return `${Math.floor(e / 1000).toString()}s`;
  }
  let n = Math.floor(e / 86400000),
    i = Math.floor((e % 86400000) / 3600000),
    o = Math.floor((e % 3600000) / 60000),
    r = Math.round((e % 60000) / 1000);
  if (r === 60) {
    r = 0;
    o++;
  }
  if (o === 60) {
    o = 0;
    i++;
  }
  if (i === 24) {
    i = 0;
    n++;
  }
  const s = t?.hideTrailingZeros;
  if (t?.mostSignificantOnly) {
    if (n > 0) return `${n}d`;
    if (i > 0) return `${i}h`;
    if (o > 0) return `${o}m`;
    return `${r}s`;
  }
  if (n > 0) {
    if (s && i === 0 && o === 0) return `${n}d`;
    if (s && o === 0) return `${n}d ${i}h`;
    return `${n}d ${i}h ${o}m`;
  }
  if (i > 0) {
    if (s && o === 0 && r === 0) return `${i}h`;
    if (s && r === 0) return `${i}h ${o}m`;
    return `${i}h ${o}m ${r}s`;
  }
  if (o > 0) {
    if (s && r === 0) return `${o}m`;
    return `${o}m ${r}s`;
  }
  return `${r}s`;
}

/** S$t @186278 —— 百分位取整 */
function S$t(e: number, t: number): number {
  return Math.round(e * t) / t;
}

/** N$ @186275 —— 费用格式化(>0.5 → 两位小数;否则 4 位) */
function N$(e: number, t = 4): string {
  return `$${e > 0.5 ? S$t(e, 100).toFixed(2) : e.toFixed(t)}`;
}

/** bWe @186281 / vWe @186282 —— costBasis 免责文案(逐字) */
const bWe = "costs may be inaccurate due to usage of unknown models";
const vWe = "at your organization's configured rates";

/** epe @186283 —— token 计数摘要(webSearchRequests > 0 才追加 web search) */
function epe(e: UsageTokenCounters): string {
  return (
    `${J9(e.inputTokens)} input, ${J9(e.outputTokens)} output, ${J9(e.cacheReadInputTokens)} cache read, ${J9(e.cacheCreationInputTokens)} cache write` +
    (e.webSearchRequests > 0 ? `, ${J9(e.webSearchRequests)} web search` : "")
  );
}

/** oPe @178239 —— anthropic 子域白名单 */
const oPe = ["us", "eu", "apac", "jp", "au", "us-gov", "global"];

/** IWt @178270 —— trailer 白名单(可无 trailer 的版本/日期后缀) */
function IWt(e: string): boolean {
  return /^(?:-fast|-latest)?(?:-v\d{1,3}@\d{8}|[-@]\d{8})?(?:-v\d{1,3}(?::\d{1,3})?)?$/.test(e);
}

/** TWt @178285 —— claude-<family>-<major>[-<minor>] / claude-<major>[-<minor>]-<family> 解析 */
function TWt(e: string): {
  family: string;
  major: number;
  minor?: number;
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
      legacyVersionFirst: false,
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
      legacyVersionFirst: true,
      base: i,
    };
  }
  return null;
}

/** Tk @178240 —— 模型名解析(剥 [1m]/路径/anthropic 子域前缀) */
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
  if (o.minor !== void 0) s.minor = o.minor;
  if (!IWt(r)) s.trailer = r;
  else {
    const a = /(?:-v\d+@|[-@])(\d{8})/.exec(r)?.[1];
    if (a !== void 0) s.date = a;
  }
  return s;
}

/** _ue @178607 —— 模型家族白名单 */
const _ue = ["opus", "sonnet", "haiku", "fable"];

/** Ak @178627 —— 模型名 → family/version/fast(找不到 claude- 前缀时回退切片重试) */
function Ak(e: string): { family: string; version: string; fast: boolean } | undefined {
  const t = e.trim().toLowerCase();
  if (/\s/.test(t)) return;
  let n = t,
    i = Tk(n);
  if (!i) {
    const r = t.indexOf("claude-");
    if (r <= 0 || /[a-z0-9]/.test(t[r - 1] ?? "")) return;
    n = t.slice(r);
    i = Tk(n);
  }
  const o = i?.trailer !== void 0 && /^[-@]\d{8}-fast$/.test(i.trailer);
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

/** Aqt @189848 —— 首字母大写 */
function Aqt(e: string): string {
  return e.charAt(0).toUpperCase() + e.slice(1);
}

/** rj @189846 —— "[1m]" 后缀(1M 上下文标记) */
const rj = /\[1m\]$/i;

/** UC @189851 —— 模型 → 展示标签("Sonnet 4.5[/Fast][/ (1M)]";解析失败原样回退) */
function UC(e: string, t: string, n: { oneMillion?: boolean } = {}): string {
  if (!e) return t;
  const i = n.oneMillion || rj.test(e),
    o = Ak(e.replace(rj, ""));
  if (!o) return t;
  return `${Aqt(o.family)} ${o.version}${o.fast ? " Fast" : ""}${i ? " (1M)" : ""}`;
}

/** UIe @272908 —— 通用按钮类映射(styles.ts 未收录,本地逐字;index.original.css 有规则)
 *  // 与其他并行转写可能重复,集成时去重 */
const UIe = {
  button: "button_GujgUQ",
  "vscode-light": "vscode-light_GujgUQ",
  primary: "primary_GujgUQ",
} as const;

/** ol @272913 —— 通用按钮(type:"button";variant primary 加 primary_GujgUQ) */
function ol({
  children: e,
  onClick: t,
  variant: n = "default",
  disabled: i,
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: "default" | "primary";
  disabled?: boolean;
}): ReactElement {
  const o = [UIe.button, n === "primary" ? UIe.primary : ""].filter(Boolean).join(" ");
  return (
    <button type="button" className={o} onClick={t} disabled={i}>
      {e}
    </button>
  );
}

/* ══════════════════════════════════════════════════════════════════
 * Account & usage 闭包族(@290034-290686)
 * ══════════════════════════════════════════════════════════════════ */

/** YNt/FDn @290114 —— 推荐阈值 10% / 归因截断 8 条 */
const YNt = 10;
const FDn = 8;

/** XNt @290116 —— 有无归因数据(四类任一非空) */
function XNt(e: UsageBehaviorsWindow): boolean {
  return (
    e.agents.length > 0 ||
    e.skills.length > 0 ||
    e.plugins.length > 0 ||
    e.mcp_servers.length > 0
  );
}

/** BDn @290124 —— 行为 key → 推荐文案(9 条,逐字) */
const BDn: Record<string, string> = {
  cache_miss: "Compact before you step away",
  long_context: "Start fresh when you switch tasks",
  subagent_heavy: "Give simple subagents a cheaper model",
  high_parallel: "Run fewer sessions at once",
  cron: "Stop sessions you no longer need",
  max_effort: "Save max effort for hard tasks",
  workflow: "Save workflows for big tasks",
  always_on_context: "See what fills your context",
  large_tool_results: "Ask for narrower reads and searches",
};

/** QNt @290135 —— 推荐列表(recommendations 优先;否则 ≥10% 行为映射,BDn 缺 key → undefined) */
function QNt(e: UsageBehaviorsWindow): UsageRecommendation[] {
  return (
    e.recommendations ??
    e.behaviors
      .filter((t) => t.pct >= YNt)
      .map((t) => ({ key: t.key, pct: Math.round(t.pct), title: BDn[t.key] }))
  );
}

/** GNt @290143 —— 该窗口是否值得渲染 */
function GNt(e: UsageBehaviorsWindow): boolean {
  return QNt(e).length > 0 || XNt(e);
}

/** zDn @290273 —— Fix 按钮文案 */
function zDn(e: number, t: number): string {
  if (e < t) return `Fix ${e} of ${t}`;
  return e === 1 ? "Fix this" : e === 2 ? "Fix both" : `Fix all ${e}`;
}

/** ZNt @290277 —— 归因段标题 h4(What’s 为 U+2019) */
function ZNt(): ReactElement {
  return <h4 className={Vs.sectionTitle}>What’s contributing to your limits usage?</h4>;
}

/** HDn @290332 —— 按 pct 降序拷贝排序 */
function HDn(e: UsageAttributionItem[]): UsageAttributionItem[] {
  return [...e].sort((t, n) => n.pct - t.pct);
}

/** tle @290283 —— 归因分组表(pct 降序取 8 条 + "… n more";行 key=name) */
function tle({
  title: e,
  items: t,
  label: n,
}: {
  title: string;
  items: UsageAttributionItem[];
  label?: (name: string) => string;
}): ReactElement | null {
  if (t.length === 0) return null;
  const i = HDn(t),
    o = i.slice(0, FDn),
    r = i.length - o.length;
  return (
    <div className={Vs.attributionGroup}>
      <div className={Vs.attributionHeaderRow}>
        <span className={Vs.attributionTitle}>{e}</span>
        <span className={Vs.attributionPct}>% of usage</span>
      </div>
      <div className={Vs.attributionList}>
        {o.map((s) => {
          const a = n ? n(s.name) : s.name;
          return (
            <div key={s.name} className={Vs.attributionRow}>
              <span className={Vs.attributionName} title={a}>
                {a}
              </span>
              <span className={Vs.attributionPct}>{[Math.round(s.pct), "%"]}</span>
            </div>
          );
        })}
        {r > 0 && <span className={Vs.attributionMore}>{["… ", r, " more"]}</span>}
      </div>
    </div>
  );
}

/** JNt @290146 —— 归因段(loading → 标题+Loading;双窗口全空 → null;
 *  Day/Week 切换 + 推荐列表 + Fix 按钮(l = n && r.fix,真值蕴含 onFix 可调)+ 四组归因) */
function JNt({
  behaviors: e,
  loading: t,
  onFix: n,
}: {
  behaviors: UsageBehaviors | null | undefined;
  loading: boolean;
  onFix?: (fix: UsageFix) => void;
}): ReactElement | null {
  const [i, o] = useState<"day" | "week">("day");
  if (t)
    return (
      <div className={Vs.section}>
        <AttributionHeading />
        <p className={Vs.loadingMessage}>Loading usage data…</p>
      </div>
    );
  if (!e) return null;
  if (!GNt(e.day) && !GNt(e.week)) return null;
  const r = e[i],
    s = QNt(r),
    a = XNt(r),
    l = n && r.fix;
  return (
    <div className={Vs.section}>
      <AttributionHeading />
      <div className={Vs.toggle} role="group" aria-label="Usage window">
        <button
          className={`${Vs.toggleButton} ${i === "day" ? Vs.toggleButtonActive : ""}`}
          aria-pressed={i === "day"}
          onClick={() => o("day")}
        >
          Day
        </button>
        <button
          className={`${Vs.toggleButton} ${i === "week" ? Vs.toggleButtonActive : ""}`}
          aria-pressed={i === "week"}
          onClick={() => o("week")}
        >
          Week
        </button>
      </div>
      <span className={Vs.caption}>Approximate · sessions on this machine only</span>
      <span className={Vs.caption}>{["Last ", i === "day" ? "24h" : "7d", " · shares overlap"]}</span>
      {s.length === 0 && !a ? (
        <span className={Vs.caption}>
          {["Nothing over ", YNt, "% in this period — try the other window."]}
        </span>
      ) : (
        <Fragment>
          {s.map((c) => (
            <div key={c.key} className={Vs.recommendation}>
              <span className={Vs.recommendationTitle}>
                {[
                  c.title,
                  c.detail && (
                    <span className={Vs.recommendationDetail}>
                      {[" ", "· ", c.detail]}
                    </span>
                  ),
                ]}
              </span>
              <span className={Vs.attributionPct}>{[c.pct, "%"]}</span>
            </div>
          ))}
          {l && (
            <div className={Vs.recommendationAction}>
              {/* l 真值蕴含 n 真值(l = n && r.fix);TS 收窄不进闭包,原版 n(l) 直调 */}
              <UiButton onClick={() => n!(l)}>{zDn(l.keys.length, s.length)}</UiButton>
            </div>
          )}
          {!a ? (
            <div className={Vs.behaviorItem}>
              <span className={Vs.attributionEmptyTitle}>
                Skills, subagents, plugins, and MCP servers
              </span>
              <span className={Vs.caption}>
                No attribution data yet · accumulates as you use Claude
              </span>
            </div>
          ) : (
            <Fragment>
              <AttributionGroup title="Skills" items={r.skills} label={(c) => `/${c}`} />
              <AttributionGroup title="Subagents" items={r.agents} />
              <AttributionGroup title="Plugins" items={r.plugins} />
              <AttributionGroup title="MCP servers" items={r.mcp_servers} />
            </Fragment>
          )}
        </Fragment>
      )}
    </div>
  );
}

/** TTe @290335 —— 对话框标题（SessionListPanel QFn View details title @309989 同值） */
export const TTe = "Account & Usage";

/** tMt @290336-290386 —— Account & usage 对话框外壳(锚点本体)
 *  effect 以 fetchCount(c)入 deps,重试时 +1 强制重拉;cancelled(原 h)防卸载后 setState */
export function tMt({
  session: e, // 原 e
  resetTimeDisplay: t, // 原 t
  authStatus: n, // 原 n
  accountInfo: i, // 原 i
  onClose: o, // 原 o
  onOpenURL: r, // 原 r
  onFix: s, // 原 s
}: AccountUsageDialogProps): ReactElement {
  const [a, l] = useState<AccountUsageFetchState>({ status: "loading" }),
    [c, d] = useState(0);
  useEffect(() => {
    let h = false;
    // getUsage 返回 CLI get_usage 响应({error?, usage?});store.ts:1231 提供该方法,
    // ComposerSession 经索引签名取到 unknown → 按 KNt(ChatComposer:3344)同法窄化
    const host = e as unknown as {
      getUsage(): Promise<{ error?: unknown; usage?: UsageData | null }>;
    };
    host.getUsage().then(
      (p) => {
        if (h) return;
        if (p.error || !p.usage) l({ status: "error" });
        else l({ status: "loaded", usage: p.usage });
      },
      () => {
        if (!h) l({ status: "error" });
      },
    );
    return () => {
      h = true;
    };
  }, [e, c]);
  function u() {
    l({ status: "loading" });
    d((h) => h + 1);
  }
  return (
    <Dialog title={TTe} onClose={o} maxWidth={400}>
      <WDn
        fetchState={a}
        resetTimeDisplay={t}
        onRetry={u}
        authStatus={n}
        accountInfo={i}
        onOpenURL={r}
        onFix={
          s &&
          ((h) => {
            o();
            s!(h); // s && 守卫蕴含可调;TS 收窄不进闭包,原版 s(h) 直调
          })
        }
      />
    </Dialog>
  );
}

/** WDn @290387-290465 —— 对话框 body(Account 段 w8 门控三行;Usage 段五态链;
 *  claudeai 加 Manage usage 链接;归因段按 loaded+w8 送 behaviors)
 *  // 与并行转写可能重复,集成时去重 */
export function WDn({
  fetchState: e, // 原 e
  resetTimeDisplay: t, // 原 t
  onRetry: n, // 原 n
  authStatus: i, // 原 i
  accountInfo: o, // 原 o
  onOpenURL: r, // 原 r
  onFix: s, // 原 s
}: AccountUsageBodyProps): ReactElement {
  const a = w8(i),
    l = a ? o?.email || i?.email : void 0,
    c = a ? o?.organization : void 0,
    d = a ? o?.subscriptionType || i?.subscriptionType : void 0;
  return (
    <div className={Ir.container}>
      <div className={Ir.section}>
        <h4 className={Ir.sectionTitle}>Account</h4>
        <div className={Ir.accountInfo}>
          <AccountRow label="Auth method" value={jDn(i?.authMethod, o?.apiProvider)} />
          {l && <AccountRow label="Email" value={l} />}
          {c && <AccountRow label="Organization" value={c} />}
          {d && <AccountRow label="Plan" value={qDn(d)} />}
        </div>
      </div>
      <div className={Ir.section}>
        <h4 className={Ir.sectionTitle}>Usage</h4>
        {e.status === "error" ? (
          <UsageErrorView onRetry={n} />
        ) : e.status === "loading" ? (
          <p className={Ir.unavailableMessage}>Loading usage data…</p>
        ) : e.usage.rate_limits_available && a ? (
          UDn(e.usage.rate_limits) ? (
            <RateLimitBars usage={e.usage} resetTimeDisplay={t} />
          ) : (
            <UsageErrorView onRetry={n} />
          )
        ) : e.usage.session &&
          (i?.authMethod === "3p" ||
            ((i?.authMethod === "api-key" || i?.authMethod === "console") &&
              !e.usage.behaviors &&
              !e.usage.subscription_type)) ? (
          <SessionUsageView session={e.usage.session} />
        ) : (
          <p className={Ir.unavailableMessage}>
            Plan limits aren't available for this login method.
          </p>
        )}
        {i?.authMethod === "claudeai" && (
          <button
            className={Ir.manageLink}
            onClick={() => {
              r(SWe(d));
            }}
          >
            Manage usage on claude.ai
          </button>
        )}
      </div>
      <UsageAttribution
        behaviors={e.status === "loaded" && a ? e.usage.behaviors : null}
        loading={e.status === "loading"}
        onFix={s}
      />
    </div>
  );
}

/** UDn @290466 —— rate_limits 是否含任一限额窗口键 */
function UDn(e: UsageRateLimits | null | undefined): boolean {
  if (!e) return false;
  return (
    "five_hour" in e ||
    "seven_day" in e ||
    "seven_day_sonnet" in e ||
    "seven_day_opus" in e ||
    "seven_day_oauth_apps" in e ||
    "extra_usage" in e ||
    "cinder_cove" in e
  );
}

/** RTe @290478 —— Session 用量段(compact @309960 另一调用点以 true 使用;
 *  costBasis unknown/managed 汇总免责;model_usage 空 → nMt 全零文案) */
function RTe({
  session: e, // 原 e
  compact: t = false, // 原 t
  rowsClassName: n, // 原 n
}: {
  session: UsageSessionData;
  compact?: boolean;
  rowsClassName?: string;
}): ReactElement {
  const i = VDn(e.model_usage),
    o = Object.values(e.model_usage),
    r = [
      o.some((s) => s.costBasis === "unknown") && bWe,
      o.some((s) => s.costBasis === "managed") && vWe,
    ].filter((s) => typeof s === "string");
  return (
    <div className={Ir.sessionUsage}>
      <h5 className={Ir.subsectionTitle}>Session</h5>
      <div className={n ? `${Ir.accountInfo} ${n}` : Ir.accountInfo}>
        <AccountRow
          label="Total cost"
          value={
            r.length > 0 ? (
              <Fragment>
                {N$(e.total_cost_usd)}{" "}
                <span className={Ir.sessionNote}>{["(", r.join("; "), ")"]}</span>
              </Fragment>
            ) : (
              N$(e.total_cost_usd)
            )
          }
        />
        <AccountRow label="Total duration (API)" value={Jhe(e.total_api_duration_ms)} />
        <AccountRow label="Total duration (wall)" value={Jhe(e.total_duration_ms)} />
        <AccountRow
          label="Total code changes"
          value={`${e.total_lines_added} ${rc(e.total_lines_added, "line")} added, ${e.total_lines_removed} ${rc(e.total_lines_removed, "line")} removed`}
        />
      </div>
      {t ? null : (
        <div className={Ir.modelUsage}>
          <span className={Ir.accountLabel}>Usage by model</span>
          {i.length === 0 ? (
            <span className={Ir.modelUsageDetail}>{epe(nMt)}</span>
          ) : (
            i.map((s) => (
              <div key={s.label} className={Ir.modelUsageRow}>
                <span className={Ir.accountValue}>{s.label}</span>
                <span className={Ir.modelUsageDetail}>
                  {[epe(s), " (", N$(s.costUSD), ")"]}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** nMt @290560 —— 全零 token 计数器(空 model_usage 的占位条目) */
const nMt = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
  webSearchRequests: 0,
};

/** VDn @290567 —— model_usage 按 canonicalModel(缺省用键名)聚合,UC 归一标签 */
function VDn(e: Record<string, UsageModelUsageEntry>): UsageAggregatedModelUsage[] {
  const t = new Map<string, UsageAggregatedModelUsage>();
  for (const [n, i] of Object.entries(e)) {
    const o = i.canonicalModel ?? n,
      r = UC(o, o);
    let s = t.get(r);
    if (!s) {
      s = { label: r, ...nMt, costUSD: 0 };
      t.set(r, s);
    }
    s.inputTokens += i.inputTokens;
    s.outputTokens += i.outputTokens;
    s.cacheReadInputTokens += i.cacheReadInputTokens;
    s.cacheCreationInputTokens += i.cacheCreationInputTokens;
    s.webSearchRequests += i.webSearchRequests;
    s.costUSD += i.costUSD;
  }
  return [...t.values()];
}

/** 聚合行(VDn 输出;nMt 五字段 + label/costUSD) */
interface UsageAggregatedModelUsage {
  label: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  costUSD: number;
}

/** eMt @290583 —— "Failed to load usage data" + Retry */
function eMt({ onRetry: e }: { onRetry: () => void }): ReactElement {
  return (
    <Fragment>
      <p className={Ir.unavailableMessage}>Failed to load usage data</p>
      <button className={Ir.retryButton} onClick={e}>
        Retry
      </button>
    </Fragment>
  );
}

/** KDn @290680 —— resets_at → $y 相对时间(秒);异常返回 "" */
function KDn(e: string | number, t: unknown, n: boolean): string {
  try {
    return $y(new Date(e).getTime() / 1000, t as TimeDisplayLike | undefined, n);
  } catch {
    return "";
  }
}

/** $Dn @290594 —— 限额进度条组(subscription max/team/null 追加 Weekly Sonnet;
 *  model_scoped 展开 "Weekly <display_name>";utilization null 丢弃;
 *  五小时窗口不显示"天"位:showDay = window !== n.five_hour) */
function $Dn({
  usage: e, // 原 e
  resetTimeDisplay: t, // 原 t
}: {
  usage: UsageData;
  resetTimeDisplay?: unknown;
}): ReactElement | null {
  const n = e.rate_limits;
  if (!n) return null;
  const i =
      e.subscription_type === "max" ||
      e.subscription_type === "team" ||
      e.subscription_type === null,
    o = [
      { label: "Session (5hr)", window: n.five_hour },
      { label: "Weekly (7 day)", window: n.seven_day },
      ...(i ? [{ label: "Weekly Sonnet", window: n.seven_day_sonnet }] : []),
      ...(n.model_scoped ?? []).map((r) => ({
        label: `Weekly ${r.display_name}`,
        window: { utilization: r.utilization, resets_at: r.resets_at },
      })),
    ].flatMap(({ label: r, window: s }) => {
      if (!s || s.utilization === null) return [];
      return [
        {
          label: r,
          utilization: s.utilization,
          resetsAt: s.resets_at ?? void 0,
          showDay: s !== n.five_hour,
        },
      ];
    });
  if (o.length === 0) return null;
  return (
    <div className={Ir.usageBars}>
      {o.map((r) => (
        <UsageBar
          key={r.label}
          label={r.label}
          utilization={r.utilization}
          resetText={r.resetsAt ? KDn(r.resetsAt, t, r.showDay) : void 0}
        />
      ))}
    </div>
  );
}

/** my @290636 —— Account 行(label/value 两列;value 可为字符串或 Fragment) */
function my({ label: e, value: t }: { label: string; value: ReactNode }): ReactElement {
  return (
    <div className={Ir.accountRow}>
      <span className={Ir.accountLabel}>{e}</span>
      <span className={Ir.accountValue}>{t}</span>
    </div>
  );
}

/** jDn @290645 —— authMethod(+3p apiProvider) → 鉴权方式文案 */
function jDn(e: string | undefined, t: string | undefined): string {
  switch (e) {
    case "claudeai":
    case "claudeai-skip-login":
      return "Claude AI";
    case "console":
      return "Anthropic Console";
    case "api-key":
      return "API Key";
    case "3p":
      switch (t) {
        case "bedrock":
          return "Amazon Bedrock";
        case "vertex":
          return "Google Vertex AI";
        case "foundry":
          return "Microsoft Foundry";
        case "gateway":
          return "Cloud gateway";
        default:
          return "Third Party";
      }
    case "not-specified":
      return "Not Specified";
    default:
      return "Not authenticated";
  }
}

/** qDn @290673 —— 订阅类型 → 标题化(含大写/空白原样返回;snake_case → Title Case) */
function qDn(e: string): string {
  if (/[A-Z\s]/.test(e)) return e;
  return e
    .split("_")
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
    .join(" ");
}

/** ele @290063 —— 用量进度条(0-100 夹取;≥80 用高水位填充;
 *  resetText 真值才渲染 "Resets <n>";填充类名后缀空格原样保留) */
function ele({
  label: e,
  utilization: t,
  resetText: n,
}: {
  label: string;
  utilization: number;
  resetText: string | undefined;
}): ReactElement {
  const i = Math.min(100, Math.max(0, t)),
    o = i >= 80;
  return (
    <div className={Jw.usageBarContainer}>
      <div className={Jw.usageBarHeader}>
        <span className={Jw.usageLabel}>{e}</span>
        <span className={Jw.usagePercent}>{[Math.floor(i), "%"]}</span>
      </div>
      <div className={Jw.usageTrack}>
        <div
          className={`${Jw.usageFill} ${o ? Jw.usageFillHigh : ""}`}
          style={{ width: `${i}%` }}
        />
      </div>
      {n && <span className={Jw.resetText}>{["Resets ", n]}</span>}
    </div>
  );
}
