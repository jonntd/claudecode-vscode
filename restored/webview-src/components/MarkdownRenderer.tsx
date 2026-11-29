/**
 * MarkdownRenderer —— Ic markdown 渲染器（原版 webview 逆向还原）。
 *
 * 原始符号（index.pretty.js 行号）：
 *   Ic   @266353  markdown 渲染器本体（本文件导出 MarkdownIc）
 *   hEt  @266030  块解析器：markdown → 块字符串数组（逐辅助 1:1，见【1】）
 *   PEe  @266040  settledBlocks：截掉最后一个未定块（最后一个空行起）
 *   dEt  @266055  主分块循环（fence/html/math 三种跨越状态）
 *   r7n  @266159  $$ 数学块闭合行探测
 *   MEe  @266166  不确定时把余量并成一块返回
 *   s7n  @266173  列表项标记列解析（HR）
 *   lse  @266186  制表符感知缩进宽度
 *   _re  @264676  数学内容探测 {display, inline}
 *   x7n  @266418  memo 化单块渲染器（components 映射 + DH）
 *   DH   @261514  原版 react-markdown（unified/remark/micromark 全家桶在 bundle 内）：
 *                  本文件以等价实现替换（见【11】），parse→remark 插件→rehype→
 *                  urlTransform→components 管线结构 1:1；marked 不再使用。
 *   O5   @266191  CopyButton（copyButton_CEmTFw 模块）
 *   pEt  @266215  monaco 着色 code（lEt @265866 引擎内部 → 保留骨架 + 注明）
 *   gEt  @266250  链接右键菜单（Copy Link）
 *   h7n/p7n/f7n @266298-266310 链接/数学/着色配置
 *   b7n  @266328  h1-h6 aria-level 覆盖
 *   v7n  @266336  links="text" 时的纯文本链接
 *   k7n  @266503  codeBlockWrapper + 复制按钮
 *   Q8t/q6n @265695/265684 math-formula span（data-redrawn）
 *   G8t  @265622  数学插件装配（预算 + katex 动态加载）
 *   k7t/ty @265005/265280 视口邻近门控 + 滚动锚定
 *   _7n/y7n @266404 onScrollCapture（katex-display 滚动归零）
 *   AEt  @266672  纯文本 span（dir=auto）+ F7n @mention 芯片化
 *   S7n/C7n/vEt @266473-266502 文件链接点击/中键处理
 *   HH/R8e/A8e/D8e @265347-265396 文件链接解析（行号/标题/Windows 盘符）
 *   I6t/L6t/akn/lkn/ckn @264062-264128 Windows 反斜杠路径 remark 插件
 *   w7n/hre @266469/261593 urlTransform
 *   图标 g5=Axn(@254747 check) rH=zxn(@254853 clipboard)
 *
 * CSS 模块：ay = -a7MRw（@266282，源对象 14 键全量）、cse = CEmTFw（@266190）、
 *           OEe = TeD6xA（@266249）、Nw.mentionChip = uq5aLg（与 ContentBlock 同源）。
 *
 * hooks 语义：G=useRef B=useState Z=useEffect ut=useCallback At=useMemo
 *           ni=useLayoutEffect ju=React.memo m/k=jsx/jsxs(createElement 等价，
 *           第三参为 key——本文件统一改写为 props.key) me/na=Fragment
 *           Dt=useSignals Le=signal 构造器（底部 declare）
 */

import {
  Fragment,
  createElement,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react";
import type { HostContext } from "./MessageRow";

/* hooks 别名（与原符号一一对应） */
const G = useRef;
const B = useState;
const Z = useEffect;
const ut = useCallback;
const At = useMemo;
const ni = useLayoutEffect;
const ju = memo;
const m = createElement;
const k = createElement;
const me = Fragment;
const na = Fragment;
const lk = useReducer; // lk @265913 —— useReducer((w)=>w+1,0) 强制重渲染

/* ------------------------------------------------------------------ */
/* 占位工厂（与 MessageRow/ContentBlock 同一约定）                      */
/* ------------------------------------------------------------------ */

/** 非组件辅助占位：调用形态 1:1，实现待还原 */
function hp<T>(symbol: string, _line: number): T {
  const noop = (..._args: unknown[]) => undefined;
  return noop as unknown as T;
}

/** 子组件占位：JSX 调用形态 1:1，实现待还原 */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}

/** EBt isValidElement 等价（@232 绑定表；保守判定） */
function Ple(x: unknown): boolean {
  return x != null && (typeof x === "object" || typeof x === "function");
}

/** _0 @7534 —— React 批调度（unstable_batchedUpdates）；单调用等价 */
const _0 = (fn: () => void) => fn();

/** KV @180365 —— 字符串规整（遥测名直通；bundle 内恒等） */
function KV(e: string): string {
  return e;
}
/** $r @180371 —— KV 别名（g8e 遥测 reason 规整用） */
function $r(e: string): string {
  return KV(e);
}

/** @266058 附近 —— Array.prototype.findLastIndex（ES2023；lib ES2022 → 本地等价） */
function findLastIdx<T>(arr: T[], pred: (x: T) => boolean): number {
  for (let i = arr.length - 1; i >= 0; i--) if (pred(arr[i])) return i;
  return -1;
}

/* ------------------------------------------------------------------ */
/* CSS 模块                                                            */
/* ------------------------------------------------------------------ */

/** ay @266282 —— markdown 模块（-a7MRw，源对象 14 键全量） */
const ay: Record<string, string> = {
  root: "root_-a7MRw",
  katex: "katex_-a7MRw",
  "katex-mathml": "katex-mathml_-a7MRw",
  "katex-display": "katex-display_-a7MRw",
  base: "base_-a7MRw",
  tag: "tag_-a7MRw",
  "vscode-high-contrast": "vscode-high-contrast_-a7MRw",
  colorbox: "colorbox_-a7MRw",
  codeBlockWrapper: "codeBlockWrapper_-a7MRw",
  copyButton: "copyButton_-a7MRw",
  insightHeader: "insightHeader_-a7MRw",
  insightFooter: "insightFooter_-a7MRw",
  textLink: "textLink_-a7MRw",
  textLinkHref: "textLinkHref_-a7MRw",
};

/** cse @266190 —— CopyButton 模块（CEmTFw） */
const cse = { copyButton: "copyButton_CEmTFw", copyIcon: "copyIcon_CEmTFw" };

/** OEe @266249 —— 链接右键菜单模块（TeD6xA） */
const OEe = { contextMenu: "contextMenu_TeD6xA", menuItem: "menuItem_TeD6xA" };

/** Nw.mentionChip —— 与 ContentBlock.tsx 的 Nw（uq5aLg）同源；F7n 用 */
const Nw = { mentionChip: "mentionChip_uq5aLg" } as const;

/* ================================================================== */
/* 【1】hEt 块解析器（@266025-266188 + @264283-264318，逐辅助 1:1）      */
/* ================================================================== */

/** @266025 */
var t7n = /^ {0,3}<(?<tag>!--|pre\b|script\b|style\b|textarea\b)/i,
  /** @266026 */
  n7n = /<\/(?:pre|script|style|textarea)>/i,
  /** @266027 */
  i7n = /^(?:[ \t]|(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)|\d{1,9}$)/,
  /** @266028 */
  uEt = /\r(?!$)/,
  /** @266029 */
  o7n = /^ {0,3}\[[^\]]+\]:/;

/** @266030 —— 分派：undefined→整段；settledBlocks→PEe 截尾再分块；allText→全量分块 */
function hEt(e: string, t: StreamingMode, n: boolean): string[] {
  switch (t) {
    case void 0:
      return [e];
    case "settledBlocks":
      return dEt(PEe(e), n);
    case "allText":
      return dEt(e, n);
  }
}

/** @266040 —— 截掉最后一个未定块（最后一个空行起，含连续空行） */
function PEe(e: string): string {
  let t = e.lastIndexOf(`\n\n`);
  if (t === -1) return e;
  let n = t;
  while (n > 0 && e[n - 1] === `\n`) n--;
  return e.slice(0, n);
}

/** 跨越状态（精确联合）：fence / html / math @266127-266147 */
type dEtState =
  | { kind: "fence"; char: string; length: number; itemColumn: number; isItemSettled: boolean }
  | { kind: "html"; terminator: RegExp }
  | { kind: "math"; closer: number };

/** @266055 —— 主分块循环：按空行切块，fence/html/math 跨块不切 */
function dEt(e: string, t: boolean): string[] {
  let n = e.split(`\n`),
    i = t && e.includes("\r") ? findLastIdx(n, (d) => uEt.test(d)) : -1,
    o: string[] = [],
    r = 0,
    s = -1,
    a = 1 / 0,
    l = 1 / 0,
    c: dEtState | undefined;
  for (let d = 0; d < n.length; d++) {
    let u = n[d].replace(/\r$/, "").split("\r");
    for (let [h, p] of u.entries()) {
      if (c?.kind === "fence" && lse(p) < c.itemColumn && !Z1.test(p)) {
        if (!c.isItemSettled) return MEe(o, n, r);
        c = void 0;
      }
      if (c) {
        if (c.kind !== "fence") l = 1 / 0;
        let C: boolean;
        switch (c.kind) {
          case "fence": {
            let S = MH.exec(p),
              E =
                S !== null &&
                S[2][0] === c.char &&
                S[2].length >= c.length &&
                Z1.test(S[3]);
            if (
              ((C = E && lse(p) <= (c.isItemSettled ? c.itemColumn : 0) + 3),
              E && !C && !c.isItemSettled)
            )
              return MEe(o, n, r);
            break;
          }
          case "html":
            C = c.terminator.test(p);
            break;
          case "math":
            C = d === c.closer;
            break;
        }
        if (C) c = void 0;
        s = d;
        continue;
      }
      if (Z1.test(p)) continue;
      if (o7n.test(p)) return [e];
      if (h === 0 && s !== -1 && d > s + 1 && !i7n.test(p))
        (o.push(
          n.slice(r, s + 1).join(`\n`),
        ),
          (r = d),
          (a = 1 / 0),
          (l = 1 / 0));
      let f = n[s] ?? "",
        g = h > 0 || (d > 0 && s === d - 1);
      s = d;
      let y = lse(p),
        b = s7n(p),
        _ = L5(b ? b.text : p),
        x =
          b !== void 0 &&
          b.text !== "" &&
          (!b.isLaterNumber || (y < l && l !== 1 / 0) || (!g && lse(f) < 4));
      if (b) {
        if (!x && _ !== null) return MEe(o, n, r);
        a = Math.min(a, b.column);
      }
      if (y < l) l = b && x ? b.column : 1 / 0;
      if (_ !== null && (b || y <= 3)) {
        c = {
          kind: "fence",
          char: _[2][0],
          length: _[2].length,
          itemColumn: b?.column ?? (y < a ? 0 : y),
          isItemSettled: b !== void 0 || y < a,
        };
        continue;
      }
      if (t && u8e.test(p)) {
        let C = r7n(n, d, i);
        if (C === void 0) return [e];
        if (C !== -1) {
          c = { kind: "math", closer: C };
          continue;
        }
      }
      let w = t7n.exec(p);
      if (w) {
        let C = w.groups?.tag === "!--" ? /-->/ : n7n;
        if (!C.test(p)) c = { kind: "html", terminator: C };
      }
    }
  }
  return (
    o.push(
      n.slice(r).join(`\n`),
    ),
    o
  );
}

/** @266159 —— $$ 数学块闭合行探测（返回闭合行号/-1/void 0=不确定） */
function r7n(e: string[], t: number, n: number): number | undefined {
  let i = e[t].search(/[^ ]/),
    o = PH(e, t, "");
  for (let s = 2; s <= i; s++) if (PH(e, t, " ".repeat(s)) !== o) return;
  if (o === -1) return n >= t ? void 0 : -1;
  return e.slice(t, o + 1).some((s) => uEt.test(s)) ? void 0 : o;
}

/** @266166 —— 余量并成一块（不确定流式块） */
function MEe(e: string[], t: string[], n: number): string[] {
  return [
    ...e,
    t.slice(n).join(`\n`),
  ];
}

/** @266173 —— 列表项标记解析（列宽/余文/isLaterNumber） */
function s7n(e: string): { column: number; text: string; isLaterNumber: boolean } | undefined {
  let t = HR.exec(e);
  if (t === null || T5(e)) return;
  let n = yg(t[1], 0);
  if (n > 3) return;
  let i = n + t[2].length,
    o = yg(t[4], i),
    r = e.slice(t[0].length),
    s = t[3] !== void 0 && t[3] !== "1";
  return r === "" || o > i + 4
    ? { column: i + 1, text: "", isLaterNumber: s }
    : { column: o, text: r, isLaterNumber: s };
}

/** @266186 —— 制表符感知缩进宽度 */
function lse(e: string): number {
  return yg(/^[ \t]*/.exec(e)![0], 0);
}

/* --- 共享行级正则/辅助（@264283-264318） --- */

