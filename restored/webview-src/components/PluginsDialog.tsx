/**
 * PluginsDialog —— Plugins / Marketplaces 管理对话框（原版 webview 逆向还原）。
 *
 * 原始符号：oFt @ index.pretty.js 行 300505-302379（全函数 ~1874 行，JSX 1:1 全量翻译）。
 * 随本组件同模块还原的依赖（同文件内联，保留原符号名 + 行号）：
 *   - 确认弹窗 nC @297466、选项表单 HPt @297628、开关 zPt @297532 / Sh @274554、
 *     图标按钮 za(PEt) @267188、heroicons woe/u7e/lH/g7e @255061/255229/255374/255402、
 *     官方徽标 Lg @281286、文本辅助 Lt/NA/DA/i9/FA/mRe/KPt 等、
 *     动作失败 spec 家族 $Ot/OA/iC/EOn/IOn/ROn/AOn/kOn/VOt @299697-300284、
 *     规格 builder jOt/qOt/KOt/GOt/ORe/ZOt/YOt/XOt @300285-300391。
 *
 * CSS 模块（styles.ts 未收录哈希，按规则本文件内联，原键名 + 哈希 1:1）：
 *   - Wt（yumWmQ，58 类）var Wt @ index.pretty.js 行 297556-297614 —— 本对话框主体。
 *   - cU（iGpD1w，4 类）@297460-297465 —— nC 弹窗正文。
 *   - Ee（IHCQeQ，54 类）var Ee @278580-278636 —— HPt 表单（McpDialog 亦内联一份）。
 *   - Zw（0c4GDA，8 类）@274544-274553 —— Sh 开关轨道。
 *   - fse（YKLzCw）styles.ts 已导出 stylesYKLzCw，直接 import（za 图标按钮）。
 *
 * hooks 语义（行为证据）：G=useRef  B=useState  Z=useEffect  ni=useLayoutEffect
 *            At=useMemo  nc=useId  Dt=useSignals（文件底部 declare）
 *            me=Fragment  m/k=createElement（此处已还原为字面 JSX）
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   r/s       当前 tab（"plugins" | "marketplaces"）
 *   a/l       列表加载中；c/d  市场输入框待聚焦标志
 *   u         市场输入框 ref（tab 切到 marketplaces 且 c 时聚焦）
 *   h/p       available 列表读取中；f/g  可安装插件列表；y/b  已安装插件列表
 *   _/x       available 读取状态（"not yet" | "read" | "failed"）；w  读取错误 ref
 *   C         y 的 ref 镜像（异步回调内读最新列表，避免闭包过期）
 *   S/E       插件搜索词；I/L  reload 失败标志；R  重启横幅（signal || I）
 *   D/V       reload 失败确认弹窗；q/F  首次加载失败文案；z/oe  操作错误文案
 *   te/pe     marketplace 列表；X/O  添加市场输入词；Q/de  待安装的 available 项
 *   U/We      添加市场进行中；Ue/Be  正在移除的市场名；De/tt  正在更新的插件 key
 *   at/je     更新结果提示行；mt/wt  链接市场被拒详情弹窗；Ot/Cn  MCP 服务器列表
 *   si/yi     卸载相关确认弹窗状态；$n/ji  弹窗 busy 文案；io/Re  弹窗错误文案
 *   Tn/ei     复制错误时的兜底错误文案；pi  si 的 ref 镜像
 *   Pn/yt     动作失败规格弹窗（spec + busy/error/action/retry/detail）
 *   we/pt     安装后高亮的已安装插件 source；Xt  Pn 的 ref 镜像
 *   Rn/zn     spec→自增 id 的 WeakMap（弹窗 key 稳定）；gs  accept 命令冷却截止 ref
 *   Wr/oo/wo  弹窗排队（对话框打开期间产生的 spec 依次弹出）
 *   Yn/ls     卸载进行中（row 模式）；$s/Uu  选项表单状态；Gn/qo  保存选项进行中
 *   _r/Ko     选项加载失败弹窗；Ur/ee  正在打开选项的插件 id
 *   ce/fe/xe  选项队列进行中 ref / 待开选项队列 ref / 对话框容器 ref
 *   Je        useId（aria-labelledby）；qe  _5 焦点陷阱的 trapTab
 * 回调清单（原符号）：
 *   Ut/sn  打开/关闭卸载弹窗  On  按 id/名查 available  xi  名称上下文（bo 的第 3 参）
 *   bo/Xi  kh 错误 → 弹窗状态/入队  _n  刷新全部列表  Ce  首次加载  Mt  读 available
 *   yn  静默刷新（返回 installed）  fr/Go  链接市场补加  qs  Esc/焦点陷阱
 *   Ks  reloadPlugins  Sa  重启兜底 + 静默刷新  Lr  更新动画包裹  Ac  动作执行
 *   Gs  动作后处理  lu  统一动作入口  Od  弹窗内异步包装  od  批量启停（依赖链）
 *   cu  启停入口  jb/ec/vm  重试/选择/移除市场规格  _p  弹窗按钮 step 分发
 *   yp  安装（选 scope 前置）  xp/qb/wp  选项表单队列  yy  保存选项  rd  关闭
 *   yf/Vu  卸载（含 saved-data 确认）  _m  更新入口  c0/Dg  失败弹窗 props
 *   d0  行内启停  $u  重启  ym  复制错误  ik  卸载弹窗 props
 *   xm  加载失败横幅  He  排序后的 available  $t/ft/vt  两个 tab 内容/分发
 *   ie  添加市场提交  Ne  刷新市场
 */

import {
  Fragment,
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";
import type * as React from "react";
import type { HostContext } from "./MessageRow";
import { stylesYKLzCw as fse } from "../styles";
import {
  Roe,
  documentHasFocus,
  focusInOtherDialog,
  isTopmostStatic,
  useFocusTrap,
} from "../overlay";

/* ------------------------------------------------------------------ */
/* 占位基建（与 ChatArea/ChatComposer 同款）                            */
/* ------------------------------------------------------------------ */

/** 待还原子组件占位：JSX 调用形态 1:1，实现按行号还原 */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}

/** 非组件辅助占位：调用形态 1:1，实现按行号还原 */
function hp<T>(symbol: string, _line: number): T {
  return undefined as unknown as T;
}

/* tr @272172 —— 通用对话框外壳（overlay + 焦点陷阱 + 按钮组；placeholders.ts
 *   已有同名 Dialog 占位，此处按规则本文件内联真实实现，不改 placeholders.ts）。
 *   ou=f3sAzg 样式模块；oH=Exn @254670 返回箭头；za=PEt 图标按钮；
 *   Lc=PEt+eu 关闭按钮（本文件已有 IconButton=za，XMarkIcon=eu 局部补充）；
 *   _5 焦点陷阱（@255632，本文件已有本地实现，oFt 仅消费 trapTab）。 */

/** ou @272159 —— 对话框样式模块（f3sAzg，11 类） */
const ou = {
  overlay: "overlay_f3sAzg",
  dialog: "dialog_f3sAzg",
  scrollInside: "scrollInside_f3sAzg",
  sized: "sized_f3sAzg",
  content: "content_f3sAzg",
  header: "header_f3sAzg",
  title: "title_f3sAzg",
  actions: "actions_f3sAzg",
  secondaryButton: "secondaryButton_f3sAzg",
  primaryButton: "primaryButton_f3sAzg",
  shortcut: "shortcut_f3sAzg",
} as const;

