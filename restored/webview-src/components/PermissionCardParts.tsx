/**
 * PermissionCardParts —— PermissionCard 的 4 个子组件（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   JH  @267100（Vt forwardRef，~120L）contentEditable textarea（displayName
 *       "ContentEditableInput"）：
 *       ├── B5  @267043  plaintext-only 支持探测（createElement 试探；SSR 恒 true）
 *       ├── z5  @267067  选区插入文本/换行（Range 重排 + 派发 input InputEvent）
 *       └── pse @267095  样式模块（wrapper/placeholder/input_q4zSJA）
 *       非 B5 环境：Shift+Enter 插入换行、粘贴拦截为纯文本。
 *   fse @267183  IconButton 样式（iconButton/16/20_YKLzCw）
 *   PEt/za @267188  IconButton（Vt forwardRef；iconSize 16/20 两档，title 回退 ariaLabel）
 *       （Lc @267214 Close 按钮依赖 eu 图标，非本次范围，未还原）
 *   Tb @254748/254772  ChevronDown（heroicons 20/solid；ToolRenderersWeb 未导出，本地重定义）
 *   j1 @254800/254824  ChevronUp（heroicons 20/solid；JSX 用大写别名 J1）
 *   mse @267222（Vt forwardRef）折叠按钮：folded → ChevronUp("Expand")，
 *       展开 → ChevronDown("Collapse")，aria-expanded = !folded
 *   ui @267231  权限卡样式模块（qlaBag，19 类；ui.primary 原产物即 undefined）
 *   HAn @288005  权限卡内容体分派器：Eg(toolName,ctx).permissionRequest(ctx,
 *       inputs,onInputChange,opts) → null 时回退 "Do you want to proceed with
 *       <tool>?" + details 折叠 JSON（chevron svg + inputJson）；第三参为
 *       onInputChange setter（调用点 @287927 传 setState）
 *   Eg @269634  工具渲染器注册表工厂（真身 ToolCard.resolveToolRenderer）
 *   YW/mTe @287450-287456  目的地环形轮换（localSettings→userSettings→
 *       projectSettings→session）
 *   iNt @287457  左右键 aria 提示文案
 *   OAn/FAn/BAn/gTe @287458-287490  建议解析（addRules/addDirectories/setMode；
 *       "tool:*"→tool、目录基名+"/"、>20 字符截 17+"…"、Artifact(action:reply) 特例）
 *   oNt @287491  有规则/目录建议判定（PermissionCard Ue 用）
 *   XW/Yae @287496-287510  目的地文案表 + title 悬浮表
 *   rNt/Xae/Qae @287510-287521  目的地 localStorage 持久化
 *   sNt/zAn @287522-287534  建议默认目的地（按 sNt 优先序取最小）
 *   WAn/bTe/aNt/QW @288056-288065  grant 文案规整（换行→⏎、• 前缀、full≠label
 *       时 title 悬浮）
 *   UAn @288068  "Yes, and …" 建议描述：mode 分支（acceptEdits/default）/
 *       规则 1 条/规则 2 条/规则 N 条（N-1 more）/目录 1 条/目录 N 条/
 *       无建议回退，目的地 span 可点击轮换（stopPropagation）
 *
 * hooks 语义：G=useRef B=useState Z=useEffect Vt=React.forwardRef
 *           me/na=Fragment m/k=createElement
 */

import { resolveToolRenderer } from "./ToolCard"; // Eg @269634 注册表真身
import { Fragment, forwardRef, useEffect, useRef, type ReactNode } from "react";
import type { HostContext } from "./MessageRow";
import type { PermissionRequest, PermissionSuggestion } from "./PermissionCard";

/* ------------------------------------------------------------------ */
/* 类型                                                                 */
/* ------------------------------------------------------------------ */

/** IconProps（同 ToolRenderersWeb.tsx，heroicons 图标通用形态） */
interface IconProps {
  title?: string;
  titleId?: string;
  className?: string;
}