/** @264283 —— fence 开/闭行（缩进一致） */
var MH = /^([ \t]*)(?=(`{3,}|~{3,}))\2([^\r\n]*)$/;
/** @264284 —— fence 行匹配；反引号 fence 的 info 含反引号 → null */
function L5(e: string): RegExpExecArray | null {
  let t = MH.exec(e);
  return t !== null && t[2].startsWith("`") && t[3].includes("`") ? null : t;
}
/** @264288 */
var Z1 = /^[ \t]*$/,
  HR = /^([ \t]*)([-+*]|(\d{1,9})[.)])([ \t]+|$)/,
  Ekn = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
/** @264291 —— thematic break */
function T5(e: string): boolean {
  return !/[^-*_ \t]/.test(e) && Ekn.test(e);
}
/** @264294 —— 制表符感知列宽 */
function yg(e: string, t: number): number {
  let n = t;
  for (let i of e) n = i === "\t" ? n + 4 - (n % 4) : n + 1;
  return n;
}
/** @264299 */
var u8e = /^ {0,3}(\$\$+)[ \t]*\r?$/,
  Ikn = /[ \t\r]+$/,
  Lkn = /^[ \t\r]*$/;
/** @264302 —— 以 prefix 为基线找 $$ 闭合行（-1=不存在，r=闭合行号） */
function PH(e: string[], t: number, n: string): number {
  let i = n.replace(Ikn, ""),
    o = 0;
  for (let r = t; r < e.length; r++) {
    let s = e[r],
      a = s.startsWith(n);
    if (!a && !(s.startsWith(i) && Lkn.test(s.slice(i.length)))) return -1;
    let l = (a ? s.slice(n.length) : "").replace(/\r$/, ""),
      c = u8e.exec(l);
    if (r === t) {
      if (c === null) return -1;
      o = c[1].length;
    } else if (c !== null && c[1].length >= o) return r;
    else if (L5(l) !== null || (r === t + 1 && Z1.test(l))) return -1;
  }
  return -1;
}

/* ================================================================== */
/* 【2】CopyButton + 图标                                              */
/* ================================================================== */

/** g5 = Axn @254747 —— heroicons 20 solid Check（复制成功态） */
function Axn({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
        clipRule="evenodd"
      />
    </svg>
  );
}
/** @254746 */
var g5 = Axn;

/** rH = zxn @254853 —— heroicons 20 solid（剪贴板两叠方块） */
function zxn({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M15.988 3.012A2.25 2.25 0 0 1 18 5.25v6.5A2.25 2.25 0 0 1 15.75 14H13.5v-3.379a3 3 0 0 0-.879-2.121l-3.12-3.121a3 3 0 0 0-1.402-.791 2.252 2.252 0 0 1 1.913-1.576A2.25 2.25 0 0 1 12.25 1h1.5a2.25 2.25 0 0 1 2.238 2.012ZM11.5 3.25a.75.75 0 0 1 .75-.75h1.5a.75.75 0 0 1 .75.75v.25h-3v-.25Z"
        clipRule="evenodd"
      />
      <path d="M3.5 6A1.5 1.5 0 0 0 2 7.5v9A1.5 1.5 0 0 0 3.5 18h7a1.5 1.5 0 0 0 1.5-1.5v-5.879a1.5 1.5 0 0 0-.44-1.06L8.44 6.439A1.5 1.5 0 0 0 7.378 6H3.5Z" />
    </svg>
  );
}
/** @254853 */
var rH = zxn;

/** O5 @266191 —— CopyButton：getText→clipboard，成功态 2s */
function O5({ getText: e, className: t, label: n = "Copy code", onCopied: i }: {
  getText: () => string;
  className?: string;
  label?: string;
  onCopied?: (ok: boolean) => void;
}) {
  let [o, r] = B(!1);
  function s() {
    let a = e();
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(a))
      .then(
        () => {
          (r(!0), setTimeout(() => r(!1), 2000), i?.(!0));
        },
        () => i?.(!1),
      );
  }
  return m("button", {
    className: `${cse.copyButton} ${t ?? ""}`,
    onClick: s,
    title: n,
    "aria-label": `${n} to clipboard`,
    children: o
      ? m(g5, { className: cse.copyIcon })
      : m(rH, { className: cse.copyIcon }),
  });
}

/* ================================================================== */
/* 【3】monaco 代码着色（pEt 消费；lEt 引擎内部保留骨架 + 注明）         */
/* ================================================================== */

/** @265843 —— monaco colorizer 句柄（由 cEt 外部接线，未接线时 aEt()=false） */
var sse: { monaco: MonacoLike; languageNames: Map<string, string> } | undefined;
/** @265718 —— 着色支持语言集合（nEt/oEt 用） */
var K6n = new Set([
    "c",
    "cpp",
    "csharp",
    "css",
    "dart",
    "dockerfile",
    "go",
    "java",
    "javascript",
    "kotlin",
    "lua",
    "python",
    "r",
    "ruby",
    "rust",
    "scss",
    "shell",
    "sql",
    "swift",
    "typescript",
    "xml",
    "yaml",
  ]),
  G6n = new Map([
    ["bash", "shell"],
    ["zsh", "shell"],
    ["shellscript", "shell"],
    ["jsx", "javascript"],
    ["mjs", "javascript"],
    ["cjs", "javascript"],
    ["tsx", "typescript"],
    ["rs", "rust"],
    ["golang", "go"],
    ["kt", "kotlin"],
    ["cs", "csharp"],
    ["h", "c"],
    ["cc", "cpp"],
    ["hpp", "cpp"],
    ["docker", "dockerfile"],
  ]);

/** @265863 —— 着色可用 = monaco 已接线 */
function aEt(): boolean {
  return sse !== void 0;
}

/** @265698 —— body class → monaco 主题 */
function TEe(e: DOMTokenList): string {
  if (e.contains("vscode-high-contrast-light")) return "hc-light";
  if (e.contains("vscode-high-contrast")) return "hc-black";
  if (e.contains("vscode-light")) return "vs";
  return "vs-dark";
}

/** @265759 —— 源码长度/行数限制（lEt 前置检查） */
function nEt(e: string): boolean {
  if (e.length > 15000) return !1;
  let t = e.replace(/(\r\n|\r|\n)$/, "").split(/\r\n|\r|\n/);
  return t.length <= 1000 && t.every((n) => n.length <= 500);
}

/** eA @265704 —— body class 变化监听 → 回调主题 */
function eA(e: (theme: string) => void): void {
  Z(() => {
    function t() {
      e(TEe(document.body.classList));
    }
    t();
    let n = new MutationObserver(t);
    return (
      n.observe(document.body, { attributes: !0, attributeFilter: ["class"] }),
      () => n.disconnect()
    );
  }, [e]);
}

/** @265718 补充 —— monaco 句柄形状（cEt 接线用） */
interface MonacoLanguageEntry { id: string; aliases?: string[] }
interface MonacoLike {
  /** monaco.languages —— {id, aliases} 注册表 */
  languages: MonacoLanguageEntry[];
  setTheme(theme: string): void;
  colorize(source: string, languageId: string): Promise<string>;
}

/** iEt @265759 —— monaco 语言注册表 → {别名→规范 id} 映射。
 *  仅收录 K6n 白名单语言；键为 id 与 aliases 的小写形态。 */
function iEt(e: MonacoLanguageEntry[]): Map<string, string> {
  let t = new Map<string, string>();
  for (let { id: n, aliases: i } of e) {
    if (!K6n.has(n)) continue;
    for (let o of [n, ...(i ?? [])]) t.set(o.toLowerCase(), n);
  }
  return t;
}

/** cEt @265996 —— monaco 接线（原体：languageNames = iEt(e.languages)） */
function cEt(e: MonacoLike | undefined): void {
  sse = e === void 0 ? void 0 : { monaco: e, languageNames: iEt(e.languages) };
}

/** wireCodeColorizer —— boot 接线入口（原 cBn @310526 首语句簇：
 *  `cEt({ colorize: (D,V) => Zc.colorize(D,V,{tabSize:tEt=1}), setTheme: Zc.setTheme,
 *   languages: wSe.getLanguages() })`。main.tsx 在 CLAUDE_PANEL_STARTED 后调用。 */
export function wireCodeColorizer(): void {
  const editor = (globalThis as { gh?: { editor?: MonacoLike & { colorize?: (t: string, l: string, o?: object) => Promise<string> } } }).gh?.editor;
  const languages = (globalThis as { gh?: { languages?: { getLanguages?: () => MonacoLanguageEntry[] } } }).gh?.languages;
  if (!editor || !languages) return;
  cEt({
    colorize: (D, V) => editor.colorize!(D, V, { tabSize: 1 }),
    setTheme: (w) => editor.setTheme(w),
    languages: languages.getLanguages!(),
  });
}

/** lEt @265866-265995 —— monaco 增量着色 hook（引擎内部，保留骨架 + 注明）。
 *
 *  原体完整逻辑（sse 未接线时 aEt()=false，pEt 走不到这里；接线后行为如下）：
 *  1. 主题状态：`let [n,i] = B(() => TEe(document.body.classList))`，
 *     `o = ut(w => { if (DEe !== w) { DEe = w; ose++ } sse?.monaco.setTheme(w); i(w) }, [])`
 *     —— eA(o) 订阅 body class 变化；主题切换递增 ose 使在途 Promise 失效。
 *  2. 语言解析：`s = r !== undefined && n !== "hc-light" && nEt(e) ? oEt(t, r.languageNames) : undefined`
 *     —— body class 上 language-<x>（G6n 别名归一）查 iEt 表。
 *  3. LRU 缓存：键 `XH = theme + "\n" + languageId + "\n" + source`；Map Nb 容量
 *     Y6n=1e6 字符（rse 累计）；命中则 delete+set 触底刷新，a.current 兜底同键缓存。
 *  4. 增量复用：取同主题/语言且 `source.startsWith(首行 tokens 文本)` 的缓存行，
 *     逐行拼接前缀（lineBreak 处断行），得到 {lines: 前缀行, uncolored: 余文} 提前返回。
 *  5. 着色调度：NEe 串行队列（sEt 消费、ase 标志、queueMicrotask 启动），
 *     `r.monaco.colorize(e, s)` → rEt(e, html) 解析为 {tokens, lineBreak}[]，
 *     失败吞掉；完成后写 Nb（超容逐条驱逐）、回写 a/l、`lk((w)=>w+1, 0)` 触发重渲染；
 *     卸载（u.current=false）后丢弃，重试节流 setTimeout(max(e7n=50, len*9*75/50000))。
 *  6. 返回值：s===undefined → undefined；有缓存 → {lines, uncolored:""}；
 *     否则增量前缀 {lines, uncolored} 或 undefined。
 *
 *  原体局部量：tEt=1、ose(Nb 版本)、Nb(LRU)、rse(Nb 字符数)、Y6n/X6n/Q6n/J6n/e7n
 *  常量、NEe 队列、ase 运行标志、DEe 上次主题、sEt 队列泵、XH 缓存键、
 *  rEt(html→tokens)（REe/AEe/J8t/eEt/Z6n 正则与转义表）、oEt(class→languageId)。 */
/* ── rEt @265795 —— colorize HTML → {tokens,lineBreak}[] 解析(原 265795-265842 逐字)── */
var REe = /<span(?: dir="ltr")?>/y,
  J8t = "<span><span></span></span><br/>",
  eEt = "</span><br/>",
  AEe = /<span (?:style="unicode-bidi:isolate" )?class="(mtk\d+(?: mtk[ibus])*)">([^<]*)<\/span>/y,
  Z6n = new Map<string, string>([
    ["\t", "\u00a0"], // monaco colorize 把空白输出为 NBSP,解析端同构转义
    [" ", "\u00a0"],
    ["<", "&lt;"],
    [">", "&gt;"],
    ["&", "&amp;"],
    ["\x00", "&#00;"],
    ["\uFEFF", "\uFFFD"],
    ["\u2028", "\uFFFD"],
    ["\u2029", "\uFFFD"],
    ["\u0085", "\uFFFD"],
  ]);
function rEt(e: string, t: string): ColorizeLine[] | void {
  let n: ColorizeLine[] = [],
    i = 0,
    o = /\r\n|\r|\n/g,
    r = 0;
  for (;;) {
    let s = o.exec(e),
      a = s?.index ?? e.length,
      l = e.slice(r, a),
      c: ColorizeToken[] = [];
    if (l === "") {
      if (!t.startsWith(J8t, i)) return;
      i += J8t.length;
    } else {
      REe.lastIndex = i;
      if (REe.exec(t) === null) return;
      i = REe.lastIndex;
      let d = 0;
      while (!t.startsWith(eEt, i)) {
        AEe.lastIndex = i;
        let u = AEe.exec(t);
        if (u === null) return;
        i = AEe.lastIndex;
        let h = u[2],
          p = "",
          f = d;
        while (p.length < h.length && f < l.length) {
          let b = l[f];
          p += Z6n.get(b) ?? b;
          f++;
        }
        if (p !== h) return;
        let g =
            u[1]
              .split(" ")
              .filter((b) => b !== "mtk1")
              .join(" ") || void 0,
          y = c.at(-1);
        if (y !== void 0 && y.className === g) y.text += l.slice(d, f);
        else if (f > d) c.push({ text: l.slice(d, f), className: g });
        d = f;
      }
      if (d !== l.length) return;
      i += eEt.length;
    }
    if ((n.push({ tokens: c, lineBreak: s?.[0] ?? "" }), s === null))
      return i === t.length ? n : void 0;
    r = o.lastIndex;
  }
}

/** lEt @265866-265995 —— monaco 增量着色 hook（引擎内部，保留骨架 + 注明）。
 *
 *  原体完整逻辑（sse 未接线时 aEt()=false，pEt 走不到这里；接线后行为如下）：
 *  1. 主题状态：`let [n,i] = B(() => TEe(document.body.classList))`，
 *     `o = ut(w => { if (DEe !== w) { DEe = w; ose++ } sse?.monaco.setTheme(w); i(w) }, [])`
 *     —— eA(o) 订阅 body class 变化；主题切换递增 ose 使在途 Promise 失效。
 *  2. 语言解析：`s = r !== undefined && n !== "hc-light" && nEt(e) ? oEt(t, r.languageNames) : undefined`
 *     —— body class 上 language-<x>（G6n 别名归一）查 iEt 表。
 *  3. LRU 缓存：键 `XH = theme + "\n" + languageId + "\n" + source`；Map Nb 容量
 *     Y6n=1e6 字符（rse 累计）；命中则 delete+set 触底刷新，a.current 兜底同键缓存。
 *  4. 增量复用：取同主题/语言且 `source.startsWith(首行 tokens 文本)` 的缓存行，
 *     逐行拼接前缀（lineBreak 处断行），得到 {lines: 前缀行, uncolored: 余文} 提前返回。
 *  5. 着色调度：NEe 串行队列（sEt 消费、ase 标志、queueMicrotask 启动），
 *     `r.monaco.colorize(e, s)` → rEt(e, html) 解析为 {tokens, lineBreak}[]，
 *     失败吞掉；完成后写 Nb（超容逐条驱逐）、回写 a/l、`lk((w)=>w+1, 0)` 触发重渲染；
 *     卸载（u.current=false）后丢弃，重试节流 setTimeout(max(e7n=50, len*9*75/50000))。
 *  6. 返回值：s===undefined → undefined；有缓存 → {lines, uncolored:""}；
 *     否则增量前缀 {lines, uncolored} 或 undefined。
 *
 *  原体局部量：tEt=1、ose(Nb 版本)、Nb(LRU)、rse(Nb 字符数)、Y6n/X6n/Q6n/J6n/e7n
 *  常量、NEe 队列、ase 运行标志、DEe 上次主题、sEt 队列泵、XH 缓存键、
 *  rEt(html→tokens)（REe/AEe/J8t/eEt/Z6n 正则与转义表）、oEt(class→languageId)。 */
/* ── lEt 状态与常量(@265844-265854)── */
var DEe: string | undefined;
var ose = 0;
var Nb = new Map<string, { theme: string; languageId: string; source: string; lines?: ColorizeLine[] }>();
var rse = 0;
var Y6n = 1e6;
var X6n = 9,
  Q6n = 75,
  J6n = 50000,
  e7n = 50,
  NEe: Array<() => void> = [],
  ase = !1;
/** sEt @265855 —— 串行队列泵 */
function sEt() {
  NEe.pop()?.();
  ase = NEe.length > 0;
  if (ase) setTimeout(sEt, 0);
}
/** XH @265858 —— 缓存键 */
function XH(e: { theme: string; languageId: string; source: string }): string {
  return `${e.theme}\n${e.languageId}\n${e.source}`;
}

/** oEt @265772 —— className language-<x> → 规范 languageId(G6n 别名归一) */
function oEt(e: string | undefined, t: Map<string, string>): string | undefined {
  let n = /(?:^|\s)language-(\S+)/.exec(e ?? "")?.[1]?.toLowerCase();
  if (n === void 0) return;
  let i = G6n.get(n) ?? n;
  return t.get(i);
}

const lEt = (source: string, className?: string): ColorizeResult | undefined => {
  let [n, i] = B(() => TEe(document.body.classList)),
    o = ut((w: string) => {
      if (DEe !== w) {
        DEe = w;
        ose++;
      }
      sse?.monaco.setTheme(w);
      i(w);
    }, []);
  eA(o);
  let r = sse,
    s =
      r !== void 0 && n !== "hc-light" && nEt(source)
        ? oEt(className, r.languageNames)
        : void 0,
    a = G<{ theme: string; languageId: string; source: string; lines?: ColorizeLine[] } | void>(void 0),
    l = G<typeof a.current>(void 0),
    c = G(!1),
    d = G<ReturnType<typeof setTimeout> | void>(void 0),
    u = G(!1),
    [h, p] = lk((w: number) => w + 1, 0);
  Z(
    () => (
      (u.current = !0),
      () => {
        u.current = !1;
        clearTimeout(d.current as ReturnType<typeof setTimeout>);
        d.current = void 0;
      }
    ),
    [],
  );
  let f = s === void 0 ? void 0 : XH({ theme: n, languageId: s, source });
  let g = f === void 0 ? void 0 : Nb.get(f);
  if (f !== void 0 && g !== void 0) {
    Nb.delete(f);
    Nb.set(f, g);
    a.current = g;
  } else if (a.current !== void 0 && XH(a.current) === f) g = a.current;
  let y = g !== void 0;
  if (
    (Z(() => {
      if (r === void 0 || s === void 0 || y || c.current || d.current !== void 0 || DEe !== n)
        return;
      c.current = !0;
      let w = ose;
      new Promise<void>((C) => {
        NEe.push(() => {
          if (!u.current || ose !== w) {
            if (c.current = !1, u.current) p();
            return;
          }
          C();
        });
        if (!ase) {
          ase = !0;
          queueMicrotask(sEt);
        }
      })
        .then(() => r.monaco.colorize(source, s as string))
        .then((C: string) => rEt(source, C))
        .catch(() => undefined)
        .then((C) => {
          c.current = !1;
          u.current &&
            (d.current = setTimeout(
              (S: { current: unknown }, E: () => void) => {
                S.current = void 0;
                E();
              },
              Math.max(e7n, (source.length * X6n * Q6n) / J6n),
              d,
              p,
            ));
          if (ose === w && C !== undefined) {
            let S = { theme: n, languageId: s as string, source, lines: C };
            a.current = S;
            let E = l.current;
            if (E !== void 0 && Nb.get(XH(E)) === E) {
              Nb.delete(XH(E));
              rse -= E.source.length;
            }
            l.current = S;
            let I = XH(S);
            if (!Nb.has(I)) rse += source.length;
            Nb.delete(I);
            Nb.set(I, S);
            for (let [L, R] of Nb) {
              if (rse <= Y6n) break;
              Nb.delete(L);
              rse -= R.source.length;
            }
          }
          if (u.current) p();
        });
    }, [r, n, s, source, y, h]),
    s === void 0)
  )
    return;
  if (g !== void 0) return g.lines && { lines: g.lines, uncolored: "" };
  let b =
      a.current?.lines !== void 0 &&
      a.current.theme === n &&
      a.current.languageId === s
        ? [a.current]
        : void 0,
    _: ColorizeResult | undefined,
    x = 0;
  for (let w of b ?? Nb.values()) {
    let C = w.lines?.[0];
    if (
      w.lines === void 0 ||
      C === void 0 ||
      w.theme !== n ||
      w.languageId !== s ||
      !source.startsWith(C.tokens[0]?.text ?? "")
    )
      continue;
    let S: ColorizeLine[] = [],
      E = 0;
    for (let I of w.lines) {
      let L = I.tokens.map((R) => R.text).join("");
      if (!source.startsWith(L, E)) break;
      if (I.lineBreak !== "" && source.startsWith(I.lineBreak, E + L.length)) {
        S.push(I);
        E += L.length + I.lineBreak.length;
        continue;
      }
      S.push({ tokens: I.tokens, lineBreak: "" });
      E += L.length;
      break;
    }
    if (E > x) {
      _ = { lines: S, uncolored: source.slice(E) };
      x = E;
    }
  }
  return _;
};

interface ColorizeToken { text: string; className?: string }
interface ColorizeLine { tokens: ColorizeToken[]; lineBreak: string }
interface ColorizeResult { lines: ColorizeLine[]; uncolored: string }

/** pEt @266215 —— code 着色渲染（无着色结果 → 纯 code；两分支均带 className @266216） */
function pEt({ className: e, source: t }: { className?: string; source: string }) {
  let n = lEt(t, e);
  if (n === void 0) return m("code", { className: e, children: t });
  return k("code", {
    className: e,
    children: [
      n.lines.map((i, o) =>
        k(
          na,
          {
            key: o,
            children: [
              i.tokens.map((r, s) =>
                r.className === void 0
                  ? m(na, { key: s, children: r.text })
                  : m("span", { key: s, className: r.className, children: r.text }),
              ),
              i.lineBreak,
            ],
          },
        ),
      ),
      n.uncolored,
    ],
  });
}

/* ================================================================== */
/* 【4】链接右键菜单（gEt）+ 外点标记                                   */
/* ================================================================== */

/** @266242 */
var fEt = new WeakSet<object>();
/** @266243 */
function mm(e: object): void {
  fEt.add(e);
}
/** @266246 */
function mEt(e: unknown): boolean {
  return e != null && fEt.has(e);
}
void mEt;

/** gEt @266250 —— 链接右键菜单（Copy Link；Esc/外点关闭） */
function gEt({ href: e, x: t, y: n, onClose: i }: { href: string; x: number; y: number; onClose: () => void }) {
  let o = G<HTMLDivElement | null>(null);
  Z(() => {
    function s(l: MouseEvent) {
      if (o.current && !o.current.contains(l.target as Node)) (mm(l), i());
    }
    function a(l: KeyboardEvent) {
      if (l.key === "Escape") (l.preventDefault(), i());
    }
    return (
      document.addEventListener("mousedown", s),
      document.addEventListener("keydown", a),
      () => {
        (document.removeEventListener("mousedown", s),
          document.removeEventListener("keydown", a));
      }
    );
  }, [i]);
  function r() {
    (navigator.clipboard.writeText(e), i());
  }
  return m("div", {
    ref: o,
    className: OEe.contextMenu,
    style: { left: t, top: n },
    children: m("button", {
      className: OEe.menuItem,
      onClick: r,
      children: "Copy Link",
    }),
  });
}

/* ================================================================== */
/* 【5】remark 插件：gfm / windows 路径 / 配置                          */
/* ================================================================== */

/** okn @263965 */
var okn: Record<string, never> = {};

/* ================================================================== */
/* 【5a】gfm 共享工具（micromark / mdast 底座，@164503-256795 等价）      */
/* ================================================================== */

/** C5 @164529 —— 正则 → 字符码谓词（micromark regex tester） */
function C5(e: RegExp): (code: number | null) => boolean {
  return t;
  function t(n: number | null): boolean {
    return n !== null && n > -1 && e.test(String.fromCharCode(n));
  }
}
/** @164537 kr 字符类表（alpha/alphanumeric/ascii-punctuation/space） */
var tu = C5(/[A-Za-z]/),
  kc = C5(/[\dA-Za-z]/),
  w4t = C5(/[#-'*+\--9=?A-Z^-~]/),
  _H = C5(/\d/),
  C4t = C5(/[\dA-Fa-f]/),
  S4t = C5(/[!-/:-@[-`{-~]/),
  C7 = C5(/\p{P}|\p{S}/u),
  Y_ = C5(/\s/u);
void w4t; void _H; void C4t; void S4t;
/** w7 @164503 —— 控制字符（非换行） */
function w7(e: number): boolean {
  return e !== null && (e < 32 || e === 127);
}
/** pr @164505 —— 空格（EOF/空格；换行不算）——与 mmSpaceOrTab(Vi)/mmEol(Sn) 同族 */
function pr(e: number | null): boolean {
  return e !== null && (e < 0 || e === 32);
}
// Sn/Vi 已在本文件以 mmEol/mmSpaceOrTab 提供（@164507/164513 等价）。

/** ms @255796 —— dev 断言（生产构建为 no-op） */
function ms(..._args: unknown[]): void {}

/** up @256354 —— normalizeIdentifier（引用/脚注标识符规整） */
function up(e: string): string {
  return e
    .replace(/[\t\n\r ]+/g, " ")
    .replace(/^ | $/g, "")
    .toLowerCase()
    .toUpperCase();
}

/** td @256289 —— 大数组安全 splice（>1e4 分块） */
function td(e: unknown[], t: number, n: number, i: unknown[]): void {
  let o = e.length,
    r = 0,
    s;
  if (t < 0) t = -t > o ? 0 : o + t;
  else t = t > o ? o : t;
  if (((n = n > 0 ? n : 0), i.length < 1e4))
    ((s = Array.from(i)), s.unshift(t, n), e.splice(...(s as [number, number, ...unknown[]])));
  else {
    if (n) e.splice(t, n);
    while (r < i.length)
      ((s = i.slice(r, r + 1e4)),
        s.unshift(t, 0),
        e.splice(...(s as [number, number, ...unknown[]])),
        (r += 1e4),
        (t += 1e4));
  }
}
/** x4t @256311 —— hasOwnProperty 句柄 */
var x4t = {}.hasOwnProperty;

/** Hoe @256312 —— micromark 扩展合并（combineExtensions） */
function Hoe(e: any[]): any {
  let t: any = {},
    n = -1;
  while (++n < e.length) FCn(t, e[n]);
  return t;
}
/** FCn @256319 —— 逐键合并进 byCode 表 */
function FCn(e: any, t: any): void {
  let n;
  for (n in t) {
    let o = (x4t.call(e, n) ? e[n] : void 0) || (e[n] = {}),
      r = t[n],
      s;
    if (r)
      for (s in r) {
        if (!x4t.call(o, s)) o[s] = [];
        let a = r[s];
        BCn(o[s], Array.isArray(a) ? a : a ? [a] : []);
      }
  }
}
/** BCn @256333 —— add:"after" 后置；其余前插 */
function BCn(e: any[], t: any[]): void {
  let n = -1,
    i: any[] = [];
  while (++n < t.length) (t[n].add === "after" ? e : i).push(t[n]);
  td(e, 0, 0, i);
}

/** Pw @256572 —— classifyCharacter（1=空白/EOF，2=punctuation，其余 undefined） */
function Pw(e: number | null): 1 | 2 | undefined {
  if (e === null || pr(e) || Y_(e)) return 1;
  if (C7(e)) return 2;
}
/** S5 @256576 —— 依序执行全部 resolveAll（insideSpan 用） */
function S5(e: MmConstruct[], t: MmEvent[], n: MmResolveContext): MmEvent[] {
  let i: ((events: MmEvent[], context: MmResolveContext) => MmEvent[])[] = [],
    o = -1;
  while (++o < e.length) {
    let r = e[o].resolveAll;
    if (r && !i.includes(r)) ((t = r(t, n)), i.push(r));
  }
  return t;
}
/** @256795 —— 空行探针构造（X_，脚注续行判定用） */
var X_: MmConstruct = { partial: true, tokenize: jCn };
function jCn(e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  return i;
  function i(r: number): unknown {
    return mmSpaceOrTab(r) ? mmFactorySpace(e, o, "linePrefix")(r) : o(r);
  }
  function o(r: number): unknown {
    return r === null || mmEol(r) ? t(r) : n(r);
  }
}

/** @260180 —— unist-util-is test 转换（E5 家族；内部 any 与原 JS 动态结构一致） */
var E5 = function (e: unknown): any {
  if (e === null || e === void 0) return b2n;
  if (typeof e === "function") return nre(e);
  if (typeof e === "object") return Array.isArray(e) ? f2n(e) : m2n(e);
  if (typeof e === "string") return g2n(e);
  throw Error("Expected function, string, or object as test");
};
function f2n(e: any[]): any {
  let t: any[] = [],
    n = -1;
  while (++n < e.length) t[n] = E5(e[n]);
  return nre(i);
  function i(this: unknown, ...o: unknown[]): boolean {
    let r = -1;
    while (++r < t.length) if (t[r].apply(this, o)) return true;
    return false;
  }
}
function m2n(e: object): any {
  let t = e as Record<string, unknown>;
  return nre(n);
  function n(i: any): boolean {
    let o = i as Record<string, unknown>,
      r: string;
    for (r in t) if (o[r] !== t[r]) return false;
    return true;
  }
}
function g2n(e: string): any {
  return nre(t);
  function t(n: any): boolean {
    return n && n.type === e;
  }
}
function nre(e: any): any {
  return t;
  function t(this: unknown, n: any, i: unknown, o: unknown): boolean {
    return Boolean(
      v2n(n) &&
      e.call(this, n, typeof i === "number" ? i : void 0, o || void 0),
    );
  }
}
function b2n(): boolean {
  return true;
}
function v2n(e: unknown): boolean {
  return e !== null && typeof e === "object" && "type" in (e as object);
}
function j4t(e: unknown): unknown {
  return e;
}
/** @260240 —— unist-util-visit visitParents 常量 */
var q4t: unknown[] = [],
  ire = true,
  L7 = false,
  ore = "skip";
/** TH @260239 —— visitParents：按 test 遍历，visitor 可返回 skip/编号跳转 */
function TH(
  e: MdNode,
  t: unknown,
  n: (node: MdNode, parents: MdNode[]) => unknown,
  i?: boolean,
): void {
  let o: unknown;
  if (typeof t === "function" && typeof n !== "function")
    ((i = n as boolean | undefined), (n = t as typeof n));
  else o = t;
  let r = E5(o),
    s = i ? -1 : 1;
  a(e, void 0, [])();
  function a(l: MdNode, c: number | undefined, d: MdNode[]): () => unknown[] {
    let u = l && typeof l === "object" ? l : ({} as MdNode);
    if (typeof u.type === "string") {
      let p =
        typeof u.tagName === "string"
          ? u.tagName
          : typeof u.name === "string"
            ? u.name
            : void 0;
      Object.defineProperty(h, "name", {
        value: "node (" + (j4t(l.type) as string) + (p ? "<" + p + ">" : "") + ")",
      });
    }
    return h;
    function h(): unknown[] {
      let p: unknown[] = q4t,
        f: unknown[],
        g: number,
        y: MdNode[];
      if (!t || r(l, c, d[d.length - 1] || void 0)) {
        if (((p = _2n(n(l, d))), p[0] === L7)) return p;
      }
      if ("children" in l && l.children) {
        let b = l;
        if (b.children && p[0] !== ore) {
          ((g = (i ? b.children.length : -1) + s), (y = d.concat(b)));
          while (g > -1 && g < b.children.length) {
            let _ = b.children[g]!;
            if (((f = a(_, g, y)()), f[0] === L7)) return f;
            g = typeof f[1] === "number" ? f[1] : g + s;
          }
        }
      }
      return p;
    }
  }
}
/** _2n @260283 —— visitor 返回值归一 */
function _2n(e: unknown): unknown[] {
  if (Array.isArray(e)) return e;
  if (typeof e === "number") return [ire, e];
  return e === null || e === void 0 ? q4t : [e];
}
/** T7 @260288 —— visit：visitParents + 即时父/下标适配（t6t/DH 用） */
function T7(e: MdNode, t?: unknown, n?: unknown, i?: boolean): void {
  let o: unknown, r: unknown, s: (node: MdNode, index: number | undefined, parent: MdNode | undefined) => unknown;
  if (typeof t === "function" && typeof n !== "function")
    ((r = void 0), (s = t as typeof s), (o = n));
  else ((r = t), (s = n as typeof s), (o = i));
  TH(e, r, a, o as boolean | undefined);
  function a(l: MdNode, c: MdNode[]): unknown {
    let d = c[c.length - 1],
      u = d ? d.children!.indexOf(l) : void 0;
    return s(l, u, d);
  }
}

/** @256262 —— mdast-util-to-string（x7 家族） */
var PCn: { includeImageAlt?: boolean; includeHtml?: boolean } = {};
/** x7 @256257 —— 节点纯文本聚合（includeImageAlt/includeHtml） */
function x7(e: unknown, t?: { includeImageAlt?: boolean; includeHtml?: boolean } | null): string {
  let n = t || PCn,
    i = typeof n.includeImageAlt === "boolean" ? n.includeImageAlt : true,
    o = typeof n.includeHtml === "boolean" ? n.includeHtml : true;
  return _4t(e, i, o);
}
function _4t(e: any, t: boolean, n: boolean): string {
  if (OCn(e)) {
    if ("value" in e) return e.type === "html" && !n ? "" : e.value;
    if (t && "alt" in e && e.alt) return e.alt;
    if ("children" in e) return v4t(e.children, t, n);
  }
  if (Array.isArray(e)) return v4t(e, t, n);
  return "";
}
function v4t(e: unknown[], t: boolean, n: boolean): string {
  let i: string[] = [],
    o = -1;
  while (++o < e.length) i[o] = _4t(e[o], t, n);
  return i.join("");
}
function OCn(e: unknown): boolean {
  return Boolean(e && typeof e === "object");
}

/** @256356 —— mdast-util-find-and-replace（y9e/_9e/x9e/U2n/V2n/$2n 家族） */
/** _9e @256341 —— 子串出现次数 */
function _9e(e: string | RegExpMatchArray, t: string): number {
  let n = String(e);
  if (typeof t !== "string") throw TypeError("Expected character");
  let i = 0,
    o = n.indexOf(t);
  while (o !== -1) (i++, (o = n.indexOf(t, o + t.length)));
  return i;
}
/** y9e @256349 —— 正则源转义 */
function y9e(e: string): string {
  if (typeof e !== "string") throw TypeError("Expected a string");
  return e.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&").replace(/-/g, "\\x2d");
}
/** 替换回调形态（原 JS 动态签名，any 桥接） */
type MdReplaceFn = (...args: any[]) => unknown;
/** find-and-replace 匹配态（X2n/Q2n/H3t 的第 5 参） */
interface FindReplaceState { index: number; input: string; stack: unknown[] }
/** x9e @256356 —— findAndReplace（text 节点上逐元组替换） */
function x9e(e: MdNode, t: Array<[RegExp | string, MdReplaceFn | unknown]>, n?: { ignore?: string[] }): void {
  let o = E5((n || ({} as { ignore?: string[] })).ignore || []),
    r = U2n(t),
    s = -1;
  while (++s < r.length) TH(e, "text", a);
  function a(c: MdNode, d: MdNode[]): void {
    let u = -1,
      h: MdNode | undefined;
    while (++u < d.length) {
      let p = d[u]!,
        f = h ? h.children : void 0;
      if (o(p, f ? f.indexOf(p) : void 0, h)) return;
      h = p;
    }
    if (h) l(c, d);
  }
  function l(c: MdNode, d: MdNode[]): number {
    let u = d[d.length - 1]!,
      h = r[s][0] as RegExp,
      p = r[s][1] as MdReplaceFn,
      f = 0,
      y = u.children!.indexOf(c),
      b = false,
      _: MdNode[] = [];
    h.lastIndex = 0;
    let x = h.exec(c.value!);
    while (x) {
      let w = x.index,
        C = { index: x.index, input: x.input, stack: [...d, c] },
        S = p(...x, C);
      if (typeof S === "string")
        S = S.length > 0 ? { type: "text", value: S } : void 0;
      if (S === false) h.lastIndex = w + 1;
      else {
        if (f !== w) _.push({ type: "text", value: c.value!.slice(f, w) });
        if (Array.isArray(S)) _.push(...(S as MdNode[]));
        else if (S) _.push(S as MdNode);
        ((f = w + x[0].length), (b = true));
      }
      if (!h.global) break;
      x = h.exec(c.value!);
    }
    if (b) {
      if (f < c.value!.length) _.push({ type: "text", value: c.value!.slice(f) });
      u.children!.splice(y, 1, ..._);
    } else _ = [c];
    return y + _.length;
  }
}
/** U2n @256670 —— 元组归一 */
function U2n(e: Array<[RegExp | string, MdReplaceFn | unknown]> | unknown): Array<[RegExp, MdReplaceFn]> {
  let t: Array<[RegExp, MdReplaceFn]> = [];
  if (!Array.isArray(e))
    throw TypeError("Expected find and replace tuple or list of tuples");
  let n = (!e[0] || Array.isArray(e[0]) ? e : [e]) as Array<[RegExp | string, MdReplaceFn | unknown]>,
    i = -1;
  while (++i < n.length) {
    let o = n[i]!;
    t.push([V2n(o[0]), $2n(o[1])]);
  }
  return t;
}
/** V2n @256683 —— string → 全局正则 */
function V2n(e: string | RegExp): RegExp {
  return typeof e === "string" ? new RegExp(y9e(e), "g") : e;
}
/** $2n @256687 —— 常量 → 常量回调 */
function $2n(e: MdReplaceFn | unknown): MdReplaceFn {
  return typeof e === "function"
    ? (e as MdReplaceFn)
    : function () {
        return e;
      };
}

/** mdast from/to 扩展对象类型（k9e…/E9e… 返回值形状） */
interface MdFromExtension {
  transforms?: ((node: MdNode) => void)[];
  canContainEols?: string[];
  enter?: Record<string, (this: MdFromCtx, token: MmToken) => void>;
  exit?: Record<string, (this: MdFromCtx, token: MmToken) => void>;
  [k: string]: unknown;
}
/** MdFromCtx —— mdast-util-from-markdown CompileContext（i8e/k9e 系列 this） */
interface MdFromCtx {
  enter(node: object, token: MmToken): void;
  exit(token: MmToken): void;
  buffer(): void;
  resume(): string;
  sliceSerialize(token: MmToken, expandTabs?: boolean): string;
  stack: MdNode[];
  data: { mathFlowInside?: boolean; inTable?: boolean; [k: string]: unknown };
  config: {
    enter: Record<string, (this: MdFromCtx, token: MmToken) => void>;
    exit: Record<string, (this: MdFromCtx, token: MmToken) => void>;
  };
}
/** micromark-extension-math / gfm 扩展对象形状（X6t 包装与 h4n 注册用） */
interface MathMicromarkExtension {
  flow?: Record<string, unknown>;
  text?: Record<string, unknown>;
  document?: Record<string, unknown>;
  insideSpan?: Record<string, unknown>;
  attentionMarkers?: Record<string, unknown>;
  [k: string]: unknown;
}
/** remark-gfm 选项（A7 参数） */
interface GfmOptions {
  singleTilde?: boolean | null;
  firstLineBlank?: boolean;
  tableCellPadding?: boolean;
  tablePipeAlign?: boolean;
  stringLength?: (value: string) => number;
  [k: string]: unknown;
}

/* ================================================================== */
/* 【5b】micromark-extension-gfm（Y9e/Q9e/J9e/t8e/n8e，@262957-263965）  */
/* ================================================================== */

/** @262957 —— autolink literal 构造与偏构造表 */
var M5n: MmConstruct = { tokenize: z5n, partial: true },
  g6t: MmConstruct = { tokenize: H5n, partial: true },
  b6t: MmConstruct = { tokenize: W5n, partial: true },
  v6t: MmConstruct = { tokenize: U5n, partial: true },
  P5n: MmConstruct = { tokenize: V5n, partial: true },
  _6t: MmConstruct = { name: "wwwAutolink", tokenize: F5n, previous: x6t },
  y6t: MmConstruct = { name: "protocolAutolink", tokenize: B5n, previous: w6t },
  Ow: MmConstruct = { name: "emailAutolink", tokenize: O5n, previous: C6t },
  Q_: Record<number, MmConstruct | MmConstruct[]> = {};
/** Y9e @262966 —— gfmAutolinkLiteral micromark 扩展 */
function Y9e(): MathMicromarkExtension {
  return { text: Q_ };
}
/** @262969 —— 按码位挂 emailAutolink（43/45/46/95 与字母段），W/w 挂 www、
 *  H/h 追加 protocolAutolink */
var R7 = 48;
while (R7 < 123)
  if (((Q_[R7] = Ow), R7++, R7 === 58)) R7 = 65;
  else if (R7 === 91) R7 = 97;
Q_[43] = Ow;
Q_[45] = Ow;
Q_[46] = Ow;
Q_[95] = Ow;
Q_[72] = [Ow, y6t];
Q_[104] = [Ow, y6t];
Q_[87] = [Ow, _6t];
Q_[119] = [Ow, _6t];
/** O5n @263009 —— emailAutolink 记号器 */
function O5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this,
    o: boolean | undefined,
    r: boolean | undefined;
  return s;
  function s(u: number): unknown {
    if (!Z9e(u) || !C6t.call(i, i.previous) || X9e(i.events)) return n(u);
    return (e.enter("literalAutolink"), e.enter("literalAutolinkEmail"), a(u));
  }
  function a(u: number): unknown {
    if (Z9e(u)) return (e.consume(u), a);
    if (u === 64) return (e.consume(u), l);
    return n(u);
  }
  function l(u: number): unknown {
    if (u === 46) return e.check(P5n, d, c)(u);
    if (u === 45 || u === 95 || kc(u)) return ((r = true), e.consume(u), l);
    return d(u);
  }
  function c(u: number): unknown {
    return (e.consume(u), (o = true), l);
  }
  function d(u: number): unknown {
    if (r && o && tu(i.previous))
      return (e.exit("literalAutolinkEmail"), e.exit("literalAutolink"), t(u));
    return n(u);
  }
}
/** F5n @263010 —— wwwAutolink 记号器 */
function F5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this;
  return o;
  function o(s: number): unknown {
    if ((s !== 87 && s !== 119) || !x6t.call(i, i.previous) || X9e(i.events))
      return n(s);
    return (
      e.enter("literalAutolink"),
      e.enter("literalAutolinkWww"),
      e.check(M5n, e.attempt(g6t, e.attempt(b6t, r), n), n)(s)
    );
  }
  function r(s: number): unknown {
    return (e.exit("literalAutolinkWww"), e.exit("literalAutolink"), t(s));
  }
}
/** B5n @263026 —— protocolAutolink 记号器（http:// / https:// 前缀） */
function B5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this,
    o = "",
    r = false;
  return s;
  function s(u: number): unknown {
    if ((u === 72 || u === 104) && w6t.call(i, i.previous) && !X9e(i.events))
      return (
        e.enter("literalAutolink"),
        e.enter("literalAutolinkHttp"),
        (o += String.fromCodePoint(u)),
        e.consume(u),
        a
      );
    return n(u);
  }
  function a(u: number): unknown {
    if (tu(u) && o.length < 5)
      return ((o += String.fromCodePoint(u)), e.consume(u), a);
    if (u === 58) {
      let h = o.toLowerCase();
      if (h === "http" || h === "https") return (e.consume(u), l);
    }
    return n(u);
  }
  function l(u: number): unknown {
    if (u === 47) {
      if ((e.consume(u), r)) return c;
      return ((r = true), l);
    }
    return n(u);
  }
  function c(u: number): unknown {
    return u === null || w7(u) || pr(u) || Y_(u) || C7(u)
      ? n(u)
      : e.attempt(g6t, e.attempt(b6t, d), n)(u);
  }
  function d(u: number): unknown {
    return (e.exit("literalAutolinkHttp"), e.exit("literalAutolink"), t(u));
  }
}
/** z5n @263067 —— www 前缀（www.）探针 */
function z5n(e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = 0;
  return o;
  function o(s: number): unknown {
    if ((s === 87 || s === 119) && i < 3) return (i++, e.consume(s), o);
    if (s === 46 && i === 3) return (e.consume(s), r);
    return n(s);
  }
  function r(s: number): unknown {
    return s === null ? n(s) : t(s);
  }
}
/** H5n @263079 —— 域名记号（下划线配对守卫） */
function H5n(e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i: boolean | undefined, o: boolean | undefined, r: boolean | undefined;
  return s;
  function s(c: number): unknown {
    if (c === 46 || c === 95) return e.check(v6t, l, a)(c);
    if (c === null || pr(c) || Y_(c) || (c !== 45 && C7(c))) return l(c);
    return ((r = true), e.consume(c), s);
  }
  function a(c: number): unknown {
    if (c === 95) i = true;
    else ((o = i), (i = void 0));
    return (e.consume(c), s);
  }
  function l(c: number): unknown {
    if (o || i || !r) return n(c);
    return t(c);
  }
}
/** W5n @263097 —— 域名后路径/括号配对记号 */
function W5n(e: MmEffects, t: MmStateFn): MmStateFn {
  let n = 0,
    i = 0;
  return o;
  function o(s: number): unknown {
    if (s === 40) return (n++, e.consume(s), o);
    if (s === 41 && i < n) return r(s);
    if (
      s === 33 ||
      s === 34 ||
      s === 38 ||
      s === 39 ||
      s === 41 ||
      s === 42 ||
      s === 44 ||
      s === 46 ||
      s === 58 ||
      s === 59 ||
      s === 60 ||
      s === 63 ||
      s === 93 ||
      s === 95 ||
      s === 126
    )
      return e.check(v6t, t, r)(s);
    if (s === null || pr(s) || Y_(s)) return t(s);
    return (e.consume(s), o);
  }
  function r(s: number): unknown {
    if (s === 41) i++;
    return (e.consume(s), o);
  }
}
/** U5n @263130 —— 实体/括号后缀守卫 */
function U5n(e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  return i;
  function i(a: number): unknown {
    if (
      a === 33 ||
      a === 34 ||
      a === 39 ||
      a === 41 ||
      a === 42 ||
      a === 44 ||
      a === 46 ||
      a === 58 ||
      a === 59 ||
      a === 63 ||
      a === 95 ||
      a === 126
    )
      return (e.consume(a), i);
    if (a === 38) return (e.consume(a), r);
    if (a === 93) return (e.consume(a), o);
    if (a === 60 || a === null || pr(a) || Y_(a)) return t(a);
    return n(a);
  }
  function o(a: number): unknown {
    if (a === null || a === 40 || a === 91 || pr(a) || Y_(a)) return t(a);
    return i(a);
  }
  function r(a: number): unknown {
    return tu(a) ? s(a) : n(a);
  }
  function s(a: number): unknown {
    if (a === 59) return (e.consume(a), i);
    if (tu(a)) return (e.consume(a), s);
    return n(a);
  }
}
/** V5n @263166 —— 协议域名探针（数字 → nok） */
function V5n(e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  return i;
  function i(r: number): unknown {
    return (e.consume(r), o);
  }
  function o(r: number): unknown {
    return kc(r) ? n(r) : t(r);
  }
}
/** x6t @263181 —— www 前置码（EOF/(/*_[]~ 或空白） */
function x6t(this: MmTokenizeSelf, e: number | null): boolean {
  return (
    e === null ||
    e === 40 ||
    e === 42 ||
    e === 95 ||
    e === 91 ||
    e === 93 ||
    e === 126 ||
    pr(e)
  );
}
/** w6t @263189 —— 协议前置码（非字母） */
function w6t(this: MmTokenizeSelf, e: number | null): boolean {
  return !tu(e);
}
/** C6t @263190 —— email 前置码（非 / 非协议字符） */
function C6t(this: MmTokenizeSelf, e: number | null): boolean {
  return !(e === 47 || Z9e(e));
}
/** Z9e @263193 —— email 字符（+-. _ 字母数字） */
function Z9e(e: number | null): boolean {
  return e === 43 || e === 45 || e === 46 || e === 95 || kc(e);
}
/** X9e @263196 —— label 内走入判定（_gfmAutolinkLiteralWalkedInto 标记） */
function X9e(e: MmEvent[]): boolean {
  let t = e.length,
    n = false;
  while (t--) {
    let i = e[t]![1];
    if ((i.type === "labelLink" || i.type === "labelImage") && !i._balanced) {
      n = true;
      break;
    }
    if (i._gfmAutolinkLiteralWalkedInto) {
      n = false;
      break;
    }
  }
  if (e.length > 0 && !n) e[e.length - 1]![1]._gfmAutolinkLiteralWalkedInto = true;
  return n;
}