/** oH @254670 —— heroicons ArrowLeft（返回） */
function BackIcon(): React.ReactNode {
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
        d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 0 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** 对话框按钮定义（tr 的 buttons 形状） */
interface DialogButton {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  /** 单键快捷（f() 中按键触发） */
  shortcut?: string;
}

/** tr @272172 —— 通用对话框外壳（placeholders.ts re-export 恢复，2026-11-17） */
export function Dialog({
  title,
  onClose,
  children,
  buttons,
  showCloseButton = true,
  closeOnClickOutside = true,
  maxWidth = 500,
  width,
  onBack,
  scrollInside = false,
}: {
  title: React.ReactNode;
  onClose: () => void;
  children?: React.ReactNode;
  buttons?: DialogButton[];
  showCloseButton?: boolean;
  closeOnClickOutside?: boolean;
  maxWidth?: number;
  width?: number;
  onBack?: () => void;
  scrollInside?: boolean;
}): React.ReactNode {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const id = useId();
  // 原体 @272186 传的是聚焦函数本身。此前写死 () => false → overlay 的
  // entry.initialFocus 恒假,pullFocus("window") 把焦点拉回时落在 role="dialog" 容器上,
  // 直接敲回车无效(挂载时的初始聚焦不受影响,那个 effect 自己调了 initialFocus)。
  const { trapTab } = _5(dialogRef, initialFocus);
  // 挂载/按钮变化 → 初始焦点（primary → actions 内首个可用按钮）
  useEffect(() => {
    if (dialogRef.current && (!Loe(dialogRef.current) || Toe_(dialogRef.current) || !Z_())) return;
    if (!initialFocus()) dialogRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buttons]);
  function initialFocus(): boolean {
    const primary = dialogRef.current?.querySelector(`.${ou.primaryButton}:not([disabled])`);
    if (primary) {
      (primary as HTMLElement).focus();
      return true;
    }
    const action = dialogRef.current?.querySelector(`.${ou.actions} button:not([disabled])`);
    if (action) {
      (action as HTMLElement).focus();
      return true;
    }
    return false;
  }
  // 键盘：Esc 关闭；Tab 走焦点陷阱；buttons 定义的单键快捷触发
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "Tab") {
      trapTab(event);
      return;
    }
    if (buttons) {
      const match = buttons.find((b) => b.shortcut === event.key && !b.disabled);
      if (match) {
        event.preventDefault();
        match.onClick();
      }
    }
  }
  function onOverlayClick() {
    if (closeOnClickOutside) onClose();
  }
  // overlay 自身点击才关闭（mousedown 阻断文本选择误关）
  function onMouseDown(event: React.MouseEvent) {
    if (event.target === event.currentTarget) event.preventDefault();
  }
  return (
    <div className={ou.overlay} onClick={onOverlayClick} onMouseDown={onMouseDown}>
      <div
        className={[ou.dialog, scrollInside ? ou.scrollInside : "", width === undefined ? "" : ou.sized]
          .filter(Boolean)
          .join(" ")}
        style={{
          maxWidth,
          width: width === undefined ? undefined : `min(${width}px, 100vw - 32px)`,
        }}
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        onKeyDown={onKeyDown}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
      >
        <div className={ou.header}>
          {onBack && (
            <IconButton ariaLabel="Back" onClick={onBack}>
              <BackIcon />
            </IconButton>
          )}
          <h3 className={ou.title} id={id}>
            {title}
          </h3>
          {showCloseButton && <CloseButton onClick={onClose} />}
        </div>
        <div className={ou.content}>{children}</div>
        {buttons && buttons.length > 0 && (
          <div className={ou.actions}>
            {buttons.map((button, index) => (
              <button
                key={index}
                type="button"
                onClick={button.onClick}
                disabled={button.disabled}
                className={button.primary ? ou.primaryButton : ou.secondaryButton}
              >
                {button.shortcut && <span className={ou.shortcut}>{button.shortcut}</span>}
                {button.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Z_/Loe/Roe/Toe/_5 真身在 webview-src/overlay.ts（全局叠加层与焦点子系统）；
 *   此处保留同名别名，调用形态与原符号一致（tr 初始焦点门控 + Tab 循环）。 */
const Z_ = documentHasFocus;
const Loe = isTopmostStatic;
const Roe_ = Roe;
const Toe_ = focusInOtherDialog;
const _5 = useFocusTrap;

/** Lc @267214 —— 弹窗关闭按钮（PEt + eu=XMark；本文件 g7e 为同一图标） */
const CloseButton = forwardRef<HTMLButtonElement, { onClick?: () => void }>(function CloseButton(
  { onClick },
  ref,
) {
  return (
    <IconButton ref={ref} onClick={onClick} ariaLabel="Close">
      <CloseIcon />
    </IconButton>
  );
});

/* FOt @299630 —— 市场来源显示清洗（TOt/rOn/oOn URL 归一化 + 密钥脱敏链）。
 *   全链还原（Rk @178367、eOt/_le/QPt/tOt @298161-298270、脱敏子系统
 *   @299309-299601）；失败候选回退 $b="[redacted URL]"。 */
const $b = "[redacted URL]";
const ARe = /^(?:(?:file:\/\/)?[a-z]:(?:\\|\/(?!\/))|\\\\)/i;
const Cle = "(^|[^a-z0-9+.-]|%[0-9a-f]{2})";
const hOn = "https?|wss?|ftps?";
const DOt = "ssh\\+git|git\\+ssh|ssh|git";
const pOn = new RegExp(
  `[a-z](?:[a-z0-9+.-]{1,31}:\\/+|:\\/\\/)|(?:https?|ftps?):(?!\\/)|${Cle}(?:wss?|file):(?!\\/)|${Cle}(?:${DOt}):(?!\\/)(?=[^@/?#\\s]*?(?::|%3a))`,
  "i",
);
const tOn = /[$\x60|;&<>()\s]/,
  nOn = /[/.@:~*?\\]/;
const aOn = /:|%3a/i;

/** Rk @178367 —— 首个分隔符前截取 */
function Rk(e: string, t: string): string {
  let n = e.indexOf(t);
  return n === -1 ? e : e.slice(0, n);
}
/** gRe @298150 —— 安全 new URL */
function gRe(e: string): URL | null {
  try {
    return new URL(e);
  } catch {
    return null;
  }
}
/** bRe @298156 —— 百分号解码（%00 保留） */
function bRe(e: string): string {
  return e.replace(/%([0-9A-Fa-f]{2})/g, (t, n) => {
    let i = parseInt(n, 16);
    return i === 0 ? t : String.fromCharCode(i);
  });
}
/** JPt @298255 —— 去掉端口号（0-65535 外视为非法） */
function JPt(e: string): string {
  let t = e.indexOf(":"),
    n = e.slice(t + 1);
  if (t === -1 || !/^[ \t\n\v\f\r]*[+-]?\d+$/.test(n)) return e;
  let i = Number.parseInt(n.trim(), 10);
  return i >= 0 && i < 65536 ? e.slice(0, t) : e;
}
/** tOt @298187 —— [@[] 括号定位 */
function tOt(e: string, t: string): { open: number; close: number; cut: number } {
  let n = e.indexOf("@["),
    i = n === -1 ? 0 : n + 1,
    o = e[i] === "[" ? i : -1,
    r = o === -1 ? -1 : e.indexOf("]", o + 1),
    s = e.indexOf(t, r === -1 ? 0 : r + 1);
  return { open: o, close: r, cut: s };
}
/** QPt @298196 —— scp 风格 host/path 拆分 */
function QPt(e: string, t: string): { host: string; path: string } | null {
  let { open: n, close: i, cut: o } = tOt(e, t),
    r = n === -1 ? 0 : n,
    s = e.indexOf("/");
  if (t === ":" && (o === -1 || (s !== -1 && s < e.indexOf(":")))) return null;
  let a = o === -1 ? "" : e.slice(t === ":" ? o + 1 : o);
  if (i !== -1) {
    let u = e.slice(i + 1, o === -1 ? e.length : o),
      h = e.slice(0, r) + e.slice(r + 1, i),
      p = JPt(u) !== u ? h : JPt(h),
      f = p.slice(p.lastIndexOf("@") + 1),
      g = gRe(`ssh://[${f}]/`)?.hostname;
    return f ? { host: g || f, path: a } : null;
  }
  let l = o === -1 ? e : e.slice(0, o),
    c = l.slice(l.lastIndexOf("@") + 1);
  if (c.startsWith("[")) return null;
  let d = t === "/" ? c.replace(/:\d*$/, "") : c;
  return d ? { host: d, path: a } : null;
}
/** _le @298216 —— 百分号序列解码（%00 保留、失败回退字节解码） */
function _le(e: string): string {
  return e.replace(/(?:%(?!00)[0-9A-Fa-f]{2})+/g, (t) => {
    try {
      return decodeURIComponent(t);
    } catch {
      return bRe(t);
    }
  });
}
/** eOt @298161 —— 仓库地址 host/path 抽取 */
function eOt(e: string, opts?: { asRewritten?: boolean }): { host: string; path: string } | null {
  let t = opts?.asRewritten ?? false;
  let n = e.trimStart(),
    i = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(n);
  if (i) {
    let o = i[1]?.toLowerCase();
    if (o === "file") return null;
    if (o === "http" || o === "https") {
      let r = gRe(n);
      return r?.hostname ? { host: r.hostname, path: r.pathname } : null;
    }
    return QPt(_le(n.slice(i[0].length)), "/");
  }
  return QPt(t ? _le(n) : n, ":");
}
/** Rg @299523 —— 去前导空白与 \t\n\r */
function Rg(e: string): string {
  return e.replace(/^[\u0000-\u0020]+/, "").replace(/[\t\n\r]/g, "");
}
/** DRe @299521 —— 非 ssh 系协议 */
function DRe(e: string): boolean {
  return !/^(?:ssh|git\+ssh|ssh\+git)$/i.test(e);
}
/** uOn @299507 —— scheme:// 与 @ 前加密端口探测 */
function uOn(e: string): boolean {
  let t = e.replace(/^[\u0000-\u0020]+/, ""),
    n = t.indexOf("://");
  if (n !== -1 && /[?#]/.test(t)) return true;
  let i = Rk(n === -1 ? t : t.slice(n + 3), "/"),
    o = i.lastIndexOf("@");
  return o !== -1 && (Ele(i.slice(0, o)) || (n !== -1 && DRe(t.slice(0, n))));
}
/** sOn @299395 —— 凭据可能出现在 URL 的探测 */
function sOn(e: string): boolean {
  let t = Rg(e),
    n = POt(t),
    i = n !== 0,
    o = t.indexOf("#");
  if (t.includes("?") || (o !== -1 && (i || t.includes("@", o)))) return true;
  let r = t.slice(n),
    s = OOt(r);
  if (s === -1) return false;
  let a = t.slice(0, n - 3),
    l = /^(?:ftps?|wss?)$/i.test(a)
      ? r.slice(0, s).replace(/^[/\\]+/, "")
      : r.slice(0, s);
  return Ele(l) || (i && (/https?$/i.test(a) || (!l.includes("/") && DRe(a))));
}
/** vOt @299504 —— 凭据 URL 疑似判定（sOn ∪ uOn） */
function vOt(e: string): boolean {
  return sOn(e) || uOn(e);
}
/** cOn @299478 —— URL 带 host */
function cOn(e: string): boolean {
  try {
    return new URL(e).host !== "";
  } catch {
    return false;
  }
}
/** lOn @299459 —— scheme:// 或 scp 风格且 @ 后接 [ 的泄漏判定 */
function lOn(e: string): boolean {
  let t = e.replace(/^[\u0000-\u0020]+/, ""),
    n = /^[a-z+\t\n\r]*:[\t\n\r]*\/[\t\n\r]*\//i.exec(t),
    i =
      n !== null &&
      /^(?:ssh|git|git\+ssh|ssh\+git|file):\/\/$/i.test(
        n[0].replace(/[\t\n\r]/g, ""),
      )
        ? n
        : null;
  if (!i && !MA(e)) return false;
  let o = i
      ? /^(?:[\w.~+-]+(?::[^@/?#%\s[\]]*)?@)?(?:\w(?:[\w.-]*\w)?|\[[\da-f]*:[\da-f.]*:[\da-f:.]*\])?(?::[\w~-]*)?(?:\/|$)/i
      : /^(?:[\w.~+-]+@)?(?:\w(?:[\w.-]*\w)?|\[[\da-f]*:[\da-f.]*:[\da-f:.]*\]):/i,
    r = i ? t.slice(i[0].length) : e,
    s = i ? r.slice(Math.max(r.indexOf("/"), 0)) : "";
  return !o.test(r) || /(?:@|%40)(?:\[|%5b)/i.test(s);
}
/** dOn @299484 —— scp 冒号 host 与替换结果的 host 不符 */
function dOn(e: string, t: string): boolean {
  let n = Rg(e),
    i = n.indexOf(":"),
    o = n.slice(0, i);
  if (i <= 0 || /[/?#]/.test(o) || e.includes("://")) return false;
  let r = o.lastIndexOf("@"),
    s = n.indexOf("@["),
    a = s !== -1 ? s + 1 : n.startsWith("[") ? 0 : -1,
    l = o.slice(r + 1);
  if (a !== -1) {
    let c = n.indexOf("]", a);
    if (a !== r + 1 || n[c + 1] !== ":" || /[/?#@\\]/.test(n.slice(a + 1, c)))
      return true;
    l = n.slice(a, c + 1);
  }
  return t !== e && t !== $b && !t.startsWith(`${l}:`);
}
/** MA @299434 —— scp 风格 host:path */
function MA(e: string): boolean {
  let t = e.indexOf(":"),
    n = e.indexOf("/");
  return t > 0 && !e.includes("://") && (n === -1 || t < n);
}
/** wRe @299441 —— 替换结果防泄漏终审（两向复检） */
function wRe(e: string, t: string): string {
  let n = (o: string, r: string): boolean => {
    let s = Rg(o);
    return (
      lOn(o) ||
      (/^(?:ssh|git|git\+ssh|ssh\+git|file):\/\//i.test(s) &&
        r !== o &&
        !r
          .toLowerCase()
          .startsWith(s.slice(0, s.indexOf("://") + 3).toLowerCase())) ||
      (MA(o) && (cOn(o) || /[\t\n\r]/.test(o) || dOn(o, r)))
    );
  };
  return (t !== e && MA(t) && !MA(e)) || n(e, t) || n(t, t) ? $b : t;
}
/** AOt @299413 —— git/ssh URL @ 前带密码 */
function AOt(e: string): boolean {
  let t = Rg(e),
    n = t.indexOf(":"),
    i = n === -1 ? "" : t.slice(0, n);
  if (
    !/^[a-z][a-z0-9+.-]*$/i.test(i) ||
    !/(?:ssh|git\+ssh|ssh\+git|git|file)$/i.test(i) ||
    ARe.test(t)
  )
    return false;
  let o = t.slice(n + 1),
    r = Rk(o.slice(/^\/*/.exec(o)![0].length), "/"),
    s = r.search(/[?#]/);
  if (!(/%40/i.test(r) || (s !== -1 && r.includes("@", s)))) return false;
  let a = r.replace(/%([0-9a-f]{2})/gi, (c, d) =>
      String.fromCharCode(parseInt(d, 16)),
    ),
    l = a.lastIndexOf("@");
  return l !== -1 && a.slice(0, l).includes(":");
}
/** Ele @299410 —— 内嵌冒号/编码冒号 */
function Ele(e: string): boolean {
  return aOn.test(e);
}
/** ROt @299404 —— host 百分号冒号 + path 带 @ */
function ROt(e: URL): boolean {
  return (
    !e.hostname.startsWith("[") &&
    /%3a/i.test(e.hostname) &&
    `${e.pathname}${e.search}${e.hash}`.includes("@")
  );
}
/** POt @299581 —— scheme:// 前缀长度 */
function POt(e: string): number {
  let t = e.indexOf("://");
  return t !== -1 && /^[a-z][a-z0-9+.-]*$/i.test(e.slice(0, t)) ? t + 3 : 0;
}
/** OOt @299585 —— 路径段内最后一个 @ */
function OOt(e: string): number {
  let t = e.indexOf("@");
  if (t === -1) return -1;
  let n = e.search(/[?#]/);
  if (n !== -1 && n < t && e.lastIndexOf("/", n) !== -1) return -1;
  let i = e.indexOf("/", t);
  return e.lastIndexOf("@", i === -1 ? e.length : i);
}
/** _On @299593 —— 冒号段为端口的排除判定 */
function _On(e: string, t: number, n: boolean): boolean {
  let i = e.indexOf("/");
  if (i <= 0 || i > t) return false;
  let o = e.slice(0, i).replace(/^\[[^\]]*\]/, "");
  return !Ele(n ? o.replace(/:\d+$/, "") : o);
}
/** bOn @299569 —— file: URL 反斜杠处有 @ 且带密码 */
function bOn(e: string): boolean {
  let t = Rg(e),
    n = t.search(/[?#]/),
    o = (n === -1 ? t : t.slice(0, n)).indexOf("\\"),
    r = t.lastIndexOf("@");
  return o !== -1 && r > o && /:|%3a/i.test(t.slice(o, r));
}
/** mOn @299547 —— git/ssh URL @ 后接 [ */
function mOn(e: string): boolean {
  let t = Rg(e),
    n = /(?:ssh|git\+ssh|ssh\+git|git):\/\//i.exec(t);
  if (!n) return false;
  let i = t
      .slice(n.index + n[0].length)
      .replace(/%40/gi, "@")
      .replace(/%5b/gi, "["),
    o = i.search(/[/?#]/);
  return o !== -1 && i.includes("@[", o);
}
/** gOn @299557 —— scp host 与 URL host 不一致 */
function gOn(e: string, t: URL): boolean {
  if (!/^(?:ssh|git|git\+ssh|ssh\+git):$/i.test(t.protocol)) return false;
  let n = eOt(Rg(e))?.host;
  return n !== void 0 && n.toLowerCase() !== _le(t.hostname).toLowerCase();
}
/** MOt @299558 —— 目的地泄漏判定（Sle/mOn/gOn/file 反斜杠） */
function MOt(e: string, t: URL): boolean {
  return (
    Sle(e, { forDestination: true }) ||
    Sle(t.href, { forDestination: true }) ||
    mOn(e) ||
    gOn(e, t) ||
    (t.protocol === "file:" && bOn(e))
  );
}
/** fOn @299540 —— 反斜杠处有 @ */
function fOn(e: string): boolean {
  let t = Rg(e),
    n = t.search(/[?#]/),
    o = (n === -1 ? t : t.slice(0, n)).indexOf("\\");
  return o !== -1 && t.includes("@", o);
}
/** NOt @299531 —— 非 file 的反斜杠 @ 泄漏 */
function NOt(e: string): boolean {
  let t = Rg(e);
  if (ARe.test(t) || /^file:/i.test(t)) return false;
  return fOn(e);
}
/** vOn @299574 —— 反斜杠路径白名单（非凭据） */
function vOn(e: string): boolean {
  return (
    /^[\w .+~@\\/-]*$/.test(e) &&
    !/\\(?:[^A-Za-z0-9@]|$)| $|\.[_~+]*\.|(?:^|\/)[_~+]*\.[_~+]*$/.test(e) &&
    !/(?:^|[^\\])@|@[^\\/ ]*(?:[/ ]|$)/.test(e)
  );
}
/** Sle @299534 —— 双 scheme 夹层（@ 注入）判定 */
function Sle(e: string, opts?: { forDestination?: boolean }): boolean {
  let t = opts?.forDestination ?? false;
  let n = Rg(e).replace(/\\/g, "/"),
    i = n.search(/[?#]/),
    o = i === -1 ? n : n.slice(0, i),
    r = (t ? /^[a-z][a-z0-9+.-]*:\/*/i.exec(o) : null) ?? /:\/+/.exec(o);
  if (!r) return false;
  let s = r.index + r[0].length,
    a = (t ? pOn : /[a-z][a-z0-9+.-]{1,31}:\/+/i).exec(o.slice(s)),
    l = s + (a?.index ?? 0) + (a?.[0].length ?? 0);
  return a !== null && (n.includes("@", l) || /%40/i.test(Rk(n.slice(l), "/")));
}
/** xRe @299334 —— URL 归一 + 脱敏（try URL / catch scp 回退） */
function xRe(e: string): string {
  if (!e) return e;
  if (Sle(e) || NOt(e) || AOt(e)) return $b;
  try {
    let t = new URL(e);
    if (!t.host) throw TypeError("opaque");
    if (
      ((t.username !== "" || t.password !== "") &&
        `${t.pathname}${t.search}${t.hash}`.includes("@")) ||
      ROt(t) ||
      MOt(e, t)
    )
      return $b;
    return (
      (t.username = ""),
      (t.password = ""),
      (t.search = ""),
      (t.hash = ""),
      t.toString().replace(/\/$/, "")
    );
  } catch {
    let t = Rg(e),
      n = POt(t),
      i = t.slice(n),
      o = OOt(i),
      r = i.search(/[?#]/);
    if (o !== -1 && r !== -1 && r < o) return $b;
    let s = o === -1 ? i : i.slice(o + 1),
      a = s.search(/[?#]/);
    if (a !== -1 && s.includes("@", a) && (o !== -1 || !_On(s, a, n !== 0)))
      return $b;
    let l = Rk(Rk(o === -1 ? t : t.slice(n + o + 1), "?"), "#"),
      c = l.lastIndexOf("@"),
      d = c === -1 ? l : l.slice(c + 1);
    return MA(d) &&
      !MA(t) &&
      !/^:\d+\/?$/.test(
        d.startsWith("[")
          ? d.slice(d.indexOf("]") + 1)
          : d.slice(d.indexOf(":")),
      )
      ? $b
      : d;
  }
}
/** bOt @299321 —— 编码 @/:/\ 解码（URL 判定前置） */
function bOt(e: string): string {
  let t = Rg(e);
  if (!/%(?:40|3a|5c)/i.test(t)) return e;
  let n = /^(?:https?|wss?|ftp|file):/i.test(t);
  return t.replace(n ? /%(40|3a)/gi : /%(40|3a|5c)/gi, (i, o) =>
    String.fromCharCode(parseInt(o, 16)),
  );
}
/** oOn @299309 —— 归一 + 解码往返一致性校验 */
function oOn(e: string, t: (s: string) => string, n: string): string {
  let i = t(e),
    o = bOt(e);
  if (i === n || o === e) return i;
  return (i as string | null) !== null && bOt(i) === t(o) ? i : n;
}
/** rOn @299364 —— 来源字符串 → 安全显示形态 */
function rOn(e: string): string {
  if (Sle(e) || AOt(e)) return $b;
  if (ARe.test(e)) {
    let o = e.indexOf("?", e.startsWith("\\\\?\\") ? 4 : 0);
    return o === -1 ? e : e.slice(0, o);
  }
  if (NOt(e) && !vOn(e)) return $b;
  let t;
  try {
    t = new URL(e);
  } catch {
    return wRe(e, vOt(e) ? xRe(e) : e);
  }
  if (!t.host) return wRe(e, t.search || t.hash || vOt(e) ? xRe(e) : e);
  if (MOt(e, t)) return $b;
  let n = t.username !== "" && DRe(t.protocol.slice(0, -1)),
    i = t.username !== "" && !/^[^:]*:\//.test(Rg(e));
  return wRe(
    e,
    n || i || t.password || Ele(t.username) || ROt(t) || t.search || t.hash
      ? xRe(e)
      : e,
  );
}
/** TOt @299361 —— 来源清洗入口（rOn 归一，失败 → $b） */
function TOt(e: string): string {
  return oOn(e, rOn, $b);
}
/** xOn @299641 —— 按 charCode<=32 的 trim */
function xOn(e: string): string {
  let t = 0,
    n = e.length;
  while (t < n && e.charCodeAt(t) <= 32) t++;
  while (n > t && e.charCodeAt(n - 1) <= 32) n--;
  return e.slice(t, n);
}
/** wOn @299649 —— user@host 前缀提取 */
function wOn(e: string): string {
  return /^([^\s:/\\]+@)[^\s:/@\\]+(?:[/#]|$)/.exec(e)?.[1] ?? "";
}
/** FOt @299630 —— 市场来源显示清洗：多候选归一失败 → 去 user@host 前缀 */
function FOt(e: string): string {
  let t = new Set([e, e.replace(/[\t\n\r]/g, ""), e.trim(), xOn(e)]);
  for (let n of t) {
    let i = TOt(n);
    if (i !== n) return i;
  }
  for (let n of t) {
    let i = n.trim(),
      o = wOn(i);
    if (o !== "") return i.slice(o.length);
  }
  return e;
}

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联
 * ════════════════════════════════════════════════════════════════════ */

/* var Wt @297556 —— yumWmQ 哈希（58 类），Plugins 对话框主体样式 */
const Wt = {
  overlay: "overlay_yumWmQ",
  dialog: "dialog_yumWmQ",
  header: "header_yumWmQ",
  title: "title_yumWmQ",
  closeButton: "closeButton_yumWmQ",
  tabBar: "tabBar_yumWmQ",
  tab: "tab_yumWmQ",
  active: "active_yumWmQ",
  tabBadge: "tabBadge_yumWmQ",
  content: "content_yumWmQ",
  loadingText: "loadingText_yumWmQ",
  emptyState: "emptyState_yumWmQ",
  errorState: "errorState_yumWmQ",
  loadErrorRetry: "loadErrorRetry_yumWmQ",
  pluginList: "pluginList_yumWmQ",
  pluginItem: "pluginItem_yumWmQ",
  pluginItemHighlighted: "pluginItemHighlighted_yumWmQ",
  pluginInfo: "pluginInfo_yumWmQ",
  pluginHeader: "pluginHeader_yumWmQ",
  pluginName: "pluginName_yumWmQ",
  installCount: "installCount_yumWmQ",
  pluginDescription: "pluginDescription_yumWmQ",
  pluginMeta: "pluginMeta_yumWmQ",
  pluginActions: "pluginActions_yumWmQ",
  actionUnavailable: "actionUnavailable_yumWmQ",
  actionButton: "actionButton_yumWmQ",
  primary: "primary_yumWmQ",
  statusDotEnabled: "statusDotEnabled_yumWmQ",
  statusDotDisabled: "statusDotDisabled_yumWmQ",
  statusDotError: "statusDotError_yumWmQ",
  pluginLoadErrors: "pluginLoadErrors_yumWmQ",
  pluginLoadError: "pluginLoadError_yumWmQ",
  pluginLoadNote: "pluginLoadNote_yumWmQ",
  searchContainer: "searchContainer_yumWmQ",
  searchInput: "searchInput_yumWmQ",
  noticeLine: "noticeLine_yumWmQ",
  restartNotice: "restartNotice_yumWmQ",
  addMarketplaceForm: "addMarketplaceForm_yumWmQ",
  sectionHeader: "sectionHeader_yumWmQ",
  scopeSelector: "scopeSelector_yumWmQ",
  scopeWarning: "scopeWarning_yumWmQ",
  scopeOption: "scopeOption_yumWmQ",
  scopeOptionText: "scopeOptionText_yumWmQ",
  scopeOptionLabel: "scopeOptionLabel_yumWmQ",
  scopeOptionDescription: "scopeOptionDescription_yumWmQ",
  fieldInputInvalid: "fieldInputInvalid_yumWmQ",
  fieldError: "fieldError_yumWmQ",
  requiredMark: "requiredMark_yumWmQ",
  cancelLink: "cancelLink_yumWmQ",
  officialBadge: "officialBadge_yumWmQ",
  mcpServerList: "mcpServerList_yumWmQ",
  mcpServerItem: "mcpServerItem_yumWmQ",
  mcpStatus_connected: "mcpStatus_connected_yumWmQ",
  mcpStatus_failed: "mcpStatus_failed_yumWmQ",
  mcpStatus_pending: "mcpStatus_pending_yumWmQ",
  "mcpStatus_needs-auth": "mcpStatus_needs-auth_yumWmQ",
  mcpStatus_unknown: "mcpStatus_unknown_yumWmQ",
};

/* var cU @297460 —— iGpD1w 哈希，nC 确认弹窗正文 */
const cU = {
  message: "message_iGpD1w",
  detail: "detail_iGpD1w",
  busy: "busy_iGpD1w",
  error: "error_iGpD1w",
};

/* var Ee @278580 —— IHCQeQ 哈希（54 类），HPt 选项表单复用其中 form* 系列 */
const Ee = {
  successMessage: "successMessage_IHCQeQ",
  errorMessage: "errorMessage_IHCQeQ",
  retryLink: "retryLink_IHCQeQ",
  loadingText: "loadingText_IHCQeQ",
  emptyState: "emptyState_IHCQeQ",
  hint: "hint_IHCQeQ",
  serverList: "serverList_IHCQeQ",
  serverItem: "serverItem_IHCQeQ",
  disabled: "disabled_IHCQeQ",
  serverName: "serverName_IHCQeQ",
  statusBadge: "statusBadge_IHCQeQ",
  statusIcon: "statusIcon_IHCQeQ",
  connected: "connected_IHCQeQ",
  failed: "failed_IHCQeQ",
  "needs-auth": "needs-auth_IHCQeQ",
  pending: "pending_IHCQeQ",
  serverDetail: "serverDetail_IHCQeQ",
  backButton: "backButton_IHCQeQ",
  detailHeader: "detailHeader_IHCQeQ",
  detailTitle: "detailTitle_IHCQeQ",
  awaitingAuth: "awaitingAuth_IHCQeQ",
  detailActions: "detailActions_IHCQeQ",
  authWaitingText: "authWaitingText_IHCQeQ",
  callbackUrlSection: "callbackUrlSection_IHCQeQ",
  callbackUrlLabel: "callbackUrlLabel_IHCQeQ",
  callbackUrlInputRow: "callbackUrlInputRow_IHCQeQ",
  callbackUrlInput: "callbackUrlInput_IHCQeQ",
  callbackUrlSubmit: "callbackUrlSubmit_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
  primaryButton: "primaryButton_IHCQeQ",
  dangerButton: "dangerButton_IHCQeQ",
  scopeHeading: "scopeHeading_IHCQeQ",
  viewToolsLink: "viewToolsLink_IHCQeQ",
  toolsList: "toolsList_IHCQeQ",
  toolItem: "toolItem_IHCQeQ",
  toolName: "toolName_IHCQeQ",
  toolAnnotation: "toolAnnotation_IHCQeQ",
  destructive: "destructive_IHCQeQ",
  footer: "footer_IHCQeQ",
  link: "link_IHCQeQ",
  formTitle: "formTitle_IHCQeQ",
  formField: "formField_IHCQeQ",
  formLabel: "formLabel_IHCQeQ",
  formInput: "formInput_IHCQeQ",
  formTextarea: "formTextarea_IHCQeQ",
  optionGroup: "optionGroup_IHCQeQ",
  scopeOption: "scopeOption_IHCQeQ",
  scopeOptionSelected: "scopeOptionSelected_IHCQeQ",
  scopeOptionText: "scopeOptionText_IHCQeQ",
  scopeOptionLabel: "scopeOptionLabel_IHCQeQ",
  scopeOptionDescription: "scopeOptionDescription_IHCQeQ",
  scopeWarning: "scopeWarning_IHCQeQ",
  formActions: "formActions_IHCQeQ",
  confirmRemoveRow: "confirmRemoveRow_IHCQeQ",
  confirmRemoveText: "confirmRemoveText_IHCQeQ",
};

/* var Zw @274544 —— 0c4GDA 哈希，Sh 开关 */
const Zw = {
  toggle: "toggle_0c4GDA",
  locked: "locked_0c4GDA",
  label: "label_0c4GDA",
  track: "track_0c4GDA",
  trackOn: "trackOn_0c4GDA",
  trackOnUltracode: "trackOnUltracode_0c4GDA",
  thumb: "thumb_0c4GDA",
  thumbOn: "thumbOn_0c4GDA",
};

/* ════════════════════════════════════════════════════════════════════
 * 类型（wire 数据宽松 interface，字段名与消费点一一对应）
 * ════════════════════════════════════════════════════════════════════ */

/** 插件清单里的错误/说明 detail（mRe/KPt 的映射键按 type 取） */
export interface PluginErrorDetail {
  type: string;
  marketplace?: string;
  registrationHidden?: string;
  component?: string;
  path?: string;
  serverName?: string;
  related?: string;
  dependency?: string;
  plugin?: string;
  [k: string]: unknown;
}

export interface PluginManifestLite {
  name: string;
  description?: string;
  [k: string]: unknown;
}

/** 已安装插件（listPlugins().installed 项） */
export interface InstalledPluginInfo {
  source: string;
  path: string;
  manifest: PluginManifestLite;
  /** xi.listed 用 be.name 兜底匹配（源码如此） */
  name?: string;
  enabled?: boolean;
  projectEnabled?: boolean;
  scope?: string;
  errors?: string[];
  errorDetails?: PluginErrorDetail[];
  notes?: string[];
  noteDetails?: PluginErrorDetail[];
  mcpServers?: Record<string, unknown>;
  hasUserConfig?: boolean;
  dataDirSize?: { human: string; [k: string]: unknown };
  dataDirUnreadable?: boolean;
  projectPath?: string;
  [k: string]: unknown;
}

/** 可安装插件（listPlugins({includeAvailable}).available 项） */
export interface AvailablePluginInfo {
  pluginId: string;
  entry: { name: string; description?: string };
  marketplaceName: string;
  installCount?: number;
  /** 市场内相对路径（"./…" 时用于拼 GitHub 链接，MOn 第二参） */
  source?: string;
  [k: string]: unknown;
}

/** 市场来源声明 */
export interface MarketplaceSourceRef {
  source: "github" | "git" | "url" | "directory" | "file" | "npm";
  repo?: string;
  url?: string;
  path?: string;
  package?: string;
  [k: string]: unknown;
}

export interface MarketplaceInfo {
  name: string;
  config: { source: MarketplaceSourceRef };
  [k: string]: unknown;
}

/** 插件携带的 MCP 服务器状态（oFt 里只读 name/status/error） */
export interface McpServerLite {
  name: string;
  status: string;
  error?: string;
  [k: string]: unknown;
}

/** 插件选项 schema（getPluginOptions().options） */
export interface PluginOptionsState {
  inputs: Record<string, string>;
  configured: string[];
  choices: Record<string, string[]>;
  schema: Record<
    string,
    { title?: string; description?: string; required?: boolean; sensitive?: boolean }
  >;
  unconfigured: string[];
}

export type OptionsFailureKind = "timeout" | "unavailable" | "failed";

export interface OptionsFailure {
  kind: OptionsFailureKind;
  detail: string;
}

export interface PluginOptionsLoadResult {
  options?: PluginOptionsState;
  failure?: OptionsFailure;
}

export interface PluginOptionsSaveResult {
  refused?: { option?: string; message: string };
  failure?: OptionsFailure;
  needsRestart?: boolean;
}

/** install/update/set-enabled 等操作结果（消费点只读这些字段） */
export interface PluginOperationResult {
  needsRestart: boolean;
  skipped?: boolean;
  updateOutcome?: string;
  skippedBecause?: string;
  refreshFailed?: boolean;
  [k: string]: unknown;
}

/** addMarketplace 被拒详情（ZPt 由此构造 Dg 弹窗状态） */
export interface MarketplaceRefusal {
  kind: "name_taken" | "stored" | "same_address" | "declared";
  name?: string;
  requested?: string;
  folder?: string;
  link?: string;
  [k: string]: unknown;
}

export interface AddMarketplaceResult {
  refused?: MarketplaceRefusal;
  marketplaceName?: string;
  [k: string]: unknown;
}

/** 插件命令展示（kOn 的 shownCommand） */
export interface ShownCommand {
  kind: string;
  pluginId: string;
  destination?: string;
  command: string;
  escaped?: boolean;
  notAcceptable?: string;
  acceptId?: string;
  changedSinceShown?: boolean;
  previousAcceptance?: string;
  mode?: string;
  [k: string]: unknown;
}

/** 插件命令失败详情（xj 归一化后的 failure） */
export interface PluginFailureInfo {
  detail: string;
  code?: string;
  timedOut?: boolean;
  unavailable?: boolean;
  cliTooOld?: boolean;
  installedScope?: string;
  governingScope?: string;
  reverseDependents?: string[];
  disableFirst?: string[];
  dependencies?: string[];
  shownCommand?: ShownCommand;
  [k: string]: unknown;
}

/** Ac 消费的动作（单个目标） */
export type PluginAction =
  | {
      kind: "install";
      plugin: {
        pluginId: string;
        entry: { name: string; description?: string };
        [k: string]: unknown;
      };
      scope?: string;
      acceptId?: string;
      fromLink?: boolean;
    }
  | { kind: "update"; plugin: InstalledPluginInfo; scope?: string; acceptId?: string }
  | { kind: "set-enabled"; pluginId: string; enabled: boolean; scope?: string }
  | { kind: "add-marketplace"; source: string; fromLink?: boolean }
  | { kind: "remove-marketplace"; name: string }
  | { kind: "refresh-marketplace"; name: string }
  | { kind: "load" };

/** 弹窗按钮 step（spec 家族构造，_p 分发） */
export type SpecStep =
  | { kind: "retry" }
  | { kind: "accept-command"; acceptId?: string }
  | { kind: "turn-on-and-retry"; pluginId: string }
  | { kind: "refresh-marketplace-and-retry"; marketplace: string }
  | { kind: "refresh-list" }
  | { kind: "set-enabled"; plugins: { pluginId: string; scope?: string }[]; enabled: boolean }
  | { kind: "offer-install"; pluginId: string }
  | { kind: "remove-marketplace"; name: string }
  | { kind: "show-installed"; pluginId: string }
  | { kind: "copy-error" };

export interface SpecButton {
  label: string;
  step: SpecStep;
  primary?: boolean;
}

/** 动作失败规格弹窗的数据（nC 的 props 来源） */
export interface PluginErrorSpec {
  title: string;
  message: string;
  /** 源码允许数组元素为 null/undefined（渲染为空 <p>） */
  detail?: string | (string | null | undefined)[];
  buttons: SpecButton[];
  closeLabel?: string;
}

/** Pn 弹窗完整状态（bo/Xi/Od 构造） */
export interface PopupState {
  spec: PluginErrorSpec;
  busy?: string;
  error?: string | null;
  action?: PluginAction | null;
  retry?: () => PluginErrorSpec | void | Promise<PluginErrorSpec | void>;
  detail?: string;
}

/** bo 的第 3 参：名称上下文（xi） */
export interface PluginNames {
  plugin(id: string): string;
  marketplace(source: string): string;
  installableId(id: string): string | undefined;
  listed(id: string): boolean;
  availableKnown: boolean;
}

/** 卸载相关弹窗（si / ik 的输入） */
export type UninstallDialogState =
  | { kind: "load-failed"; plugin: InstalledPluginInfo }
  | { kind: "project-enabled"; plugin: InstalledPluginInfo; scope?: string }
  | { kind: "saved-data"; plugin: InstalledPluginInfo; scope: string }
  | { kind: "cannot-uninstall"; plugin: InstalledPluginInfo }
  | {
      kind: "uninstall-failed";
      plugin: InstalledPluginInfo;
      scope: string;
      keepData: boolean;
    }
  | { kind: "still-on"; plugin: InstalledPluginInfo };

/** 链接市场被拒弹窗（mt / Dg 的输入） */
export type LinkRefusedState =
  | { kind: "unsupported" }
  | { kind: "same_address" | "declared"; name: string }
  | { kind: "stored"; name: string; folder: string }
  | { kind: "name_taken"; name: string; requested?: string; link?: string };

/** 选项加载失败弹窗（_r / c0 的输入） */
export interface OptionsLoadFailureState {
  pluginName: string;
  failure: OptionsFailure;
  afterInstall: boolean;
  tryAgain: () => void;
}

/** 选项表单状态（$s / HPt 的输入） */
export interface OptionsFormState {
  pluginId: string;
  pluginName: string;
  keys: string[];
  state: PluginOptionsState;
}

/** 链接插件自动安装的前置状态（fi） */
interface PendingLinkInstall {
  pluginName: string;
  marketplaceSource: string;
  marketplaceName: string | null;
  marketplaceAdded: boolean;
  needsMarketplaceConfirmation: boolean;
}

/** od/cu 批量启停的目标项 */
interface ToggleTarget {
  pluginId: string;
  scope?: string;
}

/** ConfirmDialog（nC）的 props */
interface ConfirmDialogProps {
  title: string;
  message: string;
  actions?: { label: string; primary?: boolean; disabled?: boolean; onClick: () => void }[];
  closeLabel?: string;
  detail?: string | (string | null | undefined)[];
  busy?: string;
  error?: string | null;
  returnFocusTo?: HTMLElement | null;
  onClose: () => void;
}

/** operations —— 与 ChatArea.tsx `<XOFt operations={{...}}>` 的 15 个方法 1:1 对齐 */
export interface PluginsDialogOperations {
  listPlugins(options?: {
    includeAvailable?: boolean;
    dataSizeOf?: string;
  }): Promise<{ installed: InstalledPluginInfo[]; available?: AvailablePluginInfo[] }>;
  listMarketplaces(): Promise<{ marketplaces: MarketplaceInfo[] }>;
  getMcpServers(): Promise<{ mcpServers?: McpServerLite[] }>;
  installPlugin(
    pluginId: string,
    scope: string,
    acceptId?: string,
  ): Promise<PluginOperationResult>;
  uninstallPlugin(
    source: string,
    scope: string,
    keepData?: boolean,
  ): Promise<PluginOperationResult>;
  updatePlugin(
    source: string,
    scope: string,
    acceptId?: string,
  ): Promise<PluginOperationResult>;
  getPluginOptions(pluginId: string): Promise<PluginOptionsLoadResult>;
  savePluginOptions(
    pluginId: string,
    values: Record<string, string>,
  ): Promise<PluginOptionsSaveResult>;
  setPluginEnabled(
    pluginId: string,
    enabled: boolean,
    scope?: string,
  ): Promise<PluginOperationResult>;
  addMarketplace(
    source: string,
    options?: { typedByUser?: boolean },
  ): Promise<AddMarketplaceResult>;
  findLinkMarketplace(source: string): Promise<{ marketplaceName?: string } | null>;
  removeMarketplace(name: string): Promise<unknown>;
  refreshMarketplace(name: string): Promise<unknown>;
  reloadPlugins(): Promise<{ failed: number }>;
  /** signal：reload 失败标志（value 读取） */
  pluginReloadFailed: { value: boolean };
}

export interface PluginsDialogProps {
  isOpen: boolean;
  context: HostContext;
  /**
   * 类型放宽 for ChatArea wiring：ChatArea operations 里各 session.* 方法
   * 返回 Promise<unknown>，无法直接满足各方法的精确返回值；此处整体放宽为
   * unknown，组件入口再窄化回 PluginsDialogOperations（仅类型层，运行时逻辑不变）。
   */
  operations: unknown;
  onClose: () => void;
  onRestartNeeded: () => void;
}

/* ════════════════════════════════════════════════════════════════════
 * 文本辅助（原符号名 + 行号）
 * ════════════════════════════════════════════════════════════════════ */

// KWt @178733 —— bidi 控制字符（Lt 的替换目标）
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

// Ay @178750 —— 递归清洗任意 JSON 值；本模块只传 string，等价收窄
function Lt(e: string | null | undefined): string {
  if (typeof e !== "string") return "";
  return e.replace(
    KWt,
    (n) => `\\u${n.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
  );
}

// BKt @191730 / jy @191735 —— ANSI 转义序列剥离
const BKt = new RegExp(
  "(?:\\u001B\\[|\\u009B)[0-9:;<=>?]*[ -/]*[@-~]|\\u001B\\][^\\u0007\\u001B]*(?:\\u0007|\\u001B\\\\)|\\u001B[()*+][0-~]|\\u001B[@-Z\\\\^_0-9=>c]",
  "g",
);
function jy(e: string): string {
  return e.replace(BKt, "");
}

// wW/aLe @274881-274890 的正则（cv 字符集 @187098：控制/格式/代理/未定义 + 默认忽略点）
const dTt = /\u001b\][^\u0007\u009c\u001b]*(?:\u009c|$)/g,
  uTt = /\p{Cs}/gu,
  hTt = new RegExp("(?:(?![\\u200d\\ufe0e\\ufe0f])[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Cn}\\u2028\\u2029\\p{Default_Ignorable_Code_Point}\\u2800])+", "gu"),
  pTt = /(?<!\S)[\u200d\ufe0e\ufe0f]+/gu;

// wW @274881 —— 名称清洗：剥 ANSI/孤儿代理/分隔符，保留 ZWJ/变体选择符
function wW(e: string): string {
  return jy(e.replace(uTt, "\u200b").replace(dTt, ""))
    .replace(hTt, " ")
    .replace(pTt, "");
}

// aLe @274886 —— 路径清洗：同上但分隔符直接删除
function aLe(e: string): string {
  return jy(e.replace(uTt, "\u200b").replace(dTt, ""))
    .replace(hTt, "")
    .replace(pTt, "");
}

// DA @297615 —— 错误文案单行化（控制字符 → 空格后 trim）
function DA(e: string): string {
  return e.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").trim();
}

// WPt/UPt/VPt/lPn/cPn @297818-297838 —— NA 的正则组
const WPt =
    /[\p{Pi}\p{Pf}\u201a\u201e\u201f\u2e32\u2e34\u2e41\u2e49\u2e42\u3003\u300c-\u300f\ufe41-\ufe44\u301d-\u301f\u275b-\u2760\u276e\u276f\u{1f676}-\u{1f678}\u2032-\u2037\u2057\u02b9\u02ba\u0374\u02bd-\u02bf\u02c8\u02d2\u02d3\u02ca\u02ce\u02cf\u02dd\u02f4-\u02f6\u02ee\u00b4\u0384\u0385\u1fbd\u1fbf\u1fcd-\u1fcf\u1fdd-\u1fdf\u1ffd\u1ffe\u05f3\u05f4\u0559-\u055b\u07f4\u07f5\ua67f\ua78b\ua78c\uff02\uff07\uff62\uff63]/gu,
  UPt = /(?<![^\s\p{P}])\p{M}+/gu;
const VPt = /^\p{Extended_Pictographic}$/u,
  lPn = /^[\u{1F3FB}-\u{1F3FF}\ufe0e\ufe0f]$/u,
  cPn = /^[\p{Extended_Pictographic}0-9#*]$/u;

// dPn @297839 —— 删除孤儿 ZWJ/变体选择符（emoji 组装完整性过滤）
function dPn(e: string): string {
  let t = Array.from(e);
  return t
    .filter((n: string, i: number): boolean => {
      if (n === "\uFE0E" || n === "\uFE0F") return i > 0 && cPn.test(t[i - 1]!);
      if (n !== "\u200D") return true;
      let o = i - 1;
      while (o >= 0 && lPn.test(t[o]!)) o--;
      return o >= 0 && VPt.test(t[o]!) && VPt.test(t[i + 1] ?? "");
    })
    .join("");
}

// Wa @297821 / NA @297824 —— 显示名规范化（引号、撇号、组合记号剥离、60 字截断）
function Wa(e: string | null | undefined): string {
  return `"${NA(e)}"`;
}
function NA(e: string | null | undefined): string {
  let t = Array.from(
    dPn(wW(e ?? ""))
      .normalize("NFC")
      .trim()
      .replace(WPt, "\u2019")
      .replace(/["'`\u02bb\u02bc\u02cb\uff40]/g, "\u2019")
      .replace(UPt, "")
      .trim(),
  );
  return t.length > 60 ? `${t.slice(0, 59).join("")}\u2026` : t.join("");
}

// $Pt @297851 —— 取首行；Rc @297856 —— 非空判断
function $Pt(e: string): string {
  let t = e.indexOf("\n");
  return (t < 0 ? e : e.slice(0, t)).trim();
}
function Rc(e: string | undefined): boolean {
  return e !== void 0 && NA(e) !== "";
}

// i9 @300468 —— 插件显示名（路径清洗 + 去空白 + NA）
function i9(e: string): string {
  return NA(aLe(Lt(e)).replace(/\p{Zs}+/gu, ""));
}

// FA @300471 —— 已安装插件显示名（manifest.name 去 @marketplace 后缀）
function FA(e: InstalledPluginInfo): string {
  let t = e.manifest.name,
    n = t.lastIndexOf("@");
  return i9(n === -1 ? t : t.slice(0, n));
}

// eFt @300476 —— 已安装插件的市场名（source 的 @ 后缀）
function eFt(e: InstalledPluginInfo): string {
  let t = e.source,
    n = t.lastIndexOf("@");
  return n === -1 ? t : t.slice(n + 1);
}

// w0 @185655 —— 去重
function w0(e: string[]): string[] {
  return [...new Set(e)];
}

// POn @300450 —— 安装次数格式化（1.2k / 3.4m）
function POn(e: number): string {
  if (e >= 1e6) return `${(e / 1e6).toFixed(1).replace(/\.0$/, "")}m`;
  if (e >= 1000) return `${(e / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return e.toString();
}

// OOn @300455 —— available 列表按搜索词过滤
function OOn(e: AvailablePluginInfo[], t: string): AvailablePluginInfo[] {
  if (!t.trim()) return e;
  let n = t.toLowerCase().trim();
  return e.filter(
    (i) =>
      i.entry.name.toLowerCase().includes(n) ||
      i.entry.description?.toLowerCase().includes(n) ||
      i.marketplaceName.toLowerCase().includes(n),
  );
}

// FRe @300465 —— 更新中插件的唯一 key
function FRe(e: InstalledPluginInfo): string {
  return `${e.scope ?? ""}:${e.projectPath ?? ""}:${e.source}`;
}

/* ════════════════════════════════════════════════════════════════════
 * 错误/说明文案映射（hPn/pPn @297859-298085）
 * ════════════════════════════════════════════════════════════════════ */

const jPt = "Its plugin.json isn't valid JSON.",
  qPt = "Its plugin.json has settings that aren't valid.";

function uPn(e: PluginErrorDetail, t: string): string | undefined {
  if (e.plugin === void 0) return;
  let n = `Plugin ${e.plugin} has `;
  if (!t.startsWith(n)) return;
  let i = t.slice(n.length);
  if (i.startsWith("a corrupt manifest file at ")) return jPt;
  if (i.startsWith("an invalid manifest file at ")) return qPt;
  return;
}

// hPn @297870 —— 加载失败 → 人话映射（type → (detail, rawLine)）
const hPn = new Map<
  string,
  (e: PluginErrorDetail, t: string) => string | undefined
>([
  ["generic-error", uPn],
  ["manifest-parse-error", () => jPt],
  ["manifest-validation-error", () => qPt],
  [
    "path-not-found",
    (e) => (Rc(e.path) ? `A file it lists is missing: ${Wa(e.path)}.` : void 0),
  ],
  ["path-traversal", () => "A file it lists is outside the plugin folder."],
  ["git-auth-failed", () => "Its source needs you to sign in."],
  ["git-timeout", () => "Its source couldn't be reached."],
  ["network-error", () => "Its source couldn't be reached."],
  [
    "mcp-config-invalid",
    (e) =>
      Rc(e.serverName)
        ? `Its MCP server ${Wa(e.serverName)} isn't set up correctly.`
        : void 0,
  ],
  ["hook-load-failed", () => "Its hooks couldn't be loaded."],
  [
    "component-load-failed",
    (e) =>
      Rc(e.component) ? `Its ${Wa(e.component)} couldn't be loaded.` : void 0,
  ],
  [
    "marketplace-load-failed",
    (e, t) =>
      Rc(e.marketplace) && t.startsWith("Marketplace ")
        ? `Its marketplace, ${Wa(e.marketplace)}, couldn't be loaded.`
        : void 0,
  ],
  [
    "marketplace-not-found",
    (e) => {
      if (!Rc(e.marketplace)) return;
      let t = Wa(e.marketplace);
      switch (e.registrationHidden) {
        case void 0:
          return `Its marketplace, ${t}, isn't added.`;
        case "source":
          return `Its marketplace, ${t}, is added, but its source or name can't be used.`;
        case "network-location":
          return `Its marketplace, ${t}, is added, but its location is on a network drive, has "." or ".." in its path, or couldn't be checked.`;
        case "declaration":
          return `Its marketplace, ${t}, is added, but it doesn't match its entry in settings.`;
        case "unrecognized":
          return `Its marketplace, ${t}, is added but can't be used.`;
        default: {
          let n = e.registrationHidden;
          return `Its marketplace, ${t}, is added but can't be used.`;
        }
      }
    },
  ],
  [
    "plugin-not-found",
    (e, t) =>
      Rc(e.marketplace) && !t.startsWith('Plugin "')
        ? `It is no longer in the ${Wa(e.marketplace)} marketplace.`
        : void 0,
  ],
  [
    "marketplace-blocked-by-policy",
    (e, t) =>
      Rc(e.marketplace) && t.startsWith("Marketplace '")
        ? `Its marketplace, ${Wa(e.marketplace)}, isn't allowed by your organization.`
        : void 0,
  ],
  [
    "dependency-unsatisfied",
    (e, t) => {
      if (!Rc(e.dependency)) return;
      if (/^Dependency "[^"\n]*" is disabled /.test(t))
        return `It needs ${Wa(e.dependency)}, which is turned off.`;
      if (/^Dependency "[^"\n]*" is not installed /.test(t))
        return `It needs ${Wa(e.dependency)}, which isn't installed.`;
      return;
    },
  ],
  [
    "dependency-version-unsatisfied",
    (e, t) => {
      let n = /^Requires "[^"\n]*" (.+?), installed /.exec(t);
      return Rc(e.dependency) && n && Rc(n[1])
        ? `It needs ${Wa(e.dependency)} ${Wa(n[1])}, and a different version is installed.`
        : void 0;
    },
  ],
  [
    "plugin-cache-miss",
    (e, t) =>
      /^Plugin "[^"\n]*" not cached at /.test(t)
        ? "Its files aren't downloaded."
        : void 0,
  ],
  [
    "plugin-not-installed",
    () => "It is turned on for this project but isn't installed.",
  ],
  [
    "lsp-config-invalid",
    (e) =>
      Rc(e.serverName)
        ? `Its language server ${Wa(e.serverName)} isn't set up correctly.`
        : void 0,
  ],
  [
    "lsp-server-start-failed",
    (e) =>
      Rc(e.serverName)
        ? `Its language server ${Wa(e.serverName)} couldn't start.`
        : void 0,
  ],
  [
    "lsp-server-crashed",
    (e) =>
      Rc(e.serverName)
        ? `Its language server ${Wa(e.serverName)} stopped unexpectedly.`
        : void 0,
  ],
  [
    "lsp-request-timeout",
    (e) =>
      Rc(e.serverName)
        ? `Its language server ${Wa(e.serverName)} isn't responding.`
        : void 0,
  ],
  [
    "lsp-request-failed",
    (e) =>
      Rc(e.serverName)
        ? `Its language server ${Wa(e.serverName)} isn't responding.`
        : void 0,
  ],
  ["mcpb-download-failed", () => "Its bundle couldn't be downloaded."],
  ["mcpb-extract-failed", () => "Its bundle couldn't be unpacked."],
  ["mcpb-invalid-manifest", () => "Its bundle's manifest isn't valid."],
]);

// mRe @298009 —— 加载失败文案（错误行 + detail 类型）
function mRe(e: string, t?: PluginErrorDetail): string {
  let n = t ? hPn.get(t.type) : void 0;
  return (t && n?.(t, $Pt(e))) ?? "It couldn't be loaded.";
}

// pPn @298013 —— 非致命说明 → 人话映射
const pPn = new Map<
  string,
  (e: PluginErrorDetail, t: string) => string | undefined
>([
  [
    "folder-shadowed-by-manifest",
    (e) =>
      Rc(e.component)
        ? `Its ${Wa(e.component)} folder is ignored because its plugin.json lists ${Wa(e.component)} files itself.`
        : void 0,
  ],
  [
    "mcp-server-suppressed-duplicate",
    (e) => {
      if (!Rc(e.serverName)) return;
      return Rc(e.related)
        ? `Its MCP server ${Wa(e.serverName)} is already provided by ${Wa(e.related)}, so this copy is skipped.`
        : `Its MCP server ${Wa(e.serverName)} is already set up elsewhere, so this copy is skipped.`;
    },
  ],
  [
    "plugin-renamed",
    (e) => {
      if (!Rc(e.marketplace)) return;
      return Rc(e.related)
        ? `It is now called ${Wa(e.related)} in the ${Wa(e.marketplace)} marketplace.`
        : `It was removed from the ${Wa(e.marketplace)} marketplace.`;
    },
  ],
  [
    "lsp-extension-conflict",
    (e, t) => {
      let n = /^LSP server "[^"\n]*" is not used for (.+?) files /.exec(t);
      return Rc(e.serverName) && n && Rc(n[1])
        ? `Its language server ${Wa(e.serverName)} isn't used for ${Wa(n[1])} files; another plugin's is.`
        : void 0;
    },
  ],
  [
    "synced-plugin-shadowed",
    () =>
      "Its copy from claude.ai isn't loaded; a plugin on this machine with the same name takes its place.",
  ],
  [
    "managed-hooks-restricted",
    () =>
      "Its hooks aren't running, because your organization only allows hooks from plugins it manages.",
  ],
  [
    "managed-plugin-disabled-by-settings",
    () => "It is turned off by your settings, so it is not running.",
  ],
  [
    "ineffective-disable",
    () =>
      "It is turned off in your user settings, but another settings file turns it on, so it still runs.",
  ],
  ["broken-wikilink", () => "One of its links points to a skill that does not exist."],
  [
    "dependencies-refused",
    () =>
      "The packages it lists couldn't be installed automatically. If it needs them, parts of it may not work.",
  ],
  [
    "dependencies-not-installed",
    () =>
      "The packages it lists weren't installed. If it needs them, parts of it may not work. Updating the plugin tries again.",
  ],
]);

// KPt @298082 —— 非致命说明文案
function KPt(e: string, t?: PluginErrorDetail): string {
  let n = t ? pPn.get(t.type) : void 0;
  return (t && n?.(t, $Pt(e))) ?? "Part of it may not be running.";
}

/* ════════════════════════════════════════════════════════════════════
 * 错误对象与分类（_fe/xj @191714-191728、kh/BRe @300484-300498）
 * ════════════════════════════════════════════════════════════════════ */

// _fe @191714 —— 插件命令失败（带结构化 failure）
class _fe extends Error {
  failure: PluginFailureInfo;
  stdout: string;
  constructor(e: PluginFailureInfo, t = "") {
    super(e.detail);
    this.failure = e;
    this.stdout = t;
    this.name = "PluginCommandError";
  }
}

// xj @191728 —— 任意抛出值 → 结构化 failure
function xj(e: unknown): PluginFailureInfo {
  return e instanceof _fe
    ? e.failure
    : { detail: e instanceof Error ? e.message : String(e) };
}

// BRe @300484 —— 卸载后本地禁用失败的标记错误
class BRe extends Error {}

// kh @300485 —— 插件动作失败（ActionFailed），携带 action/error/retry/unchanged
class kh extends Error {
  action: PluginAction;
  error: unknown;
  retry?: () => PluginErrorSpec | void | Promise<PluginErrorSpec | void>;
  unchanged: string[];
  constructor(
    e: PluginAction,
    t: unknown,
    n?: () => PluginErrorSpec | void | Promise<PluginErrorSpec | void>,
    i: string[] = [],
  ) {
    super(t instanceof Error ? t.message : String(t));
    this.action = e;
    this.error = t;
    this.retry = n;
    this.unchanged = i;
    this.name = "ActionFailed";
  }
}

// FOn @300499 —— accept-command 冷却毫秒数
const FOn = 250;

// oPn @297455 / BPt @297456 —— 可管理 scope 判定
const oPn = ["user", "project", "local"];
function BPt(e: string | undefined): boolean {
  return e !== void 0 && oPn.includes(e);
}

// GPt @298087 —— source 带 @marketplace 后缀（fPn 白名单后缀除外）
const fPn = new Set(["inline", "synced", "skills-dir", "builtin"]);
function GPt(e: string): boolean {
  let t = e.lastIndexOf("@");
  return t >= 0 && !fPn.has(e.slice(t + 1));
}

// tFt @300481 —— 可卸载 scope（有 scope 且 source 归属某市场）
function tFt(e: InstalledPluginInfo): string | undefined {
  return BPt(e.scope) && GPt(e.source) ? e.scope : void 0;
}

// nFt @300500 —— 重试用的动作去掉 acceptId（install/update）
function nFt(e: PluginAction): PluginAction {
  return e.kind === "install" || e.kind === "update"
    ? { ...e, acceptId: void 0 }
    : e;
}

/* ════════════════════════════════════════════════════════════════════
 * 市场来源展示（@300392-300449）
 * ════════════════════════════════════════════════════════════════════ */

// DOn @300392 —— 官方市场仓库
const DOn = "anthropics/claude-plugins-official";

// QOt @300393 —— 是否官方市场
function QOt(e: MarketplaceSourceRef): boolean {
  return e.source === "github" && e.repo === DOn;
}

// NOn @300396 —— 市场来源单行描述
function NOn(e: MarketplaceSourceRef): string {
  switch (e.source) {
    case "github":
      return `GitHub: ${e.repo}`;
    case "git":
      return `Git: ${e.url}`;
    case "url":
      return `URL: ${e.url}`;
    case "directory":
      return `Directory: ${e.path}`;
    case "file":
      return `File: ${e.path}`;
    case "npm":
      return `npm: ${e.package}`;
  }
}

// iFt @300412 —— 市场来源的可点链接（无则 null）
function iFt(e: MarketplaceSourceRef): string | null {
  switch (e.source) {
    case "github":
      return `https://github.com/${e.repo}`;
    case "url":
    case "git":
      return /^https?:\/\//i.test(e.url ?? "") ? (e.url as string) : null;
    default:
      return null;
  }
}

// MOn @300423 —— 插件在市场里的源链接（支持 "./子路径" 拼 GitHub tree）
function MOn(e: MarketplaceSourceRef, t: unknown): string | null {
  if (typeof t !== "string" || !t.startsWith("./")) return iFt(e);
  let n = t.slice(2);
  switch (e.source) {
    case "github":
      return JOt(`https://github.com/${e.repo}`, n);
    case "git": {
      let i = e.url;
      if (i !== undefined && i.startsWith("https://github.com/"))
        return JOt(i.replace(/\.git$/, ""), n);
      return null;
    }
    default:
      return null;
  }
}

// JOt @300439 —— GitHub tree 链接拼装（防 search/hash 注入）
function JOt(e: string | undefined, t: string): string | null {
  if (e === undefined) return null;
  let n = `${e}/tree/main/`,
    i: URL;
  try {
    i = new URL(t, n);
  } catch {
    return null;
  }
  if (i.search || i.hash || !i.href.startsWith(n)) return null;
  return i.href;
}

/* ════════════════════════════════════════════════════════════════════
 * 动作失败规格家族（wa/iC/OA/…/$Ot @299660-300284）
 * ════════════════════════════════════════════════════════════════════ */

// nk/MRe/PRe @299693-299696 —— 共享文案常量
const nk = "Ask an admin if you need it.",
  MRe = "You already have a marketplace with nearly the same name.",
  PRe =
    "The names differ only in letter case or in characters folder names ignore, so both can't be added.";

// UOt/Ile @299660 —— 通用按钮
const UOt: SpecButton = { label: "Copy error", step: { kind: "copy-error" }, primary: false },
  Ile: SpecButton = { label: "Refresh list", step: { kind: "refresh-list" } };

// WOt @299656 —— pluginId 的 @marketplace 后缀
function WOt(e: string): string | undefined {
  let t = e.lastIndexOf("@");
  return t > 0 ? e.slice(t + 1) : void 0;
}

// HOt @299653 —— 市场来源显示清洗（Lt(FOt(e))，FOt 为占位）
function HOt(e: string): string {
  return Lt(FOt(e));
}

// wa @299662 —— 基础规格（可选 Copy error 按钮）
function wa(
  e: string,
  t: string,
  n: (string | null | undefined)[] | undefined,
  i = false,
): PluginErrorSpec {
  return {
    title: e,
    message: t,
    detail: n,
    buttons: i ? [UOt] : [],
    closeLabel: "OK",
  };
}

// iC @299671 —— 重试规格（Try again + Copy error）
function iC(
  e: PluginAction,
  t: string,
  n: string,
  o: (string | null | undefined)[] | undefined,
): PluginErrorSpec {
  return {
    title: t,
    message: n,
    detail: o,
    buttons: [
      {
        label: "Try again",
        step: { kind: "retry" },
        primary: e.kind !== "remove-marketplace",
      },
      UOt,
    ],
    closeLabel: "Close",
  };
}

// _y @299687 —— 名称列表 → "A", "B" and "C"
function _y(e: string[]): string {
  let t = e.map((n) => `"${n}"`);
  return t.length > 1
    ? `${t.slice(0, -1).join(", ")} and ${t.at(-1)}`
    : (t[0] ?? "");
}

// BOt @299697 —— 动作的进行时描述
function BOt(e: PluginAction): string {
  switch (e.kind) {
    case "install":
      return "installing this plugin";
    case "update":
      return "updating this plugin";
    case "set-enabled":
      return `turning this plugin ${e.enabled ? "on" : "off"}`;
    case "add-marketplace":
      return "adding this marketplace";
    case "remove-marketplace":
      return "removing this marketplace";
    case "refresh-marketplace":
      return "refreshing this marketplace";
    case "load":
      return "loading your plugins and marketplaces";
  }
}

// COn @299715 —— 是否 entry/命令类错误码
function COn(e: string | undefined): boolean {
  return (
    e !== void 0 && /^(?:command_source_|entry_helper_|entry_archive_)/.test(e)
  );
}

// OA @299720 —— 兜底规格（unavailable/超时/网络/目录/通用）
function OA(
  e: PluginAction,
  t: PluginFailureInfo,
  n: (string | null | undefined)[] | undefined,
): PluginErrorSpec {
  if (t.unavailable)
    return iC(
      e,
      "Claude Code couldn't be started.",
      "Try again, or copy the error to see what happened.",
      n,
    );
  if (t.timedOut) {
    let i = BOt(e);
    return iC(
      e,
      `${i.charAt(0).toUpperCase()}${i.slice(1)} took too long.`,
      "It was stopped. Try again, or copy the error to see what happened.",
      n,
    );
  }
  if (e.kind === "install" || e.kind === "update") {
    if (t.code === "error_network")
      return iC(
        e,
        "This plugin's source couldn't be reached.",
        "Check your connection, then try again.",
        n,
      );
    if (t.code === "directory_unavailable")
      return iC(
        e,
        "This plugin's marketplace couldn't be read.",
        "Try again, or copy the error to see why.",
        n,
      );
  }
  return iC(
    e,
    `Something went wrong while ${BOt(e)}.`,
    e.kind === "add-marketplace" && !e.fromLink
      ? "Check the source, then try again, or copy the error to see what happened."
      : "Try again, or copy the error to see what happened.",
    n,
  );
}

// NRe/zOt @299762 —— 已知错误码 → [标题, 说明, 是否带 Copy error]
const NRe: [string, string, boolean] = [
    "This plugin's dependencies can't be installed.",
    "A plugin it needs is missing, or the versions don't fit together. Copy the error to see which.",
    true,
  ],
  zOt: Record<string, [string, string, boolean?]> = {
    dependency_resolution_failed: NRe,
    dependency_version_conflict: NRe,
    dependency_pinned_version_unsatisfied: NRe,
    plugin_policy_blocked: ["Your organization doesn't allow this plugin.", nk],
    marketplace_policy_blocked: [
      "Your organization doesn't allow plugins from this plugin's marketplace.",
      nk,
    ],
    dependency_policy_blocked: [
      "This plugin needs a plugin your organization doesn't allow.",
      nk,
    ],
    installed_from_other_marketplace: [
      "This plugin is already installed from another marketplace.",
      "Uninstall the copy in your Installed list first.",
    ],
    plugin_folder_held: [
      "A plugin couldn't be installed alongside another one.",
      "This plugin, or a plugin it needs, would use the same folder as another plugin. Copy the error to see which one and what to do.",
      true,
    ],
  };

// VOt @299790 —— 命令/下载类失败规格
function VOt(
  e: PluginAction,
  t: PluginFailureInfo,
  n: PluginNames,
  i: (string | null | undefined)[],
): PluginErrorSpec | undefined {
  let o = t.code;
  if (!COn(o)) return;
  let r = e.kind;
  if (o === "entry_helper_disabled_by_policy")
    return wa(
      "Your organization doesn't allow the command this plugin's download needs.",
      nk,
      i,
    );
  if (t.shownCommand !== void 0) return kOn(e, t.shownCommand, n);
  if (o === "entry_helper_unshown")
    return iC(
      e,
      "This plugin's download needs a command that wasn't shown.",
      "Its command wasn't run. Try again to see it.",
      i,
    );
  if (o === "entry_helper_changed" || o === "entry_archive_url_changed")
    return iC(
      e,
      "This plugin's download doesn't match what was shown.",
      "Its command wasn't run. Try again to see the command it uses now.",
      i,
    );
  return wa(
    `This plugin couldn't be ${r === "update" ? "updated" : "installed"}.`,
    "Claude Code stopped it because of a command or download it needs. Copy the error to see why.",
    i,
    true,
  );
}

// SOn @299822 —— 命令文本空白压缩（保留首尾缩进宽度）
function SOn(e: string): string {
  // 原体 @299822-299828 用的是 U+00A0(不换行空格),还原时抄成了 ASCII 空格。
  // 正则 /^ +| +$| {2,}/g 只匹配 ASCII 空格,填充字符也换成 ASCII 后本函数语义退化为恒等 ——
  // 它存在的唯一目的(在 HTML 里保住 shell 命令的缩进宽度)完全失效,而容器没有 white-space:pre。
  return e.replace(/^ +| +$| {2,}/g, (t: string, n: number) =>
    n === 0 || n + t.length === e.length
      ? "\u00a0".repeat(t.length)
      : ` ${"\u00a0".repeat(Math.max(0, t.length - 1))}`,
  );
}

// kOn @299829 —— "运行命令安装/更新"确认规格
function kOn(
  e: PluginAction,
  t: ShownCommand,
  n: PluginNames,
): PluginErrorSpec {
  let i = e.kind,
    o = t.kind === "entry_helper",
    r = [
      n.plugin(t.pluginId),
      ...(o && t.destination !== void 0 ? [t.destination] : []),
      SOn(t.command),
    ],
    s =
      t.escaped === true
        ? [
            "Characters other than plain English letters, digits, punctuation and spaces are shown as \\u{…} codes, because some could be invisible or look like other characters, and each backslash is shown twice.",
          ]
        : [];
  if (t.notAcceptable === "unreadable_marketplace")
    return iC(
      e,
      "This plugin's command can't be accepted here.",
      [
        "The command wasn't run. Claude Code couldn't tell which version of this plugin's marketplace the command comes from, so it can't check that the command you accept is the one that would run.",
        ...s,
      ].join(" "),
      r,
    );
  if (t.acceptId === void 0)
    return wa(
      "This plugin's command couldn't be run from here.",
      [
        "The command wasn't run. Claude Code treated this request as coming from another Claude Code session, so it didn't count your acceptance. Copy the error to see what happened.",
        ...s,
      ].join(" "),
      r,
      true,
    );
  let a = n.marketplace(WOt(t.pluginId) ?? ""),
    l = t.changedSinceShown
      ? "The command wasn't run."
      : o
        ? "Downloading this plugin runs a command on your computer."
        : t.previousAcceptance === "changed"
          ? "This plugin's command, or how its folder is used, changed since it was last accepted."
          : `This plugin is ${i === "update" ? "updated" : "installed"} by running a command on your computer.`,
    c = [
      t.changedSinceShown
        ? `Claude Code couldn't confirm that the "${a}" marketplace is unchanged since you saw the command. The command it declares now is below.`
        : `Its marketplace, "${a}", declares the command below.`,
      o
        ? "It makes the access details, such as a token, sent with the download from the address below."
        : t.mode === "link"
          ? "The command gives Claude Code a folder, which is used where it is, without a copy."
          : "The command gives Claude Code a folder, which is copied into Claude Code's plugin folder.",
      ...(t.previousAcceptance === "unreliable"
        ? [
            "A record says it was accepted before, but that record is kept where it can't be relied on, so you're asked again.",
          ]
        : []),
      "Only accept it if you trust that marketplace.",
      ...s.map((d) => `${d} Don't accept it unless you expected them.`),
    ].join(" ");
  return {
    title: l,
    message: c,
    detail: r,
    buttons: [
      {
        label:
          i === "update" ? "Run command and update" : "Run command and install",
        step: { kind: "accept-command", acceptId: t.acceptId },
        primary: false,
      },
    ],
  };
}

// EOn @299951 —— install 失败规格
function EOn(
  e: Extract<PluginAction, { kind: "install" }>,
  t: PluginFailureInfo,
  n: PluginNames,
): PluginErrorSpec {
  let i = [n.plugin(e.plugin.pluginId)],
    o = WOt(e.plugin.pluginId),
    r = t.code;
  if (r === "not_found_stale_catalog" && o !== void 0)
    return {
      title: `This plugin isn't in your copy of "${n.marketplace(o)}".`,
      message:
        "Refreshing the marketplace downloads its latest list, then the install runs again.",
      detail: i,
      buttons: [
        {
          label: "Refresh the marketplace and retry",
          step: { kind: "refresh-marketplace-and-retry", marketplace: o },
        },
      ],
    };
  let s = VOt(e, t, n, i);
  if (s !== void 0) return s;
  let a = r !== void 0 && Object.hasOwn(zOt, r) ? zOt[r] : void 0;
  return a !== void 0 ? wa(a[0]!, a[1]!, i, a[2]) : OA(e, t, i);
}

// IOn @299997 —— update 失败规格
function IOn(
  e: Extract<PluginAction, { kind: "update" }>,
  t: PluginFailureInfo,
  n: PluginNames,
): PluginErrorSpec {
  let i = e.plugin.source,
    o = [n.plugin(i)],
    r = t.code;
  if (r !== "command_source_inactive") {
    let s = VOt(e, t, n, o);
    if (s !== void 0) return s;
  }
  switch (r) {
    case "plugin_policy_blocked":
      return wa("Your organization doesn't allow this plugin.", nk, o);
    case "marketplace_policy_blocked":
      return wa(
        "Your organization doesn't allow plugins from this plugin's marketplace.",
        nk,
        o,
      );
    case "command_source_inactive":
      return e.plugin.enabled !== false
        ? wa(
            "This plugin can't be updated here.",
            "It may be turned off in another settings file, or your organization's settings may not allow the command that updates it. Copy the error to see which.",
            o,
            true,
          )
        : {
            title: "This plugin is turned off.",
            message:
              "Turn it on to update it. Your organization's settings can also block the command it needs, and then it still won't update.",
            detail: o,
            buttons: [
              {
                label: "Turn on and update",
                step: { kind: "turn-on-and-retry", pluginId: i },
              },
            ],
          };
    case "not_installed":
    case "not_installed_at_scope":
      return {
        title: "This plugin is no longer installed here.",
        message: "The list was out of date.",
        detail: o,
        buttons: [Ile],
      };
    case "error_policy":
      return wa(
        "This plugin couldn't be updated.",
        "Claude Code refused the update. Copy the error to see why.",
        o,
        true,
      );
    default:
      return OA(e, t, o);
  }
}

// LOn @300030 —— 依赖缺失（可安装）规格
function LOn(
  e: string[],
  t: (string | null | undefined)[],
  n: PluginNames,
): PluginErrorSpec {
  let i = e.flatMap((c) => {
      let d = n.installableId(c);
      return d !== void 0 ? [{ id: c, installId: d }] : [];
    }),
    o = e.filter((c) => !n.listed(c)),
    r = _y(e.map(n.plugin)),
    s = (c: string[]) => (c.length === 1 ? "it" : "them"),
    a = (c: string[]) =>
      `${c.length === 1 ? "isn't" : "aren't"} in any of your marketplaces`,
    l =
      !n.availableKnown || o.length === 0
        ? `It needs ${r}. Install ${s(e)} first, then turn this plugin on.`
        : i.length === 0
          ? `It needs ${r}, which ${a(e)}. Add a marketplace that has ${s(e)} first.`
          : `It needs ${r}. ${_y(o.map(n.plugin))} ${a(o)}, so add a marketplace that has ${s(o)} first.`;
  return {
    title:
      e.length === 1
        ? "This plugin needs a plugin that isn't installed."
        : "This plugin needs plugins that aren't installed.",
    message: l,
    detail: t,
    buttons: i.map((c) => ({
      label: `Install "${n.plugin(c.id)}"\u2026`,
      step: { kind: "offer-install", pluginId: c.installId },
    })),
    ...(i.length === 0 && { closeLabel: "OK" }),
  };
}

// TOn @300065 —— 依赖被停用规格
function TOn(
  e: { pluginId: string; scope?: string },
  t: string[],
  n: (string | null | undefined)[],
  i: PluginNames,
): PluginErrorSpec {
  let o = t.length === 1,
    r = _y(t.map(i.plugin));
  return {
    title: o
      ? "This plugin needs a plugin that is turned off."
      : "This plugin needs plugins that are turned off.",
    message: `It needs ${r}, which ${o ? "is" : "are"} turned off. Turn ${o ? r : "them"} on too?`,
    detail: n,
    buttons: [
      {
        label: o ? "Turn both on" : `Turn all ${t.length + 1} on`,
        primary: false,
        step: {
          kind: "set-enabled",
          plugins: [
            ...t.map((s) => ({ pluginId: s, scope: "local" })),
            { pluginId: e.pluginId, scope: e.scope },
          ],
          enabled: true,
        },
      },
    ],
  };
}

// ROn @300010 —— set-enabled 失败规格（按错误码细分）
function ROn(
  e: Extract<PluginAction, { kind: "set-enabled" }>,
  t: PluginFailureInfo,
  n: PluginNames,
): PluginErrorSpec {
  let i = [n.plugin(e.pluginId)],
    o = e.enabled ? "on" : "off",
    r = (l: string | undefined, c = true): PluginErrorSpec | undefined => {
      if (l !== "project" && l !== "local" && l !== "user") return;
      let d = {
        project: [
          ".claude/settings.json, which your team shares",
          "for everyone",
        ],
        local: [
          ".claude/settings.local.json, which is just yours",
          "just for you",
        ],
        user: ["your user settings", "in your user settings"],
      }[l]!;
      return {
        title: c
          ? `This plugin is set in ${d[0]}, and that setting wins.`
          : `This plugin is set in ${d[0]}.`,
        message: `Turn it ${o} there instead.`,
        detail: i,
        buttons: [
          {
            label: `Turn it ${o} ${d[1]}`,
            step: {
              kind: "set-enabled",
              plugins: [{ pluginId: e.pluginId, scope: l }],
              enabled: e.enabled,
            },
            primary: l !== "project",
          },
        ],
      };
    },
    s = (l: string) => wa(`This plugin can't be turned ${o} here.`, l, i),
    a = "Your organization's settings decide this plugin.";
  switch (t.code) {
    case "already_in_goal_state":
      return {
        title: `This plugin is already ${o}.`,
        message: "The list was out of date.",
        detail: i,
        buttons: [Ile],
      };
    case "not_installed_at_scope":
      return (
        r(t.installedScope, false) ??
        (t.installedScope === "managed"
          ? s(a)
          : {
              title: "This plugin is no longer installed here.",
              message: "The list was out of date.",
              detail: i,
              buttons: [Ile],
            })
      );
    case "governed_elsewhere":
      return (
        r(t.governingScope) ??
        wa(
          `This plugin can't be turned ${o} here.`,
          "Settings elsewhere decide this plugin. Copy the error to see which.",
          i,
          true,
        )
      );
    case "managed_settings_override":
    case "managed_name_locked":
    case "plugin_policy_blocked":
    case "marketplace_policy_blocked":
    case "local_plugin_dirs_blocked":
      return s(a);
    case "required_by_organization":
      return s(
        (t.reverseDependents ?? []).length > 0
          ? "A plugin your organization requires uses it."
          : "Your organization requires this plugin.",
      );
    case "ambiguous_marketplace":
      return wa(
        `This plugin can't be turned ${o} here.`,
        "More than one marketplace has a plugin of this name. Copy the error to see which.",
        i,
        true,
      );
    case "dependency_policy_blocked":
      return wa(
        "This plugin needs a plugin your organization doesn't allow.",
        nk,
        i,
      );
    case "settings_flag_override":
      return s(
        "This session was started with settings that decide this plugin.",
      );
    case "required_by_dependents": {
      let l = t.disableFirst ?? [];
      if (l.length === 0) {
        let d = t.reverseDependents ?? [];
        return d.length === 0
          ? wa(
              "Other plugins still use this plugin.",
              "Turn them off first. Copy the error to see which.",
              i,
              true,
            )
          : wa(
              "Other plugins still use this plugin.",
              `${_y(d.map(n.plugin))} ${d.length === 1 ? "uses" : "use"} it. Turn ${d.length === 1 ? "it" : "them"} off first.`,
              i,
            );
      }
      let c = l.length === 1;
      return {
        title: "Other plugins still use this plugin.",
        message: `${_y(l.map(n.plugin))} ${c ? "needs" : "need"} this plugin. Turn ${c ? _y(l.map(n.plugin)) : "them"} off too?`,
        detail: i,
        buttons: [
          {
            label: c ? "Turn both off" : `Turn all ${l.length + 1} off`,
            step: {
              kind: "set-enabled",
              plugins: [
                ...l.map((d) => ({
                  pluginId: d,
                  ...(e.scope === "local" && { scope: "local" }),
                })),
                { pluginId: e.pluginId, scope: e.scope },
              ],
              enabled: false,
            },
            primary: false,
          },
        ],
      };
    }
    case "dependency_missing":
    case "dependency_disabled": {
      let l = t.dependencies ?? [];
      if (l.length === 0)
        return wa(
          "This plugin needs plugins that are missing or turned off.",
          "Copy the error to see which.",
          i,
          true,
        );
      return t.code === "dependency_missing" ? LOn(l, i, n) : TOn(e, l, i, n);
    }
    default:
      return OA(e, t, i);
  }
}

// AOn @300188 —— 市场 add/remove/refresh 失败规格
function AOn(
  e: Extract<PluginAction, { kind: "add-marketplace" | "remove-marketplace" | "refresh-marketplace" }>,
  t: PluginFailureInfo,
  n: PluginNames,
): PluginErrorSpec {
  let i = e.kind === "add-marketplace",
    o =
      e.kind !== "add-marketplace"
        ? [n.marketplace(e.name)]
        : e.fromLink
          ? [HOt(e.source)]
          : [],
    r = i ? "This marketplace wasn't added." : "Nothing changed.";
  switch (t.code) {
    case "invalid_source":
      return wa(
        "This source can't be used.",
        "Check that it's a GitHub owner/repo, a git URL, a URL or path to a marketplace.json file, or a folder that exists. Copy the error to see why.",
        o,
        true,
      );
    case "network_location":
      return i
        ? wa(
            "This marketplace's location is on a network drive or couldn't be checked.",
            `To add it, list it under extraKnownMarketplaces in your Claude Code user settings, or ask an admin to list it in your organization's settings. ${r}`,
            o,
            true,
          )
        : OA(e, t, o);
    case "source_blocked_by_policy":
      return wa("Your organization doesn't allow this marketplace.", nk, o);
    case "manifest_missing":
      return wa(
        i
          ? "This source has no marketplace file."
          : "This marketplace's source no longer has a marketplace file.",
        i
          ? `A folder or repository needs a .claude-plugin/marketplace.json file. ${r} Copy the error to see why.`
          : "You can remove it from this tab if it has moved. Copy the error to see why.",
        o,
        // 原体 @300220 是 !0:同组其他失败分支都带 "Copy error",只有这条漏了,
        // 而文案本身就写着 "Copy the error to see why."
        true,
      );
    case "manifest_invalid":
      return wa(
        i
          ? "This source's marketplace file isn't valid."
          : "This marketplace's file isn't valid.",
        i ? `${r} Copy the error to see why.` : "Copy the error to see why.",
        o,
        true,
      );
    case "not_configured":
      return {
        title: "This marketplace is no longer added.",
        message: "The list was out of date.",
        detail: o,
        buttons: [Ile],
      };
    case "managed":
      return i
        ? wa(
            "Your organization already provides a marketplace with this name.",
            r,
            o,
          )
        : wa(
            `This marketplace can't be ${e.kind === "remove-marketplace" ? "removed" : "refreshed"} here.`,
            "Your organization provides it.",
            o,
          );
    case "name_taken":
      return wa(MRe, `${PRe} ${r} Copy the error to see which.`, o, true);
    case "declared":
      return wa(
        "Settings already list a marketplace with this name.",
        `That entry names a different source. ${r}`,
        o,
      );
    default:
      return OA(e, t, o);
  }
}

// $Ot @300262 —— 动作失败 → 规格 分发
function $Ot(
  e: PluginAction,
  t: PluginFailureInfo,
  n: PluginNames,
): PluginErrorSpec {
  switch (e.kind) {
    case "install":
      return EOn(e, t, n);
    case "update":
      return IOn(e, t, n);
    case "set-enabled":
      return ROn(e, t, n);
    case "add-marketplace":
    case "remove-marketplace":
    case "refresh-marketplace":
      return AOn(e, t, n);
    case "load":
      return t.timedOut
        ? OA(e, t, [])
        : iC(
            e,
            "Your plugins and marketplaces couldn't be loaded.",
            "Try again, or copy the error to see what happened.",
            [],
          );
  }
}

/* ════════════════════════════════════════════════════════════════════
 * 规格 builder（jOt/qOt/KOt/GOt/ORe/ZOt/YOt/XOt @300285-300391、ZPt @298091）
 * ════════════════════════════════════════════════════════════════════ */

// jOt @300285 —— 项目级启停确认（Disable for me / for everyone）
function jOt(
  e: string,
  t: ToggleTarget[],
  n: PluginNames,
): PluginErrorSpec {
  let i = (r: string): SpecStep => ({
    kind: "set-enabled",
    plugins: [{ pluginId: e, scope: r }, ...t],
    enabled: false,
  });
  return {
    title: "This plugin is turned on for your whole team.",
    message: `It's turned on in .claude/settings.json, which your team shares, so turning it off there turns it off for everyone who uses this project.${t.length === 0 ? "" : ` Cancel leaves ${_y(t.map((r) => n.plugin(r.pluginId)))} as ${t.length === 1 ? "it is" : "they are"}.`}`,
    detail: [n.plugin(e)],
    buttons: [
      { label: "Disable for me", step: i("local"), primary: true },
      { label: "Disable for everyone", step: i("project"), primary: false },
    ],
  };
}

// qOt @300301 —— 团队设置关闭后仍开启的规格
function qOt(
  e: string,
  t: string,
  n: ToggleTarget[],
  i: PluginNames,
): PluginErrorSpec {
  let o = [i.plugin(e)],
    r = _y(n.map((a) => i.plugin(a.pluginId))),
    s = n.length === 1;
  if (t === "local")
    return wa(
      "This plugin is still on.",
      `It's off in your .claude/settings.local.json, but settings this dialog can't change keep it on.${n.length === 0 ? "" : ` ${r} ${s ? "wasn't" : "weren't"} changed.`}`,
      o,
    );
  return {
    title: "This plugin is still on for you.",
    message: `It's now off for your team in .claude/settings.json, but other settings still turn it on for you, most likely your own .claude/settings.local.json.${n.length === 0 ? "" : ` Cancel leaves ${r} as ${s ? "it is" : "they are"}.`}`,
    detail: o,
    buttons: [
      {
        label: "Disable for me",
        step: {
          kind: "set-enabled",
          plugins: [{ pluginId: e, scope: "local" }, ...n],
          enabled: false,
        },
        primary: true,
      },
    ],
  };
}

// KOt @300328 —— 给规格 message 追加未变更项说明
function KOt(
  e: PluginErrorSpec,
  t: string[],
  n: PluginNames,
): PluginErrorSpec {
  if (t.length === 0) return e;
  let i = t.length === 1;
  return {
    ...e,
    message: `${_y(t.map(n.plugin))} ${i ? "wasn't" : "weren't"} changed. ${e.message}`,
  };
}

// GOt @300336 —— 移除市场确认规格
function GOt(e: string, t: string[], n: PluginNames): PluginErrorSpec {
  let i = t.length;
  return {
    title: "Remove this marketplace?",
    message:
      i === 0
        ? "None of its plugins are installed."
        : `This usually also uninstalls ${i === 1 ? "its installed plugin" : `its ${i} installed plugins`}, ${_y(t)}, and deletes what ${i === 1 ? "it" : "they"} saved.`,
    detail: [n.marketplace(e)],
    buttons: [
      {
        label: "Remove",
        step: { kind: "remove-marketplace", name: e },
        primary: false,
      },
    ],
  };
}

// ORe @300354 —— 已安装提示规格
function ORe(e: string, t: string): PluginErrorSpec {
  return {
    title: "This plugin is already installed.",
    message: "It's in your Installed list.",
    detail: [e],
    buttons: [
      { label: "Show it", step: { kind: "show-installed", pluginId: t } },
    ],
  };
}

// ZOt @300364 —— 市场列表过期规格（刷新后继续）
function ZOt(e: string, t: string, n: PluginNames): PluginErrorSpec {
  return {
    title: `This plugin isn't in your copy of "${n.marketplace(t)}".`,
    message:
      "Refreshing the marketplace downloads its latest list, then the install continues.",
    detail: [e],
    buttons: [
      {
        label: "Refresh the marketplace and retry",
        step: { kind: "refresh-marketplace-and-retry", marketplace: t },
      },
    ],
  };
}

// YOt @300378 —— 市场里没有该插件
function YOt(e: string, t: string, n: PluginNames): PluginErrorSpec {
  return wa(
    `This plugin isn't in "${n.marketplace(t)}".`,
    "The marketplace doesn't list a plugin by that name, even after a refresh.",
    [e],
  );
}

// XOt @300385 —— 链接安装无法自动选择规格
function XOt(e: string, t: string): PluginErrorSpec {
  return wa(
    "This plugin couldn't be selected automatically.",
    "The link's marketplace was added. On the Plugins tab, install this plugin only from the marketplace with the source below; the Marketplaces tab shows each one's source.",
    [e, HOt(t)],
  );
}

// ZPt @298091 —— addMarketplace 被拒 → Dg 弹窗状态（文案清洗）
function ZPt(e: MarketplaceRefusal, t: string): LinkRefusedState {
  let n = Lt(e.name);
  switch (e.kind) {
    case "name_taken":
      return {
        kind: "name_taken",
        name: n,
        link: Lt(t),
        ...(e.requested !== void 0 && { requested: Lt(e.requested) }),
      };
    case "stored":
      return { kind: "stored", name: n, folder: Lt(e.folder) };
    case "same_address":
    case "declared":
      return { kind: e.kind, name: n };
  }
}

/* ════════════════════════════════════════════════════════════════════
 * 子组件（原符号名 + 行号）
 * ════════════════════════════════════════════════════════════════════ */

// Sh @274554 —— 开关（轨道 + 滑块；zPt 用它画插件启停）
function ToggleSwitch({
  isOn: e,
  label: t,
  isLocked: n,
  tone: i = "accent",
}: {
  isOn: boolean;
  label?: string;
  isLocked?: boolean;
  tone?: "accent" | "ultracode";
}) {
  let o = i === "ultracode" ? Zw.trackOnUltracode : Zw.trackOn;
  return (
    <div className={`${Zw.toggle} ${n ? Zw.locked : ""}`}>
      {t && <span className={Zw.label}>{t}</span>}
      <div className={`${Zw.track} ${e ? o : ""}`}>
        <div className={`${Zw.thumb} ${e ? Zw.thumbOn : ""}`} />
      </div>
    </div>
  );
}
const Sh = ToggleSwitch;

// zPt @297532 —— 插件启停开关（role=switch + Enter/Space）
function PluginToggleSwitch({
  pluginName: e,
  isEnabled: t,
  held: n,
  onToggle: i,
}: {
  pluginName: string;
  isEnabled: boolean;
  held: boolean;
  onToggle: (v: boolean) => void;
}) {
  let o = () => {
    if (!n) i(!t);
  };
  return (
    <div
      role="switch"
      aria-checked={t}
      aria-disabled={n}
      aria-label={`Enable ${e}`}
      tabIndex={0}
      onClick={o}
      onKeyDown={(r) => {
        if (r.key === "Enter" || r.key === " ") {
          r.preventDefault();
          if (!r.repeat) o();
        }
      }}
      style={{ cursor: "pointer" }}
      title={
        t ? "Disable plugin (stays installed but will not load)" : "Enable plugin"
      }
    >
      <Sh isOn={t} />
    </div>
  );
}
const zPt = PluginToggleSwitch;

// za = PEt @267188 —— 通用图标按钮（fse=YKLzCw，styles.ts 已导出）
interface IconButtonProps {
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  ariaLabel?: string;
  children?: React.ReactNode;
  iconSize?: number;
  title?: string;
  disabled?: boolean;
  ariaExpanded?: boolean;
}
const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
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
    let c = o === 16 ? fse.iconButton16 : fse.iconButton20;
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
  },
);
const za = IconButton;

// woe = own/iwn @255061 —— heroicon ArrowPath（刷新/更新）
const RefreshIcon = forwardRef<
  SVGSVGElement,
  { title?: string; titleId?: string; className?: string }
>(function RefreshIcon({ title: e, titleId: t, ...n }, i) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={i}
      aria-labelledby={t}
      {...n}
    >
      {e ? <title id={t}>{e}</title> : null}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
      />
    </svg>
  );
});
const woe = RefreshIcon;

// u7e = gwn/mwn @255229 —— heroicon Cog6Tooth（选项配置）
const OptionsIcon = forwardRef<
  SVGSVGElement,
  { title?: string; titleId?: string; className?: string }
>(function OptionsIcon({ title: e, titleId: t, ...n }, i) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={i}
      aria-labelledby={t}
      {...n}
    >
      {e ? <title id={t}>{e}</title> : null}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
      />
    </svg>
  );
});
const u7e = OptionsIcon;

// lH = Ewn/kwn @255374 —— heroicon Trash（卸载/移除）
const TrashIcon = forwardRef<
  SVGSVGElement,
  { title?: string; titleId?: string; className?: string }
>(function TrashIcon({ title: e, titleId: t, ...n }, i) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={i}
      aria-labelledby={t}
      {...n}
    >
      {e ? <title id={t}>{e}</title> : null}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
      />
    </svg>
  );
});
const lH = TrashIcon;

// g7e = Lwn/Iwn @255402 —— heroicon XMark（关闭）
const CloseIcon = forwardRef<
  SVGSVGElement,
  { title?: string; titleId?: string; className?: string }
>(function CloseIcon({ title: e, titleId: t, ...n }, i) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={i}
      aria-labelledby={t}
      {...n}
    >
      {e ? <title id={t}>{e}</title> : null}
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
    </svg>
  );
});
const g7e = CloseIcon;

// Lg @281286 —— 官方市场徽标（Anthropic 品牌方块图样）
function OfficialBadge({
  width: e = 47,
  height: t = 38,
}: {
  width?: number;
  height?: number;
}) {
  return (
    <svg
      width={e}
      height={t}
      viewBox="0 0 47 38"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5.08191 10.0769V0.938461H9.37422V10.0769H5.08191ZM9.23305 10.0769V0.938461H13.5254V10.0769H9.23305ZM13.3842 10.0769V0.938461H17.6765V10.0769H13.3842ZM17.5353 10.0769V0.938461H21.8276V10.0769H17.5353ZM21.6865 10.0769V0.938461H25.9788V10.0769H21.6865ZM25.8376 10.0769V0.938461H30.1299V10.0769H25.8376ZM29.9888 10.0769V0.938461H34.2811V10.0769H29.9888ZM34.1399 10.0769V0.938461H38.4322V10.0769H34.1399ZM38.291 10.0769V0.938461H42.5834V10.0769H38.291ZM0.930769 19.0769V9.93846H5.22308V19.0769H0.930769ZM5.08191 19.0769V9.93846H9.37422V19.0769H5.08191ZM9.23305 19.0769V14.5077H13.5254V19.0769H9.23305ZM13.3842 19.0769V9.93846H17.6765V19.0769H13.3842ZM17.5353 19.0769V9.93846H21.8276V19.0769H17.5353ZM21.6865 19.0769V9.93846H25.9788V19.0769H21.6865ZM25.8376 19.0769V9.93846H30.1299V19.0769H25.8376ZM29.9888 19.0769V9.93846H34.2811V19.0769H29.9888ZM34.1399 19.0769V14.5077H38.4322V19.0769H34.1399ZM38.291 19.0769V9.93846H42.5834V19.0769H38.291ZM42.4422 19.0769V9.93846H46.7345V19.0769H42.4422ZM5.08191 28.0769V18.9385H9.37422V28.0769H5.08191ZM9.23305 28.0769V18.9385H13.5254V28.0769H9.23305ZM13.3842 28.0769V18.9385H17.6765V28.0769H13.3842ZM17.5353 28.0769V18.9385H21.8276V28.0769H17.5353ZM21.6865 28.0769V18.9385H25.9788V28.0769H21.6865ZM25.8376 28.0769V18.9385H30.1299V28.0769H25.8376ZM29.9888 28.0769V18.9385H34.2811V28.0769H29.9888ZM34.1399 28.0769V18.9385H38.4322V28.0769H34.1399ZM38.291 28.0769V18.9385H42.5834V28.0769H38.291ZM5.08191 37.0769V27.9385H9.37422V37.0769H5.08191ZM13.3842 37.0769V27.9385H17.6765V37.0769H13.3842ZM29.9888 37.0769V27.9385H34.2811V37.0769H29.9888ZM38.291 37.0769V27.9385H42.5834V37.0769H38.291Z"
        fill="#D97757"
      />
    </svg>
  );
}
const Lg = OfficialBadge;

// aPn @297618 —— 保存选项失败的提示文案
function aPn(e: OptionsFailureKind): string {
  switch (e) {
    case "timeout":
      return "Saving the options took too long.";
    case "unavailable":
      return "Claude Code couldn't be started.";
    case "failed":
      return "Something went wrong while saving.";
  }
}

// nC @297466 —— 确认弹窗：包一层 stopPropagation 的 div，经 tr 外壳渲染；
//   关闭时把焦点还给 returnFocusTo（或打开前的 activeElement）。
function ConfirmDialog({
  title: e,
  message: t,
  actions: n,
  closeLabel: i = "Cancel",
  detail: o,
  busy: r,
  error: s,
  returnFocusTo: a,
  onClose: l,
}: ConfirmDialogProps) {
  let c = useRef(a);
  c.current = a;
  let [d] = useState(() => document.activeElement);
  useEffect(
    () => () => {
      (c.current ??
        (d instanceof HTMLElement && d.isConnected ? d : null)
      )?.focus();
    },
    [d],
  );
  let u = useRef({ actions: n, onClose: l, busy: r });
  u.current = { actions: n, onClose: l, busy: r };
  let h = () => {
      if (u.current.busy === void 0) u.current.onClose();
    },
    p = n!.some((_) => _.primary !== void 0),
    f = (_: { primary?: boolean }, x: number) => _.primary ?? (!p && x === 0),
    g = n!.some(f),
    y = n!
      .map((_, x) => `${_.label}\x00${_.disabled ? 1 : 0}${f(_, x) ? 1 : 0}`)
      .join("\x01"),
    b = useMemo(
      () => [
        ...n!.map((_, x) => ({
          label: _.label,
          onClick: () => {
            if (u.current.busy === void 0) u.current.actions![x]?.onClick();
          },
          disabled: _.disabled,
          primary: f(_, x),
        })),
        { label: i, onClick: h, primary: !g },
      ],
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [y, g, i],
    );
  return (
    <div onKeyDown={(_) => _.stopPropagation()}>
      <Dialog
        title={e}
        onClose={h}
        buttons={b}
        showCloseButton={false}
        closeOnClickOutside={false}
      >
        <p className={cU.message}>{t}</p>
        {(typeof o === "string" ? [o] : (o ?? [])).map((_, x: number) => (
          <p key={x} className={cU.detail}>
            {_}
          </p>
        ))}
        {r && <p className={cU.busy}>{r}</p>}
        {!r && s && <p className={cU.error}>{s}</p>}
      </Dialog>
    </div>
  );
}
const nC = ConfirmDialog;

// HPt @297628 —— 插件选项编辑表单（schema 驱动：select/密码输入/必填校验，
//   保存后 refused 定位到具体字段 / failure、refused 通栏弹窗）。
function PluginOptionsForm({
  pluginName: e,
  title: t,
  keys: n,
  state: i,
  onSave: o,
  onCancel: r,
}: {
  pluginName: string;
  title: string;
  keys: string[];
  state: PluginOptionsState;
  onSave: (
    values: Record<string, string>,
  ) => Promise<PluginOptionsSaveResult>;
  onCancel: () => void;
}) {
  let s = (D: Record<string, unknown> | undefined, V: string) =>
      D !== undefined && Object.hasOwn(D, V) ? D[V] : void 0,
    [a] = useState<Record<string, string>>(() =>
      Object.fromEntries(n.map((D) => [D, (s(i.inputs, D) as string | undefined) ?? ""])),
    ),
    [l, c] = useState(a),
    [d, u] = useState(new Set<string>()),
    [h, p] = useState(false),
    f = useRef(false),
    g = useRef<HTMLDivElement | null>(null),
    y = () => (g.current?.querySelector("input, select") as HTMLElement | null) ?? null,
    [b, _] = useState<{ key: string; message: string } | null>(null),
    [x, w] = useState<OptionsFailure | null>(null),
    [C, S] = useState<string | null>(null),
    E = (D: string) =>
      i.configured.includes(D) &&
      s(i.choices, D) === void 0 &&
      (a[D] ?? "") === "",
    I = (D: string) => (s(i.schema, D) as PluginOptionsState["schema"][string] | undefined)?.required === true && !E(D),
    L = n.some((D) => I(D) && (l[D] ?? "").trim() === "");
  async function R() {
    if (L || f.current) return;
    f.current = true;
    _(null);
    w(null);
    p(true);
    try {
      let D: Record<string, string> = {};
      for (let F of n) {
        let z = s(i.choices, F) !== void 0 && i.unconfigured.includes(F);
        if (d.has(F) || z) D[F] = l[F] ?? "";
      }
      let { refused: V, failure: q } = await o(D);
      if (V?.option !== void 0 && n.includes(V.option))
        _({ key: V.option, message: V.message });
      else if (V) S(V.message);
      else if (q) w(q);
    } catch (D) {
      w({
        kind: "failed",
        detail: D instanceof Error ? D.message : String(D),
      });
    } finally {
      f.current = false;
      p(false);
    }
  }
  return (
    <div
      ref={g}
      className={Ee.serverDetail}
      onKeyDown={(D) => {
        if (D.key === "Escape") {
          D.preventDefault();
          D.stopPropagation();
          if (!h) r();
        }
      }}
    >
      <button className={Ee.backButton} onClick={r} disabled={h}>
        {"\u2190 Back to list"}
      </button>
      <h3 className={Ee.formTitle}>{Lt(t)}</h3>
      {n.map((D, V) => {
        let q = s(i.schema, D) as PluginOptionsState["schema"][string] | undefined,
          F = s(i.choices, D) as string[] | undefined,
          z = `plugin-option-${V}`,
          oe = b?.key === D,
          te = `${Ee.formInput}${oe ? ` ${Wt.fieldInputInvalid}` : ""}`,
          pe = (X: string) => {
            c((O) => ({ ...O, [D]: X }));
            u((O) => new Set(O).add(D));
          };
        return (
          <div key={D} className={Ee.formField}>
            <label className={Ee.formLabel} htmlFor={z}>
              {Lt(q?.title || D)}
              {I(D) && (
                <span className={Wt.requiredMark} aria-hidden="true">
                  *
                </span>
              )}
            </label>
            {F !== void 0 ? (
              <select
                id={z}
                className={te}
                aria-invalid={oe || void 0}
                aria-required={I(D) || void 0}
                value={l[D] ?? ""}
                onChange={(X) => pe(X.target.value)}
              >
                {F.map((X) => (
                  <option key={X} value={X}>
                    {Lt(X)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={z}
                type={q?.sensitive === true ? "password" : "text"}
                className={te}
                aria-invalid={oe || void 0}
                aria-required={I(D) || void 0}
                placeholder={E(D) ? "(unchanged)" : void 0}
                autoComplete="off"
                value={l[D] ?? ""}
                onChange={(X) => pe(X.target.value)}
                onKeyDown={(X) => {
                  if (X.key === "Enter" && !X.nativeEvent.isComposing) {
                    X.preventDefault();
                    R();
                  }
                }}
              />
            )}
            {oe ? (
              <span className={Wt.fieldError} role="alert">
                {Lt(b!.message)}
              </span>
            ) : (
              q?.description && (
                <span className={Wt.pluginDescription}>{Lt(q.description)}</span>
              )
            )}
          </div>
        );
      })}
      <div className={Ee.formActions}>
        <button
          className={`${Wt.actionButton} ${Wt.primary}`}
          onClick={() => void R()}
          disabled={h || L}
        >
          {h ? "Saving\u2026" : "Save configuration"}
        </button>
      </div>
      {x !== null && (
        <ConfirmDialog
          title="This plugin's options weren't saved."
          message={aPn(x.kind)}
          detail={e}
          actions={[
            {
              label: "Try again",
              primary: true,
              onClick: () => {
                w(null);
                R();
              },
            },
            {
              label: "Copy error",
              onClick: () => {
                navigator.clipboard.writeText(DA(x.detail)).then(
                  () => w(null),
                  () => {},
                );
              },
            },
          ]}
          returnFocusTo={y()}
          onClose={() => w(null)}
        />
      )}
      {C !== null && (
        <ConfirmDialog
          title="This plugin's options weren't saved."
          message="The plugin's options changed while this form was open. Go back and open them again."
          detail={e}
          actions={[
            { label: "Back to list", primary: true, onClick: r },
            {
              label: "Copy error",
              onClick: () => {
                navigator.clipboard.writeText(DA(C)).then(
                  () => S(null),
                  () => {},
                );
              },
            },
          ]}
          returnFocusTo={y()}
          onClose={() => S(null)}
        />
      )}
    </div>
  );
}
const HPt = PluginOptionsForm;

/* ════════════════════════════════════════════════════════════════════
 * oFt → PluginsDialog
 * ════════════════════════════════════════════════════════════════════ */
export function PluginsDialog({
  isOpen: e,
  context: t,
  operations: nUnknown,
  onClose: i,
  onRestartNeeded: o,
}: PluginsDialogProps) {
  // 类型放宽 for ChatArea wiring：operations 窄化回精确形状（仅类型断言，运行时逻辑不变）
  const n = nUnknown as PluginsDialogOperations;
  useSignals();
  let [r, s] = useState<"plugins" | "marketplaces">("plugins"), // 当前 tab
    [a, l] = useState(false), // 列表加载中
    [c, d] = useState(false), // marketplaces 输入框待聚焦
    u = useRef<HTMLInputElement | null>(null); // 市场输入框 ref
  useEffect(() => {
    let le = u.current;
    if (c && r === "marketplaces" && le) {
      le.focus();
      d(false);
    }
  }, [c, r, a]);
  let [h, p] = useState(false), // available 读取中
    [f, g] = useState<AvailablePluginInfo[]>([]), // 可安装插件列表
    [y, b] = useState<InstalledPluginInfo[]>([]), // 已安装插件列表
    [_, x] = useState<"not yet" | "read" | "failed">("not yet"), // available 读取状态
    w = useRef<unknown>(void 0), // available 读取错误
    C = useRef(y); // y 的 ref 镜像
  C.current = y;
  let [S, E] = useState(""), // 搜索词
    [I, L] = useState(false), // reload 失败标志
    R = n.pluginReloadFailed.value || I, // 重启横幅
    [D, V] = useState(false), // reload 失败弹窗
    [q, F] = useState<string | null>(null), // 首次加载失败文案
    [z, oe] = useState<string | null>(null), // 操作错误文案
    [te, pe] = useState<MarketplaceInfo[]>([]), // 市场列表
    [X, O] = useState(""), // 添加市场输入词
    [Q, de] = useState<AvailablePluginInfo | null>(null), // 待安装的 available 项
    [U, We] = useState(false), // 添加市场进行中
    [Ue, Be] = useState<string | null>(null), // 正在移除的市场名
    [De, tt] = useState<string | null>(null), // 正在更新的插件 key（FRe）
    [at, je] = useState<string | null>(null), // 更新结果提示行
    [mt, wt] = useState<LinkRefusedState | null>(null), // 链接市场被拒弹窗
    [Ot, Cn] = useState<McpServerLite[]>([]), // MCP 服务器列表
    [si, yi] = useState<UninstallDialogState | null>(null), // 卸载弹窗
    [$n, ji] = useState<string | void>(void 0), // 弹窗 busy 文案
    [io, Re] = useState<string | null>(null), // 弹窗错误文案
    [Tn, ei] = useState<string | null>(null), // 兜底错误文案（复制错误用）
    pi = useRef(si); // si 的 ref 镜像
  pi.current = si;
  let [Pn, yt] = useState<PopupState | null>(null), // 动作失败规格弹窗
    [we, pt] = useState<string | null>(null), // 安装后高亮的已安装插件
    Xt = useRef(Pn); // Pn 的 ref 镜像
  Xt.current = Pn;
  let Rn = useRef(new WeakMap<object, number>()), // spec → 弹窗 key
    zn = useRef(0), // spec id 计数
    Ei = (le: object) => {
      let be = Rn.current.get(le);
      if (be === void 0) {
        be = ++zn.current;
        Rn.current.set(le, be);
      }
      return be;
    },
    Gr = (le: object, be: PluginErrorSpec) => {
      Rn.current.set(be, Ei(le));
      return be;
    },
    gs = useRef(0), // accept 命令冷却截止时间戳
    jo = Pn?.spec;
  useLayoutEffect(() => {
    gs.current = Date.now() + FOn;
  }, [jo]);
  let [Wr, wo] = useState<PopupState[]>([]), // 弹窗排队
    oo = (le: PopupState) => wo((be) => [...be, le]), // 入队
    [Yn, ls] = useState(false), // 卸载进行中（row）
    [$s, Uu] = useState<OptionsFormState | null>(null), // 选项表单状态
    [Gn, qo] = useState(false), // 保存选项进行中
    [_r, Ko] = useState<OptionsLoadFailureState | null>(null), // 选项加载失败弹窗
    [Ur, ee] = useState<string | null>(null), // 正在打开选项的插件 id
    ne =
      si !== null ||
      Pn !== null ||
      mt !== null ||
      _r !== null ||
      D ||
      $s !== null; // 是否有任一覆盖层打开
  useEffect(() => {
    if (!e) wo((le) => (le.length > 0 ? [] : le));
    else if (Wr.length > 0 && !ne) {
      yt(Wr[0]!);
      wo((le) => le.slice(1));
    }
  }, [e, Wr, ne]);
  let ce = useRef(false), // 选项队列进行中
    fe = useRef<{ pluginId: string; pluginName: string }[]>([]), // 待开选项队列
    xe = useRef<HTMLDivElement | null>(null), // 对话框容器 ref
    Je = useId(), // aria-labelledby
    { trapTab: qe } = _5(xe), // 焦点陷阱
    Ut = (le: UninstallDialogState, be: string | null = null) => {
      ji(void 0);
      Re(null);
      ei(be);
      yi(le);
    },
    sn = () => {
      yi(null);
      ji(void 0);
      Re(null);
      ei(null);
    },
    On = (le: string) =>
      f.filter((be) =>
        le.includes("@") ? be.pluginId === le : be.entry.name === le,
      ),
    xi: PluginNames = {
      plugin: (le) => {
        let be = le.lastIndexOf("@");
        return i9(be === -1 ? le : le.slice(0, be));
      },
      marketplace: (le) => NA(Lt(le)),
      installableId: (le) => {
        let be = On(le);
        return be.length === 1 ? be[0]!.pluginId : void 0;
      },
      listed: (le) =>
        On(le).length > 0 || y.some((be) => be.source === le || be.name === le),
      availableKnown: _ === "read",
    },
    bo = (
      le: kh,
      be: (() => PluginErrorSpec | void | Promise<PluginErrorSpec | void>) | undefined = le.retry,
    ): PopupState => {
      let Ve = xj(le.error);
      return {
        spec: KOt($Ot(le.action, Ve, xi), le.unchanged, xi),
        action: le.action,
        retry: be,
        detail: Lt(Ve.detail),
      };
    },
    Xi = (le: kh) => {
      oo(bo(le));
    },
    // —— 列表加载（竞态序号 Ca/js 守卫）——
    [fi, bs] = useState<PendingLinkInstall | null>(null), // 链接插件自动安装前置状态
    Ds = useRef<PendingLinkInstall | null>(null), // 已处理的 fi（去重）
    Ca = useRef(0), // 发起序号
    js = useRef(0), // 完成序号
    _n = async () => {
      let le = ++Ca.current;
      try {
        let [be, Ve, $e] = await Promise.all([
          n.listPlugins(),
          n.listMarketplaces(),
          n.getMcpServers(),
        ]);
        if (le < js.current) return;
        js.current = le;
        pe(Ve.marketplaces);
        b(be.installed);
        Cn($e.mcpServers ?? []);
        F(null);
      } catch (be) {
        if (le >= js.current) throw be;
      }
    },
    Ce = async () => {
      if (a) return;
      l(true);
      try {
        await _n();
      } catch (le) {
        F(le instanceof Error ? le.message : String(le));
        Xi(new kh({ kind: "load" }, le));
      } finally {
        l(false);
      }
    },
    Mt = async () => {
      if (h) return;
      p(true);
      let le = ++Ca.current;
      try {
        let be = await n.listPlugins({ includeAvailable: true });
        if (le < js.current) return;
        js.current = le;
        let Ve = new Set(be.installed.map((hn) => hn.source)),
          $e = be.available!.filter((hn) => !Ve.has(hn.pluginId));
        g($e);
        b(be.installed);
        x("read");
      } catch (be) {
        w.current = be;
        x((Ve) => (Ve === "read" ? Ve : "failed"));
      } finally {
        p(false);
      }
    },
    yn = async (): Promise<InstalledPluginInfo[] | undefined> => {
      let le = ++Ca.current;
      try {
        let [be, Ve, $e] = await Promise.all([
          n.listPlugins({ includeAvailable: true }),
          n.listMarketplaces(),
          n.getMcpServers(),
        ]);
        if (le < js.current) return;
        js.current = le;
        pe(Ve.marketplaces);
        b(be.installed);
        Cn((ai: McpServerLite[]) => $e.mcpServers ?? ai);
        let hn = new Set(be.installed.map((ai) => ai.source)),
          kn = be.available!.filter((ai) => !hn.has(ai.pluginId));
        g(kn);
        x("read");
        return be.installed;
      } catch {
        return;
      }
    };
  useEffect(() => {
    if (e) {
      pt(null);
      Ce().then(() => {
        Mt();
      });
    }
  }, [e]);
  useEffect(() => {
    // 宿主链接请求的插件自动安装前置（pendingPluginInstall）
    let le = t.pendingPluginInstall?.value as
      | { pluginName: string; marketplaceSource: string }
      | undefined;
    if (!le) return;
    bs({
      pluginName: le.pluginName,
      marketplaceSource: le.marketplaceSource,
      marketplaceName: null,
      marketplaceAdded: false,
      needsMarketplaceConfirmation: false,
    });
  }, [e, t]);
  useEffect(() => {
    // fi：先查链接市场是否已在设置里（findLinkMarketplace），决定确认/直装
    if (!fi || !e) return;
    if (fi.marketplaceAdded || fi.needsMarketplaceConfirmation) return;
    if (Ds.current === fi) return;
    let le = fi;
    Ds.current = le;
    n
      .findLinkMarketplace(le.marketplaceSource)
      .then(
        (be) =>
          typeof be?.marketplaceName === "string" && be.marketplaceName !== ""
            ? be.marketplaceName
            : void 0,
        () => {
          return;
        },
      )
      .then((be) => {
        bs((Ve) => {
          if (Ve !== le) return Ve;
          return be === void 0
            ? { ...Ve!, needsMarketplaceConfirmation: true }
            : { ...Ve!, marketplaceAdded: true, marketplaceName: be };
        });
      });
  }, [fi, e, n]);
  useEffect(() => {
    // fi 市场就绪后：选列表项 / 缺市场 → 规格 / 列表读取失败 → 规格变体
    if (!fi?.marketplaceAdded || h) return;
    if (_ === "not yet") return;
    let { pluginName: le, marketplaceName: be } = fi;
    E(Lt(le));
    let Ve = f.find((hn) => hn.entry.name === le && hn.marketplaceName === be),
      $e = i9(le);
    if (Ve) de(Ve);
    else if (be === null) oo({ spec: XOt($e, fi.marketplaceSource) });
    else {
      let hn = `${le}@${be}`;
      if (y.some((kn) => kn.source === hn)) oo({ spec: ORe($e, hn) });
      else if (_ === "failed") {
        let kn = bo(
          new kh({ kind: "load" }, w.current ?? Error("The list was not read.")),
          () => jb(le, be),
        );
        oo({
          ...kn,
          spec: {
            ...kn.spec,
            title: "The list of plugins you can install couldn't be loaded.",
          },
        });
      } else oo({ spec: ZOt($e, be, xi), retry: () => jb(le, be) });
    }
    bs(null);
  }, [fi, h, _, f, y]);
  let Qi = (le: string, be: string) => {
    Array.from(xe.current?.querySelectorAll(`[${le}]`) ?? [])
      .find((Ve) => Ve.getAttribute(le) === be)
      ?.scrollIntoView?.({ block: "nearest" });
  };
  useEffect(() => {
    if (we !== null) Qi("data-installed-id", we);
  }, [we]);
  useEffect(() => {
    if (Q !== null) Qi("data-available-id", Q.pluginId);
  }, [Q]);
  if (!e) return null;
  let fr = async (le: PendingLinkInstall) => {
      // 链接市场补加：addMarketplace → 拒绝归类 / 竞态刷新 → fi 置为已加市场
      We(true);
      try {
        let be: AddMarketplaceResult;
        try {
          be = await n.addMarketplace(le.marketplaceSource);
        } catch (kn) {
          if (xj(kn).cliTooOld) {
            wt({ kind: "unsupported" });
            bs(null);
            return;
          }
          throw new kh(
            {
              kind: "add-marketplace",
              source: le.marketplaceSource,
              fromLink: true,
            },
            kn,
          );
        }
        if (be.refused) {
          wt(ZPt(be.refused, le.marketplaceSource));
          bs(null);
          return;
        }
        let Ve = ++Ca.current,
          [$e, hn] = await Promise.all([
            n.listMarketplaces(),
            n.listPlugins({ includeAvailable: true }),
          ]);
        if (Ve >= js.current) {
          js.current = Ve;
          pe($e.marketplaces);
          let kn = new Set(hn.installed.map((ai) => ai.source));
          g(hn.available!.filter((ai) => !kn.has(ai.pluginId)));
          b(hn.installed);
          x("read");
        }
        bs({
          ...le,
          marketplaceAdded: true,
          needsMarketplaceConfirmation: false,
          marketplaceName: be.marketplaceName ?? null,
        });
      } finally {
        We(false);
      }
    },
    Go = async () => {
      if (!fi) return;
      let le = fi,
        be = () => fr(le);
      try {
        await be();
      } catch (Ve) {
        bs(null);
        let $e = Ve instanceof kh ? Ve : new kh({ kind: "load" }, Ve);
        oo(bo($e, be));
      }
    },
    qs = (le: React.KeyboardEvent<HTMLDivElement>) => {
      if (le.key === "Escape") {
        le.preventDefault();
        rd();
        return;
      }
      qe(le);
    },
    Ks = async () => {
      oe(null);
      let le: boolean;
      try {
        le = (await n.reloadPlugins()).failed > 0;
      } catch {
        le = true;
      }
      V(le);
    },
    Sa = async (le: { needsRestart: boolean }) => {
      // 重启兜底 + 静默刷新；返回最新 installed 列表
      let [, be] = await Promise.all([le.needsRestart ? Ks() : void 0, yn()]);
      if (le.needsRestart)
        try {
          let Ve = await n.getMcpServers();
          Cn(($e: McpServerLite[]) => Ve.mcpServers ?? $e);
        } catch {}
      return be;
    },
    Lr = async (le: PluginAction, be: () => Promise<void>) => {
      // 更新时挂 Updating… 动画（De = FRe(plugin)）；非 update 动作直接跑
      if (le.kind !== "update") return be();
      je(null);
      tt(FRe(le.plugin));
      try {
        await be();
      } finally {
        tt(null);
      }
    },
    Ac = async (le: PluginAction): Promise<PluginOperationResult> => {
      try {
        switch (le.kind) {
          case "install":
            return await n.installPlugin(le.plugin.pluginId, le.scope!, le.acceptId);
          case "update":
            return await n.updatePlugin(le.plugin.source, le.scope!, le.acceptId);
          case "set-enabled":
            return await n.setPluginEnabled(le.pluginId, le.enabled, le.scope);
          case "add-marketplace": {
            await n.addMarketplace(le.source, le.fromLink ? {} : { typedByUser: true });
            return { needsRestart: false };
          }
          case "remove-marketplace": {
            await n.removeMarketplace(le.name);
            return { needsRestart: true };
          }
          case "refresh-marketplace": {
            await n.refreshMarketplace(le.name);
            return { needsRestart: false };
          }
          case "load": {
            await _n();
            return { needsRestart: false };
          }
        }
      } catch (be) {
        throw new kh(le, be);
      }
    },
    Gs = async (le: PluginAction, be: PluginOperationResult) => {
      // 动作后处理：更新提示 / 选项队列 / MCP 刷新 / 列表静默刷新
      switch (le.kind) {
        case "update": {
          let Ve = FA(le.plugin);
          if (be.needsRestart) Ks();
          else if (be.updateOutcome !== void 0)
            je(
              be.updateOutcome === "skipped"
                ? be.skippedBecause === "pinned"
                  ? `${Ve} was not updated because the plugins that use it limit which version it can have.`
                  : be.skippedBecause === "version_unreadable"
                    ? `${Ve} was not updated because its marketplace's version file couldn't be used.`
                    : `${Ve} was not updated.`
                : be.refreshFailed === true
                  ? `${Ve} may already be at the latest version; the marketplace couldn't be checked.`
                  : `No newer version of ${Ve} was found.`,
            );
          await yn();
          return;
        }
        case "install": {
          let Ve = await Sa(be),
            $e = Ve?.find((hn) => hn.source === le.plugin.pluginId);
          if (Ve === void 0 || $e?.hasUserConfig === true)
            await xp(le.plugin.pluginId, i9(le.plugin.entry.name), "unset");
          return;
        }
        case "set-enabled":
        case "remove-marketplace":
          await Sa(be);
          return;
        case "add-marketplace": {
          O("");
          await yn();
          return;
        }
        case "refresh-marketplace":
          await yn();
          return;
        case "load": {
          Mt();
          return;
        }
      }
    },
    lu = async (le: PluginAction) => {
      // 统一动作入口：清错误 → Ac → Gs；失败入队规格弹窗
      oe(null);
      pt(null);
      try {
        await Gs(le, await Ac(le));
      } catch (be) {
        if (le.kind !== "load") yn();
        Xi(be instanceof kh ? be : new kh(le, be));
      }
    },
    Od = async (
      le: string,
      be: () => PluginErrorSpec | void | Promise<PluginErrorSpec | void>,
      Ve?: () => PluginErrorSpec | void | Promise<PluginErrorSpec | void>,
    ) => {
      // 弹窗内异步包装：busy 文案 + 完成/失败态
      yt(($e) => ($e ? { ...$e, busy: le, error: null } : $e));
      try {
        let $e = await be();
        yt($e ? { spec: $e } : null);
      } catch ($e) {
        let hn = $e instanceof kh ? $e : new kh({ kind: "load" }, $e);
        yn();
        yt(bo(hn, hn.retry ?? Ve));
      }
    },
    od = async (
      le: ToggleTarget[],
      be: boolean,
      Ve = le.length > 1,
    ): Promise<PluginErrorSpec | undefined> => {
      // 批量启停：项目级启用先行确认（jOt）、already_in_goal_state 跳过、
      // 链式失败重试（kh.retry 从失败项续跑）、最后 qOt 规格提示
      let $e: ToggleTarget[] = [],
        hn = false,
        kn = false,
        ai: PluginErrorSpec | undefined,
        Fo = le.length,
        Vr: Awaited<ReturnType<typeof Sa>> | undefined;
      try {
        for (let [xf, Fd] of le.entries()) {
          let Ng = le.slice(xf + 1);
          if (
            !be &&
            Fd.scope === void 0 &&
            C.current.some(
              (Mg) => Mg.source === Fd.pluginId && Mg.projectEnabled === true,
            )
          ) {
            ai = jOt(Fd.pluginId, Ng, xi);
            Fo = xf;
            break;
          }
          let ok = await Ac({
            kind: "set-enabled",
            pluginId: Fd.pluginId,
            enabled: be,
            scope: Fd.scope,
          }).catch((Mg: unknown) => {
            let Pg =
              Mg instanceof kh
                ? Mg
                : new kh(
                    { kind: "set-enabled", pluginId: Fd.pluginId, enabled: be },
                    Mg,
                  );
            if (Ve && xj(Pg.error).code === "already_in_goal_state")
              return { needsRestart: false, skipped: true };
            throw new kh(
              Pg.action,
              Pg.error,
              () => od(le.slice(xf), be, Ve),
              Ng.map((sC) => sC.pluginId),
            );
          });
          hn = true;
          if (!ok.skipped) $e.push(Fd);
          kn ||= ok.needsRestart;
        }
      } finally {
        if (hn) Vr = await Sa({ needsRestart: kn });
      }
      let ka = $e.find(
        (xf) =>
          !be &&
          (xf.scope === "project" || xf.scope === "local") &&
          Vr?.some((Fd) => Fd.source === xf.pluginId && Fd.enabled === true),
      );
      if (ka?.scope === "project" || ka?.scope === "local")
        return qOt(ka.pluginId, ka.scope, le.slice(Fo), xi);
      return ai;
    },
    cu = (le: ToggleTarget[], be: boolean, Ve: "popup" | "row") => {
      // 启停入口：popup 走弹窗 busy，row 直接跑并弹规格
      pt(null);
      if (Ve === "popup") {
        Od(be ? "Turning on\u2026" : "Turning off\u2026", () => od(le, be));
        return;
      }
      oe(null);
      od(le, be).then(
        ($e) => {
          if ($e) oo({ spec: $e });
        },
        ($e) => {
          yn();
          if ($e instanceof kh) Xi($e);
        },
      );
    },
    jb = async (le: string, be: string): Promise<PluginErrorSpec | void> => {
      // 重试安装：刷新列表后选中市场项；仍缺 → 规格
      let Ve = ++Ca.current,
        $e = await n.listPlugins({ includeAvailable: true }),
        hn = new Set($e.installed.map((ka) => ka.source)),
        kn = $e.available!.filter((ka) => !hn.has(ka.pluginId));
      if (Ve >= js.current) {
        js.current = Ve;
        b($e.installed);
        g(kn);
        x("read");
      }
      let ai = kn.find(
          (ka) => ka.entry.name === le && ka.marketplaceName === be,
        ),
        Fo = i9(le);
      if (ai !== void 0) {
        s("plugins");
        E(Lt(le));
        pt(null);
        de(ai);
        return;
      }
      let Vr = `${le}@${be}`;
      return hn.has(Vr) ? ORe(Fo, Vr) : YOt(Fo, be, xi);
    },
    ec = (le: string) => {
      // offer-install：按 pluginId 选中 available 项
      let be = f.find((Ve) => Ve.pluginId === le);
      if (be === void 0) return;
      s("plugins");
      E("");
      pt(null);
      de(be);
    },
    vm = (le: string) => {
      // 移除市场确认规格（统计其已安装插件）
      let be = w0(
        y.filter((Ve) => eFt(Ve) === le).map(FA),
      );
      yt({ spec: GOt(le, be, xi) });
    },
    _p = (le: SpecStep) => {
      // 弹窗按钮 step 分发
      let be = Xt.current;
      if (be === null) return;
      switch (le.kind) {
        case "retry": {
          let { retry: Ve } = be,
            $e = be.action ? nFt(be.action) : undefined;
          if (Ve !== void 0) Od("Trying again\u2026", Ve, Ve);
          else if ($e !== void 0)
            Od("Trying again\u2026", async () => {
              await Gs($e, await Ac($e));
            });
          return;
        }
        case "accept-command": {
          let Ve = be.action;
          if (
            (Ve?.kind !== "install" && Ve?.kind !== "update") ||
            Date.now() < gs.current
          )
            return;
          let $e = { ...Ve, acceptId: le.acceptId };
          Od(
            Ve.kind === "update" ? "Updating\u2026" : "Installing\u2026",
            async () => {
              await Lr($e, async () => {
                await Gs($e, await Ac($e));
              });
            },
          );
          return;
        }
        case "turn-on-and-retry": {
          let Ve = be.action;
          if (Ve?.kind !== "update") return;
          let $e = { kind: "set-enabled", pluginId: le.pluginId, enabled: true } as const,
            hn = {
              ...Ve,
              acceptId: void 0,
              plugin: { ...Ve.plugin, enabled: true },
            },
            kn = () =>
              Lr(hn, async () => {
                await Gs(hn, await Ac(hn));
              }),
            ai = (Vr: () => Promise<void>) => (ka: unknown) => {
              throw ka instanceof kh
                ? new kh(ka.action, ka.error, Vr, ka.unchanged)
                : ka;
            },
            Fo = async () => {
              await Ac($e)
                .then((Vr) => Gs($e, Vr))
                .catch(ai(Fo));
              await kn().catch(ai(kn));
            };
          Od("Turning it on and updating\u2026", Fo);
          return;
        }
        case "refresh-marketplace-and-retry": {
          let { retry: Ve } = be,
            $e = be.action ? nFt(be.action) : undefined,
            hn = async () => {
              await Ac({ kind: "refresh-marketplace", name: le.marketplace });
              if (Ve !== void 0) return Ve();
              if ($e !== void 0) await Gs($e, await Ac($e));
            };
          Od("Refreshing the marketplace\u2026", hn, hn);
          return;
        }
        case "refresh-list": {
          yt(null);
          yn();
          return;
        }
        case "set-enabled": {
          cu(le.plugins, le.enabled, "popup");
          return;
        }
        case "offer-install": {
          yt(null);
          ec(le.pluginId);
          return;
        }
        case "remove-marketplace": {
          let Ve = { kind: "remove-marketplace", name: le.name } as const;
          Od("Removing\u2026", async () => {
            Be(le.name);
            try {
              await Gs(Ve, await Ac(Ve));
            } finally {
              Be(null);
            }
          });
          return;
        }
        case "show-installed": {
          yt(null);
          s("plugins");
          E("");
          pt(le.pluginId);
          return;
        }
        case "copy-error": {
          navigator.clipboard.writeText(DA(be.detail ?? "")).then(
            () =>
              yt((Ve) => {
                if (Ve !== be) return Ve;
                return Ve.spec.buttons.some(($e) => $e.step.kind === "retry")
                  ? {
                      ...Ve,
                      error: null,
                      spec: Gr(Ve.spec, {
                        ...Ve.spec,
                        buttons: Ve.spec.buttons.map(($e) =>
                          $e.step.kind === "copy-error"
                            ? { ...$e, label: "Copied" }
                            : $e,
                        ),
                      }),
                    }
                  : null;
              }),
            () =>
              yt((Ve) =>
                Ve === be
                  ? {
                      ...Ve,
                      error: "Copying didn't work. Click Copy error again.",
                    }
                  : Ve,
              ),
          );
          return;
        }
      }
    },
    yp = (le: AvailablePluginInfo, be: string) => {
      // Install 按钮：选 scope 即装
      de(null);
      lu({ kind: "install", plugin: le, scope: be });
    },
    xp = async (le: string, be: string, Ve: "unset" | "all") => {
      // 选项编辑队列：安装后自动开（unset）/ 手动开（all）；失败弹 c0
      if (ce.current) {
        if (Ve === "unset" && !fe.current.some((kn) => kn.pluginId === le))
          fe.current.push({ pluginId: le, pluginName: be });
        return;
      }
      ce.current = true;
      ee(le);
      oe(null);
      let $e = false,
        hn = false;
      try {
        let kn: PluginOptionsLoadResult;
        try {
          kn = await n.getPluginOptions(le);
        } catch (Vr) {
          kn = {
            failure: {
              kind: "failed",
              detail: Vr instanceof Error ? Vr.message : String(Vr),
            },
          };
        }
        let { options: ai } = kn;
        if (ai === void 0) {
          hn = true;
          Ko({
            pluginName: be,
            failure: kn.failure ?? { kind: "failed", detail: "" },
            afterInstall: Ve === "unset",
            tryAgain: () => void xp(le, be, Ve),
          });
          return;
        }
        let Fo =
          Ve === "all"
            ? Object.keys(ai.schema)
            : ai.unconfigured.filter((Vr) => Object.hasOwn(ai.schema, Vr));
        if (Fo.length === 0) return;
        $e = true;
        s("plugins");
        Uu({ pluginId: le, pluginName: be, keys: Fo, state: ai });
      } finally {
        ee(null);
        ce.current = $e || hn;
        if (!$e && !hn) qb();
      }
    },
    qb = () => {
      // 选项队列下一个
      let le = fe.current.shift();
      if (le !== void 0) xp(le.pluginId, le.pluginName, "unset");
    },
    wp = () => {
      // 选项表单取消：清队列标志后继续
      ce.current = false;
      Uu(null);
      qb();
    },
    yy = async (
      le: string,
      be: Record<string, string>,
    ): Promise<PluginOptionsSaveResult> => {
      // 保存选项：refused/failure 原样回给表单；成功后关表单 + 重启兜底
      qo(true);
      try {
        let Ve = await n.savePluginOptions(le, be);
        if (Ve.refused !== void 0) return { refused: Ve.refused };
        if (Ve.failure !== void 0) return { failure: Ve.failure };
        wp();
        if (Ve.needsRestart) {
          L(true);
          Sa({ needsRestart: true });
        }
        return {};
      } finally {
        qo(false);
      }
    },
    rd = () => {
      // 关闭对话框（保存选项时不关）
      if (!Gn) i();
    },
    yf = async (
      le: "popup" | "row",
      be: InstalledPluginInfo,
      Ve: string,
      $e: boolean,
    ) => {
      // 卸载执行：local scope 且项目启用时补关；失败分弹窗/行内/规格
      if (le === "popup") {
        ji("Uninstalling\u2026");
        Re(null);
      }
      let hn: PluginOperationResult;
      try {
        hn = await n.uninstallPlugin(be.source, Ve, $e);
        if (Ve === "local" && be.enabled === false) {
          let kn: boolean;
          try {
            let Fo = (await n.listPlugins()).installed.filter(
              (Vr) => Vr.source === be.source,
            );
            kn =
              Fo.length > 0
                ? Fo.some((Vr) => Vr.enabled === true)
                : be.projectEnabled === true;
          } catch {
            kn = be.projectEnabled === true;
          }
          if (kn)
            try {
              await n.setPluginEnabled(be.source, false, "local");
            } catch (ai) {
              throw new BRe(ai instanceof Error ? ai.message : String(ai));
            }
        }
      } catch (kn) {
        let ai = Lt(kn instanceof Error ? kn.message : String(kn)),
          Fo = kn instanceof BRe;
        if (Fo) Sa({ needsRestart: true });
        else yn();
        if (le === "row" && pi.current !== null) {
          oe(
            Fo
              ? `${FA(be)} was uninstalled, but it's still on for you.`
              : `${FA(be)} wasn't uninstalled.`,
          );
          return;
        }
        if (Fo) Ut({ kind: "still-on", plugin: be }, ai);
        else if (le === "popup") {
          ji(void 0);
          ei(ai);
          Re("Uninstalling didn't work.");
        } else
          Ut(
            { kind: "uninstall-failed", plugin: be, scope: Ve, keepData: $e },
            ai,
          );
        return;
      }
      if (le === "row") {
        await Sa(hn);
        return;
      }
      sn();
      ls(true);
      try {
        await Sa(hn);
      } finally {
        ls(false);
      }
    },
    Vu = async (le: InstalledPluginInfo, be: string, Ve: "popup" | "row") => {
      // 卸载前置：项目启用拦截 / saved-data 确认 / 直接卸载
      if (Yn || De !== null) return;
      oe(null);
      if (le.projectEnabled === true && (le.enabled !== false || be === "project")) {
        Ut({ kind: "project-enabled", plugin: le, scope: be });
        return;
      }
      if (Ve === "popup") {
        ji("Uninstalling\u2026");
        Re(null);
      } else ls(true);
      try {
        let $e: InstalledPluginInfo | undefined,
          hn = false;
        try {
          let ai = (
            await n.listPlugins({ dataSizeOf: le.source })
          ).installed.filter((Fo) => Fo.source === le.source);
          $e = ai.length <= 1 ? ai.find((Fo) => Fo.scope === be) : void 0;
          hn = ai.length === 1 && $e !== void 0;
        } catch {
          $e = { ...le, dataDirUnreadable: true };
        }
        if (Ve === "row" && pi.current !== null) return;
        if ($e?.dataDirSize !== void 0 || $e?.dataDirUnreadable === true) {
          Ut({ kind: "saved-data", plugin: $e!, scope: be });
          return;
        }
        await yf(Ve, le, be, !hn);
      } finally {
        if (Ve === "row") ls(false);
      }
    },
    _m = async (le: InstalledPluginInfo, be: string) => {
      // 更新入口（带 Updating… 动画）
      if (De || Yn) return;
      await Lr({ kind: "update", plugin: le, scope: be }, () =>
        lu({ kind: "update", plugin: le, scope: be }),
      );
    },
    c0 = (le: OptionsLoadFailureState): Omit<ConfirmDialogProps, "returnFocusTo"> => {
      // 选项加载失败弹窗 props
      let { kind: be } = le.failure,
        Ve = le.afterInstall
          ? be === "timeout"
            ? "It's installed, but loading its options took too long."
            : be === "unavailable"
              ? "It's installed, but Claude Code couldn't be started to load its options."
              : "It's installed, but its options couldn't be read."
          : be === "timeout"
            ? "Loading the options took too long."
            : be === "unavailable"
              ? "Claude Code couldn't be started."
              : "Something went wrong while loading.",
        $e = () => {
          ce.current = false;
          Ko(null);
          qb();
        };
      return {
        title: "This plugin's options couldn't be loaded.",
        message: Ve,
        detail: le.pluginName,
        actions: [
          {
            label: "Try again",
            primary: true,
            onClick: () => {
              ce.current = false;
              Ko(null);
              le.tryAgain();
            },
          },
          {
            label: "Copy error",
            onClick: () => {
              navigator.clipboard
                .writeText(DA(le.failure.detail))
                .then($e, () => {});
            },
          },
        ],
        onClose: $e,
      };
    },
    Dg = (le: LinkRefusedState): Omit<ConfirmDialogProps, "returnFocusTo"> => {
      // 链接市场被拒弹窗 props
      let Ve = { actions: [], closeLabel: "OK", onClose: () => wt(null) };
      switch (le.kind) {
        case "unsupported":
          return {
            title: "This link's marketplace wasn't added.",
            message:
              "Your Claude Process Wrapper setting starts a version of Claude Code that is too old to add a marketplace from a link, so nothing changed and the plugin wasn't installed. Update the Claude Code it starts, then open the link again.",
            ...Ve,
          };
        case "same_address":
          return {
            title: "You already have this marketplace.",
            message:
              "Yours was added from the same address with a sign-in or other settings the link doesn't include, so the link's marketplace wasn't added. Install the plugin from the Plugins tab instead.",
            detail: le.name,
            ...Ve,
          };
        case "declared":
          return {
            title:
              "Your Claude Code settings already list a marketplace with this name.",
            message:
              "That entry gives it a different source, so the link's marketplace wasn't added and the plugin wasn't installed. If you can edit that entry, change it, then open the link again.",
            detail: le.name,
            ...Ve,
          };
        case "stored":
          return {
            title: "This link's marketplace wasn't added.",
            message:
              "Nothing changed and the plugin wasn't installed. Files for a marketplace with this name are most likely already in the folder shown below. Remove that marketplace on the Marketplaces tab, or delete the folder if it isn't listed, then open the link again.",
            detail: [le.name, le.folder],
            ...Ve,
          };
        case "name_taken":
          if (le.requested !== void 0)
            return {
              title: MRe,
              message: `${PRe} The link's marketplace wasn't added and the plugin wasn't installed. To use the link's instead, remove yours on the Marketplaces tab, then open the link again. The first name below is yours.`,
              detail: [le.name, le.requested],
              ...Ve,
            };
          return {
            title: "You already have a marketplace with this name.",
            message:
              "The link's marketplace comes from a different source, so it wasn't added and the plugin wasn't installed. If you trust the link's source below more than yours, remove yours on the Marketplaces tab, then open the link again.",
            detail: [le.name, le.link],
            ...Ve,
          };
      }
    },
    d0 = (le: string, be: boolean) => {
      // 行内启停（单目标，row 模式）
      cu([{ pluginId: le }], be, "row");
    },
    $u = () => {
      // Restart 按钮：回调宿主并关对话框
      o();
      i();
    },
    ym = (le: InstalledPluginInfo, { loadErrors: be = true } = {}) => {
      // 复制错误：load errors + 兜底错误拼接
      let Ve = be ? [...(le.errors ?? [])] : [];
      if (Tn) Ve.push(Tn);
      navigator.clipboard.writeText(Ve.map(DA).join(" | ")).then(sn, () => {
        Re("Copying didn't work. Try again.");
      });
    },
    ik = (le: UninstallDialogState): ConfirmDialogProps => {
      // 卸载相关弹窗 props（load-failed/project-enabled/saved-data/…）
      let { plugin: be } = le,
        Ve = { busy: $n ?? undefined, error: io ?? undefined, returnFocusTo: xe.current, onClose: sn },
        $e = FA(be),
        hn =
          Tn !== null
            ? [
                {
                  label: "Copy error",
                  onClick: () => ym(be, { loadErrors: false }),
                },
              ]
            : [],
        kn = {
          label: "Disable for me",
          primary: true,
          onClick: () => {
            sn();
            cu([{ pluginId: be.source, scope: "local" }], false, "row");
          },
        };
      switch (le.kind) {
        case "load-failed": {
          let ai = be.errors ?? [],
            Fo = mRe(ai[0] ?? "", be.errorDetails?.[0]),
            Vr = tFt(be),
            ka = be.errorDetails?.[0],
            Fd =
              ka?.type === "marketplace-not-found" &&
              ka.registrationHidden !== void 0
                ? [
                    {
                      label: "Add marketplace again",
                      primary: true,
                      onClick: () => {
                        sn();
                        s("marketplaces");
                        d(true);
                      },
                    },
                    {
                      label: "Remove marketplace",
                      primary: false,
                      disabled: Ue !== null,
                      onClick: () => {
                        sn();
                        vm(eFt(be));
                      },
                    },
                  ]
                : [];
          return {
            title: `${$e} couldn't be loaded`,
            message:
              ai.length > 1
                ? `${Fo} There are ${ai.length - 1} more; Copy error includes them all.`
                : Fo,
            actions: [
              ...Fd,
              ...(be.enabled !== false
                ? [
                    {
                      label: "Disable",
                      primary: Fd.length === 0,
                      onClick: () => {
                        sn();
                        cu([{ pluginId: be.source }], false, "row");
                      },
                    },
                  ]
                : []),
              ...(Vr !== void 0
                ? [
                    {
                      label: "Uninstall",
                      primary: false,
                      disabled: De !== null || Yn,
                      onClick: () => void Vu(be, Vr, "popup"),
                    },
                  ]
                : []),
              { label: "Copy error", onClick: () => ym(be) },
            ],
            ...Ve,
          };
        }
        case "project-enabled": {
          let ai = y.find(
            (Fo) => Fo.source === be.source && Fo.scope === "project",
          );
          return {
            title: "This plugin is turned on for your whole team.",
            message:
              le.scope === "project"
                ? "It's turned on in .claude/settings.json, which your team shares, so uninstalling it removes it for everyone on your team who uses this project."
                : "It's turned on in .claude/settings.json, which your team shares, so uninstalling your copy would leave it on.",
            detail: $e,
            actions: [
              ...(be.enabled !== false ? [kn] : []),
              ...(ai !== void 0
                ? [
                    {
                      label: "Uninstall for everyone",
                      primary: false,
                      onClick: () => void yf("popup", ai, "project", true),
                    },
                  ]
                : []),
              ...hn,
            ],
            ...Ve,
          };
        }
        case "saved-data":
          return {
            title:
              be.dataDirSize !== void 0
                ? "This plugin has saved data."
                : "This plugin may have saved data.",
            message:
              be.dataDirSize !== void 0
                ? `Uninstalling it deletes ${be.dataDirSize.human} of saved data unless you keep it.`
                : "Uninstalling it deletes any saved data unless you keep it.",
            detail: $e,
            actions: [
              {
                label: "Keep",
                primary: true,
                onClick: () => void yf("popup", be, le.scope, true),
              },
              {
                label: "Delete",
                primary: false,
                onClick: () => void yf("popup", be, le.scope, false),
              },
              ...hn,
            ],
            ...Ve,
          };
        case "cannot-uninstall":
          return {
            title: "This plugin can't be uninstalled here.",
            message:
              be.scope === "managed"
                ? "Your organization manages it. Ask your admin to remove it."
                : be.projectPath !== void 0
                  ? "It's installed for another project. Open that project to uninstall it."
                  : "It's built in or loaded from a folder, so there is nothing to uninstall.",
            detail:
              be.projectPath !== void 0 && be.scope !== "managed"
                ? [$e, aLe(Lt(be.projectPath))]
                : $e,
            actions: [],
            closeLabel: "OK",
            ...Ve,
          };
        case "uninstall-failed":
          return {
            title: "This plugin wasn't uninstalled.",
            message: "Try again, or copy the error to see what happened.",
            detail: $e,
            actions: [
              {
                label: "Try again",
                primary: true,
                onClick: () => void yf("popup", be, le.scope, le.keepData),
              },
              {
                label: "Copy error",
                onClick: () => ym(be, { loadErrors: false }),
              },
            ],
            ...Ve,
          };
        case "still-on":
          return {
            title: "This plugin was uninstalled, but it's still on for you.",
            message:
              "Another installation or your team's settings turn it on, and turning it off just for you didn't work.",
            detail: $e,
            actions: [
              kn,
              {
                label: "Copy error",
                onClick: () => ym(be, { loadErrors: false }),
              },
            ],
            ...Ve,
          };
      }
    },
    xm = (le: string) => (
      // 加载失败横幅 + Try again
      <div className={Wt.errorState}>
        <div>{le}</div>
        <button
          className={`${Wt.actionButton} ${Wt.primary} ${Wt.loadErrorRetry}`}
          onClick={() => void Ce().then(Mt)}
        >
          Try again
        </button>
      </div>
    ),
    He = [...(S ? OOn(f, S) : f)].sort(
      (le, be) => (be.installCount ?? 0) - (le.installCount ?? 0),
    ),
    $t = () => {
      // Plugins tab 内容
      if (a)
        return <div className={Wt.loadingText}>{"Loading plugins\u2026"}</div>;
      if ($s)
        return (
          <PluginOptionsForm
            key={$s.pluginId}
            pluginName={$s.pluginName}
            title={`Configure ${$s.pluginName}`}
            keys={$s.keys}
            state={$s.state}
            onSave={(X: Record<string, string>) => yy($s.pluginId, X)}
            onCancel={wp}
          />
        );
      if (fi) {
        if (fi.needsMarketplaceConfirmation && !U)
          return (
            <div className={Wt.scopeSelector}>
              <div className={Wt.scopeWarning}>
                Installing plugin
                <br />
                <code>{NA(Lt(fi.pluginName))}</code>
                <br />
                requires adding a new marketplace source:
                <br />
                <code>{Lt(fi.marketplaceSource)}</code>
              </div>
              <button
                className={`${Wt.actionButton} ${Wt.primary}`}
                onClick={() => void Go()}
              >
                Add Marketplace &amp; Continue
              </button>
              <button className={Wt.cancelLink} onClick={() => bs(null)}>
                Cancel
              </button>
            </div>
          );
        let Xe = U ? "Adding marketplace\u2026" : "Loading available plugins\u2026";
        return <div className={Wt.loadingText}>{Xe}</div>;
      }
      if (q) return xm("Your plugins and marketplaces couldn't be loaded.");
      let le = y.length > 0,
        be = He.length > 0,
        Ve = new Map<string, number>();
      for (let $e of y) Ve.set($e.source, (Ve.get($e.source) ?? 0) + 1);
      if (!le && !be)
        return (
          <div className={Wt.emptyState}>
            No plugins available. Add a marketplace to discover plugins.
          </div>
        );
      return (
        <Fragment>
          {z && <div className={Wt.errorState}>{Lt(z)}</div>}
          {at && <div className={Wt.noticeLine}>{at}</div>}
          <div className={Wt.searchContainer}>
            <input
              type="text"
              className={Wt.searchInput}
              placeholder={"Search plugins\u2026"}
              value={S}
              onChange={(X) => E(X.target.value)}
            />
          </div>
          {le && (
            <Fragment>
              <div className={Wt.sectionHeader}>Installed</div>
              <ul className={Wt.pluginList}>
                {y.map((X, hn) => {
                  let kn = X.enabled !== false,
                    ai = X.errors ?? [],
                    Fo = (X.notes ?? []).map((Cp, xy) =>
                      KPt(Cp, X.noteDetails?.[xy]),
                    ),
                    Vr = ai.length > 0 ? "failed" : kn ? "enabled" : "disabled",
                    ka = {
                      failed: Wt.statusDotError,
                      enabled: Wt.statusDotEnabled,
                      disabled: Wt.statusDotDisabled,
                    }[Vr]!,
                    xf = {
                      failed: "Failed to load",
                      enabled: "Enabled",
                      disabled: "Disabled",
                    }[Vr]!,
                    Fd = X.mcpServers ? Object.keys(X.mcpServers) : [],
                    Ng = X.scope,
                    ok = tFt(X),
                    Mg = `${X.source}|${X.path}|${hn}`,
                    Pg = i9(X.manifest.name),
                    sC =
                      Ng !== void 0 && (Ve.get(X.source) ?? 0) > 1
                        ? `${Pg} (${Ng} scope)`
                        : Pg;
                  return (
                    <li
                      key={Mg}
                      className={`${Wt.pluginItem} ${we === X.source ? Wt.pluginItemHighlighted : ""}`}
                      data-installed-id={X.source}
                    >
                      <div className={Wt.pluginInfo}>
                        <div className={Wt.pluginName}>
                          <span className={ka} role="img" aria-label={xf} title={xf} />
                          {Pg}
                        </div>
                        {X.manifest.description && (
                          <div className={Wt.pluginDescription}>
                            {X.manifest.description}
                          </div>
                        )}
                        {Ng !== void 0 && (
                          <div className={Wt.pluginMeta}>{"Scope: "}{Ng}</div>
                        )}
                        {ai.length > 0 && (
                          <button
                            type="button"
                            className={Wt.pluginLoadErrors}
                            onClick={() => Ut({ kind: "load-failed", plugin: X })}
                            title="What you can do about this"
                          >
                            {ai.map((Cp, xy) => (
                              <span
                                key={`error-${xy}`}
                                className={Wt.pluginLoadError}
                              >
                                {mRe(Cp, X.errorDetails?.[xy])}
                              </span>
                            ))}
                          </button>
                        )}
                        {Fo.map((Cp, xy) => (
                          <div key={`note-${xy}`} className={Wt.pluginLoadNote}>
                            {Cp}
                          </div>
                        ))}
                        {Fd.length > 0 && (
                          <div className={Wt.mcpServerList}>
                            {Fd.map((Cp) => {
                              let Dle = `plugin:${X.manifest.name.split("@")[0]}:${Cp}`,
                                aC = Ot.find(
                                  (Nt) => Nt.name === Cp || Nt.name === Dle,
                                ),
                                VA = aC
                                  ? (Wt as Record<string, string | undefined>)[
                                      `mcpStatus_${aC.status}`
                                    ]
                                  : Wt.mcpStatus_unknown,
                                ue = Lt(Cp);
                              return (
                                <span
                                  key={Cp}
                                  className={Wt.mcpServerItem}
                                  title={
                                    aC
                                      ? `${ue}: ${aC.status}${aC.error ? ` - ${Lt(aC.error)}` : ""}`
                                      : `${ue}: not loaded`
                                  }
                                >
                                  <span className={VA} />
                                  {ue}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <div className={Wt.pluginActions}>
                        <PluginToggleSwitch
                          pluginName={Pg}
                          isEnabled={kn}
                          held={De !== null || Yn}
                          onToggle={(Cp) => d0(X.source, Cp)}
                        />
                        {X.hasUserConfig === true && (
                          <IconButton
                            onClick={() => void xp(X.source, FA(X), "all")}
                            ariaLabel={`Configure options for ${Pg}`}
                            title="Configure options"
                            iconSize={16}
                            disabled={Ur !== null || De !== null || Yn}
                          >
                            <OptionsIcon />
                          </IconButton>
                        )}
                        {Ng !== void 0 && (
                          <IconButton
                            onClick={() => void _m(X, Ng)}
                            ariaLabel={
                              De === FRe(X) ? `Updating ${sC}` : `Update ${sC}`
                            }
                            title={
                              De === FRe(X)
                                ? "Updating\u2026"
                                : "Update plugin to the latest version"
                            }
                            iconSize={16}
                            disabled={De !== null || Yn}
                          >
                            <RefreshIcon />
                          </IconButton>
                        )}
                        {ok !== void 0 ? (
                          <IconButton
                            onClick={() => void Vu(X, ok, "row")}
                            ariaLabel={`Uninstall ${sC}`}
                            title="Uninstall and remove plugin"
                            iconSize={16}
                            disabled={De !== null || Yn}
                          >
                            <TrashIcon />
                          </IconButton>
                        ) : (
                          <span className={Wt.actionUnavailable}>
                            <IconButton
                              onClick={() =>
                                Ut({ kind: "cannot-uninstall", plugin: X })
                              }
                              ariaLabel={`Why ${sC} can't be uninstalled here`}
                              title="Can't be uninstalled here"
                              iconSize={16}
                            >
                              <TrashIcon />
                            </IconButton>
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Fragment>
          )}
          {be && (
            <Fragment>
              <div className={Wt.sectionHeader}>Available</div>
              <ul className={Wt.pluginList}>
                {He.map((X) => {
                  let hn = Q?.pluginId === X.pluginId,
                    kn = te.find((Vr) => Vr.name === X.marketplaceName),
                    ai = i9(X.entry.name),
                    Fo = Lt(kn ? MOn(kn.config.source, X.source) : null);
                  return (
                    <li
                      key={X.pluginId}
                      className={Wt.pluginItem}
                      data-available-id={X.pluginId}
                    >
                      <div className={Wt.pluginInfo}>
                        <div className={Wt.pluginHeader}>
                          <div className={Wt.pluginName}>{ai}</div>
                          {X.installCount !== void 0 && X.installCount > 0 && (
                            <span className={Wt.installCount}>
                              {POn(X.installCount)}
                              {" installs"}
                            </span>
                          )}
                        </div>
                        {X.entry.description && (
                          <div className={Wt.pluginDescription}>
                            {X.entry.description}
                          </div>
                        )}
                        <div className={Wt.pluginMeta}>
                          {"from "}
                          {Lt(X.marketplaceName)}
                          {kn && QOt(kn.config.source) && (
                            <span
                              className={Wt.officialBadge}
                              title="Official Claude Code marketplace"
                            >
                              <OfficialBadge width={14} height={11} />
                            </span>
                          )}
                        </div>
                        {Fo && (
                          <div className={Wt.pluginMeta}>
                            {"Source:"}{" "}
                            <a href={Fo} target="_blank" rel="noopener noreferrer">
                              {Fo}
                            </a>
                          </div>
                        )}
                        {hn && (
                          <div className={Wt.scopeSelector}>
                            <div className={Wt.scopeWarning}>
                              Make sure you trust a plugin before installing,
                              updating, or using it. Anthropic does not control
                              what MCP servers, files, or other software are
                              included in plugins and cannot verify that they
                              will work as intended or that they won't change.
                            </div>
                            <button
                              className={Wt.scopeOption}
                              onClick={() => yp(X, "user")}
                            >
                              <div className={Wt.scopeOptionText}>
                                <span className={Wt.scopeOptionLabel}>
                                  Install for you
                                </span>
                                <span className={Wt.scopeOptionDescription}>
                                  Available in all your projects
                                </span>
                              </div>
                            </button>
                            <button
                              className={Wt.scopeOption}
                              onClick={() => yp(X, "project")}
                            >
                              <div className={Wt.scopeOptionText}>
                                <span className={Wt.scopeOptionLabel}>
                                  Install for this project
                                </span>
                                <span className={Wt.scopeOptionDescription}>
                                  Shared with all collaborators
                                </span>
                              </div>
                            </button>
                            <button
                              className={Wt.scopeOption}
                              onClick={() => yp(X, "local")}
                            >
                              <div className={Wt.scopeOptionText}>
                                <span className={Wt.scopeOptionLabel}>
                                  Install locally
                                </span>
                                <span className={Wt.scopeOptionDescription}>
                                  Only for you, only in this repo
                                </span>
                              </div>
                            </button>
                            <button
                              className={Wt.cancelLink}
                              onClick={() => de(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                      {!hn && (
                        <div className={Wt.pluginActions}>
                          <button
                            className={`${Wt.actionButton} ${Wt.primary}`}
                            onClick={() => de(X)}
                            aria-label={`Install ${ai} from ${Lt(X.marketplaceName)}`}
                          >
                            Install
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Fragment>
          )}
        </Fragment>
      );
    },
    ie = async () => {
      // 添加市场提交
      if (!X.trim() || U) return;
      We(true);
      try {
        await lu({ kind: "add-marketplace", source: X.trim() });
      } finally {
        We(false);
      }
    },
    Ne = (le: string) => {
      lu({ kind: "refresh-marketplace", name: le });
    },
    ft = () => {
      // Marketplaces tab 内容
      if (a)
        return <div className={Wt.loadingText}>{"Loading marketplaces\u2026"}</div>;
      if (q) return xm("Your plugins and marketplaces couldn't be loaded.");
      return (
        <Fragment>
          {z && <div className={Wt.errorState}>{Lt(z)}</div>}
          <div className={Wt.addMarketplaceForm}>
            <input
              ref={u}
              type="text"
              className={Wt.searchInput}
              placeholder={"GitHub repo, URL, or path\u2026"}
              value={X}
              onChange={(le) => O(le.target.value)}
              onKeyDown={(le) => {
                if (le.key === "Enter") ie();
              }}
            />
            <button
              className={`${Wt.actionButton} ${Wt.primary}`}
              onClick={() => void ie()}
              disabled={!X.trim() || U}
            >
              {U ? "Adding\u2026" : "Add"}
            </button>
          </div>
          {te.length === 0 ? (
            <div className={Wt.emptyState}>
              No marketplaces configured. Add one above to discover plugins.
            </div>
          ) : (
            <ul className={Wt.pluginList}>
              {te.map((le) => {
                let be = Lt(iFt(le.config.source)),
                  Ve = NOn(le.config.source),
                  $e = Lt(le.name);
                return (
                  <li key={le.name} className={Wt.pluginItem}>
                    <div className={Wt.pluginInfo}>
                      <div className={Wt.pluginName}>
                        {$e}
                        {QOt(le.config.source) && (
                          <span
                            className={Wt.officialBadge}
                            title="Official Claude Code marketplace"
                          >
                            <OfficialBadge width={14} height={11} />
                          </span>
                        )}
                      </div>
                      <div className={Wt.pluginDescription}>
                        {be ? (
                          <a
                            href={be}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {Lt(Ve)}
                          </a>
                        ) : (
                          Lt(Ve)
                        )}
                      </div>
                    </div>
                    <div className={Wt.pluginActions}>
                      <IconButton
                        onClick={() => void Ne(le.name)}
                        ariaLabel={`Refresh marketplace ${$e}`}
                        title="Refresh marketplace"
                        iconSize={16}
                      >
                        <RefreshIcon />
                      </IconButton>
                      <IconButton
                        onClick={() => vm(le.name)}
                        ariaLabel={
                          Ue === le.name
                            ? `Removing marketplace ${$e}`
                            : `Remove marketplace ${$e}`
                        }
                        title={Ue === le.name ? "Removing\u2026" : "Remove marketplace"}
                        iconSize={16}
                        disabled={Ue !== null}
                      >
                        <TrashIcon />
                      </IconButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Fragment>
      );
    },
    vt = () => {
      // tab 分发
      switch (r) {
        case "plugins":
          return $t();
        case "marketplaces":
          return ft();
      }
    };
  return (
    // overlay：点击遮罩关闭（保存选项时 rd 内部拦截）
    <div className={Wt.overlay} onClick={rd}>
      <div
        className={Wt.dialog}
        onClick={(le) => {
          if ((le.target as HTMLElement).closest("a")) return;
          le.stopPropagation();
        }}
        ref={xe}
        onKeyDown={qs}
        role="dialog"
        aria-modal="true"
        aria-labelledby={Je}
        tabIndex={-1}
      >
        <div className={Wt.header}>
          <h3 id={Je} className={Wt.title}>
            Manage Plugins
          </h3>
          <button
            className={Wt.closeButton}
            onClick={rd}
            aria-label="Close dialog"
            disabled={Gn}
          >
            <CloseIcon />
          </button>
        </div>
        {R && (
          <div className={Wt.restartNotice}>
            <span>Restart Claude to apply plugin changes</span>
            <button
              className={`${Wt.actionButton} ${Wt.primary}`}
              onClick={$u}
              disabled={Gn}
            >
              Restart
            </button>
          </div>
        )}
        <div className={Wt.tabBar}>
          <button
            className={`${Wt.tab} ${r === "plugins" ? Wt.active : ""}`}
            onClick={() => s("plugins")}
            disabled={Gn || $s !== null}
          >
            Plugins
            {y.length > 0 && <span className={Wt.tabBadge}>{y.length}</span>}
          </button>
          <button
            className={`${Wt.tab} ${r === "marketplaces" ? Wt.active : ""}`}
            onClick={() => s("marketplaces")}
            disabled={Gn || $s !== null}
          >
            Marketplaces
            {te.length > 0 && <span className={Wt.tabBadge}>{te.length}</span>}
          </button>
        </div>
        <div className={Wt.content}>{vt()}</div>
        {si && !Pn && <ConfirmDialog {...ik(si)} />}
        {Pn && (
          <ConfirmDialog
            key={Ei(Pn.spec)}
            title={Pn.spec.title}
            message={Pn.spec.message}
            detail={Pn.spec.detail}
            actions={Pn.spec.buttons.map((le) => ({
              label: le.label,
              primary: le.primary,
              onClick: () => _p(le.step),
            }))}
            closeLabel={Pn.spec.closeLabel}
            busy={Pn.busy}
            error={Pn.error && Lt(Pn.error)}
            returnFocusTo={xe.current}
            onClose={() => yt(null)}
          />
        )}
        {_r && !Pn && <ConfirmDialog {...c0(_r)} returnFocusTo={xe.current} />}
        {mt && !Pn && <ConfirmDialog {...Dg(mt)} returnFocusTo={xe.current} />}
        {D &&
          !Pn && (
            <ConfirmDialog
              title="Reload plugins"
              message="This session couldn't reload its plugins."
              actions={[
                {
                  label: "Try again",
                  onClick: () => {
                    V(false);
                    Ks();
                  },
                },
                { label: "Restart", onClick: $u },
              ]}
              returnFocusTo={xe.current}
              onClose={() => V(false)}
            />
          )}
      </div>
    </div>
  );
}

/* Dt = useSignals（signals 订阅；文件底部 declare，与 PermissionCard 同款） */
declare function useSignals(): void;