/** PEt @267188 —— IconButton props（原解构 onClick/ariaLabel/children/iconSize/title/disabled/ariaExpanded） */
export interface IconButtonProps {
  onClick: React.MouseEventHandler<HTMLButtonElement>;
  ariaLabel: string;
  children?: ReactNode;
  iconSize?: 16 | 20;
  title?: string;
  disabled?: boolean;
  ariaExpanded?: boolean;
}

/** mse 折叠配置（$n @287823 形态：folded + onToggle） */
export interface PermissionFold {
  folded: boolean;
  onToggle: () => void;
}

/** mse @267222 props */
export interface FoldButtonProps {
  fold: PermissionFold;
}

/** HAn 选项（@287927 调用点形态） */
export interface HAnOptions {
  onClose: () => void;
  channelId: string;
  logEvent: (name: string, data?: Record<string, unknown>) => void;
  fold: PermissionFold;
  foldButtonRef: React.RefObject<HTMLElement | null>;
}

/** JH @267100 props（原解构 value/onChange/onKeyDown/placeholder/className/autoFocus） */
export interface ContentEditableInputProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  placeholder: string;
  className?: string;
  autoFocus?: boolean;
}

/** UAn @288068 props */
export interface UAnProps {
  suggestions?: PermissionSuggestion[];
  destination: string;
  onDestinationChange: (destination: string) => void;
}

/** gTe 建议描述条目（@287465 t/n） */
interface GrantDescription {
  label: string;
  full: string;
}

/** gTe setMode 解析（@287465 i） */
interface ModeChange {
  mode: string;
  destination: string;
}

/* ------------------------------------------------------------------ */
/* B5 @267043 / z5 @267067 / pse @267095 / JH @267100                   */
/* ------------------------------------------------------------------ */

/** B5 @267043 —— contentEditable="plaintext-only" 支持探测（无 document 恒 true） */
const B5 = (() => {
  if (typeof document === "undefined") return true;
  try {
    const e = document.createElement("div");
    e.contentEditable = "plaintext-only";
    return e.contentEditable === "plaintext-only";
  } catch {
    return false;
  }
})();

/** z5 @267067 —— 选区插入文本（\r\n? → \n；Range 重排后派发 input InputEvent） */
function z5(e: HTMLElement, t: string): boolean {
  t = t.replace(/\r\n?/g, "\n");
  const n = window.getSelection();
  if (!n || n.rangeCount === 0) return false;
  const i = n.getRangeAt(0);
  if (!e.contains(i.commonAncestorContainer)) return false;
  i.deleteContents();
  const o = document.createTextNode(t);
  i.insertNode(o);
  i.setStartAfter(o);
  i.collapse(true);
  n.removeAllRanges();
  n.addRange(i);
  e.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: t,
    }),
  );
  return true;
}

/* 样式模块：pse（q4zSJA @267095——未入 styles.ts，本地内联） */
const pse = {
  wrapper: "wrapper_q4zSJA",
  placeholder: "placeholder_q4zSJA",
  input: "input_q4zSJA",
} as const;