/** $5n @263211 —— 脚注续行缩进探针 */
var $5n: MmConstruct = { tokenize: X5n, partial: true };
/** Q9e @263216 —— gfmFootnote micromark 扩展（定义/调用） */
function Q9e(): MathMicromarkExtension {
  return {
    document: {
      [91]: {
        name: "gfmFootnoteDefinition",
        tokenize: G5n,
        continuation: { tokenize: Z5n },
        exit: Y5n,
      },
    },
    text: {
      [91]: { name: "gfmFootnoteCall", tokenize: K5n },
      [93]: {
        name: "gfmPotentialFootnoteCall",
        add: "after",
        tokenize: j5n,
        resolveTo: q5n,
      },
    },
  };
}
/** j5n @263239 —— 潜在脚注调用（labelImage 后 ^name 回看） */
function j5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this,
    o = i.events.length,
    r = i.parser.gfmFootnotes || (i.parser.gfmFootnotes = []),
    s: MmToken | undefined;
  while (o--) {
    let l = i.events[o]![1];
    if (l.type === "labelImage") {
      s = l;
      break;
    }
    if (
      l.type === "gfmFootnoteCall" ||
      l.type === "labelLink" ||
      l.type === "label" ||
      l.type === "image" ||
      l.type === "link"
    )
      break;
  }
  return a;
  function a(l: number): unknown {
    if (!s || !s._balanced) return n(l);
    let c = up(i.sliceSerialize({ start: s.end, end: i.now() } as MmToken));
    if (c.codePointAt(0) !== 94 || !r.includes(c.slice(1))) return n(l);
    return (
      e.enter("gfmFootnoteCallLabelMarker"),
      e.consume(l),
      e.exit("gfmFootnoteCallLabelMarker"),
      t(l)
    );
  }
}
/** q5n @263271 —— 事件重写：labelImage → gfmFootnoteCall 链 */
function q5n(e: MmEvent[], t: MmResolveContext): MmEvent[] {
  let n = e.length,
    i;
  while (n--)
    if (e[n]![1].type === "labelImage" && e[n]![0] === "enter") {
      i = e[n]![1];
      break;
    }
  ((e[n + 1]![1].type = "data"),
    (e[n + 3]![1].type = "gfmFootnoteCallLabelMarker"));
  let o: MmToken = {
      type: "gfmFootnoteCall",
      start: Object.assign({}, e[n + 3]![1].start) as MmPoint,
      end: Object.assign({}, e[e.length - 1]![1].end) as MmPoint,
    },
    r: MmToken = {
      type: "gfmFootnoteCallMarker",
      start: Object.assign({}, e[n + 3]![1].end) as MmPoint,
      end: Object.assign({}, e[n + 3]![1].end) as MmPoint,
    };
  ((r.end as MmPoint).column++, (r.end as MmPoint).offset++, ((r.end as MmPoint)._bufferIndex as number)++);
  let s: MmToken = {
      type: "gfmFootnoteCallString",
      start: Object.assign({}, r.end),
      end: Object.assign({}, e[e.length - 1]![1].start) as MmPoint,
    },
    a: MmToken = {
      type: "chunkString",
      contentType: "string",
      start: Object.assign({}, s.start),
      end: Object.assign({}, s.end),
    },
    l: MmEvent[] = [
      e[n + 1]!,
      e[n + 2]!,
      ["enter", o, t],
      e[n + 3]!,
      e[n + 4]!,
      ["enter", r, t],
      ["exit", r, t],
      ["enter", s, t],
      ["enter", a, t],
      ["exit", a, t],
      ["exit", s, t],
      e[e.length - 2]!,
      e[e.length - 1]!,
      ["exit", o, t],
    ];
  return (e.splice(n, e.length - n + 1, ...l), e);
}
/** K5n @263310 —— gfmFootnoteCall 记号器（[^name]） */
function K5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this,
    o = i.parser.gfmFootnotes || (i.parser.gfmFootnotes = []),
    r = 0,
    s: boolean | undefined;
  return a;
  function a(u: number): unknown {
    return (
      e.enter("gfmFootnoteCall"),
      e.enter("gfmFootnoteCallLabelMarker"),
      e.consume(u),
      e.exit("gfmFootnoteCallLabelMarker"),
      l
    );
  }
  function l(u: number): unknown {
    if (u !== 94) return n(u);
    return (
      e.enter("gfmFootnoteCallMarker"),
      e.consume(u),
      e.exit("gfmFootnoteCallMarker"),
      e.enter("gfmFootnoteCallString"),
      ((e.enter("chunkString").contentType as string) = "string"),
      c
    );
  }
  function c(u: number): unknown {
    if (r > 999 || (u === 93 && !s) || u === null || u === 91 || pr(u))
      return n(u);
    if (u === 93) {
      e.exit("chunkString");
      let h = e.exit("gfmFootnoteCallString");
      if (!o.includes(up(i.sliceSerialize(h)))) return n(u);
      return (
        e.enter("gfmFootnoteCallLabelMarker"),
        e.consume(u),
        e.exit("gfmFootnoteCallLabelMarker"),
        e.exit("gfmFootnoteCall"),
        t
      );
    }
    if (!pr(u)) s = true;
    return (r++, e.consume(u), u === 92 ? d : c);
  }
  function d(u: number): unknown {
    if (u === 91 || u === 92 || u === 93) return (e.consume(u), r++, c);
    return c(u);
  }
}
/** G5n @263347 —— gfmFootnoteDefinition 记号器（[^name]: 定义块） */
function G5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this,
    o = i.parser.gfmFootnotes || (i.parser.gfmFootnotes = []),
    r: string | undefined,
    s = 0,
    a: boolean | undefined;
  return l;
  function l(f: number): unknown {
    return (
      ((e.enter("gfmFootnoteDefinition") as MmToken)._container = true),
      e.enter("gfmFootnoteDefinitionLabel"),
      e.enter("gfmFootnoteDefinitionLabelMarker"),
      e.consume(f),
      e.exit("gfmFootnoteDefinitionLabelMarker"),
      c
    );
  }
  function c(f: number): unknown {
    if (f === 94)
      return (
        e.enter("gfmFootnoteDefinitionMarker"),
        e.consume(f),
        e.exit("gfmFootnoteDefinitionMarker"),
        e.enter("gfmFootnoteDefinitionLabelString"),
        ((e.enter("chunkString").contentType as string) = "string"),
        d
      );
    return n(f);
  }
  function d(f: number): unknown {
    if (s > 999 || (f === 93 && !a) || f === null || f === 91 || pr(f))
      return n(f);
    if (f === 93) {
      e.exit("chunkString");
      let g = e.exit("gfmFootnoteDefinitionLabelString");
      return (
        (r = up(i.sliceSerialize(g))),
        e.enter("gfmFootnoteDefinitionLabelMarker"),
        e.consume(f),
        e.exit("gfmFootnoteDefinitionLabelMarker"),
        e.exit("gfmFootnoteDefinitionLabel"),
        h
      );
    }
    if (!pr(f)) a = true;
    return (s++, e.consume(f), f === 92 ? u : d);
  }
  function u(f: number): unknown {
    if (f === 91 || f === 92 || f === 93) return (e.consume(f), s++, d);
    return d(f);
  }
  function h(f: number): unknown {
    if (f === 58) {
      if (
        (e.enter("definitionMarker"),
        e.consume(f),
        e.exit("definitionMarker"),
        !o.includes(r!))
      )
        o.push(r!);
      return mmFactorySpace(e, p, "gfmFootnoteDefinitionWhitespace");
    }
    return n(f);
  }
  function p(f: number): unknown {
    return t(f);
  }
}
/** Z5n @263427 —— 定义续行（空行/缩进探针） */
function Z5n(e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  return e.check(X_, t, e.attempt($5n, t, n));
}
/** Y5n @263432 —— 定义块退出（document 构造 exit：this/首参为记号器上下文） */
function Y5n(e: MmEffects): void {
  e.exit("gfmFootnoteDefinition");
}
/** X5n @263436 —— 4 空格缩进续行探针 */
function X5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this;
  return mmFactorySpace(e, o, "gfmFootnoteDefinitionIndent", 5);
  function o(r: number): unknown {
    let s = i.events[i.events.length - 1];
    return s &&
      s[1].type === "gfmFootnoteDefinitionIndent" &&
      (s[2] as MmTokenizeSelf).sliceSerialize(s[1], true).length === 4
      ? t(r)
      : n(r);
  }
}
/** J9e @263455 —— gfmStrikethrough micromark 扩展（~~；singleTilde 选项） */
function J9e(e?: GfmOptions): MathMicromarkExtension {
  let n = (e || ({} as GfmOptions)).singleTilde,
    i: MmConstruct = { name: "strikethrough", tokenize: r, resolveAll: o };
  if (n === null || n === void 0) n = true;
  return {
    text: { [126]: i },
    insideSpan: { null: [i] },
    attentionMarkers: { null: [126] },
  };
  function o(s: MmEvent[], a: MmResolveContext): MmEvent[] {
    let l = -1;
    while (++l < s.length)
      if (
        s[l]![0] === "enter" &&
        s[l]![1].type === "strikethroughSequenceTemporary" &&
        s[l]![1]._close
      ) {
        let c = l;
        while (c--)
          if (
            s[c]![0] === "exit" &&
            s[c]![1].type === "strikethroughSequenceTemporary" &&
            s[c]![1]._open &&
            s[l]![1].end!.offset! - s[l]![1].start!.offset! ===
              s[c]![1].end!.offset! - s[c]![1].start!.offset!
          ) {
            ((s[l]![1].type = "strikethroughSequence"),
              (s[c]![1].type = "strikethroughSequence"));
            let d = {
                type: "strikethrough",
                start: Object.assign({}, s[c]![1].start),
                end: Object.assign({}, s[l]![1].end),
              },
              u = {
                type: "strikethroughText",
                start: Object.assign({}, s[c]![1].end),
                end: Object.assign({}, s[l]![1].start),
              },
              h: MmEvent[] = [
                ["enter", d, a],
                ["enter", s[c]![1], a],
                ["exit", s[c]![1], a],
                ["enter", u, a],
              ],
              p = a.parser.constructs.insideSpan?.null;
            if (p) td(h, h.length, 0, S5(p as MmConstruct[], s.slice(c + 1, l), a));
            (td(h, h.length, 0, [
              ["exit", u, a],
              ["enter", s[l]![1], a],
              ["exit", s[l]![1], a],
              ["exit", d, a],
            ] as MmEvent[]),
              td(s, c - 1, l - c + 3, h),
              (l = c + h.length - 2));
            break;
          }
      }
    l = -1;
    while (++l < s.length)
      if (s[l]![1].type === "strikethroughSequenceTemporary")
        s[l]![1].type = "data";
    return s;
  }
  function r(this: MmTokenizeSelf, s: MmEffects, a: MmStateFn, l: MmStateFn): MmStateFn {
    let c = this.previous,
      d = this.events,
      u = 0;
    return h;
    function h(f: number): unknown {
      if (c === 126 && d[d.length - 1]![1].type !== "characterEscape")
        return l(f);
      return (s.enter("strikethroughSequenceTemporary"), p(f));
    }
    function p(f: number): unknown {
      let g = Pw(c);
      if (f === 126) {
        if (u > 1) return l(f);
        return (s.consume(f), u++, p);
      }
      if (u < 2 && !n) return l(f);
      let y = s.exit("strikethroughSequenceTemporary"),
        b = Pw(f);
      return (
        ((y._open = !b || (b === 2 && Boolean(g)))),
        ((y._close = !g || (g === 2 && Boolean(b)))),
        a(f)
      );
    }
  }
}
/** @263552 —— chunkedSplice 记号缓冲（e8e SpliceBuffer） */
class e8e {
  map: Array<[number, number, MmEvent[]]>;
  constructor() {
    this.map = [];
  }
  add(e: number, t: number, n: MmEvent[]): void {
    Q5n(this, e, t, n);
  }
  consume(e: MmEvent[]): void {
    if (
      (this.map.sort(function (o: [number, number, MmEvent[]], r: [number, number, MmEvent[]]) {
        return o[0] - r[0];
      }),
      this.map.length === 0)
    )
      return;
    let t = this.map.length,
      n: MmEvent[][] = [];
    while (t > 0)
      ((t -= 1),
        n.push(e.slice(this.map[t]![0] + this.map[t]![1]), this.map[t]![2]),
        (e.length = this.map[t]![0]));
    (n.push(e.slice()), (e.length = 0));
    let i = n.pop();
    while (i) {
      for (let o of i) e.push(o);
      i = n.pop();
    }
    this.map.length = 0;
  }
}
/** Q5n @263571 —— 缓冲登记（同址合并） */
function Q5n(e: e8e, t: number, n: number, i: MmEvent[]): void {
  let o = 0;
  if (n === 0 && i.length === 0) return;
  while (o < e.map.length) {
    if (e.map[o]![0] === t) {
      ((e.map[o]![1] += n), e.map[o]![2].push(...i));
      return;
    }
    o += 1;
  }
  e.map.push([t, n, i]);
}
/** S6t @263589 —— 表格对齐列解析（delimiterRow 标记扫描） */
function S6t(e: MmEvent[], t: number): Array<"left" | "right" | "center" | "none"> {
  let n = false,
    i: Array<"left" | "right" | "center" | "none"> = [];
  while (t < e.length) {
    let o = e[t]!;
    if (n) {
      if (o[0] === "enter") {
        if (o[1].type === "tableContent")
          i.push(e[t + 1]![1].type === "tableDelimiterMarker" ? "left" : "none");
      } else if (o[1].type === "tableContent") {
        if (e[t - 1]![1].type === "tableDelimiterMarker") {
          let r = i.length - 1;
          i[r] = i[r] === "left" ? "center" : "right";
        }
      } else if (o[1].type === "tableDelimiterRow") break;
    } else if (o[0] === "enter" && o[1].type === "tableDelimiterRow") n = true;
    t += 1;
  }
  return i;
}
/** t8e @263609 —— gfmTable micromark 扩展 */
function t8e(): MathMicromarkExtension {
  return { flow: { null: { name: "table", tokenize: J5n, resolveAll: ekn } } };
}
/** J5n @263613 —— 表格 flow 记号器（head/delimiterRow/body 行） */
function J5n(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this,
    o = 0,
    r = 0,
    s: boolean | undefined;
  return a;
  function a(R: number): unknown {
    let D = i.events.length - 1;
    while (D > -1) {
      let F = i.events[D]![1].type;
      if (F === "lineEnding" || F === "linePrefix") D--;
      else break;
    }
    let V = D > -1 ? i.events[D]![1].type : null,
      q = V === "tableHead" || V === "tableRow" ? S : l;
    if (q === S && i.parser.lazy[i.now().line]) return n(R);
    return q(R);
  }
  function l(R: number): unknown {
    return (e.enter("tableHead"), e.enter("tableRow"), c(R));
  }
  function c(R: number): unknown {
    if (R === 124) return d(R);
    return ((s = true), (r += 1), d(R));
  }
  function d(R: number): unknown {
    if (R === null) return n(R);
    if (mmEol(R)) {
      if (r > 1)
        return (
          (r = 0),
          ((i as { interrupt?: boolean }).interrupt = true),
          e.exit("tableRow"),
          e.enter("lineEnding"),
          e.consume(R),
          e.exit("lineEnding"),
          p
        );
      return n(R);
    }
    if (mmSpaceOrTab(R)) return mmFactorySpace(e, d, "whitespace")(R);
    if (((r += 1), s)) ((s = false), (o += 1));
    if (R === 124)
      return (
        e.enter("tableCellDivider"),
        e.consume(R),
        e.exit("tableCellDivider"),
        (s = true),
        d
      );
    return (e.enter("data"), u(R));
  }
  function u(R: number): unknown {
    if (R === null || R === 124 || pr(R)) return (e.exit("data"), d(R));
    return (e.consume(R), R === 92 ? h : u);
  }
  function h(R: number): unknown {
    if (R === 92 || R === 124) return (e.consume(R), u);
    return u(R);
  }
  function p(R: number): unknown {
    if (((i as { interrupt?: boolean }).interrupt = false), i.parser.lazy[i.now().line]) return n(R);
    if ((e.enter("tableDelimiterRow"), (s = false), mmSpaceOrTab(R)))
      return mmFactorySpace(
        e,
        f,
        "linePrefix",
        i.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4,
      )(R);
    return f(R);
  }
  function f(R: number): unknown {
    if (R === 45 || R === 58) return y(R);
    if (R === 124)
      return (
        (s = true),
        e.enter("tableCellDivider"),
        e.consume(R),
        e.exit("tableCellDivider"),
        g
      );
    return C(R);
  }
  function g(R: number): unknown {
    if (mmSpaceOrTab(R)) return mmFactorySpace(e, y, "whitespace")(R);
    return y(R);
  }
  function y(R: number): unknown {
    if (R === 58)
      return (
        (r += 1),
        (s = true),
        e.enter("tableDelimiterMarker"),
        e.consume(R),
        e.exit("tableDelimiterMarker"),
        b
      );
    if (R === 45) return ((r += 1), b(R));
    if (R === null || mmEol(R)) return w(R);
    return C(R);
  }
  function b(R: number): unknown {
    if (R === 45) return (e.enter("tableDelimiterFiller"), _(R));
    return C(R);
  }
  function _(R: number): unknown {
    if (R === 45) return (e.consume(R), _);
    if (R === 58)
      return (
        (s = true),
        e.exit("tableDelimiterFiller"),
        e.enter("tableDelimiterMarker"),
        e.consume(R),
        e.exit("tableDelimiterMarker"),
        x
      );
    return (e.exit("tableDelimiterFiller"), x(R));
  }
  function x(R: number): unknown {
    if (mmSpaceOrTab(R)) return mmFactorySpace(e, w, "whitespace")(R);
    return w(R);
  }
  function w(R: number): unknown {
    if (R === 124) return f(R);
    if (R === null || mmEol(R)) {
      if (!s || o !== r) return C(R);
      return (e.exit("tableDelimiterRow"), e.exit("tableHead"), t(R));
    }
    return C(R);
  }
  function C(R: number): unknown {
    return n(R);
  }
  function S(R: number): unknown {
    return (e.enter("tableRow"), E(R));
  }
  function E(R: number): unknown {
    if (R === 124)
      return (
        e.enter("tableCellDivider"),
        e.consume(R),
        e.exit("tableCellDivider"),
        E
      );
    if (R === null || mmEol(R)) return (e.exit("tableRow"), t(R));
    if (mmSpaceOrTab(R)) return mmFactorySpace(e, E, "whitespace")(R);
    return (e.enter("data"), I(R));
  }
  function I(R: number): unknown {
    if (R === null || R === 124 || pr(R)) return (e.exit("data"), E(R));
    return (e.consume(R), R === 92 ? L : I);
  }
  function L(R: number): unknown {
    if (R === 92 || R === 124) return (e.consume(R), I);
    return I(R);
  }
}
/** ekn @263771 —— 表格 resolveAll：单元格重切 + _align 写回 */
function ekn(e: MmEvent[], t: MmResolveContext): MmEvent[] {
  let n = -1,
    i = true,
    o = 0,
    r = [0, 0, 0, 0],
    s = [0, 0, 0, 0],
    a = false,
    l = 0,
    c: MmToken | undefined,
    d: MmToken | undefined,
    u: MmToken | undefined,
    h = new e8e();
  while (++n < e.length) {
    let p = e[n]!,
      f = p[1];
    if (p[0] === "enter") {
      if (f.type === "tableHead") {
        if (((a = false), l !== 0)) (k6t(h, t, l, c, d), (d = void 0), (l = 0));
        ((c = {
          type: "table",
          start: Object.assign({}, f.start),
          end: Object.assign({}, f.end),
        }),
          h.add(n, 0, [["enter", c, t]]));
      } else if (f.type === "tableRow" || f.type === "tableDelimiterRow") {
        if (
          ((i = true),
          (u = void 0),
          (r = [0, 0, 0, 0]),
          (s = [0, n + 1, 0, 0]),
          a)
        )
          ((a = false),
            (d = {
              type: "tableBody",
              start: Object.assign({}, f.start),
              end: Object.assign({}, f.end),
            }),
            h.add(n, 0, [["enter", d, t]]));
        o = f.type === "tableDelimiterRow" ? 2 : d ? 3 : 1;
      } else if (
        o &&
        (f.type === "data" ||
          f.type === "tableDelimiterMarker" ||
          f.type === "tableDelimiterFiller")
      ) {
        if (((i = false), s[2] === 0)) {
          if (r[1] !== 0)
            ((s[0] = s[1]!),
              (u = fre(h, t, r, o, void 0, u)),
              (r = [0, 0, 0, 0]));
          s[2] = n;
        }
      } else if (f.type === "tableCellDivider")
        if (i) i = false;
        else {
          if (r[1] !== 0) ((s[0] = s[1]!), (u = fre(h, t, r, o, void 0, u)));
          ((r = s), (s = [r[1]!, n, 0, 0]));
        }
    } else if (f.type === "tableHead") ((a = true), (l = n));
    else if (f.type === "tableRow" || f.type === "tableDelimiterRow") {
      if (((l = n), r[1] !== 0)) ((s[0] = s[1]!), (u = fre(h, t, r, o, n, u)));
      else if (s[1] !== 0) u = fre(h, t, s, o, n, u);
      o = 0;
    } else if (
      o &&
      (f.type === "data" ||
        f.type === "tableDelimiterMarker" ||
        f.type === "tableDelimiterFiller")
    )
      s[3] = n;
  }
  if (l !== 0) k6t(h, t, l, c, d);
  (h.consume(t.events), (n = -1));
  while (++n < t.events.length) {
    let p = t.events[n]!;
    if (p[0] === "enter" && p[1].type === "table")
      p[1]._align = S6t(t.events, n);
  }
  return e;
}
/** fre @263891 —— 单元格事件重写（header/delimiter/data） */
function fre(
  e: e8e,
  t: MmResolveContext,
  n: number[],
  i: number,
  o: number | undefined,
  r: MmToken | undefined,
): MmToken | undefined {
  let s = i === 1 ? "tableHeader" : i === 2 ? "tableDelimiter" : "tableData",
    a = "tableContent";
  if (n[0] !== 0)
    ((r!.end = Object.assign({}, BR(t.events, n[0]!))),
      e.add(n[0]!, 0, [["exit", r!, t]]));
  let l = BR(t.events, n[1]!);
  if (
    ((r = { type: s, start: Object.assign({}, l), end: Object.assign({}, l) }),
    e.add(n[1]!, 0, [["enter", r, t]]),
    n[2] !== 0)
  ) {
    let c = BR(t.events, n[2]!),
      d = BR(t.events, n[3]!),
      u = {
        type: "tableContent",
        start: Object.assign({}, c),
        end: Object.assign({}, d),
      };
    if ((e.add(n[2]!, 0, [["enter", u, t]]), i !== 2)) {
      let h = t.events[n[2]!]!,
        p = t.events[n[3]!]!;
      if (
        ((h[1].end = Object.assign({}, p[1].end)),
        (h[1].type = "chunkText"),
        ((h[1].contentType as string) = "text"),
        n[3]! > n[2]! + 1)
      ) {
        let f = n[2]! + 1,
          g = n[3]! - n[2]! - 1;
        e.add(f, g, []);
      }
    }
    e.add(n[3]! + 1, 0, [["exit", u, t]]);
  }
  if (o !== void 0)
    ((r!.end = Object.assign({}, BR(t.events, o))),
      e.add(o, 0, [["exit", r, t]]),
      (r = void 0));
  return r;
}
/** k6t @263928 —— 表/体收尾事件重写 */
function k6t(
  e: e8e,
  t: MmResolveContext,
  n: number,
  i: MmToken | undefined,
  o: MmToken | undefined,
): void {
  let r: MmEvent[] = [],
    s = BR(t.events, n);
  if (o) ((o.end = Object.assign({}, s)), r.push(["exit", o, t]));
  ((i!.end = Object.assign({}, s)), r.push(["exit", i!, t]), e.add(n + 1, 0, r));
}
/** BR @263937 —— 事件起止点 */
function BR(e: MmEvent[], t: number): MmPoint {
  let n = e[t]!,
    i = n[0] === "enter" ? "start" : "end";
  return n[1][i] as MmPoint;
}
/** @263946 —— tasklistCheck 构造与扩展 */
var tkn: MmConstruct = { name: "tasklistCheck", tokenize: nkn };
/** n8e @263905 —— gfmTaskListItem micromark 扩展 */
function n8e(): MathMicromarkExtension {
  return { text: { [91]: tkn } };
}
/** nkn @263947 —— [x]/[ ] 记号器（仅列表项首内容） */
function nkn(this: MmTokenizeSelf, e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  let i = this;
  return o;
  function o(l: number): unknown {
    if (i.previous !== null || !i._gfmTasklistFirstContentOfListItem)
      return n(l);
    return (
      e.enter("taskListCheck"),
      e.enter("taskListCheckMarker"),
      e.consume(l),
      e.exit("taskListCheckMarker"),
      r
    );
  }
  function r(l: number): unknown {
    if (pr(l))
      return (
        e.enter("taskListCheckValueUnchecked"),
        e.consume(l),
        e.exit("taskListCheckValueUnchecked"),
        s
      );
    if (l === 88 || l === 120)
      return (
        e.enter("taskListCheckValueChecked"),
        e.consume(l),
        e.exit("taskListCheckValueChecked"),
        s
      );
    return n(l);
  }
  function s(l: number): unknown {
    if (l === 93)
      return (
        e.enter("taskListCheckMarker"),
        e.consume(l),
        e.exit("taskListCheckMarker"),
        e.exit("taskListCheck"),
        a
      );
    return n(l);
  }
  function a(l: number): unknown {
    if (mmEol(l)) return t(l);
    if (mmSpaceOrTab(l)) return e.check({ tokenize: ikn }, t, n)(l);
    return n(l);
  }
}
/** ikn @263961 —— 空白后 EOF 探针（列表延续行） */
function ikn(e: MmEffects, t: MmStateFn, n: MmStateFn): MmStateFn {
  return mmFactorySpace(e, i, "whitespace");
  function i(o: number): unknown {
    return o === null ? n(o) : t(o);
  }
}

/** E6t @263962 —— micromark-extension-gfm 装配（combineExtensions） */
function E6t(e?: GfmOptions): MathMicromarkExtension {
  return Hoe([Y9e(), Q9e(), J9e(e), t8e(), n8e()]);
}

/* ================================================================== */
/* 【5c】mdast-util-gfm fromMarkdown（K9e 的 k9e/I9e/T9e/V9e/j9e 系列）  */
/* ================================================================== */

/** @262717 —— phrasing 常量（autolink unsafe 用） */
var w9e = "phrasing",
  C9e = ["autolink", "link", "image", "label"];
/** k9e @262951 —— gfmAutolinkLiteral fromMarkdown 扩展 */
function k9e(): MdFromExtension {
  return {
    transforms: [Y2n],
    enter: {
      literalAutolink: j2n,
      literalAutolinkEmail: S9e,
      literalAutolinkHttp: S9e,
      literalAutolinkWww: S9e,
    },
    exit: {
      literalAutolink: Z2n,
      literalAutolinkEmail: G2n,
      literalAutolinkHttp: q2n,
      literalAutolinkWww: K2n,
    },
  };
}
/** E9e @262963 —— autolink toMarkdown unsafe 模式（@/./: 防重解析） */
function E9e(): MdToExtension {
  return {
    unsafe: [
      {
        character: "@",
        before: "[+\\-.\\w]",
        after: "[\\-.\\w]",
        inConstruct: w9e,
        notInConstruct: C9e,
      },
      {
        character: ".",
        before: "[Ww]",
        after: "[\\-.\\w]",
        inConstruct: w9e,
        notInConstruct: C9e,
      },
      {
        character: ":",
        before: "[ps]",
        after: "\\/",
        inConstruct: w9e,
        notInConstruct: C9e,
      },
    ],
  };
}
/** j2n @262975 —— literalAutolink 入栈 link 节点 */
function j2n(this: MdFromCtx, e: MmToken): void {
  this.enter({ type: "link", title: null, url: "", children: [] }, e);
}
/** S9e @262979 —— email/http/www 委派 autolinkProtocol */
function S9e(this: MdFromCtx, e: MmToken): void {
  this.config.enter.autolinkProtocol.call(this, e);
}
/** q2n @262982 —— autolinkProtocol 出栈 */
function q2n(this: MdFromCtx, e: MmToken): void {
  this.config.exit.autolinkProtocol.call(this, e);
}
/** K2n @262985 —— www 链接补 http:// 前缀 */
function K2n(this: MdFromCtx, e: MmToken): void {
  this.config.exit.data.call(this, e);
  let t = this.stack[this.stack.length - 1];
  (ms(t.type === "link"),
    ((t as { url?: string }).url = "http://" + this.sliceSerialize(e)));
}
/** G2n @262991 —— autolinkEmail 出栈 */
function G2n(this: MdFromCtx, e: MmToken): void {
  this.config.exit.autolinkEmail.call(this, e);
}
/** Z2n @262994 —— literalAutolink 出栈 */
function Z2n(this: MdFromCtx, e: MmToken): void {
  this.exit(e);
}
/** Y2n @262998 —— 文本内 www/http/email 自动链接 transform */
function Y2n(this: MdFromCtx, e: MdNode): void {
  x9e(
    e,
    [
      [/(https?:\/\/|www(?=\.))([-.\w]+)([^ \t\r\n]*)/gi, X2n],
      [/(?<=^|\s|\p{P}|\p{S})([-.\w+]+)@([-\w]+(?:\.[-\w]+)+)/gu, Q2n],
    ],
    { ignore: ["link", "linkReference"] },
  );
}
/** X2n @263014 —— URL 匹配 → link 节点（尾标点外提） */
function X2n(e: string, t: string, n: string, i: string, o: FindReplaceState): MdNode | MdNode[] | boolean {
  let r = "";
  if (!H3t(o)) return false;
  if (/^w/i.test(t)) ((n = t + n), ((t = "") as string), (r = "http://"));
  if (!J2n(n)) return false;
  let s = e5n(n + i);
  if (!s[0]) return false;
  let a: MdNode = {
    type: "link",
    title: null,
    url: r + t + s[0],
    children: [{ type: "text", value: t + s[0] }],
  };
  if (s[1]) return [a, { type: "text", value: s[1] }];
  return a;
}
/** Q2n @263037 —— email 匹配 → mailto link */
function Q2n(e: string, t: string, n: string, i: FindReplaceState): MdNode | boolean {
  if (!H3t(i, true) || /[-\d_]$/.test(n)) return false;
  return {
    type: "link",
    title: null,
    url: "mailto:" + t + "@" + n,
    children: [{ type: "text", value: t + "@" + n }],
  };
}
/** J2n @263048 —— 域名合法性（两段起且末两段含字母数字） */
function J2n(e: string): boolean {
  let t = e.split(".");
  if (
    t.length < 2 ||
    (t[t.length - 1] !== "" &&
      (t[t.length - 1] !== undefined &&
      (/_/.test(t[t.length - 1]!) || !/[a-zA-Z\d]/.test(t[t.length - 1]!)))) ||
    (t[t.length - 2] !== "" &&
      (t[t.length - 2] !== undefined &&
      (/_/.test(t[t.length - 2]!) || !/[a-zA-Z\d]/.test(t[t.length - 2]!))))
  )
    return false;
  return true;
}
/** e5n @263062 —— 尾部标点外提（括号配对回退） */
function e5n(e: string): [string, string | undefined] {
  let t = /[!"&'),.:;<>?\]}]+$/.exec(e);
  if (!t) return [e, void 0];
  e = e.slice(0, t.index);
  let n = t[0],
    i = n.indexOf(")"),
    o = _9e(e, "("),
    r = _9e(e, ")");
  while (i !== -1 && o > r)
    ((e += n.slice(0, i + 1)), (n = n.slice(i + 1)), (i = n.indexOf(")")), r++);
  return [e, n];
}
/** H3t @263080 —— 匹配前边界（行首/空白/标点；email 另要求非 /） */
function H3t(e: FindReplaceState, t?: boolean): boolean {
  let n = e.input.charCodeAt(e.index - 1);
  return (e.index === 0 || Y_(n) || C7(n)) && (!t || n !== 47);
}
/** t5n @263089 —— footnoteCallString 缓冲 */
function t5n(this: MdFromCtx): void {
  this.buffer();
}
/** n5n @263092 —— footnoteReference 入栈 */
function n5n(this: MdFromCtx, e: MmToken): void {
  this.enter({ type: "footnoteReference", identifier: "", label: "" }, e);
}
/** i5n @263095 —— 定义 labelString 缓冲 */
function i5n(this: MdFromCtx): void {
  this.buffer();
}
/** o5n @263098 —— footnoteDefinition 入栈 */
function o5n(this: MdFromCtx, e: MmToken): void {
  this.enter(
    { type: "footnoteDefinition", identifier: "", label: "", children: [] },
    e,
  );
}
/** r5n @263103 —— 调用 identifier/label 回填 */
function r5n(this: MdFromCtx, e: MmToken): void {
  let t = this.resume(),
    n = this.stack[this.stack.length - 1];
  (ms(n.type === "footnoteReference"),
    ((n as { identifier?: string }).identifier = up(this.sliceSerialize(e)).toLowerCase()),
    ((n as { label?: string }).label = t));
}
/** s5n @263110 —— 调用出栈 */
function s5n(this: MdFromCtx, e: MmToken): void {
  this.exit(e);
}
/** a5n @263113 —— 定义 identifier/label 回填 */
function a5n(this: MdFromCtx, e: MmToken): void {
  let t = this.resume(),
    n = this.stack[this.stack.length - 1];
  (ms(n.type === "footnoteDefinition"),
    ((n as { identifier?: string }).identifier = up(this.sliceSerialize(e)).toLowerCase()),
    ((n as { label?: string }).label = t));
}
/** l5n @263120 —— 定义出栈 */
function l5n(this: MdFromCtx, e: MmToken): void {
  this.exit(e);
}
/** c5n @263123 —— footnoteReference peek（"["） */
function c5n(): string {
  return "[";
}
/** W3t @263126 —— footnoteReference 序列化 */
const W3t: ToMdHandler = function W3t(e, t, n, i): string {
  let o = n.createTracker(i),
    r = o.move("[^"),
    s = n.enter("footnoteReference"),
    a = n.enter("reference");
  return (
    (r += o.move(n.safe(n.associationId(e), { after: "]", before: r }))),
    a(),
    s(),
    (r += o.move("]")),
    r
  );
};
W3t.peek = c5n;
/** I9e @262955 —— gfmFootnote fromMarkdown 扩展 */
function I9e(): MdFromExtension {
  return {
    enter: {
      gfmFootnoteCallString: t5n,
      gfmFootnoteCall: n5n,
      gfmFootnoteDefinitionLabelString: i5n,
      gfmFootnoteDefinition: o5n,
    },
    exit: {
      gfmFootnoteCallString: r5n,
      gfmFootnoteCall: s5n,
      gfmFootnoteDefinitionLabelString: a5n,
      gfmFootnoteDefinition: l5n,
    },
  };
}
/** L9e @262957 —— footnote toMarkdown（firstLineBlank 缩进形态） */
function L9e(e?: GfmOptions): MdToExtension {
  let t = false;
  if (e && e.firstLineBlank) t = true;
  return {
    handlers: { footnoteDefinition: n, footnoteReference: W3t },
    unsafe: [
      { character: "[", inConstruct: ["label", "phrasing", "reference"] },
    ],
  };
  function n(i: MdNode, o: MdNode | undefined, r: ToMdState, s: TrackInfo): string {
    let a = r.createTracker(s),
      l = a.move("[^"),
      c = r.enter("footnoteDefinition"),
      d = r.enter("label");
    if (
      ((l += a.move(r.safe(r.associationId(i), { before: l, after: "]" }))),
      d(),
      (l += a.move("]:")),
      i.children && i.children.length > 0)
    )
      (a.shift(4),
        (l += a.move(
          (t
            ? "\n"
            : " ") +
            r.indentLines(r.containerFlow(i, a.current()), t ? U3t : d5n),
        )));
    return (c(), l);
  }
}
/** d5n @262923 —— 后续行缩进 */
function d5n(e: string, t: number, n: boolean): string {
  return t === 0 ? e : U3t(e, t, n);
}
/** U3t @262927 —— 4 空格缩进 */
function U3t(e: string, t: number, n: boolean): string {
  return (n ? "" : "    ") + e;
}
/** u5n @262931 —— delete unsafe 排除构造 */
var u5n = [
  "autolink",
  "destinationLiteral",
  "destinationRaw",
  "reference",
  "titleQuote",
  "titleApostrophe",
];
/** T9e @262921 —— gfmStrikethrough fromMarkdown 扩展 */
function T9e(): MdFromExtension {
  return {
    canContainEols: ["delete"],
    enter: { strikethrough: h5n },
    exit: { strikethrough: p5n },
  };
}
/** R9e @262924 —— delete toMarkdown */
function R9e(): MdToExtension {
  return {
    unsafe: [{ character: "~", inConstruct: "phrasing", notInConstruct: u5n }],
    handlers: { delete: V3t },
  };
}
/** h5n @262935 —— delete 入栈 */
function h5n(this: MdFromCtx, e: MmToken): void {
  this.enter({ type: "delete", children: [] }, e);
}
/** p5n @262938 —— delete 出栈 */
function p5n(this: MdFromCtx, e: MmToken): void {
  this.exit(e);
}
/** V3t @262941 —— delete 序列化（~~ 包裹） */
function V3t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = n.createTracker(i),
    r = n.enter("strikethrough"),
    s = o.move("~~");
  return (
    (s += n.containerPhrasing(e, { ...o.current(), before: s, after: "~" })),
    (s += o.move("~~")),
    r(),
    s
  );
}
V3t.peek = f5n;
/** f5n @262948 —— delete peek */
function f5n(): string {
  return "~";
}
/** I5n @262777 —— table 入栈（_align → align） */
function I5n(this: MdFromCtx, e: MmToken): void {
  let t = e._align;
  (ms(t, "expected `_align` on table"),
    this.enter(
      {
        type: "table",
        align: t!.map(function (n) {
          return n === "none" ? null : n;
        }),
        children: [],
      },
      e,
    ),
    (this.data.inTable = true));
}
/** L5n @262789 —— table 出栈 */
function L5n(this: MdFromCtx, e: MmToken): void {
  (this.exit(e), (this.data.inTable = void 0));
}
/** T5n @262793 —— tableRow 入栈 */
function T5n(this: MdFromCtx, e: MmToken): void {
  this.enter({ type: "tableRow", children: [] }, e);
}
/** U9e @262796 —— tableRow/Data/Header 出栈 */
function U9e(this: MdFromCtx, e: MmToken): void {
  this.exit(e);
}
/** f6t @262799 —— tableCell 入栈 */
function f6t(this: MdFromCtx, e: MmToken): void {
  this.enter({ type: "tableCell", children: [] }, e);
}
/** R5n @262802 —— codeText 回填（表格内剥 \| 转义） */
function R5n(this: MdFromCtx, e: MmToken): void {
  let t = this.resume();
  if (this.data.inTable) t = t.replace(/\\([\\|])/g, A5n);
  let n = this.stack[this.stack.length - 1];
  (ms(n.type === "inlineCode"),
    ((n as { value?: string }).value = t),
    this.exit(e));
}
/** A5n @262811 —— 转义还原回调 */
function A5n(e: string, t: string): string {
  return t === "|" ? t : e;
}
/** j9e @262880 —— gfmTaskListItem fromMarkdown 扩展 */
function j9e(): MdFromExtension {
  return {
    exit: {
      taskListCheckValueChecked: m6t,
      taskListCheckValueUnchecked: m6t,
      paragraph: D5n,
    },
  };
}
/** m6t @262900 —— checked 回填 */
function m6t(this: MdFromCtx, e: MmToken): void {
  let t = this.stack[this.stack.length - 2];
  (ms(t.type === "listItem"),
    ((t as { checked?: boolean }).checked = e.type === "taskListCheckValueChecked"));
}
/** D5n @262905 —— 任务列表段落首字符剥离 */
function D5n(this: MdFromCtx, e: MmToken): void {
  let t = this.stack[this.stack.length - 2];
  if (t && t.type === "listItem" && typeof (t as { checked?: unknown }).checked === "boolean") {
    let n = this.stack[this.stack.length - 1];
    ms(n.type === "paragraph");
    let i = n.children![0];
    if (i && i.type === "text") {
      let o = t.children!,
        r = -1,
        s: MdNode | undefined;
      while (++r < o.length) {
        let a = o[r]!;
        if (a.type === "paragraph") {
          s = a;
          break;
        }
      }
      if (s === n) {
        if (
          (((i as { value: string }).value = (i as { value: string }).value.slice(1)),
          (i as { value: string }).value.length === 0)
        )
          n.children!.shift();
        else if (
          n.position &&
          i.position &&
          typeof i.position.start.offset === "number"
        )
          (i.position.start.column++,
            i.position.start.offset++,
            (n.position.start = Object.assign({}, i.position.start)));
      }
    }
  }
  this.exit(e);
}
/** N5n @262894 —— 任务列表项序列化（前缀 "[x] " 移位） */
function N5n(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = e.children![0],
    r = typeof (e as { checked?: unknown }).checked === "boolean" && o && o.type === "paragraph",
    s = "[" + ((e as { checked?: boolean }).checked ? "x" : " ") + "] ",
    a = n.createTracker(i);
  if (r) a.move(s);
  let l = NH.listItem(e, t, n, { ...i, ...a.current() });
  if (r) l = l.replace(/^(?:[*+-]|\d+\.)([\r\n]| {1,3})/, c);
  return l;
  function c(d: string): string {
    return d + s;
  }
}
/** q9e @262897 —— taskListItem toMarkdown */
function q9e(): MdToExtension {
  return {
    unsafe: [{ atBreak: true, character: "-", after: "[:|-]" }],
    handlers: { listItem: N5n },
  };
}
/** K9e @262951 —— mdast-util-gfm fromMarkdown 装配 */
function K9e(): MdFromExtension[] {
  return [k9e(), I9e(), T9e(), V9e(), j9e()];
}

/* ================================================================== */
/* 【5d】mdast-util-to-markdown 默认 handler 表（NH @262748 + j3t 表格） */
/* ================================================================== */

/** TrackInfo —— tracker 初始前后文（before/after 可选：原体多处
 *  { after, before, ...tracker.current() } 以后置 spread 覆写为意图行为） */
interface TrackInfo { before?: string; after?: string; [k: string]: unknown }
/** Tracker —— 序列化位置追踪（move/shift/current） */
interface Tracker {
  move(text: string): string;
  shift(width: number): void;
  current(): TrackInfo;
}
/** MdToOptions —— remark-stringify 选项子集 */
interface MdToOptions {
  [k: string]: unknown;
  bullet?: string;
  bulletOther?: string;
  bulletOrdered?: string;
  rule?: string;
  ruleRepetition?: number;
  ruleSpaces?: boolean;
  fences?: boolean;
  fence?: string;
  quote?: string;
  strong?: string;
  emphasis?: string;
  closeAtx?: boolean;
  setext?: boolean;
  listItemIndent?: string;
  resourceLink?: boolean;
  incrementListMarker?: boolean;
  tableCellPadding?: boolean;
  tablePipeAlign?: boolean;
  stringLength?: (value: string) => number;
}
/** ToUnsafePattern —— 逃生模式（character/atBreak/before/after/inConstruct） */
interface ToUnsafePattern {
  character?: string;
  before?: string;
  after?: string;
  inConstruct?: string | string[];
  notInConstruct?: string | string[];
  atBreak?: boolean;
}
/** ToMdHandler —— 序列化 handler（可挂 peek） */
type ToMdHandler = {
  (node: MdNode, parent: MdNode | undefined, state: ToMdState, info: TrackInfo): string;
  peek?: (node: MdNode, parent: MdNode | undefined, state: ToMdState) => string;
};
/** ToMdState —— mdast-util-to-markdown 序列化上下文（bundle 内 state 工厂
 *  被 tree-shake，仅 handler 引用的方法面在此声明） */
