/**
 * ChatAreaParts —— ChatArea 的 15 个小件（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   LDt @283882  错误横幅（errorBanner；PPe/FPe 分类器；文案 KRn/GRn/ZRn/IDt）
 *   lTt @274813  AWS 认证横幅（j7=ULYGFA）
 *   BTt @275360  权限卡插件头（_A 插件列表，内部占位）
 *   kRt @277293  engine 滚动同步（watchHeldPlaces）
 *   gAt @280191  engine abovePrompt 层（骨架——engine surface 子系统，
 *                内部 pf/uy/n0/SA/ITn 等以 pc 占位注明行号；平时不激活）
 *   xAt @280636  engine AskUserQuestion 卡（同上骨架）
 *   Iae @280006  engine dock/inline 标签容器（同上骨架）
 *   sAt @279340  上下文用量对话框（tr 壳 + cTn 渲染器占位 @279391）
 *   uAt @279766  备选书签面板（o4/a4/vTn 占位——书签主路径在 lFt）
 *   lFt @302740  Bookmarks 面板（lk 每分钟 tick + BIe/HIt/WIt/qOn 占位）
 *   NAt @281072  主动建议芯片（Dae=oQHzFQ）
 *   WAt @281214  终端偏好横幅（HW=Z3DrKA；aa 链接 + 关闭 SVG）
 *   zAt @281127  启动公告条（Ha=BrnsCQ + MAt/OAt/PAt + FAt 信号）
 *   RAt @280878  auto 模式通知（LAt/qTn/TAt/EAt/ZTn/YTn/IAt 常量原文）
 *   AAt @280920  auto 默认建议（KTn/GTn + setPermissionMode requireVerdict）
 *
 * 共享：aa @266002（onAction 链接）、oTe @283869（查看输出日志）、
 *       G_ @254982（排障链接）、Ch @266013（外链）、Lc（CloseButton，
 *       ./ModalDiffDialog 导出）、Ic（./ContentBlock 导出 IC）。
 * hooks 语义：G=useRef B=useState Z=useEffect ut/At=useMemo ni=useLayoutEffect
 *           Dt=useSignals lk=useState(tick) m/k=createElement me=Fragment
 */

import { useEngineSite, type SiteHandlers } from "./engineSite";
import { StoreSignal } from "../store";

const m = createElement;
const k = m; // 原版 k=createElement 双别名
const me = Fragment;
import { EngineTreeView } from "./EngineTreeView";
import type { EngineTreeNode } from "../engineTree";
import { Fragment, createElement, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  chatLayout as BtBase,
  abovePrompt as $i,
  stylesHKVJBw as ss,
  styles7xV4vA as xaFull,
  stylesTgmhTA as Bu,
  stylesUCAeZQ as bm,
  stylesCGNcsg as a0,
} from "../styles";
import { Dialog } from "./placeholders";
import { IC as Markdown } from "./ContentBlock";
import { CloseButton, IconButton } from "./ModalDiffDialog";
import { Button } from "./SmallComponents";

/** errorBanner/errorMessage/errorDismiss 已在 chatLayout（styles.ts:101-103，
 *  原 Bt 模块实有此三键，渲染 @283895/@283898/@283938）——本 cast 为历史_optional
 *  标注残留，仅编译期放宽、运行时零影响（2026-11-19 修正注释：原「无此系键」
 *  说法与 styles.ts 实测不符） */
const Bt = BtBase as typeof BtBase & {
  errorBanner?: string;
  errorMessage?: string;
  errorDismiss?: string;
  spinnerRow?: string;
  spinner?: string;
};

/* 通用小件（原体还原） */

/** G_ @254982 —— 排障链接 */
function TroubleshootingLink(): ReactNode {
  return (
    <a style={{ color: "inherit" }} href="https://code.claude.com/docs/en/vs-code#troubleshooting">
      Troubleshooting resources
    </a>
  );
}

/** aa @266002 —— onAction 链接（Mb 阻止默认） */
function ActionLink({
  onAction,
  className,
  style,
  children,
}: {
  onAction: () => void;
  className?: string;
  style?: React.CSSProperties;
  children?: ReactNode;
}): ReactNode {
  return (
    <a
      href="#"
      className={className}
      style={style}
      onClick={(e) => {
        e.preventDefault();
        onAction();
      }}
    >
      {children}
    </a>
  );
}

/** oTe @283869 —— 查看输出日志 */
function ViewOutputLogs({ context }: { context: HostContextLite }): ReactNode {
  return (
    <ActionLink
      style={{ color: "inherit", cursor: "pointer", textDecoration: "underline" }}
      onAction={() => (context as unknown as { openOutputPanel: () => void }).openOutputPanel()}
    >
      View output logs
    </ActionLink>
  );
}

/** Nm @190244 —— 外链 URL 校验：http/https 合法则原样返回入参，否则 undefined（round 19 还原） */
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

/** Ch @266013 —— 外链（Nm 规整）：校验失败惰性渲染 span（无 href/onClick），合法时 a 原样透传（round 19 对齐原体） */
export function ExternalLink({
  href,
  openURL,
  className,
  children,
}: {
  href: string;
  openURL: (u: string) => void;
  className?: string;
  children?: ReactNode;
}): ReactNode {
  const validated = Nm(href);
  /* 原体 @266014：if (!o) return m("span", { className: n, children: i }); —— 惰性 span，无 href 无 onClick */
  if (!validated) return <span className={className}>{children}</span>;
  /* 原体 @266015-266022：m("a", { href: o, className: n, onClick: (r) => { (Mb(r), t(o)) }, children: i }) */
  return (
    <a
      href={validated}
      className={className}
      onClick={(e) => {
        e.preventDefault(); // Mb @266001 前半
        e.stopPropagation(); // Mb @266001 后半
        openURL(validated);
      }}
    >
      {children}
    </a>
  );
}

/* 占位工厂：已全部还原（引擎深层 10 件 + 带内结构），保留注释索引：
 *   _A@275324/n0@275364/K7@275351、gAt@280201（band@280258/toasts@280270/
 *   ITn@280324/ETn@280116/Iae@280006/SA@279717/gTn@279619）、xAt@280636、
 *   cTn@279391、vTn@279775、qOn@302768 —— 各见对应小节。
 * pf@277009/uy@276700 引擎树运行时为骨架桩（>200 行闭包深链，见其注释）。 */

interface HostContextLite {
  openURL: (u: string) => void;
  host: string;
  platform?: string;
  [k: string]: unknown;
}

/* ================================================================== */
/* LDt @283882 —— 错误横幅                                              */
/* ================================================================== */

/** 文案（@283877-283881 原文） */
const SAVED_HISTORY_MISSING =
  "Couldn't load this conversation's saved history, so it can't be continued.";
const START_NEW_CONVERSATION = "Start a new conversation";
const SIGN_IN_AGAIN = "Sign in again";
const RETRY = "Retry";
const ACTION_STYLE: React.CSSProperties = {
  color: "inherit",
  cursor: "pointer",
  textDecoration: "underline",
};

/** Cue @3437871 —— "Claude Code returned an error result: " 前缀（可带 "Error: "） */
const RESULT_ERROR_PREFIX = /^(?:Error: )?Claude Code returned an error result: /;
/** GWt @3437871 —— 进程退出前缀（stderr 后续按行检查） */
const EXIT_PREFIX = /^(?:Error: )?Claude Code process exited with code \d+\. stderr: /;
/** NPe —— 会话记录不存在 */
const NO_CONVERSATION = "No conversation found with session ID:";
/** MPe —— 会话恢复失败 */
const RESUME_FAILED = "Failed to resume session";

/**
 * PPe @3437871 —— 启动失败分类：从错误文本剥离前缀后逐行判定
 *   （子进程 stderr 里出现 "No conversation found…" → not_found；"Failed to resume session" → load_failed）
 */
const PPe = ((error: unknown): "not_found" | "load_failed" | undefined => {
  if (typeof error !== "string" || error === "") return undefined;
  const resultHit = RESULT_ERROR_PREFIX.exec(error);
  const exitHit = resultHit === null ? EXIT_PREFIX.exec(error) : null;
  const lines = resultHit
    ? [error.slice(resultHit[0].length)]
    : exitHit
      ? error.slice(exitHit[0].length).split("\n")
      : [];
  if (lines.some((line) => line.startsWith(NO_CONVERSATION))) return "not_found";
  if (lines.some((line) => line.startsWith(RESUME_FAILED))) return "load_failed";
  return undefined;
}) as unknown as (error: unknown) => "not_found" | "load_failed" | undefined;

/** FPe @3438318 —— 组织配置失败原因 → 文案动作（refused → 登录；unavailable → 重试） */
const FPe = ((reason: unknown): "sign_in" | "retry" | undefined => {
  switch (reason) {
    case "org_config_refused":
      return "sign_in";
    case "org_config_required_unavailable":
      return "retry";
    default:
      return undefined;
  }
}) as unknown as (reason: unknown) => "sign_in" | "retry" | undefined;

/** BPe @3438501 —— 去掉 "Claude Code returned an error result: " 前缀 */
const BPe = ((error: unknown): string => (typeof error === "string" ? error.replace(RESULT_ERROR_PREFIX, "") : "")) as unknown as (
  error: unknown,
) => string;

export function ErrorBanner(props: {
  error: unknown;
  startupFailureReason: unknown;
  context: HostContextLite;
  onRetryLoad?: () => void;
  onStartNewConversation: () => void;
  onSignInAgain?: () => void;
  onRestart: () => void;
  onDismiss: () => void;
}): ReactNode {
  const { error, startupFailureReason, context, onRetryLoad, onStartNewConversation, onSignInAgain, onRestart, onDismiss } = props;
  const notFound = PPe(error);
  const classified = FPe(startupFailureReason);
  return (
    <div className={Bt.errorBanner}>
      <div className={Bt.errorMessage}>
        {notFound === "not_found" ? SAVED_HISTORY_MISSING : classified !== undefined ? BPe(error) : (error as string)}
        <br />
        {onRetryLoad && (
          <>
            <ActionLink style={ACTION_STYLE} onAction={onRetryLoad}>
              {RETRY}
            </ActionLink>
            {" · "}
          </>
        )}
        {notFound && (
          <>
            <ActionLink style={ACTION_STYLE} onAction={onStartNewConversation}>
              {START_NEW_CONVERSATION}
            </ActionLink>
            {" · "}
          </>
        )}
        {classified === "sign_in" && onSignInAgain && (
          <>
            <ActionLink style={ACTION_STYLE} onAction={onSignInAgain}>
              {SIGN_IN_AGAIN}
            </ActionLink>
            {" · "}
          </>
        )}
        {classified === "retry" && !onRetryLoad && (
          <>
            <ActionLink style={ACTION_STYLE} onAction={onRestart}>
              {RETRY}
            </ActionLink>
            {" · "}
          </>
        )}
        <ViewOutputLogs context={context} />
        {" · "}
        <TroubleshootingLink />
      </div>
      <button className={Bt.errorDismiss} onClick={onDismiss} aria-label="Dismiss error">
        ×
      </button>
    </div>
  );
}

/* ================================================================== */
/* lTt @274813 —— AWS 认证横幅（j7=ULYGFA）                              */
/* ================================================================== */

const j7 = {
  container: "container_ULYGFA",
  header: "header_ULYGFA",
  title: "title_ULYGFA",
  spinner: "spinner_ULYGFA",
  output: "output_ULYGFA",
  error: "error_ULYGFA",
} as const;

export function AwsAuthBanner({ output, error }: { output: unknown; error?: unknown }): ReactNode {
  const list = Array.isArray(output) ? (output as string[]) : [];
  const joined = list.join("\n\n");
  return (
    <div className={j7.container}>
      <div className={j7.header}>
        <div className={j7.spinner} />
        <div className={j7.title}>Authenticating...</div>
      </div>
      {list.length > 0 && (
        <div className={j7.output}>
          <Markdown content={joined} context={undefined} />
        </div>
      )}
      {typeof error === "string" && error.length > 0 && (
        <div className={j7.error}>
          {error}
          <br />
          <TroubleshootingLink />
        </div>
      )}
    </div>
  );
}

/** FTt @275351-275359 —— 权限容器属性器：plugin===undefined → {}（调用点
 *  @305110-305116 的 spread 紧跟 className，spread 空对象即保留容器原类名）；
 *  否则 {role:"group","aria-label":Ig(lW(plugin)),className:`${t??""} ${$i.marked} ${$i.askMark}`}
 *  ——spread 覆盖 className，类名模板顺序 ${t} ${marked} ${askMark} 逐字（$i=abovePrompt）。
 *  export 供 ChatArea（原 _Ft 调用点 @305113）与语义钉死测试。 */
export function FTt(plugin: unknown, t: string | undefined): Record<string, unknown> {
  return plugin === undefined
    ? {}
    : {
        role: "group",
        "aria-label": Ig(lW(plugin)),
        className: `${t ?? ""} ${$i.marked} ${$i.askMark}`,
      };
}

/* ================================================================== */
/* BTt @275360 —— 权限卡插件头（插件署名子系统全量还原）                  */
/* ================================================================== */

/** La @178328 —— UTF-16 感知截断（代理对不劈半；RWt 规整孤立代理项） */
function La(value: string, limit: number): string {
  if (limit <= 0) return "";
  if (value.length <= limit) return value;
  let head = value.slice(0, limit);
  const tail = head.charCodeAt(limit - 1);
  const safe = tail >= 55296 && tail <= 56319 ? head.slice(0, -1) : head;
  return RWt(safe);
}
/** RWt —— 经 Buffer/分块往返规整孤立代理项（原体 RWt/AWt） */
function RWt(e: string): string {
  if (typeof globalThis.Buffer < "u") return globalThis.Buffer.from(e, "utf16le").toString("utf16le");
  return AWt(e);
}
function AWt(e: string): string {
  const out: string[] = [];
  for (let i = 0; i < e.length; i += 8192) {
    const end = Math.min(i + 8192, e.length);
    const chunk = new Uint16Array(end - i);
    for (let s = i; s < end; s++) chunk[s - i] = e.charCodeAt(s);
    out.push(String.fromCharCode(...chunk));
  }
  return out.join("");
}

/** BQt/zQt —— ZWJ 与 VS16（Gy 的豁免码点） */
const BQt = 8205;
const zQt = 65039;