/** JH @267100 —— contentEditable textarea（Vt forwardRef；fallback ref + textContent 同步） */
const JH = forwardRef<HTMLDivElement, ContentEditableInputProps>(
  function ContentEditableInput(
    {
      value: e,
      onChange: t,
      onKeyDown: n,
      placeholder: i,
      className: o,
      autoFocus: r,
    },
    s,
  ) {
    const a = useRef<HTMLDivElement>(null);
    // 原文 l = s || a（调用点恒传 ref 对象，故可安全收敛为 RefObject）
    const l = (s || a) as React.RefObject<HTMLDivElement>;
    useEffect(() => {
      if (l.current) {
        if ((l.current.textContent || "") !== e) l.current.textContent = e;
      }
    }, [e, l]);
    useEffect(() => {
      if (r && l.current) l.current.focus();
    }, [r, l]);
    const c = () => {
      if (l.current) {
        const p = l.current.textContent || "";
        t(p);
      }
    };
    const d = (p: React.KeyboardEvent<HTMLDivElement>) => {
      // 非 plaintext-only 环境：Shift+Enter 手动插入换行
      if (!B5 && p.key === "Enter" && p.shiftKey && !p.nativeEvent.isComposing) {
        p.preventDefault();
        p.stopPropagation();
        if (l.current) z5(l.current, "\n");
        return;
      }
      n?.(p);
    };
    const u = (p: React.ClipboardEvent<HTMLDivElement>) => {
      // 非 plaintext-only 环境：粘贴拦截为纯文本
      if (!B5) {
        const f = p.clipboardData?.getData("text/plain");
        if (f) {
          p.preventDefault();
          if (l.current) z5(l.current, f);
        }
      }
    };
    const h = !e;
    return (
      <div className={`${pse.wrapper} ${o || ""}`}>
        {h && (
          <div className={pse.placeholder} aria-hidden="true">
            {i}
          </div>
        )}
        <div
          ref={l}
          className={pse.input}
          contentEditable="plaintext-only"
          role="textbox"
          aria-multiline="true"
          aria-label={i}
          onInput={c}
          onKeyDown={d}
          onPaste={u}
          spellCheck={false}
          suppressContentEditableWarning={true}
        />
      </div>
    );
  },
);
JH.displayName = "ContentEditableInput";

/* ------------------------------------------------------------------ */
/* fse @267183 / PEt @267188 / Tb @254772 / j1 @254824 / mse @267222     */
/* ------------------------------------------------------------------ */

/* 样式模块：fse（YKLzCw @267183——未入 styles.ts，本地内联） */
const fse = {
  iconButton: "iconButton_YKLzCw",
  iconButton16: "iconButton16_YKLzCw",
  iconButton20: "iconButton20_YKLzCw",
} as const;

/** PEt @267188 —— IconButton（Vt forwardRef；za 别名；iconSize 16/20 两档） */
const PEt = forwardRef<HTMLButtonElement, IconButtonProps>(function PEtIcon(
  {
    onClick: t,
    ariaLabel: n,
    children: i,
    iconSize: o,
    title: r,
    disabled: s,
    ariaExpanded: a,
  },
  l,
) {
  const c = o === 16 ? fse.iconButton16 : fse.iconButton20;
  return (
    <button
      ref={l}
      type="button"
      className={`${fse.iconButton} ${c}`}
      onClick={t}
      aria-label={n}
      title={r ?? n}
      disabled={s}
      aria-expanded={a}
    >
      {i}
    </button>
  );
});
const Za = PEt; // JSX 大写别名（za）