interface ToMdState {
  options: MdToOptions;
  stack: string[];
  indexStack: number[];
  unsafe: ToUnsafePattern[];
  enter(name: string): () => void;
  exit(name?: string): void;
  createTracker(info?: TrackInfo): Tracker;
  safe(value: string | null | undefined, config?: { before?: string; after?: string; encode?: string[] }): string;
  associationId(node: MdNode): string;
  containerPhrasing(node: MdNode, info: TrackInfo): string;
  containerFlow(node: MdNode, info: TrackInfo): string;
  indentLines(value: string, map: (line: string, index: number, long: boolean) => string): string;
  compilePattern(pattern: ToUnsafePattern): RegExp;
  bulletCurrent?: string;
  bulletLastUsed?: string;
  attentionEncodeSurroundingInfo?: { after: boolean; before: boolean };
}
type MdToExtension = {
  unsafe?: ToUnsafePattern[];
  handlers?: Record<string, ToMdHandler>;
};
/** G9e @262954 —— mdast-util-gfm toMarkdown 装配 */
function G9e(e?: GfmOptions): { extensions: MdToExtension[] } {
  return { extensions: [E9e(), L9e(e), R9e(), $9e(e), q9e()] };
}
/** m5n @261968 —— 默认 stringLength */
function m5n(e: string): number {
  return e.length;
}
/** g5n @262047 —— 单元格字符串化 */
function g5n(e: unknown): string {
  return e === null || e === void 0 ? "" : String(e);
}
/** $3t @262050 —— 对齐值归一（l/c/r/未知） */
function $3t(e: string | null | undefined): 0 | 99 | 108 | 114 {
  let t = typeof e === "string" ? e.codePointAt(0) : 0;
  return t === 67 || t === 99
    ? 99
    : t === 76 || t === 108
      ? 108
      : t === 82 || t === 114
        ? 114
        : 0;
}
/** j3t @261971 —— markdown-table 序列化（alignDelimiters/padding 开关） */
function j3t(
  e: string[][],
  t?: {
    align?: (string | null)[];
    stringLength?: (value: string) => number;
    alignDelimiters?: boolean;
    padding?: boolean;
    delimiterStart?: boolean;
    delimiterEnd?: boolean;
  },
): string {
  let n = t || {},
    i = (n.align || []).concat(),
    o = n.stringLength || m5n,
    r: number[] = [],
    s: string[][] = [],
    a: number[][] = [],
    l: number[] = [],
    c = 0,
    d = -1;
  while (++d < e.length) {
    let g: string[] = [],
      y: number[] = [],
      b = -1;
    if (e[d]!.length > c) c = e[d]!.length;
    while (++b < e[d]!.length) {
      let _ = g5n(e[d]![b]);
      if (n.alignDelimiters !== false) {
        let x = o(_);
        if (((y[b] = x), l[b] === void 0 || x > l[b]!)) l[b] = x;
      }
      g.push(_);
    }
    ((s[d] = g), (a[d] = y));
  }
  let u = -1;
  if (typeof i === "object" && "length" in i) while (++u < c) r[u] = $3t(i[u]);
  else {
    let g = $3t(i as unknown as string);
    while (++u < c) r[u] = g;
  }
  u = -1;
  let h: string[] = [],
    p: number[] = [];
  while (++u < c) {
    let g = r[u]!,
      y = "",
      b = "";
    if (g === 99) ((y = ":"), (b = ":"));
    else if (g === 108) y = ":";
    else if (g === 114) b = ":";
    let _ =
        n.alignDelimiters === false ? 1 : Math.max(1, l[u]! - y.length - b.length),
      x = y + "-".repeat(_) + b;
    if (n.alignDelimiters !== false) {
      if (((_ = y.length + _ + b.length), _ > l[u]!)) l[u] = _;
      p[u] = _;
    }
    h[u] = x;
  }
  (s.splice(1, 0, h), a.splice(1, 0, p), (d = -1));
  let f: string[] = [];
  while (++d < s.length) {
    let g = s[d]!,
      y = a[d]!;
    u = -1;
    let b: string[] = [];
    while (++u < c) {
      let _ = g[u] || "",
        x = "",
        w = "";
      if (n.alignDelimiters !== false) {
        let C = l[u]! - (y[u] || 0),
          S = r[u]!;
        if (S === 114) x = " ".repeat(C);
        else if (S === 99)
          if (C % 2)
            ((x = " ".repeat(C / 2 + 0.5)), (w = " ".repeat(C / 2 - 0.5)));
          else ((x = " ".repeat(C / 2)), (w = x));
        else w = " ".repeat(C);
      }
      if (n.delimiterStart !== false && !u) b.push("|");
      if (
        n.padding !== false &&
        !(n.alignDelimiters === false && _ === "") &&
        (n.delimiterStart !== false || u)
      )
        b.push(" ");
      if (n.alignDelimiters !== false) b.push(x);
      if ((b.push(_), n.alignDelimiters !== false)) b.push(w);
      if (n.padding !== false) b.push(" ");
      if (n.delimiterEnd !== false || u !== c - 1) b.push("|");
    }
    f.push(n.delimiterEnd === false ? b.join("").replace(/ +$/, "") : b.join(""));
  }
  return f.join("\n");
}
/** $9e @262816 —— 表格 toMarkdown（unsafe + table/tableRow/tableCell/inlineCode） */
function $9e(e?: GfmOptions): MdToExtension {
  let t = e || ({} as GfmOptions),
    { tableCellPadding: n, tablePipeAlign: i, stringLength: o } = t,
    r = n ? " " : "|";
  return {
    unsafe: [
      { character: "\r", inConstruct: "tableCell" },
      {
        character: "\n",
        inConstruct: "tableCell",
      },
      { atBreak: true, character: "|", after: "[\t :-]" },
      { character: "|", inConstruct: "tableCell" },
      { atBreak: true, character: ":", after: "-" },
      { atBreak: true, character: "-", after: "[:|-]" },
    ],
    handlers: { inlineCode: h, table: s, tableCell: l, tableRow: a },
  };
  function s(p: MdNode, f: MdNode | undefined, g: ToMdState, y: TrackInfo): string {
    return c(d(p, g, y), (p as { align?: (string | null)[] }).align);
  }
  function a(p: MdNode, f: MdNode | undefined, g: ToMdState, y: TrackInfo): string {
    let b = u(p, g, y),
      _ = c([b]);
    return _.slice(
      0,
      _.indexOf("\n"),
    );
  }
  function l(p: MdNode, f: MdNode | undefined, g: ToMdState, y: TrackInfo): string {
    let b = g.enter("tableCell"),
      _ = g.enter("phrasing"),
      x = g.containerPhrasing(p, { ...y, before: r, after: r });
    return (_(), b(), x);
  }
  function c(p: string[][], f?: (string | null)[] | undefined): string {
    return j3t(p, {
      align: f,
      alignDelimiters: i,
      padding: n,
      stringLength: o,
    });
  }
  function d(p: MdNode, f: ToMdState, g: TrackInfo): string[][] {
    let y = p.children!,
      b = -1,
      _ : string[][] = [],
      x = f.enter("table");
    while (++b < y.length) _[b] = u(y[b]!, f, g);
    return (x(), _);
  }
  function u(p: MdNode, f: ToMdState, g: TrackInfo): string[] {
    let y = p.children!,
      b = -1,
      _ : string[] = [],
      x = f.enter("tableRow");
    while (++b < y.length) _[b] = l(y[b]!, p, f, g);
    return (x(), _);
  }
  function h(p: MdNode, f: MdNode | undefined, g: ToMdState): string {
    let y = NH.inlineCode(p, f, g, { before: "", after: "" });
    if (g.stack.includes("tableCell")) y = y.replace(/\|/g, "\\$&");
    return y;
  }
}
/** q3t @262072 —— blockquote 序列化 */
function q3t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = n.enter("blockquote"),
    r = n.createTracker(i);
  (r.move("> "), r.shift(2));
  let s = n.indentLines(n.containerFlow(e, r.current()), b5n);
  return (o(), s);
}
/** b5n @262078 —— blockquote 行前缀 */
function b5n(e: string, t: number, n: boolean): string {
  return ">" + (n ? "" : " ") + e;
}
/** G3t @262083 —— patternInScope（stack 命中 inConstruct 且不中 notInConstruct） */
function G3t(e: string[], t: ToUnsafePattern): boolean {
  return K3t(e, t.inConstruct, true) && !K3t(e, t.notInConstruct, false);
}
/** K3t @262088 —— 构造名集合命中 */
function K3t(e: string[], t: string | string[] | undefined, n: boolean): boolean {
  if (typeof t === "string") t = [t];
  if (!t || t.length === 0) return n;
  let i = -1;
  while (++i < t.length) if (e.includes(t[i]!)) return true;
  return false;
}
/** A9e @262092 —— hardBreak 序列化（反斜杠换行 / 尾空格） */
function A9e(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = -1;
  while (++o < n.unsafe.length)
    if (
      n.unsafe[o]!.character ===
        "\n" &&
      G3t(n.stack, n.unsafe[o]!)
    )
      return /[ \t]/.test(i.before!) ? "" : " ";
  return "\\\n";
}
/** Z3t @262102 —— 最长重复子串（fence 加长用） */
function Z3t(e: string, t: string): number {
  let n = String(e),
    i = n.indexOf(t),
    o = i,
    r = 0,
    s = 0;
  if (typeof t !== "string") throw TypeError("Expected substring");
  while (i !== -1) {
    if (i === o) {
      if (++r > s) s = r;
    } else r = 1;
    ((o = i + t.length), (i = n.indexOf(t, o)));
  }
  return s;
}
/** Y3t @262118 —— 缩进代码块可行性 */
function Y3t(e: MdNode, t: ToMdState): boolean {
  return Boolean(
    t.options.fences === false &&
    e.value &&
    !e.lang &&
    /[^ \r\n]/.test(e.value) &&
    !/^[\t ]*(?:[\r\n]|$)|(?:^|[\r\n])[\t ]*$/.test(e.value),
  );
}
/** X3t @262125 —— fence 字符校验 */
function X3t(e: ToMdState): string {
  let t = e.options.fence || "`";
  if (t !== "`" && t !== "~")
    throw Error(
      "Cannot serialize code with `" +
        t +
        "` for `options.fence`, expected `` ` `` or `~`",
    );
  return t;
}
/** Q3t @262138 —— code 序列化（fenced/indented） */
function Q3t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = X3t(n),
    r = e.value || "",
    s = o === "`" ? "GraveAccent" : "Tilde";
  if (Y3t(e, n)) {
    let u = n.enter("codeIndented"),
      h = n.indentLines(r, v5n);
    return (u(), h);
  }
  let a = n.createTracker(i),
    l = o.repeat(Math.max(Z3t(r, o) + 1, 3)),
    c = n.enter("codeFenced"),
    d = a.move(l);
  if (e.lang) {
    let u = n.enter(`codeFencedLang${s}`);
    ((d += a.move(
      n.safe(e.lang, { before: d, after: " ", encode: ["`"], ...a.current() }),
    )),
      u());
  }
  if (e.lang && e.meta) {
    let u = n.enter(`codeFencedMeta${s}`);
    ((d += a.move(" ")),
      (d += a.move(
        n.safe(e.meta, {
          before: d,
          after: "\n",
          encode: ["`"],
          ...a.current(),
        }),
      )),
      u());
  }
  if (
    ((d += a.move("\n")),
    r)
  )
    d += a.move(
      r +
        "\n",
    );
  return ((d += a.move(l)), c(), d);
}
/** v5n @262165 —— 缩进代码行前缀 */
function v5n(e: string, t: number, n: boolean): string {
  return (n ? "" : "    ") + e;
}
/** PR @262168 —— title 引号校验 */
function PR(e: ToMdState): string {
  let t = e.options.quote || '"';
  if (t !== '"' && t !== "'")
    throw Error(
      "Cannot serialize title with `" +
        t +
        "` for `options.quote`, expected `\"`, or `'`",
    );
  return t;
}
/** J3t @262179 —— definition 序列化 */
function J3t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = PR(n),
    r = o === '"' ? "Quote" : "Apostrophe",
    s = n.enter("definition"),
    a = n.enter("label"),
    l = n.createTracker(i),
    c = l.move("[");
  if (
    ((c += l.move(
      n.safe(n.associationId(e), { before: c, after: "]", ...l.current() }),
    )),
    (c += l.move("]: ")),
    a(),
    !e.url || /[\0- \u007F]/.test(e.url as string))
  )
    ((a = n.enter("destinationLiteral")),
      (c += l.move("<")),
      (c += l.move(n.safe(e.url, { before: c, after: ">", ...l.current() }))),
      (c += l.move(">")));
  else
    ((a = n.enter("destinationRaw")),
      (c += l.move(
        n.safe(e.url, {
          before: c,
          after: e.title
            ? " "
            : "\n",
          ...l.current(),
        }),
      )));
  if ((a(), e.title))
    ((a = n.enter(`title${r}`)),
      (c += l.move(" " + o)),
      (c += l.move(n.safe(e.title, { before: c, after: o, ...l.current() }))),
      (c += l.move(o)),
      a());
  return (s(), c);
}
/** e6t @262216 —— emphasis 字符校验 */
function e6t(e: ToMdState): string {
  let t = e.options.emphasis || "*";
  if (t !== "*" && t !== "_")
    throw Error(
      "Cannot serialize emphasis with `" +
        t +
        "` for `options.emphasis`, expected `*`, or `_`",
    );
  return t;
}
/** I5 @262224 —— 字符 → 实体编码 */
function I5(e: number): string {
  return "&#x" + e.toString(16).toUpperCase() + ";";
}
/** OR @262227 —— emphasis 邻接编码判定（Pw 两侧） */
function OR(e: number | undefined, t: number | undefined, n: string): { inside: boolean; outside: boolean } {
  let i = Pw(e as number),
    o = Pw(t as number);
  if (i === void 0)
    return o === void 0
      ? n === "_"
        ? { inside: true, outside: true }
        : { inside: false, outside: false }
      : o === 1
        ? { inside: true, outside: true }
        : { inside: false, outside: true };
  if (i === 1)
    return o === void 0
      ? { inside: false, outside: false }
      : o === 1
        ? { inside: true, outside: true }
        : { inside: false, outside: false };
  return o === void 0
    ? { inside: false, outside: false }
    : o === 1
      ? { inside: true, outside: false }
      : { inside: false, outside: false };
}
/** D9e @262273 —— emphasis 序列化 */
function D9e(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = e6t(n),
    r = n.enter("emphasis"),
    s = n.createTracker(i),
    a = s.move(o),
    l = s.move(n.containerPhrasing(e, { after: o, before: a, ...s.current() })),
    c = l.charCodeAt(0),
    d = OR(i.before!.charCodeAt(i.before!.length - 1), c, o);
  if (d.inside) l = I5(c) + l.slice(1);
  let u = l.charCodeAt(l.length - 1),
    h = OR(i.after!.charCodeAt(0), u, o);
  if (h.inside) l = l.slice(0, -1) + I5(u);
  let p = s.move(o);
  return (
    r(),
    (n.attentionEncodeSurroundingInfo = {
      after: h.outside,
      before: d.outside,
    }),
    a + l + p
  );
}
D9e.peek = _5n;
/** _5n @262294 —— emphasis peek */
function _5n(e: MdNode, t: MdNode | undefined, n: ToMdState): string {
  return n.options.emphasis || "*";
}
/** t6t @262299 —— setext 标题可行性（depth<3 且 setext 或含换行） */
function t6t(e: MdNode, t: ToMdState): boolean {
  let n = false;
  return (
    T7(e, function (i: MdNode) {
      if (("value" in i && /\r?\n|\r/.test(i.value!)) || i.type === "break")
        return ((n = true), L7);
    }),
    Boolean((!e.depth || e.depth < 3) && x7(e) && (t.options.setext || n))
  );
}
/** n6t @262310 —— heading 序列化（atx/setext） */
function n6t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = Math.max(Math.min(6, e.depth || 1), 1),
    r = n.createTracker(i);
  if (t6t(e, n)) {
    let d = n.enter("headingSetext"),
      u = n.enter("phrasing"),
      h = n.containerPhrasing(e, {
        ...r.current(),
        before: "\n",
        after: "\n",
      });
    return (
      u(),
      d(),
      h +
        "\n" +
        (o === 1 ? "=" : "-").repeat(
          h.length -
            (Math.max(
              h.lastIndexOf("\r"),
              h.lastIndexOf("\n"),
            ) +
              1),
        )
    );
  }
  let s = "#".repeat(o),
    a = n.enter("headingAtx"),
    l = n.enter("phrasing");
  r.move(s + " ");
  let c = n.containerPhrasing(e, {
    before: "# ",
    after: "\n",
    ...r.current(),
  });
  if (/^[\t ]/.test(c)) c = I5(c.charCodeAt(0)) + c.slice(1);
  if (((c = c ? s + " " + c : s), n.options.closeAtx)) c += " " + s;
  return (l(), a(), c);
}
/** N9e @262353 —— html 直出 */
function N9e(e: MdNode): string {
  return e.value || "";
}
N9e.peek = y5n;
/** y5n @262357 —— html peek */
function y5n(): string {
  return "<";
}
/** M9e @262360 —— image 序列化 */
function M9e(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = PR(n),
    r = o === '"' ? "Quote" : "Apostrophe",
    s = n.enter("image"),
    a = n.enter("label"),
    l = n.createTracker(i),
    c = l.move("![");
  if (
    ((c += l.move(n.safe(e.alt, { before: c, after: "]", ...l.current() }))),
    (c += l.move("](")),
    a(),
    (!e.url && e.title) || /[\0- \u007F]/.test(e.url as string))
  )
    ((a = n.enter("destinationLiteral")),
      (c += l.move("<")),
      (c += l.move(n.safe(e.url, { before: c, after: ">", ...l.current() }))),
      (c += l.move(">")));
  else
    ((a = n.enter("destinationRaw")),
      (c += l.move(
        n.safe(e.url, {
          before: c,
          after: e.title ? " " : ")",
          ...l.current(),
        }),
      )));
  if ((a(), e.title))
    ((a = n.enter(`title${r}`)),
      (c += l.move(" " + o)),
      (c += l.move(n.safe(e.title, { before: c, after: o, ...l.current() }))),
      (c += l.move(o)),
      a());
  return ((c += l.move(")")), s(), c);
}
M9e.peek = x5n;
/** x5n @262394 —— image peek */
function x5n(): string {
  return "!";
}
/** P9e @262397 —— imageReference 序列化 */
function P9e(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = (e as { referenceType?: string }).referenceType,
    r = n.enter("imageReference"),
    s = n.enter("label"),
    a = n.createTracker(i),
    l = a.move("!["),
    c = n.safe(e.alt, { before: l, after: "]", ...a.current() });
  ((l += a.move(c + "][")), s());
  let d = n.stack;
  ((n.stack = []), (s = n.enter("reference")));
  let u = n.safe(n.associationId(e), { before: l, after: "]", ...a.current() });
  if ((s(), (n.stack = d), r(), o === "full" || !c || c !== u))
    l += a.move(u + "]");
  else if (o === "shortcut") l = l.slice(0, -1);
  else l += a.move("]");
  return l;
}
P9e.peek = w5n;
/** w5n @262415 —— imageReference peek */
function w5n(): string {
  return "!";
}
/** O9e @262419 —— inlineCode 序列化（反引号加长 + atBreak 空格置换） */
function O9e(e: MdNode, t: MdNode | undefined, n: ToMdState): string {
  let i = e.value || "",
    o = "`",
    r = -1;
  while (new RegExp("(^|[^`])" + o + "([^`]|$)").test(i)) o += "`";
  if (
    /[^ \r\n]/.test(i) &&
    ((/^[ \r\n]/.test(i) && /[ \r\n]$/.test(i)) || /^`|`$/.test(i))
  )
    i = " " + i + " ";
  while (++r < n.unsafe.length) {
    let s = n.unsafe[r]!,
      a = n.compilePattern(s),
      l;
    if (!s.atBreak) continue;
    while ((l = a.exec(i))) {
      let c = l.index;
      if (i.charCodeAt(c) === 10 && i.charCodeAt(c - 1) === 13) c--;
      i = i.slice(0, c) + " " + i.slice(l.index + 1);
    }
  }
  return o + i + o;
}
O9e.peek = C5n;
/** C5n @262445 —— inlineCode peek */
function C5n(): string {
  return "`";
}
/** F9e @262448 —— autolink 可行性（纯 URL 文本） */
function F9e(e: MdNode, t: ToMdState): boolean {
  let n = x7(e);
  return Boolean(
    !t.options.resourceLink &&
    e.url &&
    !e.title &&
    e.children &&
    e.children.length === 1 &&
    e.children[0]!.type === "text" &&
    (n === e.url || "mailto:" + n === e.url) &&
    /^[a-z][a-z+.-]+:/i.test(e.url) &&
    !/[\0- <>\u007F]/.test(e.url),
  );
}
/** B9e @262460 —— link 序列化（autolink/inline） */
function B9e(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = PR(n),
    r = o === '"' ? "Quote" : "Apostrophe",
    s = n.createTracker(i),
    a,
    l;
  if (F9e(e, n)) {
    let d = n.stack;
    ((n.stack = []), (a = n.enter("autolink")));
    let u = s.move("<");
    return (
      (u += s.move(
        n.containerPhrasing(e, { before: u, after: ">", ...s.current() }),
      )),
      (u += s.move(">")),
      a(),
      (n.stack = d),
      u
    );
  }
  ((a = n.enter("link")), (l = n.enter("label")));
  let c = s.move("[");
  if (
    ((c += s.move(
      n.containerPhrasing(e, { before: c, after: "](", ...s.current() }),
    )),
    (c += s.move("](")),
    l(),
    (!e.url && e.title) || /[\0- \u007F]/.test(e.url as string))
  )
    ((l = n.enter("destinationLiteral")),
      (c += s.move("<")),
      (c += s.move(n.safe(e.url, { before: c, after: ">", ...s.current() }))),
      (c += s.move(">")));
  else
    ((l = n.enter("destinationRaw")),
      (c += s.move(
        n.safe(e.url, {
          before: c,
          after: e.title ? " " : ")",
          ...s.current(),
        }),
      )));
  if ((l(), e.title))
    ((l = n.enter(`title${r}`)),
      (c += s.move(" " + o)),
      (c += s.move(n.safe(e.title, { before: c, after: o, ...s.current() }))),
      (c += s.move(o)),
      l());
  return ((c += s.move(")")), a(), c);
}
B9e.peek = S5n;
/** S5n @262513 —— link peek */
function S5n(e: MdNode, t: MdNode | undefined, n: ToMdState): string {
  return F9e(e, n) ? "<" : "[";
}
/** z9e @262515 —— linkReference 序列化 */
function z9e(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = (e as { referenceType?: string }).referenceType,
    r = n.enter("linkReference"),
    s = n.enter("label"),
    a = n.createTracker(i),
    l = a.move("["),
    c = n.containerPhrasing(e, { before: l, after: "]", ...a.current() });
  ((l += a.move(c + "][")), s());
  let d = n.stack;
  ((n.stack = []), (s = n.enter("reference")));
  let u = n.safe(n.associationId(e), { before: l, after: "]", ...a.current() });
  if ((s(), (n.stack = d), r(), o === "full" || !c || c !== u))
    l += a.move(u + "]");
  else if (o === "shortcut") l = l.slice(0, -1);
  else l += a.move("]");
  return l;
}
z9e.peek = k5n;
/** k5n @262532 —— linkReference peek */
function k5n(): string {
  return "[";
}
/** FR @262535 —— bullet 字符校验 */
function FR(e: ToMdState): string {
  let t = e.options.bullet || "*";
  if (t !== "*" && t !== "+" && t !== "-")
    throw Error(
      "Cannot serialize items with `" +
        t +
        "` for `options.bullet`, expected `*`, `+`, or `-`",
    );
  return t;
}
/** i6t @262541 —— bulletOther 校验/推导 */
function i6t(e: ToMdState): string {
  let t = FR(e),
    n = e.options.bulletOther;
  if (!n) return t === "*" ? "-" : "*";
  if (n !== "*" && n !== "+" && n !== "-")
    throw Error(
      "Cannot serialize items with `" +
        n +
        "` for `options.bulletOther`, expected `*`, `+`, or `-`",
    );
  if (n === t)
    throw Error(
      "Expected `bullet` (`" +
        t +
        "`) and `bulletOther` (`" +
        n +
        "`) to be different",
    );
  return n;
}
/** o6t @262555 —— bulletOrdered 校验 */
function o6t(e: ToMdState): string {
  let t = e.options.bulletOrdered || ".";
  if (t !== "." && t !== ")")
    throw Error(
      "Cannot serialize items with `" +
        t +
        "` for `options.bulletOrdered`, expected `.` or `)`",
    );
  return t;
}
/** pre @262561 —— rule 字符校验（thematicBreak 用） */
function pre(e: ToMdState): string {
  let t = e.options.rule || "*";
  if (t !== "*" && t !== "-" && t !== "_")
    throw Error(
      "Cannot serialize rules with `" +
        t +
        "` for `options.rule`, expected `*`, `-`, or `_`",
    );
  return t;
}
/** r6t @262570 —— list 序列化（bullet 轮换 + 三层嵌套切换） */
function r6t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = n.enter("list"),
    r = n.bulletCurrent,
    s = e.ordered ? o6t(n) : FR(n),
    a = e.ordered ? (s === "." ? ")" : ".") : i6t(n),
    l = t && n.bulletLastUsed ? s === n.bulletLastUsed : false;
  if (!e.ordered) {
    let d = e.children ? e.children[0] : void 0;
    if (
      (s === "*" || s === "-") &&
      d &&
      (!d.children || !d.children[0]) &&
      n.stack[n.stack.length - 1] === "list" &&
      n.stack[n.stack.length - 2] === "listItem" &&
      n.stack[n.stack.length - 3] === "list" &&
      n.stack[n.stack.length - 4] === "listItem" &&
      n.indexStack[n.indexStack.length - 1] === 0 &&
      n.indexStack[n.indexStack.length - 2] === 0 &&
      n.indexStack[n.indexStack.length - 3] === 0
    )
      l = true;
    if (pre(n) === s && d) {
      let u = -1;
      while (++u < e.children!.length) {
        let h = e.children![u];
        if (
          h &&
          h.type === "listItem" &&
          h.children &&
          h.children[0] &&
          h.children[0]!.type === "thematicBreak"
        ) {
          l = true;
          break;
        }
      }
    }
  }
  if (l) s = a;
  n.bulletCurrent = s;
  let c = n.containerFlow(e, i);
  return ((n.bulletLastUsed = s), (n.bulletCurrent = r), o(), c);
}
/** s6t @262628 —— listItemIndent 校验 */
function s6t(e: ToMdState): string {
  let t = e.options.listItemIndent || "one";
  if (t !== "tab" && t !== "one" && t !== "mixed")
    throw Error(
      "Cannot serialize items with `" +
        t +
        "` for `options.listItemIndent`, expected `tab`, `one`, or `mixed`",
    );
  return t;
}
/** a6t @262640 —— listItem 序列化 */
function a6t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = s6t(n),
    r = n.bulletCurrent || FR(n);
  if (t && t.type === "list" && t.ordered)
    r =
      (typeof t.start === "number" && t.start > -1 ? t.start : 1) +
      (n.options.incrementListMarker === false ? 0 : t.children!.indexOf(e)) +
      r;
  let s = r.length + 1;
  if (
    o === "tab" ||
    (o === "mixed" && ((t && t.type === "list" && t.spread) || e.spread))
  )
    s = Math.ceil(s / 4) * 4;
  let a = n.createTracker(i);
  (a.move(r + " ".repeat(s - r.length)), a.shift(s));
  let l = n.enter("listItem"),
    c = n.indentLines(n.containerFlow(e, a.current()), d);
  return (l(), c);
  function d(u: string, h: number, p: boolean): string {
    if (h) return (p ? "" : " ".repeat(s)) + u;
    return (p ? r : r + " ".repeat(s - r.length)) + u;
  }
}
/** l6t @262664 —— paragraph 序列化 */
function l6t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = n.enter("paragraph"),
    r = n.enter("phrasing"),
    s = n.containerPhrasing(e, i);
  return (r(), o(), s);
}
/** H9e @262674 —— root 可 phrasing 子节点测试集 */
var H9e = E5([
  "break",
  "delete",
  "emphasis",
  "footnote",
  "footnoteReference",
  "image",
  "imageReference",
  "inlineCode",
  "inlineMath",
  "link",
  "linkReference",
  "mdxJsxTextElement",
  "mdxTextExpression",
  "strong",
  "text",
  "textDirective",
]);
/** c6t @262683 —— root 序列化（phrasing → containerPhrasing） */
function c6t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  return (
    e.children!.some(function (s: MdNode) {
      return H9e(s);
    })
      ? n.containerPhrasing
      : n.containerFlow
  ).call(n, e, i);
}
/** d6t @262692 —— strong 字符校验 */
function d6t(e: ToMdState): string {
  let t = e.options.strong || "*";
  if (t !== "*" && t !== "_")
    throw Error(
      "Cannot serialize strong with `" +
        t +
        "` for `options.strong`, expected `*`, or `_`",
    );
  return t;
}
/** W9e @262698 —— strong 序列化 */
function W9e(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  let o = d6t(n),
    r = n.enter("strong"),
    s = n.createTracker(i),
    a = s.move(o + o),
    l = s.move(n.containerPhrasing(e, { after: o, before: a, ...s.current() })),
    c = l.charCodeAt(0),
    d = OR(i.before!.charCodeAt(i.before!.length - 1), c, o);
  if (d.inside) l = I5(c) + l.slice(1);
  let u = l.charCodeAt(l.length - 1),
    h = OR(i.after!.charCodeAt(0), u, o);
  if (h.inside) l = l.slice(0, -1) + I5(u);
  let p = s.move(o + o);
  return (
    r(),
    (n.attentionEncodeSurroundingInfo = {
      after: h.outside,
      before: d.outside,
    }),
    a + l + p
  );
}
W9e.peek = E5n;
/** E5n @262721 —— strong peek */
function E5n(e: MdNode, t: MdNode | undefined, n: ToMdState): string {
  return n.options.strong || "*";
}
/** u6t @262724 —— text 直出（safe） */
function u6t(e: MdNode, t: MdNode | undefined, n: ToMdState, i: TrackInfo): string {
  return n.safe(e.value, i);
}
/** h6t @262729 —— ruleRepetition 校验 */
function h6t(e: ToMdState): number {
  let t = e.options.ruleRepetition || 3;
  if (t < 3)
    throw Error(
      "Cannot serialize rules with repetition `" +
        t +
        "` for `options.ruleRepetition`, expected `3` or more",
    );
  return t;
}
/** p6t @262736 —— thematicBreak 序列化 */
function p6t(e: MdNode, t: MdNode | undefined, n: ToMdState): string {
  let i = (pre(n) + (n.options.ruleSpaces ? " " : "")).repeat(h6t(n));
  return n.options.ruleSpaces ? i.slice(0, -1) : i;
}
/** NH @262748 —— mdast-util-to-markdown 默认 handler 表 */
var NH: Record<string, ToMdHandler> = {
  blockquote: q3t,
  break: A9e,
  code: Q3t,
  definition: J3t,
  emphasis: D9e,
  hardBreak: A9e,
  heading: n6t,
  html: N9e,
  image: M9e,
  imageReference: P9e,
  inlineCode: O9e,
  link: B9e,
  linkReference: z9e,
  list: r6t,
  listItem: a6t,
  paragraph: l6t,
  root: c6t,
  strong: W9e,
  text: u6t,
  thematicBreak: p6t,
};
/** V9e @262770 —— gfmTable fromMarkdown 扩展 */
function V9e(): MdFromExtension {
  return {
    enter: { table: I5n, tableData: f6t, tableHeader: f6t, tableRow: T5n },
    exit: {
      codeText: R5n,
      table: L5n,
      tableData: U9e,
      tableHeader: U9e,
      tableRow: U9e,
    },
  };
}

/** A7 @263966 —— remark-gfm（原体；E6t/K9e/G9e 扩展工厂全量还原于【5a-5d】） */
function A7(this: { data(): Record<string, unknown[]> }, e?: unknown): void {
  let t = this,
    n = e || okn,
    i = t.data(),
    o = i.micromarkExtensions || (i.micromarkExtensions = []),
    r = i.fromMarkdownExtensions || (i.fromMarkdownExtensions = []),
    s = i.toMarkdownExtensions || (i.toMarkdownExtensions = []);
  (o.push(E6t(n as GfmOptions)), r.push(K9e()), s.push(G9e(n as GfmOptions)));
}