/** t4 @191197 —— 不可见/控制字符判定（全量表 1:1） */
function t4(e: number): boolean {
  if (e < 160) return (e < 32 && e !== 9 && e !== 10) || e >= 127;
  if (e < 8192)
    return (
      e === 173 ||
      e === 847 ||
      e === 1564 ||
      e === 4447 ||
      e === 4448 ||
      e === 6068 ||
      e === 6069 ||
      (e >= 6155 && e <= 6159)
    );
  if (e < 65536)
    return (
      (e >= 8203 && e <= 8207) ||
      (e >= 8232 && e <= 8238) ||
      (e >= 8288 && e <= 8303) ||
      e === 12644 ||
      (e >= 65024 && e <= 65039) ||
      e === 65279 ||
      e === 65440 ||
      (e >= 65520 && e <= 65531)
    );
  return (
    e === 69759 ||
    (e >= 78896 && e <= 78911) ||
    e === 94180 ||
    (e >= 113824 && e <= 113827) ||
    (e >= 119155 && e <= 119162) ||
    (e >= 917504 && e <= 921599)
  );
}

/** Gy @194434 —— 清洗不可见字符后按列宽截断（超宽落 …） */
export function Gy(value: string, limit: number): string { // 原 Gy @194434（bAt 复用）
  const head = La(value, limit * 4);
  let out = "";
  for (const ch of head.replace(/\s+/g, " ").trim()) {
    const code = ch.codePointAt(0);
    const exempt = code === BQt || code === zQt;
    out +=
      code !== undefined && t4(code) && !exempt
        ? `\\u${code.toString(16).toUpperCase().padStart(4, "0")}`
        : ch;
  }
  return out.length > limit ? `${La(out, limit - 1)}…` : out;
}

/** kQt/EQt —— 插件名截断列宽 / 未命名兜底（@193646-193647） */
const kQt = 64;
const EQt = "unnamed";

/** KN @194445 —— 插件名清洗（Gy 64 列 || "unnamed"） */
function KN(plugin: unknown): string {
  return Gy(typeof plugin === "string" ? plugin : "", kQt) || EQt;
}

/** kIe @270211 —— 插件署名短语序列（"a plugin"/"the X and Y plugins"）；
 *  连接词序列 ", "/" and "/", and "/" plugin"/" plugins" 原样（export 供测试） */
export function kIe(plugins: string[]): Array<string | { name: string }> {
  if (plugins.length === 0) return ["a plugin"];
  const parts: Array<string | { name: string }> = ["the "];
  for (const [index, name] of plugins.entries()) {
    const joiner =
      index < plugins.length - 2
        ? ", "
        : index === plugins.length - 2
          ? " and "
          : plugins.length === 1
            ? " plugin"
            : " plugins";
    parts.push({ name: KN(name) }, joiner);
  }
  return parts;
}
/** aW @270227 —— 署名短语拼接（export 供测试） */
export function aW(plugins: string[]): string {
  return kIe(plugins)
    .map((part) => (typeof part === "string" ? part : part.name))
    .join("");
}
/** Ig @270230 —— "From the X plugin" 完整署名（export 供 FTt/测试） */
export function Ig(plugins: string[], lead = "From"): string {
  return `${lead} ${aW(plugins)}`;
}
/** lW @270233 —— 单插件名 → 列表（空串 → 空列表；export 供测试） */
export function lW(plugin: unknown): string[] {
  return plugin === "" ? [] : [String(plugin)];
}

/** _A @275324 —— 插件署名行（From/Edited 两种形态） */
function PluginMark({
  plugins,
  lead = "From",
}: {
  plugins: string[];
  lead?: string;
}): ReactNode {
  return (
    <div
      className={lead === "From" ? $i.mark : $i.edited}
      aria-hidden={lead === "From" ? true : undefined}
      data-engine-mark=""
    >
      {`${lead} `}
      {kIe(plugins).map((part, index) =>
        index % 2 === 1 ? (
          <bdi key={index}>{typeof part === "string" ? part : part.name}</bdi>
        ) : (
          (typeof part === "string" ? part : part.name)
        ),
      )}
    </div>
  );
}

/** n0 @275364 —— 插件标记容器（marked/unmarked + aria group） */
function PluginList({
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
      {...(unmarked || isNamedOutside
        ? {}
        : { role: "group", "aria-label": Ig(plugins ?? []) })}
    >
      {unmarked ? null : <PluginMark plugins={plugins ?? []} />}
      {children}
    </div>
  );
}

/** K7 @275351 —— "a/the X plugin" 徽标（toast/status/tabs 共用） */
export function PluginBadge({ plugin }: { plugin: string | undefined }): ReactNode { // 原 K7 @275335-275350（bAt 复用）
  // 1:1：外层 Fragment 含 span 之后一个尾随空格文本节点（@275349）——
  // 徽标间/徽标与标签间以空格分隔（bAt label 拼接路径渲染 "X plugin Forging…"）
  return k(me, {
    children: [
      k("span", {
        className: $i.plugin,
        children: [
          plugin === undefined ? "a" : m("bdi", { className: $i.pluginName, children: KN(plugin) }),
          " plugin",
        ],
      }),
      " ",
    ],
  });
}

export function PermissionPluginHeader({ plugin }: { plugin: unknown }): ReactNode {
  // 原 BTt @275360-275362 —— e===void 0 → null；否则 m(_A,{plugins:lW(e)})：
  // 单层 mark_mLbNFw 署名行（PluginMark/_A，aria-hidden+data-engine-mark），
  // 非 n0(marked/unmarked 包裹)形态——n0 六个调用点均非单插件形态
  if (plugin === undefined) return null;
  return <PluginMark plugins={lW(plugin)} />;
}

/* ================================================================== */
/* kRt @277293 —— engine 滚动同步（全量）                                */
/* ================================================================== */

export function EngineScrollSync({
  store,
  scrollerRef,
}: {
  store: unknown;
  scrollerRef: unknown;
}): ReactNode {
  const elRef = scrollerRef as React.RefObject<HTMLElement | null> | null;
  const storeBox = store as { watchHeldPlaces?: (el: unknown) => () => void } | null | undefined;
  useEffect(() => {
    const el = elRef?.current;
    // 原版 kRt @5389224：`e.watchHeldPlaces(n)` —— 必须以方法调用走对象，
    // 解构下来 this 会丢（engineSurface.watchHeldPlaces 内部读 this.watchHeldPlacesIn）。
    if (el === null || el === undefined || storeBox === null || storeBox === undefined) return;
    if (storeBox.watchHeldPlaces === undefined) return;
    return storeBox.watchHeldPlaces(el);
  }, [storeBox, elRef]);
  return null;
}

/* ================================================================== */
/* 引擎面板子系统（gAt/ITn/ETn/Iae/SA/resize 全量；pf/uy 运行时骨架）     */
/* ================================================================== */

/** 引擎站点编排（原 pf @5384627，真身见 ./engineSite）+ 树渲染（原 uy @5379147，见 ./EngineTreeView）。
 *  面板/站点两侧共用同一份实现：Pane 直连、AbovePrompt 与问题树带固定/实测视口。 */
const pf = useEngineSite as unknown as (args: {
  store: unknown;
  component: string;
  instanceId: string;
  props: unknown;
  viewport?: { columns: number; rows: number; isFullscreen?: boolean } | undefined;
  distance?: () => number;
  onOpenUrl: (u: string) => void;
  owner?: string;
}) => {
  tree: EngineTreeNode | null;
  drawnBy: string[] | undefined;
  handlers: SiteHandlers;
};
/** uy 的 JSX 别名（大驼峰才能当组件用） */
const Uy = EngineTreeView;

/* —— 终端单元测量（@279927-279976 原体） —— */
const yTn = 20;
const xTn = 4;
const pAt = ["0", "─"];
const wTn = 0.5;