/** Tb @254748/254772 —— ChevronDown（heroicons 20/solid；本地重定义） */
const Tb = forwardRef<SVGSVGElement, IconProps>(function TbIcon(
  { title, titleId, ...rest }: IconProps,
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

/** j1 @254800/254824 —— ChevronUp（heroicons 20/solid；本地重定义） */
const j1 = forwardRef<SVGSVGElement, IconProps>(function J1Icon(
  { title, titleId, ...rest }: IconProps,
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        fillRule="evenodd"
        d="M9.47 6.47a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 1 1-1.06 1.06L10 8.06l-3.72 3.72a.75.75 0 0 1-1.06-1.06l4.25-4.25Z"
        clipRule="evenodd"
      />
    </svg>
  );
});
const J1 = j1; // JSX 大写别名

/** mse @267222 —— 折叠按钮（Vt forwardRef；folded → ChevronUp/Expand） */
const mse = forwardRef<HTMLButtonElement, FoldButtonProps>(function Mse(
  { fold: t },
  n,
) {
  return (
    <Za
      ref={n}
      onClick={t.onToggle}
      ariaLabel={t.folded ? "Expand" : "Collapse"}
      ariaExpanded={!t.folded}
    >
      {t.folded ? <J1 /> : <Tb />}
    </Za>
  );
});

/* ------------------------------------------------------------------ */
/* ui @267231 —— 权限卡样式模块（qlaBag，19 类，本地内联）                */
/* ------------------------------------------------------------------ */

const ui = {
  permissionRequestContainer: "permissionRequestContainer_qlaBag",
  permissionRequestContainerBackground:
    "permissionRequestContainerBackground_qlaBag",
  permissionRequestContent: "permissionRequestContent_qlaBag",
  permissionRequestHeader: "permissionRequestHeader_qlaBag",
  foldButton: "foldButton_qlaBag",
  folded: "folded_qlaBag",
  foldsToTitle: "foldsToTitle_qlaBag",
  buttonContainer: "buttonContainer_qlaBag",
  keyboardHints: "keyboardHints_qlaBag",
  skillNote: "skillNote_qlaBag",
  permissionPath: "permissionPath_qlaBag",
  permissionRequestInput: "permissionRequestInput_qlaBag",
  permissionRequestDescription: "permissionRequestDescription_qlaBag",
  chevron: "chevron_qlaBag",
  inputJson: "inputJson_qlaBag",
  button: "button_qlaBag",
  rejectMessageInput: "rejectMessageInput_qlaBag",
  shortcutNum: "shortcutNum_qlaBag",
  destinationLink: "destinationLink_qlaBag",
} as const;

/* ------------------------------------------------------------------ */
/* 目的地轮换与建议解析（@287450-287534）                                */
/* ------------------------------------------------------------------ */

/** YW @287450 —— 目的地顺序 */
const YW: string[] = ["localSettings", "userSettings", "projectSettings", "session"];

/** mTe @287451 —— 目的地环形轮换（±1；未知值回 localSettings） */
export function mTe(e: string, t: number): string {
  const n = YW.indexOf(e);
  if (n === -1) return YW[0]!;
  const i = YW.length;
  return YW[(n + t + i) % i]!;
}

/** iNt @287457 —— 左右键改目的地（aria 提示） */
export const iNt = "Left or Right arrow changes where this is saved";

/** OAn @287458 —— "tool:*" → tool */
function OAn(e: string): string | null {
  return e.match(/^(.+):\*$/)?.[1] ?? null;
}

/** FAn @287461 —— 目录基名（截最后一段） */
function FAn(e: string): string {
  return e.split(/[/\\]/).pop() || e;
}

/** Yk @190254 —— Artifact 工具名 */
const Yk = "Artifact";

/** BAn @287464 —— 规则特例文案 */
const BAn: Record<string, string> = {
  [`${Yk}(action:reply)`]: "replies to comments on artifacts",
};

/** gTe @287465 —— suggestions 解析为规则/目录/mode 三类描述 */
function gTe(e: PermissionSuggestion[]): {
  ruleDescriptions: GrantDescription[];
  directoryDescriptions: GrantDescription[];
  modeChange: ModeChange | null;
} {
  const t: GrantDescription[] = [];
  const n: GrantDescription[] = [];
  let i: ModeChange | null = null;
  for (const o of e) {
    if (o.type === "addRules") {
      for (const r of (o.rules as Array<{ toolName: string; ruleContent?: string | null }> | undefined) ?? []) {
        const s = `${r.toolName}(${r.ruleContent ?? ""})`;
        const a = BAn[s];
        if (a !== undefined) t.push({ label: a, full: s });
        else if (r.ruleContent) {
          const l = OAn(r.ruleContent);
          if (l) t.push({ label: l, full: r.ruleContent });
          else {
            const c = [...r.ruleContent];
            const d = c.length > 20 ? c.slice(0, 17).join("") + "…" : r.ruleContent;
            t.push({ label: d, full: r.ruleContent });
          }
        } else t.push({ label: r.toolName, full: r.toolName });
      }
    } else if (o.type === "addDirectories") {
      for (const r of (o.directories as string[] | undefined) ?? [])
        n.push({ label: `${FAn(r)}/`, full: r });
    } else if (o.type === "setMode") {
      i = { mode: o.mode as string, destination: o.destination as string };
    }
  }
  return { ruleDescriptions: t, directoryDescriptions: n, modeChange: i };
}

/** oNt @287491 —— 存在规则/目录建议判定（PermissionCard Ue 用） */
export function oNt(e: PermissionSuggestion[] | undefined | null): boolean {
  if (!e || e.length === 0) return false;
  const { ruleDescriptions: t, directoryDescriptions: n } = gTe(e);
  return t.length > 0 || n.length > 0;
}

/** XW @287496 —— 目的地文案表（点击轮换 span 文本 + _g 播报） */
export const XW: Record<string, string> = {
  localSettings: "this project (just you)",
  userSettings: "all projects",
  projectSettings: "this project (shared)",
  session: "this session",
  cliArg: "startup options",
};

/** Yae @287502 —— 目的地 title 悬浮表 */
export const Yae: Record<string, string> = {
  localSettings: "Saves to .claude/settings.local.json (gitignored)",
  userSettings: "Saves to ~/.claude/settings.json",
  projectSettings: "Saves to .claude/settings.json (shared with team)",
  session: "Only for this session (not saved)",
  cliArg: "From options set when the session started",
};

/** rNt @287510 —— localStorage 键 */
const rNt = "claude-vscode-permission-destination";

/** Xae @287511 —— 读取持久化目的地（非法值回 null） */
export function Xae(): string | null {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    const e = globalThis.localStorage.getItem(rNt);
    if (e && YW.includes(e)) return e;
  }
  return null;
}