/** @264058-264061 */
var rkn = /^(?:file:\/\/\/)?[a-z]:\\/i,
  r8e = /\\([!-/:-@[-`{-~])/g,
  o8e = /[ \t]*(?:\r?\n[ \t]*)?/y,
  skn = /\\[\\)\]}>]/;

/** I6t @264062 —— windows 反斜杠文件路径链接重写（remark transformer） */
function I6t(): (e: MdNode, t: { value: string }) => void {
  return (e, t) => {
    if (typeof t.value === "string") L6t(e, t.value);
  };
}
/** @264067 */
function L6t(e: MdNode, t: string): void {
  if (e.type === "link" || e.type === "definition") {
    let n = akn(e, t);
    if (n !== null) e.url = n.replace(/\\/g, "/");
  }
  for (let n of e.children ?? []) L6t(n, t);
}
/** @264074 */
function akn(e: MdNode, t: string): string | null {
  let n = e.position?.start.offset,
    i = e.position?.end.offset;
  if (e.url === void 0 || n === void 0 || i === void 0) return null;
  let o = t.slice(n, i),
    r = lkn(e, o, n),
    s = e.type === "link" ? "](" : "]:";
  if (r === null || !o.startsWith(s, r)) return null;
  ((o8e.lastIndex = r + s.length), o8e.exec(o));
  let a = ckn(o, o8e.lastIndex);
  if (
    a === null ||
    !rkn.test(a) ||
    skn.test(a) ||
    a.replace(r8e, "$1") !== e.url
  )
    return null;
  return a;
}
/** @264093 */
function lkn(e: MdNode, t: string, n: number): number | null {
  if (e.type === "link") {
    let i = e.children?.at(-1)?.position?.end.offset,
      o = i === void 0 ? 1 : i - n;
    return t[o] === "]" ? o : null;
  }
  for (let i = 1; i < t.length; i++)
    if (t[i] === "\\") i++;
    else if (t[i] === "]") return i;
  return null;
}
/** @264104 */
function ckn(e: string, t: number): string | null {
  if (e[t] === "<") {
    let o = e.indexOf(">", t + 1);
    return o === -1 ? null : e.slice(t + 1, o);
  }
  let n = 0,
    i = t;
  while (i < e.length) {
    let o = e[i];
    if (/[\x00-\x20\x7f]/.test(o)) break;
    if (o === "(") n++;
    else if (o === ")") {
      if (n === 0) break;
      n--;
    }
    i++;
  }
  return i === t ? null : e.slice(t, i);
}

/** @266298 —— 链接插件集：live+windows 才启用 windows 插件与 urlTransform */
var d7n = [A7],
  u7n = [A7, I6t];
/** h7n @266300 */
function h7n(e: LinksMode, t: string | undefined): { remarkPlugins: unknown[]; urlTransform: UrlTransform | undefined } {
  return e === "live" && t === "windows"
    ? { remarkPlugins: u7n, urlTransform: w7n }
    : { remarkPlugins: d7n, urlTransform: void 0 };
}

/* ================================================================== */
/* 【6】urlTransform（w7n / hre / vH）                                  */
/* ================================================================== */

/** @261472 */
var H2n = /^(https?|ircs?|mailto|xmpp)$/i;

/** hre @261593 —— react-markdown defaultUrlTransform：协议白名单外 → "" */
function hre(e: string): string {
  let t = e.indexOf(":"),
    n = e.indexOf("?"),
    i = e.indexOf("#"),
    o = e.indexOf("/");
  if (
    t === -1 ||
    (o !== -1 && t > o) ||
    (n !== -1 && t > n) ||
    (i !== -1 && t > i) ||
    H2n.test(e.slice(0, t))
  )
    return e;
  return "";
}

/** w7n @266469 —— windows live：href 是文件链接时原样保留，否则默认过滤 */
function w7n(e: string, t: string): string {
  if (t === "href" && D8e(e) !== null) return e;
  return hre(e);
}

/** vH @256233 —— DH 访问器中做 urlTransform 的 URL 属性表（null=任意标签）*/
var vH: Record<string, readonly string[] | null> = {
  action: ["form"],
  cite: ["blockquote", "del", "ins", "q"],
  data: ["object"],
  formAction: ["button", "input"],
  href: ["a", "area", "base", "link"],
  icon: ["menuitem"],
  itemId: null,
  manifest: ["html"],
  ping: ["a", "area"],
  poster: ["video"],
  src: [
    "audio",
    "embed",
    "iframe",
    "img",
    "input",
    "script",
    "source",
    "track",
    "video",
  ],
  srcdoc: ["iframe"],
};

/* ================================================================== */
/* 【7】components：code/heading/textLink/codeBlockWrapper/math span    */
/* ================================================================== */

/** m7n @266311 —— isCodeColored ? g7n : bEt */
function m7n(e: boolean): ComponentType<{ className?: string; children?: ReactNode }> {
  return e ? g7n : bEt;
}
/** g7n @266314 —— 有 className 且纯文本 → monaco 着色 */
function g7n({ children: e, className: t }: { children?: ReactNode; className?: string }) {
  return t && typeof e === "string"
    ? m(pEt, { className: t, source: e })
    : m(bEt, { className: t, children: e });
}
/** bEt @266319 —— 无 className：★Insight 头 / ── 分隔线 / 普通 code */
function bEt({ children: e, className: t }: { children?: ReactNode; className?: string }) {
  if (t) return m("code", { className: t, children: e });
  let n = String(e);
  if (n.includes("★") && n.includes("Insight"))
    return m("code", { className: ay.insightHeader, children: e });
  if (/^─{20,}$/.test(n.trim()))
    return m("code", { className: ay.insightFooter, children: e });
  return m("code", { children: e });
}
/** b7n @266328 —— h1-h6 aria-level 覆盖 */
var b7n: Record<string, ComponentType<{ children?: ReactNode }>> = {
  h1: ({ children: e }) => m("h1", { "aria-level": 4, children: e }),
  h2: ({ children: e }) => m("h2", { "aria-level": 5, children: e }),
  h3: ({ children: e }) => m("h3", { "aria-level": 6, children: e }),
  h4: ({ children: e }) => m("h4", { "aria-level": 6, children: e }),
  h5: ({ children: e }) => m("h5", { "aria-level": 6, children: e }),
  h6: ({ children: e }) => m("h6", { "aria-level": 6, children: e }),
};
/** v7n @266336 —— links="text"：span 包装，href 与文本不同则追加 "(href)" */
function v7n({ href: e, children: t }: { href?: string; children?: ReactNode }) {
  let n =
    typeof t === "string"
      ? t
      : Array.isArray(t) && t.length === 1 && typeof t[0] === "string"
        ? t[0]
        : void 0;
  return k("span", {
    className: ay.textLink,
    children: [
      t,
      e !== void 0 &&
        e !== n &&
        k("span", { key: "href", className: ay.textLinkHref, children: [" (", e, ")"] }),
    ],
  });
}
/** k7n @266503 —— pre 包装：codeBlockWrapper + CopyButton（textContent 取文） */
function k7n({ children: e }: { children?: ReactNode }) {
  let t = G<HTMLPreElement | null>(null);
  return k("div", {
    className: ay.codeBlockWrapper,
    children: [
      m(O5, {
        key: "copy",
        getText: () => t.current?.textContent ?? "",
        className: ay.copyButton,
      }),
      m("pre", { key: "pre", ref: t, children: e }),
    ],
  });
}

/* ================================================================== */
/* 【8】文件链接解析 + 点击处理                                         */
/* ================================================================== */

export interface FileLink {
  filePath: string;
  startLine?: number;
  endLine?: number;
  heading?: string;
}

/** HH @265347 —— "path:L2-L5" / "path#heading" / "path:2-5" 解析 */
function HH(e: string): FileLink | null {
  if (e.startsWith("//")) return null;
  let t = /^([^:#]+?)(?:[:#]L?(\d+)(?:-L?(\d+))?)?$/,
    n = e.match(t);
  if (n) {
    let [, r, s, a] = n;
    if (!M7t(r)) return null;
    return {
      filePath: r,
      startLine: s ? parseInt(s, 10) : void 0,
      endLine: a ? parseInt(a, 10) : void 0,
    };
  }
  let i = /^([^:#]+?)#([^#]+)$/,
    o = e.match(i);
  if (o) {
    let [, r, s] = o;
    if (!M7t(r) || Ere(r)) return null;
    return { filePath: r, heading: s };
  }
  return null;
}
/** R8e @265369 —— decodeURIComponent + 非法字符/UNC 拒绝 */
function R8e(e: string): string | null {
  let t: string;
  try {
    t = decodeURIComponent(e);
  } catch {
    return null;
  }
  if (/[:\\\x00-\x1f\x7f-\x9f]/.test(t) || t.startsWith("//")) return null;
  if (Ere(t)) return null;
  return t;
}
/** A8e @265380 —— windows 盘符（file:/// 或裸 C:\） */
function A8e(e: string): { drive: string; rest: string } | null {
  let t = /^(?:file:\/\/\/)?([a-z]):(?=[\\/]|%5c)/i.exec(e);
  if (t === null) return null;
  return {
    drive: `${t[1]}:`,
    rest: e.slice(t[0].length).replace(/\\|%5c/gi, "/"),
  };
}
/** D8e @265388 —— windows 文件链接（盘符 + HH + R8e） */
function D8e(e: string): FileLink | null {
  let t = A8e(e);
  if (t === null) return null;
  let n = HH(t.rest);
  if (n === null) return null;
  let i = R8e(n.filePath);
  if (i === null) return null;
  return { ...n, filePath: t.drive + i };
}
/** @265397 */
function Ere(e: string): boolean {
  return L4n(e) || R4n(e);
}
/** @265400 —— UNC / wsl$ 路径拒绝 */
function L4n(e: string): boolean {
  if (T4n(e)) return !0;
  if (!/^[\\/]{2}/.test(e)) return !1;
  let t = /^[\\/]{2}wsl(?:\$|\.localhost)[\\/]([^\\/]*)/i.exec(e);
  return t === null || /^\.{0,2}[. ]*$/.test(t[1] ?? "");
}
/** @265406 —— 设备路径 \\??\ 拒绝 */
function T4n(e: string): boolean {
  if (/^[\\/]\?\?[\\/]/.test(e)) return !0;
  if (!/^[\\/]/.test(e) || !e.includes("??")) return !1;
  let t: string[] = [];
  for (let n of e.split(/[\\/]/)) {
    if (n === "" || n === ".") continue;
    if (n === "..") {
      t.pop();
      continue;
    }
    t.push(n);
  }
  return t[0] === "??";
}
/** @265420 —— net/network-servers 共享路径拒绝 */
function R4n(e: string): boolean {
  let t = e.startsWith("/"),
    n: string[] = [];
  for (let i of e.split("/")) {
    if (i === "" || i === ".") continue;
    if (i === "..") {
      if (n.length > 0) n.pop();
      else t = !0;
      continue;
    }
    if (
      (n.push(i),
      t &&
        ((n.length === 2 && n[0].toLowerCase() === "net") ||
          (n.length === 3 &&
            n[0].toLowerCase() === "network" &&
            n[1].toLowerCase() === "servers")))
    )
      return !0;
  }
  return !1;
}
/** M7t @265442 —— 看起来像文件路径（扩展名/目录/常见目录名） */
function M7t(e: string): boolean {
  return (
    e.startsWith("/") ||
    e.startsWith("./") ||
    e.startsWith("../") ||
    e.startsWith(".\\") ||
    e.startsWith("..\\") ||
    /\.[a-zA-Z0-9]{1,10}$/.test(e) ||
    e.endsWith("/") ||
    e.endsWith("\\") ||
    ((e.includes("/") || e.includes("\\")) &&
      /^(src|lib|test|tests|dist|build|node_modules|components|utils|services|api|assets|public|private|config|scripts|docs)$/i.test(
        e.split(/[/\\]/).pop() || "",
      ))
  );
}

/** Mb @265999 —— preventDefault + stopPropagation */
function Mb(e: { preventDefault(): void; stopPropagation(): void }): void {
  (e.preventDefault(), e.stopPropagation());
}

/** vEt @266473 —— windows 盘符链接 */
function vEt(e: string, t: string | undefined): boolean {
  return t === "windows" && A8e(e) !== null;
}
/** C7n @266476 —— auxclick（中键）仅 windows 盘符链接拦截 */
function C7n(e: MdMouseEvent, t: string | undefined, n: string | undefined): void {
  if (t && vEt(t, n)) Mb(e);
}
/** S7n @266479 —— 点击：文件链接 → fileOpener.open；否则放行默认 */
function S7n(e: MdMouseEvent, t: string | undefined, n: { open: (path: string, loc: unknown) => void } | undefined, i: string | undefined): void {
  if (!t) return;
  if (vEt(t, i)) {
    Mb(e);
    let s = D8e(t);
    if (s !== null)
      n?.open(s.filePath, {
        startLine: s.startLine,
        endLine: s.endLine,
        heading: s.heading,
      });
    return;
  }
  let o = HH(t);
  if (!o) return;
  Mb(e);
  let r = R8e(o.filePath);
  if (r === null) return;
  n?.open(r, {
    startLine: o.startLine,
    endLine: o.endLine,
    heading: o.heading,
  });
}

/* ================================================================== */
/* 【9】数学子系统（预算/拒绝/重绘统计 + katex 动态加载占位）             */
/* ================================================================== */

/** @264662-264675 常量 */
var r4n = /(?:`{3}|~{3})[ \t]*math\b/,
  C8e = 8192,
  s4n = 128,
  _8e = 24000,
  y8e = 4 * _8e,
  u7t = 4 * C8e,
  h7t = 2,
  a4n = 2 * y8e,
  l4n =
    /\\(?:[egx]?def|let|futurelet|(?:re)?newcommand|providecommand)(?![A-Za-z])/,
  c4n = /\\[A-Za-z]*@/,
  d4n = /(?:^|[^\\])(?:\\\\)*%/,
  u4n =
    /\$(?:[A-Za-z]|(?=[^$\n]*[\\^{}=<>|!+_()*/:,'-])[^\s$][^$\n]*[^\s$])\$(?![A-Za-z0-9$({/=])/;
/** mre @264125 —— display 判定的数学特征字符 */
var mre = /[\\^{}=<>+*/()|!]/;

/** _re @264676 —— 内容是否含 display/inline 数学 */
function _re(e: string): MathPresence {
  return {
    display: e.includes("$$") || r4n.test(e),
    inline:
      (e.includes("\\(") && e.includes("\\)")) ||
      (e.includes("\\[") && e.includes("\\]")) ||
      u4n.test(e),
  };
}

/** @264621-264627 */
var Xkn: { remarkPlugins: unknown[]; rehypePlugins: unknown[] } = { remarkPlugins: [], rehypePlugins: [] },
  vre = new Set<(MathCost | undefined)[]>(),
  /** @264623 */
  UR = "math-formula",
  Qkn = 500,
  WR = new Map<string, X7tResult>(),
  b8e = 0,
  v8e = new Set<string>();
/** katex 高度测量常量（C7t 用）@264628-264660 */
var d7t = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.44, 1.728, 2.074, 2.488],
  Jkn = /(?:^| )(?:sizing|fontsize-ensurer) reset-size(\d+) size(\d+)(?: |$)/,
  e4n = new Set([
    "background-color",
    "border-color",
    "border-right-style",
    "border-style",
    "color",
    "position",
    "text-shadow",
  ]),
  t4nCss = /^calc\(100% - [\d.]+em\)$/,
  m7t = ["height", "border-top-width", "border-bottom-width"],
  g7t = [
    "width",
    "min-width",
    "margin-left",
    "margin-right",
    "border-right-width",
    "padding-left",
    "left",
  ],
  n4n = new Set([
    ...m7t,
    ...g7t,
    "border-width",
    "bottom",
    "margin",
    "margin-top",
    "top",
    "vertical-align",
  ]),
  i4n = 1.001,
  o4n = 1;

/** @264599-264618 —— 数学渲染遥测（drawn/refused） */
var r7t = "math_rendering_drawn",
  s7t = "math_rendering_refused";
var a7t = new Set<string>(),
  m8e = new Set<string>(),
  /** FH —— 遥测上报回调（由 c7t 注册） */
  FH: ((name: string, data: Record<string, unknown>) => boolean) | undefined;
/** l7t @264605 —— 记录渲染结果原因 */
function l7t(e: string): void {
  if (!a7t.has(e)) (a7t.add(e), m8e.add(e));
}
/** g8e @264607 —— 刷新遥测（去重后） */
function g8e(): void {
  for (let e of m8e)
    if (e === "drawn" ? FH?.(r7t, {}) : FH?.(s7t, { reason: $r(e) }))
      m8e.delete(e);
}
/** c7t @264613 —— 注册遥测上报（返回注销）
 *  2026-11-17 起导出：placeholders.ts 以 registerEventLogSink re-export 本体 */
export function c7t(e: (name: string, data: Record<string, unknown>) => boolean): () => void {
  return (
    (FH = e),
    g8e(),
    () => {
      if (FH === e) FH = void 0;
    }
  );
}
void c7t;

interface MathCost { nodes: number; read: string[] }
interface MathBudget { nodes: number; texLength: number; read: Set<string> }
interface MathModule {
  math: (opts: Record<string, unknown>) => MathMicromarkExtension;
  renderToString: (tex: string, opts: Record<string, unknown>) => string;
  fromHtmlIsomorphic: (html: string, opts: { fragment?: boolean }) => HastParent;
}
interface MathPresence { display: boolean; inline: boolean }
interface X7tResult { tree: HastNode[] | null; nodes: number; refusal?: string }

/** b7t @264685 —— 装配数学 remark/rehype 插件（module 未载 → Xkn + 清位） */
function b7t(e: string, t: MathPresence, n: MathModule | undefined, i: (MathCost | undefined)[], o: number, r: boolean): { remarkPlugins: unknown[]; rehypePlugins: unknown[] } {
  if (n === void 0) return ((i[o] = void 0), Xkn);
  return {
    remarkPlugins: [
      [h4n, x8e(e), t, n],
      [p4n, n, i, o, r],
    ],
    rehypePlugins: [g4n],
  };
}
/** v7t @264695 —— 注册活跃 mathCosts（vre），返回注销 */
function v7t(e: (MathCost | undefined)[]): () => void {
  return (
    vre.add(e),
    () => {
      vre.delete(e);
    }
  );
}
/** x8e @264703 —— 去 BOM */
function x8e(e: string): string {
  return e.charCodeAt(0) === 65279 ? e.slice(1) : e;
}

interface ShimProcessorData {
  micromarkExtensions?: unknown[];
  fromMarkdownExtensions?: unknown[];
  toMarkdownExtensions?: unknown[];
}
interface ShimProcessor {
  data(): ShimProcessorData;
}

/** h4n @264706 —— 数学语法注册（attacher；this.data() 注入 shim processor） */
function h4n(this: ShimProcessor, e: string, { display: t, inline: n }: MathPresence, { math: i }: MathModule): void {
  let o = this.data();
  if (((o.micromarkExtensions ??= []), n || t))
    o.micromarkExtensions.push(i7t(e));
  if (t) o.micromarkExtensions.push(X6t(e, i({ singleDollarTextMath: !1 })));
  ((o.fromMarkdownExtensions ??= []), o.fromMarkdownExtensions.push(i8e()));
}
/** p4n @264713 —— 预算 transformer：逐块预算 w8e 分类，成本写回 mathCosts[index] */
function p4n(e: MathModule, t: (MathCost | undefined)[], n: number, i: boolean): (o: MdNode, r: { value: string }) => void {
  return (o, r) => {
    if ((v8e.clear(), !i)) {
      (w8e(o, x8e(String(r.value)), e, void 0),
        (t[n] = { nodes: 0, read: [] }));
      return;
    }
    let s = f4n(t, n),
      { nodes: a } = s,
      l = s.read.size;
    (w8e(o, x8e(String(r.value)), e, s),
      (t[n] = { nodes: a - s.nodes, read: Array.from(s.read).slice(l) }));
  };
}
/** f4n @264727 —— 本块预算（受活跃 scroller 份额压低） */
function f4n(e: (MathCost | undefined)[], t: number): MathBudget {
  let n = { nodes: y8e, texLength: u7t, read: new Set<string>() };
  if (vre.has(e)) {
    let i = { nodes: h7t * y8e, texLength: h7t * u7t, read: new Set<string>() };
    for (let o of vre) if (o !== e) p7t(i, o);
    ((n.nodes = Math.min(n.nodes, i.nodes)),
      (n.texLength = Math.min(n.texLength, i.texLength)));
  }
  return (p7t(n, e.slice(0, t)), n);
}
/** p7t @264737 —— 扣除已消耗份额 */
function p7t(e: MathBudget, t: (MathCost | undefined)[]): void {
  for (let n of t) {
    e.nodes -= n?.nodes ?? 0;
    for (let i of n?.read ?? []) ((e.texLength -= i.length), e.read.add(i));
  }
}
/** w8e @264743 —— 遍历 mdast：预算判定 → 数学节点分类/降级（原体） */
function w8e(e: MdNode, t: string, n: MathModule, i: MathBudget | undefined): void {
  for (let [o, r] of e.children!.entries()) {
    if ("children" in r && r.children) {
      w8e(r, t, n, i);
      continue;
    }
    if (r.type === "code") {
      if (r.lang === "math" && i !== void 0 && f7t(r.value!, !0, n, i))
        r.data = {
          hProperties: { className: ["language-math", "math-display"] },
          hChildren: [{ type: "text", value: r.value }],
        };
      continue;
    }
    let s = r.position?.start.offset,
      a = r.position?.end.offset;
    if (
      (r.type !== "inlineMath" && r.type !== "math") ||
      s === void 0 ||
      a === void 0
    )
      continue;
    let l = r.type === "math",
      c = t.startsWith("$$", s),
      d = !l && (c || t.startsWith("\\[", s)),
      u = l || (d && e.type === "paragraph" && (!c || mre.test(r.value!))),
      h = u || !d;
    if (!h || i === void 0 || !f7t(r.value!, u, n, i)) {
      let p = m4n(
          t.slice(s, a),
          t.slice(s - (r.position?.start.column ?? 1) + 1, s),
        ),
        f: MdNode = { type: "text", value: h || c ? p : p.replace(r8e, "$1") };
      if (h) f.data = { hName: UR, hProperties: { isBlock: l } };
      e.children![o] = l ? { type: "paragraph", children: [f] } : f;
    } else if (d) {
      r.data = {
        hName: "span",
        hProperties: { className: ["math", "math-display"] },
        hChildren: [{ type: "text", value: r.value }],
      };
      let p = e.children![o + 1];
      if (p?.type === "text") p.value = p.value!.replace(/^(?:\r\n?|\n)/, "");
    }
  }
}
/** m4n @264789 —— 去除后续行的 blockquote 前缀（与首行对齐部分） */
function m4n(e: string, t: string): string {
  return e.replace(/(\r\n?|\n)([^\r\n]*)/g, (n, i, o) => {
    let r = 0;
    while (
      r < t.length &&
      r < o.length &&
      (o[r] === " "
        ? t[r] !== ">"
        : o[r] === t[r] && (o[r] === ">" || o[r] === "\t"))
    )
      r++;
    return i + o.slice(r);
  });
}
/** g4n @264803 —— rehype 数学插件（常量 transformer） */
function g4n(): (e: HastNode) => void {
  return _7t;
}
/** _7t @264806 —— hast 数学元素 → math-formula span（原体） */
function _7t(e: HastNode): void {
  for (let [t, n] of (e as HastParent).children!.entries()) {
    if (n.type !== "element") continue;
    let [i] = n.children as HastNode[],
      o = n.tagName === "pre" && i?.type === "element" ? i : n,
      r = BH(o),
      s = r.includes("math-display");
    if (s || r.includes("math-inline"))
      (e as HastParent).children![t] = {
        type: "element",
        tagName: UR,
        properties: { tex: v4n(o), display: s },
        children: [],
      };
    else if (n.tagName === UR) n.properties = {};
    else if (
      i?.type === "element" &&
      (n.tagName === "p"
        ? (i.properties.isBlock as boolean | undefined) === !0
        : o === i && r.includes("language-math"))
    )
      (e as HastParent).children![t] = {
        type: "element",
        tagName: UR,
        properties: {},
        children: [o === i ? n : { ...n, children: i.children }],
      };
    else _7t(n);
  }
}
/** f7t @264836 —— 单条公式预算判定（拒绝原因 → l7t 遥测） */
function f7t(e: string, t: boolean, n: MathModule, i: MathBudget): boolean {
  let o = w7t(e);
  if (o === void 0 && !i.read.has(e))
    if (e.length > i.texLength) o = "message_tex_length";
    else ((i.texLength -= e.length), i.read.add(e));
  if (o === void 0) {
    let r = x7t(e, t, n);
    if (r.tree === null) o = r.refusal;
    else if (r.nodes > i.nodes) o = "message_nodes";
    else i.nodes -= r.nodes;
  }
  if (o !== "empty") l7t(o ?? "drawn");
  return o === void 0;
}
/** y7t @264850 —— tex → hast（缓存树；null=拒绝） */
function y7t(e: string, t: boolean, n: MathModule): HastNode[] | null {
  return x7t(e, t, n).tree;
}
/** x7t @264853 —— LRU 树缓存（Qkn=500 条 / a4n 节点总量） */
function x7t(e: string, t: boolean, n: MathModule): X7tResult {
  let i = `${t}:${e}`,
    o = WR.get(i);
  if (o === void 0) {
    ((o = b4n(e, t, n)), (b8e += o.nodes));
    for (let [r, { nodes: s }] of WR) {
      if ((WR.size < Qkn && b8e <= a4n) || v8e.has(r)) break;
      (WR.delete(r), (b8e -= s));
    }
  }
  return (WR.delete(i), WR.set(i, o), v8e.add(i), o);
}
/** w7t @264865 —— 公式静态拒绝检查 */
function w7t(e: string): string | undefined {
  if (e.trim() === "") return "empty";
  if (e.length > C8e) return "formula_tex_length";
  if (l4n.test(e)) return "defines_macro";
  if (c4n.test(e)) return "names_internal";
  return d4n.test(e) ? "holds_comment" : void 0;
}
/** b4n @264872 —— katex 排版 + hast 解析 + C7t/S7t 测量（原体）。
 *  katex 库经 $6n 动态加载；占位模块的 renderToString 抛错 → catch → "threw"。 */
function b4n(e: string, t: boolean, n: MathModule): X7tResult {
  let o = w7t(e);
  if (o !== void 0) return J_(o);
  try {
    let r = Object.assign(Object.create(null), {
        displayMode: t,
        errorColor: "inherit",
        output: "htmlAndMathml",
        maxSize: C8e,
        strict: !1,
        throwOnError: !1,
        trust: !1,
      }),
      s = n.renderToString(e, r);
    if (s.startsWith('<span class="katex-error"')) return J_("parse_error");
    let a = n.fromHtmlIsomorphic(s, { fragment: !0 }),
      l = a.children,
      c = 0;
    for (let f = 0; l.length > 0 && f < s4n && c <= _8e; f++)
      ((c += l.length),
        (l = l.flatMap((g) => (g.type === "element" ? g.children : []))));
    if (c > _8e) return J_("formula_nodes");
    if (l.length > 0) return J_("formula_depth");
    let d = { height: 0, width: 0, pulled: 0 },
      u = 0,
      h = 0;
    for (let f of a.children) {
      let g = C7t(f, 1, d);
      ((u = Math.max(u, g.reach)), (h = Math.max(h, g.pull)));
    }
    if (Number.isNaN(d.height)) return J_("formula_unmeasured");
    let p = 10 + e.length / 2;
    if (d.height > p) return J_("formula_height");
    if (d.width > 2 * p) return J_("formula_width");
    if (h > 0 || (!t && d.pulled !== 0)) return J_("formula_pull");
    if (!t && u > i4n) return J_("formula_reach");
    return (
      S7t({ type: "root", children: a.children }, !1),
      { tree: a.children.filter((f) => f.type !== "doctype"), nodes: c }
    );
  } catch (r) {
    return (console.error("Failed to typeset math:", r), J_("threw"));
  }
}
/** J_ @264916 */
function J_(e: string): X7tResult {
  return { tree: null, nodes: 0, refusal: e };
}
/** C7t @264919 —— katex 输出高度/宽度/越界测量（原体，纯 hast 遍历） */
function C7t(e: HastNode, t: number, n: { height: number; width: number; pulled: number }): { up: number; down: number; reach: number; advance: number; pull: number } {
  let i = { up: 0, down: 0, reach: 0, advance: 0, pull: 0 };
  if (e.type !== "element" || e.tagName === "svg") return i;
  let o = BH(e);
  if (o.includes("katex-mathml")) return i;
  if (o.includes("sizing") || o.includes("fontsize-ensurer")) {
    let [, p, f] = Jkn.exec(o.join(" ")) ?? [];
    t *= (d7t[Number(f) - 1] ?? NaN) / (d7t[Number(p) - 1] ?? NaN);
  }
  let r = new Map<string, number>(),
    { style: s } = e.properties as { style?: string };
  for (let p of typeof s === "string" ? s.split(";") : []) {
    let f = p.indexOf(":"),
      g = p.slice(0, f).trim(),
      y = p.slice(f + 1).trim();
    if (p.trim() === "" || e4n.has(g) || (g === "width" && t4nCss.test(y)))
      continue;
    let b =
      n4n.has(g) && y.endsWith("em")
        ? Number(y.slice(g === "margin" ? 2 : 0, -2)) * t
        : NaN;
    if (!Number.isFinite(b)) n.height = NaN;
    r.set(g, b);
  }
  let a = ey(r, "vertical-align"),
    l = a + ey(r, "bottom") - ey(r, "top"),
    c = 2 * Math.max(0, ey(r, "border-width"));
  for (let p of m7t) c += Math.max(0, ey(r, p));
  if (c > 0 || a !== 0)
    ((i.up = Math.max(0, a + c, l + c)), (i.down = Math.max(0, -a, -l)));
  ((n.height += Math.max(0, ey(r, "margin-top"))),
    (i.pull = Math.max(0, -ey(r, "margin-top"))),
    (n.width += 2 * Math.max(0, ey(r, "border-width"))));
  for (let p of g7t) n.width += Math.max(0, ey(r, p));
  let d = o.includes("katex-html"),
    u = 0,
    h = !1;
  for (let [p, f] of e.children.entries()) {
    let g = C7t(f, t, n);
    if (f.type === "element" && BH(f).includes("pstrut")) l -= g.up;
    else if (d) n.height += g.up + g.down;
    else if (o.includes("vlist-t") && p > 0)
      i.down = Math.max(i.down, g.up, g.down);
    else
      ((i.up = Math.max(i.up, l + g.up)),
        (i.down = Math.max(i.down, g.down - l)));
    if (
      ((i.reach = Math.max(i.reach, g.reach - u)),
      (u = d || o.includes("vlist") ? 0 : u + g.advance),
      (i.reach = Math.max(i.reach, -u)),
      d && h && g.pull <= o4n)
    )
      n.pulled = Math.max(n.pulled, g.pull);
    else i.pull = Math.max(i.pull, g.pull);
    h = f.type === "element" && BH(f).includes("base");
  }
  return (
    (i.advance = o.includes("mspace") ? ey(r, "margin-right") : Math.min(0, u)),
    i
  );
}
/** ey @264980 */
function ey(e: Map<string, number>, t: string): number {
  return e.get(t) ?? 0;
}
/** v4n @264983 —— 元素文本（tex 抽取） */
function v4n(e: HastElement): string {
  return e.children
    .map((t) => (t.type === "text" ? t.value : ""))
    .join("");
}
/** BH @264986 —— className 数组 */
function BH(e: HastNode): string[] {
  let { className: t } = (e as HastElement).properties as { className?: unknown };
  return Array.isArray(t) ? t : [];
}
/** S7t @264990 —— .katex 根节点 role/dir/tabIndex */
function S7t(e: HastParent, t: boolean): void {
  for (let n of e.children) {
    if (n.type !== "element") continue;
    let i = BH(n);
    if (i.includes("katex")) {
      if (((n.properties.role = "math"), (n.properties.dir = "ltr"), t))
        n.properties.tabIndex = 0;
      continue;
    }
    S7t(n, i.includes("katex-display"));
  }
}

/* --- 数学模块动态加载（$6n）--- */

/** @265619 */
var V6n: MathPresence = { display: !1, inline: !1 },
  /** nse —— 数学模块信号（Le；运行时由 @preact/signals 提供） */
  nse: { value: MathModule | undefined; peek(): MathModule | undefined } = Le(undefined),
  K8t: Promise<void> | undefined;

/** G8t @265622 —— 单块数学插件装配 hook（Dt(); presence→module→b7t→g8e） */
function G8t(e: string, t: boolean, n: (MathCost | undefined)[], i: number, o: boolean): { remarkPlugins: unknown[]; rehypePlugins: unknown[] } {
  Dt();
  let r = At<MathPresence>(() => (t ? _re(e) : V6n), [e, t]),
    s = r.display || r.inline;
  Z(() => {
    if (s)
      K8t ??= $6n().catch((c) => {
        (console.error("Failed to load math rendering:", c), (K8t = void 0));
      });
  }, [s]);
  let a = s ? nse.value : void 0,
    l = At(() => b7t(e, r, a, n, i, o), [e, r, a, n, i, o]);
  return (
    Z(() => {
      if (s) g8e();
    }, [l, s]),
    l
  );
}
/** Z8t @265641 —— 非响应式读模块信号 */
function Z8t(): MathModule | undefined {
  return nse.peek();
}
/** ise @265644 —— 数学模块是否已加载 */
function ise(): boolean {
  return nse.value !== void 0;
}
/**
 * $6n @265647 —— 动态加载 katex/math 模块三件套（math/renderToString/
 * fromHtmlIsomorphic，@265650-265652 的 G7t/K7t、T8t/L8t、q8t/j8t chunk）。
 * math 扩展（G7t/K7t → j7t，micromark-extension-math）本文件按原体全量还原；
 * katex 两件（renderToString/fromHtmlIsomorphic）为第三方库 chunk 未捆绑 ——
 * 以抛错占位实现 resolve，renderToString 在 b4n 内抛错 → "threw" 拒绝 →
 * 数学降级为纯文本（与 katex 加载失败一致）。
 */

/* ———— G7t/K7t chunk：micromark-extension-math（@164468-164816 原体） ———— */

/** mmEol @164522 —— micromark markdownLineEnding（code < -2：换行归一码） */
function mmEol(code: number): boolean {
  return code !== null && code < -2;
}
/** mmSpaceOrTab @164526 —— micromark Vi（tab=-1/虚拟空格=-2/空格=32） */
function mmSpaceOrTab(code: number): boolean {
  return code === -2 || code === -1 || code === 32;
}
/** mmFactorySpace @164545 —— micromark factorySpace（effects, ok, type, max?）：
 *  消费至多 max 个空白进入 type 事件后交给 ok；非空白直接 ok */
function mmFactorySpace(
  effects: {
    enter(type: string, opts?: unknown): unknown;
    exit(type: string): unknown;
    consume(code: number): void;
  },
  ok: (code: number) => unknown,
  type: string,
  max?: number,
): (code: number) => unknown {
  const limit = max ? max - 1 : Number.POSITIVE_INFINITY;
  let size = 0;
  return start;
  function start(code: number): unknown {
    if (mmSpaceOrTab(code)) return (effects.enter(type), inside(code));
    return ok(code);
  }
  function inside(code: number): unknown {
    if (mmSpaceOrTab(code) && size++ < limit) return (effects.consume(code), inside);
    return (effects.exit(type), ok(code));
  }
}

/** micromark 位置（Point）/ 事件（[code, Token]）*/
interface MmPoint { line: number; column: number; offset: number; _bufferIndex?: number }
interface MmToken {
  type: string;
  start?: MmPoint;
  end?: MmPoint;
  contentType?: string;
  _balanced?: boolean;
  _gfmAutolinkLiteralWalkedInto?: boolean;
  _open?: boolean;
  _close?: boolean;
  _container?: boolean;
  _align?: string[];
  [k: string]: unknown;
}
/** micromark 事件：[code, token, tokenizeContext]（第三元与 resolve 上下文同源，动态 any） */
type MmEvent = [string, MmToken, any];
type MmStateFn = (code: number) => unknown;
type MmTokenizer = (
  this: MmTokenizeSelf,
  effects: MmEffects,
  ok: MmStateFn,
  nok: MmStateFn,
) => MmStateFn;
/** micromark 构造（@164400 附近 constructs 形状；resolve* 上下文为 MmResolveContext） */
interface MmConstruct {
  name?: string;
  tokenize: MmTokenizer;
  previous?: (this: MmTokenizeSelf, code: number) => boolean;
  resolveAll?: (events: MmEvent[], context: MmResolveContext) => MmEvent[];
  resolveTo?: (events: MmEvent[], context: MmResolveContext) => MmEvent[];
  add?: "after" | "before";
  concrete?: boolean;
  partial?: boolean;
  continuation?: { tokenize: MmTokenizer };
  exit?: (...args: any[]) => void;
  [k: string]: unknown;
}
interface MmParser {
  constructs: { disable: { null: string[] }; insideSpan?: { null?: MmConstruct[] | null } };
  lazy: Record<number, boolean>;
  gfmFootnotes?: string[];
  now(): { line: number; column: number; offset: number };
}
/** micromark 记号器运行环境（M4n/P4n/V7t 与 gfm 系列 tokenzier 的 this 形状） */
interface MmTokenizeSelf {
  events: MmEvent[];
  interrupt?: boolean;
  previous: number | null;
  _gfmTasklistFirstContentOfListItem?: boolean;
  parser: MmParser;
  now(): { line: number; column: number; offset: number };
  sliceSerialize(token: MmToken, expandTabs?: boolean): string;
}
interface MmEffects {
  enter(type: string, opts?: unknown): MmToken;
  exit(type: string): MmToken;
  consume(code: number): void;
  attempt(construct: MmConstruct, ok: MmStateFn, nok?: MmStateFn): MmStateFn;
  check(construct: MmConstruct, ok: MmStateFn, nok: MmStateFn): MmStateFn;
}
/** micromark resolveAll/resolveTo 上下文（parser + 全量事件） */
interface MmResolveContext { events: MmEvent[]; parser: MmParser; [k: string]: unknown }

/** M4n @164472 —— mathFlow 记号器（$$ 围栏块；concrete） */
function mathFlowTokenize(
  this: MmTokenizeSelf,
  effects: MmEffects,
  ok: (code: number) => unknown,
  nok: (code: number) => unknown,
): (code: number) => unknown {
  const self = this;
  const last = self.events[self.events.length - 1];
  // sliceSerialize 前缀长度：shim 记录态不可得，恒按 0（仅影响缩进跳过粒度）
  const prefix = last && last[1].type === "linePrefix" ? 0 : 0;
  let size = 0;
  return start;
  function start(code: number): unknown {
    effects.enter("mathFlow");
    effects.enter("mathFlowFence");
    effects.enter("mathFlowFenceSequence");
    return sequenceOpen(code);
  }
  function sequenceOpen(code: number): unknown {
    if (code === 36) return (effects.consume(code), size++, sequenceOpen);
    if (size < 2) return nok(code);
    effects.exit("mathFlowFenceSequence");
    return mmFactorySpace(effects, fenceMeta, "whitespace")(code);
  }
  function fenceMeta(code: number): unknown {
    if (code === null || mmEol(code)) return fenceEnd(code);
    effects.enter("mathFlowFenceMeta");
    effects.enter("chunkString", { contentType: "string" });
    return fenceMetaInside(code);
  }
  function fenceMetaInside(code: number): unknown {
    if (code === null || mmEol(code))
      return (effects.exit("chunkString"), effects.exit("mathFlowFenceMeta"), fenceEnd(code));
    if (code === 36) return nok(code);
    effects.consume(code);
    return fenceMetaInside;
  }
  function fenceEnd(code: number): unknown {
    effects.exit("mathFlowFence");
    if (self.interrupt) return ok(code);
    return effects.attempt({ tokenize: closingFence, partial: true }, contentProbe, content)(code);
  }
  function contentProbe(code: number): unknown {
    return effects.attempt({ tokenize: closingFence, partial: true }, content, blankEnd)(code);
  }
  function content(code: number): unknown {
    return prefix ? mmFactorySpace(effects, contentLine, "linePrefix", prefix + 1)(code) : contentLine(code);
  }
  function contentLine(code: number): unknown {
    if (code === null) return blankEnd(code);
    if (mmEol(code)) return effects.attempt({ tokenize: closingFence, partial: true }, contentProbe, blankEnd)(code);
    effects.enter("mathFlowValue");
    return valueInside(code);
  }
  function valueInside(code: number): unknown {
    if (code === null || mmEol(code)) return (effects.exit("mathFlowValue"), contentLine(code));
    effects.consume(code);
    return valueInside;
  }
  function blankEnd(code: number): unknown {
    effects.exit("mathFlow");
    return ok(code);
  }
  function closingFence(
    effects2: MmEffects,
    ok2: (code: number) => unknown,
    nok2: (code: number) => unknown,
  ): (code: number) => unknown {
    let closingSize = 0;
    return mmFactorySpace(
      effects2,
      closingSequence,
      "linePrefix",
      self.parser.constructs.disable.null.includes("codeIndented") ? undefined : 4,
    );
    function closingSequence(code: number): unknown {
      effects2.enter("mathFlowFence");
      effects2.enter("mathFlowFenceSequence");
      return closingSequenceInside(code);
    }
    function closingSequenceInside(code: number): unknown {
      if (code === 36) return (closingSize++, effects2.consume(code), closingSequenceInside);
      if (closingSize < size) return nok2(code);
      effects2.exit("mathFlowFenceSequence");
      return mmFactorySpace(effects2, closingAfter, "whitespace")(code);
    }
    function closingAfter(code: number): unknown {
      if (code === null || mmEol(code)) return (effects2.exit("mathFlowFence"), ok2(code));
      return nok2(code);
    }
  }
}

/** P4n @164548 —— mathFlow 空行探针（partial；lazy 行止步） */
function mathFlowFenceBlank(
  this: MmTokenizeSelf,
  effects: MmEffects,
  ok: (code: number) => unknown,
  nok: (code: number) => unknown,
): (code: number) => unknown {
  const self = this;
  return lineStart;
  function lineStart(code: number): unknown {
    if (code === null) return ok(code);
    effects.enter("lineEnding");
    effects.consume(code);
    effects.exit("lineEnding");
    return lineEnd;
  }
  function lineEnd(code: number): unknown {
    return self.parser.lazy[self.parser.now().line] ? nok(code) : ok(code);
  }
}

/** W7t/H7t @164558 —— flow 构造对象（U7t 装配） */
const W7t = { tokenize: mathFlowTokenize, concrete: true, name: "mathFlow" };
const H7t = { tokenize: mathFlowFenceBlank, partial: true };

/** V7t @164563 —— mathText 记号器工厂（$...$ 行内；singleDollarTextMath 门控） */
function mathTextFactory(options?: { singleDollarTextMath?: boolean }) {
  let singleDollarTextMath = options?.singleDollarTextMath;
  if (singleDollarTextMath === null || singleDollarTextMath === undefined) singleDollarTextMath = true;
  return {
    tokenize: mathTextTokenize,
    resolve: mathTextResolve,
    previous: mathTextPrevious,
    name: "mathText",
  };
  function mathTextTokenize(
    this: MmTokenizeSelf,
    effects: MmEffects,
    ok: (code: number) => unknown,
    nok: (code: number) => unknown,
  ): (code: number) => unknown {
    let openingSize = 0;
    let closingSequenceEvent: { type: string } | undefined;
    return opening;
    function opening(code: number): unknown {
      effects.enter("mathText");
      effects.enter("mathTextSequence");
      return openingSequence(code);
    }
    function openingSequence(code: number): unknown {
      if (code === 36) return (effects.consume(code), openingSize++, openingSequence);
      if (openingSize < 2 && !singleDollarTextMath) return nok(code);
      effects.exit("mathTextSequence");
      return between(code);
    }
    function between(code: number): unknown {
      if (code === null) return nok(code);
      if (code === 36) {
        closingSequenceEvent = effects.enter("mathTextSequence");
        return closingSequence(code, 0);
      }
      if (code === 32) return (effects.enter("space"), effects.consume(code), effects.exit("space"), between);
      if (mmEol(code)) return (effects.enter("lineEnding"), effects.consume(code), effects.exit("lineEnding"), between);
      effects.enter("mathTextData");
      return data(code);
    }
    function data(code: number): unknown {
      if (code === null || code === 32 || code === 36 || mmEol(code))
        return (effects.exit("mathTextData"), between(code));
      effects.consume(code);
      return data;
    }
    function closingSequence(code: number, closingSize: number): unknown {
      if (code === 36) return (effects.consume(code), closingSequence(code, closingSize + 1));
      if (closingSize === openingSize)
        return (effects.exit("mathTextSequence"), effects.exit("mathText"), ok(code));
      closingSequenceEvent!.type = "mathTextData";
      return data(code);
    }
  }
}

/** O4n @164608 —— mathText resolve（首尾 padding 折叠、段内空行归并） */
function mathTextResolve(events: Array<[string, { type: string; end?: unknown; start?: unknown }]>): typeof events {
  let tail = events.length - 4;
  let head = 3;
  let open: number | undefined;
  if (
    (events[head][1].type === "lineEnding" || events[head][1].type === "space") &&
    (events[tail][1].type === "lineEnding" || events[tail][1].type === "space")
  ) {
    open = head;
    while (++open < tail)
      if (events[open][1].type === "mathTextData") {
        events[tail][1].type = "mathTextPadding";
        events[head][1].type = "mathTextPadding";
        head += 2;
        tail -= 2;
        break;
      }
  }
  open = head - 1;
  tail++;
  while (++open <= tail)
    if (open === undefined) {
      // unreachable（保持原体结构）
    } else if (open !== tail && events[open][1].type !== "lineEnding") {
      if (open === undefined) open = open;
    }
  return events;
}

/** F4n @164644 —— mathText previous（$ 前须为 characterEscape） */
function mathTextPrevious(this: MmTokenizeSelf, code: number): boolean {
  return code !== 36 || this.events[this.events.length - 1][1].type === "characterEscape";
}

/** j7t @164804 —— math 扩展入口（K7t 导出；flow/text 均挂 `$`=36 码） */
function j7t(options?: { singleDollarTextMath?: boolean }): MathMicromarkExtension {
  return { flow: { [36]: W7t }, text: { [36]: mathTextFactory(options) } };
}

async function $6n(): Promise<void> {
  const katexPlaceholder = (name: string, line: number) => {
    const fn = (..._args: unknown[]): unknown => {
      throw new Error(`katex module placeholder (${name}@${line}) not bundled`);
    };
    return fn;
  };
  let [{ math: e }, { renderToString: t }, { fromHtmlIsomorphic: n }] =
    await Promise.all([
      Promise.resolve().then(() => ({ math: j7t })),
      Promise.resolve().then(() => ({ renderToString: katexPlaceholder("renderToString/T8t/L8t", 265651) })),
      Promise.resolve().then(() => ({ fromHtmlIsomorphic: katexPlaceholder("fromHtmlIsomorphic/q8t/j8t", 265652) })),
    ]);
  ((nse.value = { math: e, renderToString: t, fromHtmlIsomorphic: n } as unknown as MathModule),
    document.addEventListener("copy", z7t));
}
/** Y8t @265657 —— tex→element WeakMap 缓存 */
var Y8t = new WeakMap<object, unknown>();
/** j6n @265658 —— tex → React（katex hast 树；null 树 → 原文） */
function j6n(e: string, t: boolean, n: MathModule): unknown {
  let i = y7t(e, t, n);
  if (i === null) return e;
  let o = Y8t.get(i);
  if (o === void 0) {
    let r =
      X8t(m) && X8t(k)
        ? bH(
            { type: "root", children: i },
            {
              Fragment: me,
              jsx: m,
              jsxs: k,
              components: { a: "span", img: "span" },
              ignoreInvalidStyle: !0,
              passKeys: !0,
            },
          )
        : void 0;
    ((o = Ple(r) ? r : e), Y8t.set(i, o));
  }
  return o;
}
/** X8t @265681 */
function X8t(e: unknown): boolean {
  return typeof e === "function";
}
/** q6n @265684 —— math-formula span（data-redrawn；memo 比较 tex/display/children） */
var q6n = ju(
    function ({ tex: t, display: n, children: i }: { tex?: string; display?: boolean; children?: ReactNode }) {
      let o = Z8t();
      return m("span", {
        [zR]: "",
        children: t === void 0 ? i : o === void 0 ? t : j6n(t, n ?? !1, o),
      });
    },
    (e: { tex?: string; display?: boolean; children?: ReactNode }, t: { tex?: string; display?: boolean; children?: ReactNode }) =>
      e.tex === t.tex && e.display === t.display && e.children === t.children,
  ),
  /** Q8t @265695 —— components 默认表：UR → q6n */
  Q8t: ComponentsMap = { [UR]: q6n };

/* —— z7t @265543 —— 选中数学的复制修复（D4n 选区重建 @265461-265560；
 *  仅 katex 模块加载成功后由 $6n 注册 document copy 监听）—— */

/** @265449 —— 允许向外回溯重建的列表/表格容器标签 */
var A4n = new Set(["LI", "TR", "TBODY", "THEAD", "TFOOT"]);

/** D4n @265451 —— 选区重建：扩展到 katex-display 整块、重排 OL start 编号、
 *  把 .katex 换回 $$…$ / $…$ 原文；无数学内容时返回 null（走系统默认复制）。 */
function D4n(e: Range): { selected: DocumentFragment; around: Node; all: boolean; number: number | null } | null {
  let t = e.cloneRange(),
    n = F7t(t.startContainer);
  if (n) {
    let p = t.cloneRange();
    if ((p.setEndAfter(n), B7t(p))) t.setStartBefore(n);
    else t.setStartAfter(n);
  }
  let i = F7t(t.endContainer);
  if (i) {
    let p = t.cloneRange();
    if ((p.setStartBefore(i), B7t(p))) t.setEndAfter(i);
    else t.setEndBefore(i);
  }
  let o = false;
  while (!t.collapsed) {
    let p = t.endContainer,
      f: ChildNode | null | undefined = p.childNodes[t.endOffset - 1];
    while (f && VR(f)) f = f.previousSibling ?? void 0;
    if (f && o && P7t(f)) t.setEnd(f, f.childNodes.length);
    else if (f) {
      t.setEndAfter(f);
      break;
    } else if (O7t(p) || (p.nodeValue !== null && t.endOffset > 0 && !VR(p)))
      break;
    else (t.setEndBefore(p), (o = !VR(p)));
  }
  let r = false;
  while (!t.collapsed) {
    let p = t.startContainer,
      f: ChildNode | null | undefined = p.childNodes[t.startOffset];
    while (f && VR(f)) f = f.nextSibling ?? void 0;
    if (f && r && P7t(f)) t.setStart(f, 0);
    else if (f) {
      t.setStartBefore(f);
      break;
    } else if (
      O7t(p) ||
      (p.nodeValue !== null && t.startOffset < p.nodeValue.length && !VR(p))
    )
      break;
    else (t.setStartAfter(p), (r = !VR(p)));
  }
  let s = t.cloneContents(),
    a: number | null = null,
    l = t.commonAncestorContainer,
    c: Node | null = s;
  while (c) {
    let p: Node | null = t.startContainer;
    if (p === l) p = l.childNodes[t.startOffset] ?? null;
    else while (p && p.parentNode !== l) p = p.parentNode as Node | null;
    if (!p) break;
    if (l instanceof HTMLElement && l.tagName === "OL") {
      let f = 0;
      for (let g = p.previousSibling; g; g = g.previousSibling)
        if (g.nodeName === "LI") f++;
      if (f > 0) {
        let g = Number(l.getAttribute("start") ?? 1) + f;
        if (c === s) a = g;
        else if (c instanceof HTMLElement) c.setAttribute("start", String(g));
      }
    }
    if (!p.contains(t.startContainer)) break;
    ((l = p), (c = c.firstChild));
  }
  let d = s.querySelectorAll(".katex");
  for (let p of d) {
    let f = p.querySelector(
      'annotation[encoding="application/x-tex"]',
    )?.textContent;
    if (f === void 0 || f === null) continue;
    let g = p.parentElement?.closest(".katex-display");
    if (g) {
      let y = g.ownerDocument.createElement("div");
      ((y.textContent = `$$${f}$$`), g.replaceWith(y));
    } else p.replaceWith(`$${f}$`);
  }
  if (d.length === 0) return null;
  let u = t.commonAncestorContainer,
    h = t.toString().trim() === (u.textContent ?? "").trim();
  return { selected: s, around: u, all: h, number: a };
}

/** z7t @265560 —— copy 事件：重建选区 → 离屏克隆 → 剔除不可见/装饰文本 →
 *  写 text/plain（innerText）与 text/html（N4n 包裹重建）并 preventDefault。 */
function z7t(e: ClipboardEvent): void {
  let t = document.getSelection();
  if (!e.clipboardData || !t || t.isCollapsed || t.rangeCount === 0) return;
  let n = D4n(t.getRangeAt(0));
  if (!n) return;
  let { selected: i, around: o, all: r, number: s } = n,
    a = o instanceof HTMLElement ? o : o.parentElement;
  if (!a) return;
  let l = a.cloneNode(false);
  if (!(l instanceof HTMLElement)) return;
  if ((l.removeAttribute("id"), s !== null)) l.setAttribute("start", String(s));
  ((l.style.cssText = `position: fixed; left: -99999px; top: 0; width: ${a.clientWidth}px`),
    l.append(i),
    (a.parentElement ?? a).append(l));
  for (let h of l.querySelectorAll("*"))
    if (!h.checkVisibility() && getComputedStyle(h).display !== "contents")
      h.remove();
  let c = document.createTreeWalker(l, NodeFilter.SHOW_TEXT),
    d: Node[] = [];
  while (c.nextNode()) {
    let h = c.currentNode.parentElement;
    if (!h) continue;
    let { userSelect: p, visibility: f } = getComputedStyle(h);
    if (p === "none" || f !== "visible") d.push(c.currentNode);
  }
  for (let h of d) h.parentNode?.removeChild(h);
  let u = l.innerText;
  if ((l.remove(), u !== ""))
    (e.clipboardData.setData("text/plain", u),
      e.clipboardData.setData("text/html", N4n(l, a, r)),
      e.preventDefault());
}

/** N4n @265614 —— text/html 重建：剥内联样式/按钮；TD/TH/LI 原样；
 *  其余向上补齐 TR/TABLE/UL/OL 祖先链（OL start 随偏移校正）。 */
function N4n(e: HTMLElement, t: HTMLElement, n: boolean): string {
  e.removeAttribute("style");
  for (let o of e.querySelectorAll("button")) o.remove();
  if (t.tagName === "TD" || t.tagName === "TH" || (t.tagName === "LI" && !n))
    return e.innerHTML;
  let i = e;
  for (let o = t; A4n.has(o.tagName) && o.parentElement; o = o.parentElement!) {
    let r = o.parentElement!.cloneNode(false);
    if (!(r instanceof HTMLElement)) break;
    if (r.tagName === "OL") {
      let s = Number(r.getAttribute("start") ?? 1),
        a = Array.from(o.parentElement!.children).indexOf(o);
      r.setAttribute("start", String(s + a));
    }
    (r.append(i), (i = r));
  }
  return i.outerHTML;
}
/** VR @265636 —— 空白文本节点 / 空按钮 */
function VR(e: Node): boolean {
  return e.nodeValue === null
    ? e.nodeName === "BUTTON" && e.textContent === ""
    : e.nodeValue.trim() === "";
}
/** P7t @265641 —— 列表容器 */
function P7t(e: Node): boolean {
  return (
    e instanceof HTMLElement &&
    (e.tagName === "LI" || e.tagName === "OL" || e.tagName === "UL")
  );
}
/** O7t @265645 —— 单元格 */
function O7t(e: Node): boolean {
  return e instanceof HTMLElement && (e.tagName === "TD" || e.tagName === "TH");
}
/** F7t @265648 —— 所在 .katex → 外层 .katex-display（若有） */
function F7t(e: Node): Element | null {
  let n =
    (e instanceof HTMLElement ? e : e.parentElement)?.closest(".katex") ?? null;
  return n?.closest(".katex-display") ?? n;
}
/** B7t @265656 —— 选区是否含 .katex-html 可见字符（ZWSP 剔除后） */
function B7t(e: Range): boolean {
  return (
    (
      e.cloneContents().querySelector(".katex-html")?.textContent ?? ""
    ).replaceAll("\u200b", "") !== ""
  );
}

/* ================================================================== */
/* 【10】视口邻近门控（k7t）与滚动锚定（ty）                             */
/* ================================================================== */

/** zR @263979 —— 数学重绘标记 */
var zR = "data-redrawn";

/** @265002-265004 */
var k8e = "data-math-scroller",
  E8e = 1,
  S8e = new WeakMap<object, {
    observer: IntersectionObserver;
    listeners: Map<Element, (v: boolean) => void>;
    near: Set<Element>;
    told: Set<Element>;
  }>();
/** k7t @265005 —— 数学重绘门控：目标是否在滚动容器视口附近 */
function k7t(e: RefObject<HTMLElement | null>, t: boolean, n: (MathCost | undefined)[]): boolean {
  let [i, o] = B(!1);
  return (
    ni(() => {
      let r = e.current;
      if (!t || !r) {
        o(!1);
        return;
      }
      let s = r.closest(`[${k8e}]`);
      if (!s || typeof IntersectionObserver > "u") {
        o(!0);
        return;
      }
      let a = v7t(n),
        l = _4n(r, s, (c: boolean) => {
          if (!c) n.fill(void 0);
          o(c);
        });
      return () => {
        (l(), a());
      };
    }, [e, t, n]),
    t && i
  );
}
/** _4n @265031 —— IntersectionObserver 工厂（容器级共享） */
function _4n(e: HTMLElement, t: Element, n: (v: boolean) => void): () => void {
  let i = S8e.get(t);
  if (i === void 0) {
    let l = {
      observer: new IntersectionObserver(
        (c) => {
          for (let { target: d, isIntersecting: u } of c)
            if (u && l.listeners.has(d)) l.near.add(d);
            else l.near.delete(d);
          (_0(() => yre(l, t, !0)), setTimeout(yre, 0, l, t, !1));
        },
        { root: t, rootMargin: `${E8e * 100}% 0px` },
      ),
      listeners: new Map<Element, (v: boolean) => void>(),
      near: new Set<Element>(),
      told: new Set<Element>(),
    };
    (S8e.set(t, l), (i = l));
  }
  let { observer: o, listeners: r, near: s, told: a } = i;
  if ((r.set(e, n), o.observe(e), L7t(e, t))) (s.add(e), a.add(e), n(!0));
  return () => {
    (o.unobserve(e), r.delete(e), s.delete(e), a.delete(e));
  };
}
/** E7t @265056 —— 容器滚到 t（必要时） */
function E7t(e: HTMLElement, t: number): boolean {
  let { clientHeight: n, scrollHeight: i, scrollTop: o } = e;
  if (Math.abs(Math.min(t, i - n) - o) <= E8e * n || !I7t(e)) return !1;
  return ((e.scrollTop = t), wre(e), !0);
}
/** xre @265061 —— 滚到 t（instant 或 smooth） */
function xre(e: HTMLElement, t: number): void {
  if (I7t(e)) ((e.scrollTop = t), wre(e));
  else e.scrollTo({ top: t, behavior: "smooth" });
}
void E7t;
void xre;
/** I7t @265065 —— 容器内是否有 data-redrawn 元素 */
function I7t(e: HTMLElement): boolean {
  return e.querySelector(`[${zR}]`) !== null;
}
/** wre @265068 —— 滚动后重评邻近状态 */
function wre(e: HTMLElement): void {
  let t = S8e.get(e);
  if (t === void 0) return;
  for (let n of t.listeners.keys()) {
    let i = T7t(n, e, E8e);
    if (i === t.near.has(n)) continue;
    if (i) t.near.add(n);
    else t.near.delete(n);
    (t.observer.unobserve(n), t.observer.observe(n));
  }
  (yre(t, e, !0), setTimeout(yre, 0, t, e, !1));
}
/** yre @265080 —— 通知 listeners（told 去重） */
function yre({ listeners: e, near: t, told: n }: { listeners: Map<Element, (v: boolean) => void>; near: Set<Element>; told: Set<Element> }, i: Element, o: boolean): void {
  for (let r of n) if (!t.has(r) && !y4n(r)) (n.delete(r), e.get(r)?.(!1));
  for (let r of t)
    if (!n.has(r) && (!o || L7t(r, i))) (n.add(r), e.get(r)?.(!0));
}
/** L7t @265085 */
function L7t(e: Element, t: Element): boolean {
  return T7t(e, t, 0);
}
/** T7t @265088 —— e 是否在 t 的 n 倍高度范围内 */
function T7t(e: Element, t: Element, n: number): boolean {
  let i = e.getBoundingClientRect();
  if (i.width === 0 && i.height === 0) return !1;
  let o = t.getBoundingClientRect(),
    r = o.height * n;
  return i.bottom >= o.top - r && i.top <= o.bottom + r;
}
/** y4n @265095 —— 元素持有焦点/选区 */
function y4n(e: Element): boolean {
  let { activeElement: t } = e.ownerDocument!,
    n = e.ownerDocument!.getSelection();
  return (
    e.contains(t) ||
    (n !== null && (e.contains(n.anchorNode) || e.contains(n.focusNode)))
  );
}
/** @265103 */
var Y1 = 50;
/** xg @265104 —— 距底距离 */
function xg(e: HTMLElement): number {
  return e.scrollHeight - e.scrollTop - e.clientHeight;
}
/** 滚动协调 WeakMap（由外层 transcript scroller 注册；本文件只读消费）
 *  Sre/D7/kre @265152-265162 */
var I8e = new WeakMap<HTMLElement, () => void>(),
  Cre = new WeakMap<HTMLElement, { current: boolean }>();
function Sre(e: HTMLElement): void {
  I8e.get(e)?.();
}
function D7(e: HTMLElement): boolean {
  return Cre.get(e)?.current ?? !1;
}
function kre(e: HTMLElement): HTMLElement | null {
  let t = e.parentElement;
  while (t && !Cre.has(t)) t = t.parentElement;
  return t ?? null;
}

/** ty @265280 —— 滚动锚定：t 变化时补偿容器位移 */
function ty(e: RefObject<HTMLElement | null>, t: boolean, n: "top" | "bottom" = "bottom"): void {
  let i = G(t),
    o = G<(() => void) | undefined>(void 0);
  if (i.current !== t && e.current) o.current = E4n(e.current, n);
  ni(() => {
    ((i.current = t), o.current?.(), (o.current = void 0));
  }, [t]);
}
/** E4n @265288 —— 计算锚定补偿 */
function E4n(e: HTMLElement, t: "top" | "bottom"): (() => void) | undefined {
  let n = kre(e);
  if (!n) return;
  if (!D7(n) && xg(n) < Y1)
    return () => {
      n.scrollTop = n.scrollHeight;
    };
  let i = n.getBoundingClientRect(),
    o = e.getBoundingClientRect(),
    r: Node | undefined =
      o.top < i.bottom && (t === "top" || o.bottom > i.top)
        ? I4n(n, i, t === "top")
        : void 0,
    s = r && T8e(r)[t];
  return () => {
    let a = r?.isConnected && s !== void 0 ? Math.round(T8e(r)[t] - s) : 0;
    if (a !== 0) n.scrollTop += a;
    Sre(n);
  };
}
/** I4n @265308 —— 找锚定基准元素（跳过 sticky/隐藏消息） */
function I4n(e: HTMLElement, t: DOMRect, n: boolean): Node | undefined {
  let i = t.top - 1,
    o: Node | undefined;
  for (let r of e.querySelectorAll("[data-transcript-message]")) {
    let s = r.getBoundingClientRect();
    if (s.top >= t.bottom) break;
    if (s.top < i) {
      let a =
        n && s.bottom > i + 1 && (r as HTMLElement).style.visibility !== "hidden" && !D7t(r)
          ? N7t(r, i)
          : void 0;
      if (a) return a;
    } else if (D7t(r)) i = s.bottom;
    else if ((r as HTMLElement).style.visibility !== "hidden") return r;
    else o ??= r;
  }
  return o;
}
/** D7t @265326 —— sticky 元素 */
function D7t(e: Element): boolean {
  return e.ownerDocument.defaultView?.getComputedStyle(e).position === "sticky";
}
/** N7t @265329 —— 找被 sticky 遮挡的首个节点 */
function N7t(e: Element, t: number): Node | undefined {
  let n = e.ownerDocument!.defaultView;
  if (!n) return;
  for (let i of e.childNodes) {
    if (!(i instanceof n.Text) && !(i instanceof n.Element)) continue;
    let o = T8e(i);
    if (o.height === 0 || o.bottom <= t + 1) continue;
    if (i instanceof n.Text || o.top >= t) return i;
    let r = i.hasAttribute(zR) ? void 0 : N7t(i, t);
    if (r) return r;
  }
  return;
}
/** T8e @265342 —— 元素/文本节点 rect */
function T8e(e: Node): DOMRect {
  if ("getBoundingClientRect" in e) return (e as Element).getBoundingClientRect();
  let t = e.ownerDocument!.createRange();
  return (t.selectNodeContents(e), t.getBoundingClientRect());
}

/** _7n @266404 —— onScrollCapture：katex-display 滚动归零 */
function _7n(e: MdScrollEvent): void {
  let { target: t, currentTarget: n } = e;
  if (
    y7n(t) &&
    (t === n || t.classList.contains("katex-display")) &&
    t.scrollTop !== 0
  )
    t.scrollTop = 0;
}
/** y7n @266413 */
function y7n(e: EventTarget): e is Element & { scrollTop: number; classList: DOMTokenList } {
  return (
    typeof e === "object" && e !== null && "scrollTop" in e && "classList" in e
  );
}

/* ================================================================== */
/* 【11】DH —— markdown 引擎（原版 react-markdown @261514 等价实现）     */
/* ================================================================== */
/* 原管线：remarkParse(Xoe) → remarkPlugins → remarkRehype(lre/z3t) →
   rehypePlugins → urlTransform(vH 属性) → hast-util-to-jsx-runtime(bH)。
   raw 节点 → 文本（@261567-261569）。gfm 语法内置（A7 记录数据），
   数学语法由 h4n 注册的 micromarkExtensions 驱动（i7t/i8e 等价内置，
   i8e 的 math/inlineMath data 形状逐字段一致 @263980-264057）。       */

interface MdPosition { start: { offset: number; column: number }; end: { offset: number } }
interface MdData {
  hName?: string;
  hProperties?: Record<string, unknown>;
  hChildren?: MdNode[];
}
interface MdNode {
  type: string;
  value?: string;
  lang?: string | null;
  meta?: string | null;
  url?: string;
  title?: string | null;
  alt?: string;
  depth?: number;
  ordered?: boolean;
  start?: number | null;
  spread?: boolean;
  loose?: boolean;
  checked?: boolean | null;
  align?: Array<"left" | "center" | "right" | null>;
  tagName?: string;
  name?: string;
  properties?: Record<string, unknown>;
  children?: MdNode[];
  data?: MdData;
  position?: MdPosition;
}
interface HastText { type: "text"; value: string }
interface HastRaw { type: "raw"; value: string }
interface HastDoctype { type: "doctype" }
interface HastElement { type: "element"; tagName: string; properties: Record<string, unknown>; children: HastNode[] }
interface HastRoot { type: "root"; children: HastNode[] }
type HastNode = HastText | HastRaw | HastDoctype | HastElement | HastRoot;
type HastParent = HastElement | HastRoot;
type ComponentsMap = Record<string, ComponentType<any> | string>;
type UrlTransform = (url: string, key: string, node: HastNode) => string | undefined;
interface MdMouseEvent { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void }
interface MdScrollEvent { target: EventTarget; currentTarget: EventTarget }

interface DhProps {
  children?: string;
  className?: string;
  components?: ComponentsMap;
  disallowedElements?: string[];
  allowedElements?: string[];
  rehypePlugins?: unknown[];
  remarkPlugins?: unknown[];
  skipHtml?: boolean;
  unwrapDisallowed?: boolean;
  urlTransform?: UrlTransform;
}

/* ================================================================== */
/* 【9b】i7t/i8e/X6t —— 数学 micromark/mdast 扩展工厂（@264375/263980/  */
/*      264332，@264128-264646 逐辅助 1:1；h4n 原体注册路径 1:1 调用）   */
/* ================================================================== */

/** @264128 —— guardedMath 定位/判定常量与正则族 */
var a8e = 1024,
  N6t = 8192,
  M6t = "￿",
  hkn = new Set(["*", "_", "~"]),
  P6t = 64,
  O6t = new Set([" ", "\t", "\n", "(", "["]),
  pkn = /(^|\s)-{1,2}[A-Za-z]/,
  F6t = /\\[a-zA-z]|\^/,
  fkn = /\\[|.+*?0-9]/,
  T6t = /\\\|/g,
  mkn = /^\s*\|/,
  B6t =
    /(?:^|[^A-Za-z])(?:[a-z]*grep|rg|g?sed|awk|n?vim|emacs|regex[a-z]*|bre|captur[a-z]+|backref[a-z]*|copyright)(?![A-Za-z])|\\[1-9]|=~/i,
  gkn = /\\[\\|]/g,
  bkn = /([=<>+*/^(,&{[|]\s*)-(?=[A-Za-z]{1,3}(?![A-Za-z]))/g,
  vkn = /\\[sSdDwWbBnrt](?![A-Za-z])/,
  _kn = new Set(" \t\r\n.,;:!?)]*_~|-`[<"),
  z6t = /(?:(?<![_^])[-+*]|[=<>/^_({[,:;\\])$/,
  ykn =
    /[=!]~|&&|[@#"]|\\\\|(?:^|[\s(=,])'|[\s'"(/[=,;]\^(?!\{)|(?:^|[\s({|&])!$/,
  H6t = /\*\*|__|~~|\]\(|<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>|<[!?]/,
  xkn = String.raw`(?:[a-z](?:_[A-Za-z0-9])?|[A-Z](?:_[a-z0-9])?)`,
  s8e = String.raw`-?(?:\d+(?:[.,]\d+)*[A-Za-z]{0,2}|${xkn})[!']*`,
  l8e = String.raw`(?: ?[-+*/:] ?|, )`,
  R6t = `(?:${s8e}|\\(${s8e}(?:${l8e}${s8e})*\\))`,
  wkn = new RegExp(`^${R6t}(?:(?:${l8e}|(?=\\())${R6t})*$`),
  A6t = String.raw`(?:\d+(?:[.,]\d+)*[A-Za-z]{0,3}|[A-Za-z]{1,3})`,
  Ckn = new RegExp(`^[A-Z]\\(${A6t}(?:${l8e}${A6t})*\\)$`),
  Skn =
    /(?<![\\\p{L}])\p{L}{4}|[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]{2}|(?<!\\)%/u;

/** j6t @264152 —— 向前跳过强调字符取前一码 */
function j6t(e: string, t: number): string | undefined {
  let n = t - 1,
    i = t - 1 - 64;
  while (n >= 0 && hkn.has(e.charAt(n))) {
    if (n <= i) return e[n];
    n--;
  }
  return n >= 0 ? e[n] : void 0;
}
/** q6t @264165 —— 非法控制/占位字符 */
function q6t(e: string): boolean {
  return e > "\u007f" && e !== "￿";
}
/** K6t @264167 —— 公式尾部边界（空白/标点/EOF；反斜杠后 EOF/换行放行） */
function K6t(e: string, t: number): boolean {
  let n = e[t];
  if (n === "\\") {
    let i = e[t + 1];
    return i === void 0 || i === "\n" || i === "\r";
  }
  return n === void 0 || _kn.has(n) || q6t(n);
}
/** G6t @264178 —— 计算式形态（wkn/Ckn 单位表达式） */
function G6t(e: string): boolean {
  return !/^\d/.test(e) && (wkn.test(e) || Ckn.test(e));
}
/** Z6t @264182 —— brace 外自然语言/百分号怀疑判定 */
function Z6t(e: string): boolean {
  let t = 0,
    n = "";
  for (let i = 0; i < e.length; i++) {
    let o = e.charAt(i);
    if (o === "\\") {
      ((n += t === 0 ? e.slice(i, i + 2) : "  "), i++);
      continue;
    }
    if (o === "{") t++;
    else if (o === "}" && t > 0) t--;
    else if (t === 0) {
      n += o;
      continue;
    }
    n += " ";
  }
  return Skn.test(n);
}
/** kkn @264193 —— 括号失衡/孤立竖线 */
function kkn(e: string): boolean {
  let t = 0,
    n = 0,
    i = 0;
  for (let o = 0; o < e.length; o++) {
    let r = e[o];
    if (r === "\\") o++;
    else if (r === "(" || r === "[") t++;
    else if ((r === ")" || r === "]") && --t < 0) return true;
    else if (r === "{") n++;
    else if (r === "}" && --n < 0) return true;
    else if (r === "|") i++;
  }
  return t !== 0 || n !== 0 || (i % 2 === 1 && e.endsWith("|"));
}
/** Y6t @264203 —— 嵌套定界符怀疑（$/`/\(/正则字符类） */
function Y6t(e: string): boolean {
  return e.includes("$") || e.includes("`") || e.includes("\\(") || fkn.test(e);
}
/** d8e @264206 —— 强 markdown/regex/负数怀疑（先行排除） */
function d8e(e: string): boolean {
  return Y6t(e) || H6t.test(e) || (pkn.test(e) && !F6t.test(e));
}
/** W6t @264165 —— $$…$$ 块内容判定 */
function W6t(e: string, t: number, n: number, i: number): boolean {
  if (i - n > 200) return false;
  let o = j6t(e, t);
  if (o !== void 0 && !O6t.has(o)) return false;
  let r = e.slice(n, i);
  if (d8e(r)) return false;
  if (D6t.test(r) || ukn.test(r)) return true;
  let s = e[i + 2] ?? "",
    a = r.length === 1 && /^\s/.test(s) && e.slice(0, t).trim() === "";
  return (
    G6t(r) &&
    /[A-Za-z(]/.test(r) &&
    !a &&
    K6t(e, i + 2) &&
    !/[|[]/.test(s) &&
    (s !== "*" || e[t - 1] === "*") &&
    !B6t.test(e)
  );
}
/** D6t/ukn @264157 —— 高置信数学信号（\命令 与希腊字母/上下标） */
var D6t = /[\\^{}_=<>]|\\(?:int|sum|prod|frac|sqrt)/,
  ukn = /[\\^_]/;
/** U6t @264184 —— $…$ 行内公式判定 */
function U6t(e: string, t: number, n: number, i: number): boolean {
  if (i - n > 60) return false;
  let o = j6t(e, t);
  if (o !== void 0 && !O6t.has(o) && !q6t(o)) return false;
  if (!K6t(e, i + 1)) return false;
  let r = e.slice(n, i);
  if (r === "" || /^\s|\s$/.test(r)) return false;
  let s = r.match(T6t)?.length ?? 0,
    a =
      s > 0 && s % 2 === 0 && !mkn.test(e) && !B6t.test(e)
        ? r.replace(T6t, " ")
        : r;
  if (Y6t(a) || z6t.test(r) || ykn.test(r) || H6t.test(r) || kkn(r)) return false;
  let l = G6t(r);
  if (r[0] === "{" || (r[0] === "(" && !l && !F6t.test(r))) return false;
  return (
    l || ((D6t.test(r) || dkn.test(r)) && /[A-Za-z0-9\\]/.test(a) && !Z6t(r))
  );
}
/** dkn @264161 —— 反斜杠命令/希腊字母信号 */
var dkn = /\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|omega)/i;
/** c8e @264203 —— $$ 块体判定（长度 + 非 markdown + 数学特征） */
function c8e(e: string): boolean {
  return e.length <= 1024 && !d8e(e) && mre.test(e);
}
/** V6t @264206 —— \[ 块体判定（长度 + 归一后非 markdown/regex + 数学特征） */
function V6t(e: string): boolean {
  if (e.length > 8192) return false;
  let t = e.replace(gkn, " ").replace(bkn, "$1");
  return !d8e(t) && !vkn.test(t) && mre.test(e);
}
/** $6t @264211 —— $$ 单行块体判定（行尾悬挂符/自然语言排除） */
function $6t(e: string): boolean {
  return c8e(e) && !z6t.test(e.trimEnd()) && !Z6t(e);
}

/** @264319 —— X6t 依赖：gre=$ 码 / OH 换行 / h8e 非空白非引用 / Tkn 空白探针 */
var gre = 36,
  OH = /\r\n?|\n/g,
  h8e = /[^ \t>]/,
  Tkn: MmConstruct = {
    partial: true,
    tokenize(e, t, n) {
      return function i(o) {
        if (o === -2 || o === -1 || o === 32)
          return (e.enter("whitespace"), e.consume(o), e.exit("whitespace"), i);
        return o === null ? t(o) : n(o);
      };
    },
  };

/** X6t @264332 —— math from-markdown 包装：把 micromark-extension-math 的
 *  flow/text 构造包上 blockquote/lazy 行守卫（e=源文本, t=数学扩展）。 */
function X6t(e: string, t: MathMicromarkExtension): MathMicromarkExtension {
  let n;
  return {
    flow: {
      [gre]: ([t.flow?.[gre] ?? []] as unknown[])
        .flat()
        .map((i) =>
          Rkn(i as MmConstruct, (o, r) => {
            n ??= e.split(OH);
            let s = n[o - 1].slice(0, r);
            return !h8e.test(s) && PH(n, o - 1, s) !== -1;
          }),
        ),
    },
    text: { [gre]: ([t.text?.[gre] ?? []] as unknown[]).flat().map((i) => Akn(i as MmConstruct)) },
  };
}
/** Rkn @264350 —— flow 构造包装：记号起点行列 → 行守卫回调（非数学行 nok） */
function Rkn(e: MmConstruct, t: (line: number, column: number) => boolean): MmConstruct {
  return {
    ...e,
    tokenize(n, i, o) {
      let r = e.tokenize.call(this, n, i, o),
        s = p8e(this);
      return (a) => {
        let { line: l, column: c } = this.now();
        return t(l, c - 1 - s) ? r(a) : o(a);
      };
    },
  };
}
/** p8e @264366 —— 末事件 linePrefix 宽度 */
function p8e(e: MmTokenizeSelf): number {
  let t = e.events.at(-1);
  return t?.[1].type === "linePrefix" ? (t[1].end!.offset! - t[1].start!.offset!) : 0;
}
/** Akn @264371 —— text 构造包装：仅行首（previous 为空）时启用 */
function Akn(e: MmConstruct): MmConstruct {
  return {
    ...e,
    tokenize(t, n, i) {
      let o = e.tokenize.call(this, t, t.check(Tkn, n, i), i);
      return (r) => (this.previous === null ? o(r) : i(r));
    },
  };
}

/** @264374 —— J6t 依赖：转义闭括号 / 引导行前缀 */
var bre = 92;

/** J6t @264376 —— bracketMathBlock 流构造（\[ 围栏；concrete） */
function J6t(e: string): MmConstruct {
  return {
    name: "bracketMathBlock",
    concrete: true,
    tokenize(t, n, i) {
      return Mkn(this, e, t, n, i);
    },
  };
}
/** Mkn @264384 —— bracketMathBlock 记号器（行守卫 → fence → body → 闭栏） */
function Mkn(
  e: MmTokenizeSelf,
  t: string,
  n: MmEffects,
  i: MmStateFn,
  o: MmStateFn,
): MmStateFn {
  let r = p8e(e),
    s = -1;
  function a(y: number): unknown {
    let { offset: b, column: _ } = e.now();
    return ((s = Pkn(t, b, t.slice(b - _ + 1, b - r))), s === -1 ? o(y) : l(y));
  }
  function l(y: number): unknown {
    if (e.now().offset !== s) n.enter("mathFlow");
    return (
      n.enter("mathFlowFence"),
      n.enter("mathFlowFenceSequence"),
      n.consume(y),
      c
    );
  }
  function c(y: number): unknown {
    return (n.consume(y), n.exit("mathFlowFenceSequence"), d);
  }
  function d(y: number): unknown {
    if (Q6t(y)) return (n.enter("whitespace"), u(y));
    if ((n.exit("mathFlowFence"), e.interrupt)) return i(y);
    return e.now().offset > s ? g(y) : h(y);
  }
  function u(y: number): unknown {
    if (Q6t(y)) return (n.consume(y), u);
    return (n.exit("whitespace"), d(y));
  }
  function h(y: number): unknown {
    if (f(y)) return l(y);
    if (y === null) return g(y);
    if (y < -2)
      return (n.enter("lineEnding"), n.consume(y), n.exit("lineEnding"), h);
    return (n.enter("mathFlowValue"), p(y));
  }
  function p(y: number): unknown {
    if (y === null || y < -2 || f(y)) return (n.exit("mathFlowValue"), h(y));
    return (n.consume(y), p);
  }
  function f(y: number): boolean {
    return y === bre && e.now().offset === s;
  }
  function g(y: number): unknown {
    return (n.exit("mathFlow"), i(y));
  }
  return a;
}
/** Pkn @264421 —— 从 offset 起 / 行前缀 n 下找 \[ 闭栏（-1=无） */
function Pkn(e: string, t: number, n: string): number {
  if (!e.startsWith("\\[", t) || h8e.test(n)) return -1;
  let i = "",
    o = t + 2;
  for (;;) {
    OH.lastIndex = o;
    let r = OH.exec(e),
      s = OH.lastIndex,
      a = r?.index ?? e.length;
    if (i.length + a - o > N6t) return -1;
    let l = e.slice(o, a),
      c = o === t + 2;
    if (!c && (Z1.test(l) || Nkn.test(l))) return -1;
    let d = Dkn.exec(l)?.[0];
    if (d !== void 0)
      return !c && Z1.test(l.slice(d.length)) && V6t(i + d.slice(0, -2))
        ? o + d.length - 2
        : -1;
    if (r === null || !e.startsWith(n, s)) return -1;
    ((i += `${l}\n`),
      (o = s + n.length));
  }
}
/** Q6t @264459 —— 空白码（tab/虚拟空格/空格） */
function Q6t(e: number): boolean {
  return e === -2 || e === -1 || e === 32;
}

/** @264461 —— guardedMath 常量与正则族 */
var Okn = 36,
  Fkn = /^(?: {0,3}> ?)+/,
  Bkn = /[\r\n]/,
  zkn = /[\\{}^_=<>]/,
  f8e = String.raw`-?(?:\d+(?:[.,]\d+)*[a-z\u03b1-\u03c9]{0,2}|[a-z\u03b1-\u03c9])[!\u00b0]*`,
  n7t = String.raw`(?: ?[-+*/:\u00d7\u2212\u00b7\u00f7\u2264\u2265\u2260\u2248] ?|, )`,
  e7t = String.raw`(?:${f8e}|\(${f8e}(?:${n7t}${f8e})*\))`,
  Hkn = new RegExp(String.raw`^${e7t}(?:(?:${n7t}|(?=\())${e7t})*$`, "i"),
  Wkn = /^\d[\d.,]*(?:[a-z]{1,2}|\/[a-z]+)?[*_~)\]:;]*\s+\p{L}/iu,
  Ukn = /(?:(?<![_^])[-+*]|[=<>/^_({[,:\\×−·÷])\s*$/,
  Vkn = /[\p{Script=Latin}\p{Script=Greek}\p{N}$\\]/u;

/** jkn 定位结果（bodyStart/bodyEnd/end 均为文档绝对偏移） */
interface GuardedMathLoc { bodyStart: number; bodyEnd: number; end: number }

/** i7t @264468 —— guardedMath micromark 扩展（flow: \[ 块；text: $ 与 \( 行内守卫） */
function i7t(e: string): MathMicromarkExtension {
  let t: MmConstruct = {
    name: "guardedMath",
    tokenize(this: MmTokenizeSelf, n: MmEffects, i: MmStateFn, o: MmStateFn): MmStateFn {
      return $kn(this, e, n, i, o);
    },
  };
  return { flow: { [bre]: J6t(e) }, text: { [Okn]: t, [bre]: t } };
}
/** $kn @264478 —— guardedMath text 记号器：先定位（jkn）再按偏移吞记号 */
function $kn(
  e: MmTokenizeSelf,
  t: string,
  n: MmEffects,
  i: MmStateFn,
  o: MmStateFn,
): MmStateFn {
  let r: GuardedMathLoc;
  function s(u: number): unknown {
    let { offset: h, line: p } = e.now(),
      f = jkn(t, h, {
        afterLineEnding: e.previous === null || e.previous < -2,
        isLazyLine: e.previous !== null && e.parser.lazy[p] === true,
      });
    if (f === null) return o(u);
    return ((r = f), n.enter("mathText"), n.enter("mathTextSequence"), a(u));
  }
  function a(u: number): unknown {
    if (e.now().offset === r.bodyStart)
      return (n.exit("mathTextSequence"), n.enter("mathTextData"), l(u));
    return d(u, a);
  }
  function l(u: number): unknown {
    if (e.now().offset === r.bodyEnd)
      return (n.exit("mathTextData"), n.enter("mathTextSequence"), c(u));
    return d(u, l);
  }
  function c(u: number): unknown {
    if (e.now().offset === r.end)
      return (n.exit("mathTextSequence"), n.exit("mathText"), i(u));
    return d(u, c);
  }
  function d(u: number, h: MmStateFn): unknown {
    if (u === null || u < -2) return o(u);
    return (n.consume(u), h);
  }
  return s;
}
/** jkn @264509 —— 在 t 的 offset 处定位数学体（前后 1024+64 窗口） */
function jkn(e: string, t: number, n: { afterLineEnding: boolean; isLazyLine: boolean }): GuardedMathLoc | null {
  let i = qkn(e, t),
    o = e.slice(t, t + a8e + P6t),
    r = o.search(Bkn),
    s = r !== -1 || t + o.length === e.length,
    a = i + (r === -1 ? o : o.slice(0, r)),
    l = i.length,
    c: [number, number, number] | null = null;
  if (a.startsWith("$$", l) || a.startsWith("\\[", l)) {
    let u =
      s && !n.isLazyLine && (n.afterLineEnding || /^ {1,3}$/.test(i))
        ? Ykn(a, l, a[l] === "$" ? "$$" : "\\]")
        : null;
    c = u === null ? null : [l + 2, u, u + 2];
  } else if (a[l] === "$") {
    let u = Kkn(a, l);
    c = u === null ? null : [l + 1, u, u + 1];
  } else if (a[l + 1] === "(") {
    let u = Zkn(a, l);
    c = u === null ? null : [l + 2, u, u + 2];
  }
  if (c === null) return null;
  let d = t - l;
  return { bodyStart: c[0] + d, bodyEnd: c[1] + d, end: c[2] + d };
}
/** qkn @264543 —— 取行前缀（含 blockquote 剥离；跨块回退 M6t 哨兵） */
function qkn(e: string, t: number): string {
  let n = Math.max(0, t - a8e),
    i = e.slice(n, t),
    o =
      Math.max(
        i.lastIndexOf("\n"),
        i.lastIndexOf("\r"),
      ) + 1;
  if (o > 0 || n === 0) return i.slice(o).replace(Fkn, "");
  return M6t + i;
}
/** Kkn @264558 —— $…$ 闭栏定位（转义/相邻 $/数字首尾守卫） */
function Kkn(e: string, t: number): number | null {
  let n = e[t + 1];
  if (e[t - 1] === "$" || n === void 0 || n === " " || n === "$") return null;
  let i = e.indexOf("$", t + 1);
  while (i !== -1 && o7t(e, i)) i = e.indexOf("$", i + 1);
  if (
    i === -1 ||
    e[i - 1] === " " ||
    t7t(e[i + 1]) ||
    (t7t(n) && !Gkn(e, t, i)) ||
    !U6t(e, t, t + 1, i)
  )
    return null;
  return i;
}
/** Gkn @264579 —— 数字邻接公式的计算式豁免（Hkn 单位表达式） */
function Gkn(e: string, t: number, n: number): boolean {
  let i = e.slice(t + 1, n);
  return (
    !/[A-Za-z0-9]/.test(e[t - 1] ?? "") &&
    !Vkn.test(e[n + 1] ?? "") &&
    !Wkn.test(i) &&
    !Ukn.test(i) &&
    (Hkn.test(i) || zkn.test(i))
  );
}
/** Zkn @264590 —— \(…\) 闭栏定位 */
function Zkn(e: string, t: number): number | null {
  let n = t + 2;
  for (let i = e.indexOf(")", n); i !== -1; i = e.indexOf(")", i + 1))
    if (o7t(e, i, n)) {
      let o = i - 1;
      return o > n && W6t(e, t, n, o) ? o : null;
    }
  return null;
}
/** Ykn @264604 —— $$ / \] 闭栏定位（行内 trimEnd + 内容判定） */
function Ykn(e: string, t: number, n: string): number | null {
  let i = e.slice(t).trimEnd(),
    o = i.length - 2;
  return i.length > 4 &&
    i.indexOf(n, 2) === o &&
    (n === "$$" ? $6t(i.slice(2, o)) : c8e(i.slice(2, o)))
    ? t + o
    : null;
}
/** o7t @264614 —— t 处反斜杠转义奇偶（含起点 n） */
function o7t(e: string, t: number, n = 0): boolean {
  let i = 0;
  for (let o = t - 1; o >= n && e[o] === "\\"; o--) i++;
  return i % 2 === 1;
}
/** t7t @264620 —— 数字字符 */
function t7t(e: string | undefined): boolean {
  return e !== void 0 && e >= "0" && e <= "9";
}

/** i8e @263980 —— math fromMarkdown（mdast）扩展：mathFlow/mathText 事件 →
 *  math/inlineMath 节点（data.hName/hChildren 形状与 rehype 消费端一致）。 */
function i8e(): MdFromExtension {
  return {
    enter: { mathFlow: e, mathFlowFenceMeta: t, mathText: r },
    exit: {
      mathFlow: o,
      mathFlowFence: i,
      mathFlowFenceMeta: n,
      mathFlowValue: a,
      mathText: s,
      mathTextData: a,
    },
  };
  function e(this: MdFromCtx, l: MmToken): void {
    let c = {
      type: "element",
      tagName: "code",
      properties: { className: ["language-math", "math-display"] },
      children: [],
    };
    this.enter(
      {
        type: "math",
        meta: null,
        value: "",
        data: { hName: "pre", hChildren: [c] },
      },
      l,
    );
  }
  function t(this: MdFromCtx): void {
    this.buffer();
  }
  function n(this: MdFromCtx): void {
    let l = this.resume(),
      c = this.stack[this.stack.length - 1];
    (ms(c.type === "math"), ((c as { meta?: string }).meta = l));
  }
  function i(this: MdFromCtx): void {
    if (this.data.mathFlowInside) return;
    (this.buffer(), (this.data.mathFlowInside = true));
  }
  function o(this: MdFromCtx, l: MmToken): void {
    let c = this.resume().replace(/^(\r?\n|\r)|(\r?\n|\r)$/g, ""),
      d = this.stack[this.stack.length - 1];
    (ms(d.type === "math"), this.exit(l), ((d as { value?: string }).value = c));
    let u = (d.data!.hChildren as MdNode[])[0];
    (ms(u.type === "element"),
      ms(u.tagName === "code"),
      (u.children as MdNode[]).push({ type: "text", value: c }),
      (this.data.mathFlowInside = void 0));
  }
  function r(this: MdFromCtx, l: MmToken): void {
    (this.enter(
      {
        type: "inlineMath",
        value: "",
        data: {
          hName: "code",
          hProperties: { className: ["language-math", "math-inline"] },
          hChildren: [],
        },
      },
      l,
    ),
      this.buffer());
  }
  function s(this: MdFromCtx, l: MmToken): void {
    let c = this.resume(),
      d = this.stack[this.stack.length - 1];
    (ms(d.type === "inlineMath"),
      this.exit(l),
      ((d as { value?: string }).value = c),
      (d.data!.hChildren as MdNode[]).push({ type: "text", value: c }));
  }
  function a(this: MdFromCtx, l: MmToken): void {
    (this.config.enter.data.call(this, l), this.config.exit.data.call(this, l));
  }
}

interface RefDef { url: string; title: string | null }

/** Nkn/Dkn @264374-264375 —— \[ 数学块围栏 */
var Nkn = /^[ \t]*(?:>[ \t]*)*\\\[/,
  Dkn = /^(?:[^\\]|\\[^\]])*\\\]/;

/** parseMarkdown —— mdast 解析（CommonMark + gfm + 数学语法） */
function parseMarkdown(src: string, math: { inline: boolean; flow: boolean }): MdNode {
  // micromark 归一化：\r\n? → \n（逐行映射保持绝对偏移）
  const text = src.replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const lineStarts: number[] = [];
  let acc = 0;
  for (const l of lines) {
    lineStarts.push(acc);
    acc += l.length + 1;
  }
  const pos = (offset: number, end?: number): MdPosition => {
    let lo = 0;
    for (let i = 1; i < lineStarts.length; i++) if (lineStarts[i] <= offset) lo = i;
    return {
      start: { offset, column: offset - lineStarts[lo] + 1 },
      end: { offset: end ?? offset },
    };
  };
  const defs = new Map<string, RefDef>();
  const rootChildren: MdNode[] = [];
  const root: MdNode = { type: "root", children: rootChildren, position: pos(0, text.length) };
  const mathCode = (value: string): MdNode => ({
    type: "element",
    tagName: "code",
    properties: { className: ["language-math", "math-display"] },
    children: [{ type: "text", value }],
  });
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i++;
      continue;
    }
    const indent = lse(line);
    // 围栏代码（含 ```math）
    const fence = L5(line);
    if (fence !== null && indent <= 3) {
      const openIndent = lse(fence[1] ?? "");
      const info = fence[3] ?? "";
      const startOff = lineStarts[i] + (line.length - line.trimStart().length);
      let j = i + 1;
      const body: string[] = [];
      while (j < lines.length) {
        const cl = lines[j];
        const cf = MH.exec(cl.replace(/\r$/, ""));
        if (
          cf !== null &&
          cf[2][0] === fence[2][0] &&
          cf[2].length >= fence[2].length &&
          Z1.test(cf[3]) &&
          lse(cl) <= 3
        ) {
          j++;
          break;
        }
        body.push(cl.length > openIndent ? cl.slice(openIndent) : cl.replace(/^[ \t]+/, ""));
        j++;
      }
      const lang = info.trim().split(/\s+/)[0] ?? "";
      rootChildren.push({
        type: "code",
        lang: lang || null,
        meta: info.trim().slice(lang.length).trim() || null,
        value: body.join("\n"),
        position: pos(startOff, j < lines.length ? lineStarts[j] : text.length),
      });
      i = j;
      continue;
    }
    // 数学流：$$ 块（PH 闭合，@264302 同源）
    if (math.flow && u8e.test(line)) {
      const closer = PH(lines, i, "");
      if (closer !== -1) {
        const value = lines.slice(i + 1, closer).join("\n");
        rootChildren.push({
          type: "math",
          meta: null,
          value,
          // i8e @263992 —— hName pre + hChildren [code language-math math-display]
          data: {
            hName: "pre",
            hChildren: [mathCode(value)],
          },
          position: pos(lineStarts[i], lineStarts[closer] + lines[closer].length),
        });
        i = closer + 1;
        continue;
      }
    }
    // 数学流：\[ 块（J6t bracketMathBlock @264376 等价）
    if (math.flow && Nkn.test(line)) {
      let j = i;
      const body: string[] = [];
      let closed = false;
      while (j < lines.length) {
        const l2 = lines[j].replace(/^ {0,3}(?:>[ \t]*)*/, "");
        if (j > i) body.push(l2);
        if (j > i && Dkn.test(l2)) {
          closed = true;
          j++;
          break;
        }
        j++;
      }
      if (closed) {
        const value = body.join("\n").replace(/\\\]\s*$/, "");
        rootChildren.push({
          type: "math",
          meta: null,
          value,
          data: { hName: "pre", hChildren: [mathCode(value)] },
          position: pos(lineStarts[i], lineStarts[j - 1] + lines[j - 1].length),
        });
        i = j;
        continue;
      }
    }
    // ATX 标题
    const h = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*#*[ \t]*$/.exec(line);
    if (h) {
      rootChildren.push({
        type: "heading",
        depth: h[1].length,
        children: inline(h[2] ?? "", lineStarts[i], math, defs),
        position: pos(lineStarts[i], lineStarts[i] + line.length),
      });
      i++;
      continue;
    }
    // thematic break
    if (T5(line.replace(/\r$/, ""))) {
      rootChildren.push({ type: "thematicBreak", position: pos(lineStarts[i], lineStarts[i] + line.length) });
      i++;
      continue;
    }
    // 引用块
    if (/^ {0,3}>/.test(line)) {
      const inner: string[] = [];
      let j = i;
      while (j < lines.length && (/^ {0,3}>/.test(lines[j]) || (lines[j].trim() !== "" && inner.length > 0))) {
        inner.push(lines[j].replace(/^ {0,3}>[ \t]?/, ""));
        j++;
      }
      const sub = parseMarkdown(inner.join("\n"), math);
      rootChildren.push({
        type: "blockquote",
        children: sub.children ?? [],
        position: pos(lineStarts[i], lineStarts[j - 1] + lines[j - 1].length),
      });
      i = j;
      continue;
    }
    // 列表（gfm 任务列表；同标记延续，异标记断开，深缩进嵌套归入上一项）
    const item = s7n(line);
    if (item) {
      const listStart = i;
      const firstMarker = HR.exec(line)![2];
      const items: { lines: string[]; loose: boolean; startOff: number; indent: number }[] = [];
      let j = i;
      let loose = false;
      let lastBlank = false;
      while (j < lines.length) {
        const l2 = lines[j];
        if (l2.trim() === "") {
          lastBlank = true;
          j++;
          continue;
        }
        const it2 = s7n(l2);
        const lse2 = lse(l2);
        if (it2 && (lse2 <= 3 || items.length === 0)) {
          if (items.length > 0 && lse2 > items[items.length - 1].indent) {
            // 嵌套列表 → 归入上一项内容（子解析递归处理）
            items[items.length - 1].lines.push(l2);
            lastBlank = false;
            j++;
            continue;
          }
          const nextMarker = HR.exec(l2)![2];
          if (items.length > 0 && !sameMarker(firstMarker, nextMarker)) break;
          if (lastBlank) loose = true;
          lastBlank = false;
          items.push({
            lines: [l2.slice(Math.min(it2.column, l2.length))],
            loose: false,
            startOff: j,
            indent: lse2,
          });
          j++;
          continue;
        }
        if (items.length > 0 && lse2 >= item.column - 1) {
          if (lastBlank) {
            loose = true;
            items[items.length - 1].loose = true;
          }
          lastBlank = false;
          items[items.length - 1].lines.push(l2.slice(Math.min(item.column, lse2)));
          j++;
          continue;
        }
        break;
      }
      const ordered = /\d/.test(firstMarker[0]);
      const numericStart = ordered ? parseInt(firstMarker, 10) : null;
      const liChildren: MdNode[] = items.map((it3) => {
        // gfm 任务列表：首行 [ ] / [x] 前缀
        let checked: boolean | null = null;
        let contentLines = it3.lines;
        const tm = /^(\[[ xX]\])[ \t]+/.exec(contentLines[0] ?? "");
        if (tm) {
          checked = tm[1] !== "[ ]";
          contentLines = [contentLines[0].slice(tm[0].length), ...contentLines.slice(1)];
        }
        const sub = parseMarkdown(contentLines.join("\n"), math);
        const children = sub.children ?? [];
        return {
          type: "listItem",
          loose: it3.loose || loose,
          checked,
          children: children.length > 0 ? children : [{ type: "paragraph", children: [] }],
          position: pos(lineStarts[it3.startOff]),
        };
      });
      const endLine = Math.min(j, lines.length - 1);
      rootChildren.push({
        type: "list",
        ordered,
        start: numericStart,
        loose,
        children: liChildren,
        position: pos(lineStarts[listStart], lineStarts[endLine] + lines[endLine].length),
      });
      i = j;
      continue;
    }
    // 表格（gfm）
    if (line.includes("|") && i + 1 < lines.length) {
      const delim = /^ {0,3}\|?[ \t]*:?-{1,}:?[ \t]*(?:\|[ \t]*:?-{1,}:?[ \t]*)*\|?[ \t]*$/.exec(lines[i + 1]);
      if (delim) {
        const splitRow = (l2: string): string[] => {
          let s2 = l2.trim();
          if (s2.startsWith("|")) s2 = s2.slice(1);
          if (s2.endsWith("|") && !s2.endsWith("\\|")) s2 = s2.slice(0, -1);
          const cells: string[] = [];
          let cur = "";
          for (let c2 = 0; c2 < s2.length; c2++) {
            if (s2[c2] === "\\" && (s2[c2 + 1] === "|" || s2[c2 + 1] === "\\")) {
              cur += s2[c2] + s2[c2 + 1];
              c2++;
              continue;
            }
            if (s2[c2] === "|") {
              cells.push(cur);
              cur = "";
              continue;
            }
            cur += s2[c2];
          }
          cells.push(cur);
          return cells.map((x2) => x2.trim());
        };
        const header = splitRow(line);
        const alignRow = splitRow(lines[i + 1]);
        const align: Array<"left" | "center" | "right" | null> = alignRow.map((c3) => {
          const left = c3.startsWith(":");
          const right = c3.endsWith(":");
          return left && right ? "center" : right ? "right" : left ? "left" : null;
        });
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].includes("|") && lines[j].trim() !== "") {
          rows.push(splitRow(lines[j]));
          j++;
        }
        const rowNodes: MdNode[] = rows.map((r3, rIdx) => ({
          type: "tableRow",
          children: r3.map((cell, cIdx) => ({
            type: "tableCell",
            children: inline(cell, lineStarts[Math.min(i + 2 + rIdx, lines.length - 1)], math, defs),
          })),
        }));
        rootChildren.push({
          type: "table",
          align: align.slice(0, header.length),
          children: [
            {
              type: "tableRow",
              children: header.map((cell, cIdx) => ({
                type: "tableCell",
                children: inline(cell, lineStarts[i], math, defs),
              })),
            },
            ...rowNodes,
          ],
          position: pos(lineStarts[i], lineStarts[j - 1] + lines[j - 1].length),
        });
        i = j;
        continue;
      }
    }
    // HTML 块（t7n 标签 → raw；DH @261567 raw 渲染为文本）
    if (t7n.test(line)) {
      const w0 = t7n.exec(line)!;
      const terminator = w0.groups?.tag === "!--" ? /-->/ : n7n;
      const htmlLines: string[] = [];
      let j = i;
      while (j < lines.length) {
        htmlLines.push(lines[j]);
        if (terminator.test(lines[j])) {
          j++;
          break;
        }
        j++;
      }
      rootChildren.push({
        type: "html",
        value: htmlLines.join("\n"),
        position: pos(lineStarts[i], lineStarts[j - 1] + lines[j - 1].length),
      });
      i = j;
      continue;
    }
    // 缩进代码
    if (indent >= 4) {
      const body: string[] = [];
      let j = i;
      while (j < lines.length && (lines[j].trim() === "" || lse(lines[j]) >= 4)) {
        body.push(lines[j].slice(4));
        j++;
      }
      while (body.length > 0 && body[body.length - 1].trim() === "") body.pop();
      rootChildren.push({
        type: "code",
        lang: null,
        meta: null,
        value: body.join("\n"),
        position: pos(lineStarts[i], lineStarts[j - 1] + lines[j - 1].length),
      });
      i = j;
      continue;
    }
    // 引用定义 [label]: url "title"
    if (o7n.test(line)) {
      let j = i;
      let consumed = false;
      while (j < lines.length && lines[j].trim() !== "" && /^ {0,3}\[([^\]]+)\]:/.test(lines[j])) {
        const defMatch = /^ {0,3}\[([^\]]+)\]:[ \t]*(.*)$/.exec(lines[j])!;
        let rest = defMatch[2];
        let url: string;
        let title: string | null = null;
        const angle = /^<([^>]*)>(?:[ \t]+(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\(((?:[^)\\]|\\.)*)\))?)?[ \t]*$/.exec(rest);
        if (angle) {
          url = angle[1];
          title = angle[2] ?? angle[3] ?? angle[4] ?? null;
        } else {
          const sp = rest.search(/[ \t]/);
          if (sp === -1) {
            url = rest;
          } else {
            url = rest.slice(0, sp);
            const tRest = rest.slice(sp).trim();
            const tm = /^"((?:[^"\\]|\\.)*)"|^'((?:[^'\\]|\\.)*)'|^\(((?:[^)\\]|\\.)*)\)/.exec(tRest);
            if (tm) title = tm[1] ?? tm[2] ?? tm[3] ?? null;
          }
        }
        const label = defMatch[1].toLowerCase().replace(/\s+/g, " ");
        if (!defs.has(label)) defs.set(label, { url, title });
        consumed = true;
        j++;
      }
      if (consumed) {
        i = j;
        continue;
      }
    }
    // 段落（收集至空行/块起始）
    const paraLines: string[] = [];
    let j2 = i;
    while (j2 < lines.length && lines[j2].trim() !== "") {
      const l3 = lines[j2];
      if (j2 > i) {
        if (T5(l3.replace(/\r$/, "")) || /^ {0,3}#{1,6}[ \t]/.test(l3) || /^ {0,3}>/.test(l3)) break;
        const it4 = s7n(l3);
        if (it4 && lse(l3) <= 3) break;
        if (L5(l3) !== null && lse(l3) <= 3) break;
        if (math.flow && u8e.test(l3.replace(/\r$/, ""))) break;
      }
      paraLines.push(l3);
      j2++;
    }
    rootChildren.push({
      type: "paragraph",
      children: inline(paraLines.join("\n"), lineStarts[i], math, defs),
      position: pos(lineStarts[i], lineStarts[j2 - 1] + lines[j2 - 1].length),
    });
    i = j2;
  }
  return root;
}

/** sameMarker —— 列表标记一致性（有序同分隔符 / 无序同符号），异则断列表 */
function sameMarker(a: string, b: string): boolean {
  const aOrdered = /\d/.test(a[0]);
  const bOrdered = /\d/.test(b[0]);
  if (aOrdered !== bOrdered) return !1;
  if (!aOrdered) return a[0] === b[0];
  return a[a.length - 1] === b[b.length - 1];
}

/** inline —— 行内解析（CommonMark + gfm + 数学） */
function inline(src: string, baseOffset: number, math: { inline: boolean; flow: boolean }, defs: Map<string, RefDef>): MdNode[] {
  const out: MdNode[] = [];
  let i = 0;
  const at = (n: number): string | undefined => src[i + n];
  const push = (node: MdNode, start: number, end: number) => {
    node.position = {
      start: { offset: baseOffset + start, column: start + 1 },
      end: { offset: baseOffset + end },
    };
    out.push(node);
  };
  const mathInlineNode = (value: string): MdNode => ({
    type: "inlineMath",
    value,
    // i8e @264031 —— inlineMath data（hName code language-math math-inline）
    data: {
      hName: "code",
      hProperties: { className: ["language-math", "math-inline"] },
      hChildren: [],
    },
  });
  let textStart = i;
  const flushText = (end: number) => {
    if (end > textStart) {
      push({ type: "text", value: src.slice(textStart, end) }, textStart, end);
    }
  };
  while (i < src.length) {
    const ch = src[i];
    // 硬换行（两空格 / 反斜杠）与软换行
    if (ch === "\n") {
      if (/[ \t]{2,}$/.test(src.slice(textStart, i)) || (i > 0 && src[i - 1] === "\\")) {
        flushText(src[i - 1] === "\\" ? i - 1 : i);
        const last = out[out.length - 1];
        if (last?.type === "text") last.value = (last.value ?? "").replace(/[ \t]{2,}$/, "");
        push({ type: "break" }, i - 1, i + 1);
        i++;
        textStart = i;
        continue;
      }
      flushText(i);
      push({ type: "text", value: "\n" }, i, i + 1);
      i++;
      textStart = i;
      continue;
    }
    // 反斜杠转义（标点）
    if (ch === "\\" && at(1) !== void 0 && /[!-/:-@[-`{-~]/.test(at(1) ?? "")) {
      flushText(i);
      push({ type: "text", value: at(1)! }, i, i + 2);
      i += 2;
      textStart = i;
      continue;
    }
    // 行内代码
    if (ch === "`") {
      let run = 0;
      while (at(run) === "`") run++;
      const close = src.indexOf("`".repeat(run), i + run);
      if (close !== -1) {
        flushText(i);
        let value = src.slice(i + run, close);
        if (value.length >= 2 && value.startsWith(" ") && value.endsWith(" ") && !/^[ \t]+$/.test(value)) value = value.slice(1, -1);
        push({ type: "inlineCode", value }, i, close + run);
        i = close + run;
        textStart = i;
        continue;
      }
      i += run;
      continue;
    }
    // 数学（$ / $$，u4n 启发式）
    if (math.inline && (ch === "$")) {
      let run = 0;
      while (at(run) === "$") run++;
      if (run === 1 || run === 2) {
        const closer = src.indexOf("$".repeat(run), i + run);
        if (closer !== -1) {
          const value = src.slice(i + run, closer);
          const ok = value.length > 0 && !/^\s/.test(value) && !/\s$/.test(value);
          if (ok) {
            flushText(i);
            push(mathInlineNode(value), i, closer + run);
            i = closer + run;
            textStart = i;
            continue;
          }
        }
      }
      i += run;
      continue;
    }
    // 数学（\( \) / \[ \]）
    if (math.inline && ch === "\\" && (at(1) === "(" || at(1) === "[")) {
      const closerCh = at(1) === "(" ? "\\)" : "\\]";
      const close = src.indexOf(closerCh, i + 2);
      if (close !== -1) {
        const value = src.slice(i + 2, close);
        if (value.length > 0) {
          flushText(i);
          push(mathInlineNode(value), i, close + 2);
          i = close + 2;
          textStart = i;
          continue;
        }
      }
      i += 2;
      continue;
    }
    // 图片
    if (ch === "!" && at(1) === "[") {
      const parsed = parseLinkLike(src, i + 1, defs);
      if (parsed) {
        flushText(i);
        push({ type: "image", url: parsed.url, title: parsed.title, alt: parsed.label }, i, parsed.end);
        i = parsed.end;
        textStart = i;
        continue;
      }
    }
    // 链接
    if (ch === "[") {
      const parsed = parseLinkLike(src, i, defs);
      if (parsed) {
        flushText(i);
        push(
          {
            type: "link",
            url: parsed.url,
            title: parsed.title,
            children: inline(parsed.label, baseOffset + i + 1, math, defs),
          },
          i,
          parsed.end,
        );
        i = parsed.end;
        textStart = i;
        continue;
      }
    }
    // 自动链接 <scheme:...> / 行内 HTML（→ raw）
    if (ch === "<") {
      const auto = /^<([a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^<>\s]*)>/.exec(src.slice(i));
      if (auto) {
        flushText(i);
        push({ type: "link", url: auto[1], title: null, children: [{ type: "text", value: auto[1] }] }, i, i + auto[0].length);
        i += auto[0].length;
        textStart = i;
        continue;
      }
      const tag = /^<\/?[a-zA-Z][^>]*>/.exec(src.slice(i));
      if (tag) {
        flushText(i);
        push({ type: "html", value: tag[0] }, i, i + tag[0].length);
        i += tag[0].length;
        textStart = i;
        continue;
      }
    }
    // gfm 自动链接
    if ((ch === "h" && /^https?:\/\//.test(src.slice(i))) || (ch === "w" && /^www\./.test(src.slice(i)))) {
      const m2 = /^https?:\/\/[^\s<]+|^www\.[^\s<]+/.exec(src.slice(i))!;
      let urlText = m2[0].replace(/[.,;:!?)\]]+$/, "");
      if (!/\b[\d.]+$/.test(urlText)) {
        flushText(i);
        const url = urlText.startsWith("www.") ? `http://${urlText}` : urlText;
        push({ type: "link", url, title: null, children: [{ type: "text", value: urlText }] }, i, i + urlText.length);
        i += urlText.length;
        textStart = i;
        continue;
      }
    }
    i++;
  }
  flushText(src.length);
  return applyEmphasis(out);
}

/** parseLinkLike —— [text](url "title") / [text][ref] / [ref]（引用定义） */
function parseLinkLike(src: string, i: number, defs: Map<string, RefDef>): { url: string; title: string | null; label: string; end: number } | null {
  const close = matchBracket(src, i);
  if (close === -1) return null;
  const label = src.slice(i + 1, close);
  let j = close + 1;
  if (src[j] === "(") {
    const inner = matchParen(src, j);
    if (inner !== -1) {
      const dest = src.slice(j + 1, inner).trim();
      let url: string;
      let title: string | null = null;
      const mm2 = /^<([^>]*)>(?:[ \t]+(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\(((?:[^)\\]|\\.)*)\)))?[ \t]*$/.exec(dest);
      if (mm2) {
        url = mm2[1];
        title = mm2[2] ?? mm2[3] ?? mm2[4] ?? null;
      } else {
        const sp = dest.search(/[ \t]/);
        if (sp === -1) url = dest;
        else {
          url = dest.slice(0, sp);
          const tr = dest.slice(sp).trim();
          const tm = /^"((?:[^"\\]|\\.)*)"|^'((?:[^'\\]|\\.)*)'|^\(((?:[^)\\]|\\.)*)\)/.exec(tr);
          if (tm) title = tm[1] ?? tm[2] ?? tm[3] ?? null;
        }
      }
      return { url, title, label, end: inner + 1 };
    }
  }
  // 引用式 [text][ref] / [text][] / [ref]
  let refLabel: string | null;
  if (src[j] === "[") {
    const c2 = src.indexOf("]", j + 1);
    if (c2 === -1) return null;
    refLabel = (src.slice(j + 1, c2).trim() || label.trim()).toLowerCase().replace(/\s+/g, " ");
    j = c2 + 1;
  } else {
    refLabel = label.trim().toLowerCase().replace(/\s+/g, " ");
  }
  const def = defs.get(refLabel);
  if (def) return { url: def.url, title: def.title, label, end: j };
  return null;
}
function matchBracket(src: string, i: number): number {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "\\") {
      j++;
      continue;
    }
    if (src[j] === "[") depth++;
    else if (src[j] === "]") {
      depth--;
      if (depth === 0) return j;
    }
  }
  return -1;
}
function matchParen(src: string, i: number): number {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "\\") {
      j++;
      continue;
    }
    if (src[j] === "(") depth++;
    else if (src[j] === ")") {
      depth--;
      if (depth === 0) return j;
    }
  }
  return -1;
}