/** G5 @279928 —— 安全 parseFloat */
function G5(value: string | null | undefined): number {
  const n = Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : 0;
}
/** hAt @279933 —— 像素 → 终端格数 */
function hAt(pixels: number, cell: number): number {
  return Math.floor((pixels - wTn) / Math.max(1, cell));
}
/** CTn @279936 —— 用 cellProbe 探针测列/行 */
function CTn(
  el: HTMLElement,
  probe: HTMLElement,
  room: HTMLElement,
): { columns: number; rows: number } {
  const cellRect = probe.getBoundingClientRect();
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  const innerWidth =
    el.offsetWidth -
    G5(style?.borderLeftWidth) -
    G5(style?.borderRightWidth) -
    G5(style?.paddingLeft) -
    G5(style?.paddingRight) -
    (room.offsetWidth - room.clientWidth);
  const innerHeight =
    el.offsetHeight -
    G5(style?.borderTopWidth) -
    G5(style?.borderBottomWidth) -
    G5(style?.paddingTop) -
    G5(style?.paddingBottom);
  return {
    columns: Math.max(yTn, hAt(innerWidth, cellRect.width)),
    rows: Math.max(xTn, hAt(innerHeight, cellRect.height / pAt.length)),
  };
}
/** STn @279961 —— 尺寸未变则复用旧引用（避免多余渲染） */
function STn<T extends { columns: number; rows: number }>(prev: T | undefined, next: T): T {
  return prev?.columns === next.columns && prev.rows === next.rows ? prev : next;
}
/** PW @279964 —— useTerminalCellProbe：挂 cellProbe 探针 + ResizeObserver */
function PW(el: HTMLElement | null): { columns: number; rows: number } | undefined {
  const [size, setSize] = useState<{ columns: number; rows: number } | undefined>(undefined);
  useEffect(() => {
    if (!el) return;
    const probe = el.ownerDocument.createElement("div");
    const room = el.ownerDocument.createElement("div");
    probe.className = ss.cellProbe ?? "";
    probe.textContent = pAt.join("\n");
    room.className = ss.cellProbeRoom ?? "";
    room.append(probe);
    el.prepend(room);
    const measure = () => setSize((prev) => STn(prev, CTn(el, probe, room)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(probe);
    return () => {
      observer.disconnect();
      room.remove();
    };
  }, [el]);
  return size;
}

/** kTn @279974 —— dock 面板最大行数；fAt @279975 —— 宽屏断点 */
const kTn = 12;
const fAt = "(min-width: 800px)";
/** BLe @279976 —— useWideScreen（800px 媒体查询） */
function BLe(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(fAt).matches);
  useEffect(() => {
    const mq = window.matchMedia(fAt);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return wide;
}

/* —— 面板尺寸存储（r4/nKe/iKe/rq/oKe/tKe/eKe @193004-193032 原体） —— */
const nq = 200;
const iq = 140;
const oq = 0.7;
const Zqe = 4000;
/** eKe @193009 —— 夹紧到 [min, max(container*ratio)] */
function eKe(size: number, min: number, containerSize: number): number {
  const max = Math.max(min, Math.floor(containerSize * oq));
  return Math.round(Math.min(max, Math.max(min, size)));
}
/** tKe @193015 —— 面板尺寸夹紧（200/140..4000） */
function tKe(size: { width?: unknown; height?: unknown }): { width?: number; height?: number } {
  const out: { width?: number; height?: number } = {};
  if (size && typeof size.width === "number" && Number.isFinite(size.width))
    out.width = Math.round(Math.min(Zqe, Math.max(nq, size.width)));
  if (size && typeof size.height === "number" && Number.isFinite(size.height))
    out.height = Math.round(Math.min(Zqe, Math.max(iq, size.height)));
  return out;
}
/** r4 —— 面板尺寸 signal（Le 最小等价；正式运行时由 @preact/signals 提供） */
const r4: { value: { width?: number; height?: number } } = { value: {} };
/** nKe @193021 —— 面板尺寸 signal 读取 */
function nKe(): typeof r4 {
  return r4;
}
/** iKe @193024 —— 写入并夹紧 */
function iKe(size: { width?: number; height?: number }): void {
  r4.value = tKe({ ...r4.value, ...size });
}
/** rq @193027 —— 持久化面板尺寸（uv 宿主存储未接时跳过） */
function rq(): void {
  (globalThis as { uv?: { savePanelSize?: (s: unknown) => void } }).uv?.savePanelSize?.(r4.value);
}
/** oKe @193031 —— 删除某轴尺寸（双击复位） */
function oKe(axis: "width" | "height"): void {
  const { [axis]: _drop, ...rest } = r4.value;
  r4.value = rest;
  rq();
}

/** cAt @279597 —— 窄屏断点；dAt @279607 —— 键盘步进（px） */
const cAt = "(max-width: 500px)";
const dAt = 16;
/** mTn @279601 —— useNarrowScreen（500px 媒体查询；stacked 布局） */
function mTn(): boolean {
  const [stacked, setStacked] = useState(() => window.matchMedia(cAt).matches);
  useEffect(() => {
    const mq = window.matchMedia(cAt);
    const onChange = (e: MediaQueryListEvent) => setStacked(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return stacked;
}

/** gTn @279619 —— 面板拖拽/键盘 resize 手柄（pointer capture + aria separator） */
function ResizeHandle({
  panelRef,
  stacked,
  label,
}: {
  panelRef: React.RefObject<HTMLElement | null>;
  stacked: boolean;
  label: string;
}): ReactNode {
  const [resizing, setResizing] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    vertical: boolean;
    min: number;
    startPos: number;
    startSize: number;
    containerSize: number;
    moved: boolean;
  } | null>(null);
  const lastSaveRef = useRef(0);
  const min = stacked ? iq : nq;
  const [value, setValue] = useState<{ size: number; max: number } | null>(null);
  function measure() {
    const panel = panelRef.current;
    const container = panel?.parentElement;
    if (!panel || !container) return null;
    return stacked
      ? { size: panel.offsetHeight, containerSize: container.offsetHeight }
      : { size: panel.offsetWidth, containerSize: container.offsetWidth };
  }
  useEffect(() => {
    const panel = panelRef.current;
    const container = panel?.parentElement;
    if (!panel || !container) return;
    function update() {
      const m = measure();
      if (m) setValue({ size: m.size, max: Math.max(min, Math.floor(m.containerSize * oq)) });
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(panel);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stacked, min]);
  function apply(startSize: number, containerSize: number, vertical: boolean, minValue: number) {
    const next = eKe(startSize, minValue, containerSize);
    iKe(vertical ? { height: next } : { width: next });
  }
  function endDrag(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    dragRef.current = null;
    setResizing(false);
    if (drag.moved) {
      lastSaveRef.current = Date.now();
      rq();
    }
  }
  return (
    <div
      className={`${Bu.resizeHandle} ${resizing ? Bu.resizing : ""}`}
      role="separator"
      tabIndex={0}
      aria-orientation={stacked ? "horizontal" : "vertical"}
      aria-label={label}
      aria-valuemin={min}
      aria-valuenow={value?.size}
      aria-valuemax={value?.max}
      onPointerDown={(e) => {
        if (dragRef.current) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const m = measure();
        if (!m) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          pointerId: e.pointerId,
          vertical: stacked,
          min,
          startPos: stacked ? e.clientY : e.clientX,
          startSize: m.size,
          containerSize: m.containerSize,
          moved: false,
        };
        setResizing(true);
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        if (!drag || e.pointerId !== drag.pointerId) return;
        const pos = drag.vertical ? e.clientY : e.clientX;
        if (Math.abs(drag.startPos - pos) > 4) drag.moved = true;
        if (!drag.moved) return;
        apply(drag.startSize + (drag.startPos - pos), drag.containerSize, drag.vertical, drag.min);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => {
        if (Date.now() - lastSaveRef.current < 500) return;
        oKe(stacked ? "height" : "width");
      }}
      onKeyDown={(e) => {
        const dec = stacked ? "ArrowUp" : "ArrowLeft";
        const inc = stacked ? "ArrowDown" : "ArrowRight";
        if (e.key !== dec && e.key !== inc) return;
        e.preventDefault();
        const m = measure();
        if (!m) return;
        const delta = e.key === dec ? dAt : -dAt;
        apply(m.size + delta, m.containerSize, stacked, min);
        rq();
      }}
    />
  );
}

/** CA @279712 —— 面板布局上下文（stacked + 当前轴用户尺寸） */
function CA(): { stacked: boolean; userSize: number | undefined } {
  const stacked = mTn();
  const size = nKe().value;
  return { stacked, userSize: stacked ? size.height : size.width };
}

/** Z_ @255554 —— 文档焦点判定 */
function Z_(): boolean {
  return document.hasFocus();
}
/** LW @276969 —— IME 组合中判定 */
function LW(e: { isComposing: boolean; keyCode: number }): boolean {
  return e.isComposing || e.keyCode === 229;
}
/** xLn @276968 —— 不触发 noteInput 的修饰键 */
const xLn = new Set(["Shift", "Control", "Alt", "Meta"]);
/** SRt @276992 —— 目标是否位于引擎自有（data-engine-own）节点内 */
function SRt(e: { target: EventTarget | null; currentTarget: EventTarget | null }): boolean {
  const own = e.target instanceof HTMLElement ? e.target.closest("[data-engine-own]") : null;
  return own !== null && e.currentTarget !== null && (e.currentTarget as Node).contains(own);
}
/** wLe @276973 —— 引擎区键盘分流（Escape 拦截持卡；其余交给 noteInput） */
function wLe(
  store: EngineStoreLite,
  e: { key: string; isComposing: boolean; keyCode: number; preventDefault: () => void },
  note: () => void,
): void {
  if (e.key === "Escape") {
    if (!LW(e) && store.isHoldingCards()) e.preventDefault();
  } else if (!xLn.has(e.key)) note();
}
/** Yw @276977 —— 键入捕获 props（把输入记回引擎；t=true 即提示输入） */
function Yw(store: EngineStoreLite, isPrompt: boolean): {
  onKeyDownCapture: (e: React.KeyboardEvent) => void;
  onInputCapture: (e: React.FormEvent) => void;
} {
  return {
    onKeyDownCapture: (n) => {
      if (SRt(n))
        return;
      wLe(
        store,
        {
          key: n.key,
          isComposing: n.nativeEvent.isComposing,
          keyCode: n.keyCode,
          preventDefault: () => n.preventDefault(),
        },
        () => store.noteInput(isPrompt),
      );
    },
    onInputCapture: (n) => {
      if (SRt(n)) return;
      store.noteInput(isPrompt);
      void n;
    },
  };
}

/** 引擎 store 的面板/输入面（宽松形状；真实实现由 engineSurface 提供） */
interface EngineStoreLite {
  available: { value: boolean };
  toasts: { value: Array<{ id: string; text: string; plugin: string | undefined }> };
  statuses: { value: Array<{ plugin: string; text: string }> };
  roster: { value: { panes: EnginePaneLite[]; shownId?: string; focusedId?: string; focusRequestedId?: string | null } | null };
  isHoldingCards: () => boolean;
  noteInput: (isPrompt: boolean) => void;
  noteKeyOnPage: () => void;
  dismissToast: (id: string) => void;
  resize: (v: { columns: number; rows: number; isFullscreen: boolean }) => void;
  paneAction: (action: "show" | "close" | "focus", id: string | null) => Promise<void> | void;
  composerText: () => string | undefined;
  setComposer: (v: unknown) => void;
  [k: string]: unknown;
}
/** 引擎面板 roster 项（宽松形状） */
interface EnginePaneLite {
  id: string;
  title: string;
  plugin: string;
  closeOnEscape?: boolean;
  backgroundColor?: string;
}

/** ETn @280116 —— 引擎面板体（inline/dock 共用；pf Pane 站点 + 聚焦转发） */
function EnginePaneBody({
  store,
  pane,
  isFocused,
  isFocusRequested,
  mayTakeFocus,
  isDocked,
  onOpenUrl,
}: {
  store: EngineStoreLite;
  pane: EnginePaneLite;
  isFocused: boolean;
  isFocusRequested: boolean;
  mayTakeFocus: boolean;
  isDocked: boolean;
  onOpenUrl: (u: string) => void;
}): ReactNode {
  const background = hRt(pane.backgroundColor);
  const bg = background === "transparent" ? undefined : background;
  const [bodyRef, setBodyRef] = useState<HTMLDivElement | null>(null);
  const measured = PW(bodyRef);
  const viewport =
    measured === undefined || isDocked ? measured : { ...measured, rows: kTn };
  const {
    tree,
    drawnBy,
    handlers,
  } = pf({
    store,
    component: "Pane",
    instanceId: pane.id,
    props: {
      title: pane.title,
      isFocused,
      bodyColumns: viewport?.columns ?? 0,
      placement: isDocked ? "dock" : "inline",
      scroll: { offset: 0, bodyRows: viewport?.rows ?? 0 },
      view: {},
    },
    viewport: viewport === undefined ? undefined : { ...viewport, isFullscreen: isDocked },
    onOpenUrl,
    owner: pane.plugin,
  });
  // 聚焦请求转发：可取焦且 composer 为空 → 面板获焦；否则引擎侧失焦
  useEffect(() => {
    if (!isFocusRequested || bodyRef === null) return;
    const composer = store.composerText();
    if (mayTakeFocus && Z_() && (composer === undefined || composer === ""))
      void (store.paneAction("focus", pane.id), bodyRef.focus());
    else void store.paneAction("focus", null);
  }, [isFocusRequested, mayTakeFocus, bodyRef, store, pane.id]);
  return (
    <div
      ref={setBodyRef}
      className={$i.paneBody}
      style={{ background: bg }}
      tabIndex={-1}
      role="group"
      aria-label={pane.title}
      data-engine-site="Pane"
      data-engine-pane={pane.id}
      {...(isDocked ? Yw(store, false) : {})}
      onFocus={() => {
        if (!isFocused && !isFocusRequested) void store.paneAction("focus", pane.id);
      }}
      onBlur={(e) => {
        const related = e.relatedTarget;
        if (!(related instanceof Node && e.currentTarget.contains(related)) && isFocused)
          void store.paneAction("focus", null);
      }}
    >
      <PluginList plugins={(drawnBy ?? []).filter((p) => p !== pane.plugin)}>
        {tree === null ? null : <Uy tree={tree} {...handlers} />}
      </PluginList>
    </div>
  );
}

/** hRt @276572 —— 面板背景色规整（hex/rgb → rgb()；var(--app-)/transparent 直通） */
function hRt(color: string | undefined): string | undefined {
  const t = color === "transparent" ? color : EW(color);
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(t ?? "");
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(t ?? "");
  const fn = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(t ?? "");
  const rgb = short
    ? short.slice(1).map((h) => Number.parseInt(h + h, 16))
    : long
      ? long.slice(1).map((h) => Number.parseInt(h, 16))
      : fn?.slice(1).map((h) => Math.min(255, Number(h)));
  return t === "transparent" || t?.startsWith("var(--app-")
    ? t
    : rgb === undefined
      ? undefined
      : `rgb(${rgb.join(", ")})`;
}
/** EW —— 任意输入规整为 CSS 颜色字符串（hRt 前置；非字符串 → undefined） */
function EW(color: unknown): string | undefined {
  return typeof color === "string" && color !== "" ? color : undefined;
}

/** Fse @271838 —— 引擎面板图标（puzzle 形） */
function PaneIcon({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path d="M11.25 5.337c0-.355-.186-.676-.401-.959a1.647 1.647 0 0 1-.349-1.003c0-1.036 1.007-1.875 2.25-1.875S15 2.34 15 3.375c0 .369-.128.713-.349 1.003-.215.283-.401.604-.401.959 0 .332.278.598.61.578 1.91-.114 3.79-.342 5.632-.676a.75.75 0 0 1 .878.645 49.17 49.17 0 0 1 .376 5.452.657.657 0 0 1-.66.664c-.354 0-.675-.186-.958-.401a1.647 1.647 0 0 0-1.003-.349c-1.035 0-1.875 1.007-1.875 2.25s.84 2.25 1.875 2.25c.369 0 .713-.128 1.003-.349.283-.215.604-.401.959-.401.31 0 .557.262.534.571a48.774 48.774 0 0 1-.595 4.845.75.75 0 0 1-.61.61c-1.82.317-3.673.533-5.555.642a.58.58 0 0 1-.611-.581c0-.355.186-.676.401-.959.221-.29.349-.634.349-1.003 0-1.035-1.007-1.875-2.25-1.875s-2.25.84-2.25 1.875c0 .369.128.713.349 1.003.215.283.401.604.401.959a.641.641 0 0 1-.658.643 49.118 49.118 0 0 1-4.708-.36.75.75 0 0 1-.645-.878c.293-1.614.504-3.257.629-4.924A.53.53 0 0 0 5.337 15c-.355 0-.676.186-.959.401-.29.221-.634.349-1.003.349-1.036 0-1.875-1.007-1.875-2.25s.84-2.25 1.875-2.25c.369 0 .713.128 1.003.349.283.215.604.401.959.401a.656.656 0 0 0 .659-.663 47.703 47.703 0 0 0-.31-4.82.75.75 0 0 1 .83-.832c1.343.155 2.703.254 4.077.294a.64.64 0 0 0 .657-.642Z" />
    </svg>
  );
}

/** SA @279717 —— 引擎 dock 面板框架（header + resize 手柄 + Esc 关闭） */
function EngineDockFrame({
  icon,
  title,
  resizeLabel,
  headerActions,
  onClose,
  onEscape,
  children,
  fill,
  stacked,
  userSize,
}: {
  icon: ReactNode;
  title: string;
  resizeLabel: string;
  headerActions?: ReactNode;
  onClose: () => void;
  onEscape?: () => void;
  children?: ReactNode;
  fill?: string;
  stacked: boolean;
  userSize: number | undefined;
}): ReactNode {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const minSize = stacked ? iq : nq;
  return (
    <div
      ref={panelRef}
      className={Bu.panel}
      data-pane-fill={fill === undefined ? undefined : ""}
      onKeyDown={
        onEscape &&
        ((e) => {
          if (e.key === "Escape" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault();
            onEscape();
          }
        })
      }
      style={{
        backgroundColor: fill,
        ...(userSize != null && { flexBasis: `clamp(${minSize}px, ${userSize}px, ${oq * 100}%)` }),
      }}
    >
      <ResizeHandle panelRef={panelRef} stacked={stacked} label={resizeLabel} />
      <div className={Bu.header}>
        {icon}
        <span className={Bu.title}>{title}</span>
        {headerActions}
        <CloseButton onClick={onClose} />
      </div>
      {children}
    </div>
  );
}

/** Iae @280006 —— dock/inline 面板容器（tablist + shown 面板体） */
function EnginePaneContainer({
  store,
  placement,
  isIdle,
  onOpenUrl,
}: {
  store: EngineStoreLite;
  placement: "dock" | "inline";
  isIdle: boolean;
  onOpenUrl: (u: string) => void;
}): ReactNode {
  useSignals();
  const matchesPlacement = BLe() === (placement === "dock");
  const roster = store.available.value && matchesPlacement ? store.roster.value : null;
  const shown = roster?.panes.find((p) => p.id === roster.shownId) ?? roster?.panes[0];
  const focusRequested = roster?.focusRequestedId != null && roster.focusRequestedId !== shown?.id;
  useEffect(() => {
    if (focusRequested) void store.paneAction("focus", null);
  }, [focusRequested, store]);
  if (roster === null || shown === undefined) return null;
  const tabs =
    roster.panes.length > 1 ? (
      <div
        className={$i.tabs}
        role="tablist"
        {...(placement === "dock" ? Yw(store, false) : {})}
      >
        {roster.panes.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={p.id === shown.id}
            className={p.id === shown.id ? `${$i.tab} ${$i.tabShown}` : $i.tab}
            aria-label={p.title}
            title={Ig([p.plugin])}
            onClick={() => void store.paneAction("show", p.id)}
          >
            {p.title}
            {p.plugin !== shown.plugin ? (
              <span className={$i.paneOwner}>
                <PluginBadge plugin={p.plugin} />
              </span>
            ) : null}
          </button>
        ))}
      </div>
    ) : undefined;
  const body = (
    <EnginePaneBody
      store={store}
      pane={shown}
      isFocused={roster.focusedId === shown.id}
      isFocusRequested={roster.focusRequestedId === shown.id}
      mayTakeFocus={isIdle}
      isDocked={placement === "dock"}
      onOpenUrl={onOpenUrl}
    />
  );
  const close = () => void store.paneAction("close", shown.id);
  // inline：自带头部（图标 + 标题 + 关闭）；dock：交给 SA 框架
  if (placement === "inline")
    return (
      <div
        className={$i.inlinePane}
        data-engine-panes="inline"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !LW(e.nativeEvent)) {
            e.stopPropagation();
            if (shown.closeOnEscape === true) void store.paneAction("close", shown.id);
            else void store.paneAction("focus", null);
          }
        }}
      >
        <PluginList plugins={[shown.plugin]} className={$i.paneMark}>
          <div className={$i.inlinePaneHeader}>
            <PaneIcon className={$i.icon} />
            {tabs ?? <span className={$i.inlinePaneTitle}>{shown.title}</span>}
            <CloseButton onClick={close} />
          </div>
          {body}
        </PluginList>
      </div>
    );
  const fill = shown.backgroundColor === "transparent" ? "transparent" : undefined;
  return (
    <EngineDockFrame
      icon={<PaneIcon className={$i.icon} />}
      title={shown.title}
      resizeLabel="Resize plugin pane"
      headerActions={tabs}
      fill={fill}
      onClose={close}
      onEscape={() =>
        void (shown.closeOnEscape === true
          ? store.paneAction("close", shown.id)
          : store.paneAction("focus", null))
      }
      stacked={CA().stacked}
      userSize={CA().userSize}
    >
      <PluginList plugins={[shown.plugin]} className={$i.paneMark}>
        {body}
      </PluginList>
    </EngineDockFrame>
  );
}

/** ITn @280324 —— AbovePrompt 引擎站点（建议区行内面板；pf/uy 桩下恒为 null） */
function EnginePaneTabs({
  store,
  isWorking,
  viewport,
  onLeave,
  onOpenUrl,
}: {
  store: EngineStoreLite;
  isWorking: boolean;
  viewport?: { columns: number; rows: number; isFullscreen?: boolean };
  onLeave: () => void;
  onOpenUrl: (u: string) => void;
}): ReactNode {
  const { tree, drawnBy, handlers } = pf({
    store,
    component: "AbovePrompt",
    instanceId: "above-prompt",
    props: {
      hasSurvey: false,
      isWorking,
      maxRows: zLe,
      bodyColumns: viewport?.columns ?? 0,
      scroll: { offset: 0, bodyRows: zLe },
      view: {},
    },
    viewport,
    onOpenUrl,
  });
  if (tree === null) return null;
  const band = (
    <div
      className={$i.band}
      data-engine-site="AbovePrompt"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !LW(e.nativeEvent)) {
          e.stopPropagation();
          onLeave();
        }
      }}
    >
      <Uy tree={tree} {...handlers} />
    </div>
  );
  return <PluginList plugins={drawnBy}>{band}</PluginList>;
}