/** Qae @287518 —— 写入持久化目的地 */
export function Qae(e: string): void {
  if (typeof globalThis !== "undefined" && globalThis.localStorage)
    globalThis.localStorage.setItem(rNt, e);
}

/** sNt @287522 —— 目的地优先序（取默认用） */
const sNt: string[] = ["userSettings", "projectSettings", "localSettings", "session", "cliArg"];

/** zAn @287529 —— 建议默认目的地（sNt 序最小者） */
export function zAn(e: PermissionSuggestion[] | undefined | null): string | undefined {
  if (!e?.length) return;
  return e
    .map((t) => t.destination)
    .sort((t, n) => sNt.indexOf(t as string) - sNt.indexOf(n as string))[0] as
    | string
    | undefined;
}

/* ------------------------------------------------------------------ */
/* WAn/bTe/aNt/QW @288056-288065 / HAn @288005 / UAn @288068            */
/* ------------------------------------------------------------------ */

/** WAn @288056 —— 换行族字符 */
const WAn = /\r\n|[\r\n\v\f\u0085\u2028\u2029]/g;

/** bTe @288057 —— 换行规整为 ⏎ */
function bTe(e: string): string {
  return e.replace(WAn, "⏎");
}

/** aNt @288060 —— title 悬浮条目（• 前缀，逐行） */
function aNt(e: string): string {
  return `• ${bTe(e)}`;
}

/** QW @288063 —— grant 标签（full ≠ label 时 title 悬浮完整内容） */
function QW({ grant: e }: { grant: GrantDescription }): ReactNode {
  const t = bTe(e.label);
  const n = bTe(e.full);
  return <span title={n !== t ? n : undefined}>{t}</span>;
}

/**
 * Eg @269634 —— 工具渲染器注册表工厂。
 * 真身见 ToolCard.resolveToolRenderer（24 个 uo 子类 + QEe/cIe/Sse fallback）；
 * AskUserQuestion / ExitPlanMode / Bash 的 permissionRequest 特殊 UI 都在各自类里，
 * 这里只做转发，缺省（uo 基类）返回 null 由 HAn 落通用文案。
 */
const Eg = ((toolName: string, ctx: HostContext) => resolveToolRenderer(toolName, ctx)) as unknown as (
  toolName: string,
  ctx: HostContext,
) => {
  name: string;
  permissionRequest?: (
    ctx: HostContext,
    inputs: unknown,
    // 原体 @267588:permissionRequest 第三参语义 = onInputChange(渲染器按函数回写)
    onInputChange: unknown,
    opts: HAnOptions,
  ) => ReactNode | null;
};