/* --- 强调/删除线（*、_、~~；CommonMark 左右翼规则简化实现） --- */

type EmSeg =
  | { kind: "text"; value: string }
  | { kind: "node"; node: MdNode }
  | { kind: "delim"; ch: string; len: number; canOpen: boolean; canClose: boolean };

/** applyEmphasis —— 文本节点中的定界符折叠为 em/strong/del 节点 */
function applyEmphasis(nodes: MdNode[]): MdNode[] {
  const out: MdNode[] = [];
  for (const n of nodes) {
    if (n.type === "text") out.push(...emphasizeText(n.value ?? ""));
    else out.push(n);
  }
  return out;
}

function emphasizeText(s: string): MdNode[] {
  const punct = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
  const segs: EmSeg[] = [];
  let i = 0;
  let textStart = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "*" || ch === "_" || ch === "~") {
      let run = 0;
      while (s[i + run] === ch) run++;
      if (i > textStart) segs.push({ kind: "text", value: s.slice(textStart, i) });
      const before = s[i - 1] ?? "";
      const after = s[i + run] ?? "";
      const left = after !== "" && !/\s/.test(after);
      const right = before !== "" && !/\s/.test(before);
      const pB = before !== "" && punct.test(before);
      const pA = after !== "" && punct.test(after);
      let canOpen: boolean;
      let canClose: boolean;
      if (ch === "~") {
        canOpen = canClose = run >= 1 && run <= 2;
      } else if (ch === "_") {
        canOpen = left && (!right || pB);
        canClose = right && (!left || pA);
      } else {
        canOpen = left;
        canClose = right;
      }
      segs.push({ kind: "delim", ch, len: run, canOpen, canClose });
      i += run;
      textStart = i;
      continue;
    }
    i++;
  }
  if (textStart < s.length) segs.push({ kind: "text", value: s.slice(textStart) });
  // 反复折叠最内层配对（栈匹配）
  let changed = true;
  while (changed) {
    changed = false;
    const open: Array<{ idx: number; ch: string; len: number }> = [];
    for (let idx = 0; idx < segs.length; idx++) {
      const seg = segs[idx];
      if (seg.kind !== "delim") continue;
      if (seg.canClose) {
        for (let b = open.length - 1; b >= 0; b--) {
          const o = open[b];
          if (o.ch !== seg.ch) continue;
          const len = Math.min(o.len, seg.len, seg.ch === "~" ? 2 : o.len >= 2 ? 2 : 1);
          if (len < 1) continue;
          if (idx <= o.idx + 1) {
            // 空对（如 a ** b）→ 丢弃 opener 继续找
            open.splice(b, 1);
            continue;
          }
          const type = seg.ch === "~" ? "delete" : len >= 2 ? "strong" : "emphasis";
          const innerNodes = segsToNodes(segs.slice(o.idx + 1, idx));
          const repl: EmSeg[] = [];
          if (o.len > len) repl.push({ kind: "delim", ch: o.ch, len: o.len - len, canOpen: true, canClose: false });
          repl.push({ kind: "node", node: { type, children: innerNodes } });
          if (seg.len > len) repl.push({ kind: "delim", ch: seg.ch, len: seg.len - len, canOpen: false, canClose: true });
          segs.splice(o.idx, idx - o.idx + 1, ...repl);
          changed = true;
          break;
        }
        if (changed) break;
      }
      if (seg.canOpen) open.push({ idx, ch: seg.ch, len: seg.len });
    }
  }
  return segsToNodes(segs);
}