/** zLe @280198 —— abovePrompt 最大行数 */
const zLe = 12;

/** EngineToasts @280270 —— toast 列表（K7 徽章 + Lc 关闭） */
function EngineToasts({ store }: { store: EngineStoreLite }): ReactNode {
  return (
    <>
      {store.toasts.value.map((toast) => (
        <div key={toast.id} className={$i.toast} role="status" data-engine-toast="">
          <span className={$i.toastText}>
            <PluginBadge plugin={toast.plugin} />
            {toast.text}
          </span>
          <CloseButton onClick={() => store.dismissToast(toast.id)} />
        </div>
      ))}
    </>
  );
}

/** gAt @280201 —— abovePrompt 层（测量/键盘/composer 委托 + 带内布局） */
export function EngineAbovePrompt(props: {
  store: unknown;
  isWorking: boolean;
  isIdle: boolean;
  givesWay: boolean;
  keepsHeight: boolean;
  isComposerShown: boolean;
  composer: React.RefObject<unknown>;
  onOpenUrl: (u: string) => void;
}): ReactNode {
  useSignals();
  const { store: storeUnknown, isWorking, isIdle, givesWay, keepsHeight, isComposerShown, composer, onOpenUrl } = props;
  const store = storeUnknown as EngineStoreLite;
  const [band, setBand] = useState<HTMLDivElement | null>(null);
  const [room, setRoom] = useState<HTMLDivElement | null>(null);
  const available = store.available.value;
  const probe = PW(room);
  const bodyProbe = PW(available ? document.body : null);
  const fullscreen = BLe();
  const columns = probe?.columns;
  const rows = bodyProbe?.rows;
  // 视口测量齐备 → 通知引擎重排
  useEffect(() => {
    if (columns !== undefined && rows !== undefined)
      store.resize({ columns, rows, isFullscreen: fullscreen });
  }, [store, columns, rows, fullscreen]);
  // 引擎区键盘分流（document 级捕获）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target === document.body || e.target === document.documentElement)
        wLe(store, e, () => store.noteKeyOnPage());
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [store]);
  // keepsHeight → 冻结当前带高（布局让位时保持稳定）
  const [fixedHeight, setFixedHeight] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    setFixedHeight(keepsHeight && band !== null ? band.getBoundingClientRect().height : undefined);
  }, [keepsHeight, band]);
  // composer 可写性镜像 + IME 组合窗（原 gAt w/C ref + 双监听）
  const composerShownRef = useRef(isComposerShown);
  composerShownRef.current = isComposerShown;
  const composingRef = useRef(false);
  useEffect(() => {
    if (!available) return;
    const onStart = (e: CompositionEvent) => {
      if (e.target === document.body || e.target === document.documentElement) composingRef.current = true;
    };
    const onEnd = () => {
      composingRef.current = false;
    };
    const onFocusIn = () => {
      composingRef.current = false;
    };
    document.addEventListener("compositionstart", onStart, true);
    document.addEventListener("compositionend", onEnd, true);
    document.addEventListener("focusin", onFocusIn, true);
    return () => {
      document.removeEventListener("compositionstart", onStart, true);
      document.removeEventListener("compositionend", onEnd, true);
      document.removeEventListener("focusin", onFocusIn, true);
    };
  }, [available]);
  // composer 委托：draft 读写交给插件面板（setComposer 生命周期随挂载）
  // 原体 @280256-280260 的三个回调**每次调用现读 s.current**。还原版把它们绑在 effect
  // 首跑的快照上,而 deps [store, composer] 都是稳定引用 → effect 只跑一次,快照永不刷新:
  // composer 未挂载/事后卸载时插件面板侧委托永远坏掉(isWritable 谎报可写、write 静默丢字、
  // read 恒返回空草稿)。另外实参声明域含 null(useRef<X|null>(null)),而守卫写的是
  // !== undefined → 对 null 为真。
  useEffect(() => {
    const live = () => composer.current as
      | { readDraft?: () => unknown; isWritable?: () => boolean; fillFromPlugin?: (v: unknown) => void }
      | null
      | undefined;
    store.setComposer({
      read: () => live()?.readDraft?.() ?? { text: "", cursor: 0 },
      isWritable: () => composerShownRef.current && live() != null && !composingRef.current,
      write: (v: unknown) => live()?.fillFromPlugin?.(v),
    });
    return () => store.setComposer(undefined);
  }, [store, composer]);
  if (!available) return null;
  return (
    <div
      ref={setBand}
      className={givesWay ? `${$i.abovePrompt} ${$i.givesWay}` : $i.abovePrompt}
      data-engine-surface="above-prompt"
      data-gives-way={givesWay ? "" : undefined}
      style={fixedHeight === undefined ? undefined : { height: fixedHeight, maxHeight: fixedHeight }}
      {...Yw(store, true)}
    >
      {/* EngineAbovePromptBand @280258 —— 带内子结构 */}
      <div ref={setRoom} className={`${$i.band} ${$i.bandRoom}`} />
      <EngineToasts store={store} />
      <EnginePaneContainer store={store} placement="inline" isIdle={isIdle} onOpenUrl={onOpenUrl} />
      <EnginePaneTabs
        store={store}
        isWorking={isWorking}
        viewport={
          probe === undefined
            ? undefined
            : { columns: probe.columns, rows: zLe, isFullscreen: fullscreen }
        }
        onLeave={() => (composer.current as { focus?: () => void } | undefined)?.focus?.()}
        onOpenUrl={onOpenUrl}
      />
      {store.statuses.value.length > 0 && (
        <div className={$i.statusLines} data-engine-status="">
          {store.statuses.value.map((status) => (
            <div
              key={status.plugin}
              className={$i.statusLine}
              title={`${status.plugin} plugin: ${status.text}`}
            >
              <PluginBadge plugin={status.plugin} />
              {status.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** xAt @280636 —— AskUserQuestion 引擎卡（问题树容器） */
export function EngineAskUserCard(props: {
  store: unknown;
  toolUseId: string;
  inputs: unknown;
  onOpenUrl: (u: string) => void;
}): ReactNode {
  useSignals();
  const inputObj = (props.inputs ?? {}) as { questions?: unknown };
  const questions = Array.isArray(inputObj.questions) ? inputObj.questions : [];
  // 问题树本体（pf/uy 桩下恒为 null）
  return (
    <EngineAskUserTree
      store={props.store as EngineStoreLite}
      toolUseId={props.toolUseId}
      questions={questions}
      onOpenUrl={props.onOpenUrl}
    />
  );
}

/** xAt 树体 @280640 —— pf AskUserQuestion + n0(questionMark) 包裹 */
function EngineAskUserTree({
  store,
  toolUseId,
  questions,
  onOpenUrl,
}: {
  store: EngineStoreLite;
  toolUseId: string;
  questions: unknown[];
  onOpenUrl: (u: string) => void;
}): ReactNode {
  const { tree, drawnBy, handlers } = pf({
    store,
    component: "AskUserQuestion",
    instanceId: toolUseId,
    props: { tool: "AskUserQuestion", questions },
    viewport: { columns: 60, rows: 20 },
    onOpenUrl,
  });
  if (tree === null) return null;
  return (
    <PluginList plugins={drawnBy} className={$i.questionMark}>
      <div className={$i.question} data-engine-site="AskUserQuestion">
        <Uy tree={tree} {...handlers} />
      </div>
    </PluginList>
  );
}

/** Wfe @193638 —— AskUserQuestion 固定视口（columns 60 × rows 20） */
const Wfe = { columns: 60, rows: 20 };

/** Iae 对外包装（原 Iae 由 gAt dock 分支调用；保留 dock 语义） */
export function EngineDockTabs(props: {
  store: unknown;
  placement: "dock" | "inline";
  isIdle: boolean;
  onOpenUrl: (u: string) => void;
}): ReactNode {
  useSignals();
  return (
    <EnginePaneContainer
      store={props.store as EngineStoreLite}
      placement={props.placement}
      isIdle={props.isIdle}
      onOpenUrl={props.onOpenUrl}
    />
  );
}

/* ================================================================== */
/* sAt @279340 —— 上下文用量对话框（cTn 渲染器全量还原）                  */
/* ================================================================== */

/** xa @279318 —— 用量样式模块（7xV4vA，20 类；styles.ts 全量收录） */
const xa = xaFull;

/** 用量条目（cTn 输入形状） */
interface UsageCategory {
  name: string;
  tokens: number;
  isDeferred?: boolean;
}
interface UsageMemoryFile {
  path: string;
  tokens: number;
}
interface UsageAgent {
  agentType: string;
  tokens: number;
}
interface ContextUsage {
  model: string;
  totalTokens: number;
  rawMaxTokens: number;
  percentage: number;
  categories: UsageCategory[];
  memoryFiles: UsageMemoryFile[];
  agents: UsageAgent[];
}

/** iAt @279368 —— 图表色序列（--app-chart-1..8 循环） */
const iAt = [
  "var(--app-chart-1)",
  "var(--app-chart-2)",
  "var(--app-chart-3)",
  "var(--app-chart-4)",
  "var(--app-chart-5)",
  "var(--app-chart-6)",
  "var(--app-chart-7)",
  "var(--app-chart-8)",
];
/** oAt @279377 —— 第 i 段颜色（模循环） */
function oAt(index: number): string {
  return iAt[index % iAt.length];
}

/** cTn @279391 —— 上下文用量渲染器（用量条 + 分类表 + 明细两节） */
function ContextUsageView({ usage }: { usage: ContextUsage }): ReactNode {
  const visible = usage.categories.filter((c) => c.tokens > 0 && !c.isDeferred);
  const nonFree = visible.filter((c) => c.name !== "Free space");
  const memoryFiles = [...usage.memoryFiles].sort((a, b) => b.tokens - a.tokens).slice(0, 5);
  const agents = [...usage.agents].sort((a, b) => b.tokens - a.tokens).slice(0, 5);
  return (
    <>
      <div className={xa.section}>
        <div className={xa.header}>
          <div>{usage.model}</div>
          <div>
            {Fb(usage.totalTokens)}
            {" /"}
            {" "}
            {Fb(usage.rawMaxTokens)}
            {" tokens ("}
            {usage.percentage}
            {"%)"}
          </div>
        </div>
        <div className={xa.usageTrack}>
          {nonFree.map((category, index) => (
            <div
              key={index}
              className={xa.usageSegment}
              style={{
                backgroundColor: oAt(visible.indexOf(category)),
                width: `${(category.tokens / usage.rawMaxTokens) * 100}%`,
              }}
              title={`${category.name}: ${Fb(category.tokens)}`}
            />
          ))}
        </div>
      </div>
      <div className={xa.categoryList}>
        <div className={xa.categoryHeader}>
          <span className={xa.categorySwatch} />
          <span className={xa.categoryName}>Category</span>
          <span className={xa.categoryTokens}>Tokens</span>
          <span className={xa.categoryPercent}>Usage</span>
        </div>
        {visible.map((category, index) => (
          <UsageCategoryRow
            key={index}
            name={category.name}
            tokens={category.tokens}
            max={usage.rawMaxTokens}
            color={category.name === "Free space" ? undefined : oAt(index)}
          />
        ))}
      </div>
      {memoryFiles.length > 0 && (
        <UsageDetails
          title="Memory files"
          hint="/memory"
          items={memoryFiles.map((file) => ({ name: shortenHome(file.path), tokens: file.tokens }))}
        />
      )}
      {agents.length > 0 && (
        <UsageDetails
          title="Custom agents"
          hint="/agents"
          items={agents.map((agent) => ({ name: agent.agentType, tokens: agent.tokens }))}
        />
      )}
    </>
  );
}

/** dTn @279466 —— 分类行（色块 + 名称 + tokens + 百分比） */
function UsageCategoryRow({
  name,
  tokens,
  max,
  color,
}: {
  name: string;
  tokens: number;
  max: number;
  color?: string;
}): ReactNode {
  return (
    <div className={xa.categoryRow}>
      <div className={xa.categorySwatch} style={color ? { backgroundColor: color } : undefined} />
      <span className={xa.categoryName}>{name}</span>
      <span className={xa.categoryTokens}>{Fb(tokens)}</span>
      <span className={xa.categoryPercent}>{usagePercent(tokens, max)}</span>
    </div>
  );
}

/** rAt @279490 —— 明细小节（标题 + 提示 + 名称/行数列表） */
function UsageDetails({
  title,
  hint,
  items,
}: {
  title: string;
  hint: string;
  items: Array<{ name: string; tokens: number }>;
}): ReactNode {
  return (
    <div className={xa.section}>
      <div className={xa.sectionHeader}>
        <span className={xa.sectionTitle}>{title}</span>
        <span className={xa.sectionHint}>{hint}</span>
      </div>
      <div className={xa.detailList}>
        {items.map((item, index) => (
          <div key={index} className={xa.detailRow}>
            <span className={xa.detailName} title={item.name}>
              {item.name}
            </span>
            <span className={xa.detailTokens}>{Fb(item.tokens)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** uTn @279519 —— 用户目录路径 → ~/ 前缀 */
function shortenHome(path: string): string {
  const match = path.match(
    /^(\/Users\/[^/]+|\/home\/[^/]+|\/root|[A-Za-z]:[\\/]Users[\\/][^\\/]+)/,
  );
  if (match) return "~" + path.slice(match[0].length);
  return path;
}
/** hTn @279528 —— 占比（<0.1% 特判） */
function usagePercent(tokens: number, max: number): string {
  const pct = (tokens / max) * 100;
  return pct < 0.1 ? "<0.1%" : `${pct.toFixed(1)}%`;
}
/** Fb @275118 —— token 数缩写（M/k/原值） */
function Fb(tokens: number): string {
  if (tokens >= 1e6) return `${(tokens / 1e6).toFixed(1)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}k`;
  return tokens.toString();
}

export function ContextUsageDialog({
  session,
  onClose,
}: {
  session: unknown;
  onClose: () => void;
}): ReactNode {
  const getContextUsage = (session as { getContextUsage?: () => Promise<{ error?: string; usage?: unknown }> })
    .getContextUsage!;

  const [usage, setUsage] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    getContextUsage().then((result) => {
      if (cancelled) return;
      if (result.error) setError(result.error);
      else if (result.usage) setUsage(result.usage);
    });
    return () => {
      cancelled = true;
    };
  }, [session]);
  return (
    <Dialog title="Context usage" onClose={onClose} maxWidth={440}>
      <div className={xa.container}>
        {error ? (
          <p className={xa.message}>Failed to load context usage: {error}</p>
        ) : !usage ? (
          <p className={xa.message}>Loading context usage…</p>
        ) : (
          <ContextUsageView usage={usage as ContextUsage} />
        )}
      </div>
    </Dialog>
  );
}

/* ================================================================== */
/* uAt @279766 —— 备选问答面板（vTn 侧问视图全量还原）                    */
/* ================================================================== */

/** bm @279584 —— 侧问样式模块（UCAeZQ；styles.ts 收录）+ Bu（TgmhTA 面板） */

/** Afe @192954 —— 侧问历史保留条数 */
const Afe = 20;
/** 侧问条目（sQt 五型联合的宽松形状） */
export type SideQuestionItem =
  | { kind: "answer"; question: string; response: string; fallbackNotice?: string }
  | { kind: "synthetic"; question: string; notice: string }
  | { kind: "no-answer"; question: string }
  | { kind: "error"; question: string; message: string }
  | { kind: "cancelled"; question: string };
interface SideQuestionThreadEntry {
  id: number;
  item: SideQuestionItem;
}
interface SideQuestionState {
  visible: boolean;
  thread: SideQuestionThreadEntry[];
  pending: { question: string } | null;
  focusRequested: boolean;
}
/** 会话扩展面（侧问子系统消费的 session 方法） */
interface SideQuestionSession {
  sessionId?: { value?: string };
  sessionIdIsHeuristic?: boolean;
  askSideQuestion: (
    question: string,
    history: Array<{ question: string; response: string; fallbackNotice?: string }>,
    signal: AbortSignal,
  ) => Promise<{ response?: string | null; error?: string; synthetic?: boolean; fallbackNotice?: string }>;
  [k: string]: unknown;
}

/** s4 @193039 —— 每会话侧问状态（WeakMap 单例；Le signal 最小等价） */
const sideQuestionStores = new WeakMap<
  object,
  {
    state: StoreSignal<SideQuestionState>;
    aborter: AbortController | null;
    hydratedFor: string | null;
    persistedUnder: string | null;
    unsaved: boolean;
    heldOver: string | null;
    clearPending: boolean;
  }
>();
let sideQuestionIdCounter = 1;
function s4(session: object) {
  let record = sideQuestionStores.get(session);
  if (!record) {
    record = {
      // 原版 s4 @193039 的 state 是 Le() 真信号——普通 {value} 对象写入不通知,
      // a4().value.visible 读面(ChatArea 渲染期)不重渲 → 点"Ask side question"
      // 面板打不开(与书签面板同类缺陷,2026-11-20 一并修正)。
      state: new StoreSignal<SideQuestionState>({
        visible: false,
        thread: [],
        pending: null,
        focusRequested: false,
      }),
      aborter: null,
      hydratedFor: null,
      persistedUnder: null,
      unsaved: false,
      heldOver: null,
      clearPending: false,
    };
    sideQuestionStores.set(session, record);
  }
  return record;
}
/** rKe @193036 —— 启发式会话不持久化 */
function rKe(session: SideQuestionSession): string | undefined {
  return session.sessionIdIsHeuristic === true ? undefined : session.sessionId?.value;
}
/** 侧问宿主存储（uv @193000；宿主 init 注入，缺失时仅内存态） */
const uv: {
  ready?: () => boolean;
  load: (id: string) => { entries?: unknown[] } | undefined;
  save: (id: string, entries: SideQuestionItem[]) => void;
} | null = (globalThis as { __claudeSideQuestionStore?: typeof uv }).__claudeSideQuestionStore ?? null;
/** aQt @193064 —— 条目形状校验（宽松：kind 可辨识即通过） */
function aQt(entry: unknown): entry is SideQuestionItem {
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof (entry as { kind?: unknown }).kind === "string" &&
    ["answer", "synthetic", "no-answer", "error", "cancelled"].includes(
      (entry as { kind: string }).kind,
    ) &&
    typeof (entry as { question?: unknown }).question === "string"
  );
}
/** o4 @193066 —— 从宿主存储水合（clearPending / heldOver 语义 1:1） */
function o4(session: SideQuestionSession): void {
  const record = s4(session);
  const id = rKe(session);
  if (!uv || !id || record.hydratedFor === id) return;
  if (uv.ready?.() === false) return;
  if (record.clearPending) {
    eq(session, record, { evenIfUnread: true });
    return;
  }
  record.hydratedFor = id;
  if (record.persistedUnder === null) record.persistedUnder = id;
  const thread = record.state.value.thread;
  if (thread.length > 0 && !record.unsaved) return;
  const held = record.heldOver !== null && record.heldOver !== id ? record.heldOver : null;
  const entries = [
    ...(held !== null ? (uv.load(held)?.entries ?? []) : []),
    ...(uv.load(id)?.entries ?? []),
  ]
    .filter(aQt)
    .slice(-Afe)
    .map((item) => ({ id: sideQuestionIdCounter++, item }));
  if (entries.length > 0)
    record.state.value = { ...record.state.value, thread: [...entries, ...thread].slice(-Afe) };
  if (record.unsaved) eq(session, record);
}
/** eq @193095 —— 持久化当前线程（unread/迟到水合退避） */
function eq(
  session: SideQuestionSession,
  record: NonNullable<ReturnType<typeof s4>>,
  opts?: { evenIfUnread?: boolean },
): void {
  if (!uv) return;
  const id = rKe(session);
  if (!opts?.evenIfUnread) {
    if (!id) {
      record.unsaved = true;
      return;
    }
    if (record.hydratedFor !== id && uv.ready?.() === false) {
      record.unsaved = true;
      record.heldOver ??= id;
      return;
    }
  }
  for (const other of new Set([record.persistedUnder, record.hydratedFor, record.heldOver]))
    if (other !== null && other !== id) uv.save(other, []);
  record.unsaved = false;
  record.heldOver = null;
  record.hydratedFor = id ?? null;
  record.persistedUnder = id ?? null;
  record.clearPending = !id;
  if (!id) return;
  uv.save(
    id,
    record.state.value.thread.map((entry) => entry.item),
  );
}
/** a4 @193135 —— 状态 signal 读取 */
function a4(session: SideQuestionSession): { value: SideQuestionState } {
  return s4(session).state;
}
/** lKe @193141 —— 消费焦点请求（一次） */
function lKe(session: SideQuestionSession): boolean {
  const { state } = s4(session);
  if (!state.value.focusRequested) return false;
  state.value = { ...state.value, focusRequested: false };
  return true;
}
/** cKe @193146 —— 清空会话侧问（abort + 存储清空） */
function cKe(session: SideQuestionSession): void {
  const record = s4(session);
  record.aborter?.abort();
  record.aborter = null;
  record.state.value = { ...record.state.value, thread: [], pending: null };
  eq(session, record, { evenIfUnread: true });
}
/** lQt @193158 —— 线程 → answer 历史（askSideQuestion 入参） */
function lQt(thread: SideQuestionThreadEntry[]) {
  return thread.flatMap(({ item }) =>
    item.kind === "answer"
      ? [
          {
            question: item.question,
            response: item.response,
            ...(item.fallbackNotice && { fallbackNotice: item.fallbackNotice }),
          },
        ]
      : [],
  );
}
/** aq @193166 —— 提交侧问（先 abort 在途回合；Rfe 归档结果） */
export function aq(session: SideQuestionSession, question: string): void {
  o4(session);
  const record = s4(session);
  const pending = record.state.value.pending;
  if (record.aborter && pending)
    (record.aborter.abort(), Rfe(session, record, { kind: "cancelled", question: pending.question }));
  const history = lQt(record.state.value.thread);
  const controller = new AbortController();
  record.aborter = controller;
  record.state.value = {
    ...record.state.value,
    visible: true,
    focusRequested: true,
    pending: { question },
  };
  session.askSideQuestion(question, history, controller.signal).then(
    (result) => {
      if (controller.signal.aborted) return;
      record.aborter = null;
      o4(session);
      Rfe(session, record, cQt(question, result));
    },
    (error) => {
      if (controller.signal.aborted) return;
      record.aborter = null;
      o4(session);
      Rfe(session, record, {
        kind: "error",
        question,
        message: error instanceof Error ? error.message : String(error),
      });
    },
  );
}
/** cQt @193208 —— 应答 → 条目（空响应 → no-answer；synthetic 降级） */
function cQt(
  question: string,
  result: { response?: string | null; error?: string; synthetic?: boolean; fallbackNotice?: string },
): SideQuestionItem {
  const response = result.response != null && result.response.trim() !== "" ? result.response : null;
  if (result.error) return { kind: "error", question, message: result.error };
  if (response == null) return { kind: "no-answer", question };
  if (result.synthetic) return { kind: "synthetic", question, notice: response };
  return {
    kind: "answer",
    question,
    response,
    ...(result.fallbackNotice && { fallbackNotice: result.fallbackNotice }),
  };
}
/** Rfe @193224 —— 归档条目（同题 pending 清位） */
function Rfe(
  session: SideQuestionSession,
  record: NonNullable<ReturnType<typeof s4>>,
  item: SideQuestionItem,
): void {
  const state = record.state.value;
  const pendingQuestion = state.pending?.question;
  record.state.value = {
    ...state,
    thread: [...state.thread, { id: sideQuestionIdCounter++, item }].slice(-Afe),
    // 原体 @193216:命中的那条要清成 null,否则 pending 永不清位、"Answering…" 挂起块永驻。
    // 还原版两分支同值(都取 state.pending),等价于从不生效。
    pending: pendingQuestion === item.question && item.kind !== "cancelled" ? null : state.pending,
  };
  eq(session, record);
}
/** dKe @193220 —— Enter 发送判定（Shift 换行；Ctrl/Cmd 可选） */
function dKe(e: React.KeyboardEvent, useCtrlEnterToSend: boolean | undefined): boolean {
  return (
    e.key === "Enter" &&
    !e.shiftKey &&
    !(e.nativeEvent as KeyboardEvent).isComposing &&
    (!useCtrlEnterToSend || e.metaKey || e.ctrlKey)
  );
}

/** Lse @270240 —— 回答中文案 */
const Lse = "Answering…";
/** Tse @270241 —— 无回答文案 */
const Tse = "Claude didn't return an answer for this side question.";
/** Rse @270241 —— 失败文案 */
function Rse(message: string): string {
  return `Failed to get an answer: ${message}`;
}
/** bTn @279737 —— 空态文案 */
const SQ_EMPTY_NOTICE =
  "Ask a quick side question below without interrupting the conversation.";

/** aAt @279566 —— 侧问 spark 图标（星形线稿） */
function SideQuestionSparkIcon({ className }: { className?: string }): ReactNode {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <path
        d="M4.65938 16.2682L9.19744 13.7235L9.27224 13.5006L9.19744 13.3765H8.97303L8.21253 13.3302L5.61935 13.2608L3.37526 13.1683L1.1935 13.0526L0.644944 12.9369L0.133789 12.2545L0.183658 11.9191L0.644944 11.6067L1.30571 11.6646L2.76437 11.7687L4.95859 11.9191L6.54192 12.0116L8.89822 12.2545H9.27224L9.32211 12.1041L9.19744 12.0116L9.0977 11.9191L6.82867 10.3807L4.37263 8.7613L3.08851 7.82439L2.40282 7.35014L2.05374 6.9106L1.90413 5.93899L2.52749 5.24498L3.37526 5.30281L3.5872 5.36065L4.44744 6.01996L6.28011 7.44268L8.67381 9.20084L9.0229 9.49001L9.16346 9.39514L9.18497 9.32808L9.0229 9.06204L7.72631 6.71397L6.34245 4.31963L5.71909 3.32488L5.55702 2.73497C5.49423 2.48741 5.45728 2.2826 5.45728 2.02939L6.16791 1.05778L6.56686 0.930542L7.52683 1.05778L7.92578 1.40478L8.52421 2.76967L9.48418 4.90954L10.9802 7.82439L11.4166 8.6919L11.6535 9.49001L11.7407 9.73292H11.8903V9.59411L12.015 7.95162L12.2394 5.93899L12.4638 3.34801L12.5386 2.6193L12.9002 1.74022L13.6233 1.26598L14.1843 1.53202L14.6456 2.19133L14.5833 2.6193L14.309 4.4006L13.7729 7.18821L13.4238 9.06204H13.6233L13.8602 8.81913L14.8077 7.56991L16.391 5.58042L17.0892 4.79387L17.912 3.92636L18.4356 3.50995H19.433L20.1561 4.59723L19.832 5.71922L18.8096 7.01471L17.9619 8.11356L16.7463 9.74212L15.9921 11.0515L16.0597 11.1596L16.2414 11.1441L18.9842 10.5542L20.4678 10.2881L22.2381 9.98739L23.036 10.3575L23.1233 10.7392L22.8116 11.5142L20.9166 11.9769L18.6974 12.428L15.3928 13.2059L15.3562 13.2353L15.3994 13.2994L16.8897 13.4343L17.5255 13.469H19.0839L21.9888 13.6888L22.7493 14.1862L23.1981 14.7992L23.1233 15.2734L21.9514 15.8633L20.3805 15.4932L16.7027 14.6141L15.4435 14.3018H15.269V14.4059L16.3162 15.4354L18.2486 17.1704L20.6548 19.4144L20.7795 19.9696L20.4678 20.4091L20.1436 20.3629L18.0242 18.7666L17.2014 18.0495L15.3562 16.488H15.2316V16.6499L15.6554 17.2745L17.912 20.6636L18.0242 21.7046L17.8621 22.04L17.2762 22.2482L16.6403 22.1326L15.3064 20.2703L13.9474 18.1883L12.8503 16.3145L12.7178 16.3981L12.0649 23.3702L11.7657 23.7288L11.0675 23.9948L10.4816 23.5553L10.1699 22.8382L10.4816 21.4154L10.8556 19.5647L11.1548 18.0958L11.4291 16.2682L11.5966 15.6577L11.5818 15.6168L11.4479 15.6393L10.0701 17.529L7.97565 20.3629L6.31752 22.1326L5.91857 22.2945L5.23287 21.9359L5.29521 21.2998L5.68169 20.733L7.97565 17.8181L9.35951 16.0021L10.2514 14.9597L10.2427 14.809L10.1935 14.8048L4.09836 18.7782L3.01371 18.917L2.53996 18.4775L2.60229 17.7603L2.8267 17.529L4.65938 16.2682Z"
        fill="currentColor"
      />
    </svg>
  );
}
/** lAt @279570 —— 清空侧问（垃圾桶）图标 */
function TrashIcon({ className }: { className?: string }): ReactNode {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path
        d="M11.3232 1.5C11.9365 1.50011 12.4881 1.87396 12.7158 2.44336L13.3379 4H17.5L17.6006 4.00977C17.8285 4.0563 18 4.25829 18 4.5C18 4.7417 17.8285 4.94371 17.6006 4.99023L17.5 5H15.9629L15.0693 16.6152C15.0091 17.3965 14.3578 17.9999 13.5742 18H6.42578C5.6912 17.9999 5.07237 17.4697 4.94824 16.7598L4.93066 16.6152L4.03711 5H2.5C2.22387 5 2.00002 4.77613 2 4.5C2 4.22386 2.22386 4 2.5 4H6.66211L7.28418 2.44336L7.33105 2.33887C7.58152 1.82857 8.10177 1.5001 8.67676 1.5H11.3232ZM5.92773 16.5381C5.94778 16.7985 6.16464 16.9999 6.42578 17H13.5742C13.8354 16.9999 14.0522 16.7985 14.0723 16.5381L14.9609 5H5.03906L5.92773 16.5381ZM8.5 8C8.77613 8 8.99998 8.22388 9 8.5V13.5C9 13.7761 8.77614 14 8.5 14C8.22386 14 8 13.7761 8 13.5V8.5C8.00002 8.22388 8.22387 8 8.5 8ZM11.5 8C11.7761 8 12 8.22386 12 8.5V13.5C12 13.7761 11.7761 14 11.5 14C11.2239 14 11 13.7761 11 13.5V8.5C11 8.22386 11.2239 8 11.5 8ZM8.67676 2.5C8.49802 2.5001 8.33492 2.59525 8.24609 2.74609L8.21289 2.81445L7.73828 4H12.2617L11.7871 2.81445C11.7112 2.62471 11.5276 2.50011 11.3232 2.5H8.67676Z"
        fill="currentColor"
      />
    </svg>
  );
}
/** Eae @279543 —— 发送（上箭头）图标 */
function SendIcon({ className }: { className?: string }): ReactNode {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path
        d="M10 3C10.1326 3.00003 10.2598 3.05274 10.3535 3.14648L15.3536 8.14648C15.5486 8.34174 15.5487 8.6583 15.3536 8.85352C15.1583 9.04873 14.8418 9.04863 14.6465 8.85352L10.5 4.70703V16.5C10.5 16.7761 10.2761 16.9999 10 17C9.72389 17 9.50003 16.7761 9.50003 16.5V4.70703L5.35353 8.85352C5.15827 9.04862 4.84172 9.04868 4.6465 8.85352C4.45128 8.6583 4.45138 8.34176 4.6465 8.14648L9.64651 3.14648L9.72268 3.08398C9.8042 3.02967 9.90062 3 10 3Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** _Tn @279832 —— 侧问历史条目（answer/synthetic/no-answer/error/cancelled） */
const SideQuestionEntry = memo(function SideQuestionEntry({
  item,
  context,
}: {
  item: SideQuestionItem;
  context: HostContextLite;
}): ReactNode {
  let body: ReactNode;
  switch (item.kind) {
    case "answer":
      body = (
        <div className={bm.answer}>
          {item.fallbackNotice && (
            <p className={Bu.message}>{"⚠ "}{item.fallbackNotice}</p>
          )}
          <Markdown content={item.response} context={undefined} />
        </div>
      );
      break;
    case "synthetic":
      body = <p className={Bu.message}>{item.notice}</p>;
      break;
    case "no-answer":
      body = <p className={Bu.message}>{Tse}</p>;
      break;
    case "error":
      body = <p className={Bu.message}>{Rse(item.message)}</p>;
      break;
    case "cancelled":
      body = <p className={Bu.message}>Cancelled.</p>;
      break;
  }
  return (
    <div className={bm.exchange}>
      <div className={bm.question} title={item.question}>
        {item.question}
      </div>
      {body}
    </div>
  );
});

/** vTn @279775 —— 备选问答视图（SA 框架 + 线程流 + 输入区） */
function AltBookmarksView({
  session,
  context,
  onHide,
  state,
  stacked,
  userSize,
}: {
  session: SideQuestionSession;
  context: HostContextLite;
  onHide: () => void;
  state: SideQuestionState;
  stacked: boolean;
  userSize: number | undefined;
}): ReactNode {
  const { thread, pending } = state;
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  // 焦点请求消费（每次渲染检查——原体无依赖数组）
  useEffect(() => {
    if (lKe(session)) inputRef.current?.focus();
  });
  // 新内容到达 → 滚到底
  useLayoutEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread, pending]);
  function send() {
    const question = draft.trim();
    if (!question) return;
    setDraft("");
    aq(session, question);
  }
  const empty = thread.length === 0 && pending == null;
  const ctrlEnter = (context as { useCtrlEnterToSend?: boolean }).useCtrlEnterToSend;
  return (
    <EngineDockFrame
      icon={<SideQuestionSparkIcon className={bm.spark} />}
      title="Side question"
      resizeLabel="Resize side question panel"
      onClose={onHide}
      stacked={stacked}
      userSize={userSize}
      headerActions={
        <IconButton
          onClick={() => {
            cKe(session);
            inputRef.current?.focus();
          }}
          ariaLabel="Clear side questions from this editor"
          iconSize={16}
          disabled={empty}
        >
          <TrashIcon />
        </IconButton>
      }
    >
      <div ref={threadRef} className={bm.thread}>
        {empty ? (
          <p className={Bu.message}>{SQ_EMPTY_NOTICE}</p>
        ) : (
          thread.map((entry) => <SideQuestionEntry key={entry.id} item={entry.item} context={context} />)
        )}
        {pending && (
          <div className={bm.exchange}>
            <div className={bm.question} title={pending.question}>
              {pending.question}
            </div>
            <p className={Bu.message}>
              <span className={bm.pendingGlyph} aria-hidden="true">
                ✻
              </span>
              {Lse}
            </p>
          </div>
        )}
      </div>
      <div className={bm.inputContainer}>
        <textarea
          ref={inputRef}
          className={bm.input}
          value={draft}
          rows={2}
          placeholder="Ask a side question"
          aria-label="Ask a side question"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (dKe(e, ctrlEnter)) {
              e.preventDefault();
              send();
            } else if (e.key === "Escape") {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              onHide();
            }
          }}
        />
        <div className={bm.inputActions}>
          <button
            type="button"
            className={bm.sendButton}
            onClick={send}
            disabled={!draft.trim()}
            aria-label="Send side question"
            title="Send side question"
          >
            <SendIcon className={bm.sendIcon} />
          </button>
        </div>
      </div>
    </EngineDockFrame>
  );
}

/** uAt @279766 —— 备选问答面板（水合 + 布局上下文） */
export function AltBookmarksPanel({
  session,
  context,
  onHide,
}: {
  session: unknown;
  context: HostContextLite;
  onHide: () => void;
}): ReactNode {
  useSignals();
  const typed = session as SideQuestionSession;
  useEffect(() => {
    o4(typed);
  }, [typed]);
  return <AltBookmarksView session={typed} context={context} onHide={onHide} state={a4(typed).value} {...CA()} />;
}

/* ================================================================== */
/* lFt @302740 —— Bookmarks 面板（qOn 列表全量还原）                      */
/* ================================================================== */

/** vp @302450 —— 通用列表样式模块（cO8y_Q；styles.ts 未收录，本地内联） */
const vp = {
  empty: "empty_cO8y_Q",
  hint: "hint_cO8y_Q",
  list: "list_cO8y_Q",
  item: "item_cO8y_Q",
  focused: "focused_cO8y_Q",
  itemText: "itemText_cO8y_Q",
  itemTime: "itemTime_cO8y_Q",
  checking: "checking_cO8y_Q",
  keys: "keys_cO8y_Q",
} as const;

/** 书签形状（fA store.list 输出） */
interface BookmarkEntry {
  uuid: string;
  addedAt?: number;
  writtenAt?: number;
}
/** 书签会话面（bookmarkHost 存取） */
interface BookmarkSession {
  bookmarkHost?():
    | {
        getSessionBookmarks: (sessionId: string) => Promise<unknown[]>;
        getBookmarkedResponses: (
          sessionId: string,
          uuids: string[],
        ) => Promise<Record<string, unknown>>;
        updateSessionBookmark: (
          sessionId: string,
          uuid: string,
          bookmark: unknown,
        ) => Promise<unknown[]>;
      }
    | undefined;
  sessionId?: { value?: string };
  sessionIdIsHeuristic?: boolean;
  logEvent: (name: string, data?: Record<string, unknown>) => void;
  insertMetaMessage?: (content: unknown) => void;
  [k: string]: unknown;
}
/** H7 —— 会话 id（启发式会话不给 nil） */
function H7(session: BookmarkSession): string | undefined {
  return session.sessionIdIsHeuristic === true ? undefined : session.sessionId?.value;
}

/** fA @2718xx —— 每会话书签 store（list/texts/revision/reading；Le 最小等价） */
interface BookmarkStore {
  list: { value: { bookmarks: BookmarkEntry[]; loaded: boolean } };
  texts: { value: Map<string, string | null> };
  revision: number;
  reading: Set<string>;
}
// 原版 BIt @2718xx = new Map()（键是 sessionId 字符串）——此前误用 WeakMap +
// `as unknown as object` 掩盖，真机（Chromium 校验 WeakMap 键）必崩
// "Invalid value used as weak map key"；jsdom 不校验所以门禁全绿。
const bookmarkStores = new Map<string, BookmarkStore>();
function fA(sessionId: string): BookmarkStore {
  let store = bookmarkStores.get(sessionId);
  if (!store) {
    // 原版 fA 初始化:list/texts 都是 Le() 真信号（Dt() 订阅驱动重渲）——此前
    // 转写成普通 {value} 对象,写入不通知 → 面板列表/文本/选中态冻结不更新
    // (2026-11-20 实锤,useSignals 只订阅 StoreSignal 实例)。
    store = {
      list: new StoreSignal<{ bookmarks: BookmarkEntry[]; loaded: boolean }>({ bookmarks: [], loaded: false }),
      texts: new StoreSignal<Map<string, string | null>>(new Map()),
      revision: 0,
      reading: new Set(),
    };
    bookmarkStores.set(sessionId, store);
  }
  return store;
}
/** Bse @2718xx —— 书签按 addedAt 稳定排序 */
function Bse(bookmarks: BookmarkEntry[]): BookmarkEntry[] {
  return [...bookmarks].sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0));
}
/** BIe @271890 —— 书签列表读取（host 缺失/启发式 → 未加载） */
function BIe(session: BookmarkSession): { bookmarks: BookmarkEntry[]; loaded: boolean } {
  const id = H7(session);
  if (session.bookmarkHost?.() === undefined || session.sessionIdIsHeuristic === true)
    return { bookmarks: [], loaded: false };
  return id === undefined ? { bookmarks: [], loaded: true } : fA(id).list.value;
}
/** HIt @271920 —— 已取回的书签文本 Map */
function HIt(session: BookmarkSession): Map<string, string | null> {
  const id = H7(session);
  return id === undefined ? new Map() : fA(id).texts.value;
}
/** FIt @2719xx —— 单次批量取回上限 */
const FIt = 20;
/** WIt @271924 —— 批量取回缺失文本（读失败 → null 占位） */
function WIt(session: BookmarkSession, uuids: string[]): void {
  const id = H7(session);
  const host = session.bookmarkHost?.();
  if (id === undefined || host === undefined) return;
  const store = fA(id);
  const missing = uuids
    .filter((uuid) => !store.texts.value.has(uuid) && !store.reading.has(uuid))
    .slice(0, FIt);
  if (missing.length === 0) return;
  for (const uuid of missing) store.reading.add(uuid);
  const settle = (results?: Record<string, unknown>) => {
    const failed = missing.filter((uuid) => typeof results?.[uuid] !== "string");
    if (failed.length > 0)
      session.logEvent("bookmark_text_unavailable", {
        count: failed.length,
        read_failed: results === undefined,
      });
    const next = new Map(store.texts.value);
    for (const uuid of missing) {
      store.reading.delete(uuid);
      const text = results?.[uuid];
      next.set(uuid, typeof text === "string" ? Lt(text) : null);
    }
    store.texts.value = next;
  };
  host.getBookmarkedResponses(id, missing).then(settle, () => settle(undefined));
}
/** Lt —— bidi 清洗（WIt 落盘前；与 HooksDialog 同源 @178734） */
function Lt<T>(value: T): T {
  if (typeof value !== "string") return value;
  return value.replace(
    /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g,
    (ch) => `\\u${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`,
  ) as unknown as T;
}
/** e4 @2719xx —— 书签写入时间（writtenAt 由宿主条目携带） */
function e4(bookmark: unknown): number | undefined {
  const writtenAt = (bookmark as { writtenAt?: unknown } | null)?.writtenAt;
  return typeof writtenAt === "number" ? writtenAt : undefined;
}
/** F8n @271910 —— 宿主条目 → store 条目 */
function F8n(entry: { uuid?: string }, addedAt: number): BookmarkEntry {
  const uuid = (entry as { uuid?: string }).uuid ?? "";
  const writtenAt = e4(entry);
  return { uuid, addedAt, ...(writtenAt !== undefined && { writtenAt }) };
}
/** O8n @2719xx —— 失败原因码（错误对象 → 字符串键） */
function O8n(error: unknown): string {
  if (typeof error === "object" && error !== null && "reason" in error) {
    const reason = (error as { reason?: unknown }).reason;
    if (typeof reason === "string") return reason;
  }
  return typeof error === "string" ? error : "unknown";
}
/** P8n @2719xx —— 失败原因 → 提示消息（bookmarks_not_found 系） */
const P8n: Record<string, string> = {
  unknown: "The conversation this bookmark points to could not be found.",
};
/** $r @2719xx —— 事件数据序列化（logEvent data） */
function $r(data: unknown): string {
  try {
    return JSON.stringify(data) ?? "";
  } catch {
    return "{}";
  }
}
/** $It @271952 —— 乐观更新书签（增/删 + 宿主回写/回滚） */
function $It(session: BookmarkSession, uuid: string, bookmark: BookmarkEntry | undefined): void {
  const id = H7(session);
  const host = session.bookmarkHost?.();
  if (id === undefined || host === undefined) return;
  const store = fA(id);
  const previous = store.list.value.bookmarks;
  const without = previous.filter((entry) => entry.uuid !== uuid);
  store.list.value = {
    ...store.list.value,
    bookmarks: bookmark === undefined ? without : Bse([...without, bookmark]),
  };
  if (bookmark === undefined) {
    const selected = t0(session);
    if (selected.value.selected === uuid) selected.value = { ...selected.value, selected: null };
  }
  const revision = ++store.revision;
  const settle = (bookmarks: unknown[]) => {
    if (store.revision === revision) store.list.value = { bookmarks: Bse(bookmarks as BookmarkEntry[]), loaded: true };
  };
  // 原体 @5289700:删除时 bookmark 必须是 undefined(信封省键,原版
  // ...n!==void 0&&{bookmark:n});宿主 update 守卫 a!==void 0&&(!vTe(a)||a.uuid!==s)
  // → null 落 "malformed bookmark" 拒绝 → 删除书签永不生效(2026-11-20 实锤)。
  // 成功回调原版 c(d) 用宿主回传的全量列表;此前 settle([]) 把列表清空 →
  // 新增后星标熄灭/面板清空(数据已写盘,重开面板才恢复)。
  host.updateSessionBookmark(id, uuid, bookmark).then(
    (bookmarks) => {
      session.logEvent(bookmark === undefined ? "bookmark_removed" : "bookmark_added", {});
      settle((bookmarks ?? []) as unknown[]);
    },
    (error) => {
      const reason = O8n(error);
      session.logEvent(
        bookmark === undefined ? "bookmark_not_removed" : "bookmark_not_saved",
        { reason: $r(reason) },
      );
      if (bookmark !== undefined && H7(session) === id)
        session.insertMetaMessage?.(P8n[reason] ?? P8n.unknown);
      return host.getSessionBookmarks(id).then(settle, () => settle(previous));
    },
  );
}
/** VIt @271946 —— 移除书签 */
function VIt(session: BookmarkSession, uuid: string): void {
  $It(session, uuid, undefined);
}
export { VIt as removeBookmarkByUuid, UIt as toggleBookmarkForMessage, zIe as bookmarkListForSession };
/** zIe @5284448 —— 当前书签列表 */
function zIe(session: BookmarkSession): BookmarkEntry[] {
  return BIe(session).bookmarks;
}
/** F8nMsg @5284698 —— 由消息构造书签条目（addedAt=now，writtenAt=消息时间；与宿主条目 F8n 区分） */
function F8nMsg(message: { uuid?: string; createdAt?: number; content?: Array<{ isPartial?: boolean }> }, addedAt: number): BookmarkEntry {
  const writtenAt = e4Of(message);
  return { uuid: message.uuid ?? "", addedAt, ...(writtenAt !== undefined && { writtenAt }) };
}
/** e4 @190965 等价 —— 行创建时间（流式/无时间 → undefined） */
function e4Of(message: { content?: Array<{ isPartial?: boolean }>; createdAt?: number }): number | undefined {
  if (message.content?.some((b) => b.isPartial)) return;
  const createdAt = message.createdAt;
  if (typeof createdAt !== "number" || !Number.isFinite(createdAt)) return;
  return createdAt;
}
/** UIt @271951 —— 切换书签（已存在→移除，否则新增） */
function UIt(session: BookmarkSession, message: { uuid?: string; createdAt?: number; content?: Array<{ isPartial?: boolean }> }): void {
  const uuid = message.uuid;
  if (uuid === undefined) return;
  const exists = zIe(session).some((entry) => entry.uuid === uuid);
  $It(session, uuid, exists ? undefined : F8nMsg(message, Date.now()));
}
/** zIt/t0 @271973 —— 面板选中态（每会话 signal；原版 zIt=Le({visible,selected})）
 *  原版是真信号（ChatArea Dt() 订阅 visible → 点芯片即开面板）；此前转写成普通
 *  {value} 对象,写入不通知 → 空闲会话里点书签芯片无任何可见反应(2026-11-20 实锤)。 */
const bookmarkPanelStates = new WeakMap<object, StoreSignal<{ visible: boolean; selected: string | null }>>();
function t0(session: BookmarkSession): { value: { visible: boolean; selected: string | null } } {
  let state = bookmarkPanelStates.get(session as unknown as object);
  if (state === undefined) {
    state = new StoreSignal<{ visible: boolean; selected: string | null }>({ visible: false, selected: null });
    bookmarkPanelStates.set(session as unknown as object, state);
  }
  return state;
}
/** jIt @272022 —— 选中书签（预览切换） */
function jIt(session: BookmarkSession, uuid: string): void {
  const state = t0(session);
  state.value = { ...state.value, selected: uuid };
}
/** qIt @272026 —— 书签首行摘要（剥 markdown/围栏，300 列截断） */
function qIt(text: string): string {
  let inFence = false;
  let firstFenceLine: string | undefined;
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (line.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (line === "") continue;
    if (inFence) {
      firstFenceLine ??= line;
      continue;
    }
    return (
      La(line, 300)
        .replace(/^#+\s+|^[-*>]\s+|^\d+\.\s+/, "")
        .replace(/(\*\*|\*)(\S(?:.*?\S)?)\1/g, "$2")
        .replace(/`([^`]*)`/g, "$1")
        .trim() || ""
    );
  }
  return firstFenceLine ?? "";
}
/** zRe @302509 —— 相对时间（just now/Nm ago/Nh ago/Nd ago） */
function zRe(writtenAt: number, now = Date.now()): string {
  const seconds = Math.floor((now - writtenAt) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
/** $5 @271814 —— 书签实心图标 */
function BookmarkIcon({ className }: { className?: string }): ReactNode {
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

/** qOn @302768 —— 书签列表面板（SA 框架 + 列表 + 选中重印） */
function BookmarksList({
  session,
  context,
  isShown,
  loadedText,
  onJump,
  onHide,
  bookmarks,
  texts,
  loaded,
  selected,
  stacked,
  userSize,
}: {
  session: unknown;
  context: HostContextLite;
  isShown: (uuid: string) => boolean;
  loadedText: (uuid: string) => unknown;
  onJump: (uuid: string) => void;
  onHide: () => void;
  bookmarks: BookmarkEntry[];
  texts: Map<string, string | null>;
  loaded: boolean;
  selected: string | null | undefined;
  stacked: boolean;
  userSize: number | undefined;
}) {
  // 行整形：未校验（null 且未展示）→ isUnchecked；其余按 loadedText/缓存取文本
  const rows = bookmarks.flatMap((bookmark) => {
    const direct = loadedText(bookmark.uuid) as string | null | undefined;
    if (direct === null && !isShown(bookmark.uuid))
      return [{ bookmark, text: null, isUnchecked: true }];
    const text = direct === undefined ? texts.get(bookmark.uuid) : (direct ?? undefined);
    return text === undefined ? [] : [{ bookmark, text, isUnchecked: false }];
  });
  const active = rows.find((row) => row.bookmark.uuid === selected);
  const typed = session as BookmarkSession;
  return (
    <EngineDockFrame
      icon={<BookmarkIcon className={a0.icon} />}
      title="Bookmarks"
      resizeLabel="Resize bookmarks panel"
      onClose={onHide}
      onEscape={onHide}
      stacked={stacked}
      userSize={userSize}
    >
      <div className={a0.body}>
        {rows.length === 0 ? (
          loaded &&
          bookmarks.length === 0 && (
            <p className={Bu.message}>
              Bookmark a response with the bookmark button under it to keep it here.
            </p>
          )
        ) : (
          <>
            <ul className={`${vp.list} ${a0.list}`}>
              {rows.map(({ bookmark, text }) => (
                <li key={bookmark.uuid}>
                  <button
                    type="button"
                    className={`${vp.item} ${a0.row} ${bookmark.uuid === selected ? a0.selected : ""}`}
                    aria-current={bookmark.uuid === selected}
                    onClick={() => jIt(typed, bookmark.uuid)}
                  >
                    <span className={vp.itemText}>
                      {text === null ? "Response can't be shown" : qIt(text)}
                    </span>
                    {bookmark.writtenAt !== undefined && (
                      <span className={vp.itemTime}>{zRe(bookmark.writtenAt)}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            {active ? (
              <div className={a0.reprint}>
                <div className={a0.reprintActions}>
                  {isShown(active.bookmark.uuid) ? (
                    <button
                      type="button"
                      className={a0.linkButton}
                      onClick={() => onJump(active.bookmark.uuid)}
                    >
                      Show in conversation
                    </button>
                  ) : (
                    <span className={a0.notShown}>No longer shown in the conversation</span>
                  )}
                  <IconButton
                    onClick={() => VIt(typed, active.bookmark.uuid)}
                    ariaLabel="Remove bookmark"
                    iconSize={16}
                  >
                    <BookmarkIcon />
                  </IconButton>
                </div>
                {active.text === null ? (
                  <p className={Bu.message}>
                    {active.isUnchecked
                      ? "This response can't be shown because your plugins check each response in the conversation, and this one is no longer there."
                      : "This response can't be shown because its conversation history can't be found or read."}
                  </p>
                ) : (
                  <div className={a0.reprintText}>
                    <Markdown content={active.text} context={undefined} />
                  </div>
                )}
              </div>
            ) : (
              <p className={`${Bu.message} ${a0.pick}`}>Click a bookmark to show it here.</p>
            )}
          </>
        )}
      </div>
    </EngineDockFrame>
  );
}

/** lFt @302740 —— Bookmarks 面板（每分钟 tick + 缺文本批量取回） */
export function BookmarksPanel(props: {
  session: unknown;
  context: HostContextLite;
  isShown: (uuid: string) => boolean;
  loadedText: (uuid: string) => unknown;
  onJump: (uuid: string) => void;
  onHide: () => void;
}): ReactNode {
  // 原版 lFt 首语句 Dt()——BIe(list.value)/HIt(texts.value)/t0(selected) 全是
  // 信号读,缺订阅则 fetch 回来后列表/文本/选中态不重渲(2026-11-20 实锤)。
  useSignals();
  const { session } = props;
  const [, forceTick] = useState(0);
  // lk @302745 —— 每分钟 tick（相对时间刷新）
  useEffect(() => {
    const timer = setInterval(() => forceTick((t) => t + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  const typed = session as BookmarkSession;
  const { bookmarks, loaded } = BIe(typed);
  const texts = HIt(typed);
  const unloaded = bookmarks
    .map((bookmark) => bookmark.uuid)
    .filter((uuid) => props.loadedText(uuid) === undefined && !texts.has(uuid));
  const key = unloaded.join(" ");
  useEffect(() => {
    if (key !== "") WIt(typed, key.split(" "));
  }, [typed, key]);
  return (
    <BookmarksList
      {...props}
      bookmarks={bookmarks}
      texts={texts}
      loaded={loaded}
      selected={t0(typed).value.selected}
      {...CA()}
    />
  );
}

/* ================================================================== */
/* NAt @281072 —— 主动建议芯片（Dae=oQHzFQ）                             */
/* ================================================================== */

const Dae = {
  container: "container_oQHzFQ",
  suggestions: "suggestions_oQHzFQ",
  suggestion: "suggestion_oQHzFQ",
} as const;

export function ProactiveSuggestions({
  suggestions,
  onSelect,
  session,
}: {
  suggestions: unknown;
  onSelect: unknown;
  session: unknown;
}): ReactNode {
  const list = (Array.isArray(suggestions) ? suggestions : []) as Array<{ prompt: string; title: string; description?: string }>;
  const select = onSelect as (prompt: string) => void;
  const log = (session as { logEvent: (n: string, d?: Record<string, unknown>) => void }).logEvent;
  if (list.length === 0) return null;
  function click(suggestion: { prompt: string }, index: number) {
    log("proactive_suggestion_clicked", {
      suggestionIndex: index,
      suggestionCount: list.length,
    });
    select(suggestion.prompt);
  }
  return (
    <div className={Dae.container}>
      <div className={Dae.suggestions}>
        {list.map((suggestion, index) => (
          <button
            key={index}
            className={Dae.suggestion}
            onClick={() => click(suggestion, index)}
            title={suggestion.description}
          >
            {suggestion.title}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================================================================== */
/* WAt @281214 —— 终端偏好横幅（HW=Z3DrKA）                              */
/* ================================================================== */

const HW = {
  banner: "banner_Z3DrKA",
  content: "content_Z3DrKA",
  link: "link_Z3DrKA",
  closeButton: "closeButton_Z3DrKA",
} as const;

/** Y7 @281192 —— 横幅终端图标(16x16;HAt.icon=icon_4yNfQQ)——此前缺失 */
function Y7({ size = 16 }: { size?: number }): ReactNode {
  return (
    <svg className="icon_4yNfQQ" width={size} height={size} viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">
      <path d="M5.14648 7.14648C5.34175 6.95122 5.65825 6.95122 5.85352 7.14648L8.35352 9.64648C8.44728 9.74025 8.5 9.86739 8.5 10C8.5 10.0994 8.47037 10.1958 8.41602 10.2773L8.35352 10.3535L5.85352 12.8535C5.65825 13.0488 5.34175 13.0488 5.14648 12.8535C4.95122 12.6583 4.95122 12.3417 5.14648 12.1465L7.29297 10L5.14648 7.85352C4.95122 7.65825 4.95122 7.34175 5.14648 7.14648Z" />
      <path d="M14.5 12C14.7761 12 15 12.2239 15 12.5C15 12.7761 14.7761 13 14.5 13H9.5C9.22386 13 9 12.7761 9 12.5C9 12.2239 9.22386 12 9.5 12H14.5Z" />
      <path fillRule="evenodd" clipRule="evenodd" d="M16.5 4C17.3284 4 18 4.67157 18 5.5V14.5C18 15.3284 17.3284 16 16.5 16H3.5C2.67157 16 2 15.3284 2 14.5V5.5C2 4.67157 2.67157 4 3.5 4H16.5ZM3.5 5C3.22386 5 3 5.22386 3 5.5V14.5C3 14.7761 3.22386 15 3.5 15H16.5C16.7761 15 17 14.7761 17 14.5V5.5C17 5.22386 16.7761 5 16.5 5H3.5Z" />
    </svg>
  );
}

export function TerminalBanner({
  context,
}: {
  context: unknown;
}): ReactNode {
  const ctx = context as HostContextLite & { showClaudeTerminalSetting: () => void; dismissTerminalBanner: () => void };
  return (
    <div className={HW.banner}>
      <div className={HW.content}>
        <Y7 />
        <label>
          Prefer the Terminal experience?{" "}
          <ActionLink onAction={() => ctx.showClaudeTerminalSetting()} className={HW.link}>
            Switch back in Settings.
          </ActionLink>
        </label>
      </div>
      <button className={HW.closeButton} onClick={() => ctx.dismissTerminalBanner()} aria-label="Close banner">
        <svg width="10" height="10" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M1 1L13 13M1 13L13 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/* ================================================================== */
/* 启动公告/auto 模式共享（Ha=BrnsCQ @280827 + 常量 @280855-280868）      */
/* ================================================================== */

const Ha = {
  container: "container_BrnsCQ",
  header: "header_BrnsCQ",
  headerIcon: "headerIcon_BrnsCQ",
  headerTitle: "headerTitle_BrnsCQ",
  brand: "brand_BrnsCQ",
  headerSpacer: "headerSpacer_BrnsCQ",
  body: "body_BrnsCQ",
  description: "description_BrnsCQ",
  footer: "footer_BrnsCQ",
  learnMore: "learnMore_BrnsCQ",
  actions: "actions_BrnsCQ",
} as const;

/** BW @280840 —— auto 图标（sparkle 系） */
function AutoModeIcon({ className }: { className?: string }): ReactNode {
  // 原 BW @280840——auto 模式闪电（20x20；此前为自造星形，REA 截图对照纠正）
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ display: "block" }}>
      <path
        d={"M8.95808 2.62966C9.93062 1.31904 12.0004 2.28461 11.6212 3.87186L10.6339 7.99985H15.0128C16.2452 7.99985 16.9519 9.40362 16.2179 10.3934L11.0421 17.3701C10.0696 18.6811 7.99935 17.7154 8.37898 16.1279L9.36629 11.9999H4.98734C3.75494 11.9999 3.04807 10.5961 3.78225 9.60632L8.95808 2.62966ZM10.6485 3.63944C10.7748 3.11051 10.085 2.78874 9.76083 3.22537L4.58499 10.202C4.3405 10.532 4.57663 10.9999 4.98734 10.9999H10.0001C10.1531 10.9999 10.2978 11.0703 10.3927 11.1903C10.4873 11.3104 10.5218 11.4674 10.4864 11.6161L9.35164 16.3603C9.22504 16.8895 9.91515 17.2114 10.2393 16.7744L15.4152 9.79773C15.6594 9.46781 15.4235 8.99987 15.0128 8.99987H10.0001C9.84702 8.99986 9.70232 8.92961 9.6075 8.80944C9.51291 8.68933 9.47822 8.53235 9.51375 8.38365L10.6485 3.63944Z"}
        fill="currentColor"
      />
    </svg>
  );
}

const AUTO_MODE_BODY =
  "Auto mode lets Claude handle permission prompts automatically. Claude checks each tool call for risky actions and prompt injection before executing, runs the ones it assesses as lower-risk, and blocks the rest.";
const AUTO_DEFAULT_TITLE = "Auto mode is now Claude Code's default permission mode.";
const AUTO_PERMISSION_DOC_URL = "https://code.claude.com/docs/en/permission-modes";
const AUTO_NOTICE_DISMISSED_KEY = "claude-vscode-auto-mode-notice-dismissed";
const AUTO_DEFAULT_NOTICE_DISMISSED_KEY = "claude-vscode-auto-default-notice-dismissed";

/** YTn @280869 —— localStorage 读 */
function isNoticeDismissed(key: string): boolean {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    return globalThis.localStorage.getItem(key) === "true";
  }
  return false;
}
/** IAt @280874 —— localStorage 写 */
function dismissNotice(key: string): void {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    globalThis.localStorage.setItem(key, "true");
  }
}

/* ================================================================== */
/* RAt @280878 —— auto 模式通知                                         */
/* ================================================================== */

export function AutoModeNotice({
  session,
  openURL,
  yieldToAnnouncement,
}: {
  session: unknown;
  openURL: (u: string) => void;
  yieldToAnnouncement: boolean;
}): ReactNode {
  const fromDefaultFallbackRaw = (session as { permissionModeFromDefaultFallback?: { value: boolean } }).permissionModeFromDefaultFallback;
  const modeRaw = (session as { permissionMode?: { value: string } }).permissionMode;
  const logFn = (session as { logEvent: (n: string, d?: Record<string, unknown>) => void }).logEvent;
  const fromDefaultFallback = fromDefaultFallbackRaw?.value ?? false;
  const noticeKey = fromDefaultFallback ? AUTO_DEFAULT_NOTICE_DISMISSED_KEY : AUTO_NOTICE_DISMISSED_KEY;
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  if (dismissedKey === noticeKey || isNoticeDismissed(noticeKey) || (modeRaw?.value ?? "") !== "auto" || (yieldToAnnouncement && !fromDefaultFallback)) {
    return null;
  }
  const dismiss = () => {
    dismissNotice(noticeKey);
    if (fromDefaultFallback) dismissNotice(AUTO_NOTICE_DISMISSED_KEY);
    setDismissedKey(noticeKey);
    logFn("auto_mode_notice_dismissed", { from_default_fallback: fromDefaultFallback });
  };
  return (
    <div className={Ha.container}>
      <div className={Ha.header}>
        <AutoModeIcon className={Ha.headerIcon} />
        <span className={Ha.headerTitle}>{fromDefaultFallback ? AUTO_DEFAULT_TITLE : "Auto mode is enabled"}</span>
        <div className={Ha.headerSpacer} />
        <CloseButton onClick={dismiss} />
      </div>
      <div className={Ha.body}>
        <p className={Ha.description}>{AUTO_MODE_BODY}</p>
        <ExternalLink className={Ha.learnMore} href={AUTO_PERMISSION_DOC_URL} openURL={openURL}>
          Learn more
        </ExternalLink>
      </div>
    </div>
  );
}

/* ================================================================== */
/* AAt @280920 —— auto 默认建议（KTn/GTn 常量原文）                      */
/* ================================================================== */

const AUTO_NUDGE_TITLE = "Make auto mode your default permission mode?";
const AUTO_MODE_LABELS: Record<string, string> = {
  default: "manual mode",
  plan: "plan mode",
  acceptEdits: "accept edits",
  dontAsk: "don't ask",
  bypassPermissions: "bypass permissions",
};

export function AutoDefaultNudge({
  session,
  openURL,
}: {
  session: unknown;
  openURL: (u: string) => void;
}): ReactNode {
  const typed = session as {
    autoDefaultNudge: { value: { mode?: string } | undefined };
    autoModeAvailability: { value: string };
    permissionMode: { value: string };
    setPermissionMode: (
      mode: string,
      persist?: boolean,
      isDefault?: boolean,
      opts?: { requireVerdict: boolean },
    ) => Promise<string | void>;
    logEvent: (n: string, d?: Record<string, unknown>) => void;
  };
  const [resolving, setResolving] = useState(false);
  const nudge = typed.autoDefaultNudge.value;
  const shown = !!nudge && typed.autoModeAvailability.value !== "unavailable";
  useEffect(() => {
    if (shown) typed.logEvent("auto_default_nudge_shown", { current_mode: (nudge as { mode?: string })?.mode });
  }, [shown, nudge, session]);
  if (!shown || !nudge) return null;
  async function resolve(choice: "accept" | "decline") {
    if (resolving) return;
    setResolving(true);
    if (choice === "accept") {
      const previous = typed.permissionMode.value;
      let verdict: string | void;
      try {
        verdict = await typed.setPermissionMode("auto", true, true, { requireVerdict: true });
      } catch {
        setResolving(false);
        return;
      }
      if (verdict === "refused") {
        typed.permissionMode.value = previous;
        setResolving(false);
        return;
      }
      if (verdict === "noPush") {
        setResolving(false);
        return;
      }
    }
    typed.autoDefaultNudge.value = undefined;
    typed.logEvent("auto_default_nudge_resolved", {
      choice: choice,
      current_mode: (nudge as { mode?: string }).mode,
    });
  }
  return (
    <div className={Ha.container}>
      <div className={Ha.header}>
        <AutoModeIcon className={Ha.headerIcon} />
        <span className={Ha.headerTitle}>{AUTO_NUDGE_TITLE}</span>
      </div>
      <div className={Ha.body}>
        <p className={Ha.description}>{AUTO_MODE_BODY}</p>
        <ExternalLink className={Ha.learnMore} href={AUTO_PERMISSION_DOC_URL} openURL={openURL}>
          Learn more
        </ExternalLink>
        <div className={Ha.actions}>
          <Button variant="primary" onClick={() => void resolve("accept")}>
            Yes, set auto mode as my default
          </Button>
          <Button onClick={() => void resolve("decline")}>
            No, keep {AUTO_MODE_LABELS[(nudge as { mode?: string }).mode ?? ""] ?? (nudge as { mode?: string }).mode}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/* zAt @281127 —— 启动公告条（MAt/OAt/PAt/FAt 全量）                     */
/* ================================================================== */

/** MAt @281105 —— 公告 payload 解析 */
function parseAnnouncement(value: unknown): { id: string; text: string; title?: string; footer?: string } | null {
  if (typeof value !== "string" || value.length === 0) return null;
  try {
    const parsed = JSON.parse(value) as { id?: unknown; text?: unknown; title?: unknown; footer?: unknown };
    if (typeof parsed.id !== "string" || typeof parsed.text !== "string") return null;
    return {
      id: parsed.id,
      text: parsed.text,
      title: typeof parsed.title === "string" ? parsed.title : undefined,
      footer: typeof parsed.footer === "string" ? parsed.footer : undefined,
    };
  } catch {
    return null;
  }
}
/** PAt —— 公告关闭键 */
function dismissedKeyFor(id: string): string {
  return `claude-vscode-startup-announcement-dismissed:${id}`;
}
/** OAt —— 是否已关闭 */
function isAnnouncementDismissed(id: string): boolean {
  return globalThis.localStorage?.getItem(dismissedKeyFor(id)) === "true";
}
/** jLe —— 公告 id 混淆（@28110x，待还原） */
const jLe = ((id: string) => id) as unknown as (id: string) => string;

export function StartupAnnouncement({ session }: { session: unknown }): ReactNode {
  const cfg = (session as { config?: { value?: { experimentGates?: { startup_announcement?: unknown } } } }).config;
  const log = (session as { logEvent: (n: string, d?: Record<string, unknown>) => void }).logEvent;
  useSignals();
  const announcement = parseAnnouncement(cfg?.value?.experimentGates?.startup_announcement);
  const [closed, setClosed] = useState(false);
  const visible = announcement !== null && !closed && !isAnnouncementDismissed(announcement.id);
  const lastIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (visible && announcement !== null && lastIdRef.current !== announcement.id) {
      lastIdRef.current = announcement.id;
      log("startup_announcement_notice_shown", {
        announcement_id: jLe(announcement.id),
      });
    }
  }, [visible, announcement, session]);
  if (!visible || announcement === null) return null;
  const id = announcement.id;
  function dismiss() {
    globalThis.localStorage?.setItem(dismissedKeyFor(id), "true");
    setClosed(true);
    startupAnnouncementTick.value++;
    log("startup_announcement_notice_dismissed", {
      announcement_id: jLe(id),
    });
  }
  return (
    <div className={Ha.container} data-testid="startup-announcement-notice">
      <div className={Ha.header}>
        <span className={Ha.headerTitle}>
          {announcement.title ? <span className={Ha.brand}>{announcement.title}</span> : null}
        </span>
        <div className={Ha.headerSpacer} />
        <CloseButton onClick={dismiss} />
      </div>
      <div className={Ha.body}>
        <div className={Ha.description}>
          <Markdown content={announcement.text} context={undefined} />
        </div>
        {announcement.footer ? <div className={Ha.footer}>{announcement.footer}</div> : null}
      </div>
    </div>
  );
}

/** FAt @281121 —— 公告关闭计数 signal（原版 Le(0) 真信号；dismiss 时 ++ 触发 BAt 重读） */
export const startupAnnouncementTick = new StoreSignal<number>(0);

/** BAt @281122 —— ChatArea 空态是否让位给启动公告 */
export function startupAnnouncementPending(session: unknown): boolean {
  const cfg = (session as { config?: { value?: { experimentGates?: { startup_announcement?: unknown } } } }).config;
  startupAnnouncementTick.value;
  const announcement = parseAnnouncement(cfg?.value?.experimentGates?.startup_announcement);
  return announcement !== null && !isAnnouncementDismissed(announcement.id);
}

declare function useSignals(): void;

/* ================================================================== */
/* 面板控制出口（原 zse/mA/HIe @2719xx + Nfe/sq @3719xxx —— ChatArea 挂载用） */
/* ================================================================== */

/** HIe @271913 —— 预取当前会话书签列表（revision 守卫回写） */
export function reloadSessionBookmarks(session: BookmarkSession): void {
  const id = H7(session);
  const host = session.bookmarkHost?.();
  if (id === undefined || host === undefined) return;
  const store = fA(id);
  const revision = store.revision;
  host.getSessionBookmarks(id).then(
    (bookmarks) => {
      if (store.revision === revision) store.list.value = { bookmarks: Bse(bookmarks as BookmarkEntry[]), loaded: true };
    },
    () => {},
  );
}

/** mA @271982 —— 隐藏书签面板 */
export function hideBookmarksPanel(session: BookmarkSession): void {
  const state = t0(session);
  if (state.value.visible) state.value = { ...state.value, visible: false };
}

/** zse @271978 —— 打开书签面板（sq 先关副问题；log + 预取） */
export function openBookmarksPanel(session: BookmarkSession & Partial<SideQuestionSession>, source: unknown, logEvent?: (name: string, data?: unknown) => void): void {
  const state = t0(session);
  if (!state.value.visible) logEvent?.("bookmarks_panel_opened", { source: $r(source) });
  hideSideQuestionPanel(session);
  state.value = { ...state.value, visible: true };
  reloadSessionBookmarks(session);
  // 原体 zse 尾段 @5289770:打开面板时清理失效文本缓存(仅保留 string 命中,
  // null 占位随下次 WIt 重取)——此前误转写成 list 自身 filter(()=>true) 空操作。
  const storeId = H7(session);
  if (storeId !== undefined) {
    const store = fA(storeId);
    store.texts.value = new Map([...store.texts.value].filter(([, v]) => typeof v === "string"));
  }
}

/** sq @3719xxx —— 隐藏副问题面板 */
export function hideSideQuestionPanel(session: Partial<SideQuestionSession>): void {
  const { state } = s4(session as SideQuestionSession) ?? {};
  if (state && state.value.visible) state.value = { ...state.value, visible: false, focusRequested: false };
}

/** Nfe @3719xxx —— 打开副问题面板（水合 + focusRequested） */
export function openSideQuestionPanel(session: SideQuestionSession): void {
  o4(session);
  const { state } = s4(session) ?? {};
  if (state) state.value = { ...state.value, visible: true, focusRequested: true };
}

/** t0 面板可见性（导出供 ChatArea 门控渲染） */
export function bookmarkPanelState(session: BookmarkSession): { value: { visible: boolean; selected: string | null } } {
  return t0(session);
}

/** a4 副问题状态（导出供 ChatArea 门控渲染） */
export function sideQuestionState(session: SideQuestionSession): { value: SideQuestionState } {
  return a4(session);
}