/** HAn @288005 —— 权限卡内容体分派器。
 *  第三参 = onInputChange setter:原体 @287927 调用点传 [y,b]=B(null) 的 setState b
 *  (原体 @287555),@288006 把它原样透传给 permissionRequest 第三参;AskUserQuestion
 *  (@267588)/Bash 等渲染器把它当函数回写编辑后的 inputs——传值(初值 null)会在
 *  渲染器回写处挂载即 TypeError。 */
export function HAn(
  e: HostContext,
  t: PermissionRequest,
  onInputChange: (inputs: unknown) => void,
  i: HAnOptions,
): ReactNode {
  // 原版直接把 t.inputs 交给渲染器；wire 上有缺 inputs 的请求（如只有 toolName 的
  // 权限提示），那时渲染器会读到 undefined.description 崩掉 —— 空对象兜底。
  const r = Eg(t.toolName, e).permissionRequest?.(e, t.inputs ?? {}, onInputChange, i) ?? null;
  if (r) return r;
  return (
    <Fragment>
      <div className={ui.permissionRequestHeader}>
        {/* 原文 k(me, ["Do you want to proceed with ", strong(toolName), "?"]) */}
        Do you want to proceed with <strong>{t.toolName}</strong>?
      </div>
      <div className={ui.permissionRequestDescription}>
        {/* 原文 Object.keys(t.inputs)（调用时恒已定义） */}
        {Object.keys(t.inputs ?? {}).length > 0 && (
          <details>
            <summary>
              <span>Details</span>
              <svg
                className={ui.chevron}
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M3 4.5L6 7.5L9 4.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </summary>
            <pre className={ui.inputJson}>{JSON.stringify(t.inputs, null, 2)}</pre>
          </details>
        )}
      </div>
    </Fragment>
  );
}

/** UAn @288068 —— "Yes, and …" 建议描述（目的地 span 点击轮换） */
export function UAn({
  suggestions: e,
  destination: t,
  onDestinationChange: n,
}: UAnProps): ReactNode {
  const i = (c: React.MouseEvent<HTMLSpanElement>) => {
    c.stopPropagation();
    n(mTe(t, 1));
  };
  const o = "Yes, and don't ask again";
  if (!e || e.length === 0) return "Yes, and don't ask again";
  const { ruleDescriptions: r, directoryDescriptions: s, modeChange: a } = gTe(e);
  if (r.length === 0 && s.length === 0 && a) {
    if (a.mode === "acceptEdits") return "Yes, allow all edits this session";
    if (a.mode === "default") return "Yes, return to normal mode";
    return "Yes, and don't ask again";
  }
  const l = (
    <span className={ui.destinationLink} onClick={i} title={Yae[t]}>
      {XW[t]}
    </span>
  );
  if (r.length > 0) {
    const [c, d] = r;
    if (c && r.length === 1)
      return (
        <Fragment>
          Yes, allow <QW grant={c} /> for {l}
        </Fragment>
      );
    if (c && d && r.length === 2)
      return (
        <Fragment>
          Yes, allow <QW grant={c} /> and <QW grant={d} /> for {l}
        </Fragment>
      );
    if (c)
      return (
        <Fragment>
          Yes, allow <QW grant={c} /> and{" "}
          <span title={r.slice(1).map((u) => aNt(u.full)).join("\n")}>
            {r.length - 1} more
          </span>{" "}
          for {l}
        </Fragment>
      );
  }
  if (s.length > 0) {
    const [c] = s;
    if (c && s.length === 1)
      return (
        <Fragment>
          Yes, allow access to <QW grant={c} /> for {l}
        </Fragment>
      );
    return (
      <Fragment>
        Yes, allow access to{" "}
        <span title={s.map((d) => aNt(d.full)).join("\n")}>{s.length} directories</span>{" "}
        for {l}
      </Fragment>
    );
  }
  return "Yes, and don't ask again";
}

export { JH, mse };