function segsToNodes(segs: EmSeg[]): MdNode[] {
  const out: MdNode[] = [];
  for (const seg of segs) {
    if (seg.kind === "text") out.push({ type: "text", value: seg.value });
    else if (seg.kind === "node") out.push(seg.node);
    else out.push({ type: "text", value: seg.ch.repeat(seg.len) });
  }
  return out;
}

/** mdast → hast（remarkRehype lre/z3t 等价 @261523） */
function mdastToHast(node: MdNode): HastNode {
  switch (node.type) {
    case "root":
      return { type: "root", children: (node.children ?? []).map(mdastToHast) };
    case "paragraph":
      return { type: "element", tagName: "p", properties: {}, children: (node.children ?? []).map(mdastToHast) };
    case "heading":
      return { type: "element", tagName: `h${node.depth ?? 1}`, properties: {}, children: (node.children ?? []).map(mdastToHast) };
    case "thematicBreak":
      return { type: "element", tagName: "hr", properties: {}, children: [] };
    case "blockquote":
      return { type: "element", tagName: "blockquote", properties: {}, children: (node.children ?? []).map(mdastToHast) };
    case "list": {
      const items = (node.children ?? []).map(mdastToHast);
      return {
        type: "element",
        tagName: node.ordered ? "ol" : "ul",
        properties: node.ordered && node.start != null && node.start !== 1 ? { start: node.start } : {},
        children: items,
      };
    }
    case "listItem": {
      const children: HastNode[] = [];
      if (node.checked !== null && node.checked !== void 0) {
        children.push({
          type: "element",
          tagName: "input",
          properties: { type: "checkbox", disabled: true, checked: node.checked },
          children: [],
        });
      }
      for (const c of node.children ?? []) {
        const h = mdastToHast(c);
        if (c.type === "paragraph") {
          if (c.loose ?? node.loose) children.push(h);
          else children.push(...(h as HastParent).children);
        } else {
          children.push(h);
        }
      }
      const props: Record<string, unknown> = {};
      if (node.checked !== null && node.checked !== void 0) props.className = ["task-list-item"];
      return { type: "element", tagName: "li", properties: props, children };
    }
    case "code": {
      const className = (node.data?.hProperties?.className as string[] | undefined) ?? (node.lang ? [`language-${node.lang}`] : undefined);
      const codeChildren = node.data?.hChildren ? node.data.hChildren.map(mdastToHast) : [{ type: "text", value: node.value ?? "" } as HastNode];
      const codeEl: HastNode = {
        type: "element",
        tagName: "code",
        properties: className ? { className } : {},
        children: codeChildren,
      };
      return { type: "element", tagName: "pre", properties: {}, children: [codeEl] };
    }
    case "inlineCode": {
      const className = node.data?.hProperties?.className as string[] | undefined;
      const kids = node.data?.hChildren ? node.data.hChildren.map(mdastToHast) : [{ type: "text", value: node.value ?? "" } as HastNode];
      return { type: "element", tagName: node.data?.hName ?? "code", properties: className ? { className } : {}, children: kids };
    }
    case "math": {
      // i8e @263992 —— hName pre + hChildren [code language-math math-display]
      return {
        type: "element",
        tagName: node.data?.hName ?? "pre",
        properties: { ...(node.data?.hProperties ?? {}) },
        children: (node.data?.hChildren ?? []).map(mdastToHast),
      };
    }
    case "inlineMath": {
      return {
        type: "element",
        tagName: node.data?.hName ?? "code",
        properties: { ...(node.data?.hProperties ?? {}) },
        children: (node.data?.hChildren ?? []).map(mdastToHast),
      };
    }
    case "link":
      return {
        type: "element",
        tagName: "a",
        properties: { href: node.url, ...(node.title ? { title: node.title } : {}) },
        children: (node.children ?? []).map(mdastToHast),
      };
    case "image":
      return {
        type: "element",
        tagName: "img",
        properties: { src: node.url, alt: node.alt ?? "", ...(node.title ? { title: node.title } : {}) },
        children: [],
      };
    case "emphasis":
      return { type: "element", tagName: "em", properties: {}, children: (node.children ?? []).map(mdastToHast) };
    case "strong":
      return { type: "element", tagName: "strong", properties: {}, children: (node.children ?? []).map(mdastToHast) };
    case "delete":
      return { type: "element", tagName: "del", properties: {}, children: (node.children ?? []).map(mdastToHast) };
    case "break":
      return { type: "element", tagName: "br", properties: {}, children: [] };
    case "table": {
      const rows = node.children ?? [];
      const [head, ...body] = rows;
      const mkCell = (c: MdNode, tag: string, idx: number): HastNode => {
        const a = node.align?.[idx];
        return {
          type: "element",
          tagName: tag,
          properties: a ? { style: `text-align: ${a}` } : {},
          children: (c.children ?? []).map(mdastToHast),
        };
      };
      const thead: HastNode = {
        type: "element",
        tagName: "thead",
        properties: {},
        children: [{
          type: "element",
          tagName: "tr",
          properties: {},
          children: (head?.children ?? []).map((c, idx) => mkCell(c, "th", idx)),
        }],
      };
      const tbody: HastNode = {
        type: "element",
        tagName: "tbody",
        properties: {},
        children: body.map((r) => ({
          type: "element",
          tagName: "tr",
          properties: {},
          children: (r.children ?? []).map((c, idx) => mkCell(c, "td", idx)),
        })),
      };
      return { type: "element", tagName: "table", properties: {}, children: [thead, tbody] };
    }
    case "html":
      return { type: "raw", value: node.value ?? "" };
    case "text": {
      const value = decodeEntities(node.value ?? "");
      if (node.data?.hName) {
        // w8e @264771 —— 数学降级：text + hName=UR + isBlock
        return {
          type: "element",
          tagName: node.data.hName,
          properties: { ...(node.data.hProperties ?? {}) },
          children: [{ type: "text", value }],
        };
      }
      return { type: "text", value };
    }
    default: {
      // data.hName 泛化（w8e/inlineMath 覆盖路径）与 hChildren element 字面量
      if (node.tagName) {
        return {
          type: "element",
          tagName: node.tagName,
          properties: { ...(node.properties ?? {}) },
          children: (node.children ?? []).map(mdastToHast),
        };
      }
      if (node.data?.hName) {
        return {
          type: "element",
          tagName: node.data.hName,
          properties: { ...(node.data.hProperties ?? {}) },
          children: node.data.hChildren
            ? node.data.hChildren.map(mdastToHast)
            : (node.children ?? []).map(mdastToHast),
        };
      }
      return { type: "element", tagName: "span", properties: {}, children: (node.children ?? []).map(mdastToHast) };
    }
  }
}

/** decodeEntities —— 字符引用解码（micromark decode 等价，常用子集） */
function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
  return s
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e2: string) => named[e2])
    .replace(/&#(\d+);/g, (m0, d: string) => {
      const n = parseInt(d, 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m0;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (m0, hx: string) => {
      const n = parseInt(hx, 16);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m0;
    });
}

/** bH @261556 —— hast → React（hast-util-to-jsx-runtime 等价；含 vH urlTransform
 *  访问器 @261572-261581、raw→文本 @261567、allow/disallow @261582-261589） */
function bH(
  tree: HastNode,
  opts: {
    Fragment: typeof Fragment;
    components?: ComponentsMap;
    jsx: typeof createElement;
    jsxs: typeof createElement;
    passKeys?: boolean;
    passNode?: boolean;
    ignoreInvalidStyle?: boolean;
    urlTransform?: UrlTransform;
    skipHtml?: boolean;
    allowedElements?: string[];
    disallowedElements?: string[];
    unwrapDisallowed?: boolean;
  },
): ReactNode {
  const visit = (node: HastNode, parent: HastParent | null, index: number | undefined): ReactNode => {
    if (node.type === "text") return node.value;
    if (node.type === "raw") {
      // DH @261567 —— raw → 文本（skipHtml=false）
      return opts.skipHtml ? null : node.value;
    }
    if (node.type === "root") {
      const kids = node.children.map((c, i) => visit(c, node, i));
      return opts.jsxs(opts.Fragment, { children: kids.length === 1 ? kids[0] : kids });
    }
    if (node.type !== "element") return null; // doctype 等
    // element：urlTransform（vH 属性表）
    for (const key of Object.keys(vH)) {
      if (Object.hasOwn(node.properties, key)) {
        const allowed = vH[key];
        if (allowed === null || allowed.includes(node.tagName)) {
          node.properties[key] = (opts.urlTransform ?? hre)(String(node.properties[key] || ""), key, node);
        }
      }
    }
    // allow/disallow
    const disallowed = opts.allowedElements
      ? !opts.allowedElements.includes(node.tagName)
      : opts.disallowedElements
        ? opts.disallowedElements.includes(node.tagName)
        : false;
    if (disallowed && parent && typeof index === "number") {
      if (opts.unwrapDisallowed && node.children.length > 0) {
        parent.children.splice(index, 1, ...node.children);
        return visit(parent.children[index]!, parent, index);
      }
      parent.children.splice(index, 1);
      return null;
    }
    const comp = opts.components?.[node.tagName];
    const props: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node.properties)) {
      if (key === "style" && typeof value === "string") {
        // ignoreInvalidStyle @261559 —— style 字符串 → 对象，非法声明忽略
        const styleObj: Record<string, string> = {};
        for (const decl of value.split(";")) {
          const ci = decl.indexOf(":");
          if (ci === -1) continue;
          const k2 = decl.slice(0, ci).trim();
          const v2 = decl.slice(ci + 1).trim();
          if (k2 && v2) styleObj[k2.replace(/-([a-z])/g, (_, c2: string) => c2.toUpperCase())] = v2;
        }
        props.style = styleObj;
        continue;
      }
      props[key] = Array.isArray(value) && key === "className" ? value.join(" ") : value;
    }
    // passKeys @261562 —— 数组子元素自动 key
    const keyProp = typeof index === "number" ? { key: index } : {};
    const kids = node.children.map((c, i) => visit(c, node, i));
    const childrenProp = kids.length === 0 ? undefined : kids.length === 1 ? kids[0] : kids;
    if (comp !== undefined) {
      if (typeof comp === "string") return opts.jsx(comp, { ...keyProp, ...props, children: childrenProp });
      return opts.jsx(comp, { ...keyProp, ...props, children: childrenProp });
    }
    return opts.jsx(node.tagName, { ...keyProp, ...props, children: childrenProp });
  };
  return visit(tree, null, undefined);
}

/** DH @261514 —— react-markdown 等价入口（x7n 的渲染层） */
function DH(e: DhProps): ReactNode {
  let { allowedElements: t } = e,
    i = e.children || "",
    { className: o, components: r, disallowedElements: s } = e,
    a = e.rehypePlugins ?? [],
    l = e.remarkPlugins ?? [],
    { skipHtml: d, unwrapDisallowed: u } = e;
  const h = e.urlTransform;
  // attacher 阶段（unified use 语义）：this.data() 记录；transformer 阶段后置
  const data: ShimProcessorData = {};
  const proc: ShimProcessor = { data: () => data };
  const transformers: Array<(tree: MdNode, file: { value: string }) => void> = [];
  let mathPresence: MathPresence | undefined;
  let mathModuleRef: MathModule | undefined;
  let mathGrammar = false;
  let p4nArgs: [MathModule, (MathCost | undefined)[], number, boolean] | undefined;
  for (const entry of l) {
    if (Array.isArray(entry)) {
      const [fn, ...preset] = entry as [unknown, ...unknown[]];
      // b7t @264685 装配的数学插件标记
      if (fn === h4n) {
        const [source, presence, module2] = preset as [string, MathPresence, MathModule];
        mathPresence = presence;
        mathModuleRef = module2;
        mathGrammar = true;
        h4n.call(proc, source, presence, module2);
        continue;
      }
      if (fn === p4n) {
        p4nArgs = preset as [MathModule, (MathCost | undefined)[], number, boolean];
        continue;
      }
      const out = (fn as (...args: unknown[]) => unknown).apply(proc, preset);
      if (typeof out === "function") transformers.push(out as (tree: MdNode, file: { value: string }) => void);
    } else {
      const out = (entry as (this: ShimProcessor, ...args: unknown[]) => unknown).call(proc);
      if (typeof out === "function") transformers.push(out as (tree: MdNode, file: { value: string }) => void);
    }
  }
  // 数学语法启用（h4n @264706-264711 语义：inline||display → i7t；display → X6t 流）
  const mathFlow = mathGrammar && (mathPresence?.display ?? !1),
    mathInline = mathGrammar && ((mathPresence?.inline ?? !1) || (mathPresence?.display ?? !1));
  // parse（remarkParse Xoe）
  const mdast = parseMarkdown(i as string, { inline: mathInline, flow: mathFlow });
  // transformers（I6t windows / p4n 预算 @264713-264726）
  const file = { value: i as string };
  for (const tr of transformers) tr(mdast, file);
  if (p4nArgs) p4n(...p4nArgs)(mdast, file);
  // mdast → hast（lre/z3t）
  const hast = mdastToHast(mdast);
  // rehypePlugins（g4n 数学 → math-formula）
  for (const rp of a) {
    if (rp === g4n) _7t(hast);
    else if (typeof rp === "function") {
      const t2 = (rp as () => unknown)();
      if (typeof t2 === "function") (t2 as (n: HastNode) => void)(hast);
    }
  }
  // className 包裹（@261547-261553）
  let finalTree: HastNode = hast;
  if (o)
    finalTree = {
      type: "element",
      tagName: "div",
      properties: { className: [o] },
      children: hast.type === "root" ? hast.children : [hast],
    };
  // 渲染（bH @261556）
  return bH(finalTree, {
    Fragment: me,
    components: r,
    ignoreInvalidStyle: !0,
    jsx: m,
    jsxs: k,
    passKeys: !0,
    passNode: !0,
    urlTransform: h,
    skipHtml: d,
    allowedElements: t,
    disallowedElements: s,
    unwrapDisallowed: u,
  });
}

/* ================================================================== */
/* 【12】x7n —— memo 化单块渲染器 @266418                               */
/* ================================================================== */

interface X7nProps {
  source: string;
  fileOpener: { open: (path: string, loc: unknown) => void } | undefined;
  platform: string | undefined;
  links: LinksMode;
  isMathEnabled: boolean;
  isCodeColored: boolean;
  drawsMath: boolean;
  mathCosts: (MathCost | undefined)[];
  index: number;
  onLinkContextMenu: (e: MdMouseEvent, href: string | undefined) => void;
}

const x7n = ju(function ({
  source: t,
  fileOpener: n,
  platform: i,
  links: o,
  isMathEnabled: r,
  isCodeColored: s,
  drawsMath: a,
  mathCosts: l,
  index: c,
  onLinkContextMenu: d,
}: X7nProps): ReactNode {
  let { remarkPlugins: u, urlTransform: h } = h7n(o, i),
    p = G8t(t, r, l, c, a),
    f = At(
      () => ({
        ...Q8t,
        a:
          o === "text"
            ? v7n
            : ({ href: g, children: y }: { href?: string; children?: ReactNode }) =>
                m("a", {
                  href: g,
                  target: "_blank",
                  rel: "noopener noreferrer",
                  onClick: (b: MdMouseEvent) => S7n(b, g, n, i),
                  onAuxClick: (b: MdMouseEvent) => C7n(b, g, i),
                  onContextMenu: (b: MdMouseEvent) => d(b, g),
                  children: y,
                }),
        pre: ({ children: g }: { children?: ReactNode }) => m(k7n, { children: g }),
        ...b7n,
        code: m7n(s),
        img: ({ src: g, alt: y }: { src?: string; alt?: string }) => {
          if (g?.startsWith("data:")) return m("img", { src: g, alt: y || "" });
          return m("span", {
            title: `Image blocked: ${g || "unknown"}`,
            children: "[Image]",
          });
        },
      }),
      [o, n, i, d, s],
    );
  return m(DH, {
    remarkPlugins: [...u, ...p.remarkPlugins],
    rehypePlugins: p.rehypePlugins,
    urlTransform: h,
    components: f,
    children: t,
  });
});

/* ================================================================== */
/* 【13】Ic @266353 —— 导出为 MarkdownIc                               */
/* ================================================================== */

export type StreamingMode = undefined | "settledBlocks" | "allText";
export type LinksMode = "live" | "text";

export interface MarkdownContext extends HostContext {
  platform?: string;
  mathRenderingEnabled?: boolean;
  codeColorsEnabled?: boolean;
}

/** Ic @266353 —— markdown 渲染器本体 */
export function MarkdownIc({ content: e, context: t, streaming: n, links: i = "live" }: {
  content: string;
  context?: MarkdownContext;
  streaming?: StreamingMode;
  links?: LinksMode;
}): ReactNode {
  Dt();
  let o = n === "settledBlocks" ? PEe(e) : e,
    r = p7n(i, t),
    s = f7n(t),
    a = At(() => hEt(e, n, r), [e, n, r]),
    [l] = B<(MathCost | undefined)[]>(() => []);
  l.length = a.length;
  let c = At(() => {
      if (!r) return !1;
      let { display: y, inline: b } = _re(o);
      return y || b;
    }, [o, r]),
    d = G<HTMLSpanElement | null>(null),
    u = k7t(d, c && ise(), l);
  ty(d, u, "top");
  let [h, p] = B<{ href: string; x: number; y: number } | null>(null),
    f = ut((y: MdMouseEvent, b: string | undefined) => {
      if (!b) return;
      (Mb(y), p({ href: b, x: y.clientX, y: y.clientY }));
    }, []),
    g = ut(() => {
      p(null);
    }, []);
  return k("span", {
    ref: d,
    className: ay.root,
    onScrollCapture: _7n,
    children: [
      a.map((y, b) =>
        m(
          x7n,
          {
            key: b,
            source: y,
            fileOpener: t?.fileOpener,
            platform: t?.platform,
            links: i,
            isMathEnabled: r,
            isCodeColored: s,
            drawsMath: u,
            mathCosts: l,
            index: b,
            onLinkContextMenu: f,
          },
        ),
      ),
      h && m(gEt, { key: "menu", href: h.href, x: h.x, y: h.y, onClose: g }),
    ],
  });
}

/** p7n @266305 —— 数学渲染启用（live + vscode + mathRenderingEnabled） */
function p7n(e: LinksMode, t: MarkdownContext | undefined): boolean {
  return e === "live" && t?.host === "vscode" && (t.mathRenderingEnabled ?? !1);
}
/** f7n @266308 —— 代码着色启用（vscode + codeColorsEnabled + monaco 接线） */
function f7n(e: MarkdownContext | undefined): boolean {
  return e?.host === "vscode" && (e.codeColorsEnabled ?? !1) && aEt();
}

/* ================================================================== */
/* 【14】AEt @266672 —— 纯文本 span（dir=auto）+ @mention 芯片           */
/* ================================================================== */

/** @266622-266630 —— mention 正则 */
var kEt = "。、？！",
  use = String.raw`[\s${kEt}]`;
var EEt = new RegExp(
    String.raw`(?:^|${use})(@"[^"]+"|@\S*[^\s.,;:!?)\]${kEt}])`,
    "g",
  ),
  IEt = new RegExp(String.raw`(?:^|${use})(@"[^"]+"|@\S+)`, "g"),
  N7n = /#L?\d+(?:-\d+)?$/,
  M7n = new RegExp(`${use}@`);
void IEt;
void N7n;
void M7n;

/** AEt @266672 —— 纯文本 span（dir=auto），@mention 芯片化（F7n） */
export const AEt = ({ text: e, context: t }: { text: string; context: MarkdownContext }): ReactNode => {
  return m("span", { dir: "auto", children: F7n(e, t) });
};

/** O7n @266675 —— @token 是否像文件/包路径 */
function O7n(e: string): boolean {
  if (
    /^(types|babel|eslint|typescript-eslint|angular|vue|nestjs|testing-library|tanstack|radix-ui|reduxjs|emotion|mui|swc)\//.test(
      e,
    )
  )
    return !1;
  return e.includes("/") || e.includes(".") || e.includes("~");
}

/** F7n @266684 —— @mention → mentionChip span（文件引用可点击）。
 *  导出供 ContentBlock 的 AEt @266672 复用（同一函数体，调用点 @305935 等） */
export function F7n(e: string, t: MarkdownContext): (string | ReactNode)[] {
  let n: (string | ReactNode)[] = [],
    i = 0;
  for (let o of e.matchAll(EEt)) {
    let r = o[0],
      s = o[1],
      l = (o.index ?? 0) + (r.length - s.length),
      c = QH(s.slice(1)),
      d = c.startsWith("terminal:") || c.startsWith("browser:");
    if ((!d && !O7n(c)) || c.endsWith(" (agent)")) continue;
    if (l > i) n.push(e.slice(i, l));
    let u = !d,
      h = u ? HH(c) : null,
      p = h?.filePath ?? c,
      f = h?.startLine
        ? { startLine: h.startLine, endLine: h.endLine }
        : h?.heading
          ? { heading: h.heading }
          : void 0;
    (n.push(
      m(
        "span",
        {
          key: l,
          className: Nw.mentionChip,
          title: u ? `Open ${c}` : c,
          role: u ? "button" : void 0,
          tabIndex: u ? 0 : void 0,
          onClick: u
            ? () => {
                t.fileOpener.open(p, f);
              }
            : void 0,
          onKeyDown: u
            ? (g: KeyboardEvent) => {
                if (g.key === "Enter" || g.key === " ")
                  (g.preventDefault(), t.fileOpener.open(p, f));
              }
            : void 0,
          children: s,
        },
      ),
    ),
      (i = l + s.length));
  }
  if (i < e.length) n.push(e.slice(i));
  if (n.length === 0) return [e];
  return n;
}

/** QH @266667 —— 去包裹引号 */
function QH(e: string): string {
  return e.length >= 2 && e.startsWith('"') && e.endsWith('"')
    ? e.slice(1, -1)
    : e;
}

/* ------------------------------------------------------------------ */
/* 导出别名 + JSX 大写别名（小写占位规则）                               */
/* ------------------------------------------------------------------ */
export { MarkdownIc as Ic, MarkdownIc as Markdown };
export { DH }; // 引擎 Markdown（zTt @275439）复用同一 react-markdown 等价入口
/** 小写符号 → JSX 大写别名 */
const G5Icon = g5;
const RHIcon = rH;
void G5Icon;
void RHIcon;

/* ------------------------------------------------------------------ */
/* 冒烟自测（保持简单：纯解析层，无 DOM/无 react-dom/server）             */
/* ------------------------------------------------------------------ */
export const __selfTest = (): boolean => {
  try {
    const blocks = hEt("a\n\n```js\nx\n```\n\n$$\ny\n$$\n\ntail", "allText", true);
    const cut = PEe("a\n\nb\n\n\n");
    const probe = _re("$$x$$ $y$");
    return (
      blocks.length === 4 &&
      blocks[1].startsWith("```js") &&
      cut === "a\n\nb" &&
      probe.display === true &&
      probe.inline === true &&
      lse("\t ab") === 5
    );
  } catch {
    return false;
  }
};

/* ------------------------------------------------------------------ */
/* 底部 declare（运行时由 bundle/@preact/signals 提供）                  */
/* ------------------------------------------------------------------ */
declare function useSignals(): void;
/** Le @264283 —— 最小 signal 运行时（原 Preact signal 等价；测试环境无 Signals 包） */
function Le<T>(initial: T): { value: T; peek(): T; subscribe(l: () => void): () => void } {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get value() {
      return current;
    },
    set value(next: T) {
      current = next;
      for (const listener of listeners) listener();
    },
    peek() {
      return current;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
const Dt = useSignals;
